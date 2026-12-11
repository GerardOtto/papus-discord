// Vista previa de la tarjeta en el navegador (plan del 10 dic. 2026): el editor (/tarjeta/) dibuja la tarjeta con el
// MISMO código que la VM (src/levels/card.ts y src/coins/), animada, cada vez que el Papu toca un objeto. La VM ya no
// dibuja vistas previas: solo aplica lo elegido al guardar. npm run worker:deploy lo arma en /tarjeta/dibujo.js
// (esbuild, con worker/tarjeta/shims/ en lugar de @napi-rs/canvas, node:fs y node:path).
import { CARD_FRAMES, CARD_H, CARD_W, drawFrame, type CardData, type CardEquip, type CardImages } from "../../../src/levels/card";
import { toCardEquip } from "../../../src/coins/equip";
import type { Objeto } from "../../../src/coins/rules";
import { loadImage } from "../shims/canvas";

/** Lo que manda la VM al abrir el editor para dibujar (src/discord/tarjeta-web.ts, `datosDibujo`). */
export interface DatosDibujo {
  card: Omit<CardData, "avatar" | "background">;
  /** data: URL (JPEG/PNG) o null. */
  avatar: string | null;
  fondo: string | null;
  fundador: number | null;
  /** Título propio de su membresía (manda sobre el título equipado, como en /nivel). */
  tituloPropio: string | null;
}

export interface EleccionDibujo {
  fondo: string | null;
  borde: string | null;
  barra: string | null;
  nombre: string | null;
  aro: string | null;
  titulo: string | null;
  insignias: string[];
  lado: "izquierda" | "derecha";
}

const RANURAS = ["fondo", "borde", "barra", "nombre", "aro", "titulo"] as const;
/** Duración de una vuelta de la animación, como el GIF de Discord (24 cuadros de 60 ms). */
const VUELTA_MS = CARD_FRAMES * 60;

let catalogo: Map<string, Objeto> | null = null;
let datos: DatosDibujo | null = null;
let imagenes: CardImages = { avatar: null, background: null };
let lienzo: HTMLCanvasElement | null = null;
let equipo: CardEquip = {};
let card: CardData | null = null;
let marco = 0;
let version = 0;

const cargar = (src: string | null) => (src ? loadImage(src).catch(() => null) : Promise.resolve(null));
let pidiendoCatalogo: Promise<Map<string, Objeto>> | null = null;

/**
 * Prepara el dibujo: catálogo, avatar y fondo propio. El editor lo llama una vez; el inicio del celular, cada vez que
 * vuelve a armar la pantalla (el catálogo se pide una sola vez y las imágenes quedan en memoria).
 */
async function preparar(canvas: HTMLCanvasElement, d: DatosDibujo): Promise<void> {
  cancelAnimationFrame(marco);
  lienzo = canvas;
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  datos = d;
  pidiendoCatalogo ??= fetch("/tarjeta/objetos.json")
    .then((r) => r.json() as Promise<Objeto[]>)
    .then((objetos) => new Map(objetos.map((o) => [o.id, o])));
  pidiendoCatalogo.catch(() => (pidiendoCatalogo = null));
  const [cat, avatar, background] = await Promise.all([pidiendoCatalogo, cargar(d.avatar), cargar(d.fondo)]);
  catalogo = cat;
  imagenes = { avatar, background } as unknown as CardImages;
}

/** Lo elegido como lo dibuja la tarjeta (las mismas ranuras que elegidos() en la VM, sin mirar si lo tiene). */
function equipoDe(e: EleccionDibujo, maxInsignias: number): Map<string, Objeto> {
  const m = new Map<string, Objeto>();
  for (const r of RANURAS) {
    const o = e[r] ? catalogo!.get(e[r]!) : undefined;
    if (o && o.tipo === r) m.set(r, o);
  }
  let n = 0;
  for (const id of [...new Set(e.insignias)].slice(0, maxInsignias)) {
    const o = catalogo!.get(id);
    if (o?.tipo === "insignia") m.set(`insignia${++n}`, o);
  }
  return m;
}

/** Dibuja lo elegido (y lo anima si algo se mueve). Si se llama de nuevo antes de terminar, gana la última. */
async function mostrar(e: EleccionDibujo, maxInsignias = 3): Promise<void> {
  if (!catalogo || !datos || !lienzo) return;
  const mia = ++version;
  const eq = await toCardEquip(equipoDe(e, maxInsignias), datos.fundador);
  if (mia !== version) return;
  if (datos.tituloPropio) eq.titulo = { texto: datos.tituloPropio, color: "#FFD86B" };
  equipo = eq;
  card = { ...datos.card, avatar: null, background: null, lado: e.lado } as CardData;
  cancelAnimationFrame(marco);
  const el = lienzo;
  const ctx = el.getContext("2d")!;
  const cuadro = (ms: number) => {
    // El inicio del celular cambia de pantalla sin avisar: si el lienzo ya no está, deja de animar.
    if (!el.isConnected) return;
    ctx.clearRect(0, 0, CARD_W, CARD_H);
    // Mismo código que la VM; el contexto del navegador tiene la misma API que el de @napi-rs/canvas.
    drawFrame(ctx as never, card!, imagenes, equipo, equipo.animado ? (ms % VUELTA_MS) / VUELTA_MS : 0);
    if (el !== lienzo) return;
    if (equipo.animado) marco = requestAnimationFrame(cuadro);
  };
  cuadro(performance.now());
}

declare global {
  interface Window {
    TarjetaDibujo: { preparar: typeof preparar; mostrar: typeof mostrar };
  }
}
window.TarjetaDibujo = { preparar, mostrar };
