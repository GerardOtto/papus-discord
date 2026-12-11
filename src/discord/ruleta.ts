// Ruleta en Discord (PLAN §3.3): /ruleta de Teto muestra las misiones del dia y el boton para girar (solo lo ve quien
// la usa); el giro sale publico como GIF animado con la frase de Teto. Al cumplir una mision, Teto avisa. Las reglas y
// el estado viven en src/ruleta/.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type SendableChannels,
} from "discord.js";
import type { BotId } from "../config";
import type { CharacterInfo } from "../engine/reader";
import { stripNickTag } from "../levels/rules";
import { logError, type LogFn } from "../log";
import type { MarcoMembresia } from "../membresias/marco";
import type { Phrases } from "../phrases/catalog";
import type { DeckStore } from "../phrases/deck";
import type { MissionId, MissionStatus } from "../ruleta/rules";
import type { Pending, RouletteService, RouletteStatus, SpinResult } from "../ruleta/service";
import { renderWheelGif } from "../ruleta/wheel";
import { findTextChannel } from "./channels";
import type { LevelContext, LevelsDiscord } from "./levels";

const ASSETS = path.resolve(import.meta.dirname, "../../assets/bots");
const SPIN_ID = "ruleta:girar";
/** Atun de Luka: quedarse el giro sorteado, o descartarlo y girar otra vez. */
const KEEP_ID = "ruleta:quedar";
const REROLL_ID = "ruleta:atun";
/** "Volver a lanzar" bajo el GIF público (`ruleta:otra:<dueño>`): solo quien giró, y lo demás sale privado. */
const AGAIN_P = "ruleta:otra:";
const ICON: Record<MissionId, string> = { voz: "🎙️", mensajes: "💬", nivel: "🆙", trivia: "🧠", apuesta: "🎲", charla: "🎤", regalo: "🎁" };
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);

export interface RuletaDiscordDeps {
  roulette: RouletteService;
  levelsDiscord: LevelsDiscord;
  phrases: Phrases;
  decks: DeckStore;
  characters: Record<BotId, CharacterInfo>;
  /** Vocaloids conectados: entre ellos se turna quien presenta la ruleta. */
  online: readonly BotId[];
  /** Estilo de la membresía de Ko-fi según sus roles (marco y cinta del GIF, PLAN §2). */
  membresia?: (roleNames: string[]) => MarcoMembresia | undefined;
  guild: () => Guild;
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  report: (text: string) => Promise<void>;
  log: LogFn;
}

/** Donde paso lo que cumplio la mision (para avisar ahi): el mensaje, o el canal de voz. */
export interface RuletaContext extends LevelContext {
  voiceChannelId?: string;
}

export class RuletaDiscord {
  /** Los GIF se dibujan de a uno (el servidor es chico): cada giro espera al anterior. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Un giro en Discord (la ruleta grande de la plaza tambien lo muestra). Lo conecta el mundo de los Papus. */
  alGirar: ((userId: string, name: string, res: SpinResult) => void) | null = null;
  /** Misiones recien cumplidas (la plaza le avisa que tiene tirada). Lo conecta el mundo de los Papus. */
  alCumplir: ((userId: string, misiones: MissionStatus[], left: number) => void) | null = null;
  /** Cajitas de Navidad por misión cumplida (10 dic. 2026): las da y devuelve la línea para el aviso (o null). */
  cajaPorMisiones: ((userId: string, n: number) => string | null) | null = null;
  /** Botones de consumibles de la ruleta (Micrófono, regalo de Rin y Len) para el GIF público. Lo conecta el mercado. */
  botonesConsumibles: ((userId: string) => ButtonBuilder[]) | null = null;

  constructor(private readonly d: RuletaDiscordDeps) {}

  private get r(): RouletteService {
    return this.d.roulette;
  }

  // ───────────────────────── panel ─────────────────────────

