// Renovación de votos (GyroP, 3 dic. 2026; PLAN §3.2): 2 h para tocar «Renovar», una pregunta sobre el candidato en
// 15 s, la boda sigue 24 h más; premios a los 5 y 7 días; a los 7, luna de miel cumplida.
import { describe, expect, it } from "vitest";
import { bancoVotos, loadPreguntasExtra, type PreguntaVotos } from "../src/bodas/preguntas";
import { RenovacionService } from "../src/bodas/renovacion";
import { anilloFiel, fondoNovios, loadRiddles, loadWeddingSettings, tituloFiel, type BrideId } from "../src/bodas/rules";
import { WeddingService } from "../src/bodas/service";
import { DeckStore } from "../src/phrases/deck";
import { loadQuestions, loadTriviaSettings } from "../src/trivia/rules";
import { memDb, seededRng } from "./helpers";

const S = loadWeddingSettings();
const R = S.renovacion!;
const H = 3_600_000;
const T0 = Date.parse("2026-12-03T15:00:00-03:00");
const P: PreguntaVotos = { texto: "¿Color de Teto?", correcta: "Rojo", otras: ["Azul", "Verde", "Negro"] };

const POSES_TETO = ["saludando", "corazon", "emocionada", "timida"].map((p) => `${fondoNovios("teto")}${p}`);

function make(o: { existe?: (id: string) => boolean; conPrefijo?: (p: string) => string[]; tiene?: Set<string> } = {}) {
  const db = memDb();
  let t = T0;
  const now = () => t;
  const w = new WeddingService({ db, settings: S, riddles: loadRiddles(), decks: new DeckStore(db, seededRng(2)), now });
  const dados: [string, string][] = [];
  const banco = new Map<BrideId, PreguntaVotos[]>(Object.keys(S.chicas).map((b) => [b as BrideId, [P]]));
  const rv = new RenovacionService({ db, weddings: w, settings: R, banco, dar: (u, id) => (dados.push([u, id]), true), existe: o.existe ?? (() => true), conPrefijo: o.conPrefijo ?? ((p) => POSES_TETO.filter((id) => id.startsWith(p))), tiene: () => o.tiene ?? new Set(), now, rnd: seededRng(5) });
  w.reservadas = () => rv.reservadas();
  return { db, w, rv, dados, at: (x: number) => (t = x), advance: (ms: number) => (t += ms), now };
}

/** Se casa, pasan las 24 h y la boda termina sola: la propuesta. */
function termina(x: ReturnType<typeof make>, racha = 1, user = "a", bot: BrideId = "teto") {
  const wed = x.w.marry(bot, user, "Karin", 0, x.now(), racha);
  x.advance(S.horas * H + 60_000);
  const [w] = x.rv.porOfrecer();
  expect(w?.id).toBe(wed.id);
  return x.rv.terminar(w!);
}

/** Toca «Renovar» y responde (bien o mal). */
function responde(x: ReturnType<typeof make>, bodaId: number, bien: boolean, user = "a") {
  const q = x.rv.empezar(bodaId, user);
  if (q.kind !== "pregunta") throw new Error(q.kind);
  const ok = q.opciones.indexOf(P.correcta);
  return x.rv.responder(bodaId, user, bien ? ok : (ok + 1) % 4);
}

describe("configuración y preguntas", () => {
  it("lo que pidió GyroP: 2 h para tocar el botón, 15 s, título y anillo a los 5 días, fondo a los 7", () => {
    expect(R).toMatchObject({ ventanaHoras: 2, segundos: 15, diasTitulo: 5, diasFondo: 7, maxDias: 7 });
  });

  it("todos los candidatos tienen al menos 10 preguntas sobre ellos, con 4 opciones distintas", () => {
    const ts = loadTriviaSettings();
    const banco = bancoVotos(Object.keys(S.chicas) as BrideId[], loadQuestions(ts), loadPreguntasExtra());
    for (const id of Object.keys(S.chicas)) {
      const l = banco.get(id as BrideId) ?? [];
      expect(l.length, id).toBeGreaterThanOrEqual(10);
      for (const p of l) expect(new Set([p.correcta, ...p.otras]).size, `${id}: ${p.texto}`).toBe(4);
    }
    // «IA» como inteligencia artificial no cuenta como pregunta de IA.
    for (const p of banco.get("ia")!) expect(p.texto).not.toMatch(/una IA|inteligencia artificial/i);
  });
});

