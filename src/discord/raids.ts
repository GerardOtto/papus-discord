// Raid de jefe en Discord (GyroP, 28 nov. 2026; reglas en src/peleas/raid.ts). Teto publica el banner del jefe contra
// el equipo con un botón por apuesta (jefe, equipo o «sigue vivo» de cada integrante): al tocarlo se escribe la
// cantidad. Se puede comprar varios boletos (hasta raid.maximoPorRaid en total) y la cuota de cada uno es fija. Al
// cerrar, la raid se narra en el marcador de las peleas (un turno cada pelea.lineaMs) y al final se paga cada boleto
// y sale el GIF del lado ganador. El Seguro de Gakupo (mercado negro) asegura todos los boletos de un Papu en esa raid.
// Una raid al día a raid.horario; /pelea modo:jefe la lanza un Mod (donde lo use) o una membresía (en #casino).
// Frases fijas (pelea_anuncio y pelea_ganador de Teto): sin LLM (regla 4).
import { existsSync, readFileSync } from "node:fs";
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type Message,
  type ModalSubmitInteraction,
  type SendableChannels,
} from "discord.js";
import type { BotId } from "../config";
import { kvDelete, kvGet, kvSet, type Db } from "../db/database";
import { logError, type LogFn } from "../log";
import { weekStart } from "../coins/rules";
import { viaLanzamiento, type LanzarPort } from "../membresias/service";
import { avatarFile, raidGif } from "../peleas/images";
import { conRelato, tabla, type LuchadorMarcador } from "../peleas/marcador";
import { Dialogo, lineaDialogo, type DatosDialogos } from "../peleas/dialogos";
import { jefeDeRaid, jefesPosibles, lineaEvento, pickEquipo, type ResultadoRaid } from "../peleas/raid";
import type { RaidCard } from "../peleas/raid-images";
import { bannerRaidEstilo, type RaidMax } from "../peleas/raid-banners";
import { cuotaDe, type LiquidacionRaid, type Raid, type RaidService } from "../peleas/raid-service";
import { clockIn, turnLine, type FighterId, type Luchador } from "../peleas/rules";
import type { Phrases } from "../phrases/catalog";
import { dayKey } from "../time";
import { avisoPing } from "./avisos";
import { findTextChannel } from "./channels";

const PREFIX = "raid:";
const AUTO_KEY = "raids:auto";
/** Raid pedida por GyroP con un jefe elegido (npm run raid:lanzar -- <jefe> [canal]): «jefe» o «jefe@canal»; sale en
 * el siguiente minuto en ese canal (sin canal, el de las peleas). */
export const PEDIDO_KEY = "raids:pedido";
const TOTALS_EVERY_MS = 4000;
const LAST_CALL_MS = 15_000;
/** Colores del recuadro de la raid cuando el jefe hechiza a alguien (destello) y cuando el hechizo se rompe. */
const MORADO = 0x9b30ff;
const ROSA = 0xff6ad5;
/** Destello dorado del soborno de Gallerian. */
const DORADO = 0xf1c40f;
/** Destello del sueño de Margarita y de la ira de Nemesis o la envidia de Kayo (2 dic. 2026). */
const SUENO = 0x7fa7d9;
const FURIA = 0xe0442b;
/** Destello del grito de Ado (su azul). */
const GRITO = 0x2f4fd8;
/** Destello de Yairo Pi cuando manda a pelear o reinicia el server. */
const INVOCA = 0xe0559b;
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);
const fmtOdds = (n: number) => `×${n.toFixed(2).replace(".", ",")}`;
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface RaidsDiscordDeps {
  raids: RaidService;
  phrases: Phrases;
  db: Db;
  lanzar?: LanzarPort;
  guild: () => Guild;
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  report: (text: string) => Promise<void>;
  /** Zona de los horarios (la de las peleas). */
  zone: () => string;
  /** Zona de la cuota (el día de los lanzamientos de las membresías). */
  timeZone: string;
  /** Lo que ya saben las peleas: nombre, color, luchadores con avatar y cara para el marcador. */
  name: (id: FighterId) => string;
  color: (id: FighterId) => number;
  fighters: () => FighterId[];
  cara?: (id: FighterId) => string | null;
  /** Diálogos de las peleas (content/peleas-dialogos.json). */
  dialogos?: DatosDialogos;
  log: LogFn;
}

export class RaidsDiscord {
  /** Cajitas de Navidad (10 dic. 2026): a quienes ganaron más de lo que apostaron. Devuelve la línea del anuncio. */
  alAcertar: ((userIds: string[]) => string | null) | null = null;

  private banner: Message | null = null;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private lastCallTimer: ReturnType<typeof setTimeout> | null = null;
  private totalsTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private head: { id: string; text: string; ping?: string } | null = null;

  constructor(private readonly d: RaidsDiscordDeps) {}

  private get s(): RaidService {
    return this.d.raids;
  }

  private nombreTipo(r: Raid, tipo: string): string {
    if (tipo === "jefe") return `gana ${this.d.name(r.jefe)}`;
    if (tipo === "equipo") return "gana el equipo";
    return `${this.d.name(tipo.slice(5))} sigue vivo`;
  }

  private equipoTexto(ids: FighterId[]): string {
    const n = ids.map((x) => this.d.name(x));
    return n.length > 1 ? `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}` : (n[0] ?? "");
  }