  private panel(st: RouletteStatus): { content: string; components: ActionRowBuilder<ButtonBuilder>[] } {
    const lines = st.missions.map((m) => `${m.done ? "✅" : "⬜"} ${ICON[m.id]} **${m.nombre}** · ${m.avance}`);
    const head = st.blocked
      ? "🚫 Neru te dio un machetazo: sin ruleta por ahora."
      : st.left > 0
        ? `Tienes **${st.left} ${st.left === 1 ? "tirada" : "tiradas"}** para hoy. ¡Gira!`
        : st.used >= st.missions.length + st.regaladas + st.guardadas
          ? "¡Ya giraste todas las de hoy! Vuelven mañana."
          : "Cumple una misión y gana una tirada.";
    // Mercado negro: Micrófono de Meiko activo y tiradas regaladas con la Naranja y el plátano de Rin y Len.
    const extras = [
      st.vozReducida ? "🎤 Micrófono de Meiko activo: hoy la misión de voz pide menos." : "",
      st.bodaTiradas ? `❤️ Boda con Teto: +${st.bodaTiradas} ${st.bodaTiradas === 1 ? "tirada" : "tiradas"} hoy.` : "",
      st.bodaLen ? "🍌 Boda con Len: las misiones piden solo el 75 %." : "",
      st.guardadas ? `💾 Disquete de Adachi Rei: **${st.guardadas} ${st.guardadas === 1 ? "tirada guardada" : "tiradas guardadas"}** de días anteriores.` : "",
      st.regaladas - st.bodaTiradas ? `🍊🍌 Hoy te regalaron **${st.regaladas - st.bodaTiradas} ${st.regaladas - st.bodaTiradas === 1 ? "tirada" : "tiradas"}** (Rin y Len).` : "",
    ].filter(Boolean);
    const content = [
      "🎰 **Ruleta de los Papus**",
      head,
      "",
      ...lines,
      ...(extras.length ? ["", ...extras] : []),
      "",
      `-# Una tirada por misión, hasta ${st.missions.length} al día; se reinician a medianoche (hora de Chile). Premios: XP, mensajes extra con los Vocaloids por hoy (con tu cuota llena, se vuelven XP) y sobres. El resultado sale público.`,
    ].join("\n");
    const button = new ButtonBuilder()
      .setCustomId(SPIN_ID)
      .setLabel(st.left > 0 ? `Girar (${st.left})` : "Sin tiradas")
      .setEmoji("🎰")
      .setStyle(ButtonStyle.Success)
      .setDisabled(st.left <= 0);
    return { content, components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button)] };
  }

  async ruleta(i: ChatInputCommandInteraction): Promise<void> {
    const p = this.panel(this.r.status(i.user.id));
    const atun = this.r.atun?.usos(i.user.id) ?? 0;
    if (atun > 0) p.content += `\n-# 🐟 Tienes el Atún de Luka (${atun} ${atun === 1 ? "uso" : "usos"}): al girar, verás el premio antes que nadie y podrás descartarlo.`;
    await i.reply({ ...p, flags: MessageFlags.Ephemeral });
  }

  // ───────────────────────── giro ─────────────────────────

  /**
   * Atun de Luka (mercado negro): el giro sale primero solo para el Papu, que decide si se queda el premio o lo descarta
   * y gira otra vez (hasta `giros` veces en ese giro; el primer giro extra gasta un uso). El GIF publico muestra solo el
   * premio final.
   */
  private choice(userId: string, p: Pending, header = ""): { content: string; components: ActionRowBuilder<ButtonBuilder>[] } {
    const prize = this.r.settings.premios[p.index]!;
    const atun = this.r.atun!;
    const usos = atun.usos(userId);
    const left = atun.giros - p.giros;
    const can = left > 0 && (p.atun || usos > 0);
    const why = left <= 0 ? "Ya usaste los giros extra de este giro: este premio es el tuyo." : p.atun ? `Te ${left === 1 ? "queda **1 giro extra**" : `quedan **${left} giros extra**`} en este giro (ya gastaste el uso del Atún).` : usos > 0 ? `Descartarlo gasta **1 uso** del Atún de Luka (te quedan ${usos}) y te da hasta ${atun.giros} giros extra en este giro.` : "Ya no te quedan usos del Atún de Luka.";
    const content = [header, `🎰 **Te salió: ${prize.icono} ${prize.nombre}**`, "", `🐟 ${why}`, "-# Solo tú ves esto. Al quedártelo, el giro sale público en el canal."].filter(Boolean).join("\n");
    const keep = new ButtonBuilder().setCustomId(KEEP_ID).setLabel("Me lo quedo").setEmoji("✅").setStyle(ButtonStyle.Success);
    const again = new ButtonBuilder().setCustomId(REROLL_ID).setLabel(left > 0 ? `Descartar y girar otra vez (${left})` : "Sin giros extra").setEmoji("🐟").setStyle(ButtonStyle.Primary).setDisabled(!can);
    return { content, components: [new ActionRowBuilder<ButtonBuilder>().addComponents(keep, again)] };
  }

  /** Botones de la ruleta. Devuelve false si el boton no es de aqui. */
  async button(i: ButtonInteraction): Promise<boolean> {
    const again = i.customId.startsWith(AGAIN_P);
    if (![SPIN_ID, KEEP_ID, REROLL_ID].includes(i.customId) && !again) return false;
    const userId = i.user.id;
    // Desde el GIF público: solo quien giró; la respuesta es un mensaje privado nuevo (no se toca el GIF).
    const publico = !i.message.flags.has(MessageFlags.Ephemeral);
    if (again && publico) {
      const dueno = i.customId.slice(AGAIN_P.length);
      if (dueno !== userId) {
        await i.reply({ content: `🎰 Esa ruleta es de <@${dueno}>. Gira la tuya con **/ruleta**.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        return true;
      }
      await i.deferReply({ flags: MessageFlags.Ephemeral });
    }
    const show = (p: { content: string; components: ActionRowBuilder<ButtonBuilder>[] }) => (again && publico ? i.editReply(p) : i.update(p));
    const action = again ? SPIN_ID : i.customId;
    if (action === REROLL_ID) {
      const r = this.r.reroll(userId);
      if (!r.ok) {
        const p = this.r.pending(userId);
        await i.update(p && this.r.atun ? this.choice(userId, p) : this.panel(this.r.status(userId)));
        return true;
      }
      const before = this.r.settings.premios[r.pending.index]!;
      this.d.log(`🐟 Ruleta: ${userId} descartó el premio con el Atún de Luka (giro extra ${r.pending.giros})`);
      await i.update(this.choice(userId, r.pending, `🐟 *Luka se llevó tu premio anterior y la ruleta volvió a girar… ¡${before.icono}!*`));
      return true;
    }
    // Con el Atun (o un giro ya sorteado que espera), primero se elige en privado.
    if (action === SPIN_ID && this.r.atun && (this.r.pending(userId) || this.r.atun.usos(userId) > 0)) {
      const p = this.r.draw(userId);
      await show(p ? this.choice(userId, p) : this.panel(this.r.status(userId)));
      return true;
    }
    const res = action === KEEP_ID ? this.r.claim(userId) : this.r.spin(userId);
    if (!res) {
      await show(this.panel(this.r.status(i.user.id)));
      return true;
    }
    await show({ content: "🎰 ¡Girando…! Mira el canal.", components: [] });
    this.alGirar?.(i.user.id, stripNickTag((i.member && "displayName" in i.member ? i.member.displayName : null) ?? i.user.displayName), res);
    const channelId = i.channelId;
    const name = stripNickTag((i.member && "displayName" in i.member ? i.member.displayName : null) ?? i.user.displayName);
    const job = this.queue.then(() => this.publish(i.user.id, name, i.user.displayAvatarURL({ extension: "png", size: 128 }), channelId, res));
    this.queue = job.catch(() => {});
    const ok = await job.then(
      () => true,
      async (e) => {
        logError("ruleta (publicar)", e);
        await this.d.report(`⚠️ Ruleta: no pude publicar el giro de <@${i.user.id}> (el premio sí se aplicó: ${this.prizeText(res)}). ${(e as Error).message}`);
        return false;
      },
    );
    // Los botones (volver a lanzar y consumibles) quedan bajo el GIF: el mensaje privado ya no hace falta (GyroP, 10 dic. 2026).
    if (ok) await i.deleteReply().catch(() => i.editReply(this.panel(this.r.status(i.user.id))).catch(() => {}));
    else await i.editReply(this.panel(this.r.status(i.user.id))).catch(() => {});
    // La XP del premio pudo subirlo de nivel: rol de honor y apodo (sin frase de Teto: el GIF ya lo celebra) y,
    // si es su primera subida del dia, la mision de subir de nivel.
    if (res.change) await this.d.levelsDiscord.handle(res.change, {}, { quiet: true }).catch((e) => logError("nivel por ruleta", e));
    await this.onActivity(i.user.id, { channelId: channelId ?? undefined }).catch((e) => logError("misiones de ruleta", e));
    return true;
  }

  // ───────────────────────── celular de Neru (app Ruleta, PLAN §3.15) ─────────────────────────

  /** Misiones, tiradas y premios de la ruleta para el celular. */
  celularEstado(userId: string): unknown {
    const st = this.r.status(userId);
    const p = this.r.pending(userId);
    return {
      misiones: st.missions.map((m) => ({ nombre: m.nombre, hecha: m.done, avance: m.avance })),
      quedan: st.left,
      usadas: st.used,
      bloqueada: st.blocked,
      regaladas: st.regaladas,
      atun: this.r.atun?.usos(userId) ?? 0,
      pendiente: p && this.r.atun ? this.celularEleccion(userId, p) : null,
      premios: this.r.settings.premios.map((x) => ({ icono: x.icono, etiqueta: x.etiqueta, color: x.color })),
    };
  }

  private celularEleccion(userId: string, p: Pending): unknown {
    const prize = this.r.settings.premios[p.index]!;
    const atun = this.r.atun!;
    const left = atun.giros - p.giros;
    return { indice: p.index, premio: `${prize.icono} ${prize.nombre}`, puedeOtra: left > 0 && (p.atun || atun.usos(userId) > 0), girosExtra: Math.max(0, left), gastaAtun: !p.atun };
  }

  /**
   * Girar desde el celular: `accion` "girar", "quedar" (Atún: me lo quedo) u "otra" (Atún: descartar y girar otra vez).
   * Al quedar el premio, sale igual que en Discord: el GIF público en el canal de avisos de la ruleta, niveles y misiones.
   */
  async celularGirar(userId: string, accion: string, nombre: string, avatarUrl: string, noSePuede: (msg: string) => Error): Promise<unknown> {
    if (accion === "otra") {
      const r = this.r.reroll(userId);
      if (!r.ok) throw noSePuede(r.motivo === "sin_atun" ? "Ya no te quedan usos del Atún de Luka." : "Ya no te quedan giros extra en este giro.");
      return { eleccion: this.celularEleccion(userId, r.pending) };
    }
    if (accion === "girar" && this.r.atun && (this.r.pending(userId) || this.r.atun.usos(userId) > 0)) {
      const p = this.r.draw(userId);
      if (!p) throw noSePuede(this.r.status(userId).blocked ? "Hoy no puedes girar (machetazo de Neru)." : "No te quedan tiradas. Completa misiones para ganar más.");
      return { eleccion: this.celularEleccion(userId, p) };
    }
    const res = accion === "quedar" ? this.r.claim(userId) : this.r.spin(userId);
    if (!res) throw noSePuede(this.r.status(userId).blocked ? "Hoy no puedes girar (machetazo de Neru)." : "No te quedan tiradas. Completa misiones para ganar más.");
    this.alGirar?.(userId, nombre, res);
    const job = this.queue.then(() => this.publish(userId, nombre, avatarUrl, null, res));
    this.queue = job.catch(() => {});
    void job.catch(async (e) => {
      logError("ruleta (publicar, celular)", e);
      await this.d.report(`⚠️ Ruleta: no pude publicar el giro de <@${userId}> desde el celular (el premio sí se aplicó: ${this.prizeText(res)}). ${(e as Error).message}`);
    });
    if (res.change) await this.d.levelsDiscord.handle(res.change, {}, { quiet: true }).catch((e) => logError("nivel por ruleta", e));
    await this.onActivity(userId, {}).catch((e) => logError("misiones de ruleta", e));
    return { resultado: { indice: res.index, premio: `${res.prize.icono} ${res.prize.nombre}`, texto: this.prizeText(res).replace(/\*\*/g, ""), canal: this.r.settings.canalAvisos ?? null } };
  }

  /** "**+312 XP**", "**2 mensajes extra** con los Vocaloids hoy"… (para la frase y el registro). */
  prizeText(res: SpinResult): string {
    const up = res.levelAfter > res.levelBefore ? ` (¡subió al nivel ${res.levelAfter}!)` : "";
    if (res.prize.tipo === "xp") return `**+${fmt(res.xp)} XP**${up}`;
    if (res.prize.tipo === "sobre") return `**${res.sobres === 1 ? "un sobre común gratis" : `${res.sobres} sobres comunes gratis`}** para abrir en la tienda (/tienda → Sobres)`;
    // Con la cuota llena, los mensajes que no caben se vuelven XP (decision de GyroP, 31 oct. 2026).
    const sobra = res.overflow ? `**+${fmt(res.xp)} XP** (su cuota ya estaba llena: ${res.overflow === 1 ? "el mensaje se volvió XP" : `${res.overflow} mensajes se volvieron XP`})${up}` : "";
    const msgs = res.messages ? `**${res.messages} ${res.messages === 1 ? "mensaje extra" : "mensajes extra"}** con los Vocaloids hoy` : "";
    if (res.prize.tipo === "cuota") return [msgs, sobra].filter(Boolean).join(" y ");
    return res.messages ? `**la cuota del día llena otra vez** (+${res.messages} ${res.messages === 1 ? "mensaje" : "mensajes"})` : sobra;
  }

  gifText(res: SpinResult): { title: string; subtitle: string } {
    const nivel = res.levelAfter > res.levelBefore ? `Nivel ${res.levelBefore} → ${res.levelAfter} 🆙` : `Nivel ${res.levelAfter} · ¡a seguir!`;
    if (res.prize.tipo === "xp") return { title: `¡+${fmt(res.xp)} XP!`, subtitle: nivel };
    if (res.prize.tipo === "sobre") return { title: res.sobres === 1 ? "¡Un sobre común!" : `¡${res.sobres} sobres comunes!`, subtitle: "gratis, en la tienda de Shaulitas" };
    if (!res.messages) return { title: `¡+${fmt(res.xp)} XP!`, subtitle: "tu cuota ya estaba llena" };
    if (res.prize.tipo === "cuota") return { title: `¡+${res.messages} ${res.messages === 1 ? "mensaje" : "mensajes"}!`, subtitle: res.overflow ? `y +${fmt(res.xp)} XP de lo que no cabía` : "con los Vocaloids, solo hoy" };
    return { title: "¡Cuota llena!", subtitle: `+${res.messages} ${res.messages === 1 ? "mensaje" : "mensajes"} con los Vocaloids` };
  }

  /** Vocaloid que presenta este giro (se turnan, sin repetir hasta pasar por todos los conectados). */
  private host(): BotId {
    const list = this.d.online.filter((b) => existsSync(path.join(ASSETS, `${b}_figura.png`)));
    if (!list.length) return "teto";
    return list[this.d.decks.next("ruleta.anfitrion", list.length)]!;
  }

  private async publish(userId: string, name: string, avatarUrl: string, channelId: string | null, res: SpinResult): Promise<void> {
    const host = this.host();
    const c = this.d.characters[host];
    const figure = path.join(ASSETS, `${host}_figura.png`);
    const avatar = await fetch(avatarUrl)
      .then(async (x) => (x.ok ? Buffer.from(await x.arrayBuffer()) : null))
      .catch(() => null);
    const t0 = Date.now();
    const membresia = this.d.membresia?.(this.d.guild().members.cache.get(userId)?.roles.cache.map((r) => r.name) ?? []);
    const gif = await renderWheelGif({
      prizes: this.r.settings.premios.map((p) => ({ icono: p.icono, etiqueta: p.etiqueta, color: p.color })),
      winner: res.index,
      papu: { name, avatar },
      host: { name: c.displayName, color: `#${c.color.toString(16).padStart(6, "0")}`, figure: existsSync(figure) ? readFileSync(figure) : null },
      ...this.gifText(res),
      seed: Date.now() % 1_000_000,
      membresia,
      // Banner alternativo de feria (GyroP, 23 nov. 2026): solo si quien gira tiene membresía.
      estilo: membresia ? "feria" : "clasico",
    });
    const ch = await this.channelFor(channelId);
    if (!ch) throw new Error("no hay canal donde publicar");
    // Un solo mensaje por Papu al día (GyroP, 10 dic. 2026): se borra el GIF anterior y arriba se juntan los premios.
    const antes = this.r.ultimoMensaje(userId);
    const premios = [...(antes?.premios ?? []), `${res.prize.icono} ${this.gifText(res).title.replace(/[¡!]/g, "")}`];
    const lista = premios.length > 1 ? `🎰 **Tiradas de hoy (${premios.length})**\n${premios.slice(-20).map((p, k) => `${k + 1 + Math.max(0, premios.length - 20)}. ${p}`).join("\n")}\n\n` : "";
    const msg = await ch.send({
      content: `${lista}${this.d.phrases.pick("teto", "ruleta_premio", { papu: `<@${userId}>`, premio: this.prizeText(res) })}`,
      files: [new AttachmentBuilder(gif, { name: "ruleta.gif" })],
      components: this.botonesGif(userId),
      allowedMentions: { users: [userId] },
    });
    this.r.guardarMensaje(userId, { channelId: msg.channelId, messageId: msg.id, premios });
    if (antes) await this.borrar(antes.channelId, antes.messageId).catch((e) => logError("ruleta (borrar GIF anterior)", e));
    this.d.log(`🎰 ${name} giró la ruleta: ${res.prize.etiqueta} (${this.prizeText(res).replace(/\*/g, "")}; GIF de ${Math.round(gif.length / 1024)} KB en ${Date.now() - t0} ms)`);
  }

  /**
   * Botones bajo el GIF (solo para quien giró): volver a lanzar (o ver las misiones si no quedan tiradas; con el Atún
   * de Luka, el giro sale primero en privado) y los consumibles de la ruleta que tenga.
   */
  private botonesGif(userId: string): ActionRowBuilder<ButtonBuilder>[] {
    const st = this.r.status(userId);
    const atun = this.r.atun?.usos(userId) ?? 0;
    const again = new ButtonBuilder()
      .setCustomId(`${AGAIN_P}${userId}`)
      .setLabel(st.left > 0 ? `Volver a lanzar (${st.left})${atun > 0 ? " · con Atún" : ""}` : "Ver misiones")
      .setEmoji(st.left > 0 ? (atun > 0 ? "🐟" : "🎰") : "📋")
      .setStyle(st.left > 0 ? ButtonStyle.Success : ButtonStyle.Secondary);
    const buttons = [again, ...(st.blocked ? [] : (this.botonesConsumibles?.(userId) ?? []))];
    return Array.from({ length: Math.ceil(buttons.length / 5) }, (_, k) => new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons.slice(k * 5, k * 5 + 5)));
  }

  /** Borra el GIF anterior de la ruleta (si ya no existe, nada). */
  private async borrar(channelId: string, messageId: string): Promise<void> {
    const ch = await this.d.sendable("teto", channelId).catch(() => null);
    if (!ch || !("messages" in ch)) return;
    const msg = await ch.messages.fetch(messageId).catch(() => null);
    await msg?.delete();
  }

  /** El canal pedido si Teto puede escribir ahi; si no, el de avisos de la ruleta. */
  private async channelFor(channelId: string | null | undefined): Promise<SendableChannels | null> {
    if (channelId) {
      const ch = await this.d.sendable("teto", channelId).catch(() => null);
      if (ch) return ch;
    }
    const name = this.r.settings.canalAvisos;
    const fallback = name ? findTextChannel(this.d.guild(), name) : null;
    return fallback ? this.d.sendable("teto", fallback.id).catch(() => null) : null;
  }

  // ───────────────────────── misiones ─────────────────────────

  /** Despues de algo que puede cumplir una mision (mensaje, minuto en voz, subida de nivel): Teto avisa las nuevas. */
  async onActivity(userId: string, ctx: RuletaContext): Promise<void> {
    if (this.r.settings.canalAvisos === null) return;
    const fresh = this.r.newlyCompleted(userId);
    if (!fresh.length) return;
    this.alCumplir?.(userId, fresh, this.r.status(userId).left);
    const caja = this.cajaPorMisiones?.(userId, fresh.length) ?? null;
    const ch = await this.channelFor(ctx.channelId ?? ctx.voiceChannelId);
    if (!ch) return;
    const mision = fresh.map((m: MissionStatus) => `${ICON[m.id]} **${m.nombre}**`).join(" y ");
    const texto = this.d.phrases.pick("teto", "ruleta_mision", { papu: `<@${userId}>`, mision });
    await ch.send({ content: caja ? `${texto}\n-# ${caja}` : texto, allowedMentions: { users: [userId] } });
  }

  /** Cada minuto, despues de la XP de voz: quienes estan en voz pueden cumplir la mision de voz o subir de nivel. */
  async voiceCheck(isBot: (userId: string) => boolean): Promise<void> {
    const guild = this.d.guild();
    for (const vs of guild.voiceStates.cache.values()) {
      if (!vs.channelId || vs.member?.user.bot || isBot(vs.id)) continue;
      await this.onActivity(vs.id, { voiceChannelId: vs.channelId }).catch((e) => logError("misiones de ruleta (voz)", e));
    }
  }
}
