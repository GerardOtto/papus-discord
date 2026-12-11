// Niveles por participacion (PLAN §niveles): XP por mensaje (por largo, con espera y sin repetidos), doble con un
// Vocaloid que contesta, por minuto en voz con otros Papus y multiplicada en eventos. El nivel fija la cuota con los
// bots (regla 1: nada de pago la cambia) y en el nivel de honor da el rol 🏅 Papu de honor, que nunca se pierde.
import type { BodaPort } from "../bodas/beneficios";
import { kvDelete, kvGet, kvSet, type Db } from "../db/database";
import { dayKey } from "../time";
import {
  levelFor,
  messageXp,
  multiplierAt,
  passGate,
  progress,
  quotaWithTransition,
  rankFor,
  voiceXp,
  xpToReach,
  xpConRendimiento,
  factorRendimiento,
  xpCurvaContinua,
  xpTramo,
  releaseWindows,
  type GateState,
  type LevelSettings,
  type Release,
  type XpWindow,
} from "./rules";
import { LevelStore } from "./store";

const EVENT_KEY = "niveles:evento";
/** Recalculo del rendimiento del 23 nov. 2026: XP de hoy antes del parche (se toma al arrancar y se rebaja al conectar). */
const RECALCULO_KEY = "niveles:rendimiento-recalculo";
/** Primer día que se recalcula: el de la trivia sin límite (config/trivia.json limites.sinLimite). */
const RECALCULO_DESDE = "2026-11-23";

/** Lo que cambio al sumar o quitar XP; la app lo usa para el apodo, el rol de honor y los avisos de Teto. */
export interface LevelChange {
  userId: string;
  from: number;
  to: number;
  prestige: number;
  /** Rango nuevo al subir (nombre), o null. */
  rankUp: string | null;
  /** Cruzo el nivel de honor al subir. */
  honor: boolean;
  /** Llego al nivel maximo. */
  max: boolean;
}

/** Un Papu en el ranking (/ranking): su puesto entre los que siguen en el servidor. */
export interface Standing {
  userId: string;
  position: number;
  level: number;
  prestige: number;
  into: number;
  needed: number;
  rank: { index: number; nombre: string; estilo: number };
}

export interface ManualEvent {
  multiplicador: number;
  hasta: number;
}

export interface LevelServiceDeps {
  db: Db;
  settings: LevelSettings;
  timeZone: string;
  /**
   * Fuera del ranking (GyroP). Desde el 22 oct. 2026 sube de nivel como todos, solo para ver cómo avanza (decisión de
   * GyroP): no le quita puestos a los Papus ni le da beneficios (ya los tiene todos).
   */
  unranked?: (userId: string) => boolean;
  /** Con 2 o mas machetazos de Neru no gana XP de ninguna forma (src/moderation/strikes.ts). */
  xpBlocked?: (userId: string, at: number) => boolean;
}

export class LevelService {
  readonly store: LevelStore;
  private readonly gates = new Map<string, GateState>();
  /** Videos del calendario (titulo y hora de salida): XP multiplicada en su estreno. */
  private releases: Release[] = [];
  /** Estrenos anunciados con /estreno de Miku (worker): XP multiplicada desde el anuncio. */
  private launched: { title: string; at: number }[] = [];
  /** Despues de sumar XP (src/coins/: pone al dia las Shaulitas del dia). */
  afterAward?: (userId: string, day: string) => void;
  /** Cuantas veces vale la XP de un mensaje que contesta un Vocaloid (Luna de IA del mercado negro: 3; sin ella, 1). */
  quotaBoost?: (userId: string, at: number) => number;
  /**
   * Multiplicador de XP de su membresía de Ko-fi (config/membresias.json, PLAN §2; decisión de GyroP del 13 nov. 2026):
   * se aplica a toda la XP que gana (no a la de los intercambios). Sin membresía, 1.
   */
  membershipBoost?: (userId: string) => number;
  /** Beneficios de boda (1 dic. 2026): IA +10 % de XP por participar y Ruko +25 % de XP de voz. */
  boda?: BodaPort;

  constructor(private readonly d: LevelServiceDeps) {
    this.store = new LevelStore(d.db);
    this.convertirCurvaContinua();
    this.prepararRecalculo();
  }

