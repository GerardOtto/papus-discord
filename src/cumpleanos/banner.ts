// Banner de cumpleaños de un Papu (GyroP, 7 dic. 2026): uno por Papu, adjunto al aviso de Ruko en #general. Tres
// estilos que rotan (fiesta, pastel y foto de grupo) y Vocaloids al azar. Solo renders F2nd del «Método actual»
// (assets/cumple/renders/<bot>_<pose>.png, recortados de 1400x2100 a la parte de arriba): nada de dibujos junto a
// renders, y Ruko no sale (no tiene render F2nd; ella firma el mensaje). Nunca se reflejan.
import { readdirSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type CanvasGradient, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT } from "../levels/card";

export const BANNER_CUMPLE_W = 1600;
export const BANNER_CUMPLE_H = 800;
export const ESTILOS_CUMPLE = 3;
const W = BANNER_CUMPLE_W;
const H = BANNER_CUMPLE_H;

const RENDERS_DIR = path.resolve(import.meta.dirname, "../../assets/cumple/renders");

/** Personajes con render F2nd: nombre para las firmas y color. */
export const PERSONAJES_CUMPLE: Record<string, { nombre: string; color: string; firma: string }> = {
  teto: { nombre: "Teto", color: "#E8334A", firma: "#E8334A" },
  miku: { nombre: "Miku", color: "#39C5BB", firma: "#1FA89E" },
  luka: { nombre: "Luka", color: "#F58AC0", firma: "#D65A9A" },
  neru: { nombre: "Neru", color: "#F2C230", firma: "#C79A00" },
  rin: { nombre: "Rin", color: "#FFB300", firma: "#D98A00" },
  len: { nombre: "Len", color: "#F7D84A", firma: "#B8A000" },
  kaito: { nombre: "Kaito", color: "#2F6FDB", firma: "#2F6FDB" },
  meiko: { nombre: "Meiko", color: "#D7263D", firma: "#C0182E" },
  haku: { nombre: "Haku", color: "#9A9AC8", firma: "#6E6EA8" },
};

export interface RenderCumple {
  bot: string;
  pose: string;
  file: string;
}

/** Renders disponibles por personaje. */
export function rendersCumple(dir = RENDERS_DIR): Map<string, RenderCumple[]> {
  const m = new Map<string, RenderCumple[]>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".png")).sort()) {
    const [bot, ...pose] = f.slice(0, -4).split("_");
    if (!bot || !PERSONAJES_CUMPLE[bot]) continue;
    m.set(bot, [...(m.get(bot) ?? []), { bot, pose: pose.join("_"), file: path.join(dir, f) }]);
  }
  return m;
}

/** Cuántos Vocaloids lleva cada estilo. */
export const PUESTOS_CUMPLE = [6, 8, 6] as const;

export function rng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 233280 || 7;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** `n` Vocaloids distintos al azar, cada uno con una pose al azar (misma semilla = mismos renders). */
export function elegirRenders(seed: number, n: number, disponibles = rendersCumple()): RenderCumple[] {
  const r = rng(seed * 7 + 3);
  const bots = [...disponibles.keys()];
  for (let i = bots.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [bots[i], bots[j]] = [bots[j]!, bots[i]!];
  }
  return bots.slice(0, n).map((b) => {
    const poses = disponibles.get(b)!;
    return poses[Math.floor(r() * poses.length)]!;
  });
}

export interface BannerCumpleData {
  /** 0 fiesta, 1 pastel, 2 foto de grupo. */
  estilo: number;
  /** Nombre del Papu en el servidor. */
  nombre: string;
  avatar: Buffer | null;
  /** «7 de diciembre». */
  fecha: string;
  multiplicador: number;
  seed: number;
  /** Para las pruebas: renders ya elegidos (si no, al azar con la semilla). */
  renders?: RenderCumple[];
}

// ───────────────────────── dibujo ─────────────────────────

