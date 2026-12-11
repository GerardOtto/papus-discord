// Cajitas sorpresa de Navidad en Discord (GyroP, 10 dic. 2026; src/navidad/, config/navidad.json). /cajas (Teto) es
// privado: ver las cajas, abrirlas, regalarlas y fabricar. Los regalos bajo el árbol los deja un Vocaloid al azar en un
// canal al azar (el primero que toca el botón se la lleva) y la Nochebuena la reparte Teto en #general. Las frases son
// fijas (content/frases/navidad.json, sin LLM ni cuota). El premio secreto por regalar no se nombra nunca: solo llega.
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  UserSelectMenuBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type MessageActionRowComponentBuilder,
  type SendableChannels,
  type UserSelectMenuInteraction,
} from "discord.js";
import type { BotId } from "../config";
import type { LevelService } from "../levels/service";
import { logError, type LogFn } from "../log";
import { TAMANOS, type Tamano } from "../navidad/rules";
import type { NavidadService, Suelta } from "../navidad/service";
import type { Phrases } from "../phrases/catalog";
import { findTextChannel } from "./channels";

const P = "navidad:";
type Row = ActionRowBuilder<MessageActionRowComponentBuilder>;
interface Screen {
  content: string;
  components: Row[];
}

export interface NavidadDiscordDeps {
  navidad: NavidadService;
  levels: LevelService;
  phrases: Phrases;
  owners: ReadonlySet<string>;
  guild: () => Guild;
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  /** Bots encendidos (los regalos bajo el árbol solo los deja uno de ellos). */
  activos: () => ReadonlySet<string>;
  /** Abre una publicación en un foro (#novedades) con ese bot; devuelve su id o null si no pudo. */
  publicarForo?: (bot: BotId, canal: string, titulo: string, etiquetas: string[], texto: string) => Promise<string | null>;
  /** Después de regalar (puede cumplir la misión de la ruleta). */
  actividad?: (userId: string, channelId: string | null) => void;
  report: (text: string) => Promise<void>;
  log: LogFn;
}

const unix = (t: number) => Math.ceil(t / 1000);

export class NavidadDiscord {
  constructor(private readonly d: NavidadDiscordDeps) {}

  private get n(): NavidadService {
    return this.d.navidad;
  }

  private row(...c: (ButtonBuilder | UserSelectMenuBuilder)[]): Row {
    return new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(...c);
  }

  private btn(id: string, label: string, emoji: string, style = ButtonStyle.Secondary, disabled = false): ButtonBuilder {
    return new ButtonBuilder().setCustomId(`${P}${id}`).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
  }

  // ───────────────────────── /cajas ─────────────────────────

  private screen(userId: string, header = ""): Screen {
    const s = this.n.settings;
    const inv = this.n.inventario(userId);
    const total = TAMANOS.reduce((a, t) => a + inv[t].total, 0);
    const lineas = TAMANOS.map((t) => `${s.cajas[t].emoji} **${s.cajas[t].nombre}**: ${inv[t].total}`);
    const como = this.n.ganando()
      ? `-# Se ganan hasta el ${fecha(s.ganar.hasta)}: misiones de **/ruleta**, regalos bajo el árbol que dejan los Vocaloids en los canales, la raid de jefe y la Nochebuena. Se abren y se regalan hasta el ${fecha(s.vencen)}.`
      : this.n.abiertas()
        ? `-# Ya no se ganan más, pero puedes abrirlas, regalarlas o intercambiarlas hasta el ${fecha(s.vencen)}; después se van.`
        : "-# La Navidad ya pasó. 🎄";
    const content = [header, "🎄 **Tus cajitas de Navidad**", ...lineas, total ? "" : "\nTodavía no tienes cajitas.", this.ninosMalos(userId), como].filter((x) => x !== "").join("\n");
    const rows: Row[] = [];
    for (const t of TAMANOS) {
      const c = inv[t].total;
      if (!c) continue;
      const f = s.fabricar[t];
      const botones = [this.btn(`abrir:${t}`, "Abrir", s.cajas[t].emoji, ButtonStyle.Success), this.btn(`regalar:${t}`, "Regalar", "💝", ButtonStyle.Primary)];
      if (f) botones.push(this.btn(`fabricar:${t}`, `${f.necesita} → 1 ${s.cajas[f.da].nombre.toLowerCase()}`, s.cajas[f.da].emoji, ButtonStyle.Secondary, c < f.necesita));
      rows.push(this.row(...botones));
    }
    return { content, components: rows.slice(0, 5) };
  }

