// 🃏 Memorize del celular de Neru (GyroP, 23 nov. 2026): parejas de caras de los Vocaloids boca abajo. El MAZO vive en
// D1 (celular_memo): la página solo ve la carta que voltea, así que no se puede espiar. Al hacer todas las parejas deja
// el premio en celular_premios (XP de aciertos de trivia según los intentos y el tamaño; Neru la da, sin límite de
// partidas). Sin LLM (regla 4).
// 28 nov. 2026 (GyroP): ocho tamaños en cuatro dificultades (de 12 a 48 cartas), el tiempo lo mide el servidor (de la
// primera carta a la última, +`penalizacionSeg` por cada pareja fallada) y RETOS contrarreloj entre Papus sin estar
// conectados a la vez: los dos juegan el mismo tablero, el rival no ve el tiempo a batir y gana el menor tiempo (empate:
// menos intentos; si siguen empatados, se devuelve). Con apuesta (Shaulitas ganadas), Neru cobra y paga desde la VM
// (src/celular/memorize-puente.ts), como en el ajedrez.
//   reto: jugando (el retador juega) → esperando (lo ve el rival) → [aceptado → Neru cobra al rival] → rival → terminado
//         y rechazado / vencido / cancelado (sin Shaulitas), con devolución.
import type { Sql } from "../../../src/cloud/sql";
import { beneficioCelular } from "./bodas";

export type DificultadMemorize = "facil" | "media" | "dificil" | "experto";

export interface TamanoMemorize {
  id: string;
  dificultad: DificultadMemorize;
  /** Cartas del tablero (par): la mitad son parejas. */
  cartas: number;
  /** Columnas del tablero en el teléfono. */
  columnas: number;
  /** [hasta N intentos, aciertos de trivia]; con más intentos, `minimo`. Un intento = voltear dos cartas. */
  tramos: [number, number][];
  minimo: number;
}

export interface MemorizeSettings {
  /** Segundos que suma cada pareja fallada al tiempo (para el reto). */
  penalizacionSeg: number;
  tamanos: TamanoMemorize[];
  reto: { apuesta: { minima: number; maxima: number }; comision: number; horas: number };
}

export const MEMORIZE_DEFAULT: MemorizeSettings = {
  penalizacionSeg: 1,
  tamanos: [
    { id: "f12", dificultad: "facil", cartas: 12, columnas: 4, tramos: [[8, 2]], minimo: 1 },
    { id: "f16", dificultad: "facil", cartas: 16, columnas: 4, tramos: [[10, 3], [14, 2]], minimo: 1 },
    { id: "m20", dificultad: "media", cartas: 20, columnas: 4, tramos: [[14, 4], [19, 3]], minimo: 2 },
    { id: "m24", dificultad: "media", cartas: 24, columnas: 4, tramos: [[16, 5], [21, 4], [27, 3]], minimo: 2 },
    { id: "d30", dificultad: "dificil", cartas: 30, columnas: 5, tramos: [[20, 6], [26, 5], [33, 4]], minimo: 3 },
    { id: "d36", dificultad: "dificil", cartas: 36, columnas: 6, tramos: [[24, 7], [31, 6], [39, 5]], minimo: 4 },
    { id: "e42", dificultad: "experto", cartas: 42, columnas: 6, tramos: [[28, 8], [36, 7], [45, 6]], minimo: 5 },
    { id: "e48", dificultad: "experto", cartas: 48, columnas: 6, tramos: [[32, 10], [41, 9], [51, 8]], minimo: 6 },
  ],
  reto: { apuesta: { minima: 10, maxima: 1000 }, comision: 0.1, horas: 24 },
};

export interface CartaMemorize {
  id: string;
  nombre: string;
  /** Archivo en /celular/m/. */
  archivo: string;
}

/** Mazo nuevo: `parejas` caras al azar, cada una dos veces, revuelto. */
export function nuevoMazo(ids: readonly string[], parejas: number, rnd: () => number = Math.random): string[] {
  const elegir = [...ids];
  for (let i = elegir.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [elegir[i], elegir[j]] = [elegir[j]!, elegir[i]!];
  }
  const mazo = elegir.slice(0, Math.min(parejas, elegir.length)).flatMap((id) => [id, id]);
  for (let i = mazo.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [mazo[i], mazo[j]] = [mazo[j]!, mazo[i]!];
  }
  return mazo;
}

