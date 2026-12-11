// Ediciones del ranking (GyroP, 28 nov. 2026): cada publicación diaria guarda el puesto de cada Papu en cada ranking
// (nivel, Shaulitas, colección y trivia), y la siguiente muestra cuántos puestos subió o bajó desde la de AYER (la
// última edición de un día anterior). Tabla ranking_ediciones (migración 38).
import { transaction, type Db } from "../db/database";
import type { Cambio } from "./ranking";

export interface Puesto {
  userId: string;
  pos: number;
}

/** Puestos con empates (mismo número = mismo puesto, como en los rankings): la lista ya viene ordenada de más a menos. */
export function conPuestos<E extends { userId: string; n: number }>(list: readonly E[]): (E & { pos: number })[] {
  const out: (E & { pos: number })[] = [];
  list.forEach((e, k) => out.push({ ...e, pos: k > 0 && list[k - 1]!.n === e.n ? out[k - 1]!.pos : k + 1 }));
  return out;
}

/**
 * Cambio de puesto de un Papu: puestos que subió (+) o bajó (−) desde la edición anterior; "nuevo" si no estaba o si
 * entró al top (`top`) desde afuera; null si no hay edición anterior con que comparar (la primera no lleva flechas).
 */
export function cambioDePuesto(prev: ReadonlyMap<string, number> | null, userId: string, pos: number, top: number): Cambio {
  if (!prev) return null;
  const old = prev.get(userId);
  if (old === undefined || (old > top && pos <= top)) return "nuevo";
  return old - pos;
}

export class EdicionesRanking {
  constructor(private readonly db: Db) {}

  /** Guarda (o reemplaza) la edición del día `dia` de un ranking. */
  guardar(dia: string, tipo: string, puestos: readonly Puesto[]): void {
    transaction(this.db, () => {
      this.db.prepare("DELETE FROM ranking_ediciones WHERE dia = ? AND tipo = ?").run(dia, tipo);
      const ins = this.db.prepare("INSERT OR REPLACE INTO ranking_ediciones (dia, tipo, user_id, pos) VALUES (?, ?, ?, ?)");
      for (const p of puestos) ins.run(dia, tipo, p.userId, p.pos);
    });
  }

  /** Puestos de la última edición de ese ranking ANTES del día `dia` (la de ayer, normalmente); null si no hay. */
  anterior(tipo: string, dia: string): Map<string, number> | null {
    const row = this.db.prepare("SELECT MAX(dia) AS d FROM ranking_ediciones WHERE tipo = ? AND dia < ?").get(tipo, dia) as { d: string | null };
    if (!row.d) return null;
    const rows = this.db.prepare("SELECT user_id, pos FROM ranking_ediciones WHERE tipo = ? AND dia = ?").all(tipo, row.d) as { user_id: string; pos: number }[];
    return new Map(rows.map((r) => [r.user_id, r.pos]));
  }

  /** Borra las ediciones de antes de `antesDe` (mantenimiento). */
  prune(antesDe: string): void {
    this.db.prepare("DELETE FROM ranking_ediciones WHERE dia < ?").run(antesDe);
  }
}
