// Renovación de votos (GyroP, 3 dic. 2026; PLAN §3.2): 2 h para tocar «Renovar», una pregunta sobre el candidato en
// 15 s, la boda sigue 24 h más; premios a los 5 y 7 días; a los 7, luna de miel cumplida.
import { describe, expect, it } from "vitest";
import { bancoVotos, loadPreguntasExtra, nombraA, type PreguntaVotos } from "../src/bodas/preguntas";
import { RenovacionService } from "../src/bodas/renovacion";
import { anilloFiel, fondoNovios, loadRiddles, loadWeddingSettings, tituloFiel, type BrideId } from "../src/bodas/rules";
import { WeddingService } from "../src/bodas/service";
import { CONSUMIBLES, loadMercadoSettings } from "../src/mercado/rules";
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

  it("el nombre dentro de un título no cuenta (a flower le salió «Len canta una de estas» por «Fire◎Flower»)", () => {
    const flower = /\bflower\b/i;
    const titulos = new Set(["fire◎flower", "goodbye sengen"]);
    const esTitulo = (s: string) => titulos.has(s.trim().toLowerCase());
    expect(nombraA(flower, { text: "Len canta una de estas. ¿Cuál?", answer: "Fire◎Flower" }, esTitulo)).toBe(false);
    expect(nombraA(flower, { text: "¿Quién canta «Fire◎Flower» (la versión original)?", answer: "Len" }, esTitulo)).toBe(false);
    expect(nombraA(flower, { text: "¿Quién canta «Goodbye Sengen»?", answer: "flower" }, esTitulo)).toBe(true);
    expect(nombraA(flower, { text: "¿Qué canción de Chinozo canta flower?", answer: "Goodbye Sengen" }, esTitulo)).toBe(true);
    const banco = bancoVotos(["flower"], loadQuestions(loadTriviaSettings()), loadPreguntasExtra()).get("flower")!;
    for (const p of banco) expect(`${p.texto} ${p.correcta}`, p.texto).not.toMatch(/Fire◎Flower/);
  });

  it("las preguntas de Mango que propuso Nyrex llevan su crédito a la renovación de Mango (11 dic. 2026)", () => {
    const mango = bancoVotos(["mango"] as BrideId[], loadQuestions(loadTriviaSettings()), {}).get("mango" as BrideId)!;
    const deNyrex = mango.filter((p) => p.credito === "Nyrex");
    expect(deNyrex.length).toBeGreaterThan(0);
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

  it("acierta a tiempo: la boda sigue 24 h más (día 2) y la candidata ya no está apartada", () => {
    const x = make();
    const { ren } = termina(x);
    const r = responde(x, ren.bodaId, true);
    expect(r.kind).toBe("renovada");
    if (r.kind !== "renovada") return;
    expect(r.boda).toMatchObject({ bot: "teto", userId: "a", racha: 2, xp: 0 });
    // La XP de regalo (la misma que la boda, desde el 9 dic. 2026) la da Discord después y queda guardada en la boda.
    x.w.setXp(r.boda.id, 1234);
    expect(x.w.byId(r.boda.id)?.xp).toBe(1234);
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

describe("no casarse mientras espera renovar (hot-fix 9 dic. 2026)", () => {
  it("con la renovación pendiente o jugando no puede adivinar otra boda; al cerrarse vuelve a jugar", () => {
    const x = make();
    x.w.renovandoDe = (u) => x.rv.esperandoDe(u);
    const t = termina(x);
    expect(x.rv.esperandoDe("a")).toEqual({ bot: "teto", hasta: t.ren.hasta });
    const abrir = () => {
      const { index, riddle } = x.w.nextRiddle("miku");
      x.w.opened({ bot: "miku", index, channelId: "c", messageId: `m${x.now()}`, threadId: null });
      return riddle.respuestas[0]!;
    };
    let resp = abrir();
    expect(x.w.guess("a", resp, false)).toEqual({ kind: "renovando", with: "teto", hasta: t.ren.hasta });
    // Tocó «Renovar» (jugando): tampoco.
    x.rv.empezar(t.ren.bodaId, "a");
    expect(x.w.guess("a", resp, false)).toMatchObject({ kind: "renovando" });
    // Los demás sí juegan.
    expect(x.w.guess("b", resp, false)).toMatchObject({ kind: "acierto" });
    // Falló la pregunta: la renovación terminó y ya puede casarse.
    x.advance(R.segundos * 1000 + 60_000);
    x.rv.vencer();
    expect(x.rv.esperandoDe("a")).toBeNull();
    x.advance(S.horas * H);
    resp = abrir();
    expect(x.w.guess("a", resp, false)).toMatchObject({ kind: "acierto" });
  });
});

describe("canal de renovación y reabrir (6 dic. 2026)", () => {
  it("hay pendientes mientras alguien puede renovar; la propuesta sin publicar se ve hasta que tiene su mensaje", () => {
    const x = make();
    expect(x.rv.hayPendientes()).toBe(false);
    const { ren } = termina(x);
    expect(x.rv.hayPendientes()).toBe(true);
    expect(x.rv.sinPublicar().map((r) => r.bodaId)).toEqual([ren.bodaId]);
    x.rv.setSala(ren.bodaId, "m1");
    expect(x.rv.sinPublicar()).toEqual([]);
    expect(x.rv.get(ren.bodaId)!.salaMessageId).toBe("m1");
    responde(x, ren.bodaId, false);
    expect(x.rv.hayPendientes()).toBe(false);
  });

  it("reabrir: vuelve a pendiente con la misma racha, otro plazo, el rol de vuelta y la pregunta otra vez", () => {
    const x = make();
    const { ren } = termina(x, 3);
    x.rv.setSala(ren.bodaId, "m1");
    x.advance(R.ventanaHoras * H + 1);
    expect(x.rv.vencer().map((r) => r.estado)).toEqual(["vencida"]);
    x.w.roleRemoved(ren.bodaId);
    const r = x.rv.reabrir(ren.bodaId, 12);
    expect(r.ok).toBe(true);
    const ab = x.rv.get(ren.bodaId)!;
    expect(ab).toMatchObject({ estado: "pendiente", racha: 3, reabierta: true, salaMessageId: null, hasta: x.now() + 12 * H });
    expect(x.w.ended().map((w) => w.id)).toContain(ren.bodaId);
    expect(x.rv.esperando(ren.bodaId)).toBe(true);
    expect(x.rv.sinPublicar().map((q) => q.bodaId)).toEqual([ren.bodaId]);
    const res = responde(x, ren.bodaId, true);
    expect(res.kind === "renovada" && res.boda.racha).toBe(4);
  });

  it("no se reabre si sigue pendiente, si el Papu está casado o si el candidato está ocupado", () => {
    const x = make();
    const { ren } = termina(x);
    expect(x.rv.reabrir(ren.bodaId, 12)).toMatchObject({ ok: false });
    responde(x, ren.bodaId, false);
    x.w.marry("miku", "a", "Karin", 0, x.now());
    expect(x.rv.reabrir(ren.bodaId, 12)).toMatchObject({ ok: false });
    const y = make();
    const t = termina(y);
    responde(y, t.ren.bodaId, false);
    y.w.marry("teto", "b", "Otro", 0, y.now());
    expect(y.rv.reabrir(t.ren.bodaId, 12)).toMatchObject({ ok: false });
    expect(make().rv.reabrir(999, 12)).toMatchObject({ ok: false });
    // Con aunqueOcupada (gilberto0787 y Miku, 6 dic.), el candidato casado no impide; si renueva, dos bodas a la vez.
    const z = y.rv.reabrir(t.ren.bodaId, 12, y.now(), { aunqueOcupada: true });
    expect(z.ok).toBe(true);
    const r2 = responde(y, t.ren.bodaId, true);
    expect(r2.kind).toBe("renovada");
    expect(y.w.weddings().filter((w) => w.bot === "teto").map((w) => w.userId).sort()).toEqual(["a", "b"]);
  });
});

describe("abandono (6 dic. 2026)", () => {
  const A = S.abandono!;

  it("lo que pidió GyroP: 20 h sin hablarle (antes 16, 7 dic.) y se divorcia; aviso antes", () => {
    expect(A.horas).toBe(20);
    expect(A.avisoHoras).toBeLessThan(A.horas);
  });

  it("sin trato: aviso una vez y, a las 20 h, divorcio sin propuesta de renovar", () => {
    const x = make();
    const wed = x.w.marry("teto", "a", "Karin", 0, x.now());
    x.advance(A.avisoHoras! * H - 60_000);
    expect(x.w.abandonos()).toEqual([]);
    x.advance(60_000);
    const [aviso] = x.w.abandonos();
    expect(aviso).toMatchObject({ kind: "aviso", limite: wed.startedAt + A.horas * H });
    x.advance(60_000);
    expect(x.w.abandonos()).toEqual([]);
    x.at(wed.startedAt + A.horas * H);
    const [ab] = x.w.abandonos();
    expect(ab?.kind).toBe("abandono");
    expect(x.w.weddingOf("a")).toBeNull();
    const fin = x.w.byId(wed.id)!;
    expect(fin.abandonedAt).toBe(x.now());
    expect(fin.divorcedAt).toBe(x.now());
    expect(x.rv.porOfrecer()).toEqual([]);
    // La candidata deja otra adivinanza (como tras un divorcio).
    expect(x.w.afterDivorce(["teto"])).toBe("teto");
  });

  it("un @ o una respuesta a su espos@ reinicia la cuenta; hablarle a otra (o que otro le hable) no cuenta", () => {
    const x = make();
    const wed = x.w.marry("teto", "a", "Karin", 0, x.now());
    x.advance(2 * H);
    expect(x.w.trato("a", ["miku"])).toBe(false);
    expect(x.w.trato("b", ["teto"])).toBe(false);
    expect(x.w.trato("a", ["miku", "teto"])).toBe(true);
    // Contando desde la boda ya tocaría el aviso; contando desde el trato, todavía no.
    x.advance(A.avisoHoras! * H - 60_000);
    expect(x.w.abandonos()).toEqual([]);
    x.advance(60_000);
    expect(x.w.abandonos().map((a) => a.kind)).toEqual(["aviso"]);
    x.at(wed.startedAt + 2 * H + A.horas * H);
    expect(x.w.abandonos().map((a) => a.kind)).toEqual(["abandono"]);
    expect(x.w.byId(wed.id)!.lastContact).toBe(wed.startedAt + 2 * H);
  });

  it("sin aviso si la boda termina antes del abandono (no se amenaza en vano)", () => {
    const x = make();
    const wed = x.w.marry("teto", "a", "Karin", 0, x.now());
    // Le habla cuando el límite de abandono ya cae después del fin de la boda.
    const trato = wed.endsAt - A.horas * H;
    x.at(trato);
    expect(x.w.trato("a", ["teto"])).toBe(true);
    x.at(trato + A.avisoHoras! * H);
    expect(x.w.abandonos()).toEqual([]);
    x.at(wed.endsAt - 60_000);
    expect(x.w.abandonos()).toEqual([]);
    expect(x.w.byId(wed.id)!.warnedAt).toBeNull();
    // Un poco antes, el abandono sí puede pasar: ahí sí avisa.
    const y = make();
    const w2 = y.w.marry("teto", "a", "Karin", 0, y.now());
    y.at(w2.endsAt - A.horas * H - 60_000);
    y.w.trato("a", ["teto"]);
    y.advance(A.avisoHoras! * H);
    expect(y.w.abandonos().map((a) => a.kind)).toEqual(["aviso"]);
  });

  it("sin abandono en la configuración, nunca pasa", () => {
    const db = memDb();
    let t = T0;
    const w = new WeddingService({ db, settings: { ...S, abandono: undefined }, riddles: loadRiddles(), decks: new DeckStore(db, seededRng(2)), now: () => t });
    w.marry("teto", "a", "Karin", 0, t);
    t += 20 * H;
    expect(w.abandonos()).toEqual([]);
  });
});

describe("Bento de Tei (idea de kaffardlc, 8 dic. 2026)", () => {
  /** Un Bento con `n` usos (el mercado real se prueba en mercado.test.ts). */
  function conBento(x: ReturnType<typeof make>, n: number) {
    let usos = n;
    x.rv.bento = { emoji: "🍱", nombre: "Bento de Tei", espera: 20, usos: () => usos, consume: () => (usos > 0 ? (usos--, true) : false) };
    return { usos: () => usos };
  }

  it("está en el mercado negro como consumible, con su espera", () => {
    const b = loadMercadoSettings().objetos.find((o) => o.efecto === "bento");
    expect(b).toMatchObject({ emoji: "🍱", nombre: "Bento de Tei" });
    expect(CONSUMIBLES).toContain("bento");
    expect(b!.espera).toBeGreaterThan(0);
  });

  it("sin Bento, fallar termina la renovación como siempre", () => {
    const x = make();
    conBento(x, 0);
    const { ren } = termina(x);
    expect(responde(x, ren.bodaId, false)).toMatchObject({ kind: "fallo" });
  });

  it("fallar con Bento: lo ofrece sin gastarlo, la candidata sigue apartada y el Bento da otra pregunta", () => {
    const x = make();
    const b = conBento(x, 2);
    const { ren } = termina(x);
    const r = responde(x, ren.bodaId, false);
    expect(r).toMatchObject({ kind: "bento", tarde: false, usos: 2 });
    expect(b.usos()).toBe(2);
    expect(x.rv.reservadas()).toEqual(["teto"]);
    expect(x.rv.hayPendientes()).toBe(true);
    expect(x.rv.empezar(ren.bodaId, "a")).toEqual({ kind: "ya" });
    expect(x.rv.usarBento(ren.bodaId, "b")).toEqual({ kind: "no_es" });
    const q = x.rv.usarBento(ren.bodaId, "a");
    if (q.kind !== "pregunta") throw new Error(q.kind);
    expect(q.usos).toBe(1);
    expect(x.rv.responder(ren.bodaId, "a", q.opciones.indexOf(P.correcta))).toMatchObject({ kind: "renovada" });
  });

  it("solo uno por renovación: fallar la segunda pregunta termina aunque le queden Bentos", () => {
    const x = make();
    const b = conBento(x, 3);
    const { ren } = termina(x);
    responde(x, ren.bodaId, false);
    const q = x.rv.usarBento(ren.bodaId, "a");
    if (q.kind !== "pregunta") throw new Error(q.kind);
    expect(x.rv.responder(ren.bodaId, "a", (q.opciones.indexOf(P.correcta) + 1) % 4)).toMatchObject({ kind: "fallo", correcta: "Rojo" });
    expect(b.usos()).toBe(2);
    expect(x.rv.reservadas()).toEqual([]);
  });

  it("responder tarde también lo ofrece", () => {
    const x = make();
    conBento(x, 1);
    const { ren } = termina(x);
    const q = x.rv.empezar(ren.bodaId, "a");
    if (q.kind !== "pregunta") throw new Error(q.kind);
    x.advance((R.segundos + 5) * 1000);
    expect(x.rv.responder(ren.bodaId, "a", q.opciones.indexOf(P.correcta))).toMatchObject({ kind: "bento", tarde: true });
  });

  it("la segunda pregunta es distinta de la que falló", () => {
    const db = memDb();
    let t = T0;
    const w = new WeddingService({ db, settings: S, riddles: loadRiddles(), decks: new DeckStore(db, seededRng(2)), now: () => t });
    const Q: PreguntaVotos = { texto: "¿Edad de Teto?", correcta: "31", otras: ["15", "20", "25"] };
    const banco = new Map<BrideId, PreguntaVotos[]>([["teto", [P, Q]]]);
    for (let seed = 1; seed <= 6; seed++) {
      const rv = new RenovacionService({ db, weddings: w, settings: R, banco, now: () => t, rnd: seededRng(seed) });
      rv.bento = { emoji: "🍱", nombre: "Bento de Tei", espera: 20, usos: () => 1, consume: () => true };
      const wed = w.marry("teto", `u${seed}`, "Karin", 0, t);
      t += S.horas * H + 60_000;
      rv.terminar(w.byId(wed.id)!);
      const q1 = rv.empezar(wed.id, `u${seed}`);
      if (q1.kind !== "pregunta") throw new Error(q1.kind);
      rv.responder(wed.id, `u${seed}`, -1);
      const q2 = rv.usarBento(wed.id, `u${seed}`);
      if (q2.kind !== "pregunta") throw new Error(q2.kind);
      expect(q2.texto).not.toBe(q1.texto);
      rv.responder(wed.id, `u${seed}`, -1);
    }
  });

  it("no decidir o decir que no: termina como fallo (vencer lo cierra pasada la espera)", () => {
    const x = make();
    const b = conBento(x, 1);
    const { ren } = termina(x);
    responde(x, ren.bodaId, false);
    x.advance(10_000);
    expect(x.rv.vencer()).toEqual([]);
    x.advance(20_000);
    expect(x.rv.vencer().map((r) => r.estado)).toEqual(["fallo"]);
    expect(x.rv.usarBento(ren.bodaId, "a")).toEqual({ kind: "ya" });
    expect(b.usos()).toBe(1);

    const y = make();
    conBento(y, 1);
    const t = termina(y);
    responde(y, t.ren.bodaId, false);
    expect(y.rv.sinBento(t.ren.bodaId, "a")).toMatchObject({ kind: "fallo", correcta: "Rojo" });
  });

  it("reabrir devuelve el Bento de esa renovación", () => {
    const x = make();
    conBento(x, 2);
    const { ren } = termina(x);
    responde(x, ren.bodaId, false);
    x.rv.usarBento(ren.bodaId, "a");
    expect(x.rv.get(ren.bodaId)!.bento).toBe(true);
    x.advance(60_000);
    x.rv.vencer();
    expect(x.rv.reabrir(ren.bodaId, 12)).toMatchObject({ ok: true });
    expect(x.rv.get(ren.bodaId)!.bento).toBe(false);
  });
});

describe("Anillo de Margarita (otra idea de kaffardlc, 8 dic. 2026)", () => {
  function conAnillo(x: ReturnType<typeof make>, n: number) {
    let usos = n;
    x.rv.anillo = { emoji: "💍", nombre: "Anillo de Margarita", horas: 24, usos: () => usos, consume: () => (usos > 0 ? (usos--, true) : false) };
    return { usos: () => usos };
  }

  it("está en el mercado negro: 2.000, 1 uso y 10 h (GyroP)", () => {
    const a = loadMercadoSettings().objetos.find((o) => o.efecto === "anillo");
    expect(a).toMatchObject({ nombre: "Anillo de Margarita", usos: 1, horas: 10 });
    expect(a!.precio).toBe(2000);
    expect(CONSUMIBLES).toContain("anillo");
  });

  it("no se gasta mientras el plazo corre, ni si aparece a tiempo", () => {
    const x = make();
    const a = conAnillo(x, 1);
    const { ren } = termina(x);
    expect(x.rv.anillos()).toEqual([]);
    expect(responde(x, ren.bodaId, true)).toMatchObject({ kind: "renovada" });
    x.at(ren.hasta + 1);
    expect(x.rv.anillos()).toEqual([]);
    expect(a.usos()).toBe(1);
  });

  it("si no aparece, se gasta solo al vencer y corren 24 h más; la candidata sigue apartada y puede renovar", () => {
    const x = make();
    const a = conAnillo(x, 2);
    const { ren } = termina(x);
    x.at(ren.hasta);
    const al = x.rv.anillos();
    expect(al.map((r) => [r.bodaId, r.hasta, r.anillo])).toEqual([[ren.bodaId, ren.hasta + 24 * H, true]]);
    expect(a.usos()).toBe(1);
    expect(x.rv.vencer()).toEqual([]);
    expect(x.rv.reservadas()).toEqual(["teto"]);
    x.advance(20 * H);
    expect(responde(x, ren.bodaId, true)).toMatchObject({ kind: "renovada" });
  });

  it("uno por renovación: al terminar las 24 h extra vence aunque le queden anillos", () => {
    const x = make();
    const a = conAnillo(x, 2);
    const { ren } = termina(x);
    x.at(ren.hasta);
    x.rv.vencer();
    x.at(ren.hasta + 24 * H);
    expect(x.rv.vencer().map((r) => r.estado)).toEqual(["vencida"]);
    expect(a.usos()).toBe(1);
  });

  it("sin anillo vence como siempre", () => {
    const x = make();
    conAnillo(x, 0);
    const { ren } = termina(x);
    x.at(ren.hasta);
    expect(x.rv.anillos()).toEqual([]);
    expect(x.rv.vencer().map((r) => r.estado)).toEqual(["vencida"]);
  });

  it("si toca «Mostrar la pregunta» justo al vencer (antes del ciclo de Teto), el anillo se gasta y sale la pregunta", () => {
    const x = make();
    const a = conAnillo(x, 1);
    const { ren } = termina(x);
    x.at(ren.hasta + 1_000);
    expect(x.rv.empezar(ren.bodaId, "a")).toMatchObject({ kind: "pregunta" });
    expect(a.usos()).toBe(0);
  });
});
