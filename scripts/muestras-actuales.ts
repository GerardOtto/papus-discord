// Cómo se ven HOY los banners de peleas, 2vs2, bodas, Némesis, ruleta y monedas ganadas (para comparar con las
// alternativas de scripts/muestras-banners.ts). node --import tsx scripts/muestras-actuales.ts <carpeta>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderWeddingBanner } from "../src/bodas/banner";
import { bannerImage as bannerNemesis } from "../src/nemesis/images";
import { avatarFile, bannerImage as bannerPelea, resultGif, teamAvatar } from "../src/peleas/images";
import { loadPeleaSettings } from "../src/peleas/rules";
import { renderWheelGif } from "../src/ruleta/wheel";
import { loadRouletteSettings } from "../src/ruleta/rules";
import type { BotId } from "../src/config";

const out = process.argv[2] ?? "data/muestras/actuales";
mkdirSync(out, { recursive: true });
const P = loadPeleaSettings();
const R = loadRouletteSettings();
const bots = (f: string) => readFileSync(path.resolve(import.meta.dirname, "../assets/bots", f));
const card = (id: BotId, cuota: number) => ({ name: id[0]!.toUpperCase() + id.slice(1), color: "#39c5bb", avatar: readFileSync(avatarFile(id)), ...P.luchadores[id]!, cuota });
const max = { vida: 34, ataque: 6, defensa: 4, agilidad: 80 };

writeFileSync(path.join(out, "hoy-pelea.png"), await bannerPelea(card("neru", 1.85), card("teto", 2.05), max));
const equipo = async (a: BotId, b: BotId, cuota: number) => ({
  ...card(a, cuota),
  name: `${card(a, 1).name} + ${card(b, 1).name}`,
  avatar: await teamAvatar([a, b].map((x) => ({ avatar: readFileSync(avatarFile(x)), color: "#ffffff" }))),
});
writeFileSync(path.join(out, "hoy-2vs2.png"), await bannerPelea(await equipo("teto", "miku", 1.9), await equipo("neru", "luka", 2.0), { ...max, vida: 68 }));
for (let style = 0; style < 3; style++)
  writeFileSync(
    path.join(out, `hoy-boda-${style}.png`),
    await renderWeddingBanner({
      style,
      bride: { name: "Kasane Teto", color: "#E91E63", figure: bots("teto_figura.png") },
      crowd: [bots("miku_figura.png"), bots("luka_figura.png")],
      papu: { name: "Wicho", avatar: bots("kaito_avatar.png") },
      role: "❤️ Espos@ de Teto",
      before: { level: 18, into: 300, needed: 1000 },
      after: { level: 19, into: 300, needed: 1000, max: 99, tier: 1, rankName: "Estudio en casa" },
      gained: 600,
      multiplier: 1,
      date: "23 nov. 2026",
      seed: style,
    }),
  );
writeFileSync(path.join(out, "hoy-nemesis.png"), await bannerNemesis({ retador: { name: "Wicho", avatar: bots("kaito_avatar.png") }, rival: { name: "Piña", avatar: bots("rin_avatar.png") }, apuesta: 500, premio: 900, tajada: 100, recamaras: 6 }));
writeFileSync(
  path.join(out, "hoy-ruleta.gif"),
  await renderWheelGif({ prizes: R.premios.map((p) => ({ icono: p.icono, etiqueta: p.etiqueta, color: p.color })), winner: 3, papu: { name: "Wicho", avatar: bots("kaito_avatar.png") }, host: { name: "Teto", color: "#d64f6b", figure: bots("teto_figura.png") }, title: "¡+2 mensajes!", subtitle: "con los Vocaloids, solo hoy", seed: 7 }),
);
writeFileSync(
  path.join(out, "hoy-monedas.gif"),
  await resultGif({ winner: { name: "Wicho", color: "#4dff7a", avatar: bots("kaito_avatar.png") }, loser: { name: "Piña", color: "#8a8a96", avatar: bots("rin_avatar.png") }, subtitle: "ganó la Ruleta de Némesis", seed: 1 }),
);
console.log(`Listo en ${out}`);
