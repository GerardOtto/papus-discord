// Reemplazo de @napi-rs/canvas en el navegador (editor de la tarjeta, plan del 10 dic. 2026). El dibujo de la tarjeta
// (src/levels/card.ts, src/coins/) usa la API de canvas estándar; lo único propio de Node es cargar imágenes y
// fuentes, que aquí salen de URLs (ver ./fs.ts: los "archivos" son direcciones de /tarjeta/a/).

export const Image = globalThis.Image;

const cargadas = new Map<string, Promise<HTMLImageElement>>();

/** Carga una imagen desde una URL (las rutas de archivo ya llegan convertidas por ./fs.ts). */
export function loadImage(src: string | Uint8Array): Promise<HTMLImageElement> {
  if (typeof src !== "string") return Promise.reject(new Error("En el navegador las imágenes se cargan por URL"));
  let p = cargadas.get(src);
  if (!p) {
    p = new Promise((ok, mal) => {
      const img = new globalThis.Image();
      img.crossOrigin = "anonymous";
      img.onload = () => ok(img);
      img.onerror = () => mal(new Error(`no cargó ${src}`));
      img.src = src;
    });
    cargadas.set(src, p);
  }
  return p;
}

export function createCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Las fuentes de la tarjeta las pone el navegador (y Noto Sans Math, la página con @font-face). */
export const GlobalFonts = { registerFromPath: () => true };
