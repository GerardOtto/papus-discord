// Imagen del roster (GyroP, 2 dic. 2026), con la marca del canal TetoCiencia (las plantillas del motor, como el arte de la
// Actividad de trivia en scripts/actividad_arte.py): degradado de vino a violeta marino con cuadrícula y destellos de 4
// puntas, títulos en Fredoka con contorno marino y sombra dura (la segunda línea en rosa), tarjetas oscuras redondeadas,
// el logo con las ondas y la franja azul-turquesa-rojo-amarillo-rosa al pie. Teto presenta la pantalla y reacciona.
// Arriba van los lugares de la pelea (P1 VS P2, los dos equipos o el jefe contra su equipo) y abajo la cuadrícula de
// caras de la página, en el mismo orden que los botones (5 por fila). Texto centrado de verdad y recortado si no cabe.
import { readFileSync } from "node:fs";
import path from "node:path";
import { createCanvas, GlobalFonts, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { fitText, FONT, roundRect } from "../levels/card";
import type { ModoRoster } from "./roster";

const WEB = path.resolve(import.meta.dirname, "../../assets/actividad/web");
GlobalFonts.registerFromPath(path.join(WEB, "fredoka-latin-700-normal.woff2"), "Fredoka TC");
GlobalFonts.registerFromPath(path.join(WEB, "inter-latin-600-normal.woff2"), "Inter TC");
/** Títulos y nombres (Fredoka, como el logotipo) y textos chicos (Inter); con respaldo para tildes y emojis. */
const FREDOKA = `"Fredoka TC", ${FONT}`;
const INTER = `"Inter TC", ${FONT}`;

// Paleta de las plantillas del canal (la misma de scripts/actividad_arte.py).
const VINO = "#662338";
const MARINO = "#2c2347";
const ROJIZO = "#752d3d";
const CONTORNO = "#111833";
const ROSA = "#e285b2";
const AMARILLO = "#f6c744";
const TURQUESA = "#39c5bb";
const ROJO = "#e5323f";
const FRANJA = ["#3d7bff", TURQUESA, ROJO, AMARILLO, ROSA];
/** Rojo Teto y rojo oscuro de la paleta de la marca (los de los taladros). */
const ROJO_TETO = "#e91e3a";
const ROJO_OSCURO = "#b71234";

const W = 1000;
const COLS = 5;
const TILE_W = 176;
const TILE_H = 204;
const GAP = 14;
const MARGIN = (W - COLS * TILE_W - (COLS - 1) * GAP) / 2;
/** Alto de la cabecera (título, Teto y lugares). */
const HEAD = 462;
/** Alto del pie (logo y ayuda) sin la franja. */
const PIE = 92;
const FRANJA_H = 12;

export interface CaraRoster {
  id: string;
  name: string;
  /** #RRGGBB */
  color: string;
  /** Archivo del avatar (cuadrado). */
  avatar: string;
}

export interface LugarImagen {
  etiqueta: string;
  cara: CaraRoster | null;
}

export interface RosterImagen {
  modo: ModoRoster;
  lugares: LugarImagen[];
  /** Lugar que toca llenar (-1 = todos llenos). */
  activo: number;
  /** Caras de la página, en el orden de los botones. */
  caras: CaraRoster[];
  /** Etiqueta del lugar de cada cara ya elegida (por id). */
  marcas: Record<string, string>;
  pagina: number;
  paginas: number;
  /** Primera línea del título (blanca) y segunda (rosa), como en las plantillas. */
  titulo: string;
  subtitulo: string;
}

/** Las imágenes se leen una vez (el roster se redibuja en cada toque). */
const cache = new Map<string, Promise<Image>>();
const imagen = (file: string) => {
  let p = cache.get(file);
  if (!p) {
    p = loadImage(readFileSync(file));
    cache.set(file, p);
    p.catch(() => cache.delete(file));
  }
  return p;
};

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex: string, f: number, a = 1): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  const [r, g, b] = rgb(hex);
  return `rgba(${c(r)}, ${c(g)}, ${c(b)}, ${a})`;
}

/**
 * Texto estilo plantilla: relleno, contorno marino grueso y sombra dura abajo. Se achica hasta caber en `maxW` (y si
 * aun así no cabe, se recorta). `x` = centro, o borde izquierdo con `izquierda`. Centrado por su dibujo, no por la caja.
 */
