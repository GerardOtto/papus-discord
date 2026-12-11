// Buscar Papus por nombre (celular de Neru: retar, donar, intercambiar; 2 dic. 2026). La búsqueda de Discord solo
// encuentra nombres que EMPIEZAN con lo escrito y con las mismas letras, así que «kathy» no daba con «☆𝐤𝐚𝐭𝐡𝐲☆». Aquí
// se pliegan las letras de adorno (negritas, cursivas, small caps, círculos, anchas, letras griegas o cirílicas que se
// parecen) a letras simples, se ignoran símbolos y tildes y se busca en cualquier parte del nombre.

/** Letras que NFKC no convierte pero que se usan como adorno (small caps, cirílico y griego parecidos). */
const PARECIDAS: Record<string, string> = {
  ᴀ: "a", ʙ: "b", ᴄ: "c", ᴅ: "d", ᴇ: "e", ꜰ: "f", ɢ: "g", ʜ: "h", ɪ: "i", ᴊ: "j", ᴋ: "k", ʟ: "l", ᴍ: "m", ɴ: "n", ᴏ: "o",
  ᴘ: "p", ǫ: "q", ʀ: "r", ꜱ: "s", ᴛ: "t", ᴜ: "u", ᴠ: "v", ᴡ: "w", ʏ: "y", ᴢ: "z",
  а: "a", в: "b", е: "e", ё: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", і: "i", ј: "j", ѕ: "s",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x", ω: "w",
  ɑ: "a", ɡ: "g", ı: "i", ȷ: "j", ʃ: "s", ƙ: "k", ƚ: "l", ԋ: "h", ყ: "y",
};

/** El cirílico también como se lee («танк» → «tank»), por si escriben lo que dice y no lo que parece. */
const FONETICA: Record<string, string> = { в: "v", н: "n", р: "r", с: "s", у: "u", х: "h", и: "i", л: "l", д: "d", г: "g", п: "p", з: "z", б: "b", ы: "y", я: "ya", ю: "yu" };

/** El nombre en letras simples: «☆𝐤𝐚𝐭𝐡𝐲☆» → «kathy», «VodkaTанк» → «vodkatahk» (y, con fonética, «vodkatank»). */
export function plegarNombre(nombre: string, fonetica = false): string {
  const base = nombre
    .normalize("NFKC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
  let out = "";
  for (const ch of base) out += (fonetica ? FONETICA[ch] : undefined) ?? PARECIDAS[ch] ?? ch;
  return out.replace(/[^\p{L}\p{N}]/gu, "");
}

export interface PapuBuscable {
  id: string;
  /** Nombres por los que se le puede encontrar (apodo del servidor, nombre global, usuario). El primero se muestra. */
  nombres: string[];
}

/**
 * Los que coinciden con lo escrito, primero los que empiezan así. Sin letras útiles en la búsqueda (solo símbolos), nadie.
 */
export function buscarPapusPorNombre<T extends PapuBuscable>(papus: Iterable<T>, q: string, limite = 15): T[] {
  const buscado = plegarNombre(q);
  if (!buscado) return [];
  const empieza: T[] = [];
  const contiene: T[] = [];
  for (const p of papus) {
    const plegados = p.nombres.flatMap((n) => [plegarNombre(n), plegarNombre(n, true)]);
    if (plegados.some((n) => n.startsWith(buscado))) empieza.push(p);
    else if (plegados.some((n) => n.includes(buscado))) contiene.push(p);
  }
  return [...empieza, ...contiene].slice(0, limite);
}
