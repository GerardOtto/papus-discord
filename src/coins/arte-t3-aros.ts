// Aros de avatar y efectos de nombre de la próxima temporada (propuesta, 11 dic. 2026; GyroP: «continúa con los aros
// de avatar y efectos de nombre»): Senbonzakura, los personajes nuevos y el verano, con la misma temática que los
// bordes y barras (src/coins/arte-t3.ts y arte-t3-mas.ts). Dibujados con código, sin renders. t = fase (0 a 1).
// Los aros se dibujan para el avatar a la izquierda (centro 145, 165; radio 105): la tarjeta los corre si va a la derecha.
import type { SKRSContext2D } from "@napi-rs/canvas";
import { gradient } from "../levels/card";
import { rgba, type NameStyle, type Paint } from "./arte-t2";
import { estallido, estrella, flor, ORO, petalo, rnd, ROSA, ROSA_CLARO } from "./arte-t3";

const TAU = Math.PI * 2;
const CX = 145, CY = 165, R = 105;
const ELENCO = ["#39C5BB", "#E0383E", "#E285B2", "#F5C542", "#3D6BFF", "#D9473D", "#F6C744", "#7FCB4B", "#8E5BD8", "#B8B8D0"];
const CORO = ["#8A5CC7", "#F4A0B8", "#C9CED6", "#5B8CFF", "#FF7A2F", "#7FCB4B", "#8E5BD8", "#E0383E"];
const ATARDECER = ["#FF5F7A", "#FF9F1C", "#FFD23F", "#C77DFF", "#5FD3FF"];

/** Punto del círculo de radio r en el ángulo a (0 = derecha, sentido del reloj). */
const en = (a: number, r: number) => ({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r });

/** Anillo lleno entre los radios r1 y r2 (lo de adentro lo tapa el avatar, pero así no se ve por los bordes). */
function anillo(ctx: SKRSContext2D, r1: number, r2: number, relleno: string | Degradado) {
  ctx.beginPath();
  ctx.arc(CX, CY, r2, 0, TAU);
  ctx.arc(CX, CY, r1, 0, TAU, true);
  ctx.fillStyle = relleno;
  ctx.fill("evenodd");
}
type Degradado = ReturnType<SKRSContext2D["createLinearGradient"]>;

/** Degradado cónico que gira con `giro` (radianes), repitiendo los colores. */
function conico(ctx: SKRSContext2D, colores: string[], giro: number, vueltas = 1) {
  const g = ctx.createConicGradient(giro, CX, CY);
  const n = colores.length * vueltas;
  for (let k = 0; k <= n; k++) g.addColorStop(k / n, colores[k % colores.length]!);
  return g;
}

/** Dibuja en el punto del ángulo a, rotado para que +x siga el círculo y +y apunte al centro. */
function enAro(ctx: SKRSContext2D, a: number, r: number, dibujo: () => void) {
  const p = en(a, r);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a + Math.PI / 2);
  dibujo();
  ctx.restore();
}

/** Mismo patrón de la fase reducida a [0, 1) antes de multiplicar (con giros grandes el redondeo movía píxeles). */
const fase = (v: number) => (((v % 1) + 1) % 1) * TAU;

function corazon(ctx: SKRSContext2D, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.45);
  ctx.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.5, y - s, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.3, x, y + s * 0.45);
}

// ───────────────────────── aros ─────────────────────────

