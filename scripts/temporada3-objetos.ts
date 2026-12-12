// Objetos de la próxima temporada (11 dic. 2026; GyroP: «doy por terminado el desarrollo de los objetos… se puede subir
// al server pero que no se puedan obtener de ninguna manera ni que aparezcan en la tienda ni nada de nada hasta que
// empiece la tercera temporada»). Arma config/objetos-proxima.json desde la propuesta (scripts/temporada3-catalogo.ts) y
// deja las imágenes de las insignias en assets/coleccion/insignias. Ese archivo NO lo lee nadie: ni el bot
// (loadCatalog lee solo config/objetos.json), ni el worker, ni la tienda, el catálogo web, «No obtenidos», el Fan
// supremo, los sobres, las vitrinas, fabricar, el mercado o los intercambios. Al empezar la temporada 3, sus objetos se
// pasan a config/objetos.json (ver «Activar» en docs/PLAN.md §3.6).
//   npm run temporada3:objetos
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { AROS, BARRAS, BORDES, NOMBRES } from "../src/coins/arte";
import { INSIGNIAS_T3 } from "../src/coins/arte-t3-insignias";
import { loadCatalog, type Objeto } from "../src/coins/rules";
import { PERSONAJES } from "../src/coins/temas";
import { ARTE_T3, FONDOS_T3, FONDOS_VERANO, INSIGNIAS_DIBUJADAS_T3, TITULOS_T3 } from "./temporada3-catalogo";

const ROOT = path.resolve(import.meta.dirname, "..");
const COLECCION = path.join(ROOT, "assets/coleccion");
export const ARCHIVO_PROXIMA = path.join(ROOT, "config/objetos-proxima.json");
const T = "t3";
const BOTS = Object.keys(PERSONAJES).sort((a, b) => b.length - a.length);

/** «gumiurban», «lukasenbon», «adachireimoderna» → el personaje (sin invitados como Abo). */
const personajeDe = (quien: string) => BOTS.find((b) => quien.startsWith(b));
const unicos = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];

/** Personajes del arte por las palabras de su id (para el Fan supremo y los sobres de un personaje). */
const PALABRAS: [RegExp, string][] = [
  [/miku|puerro/, "miku"], [/teto|baguette/, "teto"], [/luka|atun/, "luka"], [/neru|telefono|celular/, "neru"], [/\brin\b|pollito/, "rin"],
  [/kaito/, "kaito"], [/meiko/, "meiko"], [/haku|halo/, "haku"], [/gumi|zanahoria/, "gumi"], [/gakupo|berenjena/, "gakupo"],
  [/momo|durazno/, "momo"], [/defoko|pentagrama|-nota/, "defoko"], [/ruko|mitad/, "ruko"], [/(^|-)rei(-|$)|circuito|osciloscopio|chip/, "adachirei"],
  [/tei|candado|cuchillo|bento/, "tei"],
];
const porPalabras = (id: string) => unicos(PALABRAS.filter(([re]) => re.test(id)).map(([, p]) => p));

const EMOJI: Record<string, string> = {
  sakura: "🌸", torii: "⛩️", dango: "🍡", luna: "🌕", durazno: "🍑", zanahoria: "🥕", berenjena: "🍆", nota: "🎵", candado: "🔒",
  gorra: "🎖️", mitad: "🖤", chip: "🤖", senbonzakura: "🌸", sandia: "🍉", helado: "🍨", concha: "🐚", sol: "☀️", pollito: "🐥",
  "atun-de-luka": "🐟", "baguette-de-teto": "🥖", "puerro-de-miku": "🥬", uchiwa: "🪭", soda: "🥤", flotador: "🛟", farolillo: "🏮", fuegos: "🎆",
  "corona-de-playa": "👑", "cuchillo-con-mono": "🎀", "bento-de-tei": "🍱", "cuchillo-de-tei": "🔪", "cuchillos-cruzados": "🔪",
  "diva-atun": "🐟", "diva-puerro": "🥬", "diva-baguette": "🥖", "diva-telefono": "📱", "diva-helado": "🍦", "diva-dango": "🍡",
  "diva-abanico": "🪭", "diva-caramelo": "🍭", "diva-oso": "🧸", "diva-manzana": "🍎", "diva-bebida": "🥤", "diva-botella": "🍵",
  "diva-leche": "🥛", "diva-onigiri": "🍙",
};
const DIVA_DE: Record<string, string> = {
  atun: "luka", puerro: "miku", baguette: "teto", telefono: "neru", helado: "kaito", dango: "kaito", abanico: "luka", caramelo: "rin",
  oso: "rin", manzana: "len", bebida: "neru", botella: "haku", leche: "teto", onigiri: "meiko",
};