  /**
   * Una sola vez (parche del rendimiento, 23 nov. 2026): al arrancar se guarda la XP que llevaba cada Papu cada día
   * desde RECALCULO_DESDE (el día que la trivia quedó sin límite) hasta hoy, y se cuenta como XP bruta de ese día (así
   * lo que gane antes del recalculo ya va con el factor que le toca). El recalculo de verdad espera a conectar con
   * Discord (recalcularRendimiento), porque necesita su membresía.
   */
  private prepararRecalculo(): void {
    if (!this.d.settings.rendimientoDiario?.tramos.length || kvGet(this.d.db, RECALCULO_KEY)) return;
    const hoy = dayKey(new Date(), this.d.timeZone);
    const dias: Record<string, Record<string, number>> = {};
    for (const day of this.store.daysBetween(RECALCULO_DESDE, hoy)) {
      const xp: Record<string, number> = {};
      for (const r of this.store.dayRows(day)) {
        if (r.bruta > 0) continue;
        xp[r.userId] = r.xp;
        this.d.db.prepare("UPDATE xp_dia SET xp_bruta = ? WHERE user_id = ? AND day = ?").run(r.xp, r.userId, day);
      }
      dias[day] = xp;
    }
    kvSet(this.d.db, RECALCULO_KEY, JSON.stringify({ dias, hecho: false }));
  }

  /**
   * Rebaja la XP que se ganó antes del parche a lo que habría dado con el rendimiento decreciente (pedido de GyroP,
   * 23 nov. 2026: «que los niveles que subieron hoy bajen al nuevo control»). La membresía se respeta: se saca de la XP,
   * se aplica el rendimiento y se vuelve a multiplicar. Corre una sola vez; devuelve los cambios de nivel (uno por Papu)
   * y los niveles que subió cada Papu desde el inicio de RECALCULO_DESDE hasta el parche (remuneración de GyroP: 10
   * Shaulitas por nivel, la paga la app).
   */
  recalcularRendimiento(): { changes: LevelChange[]; subidos: Record<string, number> } {
    const raw = kvGet(this.d.db, RECALCULO_KEY);
    if (!raw) return { changes: [], subidos: {} };
    const plan = JSON.parse(raw) as { dias: Record<string, Record<string, number>>; hecho: boolean };
    if (plan.hecho) return { changes: [], subidos: {} };
    const inicio = new Map<string, number>();
    const ganada = new Map<string, number>();
    for (const xps of Object.values(plan.dias)) for (const [id, xp] of Object.entries(xps)) ganada.set(id, (ganada.get(id) ?? 0) + xp);
    const resumen: Record<string, { antes: number; despues: number }> = {};
    for (const [day, xps] of Object.entries(plan.dias)) {
      const rows = new Map(this.store.dayRows(day).map((r) => [r.userId, r]));
      for (const [userId, xpPre] of Object.entries(xps)) {
        const row = rows.get(userId);
        if (!row) continue;
        const boost = Math.max(1, this.membershipBoost?.(userId) ?? 1);
        const brutaPre = Math.round(xpPre / boost);
        const quitar = xpPre - Math.min(xpPre, Math.round(xpConRendimiento(this.d.settings, brutaPre) * boost));
        // Lo ganado entre el arranque y ahora ya se contó como bruta encima de xpPre: se corrige a la bruta real.
        const bruta = brutaPre + Math.max(0, row.bruta - xpPre);
        const xpDia = Math.max(0, row.xp - quitar);
        const trivia = row.xp > 0 ? Math.round(row.trivia * (xpDia / row.xp)) : 0;
        const { before, after } = this.store.rebajarDia(userId, day, quitar, xpDia, bruta, trivia);
        if (!inicio.has(userId)) inicio.set(userId, before);
        resumen[userId] = { antes: inicio.get(userId)!, despues: after };
      }
    }
    const changes: LevelChange[] = [];
    const subidos: Record<string, number> = {};
    for (const [userId, r] of Object.entries(resumen)) {
      const c = this.change(userId, r.antes, r.despues);
      if (c) changes.push(c);
      const p = this.store.get(userId).prestige;
      const n = levelFor(this.d.settings, r.antes, p) - levelFor(this.d.settings, Math.max(0, r.antes - (ganada.get(userId) ?? 0)), p);
      if (n > 0) subidos[userId] = n;
    }
    kvSet(this.d.db, RECALCULO_KEY, JSON.stringify({ ...plan, hecho: true, at: Date.now(), resumen, subidos }));
    return { changes, subidos };
  }

