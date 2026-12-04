// 🃏 Memorize del celular (23 nov. 2026; tamaños y retos desde el 28 nov.): el mazo vive en D1 y solo se ve la carta
// que se voltea; el reto contrarreloj usa el mismo tablero para los dos y Neru cobra y paga las apuestas.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sqliteSql } from "../src/cloud/sql";
import { CoinService } from "../src/coins/service";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { loadMemorizeSettings, MemorizePuente } from "../src/celular/memorize-puente";
import { openDb } from "../src/db/database";
import {
  aciertosMemorize,
  ganadorReto,
  Memorize,
  MEMORIZE_DEFAULT,
  MemorizeError,
  nuevoMazo,
  premioReto,
  tiempoMemorize,
  verTiempo,
  type EstadoMemorize,
} from "../worker/src/celular/memorize";
import { memDb, seededRng } from "./helpers";

const ROOT = path.resolve(import.meta.dirname, "..");
const IDS = Array.from({ length: 30 }, (_, k) => `c${k}`);
const f16 = MEMORIZE_DEFAULT.tamanos.find((t) => t.id === "f16")!;

function d1() {
  const db = openDb(":memory:");
  db.exec(readFileSync(path.join(ROOT, "worker/schema.sql"), "utf8"));
  return db;
}

/** Juega perfecto una partida (en la prueba sí leemos el mazo de D1; la página no puede). */
async function jugarPerfecto(db: ReturnType<typeof d1>, mem: Memorize, papu: string, id: string, reloj?: { t: number }) {
  const mazo = JSON.parse((db.prepare("SELECT cartas FROM celular_memo WHERE id = ?").get(id) as { cartas: string }).cartas) as string[];
  const hechas = new Set<number>();
  let ultimo: Awaited<ReturnType<Memorize["voltear"]>> | null = null;
  for (let a = 0; a < mazo.length; a++) {
    if (hechas.has(a)) continue;
    const b = mazo.findIndex((x, k) => k !== a && x === mazo[a]);
    await mem.voltear(papu, id, a, "2026-11-28");
    if (reloj) reloj.t += 1000;
    ultimo = await mem.voltear(papu, id, b, "2026-11-28");
    hechas.add(a).add(b);
  }
  return ultimo!;
}

describe("reglas", () => {
  it("el mazo trae cada cara dos veces", () => {
    const m = nuevoMazo(IDS, 8, seededRng(1));
    expect(m).toHaveLength(16);
    for (const id of new Set(m)) expect(m.filter((x) => x === id)).toHaveLength(2);
  });
  it("menos intentos, más XP (16 cartas)", () => {
    expect([8, 10, 11, 14, 15, 40].map((n) => aciertosMemorize(f16, n))).toEqual([3, 3, 2, 2, 1, 1]);
  });
  it("ocho tamaños en cuatro dificultades, más cartas dan más XP", () => {
    const t = MEMORIZE_DEFAULT.tamanos;
    expect(t.map((x) => x.cartas)).toEqual([12, 16, 20, 24, 30, 36, 42, 48]);
    expect(new Set(t.map((x) => x.dificultad))).toEqual(new Set(["facil", "media", "dificil", "experto"]));
    for (let k = 1; k < t.length; k++) expect(t[k]!.tramos[0]![1]).toBeGreaterThanOrEqual(t[k - 1]!.tramos[0]![1]);
  });
  it("la config del repo es válida y trae los mismos tamaños", () => {
    expect(loadMemorizeSettings().tamanos.map((x) => x.id)).toEqual(MEMORIZE_DEFAULT.tamanos.map((x) => x.id));
  });
  it("tiempo con penalización, ganador y premio", () => {
    expect(tiempoMemorize(1000, 61000, 12, 8, 1)).toBe(64000);
    expect(ganadorReto({ tiempo: 5, intentos: 9 }, { tiempo: 6, intentos: 8 })).toBe("retador");
    expect(ganadorReto({ tiempo: 6, intentos: 9 }, { tiempo: 6, intentos: 8 })).toBe("rival");
    expect(ganadorReto({ tiempo: 6, intentos: 8 }, { tiempo: 6, intentos: 8 })).toBe("empate");
    expect(premioReto(200, 0.1)).toBe(360);
    expect(verTiempo(58_100)).toBe("58,1 s");
    expect(verTiempo(68_300)).toBe("1:08,3");
  });
});

