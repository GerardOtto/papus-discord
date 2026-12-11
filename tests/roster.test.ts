// Roster de /pelea (GyroP, 2 dic. 2026): cuadrícula de caras para elegir luchadores y jefes.
import { describe, expect, it } from "vitest";
import { aleatorio, deshacer, elegidos, lugarActivo, nuevoRoster, opciones, pagina, paginas, POR_PAGINA, rellenar, tocar } from "../src/peleas/roster";
import { rosterImage } from "../src/peleas/roster-image";
import { avatarFile } from "../src/peleas/images";

const luchadores = Array.from({ length: 29 }, (_, k) => `l${k}`);
const jefes = ["goku", "shrek", "l3"];

describe("roster de /pelea", () => {
  it("1vs1: llena P1 y P2 en orden; tocar a uno elegido lo saca", () => {
    const r = nuevoRoster("a", "u", "1vs1");
    expect(r.lugares.map((l) => l.etiqueta)).toEqual(["P1", "P2"]);
    expect(tocar(r, "l1", luchadores, jefes)).toBeNull();
    expect(tocar(r, "l5", luchadores, jefes)).toBeNull();
    expect(elegidos(r)).toEqual(["l1", "l5"]);
    expect(lugarActivo(r)).toBe(-1);
    expect(tocar(r, "l7", luchadores, jefes)).toMatch(/todos los lugares/);
    tocar(r, "l1", luchadores, jefes);
    expect(elegidos(r)).toEqual([null, "l5"]);
    tocar(r, "l9", luchadores, jefes);
    expect(elegidos(r)).toEqual(["l9", "l5"]);
  });

  it("deshacer saca al último elegido", () => {
    const r = nuevoRoster("a", "u", "2vs2");
    for (const x of ["l1", "l2", "l3"]) tocar(r, x, luchadores, jefes);
    deshacer(r);
    expect(elegidos(r)).toEqual(["l1", "l2", null, null]);
    deshacer(r);
    deshacer(r);
    deshacer(r);
    expect(elegidos(r)).toEqual([null, null, null, null]);
  });

  it("caben todos: 15 por página y la página se ajusta", () => {
    const r = nuevoRoster("a", "u", "1vs1");
    expect(POR_PAGINA).toBe(15);
    expect(paginas(luchadores.length)).toBe(2);
    expect(pagina(r, luchadores)).toHaveLength(POR_PAGINA);
    r.pagina = 5;
    expect(pagina(r, luchadores)).toEqual(luchadores.slice(15));
    expect(r.pagina).toBe(1);
    const todos = [0, 1].flatMap((p) => ((r.pagina = p), pagina(r, luchadores)));
    expect(todos).toEqual(luchadores);
  });

  it("raid: primero el jefe (solo jefes) y después el equipo, sin el jefe", () => {
    const r = nuevoRoster("a", "u", "jefe", 4);
    expect(r.lugares).toHaveLength(5);
    expect(opciones(r, luchadores, jefes)).toEqual(jefes);
    expect(tocar(r, "l0", luchadores, jefes)).toMatch(/jefe/);
    r.pagina = 1;
    tocar(r, "l3", luchadores, jefes);
    expect(r.pagina).toBe(0);
    expect(opciones(r, luchadores, jefes)).not.toContain("l3");
    expect(opciones(r, luchadores, jefes)).toHaveLength(28);
    tocar(r, "l1", luchadores, jefes);
    expect(elegidos(r)).toEqual(["l3", "l1", null, null, null]);
    // Sin jefe, se vuelve a elegir entre los jefes.
    tocar(r, "l3", luchadores, jefes);
    expect(opciones(r, luchadores, jefes)).toEqual(jefes);
  });

  it("🎲 Aleatorio llena el lugar que toca sin repetir y se puede deshacer", () => {
    const r = nuevoRoster("a", "u", "1vs1");
    tocar(r, "l0", luchadores, jefes);
    expect(aleatorio(r, luchadores, jefes, () => 0)).toBeNull();
    expect(elegidos(r)).toEqual(["l0", "l1"]);
    expect(aleatorio(r, luchadores, jefes)).toMatch(/todos los lugares/);
    deshacer(r);
    expect(elegidos(r)).toEqual(["l0", null]);
  });

  it("🎲 Rellenar con aleatorios llena todos los vacíos; en la raid, el jefe entre los jefes y el equipo sin él", () => {
    const r = nuevoRoster("a", "u", "jefe", 4);
    tocar(r, "l3", luchadores, jefes);
    tocar(r, "l9", luchadores, jefes);
    tocar(r, "l9", luchadores, jefes); // sacarlo deja un hueco en medio
    tocar(r, "l9", luchadores, jefes);
    expect(rellenar(r, luchadores, jefes)).toBeNull();
    const e = elegidos(r);
    expect(e[0]).toBe("l3");
    expect(e).not.toContain(null);
    expect(new Set(e).size).toBe(e.length);
    expect(e.slice(1)).not.toContain("l3");
    expect(rellenar(r, luchadores, jefes)).toMatch(/todos los lugares/);

    const sinJefe = nuevoRoster("b", "u", "jefe", 4);
    for (let k = 0; k < 20; k++) {
      sinJefe.lugares.forEach((l) => (l.elegido = null));
      rellenar(sinJefe, luchadores, jefes);
      expect(jefes).toContain(elegidos(sinJefe)[0]);
      expect(new Set(elegidos(sinJefe)).size).toBe(5);
    }
  });

  it("la imagen se dibuja con las caras de verdad y la marca del canal", async () => {
    const cara = (id: string) => ({ id, name: id, color: "#39c5bb", avatar: avatarFile(id) });
    const png = await rosterImage({
      modo: "jefe",
      lugares: [{ etiqueta: "Jefe", cara: cara("riliane") }, { etiqueta: "Equipo 1", cara: null }],
      activo: 1,
      caras: ["teto", "miku", "goku", "riliane", "nemesis", "kayo"].map(cara),
      marcas: { riliane: "Jefe" },
      pagina: 0,
      paginas: 1,
      titulo: "¡Arma la raid!",
      subtitulo: "Ahora, el equipo",
    });
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1000);
  });
});