function texto(ctx: SKRSContext2D, t: string, x: number, cy: number, o: { size: number; min?: number; maxW: number; fill: string; stroke?: number; family?: string; izquierda?: boolean }): void {
  const family = o.family ?? FREDOKA;
  let s = o.size;
  const set = () => (ctx.font = `bold ${s}px ${family}`);
  set();
  const stroke = (k: number) => (o.stroke === undefined ? Math.max(2, Math.round(k * 0.16)) : o.stroke);
  while (s > (o.min ?? 10) && ctx.measureText(t).width + stroke(s) * 2 > o.maxW) {
    s--;
    set();
  }
  const sw = stroke(s);
  const txt = fitText(ctx, t, o.maxW - sw * 2);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText(txt);
  const w = m.actualBoundingBoxRight - m.actualBoundingBoxLeft;
  const ox = (o.izquierda ? x + sw : x - w / 2) - m.actualBoundingBoxLeft;
  const oy = cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.save();
  ctx.lineJoin = "round";
  if (sw > 0) {
    ctx.lineWidth = sw * 2;
    ctx.strokeStyle = CONTORNO;
    ctx.fillStyle = CONTORNO;
    // Sombra dura abajo.
    ctx.strokeText(txt, ox, oy + sw * 0.8);
    ctx.fillText(txt, ox, oy + sw * 0.8);
    ctx.strokeText(txt, ox, oy);
  }
  ctx.fillStyle = o.fill;
  ctx.fillText(txt, ox, oy);
  ctx.restore();
}

/** Fondo de las plantillas: vino arriba a la izquierda, violeta marino al centro, rojizo abajo a la derecha; cuadrícula. */
function fondo(ctx: SKRSContext2D, w: number, h: number): void {
  ctx.fillStyle = MARINO;
  ctx.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, r: number, color: string, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, shade(color, 0, a));
    g.addColorStop(1, shade(color, 0, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  };
  glow(w * 0.15, h * 0.08, w * 1.0, VINO, 0.95);
  glow(w * 0.18, h * 0.06, w * 0.45, "#8a2738", 0.55);
  glow(w * 0.85, h * 0.32, w * 0.5, "#6f4a78", 0.45);
  glow(w * 0.2, h * 0.62, w * 0.55, "#1e2f52", 0.6);
  glow(w * 1.0, h * 1.0, w * 0.85, ROJIZO, 0.8);
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.07)";
  ctx.lineWidth = 2;
  const step = 50;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Estrella de 4 puntas de las plantillas, con brillo. */
function destello(ctx: SKRSContext2D, x: number, y: number, r: number, color: string): void {
  const k = r * 0.22;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 0.9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + k, y - k);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + k, y + k);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - k, y + k);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - k, y - k);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Taladro de Teto: espiral roja con contorno marino, como la del logo («teto◎ciencia») y los íconos de la marca.
 * `vueltas` = cuántas vueltas da; `giro` = ángulo inicial.
 */
function taladro(ctx: SKRSContext2D, cx: number, cy: number, r: number, vueltas = 2.4, giro = 0): void {
  const fin = vueltas * Math.PI * 2;
  const trazo = () => {
    ctx.beginPath();
    for (let t = 0; t <= fin; t += 0.08) {
      const rr = r * (0.12 + (0.88 * t) / fin);
      const x = cx + Math.cos(t + giro) * rr;
      const y = cy + Math.sin(t + giro) * rr;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  };
  const ancho = Math.max(4, r * 0.2);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Disco rojo oscuro de fondo, contorno marino y la espiral encima.
  ctx.beginPath();
  ctx.arc(cx, cy, r + ancho * 0.9, 0, Math.PI * 2);
  ctx.fillStyle = CONTORNO;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r + ancho * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = ROJO_OSCURO;
  ctx.fill();
  trazo();
  ctx.strokeStyle = CONTORNO;
  ctx.lineWidth = ancho * 1.9;
  ctx.stroke();
  trazo();
  ctx.strokeStyle = ROJO_TETO;
  ctx.lineWidth = ancho;
  ctx.stroke();
  ctx.restore();
}

/** Tarjeta oscura translúcida de esquinas redondas (como la de las plantillas). */
function tarjeta(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, a = 0.82): void {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = `rgba(26, 18, 46, ${a})`;
  ctx.fill();
}

/** Círculo de un lugar: la cara elegida o un «?» si está vacío; el que toca llenar brilla en amarillo. */
function lugar(ctx: SKRSContext2D, img: Image | null, l: LugarImagen, cx: number, cy: number, r: number, activo: boolean, ancho: number): void {
  const aro = activo ? AMARILLO : (l.cara?.color ?? "#6b6488");
  ctx.save();
  if (activo || l.cara) {
    ctx.shadowColor = aro;
    ctx.shadowBlur = activo ? 36 : 18;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r + 13, 0, Math.PI * 2);
  ctx.fillStyle = CONTORNO;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
  ctx.fillStyle = aro;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = CONTORNO;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#1a122e";
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (img) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
  if (!img) texto(ctx, "?", cx, cy, { size: Math.round(r * 1.05), maxW: r * 2, fill: activo ? AMARILLO : "#5d5680" });
  const grande = r >= 80;
  const y = cy + r + (grande ? 38 : 32);
  texto(ctx, l.cara?.name ?? l.etiqueta, cx, y, { size: grande ? 30 : 22, min: 12, maxW: ancho, fill: l.cara ? "#ffffff" : activo ? AMARILLO : "#a49cc4" });
  if (l.cara) texto(ctx, l.etiqueta, cx, y + (grande ? 32 : 26), { size: grande ? 20 : 16, min: 10, maxW: ancho, fill: ROSA, stroke: 3 });
}

/** «VS» en rojo Teto con contorno marino, sombra dura y dos destellos. */
function vs(ctx: SKRSContext2D, cx: number, cy: number, size: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.08);
  texto(ctx, "VS", 0, 0, { size, maxW: size * 2.2, fill: ROJO, stroke: Math.round(size * 0.13) });
  ctx.restore();
  destello(ctx, cx + size * 0.75, cy - size * 0.55, size * 0.22, AMARILLO);
  destello(ctx, cx - size * 0.8, cy + size * 0.5, size * 0.14, "#ffffff");
}