describe("renovación", () => {
  it("al terminar sola: propuesta de 2 h y la candidata queda apartada", () => {
    const x = make();
    const t = termina(x);
    expect(t.kind).toBe("oferta");
    expect(t.ren.hasta).toBe(T0 + S.horas * H + R.ventanaHoras * H);
    expect(x.rv.reservadas()).toEqual(["teto"]);
    expect(x.w.ocupada("teto")).toBe(true);
    expect(x.w.pickBride(["teto"], "teto")).toBeNull();
    expect(x.rv.esperando(t.ren.bodaId)).toBe(true);
    // No se propone dos veces.
    expect(x.rv.porOfrecer()).toEqual([]);
  });

  it("solo su espos@ toca «Renovar» y una sola vez", () => {
    const x = make();
    const { ren } = termina(x);
    expect(x.rv.empezar(ren.bodaId, "b").kind).toBe("no_es");
    expect(x.rv.empezar(ren.bodaId, "a").kind).toBe("pregunta");
    expect(x.rv.empezar(ren.bodaId, "a").kind).toBe("ya");
  });

  it("acierta a tiempo: la boda sigue 24 h más (día 2), sin XP de regalo, y la candidata ya no está apartada", () => {
    const x = make();
    const { ren } = termina(x);
    const r = responde(x, ren.bodaId, true);
    expect(r.kind).toBe("renovada");
    if (r.kind !== "renovada") return;
    expect(r.boda).toMatchObject({ bot: "teto", userId: "a", racha: 2, xp: 0 });
    expect(r.boda.endsAt).toBe(x.now() + S.horas * H);
    expect(x.w.weddingOf("a")?.id).toBe(r.boda.id);
    expect(x.rv.reservadas()).toEqual([]);
    // La boda vieja no le quita el rol (lo usa la nueva).
    expect(x.w.ended().map((w) => w.id)).not.toContain(ren.bodaId);
  });

  it("falla: la boda termina y la candidata vuelve a las adivinanzas", () => {
    const x = make();
    const { ren } = termina(x);
    const r = responde(x, ren.bodaId, false);
    expect(r).toMatchObject({ kind: "fallo", correcta: "Rojo" });
    expect(x.w.weddingOf("a")).toBeNull();
    expect(x.rv.reservadas()).toEqual([]);
    expect(x.w.pickBride(["teto"], "teto")).toBe("teto");
  });

  it("responde después de los 15 s: no vale", () => {
    const x = make();
    const { ren } = termina(x);
    const q = x.rv.empezar(ren.bodaId, "a");
    if (q.kind !== "pregunta") throw new Error(q.kind);
    x.advance((R.segundos + 3) * 1000);
    expect(x.rv.responder(ren.bodaId, "a", q.opciones.indexOf("Rojo")).kind).toBe("tarde");
    expect(x.w.weddingOf("a")).toBeNull();
  });

  it("sin tocar el botón en 2 h, vence; si toca y no responde, también se cierra", () => {
    const x = make();
    const { ren } = termina(x);
    x.advance(R.ventanaHoras * H);
    expect(x.rv.empezar(ren.bodaId, "a").kind).toBe("vencida");
    expect(x.rv.vencer().map((r) => [r.bodaId, r.estado])).toEqual([[ren.bodaId, "vencida"]]);
    expect(x.rv.reservadas()).toEqual([]);

    const y = make();
    const b = termina(y).ren;
    y.rv.empezar(b.bodaId, "a");
    y.advance(60_000);
    expect(y.rv.vencer().map((r) => r.estado)).toEqual(["tarde"]);
  });

  it("divorcio o bodas que terminaron hace más de 2 h: sin propuesta", () => {
    const x = make();
    x.w.marry("teto", "a", "Karin", 0, x.now());
    x.advance(H);
    x.w.divorce("a");
    x.advance(S.horas * H);
    expect(x.rv.porOfrecer()).toEqual([]);
    x.w.marry("miku", "b", "Bea", 0, x.now());
    x.advance(S.horas * H + R.ventanaHoras * H + 60_000);
    expect(x.rv.porOfrecer()).toEqual([]);
  });

  it("al cumplir 5 días: título «Fiel a…» y anillo de su color", () => {
    const x = make();
    const t = termina(x, R.diasTitulo);
    expect(t.premios).toEqual([tituloFiel("teto"), anilloFiel("teto")]);
    expect(x.dados).toEqual([["a", tituloFiel("teto")], ["a", anilloFiel("teto")]]);
    expect(termina(make(), 4).premios).toEqual([]);
  });

  it("al cumplir 7 días: luna de miel cumplida (sin propuesta) y una tarjeta de novios al azar entre sus poses", () => {
    const x = make();
    const t = termina(x, R.maxDias);
    expect(t.kind).toBe("cumplida");
    expect(t.premios).toHaveLength(1);
    expect(POSES_TETO).toContain(t.premios[0]);
    expect(x.rv.reservadas()).toEqual([]);
    // Sin render (ninguna tarjeta en el catálogo): sin fondo.
    expect(termina(make(), R.maxDias, "a", "momo").premios).toEqual([]);
  });

  it("la tarjeta de novios sale entre las que le faltan; con todas, cualquiera", () => {
    const tiene = new Set(POSES_TETO.slice(0, 3));
    expect(termina(make({ tiene }), R.maxDias).premios).toEqual([POSES_TETO[3]]);
    const todas = termina(make({ tiene: new Set(POSES_TETO) }), R.maxDias).premios;
    expect(POSES_TETO).toContain(todas[0]);
  });

  it("la racha se encadena: renovar el día 4 lleva al 5", () => {
    const x = make();
    const { ren } = termina(x, 4);
    const r = responde(x, ren.bodaId, true);
    expect(r.kind === "renovada" && r.boda.racha).toBe(5);
  });
});
