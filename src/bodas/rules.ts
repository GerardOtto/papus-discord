// Reglas de las bodas con las Vocaloids (config/bodas.json, PLAN §3.2). Funciones puras: revisar respuestas, la XP
// de regalo y el horario del dia. Las respuestas las revisa el codigo, nunca el LLM (regla 4).
import { readFileSync } from "node:fs";
import path from "node:path";
import { BOT_IDS, type BotId } from "../config";
import { levelFor, xpToReach, type LevelSettings } from "../levels/rules";

/**
 * Quien se casa ademas de los 15 Vocaloids: Mango9374 (pedido de GyroP, 12 nov. 2026). No es un Vocaloid (no esta en
 * BOT_IDS): habla con su propio cliente, sin LLM, y sus frases de boda estan en content/frases/mango.json.
 */
export const EXTRA_BRIDES = ["mango"] as const;
export type BrideId = BotId | (typeof EXTRA_BRIDES)[number];
export const isBotBride = (b: BrideId): b is BotId => (BOT_IDS as readonly string[]).includes(b);

export interface WeddingSettings {
  /**
   * Quienes se casan (desde el 25 oct. 2026 tambien los chicos; la clave se quedo como "chicas"). corazon = emoji del
   * rol; chico = textos en masculino; rol = nombre del rol si no es el de siempre (Kaito: no confundirlo con el de Piña);
   * nota = lo que sabe el Vocaloid mientras esta casado (manda sobre lo general). color = "#RRGGBB" del rol (solo
   * Mango9374, que no tiene ficha en el motor).
   */
  chicas: Partial<Record<BrideId, { nombre: string; corazon: string; chico?: boolean; rol?: string; nota?: string; color?: string }>>;
  inaugural: BrideId | null;
  canal: string;
  porDia: number;
  horario: { zona: string; desde: string; hasta: string };
  separacionMinutos: number;
  actividadMinutos: number;
  duracionMinutos: number;
  intentos: number;
  horas: number;
  diasSinRepetir: number;
  recompensa: { nivelCompletoHasta: number; porcentaje: number };
  /** Beneficio de cada candidato mientras dura la boda (1 dic. 2026; src/bodas/beneficios.ts). */
  beneficios?: Partial<Record<BrideId, Beneficio>>;
  /** Las apuestas por tu espos@ (1vs1 y carreras) pagan esta fracción más. */
  apuestaEspos?: number;
  /** Pensión por divorcio (1 dic. 2026). Sin esto, el divorcio es gratis como antes. */
  pension?: PensionSettings;
  /** Renovación de votos al terminar la boda sin divorcio (3 dic. 2026). Sin esto, la boda termina como antes. */
  renovacion?: RenovacionSettings;
  /** Abandono (6 dic. 2026): si el Papu ignora a su espos@, se divorcia sol@ y no ofrece renovar. Sin esto, no pasa. */
  abandono?: AbandonoSettings;
}

export interface AbandonoSettings {
  /** Horas sin un @ ni una respuesta del Papu a su espos@ para que se divorcie. */
  horas: number;
  /** Horas sin trato para el aviso («me tienes abandonad@»); null = sin aviso. */
  avisoHoras: number | null;
}

export interface RenovacionSettings {
  /** Horas para tocar «Renovar» después de que termina la boda. */
  ventanaHoras: number;
  /** Segundos para responder la pregunta (poco, para que no la busquen). */
  segundos: number;
  /** Al cumplir estos días seguidos, la boda termina sola (luna de miel cumplida) y no se ofrece renovar. */
  maxDias: number;
  /** Días cumplidos que dan el título y el anillo del candidato. */
  diasTitulo: number;
  /** Días cumplidos que dan el fondo con el render de novios (solo los candidatos que lo tienen en el catálogo). */
  diasFondo: number;
  /** Canal de la pregunta (6 dic. 2026): oculto, todos lo ven solo mientras alguien puede renovar. Teto lo crea. */
  canal?: string;
}

/** Canal de la renovación si config/bodas.json no dice otro. */
export const CANAL_RENOVACION = "💍・renovación-de-votos";

/** Objetos de la renovación de votos de cada candidato (config/objetos.json). */
export const tituloFiel = (bot: string) => `titulo-fiel-${bot}`;
export const anilloFiel = (bot: string) => `insignia-anillo-${bot}`;
/** Prefijo de las tarjetas de novios del candidato: una por pose (`fondo-novios-<bot>-<pose>`, GyroP 3 dic.). */
export const fondoNovios = (bot: string) => `fondo-novios-${bot}-`;

