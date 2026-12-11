// Ranking de Papus por nivel (/ranking y /publicar-ranking, PLAN §niveles): imagen PNG con un escenario donde tres
// Vocaloids presentan el podio (rotan cada dia: los 15 pasan una vez cada 5 dias) y la lista del 4.º al 10.º.
// Las figuras salen de assets/bots/<id>_figura.png (scripts/make_avatars.py --figuras).
import { existsSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT, RAINBOW, fitText, gradient, roundRect, tierFill } from "./card";
import { prestigeMark } from "./rules";

export const RANKING_W = 1000;
export const RANKING_TOP = 10;
const FIGURES = path.resolve(import.meta.dirname, "../../assets/bots");
const TITLE = `"Bahnschrift", "Noto Sans Display", ${FONT}`;

export interface RankingRow {
  position: number;
  name: string;
  avatar: Buffer | null;
  level: number;
  max: number;
  prestige: number;
  into: number;
  needed: number;
  /** Estilo del rango (config/niveles.json, `estilo`): define la insignia (como en la tarjeta de /nivel). */
  tier: number;
  rankName: string;
}

export interface RankingData {
  /** Los primeros (hasta RANKING_TOP), en orden. */
  rows: RankingRow[];
  /** Quien lo pidio, si no esta entre los primeros (solo en /ranking, que ve solo el). */
  me: RankingRow | null;
  /** Vocaloids del podio de hoy: [1.º, 2.º, 3.º]. */
  bots: [string, string, string];
  /** Color de cada Vocaloid "#RRGGBB" (luz del escenario). */
  colors: Record<string, string>;
  /** Fecha visible, "21 oct. 2026". */
  date: string;
  /** Tarjeta de nivel (PNG) del Papu de membresía que patrocina el ranking de hoy (PLAN §2); sin él, nada. */
  sponsor?: Buffer | null;
}

/** Alto de la franja del patrocinador: título y su tarjeta a 860 px de ancho (la tarjeta es de 1000×340). */
const SPONSOR_W = 860;
const SPONSOR_H = Math.round((SPONSOR_W * 340) / 1000);
const SPONSOR_BLOCK = 60 + SPONSOR_H + 20;

// ───────────────────────── rotacion del podio ─────────────────────────

/** Barajado fijo segun la semilla (mismo resultado siempre para la misma semilla). */
function shuffle<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Tres Vocaloids del podio para el dia `day` ("AAAA-MM-DD"). Cada ciclo (15 bots = 5 dias) baraja la lista y la
 * reparte de a tres, asi todos pasan una vez por ciclo sin repetir; el orden cambia de un ciclo a otro.
 */
export function podiumBots(day: string, bots: readonly string[]): [string, string, string] {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const perCycle = Math.max(1, Math.floor(bots.length / 3));
  const order = shuffle(bots, Math.floor(n / perCycle));
  const k = (n % perCycle) * 3;
  return [order[k]!, order[k + 1]!, order[k + 2]!];
}

// ───────────────────────── dibujo ─────────────────────────

const PLACES = [
  // lugar, centro x, alto del bloque, colores del bloque, alto maximo de la figura
  { place: 2, cx: 210, bh: 200, stops: ["#9AA3AE", "#F2F5F8", "#9AA3AE"], fig: 420 },
  { place: 1, cx: 500, bh: 260, stops: ["#B8860B", "#FFE08A", "#B8860B"], fig: 470 },
  { place: 3, cx: 790, bh: 170, stops: ["#8a4b22", "#e6a06a", "#8a4b22"], fig: 420 },
] as const;
const FLOOR = 860;
const ROW_H = 62;

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const levelLabel = (r: RankingRow) => `${r.prestige > 0 ? `${prestigeMark(r.prestige, true)}${r.prestige} · ` : ""}Nv ${r.level}`;

async function tryLoad(src: Buffer | string | null) {
  if (!src || (typeof src === "string" && !existsSync(src))) return null;
  try {
    return await loadImage(src);
  } catch {
    return null;
  }
}

