import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { sqliteSql } from "../src/cloud/sql";
import { audienceOf, PapusWorker, pollWinner, splitLines, type Interaction, type Option } from "../worker/src/app";
import { SAFE_MENTIONS } from "../src/discord/app";
import { channelKey, DiscordError, safeMentions, verifySignature, type BotKey, type DiscordApi } from "../worker/src/discord";
import { ideaText, parseHonorSettings, parseRoundSettings, pickIdeas, rankRound, resolveTie, type HonorSettings, type RoundSettings } from "../src/votes/rounds";
import votesConfig from "../config/votaciones.json";
import { seededRng } from "./helpers";

const ROOT = path.resolve(import.meta.dirname, "..");
const OWNER = "gyrop";
const ROLES = [
  { id: "r-puerro", name: "Puerro" },
  { id: "r-atun", name: "Atún" },
  { id: "r-baguette", name: "Baguette" },
  { id: "r-celular", name: "Celular" },
  { id: "r-tb", name: "Triple Baka" },
  { id: "r-honor", name: "🏅 Papu de honor" },
  { id: "r-gumi", name: "🎨 Gumi" },
  { id: "r-kaito", name: "🎨 Kaito" },
  { id: "r-mx", name: "🇲🇽 México" },
  { id: "r-cl", name: "🇨🇱 Chile" },
  // Roles propios de los bots Gumi y Kaito: se llaman como el color y vienen después en la lista.
  { id: "bot-gumi", name: "Gumi", managed: true },
  { id: "bot-kaito", name: "Kaito", managed: true },
];
const CHANNELS: { id: string; name: string; type: number; available_tags?: { id: string; name: string }[] }[] = [
  ...["🎁・cola-de-pedidos", "📋・registro-bots", "🗳️・votaciones", "📝・propuestas-de-temas", "💡・tips-y-curiosidades", "🏆・salón-de-la-fama", "📅・calendario", "📣・anuncios", "✨・novedades-antiguas", "👀・vitrina", "💎・niveles-ko-fi", "💬・charla-de-honor", "🗳️・votacion-de-honor"].map(
    (name, i) => ({ id: `c${i}`, name, type: 0 }),
  ),
  // #novedades es un foro desde el 13 nov. 2026 (PLAN §8).
  { id: "f-novedades", name: "✨・novedades", type: 15, available_tags: [{ id: "t-estreno", name: "Estreno" }, { id: "t-noticia", name: "Noticia" }] },
];
const ch = (key: string) => CHANNELS.find((c) => channelKey(c.name) === key)!.id;

interface Call {
  bot: BotKey;
  method: string;
  path: string;
  body?: Record<string, unknown>;
}

class FakeDiscord implements DiscordApi {
  calls: Call[] = [];
  edits: unknown[] = [];
  dmFails = false;
  poll: unknown = null;
  charla: unknown[] = [];
  reactors: Record<string, { id: string; bot?: boolean }[]> = {};
  private n = 0;
  async call<T>(bot: BotKey, method: string, p: string, body?: unknown): Promise<T> {
    this.calls.push({ bot, method, path: p, body: body as Record<string, unknown> });
    if (this.hang) return new Promise<T>(() => {});
    if (p.endsWith("/channels") && method === "GET") return CHANNELS as T;
    if (p.endsWith("/roles") && method === "GET") return ROLES as T;
    if (p === "/users/@me/channels") {
      if (this.dmFails) throw new DiscordError(403, "Cannot send messages to this user");
      return { id: "dm1" } as T;
    }
    if (method === "GET" && p.includes("/reactions/")) return (this.reactors[p.split("/messages/")[1]!.split("/")[0]!] ?? []) as T;
    if (method === "GET" && p.includes("/messages?limit")) return this.charla as T;
    if (method === "GET" && /\/messages\/\w+$/.test(p)) return { poll: this.poll } as T;
    if (method === "PATCH" && p.includes("/messages/")) return {} as T;
    return { id: `m${++this.n}` } as T;
  }
  editFails = false;
  followUps: unknown[] = [];
  hang = false;
  async editOriginal(_app: string, _token: string, body: unknown): Promise<void> {
    if (this.editFails) throw new DiscordError(404, "Unknown Webhook");
    this.edits.push(body);
  }
  async followUp(_app: string, _token: string, body: unknown): Promise<void> {
    this.followUps.push(body);
  }
  /** Publicaciones abiertas en un foro. */
  threads(channelKey: string) {
    return this.calls.filter((c) => c.method === "POST" && c.path === `/channels/${ch(channelKey)}/threads`);
  }
  posts(channelKey: string) {
    return this.calls.filter((c) => c.method === "POST" && c.path === `/channels/${ch(channelKey)}/messages`);
  }
}

