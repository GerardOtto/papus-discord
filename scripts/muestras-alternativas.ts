// Alternativas de los banners que ya existen (peleas, 2vs2, bodas, Ruleta de Némesis, ruleta diaria y monedas
// ganadas), para elegir con GyroP comparándolas con data/muestras/actuales. Sin renders de Diva-a-Render.
//   node --import tsx scripts/muestras-alternativas.ts <carpeta>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT, roundRect } from "../src/levels/card";
import { loadRouletteSettings } from "../src/ruleta/rules";

const out = process.argv[2] ?? "data/muestras/alternativas";
mkdirSync(out, { recursive: true });
const ROOT = path.resolve(import.meta.dirname, "..");
const TITLE = `"Bahnschrift", "Noto Sans Display", ${FONT}`;
const img = (rel: string) => loadImage(path.join(ROOT, rel));

function text(ctx: SKRSContext2D, s: string, x: number, y: number, size: number, color: string, o: { align?: "left" | "center" | "right"; weight?: string; glow?: string; stroke?: string; italic?: boolean } = {}): void {
  ctx.save();
  ctx.font = `${o.italic ? "italic " : ""}${o.weight ?? "bold"} ${size}px ${TITLE}`;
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

function chip(ctx: SKRSContext2D, s: string, x: number, y: number, bg: string, fg = "#fff", size = 22): void {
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

function circle(ctx: SKRSContext2D, im: Image, cx: number, cy: number, r: number, ring: string, rw = 6, gris = false): void {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, r + rw, 0, Math.PI * 2);
  ctx.fillStyle = ring;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (gris) ctx.filter = "grayscale(1) brightness(0.6)";
  ctx.drawImage(im, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function bar(ctx: SKRSContext2D, label: string, v: number, max: number, x: number, y: number, w: number, color: string, alignRight = false, valor = ""): void {
  ctx.font = `bold 18px ${TITLE}`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(label, x, y);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(valor || String(v), x + w, y);
  const by = y + 14;
  roundRect(ctx, x, by, w, 10, 5);
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fill();
  const f = Math.max(0.04, Math.min(1, v / max)) * w;
  roundRect(ctx, alignRight ? x + w - f : x, by, f, 10, 5);
  ctx.fillStyle = color;
  ctx.fill();
}

async function save(name: string, w: number, h: number, draw: (ctx: SKRSContext2D, W: number, H: number) => Promise<void>): Promise<void> {
  const c = createCanvas(w, h);
  await draw(c.getContext("2d"), w, h);
  writeFileSync(path.join(out, `${name}.png`), c.toBuffer("image/png"));
  console.log(`  ${name}.png`);
}

const av = (id: string) => img(`assets/bots/${id}_avatar.png`);

// ───────────────────────── 1. pelea: cartel de box ─────────────────────────

await save("alt-pelea", 1000, 560, async (ctx, W, H) => {
  const lados: [string, string, string, number][] = [["neru", "NERU", "#e8d44d", 1.85], ["teto", "TETO", "#d9334b", 2.05]];
  for (const [k, [, , col]] of lados.entries()) {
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
    g.addColorStop(0, col);
    g.addColorStop(1, "#140d1c");
    ctx.fillStyle = g;
    ctx.fill();
  }
  // Semitono de cartel
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  for (let y = 0; y < H; y += 12) for (let x = (y / 12) % 2 ? 6 : 0; x < W; x += 12) ctx.fillRect(x, y, 3, 3);
  text(ctx, "PELEA ESTELAR", W / 2, 54, 30, "#ffffff", { align: "center", weight: "800", stroke: "rgba(0,0,0,0.7)" });
  for (const [k, [id, nombre, col, cuota]] of lados.entries()) {
    const cx = k ? 800 : 200;
    ctx.save();
    ctx.translate(cx, 215);
    ctx.rotate(k ? 0.05 : -0.05);
    roundRect(ctx, -130, -130, 260, 260, 26);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.save();
    roundRect(ctx, -120, -120, 240, 240, 20);
    ctx.clip();
    ctx.drawImage(await av(id), -120, -120, 240, 240);
    ctx.restore();
    ctx.restore();
    text(ctx, nombre, cx, 405, 52, "#ffffff", { align: "center", weight: "900", stroke: "#111" });
    const bx = k ? 650 : 50;
    const st = k ? { vida: 34, ataque: 3, defensa: 3, agilidad: 10 } : { vida: 20, ataque: 6, defensa: 1, agilidad: 20 };
    bar(ctx, "VIDA", st.vida, 34, bx, 436, 140, "#ff5a6e");
    bar(ctx, "ATAQUE", st.ataque, 6, bx + 160, 436, 140, "#ffb84d");
    bar(ctx, "DEFENSA", st.defensa, 4, bx, 474, 140, "#4db8ff");
    bar(ctx, "AGILIDAD", st.agilidad, 80, bx + 160, 474, 140, "#5ad18a", false, `${st.agilidad}%`);
    chip(ctx, `Paga ×${String(cuota).replace(".", ",")}`, cx, 512, col, "#111", 22);
  }
  text(ctx, "VS", W / 2, 300, 120, "#ffffff", { align: "center", weight: "900", stroke: "#111", glow: "rgba(255,255,255,0.6)" });
});

// ───────────────────────── 2. 2vs2: equipos lado a lado ─────────────────────────

await save("alt-2vs2", 1000, 560, async (ctx, W, H) => {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0d2b3a");
  g.addColorStop(0.5, "#1b1030");
  g.addColorStop(1, "#3a0d22");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, "2 CONTRA 2", W / 2, 70, 56, "#ffffff", { align: "center", weight: "900", glow: "rgba(255,255,255,0.4)" });
  const equipos: [string, string][][] = [[["teto", "#d9334b"], ["miku", "#39c5bb"]], [["neru", "#e8d44d"], ["luka", "#f7a1c4"]]];
  for (const [k, eq] of equipos.entries()) {
    const x0 = k ? 560 : 60, col = k ? "#ff5a6e" : "#5ad1ff";
    roundRect(ctx, x0, 110, 380, 400, 28);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, k ? "EQUIPO ROJO" : "EQUIPO AZUL", x0 + 190, 155, 26, col, { align: "center", weight: "800" });
    for (const [j, [id, c]] of eq.entries()) {
      circle(ctx, await av(id), x0 + 100 + j * 180, 250, 74, c, 6);
      text(ctx, id[0]!.toUpperCase() + id.slice(1), x0 + 100 + j * 180, 360, 30, "#fff", { align: "center" });
    }
    const st = k ? { vida: 20, ataque: 6, defensa: 1, agilidad: 20 } : { vida: 34, ataque: 3, defensa: 3, agilidad: 10 };
    bar(ctx, "VIDA", st.vida, 34, x0 + 30, 392, 150, "#ff5a6e");
    bar(ctx, "ATAQUE", st.ataque, 6, x0 + 200, 392, 150, "#ffb84d");
    bar(ctx, "DEFENSA", st.defensa, 4, x0 + 30, 428, 150, "#4db8ff");
    bar(ctx, "AGILIDAD", st.agilidad, 80, x0 + 200, 428, 150, "#5ad18a", false, `${st.agilidad}%`);
    chip(ctx, `Paga ×${k ? "2,00" : "1,90"}`, x0 + 190, 462, col, "#111", 22);
  }
  text(ctx, "VS", W / 2, 330, 72, "#ffd86b", { align: "center", weight: "900", stroke: "#111" });
});

// ───────────────────────── 3. boda: capilla con vitral ─────────────────────────

await save("alt-boda", 1600, 800, async (ctx, W, H) => {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#2b1430");
  g.addColorStop(1, "#5a2140");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Rosetón de catedral detrás de los novios
  const cx = W / 2, ry = 330, rr = 250;
  const halo = ctx.createRadialGradient(cx, ry, 30, cx, ry, rr * 1.6);
  halo.addColorStop(0, "rgba(255,240,220,0.45)");
  halo.addColorStop(1, "rgba(255,240,220,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);
  const cols = ["#ff8fc7", "#ffd86b", "#9fd0ff", "#c9a6ff", "#a6f0c6", "#ffb38a"];
  for (const [anillo, r0, r1, n] of [[0, 150, rr, 16], [1, 70, 150, 8]] as const)
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, ry, r1, a0, a1);
      ctx.arc(cx, ry, r0, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = cols[(k + anillo * 3) % cols.length]! + "b0";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#2b1430";
      ctx.stroke();
    }
  ctx.beginPath();
  ctx.arc(cx, ry, 70, 0, Math.PI * 2);
  ctx.fillStyle = "#fff2d6";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#2b1430";
  ctx.stroke();
  // Pétalos
  for (let k = 0; k < 70; k++) {
    ctx.beginPath();
    ctx.ellipse((k * 233) % W, (k * 137) % H, 9, 5, k, 0, Math.PI * 2);
    ctx.fillStyle = k % 3 ? "rgba(255,190,215,0.8)" : "rgba(255,255,255,0.8)";
    ctx.fill();
  }
  const teto = await img("assets/bots/teto_figura.png");
  const th = 640, tw = (teto.width * th) / teto.height;
  ctx.drawImage(teto, 420 - tw / 2, H - th, tw, th);
  circle(ctx, await av("kaito"), 1180, 420, 150, "#ffd86b", 10);
  // Anillos entrelazados
  for (const [dx, c] of [[-26, "#ffd86b"], [26, "#e3e8f0"]] as const) {
    ctx.beginPath();
    ctx.arc(cx + dx, ry, 36, 0, Math.PI * 2);
    ctx.lineWidth = 12;
    ctx.strokeStyle = c;
    ctx.stroke();
  }
  text(ctx, "¡Felicidades a los novios!", W / 2, 110, 70, "#ffffff", { align: "center", weight: "900", stroke: "#5a2140", glow: "rgba(255,190,215,0.8)" });
  text(ctx, "Kasane Teto  &  Wicho", W / 2, 720, 44, "#ffe3ef", { align: "center", weight: "700" });
  chip(ctx, "Nv 19 · +600 XP de la boda · cuota reiniciada", W / 2, 740, "rgba(255,255,255,0.9)", "#5a2140", 22);
});

// ───────────────────────── 4. ruleta de némesis: trono y tambor ─────────────────────────

await save("alt-nemesis", 1000, 560, async (ctx, W, H) => {
  const fr = await img("assets/nemesis/pv/nemesis_trono.png");
  const s = (W / fr.width) * 1.12, dw = fr.width * s, dh = fr.height * s;
  ctx.drawImage(fr, (W - dw) / 2 - 31, -dh * 0.08, dw, dh);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7);
  v.addColorStop(0, "rgba(0,0,0,0.1)");
  v.addColorStop(1, "rgba(0,0,0,0.7)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  text(ctx, "RULETA DE NÉMESIS", W / 2, 70, 56, "#ffffff", { align: "center", weight: "900", stroke: "#5a0a1a", glow: "rgba(255,90,40,0.7)" });
  // Tambor de 6 recámaras
  const tx = W / 2, ty = 440;
  ctx.beginPath();
  ctx.arc(tx, ty, 78, 0, Math.PI * 2);
  ctx.fillStyle = "#3a3a44";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#8a8a99";
  ctx.stroke();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(tx + Math.cos(a) * 46, ty + Math.sin(a) * 46, 18, 0, Math.PI * 2);
    ctx.fillStyle = k === 0 ? "#c9a227" : "#101016";
    ctx.fill();
  }
  for (const [k, id] of ["kaito", "rin"].entries()) {
    const cx = k ? 830 : 170;
    circle(ctx, await av(id), cx, 250, 105, k ? "#ff5a6e" : "#5ad1ff", 8);
    text(ctx, k ? "Piña" : "Wicho", cx, 410, 42, "#fff", { align: "center", stroke: "rgba(0,0,0,0.85)" });
    chip(ctx, "500 Shaulitas", cx, 430, k ? "rgba(255,90,110,0.92)" : "rgba(90,209,255,0.92)", "#10060a", 20);
  }
  text(ctx, "Una bala · seis recámaras · el que sobreviva se lleva 900", W / 2, 548, 22, "#ffc7a8", { align: "center", weight: "600" });
});

