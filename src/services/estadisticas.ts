// Numeros del dia que da Mango9374 (pedido de GyroP, 31 oct. 2026): a un Papu, lo suyo (cuota gastada, XP, mensajes,
// con quien no se puede casar ahora y, desde el 2 nov. 2026, minutos en voz y su trivia); a GyroP, los totales del
// servidor; desde el 10 nov. 2026, también las Shaulitas. Todo sale de SQLite (quota_usage, xp_dia, ruleta, bodas, trivia_partidas) y de mensajes_dia, que cuenta los
// mensajes enviados de Papus y Vocaloids. Sin LLM (regla 4).
// Desde el 2 dic. 2026 (GyroP): todas las cifras relevantes. Nivel, puesto, logros y colección, y las Shaulitas que se
// movieron hoy en cada juego (peleas, raids, carreras, Némesis, Tribunal, ajedrez, Memorize, adivinanzas...), leídas
// del registro `movimientos` (cada entrada y salida del monedero con su motivo), más lo que sigue en juego.
import type { WeddingService } from "../bodas/service";
import type { CoinService } from "../coins/service";
import type { BrideId } from "../bodas/rules";
import type { Db } from "../db/database";
import type { LevelService } from "../levels/service";
import type { Quota } from "../quota/quota";
import type { RouletteService } from "../ruleta/service";
import { DIFICULTADES } from "../trivia/rules";
import type { TriviaService } from "../trivia/service";
import { missions } from "../ruleta/rules";
import { dayKey } from "../time";
import { esRegalo } from "../coins/rules";

export interface PapuDay {
  /** Mensajes enviados hoy (todos, den XP o no). */
  messages: number;
  xp: number;
  /** Cuota gastada con los Vocaloids (sin lo donado), lo donado, lo que queda y su limite del dia (con extra). */
  spent: number;
  donated: number;
  left: number;
  limit: number;
  /** Casado ahora (con quien y hasta cuando). */
  married: { bot: BrideId; until: number } | null;
  /** Con quien no se puede casar ahora y por que. */
  blocked: { bot: BrideId; why: "casada" | "repite" }[];
  /** Minutos conectado en voz hoy (den XP o no; fuera del canal AFK). */
  voiceMin: number;
  /** Su trivia (sin trivia en el bot, null). */
  trivia: TriviaDay | null;
  /** Sus Shaulitas (pedido de GyroP, 10 nov. 2026; sin tienda, null): monedero y lo ganado hoy participando. */
  coins: { monedas: number; ecos: number; hoy: number } | null;
  /** Apuestas del 1vs1: lo ganado y perdido en las peleas que terminaron hoy y lo que sigue en juego. */
  bets: BetsDay;
  /** Ruleta de Némesis (idea de Nyrex y Yukina, 18 nov. 2026): lo ganado y perdido en las partidas que terminaron hoy. */
  nemesis: NemesisDay;
  /** Nivel, prestigio, XP total, puesto en el ranking y rendimiento de la XP de hoy (2 dic. 2026). */
  nivel: { level: number; prestige: number; xpTotal: number; position: number; factor: number };
  /** Logros conseguidos. */
  logros: number;
  /** Objetos de colección (sin regalos) sobre el total; sin tienda, null. */
  coleccion: { n: number; total: number } | null;
  /** Shaulitas que entraron y salieron hoy, por juego (registro `movimientos`; 2 dic. 2026). */
  juegos: JuegoDia[];
  /** Lo apostado que aún no se resuelve, por juego. */
  enJuego: EnJuego;
}

export type JuegoId =
  | "peleas"
  | "raids"
  | "carreras"
  | "nemesis"
  | "tribunal"
  | "ajedrez"
  | "memorize"
  | "adivinanzas"
  | "logros"
  | "bodas"
  | "actividad"
  | "tienda"
  | "mercado"
  | "intercambios"
  | "premios"
  | "otros";

export interface JuegoDia {
  id: JuegoId;
  /** Lo que entró (premios, cobros, devoluciones) y lo que salió (apuestas, boletos, compras), en positivo. */
  ganado: number;
  gastado: number;
  /** Papus que movieron Shaulitas en este juego (en los totales). */
  papus: number;
}

export interface EnJuego {
  peleas: number;
  raids: number;
  carreras: number;
  nemesis: number;
}

/**
 * Juego de cada motivo del registro de Shaulitas, en orden (el primero que calza). Los motivos salen del código:
 * "apuesta pelea X", "raid X ganada", "boleto carrera X", "soborno del Tribunal de Gallerian", "pensión a Miku"...
 */