const T0 = 1_800_000_000_000;

// Por defecto la votacion semanal queda lejos (no se mezcla con las otras pruebas).
function setup(
  rounds: RoundSettings = parseRoundSettings({ ...votesConfig, primera: "2100-01-01T00:00:00Z" }),
  honor: HonorSettings = parseHonorSettings({ ...votesConfig.honor, primera: "2100-01-01T00:00:00Z" }),
) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(path.join(ROOT, "worker/schema.sql"), "utf8"));
  let t = T0;
  const discord = new FakeDiscord();
  const w = new PapusWorker({
    sql: sqliteSql(db),
    discord,
    guildId: "g",
    ownerId: OWNER,
    cast: JSON.parse(readFileSync(path.join(ROOT, "worker/src/cast.json"), "utf8")) as { id: string; name: string }[],
    colors: { miku: 0x39c5bb, luka: 0xe285b2 },
    now: () => t,
    rng: seededRng(4),
    commandTimeoutMs: 50,
    rounds,
    honor,
  });
  return { w, db, discord, advance: (ms: number) => (t += ms) };
}

const opt = (name: string, value: string | number | boolean, type = 3): Option => ({ name, type, value });
const cmd = (name: string, user: string, roles: string[], options: Option[] = []): Interaction => ({
  type: 2,
  application_id: "app",
  token: "tok",
  data: { name, options },
  member: { user: { id: user }, roles },
});
const sub = (name: string, options: Option[]): Option[] => [{ name, type: 1, options }];
const content = (r: { content?: string }) => r.content ?? "";

describe("worker: interacciones", () => {
  it("PING y respuesta diferida privada que luego se edita", async () => {
    const { w, discord } = setup();
    expect(w.handle("miku", { type: 1, application_id: "a", token: "t" }).response).toEqual({ type: 1 });
    const h = w.handle("miku", cmd("pedido", "ana", []));
    expect(h.response).toEqual({ type: 5, data: { flags: 64 } });
    await h.work!();
    expect(JSON.stringify(discord.edits[0])).toContain("Eso solo lo usan GyroP y los admins");
  });

  it("verifica la firma Ed25519 de Discord", async () => {
    const { publicKey, privateKey } = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as unknown as {
      publicKey: webcrypto.CryptoKey;
      privateKey: webcrypto.CryptoKey;
    };
    const pub = Buffer.from(await crypto.subtle.exportKey("raw", publicKey)).toString("hex");
    const sig = Buffer.from(await crypto.subtle.sign("Ed25519", privateKey, new TextEncoder().encode("123" + '{"type":1}'))).toString("hex");
    expect(await verifySignature(pub, sig, "123", '{"type":1}')).toBe(true);
    expect(await verifySignature(pub, sig, "123", '{"type":2}')).toBe(false);
    expect(await verifySignature(pub, "zz", "123", '{"type":1}')).toBe(false);
  });
});

