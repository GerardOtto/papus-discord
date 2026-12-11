// Comentarios del anfitrión en las semanas sin Shaulitas (GyroP, 25 nov. 2026): cada minuto mira en la base lo que pasó
// desde la última vez (una racha en la trivia difícil, comida usada, un duelo ganado, una boda, un objeto nuevo) y el
// anfitrión lo comenta con frases fijas (<pecado>_avance, sin LLM). Mismos topes por Papu que Gallerian (los comparten:
// config/pecados.json comentarista). La Avaricia la comenta src/pecados/comentarista.ts (ganancias de Shaulitas).
import type { SendableChannels } from "discord.js";
import type { BotId } from "../config";
import { kvGet, kvSet, type Db } from "../db/database";
import type { Phrases } from "../phrases/catalog";
import { dayKey } from "../time";
import { semanaDe, tablaPecado, type PecadosSettings, type SemanaPecado } from "./rules";

export interface Evento {
  userId: string;
  at: number;
  /** Lo que pasó, en corto ("racha de 8 en la difícil"); va bajo la frase. */
  detalle: string;
  /** Canal donde pasó (si se sabe); si no, el de config/pecados.json comentarista.canales. */
  canalId?: string | null;
}

export interface VigiaDeps {
  db: Db;
  settings: PecadosSettings;
  phrases: Phrases;
  timeZone: string;
  canal: (nombre: string) => string | null;
  esBot: (userId: string) => boolean;
  /** Tope compartido con Gallerian (Comentarista.usarTope). */
  usarTope: (userId: string) => boolean;
  /** Nombre de un objeto del catálogo (Envidia y Gula). */
  objeto: (id: string) => string;
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  log: (text: string) => void;
}

/** Eventos nuevos de ese pecado desde `desde` (ms), en orden. */
export function eventosDe(db: Db, settings: PecadosSettings, s: SemanaPecado, desde: number, objeto: (id: string) => string): Evento[] {
  const c = settings.comentarista;
  switch (s.id) {
    case "soberbia":
      return (
        db.prepare("SELECT user_id, racha, at FROM trivia_partidas WHERE dificultad = 'dificil' AND racha >= ? AND at > ? ORDER BY at").all(c.rachaMinima ?? 5, desde) as {
          user_id: string;
          racha: number;
          at: number;
        }[]
      ).map((r) => ({ userId: r.user_id, at: r.at, detalle: `racha de ${r.racha} en la trivia difícil` }));
    case "gula": {
      const comida = settings.gula.comida;
      if (!comida.length) return [];
      return (
        db
          .prepare(`SELECT user_id, objeto, at FROM mercado_registro WHERE accion = 'uso' AND objeto IN (${comida.map(() => "?").join(",")}) AND at > ? ORDER BY at`)
          .all(...comida, desde) as { user_id: string; objeto: string; at: number }[]
      ).map((r) => ({ userId: r.user_id, at: r.at, detalle: `se comió ${objeto(r.objeto)}` }));
    }
    case "ira":
      return [
        ...(
          db
            .prepare("SELECT ganador, CASE WHEN ganador = retador THEN rival ELSE retador END AS perdedor, juego, canal, terminada_at AS at FROM nemesis WHERE ganador IS NOT NULL AND NOT (casa = 1 AND ganador = retador) AND terminada_at > ?")
            .all(desde) as { ganador: string; perdedor: string; juego: string; canal: string | null; at: number }[]
        ).map((r) => ({ userId: r.ganador, at: r.at, detalle: `le ganó a <@${r.perdedor}> en Némesis`, canalId: r.canal })),
        ...(db.prepare("SELECT ganador, perdedor, at FROM ajedrez_resultados WHERE at > ?").all(desde) as { ganador: string; perdedor: string; at: number }[]).map((r) => ({
          userId: r.ganador,
          at: r.at,
          detalle: `le ganó a <@${r.perdedor}> al ajedrez`,
        })),
      ].sort((a, b) => a.at - b.at);
    case "lujuria":
      return (db.prepare("SELECT user_id, bot, inicio AS at FROM bodas WHERE inicio > ? ORDER BY inicio").all(desde) as { user_id: string; bot: string; at: number }[]).map((r) => ({
        userId: r.user_id,
        at: r.at,
        detalle: `se casó con ${r.bot === "mango" ? "Mango" : r.bot.charAt(0).toUpperCase() + r.bot.slice(1)}`,
      }));
    case "envidia": {
      // Solo la primera llegada de cada objeto en la semana (lo que suma en la tabla).
      const inicio = Date.parse(`${s.inicio}T00:00:00Z`) - 86_400_000;
      const antes = db.prepare("SELECT 1 FROM objetos_llegadas WHERE user_id = ? AND objeto_id = ? AND at >= ? AND at < ? LIMIT 1");
      return (db.prepare("SELECT user_id, objeto_id, at FROM objetos_llegadas WHERE at > ? ORDER BY at").all(desde) as { user_id: string; objeto_id: string; at: number }[])
        .filter((r) => !antes.get(r.user_id, r.objeto_id, inicio, r.at))
        .map((r) => ({
          userId: r.user_id,
          at: r.at,
          detalle: `consiguió «${objeto(r.objeto_id)}»`,
        }));
    }
    default:
      return [];
  }
}

export class Vigia {
  constructor(private readonly d: VigiaDeps) {}

  /** Cada minuto. Al empezar una semana (sin cursor) no comenta lo de antes. */
  async tick(now = Date.now()): Promise<void> {
    const s = semanaDe(this.d.settings, dayKey(new Date(now), this.d.timeZone));
    if (!s || !this.d.phrases.has("pecados", `${s.id}_avance`)) return;
    const key = `pecados:vigia:${s.id}`;
    const cursor = Number(kvGet(this.d.db, key) ?? 0);
    const inicio = Date.parse(`${s.inicio}T00:00:00Z`) - 86_400_000;
    const desde = cursor || Math.max(inicio, now - 60_000);
    const eventos = eventosDe(this.d.db, this.d.settings, s, desde, this.d.objeto).filter((e) => e.at <= now && dayKey(new Date(e.at), this.d.timeZone) >= s.inicio);
    kvSet(this.d.db, key, String(Math.max(desde, now)));
    for (const e of eventos) {
      if (this.d.esBot(e.userId) || !this.d.usarTope(e.userId)) continue;
      await this.comentar(s, e).catch((err) => this.d.log(`⚠️ Comentario de la ${s.nombre}: ${String(err)}`));
    }
  }

  private async comentar(s: SemanaPecado, e: Evento): Promise<void> {
    const canalId = e.canalId ?? this.d.canal(this.d.settings.comentarista.canales?.[s.id] ?? "general");
    if (!canalId) return;
    const tabla = tablaPecado(this.d.db, this.d.settings, s, this.d.timeZone) ?? [];
    const puesto = tabla.findIndex((x) => x.userId === e.userId) + 1;
    const texto = `${this.d.phrases.pick("pecados", `${s.id}_avance`, { papu: `<@${e.userId}>` })}\n-# ${s.emoji} <@${e.userId}> ${e.detalle}${puesto ? ` · va ${puesto}.º en la ${s.nombre}` : ""}`;
    const ch = await this.d.sendable(s.anfitrion, canalId);
    await ch.send({ content: texto, allowedMentions: { parse: [] } });
    this.d.log(`${s.emoji} ${s.anfitrion} comentó: ${e.detalle}`);
  }
}
