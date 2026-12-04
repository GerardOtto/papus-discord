// Juegos repetibles del celular de Neru (GyroP, 28 nov. 2026): 🥖 Busca-baguettes (buscaminas de Teto), 🔤 Ahorcado
// Vocaloid, 🧱 Deslizante (piezas deslizantes de una cara), 🧩 Rompecabezas (arrastrar piezas con pestañas desde una
// bandeja al tablero; 28 nov. 2026) y 🟡 Conecta 4 contra un Vocaloid. Sin límite de partidas:
// al ganar dejan el premio en celular_premios (XP de aciertos de trivia, que Neru da con el rendimiento diario).
// Para que no se haga trampa, la solución vive aquí (D1, celular_juegos) y nunca llega a la página: las baguettes del
// buscaminas, la palabra del ahorcado y la jugada del Vocaloid las decide el servidor; el rompecabezas manda la lista
// de movimientos y el servidor la comprueba. Sin LLM (regla 4).
import type { Sql } from "../../../src/cloud/sql";

import { beneficioCelular } from "./bodas";

export type JuegoId = "baguettes" | "ahorcado" | "rompecabezas" | "conecta4" | "armar";

export class JuegoError extends Error {}

interface FilaJuego {
  id: string;
  papu_id: string;
  juego: JuegoId;
  nivel: string;
  secreto: string;
  estado: string;
  terminado_at: number | null;
}

// ───────────────────────── 🥖 Busca-baguettes ─────────────────────────

export const BAGUETTES = {
  facil: { filas: 8, cols: 8, baguettes: 10, aciertos: 2 },
  media: { filas: 11, cols: 9, baguettes: 18, aciertos: 4 },
  dificil: { filas: 14, cols: 10, baguettes: 30, aciertos: 6 },
} as const;
export type NivelBaguettes = keyof typeof BAGUETTES;

/** Vecinos de una casilla (pos = fila × cols + col). */
export function vecinos(pos: number, filas: number, cols: number): number[] {
  const f = Math.floor(pos / cols), c = pos % cols;
  const out: number[] = [];
  for (let df = -1; df <= 1; df++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!df && !dc) continue;
      const nf = f + df, nc = c + dc;
      if (nf >= 0 && nf < filas && nc >= 0 && nc < cols) out.push(nf * cols + nc);
    }
  return out;
}

/** Baguettes al azar, nunca en la primera casilla ni a su alrededor (el primer toque siempre abre espacio). */
export function ponerBaguettes(filas: number, cols: number, n: number, seguro: number, rnd: () => number): number[] {
  const prohibidas = new Set([seguro, ...vecinos(seguro, filas, cols)]);
  const libres = Array.from({ length: filas * cols }, (_, k) => k).filter((k) => !prohibidas.has(k));
  for (let i = libres.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [libres[i], libres[j]] = [libres[j]!, libres[i]!];
  }
  return libres.slice(0, n).sort((a, b) => a - b);
}

/** Abre una casilla: si no tiene baguettes cerca, abre las de alrededor (como el buscaminas). */
export function abrirCasilla(baguettes: ReadonlySet<number>, abiertas: ReadonlySet<number>, pos: number, filas: number, cols: number): { pos: number; n: number }[] {
  const out: { pos: number; n: number }[] = [];
  const vistas = new Set(abiertas);
  const pila = [pos];
  while (pila.length) {
    const p = pila.pop()!;
    if (vistas.has(p)) continue;
    vistas.add(p);
    const vs = vecinos(p, filas, cols);
    const n = vs.filter((v) => baguettes.has(v)).length;
    out.push({ pos: p, n });
    if (n === 0) for (const v of vs) if (!vistas.has(v) && !baguettes.has(v)) pila.push(v);
  }
  return out;
}

// ───────────────────────── 🔤 Ahorcado ─────────────────────────

export const AHORCADO_FALLOS = 6;

