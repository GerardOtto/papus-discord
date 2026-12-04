// Insignia «Fan supremo» (23 nov. 2026): todos los objetos conseguibles de un Vocaloid.
import { describe, expect, it } from "vitest";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { CoinService } from "../src/coins/service";
import { objetosPorVocaloid, SUPREMO_MINIMO, supremoId, supremosPendientes } from "../src/coins/supremo";
import { memDb } from "./helpers";

const catalog = loadCatalog();

describe("Fan supremo", () => {
  it("cuenta solo Vocaloids con insignia y al menos el mínimo de objetos, sin regalos", () => {
    const m = objetosPorVocaloid(catalog);
    expect([...m.keys()]).toContain("miku");
    expect(m.has("defoko")).toBe(false); // solo tiene su «Fan de…»
    for (const [p, lista] of m) {
      expect(lista.length, p).toBeGreaterThanOrEqual(SUPREMO_MINIMO);
      expect(lista).not.toContain(supremoId(p));
      for (const id of lista) expect(["fundador", "membresia", "contrabando", "prestigio", "exclusivo"]).not.toContain(catalog.find((o) => o.id === id)!.rareza);
    }
    for (const p of m.keys()) expect(catalog.find((o) => o.id === supremoId(p))?.rareza).toBe("exclusivo");
  });

  it("llega al completar la colección, una sola vez", () => {
    const m = objetosPorVocaloid(catalog);
    const haku = m.get("haku")!;
    expect(supremosPendientes(m, new Set(haku.slice(1)))).toEqual([]);
    expect(supremosPendientes(m, new Set(haku))).toEqual(["haku"]);
    expect(supremosPendientes(m, new Set([...haku, supremoId("haku")]))).toEqual([]);
  });

  it("el servicio la entrega y no la repite", () => {
    const db = memDb();
    const coins = new CoinService({ db, settings: loadCoinSettings(), catalog, timeZone: "America/Santiago" });
    const ins = db.prepare("INSERT INTO inventario (user_id, objeto_id, origen, at) VALUES (?, ?, 't', 0)");
    for (const id of objetosPorVocaloid(catalog).get("haku")!) ins.run("ana", id);
    expect(coins.conInventario()).toEqual(["ana"]);
    expect(coins.revisarSupremos("ana")).toEqual(["haku"]);
    expect(coins.owned("ana").has(supremoId("haku"))).toBe(true);
    expect(coins.revisarSupremos("ana")).toEqual([]);
  });
});
