// Temporada 2 de las Shaulitas (pedido de GyroP, 13 nov. 2026): fondos de tarjeta animados con renders. Cada fondo
// = una escena animada de src/coins/efectos.ts (nieve, truenos, fuego de colores…) + una capa transparente con los
// personajes, que arma este script en assets/coleccion/fondos/t2/<id>.png. Los renders salen de:
//   navidad:<bot>/<reaccion>  -> assets/bots/navidad/renders/<bot>_<reaccion>.png (Diva-a-Render, make_avatars --navidad)
//   motor:<look>/<reaccion>   -> $ENGINE_DIR/assets/characters/<look>/<reaccion>.png (solo lectura; los de los episodios)
// Uso: npm run temporada2                       -> capas de todos los fondos
//      npm run temporada2 -- --muestras <dir>   -> además, una tarjeta GIF de muestra por fondo y una hoja con todos
//      npm run temporada2 -- <id>…              -> solo esos
//      npm run temporada2 -- --utau             -> la propuesta de los modelos UTAU (FONDOS_UTAU)
//      npm run temporada2 -- --t3 [--muestras docs/propuestas/t3/muestras] -> la próxima temporada (FONDOS_T3, marcos F2nd)
//      npm run temporada2 -- --verano [--muestras docs/propuestas/t3/muestras] -> temporada de verano (FONDOS_VERANO)
//      npm run temporada2 -- --t3|--verano --insignias -> insignias dibujadas y títulos en docs/propuestas/t3 (insignias/, titulos/)
//      npm run temporada2 -- --t3|--verano --arte --muestras docs/propuestas/t3/arte -> bordes, barras, aros y nombres
//      (toda la propuesta, T3 y verano, queda en una sola página: docs/propuestas/t3/index.html)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, type Image, type SKRSContext2D } from "@napi-rs/canvas";
import { escena } from "../src/coins/equip";
import { CARD_H, CARD_W, renderCardAny } from "../src/levels/card";
import { loadConfig, loadDotEnv } from "../src/config";

loadDotEnv();
const ROOT = path.resolve(import.meta.dirname, "..");
const ENGINE = loadConfig().engineDir;
const OUT_T2 = path.join(ROOT, "assets/coleccion/fondos/t2");

import { AROS, BARRAS, BORDES, NOMBRES } from "../src/coins/arte";
import type { CardEquip } from "../src/levels/card";
import { INSIGNIAS_T2 } from "../src/coins/arte-t2-extra";
import { spawnSync } from "node:child_process";
import { ARTE_T3, FONDO_INSIGNIAS_T3, FONDOS_T3, FONDOS_VERANO, INSIGNIAS_DIBUJADAS_T3, TITULOS_T3, type ArteT3, type InsigniaT3, type TituloT3 } from "./temporada3-catalogo";
import { INSIGNIAS_T3 } from "../src/coins/arte-t3-insignias";
import { RAREZA_COLOR } from "../src/coins/rules";
import { ARTE_T2, FONDOS_NOVIOS, FONDOS_PV, FONDOS_T2, FONDOS_UTAU, INSIGNIAS_DIBUJADAS_T2, PVS, TEXTOS_T2, type ArteT2, type FondoPV, type FondoT2 } from "./temporada2-catalogo";

function fuente(ref: string): string {
  const [origen, resto] = ref.split(":") as [string, string];
  const [quien, reaccion] = resto.split("/") as [string, string];
  if (origen === "navidad") return path.join(ROOT, "assets/bots/navidad/renders", `${quien}_${reaccion}.png`);
  if (origen === "modelo") return path.join(ROOT, "assets/coleccion/renders", `${quien}_${reaccion}.png`);
  if (origen === "novios") return path.join(ROOT, "assets/bodas/novios", quien, `${reaccion}.png`);
  if (origen === "motor") return path.join(ENGINE, "assets/characters", quien, `${reaccion}.png`);
  // Marcos normalizados de los renders F2nd (scripts/normalizar_f2nd.py): misma cara, misma altura (11 dic. 2026).
  if (origen === "f2nd") return path.join(ROOT, "assets/coleccion/f2nd", `${quien}_${reaccion}.png`);
  // Fotos recortadas de los luchadores invitados (assets/peleas/fuentes/<nombre>.png): Abo, 11 dic. 2026.
  if (origen === "peleas") return path.join(ROOT, "assets/peleas/fuentes", `${quien}.png`);
  throw new Error(`Origen desconocido: ${ref}`);
}

interface Pj {
  img: Image;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  marco?: boolean;
}

/** Render recortado a su contorno real (los PNG traen mucho aire transparente). */
async function cargar(ref: string): Promise<Pj> {
  const file = fuente(ref);
  if (!existsSync(file)) throw new Error(`Falta el render ${ref} (${file})`);
  const img = await loadImage(readFileSync(file));
  // Un marco F2nd se dibuja entero: recortarlo a la silueta deshace la normalización.
  if (ref.startsWith("f2nd:")) return { img, sx: 0, sy: 0, sw: img.width, sh: img.height, marco: true };
  const s = 256 / Math.max(img.width, img.height);
  const w = Math.round(img.width * s), h = Math.round(img.height * s);
  const c = createCanvas(w, h);
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  const a = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (a[(y * w + x) * 4 + 3]! > 24) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return { img, sx: x0 / s, sy: y0 / s, sw: (x1 - x0 + 1) / s, sh: (y1 - y0 + 1) / s };
}

