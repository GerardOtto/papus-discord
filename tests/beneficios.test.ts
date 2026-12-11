// Beneficios de boda (GyroP, 1 dic. 2026; PLAN §3.2): cada candidato da algo mientras dura la boda. Aquí se prueba que
// cada sistema aplica el suyo solo al casado con ese candidato.
import { describe, expect, it } from "vitest";
import { BeneficiosBoda, type BodaPort } from "../src/bodas/beneficios";
import { loadRiddles, loadWeddingSettings, type BrideId } from "../src/bodas/rules";
import { WeddingService } from "../src/bodas/service";
import { PuenteCelular } from "../src/celular/puente";
import { CoinService } from "../src/coins/service";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { loadLevelSettings } from "../src/levels/rules";
import { LevelService } from "../src/levels/service";
import { DeckStore } from "../src/phrases/deck";
import { Quota } from "../src/quota/quota";
import { loadRouletteSettings } from "../src/ruleta/rules";
import { RouletteService } from "../src/ruleta/service";
import { loadTriviaSettings, type Question } from "../src/trivia/rules";
import { TriviaService } from "../src/trivia/service";
import { MangoService } from "../src/services/mango";
import { memDb, seededRng } from "./helpers";

const S = loadWeddingSettings();
const TZ = "America/Santiago";
const NOON = Date.parse("2026-12-01T12:00:00-03:00");

/** Boda falsa: `user` está casado con `bot` (desde `desde`, por defecto hoy al mediodía; `ahora` = cuándo se pregunta). */
function casadoCon(user: string, bot: BrideId, desde = NOON, ahora = NOON): BodaPort {
  const db = memDb();
  const w = new WeddingService({ db, settings: S, riddles: loadRiddles(), decks: new DeckStore(db, seededRng(1)), now: () => desde });
  w.marry(bot, user, "karin", 0, desde);
  return new BeneficiosBoda({ weddingOf: (u: string) => w.weddingOf(u, ahora), casadoEntre: (u, b, d, h) => w.casadoEntre(u, b, d, h) }, S);
}

describe("configuración", () => {
  it("los 20 candidatos tienen su beneficio, y los números que pidió GyroP", () => {
    for (const id of Object.keys(S.chicas)) expect(S.beneficios?.[id as BrideId]?.texto, id).toBeTruthy();
    expect(S.beneficios?.neru?.descuento).toBe(15);
    expect(S.beneficios?.kaito?.extra).toBe(0.05);
    expect(S.beneficios?.len?.factor).toBe(0.75);
    expect(S.beneficios?.luka?.quita).toBe(1);
    expect(S.apuestaEspos).toBe(0.1);
  });

  it("solo vale con quien está casado; el 2vs2 cuenta si su espos@ está en el equipo", () => {
    const b = casadoCon("a", "neru");
    expect(b.valor("a", "neru", "descuento")).toBe(15);
    expect(b.valor("a", "teto", "tiradas")).toBeNull();
    expect(b.valor("b", "neru", "descuento")).toBeNull();
    expect(b.apuestaEspos("a", "neru")).toBe(0.1);
    expect(b.apuestaEspos("a", "teto+neru")).toBe(0.1);
    expect(b.apuestaEspos("a", "teto")).toBe(0);
  });
});

describe("Shaulitas", () => {
  const coins = (boda: BodaPort) => {
    const db = memDb();
    const c = new CoinService({ db, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: TZ, now: () => NOON });
    c.boda = boda;
    return c;
  };

  it("Kaito: +5 % de lo que gana, pero no en devoluciones ni en intercambios", () => {
    const c = coins(casadoCon("a", "kaito"));
    c.adjust("a", "monedas", 100, "pelea x ganada");
    expect(c.wallet("a").monedas).toBe(105);
    c.adjust("a", "monedas", 100, "pelea x cancelada (devolución)");
    expect(c.wallet("a").monedas).toBe(205);
    c.adjust("b", "monedas", 100, "prueba");
    c.transfer("b", "a", 50, "intercambio #1");
    expect(c.wallet("a").monedas).toBe(255);
    // Sin boda, nada extra.
    expect(c.wallet("b").monedas).toBe(50);
  });
});

