/**
 * El color propio de /color (hex, membresías 📱 Celular y 💥 Triple Baka) manda sobre todo (GyroP, 8 dic. 2026):
 * incluso sobre los roles con color que dan los juegos (bodas, mercado negro, secreto de la trivia). Discord pinta el
 * nombre con el color del rol más alto, así que los 🎨 colores propios van en bloque justo debajo del techo (Neru) y
 * los roles de juego, justo debajo de ellos.
 */
import { PermissionFlagsBits, type Guild, type Role } from "discord.js";
import { logError } from "../log";

/** Nombre del rol de /color: «🎨 #FF5FA2 de <Papu>» (los colores de #tus-roles no llevan hex). */
export function esColorPropio(name: string): boolean {
  return /^🎨 #[0-9A-F]{6} de /i.test(name);
}

interface RolPos {
  id: string;
  name: string;
  position: number;
}

/**
 * Posición para un rol de juego con color: lo más arriba bajo `ceiling`, pero bajo los colores propios. Devuelve null
 * si ya está bien (no hay que moverlo). Al subir, el rol que ocupa el destino baja uno; al bajar, sube uno: por eso el
 * destino cambia según de dónde viene.
 */
export function posicionBajoPropios(roles: RolPos[], rolId: string, ceiling: number, recienCreado = false): number | null {
  const rol = roles.find((r) => r.id === rolId);
  if (!rol) return null;
  const propios = roles.filter((r) => r.id !== rolId && esColorPropio(r.name) && r.position > 0 && r.position < ceiling);
  if (!propios.length) {
    if (recienCreado || rol.position >= ceiling) return ceiling > 1 ? ceiling - 1 : null;
    return null;
  }
  const bajo = Math.min(...propios.map((r) => r.position));
  if (rol.position > bajo) return bajo; // está sobre algún color propio: baja justo debajo del bloque
  if (recienCreado) return bajo - 1 >= 1 ? bajo - 1 : null; // sube hasta justo debajo del bloque
  return null;
}

/**
 * Colores propios a subir (de abajo arriba; cada uno va a `ceiling - 1`, así conservan su orden) para que queden en
 * bloque justo debajo de `ceiling`. Vacío si ya están. Solo se mueven ellos: los roles de los bots no se tocan.
 */
export function coloresPropiosASubir(roles: RolPos[], ceiling: number): string[] {
  const propios = roles.filter((r) => esColorPropio(r.name) && r.position > 0 && r.position < ceiling).sort((a, b) => b.position - a.position);
  const enBloque = propios.every((r, k) => r.position === ceiling - 1 - k);
  return enBloque ? [] : [...propios].reverse().map((r) => r.id);
}

/**
 * Techo para mover roles: lo más alto del bot que mueve, pero bajo Neru y bajo los roles de moderación de personas
 * (🛡️ Mod, 👑 Admin: los que tienen Moderar miembros, Expulsar, Banear o Administrador). Discord solo deja silenciar a
 * quien tiene su rol más alto por debajo del propio: un color sobre 🛡️ Mod dejaría a los Mods sin poder silenciarlo.
 */
export async function techoRoles(guild: Guild, neruId: string | undefined): Promise<number> {
  const neru = neruId ? await guild.members.fetch(neruId).catch(() => null) : null;
  const staff = guild.roles.cache.filter((r) => !r.managed && r.position > 0 && r.permissions.any(STAFF_PERMS)).map((r) => r.position);
  return Math.min(guild.members.me?.roles.highest.position ?? 0, neru?.roles.highest.position ?? Infinity, ...staff);
}

const STAFF_PERMS = [PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.BanMembers, PermissionFlagsBits.Administrator];

const lista = (guild: Guild): RolPos[] => guild.roles.cache.map((r) => ({ id: r.id, name: r.name, position: r.position }));

/** Pone un rol de juego con color (boda, mercado, trivia) lo más arriba posible, pero bajo los colores propios. */
export async function ubicarRolDeJuego(guild: Guild, role: Role, neruId: string | undefined, recienCreado: boolean, que: string): Promise<void> {
  const ceiling = await techoRoles(guild, neruId);
  const destino = posicionBajoPropios(lista(guild), role.id, ceiling, recienCreado);
  if (destino !== null && destino !== role.position) await role.setPosition(destino).catch((e) => logError(`posición del ${que}`, e));
}

/** Sube los colores propios arriba de todo (bajo Neru). Se llama al ponerse uno y cada hora (arregla los que quedaron abajo). */
export async function subirColoresPropios(guild: Guild, neruId: string | undefined): Promise<void> {
  const ceiling = await techoRoles(guild, neruId);
  if (ceiling <= 1) return;
  for (const id of coloresPropiosASubir(lista(guild), ceiling)) {
    await guild.roles.setPosition(id, ceiling - 1).catch((e) => logError("posición del color propio", e));
  }
}
