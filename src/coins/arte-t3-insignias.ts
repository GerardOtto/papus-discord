// Insignias dibujadas de la próxima temporada (propuesta, 11 dic. 2026; GyroP: «continúa con las insignias y los
// títulos»). Como las de la temporada 2: 128×128, un disco con un objeto encima, van junto al nombre (hasta 3).
// Senbonzakura y los personajes nuevos (T3) y el verano, con los mismos objetos que sus bordes y aros.
// Segunda tanda (mismo día; GyroP: «más variantes…»): cuchillos y bento de Tei, berenjena y zanahoria con Twemoji
// (CC BY 4.0, assets/coleccion/stock/CREDITOS.md), «Fan supremo» de las chicas nuevas, variantes de paleta y los
// objetos de mano del visor DIVA (assets/coleccion/insignias/t3/props, renders del juego: solo con Shaulitas).
import { readFileSync } from "node:fs";
import path from "node:path";
import { createCanvas, Image, type SKRSContext2D } from "@napi-rs/canvas";
import { gradient } from "../levels/card";
import { concha, farolillo, flor, ORO, petalo } from "./arte-t3";
import { atun, baguette, corona, dango, durazno, nota, pollito, puerro, uchiwa } from "./arte-t3-mas";
import { corazonSupremo } from "./insignia-supremo";

const TAU = Math.PI * 2;
type Dibujo = (ctx: SKRSContext2D) => void;

/** Disco de fondo con su aro: `aro` dorado para las legendarias. */
function disco(ctx: SKRSContext2D, a: string, b: string, aro = "rgba(255,255,255,0.55)") {
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, TAU);
  const g = ctx.createLinearGradient(0, 6, 0, 122);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = aro === "oro" ? 6 : 3;
  ctx.strokeStyle = aro === "oro" ? gradient(ctx, 6, 0, 116, ORO) : aro;
  ctx.beginPath();
  ctx.arc(64, 64, aro === "oro" ? 56 : 56.5, 0, TAU);
  ctx.stroke();
}

/** Dibuja en (x, y) girado y escalado. */
function en(ctx: SKRSContext2D, x: number, y: number, giro: number, escala: number, fn: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  ctx.scale(escala, escala);
  fn();
  ctx.restore();
}

/** Imagen de assets/ cargada una vez (sin esperas: los dibujos son síncronos). */
function asset(rel: string): Image {
  const img = new Image();
  img.src = readFileSync(path.resolve(import.meta.dirname, "../../assets", rel));
  return img;
}
const CUCHILLO = asset("coleccion/stock/cuchillo.png");
const BENTO = asset("coleccion/stock/bento.png");
const BERENJENA = asset("coleccion/stock/berenjena.png");
const ZANAHORIA = asset("coleccion/stock/zanahoria.png");

/** Sombra suave debajo de lo que se dibuje. */
function sombra(ctx: SKRSContext2D, fn: () => void, blur = 6) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = 2;
  fn();
  ctx.restore();
}

/** Recorta al disco para lo que no debe salirse. */
function dentro(ctx: SKRSContext2D, fn: () => void) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(64, 64, 55, 0, TAU);
  ctx.clip();
  fn();
  ctx.restore();
}

