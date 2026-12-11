// Íconos de rol (nivel 2 de mejoras, 9 dic. 2026): sube los PNG de assets/servidor/iconos-rol/ (los dibuja
// scripts/iconos_rol.py) y pone emoji a los roles que ya lo llevan en el nombre. Con la app de Teto por REST (necesita
// "Gestionar roles" y estar por encima de cada rol); no toca nombres, colores, permisos ni el orden.
// Discord muestra el ícono del rol MÁS ALTO que tenga uno (los roles sin ícono no cuentan): por eso los roles de color,
// país, pronombres y avisos van sin ícono, para no tapar estos.
//   node --import tsx scripts/iconos-rol.ts           -> solo muestra lo que haría
//   node --import tsx scripts/iconos-rol.ts --apply   -> lo hace
import fs from "node:fs";
import path from "node:path";
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv } from "../src/config";
import { nameKey } from "../src/setup/layout";

loadDotEnv();
const config = loadConfig();
const APPLY = process.argv.includes("--apply");
const rest = new REST().setToken(config.tokens.teto);
const G = config.guildId;
const DIR = path.resolve(import.meta.dirname, "../assets/servidor/iconos-rol");

/** Rol (por nombre) → imagen de assets/servidor/iconos-rol/ o emoji. */
const ICONOS: { rol: string; png?: string; emoji?: string }[] = [
  { rol: "👑 Admin", png: "admin" },
  { rol: "🛡️ Mod", png: "mod" },
  { rol: "⭐ Fundador", png: "fundador" },
  { rol: "💥 Triple Baka", png: "triple-baka" },
  { rol: "📱 Celular", png: "celular" },
  { rol: "🥖 Baguette", png: "baguette" },
  { rol: "🐟 Atún", png: "atun" },
  { rol: "🥬 Puerro", png: "puerro" },
  { rol: "🏅 Papu de honor", emoji: "🏅" },
  { rol: "🔪 Sobreviviente", emoji: "🔪" },
  { rol: "🎵 Música", emoji: "🎵" },
];

interface ApiRole { id: string; name: string; position: number; managed: boolean; icon: string | null; unicode_emoji: string | null; tags?: { bot_id?: string } }
const guild = (await rest.get(Routes.guild(G))) as { features: string[]; premium_tier: number };
if (!guild.features.includes("ROLE_ICONS")) throw new Error(`El servidor no tiene íconos de rol (nivel de mejoras ${guild.premium_tier}; hace falta el 2)`);
const roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];
const teto = (await rest.get(Routes.user())) as { id: string };
const tetoPos = roles.find((r) => r.managed && r.tags?.bot_id === teto.id)?.position ?? 0;

let fallos = 0;
for (const i of ICONOS) {
  const r = roles.find((x) => !x.managed && nameKey(x.name) === nameKey(i.rol));
  if (!r) {
    console.log(`⚠️  no existe el rol "${i.rol}"`);
    fallos++;
    continue;
  }
  if (r.position >= tetoPos) {
    console.log(`⚠️  "${r.name}" está por encima de Teto: súbelo a mano o sube a Teto en la lista de roles`);
    fallos++;
    continue;
  }
  const body = i.png
    ? { icon: `data:image/png;base64,${fs.readFileSync(path.join(DIR, `${i.png}.png`)).toString("base64")}`, unicode_emoji: null }
    : { icon: null, unicode_emoji: i.emoji };
  console.log(`${APPLY ? "✔" : "•"} "${r.name}" ← ${i.png ? `${i.png}.png` : i.emoji}`);
  if (APPLY) await rest.patch(Routes.guildRole(G, r.id), { body, reason: "Íconos de rol (nivel 2 de mejoras)" });
}
if (!APPLY) console.log("\nVista previa. Para aplicar: node --import tsx scripts/iconos-rol.ts --apply");
if (fallos) process.exitCode = 1;