  /**
   * Una sola vez (23 nov. 2026, GyroP): la curva ya no se reinicia al prestigiar (xpToReach). A quien ya prestigió se
   * le sube la XP para que conserve su nivel y lo que llevaba de la barra.
   */
  private convertirCurvaContinua(): void {
    const key = "niveles:curva-continua";
    if (kvGet(this.d.db, key)) return;
    for (const r of this.store.prestigiados()) this.store.setXp(r.userId, xpCurvaContinua(this.d.settings, r.xp, r.prestige));
    kvSet(this.d.db, key, String(Date.now()));
  }

  get settings(): LevelSettings {
    return this.d.settings;
  }

  /** ¿Sale en los rankings? (GyroP no). */
  ranked(userId: string): boolean {
    return !this.unranked(userId);
  }

  private unranked(userId: string): boolean {
    return this.d.unranked?.(userId) ?? false;
  }

  // ───────────────────────── eventos ─────────────────────────

  manualEvent(now = Date.now()): ManualEvent | null {
    const e = JSON.parse(kvGet(this.d.db, EVENT_KEY) ?? "null") as ManualEvent | null;
    return e && e.hasta > now ? e : null;
  }

  /** /evento de GyroP: multiplicador por unas horas (reemplaza al anterior). */
  startEvent(multiplicador: number, hours: number, now = Date.now()): ManualEvent {
    const e = { multiplicador, hasta: now + hours * 3_600_000 };
    kvSet(this.d.db, EVENT_KEY, JSON.stringify(e));
    return e;
  }

  endEvent(): void {
    kvDelete(this.d.db, EVENT_KEY);
  }

  /** Lo llama el calendario de Miku cada vez que se arma (cada hora). */
  setReleases(list: Release[]): void {
    this.releases = list;
  }

  /** Lo llama la app cada minuto con los /estreno del último día (base D1 del worker). */
  setLaunched(list: { title: string; at: number }[]): void {
    this.launched = list;
  }

  private allReleases(): Release[] {
    return [...this.releases, ...this.launched];
  }

  /** Estreno en curso (el último que salió, para que Miku anuncie cada uno una vez), o null. */
  activeRelease(now = Date.now()): (Release & { window: XpWindow }) | null {
    let best: (Release & { window: XpWindow }) | null = null;
    for (const r of this.allReleases()) {
      const w = releaseWindows(this.d.settings, [r])[0];
      if (w && (w.desde ?? 0) <= now && now < w.hasta && (!best || r.at > best.at)) best = { ...r, window: w };
    }
    return best;
  }

  multiplier(now = new Date()): number {
    const manual = this.manualEvent(now.getTime());
    return multiplierAt(this.d.settings, now, this.d.timeZone, [...(manual ? [manual] : []), ...releaseWindows(this.d.settings, this.allReleases())]);
  }

  // ───────────────────────── XP ─────────────────────────

  /**
   * Mensaje de un Papu (ya revisado por Neru). Devuelve la XP base concedida (0 si estaba en la espera o era repetido),
   * para doblarla despues si un Vocaloid le contesta, y el cambio de nivel si lo hubo.
   */
  onMessage(userId: string, text: string, at = Date.now()): { base: number; change: LevelChange | null } {
    const gate = passGate(this.d.settings, this.gates.get(userId) ?? { lastAt: 0, recent: [] }, text, at);
    if (!gate) return { base: 0, change: null };
    this.gates.set(userId, gate);
    if (this.gates.size > 5000) this.sweepGates(at);
    this.store.countMessage(userId, dayKey(new Date(at), this.d.timeZone));
    const ia = 1 + (this.boda?.valor(userId, "ia", "extra", at) ?? 0);
    const base = Math.round(messageXp(this.d.settings, text) * this.multiplier(new Date(at)) * ia);
    return { base, change: this.award(userId, base, at) };
  }

