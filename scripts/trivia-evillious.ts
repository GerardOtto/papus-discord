// Genera preguntas de la trivia desde los GUIONES de los videos de Evillious del motor (SOLO LECTURA de
// ../Proyecto1/projects/*/script.md), pedido de GyroP (23 nov. 2026: «168 frente a más de 5000 es muy poco»):
//   🎬 «¿De qué video es este diálogo?»: dos líneas seguidas de personajes distintos; respuesta, el video.
//   🗣️ «En «video», ¿qué Vocaloid dice…?»: una línea; respuesta, el Vocaloid que la dice en NUESTRO video (el motor
//      solo guarda el Vocaloid, no el papel, así que no se inventan papeles).
// Cada pregunta lleva su `video`: solo salen las de config/trivia.json → videosPublicados (src/trivia/rules.ts).
// Salida: content/trivia-evillious-guiones.json. Determinista (misma semilla, mismo resultado).
//   npm run trivia:evillious
import { readdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadDotEnv } from "../src/config";

loadDotEnv();
const ROOT = path.resolve(import.meta.dirname, "..");
const ENGINE = path.resolve(ROOT, process.env.ENGINE_DIR || "../Proyecto1");
const OUT = path.join(ROOT, "content/trivia-evillious-guiones.json");
/** Por video, como mucho estas de cada tipo (para que ningún video tape a los demás). */
const MAX_QUIEN = 45;
const MAX_DIALOGO = 35;

const chars = (JSON.parse(readFileSync(path.join(ENGINE, "config/characters.json"), "utf8")) as { characters: Record<string, { displayName: string }> }).characters;
// Los títulos de la lista de publicados de la saga: el guion del capítulo 1 de La hija del blanco se llama solo «El
// pájaro que escuchó su oración»; se casa con el título completo de la lista.
const publicados = (JSON.parse(readFileSync(path.join(ROOT, "config/trivia.json"), "utf8")) as { videosPublicados?: string[] }).videosPublicados ?? [];
const evillious = (JSON.parse(readFileSync(path.join(ROOT, "content/trivia-evillious.json"), "utf8")) as { $videos: string[] }).$videos.filter((v) => !/^La hija del (mal|blanco)$/.test(v));
const tituloDe = (t: string) => evillious.find((v) => v === t || v.startsWith(`${t} (`)) ?? null;

let seed = 23;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const shuffle = <T>(xs: readonly T[]) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

interface Linea {
  quien: string; // nombre del Vocaloid (displayName del motor)
  texto: string;
}

/** Las líneas habladas de un guion, en orden, con quién las dice. */
function lineas(script: string): Linea[] {
  const body = script.replace(/^---[\s\S]*?\n---\n/, "").replace(/<!--[\s\S]*?-->/g, "");
  const out: Linea[] = [];
  let quien: string | null = null;
  for (const raw of body.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith("//") || l.startsWith("#")) continue;
    const m = /^\[([A-Z0-9]+):[a-z_0-9]+\]$/.exec(l);
    if (m) {
      const id = m[1]!.toLowerCase();
      quien = chars[id]?.displayName ?? null;
      continue;
    }
    if (l.startsWith("[")) continue;
    const texto = l.replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
    if (!quien || !texto || /^[.…!?¡¿\s]+$/.test(texto)) continue;
    const prev = out[out.length - 1];
    // Varias líneas seguidas del mismo personaje son una sola intervención.
    if (prev && prev.quien === quien && prev.texto.length + texto.length < 160) prev.texto = `${prev.texto} ${texto}`;
    else out.push({ quien, texto });
  }
  return out;
}

/** Palabras que regalan el video (el nombre de la canción o del personaje que lo titula). */
const REGALA = /venomania|conchita|enbizaka|nemesis|n[uú]mero ocho|\bgift\b|clocktower|regret|gallerian|banica/i;
const ok = (t: string, min: number, max: number) => t.length >= min && t.length <= max && !/^\d/.test(t);

// Un guion por video: si hay varias versiones con el mismo título, la carpeta más reciente (la publicada).
const porVideo = new Map<string, { dir: string; script: string }>();
for (const dir of readdirSync(path.join(ENGINE, "projects")).sort()) {
  const f = path.join(ENGINE, "projects", dir, "script.md");
  if (!existsSync(f)) continue;
  const script = readFileSync(f, "utf8");
  const t = /^title:\s*(.+)$/m.exec(script)?.[1]?.trim();
  const video = t ? tituloDe(t) : null;
  if (video) porVideo.set(video, { dir, script });
}

