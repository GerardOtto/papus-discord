// Desafíos de /nemesis además de la ruleta (23 nov. 2026): cachipún, soborno a ciegas de Gallerian y duelo de trivia.
import { describe, expect, it } from "vitest";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { CoinService } from "../src/coins/service";
import { cachipun, ganadorTrivia, marcadorTrivia, preguntasDuelo, repartoSoborno, type PreguntaDuelo } from "../src/nemesis/juegos";
import { loadNemesisSettings } from "../src/nemesis/rules";
import { NemesisService } from "../src/nemesis/service";
import type { Question } from "../src/trivia/rules";
import { memDb, seededRng } from "./helpers";

const S = loadNemesisSettings();

function setup() {
  const db = memDb();
  let now = Date.UTC(2026, 10, 23, 20, 0);
  const coins = new CoinService({ db, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: "America/Santiago", now: () => now });
  const svc = new NemesisService({ db, settings: S, coins, now: () => now, rnd: seededRng(3) });
  coins.adjust("a", "monedas", 500, "test");
  coins.adjust("b", "monedas", 500, "test");
  const saldo = (p: string) => svc.coinsOf(p);
  return { svc, saldo, advance: (ms: number) => (now += ms) };
}

const P = (id: string, correcta = 0): PreguntaDuelo => ({ id, texto: `¿${id}?`, opciones: ["w", "x", "y", "z"], correcta });

describe("reglas de los juegos", () => {
  it("cachipún: piedra > tijera > papel > piedra", () => {
    expect(cachipun("piedra", "tijera")).toBe(1);
    expect(cachipun("tijera", "papel")).toBe(1);
    expect(cachipun("papel", "piedra")).toBe(1);
    expect(cachipun("piedra", "papel")).toBe(-1);
    expect(cachipun("papel", "papel")).toBe(0);
  });

  it("soborno: gana el más alto con el del otro menos la tajada; empate, Gallerian se queda todo", () => {
    expect(repartoSoborno(0.2, 70, 30)).toEqual({ ganador: 0, premio: 94, tajada: 6 });
    expect(repartoSoborno(0.2, 10, 100)).toEqual({ ganador: 1, premio: 108, tajada: 2 });
    expect(repartoSoborno(0.2, 50, 50)).toEqual({ ganador: null, premio: 0, tajada: 100 });
  });

  it("trivia: más aciertos; con los mismos, el más rápido en sus aciertos", () => {
    const ps = [P("1"), P("2")];
    const m = marcadorTrivia(ps, [
      [{ op: 0, ms: 3000 }, { op: 0, ms: 2000 }],
      [{ op: 1, ms: 1000 }, { op: -1, ms: 20000 }],
    ]);
    expect(m).toEqual([{ aciertos: 1, ms: 3000 }, { aciertos: 1, ms: 2000 }]);
    expect(ganadorTrivia(m)).toBe(1);
    expect(ganadorTrivia([{ aciertos: 0, ms: 0 }, { aciertos: 0, ms: 0 }])).toBeNull();
  });

  it("preguntas del duelo: de opciones (con imagen o audio, sin siluetas) y sin difíciles, con la correcta bien marcada", () => {
    const q = (id: string, extra: Partial<Question> = {}): Question => ({ id, kind: "opciones", topic: "t", level: "medio", text: id, answer: "ok", wrong: ["a", "b", "c"], accepted: [], ...extra });
    const banco = [q("si1"), q("si2", { level: "facil" }), q("si-audio", { audio: "x.mp3" }), q("no-silueta", { image: { bot: "teto", mode: "silueta" } as never }), q("no-dif", { level: "dificil" }), q("no-texto", { kind: "texto" })];
    const out = preguntasDuelo(banco, 5, seededRng(1));
    expect(out.map((p) => p.id).sort()).toEqual(["si-audio", "si1", "si2"]);
    expect(out.find((p) => p.id === "si-audio")?.audio).toBe("x.mp3");
    for (const p of out) expect(p.opciones[p.correcta]).toBe("ok");
  });

  it("el crédito de una pregunta propuesta por un Papu llega al duelo (Nyrex, 11 dic. 2026)", () => {
    const banco: Question[] = [{ id: "mango-x", kind: "opciones", topic: "t", level: "facil", text: "¿?", answer: "ok", wrong: ["a", "b", "c"], accepted: [], credit: "Nyrex" }];
    expect(preguntasDuelo(banco, 1, seededRng(1))[0]!.credito).toBe("Nyrex");
  });
});