export const JUEGOS: readonly { id: JuegoId; emoji: string; nombre: string; re: RegExp }[] = [
  { id: "raids", emoji: "👹", nombre: "Raids", re: /\braid\b/i },
  { id: "peleas", emoji: "⚔️", nombre: "Peleas", re: /\bpelea\b/i },
  { id: "carreras", emoji: "🏇", nombre: "Carreras", re: /carrera/i },
  { id: "tribunal", emoji: "⚖️", nombre: "Tribunal", re: /tribunal/i },
  { id: "bodas", emoji: "💍", nombre: "Bodas y pensión", re: /pensi[oó]n|^boda /i },
  { id: "nemesis", emoji: "🔫", nombre: "Némesis", re: /n[eé]mesis|soborno a ciegas|soborno de gallerian/i },
  { id: "ajedrez", emoji: "♟️", nombre: "Ajedrez", re: /ajedrez/i },
  { id: "memorize", emoji: "🃏", nombre: "Memorize", re: /memorize/i },
  { id: "adivinanzas", emoji: "❓", nombre: "Adivinanzas", re: /adivinanza/i },
  { id: "logros", emoji: "🏅", nombre: "Logros", re: /^logro /i },
  { id: "actividad", emoji: "💬", nombre: "Participación y niveles", re: /^(participaci[oó]n|nivel \d|machetazo)/i },
  { id: "tienda", emoji: "🛍️", nombre: "Tienda y sobres", re: /^(compra |sobre|recuperar )/i },
  { id: "mercado", emoji: "🕶️", nombre: "Mercado negro", re: /^mercado /i },
  { id: "intercambios", emoji: "🤝", nombre: "Intercambios y ofertas", re: /intercambio|oferta/i },
  { id: "premios", emoji: "🎁", nombre: "Premios", re: /premio|prestigio|remuneraci[oó]n|^gyrop/i },
];
const OTROS = { id: "otros" as const, emoji: "📦", nombre: "Otros" };

/** El juego al que pertenece un motivo del registro de Shaulitas. */
export function juegoDe(motivo: string): JuegoId {
  return JUEGOS.find((j) => j.re.test(motivo))?.id ?? "otros";
}

const infoJuego = (id: JuegoId) => JUEGOS.find((j) => j.id === id) ?? OTROS;

export interface NemesisDay {
  /** Partidas de hoy ya terminadas (en las que jugó, o de todos). */
  partidas: number;
  /** Lo ganado (premio menos su apuesta) y lo perdido (su apuesta) en ellas. */
  ganado: number;
  perdido: number;
  /** Apuesta ya puesta en ruletas que aún no terminan. */
  enJuego: number;
}

export interface BetsDay {
  /** Peleas de hoy en las que apostó (ya terminadas). */
  peleas: number;
  /** Ganancia (lo cobrado menos lo apostado) en las que acertó y lo que perdió en las que falló (el seguro devuelve). */
  ganado: number;
  perdido: number;
  /** Apostado en peleas que aún no terminan. */
  enJuego: number;
}

export interface TriviaDay {
  /** Partidas de hoy, las que aun no cuestan XP (null = sin castigo, ninguna cuesta) y las que aun dan XP. */
  runs: number;
  freeLeft: number | null;
  withXpLeft: number;
  correct: number;
  xp: number;
  /** XP que le costaron hoy las partidas de mas. */
  cost: number;
  best: number;
  /** Superadas de cada dificultad (con su emoji). */
  levels: { emoji: string; nombre: string; done: number; total: number; prize: boolean }[];
}

export interface ServerDay {
  spent: number;
  donated: number;
  papuMessages: number;
  botMessages: number;
  /** Papus que ya giraron todas las tiradas posibles de la ruleta hoy. */
  fullRoulette: number;
  /** Papus que gastaron toda su cuota de hoy. */
  noQuota: number;
  /** Quien mas XP gano hoy (sin GyroP). */
  topXp: { userId: string; xp: number } | null;
  /** Minutos en voz de todos los Papus sumados y cuantos Papus entraron. */
  voiceMinutes: number;
  voicePapus: number;
  /** Trivia de hoy: partidas, Papus que jugaron y XP cobrada por partidas de mas (sin trivia, null). */
  trivia: { runs: number; players: number; cost: number; best: { userId: string; streak: number } | null } | null;
  /** Shaulitas (sin tienda, null): ganadas hoy participando por todos y las que hay en los monederos. */
  coins: { hoy: number; monedas: number; ecos: number } | null;
  /** Apuestas de hoy de todos los Papus (sin peleas, todo en 0). */
  bets: BetsDay & { papus: number };
  /** Ruleta de Némesis de hoy, de todos los Papus (los Vocaloids no cuentan). */
  nemesis: NemesisDay & { papus: number };
  /** Shaulitas movidas hoy por juego (todos los Papus) y lo que sigue en juego. */
  juegos: JuegoDia[];
  enJuego: EnJuego;
  /** Juegos de hoy ya terminados. */
  partidas: { peleas: number; raids: number; carreras: number; adivinanzas: number };
  /** Logros conseguidos hoy por todos. */
  logrosHoy: number;
}

