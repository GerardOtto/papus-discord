// Banners de los desafíos nuevos de /nemesis y del Tribunal de Gallerian (elegidos por GyroP el 23 nov. 2026 entre
// las muestras de scripts/muestras-banners.ts). Cuadros del PV de Judgment of Corruption en assets/nemesis/pv y manos
// de Twemoji en assets/nemesis/manos (CC-BY 4.0). Sin renders de Diva-a-Render y sin emojis de color (en la VM el
// canvas no los pinta). Soborno: A y B; duelo: A y C; trivia: B; tribunal: A y C (alternativos al azar).
import path from "node:path";
import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT, roundRect } from "../levels/card";

const ASSETS = path.resolve(import.meta.dirname, "../../assets/nemesis");
const TITLE = `"Bahnschrift", "Noto Sans Display", ${FONT}`;
export const JB_W = 1200;
export const JB_H = 600;
const W = JB_W, H = JB_H;

export interface JugadorBanner {
  name: string;
  avatar: Buffer | null;
}

const cache = new Map<string, Promise<Image>>();
const asset = (rel: string) => {
  if (!cache.has(rel)) cache.set(rel, loadImage(path.join(ASSETS, rel)));
  return cache.get(rel)!;
};
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);

// ───────────────────────── utilidades de dibujo ─────────────────────────

function cover(ctx: SKRSContext2D, im: Image, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5): void {
  const s = Math.max(w / im.width, h / im.height);
  const sw = w / s, sh = h / s;
  ctx.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h);
}

async function avatar(ctx: SKRSContext2D, p: JugadorBanner, cx: number, cy: number, r: number, ring: string, ringW = 6): Promise<void> {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, r + ringW, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const im = p.avatar ? await loadImage(p.avatar).catch(() => null) : null;
  if (im) ctx.drawImage(im, cx - r, cy - r, r * 2, r * 2);
  else {
    ctx.fillStyle = "#3a2c4a";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    text(ctx, (p.name.trim()[0] ?? "?").toUpperCase(), cx, cy + r * 0.35, r, "#ffffff", { align: "center" });
  }
  ctx.restore();
}