/** Aciertos de trivia (para la XP) según los intentos que usó en ese tamaño. */
export function aciertosMemorize(t: Pick<TamanoMemorize, "tramos" | "minimo">, intentos: number): number {
  for (const [hasta, aciertos] of t.tramos) if (intentos <= hasta) return aciertos;
  return t.minimo;
}

/** Tiempo de una partida para el reto (ms): de la primera carta a la última, más la penalización por pareja fallada. */
export function tiempoMemorize(primerAt: number, finAt: number, intentos: number, parejas: number, penalizacionSeg: number): number {
  return Math.max(0, finAt - primerAt) + Math.max(0, intentos - parejas) * penalizacionSeg * 1000;
}

/** Quién gana un reto: menor tiempo; con el mismo tiempo, menos intentos; si no, empate. */
export function ganadorReto(retador: { tiempo: number; intentos: number }, rival: { tiempo: number; intentos: number }): "retador" | "rival" | "empate" {
  if (retador.tiempo !== rival.tiempo) return retador.tiempo < rival.tiempo ? "retador" : "rival";
  if (retador.intentos !== rival.intentos) return retador.intentos < rival.intentos ? "retador" : "rival";
  return "empate";
}

/** Lo que cobra el ganador de un reto con apuesta: las dos apuestas menos la comisión (redondeado hacia abajo). */
export const premioReto = (apuesta: number, comision: number): number => Math.floor(2 * apuesta * (1 - comision));

/** Tiempo para mostrar: «1:08,3» o «58,1 s». */
export function verTiempo(ms: number): string {
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1).replace(".", ",")} s`;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).replace(".", ",").padStart(4, "0")}`;
}

interface Fila {
  id: string;
  papu_id: string;
  tamano: string;
  cartas: string;
  hechas: string;
  abierta: number;
  intentos: number;
  primer_at: number | null;
  terminado_at: number | null;
  reto_id: string | null;
  rol: string | null;
}

export interface FilaReto {
  id: string;
  retador: string;
  rival: string;
  nombre_retador: string;
  nombre_rival: string;
  tamano: string;
  cartas: string;
  apuesta: number;
  estado: string;
  tiempo_retador: number | null;
  intentos_retador: number | null;
  tiempo_rival: number | null;
  intentos_rival: number | null;
  ganador: string | null;
  motivo: string | null;
  creado_at: number;
  vence_at: number;
  actualizado_at: number;
  cobrada: number;
  cobrada_rival: number;
  pagada: number;
  avisada: number;
}

export interface EstadoMemorize {
  id: string;
  tamano: string;
  columnas: number;
  total: number;
  hechas: { pos: number; img: string }[];
  intentos: number;
  /** Reto al que pertenece la partida (si es de un reto). */
  reto?: string;
}

export type Volteo =
  | {
      carta: { pos: number; img: string; nombre: string };
      /** La primera de la pareja (cuando esta es la segunda). */
      otra?: { pos: number; img: string; nombre: string };
      par?: boolean;
      intentos: number;
      fin?: { intentos: number; aciertos: number; tiempo: number; reto?: string };
    }
  | { error: string };

/** Un reto como lo ve un Papu (el rival no ve el tiempo a batir hasta terminar). */
export interface VistaReto {
  id: string;
  retador: { id: string; nombre: string };
  rival: { id: string; nombre: string };
  tamano: string;
  apuesta: number;
  premio: number;
  estado: string;
  vence_at: number;
  ganador: string | null;
  motivo: string | null;
  retadorTiempo: number | null;
  retadorIntentos: number | null;
  rivalTiempo: number | null;
  rivalIntentos: number | null;
}

/** Lo que no se puede hacer y se le dice tal cual al Papu. */
export class MemorizeError extends Error {}

export class Memorize {
  private readonly porId: Map<string, CartaMemorize>;
  private readonly tamanos: Map<string, TamanoMemorize>;

  constructor(private readonly d: { sql: Sql; cartas: CartaMemorize[]; settings: MemorizeSettings; now: () => number; rnd?: () => number }) {
    this.porId = new Map(d.cartas.map((c) => [c.id, c]));
    this.tamanos = new Map(d.settings.tamanos.map((t) => [t.id, t]));
  }

  /** Tamaños que se pueden jugar con las caras que hay (y los que no, para mostrarlos apagados). */
  tamanosDisponibles(): (TamanoMemorize & { disponible: boolean })[] {
    return this.d.settings.tamanos.map((t) => ({ ...t, disponible: t.cartas / 2 <= this.d.cartas.length }));
  }

  private img(id: string): string {
    return `m/${this.porId.get(id)?.archivo ?? ""}`;
  }

