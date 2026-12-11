// Preguntas de la renovación de votos (GyroP, 3 dic. 2026; PLAN §3.2): «¿cuánto me conoces?». Cada candidato tiene las
// preguntas de opciones de la trivia que lo nombran (en la pregunta o en la respuesta; sin audio ni imagen, porque son
// 15 segundos) y, los que casi no salen en la trivia, las escritas en content/bodas-renovacion.json (solo lore).
// El nombre dentro de un título de canción no cuenta (6 dic. 2026: a flower le salió «Len canta una de estas» porque la
// respuesta era «Fire◎Flower»): se quitan los «títulos» de la pregunta y no vale una respuesta que es un título.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Question } from "../trivia/rules";
import type { BrideId } from "./rules";

export interface PreguntaVotos {
  texto: string;
  correcta: string;
  otras: string[];
  /** Papu que propuso la pregunta de la trivia (sale debajo). */
  credito?: string;
}

/** Cómo se nombra a cada candidato en la trivia (minúsculas, salvo IA: «IA» también es inteligencia artificial). */
const NOMBRES: Record<string, RegExp> = {
  teto: /\b(teto|kasane)\b/i,
  miku: /\b(miku|hatsune)\b/i,
  luka: /\b(luka|megurine)\b/i,
  neru: /\b(neru|akita)\b/i,
  haku: /\b(haku|yowane)\b/i,
  rin: /\b(rin)\b/i,
  len: /\b(len)\b/i,
  kaito: /\bkaito\b/i,
  meiko: /\bmeiko\b/i,
  gumi: /\b(gumi|megpoid)\b/i,
  gakupo: /\b(gakupo|gackpo|kamui)\b/i,
  ia: /(?<![\p{L}])IA(?![\p{L}])(?! es una)/u,
  flower: /\bflower\b/i,
  adachirei: /\badachi\b/i,
  ruko: /\b(ruko|yokune)\b/i,
  defoko: /\b(defoko|utane)\b/i,
  momo: /\b(momo|momone)\b/i,
  kanon: /\bkanon\b/i,
  anon: /\banon\b/i,
  mango: /\bmango(9374)?\b/i,
};

/** Frases que usan «IA» como inteligencia artificial: no son de IA (la Vocaloid). */
const IA_ARTIFICIAL = /(una|la|las|con|por|de) IA\b|inteligencia artificial/i;

const EXTRA_FILE = path.resolve(import.meta.dirname, "../../content/bodas-renovacion.json");

export function loadPreguntasExtra(file = EXTRA_FILE): Partial<Record<BrideId, PreguntaVotos[]>> {
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  const out: Partial<Record<BrideId, PreguntaVotos[]>> = {};
  for (const [k, v] of Object.entries(raw)) if (!k.startsWith("$")) out[k as BrideId] = v as PreguntaVotos[];
  return out;
}

/** Lo que va entre «comillas» (títulos de canciones, álbumes, videos). */
const TITULO = /«[^»]*»/g;

/** Todos los títulos que la trivia pone entre «comillas», normalizados (para saber si una respuesta es un título). */
function titulos(trivia: readonly Question[]): Set<string> {
  const out = new Set<string>();
  for (const q of trivia) for (const m of `${q.text} ${q.answer}`.matchAll(TITULO)) out.add(norm(m[0].slice(1, -1)));
  return out;
}

const norm = (s: string) => s.trim().toLowerCase();

/** ¿La pregunta es sobre el candidato? Lo nombra fuera de los títulos (en la pregunta, o en una respuesta que no es un título). */
export function nombraA(re: RegExp, q: Pick<Question, "text" | "answer">, esTitulo: (s: string) => boolean): boolean {
  if (re.test(q.text.replace(TITULO, " "))) return true;
  const respuesta = q.answer.replace(TITULO, " ");
  return !esTitulo(q.answer) && re.test(respuesta);
}

/** Banco de cada candidato: trivia que lo nombra + las escritas. Sin repetir el texto. */
export function bancoVotos(candidatos: readonly BrideId[], trivia: readonly Question[], extra: Partial<Record<BrideId, PreguntaVotos[]>>): Map<BrideId, PreguntaVotos[]> {
  // Que se lean en 15 s: sin citas largas («¿qué Vocaloid dice esta línea?») ni acertijos de emojis.
  const usables = trivia.filter(
    (q) => q.kind === "opciones" && q.wrong.length >= 3 && !q.audio && !q.picture && !q.image && q.text.length <= 160 && !/dice esta l[ií]nea/i.test(q.text) && !/^\p{Extended_Pictographic}/u.test(q.text.trim()),
  );
  const conocidos = titulos(trivia);
  const esTitulo = (s: string) => conocidos.has(norm(s));
  const out = new Map<BrideId, PreguntaVotos[]>();
  for (const id of candidatos) {
    const re = NOMBRES[id];
    const lista: PreguntaVotos[] = [...(extra[id] ?? [])];
    if (re)
      for (const q of usables) {
        const t = `${q.text} ${q.answer}`;
        if (!nombraA(re, q, esTitulo) || (id === "ia" && IA_ARTIFICIAL.test(t))) continue;
        lista.push({ texto: q.text, correcta: q.answer, otras: q.wrong.slice(0, 3), ...(q.credit ? { credito: q.credit } : {}) });
      }
    const vistos = new Set<string>();
    out.set(
      id,
      lista.filter((p) => {
        const k = p.texto.trim().toLowerCase();
        if (vistos.has(k)) return false;
        vistos.add(k);
        return true;
      }),
    );
  }
  return out;
}