  /**
   * Un Vocaloid le contesto: la XP de ese mensaje vale `multiplicadorBots` veces (se suma la diferencia). Con la Luna de
   * IA (mercado negro), el total vale el triple.
   */
  onBotReply(userId: string, base: number, at = Date.now()): LevelChange | null {
    if (base <= 0) return null;
    const boost = this.quotaBoost?.(userId, at) ?? 1;
    return this.award(userId, Math.round(base * (this.d.settings.multiplicadorBots * boost - 1)), at);
  }

  /**
   * Un minuto en voz: cada canal es la lista de Papus que cuentan (sin bots, sin ensordecidos, fuera del AFK); los
   * silenciados ganan menos. Cada Papu gana XP de voz hasta `maximoMinutosDia` minutos por dia.
   */
  onVoiceMinute(channels: { id: string; muted: boolean }[][], at = Date.now()): LevelChange[] {
    const mult = this.multiplier(new Date(at));
    const day = dayKey(new Date(at), this.d.timeZone);
    const cap = this.d.settings.voz.maximoMinutosDia ?? Infinity;
    const changes: LevelChange[] = [];
    for (const people of channels) {
      for (const { id, muted } of people) {
        const boda = 1 + (this.boda?.valor(id, "ia", "extra", at) ?? 0) + (this.boda?.valor(id, "ruko", "extra", at) ?? 0);
        const xp = Math.round(voiceXp(this.d.settings, people.length - 1, muted) * mult * boda);
        if (xp <= 0 || !this.store.takeVoiceMinute(id, day, cap)) continue;
        const c = this.award(id, xp, at);
        if (c) changes.push(c);
      }
    }
    return changes;
  }

  /**
   * XP de regalo ya calculada (boda, ruleta, trivia…): sin espera, pero con el /evento de GyroP (desde el 11 dic. 2026),
   * el rendimiento del día y la membresía. `exento`: no pasa por el rendimiento ni cuenta para sus tramos (premio fijo del sorteo de
   * GyroP y las bodas; desde el 25 nov. 2026 el rendimiento es solo para los juegos).
   */
  bonus(userId: string, amount: number, at = Date.now(), exento = false): LevelChange | null {
    return this.grant(userId, amount, at, exento).change;
  }

  /** Como `bonus`, pero dice cuánta XP se sumó de verdad (con el rendimiento del día y la membresía), para mostrarla. */
  /** `final`: factor que va al último, encima de la membresía (×0,5 fuera de Papus: multiplicadorAfuera, 10 dic. 2026). */
  grant(userId: string, amount: number, at = Date.now(), exento = false, final = 1): { xp: number; change: LevelChange | null } {
    return amount > 0 ? this.awardDetail(userId, amount, at, exento, final) : { xp: 0, change: null };
  }

  /** Le quita XP (partidas de trivia de mas del dia, config/trivia.json limites.castigo). Puede bajarlo de nivel. */
  penalize(userId: string, amount: number, at = Date.now()): LevelChange | null {
    if (amount <= 0) return null;
    const { before, after } = this.store.subtract(userId, amount, dayKey(new Date(at), this.d.timeZone));
    return this.change(userId, before, after);
  }

  /**
   * XP por `units` mensajes ganados que no cupieron en su cuota llena (decision de GyroP, 31 oct. 2026): cada uno vale
   * `cuotaSobrante.porcentajeNivel` de lo que pide su nivel actual (con minimo). Solo calcula; se suma con `bonus`.
   */
  overflowXp(userId: string, units: number): number {
    const c = this.d.settings.cuotaSobrante ?? { porcentajeNivel: 0.05, minimo: 15 };
    if (units <= 0) return 0;
    const rec = this.store.get(userId);
    const { needed } = progress(this.d.settings, rec.xp, rec.prestige);
    return Math.round(Math.max(c.minimo, c.porcentajeNivel * needed) * units);
  }

  /** Factor del rendimiento del día en que va ahora (1 si aún no pasa el primer tramo), para la tarjeta. */
  /** XP ganada fuera de Papus (app instalada en la cuenta): vale este factor (config/niveles.json, 10 dic. 2026). */
  get factorAfuera(): number {
    return this.d.settings.multiplicadorAfuera ?? 0.5;
  }

  factorHoy(userId: string, at = Date.now()): number {
    return factorRendimiento(this.d.settings, this.store.bruta(userId, dayKey(new Date(at), this.d.timeZone)));
  }

