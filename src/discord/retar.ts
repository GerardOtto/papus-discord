// Ruleta de Némesis amistosa fuera de Papus (plan del 10 dic. 2026, fase 4): /retar de la app de Teto instalada en la
// cuenta. Un Papu reta a alguien (o deja el reto abierto) en cualquier servidor; es por honor: sin apuesta, sin
// comisión y sin XP. Quien no es de Papus puede aceptar y jugar: si le gana a un Papu, quedan Shaulitas por cobrar
// para cuando entre a Papus (una vez en la vida, config/afuera.json), y el Papu que jugó con él gana su premio por
// traerlo si entra por primera vez. La invitación va solo en privado (efímera), nunca en el mensaje público.
// El estado vive en memoria: si Teto se reinicia a mitad, ese reto se pierde (no hay nada apostado).
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, type ButtonInteraction, type ChatInputCommandInteraction, type GuildMember } from "discord.js";
import type { AfueraService } from "../afuera/service";
import { logError, type LogFn } from "../log";
import type { Afuera } from "./afuera";

const PREFIJO = "retar:";
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);

interface Reto {
  id: string;
  retador: string;
  /** null = abierto: lo acepta cualquiera. */
  rival: string | null;
  estado: "esperando" | "jugando" | "terminado";
  /** La interacción del comando: con ella se edita el mensaje público cuando vence un tiempo (su token dura 15 min). */
  origen: ChatInputCommandInteraction;
  bala: number;
  disparo: number;
  turno: string;
  jugadores: [string, string];
  timer: ReturnType<typeof setTimeout> | null;
  ganador?: string;
  premio?: boolean;
  /** Quién de los dos no es de Papus. */
  visitas: Set<string>;
}

export interface RetarDeps {
  service: AfueraService;
  afuera: Afuera;
  log: LogFn;
  rnd?: () => number;
}

export class RetarAfuera {
  private readonly retos = new Map<string, Reto>();
  private contador = 0;
  private readonly rnd: () => number;

  constructor(private readonly d: RetarDeps) {
    this.rnd = d.rnd ?? Math.random;
  }

  private get s() {
    return this.d.service.settings.ruleta;
  }

  /** /retar [rival]. En Papus se usa /nemesis (con apuesta). */
  async command(i: ChatInputCommandInteraction): Promise<void> {
    if (!this.d.afuera.esAfuera(i)) return void (await i.reply({ content: "En Tetociencia el Némesis es con apuesta: usa /nemesis. 🔫", flags: MessageFlags.Ephemeral }));
    if (!(await this.d.afuera.esMiembro(i.user.id))) {
      const fila = this.d.afuera.invitacion(i.user.id, { via: "nemesis" });
      return void (await i.reply({ content: "Retar es de los Papus: entra al servidor y reta a quien quieras. 🔫", components: fila ? [fila] : [], flags: MessageFlags.Ephemeral }));
    }
    const rival = i.options.getUser("rival");
    if (rival && (rival.bot || rival.id === i.user.id)) return void (await i.reply({ content: "Elige a otra persona (no a ti ni a un bot). 🔫", flags: MessageFlags.Ephemeral }));
    const id = `${Date.now().toString(36)}${(this.contador++).toString(36)}`;
    const r: Reto = { id, retador: i.user.id, rival: rival?.id ?? null, estado: "esperando", origen: i, bala: 0, disparo: 0, turno: "", jugadores: [i.user.id, ""], timer: null, visitas: new Set() };
    this.retos.set(id, r);
    await i.reply({ content: this.textoReto(r), components: [this.botonesReto(r)], allowedMentions: { users: rival ? [rival.id] : [] } });
    r.timer = setTimeout(() => void this.vencer(r).catch((e) => logError("retar (vencido)", e)), this.s.aceptarMinutos * 60_000);
    r.timer.unref?.();
    this.d.log(`🔫 /retar afuera: ${i.user.username} reta a ${rival?.username ?? "cualquiera"}`);
  }

  async button(i: ButtonInteraction): Promise<boolean> {
    if (!i.customId.startsWith(PREFIJO)) return false;
    const [, accion, id] = i.customId.split(":");
    const r = this.retos.get(id ?? "");
    if (!r) return void (await i.reply({ content: "Ese reto ya terminó. 🔫", flags: MessageFlags.Ephemeral }).catch(() => {})), true;
    if (accion === "a") await this.aceptar(i, r);
    else if (accion === "r") await this.rechazar(i, r);
    else if (accion === "g") await this.gatillo(i, r);
    else if (accion === "c") await this.cobrar(i, r);
    return true;
  }

  // ───────────────────────── reto ─────────────────────────

  private textoReto(r: Reto): string {
    const quien = r.rival ? `<@${r.rival}>` : "**cualquiera que se atreva**";
    return [
      `🔫 **Ruleta de Némesis** (amistosa) · <@${r.retador}> desafía a ${quien}`,
      `Por honor: sin apuesta. Una bala, ${this.s.recamaras} recámaras, se turnan para jalar el gatillo. El que sobreviva gana.`,
      `-# El reto vence <t:${Math.ceil((Date.now() + this.s.aceptarMinutos * 60_000) / 1000)}:R>.`,
    ].join("\n");
  }

