// Arte propio de la PRÓXIMA temporada (temporada 3) y de la temporada de verano (propuesta, 11 dic. 2026): bordes y
// barras de XP con la temática de sus tarjetas (Senbonzakura, escenarios de Project DIVA, dúos y tríos, UTAU; playa,
// helados, festival y noche de verano). Dibujados con código, sin renders ni imágenes ajenas, como el arte de la T2.
// Se suman a los registros de src/coins/arte.ts; mientras no estén en config/objetos.json nadie los puede tener.
// t = fase de la animación (0 a 1); todo lo que se mueve da vueltas enteras para que el bucle cierre.
import type { SKRSContext2D } from "@napi-rs/canvas";
import { CARD_H, CARD_W, gradient, roundRect } from "../levels/card";
import { cardPath, perimetro, rgba, type BarPaint, type Paint } from "./arte-t2";

const TAU = Math.PI * 2;
const W = CARD_W, H = CARD_H;

/** Colores de los Vocaloids del elenco (los de sus tarjetas). */
const ELENCO = ["#39C5BB", "#E0383E", "#E285B2", "#F5C542", "#3D6BFF", "#D9473D", "#F6C744", "#7FCB4B", "#8E5BD8", "#B8B8D0"];
export const ROSA = "#FF8AB0", ROSA_CLARO = "#FFD1E0", BERMELLON = "#D9342B", ORO = ["#7A5A10", "#F5C542", "#FFF1B0", "#F5C542", "#7A5A10"];

/** Cambio de colores de una variante: recibe el color del diseño original y devuelve el de la variante. */
export type Recolor = (color: string) => string;
const igual: Recolor = (c) => c;
/** Variante por tabla: los colores que no están en la tabla quedan como en el original. */
function recolor(tabla: Record<string, string>): Recolor {
  const t = Object.fromEntries(Object.entries(tabla).map(([k, v]) => [k.toUpperCase(), v]));
  return (c) => t[c.toUpperCase()] ?? c;
}

/** Número seudoaleatorio fijo en [0, 1) (mismo dibujo en cada cuadro). */
export function rnd(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Punto del contorno de la tarjeta en la fracción s (0 a 1) de su recorrido, a `inset` del canto, con la normal hacia adentro. */
export function enContorno(s: number, inset = 10): { x: number; y: number; nx: number; ny: number } {
  const top = W - inset * 2, side = H - inset * 2, per = 2 * (top + side);
  const d = (((s % 1) + 1) % 1) * per;
  if (d < top) return { x: inset + d, y: inset, nx: 0, ny: 1 };
  if (d < top + side) return { x: W - inset, y: inset + d - top, nx: -1, ny: 0 };
  if (d < 2 * top + side) return { x: W - inset - (d - top - side), y: H - inset, nx: 0, ny: -1 };
  return { x: inset, y: H - inset - (d - 2 * top - side), nx: 1, ny: 0 };
}

/** Pétalo de cerezo (gota con muesca), centrado en (x, y). */
export function petalo(ctx: SKRSContext2D, x: number, y: number, s: number, giro: number, color = ROSA) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  ctx.beginPath();
  ctx.moveTo(0, s);
  ctx.bezierCurveTo(-s * 0.9, s * 0.2, -s * 0.6, -s * 0.9, -s * 0.15, -s);
  ctx.lineTo(0, -s * 0.72);
  ctx.lineTo(s * 0.15, -s);
  ctx.bezierCurveTo(s * 0.6, -s * 0.9, s * 0.9, s * 0.2, 0, s);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** Flor de cerezo de cinco pétalos con el centro dorado. */
export function flor(ctx: SKRSContext2D, x: number, y: number, r: number, giro = 0, color = ROSA, centro = "#F5C542") {
  for (let k = 0; k < 5; k++) {
    const a = giro + (k * TAU) / 5;
    petalo(ctx, x + Math.sin(a) * r * 0.5, y - Math.cos(a) * r * 0.5, r * 0.55, a, color);
  }
  ctx.beginPath();
  ctx.arc(x, y, r * 0.18, 0, TAU);
  ctx.fillStyle = centro;
  ctx.fill();
}

/** Estrella de cinco puntas. */
export function estrella(ctx: SKRSContext2D, x: number, y: number, r: number, giro = 0, adentro = 0.45) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * adentro : r, a = giro - Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Brillo que barre de izquierda a derecha. */
export function barrido(ctx: SKRSContext2D, t: number, x: number, y: number, w: number, h: number, alpha = 0.75, banda = 60) {
  const sx = x - banda * 2 + (w + banda * 4) * t;
  const g = ctx.createLinearGradient(sx - banda, 0, sx + banda, 0);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** Rayo quebrado de (x1, y1) a (x2, y2); `semilla` fija la forma. */
export function rayo(ctx: SKRSContext2D, x1: number, y1: number, x2: number, y2: number, amp: number, semilla: number, tramos = 9) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let k = 1; k < tramos; k++) {
    const f = k / tramos, o = (rnd(semilla * 31 + k) - 0.5) * 2 * amp;
    ctx.lineTo(x1 + dx * f + px * o, y1 + dy * f + py * o);
  }
  ctx.lineTo(x2, y2);
}