  async start(): Promise<void> {
    // Al reiniciar: la raid con apuestas abiertas se retoma con sus boletos; la que ya estaba peleando se devuelve.
    for (const { raid, devueltos } of this.s.recover(["peleando"])) {
      const total = devueltos.reduce((a, x) => a + x.cantidad, 0);
      if (raid.canal && raid.mensaje) {
        const ch = await this.d.sendable("teto", raid.canal).catch(() => null);
        const msg = ch && "messages" in ch ? await ch.messages.fetch(raid.mensaje).catch(() => null) : null;
        await msg?.edit({ content: `${msg.content}\n\n⚠️ Esta raid se canceló (me reinicié a la mitad). Le devolví a cada Papu lo que apostó.`, components: [] }).catch(() => {});
      }
      await this.d.report(`👹 Raid de ${this.d.name(raid.jefe)} cancelada por reinicio: devolví ${fmt(total)} Shaulitas (${devueltos.length} boletos).`);
    }
    const abierta = this.s.active();
    if (abierta?.estado === "abierta") await this.reanudar(abierta);
  }

  /** Retoma una raid con apuestas abiertas (tras un reinicio o si se atrasó): si ya pasó su cierre, pelea de inmediato. */
  private async reanudar(r: Raid): Promise<void> {
    if (r.canal && r.mensaje) {
      const ch = await this.d.sendable("teto", r.canal).catch(() => null);
      this.banner = ch && "messages" in ch ? await ch.messages.fetch(r.mensaje).catch(() => null) : null;
    }
    if (this.closeTimer) clearTimeout(this.closeTimer);
    const espera = Math.max(3000, r.cierraAt - Date.now());
    this.closeTimer = setTimeout(() => void this.run(r.id).catch((e) => logError("raid", e)), espera);
    this.d.log(`👹 Raid de ${this.d.name(r.jefe)} retomada con sus boletos: pelea en ${Math.round(espera / 1000)} s`);
  }

  stop(): void {
    this.stopped = true;
    if (this.closeTimer) clearTimeout(this.closeTimer);
    if (this.lastCallTimer) clearTimeout(this.lastCallTimer);
    if (this.totalsTimer) clearTimeout(this.totalsTimer);
    this.closeTimer = this.lastCallTimer = this.totalsTimer = null;
  }

  /** Cada minuto: la raid automática del día (raid.horario, en el canal de las peleas). */
  async tick(now = Date.now()): Promise<void> {
    const cfg = this.s.config;
    if (this.stopped || !cfg.activo) return;
    // Seguro: una raid que se quedó con las apuestas abiertas pasado su cierre (sin temporizador) se pelea ya.
    const atrasada = this.s.active();
    if (atrasada?.estado === "abierta" && !this.closeTimer && now > atrasada.cierraAt + 30_000) await this.reanudar(atrasada);
    await this.pedido();
    if (!cfg.horario) return;
    if (clockIn(new Date(now), this.d.zone()) !== cfg.horario) return;
    const slot = dayKey(new Date(now), this.d.zone());
    if (kvGet(this.d.db, AUTO_KEY) === slot) return;
    kvSet(this.d.db, AUTO_KEY, slot);
    if (this.s.active()) return;
    const st = this.s.settings;
    const ch = findTextChannel(this.d.guild(), st.canal, st.respaldo);
    if (!ch) return void (await this.d.report(`👹 No encontré #${st.canal} (ni #${st.respaldo}) para la raid de las ${cfg.horario}.`));
    await this.launch(ch.id);
  }

  /** Integrantes del equipo de cada raid (para los lugares del roster). */
  equipoRaid(): number {
    return this.s.config.equipo;
  }

  /** ¿Se puede abrir el roster de la raid? (raids prendidas y ninguna en curso). */
  puedeLanzar(): boolean {
    return this.s.config.activo && !this.s.active();
  }

  /**
   * «¡A pelear!» del roster (GyroP y los admins, 2 dic. 2026): la raid con el jefe y los integrantes elegidos (null = al
   * azar) en el canal donde se usó. Devuelve el texto para quien la lanzó.
   */
  async lanzarElegida(channelId: string, jefe: FighterId | null, equipo: (FighterId | null)[]): Promise<string> {
    if (!this.s.config.activo) return "Las raids de jefe están apagadas por ahora. 👹";
    if (this.s.active()) return "Ya hay una raid en curso: espera a que termine. 👹";
    const ids = this.d.fighters();
    const pedidos = equipo.filter((x): x is FighterId => !!x);
    if (jefe && !this.jefesDisponibles().includes(jefe)) return `${this.d.name(jefe)} no es un jefe de raid (o le falta su avatar). 👹`;
    for (const x of pedidos) if (!ids.includes(x) || x === jefe) return `${this.d.name(x)} no puede ir en el equipo. 👹`;
    if (new Set(pedidos).size !== pedidos.length) return "Elige integrantes distintos. 👹";
    const ok = await this.launch(channelId, null, jefe ?? undefined, pedidos).catch((e) => (logError("raid lanzada", e), false));
    return ok ? `👹 ¡Raid${jefe ? ` de ${this.d.name(jefe)}` : ""} lanzada aquí!` : "No pude lanzarla (¿ya hay otra en curso?).";
  }

  /** Jefes que pueden salir (los de la config con avatar), para el roster de /pelea. */
  jefesDisponibles(): FighterId[] {
    return jefesPosibles(this.s.config, this.s.settings).filter((x) => existsSync(avatarFile(x)));
  }

  /** Raid pedida con un jefe elegido (kv raids:pedido = «jefe» o «jefe@canal»): se lanza y se borra el pedido. */
  private async pedido(): Promise<void> {
    const valor = kvGet(this.d.db, PEDIDO_KEY);
    if (!valor || this.s.active()) return;
    kvDelete(this.d.db, PEDIDO_KEY);
    const [jefe = "", canal] = valor.split("@");
    const st = this.s.settings;
    const ch = canal ? findTextChannel(this.d.guild(), canal) : findTextChannel(this.d.guild(), st.canal, st.respaldo);
    if (!ch) return void (await this.d.report(`👹 No encontré #${canal ?? st.canal} para la raid pedida de ${this.d.name(jefe)}.`));
    const ok = await this.launch(ch.id, null, jefe).catch((e) => (logError("raid pedida", e), false));
    if (!ok) await this.d.report(`👹 No pude lanzar la raid pedida de ${this.d.name(jefe)} (¿no es jefe o le falta su avatar?).`);
  }

