// Postulaciones a Mod (8 dic. 2026): requisitos, una pendiente por Papu, espera tras un rechazo y solo una decisión.
import { describe, expect, it } from "vitest";
import { loadPostulacionesSettings, PostulacionService, type Postulante } from "../src/postulaciones/service";
import { memDb } from "./helpers";

const S = loadPostulacionesSettings();
const DIA = 86_400_000;
const T0 = Date.parse("2026-12-08T15:00:00-03:00");

function make() {
  let t = T0;
  const svc = new PostulacionService({ db: memDb(), settings: { ...S, abiertas: true }, now: () => t });
  return { svc, advance: (ms: number) => (t += ms) };
}

const papu = (o: Partial<Postulante> = {}): Postulante => ({ userId: "u1", nivel: S.nivelMinimo, prestigio: 0, entro: T0 - 60 * DIA, machetazos: 0, staff: false, ...o });
const respuestas = Object.fromEntries(S.preguntas.map((q) => [q.id, "  algo  "]));

describe("postulaciones a Mod", () => {
  it("config válida: preguntas que caben en un formulario de Discord", () => {
    expect(S.preguntas.length).toBeGreaterThan(0);
    expect(S.preguntas.length).toBeLessThanOrEqual(5);
  });

  it("pide nivel (o prestigio), antigüedad, sin machetazos y no ser staff", () => {
    const { svc } = make();
    expect(svc.puede(papu())).toEqual({ ok: true });
    expect(svc.puede(papu({ nivel: S.nivelMinimo - 1 }))).toMatchObject({ ok: false, motivo: "nivel" });
    expect(svc.puede(papu({ nivel: 1, prestigio: 1 }))).toEqual({ ok: true });
    expect(svc.puede(papu({ entro: T0 - DIA }))).toMatchObject({ ok: false, motivo: "antiguedad" });
    expect(svc.puede(papu({ machetazos: 1 }))).toMatchObject({ ok: false, motivo: "machetazos" });
    expect(svc.puede(papu({ staff: true }))).toMatchObject({ ok: false, motivo: "staff" });
  });

  it("cerradas: nadie postula; GyroP las abre y cierra", () => {
    const { svc } = make();
    svc.setAbiertas(false);
    expect(svc.puede(papu())).toMatchObject({ ok: false, motivo: "cerradas" });
    svc.setAbiertas(true);
    expect(svc.abiertas()).toBe(true);
  });

  it("guarda las respuestas recortadas y no deja una segunda pendiente", () => {
    const { svc } = make();
    const r = svc.crear(papu(), "Papu", respuestas);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const larga = S.preguntas.find((q) => q.max >= 4)!;
    expect(r.postulacion.respuestas[larga.id]).toBe("algo");
    expect(svc.crear(papu(), "Papu", respuestas)).toMatchObject({ ok: false, motivo: "pendiente" });
  });

  it("se decide una sola vez; tras rechazo espera los días configurados", () => {
    const { svc, advance } = make();
    const r = svc.crear(papu(), "Papu", respuestas);
    if (!r.ok) throw new Error("no se creó");
    expect(svc.decidir(r.postulacion.id, "rechazada", "gyrop")?.estado).toBe("rechazada");
    expect(svc.decidir(r.postulacion.id, "aceptada", "gyrop")).toBeNull();
    expect(svc.puede(papu())).toMatchObject({ ok: false, motivo: "espera" });
    advance(S.diasEntrePostulaciones * DIA);
    expect(svc.puede(papu())).toEqual({ ok: true });
  });
});
