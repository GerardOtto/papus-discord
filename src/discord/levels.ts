// Niveles en Discord (PLAN §niveles): XP de mensajes y voz, avisos de Teto, rol de honor, nivel en el apodo (si el
// Papu lo activa), tarjeta /nivel y su personalizacion /tarjeta, ranking (/ranking y /publicar-ranking) y eventos de XP
// (/evento, y los fijos que anuncia Miku).
// Las reglas viven en src/levels/; aqui solo se habla con Discord. Los avisos son frases fijas (regla 4).
import { existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type Guild,
  type GuildMember,
  type PartialGuildMember,
  type SendableChannels,
} from "discord.js";
import { BOT_IDS, type BotId } from "../config";
import { kvGet, kvSet, type Db } from "../db/database";
import { logError, type LogFn } from "../log";
import { renderCard, renderCardAny, type CardData, type CardEquip } from "../levels/card";
import { avatarConCache, conCache } from "../levels/card-cache";
import { podiumBots, renderRanking, renderRankingTablero, renderTriviaRanking, RANKING_TOP, type RankingRow, type SidePanel, type SideRow, type TableroColumna } from "../levels/ranking";
import { cambioDePuesto, conPuestos, EdicionesRanking } from "../levels/ediciones";
import type { Dificultad } from "../trivia/rules";

const fmtN = (n: number) => new Intl.NumberFormat("es-CL").format(n);
import { activeEvents, eventEnd, nickWithLevel, prestigeMark, stripNickTag } from "../levels/rules";
import { renderPrestigioBanner, type PremioPrestigio } from "../levels/prestigio";
import type { LevelChange, LevelService, Standing } from "../levels/service";
import type { RuleSet } from "../moderation/rules";
import type { Phrases } from "../phrases/catalog";
import type { Quota } from "../quota/quota";
import type { MarcoMembresia } from "../membresias/marco";
import { dayKey } from "../time";
import { avisoPing } from "./avisos";
import { CHANNELS, channelKey, findTextChannel } from "./channels";

const ASSETS = path.resolve(import.meta.dirname, "../../assets/bots");
/** Ranking automático de cada día: canal y hora (de la zona de la cuota, Chile). */
const RANKING_CANAL = "ranking";
const RANKING_HORA = 12;
const RANKING_DAY_KEY = "niveles:ranking_diario";

export interface LevelsDiscordDeps {
  levels: LevelService;
  quota: Quota;
  phrases: Phrases;
  rules: RuleSet;
  db: Db;
  owners: ReadonlySet<string>;
  /** GyroP o un Mod: aprueban o rechazan los fondos de tarjeta. Sin esto, solo GyroP. */
  isStaff?: (userId: string) => Promise<boolean>;
  teto: Client;
  timeZone: string;
  /** Carpeta de datos (data/): aqui se guardan los fondos propios de las tarjetas (data/tarjetas/). */
  dataDir: string;
  /** Color por defecto de la tarjeta (el de Teto). */
  defaultAccent: string;
  /** Color de cada Vocaloid "#RRGGBB" (luces del podio del ranking). */
  botColors: Record<BotId, string>;
  guild: () => Guild;
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  grantRole: (userId: string, roleName: string, reason: string) => Promise<void>;
  report: (text: string) => Promise<void>;
  modChannel: () => Promise<SendableChannels | null>;
  /** Objetos de las Shaulitas equipados (src/coins/; sin tienda, la tarjeta de siempre). */
  equipment?: (userId: string) => Promise<CardEquip>;
  /** Subio de nivel: bono de Shaulitas (src/coins/). */
  onLevelUp?: (change: LevelChange) => void;
  /** Remuneración del parche del rendimiento (23 nov. 2026): niveles que subió antes del recalculo. */
  remunerar?: (userId: string, niveles: number) => void;
  /** Membresía de Ko-fi según sus roles: la cinta de su nivel en la tarjeta (PLAN §2). */
  membresia?: (roleNames: string[]) => MarcoMembresia | undefined;
  /** Premio por prestigiar (PLAN §2): lo entrega y dice qué fue (null sin tienda). */
  premioPrestigio?: (userId: string, stars: number) => PremioPrestigio | null;
  /** Quién patrocina el ranking de hoy: su tarjeta va al pie (membresías Baguette y más, por turnos; null = nadie). */
  presentador?: () => Promise<string | null>;
  /** Datos de los otros rankings (23 nov. 2026): Shaulitas, colección y aciertos de la trivia por dificultad. */
  rankings?: {
    monedas?: () => { userId: string; n: number }[];
    coleccion?: () => { userId: string; n: number; total: number }[];
    trivia?: (level: Dificultad) => { userId: string; n: number }[];
  };
  /** Justo después del ranking diario en #ranking: el desafío de los 7 pecados (src/pecados/). */
  despuesDelRanking?: (channelId: string, day: string) => Promise<void>;
  log: LogFn;
}

/** La tarjeta como archivo: nivel.gif si se mueve (objetos animados), si no nivel.png. */
export function cardFile(card: { data: Buffer; gif: boolean }): AttachmentBuilder {
  return new AttachmentBuilder(card.data, { name: card.gif ? "nivel.gif" : "nivel.png" });
}

/** Donde paso lo que hizo subir (el mensaje), para avisar ahi mismo. Sin canal: #general. */
export interface LevelContext {
  channelId?: string;
  messageId?: string;
}

export class LevelsDiscord {
  private nickWarned = false;
  private rankingWarned = false;

  /** Ediciones del ranking diario: con ellas se calcula cuánto subió o bajó cada Papu desde ayer (28 nov. 2026). */
  private readonly ediciones: EdicionesRanking;

  constructor(private readonly d: LevelsDiscordDeps) {
    this.ediciones = new EdicionesRanking(d.db);
  }

