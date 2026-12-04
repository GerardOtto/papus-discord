// Muestras de banners para elegir con GyroP (23 nov. 2026): juegos nuevos de /nemesis, Tribunal de Gallerian, diseños
// por membresía e insignia «Fan supremo». No toca el bot: solo dibuja PNG en <carpeta>.
//   node --import tsx scripts/muestras-banners.ts <carpeta> <carpeta-con-cuadros-del-PV>
// Sin renders de Diva-a-Render (decisión de GyroP): personajes del motor (MMD) y cuadros del PV de Judgment of Corruption.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT, roundRect } from "../src/levels/card";

const out = process.argv[2] ?? "data/muestras";
const pv = process.argv[3] ?? "data/pv";
mkdirSync(out, { recursive: true });
const ENGINE = path.resolve(import.meta.dirname, "../../Proyecto1/assets/characters");
const BOTS = path.resolve(import.meta.dirname, "../assets/bots");
const TITLE = `"Bahnschrift", "Noto Sans Display", ${FONT}`;
const W = 1200, H = 600;

const img = (p: string) => loadImage(p);
const engine = (id: string, emo: string) => img(path.join(ENGINE, id, `${emo}.png`));
const avatar = (id: string) => img(path.join(BOTS, `${id}_avatar.png`));

function cover(ctx: SKRSContext2D, im: Image, x: number, y: number, w: number, h: number, fx = 0.5, fy = 0.5): void {
  const s = Math.max(w / im.width, h / im.height);
  const sw = w / s, sh = h / s;
  ctx.drawImage(im, (im.width - sw) * fx, (im.height - sh) * fy, sw, sh, x, y, w, h);
}

function figure(ctx: SKRSContext2D, im: Image, cx: number, bottom: number, h: number, flip = false): void {
  const s = h / im.height, w = im.width * s;
  ctx.save();
  if (flip) {
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.translate(-cx, 0);
  }
  ctx.drawImage(im, cx - w / 2, bottom - h, w, h);
  ctx.restore();
}