/** Estallido de fuegos artificiales: fase f de 0 (sale) a 1 (se apaga). */
export function estallido(ctx: SKRSContext2D, x: number, y: number, radio: number, f: number, color: string, rayos = 14) {
  if (f <= 0 || f >= 1) return;
  const r = radio * Math.sqrt(f), a = f < 0.7 ? 1 : (1 - f) / 0.3;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = rgba(color, a);
  for (let k = 0; k < rayos; k++) {
    const ang = (k * TAU) / rayos + rnd(k + x) * 0.2;
    const cx = x + Math.cos(ang) * r, cy = y + Math.sin(ang) * r + f * f * radio * 0.25;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.6 * (1 - f * 0.5), 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + Math.cos(ang) * r * 0.7, y + Math.sin(ang) * r * 0.7 + f * f * radio * 0.18, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Concha de abanico, con la base hacia abajo. */
export function concha(ctx: SKRSContext2D, x: number, y: number, s: number, giro: number, m: Recolor = igual) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.55);
  ctx.lineTo(-s * 0.95, -s * 0.15);
  ctx.arc(0, -s * 0.15, s * 0.95, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = gradient(ctx, -s, 0, s * 2, [m("#FFB7A0"), m("#FFE6D6"), m("#FFB7A0")]);
  ctx.fill();
  ctx.strokeStyle = m("#C9735E");
  ctx.lineWidth = 1.4;
  for (let k = 1; k < 6; k++) {
    const a = Math.PI + (k * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.55);
    ctx.lineTo(Math.cos(a) * s * 0.9, -s * 0.15 + Math.sin(a) * s * 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = m("#E89A84");
  ctx.fillRect(-s * 0.3, s * 0.45, s * 0.6, s * 0.22);
  ctx.restore();
}

/** Farolillo de papel (chōchin) colgando de (x, y). */
export function farolillo(ctx: SKRSContext2D, x: number, y: number, s: number, giro: number, color: string, brillo: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  ctx.strokeStyle = "#2A1A10";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, s * 0.35);
  ctx.stroke();
  ctx.shadowColor = color;
  ctx.shadowBlur = 14 * brillo;
  ctx.beginPath();
  ctx.ellipse(0, s * 1.05, s * 0.58, s * 0.7, 0, 0, TAU);
  const g = ctx.createRadialGradient(0, s * 1.05, 1, 0, s * 1.05, s * 0.7);
  g.addColorStop(0, rgba("#FFF4C8", 0.7 + 0.3 * brillo));
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#1A1210";
  ctx.fillRect(-s * 0.32, s * 0.3, s * 0.64, s * 0.12);
  ctx.fillRect(-s * 0.32, s * 1.68, s * 0.64, s * 0.12);
  ctx.strokeStyle = "rgba(60,20,10,0.35)";
  ctx.lineWidth = 1;
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.ellipse(0, s * 1.05, Math.abs(k) * s * 0.13 + 0.5, s * 0.68, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** Hoja de palmera (silueta) desde (x, y) hacia el ángulo dado. */
function hojaPalmera(ctx: SKRSContext2D, x: number, y: number, largo: number, ang: number, curva: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(largo * 0.5, -largo * curva, largo, largo * 0.15);
  ctx.quadraticCurveTo(largo * 0.5, -largo * curva + 12, 0, 6);
  ctx.fill();
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 2;
  for (let k = 1; k < 9; k++) {
    const f = k / 9, bx = largo * f, by = -largo * curva * 4 * f * (1 - f) + largo * 0.15 * f * f;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + 6, by + 14 - f * 6);
    ctx.stroke();
  }
  ctx.restore();
}

// ───────────────────────── bordes ─────────────────────────

// ── Temporada 3 ──
// Común: madera lacada de torii, con la viga negra arriba y herrajes dorados en las esquinas (Senbonzakura).
function fLacaDeTorii(m: Recolor = igual, oro = ORO): Paint {
  return (ctx) => {
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 12;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, [m("#B0261E"), m(BERMELLON), m("#E8503F"), m(BERMELLON), m("#B0261E")]);
    ctx.stroke();
    cardPath(ctx, 14, 16);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(40,6,4,0.8)";
    ctx.stroke();
    // Kasagi: la viga negra de arriba, con las puntas levantadas.
    ctx.fillStyle = m("#1A0C0A");
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(W + 4, -2);
    ctx.lineTo(W - 30, 20);
    ctx.lineTo(30, 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = m("#4A2A22");
    ctx.fillRect(34, 15, W - 68, 2.5);
    // Shimaki (la viga de abajo del kasagi) y la placa del centro.
    ctx.fillStyle = m(BERMELLON);
    ctx.fillRect(40, 20, W - 80, 5);
    ctx.fillStyle = m("#1A0C0A");
    ctx.fillRect(W / 2 - 22, 18, 44, 14);
    ctx.strokeStyle = gradient(ctx, W / 2 - 22, 0, 44, oro);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W / 2 - 20, 19.5, 40, 11);
    for (const [x, y] of [[22, 22], [W - 22, 22], [22, H - 22], [W - 22, H - 22]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, TAU);
      ctx.fillStyle = gradient(ctx, x - 7, 0, 14, oro);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, TAU);
      ctx.fillStyle = m("#5A3A08");
      ctx.fill();
    }
    ctx.restore();
  };
}

// Rara: trenza dorada del uniforme de Senbonzakura sobre paño azul marino, con botones en las esquinas.
function fTrenzaDeOficial(m: Recolor = igual, oro = ORO): Paint {
  return (ctx) => {
    ctx.save();
    cardPath(ctx, 9, 20);
    ctx.lineWidth = 14;
    ctx.strokeStyle = m("#141A3A");
    ctx.stroke();
    ctx.restore();
    for (const p of perimetro(11, 9)) {
      const ang = Math.atan2(p.nx, -p.ny) + 0.7;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 3.6, 0, 0, TAU);
      const g = ctx.createLinearGradient(0, -4, 0, 4);
      g.addColorStop(0, m("#FFF1B0"));
      g.addColorStop(0.5, m("#F5C542"));
      g.addColorStop(1, m("#8A6512"));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(70,45,5,0.7)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
    for (const [x, y] of [[26, 26], [W - 26, 26], [26, H - 26], [W - 26, H - 26]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, TAU);
      ctx.fillStyle = gradient(ctx, x - 12, 0, 24, oro);
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 6;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = m("#7A5A10");
      estrella(ctx, x, y, 7);
      ctx.fill();
    }
  };
}

// Épica: ramas de cerezo floridas alrededor de la tarjeta y pétalos que las recorren con el viento.
function fMilCerezos(m: Recolor = igual): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 9, 20);
    ctx.lineWidth = 5;
    ctx.strokeStyle = m("#4A2A1E");
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = m("#6E4030");
    ctx.stroke();
    ctx.restore();
    // Ramitas que salen hacia adentro, con flores.
    perimetro(76, 9).forEach((p, i) => {
      const lado = i % 2 ? 1 : -1, px = -p.ny * lado, py = p.nx * lado;
      const ex = p.x + p.nx * 6 + px * 16, ey = p.y + p.ny * 6 + py * 16;
      ctx.strokeStyle = m("#4A2A1E");
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + p.nx * 10, p.y + p.ny * 10, ex, ey);
      ctx.stroke();
      flor(ctx, ex, ey, 8 + (i % 3) * 1.5, i * 0.9, i % 4 === 0 ? m(ROSA_CLARO) : m(ROSA), m("#F5C542"));
      if (i % 3 === 0) flor(ctx, p.x - px * 9, p.y - py * 9, 6, i, m(ROSA_CLARO), m("#F5C542"));
    });
    // Pétalos que viajan por el contorno (una vuelta por ciclo), meciéndose.
    for (let k = 0; k < 22; k++) {
      const s = k / 22 + t, p = enContorno(s, 14);
      const vaiven = 5 + 5 * Math.sin((t * 3 + k * 0.37) * TAU);
      petalo(ctx, p.x + p.nx * vaiven, p.y + p.ny * vaiven, 5, (t * 2 + k * 0.29) * TAU, rgba(k % 3 ? m(ROSA) : m(ROSA_CLARO), 0.9));
    }
  };
}

// Épica: rieles de focos de escenario que se encienden en cadena y dos haces que barren desde las esquinas.
function fFocosDeEscenario(m: Recolor = igual): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 10;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, [m("#2A2A34"), m("#5A5A6A"), m("#2A2A34")]);
    ctx.stroke();
    ctx.restore();
    // Haces de luz (detrás de los focos).
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const [x0, base, col] of [[30, 0.55, m("#39C5BB")], [W - 30, Math.PI - 0.55, m("#E285B2")]] as const) {
      const ang = base + Math.sin(t * TAU + (x0 > W / 2 ? Math.PI : 0)) * 0.32;
      const largo = 420, abre = 0.13;
      const g = ctx.createRadialGradient(x0, 10, 4, x0, 10, largo);
      g.addColorStop(0, rgba(col, 0.32));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0, 10);
      ctx.lineTo(x0 + Math.cos(ang - abre) * largo, 10 + Math.sin(ang - abre) * largo);
      ctx.lineTo(x0 + Math.cos(ang + abre) * largo, 10 + Math.sin(ang + abre) * largo);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Focos del riel de arriba y de abajo, encendidos en cadena (pasa dos veces por ciclo).
    const cols = [m("#39C5BB"), m("#F5C542"), m("#E285B2"), m("#FFFFFF")];
    for (const y of [7, H - 7]) {
      for (let i = 0, x = 44; x < W - 40; i++, x += 30) {
        const col = cols[i % cols.length]!;
        const on = Math.sin((t * 2 - i / 12) * TAU) > 0.1;
        ctx.save();
        if (on) {
          ctx.shadowColor = col;
          ctx.shadowBlur = 14;
        }
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, TAU);
        ctx.fillStyle = on ? col : rgba(col, 0.28);
        ctx.fill();
        ctx.restore();
      }
    }
    // Las dos lámparas de las esquinas.
    for (const x of [30, W - 30]) {
      ctx.beginPath();
      ctx.arc(x, 12, 11, 0, TAU);
      ctx.fillStyle = m("#1A1A22");
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, 12, 6, 0, TAU);
      ctx.fillStyle = m("#FFFBEA");
      ctx.shadowColor = m("#FFFBEA");
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  };
}

// Rara: marco de tormenta con rayos que van saltando por los lados (Haku y Neru, Ruko y Rei).
function fTormenta(m: Recolor = igual): Paint {
  // Dónde cae cada uno de los ocho golpes del ciclo (fracción del contorno, que empieza arriba a la izquierda y va
  // en el sentido del reloj): se reparten por los cuatro lados y las esquinas, saltando de un lado a otro.
  const GOLPES = [0.06, 0.58, 0.37, 0.9, 0.24, 0.71, 0.45, 0.97];
  return (ctx, t) => {
    const golpe = Math.floor(t * 8) % 8, f = (t * 8) % 1;
    // Destello doble, como un relámpago de verdad: prende, baja, vuelve a prender y se apaga.
    const brillo = f < 0.12 ? 1 : f < 0.22 ? 0.25 : f < 0.34 ? 0.95 : f < 0.62 ? (0.62 - f) / 0.28 : 0;
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 8;
    ctx.strokeStyle = m("#141828");
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(m("#F6C744"), 0.4 + 0.4 * brillo);
    ctx.shadowColor = m("#F6C744");
    ctx.shadowBlur = 10 + 14 * brillo;
    ctx.stroke();
    ctx.restore();
    if (brillo <= 0) return;
    const s0 = GOLPES[golpe]!, largo = 0.075;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = m("#FFE14D");
    ctx.shadowBlur = 18;
    // El rayo sigue el contorno en tramos cortos (así dobla bien en las esquinas).
    const tramos = 10, pts = Array.from({ length: tramos + 1 }, (_, k) => {
      const p = enContorno(s0 + (largo * k) / tramos, 9);
      const o = k === 0 || k === tramos ? 0 : (rnd(golpe * 31 + k) - 0.5) * 18;
      return { x: p.x + p.nx * o, y: p.y + p.ny * o, nx: p.nx, ny: p.ny };
    });
    const trazar = (ancho: number, color: string) => {
      ctx.beginPath();
      pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      // Rama corta que se mete un poco hacia adentro desde el medio del rayo.
      const r = pts[4 + (golpe % 3)]!;
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x + r.nx * 14 + r.ny * 8, r.y + r.ny * 14 - r.nx * 8);
      ctx.lineTo(r.x + r.nx * 22 - r.ny * 3, r.y + r.ny * 22 + r.nx * 3);
      ctx.lineWidth = ancho;
      ctx.strokeStyle = color;
      ctx.stroke();
    };
    trazar(4.5, rgba(m("#F6C744"), brillo));
    trazar(1.8, rgba(m("#FFFFFF"), brillo));
    ctx.restore();
  };
}