  private rnd(): number {
    return (this.d.rnd ?? Math.random)();
  }

  private nuevoId(): string {
    return `${this.d.now().toString(36)}${Math.floor(this.rnd() * 1e9).toString(36)}`;
  }

  private tamano(id: string): TamanoMemorize {
    const t = this.tamanos.get(id);
    if (!t) throw new MemorizeError("Ese tamaño no existe.");
    if (t.cartas / 2 > this.d.cartas.length) throw new MemorizeError("Ese tamaño todavía no tiene suficientes caras.");
    return t;
  }

  /** Partida nueva sola (las viejas sin terminar se olvidan solas). */
  async nueva(papu: string, tamanoId = "f16"): Promise<EstadoMemorize | { error: string }> {
    try {
      const t = this.tamano(tamanoId);
      const mazo = nuevoMazo(this.d.cartas.map((c) => c.id), t.cartas / 2, this.d.rnd);
      return await this.crearPartida(papu, t, mazo, null, null);
    } catch (e) {
      if (e instanceof MemorizeError) return { error: e.message };
      throw e;
    }
  }

  private async crearPartida(papu: string, t: TamanoMemorize, mazo: string[], reto: string | null, rol: "retador" | "rival" | null): Promise<EstadoMemorize> {
    const id = this.nuevoId();
    await this.d.sql.run(
      "INSERT INTO celular_memo (id, papu_id, tamano, cartas, reto_id, rol, creado_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id,
      papu,
      t.id,
      JSON.stringify(mazo),
      reto,
      rol,
      this.d.now(),
    );
    return { id, tamano: t.id, columnas: t.columnas, total: mazo.length, hechas: [], intentos: 0, ...(reto ? { reto } : {}) };
  }

  /** Voltea la carta `pos`. Con la segunda de un intento dice si hicieron pareja; con la última pareja, el premio. */
  async voltear(papu: string, id: string, pos: number, dia: string): Promise<Volteo> {
    const r = await this.d.sql.get<Fila>("SELECT * FROM celular_memo WHERE id = ? AND papu_id = ?", id, papu);
    if (!r) return { error: "Esa partida ya no existe. Empieza otra." };
    if (r.terminado_at) return { error: "Esa partida ya terminó." };
    const cartas = JSON.parse(r.cartas) as string[];
    const hechas = JSON.parse(r.hechas) as number[];
    if (!Number.isInteger(pos) || pos < 0 || pos >= cartas.length || hechas.includes(pos) || pos === r.abierta) return { error: "Esa carta no se puede voltear." };
    const carta = { pos, img: this.img(cartas[pos]!), nombre: this.porId.get(cartas[pos]!)?.nombre ?? "" };
    const now = this.d.now();
    if (r.abierta < 0) {
      // Primera del intento. La condición evita que un doble toque cuente dos veces. El reloj parte con la primera carta.
      const res = await this.d.sql.run(
        "UPDATE celular_memo SET abierta = ?, primer_at = COALESCE(primer_at, ?) WHERE id = ? AND abierta = -1 AND intentos = ?",
        pos,
        now,
        id,
        r.intentos,
      );
      return res.changes ? { carta, intentos: r.intentos } : { error: "Espera un momento." };
    }
    const a = r.abierta;
    const par = cartas[a] === cartas[pos];
    const nuevas = par ? [...hechas, a, pos] : hechas;
    const intentos = r.intentos + 1;
    const fin = nuevas.length === cartas.length;
    const res = await this.d.sql.run(
      "UPDATE celular_memo SET abierta = -1, intentos = ?, hechas = ?, terminado_at = ? WHERE id = ? AND abierta = ? AND intentos = ?",
      intentos,
      JSON.stringify(nuevas),
      fin ? now : null,
      id,
      a,
      r.intentos,
    );
    if (!res.changes) return { error: "Espera un momento." };
    const otra = { pos: a, img: this.img(cartas[a]!), nombre: this.porId.get(cartas[a]!)?.nombre ?? "" };
    if (!fin) return { carta, otra, par, intentos };
    const t = this.tamanos.get(r.tamano) ?? this.d.settings.tamanos[0]!;
    const aciertos = aciertosMemorize(t, intentos);
    // Casado con Anon (beneficio de boda, 1 dic. 2026): segundos menos en el tiempo de los retos.
    const anon = r.reto_id ? (await beneficioCelular(this.d.sql, papu, "anon", "segundos", now)) * 1000 : 0;
    const tiempo = Math.max(0, tiempoMemorize(r.primer_at ?? now, now, intentos, cartas.length / 2, this.d.settings.penalizacionSeg) - anon);
    // Una fila de premio por partida (el día lleva el id: sin límite de partidas con XP, GyroP 23 nov. 2026).
    await this.d.sql.run(
      "INSERT INTO celular_premios (papu_id, juego, dia, intentos, aciertos, creado_at) VALUES (?, 'memorize', ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      papu,
      `${dia}#${id}`,
      intentos,
      aciertos,
      now,
    );
    if (r.reto_id) await this.terminoEnReto(r.reto_id, r.rol, tiempo, intentos);
    return { carta, otra, par, intentos, fin: { intentos, aciertos, tiempo, ...(r.reto_id ? { reto: r.reto_id } : {}) } };
  }

