// Reglas de los niveles por participacion (config/niveles.json, PLAN §niveles). Funciones puras: las usan los bots
// (src/levels/service.ts) y el calculo inicial con el historial del servidor (scripts/niveles.ts), asi dan lo mismo.
// Nada de pago da XP ni cuota (regla 1): solo escribir y hablar en voz.
import { readFileSync } from "node:fs";
import path from "node:path";

export interface LevelSettings {
  curva: { base: number; exponente: number; maximo: number };
  xpPorPalabras: { hasta?: number; xp: number }[];
  esperaSegundos: number;
  repetidos: number;
  multiplicadorBots: number;
  /** silenciado: con el microfono silenciado. maximoMinutosDia: minutos con XP de voz por Papu y por dia. */
  voz: { xpPorPapu: number; maximoPorMinuto: number; silenciado?: { xpPorPapu: number; maximoPorMinuto: number }; maximoMinutosDia?: number };
  /** pisoRolManual: nivel minimo de quien tiene el rol (dado a mano o desde antes de subir el honor al 40). */
  honor: { nivel: number; rol: string; pisoRolManual?: number };
  cuota: { desde: number; mensajes: number }[];
  cuotaPrestigio: number;
  /** Tope del espacio de donados (/donar; /intercambio tambien puede llenarlo). Sin valor: DEFAULT_DONATED_CAP. */
  donadosMax?: number;
  /** Premio por prestigiar (PLAN §2): Shaulitas, sobre elegible, insignia que sube, marco y aro. */
  premioPrestigio?: { monedas: number; sobre: { ve: number; elige: number }; insignias: string[]; objetos: string[] };
  /** Mensajes ganados que no caben en la cuota llena: XP por cada uno (fraccion de lo que pide su nivel, con minimo). */
  cuotaSobrante?: { porcentajeNivel: number; minimo: number };
  transicion: { mensajes: number; hasta: string } | null;
  /** estilo: insignia de la tarjeta y del ranking (0 gris … 10 Salon de la fama), ver tierFill en card.ts. */
  rangos: { desde: number; nombre: string; estilo: number }[];
  /** Ventana de XP multiplicada desde la salida de cada video del calendario. */
  estrenos?: { multiplicador: number; horas: number };
  eventos: XpEvent[];
  /**
   * Rendimiento decreciente del día (23 nov. 2026): tramos de XP bruta del día ('hasta', el último sin tope) con su
   * factor. Ver xpConRendimiento.
   */
  rendimientoDiario?: { tramos: { hasta?: number; factor: number }[] };
  /** XP ganada fuera de Papus (app de Teto instalada en la cuenta; GyroP, 10 dic. 2026): este factor, al final, sin tope. */
  multiplicadorAfuera?: number;
}

/** Ventana de XP multiplicada: /evento de GyroP o el estreno de un video. */
export interface XpWindow {
  multiplicador: number;
  desde?: number;
  hasta: number;
}

export interface XpEvent {
  nombre: string;
  multiplicador: number;
  /** dia: 0 = domingo … 6 = sabado; horas "HH:MM" en la zona de la cuota. */
  semanal?: { dia: number; desde: string; hasta: string };
  /** "MM-DD": todo el dia. */
  anual?: string;
}

export function loadLevelSettings(file = path.join(path.resolve(import.meta.dirname, "../.."), "config/niveles.json")): LevelSettings {
  return JSON.parse(readFileSync(file, "utf8")) as LevelSettings;
}

// ───────────────────────── curva ─────────────────────────

/** XP total para llegar al nivel `level` (el 1 es gratis) dentro de un prestigio. Desde el 23 nov. 2026 (GyroP) la
 * curva NO se reinicia al prestigiar: el prestigio p sigue donde terminó el anterior, como si el nivel fuera
 * p × (máximo − 1) + nivel. Así, del 1 al 2 en el prestigio 1 cuesta más que del 98 al 99 en el 0. La XP guardada
 * sigue siendo la del prestigio actual (empieza en 0 al prestigiar). */
export function xpToReach(s: LevelSettings, level: number, prestige = 0): number {
  if (level <= 1) return 0;
  const off = Math.max(0, prestige) * (s.curva.maximo - 1);
  const at = (n: number) => Math.round(s.curva.base * Math.pow(n, s.curva.exponente));
  return at(off + level - 1) - (off > 0 ? at(off) : 0);
}

export function levelFor(s: LevelSettings, xp: number, prestige = 0): number {
  let level = 1;
  while (level < s.curva.maximo && xp >= xpToReach(s, level + 1, prestige)) level++;
  return level;
}

/** Avance dentro del nivel actual (para la barra de la tarjeta). En el maximo, la barra va llena. */
export function progress(s: LevelSettings, xp: number, prestige = 0): { level: number; into: number; needed: number } {
  const level = levelFor(s, xp, prestige);
  if (level >= s.curva.maximo) return { level, into: 1, needed: 1 };
  const from = xpToReach(s, level, prestige);
  return { level, into: xp - from, needed: xpToReach(s, level + 1, prestige) - from };
}

