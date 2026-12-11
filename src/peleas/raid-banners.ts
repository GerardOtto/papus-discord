// Estilos alternativos del banner de la raid de jefe (GyroP, 28 nov. 2026: «los stats solo como números se entienden
// peor que las barritas del 1vs1»). Cuatro propuestas para elegir; usan los íconos dibujados de las peleas (corazón,
// espada, escudo y bota: sin emojis, se ven igual en la VM). La vida del jefe pasa la de cualquier Vocaloid, así que su
// barra se compara con la vida de TODO el equipo junto.
import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { fitText, FONT, roundRect } from "../levels/card";
import { statIcon, type Icon } from "./images";
import type { RaidCard } from "./raid-images";

const TITLE = `"Bahnschrift", "Noto Sans Display", ${FONT}`;
const fmtOdds = (n: number) => `×${n.toFixed(2).replace(".", ",")}`;

/** Máximos para que las barras se comparen entre todos los luchadores (como en el 1vs1). */
export interface RaidMax {
  vida: number;
  ataque: number;
  defensa: number;
  agilidad: number;
}

export type EstiloRaid = "barras" | "videojuego" | "fuerzas" | "cartas";

const STATS: [Icon, string, string][] = [
  ["vida", "VIDA", "#ff5c7a"],
  ["ataque", "ATAQUE", "#ff9f1c"],
  ["defensa", "DEFENSA", "#36c5f0"],
  ["agilidad", "AGILIDAD", "#3ddc84"],
];

const valor = (c: RaidCard, k: Icon) => c[k];

async function avatar(ctx: SKRSContext2D, img: Image, cx: number, cy: number, r: number, ring: string, glow = 0): Promise<void> {
  ctx.save();
  if (glow) {
    ctx.shadowColor = ring;
    ctx.shadowBlur = glow;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r + Math.max(4, r / 16), 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function center(ctx: SKRSContext2D, text: string, cx: number, y: number, maxW: number, size: number, color: string, weight = "bold", family = TITLE): void {
  ctx.font = `${weight} ${size}px ${family}`;
  let s = size;
  while (s > 10 && ctx.measureText(text).width > maxW) ctx.font = `${weight} ${--s}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(fitText(ctx, text, maxW), cx, y);
}

/** Barras con ícono (como el 1vs1): `w` de ancho total desde (x, y). `maxVida` aparte (la del jefe es otra escala). */
function barras(ctx: SKRSContext2D, c: RaidCard, max: RaidMax, x: number, y: number, w: number, rowH: number, font: number, conEtiqueta: boolean): void {
  const iconS = Math.round(rowH * 0.32);
  const labelW = conEtiqueta ? font * 5.6 : 0;
  const numW = font * 2.4;
  const barX = x + iconS * 2 + 8 + labelW;
  const barW = w - (barX - x) - numW;
  const h = Math.max(8, Math.round(rowH * 0.45));
  STATS.forEach(([k, label, color], i) => {
    const cy = y + i * rowH;
    statIcon(ctx, k, x + iconS, cy, iconS, color);
    ctx.textBaseline = "middle";
    if (conEtiqueta) {
      ctx.font = `bold ${font}px ${FONT}`;
      ctx.fillStyle = "#e8e2f5";
      ctx.textAlign = "left";
      ctx.fillText(label, x + iconS * 2 + 8, cy);
    }
    roundRect(ctx, barX, cy - h / 2, barW, h, h / 2);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fill();
    const v = valor(c, k);
    roundRect(ctx, barX, cy - h / 2, Math.max(h, (Math.max(0, v) / Math.max(1, max[k])) * barW), h, h / 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.font = `bold ${font}px ${FONT}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "right";
    ctx.fillText(k === "agilidad" ? `${v}%` : String(v), x + w, cy);
    ctx.textBaseline = "alphabetic";
  });
}

function pastilla(ctx: SKRSContext2D, text: string, cx: number, cy: number, color: string, size: number): void {
  ctx.font = `bold ${size}px ${TITLE}`;
  const w = ctx.measureText(text).width + size * 1.6;
  const h = size * 1.7;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = "rgba(10,6,20,0.75)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy + 1);
  ctx.textBaseline = "alphabetic";
}