describe("servicio", () => {
  it("cachipún: empate pasa de ronda y el que gana cobra (con la tajada)", () => {
    const { svc, saldo } = setup();
    const x = svc.challenge("a", "b", 100, null, "cachipun");
    expect(x.ok).toBe(true);
    if (!x.ok) return;
    expect(svc.challenge("a", "b", 200, null, "cachipun").ok).toBe(false); // ya hay uno en curso
    expect(svc.accept(x.duelo.id, "b").ok).toBe(true);
    expect(svc.elegir(x.duelo.id, 0, "a", "piedra")).toMatchObject({ ok: true, completa: false });
    expect(svc.elegir(x.duelo.id, 0, "a", "papel").ok).toBe(false); // ya eligió
    expect(svc.elegir(x.duelo.id, 0, "b", "piedra")).toMatchObject({ ok: true, completa: true, duelo: { estado: "jugando", turno: 1 } });
    svc.elegir(x.duelo.id, 1, "a", "tijera");
    const fin = svc.elegir(x.duelo.id, 1, "b", "papel");
    expect(fin).toMatchObject({ ok: true, duelo: { estado: "terminada", ganador: "a", premio: 180, tajada: 20 } });
    expect([saldo("a"), saldo("b")]).toEqual([580, 400]);
  });

  it("cachipún: la apuesta máxima es 100", () => {
    const { svc } = setup();
    expect(svc.challenge("a", "b", 150, null, "cachipun").ok).toBe(false);
  });

  it("soborno: se cobra al elegir; el más alto gana; el tiempo agotado anota el mínimo", () => {
    const { svc, saldo } = setup();
    const x = svc.challenge("a", "b", 999, null, "soborno");
    if (!x.ok) throw new Error(x.motivo);
    expect(x.duelo.apuesta).toBe(0);
    expect(saldo("a")).toBe(500);
    svc.accept(x.duelo.id, "b");
    expect(svc.elegir(x.duelo.id, 0, "a", 11).ok).toBe(false);
    svc.elegir(x.duelo.id, 0, "a", 7);
    expect(saldo("a")).toBe(430);
    const fin = svc.timeout(x.duelo.id, 0);
    expect(fin).toMatchObject({ ok: true, duelo: { estado: "terminada", ganador: "a", premio: 78, tajada: 2 } });
    expect([saldo("a"), saldo("b")]).toEqual([508, 490]);
  });

  it("soborno: empate, Gallerian se queda con los dos; reinicio devuelve lo cobrado", () => {
    const { svc, saldo } = setup();
    const x = svc.challenge("a", "b", 0, null, "soborno");
    if (!x.ok) throw new Error(x.motivo);
    svc.accept(x.duelo.id, "b");
    svc.elegir(x.duelo.id, 0, "a", 5);
    expect(svc.elegir(x.duelo.id, 0, "b", 5)).toMatchObject({ duelo: { estado: "terminada", ganador: null, tajada: 100 } });
    expect([saldo("a"), saldo("b")]).toEqual([450, 450]);
    const y = svc.challenge("a", "b", 0, null, "soborno");
    if (!y.ok) throw new Error(y.motivo);
    svc.accept(y.duelo.id, "b");
    svc.elegir(y.duelo.id, 0, "b", 3);
    expect(svc.recover()).toMatchObject([{ devuelto: 30 }]);
    expect(saldo("b")).toBe(450);
  });

  it("trivia: 2 preguntas, gana el que acierta más; sin respuesta cuenta como error", () => {
    const { svc, saldo, advance } = setup();
    const x = svc.challenge("a", "b", 50, null, "trivia");
    if (!x.ok) throw new Error(x.motivo);
    expect(svc.accept(x.duelo.id, "b", []).ok).toBe(false); // sin preguntas no empieza
    svc.accept(x.duelo.id, "b", [P("1", 2), P("2", 0)]);
    advance(1500);
    svc.elegir(x.duelo.id, 0, "a", 2);
    svc.elegir(x.duelo.id, 0, "b", 1);
    svc.elegir(x.duelo.id, 1, "a", 0);
    const fin = svc.timeout(x.duelo.id, 1);
    expect(fin).toMatchObject({ ok: true, duelo: { estado: "terminada", ganador: "a", premio: 90 } });
    expect([saldo("a"), saldo("b")]).toEqual([540, 450]);
  });

  it("trivia: empate exacto devuelve todo", () => {
    const { svc, saldo } = setup();
    const x = svc.challenge("a", "b", 50, null, "trivia");
    if (!x.ok) throw new Error(x.motivo);
    svc.accept(x.duelo.id, "b", [P("1")]);
    svc.elegir(x.duelo.id, 0, "a", 3);
    expect(svc.elegir(x.duelo.id, 0, "b", 3)).toMatchObject({ duelo: { estado: "devuelta" } });
    expect([saldo("a"), saldo("b")]).toEqual([500, 500]);
  });
});
