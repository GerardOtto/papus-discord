import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { BANNER_CUMPLE_H, BANNER_CUMPLE_W, elegirRenders, ESTILOS_CUMPLE, PERSONAJES_CUMPLE, PUESTOS_CUMPLE, renderBannerCumple, rendersCumple } from "../src/cumpleanos/banner";
import { CumpleService, loadCumpleSettings } from "../src/cumpleanos/service";
import { memDb } from "./helpers";

describe("banner de cumpleaños (7 dic. 2026)", () => {
  it("solo usa renders F2nd de personajes conocidos, sin Ruko", () => {
    const r = rendersCumple();
    expect(r.size).toBeGreaterThanOrEqual(Math.max(...PUESTOS_CUMPLE));
    expect(r.has("ruko")).toBe(false);
    for (const b of r.keys()) expect(PERSONAJES_CUMPLE[b]).toBeDefined();
  });

  it("elige Vocaloids distintos al azar, siempre igual con la misma semilla", () => {
    for (const n of PUESTOS_CUMPLE) {
      const a = elegirRenders(42, n);
      expect(a).toHaveLength(n);
      expect(new Set(a.map((x) => x.bot)).size).toBe(n);
      expect(elegirRenders(42, n)).toEqual(a);
    }
    const varios = new Set(Array.from({ length: 20 }, (_, i) => elegirRenders(i, 6).map((x) => `${x.bot}_${x.pose}`).join()));
    expect(varios.size).toBeGreaterThan(10);
  });

  it("dibuja los tres estilos (con y sin avatar) en 1600x800", async () => {
    for (let estilo = 0; estilo < ESTILOS_CUMPLE; estilo++) {
      const png = await renderBannerCumple({ estilo, nombre: "☆𝐌𝐚𝐧𝐠𝐨☆ con un nombre bastante largo", avatar: null, fecha: "7 de diciembre", multiplicador: 2, seed: estilo + 1 });
      const img = await loadImage(png);
      expect([img.width, img.height]).toEqual([BANNER_CUMPLE_W, BANNER_CUMPLE_H]);
    }
  }, 30_000);

  it("los estilos rotan y la rotación se guarda", () => {
    const db = memDb();
    const c = new CumpleService({ db, query: null, settings: loadCumpleSettings(), timeZone: "America/Santiago" });
    expect([0, 1, 2, 3, 4].map(() => c.siguienteEstilo(3))).toEqual([0, 1, 2, 0, 1]);
    const otra = new CumpleService({ db, query: null, settings: loadCumpleSettings(), timeZone: "America/Santiago" });
    expect(otra.siguienteEstilo(3)).toBe(2);
  });
});
