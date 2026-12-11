// Parte chica de `npm run servidor` (4 dic. 2026): crea los roles de color de config/servidor.json que falten
// (coloresPapu y coloresBots) y les da su rol de grupo y de color a los bots indicados, con la app de Teto (necesita
// "Gestionar roles"). No toca canales, permisos, orden de otros roles ni nada más: así no revierte lo que GyroP ajustó
// a mano (por eso no se corre `npm run servidor -- --apply` completo).
//   node --import tsx scripts/roles-colores.ts tei            -> solo muestra lo que haría
//   node --import tsx scripts/roles-colores.ts tei --apply    -> lo hace
// Cada rol nuevo queda justo debajo del color anterior de la lista de #tus-roles (o arriba del bloque de colores), así
// queda bajo los roles de Teto, Miku y Neru y Miku lo puede asignar desde el menú.
import { REST, Routes } from "discord.js";
import { BOT_IDS, isCoreBot, loadConfig, loadDotEnv, type BotId } from "../src/config";
import { blockBelow, botColorRoles, nameKey } from "../src/setup/layout";
import { loadLayout } from "../src/setup/layout";

loadDotEnv();
const config = loadConfig();
const layout = loadLayout();
const APPLY = process.argv.includes("--apply");
const bots = process.argv.slice(2).filter((a) => !a.startsWith("--")) as BotId[];
for (const b of bots) if (!(BOT_IDS as readonly string[]).includes(b)) throw new Error(`Bot desconocido: ${b}`);
const rest = new REST().setToken(config.tokens.teto);
const G = config.guildId;

interface ApiRole { id: string; name: string; color: number; position: number; managed: boolean; tags?: { bot_id?: string } }
const log = (s: string) => console.log(`${APPLY ? "✔" : "•"} ${s}`);
let roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];
const byName = (n: string) => roles.find((r) => !r.managed && nameKey(r.name) === nameKey(n));
const botUserId = async (id: BotId) => ((await new REST().setToken(config.tokens[id]!).get(Routes.user())) as { id: string }).id;
const botRolePos = async (id: BotId) => {
  const u = await botUserId(id);
  return roles.find((r) => r.managed && r.tags?.bot_id === u)?.position ?? 0;
};

// Techo: debajo de Teto, Miku (da los colores) y Neru (si quedaran encima, no podría silenciar a quien lo tenga).
const [tetoPos, mikuPos, neruPos] = [await botRolePos("teto"), await botRolePos("miku"), await botRolePos("neru")];
const ceiling = Math.min(tetoPos, mikuPos || tetoPos, neruPos || tetoPos);

// ── Colores que faltan ────────────────────────────────────────────────────────────────────
const lista = [...(layout.coloresPapu?.colores ?? []), ...botColorRoles(layout).botOnly];
let creados = 0;
for (const [i, c] of lista.entries()) {
  if (byName(c.rol)) continue;
  log(`crear el rol "${c.rol}" (${c.color})`);
  if (!APPLY) continue;
  const nuevo = (await rest.post(Routes.guildRoles(G), {
    body: { name: c.rol, color: parseInt(c.color.replace("#", ""), 16), permissions: "0", hoist: false, mentionable: false },
  })) as ApiRole;
  creados++;
  roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];
  // Debajo del color anterior de la lista que ya existe; si no hay, encima del siguiente.
  const antes = lista.slice(0, i).reverse().map((x) => byName(x.rol)).find((r) => r && r.id !== nuevo.id);
  const despues = lista.slice(i + 1).map((x) => byName(x.rol)).find((r) => r && r.id !== nuevo.id);
  const ancla = antes ?? (despues ? roles.filter((r) => r.position === despues.position + 1 && r.id !== nuevo.id)[0] : undefined);
  if (ancla) {
    const cambios = blockBelow(roles, ancla.id, [nuevo.id], ceiling);
    if (cambios.length) await rest.patch(Routes.guildRoles(G), { body: cambios });
    roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];
    log(`  "${c.rol}" queda debajo de "${ancla.name}"`);
  } else log(`  ⚠️ sin color vecino: "${c.rol}" quedó abajo; ordénalo a mano o con npm run servidor`);
}
if (!creados && APPLY) console.log("No faltaba ningún color.");

// ── Roles de los bots indicados: grupo (Vocaloids o 🎤 Coro) y su color ─────────────────────
const botRole = layout.rolesExtra.find((r) => r.bots)!;
const chatRole = layout.rolesExtra.find((r) => r.botsCharla);
const colorDe = botColorRoles(layout).byBot;
for (const id of bots) {
  if (!config.tokens[id]) {
    console.log(`⚠️  ${id}: sin token en .env`);
    continue;
  }
  const u = await botUserId(id);
  const m = (await rest.get(Routes.guildMember(G, u)).catch(() => null)) as { roles: string[] } | null;
  if (!m) {
    console.log(`⚠️  ${id} no está en el servidor: invitarlo primero (README)`);
    continue;
  }
  const grupo = isCoreBot(id) || !chatRole ? botRole : chatRole;
  for (const nombre of [grupo.rol, colorDe.get(id)].filter((n): n is string => !!n)) {
    const r = byName(nombre);
    if (!r) {
      log(`⚠️ ${id}: no existe el rol "${nombre}" (se crea con --apply si es un color)`);
      continue;
    }
    if (m.roles.includes(r.id)) continue;
    log(`dar el rol "${nombre}" a ${id}`);
    if (APPLY) await rest.put(Routes.guildMemberRole(G, u, r.id));
  }
}
if (!APPLY) console.log("\nVista previa. Para aplicarlo: agrega --apply");