/** Beneficio de un candidato: el texto y sus números (cada sistema lee el suyo). */
export type Beneficio = { texto: string } & Record<string, number | string>;

export interface PensionSettings {
  base: number;
  multiplica: number;
  tope: number;
  cuotas: number;
  /** "HH:MM" de México: hora del cobro diario. */
  horaCobro: string;
  /** Canal de los recibos de Neru. */
  canalCobros: string;
  /** Fracción de cada ganancia que embarga Neru mientras debe. */
  embargo: number;
  /** Shaulitas por unidad de comida (solo texto). */
  unidad: number;
  serialDesde: number;
  soborno: { porcentaje: number; descubre: number };
  /** Quién cobra en el texto si no es la Vocaloid (Kaito: Piña). */
  acreedora: Partial<Record<BrideId, string>>;
  comida: Partial<Record<BrideId, { emoji: string; una: string; varias: string }>>;
}

// ───────────────────────── pensión ─────────────────────────

/** Pensión del divorcio número `n` del mes (1 = el primero): base × multiplica^(n-1), con tope. */
export function pensionMonto(p: PensionSettings, n: number): number {
  return Math.min(p.tope, Math.round(p.base * p.multiplica ** Math.max(0, n - 1)));
}

/** Con soborno: la mitad si Gallerian lo cubre, el doble si la Vocaloid se entera. */
export function pensionSobornada(monto: number, descubierto: boolean): number {
  return descubierto ? monto * 2 : Math.ceil(monto / 2);
}

/** Lo que cuesta sobornar a Gallerian. */
export function costoSoborno(p: PensionSettings, monto: number): number {
  // 0 = gratis (GyroP, 1 dic. 2026): solo queda el riesgo de que la Vocaloid se entere.
  return p.soborno.porcentaje <= 0 ? 0 : Math.max(1, Math.ceil(monto * p.soborno.porcentaje));
}

/** Lo que ya debió pagar al día `dia` (0 = el del divorcio): una cuota por día, la última completa lo que falta. */
export function pensionVencida(p: PensionSettings, total: number, dia: number): number {
  const cuota = Math.ceil(total / p.cuotas);
  return Math.min(total, cuota * (Math.max(0, dia) + 1));
}

/** "12 baguettes" (redondeado hacia arriba; mínimo 1). */
export function comidaTexto(p: PensionSettings, bot: BrideId, monedas: number): string {
  const c = p.comida[bot] ?? { emoji: "🪙", una: "Shaulita", varias: "Shaulitas" };
  const n = Math.max(1, Math.ceil(monedas / p.unidad));
  return `${n} ${n === 1 ? c.una : c.varias}`;
}

/** Quién cobra en el texto: la Vocaloid o, para Kaito, Piña. */
export function acreedoraDe(s: WeddingSettings, bot: BrideId): string {
  return s.pension?.acreedora[bot] ?? s.chicas[bot]?.nombre ?? bot;
}

/** Rol mientras debe: "🥖 Deudor@ de baguettes" o, desde el divorcio `serialDesde` del mes, "🏃 Divorciador@ serial". */
export function rolDeudor(p: PensionSettings, bot: BrideId, divorciosMes: number): string {
  if (divorciosMes >= p.serialDesde) return "🏃 Divorciador@ serial";
  const c = p.comida[bot];
  return c ? `${c.emoji} Deudor@ de ${c.varias}` : "💸 Deudor@ de pensión";
}

export interface Riddle {
  adivinanza: string;
  /** Respuestas aceptadas (la primera es la que se revela). */
  respuestas: string[];
}

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