function fit(ctx: SKRSContext2D, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function text(ctx: SKRSContext2D, s: string, x: number, y: number, size: number, color: string, o: { align?: "left" | "center" | "right"; weight?: string; glow?: string; stroke?: string; max?: number } = {}): void {
  ctx.save();
  ctx.font = `${o.weight ?? "bold"} ${size}px ${TITLE}`;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = "alphabetic";
  const t = o.max ? fit(ctx, s, o.max) : s;
  if (o.glow) {
    ctx.shadowColor = o.glow;
    ctx.shadowBlur = 18;
  }
  if (o.stroke) {
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(4, size / 8);
    ctx.strokeStyle = o.stroke;
    ctx.strokeText(t, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
  ctx.restore();
}

function chip(ctx: SKRSContext2D, s: string, x: number, y: number, bg: string, fg = "#fff", size = 22, align: "left" | "center" = "left"): number {
  ctx.font = `bold ${size}px ${TITLE}`;
  const w = ctx.measureText(s).width + size * 1.2, h = size * 1.7;
  const x0 = align === "center" ? x - w / 2 : x;
  roundRect(ctx, x0, y, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(s, x0 + size * 0.6, y + h / 2 + 1);
  return w;
}

function shade(ctx: SKRSContext2D, stops: [number, string][]): void {
  const g = ctx.createLinearGradient(0, 0, W, 0);
  for (const [k, c] of stops) g.addColorStop(k, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function vignette(ctx: SKRSContext2D, a: number): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

async function manos(ctx: SKRSContext2D, cx: number, cy: number, gap: number, s: number): Promise<void> {
  for (const [k, t] of (["piedra", "papel", "tijera"] as const).entries()) {
    const im = await asset(`manos/${t}.png`);
    const z = s * 1.25;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(im, cx + (k - 1) * gap - z / 2, cy - z / 2, z, z);
    ctx.restore();
  }
}

function lienzo() {
  const canvas = createCanvas(W, H);
  return { canvas, ctx: canvas.getContext("2d") };
}

export interface BannerDuelo {
  retador: JugadorBanner;
  rival: JugadorBanner;
  /** Lo que pone cada uno (0 en el soborno, que no tiene apuesta fija). */
  apuesta: number;
}

// ───────────────────────── soborno a ciegas ─────────────────────────

export async function bannerSoborno(o: BannerDuelo & { valor: number; maximo: number }, variante: "a" | "b"): Promise<Buffer> {
  const { canvas, ctx } = lienzo();
  const papus = [o.retador, o.rival];
  if (variante === "a") {
    // Cuadro favorito de GyroP: Gallerian sonriendo con el saco al hombro.
    cover(ctx, await asset("pv/nunca.png"), 0, 0, W, H, 0.5, 0.35);
    shade(ctx, [[0, "rgba(10,8,14,0.92)"], [0.38, "rgba(10,8,14,0.7)"], [0.55, "rgba(10,8,14,0.05)"], [1, "rgba(10,8,14,0)"]]);
    text(ctx, "GALLERIAN JUZGA", 60, 92, 26, "#ffd86b", { weight: "600" });
    text(ctx, "SOBORNO", 56, 170, 84, "#ffffff", { glow: "rgba(255,216,107,0.5)" });
    text(ctx, "A CIEGAS", 56, 250, 84, "#ffd86b", { glow: "rgba(255,216,107,0.6)" });
    for (const [k, p] of papus.entries()) {
      const y = 290 + k * 96;
      await avatar(ctx, p, 110, y + 40, 40, "#ffd86b", 4);
      text(ctx, p.name, 170, y + 52, 38, "#fff", { max: 150 });
      text(ctx, "?  Shaulitas", 330, y + 52, 32, "#ffd86b", { weight: "600" });
    }
    chip(ctx, `1 = ${o.valor} Shaulitas · el más alto gana`, 60, 508, "rgba(255,216,107,0.92)", "#1a1020", 20);
    chip(ctx, "Empate: Gallerian se queda todo", 470, 508, "rgba(180,30,50,0.92)", "#fff", 20);
  } else {
    cover(ctx, await asset("pv/codicia.png"), 0, 0, W, H);
    ctx.fillStyle = "rgba(15,5,10,0.55)";
    ctx.fillRect(0, 0, W, H);
    vignette(ctx, 0.75);
    text(ctx, "SOBORNO A CIEGAS", W / 2, 100, 76, "#ffd86b", { align: "center", stroke: "rgba(40,10,0,0.9)", glow: "rgba(255,150,0,0.6)" });
    text(ctx, `Pásale a Gallerian un número secreto del 1 al ${o.maximo}`, W / 2, 148, 28, "#fff", { align: "center", weight: "600" });
    for (const [k, p] of papus.entries()) {
      const cx = k ? 900 : 300;
      await avatar(ctx, p, cx, 300, 92, k ? "#ff5a6e" : "#5ad1ff", 8);
      text(ctx, p.name, cx, 445, 44, "#fff", { align: "center", stroke: "rgba(0,0,0,0.7)", max: 360 });
      // Sobre sellado
      roundRect(ctx, cx - 70, 470, 140, 86, 10);
      ctx.fillStyle = "#f3e2b8";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 70, 474);
      ctx.lineTo(cx, 520);
      ctx.lineTo(cx + 70, 474);
      ctx.strokeStyle = "#b8935a";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, 520, 16, 0, Math.PI * 2);
      ctx.fillStyle = "#b3122e";
      ctx.fill();
    }
    text(ctx, "VS", W / 2, 320, 90, "#ffffff", { align: "center", stroke: "#b3122e", glow: "rgba(255,0,40,0.6)" });
    chip(ctx, "Empate = todo para el juez", W / 2, 520, "rgba(180,30,50,0.95)", "#fff", 22, "center");
  }
  return canvas.toBuffer("image/png");
}

// ───────────────────────── duelo (piedra, papel o tijera) ─────────────────────────

export async function bannerDuelo(o: BannerDuelo, variante: "a" | "c"): Promise<Buffer> {
  const { canvas, ctx } = lienzo();
  const papus = [o.retador, o.rival];
  if (variante === "a") {
    // La figura encapuchada en el trono: zoom y corrida a la izquierda para que el cuerpo quede en x = 600 (GyroP).
    const fr = await asset("pv/nemesis_trono.png");
    const s = (W / fr.width) * 1.12, dw = fr.width * s, dh = fr.height * s;
    ctx.drawImage(fr, (W - dw) / 2 - 37, -dh * 0.1, dw, dh);
    vignette(ctx, 0.55);
    const abajo = ctx.createLinearGradient(0, H * 0.55, 0, H);
    abajo.addColorStop(0, "rgba(10,4,6,0)");
    abajo.addColorStop(1, "rgba(10,4,6,0.9)");
    ctx.fillStyle = abajo;
    ctx.fillRect(0, 0, W, H);
    text(ctx, "DUELO", W / 2, 98, 96, "#ffffff", { align: "center", stroke: "#5a0a1a", glow: "rgba(255,90,40,0.75)" });
    text(ctx, "DE NÉMESIS", W / 2, 142, 30, "#ffc7a8", { align: "center", weight: "600", stroke: "rgba(0,0,0,0.6)" });
    for (const [k, p] of papus.entries()) {
      const cx = k ? 985 : 215;
      await avatar(ctx, p, cx, 300, 118, k ? "#ff5a6e" : "#5ad1ff", 8);
      text(ctx, p.name, cx, 478, 46, "#fff", { align: "center", stroke: "rgba(0,0,0,0.85)", max: 340 });
      chip(ctx, `${fmt(o.apuesta)} Shaulitas`, cx, 500, k ? "rgba(255,90,110,0.92)" : "rgba(90,209,255,0.92)", "#10060a", 22, "center");
    }
    roundRect(ctx, 400, 470, 400, 106, 53);
    ctx.fillStyle = "rgba(10,4,6,0.72)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,150,110,0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    await manos(ctx, 600, 523, 120, 72);
  } else {
    cover(ctx, await asset("pv/nemesis_cerca.png"), 0, 0, W, H, 0.2, 0.4);
    shade(ctx, [[0, "rgba(10,4,6,0)"], [0.4, "rgba(10,4,6,0.1)"], [0.56, "rgba(10,4,6,0.82)"], [1, "rgba(10,4,6,0.94)"]]);
    const cx = 935, cw = 420;
    text(ctx, "DUELO", cx, 100, 88, "#ffffff", { align: "center", glow: "rgba(255,90,40,0.6)" });
    text(ctx, "DE NÉMESIS", cx, 140, 28, "#ffc7a8", { align: "center", weight: "600" });
    for (const [k, p] of papus.entries()) {
      const y = 170 + k * 152, col = k ? "#ff5a6e" : "#5ad1ff";
      roundRect(ctx, cx - cw / 2, y, cw, 118, 59);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      await avatar(ctx, p, cx - cw / 2 + 59, y + 59, 48, col, 5);
      text(ctx, p.name, cx - cw / 2 + 128, y + 56, 42, "#fff", { max: cw - 150 });
      text(ctx, `${fmt(o.apuesta)} Shaulitas`, cx - cw / 2 + 130, y + 92, 24, k ? "#ff9aa8" : "#9fe3ff", { weight: "600" });
    }
    ctx.beginPath();
    ctx.arc(cx, 305, 26, 0, Math.PI * 2);
    ctx.fillStyle = "#1a0a0e";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,150,110,0.7)";
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, "VS", cx, 314, 24, "#ffc7a8", { align: "center" });
    await manos(ctx, cx, 525, 130, 76);
  }
  return canvas.toBuffer("image/png");
}

// ───────────────────────── duelo de trivia ─────────────────────────

export async function bannerTriviaDuelo(o: BannerDuelo & { preguntas: number; segundos: number; aciertos?: [number, number] }): Promise<Buffer> {
  const { canvas, ctx } = lienzo();
  ctx.fillStyle = "#0f1424";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(120,200,255,0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  const luka = await asset("luka_nerd.png");
  const fh = 600, fw = (luka.width * fh) / luka.height;
  ctx.drawImage(luka, 960 - fw / 2, H + 20 - fh, fw, fh);
  text(ctx, "¿QUIÉN SABE MÁS?", 60, 110, 64, "#7ee0ff", { glow: "rgba(126,224,255,0.5)" });
  text(ctx, "Duelo de trivia", 62, 155, 30, "#ffffff", { weight: "600" });
  for (const [k, p] of [o.retador, o.rival].entries()) {
    const y = 210 + k * 150;
    roundRect(ctx, 60, y, 620, 120, 20);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    await avatar(ctx, p, 130, y + 60, 44, k ? "#ff5aa0" : "#5ad1ff", 4);
    text(ctx, p.name, 200, y + 72, 40, "#fff", { max: 240 });
    const hechos = o.aciertos?.[k] ?? 0;
    for (let q = 0; q < o.preguntas; q++) {
      ctx.beginPath();
      ctx.arc(470 + q * 42, y + 60, 15, 0, Math.PI * 2);
      if (q < hechos) {
        ctx.fillStyle = "#7ee0ff";
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  chip(ctx, `${o.preguntas} preguntas · ${o.segundos} s · ${fmt(o.apuesta)} Shaulitas cada uno`, 60, 530, "rgba(126,224,255,0.95)", "#0f1424", 22);
  return canvas.toBuffer("image/png");
}

// ───────────────────────── tribunal de gallerian (evento) ─────────────────────────

export async function bannerTribunal(o: { bote: number; minutos: number }, variante: "a" | "c"): Promise<Buffer> {
  const { canvas, ctx } = lienzo();
  if (variante === "c") {
    cover(ctx, await asset("pv/nunca.png"), 0, 0, W, H, 0.5, 0.35);
    shade(ctx, [[0, "rgba(12,10,18,0.9)"], [0.42, "rgba(12,10,18,0.6)"], [0.58, "rgba(12,10,18,0)"]]);
    text(ctx, "EL TRIBUNAL", 56, 130, 86, "#ffffff", { stroke: "rgba(0,0,0,0.6)" });
    text(ctx, "DE GALLERIAN", 56, 210, 70, "#7ec8ff", { glow: "rgba(80,160,255,0.6)" });
    text(ctx, "«Más dinero… dame más dinero.»", 60, 270, 28, "#e8e2d0", { weight: "500" });
    text(ctx, "Soborna en secreto: si das demasiado,", 60, 340, 28, "#fff", { weight: "600" });
    text(ctx, "el juez sospecha y gana el segundo.", 60, 378, 28, "#fff", { weight: "600" });
    const w = chip(ctx, `${o.minutos} minutos`, 60, 440, "rgba(126,200,255,0.95)", "#0c0a12", 24);
    chip(ctx, (o.bote > 0 ? `Bote: ${fmt(o.bote)} Shaulitas` : "Bote secreto"), 60 + w + 16, 440, "rgba(255,216,107,0.95)", "#0c0a12", 24);
  } else {
    const fr = await asset("pv/sonrisa.png");
    ctx.save();
    ctx.filter = "blur(18px) brightness(0.45)";
    cover(ctx, fr, -40, -40, W + 80, H + 80);
    ctx.restore();
    const fw = 760, fh = Math.round((fr.height / fr.width) * fw);
    const capa = createCanvas(fw, fh);
    const lc = capa.getContext("2d");
    lc.drawImage(fr, 0, 0, fw, fh);
    lc.globalCompositeOperation = "destination-out";
    const borde = lc.createLinearGradient(0, 0, 220, 0);
    borde.addColorStop(0, "rgba(0,0,0,1)");
    borde.addColorStop(1, "rgba(0,0,0,0)");
    lc.fillStyle = borde;
    lc.fillRect(0, 0, 220, fh);
    for (const [y0, y1] of [[0, 70], [fh, fh - 70]] as const) {
      const v = lc.createLinearGradient(0, y0, 0, y1);
      v.addColorStop(0, "rgba(0,0,0,1)");
      v.addColorStop(1, "rgba(0,0,0,0)");
      lc.fillStyle = v;
      lc.fillRect(0, Math.min(y0, y1), fw, 70);
    }
    ctx.drawImage(capa, W - fw, (H - fh) / 2);
    shade(ctx, [[0, "rgba(8,10,25,0.9)"], [0.4, "rgba(8,10,25,0.55)"], [0.45, "rgba(8,10,25,0)"]]);
    text(ctx, "SE ABRE EL JUICIO", 60, 90, 26, "#9fd0ff", { weight: "600" });
    text(ctx, "EL TRIBUNAL", 56, 165, 72, "#ffffff", { glow: "rgba(120,180,255,0.5)" });
    text(ctx, "DE GALLERIAN", 56, 240, 72, "#ffd86b", { glow: "rgba(255,216,107,0.55)" });
    ["Todos sobornan en secreto", "El más alto… es sospechoso", "Gana el segundo más alto"].forEach((r, k) => text(ctx, `${k + 1}.  ${r}`, 64, 320 + k * 44, 28, "#e6ecff", { weight: "600" }));
    const w = chip(ctx, `${o.minutos} minutos`, 60, 500, "rgba(255,216,107,0.95)", "#1a1020", 24);
    chip(ctx, (o.bote > 0 ? `Bote: ${fmt(o.bote)} Shaulitas` : "Bote secreto"), 60 + w + 16, 500, "rgba(60,90,200,0.95)", "#fff", 24);
  }
  return canvas.toBuffer("image/png");
}

// ───────────────────────── ruleta de némesis (alternativo) ─────────────────────────

/**
 * Banner alternativo de la Ruleta de Némesis (GyroP, 23 nov. 2026): la figura del trono, como el Duelo, con el tambor
 * de las recámaras al centro. Solo con al menos un Papu de membresía en el desafío. 1000×560, como el de siempre.
 */
export async function bannerRuletaAlt(o: BannerDuelo & { premio: number; recamaras: number }): Promise<Buffer> {
  const w = 1000, h = 560;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  const fr = await asset("pv/nemesis_trono.png");
  const s = (w / fr.width) * 1.12, dw = fr.width * s, dh = fr.height * s;
  ctx.drawImage(fr, (w - dw) / 2 - 31, -dh * 0.08, dw, dh);
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7);
  v.addColorStop(0, "rgba(0,0,0,0.1)");
  v.addColorStop(1, "rgba(0,0,0,0.7)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  text(ctx, "RULETA DE NÉMESIS", w / 2, 70, 56, "#ffffff", { align: "center", weight: "900", stroke: "#5a0a1a", glow: "rgba(255,90,40,0.7)" });
  const tx = w / 2, ty = 440;
  ctx.beginPath();
  ctx.arc(tx, ty, 78, 0, Math.PI * 2);
  ctx.fillStyle = "#3a3a44";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#8a8a99";
  ctx.stroke();
  for (let k = 0; k < o.recamaras; k++) {
    const a = (k / o.recamaras) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(tx + Math.cos(a) * 46, ty + Math.sin(a) * 46, 18, 0, Math.PI * 2);
    ctx.fillStyle = k === 0 ? "#c9a227" : "#101016";
    ctx.fill();
  }
  for (const [k, p] of [o.retador, o.rival].entries()) {
    const cx = k ? 830 : 170;
    await avatar(ctx, p, cx, 250, 105, k ? "#ff5a6e" : "#5ad1ff", 8);
    text(ctx, p.name, cx, 410, 42, "#fff", { align: "center", stroke: "rgba(0,0,0,0.85)", max: 300 });
    chip(ctx, `${fmt(o.apuesta)} Shaulitas`, cx, 430, k ? "rgba(255,90,110,0.92)" : "rgba(90,209,255,0.92)", "#10060a", 20, "center");
  }
  const balas = ["", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho"][o.recamaras] ?? String(o.recamaras);
  text(ctx, `Una bala · ${balas} recámaras · el que sobreviva se lleva ${fmt(o.premio)}`, w / 2, 548, 22, "#ffc7a8", { align: "center", weight: "600" });
  return canvas.toBuffer("image/png");
}
