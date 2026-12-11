// Papus fuera del servidor (plan del 10 dic. 2026): la app de Teto en la cuenta. Trivia afuera (×0,5) y de visita
// (sin guardar nada), la invitación como mucho 1 vez al día y los comandos globales de Teto.
import { describe, expect, it } from "vitest";
import type { Guild } from "discord.js";
import { Afuera, SOLO_PAPUS } from "../src/discord/afuera";
import { entradaCelularTeto, globalesTeto, PREGUNTA_TETO, TETO_GLOBALES } from "../src/discord/commands";
import { kvSet } from "../src/db/database";
import { loadLevelSettings } from "../src/levels/rules";
import { LevelService } from "../src/levels/service";
import { loadTriviaSettings, type Question } from "../src/trivia/rules";
import { TriviaService } from "../src/trivia/service";
import { memDb, seededRng } from "./helpers";
import { AfueraService, loadAfueraSettings } from "../src/afuera/service";

const TZ = "America/Santiago";
const NOON = Date.parse("2026-12-10T12:00:00-03:00");
const PAPUS = "900000000000000001";

const q = (id: string): Question => ({ id, kind: "opciones", topic: "t", level: "facil", text: `¿${id}?`, answer: `bien-${id}`, wrong: ["mal1", "mal2", "mal3"], accepted: [] });

function trivia() {
  const db = memDb();
  const levels = new LevelService({ db, settings: { ...loadLevelSettings(), multiplicadorAfuera: 0.5 }, timeZone: TZ });
  const sobres: string[] = [];
  const t = new TriviaService({ db, settings: loadTriviaSettings(), questions: [q("a"), q("b"), q("c")], levels, giveSobre: (id, tipo) => sobres.push(`${id}:${tipo}`), timeZone: TZ, now: () => NOON, rnd: seededRng(3) });
  const acertar = (user: string) => {
    const s = t.active(user)!;
    return t.answerOption(user, s.nonce, s.correct);
  };
  return { db, levels, t, sobres, acertar };
}

const ajustes = { ...loadAfueraSettings(), premioNemesis: 100, premioReferido: 50 };

