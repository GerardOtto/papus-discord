// Logros de los Papus (GyroP, 28 nov. 2026): métricas de la base, premios una sola vez y contadores del celular.
import { describe, expect, it } from "vitest";
import { loadLogrosSettings, LogrosService, nuevosLogros, type Logro } from "../src/logros/service";
import { LogrosDiscord } from "../src/discord/logros";
import { memDb } from "./helpers";

describe("config", () => {
  it("la lista del repo es válida, con bronce, plata, oro y secretos", () => {
    const s = loadLogrosSettings();
    expect(s.logros.length).toBeGreaterThanOrEqual(40);
    expect(new Set(s.logros.map((l) => l.nivel))).toEqual(new Set(["bronce", "plata", "oro"]));
    expect(s.logros.some((l) => l.secreto)).toBe(true);
  });
});

describe("reglas", () => {
  it("solo los cumplidos que todavía no tiene", () => {
    const L = (id: string, meta: number): Logro => ({ id, categoria: "x", nivel: "bronce", emoji: "", nombre: id, descripcion: "", metrica: "mensajes", meta });
    const m = new Map([["mensajes", new Map([["ana", 150]])]]);
    expect(nuevosLogros([L("a", 100), L("b", 1000), L("c", 50)], m, "ana", new Set(["c"])).map((l) => l.id)).toEqual(["a"]);
  });
});

describe("servicio", () => {
  it("mide la base, paga una vez y cuenta las partidas del celular", () => {
    const db = memDb();
    db.prepare("INSERT INTO mensajes_dia (user_id, day, n, bot) VALUES ('ana', '2026-11-01', 80, 0), ('ana', '2026-11-02', 40, 0)").run();
    db.prepare("INSERT INTO bodas (bot, user_id, nombre, inicio, fin) VALUES ('teto', 'ana', 'x', 0, 1)").run();
    const pagos: [string, number][] = [];
    const s = new LogrosService({
      db,
      settings: loadLogrosSettings(),
      niveles: () => new Map([["ana", { nivel: 12, prestigio: 0 }]]),
      pagar: (u, n) => pagos.push([u, n]),
    });
    const primeros = s.revisar().map((x) => x.logro.id).sort();
    expect(primeros).toEqual(["boda-1", "charlatan-1", "nivel-1"]);
    expect(pagos).toEqual([["ana", 50], ["ana", 50], ["ana", 50]]);
    expect(s.revisar()).toEqual([]); // nunca dos veces
    for (let k = 0; k < 5; k++) s.contar("ana", "baguettes");
    expect(s.revisar().map((x) => x.logro.id)).toEqual(["baguettes-1"]);
    const av = s.avance("ana");
    expect(av.find((a) => a.logro.id === "baguettes-2")).toMatchObject({ valor: 5, at: null });
    expect(av.find((a) => a.logro.id === "baguettes-1")!.at).not.toBeNull();
    expect(s.conteo().get("baguettes-1")).toBe(1);
  });
  it("con prestigio cuenta como si tuviera todos los niveles", () => {
    const db = memDb();
    const s = new LogrosService({ db, settings: loadLogrosSettings(), niveles: () => new Map([["beto", { nivel: 3, prestigio: 1 }]]) });
    expect(s.revisar().map((x) => x.logro.id).sort()).toEqual(["nivel-1", "nivel-2", "nivel-3", "prestigio-1"]);
  });
  it("ajedrez y Némesis: contra un mismo rival cuentan como mucho 5 victorias (turnarse para perder no sirve)", () => {
    const db = memDb();
    const ins = db.prepare("INSERT INTO ajedrez_resultados (id, ganador, perdedor, jugadas, at) VALUES (?, ?, ?, 20, 0)");
    // Ana y Beto se turnan 30 veces cada uno; Ana además le gana 2 a Caro.
    for (let k = 0; k < 30; k++) {
      ins.run(`a${k}`, "ana", "beto");
      ins.run(`b${k}`, "beto", "ana");
    }
    ins.run("c1", "ana", "caro");
    ins.run("c2", "ana", "caro");
    const nem = db.prepare("INSERT INTO nemesis (id, retador, rival, apuesta, estado, ganador, creada_at, vence_at) VALUES (?, ?, ?, 10, 'terminada', ?, 0, 0)");
    for (let k = 0; k < 12; k++) nem.run(`n${k}`, k % 2 ? "ana" : "beto", k % 2 ? "beto" : "ana", "ana");
    const s = new LogrosService({ db, settings: loadLogrosSettings(), niveles: () => new Map() });
    const m = s.metricas();
    expect(m.get("ajedrez_ganados")?.get("ana")).toBe(7);
    expect(m.get("ajedrez_ganados")?.get("beto")).toBe(5);
    expect(m.get("nemesis_ganados")?.get("ana")).toBe(5);
    expect(s.revisar().filter((x) => x.logro.id.startsWith("ajedrez")).map((x) => x.logro.id).sort()).toEqual(["ajedrez-1", "ajedrez-1"]);
  });
  it("el celular recibe todos los logros, sin revelar los secretos que no tiene", () => {
    const db = memDb();
    const s = new LogrosService({ db, settings: loadLogrosSettings(), niveles: () => new Map([["ana", { nivel: 12, prestigio: 0 }]]) });
    s.revisar();
    const app = new LogrosDiscord({ logros: s, db, guild: () => null as never, sendable: async () => null as never, report: async () => {}, papus: () => 10, log: () => {} });
    const e = app.celularEstado("ana") as { logros: { id: string; nombre: string; meta: number; at: number | null; pct: number; secreto: boolean }[] };
    expect(e.logros).toHaveLength(loadLogrosSettings().logros.length);
    expect(e.logros.find((l) => l.id === "nivel-1")).toMatchObject({ pct: 10 });
    expect(e.logros.find((l) => l.id === "nivel-1")!.at).not.toBeNull();
    for (const l of e.logros.filter((x) => x.secreto)) expect(l).toMatchObject({ nombre: "Logro secreto", meta: 0 });
  });
  it("los que no cuentan (bots, GyroP, fuera del servidor) no reciben logros", () => {
    const db = memDb();
    const s = new LogrosService({ db, settings: loadLogrosSettings(), niveles: () => new Map([["bot", { nivel: 50, prestigio: 0 }]]), cuenta: () => false });
    expect(s.revisar()).toEqual([]);
  });
});
