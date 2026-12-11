// Desafío semanal de los 7 pecados (config/pecados.json; GyroP, 18 nov. 2026). Una semana por pecado; el anfitrión
// (dueño del pecado en las Evillious Chronicles de mothy) publica el progreso junto al ranking diario de Teto.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { BotId } from "../config";
import type { Db } from "../db/database";
import { dayKey } from "../time";

export interface SemanaPecado {
  id: string;
  nombre: string;
  emoji: string;
  anfitrion: BotId;
  inicio: string;
  fin: string;
  titulo: string;
  /** Su personaje de Evillious (anuncio de inicio). */
  personaje?: string;
  /** Qué hay que hacer para ganar (marcador y anuncio de inicio); sin ella, el pecado no se anuncia. */
  meta?: string;
  /** Foto del anfitrión durante su semana (png en el repo); sin ella, no se cambia. */
  avatar?: string;
  /** Banner del anfitrión durante su semana (png en el repo). */
  banner?: string;
  /** Foto y banner a los que vuelve al terminar (por defecto los navideños, assets/bots/navidad/<bot>_*.png). */
  volver?: string;
  volverBanner?: string;
  /** Envidia (GyroP, 10 dic. 2026): objetos recibidos por intercambio entre Papus que suman como máximo por día. */
  topeIntercambiosDia?: number;
}

export interface PecadosSettings {
  /** Publicación del evento en #novedades (id del hilo): el anfitrión anuncia ahí cada pecado al empezar. */
  anuncioHilo?: string;
  /** Perfiles de evento de los 7 anfitriones a la vez: desde/hasta (días de Chile) y días de pausa (Navidad). */
  perfiles: { desde: string; hasta: string; pausa: string[] };
  semanas: SemanaPecado[];
  avaricia: { restar: string[] };
  /** Gula: ids de los consumibles de comida (config/mercado.json). */
  gula: { comida: string[] };
  /** Ira: tope de victorias contra el mismo rival por día y lo que vale acertar una pelea (con su tope diario). */
  ira: { maxPorRival: number; pelea: number; peleasTopeDia: number };
  comentarista: {
    minimo: number;
    esperaMin: number;
    maxDiaPorPapu: number;
    retrasoSeg: number;
    fuentes: { motivo: string; canal: string }[];
    /** Soberbia: racha mínima en la difícil para que Rin la comente. */
    rachaMinima?: number;
    /** Canal (nombre) donde comenta el anfitrión de cada pecado cuando no se sabe dónde pasó (src/pecados/vigia.ts). */
    canales?: Record<string, string>;
  };
  /** Premios de cada semana: 1.º, 2.º y 3.º (sobre y Shaulitas) y del 4.º hasta top.hasta (Shaulitas). */
  premios: { puestos: { sobre?: "comun" | "raro" | "legendario"; monedas: number }[]; top: { hasta: number; monedas: number } };
  top: number;
  /**
   * El marcador también se publica en otro canal (nombre) cada `cada` actualizaciones (GyroP, 9 dic. 2026: en #general
   * cada 2). Sin esto, solo en #ranking.
   */
  marcadorTambien?: { canal: string; cada: number };
}

/** Lo que gana el puesto `puesto` (1 = primero) de la semana `s`; null fuera del top. Objetos: ids del catálogo. */
export function premioDe(settings: PecadosSettings, catalogo: { id: string; premio?: string }[], s: SemanaPecado, puesto: number): { objetos: string[]; sobre: "comun" | "raro" | "legendario" | null; monedas: number } | null {
  const p = settings.premios;
  if (puesto < 1 || puesto > Math.max(p.top.hasta, p.puestos.length)) return null;
  const fijo = p.puestos[puesto - 1];
  return {
    objetos: catalogo.filter((o) => o.premio === `pecados:${s.id}:${puesto}`).map((o) => o.id),
    sobre: fijo?.sobre ?? null,
    monedas: fijo ? fijo.monedas : p.top.monedas,
  };
}

export interface Puesto {
  userId: string;
  puntos: number;
}

