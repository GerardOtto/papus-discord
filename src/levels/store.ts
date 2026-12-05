// Niveles guardados en SQLite (tablas niveles y xp_dia, migraciones 3 y 6).
import { transaction, type Db } from "../db/database";

export interface LevelRecord {
  userId: string;
  /** XP del prestigio actual (vuelve a 0 al prestigiar). */
  xp: number;
  prestige: number;
  /** Ya estaba en el servidor al lanzar los niveles: piso de cuota de transicion. */
  veteran: boolean;
  /** Quiere el nivel en el apodo ("karin ✦57"). */
  nick: boolean;
  /** Su nombre sin la etiqueta de nivel (para devolverlo al quitarla). */
  nickBase: string | null;
  card: CardPrefs;
}

export interface CardPrefs {
  /** Frase propia de la tarjeta (revisada con las reglas de Neru). */
  frase: string | null;
  /** Color de acento "#RRGGBB". */
  color: string | null;
  /** "bot:<id>" (banner de un Vocaloid), "propia" (imagen aprobada por GyroP) o null (degradado). */
  fondo: string | null;
  /** "derecha" = avatar a la derecha y datos a la izquierda; null = como siempre (izquierda). */
  lado: string | null;
}

interface Row {
  user_id: string;
  xp: number;
  prestigio: number;
  veterano: number;
  apodo: number;
  apodo_base: string | null;
  frase: string | null;
  color: string | null;
  fondo: string | null;
  lado: string | null;
}

const toRecord = (r: Row): LevelRecord => ({
  userId: r.user_id,
  xp: r.xp,
  prestige: r.prestigio,
  veteran: !!r.veterano,
  nick: !!r.apodo,
  nickBase: r.apodo_base,
  card: { frase: r.frase, color: r.color, fondo: r.fondo, lado: r.lado ?? null },
});

export class LevelStore {
  constructor(private readonly db: Db) {}

  get(userId: string): LevelRecord {
    const row = this.db.prepare("SELECT * FROM niveles WHERE user_id = ?").get(userId) as Row | undefined;
    return row ? toRecord(row) : { userId, xp: 0, prestige: 0, veteran: false, nick: false, nickBase: null, card: { frase: null, color: null, fondo: null, lado: null } };
  }

  private ensure(userId: string): void {
    this.db.prepare("INSERT INTO niveles (user_id) VALUES (?) ON CONFLICT(user_id) DO NOTHING").run(userId);
  }

  /**
   * Suma XP (y la anota en el dia, para poder quitarla con un strike). `bruta` = lo que suma a la XP bruta del dia
   * (rendimiento decreciente). Devuelve la XP antes y despues.
   */
  add(userId: string, amount: number, day: string, bruta = 0): { before: number; after: number } {
    return transaction(this.db, () => {
      const before = this.get(userId).xp;
      if (bruta > 0) {
        this.db
          .prepare("INSERT INTO xp_dia (user_id, day, xp_bruta) VALUES (?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET xp_bruta = xp_bruta + excluded.xp_bruta")
          .run(userId, day, bruta);
      }
      if (amount <= 0) return { before, after: before };
      this.ensure(userId);
      this.db.prepare("UPDATE niveles SET xp = xp + ? WHERE user_id = ?").run(amount, userId);
      this.db
        .prepare("INSERT INTO xp_dia (user_id, day, xp) VALUES (?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET xp = xp + excluded.xp")
        .run(userId, day, amount);
      return { before, after: before + amount };
    });
  }

  /** XP bruta del dia (antes del rendimiento decreciente y de la membresia). */
  bruta(userId: string, day: string): number {
    return (this.db.prepare("SELECT xp_bruta FROM xp_dia WHERE user_id = ? AND day = ?").get(userId, day) as { xp_bruta: number } | undefined)?.xp_bruta ?? 0;
  }

  /** Dias con XP entre `desde` y `hasta` (incluidos). */
  daysBetween(desde: string, hasta: string): string[] {
    return (this.db.prepare("SELECT DISTINCT day FROM xp_dia WHERE day >= ? AND day <= ? ORDER BY day").all(desde, hasta) as { day: string }[]).map((r) => r.day);
  }

  /** Papus con XP ese dia (para recalcular el rendimiento). */
  dayRows(day: string): { userId: string; xp: number; bruta: number; trivia: number }[] {
    return this.db.prepare("SELECT user_id AS userId, xp, xp_bruta AS bruta, trivia FROM xp_dia WHERE day = ? AND xp > 0").all(day) as {
      userId: string;
      xp: number;
      bruta: number;
      trivia: number;
    }[];
  }

