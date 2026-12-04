// Imágenes del divorcio (GyroP, 1 dic. 2026; maquetas elegidas: la foto rota y el recibo de la cobradora).
//  - fotoRotaGif: el banner de la boda se rasga en dos; la mitad del Papu queda en gris y abajo sale cuánto duró la
//    boda y el récord del servidor. GIF de una pasada (se queda en el último cuadro).
//  - reciboPng: el ticket de Cobranzas Neru de cada cuota de la pensión, con Neru al lado.
// Todo el texto va centrado por su dibujo real y se achica si no cabe.
import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import * as gifencModule from "gifenc";
import { centerText } from "../coins/arte";
import { fitText, FONT, roundRect } from "../levels/card";

// gifenc es CommonJS: Node lo entrega entero en `default`; vitest usa su versión ESM, con las funciones sueltas.
const { applyPalette, GIFEncoder, quantize } = "quantize" in gifencModule && typeof gifencModule.quantize === "function" ? gifencModule : gifencModule.default;

const MONO = `"Consolas", "DejaVu Sans Mono", "Courier New", ${FONT}`;
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(Math.round(n));

/** Achica la letra hasta que el texto quepa en `max` (desde `size`, mínimo 10 px). */
function fitFont(ctx: SKRSContext2D, text: string, weight: string, size: number, family: string, max: number): void {
  let s = size;
  do ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > max && --s > 10);
}

// ───────────────────────── foto rota ─────────────────────────

export const FOTO_W = 800;
export const FOTO_H = 400;
const CAPTION_H = 64;

/** Borde rasgado: x (0-1) de cada punto, de arriba abajo. */
const TEAR = [0.52, 0.47, 0.54, 0.46, 0.55, 0.47, 0.53, 0.48];

function tearPath(ctx: SKRSContext2D, left: boolean, w: number, h: number): void {
  ctx.beginPath();
  const pts = TEAR.map((x, i) => [x * w, (i / (TEAR.length - 1)) * h] as const);
  if (left) {
    ctx.moveTo(0, 0);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(0, h);
  } else {
    ctx.moveTo(w, 0);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(w, h);
  }
  ctx.closePath();
}