describe("partida", () => {
  it("se juega entera contra D1 y deja un solo premio", async () => {
    const db = d1();
    const cartas = IDS.map((id) => ({ id, nombre: id, archivo: `${id}.webp` }));
    const mem = new Memorize({ sql: sqliteSql(db), cartas, settings: MEMORIZE_DEFAULT, now: () => 1000, rnd: seededRng(4) });
    const p = (await mem.nueva("ana", "f16")) as EstadoMemorize;
    expect(p).toMatchObject({ total: 16, columnas: 4 });
    expect(await mem.voltear("otro", p.id, 0, "2026-11-23")).toHaveProperty("error");
    const primera = await mem.voltear("ana", p.id, 0, "2026-11-23");
    expect(primera).toHaveProperty("carta.pos", 0);
    expect(await mem.voltear("ana", p.id, 0, "2026-11-23")).toHaveProperty("error"); // la misma otra vez
    // Partida limpia: la primera ya está volteada; se juega el resto.
    const mazo = JSON.parse((db.prepare("SELECT cartas FROM celular_memo WHERE id = ?").get(p.id) as { cartas: string }).cartas) as string[];
    let ultimo = await mem.voltear("ana", p.id, mazo.findIndex((x, k) => k !== 0 && x === mazo[0]), "2026-11-23");
    const hechas = new Set([0, mazo.findIndex((x, k) => k !== 0 && x === mazo[0])]);
    for (let a = 0; a < mazo.length; a++) {
      if (hechas.has(a)) continue;
      const b = mazo.findIndex((x, k) => k !== a && x === mazo[a]);
      await mem.voltear("ana", p.id, a, "2026-11-23");
      ultimo = await mem.voltear("ana", p.id, b, "2026-11-23");
      hechas.add(a).add(b);
    }
    expect(ultimo).toMatchObject({ intentos: 8, fin: { intentos: 8, aciertos: 3, tiempo: 0 } });
    expect(db.prepare("SELECT papu_id, juego, aciertos FROM celular_premios").all()).toEqual([{ papu_id: "ana", juego: "memorize", aciertos: 3 }]);
    const q = await mem.nueva("ana", "f16");
    expect("id" in q && q.id).not.toBe(p.id);
  });

  it("si no hacen pareja, cuenta el intento y siguen tapadas", async () => {
    const db = d1();
    const mem = new Memorize({ sql: sqliteSql(db), cartas: IDS.map((id) => ({ id, nombre: id, archivo: `${id}.webp` })), settings: MEMORIZE_DEFAULT, now: () => 1, rnd: seededRng(9) });
    const p = (await mem.nueva("ana", "f12")) as EstadoMemorize;
    const mazo = JSON.parse((db.prepare("SELECT cartas FROM celular_memo").get() as { cartas: string }).cartas) as string[];
    expect(mazo).toHaveLength(12);
    const otra = mazo.findIndex((x) => x !== mazo[0]);
    await mem.voltear("ana", p.id, 0, "d");
    expect(await mem.voltear("ana", p.id, otra, "d")).toMatchObject({ par: false, intentos: 1 });
    expect(await mem.voltear("ana", p.id, 0, "d")).toMatchObject({ carta: { pos: 0 } });
  });

  it("el tablero de 48 necesita 24 caras", async () => {
    const pocas = new Memorize({ sql: sqliteSql(d1()), cartas: IDS.slice(0, 19).map((id) => ({ id, nombre: id, archivo: "x" })), settings: MEMORIZE_DEFAULT, now: () => 1 });
    expect(pocas.tamanosDisponibles().filter((t) => !t.disponible).map((t) => t.id)).toEqual(["e42", "e48"]);
    expect(await pocas.nueva("ana", "e48")).toHaveProperty("error");
  });
});