export interface DayStatsDeps {
  db: Db;
  quota: Quota;
  levels: LevelService;
  timeZone: string;
  roulette?: RouletteService | null;
  weddings?: WeddingService | null;
  trivia?: TriviaService | null;
  coins?: CoinService | null;
  /** Quienes no cuentan en el top de XP (GyroP). */
  owners: Pick<ReadonlySet<string>, "has">;
}

export class DayStats {
  constructor(private readonly d: DayStatsDeps) {}

  private day(now: Date): string {
    return dayKey(now, this.d.timeZone);
  }

  /** Cuenta un mensaje enviado (de un Papu o de un Vocaloid). */
  countMessage(userId: string, bot: boolean, now = new Date()): void {
    this.d.db
      .prepare("INSERT INTO mensajes_dia (user_id, day, n, bot) VALUES (?, ?, 1, ?) ON CONFLICT(user_id, day) DO UPDATE SET n = n + 1")
      .run(userId, this.day(now), bot ? 1 : 0);
  }

  /** Un minuto en voz de estos Papus (cada latido; den XP o no). */
  countVoiceMinute(userIds: readonly string[], now = new Date()): void {
    const day = this.day(now);
    const st = this.d.db.prepare("INSERT INTO xp_dia (user_id, day, voz_total) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET voz_total = voz_total + 1");
    for (const id of new Set(userIds)) st.run(id, day);
  }

  private triviaOf(userId: string, now: Date): TriviaDay | null {
    const t = this.d.trivia;
    if (!t) return null;
    const at = now.getTime();
    const runs = t.runsToday(userId, at);
    // Las que cuentan para los limites (desde el PC de Adachi Rei del mercado negro, si lo uso hoy).
    const counted = t.runsCounted(userId, at);
    const lim = t.settings.limites;
    const row = this.d.db.prepare("SELECT trivia_castigo AS c FROM xp_dia WHERE user_id = ? AND day = ?").get(userId, this.day(now)) as { c: number } | undefined;
    const progress = t.progress(userId);
    return {
      runs,
      freeLeft: lim.castigo ? Math.max(0, lim.castigo.desdePartida - 1 - counted) : null,
      // Sin límite de XP (23 nov. 2026): siempre le quedan.
      withXpLeft: lim.sinLimite ? Number.MAX_SAFE_INTEGER : Math.max(0, lim.partidasConXp - counted),
      correct: t.correctToday(userId, at),
      xp: t.xpToday(userId, at),
      cost: row?.c ?? 0,
      best: t.best(userId),
      levels: DIFICULTADES.map((l) => ({ emoji: t.settings.dificultades[l].emoji, nombre: t.settings.dificultades[l].nombre, ...progress[l] })),
    };
  }

  private coinsOf(userId: string): PapuDay["coins"] {
    const c = this.d.coins;
    if (!c) return null;
    // Primero se le paga lo que ya ganó hoy participando (como al abrir la tienda).
    c.sync(userId, 2);
    const w = c.wallet(userId);
    return { monedas: w.monedas, ecos: w.ecos, hoy: w.hoy };
  }

