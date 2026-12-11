// El Tribunal de Gallerian en Discord (GyroP, 23 nov. 2026; reglas en src/tribunal/service.ts). Kaito (haciendo de
// Gallerian) abre el juicio en #casino con su banner y el botón «Sobornar al juez» (ventanita con el monto, secreto);
// el mensaje solo cuenta los sobornos (el bote y los montos son secretos hasta el fallo). Al cerrar revela todo.
// Automático hasta `porDia` veces al día en su ventana; GyroP y los admins lo abren con /tribunal.
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type ModalSubmitInteraction,
  type SendableChannels,
} from "discord.js";
import type { BotId } from "../config";
import { stripNickTag } from "../levels/rules";
import { logError, type LogFn } from "../log";
import { bannerTribunal } from "../nemesis/juegos-banners";
import type { Phrases } from "../phrases/catalog";
import type { Juicio, Soborno, TribunalService, Veredicto } from "../tribunal/service";
import { avisoPing, canPingRoles } from "./avisos";
import { findTextChannel } from "./channels";

const PREFIX = "tribunal:";
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);
const unix = (t: number) => Math.floor(t / 1000);

export interface TribunalDiscordDeps {
  svc: TribunalService;
  phrases: Phrases;
  guild: () => Guild;
  sendable: (channelId: string, bot: BotId) => Promise<SendableChannels>;
  /** Id de usuario de un bot (para saber si puede etiquetar el rol de avisos). */
  botUserId?: (bot: BotId) => string | undefined;
  owners: ReadonlySet<string>;
  isStaff: (userId: string) => Promise<boolean>;
  timeZone: string;
  rnd?: () => number;
  report: (text: string) => Promise<void>;
  log: LogFn;
}

export class TribunalDiscord {
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(private readonly d: TribunalDiscordDeps) {}

  private get s(): TribunalService {
    return this.d.svc;
  }

  private get bot(): BotId {
    return this.s.settings.bot as BotId;
  }

  /** Al conectar: devuelve los sobornos de un juicio que quedó abierto por un reinicio. */
  async start(): Promise<void> {
    for (const { juicio, devuelto } of this.s.recover()) {
      await this.anotar(juicio, `⚠️ Este juicio se canceló (me reinicié a la mitad). Devolví todos los sobornos.`);
      await this.d.report(`⚖️ Tribunal de Gallerian cancelado por reinicio: devolví ${fmt(devuelto)} Shaulitas.`);
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.closeTimer) clearTimeout(this.closeTimer);
  }

  // ───────────────────────── abrir ─────────────────────────