/** Letra base para comparar (sin tildes; la Ñ se mantiene). */
export function letraBase(ch: string): string {
  const u = ch.toUpperCase();
  if (u === "Ñ") return "Ñ";
  return u.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const esLetra = (ch: string) => /^[A-ZÑ]$/.test(letraBase(ch));

/** La palabra con las letras sin adivinar como «_» (lo que no es letra se muestra tal cual). */
export function patron(palabra: string, usadas: ReadonlySet<string>): string {
  return [...palabra].map((ch) => (esLetra(ch) && !usadas.has(letraBase(ch)) ? "_" : ch)).join("");
}

/** Aciertos de XP según los fallos (perder no da). */
export const aciertosAhorcado = (fallos: number): number => (fallos <= 1 ? 3 : fallos <= 3 ? 2 : 1);

// ───────────────────────── 🧱 Rompecabezas ─────────────────────────

export const ROMPECABEZAS: Record<number, { tramos: [number, number][]; minimo: number }> = {
  3: { tramos: [[45, 2]], minimo: 1 },
  4: { tramos: [[130, 4], [220, 3]], minimo: 2 },
  5: { tramos: [[280, 6], [450, 5]], minimo: 4 },
};

/** Mueve la pieza `pieza` (posición) al hueco si está al lado. Devuelve el tablero nuevo o null si no se puede. */
export function moverPieza(t: readonly number[], lado: number, pieza: number): number[] | null {
  const hueco = t.indexOf(0);
  const fh = Math.floor(hueco / lado), ch = hueco % lado, fp = Math.floor(pieza / lado), cp = pieza % lado;
  if (Math.abs(fh - fp) + Math.abs(ch - cp) !== 1) return null;
  const n = [...t];
  [n[hueco], n[pieza]] = [n[pieza]!, n[hueco]!];
  return n;
}

/** Resuelto: 1, 2, …, n−1 y el hueco (0) al final. */
export const resuelto = (t: readonly number[]): boolean => t.every((v, k) => v === (k === t.length - 1 ? 0 : k + 1));

/** Revuelve con movimientos de verdad desde el resuelto (siempre tiene solución). */
export function revolver(lado: number, rnd: () => number): number[] {
  let t = Array.from({ length: lado * lado }, (_, k) => (k === lado * lado - 1 ? 0 : k + 1));
  let antes = -1;
  for (let k = 0; k < lado * lado * 30 || resuelto(t); k++) {
    const hueco = t.indexOf(0);
    const opciones = vecinos(hueco, lado, lado).filter((p) => Math.floor(p / lado) === Math.floor(hueco / lado) || p % lado === hueco % lado).filter((p) => p !== antes);
    const p = opciones[Math.floor(rnd() * opciones.length)]!;
    t = moverPieza(t, lado, p)!;
    antes = hueco;
  }
  return t;
}

export function aciertosRompecabezas(lado: number, movimientos: number): number {
  const c = ROMPECABEZAS[lado]!;
  for (const [hasta, a] of c.tramos) if (movimientos <= hasta) return a;
  return c.minimo;
}

// ───────────────────────── 🧩 Rompecabezas de arrastrar (28 nov. 2026) ─────────────────────────

/** Piezas por lado, XP según errores ([hasta N errores, aciertos]; con más, minimo). 16, 36, 49 y 64 piezas (GyroP). */
export const ARMAR = {
  facil: { lado: 4, tramos: [[4, 3], [8, 2]], minimo: 1 },
  media: { lado: 6, tramos: [[9, 5], [18, 4]], minimo: 3 },
  dificil: { lado: 7, tramos: [[12, 7], [24, 6]], minimo: 5 },
  experto: { lado: 8, tramos: [[16, 9], [32, 8]], minimo: 6 },
} as const satisfies Record<string, { lado: number; tramos: readonly (readonly [number, number])[]; minimo: number }>;
export type NivelArmar = keyof typeof ARMAR;
/** Lo más rápido que se puede poner cada pieza (para que no lo resuelva un programa). */
export const ARMAR_MS_POR_PIEZA = 700;

export function aciertosArmar(nivel: NivelArmar, errores: number): number {
  const n = ARMAR[nivel];
  for (const [hasta, a] of n.tramos) if (errores <= hasta) return a;
  return n.minimo;
}

/**
 * Revisa lo que mandó la página: cada jugada es «la pieza p soltada en la casilla c». Una pieza se queda solo en su
 * casilla (p = c); soltarla en otra cuenta como error. Al final tienen que estar todas puestas, cada una una vez.
 */
export function revisarArmado(piezas: number, jugadas: unknown): { errores: number } | { error: string } {
  if (!Array.isArray(jugadas) || jugadas.length > piezas * 20) return { error: "Jugadas inválidas." };
  const puestas = new Set<number>();
  let errores = 0;
  for (const j of jugadas as { p?: unknown; c?: unknown }[]) {
    const p = Number(j?.p), c = Number(j?.c);
    if (!Number.isInteger(p) || !Number.isInteger(c) || p < 0 || c < 0 || p >= piezas || c >= piezas) return { error: "Jugadas inválidas." };
    if (puestas.has(p) || puestas.has(c)) return { error: "Hay una pieza puesta dos veces." };
    if (p === c) puestas.add(p);
    else errores++;
  }
  if (puestas.size !== piezas) return { error: "Todavía faltan piezas." };
  return { errores };
}

// ───────────────────────── 🟡 Conecta 4 ─────────────────────────

export const C4_FILAS = 6;
export const C4_COLS = 7;
/** Vocaloid rival de cada nivel, cuánto piensa (jugadas hacia adelante; 4 como mucho: el worker gratis tiene ~10 ms de CPU) y la XP al ganarle. */
export const CONECTA4 = {
  facil: { rival: "teto", profundidad: 1, azar: 0.35, aciertos: 1 },
  media: { rival: "miku", profundidad: 3, azar: 0.1, aciertos: 2 },
  dificil: { rival: "luka", profundidad: 4, azar: 0, aciertos: 4 },
} as const;
export type NivelConecta4 = keyof typeof CONECTA4;

/** Fila donde cae una ficha en la columna (null si está llena). Tablero: fila 0 = arriba. */
export function caeEn(t: readonly number[], col: number): number | null {
  for (let f = C4_FILAS - 1; f >= 0; f--) if (!t[f * C4_COLS + col]) return f;
  return null;
}

/** Las cuatro en línea de `quien` (posiciones) o null. */
export function cuatro(t: readonly number[], quien: number): number[] | null {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;
  for (let f = 0; f < C4_FILAS; f++)
    for (let c = 0; c < C4_COLS; c++)
      for (const [df, dc] of dirs) {
        const linea: number[] = [];
        for (let k = 0; k < 4; k++) {
          const nf = f + df * k, nc = c + dc * k;
          if (nf < 0 || nf >= C4_FILAS || nc < 0 || nc >= C4_COLS || t[nf * C4_COLS + nc] !== quien) break;
          linea.push(nf * C4_COLS + nc);
        }
        if (linea.length === 4) return linea;
      }
  return null;
}

/** Valor de un tablero para la IA (2): ventanas de 4 con fichas propias y sin rivales, y el centro. */
function evaluar(t: readonly number[]): number {
  let v = 0;
  for (let f = 0; f < C4_FILAS; f++) v += (t[f * C4_COLS + 3] === 2 ? 3 : 0) - (t[f * C4_COLS + 3] === 1 ? 3 : 0);
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;
  for (let f = 0; f < C4_FILAS; f++)
    for (let c = 0; c < C4_COLS; c++)
      for (const [df, dc] of dirs) {
        const ef = f + df * 3, ec = c + dc * 3;
        if (ef < 0 || ef >= C4_FILAS || ec < 0 || ec >= C4_COLS) continue;
        let ia = 0, papu = 0;
        for (let k = 0; k < 4; k++) {
          const x = t[(f + df * k) * C4_COLS + c + dc * k];
          if (x === 2) ia++;
          else if (x === 1) papu++;
        }
        if (ia && !papu) v += ia === 3 ? 5 : ia === 2 ? 2 : 0;
        if (papu && !ia) v -= papu === 3 ? 6 : papu === 2 ? 2 : 0;
      }
  return v;
}

const ORDEN = [3, 2, 4, 1, 5, 0, 6];

function minimax(t: number[], prof: number, alfa: number, beta: number, max: boolean): number {
  if (cuatro(t, 2)) return 100_000 + prof;
  if (cuatro(t, 1)) return -100_000 - prof;
  if (prof === 0 || t.every((x) => x)) return evaluar(t);
  let mejor = max ? -Infinity : Infinity;
  for (const c of ORDEN) {
    const f = caeEn(t, c);
    if (f === null) continue;
    t[f * C4_COLS + c] = max ? 2 : 1;
    const v = minimax(t, prof - 1, alfa, beta, !max);
    t[f * C4_COLS + c] = 0;
    if (max) {
      mejor = Math.max(mejor, v);
      alfa = Math.max(alfa, v);
    } else {
      mejor = Math.min(mejor, v);
      beta = Math.min(beta, v);
    }
    if (beta <= alfa) break;
  }
  return mejor;
}

/** Jugada del Vocaloid (2): gana si puede, tapa si el Papu gana, y si no piensa `profundidad` jugadas (con algo de azar). */
export function jugadaIA(t: readonly number[], nivel: NivelConecta4, rnd: () => number): number {
  const libres = ORDEN.filter((c) => caeEn(t, c) !== null);
  const cfg = CONECTA4[nivel];
  const b = [...t];
  for (const quien of [2, 1]) {
    for (const c of libres) {
      const f = caeEn(b, c)!;
      b[f * C4_COLS + c] = quien;
      const gana = !!cuatro(b, quien);
      b[f * C4_COLS + c] = 0;
      if (gana) return c;
    }
  }
  if (rnd() < cfg.azar) return libres[Math.floor(rnd() * libres.length)]!;
  let mejor = libres[0]!, valor = -Infinity;
  for (const c of libres) {
    const f = caeEn(b, c)!;
    b[f * C4_COLS + c] = 2;
    const v = minimax(b, cfg.profundidad - 1, -Infinity, Infinity, false) + rnd() * 0.5;
    b[f * C4_COLS + c] = 0;
    if (v > valor) [mejor, valor] = [c, v];
  }
  return mejor;
}

// ───────────────────────── partidas en D1 ─────────────────────────

export interface Palabra {
  palabra: string;
  pista: string;
}

export class Juegos {
  constructor(
    private readonly d: {
      sql: Sql;
      /** Palabras del ahorcado (nombres de personajes con su pista). */
      palabras: Palabra[];
      /** Imágenes para el deslizante (archivos de /celular/m/). */
      imagenes: string[];
      /** Imágenes grandes para el rompecabezas de arrastrar (archivos de /celular/rc/); sin ellas, las del deslizante. */
      imagenesGrandes?: string[];
      now: () => number;
      rnd?: () => number;
    },
  ) {}

  private rnd(): number {
    return (this.d.rnd ?? Math.random)();
  }

  private async crear(papu: string, juego: JuegoId, nivel: string, secreto: unknown, estado: unknown): Promise<string> {
    const id = `${this.d.now().toString(36)}${Math.floor(this.rnd() * 1e9).toString(36)}`;
    await this.d.sql.run(
      "INSERT INTO celular_juegos (id, papu_id, juego, nivel, secreto, estado, creado_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      id,
      papu,
      juego,
      nivel,
      JSON.stringify(secreto),
      JSON.stringify(estado),
      this.d.now(),
    );
    return id;
  }

  private async fila(papu: string, id: string, juego: JuegoId): Promise<FilaJuego> {
    const f = await this.d.sql.get<FilaJuego>("SELECT * FROM celular_juegos WHERE id = ? AND papu_id = ? AND juego = ?", id, papu, juego);
    if (!f) throw new JuegoError("Esa partida ya no existe. Empieza otra.");
    if (f.terminado_at) throw new JuegoError("Esa partida ya terminó.");
    return f;
  }

  /** Guarda el estado nuevo solo si nadie lo cambió entretanto (doble toque). */
  private async guardar(f: FilaJuego, estado: unknown, fin: boolean, secreto?: unknown): Promise<void> {
    const res = await this.d.sql.run(
      `UPDATE celular_juegos SET estado = ?, terminado_at = ?${secreto !== undefined ? ", secreto = ?" : ""} WHERE id = ? AND estado = ?`,
      ...[JSON.stringify(estado), fin ? this.d.now() : null, ...(secreto !== undefined ? [JSON.stringify(secreto)] : []), f.id, f.estado],
    );
    if (!res.changes) throw new JuegoError("Espera un momento.");
  }

  private async premio(papu: string, juego: JuegoId, id: string, dia: string, intentos: number, aciertos: number): Promise<void> {
    if (aciertos <= 0) return;
    await this.d.sql.run(
      "INSERT INTO celular_premios (papu_id, juego, dia, intentos, aciertos, creado_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      papu,
      juego,
      `${dia}#${id}`,
      intentos,
      aciertos,
      this.d.now(),
    );
  }

  // 🥖 Busca-baguettes

  async nuevaBaguettes(papu: string, nivel: string): Promise<{ id: string; filas: number; cols: number; baguettes: number }> {
    const n = BAGUETTES[nivel as NivelBaguettes];
    if (!n) throw new JuegoError("Ese nivel no existe.");
    // Las baguettes se ponen al primer toque (para que nunca pierda al empezar).
    const id = await this.crear(papu, "baguettes", nivel, null, { abiertas: [] });
    return { id, filas: n.filas, cols: n.cols, baguettes: n.baguettes };
  }

  async abrirBaguettes(papu: string, id: string, pos: number, dia: string): Promise<{ abiertas: { pos: number; n: number }[]; fin?: { gano: boolean; aciertos: number; baguettes: number[] } }> {
    const f = await this.fila(papu, id, "baguettes");
    const n = BAGUETTES[f.nivel as NivelBaguettes];
    const total = n.filas * n.cols;
    if (!Number.isInteger(pos) || pos < 0 || pos >= total) throw new JuegoError("Esa casilla no existe.");
    const est = JSON.parse(f.estado) as { abiertas: number[] };
    const abiertas = new Set(est.abiertas);
    if (abiertas.has(pos)) return { abiertas: [] };
    let secreto = JSON.parse(f.secreto) as number[] | null;
    const nuevoSecreto = !secreto;
    secreto ??= ponerBaguettes(n.filas, n.cols, n.baguettes, pos, () => this.rnd());
    const bag = new Set(secreto);
    if (bag.has(pos)) {
      await this.guardar(f, { abiertas: [...abiertas], perdio: pos }, true, nuevoSecreto ? secreto : undefined);
      return { abiertas: [], fin: { gano: false, aciertos: 0, baguettes: secreto } };
    }
    const nuevas = abrirCasilla(bag, abiertas, pos, n.filas, n.cols);
    for (const x of nuevas) abiertas.add(x.pos);
    const gano = abiertas.size === total - n.baguettes;
    await this.guardar(f, { abiertas: [...abiertas] }, gano, nuevoSecreto ? secreto : undefined);
    if (!gano) return { abiertas: nuevas };
    await this.premio(papu, "baguettes", id, dia, abiertas.size, n.aciertos);
    return { abiertas: nuevas, fin: { gano: true, aciertos: n.aciertos, baguettes: secreto } };
  }

  // 🔤 Ahorcado

  async nuevoAhorcado(papu: string): Promise<{ id: string; patron: string; pista: string; fallos: number; max: number }> {
    if (!this.d.palabras.length) throw new JuegoError("El ahorcado todavía no tiene palabras.");
    const p = this.d.palabras[Math.floor(this.rnd() * this.d.palabras.length)]!;
    // Casado con Gumi (beneficio de boda, 1 dic. 2026): una vida más.
    const max = AHORCADO_FALLOS + (await beneficioCelular(this.d.sql, papu, "gumi", "vidas", this.d.now()));
    const id = await this.crear(papu, "ahorcado", "normal", p, { usadas: [], fallos: 0, max });
    return { id, patron: patron(p.palabra, new Set()), pista: p.pista, fallos: 0, max };
  }

  async letraAhorcado(papu: string, id: string, letra: string, dia: string): Promise<{ patron: string; fallos: number; usadas: string[]; acierto: boolean; fin?: { gano: boolean; palabra: string; aciertos: number } }> {
    const f = await this.fila(papu, id, "ahorcado");
    const l = letraBase(String(letra).slice(0, 1));
    if (!/^[A-ZÑ]$/.test(l)) throw new JuegoError("Elige una letra.");
    const p = JSON.parse(f.secreto) as Palabra;
    const est = JSON.parse(f.estado) as { usadas: string[]; fallos: number; max?: number };
    const max = est.max ?? AHORCADO_FALLOS;
    if (est.usadas.includes(l)) throw new JuegoError("Esa letra ya la usaste.");
    const usadas = [...est.usadas, l];
    const acierto = [...p.palabra].some((ch) => letraBase(ch) === l);
    const fallos = est.fallos + (acierto ? 0 : 1);
    const pat = patron(p.palabra, new Set(usadas));
    const gano = !pat.includes("_");
    const perdio = fallos >= max;
    await this.guardar(f, { usadas, fallos, max }, gano || perdio);
    if (!gano && !perdio) return { patron: pat, fallos, usadas, acierto };
    const aciertos = gano ? aciertosAhorcado(fallos) : 0;
    if (gano) await this.premio(papu, "ahorcado", id, dia, fallos, aciertos);
    return { patron: gano ? pat : p.palabra, fallos, usadas, acierto, fin: { gano, palabra: p.palabra, aciertos } };
  }

  // 🧱 Rompecabezas

  async nuevoRompecabezas(papu: string, lado: number): Promise<{ id: string; lado: number; tablero: number[]; imagen: string }> {
    if (!ROMPECABEZAS[lado]) throw new JuegoError("Ese tamaño no existe.");
    if (!this.d.imagenes.length) throw new JuegoError("El rompecabezas todavía no tiene imágenes.");
    const tablero = revolver(lado, () => this.rnd());
    const imagen = `m/${this.d.imagenes[Math.floor(this.rnd() * this.d.imagenes.length)]}`;
    const id = await this.crear(papu, "rompecabezas", String(lado), { tablero }, {});
    return { id, lado, tablero, imagen };
  }

  /** La página manda los movimientos (posición de la pieza que tocó, en orden); aquí se comprueba que lo resuelvan. */
  async resolverRompecabezas(papu: string, id: string, movimientos: unknown, dia: string): Promise<{ movimientos: number; aciertos: number }> {
    const f = await this.fila(papu, id, "rompecabezas");
    const lado = Number(f.nivel);
    if (!Array.isArray(movimientos) || movimientos.length > 5000 || !movimientos.every((m) => Number.isInteger(m))) throw new JuegoError("Movimientos inválidos.");
    let t = (JSON.parse(f.secreto) as { tablero: number[] }).tablero;
    for (const m of movimientos as number[]) {
      const n = moverPieza(t, lado, m);
      if (!n) throw new JuegoError("Hay un movimiento que no se puede hacer.");
      t = n;
    }
    if (!resuelto(t)) throw new JuegoError("Todavía no está armado.");
    const aciertos = aciertosRompecabezas(lado, movimientos.length);
    await this.guardar(f, { movimientos: movimientos.length }, true);
    await this.premio(papu, "rompecabezas", id, dia, movimientos.length, aciertos);
    return { movimientos: movimientos.length, aciertos };
  }

  // 🧩 Rompecabezas de arrastrar

  async nuevoArmar(papu: string, nivel: string): Promise<{ id: string; lado: number; imagen: string; semilla: number }> {
    const n = ARMAR[nivel as NivelArmar];
    if (!n) throw new JuegoError("Ese nivel no existe.");
    const grandes = this.d.imagenesGrandes?.length ? this.d.imagenesGrandes.map((f) => `rc/${f}`) : this.d.imagenes.map((f) => `m/${f}`);
    if (!grandes.length) throw new JuegoError("El rompecabezas todavía no tiene imágenes.");
    const imagen = grandes[Math.floor(this.rnd() * grandes.length)]!;
    // La semilla decide las pestañas y el orden de la bandeja (solo se ve; no cambia nada del premio).
    const semilla = Math.floor(this.rnd() * 2 ** 31);
    const id = await this.crear(papu, "armar", nivel, { creado: this.d.now() }, {});
    return { id, lado: n.lado, imagen, semilla };
  }

  async resolverArmar(papu: string, id: string, jugadas: unknown, dia: string): Promise<{ errores: number; aciertos: number }> {
    const f = await this.fila(papu, id, "armar");
    const nivel = f.nivel as NivelArmar;
    const piezas = ARMAR[nivel].lado ** 2;
    const r = revisarArmado(piezas, jugadas);
    if ("error" in r) throw new JuegoError(r.error);
    const { creado } = JSON.parse(f.secreto) as { creado: number };
    if (this.d.now() - creado < piezas * ARMAR_MS_POR_PIEZA) throw new JuegoError("Demasiado rápido. ¿Seguro que lo armaste tú?");
    const aciertos = aciertosArmar(nivel, r.errores);
    await this.guardar(f, { errores: r.errores }, true);
    await this.premio(papu, "armar", id, dia, r.errores, aciertos);
    return { errores: r.errores, aciertos };
  }

  // 🟡 Conecta 4

  async nuevoConecta4(papu: string, nivel: string): Promise<{ id: string; tablero: number[]; rival: string; empiezaRival: boolean; ia: number | null }> {
    const cfg = CONECTA4[nivel as NivelConecta4];
    if (!cfg) throw new JuegoError("Ese nivel no existe.");
    // Se turnan para empezar (al azar).
    const empiezaRival = this.rnd() < 0.5;
    const t = Array<number>(C4_FILAS * C4_COLS).fill(0);
    let ia: number | null = null;
    if (empiezaRival) {
      ia = jugadaIA(t, nivel as NivelConecta4, () => this.rnd());
      t[caeEn(t, ia)! * C4_COLS + ia] = 2;
    }
    const id = await this.crear(papu, "conecta4", nivel, null, { tablero: t });
    return { id, tablero: t, rival: cfg.rival, empiezaRival, ia };
  }

  async jugarConecta4(papu: string, id: string, col: number, dia: string): Promise<{ tablero: number[]; ia: number | null; fin?: { resultado: "gana" | "pierde" | "empate"; linea: number[] | null; aciertos: number } }> {
    const f = await this.fila(papu, id, "conecta4");
    const nivel = f.nivel as NivelConecta4;
    const t = (JSON.parse(f.estado) as { tablero: number[] }).tablero;
    if (!Number.isInteger(col) || col < 0 || col >= C4_COLS) throw new JuegoError("Esa columna no existe.");
    const fila = caeEn(t, col);
    if (fila === null) throw new JuegoError("Esa columna está llena.");
    t[fila * C4_COLS + col] = 1;
    const terminar = async (resultado: "gana" | "pierde" | "empate", linea: number[] | null, ia: number | null) => {
      const aciertos = resultado === "gana" ? CONECTA4[nivel].aciertos : resultado === "empate" ? 1 : 0;
      await this.guardar(f, { tablero: t, resultado }, true);
      await this.premio(papu, "conecta4", id, dia, t.filter((x) => x === 1).length, aciertos);
      return { tablero: t, ia, fin: { resultado, linea, aciertos } };
    };
    const mia = cuatro(t, 1);
    if (mia) return terminar("gana", mia, null);
    if (t.every((x) => x)) return terminar("empate", null, null);
    const ia = jugadaIA(t, nivel, () => this.rnd());
    t[caeEn(t, ia)! * C4_COLS + ia] = 2;
    const suya = cuatro(t, 2);
    if (suya) return terminar("pierde", suya, ia);
    if (t.every((x) => x)) return terminar("empate", null, ia);
    await this.guardar(f, { tablero: t }, false);
    return { tablero: t, ia };
  }
}