  private get settings() {
    return this.d.levels.settings;
  }

  // ───────────────────────── XP ─────────────────────────

  /** Mensaje ya revisado por Neru. Devuelve la XP base (para doblarla si un Vocaloid contesta). */
  async onMessage(userId: string, text: string, ctx: LevelContext): Promise<number> {
    const { base, change } = this.d.levels.onMessage(userId, text);
    // El aviso (con la tarjeta) va aparte: no retrasa la respuesta de los Vocaloids.
    if (change) void this.handle(change, ctx).catch((e) => logError("aviso de nivel", e));
    return base;
  }

  async onBotReply(userId: string, base: number, ctx: LevelContext): Promise<void> {
    const change = this.d.levels.onBotReply(userId, base);
    if (change) await this.handle(change, ctx);
  }

  /** Cada minuto: XP a quienes estan en voz con otros Papus (sin bots, sin ensordecidos, fuera del canal AFK; silenciados, menos). */
  async voiceTick(isBot: (userId: string) => boolean): Promise<void> {
    const guild = this.d.guild();
    const byChannel = new Map<string, { id: string; muted: boolean }[]>();
    for (const vs of guild.voiceStates.cache.values()) {
      if (!vs.channelId || vs.channelId === guild.afkChannelId) continue;
      if (vs.member?.user.bot || isBot(vs.id) || vs.selfDeaf || vs.serverDeaf) continue;
      byChannel.set(vs.channelId, [...(byChannel.get(vs.channelId) ?? []), { id: vs.id, muted: !!(vs.selfMute || vs.serverMute) }]);
    }
    for (const change of this.d.levels.onVoiceMinute([...byChannel.values()])) await this.handle(change, {});
  }

  /** Recalculo único del rendimiento del día (23 nov. 2026): baja a quienes subieron de más hoy y corrige su apodo. */
  async recalcularRendimiento(): Promise<void> {
    const { changes, subidos } = this.d.levels.recalcularRendimiento();
    // Remuneración de GyroP: Shaulitas por cada nivel que subió desde el 23 nov. hasta el parche.
    for (const [userId, n] of Object.entries(subidos)) {
      try {
        this.d.remunerar?.(userId, n);
      } catch (e) {
        logError("remuneración del rendimiento", e);
      }
    }
    for (const c of changes) await this.handle(c, {}).catch((e) => logError("apodo con nivel", e));
    if (changes.length) this.d.log(`📉 Rendimiento del día: ${changes.length} Papus recalculados (${changes.map((c) => `${c.from}→${c.to}`).join(", ")})`);
  }

  /** Machetazo de Neru: pierde la XP del dia (y el apodo se corrige si bajo de nivel). Devuelve cuanta, para el perdon. */
  onStrike(userId: string, at = Date.now()): { day: string; xp: number } {
    const { day, xp, change } = this.d.levels.onStrike(userId, at);
    if (change) void this.syncNick(userId).catch((e) => logError("apodo con nivel", e));
    return { day, xp };
  }

  /**
   * Perdon de GyroP: vuelve la XP que quitaron los machetazos. Sin anuncio de Teto ni bono de monedas por subir: solo
   * recupera lo que ya tenia (el apodo se corrige).
   */
  async onForgive(userId: string, taken: { day: string; xp: number }[]): Promise<number> {
    const before = this.d.levels.store.get(userId).xp;
    const change = this.d.levels.onForgive(userId, taken);
    if (change) await this.syncNick(userId).catch((e) => logError("apodo con nivel", e));
    return this.d.levels.store.get(userId).xp - before;
  }

  /** Anuncia y aplica un cambio de nivel: rol de honor, apodo y frase de Teto (o 🆙 en el mensaje). */
  async handle(change: LevelChange, ctx: LevelContext, opts: { quiet?: boolean; sinBono?: boolean } = {}): Promise<void> {
    // sinBono: subida por un intercambio (src/intercambios/). Sin monedas por subir: si no, bajar y volver a subir con
    // XP cambiada daría monedas cada vez.
    if (change.to > change.from && !opts.sinBono) {
      try {
        this.d.onLevelUp?.(change);
      } catch (e) {
        logError("monedas por nivel", e);
      }
    }
    await this.syncNick(change.userId).catch((e) => logError("apodo con nivel", e));
    if (change.to < change.from) return;
    // GyroP sube de nivel solo para verlo: sin rol de honor ni aviso de "Papu de honor". Discord no deja que un bot
    // le cambie el apodo al dueño del servidor, asi que Teto le avisa cada subida en #registro-bots (pedido de GyroP).
    if (this.d.owners.has(change.userId)) {
      change = { ...change, honor: false };
      await this.d.report(`🆙 GyroP subió al nivel ${change.to}${change.rankUp ? ` (rango nuevo: ${change.rankUp})` : ""}.`).catch(() => {});
    }
    // Ya era de honor (del nivel 25, antes del cambio al 40, o dado a mano): no se le anuncia otra vez.
    if (change.honor && (await this.hasHonorRole(change.userId))) change = { ...change, honor: false };
    if (change.honor) {
      await this.d.grantRole(change.userId, this.settings.honor.rol, `Nivel ${this.settings.honor.nivel}: Papu de honor`).catch((e) => logError("rol de honor", e));
    }
    // Subida por una boda (src/discord/bodas.ts): el banner ya lo celebra, sin frase de Teto.
    if (opts.quiet) return;
    const papu = `<@${change.userId}>`;
    const group = change.max ? "nivel_maximo" : change.honor ? "papu_de_honor" : change.rankUp ? "sube_rango" : null;
    if (!group) {
      // Subida comun: solo una reaccion de Teto en el mensaje (asi los canales no se llenan de avisos).
      if (ctx.channelId && ctx.messageId) {
        const ch = await this.d.sendable("teto", ctx.channelId).catch(() => null);
        if (ch && "messages" in ch) await (await ch.messages.fetch(ctx.messageId).catch(() => null))?.react("🆙").catch(() => {});
      }
      return;
    }
    const content = this.d.phrases.pick("teto", group, { papu, nivel: change.to, rango: change.rankUp ?? "" });
    await this.announce(change.userId, content, ctx);
  }

