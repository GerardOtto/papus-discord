// Rangos del equipo (8 dic. 2026): GyroP, admins (todo lo de GyroP) y Mods (solo moderación, con revisión).
import { describe, expect, it } from "vitest";
import { esAdmin, etiquetaDe, modera, puedeSancionar, vaARevision } from "../src/moderation/staff";

const papu = { id: "p", rango: null, bot: false } as const;

describe("rangos del equipo", () => {
  it("solo GyroP y los admins usan los comandos de GyroP; los Mods solo moderan", () => {
    expect(esAdmin("dueño")).toBe(true);
    expect(esAdmin("admin")).toBe(true);
    expect(esAdmin("mod")).toBe(false);
    expect(esAdmin(null)).toBe(false);
    expect(modera("mod")).toBe(true);
    expect(modera(null)).toBe(false);
  });

  it("solo lo de los Mods va a revisión", () => {
    expect(vaARevision("mod")).toBe(true);
    expect(vaARevision("admin")).toBe(false);
    expect(vaARevision("dueño")).toBe(false);
  });

  it("quién puede sancionar a quién", () => {
    expect(puedeSancionar({ id: "m", rango: "mod" }, papu)).toEqual({ ok: true, por: "Mod <@m>" });
    expect(puedeSancionar({ id: "a", rango: "admin" }, papu)).toEqual({ ok: true, por: "Admin <@a>" });
    expect(puedeSancionar({ id: "g", rango: "dueño" }, papu)).toEqual({ ok: true, por: "GyroP" });
    expect(puedeSancionar({ id: "x", rango: null }, papu)).toMatchObject({ ok: false, motivo: "sin_permiso" });
    // Mods: ni a otro Mod ni a un admin.
    expect(puedeSancionar({ id: "m", rango: "mod" }, { id: "m2", rango: "mod", bot: false })).toMatchObject({ ok: false, motivo: "entre_staff" });
    expect(puedeSancionar({ id: "m", rango: "mod" }, { id: "a", rango: "admin", bot: false })).toMatchObject({ ok: false, motivo: "entre_staff" });
    // Admins: a un Mod sí, a otro admin no.
    expect(puedeSancionar({ id: "a", rango: "admin" }, { id: "m", rango: "mod", bot: false })).toMatchObject({ ok: true });
    expect(puedeSancionar({ id: "a", rango: "admin" }, { id: "a2", rango: "admin", bot: false })).toMatchObject({ ok: false, motivo: "entre_staff" });
    // Nadie a GyroP, a un bot ni a sí mismo.
    expect(puedeSancionar({ id: "a", rango: "admin" }, { id: "g", rango: "dueño", bot: false })).toMatchObject({ ok: false, motivo: "intocable" });
    expect(puedeSancionar({ id: "g", rango: "dueño" }, { id: "b", rango: null, bot: true })).toMatchObject({ ok: false, motivo: "intocable" });
    expect(puedeSancionar({ id: "m", rango: "mod" }, { id: "m", rango: null, bot: false })).toMatchObject({ ok: false, motivo: "intocable" });
  });

  it("etiqueta en el registro", () => {
    expect(etiquetaDe("mod", "1")).toBe("Mod <@1>");
  });
});