describe("worker: votaciones (Miku)", () => {
  it("abre una encuesta nativa, recuerda 12 h antes y anuncia el ganador al cerrar", async () => {
    const { w, discord, advance } = setup();
    await w.route("miku", cmd("votacion", OWNER, [], sub("abrir", [opt("opcion1", "Ievan Polkka"), opt("opcion2", "Rolling Girl"), opt("dias", 3, 4)])));
    const post = discord.posts("votaciones")[0]!;
    const poll = post.body!.poll as { duration: number; answers: unknown[]; allow_multiselect: boolean };
    expect(poll.duration).toBe(72);
    expect(poll.answers).toHaveLength(2);
    expect(poll.allow_multiselect).toBe(false);

    advance(61 * 3_600_000);
    await w.cron();
    expect(discord.posts("votaciones")).toHaveLength(2); // recordatorio
    await w.cron();
    expect(discord.posts("votaciones")).toHaveLength(2); // solo una vez

    advance(12 * 3_600_000);
    discord.poll = {
      answers: [
        { answer_id: 1, poll_media: { text: "Ievan Polkka" } },
        { answer_id: 2, poll_media: { text: "Rolling Girl" } },
      ],
      results: { is_finalized: true, answer_counts: [{ id: 1, count: 3 }, { id: 2, count: 7 }] },
    };
    await w.cron();
    const last = discord.posts("votaciones").at(-1)!;
    expect(JSON.stringify(last.body)).toContain("Rolling Girl");
    await w.cron();
    expect(discord.posts("votaciones")).toHaveLength(3); // no se anuncia dos veces
  });

  it("el aviso de la votación y el último aviso mencionan solo a los niveles que ven el canal, nunca a @everyone", async () => {
    const { w, discord, advance } = setup();
    await w.route("miku", cmd("votacion", OWNER, [], sub("abrir", [opt("opcion1", "A"), opt("opcion2", "B"), opt("dias", 3, 4)])));
    advance(61 * 3_600_000);
    await w.cron();
    const tiers = ["r-puerro", "r-atun", "r-baguette", "r-celular", "r-tb"];
    for (const post of discord.posts("votaciones")) {
      expect(post.body!.allowed_mentions).toEqual({ parse: [], roles: tiers });
      expect(String(post.body!.content)).toMatch(/^<@&r-puerro> <@&r-atun> <@&r-baguette> <@&r-celular> <@&r-tb>\n/);
    }
  });

  it("audienceOf: nivel y superiores, el rol del canal o nadie (canales públicos y de staff)", () => {
    expect(audienceOf("votaciones")).toEqual(["puerro", "atun", "baguette", "celular", "triplebaka"]);
    expect(audienceOf("adelantos")).toEqual(["baguette", "celular", "triplebaka"]);
    expect(audienceOf("votacion-de-honor")).toEqual(["papudehonor"]);
    for (const publico of ["general", "anuncios", "vitrina", "puerro", "moderacion", "no-existe"]) expect(audienceOf(publico)).toEqual([]);
  });

  it("safeMentions: nunca @everyone, @here ni roles por texto; solo los usuarios y roles nombrados", () => {
    expect(safeMentions({ content: "@everyone hola" })).toEqual({ content: "@everyone hola", allowed_mentions: { parse: ["users"] } });
    expect(safeMentions({ content: "x", allowed_mentions: { parse: ["everyone", "roles", "users"] } })).toEqual({ content: "x", allowed_mentions: { parse: ["users"] } });
    expect(safeMentions({ content: "x", allowed_mentions: { parse: [], roles: ["r1"] } })).toEqual({ content: "x", allowed_mentions: { parse: [], roles: ["r1"] } });
    expect(safeMentions({ name: "rol" })).toEqual({ name: "rol" }); // no es un mensaje
    expect(safeMentions(undefined)).toBeUndefined();
  });

  it("ningún envío de los bots pide @everyone, @here ni todos los roles", () => {
    for (const f of ["src/discord/app.ts", "worker/src/app.ts", "scripts/post-guides.ts"]) {
      const src = readFileSync(path.join(ROOT, f), "utf8");
      expect(src).not.toMatch(/parse:\s*\[[^\]]*["'](everyone|roles)["']/);
    }
    expect(SAFE_MENTIONS.parse).toEqual(["users"]);
  });

  it("cerrar antes de tiempo expira la encuesta", async () => {
    const { w, discord } = setup();
    await w.route("miku", cmd("votacion", OWNER, [], sub("abrir", [opt("opcion1", "A"), opt("opcion2", "B"), opt("canal", "propuestas-de-temas")])));
    await w.route("miku", cmd("votacion", OWNER, [], sub("cerrar", [opt("canal", "propuestas-de-temas")])));
    expect(discord.calls.some((c) => c.path.endsWith("/expire"))).toBe(true);
  });

  it("pollWinner: ganador, empate y sin votos", () => {
    const answers = [
      { answer_id: 1, poll_media: { text: "A" } },
      { answer_id: 2, poll_media: { text: "B" } },
    ];
    expect(pollWinner({ answers, results: { is_finalized: true, answer_counts: [{ id: 1, count: 2 }] } })).toEqual(["A"]);
    expect(pollWinner({ answers, results: { is_finalized: true, answer_counts: [{ id: 1, count: 2 }, { id: 2, count: 2 }] } })).toEqual(["A", "B"]);
    expect(pollWinner({ answers, results: { is_finalized: true, answer_counts: [] } })).toEqual([]);
  });
});

describe("worker: votación semanal (Miku)", () => {
  const DAY = 86_400_000;
  const results = (counts: Record<string, number>) => {
    const answers = Object.keys(counts).map((text, i) => ({ answer_id: i + 1, poll_media: { text } }));
    return { answers, results: { is_finalized: true, answer_counts: answers.map((a) => ({ id: a.answer_id, count: counts[a.poll_media.text]! })) } };
  };
  const lastPoll = (discord: FakeDiscord) =>
    (discord.posts("votaciones").filter((c) => c.body?.poll).at(-1)!.body!.poll as { answers: { poll_media: { text: string } }[] }).answers.map((a) => a.poll_media.text);
  const weekly = () => setup(parseRoundSettings({ ...votesConfig, primera: new Date(T0 + DAY).toISOString() }));

  it("se abre sola con la semilla; el 2.º lugar vuelve con 2 nuevos", async () => {
    const { w, discord, advance } = weekly();
    await w.cron();
    expect(discord.posts("votaciones")).toHaveLength(0); // aún no toca
    advance(DAY);
    await w.cron();
    expect(lastPoll(discord)).toEqual(["Video de Kafu", "Video de Ruko", "Video de Momo"]);
    expect(discord.posts("vitrina")).toHaveLength(0); // #vitrina está en el Archivo (13 nov. 2026): ya no se avisa ahí
    await w.route("miku", cmd("votacion", OWNER, [], sub("candidato", [opt("nombre", "Video de Teto | Video de Neru")])));

    advance(3 * DAY);
    discord.poll = results({ "Video de Kafu": 2, "Video de Ruko": 9, "Video de Momo": 4 });
    await w.cron();
    const announce = JSON.stringify(discord.posts("votaciones").at(-1)!.body);
    expect(announce).toContain("Video de Ruko");
    expect(announce).toContain("Video de Momo** quedó en segundo lugar");
    expect(discord.posts("vitrina")).toHaveLength(0);

    advance(3 * DAY); // 6 días: todavía no
    await w.cron();
    expect(discord.posts("votaciones").filter((c) => c.body?.poll)).toHaveLength(1);
    advance(DAY);
    await w.cron();
    expect(lastPoll(discord)).toEqual(["Video de Momo", "Video de Teto", "Video de Neru"]);
    const list = JSON.stringify(await w.route("miku", cmd("votacion", OWNER, [], sub("candidatos", []))));
    expect(list).toContain("Video de Ruko");
    expect(list).toContain("faltan **2** candidatos"); // la ronda abierta usó a los dos en espera
  });

  it("empate por el primer lugar: GyroP decide y el otro empatado sigue", async () => {
    const { w, discord, advance } = weekly();
    advance(DAY);
    await w.cron();
    advance(3 * DAY);
    discord.poll = results({ "Video de Kafu": 5, "Video de Ruko": 5, "Video de Momo": 1 });
    await w.cron();
    expect(JSON.stringify(discord.posts("votaciones").at(-1)!.body)).toContain("empate");
    expect(JSON.stringify(discord.posts("registro-bots").at(-1)!.body)).toContain("/votacion desempate");
    await expect(w.route("miku", cmd("votacion", OWNER, [], sub("semanal", [])))).rejects.toThrow(/desempate/);
    await expect(w.route("miku", cmd("votacion", OWNER, [], sub("desempate", [opt("opcion", "Video de Momo")])))).rejects.toThrow(/Elige una de/);
    await w.route("miku", cmd("votacion", OWNER, [], sub("desempate", [opt("opcion", "video de ruko")])));
    expect(JSON.stringify(discord.posts("votaciones").at(-1)!.body)).toContain("Video de Kafu** quedó en segundo lugar");
  });

  it("si faltan candidatos no abre y avisa a GyroP una vez al día", async () => {
    const { w, discord, advance } = weekly();
    await w.route("miku", cmd("votacion", OWNER, [], sub("quitar", [opt("nombre", "Video de Momo")])));
    advance(DAY);
    await w.cron();
    await w.cron();
    expect(discord.posts("votaciones")).toHaveLength(0);
    expect(discord.posts("registro-bots")).toHaveLength(1);
    expect(JSON.stringify(discord.posts("registro-bots")[0]!.body)).toContain("Faltan 1 candidatos");
  });

  it("rankRound: el segundo lugar empatado lo gana el más antiguo", () => {
    expect(rankRound(["A", "B", "C"], { A: 1, B: 4, C: 1 })).toEqual({ winner: "B", tied: [], second: "A" });
    expect(rankRound(["A", "B", "C"], { A: 0, B: 0, C: 0 })).toEqual({ winner: null, tied: ["A", "B", "C"], second: null });
    expect(resolveTie(["A", "B", "C"], { A: 3, B: 3, C: 1 }, "B")).toEqual({ winner: "B", tied: [], second: "A" });
  });
});

describe("worker: votación de los Papus de honor", () => {
  const DAY = 86_400_000;
  const honorSetup = () =>
    setup(undefined, parseHonorSettings({ ...votesConfig.honor, primera: new Date(T0 + DAY).toISOString() }));
  const at = (h: number) => new Date(T0 - h * 3_600_000).toISOString();
  const msg = (id: string, author: string, content: string, likes: number, hoursAgo = 2, bot = false) => ({
    id,
    content,
    timestamp: at(hoursAgo),
    author: { id: author, bot },
    reactions: likes ? [{ emoji: { name: "👍" }, count: likes }] : [],
  });
  const polls = (d: FakeDiscord) => d.posts("votacion-de-honor").filter((c) => c.body?.poll);
  const options = (d: FakeDiscord) => (polls(d).at(-1)!.body!.poll as { answers: { poll_media: { text: string } }[] }).answers.map((a) => a.poll_media.text);

  it("cada 2 semanas: videos listos + las 2 ideas con más 👍 (sin contar al autor ni a bots)", async () => {
    const { w, discord, advance } = honorSetup();
    await w.route("miku", cmd("votacion", OWNER, [], sub("listo", [opt("nombre", "Video de KAFU | Video de Haku")])));
    discord.charla = [
      msg("m1", "ana", "**Video de Gumi** porque canta Matryoshka", 3),
      msg("m2", "bob", "Saga del mal parte 2 https://vocadb.net/x", 2),
      msg("m3", "carl", "solo me di like yo", 1),
      msg("m4", "dani", "idea viejísima", 5, 24 * 30),
      msg("m5", "bot1", "soy un bot", 4, 2, true),
    ];
    discord.reactors = {
      m1: [{ id: "ana" }, { id: "bob" }, { id: "carl" }], // 2 que cuentan
      m2: [{ id: "ana" }, { id: "x", bot: true }], // 1 que cuenta
      m3: [{ id: "carl" }], // solo el autor: no cuenta
    };
    advance(DAY);
    await w.cron();
    expect(options(discord)).toEqual(["Video de KAFU", "Video de Haku", "Video de Gumi porque canta Matryoshka", "Saga del mal parte 2"]);
    const credit = discord.posts("votacion-de-honor").find((c) => JSON.stringify(c.body).includes("ideas de la charla"))!;
    expect(credit.body!.allowed_mentions).toEqual({ users: ["ana", "bob"] });

    // Cierre: gana un video listo; el otro vuelve a la lista. Las ideas usadas no se repiten.
    advance(3 * DAY);
    const answers = options(discord).map((text, i) => ({ answer_id: i + 1, poll_media: { text } }));
    discord.poll = { answers, results: { is_finalized: true, answer_counts: [{ id: 1, count: 4 }, { id: 3, count: 2 }] } };
    await w.cron();
    expect(JSON.stringify(discord.posts("votacion-de-honor").at(-1)!.body)).toContain("Video de KAFU");
    // Ronda siguiente (cada 2 semanas): las ideas ya se usaron y solo queda Haku → no alcanza, avisa a GyroP.
    advance(10 * DAY);
    await w.cron();
    expect(polls(discord)).toHaveLength(1); // a los 13 días todavía no toca
    advance(1 * DAY);
    await w.cron();
    expect(polls(discord)).toHaveLength(1);
    expect(JSON.stringify(discord.posts("registro-bots").at(-1)!.body)).toContain("Hay 1 opción");
    // Con una idea nueva apoyada, sí abre.
    discord.charla = [msg("m6", "eva", "Especial de Teto SV", 1, -5 * 24)];
    discord.reactors = { m6: [{ id: "bob" }] };
    await w.route("miku", cmd("votacion", OWNER, [], sub("honor", [])));
    expect(options(discord)).toEqual(["Video de Haku", "Especial de Teto SV"]);
  });

  it("si no hay al menos 2 opciones, no abre y avisa a GyroP una vez al día", async () => {
    const { w, discord, advance } = honorSetup();
    await w.route("miku", cmd("votacion", OWNER, [], sub("listo", [opt("nombre", "Video de KAFU")])));
    advance(DAY);
    await w.cron();
    await w.cron();
    expect(polls(discord)).toHaveLength(0);
    const warn = discord.posts("registro-bots").filter((c) => JSON.stringify(c.body).includes("votación de honor"));
    expect(warn).toHaveLength(1);
  });

  it("ideaText y pickIdeas", () => {
    expect(ideaText("**Saga del mal** <@123> https://x.com\notra línea")).toBe("Saga del mal");
    expect(ideaText("a".repeat(80))).toHaveLength(55);
    const i = (id: string, likes: number, createdAt: number, text = id) => ({ id, authorId: "a", text, likes, createdAt });
    expect(pickIdeas([i("b", 2, 2), i("a", 2, 1), i("c", 5, 3), i("d", 0, 0)], 2).map((x) => x.id)).toEqual(["c", "a"]);
    expect(pickIdeas([i("x", 3, 1, "Gumi"), i("y", 2, 2, "gumi")], 2).map((x) => x.id)).toEqual(["x"]);
  });
});

describe("worker: color del nombre (menú de Miku)", () => {
  const menu = (user: string, roles: string[], value: string): Interaction => ({
    type: 3,
    application_id: "app",
    token: "tok",
    data: { custom_id: "papu_color", values: [value] },
    member: { user: { id: user }, roles },
  });

  it("el menú responde en privado y deja un solo color", async () => {
    const { w, discord } = setup();
    const h = w.handle("miku", menu("ana", ["r-kaito"], "gumi"));
    expect(h.response).toEqual({ type: 5, data: { flags: 64 } });
    await h.work!();
    expect(JSON.stringify(discord.edits[0])).toContain("**Gumi**");
    expect(discord.calls.some((c) => c.method === "DELETE" && c.path === "/guilds/g/members/ana/roles/r-kaito")).toBe(true);
    expect(discord.calls.some((c) => c.method === "PUT" && c.path === "/guilds/g/members/ana/roles/r-gumi")).toBe(true);
    // Nunca el rol del bot que se llama igual (Discord no deja darlo y el color fallaba).
    expect(discord.calls.some((c) => c.path.includes("/roles/bot-"))).toBe(false);
  });

  it("sin color quita el color; con nivel también se ve el elegido (sin aviso)", async () => {
    const { w, discord } = setup();
    expect(content(await w.route("miku", menu("ana", ["r-gumi"], "ninguno")))).toContain("color de siempre");
    expect(discord.calls.some((c) => c.method === "DELETE" && c.path.endsWith("/roles/r-gumi"))).toBe(true);
    expect(content(await w.route("miku", menu("ana", ["r-puerro"], "kaito")))).not.toContain("nivel");
  });

  it("el menú de países deja un solo país, sin tocar el color", async () => {
    const { w, discord } = setup();
    const pais = (roles: string[], value: string): Interaction => ({ ...menu("ana", roles, value), data: { custom_id: "papu_pais", values: [value] } });
    const h = w.handle("miku", pais(["r-cl", "r-gumi"], "mexico"));
    expect(h.response).toEqual({ type: 5, data: { flags: 64 } });
    await h.work!();
    expect(JSON.stringify(discord.edits[0])).toContain("**🇲🇽 México**");
    expect(discord.calls.some((c) => c.method === "DELETE" && c.path.endsWith("/roles/r-cl"))).toBe(true);
    expect(discord.calls.some((c) => c.method === "PUT" && c.path.endsWith("/roles/r-mx"))).toBe(true);
    expect(discord.calls.some((c) => c.path.endsWith("/roles/r-gumi"))).toBe(false);
    expect(content(await w.route("miku", pais(["r-mx"], "ninguno")))).toContain("quité el país");
    expect(discord.calls.some((c) => c.method === "DELETE" && c.path.endsWith("/roles/r-mx"))).toBe(true);
  });
});

describe("worker: pronombres y género (#tus-roles)", () => {
  const pick = (user: string, roles: string[], custom_id: string, value: string): Interaction => ({
    type: 3,
    application_id: "app",
    token: "tok",
    data: { custom_id, values: [value] },
    member: { user: { id: user }, roles },
  });
  const write = (user: string, roles: string[], tipo: string, value: string): Interaction => ({
    type: 5,
    application_id: "app",
    token: "tok",
    data: { custom_id: `papu_identidad_modal:${tipo}`, components: [{ components: [{ custom_id: "texto", value }] }] },
    member: { user: { id: user }, roles },
  });
  const created = (discord: FakeDiscord) => discord.calls.filter((c) => c.method === "POST" && c.path === "/guilds/g/roles");

  it("«Escribir» abre la ventanita al tiro; elegir responde en privado", () => {
    const { w } = setup();
    const modal = w.handle("miku", pick("ana", [], "papu_pronombres", "escribir"));
    expect(modal.response).toMatchObject({ type: 9, data: { custom_id: "papu_identidad_modal:pronombres" } });
    expect(modal.work).toBeUndefined();
    expect(w.handle("miku", pick("ana", [], "papu_genero", "mujer")).response).toEqual({ type: 5, data: { flags: 64 } });
    expect(w.handle("miku", write("ana", [], "genero", "x")).response).toEqual({ type: 5, data: { flags: 64 } });
  });

  it("crea el rol solo decorativo (sin permisos, color, separación ni mención) y lo reutiliza", async () => {
    const { w, discord } = setup();
    expect(content(await w.route("miku", pick("ana", [], "papu_pronombres", "elle")))).toContain("**Pronombres: elle**");
    const [c] = created(discord);
    expect(c!.body).toEqual({ name: "Pronombres: elle", permissions: "0", color: 0, hoist: false, mentionable: false });
    const id = discord.calls.find((x) => x.method === "PUT")!.path.split("/").at(-1)!;
    // El rol nuevo existe en el servidor: otro Papu que elige lo mismo recibe el mismo rol, sin crear otro.
    ROLES.push({ id, name: "Pronombres: elle" });
    try {
      await w.route("miku", write("beto", [], "pronombres", " ELLE "));
      expect(created(discord)).toHaveLength(1);
      expect(discord.calls.some((x) => x.method === "PUT" && x.path === `/guilds/g/members/beto/roles/${id}`)).toBe(true);
    } finally {
      ROLES.pop();
    }
  });

  it("cambiar o quitar borra el rol escrito cuando nadie más lo tiene; nunca toca otros roles", async () => {
    const { w, discord, db } = setup();
    await w.route("miku", write("ana", [], "genero", "Demigénero"));
    const escrito = db.prepare("SELECT role_id FROM identidad_roles WHERE clave = 'demigenero'").get() as { role_id: string };
    ROLES.push({ id: escrito.role_id, name: "Género: Demigénero" });
    try {
      expect(content(await w.route("miku", pick("ana", [escrito.role_id, "r-gumi"], "papu_genero", "mujer")))).toContain("**Género: Mujer**");
      expect(discord.calls.some((x) => x.method === "DELETE" && x.path === `/guilds/g/members/ana/roles/${escrito.role_id}`)).toBe(true);
      expect(discord.calls.some((x) => x.method === "DELETE" && x.path === `/guilds/g/roles/${escrito.role_id}`)).toBe(true);
      // El de la lista se queda aunque nadie lo tenga.
      const mujer = (db.prepare("SELECT role_id FROM identidad_roles WHERE clave = 'mujer'").get() as { role_id: string }).role_id;
      expect(content(await w.route("miku", pick("ana", [mujer], "papu_genero", "quitar")))).toContain("quité tu género");
      expect(discord.calls.some((x) => x.method === "DELETE" && x.path === `/guilds/g/roles/${mujer}`)).toBe(false);
      expect(discord.calls.some((x) => x.path.includes("r-gumi"))).toBe(false);
    } finally {
      ROLES.pop();
    }
  });

  it("rechaza en privado lo ofensivo o de burla, sin crear roles", async () => {
    const { w, discord } = setup();
    const h = w.handle("miku", write("ana", [], "genero", "helicóptero de combate"));
    await h.work!();
    expect(JSON.stringify(discord.edits[0])).toContain("No puedo usar ese texto");
    expect(created(discord)).toHaveLength(0);
    expect(discord.calls.some((c) => c.method === "PUT")).toBe(false);
  });
});

describe("worker: estrenos y noticias (Miku)", () => {
  it("estreno con enlace: una publicación del foro #novedades (#anuncios y #calendario se archivaron el 13 nov. 2026)", async () => {
    const { w, db, discord } = setup();
    await expect(w.route("miku", cmd("calendario", OWNER, [], [opt("texto", "Lun 20: Teto")]))).rejects.toThrow(/no existe/);
    await w.route("miku", cmd("estreno", OWNER, [], [opt("titulo", "Triple Baka"), opt("enlace", "https://youtu.be/x")]));
    const [p] = discord.threads("novedades");
    expect(p!.bot).toBe("miku");
    expect(p!.body).toMatchObject({ name: "🎬 Estreno: Triple Baka", applied_tags: ["t-estreno"] });
    expect(JSON.stringify(p!.body)).toContain("https://youtu.be/x");
    expect(discord.posts("anuncios")).toHaveLength(0);
    expect(discord.posts("novedades-antiguas")).toHaveLength(0);
    // #novedades es público: sin mención masiva.
    expect((p!.body!.message as { allowed_mentions: unknown }).allowed_mentions).toEqual({ parse: [], roles: [] });
    // Queda registrado para la hora feliz de XP que abre el bot del PC.
    expect(db.prepare("SELECT titulo, at FROM estrenos").all()).toEqual([{ titulo: "Triple Baka", at: T0 }]);
    await expect(w.route("miku", cmd("estreno", OWNER, [], [opt("titulo", "X"), opt("enlace", "no-es-enlace")]))).rejects.toThrow(/http/);
    expect(splitLines("a | b")).toBe("• a\n• b");
  });

  it("noticia: publicación con la primera línea de título y la etiqueta Noticia", async () => {
    const { w, discord } = setup();
    await w.route("miku", cmd("noticia", OWNER, [], [opt("texto", "**Miku** cumple años el 31 de agosto\nhttps://ejemplo.com")]));
    const [p] = discord.threads("novedades");
    expect(p!.body).toMatchObject({ name: "📰 Miku cumple años el 31 de agosto", applied_tags: ["t-noticia"] });
    expect(JSON.stringify(p!.body)).toContain("https://ejemplo.com");
  });
});

describe("worker: tope de tiempo de los comandos", () => {
  it("si el comando se demora, responde igual con un aviso (nunca queda pensando)", async () => {
    const { w, discord } = setup();
    discord.hang = true; // Discord no responde la consulta de roles
    // El menú de colores consulta los roles del servidor.
    await w.handle("miku", { type: 3, application_id: "app", token: "tok", data: { custom_id: "papu_color", values: ["teto"] }, member: { user: { id: "ana" }, roles: [] } }).work!();
    expect(JSON.stringify(discord.edits[0])).toContain("tardando más de lo normal");
  });

  it("si no se puede editar la respuesta, manda un mensaje privado aparte", async () => {
    const { w, discord } = setup();
    discord.editFails = true;
    await w.handle("miku", cmd("pedido", "ana", [])).work!();
    expect(JSON.stringify(discord.followUps[0])).toContain("Eso solo lo usan GyroP y los admins");
    expect(JSON.stringify(discord.followUps[0])).toContain('"flags":64');
  });
});

describe("worker: editar la respuesta diferida", () => {
  it("reintenta si Discord aún no registró la respuesta (Unknown Webhook)", async () => {
    const { restApi } = await import("../worker/src/discord");
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return calls < 3 ? new Response('{"message":"Unknown Webhook","code":10015}', { status: 404 }) : new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    await restApi({ miku: "a", luka: "b" }, fetchFn).editOriginal("app", "tok", { content: "hola" });
    expect(calls).toBe(3);
  });
});

describe("worker: cumpleaños (#tus-roles, 18 nov. 2026)", () => {
  const boton = (user: string, custom_id: string): Interaction => ({ type: 3, application_id: "app", token: "tok", data: { custom_id }, member: { user: { id: user }, roles: [] } });
  const ventana = (user: string, dia: string, mes: string): Interaction => ({
    type: 5,
    application_id: "app",
    token: "tok",
    data: { custom_id: "papu_cumple_modal", components: [{ components: [{ custom_id: "dia", value: dia }] }, { components: [{ custom_id: "mes", value: mes }] }] },
    member: { user: { id: user }, roles: [] },
  });

  it("el botón abre la ventanita al tiro; confirmar edita el mismo mensaje", () => {
    const { w } = setup();
    expect(w.handle("miku", boton("ana", "papu_cumple")).response).toMatchObject({ type: 9, data: { custom_id: "papu_cumple_modal" } });
    expect(w.handle("miku", ventana("ana", "12", "3")).response).toEqual({ type: 5, data: { flags: 64 } });
    expect(w.handle("miku", boton("ana", "papu_cumple_ok:03-12")).response).toEqual({ type: 6 });
  });

  it("pide confirmar, guarda solo día y mes y después no se puede cambiar", async () => {
    const { w, db } = setup();
    const r = await w.route("miku", ventana("ana", "12", "marzo"));
    expect(r.content).toContain("12 de marzo");
    expect(JSON.stringify(r.components)).toContain("papu_cumple_ok:03-12");
    expect(db.prepare("SELECT COUNT(*) AS n FROM cumpleanos").get()).toEqual({ n: 0 });
    expect((await w.route("miku", boton("ana", "papu_cumple_ok:03-12"))).content).toContain("Listo");
    expect(db.prepare("SELECT dia, mes FROM cumpleanos WHERE papu_id = 'ana'").get()).toEqual({ dia: 12, mes: 3 });
    expect((await w.route("miku", ventana("ana", "1", "1"))).content).toContain("No se puede cambiar");
    expect((await w.route("miku", boton("ana", "papu_cumple_ok:01-01"))).content).toContain("No se puede cambiar");
    expect(db.prepare("SELECT dia, mes FROM cumpleanos WHERE papu_id = 'ana'").get()).toEqual({ dia: 12, mes: 3 });
    await expect(w.route("miku", ventana("beto", "31", "4"))).rejects.toThrow(/no existe/);
    expect((await w.route("miku", boton("beto", "papu_cumple_no"))).content).toContain("no guardé");
  });
});
