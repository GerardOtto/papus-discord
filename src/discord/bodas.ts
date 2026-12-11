// Bodas en Discord (PLAN §3.2): la chica deja su adivinanza en #general, Neru abre el hilo de respuestas, el codigo
// revisa cada intento (nunca el LLM) y al primer acierto: XP de regalo, cuota reiniciada, rol "Espos@ de …" por
// 24 horas (Teto lo crea y lo borra) y el banner de boda. Las reglas y el estado viven en src/bodas/.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  ThreadAutoArchiveDuration,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type Guild,
  type SendableChannels,
  type TextChannel,
} from "discord.js";
import type { AmbientEvent } from "../ambiente/service";
import { BOT_IDS, type BotId } from "../config";
import type { CharacterInfo } from "../engine/reader";
import { logError, type LogFn } from "../log";
import { BANNER_STYLES, renderWeddingBanner } from "../bodas/banner";
import { figuraNovios } from "../bodas/novios";
import { duracionTexto, fotoRotaGif, reciboPng } from "../bodas/divorcio-images";
import type { BeneficiosBoda } from "../bodas/beneficios";
import type { Cobro, Pension, PensionService } from "../bodas/pension";
import type { Renovacion, RenovacionService } from "../bodas/renovacion";
import { acreedoraDe, CANAL_RENOVACION, comidaTexto, genderWords, isBotBride, isCorrect, rolDeudor, weddingRole, weddingXp, type BrideId } from "../bodas/rules";
import type { ActiveRiddle, RiddleKind, Wedding, WeddingService } from "../bodas/service";
import { progress, rankFor, stripNickTag } from "../levels/rules";
import type { LevelService } from "../levels/service";
import type { Phrases } from "../phrases/catalog";
import { marcoDe } from "../membresias/marco";
import { viaLanzamiento, type LanzarPort } from "../membresias/service";
import type { Quota } from "../quota/quota";
import { dayKey } from "../time";
import { avisoPing, canPingRoles } from "./avisos";
import { channelKey, findTextChannel } from "./channels";
import { ubicarRolDeJuego } from "./roles-color";
import type { LevelsDiscord } from "./levels";

const ASSETS = path.resolve(import.meta.dirname, "../../assets/bots");
/** Botón del Sake de Haku en el hilo de la adivinanza (lo atiende el mercado negro). */
export const SAKE_HILO = "mercado:sake:hilo";
/** Parte de arriba del render de novios en el banner: de la cintura para arriba (GyroP, 3 dic. 2026). */
const MEDIO_CUERPO = 0.56;

export interface BodasDiscordDeps {
  /** Ambiente casual (PLAN §3.13): otro Vocaloid comenta la boda o el divorcio en #general. */
  ambient?: (e: AmbientEvent) => void;
  weddings: WeddingService;
  /** Pensión por divorcio (1 dic. 2026; null o sin esto, el divorcio es gratis como antes). */
  pensiones?: PensionService | null;
  /** Beneficios de boda (1 dic. 2026): el texto del anuncio y los de Miku y Meiko, que viven aquí. */
  beneficios?: BeneficiosBoda | null;
  /** Renovación de votos (3 dic. 2026; sin esto, la boda termina como antes). */
  renovaciones?: RenovacionService | null;
  /** Nombre de un objeto del catálogo (los premios de la renovación). */
  objetoNombre?: (id: string) => string | null;
  /** Da Shaulitas (Miku: 39 cada 39 mensajes). */
  monedas?: (userId: string, n: number, motivo: string) => void;
  levels: LevelService;
  levelsDiscord: LevelsDiscord;
  quota: Quota;
  phrases: Phrases;
  characters: Record<BotId, CharacterInfo>;
  /** Quienes estan conectados (los Vocaloids y, si conecto, Mango9374). */
  online: readonly BrideId[];
  owners: ReadonlySet<string>;
  /** GyroP o un Mod: pueden usar /boda. Sin esto, solo GyroP. */
  isStaff?: (userId: string) => Promise<boolean>;
  /** Membresías: lanzan bodas con /boda (PLAN §2). Sin esto, solo GyroP y los admins. */
  lanzar?: LanzarPort;
  /** Sake de Haku del mercado negro (nombre y emoji): Neru deja su botón en el hilo. Sin esto, no hay botón. */
  sake?: () => { emoji: string; nombre: string } | null;
  /** Regala un sobre temático de la novia (PLAN §3.6); devuelve su nombre, o null si no tiene objetos. */
  sobreTematico?: (userId: string, bot: BrideId) => string | null;
  /** Clientes de Discord (los Vocaloids y Mango9374, que se casa desde el 12 nov. 2026). */
  clients: Partial<Record<BrideId, Client>>;
  guild: () => Guild;
  sendable: (bot: BrideId, channelId: string) => Promise<SendableChannels>;
  report: (text: string) => Promise<void>;
  timeZone: string;
  log: LogFn;
}

/** Lo que la app sabe de un mensaje de un Papu (ya revisado por Neru). */
export interface BodaMessage {
  messageId: string;
  channelId: string;
  authorId: string;
  /** Nombre visible (sin la etiqueta de nivel). */
  authorName: string;
  text: string;
  /** Id del mensaje al que responde, si responde a uno. */
  repliedTo: string | null;
}

export class BodasDiscord {
  private busy = false;

  constructor(private readonly d: BodasDiscordDeps) {}

  private get w(): WeddingService {
    return this.d.weddings;
  }

  private girlName(bot: BrideId): string {
    return this.w.settings.chicas[bot]?.nombre ?? (isBotBride(bot) ? this.d.characters[bot].displayName : bot);
  }

  /** Color (numero) del rol y del banner: el del motor o, para Mango9374, el de config/bodas.json. */
  private colorOf(bot: BrideId): number {
    return isBotBride(bot) ? this.d.characters[bot].color : parseInt((this.w.settings.chicas[bot]?.color ?? "#f2a33a").slice(1), 16);
  }

  /** "jueves 23 de octubre, 18:40" (hora de Chile) */
  until(t: number): string {
    return new Intl.DateTimeFormat("es-CL", { timeZone: this.d.timeZone, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
  }

  // ───────────────────────── cada minuto ─────────────────────────

  /** Cierra lo vencido, quita roles de bodas terminadas y abre la adivinanza que toque. */
  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const expired = this.w.expire();
      if (expired) await this.closeUnanswered(expired).catch((e) => logError("adivinanza sin respuesta", e));
      await this.renovaciones().catch((e) => logError("renovación de votos", e));
      await this.abandonos().catch((e) => logError("abandono de boda", e));
      await this.removeEndedRoles().catch((e) => logError("roles de boda vencidos", e));
      await this.cobrosDelDia().catch((e) => logError("cobros de pensión", e));
      // Boda lanzada por un Papu con membresía: sale a su hora (4 min después del aviso); mientras, nada más se abre.
      const lanzada = this.w.pendingLaunch();
      if (lanzada) {
        if (Date.now() < lanzada.at || this.w.active()) return;
        this.w.setPendingLaunch(null);
        const bot = this.w.pickBride(this.d.online, lanzada.bot) ?? this.w.pickBride(this.d.online);
        if (bot) await this.open(bot, "lanzada", lanzada.userId);
        return;
      }
      const inaugural = this.w.inauguralPending();
      if (inaugural && !this.w.active()) {
        const bot = this.w.pickBride(this.d.online, inaugural);
        if (bot) await this.open(bot, "inaugural");
        return;
      }
      // La que se acaba de divorciar deja otra adivinanza en cuanto no haya otra abierta (no gasta una del dia).
      const divorced = this.w.afterDivorce(this.d.online);
      if (divorced) {
        await this.open(divorced, "divorcio");
        return;
      }
      const slot = this.w.dueSlot();
      if (slot === null) return;
      this.w.useSlot(slot);
      if (!(await this.someoneAround())) {
        this.d.log("💍 Hora de adivinanza sin Papus en #general: la oportunidad se pierde");
        return;
      }
      const bot = this.w.pickBride(this.d.online);
      if (bot) await this.open(bot, "normal");
    } finally {
      this.busy = false;
    }
  }

  /** ¿Algun Papu escribio en #general en los ultimos `actividadMinutos`? */
  private async someoneAround(): Promise<boolean> {
    const ch = findTextChannel(this.d.guild(), this.w.settings.canal);
    if (!ch) return false;
    const since = Date.now() - this.w.settings.actividadMinutos * 60_000;
    const msgs = await ch.messages.fetch({ limit: 30 }).catch(() => null);
    return !!msgs?.some((m) => !m.author.bot && m.createdTimestamp >= since);
  }