  /** La lista de niños malos (top 5 de carbón) y los carbones del Papu; vacío si nadie sacó carbón. */
  private ninosMalos(userId: string): string {
    if (!this.n.settings.carbon) return "";
    const top = this.n.listaNinosMalos(5);
    if (!top.length) return "";
    const mios = this.n.carbones(userId);
    const lineas = top.map((r, k) => `${k === 0 ? "😈" : `${k + 1}.`} <@${r.userId}> · ${r.n} 🪨`);
    return ["", "📜 **Lista de niños malos** (carbón de las cajitas)", ...lineas, mios && !top.some((r) => r.userId === userId) ? `-# Tú: ${mios} 🪨` : ""].filter(Boolean).join("\n");
  }

  async cajas(i: ChatInputCommandInteraction): Promise<void> {
    if (!this.n.settings.activo) return void (await i.reply({ content: "Las cajitas de Navidad no están activas. 🎄", flags: MessageFlags.Ephemeral }));
    await i.reply({ ...this.screen(i.user.id), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  }

  /** Botones de /cajas y de los regalos. Devuelve false si no es de aquí. */
  async button(i: ButtonInteraction): Promise<boolean> {
    if (!i.customId.startsWith(P)) return false;
    const [accion, arg] = i.customId.slice(P.length).split(":");
    const t = arg as Tamano;
    if (accion === "tomar") return void (await this.tomar(i, Number(arg))), true;
    if (accion === "inicio") return void (await i.update(this.screen(i.user.id))), true;
    if (!TAMANOS.includes(t)) return true;
    if (accion === "abrir") {
      const r = this.n.abrir(i.user.id, t);
      if (!r.ok) {
        const motivo = { sin_cajas: "Ya no te quedan de esas.", vencidas: "Las cajitas ya vencieron. 🎄", apagado: "Las cajitas no están activas." }[r.motivo];
        return void (await i.update(this.screen(i.user.id, `❌ ${motivo}\n`))), true;
      }
      const c = r.carbon;
      const carbon = c
        ? [
            c.insignia ? "🪨 Te llevaste la insignia **Carbón**: ya está en tu colección." : "",
            c.titulo ? `😈 ¡Eres el **#1 en la lista de niños malos**! (${c.total} 🪨) El título ya está en tu colección.` : "",
          ]
        : [];
      const head = [`${this.n.settings.cajas[t].emoji} **¡Abriste una ${this.n.settings.cajas[t].nombre.toLowerCase()}!**`, ...r.premios.map((p) => `• ${p.texto}`), ...carbon.filter(Boolean), ""].join("\n");
      await i.update(this.screen(i.user.id, head));
      if (c?.titulo && i.channelId) {
        // Neru avisa en el canal cuando el título cambia de dueño (frases fijas, sin LLM).
        const ch = await this.d.sendable("neru", i.channelId).catch(() => null);
        const text = this.d.phrases.pick("navidad", "nino_malo", { papu: `<@${i.user.id}>`, n: String(c.total) });
        if (ch) await ch.send({ content: text, allowedMentions: { users: [i.user.id] } }).catch((e) => logError("lista de niños malos", e));
        this.d.log(`😈 ${i.user.username} es el #1 en la lista de niños malos (${c.total} carbones)${c.quitadoA ? `; se lo quitó a ${c.quitadoA}` : ""}`);
      }
      this.d.log(`🎁 ${i.user.username} abrió una caja ${t}: ${r.premios.map((p) => p.texto.replace(/\*/g, "")).join(", ")}`);
      return true;
    }
    if (accion === "regalar") {
      if (this.n.de(i.user.id, t).total <= 0) return void (await i.update(this.screen(i.user.id, "❌ Ya no te quedan de esas.\n"))), true;
      await i.update({
        content: `💝 **¿A quién le regalas una ${this.n.nombre(t)}?** Es gratis: no te piden nada a cambio. Teto lo anuncia en este canal.`,
        components: [this.row(new UserSelectMenuBuilder().setCustomId(`${P}a:${t}`).setPlaceholder("Elige a un Papu").setMinValues(1).setMaxValues(1)), this.row(this.btn("inicio", "Volver", "⬅️"))],
      });
      return true;
    }
    if (accion === "fabricar") {
      const r = this.n.fabricar(i.user.id, t);
      const head = r.ok
        ? `🛠️ **¡Listo!** Juntaste ${this.n.nombre(t, r.usadas)} y salió **1 ${this.n.nombre(r.da)}**.\n`
        : `❌ ${{ faltan: "No te alcanzan.", no_se_fabrica: "Esa no se fabrica.", vencidas: "Las cajitas ya vencieron. 🎄" }[r.motivo]}\n`;
      await i.update(this.screen(i.user.id, head));
      return true;
    }
    return true;
  }

  /** ¿Está en el servidor quien recibe? (todo regalo de una caja propia cuenta para el premio secreto; GyroP, 10 dic. 2026). */
  private async existe(toId: string): Promise<boolean> {
    const mb = await this.d.guild().members.fetch(toId).catch(() => null);
    return !!mb && !mb.user.bot;
  }

  /** Menú de Papus de Regalar. Devuelve false si no es de aquí. */
  async userSelect(i: UserSelectMenuInteraction): Promise<boolean> {
    if (!i.customId.startsWith(`${P}a:`)) return false;
    const t = i.customId.slice(`${P}a:`.length) as Tamano;
    const to = i.users.first();
    if (!to || !TAMANOS.includes(t)) return true;
    if (to.bot) return void (await i.update(this.screen(i.user.id, "🤖 Los Vocaloids ya tienen muchos regalos. Elige a un Papu.\n"))), true;
    if (!(await this.existe(to.id))) return void (await i.update(this.screen(i.user.id, "❌ Ese Papu no está en el servidor.\n"))), true;
    const r = this.n.regalar(i.user.id, to.id, t, true);
    if (!r.ok) {
      const motivo = { a_ti: "No puedes regalarte una a ti mismo. 🎄", sin_cajas: "Ya no te quedan de esas.", vencidas: "Las cajitas ya vencieron. 🎄", apagado: "Las cajitas no están activas." }[r.motivo];
      return void (await i.update(this.screen(i.user.id, `❌ ${motivo}\n`))), true;
    }
    // El premio secreto: llega como sorpresa, sin decir por qué (GyroP: que regalar no sea por codicia).
    const bono = r.bono ? `\n🎅 **¡Sorpresa!** Alguien dejó **1 ${this.n.nombre(r.bono)}** bajo tu árbol. Ve a verla. 🎄\n` : "";
    await i.update(this.screen(i.user.id, `💝 **¡Listo!** Le regalaste una ${this.n.nombre(t)} a <@${to.id}>.\n${bono}`));
    const ch = i.channelId ? await this.d.sendable("teto", i.channelId).catch(() => null) : null;
    const text = this.d.phrases.pick("navidad", "regalo", { papu: `<@${to.id}>`, de: `<@${i.user.id}>`, caja: this.n.nombre(t) });
    if (ch) await ch.send({ content: `${text}\n-# Ábrela con **/cajas**.`, allowedMentions: { users: [to.id] } }).catch((e) => logError("regalo de cajita", e));
    this.d.actividad?.(i.user.id, i.channelId);
    this.d.log(`💝 ${i.user.username} le regaló una caja ${t} a ${to.username}${r.bono ? ` · premio secreto: ${r.bono}` : ""}`);
    return true;
  }

  // ───────────────────────── regalos bajo el árbol y Nochebuena ─────────────────────────

  /** Cada minuto: cierra los que vencieron, la Nochebuena y el próximo regalo bajo el árbol. */
  async tick(now = Date.now()): Promise<void> {
    if (!this.n.settings.activo) return;
    const borradas = this.n.vencer(now);
    if (borradas) this.d.log(`🎄 Vencieron ${borradas} cajitas sin abrir.`);
    for (const s of this.n.vencidas(now)) await this.cerrar(s).catch((e) => logError("cerrar regalo de Navidad", e));
    if (this.n.anuncioPendiente(now)) await this.anunciar(now).catch((e) => logError("anuncio de las cajitas", e));
    if (this.n.nochebuenaAhora(now)) await this.nochebuena(now).catch((e) => logError("Nochebuena", e));
    const prox = this.n.proximaSuelta(now, this.d.activos());
    if (prox) await this.soltar(prox.bot as BotId, prox.canal, prox.caja, now).catch((e) => logError("regalo bajo el árbol", e));
  }

  /** Un Vocaloid deja un regalo en un canal (también GyroP para probar: /cajas soltar). */
  async soltar(bot: BotId, canal: string, pedida: Tamano | "aleatorio", now = Date.now()): Promise<Suelta | null> {
    const caja = pedida === "aleatorio" ? this.n.cajaAleatoria() : pedida;
    const ch = findTextChannel(this.d.guild(), canal) ?? findTextChannel(this.d.guild(), "general");
    if (!ch) return null;
    const s = this.n.crearSuelta("suelta", bot, ch.id, caja, now);
    const send = await this.d.sendable(bot, ch.id);
    const msg = await send.send({
      content: `${this.d.phrases.pick("navidad", "suelta", { caja: `**${this.n.nombre(caja)}**` })}\n-# El primero que la toque se la lleva · se va <t:${unix(s.venceAt)}:R>`,
      components: [this.row(this.btn(`tomar:${s.id}`, "¡La quiero!", "🎁", ButtonStyle.Success))],
      allowedMentions: { parse: [] },
    });
    this.n.fijarMensaje(s.id, msg.id);
    this.d.log(`🎁 ${bot} dejó una caja ${caja} en #${ch.name}`);
    return s;
  }

  /** El anuncio del evento en #novedades (sale una vez; si falla, se reintenta cada minuto). */
  private async anunciar(now: number): Promise<void> {
    const a = this.n.settings.anuncio!;
    const id = await this.d.publicarForo?.(a.bot as BotId, a.canal, a.titulo, a.etiquetas, a.texto);
    if (!id) return;
    this.n.anuncioHecho(id, now);
    await this.d.report(`🎄 Anuncio de las cajitas publicado por ${a.bot} en #${a.canal}.`);
  }

  private async nochebuena(now: number): Promise<void> {
    const nb = this.n.settings.nochebuena!;
    const ch = findTextChannel(this.d.guild(), nb.canal);
    if (!ch) return;
    const s = this.n.crearSuelta("nochebuena", nb.bot, ch.id, nb.cajaPrimeros, now);
    const send = await this.d.sendable(nb.bot as BotId, ch.id);
    const msg = await send.send({
      content: `${this.d.phrases.pick("navidad", "nochebuena", { n: nb.primeros, grande: `**${this.n.nombre(nb.cajaPrimeros)}**`, chica: `**${this.n.nombre(nb.cajaResto)}**` })}\n-# Una por Papu · hasta <t:${unix(s.venceAt)}:t>`,
      components: [this.row(this.btn(`tomar:${s.id}`, "¡Mi regalo!", "🎄", ButtonStyle.Success))],
      allowedMentions: { parse: [] },
    });
    this.n.fijarMensaje(s.id, msg.id);
    await this.d.report(`🎄 Nochebuena: ${nb.bot} reparte regalos en #${ch.name}.`);
  }

  private async tomar(i: ButtonInteraction, id: number): Promise<void> {
    const r = this.n.tomar(id, i.user.id);
    if (!r.ok) {
      const motivo = {
        no_existe: "Ese regalo ya no existe.",
        tomada: "¡Uy! Alguien fue más rápido. 🏃",
        vencida: "Ese regalo ya se fue. 🎄",
        tope: `Ya te llevaste ${this.n.settings.sueltas?.maxPorPapuDia ?? 0} regalos bajo el árbol hoy: deja algunos para los demás. 🎄`,
        ya_tienes: "Ya tienes tu regalo de Nochebuena. 🎄",
      }[r.motivo];
      return void (await i.reply({ content: motivo, flags: MessageFlags.Ephemeral }));
    }
    if (r.suelta.tipo === "nochebuena") {
      await i.reply({ content: `🎄 **¡Feliz Navidad!** Fuiste el Papu **#${r.puesto}**: te llevas **1 ${this.n.nombre(r.caja)}**. Ábrela con **/cajas**.`, flags: MessageFlags.Ephemeral });
      return;
    }
    const texto = this.d.phrases.pick("navidad", "tomada", { papu: `<@${i.user.id}>`, caja: `**${this.n.nombre(r.caja)}**` });
    await i.update({ content: `${texto}\n-# Ábrela con **/cajas**.`, components: [], allowedMentions: { parse: [] } });
    this.d.log(`🎁 ${i.user.username} se llevó la caja ${r.caja} de ${r.suelta.bot}`);
  }

  /** Regalo que venció: nadie lo tomó (bajo el árbol) o terminó la Nochebuena (resumen). */
  private async cerrar(s: Suelta): Promise<void> {
    if (!s.mensaje) return;
    const ch = await this.d.sendable(s.bot as BotId, s.canal).catch(() => null);
    if (!ch || !("messages" in ch)) return;
    const msg = await ch.messages.fetch(s.mensaje).catch(() => null);
    if (!msg) return;
    if (s.tipo === "nochebuena") {
      const tomas = this.n.tomas(s.id);
      const nb = this.n.settings.nochebuena!;
      const primeros = tomas.slice(0, nb.primeros).map((x) => `<@${x.userId}>`);
      await msg.edit({
        content: `${this.d.phrases.pick("navidad", "nochebuena_cierre", { n: tomas.length })}${primeros.length ? `\n🎄 Los primeros: ${primeros.join(", ")}` : ""}`,
        components: [],
        allowedMentions: { parse: [] },
      });
      return;
    }
    if (s.ganador) return;
    await msg.edit({ content: this.d.phrases.pick("navidad", "se_fue", { caja: `**${this.n.nombre(s.caja)}**` }), components: [], allowedMentions: { parse: [] } });
  }

  // ───────────────────────── misiones y raid ─────────────────────────

  /** Misiones de la ruleta cumplidas: su caja (texto para el aviso de Teto, o null fuera de Navidad). */
  porMisiones(userId: string, n: number): string | null {
    const t = this.n.porMisiones(userId, n);
    return t ? `🎁 +${this.n.nombre(t, n)} de Navidad (**/cajas**)` : null;
  }

  /** Raid acertada: su caja (línea para el anuncio, o null). */
  porRaid(userIds: string[]): string | null {
    const t = this.n.porRaid(userIds);
    return t ? `🎁 Por acertar, **1 ${this.n.nombre(t)}** de Navidad para ${userIds.map((u) => `<@${u}>`).join(", ")}.` : null;
  }
}

const MESES = ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "sep.", "oct.", "nov.", "dic."];
/** «25 de dic.» */
function fecha(day: string): string {
  return `${Number(day.slice(8, 10))} de ${MESES[Number(day.slice(5, 7)) - 1]}`;
}