function dibujar(ctx: SKRSContext2D, p: Pj, cx: number, top: number, h: number, espejo = false) {
  const w = (p.sw * h) / p.sh;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 18;
  if (espejo) {
    ctx.translate(cx * 2, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(p.img, p.sx, p.sy, p.sw, p.sh, cx - w / 2, top, w, h);
  ctx.restore();
}

/** Capa de personajes (1000×340, transparente): a la derecha, porque la izquierda la tapan el avatar y el texto. */
async function capa(f: FondoT2): Promise<Buffer> {
  const c = createCanvas(CARD_W, CARD_H);
  const ctx = c.getContext("2d");
  const pjs = await Promise.all(f.pjs.map(cargar));
  const n = pjs.length;
  const zone0 = n >= 3 ? 520 : 580, zone1 = CARD_W - 10;
  const mid = Math.floor((n - 1) / 2);
  const slotOf = (i: number) => (i === 0 ? mid : i % 2 ? mid + Math.ceil(i / 2) : mid - i / 2);
  for (const { p, i } of pjs.map((p, i) => ({ p, i })).reverse()) {
    // Ajuste a mano por personaje (pedidos de GyroP: correr a uno que se corta, igualar el tamaño de otro modelo…).
    const aj = f.ajustes?.[i] ?? {};
    const zona = (f.zona ?? [zone0, zone1]) as [number, number];
    const cx = (n === 1 ? zona[0] + (zona[1] - zona[0]) * 0.55 : zona[0] + ((slotOf(i) + 0.5) * (zona[1] - zona[0])) / n) + (aj.dx ?? 0);
    // Marcos F2nd: todos del mismo tamaño y a la misma altura (las caras quedan parejas); los demás, el de adelante
    // un poco más grande.
    if (p.marco) {
      // El marco lleva la cara al 28,2 % de su alto: se deja a 122 px de la capa, cortado a la cintura.
      const hm = (n === 1 ? 560 : n === 2 ? 500 : n === 3 ? 430 : 380) * (aj.escala ?? 1);
      dibujar(ctx, p, cx, 122 - hm * 0.282 + (aj.dy ?? 0), hm, aj.espejo);
      continue;
    }
    const h = (n === 1 ? 430 : n === 2 ? 400 : 340) * (i === 0 ? 1 : 0.92) * (aj.escala ?? 1);
    dibujar(ctx, p, cx, (n === 1 ? 24 : 34) + (i === 0 ? 0 : 10) + (aj.dy ?? 0), h, aj.espejo);
  }
  // Los cuerpos cortados abajo se desvanecen en vez de terminar en una línea recta.
  ctx.globalCompositeOperation = "destination-out";
  const fade = ctx.createLinearGradient(0, CARD_H - 60, 0, CARD_H);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "rgba(0,0,0,0.85)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, CARD_H - 60, CARD_W, 60);
  return c.toBuffer("image/png");
}

/** Foto del motor recortada a la banda de la tarjeta, difuminada (se achica y se agranda) y oscurecida. */
async function foto(f: FondoT2): Promise<Buffer | null> {
  if (!f.foto) return null;
  const file = f.foto.fuente.startsWith("papus:") ? path.join(ROOT, f.foto.fuente.slice(6)) : path.join(ENGINE, "assets/backgrounds", `${f.foto.fuente}.jpg`);
  if (!existsSync(file)) throw new Error(`Falta la foto ${f.foto.fuente}`);
  const img = await loadImage(readFileSync(file));
  const sh = (img.width * CARD_H) / CARD_W;
  const sy = Math.max(0, Math.min(img.height - sh, img.height * f.foto.y - sh / 2));
  const c = createCanvas(CARD_W, CARD_H);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  // Desenfoque suave: los personajes quedan nítidos delante y la foto no compite con el texto de la tarjeta. Se dibuja
  // un poco más grande para que el borde difuminado no deje ver transparencia.
  (ctx as unknown as { filter: string }).filter = "blur(3px)";
  ctx.drawImage(img, 0, sy, img.width, sh, -12, -12, CARD_W + 24, CARD_H + 24);
  (ctx as unknown as { filter: string }).filter = "none";
  ctx.fillStyle = `rgba(8,6,16,${f.foto.oscurecer ?? 0.4})`;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  return c.toBuffer("image/jpeg", 88);
}

async function muestra(f: FondoT2, capaPng: Buffer, fotoJpg: Buffer | null): Promise<Buffer> {
  const fondo = escena(f.efecto, await loadImage(capaPng), f.colores, fotoJpg ? await loadImage(fotoJpg) : null);
  const r = await renderCardAny(
    {
      name: "Papu de ejemplo", avatar: readFileSync(path.join(ROOT, "assets/bots/navidad/miku_avatar.png")), level: 52, max: 99, prestige: 0,
      into: 1677, needed: 2619, tier: 4, rankName: "Álbum", position: 7, quota: { daily: 9, limit: 14, donated: 2, donatedCap: 5 }, frase: f.nombre, accent: "#39C5BB",
      background: null, multiplier: 1,
    },
    { fondo, animado: true },
  );
  return r.data;
}

async function main() {
  const args = process.argv.slice(2);
  const i = args.indexOf("--muestras");
  const muestras = i >= 0 ? path.resolve(args[i + 1] ?? "") : null;
  const ids = args.filter((a, k) => !a.startsWith("--") && !(i >= 0 && k === i + 1));
  // --novios: las tarjetas de novios (renovación de votos), en assets/coleccion/fondos/novios.
  const novios = args.includes("--novios");
  // --utau: la propuesta de los modelos UTAU (11 dic. 2026), también en assets/coleccion/fondos/t2.
  const utau = args.includes("--utau");
  // --t3: la propuesta de la próxima temporada (11 dic. 2026, marcos F2nd normalizados), en assets/coleccion/fondos/t3.
  const t3 = args.includes("--t3");
  // --verano: la temporada de verano (11 dic. 2026, trajes de baño de Project DIVA), en assets/coleccion/fondos/verano.
  const verano = args.includes("--verano");
  const base = novios ? FONDOS_NOVIOS : verano ? FONDOS_VERANO : t3 ? FONDOS_T3 : utau ? FONDOS_UTAU : FONDOS_T2;
  const OUT = novios ? path.join(ROOT, "assets/coleccion/fondos/novios")
    : verano ? path.join(ROOT, "assets/coleccion/fondos/verano") : t3 ? path.join(ROOT, "assets/coleccion/fondos/t3") : OUT_T2;
  // --insignias (con --t3 o --verano): insignias dibujadas (PNG de 128×128 y tarjetas con 3) y una tarjeta por título.
  if (args.includes("--insignias") && (t3 || verano)) {
    const tm = verano ? "verano" : "t3";
    const dirIns = path.join(PROPUESTA_T3, "insignias"), dirTit = path.join(PROPUESTA_T3, "titulos");
    mkdirSync(dirIns, { recursive: true });
    mkdirSync(dirTit, { recursive: true });
    const fondoDe = async (id: string) => {
      const f = base.find((x) => x.id === id);
      if (!f) throw new Error(`No existe la tarjeta ${id}`);
      const foto = path.join(OUT, "fotos", `${f.id}.jpg`);
      return escena(f.efecto, await loadImage(readFileSync(path.join(OUT, `${f.id}.png`))), f.colores, existsSync(foto) ? await loadImage(readFileSync(foto)) : null);
    };
    const tarjeta = (frase: string | null, equip: CardEquip) => renderCardAny(
      {
        name: "Papu de ejemplo", avatar: readFileSync(path.join(ROOT, "assets/bots/teto_avatar.png")), level: 52, max: 99, prestige: 0,
        into: 1677, needed: 2619, tier: 4, rankName: "Álbum", position: 7, quota: { daily: 9, limit: 14, donated: 2, donatedCap: 5 }, frase,
        accent: "#7A2B4A", background: null, multiplier: 1,
      },
      equip,
    );
    const imgs = new Map<string, Image>();
    for (const ins of INSIGNIAS_DIBUJADAS_T3.filter((x) => x.temporada === tm)) {
      const dibujo = INSIGNIAS_T3[ins.id];
      if (!dibujo) throw new Error(`Falta el dibujo de ${ins.id}`);
      const c = createCanvas(128, 128);
      dibujo(c.getContext("2d"));
      const png = c.toBuffer("image/png");
      writeFileSync(path.join(dirIns, `${ins.id}.png`), png);
      imgs.set(ins.id, await loadImage(png));
    }
    let n = 0;
    for (const sec of seccionesInsignias(tm)) {
      for (let k = 0; k < sec.lista.length; k += 3) {
        const tres = sec.lista.slice(k, k + 3);
        const fondos = FONDO_INSIGNIAS_T3[tm];
        const r = await tarjeta(tres.map((x) => x.nombre).join(" · "), { fondo: await fondoDe(fondos[n++ % fondos.length]!), animado: true, insignias: tres.map((x) => imgs.get(x.id)!) });
        writeFileSync(path.join(dirIns, `tarjeta-${tm}-${sec.clave}-${k / 3 + 1}.gif`), r.data);
      }
    }
    console.log(`ok ${imgs.size} insignias de ${tm}`);
    for (const x of TITULOS_T3.filter((y) => y.temporada === tm && (!ids.length || ids.includes(y.id)))) {
      const color = x.rareza === "mitica" ? "rainbow" : RAREZA_COLOR[x.rareza];
      // Los de chiste legendarios van fijos (PNG): son muchos y el color no se mueve.
      const animado = !x.chiste || x.rareza === "mitica";
      const r = await tarjeta(null, { fondo: await fondoDe(x.fondo), animado, titulo: { texto: x.valor, color } });
      writeFileSync(path.join(dirTit, `${x.id}.${r.gif ? "gif" : "png"}`), r.data);
    }
    console.log(`ok títulos de ${tm}`);
    writeFileSync(path.join(PROPUESTA_T3, "index.html"), galeriaPropuestaT3());
    return;
  }
  // --arte (con --t3 o --verano): bordes y barras de XP de esa temporada, cada uno sobre una tarjeta de su temática.
  if (args.includes("--arte") && (t3 || verano)) {
    if (!muestras) throw new Error("--arte necesita --muestras <carpeta>");
    mkdirSync(muestras, { recursive: true });
    const arte = ARTE_T3.filter((a) => a.temporada === (verano ? "verano" : "t3") && (!ids.length || ids.includes(a.id)));
    for (const a of arte) {
      const f = base.find((x) => x.id === a.fondo);
      if (!f) throw new Error(`${a.id}: no existe la tarjeta ${a.fondo}`);
      const foto = path.join(OUT, "fotos", `${f.id}.jpg`);
      const fondo = escena(f.efecto, await loadImage(readFileSync(path.join(OUT, `${f.id}.png`))), f.colores, existsSync(foto) ? await loadImage(readFileSync(foto)) : null);
      const equip: CardEquip = { fondo, animado: true };
      if (a.tipo === "borde") equip.borde = BORDES[a.id];
      if (a.tipo === "barra") equip.barra = BARRAS[a.id];
      if (a.tipo === "aro") equip.aro = AROS[a.id];
      if (a.tipo === "nombre") equip.nombre = NOMBRES[a.id];
      if (!equip.borde && !equip.barra && !equip.aro && !equip.nombre) throw new Error(`Falta el dibujo de ${a.id}`);
      const r = await renderCardAny(
        {
          name: "Papu de ejemplo", avatar: readFileSync(path.join(ROOT, "assets/bots/teto_avatar.png")), level: 52, max: 99, prestige: 0,
          into: 1677, needed: 2619, tier: 4, rankName: "Álbum", position: 7, quota: { daily: 9, limit: 14, donated: 2, donatedCap: 5 }, frase: a.nombre,
          accent: "#7A2B4A", background: null, multiplier: 1,
        },
        equip,
      );
      writeFileSync(path.join(muestras, `arte-${a.id}.gif`), r.data);
      console.log(`ok arte ${a.id} (${Math.round(r.data.length / 1024)} KB)`);
    }
    writeFileSync(path.join(PROPUESTA_T3, "index.html"), galeriaPropuestaT3());
    return;
  }
  const lista = ids.length ? base.filter((f) => ids.includes(f.id)) : base;
  mkdirSync(OUT, { recursive: true });
  if (muestras) mkdirSync(muestras, { recursive: true });
  let faltan = 0;
  for (const f of lista) {
    let png: Buffer;
    try {
      png = await capa(f);
    } catch (e) {
      // Un render que todavía no existe (modelos nuevos en cola): se salta ese fondo y se sigue con los demás.
      console.log(`✘ ${f.id}: ${(e as Error).message}`);
      faltan++;
      continue;
    }
    writeFileSync(path.join(OUT, `${f.id}.png`), png);
    const jpg = await foto(f);
    if (jpg) {
      mkdirSync(path.join(OUT, "fotos"), { recursive: true });
      // Las de novios comparten la misma foto del altar: un solo archivo.
      writeFileSync(path.join(OUT, "fotos", `${novios ? "altar" : f.id}.jpg`), jpg);
    }
    if (muestras) {
      const gif = await muestra(f, png, jpg);
      writeFileSync(path.join(muestras, `${f.id}.gif`), gif);
      console.log(`ok ${f.id} (capa ${Math.round(png.length / 1024)} KB, muestra ${Math.round(gif.length / 1024)} KB)`);
    } else console.log(`ok ${f.id} (${Math.round(png.length / 1024)} KB)`);
  }
  // Arte propio (bordes, barras, aros y nombres): una tarjeta de muestra por objeto, sobre el fondo de siempre.
  if (muestras && (t3 || verano)) writeFileSync(path.join(PROPUESTA_T3, "index.html"), galeriaPropuestaT3());
  else if (muestras && utau) writeFileSync(path.join(muestras, "index.html"), galeria(muestras, FONDOS_UTAU));
  if (muestras && !novios && !utau && !t3 && !verano) {
    for (const a of ARTE_T2.filter((x) => !ids.length || ids.includes(x.id))) {
      const gif = await muestraArte(a);
      writeFileSync(path.join(muestras, `arte-${a.id}.${gif.gif ? "gif" : "png"}`), gif.data);
      console.log(`ok arte ${a.id} (${Math.round(gif.data.length / 1024)} KB)`);
    }
    // Insignias dibujadas: el PNG que usaría la tarjeta (128×128) y una tarjeta con tres de ellas junto al nombre.
    const dirIns = path.join(ROOT, "assets/coleccion/insignias/t2");
    mkdirSync(dirIns, { recursive: true });
    const imgs: Image[] = [];
    for (const ins of INSIGNIAS_DIBUJADAS_T2) {
      const dibujo = INSIGNIAS_T2[ins.id];
      if (!dibujo) throw new Error(`Falta el dibujo de ${ins.id}`);
      const c = createCanvas(128, 128);
      dibujo(c.getContext("2d"));
      const png = c.toBuffer("image/png");
      writeFileSync(path.join(dirIns, `${ins.id}.png`), png);
      writeFileSync(path.join(muestras, `${ins.id}.png`), png);
      imgs.push(await loadImage(png));
    }
    for (let k = 0; k < imgs.length; k += 3) {
      const r = await renderCardAny(
        {
          name: "Papu de ejemplo", avatar: readFileSync(path.join(ROOT, "assets/bots/navidad/gumi_avatar.png")), level: 52, max: 99, prestige: 0,
          into: 1677, needed: 2619, tier: 4, rankName: "Álbum", position: 7, quota: { daily: 9, limit: 14, donated: 2, donatedCap: 5 }, frase: "Insignias de la temporada 2",
          accent: "#2A6FB0", background: null, multiplier: 1,
        },
        { insignias: imgs.slice(k, k + 3) },
      );
      writeFileSync(path.join(muestras, `insignias-${k / 3 + 1}.png`), r.data);
    }
    console.log(`ok ${imgs.length} insignias dibujadas`);
    // Fondos con arte de los PV: fotograma recortado (fijo) y una tarjeta de muestra con él.
    for (const f of FONDOS_PV.filter((x) => !ids.length || ids.includes(x.id))) {
      const jpg = await fotogramaPV(f);
      const r = await renderCardAny(
        {
          name: "Papu de ejemplo", avatar: readFileSync(path.join(ROOT, "assets/bots/navidad/luka_avatar.png")), level: 52, max: 99, prestige: 0,
          into: 1677, needed: 2619, tier: 4, rankName: "Álbum", position: 7, quota: { daily: 9, limit: 14, donated: 2, donatedCap: 5 }, frase: f.nombre, accent: "#7A2B4A",
          background: null, multiplier: 1, lado: f.lado ?? "izquierda",
        },
        { fondo: await loadImage(jpg) },
      );
      writeFileSync(path.join(muestras, `${f.id}.png`), r.data);
      console.log(`ok ${f.id}`);
    }
    writeFileSync(path.join(muestras, "index.html"), galeria(muestras));
  }
  console.log(`${lista.length - faltan} de ${lista.length} fondos${faltan ? ` (${faltan} sin render todavía)` : ""}`);
}

async function muestraArte(a: ArteT2): Promise<{ data: Buffer; gif: boolean }> {
  const equip: CardEquip = { animado: !!a.animado };
  if (a.tipo === "borde") equip.borde = BORDES[a.id];
  if (a.tipo === "barra") equip.barra = BARRAS[a.id];
  if (a.tipo === "aro") equip.aro = AROS[a.id];
  if (a.tipo === "nombre") equip.nombre = NOMBRES[a.id];
  if (!equip.borde && !equip.barra && !equip.aro && !equip.nombre) throw new Error(`Falta el dibujo de ${a.id}`);
  return renderCardAny(
    {
      name: "Papu de ejemplo", avatar: readFileSync(path.join(ROOT, "assets/bots/navidad/teto_avatar.png")), level: 52, max: 99, prestige: 0,
      into: 1677, needed: 2619, tier: 4, rankName: "Álbum", position: 7, quota: { daily: 9, limit: 14, donated: 2, donatedCap: 5 }, frase: a.nombre, accent: "#7A2B4A",
      background: null, multiplier: 1,
    },
    equip,
  );
}

/** Fotograma del PV (caché del motor, solo lectura) recortado a la franja de la tarjeta: assets/coleccion/fondos/t2/pv/<id>.jpg. */
async function fotogramaPV(f: FondoPV): Promise<Buffer> {
  const video = path.join(ENGINE, ".cache", PVS[f.pv].video);
  if (!existsSync(video)) throw new Error(`Falta el PV ${video}`);
  const out = path.join(ROOT, "assets/coleccion/fondos/t2/pv", `${f.id}.jpg`);
  mkdirSync(path.dirname(out), { recursive: true });
  if (f.ventana) {
    // Encuadre (GyroP, 18 nov. 2026: el personaje quedaba al centro, bajo los datos): la ventana del personaje a la
    // izquierda, a todo el alto, sobre el mismo fotograma difuminado y oscurecido, con un borde que se funde.
    const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(f.t), "-i", video, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], { maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) throw new Error(`ffmpeg falló con ${f.id}: ${r.stderr}`);
    const img = await loadImage(r.stdout);
    const [vx, vy, vw, vh] = f.ventana;
    const c = createCanvas(CARD_W, CARD_H), ctx = c.getContext("2d");
    // Fondo: la parte de arriba del fotograma (sin la letra del PV) cubriendo la tarjeta, difuminada.
    const fh = Math.min(img.height, 560), escala = Math.max(CARD_W / img.width, CARD_H / fh);
    ctx.filter = "blur(16px)";
    ctx.drawImage(img, 0, 0, img.width, fh, (CARD_W - img.width * escala) / 2, (CARD_H - fh * escala) / 2, img.width * escala, fh * escala);
    ctx.filter = "none";
    ctx.fillStyle = "rgba(10,8,18,0.45)";
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    // La ventana a la derecha (GyroP, 18 nov. 2026), con el borde izquierdo que se funde en el fondo.
    const dw = Math.round((CARD_H * vw) / vh);
    const capa = createCanvas(dw, CARD_H), g = capa.getContext("2d");
    g.drawImage(img, vx, vy, vw, vh, 0, 0, dw, CARD_H);
    const fade = g.createLinearGradient(0, 0, 110, 0);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    g.globalCompositeOperation = "destination-out";
    g.fillStyle = fade;
    g.fillRect(0, 0, 110, CARD_H);
    ctx.drawImage(capa, CARD_W - dw, 0);
    const jpg = c.toBuffer("image/jpeg", 90);
    writeFileSync(out, jpg);
    return jpg;
  }
  // 1280×720 -> franja 1280×435 desde y -> 1000×340.
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(f.t), "-i", video, "-frames:v", "1", "-vf", `crop=1280:435:0:${f.y},scale=1000:340`, "-q:v", "3", out]);
  if (r.status !== 0) throw new Error(`ffmpeg falló con ${f.id}: ${r.stderr}`);
  return readFileSync(out);
}

