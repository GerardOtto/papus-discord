// Equipo de moderación (GyroP, 8 dic. 2026; src/moderation/staff.ts). Parte chica de `npm run servidor`, con la app
// de Teto ("Gestionar roles" y "Gestionar canales"), para no correr el --apply completo:
//   1. crea 👑 Admin si falta y les deja sus permisos a 👑 Admin (Administrador de Discord: todo, como GyroP) y a
//      🛡️ Mod (Moderar miembros: timeouts de Discord);
//   2. los ordena justo debajo de Vocaloids, Admin encima de Mod (un Mod no puede silenciar a un admin);
//   3. da 👑 Admin a GyroP y a quienes se nombren (por defecto Yukina, «bblanxe») y les quita 🛡️ Mod;
//   4. #moderación y #registro-bots: los lee 👑 Admin (los Mods no ven quién sanciona; la revisión de los Mods va a
//      #moderación); #revisión-de-mods: lo leen y escriben los Mods y los admins (ahí le escriben a GyroP).
//   npm run staff                         -> solo muestra lo que haría
//   npm run staff -- --apply              -> lo hace
//   npm run staff -- otroUsuario --apply  -> 👑 Admin a GyroP y a otroUsuario (nombre de usuario o id) en vez de Yukina
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv } from "../src/config";
import { blockBelow, loadLayout, nameKey, PERM } from "../src/setup/layout";

loadDotEnv();
const config = loadConfig();
const layout = loadLayout();
const APPLY = process.argv.includes("--apply");
const nombrados = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ADMINS = nombrados.length ? nombrados : ["bblanxe"];
const rest = new REST().setToken(config.tokens.teto);
const G = config.guildId;

const MODERATE_MEMBERS = 1n << 40n;
const VIEW_AUDIT_LOG = 1n << 7n;
// 👑 Admin = Administrador de Discord (GyroP, 8 dic. 2026): ve todo, ignora el modo lento y tiene todas las facultades.
const ADMINISTRATOR = 1n << 3n;
const READ = PERM.VIEW_CHANNEL | PERM.READ_MESSAGE_HISTORY;

interface ApiRole { id: string; name: string; color: number; hoist: boolean; position: number; managed: boolean; permissions: string; tags?: { bot_id?: string } }
interface ApiMember { user: { id: string; username: string; global_name?: string | null }; roles: string[]; nick?: string | null }
interface ApiChannel { id: string; name: string; type: number; parent_id?: string | null; position: number; permission_overwrites: { id: string; type: number; allow: string; deny: string }[] }

const log = (s: string) => console.log(`${APPLY ? "✔" : "•"} ${s}`);
const aviso = (s: string) => console.log(`⚠️ ${s}`);
let roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];
const byName = (n: string) => roles.find((r) => !r.managed && nameKey(r.name) === nameKey(n));
const adminSpec = layout.rolesExtra.find((r) => r.admin);
const modSpec = layout.rolesExtra.find((r) => r.mod);
const botsSpec = layout.rolesExtra.find((r) => r.bots);
if (!adminSpec || !modSpec || !botsSpec) throw new Error("config/servidor.json: faltan los roles admin, mod o bots en rolesExtra");

// ── 1. Roles y permisos ───────────────────────────────────────────────────────────────────
const quiere = new Map([
  [adminSpec.rol, ADMINISTRATOR | MODERATE_MEMBERS | VIEW_AUDIT_LOG],
  [modSpec.rol, MODERATE_MEMBERS],
]);
for (const [nombre, permisos] of quiere) {
  const spec = nombre === adminSpec.rol ? adminSpec : modSpec;
  const r = byName(nombre);
  if (!r) {
    log(`crear el rol "${nombre}" (${spec.color}, separado en la lista, ${permisos & ADMINISTRATOR ? "Administrador: todo el servidor" : "moderar miembros"})`);
    if (APPLY) roles.push((await rest.post(Routes.guildRoles(G), { body: { name: nombre, color: parseInt(spec.color.slice(1), 16), hoist: spec.separado, mentionable: false, permissions: String(permisos) } })) as ApiRole);
  } else if (BigInt(r.permissions) !== permisos) {
    log(`permisos de "${r.name}": ${permisos & ADMINISTRATOR ? "Administrador (todo el servidor, como GyroP)" : "solo moderar miembros (timeouts)"}`);
    if (APPLY) await rest.patch(Routes.guildRole(G, r.id), { body: { permissions: String(permisos) } });
  }
}
if (APPLY) roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];