// Rara: cadena de corazones con un candado en la esquina (Tei no te deja ir).
function fCandadoDeTei(m: Recolor = igual): Paint {
  return (ctx) => {
    ctx.save();
    cardPath(ctx, 10, 19);
    ctx.lineWidth = 2;
    ctx.strokeStyle = m("#7A1426");
    ctx.stroke();
    ctx.restore();
    perimetro(24, 10).forEach((p, i) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.ny, p.nx) - Math.PI / 2 + Math.PI);
      ctx.beginPath();
      const s = i % 2 ? 6 : 8;
      ctx.moveTo(0, s * 0.45);
      ctx.bezierCurveTo(-s, -s * 0.3, -s * 0.5, -s, 0, -s * 0.4);
      ctx.bezierCurveTo(s * 0.5, -s, s, -s * 0.3, 0, s * 0.45);
      ctx.fillStyle = i % 2 ? m("#7A1426") : m("#FF4A6A");
      ctx.fill();
      ctx.restore();
    });
    // Candado con forma de corazón.
    const x = W - 46, y = 50;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 6;
    ctx.strokeStyle = gradient(ctx, x - 14, 0, 28, [m("#8A8E9A"), m("#E6E8EE"), m("#8A8E9A")]);
    ctx.beginPath();
    ctx.arc(x, y - 18, 12, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    const s = 26;
    ctx.moveTo(x, y + s * 0.6);
    ctx.bezierCurveTo(x - s, y, x - s * 0.7, y - s * 0.75, x, y - s * 0.3);
    ctx.bezierCurveTo(x + s * 0.7, y - s * 0.75, x + s, y, x, y + s * 0.6);
    ctx.fillStyle = gradient(ctx, x - s, 0, s * 2, [m("#9A1430"), m("#FF4A6A"), m("#9A1430")]);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = m("#2A0610");
    ctx.beginPath();
    ctx.arc(x, y - 2, 4, 0, TAU);
    ctx.fill();
    ctx.fillRect(x - 1.5, y, 3, 8);
    ctx.restore();
  };
}

// Legendaria: marco de oro con un brillo que lo recorre, flores de cerezo girando en las esquinas y pétalos.
function fCerezoDorado(m: Recolor = igual, oro = ORO): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.shadowColor = m(ROSA);
    ctx.shadowBlur = 18;
    ctx.lineWidth = 9;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, oro);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([70, 2600]);
    ctx.lineDashOffset = -t * 2670;
    ctx.lineWidth = 5;
    ctx.strokeStyle = m("#FFFFFF");
    ctx.stroke();
    ctx.restore();
    for (let k = 0; k < 18; k++) {
      const p = enContorno(k / 18 - t, 18);
      const v = 6 + 6 * Math.sin((t * 2 + k * 0.41) * TAU);
      petalo(ctx, p.x + p.nx * v, p.y + p.ny * v, 4.5, (t + k * 0.2) * TAU, rgba(m(ROSA_CLARO), 0.85));
    }
    for (const [x, y, sg] of [[30, 30, 1], [W - 30, 30, -1], [30, H - 30, -1], [W - 30, H - 30, 1]] as const) {
      // Halo oscuro debajo (una sombra por pétalo delataría el orden de dibujo al girar y el bucle no cerraría).
      const halo = ctx.createRadialGradient(x, y, 6, x, y, 30);
      halo.addColorStop(0, "rgba(0,0,0,0.45)");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, TAU);
      ctx.fill();
      flor(ctx, x, y, 24, sg * t * (TAU / 5), m(ROSA), m("#F5C542"));
      flor(ctx, x, y, 12, -sg * t * (TAU / 5), m(ROSA_CLARO), m("#F5C542"));
    }
  };
}

// Mítica: pétalos de los colores de todo el elenco dando la vuelta sobre un marco que cambia de color.
function fPetalosDelElenco(m: Recolor = igual, lista = ELENCO): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 6, 23);
    const n = lista.length, g = ctx.createLinearGradient(0, 0, W, H);
    for (let k = 0; k <= n; k++) g.addColorStop(k / n, lista[(k + Math.floor(t * n)) % n]!);
    ctx.shadowColor = m("#FFFFFF");
    ctx.shadowBlur = 14;
    ctx.lineWidth = 8;
    ctx.strokeStyle = g;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 40; k++) {
      const p = enContorno(k / 40 + t, 14);
      const v = 4 + 10 * Math.abs(Math.sin((t * 2 + k * 0.23) * TAU));
      petalo(ctx, p.x + p.nx * v, p.y + p.ny * v, 6, (t * 3 + k * 0.17) * TAU, rgba(lista[k % n]!, 0.85));
    }
    ctx.restore();
    for (const [x, y] of [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]] as const) flor(ctx, x, y, 18, t * (TAU / 5), m("#FFFFFF"), m("#F5C542"));
  };
}

// ── Verano ──
// Común: toalla de playa a rayas.
function fToallaDePlaya(m: Recolor = igual): Paint {
  return (ctx) => {
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 14;
    const cols = [m("#1E9FD9"), m("#FFFFFF"), m("#FF5F7A"), m("#FFFFFF")];
    cols.forEach((c, k) => {
      ctx.setLineDash([18, 54]);
      ctx.lineDashOffset = -k * 18;
      ctx.strokeStyle = c;
      ctx.stroke();
    });
    ctx.setLineDash([]);
    cardPath(ctx, 14, 16);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.stroke();
    ctx.restore();
  };
}

