// Mango9374 en Discord (src/services/mango.ts): su propio cliente, fuera de los Vocaloids. Da los numeros del dia (o, a
// veces, una frase fija) y lleva la foto de perfil del Papu real al que imita.
// Desde el 2 dic. 2026 (GyroP) lo que dice solo lo ve el Papu que lo llama, como los avisos privados de Teto («Solo tú
// puedes ver esto»): /mango responde en efímero. Un @ no admite respuesta efímera (solo los comandos y botones), así que
// a un @ contesta con un botón «🥭 Ver mis números» que muestra los números en efímero a quien lo toca; el mensaje del
// botón se borra cuando lo toca quien lo nombró, o a los 2 min. La frase (1 de cada 3) sí sale pública: es la broma.
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  REST,
  Routes,
  SlashCommandBuilder,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type Interaction,
  type Message,
} from "discord.js";
import { kvGet, kvSet, type Db } from "../db/database";
import { logError, type LogFn } from "../log";
import { channelKey } from "./channels";
import { mentionsUser, saysMango, type MangoService } from "../services/mango";

const AVATAR_KEY = "mango:avatar";
/** Cuánto dura el botón de un @ antes de borrarse. */
const BOTON_MS = 120_000;
/** Botón «Ver mis números»: `mango:ver:<id de quien lo nombró>`. */
const BOTON_ID = "mango:ver:";

/** El comando de Mango (en su propia app): los números del día, solo para quien lo usa. */
export const MANGO_COMMAND = new SlashCommandBuilder().setName("mango").setDescription("Tus números del día según Mango9374 (solo los ves tú)").toJSON();

/** Parte un texto en mensajes de hasta `max` caracteres, por líneas (Discord: 2.000 por mensaje). */
export function partir(text: string, max = 2000): string[] {
  const out: string[] = [];
  let cur = "";
  for (const line of text.split("\n")) {
    const l = line.length > max ? line.slice(0, max - 1) + "…" : line;
    if (cur && cur.length + 1 + l.length > max) {
      out.push(cur);
      cur = l;
    } else cur = cur ? `${cur}\n${l}` : l;
  }
  if (cur) out.push(cur);
  return out;
}

export interface MangoDeps {
  service: MangoService;
  token: string;
  /** Servidor donde registra /mango. */
  guildId: string;
  db: Db;
  owners: ReadonlySet<string>;
  /** Numeros del dia ya escritos (src/services/estadisticas.ts): los de un Papu y los totales para GyroP. */
  stats: { papu: (userId: string) => string; server: () => string };
  report: (text: string) => Promise<void>;
  log: LogFn;
  /** ¿Está casado con Mango9374? (beneficio de boda, 1 dic. 2026: siempre le da los números). */
  casado?: (userId: string) => boolean;
  /**
   * Botones de otros sistemas en mensajes que publica Mango9374 (Discord le entrega el clic a su app, no a la de Teto):
   * «Renovar votos» de su boda y la pregunta que sale (4 dic. 2026). Devuelve si lo atendió.
   */
  otrosBotones?: (i: ButtonInteraction) => Promise<boolean>;
}

export class MangoDiscord {
  readonly client: Client;

  constructor(private readonly d: MangoDeps) {
    this.client = new Client({ intents: [GatewayIntentBits.Guilds], enforceNonce: true, allowedMentions: { parse: ["users"], repliedUser: true } }); // como SAFE_MENTIONS de app.ts
    this.client.on(Events.Error, (e) => logError("cliente mango", e));
    this.client.on(Events.InteractionCreate, (i) => void this.onInteraction(i).catch((e) => logError("Mango9374 (interacción)", e)));
  }

  get userId(): string | null {
    return this.client.user?.id ?? null;
  }

  async start(): Promise<void> {
    const ready = new Promise<void>((resolve) => this.client.once(Events.ClientReady, () => resolve()));
    await this.client.login(this.d.token);
    await ready;
    this.client.user!.setPresence({ status: "online" });
    this.d.log(`mango en línea como ${this.client.user!.tag}`);
    await new REST()
      .setToken(this.d.token)
      .put(Routes.applicationGuildCommands(this.client.application!.id, this.d.guildId), { body: [MANGO_COMMAND] })
      .catch((e) => logError("registrar /mango", e));
  }

  async stop(): Promise<void> {
    await this.client.destroy();
  }