/** Posiciones (cx, cy, r, ancho del nombre) de los lugares en la cabecera, por modo. */
function posiciones(modo: ModoRoster, n: number): [number, number, number, number][] {
  const cy = 272;
  if (modo === "1vs1") return [[W * 0.25, cy, 88, 330], [W * 0.75, cy, 88, 330]];
  if (modo === "2vs2") return [[W * 0.13, cy, 64, 180], [W * 0.33, cy, 64, 180], [W * 0.67, cy, 64, 180], [W * 0.87, cy, 64, 180]];
  // Raid: el jefe grande a la izquierda y el equipo a la derecha, cada uno con su ancho para el nombre.
  const equipo = n - 1;
  const x0 = W * 0.42;
  const paso = (W - 16 - x0) / equipo;
  const r = Math.min(60, paso / 2 - 16);
  return [[W * 0.18, cy, 92, 320], ...Array.from({ length: equipo }, (_, k) => [x0 + paso * (k + 0.5), cy + 8, r, paso - 6] as [number, number, number, number])];
}

/** Teto presenta: presumida mientras se elige, en shock eligiendo jefe, riendo cuando está todo listo. */
function animoDeTeto(d: RosterImagen): string {
  if (d.activo < 0) return "teto-riendo.webp";
  if (d.modo === "jefe" && d.activo === 0) return "teto-shock.webp";
  return d.modo === "1vs1" ? "teto-presumida.webp" : "teto-nerd.webp";
}