/** XP equivalente en la curva continua: mismo nivel y misma fracción de la barra que con la curva vieja (que se
 * reiniciaba en cada prestigio). Conversión única de los Papus que ya prestigiaron (decisión de GyroP, 23 nov. 2026). */
export function xpCurvaContinua(s: LevelSettings, xpVieja: number, prestige: number): number {
  if (prestige <= 0) return xpVieja;
  const p = progress(s, xpVieja, 0);
  if (p.level >= s.curva.maximo) return xpToReach(s, s.curva.maximo, prestige) + Math.max(0, xpVieja - xpToReach(s, s.curva.maximo, 0));
  const from = xpToReach(s, p.level, prestige);
  const need = xpToReach(s, p.level + 1, prestige) - from;
  return from + Math.floor((p.into / p.needed) * need);
}

export function rankFor(s: LevelSettings, level: number): { index: number; nombre: string; estilo: number } {
  let index = 0;
  s.rangos.forEach((r, i) => {
    if (level >= r.desde) index = i;
  });
  const r = s.rangos[index]!;
  return { index, nombre: r.nombre, estilo: r.estilo };
}

// ───────────────────────── rendimiento del día ─────────────────────────

/**
 * XP que vale de verdad lo ganado en un día (parche del 23 nov. 2026, GyroP: los Papus subían muy rápido). `bruta` =
 * XP que habría ganado ese día sin el rendimiento (antes de la membresía); cada tramo de `rendimientoDiario` la
 * multiplica por su factor, como el impuesto por tramos. Sin tramos, vale entera.
 */
export function xpConRendimiento(s: LevelSettings, bruta: number): number {
  const tramos = s.rendimientoDiario?.tramos;
  if (!tramos?.length || bruta <= 0) return Math.max(0, bruta);
  let total = 0;
  let desde = 0;
  for (const t of tramos) {
    const hasta = t.hasta ?? Infinity;
    if (bruta <= desde) break;
    total += (Math.min(bruta, hasta) - desde) * t.factor;
    desde = hasta;
  }
  return total;
}

/** Lo que vale `amount` XP bruta si ya lleva `bruta` en el día (diferencia de totales redondeados: no acumula error). */
export function xpTramo(s: LevelSettings, bruta: number, amount: number): number {
  if (amount <= 0) return 0;
  return Math.round(xpConRendimiento(s, bruta + amount)) - Math.round(xpConRendimiento(s, bruta));
}

/** Factor que tiene ahora (el del tramo en que va), para mostrarlo en la tarjeta o en un aviso. */
export function factorRendimiento(s: LevelSettings, bruta: number): number {
  for (const t of s.rendimientoDiario?.tramos ?? []) if (t.hasta === undefined || bruta < t.hasta) return t.factor;
  return 1;
}

// ───────────────────────── XP por mensaje ─────────────────────────

/** Palabras reales: sin enlaces, emojis personalizados ni menciones; una "palabra" lleva al menos una letra o numero. */
export function wordCount(text: string): number {
  return text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/<a?:\w+:\d+>/g, " ")
    .replace(/<[@#][!&]?\d+>/g, " ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function messageXp(s: LevelSettings, text: string): number {
  const words = wordCount(text);
  for (const b of s.xpPorPalabras) if (b.hasta === undefined || words <= b.hasta) return b.xp;
  return s.xpPorPalabras.at(-1)!.xp;
}

/** Ultimo mensaje que dio XP y los ultimos textos (para la espera y los repetidos). */
export interface GateState {
  lastAt: number;
  recent: string[];
}

const normalizeText = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Decide si un mensaje da XP: pasada la espera y sin repetir uno de los ultimos. Devuelve el estado nuevo (o null si
 * no da XP; entonces el estado no cambia). Los mensajes sin texto (solo imagen o sticker) no cuentan como repetidos.
 */
export function passGate(s: LevelSettings, state: GateState, text: string, at: number): GateState | null {
  if (at - state.lastAt < s.esperaSegundos * 1000) return null;
  const t = normalizeText(text);
  if (t && state.recent.includes(t)) return null;
  return { lastAt: at, recent: t ? [t, ...state.recent].slice(0, s.repetidos) : state.recent };
}

/** XP de un minuto en voz con `others` Papus mas en el canal (0 si estas solo); `muted`: con el microfono silenciado. */
export function voiceXp(s: LevelSettings, others: number, muted = false): number {
  const r = (muted && s.voz.silenciado) || s.voz;
  return Math.min(Math.max(0, others) * r.xpPorPapu, r.maximoPorMinuto);
}

// ───────────────────────── eventos ─────────────────────────

function zoned(now: Date, timeZone: string): { weekday: number; hm: string; md: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday!);
  return { weekday, hm: `${parts.hour}:${parts.minute}`, md: `${parts.month}-${parts.day}` };
}

