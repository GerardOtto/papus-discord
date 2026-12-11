// Disparadores de personalidad (4 dic. 2026, GyroP): frases que cambian el modo de un personaje en esa respuesta.
// Los detecta el programa con reglas fijas (no el LLM) y se le pasa al personaje una nota en "Para esta respuesta".
// Sukone Tei: si tocan a Len (coqueteo, novia, "Len es de…", "olvídalo", ships con otra), entra en modo yandere
// extremo (content/personajes/tei.md describe el modo y sus límites para Papus desde 14 años).
import type { BotId } from "../config";

/** Minúsculas y sin tildes ("Mío" → "mio"), para que las reglas no dependan de cómo escriba el Papu. */
export const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const FIN = "[^.!?\\n]"; // dentro de la misma frase
const TEI_REGLAS: RegExp[] = [
  // "Len tiene novia", "Len se va a casar", "Len está enamorado de Miku", "le di un beso a Len"
  new RegExp(`\\blen\\b${FIN}{0,40}\\b(novia|pareja|esposa|casad[oa]|se caso|se va a casar|cita|enamorad[oa]|crush|beso|besos|besar)\\b`),
  new RegExp(`\\b(novio|novia|pareja|espos[oa]|crush|cita|casarme|me caso|me voy a casar|beso|besos|besar|enamorad[oa])\\b${FIN}{0,30}\\blen\\b`),
  // "amo a Len", "me gusta Len", "quiero a Len"
  /\b(amo|adoro|quiero|me gusta|me encanta|me enamore de)\s+(a\s+)?len\b/,
  // "Len es mío", "Len es de Miku" (si es de Tei, no)
  /\blen\s+(es|sera)\s+(mio|mia|solo mio|solo mia|de\s+(?!tei\b)\S+)/,
  // "Len no te quiere", "Len te odia"
  new RegExp(`\\blen\\b${FIN}{0,25}\\b(no te (quiere|ama|pela|hace caso|soporta|aguanta)|te odia|te tiene miedo)\\b`),
  // "olvida a Len", "supera a Len", "deja en paz a Len"
  new RegExp(`\\b(olvida|olvidate de|supera|superalo|deja en paz|suelta)\\b${FIN}{0,15}\\blen\\b`),
  // Ships: "Len x Miku", "Rin × Len"
  /\blen\s*[x×]\s*\S+|\S+\s*[x×]\s*len\b/,
];

/** ¿El mensaje triggerea a Tei? Lo que la empareja a ella con Len ("Len x Tei", "Len es de Tei") no cuenta. */
export function triggereaTei(mensaje: string): boolean {
  const t = normalizar(mensaje).replace(/@/g, " ");
  return TEI_REGLAS.some((re) => {
    const m = t.match(re);
    return m != null && !/\btei\b/.test(m[0]);
  });
}

export const NOTA_YANDERE =
  "MODO YANDERE ACTIVADO: lo que acaban de decir te triggereó (tocaron a Len). Esta vez responde en tu modo yandere extremo, como dice tu ficha: posesiva, obsesiva y escalofriante, con puntos suspensivos, alguna palabra en MAYÚSCULAS y la mirada fija. Respeta sus límites (nada de amenazas reales, daño, armas, sangre, muerte ni nada sexual). Si quieres, al final te recompones de golpe y vuelves a ser dulce.";

/** Notas por personaje que dispara el mensaje (solo de los que responden). */
export function notasDisparadas(mensaje: string, ids: readonly BotId[]): Partial<Record<BotId, string>> {
  const out: Partial<Record<BotId, string>> = {};
  if (ids.includes("tei") && triggereaTei(mensaje)) out.tei = NOTA_YANDERE;
  return out;
}