  /**
   * /pelea modo:jefe. `staff` = GyroP o un Mod: la lanza (o la cancela) donde use el comando, cuando quiera. Si no,
   * la membresía: Baguette y Celular 1 al día, Triple Baka 3 (config/membresias.json -> raids), siempre en #casino.
   */
  async comando(i: ChatInputCommandInteraction, staff: boolean): Promise<void> {
    const reply = (content: string) => i.reply({ content, flags: MessageFlags.Ephemeral });
    if (!this.s.config.activo) return void (await reply("Las raids de jefe están apagadas por ahora. 👹"));
    if (i.options.getBoolean("cancelar")) {
      if (!staff) return void (await reply("Cancelar raids es solo de GyroP y los admins. 🥖"));
      const res = this.s.cancel();
      if (!res) return void (await reply("No hay ninguna raid en curso."));
      this.stop();
      this.stopped = false;
      await this.banner?.edit({ content: `${this.banner.content}\n\n🚫 Se canceló esta raid: le devolví a cada Papu lo que apostó.`, components: [] }).catch(() => {});
      this.banner = null;
      return void (await reply(`🚫 Raid cancelada: devolví ${fmt(res.devueltos.reduce((a, x) => a + x.cantidad, 0))} Shaulitas.`));
    }
    if (this.s.active()) return void (await reply("Ya hay una raid en curso: espera a que termine. 👹"));
    // GyroP y los admins eligen jefe y equipo en el roster (src/discord/roster.ts); aquí llegan si no se pudo abrir.
    if (staff) {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const ok = await this.launch(i.channelId).catch((e) => (logError("raid lanzada", e), false));
      return void (await i.editReply(ok ? "👹 ¡Raid lanzada aquí!" : "No pude lanzarla (¿ya hay otra en curso?)."));
    }
    const l = this.d.lanzar;
    if (!l) return void (await reply("¡Eso solo lo usan GyroP y los admins! 🥖"));
    const n = await l.nivel(i.user.id);
    const day = dayKey(new Date(), this.d.timeZone);
    const via = viaLanzamiento(l, n, 0, i.user.id, "raid", day, weekStart(day));
    if (!via) {
      const dia = n?.raids?.dia ?? 0;
      return void (await reply(dia ? `Ya lanzaste tus **${dia}** ${dia === 1 ? "raid" : "raids"} de hoy. ¡Mañana hay más! 👹` : "Lanzar raids de jefe es un beneficio de las membresías **🥖 Baguette**, **📱 Celular** (1 al día) y **💥 Triple Baka** (3 al día). Mira #💎・membresías. 👹"));
    }
    const st = this.s.settings;
    const ch = findTextChannel(this.d.guild(), st.canal, st.respaldo);
    if (!ch) return void (await reply(`No encontré #${st.canal}.`));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    l.membresias.anotarLanzamiento(i.user.id, via.key, via.day);
    const ok = await this.launch(ch.id, i.user.id).catch((e) => (logError("raid lanzada", e), false));
    if (!ok) l.membresias.devolverLanzamiento(i.user.id, via.key, via.day);
    await i.editReply(ok ? `👹 ¡Lanzaste una raid de jefe en <#${ch.id}>!` : "No pude lanzarla (¿ya hay otra en curso?). No se te descontó.");
  }

  private async card(id: FighterId, cuota: number, vida?: number): Promise<RaidCard> {
    const l = this.s.settings.luchadores[id]!;
    return { name: this.d.name(id), color: hex(this.d.color(id)), avatar: readFileSync(avatarFile(id)), vida: vida ?? l.vida, ataque: l.ataque + (vida ? this.s.config.ataqueExtra : 0), defensa: l.defensa, agilidad: l.agilidad, cuota };
  }

  /** Abre la raid en `channelId` con un jefe (`elegido` o al azar, sin repetir el último) y un equipo al azar. */
  async launch(channelId: string, por: string | null = null, elegido?: FighterId, integrantes: FighterId[] = []): Promise<boolean> {
    const ids = this.d.fighters();
    const last = this.s.lastJefe();
    // Los jefes propios de la raid (grupo "jefe") no están entre los luchadores del 1vs1: basta con que tengan avatar.
    let jefes = jefesPosibles(this.s.config, this.s.settings).filter((x) => existsSync(avatarFile(x)));
    if (elegido) jefes = jefes.includes(elegido) ? [elegido] : [];
    else if (jefes.length > 1) jefes = jefes.filter((x) => x !== last);
    if (!jefes.length) return false;
    const jefe = jefes[Math.floor(Math.random() * jefes.length)]!;
    // Los integrantes elegidos en el roster van primero; el resto, al azar.
    const fijos = integrantes.filter((x) => x !== jefe && ids.includes(x)).slice(0, this.s.config.equipo);
    const equipo = [...fijos, ...pickEquipo(ids.filter((x) => !fijos.includes(x)), jefe, this.s.config.equipo - fijos.length)];
    const r = this.s.open(jefe, equipo, channelId, por);
    if (!r) return false;
    try {
      // Banner estilo «videojuego» (GyroP, 28 nov. 2026): barra de vida gigante del jefe y barritas de estadísticas.
      const todos = Object.values(this.s.settings.luchadores);
      const max: RaidMax = { vida: Math.max(...todos.map((l) => l.vida)), ataque: Math.max(...todos.map((l) => l.ataque)), defensa: Math.max(...todos.map((l) => l.defensa)), agilidad: Math.max(...todos.map((l) => l.agilidad)) };
      const png = await bannerRaidEstilo("videojuego", await this.card(jefe, r.cuotas.jefe, r.vidaJefe), await Promise.all(equipo.map((x, k) => this.card(x, r.cuotas.vivo[k]!))), r.cuotas.equipo, max);
      const ch = await this.d.sendable("teto", channelId);
      const ping = avisoPing(this.d.guild(), "peleas");
      this.banner = await ch.send({
        content: this.bannerText(r, true, ping?.mention),
        files: [new AttachmentBuilder(png, { name: "raid.png" })],
        components: this.buttons(r, true),
        allowedMentions: ping ? { roles: [ping.roleId] } : { parse: [] },
      });
      this.s.setMessage(r.id, channelId, this.banner.id);
    } catch (e) {
      this.s.cancel();
      throw e;
    }
    this.d.log(`👹 Raid abierta: ${this.d.name(jefe)} (vida ${r.vidaJefe}) contra ${this.equipoTexto(equipo)}`);
    this.closeTimer = setTimeout(() => void this.run(r.id).catch((e) => logError("raid", e)), Math.max(0, r.cierraAt - Date.now()));
    const lastCall = r.cierraAt - Date.now() - LAST_CALL_MS;
    if (lastCall > 0) this.lastCallTimer = setTimeout(() => void this.lastCall(r.id).catch((e) => logError("último aviso de la raid", e)), lastCall);
    return true;
  }

