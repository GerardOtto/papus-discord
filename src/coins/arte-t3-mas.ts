// Más bordes y barras de XP para la próxima temporada (propuesta, 11 dic. 2026; GyroP: «genera marcos y barras de exp
// acorde a la temática de las tarjetas de verano, recuerda que la siguiente temporada es Senbonzakura, los personajes
// nuevos y verano»). Diseños propios (no cambios de paleta): los objetos de las tarjetas de verano, motivos japoneses
// de Senbonzakura y un objeto por personaje nuevo. Dibujados con código, sin renders. t = fase (0 a 1), bucle cerrado.
import type { SKRSContext2D } from "@napi-rs/canvas";
import { CARD_H, CARD_W, gradient, roundRect } from "../levels/card";
import { cardPath, perimetro, rgba, type BarPaint, type Paint } from "./arte-t2";
import { barrido, enContorno, estrella, flor, ORO, petalo, rnd, ROSA, ROSA_CLARO } from "./arte-t3";

const TAU = Math.PI * 2;
const W = CARD_W, H = CARD_H;
const ESQUINAS = [[36, 36], [W - 36, 36], [36, H - 36], [W - 36, H - 36]] as const;

/** Ángulo de la tangente del contorno (sentido del reloj) en un punto con normal (nx, ny) hacia adentro. */
const tangente = (nx: number, ny: number) => Math.atan2(-nx, ny);

/** Dibuja `dibujo` en coordenadas locales: x a lo largo del borde, +y hacia adentro de la tarjeta. */
function local(ctx: SKRSContext2D, x: number, y: number, ang: number, dibujo: () => void) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  dibujo();
  ctx.restore();
}

/** Línea de fondo del marco. */
function base(ctx: SKRSContext2D, color: string, ancho: number, inset = 8, r = 21) {
  ctx.save();
  cardPath(ctx, inset, r);
  ctx.lineWidth = ancho;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

// ───────────────────────── objetos ─────────────────────────

/** Atún de perfil mirando a +x, de largo `l`. */
export function atun(ctx: SKRSContext2D, l: number, cola = 0) {
  const h = l * 0.3;
  ctx.beginPath();
  ctx.moveTo(l * 0.5, 0);
  ctx.bezierCurveTo(l * 0.3, -h, -l * 0.25, -h * 0.9, -l * 0.38, 0);
  ctx.bezierCurveTo(-l * 0.25, h * 0.9, l * 0.3, h, l * 0.5, 0);
  const g = ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, "#1E3A6E");
  g.addColorStop(0.45, "#5A7AB0");
  g.addColorStop(0.6, "#C9D6E8");
  g.addColorStop(1, "#F2F6FA");
  ctx.fillStyle = g;
  ctx.fill();
  // Cola en media luna.
  ctx.save();
  ctx.translate(-l * 0.38, 0);
  ctx.rotate(cola);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-l * 0.1, -h * 0.4, -l * 0.18, -h * 1.1);
  ctx.quadraticCurveTo(-l * 0.1, 0, -l * 0.18, h * 1.1);
  ctx.quadraticCurveTo(-l * 0.1, h * 0.4, 0, 0);
  ctx.fillStyle = "#1E3A6E";
  ctx.fill();
  ctx.restore();
  // Aletas amarillas y ojo.
  ctx.fillStyle = "#F5C542";
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.moveTo(-l * 0.1 - k * l * 0.06, -h * 0.62);
    ctx.lineTo(-l * 0.13 - k * l * 0.06, -h * 0.85);
    ctx.lineTo(-l * 0.16 - k * l * 0.06, -h * 0.55);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(l * 0.33, -h * 0.15, l * 0.035, 0, TAU);
  ctx.fillStyle = "#0A0E1A";
  ctx.fill();
}

/** Baguette a lo largo de x, de largo `l`. */
export function baguette(ctx: SKRSContext2D, l: number) {
  const h = l * 0.17;
  ctx.beginPath();
  ctx.ellipse(0, 0, l / 2, h, 0, 0, TAU);
  const g = ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, "#F2C27A");
  g.addColorStop(0.5, "#D9933E");
  g.addColorStop(1, "#8A5A20");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "#FBE6B8";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(k * l * 0.17 - l * 0.05, h * 0.35);
    ctx.lineTo(k * l * 0.17 + l * 0.05, -h * 0.35);
    ctx.stroke();
  }
}

/** Brocheta de dango (rosa, blanco y verde) a lo largo de x. */
export function dango(ctx: SKRSContext2D, r: number) {
  ctx.strokeStyle = "#C9A26A";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-r * 4, 0);
  ctx.lineTo(r * 4.2, 0);
  ctx.stroke();
  ["#9FD67A", "#FFF8EC", "#FFA8C4"].forEach((c, k) => {
    ctx.beginPath();
    ctx.arc((k - 1) * r * 2.05, 0, r, 0, TAU);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((k - 1) * r * 2.05 - r * 0.3, -r * 0.35, r * 0.25, 0, TAU);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fill();
  });
}

/** Puerro a lo largo de x: blanco a la izquierda, hojas verdes a la derecha. */
export function puerro(ctx: SKRSContext2D, l: number) {
  const h = 5;
  const g = ctx.createLinearGradient(-l / 2, 0, l / 2, 0);
  g.addColorStop(0, "#FFFFFF");
  g.addColorStop(0.45, "#E8F5D0");
  g.addColorStop(0.6, "#7FCB4B");
  g.addColorStop(1, "#2E7A2E");
  ctx.fillStyle = g;
  roundRect(ctx, -l / 2, -h, l * 0.62, h * 2, h);
  ctx.fill();
  // Hojas abiertas.
  ctx.fillStyle = "#3FA34D";
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(l * 0.08, -h * 0.6 * sg);
    ctx.quadraticCurveTo(l * 0.3, -h * 2.2 * sg, l / 2, -h * 1.6 * sg);
    ctx.quadraticCurveTo(l * 0.3, -h * 0.8 * sg, l * 0.08, h * 0.4 * sg);
    ctx.fill();
  }
  // Raíces.
  ctx.strokeStyle = "#E8D9B8";
  ctx.lineWidth = 1;
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(-l / 2, k * 2);
    ctx.lineTo(-l / 2 - 5, k * 3);
    ctx.stroke();
  }
}