  // ───────────────────────── retos (28 nov. 2026) ─────────────────────────

  private async terminoEnReto(retoId: string, rol: string | null, tiempo: number, intentos: number): Promise<void> {
    const now = this.d.now();
    if (rol === "retador") {
      await this.d.sql.run(
        "UPDATE celular_memo_retos SET estado = 'esperando', tiempo_retador = ?, intentos_retador = ?, actualizado_at = ? WHERE id = ? AND estado = 'jugando'",
        tiempo,
        intentos,
        now,
        retoId,
      );
      return;
    }
    const f = await this.d.sql.get<FilaReto>("SELECT * FROM celular_memo_retos WHERE id = ?", retoId);
    if (!f || f.estado !== "rival" || f.tiempo_retador === null || f.intentos_retador === null) return;
    const g = ganadorReto({ tiempo: f.tiempo_retador, intentos: f.intentos_retador }, { tiempo, intentos });
    const ganador = g === "empate" ? "empate" : g === "retador" ? f.retador : f.rival;
    await this.d.sql.run(
      "UPDATE celular_memo_retos SET estado = 'terminado', tiempo_rival = ?, intentos_rival = ?, ganador = ?, actualizado_at = ? WHERE id = ? AND estado = 'rival'",
      tiempo,
      intentos,
      ganador,
      now,
      retoId,
    );
  }

  /** Los retos que vencieron sin terminar: sin jugar o sin aceptar, se devuelve; si el rival no terminó, pierde. */
  async vencer(): Promise<void> {
    const now = this.d.now();
    await this.d.sql.run("UPDATE celular_memo_retos SET estado = 'vencido', actualizado_at = ? WHERE estado IN ('jugando', 'esperando', 'aceptado') AND vence_at < ?", now, now);
    await this.d.sql.run(
      "UPDATE celular_memo_retos SET estado = 'terminado', ganador = retador, motivo = 'abandono', actualizado_at = ? WHERE estado = 'rival' AND vence_at < ?",
      now,
      now,
    );
  }

  /** Reta a un Papu: el retador juega primero (devuelve su partida); el rival juega el mismo tablero después. */
  async retar(de: { id: string; nombre: string }, a: { id: string; nombre: string }, tamanoId: string, apuesta: number): Promise<EstadoMemorize> {
    if (de.id === a.id) throw new MemorizeError("No puedes retarte a ti mismo.");
    const t = this.tamano(tamanoId);
    const { minima, maxima } = this.d.settings.reto.apuesta;
    if (!Number.isInteger(apuesta) || (apuesta !== 0 && (apuesta < minima || apuesta > maxima))) throw new MemorizeError(`La apuesta va de ${minima} a ${maxima} Shaulitas (o 0, sin apuesta).`);
    await this.vencer();
    const abiertos = await this.d.sql.get<{ n: number }>("SELECT COUNT(*) AS n FROM celular_memo_retos WHERE retador = ? AND estado IN ('jugando', 'esperando', 'aceptado', 'rival')", de.id);
    if ((abiertos?.n ?? 0) >= 5) throw new MemorizeError("Ya tienes 5 retos sin terminar. Espera a que los jueguen.");
    const mazo = nuevoMazo(this.d.cartas.map((c) => c.id), t.cartas / 2, this.d.rnd);
    const id = this.nuevoId();
    const now = this.d.now();
    await this.d.sql.run(
      `INSERT INTO celular_memo_retos (id, retador, rival, nombre_retador, nombre_rival, tamano, cartas, apuesta, estado, creado_at, vence_at, actualizado_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'jugando', ?, ?, ?)`,
      id,
      de.id,
      a.id,
      de.nombre.slice(0, 40),
      a.nombre.slice(0, 40),
      t.id,
      JSON.stringify(mazo),
      apuesta,
      now,
      now + this.d.settings.reto.horas * 3_600_000,
      now,
    );
    return this.crearPartida(de.id, t, mazo, id, "retador");
  }

