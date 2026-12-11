// Ranking ancho (Shaulitas y colección) y ranking de la trivia (GyroP, 23 nov. 2026).
import { describe, expect, it } from "vitest";
import { esRegalo, loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { CoinService } from "../src/coins/service";
import { cambioDePuesto, conPuestos, EdicionesRanking } from "../src/levels/ediciones";
import { renderRankingTablero, renderTriviaRanking } from "../src/levels/ranking";
import { memDb } from "./helpers";

const png = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];

describe("datos de los rankings", () => {
  it("Shaulitas de más a menos y colección sin contar los regalos", () => {
    const db = memDb();
    const catalog = loadCatalog();
    const coins = new CoinService({ db, settings: loadCoinSettings(), catalog, timeZone: "America/Santiago" });
    coins.adjust("a", "monedas", 300, "t");
    coins.adjust("b", "monedas", 900, "t");
    expect(coins.topMonedas().map((r) => r.userId)).toEqual(["b", "a"]);
    const valen = catalog.filter((o) => !esRegalo(o));
    const regalo = catalog.find((o) => esRegalo(o))!;
    const ins = db.prepare("INSERT INTO inventario (user_id, objeto_id, origen, at) VALUES (?, ?, 't', 0)");
    ins.run("a", valen[0]!.id);
    ins.run("a", valen[1]!.id);
    ins.run("b", valen[0]!.id);
    ins.run("b", regalo.id);
    expect(coins.topColeccion()).toEqual([
      { userId: "a", n: 2, total: valen.length },
      { userId: "b", n: 1, total: valen.length },
    ]);
  });
});

describe("imágenes", () => {
  const rows = [{ position: 1, name: "Ana", avatar: null, value: "1.000", frac: 0.5 }];
  it("el tablero lleva una columna por ranking (tres de 540 con márgenes)", async () => {
    const col = (t: string) => ({ title: t, subtitle: "x", color: "#ffd86b", rows: [...rows, { ...rows[0]!, position: 2, cambio: -2 }, { ...rows[0]!, position: 3, cambio: "nuevo" as const }] });
    const b = await renderRankingTablero({ date: "28 nov. 2026", columns: [col("Nivel"), col("Shaulitas"), { ...col("Colección"), rows: [] }] });
    expect(png(b)[0]).toBe(60 * 2 + 3 * 540 + 2 * 30);
  });
  it("el de la trivia tiene una columna por dificultad", async () => {
    const b = await renderTriviaRanking([0, 1, 2].map((k) => ({ title: `D${k}`, subtitle: "", color: "#ffffff", rows })), "23 nov. 2026");
    expect(png(b)[0]).toBe(60 + 3 * 630 + 30);
  });
});

describe("cambios de puesto entre ediciones (28 nov. 2026)", () => {
  it("empates en el mismo puesto", () => {
    expect(conPuestos([{ userId: "a", n: 9 }, { userId: "b", n: 9 }, { userId: "c", n: 5 }]).map((e) => e.pos)).toEqual([1, 1, 3]);
  });
  it("sube, baja, igual, nuevo y sin edición anterior", () => {
    const prev = new Map([["a", 3], ["b", 1], ["c", 2], ["d", 15]]);
    expect(cambioDePuesto(prev, "a", 1, 10)).toBe(2);
    expect(cambioDePuesto(prev, "b", 2, 10)).toBe(-1);
    expect(cambioDePuesto(prev, "c", 2, 10)).toBe(0);
    expect(cambioDePuesto(prev, "d", 9, 10)).toBe("nuevo");
    expect(cambioDePuesto(prev, "d", 12, 10)).toBe(3);
    expect(cambioDePuesto(prev, "z", 4, 10)).toBe("nuevo");
    expect(cambioDePuesto(null, "a", 1, 10)).toBeNull();
  });
  it("compara con la última edición de un día anterior, no con la de hoy", () => {
    const ed = new EdicionesRanking(memDb());
    ed.guardar("2026-11-26", "nivel", [{ userId: "a", pos: 5 }]);
    ed.guardar("2026-11-27", "nivel", [{ userId: "a", pos: 2 }]);
    ed.guardar("2026-11-28", "nivel", [{ userId: "a", pos: 1 }]);
    expect(ed.anterior("nivel", "2026-11-28")?.get("a")).toBe(2);
    expect(ed.anterior("monedas", "2026-11-28")).toBeNull();
    ed.guardar("2026-11-28", "nivel", [{ userId: "b", pos: 1 }]);
    expect(ed.anterior("nivel", "2026-11-29")?.has("a")).toBe(false);
    ed.prune("2026-11-28");
    expect(ed.anterior("nivel", "2026-11-28")).toBeNull();
  });
});