  private async hasHonorRole(userId: string): Promise<boolean> {
    const mb = await this.d.guild().members.fetch(userId).catch(() => null);
    const rol = channelKey(this.settings.honor.rol);
    return !!mb?.roles.cache.some((r) => channelKey(r.name) === rol);
  }

  /** Frase de Teto con la tarjeta del Papu, en el canal donde subio (o en #general). */
  /** Prestigio: banner especial en #general con la frase de Teto (PLAN §2). */
  private async announcePrestige(userId: string, stars: number, detalle: string): Promise<void> {
    const general = findTextChannel(this.d.guild(), CHANNELS.general);
    if (!general) return;
    const ch = await this.d.sendable("teto", general.id);
    const mb = await this.d.guild().members.fetch(userId).catch(() => null);
    const avatar = mb ? await fetchAvatar(mb.displayAvatarURL({ extension: "png", size: 256 })) : null;
    const png = await renderPrestigioBanner({
      name: stripNickTag(mb?.displayName ?? "Papu"),
      avatar,
      stars,
      detalle: detalle || "una estrella nueva para siempre",
      membresia: mb ? this.d.membresia?.(mb.roles.cache.map((r) => r.name)) : undefined,
    });
    await ch.send({
      content: this.d.phrases.pick("teto", "prestigio", { papu: `<@${userId}>`, n: stars }),
      files: [new AttachmentBuilder(png, { name: "prestigio.png" })],
      allowedMentions: { users: [userId] },
    });
  }

  private async announce(userId: string, content: string, ctx: LevelContext): Promise<void> {
    const general = findTextChannel(this.d.guild(), CHANNELS.general);
    const channelId = ctx.channelId ?? general?.id;
    if (!channelId) return;
    const ch = await this.d.sendable("teto", channelId).catch(() => null);
    if (!ch) return;
    const card = await this.card(userId).catch((e) => (logError("tarjeta de nivel", e), null));
    await ch.send({
      content,
      files: card ? [cardFile(card)] : [],
      allowedMentions: { users: [userId] },
      ...(ctx.messageId ? { reply: { messageReference: ctx.messageId, failIfNotExists: false } } : {}),
    });
  }

  // ───────────────────────── honor y roles ─────────────────────────

  /**
   * Repaso (al conectar y cada hora): quien llego al nivel de honor tiene el rol (por si subio con los bots apagados o
   * se lo quitaron sin querer). El piso del rol (ensureHonor) ya NO se aplica aqui: cada hora devolvia el nivel 25 a
   * quien regalaba su XP en /intercambio y eso fabricaba XP (fallo del 26 nov. 2026). Solo se aplica una vez, al dar el
   * rol a mano (onMemberUpdate).
   */
  async sweep(members: Iterable<GuildMember>): Promise<void> {
    const rol = channelKey(this.settings.honor.rol);
    for (const mb of members) {
      if (mb.user.bot || this.d.owners.has(mb.id)) continue;
      const hasHonor = mb.roles.cache.some((r) => channelKey(r.name) === rol);
      const { level, prestige } = this.d.levels.level(mb.id);
      if (!hasHonor && (level >= this.settings.honor.nivel || prestige > 0)) {
        await this.d.grantRole(mb.id, this.settings.honor.rol, `Nivel ${this.settings.honor.nivel}: Papu de honor`).catch((e) => logError("rol de honor", e));
      }
      if (this.d.levels.store.get(mb.id).nick) await this.syncNick(mb.id, mb).catch((e) => logError("apodo con nivel", e));
    }
  }

  /** Cambios de un miembro: rol de honor dado a mano (sube al nivel de honor) y apodo cambiado por el Papu. */
  async onMemberUpdate(old: GuildMember | PartialGuildMember, member: GuildMember): Promise<void> {
    if (member.user.bot) return;
    const rol = channelKey(this.settings.honor.rol);
    const had = old.partial ? false : old.roles.cache.some((r) => channelKey(r.name) === rol);
    // Una sola vez por Papu: quitar y volver a dar el rol no repite el piso (si no, sería XP gratis para regalar).
    const pisoKey = `niveles:honor-piso:${member.id}`;
    if (!had && member.roles.cache.some((r) => channelKey(r.name) === rol) && !kvGet(this.d.db, pisoKey)) {
      kvSet(this.d.db, pisoKey, String(Date.now()));
      const change = this.d.levels.ensureHonor(member.id);
      if (change) this.d.log(`🏅 ${member.user.username} recibió el rol de honor: sube al nivel ${change.to}`);
    }
    const rec = this.d.levels.store.get(member.id);
    if (!rec.nick) return;
    const want = this.desiredNick(member.id, rec.nickBase ?? baseName(member));
    if (member.nickname === want) return;
    // El Papu se cambio el apodo: ese es su nombre nuevo; se le vuelve a poner el nivel.
    this.d.levels.store.setNick(member.id, true, baseName(member));
    await this.syncNick(member.id, member);
  }

  // ───────────────────────── apodo ─────────────────────────

  private desiredNick(userId: string, base: string): string {
    const { level, prestige } = this.d.levels.level(userId);
    return nickWithLevel(base, level, prestige);
  }

  private async tetoMember(userId: string): Promise<GuildMember | null> {
    const guild = await this.d.teto.guilds.fetch(this.d.guild().id);
    return guild.members.fetch(userId).catch(() => null);
  }