  /**
   * Recalculo del rendimiento de un dia ya ganado: baja la XP del Papu en `quitar` (sin bajar de 0) y deja el dia con
   * `xp` (la trivia en proporcion) y `bruta`.
   */
  rebajarDia(userId: string, day: string, quitar: number, xp: number, bruta: number, trivia: number): { before: number; after: number } {
    return transaction(this.db, () => {
      const before = this.get(userId).xp;
      const after = Math.max(0, before - Math.max(0, quitar));
      this.db.prepare("UPDATE niveles SET xp = ? WHERE user_id = ?").run(after, userId);
      this.db.prepare("UPDATE xp_dia SET xp = ?, xp_bruta = ?, trivia = ? WHERE user_id = ? AND day = ?").run(xp, bruta, trivia, userId, day);
      return { before, after };
    });
  }

  /**
   * Quita XP por las partidas de trivia de mas (config/trivia.json limites.castigo), sin bajar de 0 en su prestigio.
   * La XP del dia baja lo mismo (sin quedar negativa) y el costo queda en trivia_castigo. Devuelve la XP antes y despues.
   */
  subtract(userId: string, amount: number, day: string): { before: number; after: number } {
    return transaction(this.db, () => {
      const before = this.get(userId).xp;
      if (amount <= 0 || before <= 0) return { before, after: before };
      const after = Math.max(0, before - amount);
      this.db.prepare("UPDATE niveles SET xp = ? WHERE user_id = ?").run(after, userId);
      this.db
        .prepare("INSERT INTO xp_dia (user_id, day, trivia_castigo) VALUES (?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET xp = MAX(0, xp - excluded.trivia_castigo), trivia_castigo = trivia_castigo + excluded.trivia_castigo")
        .run(userId, day, before - after);
      return { before, after };
    });
  }

  /** Anota un minuto con XP de voz si le quedan del dia (tope `max`). Devuelve si lo anoto. */
  takeVoiceMinute(userId: string, day: string, max: number): boolean {
    const row = this.db.prepare("SELECT voz_min FROM xp_dia WHERE user_id = ? AND day = ?").get(userId, day) as { voz_min: number } | undefined;
    if ((row?.voz_min ?? 0) >= max) return false;
    this.db
      .prepare("INSERT INTO xp_dia (user_id, day, voz_min) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET voz_min = voz_min + 1")
      .run(userId, day);
    return true;
  }

  /** Un mensaje que dio XP (mision de la ruleta). */
  countMessage(userId: string, day: string): void {
    this.db.prepare("INSERT INTO xp_dia (user_id, day, mensajes) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET mensajes = mensajes + 1").run(userId, day);
  }

  /** Subio de nivel ese dia (mision de la ruleta). */
  markLevelUp(userId: string, day: string): void {
    this.db.prepare("INSERT INTO xp_dia (user_id, day, subio) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET subio = 1").run(userId, day);
  }

  /** Primer día con actividad registrada (xp_dia), o null. No cambia si sale y vuelve a entrar al servidor. */
  primerDia(userId: string): string | null {
    return (this.db.prepare("SELECT MIN(day) AS d FROM xp_dia WHERE user_id = ?").get(userId) as { d: string | null } | undefined)?.d ?? null;
  }

  /** Lo que hizo un Papu ese dia (misiones de la ruleta). */
  dayStats(userId: string, day: string): { vozMin: number; mensajes: number; subio: boolean; castigo: boolean } {
    const r = this.db.prepare("SELECT voz_min, mensajes, subio, castigo FROM xp_dia WHERE user_id = ? AND day = ?").get(userId, day) as
      | { voz_min: number; mensajes: number; subio: number; castigo: number }
      | undefined;
    return { vozMin: r?.voz_min ?? 0, mensajes: r?.mensajes ?? 0, subio: !!r?.subio, castigo: !!r?.castigo };
  }

  /** Quita la XP ganada ese dia (strike de Neru) y lo marca (bloquea la ruleta). Devuelve la XP antes y despues. */
  removeDay(userId: string, day: string): { before: number; after: number } {
    return transaction(this.db, () => {
      this.db.prepare("INSERT INTO xp_dia (user_id, day, castigo) VALUES (?, ?, 1) ON CONFLICT(user_id, day) DO UPDATE SET castigo = 1").run(userId, day);
      const before = this.get(userId).xp;
      const row = this.db.prepare("SELECT xp FROM xp_dia WHERE user_id = ? AND day = ?").get(userId, day) as { xp: number } | undefined;
      if (!row?.xp) return { before, after: before };
      const after = Math.max(0, before - row.xp);
      this.db.prepare("UPDATE niveles SET xp = ? WHERE user_id = ?").run(after, userId);
      this.db.prepare("UPDATE xp_dia SET xp = 0 WHERE user_id = ? AND day = ?").run(userId, day);
      return { before, after };
    });
  }

  /** Perdon de GyroP: devuelve `xp` a ese dia y le quita la marca de castigo (vuelve la ruleta y las monedas del dia). */
  restoreDay(userId: string, day: string, xp: number): void {
    transaction(this.db, () => {
      this.ensure(userId);
      this.db.prepare("UPDATE niveles SET xp = xp + ? WHERE user_id = ?").run(Math.max(0, xp), userId);
      this.db
        .prepare("INSERT INTO xp_dia (user_id, day, xp) VALUES (?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET xp = xp + excluded.xp, castigo = 0")
        .run(userId, day, Math.max(0, xp));
    });
  }

