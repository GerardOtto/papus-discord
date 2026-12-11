// Juegos repetibles del celular (28 nov. 2026): la solución vive en D1 y el servidor decide (y comprueba) todo.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sqliteSql } from "../src/cloud/sql";
import { openDb } from "../src/db/database";
import {
  abrirCasilla,
  aciertosArmar,
  revisarArmado,
  aciertosAhorcado,
  BAGUETTES,
  C4_COLS,
  caeEn,
  cuatro,
  JuegoError,
  Juegos,
  jugadaIA,
  moverPieza,
  patron,
  ponerBaguettes,
  resuelto,
  revolver,
  vecinos,
} from "../worker/src/celular/juegos";
import { seededRng } from "./helpers";

const ROOT = path.resolve(import.meta.dirname, "..");

function setup() {
  const db = openDb(":memory:");
  db.exec(readFileSync(path.join(ROOT, "worker/schema.sql"), "utf8"));
  const j = new Juegos({ sql: sqliteSql(db), palabras: [{ palabra: "Kasane Teto", pista: "Personaje" }], imagenes: ["a.webp"], now: () => 5000, rnd: seededRng(11) });
  const premios = () => db.prepare("SELECT juego, aciertos FROM celular_premios").all() as { juego: string; aciertos: number }[];
  const secreto = (id: string) => JSON.parse((db.prepare("SELECT secreto FROM celular_juegos WHERE id = ?").get(id) as { secreto: string }).secreto);
  return { j, premios, secreto };
}

describe("🥖 Busca-baguettes", () => {
  it("el primer toque nunca tiene baguette ni baguettes alrededor", () => {
    for (let k = 0; k < 30; k++) {
      const b = ponerBaguettes(8, 8, 10, 27, seededRng(k));
      expect(b).toHaveLength(10);
      for (const x of [27, ...vecinos(27, 8, 8)]) expect(b).not.toContain(x);
    }
  });
  it("abrir una casilla sin vecinas abre las de alrededor", () => {
    const abiertas = abrirCasilla(new Set([63]), new Set(), 0, 8, 8);
    expect(abiertas.length).toBe(63);
    expect(abiertas.find((x) => x.pos === 62)?.n).toBe(1);
  });
  it("partida completa: ganar deja el premio; pisar una baguette no", async () => {
    const { j, premios, secreto } = setup();
    const p = await j.nuevaBaguettes("ana", "facil");
    const r = await j.abrirBaguettes("ana", p.id, 0, "d");
    expect(r.abiertas.length).toBeGreaterThan(0);
    const malas = new Set(secreto(p.id) as number[]);
    let fin;
    for (let k = 0; k < 64 && !fin; k++) if (!malas.has(k)) fin = (await j.abrirBaguettes("ana", p.id, k, "d")).fin;
    expect(fin).toMatchObject({ gano: true, aciertos: BAGUETTES.facil.aciertos });
    expect(premios()).toEqual([{ juego: "baguettes", aciertos: 2 }]);
    const q = await j.nuevaBaguettes("ana", "facil");
    await j.abrirBaguettes("ana", q.id, 0, "d");
    const una = (secreto(q.id) as number[])[0]!;
    expect((await j.abrirBaguettes("ana", q.id, una, "d")).fin).toMatchObject({ gano: false, aciertos: 0 });
    await expect(j.abrirBaguettes("ana", q.id, 1, "d")).rejects.toBeInstanceOf(JuegoError);
    expect(premios()).toHaveLength(1);
  });
});

