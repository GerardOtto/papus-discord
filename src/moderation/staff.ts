// Rangos del equipo (GyroP, 8 dic. 2026):
//  - dueño: GyroP. Todo.
//  - admin (👑 Admin, GyroP se lo da a Yukina): todos los comandos de GyroP (lanzar peleas, bodas, carreras, sorteos,
//    perdonar, fondos…) y ve #moderación (su canal privado: registro y revisión de los Mods). NO es dueño: sin cuota ilimitada ni
//    exenciones de juego (regla 1 de CLAUDE.md). En Discord es Administrador (8 dic. 2026): ve todo y
//    puede todo, también expulsar y banear.
//  - mod (🛡️ Mod, por /postular): solo moderación explícita: machetazos, advertencias de Neru, silencios (timeout de
//    Discord) y, desde el 10 dic. 2026, /perdonar a Papus sin rango (la frase de Neru dice quién perdonó). Todo lo que hace llega a #moderación para que lo revisen GyroP y los admins; no ve quién sanciona.
//    Escribe sus reportes (bugs, comportamientos) en #revisión-de-mods, que lee todo el equipo.

export type Rango = "dueño" | "admin" | "mod";

/** Puede usar los comandos de GyroP (lanzar, perdonar, abrir postulaciones…). */
export const esAdmin = (r: Rango | null): boolean => r === "dueño" || r === "admin";

/** Puede dar machetazos y advertencias con Neru. */
export const modera = (r: Rango | null): boolean => r !== null;

/** Lo que hace un Mod va a revisión; lo de GyroP y los admins, no. */
export const vaARevision = (r: Rango | null): boolean => r === "mod";

/** Cómo sale quien sancionó en #moderación. */
export function etiquetaDe(r: Rango, userId: string): string {
  return r === "dueño" ? "GyroP" : r === "admin" ? `Admin <@${userId}>` : `Mod <@${userId}>`;
}

/** Quién perdonó, para la frase pública de Neru (sin @ que avise): «gyrop» o la mención del admin o Mod. */
export function quienPerdona(r: Rango, userId: string): string {
  return r === "dueño" ? "gyrop" : `<@${userId}>`;
}

export type Sancion = { ok: true; por: string } | { ok: false; motivo: "sin_permiso" | "intocable" | "entre_staff" };

/**
 * ¿Puede `actor` sancionar a `objetivo`? A los bots, a GyroP y a uno mismo, nadie. Un Mod no sanciona a otro Mod ni a
 * un admin; un admin no sanciona a otro admin (sí a un Mod); GyroP a todos.
 */
export function puedeSancionar(actor: { id: string; rango: Rango | null }, objetivo: { id: string; rango: Rango | null; bot: boolean }): Sancion {
  if (!modera(actor.rango)) return { ok: false, motivo: "sin_permiso" };
  if (objetivo.bot || objetivo.rango === "dueño" || objetivo.id === actor.id) return { ok: false, motivo: "intocable" };
  if (actor.rango === "mod" && objetivo.rango !== null) return { ok: false, motivo: "entre_staff" };
  if (actor.rango === "admin" && objetivo.rango === "admin") return { ok: false, motivo: "entre_staff" };
  return { ok: true, por: etiquetaDe(actor.rango!, actor.id) };
}
