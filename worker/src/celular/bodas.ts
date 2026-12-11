// Beneficios de boda en el celular (GyroP, 1 dic. 2026; PLAN §3.2). Las bodas viven en el bot: Neru deja en D1
// (celular_bodas) quién está casado con quién, hasta cuándo y los números de su beneficio (src/celular/puente.ts).
// Gumi: una vida más en el Ahorcado. Anon: segundos menos en el tiempo de los retos de Memorize.
import type { Sql } from "../../../src/cloud/sql";

export interface BodaCelular {
  bot: string;
  valores: Record<string, number>;
}

/** Con quién está casado ahora (null = con nadie o la tabla todavía no existe). */
export async function bodaDe(sql: Sql, papu: string, now: number): Promise<BodaCelular | null> {
  const r = await sql.get<{ bot: string; valores: string }>("SELECT bot, valores FROM celular_bodas WHERE papu_id = ? AND hasta > ?", papu, now).catch(() => undefined);
  if (!r) return null;
  try {
    return { bot: r.bot, valores: JSON.parse(r.valores) as Record<string, number> };
  } catch {
    return { bot: r.bot, valores: {} };
  }
}

/** El número `clave` del beneficio si está casado con `bot`; 0 si no. */
export async function beneficioCelular(sql: Sql, papu: string, bot: string, clave: string, now: number): Promise<number> {
  const b = await bodaDe(sql, papu, now);
  const v = b?.bot === bot ? b.valores[clave] : undefined;
  return typeof v === "number" ? v : 0;
}
