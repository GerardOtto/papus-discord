// Roster de /pelea en Discord (GyroP, 2 dic. 2026; reglas en src/peleas/roster.ts): mensaje privado con la cuadrícula
// de caras (imagen) y un botón por cara con su emoji; la cuarta fila elige al azar (uno o todos los vacíos) y deshace, y
// la quinta mueve las páginas, lanza o cancela. El
// estado vive en memoria: si el bot se reinicia, el roster expira y se vuelve a abrir con /pelea.
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
} from "discord.js";
import { logError } from "../log";
import type { FighterId } from "../peleas/rules";
import { aleatorio, deshacer, elegidos, lugarActivo, nuevoRoster, opciones, pagina, paginas, rellenar, tocar, type ModoRoster, type Roster } from "../peleas/roster";
import { rosterImage, type CaraRoster } from "../peleas/roster-image";

const PREFIX = "roster:";
/** Un roster sin tocar por más de esto se olvida. */
const EXPIRA_MS = 30 * 60_000;

export interface RosterDeps {
  name: (id: FighterId) => string;
  /** #RRGGBB */
  color: (id: FighterId) => string;
  /** Emoji con la cara (el de las carreras) o null. */
  cara?: (id: FighterId) => string | null;
  avatar: (id: FighterId) => string;
  /** Luchadores del 1vs1, el 2vs2 y el equipo de la raid (con avatar). */
  luchadores: () => FighterId[];
  /** Jefes de la raid (con avatar). */
  jefes: () => FighterId[];
  /** Integrantes del equipo de la raid. */
  equipoRaid: () => number;
  /** Lanza lo elegido (null = al azar) y devuelve el texto para el Papu. */
  lanzar: (i: ButtonInteraction, modo: ModoRoster, elegidos: (FighterId | null)[]) => Promise<string>;
}

type Vista = { content: string; files: AttachmentBuilder[]; components: ActionRowBuilder<ButtonBuilder>[]; attachments: [] };

const TITULO: Record<ModoRoster, string> = { "1vs1": "⚔️ **Arma tu 1vs1**", "2vs2": "👥 **Arma tu 2vs2**", jefe: "👹 **Arma la raid**" };

export class RosterDiscord {
  private readonly sesiones = new Map<string, Roster>();

  constructor(private readonly d: RosterDeps) {}

  /** Abre el roster (mensaje privado) para quien usó /pelea. */
  async abrir(i: ChatInputCommandInteraction, modo: ModoRoster): Promise<void> {
    const now = Date.now();
    for (const [k, r] of this.sesiones) if (now - r.creado > EXPIRA_MS) this.sesiones.delete(k);
    const id = Math.random().toString(36).slice(2, 8);
    const r = nuevoRoster(id, i.user.id, modo, this.d.equipoRaid(), now);
    this.sesiones.set(id, r);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    await i.editReply(await this.vista(r));
  }

  /** Botones del roster. Devuelve false si el botón no es de aquí. */
  async button(i: ButtonInteraction): Promise<boolean> {
    if (!i.customId.startsWith(PREFIX)) return false;
    const [, sid = "", accion, arg = ""] = i.customId.split(":");
    const r = this.sesiones.get(sid);
    if (!r || r.userId !== i.user.id) {
      await i.update({ content: "Este roster ya expiró: usa `/pelea` otra vez. ⚔️", components: [], files: [], attachments: [] }).catch(() => {});
      return true;
    }
    r.creado = Date.now();
    let aviso: string | undefined;
    if (accion === "x") {
      this.sesiones.delete(sid);
      await i.update({ content: "Listo, no se lanzó nada. ⚔️", components: [], files: [], attachments: [] });
      return true;
    }
    if (accion === "go") {
      this.sesiones.delete(sid);
      await i.update({ content: "⚔️ Lanzando…", components: [], files: [], attachments: [] });
      const texto = await this.d.lanzar(i, r.modo, elegidos(r)).catch((e) => (logError("roster: lanzar", e), "No pude lanzarla. Inténtalo otra vez con `/pelea`."));
      await i.editReply({ content: texto }).catch(() => {});
      return true;
    }
    if (accion === "c") aviso = tocar(r, arg, this.d.luchadores(), this.d.jefes()) ?? undefined;
    else if (accion === "p") r.pagina += arg === "+" ? 1 : -1;
    else if (accion === "u") deshacer(r);
    else if (accion === "r") aviso = aleatorio(r, this.d.luchadores(), this.d.jefes()) ?? undefined;
    else if (accion === "rr") aviso = rellenar(r, this.d.luchadores(), this.d.jefes()) ?? undefined;
    await i.deferUpdate();
    await i.editReply(await this.vista(r, aviso)).catch((e) => logError("roster", e));
    return true;
  }

