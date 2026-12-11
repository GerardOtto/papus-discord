// Deja a Nekotina (bot de terceros) escribiendo solo en su canal (9 dic. 2026, pedido de GyroP): con la app de Teto
// pone en cada canal y categoría un permiso para el usuario de Nekotina que le niega escribir (y escribir en hilos), y
// en su canal se lo permite. No toca ningún otro permiso. Sus comandos con «/» responden aunque no pueda escribir:
// esos se limitan a mano en Ajustes del servidor → Integraciones → Nekotina.
//   node --import tsx scripts/nekotina-canal.ts            -> solo muestra lo que haría
//   node --import tsx scripts/nekotina-canal.ts --apply    -> lo hace
//   node --import tsx scripts/nekotina-canal.ts --deshacer -> quita los permisos que puso
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv } from "../src/config";

loadDotEnv();
const config = loadConfig();
const APPLY = process.argv.includes("--apply");
const UNDO = process.argv.includes("--deshacer");
const rest = new REST().setToken(config.tokens.teto);
const G = config.guildId;

const SEND = 1n << 11n; // Enviar mensajes
const SEND_THREADS = 1n << 38n; // Enviar mensajes en hilos
const ADMIN = 1n << 3n;
const DENY = SEND | SEND_THREADS;

type Member = { user: { id: string; username: string; bot?: boolean }; roles: string[] };
type Role = { id: string; name: string; permissions: string };
type Overwrite = { id: string; type: number; allow: string; deny: string };
type Channel = { id: string; name: string; type: number; parent_id?: string | null; permission_overwrites?: Overwrite[] };

const found = (await rest.get(Routes.guildMembersSearch(G), { query: new URLSearchParams({ query: "Nekotina", limit: "10" }) })) as Member[];
const neko = found.find((m) => m.user.bot && m.user.username.toLowerCase().includes("nekotina"));
if (!neko) throw new Error("No encontré al bot Nekotina en el servidor");
const roles = (await rest.get(Routes.guildRoles(G))) as Role[];
const nekoRoles = roles.filter((r) => neko.roles.includes(r.id));
const admin = nekoRoles.find((r) => BigInt(r.permissions) & ADMIN);
console.log(`Nekotina: ${neko.user.id} · roles: ${nekoRoles.map((r) => r.name).join(", ") || "(ninguno)"}`);
if (admin) console.log(`⚠️ El rol «${admin.name}» tiene Administrador: los permisos por canal no le aplican. Hay que quitárselo.`);

const channels = (await rest.get(Routes.guildChannels(G))) as Channel[];
const home = channels.find((c) => c.type === 0 && c.name.toLowerCase().includes("nekotina"));
if (!home) throw new Error("No encontré un canal de texto con «nekotina» en el nombre");
console.log(`Canal de Nekotina: #${home.name} (${home.id})`);

// Texto, anuncios, foros, voz y escenario (estos dos tienen chat), y categorías (para los canales sincronizados).
const TYPES = new Set([0, 2, 4, 5, 13, 15, 16]);
let n = 0;
for (const c of channels.filter((c) => TYPES.has(c.type))) {
  const current = c.permission_overwrites?.find((o) => o.id === neko.user.id);
  const route = Routes.channelPermission(c.id, neko.user.id);
  if (UNDO) {
    if (!current) continue;
    console.log(`${APPLY ? "✔" : "•"} quitar permiso en #${c.name}`);
    if (APPLY) await rest.delete(route, { reason: "Deshacer restricción de Nekotina" });
    n++;
    continue;
  }
  const isHome = c.id === home.id;
  const allow = isHome ? (BigInt(current?.allow ?? 0) | DENY) : BigInt(current?.allow ?? 0) & ~DENY;
  const deny = isHome ? BigInt(current?.deny ?? 0) & ~DENY : BigInt(current?.deny ?? 0) | DENY;
  if (current && BigInt(current.allow) === allow && BigInt(current.deny) === deny) continue;
  console.log(`${APPLY ? "✔" : "•"} ${isHome ? "permitir" : "negar"} escribir a Nekotina en ${c.type === 4 ? "categoría " : "#"}${c.name}`);
  if (APPLY)
    await rest.put(route, {
      body: { type: 1, allow: allow.toString(), deny: deny.toString() },
      reason: "Nekotina solo en su canal (pedido de GyroP)",
    });
  n++;
}
console.log(`${n} cambios${APPLY ? " aplicados" : " (vista previa; agrega --apply)"}.`);
