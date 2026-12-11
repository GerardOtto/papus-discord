// Consumibles de la trivia en la Trivia del celular (23 nov. 2026): Celular de Neru, Guitarra de flower, Zanahoria de
// Gumi y Baguette de Teto, como en /trivia. Solo en la sala del celular (consumibles: true).
import { describe, expect, it } from "vitest";
import { Sala } from "../worker/src/actividad/juego";
import type { PreguntaPool } from "../worker/src/actividad/tipos";

const q = (id: string, categoria = "opciones-canciones"): PreguntaPool => ({ id, tipo: "opciones", dificultad: "facil", categoria, texto: `¿${id}?`, respuesta: "ok", otras: ["a", "b", "c"], aceptadas: [], segundos: 20 });
const USOS = { celular: 2, guitarra: 1, zanahoria: 1, baguette: 1 };

function setup(consumibles = true) {
  let now = 1_000_000;
  const pool = [q("p1"), q("p2"), q("p3"), q("e1", "opciones-evillious"), q("e2", "opciones-evillious")];
  const sala = new Sala({ pool, consumibles, now: () => now, rnd: () => 0.3, xp: () => 10 });
  sala.unir({ id: "ana", nombre: "Ana", avatar: "" });
  sala.setConsumibles("ana", { usos: { ...USOS }, vidas: 2, espera: 10 });
  sala.empezar("ana");
  const v = () => sala.vista("ana");
  const correcta = () => v().pregunta!.opciones.indexOf("ok");
  const mala = () => v().pregunta!.opciones.findIndex((o) => o !== "ok");
  return { sala, v, correcta, mala, avanzar: (ms: number) => ((now += ms), sala.tick()) };
}

describe("consumibles en la sala del celular", () => {
  it("Celular de Neru: borra dos incorrectas, una vez por pregunta", () => {
    const { sala, v } = setup();
    expect(sala.usar("ana", "celular")).toEqual({ ok: true, gasto: true });
    const c = v().consumibles!;
    expect(c.ocultas).toHaveLength(2);
    for (const k of c.ocultas) expect(v().pregunta!.opciones[k]).not.toBe("ok");
    expect(sala.usar("ana", "celular").ok).toBe(false);
    expect(c.usos.celular).toBe(1);
  });

  it("Guitarra de flower: XP doble en los aciertos que vienen", () => {
    const { sala, correcta } = setup();
    expect(sala.usar("ana", "guitarra").ok).toBe(true);
    expect(sala.usar("ana", "guitarra").ok).toBe(false);
    sala.responder("ana", sala.vista("ana").pregunta!.nonce, { opcion: correcta() });
    expect(sala.sacarAciertos()[0]!.xp).toBe(20);
  });

  it("Zanahoria de Gumi: la siguiente pregunta es del tema elegido", () => {
    const { sala, v, correcta, avanzar } = setup();
    expect(v().consumibles!.temas.map((t) => t.categoria)).toContain("opciones-evillious");
    expect(sala.usar("ana", "zanahoria", "opciones-evillious").ok).toBe(true);
    expect(sala.usar("ana", "zanahoria", "opciones-evillious").ok).toBe(false); // una vez por pregunta
    sala.responder("ana", v().pregunta!.nonce, { opcion: correcta() });
    avanzar(5000);
    expect(v().pregunta!.texto).toMatch(/^¿e[12]\?$/);
  });

  it("Baguette de Teto: al fallar puede seguir con su racha; gasta solo la primera vez", () => {
    const { sala, v, correcta, mala, avanzar } = setup();
    sala.responder("ana", v().pregunta!.nonce, { opcion: correcta() });
    avanzar(5000);
    sala.responder("ana", v().pregunta!.nonce, { opcion: mala() });
    expect(v().fase).toBe("revelar");
    expect(v().consumibles!.seguir).toMatchObject({ vidas: 2 });
    expect(sala.usar("ana", "baguette")).toEqual({ ok: true, gasto: true });
    sala.tick();
    expect(v().fase).toBe("pregunta");
    expect(v().jugadores[0]!.racha).toBe(1);
    sala.responder("ana", v().pregunta!.nonce, { opcion: mala() });
    expect(sala.usar("ana", "baguette")).toEqual({ ok: true, gasto: false }); // segunda vida, sin gastar otra
    expect(v().consumibles!.usos.baguette).toBe(0);
  });

  it("sin la Baguette, fallar termina la partida al acabarse el tiempo de mostrar", () => {
    const { sala, v, mala, avanzar } = setup();
    sala.setConsumibles("ana", { usos: { celular: 0, guitarra: 0, zanahoria: 0, baguette: 0 }, vidas: 2, espera: 10 });
    sala.responder("ana", v().pregunta!.nonce, { opcion: mala() });
    expect(v().consumibles!.seguir).toBeNull();
    avanzar(5000);
    expect(v().fase).toBe("fin");
  });

  it("en la trivia multijugador no hay consumibles", () => {
    const { sala, v } = setup(false);
    expect(v().consumibles).toBeUndefined();
    expect(sala.usar("ana", "celular").ok).toBe(false);
  });
});