  /** Apuestas de las peleas terminadas hoy (y lo que sigue en juego), de un Papu o de todos. */
  private betsOf(now: Date, userId: string | null): BetsDay & { papus: number } {
    const day = this.day(now);
    const who = userId ? " AND a.user_id = ?" : "";
    const args = userId ? [userId] : [];
    // Dos días hacia atrás alcanza para cubrir el día de hoy en cualquier zona; se filtra por día abajo.
    const rows = this.d.db
      .prepare(`SELECT a.pelea, a.user_id, a.cantidad, a.pago, p.terminada_at FROM apuestas a JOIN peleas p ON p.id = a.pelea WHERE p.estado = 'terminada' AND p.terminada_at >= ?${who}`)
      .all(now.getTime() - 2 * 86_400_000, ...args) as { pelea: string; user_id: string; cantidad: number; pago: number; terminada_at: number }[];
    const hoy = rows.filter((r) => dayKey(new Date(r.terminada_at), this.d.timeZone) === day);
    const enJuego = (this.d.db.prepare(`SELECT COALESCE(SUM(a.cantidad), 0) AS n FROM apuestas a JOIN peleas p ON p.id = a.pelea WHERE p.estado IN ('abierta', 'peleando')${who}`).get(...args) as { n: number }).n;
    return {
      peleas: new Set(hoy.map((r) => r.pelea)).size,
      ganado: hoy.reduce((a, r) => a + Math.max(0, r.pago - r.cantidad), 0),
      perdido: hoy.reduce((a, r) => a + Math.max(0, r.cantidad - r.pago), 0),
      enJuego,
      papus: new Set(hoy.map((r) => r.user_id)).size,
    };
  }

  /**
   * Ruleta de Némesis de hoy (§3.12): en cada partida terminada, el que sobrevive gana el premio menos su apuesta y el
   * otro pierde su apuesta. En un desafío de la casa el Vocaloid no cuenta (no pone ni cobra). En juego: lo que ya
   * pagó (el retador al desafiar, el rival al aceptar).
   */
  private nemesisOf(now: Date, userId: string | null): NemesisDay & { papus: number } {
    const day = this.day(now);
    const rows = (
      this.d.db
        .prepare("SELECT retador, rival, apuesta, ganador, premio, casa, juego, datos, terminada_at FROM nemesis WHERE estado = 'terminada' AND terminada_at >= ?")
        .all(now.getTime() - 2 * 86_400_000) as { retador: string; rival: string; apuesta: number; ganador: string | null; premio: number | null; casa: number; juego: string | null; datos: string | null; terminada_at: number }[]
    ).filter((r) => dayKey(new Date(r.terminada_at), this.d.timeZone) === day);
    let partidas = 0;
    let ganado = 0;
    let perdido = 0;
    const papus = new Set<string>();
    for (const r of rows) {
      const lados = (r.casa ? [r.rival] : [r.retador, r.rival]).filter((p) => !userId || p === userId);
      if (!lados.length) continue;
      partidas++;
      for (const p of lados) {
        papus.add(p);
        // Soborno a ciegas (23 nov. 2026): no hay apuesta fija, cuenta lo que pagó cada uno.
        const puso = stakeOf(r, p);
        if (p === r.ganador) ganado += Math.max(0, (r.premio ?? puso) - puso);
        else perdido += puso;
      }
    }
    let enJuego = 0;
    const vivas = this.d.db.prepare("SELECT retador, rival, apuesta, estado, casa, juego, datos FROM nemesis WHERE estado IN ('pendiente', 'jugando')").all() as { retador: string; rival: string; apuesta: number; estado: string; casa: number; juego: string | null; datos: string | null }[];
    for (const r of vivas) {
      if (r.juego === "soborno") {
        enJuego += [r.retador, r.rival].filter((p) => !userId || p === userId).reduce((t, p) => t + stakeOf(r, p), 0);
        continue;
      }
      const pagaron = [...(r.casa ? [] : [r.retador]), ...(r.estado === "jugando" ? [r.rival] : [])];
      enJuego += pagaron.filter((p) => !userId || p === userId).length * r.apuesta;
    }
    return { partidas, ganado, perdido, enJuego, papus: papus.size };
  }

  /** Shaulitas que entraron y salieron hoy por juego (registro `movimientos`), de un Papu o de todos. */
  private juegosOf(now: Date, userId: string | null): JuegoDia[] {
    const day = this.day(now);
    const who = userId ? " AND user_id = ?" : "";
    const rows = (
      this.d.db
        .prepare(`SELECT user_id, cantidad, motivo, at FROM movimientos WHERE bolsillo = 'ganadas' AND at >= ?${who}`)
        .all(now.getTime() - 2 * 86_400_000, ...(userId ? [userId] : [])) as { user_id: string; cantidad: number; motivo: string; at: number }[]
    ).filter((r) => dayKey(new Date(r.at), this.d.timeZone) === day);
    const por = new Map<JuegoId, { ganado: number; gastado: number; papus: Set<string> }>();
    for (const r of rows) {
      const id = juegoDe(r.motivo);
      const j = por.get(id) ?? { ganado: 0, gastado: 0, papus: new Set<string>() };
      if (r.cantidad > 0) j.ganado += r.cantidad;
      else j.gastado -= r.cantidad;
      j.papus.add(r.user_id);
      por.set(id, j);
    }
    return [...JUEGOS.map((j) => j.id), OTROS.id].flatMap((id) => {
      const j = por.get(id);
      return j ? [{ id, ganado: j.ganado, gastado: j.gastado, papus: j.papus.size }] : [];
    });
  }

