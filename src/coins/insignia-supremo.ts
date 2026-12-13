// Dibujos de insignias compartidos entre scripts/coleccion.ts y la propuesta de la próxima temporada (11 dic. 2026):
// el corazón de las «Fan de…» y la insignia «Fan supremo». Movidos sin cambios desde scripts/coleccion.ts.
import { createCanvas, type SKRSContext2D } from "@napi-rs/canvas";
import { FONT } from "../levels/card";

export function heartPath(ctx: SKRSContext2D, cx: number, cy: number, w: number): void {
  // Corazón de dos lóbulos (curvas de Bézier), de ancho w, centrado en (cx, cy).
  const h = w * 0.9, top = cy - h / 2, x0 = cx - w / 2;
  ctx.beginPath();
  ctx.moveTo(cx, top + h * 0.27);
  ctx.bezierCurveTo(cx, top + h * 0.02, x0, top - h * 0.02, x0, top + h * 0.3);
  ctx.bezierCurveTo(x0, top + h * 0.58, cx - w * 0.2, top + h * 0.78, cx, top + h);
  ctx.bezierCurveTo(cx + w * 0.2, top + h * 0.78, cx + w / 2, top + h * 0.58, cx + w / 2, top + h * 0.3);
  ctx.bezierCurveTo(cx + w / 2, top - h * 0.02, cx, top + h * 0.02, cx, top + h * 0.27);
  ctx.closePath();
}

/**
 * Insignia «Fan supremo» (elegida por GyroP el 23 nov. 2026, variante A): corazón de gema facetada del color del
 * Vocaloid, borde y corona de oro, destellos y «SUPREMO». 128 px, fondo transparente.
 */
export function corazonSupremo(color: string): Buffer {
  const N = 128, c = createCanvas(N, N), ctx = c.getContext("2d");
  const cx = N / 2, cy = N / 2 + N * 0.08, w = N * 0.78;
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, N * 0.46);
  halo.addColorStop(0, `${color}88`);
  halo.addColorStop(1, `${color}00`);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, N, N);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = N * 0.06;
  heartPath(ctx, cx, cy, w);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
  // Facetas de gema
  ctx.save();
  heartPath(ctx, cx, cy, w);
  ctx.clip();
  const top = cy - w * 0.45;
  const facetas: [number, number, number, number, number, number, string][] = [
    [cx, top + w * 0.25, cx - w / 2, top + w * 0.28, cx - w * 0.15, cy + w * 0.1, "rgba(255,255,255,0.35)"],
    [cx, top + w * 0.25, cx + w / 2, top + w * 0.28, cx + w * 0.15, cy + w * 0.1, "rgba(255,255,255,0.12)"],
    [cx - w * 0.15, cy + w * 0.1, cx + w * 0.15, cy + w * 0.1, cx, cy + w * 0.5, "rgba(0,0,0,0.25)"],
    [cx - w / 2, top + w * 0.28, cx - w * 0.15, cy + w * 0.1, cx, cy + w * 0.5, "rgba(0,0,0,0.12)"],
  ];
  for (const [a, b, c2, d, e, f, col] of facetas) {
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(c2, d);
    ctx.lineTo(e, f);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  ctx.restore();
  const oro = ctx.createLinearGradient(0, 0, N, N);
  oro.addColorStop(0, "#fff2b0");
  oro.addColorStop(0.5, "#ffc93c");
  oro.addColorStop(1, "#b87a00");
  heartPath(ctx, cx, cy, w);
  ctx.lineWidth = N * 0.035;
  ctx.strokeStyle = oro;
  ctx.stroke();
  // Corona
  const crY = N * 0.2, crW = N * 0.42;
  ctx.beginPath();
  ctx.moveTo(cx - crW / 2, crY + N * 0.1);
  ctx.lineTo(cx - crW / 2, crY - N * 0.02);
  ctx.lineTo(cx - crW / 4, crY + N * 0.05);
  ctx.lineTo(cx, crY - N * 0.08);
  ctx.lineTo(cx + crW / 4, crY + N * 0.05);
  ctx.lineTo(cx + crW / 2, crY - N * 0.02);
  ctx.lineTo(cx + crW / 2, crY + N * 0.1);
  ctx.closePath();
  ctx.fillStyle = oro;
  ctx.fill();
  ctx.lineWidth = N * 0.012;
  ctx.strokeStyle = "#7a4d00";
  ctx.stroke();
  // Destellos
  const destello = (x: number, y: number, r: number, col: string) => {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.3 : r;
      if (k) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };
  destello(N * 0.82, N * 0.3, N * 0.07, "#ffffff");
  destello(N * 0.16, N * 0.62, N * 0.05, "#fff6c8");
  // «SUPREMO», centrado por su dibujo real
  ctx.font = `900 ${Math.round(N * 0.105)}px "Bahnschrift", "Segoe UI", ${FONT}`;
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(30,10,40,0.85)";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText("SUPREMO");
  const tx = cx - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 + m.actualBoundingBoxLeft;
  // Centro del texto a la altura que marcó GyroP (parte alta del corazón, 23 nov. 2026).
  const ty = cy - N * 0.085 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.strokeText("SUPREMO", tx, ty);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("SUPREMO", tx, ty);
  return c.toBuffer("image/png");
}