function shade(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const to = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  return `#${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) + (to - ((n >> s) & 255)) * k).toString(16).padStart(2, "0")).join("")}`;
}

function confetti(ctx: SKRSContext2D, r: () => number, n: number, colors: string[], area = { x: 0, y: 0, w: W, h: H }): void {
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(area.x + r() * area.w, area.y + r() * area.h);
    ctx.rotate(r() * Math.PI);
    ctx.fillStyle = colors[Math.floor(r() * colors.length)]!;
    ctx.globalAlpha = 0.85;
    if (r() < 0.3) {
      ctx.beginPath();
      ctx.arc(0, 0, 4 + r() * 4, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.fillRect(-7, -3, 14 + r() * 6, 6);
    ctx.restore();
  }
}

function bokeh(ctx: SKRSContext2D, r: () => number, n: number, colors: string[]): void {
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const y = r() * H;
    const rad = 10 + r() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const c = colors[i % colors.length]!;
    g.addColorStop(0, `${c}66`);
    g.addColorStop(1, `${c}00`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

function balloon(ctx: SKRSContext2D, x: number, y: number, rad: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + rad * 1.2);
  ctx.bezierCurveTo(x - 20, y + rad * 2, x + 20, y + rad * 2.6, x - 5, y + rad * 3.6);
  ctx.stroke();
  const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad * 1.3);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.15, color);
  g.addColorStop(1, shade(color, -0.45));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, rad, rad * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 7, y + rad * 1.25);
  ctx.lineTo(x + 7, y + rad * 1.25);
  ctx.lineTo(x, y + rad * 1.15);
  ctx.fill();
  ctx.restore();
}

function garland(ctx: SKRSContext2D, x0: number, x1: number, y: number, sag: number, colors: string[]): void {
  ctx.save();
  ctx.strokeStyle = "#ffffff88";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y);
  ctx.stroke();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const px = x0 + (x1 - x0) * t;
    const py = y + sag * 4 * t * (1 - t);
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.beginPath();
    ctx.moveTo(px - 26, py);
    ctx.lineTo(px + 26, py);
    ctx.lineTo(px, py + 62);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function initial(ctx: SKRSContext2D, nombre: string, cx: number, cy: number, size: number): void {
  ctx.fillStyle = "#3a2a6e";
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText([...nombre.trim()][0]?.toUpperCase() ?? "?", cx, cy);
}