  /** Lo apostado en peleas, raids, carreras y Némesis que aún no se resuelve. */
  private enJuegoOf(now: Date, userId: string | null): EnJuego {
    const who = (col: string) => (userId ? ` AND ${col} = ?` : "");
    const args = userId ? [userId] : [];
    const sum = (sql: string) => (this.d.db.prepare(sql).get(...args) as { n: number }).n;
    return {
      peleas: this.betsOf(now, userId).enJuego,
      raids: sum(`SELECT COALESCE(SUM(b.cantidad), 0) AS n FROM raid_boletos b JOIN raids r ON r.id = b.raid WHERE r.estado IN ('abierta', 'peleando')${who("b.user_id")}`),
      carreras: sum(`SELECT COALESCE(SUM(b.cantidad), 0) AS n FROM boletos b JOIN carreras c ON c.id = b.carrera WHERE c.estado IN ('abierta', 'corriendo')${who("b.user_id")}`),
      nemesis: this.nemesisOf(now, userId).enJuego,
    };
  }

  /** Objetos de colección (sin regalos) sobre el total que se puede conseguir. */
  private coleccionOf(userId: string): PapuDay["coleccion"] {
    const c = this.d.coins;
    if (!c) return null;
    const valen = c.catalog.filter((o) => !esRegalo(o));
    const tiene = c.owned(userId);
    return { n: valen.filter((o) => tiene.has(o.id)).length, total: valen.length };
  }

  papu(userId: string, now = new Date()): PapuDay {
    const day = this.day(now);
    const sent = this.d.db.prepare("SELECT n FROM mensajes_dia WHERE user_id = ? AND day = ?").get(userId, day) as { n: number } | undefined;
    const xp = this.d.db.prepare("SELECT xp, voz_total FROM xp_dia WHERE user_id = ? AND day = ?").get(userId, day) as { xp: number; voz_total: number } | undefined;
    const q = this.d.quota;
    const donated = q.donated(userId, now);
    const w = this.d.weddings;
    const t = now.getTime();
    const snap = this.d.levels.snapshot(userId);
    const mine = w?.weddingOf(userId, t) ?? null;
    const blocked: PapuDay["blocked"] = [];
    if (w) {
      const taken = new Map(w.weddings(t).filter((x) => x.userId !== userId).map((x) => [x.bot, x]));
      for (const bot of Object.keys(w.settings.chicas) as BrideId[]) {
        if (taken.has(bot)) blocked.push({ bot, why: "casada" });
        else if (w.repeats(userId, bot, t)) blocked.push({ bot, why: "repite" });
      }
    }
    return {
      messages: sent?.n ?? 0,
      xp: xp?.xp ?? 0,
      spent: q.spent(userId, now),
      donated,
      left: q.remaining(userId, now),
      limit: q.limitFor(userId, now) + q.extra(userId, now) + q.donatedLeft(userId, now),
      married: mine ? { bot: mine.bot, until: mine.endsAt } : null,
      blocked,
      voiceMin: xp?.voz_total ?? 0,
      trivia: this.triviaOf(userId, now),
      coins: this.coinsOf(userId),
      bets: (({ papus: _, ...b }) => b)(this.betsOf(now, userId)),
      nemesis: (({ papus: _, ...n }) => n)(this.nemesisOf(now, userId)),
      nivel: { level: snap.level, prestige: snap.prestige, xpTotal: snap.xp, position: snap.position, factor: this.d.levels.factorHoy(userId, t) },
      logros: (this.d.db.prepare("SELECT COUNT(*) AS n FROM logros WHERE user_id = ?").get(userId) as { n: number }).n,
      coleccion: this.coleccionOf(userId),
      juegos: this.juegosOf(now, userId),
      enJuego: this.enJuegoOf(now, userId),
    };
  }

  /** Cuántas filas de la consulta (que recibe el desde y devuelve `at`) caen hoy. */
  private contarHoy(now: Date, sql: string): number {
    const day = this.day(now);
    return (this.d.db.prepare(sql).all(now.getTime() - 2 * 86_400_000) as { at: number }[]).filter((r) => dayKey(new Date(r.at), this.d.timeZone) === day).length;
  }