  private bannerText(r: Raid, open: boolean, ping?: string): string {
    const vs = `👹 **RAID DE JEFE**: **${this.d.name(r.jefe)}** contra **${this.equipoTexto(r.equipo)}**`;
    if (this.head?.id !== r.id) this.head = { id: r.id, text: this.d.phrases.pick("teto", "pelea_anuncio", { texto: vs }), ping };
    const hab = this.s.settings.luchadores[r.jefe]?.habilidad;
    const head =
      (this.head.ping ? `🔔 ${this.head.ping}\n${this.head.text}` : this.head.text) +
      (hab ? `\n✨ Habilidad de ${this.d.name(r.jefe)}: **${hab.nombre}**. ${hab.descripcion}` : "") +
      (r.lanzadaPor ? `\n🎟️ Raid lanzada por <@${r.lanzadaPor}>` : "");
    const t = this.s.totals(r.id);
    const monto = (tipo: string) => fmt(t.get(tipo)?.monto ?? 0);
    const vivos = r.equipo.map((x) => `${this.d.name(x)} ${monto(`vivo:${x}`)}`).join(" · ");
    const pot = `📊 Apostado: jefe ${monto("jefe")} · equipo ${monto("equipo")} · vivos: ${vivos}`;
    if (!open) return [head, "🔒 **Apuestas cerradas**: ¡empieza la raid!", pot].join("\n");
    const { minima } = this.s.settings.apuestas;
    return [
      head,
      `💰 Boletos libres de al menos **${minima}** Shaulitas, hasta **${fmt(this.s.config.maximoPorRaid)}** por raid en total. Apuesta a que gana el jefe, a que gana el equipo o a que un integrante sigue vivo al final. La cuota es **fija**: no cambia con lo que apuesten. 🍆 El Seguro de Gakupo cubre todos tus boletos (en «Mis boletos»). Cierra <t:${Math.floor(r.cierraAt / 1000)}:R>.`,
      pot,
    ].join("\n");
  }

  private buttons(r: Raid, open: boolean): ActionRowBuilder<ButtonBuilder>[] {
    const b = (tipo: string, label: string, emoji: string, style: ButtonStyle) => new ButtonBuilder().setCustomId(`${PREFIX}b:${r.id}:${tipo}`).setLabel(label.slice(0, 80)).setEmoji(emoji).setStyle(style).setDisabled(!open);
    return [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        b("jefe", `Gana ${this.d.name(r.jefe)} · ${fmtOdds(r.cuotas.jefe)}`, "👹", ButtonStyle.Danger),
        b("equipo", `Gana el equipo · ${fmtOdds(r.cuotas.equipo)}`, "🛡️", ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`${PREFIX}mios:${r.id}`).setLabel("Mis boletos").setEmoji("🎟️").setStyle(ButtonStyle.Secondary),
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(r.equipo.map((x, k) => b(`vivo:${x}`, `${this.d.name(x)} vive · ${fmtOdds(r.cuotas.vivo[k]!)}`, "💚", ButtonStyle.Secondary))),
    ];
  }

  private async lastCall(id: string): Promise<void> {
    this.lastCallTimer = null;
    const r = this.s.get(id);
    if (this.stopped || !r || r.estado !== "abierta" || !r.canal || !this.banner) return;
    const ping = avisoPing(this.d.guild(), "peleas");
    if (!ping) return;
    const ch = await this.d.sendable("teto", r.canal);
    await ch.send({
      content: `🔔 ${ping.mention} ¡Quedan **${LAST_CALL_MS / 1000} segundos** para apostar en la raid de **${this.d.name(r.jefe)}**! ⏳`,
      reply: { messageReference: this.banner.id, failIfNotExists: false },
      allowedMentions: { roles: [ping.roleId], repliedUser: false },
    });
  }

  private refreshTotals(id: string): void {
    if (this.totalsTimer) return;
    this.totalsTimer = setTimeout(() => {
      this.totalsTimer = null;
      const r = this.s.get(id);
      if (!r || r.estado !== "abierta" || !this.banner) return;
      void this.banner.edit({ content: this.bannerText(r, true) }).catch((e) => logError("banner de la raid", e));
    }, TOTALS_EVERY_MS);
  }

