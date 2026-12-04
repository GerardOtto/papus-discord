// Banner alternativo de las peleas (GyroP, 23 nov. 2026): cartel de box en 1vs1 y dos tarjetas de equipo en 2vs2, con
// las cuatro estadísticas. Solo sale si quien lanzó la pelea tiene membresía (los alternativos son para eventos con al
// menos un Papu de membresía); si no, el banner de siempre (src/peleas/images.ts).
import { createCanvas, loadImage, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT, roundRect } from "../levels/card";
import type { FighterCard, StatMax } from "./images";

const TITLE = `"Bahnschrift", "Noto Sans Display", ${FONT}`;
const W = 1000, H = 560;

/** Luchador de un equipo (2vs2): su avatar va aparte en el banner alternativo. */
export interface MiembroCard {
  name: string;
  color: string;
  avatar: Buffer;
}

function text(ctx: SKRSContext2D, s: string, x: number, y: number, size: number, color: string, o: { align?: "left" | "center" | "right"; weight?: string; glow?: string; stroke?: string; max?: number } = {}): void {
  ctx.save();
  ctx.font = `${o.weight ?? "bold"} ${size}px ${TITLE}`;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = "alphabetic";
  let t = s;
  if (o.max) while (t.length > 1 && ctx.measureText(t).width > o.max) t = `${t.slice(0, -2)}…`;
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

function chip(ctx: SKRSContext2D, s: string, x: number, y: number, bg: string, fg: string, size = 22): void {
  ctx.font = `bold ${size}px ${TITLE}`;
  const w = ctx.measureText(s).width + size * 1.2, h = size * 1.7;
  roundRect(ctx, x - w / 2, y, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y + h / 2 + 1);
}

function bar(ctx: SKRSContext2D, label: string, v: number, max: number, x: number, y: number, w: number, color: string, valor: string): void {
  ctx.font = `bold 18px ${TITLE}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText(label, x, y);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(valor, x + w, y);
  roundRect(ctx, x, y + 14, w, 10, 5);
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fill();
  roundRect(ctx, x, y + 14, Math.max(0.04, Math.min(1, v / Math.max(1, max))) * w, 10, 5);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Las cuatro barras en dos columnas desde (x, y), de ancho total 300. */
function stats(ctx: SKRSContext2D, c: FighterCard, max: StatMax, x: number, y: number, w = 300): void {
  const cw = (w - 20) / 2;
  bar(ctx, "VIDA", c.vida, max.vida, x, y, cw, "#ff5a6e", String(c.vida));
  bar(ctx, "ATAQUE", c.ataque, max.ataque, x + cw + 20, y, cw, "#ffb84d", String(c.ataque));
  bar(ctx, "DEFENSA", c.defensa, max.defensa, x, y + 38, cw, "#4db8ff", String(c.defensa));
  bar(ctx, "AGILIDAD", c.agilidad, max.agilidad, x + cw + 20, y + 38, cw, "#5ad18a", `${c.agilidad}%`);
}

const cuota = (c: FighterCard) => `Paga ×${c.cuota.toFixed(2).replace(".", ",")}`;

async function circleAvatar(ctx: SKRSContext2D, buf: Buffer, cx: number, cy: number, r: number, ring: string): Promise<void> {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.restore();
  const im = await loadImage(buf).catch(() => null);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (im) ctx.drawImage(im, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/** 1vs1: cartel de box con la diagonal de los colores de cada luchador. */
async function cartel(ctx: SKRSContext2D, a: FighterCard, b: FighterCard, max: StatMax): Promise<void> {
  for (const [k, c] of [a, b].entries()) {
    ctx.beginPath();
    if (k === 0) {
      ctx.moveTo(0, 0);
      ctx.lineTo(560, 0);
      ctx.lineTo(440, H);
      ctx.lineTo(0, H);
    } else {
      ctx.moveTo(560, 0);
      ctx.lineTo(W, 0);
      ctx.lineTo(W, H);
      ctx.lineTo(440, H);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(k ? W : 0, 0, W / 2, H);
    g.addColorStop(0, c.color);
    g.addColorStop(1, "#140d1c");
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  for (let y = 0; y < H; y += 12) for (let x = (y / 12) % 2 ? 6 : 0; x < W; x += 12) ctx.fillRect(x, y, 3, 3);
  text(ctx, "PELEA ESTELAR", W / 2, 54, 30, "#ffffff", { align: "center", weight: "800", stroke: "rgba(0,0,0,0.7)" });
  for (const [k, c] of [a, b].entries()) {
    const cx = k ? 800 : 200;
    const im = await loadImage(c.avatar).catch(() => null);
    ctx.save();
    ctx.translate(cx, 215);
    ctx.rotate(k ? 0.05 : -0.05);
    roundRect(ctx, -130, -130, 260, 260, 26);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.save();
    roundRect(ctx, -120, -120, 240, 240, 20);
    ctx.clip();
    if (im) ctx.drawImage(im, -120, -120, 240, 240);
    ctx.restore();
    ctx.restore();
    text(ctx, c.name.toUpperCase(), cx, 405, 52, "#ffffff", { align: "center", weight: "900", stroke: "#111", max: 380 });
    stats(ctx, c, max, k ? 650 : 50, 436);
    chip(ctx, cuota(c), cx, 512, c.color, "#111");
  }
  text(ctx, "VS", W / 2, 300, 120, "#ffffff", { align: "center", weight: "900", stroke: "#111", glow: "rgba(255,255,255,0.6)" });
}

/** 2vs2: una tarjeta por equipo con los dos avatares aparte y las estadísticas del equipo. */
async function equipos(ctx: SKRSContext2D, a: FighterCard, b: FighterCard, max: StatMax, ma: MiembroCard[], mb: MiembroCard[]): Promise<void> {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0d2b3a");
  g.addColorStop(0.5, "#1b1030");
  g.addColorStop(1, "#3a0d22");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, "2 CONTRA 2", W / 2, 70, 56, "#ffffff", { align: "center", weight: "900", glow: "rgba(255,255,255,0.4)" });
  for (const [k, [c, ms]] of ([[a, ma], [b, mb]] as const).entries()) {
    const x0 = k ? 560 : 60, col = k ? "#ff5a6e" : "#5ad1ff";
    roundRect(ctx, x0, 110, 380, 400, 28);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, k ? "EQUIPO ROJO" : "EQUIPO AZUL", x0 + 190, 155, 26, col, { align: "center", weight: "800" });
    for (const [j, m] of ms.slice(0, 2).entries()) {
      await circleAvatar(ctx, m.avatar, x0 + 100 + j * 180, 250, 74, m.color);
      text(ctx, m.name, x0 + 100 + j * 180, 360, 30, "#fff", { align: "center", max: 170 });
    }
    stats(ctx, c, max, x0 + 30, 392, 320);
    chip(ctx, cuota(c), x0 + 190, 462, col, "#111");
  }
  text(ctx, "VS", W / 2, 330, 72, "#ffd86b", { align: "center", weight: "900", stroke: "#111" });
}

/** Banner alternativo: 2vs2 si los dos lados traen sus miembros; si no, el cartel 1vs1. */
export async function bannerPeleaAlt(a: FighterCard, b: FighterCard, max: StatMax, miembros?: [MiembroCard[], MiembroCard[]]): Promise<Buffer> {
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  if (miembros && miembros[0].length >= 2 && miembros[1].length >= 2) await equipos(ctx, a, b, max, miembros[0], miembros[1]);
  else await cartel(ctx, a, b, max);
  return canvas.toBuffer("image/png");
}