function armar(): { temporadas: { id: string; nombre: string }[]; objetos: Objeto[] } {
  const objetos: Objeto[] = [];
  // Fondos con renders (T3 y verano), con su escena y su foto si la tienen.
  for (const [f, carpeta] of [...FONDOS_T3.map((f) => [f, "t3"] as const), ...FONDOS_VERANO.map((f) => [f, "verano"] as const)]) {
    const imagen = `fondos/${carpeta}/${f.id}.png`, foto = `fondos/${carpeta}/fotos/${f.id}.jpg`;
    const personajes = unicos(f.pjs.map((p) => personajeDe(p.split(":")[1]!.split("/")[0]!)));
    objetos.push({
      id: f.id, nombre: f.nombre, tipo: "fondo", rareza: f.rareza, origen: "render", animado: true, imagen, efecto: f.efecto, colores: f.colores,
      ...(existsSync(path.join(COLECCION, foto)) ? { foto } : {}),
      descripcion: f.foto ? `${f.descripcion} Foto: ${f.foto.credito}.` : f.descripcion,
      temporada: T, ...(personajes.length ? { personajes } : {}), ...(carpeta === "verano" ? { temas: ["verano"] } : {}),
    } as Objeto);
  }
  // Arte dibujado con código: bordes, barras, aros y nombres.
  for (const a of ARTE_T3) {
    const personajes = porPalabras(a.id);
    objetos.push({
      id: a.id, nombre: a.nombre, tipo: a.tipo, rareza: a.rareza, origen: "arte", ...(a.animado ? { animado: true } : {}), descripcion: a.descripcion,
      temporada: T, ...(personajes.length ? { personajes } : {}), ...(a.temporada === "verano" ? { temas: ["verano"] } : {}),
    } as Objeto);
  }
  // Insignias dibujadas (las «Fan supremo» como las del catálogo: exclusivas, llegan solas).
  for (const x of INSIGNIAS_DIBUJADAS_T3) {
    if (x.grupo === "supremo") {
      const p = x.id.slice("insignia-supremo-".length);
      objetos.push({
        id: x.id, nombre: x.nombre, tipo: "insignia", rareza: "exclusivo", origen: "arte", valor: PERSONAJES[p]![1], imagen: `insignias/supremo-${p}.png`,
        descripcion: `Llega sola cuando juntas todos los objetos de ${PERSONAJES[p]![0]} (sin contar los regalos). Nunca se vende ni sale en sobres. Va junto a tu nombre (hasta 3).`,
        temporada: "especial", personajes: [p],
      } as Objeto);
      continue;
    }
    const corto = (x.variante ?? x.id).slice("insignia-".length);
    const diva = corto.startsWith("diva-") ? DIVA_DE[corto.slice(5)] : undefined;
    const personajes = diva ? [diva] : porPalabras(corto);
    const valor = EMOJI[corto];
    if (!valor) throw new Error(`Falta el emoji de ${x.id}`);
    objetos.push({
      id: x.id, nombre: x.nombre, tipo: "insignia", rareza: x.rareza, origen: "arte", valor, imagen: `insignias/t3/${x.id}.png`,
      descripcion: `${x.descripcion} Va junto a tu nombre (hasta 3).`, temporada: T,
      ...(personajes.length ? { personajes } : {}), ...(x.temporada === "verano" ? { temas: ["verano"] } : {}),
    } as Objeto);
  }
  // Títulos (los de chiste, con su personaje).
  for (const x of TITULOS_T3) {
    const p = x.chiste ? x.id.slice("titulo-mi-vieja-".length) : undefined;
    const personajes = p && PERSONAJES[p] ? [p] : porPalabras(x.id.slice("titulo-".length));
    objetos.push({
      id: x.id, nombre: x.valor, tipo: "titulo", rareza: x.rareza, origen: "arte", valor: x.valor, descripcion: `${x.descripcion} Frase bajo tu nombre.`,
      temporada: T, ...(personajes.length ? { personajes } : {}), ...(x.temporada === "verano" ? { temas: ["verano"] } : {}),
    } as Objeto);
  }
  return { temporadas: [{ id: T, nombre: "Senbonzakura y verano" }], objetos };
}

/** Comprueba que todo se pueda dibujar y no choque con lo que ya hay. */
function revisar(objetos: Objeto[]): void {
  const actuales = new Set(loadCatalog().map((o) => o.id));
  const vistos = new Set<string>();
  for (const o of objetos) {
    if (actuales.has(o.id)) throw new Error(`${o.id} ya está en config/objetos.json`);
    if (vistos.has(o.id)) throw new Error(`${o.id} repetido`);
    vistos.add(o.id);
    if (o.imagen && !existsSync(path.join(COLECCION, o.imagen))) throw new Error(`${o.id}: falta assets/coleccion/${o.imagen}`);
    const reg = { borde: BORDES, barra: BARRAS, aro: AROS, nombre: NOMBRES }[o.tipo as "borde"];
    if (reg && !reg[o.id]) throw new Error(`${o.id}: no tiene dibujo`);
  }
}

if (import.meta.url === `file:///${process.argv[1]!.replace(/\\/g, "/")}`) {
  // Imágenes de las insignias (128×128), donde las busca la tarjeta.
  mkdirSync(path.join(COLECCION, "insignias/t3"), { recursive: true });
  for (const x of INSIGNIAS_DIBUJADAS_T3) {
    const c = createCanvas(128, 128);
    INSIGNIAS_T3[x.id]!(c.getContext("2d"));
    const destino = x.grupo === "supremo" ? `insignias/supremo-${x.id.slice("insignia-supremo-".length)}.png` : `insignias/t3/${x.id}.png`;
    writeFileSync(path.join(COLECCION, destino), c.toBuffer("image/png"));
  }
  const doc = armar();
  revisar(doc.objetos);
  writeFileSync(
    ARCHIVO_PROXIMA,
    `${JSON.stringify({ $comment: "Objetos de la temporada 3 (Senbonzakura, personajes nuevos y verano): ESCONDIDOS hasta que empiece. Este archivo no lo lee el bot ni el worker; al empezar la temporada se pasan a config/objetos.json. Se arma con npm run temporada3:objetos desde scripts/temporada3-catalogo.ts.", ...doc }, null, 2)}\n`,
  );
  const cuenta = new Map<string, number>();
  for (const o of doc.objetos) cuenta.set(o.tipo, (cuenta.get(o.tipo) ?? 0) + 1);
  console.log(`✔ config/objetos-proxima.json: ${doc.objetos.length} objetos (${[...cuenta].map(([t, n]) => `${n} ${t}`).join(", ")})`);
}

export { armar };
