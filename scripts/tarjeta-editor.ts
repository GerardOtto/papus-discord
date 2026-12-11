// Arma el dibujo de la tarjeta para el navegador (editor /tarjeta/, plan del 10 dic. 2026): npm run tarjeta:editor
//   1) worker/public/tarjeta/dibujo.js: src/levels/card.ts y src/coins/ empaquetados con esbuild, con
//      worker/tarjeta/shims/ en lugar de @napi-rs/canvas, node:fs y node:path.
//   2) worker/public/tarjeta/a/: el arte que el dibujo carga (assets/coleccion sin miniaturas ni renders sueltos, y la
//      fuente de las letras de adorno).
//   3) worker/public/tarjeta/objetos.json: el catálogo con lo que necesita el dibujo.
// npm run worker:deploy lo corre antes de subir.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import type { Objeto } from "../src/coins/rules";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "worker/public/tarjeta");
const SHIMS = path.join(ROOT, "worker/tarjeta/shims");

export async function armarEditorTarjeta(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  await build({
    entryPoints: [path.join(ROOT, "worker/tarjeta/cliente/dibujo.ts")],
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2022",
    platform: "browser",
    outfile: path.join(OUT, "dibujo.js"),
    alias: {
      "@napi-rs/canvas": path.join(SHIMS, "canvas.ts"),
      "node:fs": path.join(SHIMS, "fs.ts"),
      "node:path": path.join(SHIMS, "path.ts"),
    },
    logLevel: "warning",
  });

  const arte = path.join(OUT, "a");
  rmSync(arte, { recursive: true, force: true });
  for (const dir of ["fondos", "insignias", "stock", "fotos"]) {
    const de = path.join(ROOT, "assets/coleccion", dir);
    if (existsSync(de)) cpSync(de, path.join(arte, "coleccion", dir), { recursive: true });
  }
  mkdirSync(path.join(arte, "fuentes"), { recursive: true });
  cpSync(path.join(ROOT, "assets/fuentes/NotoSansMath-Regular.ttf"), path.join(arte, "fuentes/NotoSansMath-Regular.ttf"));

  const { objetos } = JSON.parse(readFileSync(path.join(ROOT, "config/objetos.json"), "utf8")) as { objetos: Objeto[] };
  const CAMPOS = ["id", "nombre", "tipo", "rareza", "origen", "animado", "imagen", "foto", "efecto", "colores", "valor", "encuadre", "lado"] as const;
  const ligeros = objetos.map((o) => Object.fromEntries(CAMPOS.filter((k) => o[k as keyof Objeto] !== undefined).map((k) => [k, o[k as keyof Objeto]])));
  writeFileSync(path.join(OUT, "objetos.json"), JSON.stringify(ligeros));
  console.log(`✔ editor de la tarjeta: dibujo.js, arte y ${ligeros.length} objetos en worker/public/tarjeta/`);
}

if (import.meta.filename === process.argv[1] || process.argv[1]?.endsWith("tarjeta-editor.ts")) await armarEditorTarjeta();