  /** Pone (o corrige) "nombre ✦N" si el Papu lo activo. */
  async syncNick(userId: string, member?: GuildMember): Promise<void> {
    const rec = this.d.levels.store.get(userId);
    if (!rec.nick) return;
    const mb = member && member.client === this.d.teto ? member : await this.tetoMember(userId);
    if (!mb) return;
    const want = this.desiredNick(userId, rec.nickBase ?? baseName(mb));
    if (mb.nickname === want) return;
    try {
      await mb.setNickname(want, "Nivel en el apodo (lo activó el Papu con /nivel)");
    } catch (e) {
      if (!this.nickWarned) {
        this.nickWarned = true;
        await this.d.report(`⚠️ No pude poner el nivel en el apodo de <@${userId}>: Teto necesita "Gestionar apodos" y su rol más arriba que el de los Papus (${(e as Error).message}).`);
      }
    }
  }

  private async setNickMode(i: ButtonInteraction, on: boolean): Promise<void> {
    // Primero se contesta: cambiar el apodo puede tardar más de los 3 s que da Discord ("Unknown interaction", 21 oct. 2026).
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const mb = await this.tetoMember(i.user.id);
    if (!mb) return void (await i.editReply({ content: "No te encuentro en el servidor. 🥖" }));
    if (this.d.owners.has(i.user.id) || mb.id === mb.guild.ownerId) {
      return void (await i.editReply({ content: "Al dueño del servidor Discord no me deja cambiarle el apodo. 🥖" }));
    }
    const base = baseName(mb);
    if (on) {
      this.d.levels.store.setNick(mb.id, true, base);
      await this.syncNick(mb.id, mb);
      const fresh = await mb.fetch(true).catch(() => mb);
      const ok = fresh.nickname === this.desiredNick(mb.id, base);
      await i.editReply({
        content: ok
          ? `¡Listo! Ahora te ves como **${fresh.nickname}** en todo el servidor. Si te cambias el apodo, le vuelvo a poner el nivel. ¡teto-teetoo!`
          : "No pude cambiarte el apodo (le avisé a GyroP). Lo intento de nuevo en un rato. 🥖",
      });
      return;
    }
    this.d.levels.store.setNick(mb.id, false, null);
    // Vuelve su nombre de siempre: si era su nombre de cuenta, sin apodo.
    const account = mb.user.globalName ?? mb.user.username;
    await mb.setNickname(base === account ? null : base, "Quitó el nivel del apodo").catch(() => {});
    await i.editReply({ content: "Listo, quité el nivel de tu apodo. Cuando quieras lo vuelves a poner con /nivel. 🥖" });
  }

  // ───────────────────────── tarjeta ─────────────────────────

  private background(userId: string, fondo: string | null): Buffer | null {
    const file =
      fondo === "propia" ? path.join(this.cardsDir, `${userId}.png`) : fondo?.startsWith("bot:") ? path.join(ASSETS, `${fondo.slice(4)}_banner.png`) : null;
    return file && existsSync(file) ? readFileSync(file) : null;
  }

  private get cardsDir(): string {
    return path.join(this.d.dataDir, "tarjetas");
  }

  /** Tarjeta con lo equipado (o con `equip`, para probar un objeto antes de comprarlo): GIF si algo se mueve. */
  async card(userId: string, equip?: CardEquip): Promise<{ data: Buffer; gif: boolean }> {
    const e = equip ?? (await this.d.equipment?.(userId).catch((err) => (logError("objetos de la tarjeta", err), {} as CardEquip))) ?? {};
    const d = await this.cardData(userId);
    // El formato va en la clave: un mismo equipo puede salir GIF (algo se mueve) o PNG.
    const gif = !!e.animado;
    const data = await conCache(d, e, "any", gif ? "gif" : "png", async () => (await renderCardAny(d, e)).data);
    return { data, gif };
  }

  /**
   * Tarjeta «vitrina» para mostrar fuera de Papus (plan del 10 dic. 2026): sin lo que cambia a cada rato (cuota,
   * multiplicador, rendimiento del día), la barra de XP en pasos de 10 % y el puesto del ranking publicado (el de las
   * 12:00). Así solo cambia con lo que se presume y casi siempre sale del caché. GIF si algo se mueve.
   */
  async cardVitrina(userId: string, now = new Date()): Promise<{ data: Buffer; gif: boolean }> {
    const e = (await this.d.equipment?.(userId).catch((err) => (logError("objetos de la tarjeta", err), {} as CardEquip))) ?? {};
    const d = datosVitrina(await this.cardData(userId), this.ediciones.anterior("nivel", dayKey(new Date(now.getTime() + 86_400_000), this.d.timeZone))?.get(userId) ?? null);
    const gif = !!e.animado;
    const data = await conCache(d, e, "vitrina", gif ? "gif" : "png", async () => (await renderCardAny(d, e)).data);
    return { data, gif };
  }

  /** Tarjeta fija (PNG, primer cuadro si algo se mueve): la del celular de Neru (PLAN §3.15). */
  async cardPng(userId: string): Promise<Buffer> {
    const e = (await this.d.equipment?.(userId).catch((err) => (logError("objetos de la tarjeta", err), {} as CardEquip))) ?? {};
    const d = await this.cardData(userId);
    const fija = { ...e, animado: false };
    return conCache(d, fija, "png", "png", () => renderCard(d, fija));
  }