function circleImg(ctx: SKRSContext2D, im: Image, cx: number, cy: number, r: number, ring: string, ringW = 6): void {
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
  ctx.drawImage(im, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function text(ctx: SKRSContext2D, s: string, x: number, y: number, size: number, color: string, o: { align?: "left" | "center" | "right"; weight?: string; glow?: string; stroke?: string; font?: string } = {}): void {
  ctx.save();
  ctx.font = `${o.weight ?? "bold"} ${size}px ${o.font ?? TITLE}`;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = "alphabetic";
  if (o.glow) {
    ctx.shadowColor = o.glow;
    ctx.shadowBlur = 18;
  }
  if (o.stroke) {
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(4, size / 8);
    ctx.strokeStyle = o.stroke;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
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

function shade(ctx: SKRSContext2D, x0: number, x1: number, stops: [number, string][]): void {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  for (const [k, c] of stops) g.addColorStop(k, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function vignette(ctx: SKRSContext2D, a = 0.6): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Manos de piedra, papel y tijera (PNG de Twemoji en assets/nemesis/manos, CC-BY 4.0), con una sombra suave. */
const MANO_PNG = {
  piedra: await loadImage(path.resolve(import.meta.dirname, "../assets/nemesis/manos/piedra.png")),
  papel: await loadImage(path.resolve(import.meta.dirname, "../assets/nemesis/manos/papel.png")),
  tijera: await loadImage(path.resolve(import.meta.dirname, "../assets/nemesis/manos/tijera.png")),
};
function mano(ctx: SKRSContext2D, tipo: "piedra" | "papel" | "tijera", cx: number, cy: number, s: number, _color?: string): void {
  const t = s * 1.25;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.drawImage(MANO_PNG[tipo], cx - t / 2, cy - t / 2, t, t);
  ctx.restore();
}

async function save(name: string, draw: (ctx: SKRSContext2D) => Promise<void> | void, w = W, h = H): Promise<void> {
  const c = createCanvas(w, h);
  await draw(c.getContext("2d"));
  writeFileSync(path.join(out, `${name}.png`), c.toBuffer("image/png"));
  console.log(`  ${name}.png`);
}

const papuA = { name: "Wicho", im: await avatar("kaito") };
const papuB = { name: "Piña", im: await avatar("rin") };
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);

// ───────────────────────── soborno a ciegas ─────────────────────────

await save("soborno-a", async (ctx) => {
  // Cuadro favorito de GyroP (23 nov. 2026): Gallerian sonriendo con el saco al hombro (broll_judg_nunca).
  cover(ctx, await img(path.join(pv, "pv_nunca.png")), 0, 0, W, H, 0.5, 0.35);
  shade(ctx, 0, W, [[0, "rgba(10,8,14,0.92)"], [0.38, "rgba(10,8,14,0.7)"], [0.55, "rgba(10,8,14,0.05)"], [1, "rgba(10,8,14,0)"]]);
  text(ctx, "⚖ GALLERIAN JUZGA", 60, 92, 26, "#ffd86b", { weight: "600" });
  text(ctx, "SOBORNO", 56, 170, 84, "#ffffff", { glow: "rgba(255,216,107,0.5)" });
  text(ctx, "A CIEGAS", 56, 250, 84, "#ffd86b", { glow: "rgba(255,216,107,0.6)" });
  for (const [k, p] of [papuA, papuB].entries()) {
    const y = 290 + k * 96;
    circleImg(ctx, p.im, 110, y + 40, 40, "#ffd86b", 4);
    text(ctx, p.name, 170, y + 52, 38, "#fff");
    text(ctx, "?  Shaulitas", 330, y + 52, 32, "#ffd86b", { weight: "600" });
  }
  chip(ctx, "1 = 10 Shaulitas · el más alto gana", 60, 548 - 40, "rgba(255,216,107,0.92)", "#1a1020", 20);
  chip(ctx, "Empate: Gallerian se queda todo", 470, 548 - 40, "rgba(180,30,50,0.92)", "#fff", 20);
});

await save("soborno-b", async (ctx) => {
  cover(ctx, await img(path.join(pv, "pv_codicia.png")), 0, 0, W, H);
  ctx.fillStyle = "rgba(15,5,10,0.55)";
  ctx.fillRect(0, 0, W, H);
  vignette(ctx, 0.75);
  text(ctx, "SOBORNO A CIEGAS", W / 2, 100, 76, "#ffd86b", { align: "center", stroke: "rgba(40,10,0,0.9)", glow: "rgba(255,150,0,0.6)" });
  text(ctx, "Pásale a Gallerian un número secreto del 1 al 10", W / 2, 148, 28, "#fff", { align: "center", weight: "600" });
  for (const [k, p] of [papuA, papuB].entries()) {
    const cx = k ? 900 : 300;
    circleImg(ctx, p.im, cx, 300, 92, k ? "#ff5a6e" : "#5ad1ff", 8);
    text(ctx, p.name, cx, 445, 44, "#fff", { align: "center", stroke: "rgba(0,0,0,0.7)" });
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
});

// ───────────────────────── tribunal de gallerian (evento) ─────────────────────────

await save("tribunal-a", async (ctx) => {
  const fr = await img(path.join(pv, "pv_sonrisa.png"));
  ctx.save();
  ctx.filter = "blur(18px) brightness(0.45)";
  cover(ctx, fr, -40, -40, W + 80, H + 80);
  ctx.restore();
  // El cuadro completo, más chico, a la derecha (sin zoom: se ve la cara entera).
  const fw = 760, fh = Math.round((fr.height / fr.width) * fw), fx = W - fw, fy = (H - fh) / 2;
  const capa = createCanvas(fw, fh);
  const lc = capa.getContext("2d");
  lc.drawImage(fr, 0, 0, fw, fh);
  const borde = lc.createLinearGradient(0, 0, 220, 0);
  borde.addColorStop(0, "rgba(0,0,0,1)");
  borde.addColorStop(1, "rgba(0,0,0,0)");
  lc.globalCompositeOperation = "destination-out";
  lc.fillStyle = borde;
  lc.fillRect(0, 0, 220, fh);
  for (const [y0, y1] of [[0, 70], [fh, fh - 70]] as const) {
    const v = lc.createLinearGradient(0, y0, 0, y1);
    v.addColorStop(0, "rgba(0,0,0,1)");
    v.addColorStop(1, "rgba(0,0,0,0)");
    lc.fillStyle = v;
    lc.fillRect(0, Math.min(y0, y1), fw, 70);
  }
  ctx.drawImage(capa, fx, fy);
  shade(ctx, 0, W, [[0, "rgba(8,10,25,0.9)"], [0.4, "rgba(8,10,25,0.55)"], [0.45, "rgba(8,10,25,0)"]]);
  text(ctx, "SE ABRE EL JUICIO", 60, 90, 26, "#9fd0ff", { weight: "600" });
  text(ctx, "EL TRIBUNAL", 56, 165, 72, "#ffffff", { glow: "rgba(120,180,255,0.5)" });
  text(ctx, "DE GALLERIAN", 56, 240, 72, "#ffd86b", { glow: "rgba(255,216,107,0.55)" });
  const reglas = ["Todos sobornan en secreto", "El más alto… es sospechoso", "Gana el segundo más alto"];
  reglas.forEach((r, k) => text(ctx, `${k + 1}.  ${r}`, 64, 320 + k * 44, 28, "#e6ecff", { weight: "600" }));
  chip(ctx, "⏳ 3 minutos", 60, 500, "rgba(255,216,107,0.95)", "#1a1020", 24);
  chip(ctx, `Bote: ${fmt(1240)} Shaulitas`, 250, 500, "rgba(60,90,200,0.95)", "#fff", 24);
});

await save("tribunal-b", async (ctx) => {
  cover(ctx, await img(path.join(pv, "pv_mazo.png")), 0, 0, W, H, 0.5, 0.5);
  ctx.fillStyle = "rgba(20,8,4,0.45)";
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(820, 300, 50, 820, 300, 500);
  g.addColorStop(0, "rgba(255,170,60,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  figure(ctx, await engine("kaitogallerian", "presumido"), 900, H + 40, 640);
  shade(ctx, 0, W, [[0, "rgba(15,6,4,0.92)"], [0.5, "rgba(15,6,4,0.55)"], [0.65, "rgba(15,6,4,0)"]]);
  text(ctx, "TRIBUNAL", 60, 150, 96, "#ffd86b", { stroke: "rgba(60,20,0,0.9)", glow: "rgba(255,150,0,0.5)" });
  text(ctx, "DE GALLERIAN", 62, 220, 52, "#fff", { weight: "600" });
  text(ctx, "«Todo tiene un precio… ¿cuál es el tuyo?»", 62, 290, 28, "#f3d9a8", { weight: "500" });
  text(ctx, "Soborna en secreto. Si das demasiado, el juez sospecha.", 62, 360, 26, "#fff", { weight: "500" });
  chip(ctx, "Gana el 2.º soborno más alto", 60, 420, "rgba(179,18,46,0.95)", "#fff", 24);
  chip(ctx, "⏳ 3 min · /tribunal", 60, 485, "rgba(255,216,107,0.95)", "#1a1020", 24);
});

await save("tribunal-c", async (ctx) => {
  cover(ctx, await img(path.join(pv, "pv_nunca.png")), 0, 0, W, H, 0.5, 0.35);
  shade(ctx, 0, W, [[0, "rgba(12,10,18,0.9)"], [0.42, "rgba(12,10,18,0.6)"], [0.58, "rgba(12,10,18,0)"]]);
  text(ctx, "EL TRIBUNAL", 56, 130, 86, "#ffffff", { stroke: "rgba(0,0,0,0.6)" });
  text(ctx, "DE GALLERIAN", 56, 210, 70, "#7ec8ff", { glow: "rgba(80,160,255,0.6)" });
  text(ctx, "«Más dinero… dame más dinero.»", 60, 270, 28, "#e8e2d0", { weight: "500" });
  text(ctx, "Soborna en secreto: si das demasiado,", 60, 340, 28, "#fff", { weight: "600" });
  text(ctx, "el juez sospecha y gana el segundo.", 60, 378, 28, "#fff", { weight: "600" });
  chip(ctx, "⏳ 3 minutos", 60, 440, "rgba(126,200,255,0.95)", "#0c0a12", 24);
  chip(ctx, `Bote: ${fmt(1240)} Shaulitas`, 250, 440, "rgba(255,216,107,0.95)", "#0c0a12", 24);
});

// ───────────────────────── cachipún ─────────────────────────

await save("cachipun-a", async (ctx) => {
  // Cuadro del PV elegido por GyroP: la figura encapuchada en el trono. El cuerpo se carga a la izquierda en el
  // original, así que va con un poco de zoom y corrido a la izquierda para que quede al centro del banner.
  const fr = await img(path.join(pv, "pv_nemesis_trono.png"));
  const s = (W / fr.width) * 1.12, dw = fr.width * s, dh = fr.height * s;
  ctx.drawImage(fr, (W - dw) / 2 - 37, -dh * 0.1, dw, dh); // centro de la figura (marcado por GyroP) en x = 600
  vignette(ctx, 0.55);
  const abajo = ctx.createLinearGradient(0, H * 0.55, 0, H);
  abajo.addColorStop(0, "rgba(10,4,6,0)");
  abajo.addColorStop(1, "rgba(10,4,6,0.9)");
  ctx.fillStyle = abajo;
  ctx.fillRect(0, 0, W, H);
  text(ctx, "DUELO", W / 2, 98, 96, "#ffffff", { align: "center", stroke: "#5a0a1a", glow: "rgba(255,90,40,0.75)" });
  text(ctx, "DE NÉMESIS", W / 2, 142, 30, "#ffc7a8", { align: "center", weight: "600", stroke: "rgba(0,0,0,0.6)" });
  for (const [k, p] of [papuA, papuB].entries()) {
    const cx = k ? 985 : 215;
    circleImg(ctx, p.im, cx, 300, 118, k ? "#ff5a6e" : "#5ad1ff", 8);
    text(ctx, p.name, cx, 478, 46, "#fff", { align: "center", stroke: "rgba(0,0,0,0.85)" });
    chip(ctx, "50 Shaulitas", cx, 500, k ? "rgba(255,90,110,0.92)" : "rgba(90,209,255,0.92)", "#10060a", 22, "center");
  }
  // Las tres manos sobre una franja oscura, entre los dos Papus.
  roundRect(ctx, 400, 470, 400, 106, 53);
  ctx.fillStyle = "rgba(10,4,6,0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,150,110,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  (["piedra", "papel", "tijera"] as const).forEach((t, k) => mano(ctx, t, 480 + k * 120, 523, 72));
});

await save("cachipun-c", async (ctx) => {
  // Primer plano de la figura encapuchada a la izquierda; a la derecha, una columna centrada: título, los dos Papus en
  // tarjetas con el VS entre ellas y las manos abajo.
  cover(ctx, await img(path.join(pv, "pv_nemesis_cerca.png")), 0, 0, W, H, 0.2, 0.4);
  shade(ctx, 0, W, [[0, "rgba(10,4,6,0)"], [0.4, "rgba(10,4,6,0.1)"], [0.56, "rgba(10,4,6,0.82)"], [1, "rgba(10,4,6,0.94)"]]);
  const cx = 935, cw = 420;
  text(ctx, "DUELO", cx, 100, 88, "#ffffff", { align: "center", glow: "rgba(255,90,40,0.6)" });
  text(ctx, "DE NÉMESIS", cx, 140, 28, "#ffc7a8", { align: "center", weight: "600" });
  for (const [k, p] of [papuA, papuB].entries()) {
    const y = 170 + k * 152, col = k ? "#ff5a6e" : "#5ad1ff";
    roundRect(ctx, cx - cw / 2, y, cw, 118, 59);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
    circleImg(ctx, p.im, cx - cw / 2 + 59, y + 59, 48, col, 5);
    text(ctx, p.name, cx - cw / 2 + 128, y + 56, 42, "#fff");
    text(ctx, "50 Shaulitas", cx - cw / 2 + 130, y + 92, 24, k ? "#ff9aa8" : "#9fe3ff", { weight: "600" });
  }
  ctx.beginPath();
  ctx.arc(cx, 305, 26, 0, Math.PI * 2);
  ctx.fillStyle = "#1a0a0e";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,150,110,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, "VS", cx, 314, 24, "#ffc7a8", { align: "center" });
  (["piedra", "papel", "tijera"] as const).forEach((t, k) => mano(ctx, t, cx - 130 + k * 130, 525, 76));
});

await save("cachipun-b", async (ctx) => {
  ctx.fillStyle = "#0d0f1e";
  ctx.fillRect(0, 0, W, H);
  // Rayos de cómic desde el centro
  ctx.save();
  ctx.translate(W / 2, H / 2);
  for (let k = 0; k < 24; k++) {
    ctx.rotate((Math.PI * 2) / 24);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(900, -70);
    ctx.lineTo(900, 70);
    ctx.closePath();
    ctx.fillStyle = k % 2 ? "rgba(255,214,0,0.10)" : "rgba(255,60,120,0.10)";
    ctx.fill();
  }
  ctx.restore();
  // Diagonal: azul a la izquierda, rojo a la derecha
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(560, 0);
  ctx.lineTo(640, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = "rgba(40,120,255,0.35)";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(560, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(640, H);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,40,90,0.35)";
  ctx.fill();
  for (const [k, p] of [papuA, papuB].entries()) {
    const cx = k ? 900 : 300;
    circleImg(ctx, p.im, cx, 250, 110, "#ffffff", 8);
    text(ctx, p.name, cx, 420, 50, "#fff", { align: "center", stroke: "rgba(0,0,0,0.8)" });
    mano(ctx, (["piedra", "tijera"] as const)[k]!, cx, 510, 80, "#ffe14d");
  }
  text(ctx, "VS", W / 2, 290, 110, "#ffe14d", { align: "center", stroke: "#111", glow: "rgba(255,225,77,0.7)" });
  text(ctx, "¡PIEDRA, PAPEL O TIJERA!", W / 2, 70, 54, "#ffffff", { align: "center", stroke: "#111" });
});

// ───────────────────────── duelo de trivia ─────────────────────────

await save("trivia-a", async (ctx) => {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#120a3a");
  bg.addColorStop(1, "#2b0f5a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Luces de estudio
  for (const [x, c] of [[200, "rgba(80,200,255,0.25)"], [600, "rgba(255,216,107,0.25)"], [1000, "rgba(255,90,170,0.25)"]] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 30, 0);
    ctx.lineTo(x + 30, 0);
    ctx.lineTo(x + 220, H);
    ctx.lineTo(x - 220, H);
    ctx.closePath();
    ctx.fillStyle = c;
    ctx.fill();
  }
  text(ctx, "DUELO DE TRIVIA", W / 2, 92, 78, "#ffffff", { align: "center", glow: "rgba(120,200,255,0.8)" });
  text(ctx, "5 preguntas · 20 segundos · gana el que sabe más", W / 2, 138, 28, "#cfe3ff", { align: "center", weight: "600" });
  for (const [k, p] of [papuA, papuB].entries()) {
    const cx = k ? 860 : 340;
    // Atril con pulsador
    roundRect(ctx, cx - 130, 400, 260, 170, 18);
    ctx.fillStyle = k ? "#c2185b" : "#1565c0";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.fillRect(cx - 130, 400, 260, 10);
    ctx.beginPath();
    ctx.ellipse(cx, 400, 46, 14, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#ff3b3b";
    ctx.fill();
    circleImg(ctx, p.im, cx, 280, 82, k ? "#ff5aa0" : "#5ad1ff", 6);
    text(ctx, p.name, cx, 480, 40, "#fff", { align: "center" });
    text(ctx, "0 aciertos", cx, 530, 24, "rgba(255,255,255,0.85)", { align: "center", weight: "600" });
  }
  text(ctx, "VS", W / 2, 300, 64, "#ffd86b", { align: "center", glow: "rgba(255,216,107,0.7)" });
});

await save("trivia-b", async (ctx) => {
  ctx.fillStyle = "#0f1424";
  ctx.fillRect(0, 0, W, H);
  // Cuadrícula de pizarra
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
  figure(ctx, await engine("luka", "nerd"), 960, H + 20, 600);
  text(ctx, "¿QUIÉN SABE MÁS?", 60, 110, 64, "#7ee0ff", { glow: "rgba(126,224,255,0.5)" });
  text(ctx, "Duelo de trivia", 62, 155, 30, "#ffffff", { weight: "600" });
  for (const [k, p] of [papuA, papuB].entries()) {
    const y = 210 + k * 150;
    roundRect(ctx, 60, y, 620, 120, 20);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    circleImg(ctx, p.im, 130, y + 60, 44, k ? "#ff5aa0" : "#5ad1ff", 4);
    text(ctx, p.name, 200, y + 72, 40, "#fff");
    for (let q = 0; q < 5; q++) {
      ctx.beginPath();
      ctx.arc(470 + q * 42, y + 60, 15, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  chip(ctx, "5 preguntas · 20 s · empate: el más rápido", 60, 530, "rgba(126,224,255,0.95)", "#0f1424", 22);
});

// ───────────────────────── membresías: un diseño por nivel ─────────────────────────

type Tier = { id: string; nombre: string; color: string; c2: string };
const TIERS: Tier[] = [
  { id: "puerro", nombre: "PUERRO", color: "#39C5BB", c2: "#a6f0c6" },
  { id: "atun", nombre: "ATÚN", color: "#E285B2", c2: "#7fc8ff" },
  { id: "baguette", nombre: "BAGUETTE", color: "#E91E63", c2: "#f2c27b" },
  { id: "celular", nombre: "CELULAR", color: "#E8D44D", c2: "#2a2a2a" },
  { id: "triplebaka", nombre: "TRIPLE BAKA", color: "#9B6CFF", c2: "#ff4fd8" },
];

async function membresia(t: Tier): Promise<void> {
  await save(`membresia-${t.id}`, async (ctx) => {
    const reto = { titulo: "DESAFÍO", sub: "Wicho desafía a Piña" };
    if (t.id === "puerro") {
      // Clásico: huerta con hojas que caen, retador a la izquierda grande.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#0e3b36");
      g.addColorStop(1, "#06201d");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 26; k++) {
        ctx.save();
        ctx.translate((k * 137) % W, (k * 211) % H);
        ctx.rotate(k);
        ctx.beginPath();
        ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
        ctx.fillStyle = k % 2 ? "rgba(166,240,198,0.25)" : "rgba(57,197,187,0.3)";
        ctx.fill();
        ctx.restore();
      }
      circleImg(ctx, papuA.im, 260, 300, 150, t.color, 10);
      circleImg(ctx, papuB.im, 900, 330, 100, "rgba(255,255,255,0.6)", 6);
      text(ctx, reto.titulo, 520, 170, 80, "#fff", { glow: t.color });
      text(ctx, reto.sub, 520, 220, 30, t.c2, { weight: "600" });
    } else if (t.id === "atun") {
      // Olas abajo y el retador sobre la cresta.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#2b1640");
      g.addColorStop(1, "#11305a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 430 + w * 45 + Math.sin(x / 70 + w) * 22);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fillStyle = [`rgba(226,133,178,0.55)`, `rgba(127,200,255,0.45)`, `rgba(20,60,120,0.9)`][w]!;
        ctx.fill();
      }
      circleImg(ctx, papuA.im, 300, 320, 120, t.color, 8);
      circleImg(ctx, papuB.im, 900, 320, 120, t.c2, 8);
      text(ctx, reto.titulo, W / 2, 110, 84, "#fff", { align: "center", glow: t.color });
      text(ctx, "VS", W / 2, 345, 70, "#fff", { align: "center", stroke: "#2b1640" });
    } else if (t.id === "baguette") {
      // Panadería: toldo a rayas arriba y diagonal.
      ctx.fillStyle = "#2a0f18";
      ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < 12; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 100, 0);
        ctx.lineTo(k * 100 + 100, 0);
        ctx.lineTo(k * 100 + 100, 80);
        ctx.arc(k * 100 + 50, 80, 50, 0, Math.PI);
        ctx.closePath();
        ctx.fillStyle = k % 2 ? "#fff3e0" : t.color;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(W * 0.62, 130);
      ctx.lineTo(W, 130);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = "rgba(242,194,123,0.18)";
      ctx.fill();
      circleImg(ctx, papuA.im, 250, 360, 130, t.c2, 9);
      circleImg(ctx, papuB.im, 950, 380, 110, "#fff3e0", 7);
      text(ctx, reto.titulo, 450, 260, 76, "#fff", { glow: t.color });
      text(ctx, reto.sub, 452, 305, 30, t.c2, { weight: "600" });
    } else if (t.id === "celular") {
      // Pantalla de celular: el banner es una notificación dentro de un teléfono.
      ctx.fillStyle = "#1b1a12";
      ctx.fillRect(0, 0, W, H);
      roundRect(ctx, 330, 20, 540, 560, 60);
      ctx.fillStyle = "#111";
      ctx.fill();
      roundRect(ctx, 350, 40, 500, 520, 44);
      const g = ctx.createLinearGradient(0, 40, 0, 560);
      g.addColorStop(0, "#fff7c2");
      g.addColorStop(1, t.color);
      ctx.fillStyle = g;
      ctx.fill();
      roundRect(ctx, 540, 52, 120, 26, 13);
      ctx.fillStyle = "#111";
      ctx.fill();
      roundRect(ctx, 380, 110, 440, 120, 24);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fill();
      text(ctx, "📳 Nuevo desafío", 405, 155, 26, "#333", { weight: "700" });
      text(ctx, "Wicho te reta. ¿Aceptas?", 405, 200, 28, "#111", { weight: "600" });
      circleImg(ctx, papuA.im, 475, 360, 68, "#111", 5);
      circleImg(ctx, papuB.im, 725, 360, 68, "#111", 5);
      text(ctx, "VS", 600, 375, 42, "#111", { align: "center" });
      roundRect(ctx, 400, 470, 400, 60, 30);
      ctx.fillStyle = "#111";
      ctx.fill();
      text(ctx, "ACEPTAR", 600, 510, 30, t.color, { align: "center" });
      text(ctx, reto.titulo, 165, 300, 54, t.color, { align: "center" });
      text(ctx, reto.titulo, 1035, 300, 54, t.color, { align: "center" });
    } else {
      // Triple Baka: viñeta de cómic con estallido detrás del retador y semitono.
      ctx.fillStyle = "#16072b";
      ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += 16)
        for (let x = (y / 16) % 2 ? 8 : 0; x < W; x += 16) {
          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(155,108,255,0.25)";
          ctx.fill();
        }
      ctx.beginPath();
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2, r = k % 2 ? 150 : 260;
        const x = 300 + Math.cos(a) * r, y = 300 + Math.sin(a) * r;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = t.c2;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#111";
      ctx.stroke();
      circleImg(ctx, papuA.im, 300, 300, 120, "#111", 8);
      ctx.save();
      ctx.translate(700, 120);
      ctx.rotate(-0.06);
      roundRect(ctx, 0, 0, 440, 360, 10);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#111";
      ctx.stroke();
      ctx.restore();
      circleImg(ctx, papuB.im, 920, 290, 100, t.color, 7);
      text(ctx, "¡BAKA!", 760, 190, 56, t.c2, { stroke: "#111" });
      text(ctx, reto.titulo, 60, 560, 70, "#fff", { stroke: "#111", glow: t.c2 });
    }
    // Placa del nivel (abajo a la derecha, igual en todos).
    const w = chip(ctx, `★ ${t.nombre}`, 0, -100, t.color, t.id === "celular" ? "#111" : "#fff", 24);
    chip(ctx, `★ ${t.nombre}`, W - w - 30, H - 70, t.color, t.id === "celular" ? "#111" : "#fff", 24);
  });
}
for (const t of TIERS) await membresia(t);

// ───────────────────────── insignia «Fan supremo» ─────────────────────────

function heartPath(ctx: SKRSContext2D, cx: number, cy: number, w: number): void {
  const h = w * 0.9, top = cy - h / 2, x0 = cx - w / 2;
  ctx.beginPath();
  ctx.moveTo(cx, top + h * 0.27);
  ctx.bezierCurveTo(cx, top + h * 0.02, x0, top - h * 0.02, x0, top + h * 0.3);
  ctx.bezierCurveTo(x0, top + h * 0.58, cx - w * 0.2, top + h * 0.78, cx, top + h);
  ctx.bezierCurveTo(cx + w * 0.2, top + h * 0.78, cx + w / 2, top + h * 0.58, cx + w / 2, top + h * 0.3);
  ctx.bezierCurveTo(cx + w / 2, top - h * 0.02, cx, top + h * 0.02, cx, top + h * 0.27);
  ctx.closePath();
}

function star(ctx: SKRSContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.3 : r;
    k ? ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** Variante A: corazón de gema facetada con corona de oro y destellos. */
function supremoA(ctx: SKRSContext2D, ox: number, oy: number, N: number, color: string): void {
  const cx = ox + N / 2, cy = oy + N / 2 + N * 0.08, w = N * 0.78;
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, N * 0.46);
  halo.addColorStop(0, `${color}88`);
  halo.addColorStop(1, `${color}00`);
  ctx.fillStyle = halo;
  ctx.fillRect(ox, oy, N, N);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = N * 0.06;
  heartPath(ctx, cx, cy, w);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  ctx.save();
  heartPath(ctx, cx, cy, w);
  ctx.clip();
  // Facetas
  const top = cy - w * 0.45;
  const facets: [number, number, number, number, number, number, string][] = [
    [cx, top + w * 0.25, cx - w / 2, top + w * 0.28, cx - w * 0.15, cy + w * 0.1, "rgba(255,255,255,0.35)"],
    [cx, top + w * 0.25, cx + w / 2, top + w * 0.28, cx + w * 0.15, cy + w * 0.1, "rgba(255,255,255,0.12)"],
    [cx - w * 0.15, cy + w * 0.1, cx + w * 0.15, cy + w * 0.1, cx, cy + w * 0.5, "rgba(0,0,0,0.25)"],
    [cx - w / 2, top + w * 0.28, cx - w * 0.15, cy + w * 0.1, cx, cy + w * 0.5, "rgba(0,0,0,0.12)"],
  ];
  for (const [a, b, c, d, e, f, col] of facets) {
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(c, d);
    ctx.lineTo(e, f);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.restore();
  heartPath(ctx, cx, cy, w);
  ctx.lineWidth = N * 0.035;
  const gold = ctx.createLinearGradient(ox, oy, ox + N, oy + N);
  gold.addColorStop(0, "#fff2b0");
  gold.addColorStop(0.5, "#ffc93c");
  gold.addColorStop(1, "#b87a00");
  ctx.strokeStyle = gold;
  ctx.stroke();
  // Corona
  const crY = oy + N * 0.2, crW = N * 0.42;
  ctx.beginPath();
  ctx.moveTo(cx - crW / 2, crY + N * 0.1);
  ctx.lineTo(cx - crW / 2, crY - N * 0.02);
  ctx.lineTo(cx - crW / 4, crY + N * 0.05);
  ctx.lineTo(cx, crY - N * 0.08);
  ctx.lineTo(cx + crW / 4, crY + N * 0.05);
  ctx.lineTo(cx + crW / 2, crY - N * 0.02);
  ctx.lineTo(cx + crW / 2, crY + N * 0.1);
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.lineWidth = N * 0.012;
  ctx.strokeStyle = "#7a4d00";
  ctx.stroke();
  star(ctx, ox + N * 0.82, oy + N * 0.3, N * 0.07, "#ffffff");
  star(ctx, ox + N * 0.16, oy + N * 0.62, N * 0.05, "#fff6c8");
  text(ctx, "SUPREMO", cx, cy + N * 0.09, N * 0.105, "#fff", { align: "center", stroke: "rgba(30,10,40,0.85)", weight: "900" });
}

/** Variante B: corazón con alas doradas, aureola y cinta. */
function supremoB(ctx: SKRSContext2D, ox: number, oy: number, N: number, color: string): void {
  const cx = ox + N / 2, cy = oy + N / 2, w = N * 0.56;
  const gold = ctx.createLinearGradient(ox, oy, ox, oy + N);
  gold.addColorStop(0, "#fff2b0");
  gold.addColorStop(0.5, "#ffc93c");
  gold.addColorStop(1, "#c98a00");
  for (const sg of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.translate(cx + sg * w * 0.38, cy - N * 0.02);
      ctx.rotate(sg * (-0.5 + k * 0.32));
      ctx.beginPath();
      ctx.ellipse(sg * N * 0.17, 0, N * 0.19 - k * N * 0.025, N * 0.05, 0, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.lineWidth = N * 0.01;
      ctx.strokeStyle = "#8a5a00";
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.beginPath();
  ctx.ellipse(cx, oy + N * 0.14, N * 0.2, N * 0.05, 0, 0, Math.PI * 2);
  ctx.lineWidth = N * 0.03;
  ctx.strokeStyle = "#ffe27a";
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = N * 0.12;
  heartPath(ctx, cx, cy, w);
  const g = ctx.createRadialGradient(cx - w * 0.2, cy - w * 0.2, w * 0.05, cx, cy, w * 0.7);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.35, color);
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  heartPath(ctx, cx, cy, w);
  ctx.lineWidth = N * 0.03;
  ctx.strokeStyle = "#fff";
  ctx.stroke();
  // Cinta
  const ry = oy + N * 0.74;
  ctx.beginPath();
  ctx.moveTo(cx - N * 0.4, ry);
  ctx.lineTo(cx + N * 0.4, ry);
  ctx.lineTo(cx + N * 0.36, ry + N * 0.07);
  ctx.lineTo(cx + N * 0.4, ry + N * 0.14);
  ctx.lineTo(cx - N * 0.4, ry + N * 0.14);
  ctx.lineTo(cx - N * 0.36, ry + N * 0.07);
  ctx.closePath();
  ctx.fillStyle = gold;
  ctx.fill();
  text(ctx, "SUPER FAN", cx, ry + N * 0.11, N * 0.095, "#4a2a00", { align: "center", weight: "900" });
  star(ctx, ox + N * 0.86, oy + N * 0.2, N * 0.06, "#ffffff");
}

const COLORES: [string, string][] = [["Miku", "#39C5BB"], ["Teto", "#D9334B"], ["Luka", "#F7A1C4"], ["Neru", "#E8D44D"], ["Kaito", "#3478F6"], ["Rin", "#FFCF33"], ["Gumi", "#3DBE5C"], ["Ruko", "#9B5DE5"]];
for (const [nombre, fn] of [["supremo-a", supremoA], ["supremo-b", supremoB]] as const) {
  await save(
    `insignia-${nombre}`,
    (ctx) => {
      ctx.fillStyle = "#1a1226";
      ctx.fillRect(0, 0, 1200, 640);
      COLORES.forEach(([n, c], k) => {
        const x = 40 + (k % 4) * 290, y = 30 + Math.floor(k / 4) * 300;
        fn(ctx, x, y, 240, c);
        text(ctx, n, x + 120, y + 275, 26, "#fff", { align: "center", weight: "600" });
      });
      // Tamaño real junto al nombre (como en la tarjeta)
    },
    1200,
    640,
  );
}
console.log(`Muestras en ${out}`);