  /** Nombre del bot y foto del Papu real (solo si cambiaron: Discord limita los cambios de perfil). */
  async syncProfile(guild: Guild): Promise<void> {
    const me = this.client.user!;
    const { nombre, usuario } = this.d.service.settings;
    if (me.username !== nombre) {
      await me.setUsername(nombre).catch((e) => this.d.report(`⚠️ Mango9374: no pude cambiarle el nombre (${(e as Error).message}); ponlo en el Developer Portal.`));
    }
    const real = /^\d+$/.test(usuario)
      ? await guild.members.fetch(usuario).catch(() => null)
      : (await guild.members.search({ query: usuario, limit: 10 }).catch(() => null))?.find((x) => x.user.username.toLowerCase() === usuario);
    if (!real) {
      await this.d.report(`⚠️ Mango9374: no encuentro a ${usuario} en el servidor para copiar su foto (config/mango.json).`);
      return;
    }
    const hash = real.user.avatar;
    if (!hash || kvGet(this.d.db, AVATAR_KEY) === hash) return;
    try {
      await me.setAvatar(real.user.displayAvatarURL({ extension: "png", size: 512 }));
      kvSet(this.d.db, AVATAR_KEY, hash);
      this.d.log(`Mango9374: foto de perfil copiada de ${real.user.username}`);
    } catch (e) {
      await this.d.report(`⚠️ Mango9374: no pude ponerle la foto de ${real.user.username} (${(e as Error).message}). Se reintenta al reconectar.`);
    }
  }

  /** Reacciona con su emoji (🥭) si un Papu dijo "mango" (sin LLM ni cuota; idea de Nyrex, 18 nov. 2026). */
  async react(m: Message): Promise<void> {
    const r = this.d.service.settings.reaccion;
    if (!r || !this.userId || m.author.bot || !saysMango(m.content)) return;
    const name = "name" in m.channel ? (m.channel.name ?? "") : "";
    if (r.excluir.includes(channelKey(name))) return;
    const ch = await this.client.channels.fetch(m.channelId);
    if (!ch?.isTextBased()) return;
    await ch.messages.react(m.id, r.emoji);
  }

  /** /mango: la respuesta solo la ve quien lo usó (efímera). */
  private async onInteraction(i: Interaction): Promise<void> {
    if (i.isChatInputCommand() && i.commandName === "mango") return this.responder(i);
    if (!i.isButton()) return;
    if (!i.customId.startsWith(BOTON_ID)) return void (await this.d.otrosBotones?.(i));
    await this.responder(i);
    // Quien lo nombró ya los vio: el botón sobra. A los demás también les muestra los suyos.
    if (i.user.id === i.customId.slice(BOTON_ID.length)) await i.message.delete().catch(() => {});
  }

  private async responder(i: ChatInputCommandInteraction | ButtonInteraction): Promise<void> {
    // La frase (1 de cada 3 veces) es la broma: sale pública en el canal. Los números, solo para quien los pidió.
    const a = this.d.service.answer(this.d.owners.has(i.user.id), this.d.casado?.(i.user.id) ?? false);
    if (a.kind === "frase") return void (await i.reply({ content: a.text, allowedMentions: { parse: [] } }));
    const partes = partir(a.kind === "totales" ? this.d.stats.server() : this.d.stats.papu(i.user.id));
    const base = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } } as const;
    await i.reply({ ...base, content: partes[0]! });
    for (const p of partes.slice(1)) await i.followUp({ ...base, content: p });
  }

  /**
   * Un @ a Mango (sin limite): un botón para ver los números en privado (efímero, como los avisos de Teto). El mensaje
   * del botón se borra solo. Devuelve si contesto.
   */
  async onMessage(m: Message): Promise<boolean> {
    const id = this.userId;
    if (!id || !mentionsUser(m.content, id)) return false;
    const ch = await this.client.channels.fetch(m.channelId);
    if (!ch?.isSendable()) throw new Error(`mango no puede escribir en el canal ${m.channelId}`);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`${BOTON_ID}${m.author.id}`).setLabel("Ver mis números").setEmoji("🥭").setStyle(ButtonStyle.Secondary),
    );
    const msg = await ch.send({
      content: "Tus números son solo para ti, ve. Tócale aquí 👇",
      components: [row],
      reply: { messageReference: m.id, failIfNotExists: false },
      allowedMentions: { parse: [], repliedUser: false },
    });
    setTimeout(() => void msg.delete().catch(() => {}), BOTON_MS).unref?.();
    return true;
  }
}