const FILE = path.resolve(import.meta.dirname, "../../config/pecados.json");
const DAY_MS = 86_400_000;

export function loadPecados(file = FILE): PecadosSettings {
  const raw = JSON.parse(readFileSync(file, "utf8")) as PecadosSettings;
  for (const s of raw.semanas) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(s.fin) || s.fin < s.inicio) throw new Error(`config/pecados.json: fechas inválidas en ${s.id}`);
  }
  return raw;
}

/** Semana en curso el día `day` (AAAA-MM-DD). */
export function semanaDe(settings: PecadosSettings, day: string): SemanaPecado | null {
  return settings.semanas.find((s) => s.inicio <= day && day <= s.fin) ?? null;
}

/** Semana que terminó justo el día anterior a `day` (para anunciar su cierre). */
export function semanaTerminada(settings: PecadosSettings, day: string): SemanaPecado | null {
  return settings.semanas.find((s) => addDay(s.fin) === day) ?? null;
}

export function addDay(day: string, n = 1): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Días que quedan contando hoy (el último día cuenta como 1). */
export function diasRestantes(s: SemanaPecado, day: string): number {
  return Math.round((Date.parse(`${s.fin}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / DAY_MS) + 1;
}

/** Cuánto suma un movimiento a la Avaricia: todo lo que entra; de lo que sale, solo los motivos de `restar`. */
export function valorAvaricia(cantidad: number, motivo: string, restar: string[]): number {
  if (cantidad > 0) return cantidad;
  return restar.some((r) => motivo.startsWith(r)) ? cantidad : 0;
}

/** Tabla de la Avaricia entre `inicio` y `fin` (días en `timeZone`), de mayor a menor (solo puntajes > 0). */
export function tablaAvaricia(db: Db, settings: PecadosSettings, s: SemanaPecado, timeZone: string): Puesto[] {
  // Rango con un día de holgura a cada lado; el día exacto se filtra con la zona horaria.
  const desde = Date.parse(`${s.inicio}T00:00:00Z`) - DAY_MS;
  const hasta = Date.parse(`${s.fin}T23:59:59Z`) + DAY_MS;
  const rows = db
    .prepare("SELECT user_id, cantidad, motivo, at FROM movimientos WHERE bolsillo = 'ganadas' AND at BETWEEN ? AND ?")
    .all(desde, hasta) as { user_id: string; cantidad: number; motivo: string; at: number }[];
  const total = new Map<string, number>();
  for (const r of rows) {
    const d = dayKey(new Date(r.at), timeZone);
    if (d < s.inicio || d > s.fin) continue;
    const v = valorAvaricia(r.cantidad, r.motivo, settings.avaricia.restar);
    if (v) total.set(r.user_id, (total.get(r.user_id) ?? 0) + v);
  }
  return [...total]
    .map(([userId, puntos]) => ({ userId, puntos }))
    .filter((p) => p.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos);
}

/** Tabla del pecado de esa semana; null si su meta aún no está programada. */
export function tablaPecado(db: Db, settings: PecadosSettings, s: SemanaPecado, timeZone: string): Puesto[] | null {
  if (s.id === "avaricia") return tablaAvaricia(db, settings, s, timeZone);
  if (s.id === "soberbia") return tablaSoberbia(db, s);
  if (s.id === "gula") return tablaGula(db, settings, s, timeZone);
  if (s.id === "ira") return tablaIra(db, settings, s, timeZone);
  if (s.id === "lujuria") return tablaLujuria(db, s, timeZone);
  if (s.id === "envidia") return tablaEnvidia(db, s, timeZone);
  return null;
}

/**
 * Soberbia (GyroP, 25 nov. 2026): la racha más larga en trivia difícil de la semana (días de la cuota). Empate: gana
 * quien la logró primero.
 */
export function tablaSoberbia(db: Db, s: SemanaPecado): Puesto[] {
  const rows = db
    .prepare(
      `SELECT user_id, racha, at FROM trivia_partidas
        WHERE dificultad = 'dificil' AND day BETWEEN ? AND ? AND racha > 0
        ORDER BY racha DESC, at ASC`,
    )
    .all(s.inicio, s.fin) as { user_id: string; racha: number }[];
  const vistos = new Set<string>();
  const out: Puesto[] = [];
  for (const r of rows) {
    if (vistos.has(r.user_id)) continue;
    vistos.add(r.user_id);
    out.push({ userId: r.user_id, puntos: r.racha });
  }
  return out;
}

/** ¿Ese día los anfitriones llevan su perfil y personalidad de evento? (GyroP, 25 nov. 2026: todos a la vez, salvo Navidad). */
export function perfilesActivos(settings: PecadosSettings, day: string): boolean {
  const p = settings.perfiles;
  return p.desde <= day && day <= p.hasta && !p.pausa.includes(day);
}

/** ¿Ese bot habla ese día con su personalidad de evento? */
export function conPersonaje(settings: PecadosSettings, bot: BotId, day: string): boolean {
  return perfilesActivos(settings, day) && settings.semanas.some((s) => s.anfitrion === bot);
}

// ───────────────────────── Gula, Ira, Lujuria y Envidia (GyroP, 25 nov. 2026) ─────────────────────────

/** Rango de tiempo (ms) con un día de holgura a cada lado; el día exacto se filtra con la zona horaria. */
function rango(s: SemanaPecado): [number, number] {
  return [Date.parse(`${s.inicio}T00:00:00Z`) - DAY_MS, Date.parse(`${s.fin}T23:59:59Z`) + DAY_MS];
}

/** Suma puntos por Papu (cada evento con su hora) y ordena; en empate, quien llegó primero a ese puntaje. */
function ordenar(eventos: { userId: string; puntos: number; at: number }[]): Puesto[] {
  const total = new Map<string, { puntos: number; at: number }>();
  for (const e of [...eventos].sort((a, b) => a.at - b.at)) {
    const t = total.get(e.userId) ?? { puntos: 0, at: 0 };
    total.set(e.userId, { puntos: t.puntos + e.puntos, at: e.at });
  }
  return [...total]
    .filter(([, t]) => t.puntos > 0)
    .sort((a, b) => b[1].puntos - a[1].puntos || a[1].at - b[1].at)
    .map(([userId, t]) => ({ userId, puntos: Math.round(t.puntos * 10) / 10 }));
}

const enSemana = (s: SemanaPecado, at: number, tz: string) => {
  const d = dayKey(new Date(at), tz);
  return d >= s.inicio && d <= s.fin;
};

/** Gula: usos de consumibles de comida en la semana. */
export function tablaGula(db: Db, settings: PecadosSettings, s: SemanaPecado, timeZone: string): Puesto[] {
  const comida = settings.gula.comida;
  if (!comida.length) return [];
  const rows = db
    .prepare(`SELECT user_id, at FROM mercado_registro WHERE accion = 'uso' AND objeto IN (${comida.map(() => "?").join(",")}) AND at BETWEEN ? AND ?`)
    .all(...comida, ...rango(s)) as { user_id: string; at: number }[];
  return ordenar(rows.filter((r) => enSemana(s, r.at, timeZone)).map((r) => ({ userId: r.user_id, puntos: 1, at: r.at })));
}

/**
 * Ira: victorias 1vs1 (Némesis en todos sus juegos, también contra los Vocaloids —en esos retos el Vocaloid es el
 * retador y su victoria no cuenta—, y retos de ajedrez entre Papus), con
 * máximo `maxPorRival` contra el mismo rival por día; más las peleas acertadas (medio punto, tope diario).
 */
export function tablaIra(db: Db, settings: PecadosSettings, s: SemanaPecado, timeZone: string): Puesto[] {
  const c = settings.ira;
  const [desde, hasta] = rango(s);
  const duelos = [
    ...(db
      .prepare("SELECT ganador, CASE WHEN ganador = retador THEN rival ELSE retador END AS perdedor, terminada_at AS at FROM nemesis WHERE ganador IS NOT NULL AND NOT (casa = 1 AND ganador = retador) AND terminada_at BETWEEN ? AND ?")
      .all(desde, hasta) as { ganador: string; perdedor: string; at: number }[]),
    ...(db.prepare("SELECT ganador, perdedor, at FROM ajedrez_resultados WHERE at BETWEEN ? AND ?").all(desde, hasta) as { ganador: string; perdedor: string; at: number }[]),
  ]
    .filter((r) => enSemana(s, r.at, timeZone))
    .sort((a, b) => a.at - b.at);
  const eventos: { userId: string; puntos: number; at: number }[] = [];
  const porRival = new Map<string, number>();
  for (const r of duelos) {
    const k = `${r.ganador}|${r.perdedor}|${dayKey(new Date(r.at), timeZone)}`;
    const n = porRival.get(k) ?? 0;
    if (n >= c.maxPorRival) continue;
    porRival.set(k, n + 1);
    eventos.push({ userId: r.ganador, puntos: 1, at: r.at });
  }
  const aciertos = (
    db
      .prepare("SELECT a.user_id, p.terminada_at AS at FROM apuestas a JOIN peleas p ON p.id = a.pelea WHERE p.estado = 'terminada' AND a.lado = p.ganador AND p.terminada_at BETWEEN ? AND ?")
      .all(desde, hasta) as { user_id: string; at: number }[]
  )
    .filter((r) => enSemana(s, r.at, timeZone))
    .sort((a, b) => a.at - b.at);
  const porDia = new Map<string, number>();
  for (const r of aciertos) {
    const k = `${r.user_id}|${dayKey(new Date(r.at), timeZone)}`;
    const n = porDia.get(k) ?? 0;
    if (n + c.pelea > c.peleasTopeDia) continue;
    porDia.set(k, n + c.pelea);
    eventos.push({ userId: r.user_id, puntos: c.pelea, at: r.at });
  }
  return ordenar(eventos);
}

/** Lujuria: bodas ganadas en la semana (con las Vocaloids y con Mango). */
export function tablaLujuria(db: Db, s: SemanaPecado, timeZone: string): Puesto[] {
  const rows = db.prepare("SELECT user_id, inicio AS at FROM bodas WHERE inicio BETWEEN ? AND ?").all(...rango(s)) as { user_id: string; at: number }[];
  return ordenar(rows.filter((r) => enSemana(s, r.at, timeZone)).map((r) => ({ userId: r.user_id, puntos: 1, at: r.at })));
}

/**
 * Envidia (GyroP, 10 dic. 2026): objetos distintos que le llegaron al Papu en la semana, de cualquier origen (también
 * membresía), aunque ya los hubiera tenido antes de la semana. Cada objeto suma una sola vez por Papu (la primera vez que
 * le llega en la semana): entregarlo y recuperarlo no vuelve a sumar. Por intercambio entre Papus, hasta
 * `topeIntercambiosDia` al día (los que pasan el tope no suman, pero el objeto puede sumar si le vuelve a llegar otro día).
 */
export function tablaEnvidia(db: Db, s: SemanaPecado, timeZone: string): Puesto[] {
  const rows = db.prepare("SELECT user_id, objeto_id, origen, at FROM objetos_llegadas WHERE at BETWEEN ? AND ? ORDER BY at").all(...rango(s)) as { user_id: string; objeto_id: string; origen: string; at: number }[];
  const vistos = new Set<string>();
  // Intercambios entre Papus: como mucho `topeIntercambiosDia` al día (que dos amigos no se pasen la colección entera).
  const porIntercambio = new Map<string, number>();
  const tope = s.topeIntercambiosDia ?? Infinity;
  const eventos = rows.filter((r) => {
    const k = `${r.user_id}|${r.objeto_id}`;
    if (!enSemana(s, r.at, timeZone) || vistos.has(k)) return false;
    if (r.origen.startsWith("intercambio")) {
      const d = `${r.user_id}|${dayKey(new Date(r.at), timeZone)}`;
      const n = porIntercambio.get(d) ?? 0;
      if (n >= tope) return false;
      porIntercambio.set(d, n + 1);
    }
    vistos.add(k);
    return true;
  });
  return ordenar(eventos.map((r) => ({ userId: r.user_id, puntos: 1, at: r.at })));
}