  async cardData(userId: string): Promise<CardData> {
    const guild = this.d.guild();
    const mb = await guild.members.fetch(userId).catch(() => null);
    const user = mb?.user ?? (await guild.client.users.fetch(userId));
    const snap = this.d.levels.snapshot(userId);
    const avatar = await avatarConCache((mb ?? user).displayAvatarURL({ extension: "png", size: 256 }), fetchAvatar);
    const position = this.standings().find((st) => st.userId === userId)?.position ?? snap.position;
    const q = this.d.quota;
    const limit = q.limitFor(userId);
    return {
      name: stripNickTag(mb?.displayName ?? user.displayName),
      avatar,
      level: snap.level,
      max: snap.max,
      prestige: snap.prestige,
      into: snap.into,
      needed: snap.needed,
      tier: snap.rank.estilo,
      rankName: snap.rank.nombre,
      position,
      quota: Number.isFinite(limit) ? { daily: q.dailyLeft(userId), limit, donated: q.donatedLeft(userId), donatedCap: q.donatedCap } : null,
      frase: snap.card.frase,
      accent: snap.card.color ?? this.d.defaultAccent,
      background: this.background(userId, snap.card.fondo),
      multiplier: this.d.levels.multiplier(),
      rendimiento: this.d.levels.factorHoy(userId),
      lado: snap.card.lado === "derecha" ? "derecha" : "izquierda",
      membresia: mb ? this.d.membresia?.(mb.roles.cache.map((r) => r.name)) : undefined,
    };
  }