  /** ¿Puede ganar XP ahora? (no, con 2 o mas machetazos activos). */
  canEarn(userId: string, at = Date.now()): boolean {
    return !this.d.xpBlocked?.(userId, at);
  }

  /** Machetazo de Neru: se pierde la XP ganada ese dia (el rol de honor se queda). Devuelve cuanta fue, para devolverla al perdonar. */
  onStrike(userId: string, at = Date.now()): { day: string; xp: number; change: LevelChange | null } {
    const day = dayKey(new Date(at), this.d.timeZone);
    const { before, after } = this.store.removeDay(userId, day);
    return { day, xp: before - after, change: this.change(userId, before, after) };
  }

  /** Perdon de GyroP: devuelve la XP que quitaron los machetazos y levanta el castigo de esos dias (ruleta y monedas). */
  onForgive(userId: string, taken: { day: string; xp: number }[], at = Date.now()): LevelChange | null {
    const beforeXp = this.store.get(userId).xp;
    for (const t of taken) this.store.restoreDay(userId, t.day, t.xp);
    const change = this.change(userId, beforeXp, this.store.get(userId).xp);
    try {
      this.afterAward?.(userId, dayKey(new Date(at), this.d.timeZone));
    } catch {
      /* las monedas no deben frenar el perdon */
    }
    return change;
  }

  /**
   * Papu con el rol de honor (dado a mano o de antes de que el honor pasara al 40): empieza al menos en el piso del rol.
   * A quien ya esta mas arriba no lo toca (los Papus de honor del nivel 25 conservan su nivel, decision de GyroP).
   */
  ensureHonor(userId: string): LevelChange | null {
    const rec = this.store.get(userId);
    if (rec.prestige > 0) return null;
    const floor = this.d.settings.honor.pisoRolManual ?? this.d.settings.honor.nivel;
    const { before, after } = this.store.raiseTo(userId, xpToReach(this.d.settings, floor));
    return this.change(userId, before, after);
  }

  /** Prestigio: solo en el nivel maximo. Devuelve las estrellas nuevas, o null si no corresponde. */
  prestige(userId: string): number | null {
    const rec = this.store.get(userId);
    if (levelFor(this.d.settings, rec.xp, rec.prestige) < this.d.settings.curva.maximo) return null;
    return this.store.prestige(userId);
  }

  /**
   * XP de mensajes, respuestas de los bots y minutos en voz: entera, sin el rendimiento del día ni contar para sus
   * tramos (GyroP, 25 nov. 2026: el rendimiento decreciente es solo para los juegos).
   */
  private award(userId: string, amount: number, at: number): LevelChange | null {
    // Mensajes y voz ya traen el /evento dentro de multiplier(): no se vuelve a aplicar.
    return this.awardDetail(userId, amount, at, true, 1, false).change;
  }

  /**
   * Suma XP ganada: primero el rendimiento decreciente del día (según la XP bruta que ya lleva hoy; `exento` no pasa
   * por él ni lo cuenta), después el /evento de GyroP y la membresía, que así conserva su ventaja entera.
   * `evento`: el multiplicador de /evento vale para TODAS las fuentes de XP (GyroP, 11 dic. 2026: cajitas, bodas,
   * ruleta, trivia, juegos, sorteo…); solo mensajes y voz lo traen ya en multiplier().
   */
  private awardDetail(userId: string, amount: number, at: number, exento: boolean, final = 1, evento = true): { xp: number; change: LevelChange | null } {
    if (!this.canEarn(userId, at)) return { xp: 0, change: null };
    const day = dayKey(new Date(at), this.d.timeZone);
    let bruta = 0;
    if (amount > 0 && !exento) {
      bruta = amount;
      amount = xpTramo(this.d.settings, this.store.bruta(userId, day), amount);
    }
    const ev = evento && amount > 0 ? (this.manualEvent(at)?.multiplicador ?? 1) : 1;
    if (ev > 1) amount = Math.round(amount * ev);
    const boost = amount > 0 ? (this.membershipBoost?.(userId) ?? 1) : 1;
    if (boost > 1) amount = Math.round(amount * boost);
    if (final !== 1) amount = Math.round(amount * final);
    const { before, after } = this.store.add(userId, amount, day, bruta);
    const change = this.change(userId, before, after);
    if (change && change.to > change.from) this.store.markLevelUp(userId, day);
    try {
      this.afterAward?.(userId, day);
    } catch {
      /* las monedas no deben frenar la XP */
    }
    return { xp: Math.max(0, after - before), change };
  }