// ── 2. Orden: justo debajo de Vocaloids, Admin encima de Mod ───────────────────────────────
{
  const voc = byName(botsSpec.rol);
  const admin = byName(adminSpec.rol);
  const mod = byName(modSpec.rol);
  const tetoUser = (await rest.get(Routes.user())) as { id: string };
  const tetoTop = roles.find((r) => r.managed && r.tags?.bot_id === tetoUser.id)?.position ?? 0;
  if (!voc) aviso(`no encuentro el rol "${botsSpec.rol}": no ordeno 👑 Admin ni 🛡️ Mod.`);
  else if (admin && mod && !(admin.position === voc.position - 1 && mod.position === voc.position - 2)) {
    log(`poner "${admin.name}" y "${mod.name}" justo debajo de "${voc.name}"`);
    if (APPLY) await rest.patch(Routes.guildRoles(G), { body: blockBelow(roles, voc.id, [admin.id, mod.id], tetoTop) });
  } else if (!admin || !mod) log(`ordenar "${adminSpec.rol}" y "${modSpec.rol}" debajo de "${botsSpec.rol}" (cuando existan)`);
  if (voc && voc.position >= tetoTop) aviso(`"${voc.name}" está sobre el rol de Teto: Teto no puede mover los roles de abajo.`);
}
if (APPLY) roles = (await rest.get(Routes.guildRoles(G))) as ApiRole[];

// ── 3. Quién es admin ─────────────────────────────────────────────────────────────────────
const guild = (await rest.get(Routes.guild(G))) as { owner_id: string };
const members: ApiMember[] = [];
for (let after = "0"; ; ) {
  const page = (await rest.get(Routes.guildMembers(G), { query: new URLSearchParams({ limit: "1000", after }) })) as ApiMember[];
  members.push(...page);
  if (page.length < 1000) break;
  after = page.at(-1)!.user.id;
}
const nombreDe = (m: ApiMember) => m.nick ?? m.user.global_name ?? m.user.username;
const adminRole = byName(adminSpec.rol);
const modRole = byName(modSpec.rol);
const elegidos = [guild.owner_id, ...ADMINS.map((a) => members.find((m) => m.user.id === a || m.user.username.toLowerCase() === a.toLowerCase())?.user.id ?? a)];
for (const id of new Set(elegidos)) {
  const m = members.find((x) => x.user.id === id);
  if (!m) {
    aviso(`no encuentro a "${id}" en el servidor (usa su nombre de usuario o su id).`);
    continue;
  }
  if (!adminRole || !m.roles.includes(adminRole.id)) {
    log(`darle "${adminSpec.rol}" a ${nombreDe(m)} (${m.user.username})`);
    if (APPLY && adminRole) await rest.put(Routes.guildMemberRole(G, id, adminRole.id), { reason: "Equipo: 👑 Admin (GyroP, 8 dic. 2026)" });
  }
  if (modRole && m.roles.includes(modRole.id)) {
    log(`quitarle "${modRole.name}" a ${nombreDe(m)} (ya es admin)`);
    if (APPLY) await rest.delete(Routes.guildMemberRole(G, id, modRole.id), { reason: "Ahora es 👑 Admin" });
  }
}
const otrosMods = modRole ? members.filter((m) => m.roles.includes(modRole.id) && !elegidos.includes(m.user.id)) : [];
console.log(
  otrosMods.length
    ? `ℹ️ Siguen como 🛡️ Mod (desde ahora solo moderan, con revisión): ${otrosMods.map((m) => `${nombreDe(m)} (${m.user.username})`).join(", ")}`
    : "ℹ️ No queda nadie más con 🛡️ Mod.",
);