const contar = (db: ReturnType<typeof memDb>, tabla: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;

describe("trivia fuera de Papus", () => {
  it("afuera: la misma partida, con la XP a la mitad", () => {
    const dentro = trivia();
    dentro.t.start("papu", "c", "facil");
    const xpDentro = (dentro.acertar("papu") as { xp: number }).xp;
    const fuera = trivia();
    const r = fuera.t.start("papu", "c", "facil", { afuera: true });
    expect(r.info.afuera).toBe(true);
    const xpFuera = (fuera.acertar("papu") as { xp: number }).xp;
    expect(xpDentro).toBeGreaterThan(0);
    expect(xpFuera).toBe(Math.round(xpDentro * 0.5));
    // Las preguntas superadas sí cuentan (es un Papu).
    expect(contar(fuera.db, "trivia_superadas")).toBe(1);
  });

  it("de visita: juega igual pero no se guarda nada, y al final sabe cuánta XP le habría dado", () => {
    const { db, t, levels, sobres, acertar } = trivia();
    const r = t.start("visita", "c", "facil", { afuera: true, visita: true });
    expect(r.info).toMatchObject({ afuera: true, visita: true, withXp: true });
    const a1 = acertar("visita") as { xp: number };
    expect(a1.xp).toBe(0);
    acertar("visita");
    const fin = acertar("visita") as { end: { visita: boolean; xp: number; streak: number } };
    expect(fin.end).toMatchObject({ visita: true, afuera: true, streak: 3 });
    expect(fin.end.xp).toBeGreaterThan(0);
    expect(levels.store.get("visita").xp).toBe(0);
    for (const tabla of ["trivia_partidas", "trivia_vistas", "trivia_superadas", "trivia_hitos", "trivia_premios"]) expect(contar(db, tabla), tabla).toBe(0);
    expect(sobres).toEqual([]);
  });
});

function falsoGuild(miembros: string[]): Guild {
  return {
    id: PAPUS,
    members: { cache: new Map(miembros.map((m) => [m, {}])), fetch: async (id: string) => (miembros.includes(id) ? {} : Promise.reject(new Error("no"))) },
  } as unknown as Guild;
}

describe("Afuera", () => {
  it("sabe si es afuera y si quien juega es de Papus", async () => {
    const a = new Afuera({ db: memDb(), guild: () => falsoGuild(["papu"]), timeZone: TZ });
    expect(a.esAfuera({ guildId: PAPUS })).toBe(false);
    expect(a.esAfuera({ guildId: "123" })).toBe(true);
    expect(a.esAfuera({ guildId: null })).toBe(true);
    expect(await a.modo({ guildId: PAPUS, user: { id: "otro" } })).toEqual({ afuera: false, visita: false });
    expect(await a.modo({ guildId: "123", user: { id: "papu" } })).toEqual({ afuera: true, visita: false });
    expect(await a.modo({ guildId: null, user: { id: "otro" } })).toEqual({ afuera: true, visita: true });
  });

  it("la invitación sale como mucho una vez al día (salvo la frase de Teto, que siempre la lleva)", () => {
    const db = memDb();
    let now = NOON;
    kvSet(db, "afuera:enlaces", JSON.stringify({ invitacion: "https://discord.gg/papus", nemesis: "https://discord.gg/nemesis" }));
    const a = new Afuera({ db, guild: () => falsoGuild([]), timeZone: TZ, tetoAppId: () => "777", now: () => now });
    const fila = a.invitacion("x");
    const urls = fila!.components.map((b) => (b.toJSON() as { url: string }).url);
    expect(urls).toEqual(["https://discord.gg/papus", "https://discord.com/oauth2/authorize?client_id=777&integration_type=1&scope=applications.commands"]);
    expect(a.invitacion("x")).toBeNull();
    expect(a.invitacion("x", { forzar: true })).not.toBeNull();
    expect(a.invitacion("y")).not.toBeNull();
    now += 86_400_000;
    expect(a.invitacion("x")).not.toBeNull();
    expect((a.botones("nemesis")!.components[0]!.toJSON() as { url: string }).url).toBe("https://discord.gg/nemesis");
    expect(a.codigoNemesis()).toBe("nemesis");
    expect(SOLO_PAPUS).toMatch(/Solo hablo con los Papus/);
  });
});

describe("comandos globales de Teto", () => {
  it("/trivia, /tarjeta, /teto y «Pregúntale a Teto», instalables en la cuenta y usables en todas partes", () => {
    const g = globalesTeto() as { name: string; integration_types: number[]; contexts: number[]; type?: number }[];
    expect(g.map((c) => c.name).sort()).toEqual([...TETO_GLOBALES].sort());
    for (const c of g) {
      expect(c.integration_types).toEqual([0, 1]);
      expect(c.contexts).toEqual([0, 1, 2]);
    }
    expect(g.find((c) => c.name === PREGUNTA_TETO)!.type).toBe(3);
    expect(entradaCelularTeto()).toMatchObject({ name: "launch", type: 4, handler: 2, integration_types: [0, 1] });
  });
});

describe("premios de afuera (Némesis y traer Papus)", () => {
  it("la config es válida", () => {
    const s = loadAfueraSettings();
    expect(s.premioNemesis).toBe(100);
    expect(s.premioReferido).toBe(50);
  });

  it("el premio de Némesis se gana una vez en la vida y se paga al entrar con cualquier enlace", () => {
    const sv = new AfueraService({ db: memDb(), settings: ajustes, now: () => NOON });
    expect(sv.ganoNemesis("visita", "papu1")).toBe(true);
    expect(sv.ganoNemesis("visita", "papu2")).toBe(false);
    expect(sv.porCobrar("visita")).toBe(100);
    expect(sv.alEntrar("visita", false)).toMatchObject({ premio: 100, primera: true });
    expect(sv.porCobrar("visita")).toBe(0);
    // Sale y vuelve: no cobra otra vez ni puede ganarlo de nuevo.
    expect(sv.alEntrar("visita", false)).toMatchObject({ premio: 0, primera: false });
    expect(sv.ganoNemesis("visita", "papu3")).toBe(false);
  });

  it("el último Papu que jugó con él gana 50 por traerlo, solo en su primera entrada", () => {
    const sv = new AfueraService({ db: memDb(), settings: ajustes, now: () => NOON });
    sv.jugoCon("nuevo", "papu1", "nemesis");
    sv.jugoCon("nuevo", "papu2", "nemesis");
    expect(sv.alEntrar("nuevo", false)).toEqual({ premio: 0, referidor: "papu2", bono: 50, primera: true });
    sv.jugoCon("nuevo", "papu3", "nemesis");
    expect(sv.alEntrar("nuevo", false)).toMatchObject({ referidor: null, bono: 0, primera: false });
    // Alguien que ya fue miembro antes (tiene XP): no cuenta como traído.
    sv.jugoCon("viejo", "papu1", "nemesis");
    expect(sv.alEntrar("viejo", true)).toMatchObject({ referidor: null, bono: 0, primera: false });
  });
});

describe("/retar afuera (ruleta amistosa)", () => {
  it("una visita acepta, le gana al Papu y queda su premio por cobrar; el Papu queda como quien la trajo", async () => {
    const { RetarAfuera } = await import("../src/discord/retar");
    const db = memDb();
    kvSet(db, "afuera:enlaces", JSON.stringify({ invitacion: "https://discord.gg/papus", nemesis: "https://discord.gg/nemesis" }));
    const afuera = new Afuera({ db, guild: () => falsoGuild(["papu"]), timeZone: TZ, tetoAppId: () => "777", now: () => NOON });
    const service = new AfueraService({ db, settings: { ...ajustes, ruleta: { recamaras: 2, aceptarMinutos: 3, turnoSegundos: 30 } }, now: () => NOON });
    // rnd 0: la bala en la primera recámara y empieza el retador (el Papu): cae al primer disparo.
    const retar = new RetarAfuera({ service, afuera, log: () => {}, rnd: () => 0 });
    const vistos: { content?: string; components?: unknown[]; flags?: unknown }[] = [];
    const guardar = async (p: (typeof vistos)[number]) => void vistos.push(p);
    const cmd = { guildId: "123", user: { id: "papu", username: "papu" }, options: { getUser: () => null }, reply: guardar, editReply: guardar };
    await retar.command(cmd as never);
    const id = /retar:a:(\w+)/.exec(JSON.stringify(vistos[0]!.components))![1]!;
    const boton = (user: string, accion: string) => ({ customId: `retar:${accion}:${id}`, user: { id: user }, update: guardar, reply: guardar, followUp: guardar });
    expect(await retar.button(boton("visita", "a") as never)).toBe(true);
    // La visita recibe la invitación de Némesis en privado.
    expect(JSON.stringify(vistos.at(-1))).toContain("discord.gg/nemesis");
    await retar.button(boton("visita", "g") as never);
    expect(vistos.at(-1)!.flags).toBeDefined(); // no era su turno
    await retar.button(boton("papu", "g") as never);
    expect(vistos.at(-1)!.content).toMatch(/BANG/);
    expect(vistos.at(-1)!.content).toMatch(/100 Shaulitas/);
    expect(service.porCobrar("visita")).toBe(100);
    await retar.button(boton("visita", "c") as never);
    expect(JSON.stringify(vistos.at(-1))).toContain("discord.gg/nemesis");
    expect(service.alEntrar("visita", false)).toEqual({ premio: 100, referidor: "papu", bono: 50, primera: true });
  });

  it("quien no es de Papus no puede retar, y en Papus se usa /nemesis", async () => {
    const { RetarAfuera } = await import("../src/discord/retar");
    const db = memDb();
    const afuera = new Afuera({ db, guild: () => falsoGuild(["papu"]), timeZone: TZ });
    const retar = new RetarAfuera({ service: new AfueraService({ db, settings: ajustes }), afuera, log: () => {} });
    const vistos: { content?: string }[] = [];
    const cmd = (guildId: string, user: string) => ({ guildId, user: { id: user, username: user }, options: { getUser: () => null }, reply: async (p: { content?: string }) => void vistos.push(p) });
    await retar.command(cmd("123", "visita") as never);
    expect(vistos[0]!.content).toMatch(/Retar es de los Papus/);
    await retar.command(cmd(PAPUS, "papu") as never);
    expect(vistos[1]!.content).toMatch(/\/nemesis/);
  });
});