describe("XP", () => {
  it("IA: +10 % de XP por mensaje", () => {
    const run = (boda: BodaPort | undefined) => {
      const levels = new LevelService({ db: memDb(), settings: loadLevelSettings(), timeZone: TZ });
      levels.boda = boda;
      return levels.onMessage("a", "un mensaje largo de prueba para que dé bastante XP a este Papu", NOON).base;
    };
    const sin = run(undefined);
    expect(run(casadoCon("a", "ia"))).toBe(Math.round(sin * 1.1));
    expect(run(casadoCon("a", "teto"))).toBe(sin);
  });
});

describe("ruleta", () => {
  const ruleta = (boda: BodaPort, now = NOON) => {
    const db = memDb();
    const levels = new LevelService({ db, settings: loadLevelSettings(), timeZone: TZ });
    const quota = new Quota(db, (id, d) => levels.limitFor(id, d), TZ);
    return new RouletteService({ db, settings: loadRouletteSettings(), levels, quota, boda, timeZone: TZ, now: () => now });
  };

  it("Teto: una tirada más hoy", () => {
    const st = ruleta(casadoCon("a", "teto")).status("a");
    expect(st.bodaTiradas).toBe(1);
    expect(st.left).toBe(1);
    expect(ruleta(casadoCon("a", "miku")).status("a").left).toBe(0);
  });

  it("Teto: la tirada del día no se pierde si la boda termina a media tarde (caso de bblanxe, 4 dic. 2026)", () => {
    // Se casó ayer a las 15:18; la boda (24 h) terminó hoy a las 15:18 y ahora son las 19:30.
    const ayer = Date.parse("2026-11-30T15:18:00-03:00");
    const tarde = Date.parse("2026-12-01T19:30:00-03:00");
    expect(ruleta(casadoCon("a", "teto", ayer, tarde), tarde).status("a").bodaTiradas).toBe(1);
    // Al día siguiente ya no estuvo casado: sin tirada.
    const manana = Date.parse("2026-12-02T10:00:00-03:00");
    expect(ruleta(casadoCon("a", "teto", ayer, manana), manana).status("a").bodaTiradas).toBe(0);
  });

  it("Len: las misiones piden el 75 %", () => {
    const m = loadRouletteSettings().misiones;
    const st = ruleta(casadoCon("a", "len")).status("a");
    expect(st.bodaLen).toBe(true);
    expect(st.missions.find((x) => x.id === "mensajes")!.nombre).toContain(String(Math.ceil(m.mensajes * 0.75)));
  });
});

describe("trivia", () => {
  const q = (id: string, extra: Partial<Question> = {}): Question => ({ id, kind: "opciones", topic: "t", level: "facil", text: `¿${id}?`, answer: `bien-${id}`, wrong: ["mal1", "mal2", "mal3"], accepted: [], ...extra });
  const trivia = (boda: BodaPort, questions = [q("a"), q("b"), q("c")]) => {
    const db = memDb();
    const levels = new LevelService({ db, settings: loadLevelSettings(), timeZone: TZ });
    const t = new TriviaService({ db, settings: loadTriviaSettings(), questions, levels, timeZone: TZ, now: () => NOON, rnd: seededRng(3) });
    t.boda = boda;
    return t;
  };

  it("Luka: borra una incorrecta en cada pregunta de opciones", () => {
    const t = trivia(casadoCon("a", "luka"));
    const s = t.start("a", "c", "facil").shown;
    expect(s.luka).toBeDefined();
    expect(s.luka).not.toBe(s.correct);
    expect(trivia(casadoCon("a", "teto")).start("a", "c", "facil").shown.luka).toBeUndefined();
  });

  it("flower: segundos de más solo en las de audio", () => {
    const sin = trivia(casadoCon("a", "teto"), [q("x", { audio: "x.mp3" })]).start("a", "c", "facil").shown;
    const con = trivia(casadoCon("a", "flower"), [q("x", { audio: "x.mp3" })]).start("a", "c", "facil").shown;
    expect(con.deadline - sin.deadline).toBe(10_000);
    expect(con.flower).toBe(10);
    expect(trivia(casadoCon("a", "flower")).start("a", "c", "facil").shown.flower).toBeUndefined();
  });

  it("Kanon: salva la racha una vez por partida, sin gastar nada", () => {
    const t = trivia(casadoCon("a", "kanon"));
    t.start("a", "c", "facil");
    let s = t.active("a")!;
    t.answerOption("a", s.nonce, s.correct);
    s = t.active("a")!;
    const res = t.answerOption("a", s.nonce, (s.correct + 1) % 4);
    expect(res).toMatchObject({ kind: "salvable", kanon: true, gasta: false, streak: 1 });
    const sigue = t.revive("a", (res as { nonce: string }).nonce);
    expect(sigue).toMatchObject({ kind: "sigue", gasto: false });
    // La segunda vez ya no: la partida termina.
    s = t.active("a")!;
    expect(t.answerOption("a", s.nonce, (s.correct + 1) % 4).kind).toBe("fallo");
  });
});