export async function rosterImage(d: RosterImagen): Promise<Buffer> {
  const filas = Math.max(1, Math.ceil(d.caras.length / COLS));
  const gridH = filas * TILE_H + (filas - 1) * GAP;
  const H = HEAD + gridH + PIE + FRANJA_H;
  const c = createCanvas(W, H);
  const ctx = c.getContext("2d");
  fondo(ctx, W, H);
  // Destellos como los de las plantillas (blanco, amarillo, turquesa y rosa).
  destello(ctx, 42, 34, 16, "#ffffff");
  destello(ctx, W * 0.62, 30, 11, AMARILLO);
  destello(ctx, W - 30, HEAD + gridH * 0.55, 12, TURQUESA);
  destello(ctx, 18, HEAD + gridH * 0.8, 10, ROSA);

  const [teto, logo] = await Promise.all([imagen(path.join(WEB, animoDeTeto(d))).catch(() => null), imagen(path.join(WEB, "logo.webp")).catch(() => null)]);

  // Título de dos líneas a la izquierda (blanco y rosa, como «¿Te gustó? / Hay más») y Teto a la derecha.
  const tituloW = W - 290;
  texto(ctx, d.titulo, 36, 62, { size: 50, min: 24, maxW: tituloW, fill: "#ffffff", izquierda: true });
  texto(ctx, d.subtitulo, 36, 122, { size: 40, min: 20, maxW: tituloW, fill: ROSA, izquierda: true });
  if (teto) {
    const th = 176;
    const tw = (teto.width * th) / teto.height;
    const tx = W - tw - 26;
    // Tarjeta detrás de Teto, como el sticker de las plantillas.
    ctx.save();
    ctx.shadowColor = "rgba(8,6,20,0.6)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(teto, tx, 10, tw, th);
    ctx.restore();
  }

  // Cabecera con los lugares, sobre una tarjeta oscura.
  tarjeta(ctx, 16, 176, W - 32, HEAD - 192, 28, 0.55);
  const pos = posiciones(d.modo, d.lugares.length);
  const imgs = await Promise.all(d.lugares.map((l) => (l.cara ? imagen(l.cara.avatar).catch(() => null) : Promise.resolve(null))));
  d.lugares.forEach((l, k) => {
    const [cx, cy, r, ancho] = pos[k]!;
    lugar(ctx, imgs[k] ?? null, l, cx, cy, r, k === d.activo, ancho);
  });
  if (d.modo === "1vs1") vs(ctx, W / 2, 268, 78);
  else if (d.modo === "2vs2") vs(ctx, W / 2, 268, 62);
  else vs(ctx, W * 0.335, 268, 52);
  // Taladros de Teto: en dos esquinas de la tarjeta de los lugares.
  taladro(ctx, W - 40, HEAD - 34, 34, 2.4, 1.2);
  taladro(ctx, 34, 196, 22, 2.2, 0.4);

  // Cuadrícula de caras: tarjetas oscuras con contorno marino y el color del personaje.
  const caras = await Promise.all(d.caras.map((x) => imagen(x.avatar).catch(() => null)));
  d.caras.forEach((x, k) => {
    const tx = MARGIN + (k % COLS) * (TILE_W + GAP);
    const ty = HEAD + Math.floor(k / COLS) * (TILE_H + GAP);
    const marca = d.marcas[x.id];
    // Sombra dura (como el texto) y contorno marino.
    roundRect(ctx, tx, ty + 6, TILE_W, TILE_H, 18);
    ctx.fillStyle = CONTORNO;
    ctx.fill();
    ctx.save();
    if (marca) {
      ctx.shadowColor = AMARILLO;
      ctx.shadowBlur = 22;
    }
    roundRect(ctx, tx, ty, TILE_W, TILE_H, 18);
    ctx.fillStyle = marca ? AMARILLO : CONTORNO;
    ctx.fill();
    ctx.restore();
    const b = marca ? 6 : 4;
    ctx.save();
    roundRect(ctx, tx + b, ty + b, TILE_W - b * 2, TILE_H - b * 2, 14);
    const tg = ctx.createLinearGradient(tx, ty, tx, ty + TILE_H);
    tg.addColorStop(0, shade(x.color, -0.25));
    tg.addColorStop(1, shade(x.color, -0.75));
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.clip();
    const img = caras[k];
    if (img) ctx.drawImage(img, tx + b, ty + b, TILE_W - b * 2, TILE_W - b * 2);
    if (marca) {
      ctx.fillStyle = "rgba(17,24,51,0.35)";
      ctx.fillRect(tx, ty, TILE_W, TILE_H);
    }
    // Banda del nombre: oscura, con una línea del color del personaje arriba.
    const by = ty + TILE_H - 46;
    ctx.fillStyle = "rgba(26,18,46,0.9)";
    ctx.fillRect(tx, by, TILE_W, 46);
    ctx.fillStyle = x.color;
    ctx.fillRect(tx, by, TILE_W, 4);
    ctx.restore();
    texto(ctx, x.name, tx + TILE_W / 2, by + 24, { size: 22, min: 11, maxW: TILE_W - 14, fill: "#ffffff", stroke: 3 });
    if (marca) {
      // Etiqueta del lugar: píldora rosa con contorno marino.
      ctx.font = `bold 19px ${FREDOKA}`;
      const w = Math.min(TILE_W - 20, ctx.measureText(marca).width + 28);
      const px = tx + (TILE_W - w) / 2;
      roundRect(ctx, px - 3, ty + 11, w + 6, 38, 19);
      ctx.fillStyle = CONTORNO;
      ctx.fill();
      roundRect(ctx, px, ty + 14, w, 32, 16);
      ctx.fillStyle = ROSA;
      ctx.fill();
      texto(ctx, marca, tx + TILE_W / 2, ty + 30, { size: 19, min: 10, maxW: w - 10, fill: "#ffffff", stroke: 3 });
    }
  });

  // Pie: logo con las ondas a la izquierda y la ayuda a la derecha.
  const py = HEAD + gridH + 20;
  if (logo) {
    const lh = 50;
    const lw = (logo.width * lh) / logo.height;
    ctx.drawImage(logo, MARGIN, py + (PIE - 20 - lh) / 2, lw, lh);
  }
  const ayudaX = MARGIN + 340;
  const ayudaW = W - MARGIN - ayudaX;
  const lineas = [d.paginas > 1 ? `Página ${d.pagina + 1} de ${d.paginas} · usa las flechas para ver a los demás` : "Están todos en esta página", "Toca una cara para elegirla · lo vacío sale al azar"];
  lineas.forEach((t, k) => texto(ctx, t, ayudaX + ayudaW / 2, py + 22 + k * 28, { size: 18, min: 10, maxW: ayudaW, fill: k ? "#c9c2e6" : AMARILLO, family: INTER, stroke: 0 }));

  // Franja de colores al pie.
  const seg = W / FRANJA.length;
  FRANJA.forEach((col, k) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(k * seg), H - FRANJA_H, Math.round(seg) + 1, FRANJA_H);
  });
  return c.toBuffer("image/png");
}