  /** El rival acepta (sin apuesta, juega ya; con apuesta, primero Neru le cobra) o rechaza. */
  async responder(papu: string, id: string, accion: "aceptar" | "rechazar"): Promise<VistaReto> {
    await this.vencer();
    const f = await this.d.sql.get<FilaReto>("SELECT * FROM celular_memo_retos WHERE id = ?", id);
    if (!f || f.rival !== papu) throw new MemorizeError("Ese reto no es para ti.");
    if (f.estado !== "esperando") throw new MemorizeError("Ese reto ya no se puede responder.");
    if (accion === "aceptar" && f.apuesta > 0 && !f.cobrada) throw new MemorizeError("Neru todavía está cobrando la apuesta al retador. Prueba en unos segundos.");
    const estado = accion === "rechazar" ? "rechazado" : f.apuesta > 0 ? "aceptado" : "rival";
    // Al aceptar le queda al menos 1 hora para jugar (aunque el reto estuviera por vencer).
    const now = this.d.now();
    await this.d.sql.run(
      "UPDATE celular_memo_retos SET estado = ?, vence_at = MAX(vence_at, ?), actualizado_at = ? WHERE id = ? AND estado = 'esperando'",
      estado,
      accion === "aceptar" ? now + 3_600_000 : 0,
      now,
      id,
    );
    return this.vista((await this.d.sql.get<FilaReto>("SELECT * FROM celular_memo_retos WHERE id = ?", id))!, papu);
  }

  /** El rival juega el tablero del reto (una sola partida por reto: si ya la empezó, la sigue). */
  async jugarReto(papu: string, id: string): Promise<EstadoMemorize> {
    await this.vencer();
    const f = await this.d.sql.get<FilaReto>("SELECT * FROM celular_memo_retos WHERE id = ?", id);
    if (!f || f.rival !== papu) throw new MemorizeError("Ese reto no es para ti.");
    if (f.estado === "aceptado") throw new MemorizeError("Neru te está cobrando la apuesta. Un momento…");
    if (f.estado !== "rival") throw new MemorizeError("Ese reto ya no se puede jugar.");
    const t = this.tamanos.get(f.tamano) ?? this.tamano(f.tamano);
    const ya = await this.d.sql.get<Fila>("SELECT * FROM celular_memo WHERE reto_id = ? AND rol = 'rival'", id);
    if (ya) {
      const cartas = JSON.parse(ya.cartas) as string[];
      const hechas = JSON.parse(ya.hechas) as number[];
      return { id: ya.id, tamano: t.id, columnas: t.columnas, total: cartas.length, hechas: hechas.map((pos) => ({ pos, img: this.img(cartas[pos]!) })), intentos: ya.intentos, reto: id };
    }
    return this.crearPartida(papu, t, JSON.parse(f.cartas) as string[], id, "rival");
  }

  /** Retos del Papu (como retador o rival), los más nuevos primero. */
  async mios(papu: string): Promise<VistaReto[]> {
    await this.vencer();
    const filas = await this.d.sql.all<FilaReto>("SELECT * FROM celular_memo_retos WHERE retador = ? OR rival = ? ORDER BY creado_at DESC LIMIT 20", papu, papu);
    // El rival solo ve los retos que el retador ya jugó.
    return filas.filter((f) => f.retador === papu || f.estado !== "jugando").map((f) => this.vista(f, papu));
  }

  private vista(f: FilaReto, papu: string): VistaReto {
    // El tiempo a batir queda oculto para el rival hasta que el reto termine (GyroP, 28 nov. 2026).
    const oculto = f.rival === papu && f.estado !== "terminado";
    return {
      id: f.id,
      retador: { id: f.retador, nombre: f.nombre_retador },
      rival: { id: f.rival, nombre: f.nombre_rival },
      tamano: f.tamano,
      apuesta: f.apuesta,
      premio: f.apuesta ? premioReto(f.apuesta, this.d.settings.reto.comision) : 0,
      estado: f.estado,
      vence_at: f.vence_at,
      ganador: f.ganador,
      motivo: f.motivo,
      retadorTiempo: oculto ? null : f.tiempo_retador,
      retadorIntentos: oculto ? null : f.intentos_retador,
      rivalTiempo: f.tiempo_rival,
      rivalIntentos: f.intentos_rival,
    };
  }
}
