// Pensión por divorcio (GyroP, 1 dic. 2026; PLAN §3.2, config/bodas.json -> pension). Sin Discord.
//  - El Papu que se divorcia debe una pensión: base × 2 por cada divorcio más del mes (hora de México), con tope.
//    Puede sobornar a Gallerian (paga el 30 %): la pensión baja a la mitad o, si la Vocaloid se entera, se duplica.
//  - Se cobra en cuotas diarias: Neru descuenta lo vencido de sus Shaulitas y, si no alcanza, embarga la mitad de todo
//    lo que gane (CoinService.retener) hasta ponerse al día.
//  - Lo pagado se junta en el acumulado de la Vocaloid: se lo lleva su próximo espos@ ("le quitó X Shaulitas a su ex").
import { kvGet, kvSet, transaction, type Db } from "../db/database";
import { dayKey } from "../time";
import { costoSoborno, pensionMonto, pensionSobornada, pensionVencida, zonedTime, type BrideId, type PensionSettings, type WeddingSettings } from "./rules";
import type { Wedding } from "./service";

/** Lo que usa de las Shaulitas (CoinService). */
export interface PensionCoins {
  spend(userId: string, cantidad: number, motivo: string): unknown;
  wallet(userId: string): { monedas: number };
  adjust(userId: string, bolsillo: "monedas", cantidad: number, motivo: string): unknown;
}

export interface Pension {
  id: number;
  bodaId: number;
  userId: string;
  bot: BrideId;
  total: number;
  pagado: number;
  /** Embargado desde el último recibo. */
  embargado: number;
  /** Qué divorcio del mes fue (1 = el primero). */
  divorcioN: number;
  soborno: "cubierto" | "descubierto" | null;
  inicio: number;
  diaInicio: string;
  ultimoDia: string | null;
  /** Cuotas cobradas (para el recibo: "Cuota 2 de 3"). */
  cuotaN: number;
}

interface Row {
  id: number;
  boda_id: number;
  user_id: string;
  bot: string;
  total: number;
  pagado: number;
  embargado: number;
  divorcio_n: number;
  soborno: string | null;
  inicio: number;
  dia_inicio: string;
  ultimo_dia: string | null;
  cuota_n: number;
}

const toPension = (r: Row): Pension => ({
  id: r.id,
  bodaId: r.boda_id,
  userId: r.user_id,
  bot: r.bot as BrideId,
  total: r.total,
  pagado: r.pagado,
  embargado: r.embargado,
  divorcioN: r.divorcio_n,
  soborno: (r.soborno as Pension["soborno"]) ?? null,
  inicio: r.inicio,
  diaInicio: r.dia_inicio,
  ultimoDia: r.ultimo_dia,
  cuotaN: r.cuota_n,
});

/** Resultado de un cobro diario (para el recibo de Neru). */
export interface Cobro {
  pension: Pension;
  /** Descontado ahora de sus Shaulitas. */
  cobrado: number;
  /** Embargado de sus ganancias desde el recibo anterior. */
  embargado: number;
  /** Lo que sigue debiendo en total. */
  saldo: number;
  /** Lo vencido que no pudo pagar (queda para el embargo). */
  atrasado: number;
  saldada: boolean;
}

const DAY_MS = 86_400_000;
const acumKey = (bot: BrideId) => `bodas:acumulado:${bot}`;

export interface PensionServiceDeps {
  db: Db;
  settings: WeddingSettings;
  coins: PensionCoins;
  now?: () => number;
  rnd?: () => number;
}

export class PensionService {
  private readonly now: () => number;
  private readonly rnd: () => number;