function corazon(ctx: SKRSContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.2, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.8, y - s * 1.2, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

function destello(ctx: SKRSContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, rr = k % 2 ? r * 0.28 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

// ───────────────────────── Senbonzakura y personajes nuevos ─────────────────────────

const T3: Record<string, Dibujo> = {
  "insignia-sakura": (ctx) => {
    disco(ctx, "#5A1838", "#B8336A");
    for (const [x, y, g] of [[30, 34, 0.4], [98, 40, 2.1], [34, 96, 1.2], [96, 94, 3]] as const) petalo(ctx, x, y, 7, g, "#FFD1E0");
    flor(ctx, 64, 64, 46, 0.2, "#FF8AB0");
    flor(ctx, 64, 64, 22, 0.83, "#FFD1E0");
  },
  "insignia-torii": (ctx) => {
    disco(ctx, "#FF9A5A", "#6A2A5A");
    ctx.beginPath();
    ctx.arc(64, 70, 26, 0, TAU);
    ctx.fillStyle = "rgba(255,240,200,0.75)";
    ctx.fill();
    ctx.fillStyle = "#D9342B";
    ctx.fillRect(38, 46, 10, 62);
    ctx.fillRect(80, 46, 10, 62);
    ctx.fillRect(28, 54, 72, 8);
    ctx.fillStyle = "#1A1210";
    ctx.beginPath();
    ctx.moveTo(18, 34);
    ctx.quadraticCurveTo(64, 44, 110, 34);
    ctx.lineTo(108, 44);
    ctx.quadraticCurveTo(64, 52, 20, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#D9342B";
    ctx.fillRect(22, 43, 84, 6);
    ctx.fillStyle = "#1A1210";
    ctx.fillRect(58, 48, 12, 14);
  },
  "insignia-dango": (ctx) => {
    disco(ctx, "#3A6A3A", "#9FD67A");
    en(ctx, 64, 64, -Math.PI / 4, 1, () => dango(ctx, 14));
  },
  "insignia-luna": (ctx) => {
    disco(ctx, "#0E1238", "#2A2A6A");
    ctx.beginPath();
    ctx.arc(64, 60, 32, 0, TAU);
    const g = ctx.createRadialGradient(56, 52, 4, 64, 60, 34);
    g.addColorStop(0, "#FFFBE8");
    g.addColorStop(1, "#F5D98A");
    ctx.fillStyle = g;
    ctx.shadowColor = "#FFF1B0";
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.shadowBlur = 0;
    for (const [x, y, g2, s] of [[36, 88, 0.3, 8], [52, 98, 1.8, 6], [84, 90, 2.6, 7], [98, 74, 0.9, 6], [30, 66, 2.2, 5]] as const) petalo(ctx, x, y, s, g2, "#FF8AB0");
  },
  "insignia-gorra": (ctx) => {
    disco(ctx, "#2A1A3A", "#5A1838");
    // Gorra de oficial de Senbonzakura: copa, cinta, visera y la insignia de cerezo.
    ctx.beginPath();
    ctx.ellipse(64, 54, 42, 18, 0, 0, TAU);
    ctx.fillStyle = "#1E1E2E";
    ctx.fill();
    ctx.fillStyle = "#2A2A3E";
    ctx.beginPath();
    ctx.moveTo(26, 56);
    ctx.lineTo(34, 78);
    ctx.lineTo(94, 78);
    ctx.lineTo(102, 56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#B8336A";
    ctx.fillRect(33, 70, 62, 9);
    ctx.fillStyle = "#0E0E18";
    ctx.beginPath();
    ctx.moveTo(32, 78);
    ctx.quadraticCurveTo(64, 104, 96, 78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = gradient(ctx, 30, 0, 70, ORO);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(36, 79);
    ctx.quadraticCurveTo(64, 88, 92, 79);
    ctx.stroke();
    flor(ctx, 64, 60, 22, 0, "#F5C542", "#FFF1B0");
  },
  "insignia-durazno": (ctx) => {
    disco(ctx, "#FFD8C8", "#F07A8A");
    en(ctx, 64, 68, 0, 1, () => durazno(ctx, 36));
  },
  "insignia-zanahoria": (ctx) => {
    // Un manojo de tres zanahorias en abanico (Twemoji 🥕), como las que GUMI siempre trae.
    disco(ctx, "#CFF5C0", "#3DBE5C");
    // Twemoji: la punta abajo a la izquierda; girada -45° queda de pie (hojas arriba).
    for (const [giro, s, dx] of [[-0.42, 0.78, -15], [0.42, 0.78, 15], [0, 0.92, 0]] as const) {
      sombra(ctx, () => en(ctx, 64 + dx, 66, giro - Math.PI / 4, s, () => ctx.drawImage(ZANAHORIA, -42, -42, 84, 84)));
    }
    ctx.fillStyle = "#FFFFFF";
    destello(ctx, 98, 34, 7);
    destello(ctx, 30, 44, 5);
  },
  "insignia-berenjena": (ctx) => {
    // La berenjena de Gakupo (Twemoji 🍆) con brillo y una cinta de samurái lila.
    disco(ctx, "#EADFFF", "#8E5BD8");
    sombra(ctx, () => ctx.drawImage(BERENJENA, 20, 20, 88, 88));
    ctx.fillStyle = "#FFFFFF";
    destello(ctx, 96, 36, 8);
    destello(ctx, 34, 92, 5);
  },
  "insignia-candado": (ctx) => {
    disco(ctx, "#3A1030", "#8A2A5A");
    // Candado de corazón de Tei.
    ctx.strokeStyle = "#C9CED8";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(64, 50, 17, Math.PI, 0);
    ctx.lineTo(81, 60);
    ctx.moveTo(47, 50);
    ctx.lineTo(47, 60);
    ctx.stroke();
    corazon(ctx, 64, 72, 30);
    ctx.fillStyle = gradient(ctx, 30, 0, 70, ["#7A0A2A", "#E0383E", "#FF8AB0"]);
    ctx.fill();
    ctx.fillStyle = "#3A0A1A";
    ctx.beginPath();
    ctx.arc(64, 72, 6, 0, TAU);
    ctx.fill();
    ctx.fillRect(61, 72, 6, 12);
  },
  "insignia-nota": (ctx) => {
    disco(ctx, "#2A1A4A", "#7A4AB0");
    ctx.fillStyle = "#E8D8FF";
    en(ctx, 54, 84, 0, 1, () => nota(ctx, 30));
  },
  "insignia-mitad": (ctx) => {
    // Ruko: mitad y mitad (negro con rojo y gris con azul), un corazón partido al medio.
    ctx.save();
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, TAU);
    ctx.clip();
    ctx.fillStyle = "#1A1A22";
    ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = "#8A93A8";
    ctx.fillRect(64, 0, 64, 128);
    corazon(ctx, 64, 66, 32);
    ctx.clip();
    ctx.fillStyle = "#E0383E";
    ctx.fillRect(0, 0, 64, 128);
    ctx.fillStyle = "#3D6BFF";
    ctx.fillRect(64, 0, 64, 128);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 56.5, 0, TAU);
    ctx.stroke();
  },
  "insignia-chip": (ctx) => {
    disco(ctx, "#0A1A2A", "#16405A");
    ctx.strokeStyle = "#5FE3FF";
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      const p = 44 + k * 13;
      for (const [x1, y1, x2, y2] of [[p, 34, p, 22], [p, 94, p, 106], [34, p, 22, p], [94, p, 106, p]]) {
        ctx.beginPath();
        ctx.moveTo(x1!, y1!);
        ctx.lineTo(x2!, y2!);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#1E2A38";
    ctx.beginPath();
    ctx.roundRect(34, 34, 60, 60, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#5FE3FF";
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Rei", 64, 65);
  },
  "insignia-senbonzakura": (ctx) => {
    disco(ctx, "#3A0A1E", "#8A1E3E", "oro");
    dentro(ctx, () => {
      for (let k = 0; k < 18; k++) {
        const a = (k * TAU) / 18, r = 40 + (k % 3) * 5;
        petalo(ctx, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 5, a, k % 2 ? "#FF8AB0" : "#FFD1E0");
      }
    });
    ctx.shadowColor = "#FFF1B0";
    ctx.shadowBlur = 14;
    flor(ctx, 64, 64, 42, 0.3, "#F5C542", "#FFFFFF");
    ctx.shadowBlur = 0;
    flor(ctx, 64, 64, 19, 0.93, "#FFF1B0", "#E0383E");
  },
};

// ───────────────────────── Verano ─────────────────────────

const VERANO: Record<string, Dibujo> = {
  "insignia-sandia": (ctx) => {
    disco(ctx, "#BFF0FF", "#39A8E0");
    ctx.save();
    ctx.translate(64, 50);
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.closePath();
    ctx.fillStyle = "#2E8A3A";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0.13 * Math.PI, 0.87 * Math.PI);
    ctx.closePath();
    ctx.fillStyle = "#F2FFE0";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.closePath();
    ctx.fillStyle = "#FF4D5E";
    ctx.fill();
    ctx.fillStyle = "#1A1A1A";
    for (const [x, y] of [[-14, 14], [0, 22], [14, 14], [-6, 30], [8, 30]] as const) {
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2, 3.6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },
  "insignia-helado": (ctx) => {
    disco(ctx, "#FFF0F6", "#7FD8E8");
    ctx.beginPath();
    ctx.moveTo(44, 62);
    ctx.lineTo(64, 112);
    ctx.lineTo(84, 62);
    ctx.closePath();
    ctx.fillStyle = "#E0A050";
    ctx.fill();
    ctx.strokeStyle = "#A8703A";
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(46 + k * 9, 62);
      ctx.lineTo(70 + k * 4 - 12, 104 - k * 2);
      ctx.stroke();
    }
    for (const [x, y, r, c] of [[52, 56, 14, "#9FE3C8"], [76, 56, 14, "#FFB0C8"], [64, 38, 16, "#FFF1D6"]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fillStyle = c;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(64, 22, 5, 0, TAU);
    ctx.fillStyle = "#E0283C";
    ctx.fill();
  },
  "insignia-concha": (ctx) => {
    disco(ctx, "#7FE0E8", "#F5D9A0");
    concha(ctx, 64, 66, 40, 0);
  },
  "insignia-sol": (ctx) => {
    disco(ctx, "#5FC8FF", "#2A7AD8");
    ctx.fillStyle = "#FFB020";
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12, r1 = 30, r2 = k % 2 ? 44 : 50;
      ctx.beginPath();
      ctx.moveTo(64 + Math.cos(a - 0.14) * r1, 64 + Math.sin(a - 0.14) * r1);
      ctx.lineTo(64 + Math.cos(a) * r2, 64 + Math.sin(a) * r2);
      ctx.lineTo(64 + Math.cos(a + 0.14) * r1, 64 + Math.sin(a + 0.14) * r1);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(64, 64, 30, 0, TAU);
    const g = ctx.createRadialGradient(56, 56, 3, 64, 64, 30);
    g.addColorStop(0, "#FFF6B0");
    g.addColorStop(1, "#FFC830");
    ctx.fillStyle = g;
    ctx.fill();
    // Lentes de sol.
    ctx.fillStyle = "#1A1A2A";
    for (const x of [53, 75]) {
      ctx.beginPath();
      ctx.ellipse(x, 60, 9, 7, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(60, 58, 8, 3);
    ctx.strokeStyle = "#8A4A10";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(64, 70, 10, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  },
  "insignia-pollito": (ctx) => {
    disco(ctx, "#B8F0FF", "#4FB8E8");
    en(ctx, 58, 76, 0, 1, () => pollito(ctx, 30, 0));
  },
  "insignia-atun-de-luka": (ctx) => {
    disco(ctx, "#2A5A9A", "#0E2A5A");
    dentro(ctx, () => {
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 2;
      for (const y of [36, 92]) {
        ctx.beginPath();
        for (let x = 0; x <= 128; x += 4) ctx.lineTo(x, y + Math.sin(x / 8) * 3);
        ctx.stroke();
      }
    });
    en(ctx, 68, 66, -0.2, 1, () => atun(ctx, 80));
  },
  "insignia-baguette-de-teto": (ctx) => {
    disco(ctx, "#FFE0E8", "#E05A7A");
    en(ctx, 64, 64, -Math.PI / 4, 1, () => baguette(ctx, 100));
  },
  "insignia-puerro-de-miku": (ctx) => {
    disco(ctx, "#C8F5F0", "#39C5BB");
    en(ctx, 66, 62, -Math.PI / 4, 1.8, () => puerro(ctx, 46));
  },
  "insignia-uchiwa": (ctx) => {
    disco(ctx, "#1A2A5A", "#3A5AA0");
    en(ctx, 64, 52, 0.25, 1, () => uchiwa(ctx, 32, "#FFE0EC", "#3FA7FF"));
  },
  "insignia-soda": (ctx) => {
    disco(ctx, "#E0FFF8", "#39C5BB");
    // Botella de ramune con su canica.
    ctx.beginPath();
    ctx.moveTo(52, 112);
    ctx.lineTo(52, 66);
    ctx.quadraticCurveTo(52, 56, 58, 50);
    ctx.lineTo(56, 40);
    ctx.lineTo(58, 26);
    ctx.lineTo(70, 26);
    ctx.lineTo(72, 40);
    ctx.lineTo(70, 50);
    ctx.quadraticCurveTo(76, 56, 76, 66);
    ctx.lineTo(76, 112);
    ctx.closePath();
    ctx.fillStyle = "rgba(120,220,240,0.85)";
    ctx.fill();
    ctx.strokeStyle = "#1E8AA0";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#3FA7FF";
    ctx.fillRect(56, 18, 16, 9);
    ctx.beginPath();
    ctx.arc(64, 45, 6, 0, TAU);
    ctx.fillStyle = "#E8FFFF";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(52, 74, 24, 16);
    ctx.fillStyle = "#3FA7FF";
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SODA", 64, 82);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (const [x, y, r] of [[58, 100, 2.5], [68, 94, 2], [62, 62, 2], [70, 106, 1.8]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  },
  "insignia-flotador": (ctx) => {
    disco(ctx, "#8FE8FF", "#2A9AD8");
    ctx.save();
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(64, 64, 40, (k * TAU) / 8, ((k + 1) * TAU) / 8);
      ctx.arc(64, 64, 18, ((k + 1) * TAU) / 8, (k * TAU) / 8, true);
      ctx.closePath();
      ctx.fillStyle = k % 2 ? "#FFFFFF" : "#FF4D5E";
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(64, 64, 33, 3.6, 4.4);
    ctx.stroke();
  },
  "insignia-farolillo": (ctx) => {
    disco(ctx, "#1A1238", "#3A2A6A");
    farolillo(ctx, 64, 14, 52, 0, "#FF6A3A", 1);
  },
  "insignia-fuegos": (ctx) => {
    disco(ctx, "#0A0A2A", "#1E1A4A");
    for (const [cx, cy, r, c] of [[56, 58, 34, "#FF5AA8"], [90, 84, 20, "#5FE3FF"], [34, 92, 14, "#FFD23F"]] as const) {
      ctx.strokeStyle = c;
      ctx.fillStyle = c;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      for (let k = 0; k < 14; k++) {
        const a = (k * TAU) / 14;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3);
        ctx.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, 0, TAU);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#FFFFFF";
    destello(ctx, 56, 58, 8);
  },
  "insignia-corona-de-playa": (ctx) => {
    disco(ctx, "#FFE8B0", "#FF9A5A", "oro");
    dentro(ctx, () => {
      ctx.fillStyle = "#3FA7FF";
      ctx.beginPath();
      ctx.moveTo(0, 96);
      for (let x = 0; x <= 128; x += 4) ctx.lineTo(x, 92 + Math.sin(x / 10) * 3);
      ctx.lineTo(128, 128);
      ctx.lineTo(0, 128);
      ctx.fill();
    });
    ctx.shadowColor = "#FFF1B0";
    ctx.shadowBlur = 12;
    en(ctx, 64, 62, 0, 1, () => corona(ctx, 36));
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#FFFFFF";
    destello(ctx, 30, 36, 8);
    destello(ctx, 100, 42, 6);
  },
};

// ───────────────────────── Tei: cuchillos y bento ─────────────────────────

/** El cuchillo (Twemoji 🔪) con la hoja hacia arriba a la derecha; `espejo` lo da vuelta (hoja arriba a la izquierda). */
function cuchillo(ctx: SKRSContext2D, x: number, y: number, lado: number, espejo = false, giro = 0) {
  en(ctx, x, y, giro, 1, () => {
    if (espejo) ctx.scale(-1, 1);
    ctx.rotate(-Math.PI / 2);
    ctx.drawImage(CUCHILLO, -lado / 2, -lado / 2, lado, lado);
  });
}

function corazonRosa(ctx: SKRSContext2D, x: number, y: number, s: number, color = "#FF5A8A") {
  corazon(ctx, x, y, s);
  ctx.fillStyle = color;
  ctx.fill();
}

const TEI: Record<string, Dibujo> = {
  "insignia-cuchillo-de-tei": (ctx) => {
    disco(ctx, "#2A0612", "#7A1426");
    for (const [x, y, s] of [[34, 38, 7], [92, 96, 6], [28, 86, 5], [98, 30, 4]] as const) corazonRosa(ctx, x, y, s, "#FF8AB0");
    sombra(ctx, () => cuchillo(ctx, 64, 64, 84));
    // Brillo rosado en la hoja: ahí se refleja Len.
    ctx.strokeStyle = "rgba(255,170,200,0.9)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(62, 58);
    ctx.lineTo(86, 34);
    ctx.stroke();
  },
  "insignia-cuchillo-con-mono": (ctx) => {
    disco(ctx, "#FFE0EC", "#E285B2");
    sombra(ctx, () => cuchillo(ctx, 64, 64, 84));
    // Moño rosa donde el mango se junta con la hoja.
    ctx.fillStyle = "#FF4F8B";
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(58 + sg * 10, 70 + sg * 10, 11, 6, Math.PI / 4 + 0.5 * sg, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(58, 70, 5, 0, TAU);
    ctx.fillStyle = "#C2185B";
    ctx.fill();
    for (const [x, y, s] of [[96, 92, 6], [32, 34, 5]] as const) corazonRosa(ctx, x, y, s);
  },
  "insignia-cuchillos-cruzados": (ctx) => {
    disco(ctx, "#1A0610", "#5A0A22", "oro");
    sombra(ctx, () => {
      cuchillo(ctx, 64, 60, 80);
      cuchillo(ctx, 64, 60, 80, true);
    });
    sombra(ctx, () => corazonRosa(ctx, 64, 82, 22, "#E0284E"));
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LEN", 64, 80);
  },
  "insignia-bento-de-tei": (ctx) => {
    disco(ctx, "#FFF0F5", "#F28AB0");
    sombra(ctx, () => ctx.drawImage(BENTO, 23, 27, 82, 82));
    // La notita del bento: «para Len».
    sombra(ctx, () => corazonRosa(ctx, 94, 36, 16, "#FF4F8B"), 4);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Len", 94, 35);
  },
};

// ───────────────────────── «Fan supremo» de las chicas nuevas ─────────────────────────

/** Las mismas que las del catálogo (src/coins/insignia-supremo.ts, diseño A de GyroP), del color de cada una. */
export const SUPREMO_NUEVAS: Record<string, string> = { defoko: "#A98BEA", momo: "#F07AA6", kanon: "#B18CFF", anon: "#FFB34D", tei: "#C4123A" };
const SUPREMO: Record<string, Dibujo> = Object.fromEntries(
  Object.entries(SUPREMO_NUEVAS).map(([p, color]) => {
    const img = new Image();
    img.src = corazonSupremo(color);
    return [`insignia-supremo-${p}`, (ctx: SKRSContext2D) => ctx.drawImage(img, 0, 0, 128, 128)];
  }),
);

// ───────────────────────── Objetos de mano del visor DIVA ─────────────────────────

/** Escala para que lo opaco de la imagen quede dentro de un círculo de radio `r` (centrada en 128×128). */
function ajuste(img: Image, r: number): number {
  const c = createCanvas(img.width, img.height), x = c.getContext("2d");
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, img.width, img.height).data;
  let max = 1;
  for (let y = 0; y < img.height; y += 2)
    for (let px = 0; px < img.width; px += 2)
      if (d[(y * img.width + px) * 4 + 3]! > 20) max = Math.max(max, Math.hypot(px - img.width / 2, y - img.height / 2));
  return r / max;
}

/** Disco del color del personaje con el objeto del juego (render en diagonal o de pie) y su sombra. */
function prop(archivo: string, a: string, b: string): Dibujo {
  const img = asset(`coleccion/insignias/t3/props/${archivo}.png`);
  let k = 0; // la escala se mide al primer dibujo (la imagen ya está decodificada)
  return (ctx) => {
    if (!k) k = ajuste(img, 51);
    disco(ctx, a, b);
    const g = ctx.createRadialGradient(50, 44, 4, 64, 64, 58);
    g.addColorStop(0, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 64, 55, 0, TAU);
    ctx.fill();
    const w = img.width * k, h = img.height * k;
    sombra(ctx, () => ctx.drawImage(img, 64 - w / 2, 64 - h / 2, w, h), 5);
  };
}

export const PROPS_DIVA: Record<string, [string, string]> = {
  atun: ["#FFD6EA", "#E06AA8"], puerro: ["#D2F7F3", "#39C5BB"], baguette: ["#FFD8D8", "#E8334A"], telefono: ["#FFF3B8", "#E8B820"],
  dango: ["#D8E6FF", "#3478F6"], helado: ["#D8E6FF", "#5A8CF0"], abanico: ["#FFE6F2", "#C25A92"], caramelo: ["#FFF6C8", "#F7C531"],
  botella: ["#ECE6FA", "#9A8CCB"], leche: ["#FFE0E4", "#D9465A"], manzana: ["#FFF0C8", "#E8A317"], onigiri: ["#FFE2E0", "#C0383E"],
  oso: ["#FFF6C8", "#E0B020"], bebida: ["#FFF6CC", "#F2C200"],
};
const PROPS: Record<string, Dibujo> = Object.fromEntries(Object.entries(PROPS_DIVA).map(([id, [a, b]]) => [`insignia-diva-${id}`, prop(id, a, b)]));

// ───────────────────────── Variantes de paleta ─────────────────────────

/** Variante: el dibujo base pasado por un filtro de color (y en espejo si hace falta). */
function filtrada(base: Dibujo, filtro: string, espejo = false): Dibujo {
  return (ctx) => {
    const c = createCanvas(128, 128), x = c.getContext("2d");
    base(x);
    ctx.save();
    ctx.filter = filtro;
    if (espejo) {
      ctx.translate(128, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(c, 0, 0);
    ctx.restore();
  };
}

const BASE: Record<string, Dibujo> = { ...T3, ...VERANO, ...TEI };
/** id de la variante → [id base, filtro, espejo]. */
export const VARIANTES_INSIGNIAS: Record<string, [string, string, boolean?]> = {
  "insignia-sakura-blanco": ["insignia-sakura", "saturate(0.3) brightness(1.35)"],
  "insignia-sakura-azul": ["insignia-sakura", "hue-rotate(-120deg)"],
  "insignia-torii-de-noche": ["insignia-torii", "hue-rotate(200deg) brightness(0.85)"],
  "insignia-luna-azul": ["insignia-luna", "hue-rotate(190deg) saturate(1.2)"],
  "insignia-gorra-blanca": ["insignia-gorra", "invert(0.88) hue-rotate(180deg)"],
  "insignia-candado-violeta": ["insignia-candado", "hue-rotate(-80deg)"],
  "insignia-mitad-invertida": ["insignia-mitad", "none", true],
  "insignia-chip-rojo": ["insignia-chip", "hue-rotate(170deg)"],
  "insignia-mil-cerezos-de-plata": ["insignia-senbonzakura", "saturate(0) brightness(1.15)"],
  "insignia-cuchillo-de-luna": ["insignia-cuchillo-de-tei", "hue-rotate(-110deg)"],
  "insignia-helado-de-uva": ["insignia-helado", "hue-rotate(90deg)"],
  "insignia-sol-del-atardecer": ["insignia-sol", "hue-rotate(-30deg) saturate(1.3)"],
  "insignia-flotador-azul": ["insignia-flotador", "hue-rotate(220deg)"],
  "insignia-ramune-de-fresa": ["insignia-soda", "hue-rotate(170deg)"],
  "insignia-farolillo-azul": ["insignia-farolillo", "hue-rotate(190deg)"],
  "insignia-fuegos-dorados": ["insignia-fuegos", "sepia(1) saturate(2.5)"],
  "insignia-uchiwa-rosa": ["insignia-uchiwa", "hue-rotate(120deg)"],
  "insignia-corona-de-plata": ["insignia-corona-de-playa", "saturate(0) brightness(1.1)"],
};
const VARIANTES: Record<string, Dibujo> = Object.fromEntries(
  Object.entries(VARIANTES_INSIGNIAS).map(([id, [base, filtro, espejo]]) => [id, filtrada(BASE[base]!, filtro, espejo)]),
);

export const INSIGNIAS_T3: Record<string, Dibujo> = { ...BASE, ...SUPREMO, ...PROPS, ...VARIANTES };