  private partidasHoy(now: Date): ServerDay["partidas"] {
    return {
      peleas: this.contarHoy(now, "SELECT terminada_at AS at FROM peleas WHERE estado = 'terminada' AND terminada_at >= ?"),
      raids: this.contarHoy(now, "SELECT terminada_at AS at FROM raids WHERE estado = 'terminada' AND terminada_at >= ?"),
      carreras: this.contarHoy(now, "SELECT terminada_at AS at FROM carreras WHERE estado = 'terminada' AND terminada_at >= ?"),
      adivinanzas: this.contarHoy(now, "SELECT cerrada_at AS at FROM adivinanzas WHERE cerrada_at >= ?"),
    };
  }

  server(now = new Date()): ServerDay {
    const day = this.day(now);
    const db = this.d.db;
    const quota = db.prepare("SELECT COALESCE(SUM(used - donadas + gastadas_rec), 0) AS spent, COALESCE(SUM(donadas), 0) AS donated FROM quota_usage WHERE day = ?").get(day) as { spent: number; donated: number };
    const msgs = db.prepare("SELECT COALESCE(SUM(CASE WHEN bot = 0 THEN n END), 0) AS papus, COALESCE(SUM(CASE WHEN bot = 1 THEN n END), 0) AS bots FROM mensajes_dia WHERE day = ?").get(day) as { papus: number; bots: number };
    let fullRoulette = 0;
    if (this.d.roulette) {
      const spins = missions(this.d.roulette.settings, { vozMin: 0, mensajes: 0, subio: false, castigo: false }).length;
      fullRoulette = (db.prepare("SELECT COUNT(*) AS n FROM (SELECT user_id FROM ruleta WHERE day = ? GROUP BY user_id HAVING COUNT(*) >= ?)").get(day, spins) as { n: number }).n;
    }
    const users = db.prepare("SELECT user_id FROM quota_usage WHERE day = ? AND used > 0").all(day) as { user_id: string }[];
    const noQuota = users.filter((u) => this.d.quota.remaining(u.user_id, now) <= 0).length;
    const voice = db.prepare("SELECT COALESCE(SUM(voz_total), 0) AS min, COUNT(CASE WHEN voz_total > 0 THEN 1 END) AS papus FROM xp_dia WHERE day = ?").get(day) as { min: number; papus: number };
    let trivia: ServerDay["trivia"] = null;
    if (this.d.trivia) {
      const r = db.prepare("SELECT COUNT(*) AS runs, COUNT(DISTINCT user_id) AS players FROM trivia_partidas WHERE day = ?").get(day) as { runs: number; players: number };
      const cost = (db.prepare("SELECT COALESCE(SUM(trivia_castigo), 0) AS c FROM xp_dia WHERE day = ?").get(day) as { c: number }).c;
      const best = db.prepare("SELECT user_id, racha FROM trivia_partidas WHERE day = ? AND racha > 0 ORDER BY racha DESC, at LIMIT 1").get(day) as { user_id: string; racha: number } | undefined;
      trivia = { runs: r.runs, players: r.players, cost, best: best ? { userId: best.user_id, streak: best.racha } : null };
    }
    const top = (db.prepare("SELECT user_id, xp FROM xp_dia WHERE day = ? AND xp > 0 ORDER BY xp DESC").all(day) as { user_id: string; xp: number }[]).find((r) => !this.d.owners.has(r.user_id));
    return {
      spent: quota.spent,
      donated: quota.donated,
      papuMessages: msgs.papus,
      botMessages: msgs.bots,
      fullRoulette,
      noQuota,
      topXp: top ? { userId: top.user_id, xp: top.xp } : null,
      voiceMinutes: voice.min,
      voicePapus: voice.papus,
      trivia,
      bets: this.betsOf(now, null),
      nemesis: this.nemesisOf(now, null),
      juegos: this.juegosOf(now, null),
      enJuego: this.enJuegoOf(now, null),
      partidas: this.partidasHoy(now),
      logrosHoy: this.contarHoy(now, "SELECT at FROM logros WHERE at >= ?"),
      coins: this.d.coins
        ? {
            hoy: (db.prepare("SELECT COALESCE(SUM(ganadas), 0) AS n FROM monedas_dia WHERE day = ?").get(day) as { n: number }).n,
            ...(db.prepare("SELECT COALESCE(SUM(ganadas), 0) AS monedas, COALESCE(SUM(ecos), 0) AS ecos FROM monedero").get() as { monedas: number; ecos: number }),
          }
        : null,
    };
  }
}

const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);