const TIPO: Record<ArteT2["tipo"], string> = { borde: "Bordes", barra: "Barras de XP", aro: "Aros de avatar", nombre: "Efectos de nombre" };

const RAREZA: Record<FondoT2["rareza"], [string, string]> = {
  comun: ["Común", "#C9CED6"], rara: ["Rara", "#39C5BB"], epica: ["Épica", "#B36BFF"], legendaria: ["Legendaria", "#FFC83D"], mitica: ["Mítica", "#FF5FA2"],
};

/** Página con todas las muestras (las que ya tienen GIF), por colección, para que GyroP las revise de una vez. */
function galeria(dir: string, fondos: FondoT2[] = FONDOS_T2, titulo = "Temporada 2: fondos animados", conExtras = true): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const grupos = [...new Set(fondos.map((f) => f.grupo))];
  const cuenta = (r: FondoT2["rareza"]) => fondos.filter((f) => f.rareza === r).length;
  const tarjeta = (f: FondoT2) => {
    const [nombre, color] = RAREZA[f.rareza];
    const img = existsSync(path.join(dir, `${f.id}.gif`)) ? `<img loading="lazy" src="${f.id}.gif" alt="${esc(f.nombre)}">` : `<div class="falta">Render en cola</div>`;
    const foto = f.foto ? `<p class="credito">📷 ${esc(f.foto.credito)}</p>` : "";
    return `<article>${img}<h3>${esc(f.nombre)} <span style="background:${color}">${nombre}</span></h3><p>${esc(f.descripcion)}</p><p class="meta">${esc(f.id)} · escena: ${esc(f.efecto)}</p>${foto}</article>`;
  };
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title>
<style>body{margin:0;padding:24px;background:#16131f;color:#ece9f5;font:16px/1.45 system-ui,sans-serif}h1{margin:0 0 4px}h2{margin:36px 0 12px;border-bottom:2px solid #39304f;padding-bottom:6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:18px}article{background:#211c30;border-radius:14px;padding:12px}img,.falta{width:100%;aspect-ratio:1000/340;border-radius:10px;display:block}
.falta{display:grid;place-items:center;background:#2b2540;color:#9b93b5}h3{margin:10px 0 4px;font-size:17px}h3 span{font-size:12px;color:#16131f;border-radius:99px;padding:2px 9px;vertical-align:middle;margin-left:6px}
p{margin:2px 0;color:#c9c3dc;font-size:14px}.ins{display:flex;flex-wrap:wrap;gap:14px;margin-bottom:18px}figure{margin:0;width:118px;text-align:center;font-size:13px}figure img{width:96px;height:96px}figcaption span{font-size:11px;color:#16131f;border-radius:99px;padding:1px 7px}.meta,.credito{color:#8f88a8;font-size:12px}.resumen{color:#c9c3dc}</style>
<h1>${esc(titulo)} (propuesta)</h1>
<p class="resumen">${fondos.length} fondos: ${(Object.keys(RAREZA) as FondoT2["rareza"][]).map((r) => `${cuenta(r)} ${RAREZA[r][0].toLowerCase()}`).join(" · ")}. Rarezas y nombres son una propuesta: se cambian en scripts/temporada2-catalogo.ts.</p>
${grupos.map((g) => `<h2>${esc(g)}</h2><div class="grid">${fondos.filter((f) => f.grupo === g).map(tarjeta).join("")}</div>`).join("\n")}
${conExtras ? extrasT2(dir, esc) : ""}
</html>`;
}

/** Grupos de insignias de una temporada en la galería (y en las tarjetas de 3), en este orden, por rareza. */
function seccionesInsignias(tm: "t3" | "verano"): { clave: string; titulo: string; nota?: string; lista: InsigniaT3[] }[] {
  const orden = ["comun", "rara", "epica", "legendaria", "mitica", "exclusivo"];
  const de = (f: (x: InsigniaT3) => boolean) =>
    INSIGNIAS_DIBUJADAS_T3.filter((x) => x.temporada === tm && f(x)).sort((a, b) => orden.indexOf(a.rareza) - orden.indexOf(b.rareza));
  return [
    { clave: "base", titulo: tm === "t3" ? "Senbonzakura y personajes nuevos" : "Verano", lista: de((x) => !x.grupo && !x.variante) },
    { clave: "tei", titulo: "Tei (yandere de Len)", lista: de((x) => x.grupo === "tei" && !x.variante) },
    { clave: "supremo", titulo: "«Fan supremo» de las chicas nuevas", nota: "El mismo diseño que las del catálogo, del color de cada una. Llegan solas al juntar todos sus objetos.", lista: de((x) => x.grupo === "supremo") },
    { clave: "diva", titulo: "Objetos del visor DIVA", nota: "Objetos de mano del juego renderizados en diagonal o de pie, sobre un disco del color de quien los lleva. Son renders: solo con Shaulitas.", lista: de((x) => x.grupo === "diva") },
    { clave: "variantes", titulo: "Variantes de paleta", lista: de((x) => !!x.variante) },
  ].filter((s) => s.lista.length);
}

/** Carpeta de la propuesta de la próxima temporada: fondos en muestras/ y arte en arte/ (T3 y verano juntos). */
const PROPUESTA_T3 = path.join(ROOT, "docs/propuestas/t3");

/** Toda la propuesta de la próxima temporada en una página: fondos de T3 y de verano, y su arte (bordes, barras, aros, nombres, insignias y títulos). */
function galeriaPropuestaT3(): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const orden = Object.keys(RAREZA) as ArteT2["rareza"][];
  const badge = (r: ArteT2["rareza"]) => `<span style="background:${RAREZA[r][1]}">${RAREZA[r][0]}</span>`;
  const img = (rel: string, alt: string) =>
    existsSync(path.join(PROPUESTA_T3, rel)) ? `<img loading="lazy" src="${rel}" alt="${esc(alt)}">` : `<div class="falta">Sin muestra</div>`;
  const fondo = (f: FondoT2) => `<article>${img(`muestras/${f.id}.gif`, f.nombre)}<h3>${esc(f.nombre)} ${badge(f.rareza)}</h3><p>${esc(f.descripcion)}</p><p class="meta">${esc(f.id)} · escena: ${esc(f.efecto)}</p>${f.foto ? `<p class="meta">📷 ${esc(f.foto.credito)}</p>` : ""}</article>`;
  const arte = (a: ArteT3) => {
    const base = a.variante ? ARTE_T3.find((x) => x.id === a.variante)?.nombre ?? a.variante : "";
    return `<article>${img(`arte/arte-${a.id}.gif`, a.nombre)}<h3>${esc(a.nombre)} ${badge(a.rareza)}</h3><p>${esc(a.descripcion)}</p><p class="meta">${esc(a.id)}${a.animado ? " · animado" : ""}${base ? ` · variante de «${esc(base)}»` : ""} · sobre «${esc(a.fondo)}»</p></article>`;
  };
  const porRareza = <T extends { rareza: ArteT2["rareza"] }>(l: T[]) => [...l].sort((a, b) => orden.indexOf(a.rareza) - orden.indexOf(b.rareza));
  const badgeIns = (r: InsigniaT3["rareza"]) => (r === "exclusivo" ? `<span style="background:#FF3B5C">Exclusiva</span>` : badge(r));
  const insignias = (tm: "t3" | "verano") => {
    const todas = INSIGNIAS_DIBUJADAS_T3.filter((x) => x.temporada === tm);
    const secs = seccionesInsignias(tm).map((sec) => {
      const base = (x: InsigniaT3) => (x.variante ? ` · variante de «${esc(INSIGNIAS_DIBUJADAS_T3.find((y) => y.id === x.variante)?.nombre ?? x.variante)}»` : "");
      return `<h3 class="tipo">${esc(sec.titulo)} (${sec.lista.length})</h3>${sec.nota ? `<p class="resumen">${esc(sec.nota)}</p>` : ""}
<div class="ins">${sec.lista.map((x) => `<figure><img src="insignias/${x.id}.png" alt=""><figcaption><b>${esc(x.nombre)}</b> ${badgeIns(x.rareza)}<br>${esc(x.descripcion)}<br><span class="meta">${esc(x.id)}${base(x)}</span></figcaption></figure>`).join("")}</div>
<div class="grid">${Array.from({ length: Math.ceil(sec.lista.length / 3) }, (_, k) => `<article>${img(`insignias/tarjeta-${tm}-${sec.clave}-${k + 1}.gif`, "")}</article>`).join("")}</div>`;
    });
    return `<h2 id="${tm}-insignias">Insignias (${todas.length})</h2>
<p class="resumen">De 128×128, van junto al nombre (hasta 3). Debajo de cada grupo, cómo se ven en la tarjeta.</p>
${secs.join("\n")}`;
  };
  const titulos = (tm: "t3" | "verano") => {
    const lista = TITULOS_T3.filter((x) => x.temporada === tm);
    const tarjetaTit = (x: TituloT3) => `<article>${img(`titulos/${x.id}.${x.chiste && x.rareza !== "mitica" ? "png" : "gif"}`, x.valor)}<h3>«${esc(x.valor)}» ${badge(x.rareza)}</h3><p>${esc(x.descripcion)}</p><p class="meta">${esc(x.id)} · sobre «${esc(x.fondo)}»</p></article>`;
    const serios = porRareza(lista.filter((x) => !x.chiste)), chiste = porRareza(lista.filter((x) => x.chiste));
    return `<h2 id="${tm}-titulos">Títulos (${lista.length}: ${cuenta(lista)})</h2>
<p class="resumen">Reemplazan la frase de la tarjeta, con el color de su rareza (los míticos, en arcoíris).</p>
<div class="grid">${serios.map(tarjetaTit).join("")}</div>
${chiste.length ? `<h3 class="tipo" id="${tm}-chiste">De chiste: «… mi vieja we» (${chiste.length})</h3>
<p class="resumen">Todos los personajes del servidor y los luchadores, sobre «Luka mi vieja we». Míticos los cuatro principales; legendarios los demás. Con Mango9374 y Ado; sin Piña.</p>
<div class="grid">${chiste.map(tarjetaTit).join("")}</div>` : ""}`;
  };
  const cuenta = (lista: { rareza: ArteT2["rareza"] }[]) => orden.map((r) => `${lista.filter((x) => x.rareza === r).length} ${RAREZA[r][0].toLowerCase()}`).join(" · ");
  const temporadas = [
    { id: "t3", titulo: "Senbonzakura, dúos y personajes nuevos", fondos: FONDOS_T3 },
    { id: "verano", titulo: "Verano", fondos: FONDOS_VERANO },
  ] as const;
  const secciones = temporadas.map((tm) => {
    const grupos = [...new Set(tm.fondos.map((f) => f.grupo))];
    const suyo = ARTE_T3.filter((a) => a.temporada === tm.id);
    const tipos = (Object.keys(TIPO) as ArteT2["tipo"][]).map((tp) => {
      const lista = suyo.filter((a) => a.tipo === tp).sort((a, b) => orden.indexOf(a.rareza) - orden.indexOf(b.rareza) || (a.variante ?? a.id).localeCompare(b.variante ?? b.id) || (a.variante ? 1 : 0) - (b.variante ? 1 : 0));
      return lista.length ? `<h3 class="tipo" id="${tm.id}-${tp}">${TIPO[tp]} (${lista.length})</h3><div class="grid">${lista.map(arte).join("")}</div>` : "";
    });
    return `<h1 id="${tm.id}">${esc(tm.titulo)}</h1>
<h2 id="${tm.id}-fondos">Fondos (${tm.fondos.length}: ${cuenta(tm.fondos)})</h2>
${grupos.map((g) => `<h3 class="tipo">${esc(g)}</h3><div class="grid">${tm.fondos.filter((f) => f.grupo === g).map(fondo).join("")}</div>`).join("\n")}
<h2 id="${tm.id}-arte">Arte propio (${suyo.length}: ${cuenta(suyo)})</h2>
<p class="resumen">Dibujado con código, sin renders; cada objeto se muestra sobre una tarjeta de su temática. ${suyo.filter((a) => a.variante).length} son variantes de paleta de otro diseño.</p>
${tipos.join("\n")}
${insignias(tm.id)}
${titulos(tm.id)}`;
  });
  const indice = temporadas.map((tm) => `<a href="#${tm.id}-fondos">${esc(tm.titulo)}: fondos</a> · ${(Object.keys(TIPO) as ArteT2["tipo"][]).map((tp) => `<a href="#${tm.id}-${tp}">${TIPO[tp].toLowerCase()}</a>`).join(" · ")} · <a href="#${tm.id}-insignias">insignias</a> · <a href="#${tm.id}-titulos">títulos</a>`).join("<br>");
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Próxima temporada: propuesta completa</title>
<style>body{margin:0;padding:24px;background:#16131f;color:#ece9f5;font:16px/1.45 system-ui,sans-serif}h1{margin:48px 0 4px;font-size:30px}h2{margin:32px 0 10px;border-bottom:2px solid #39304f;padding-bottom:6px}
h3.tipo{margin:26px 0 10px;font-size:19px;color:#c9c3dc}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:18px}article{background:#211c30;border-radius:14px;padding:12px}
img,.falta{width:100%;aspect-ratio:1000/340;border-radius:10px;display:block}.falta{display:grid;place-items:center;background:#2b2540;color:#9b93b5}article h3{margin:10px 0 4px;font-size:17px}
article h3 span{font-size:12px;color:#16131f;border-radius:99px;padding:2px 9px;vertical-align:middle;margin-left:6px}p{margin:2px 0;color:#c9c3dc;font-size:14px}.meta{color:#8f88a8;font-size:12px}
.ins{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px;margin-bottom:18px}.ins figure{margin:0;background:#211c30;border-radius:14px;padding:12px;text-align:center;font-size:13px;color:#c9c3dc}.ins img{width:96px;height:96px;aspect-ratio:auto;margin:0 auto 6px}.ins span{font-size:11px;color:#16131f;border-radius:99px;padding:1px 7px}.ins .meta{background:none;color:#8f88a8;padding:0}
.resumen{color:#c9c3dc}nav{background:#211c30;border-radius:12px;padding:12px 16px;line-height:1.9}a{color:#8fd8ff}</style>
<h1 style="margin-top:0">Próxima temporada: propuesta completa</h1>
<p class="resumen">Senbonzakura, los personajes nuevos y el verano. Es una propuesta: nombres, rarezas y qué entra se cambian en scripts/temporada3-catalogo.ts; nada está en config/objetos.json.</p>
<nav>${indice}</nav>
${secciones.join("\n")}
</html>`;
}

/** Lo propio de la temporada 2 en su galería: fondos de PV, arte, insignias y títulos (sus imágenes están en su carpeta). */
function extrasT2(dir: string, esc: (s: string) => string): string {
  return `<h1 style="margin-top:48px">Fondos con arte de los PV (propuesta)</h1>
<p class="resumen">${FONDOS_PV.length} fondos comunes y fijos con ilustraciones de los PV oficiales de la saga (sin modelos de Project DIVA). Solo con Shaulitas.</p>
${[...new Set(FONDOS_PV.map((f) => f.grupo))].map((g) => `<h2>${esc(g)}</h2><div class="grid">${FONDOS_PV.filter((f) => f.grupo === g).map((f) => `<article><img loading="lazy" src="${f.id}.png" alt="${esc(f.nombre)}"><h3>${esc(f.nombre)} <span style="background:${RAREZA.comun[1]}">${RAREZA.comun[0]}</span></h3><p>${esc(f.descripcion)}</p>${f.lado ? `<p class="meta">Se ve mejor con los datos a la derecha (/tarjeta lado)</p>` : ""}<p class="credito">🎬 ${esc(PVS[f.pv].credito)}</p></article>`).join("")}</div>`).join("\n")}
<h1 style="margin-top:48px">Arte propio (propuesta)</h1>
<p class="resumen">${ARTE_T2.length} objetos dibujados con código, sin renders (se podrían comprar con cualquier moneda).</p>
${(Object.keys(TIPO) as ArteT2["tipo"][]).map((tp) => `<h2>${TIPO[tp]}</h2><div class="grid">${ARTE_T2.filter((a) => a.tipo === tp).map((a) => {
    const [nombre, color] = RAREZA[a.rareza];
    const file = ["gif", "png"].map((e) => `arte-${a.id}.${e}`).find((f) => existsSync(path.join(dir, f)));
    const img = file ? `<img loading="lazy" src="${file}" alt="${esc(a.nombre)}">` : `<div class="falta">Sin muestra</div>`;
    return `<article>${img}<h3>${esc(a.nombre)} <span style="background:${color}">${nombre}</span></h3><p>${esc(a.descripcion)}</p><p class="meta">${esc(a.id)}${a.animado ? " · animado" : ""}</p></article>`;
  }).join("")}</div>`).join("\n")}
<h1 style="margin-top:48px">Insignias dibujadas (propuesta)</h1>
<p class="resumen">${INSIGNIAS_DIBUJADAS_T2.length} insignias de 128×128 dibujadas con código (van junto al nombre, hasta 3). Abajo, cómo se ven en la tarjeta.</p>
<div class="ins">${INSIGNIAS_DIBUJADAS_T2.map((x) => `<figure><img src="${x.id}.png" alt=""><figcaption>${esc(x.nombre)}<br><span style="background:${RAREZA[x.rareza][1]}">${RAREZA[x.rareza][0]}</span></figcaption></figure>`).join("")}</div>
<div class="grid">${Array.from({ length: Math.ceil(INSIGNIAS_DIBUJADAS_T2.length / 3) }, (_, k) => `<article><img loading="lazy" src="insignias-${k + 1}.png" alt=""></article>`).join("")}</div>
<h1 style="margin-top:48px">Títulos (propuesta)</h1>
<p class="resumen">El título reemplaza la frase de la tarjeta; los míticos van en arcoíris.</p>
<div class="grid">${TEXTOS_T2.map((x) => `<article><h3>${x.tipo === "insignia" ? `${x.valor} ` : "«"}${esc(x.tipo === "insignia" ? x.nombre : x.valor)}${x.tipo === "titulo" ? "»" : ""} <span style="background:${RAREZA[x.rareza][1]}">${RAREZA[x.rareza][0]}</span></h3><p>${esc(x.descripcion)}</p><p class="meta">${esc(x.id)} · ${x.tipo === "insignia" ? "insignia" : "título"}</p></article>`).join("")}</div>`;
}

await main();
