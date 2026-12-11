// Diálogos de las peleas (GyroP, 30 nov. 2026): aparte, debajo del turno, en negrita y entre «».
import { describe, expect, it } from "vitest";
import { Dialogo, loadDialogos, MOMENTOS, lineaDialogo } from "../src/peleas/dialogos";
import { loadPeleaSettings } from "../src/peleas/rules";
import { seededRng } from "./helpers";

const d = loadDialogos();
const s = loadPeleaSettings();
const ids = Object.keys(s.luchadores);

describe("diálogos de las peleas", () => {
  it("todos los luchadores tienen frases para cada momento y los cruces son entre luchadores reales", () => {
    for (const id of ids) for (const m of MOMENTOS) expect(d.personajes[id]?.[m]?.length, `${id} · ${m}`).toBeGreaterThan(0);
    for (const id of Object.keys(d.personajes)) expect(ids, id).toContain(id);
    for (const c of d.cruces) {
      expect(ids).toContain(c.a);
      expect(ids).toContain(c.b);
      expect((c.contra?.length ?? 0) + (c.con?.length ?? 0), `${c.a}-${c.b}`).toBeGreaterThan(0);
    }
  });

  it("formato: en negrita, con el nombre y entre «»", () => {
    expect(lineaDialogo("Teto", "¡Yo no soy una pera!")).toBe("💬 **Teto: «¡Yo no soy una pera!»**");
  });

  it("una pelea no repite frases ni cruces", () => {
    const dlg = new Dialogo(d, (id) => id, seededRng(3));
    const vistas = new Set<string>();
    for (let k = 0; k < 10; k++) {
      const x = dlg.momento("teto", "cae", true);
      if (!x) break;
      expect(vistas.has(x)).toBe(false);
      vistas.add(x);
    }
    expect(vistas.size).toBe(d.personajes.teto!.cae!.length);
    expect(dlg.cruce("rin", "len", "contra")).toHaveLength(2);
    expect(dlg.cruce("len", "rin", "contra")).toEqual([]); // ya se cruzaron
    expect(dlg.cruce("teto", "goku", "con")).toEqual([]); // no hay cruce «con» entre ellos
  });

  it("el primer cruce dentro de un equipo (inicio de un 2vs2 o de una raid)", () => {
    const dlg = new Dialogo(d, (id) => id.toUpperCase(), seededRng(1));
    const lineas = dlg.cruceEquipo(["flower", "kanon", "anon"]);
    expect(lineas).toHaveLength(2);
    expect(lineas[0]).toMatch(/^💬 \*\*(ANON|KANON): «/);
  });
});
