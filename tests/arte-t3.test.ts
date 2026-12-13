import { createCanvas, type SKRSContext2D } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { ARTE_T2, FONDOS_T2, INSIGNIAS_DIBUJADAS_T2, TEXTOS_T2 } from "../scripts/temporada2-catalogo";
import { ARTE_T3, FONDO_INSIGNIAS_T3, FONDOS_T3, FONDOS_VERANO, INSIGNIAS_DIBUJADAS_T3, TITULOS_T3 } from "../scripts/temporada3-catalogo";
import { INSIGNIAS_T3 } from "../src/coins/arte-t3-insignias";
import { loadCatalog } from "../src/coins/rules";
import { AROS, BARRAS, BORDES, GEO, NOMBRES } from "../src/coins/arte";
import { CARD_H, CARD_W } from "../src/levels/card";

function pintado(draw: (ctx: SKRSContext2D, t: number) => void, t: number): Uint8ClampedArray {
  const c = createCanvas(CARD_W, CARD_H);
  const ctx = c.getContext("2d");
  draw(ctx, t);
  return ctx.getImageData(0, 0, CARD_W, CARD_H).data;
}
const distintos = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.some((v, i) => Math.abs(v - b[i]!) > 24);

describe("arte de la temporada 3 y del verano (propuesta)", () => {
  it("ids únicos (también contra la T2) y cada muestra va sobre una tarjeta de su temporada", () => {
    // Lo de la T3, sin repetir entre sí ni con lo que ya existe (la T2 y todo config/objetos.json).
    const ids = [...ARTE_T3, ...FONDOS_T3, ...FONDOS_VERANO, ...INSIGNIAS_DIBUJADAS_T3, ...TITULOS_T3].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    const ya = new Set([...ARTE_T2, ...FONDOS_T2, ...INSIGNIAS_DIBUJADAS_T2, ...TEXTOS_T2, ...loadCatalog()].map((x) => x.id));
    for (const id of ids) expect(ya.has(id), id).toBe(false);
    for (const a of ARTE_T3) {
      const fondos = a.temporada === "verano" ? FONDOS_VERANO : FONDOS_T3;
      expect(fondos.some((f) => f.id === a.fondo), a.id).toBe(true);
      expect(["borde", "barra", "aro", "nombre"]).toContain(a.tipo);
    }
  });

  it("cada insignia dibujada tiene su dibujo, llena el centro y no se sale del círculo de 128×128", () => {
    expect(Object.keys(INSIGNIAS_T3).sort()).toEqual(INSIGNIAS_DIBUJADAS_T3.map((x) => x.id).sort());
    for (const x of INSIGNIAS_DIBUJADAS_T3) {
      const c = createCanvas(128, 128);
      const ctx = c.getContext("2d");
      INSIGNIAS_T3[x.id]!(ctx);
      const d = ctx.getImageData(0, 0, 128, 128).data;
      expect(d[(64 * 128 + 64) * 4 + 3], x.id).toBeGreaterThan(200);
      // Las esquinas, fuera del disco de radio 58 (más 4 de margen para el aro), quedan transparentes.
      for (let y = 0; y < 128; y++) for (let px = 0; px < 128; px++)
        if (Math.hypot(px + 0.5 - 64, y + 0.5 - 64) > 62) expect(d[(y * 128 + px) * 4 + 3], `${x.id} (${px},${y})`).toBeLessThan(40);
    }
  });

  it("cada variante de insignia sale de otra de la misma rareza y temporada; los títulos de chiste son míticos o legendarios", () => {
    for (const x of INSIGNIAS_DIBUJADAS_T3.filter((y) => y.variante)) {
      const base = INSIGNIAS_DIBUJADAS_T3.find((y) => y.id === x.variante);
      expect(base, x.id).toBeDefined();
      expect([base!.rareza, base!.temporada], x.id).toEqual([x.rareza, x.temporada]);
      expect(base!.variante, x.id).toBeUndefined();
    }
    const chiste = TITULOS_T3.filter((x) => x.chiste);
    expect(chiste.length).toBeGreaterThan(30);
    for (const x of chiste) expect(["mitica", "legendaria"], x.id).toContain(x.rareza);
  });

  it("insignias y títulos: cada temporada tiene de todas las rarezas que le tocan, títulos de hasta 30 letras", () => {
    for (const tm of ["t3", "verano"] as const) {
      const ins = INSIGNIAS_DIBUJADAS_T3.filter((x) => x.temporada === tm), tit = TITULOS_T3.filter((x) => x.temporada === tm);
      for (const r of ["comun", "rara", "epica", "legendaria"] as const) expect(ins.some((x) => x.rareza === r), `${tm} ${r}`).toBe(true);
      for (const r of ["comun", "rara", "epica", "legendaria", "mitica"] as const) expect(tit.some((x) => x.rareza === r), `${tm} ${r}`).toBe(true);
      for (const f of FONDO_INSIGNIAS_T3[tm]) expect((tm === "verano" ? FONDOS_VERANO : FONDOS_T3).some((y) => y.id === f), f).toBe(true);
    }
    for (const x of TITULOS_T3) {
      expect(x.valor.length, x.id).toBeGreaterThan(0);
      expect(x.valor.length, x.id).toBeLessThanOrEqual(30);
      expect((x.temporada === "verano" ? FONDOS_VERANO : FONDOS_T3).some((f) => f.id === x.fondo), x.id).toBe(true);
    }
  });

  it("cada variante sale de un diseño original del mismo tipo, rareza y temporada", () => {
    for (const a of ARTE_T3.filter((x) => x.variante)) {
      const base = ARTE_T3.find((x) => x.id === a.variante);
      expect(base, a.id).toBeDefined();
      expect(base!.variante, a.id).toBeUndefined();
      expect([a.tipo, a.rareza, a.temporada, !!a.animado], a.id).toEqual([base!.tipo, base!.rareza, base!.temporada, !!base!.animado]);
    }
  });

  it("cada temporada tiene bordes, barras, aros y nombres de todas las rarezas", () => {
    for (const temporada of ["t3", "verano"] as const) {
      for (const tipo of ["borde", "barra", "aro", "nombre"] as const) {
        const rarezas = new Set(ARTE_T3.filter((a) => a.temporada === temporada && a.tipo === tipo).map((a) => a.rareza));
        expect([...rarezas].sort(), `${temporada} ${tipo}`).toEqual(["comun", "epica", "legendaria", "mitica", "rara"]);
      }
    }
  });

  for (const a of ARTE_T3) {
    it(`${a.id}: tiene dibujo, pinta algo y ${a.animado ? "se mueve y cierra el bucle" : "es fijo"}`, () => {
      const draw = (ctx: SKRSContext2D, t: number) => {
        if (a.tipo === "borde") BORDES[a.id]!(ctx, t);
        else if (a.tipo === "aro") AROS[a.id]!(ctx, t);
        else if (a.tipo === "nombre") {
          // Como la tarjeta: lo de atrás, el estilo y el nombre escrito encima.
          ctx.font = "bold 46px sans-serif";
          NOMBRES[a.id]!.back?.(ctx, "Papu de ejemplo", GEO.tx, 98, 46, t);
          NOMBRES[a.id]!.paint(ctx, t, GEO.tx, 340);
          ctx.fillText("Papu de ejemplo", GEO.tx, 98);
        } else {
          // La tarjeta recorta la parte llena de la barra (src/levels/card.ts): lo de afuera no se ve.
          ctx.beginPath();
          ctx.rect(GEO.tx, GEO.by, 400, GEO.bh);
          ctx.clip();
          BARRAS[a.id]!(ctx, t, GEO.tx, GEO.by, 400, GEO.bh);
        }
      };
      expect({ borde: BORDES, barra: BARRAS, aro: AROS, nombre: NOMBRES }[a.tipo][a.id]).toBeDefined();
      const a0 = pintado(draw, 0);
      expect(a0.some((v) => v > 0)).toBe(true);
      expect(distintos(a0, pintado(draw, 0.37))).toBe(!!a.animado);
      expect(distintos(a0, pintado(draw, 1))).toBe(false);
    });
  }
});