/** Pollito redondo mirando a +x; `salto` lo levanta. */
export function pollito(ctx: SKRSContext2D, r: number, salto: number) {
  ctx.save();
  ctx.translate(0, -salto);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = "#FFE14D";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r * 0.55, -r * 0.7, r * 0.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1A1A1A";
  ctx.beginPath();
  ctx.arc(r * 0.75, -r * 0.85, r * 0.12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#FF9F1C";
  ctx.beginPath();
  ctx.moveTo(r * 1.05, -r * 0.75);
  ctx.lineTo(r * 1.45, -r * 0.62);
  ctx.lineTo(r * 1.05, -r * 0.5);
  ctx.fill();
  ctx.fillStyle = "#F5C542";
  ctx.beginPath();
  ctx.ellipse(-r * 0.2, -r * 0.05, r * 0.5, r * 0.3, -0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Uchiwa (abanico redondo) con el mango hacia +y. */
export function uchiwa(ctx: SKRSContext2D, r: number, c1: string, c2: string) {
  ctx.fillStyle = "#8A5A20";
  ctx.fillRect(-2.5, r * 0.6, 5, r * 1.1);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = c1;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = c2;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(0, r * 0.95, r * (0.45 + k * 0.32), Math.PI, TAU);
    ctx.lineWidth = r * 0.12;
    ctx.strokeStyle = c2;
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(60,30,10,0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  flor(ctx, -r * 0.3, -r * 0.3, r * 0.45, 0.3, "#FFFFFF");
}

/** Corona dorada de puntas. */
export function corona(ctx: SKRSContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(-s, s * 0.5);
  ctx.lineTo(-s, -s * 0.2);
  ctx.lineTo(-s * 0.55, s * 0.15);
  ctx.lineTo(0, -s * 0.6);
  ctx.lineTo(s * 0.55, s * 0.15);
  ctx.lineTo(s, -s * 0.2);
  ctx.lineTo(s, s * 0.5);
  ctx.closePath();
  ctx.fillStyle = gradient(ctx, -s, 0, s * 2, ORO);
  ctx.fill();
  ctx.strokeStyle = "#7A5A10";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  for (const [x, y, c] of [[0, -s * 0.6, "#E0383E"], [-s, -s * 0.2, "#39C5BB"], [s, -s * 0.2, "#39C5BB"], [0, s * 0.2, "#3D6BFF"]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, s * 0.13, 0, TAU);
    ctx.fillStyle = c;
    ctx.fill();
  }
}

/** Durazno con hoja. */
export function durazno(ctx: SKRSContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.95);
  ctx.bezierCurveTo(-r * 1.25, r * 0.7, -r * 1.05, -r * 1.0, 0, -r * 0.65);
  ctx.bezierCurveTo(r * 1.05, -r * 1.0, r * 1.25, r * 0.7, 0, r * 0.95);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.2, 1, 0, 0, r * 1.2);
  g.addColorStop(0, "#FFE6D0");
  g.addColorStop(0.5, "#FFB0A0");
  g.addColorStop(1, "#F07A8A");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(200,80,100,0.5)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.6);
  ctx.quadraticCurveTo(r * 0.2, 0, 0, r * 0.85);
  ctx.stroke();
  ctx.fillStyle = "#5FAE4A";
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.7);
  ctx.quadraticCurveTo(r * 0.5, -r * 1.3, r * 0.95, -r * 1.0);
  ctx.quadraticCurveTo(r * 0.5, -r * 0.6, 0, -r * 0.7);
  ctx.fill();
}

/** Zanahoria a lo largo de x (punta en +x). */
export function zanahoria(ctx: SKRSContext2D, l: number) {
  const h = l * 0.16;
  ctx.beginPath();
  ctx.moveTo(-l * 0.32, -h);
  ctx.quadraticCurveTo(l * 0.1, -h * 0.9, l * 0.5, 0);
  ctx.quadraticCurveTo(l * 0.1, h * 0.9, -l * 0.32, h);
  ctx.closePath();
  ctx.fillStyle = gradient(ctx, -l * 0.3, 0, l * 0.8, ["#FF8A1C", "#FF9F3A", "#E8701A"]);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,60,10,0.6)";
  ctx.lineWidth = 1;
  for (let k = 0; k < 4; k++) {
    const x = -l * 0.2 + k * l * 0.15;
    ctx.beginPath();
    ctx.moveTo(x, -h * (0.7 - k * 0.12));
    ctx.lineTo(x + 3, -h * (0.2 - k * 0.04));
    ctx.stroke();
  }
  ctx.fillStyle = "#3FA34D";
  for (const a of [-0.6, 0, 0.6]) {
    ctx.save();
    ctx.translate(-l * 0.32, 0);
    ctx.rotate(Math.PI + a);
    ctx.beginPath();
    ctx.ellipse(l * 0.14, 0, l * 0.15, h * 0.4, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

/** Berenjena a lo largo de x (cáliz en -x). */
export function berenjena(ctx: SKRSContext2D, l: number) {
  const h = l * 0.22;
  ctx.beginPath();
  ctx.moveTo(-l * 0.3, 0);
  ctx.bezierCurveTo(-l * 0.3, -h * 0.8, l * 0.1, -h * 1.2, l * 0.45, -h * 0.2);
  ctx.bezierCurveTo(l * 0.55, h * 0.5, l * 0.1, h * 1.1, -l * 0.3, h * 0.6);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -h, 0, h);
  g.addColorStop(0, "#8E5BD8");
  g.addColorStop(0.5, "#4A2A7A");
  g.addColorStop(1, "#24123E");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(l * 0.1, -h * 0.45, l * 0.15, h * 0.12, -0.2, 0, TAU);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fill();
  ctx.fillStyle = "#3FA34D";
  ctx.beginPath();
  ctx.moveTo(-l * 0.42, 0);
  ctx.lineTo(-l * 0.22, -h * 0.75);
  ctx.lineTo(-l * 0.16, -h * 0.1);
  ctx.lineTo(-l * 0.12, h * 0.7);
  ctx.lineTo(-l * 0.25, h * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-l * 0.52, -2, l * 0.12, 4);
}

/** Nota musical (corchea). */
export function nota(ctx: SKRSContext2D, s: number) {
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.55, s * 0.4, -0.4, 0, TAU);
  ctx.fill();
  ctx.fillRect(s * 0.42, -s * 1.8, s * 0.16, s * 1.8);
  ctx.beginPath();
  ctx.moveTo(s * 0.58, -s * 1.8);
  ctx.quadraticCurveTo(s * 1.2, -s * 1.3, s * 1.0, -s * 0.8);
  ctx.quadraticCurveTo(s * 1.0, -s * 1.3, s * 0.58, -s * 1.4);
  ctx.fill();
}

