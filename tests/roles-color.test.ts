import { describe, expect, it } from "vitest";
import { coloresPropiosASubir, esColorPropio, posicionBajoPropios } from "../src/discord/roles-color";

const r = (id: string, position: number, name = id) => ({ id, name, position });

describe("colores propios de /color", () => {
  it("reconoce solo los roles de /color (con hex), no los de #tus-roles", () => {
    expect(esColorPropio("🎨 #FF5FA2 de Kathy")).toBe(true);
    expect(esColorPropio("🎨 Rosa Miku")).toBe(false);
    expect(esColorPropio("💖 Espos@ de Miku")).toBe(false);
  });

  it("los sube en bloque bajo el techo, conservando su orden, y no toca nada si ya están", () => {
    const ceiling = 10;
    const roles = [r("boda", 9), r("a", 8, "🎨 #111111 de A"), r("nivel", 7), r("b", 6, "🎨 #222222 de B")];
    expect(coloresPropiosASubir(roles, ceiling)).toEqual(["b", "a"]); // de abajo arriba: a queda encima
    const listos = [r("a", 9, "🎨 #111111 de A"), r("b", 8, "🎨 #222222 de B"), r("boda", 7)];
    expect(coloresPropiosASubir(listos, ceiling)).toEqual([]);
  });

  it("no mueve roles sobre el techo (Neru, Mod)", () => {
    expect(coloresPropiosASubir([r("x", 12, "🎨 #111111 de X"), r("y", 9, "🎨 #222222 de Y")], 10)).toEqual([]);
  });
});

describe("roles de juego (boda, mercado, trivia)", () => {
  it("sin colores propios: uno nuevo va bajo el techo; uno que ya está abajo no se mueve", () => {
    expect(posicionBajoPropios([r("boda", 1)], "boda", 10, true)).toBe(9);
    expect(posicionBajoPropios([r("boda", 5)], "boda", 10, false)).toBeNull();
    expect(posicionBajoPropios([r("boda", 12)], "boda", 10, false)).toBe(9); // sobre Mod/Neru: baja
  });

  it("con colores propios: uno nuevo sube justo bajo el bloque; uno encima baja justo bajo el bloque", () => {
    const roles = [r("a", 9, "🎨 #111111 de A"), r("b", 8, "🎨 #222222 de B"), r("nivel", 7), r("boda", 1)];
    expect(posicionBajoPropios(roles, "boda", 10, true)).toBe(7); // sube a 7: «nivel» baja a 6
    const encima = [r("boda", 9), r("a", 8, "🎨 #111111 de A"), r("b", 7, "🎨 #222222 de B")];
    expect(posicionBajoPropios(encima, "boda", 10, false)).toBe(7); // baja a 7: a y b suben a 9 y 8
    expect(posicionBajoPropios([r("a", 9, "🎨 #111111 de A"), r("boda", 5)], "boda", 10, false)).toBeNull();
  });
});