  private change(userId: string, beforeXp: number, afterXp: number): LevelChange | null {
    const s = this.d.settings;
    const prestige = this.store.get(userId).prestige;
    const from = levelFor(s, beforeXp, prestige);
    const to = levelFor(s, afterXp, prestige);
    if (from === to) return null;
    const up = to > from;
    const rank = rankFor(s, to);
    return {
      userId,
      from,
      to,
      prestige,
      rankUp: up && rank.index !== rankFor(s, from).index ? rank.nombre : null,
      // Con estrellas ya es de honor: volver a pasar por el nivel no se anuncia otra vez.
      honor: up && prestige === 0 && from < s.honor.nivel && to >= s.honor.nivel,
      max: up && to >= s.curva.maximo,
    };
  }

  private sweepGates(now: number): void {
    for (const [id, g] of this.gates) if (now - g.lastAt > 60_000) this.gates.delete(id);
  }

  // ───────────────────────── consultas ─────────────────────────

  /** Cuota diaria con los Vocaloids segun el nivel (con el piso de transicion de los veteranos). */
  limitFor(userId: string, now = new Date()): number {
    const rec = this.store.get(userId);
    return quotaWithTransition(this.d.settings, levelFor(this.d.settings, rec.xp, rec.prestige), rec.prestige, rec.veteran, now);
  }

  /** Todo lo que muestra la tarjeta de nivel. */
  snapshot(userId: string) {
    const rec = this.store.get(userId);
    const p = progress(this.d.settings, rec.xp, rec.prestige);
    return { ...rec, ...p, rank: rankFor(this.d.settings, p.level), position: this.store.position(userId), max: this.d.settings.curva.maximo };
  }

  /**
   * Ranking por nivel (estrellas, despues XP): solo quienes siguen en el servidor y sin GyroP. Los empates en XP
   * comparten puesto.
   */
  standings(isMember: (userId: string) => boolean): Standing[] {
    const out: Standing[] = [];
    let prev: { xp: number; prestige: number } | null = null;
    for (const rec of this.store.ranked()) {
      if (this.unranked(rec.userId) || !isMember(rec.userId)) continue;
      const p = progress(this.d.settings, rec.xp, rec.prestige);
      const tied = prev && prev.xp === rec.xp && prev.prestige === rec.prestige;
      out.push({
        userId: rec.userId,
        position: tied ? out[out.length - 1]!.position : out.length + 1,
        level: p.level,
        prestige: rec.prestige,
        into: p.into,
        needed: p.needed,
        rank: rankFor(this.d.settings, p.level),
      });
      prev = rec;
    }
    return out;
  }

  level(userId: string): { level: number; prestige: number } {
    const rec = this.store.get(userId);
    return { level: levelFor(this.d.settings, rec.xp, rec.prestige), prestige: rec.prestige };
  }

  // ───────────────────────── intercambios (src/intercambios/) ─────────────────────────

  /**
   * XP que cuestan `n` niveles de un Papu desde donde está: la de sus `n` niveles de abajo (conserva lo que lleva del
   * nivel actual). Null si bajaría del nivel 1.
   */
  xpOfLevels(userId: string, n: number): number | null {
    if (n <= 0) return 0;
    const { level, prestige } = this.level(userId);
    if (level - n < 1) return null;
    return xpToReach(this.d.settings, level, prestige) - xpToReach(this.d.settings, level - n, prestige);
  }

  /** XP que le cabe hasta el nivel máximo (lo que pase de ahí se perdería al prestigiar). */
  xpRoom(userId: string): number {
    const rec = this.store.get(userId);
    return Math.max(0, xpToReach(this.d.settings, this.d.settings.curva.maximo, rec.prestige) - rec.xp);
  }

  /** Intercambio: pasa XP sin contarla como actividad del día. Null si no le alcanza. */
  transferXp(fromId: string, toId: string, amount: number): { from: LevelChange | null; to: LevelChange | null } | null {
    const r = this.store.moveXp(fromId, toId, amount);
    if (!r) return null;
    return { from: this.change(fromId, r.from.before, r.from.after), to: this.change(toId, r.to.before, r.to.after) };
  }
}