describe("retos contrarreloj", () => {
  async function setup() {
    const db = d1();
    const reloj = { t: 1_000_000 };
    const mem = new Memorize({ sql: sqliteSql(db), cartas: IDS.map((id) => ({ id, nombre: id, archivo: `${id}.webp` })), settings: MEMORIZE_DEFAULT, now: () => reloj.t, rnd: seededRng(3) });
    const local = memDb();
    const coins = new CoinService({ db: local, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: "America/Santiago" });
    const query = async <T>(sql: string, ...p: unknown[]) => (db as unknown as DatabaseSync).prepare(sql).all(...(p as (string | number | null)[])) as unknown as T[];
    const neru = new MemorizePuente({ db: local, query, coins, comision: 0.1, tamano: (id) => id, now: () => reloj.t });
    return { db, mem, coins, neru, reloj };
  }
  const ana = { id: "ana", nombre: "Ana" }, beto = { id: "beto", nombre: "Beto" };

  it("los dos juegan el mismo tablero, el rival no ve el tiempo y gana el más rápido con su premio", async () => {
    const { db, mem, coins, neru, reloj } = await setup();
    coins.adjust("ana", "monedas", 500, "t");
    coins.adjust("beto", "monedas", 500, "t");
    const pa = await mem.retar(ana, beto, "f16", 200);
    expect(pa.reto).toBeTruthy();
    expect(await neru.tick()).toEqual([]); // cobra a Ana (aún no terminó: no se avisa)
    expect(coins.wallet("ana").monedas).toBe(300);
    await jugarPerfecto(db, mem, "ana", pa.id, reloj); // 8 intentos, 8 s
    const a1 = await neru.tick();
    expect(a1).toHaveLength(1);
    expect(a1[0]).toMatchObject({ tipo: "reto", menciones: ["beto"] });
    const vista = (await mem.mios("beto"))[0]!;
    expect(vista).toMatchObject({ estado: "esperando", retadorTiempo: null });
    expect((await mem.responder("beto", pa.reto!, "aceptar")).estado).toBe("aceptado");
    await expect(mem.jugarReto("beto", pa.reto!)).rejects.toBeInstanceOf(MemorizeError); // falta cobrarle
    await neru.tick();
    expect(coins.wallet("beto").monedas).toBe(300);
    const pb = await mem.jugarReto("beto", pa.reto!);
    expect(JSON.parse((db.prepare("SELECT cartas FROM celular_memo WHERE id = ?").get(pb.id) as { cartas: string }).cartas)).toEqual(
      JSON.parse((db.prepare("SELECT cartas FROM celular_memo WHERE id = ?").get(pa.id) as { cartas: string }).cartas),
    );
    // Beto falla una vez (+1 s) y tarda lo mismo: pierde.
    const mazo = JSON.parse((db.prepare("SELECT cartas FROM celular_memo WHERE id = ?").get(pb.id) as { cartas: string }).cartas) as string[];
    await mem.voltear("beto", pb.id, 0, "d");
    await mem.voltear("beto", pb.id, mazo.findIndex((x) => x !== mazo[0]), "d");
    await jugarPerfecto(db, mem, "beto", pb.id, reloj);
    const a2 = await neru.tick();
    expect(a2).toHaveLength(1);
    expect(a2[0]!.texto).toContain("**Ana** le ganó a **Beto**");
    expect(coins.wallet("ana").monedas).toBe(300 + premioReto(200, 0.1));
    expect(coins.wallet("beto").monedas).toBe(300);
    expect((await mem.mios("beto"))[0]).toMatchObject({ estado: "terminado", ganador: "ana", retadorTiempo: 8000 });
    expect(await neru.tick()).toEqual([]); // nunca dos veces
    expect(coins.wallet("ana").monedas).toBe(300 + premioReto(200, 0.1));
  });

  it("sin Shaulitas se cancela y nadie pierde; rechazado y vencido devuelven", async () => {
    const { db, mem, coins, neru, reloj } = await setup();
    coins.adjust("ana", "monedas", 300, "t");
    const p1 = await mem.retar(ana, beto, "f12", 100);
    await jugarPerfecto(db, mem, "ana", p1.id, reloj);
    await neru.tick(); // cobra a Ana y avisa
    await mem.responder("beto", p1.reto!, "aceptar");
    const a = await neru.tick(); // a Beto no le alcanza
    expect(a[0]).toMatchObject({ tipo: "cancelada" });
    await neru.tick(); // devuelve a Ana
    expect(coins.wallet("ana").monedas).toBe(300);
    const p2 = await mem.retar(ana, beto, "f12", 100);
    await jugarPerfecto(db, mem, "ana", p2.id, reloj);
    await neru.tick();
    await mem.responder("beto", p2.reto!, "rechazar");
    await neru.tick();
    expect(coins.wallet("ana").monedas).toBe(300);
    await mem.retar(ana, beto, "f12", 100);
    await neru.tick();
    expect(coins.wallet("ana").monedas).toBe(200);
    reloj.t += 25 * 3_600_000; // nadie lo jugó
    await neru.tick();
    expect(coins.wallet("ana").monedas).toBe(300);
  });

  it("si el rival acepta y no termina a tiempo, pierde", async () => {
    const { db, mem, neru, reloj } = await setup();
    const p = await mem.retar(ana, beto, "f12", 0);
    await jugarPerfecto(db, mem, "ana", p.id, reloj);
    await neru.tick();
    expect((await mem.responder("beto", p.reto!, "aceptar")).estado).toBe("rival");
    await mem.jugarReto("beto", p.reto!);
    reloj.t += 25 * 3_600_000;
    const a = await neru.tick();
    expect(a[0]!.texto).toContain("no terminó a tiempo");
  });

  it("no se puede retar a uno mismo ni con apuestas fuera de rango", async () => {
    const { mem } = await setup();
    await expect(mem.retar(ana, ana, "f12", 0)).rejects.toBeInstanceOf(MemorizeError);
    await expect(mem.retar(ana, beto, "f12", 5)).rejects.toBeInstanceOf(MemorizeError);
    await expect(mem.retar(ana, beto, "f12", 5000)).rejects.toBeInstanceOf(MemorizeError);
  });
});