describe("🔤 Ahorcado", () => {
  it("el patrón esconde letras y deja espacios; las tildes cuentan como la letra", () => {
    expect(patron("Kasane Teto", new Set())).toBe("______ ____");
    expect(patron("Kasane Teto", new Set(["T", "E"]))).toBe("_____e Tet_");
    expect(patron("Ruko Yokune", new Set(["O"]))).toBe("___o _o____");
    expect(patron("Megpoid Gumi", new Set())).not.toContain("G");
    expect(patron("ÁÉ", new Set(["A"]))).toBe("Á_");
    expect([0, 1, 2, 3, 4, 5].map(aciertosAhorcado)).toEqual([3, 3, 2, 2, 1, 1]);
  });
  it("adivinar la palabra deja el premio; la página nunca la ve antes", async () => {
    const { j, premios } = setup();
    const p = await j.nuevoAhorcado("ana");
    expect(p.patron).toBe("______ ____");
    expect(JSON.stringify(p)).not.toContain("Teto");
    let r;
    for (const l of ["K", "A", "S", "N", "E", "T", "O"]) r = await j.letraAhorcado("ana", p.id, l, "d");
    expect(r).toMatchObject({ fin: { gano: true, palabra: "Kasane Teto", aciertos: 3 } });
    expect(premios()).toEqual([{ juego: "ahorcado", aciertos: 3 }]);
  });
  it("seis fallos y pierde (sin premio)", async () => {
    const { j, premios } = setup();
    const p = await j.nuevoAhorcado("ana");
    let r;
    for (const l of ["B", "C", "D", "F", "G", "H"]) r = await j.letraAhorcado("ana", p.id, l, "d");
    expect(r).toMatchObject({ fin: { gano: false, aciertos: 0 } });
    expect(premios()).toEqual([]);
  });
});