function cajaCuota(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, label: string, q: number, color: string): void {
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  center(ctx, label, x + w / 2, y + h * 0.36, w - 30, Math.round(h * 0.2), "#ffffff", "600", FONT);
  center(ctx, fmtOdds(q), x + w / 2, y + h * 0.82, w - 30, Math.round(h * 0.4), color);
}

function fondo(ctx: SKRSContext2D, W: number, H: number, glowX: number, glowY: number): void {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#2a0d14");
  bg.addColorStop(1, "#120c22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.filter = "blur(80px)";
  ctx.beginPath();
  ctx.ellipse(glowX, glowY, 300, 260, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,60,60,0.35)";
  ctx.fill();
  ctx.restore();
}

/** La vida del jefe se compara con la del equipo entero (si no, su barra se sale). */
const maxJefe = (max: RaidMax, equipo: RaidCard[]): RaidMax => ({ ...max, vida: Math.max(1, equipo.reduce((a, c) => a + c.vida, 0)) });

// ── A · Barras: el diseño de ahora, con las barritas del 1vs1 ──────────────────────────────────────────────────
async function estiloBarras(jefe: RaidCard, equipo: RaidCard[], cuotaEquipo: number, max: RaidMax): Promise<Buffer> {
  const W = 1500, H = 860;
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  fondo(ctx, W, H, 330, 320);
  ctx.textAlign = "left";
  ctx.font = `bold 30px ${TITLE}`;
  ctx.fillStyle = "#ff8a8a";
  ctx.fillText("JEFE", 60, 70);
  await avatar(ctx, await loadImage(jefe.avatar), 330, 290, 175, "#ff4d4d", 50);
  center(ctx, jefe.name.toUpperCase(), 330, 540, 560, 60, "#ffffff");
  barras(ctx, jefe, maxJefe(max, equipo), 90, 590, 480, 44, 20, true);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = "#c9b6c9";
  ctx.textAlign = "center";
  ctx.fillText("La barra de vida del jefe se compara con la de todo el equipo junto", 330, 790);
  center(ctx, "VS", 700, 400, 200, 96, "#ffd86b");
  ctx.textAlign = "left";
  ctx.font = `bold 30px ${TITLE}`;
  ctx.fillStyle = "#8ad8ff";
  ctx.fillText("EQUIPO", 820, 70);
  const cw = 300, ch = 270;
  for (const [k, e] of equipo.entries()) {
    const x = 820 + (k % 2) * (cw + 20), y = 95 + Math.floor(k / 2) * (ch + 18);
    roundRect(ctx, x, y, cw, ch, 22);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    await avatar(ctx, await loadImage(e.avatar), x + 58, y + 62, 42, e.color);
    ctx.textAlign = "left";
    ctx.font = `bold 26px ${TITLE}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(fitText(ctx, e.name, cw - 120), x + 112, y + 58);
    ctx.font = `bold 17px ${TITLE}`;
    ctx.fillStyle = "#7ee08a";
    ctx.fillText(`Sigue vivo ${fmtOdds(e.cuota)}`, x + 112, y + 86);
    barras(ctx, e, max, x + 18, y + 135, cw - 36, 34, 15, true);
  }
  cajaCuota(ctx, 820, 680, 300, 140, "Gana el jefe", jefe.cuota, "#ff6b6b");
  cajaCuota(ctx, 1140, 680, 300, 140, "Gana el equipo", cuotaEquipo, "#6bb8ff");
  return c.toBuffer("image/png");
}

// ── B · Videojuego: barra de vida gigante del jefe arriba y el equipo en fila ──────────────────────────────────
async function estiloVideojuego(jefe: RaidCard, equipo: RaidCard[], cuotaEquipo: number, max: RaidMax): Promise<Buffer> {
  const W = 1500, H = 860;
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  fondo(ctx, W, H, 750, 120);
  // Cabecera del jefe.
  await avatar(ctx, await loadImage(jefe.avatar), 140, 140, 95, "#ff4d4d", 40);
  ctx.textAlign = "left";
  ctx.font = `bold 22px ${TITLE}`;
  ctx.fillStyle = "#ff8a8a";
  ctx.fillText("RAID DE JEFE", 270, 70);
  // Nombres largos (Banica Conchita, Sateriasis Venomania): se achica la letra antes de cortar con «…».
  const titulo = jefe.name.toUpperCase();
  let px = 58;
  ctx.font = `bold ${px}px ${TITLE}`;
  while (px > 34 && ctx.measureText(titulo).width > 470) ctx.font = `bold ${(px -= 2)}px ${TITLE}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(fitText(ctx, titulo, 470), 270, 128);
  // Barra de vida segmentada, de lado a lado.
  const bx = 270, by = 150, bw = 1170, bh = 46;
  roundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 12);
  ctx.fillStyle = "#0d0610";
  ctx.fill();
  const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  g.addColorStop(0, "#ff2d55");
  g.addColorStop(1, "#ff9f43");
  roundRect(ctx, bx, by, bw, bh, 9);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  for (let k = 1; k < 10; k++) ctx.fillRect(bx + (bw * k) / 10 - 1, by, 3, bh);
  ctx.font = `bold 26px ${TITLE}`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${jefe.vida} / ${jefe.vida}`, bx + bw / 2, by + bh / 2 + 1);
  ctx.textBaseline = "alphabetic";
  // Ataque, defensa y agilidad del jefe: tres barritas una al lado de la otra, sobre la barra de vida y junto al
  // nombre (GyroP, 28 nov. 2026), como las de los Vocaloids pero en horizontal.
  const otros: [Icon, string][] = [["ataque", "#ff9f1c"], ["defensa", "#36c5f0"], ["agilidad", "#3ddc84"]];
  const sx0 = 790, sw = 190, sgap = 45, sy = 112, sh = 14;
  otros.forEach(([k, color], i) => {
    const x = sx0 + i * (sw + sgap);
    statIcon(ctx, k, x + 11, sy, 11, color);
    const barX = x + 32, barW = 110;
    roundRect(ctx, barX, sy - sh / 2, barW, sh, sh / 2);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fill();
    const tope = Math.max(1, max[k], jefe[k]);
    roundRect(ctx, barX, sy - sh / 2, Math.max(sh, (jefe[k] / tope) * barW), sh, sh / 2);
    ctx.fillStyle = color;
    ctx.fill();
    // El número pegado a su barra (si no, parecía de la siguiente).
    ctx.font = `bold 22px ${TITLE}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(k === "agilidad" ? `${jefe[k]}%` : String(jefe[k]), barX + barW + 10, sy + 1);
    ctx.textBaseline = "alphabetic";
  });
  // El equipo en fila: cara, nombre, barras y la cuota de «sigue vivo».
  const cw = 330, x0 = (W - (cw * 4 + 30 * 3)) / 2;
  for (const [k, e] of equipo.entries()) {
    const x = x0 + k * (cw + 30), y = 260;
    roundRect(ctx, x, y, cw, 400, 24);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    await avatar(ctx, await loadImage(e.avatar), x + cw / 2, y + 85, 62, e.color);
    center(ctx, e.name, x + cw / 2, y + 190, cw - 30, 30, "#ffffff");
    barras(ctx, e, max, x + 22, y + 235, cw - 44, 36, 16, false);
    pastilla(ctx, `Sigue vivo ${fmtOdds(e.cuota)}`, x + cw / 2, y + 400 - 6, "#7ee08a", 20);
  }
  cajaCuota(ctx, 340, 700, 380, 130, "Gana el jefe", jefe.cuota, "#ff6b6b");
  cajaCuota(ctx, 780, 700, 380, 130, "Gana el equipo", cuotaEquipo, "#6bb8ff");
  return c.toBuffer("image/png");
}