const elenco = ["Teto", "Miku", "Luka", "Rin", "Len", "Kaito", "Meiko", "Gumi", "Haku", "Neru", "Gakupo"];
const preguntas: Record<string, unknown>[] = [];
for (const [video, { dir, script }] of porVideo) {
  const ls = lineas(script);
  const enVideo = [...new Set(ls.map((l) => l.quien))];
  const clave = dir.replace(/^ep_\d+_/, "");
  // 🗣️ ¿Qué Vocaloid lo dice?
  let n = 0;
  for (const l of shuffle(ls.filter((x) => ok(x.texto, 20, 150) && !x.texto.toLowerCase().includes(x.quien.toLowerCase())))) {
    if (n >= MAX_QUIEN) break;
    const otros = [...shuffle(enVideo.filter((q) => q !== l.quien)), ...shuffle(elenco.filter((q) => q !== l.quien && !enVideo.includes(q)))].slice(0, 3);
    preguntas.push({
      id: `evilg-quien-${clave}-${++n}`,
      tema: "evillious",
      dificultad: l.texto.length > 70 ? "medio" : "dificil",
      pregunta: `🗣️ En «${video}», ¿qué Vocaloid dice esta línea?\n«${l.texto}»`,
      respuesta: l.quien,
      otras: otros,
      dato: `La dice ${l.quien} en «${video}».`,
      video,
    });
  }
  // 🎬 ¿De qué video es este diálogo?
  const pares: [Linea, Linea][] = [];
  for (let k = 0; k + 1 < ls.length; k++) {
    const [a, b] = [ls[k]!, ls[k + 1]!];
    if (a.quien !== b.quien && ok(a.texto, 12, 110) && ok(b.texto, 8, 110) && !REGALA.test(a.texto + b.texto)) pares.push([a, b]);
  }
  n = 0;
  for (const [a, b] of shuffle(pares)) {
    if (n >= MAX_DIALOGO) break;
    const otros = shuffle(publicados.filter((v) => v !== video && evillious.includes(v))).slice(0, 3);
    if (otros.length < 3) break;
    preguntas.push({
      id: `evilg-dialogo-${clave}-${++n}`,
      tema: "evillious",
      dificultad: "medio",
      pregunta: `🎬 ¿De qué video es este diálogo?\n—${a.texto}\n—${b.texto}`,
      respuesta: video,
      otras: otros,
      dato: `Es de «${video}»: lo dicen ${a.quien} y ${b.quien}.`,
      video,
    });
  }
}

// 🖼️ ¿De qué video es esta escena? (cuadros de b-roll revisados a mano: content/trivia-evillious-escenas.json)
const imagenes: Record<string, unknown>[] = [];
const escenas = (JSON.parse(readFileSync(path.join(ROOT, "content/trivia-evillious-escenas.json"), "utf8")) as { escenas: { archivo: string; broll: string; video: string }[] }).escenas;
for (const e of escenas) {
  if (!porVideo.has(e.video)) continue;
  imagenes.push({
    id: `evilg-escena-${e.broll.replace(/^broll_/, "")}`,
    tema: "imagenes",
    dificultad: "medio",
    pregunta: "🖼️ ¿De qué video es esta escena?",
    respuesta: e.video,
    otras: shuffle(publicados.filter((v) => v !== e.video && evillious.includes(v))).slice(0, 3),
    dato: `Era «${e.video}».`,
    archivo: e.archivo,
    fuente: `assets/broll/${e.broll}.mp4`,
    modo: "normal",
    video: e.video,
  });
}

writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      $comment: "Generado por npm run trivia:evillious desde los guiones del motor (no editar a mano). Solo salen las de los videos de config/trivia.json → videosPublicados.",
      $videos: [...porVideo.keys()],
      preguntas,
      clips: [],
      imagenes,
    },
    null,
    1,
  )}\n`,
);
const por = new Map<string, number>();
for (const p of preguntas) por.set(p.video as string, (por.get(p.video as string) ?? 0) + 1);
console.log(`${preguntas.length} preguntas y ${imagenes.length} escenas de ${porVideo.size} videos en ${path.relative(ROOT, OUT)}`);
for (const [v, k] of por) console.log(`  ${k} · ${v} (${porVideo.get(v)!.dir})`);