// ───────────────────────── 5. ruleta diaria: feria ─────────────────────────

await save("alt-ruleta", 1000, 560, async (ctx, W, H) => {
  // Carpa a rayas
  for (let k = 0; k < 14; k++) {
    ctx.beginPath();
    ctx.moveTo(W / 2, -40);
    ctx.lineTo(k * 80 - 40, H);
    ctx.lineTo(k * 80 + 40, H);
    ctx.closePath();
    ctx.fillStyle = k % 2 ? "#7a1030" : "#a8173f";
    ctx.fill();
  }
  ctx.fillStyle = "rgba(20,5,15,0.35)";
  ctx.fillRect(0, 0, W, H);
  const R = loadRouletteSettings();
  const cx = 330, cy = 300, r = 220, n = R.premios.length;
  // Foquitos alrededor
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (r + 22), cy + Math.sin(a) * (r + 22), 8, 0, Math.PI * 2);
    ctx.fillStyle = k % 2 ? "#fff2b0" : "#ffb84d";
    ctx.shadowColor = "#ffd86b";
    ctx.shadowBlur = 12;
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  for (const [k, p] of R.premios.entries()) {
    const a0 = (k / n) * Math.PI * 2 - Math.PI / 2, a1 = ((k + 1) / n) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((a0 + a1) / 2);
    text(ctx, p.etiqueta.slice(0, 12), r - 18, 8, 20, "#fff", { align: "right", weight: "800", stroke: "rgba(0,0,0,0.5)" });
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd86b";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - r - 30);
  ctx.lineTo(cx + 22, cy - r - 30);
  ctx.lineTo(cx, cy - r + 10);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  const teto = await img("assets/bots/teto_figura.png");
  const th = 420, tw = (teto.width * th) / teto.height;
  ctx.drawImage(teto, 860 - tw / 2, H - th, tw, th);
  text(ctx, "¡GIRA, PAPU!", 720, 80, 58, "#fff2b0", { align: "center", weight: "900", stroke: "#5a0a1a", glow: "rgba(255,216,107,0.7)" });
  roundRect(ctx, 590, 130, 260, 150, 22);
  ctx.fillStyle = "rgba(20,5,15,0.82)";
  ctx.fill();
  ctx.strokeStyle = "#ffd86b";
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, "PREMIO", 720, 172, 24, "#ffd86b", { align: "center", weight: "800" });
  text(ctx, "+2 mensajes", 720, 222, 40, "#fff", { align: "center", weight: "900" });
  text(ctx, "Wicho · solo hoy", 720, 260, 20, "#ffc7d8", { align: "center", weight: "600" });
});