export const AROS_T3: Record<string, Paint> = {
  // ── Senbonzakura ──
  // Común: laca bermellón con una franja negra y remaches dorados.
  "aro-de-laca": (ctx) => {
    anillo(ctx, R - 2, R + 11, gradient(ctx, CX - R, 0, R * 2, ["#B0261E", "#E8503F", "#B0261E"]));
    anillo(ctx, R + 6, R + 9, "#1A0C0A");
    for (let k = 0; k < 8; k++) {
      const p = en((k / 8) * TAU + Math.PI / 8, R + 4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, TAU);
      ctx.fillStyle = gradient(ctx, p.x - 3, 0, 6, ORO);
      ctx.fill();
    }
  },
  // Rara: trenza dorada sobre paño azul marino.
  "aro-de-trenza": (ctx) => {
    anillo(ctx, R - 2, R + 13, "#141A3A");
    for (let k = 0; k < 64; k++) {
      enAro(ctx, (k / 64) * TAU, R + 6, () => {
        ctx.rotate(0.7);
        ctx.beginPath();
        ctx.ellipse(0, 0, 8, 3.6, 0, 0, TAU);
        const g = ctx.createLinearGradient(0, -4, 0, 4);
        g.addColorStop(0, "#FFF1B0");
        g.addColorStop(0.5, "#F5C542");
        g.addColorStop(1, "#8A6512");
        ctx.fillStyle = g;
        ctx.fill();
      });
    }
  },
  // Rara: corona de flores de cerezo.
  "corona-de-cerezos": (ctx) => {
    anillo(ctx, R - 2, R + 6, "#4A2A1E");
    for (let k = 0; k < 18; k++) {
      const p = en((k / 18) * TAU, R + 6);
      flor(ctx, p.x, p.y, k % 3 ? 15 : 12, k * 0.7, k % 3 ? ROSA : ROSA_CLARO);
    }
  },
  // Rara: banda de seigaiha (olas en escamas) azul y blanca.
  "aro-seigaiha": (ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, R + 14, 0, TAU);
    ctx.arc(CX, CY, R - 2, 0, TAU, true);
    ctx.clip("evenodd");
    ctx.fillStyle = "#1E3A8A";
    ctx.fillRect(CX - R - 20, CY - R - 20, R * 2 + 40, R * 2 + 40);
    const r = 9;
    for (let fila = 0, py = CY - R - 24; py < CY + R + 24; fila++, py += r * 0.5) {
      for (let px = CX - R - 24 + (fila % 2 ? r : 0); px < CX + R + 24; px += r * 2) {
        for (let k = 4; k >= 1; k--) {
          ctx.beginPath();
          ctx.arc(px, py + r, (r * k) / 4, Math.PI, TAU);
          ctx.fillStyle = k % 2 ? "#FFFFFF" : "#1E3A8A";
          ctx.fill();
        }
      }
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(CX, CY, R + 14, 0, TAU);
    ctx.strokeStyle = "#C9A24A";
    ctx.lineWidth = 2;
    ctx.stroke();
  },
  // Épica: aro rosa con pétalos que le dan la vuelta.
  "petalos-en-orbita": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = ROSA;
    ctx.shadowBlur = 16;
    anillo(ctx, R - 2, R + 8, gradient(ctx, CX - R, 0, R * 2, ["#D94A7A", ROSA_CLARO, "#D94A7A"]));
    ctx.restore();
    for (let k = 0; k < 16; k++) {
      const a = fase(k / 16 + t / 4), r = R + 20 + 6 * Math.sin(fase(t * 2 + k * 0.25));
      const p = en(a, r);
      petalo(ctx, p.x, p.y, 6, fase(t * 2 + k * 0.25), k % 2 ? ROSA : ROSA_CLARO);
    }
  },
  // Épica: focos de escenario que se prenden en cadena alrededor del avatar.
  "aro-de-focos": (ctx, t) => {
    anillo(ctx, R - 2, R + 12, gradient(ctx, CX - R, 0, R * 2, ["#2A2A34", "#5A5A6A", "#2A2A34"]));
    const cols = ["#39C5BB", "#F5C542", "#E285B2", "#FFFFFF"];
    for (let k = 0; k < 24; k++) {
      const p = en((k / 24) * TAU, R + 5), col = cols[k % 4]!;
      const on = Math.sin((t * 2 - k / 12) * TAU) > 0.1;
      ctx.save();
      if (on) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, TAU);
      ctx.fillStyle = on ? col : rgba(col, 0.28);
      ctx.fill();
      ctx.restore();
    }
  },
  // Rara: nubarrón con rayos que saltan por el aro.
  "aro-de-tormenta": (ctx, t) => {
    const golpe = Math.floor(t * 6) % 6, f = (t * 6) % 1;
    const brillo = f < 0.15 ? 1 : f < 0.25 ? 0.3 : f < 0.4 ? 0.9 : f < 0.7 ? (0.7 - f) / 0.3 : 0;
    ctx.save();
    ctx.shadowColor = "#F6C744";
    ctx.shadowBlur = 8 + 16 * brillo;
    anillo(ctx, R - 2, R + 9, "#141828");
    ctx.restore();
    if (brillo <= 0) return;
    const a0 = [0.2, 3.3, 1.5, 4.6, 2.4, 5.6][golpe]!;
    ctx.save();
    ctx.lineJoin = "round";
    ctx.shadowColor = "#FFE14D";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    for (let k = 0; k <= 10; k++) {
      const p = en(a0 + k * 0.09, R + 5 + (k === 0 || k === 10 ? 0 : (rnd(golpe * 13 + k) - 0.5) * 18));
      k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = rgba("#F6C744", brillo);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = rgba("#FFFFFF", brillo);
    ctx.stroke();
    ctx.restore();
  },
  // Rara: cadena de corazones con un candado abajo (Tei no te deja ir).
  "aro-de-tei": (ctx) => {
    anillo(ctx, R - 2, R + 4, "#7A1426");
    for (let k = 0; k < 30; k++) {
      const p = en((k / 30) * TAU, R + 6);
      corazon(ctx, p.x, p.y + 2, k % 2 ? 6 : 8);
      ctx.fillStyle = k % 2 ? "#7A1426" : "#FF4A6A";
      ctx.fill();
    }
    const p = en(Math.PI / 2 - 0.5, R + 10);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 5;
    ctx.strokeStyle = gradient(ctx, p.x - 12, 0, 24, ["#8A8E9A", "#E6E8EE", "#8A8E9A"]);
    ctx.beginPath();
    ctx.arc(p.x, p.y - 14, 10, Math.PI, 0);
    ctx.stroke();
    corazon(ctx, p.x, p.y, 22);
    ctx.fillStyle = gradient(ctx, p.x - 22, 0, 44, ["#9A1430", "#FF4A6A", "#9A1430"]);
    ctx.fill();
    ctx.restore();
  },
  // Legendaria: oro con un brillo que da la vuelta y flores de cerezo que giran en los cuatro puntos.
  "aro-cerezo-dorado": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = ROSA;
    ctx.shadowBlur = 18;
    anillo(ctx, R - 2, R + 10, gradient(ctx, CX - R, 0, R * 2, ORO));
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.arc(CX, CY, R + 4, fase(t), fase(t) + 0.5);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.stroke();
    ctx.restore();
    for (let k = 0; k < 4; k++) {
      const p = en((k / 4) * TAU - Math.PI / 4, R + 5);
      flor(ctx, p.x, p.y, 20, (k % 2 ? 1 : -1) * t * (TAU / 5), ROSA);
      flor(ctx, p.x, p.y, 10, (k % 2 ? -1 : 1) * t * (TAU / 5), ROSA_CLARO);
    }
  },
  // Legendaria: luna creciente detrás del avatar y pétalos que caen.
  "aro-de-luna": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = "#FFF6C2";
    ctx.shadowBlur = 26 + 8 * Math.sin(t * TAU);
    ctx.beginPath();
    ctx.arc(CX, CY, R + 14, 0, TAU);
    ctx.fillStyle = "#FFF6D8";
    ctx.fill();
    ctx.restore();
    // El creciente: se tapa la parte de abajo a la izquierda con el cielo.
    ctx.beginPath();
    ctx.arc(CX - 16, CY + 14, R + 6, 0, TAU);
    ctx.fillStyle = "#0E1230";
    ctx.fill();
    for (let k = 0; k < 12; k++) {
      const a = fase(k / 12 + t / 3), p = en(a, R + 22);
      petalo(ctx, p.x, p.y, 5, fase(t * 2 + k * 0.25), k % 2 ? ROSA : ROSA_CLARO);
    }
  },
  // Mítica: los colores de todo el elenco girando, con pétalos de colores alrededor.
  "aro-del-elenco": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = "#FFFFFF";
    ctx.shadowBlur = 14;
    anillo(ctx, R - 2, R + 10, conico(ctx, ELENCO, t * TAU));
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 20; k++) {
      const p = en(fase(k / 20 - t / 2), R + 22 + 5 * Math.sin(fase(t * 2 + k * 0.3)));
      petalo(ctx, p.x, p.y, 6, fase(t * 3 + k * 0.2), rgba(ELENCO[k % ELENCO.length]!, 0.9));
    }
    ctx.restore();
  },
  // Mítica: los colores del Coro girando, con estrellas.
  "aro-del-coro": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = "#FFFFFF";
    ctx.shadowBlur = 14;
    anillo(ctx, R - 2, R + 10, conico(ctx, CORO, -t * TAU));
    ctx.restore();
    for (let k = 0; k < 8; k++) {
      // Cada estrella tiene su color: se quedan en su lugar, girando y meciéndose (si dieran la vuelta cambiarían de color al cerrar el bucle).
      const p = en(fase(k / 8 + 0.015 * Math.sin(t * TAU)), R + 24);
      ctx.fillStyle = CORO[k]!;
      ctx.shadowColor = CORO[k]!;
      ctx.shadowBlur = 10;
      estrella(ctx, p.x, p.y, 8, fase(t + k / 8));
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  },

  // ── Personajes nuevos ──
  // Rara: rosado de Momo con un durazno arriba a la derecha.
  "aro-de-durazno": (ctx) => {
    anillo(ctx, R - 2, R + 10, gradient(ctx, CX - R, 0, R * 2, ["#F07A8A", "#FFE6D0", "#F4A0B8"]));
    for (let k = 0; k < 24; k++) {
      const p = en((k / 24) * TAU, R + 4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.8, 0, TAU);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
    }
    const p = en(-Math.PI / 4, R + 8), r = 24;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(0.3);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.95);
    ctx.bezierCurveTo(-r * 1.25, r * 0.7, -r * 1.05, -r, 0, -r * 0.65);
    ctx.bezierCurveTo(r * 1.05, -r, r * 1.25, r * 0.7, 0, r * 0.95);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.2, 1, 0, 0, r * 1.2);
    g.addColorStop(0, "#FFE6D0");
    g.addColorStop(0.5, "#FFB0A0");
    g.addColorStop(1, "#F07A8A");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = "#5FAE4A";
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.7);
    ctx.quadraticCurveTo(r * 0.5, -r * 1.3, r * 0.95, -r);
    ctx.quadraticCurveTo(r * 0.5, -r * 0.6, 0, -r * 0.7);
    ctx.fill();
    ctx.restore();
  },
  // Rara: zanahorias de GUMI apuntando hacia afuera, como un sol.
  "aro-de-zanahorias": (ctx) => {
    anillo(ctx, R - 2, R + 6, "#2E5A1C");
    for (let k = 0; k < 14; k++) {
      enAro(ctx, (k / 14) * TAU, R + 14, () => {
        ctx.rotate(-Math.PI / 2);
        const l = 30, h = 5;
        ctx.beginPath();
        ctx.moveTo(-l * 0.3, -h);
        ctx.quadraticCurveTo(l * 0.1, -h * 0.9, l * 0.5, 0);
        ctx.quadraticCurveTo(l * 0.1, h * 0.9, -l * 0.3, h);
        ctx.closePath();
        ctx.fillStyle = "#FF8A1C";
        ctx.fill();
        ctx.fillStyle = "#3FA34D";
        ctx.beginPath();
        ctx.ellipse(-l * 0.42, 0, 5, 3, 0, 0, TAU);
        ctx.fill();
      });
    }
  },
  // Rara: morado de Gakupo con berenjenas en los cuatro puntos.
  "aro-de-berenjenas": (ctx) => {
    anillo(ctx, R - 2, R + 10, gradient(ctx, CX - R, 0, R * 2, ["#24123E", "#8E5BD8", "#24123E"]));
    for (let k = 0; k < 4; k++) {
      enAro(ctx, (k / 4) * TAU + Math.PI / 4, R + 6, () => {
        const l = 38, h = 9;
        ctx.beginPath();
        ctx.moveTo(-l * 0.3, 0);
        ctx.bezierCurveTo(-l * 0.3, -h * 0.8, l * 0.1, -h * 1.2, l * 0.45, -h * 0.2);
        ctx.bezierCurveTo(l * 0.55, h * 0.5, l * 0.1, h * 1.1, -l * 0.3, h * 0.6);
        ctx.closePath();
        ctx.fillStyle = gradient(ctx, -l * 0.3, 0, l * 0.8, ["#4A2A7A", "#8E5BD8", "#4A2A7A"]);
        ctx.fill();
        ctx.fillStyle = "#3FA34D";
        ctx.fillRect(-l * 0.45, -3, l * 0.18, 6);
      });
    }
  },
  // Épica: pentagrama morado de Defoko con notas que le dan la vuelta.
  "aro-de-notas": (ctx, t) => {
    ctx.strokeStyle = "rgba(138,92,199,0.9)";
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.arc(CX, CY, R + 2 + k * 3.5, 0, TAU);
      ctx.stroke();
    }
    for (let k = 0; k < 10; k++) {
      const p = en(fase(k / 10 + t / 5), R + 26);
      ctx.fillStyle = k % 2 ? "#C9A0FF" : "#FFFFFF";
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 3.6, -0.4, 0, TAU);
      ctx.fill();
      ctx.fillRect(3.8, -16, 1.6, 16);
      ctx.beginPath();
      ctx.moveTo(5.4, -16);
      ctx.quadraticCurveTo(11, -12, 9, -7);
      ctx.quadraticCurveTo(9, -11, 5.4, -12.5);
      ctx.fill();
      ctx.restore();
    }
  },
  // Épica: Ruko, mitad azul y mitad roja, con un destello que recorre la costura.
  "aro-mitad-y-mitad": (ctx, t) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(CX - R - 30, CY - R - 30, R + 30, R * 2 + 60);
    ctx.clip();
    anillo(ctx, R - 2, R + 11, gradient(ctx, CX - R, 0, R, ["#1E2E5A", "#5B8CFF"]));
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(CX, CY - R - 30, R + 30, R * 2 + 60);
    ctx.clip();
    anillo(ctx, R - 2, R + 11, gradient(ctx, CX, 0, R, ["#E0383E", "#5A0E14"]));
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const y = CY + Math.sin(t * TAU) * (R + 4);
    for (const x of [CX]) {
      const g = ctx.createRadialGradient(x, y, 1, x, y, 22);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 22, y - 22, 44, 44);
    }
    ctx.restore();
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(CX - 1.5, CY - R - 12, 3, 14);
    ctx.fillRect(CX - 1.5, CY + R - 2, 3, 14);
  },
  // Legendaria: circuito naranja de Adachi Rei con pulsos de luz que giran.
  "aro-de-circuito": (ctx, t) => {
    anillo(ctx, R - 2, R + 12, "#1A1410");
    ctx.strokeStyle = "rgba(255,122,47,0.6)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(CX, CY, R + 5, 0, TAU);
    ctx.stroke();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU, p = en(a, R + 5), q = en(a + 0.08, R + 18);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(q.x, q.y, 2.6, 0, TAU);
      ctx.fillStyle = "#FF7A2F";
      ctx.fill();
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 4; k++) {
      const p = en(fase(k / 4 + t), R + 5);
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 16);
      g.addColorStop(0, "rgba(255,230,180,1)");
      g.addColorStop(0.4, "rgba(255,122,47,0.8)");
      g.addColorStop(1, "rgba(255,122,47,0)");
      ctx.fillStyle = g;
      ctx.fillRect(p.x - 16, p.y - 16, 32, 32);
    }
    ctx.restore();
  },

  // ── Verano ──
  // Común: flotador a franjas rojas y blancas.
  flotador: (ctx) => {
    for (let k = 0; k < 8; k++) {
      ctx.beginPath();
      ctx.arc(CX, CY, R + 16, (k / 8) * TAU, ((k + 1) / 8) * TAU);
      ctx.arc(CX, CY, R - 2, ((k + 1) / 8) * TAU, (k / 8) * TAU, true);
      ctx.closePath();
      ctx.fillStyle = k % 2 ? "#FFFFFF" : "#E0383E";
      ctx.fill();
    }
    // Volumen: brillo arriba y sombra abajo.
    const g = ctx.createLinearGradient(0, CY - R - 16, 0, CY + R + 16);
    g.addColorStop(0, "rgba(255,255,255,0.35)");
    g.addColorStop(0.5, "rgba(255,255,255,0)");
    g.addColorStop(1, "rgba(0,0,0,0.25)");
    anillo(ctx, R - 2, R + 16, g);
  },
  // Común: tajada de sandía: cáscara verde, blanco y pulpa con pepitas.
  "aro-de-sandia": (ctx) => {
    anillo(ctx, R + 8, R + 14, "#2E8A3E");
    anillo(ctx, R + 5, R + 8, "#FFF2E8");
    anillo(ctx, R - 2, R + 5, "#FF4A5A");
    for (let k = 0; k < 20; k++) {
      enAro(ctx, (k / 20) * TAU, R + 2, () => {
        ctx.beginPath();
        ctx.ellipse(0, 0, 1.6, 2.6, 0, 0, TAU);
        ctx.fillStyle = "#1A0E0A";
        ctx.fill();
      });
    }
  },
  // Rara: dona de playa glaseada de rosa con chispas.
  "flotador-de-dona": (ctx) => {
    anillo(ctx, R - 2, R + 16, "#E8B070");
    ctx.beginPath();
    for (let k = 0; k <= 72; k++) {
      const a = (k / 72) * TAU, r = R + 12 + 3 * Math.sin(a * 9);
      const p = en(a, r);
      k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.arc(CX, CY, R - 2, 0, TAU, true);
    ctx.fillStyle = "#FF8AB0";
    ctx.fill("evenodd");
    const cols = ["#FFFFFF", "#39C5BB", "#F5C542", "#8E5BD8", "#E0383E"];
    for (let k = 0; k < 40; k++) {
      enAro(ctx, rnd(k) * TAU, R + 3 + rnd(k + 50) * 8, () => {
        ctx.rotate(rnd(k + 90) * TAU);
        ctx.fillStyle = cols[k % cols.length]!;
        ctx.fillRect(-3, -1, 6, 2);
      });
    }
  },
  // Rara: arena con conchas y estrellas de mar.
  "aro-de-conchas": (ctx) => {
    anillo(ctx, R - 2, R + 12, gradient(ctx, CX - R, 0, R * 2, ["#D9B26E", "#F2D9A0", "#D9B26E"]));
    for (let k = 0; k < 8; k++) {
      enAro(ctx, (k / 8) * TAU + 0.2, R + 6, () => {
        if (k % 2) {
          ctx.fillStyle = "#FF9A4A";
          estrella(ctx, 0, 0, 11, 0.2, 0.42);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, 6);
          ctx.lineTo(-10, -2);
          ctx.arc(0, -2, 10, Math.PI, 0);
          ctx.closePath();
          ctx.fillStyle = "#FFD6C8";
          ctx.fill();
          ctx.strokeStyle = "#C9735E";
          ctx.lineWidth = 1;
          for (let j = 1; j < 5; j++) {
            const a = Math.PI + (j * Math.PI) / 5;
            ctx.beginPath();
            ctx.moveTo(0, 6);
            ctx.lineTo(Math.cos(a) * 9, -2 + Math.sin(a) * 9);
            ctx.stroke();
          }
        }
      });
    }
  },
  // Rara: un sol detrás del avatar con rayos que giran.
  "aro-de-sol": (ctx, t) => {
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(t * (TAU / 8));
    ctx.fillStyle = "#FFB23F";
    for (let k = 0; k < 16; k++) {
      ctx.rotate(TAU / 16);
      ctx.beginPath();
      ctx.moveTo(-7, -R - 8);
      ctx.lineTo(0, -R - (k % 2 ? 22 : 34));
      ctx.lineTo(7, -R - 8);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "#FFD23F";
    ctx.shadowBlur = 18;
    anillo(ctx, R - 2, R + 10, gradient(ctx, CX - R, 0, R * 2, ["#FF9F1C", "#FFE14D", "#FF9F1C"]));
    ctx.restore();
  },
  // Rara: pollitos que caminan por arriba del aro.
  "aro-de-pollitos": (ctx, t) => {
    anillo(ctx, R - 2, R + 6, "#F5C542");
    for (let k = 0; k < 7; k++) {
      // Media vuelta de arriba, de izquierda a derecha; cada uno avanza un puesto por ciclo.
      const f = (k + t) / 7, a = Math.PI + f * Math.PI, p = en(a, R + 14);
      const salto = Math.abs(Math.sin(t * 4 * Math.PI)) * 4;
      ctx.save();
      ctx.globalAlpha = Math.min(1, f * 7, (1 - f) * 7);
      ctx.translate(p.x, p.y - salto);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = "#FFE14D";
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(4, -6, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#1A1A1A";
      ctx.beginPath();
      ctx.arc(6, -7, 1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#FF9F1C";
      ctx.beginPath();
      ctx.moveTo(8.5, -6.5);
      ctx.lineTo(12, -5.5);
      ctx.lineTo(8.5, -4.5);
      ctx.fill();
      ctx.restore();
    }
  },
  // Épica: olas que dan la vuelta al avatar, con espuma.
  "aro-de-olas": (ctx, t) => {
    const capa = (base: number, amp: number, n: number, vel: number, color: string, espuma: boolean) => {
      ctx.beginPath();
      for (let k = 0; k <= 120; k++) {
        const a = (k / 120) * TAU, p = en(a, base + amp * Math.sin(a * n - t * TAU * vel));
        k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      }
      ctx.closePath();
      if (espuma) {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.stroke();
      }
      ctx.arc(CX, CY, R - 2, 0, TAU, true);
      ctx.fillStyle = color;
      ctx.fill("evenodd");
    };
    capa(R + 18, 4, 9, 1, "#0E4A8C", false);
    capa(R + 13, 3.5, 12, 2, "#1E9FD9", false);
    capa(R + 8, 3, 15, 3, "#7FD6F5", true);
  },
  // Épica: farolillos que cuelgan alrededor y se mecen.
  "aro-de-farolillos": (ctx, t) => {
    anillo(ctx, R - 2, R + 5, "#2A1A10");
    const cols = ["#E0383E", "#FF9F1C", "#F5C542"];
    for (let k = 0; k < 9; k++) {
      const a = Math.PI + 0.25 + (k / 8) * (Math.PI - 0.5), p = en(a, R + 4);
      const mece = Math.sin((t + k * 0.13) * TAU) * 0.12, brillo = 0.6 + 0.4 * Math.sin((t * 2 + k * 0.3) * TAU);
      const col = cols[k % 3]!;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(mece);
      ctx.strokeStyle = "#2A1A10";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -6);
      ctx.stroke();
      ctx.shadowColor = col;
      ctx.shadowBlur = 12 * brillo;
      ctx.beginPath();
      ctx.ellipse(0, -16, 9, 11, 0, 0, TAU);
      const g = ctx.createRadialGradient(0, -16, 1, 0, -16, 11);
      g.addColorStop(0, rgba("#FFF4C8", 0.7 + 0.3 * brillo));
      g.addColorStop(1, col);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#1A1210";
      ctx.fillRect(-5, -28, 10, 2.5);
      ctx.fillRect(-5, -6, 10, 2.5);
      ctx.restore();
    }
  },
  // Épica: atunes que nadan en círculo alrededor del avatar.
  "aro-de-atunes": (ctx, t) => {
    anillo(ctx, R - 2, R + 8, "rgba(30,90,160,0.9)");
    for (let k = 0; k < 5; k++) {
      enAro(ctx, fase(k / 5 + t / 5), R + 20, () => {
        const l = 46, h = 13, cola = Math.sin(fase(t * 5)) * 0.35;
        ctx.beginPath();
        ctx.moveTo(l * 0.5, 0);
        ctx.bezierCurveTo(l * 0.3, -h, -l * 0.25, -h * 0.9, -l * 0.38, 0);
        ctx.bezierCurveTo(-l * 0.25, h * 0.9, l * 0.3, h, l * 0.5, 0);
        const g = ctx.createLinearGradient(0, -h, 0, h);
        g.addColorStop(0, "#1E3A6E");
        g.addColorStop(0.5, "#5A7AB0");
        g.addColorStop(1, "#F2F6FA");
        ctx.fillStyle = g;
        ctx.fill();
        ctx.save();
        ctx.translate(-l * 0.38, 0);
        ctx.rotate(cola);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-5, -6, -9, -14);
        ctx.quadraticCurveTo(-5, 0, -9, 14);
        ctx.quadraticCurveTo(-5, 6, 0, 0);
        ctx.fillStyle = "#1E3A6E";
        ctx.fill();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(l * 0.33, -2, 1.8, 0, TAU);
        ctx.fillStyle = "#0A0E1A";
        ctx.fill();
      });
    }
  },
  // Épica: burbujas de soda que suben alrededor del aro de vidrio.
  "aro-de-burbujas": (ctx, t) => {
    anillo(ctx, R - 2, R + 12, "rgba(127,224,240,0.55)");
    ctx.beginPath();
    ctx.arc(CX, CY, R + 12, 0, TAU);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 26; k++) {
      const f = (t + rnd(k)) % 1, a = rnd(k + 30) * TAU, p = en(a, R + 8 + f * 26);
      ctx.strokeStyle = `rgba(230,255,255,${0.9 * (1 - f)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.5 + (k % 4), 0, TAU);
      ctx.stroke();
    }
  },
  // Legendaria: collar de perlas sobre oro, con una corona arriba y un brillo que gira.
  "aro-de-perlas": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = "#FFE14D";
    ctx.shadowBlur = 14;
    anillo(ctx, R - 2, R + 8, gradient(ctx, CX - R, 0, R * 2, ORO));
    ctx.restore();
    for (let k = 0; k < 40; k++) {
      const p = en((k / 40) * TAU, R + 12);
      const g = ctx.createRadialGradient(p.x - 1.5, p.y - 1.5, 0.5, p.x, p.y, 5);
      g.addColorStop(0, "#FFFFFF");
      g.addColorStop(1, "#E0D4C0");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.6, 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.arc(CX, CY, R + 4, fase(t), fase(t) + 0.45);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.stroke();
    ctx.restore();
    // Corona.
    const s = 22, x = CX + 54, y = CY - R - 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.45);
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
    ctx.beginPath();
    ctx.arc(0, s * 0.15, 4, 0, TAU);
    ctx.fillStyle = "#E0383E";
    ctx.fill();
    ctx.restore();
  },
  // Legendaria: halo de Haku arriba del avatar y una luz blanca que respira.
  "aro-halo": (ctx, t) => {
    const b = 0.5 + 0.5 * Math.sin(t * TAU);
    ctx.save();
    ctx.shadowColor = "#FFF6C2";
    ctx.shadowBlur = 16 + 16 * b;
    anillo(ctx, R - 2, R + 7, gradient(ctx, CX - R, 0, R * 2, ["#E8E8F4", "#FFFFFF", "#FFF1B0", "#FFFFFF"]));
    ctx.restore();
    const hy = CY - R - 16 + 3 * Math.sin(t * TAU);
    ctx.save();
    ctx.shadowColor = "#FFE14D";
    ctx.shadowBlur = 16;
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#FFE9A0";
    ctx.beginPath();
    ctx.ellipse(CX, hy, 58, 12, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(CX, hy, 58, 12, 0, fase(t), fase(t) + 0.9);
    ctx.stroke();
  },
  // Legendaria: fuegos artificiales que estallan alrededor del avatar.
  "aro-de-fuegos": (ctx, t) => {
    anillo(ctx, R - 2, R + 6, "#0A0C2A");
    const cols = ["#FF5F7A", "#5FD3FF", "#F5C542", "#7FE08A", "#C77DFF"];
    for (let k = 0; k < 5; k++) {
      const p = en((k / 5) * TAU - Math.PI / 2, R + 22);
      estallido(ctx, p.x, p.y, 26, (t * 2 + k / 5) % 1, cols[k]!, 12);
    }
    ctx.save();
    ctx.setLineDash([2, 8]);
    ctx.lineCap = "round";
    ctx.lineDashOffset = -t * 60;
    ctx.beginPath();
    ctx.arc(CX, CY, R + 3, 0, TAU);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#F5C542";
    ctx.stroke();
    ctx.restore();
  },
  // Mítica: atardecer tropical que gira sus colores, con destellos que titilan alrededor.
  "aro-atardecer": (ctx, t) => {
    ctx.save();
    ctx.shadowColor = "#FF9F1C";
    ctx.shadowBlur = 18;
    anillo(ctx, R - 2, R + 12, conico(ctx, ATARDECER, t * TAU, 2));
    ctx.restore();
    // Destellos de cuatro puntas en los colores del atardecer, cada uno en su lugar, meciéndose y titilando (si
    // dieran la vuelta cambiarían de color al cerrar el bucle).
    for (let k = 0; k < 10; k++) {
      const p = en(fase(k / 10 + 0.012 * Math.sin(t * TAU)), R + 22), b = 0.6 + 0.4 * Math.sin(fase(t * 2 + k / 2));
      const col = ATARDECER[k % 5]!, r = 9 * b;
      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = 12;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.quadraticCurveTo(p.x, p.y, p.x + r, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + r);
      ctx.quadraticCurveTo(p.x, p.y, p.x - r, p.y);
      ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - r);
      ctx.fill();
      ctx.restore();
    }
  },
};

// ───────────────────────── efectos de nombre ─────────────────────────

/** Degradado que avanza un ancho del nombre por bucle (mismo truco que la T2: cuatro repeticiones). */
function corrido(ctx: SKRSContext2D, x: number, w: number, t: number, colores: string[]) {
  const g = ctx.createLinearGradient(x - 2 * w + t * w, 0, x + 2 * w + t * w, 0);
  const n = colores.length;
  for (let k = 0; k <= 4 * n; k++) g.addColorStop(k / (4 * n), colores[k % n]!);
  return g;
}

/** Contorno grueso detrás de las letras. */
function contorno(color: string, grosor = 0.16, sombra?: string): NameStyle["back"] {
  return (ctx, text, x, y, size) => {
    ctx.save();
    ctx.lineJoin = "round";
    if (sombra) {
      ctx.fillStyle = sombra;
      ctx.strokeStyle = sombra;
      ctx.lineWidth = size * grosor;
      ctx.strokeText(text, x + size * 0.07, y + size * 0.07);
    }
    ctx.lineWidth = size * grosor;
    ctx.strokeStyle = color;
    ctx.strokeText(text, x, y);
    ctx.restore();
  };
}

export const NOMBRES_T3: Record<string, NameStyle> = {
  // ── Senbonzakura ──
  // Común: bermellón de torii con contorno negro.
  "nombre-de-laca": {
    paint: (ctx, _t, x, w) => void (ctx.fillStyle = gradient(ctx, x, 0, w, ["#E8503F", "#D9342B", "#FF7A5A"])),
    back: contorno("#1A0C0A", 0.14),
  },
  // Rara: oro de oficial con sombra azul marino.
  "oro-de-oficial": {
    paint: (ctx, _t, x, w) => {
      ctx.fillStyle = gradient(ctx, x, 0, w, ["#B8860B", "#FFF1B0", "#F5C542", "#FFE08A"]);
      ctx.shadowColor = "#141A3A";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 3;
    },
  },
  // Rara: rosa de cerezo con brillo blanco.
  sakura: {
    paint: (ctx, _t, x, w) => {
      ctx.fillStyle = gradient(ctx, x, 0, w, ["#FF8AB0", "#FFE6EE", "#FF8AB0"]);
      ctx.shadowColor = "#FFFFFF";
      ctx.shadowBlur = 10;
    },
  },
  // Épica: yozakura, blanco y lavanda que se mueven bajo la luna.
  yozakura: {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ["#FFFFFF", "#C9D6FF", "#FFD1E0"]);
      ctx.shadowColor = "#9FB4FF";
      ctx.shadowBlur = 14;
    },
  },
  // Épica: rosa con pétalos que caen detrás de las letras.
  "nombre-de-petalos": {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, [ROSA, "#FFFFFF", "#D94A7A"]);
      ctx.shadowColor = "#7A1E3E";
      ctx.shadowBlur = 8;
    },
    back: (ctx, text, x, y, size, t) => {
      const w = ctx.measureText(text).width;
      for (let k = 0; k < 9; k++) {
        const f = (t + rnd(k)) % 1;
        petalo(ctx, x + rnd(k + 10) * w, y - size * 1.05 + f * size * 1.3, 4.5, fase(t * 2 + k * 0.3), rgba(k % 2 ? ROSA : ROSA_CLARO, 0.9 * Math.sin(f * Math.PI)));
      }
    },
  },
  // Rara: amarillo eléctrico que destella dos veces por vuelta.
  relampago: {
    paint: (ctx, t, x, w) => {
      const f = (t * 2) % 1;
      ctx.fillStyle = gradient(ctx, x, 0, w, ["#F6C744", "#FFFFFF", "#F6C744"]);
      ctx.shadowColor = "#FFE14D";
      ctx.shadowBlur = f < 0.1 ? 26 : f < 0.18 ? 6 : f < 0.26 ? 20 : 6;
    },
    back: contorno("#141828", 0.12),
  },
  // Épica: carmesí de Tei, con un latido en el brillo.
  "latido-carmesi": {
    paint: (ctx, t, x, w) => {
      const b = 0.5 + 0.5 * Math.sin(t * TAU * 2);
      ctx.fillStyle = gradient(ctx, x, 0, w, ["#FF4A6A", "#FFC0CC", "#9A1430"]);
      ctx.shadowColor = "#FF4A6A";
      ctx.shadowBlur = 6 + 18 * b;
    },
  },
  // Épica: Ruko, la mitad del nombre azul y la otra roja.
  "nombre-mitad-y-mitad": {
    paint: (ctx, _t, x, w) => {
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, "#5B8CFF");
      g.addColorStop(0.499, "#9FC0FF");
      g.addColorStop(0.501, "#FF7A7A");
      g.addColorStop(1, "#E0383E");
      ctx.fillStyle = g;
      ctx.shadowColor = "#000000";
      ctx.shadowBlur = 8;
    },
  },
  // Común: durazno de Momo.
  durazno: { paint: (ctx, _t, x, w) => void (ctx.fillStyle = gradient(ctx, x, 0, w, ["#F07A8A", "#FFE6D0", "#FFB0A0"])) },
  // Rara: violeta de Defoko.
  "violeta-de-defoko": {
    paint: (ctx, _t, x, w) => {
      ctx.fillStyle = gradient(ctx, x, 0, w, ["#C9A0FF", "#FFFFFF", "#8A5CC7"]);
      ctx.shadowColor = "#4A2E7A";
      ctx.shadowBlur = 10;
    },
  },
  // Legendaria: neón naranja de Adachi Rei con una línea de escaneo que pasa.
  "neon-de-rei": {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ["#FF7A2F", "#FF7A2F", "#FFE6B0", "#FF7A2F"]);
      ctx.shadowColor = "#FF7A2F";
      ctx.shadowBlur = 16;
    },
    back: contorno("#1A1410", 0.1),
  },
  // Mítica: los colores de todo el elenco, que avanzan.
  "nombre-del-elenco": {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ELENCO);
      ctx.shadowColor = "#FFFFFF";
      ctx.shadowBlur = 12;
    },
  },
  // Mítica: los colores del Coro, que avanzan.
  "nombre-del-coro": {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, CORO);
      ctx.shadowColor = "#FFFFFF";
      ctx.shadowBlur = 12;
    },
  },

  // ── Verano ──
  // Común: arena de playa.
  arena: { paint: (ctx, _t, x, w) => void (ctx.fillStyle = gradient(ctx, x, 0, w, ["#E3C07E", "#FFF2D0", "#D9B26E"])) },
  // Común: sandía, rojo con contorno verde.
  "nombre-de-sandia": {
    paint: (ctx) => void (ctx.fillStyle = "#FF4A5A"),
    back: contorno("#2E8A3E", 0.18, "#1A4A22"),
  },
  // Rara: el mar, de azul a turquesa con contorno blanco.
  mar: {
    paint: (ctx, _t, x, w) => void (ctx.fillStyle = gradient(ctx, x, 0, w, ["#1E6FD9", "#39C5BB", "#7FD6F5"])),
    back: contorno("#FFFFFF", 0.14),
  },
  // Rara: helado de fresa, menta y vainilla con contorno de barquillo.
  helado: {
    paint: (ctx, _t, x, w) => void (ctx.fillStyle = gradient(ctx, x, 0, w, ["#FF9EC1", "#9FE8C8", "#FFF2C2"])),
    back: contorno("#8A5A20", 0.14),
  },
  // Rara: noche de verano, azul con brillo dorado de farolillo.
  "noche-de-verano": {
    paint: (ctx, _t, x, w) => {
      ctx.fillStyle = gradient(ctx, x, 0, w, ["#C9D6FF", "#FFFFFF", "#FFE9A8"]);
      ctx.shadowColor = "#FF9F1C";
      ctx.shadowBlur = 14;
    },
  },
  // Épica: soda, turquesa y blanco que corren con burbujas detrás.
  soda: {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ["#5FD3FF", "#FFFFFF", "#2EB8D9"]);
      ctx.shadowColor = "#2EB8D9";
      ctx.shadowBlur = 12;
    },
    back: (ctx, text, x, y, size, t) => {
      const w = ctx.measureText(text).width;
      ctx.save();
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 12; k++) {
        const f = (t + rnd(k)) % 1;
        ctx.strokeStyle = `rgba(200,250,255,${0.9 * Math.sin(f * Math.PI)})`;
        ctx.beginPath();
        ctx.arc(x + rnd(k + 20) * w, y + 4 - f * size * 1.1, 1.5 + (k % 3), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    },
  },
  // Épica: los colores del atardecer, que avanzan.
  "nombre-atardecer": {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ATARDECER);
      ctx.shadowColor = "#FF5F7A";
      ctx.shadowBlur = 12;
    },
  },
  // Legendaria: oro de playa con un brillo blanco que pasa.
  "oro-de-playa": {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ["#F5C542", "#F5C542", "#FFFFFF", "#F5C542", "#B8860B"]);
      ctx.shadowColor = "#B8860B";
      ctx.shadowBlur = 10;
    },
  },
  // Legendaria: fuegos artificiales, colores que avanzan y un brillo que cambia de color.
  "fuegos-artificiales": {
    paint: (ctx, t, x, w) => {
      const cols = ["#FF5F7A", "#5FD3FF", "#F5C542", "#7FE08A", "#C77DFF"];
      ctx.fillStyle = corrido(ctx, x, w, t, cols);
      ctx.shadowColor = cols[Math.floor(t * 5) % 5]!;
      ctx.shadowBlur = 18;
    },
  },
  // Mítica: tropical, todos los colores del verano con un contorno que los separa.
  tropical: {
    paint: (ctx, t, x, w) => {
      ctx.fillStyle = corrido(ctx, x, w, t, ["#FF5F7A", "#FFD23F", "#7FE08A", "#39C5BB", "#5FD3FF", "#C77DFF"]);
      ctx.shadowColor = "#FFFFFF";
      ctx.shadowBlur = 10;
    },
    back: contorno("#1A0E1E", 0.12),
  },
};
