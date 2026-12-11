// Desafíos 1vs1 de /nemesis además de la ruleta (pedido de GyroP, 23 nov. 2026; PLAN §3.12): cachipún (piedra, papel o
// tijera; idea de Piña), soborno a ciegas de Gallerian y duelo de trivia. Reglas puras: el estado vive en la columna
// `datos` de la tabla nemesis (src/nemesis/service.ts) y Discord en src/discord/nemesis.ts.
import { shuffle, shuffledOptions, type Question } from "../trivia/rules";

export type Juego = "ruleta" | "cachipun" | "soborno" | "trivia";
export const JUEGOS: readonly Juego[] = ["ruleta", "cachipun", "soborno", "trivia"];

export interface JuegosSettings {
  cachipun: { apuesta: { minima: number; maxima: number }; eleccionSegundos: number; maxRondas: number };
  /** Soborno a ciegas: cada uno elige en secreto un número de 1 a `maximo`; cada punto vale `valor` Shaulitas. */
  soborno: { valor: number; maximo: number; eleccionSegundos: number };
  trivia: { preguntas: number; segundos: number };
}

export const JUEGOS_DEFAULT: JuegosSettings = {
  cachipun: { apuesta: { minima: 10, maxima: 100 }, eleccionSegundos: 30, maxRondas: 5 },
  soborno: { valor: 10, maximo: 10, eleccionSegundos: 45 },
  trivia: { preguntas: 5, segundos: 20 },
};

export const NOMBRE_JUEGO: Record<Juego, string> = {
  ruleta: "Ruleta de Némesis",
  cachipun: "Cachipún de Némesis",
  soborno: "Soborno a ciegas de Gallerian",
  trivia: "Duelo de trivia",
};

export const EMOJI_JUEGO: Record<Juego, string> = { ruleta: "🔫", cachipun: "✊", soborno: "⚖️", trivia: "🧠" };

// ───────────────────────── cachipún ─────────────────────────

export type Mano = "piedra" | "papel" | "tijera";
export const MANOS: readonly Mano[] = ["piedra", "papel", "tijera"];
export const EMOJI_MANO: Record<Mano, string> = { piedra: "🪨", papel: "📄", tijera: "✂️" };

/** 1 = gana la primera mano, -1 = gana la segunda, 0 = empate. */
export function cachipun(a: Mano, b: Mano): 1 | 0 | -1 {
  if (a === b) return 0;
  return (a === "piedra" && b === "tijera") || (a === "papel" && b === "piedra") || (a === "tijera" && b === "papel") ? 1 : -1;
}

// ───────────────────────── trivia ─────────────────────────

export interface PreguntaDuelo {
  id: string;
  texto: string;
  opciones: string[];
  correcta: number;
  dato?: string;
  /** Papu que propuso la pregunta (sale debajo, como en /trivia). */
  credito?: string;
  /** Imagen o audio de la pregunta (ruta del archivo), como en /trivia. */
  picture?: string;
  audio?: string;
}

/** Respuesta de un jugador a una pregunta: opción elegida (-1 = no contestó) y milisegundos que tardó. */
export interface RespuestaDuelo {
  op: number;
  ms: number;
}

/** Aciertos y tiempo total (solo de los aciertos) de cada jugador. */
export function marcadorTrivia(preguntas: readonly PreguntaDuelo[], resp: readonly (readonly [RespuestaDuelo | null, RespuestaDuelo | null])[]): [{ aciertos: number; ms: number }, { aciertos: number; ms: number }] {
  const out: [{ aciertos: number; ms: number }, { aciertos: number; ms: number }] = [
    { aciertos: 0, ms: 0 },
    { aciertos: 0, ms: 0 },
  ];
  preguntas.forEach((p, k) => {
    for (const j of [0, 1] as const) {
      const r = resp[k]?.[j];
      if (r && r.op === p.correcta) {
        out[j].aciertos++;
        out[j].ms += r.ms;
      }
    }
  });
  return out;
}

/** 0 = gana el retador, 1 = el rival, null = empate exacto. Más aciertos; con los mismos, el más rápido en sus aciertos. */
export function ganadorTrivia(m: ReturnType<typeof marcadorTrivia>): 0 | 1 | null {
  if (m[0].aciertos !== m[1].aciertos) return m[0].aciertos > m[1].aciertos ? 0 : 1;
  if (m[0].aciertos === 0 || m[0].ms === m[1].ms) return null;
  return m[0].ms < m[1].ms ? 0 : 1;
}

// ───────────────────────── soborno ─────────────────────────

/**
 * Soborno a ciegas: gana el soborno más alto y se lleva el suyo + el del otro menos la tajada de Gallerian (la misma
 * de Némesis, sobre el soborno del perdedor). Empate: Gallerian se queda con los dos (el juez corrupto gana siempre).
 */
export function repartoSoborno(tajadaPct: number, a: number, b: number): { ganador: 0 | 1 | null; premio: number; tajada: number } {
  if (a === b) return { ganador: null, premio: 0, tajada: a + b };
  const [alto, bajo] = a > b ? [a, b] : [b, a];
  const tajada = Math.round(bajo * tajadaPct);
  return { ganador: a > b ? 0 : 1, premio: alto + bajo - tajada, tajada };
}

/**
 * Preguntas del duelo de trivia: de opciones, solo texto (sin audio ni imagen, para que los dos las vean igual en el
 * mensaje) y de dificultad fácil o media. Las opciones ya van revueltas.
 */
export function preguntasDuelo(banco: readonly Question[], n: number, rnd: () => number = Math.random): PreguntaDuelo[] {
  // Con imagen o audio también (como /trivia, GyroP 23 nov. 2026); las siluetas no, porque se dibujan aparte.
  const aptas = banco.filter((q) => q.kind === "opciones" && !q.image && q.level !== "dificil" && q.wrong.length >= 3 && q.text.length <= 300);
  return shuffle(aptas, rnd)
    .slice(0, n)
    .map((q) => {
      const { options, correct } = shuffledOptions(q, rnd);
      return { id: q.id, texto: q.text, opciones: options, correcta: correct, ...(q.fact ? { dato: q.fact } : {}), ...(q.credit ? { credito: q.credit } : {}), ...(q.picture ? { picture: q.picture } : {}), ...(q.audio ? { audio: q.audio } : {}) };
    });
}