  /** La chica publica su adivinanza y Neru abre el hilo de respuestas debajo. */
  private async open(bot: BrideId, kind: RiddleKind, lanzadaPor?: string): Promise<void> {
    const s = this.w.settings;
    const channel = findTextChannel(this.d.guild(), s.canal);
    if (!channel) return void (await this.d.report(`⚠️ Bodas: no encuentro #${s.canal}.`));
    const { index, riddle } = this.w.nextRiddle(bot);
    const name = this.girlName(bot);
    const intro = this.d.phrases.pick(bot, "boda_adivinanza", { texto: `**${riddle.adivinanza}**` });
    const rules = [
      `> 💍 **Respondan en el hilo de abajo 🧵** (aquí afuera no cuenta). Quien acierte primero se casa con ${name} por **24 horas**.`,
      `> ✍️ ${s.intentos} intentos por Papu · ⏳ ${s.duracionMinutos} min · los casados no juegan hasta que termine su boda.`,
      ...(lanzadaPor ? [`> 🎟️ Boda lanzada por <@${lanzadaPor}>.`] : []),
      ...(this.d.beneficios?.texto(bot) ? [`> 💝 Beneficio mientras dure la boda: ${this.d.beneficios.texto(bot)}.`] : []),
      ...(this.d.pensiones && this.d.pensiones.acumulado(bot) > 0 ? [`> 💰 Quien se case con ${name} se lleva las **${this.d.pensiones.acumulado(bot)} Shaulitas** que les quitó a sus ex.`] : []),
    ].join("\n");
    const ch = await this.d.sendable(bot, channel.id);
    // Aviso a los 💍 Rizzler (#tus-roles). La chica lo etiqueta si puede (rol Vocaloids); si no (Coro), lo hace Neru.
    const ping = avisoPing(this.d.guild(), "bodas");
    const botUser = this.d.clients[bot]?.user?.id;
    const inline = !!ping && !!botUser && canPingRoles(channel, botUser);
    const msg = await ch.send({
      content: `${inline ? `🔔 ${ping!.mention}\n` : ""}${intro}\n\n${rules}`,
      allowedMentions: inline ? { roles: [ping!.roleId] } : { parse: [] },
    });
    if (ping && !inline) {
      const neruCh = await this.d.sendable("neru", channel.id).catch(() => null);
      await neruCh
        ?.send({ content: `🔔 ${ping.mention} ¡${name} dejó una adivinanza! 💍 Respondan en el hilo 👆`, allowedMentions: { roles: [ping.roleId] } })
        .catch((e) => logError("aviso de la boda", e));
    }
    let threadId: string | null = null;
    try {
      // El hilo lo abre Neru (tiene los permisos de moderacion); las chicas de conversacion no tienen permisos propios.
      const neruCh = await this.d.clients.neru!.channels.fetch(channel.id);
      if (neruCh && "messages" in neruCh) {
        const m = await neruCh.messages.fetch(msg.id);
        const thread = await m.startThread({ name: `💍 Adivinanza de ${name}`, autoArchiveDuration: ThreadAutoArchiveDuration.OneHour, reason: "Adivinanza de boda" });
        threadId = thread.id;
        // Sake de Haku a mano en el hilo, como los consumibles bajo la trivia (idea de los Papus, 8 dic. 2026).
        const sake = this.d.sake?.();
        if (sake) {
          await thread
            .send({
              content: `${sake.emoji} ¿Tienes **${sake.nombre}**? Tócalo para ver la forma de la respuesta (cuántas palabras y letras). Solo la ves tú y gasta 1 uso por adivinanza.`,
              components: [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(SAKE_HILO).setLabel(`Usar ${sake.nombre}`).setEmoji(sake.emoji).setStyle(ButtonStyle.Primary))],
              allowedMentions: { parse: [] },
            })
            .catch((e) => logError("botón del Sake en el hilo", e));
        }
      }
    } catch (e) {
      await this.d.report(`⚠️ Bodas: Neru no pudo abrir el hilo (necesita "Crear hilos públicos" en #${s.canal}). Valen las respuestas al mensaje. ${(e as Error).message}`);
    }
    this.w.opened({ bot, index, channelId: channel.id, messageId: msg.id, threadId }, kind);
    // Sin la respuesta: #registro-bots lo ven los Mods, que tambien juegan.
    await this.d.report(`💍 ${name} dejó una adivinanza en #${s.canal}${kind === "inaugural" ? " (la inaugural)" : kind === "divorcio" ? " (tras su divorcio)" : kind === "manual" ? " (la pidió GyroP con /boda)" : kind === "lanzada" ? ` (la lanzó <@${lanzadaPor}> con su membresía)` : ""}.`);
  }

  // ───────────────────────── mensajes ─────────────────────────

  /** Canal o hilo de la adivinanza abierta: Neru no cuenta ahi el flood. */
  floodFree(channelId: string): boolean {
    return this.w.floodFree(channelId);
  }

  /**
   * Mensaje de un Papu. Devuelve true si era de la adivinanza (un intento en el hilo, o una respuesta al mensaje fuera
   * del hilo): entonces no va al LLM ni gasta cuota.
   */
  async onMessage(m: BodaMessage): Promise<boolean> {
    const r = this.w.active();
    if (!r) return false;
    const inThread = r.threadId ? m.channelId === r.threadId : m.repliedTo === r.messageId;
    if (inThread) {
      await this.guess(r, m);
      return true;
    }
    if (m.repliedTo === r.messageId) {
      await this.remindThread(r, m);
      return true;
    }
    return false;
  }

  private async react(bot: BrideId, channelId: string, messageId: string, emoji: string): Promise<void> {
    const ch = await this.d.sendable(bot, channelId).catch(() => null);
    if (ch && "messages" in ch) await (await ch.messages.fetch(messageId).catch(() => null))?.react(emoji).catch(() => {});
  }

  private async say(bot: BrideId, channelId: string, content: string, replyTo: string, users: string[] = []): Promise<void> {
    const ch = await this.d.sendable(bot, channelId);
    await ch.send({ content, reply: { messageReference: replyTo, failIfNotExists: false }, allowedMentions: { users, repliedUser: false } });
  }

  private async guess(r: ActiveRiddle, m: BodaMessage): Promise<void> {
    const res = this.w.guess(m.authorId, m.text, this.d.owners.has(m.authorId));
    switch (res.kind) {
      case "acierto":
        return this.celebrate(res.riddle, m, res.answer);
      case "fallo":
        return this.react(r.bot, m.channelId, m.messageId, "❌");
      case "sin_intentos":
        if (res.last) await this.react(r.bot, m.channelId, m.messageId, "🚫");
        return;
      case "casado":
        await this.react(r.bot, m.channelId, m.messageId, "🔒");
        if (this.w.shouldRemind(`casado:${m.authorId}`)) {
          const wed = this.w.weddingOf(m.authorId);
          await this.say(r.bot, m.channelId, `🔒 <@${m.authorId}>, ya estás casad@ con ${this.girlName(res.with)}: vuelves a jugar cuando termine tu boda${wed ? ` (${this.until(wed.endsAt)})` : ""}.`, m.messageId, [m.authorId]);
        }
        return;
      case "renovando":
        await this.react(r.bot, m.channelId, m.messageId, "🔒");
        if (this.w.shouldRemind(`renovando:${m.authorId}`)) {
          await this.say(r.bot, m.channelId, `🔒 <@${m.authorId}>, tienes pendiente renovar tus votos con ${this.girlName(res.with)} (hasta ${this.until(res.hasta)}): mientras tanto no puedes casarte con nadie más. Renueva o deja pasar la propuesta y vuelves a jugar.`, m.messageId, [m.authorId]);
        }
        return;
      case "repite":
        await this.react(r.bot, m.channelId, m.messageId, "🔒");
        if (this.w.shouldRemind(`repite:${m.authorId}`)) {
          await this.say(r.bot, m.channelId, `🔒 <@${m.authorId}>, te casaste con ${this.girlName(r.bot)} hace poco: con ${genderWords(this.w.settings, r.bot).el} vuelves a intentarlo pasados ${this.w.settings.diasSinRepetir} días de tu boda. ¡Con el resto sí puedes!`, m.messageId, [m.authorId]);
        }
        return;
      case "ex":
        await this.react(r.bot, m.channelId, m.messageId, "🔒");
        if (this.w.shouldRemind(`ex:${m.authorId}`)) {
          await this.say(r.bot, m.channelId, `🔒 <@${m.authorId}>, esta adivinanza es la revancha de ${this.girlName(r.bot)} después de su divorcio contigo: la juegan los demás. 💔`, m.messageId, [m.authorId]);
        }
        return;
      case "ignorado":
        return;
    }
  }

  /** Respondio al mensaje de la adivinanza fuera del hilo: se le dice donde va (una vez); si acerto, Neru la borra. */
  private async remindThread(r: ActiveRiddle, m: BodaMessage): Promise<void> {
    const spoiler = isCorrect(m.text, this.w.riddleOf(r).respuestas);
    if (spoiler) {
      const ch = await this.d.sendable("neru", m.channelId).catch(() => null);
      if (ch && "messages" in ch) await ch.messages.delete(m.messageId).catch(() => {});
    }
    if (!spoiler && !this.w.shouldRemind(m.authorId)) return;
    const where = r.threadId ? `<#${r.threadId}>` : "el hilo";
    const extra = spoiler ? " (Neru borró tu respuesta para que nadie la copie: escríbela allá)" : "";
    const ch = await this.d.sendable(r.bot, m.channelId);
    await ch.send({ content: `👉 <@${m.authorId}>, las respuestas van en el hilo 🧵 ${where}${extra}.`, allowedMentions: { users: [m.authorId] } });
  }

  // ───────────────────────── boda ─────────────────────────

  private async celebrate(r: ActiveRiddle, m: BodaMessage, answer: string): Promise<void> {
    const bot = r.bot;
    const name = this.girlName(bot);
    const ls = this.d.levels.settings;
    const before = this.d.levels.snapshot(m.authorId);
    const mult = this.d.levels.multiplier();
    // Con 2 o mas machetazos de Neru, la boda va igual (y reinicia la cuota), pero sin XP.
    const pedida = this.d.levels.canEarn(m.authorId) ? weddingXp(this.w.settings, ls, before.xp, mult, before.prestige) : 0;
    // Las bodas no pasan por el rendimiento decreciente del día (solo los juegos; GyroP, 25 nov. 2026).
    const { xp: gained, change } = this.d.levels.grant(m.authorId, pedida, Date.now(), true);
    const after = this.d.levels.snapshot(m.authorId);
    const boda = this.w.marry(bot, m.authorId, m.authorName, gained);
    this.d.quota.reset(m.authorId);
    const sobre = this.d.sobreTematico?.(m.authorId, bot) ?? null;
    // Lo que pagaron los ex de esta Vocaloid es para su nuevo espos@ (1 dic. 2026).
    const acumulado = this.d.pensiones?.entregarAcumulado(bot, m.authorId) ?? 0;
    this.d.log(`💍 ${m.authorName} se casó con ${name} (+${gained} XP${sobre ? `, ${sobre}` : ""})`);
    this.d.ambient?.({
      tipo: "boda",
      situacion: `${m.authorName} acaba de adivinar la adivinanza de ${name} y quedaron casados por 24 horas (las bodas del servidor son un juego).`,
      bots: (BOT_IDS as readonly string[]).includes(bot) ? [bot as BotId] : [],
      comenta: "otro",
    });

    // En el hilo: quien gano y la respuesta; despues se cierra.
    await this.say(bot, m.channelId, `💍 ¡<@${m.authorId}> lo adivinó! La respuesta era **${answer}**. ¡Gracias por jugar, Papus!`, m.messageId, [m.authorId]).catch((e) => logError("boda (hilo)", e));
    await this.closeThread(r);

    await this.giveRole(bot, m.authorId).catch((e) => logError("rol de boda", e));
    if (change) await this.d.levelsDiscord.handle(change, {}, { quiet: true }).catch((e) => logError("nivel por boda", e));

    const banner = await this.banner(boda.id, bot, m.authorId, m.authorName, before, after, gained, mult).catch((e) => (logError("banner de boda", e), null));
    const ch = await this.d.sendable(bot, r.channelId);
    await ch.send({
      content:
        this.d.phrases.pick(bot, "boda_acierto", { papu: `<@${m.authorId}>` }) +
        (sobre ? `\n🎁 Regalo de bodas: **${sobre}** (ábrelo en la tienda → Sobres).` : "") +
        (acumulado > 0 ? `\n${this.d.phrases.pick("divorcio", "acumulado", { papu: `<@${m.authorId}>`, vocaloid: name, monedas: acumulado })}` : "") +
        (this.d.beneficios?.texto(bot) ? `\n💝 **Beneficio de tu boda** (mientras dure): ${this.d.beneficios.texto(bot)}.` : "") +
        this.avisoTrato(bot),
      files: banner ? [new AttachmentBuilder(banner, { name: "boda.png" })] : [],
      reply: { messageReference: r.messageId, failIfNotExists: false },
      allowedMentions: { users: [m.authorId], repliedUser: false },
    });
    await this.d.report(`💍 <@${m.authorId}> se casó con ${name} hasta el ${this.until(Date.now() + this.w.settings.horas * 3_600_000)} (+${gained} XP, cuota reiniciada).`);
  }

  /** Nadie acerto a tiempo: la chica se despide (frase fija) y revela la respuesta en el hilo. */
  private async closeUnanswered(r: ActiveRiddle): Promise<void> {
    const answer = this.w.riddleOf(r).respuestas[0]!;
    const ch = await this.d.sendable(r.bot, r.channelId);
    await ch.send({ content: this.d.phrases.pick(r.bot, "boda_desierta"), reply: { messageReference: r.messageId, failIfNotExists: false }, allowedMentions: { parse: [] } });
    if (r.threadId) {
      const t = await this.d.sendable(r.bot, r.threadId).catch(() => null);
      await t?.send({ content: `⌛ Se acabó el tiempo. La respuesta era **${answer}**. ¡A la próxima, Papus!`, allowedMentions: { parse: [] } }).catch(() => {});
    }
    await this.closeThread(r);
  }

  private async closeThread(r: ActiveRiddle): Promise<void> {
    if (!r.threadId) return;
    const thread = await this.d.clients.neru!.channels.fetch(r.threadId).catch(() => null);
    if (!thread?.isThread()) return;
    await thread.setLocked(true).catch((e) => logError("cerrar hilo de boda", e));
    await thread.setArchived(true).catch((e) => logError("cerrar hilo de boda", e));
  }

  /** /boda de GyroP o un Mod: la chica elegida (o la siguiente del mazo) deja su adivinanza ya, sin horario ni gastar las del dia. */
  async boda(i: ChatInputCommandInteraction): Promise<void> {
    if (!this.d.owners.has(i.user.id) && !(await this.d.isStaff?.(i.user.id))) return this.bodaMembresia(i);
    const chosen = i.options.getString("vocaloid") as BrideId | null;
    if (this.w.pendingLaunch()) return void (await i.reply({ content: "Hay una boda lanzada por un Papu que sale en unos minutos. Espera a que termine.", flags: MessageFlags.Ephemeral }));
    const active = this.w.active();
    if (active) {
      return void (await i.reply({ content: `Ya hay una adivinanza abierta de ${this.girlName(active.bot)} (cierra ${this.until(active.endsAt)}). Espera a que termine.`, flags: MessageFlags.Ephemeral }));
    }
    if (chosen && !this.d.online.includes(chosen)) return void (await i.reply({ content: `${this.girlName(chosen)} no está conectada.`, flags: MessageFlags.Ephemeral }));
    const married = chosen ? this.w.weddings().find((x) => x.bot === chosen) : null;
    if (married) {
      return void (await i.reply({ content: `${this.girlName(chosen!)} está ${genderWords(this.w.settings, chosen!).casado} con ${married.name} hasta el ${this.until(married.endsAt)}. Elige a otra.`, flags: MessageFlags.Ephemeral }));
    }
    if (chosen && this.w.ocupada(chosen)) return void (await i.reply({ content: `${this.girlName(chosen)} espera la respuesta de su espos@ para renovar los votos. Elige a otra.`, flags: MessageFlags.Ephemeral }));
    const bot = this.w.pickBride(this.d.online, chosen);
    if (!bot) return void (await i.reply({ content: "No hay ningún Vocaloid libre y conectado ahora.", flags: MessageFlags.Ephemeral }));
    if (this.busy) return void (await i.reply({ content: "Estoy revisando las bodas; inténtalo en unos segundos.", flags: MessageFlags.Ephemeral }));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    this.busy = true;
    try {
      await this.open(bot, "manual");
    } finally {
      this.busy = false;
    }
    await i.editReply(`¡Listo! ${this.girlName(bot)} dejó su adivinanza en #${this.w.settings.canal}. No gastó ninguna de las del día.`);
  }

  /**
   * /boda de un Papu con membresía (PLAN §2; Atún y más): Teto avisa al momento a los 💍 Rizzler y la adivinanza sale
   * `lanzar.bodaEsperaMin` minutos después, para que todos lleguen a tiempo. Quien la lanza juega como todos.
   * Elegir a la Vocaloid es de 📱 Celular y más; si no, sale al azar.
   */
  private async bodaMembresia(i: ChatInputCommandInteraction): Promise<void> {
    const l = this.d.lanzar;
    const reply = (content: string) => i.reply({ content, flags: MessageFlags.Ephemeral });
    if (!l) return void (await reply("¡Eso solo lo usan GyroP y los admins! 🥖"));
    const n = await l.nivel(i.user.id);
    const day = dayKey(new Date(), this.d.timeZone);
    const via = viaLanzamiento(l, n, 0, i.user.id, "boda", day, day);
    if (!via) {
      const dia = n?.bodas.dia ?? 0;
      return void (await reply(
        dia
          ? `Ya lanzaste tus **${dia}** ${dia === 1 ? "boda" : "bodas"} de hoy. ¡Mañana hay más! 💍`
          : "Lanzar bodas es un beneficio de las **membresías** de Ko-fi, desde 🐟 Atún. Mira #💎・membresías. 💍",
      ));
    }
    if (this.w.pendingLaunch() || this.w.active()) return void (await reply("Ya hay una adivinanza abierta (o a punto de salir). Espera a que termine. 💍"));
    let chosen = i.options.getString("vocaloid") as BrideId | null;
    let nota = "";
    if (chosen && !via.elige) {
      nota = `\n-# Con ${n ? `${n.emoji} ${n.nombre}` : "tu nivel"} la Vocaloid sale al azar (elegirla es de 📱 Celular y más).`;
      chosen = null;
    }
    if (chosen) {
      if (!this.d.online.includes(chosen)) return void (await reply(`${this.girlName(chosen)} no está conectada.`));
      const married = this.w.weddings().find((x) => x.bot === chosen);
      if (married) return void (await reply(`${this.girlName(chosen)} está ${genderWords(this.w.settings, chosen).casado} con ${married.name} hasta el ${this.until(married.endsAt)}. Elige a otra.`));
      if (this.w.ocupada(chosen)) return void (await reply(`${this.girlName(chosen)} espera la respuesta de su espos@ para renovar los votos. Elige a otra.`));
    }
    const bot = this.w.pickBride(this.d.online, chosen);
    if (!bot) return void (await reply("No hay ningún Vocaloid libre y conectado ahora. 💍"));
    const channel = findTextChannel(this.d.guild(), this.w.settings.canal);
    if (!channel) return void (await reply(`No encuentro #${this.w.settings.canal}.`));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const espera = (this.d.lanzar?.membresias.settings.lanzar.bodaEsperaMin ?? 4) * 60_000;
    const at = Date.now() + espera;
    l.membresias.anotarLanzamiento(i.user.id, via.key, via.day);
    this.w.setPendingLaunch({ bot, userId: i.user.id, at, nivel: n ? `${n.emoji} ${n.nombre}` : "" });
    // Aviso a los 💍 Rizzler: lo da Teto (puede etiquetar roles).
    const ping = avisoPing(this.d.guild(), "bodas");
    const teto = await this.d.sendable("teto", channel.id).catch(() => null);
    await teto
      ?.send({
        content: `${ping ? `🔔 ${ping.mention} ` : ""}💍 <@${i.user.id}>${n ? ` (${n.emoji} ${n.nombre})` : ""} lanzó una boda con **${this.girlName(bot)}**: la adivinanza sale aquí <t:${Math.floor(at / 1000)}:R>. ¡Prepárense!`,
        allowedMentions: ping ? { roles: [ping.roleId] } : { parse: [] },
      })
      .catch((e) => logError("aviso de boda lanzada", e));
    await this.d.report(`💍 <@${i.user.id}> lanzó una boda con ${this.girlName(bot)} (sale en ${espera / 60_000} min).`);
    await i.editReply(`💍 ¡Listo! Avisé a los Rizzler: **${this.girlName(bot)}** deja su adivinanza en <#${channel.id}> <t:${Math.floor(at / 1000)}:R>. Tú también juegas: ¡prepárate!${nota}`);
  }

  // ───────────────────────── divorcio ─────────────────────────

  /** /divorcio: pide confirmacion con un boton (solo lo ve quien lo usa). */
  async divorcio(i: ChatInputCommandInteraction): Promise<void> {
    const wed = this.w.weddingOf(i.user.id);
    if (!wed) {
      return void (await i.reply({ content: "No estás casad@ con ninguna Vocaloid. Para casarte, adivina la próxima adivinanza en #general. 💍", flags: MessageFlags.Ephemeral }));
    }
    const name = this.girlName(wed.bot);
    const pen = this.d.pensiones;
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`boda:divorcio:${wed.id}`).setLabel(`Sí, divorciarme de ${name}`).setStyle(ButtonStyle.Danger),
    );
    let extra = "";
    if (pen) {
      const q = pen.cotizar(i.user.id);
      const p = pen.p;
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`boda:divorcio:${wed.id}:soborno`)
          .setLabel(q.soborno > 0 ? `Divorciarme y sobornar a Gallerian (${q.soborno} Shaulitas)` : "Divorciarme y sobornar a Gallerian (gratis)")
          .setEmoji("🤫")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!pen.puedeSobornar(i.user.id)),
      );
      extra =
        `\n\n⚖️ **Pasa por el Tribunal de Gallerian.** Sería tu divorcio **n.º ${q.n}** del mes: pensión de **${q.monto} Shaulitas** (${comidaTexto(p, wed.bot, q.monto)}) para ${acreedoraDe(this.w.settings, wed.bot)}, en ${p.cuotas} cuotas diarias. ` +
        `Neru cobra de tus Shaulitas y, si no te alcanzan, te embarga el ${Math.round(p.embargo * 100)} % de lo que ganes hasta ponerte al día. Cada divorcio más del mes la multiplica ×${p.multiplica}.` +
        `\n🤫 **Soborno:** ${q.soborno > 0 ? `pagas ${q.soborno} Shaulitas a Gallerian` : "no cuesta nada"}; la pensión baja a la mitad, pero hay un ${Math.round(p.soborno.descubre * 100)} % de que ${name} se entere y se duplique.` +
        `\n💔 Tampoco juegas la adivinanza de revancha de ${name}.`;
    }
    await i.reply({
      content: `¿Seguro? Te divorcias de **${name}**: conservas la XP y la cuota que ganaste, pero pierdes el rol, y con ${genderWords(this.w.settings, wed.bot).el} no puedes volver a jugar hasta ${this.w.settings.diasSinRepetir} días después de tu boda. Dejará otra adivinanza. No se puede deshacer.${extra}`,
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
  }

  /** Botones de las bodas. Devuelve false si el boton no es de aqui. */
  async button(i: ButtonInteraction): Promise<boolean> {
    const [kind, action, id, opcion] = i.customId.split(":");
    if (kind === "boda" && action === "renovar") {
      await this.botonRenovar(i, Number(id), opcion);
      return true;
    }
    if (kind === "boda" && action === "bento") {
      await this.botonBento(i, Number(id), opcion === "si");
      return true;
    }
    if (kind !== "boda" || action !== "divorcio") return false;
    const wed = this.w.weddingOf(i.user.id);
    if (!wed || String(wed.id) !== id) {
      await i.update({ content: "Esa boda ya terminó. 💍", components: [] });
      return true;
    }
    const soborno = opcion === "soborno";
    if (soborno && this.d.pensiones && !this.d.pensiones.puedeSobornar(i.user.id)) {
      await i.update({ content: "Ya no te alcanzan las Shaulitas para el soborno. Usa /divorcio otra vez.", components: [] });
      return true;
    }
    const done = this.w.divorce(i.user.id)!;
    const name = this.girlName(done.bot);
    const pension = this.d.pensiones?.crear(done, soborno) ?? null;
    const cobro = pension ? this.d.pensiones!.cobrar(pension.pension.id) : null;
    await i.update({
      content:
        `Listo: te divorciaste de ${name}. Conservas tu XP y tu cuota. Con ${genderWords(this.w.settings, done.bot).el} vuelves a jugar en ${this.w.settings.diasSinRepetir} días desde tu boda.` +
        (pension ? `\n⚖️ Pensión: **${pension.pension.total} Shaulitas**${cobro?.cobrado ? ` (Neru ya cobró ${cobro.cobrado})` : ""}. Mira la sentencia en #${this.w.settings.canal}.` : ""),
      components: [],
    });
    this.d.log(`💔 ${done.name} se divorció de ${name}`);
    this.d.ambient?.({
      tipo: "divorcio",
      situacion: `${done.name} se acaba de divorciar de ${name} antes de que terminara su boda de 24 horas (las bodas del servidor son un juego). Si tú eres ${name}, haz un drama exagerado y en broma.`,
      bots: (BOT_IDS as readonly string[]).includes(done.bot) ? [done.bot as BotId] : [],
      comenta: "involucrado",
    });
    await this.removeEndedRoles().catch((e) => logError("rol de boda (divorcio)", e));
    const channel = findTextChannel(this.d.guild(), this.w.settings.canal);
    if (channel) {
      // La foto de la boda, rota (GyroP, 1 dic. 2026).
      const foto = pension ? await this.fotoRota(done).catch((e) => (logError("foto rota", e), null)) : null;
      const ch = await this.d.sendable(done.bot, channel.id);
      await ch.send({
        content: this.d.phrases.pick(done.bot, "boda_divorcio", { papu: `<@${i.user.id}>` }),
        files: foto ? [new AttachmentBuilder(foto, { name: "divorcio.gif" })] : [],
        allowedMentions: { users: [i.user.id] },
      });
      if (pension) await this.sentencia(channel.id, done, pension.pension, pension.costoSoborno !== null).catch((e) => logError("sentencia de divorcio", e));
    }
    if (cobro) await this.publicarCobro(cobro, true).catch((e) => logError("primer cobro de pensión", e));
    await this.d.report(`💔 <@${i.user.id}> se divorció de ${name}${pension ? ` (pensión ${pension.pension.total} Shaulitas${pension.pension.soborno ? `, soborno ${pension.pension.soborno}` : ""})` : ""}. Deja otra adivinanza.`);
    // La nueva adivinanza sale ya (o cuando se cierre la que este abierta).
    await this.tick().catch((e) => logError("bodas (tras divorcio)", e));
    return true;
  }

  // ───────────────────────── beneficios ─────────────────────────

  /**
   * Mensaje con XP de un Papu (src/discord/app.ts). Casado con Miku: cada `cada` mensajes de su boda, `monedas`
   * Shaulitas y Miku reacciona 🩵 a ese mensaje.
   */
  async onMensaje(userId: string, channelId: string, messageId: string): Promise<void> {
    const b = this.d.beneficios;
    const cada = b?.valor(userId, "miku", "cada");
    if (!b || !cada || !this.d.monedas) return;
    const wed = this.w.weddingOf(userId);
    if (!wed) return;
    const n = this.w.contarMensaje(wed.id);
    if (n % cada !== 0) return;
    const monedas = b.valor(userId, "miku", "monedas") ?? cada;
    this.d.monedas(userId, monedas, `boda con Miku (${n} mensajes)`);
    await this.react("miku", channelId, messageId, "🩵");
  }

  // ───────────────────────── pensión ─────────────────────────

  /** Lo que el Papu ve en el texto: la Vocaloid o, para Kaito, Piña. */
  private acreedora(bot: BrideId): string {
    return acreedoraDe(this.w.settings, bot);
  }

  /** El banner de su boda, rasgado en dos (con cuánto duró y el récord del servidor). */
  private async fotoRota(w: Wedding): Promise<Buffer> {
    const after = this.d.levels.snapshot(w.userId);
    const before = { ...after, xp: Math.max(0, after.xp - w.xp) };
    const banner = await this.banner(w.id, w.bot, w.userId, w.name, before, after, w.xp, 1);
    const dur = (w.divorcedAt ?? Date.now()) - w.startedAt;
    const rec = this.w.recordDivorcio();
    const record = rec === null ? null : rec >= dur ? "¡Nuevo récord del servidor!" : `Récord del servidor: ${duracionTexto(rec)}`;
    return fotoRotaGif({ banner, duracion: duracionTexto(dur), record });
  }

  /** Gallerian (lo hace Kaito, como en el Tribunal) dicta la pensión en #general; Kaito se disculpa con Piña si era él. */
  private async sentencia(channelId: string, w: Wedding, p: Pension, sobornó: boolean): Promise<void> {
    const ch = await this.d.sendable("kaito", channelId).catch(() => this.d.sendable("teto", channelId));
    const papu = `<@${w.userId}>`;
    const lines = [this.d.phrases.pick("divorcio", "sentencia", { papu, vocaloid: this.acreedora(w.bot), monedas: p.total, comida: comidaTexto(this.w.settings.pension!, w.bot, p.total) })];
    if (sobornó && p.soborno === "cubierto") lines.push(this.d.phrases.pick("divorcio", "soborno_cubierto", { papu }));
    if (sobornó && p.soborno === "descubierto") lines.push(this.d.phrases.pick("divorcio", "soborno_descubierto", { papu, vocaloid: this.girlName(w.bot) }));
    if (w.bot === "kaito") lines.push(this.d.phrases.pick("divorcio", "kaito_disculpa", { papu }));
    await ch.send({ content: lines.join("\n"), allowedMentions: { users: [w.userId] } });
  }

  /** Cobro diario de las pensiones (a la hora de cobro de México). */
  private async cobrosDelDia(): Promise<void> {
    const pen = this.d.pensiones;
    if (!pen) return;
    for (const p of pen.porCobrar()) {
      const c = pen.cobrar(p.id);
      if (c) await this.publicarCobro(c, false).catch((e) => logError("cobro de pensión", e));
    }
  }

  /**
   * Recibo de Neru en #casino, el chisme de Miku en #general («le quitó X Shaulitas a su ex malagradecid@») y el rol
   * de deudor@ mientras debe. Un día sin nada cobrado ni embargado no publica nada (salvo el primero).
   */
  private async publicarCobro(c: Cobro, primero: boolean): Promise<void> {
    const pen = this.d.pensiones!;
    const p = c.pension;
    const papu = `<@${p.userId}>`;
    const acreedora = this.acreedora(p.bot);
    const pagadoHoy = c.cobrado + c.embargado;
    await this.rolDeudor(p, !c.saldada).catch((e) => logError("rol de deudor", e));
    if (!pagadoHoy && !primero && !c.saldada) return;
    const casino = findTextChannel(this.d.guild(), pen.p.canalCobros);
    if (casino) {
      const mb = await this.d.guild().members.fetch(p.userId).catch(() => null);
      const neruFig = path.join(ASSETS, "neru_figura.png");
      const recibo = await reciboPng({
        papu: stripNickTag(mb?.displayName ?? "Papu"),
        acreedora,
        cuota: c.atrasado > 0 && p.cuotaN >= pen.p.cuotas ? "Cuota atrasada" : `Cuota ${p.cuotaN} de ${pen.p.cuotas}`,
        comida: comidaTexto(pen.p, p.bot, pagadoHoy || c.saldo),
        cobrado: c.cobrado,
        embargado: c.embargado,
        saldo: c.saldo,
        saldada: c.saldada,
        fecha: new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", timeZone: this.d.timeZone }).format(new Date()),
        neru: existsSync(neruFig) ? readFileSync(neruFig) : null,
      }).catch((e) => (logError("recibo de pensión", e), null));
      const texto = [
        pagadoHoy > 0
          ? this.d.phrases.pick("divorcio", "cobro", { papu, monedas: pagadoHoy, acreedora })
          : `🧾 ${papu}, hoy no tenías Shaulitas para la pensión de ${acreedora}. Te embargo el ${Math.round(pen.p.embargo * 100)} % de lo que ganes hasta ponerte al día.`,
        c.saldada ? this.d.phrases.pick("divorcio", "saldada", { papu, acreedora }) : "",
      ].filter(Boolean);
      const ch = await this.d.sendable("neru", casino.id);
      await ch.send({ content: texto.join("\n"), files: recibo ? [new AttachmentBuilder(recibo, { name: "recibo.png" })] : [], allowedMentions: { users: [p.userId] } });
    }
    if (pagadoHoy > 0) {
      const general = findTextChannel(this.d.guild(), this.w.settings.canal);
      if (general) {
        const ch = await this.d.sendable("miku", general.id).catch(() => this.d.sendable("teto", general.id));
        await ch.send({ content: this.d.phrases.pick("divorcio", "presume", { vocaloid: this.girlName(p.bot), monedas: pagadoHoy, ex: papu }), allowedMentions: { parse: [] } });
      }
    }
  }

  /** Rol de deudor@ (o Divorciador@ serial) mientras debe; Teto lo crea, lo da y lo quita. */
  private async rolDeudor(p: Pension, debe: boolean): Promise<void> {
    const pen = this.d.pensiones!;
    const guild = await this.tetoGuild();
    const name = rolDeudor(pen.p, p.bot, p.divorcioN);
    let role = guild.roles.cache.find((x) => channelKey(x.name) === channelKey(name));
    if (debe) {
      role ??= await guild.roles.create({ name, colors: { primaryColor: 0x8a8a8a }, permissions: [], mentionable: false, hoist: false, reason: "Debe una pensión de divorcio" });
      await guild.members.addRole({ user: p.userId, role: role.id, reason: "Debe una pensión de divorcio" });
      return;
    }
    // Si todavía debe otra pensión con el mismo rol, se lo deja.
    if (!role || pen.deudas(p.userId).some((x) => rolDeudor(pen.p, x.bot, x.divorcioN) === name)) return;
    await guild.members.removeRole({ user: p.userId, role: role.id, reason: "Pagó la pensión" }).catch(() => {});
    if (!pen.activas().some((x) => rolDeudor(pen.p, x.bot, x.divorcioN) === name)) await role.delete("Nadie debe esta pensión").catch(() => {});
  }

  // ───────────────────────── rol ─────────────────────────

  private async tetoGuild(): Promise<Guild> {
    return this.d.clients.teto!.guilds.fetch(this.d.guild().id);
  }

  /**
   * Rol "<corazón> Espos@ de <chica>": Teto lo crea con el color de la chica, lo más arriba que puede (asi el color se
   * ve), pero siempre bajo el rol de Neru: si quedara encima, Neru no podria silenciar a los casados (caso real del
   * 22 oct. 2026). Uno que ya existe y quedo sobre Neru se baja.
   */
  private async giveRole(bot: BrideId, userId: string): Promise<void> {
    const guild = await this.tetoGuild();
    const name = weddingRole(this.w.settings, bot);
    let role = guild.roles.cache.find((x) => channelKey(x.name) === channelKey(name));
    const created = !role;
    if (!role) {
      role = await guild.roles.create({ name, colors: { primaryColor: this.colorOf(bot) }, permissions: [], mentionable: false, hoist: false, reason: "Boda con una Vocaloid (24 h)" });
    }
    // Bajo los 🎨 colores propios de /color, que mandan sobre todo (GyroP, 8 dic. 2026).
    await ubicarRolDeJuego(guild, role, this.d.clients.neru?.user?.id, created, "rol de boda");
    await guild.members.addRole({ user: userId, role: role.id, reason: `Se casó con ${this.girlName(bot)} (24 h)` });
  }

  // ───────────────────────── renovación de votos (3 dic. 2026) ─────────────────────────

  /** «🎁 Para tu tarjeta: …» con los premios que se dieron (título, anillo, fondo de novios). */
  private textoPremios(ids: readonly string[]): string {
    if (!ids.length) return "";
    const nombres = ids.map((id) => `**${this.d.objetoNombre?.(id) ?? id}**`);
    return `\n🎁 Para tu tarjeta: ${nombres.join(", ")}.`;
  }

  /** Bodas que terminaron solas: premios por los días, propuesta de renovar (o luna de miel cumplida) y lo vencido. */
  private async renovaciones(): Promise<void> {
    const rv = this.d.renovaciones;
    if (!rv) return;
    for (const w of rv.porOfrecer()) {
      const res = rv.terminar(w);
      const premios = this.textoPremios(res.premios);
      if (res.kind === "cumplida") {
        const channel = findTextChannel(this.d.guild(), this.w.settings.canal);
        if (!channel) continue;
        const ch = await this.d.sendable(w.bot, channel.id).catch(() => this.d.sendable("teto", channel.id));
        await ch.send({ content: `${this.d.phrases.pick("renovacion", "cumplida", { papu: `<@${w.userId}>`, n: w.racha })}${premios}\n-# ${this.girlName(w.bot)} vuelve a las adivinanzas.`, allowedMentions: { users: [w.userId] } });
        this.d.log(`💍 ${w.name} cumplió ${w.racha} días con ${this.girlName(w.bot)}`);
        continue;
      }
      await this.publicarOferta(res.ren, premios).catch((e) => logError("propuesta de renovación", e));
    }
    // Las reabiertas por GyroP (o las que Discord no dejó publicar).
    for (const r of rv.sinPublicar()) await this.publicarOferta(r, "").catch((e) => logError("propuesta de renovación (reabierta)", e));
    for (const r of rv.anillos()) await this.avisarAnillo(r).catch((e) => logError("anillo de renovación", e));
    for (const r of rv.vencer()) await this.cerrarRenovacion(r, r.estado === "vencida" ? "vencida" : r.estado === "fallo" ? "fallo" : "tarde").catch((e) => logError("cerrar renovación", e));
    await this.mostrarSala(rv.hayPendientes()).catch((e) => logError("canal de renovación", e));
  }

  /**
   * La propuesta (6 dic. 2026, GyroP): Teto deja en #renovación-de-votos el mensaje con «Mostrar la pregunta» (lo atiende
   * el bot de la nube: los botones de Miku y Luka irían al worker, que no sabe de renovaciones) y la Vocaloid la propone
   * en #general con un botón de enlace a ese mensaje (un enlace no pasa por ningún bot).
   */
  private async publicarOferta(ren: Renovacion, premios: string): Promise<void> {
    const rv = this.d.renovaciones!;
    const general = findTextChannel(this.d.guild(), this.w.settings.canal);
    const sala = await this.sala();
    if (!general || !sala) return;
    await this.mostrarSala(true);
    const name = this.girlName(ren.bot);
    const papu = `<@${ren.userId}>`;
    const salaMsg = await sala.send({ ...this.mensajeSala(ren), allowedMentions: { parse: [] } });
    rv.setSala(ren.bodaId, salaMsg.id);
    const ch = await this.d.sendable(ren.bot, general.id).catch(() => this.d.sendable("teto", general.id));
    const msg = await ch.send({
      content: `${this.d.phrases.pick("renovacion", "oferta", { papu, n: ren.racha })}${premios}\n-# ${this.lineaGeneral(ren, sala.id)}`,
      components: [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(salaMsg.url).setLabel("Ir a renovar").setEmoji("💍"))],
      allowedMentions: { users: [ren.userId] },
    });
    rv.setMensaje(ren.bodaId, general.id, msg.id);
    // Reabierta: el rol se había quitado al vencer; vuelve mientras espera.
    if (ren.reabierta) await this.giveRole(ren.bot, ren.userId).catch((e) => logError("rol de boda (reabierta)", e));
    this.d.log(`💍 ${name} le propuso renovar a ${ren.userId} (día ${ren.racha} cumplido${ren.reabierta ? ", reabierta" : ""})`);
  }

  /** El mensaje de Teto en #renovación-de-votos: plazo (alargado si se gastó un Anillo de Margarita) y «Mostrar la pregunta». */
  private mensajeSala(ren: Renovacion) {
    const rv = this.d.renovaciones!;
    const name = this.girlName(ren.bot);
    const papu = `<@${ren.userId}>`;
    const hasta = Math.floor(ren.hasta / 1000);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`boda:renovar:${ren.bodaId}`).setLabel("Mostrar la pregunta").setEmoji("💍").setStyle(ButtonStyle.Primary));
    const a = rv.anillo;
    return {
      content:
        `💒 **Renovación de votos: ${papu} y ${name}** (día ${ren.racha} cumplido)\n` +
        `Solo ${papu} puede tocar el botón, hasta <t:${hasta}:t> (<t:${hasta}:R>)${ren.anillo && a ? `, alargado por ${a.emoji} **${a.nombre}**` : ""}. Al tocarlo sale una pregunta sobre ${name}: **${rv.settings.segundos} segundos** y una sola oportunidad. ` +
        `Si acierta, la boda y su beneficio siguen 24 h más.`,
      components: [row],
    };
  }

  /** La línea chica de la propuesta en #general (el plazo y dónde se renueva). */
  private lineaGeneral(ren: Renovacion, salaId: string): string {
    const hasta = Math.floor(ren.hasta / 1000);
    return `${ren.reabierta ? "Teto reabrió tu renovación: la anterior falló por culpa nuestra. " : ""}Solo <@${ren.userId}> puede renovar, hasta <t:${hasta}:t> (<t:${hasta}:R>), en <#${salaId}>: ahí sale la pregunta sobre ${this.girlName(ren.bot)}.`;
  }

  /**
   * Anillo de Margarita (8 dic. 2026): no apareció a tiempo y se le gastó solo. Se actualizan los dos mensajes de la
   * propuesta (botón intacto) y la Vocaloid le avisa en #general con @.
   */
  private async avisarAnillo(ren: Renovacion): Promise<void> {
    const a = this.d.renovaciones?.anillo;
    if (!a) return;
    const sala = await this.sala().catch(() => null);
    if (sala && ren.salaMessageId) {
      const msg = await sala.messages.fetch(ren.salaMessageId).catch(() => null);
      if (msg) await msg.edit({ ...this.mensajeSala(ren), allowedMentions: { parse: [] } }).catch(() => {});
    }
    const name = this.girlName(ren.bot);
    const hasta = Math.floor(ren.hasta / 1000);
    if (ren.channelId && ren.messageId) {
      const ch = await this.d.sendable(ren.bot, ren.channelId).catch(() => null);
      const msg = ch && "messages" in ch ? await ch.messages.fetch(ren.messageId).catch(() => null) : null;
      if (msg && sala) await msg.edit({ content: `${msg.content.split("\n-# ")[0]}\n-# ${this.lineaGeneral(ren, sala.id)}`, allowedMentions: { parse: [] } }).catch(() => {});
      await ch
        ?.send({
          content: `${a.emoji} <@${ren.userId}>, no llegaste a renovar con ${name}, pero tu **${a.nombre}** se gastó solo: tienes ${a.horas} h más, hasta <t:${hasta}:f> (<t:${hasta}:R>)${sala ? `, en <#${sala.id}>` : ""}.`,
          allowedMentions: { users: [ren.userId] },
        })
        .catch(() => {});
    }
    this.d.log(`${a.emoji} Se gastó el ${a.nombre} de ${ren.userId}: renovación con ${name} hasta ${new Date(ren.hasta).toISOString()}`);
  }

  /** #renovación-de-votos: Teto lo crea si falta, oculto y de solo lectura, justo debajo de #general. */
  private async sala(): Promise<TextChannel | null> {
    const g = await this.tetoGuild();
    const nombre = this.d.renovaciones?.settings.canal ?? CANAL_RENOVACION;
    const found = g.channels.cache.find((c) => c.type === ChannelType.GuildText && channelKey(c.name) === channelKey(nombre));
    if (found) return found as TextChannel;
    const general = findTextChannel(g, this.w.settings.canal);
    const me = g.members.me;
    const ch = await g.channels.create({
      name: nombre,
      type: ChannelType.GuildText,
      topic: "Aquí se renuevan los votos de las bodas. Solo se ve mientras alguien puede renovar; escriben los bots.",
      parent: general?.parentId ?? null,
      position: general ? general.position + 1 : undefined,
      permissionOverwrites: [
        { id: g.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.CreatePublicThreads, PermissionFlagsBits.CreatePrivateThreads] },
        ...(me ? [{ id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks] }] : []),
      ],
      reason: "Renovación de votos de las bodas (GyroP, 6 dic. 2026)",
    });
    this.salaAbierta = false;
    await this.d.report(`💒 Creé el canal <#${ch.id}> para renovar los votos: está oculto y se muestra a todos solo mientras alguien puede renovar. Revisa su lugar en la lista.`);
    return ch;
  }

  /** Visible para todos (solo lectura) mientras alguien puede renovar; oculto el resto del tiempo. */
  private salaAbierta: boolean | null = null;
  private async mostrarSala(abierta: boolean): Promise<void> {
    if (this.salaAbierta === abierta) return;
    const ch = await this.sala();
    if (!ch) return;
    await ch.permissionOverwrites.edit(
      ch.guild.roles.everyone,
      { ViewChannel: abierta, ReadMessageHistory: abierta, SendMessages: false, CreatePublicThreads: false, CreatePrivateThreads: false },
      { reason: abierta ? "Alguien puede renovar sus votos" : "Nadie puede renovar ahora" },
    );
    this.salaAbierta = abierta;
  }

  /** Quita los botones de la propuesta (#general) y del mensaje de Teto (#renovación-de-votos) y deja cómo terminó. */
  private async editarPropuesta(r: Renovacion, linea: string): Promise<void> {
    if (r.channelId && r.messageId) {
      const ch = await this.d.sendable(r.bot, r.channelId).catch(() => null);
      const msg = ch && "messages" in ch ? await ch.messages.fetch(r.messageId).catch(() => null) : null;
      if (msg) await msg.edit({ content: `${msg.content.split("\n-# ")[0]}\n-# ${linea}`, components: [], allowedMentions: { parse: [] } }).catch(() => {});
    }
    if (r.salaMessageId) {
      const sala = await this.sala().catch(() => null);
      const msg = await sala?.messages.fetch(r.salaMessageId).catch(() => null);
      if (msg) await msg.edit({ content: `${msg.content.split("\n")[0]}\n${linea}`, components: [], allowedMentions: { parse: [] } }).catch(() => {});
    }
  }

  /** La renovación no se dio (falló, no respondió o no tocó el botón): su frase y la boda termina. */
  private async cerrarRenovacion(r: Renovacion, grupo: "fallo" | "tarde" | "vencida"): Promise<void> {
    const name = this.girlName(r.bot);
    await this.editarPropuesta(r, grupo === "vencida" ? `Nadie tocó «Renovar». ${name} vuelve a las adivinanzas.` : `No se renovó. ${name} vuelve a las adivinanzas.`);
    if (r.channelId) {
      const ch = await this.d.sendable(r.bot, r.channelId).catch(() => null);
      await ch?.send({ content: this.d.phrases.pick("renovacion", grupo, { papu: `<@${r.userId}>` }), allowedMentions: { parse: [] } }).catch(() => {});
    }
    this.d.log(`💔 No se renovó la boda de ${r.userId} con ${name} (${grupo})`);
    await this.removeEndedRoles().catch((e) => logError("rol de boda (renovación)", e));
    if (this.d.renovaciones) await this.mostrarSala(this.d.renovaciones.hayPendientes()).catch((e) => logError("canal de renovación", e));
  }

  /** «Mostrar la pregunta» (sin opción: sale la pregunta) o una de sus 4 respuestas. */
  private async botonRenovar(i: ButtonInteraction, bodaId: number, opcion: string | undefined): Promise<void> {
    const rv = this.d.renovaciones;
    if (!rv) {
      await i.reply({ content: "La renovación de votos no está activa.", flags: MessageFlags.Ephemeral });
      return;
    }
    if (opcion === undefined) {
      const res = rv.empezar(bodaId, i.user.id);
      if (res.kind === "no_es") return void (await i.reply({ content: "Esta renovación es para su espos@, no para ti. 💍", flags: MessageFlags.Ephemeral }));
      if (res.kind === "vencida") return void (await i.reply({ content: "Ya pasó el plazo para renovar. 🕯️", flags: MessageFlags.Ephemeral }));
      if (res.kind === "ya") return void (await i.reply({ content: "Ya usaste tu oportunidad de renovar.", flags: MessageFlags.Ephemeral }));
      const r = rv.get(bodaId)!;
      await i.reply({ ...this.preguntaRenovacion(bodaId, r.bot, res), flags: MessageFlags.Ephemeral });
      return;
    }
    const res = rv.responder(bodaId, i.user.id, Number(opcion));
    if (res.kind === "no_es" || res.kind === "ya") return void (await i.update({ content: "Esa pregunta ya terminó. 💍", components: [] }));
    const name = this.girlName(res.ren.bot);
    if (res.kind === "renovada") {
      // Renovar regala el sobre temático de la Vocaloid, igual que casarse de nuevo (idea de los Papus, 8 dic. 2026).
      const sobre = this.d.sobreTematico?.(i.user.id, res.ren.bot) ?? null;
      const regalo = sobre ? `\n🎁 Regalo de renovación: **${sobre}** (ábrelo en la tienda → Sobres).` : "";
      // Renovar también reinicia la cuota del día, como la boda (GyroP, 8 dic. 2026).
      this.d.quota.reset(i.user.id);
      // Y da la misma XP de regalo que casarse (GyroP, 9 dic. 2026); sin XP con 2+ machetazos, como la boda.
      const ls = this.d.levels.settings;
      const before = this.d.levels.snapshot(i.user.id);
      const pedida = this.d.levels.canEarn(i.user.id) ? weddingXp(this.w.settings, ls, before.xp, this.d.levels.multiplier(), before.prestige) : 0;
      const { xp: gained, change } = this.d.levels.grant(i.user.id, pedida, Date.now(), true);
      this.w.setXp(res.boda.id, gained);
      const xpTxt = gained > 0 ? ` (+${gained.toLocaleString("es-MX")} XP)` : "";
      await i.update({ content: `✅ ¡Correcto! Renovaste con ${name}: empieza el día ${res.boda.racha}${xpTxt}. Tu beneficio sigue 24 h más y tu cuota del día se reinició.${regalo}`, components: [] });
      if (change) await this.d.levelsDiscord.handle(change, {}, { quiet: true }).catch((e) => logError("nivel por renovación", e));
      await this.editarPropuesta(res.ren, `💞 Votos renovados: día ${res.boda.racha}.`);
      // Normalmente el rol nunca se quitó (espera la renovación); si la boda terminó justo antes de un reinicio, vuelve.
      await this.giveRole(res.ren.bot, i.user.id).catch((e) => logError("rol de boda renovada", e));
      if (res.ren.channelId) {
        const ch = await this.d.sendable(res.ren.bot, res.ren.channelId).catch(() => null);
        await ch?.send({ content: this.d.phrases.pick("renovacion", "renovada", { papu: `<@${i.user.id}>`, n: res.boda.racha }) + regalo + this.avisoTrato(res.ren.bot), allowedMentions: { parse: [] } }).catch(() => {});
      }
      this.d.log(`💞 ${res.boda.name} renovó con ${name}: día ${res.boda.racha}, +${gained} XP${sobre ? ` (+${sobre})` : ""}, cuota reiniciada`);
      await this.mostrarSala(rv.hayPendientes()).catch((e) => logError("canal de renovación", e));
      return;
    }
    if (res.kind === "bento") {
      // Bento de Tei (idea de kaffardlc, 8 dic. 2026): no se dice la respuesta, porque sale otra pregunta.
      const b = rv.bento!;
      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`boda:bento:${bodaId}:si`).setLabel(`Usar ${b.nombre}`).setEmoji(b.emoji).setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`boda:bento:${bodaId}:no`).setLabel("No, me rindo").setStyle(ButtonStyle.Secondary),
      );
      await i.update({
        content:
          `${res.tarde ? "⏰ Se acabó el tiempo." : "❌ Esa no era."}\n` +
          `${b.emoji} Tei te pasa su **${b.nombre}**: si lo usas, ${name} te hace **otra pregunta** (la última). Te quedan ${res.usos}.\n` +
          `⏳ Decide <t:${Math.ceil(res.hasta / 1000)}:R>; si no, la boda termina.`,
        components: [row],
      });
      return;
    }
    await i.update({ content: `${res.kind === "tarde" ? "⏰ Se acabó el tiempo." : "❌ Esa no era."} La respuesta era **${res.correcta}**.`, components: [] });
    await this.cerrarRenovacion(res.ren, res.kind);
  }

  /** La pregunta de la renovación con sus 4 respuestas en botones (`extra`: una línea antes de la pregunta). */
  private preguntaRenovacion(bodaId: number, bot: BrideId, q: { texto: string; opciones: string[]; fin: number; credito?: string }, extra = "") {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      q.opciones.map((o, k) => new ButtonBuilder().setCustomId(`boda:renovar:${bodaId}:${k}`).setLabel(o.length > 80 ? `${o.slice(0, 77)}…` : o).setStyle(ButtonStyle.Secondary)),
    );
    return {
      content: `${extra}💍 **${this.girlName(bot)} te pregunta:** ${q.texto}\n${q.credito ? `-# 💡 Pregunta de ${q.credito}\n` : ""}⏳ Responde <t:${Math.ceil(q.fin / 1000)}:R> (${this.d.renovaciones!.settings.segundos} segundos).`,
      components: [row],
    };
  }

  /** «Usar el Bento» (otra pregunta) o «No, me rindo» (termina como fallo). */
  private async botonBento(i: ButtonInteraction, bodaId: number, usar: boolean): Promise<void> {
    const rv = this.d.renovaciones;
    if (!rv) return void (await i.update({ content: "La renovación de votos no está activa.", components: [] }));
    if (!usar) {
      const res = rv.sinBento(bodaId, i.user.id);
      if (res.kind === "no_es") return void (await i.reply({ content: "Esta renovación es para su espos@, no para ti. 💍", flags: MessageFlags.Ephemeral }));
      if (res.kind !== "fallo") return void (await i.update({ content: "Esa pregunta ya terminó. 💍", components: [] }));
      await i.update({ content: `La respuesta era **${res.correcta}**.`, components: [] });
      await this.cerrarRenovacion(res.ren, "fallo");
      return;
    }
    const res = rv.usarBento(bodaId, i.user.id);
    if (res.kind === "no_es") return void (await i.reply({ content: "Esta renovación es para su espos@, no para ti. 💍", flags: MessageFlags.Ephemeral }));
    if (res.kind === "ya") return void (await i.update({ content: "Ya pasó el tiempo para usar el Bento. 🍱", components: [] }));
    if (res.kind === "sin_usos") {
      await i.update({ content: `Ya no te quedan Bentos. La respuesta era **${res.correcta}**.`, components: [] });
      await this.cerrarRenovacion(res.ren, "fallo");
      return;
    }
    const r = rv.get(bodaId)!;
    const b = rv.bento!;
    this.d.log(`${b.emoji} ${i.user.id} usó ${b.nombre} en la renovación con ${this.girlName(r.bot)} (le quedan ${res.usos})`);
    await i.update(this.preguntaRenovacion(bodaId, r.bot, res, `${b.emoji} Tei te dio otra oportunidad (te quedan ${res.usos}).\n`));
  }

  // ───────────────────────── abandono (6 dic. 2026) ─────────────────────────

  /** Línea para el anuncio de la boda y la renovación: si l@ ignora, se divorcia. */
  private avisoTrato(bot: BrideId): string {
    const a = this.w.settings.abandono;
    return a ? `\n-# Háblale a ${this.girlName(bot)} (@ o respondiendo sus mensajes): si pasas ${a.horas} h sin hacerlo, se divorcia y no te ofrece renovar.` : "";
  }

  /** El Papu le habló (@ o respuesta) a estos candidatos: si uno es su espos@, cuenta como trato. */
  trato(userId: string, bots: readonly BrideId[]): void {
    if (bots.length) this.w.trato(userId, bots);
  }

  /** Bodas ignoradas: el aviso y, a las `horas`, el divorcio de la Vocaloid (sin pensión ni renovación). */
  private async abandonos(): Promise<void> {
    const lista = this.w.abandonos();
    if (!lista.length) return;
    const channel = findTextChannel(this.d.guild(), this.w.settings.canal);
    for (const a of lista) {
      const { bot, userId } = a.boda;
      const name = this.girlName(bot);
      const papu = `<@${userId}>`;
      const ch = channel ? await this.d.sendable(bot, channel.id).catch(() => this.d.sendable("teto", channel.id)).catch(() => null) : null;
      if (a.kind === "aviso") {
        await ch
          ?.send({ content: `${this.d.phrases.pick("renovacion", "abandono_aviso", { papu })}\n-# Si no le haces @ ni le respondes a ${name} <t:${Math.floor(a.limite / 1000)}:R>, se divorcia y no te ofrece renovar.`, allowedMentions: { users: [userId] } })
          .catch((e) => logError("aviso de abandono", e));
        this.d.log(`⏳ ${name} le avisó a ${a.boda.name} que lo tiene abandonad@`);
        continue;
      }
      await ch
        ?.send({ content: `${this.d.phrases.pick("renovacion", "abandono", { papu })}\n-# ${a.horas} h sin un @ ni una respuesta: ${name} se divorció. Sin pensión ni renovación; vuelve a las adivinanzas.`, allowedMentions: { users: [userId] } })
        .catch((e) => logError("abandono", e));
      this.d.log(`💔 ${name} dejó a ${a.boda.name}: ${a.horas} h sin hablarle`);
      await this.d.report(`💔 ${name} se divorció de <@${userId}> por ignorarl@ ${a.horas} h (día ${a.boda.racha}).`).catch(() => {});
    }
  }

  /** Bodas terminadas: Teto borra su rol (solo existe mientras dura la boda). */
  private async removeEndedRoles(): Promise<void> {
    const ended = this.w.ended();
    if (!ended.length) return;
    const guild = await this.tetoGuild();
    for (const wed of ended) {
      // Espera la renovación de votos: el rol sigue hasta que se decida.
      if (this.d.renovaciones?.esperando(wed.id)) continue;
      const busy = this.w.weddings().some((x) => x.bot === wed.bot);
      const name = weddingRole(this.w.settings, wed.bot);
      const role = guild.roles.cache.find((x) => channelKey(x.name) === channelKey(name));
      if (role && !busy) await role.delete(wed.divorcedAt ? `Divorcio de ${this.girlName(wed.bot)}` : `Terminó la boda de 24 h con ${this.girlName(wed.bot)}`);
      else if (role) await guild.members.removeRole({ user: wed.userId, role: role.id }).catch(() => {});
      this.w.roleRemoved(wed.id);
      if (!wed.divorcedAt) this.d.log(`💍 Terminó la boda de ${wed.name} con ${this.girlName(wed.bot)}`);
    }
  }

  // ───────────────────────── banner ─────────────────────────

  /** Render de novios de la boda (medio cuerpo) o, si el candidato no tiene, su figura de siempre (entera). */
  private noviaFigura(bot: BrideId, bodaId: number): { figure: Buffer | null; medio?: number; espejo?: boolean } {
    const r = figuraNovios(bot, undefined, () => ((bodaId * 2654435761) % 4294967296) / 4294967296);
    if (r) return { figure: r.png, medio: MEDIO_CUERPO, espejo: r.espejo };
    const f = path.join(ASSETS, `${bot}_figura.png`);
    return { figure: existsSync(f) ? readFileSync(f) : null };
  }

  /** El banner sale de la boda (`bodaId`): estilo, render de novios y pétalos; la foto rota del divorcio es la misma. */
  private async banner(
    bodaId: number,
    bot: BrideId,
    userId: string,
    papuName: string,
    before: ReturnType<LevelService["snapshot"]>,
    after: ReturnType<LevelService["snapshot"]>,
    gained: number,
    mult: number,
  ): Promise<Buffer> {
    const figure = (b: string) => {
      const f = path.join(ASSETS, `${b}_figura.png`);
      return existsSync(f) ? readFileSync(f) : null;
    };
    const seed = (bodaId * 7919) % 100_000;
    const others = BOT_IDS.filter((b) => b !== bot)
      .map((b) => ({ b, k: ((seed * 31 + b.charCodeAt(0) * 17 + b.length * 7) % 97) / 97 }))
      .sort((x, y) => x.k - y.k)
      .map((x) => figure(x.b))
      .filter((x): x is Buffer => !!x)
      .slice(0, 8);
    const mb = await this.d.guild().members.fetch(userId).catch(() => null);
    const avatar = mb
      ? await fetch(mb.displayAvatarURL({ extension: "png", size: 256 }))
          .then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null))
          .catch(() => null)
      : null;
    const ls = this.d.levels.settings;
    const prev = progress(ls, before.xp, before.prestige);
    const rank = rankFor(ls, after.level);
    return renderWeddingBanner({
      style: bodaId % BANNER_STYLES,
      bride: { name: this.girlName(bot), color: `#${this.colorOf(bot).toString(16).padStart(6, "0")}`, ...this.noviaFigura(bot, bodaId) },
      crowd: others,
      papu: { name: stripNickTag(mb?.displayName ?? papuName), avatar },
      role: weddingRole(this.w.settings, bot),
      before: { level: prev.level, into: prev.into, needed: prev.needed },
      after: { level: after.level, into: after.into, needed: after.needed, max: after.max, tier: rank.estilo, rankName: rank.nombre },
      gained,
      multiplier: mult,
      date: new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", timeZone: this.d.timeZone }).format(new Date()),
      seed,
      membresia: marcoDe(this.d.lanzar && mb ? this.d.lanzar.membresias.nivel(mb.roles.cache.map((r) => r.name)) : null),
    });
  }
}
