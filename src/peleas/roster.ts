// Roster para armar peleas (GyroP, 2 dic. 2026): como la pantalla de «elige a tu luchador» de un juego de pelea. Con
// /pelea sin luchadores, quien puede elegir recibe un mensaje privado con una cuadrícula de caras (imagen) y un botón por
// cara; cada toque llena el siguiente lugar (P1 y P2, los dos equipos del 2vs2, o el jefe y su equipo en la raid) y
// tocar a uno ya elegido lo saca. Son 15 por página (3 filas de 5 botones; las dos últimas filas son para 🎲 Aleatorio,
// 🎲 Rellenar con aleatorios, deshacer, moverse y lanzar; 8 dic. 2026), así que caben todos, a diferencia del autocompletar de Discord (25 opciones). Lo que quede vacío sale al azar.
// Funciones puras: el estado vive en memoria en src/discord/roster.ts.
import type { FighterId } from "./rules";

export type ModoRoster = "1vs1" | "2vs2" | "jefe";

/** Caras por página: 3 filas de 5 botones (Discord da 5 filas de 5; las dos últimas son las de los controles). */
export const POR_PAGINA = 15;

export interface Lugar {
  /** Lo que se muestra en la imagen: «P1», «Equipo 1», «Jefe»… */
  etiqueta: string;
  /** Lugar del jefe de la raid (se elige entre los jefes; los demás, entre los luchadores). */
  jefe: boolean;
  elegido: FighterId | null;
}

export interface Roster {
  id: string;
  userId: string;
  modo: ModoRoster;
  lugares: Lugar[];
  pagina: number;
  /** Orden en que se llenaron los lugares (para «deshacer»). */
  orden: number[];
  creado: number;
}

/** Lugares de cada modo. En la raid: el jefe y `equipo` integrantes. */
export function lugaresDe(modo: ModoRoster, equipo = 4): Lugar[] {
  const l = (etiqueta: string, jefe = false): Lugar => ({ etiqueta, jefe, elegido: null });
  if (modo === "1vs1") return [l("P1"), l("P2")];
  if (modo === "2vs2") return [l("Equipo 1"), l("Equipo 1"), l("Equipo 2"), l("Equipo 2")];
  return [l("Jefe", true), ...Array.from({ length: equipo }, (_, k) => l(`Equipo ${k + 1}`))];
}

export function nuevoRoster(id: string, userId: string, modo: ModoRoster, equipo = 4, now = Date.now()): Roster {
  return { id, userId, modo, lugares: lugaresDe(modo, equipo), pagina: 0, orden: [], creado: now };
}

/** Índice del lugar que toca llenar (el primero vacío), o -1 si están todos. */
export const lugarActivo = (r: Roster): number => r.lugares.findIndex((x) => !x.elegido);

/** Los que se pueden elegir ahora: jefes para el lugar del jefe; si no, los luchadores (menos el jefe elegido). */
export function opciones(r: Roster, luchadores: readonly FighterId[], jefes: readonly FighterId[]): FighterId[] {
  const k = lugarActivo(r);
  const lugar = r.lugares[k >= 0 ? k : r.lugares.length - 1]!;
  if (lugar.jefe) return [...jefes];
  const jefe = r.lugares.find((x) => x.jefe)?.elegido;
  return luchadores.filter((x) => x !== jefe);
}

export const paginas = (n: number): number => Math.max(1, Math.ceil(n / POR_PAGINA));

/** Las caras de la página actual (la página se ajusta si quedó fuera de rango). */
export function pagina(r: Roster, lista: readonly FighterId[]): FighterId[] {
  r.pagina = Math.min(Math.max(0, r.pagina), paginas(lista.length) - 1);
  return lista.slice(r.pagina * POR_PAGINA, (r.pagina + 1) * POR_PAGINA);
}

/**
 * Toque en una cara: si ya estaba elegida, sale de su lugar; si no, entra en el lugar que toca. Devuelve el motivo si
 * no se puede (lugares llenos o no se puede elegir ahí).
 */
export function tocar(r: Roster, id: FighterId, luchadores: readonly FighterId[], jefes: readonly FighterId[]): string | null {
  const ya = r.lugares.findIndex((x) => x.elegido === id);
  if (ya >= 0) {
    const eraJefe = r.lugares[ya]!.jefe;
    r.lugares[ya]!.elegido = null;
    r.orden = r.orden.filter((k) => k !== ya);
    // Sin jefe se vuelve a elegir entre los jefes: desde la primera página.
    if (eraJefe) r.pagina = 0;
    return null;
  }
  const k = lugarActivo(r);
  if (k < 0) return "Ya están todos los lugares: toca a uno para sacarlo o lanza la pelea.";
  if (!opciones(r, luchadores, jefes).includes(id)) return r.lugares[k]!.jefe ? "Primero elige al jefe." : "Ese no puede ir ahí.";
  r.lugares[k]!.elegido = id;
  r.orden.push(k);
  // Al pasar del jefe a su equipo cambia la lista: desde la primera página.
  if (r.lugares[k]!.jefe) r.pagina = 0;
  return null;
}

/**
 * 🎲 Aleatorio: llena el lugar que toca con alguien al azar entre los que se pueden elegir ahí (sin repetir a los ya
 * elegidos). Devuelve el motivo si no se puede.
 */
export function aleatorio(r: Roster, luchadores: readonly FighterId[], jefes: readonly FighterId[], rnd: () => number = Math.random): string | null {
  const k = lugarActivo(r);
  if (k < 0) return "Ya están todos los lugares: toca a uno para sacarlo o lanza la pelea.";
  const ya = new Set(r.lugares.map((x) => x.elegido).filter(Boolean));
  const libres = opciones(r, luchadores, jefes).filter((x) => !ya.has(x));
  if (!libres.length) return "No queda nadie para ese lugar.";
  return tocar(r, libres[Math.floor(rnd() * libres.length)]!, luchadores, jefes);
}

/** 🎲 Rellenar con aleatorios: llena al azar todos los lugares vacíos (los ya elegidos se quedan). */
export function rellenar(r: Roster, luchadores: readonly FighterId[], jefes: readonly FighterId[], rnd: () => number = Math.random): string | null {
  if (lugarActivo(r) < 0) return "Ya están todos los lugares: toca a uno para sacarlo o lanza la pelea.";
  while (lugarActivo(r) >= 0) {
    const error = aleatorio(r, luchadores, jefes, rnd);
    if (error) return error;
  }
  return null;
}

/** Saca al último que se eligió. */
export function deshacer(r: Roster): void {
  const k = r.orden.pop();
  if (k === undefined) return;
  if (r.lugares[k]!.jefe) r.pagina = 0;
  r.lugares[k]!.elegido = null;
}

/** Los elegidos de cada lugar (null = al azar). */
export const elegidos = (r: Roster): (FighterId | null)[] => r.lugares.map((x) => x.elegido);