// Rara: orilla de arena con conchas y estrellas de mar.
function fConchasYEstrellas(m: Recolor = igual): Paint {
  return (ctx) => {
    ctx.save();
    cardPath(ctx, 8, 21);
    ctx.lineWidth = 16;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, [m("#D9B26E"), m("#F2D9A0"), m("#E3C07E"), m("#F2D9A0"), m("#D9B26E")]);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "rgba(140,100,50,0.45)";
    for (const p of perimetro(5, 8)) {
      const o = (rnd(p.d) - 0.5) * 12;
      ctx.fillRect(p.x + p.nx * o, p.y + p.ny * o, 1.6, 1.6);
    }
    perimetro(96, 8).forEach((p, i) => {
      const giro = Math.atan2(p.ny, p.nx) - Math.PI / 2 + rnd(i) * 0.6 - 0.3;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 4;
      if (i % 2) concha(ctx, p.x, p.y, 11, giro, m);
      else {
        ctx.fillStyle = gradient(ctx, p.x - 12, 0, 24, [m("#E8642C"), m("#FF9A4A"), m("#E8642C")]);
        estrella(ctx, p.x, p.y, 12, giro, 0.42);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,230,190,0.8)";
        for (let k = 0; k < 5; k++) {
          const a = giro - Math.PI / 2 + (k * TAU) / 5;
          ctx.beginPath();
          ctx.arc(p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5, 1.2, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    });
  };
}

// Épica: olas que dan la vuelta a la tarjeta, con espuma.
function fOlasDelMar(m: Recolor = igual): Paint {
  return (ctx, t) => {
    const capa = (fondo: number, amp: number, largo: number, vel: number, color: string, espuma: boolean) => {
      const pts = perimetro(4, 0).map((p) => {
        const o = fondo + amp * Math.sin(p.d / largo - t * TAU * vel);
        return { x: p.x + p.nx * o, y: p.y + p.ny * o };
      });
      ctx.save();
      roundRect(ctx, 0, 0, W, H, 28);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(-5, -5, W + 10, H + 10);
      pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill("evenodd");
      if (espuma) {
        ctx.beginPath();
        pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.stroke();
      }
      ctx.restore();
    };
    // vel entera: el perímetro mide un múltiplo de 2π·largo solo aproximadamente, pero la fase es la que da la vuelta.
    capa(15, 4, 30, 1, rgba(m("#0E4A8C"), 0.95), false);
    capa(11, 4, 22, 2, rgba(m("#1E9FD9"), 0.95), false);
    capa(7, 3, 16, 3, rgba(m("#7FD6F5"), 0.95), true);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 22; k++) {
      const p = enContorno(rnd(k) + t * (k % 2 ? 1 : -1), 6);
      const a = Math.max(0, Math.sin((t * 3 + rnd(k + 9)) * TAU));
      ctx.fillStyle = `rgba(255,255,255,${0.8 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  };
}

// Rara: gotas de helado de fresa, menta y vainilla que chorrean desde arriba, sobre un barquillo abajo.
function fGotasDeHelado(m: Recolor = igual): Paint {
  return (ctx) => {
    ctx.save();
    roundRect(ctx, 0, 0, W, H, 28);
    ctx.clip();
    // Barquillo: los lados y abajo.
    ctx.save();
    cardPath(ctx, 6, 22);
    ctx.lineWidth = 12;
    ctx.strokeStyle = m("#D99A4E");
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "rgba(130,70,20,0.7)";
    ctx.lineWidth = 1.5;
    for (let x = -H; x < W + H; x += 16) {
      for (const sg of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(x, H);
        ctx.lineTo(x + sg * 30, H - 30);
        ctx.stroke();
      }
    }
    // Helado de arriba con gotas (tres sabores).
    const sabores = [m("#FF9EC1"), m("#9FE8C8"), m("#FFF2C2")];
    const ancho = W / 3;
    sabores.forEach((col, k) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(k * ancho - 2, 0);
      ctx.lineTo((k + 1) * ancho + 2, 0);
      for (let x = (k + 1) * ancho + 2; x >= k * ancho - 2; x -= 4) ctx.lineTo(x, 15 + 3 * Math.sin(x / 11 + k));
      ctx.closePath();
      ctx.fill();
      // Gotas: un chorro redondeado con una bolita en la punta.
      for (let j = 0; j < 5; j++) {
        const gx = k * ancho + (j + 0.5 + (rnd(k * 7 + j) - 0.5) * 0.5) * (ancho / 5), largo = 10 + 22 * rnd(k * 13 + j + 3), r = 4.5 + 2 * rnd(j + k);
        ctx.beginPath();
        ctx.moveTo(gx - r - 4, 14);
        ctx.quadraticCurveTo(gx - r, 16, gx - r, 14 + largo);
        ctx.arc(gx, 14 + largo, r, Math.PI, 0, true);
        ctx.lineTo(gx + r, 14 + largo);
        ctx.quadraticCurveTo(gx + r, 16, gx + r + 4, 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.beginPath();
        ctx.arc(gx - r * 0.35, 14 + largo - r * 0.2, r * 0.3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = col;
      }
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(k * ancho + 10, 4, ancho - 20, 3);
    });
    // Chispas de colores.
    const chispas = [m("#E0383E"), m("#39C5BB"), m("#F5C542"), m("#8E5BD8"), m("#FFFFFF")];
    for (let k = 0; k < 40; k++) {
      ctx.save();
      ctx.translate(rnd(k) * W, 5 + rnd(k + 50) * 10);
      ctx.rotate(rnd(k + 90) * TAU);
      ctx.fillStyle = chispas[k % chispas.length]!;
      ctx.fillRect(-3, -1, 6, 2);
      ctx.restore();
    }
    ctx.restore();
  };
}

// Rara: marco de atardecer con un sol que gira sus rayos en la esquina.
function fSolDeVerano(m: Recolor = igual): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.lineWidth = 9;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, [m("#FF9F1C"), m("#FFD23F"), m("#FF6B3D"), m("#FFD23F"), m("#FF9F1C")]);
    ctx.shadowColor = m("#FFB23F");
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();
    const x = W - 42, y = 42;
    ctx.save();
    ctx.translate(x, y);
    // Rayos largos y cortos alternados: el giro que cierra el bucle es de 1/6 de vuelta (2 rayos).
    ctx.rotate(t * (TAU / 6));
    ctx.fillStyle = m("#FFB23F");
    for (let k = 0; k < 12; k++) {
      ctx.rotate(TAU / 12);
      ctx.beginPath();
      ctx.moveTo(-5, -26);
      ctx.lineTo(0, -40 - (k % 2) * 8);
      ctx.lineTo(5, -26);
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, TAU);
    const g = ctx.createRadialGradient(x - 6, y - 6, 2, x, y, 22);
    g.addColorStop(0, m("#FFF6C2"));
    g.addColorStop(1, m("#FFC21F"));
    ctx.fillStyle = g;
    ctx.shadowColor = m("#FFD23F");
    ctx.shadowBlur = 20;
    ctx.fill();
    ctx.shadowBlur = 0;
  };
}

// Épica: farolillos de papel colgados arriba que se mecen, y luciérnagas abajo (noche de verano).
function fFarolillos(m: Recolor = igual): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 5;
    ctx.strokeStyle = m("#1C2A5A");
    ctx.stroke();
    ctx.restore();
    // Cuerda con caída entre los clavos.
    const clavos = [24, 220, 420, 600, 790, W - 24];
    ctx.strokeStyle = m("#2A1A10");
    ctx.lineWidth = 2;
    ctx.beginPath();
    clavos.forEach((cx, k) => {
      if (!k) ctx.moveTo(cx, 8);
      else ctx.quadraticCurveTo((clavos[k - 1]! + cx) / 2, 30, cx, 8);
    });
    ctx.stroke();
    const cols = [m("#E0383E"), m("#FF9F1C"), m("#E0383E"), m("#F5C542")];
    clavos.slice(0, -1).forEach((cx, k) => {
      const nx = clavos[k + 1]!;
      for (const f of [0.3, 0.7]) {
        const lx = cx + (nx - cx) * f, ly = 8 + 22 * 4 * f * (1 - f) * 0.95;
        const i = k * 2 + (f > 0.5 ? 1 : 0);
        farolillo(ctx, lx, ly, 18, Math.sin((t + i * 0.13) * TAU) * 0.12, cols[i % cols.length]!, 0.6 + 0.4 * Math.sin((t * 2 + i * 0.3) * TAU));
      }
    });
    // Luciérnagas que se prenden y se apagan a lo largo de abajo.
    for (let k = 0; k < 16; k++) {
      const x = 30 + rnd(k) * (W - 60), y = H - 14 - rnd(k + 40) * 16 + 4 * Math.sin((t + k * 0.1) * TAU);
      const a = Math.max(0, Math.sin((t * 2 + rnd(k + 70)) * TAU));
      ctx.save();
      ctx.shadowColor = m("#E8FF7A");
      ctx.shadowBlur = 12 * a;
      ctx.fillStyle = `rgba(232,255,122,${0.15 + 0.85 * a})`;
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  };
}

// Legendaria: fuegos artificiales que estallan en el contorno, sobre un marco de noche con escarcha dorada.
function fFuegosDeVerano(m: Recolor = igual): Paint {
  return (ctx, t) => {
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.lineWidth = 8;
    ctx.strokeStyle = m("#0A0C2A");
    ctx.stroke();
    ctx.setLineDash([2, 9]);
    ctx.lineCap = "round";
    ctx.lineDashOffset = -t * 66;
    ctx.lineWidth = 3;
    ctx.strokeStyle = m("#F5C542");
    ctx.shadowColor = m("#F5C542");
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.restore();
    const puntos: [number, number, string, number][] = [
      [60, 44, m("#FF5F7A"), 0], [W - 70, 48, m("#5FD3FF"), 0.2], [W / 2 + 120, 26, m("#F5C542"), 0.45],
      [70, H - 40, m("#7FE08A"), 0.6], [W - 60, H - 46, m("#C77DFF"), 0.8], [W / 2 - 80, H - 22, m("#FF9F1C"), 0.33],
    ];
    for (const [x, y, col, off] of puntos) {
      const f = (t * 2 + off) % 1;
      estallido(ctx, x, y, 42, f, col);
      if (f > 0.85) {
        // La estela que sube antes del próximo estallido.
        const s = (f - 0.85) / 0.15;
        ctx.fillStyle = rgba(col, 0.9);
        ctx.beginPath();
        ctx.arc(x, y + 30 * (1 - s), 2, 0, TAU);
        ctx.fill();
      }
    }
  };
}

// Mítica: atardecer tropical que cambia de color, palmeras en las esquinas de abajo y destellos del mar.
function fAtardecerTropical(m: Recolor = igual): Paint {
  return (ctx, t) => {
    const fases = [m("#FF5F7A"), m("#FF9F1C"), m("#FFD23F"), m("#C77DFF"), m("#5FD3FF")];
    const n = fases.length, sh = (t * n) % n, base = Math.floor(sh);
    ctx.save();
    cardPath(ctx, 6, 23);
    const g = ctx.createLinearGradient(0, 0, W, 0);
    for (let k = 0; k <= 6; k++) g.addColorStop(k / 6, fases[(base + k) % n]!);
    ctx.lineWidth = 10;
    ctx.strokeStyle = g;
    ctx.shadowColor = fases[base]!;
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.restore();
    // Brillo que da la vuelta.
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.setLineDash([90, 2580]);
    ctx.lineDashOffset = -t * 2670;
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.stroke();
    ctx.restore();
    // Palmeras de silueta en las esquinas de abajo, meciéndose.
    for (const [x, sg] of [[18, 1], [W - 18, -1]] as const) {
      const mece = Math.sin(t * TAU) * 0.06;
      ctx.save();
      ctx.fillStyle = m("#1A0E1E");
      ctx.strokeStyle = m("#1A0E1E");
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, H + 4);
      ctx.quadraticCurveTo(x + sg * 6, H - 40, x + sg * 22, H - 74);
      ctx.stroke();
      const cx = x + sg * 22, cy = H - 74;
      for (const [a, l, c] of [[-0.4, 60, 0.3], [0.2, 56, 0.25], [0.7, 46, 0.2], [-1.1, 44, 0.25], [1.3, 38, 0.15]] as const) {
        hojaPalmera(ctx, cx, cy, l, (sg > 0 ? a : Math.PI - a) + mece, sg > 0 ? c : -c);
      }
      ctx.restore();
    }
    // Destellos del mar a lo largo de abajo.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 14; k++) {
      const x = 90 + rnd(k) * (W - 180), y = H - 10 - rnd(k + 30) * 6;
      const a = Math.max(0, Math.sin((t * 2 + rnd(k + 60)) * TAU));
      ctx.fillStyle = `rgba(255,240,200,${0.9 * a})`;
      ctx.fillRect(x - 6 * a, y, 12 * a, 1.8);
    }
    ctx.restore();
  };
}

export const BORDES_T3: Record<string, Paint> = {
  // ── Temporada 3 ──
  // Común: madera lacada de torii, con la viga negra arriba y herrajes dorados en las esquinas (Senbonzakura).
  "laca-de-torii": fLacaDeTorii(),
  // Rara: trenza dorada del uniforme de Senbonzakura sobre paño azul marino, con botones en las esquinas.
  "trenza-de-oficial": fTrenzaDeOficial(),
  // Épica: ramas de cerezo floridas alrededor de la tarjeta y pétalos que las recorren con el viento.
  "mil-cerezos": fMilCerezos(),
  // Épica: rieles de focos de escenario que se encienden en cadena y dos haces que barren desde las esquinas.
  "focos-de-escenario": fFocosDeEscenario(),
  // Rara: marco de tormenta con rayos que van saltando por los lados (Haku y Neru, Ruko y Rei).
  "tormenta": fTormenta(),
  // Rara: cadena de corazones con un candado en la esquina (Tei no te deja ir).
  "candado-de-tei": fCandadoDeTei(),
  // Legendaria: marco de oro con un brillo que lo recorre, flores de cerezo girando en las esquinas y pétalos.
  "cerezo-dorado": fCerezoDorado(),
  // Mítica: pétalos de los colores de todo el elenco dando la vuelta sobre un marco que cambia de color.
  "petalos-del-elenco": fPetalosDelElenco(),

  // ── Verano ──
  // Común: toalla de playa a rayas.
  "toalla-de-playa": fToallaDePlaya(),
  // Rara: orilla de arena con conchas y estrellas de mar.
  "conchas-y-estrellas": fConchasYEstrellas(),
  // Épica: olas que dan la vuelta a la tarjeta, con espuma.
  "olas-del-mar": fOlasDelMar(),
  // Rara: gotas de helado de fresa, menta y vainilla que chorrean desde arriba, sobre un barquillo abajo.
  "gotas-de-helado": fGotasDeHelado(),
  // Rara: marco de atardecer con un sol que gira sus rayos en la esquina.
  "sol-de-verano": fSolDeVerano(),
  // Épica: farolillos de papel colgados arriba que se mecen, y luciérnagas abajo (noche de verano).
  "farolillos": fFarolillos(),
  // Legendaria: fuegos artificiales que estallan en el contorno, sobre un marco de noche con escarcha dorada.
  "fuegos-de-verano": fFuegosDeVerano(),
  // Mítica: atardecer tropical que cambia de color, palmeras en las esquinas de abajo y destellos del mar.
  "atardecer-tropical": fAtardecerTropical(),
};

// ───────────────────────── barras de XP ─────────────────────────

// ── Temporada 3 ──
// Común: viga lacada de torii, con la franja negra arriba y remaches dorados.
function fBarraDeLaca(m: Recolor = igual, oro = ORO): BarPaint {
  return (ctx, _t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, m("#E8503F"));
    g.addColorStop(0.5, m(BERMELLON));
    g.addColorStop(1, m("#8A1A14"));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = m("#1A0C0A");
    ctx.fillRect(x, y, w, h * 0.24);
    for (let px = x + 30; px < x + w - 10; px += 60) {
      ctx.beginPath();
      ctx.arc(px, y + h * 0.62, 3.2, 0, TAU);
      ctx.fillStyle = gradient(ctx, px - 3, 0, 6, oro);
      ctx.fill();
    }
  };
}

// Rara: trenza dorada sobre paño azul marino.
function fTrenzaDorada(m: Recolor = igual): BarPaint {
  return (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = m("#141A3A");
    ctx.fillRect(x, y, w, h);
    for (const fila of [0.5]) {
      for (let px = x - 10; px < x + w + 10; px += 11) {
        ctx.save();
        ctx.translate(px, y + h * fila);
        ctx.rotate(0.7);
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 4.2, 0, 0, TAU);
        const g = ctx.createLinearGradient(0, -4, 0, 4);
        g.addColorStop(0, m("#FFF1B0"));
        g.addColorStop(0.5, m("#F5C542"));
        g.addColorStop(1, m("#8A6512"));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = "rgba(70,45,5,0.7)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      }
    }
  };
}

// Épica: rosa de cerezo con pétalos que el viento lleva hacia adelante.
function fPetalosAlViento(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, w, [m("#7A1E3E"), m("#D94A7A"), m(ROSA), m(ROSA_CLARO)]);
    ctx.fillRect(x, y, w, h);
    const L = w + 40, n = Math.max(6, Math.round(L / 34));
    for (let k = 0; k < n; k++) {
      const px = x - 20 + (((k / n) * L + t * L) % L);
      const py = y + h / 2 + Math.sin((t * 2 + k * 0.37) * TAU) * (h * 0.28);
      petalo(ctx, px, py, 5.5, (t * 2 + k * 0.21) * TAU, k % 2 ? "rgba(255,255,255,0.9)" : "rgba(255,209,224,0.95)");
    }
  };
}

// Épica: escenario de noche con haces de colores que barren la barra.
function fLucesDeEscenario(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    const g0 = ctx.createLinearGradient(0, y, 0, y + h);
    g0.addColorStop(0, m("#4A2A6A"));
    g0.addColorStop(1, m("#160C26"));
    ctx.fillStyle = g0;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const cols = [m("#39C5BB"), m("#E285B2"), m("#F5C542")];
    cols.forEach((col, k) => {
      const cx = x + (((k / 3 + t * (k % 2 ? -1 : 1)) % 1) + 1) % 1 * w;
      const g = ctx.createLinearGradient(cx - 70, 0, cx + 70, 0);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(0.5, rgba(col, 1));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - 18, y);
      ctx.lineTo(cx + 18, y);
      ctx.lineTo(cx + 70, y + h);
      ctx.lineTo(cx - 70, y + h);
      ctx.fill();
    });
    ctx.restore();
    for (let i = 0, px = x + 8; px < x + w; i++, px += 16) {
      const on = Math.sin((t * 2 - i / 10) * TAU) > 0.3;
      ctx.fillStyle = on ? m("#FFFFFF") : "rgba(255,255,255,0.25)";
      ctx.beginPath();
      ctx.arc(px, y + h - 4, 1.8, 0, TAU);
      ctx.fill();
    }
  };
}

// Rara: descarga eléctrica amarilla que cambia de forma.
function fDescargaElectrica(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, w, [m("#141828"), m("#2A2E4A"), m("#141828")]);
    ctx.fillRect(x, y, w, h);
    const forma = Math.floor(t * 6) % 6;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.shadowColor = m("#FFE14D");
    ctx.shadowBlur = 10;
    rayo(ctx, x - 4, y + h / 2, x + w + 4, y + h / 2, h * 0.36, forma, Math.max(6, Math.round(w / 22)));
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = m("#F6C744");
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = m("#FFFFFF");
    ctx.stroke();
    ctx.restore();
  };
}

// Rara: el latido de Tei, un electrocardiograma que avanza hasta un corazón que late en la punta.
function fLatido(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, w, [m("#2A0610"), m("#5A0E20")]);
    ctx.fillRect(x, y, w, h);
    const periodo = 90, mid = y + h / 2;
    ctx.save();
    ctx.strokeStyle = m("#FF4A6A");
    ctx.shadowColor = m("#FF4A6A");
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let px = 0; px <= w; px += 2) {
      const u = (((px - t * periodo) % periodo) + periodo) % periodo / periodo;
      let o = 0;
      if (u > 0.4 && u < 0.45) o = -(u - 0.4) / 0.05;
      else if (u >= 0.45 && u < 0.52) o = -1 + ((u - 0.45) / 0.07) * 1.8;
      else if (u >= 0.52 && u < 0.58) o = 0.8 - ((u - 0.52) / 0.06) * 0.8;
      px ? ctx.lineTo(x + px, mid + o * h * 0.4) : ctx.moveTo(x + px, mid + o * h * 0.4);
    }
    ctx.stroke();
    ctx.restore();
    const s = 9 + 2 * Math.max(0, Math.sin(t * TAU * 2));
    const hx = x + w - 14, hy = mid;
    ctx.beginPath();
    ctx.moveTo(hx, hy + s * 0.55);
    ctx.bezierCurveTo(hx - s, hy - s * 0.1, hx - s * 0.6, hy - s * 0.9, hx, hy - s * 0.35);
    ctx.bezierCurveTo(hx + s * 0.6, hy - s * 0.9, hx + s, hy - s * 0.1, hx, hy + s * 0.55);
    ctx.fillStyle = m("#FF4A6A");
    ctx.fill();
  };
}

// Legendaria: oro con flores de cerezo y un brillo que la recorre.
function fOroYCerezo(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, m("#FFF1B0"));
    g.addColorStop(0.45, m("#F5C542"));
    g.addColorStop(1, m("#8A6512"));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    for (let k = 0, px = x + 18; px < x + w; k++, px += 46) flor(ctx, px, y + h / 2, 11, (t + k * 0.1) * (TAU / 5), k % 2 ? m(ROSA) : m(ROSA_CLARO), m("#F5C542"));
    barrido(ctx, t, x, y, w, h, 0.8);
  };
}

// Mítica: franjas con los colores del elenco que avanzan, con pétalos blancos y un brillo.
function fCintaDelElenco(m: Recolor = igual, lista = ELENCO): BarPaint {
  return (ctx, t, x, y, w, h) => {
    const n = lista.length, paso = 34, L = n * paso;
    for (let px = x - L - paso; px < x + w + paso; px += paso) {
      const k = Math.round((px - x + L * 10) / paso);
      ctx.fillStyle = lista[((k % n) + n) % n]!;
      const sx = px + t * L;
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + paso, y + h);
      ctx.lineTo(sx + paso + h * 0.5, y);
      ctx.lineTo(sx + h * 0.5, y);
      ctx.fill();
    }
    const L2 = w + 40, np = Math.max(5, Math.round(L2 / 60));
    for (let k = 0; k < np; k++) {
      const px = x - 20 + (((k / np) * L2 + t * L2) % L2);
      petalo(ctx, px, y + h / 2 + Math.sin((t + k * 0.3) * TAU) * 6, 5, (t * 2 + k * 0.3) * TAU, rgba(m("#FFFFFF"), 0.9));
    }
    barrido(ctx, t, x, y, w, h, 0.6);
  };
}

// ── Verano ──
// Común: sandía con su cáscara verde y pepitas.
function fBarraDeSandia(m: Recolor = igual): BarPaint {
  return (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = m("#FF4A5A");
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = m("#FFE6E0");
    ctx.fillRect(x, y + h * 0.72, w, h * 0.08);
    ctx.fillStyle = m("#3FA34D");
    ctx.fillRect(x, y + h * 0.8, w, h * 0.2);
    ctx.fillStyle = m("#1A0E0A");
    for (let k = 0, px = x + 10; px < x + w - 4; k++, px += 22) {
      ctx.save();
      ctx.translate(px, y + h * (k % 2 ? 0.28 : 0.5));
      ctx.rotate(k % 2 ? 0.4 : -0.4);
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.2, 3.6, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  };
}

// Común: toalla a rayas.
function fToallaARayas(m: Recolor = igual): BarPaint {
  return (ctx, _t, x, y, w, h) => {
    const cols = [m("#1E9FD9"), m("#FFFFFF"), m("#FF5F7A"), m("#FFFFFF"), m("#FFD23F"), m("#FFFFFF")];
    for (let k = 0, px = x; px < x + w; k++, px += 14) {
      ctx.fillStyle = cols[k % cols.length]!;
      ctx.fillRect(px, y, 14, h);
    }
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(x, y + h - 4, w, 4);
  };
}

// Rara: el mar encima y la arena abajo, con una línea de espuma.
function fArenaYMar(m: Recolor = igual): BarPaint {
  return (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, w, [m("#0E6FB0"), m("#1E9FD9"), m("#7FD6F5")]);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = m("#F2D9A0");
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    for (let px = 0; px <= w; px += 4) ctx.lineTo(x + px, y + h * (0.58 + 0.08 * Math.sin(px / 18)));
    ctx.lineTo(x + w, y + h);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= w; px += 4) {
      const py = y + h * (0.58 + 0.08 * Math.sin(px / 18)) - 1;
      px ? ctx.lineTo(x + px, py) : ctx.moveTo(x + px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(160,110,50,0.5)";
    for (let k = 0; k < w / 6; k++) ctx.fillRect(x + rnd(k) * w, y + h * (0.72 + rnd(k + 300) * 0.24), 1.5, 1.5);
  };
}

// Rara: paleta de hielo de fresa, mango y menta, con su brillo.
function fPaletaDeHielo(m: Recolor = igual): BarPaint {
  return (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 120), [m("#FF7AA8"), m("#FFB36B"), m("#FFE17A"), m("#9FE8C8")]);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    roundRect(ctx, x + 8, y + 4, Math.max(0, w - 16), 5, 2.5);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    for (let k = 0, px = x + 20; px < x + w; k++, px += 40) {
      ctx.beginPath();
      ctx.arc(px, y + h * 0.66, 2.5, 0, TAU);
      ctx.fill();
    }
  };
}

// Épica: olas que corren por la barra.
function fOleaje(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    ctx.fillStyle = m("#0E4A8C");
    ctx.fillRect(x, y, w, h);
    const capa = (nivel: number, amp: number, largo: number, vel: number, color: string, espuma: boolean) => {
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      for (let px = 0; px <= w; px += 3) ctx.lineTo(x + px, y + h * nivel + amp * Math.sin(px / largo - t * TAU * vel));
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (espuma) {
        ctx.beginPath();
        for (let px = 0; px <= w; px += 3) {
          const py = y + h * nivel + amp * Math.sin(px / largo - t * TAU * vel);
          px ? ctx.lineTo(x + px, py) : ctx.moveTo(x + px, py);
        }
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    };
    capa(0.3, 3, 14, 1, m("#1E9FD9"), false);
    capa(0.55, 3, 10, 2, m("#4FC0EA"), false);
    capa(0.78, 2.5, 8, 3, m("#9FE4FF"), true);
  };
}

// Épica: una bengala en la punta de la barra que suelta chispas doradas.
function fBengala(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, w, [m("#1A1030"), m("#3A1E50"), m("#7A3A1E")]);
    ctx.fillRect(x, y, w, h);
    const tx = x + w - 10, ty = y + h / 2;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 26; k++) {
      const f = (t * 3 + rnd(k)) % 1, ang = Math.PI * 0.5 + rnd(k + 20) * Math.PI;
      const r = 6 + f * 46;
      const px = tx + Math.cos(ang) * r, py = ty + Math.sin(ang) * r * 0.5;
      ctx.strokeStyle = rgba(k % 3 ? m("#FFD23F") : m("#FFFFFF"), 1 - f);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - Math.cos(ang) * 6, py - Math.sin(ang) * 3);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(tx, ty, 1, tx, ty, 16);
    g.addColorStop(0, "rgba(255,255,240,1)");
    g.addColorStop(1, "rgba(255,200,60,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(tx, ty, 16, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(255,210,63,0.35)";
    for (let k = 0; k < w / 30; k++) ctx.fillRect(x + rnd(k + 500) * (w - 30), y + rnd(k + 700) * h, 1.5, 1.5);
  };
}

// Legendaria: cielo de noche con fuegos artificiales que estallan a lo largo de la barra.
function fNocheDeFuegos(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, w, [m("#05061A"), m("#1A1440"), m("#2E1E5A")]);
    ctx.fillRect(x, y, w, h);
    const cols = [m("#FF5F7A"), m("#5FD3FF"), m("#F5C542"), m("#7FE08A"), m("#C77DFF")];
    const n = Math.max(2, Math.round(w / 90));
    for (let k = 0; k < n; k++) {
      estallido(ctx, x + ((k + 0.5) / n) * w, y + h / 2, 16, (t * 2 + rnd(k)) % 1, cols[k % cols.length]!, 10);
    }
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    for (let k = 0; k < w / 25; k++) ctx.fillRect(x + rnd(k + 900) * w, y + rnd(k + 990) * h, 1.2, 1.2);
  };
}

// Mítica: atardecer que va cambiando de color, con destellos de mar y un brillo.
function fAtardecer(m: Recolor = igual): BarPaint {
  return (ctx, t, x, y, w, h) => {
    const fases = [m("#FF5F7A"), m("#FF9F1C"), m("#FFD23F"), m("#C77DFF"), m("#5FD3FF")];
    const n = fases.length, total = W - 40 - 290;
    const g = ctx.createLinearGradient(x - t * total, 0, x - t * total + total * 2, 0);
    for (let k = 0; k <= n * 2; k++) g.addColorStop(k / (n * 2), fases[k % n]!);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < w / 22; k++) {
      const a = Math.max(0, Math.sin((t * 2 + rnd(k)) * TAU));
      ctx.fillStyle = `rgba(255,250,220,${0.8 * a})`;
      ctx.fillRect(x + rnd(k + 40) * w - 5 * a, y + h * (0.55 + rnd(k + 80) * 0.35), 10 * a, 1.6);
    }
    ctx.restore();
    barrido(ctx, t, x, y, w, h, 0.55);
  };
}

export const BARRAS_T3: Record<string, BarPaint> = {
  // ── Temporada 3 ──
  // Común: viga lacada de torii, con la franja negra arriba y remaches dorados.
  "barra-de-laca": fBarraDeLaca(),
  // Rara: trenza dorada sobre paño azul marino.
  "trenza-dorada": fTrenzaDorada(),
  // Épica: rosa de cerezo con pétalos que el viento lleva hacia adelante.
  "petalos-al-viento": fPetalosAlViento(),
  // Épica: escenario de noche con haces de colores que barren la barra.
  "luces-de-escenario": fLucesDeEscenario(),
  // Rara: descarga eléctrica amarilla que cambia de forma.
  "descarga-electrica": fDescargaElectrica(),
  // Rara: el latido de Tei, un electrocardiograma que avanza hasta un corazón que late en la punta.
  "latido": fLatido(),
  // Legendaria: oro con flores de cerezo y un brillo que la recorre.
  "oro-y-cerezo": fOroYCerezo(),
  // Mítica: franjas con los colores del elenco que avanzan, con pétalos blancos y un brillo.
  "cinta-del-elenco": fCintaDelElenco(),

  // ── Verano ──
  // Común: sandía con su cáscara verde y pepitas.
  "barra-de-sandia": fBarraDeSandia(),
  // Común: toalla a rayas.
  "toalla-a-rayas": fToallaARayas(),
  // Rara: el mar encima y la arena abajo, con una línea de espuma.
  "arena-y-mar": fArenaYMar(),
  // Rara: paleta de hielo de fresa, mango y menta, con su brillo.
  "paleta-de-hielo": fPaletaDeHielo(),
  // Épica: olas que corren por la barra.
  "oleaje": fOleaje(),
  // Épica: una bengala en la punta de la barra que suelta chispas doradas.
  "bengala": fBengala(),
  // Legendaria: cielo de noche con fuegos artificiales que estallan a lo largo de la barra.
  "noche-de-fuegos": fNocheDeFuegos(),
  // Mítica: atardecer que va cambiando de color, con destellos de mar y un brillo.
  "atardecer": fAtardecer(),
};

// ───────────────────────── variantes ─────────────────────────
// Los mismos diseños con otra paleta (GyroP, 11 dic. 2026: «puedes diseñar más variantes de los que ya hiciste?»).
// La tabla cambia los colores del original; lo que no está en la tabla queda igual.

const PLATA = ["#5A5E6A", "#C9CED6", "#FFFFFF", "#C9CED6", "#5A5E6A"];
const CARMESI = ["#5A0E14", "#D9342B", "#FF8A7A", "#D9342B", "#5A0E14"];
/** Colores del Coro: Defoko, Momo, Tei, Ruko, Rei, GUMI, Gakupo y Teto. */
const CORO = ["#8A5CC7", "#F4A0B8", "#C9CED6", "#5B8CFF", "#FF7A2F", "#7FCB4B", "#8E5BD8", "#E0383E"];
const ORO_Y_ROSA = ["#F5C542", "#FFF1B0", "#FF8AB0", "#FFD1E0", "#FFFFFF", "#FFC83D"];
const PLATEADO = { "#FFF1B0": "#FFFFFF", "#F5C542": "#C9CED6", "#8A6512": "#5A5E6A", "#7A5A10": "#3A3E4A" };

export const BORDES_T3_VARIANTES: Record<string, Paint> = {
  // Temporada 3.
  "laca-negra": fLacaDeTorii(recolor({ "#B0261E": "#0E0A0C", "#D9342B": "#1E1A1E", "#E8503F": "#3A3438", "#1A0C0A": "#B0261E", "#4A2A22": "#E8503F" })),
  "laca-de-noche": fLacaDeTorii(recolor({ "#B0261E": "#141A4A", "#D9342B": "#24307A", "#E8503F": "#3D4FB0", "#1A0C0A": "#0A0A1A", "#4A2A22": "#3D4FB0", "#5A3A08": "#3A3E4A" }), PLATA),
  "trenza-de-plata": fTrenzaDeOficial(recolor({ "#141A3A": "#3A0A10", ...PLATEADO }), PLATA),
  "trenza-carmesi": fTrenzaDeOficial(recolor({ "#141A3A": "#5A0E14" })),
  "cerezos-de-noche": fMilCerezos(recolor({ "#4A2A1E": "#1A1A2E", "#6E4030": "#2E2E4A", "#FF8AB0": "#E8EEFF", "#FFD1E0": "#B8C8FF", "#F5C542": "#FFF6C2" })),
  "ciruelo-rojo": fMilCerezos(recolor({ "#4A2A1E": "#2A1410", "#6E4030": "#4A2418", "#FF8AB0": "#E0383E", "#FFD1E0": "#FF9AA8" })),
  "focos-utau": fFocosDeEscenario(recolor({ "#39C5BB": "#E0383E", "#E285B2": "#8A5CC7", "#F5C542": "#F4A0B8" })),
  "focos-de-gumi": fFocosDeEscenario(recolor({ "#39C5BB": "#7FCB4B", "#E285B2": "#FF9F1C", "#F5C542": "#7FE0F0" })),
  "tormenta-azul": fTormenta(recolor({ "#F6C744": "#5B8CFF", "#FFE14D": "#9FC0FF" })),
  "tormenta-naranja": fTormenta(recolor({ "#F6C744": "#FF7A2F", "#FFE14D": "#FFB07A" })),
  "tormenta-violeta": fTormenta(recolor({ "#F6C744": "#B36BFF", "#FFE14D": "#D9B0FF", "#141828": "#140A22" })),
  "candado-negro": fCandadoDeTei(recolor({ "#7A1426": "#1A1A22", "#FF4A6A": "#8A5CC7", "#9A1430": "#2A1A3A" })),
  "candado-rosa": fCandadoDeTei(recolor({ "#7A1426": "#E285B2", "#FF4A6A": "#FFD1E0", "#9A1430": "#E285B2", "#2A0610": "#7A1E3E" })),
  "cerezo-plateado": fCerezoDorado(recolor({ "#FF8AB0": "#F4F6FF", "#FFD1E0": "#C9D6FF", "#F5C542": "#9FB4FF" }), PLATA),
  "cerezo-carmesi": fCerezoDorado(igual, CARMESI),
  "petalos-del-coro": fPetalosDelElenco(igual, CORO),
  "petalos-de-oro": fPetalosDelElenco(igual, ORO_Y_ROSA),
  // Verano.
  "toalla-tropical": fToallaDePlaya(recolor({ "#1E9FD9": "#3FA34D", "#FF5F7A": "#FF9F1C", "#FFFFFF": "#FFE17A" })),
  "toalla-rosa": fToallaDePlaya(recolor({ "#1E9FD9": "#FF8AB0", "#FF5F7A": "#B36BFF" })),
  "conchas-de-nacar": fConchasYEstrellas(recolor({
    "#D9B26E": "#C8C4D8", "#F2D9A0": "#F4F2FA", "#E3C07E": "#DCD8EC", "#E8642C": "#8E5BD8", "#FF9A4A": "#C9A0FF",
    "#FFB7A0": "#E0E8FF", "#FFE6D6": "#FFFFFF", "#C9735E": "#9AA4C8", "#E89A84": "#C8D0F0",
  })),
  "arena-negra": fConchasYEstrellas(recolor({ "#D9B26E": "#2A2A30", "#F2D9A0": "#4A4A52", "#E3C07E": "#3A3A42" })),
  "gotas-de-chocolate": fGotasDeHelado(recolor({ "#FF9EC1": "#6B3A1E", "#9FE8C8": "#C98A4E" })),
  "gotas-de-moras": fGotasDeHelado(recolor({ "#FF9EC1": "#8E5BD8", "#9FE8C8": "#5B8CFF", "#FFF2C2": "#E285B2" })),
  "sol-de-fresa": fSolDeVerano(recolor({ "#FF9F1C": "#FF5F7A", "#FFD23F": "#FFB7D0", "#FF6B3D": "#E0383E", "#FFB23F": "#FF8AB0", "#FFF6C2": "#FFFFFF", "#FFC21F": "#FF8AB0" })),
  "olas-del-atardecer": fOlasDelMar(recolor({ "#0E4A8C": "#7A1E4A", "#1E9FD9": "#FF5F7A", "#7FD6F5": "#FFB36B" })),
  "olas-tropicales": fOlasDelMar(recolor({ "#0E4A8C": "#0E6A5A", "#1E9FD9": "#1EC9A9", "#7FD6F5": "#9FFFE0" })),
  "olas-de-noche": fOlasDelMar(recolor({ "#0E4A8C": "#05061A", "#1E9FD9": "#1A1440", "#7FD6F5": "#5A6AC8" })),
  "farolillos-azules": fFarolillos(recolor({ "#E0383E": "#3D6BFF", "#FF9F1C": "#5FD3FF", "#F5C542": "#9FB4FF" })),
  "farolillos-de-colores": fFarolillos(recolor({ "#E0383E": "#E285B2", "#FF9F1C": "#7FCB4B", "#F5C542": "#B36BFF" })),
  "fuegos-dorados": fFuegosDeVerano(recolor({ "#FF5F7A": "#F5C542", "#5FD3FF": "#FFF1B0", "#7FE08A": "#FFD23F", "#C77DFF": "#FFFFFF", "#FF9F1C": "#FFB23F" })),
  "fuegos-de-sakura": fFuegosDeVerano(recolor({ "#F5C542": "#FF8AB0", "#FF5F7A": "#FFD1E0", "#5FD3FF": "#FF5F7A", "#7FE08A": "#FFFFFF", "#C77DFF": "#E285B2", "#FF9F1C": "#FF8AB0" })),
  "noche-tropical": fAtardecerTropical(recolor({ "#FF5F7A": "#3D3AB0", "#FF9F1C": "#5B8CFF", "#FFD23F": "#C9D6FF", "#C77DFF": "#8E5BD8", "#5FD3FF": "#39C5BB" })),
};

export const BARRAS_T3_VARIANTES: Record<string, BarPaint> = {
  // Temporada 3.
  "viga-negra": fBarraDeLaca(recolor({ "#E8503F": "#3A3438", "#D9342B": "#1E1A1E", "#8A1A14": "#0E0A0C", "#1A0C0A": "#B0261E" })),
  "cordon-de-plata": fTrenzaDorada(recolor({ "#141A3A": "#3A0A10", ...PLATEADO })),
  "cordon-carmesi": fTrenzaDorada(recolor({ "#141A3A": "#5A0E14" })),
  "descarga-azul": fDescargaElectrica(recolor({ "#F6C744": "#5B8CFF", "#FFE14D": "#9FC0FF" })),
  "descarga-naranja": fDescargaElectrica(recolor({ "#F6C744": "#FF7A2F", "#FFE14D": "#FFB07A" })),
  "latido-violeta": fLatido(recolor({ "#2A0610": "#140A2A", "#5A0E20": "#2E1450", "#FF4A6A": "#B36BFF" })),
  "latido-de-hielo": fLatido(recolor({ "#2A0610": "#06142A", "#5A0E20": "#0E2A5A", "#FF4A6A": "#5FD3FF" })),
  "petalos-de-noche": fPetalosAlViento(recolor({ "#7A1E3E": "#0A0C2A", "#D94A7A": "#24307A", "#FF8AB0": "#9FB4FF", "#FFD1E0": "#E8EEFF" })),
  "petalos-de-ciruelo": fPetalosAlViento(recolor({ "#7A1E3E": "#3A0A10", "#D94A7A": "#B0261E", "#FF8AB0": "#E0383E", "#FFD1E0": "#FF9AA8" })),
  "luces-utau": fLucesDeEscenario(recolor({ "#39C5BB": "#E0383E", "#E285B2": "#8A5CC7", "#F5C542": "#F4A0B8" })),
  "luces-de-gumi": fLucesDeEscenario(recolor({ "#39C5BB": "#7FCB4B", "#E285B2": "#FF9F1C", "#F5C542": "#7FE0F0", "#4A2A6A": "#1E4A2A", "#160C26": "#0A1A0E" })),
  "plata-y-cerezo": fOroYCerezo(recolor(PLATEADO)),
  "cinta-del-coro": fCintaDelElenco(igual, CORO),
  // Verano.
  "sandia-amarilla": fBarraDeSandia(recolor({ "#FF4A5A": "#FFD23F" })),
  "barra-de-melon": fBarraDeSandia(recolor({ "#FF4A5A": "#FF9F5A", "#3FA34D": "#C9D67A", "#1A0E0A": "#E8C890", "#FFE6E0": "#FFE6C2" })),
  "rayas-tropicales": fToallaARayas(recolor({ "#1E9FD9": "#3FA34D", "#FF5F7A": "#FF9F1C", "#FFD23F": "#FF5F7A" })),
  "arena-al-atardecer": fArenaYMar(recolor({ "#0E6FB0": "#7A1E4A", "#1E9FD9": "#FF5F7A", "#7FD6F5": "#FFB36B", "#F2D9A0": "#E8B07A" })),
  "paleta-de-uva": fPaletaDeHielo(recolor({ "#FF7AA8": "#8E5BD8", "#FFB36B": "#B36BFF", "#FFE17A": "#E285B2", "#9FE8C8": "#5FD3FF" })),
  "paleta-de-limon": fPaletaDeHielo(recolor({ "#FF7AA8": "#FFE17A", "#FFB36B": "#D9F07A", "#FFE17A": "#9FE8C8", "#9FE8C8": "#5FE0B0" })),
  "oleaje-tropical": fOleaje(recolor({ "#0E4A8C": "#0E6A5A", "#1E9FD9": "#1EC9A9", "#4FC0EA": "#5FE0C0", "#9FE4FF": "#C8FFF0" })),
  "oleaje-al-atardecer": fOleaje(recolor({ "#0E4A8C": "#7A1E4A", "#1E9FD9": "#E0385A", "#4FC0EA": "#FF7A5A", "#9FE4FF": "#FFC08A" })),
  "bengala-azul": fBengala(recolor({ "#FFD23F": "#5FD3FF", "#7A3A1E": "#1E3A7A" })),
  "bengala-rosa": fBengala(recolor({ "#FFD23F": "#FF8AB0", "#7A3A1E": "#7A1E4A" })),
  "noche-dorada": fNocheDeFuegos(recolor({ "#FF5F7A": "#F5C542", "#5FD3FF": "#FFF1B0", "#7FE08A": "#FFD23F", "#C77DFF": "#FFFFFF" })),
  amanecer: fAtardecer(recolor({ "#FF5F7A": "#FFB7D0", "#FF9F1C": "#FFE6C2", "#FFD23F": "#9FE4FF", "#C77DFF": "#C9B0FF", "#5FD3FF": "#FFFFFF" })),
};

Object.assign(BORDES_T3, BORDES_T3_VARIANTES);
Object.assign(BARRAS_T3, BARRAS_T3_VARIANTES);