/** Eventos de config/niveles.json activos ahora (en la zona de la cuota). */
export function activeEvents(s: LevelSettings, now: Date, timeZone: string): XpEvent[] {
  const z = zoned(now, timeZone);
  return s.eventos.filter((e) => {
    if (e.anual) return e.anual === z.md;
    if (e.semanal) return e.semanal.dia === z.weekday && z.hm >= e.semanal.desde && z.hm < e.semanal.hasta;
    return false;
  });
}

/** Momento (ms) en que termina un evento fijo activo: la hora "hasta" de hoy, o la medianoche si es anual. */
export function eventEnd(e: XpEvent, now: Date, timeZone: string): number {
  const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  const nowMin = toMin(zoned(now, timeZone).hm);
  const endMin = e.semanal ? toMin(e.semanal.hasta) : 24 * 60;
  const t = now.getTime() + (endMin - nowMin) * 60_000;
  return t - (t % 60_000);
}

/** Multiplicador vigente: el mayor entre los eventos fijos y las ventanas (/evento, estrenos). No se suman. */
export function multiplierAt(s: LevelSettings, now: Date, timeZone: string, windows: XpWindow[] = []): number {
  const t = now.getTime();
  const fixed = activeEvents(s, now, timeZone).map((e) => e.multiplicador);
  const extra = windows.filter((w) => (w.desde ?? 0) <= t && t < w.hasta).map((w) => w.multiplicador);
  return Math.max(1, ...fixed, ...extra);
}

/** Video del calendario con su hora de salida (ms) y, si la tiene, la XP propia de su estreno (un video fijado). */
export interface Release {
  title: string;
  at: number;
  multiplicador?: number;
  horas?: number;
}

/** Ventanas de estreno de los videos del calendario. */
export function releaseWindows(s: LevelSettings, releases: Pick<Release, "at" | "multiplicador" | "horas">[]): XpWindow[] {
  const e = s.estrenos;
  if (!e) return [];
  return releases.map((r) => ({ multiplicador: r.multiplicador ?? e.multiplicador, desde: r.at, hasta: r.at + (r.horas ?? e.horas) * 3_600_000 }));
}

// ───────────────────────── cuota ─────────────────────────

export function quotaFor(s: LevelSettings, level: number, prestige: number): number {
  if (prestige > 0) return s.cuotaPrestigio;
  let n = s.cuota[0]?.mensajes ?? 0;
  for (const t of s.cuota) if (level >= t.desde) n = t.mensajes;
  return n;
}

/** Cuota con el piso de transicion para quienes ya estaban en el servidor al lanzar los niveles. */
export function quotaWithTransition(s: LevelSettings, level: number, prestige: number, veteran: boolean, now: Date): number {
  const base = quotaFor(s, level, prestige);
  const t = s.transicion;
  if (!veteran || !t || now.getTime() >= Date.parse(t.hasta)) return base;
  return Math.max(base, t.mensajes);
}

// ───────────────────────── apodo ─────────────────────────

const NICK_MAX = 32;
/** Estrella de cada prestigio (PLAN §2, premio de prestigio): ★1 → ✯2 → ✪3 → ❂4 → 🌟5 o más. */
export const PRESTIGE_MARKS = ["★", "✯", "✪", "❂", "🌟"] as const;

/** La estrella de ese prestigio ("" sin prestigio). En las imágenes, la 5.ª es ✹ (el canvas no dibuja emojis de color). */
export function prestigeMark(prestige: number, canvas = false): string {
  if (prestige <= 0) return "";
  const m = PRESTIGE_MARKS[Math.min(prestige, PRESTIGE_MARKS.length) - 1]!;
  return canvas && m === "🌟" ? "✹" : m;
}

/** " ✦57" o " ✯2✦57" al final del apodo (con cualquiera de las estrellas de prestigio). */
const TAG_RE = /\s*(?:(?:★|✯|✪|❂|🌟|✹)\d+)?✦\d+$/u;

export function nickTag(level: number, prestige: number): string {
  return ` ${prestige > 0 ? `${prestigeMark(prestige)}${prestige}` : ""}✦${level}`;
}

/** Quita la etiqueta de nivel de un nombre (para el LLM y para recordar el apodo propio del Papu). */
export function stripNickTag(name: string): string {
  return name.replace(TAG_RE, "").trim();
}

/** Apodo con el nivel: "karin ✦57". Si no cabe en 32 caracteres, se acorta el nombre, nunca la etiqueta. */
export function nickWithLevel(base: string, level: number, prestige: number): string {
  const tag = nickTag(level, prestige);
  const chars = [...stripNickTag(base)];
  const room = NICK_MAX - [...tag].length;
  const name = (chars.length > room ? chars.slice(0, room).join("").trimEnd() : chars.join("")) || "Papu";
  return `${name}${tag}`;
}