function avatarCircle(ctx: SKRSContext2D, img: Image | null, nombre: string, cx: number, cy: number, rad: number, ring: string[]): void {
  ctx.save();
  const g = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
  ring.forEach((c, i) => g.addColorStop(i / (ring.length - 1), c));
  ctx.fillStyle = g;
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(cx, cy, rad + 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(cx, cy, rad + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#f6e7d0";
  ctx.fillRect(cx - rad, cy - rad, 2 * rad, 2 * rad);
  if (img) {
    const s = Math.max((2 * rad) / img.width, (2 * rad) / img.height);
    ctx.drawImage(img, cx - (img.width * s) / 2, cy - (img.height * s) / 2, img.width * s, img.height * s);
  } else initial(ctx, nombre, cx, cy, rad);
  ctx.restore();
}

function partyHat(ctx: SKRSContext2D, x: number, y: number, h: number, rot: number, c1: string, c2: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  const w = h * 0.62;
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(w / 2, 0);
  ctx.lineTo(0, -h);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c1;
  ctx.fillRect(-w, -h, 2 * w, h);
  ctx.fillStyle = c2;
  for (let i = -6; i < 6; i++) {
    ctx.save();
    ctx.translate(i * 26, 0);
    ctx.rotate(-0.6);
    ctx.fillRect(0, -h * 2, 10, h * 3);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(0, -h, h * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe14d";
  ctx.fillRect(-w / 2 - 4, -6, w + 8, 12);
  ctx.restore();
}

/** Ajusta el tamaño de letra hasta que quepa en `maxW` (devuelve el tamaño). */
function fit(ctx: SKRSContext2D, text: string, size: number, maxW: number, weight = "900", italic = false): number {
  let s = size;
  const set = () => (ctx.font = `${italic ? "italic " : ""}${weight} ${s}px ${FONT}`);
  set();
  while (ctx.measureText(text).width > maxW && s > 18) {
    s -= 2;
    set();
  }
  return s;
}

function title(ctx: SKRSContext2D, text: string, x: number, y: number, size: number, fill: string | CanvasGradient, stroke: string, maxW: number): void {
  ctx.save();
  const s = fit(ctx, text, size, maxW);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = s * 0.16;
  ctx.strokeText(text, x, y);
  ctx.shadowColor = "transparent";
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function pill(ctx: SKRSContext2D, text: string, cx: number, cy: number, bg: string, fg: string, size = 28): void {
  ctx.save();
  const s = fit(ctx, text, size, W - 200, "800");
  const w = ctx.measureText(text).width + s * 1.4;
  const h = s * 1.8;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}

/** Render F2nd recortado: la cabeza en `top` y el cuerpo entero (en el original, 2000 px) de alto `h`. */
function drawR(ctx: SKRSContext2D, img: Image, cx: number, top: number, h: number, opts: { alpha?: number; blur?: number; glow?: string } = {}): void {
  const s = h / 2000; // escala respecto del original de 1400x2100
  const k = img.width / 1400; // los archivos están reducidos
  const w = (img.width / k) * s;
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  if (opts.blur) ctx.filter = `blur(${opts.blur}px)`;
  if (opts.glow) {
    ctx.shadowColor = opts.glow;
    ctx.shadowBlur = 40;
  }
  ctx.drawImage(img, cx - w / 2, top - 50 * s, w, (img.height / k) * s);
  ctx.restore();
}

function cake(ctx: SKRSContext2D, cx: number, bottom: number, w: number, candleColors: string[]): void {
  const tiers = [
    { w, h: w * 0.32, c: "#f7a8c8" },
    { w: w * 0.72, h: w * 0.26, c: "#fbe3a8" },
  ];
  let y = bottom;
  ctx.save();
  ctx.fillStyle = "#e9e3f2";
  ctx.beginPath();
  ctx.ellipse(cx, y, w * 0.62, w * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const t of tiers) {
    const x = cx - t.w / 2;
    const top = y - t.h;
    ctx.fillStyle = shade(t.c, -0.15);
    ctx.beginPath();
    ctx.roundRect(x, top, t.w, t.h, 14);
    ctx.fill();
    ctx.fillStyle = "#fff6fb";
    ctx.beginPath();
    ctx.moveTo(x, top + 10);
    const drips = 9;
    for (let i = 0; i <= drips; i++) {
      const dx = x + (t.w / drips) * i;
      ctx.quadraticCurveTo(dx - t.w / drips / 2, top + 22 + (i % 2 ? t.h * 0.35 : 8), dx, top + 18);
    }
    ctx.lineTo(x + t.w, top + 4);
    ctx.quadraticCurveTo(x + t.w, top - 4, x + t.w - 10, top - 4);
    ctx.lineTo(x + 10, top - 4);
    ctx.quadraticCurveTo(x, top - 4, x, top + 10);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = ["#ff3b5c", "#ffe14d", "#36c5f0", "#3ddc84"][i % 4]!;
      ctx.beginPath();
      ctx.arc(x + t.w * (0.1 + 0.8 * (i / 6)), top + t.h * 0.75, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    y = top;
  }
  const tw = tiers[1]!.w;
  const n = candleColors.length;
  for (let i = 0; i < n; i++) {
    const vx = cx - tw * 0.35 + (tw * 0.7 * i) / Math.max(1, n - 1);
    ctx.fillStyle = candleColors[i]!;
    ctx.fillRect(vx - 6, y - 52, 12, 52);
    ctx.fillStyle = "#fff";
    for (let k = 0; k < 3; k++) ctx.fillRect(vx - 6, y - 46 + k * 16, 12, 5);
    const g = ctx.createRadialGradient(vx, y - 66, 2, vx, y - 66, 34);
    g.addColorStop(0, "rgba(255,230,120,0.9)");
    g.addColorStop(1, "rgba(255,180,60,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(vx, y - 66, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath();
    ctx.ellipse(vx, y - 66, 7, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4c2";
    ctx.beginPath();
    ctx.ellipse(vx, y - 63, 3, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const CONFETI = ["#ff3b5c", "#ffe14d", "#36c5f0", "#3ddc84", "#8c5cff", "#ffffff"];
const ventajas = (d: BannerCumpleData) => `XP ×${d.multiplicador} todo el día · Insignia del pastel`;

// ───────── 0: Fiesta (banderines, globos, avatar al centro) ─────────
function fiesta(ctx: SKRSContext2D, d: BannerCumpleData, f: Image[], cols: string[], avatar: Image | null, r: () => number): void {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#1b2450");
  bg.addColorStop(0.55, "#3a2a6e");
  bg.addColorStop(1, "#7a2f6b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H * 0.45);
  for (let i = 0; i < 24; i++) {
    ctx.rotate((Math.PI * 2) / 24);
    if (i % 2) {
      ctx.fillStyle = "rgba(255,255,255,0.035)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(1400, -120);
      ctx.lineTo(1400, 120);
      ctx.fill();
    }
  }
  ctx.restore();
  bokeh(ctx, r, 30, ["#ffffff", "#ffd166", "#5ED3F3", "#F58AC0"]);
  garland(ctx, -20, W + 20, 0, 40, cols);
  balloon(ctx, 120, 230, 60, cols[0]!);
  balloon(ctx, 230, 170, 52, cols[1]!);
  balloon(ctx, 1380, 170, 55, cols[2]!);
  balloon(ctx, 1490, 250, 62, cols[3]!);
  balloon(ctx, 60, 120, 40, cols[4]!);
  // atrás
  drawR(ctx, f[4]!, 90, 470, 640, { alpha: 0.85 });
  drawR(ctx, f[2]!, 480, 330, 760, { alpha: 0.9 });
  drawR(ctx, f[3]!, 1150, 320, 780, { alpha: 0.9 });
  confetti(ctx, r, 160, CONFETI);
  // adelante
  drawR(ctx, f[0]!, 280, 250, 900, { glow: `${cols[0]}77` });
  drawR(ctx, f[1]!, 1390, 260, 880, { glow: `${cols[1]}77` });
  drawR(ctx, f[5]!, 1530, 380, 760);
  avatarCircle(ctx, avatar, d.nombre, W / 2, 390, 140, cols);
  partyHat(ctx, W / 2 + 70, 270, 130, 0.35, cols[0]!, "#ffe14d");
  const g = ctx.createLinearGradient(0, 60, 0, 180);
  g.addColorStop(0, "#fff6b0");
  g.addColorStop(1, "#ffb03a");
  title(ctx, "¡FELIZ CUMPLEAÑOS!", W / 2, 120, 96, g, "#3a1a4e", 1000);
  title(ctx, d.nombre, W / 2, 610, 92, "#ffffff", "#3a2a6e", 760);
  pill(ctx, `${d.fecha} · ${ventajas(d)}`, W / 2, 715, "rgba(20,16,50,0.8)", "#fff", 28);
}

// ───────── 1: El pastel (noche, luces, Vocaloids alrededor del pastel) ─────────
function pastel(ctx: SKRSContext2D, d: BannerCumpleData, f: Image[], cols: string[], avatar: Image | null, r: () => number): void {
  const bg = ctx.createRadialGradient(W / 2, H * 0.6, 50, W / 2, H * 0.6, 1000);
  bg.addColorStop(0, "#4a2a5a");
  bg.addColorStop(0.5, "#1e1534");
  bg.addColorStop(1, "#0b0a18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 26; i++) {
      const x = (W / 25) * i;
      const y = 40 + row * 50 + Math.sin((i / 25) * Math.PI) * 60;
      const col = ["#ffd166", "#ff8fab", "#8be9fd", "#b8f28b"][i % 4]!;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 24);
      g.addColorStop(0, col);
      g.addColorStop(1, `${col}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  bokeh(ctx, r, 25, ["#ffd166", "#ff8fab", "#8be9fd"]);
  const warm = ctx.createRadialGradient(W / 2, 560, 0, W / 2, 560, 520);
  warm.addColorStop(0, "rgba(255,190,90,0.45)");
  warm.addColorStop(1, "rgba(255,190,90,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, W, H);
  // atrás (difuminados)
  drawR(ctx, f[4]!, 590, 330, 760, { alpha: 0.75, blur: 3 });
  drawR(ctx, f[5]!, 1010, 340, 740, { alpha: 0.75, blur: 3 });
  drawR(ctx, f[6]!, 1220, 360, 720, { alpha: 0.75, blur: 3 });
  drawR(ctx, f[7]!, 380, 380, 700, { alpha: 0.75, blur: 3 });
  // adelante
  drawR(ctx, f[0]!, 170, 250, 920);
  drawR(ctx, f[1]!, 1420, 240, 940);
  drawR(ctx, f[2]!, 430, 420, 760);
  drawR(ctx, f[3]!, 1180, 400, 800);
  cake(ctx, W / 2, 790, 380, cols.slice(0, 5));
  confetti(ctx, r, 90, ["#ffd166", "#ff8fab", "#8be9fd", "#ffffff"], { x: 0, y: 0, w: W, h: 420 });
  avatarCircle(ctx, avatar, d.nombre, W / 2, 330, 105, ["#ffd166", "#ff8fab", "#8be9fd"]);
  partyHat(ctx, W / 2 + 50, 240, 100, 0.35, "#ff8fab", "#ffffff");
  const g = ctx.createLinearGradient(0, 100, 0, 200);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(1, "#ffd166");
  title(ctx, `¡Feliz cumple, ${d.nombre}!`, W / 2, 150, 88, g, "#4a1d3f", 1100);
  pill(ctx, ventajas(d), W / 2, 480, "rgba(255,255,255,0.92)", "#4a1d3f", 26);
}

// ───────── 2: Foto de grupo (polaroid, franjas de colores, firmas) ─────────
function foto(ctx: SKRSContext2D, d: BannerCumpleData, f: Image[], cols: string[], avatar: Image | null, r: () => number, firmas: [string, string][]): void {
  ctx.fillStyle = "#ffe9a8";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffd36b";
  for (let y = 0; y < H; y += 46) {
    for (let x = (y / 46) % 2 ? 23 : 0; x < W; x += 46) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.save();
  ctx.translate(W * 0.62, -200);
  ctx.rotate(0.35);
  cols.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i * 70, 0, 70, 1400);
  });
  ctx.restore();
  confetti(ctx, r, 120, ["#ff3b5c", "#36c5f0", "#3ddc84", "#8c5cff", "#ffffff", "#ff9f1c"]);
  // asomándose abajo a la derecha
  drawR(ctx, f[2]!, 1300, 520, 700);
  drawR(ctx, f[3]!, 1500, 540, 700);
  drawR(ctx, f[0]!, 1110, 560, 680);
  drawR(ctx, f[1]!, 1420, 640, 760);
  // polaroid
  ctx.save();
  ctx.translate(380, 400);
  ctx.rotate(-0.07);
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = "#fffdf7";
  ctx.fillRect(-230, -300, 460, 560);
  ctx.shadowColor = "transparent";
  ctx.save();
  ctx.beginPath();
  ctx.rect(-200, -270, 400, 400);
  ctx.clip();
  const pg = ctx.createLinearGradient(0, -270, 0, 130);
  pg.addColorStop(0, "#9ad0ff");
  pg.addColorStop(1, "#f9c3e0");
  ctx.fillStyle = pg;
  ctx.fillRect(-200, -270, 400, 400);
  if (avatar) {
    const s = Math.max(400 / avatar.width, 400 / avatar.height);
    ctx.drawImage(avatar, (-avatar.width * s) / 2, -70 - (avatar.height * s) / 2, avatar.width * s, avatar.height * s);
  } else initial(ctx, d.nombre, 0, -70, 220);
  ctx.restore();
  partyHat(ctx, 40, -230, 110, 0.25, cols[1]!, "#ffffff");
  ctx.fillStyle = "#2b2b44";
  fit(ctx, d.nombre, 52, 400, "800", true);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(d.nombre, 0, 195);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.save();
  ctx.translate(0, -305);
  ctx.rotate(0.08);
  ctx.fillRect(-80, -20, 160, 40);
  ctx.restore();
  ctx.restore();
  // junto a la foto
  drawR(ctx, f[4]!, 170, 600, 660);
  drawR(ctx, f[5]!, 760, 560, 760);
  title(ctx, "¡HOY CUMPLE", 1000, 130, 92, "#ffffff", "#2b2b44", 760);
  title(ctx, "UN PAPU!", 1000, 240, 110, "#E8334A", "#2b2b44", 760);
  // tarjeta con firmas
  ctx.save();
  ctx.translate(1010, 430);
  ctx.rotate(0.03);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.roundRect(-250, -95, 500, 190, 22);
  ctx.fill();
  ctx.fillStyle = "#2b2b44";
  fit(ctx, ventajas(d), 28, 460, "800");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ventajas(d), 0, -50);
  ctx.font = `italic 600 24px ${FONT}`;
  ctx.fillStyle = "#555";
  ctx.fillText("Con cariño:", 0, -5);
  // Firmas medidas (sin encimarse): si no caben en 460 px, se achica la letra.
  const GAP = 16;
  let fs = 28;
  const ancho = () => {
    ctx.font = `italic 800 ${fs}px ${FONT}`;
    return firmas.reduce((a, [n]) => a + ctx.measureText(n).width, 0) + GAP * (firmas.length - 1);
  };
  while (ancho() > 460 && fs > 14) fs -= 1;
  let x = -ancho() / 2;
  ctx.textAlign = "left";
  firmas.forEach(([n, c], i) => {
    ctx.fillStyle = c;
    ctx.fillText(n, x, 48 + (i % 2) * 6);
    x += ctx.measureText(n).width + GAP;
  });
  ctx.restore();
}

async function load(buf: Buffer | null): Promise<Image | null> {
  if (!buf) return null;
  try {
    return await loadImage(buf);
  } catch {
    return null;
  }
}

/** PNG de 1600x800. */
export async function renderBannerCumple(d: BannerCumpleData): Promise<Buffer> {
  const estilo = ((d.estilo % ESTILOS_CUMPLE) + ESTILOS_CUMPLE) % ESTILOS_CUMPLE;
  const elegidos = d.renders ?? elegirRenders(d.seed, PUESTOS_CUMPLE[estilo]!);
  const figs = await Promise.all(elegidos.map((x) => loadImage(x.file)));
  const cols = elegidos.map((x) => PERSONAJES_CUMPLE[x.bot]!.color);
  const avatar = await load(d.avatar);
  const r = rng(d.seed);
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  if (estilo === 0) fiesta(ctx, d, figs, cols, avatar, r);
  else if (estilo === 1) pastel(ctx, d, figs, cols, avatar, r);
  else foto(ctx, d, figs, cols, avatar, r, elegidos.map((x) => [PERSONAJES_CUMPLE[x.bot]!.nombre, PERSONAJES_CUMPLE[x.bot]!.firma]));
  return c.encode("png");
}
