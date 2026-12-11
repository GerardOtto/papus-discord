// Pre-sets de la tarjeta (pedido de GyroP, 9 dic. 2026): 3 espacios por Papu para guardar una combinación completa
// (fondo, borde, barra, nombre, aro, título, insignias y lado) y volver a ella con un toque. Viven en D1, así que la
// web (/tarjeta/) y Mi tarjeta del celular ven los mismos. Guardar un pre-set no toca la VM: son solo ids. Al cargarlo,
// la página lo pone en la selección y pide la vista previa; «Guardar» sigue pasando por el bot, que comprueba que el
// Papu tiene cada objeto (si regaló o cambió uno, ese se descarta).
import type { Sql } from "../../../src/cloud/sql";
import { leerEleccion, type Eleccion } from "./api";

export const MAX_PRESETS = 3;

export interface Preset {
  ranura: number;
  eleccion: Eleccion;
  actualizado_at: number;
}

/** 1, 2 o 3 (o null). */
export function leerRanura(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= MAX_PRESETS ? n : null;
}

export async function listarPresets(sql: Sql, papu: string): Promise<(Preset | null)[]> {
  const rows = await sql.all<{ ranura: number; datos: string; actualizado_at: number }>(
    "SELECT ranura, datos, actualizado_at FROM tarjeta_presets WHERE papu_id = ? ORDER BY ranura",
    papu,
  );
  const out: (Preset | null)[] = Array.from({ length: MAX_PRESETS }, () => null);
  for (const r of rows) {
    const e = leerEleccion(JSON.parse(r.datos) as unknown);
    if (e && r.ranura >= 1 && r.ranura <= MAX_PRESETS) out[r.ranura - 1] = { ranura: r.ranura, eleccion: e, actualizado_at: r.actualizado_at };
  }
  return out;
}

/** Guarda (o reemplaza) un espacio. Devuelve un error legible, o null si se guardó. */
export async function guardarPreset(sql: Sql, papu: string, ranuraRaw: unknown, eleccionRaw: unknown, now: number): Promise<string | null> {
  const ranura = leerRanura(ranuraRaw);
  const e = leerEleccion(eleccionRaw);
  if (!ranura || !e) return "Pre-set inválido.";
  await sql.run(
    "INSERT INTO tarjeta_presets (papu_id, ranura, datos, actualizado_at) VALUES (?, ?, ?, ?) ON CONFLICT (papu_id, ranura) DO UPDATE SET datos = excluded.datos, actualizado_at = excluded.actualizado_at",
    papu, ranura, JSON.stringify(e), now,
  );
  return null;
}

export async function borrarPreset(sql: Sql, papu: string, ranuraRaw: unknown): Promise<string | null> {
  const ranura = leerRanura(ranuraRaw);
  if (!ranura) return "Pre-set inválido.";
  await sql.run("DELETE FROM tarjeta_presets WHERE papu_id = ? AND ranura = ?", papu, ranura);
  return null;
}

/**
 * POST con { accion: "guardar" | "borrar", ranura, eleccion? } → { presets } o { error }. Lo comparten la web y el
 * celular (cada uno ya sabe quién es el Papu por su token o sesión).
 */
export async function pedidoPresets(sql: Sql, papu: string, body: unknown, now: number): Promise<{ status: number; data: unknown }> {
  const b = (body ?? {}) as { accion?: unknown; ranura?: unknown; eleccion?: unknown };
  // Un respiro de 1 s entre cambios del mismo Papu (que nadie llene D1 de escrituras con un script).
  const ultimo = await sql.get<{ t: number | null }>("SELECT MAX(actualizado_at) AS t FROM tarjeta_presets WHERE papu_id = ?", papu);
  if (ultimo?.t && now - ultimo.t >= 0 && now - ultimo.t < 1000) return { status: 429, data: { error: "Más despacio: espera un segundo." } };
  const error =
    b.accion === "guardar" ? await guardarPreset(sql, papu, b.ranura, b.eleccion, now)
    : b.accion === "borrar" ? await borrarPreset(sql, papu, b.ranura)
    : "Pedido inválido.";
  if (error) return { status: 400, data: { error } };
  return { status: 200, data: { presets: await listarPresets(sql, papu) } };
}
