// Sueldo semanal de los Mods (8 dic. 2026): 300 Shaulitas cada lunes por la semana anterior, con al menos 5 mensajes
// en al menos 5 días distintos.
import { describe, expect, it } from "vitest";
import { loadPostulacionesSettings } from "../src/postulaciones/service";
import { lunesDe, sumarDias, SueldoMods } from "../src/postulaciones/sueldo";
import { memDb } from "./helpers";

const S = loadPostulacionesSettings().sueldo!;
const TZ = "America/Santiago";

function make(now: string) {
  const db = memDb();
  const s = new SueldoMods({ db, settings: S, timeZone: TZ, now: () => Date.parse(now) });
  const msgs = (userId: string, day: string, n: number) =>
    db.prepare("INSERT INTO mensajes_dia (user_id, day, n, bot) VALUES (?, ?, ?, 0)").run(userId, day, n);
  return { s, msgs };
}

describe("sueldo de los Mods", () => {
  it("config: 300 Shaulitas, 5 mensajes en 5 días", () => {
    expect(S).toMatchObject({ activo: true, monto: 300, mensajesPorDia: 5, dias: 5 });
  });

  it("semanas de lunes a domingo", () => {
    expect(lunesDe("2026-12-08")).toBe("2026-12-07"); // martes → lunes
    expect(lunesDe("2026-12-13")).toBe("2026-12-07"); // domingo → lunes anterior
    expect(lunesDe("2026-12-14")).toBe("2026-12-14");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("paga la semana anterior una sola vez, solo a quien cumplió", () => {
    // Lunes 14 dic., 09:00 de Chile: toca la semana del 7 al 13.
    const { s, msgs } = make("2026-12-14T09:00:00-03:00");
    expect(s.pendiente()).toBe("2026-12-07");
    for (const d of ["07", "08", "09", "10", "11"]) msgs("cumple", `2026-12-${d}`, 5);
    for (const d of ["07", "08", "09", "10"]) msgs("casi", `2026-12-${d}`, 30); // 4 días
    for (const d of ["07", "08", "09", "10", "11"]) msgs("poco", `2026-12-${d}`, 4); // menos de 5 al día
    msgs("casi", "2026-12-14", 50); // ya es la semana siguiente: no cuenta
    const pagos: [string, number][] = [];
    const r = s.liquidar("2026-12-07", ["cumple", "casi", "poco"], (u, n) => pagos.push([u, n]));
    expect(pagos).toEqual([["cumple", 300]]);
    expect(r?.sinSueldo).toEqual([
      { userId: "casi", dias: 4 },
      { userId: "poco", dias: 0 },
    ]);
    expect(s.pendiente()).toBeNull();
    expect(s.liquidar("2026-12-07", ["cumple"], () => pagos.push(["otra vez", 1]))).toBeNull();
    expect(pagos).toHaveLength(1);
  });
});