  /**
   * Intercambio (src/intercambios/): pasa XP de un Papu a otro sin anotarla en el dia (no cuenta como actividad: no
   * da monedas ni misiones, y un machetazo no la quita). Devuelve la XP antes y despues de cada uno, o null si no le alcanza.
   */
  moveXp(fromId: string, toId: string, amount: number): { from: { before: number; after: number }; to: { before: number; after: number } } | null {
    return transaction(this.db, () => {
      const fb = this.get(fromId).xp;
      const tb = this.get(toId).xp;
      if (amount <= 0 || fb < amount) return null;
      this.ensure(toId);
      this.db.prepare("UPDATE niveles SET xp = xp - ? WHERE user_id = ?").run(amount, fromId);
      this.db.prepare("UPDATE niveles SET xp = xp + ? WHERE user_id = ?").run(amount, toId);
      return { from: { before: fb, after: fb - amount }, to: { before: tb, after: tb + amount } };
    });
  }

  /** Sube la XP hasta `xp` si tenia menos (Papus de honor: empiezan en su nivel). */
  raiseTo(userId: string, xp: number): { before: number; after: number } {
    const before = this.get(userId).xp;
    if (before >= xp) return { before, after: before };
    this.ensure(userId);
    this.db.prepare("UPDATE niveles SET xp = ? WHERE user_id = ?").run(xp, userId);
    return { before, after: xp };
  }

  /** Los que tienen prestigio (para la conversión a la curva continua). */
  prestigiados(): { userId: string; xp: number; prestige: number }[] {
    return this.db.prepare("SELECT user_id AS userId, xp, prestigio AS prestige FROM niveles WHERE prestigio > 0").all() as { userId: string; xp: number; prestige: number }[];
  }

  /** Fija la XP (solo la conversión de la curva continua). */
  setXp(userId: string, xp: number): void {
    this.db.prepare("UPDATE niveles SET xp = ? WHERE user_id = ?").run(xp, userId);
  }

  /** Del maximo al nivel 1 con una estrella mas. Devuelve las estrellas. */
  prestige(userId: string): number {
    this.ensure(userId);
    this.db.prepare("UPDATE niveles SET xp = 0, prestigio = prestigio + 1 WHERE user_id = ?").run(userId);
    return this.get(userId).prestige;
  }

  setNick(userId: string, on: boolean, base: string | null): void {
    this.ensure(userId);
    this.db.prepare("UPDATE niveles SET apodo = ?, apodo_base = ? WHERE user_id = ?").run(on ? 1 : 0, base, userId);
  }

  setCard(userId: string, patch: Partial<CardPrefs>): void {
    this.ensure(userId);
    for (const [k, v] of Object.entries(patch) as [keyof CardPrefs, string | null][]) {
      this.db.prepare(`UPDATE niveles SET ${k} = ? WHERE user_id = ?`).run(v, userId);
    }
  }

  /** Puesto en el servidor (1 = el mas alto): primero las estrellas, despues la XP. */
  position(userId: string): number {
    const me = this.get(userId);
    const row = this.db
      .prepare("SELECT COUNT(*) AS n FROM niveles WHERE prestigio > ? OR (prestigio = ? AND xp > ?)")
      .get(me.prestige, me.prestige, me.xp) as { n: number };
    return row.n + 1;
  }

  /** Todos, del puesto mas alto al mas bajo (estrellas y despues XP), para el ranking. */
  ranked(): LevelRecord[] {
    return (this.db.prepare("SELECT * FROM niveles ORDER BY prestigio DESC, xp DESC, user_id").all() as unknown as Row[]).map(toRecord);
  }

  /** Papus que quieren el nivel en el apodo. */
  withNick(): LevelRecord[] {
    return (this.db.prepare("SELECT * FROM niveles WHERE apodo = 1").all() as unknown as Row[]).map(toRecord);
  }

  /**
   * Calculo inicial con el historial (npm run niveles): fija la XP de cada Papu y marca como veteranos a todos los
   * miembros de ahora (piso de cuota de transicion). No toca prestigios, apodos ni tarjetas.
   */
  importInitial(xp: Map<string, number>, members: string[]): void {
    transaction(this.db, () => {
      for (const id of new Set([...xp.keys(), ...members])) this.ensure(id);
      for (const [id, n] of xp) this.db.prepare("UPDATE niveles SET xp = ? WHERE user_id = ?").run(n, id);
      for (const id of members) this.db.prepare("UPDATE niveles SET veterano = 1 WHERE user_id = ?").run(id);
    });
  }

  /** Borra el detalle por dia viejo (mantenimiento): solo sirve para los strikes de hoy. */
  prune(beforeDay: string): void {
    this.db.prepare("DELETE FROM xp_dia WHERE day < ?").run(beforeDay);
  }
}
