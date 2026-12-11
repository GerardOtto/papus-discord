// Postulaciones a 🛡️ Mod en Discord (8 dic. 2026; src/postulaciones/service.ts). Todo lo atiende Neru: /postular
// revisa los requisitos y abre el formulario; la postulación llega a #moderación (solo GyroP y los 👑 Admin la ven) con
// «Aceptar» y «Rechazar»; al aceptar, Teto le da el rol de Mod. Un Mod solo modera (src/moderation/staff.ts). Al Papu
// se le avisa por privado (si tiene los MD cerrados, se le dice a quien decidió).
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Client,
  type Guild,
  type ModalSubmitInteraction,
} from "discord.js";
import type { LevelService } from "../levels/service";
import { stripNickTag } from "../levels/rules";
import { logError, type LogFn } from "../log";
import type { Chequeo, Postulacion, PostulacionService, Postulante } from "../postulaciones/service";
import { channelKey, findTextChannel } from "./channels";

const P = "postu:";
const COLOR_MOD = 0xe5484d;

export interface PostulacionesDiscordDeps {
  service: PostulacionService;
  levels: LevelService;
  /** Machetazos activos del Papu. */
  machetazos: (userId: string) => number;
  owners: ReadonlySet<string>;
  /** GyroP o un 👑 Admin: abren, cierran, aceptan y rechazan. */
  isAdmin: (userId: string) => Promise<boolean>;
  /** Ya está en el equipo (GyroP, admin o Mod): no postula. */
  enEquipo: (userId: string) => Promise<boolean>;
  /** Nombre del rol de Mod (config/servidor.json, `mod`). */
  modRole: string | null;
  clients: { teto: Client; neru: Client };
  guild: () => Guild;
  report: (text: string) => Promise<void>;
  log: LogFn;
}

const unix = (t: number) => Math.floor(t / 1000);

export class PostulacionesDiscord {
  constructor(private readonly d: PostulacionesDiscordDeps) {}

  private get s(): PostulacionService {
    return this.d.service;
  }

  private async postulante(userId: string): Promise<Postulante> {
    const snap = this.d.levels.snapshot(userId);
    const member = await this.d.guild().members.fetch(userId).catch(() => null);
    return {
      userId,
      nivel: snap.level,
      prestigio: snap.prestige,
      entro: member?.joinedTimestamp ?? null,
      machetazos: this.d.machetazos(userId),
      staff: await this.d.enEquipo(userId),
    };
  }

  private motivo(c: Extract<Chequeo, { ok: false }>): string {
    const s = this.s.settings;
    switch (c.motivo) {
      case "cerradas":
        return "🛡️ Las postulaciones a Mod están cerradas por ahora. GyroP avisa cuando se abran.";
      case "staff":
        return "🛡️ Ya eres parte del equipo. 💜";
      case "pendiente":
        return "🛡️ Ya tienes una postulación esperando respuesta de GyroP.";
      case "nivel":
        return `🛡️ Para postular necesitas nivel **${s.nivelMinimo}** (o un prestigio). Sigue participando: los niveles suben hablando en el servidor.`;
      case "antiguedad":
        return `🛡️ Para postular necesitas **${s.diasEnServidor} días** en el servidor. Podrás <t:${unix(c.hasta!)}:R>.`;
      case "machetazos":
        return "🛡️ No puedes postular con machetazos activos de Neru. Vuelve a intentarlo cuando se te pasen.";
      case "espera":
        return `🛡️ Tu última postulación es reciente. Puedes volver a postular <t:${unix(c.hasta!)}:R>.`;
    }
  }

  // ───────────────────────── comandos ─────────────────────────