// ───────────────────────── patrones japoneses ─────────────────────────

/** Seigaiha (olas en escamas) dentro del rectángulo; `fase` desplaza el patrón en x (0 a 1, un módulo). */
export function seigaiha(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, c1: string, c2: string, fase = 0) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = c1;
  ctx.fillRect(x, y, w, h);
  for (let fila = -1, py = y - r; py < y + h + r; fila++, py += r * 0.5) {
    const off = (fila % 2 ? r : 0) + fase * r * 2;
    for (let px = x - r * 2 + (off % (r * 2)); px < x + w + r * 2; px += r * 2) {
      for (let k = 4; k >= 1; k--) {
        ctx.beginPath();
        ctx.arc(px, py + r, (r * k) / 4, Math.PI, TAU);
        ctx.fillStyle = k % 2 ? c2 : c1;
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Asanoha (hoja de cáñamo): estrellas de seis puntas en una rejilla de triángulos. */
export function asanoha(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, s: number, fondo: string, linea: string) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = fondo;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = linea;
  ctx.lineWidth = 1.1;
  const dy = s * Math.sqrt(3) / 2;
  for (let fila = -1, py = y - dy; py < y + h + dy; fila++, py += dy) {
    for (let px = x - s + (fila % 2 ? s / 2 : 0); px < x + w + s; px += s) {
      // Cada hexágono: centro con líneas a los seis vértices y a los puntos medios.
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(a) * s * 0.5, py + Math.sin(a) * s * 0.5);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** Banda de un patrón alrededor de la tarjeta: se dibuja el patrón en toda la tarjeta y se recorta a la banda. */
function banda(ctx: SKRSContext2D, ancho: number, dibujo: () => void, inset = 4, r = 24) {
  ctx.save();
  // ctx.roundRect directo (el roundRect de card.ts empieza un trazado nuevo y borraría el primer rectángulo).
  ctx.beginPath();
  ctx.roundRect(inset, inset, W - inset * 2, H - inset * 2, r);
  ctx.roundRect(inset + ancho, inset + ancho, W - (inset + ancho) * 2, H - (inset + ancho) * 2, Math.max(4, r - ancho));
  ctx.clip("evenodd");
  dibujo();
  ctx.restore();
}

// ───────────────────────── bordes ─────────────────────────

export const BORDES_T3_MAS: Record<string, Paint> = {
  // ── Verano: los objetos de las tarjetas ──
  // Común: puerros de Miku alrededor de la tarjeta.
  "puerros-de-miku": (ctx) => {
    base(ctx, "#1E5A3A", 6);
    for (const p of perimetro(64, 10)) local(ctx, p.x, p.y, tangente(p.nx, p.ny), () => puerro(ctx, 54));
  },
  // Rara: baguettes de Teto puestas de punta a punta.
  "baguettes-de-teto": (ctx) => {
    base(ctx, "#5A3410", 6);
    perimetro(78, 11).forEach((p, i) => local(ctx, p.x, p.y, tangente(p.nx, p.ny) + (i % 2 ? 0.06 : -0.06), () => baguette(ctx, 72)));
  },
  // Rara: brochetas de dango.
  "brochetas-de-dango": (ctx) => {
    base(ctx, "#6E4A2A", 3, 10, 19);
    perimetro(62, 11).forEach((p) => local(ctx, p.x, p.y, tangente(p.nx, p.ny), () => dango(ctx, 6.5)));
  },
  // Rara: pollitos que caminan dando saltitos por el borde de abajo y por el de arriba.
  pollitos: (ctx, t) => {
    base(ctx, "#F5C542", 3, 9, 20);
    // Una fila abajo hacia la derecha y otra arriba hacia la izquierda, siempre derechos; se desvanecen en las puntas.
    for (const [y, dir] of [[H - 13, 1], [26, -1]] as const) {
      const n = 9, largo = W - 80;
      for (let k = 0; k < n; k++) {
        // Cada pollito avanza un puesto por ciclo y todos saltan a la vez (así el bucle cierra).
        const f = ((k + t) / n) % 1, x = 40 + (dir > 0 ? f : 1 - f) * largo;
        const salto = Math.abs(Math.sin(t * 4 * Math.PI)) * 4;
        ctx.save();
        ctx.globalAlpha = Math.min(1, f * 8, (1 - f) * 8);
        ctx.translate(x, y);
        if (dir < 0) ctx.scale(-1, 1);
        pollito(ctx, 7, salto);
        ctx.restore();
      }
    }
  },
  // Épica: atunes gigantes que nadan alrededor de la tarjeta (el de Luka).
  "atunes-de-luka": (ctx, t) => {
    base(ctx, "rgba(30,90,160,0.85)", 10, 7, 22);
    // Burbujas que suben.
    ctx.fillStyle = "rgba(220,240,255,0.7)";
    for (let k = 0; k < 18; k++) {
      const p = enContorno(rnd(k), 10), f = (t * 2 + rnd(k + 20)) % 1;
      ctx.beginPath();
      ctx.arc(p.x + p.nx * f * 16, p.y + p.ny * f * 16, 1.5 + (k % 3), 0, TAU);
      ctx.fill();
    }
    for (let k = 0; k < 7; k++) {
      const p = enContorno(k / 7 + t / 7, 20);
      local(ctx, p.x, p.y, tangente(p.nx, p.ny), () => atun(ctx, 74, Math.sin((t * 6 + k) * TAU) * 0.35));
    }
  },
  // Épica: uchiwas en las esquinas que se abanican, con el viento que sopla por los lados.
  "uchiwas-de-verano": (ctx, t) => {
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    ctx.setLineDash([24, 24]);
    ctx.strokeStyle = "#E0383E";
    ctx.stroke();
    ctx.restore();
    // Rayitas de viento.
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    for (let k = 0; k < 10; k++) {
      const p = enContorno(k / 10 + t, 20), ang = tangente(p.nx, p.ny);
      local(ctx, p.x, p.y, ang, () => {
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.quadraticCurveTo(0, -5, 14, 0);
        ctx.stroke();
      });
    }
    ESQUINAS.forEach(([x, y], k) => {
      const giro = (x < W / 2 ? -0.5 : 0.5) * (y < H / 2 ? 1 : -1) + Math.sin((t * 2 + k * 0.25) * TAU) * 0.35;
      local(ctx, x, y, giro + (y > H / 2 ? Math.PI : 0), () => uchiwa(ctx, 22, k % 2 ? "#3D6BFF" : "#E0383E", "#FFFFFF"));
    });
  },
  // Épica: botella de soda de vidrio con burbujas que suben por los lados (las bebidas de Len y Neru).
  "burbujas-de-soda": (ctx, t) => {
    ctx.save();
    cardPath(ctx, 7, 22);
    ctx.lineWidth = 12;
    ctx.strokeStyle = "rgba(127,224,240,0.55)";
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 46; k++) {
      // Las burbujas suben por los lados y corren por arriba y abajo.
      const p = enContorno(rnd(k) + t * (k % 2 ? 1 : -1), 7 + (k % 3) * 2);
      const r = 1.5 + (k % 4) * 1.1, a = 0.5 + 0.5 * Math.sin((t * 3 + rnd(k + 9)) * TAU);
      ctx.strokeStyle = `rgba(230,255,255,${0.4 + 0.5 * a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    // Canica de ramune en la esquina.
    const g = ctx.createRadialGradient(W - 34, 30, 2, W - 30, 34, 14);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(1, "#5FD3FF");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(W - 30, 34, 13, 0, TAU);
    ctx.fill();
  },
  // Legendaria: realeza de playa, marco de oro con coronas en las esquinas y un brillo que lo recorre.
  "coronas-de-playa": (ctx, t) => {
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.lineWidth = 9;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, ORO);
    ctx.shadowColor = "#FFE14D";
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.setLineDash([60, 2610]);
    ctx.lineDashOffset = -t * 2670;
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    ctx.restore();
    // Perlas a lo largo del borde.
    for (const p of perimetro(26, 15)) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.6, 0, TAU);
      ctx.fillStyle = "#FFF6E8";
      ctx.fill();
    }
    ESQUINAS.forEach(([x, y], k) => {
      local(ctx, x, y, (x < W / 2 ? -0.35 : 0.35) * (y < H / 2 ? 1 : -1), () => corona(ctx, 22 + 2 * Math.sin((t + k * 0.25) * TAU)));
    });
  },
  // Legendaria: el halo de Haku, luz blanca que respira alrededor y un halo que gira arriba.
  "halo-de-haku": (ctx, t) => {
    const b = 0.5 + 0.5 * Math.sin(t * TAU);
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.shadowColor = "#FFF6C2";
    ctx.shadowBlur = 14 + 14 * b;
    ctx.lineWidth = 6;
    ctx.strokeStyle = gradient(ctx, 0, 0, W, ["#E8E8F4", "#FFFFFF", "#FFF1B0", "#FFFFFF", "#E8E8F4"]);
    ctx.stroke();
    ctx.restore();
    // Plumitas que caen por el contorno.
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (let k = 0; k < 14; k++) {
      // Fases reducidas a [0, 1) antes de multiplicar: con giros grandes el redondeo movía un píxel al cerrar el bucle.
      const p = enContorno((k + t * 14) / 14, 16), v = 4 + 6 * Math.sin(((t * 2 + k * 0.4) % 1) * TAU);
      local(ctx, p.x + p.nx * v, p.y + p.ny * v, ((t * 2 + k * 0.3) % 1) * TAU, () => {
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 2.6, 0, 0, TAU);
        ctx.fill();
      });
    }
    // Halo de arriba, en perspectiva, con el brillo que le da la vuelta.
    const cx = W / 2 + 140, cy = 18;
    ctx.save();
    ctx.shadowColor = "#FFE14D";
    ctx.shadowBlur = 16;
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#FFE9A0";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46, 10, 0, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46, 10, 0, t * TAU, t * TAU + 0.9);
    ctx.stroke();
    ctx.restore();
  },

  // ── Senbonzakura ──
  // Rara: banda de seigaiha (olas en escamas) azul y blanca.
  seigaiha: (ctx) => {
    banda(ctx, 14, () => seigaiha(ctx, 0, 0, W, H, 12, "#1E3A8A", "#FFFFFF"));
    base(ctx, "#C9A24A", 2, 18, 12);
  },
  // Rara: banda de asanoha (hoja de cáñamo) roja con líneas doradas.
  asanoha: (ctx) => {
    banda(ctx, 14, () => asanoha(ctx, 0, 0, W, H, 18, "#8A1A1E", "#F5C542"));
    base(ctx, "#F5C542", 2, 18, 12);
  },
  // Épica: noren (cortina) con el emblema de sakura arriba, que el viento mece, y marco de madera.
  "noren-de-sakura": (ctx, t) => {
    base(ctx, "#4A2A1E", 8, 6, 23);
    const paneles = 6, ancho = (W - 120) / paneles;
    for (let k = 0; k < paneles; k++) {
      const x0 = 60 + k * ancho, mece = Math.sin((t + k * 0.12) * TAU) * 3;
      ctx.beginPath();
      ctx.moveTo(x0 + 2, 6);
      ctx.lineTo(x0 + ancho - 2, 6);
      ctx.lineTo(x0 + ancho - 2 + mece, 34);
      ctx.lineTo(x0 + 2 + mece, 34);
      ctx.closePath();
      ctx.fillStyle = k % 2 ? "#2A1E5A" : "#24184E";
      ctx.fill();
      if (k === 2 || k === 3) flor(ctx, x0 + (k === 2 ? ancho - 2 : 2) + mece * 0.6, 20, 18, 0.3, "#FFFFFF", "#FFD1E0");
    }
    ctx.fillStyle = "#6E4030";
    ctx.fillRect(48, 3, W - 96, 5);
  },
  // Épica: medallas y cintas militares colgando arriba, sobre paño azul con ribete dorado (los uniformes).
  "medallas-de-honor": (ctx, t) => {
    base(ctx, "#141A3A", 12, 8, 21);
    base(ctx, "#F5C542", 2, 15, 14);
    const cintas = [["#E0383E", "#FFFFFF"], ["#3D6BFF", "#F5C542"], ["#FF8AB0", "#FFFFFF"], ["#7FCB4B", "#F5C542"], ["#F5C542", "#E0383E"]];
    cintas.forEach(([c1, c2], k) => {
      const x = W / 2 + 40 + k * 46, giro = Math.sin((t + k * 0.2) * TAU) * 0.08;
      local(ctx, x, 6, giro, () => {
        ctx.fillStyle = c1!;
        ctx.fillRect(-9, 0, 18, 24);
        ctx.fillStyle = c2!;
        ctx.fillRect(-3, 0, 6, 24);
        ctx.beginPath();
        ctx.arc(0, 34, 10, 0, TAU);
        ctx.fillStyle = gradient(ctx, -10, 0, 20, ORO);
        ctx.fill();
        ctx.fillStyle = "#7A5A10";
        estrella(ctx, 0, 34, 6);
        ctx.fill();
      });
    });
    // Brillo que pasa por las medallas.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    barrido(ctx, t, W / 2 + 20, 20, 240, 30, 0.5, 30);
    ctx.restore();
  },
  // Legendaria: luna creciente arriba a la derecha, rama de cerezo que cruza el borde de arriba y pétalos.
  "luna-y-cerezos": (ctx, t) => {
    base(ctx, "#0E1230", 7, 7, 22);
    // Luna.
    const lx = W - 70, ly = 44;
    ctx.save();
    ctx.shadowColor = "#FFF6C2";
    ctx.shadowBlur = 24 + 8 * Math.sin(t * TAU);
    ctx.beginPath();
    ctx.arc(lx, ly, 26, 0, TAU);
    ctx.fillStyle = "#FFF6D8";
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(lx + 12, ly - 8, 22, 0, TAU);
    ctx.fillStyle = "#0E1230";
    ctx.fill();
    // Rama.
    ctx.strokeStyle = "#2A1A14";
    ctx.lineCap = "round";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(W * 0.38, 4);
    ctx.quadraticCurveTo(W * 0.62, 30, W - 8, 16);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    for (const [x, y, dx, dy] of [[W * 0.5, 14, 30, 22], [W * 0.66, 22, 20, 26], [W * 0.8, 21, -16, 26]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
    for (let k = 0; k < 11; k++) {
      const f = k / 10, x = W * 0.4 + f * (W * 0.58), y = 10 + Math.sin(f * Math.PI) * 18 + (k % 2 ? 8 : -4);
      flor(ctx, x, y, 9 + (k % 3) * 2, k + t * (TAU / 5) * (k % 2 ? 1 : -1), k % 3 ? ROSA : ROSA_CLARO, "#F5C542");
    }
    // Pétalos que caen por la derecha y corren por abajo.
    for (let k = 0; k < 16; k++) {
      const p = enContorno(0.42 + k / 16 + t, 16), v = 4 + 6 * Math.sin((t * 2 + k * 0.4) * TAU);
      petalo(ctx, p.x + p.nx * v, p.y + p.ny * v, 4.5, (t * 2 + k * 0.3) * TAU, rgba(k % 2 ? ROSA : ROSA_CLARO, 0.85));
    }
  },

  // ── Personajes nuevos ──
  // Rara: duraznos de Momo en las esquinas sobre un borde rosado de terciopelo.
  "duraznos-de-momo": (ctx) => {
    base(ctx, "#F4A0B8", 10, 7, 22);
    base(ctx, "#FFE6EE", 2, 7, 22);
    for (const p of perimetro(120, 10)) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, TAU);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    }
    ESQUINAS.forEach(([x, y], k) => local(ctx, x, y, k % 2 ? 0.25 : -0.25, () => durazno(ctx, 22)));
  },
  // Rara: zanahorias de GUMI alrededor de la tarjeta.
  "zanahorias-de-gumi": (ctx) => {
    base(ctx, "#2E5A1C", 5, 9, 20);
    perimetro(70, 11).forEach((p, i) => local(ctx, p.x, p.y, tangente(p.nx, p.ny) + (i % 2 ? 0.12 : -0.12), () => zanahoria(ctx, 52)));
  },
  // Rara: berenjenas de Gakupo sobre un borde morado.
  "berenjenas-de-gakupo": (ctx) => {
    base(ctx, "#24123E", 8, 8, 21);
    base(ctx, "#C9A0FF", 1.5, 14, 15);
    perimetro(84, 11).forEach((p, i) => local(ctx, p.x, p.y, tangente(p.nx, p.ny) + (i % 2 ? Math.PI : 0), () => berenjena(ctx, 48)));
  },
  // Épica: pentagrama morado de Defoko con notas que lo recorren.
  "pentagrama-de-defoko": (ctx, t) => {
    ctx.save();
    ctx.strokeStyle = "rgba(138,92,199,0.9)";
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 5; k++) {
      cardPath(ctx, 5 + k * 3.5, 24 - k * 3.5);
      ctx.stroke();
    }
    ctx.restore();
    for (let k = 0; k < 18; k++) {
      // Tres puestos por ciclo: los colores (cada 3) y el vaivén quedan iguales al cerrar el bucle.
      const p = enContorno((k + t * 3) / 18, 12), b = Math.sin((t * 4 + k / 3) * TAU) * 2;
      ctx.fillStyle = k % 3 ? "#C9A0FF" : "#FFFFFF";
      local(ctx, p.x + p.nx * b, p.y + p.ny * b, tangente(p.nx, p.ny), () => nota(ctx, 6));
    }
  },
  // Épica: Ruko, mitad y mitad: el marco es azul de un lado y rojo del otro, y la costura brilla al pasar.
  "mitad-y-mitad": (ctx, t) => {
    ctx.save();
    cardPath(ctx, 6, 23);
    ctx.lineWidth = 10;
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#1E2E5A");
    g.addColorStop(0.495, "#5B8CFF");
    g.addColorStop(0.505, "#E0383E");
    g.addColorStop(1, "#5A0E14");
    ctx.strokeStyle = g;
    ctx.stroke();
    ctx.restore();
    // Puntadas de la costura en las dos mitades.
    ctx.save();
    cardPath(ctx, 14, 15);
    ctx.setLineDash([8, 7]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.stroke();
    ctx.restore();
    // La línea del medio (arriba y abajo) y un destello que va y viene entre los dos ojos.
    for (const y of [6, H - 6]) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(W / 2 - 1.5, y - 7, 3, 14);
    }
    const sx = W / 2 + Math.sin(t * TAU + 0.3) * (W / 2 - 40);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const y of [6, H - 6]) {
      const gg = ctx.createRadialGradient(sx, y, 1, sx, y, 26);
      gg.addColorStop(0, sx < W / 2 ? "rgba(140,180,255,0.95)" : "rgba(255,120,120,0.95)");
      gg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gg;
      ctx.fillRect(sx - 26, y - 26, 52, 52);
    }
    ctx.restore();
  },
  // Legendaria: circuito naranja de Adachi Rei, con pulsos de luz que recorren las pistas.
  "circuito-de-rei": (ctx, t) => {
    base(ctx, "#1A1410", 10, 7, 22);
    // Pistas: líneas paralelas al borde con codos hacia adentro y pastillas.
    ctx.save();
    ctx.strokeStyle = "rgba(255,122,47,0.55)";
    ctx.lineWidth = 2;
    cardPath(ctx, 12, 18);
    ctx.stroke();
    for (const p of perimetro(48, 12)) {
      const ang = tangente(p.nx, p.ny);
      local(ctx, p.x, p.y, ang, () => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 8);
        ctx.lineTo(10, 14);
        ctx.stroke();
        ctx.fillStyle = "#FF7A2F";
        ctx.beginPath();
        ctx.arc(10, 14, 2.5, 0, TAU);
        ctx.fill();
      });
    }
    ctx.restore();
    // Pulsos.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 6; k++) {
      const p = enContorno(k / 6 + t, 12);
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 16);
      g.addColorStop(0, "rgba(255,230,180,1)");
      g.addColorStop(0.4, "rgba(255,122,47,0.8)");
      g.addColorStop(1, "rgba(255,122,47,0)");
      ctx.fillStyle = g;
      ctx.fillRect(p.x - 16, p.y - 16, 32, 32);
    }
    ctx.restore();
    // Chip en la esquina.
    ctx.fillStyle = "#2A2420";
    ctx.fillRect(W - 54, 16, 34, 26);
    ctx.strokeStyle = "#FF7A2F";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W - 54, 16, 34, 26);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = "#C9A24A";
      ctx.fillRect(W - 50 + k * 8, 12, 3, 4);
      ctx.fillRect(W - 50 + k * 8, 42, 3, 4);
    }
  },
};

// ───────────────────────── barras de XP ─────────────────────────

export const BARRAS_T3_MAS: Record<string, BarPaint> = {
  // ── Verano ──
  // Común: baguette.
  "barra-de-baguette": (ctx, _t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#F2C27A");
    g.addColorStop(0.55, "#D9933E");
    g.addColorStop(1, "#8A5A20");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#FBE6B8";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let px = x + 16; px < x + w - 6; px += 34) {
      ctx.beginPath();
      ctx.moveTo(px - 8, y + h * 0.72);
      ctx.lineTo(px + 8, y + h * 0.28);
      ctx.stroke();
    }
  },
  // Común: dango en fila sobre su palito.
  "barra-de-dango": (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = "#3A2A1E";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#C9A26A";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
    const cols = ["#FFA8C4", "#FFF8EC", "#9FD67A"];
    for (let k = 0, px = x + 13; px < x + w; k++, px += 25) {
      ctx.beginPath();
      ctx.arc(px, y + h / 2, h * 0.4, 0, TAU);
      ctx.fillStyle = cols[k % 3]!;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px - 3, y + h / 2 - 4, 2.5, 0, TAU);
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.fill();
    }
  },
  // Común: puerro, de la raíz blanca a las hojas verdes.
  "barra-de-puerro": (ctx, _t, x, y, w, h) => {
    const total = W - 40 - 290;
    ctx.fillStyle = gradient(ctx, x, 0, total, ["#FFFFFF", "#E8F5D0", "#9FD67A", "#3FA34D", "#1E6A2E"]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(30,90,40,0.25)";
    ctx.lineWidth = 1;
    for (const f of [0.3, 0.5, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(x, y + h * f);
      ctx.lineTo(x + w, y + h * f);
      ctx.stroke();
    }
  },
  // Rara: atún de Luka, lomo azul y panza plateada con escamas.
  "barra-de-atun": (ctx, _t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#1E3A6E");
    g.addColorStop(0.45, "#5A7AB0");
    g.addColorStop(0.6, "#C9D6E8");
    g.addColorStop(1, "#F2F6FA");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    for (let px = x; px < x + w + 10; px += 10) {
      for (let fila = 0; fila < 3; fila++) {
        ctx.beginPath();
        ctx.arc(px + (fila % 2 ? 5 : 0), y + 6 + fila * 8, 5, 0, Math.PI);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "#F5C542";
    for (let px = x + 20; px < x + w; px += 26) {
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px + 6, y + 6);
      ctx.lineTo(px + 12, y);
      ctx.fill();
    }
  },
  // Rara: helado de vainilla con chispas de colores.
  "chispas-de-helado": (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 60), ["#FFF2C2", "#FFE6EE", "#FFF2C2"]);
    ctx.fillRect(x, y, w, h);
    const cols = ["#E0383E", "#39C5BB", "#F5C542", "#8E5BD8", "#FF8AB0", "#3D6BFF"];
    for (let k = 0; k < w / 7; k++) {
      ctx.save();
      ctx.translate(x + rnd(k) * w, y + 4 + rnd(k + 400) * (h - 8));
      ctx.rotate(rnd(k + 800) * TAU);
      ctx.fillStyle = cols[k % cols.length]!;
      roundRect(ctx, -4, -1.3, 8, 2.6, 1.3);
      ctx.fill();
      ctx.restore();
    }
  },
  // Rara: pollitos que caminan hacia la punta de la barra.
  "barra-de-pollitos": (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 60), ["#9FD67A", "#C8EFA0"]);
    ctx.fillRect(x, y, w, h);
    // Cantidad par de pollitos: avanzan dos puestos por ciclo y el salto se repite cada dos.
    const paso = 34, L = Math.ceil((w + 40) / (paso * 2)) * paso * 2;
    for (let k = 0; k * paso < L; k++) {
      const px = x - 20 + ((k * paso + t * paso * 2) % L);
      const salto = Math.abs(Math.sin((t * 4 + k * 0.5) * Math.PI)) * 3;
      ctx.save();
      ctx.translate(px, y + h - 7);
      pollito(ctx, 6, salto);
      ctx.restore();
    }
  },
  // Épica: soda con burbujas que suben.
  "barra-de-soda": (ctx, t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#BFF4FF");
    g.addColorStop(1, "#2EB8D9");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 1.2;
    for (let k = 0; k < w / 9; k++) {
      const f = (t * 2 + rnd(k)) % 1;
      ctx.beginPath();
      ctx.arc(x + rnd(k + 70) * w + Math.sin((f + k) * TAU) * 2, y + h - f * (h + 6), 1.2 + (k % 3), 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillRect(x, y + 3, w, 2);
  },
  // Legendaria: oro con perlas y un brillo (realeza de playa).
  "barra-de-perlas": (ctx, t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#FFF1B0");
    g.addColorStop(0.45, "#F5C542");
    g.addColorStop(1, "#8A6512");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    for (let px = x + 10; px < x + w; px += 16) {
      const pg = ctx.createRadialGradient(px - 2, y + h / 2 - 2, 1, px, y + h / 2, 6);
      pg.addColorStop(0, "#FFFFFF");
      pg.addColorStop(1, "#E8DCC8");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, y + h / 2, 5.5, 0, TAU);
      ctx.fill();
    }
    barrido(ctx, t, x, y, w, h, 0.8);
  },

  // ── Senbonzakura ──
  // Rara: seigaiha azul y blanca que avanza como el mar.
  "barra-seigaiha": (ctx, t, x, y, w, h) => seigaiha(ctx, x, y, w, h, 10, "#1E3A8A", "#FFFFFF", t),
  // Rara: asanoha roja con líneas doradas.
  "barra-asanoha": (ctx, _t, x, y, w, h) => asanoha(ctx, x, y, w, h, 16, "#8A1A1E", "#F5C542"),
  // Épica: cinta de medalla a franjas con una medalla en la punta que brilla.
  "cinta-de-medalla": (ctx, t, x, y, w, h) => {
    const cols = ["#E0383E", "#FFFFFF", "#141A3A", "#FFFFFF", "#E0383E", "#F5C542"];
    const alto = h / cols.length;
    cols.forEach((c, k) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y + k * alto, w, alto + 0.5);
    });
    const mx = x + w - 14;
    ctx.beginPath();
    ctx.arc(mx, y + h / 2, 11, 0, TAU);
    ctx.fillStyle = gradient(ctx, mx - 11, 0, 22, ORO);
    ctx.fill();
    ctx.fillStyle = "#7A5A10";
    estrella(ctx, mx, y + h / 2, 7, t * (TAU / 5));
    ctx.fill();
    barrido(ctx, t, x, y, w, h, 0.45);
  },
  // Épica: kimono rosa con flores de cerezo y nubes doradas.
  "barra-de-kimono": (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 80), ["#C2185B", "#E8508A", "#FF8AB0"]);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(245,197,66,0.55)";
    for (let px = x + 30; px < x + w; px += 90) {
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(px + k * 10 - 10, y + h * 0.7, 9, 4, 0, 0, TAU);
        ctx.fill();
      }
    }
    for (let k = 0, px = x + 12; px < x + w; k++, px += 30) {
      flor(ctx, px, y + h * (k % 2 ? 0.35 : 0.6), 8, (t + k * 0.13) * (TAU / 5), k % 3 ? "#FFFFFF" : ROSA_CLARO, "#F5C542");
    }
  },

  // ── Personajes nuevos ──
  // Común: zanahoria de GUMI, con las hojas en la punta.
  "barra-de-zanahoria": (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 60), ["#E8701A", "#FF8A1C", "#FFA040"]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(150,60,10,0.5)";
    ctx.lineWidth = 1.4;
    for (let px = x + 14; px < x + w - 20; px += 22) {
      ctx.beginPath();
      ctx.moveTo(px, y + h * (0.25 + 0.3 * rnd(px)));
      ctx.lineTo(px + 7, y + h * (0.25 + 0.3 * rnd(px)));
      ctx.stroke();
    }
    ctx.fillStyle = "#3FA34D";
    for (const a of [-0.5, 0, 0.5]) {
      ctx.save();
      ctx.translate(x + w - 4, y + h / 2);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(-6, 0, 10, 3.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  },
  // Común: berenjena de Gakupo, morada y brillante.
  "barra-de-berenjena": (ctx, _t, x, y, w, h) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#8E5BD8");
    g.addColorStop(0.5, "#4A2A7A");
    g.addColorStop(1, "#24123E");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    roundRect(ctx, x + 10, y + 5, Math.max(0, w - 30), 4, 2);
    ctx.fill();
    ctx.fillStyle = "#3FA34D";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 18, y);
    ctx.lineTo(x + 12, y + h / 2);
    ctx.lineTo(x + 20, y + h);
    ctx.lineTo(x, y + h);
    ctx.fill();
  },
  // Rara: durazno de Momo, con su pelusa y su hoja.
  "barra-de-durazno": (ctx, _t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 60), ["#F07A8A", "#FFB0A0", "#FFE6D0"]);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let k = 0; k < w / 4; k++) ctx.fillRect(x + rnd(k) * w, y + rnd(k + 99) * h, 1, 1);
    ctx.fillStyle = "#5FAE4A";
    ctx.beginPath();
    ctx.ellipse(x + w - 12, y + h / 2, 9, 4.5, -0.4, 0, TAU);
    ctx.fill();
  },
  // Rara: osciloscopio de Adachi Rei, la onda naranja corriendo sobre una rejilla.
  osciloscopio: (ctx, t, x, y, w, h) => {
    ctx.fillStyle = "#14100C";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,122,47,0.18)";
    ctx.lineWidth = 1;
    for (let px = x; px < x + w; px += 14) {
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + h);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = "#FF9A4A";
    ctx.shadowColor = "#FF7A2F";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 0; px <= w; px += 2) {
      const v = Math.sin(px / 9 - t * TAU * 2) * 0.6 + Math.sin(px / 23 + t * TAU) * 0.3;
      px ? ctx.lineTo(x + px, y + h / 2 + v * h * 0.38) : ctx.moveTo(x + px, y + h / 2 + v * h * 0.38);
    }
    ctx.stroke();
    ctx.restore();
  },
  // Épica: notas de Defoko sobre un pentagrama morado que avanza.
  "barra-de-defoko": (ctx, t, x, y, w, h) => {
    ctx.fillStyle = gradient(ctx, x, 0, Math.max(w, 60), ["#2A1A4A", "#4A2E7A"]);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(201,160,255,0.5)";
    ctx.lineWidth = 1;
    for (let k = 1; k <= 5; k++) {
      ctx.beginPath();
      ctx.moveTo(x, y + (k * h) / 6);
      ctx.lineTo(x + w, y + (k * h) / 6);
      ctx.stroke();
    }
    const paso = 30, L = Math.ceil((w + 40) / (paso * 2)) * paso * 2;
    for (let k = 0; k * paso < L; k++) {
      const px = x - 20 + ((k * paso + t * paso * 2) % L);
      ctx.fillStyle = k % 2 ? "#C9A0FF" : "#FFFFFF";
      ctx.save();
      ctx.translate(px, y + h * (k % 2 ? 0.72 : 0.5));
      nota(ctx, 4.5);
      ctx.restore();
    }
  },
  // Épica: Ruko, mitad azul y mitad roja, con la costura en zigzag que brilla.
  "barra-mitad-y-mitad": (ctx, t, x, y, w, h) => {
    const total = W - 40 - 290, mid = x + total / 2;
    ctx.fillStyle = gradient(ctx, x, 0, total / 2, ["#1E2E5A", "#5B8CFF"]);
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mid, y);
    for (let k = 0; k <= 4; k++) ctx.lineTo(mid + (k % 2 ? 6 : -6), y + (k * h) / 4);
    ctx.lineTo(x + w + 50, y + h);
    ctx.lineTo(x + w + 50, y);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = gradient(ctx, mid, 0, total / 2, ["#E0383E", "#5A0E14"]);
    ctx.fillRect(x, y, w + 50, h);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * TAU)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mid, y);
    for (let k = 0; k <= 4; k++) ctx.lineTo(mid + (k % 2 ? 6 : -6), y + (k * h) / 4);
    ctx.stroke();
    ctx.restore();
  },
};