  /** Cada minuto: cierra el juicio vencido y, a veces, abre uno nuevo en la ventana del día. */
  async tick(now = Date.now(), rnd = this.d.rnd ?? Math.random): Promise<void> {
    if (this.stopped) return;
    if (this.s.activo()) {
      await this.cerrar().catch((e) => logError("Tribunal de Gallerian (cerrar)", e));
      return;
    }
    const s = this.s.settings;
    if (!s.activo || s.porDia <= 0) return;
    const hora = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: this.d.timeZone }).format(new Date(now)));
    const minuto = Number(new Intl.DateTimeFormat("en-GB", { minute: "2-digit", timeZone: this.d.timeZone }).format(new Date(now)));
    if (hora < s.desde || hora >= s.hasta) return;
    // Los de hoy (la ventana dura menos que el tiempo entre el fin de una y el inicio de la siguiente).
    const hoy = this.s.abiertosDesde(now - (s.hasta - s.desde + 1) * 3_600_000);
    if (hoy.length >= s.porDia) return;
    if (hoy.length && now - hoy[hoy.length - 1]! < s.esperaMinutos * 60_000) return;
    // Probabilidad pareja para que salgan en promedio los que faltan antes de que cierre la ventana.
    const quedan = Math.max(1, (s.hasta - hora) * 60 - minuto);
    if (rnd() >= (s.porDia - hoy.length) / quedan) return;
    await this.abrir(null);
  }

  /** Abre un juicio en `channelId` (o en el canal de la config). Devuelve el juicio, o el motivo si no se pudo. */
  async abrir(channelId: string | null): Promise<Juicio | string> {
    const canal = channelId ?? findTextChannel(this.d.guild(), this.s.settings.canal, this.s.settings.respaldo)?.id ?? null;
    if (!canal) return "No encuentro #casino ni #general.";
    const res = this.s.abrir(canal);
    if (!res.ok) return res.motivo;
    const x = res.juicio;
    try {
      const png = await bannerTribunal({ bote: 0, minutos: this.s.settings.minutos }, (this.d.rnd ?? Math.random)() < 0.5 ? "a" : "c");
      const ch = await this.d.sendable(canal, this.bot);
      // Aviso a los ⚔️ Ludópata (#tus-roles). Kaito es del Coro y no puede etiquetar roles (Discord quitaba la
      // mención sin avisar, 3 dic. 2026): si el bot del Tribunal no puede, etiqueta Neru, como en las bodas.
      const ping = avisoPing(this.d.guild(), "peleas");
      const channel = this.d.guild().channels.cache.get(canal);
      const botUser = this.d.botUserId?.(this.bot);
      const inline = !!ping && !!channel && !!botUser && canPingRoles(channel, botUser);
      const msg = await ch.send({
        content: this.texto(x, 0, inline ? ping!.mention : undefined),
        files: [new AttachmentBuilder(png, { name: "tribunal.png" })],
        components: [this.botones(x)],
        allowedMentions: inline ? { roles: [ping!.roleId] } : { parse: [] },
      });
      this.s.setMensaje(x.id, canal, msg.id);
      if (ping && !inline) {
        const neru = await this.d.sendable(canal, "neru").catch(() => null);
        await neru
          ?.send({
            content: `🔔 ${ping.mention} ¡Se abrió el Tribunal de Gallerian! ⚖️ Sobornen al juez antes de <t:${unix(x.cierraAt)}:t> 👆`,
            reply: { messageReference: msg.id, failIfNotExists: false },
            allowedMentions: { roles: [ping.roleId], repliedUser: false },
          })
          .catch((e) => logError("aviso del Tribunal", e));
      }
    } catch (e) {
      // Sin el mensaje nadie puede sobornar: se cierra sin juicio.
      this.s.cerrar(true);
      throw e;
    }
    this.programarCierre(x);
    this.d.log(`⚖️ Tribunal de Gallerian abierto en <#${canal}>`);
    return x;
  }

  private programarCierre(x: Juicio): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => void this.cerrar().catch((e) => logError("Tribunal de Gallerian (cerrar)", e)), Math.max(0, x.cierraAt - Date.now()) + 500);
  }

  private texto(x: Juicio, papus: number, ping?: string): string {
    const s = this.s.settings;
    return [
      `⚖️ **¡Se abre el Tribunal de Gallerian!**${ping ? ` ${ping}` : ""}`,
      `> ${this.d.phrases.pick(this.bot, "tribunal_abre")}`,
      `🤫 Pásale al juez un soborno **secreto** de ${s.soborno.minimo} a ${fmt(s.soborno.maximo)} Shaulitas (uno por Papu; se cobra al darlo).`,
      `🔎 El soborno **más alto es sospechoso** y lo pierde: gana el **segundo más alto** y se lleva el bote (Gallerian cobra el ${Math.round(s.tajada * 100)} %). Si todos dan lo mismo, el juez se queda con todo.`,
      // El bote NO se muestra hasta el fallo (GyroP, 23 nov. 2026): con el total se podría deducir lo de los demás.
      `⏳ Cierra <t:${unix(x.cierraAt)}:R> · ${papus ? `**${papus}** ${papus === 1 ? "soborno" : "sobornos"} en el sobre · el bote es secreto 🤫` : "nadie ha sobornado todavía"}`,
    ].join("\n");
  }

  private botones(x: Juicio): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`${PREFIX}s:${x.id}`).setLabel("Sobornar al juez").setEmoji("⚖️").setStyle(ButtonStyle.Primary));
  }

  // ───────────────────────── sobornos ─────────────────────────

  async button(i: ButtonInteraction): Promise<boolean> {
    if (!i.customId.startsWith(`${PREFIX}s:`)) return false;
    const id = i.customId.slice(`${PREFIX}s:`.length);
    const { minimo, maximo } = this.s.settings.soborno;
    const modal = new ModalBuilder()
      .setCustomId(`${PREFIX}m:${id}`)
      .setTitle("Soborno para Gallerian")
      .addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder().setCustomId("monto").setLabel(`Shaulitas (de ${minimo} a ${maximo}, secreto)`).setStyle(TextInputStyle.Short).setMinLength(1).setMaxLength(6).setRequired(true),
        ),
      );
    await i.showModal(modal);
    return true;
  }

  async modal(i: ModalSubmitInteraction): Promise<boolean> {
    if (!i.customId.startsWith(`${PREFIX}m:`)) return false;
    const id = i.customId.slice(`${PREFIX}m:`.length);
    const monto = Number(i.fields.getTextInputValue("monto").replace(/[.\s]/g, ""));
    const res = this.s.sobornar(id, i.user.id, monto);
    if (!res.ok) return void (await i.reply({ content: `❌ ${res.motivo}`, flags: MessageFlags.Ephemeral })), true;
    await i.reply({ content: `🤫 Le pasaste **${fmt(monto)}** Shaulitas a Gallerian. Nadie más lo sabe… por ahora.`, flags: MessageFlags.Ephemeral });
    const x = res.juicio;
    if (x.canal && x.mensaje) {
      const ch = await this.d.sendable(x.canal, this.bot).catch(() => null);
      const msg = ch && "messages" in ch ? await ch.messages.fetch(x.mensaje).catch(() => null) : null;
      await msg?.edit({ content: this.texto(x, res.papus), allowedMentions: { parse: [] } }).catch(() => {});
    }
    return true;
  }

  // ───────────────────────── fallo ─────────────────────────

  private async nombre(userId: string): Promise<string> {
    const mb = await this.d.guild().members.fetch(userId).catch(() => null);
    return stripNickTag(mb?.displayName ?? "Papu");
  }

  /** Cierra el juicio vencido: quita el botón, revela los sobornos y publica el fallo. */
  async cerrar(forzar = false): Promise<boolean> {
    const r = this.s.cerrar(forzar);
    if (!r) return false;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = null;
    const { juicio: x, veredicto: v, sobornos } = r;
    await this.anotar(x, "🔒 El juez ya no recibe sobornos.");
    if (!x.canal) return true;
    const ch = await this.d.sendable(x.canal, this.bot);
    const ids = sobornos.map((s) => s.userId);
    await ch.send({ content: await this.fallo(v, sobornos), allowedMentions: { users: v.tipo === "fallo" ? [...v.ganadores, ...v.sospechosos] : v.tipo === "juez" ? ids : [] } });
    await this.d.report(`⚖️ Tribunal de Gallerian: ${v.tipo === "fallo" ? `ganan ${v.ganadores.map((g) => `<@${g}>`).join(", ")} (${fmt(v.premioCada)} c/u), juez ${fmt(v.tajada)}` : v.tipo === "juez" ? `todos empatados, el juez se queda ${fmt(v.bote)}` : `sin juicio, devuelto ${fmt(v.devuelto)}`} · ${sobornos.length} sobornos.`);
    return true;
  }

  private async fallo(v: Veredicto, sobornos: readonly Soborno[]): Promise<string> {
    if (v.tipo === "sin_juicio")
      return `⚖️ ${sobornos.length ? `Solo un Papu se presentó` : "Nadie se presentó"} al Tribunal: Gallerian no abre juicio así. ${v.devuelto ? `Devolví ${fmt(v.devuelto)} Shaulitas.` : ""}`.trim();
    const orden = [...sobornos].sort((a, b) => b.monto - a.monto);
    const lista = (await Promise.all(orden.map(async (s) => `> ${fmt(s.monto)} · ${await this.nombre(s.userId)}`))).join("\n");
    if (v.tipo === "juez") return [`⚖️ **El Tribunal cerró.** Todos le dieron lo mismo al juez… demasiado obvio.`, lista, `💰 Gallerian se queda con **todo el bote**: ${fmt(v.bote)} Shaulitas.`].join("\n");
    const sosp = v.sospechosos.map((id) => `<@${id}>`).join(", ");
    const gan = v.ganadores.map((id) => `<@${id}>`).join(", ");
    return [
      `⚖️ **El Tribunal cerró. Los sobornos:**`,
      lista,
      `🔎 ${sosp} ${v.sospechosos.length === 1 ? "dio demasiado: es **sospechoso**" : "dieron demasiado: son **sospechosos**"} y lo pierde${v.sospechosos.length === 1 ? "" : "n"}.`,
      `> ${this.d.phrases.pick(this.bot, "tribunal_fallo", { papu: gan })}`,
      `🏆 ${gan} se lleva${v.ganadores.length === 1 ? "" : "n"} **${fmt(v.premioCada)}** Shaulitas${v.ganadores.length > 1 ? " cada uno" : ""} (bote ${fmt(v.bote)}; Gallerian cobra ${fmt(v.tajada)}).`,
      "-# El próximo juicio llega cuando menos lo esperen. 🕰️",
    ].join("\n");
  }

  /** Agrega una línea al mensaje del juicio y le quita el botón. */
  private async anotar(x: Juicio, linea: string): Promise<void> {
    if (!x.canal || !x.mensaje) return;
    const ch = await this.d.sendable(x.canal, this.bot).catch(() => null);
    const msg = ch && "messages" in ch ? await ch.messages.fetch(x.mensaje).catch(() => null) : null;
    await msg?.edit({ content: `${msg.content}\n\n${linea}`.slice(0, 2000), components: [], allowedMentions: { parse: [] } }).catch(() => {});
  }

  // ───────────────────────── /tribunal ─────────────────────────

  /** /tribunal (GyroP y admins): abre un juicio aquí, o lo cierra ya con `cerrar`. */
  async comando(i: ChatInputCommandInteraction): Promise<void> {
    if (!this.d.owners.has(i.user.id) && !(await this.d.isStaff(i.user.id))) return void (await i.reply({ content: "El Tribunal lo abren GyroP y los admins. ⚖️", flags: MessageFlags.Ephemeral }));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (i.options.getBoolean("cerrar")) {
      const ok = await this.cerrar(true);
      return void (await i.editReply(ok ? "⚖️ Cerré el juicio y publiqué el fallo." : "No hay ningún juicio abierto."));
    }
    const r = await this.abrir(i.channelId).catch((e) => (logError("Tribunal de Gallerian (abrir)", e), "No pude publicarlo aquí."));
    await i.editReply(typeof r === "string" ? `❌ ${r}` : `⚖️ Juicio abierto: cierra <t:${unix(r.cierraAt)}:R>.`);
  }
}