  /** /postular: requisitos y formulario (o, si ya tiene una pendiente, la opción de retirarla). */
  async postular(i: ChatInputCommandInteraction): Promise<void> {
    const p = await this.postulante(i.user.id);
    const c = this.s.puede(p);
    if (!c.ok) {
      const pend = c.motivo === "pendiente" ? this.s.pendienteDe(i.user.id) : null;
      await i.reply({
        content: this.motivo(c) + (pend ? `\n-# La enviaste <t:${unix(pend.creada)}:R>.` : ""),
        components: pend ? [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`${P}retirar:${pend.id}`).setLabel("Retirar mi postulación").setStyle(ButtonStyle.Secondary))] : [],
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const modal = new ModalBuilder()
      .setCustomId(`${P}form`)
      .setTitle("Postular a 🛡️ Mod")
      .addLabelComponents(
        ...this.s.settings.preguntas.map((q) =>
          new LabelBuilder()
            .setLabel(q.texto)
            .setTextInputComponent(
              new TextInputBuilder()
                .setCustomId(q.id)
                .setStyle(q.corta ? TextInputStyle.Short : TextInputStyle.Paragraph)
                .setMaxLength(q.max)
                .setRequired(q.obligatoria),
            ),
        ),
      );
    await i.showModal(modal);
  }

  /** /postulaciones (solo GyroP): abrir, cerrar o ver cuántas esperan. */
  async admin(i: ChatInputCommandInteraction): Promise<void> {
    if (!(await this.d.isAdmin(i.user.id))) return void (await i.reply({ content: "Solo GyroP y los admins abren y cierran las postulaciones. 🛡️", flags: MessageFlags.Ephemeral }));
    const accion = i.options.getString("accion") ?? "ver";
    if (accion === "abrir" || accion === "cerrar") this.s.setAbiertas(accion === "abrir");
    const pend = this.s.pendientes();
    const s = this.s.settings;
    await i.reply({
      content: [
        `🛡️ Postulaciones a Mod: **${this.s.abiertas() ? "abiertas" : "cerradas"}**${accion === "abrir" || accion === "cerrar" ? " (cambiado ahora)" : ""}.`,
        `Requisitos: nivel ${s.nivelMinimo} o prestigio, ${s.diasEnServidor} días en el servidor, sin machetazos activos; ${s.diasEntrePostulaciones} días entre postulaciones.`,
        pend.length ? `Esperan respuesta (${pend.length}): ${pend.map((p) => (p.messageId && p.channelId ? `[${p.nombre}](https://discord.com/channels/${this.d.guild().id}/${p.channelId}/${p.messageId})` : p.nombre)).join(", ")}.` : "No hay postulaciones esperando.",
        this.s.abiertas() ? "-# Los Papus postulan con /postular (Neru)." : "",
      ]
        .filter(Boolean)
        .join("\n"),
      flags: MessageFlags.Ephemeral,
    });
    if (accion === "abrir" || accion === "cerrar") this.d.log(`🛡️ Postulaciones a Mod ${accion === "abrir" ? "abiertas" : "cerradas"}`);
  }

  // ───────────────────────── formulario y botones ─────────────────────────

  async modal(i: ModalSubmitInteraction): Promise<boolean> {
    if (i.customId !== `${P}form`) return false;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const respuestas = Object.fromEntries(this.s.settings.preguntas.map((q) => [q.id, i.fields.getTextInputValue(q.id) ?? ""]));
    const member = await this.d.guild().members.fetch(i.user.id).catch(() => null);
    const nombre = stripNickTag(member?.displayName ?? i.user.globalName ?? i.user.username);
    const res = this.s.crear(await this.postulante(i.user.id), nombre, respuestas);
    if (!res.ok) return void (await i.editReply(this.motivo(res))), true;
    const post = res.postulacion;
    const publicada = await this.publicar(post).catch((e) => (logError("postulación a Mod", e), false));
    if (!publicada) await this.d.report(`⚠️ Postulación a Mod de <@${post.userId}> (#${post.id}) guardada, pero no pude publicarla en #${this.s.settings.canal}. Revisa el canal y los permisos de Neru.`);
    await i.editReply("🛡️ ¡Listo! Tu postulación le llegó a GyroP. Te aviso por privado cuando la revisen (deja abiertos los MD del servidor). Si cambias de idea, usa /postular otra vez para retirarla.");
    this.d.log(`🛡️ ${nombre} postuló a Mod (#${post.id})`);
    return true;
  }

  async button(i: ButtonInteraction): Promise<boolean> {
    if (!i.customId.startsWith(P)) return false;
    const [, accion, rawId] = i.customId.split(":");
    const id = Number(rawId);
    const post = this.s.get(id);
    if (!post) return void (await i.reply({ content: "Esa postulación ya no existe.", flags: MessageFlags.Ephemeral })), true;
    if (accion === "retirar") {
      if (post.userId !== i.user.id) return void (await i.reply({ content: "Esa postulación no es tuya.", flags: MessageFlags.Ephemeral })), true;
      const r = this.s.decidir(id, "retirada", i.user.id);
      await i.update({ content: r ? `🛡️ Retiraste tu postulación. Puedes volver a postular en ${this.s.settings.diasEntrePostulaciones} días.` : "Esa postulación ya fue revisada.", components: [] });
      if (r) await this.marcar(r, `↩️ La retiró <@${r.userId}>.`);
      return true;
    }
    if (accion !== "aceptar" && accion !== "rechazar") return false;
    if (!(await this.d.isAdmin(i.user.id))) return void (await i.reply({ content: "Solo GyroP y los admins aceptan o rechazan postulaciones. 🛡️", flags: MessageFlags.Ephemeral })), true;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const r = this.s.decidir(id, accion === "aceptar" ? "aceptada" : "rechazada", i.user.id);
    if (!r) return void (await i.editReply("Esa postulación ya estaba resuelta.")), true;
    if (accion === "aceptar") {
      const rol = await this.darRol(r.userId).then(
        () => true,
        (e) => (logError("rol de Mod", e), false),
      );
      const dm = await this.avisar(
        r.userId,
        [
          "🛡️ ¡Aceptaron tu postulación! Ya eres **Mod** del servidor de los Papus. Tu trabajo es moderar:",
          "• 🪓 /machetazo y ⚠️ /advertir con Neru (o clic derecho en un mensaje → Apps → «Machetazo (Neru)» / «Advertir (Neru)»);",
          "• 🔇 silenciar con el timeout de Discord (clic derecho en el Papu → «Aislar temporalmente»);",
          "• 📝 escribe en #revisión-de-mods para contarle a GyroP un bug o algo raro.",
          ...(this.s.settings.sueldo?.activo
            ? [`• 💰 Sueldo: **${this.s.settings.sueldo.monto} Shaulitas** cada lunes si la semana anterior escribiste al menos ${this.s.settings.sueldo.mensajesPorDia} mensajes en ${this.s.settings.sueldo.dias} días distintos.`]
            : []),
          ...(this.s.settings.insignia ? ["• 🛡️ Insignia «Mod del servidor» en tu colección: póntela en /tienda → Mi tarjeta."] : []),
          "Todo lo que haces le llega a GyroP para revisarlo. No sancionas a otros Mods ni a los admins. ¡Gracias por ayudar! 💜",
        ].join("\n"),
      );
      await this.marcar(r, `✅ Aceptada por <@${i.user.id}> <t:${unix(r.decidida!)}:R>.${rol ? "" : " ⚠️ No pude darle el rol: pónselo a mano."}`);
      await i.editReply(`✅ Aceptada: <@${r.userId}> ${rol ? "ya tiene el rol de Mod" : "no recibió el rol (pónselo a mano)"}${dm ? " y le avisé por privado" : "; tiene los MD cerrados, avísale tú"}.`);
      await this.d.report(`🛡️ <@${r.userId}> es Mod: aceptaron su postulación (#${r.id}).`);
    } else {
      const dm = await this.avisar(r.userId, "🛡️ Revisaron tu postulación a Mod y esta vez no quedó. ¡Gracias por querer ayudar! Puedes volver a intentarlo más adelante. 💜");
      await this.marcar(r, `❌ Rechazada por <@${i.user.id}> <t:${unix(r.decidida!)}:R>.`);
      await i.editReply(`❌ Rechazada.${dm ? " Le avisé por privado." : " Tiene los MD cerrados: no le llegó el aviso."}`);
    }
    this.d.log(`🛡️ Postulación #${r.id} de ${r.nombre}: ${r.estado}`);
    return true;
  }

  // ───────────────────────── #moderación ─────────────────────────

  private async publicar(post: Postulacion): Promise<boolean> {
    const ch = findTextChannel(this.d.guild(), this.s.settings.canal);
    if (!ch) return false;
    const neruCh = await this.d.clients.neru.channels.fetch(ch.id);
    if (!neruCh?.isSendable()) return false;
    const embed = new EmbedBuilder()
      .setColor(COLOR_MOD)
      .setTitle(`🛡️ Postulación a Mod #${post.id}: ${post.nombre}`.slice(0, 256))
      .setDescription(`<@${post.userId}> · nivel ${post.nivel} · enviada <t:${unix(post.creada)}:f>`)
      .addFields(
        this.s.settings.preguntas.map((q) => ({ name: q.texto, value: (post.respuestas[q.id] || "—").slice(0, 1024) })),
      );
    const msg = await neruCh.send({
      content: "-# Aceptan o rechazan GyroP y los 👑 Admin.",
      embeds: [embed],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`${P}aceptar:${post.id}`).setLabel("Aceptar").setEmoji("✅").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`${P}rechazar:${post.id}`).setLabel("Rechazar").setEmoji("❌").setStyle(ButtonStyle.Danger),
        ),
      ],
      allowedMentions: { parse: [] },
    });
    this.s.setMensaje(post.id, ch.id, msg.id);
    return true;
  }

  /** Quita los botones del mensaje de #moderación y deja cómo terminó. */
  private async marcar(post: Postulacion, linea: string): Promise<void> {
    if (!post.channelId || !post.messageId) return;
    const ch = await this.d.clients.neru.channels.fetch(post.channelId).catch(() => null);
    const msg = ch && "messages" in ch ? await ch.messages.fetch(post.messageId).catch(() => null) : null;
    await msg?.edit({ content: linea, components: [], allowedMentions: { parse: [] } }).catch((e) => logError("editar postulación", e));
  }

  /** Teto le da el rol de Mod (ya existe: lo crea `npm run servidor`). */
  private async darRol(userId: string): Promise<void> {
    const nombre = this.d.modRole;
    if (!nombre) throw new Error("no hay rol de Mod en config/servidor.json");
    const guild = await this.d.clients.teto.guilds.fetch(this.d.guild().id);
    await guild.roles.fetch();
    const role = guild.roles.cache.find((r) => channelKey(r.name) === channelKey(nombre));
    if (!role) throw new Error(`no encuentro el rol ${nombre}`);
    await guild.members.addRole({ user: userId, role: role.id, reason: "Postulación a Mod aceptada por GyroP" });
  }

  /** Mensaje privado de Neru; false si no le llega (MD cerrados). */
  private async avisar(userId: string, texto: string): Promise<boolean> {
    try {
      const u = await this.d.clients.neru.users.fetch(userId);
      await u.send(texto);
      return true;
    } catch {
      return false;
    }
  }
}
