// Renders de novia o novio de los candidatos (Diva-a-Render, GyroP 3 dic. 2026; PLAN §3.2): vestido White Dress de Miku
// (con y sin velo) o White Blazer de Kaito sobre la cabeza F2nd o la del mod, en poses del método F2nd. Viven en
// assets/bodas/novios/<bot>/*.png; el banner de la boda usa uno al azar. Sin render (Defoko, Momo, Kanon, Anon,
// Mango9374): su figura de siempre.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const NOVIOS_DIR = path.resolve(import.meta.dirname, "../../assets/bodas/novios");

/** Los renders de novios del candidato (rutas), vacío si no tiene. */
export function rendersNovios(bot: string, dir = NOVIOS_DIR): string[] {
  const d = path.join(dir, bot);
  if (!existsSync(d)) return [];
  return readdirSync(d)
    .filter((f) => f.endsWith(".png"))
    .sort()
    .map((f) => path.join(d, f));
}

/** Los chicos (novio, con traje): su pose «corazón» inclina la cabeza hacia la izquierda. */
const CHICOS = new Set(["kaito", "len", "gakupo"]);

/** Uno al azar, o null si no tiene. `espejo`: reflejarlo en el banner para que se incline hacia el Papu (a su derecha). */
export function figuraNovios(bot: string, dir = NOVIOS_DIR, rnd = Math.random): { png: Buffer; pose: string; espejo: boolean } | null {
  const fs = rendersNovios(bot, dir);
  if (!fs.length) return null;
  const f = fs[Math.floor(rnd() * fs.length)]!;
  const pose = path.basename(f, ".png");
  return { png: readFileSync(f), pose, espejo: CHICOS.has(bot) && pose === "corazon" };
}
