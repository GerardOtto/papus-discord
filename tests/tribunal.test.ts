// Tribunal de Gallerian (23 nov. 2026): el soborno más alto es sospechoso y gana el segundo.
import { describe, expect, it } from "vitest";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { CoinService } from "../src/coins/service";
import { fallar, loadTribunalSettings, TribunalService } from "../src/tribunal/service";
import { memDb } from "./helpers";

const S = loadTribunalSettings();
const so = (...xs: [string, number][]) => xs.map(([userId, monto]) => ({ userId, monto }));

describe("fallo de Gallerian", () => {
  it("con menos de 2 Papus no hay juicio", () => {
    expect(fallar(S, so(["a", 50]))).toEqual({ tipo: "sin_juicio", devuelto: 50 });
  });
  it("el más alto pierde y gana el segundo (bote menos 20 %)", () => {
    expect(fallar(S, so(["a", 500], ["b", 300], ["c", 200]))).toEqual({ tipo: "fallo", bote: 1000, tajada: 200, sospechosos: ["a"], ganadores: ["b"], premioCada: 800 });
  });
  it("empate en el segundo puesto: se reparte; lo que sobra es del juez", () => {
    const v = fallar(S, so(["a", 100], ["b", 50], ["c", 50], ["d", 15]));
    expect(v).toMatchObject({ tipo: "fallo", ganadores: ["b", "c"], premioCada: 86, tajada: 43 });
  });
  it("empate en el más alto: todos esos son sospechosos", () => {
    expect(fallar(S, so(["a", 90], ["b", 90], ["c", 40]))).toMatchObject({ sospechosos: ["a", "b"], ganadores: ["c"] });
  });
  it("todos iguales: el juez se queda con todo", () => {
    expect(fallar(S, so(["a", 70], ["b", 70]))).toEqual({ tipo: "juez", bote: 140, sospechosos: ["a", "b"] });
  });
});

describe("servicio", () => {
  const setup = () => {
    const db = memDb();
    let now = Date.UTC(2026, 10, 23, 20, 0);
    const coins = new CoinService({ db, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: "America/Santiago", now: () => now });
    for (const p of ["a", "b", "c"]) coins.adjust(p, "monedas", 1000, "t");
    const svc = new TribunalService({ db, settings: S, coins, now: () => now });
    return { svc, coins, advance: (ms: number) => (now += ms) };
  };

  it("cobra al sobornar, uno por Papu, y paga al cerrar", () => {
    const { svc, coins, advance } = setup();
    const x = svc.abrir("canal");
    if (!x.ok) throw new Error(x.motivo);
    expect(svc.abrir("canal").ok).toBe(false);
    expect(svc.sobornar(x.juicio.id, "a", 5).ok).toBe(false);
    expect(svc.sobornar(x.juicio.id, "a", 500)).toMatchObject({ ok: true, total: 500, papus: 1 });
    expect(svc.sobornar(x.juicio.id, "a", 10).ok).toBe(false);
    svc.sobornar(x.juicio.id, "b", 300);
    svc.sobornar(x.juicio.id, "c", 200);
    expect(coins.wallet("a").monedas).toBe(500);
    expect(svc.cerrar()).toBeNull(); // todavía no vence
    advance(S.minutos * 60_000);
    expect(svc.sobornar(x.juicio.id, "a", 10).ok).toBe(false);
    expect(svc.cerrar()?.veredicto).toMatchObject({ tipo: "fallo", ganadores: ["b"], premioCada: 800 });
    expect([coins.wallet("a").monedas, coins.wallet("b").monedas, coins.wallet("c").monedas]).toEqual([500, 1500, 800]);
    expect(svc.activo()).toBeNull();
  });

  it("sin juicio devuelve; un reinicio también devuelve", () => {
    const { svc, coins, advance } = setup();
    const x = svc.abrir(null);
    if (!x.ok) throw new Error(x.motivo);
    svc.sobornar(x.juicio.id, "a", 100);
    advance(S.minutos * 60_000);
    expect(svc.cerrar()?.veredicto.tipo).toBe("sin_juicio");
    expect(coins.wallet("a").monedas).toBe(1000);
    const y = svc.abrir(null);
    if (!y.ok) throw new Error(y.motivo);
    svc.sobornar(y.juicio.id, "b", 250);
    expect(svc.recover()).toMatchObject([{ devuelto: 250 }]);
    expect(coins.wallet("b").monedas).toBe(1000);
  });
});
