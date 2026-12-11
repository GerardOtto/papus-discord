// Papus fuera del servidor (plan del 10 dic. 2026): la app de Teto se instala en la cuenta del Papu y sus comandos
// (/trivia, /tarjeta, /teto, el celular) se usan en cualquier servidor o chat privado. Aquí se decide:
// - si una interacción viene de fuera de Papus (guild distinto, o ninguno en un chat privado);
// - si quien la usa es de Papus (miembro del servidor);
// - la invitación privada a quien no es de Papus: solo cuando usa algo nuestro, solo efímera y como mucho 1 vez al día;
// - las invitaciones permanentes (general y la de Némesis, para medir quién llega por ella) y el enlace para instalar
//   la app de Teto, que se dejan en D1 (papus_config) para el celular.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, type Guild } from "discord.js";
import type { D1Query } from "../cloud/d1";
import { kvGet, kvSet, type Db } from "../db/database";
import { logError } from "../log";
import { dayKey } from "../time";
import { CHANNELS, findTextChannel } from "./channels";

/** La única frase de Teto afuera para quien no es de Papus (GyroP, 10 dic. 2026: no hace falta un grupo de 30-40). */
export const SOLO_PAPUS = "Solo hablo con los Papus. 🥖";

export interface EnlacesAfuera {
  /** Invitación permanente a Papus. */
  invitacion: string | null;
  /** Invitación permanente propia de Némesis (la misma entrada, pero se mide aparte). */
  nemesis: string | null;
  /** Instalar la app de Teto en la cuenta. */
  instalar: string | null;
}

export interface ModoAfuera {
  afuera: boolean;
  /** No es de Papus: juega sin guardar nada. */
  visita: boolean;
}

export interface AfueraDeps {
  db: Db;
  guild: () => Guild;
  timeZone: string;
  /** Id de la app de Teto (para el enlace de instalación). */
  tetoAppId?: () => string | null;
  /** D1 del worker (para dejar los enlaces al celular). */
  d1?: D1Query | null;
  now?: () => number;
}

const KV_ENLACES = "afuera:enlaces";

export class Afuera {
  private readonly now: () => number;

  constructor(private readonly d: AfueraDeps) {
    this.now = d.now ?? Date.now;
  }

  /** ¿La interacción viene de fuera de Papus? (otro servidor, o un chat privado sin servidor). */
  esAfuera(i: { guildId: string | null }): boolean {
    return i.guildId !== this.d.guild().id;
  }

  /** ¿Es miembro de Papus? Primero el caché; si no está, se pregunta a Discord. */
  async esMiembro(userId: string): Promise<boolean> {
    const g = this.d.guild();
    if (g.members.cache.has(userId)) return true;
    return !!(await g.members.fetch(userId).catch(() => null));
  }

  async modo(i: { guildId: string | null; user: { id: string } }): Promise<ModoAfuera> {
    if (!this.esAfuera(i)) return { afuera: false, visita: false };
    return { afuera: true, visita: !(await this.esMiembro(i.user.id)) };
  }

  enlaces(): EnlacesAfuera {
    const raw = kvGet(this.d.db, KV_ENLACES);
    const e = raw ? (JSON.parse(raw) as Partial<EnlacesAfuera>) : {};
    const app = this.d.tetoAppId?.() ?? null;
    return {
      invitacion: e.invitacion ?? null,
      nemesis: e.nemesis ?? null,
      instalar: app ? `https://discord.com/oauth2/authorize?client_id=${app}&integration_type=1&scope=applications.commands` : null,
    };
  }

  /** Los dos botones de la invitación (sin marcar nada): «Entrar a Papus» e «Instalar el celular en tu cuenta». */
  botones(via: "general" | "nemesis" = "general"): ActionRowBuilder<ButtonBuilder> | null {
    const e = this.enlaces();
    const entrar = via === "nemesis" ? (e.nemesis ?? e.invitacion) : e.invitacion;
    const b: ButtonBuilder[] = [];
    if (entrar) b.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(entrar).setLabel("Entrar a Tetociencia").setEmoji("🥖"));
    if (e.instalar) b.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(e.instalar).setLabel("Instalar el celular en tu cuenta").setEmoji("📱"));
    return b.length ? new ActionRowBuilder<ButtonBuilder>().addComponents(...b) : null;
  }

  /**
   * La invitación para quien no es de Papus, como mucho una vez al día por persona (regla de GyroP, 10 dic. 2026):
   * los botones, o null si ya la vio hoy. `forzar`: se muestra igual (la respuesta de Teto «Solo hablo con los Papus»
   * y el premio de Némesis la necesitan siempre) y cuenta como la del día.
   */
  invitacion(userId: string, opts: { via?: "general" | "nemesis"; forzar?: boolean } = {}): ActionRowBuilder<ButtonBuilder> | null {
    const hoy = dayKey(new Date(this.now()), this.d.timeZone);
    const key = `afuera:invitado:${userId}`;
    if (!opts.forzar && kvGet(this.d.db, key) === hoy) return null;
    const fila = this.botones(opts.via);
    if (fila) kvSet(this.d.db, key, hoy);
    return fila;
  }

  /**
   * Crea una vez las invitaciones permanentes (sin vencimiento ni límite de usos) y deja los enlaces en D1 para el
   * celular. Se llama al arrancar; si ya existen, solo vuelve a dejar los enlaces en D1.
   */
  async preparar(): Promise<EnlacesAfuera> {
    const g = this.d.guild();
    const raw = kvGet(this.d.db, KV_ENLACES);
    const e = raw ? (JSON.parse(raw) as Partial<EnlacesAfuera>) : {};
    const canal = findTextChannel(g, CHANNELS.bienvenida, CHANNELS.general);
    const crear = async (motivo: string) => {
      if (!canal || canal.type !== ChannelType.GuildText) return null;
      const inv = await canal.createInvite({ maxAge: 0, maxUses: 0, unique: true, reason: motivo }).catch((err) => (logError(`invitación (${motivo})`, err), null));
      return inv?.url ?? null;
    };
    let cambio = false;
    if (!e.invitacion) {
      e.invitacion = await crear("App de Teto fuera de Tetociencia");
      cambio = !!e.invitacion;
    }
    if (!e.nemesis) {
      e.nemesis = await crear("Némesis fuera del servidor (premio por cobrar)");
      cambio ||= !!e.nemesis;
    }
    if (cambio) kvSet(this.d.db, KV_ENLACES, JSON.stringify({ invitacion: e.invitacion ?? null, nemesis: e.nemesis ?? null }));
    const enlaces = this.enlaces();
    if (this.d.d1) {
      for (const [clave, valor] of [["invitacion", enlaces.invitacion], ["instalar", enlaces.instalar]] as const) {
        if (valor) await this.d.d1("INSERT INTO papus_config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor", clave, valor).catch((err) => logError("papus_config a D1", err));
      }
    }
    return enlaces;
  }

  /** Código de la invitación de Némesis (para reconocer a quien entra por ella). */
  codigoNemesis(): string | null {
    const url = this.enlaces().nemesis;
    return url ? (url.split("/").pop() ?? null) : null;
  }
}