  private botonesReto(r: Reto): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`${PREFIJO}a:${r.id}`).setLabel("Aceptar").setEmoji("🔫").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`${PREFIJO}r:${r.id}`).setLabel(r.rival ? "Rechazar" : "Cancelar").setStyle(ButtonStyle.Secondary),
    );
  }

  private async aceptar(i: ButtonInteraction, r: Reto): Promise<void> {
    if (r.estado !== "esperando") return void (await i.reply({ content: "Este reto ya empezó. 🔫", flags: MessageFlags.Ephemeral }));
    if (i.user.id === r.retador) return void (await i.reply({ content: "No puedes aceptar tu propio reto. 🔫", flags: MessageFlags.Ephemeral }));
    if (r.rival && i.user.id !== r.rival) return void (await i.reply({ content: `Este reto es para <@${r.rival}>. 🔫`, flags: MessageFlags.Ephemeral, allowedMentions: { users: [] } }));
    this.parar(r);
    r.rival = i.user.id;
    r.jugadores = [r.retador, i.user.id];
    r.estado = "jugando";
    r.bala = Math.floor(this.rnd() * this.s.recamaras);
    r.turno = r.jugadores[Math.floor(this.rnd() * 2)]!;
    // Quien no es de Papus: queda anotado quién lo trajo y recibe la invitación en privado (máx. 1 vez al día).
    const visita = !(await this.d.afuera.esMiembro(i.user.id));
    if (visita) {
      r.visitas.add(i.user.id);
      this.d.service.jugoCon(i.user.id, r.retador, "nemesis");
    }
    await i.update({ content: this.textoJuego(r), components: [this.botonGatillo(r)], allowedMentions: { users: [r.turno] } });
    this.armarTurno(r);
    if (visita) {
      const fila = this.d.afuera.invitacion(i.user.id, { via: "nemesis" });
      if (fila) await i.followUp({ content: `Juegas contra un Papu. Si le ganas, te esperan **${fmt(this.d.service.settings.premioNemesis)} Shaulitas** en Tetociencia (una vez en la vida). 🔫`, components: [fila], flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }

  private async rechazar(i: ButtonInteraction, r: Reto): Promise<void> {
    if (r.estado !== "esperando") return void (await i.reply({ content: "Este reto ya empezó. 🔫", flags: MessageFlags.Ephemeral }));
    const puede = r.rival ? i.user.id === r.rival || i.user.id === r.retador : i.user.id === r.retador;
    if (!puede) return void (await i.reply({ content: "Solo el retado (o quien retó) puede cerrarlo. 🔫", flags: MessageFlags.Ephemeral }));
    this.cerrar(r);
    const texto = i.user.id === r.retador ? `🔫 <@${r.retador}> retiró su reto.` : `🔫 <@${i.user.id}> no aceptó el reto de <@${r.retador}>.`;
    await i.update({ content: texto, components: [], allowedMentions: { parse: [] } });
  }

  private async vencer(r: Reto): Promise<void> {
    if (r.estado !== "esperando") return;
    this.cerrar(r);
    await r.origen.editReply({ content: `⌛ Nadie aceptó el reto de <@${r.retador}> a tiempo.`, components: [], allowedMentions: { parse: [] } }).catch(() => {});
  }

  // ───────────────────────── juego ─────────────────────────

  private textoJuego(r: Reto, ultimo?: string): string {
    const vacias = "⚪".repeat(r.disparo);
    const quedan = "⚫".repeat(this.s.recamaras - r.disparo);
    return [
      `🔫 **Ruleta de Némesis** (amistosa) · <@${r.jugadores[0]}> vs <@${r.jugadores[1]}>`,
      `Tambor: ${vacias}${quedan}`,
      ...(ultimo ? [ultimo] : []),
      `Turno de <@${r.turno}>: jala el gatillo <t:${Math.ceil((Date.now() + this.s.turnoSegundos * 1000) / 1000)}:R> o Némesis lo hará por ti.`,
    ].join("\n");
  }

  private botonGatillo(r: Reto): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`${PREFIJO}g:${r.id}`).setLabel("Jalar el gatillo").setEmoji("🔫").setStyle(ButtonStyle.Danger));
  }

  private armarTurno(r: Reto): void {
    this.parar(r);
    r.timer = setTimeout(() => void this.disparar(r, null).catch((e) => logError("retar (turno vencido)", e)), this.s.turnoSegundos * 1000);
    r.timer.unref?.();
  }

  private async gatillo(i: ButtonInteraction, r: Reto): Promise<void> {
    if (r.estado !== "jugando") return void (await i.reply({ content: "Este reto ya terminó. 🔫", flags: MessageFlags.Ephemeral }));
    if (i.user.id !== r.turno) return void (await i.reply({ content: r.jugadores.includes(i.user.id) ? "Todavía no es tu turno. 🔫" : "Este duelo no es tuyo. 🔫", flags: MessageFlags.Ephemeral }));
    await this.disparar(r, i);
  }

  /** Un disparo del que tiene el turno (con el botón, o Némesis por él si se le acabó el tiempo). */
  private async disparar(r: Reto, i: ButtonInteraction | null): Promise<void> {
    if (r.estado !== "jugando") return;
    this.parar(r);
    const quien = r.turno;
    const porNemesis = i ? "" : " (Némesis jaló por él)";
    const otro = r.jugadores[0] === quien ? r.jugadores[1] : r.jugadores[0];
    const editar = (p: { content: string; components: ActionRowBuilder<ButtonBuilder>[]; allowedMentions: { users: string[] } }) => (i ? i.update(p) : r.origen.editReply(p));
    if (r.disparo === r.bala) {
      r.estado = "terminado";
      r.ganador = otro;
      const premio = this.premio(r, otro, quien);
      const lineas = [`🔫 **Ruleta de Némesis** (amistosa) · <@${r.jugadores[0]}> vs <@${r.jugadores[1]}>`, `💥 ¡BANG! <@${quien}> cayó${porNemesis}. **<@${otro}> gana** por honor.`];
      if (premio) lineas.push(`🎁 <@${otro}> le ganó a un Papu: le esperan **${fmt(this.d.service.settings.premioNemesis)} Shaulitas** cuando entre a Tetociencia.`);
      const filas = premio ? [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`${PREFIJO}c:${r.id}`).setLabel("Cobrar mi premio").setEmoji("🎁").setStyle(ButtonStyle.Success))] : [];
      await editar({ content: lineas.join("\n"), components: filas, allowedMentions: { users: [otro] } }).catch((e) => logError("retar (final)", e));
      this.d.log(`🔫 /retar afuera: gana ${otro}${premio ? " (premio por cobrar)" : ""}`);
      // El reto queda un rato para el botón de cobrar; después se olvida.
      const t = setTimeout(() => this.retos.delete(r.id), 15 * 60_000);
      t.unref?.();
      return;
    }
    r.disparo++;
    r.turno = otro;
    await editar({ content: this.textoJuego(r, `*clic* — <@${quien}> sigue vivo${porNemesis}.`), components: [this.botonGatillo(r)], allowedMentions: { users: [otro] } }).catch((e) => logError("retar (disparo)", e));
    this.armarTurno(r);
  }

  /** Quien no es de Papus le ganó a un Papu: su premio por cobrar (si es el primero de su vida). */
  private premio(r: Reto, ganador: string, perdedor: string): boolean {
    if (!r.visitas.has(ganador) || r.visitas.has(perdedor)) return false;
    try {
      r.premio = this.d.service.ganoNemesis(ganador, perdedor);
    } catch (e) {
      logError("retar (premio por cobrar)", e);
      r.premio = false;
    }
    return r.premio;
  }

  /** «Cobrar mi premio»: la invitación de Némesis, en privado (siempre, aunque ya la haya visto hoy). */
  private async cobrar(i: ButtonInteraction, r: Reto): Promise<void> {
    if (i.user.id !== r.ganador || !r.premio) return void (await i.reply({ content: "Ese premio no es tuyo. 🎁", flags: MessageFlags.Ephemeral }));
    const fila = this.d.afuera.invitacion(i.user.id, { via: "nemesis", forzar: true });
    await i.reply({
      content: `🎁 Tus **${fmt(this.d.service.porCobrar(i.user.id))} Shaulitas** te esperan en Tetociencia, sin vencimiento: entra con este enlace y Teto te las da apenas llegues.`,
      components: fila ? [fila] : [],
      flags: MessageFlags.Ephemeral,
    });
  }

  // ───────────────────────── entrada a Papus ─────────────────────────

  /**
   * Alguien entró a Papus: su premio de Némesis por cobrar y el del Papu que lo trajo (si es su primera vez). `pagar`
   * da las Shaulitas; devuelve las líneas para la bienvenida (vacío si nada).
   */
  alEntrar(member: GuildMember, yaEstuvo: boolean, pagar: (userId: string, n: number, motivo: string) => void): string[] {
    const e = this.d.service.alEntrar(member.id, yaEstuvo);
    const lineas: string[] = [];
    if (e.premio > 0) {
      pagar(member.id, e.premio, "premio de Némesis por cobrar (ganado fuera de Tetociencia)");
      lineas.push(`🎁 <@${member.id}> llega con **${fmt(e.premio)} Shaulitas** que ganó en la Ruleta de Némesis contra un Papu.`);
    }
    if (e.referidor && e.bono > 0) {
      pagar(e.referidor, e.bono, `trajo a ${member.id} a Tetociencia`);
      lineas.push(`🤝 <@${e.referidor}> trajo a <@${member.id}>: **+${fmt(e.bono)} Shaulitas**.`);
    }
    return lineas;
  }

  // ───────────────────────── util ─────────────────────────

  private parar(r: Reto): void {
    if (r.timer) clearTimeout(r.timer);
    r.timer = null;
  }

  private cerrar(r: Reto): void {
    this.parar(r);
    r.estado = "terminado";
    this.retos.delete(r.id);
  }
}