describe("🧱 Rompecabezas", () => {
  it("revolver deja un tablero sin resolver que tiene solución", () => {
    const t = revolver(3, seededRng(3));
    expect(resuelto(t)).toBe(false);
    expect([...t].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(moverPieza([1, 2, 3, 4, 5, 6, 7, 0, 8], 3, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    expect(moverPieza([1, 2, 3, 4, 5, 6, 7, 0, 8], 3, 0)).toBeNull();
  });
  it("el servidor comprueba los movimientos", async () => {
    const { j, premios, secreto } = setup();
    const p = await j.nuevoRompecabezas("ana", 3);
    await expect(j.resolverRompecabezas("ana", p.id, [0, 0, 0], "d")).rejects.toBeInstanceOf(JuegoError);
    // Resolver deshaciendo: buscamos la solución con BFS (3×3 es chico).
    const inicio = (secreto(p.id) as { tablero: number[] }).tablero;
    const clave = (t: number[]) => t.join(",");
    const prev = new Map<string, { de: string; mov: number } | null>([[clave(inicio), null]]);
    const cola = [inicio];
    let final: number[] | null = null;
    for (let q = 0; q < cola.length && !final; q++) {
      const t = cola[q]!;
      if (resuelto(t)) final = t;
      for (let pos = 0; pos < 9 && !final; pos++) {
        const n = moverPieza(t, 3, pos);
        if (n && !prev.has(clave(n))) {
          prev.set(clave(n), { de: clave(t), mov: pos });
          cola.push(n);
        }
      }
    }
    const movs: number[] = [];
    for (let k = clave(final!); prev.get(k); k = prev.get(k)!.de) movs.unshift(prev.get(k)!.mov);
    const r = await j.resolverRompecabezas("ana", p.id, movs, "d");
    expect(r.movimientos).toBe(movs.length);
    expect(premios()[0]).toMatchObject({ juego: "rompecabezas", aciertos: 2 });
  });
});

describe("🟡 Conecta 4", () => {
  it("cuatro en línea en las cuatro direcciones", () => {
    const t = Array<number>(42).fill(0);
    for (const c of [0, 1, 2, 3]) t[5 * C4_COLS + c] = 1;
    expect(cuatro(t, 1)).toHaveLength(4);
    const d = Array<number>(42).fill(0);
    for (let k = 0; k < 4; k++) d[(5 - k) * C4_COLS + k] = 2;
    expect(cuatro(d, 2)).toHaveLength(4);
    expect(caeEn(d, 0)).toBe(4);
  });
  it("el Vocaloid gana si puede y tapa si el Papu va a ganar", () => {
    const t = Array<number>(42).fill(0);
    for (const c of [0, 1, 2]) t[5 * C4_COLS + c] = 1;
    expect(jugadaIA(t, "media", seededRng(1))).toBe(3); // tapa
    for (const c of [0, 1, 2]) t[4 * C4_COLS + c] = 2;
    expect(jugadaIA(t, "facil", seededRng(1))).toBe(3); // gana (en la fila de arriba)
  });
  it("partida contra el servidor: columnas llenas y premio al ganar", async () => {
    const { j, premios } = setup();
    // Juega siempre en la misma columna hasta que alguien gane o se llene: nunca dos premios ni jugadas tras el final.
    const p = await j.nuevoConecta4("ana", "facil");
    let fin;
    for (let k = 0; k < 30 && !fin; k++) {
      const libres = [0, 1, 2, 3, 4, 5, 6].filter((c) => caeEn(p.tablero, c) !== null);
      const r = await j.jugarConecta4("ana", p.id, libres[k % libres.length]!, "d").catch((e) => {
        if (e instanceof JuegoError) return null;
        throw e;
      });
      if (r) {
        p.tablero = r.tablero;
        fin = r.fin;
      }
    }
    expect(fin).toBeTruthy();
    expect(premios().length).toBe(fin!.aciertos > 0 ? 1 : 0);
    await expect(j.jugarConecta4("ana", p.id, 0, "d")).rejects.toBeInstanceOf(JuegoError);
  });
});

describe("🧩 Rompecabezas de arrastrar", () => {
  it("revisa las jugadas: errores, piezas repetidas y faltantes", () => {
    expect(revisarArmado(4, [{ p: 0, c: 1 }, { p: 0, c: 0 }, { p: 1, c: 1 }, { p: 2, c: 2 }, { p: 3, c: 3 }])).toEqual({ errores: 1 });
    expect(revisarArmado(4, [{ p: 0, c: 0 }, { p: 1, c: 1 }])).toHaveProperty("error");
    expect(revisarArmado(4, [{ p: 0, c: 0 }, { p: 0, c: 0 }, { p: 1, c: 1 }, { p: 2, c: 2 }, { p: 3, c: 3 }])).toHaveProperty("error");
    expect(revisarArmado(4, [{ p: 9, c: 9 }])).toHaveProperty("error");
    expect([0, 9, 16, 17, 32, 33].map((e) => aciertosArmar("experto", e))).toEqual([9, 9, 9, 8, 8, 6]);
  });
  it("partida contra el servidor: muy rápido no vale; bien armado deja el premio", async () => {
    const db = openDb(":memory:");
    db.exec(readFileSync(path.join(ROOT, "worker/schema.sql"), "utf8"));
    let t = 0;
    const j = new Juegos({ sql: sqliteSql(db), palabras: [], imagenes: ["a.webp"], imagenesGrandes: ["g.webp"], now: () => t, rnd: seededRng(2) });
    const p = await j.nuevoArmar("ana", "facil");
    expect(p).toMatchObject({ lado: 4, imagen: "rc/g.webp" });
    const jugadas = [{ p: 4, c: 0 }, ...Array.from({ length: 16 }, (_, k) => ({ p: k, c: k }))];
    t = 1000;
    await expect(j.resolverArmar("ana", p.id, jugadas, "d")).rejects.toBeInstanceOf(JuegoError);
    t = 60_000;
    expect(await j.resolverArmar("ana", p.id, jugadas, "d")).toEqual({ errores: 1, aciertos: 3 });
    expect(db.prepare("SELECT juego, aciertos FROM celular_premios").all()).toEqual([{ juego: "armar", aciertos: 3 }]);
    await expect(j.resolverArmar("ana", p.id, jugadas, "d")).rejects.toBeInstanceOf(JuegoError);
  });
});