/** Avatar redondo con aro (degradado); sin imagen, circulo liso. */
async function drawAvatar(ctx: SKRSContext2D, avatar: Buffer | null, cx: number, cy: number, r: number, ring: string[] | null, ringW: number): Promise<void> {
  if (ring) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + ringW, 0, Math.PI * 2);
    ctx.fillStyle = gradient(ctx, cx - r, cy, r * 2, ring);
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#2b2838";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const img = await tryLoad(avatar);
  if (img) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/** Insignia con el nombre del rango y el estilo de la tarjeta. Devuelve el ancho. */
function drawRankPill(ctx: SKRSContext2D, x: number, y: number, h: number, size: number, r: RankingRow, align: "left" | "center" = "left"): number {
  ctx.font = `bold ${size}px ${TITLE}`;
  const w = ctx.measureText(r.rankName).width + h;
  const left = align === "center" ? x - w / 2 : x;
  const t = tierFill(ctx, r.tier, left, y, w);
  ctx.save();
  if (t.glow) {
    ctx.shadowColor = t.glow;
    ctx.shadowBlur = 10;
  }
  roundRect(ctx, left, y, w, h, h / 2);
  ctx.fillStyle = t.fill;
  ctx.fill();
  ctx.restore();
  if (r.tier === 0) {
    roundRect(ctx, left, y, w, h, h / 2);
    ctx.strokeStyle = "#aab2bd";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = t.text === "rainbow" ? gradient(ctx, left, y, w, RAINBOW) : t.text;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(r.rankName, left + h / 2, y + h / 2 + 1);
  return w;
}

/** Corona dorada (dibujada, no emoji: se ve igual en cualquier PC). */
function drawCrown(ctx: SKRSContext2D, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.38);
  ctx.beginPath();
  ctx.moveTo(-s / 2, s * 0.35);
  ctx.lineTo(-s / 2, -s * 0.2);
  ctx.lineTo(-s / 4, s * 0.05);
  ctx.lineTo(0, -s * 0.35);
  ctx.lineTo(s / 4, s * 0.05);
  ctx.lineTo(s / 2, -s * 0.2);
  ctx.lineTo(s / 2, s * 0.35);
  ctx.closePath();
  ctx.fillStyle = gradient(ctx, -s / 2, 0, s, ["#B8860B", "#FFE08A", "#B8860B"]);
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 6;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#e0587f";
  for (const px of [-s / 2, 0, s / 2]) {
    ctx.beginPath();
    ctx.arc(px, px === 0 ? -s * 0.35 : -s * 0.2, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Barra de avance dentro del nivel con el color del rango. */
function drawBar(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: RankingRow): void {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
  const frac = r.level >= r.max ? 1 : Math.max(0, Math.min(1, r.into / Math.max(1, r.needed)));
  if (frac <= 0) return;
  roundRect(ctx, x, y, Math.max(h, w * frac), h, h / 2);
  ctx.fillStyle = r.tier >= 10 ? gradient(ctx, x, y, w, RAINBOW) : tierFill(ctx, Math.max(r.tier, 1), x, y, w).fill;
  ctx.fill();
}

async function drawRow(ctx: SKRSContext2D, y: number, r: RankingRow, shade: number, highlight: string | null): Promise<void> {
  roundRect(ctx, 40, y, 920, ROW_H - 8, 14);
  ctx.fillStyle = `rgba(255,255,255,${shade})`;
  ctx.fill();
  if (highlight) {
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const mid = y + (ROW_H - 8) / 2;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#cbb6ff";
  ctx.font = `bold ${r.position >= 100 ? 24 : 32}px ${TITLE}`;
  ctx.fillText(`#${r.position}`, 60, mid + 1);
  await drawAvatar(ctx, r.avatar, 160, mid, 20, null, 0);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 28px ${TITLE}`;
  ctx.textBaseline = "middle";
  ctx.fillText(fitText(ctx, r.name, 280), 196, mid + 1);
  drawRankPill(ctx, 490, mid - 13, 26, 16, r);
  drawBar(ctx, 660, mid - 5, 160, 10, r);
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold 26px ${TITLE}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(levelLabel(r), 940, mid + 1);
  ctx.textAlign = "left";
}

export async function renderRanking(d: RankingData): Promise<Buffer> {
  const rest = d.rows.slice(3);
  const listTop = FLOOR + 160;
  const listEnd = listTop + rest.length * ROW_H + (d.me ? ROW_H + 30 : 0);
  const sponsor = d.sponsor ? await loadImage(d.sponsor).catch(() => null) : null;
  const H = listEnd + 70 + (sponsor ? SPONSOR_BLOCK : 0);
  const W = RANKING_W;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1a0b2e");
  bg.addColorStop(0.5, "#2b1150");
  bg.addColorStop(1, "#120822");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Reflectores con el color de cada Vocaloid del podio (2.º, 1.º, 3.º).
  const [first, second, third] = d.bots;
  const byPlace: Record<number, string> = { 1: first, 2: second, 3: third };
  ctx.save();
  ctx.filter = "blur(28px)";
  for (const [sx, p] of [[120, 2], [500, 1], [880, 3]] as const) {
    const tx = PLACES.find((q) => q.place === p)!.cx;
    ctx.beginPath();
    ctx.moveTo(sx - 20, -10);
    ctx.lineTo(sx + 20, -10);
    ctx.lineTo(tx + 170, 700);
    ctx.lineTo(tx - 170, 700);
    ctx.closePath();
    ctx.fillStyle = hexA(d.colors[byPlace[p]!] ?? "#ffffff", 0.27);
    ctx.fill();
  }
  ctx.restore();

  // Notas y destellos de fondo (siempre los mismos).
  let seed = 3;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  ctx.font = `26px "Segoe UI Symbol", ${FONT}`;
  ctx.textBaseline = "top";
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${(0.15 + rnd() * 0.4).toFixed(2)})`;
    ctx.fillText("♪♫✦·"[Math.floor(rnd() * 4)]!, rnd() * W, rnd() * 720);
  }

  // Titulo.
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold 68px ${TITLE}`;
  ctx.fillText("RANKING DE PAPUS", W / 2, 100);
  ctx.restore();
  ctx.font = `26px ${FONT}`;
  ctx.fillStyle = "#d9c8ff";
  ctx.fillText(`Los Papus con más nivel del servidor  ·  ${d.date}`, W / 2, 145);
  ctx.textAlign = "left";

  // Podio: luz, figura del Vocaloid parada en su bloque, bloque, numero y Papu sobre el borde.
  for (const p of PLACES) {
    const bot = byPlace[p.place]!;
    const top = FLOOR - p.bh;
    ctx.save();
    ctx.filter = "blur(40px)";
    ctx.beginPath();
    ctx.ellipse(p.cx, top - 210, 190, 190, 0, 0, Math.PI * 2);
    ctx.fillStyle = hexA(d.colors[bot] ?? "#ffffff", 0.35);
    ctx.fill();
    ctx.restore();
    const fig = await tryLoad(path.join(FIGURES, `${bot}_figura.png`));
    if (fig) {
      const s = Math.min(p.fig / fig.height, 330 / fig.width);
      const fw = Math.round(fig.width * s);
      const fh = Math.round(fig.height * s);
      // Se desvanece abajo: lo que sobresale a los lados del bloque no termina en un corte recto.
      const layer = createCanvas(fw, fh);
      const lc = layer.getContext("2d");
      lc.drawImage(fig, 0, 0, fw, fh);
      const fade = lc.createLinearGradient(0, fh - 130, 0, fh - 50);
      fade.addColorStop(0, "rgba(0,0,0,0)");
      fade.addColorStop(1, "rgba(0,0,0,1)");
      lc.globalCompositeOperation = "destination-out";
      lc.fillStyle = fade;
      lc.fillRect(0, fh - 130, fw, 130);
      ctx.drawImage(layer, p.cx - fw / 2, top - fh + 60);
    }
    ctx.fillStyle = gradient(ctx, p.cx - 130, top, 260, [...p.stops]);
    ctx.fillRect(p.cx - 130, top, 260, p.bh);
    ctx.fillStyle = "rgba(255,255,255,0.47)";
    ctx.fillRect(p.cx - 130, top, 260, 8);
    ctx.fillStyle = "rgba(0,0,0,0.27)";
    ctx.font = `bold 96px ${TITLE}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(String(p.place), p.cx, top + p.bh - 22);
    ctx.textAlign = "left";
    const r = d.rows[p.place - 1];
    if (r) {
      await drawAvatar(ctx, r.avatar, p.cx, top + 6, 55, [...p.stops], 6);
      if (p.place === 1) drawCrown(ctx, p.cx + 52, top - 50, 42);
    }
  }

  // Suelo del escenario y placas con nombre, nivel y rango de los tres primeros.
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(0, FLOOR, W, 6);
  ctx.textAlign = "center";
  for (const p of PLACES) {
    const r = d.rows[p.place - 1];
    if (!r) continue;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 30px ${TITLE}`;
    ctx.fillText(fitText(ctx, r.name, 270), p.cx, FLOOR + 52);
    ctx.fillStyle = "#d9c8ff";
    ctx.font = `24px ${FONT}`;
    ctx.fillText(r.prestige > 0 ? `${prestigeMark(r.prestige, true)}${r.prestige} · Nivel ${r.level}` : `Nivel ${r.level}`, p.cx, FLOOR + 88);
    drawRankPill(ctx, p.cx, FLOOR + 104, 28, 18, r, "center");
    ctx.textAlign = "center";
  }
  ctx.textAlign = "left";

  // Del 4.º al 10.º y, si no esta entre ellos, quien lo pidio.
  let y = listTop;
  for (const [k, r] of rest.entries()) {
    await drawRow(ctx, y, r, k % 2 ? 0.055 : 0.086, null);
    y += ROW_H;
  }
  if (d.me) {
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold 22px ${TITLE}`;
    ctx.fillText("· · ·", W / 2, y + 12);
    ctx.textAlign = "left";
    y += 30;
    await drawRow(ctx, y, d.me, 0.12, "#ffe14d");
    y += ROW_H;
  }

  // Patrocinador: «PATROCINADO POR» y su tarjeta (sin @: no se le notifica ni se le nombra en el mensaje).
  if (sponsor) {
    y += 24;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.save();
    ctx.shadowColor = "rgba(255,216,107,0.6)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ffd86b";
    ctx.font = `bold 26px ${TITLE}`;
    ctx.fillText("✦  PATROCINADO POR  ✦", W / 2, y + 26);
    ctx.restore();
    const sx = (W - SPONSOR_W) / 2, sy = y + 44;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, sx, sy, SPONSOR_W, SPONSOR_H, 24);
    ctx.fillStyle = "#000000";
    ctx.fill();
    ctx.restore();
    ctx.drawImage(sponsor, sx, sy, SPONSOR_W, SPONSOR_H);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#a996d6";
  ctx.font = `20px ${FONT}`;
  ctx.fillText("Gana XP escribiendo y en voz  ·  /nivel para ver tu tarjeta", W / 2, H - 34);
  return canvas.toBuffer("image/png");
}

// ───────────────────────── rankings de Shaulitas, colección y trivia (23 nov. 2026) ─────────────────────────

/** Una fila de un ranking lateral: el valor ya formateado y, si hay, el avance (0 a 1) para una barrita. */
export interface SideRow {
  position: number;
  name: string;
  avatar: Buffer | null;
  value: string;
  frac?: number;
  /** Puestos que subió (+) o bajó (−) desde la edición de ayer; "nuevo" si entró al top; null/ausente = sin flecha. */
  cambio?: Cambio;
  /** Es quien pidió el ranking (se marca con un borde). */
  yo?: boolean;
}

/** Cambio de puesto desde la edición anterior del ranking (GyroP, 28 nov. 2026). */
export type Cambio = number | "nuevo" | null;

/** Ancho de la pastilla del cambio de puesto (para reservar el espacio). */
const CAMBIO_W = 64;

/**
 * Pastilla del cambio de puesto centrada en (cx, cy): triángulo verde y lo que subió, rojo y lo que bajó, «=» gris o
 * NUEVO dorado. Los triángulos se dibujan (no son texto): se ven igual en el PC y en la nube.
 */
export function drawCambio(ctx: SKRSContext2D, cx: number, cy: number, c: Cambio | undefined, s = 1): void {
  if (c === null || c === undefined) return;
  const h = Math.round(26 * s);
  const [bg, fg] = c === "nuevo" ? ["#4d3d12", "#ffd86b"] : c === 0 ? ["#33304a", "#b8b3d6"] : c > 0 ? ["#1f4d33", "#6ef09a"] : ["#4d1f2a", "#ff8a98"];
  ctx.save();
  ctx.font = `bold ${Math.round((c === "nuevo" ? 14 : 18) * s)}px ${TITLE}`;
  const label = c === "nuevo" ? "NUEVO" : c === 0 ? "=" : String(Math.abs(c));
  const tri = typeof c === "number" && c !== 0 ? Math.round(10 * s) : 0;
  const tw = ctx.measureText(label).width;
  const w = Math.max(CAMBIO_W * s, tw + tri + (tri ? 6 * s : 0) + 18 * s);
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  let x = cx - (tw + tri + (tri ? 6 * s : 0)) / 2;
  if (tri && typeof c === "number") {
    ctx.beginPath();
    if (c > 0) {
      ctx.moveTo(x, cy + tri * 0.45);
      ctx.lineTo(x + tri, cy + tri * 0.45);
      ctx.lineTo(x + tri / 2, cy - tri * 0.5);
    } else {
      ctx.moveTo(x, cy - tri * 0.45);
      ctx.lineTo(x + tri, cy - tri * 0.45);
      ctx.lineTo(x + tri / 2, cy + tri * 0.5);
    }
    ctx.closePath();
    ctx.fill();
    x += tri + 6 * s;
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, cy + 1);
  ctx.restore();
}

export interface SidePanel {
  title: string;
  subtitle: string;
  /** Color del título y de la barra. */
  color: string;
  rows: SideRow[];
}

const SIDE_ROW = 56;
const PANEL_HEAD = 92;
const panelHeight = (rows: number) => PANEL_HEAD + Math.max(1, rows) * SIDE_ROW + 18;

async function drawPanel(ctx: SKRSContext2D, x: number, y: number, w: number, p: SidePanel): Promise<number> {
  const h = panelHeight(p.rows.length);
  roundRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fill();
  ctx.strokeStyle = hexA(p.color, 0.55);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = p.color;
  ctx.font = `bold 38px ${TITLE}`;
  ctx.fillText(fitText(ctx, p.title, w - 48), x + 24, y + 50);
  ctx.fillStyle = "#d9c8ff";
  ctx.font = `20px ${FONT}`;
  ctx.fillText(fitText(ctx, p.subtitle, w - 48), x + 24, y + 78);
  let ry = y + PANEL_HEAD;
  if (!p.rows.length) {
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.font = `22px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillText("Todavía nadie. ¡Sé el primero!", x + 24, ry + SIDE_ROW / 2);
  }
  for (const [k, r] of p.rows.entries()) {
    const mid = ry + (SIDE_ROW - 8) / 2;
    roundRect(ctx, x + 14, ry, w - 28, SIDE_ROW - 8, 12);
    ctx.fillStyle = `rgba(255,255,255,${k % 2 ? 0.04 : 0.075})`;
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = k < 3 ? ["#ffd86b", "#e3e8f0", "#e8a36b"][k]! : "#cbb6ff";
    ctx.font = `bold ${r.position >= 100 ? 20 : 26}px ${TITLE}`;
    ctx.fillText(`#${r.position}`, x + 28, mid + 1);
    await drawAvatar(ctx, r.avatar, x + 112, mid, 18, null, 0);
    if (r.yo) {
      roundRect(ctx, x + 14, ry, w - 28, SIDE_ROW - 8, 12);
      ctx.strokeStyle = "#ffe14d";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 24px ${TITLE}`;
    const valueW = (r.frac !== undefined ? 200 : 150) + (r.cambio != null ? CAMBIO_W + 14 : 0);
    ctx.fillText(fitText(ctx, r.name, w - 150 - valueW - 20), x + 142, mid + 1);
    if (r.cambio != null) drawCambio(ctx, x + w - 30 - (r.frac !== undefined ? 200 : 150) - CAMBIO_W / 2, mid, r.cambio);
    ctx.textAlign = "right";
    ctx.font = `bold 24px ${TITLE}`;
    ctx.fillText(r.value, x + w - 30, mid + 1);
    if (r.frac !== undefined) {
      const bw = 90, bx = x + w - 30 - 78 - bw, by = mid - 5;
      roundRect(ctx, bx, by, bw, 10, 5);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fill();
      if (r.frac > 0) {
        roundRect(ctx, bx, by, Math.max(10, bw * Math.min(1, r.frac)), 10, 5);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
    }
    ctx.textAlign = "left";
    ry += SIDE_ROW;
  }
  return h;
}

function backdrop(ctx: SKRSContext2D, W: number, H: number): void {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1a0b2e");
  bg.addColorStop(0.5, "#2b1150");
  bg.addColorStop(1, "#120822");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
}

/** Ranking de la trivia (GyroP, 23 nov. 2026): una columna por dificultad, separado de los demás. */
export async function renderTriviaRanking(panels: SidePanel[], date: string): Promise<Buffer> {
  const colW = 600;
  const W = 60 + panels.length * (colW + 30) + 30;
  const H = 200 + Math.max(...panels.map((p) => panelHeight(p.rows.length))) + 90;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  backdrop(ctx, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold 64px ${TITLE}`;
  ctx.fillText("RANKING DE LA TRIVIA", W / 2, 96);
  ctx.font = `26px ${FONT}`;
  ctx.fillStyle = "#d9c8ff";
  ctx.fillText(`Aciertos de cada Papu en /trivia  ·  ${date}`, W / 2, 140);
  for (const [k, p] of panels.entries()) await drawPanel(ctx, 45 + k * (colW + 30), 180, colW, p);
  ctx.textAlign = "center";
  ctx.fillStyle = "#a996d6";
  ctx.font = `20px ${FONT}`;
  ctx.fillText("Juega con /trivia o en el celular de Neru", W / 2, H - 34);
  return canvas.toBuffer("image/png");
}

// ───────────────────────── tablero de tres columnas (GyroP, 28 nov. 2026) ─────────────────────────

/** Una columna del tablero: los 10 primeros (y, si quien lo pide no está, su fila al final). */
export interface TableroColumna {
  title: string;
  subtitle: string;
  color: string;
  rows: SideRow[];
}

export interface TableroData {
  /** Fecha visible, "28 nov. 2026". */
  date: string;
  columns: TableroColumna[];
  /** Tarjeta de nivel (PNG, 1000×340) del Papu que patrocina hoy; sin él, nada. */
  sponsor?: Buffer | null;
}

const TAB_COL_W = 540;
const TAB_GAP = 30;
const TAB_MARGIN = 60;
const TAB_ROW = 50;
const TAB_PODIO = 300;
const TAB_HEAD_COL = 96;
/** Lugar en el minipodio: desplazamiento desde el centro de la columna, alto del bloque y colores. */
const TAB_PLACES = [
  { place: 2, dx: -160, bh: 72, stops: ["#9AA3AE", "#F2F5F8", "#9AA3AE"] },
  { place: 1, dx: 0, bh: 104, stops: ["#B8860B", "#FFE08A", "#B8860B"] },
  { place: 3, dx: 160, bh: 52, stops: ["#8a4b22", "#e6a06a", "#8a4b22"] },
] as const;

async function drawTableroColumna(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, c: TableroColumna): Promise<void> {
  roundRect(ctx, x, y, w, h, 24);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fill();
  ctx.strokeStyle = hexA(c.color, 0.55);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = c.color;
  ctx.font = `bold 38px ${TITLE}`;
  ctx.fillText(fitText(ctx, c.title, w - 48), x + 24, y + 52);
  ctx.fillStyle = "#d9c8ff";
  ctx.font = `20px ${FONT}`;
  ctx.fillText(fitText(ctx, c.subtitle, w - 48), x + 24, y + 80);

  // Minipodio de los tres primeros.
  const floor = y + TAB_HEAD_COL + TAB_PODIO;
  const cx = x + w / 2;
  if (!c.rows.length) {
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.font = `22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText("Todavía nadie. ¡Sé el primero!", cx, y + TAB_HEAD_COL + 60);
  }
  for (const p of TAB_PLACES) {
    const r = c.rows[p.place - 1];
    const px = cx + p.dx;
    const top = floor - p.bh;
    ctx.fillStyle = gradient(ctx, px - 70, top, 140, [...p.stops]);
    roundRect(ctx, px - 70, top, 140, p.bh, 10);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.27)";
    ctx.font = `bold ${p.place === 1 ? 52 : 40}px ${TITLE}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(String(p.place), px, top + (p.place === 1 ? 62 : p.place === 2 ? 50 : 44));
    if (!r) continue;
    const cambioY = top - 22;
    drawCambio(ctx, px, cambioY, r.cambio);
    const valueY = cambioY - (r.cambio != null ? 24 : 6);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#d9c8ff";
    ctx.font = `20px ${FONT}`;
    ctx.fillText(fitText(ctx, r.value, 150), px, valueY);
    const nameY = valueY - 26;
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 23px ${TITLE}`;
    ctx.fillText(fitText(ctx, r.name, 150), px, nameY);
    await drawAvatar(ctx, r.avatar, px, nameY - 58, 36, [...p.stops], 4);
    if (p.place === 1) drawCrown(ctx, px + 34, nameY - 98, 28);
  }

  // Del 4.º al 10.º y, aparte, quien lo pidió (si no está entre ellos).
  let ry = floor + 10;
  for (const [k, r] of c.rows.slice(3).entries()) {
    if (k === RANKING_TOP - 3) {
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold 20px ${TITLE}`;
      ctx.fillText("· · ·", cx, ry + 10);
      ry += 22;
    }
    const mid = ry + (TAB_ROW - 6) / 2;
    roundRect(ctx, x + 14, ry, w - 28, TAB_ROW - 6, 12);
    ctx.fillStyle = `rgba(255,255,255,${k % 2 ? 0.04 : 0.075})`;
    ctx.fill();
    if (r.yo) {
      ctx.strokeStyle = "#ffe14d";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#cbb6ff";
    ctx.font = `bold ${r.position >= 100 ? 18 : 23}px ${TITLE}`;
    ctx.fillText(`#${r.position}`, x + 28, mid + 1);
    await drawAvatar(ctx, r.avatar, x + 100, mid, 16, null, 0);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 22px ${TITLE}`;
    const vw = Math.max(70, ctx.measureText(r.value).width);
    ctx.fillText(r.value, x + w - 28, mid + 1);
    let right = x + w - 28 - vw - 14;
    if (r.frac !== undefined) {
      const bw = 70, by = mid - 4;
      roundRect(ctx, right - bw, by, bw, 8, 4);
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fill();
      if (r.frac > 0) {
        roundRect(ctx, right - bw, by, Math.max(8, bw * Math.min(1, r.frac)), 8, 4);
        ctx.fillStyle = c.color;
        ctx.fill();
      }
      right -= bw + 12;
    }
    if (r.cambio != null) {
      drawCambio(ctx, right - CAMBIO_W / 2, mid, r.cambio, 0.9);
      right -= CAMBIO_W + 10;
    }
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 22px ${TITLE}`;
    ctx.fillText(fitText(ctx, r.name, right - (x + 126)), x + 126, mid + 1);
    ry += TAB_ROW;
  }
  ctx.textAlign = "left";
}

/** Alto de las columnas del tablero según la columna con más filas. */
function tableroColH(columns: TableroColumna[]): number {
  const maxRows = Math.max(3, ...columns.map((c) => c.rows.length));
  return TAB_HEAD_COL + TAB_PODIO + 10 + (maxRows - 3) * TAB_ROW + (maxRows > RANKING_TOP ? 22 : 0) + 14;
}

/**
 * Ranking diario como tablero (opción B elegida por GyroP, 28 nov. 2026): una columna por ranking (nivel, Shaulitas,
 * colección), cada una con su minipodio y del 4.º al 10.º, con el cambio de puesto desde ayer; arriba, el título y la
 * tarjeta del patrocinador. Reemplaza al ranking ancho del 23 nov., que quedaba apretado.
 */
export async function renderRankingTablero(d: TableroData): Promise<Buffer> {
  const n = Math.max(1, d.columns.length);
  const W = Math.max(1500, TAB_MARGIN * 2 + n * TAB_COL_W + (n - 1) * TAB_GAP);
  const colW = (W - TAB_MARGIN * 2 - (n - 1) * TAB_GAP) / n;
  const sponsor = d.sponsor ? await loadImage(d.sponsor).catch(() => null) : null;
  const SW = 640, SH = Math.round((SW * 340) / 1000);
  const headH = sponsor ? 64 + SH + 30 : 200;
  const colH = tableroColH(d.columns);
  const H = headH + colH + 80;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  backdrop(ctx, W, H);
  // Luz del color de cada columna detrás del minipodio.
  ctx.save();
  ctx.filter = "blur(60px)";
  for (const [k, c] of d.columns.entries()) {
    ctx.beginPath();
    ctx.ellipse(TAB_MARGIN + k * (colW + TAB_GAP) + colW / 2, headH + 160, colW / 2.2, 180, 0, 0, Math.PI * 2);
    ctx.fillStyle = hexA(c.color, 0.16);
    ctx.fill();
  }
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold 72px ${TITLE}`;
  const titleY = sponsor ? headH / 2 + 4 : 110;
  ctx.fillText("RANKING DE PAPUS", TAB_MARGIN, titleY);
  ctx.restore();
  ctx.font = `26px ${FONT}`;
  ctx.fillStyle = "#d9c8ff";
  ctx.fillText(`Edición del ${d.date}  ·  las flechas comparan con ayer`, TAB_MARGIN, titleY + 46);

  if (sponsor) {
    const sx = W - TAB_MARGIN - SW, sy = 64;
    ctx.textAlign = "center";
    ctx.save();
    ctx.shadowColor = "rgba(255,216,107,0.6)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#ffd86b";
    ctx.font = `bold 24px ${TITLE}`;
    ctx.fillText("✦  PATROCINADO POR  ✦", sx + SW / 2, 50);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRect(ctx, sx, sy, SW, SH, 22);
    ctx.fillStyle = "#000000";
    ctx.fill();
    ctx.restore();
    ctx.drawImage(sponsor, sx, sy, SW, SH);
  }

  for (const [k, c] of d.columns.entries()) await drawTableroColumna(ctx, TAB_MARGIN + k * (colW + TAB_GAP), headH, colW, colH, c);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#a996d6";
  ctx.font = `20px ${FONT}`;
  ctx.fillText("Gana XP escribiendo y en voz  ·  /nivel para ver tu tarjeta  ·  /ranking para ver tu puesto", W / 2, H - 32);
  return canvas.toBuffer("image/png");
}