  private misBoletos(r: Raid, userId: string): string {
    const mios = this.s.boletos(r.id, userId);
    const tengo = this.s.coinsOf(userId);
    if (!mios.length) return `Todavía no tienes boletos en esta raid. Tienes ${fmt(tengo)} Shaulitas.`;
    const lineas = mios.map((b) => `• ${fmt(b.cantidad)} a **${this.nombreTipo(r, b.tipo)}** (${fmtOdds(b.cuota)} → ${fmt(Math.floor(b.cantidad * b.cuota))})${b.pago ? ` ✅ ${fmt(b.pago)}` : ""}`);
    const total = mios.reduce((a, b) => a + b.cantidad, 0);
    const seguro = this.s.asegurado(r.id, userId) ? ["🍆 Asegurados con Gakupo: cada boleto que pierdas te lo devuelve completo."] : [];
    return [`🎟️ Tus boletos (${fmt(total)} de ${fmt(this.s.config.maximoPorRaid)}):`, ...lineas, ...seguro, `Tienes ${fmt(tengo)} Shaulitas.`].join("\n");
  }

  /** Botón del Seguro de Gakupo (si tiene usos, boletos y aún no los aseguró). */
  private seguroRow(r: Raid, userId: string): ActionRowBuilder<ButtonBuilder>[] {
    const usos = this.s.seguroUsos(userId);
    if (!usos || r.estado !== "abierta" || this.s.asegurado(r.id, userId) || !this.s.boletos(r.id, userId).length) return [];
    return [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`${PREFIX}seg:${r.id}`).setLabel(`Asegurar mis boletos con Gakupo (te quedan ${usos})`).setEmoji("🍆").setStyle(ButtonStyle.Primary),
      ),
    ];
  }

  async button(i: ButtonInteraction): Promise<boolean> {
    if (!i.customId.startsWith(PREFIX)) return false;
    const [, action, id, ...resto] = i.customId.split(":");
    const tipo = resto.join(":");
    const r = id ? this.s.get(id) : null;
    if (action === "relato") return void (await this.verRelato(i, id ?? "")), true;
    if (action === "mios") return void (await i.reply({ content: r ? this.misBoletos(r, i.user.id) : "Esa raid ya no existe.", components: r ? this.seguroRow(r, i.user.id) : [], flags: MessageFlags.Ephemeral })), true;
    // Seguro de Gakupo (mercado negro): asegura todos sus boletos de esta raid.
    if (action === "seg") {
      const res = this.s.insure(id ?? "", i.user.id);
      const content = res.ok
        ? `🍆 **Boletos asegurados.** Gakupo: *«Si el destino te falla en esta raid, yo respondo. Palabra de samurái.»* Cada boleto que pierdas (también los que compres después) te lo devuelve completo. Te quedan ${res.usos} ${res.usos === 1 ? "uso" : "usos"} del seguro.`
        : `❌ ${res.motivo}`;
      await i.update({ content, components: [] }).catch(() => i.reply({ content, flags: MessageFlags.Ephemeral }));
      return true;
    }
    if (action !== "b" || !r) return false;
    if (r.estado !== "abierta" || Date.now() >= r.cierraAt) return void (await i.reply({ content: "Las apuestas de esta raid ya se cerraron. 👹", flags: MessageFlags.Ephemeral })), true;
    const cuota = cuotaDe(r, tipo);
    if (cuota === null) return false;
    const llevo = this.s.boletos(r.id, i.user.id).reduce((a, b) => a + b.cantidad, 0);
    const room = this.s.config.maximoPorRaid - llevo;
    const { minima } = this.s.settings.apuestas;
    if (room < minima) return void (await i.reply({ content: `Ya apostaste el máximo de esta raid (${fmt(this.s.config.maximoPorRaid)}). ¡Suerte! 🍀`, flags: MessageFlags.Ephemeral })), true;
    const tengo = this.s.coinsOf(i.user.id);
    if (tengo < minima) return void (await i.reply({ content: `No te alcanza: tienes ${fmt(tengo)} Shaulitas y el boleto mínimo es de ${minima}. 🪙`, flags: MessageFlags.Ephemeral })), true;
    await i.showModal(
      new ModalBuilder()
        .setCustomId(`${PREFIX}m:${r.id}:${tipo}`)
        .setTitle(`${this.nombreTipo(r, tipo)} (${fmtOdds(cuota)})`.slice(0, 45))
        .addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(
            new TextInputBuilder()
              .setCustomId("cantidad")
              .setLabel("¿Cuántas Shaulitas en este boleto?")
              .setPlaceholder(`De ${minima} a ${Math.min(room, tengo)} · tienes ${fmt(tengo)}`)
              .setStyle(TextInputStyle.Short)
              .setMinLength(1)
              .setMaxLength(4)
              .setRequired(true),
          ),
        ),
    );
    return true;
  }

  async modal(i: ModalSubmitInteraction): Promise<boolean> {
    if (!i.customId.startsWith(`${PREFIX}m:`)) return false;
    const [, , id, ...resto] = i.customId.split(":");
    const tipo = resto.join(":");
    const raw = i.fields.getTextInputValue("cantidad").replace(/[.\s]/g, "");
    const res = this.s.bet(id ?? "", i.user.id, tipo, /^\d+$/.test(raw) ? Number(raw) : NaN);
    if (!res.ok) return void (await i.reply({ content: `❌ ${res.motivo}`, flags: MessageFlags.Ephemeral })), true;
    const r = this.s.get(id ?? "")!;
    await i.reply({
      content: `✅ Boleto de **${fmt(res.boleto.cantidad)}** a **${this.nombreTipo(r, tipo)}** (paga ${fmtOdds(res.boleto.cuota)}: si aciertas, cobras **${fmt(Math.floor(res.boleto.cantidad * res.boleto.cuota))}**). Llevas ${fmt(res.total)} de ${fmt(this.s.config.maximoPorRaid)} en esta raid; te quedan ${fmt(res.monedas)} Shaulitas.${this.s.asegurado(r.id, i.user.id) ? " 🍆 Asegurado con Gakupo." : ""} 🍀`,
      components: this.seguroRow(r, i.user.id),
      flags: MessageFlags.Ephemeral,
    });
    this.refreshTotals(r.id);
    return true;
  }

  /**
   * `marcas`: emoji delante del nombre de cada integrante (🍽️ devorado). `hechizados`: los que se pasaron al bando del
   * jefe (Venomania) salen debajo de él, «💜 Miku (bajo el hechizo)», y el equipo queda con los demás.
   */
  private embed(r: Raid, vidaJefe: number, vidas: number[], activo: number | null, lineas: string[], turno: number, color: number, titulo?: string, marcas: string[] = [], hechizados: boolean[] = [], sobornados: boolean[] = []): EmbedBuilder {
    const jefe: LuchadorMarcador = { nombre: `👹 ${this.d.name(r.jefe)}`, cara: this.d.cara?.(r.jefe) ?? null, vida: vidaJefe, max: r.vidaJefe };
    const fila = (k: number, nombre: string): LuchadorMarcador => ({ nombre, cara: this.d.cara?.(r.equipo[k]!) ?? null, vida: vidas[k]!, max: this.s.settings.luchadores[r.equipo[k]!]!.vida });
    const delJefe = r.equipo.flatMap((x, k) => (hechizados[k] ? [fila(k, `💜 ${this.d.name(x)} (bajo el hechizo)`)] : []));
    const libres = r.equipo.flatMap((_, k) => (hechizados[k] ? [] : [k]));
    const equipo = libres.map((k) => fila(k, sobornados[k] ? `💰 ${this.d.name(r.equipo[k]!)} (sobornado)` : `${marcas[k] ? `${marcas[k]} ` : ""}${this.d.name(r.equipo[k]!)}`));
    return new EmbedBuilder()
      .setTitle(titulo ?? `👹 Raid: ${this.d.name(r.jefe)} contra el equipo`)
      .setColor(color)
      .setDescription(conRelato(tabla([[jefe, ...delJefe], equipo], activo === null ? null : [0, libres.indexOf(activo)]), lineas))
      .setFooter({ text: turno ? `Turno ${turno} de ${this.s.config.maxTurnos} como mucho` : `Hasta ${this.s.config.maxTurnos} turnos; gana el equipo si el jefe cae` });
  }

  private async run(id: string): Promise<void> {
    this.closeTimer = null;
    if (this.stopped) return;
    const res = this.s.fight(id);
    const r = this.s.get(id);
    if (!res || !r || !r.canal) return;
    if (this.totalsTimer) clearTimeout(this.totalsTimer);
    this.totalsTimer = null;
    await this.banner?.edit({ content: this.bannerText(r, false), components: this.buttons(r, false) }).catch((e) => logError("banner de la raid", e));
    const ch = await this.d.sendable("teto", r.canal);
    const base = this.s.settings.luchadores[r.jefe]!;
    const jefe: Luchador = jefeDeRaid(base, r.vidaJefe, this.s.config);
    const neutral = 0xc0303a;
    const inicio = r.equipo.map((x) => this.s.settings.luchadores[x]!.vida);
    const msg = await ch.send({ embeds: [this.embed(r, r.vidaJefe, inicio, null, [], 0, neutral)], allowedMentions: { parse: [] } });
    const relato: string[] = [];
    const step = this.s.settings.pelea.lineaMs;
    const nombres = r.equipo.map((x) => this.d.name(x));
    const quien = { nombre: this.d.name(r.jefe), habilidad: base.habilidad };
    const devorados = new Set<number>();
    const envidiados = new Set<number>();
    // Diálogos (30 nov. 2026): aparte, debajo del turno, en negrita y entre «».
    const dlg = new Dialogo(this.d.dialogos ?? { personajes: {}, cruces: [] }, (x) => this.d.name(x));
    let marcas: string[] = [];
    for (const t of res.turnos) {
      await sleep(step);
      if (this.stopped) return;
      const h = r.equipo[t.heroe]!;
      const extra: string[] = [];
      const habil: string[] = [];
      // Lo que hace la habilidad del jefe (Migatte, la gula de Banica, el hechizo de Venomania, el soborno de
      // Gallerian): lo chico en la línea del turno; lo grande, en su línea con sus diálogos debajo.
      for (const e of t.eventos) {
        if (e.tipo === "devora") devorados.add(e.heroe);
        if (e.tipo === "envidia") envidiados.add(e.heroe);
        const [linea, ...dichos] = lineaEvento(e, quien, nombres, r.equipo, lineaDialogo);
        if (e.tipo === "migatte" || e.tipo === "aliado" || e.tipo === "rodillas") extra.push(linea!);
        else habil.push(linea!);
        habil.push(...dichos);
      }
      if (t.area) extra.push(`💥 ¡Golpe en área de ${this.d.name(r.jefe)}! Los demás **−${this.s.config.area.dano}**`);
      for (const k of t.caen) if (!t.eventos.some((e) => e.tipo === "devora" && e.heroe === k)) extra.push(`💀 ¡**${nombres[k]}** queda fuera!`);
      const dichos: string[] = [];
      if (t.n === 1) dichos.push(...dlg.cruceEquipo(r.equipo));
      dichos.push(...dlg.cruce(r.jefe, h, "contra"));
      if (t.turno.acciones[0] === "especial") dichos.push(dlg.momento(r.jefe, "especial") ?? "");
      if (t.turno.acciones[1] === "especial") dichos.push(dlg.momento(h, "especial") ?? "");
      if (t.turno.esquivo[1]) dichos.push(dlg.momento(h, "esquiva") ?? "");
      else if (t.turno.esquivo[0]) dichos.push(dlg.momento(r.jefe, "esquiva") ?? "");
      for (const k of t.caen) if (!t.eventos.some((e) => e.tipo === "devora" && e.heroe === k)) dichos.push(dlg.momento(r.equipo[k]!, "cae", true) ?? "");
      relato.push([turnLine(t.turno, { nombres: [this.d.name(r.jefe), this.d.name(h)], luchadores: [jefe, this.s.settings.luchadores[h]!] }), ...extra].join(" · "), ...habil, ...dichos.filter(Boolean).slice(0, 3));
      // Marcas: 🍽️ devorado (Banica), 💤 dormido (Margarita), 🙇 de rodillas (Riliane), ✂️ le robaron (Kayo).
      marcas = r.equipo.map((_, k) => (devorados.has(k) ? "🍽️" : t.dormidos?.[k] ? "💤" : t.arrodillados?.[k] ? "🙇" : envidiados.has(k) && t.vidas[k]! > 0 ? "✂️" : ""));
      // Destello: morado cuando el jefe hechiza a alguien, rosa si el hechizo se rompe, dorado si soborna o hace
      // arrodillarse a alguien, azul si duerme a alguien, rojo si se enfurece o roba, azul Ado si grita.
      const hay = (...tipos: string[]) => t.eventos.some((e) => tipos.includes(e.tipo));
      const destello = hay("seduce") ? MORADO : hay("libera") ? ROSA : hay("soborna", "arrodilla") ? DORADO : hay("duerme") ? SUENO : hay("furia", "envidia") ? FURIA : hay("grito") ? GRITO : hay("dueto") ? ROSA : hay("invoca", "reinicia") ? INVOCA : neutral;
      await msg.edit({ embeds: [this.embed(r, t.vidaJefe, t.vidas, t.heroe, relato, t.n, destello, undefined, marcas, t.hechizados, t.sobornados)] }).catch((e) => logError("turno de la raid", e));
    }
    await sleep(step);
    if (this.stopped) return;
    relato.push(this.finalLine(r, res));
    // Lo que dice el ganador: el jefe, o alguien del equipo que siguió en pie.
    const vivos = r.equipo.filter((_, k) => res.vivos[k]);
    const fin = res.ganador === "jefe" ? dlg.momento(r.jefe, "gana", true) : vivos.length ? dlg.momento(vivos[Math.floor(Math.random() * vivos.length)]!, "gana", true) : null;
    if (fin) relato.push(fin);
    this.s.setRelato(id, relato.join("\n"));
    const last = res.turnos[res.turnos.length - 1]!;
    const gana = res.ganador === "jefe" ? this.d.name(r.jefe) : "el equipo";
    await msg
      .edit({ embeds: [this.embed(r, last.vidaJefe, last.vidas, null, relato, last.n, res.ganador === "jefe" ? 0xff4d4d : 0x4da3ff, `🏆 ¡Gana ${gana}!`, marcas, last.hechizados, last.sobornados)], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`${PREFIX}relato:${id}`).setLabel("Ver relato").setEmoji("📜").setStyle(ButtonStyle.Secondary))] })
      .catch((e) => logError("final de la raid", e));
    const liq = this.s.settle(id);
    this.banner = null;
    if (liq) await this.publish(liq);
  }

  private finalLine(r: Raid, res: ResultadoRaid): string {
    const vivos = r.equipo.filter((_, k) => res.vivos[k]).map((x) => this.d.name(x));
    const hechizados = r.equipo.filter((_, k) => res.turnos[res.turnos.length - 1]?.hechizados[k]).map((x) => this.d.name(x));
    const sobornados = r.equipo.filter((_, k) => res.turnos[res.turnos.length - 1]?.sobornados[k]).map((x) => this.d.name(x));
    const quedan =
      (vivos.length ? ` Siguen vivos: **${vivos.join(", ")}**.` : " No quedó nadie del equipo en pie.") +
      (hechizados.length ? ` 💜 Se quedan hechizados con ${this.d.name(r.jefe)}: **${hechizados.join(", ")}**.` : "") +
      (sobornados.length ? ` 💰 Sobornados (vivos, pero no pelearon): **${sobornados.join(", ")}**.` : "");
    if (res.porPuntos) return `⏱️ ¡Se acabó el tiempo! Gana **${res.ganador === "jefe" ? this.d.name(r.jefe) : "el equipo"}** por puntos (le queda más vida).${quedan}`;
    if (res.ganador === "equipo") return `💀 ¡**${this.d.name(r.jefe)}** cae! El equipo gana la raid.${quedan}`;
    return sobornados.length ? `💀 ¡No queda nadie peleando! **${this.d.name(r.jefe)}** gana la raid.${quedan}` : `💀 ¡Cayó todo el equipo! **${this.d.name(r.jefe)}** gana la raid.`;
  }

  private async verRelato(i: ButtonInteraction, id: string): Promise<void> {
    const relato = this.s.relato(id);
    const r = this.s.get(id);
    if (!relato || !r) return void (await i.reply({ content: "Esa raid no tiene relato guardado. 📜", flags: MessageFlags.Ephemeral }));
    const partes: string[] = [];
    let actual = "";
    for (const linea of relato.split("\n")) {
      if (actual.length + linea.length + 1 > 3900) {
        partes.push(actual);
        actual = "";
      }
      actual += `${actual ? "\n" : ""}${linea}`;
    }
    if (actual) partes.push(actual);
    const embeds = partes.map((d, k) => new EmbedBuilder().setTitle(`📜 Raid de ${this.d.name(r.jefe)}${partes.length > 1 ? ` (${k + 1}/${partes.length})` : ""}`).setDescription(d).setColor(0xc0303a));
    await i.reply({ embeds: [embeds[0]!], flags: MessageFlags.Ephemeral });
    for (const e of embeds.slice(1)) await i.followUp({ embeds: [e], flags: MessageFlags.Ephemeral });
  }

  private async publish(liq: LiquidacionRaid): Promise<void> {
    const { raid: r, resultado: res } = liq;
    const gana = res.ganador === "jefe" ? `**${this.d.name(r.jefe)}**` : "**el equipo**";
    const out = [this.d.phrases.pick("teto", "pelea_ganador", { ganador: gana })];
    // Lo cobrado por Papu (puede tener varios boletos).
    const porPapu = new Map<string, { pago: number; apostado: number }>();
    for (const b of liq.ganadores) {
      const x = porPapu.get(b.userId) ?? { pago: 0, apostado: 0 };
      x.pago += b.pago;
      x.apostado += b.cantidad;
      porPapu.set(b.userId, x);
    }
    if (!liq.ganadores.length && !liq.perdedores.length) out.push("Nadie apostó en esta raid. ¡La próxima, Papus! 🪙");
    else if (porPapu.size) {
      out.push("🪙 **Cobran**:");
      const lista = [...porPapu].sort((a, b) => b[1].pago - a[1].pago);
      for (const [u, x] of lista.slice(0, 20)) out.push(`• <@${u}> gana **${fmt(x.pago)}** Shaulitas (con ${fmt(x.apostado)} en boletos acertados)`);
      if (lista.length > 20) out.push(`…y ${lista.length - 20} Papus más.`);
    } else out.push("Nadie acertó ni un boleto. 😱");
    // Lo perdido de verdad: sin los boletos asegurados ni lo que devolvió la boda con Gakupo (reporte de Yukina, 7 dic. 2026).
    const perdido = liq.perdedores.filter((b) => !b.seguro).reduce((a, b) => a + b.cantidad - b.pago, 0);
    if (perdido) out.push(`💸 Se perdieron ${fmt(perdido)} Shaulitas en boletos fallados.`);
    // Seguro de Gakupo: lo devuelto a cada Papu.
    const devuelto = new Map<string, number>();
    const casados = new Map<string, number>();
    for (const b of liq.perdedores) {
      const m = b.seguro ? devuelto : b.pago > 0 ? casados : null;
      if (m) m.set(b.userId, (m.get(b.userId) ?? 0) + b.pago);
    }
    if (devuelto.size) out.push(`🍆 Gakupo le devolvió sus boletos perdidos a ${[...devuelto].map(([u, n]) => `<@${u}> (${fmt(n)})`).join(", ")}.`);
    // Boda con Gakupo (1 dic. 2026): recuperaron la mitad; antes se pagaba pero el mensaje no lo decía.
    if (casados.size) out.push(`💜 Por su boda con Gakupo, recuperan la mitad: ${[...casados].map(([u, n]) => `<@${u}> (${fmt(n)})`).join(", ")}.`);
    // Cajitas de Navidad: acertó quien cobró más de lo que apostó en esta raid (apostar a los dos lados no cuenta).
    const neto = new Map<string, number>();
    for (const b of [...liq.ganadores, ...liq.perdedores]) neto.set(b.userId, (neto.get(b.userId) ?? 0) + b.pago - b.cantidad);
    const acertaron = [...neto].filter(([, n]) => n > 0).map(([u]) => u);
    const cajas = acertaron.length ? this.alAcertar?.(acertaron) : null;
    if (cajas) out.push(cajas);
    let content = out.join("\n");
    if (content.length > 1990) content = `${content.slice(0, 1985)}…`;
    // GIF del final: el lado ganador con Shaulitas que caen; el derrotado en blanco y negro.
    const vivos = r.equipo.filter((_, k) => res.vivos[k]).map((x) => this.d.name(x));
    const gif = await raidGif({
      jefe: { name: this.d.name(r.jefe), color: hex(this.d.color(r.jefe)), avatar: readFileSync(avatarFile(r.jefe)) },
      equipo: r.equipo.map((x, k) => ({ name: this.d.name(x), color: hex(this.d.color(x)), avatar: readFileSync(avatarFile(x)), vivo: !!res.vivos[k], hechizado: !!res.turnos[res.turnos.length - 1]?.hechizados[k], sobornado: !!res.turnos[res.turnos.length - 1]?.sobornados[k] })),
      ganaJefe: res.ganador === "jefe",
      subtitle: `${res.porPuntos ? "por puntos tras" : "en"} ${res.turnos.length} turnos · ${vivos.length ? `siguen vivos: ${vivos.join(", ")}` : "no quedó nadie del equipo en pie"}`,
      seed: Date.now() % 1_000_000,
    }).catch((e) => (logError("GIF de la raid", e), null));
    const ch = await this.d.sendable("teto", r.canal!);
    await ch.send({ content, files: gif ? [new AttachmentBuilder(gif, { name: "raid.gif" })] : [], allowedMentions: { parse: [] } });
    const apostado = [...liq.ganadores, ...liq.perdedores].reduce((a, b) => a + b.cantidad, 0);
    const pagado = liq.ganadores.reduce((a, b) => a + b.pago, 0);
    await this.d.report(`👹 Raid de ${this.d.name(r.jefe)}: ganó ${res.ganador === "jefe" ? "el jefe" : "el equipo"} en ${res.turnos.length} turnos. Apostado ${fmt(apostado)} · pagado ${fmt(pagado)}.`);
    this.d.log(`👹 Raid de ${this.d.name(r.jefe)} · ganó ${res.ganador} · apostado ${apostado}, pagado ${pagado}`);
  }
}