  /** /nivel: tarjeta propia (con botones de apodo y prestigio) o de otro Papu. */
  async nivel(i: ChatInputCommandInteraction): Promise<void> {
    const target = i.options.getUser("papu") ?? i.user;
    if (target.bot) return void (await i.reply({ content: "Los Vocaloids no tenemos nivel… ¡somos el nivel! 🥖", flags: MessageFlags.Ephemeral }));
    const show = i.options.getBoolean("mostrar") ?? false;
    await i.deferReply(show ? {} : { flags: MessageFlags.Ephemeral });
    const card = await this.card(target.id);
    const own = target.id === i.user.id;
    const rec = this.d.levels.store.get(i.user.id);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      rec.nick
        ? new ButtonBuilder().setCustomId("nivel:apodo:off").setLabel("Quitar el nivel de mi apodo").setStyle(ButtonStyle.Secondary)
        : new ButtonBuilder().setCustomId("nivel:apodo:on").setLabel("✦ Poner mi nivel en el apodo").setStyle(ButtonStyle.Primary),
    );
    if (own && this.d.levels.level(i.user.id).level >= this.settings.curva.maximo) {
      row.addComponents(new ButtonBuilder().setCustomId("nivel:prestigio").setLabel("★ Prestigiar").setStyle(ButtonStyle.Success));
    }
    await i.editReply({
      files: [cardFile(card)],
      components: own && !show ? [row] : [],
      allowedMentions: { parse: [] },
    });
  }

  // ───────────────────────── ranking ─────────────────────────

  /** Puestos entre quienes siguen en el servidor (la cache de miembros la refresca el repaso de cada hora). */
  standings(): Standing[] {
    const members = this.d.guild().members.cache;
    return this.d.levels.standings((id) => {
      const mb = members.get(id);
      return !!mb && !mb.user.bot;
    });
  }

  /**
   * Imagen del ranking; con `viewerId`, agrega su fila si no esta entre los primeros. Null si nadie tiene nivel.
   * Desde el 28 nov. 2026 (GyroP, opción B) es un tablero de tres columnas (nivel, Shaulitas, colección) con el cambio
   * de puesto desde la edición de ayer; con `guardar` (la publicación del día) guarda esta edición para mañana.
   */
  async rankingImage(viewerId: string | null, now = new Date(), sponsorId: string | null = null, guardar = false): Promise<Buffer | null> {
    const all = this.standings();
    if (!all.length) return null;
    const day = dayKey(now, this.d.timeZone);
    // Patrocinador (PLAN §2; GyroP, 18 nov. 2026): su tarjeta de nivel en el ranking, en vez de «presentado por @Papu».
    const sponsor = sponsorId ? await this.cardPng(sponsorId).catch((e) => (logError("tarjeta del patrocinador", e), null)) : null;
    const r = this.d.rankings;
    const monedas = r?.monedas?.() ?? null;
    const coleccion = r?.coleccion?.() ?? null;
    // Las flechas comparan con la última edición de un día anterior (leída antes de guardar la de hoy).
    const prevNivel = this.ediciones.anterior("nivel", day);
    const prevMonedas = this.ediciones.anterior("monedas", day);
    const prevColeccion = this.ediciones.anterior("coleccion", day);
    if (guardar) {
      this.ediciones.guardar(day, "nivel", all.map((st) => ({ userId: st.userId, pos: st.position })));
      if (monedas) this.ediciones.guardar(day, "monedas", this.puestos(monedas));
      if (coleccion) this.ediciones.guardar(day, "coleccion", this.puestos(coleccion));
    }
    if (!monedas && !coleccion) {
      // Sin tienda: el ranking de nivel de siempre (escenario con los Vocaloids).
      const top = all.slice(0, RANKING_TOP);
      const mine = viewerId && !top.some((st) => st.userId === viewerId) ? all.find((st) => st.userId === viewerId) ?? null : null;
      const [rows, me] = await Promise.all([Promise.all(top.map((st) => this.rankingRow(st))), mine ? this.rankingRow(mine) : null]);
      return renderRanking({ rows, me, bots: podiumBots(day, BOT_IDS), colors: this.d.botColors, date: this.fecha(now), sponsor });
    }
    const columns: TableroColumna[] = [];
    const pick = all.filter((st, k) => k < RANKING_TOP || st.userId === viewerId).slice(0, RANKING_TOP + 1);
    const members = this.d.guild().members;
    columns.push({
      title: "⭐ Nivel",
      subtitle: "Los Papus con más nivel del servidor",
      color: "#ff7eb6",
      rows: await Promise.all(
        pick.map(async (st) => {
          const mb = members.cache.get(st.userId) ?? (await members.fetch(st.userId).catch(() => null));
          return {
            position: st.position,
            name: mb ? stripNickTag(mb.displayName) : "Papu",
            avatar: mb ? await fetchAvatar(mb.displayAvatarURL({ extension: "png", size: 128 })) : null,
            value: `${st.prestige > 0 ? `${prestigeMark(st.prestige, true)}${st.prestige} · ` : ""}Nv ${st.level}`,
            cambio: cambioDePuesto(prevNivel, st.userId, st.position, RANKING_TOP),
            ...(st.userId === viewerId ? { yo: true } : {}),
          };
        }),
      ),
    });
    if (monedas) {
      columns.push({ title: "🪙 Shaulitas", subtitle: "Las que tiene cada Papu ahora", color: "#ffd86b", rows: await this.sideRows(monedas, viewerId, (e) => fmtN(e.n), undefined, prevMonedas) });
    }
    if (coleccion) {
      columns.push({
        title: "🃏 Colección",
        subtitle: `Objetos de la tarjeta (de ${fmtN(coleccion[0]?.total ?? 0)})`,
        color: "#7ee0c3",
        rows: await this.sideRows(coleccion, viewerId, (e) => `${Math.floor((100 * e.n) / Math.max(1, e.total))} %`, (e) => e.n / Math.max(1, e.total), prevColeccion),
      });
    }
    return renderRankingTablero({ date: this.fecha(now), columns, sponsor });
  }

  private fecha(now: Date): string {
    return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", timeZone: this.d.timeZone }).format(now);
  }

  /** Solo Papus del servidor que cuentan para el ranking (sin bots ni GyroP). */
  private rankeables<E extends { userId: string }>(list: readonly E[]): E[] {
    const members = this.d.guild().members.cache;
    return list.filter((e) => {
      const mb = members.get(e.userId);
      return !!mb && !mb.user.bot && this.d.levels.ranked(e.userId);
    });
  }

  /** Puestos de todos (con empates) para guardar la edición. */
  private puestos(list: readonly { userId: string; n: number }[]): { userId: string; pos: number }[] {
    return conPuestos(this.rankeables(list)).map((e) => ({ userId: e.userId, pos: e.pos }));
  }

  /**
   * Filas de un ranking lateral: solo Papus del servidor (sin bots ni GyroP), empates en el mismo puesto, los 10
   * primeros y, si quien lo pide no está entre ellos, su fila al final. Con `prev`, el cambio de puesto desde ayer.
   */
  private async sideRows<E extends { userId: string; n: number }>(
    list: E[],
    viewerId: string | null,
    value: (e: E) => string,
    frac?: (e: E) => number,
    prev: ReadonlyMap<string, number> | null = null,
  ): Promise<SideRow[]> {
    const members = this.d.guild().members.cache;
    const pick = conPuestos(this.rankeables(list)).filter((x, k) => k < RANKING_TOP || x.userId === viewerId);
    if (pick.length > RANKING_TOP + 1) pick.length = RANKING_TOP + 1;
    return Promise.all(
      pick.map(async (e) => {
        const mb = members.get(e.userId);
        return {
          position: e.pos,
          name: mb ? stripNickTag(mb.displayName) : "Papu",
          avatar: mb ? await fetchAvatar(mb.displayAvatarURL({ extension: "png", size: 128 })) : null,
          value: value(e),
          ...(frac ? { frac: frac(e) } : {}),
          cambio: cambioDePuesto(prev, e.userId, e.pos, RANKING_TOP),
          ...(e.userId === viewerId ? { yo: true } : {}),
        };
      }),
    );
  }

  /** Imagen del ranking de la trivia (una columna por dificultad). Null sin datos de trivia. Con `guardar`, guarda la edición. */
  async triviaRankingImage(viewerId: string | null, now = new Date(), guardar = false): Promise<Buffer | null> {
    const t = this.d.rankings?.trivia;
    if (!t) return null;
    const day = dayKey(now, this.d.timeZone);
    const cols: [Dificultad, string, string][] = [["facil", "🟢 Fácil", "#7ee08a"], ["medio", "🟡 Media", "#ffd86b"], ["dificil", "🔴 Difícil", "#ff7a8a"]];
    const panels: SidePanel[] = [];
    for (const [level, title, color] of cols) {
      const list = t(level);
      const tipo = `trivia:${level}`;
      const prev = this.ediciones.anterior(tipo, day);
      if (guardar) this.ediciones.guardar(day, tipo, this.puestos(list));
      panels.push({ title, subtitle: "Aciertos en total", color, rows: await this.sideRows(list, viewerId, (e) => fmtN(e.n), undefined, prev) });
    }
    return renderTriviaRanking(panels, this.fecha(now));
  }

  private async rankingRow(st: Standing): Promise<RankingRow> {
    const guild = this.d.guild();
    const mb = guild.members.cache.get(st.userId) ?? (await guild.members.fetch(st.userId).catch(() => null));
    return {
      position: st.position,
      name: mb ? stripNickTag(mb.displayName) : "Papu",
      avatar: mb ? await fetchAvatar(mb.displayAvatarURL({ extension: "png", size: 128 })) : null,
      level: st.level,
      max: this.settings.curva.maximo,
      prestige: st.prestige,
      into: st.into,
      needed: st.needed,
      tier: st.rank.estilo,
      rankName: st.rank.nombre,
    };
  }

  /** /ranking: lo ve solo quien lo pide (con su puesto abajo si no esta entre los primeros). */
  async ranking(i: ChatInputCommandInteraction): Promise<void> {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (i.options.getString("tipo") === "trivia") {
      const tp = await this.triviaRankingImage(i.user.id);
      if (!tp) return void (await i.editReply("La trivia no está activa ahora. 🥖"));
      return void (await i.editReply({ files: [new AttachmentBuilder(tp, { name: "ranking-trivia.png" })], allowedMentions: { parse: [] } }));
    }
    const png = await this.rankingImage(i.user.id);
    if (!png) return void (await i.editReply("Todavía nadie tiene nivel. ¡Escribe y sé el primero! 🥖"));
    await i.editReply({ files: [new AttachmentBuilder(png, { name: "ranking.png" })], allowedMentions: { parse: [] } });
  }

  /** /publicar-ranking (solo GyroP): Teto lo publica en el canal donde se usa, para todos. */
  async publicarRanking(i: ChatInputCommandInteraction): Promise<void> {
    if (!(this.d.owners.has(i.user.id) || !!(await this.d.isStaff?.(i.user.id)))) return void (await i.reply({ content: "¡Eso solo lo usan GyroP y los admins! Tú puedes verlo con /ranking. 🥖", flags: MessageFlags.Ephemeral }));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const png = await this.rankingImage(null, new Date(), await this.d.presentador?.().catch(() => null), true);
    if (!png) return void (await i.editReply("Todavía nadie tiene nivel: no hay ranking que publicar."));
    const ch = i.channelId ? await this.d.sendable("teto", i.channelId).catch(() => null) : null;
    if (!ch) return void (await i.editReply("No puedo escribir en este canal."));
    await this.sendRanking(ch, png);
    await i.editReply("Listo, publiqué el ranking aquí. 🥖");
  }

  private async sendRanking(ch: SendableChannels, png: Buffer): Promise<void> {
    // El patrocinador (membresías Baguette y más, por turnos) va dentro de la imagen, sin nombrarlo (GyroP, 18 nov. 2026).
    // Desde el 23 nov. 2026 va también el ranking de la trivia, en la misma publicación.
    const trivia = await this.triviaRankingImage(null, new Date(), true).catch((e) => (logError("ranking de la trivia", e), null));
    await ch.send({
      content: this.d.phrases.pick("teto", "ranking"),
      files: [new AttachmentBuilder(png, { name: "ranking.png" }), ...(trivia ? [new AttachmentBuilder(trivia, { name: "ranking-trivia.png" })] : [])],
      allowedMentions: { parse: [] },
    });
  }

  /**
   * Cada minuto: una vez al día, desde las RANKING_HORA (hora de la cuota), Teto publica el ranking en #ranking, como
   * /publicar-ranking (pedido de GyroP, 10 nov. 2026). Si el canal no existe, no hace nada.
   */
  async publishDailyRanking(now = new Date()): Promise<void> {
    const day = dayKey(now, this.d.timeZone);
    if (kvGet(this.d.db, RANKING_DAY_KEY) === day) return;
    const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: this.d.timeZone }).format(now));
    if (hour < RANKING_HORA) return;
    const canal = findTextChannel(this.d.guild(), RANKING_CANAL);
    if (!canal) {
      if (!this.rankingWarned) await this.d.report(`⚠️ No encuentro el canal #${RANKING_CANAL}: Teto no puede publicar el ranking del día.`).catch(() => {});
      this.rankingWarned = true;
      return;
    }
    kvSet(this.d.db, RANKING_DAY_KEY, day);
    const png = await this.rankingImage(null, now, await this.d.presentador?.().catch(() => null), true);
    if (png) {
      await this.sendRanking(await this.d.sendable("teto", canal.id), png);
      this.d.log(`🏆 Ranking del día publicado en #${canal.name}`);
    }
    // Para las flechas basta la edición de ayer: las de hace más de 30 días se borran.
    this.ediciones.prune(dayKey(new Date(now.getTime() - 30 * 86_400_000), this.d.timeZone));
    await this.d.despuesDelRanking?.(canal.id, day).catch((e) => logError("desafío de los pecados", e));
  }

  // ───────────────────────── botones ─────────────────────────

  /** Botones de /nivel y de la revision de fondos. Devuelve false si el boton no es de los niveles. */
  async button(i: ButtonInteraction): Promise<boolean> {
    const [kind, action, userId] = i.customId.split(":");
    if (kind === "nivel" && action === "apodo") {
      await this.setNickMode(i, userId === "on");
      return true;
    }
    if (kind === "nivel" && action === "prestigio") {
      if (userId !== "si") {
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId("nivel:prestigio:si").setLabel("Sí, volver al nivel 1 con una ★").setStyle(ButtonStyle.Success),
        );
        await i.reply({
          content: "¿Seguro? Vuelves al **nivel 1** con una estrella ★ más. Conservas la cuota de prestigio y el rol de honor. No se puede deshacer.",
          components: [row],
          flags: MessageFlags.Ephemeral,
        });
        return true;
      }
      const stars = this.d.levels.prestige(i.user.id);
      if (stars === null) return void (await i.reply({ content: "Para prestigiar hay que estar en el nivel 99. 🥖", flags: MessageFlags.Ephemeral })), true;
      const mark = prestigeMark(stars);
      const premio = this.d.premioPrestigio?.(i.user.id, stars) ?? null;
      const detalle = premio
        ? [`sobre de prestigio (eliges ${premio.sobre.elige} de ${premio.sobre.ve})`, ...premio.objetos.map((o) => o.nombre), `${new Intl.NumberFormat("es-CL").format(premio.monedas)} Shaulitas`].join(" · ")
        : "";
      await i.update({
        content: `¡Hecho! Ahora eres ${mark}${stars}. ¡teto-teetoo!${premio ? `
🎁 Tu premio: ${detalle}. El sobre se abre en #tienda-shaula → **Mi membresía** (o /tienda); y cada semana puedes lanzar **1 pelea eligiendo a los luchadores** con /pelea.` : ""}`,
        components: [],
      });
      await this.syncNick(i.user.id).catch((e) => logError("apodo con nivel", e));
      await this.announcePrestige(i.user.id, stars, detalle).catch((e) => logError("banner de prestigio", e));
      await this.d.report(`${mark} <@${i.user.id}> prestigió (${mark}${stars}).${premio ? ` Premio: ${detalle}.` : ""}`);
      return true;
    }
    // Fondos que quedaron pendientes en #moderación de antes del 13 nov. 2026 (/tarjeta ya no recibe imágenes): se
    // pueden seguir aprobando o rechazando.
    if (kind === "tarjeta" && (action === "ok" || action === "no") && userId) {
      const staff = this.d.owners.has(i.user.id) || !!(await this.d.isStaff?.(i.user.id));
      if (!staff) return void (await i.reply({ content: "eso lo deciden gyrop y los admins. 📱", flags: MessageFlags.Ephemeral })), true;
      const pending = path.join(this.cardsDir, `pendiente-${userId}.png`);
      if (!existsSync(pending)) return void (await i.update({ content: `${i.message.content}\n(ya no hay imagen pendiente)`, components: [] })), true;
      const original = path.join(this.cardsDir, `pendiente-${userId}.orig`);
      if (action === "ok") {
        renameSync(pending, path.join(this.cardsDir, `${userId}.png`));
        if (existsSync(original)) renameSync(original, path.join(this.cardsDir, `${userId}.orig`));
        else rmSync(path.join(this.cardsDir, `${userId}.orig`), { force: true });
        this.d.levels.store.setCard(userId, { fondo: "propia" });
      } else {
        rmSync(pending, { force: true });
        rmSync(original, { force: true });
      }
      const by = this.d.owners.has(i.user.id) ? "" : ` (por <@${i.user.id}>)`;
      await i.update({ content: `${i.message.content}\n${action === "ok" ? "✅ Aprobada: ya sale en su tarjeta." : "🚫 Rechazada."}${by}`, components: [], allowedMentions: { parse: [] } });
      return true;
    }
    return false;
  }

  // ───────────────────────── eventos ─────────────────────────

  /** /evento de GyroP: Miku lo anuncia en #general. */
  async evento(i: ChatInputCommandInteraction): Promise<void> {
    if (!(this.d.owners.has(i.user.id) || !!(await this.d.isStaff?.(i.user.id)))) return void (await i.reply({ content: "¡Eso solo lo usan GyroP y los admins! 🥖", flags: MessageFlags.Ephemeral }));
    const mult = i.options.getNumber("multiplicador", true);
    if (mult <= 0) {
      this.d.levels.endEvent();
      await i.reply({ content: "Evento terminado. La XP vuelve a la normal (salvo los eventos fijos de config/niveles.json).", flags: MessageFlags.Ephemeral });
      return;
    }
    const e = this.d.levels.startEvent(mult, i.options.getInteger("horas") ?? 24);
    await this.announceEvent(mult, e.hasta);
    await i.reply({ content: `¡Listo! XP ×${fmtMult(mult)} hasta <t:${Math.floor(e.hasta / 1000)}:f>. Miku lo anunció en #general.`, flags: MessageFlags.Ephemeral });
  }

  /** Eventos fijos (aniversario) y estrenos de videos: Miku los anuncia una vez al empezar. Se llama cada minuto. */
  async announceFixedEvents(now = new Date()): Promise<void> {
    const release = this.d.levels.activeRelease(now.getTime());
    if (release && !kvGet(this.d.db, `niveles:estreno:${release.at}`)) {
      kvSet(this.d.db, `niveles:estreno:${release.at}`, "1");
      await this.announceEvent(release.window.multiplicador, release.window.hasta, true);
    }
    for (const e of activeEvents(this.settings, now, this.d.timeZone)) {
      const key = `niveles:anunciado:${e.nombre}:${dayKey(now, this.d.timeZone)}`;
      if (kvGet(this.d.db, key)) continue;
      kvSet(this.d.db, key, "1");
      await this.announceEvent(e.multiplicador, eventEnd(e, now, this.d.timeZone));
    }
  }

  /** Miku anuncia la XP multiplicada en #general. Si es un estreno, etiqueta el aviso 🎬 Estrenos de #tus-roles. */
  private async announceEvent(mult: number, until: number, estreno = false): Promise<void> {
    const general = findTextChannel(this.d.guild(), CHANNELS.general);
    if (!general) return;
    const ch = await this.d.sendable("miku", general.id);
    const ping = estreno ? avisoPing(this.d.guild(), "estrenos") : null;
    const text = this.d.phrases.pick("miku", "evento_xp", { n: `×${fmtMult(mult)}`, fecha: `<t:${Math.floor(until / 1000)}:t>` });
    await ch.send({ content: ping ? `🔔 ${ping.mention}\n${text}` : text, allowedMentions: ping ? { roles: [ping.roleId] } : { parse: [] } });
  }
}

const fmtMult = (n: number) => String(n).replace(".", ",");

/** Los datos de la tarjeta sin lo que cambia a cada rato (tarjeta «vitrina», ver cardVitrina). */
export function datosVitrina(d: CardData, puestoPublicado: number | null): CardData {
  const pasos = d.needed > 0 ? Math.floor((d.into / d.needed) * 10) : 0;
  return {
    ...d,
    quota: null,
    multiplier: 1,
    rendimiento: undefined,
    into: Math.round((pasos / 10) * d.needed),
    position: puestoPublicado ?? d.position,
  };
}

async function fetchAvatar(url: string): Promise<Buffer | null> {
  return fetch(url)
    .then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null))
    .catch(() => null);
}

/** Nombre del Papu sin la etiqueta de nivel: su apodo, o su nombre de cuenta. */
function baseName(mb: GuildMember): string {
  return stripNickTag(mb.nickname ?? mb.user.globalName ?? mb.user.username);
}