/** Lo que Mango le contesta a un Papu. `names` = nombre de cada Vocaloid. */
export function papuText(s: PapuDay, names: Partial<Record<BrideId, string>>): string {
  const name = (b: BrideId) => names[b] ?? b;
  const cuota = Number.isFinite(s.left)
    ? `💌 Cuota: gastaste **${s.spent}**${s.donated ? ` y donaste **${s.donated}**` : ""} · te ${s.left === 1 ? "queda **1**" : `quedan **${s.left}**`} de ${s.limit}`
    : `💌 Cuota: gastaste **${s.spent}** (sin límite)`;
  let bodas: string;
  if (s.married) bodas = `💍 Estás casado con **${name(s.married.bot)}** hasta <t:${Math.floor(s.married.until / 1000)}:t>: hasta entonces no te puedes casar con nadie más`;
  else if (!s.blocked.length) bodas = "💍 Te puedes casar con cualquier Vocaloid ahora mismo";
  else {
    const casadas = s.blocked.filter((b) => b.why === "casada").map((b) => name(b.bot));
    const repite = s.blocked.filter((b) => b.why === "repite").map((b) => name(b.bot));
    bodas = [
      "💍 No te puedes casar con:",
      casadas.length ? `${casadas.join(", ")} (ya se casaron con otro Papu)` : "",
      repite.length ? `${repite.join(", ")} (te casaste hace poco)` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  const n = s.nivel;
  return [
    "Ya ve, tus números de hoy:",
    `🏆 Nivel **${n.level}**${n.prestige ? ` · ${"⭐".repeat(Math.min(n.prestige, 5))}${n.prestige > 5 ? ` (${n.prestige})` : ""} prestigio` : ""} · **${fmt(n.xpTotal)}** XP en total · puesto **#${fmt(n.position)}**`,
    `💬 Mensajes enviados: **${fmt(s.messages)}**`,
    `⭐ XP ganada hoy: **${fmt(s.xp)}**${n.factor < 1 ? ` · ahora rinde **×${n.factor}** (tramos del día)` : ""}`,
    `🎙️ En voz: **${minutes(s.voiceMin)}**`,
    cuota,
    ...(s.coins
      ? [`🪙 Shaulitas: **${fmt(s.coins.monedas)}**${s.coins.ecos ? ` · **${fmt(s.coins.ecos)}** Ecos` : ""} · hoy ganaste **${fmt(s.coins.hoy)}** participando`]
      : []),
    ...juegosLines(s.juegos, s.enJuego, "tu"),
    `🏅 Logros: **${fmt(s.logros)}**${s.coleccion ? ` · 🗂️ Colección: **${fmt(s.coleccion.n)}/${fmt(s.coleccion.total)}**` : ""}`,
    bodas,
    ...(s.trivia ? triviaLines(s.trivia) : []),
  ].join("\n");
}

/** Shaulitas que se movieron hoy en cada juego y lo que sigue en juego (nada si no hubo movimiento). */
function juegosLines(juegos: JuegoDia[], enJuego: EnJuego, quien: "tu" | "todos"): string[] {
  // La participación ya sale en su línea; aquí solo si hubo algo más que eso.
  const lista = juegos.filter((j) => j.id !== "actividad" || j.gastado > 0);
  const out: string[] = [];
  if (lista.length) {
    out.push(quien === "tu" ? "📒 Shaulitas de hoy por juego:" : "📒 Shaulitas de hoy por juego (todos los Papus):");
    for (const j of lista) {
      const info = infoJuego(j.id);
      const neto = j.ganado - j.gastado;
      const partes = [j.ganado ? `+${fmt(j.ganado)}` : "", j.gastado ? `−${fmt(j.gastado)}` : ""].filter(Boolean).join(" / ");
      const total = j.ganado && j.gastado ? ` → **${neto >= 0 ? "+" : "−"}${fmt(Math.abs(neto))}**` : "";
      out.push(`> ${info.emoji} ${info.nombre}: ${partes}${total}${quien === "todos" ? ` · ${j.papus} ${j.papus === 1 ? "Papu" : "Papus"}` : ""}`);
    }
    const ganado = lista.reduce((a, j) => a + j.ganado, 0);
    const gastado = lista.reduce((a, j) => a + j.gastado, 0);
    const neto = ganado - gastado;
    out.push(`> **Balance: ${neto >= 0 ? "+" : "−"}${fmt(Math.abs(neto))}**`);
  }
  const vivo = (
    [
      ["⚔️ peleas", enJuego.peleas],
      ["👹 raid", enJuego.raids],
      ["🏇 carreras", enJuego.carreras],
      ["🔫 Némesis", enJuego.nemesis],
    ] as const
  ).filter(([, v]) => v > 0);
  if (vivo.length) out.push(`⏳ En juego ahora: ${vivo.map(([k, v]) => `${k} **${fmt(v)}**`).join(" · ")}`);
  return out;
}

/** "45 min" o "2 h 5 min". */
function minutes(n: number): string {
  return n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}`;
}

function triviaLines(t: TriviaDay): string[] {
  const today = t.runs
    ? `🧠 Trivia hoy: **${t.runs}** ${t.runs === 1 ? "partida" : "partidas"} · **${fmt(t.correct)}** aciertos · +${fmt(t.xp)} XP${t.cost ? ` · −${fmt(t.cost)} XP por jugar de más` : ""}`
    : "🧠 Trivia hoy: no has jugado";
  const left = t.freeLeft === null
    ? t.withXpLeft === Number.MAX_SAFE_INTEGER ? "todas dan XP, sin límite 🎉" : t.withXpLeft > 0 ? `te ${t.withXpLeft === 1 ? "queda **1** partida" : `quedan **${t.withXpLeft}** partidas`} con XP` : "ya no te quedan partidas con XP: las que sigas jugando van por la racha"
    : t.freeLeft > 0 ? `te ${t.freeLeft === 1 ? "queda **1** partida gratis" : `quedan **${t.freeLeft}** partidas gratis`}${t.withXpLeft ? ` (${t.withXpLeft} con XP)` : ""}` : "ya no te quedan partidas gratis: las que sigas jugando te quitan XP";
  const levels = t.levels.map((l) => `${l.emoji} ${fmt(l.done)}/${fmt(l.total)}${l.prize ? " ✅" : ""}`).join(" · ");
  return [`${today} · ${left}`, `📚 Superadas: ${levels} · mejor racha: **${t.best}**`];
}

/** Lo que Mango le contesta a GyroP. */
export function serverText(s: ServerDay): string {
  return [
    "Totales de hoy, patrón (hora de Chile):",
    `💌 Cuotas gastadas: **${fmt(s.spent)}**${s.donated ? ` (+${fmt(s.donated)} donadas)` : ""}`,
    `💬 Mensajes de Papus: **${fmt(s.papuMessages)}** · de Vocaloids: **${fmt(s.botMessages)}**`,
    `🎰 Papus que ya giraron toda su ruleta: **${s.fullRoulette}**`,
    `🪫 Papus sin cuota: **${s.noQuota}**`,
    `🏆 Más XP hoy: ${s.topXp ? `<@${s.topXp.userId}> (**${fmt(s.topXp.xp)}** XP)` : "nadie todavía"}`,
    `🎙️ Minutos en voz: **${fmt(s.voiceMinutes)}** (${s.voicePapus} ${s.voicePapus === 1 ? "Papu" : "Papus"})`,
    `🎮 Terminadas hoy: **${s.partidas.peleas}** peleas · **${s.partidas.raids}** raids · **${s.partidas.carreras}** carreras · **${s.partidas.adivinanzas}** adivinanzas · 🏅 **${s.logrosHoy}** logros`,
    ...juegosLines(s.juegos, s.enJuego, "todos"),
    ...(s.coins
      ? [`🪙 Shaulitas ganadas hoy participando: **${fmt(s.coins.hoy)}** · en los monederos: **${fmt(s.coins.monedas)}** Shaulitas y **${fmt(s.coins.ecos)}** Ecos`]
      : []),
    ...(s.trivia
      ? [`🧠 Trivia: **${fmt(s.trivia.runs)}** partidas de ${s.trivia.players} ${s.trivia.players === 1 ? "Papu" : "Papus"}${s.trivia.cost ? ` · −${fmt(s.trivia.cost)} XP cobrada por jugar de más` : ""}${s.trivia.best ? ` · mejor racha: <@${s.trivia.best.userId}> (${s.trivia.best.streak})` : ""}`]
      : []),
  ].join("\n");
}

/** Lo que puso un Papu en una partida de Némesis: la apuesta, o en el soborno a ciegas lo que se le cobró. */
function stakeOf(r: { retador: string; apuesta: number; juego: string | null; datos: string | null }, papu: string): number {
  if (r.juego !== "soborno") return r.apuesta;
  const c = (r.datos ? (JSON.parse(r.datos) as { cobrado?: [number, number] }).cobrado : undefined) ?? [0, 0];
  return c[papu === r.retador ? 0 : 1];
}