  private caraDe(id: FighterId): CaraRoster {
    return { id, name: this.d.name(id), color: this.d.color(id), avatar: this.d.avatar(id) };
  }

  /** Título de la imagen en dos líneas (blanca y rosa, como las plantillas del canal): el modo y lo que toca elegir. */
  private titulo(r: Roster): [string, string] {
    const arriba = r.modo === "1vs1" ? "¡Elige a tu luchador!" : r.modo === "2vs2" ? "¡Arma tu 2 contra 2!" : "¡Arma la raid!";
    const k = lugarActivo(r);
    if (k < 0) return [arriba, "¡Listo! Toca «¡A pelear!»"];
    const l = r.lugares[k]!;
    if (r.modo === "jefe") return [arriba, l.jefe ? "Primero, el jefe" : "Ahora, el equipo"];
    return [arriba, r.modo === "1vs1" ? `Toca a ${l.etiqueta}` : `Toca al ${l.etiqueta.toLowerCase()}`];
  }

  private async vista(r: Roster, aviso?: string): Promise<Vista> {
    const lista = opciones(r, this.d.luchadores(), this.d.jefes());
    const caras = pagina(r, lista);
    const total = paginas(lista.length);
    const marcas: Record<string, string> = {};
    for (const l of r.lugares) if (l.elegido) marcas[l.elegido] = l.etiqueta;
    const png = await rosterImage({
      modo: r.modo,
      lugares: r.lugares.map((l) => ({ etiqueta: l.etiqueta, cara: l.elegido ? this.caraDe(l.elegido) : null })),
      activo: lugarActivo(r),
      caras: caras.map((x) => this.caraDe(x)),
      marcas,
      pagina: r.pagina,
      paginas: total,
      titulo: this.titulo(r)[0],
      subtitulo: this.titulo(r)[1],
    });
    const filas: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let k = 0; k < caras.length; k += 5) {
      filas.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          caras.slice(k, k + 5).map((x) => {
            const b = new ButtonBuilder()
              .setCustomId(`${PREFIX}${r.id}:c:${x}`)
              .setLabel(this.d.name(x).slice(0, 80))
              .setStyle(marcas[x] ? ButtonStyle.Success : ButtonStyle.Secondary);
            const emoji = this.d.cara?.(x);
            if (emoji) b.setEmoji(emoji);
            return b;
          }),
        ),
      );
    }
    const lleno = lugarActivo(r) < 0;
    filas.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:r`).setLabel("Aleatorio").setEmoji("🎲").setStyle(ButtonStyle.Primary).setDisabled(lleno),
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:rr`).setLabel("Rellenar con aleatorios").setEmoji("🎲").setStyle(ButtonStyle.Primary).setDisabled(lleno),
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:u`).setLabel("Deshacer").setEmoji("↩️").setStyle(ButtonStyle.Secondary).setDisabled(!r.orden.length),
      ),
    );
    filas.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:p:-`).setEmoji("◀️").setStyle(ButtonStyle.Secondary).setDisabled(r.pagina <= 0),
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:p:+`).setEmoji("▶️").setStyle(ButtonStyle.Secondary).setDisabled(r.pagina >= total - 1),
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:go`).setLabel("¡A pelear!").setEmoji(r.modo === "jefe" ? "👹" : "⚔️").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`${PREFIX}${r.id}:x`).setLabel("Cancelar").setStyle(ButtonStyle.Secondary),
      ),
    );
    const vacios = r.lugares.filter((l) => !l.elegido).length;
    const content = [
      `${TITULO[r.modo]}: toca las caras para llenar los lugares (otra vez para sacar a alguien), o 🎲 para elegir al azar.${total > 1 ? ` Página ${r.pagina + 1} de ${total}: ◀️ ▶️ para ver a los demás.` : ""}`,
      vacios ? `-# ${vacios === r.lugares.length ? "Si lanzas así, todo sale al azar." : `${vacios === 1 ? "El lugar vacío sale" : "Los lugares vacíos salen"} al azar.`}` : "-# ¡Todo listo!",
      ...(aviso ? [`⚠️ ${aviso}`] : []),
    ].join("\n");
    return { content, files: [new AttachmentBuilder(png, { name: "roster.png" })], components: filas, attachments: [] };
  }
}
