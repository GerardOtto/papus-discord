// Personalizar la tarjeta en la web (worker/src/tarjeta/api.ts): lo que el bot le cuenta a la página (lo que el Papu
// tiene y lleva puesto) y cómo aplica lo que la página pide. La página nunca decide: aquí solo pasa lo que el Papu de
// verdad tiene (regla: los objetos se consiguen en la tienda, sobres o fabricando, nunca desde la web).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { CoinService } from "./service";
import { RAREZA_NOMBRE, type Objeto, type Tipo } from "./rules";

/** Nombres cortos de los personajes de los objetos (para el filtro; GyroP, 28 nov. 2026). */
const PERSONAJE_NOMBRE: Record<string, string> = {
  teto: "Teto", miku: "Miku", luka: "Luka", neru: "Neru", rin: "Rin", len: "Len", kaito: "Kaito", meiko: "Meiko",
  gumi: "Gumi", gakupo: "Gakupo", ia: "IA", haku: "Haku", flower: "flower", adachirei: "Adachi Rei", ruko: "Ruko",
  ted: "Ted", nero: "Nero", lily: "Lily", defoko: "Defoko", kafu: "KAFU", momo: "Momo", kanon: "Kanon", anon: "Anon",
};

/** Nombres de las temporadas (config/objetos.json). */
const TEMPORADA_NOMBRE: Record<string, string> = (() => {
  try {
    const c = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../config/objetos.json"), "utf8")) as { temporadas?: { id: string; nombre: string }[] };
    return { mercado: "Mercado negro", especial: "Especiales", ...Object.fromEntries((c.temporadas ?? []).map((t) => [t.id, t.nombre])) };
  } catch {
    return {};
  }
})();

export const RANURAS_SIMPLES = ["fondo", "borde", "barra", "nombre", "aro", "titulo"] as const satisfies readonly Tipo[];
type Ranura = (typeof RANURAS_SIMPLES)[number];

export interface Eleccion extends Record<Ranura, string | null> {
  insignias: string[];
  lado: "izquierda" | "derecha";
}

export interface ObjetoSnapshot {
  id: string;
  nombre: string;
  tipo: Tipo;
  rareza: string;
  animado: boolean;
  /** Para los filtros de la página y del celular (28 nov. 2026). */
  personajes: string[];
  temporada: string;
}

export interface Snapshot {
  nombre: string;
  objetos: ObjetoSnapshot[];
  /**
   * Los objetos del catálogo que aún no tiene (filtro «No obtenidos», GyroP, 2 dic. 2026): solo se miran, con un «?»
   * encima; nunca se pueden poner (elegidos() descarta lo que no tiene).
   */
  faltan: ObjetoSnapshot[];
  /** Nombres visibles de las rarezas, los personajes y las temporadas que aparecen en `objetos` y `faltan`. */
  nombres: { rarezas: Record<string, string>; personajes: Record<string, string>; temporadas: Record<string, string> };
  equipado: Eleccion;
  /** Cuántas insignias puede ponerse: 3, o 4 con membresía Baguette o más (`insigniaExtra`, PLAN §2). */
  maxInsignias: number;
  /** La tarjeta actual (JPEG en base64), para que la página no empiece vacía. */
  tarjeta?: string;
}

/** Lo que lleva puesto ahora, con la forma que usa la página. */
export function equipadoActual(coins: Pick<CoinService, "equipped">, userId: string, lado: string | null): Eleccion {
  const eq = coins.equipped(userId);
  const e = Object.fromEntries(RANURAS_SIMPLES.map((r) => [r, eq.get(r)?.id ?? null])) as Record<Ranura, string | null>;
  const insignias = [...eq.entries()].filter(([k]) => k.startsWith("insignia")).sort(([a], [b]) => a.localeCompare(b)).map(([, o]) => o.id);
  return { ...e, insignias, lado: lado === "derecha" ? "derecha" : "izquierda" };
}

export const aSnapshot = (o: Objeto): ObjetoSnapshot => ({ id: o.id, nombre: o.nombre, tipo: o.tipo, rareza: o.rareza, animado: !!o.animado, personajes: o.personajes ?? [], temporada: o.temporada });

/** Su colección y lo que le falta (en el orden del catálogo), y lo puesto. */
export function snapshot(coins: Pick<CoinService, "equipped" | "owned" | "catalog">, userId: string, nombre: string, lado: string | null, maxInsignias = 3): Snapshot {
  const own = coins.owned(userId);
  const objetos = coins.catalog.filter((o) => own.has(o.id)).map(aSnapshot);
  const faltan = coins.catalog.filter((o) => !own.has(o.id)).map(aSnapshot);
  const nombres: Snapshot["nombres"] = { rarezas: {}, personajes: {}, temporadas: {} };
  for (const o of [...objetos, ...faltan]) {
    nombres.rarezas[o.rareza] = RAREZA_NOMBRE[o.rareza as keyof typeof RAREZA_NOMBRE] ?? o.rareza;
    nombres.temporadas[o.temporada] = TEMPORADA_NOMBRE[o.temporada] ?? o.temporada;
    for (const p of o.personajes) nombres.personajes[p] = PERSONAJE_NOMBRE[p] ?? p;
  }
  return { nombre, objetos, faltan, nombres, equipado: equipadoActual(coins, userId, lado), maxInsignias };
}

/**
 * Lo elegido, solo con lo que el Papu tiene y del tipo correcto (lo demás se descarta). Devuelve las ranuras como las
 * usa la tarjeta (insignia1..3, o ..4 con `maxInsignias` 4) y lo descartado.
 */
export function elegidos(coins: Pick<CoinService, "owned" | "byId">, userId: string, e: Eleccion, maxInsignias = 3): { equipo: Map<string, Objeto>; descartados: string[] } {
  const own = coins.owned(userId);
  const equipo = new Map<string, Objeto>();
  const descartados: string[] = [];
  const valido = (id: string, tipo: Tipo) => {
    const o = coins.byId.get(id);
    if (o && o.tipo === tipo && own.has(id)) return o;
    descartados.push(id);
    return null;
  };
  for (const r of RANURAS_SIMPLES) {
    const id = e[r];
    const o = id ? valido(id, r) : null;
    if (o) equipo.set(r, o);
  }
  [...new Set(e.insignias)].slice(0, maxInsignias).forEach((id) => {
    const o = valido(id, "insignia");
    if (o) equipo.set(`insignia${[...equipo.keys()].filter((k) => k.startsWith("insignia")).length + 1}`, o);
  });
  return { equipo, descartados };
}

/** Guarda lo elegido (solo lo que tiene). */
export function aplicar(coins: Pick<CoinService, "owned" | "byId" | "equip">, userId: string, e: Eleccion, maxInsignias = 3): { descartados: string[] } {
  const { equipo, descartados } = elegidos(coins, userId, e, maxInsignias);
  for (const r of RANURAS_SIMPLES) coins.equip(userId, r, equipo.get(r) ? [equipo.get(r)!.id] : null);
  coins.equip(userId, "insignia", [...equipo.entries()].filter(([k]) => k.startsWith("insignia")).map(([, o]) => o.id), maxInsignias);
  return { descartados };
}
