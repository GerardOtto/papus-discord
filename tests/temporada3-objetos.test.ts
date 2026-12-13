import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AROS, BARRAS, BORDES, NOMBRES } from "../src/coins/arte";
import { loadCatalog, loadCoinSettings, temporadasActivas } from "../src/coins/rules";

const ROOT = path.resolve(import.meta.dirname, "..");
const PROXIMA = path.join(ROOT, "config/objetos-proxima.json");

// GyroP (11 dic. 2026): los objetos de la temporada 3 se suben al servidor, pero nadie los puede obtener ni ver hasta
// que empiece. Viven en config/objetos-proxima.json, que el bot no lee.
describe("objetos de la temporada 3 (escondidos)", () => {
  const proxima = loadCatalog(PROXIMA);
  const catalogo = loadCatalog();

  it("el catálogo que usa el bot no trae ninguno (ni tienda, ni sobres, ni fabricar, ni «No obtenidos»)", () => {
    const ids = new Set(catalogo.map((o) => o.id));
    for (const o of proxima) expect(ids.has(o.id), o.id).toBe(false);
    expect(catalogo.some((o) => o.temporada === "t3")).toBe(false);
  });

  it("la temporada 3 no está activa ni incluida en config/monedas.json", () => {
    expect(temporadasActivas(loadCoinSettings())).not.toContain("t3");
  });

  it("son de la temporada 3 (las «Fan supremo», especiales como las demás) y se pueden dibujar", () => {
    for (const o of proxima) {
      expect(o.temporada, o.id).toBe(o.rareza === "exclusivo" ? "especial" : "t3");
      if (o.imagen) expect(existsSync(path.join(ROOT, "assets/coleccion", o.imagen)), o.imagen).toBe(true);
      if (o.foto) expect(existsSync(path.join(ROOT, "assets/coleccion", o.foto)), o.foto).toBe(true);
      const reg = { borde: BORDES, barra: BARRAS, aro: AROS, nombre: NOMBRES }[o.tipo as "borde"];
      if (reg) expect(reg[o.id], o.id).toBeDefined();
      if (o.tipo === "titulo") expect(o.valor!.length, o.id).toBeLessThanOrEqual(30);
    }
  });

  it("nadie más lee el archivo (solo el script que lo arma y esta prueba)", () => {
    for (const f of ["src/coins/rules.ts", "src/main.ts", "scripts/tarjeta-editor.ts", "scripts/catalogo.ts", "src/coins/tarjeta-web.ts"])
      expect(readFileSync(path.join(ROOT, f), "utf8"), f).not.toContain("objetos-proxima");
  });
});