  constructor(private readonly d: PensionServiceDeps) {
    if (!d.settings.pension) throw new Error("config/bodas.json no tiene 'pension'");
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  get p(): PensionSettings {
    return this.d.settings.pension!;
  }

  private day(t: number): string {
    return dayKey(new Date(t), this.d.settings.horario.zona);
  }

  /** Días entre dos claves AAAA-MM-DD. */
  private static diff(a: string, b: string): number {
    return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
  }

  /** Divorcios del Papu en el mes de `t` (hora de México), contando los que ya están en la tabla de bodas. */
  divorciosMes(userId: string, t = this.now()): number {
    const mes = this.day(t).slice(0, 7);
    const rows = this.d.db.prepare("SELECT divorcio FROM bodas WHERE user_id = ? AND divorcio IS NOT NULL AND abandono IS NULL AND divorcio > ?").all(userId, t - 40 * DAY_MS) as { divorcio: number }[];
    return rows.filter((r) => this.day(r.divorcio).slice(0, 7) === mes).length;
  }

  /** Lo que pagaría si se divorcia ahora (antes del soborno) y qué divorcio del mes sería. */
  cotizar(userId: string, t = this.now()): { n: number; monto: number; soborno: number } {
    const n = this.divorciosMes(userId, t) + 1;
    const monto = pensionMonto(this.p, n);
    return { n, monto, soborno: costoSoborno(this.p, monto) };
  }

  /** ¿Le alcanza para el soborno? (se revisa antes de divorciar, para no dejarlo a medias). */
  puedeSobornar(userId: string, t = this.now()): boolean {
    return this.d.coins.wallet(userId).monedas >= this.cotizar(userId, t).soborno;
  }

  /**
   * Registra la pensión de un divorcio que ya se hizo (la boda ya tiene `divorcio`). Con soborno, cobra el soborno
   * (si no le alcanza, va sin soborno) y tira el dado de Gallerian. La primera cuota se cobra aparte (cobrar).
   */
  crear(w: Wedding, soborno: boolean, t = this.now()): { pension: Pension; costoSoborno: number | null } {
    return transaction(this.d.db, () => {
      const n = this.divorciosMes(w.userId, t);
      let total = pensionMonto(this.p, Math.max(1, n));
      let estado: Pension["soborno"] = null;
      let costo: number | null = null;
      if (soborno) {
        const c = costoSoborno(this.p, total);
        if (c === 0 || this.d.coins.spend(w.userId, c, "soborno a Gallerian (pensión)")) {
          costo = c;
          const descubierto = this.rnd() < this.p.soborno.descubre;
          estado = descubierto ? "descubierto" : "cubierto";
          total = pensionSobornada(total, descubierto);
        }
      }
      const res = this.d.db
        .prepare("INSERT INTO pensiones (boda_id, user_id, bot, total, divorcio_n, soborno, inicio, dia_inicio) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(w.id, w.userId, w.bot, total, Math.max(1, n), estado, t, this.day(t));
      return { pension: this.get(Number(res.lastInsertRowid))!, costoSoborno: costo };
    });
  }

  get(id: number): Pension | null {
    const r = this.d.db.prepare("SELECT * FROM pensiones WHERE id = ?").get(id) as Row | undefined;
    return r ? toPension(r) : null;
  }

  /** Pensiones que el Papu todavía debe. */
  deudas(userId: string): Pension[] {
    return (this.d.db.prepare("SELECT * FROM pensiones WHERE user_id = ? AND pagado < total ORDER BY id").all(userId) as unknown as Row[]).map(toPension);
  }

  /** Todas las que alguien todavía debe. */
  activas(): Pension[] {
    return (this.d.db.prepare("SELECT * FROM pensiones WHERE pagado < total ORDER BY id").all() as unknown as Row[]).map(toPension);
  }

  /** Lo vencido y sin pagar de una pensión. */
  exigible(p: Pension, t = this.now()): number {
    return Math.max(0, pensionVencida(this.p, p.total, PensionService.diff(p.diaInicio, this.day(t))) - p.pagado);
  }

  private pagar(p: Pension, monto: number, embargo: boolean): void {
    if (monto <= 0) return;
    this.d.db.prepare(`UPDATE pensiones SET pagado = pagado + ?${embargo ? ", embargado = embargado + ?" : ""} WHERE id = ?`).run(...(embargo ? [monto, monto, p.id] : [monto, p.id]));
    kvSet(this.d.db, acumKey(p.bot), String(this.acumulado(p.bot) + monto));
  }

  /**
   * Embargo de Neru (lo llama CoinService al entrar Shaulitas): mientras tenga algo vencido sin pagar, retiene la
   * fracción `embargo` de lo que gana. Devuelve cuánto retuvo (no se le acredita).
   */
  embargo(userId: string, cantidad: number, t = this.now()): number {
    if (cantidad <= 0) return 0;
    let libre = Math.floor(cantidad * this.p.embargo);
    let retenido = 0;
    for (const p of this.deudas(userId)) {
      if (libre <= 0) break;
      const take = Math.min(libre, this.exigible(p, t));
      if (take <= 0) continue;
      this.pagar(p, take, true);
      libre -= take;
      retenido += take;
    }
    return retenido;
  }

  /** Pensiones a las que les toca el cobro de hoy (después de la hora de cobro y una vez al día). */
  porCobrar(t = this.now()): Pension[] {
    const hoy = this.day(t);
    if (t < zonedTime(hoy, this.p.horaCobro, this.d.settings.horario.zona)) return [];
    return this.activas().filter((p) => p.ultimoDia !== hoy);
  }

  /** Cobro del día (también el del divorcio): descuenta lo vencido de sus Shaulitas y deja listo el recibo. */
  cobrar(id: number, t = this.now()): Cobro | null {
    return transaction(this.d.db, () => {
      const p = this.get(id);
      if (!p) return null;
      const hoy = this.day(t);
      const debe = this.exigible(p, t);
      const tiene = this.d.coins.wallet(p.userId).monedas;
      const cobrado = Math.min(debe, tiene);
      if (cobrado > 0) {
        this.d.coins.spend(p.userId, cobrado, `pensión a ${this.d.settings.chicas[p.bot]?.nombre ?? p.bot}`);
        this.pagar(p, cobrado, false);
      }
      const dia = PensionService.diff(p.diaInicio, hoy);
      this.d.db.prepare("UPDATE pensiones SET ultimo_dia = ?, embargado = 0, cuota_n = ? WHERE id = ?").run(hoy, Math.min(this.p.cuotas, dia + 1), p.id);
      const after = this.get(id)!;
      return { pension: after, cobrado, embargado: p.embargado, saldo: after.total - after.pagado, atrasado: this.exigible(after, t), saldada: after.pagado >= after.total };
    });
  }

  /** Lo juntado de las pensiones de la Vocaloid (para su próximo espos@). */
  acumulado(bot: BrideId): number {
    return Number(kvGet(this.d.db, acumKey(bot)) ?? 0);
  }

  /** El nuevo espos@ se lleva el acumulado. Devuelve cuánto (0 si no había). */
  entregarAcumulado(bot: BrideId, userId: string): number {
    const n = this.acumulado(bot);
    if (n <= 0) return 0;
    kvSet(this.d.db, acumKey(bot), "0");
    this.d.coins.adjust(userId, "monedas", n, `acumulado de pensiones de ${this.d.settings.chicas[bot]?.nombre ?? bot}`);
    return n;
  }
}
