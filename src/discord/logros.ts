// Logros en Discord (GyroP, 28 nov. 2026; src/logros/service.ts). /logros muestra el avance de un Papu por categoría
// (los secretos no dicen qué piden hasta conseguirlos). Cada 10 minutos se revisan todos: la primera vez reparte en
// silencio los que ya estaban cumplidos (retroactivos) y le manda el resumen a GyroP; después, Teto avisa en
// #general los de oro y los secretos. Texto fijo, sin LLM (regla 4).
import { EmbedBuilder, MessageFlags, type ChatInputCommandInteraction, type Guild, type SendableChannels } from "discord.js";
import type { BotId } from "../config";
import { kvGet, kvSet, type Db } from "../db/database";
import type { LogFn } from "../log";
import type { Desbloqueo, LogrosService, NivelLogro } from "../logros/service";
import { findTextChannel } from "./channels";

const ESTRENO_KEY = "logros:estreno";
const MEDALLA: Record<NivelLogro, string> = { bronce: "🥉", plata: "🥈", oro: "🥇" };
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);

export interface LogrosDiscordDeps {
  logros: LogrosService;
  db: Db;
  guild: () => Guild;
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  report: (text: string) => Promise<void>;
  /** Cuántos Papus cuentan (para «solo el 4 % lo tiene»). */
  papus: () => number;
  log: LogFn;
}

export class LogrosDiscord {
  constructor(private readonly d: LogrosDiscordDeps) {}

  private pct(n: number): string {
    const total = Math.max(1, this.d.papus());
    const p = (100 * n) / total;
    return p < 1 ? "menos del 1 %" : `el ${Math.round(p)} %`;
  }

  /** Una vuelta: revisa a todos y avisa (o, la primera vez, solo resume). */
  async revisar(): Promise<void> {
    const nuevos = this.d.logros.revisar();
    if (!kvGet(this.d.db, ESTRENO_KEY)) {
      kvSet(this.d.db, ESTRENO_KEY, String(Date.now()));
      if (!nuevos.length) return;
      const papus = new Set(nuevos.map((x) => x.userId)).size;
      const total = nuevos.reduce((a, x) => a + x.premio, 0);
      await this.d.report(`🏅 Logros estrenados: ${fmt(nuevos.length)} logros ya cumplidos repartidos a ${fmt(papus)} Papus (retroactivos, sin avisar en el servidor). Premios: ${fmt(total)} Shaulitas en total.`);
      this.d.log(`🏅 Logros retroactivos: ${nuevos.length} a ${papus} Papus (${total} Shaulitas)`);
      return;
    }
    if (nuevos.length) await this.avisar(nuevos);
  }

  private async avisar(nuevos: Desbloqueo[]): Promise<void> {
    const conteo = this.d.logros.conteo();
    const destacados = nuevos.filter((x) => x.logro.nivel === "oro" || x.logro.secreto);
    for (const x of nuevos) this.d.log(`🏅 ${x.userId} desbloqueó ${x.logro.id}`);
    if (!destacados.length) return;
    const ch = findTextChannel(this.d.guild(), this.d.logros.settings.canalAviso);
    if (!ch) return;
    const send = await this.d.sendable("teto", ch.id);
    for (const x of destacados.slice(0, 5)) {
      const l = x.logro;
      await send.send({
        content: `🏅 <@${x.userId}> desbloqueó ${l.secreto ? "un logro **secreto**: " : ""}**${l.emoji} ${l.nombre}** ${MEDALLA[l.nivel]} (${l.descripcion.charAt(0).toLowerCase()}${l.descripcion.slice(1)}). Solo lo tiene ${this.pct(conteo.get(l.id) ?? 1)} de los Papus. Se lleva **${fmt(x.premio)}** Shaulitas. Mira los tuyos con /logros.`,
        allowedMentions: { users: [x.userId] },
      });
    }
  }

  /**
   * App 🏅 Logros del celular (28 nov. 2026): todos los logros con su avance, cuántos Papus lo tienen y el resumen.
   * Los secretos que no tiene no dicen qué piden.
   */
  celularEstado(userId: string): unknown {
    const st = this.d.logros.settings;
    const conteo = this.d.logros.conteo();
    const total = Math.max(1, this.d.papus());
    const avance = this.d.logros.avance(userId);
    return {
      premios: st.premios,
      categorias: st.categorias,
      logros: avance.map(({ logro: l, valor, at }) => {
        const oculto = !!l.secreto && at === null;
        return {
          id: l.id,
          categoria: l.categoria,
          nivel: l.nivel,
          emoji: oculto ? "❓" : l.emoji,
          nombre: oculto ? "Logro secreto" : l.nombre,
          descripcion: oculto ? "Se descubre jugando…" : l.descripcion,
          secreto: !!l.secreto,
          valor: oculto ? 0 : Math.floor(valor),
          meta: oculto ? 0 : l.meta,
          at,
          pct: Math.round((1000 * (conteo.get(l.id) ?? 0)) / total) / 10,
        };
      }),
    };
  }

  /** /logros [papu] [mostrar]: avance por categoría. */
  async command(i: ChatInputCommandInteraction): Promise<void> {
    const target = i.options.getUser("papu") ?? i.user;
    if (target.bot) return void (await i.reply({ content: "Los Vocaloids no juntamos logros… ¡somos el logro! 🥖", flags: MessageFlags.Ephemeral }));
    const mostrar = i.options.getBoolean("mostrar") ?? false;
    const avance = this.d.logros.avance(target.id);
    const st = this.d.logros.settings;
    const hechos = avance.filter((a) => a.at !== null);
    const por = (n: NivelLogro) => hechos.filter((a) => a.logro.nivel === n).length;
    const embed = new EmbedBuilder()
      .setTitle(`🏅 Logros de ${target.displayName}`)
      .setColor(0xf2c230)
      .setDescription(`**${hechos.length}** de **${avance.length}** · 🥉 ${por("bronce")} · 🥈 ${por("plata")} · 🥇 ${por("oro")}\nPremios: 🥉 ${st.premios.bronce} · 🥈 ${st.premios.plata} · 🥇 ${st.premios.oro} Shaulitas.`);
    for (const c of st.categorias) {
      const lineas = avance
        .filter((a) => a.logro.categoria === c.id)
        .map(({ logro: l, valor, at }) => {
          if (at !== null) return `✅ ${MEDALLA[l.nivel]} **${l.emoji} ${l.nombre}**`;
          if (l.secreto) return `🔒 ${MEDALLA[l.nivel]} **???** · logro secreto`;
          return `⬜ ${MEDALLA[l.nivel]} ${l.emoji} ${l.nombre} · ${l.descripcion} (${fmt(Math.floor(valor))}/${fmt(l.meta)})`;
        });
      // Un campo admite 1.024 caracteres: si no cabe, se parte.
      let parte = "";
      let k = 0;
      for (const ln of lineas) {
        if (parte.length + ln.length + 1 > 1000) {
          embed.addFields({ name: k ? `${c.emoji} ${c.nombre} (cont.)` : `${c.emoji} ${c.nombre}`, value: parte });
          parte = "";
          k++;
        }
        parte += `${parte ? "\n" : ""}${ln}`;
      }
      if (parte) embed.addFields({ name: k ? `${c.emoji} ${c.nombre} (cont.)` : `${c.emoji} ${c.nombre}`, value: parte });
    }
    await i.reply({ embeds: [embed], ...(mostrar ? {} : { flags: MessageFlags.Ephemeral }), allowedMentions: { parse: [] } });
  }
}