// ── C · Fuerzas: jefe contra equipo en barras enfrentadas (quién es más fuerte en cada cosa) ───────────────────
async function estiloFuerzas(jefe: RaidCard, equipo: RaidCard[], cuotaEquipo: number): Promise<Buffer> {
  const W = 1500, H = 820;
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  fondo(ctx, W, H, 260, 260);
  await avatar(ctx, await loadImage(jefe.avatar), 260, 230, 165, "#ff4d4d", 45);
  center(ctx, jefe.name.toUpperCase(), 260, 450, 460, 54, "#ffffff");
  center(ctx, "JEFE", 260, 490, 300, 24, "#ff8a8a");
  // El equipo arriba a la derecha, en fila.
  for (const [k, e] of equipo.entries()) {
    const cx = 640 + k * 210;
    await avatar(ctx, await loadImage(e.avatar), cx, 120, 62, e.color);
    center(ctx, e.name, cx, 215, 200, 24, "#ffffff");
    center(ctx, `vive ${fmtOdds(e.cuota)}`, cx, 245, 200, 20, "#7ee08a");
  }
  // Barras enfrentadas: rojo = jefe, azul = equipo (vida y ataque sumados; defensa y agilidad en promedio).
  const suma = (k: Icon) => equipo.reduce((a, e) => a + e[k], 0);
  const prom = (k: Icon) => Math.round(suma(k) / equipo.length);
  const filas: [Icon, string, number, number, string][] = [
    ["vida", "VIDA", jefe.vida, suma("vida"), "suma"],
    ["ataque", "ATAQUE", jefe.ataque, suma("ataque"), "suma"],
    ["defensa", "DEFENSA", jefe.defensa, prom("defensa"), "promedio"],
    ["agilidad", "AGILIDAD", jefe.agilidad, prom("agilidad"), "promedio"],
  ];
  const bx = 640, bw = 800, by0 = 320, rowH = 70, h = 30;
  center(ctx, "JEFE", bx + 60, by0 - 25, 200, 22, "#ff8a8a");
  center(ctx, "EQUIPO", bx + bw - 60, by0 - 25, 200, 22, "#8ad8ff");
  filas.forEach(([k, label, j, e, como], i) => {
    const cy = by0 + 20 + i * rowH;
    const fj = j / Math.max(1, j + e);
    roundRect(ctx, bx, cy - h / 2, bw, h, h / 2);
    ctx.fillStyle = "#4da3ff";
    ctx.fill();
    ctx.save();
    roundRect(ctx, bx, cy - h / 2, bw, h, h / 2);
    ctx.clip();
    ctx.fillStyle = "#ff4d5e";
    ctx.fillRect(bx, cy - h / 2, bw * fj, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(bx + bw * fj - 2, cy - h / 2, 4, h);
    ctx.restore();
    ctx.font = `bold 22px ${TITLE}`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(k === "agilidad" ? `${j}%` : String(j), bx + 16, cy + 1);
    ctx.textAlign = "right";
    ctx.fillText(k === "agilidad" ? `${e}%` : String(e), bx + bw - 16, cy + 1);
    ctx.textBaseline = "alphabetic";
    statIcon(ctx, k, bx - 140, cy, 13, filas[i]![0] === "vida" ? "#ff5c7a" : k === "ataque" ? "#ff9f1c" : k === "defensa" ? "#36c5f0" : "#3ddc84");
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = "#e8e2f5";
    ctx.textAlign = "left";
    ctx.fillText(label, bx - 118, cy - 2);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = "#b9b0cc";
    ctx.fillText(`equipo: ${como}`, bx - 118, cy + 17);
  });
  cajaCuota(ctx, 640, 640, 380, 140, "Gana el jefe", jefe.cuota, "#ff6b6b");
  cajaCuota(ctx, 1060, 640, 380, 140, "Gana el equipo", cuotaEquipo, "#6bb8ff");
  return c.toBuffer("image/png");
}

// ── D · Cartas: cinco cartas coleccionables con un rombo de estadísticas ───────────────────────────────────────
function rombo(ctx: SKRSContext2D, c: RaidCard, max: RaidMax, cx: number, cy: number, r: number, color: string): void {
  const ejes: Icon[] = ["vida", "ataque", "agilidad", "defensa"]; // arriba, derecha, abajo, izquierda
  const ang = (i: number) => -Math.PI / 2 + (i * Math.PI) / 2;
  ctx.save();
  for (const f of [1, 0.66, 0.33]) {
    ctx.beginPath();
    ejes.forEach((_, i) => ctx[i ? "lineTo" : "moveTo"](cx + Math.cos(ang(i)) * r * f, cy + Math.sin(ang(i)) * r * f));
    ctx.closePath();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  ejes.forEach((k, i) => {
    const f = Math.max(0.12, Math.min(1, c[k] / Math.max(1, max[k])));
    ctx[i ? "lineTo" : "moveTo"](cx + Math.cos(ang(i)) * r * f, cy + Math.sin(ang(i)) * r * f);
  });
  ctx.closePath();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  const colores: Record<Icon, string> = { vida: "#ff5c7a", ataque: "#ff9f1c", defensa: "#36c5f0", agilidad: "#3ddc84" };
  ejes.forEach((k, i) => {
    const x = cx + Math.cos(ang(i)) * (r + 26), y = cy + Math.sin(ang(i)) * (r + 26);
    statIcon(ctx, k, x, y - 9, 10, colores[k]);
    ctx.font = `bold 15px ${TITLE}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(k === "agilidad" ? `${c[k]}%` : String(c[k]), x, y + 17);
  });
}

async function estiloCartas(jefe: RaidCard, equipo: RaidCard[], cuotaEquipo: number, max: RaidMax): Promise<Buffer> {
  const W = 1500, H = 820;
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  fondo(ctx, W, H, 200, 380);
  const carta = async (e: RaidCard, x: number, y: number, w: number, h: number, jefeCarta: boolean, mx: RaidMax) => {
    ctx.save();
    if (jefeCarta) {
      ctx.shadowColor = "#ffd23d";
      ctx.shadowBlur = 30;
    }
    roundRect(ctx, x, y, w, h, 22);
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, jefeCarta ? "#5a1220" : "#22183a");
    g.addColorStop(1, "#140d22");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    roundRect(ctx, x, y, w, h, 22);
    ctx.strokeStyle = jefeCarta ? "#ffd23d" : e.color;
    ctx.lineWidth = jefeCarta ? 5 : 3;
    ctx.stroke();
    if (jefeCarta) center(ctx, "JEFE", x + w / 2, y + 36, w - 20, 24, "#ffd23d");
    const r = jefeCarta ? 92 : 66;
    const ay = y + (jefeCarta ? 150 : 100);
    await avatar(ctx, await loadImage(e.avatar), x + w / 2, ay, r, jefeCarta ? "#ff4d4d" : e.color);
    center(ctx, e.name, x + w / 2, ay + r + 42, w - 24, jefeCarta ? 34 : 26, "#ffffff");
    rombo(ctx, e, mx, x + w / 2, ay + r + (jefeCarta ? 200 : 178), jefeCarta ? 82 : 62, jefeCarta ? "#ff5c5c" : e.color);
    pastilla(ctx, jefeCarta ? `Gana ${fmtOdds(e.cuota)}` : `Vive ${fmtOdds(e.cuota)}`, x + w / 2, y + h - 34, jefeCarta ? "#ff8a8a" : "#7ee08a", 20);
  };
  await carta(jefe, 40, 40, 380, 740, true, maxJefe(max, equipo));
  center(ctx, "VS", 495, 420, 140, 80, "#ffd86b");
  for (const [k, e] of equipo.entries()) await carta(e, 570 + k * 232, 60, 216, 560, false, max);
  cajaCuota(ctx, 570, 650, 450, 130, "Gana el jefe", jefe.cuota, "#ff6b6b");
  cajaCuota(ctx, 1040, 650, 450 - 30, 130, "Gana el equipo", cuotaEquipo, "#6bb8ff");
  return c.toBuffer("image/png");
}

/** Banner de la raid en el estilo elegido. */
export async function bannerRaidEstilo(estilo: EstiloRaid, jefe: RaidCard, equipo: RaidCard[], cuotaEquipo: number, max: RaidMax): Promise<Buffer> {
  if (estilo === "videojuego") return estiloVideojuego(jefe, equipo, cuotaEquipo, max);
  if (estilo === "fuerzas") return estiloFuerzas(jefe, equipo, cuotaEquipo);
  if (estilo === "cartas") return estiloCartas(jefe, equipo, cuotaEquipo, max);
  return estiloBarras(jefe, equipo, cuotaEquipo, max);
}
