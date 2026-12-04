// Insignia «Fan supremo» (idea de Piña en #salón-de-la-fama; diseño A elegido por GyroP, 23 nov. 2026): llega sola cuando
// un Papu tiene TODOS los objetos de un Vocaloid que se pueden conseguir (sin los regalos: fundador, membresía,
// contrabando, prestigio y exclusivos). Solo para los Vocaloids con al menos SUPREMO_MINIMO objetos (con uno solo, el
// «Fan de…», saldría regalada). Es exclusiva y para siempre: si después cambia un objeto, la conserva.
import { esRegalo, type Objeto } from "./rules";

export const SUPREMO_MINIMO = 4;
export const supremoId = (personaje: string) => `insignia-supremo-${personaje}`;

/** Objetos que cuentan para el «Fan supremo» de cada Vocaloid que tiene la insignia en el catálogo. */
export function objetosPorVocaloid(catalog: readonly Objeto[]): Map<string, string[]> {
  const ids = new Set(catalog.map((o) => o.id));
  const out = new Map<string, string[]>();
  for (const o of catalog) {
    if (esRegalo(o)) continue;
    for (const p of o.personajes ?? []) out.set(p, [...(out.get(p) ?? []), o.id]);
  }
  for (const [p, lista] of out) if (lista.length < SUPREMO_MINIMO || !ids.has(supremoId(p))) out.delete(p);
  return out;
}

/** Vocaloids cuyo «Fan supremo» le corresponde y todavía no tiene. */
export function supremosPendientes(porVocaloid: ReadonlyMap<string, readonly string[]>, owned: ReadonlySet<string>): string[] {
  return [...porVocaloid].filter(([p, lista]) => !owned.has(supremoId(p)) && lista.every((id) => owned.has(id))).map(([p]) => p);
}