// ── 4. Canales del staff ──────────────────────────────────────────────────────────────────
const canales = (await rest.get(Routes.guildChannels(G))) as ApiChannel[];
const canal = (clave: string) => canales.find((c) => c.type === 0 && nameKey(c.name) === clave);
const moderacion = canal("moderacion");
for (const c of [moderacion, canal("registro-bots")]) {
  if (!c) continue;
  const o = adminRole && c.permission_overwrites.find((x) => x.id === adminRole.id);
  if (!o || (BigInt(o.allow) & READ) !== READ) {
    log(`#${c.name}: lo lee "${adminSpec.rol}" (los 🛡️ Mod no)`);
    if (APPLY && adminRole) await rest.put(Routes.channelPermission(c.id, adminRole.id), { body: { type: 0, allow: String((o ? BigInt(o.allow) : 0n) | READ), deny: "0" } });
  }
  if (modRole) {
    const om = c.permission_overwrites.find((x) => x.id === modRole.id);
    if (om && BigInt(om.allow) & PERM.VIEW_CHANNEL) {
      log(`#${c.name}: quitarle la vista a "${modRole.name}" (no ve quién sanciona)`);
      if (APPLY) await rest.delete(Routes.channelPermission(c.id, modRole.id));
    }
  }
}
// #revisión-de-mods: aquí los 🛡️ Mod le escriben a GyroP (bugs, comportamientos); lo leen y escriben GyroP, los
// 👑 Admin y los 🛡️ Mod. La revisión de lo que hacen los Mods (con botones) va a #moderación, que los Mods no ven.
const nombreRevision = "🔍・revisión-de-mods";
const TEMA_REVISION = "Los 🛡️ Mod le cuentan aquí a GyroP bugs o comportamientos. Lo lee todo el equipo.";
const ESCRIBE = READ | PERM.SEND_MESSAGES;
const revision = canal(nameKey(nombreRevision));
if (!revision) {
  if (!moderacion) aviso("no encuentro #moderación: no puedo crear #revisión-de-mods al lado.");
  else {
    log(`crear #${nombreRevision} junto a #moderación (lo leen y escriben GyroP, "${adminSpec.rol}" y "${modSpec.rol}")`);
    if (APPLY) {
      const overwrites = moderacion.permission_overwrites.filter((o) => o.id !== adminRole?.id && o.id !== modRole?.id);
      for (const r of [adminRole, modRole]) if (r) overwrites.push({ id: r.id, type: 0, allow: String(ESCRIBE), deny: "0" });
      await rest.post(Routes.guildChannels(G), {
        body: { name: nombreRevision, type: 0, parent_id: moderacion.parent_id ?? null, position: moderacion.position + 1, topic: TEMA_REVISION, permission_overwrites: overwrites },
      });
    }
  }
} else {
  for (const r of [adminRole, modRole]) {
    if (!r) continue;
    const o = revision.permission_overwrites.find((x) => x.id === r.id);
    if (!o || (BigInt(o.allow) & ESCRIBE) !== ESCRIBE) {
      log(`#${revision.name}: lo leen y escriben los "${r.name}"`);
      if (APPLY) await rest.put(Routes.channelPermission(revision.id, r.id), { body: { type: 0, allow: String((o ? BigInt(o.allow) : 0n) | ESCRIBE), deny: "0" } });
    }
  }
  if ((revision as ApiChannel & { topic?: string | null }).topic !== TEMA_REVISION) {
    log(`#${revision.name}: tema nuevo («${TEMA_REVISION}»)`);
    if (APPLY) await rest.patch(Routes.channel(revision.id), { body: { topic: TEMA_REVISION } });
  }
}

// ── Neru y el registro de auditoría ───────────────────────────────────────────────────────
{
  const neruUser = (await new REST().setToken(config.tokens.neru).get(Routes.user())) as { id: string };
  const neruRole = roles.find((r) => r.managed && r.tags?.bot_id === neruUser.id);
  if (neruRole && !(BigInt(neruRole.permissions) & (VIEW_AUDIT_LOG | (1n << 3n))))
    aviso(`Neru no tiene «Ver el registro de auditoría»: sin eso no ve los silencios a mano de los Mods. Dáselo en Ajustes del servidor → Roles → ${neruRole.name}.`);
}
if (!APPLY) console.log("\nNada cambió. Para hacerlo: npm run staff -- --apply");