/** Copia en gris (para la mitad del Papu). */
function grayOf(img: Image, w: number, h: number) {
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const g = Math.round((px[i]! * 0.3 + px[i + 1]! * 0.59 + px[i + 2]! * 0.11) * 0.85);
    px[i] = px[i + 1] = px[i + 2] = g;
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

export interface FotoRotaData {
  /** PNG del banner de la boda (el mismo de cuando se casaron). */
  banner: Buffer;
  /** "La boda duró 3 h 12 min" */
  duracion: string;
  /** "Récord del servidor: 11 min" (null si esta es la primera). */
  record: string | null;
}

/** "3 h 12 min", "11 min", "45 s". */
export function duracionTexto(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return `${Math.max(1, Math.round(ms / 1000))} s`;
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}

export async function fotoRotaGif(d: FotoRotaData): Promise<Buffer> {
  const W = FOTO_W, H = FOTO_H;
  const img = await loadImage(d.banner);
  const gray = grayOf(img, W, H);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const frames: { data: Uint8ClampedArray; delay: number }[] = [];
  const push = (delay: number) => frames.push({ data: ctx.getImageData(0, 0, W, H).data, delay });

  const draw = (t: number, caption: boolean) => {
    const e = 1 - (1 - t) ** 3;
    ctx.fillStyle = "#1d1620";
    ctx.fillRect(0, 0, W, H);
    const half = (left: boolean) => {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.translate((left ? -1 : 1) * 26 * e, (left ? 6 : 10) * e);
      ctx.rotate(((left ? -3 : 4) * Math.PI * e) / 180);
      ctx.scale(1 - 0.1 * e, 1 - 0.1 * e);
      ctx.translate(-W / 2, -H / 2);
      tearPath(ctx, left, W, H);
      ctx.save();
      ctx.clip();
      ctx.drawImage(img, 0, 0, W, H);
      if (!left && e > 0) {
        ctx.globalAlpha = e;
        ctx.drawImage(gray, 0, 0);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      // Borde blanco del papel rasgado.
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 3;
      tearPath(ctx, left, W, H);
      ctx.stroke();
      ctx.restore();
    };
    half(true);
    half(false);
    if (!caption) return;
    ctx.fillStyle = "rgba(10, 6, 12, 0.82)";
    ctx.fillRect(0, H - CAPTION_H, W, CAPTION_H);
    const text = `💔 La boda duró ${d.duracion}${d.record ? `  ·  ${d.record}` : ""}`;
    fitFont(ctx, text, "bold", 26, FONT, W - 48);
    ctx.fillStyle = "#ffffff";
    // Centrado por el ancho que mide el texto (con el emoji al inicio, el dibujo real da un ancho falso).
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, W / 2, H - CAPTION_H / 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  };

  draw(0, false);
  push(900);
  const N = 10;
  for (let f = 1; f <= N; f++) {
    draw(f / N, false);
    push(55);
  }
  draw(1, true);
  push(10_000);

  const first = frames[0]!.data, last = frames[frames.length - 1]!.data;
  const sample = new Uint8Array(first.length * 2);
  sample.set(first, 0);
  sample.set(last, first.length);
  const palette = quantize(sample, 256);
  const gif = GIFEncoder();
  // repeat -1 = sin bucle: se rasga una vez y queda rota.
  frames.forEach((fr, i) => gif.writeFrame(applyPalette(fr.data, palette), W, H, { palette: i === 0 ? palette : undefined, delay: fr.delay, repeat: i === 0 ? -1 : undefined }));
  gif.finish();
  return Buffer.from(gif.bytes());
}

// ───────────────────────── recibo de Neru ─────────────────────────

export const RECIBO_W = 980;
export const RECIBO_H = 860;

export interface ReciboData {
  papu: string;
  /** Quién cobra en el texto (la Vocaloid o Piña). */
  acreedora: string;
  /** "Cuota 2 de 3" o "Atrasada". */
  cuota: string;
  /** "4 baguettes" */
  comida: string;
  cobrado: number;
  embargado: number;
  saldo: number;
  saldada: boolean;
  /** "1 dic. 2026" */
  fecha: string;
  /** Figura de Neru (PNG con transparencia) o null. */
  neru: Buffer | null;
}

export async function reciboPng(d: ReciboData): Promise<Buffer> {
  const W = RECIBO_W, H = RECIBO_H;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#2b2a2f");
  bg.addColorStop(1, "#17161a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Ticket con el borde de abajo en zigzag.
  const tx = 50, ty = 40, tw = 470, th = 760;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx + tw, ty);
  const teeth = 14;
  for (let i = 0; i <= teeth; i++) ctx.lineTo(tx + tw - (i * tw) / teeth, ty + th - (i % 2 ? 0 : 14));
  ctx.closePath();
  ctx.fillStyle = "#fbfbf6";
  ctx.fill();
  ctx.restore();

  const cx = tx + tw / 2;
  const left = tx + 34, right = tx + tw - 34, inner = right - left;
  let y = ty + 70;
  ctx.fillStyle = "#151515";
  fitFont(ctx, "COBRANZAS NERU", "bold", 40, MONO, inner);
  centerText(ctx, "COBRANZAS NERU", cx, y);
  y += 40;
  fitFont(ctx, "«No acepto promesas»", "", 22, MONO, inner);
  centerText(ctx, "«No acepto promesas»", cx, y);
  y += 30;
  const rule = () => {
    ctx.save();
    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = "#151515";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.restore();
    y += 42;
  };
  const row = (a: string, b: string, bold = false) => {
    ctx.font = `${bold ? "bold " : ""}24px ${MONO}`;
    const bw = Math.min(ctx.measureText(b).width, inner * 0.55);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(fitText(ctx, a, inner - bw - 16), left, y);
    ctx.textAlign = "right";
    ctx.fillText(fitText(ctx, b, inner * 0.55), right, y);
    ctx.textAlign = "left";
    y += 38;
  };
  rule();
  row("Deudor@", d.papu);
  row("Acreedora", d.acreedora);
  row("Fecha", d.fecha);
  rule();
  row(d.cuota, d.comida);
  row("Cobrado hoy", `${fmt(d.cobrado)}`);
  row("Embargado", `${fmt(d.embargado)}`);
  rule();
  row("SALDO", `${fmt(d.saldo)} Shaulitas`, true);
  y += 30;

  // Sello: PAGADO o EN DEUDA.
  ctx.save();
  ctx.translate(cx, y + 50);
  ctx.rotate((-10 * Math.PI) / 180);
  const sello = d.saldada ? "PAGADO" : "EN DEUDA";
  const color = d.saldada ? "#1f8a46" : "#c62832";
  ctx.font = `bold 64px ${FONT}`;
  const sw = ctx.measureText(sello).width + 50;
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  roundRect(ctx, -sw / 2, -50, sw, 100, 14);
  ctx.stroke();
  ctx.fillStyle = color;
  centerText(ctx, sello, 0, 0);
  ctx.restore();

  if (d.neru) {
    const neru = await loadImage(d.neru);
    // A la derecha del ticket, sin taparlo.
    const h = 600, w = Math.min((neru.width / neru.height) * h, W - (tx + tw) - 10);
    const hh = (neru.height / neru.width) * w;
    ctx.drawImage(neru, W - w - 5, H - hh, w, hh);
  }
  return canvas.toBuffer("image/png");
}