// Beneficios de boda en la Trivia del celular (GyroP, 1 dic. 2026): los lee la sala de celular_bodas.
describe("beneficios de boda en la sala del celular", () => {
  function conBoda(boda: { luka?: number; flower?: number; kanon?: number }, pool = [q("p1"), q("p2"), q("p3")]) {
    let now = 1_000_000;
    const sala = new Sala({ pool, consumibles: true, now: () => now, rnd: () => 0.3, xp: () => 10 });
    sala.unir({ id: "ana", nombre: "Ana", avatar: "" });
    sala.setConsumibles("ana", { usos: { ...USOS }, vidas: 0, espera: 10, boda: { luka: 0, flower: 0, kanon: 0, ...boda } });
    sala.empezar("ana");
    const v = () => sala.vista("ana");
    return { sala, v, mala: () => v().pregunta!.opciones.findIndex((o, k) => o !== "ok" && !v().consumibles!.luka.includes(k)), avanzar: (ms: number) => ((now += ms), sala.tick()) };
  }

  it("Luka: una incorrecta borrada en cada pregunta; el Celular de Neru deja al menos una", () => {
    const { sala, v } = conBoda({ luka: 1 });
    const c = v().consumibles!;
    expect(c.luka).toHaveLength(1);
    expect(v().pregunta!.opciones[c.luka[0]!]).not.toBe("ok");
    sala.usar("ana", "celular");
    const ocultas = v().consumibles!.ocultas;
    expect(ocultas).toHaveLength(1);
    expect(ocultas).not.toContain(c.luka[0]);
  });

  it("flower: segundos de más solo en las de audio", () => {
    const audio: PreguntaPool = { ...q("a1"), media: { tipo: "audio", archivo: "x.mp3" } };
    expect(conBoda({ flower: 10 }, [audio]).v().pregunta!.segundos).toBe(30);
    expect(conBoda({ flower: 10 }).v().pregunta!.segundos).toBe(20);
  });

  it("Kanon: salva la racha una vez por partida y sigue en pie", () => {
    const { sala, v, mala, avanzar } = conBoda({ kanon: 1 });
    expect(v().consumibles!.kanon).toBe(true);
    sala.responder("ana", v().pregunta!.nonce, { opcion: mala() });
    expect(v().revelar!.resultados.ana).toMatchObject({ ok: false, kanon: true });
    expect(v().revelar!.caen).toEqual([]);
    expect(v().consumibles!.kanon).toBe(false);
    avanzar(60_000);
    expect(v().fase).toBe("pregunta");
    sala.responder("ana", v().pregunta!.nonce, { opcion: mala() });
    expect(v().revelar!.caen).toEqual(["ana"]);
  });
});