export function loadWeddingSettings(file = path.join(REPO_ROOT, "config/bodas.json")): WeddingSettings {
  const s = JSON.parse(readFileSync(file, "utf8")) as WeddingSettings;
  for (const [id, c] of Object.entries(s.chicas)) {
    if (![...BOT_IDS, ...EXTRA_BRIDES].includes(id as BrideId)) throw new Error(`config/bodas.json: Vocaloid desconocida "${id}"`);
    if (!isBotBride(id as BrideId) && !/^#[0-9a-f]{6}$/i.test(c?.color ?? "")) throw new Error(`config/bodas.json: ${id} necesita 'color' (#RRGGBB)`);
  }
  if (s.inaugural && !s.chicas[s.inaugural]) throw new Error(`config/bodas.json: la inaugural (${s.inaugural}) no está en 'chicas'`);
  if (s.beneficios) for (const id of Object.keys(s.chicas)) if (!s.beneficios[id as BrideId]?.texto) throw new Error(`config/bodas.json: beneficios no tiene a "${id}"`);
  if (s.pension) for (const id of Object.keys(s.chicas)) if (!s.pension.comida[id as BrideId]) throw new Error(`config/bodas.json: pension.comida no tiene a "${id}"`);
  if (s.abandono && !(s.abandono.horas > 0 && (s.abandono.avisoHoras === null || (s.abandono.avisoHoras > 0 && s.abandono.avisoHoras < s.abandono.horas))))
    throw new Error("config/bodas.json: abandono necesita horas > avisoHoras > 0 (o avisoHoras null)");
  return s;
}

export function loadRiddles(file = path.join(REPO_ROOT, "content/bodas.json")): Partial<Record<BrideId, Riddle[]>> {
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith("$"))) as Partial<Record<BrideId, Riddle[]>>;
}

/** "❤️ Espos@ de Teto" (o el rol propio de la config, como el de Kaito). */
export function weddingRole(s: WeddingSettings, bot: BrideId): string {
  const c = s.chicas[bot]!;
  return c.rol ?? `${c.corazon} Espos@ de ${c.nombre}`;
}

/** Palabras que cambian si el Vocaloid es chico: "ella"/"él", "casada"/"casado", "soltera"/"soltero". */
export function genderWords(s: WeddingSettings, bot: BrideId): { el: string; casado: string; soltero: string } {
  return s.chicas[bot]?.chico ? { el: "él", casado: "casado", soltero: "soltero" } : { el: "ella", casado: "casada", soltero: "soltera" };
}

// ───────────────────────── respuestas ─────────────────────────

// Las funciones viven en ./answer (puras, sin archivos: tambien las usa el worker de Cloudflare).
export { answerWords, isCorrect } from "./answer";

// ───────────────────────── recompensa ─────────────────────────

/**
 * XP de regalo por casarse (GyroP): bajo el nivel `nivelCompletoHasta`, un nivel completo desde donde esta; desde ese
 * nivel, `porcentaje` de lo que pide su nivel actual. El evento de XP la multiplica: ×2 = dos niveles completos (o el
 * doble del porcentaje); ×1,5 = un nivel y medio.
 */
export function weddingXp(s: WeddingSettings, ls: LevelSettings, xp: number, multiplier: number, prestige = 0): number {
  const need = (l: number) => xpToReach(ls, l + 1, prestige) - xpToReach(ls, l, prestige);
  const level = levelFor(ls, xp, prestige);
  const m = Math.max(1, multiplier);
  if (level >= s.recompensa.nivelCompletoHasta) return Math.round(need(level) * s.recompensa.porcentaje * m);
  const whole = Math.floor(m);
  let total = 0;
  for (let k = 0; k < whole; k++) total += need(level + k);
  return Math.round(total + (m - whole) * need(level + whole));
}

// ───────────────────────── horario ─────────────────────────

/** Momento (ms) de "HH:MM" del dia `day` (AAAA-MM-DD) en la zona `timeZone`. */
export function zonedTime(day: string, hm: string, timeZone: string): number {
  const guess = Date.parse(`${day}T${hm}:00Z`);
  // Diferencia entre la hora de la zona y UTC en ese momento (se repite una vez por los cambios de horario).
  let t = guess;
  for (let i = 0; i < 2; i++) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date(t))
        .map((p) => [p.type, p.value]),
    );
    const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`);
    t += guess - shown;
  }
  return t;
}

/**
 * Horas del dia para las adivinanzas: `n` momentos al azar dentro de la ventana, separados al menos
 * `separacionMinutos` (si no caben, menos). Ordenados.
 */
export function planSlots(s: WeddingSettings, day: string, n: number, rnd: () => number): number[] {
  const from = zonedTime(day, s.horario.desde, s.horario.zona);
  const to = zonedTime(day, s.horario.hasta, s.horario.zona);
  const gap = s.separacionMinutos * 60_000;
  const out: number[] = [];
  for (let tries = 0; out.length < n && tries < 200; tries++) {
    const t = from + Math.floor(rnd() * Math.max(1, (to - from) / 60_000)) * 60_000;
    if (out.every((x) => Math.abs(x - t) >= gap)) out.push(t);
  }
  return out.sort((a, b) => a - b);
}