describe("celular y Mango", () => {
  const puente = (boda: BodaPort) => {
    const p = new PuenteCelular({ query: async () => [], trivia: { dailyGameXp: () => ({ xp: 0, change: null }) } });
    p.boda = boda;
    return p;
  };

  it("Defoko: XP doble en Silueta y Vocaloidle (no en otros juegos)", () => {
    const p = puente(casadoCon("a", "defoko"));
    expect(p.aciertosConBoda({ papu_id: "a", aciertos: 2, juego: "silueta", intentos: 4 })).toBe(4);
    expect(p.aciertosConBoda({ papu_id: "a", aciertos: 2, juego: "memorize", intentos: 4 })).toBe(2);
  });

  it("Gumi: el Vocaloidle cuenta un intento menos", () => {
    const p = puente(casadoCon("a", "gumi"));
    // 4 intentos dan 2 aciertos; con Gumi cuentan 3, que dan 3.
    expect(p.aciertosConBoda({ papu_id: "a", aciertos: 2, juego: "vocaloidle", intentos: 4 })).toBe(3);
    expect(puente(casadoCon("a", "teto")).aciertosConBoda({ papu_id: "a", aciertos: 2, juego: "vocaloidle", intentos: 4 })).toBe(2);
  });

  it("bodas al celular: una fila por Papu y sin reescribir en cada vuelta (9 dic. 2026: agotó las escrituras de D1)", async () => {
    const consultas: string[] = [];
    let ahora = NOON;
    const p = new PuenteCelular({
      query: async (sql: string) => (consultas.push(sql), []),
      trivia: { dailyGameXp: () => ({ xp: 0, change: null }) },
      now: () => ahora,
    });
    p.bodas = () => [
      { papu: "manic", bot: "kanon", hasta: NOON + 1000, valores: {} },
      { papu: "manic", bot: "anon", hasta: NOON + 2000, valores: {} },
      { papu: "b", bot: "miku", hasta: NOON + 500, valores: {} },
    ];
    await p.sync();
    const inserts = consultas.filter((q) => q.startsWith("INSERT OR REPLACE INTO celular_bodas"));
    expect(inserts).toHaveLength(2);
    consultas.length = 0;
    await p.sync();
    expect(consultas.some((q) => q.includes("celular_bodas"))).toBe(false);

    // Si D1 falla, no reintenta antes de 10 minutos.
    const q2: string[] = [];
    const f = new PuenteCelular({
      query: async (sql: string) => {
        q2.push(sql);
        if (sql.includes("celular_bodas")) throw new Error("D1: daily row write limit");
        return [];
      },
      trivia: { dailyGameXp: () => ({ xp: 0, change: null }) },
      now: () => ahora,
    });
    f.bodas = p.bodas;
    await f.sync();
    await f.sync();
    expect(q2.filter((q) => q.includes("celular_bodas"))).toHaveLength(1);
    ahora += 600_001;
    await f.sync();
    expect(q2.filter((q) => q.includes("celular_bodas"))).toHaveLength(2);
  });

  it("Mango: a su espos@ siempre le da los números", () => {
    const m = new MangoService({ nombre: "Mango9374", usuario: "mango", frases: ["Sea serio ve"], probabilidadFrase: 1, reaccion: null }, () => 0);
    expect(m.answer(false).kind).toBe("frase");
    expect(m.answer(false, true).kind).toBe("numeros");
  });
});