// ───────────────────────── 6. monedas ganadas: pila de monedas ─────────────────────────

await save("alt-monedas", 800, 450, async (ctx, W, H) => {
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H * 0.45, W * 0.7);
  g.addColorStop(0, "#5a3a00");
  g.addColorStop(1, "#120a1e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Rayos dorados
  ctx.save();
  ctx.translate(W / 2, 190);
  for (let k = 0; k < 18; k++) {
    ctx.rotate((Math.PI * 2) / 18);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(600, -40);
    ctx.lineTo(600, 40);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,216,107,0.07)";
    ctx.fill();
  }
  ctx.restore();
  // Pila de monedas
  const moneda = (x: number, y: number) => {
    ctx.beginPath();
    ctx.ellipse(x, y, 34, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#c98a00";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 34, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd86b";
    ctx.fill();
    ctx.strokeStyle = "#a86f00";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  for (const [px, n] of [[470, 6], [540, 9], [610, 7], [680, 4]] as const) for (let k = 0; k < n; k++) moneda(px, 425 - k * 12);
  circle(ctx, await av("kaito"), 230, 250, 120, "#ffd86b", 8);
  circle(ctx, await av("rin"), 735, 110, 34, "#555", 4, true);
  text(ctx, "¡WICHO GANA!", 400, 62, 52, "#ffffff", { align: "center", weight: "900", glow: "rgba(255,216,107,0.8)" });
  text(ctx, "+900", 575, 230, 96, "#ffd86b", { align: "center", weight: "900", stroke: "#3a2200", glow: "rgba(255,180,0,0.7)" });
  text(ctx, "SHAULITAS", 575, 272, 28, "#fff2b0", { align: "center", weight: "800" });
  text(ctx, "Piña · K.O.", 735, 168, 18, "#aaa", { align: "center", weight: "600" });
});

console.log(`Listo en ${out}`);
