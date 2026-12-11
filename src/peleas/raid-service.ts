// Raid de jefe (GyroP, 28 nov. 2026; reglas en src/peleas/raid.ts): abre la raid con el jefe calibrado y sus cuotas
// fijas, cobra los boletos (solo Shaulitas ganadas; varios por Papu hasta raid.maximoPorRaid), simula al cerrar y paga
// cada boleto acertado (apuesta × su cuota). Si el bot se reinicia a la mitad, devuelve todo (recover). Nada de esto
// da XP ni cuota (regla 1). Tablas raids y raid_boletos (migración 39).
// Seguro de Gakupo (mercado negro; 28 nov. 2026): un uso cubre TODOS los boletos del Papu en esa raid (también los que
// compre después); cada boleto que pierda se le devuelve completo. Si la raid se cancela, vuelve el uso (raid_seguros,
// migración 41).
import { randomBytes } from "node:crypto";
import type { BodaPort } from "../bodas/beneficios";
import { kvGet, kvSet, transaction, type Db } from "../db/database";
import type { CoinService } from "../coins/service";
import type { SeguroPort } from "./service";
import { payout, type FighterId, type PeleaSettings } from "./rules";
import { boletoGana, calibrarVida, cuotasRaid, jefeDeRaid, probabilidades, simulateRaid, type CuotasRaid, type RaidSettings, type ResultadoRaid } from "./raid";

export type EstadoRaid = "abierta" | "peleando" | "terminada" | "devuelta";

export interface Raid {
  id: string;
  jefe: FighterId;
  equipo: FighterId[];
  vidaJefe: number;
  cuotas: CuotasRaid;
  canal: string | null;
  mensaje: string | null;
  lanzadaPor: string | null;
  estado: EstadoRaid;
  ganador: "jefe" | "equipo" | null;
  vivos: FighterId[];
  creadaAt: number;
  cierraAt: number;
}

export interface Boleto {
  id: number;
  userId: string;
  tipo: string;
  cantidad: number;
  cuota: number;
  pago: number;
  /** Boleto perdido que devolvió el Seguro de Gakupo (pago = lo devuelto). */
  seguro?: boolean;
}

export interface LiquidacionRaid {
  raid: Raid;
  resultado: ResultadoRaid;
  /** Boletos acertados (pago = lo que recibió, apuesta incluida). */
  ganadores: Boleto[];
  perdedores: Boleto[];
}

export type ApuestaRaid = { ok: true; boleto: Boleto; total: number; monedas: number } | { ok: false; motivo: string };

interface Row {
  id: string;
  jefe: string;
  equipo: string;
  vida_jefe: number;
  cuotas: string;
  canal: string | null;
  mensaje: string | null;
  lanzada_por: string | null;
  estado: EstadoRaid;
  ganador: string | null;
  vivos: string | null;
  creada_at: number;
  cierra_at: number;
}

const toRaid = (r: Row): Raid => ({
  id: r.id,
  jefe: r.jefe,
  equipo: r.equipo.split(","),
  vidaJefe: r.vida_jefe,
  cuotas: JSON.parse(r.cuotas) as CuotasRaid,
  canal: r.canal,
  mensaje: r.mensaje,
  lanzadaPor: r.lanzada_por,
  estado: r.estado,
  ganador: r.ganador as Raid["ganador"],
  vivos: r.vivos ? r.vivos.split(",").filter(Boolean) : [],
  creadaAt: r.creada_at,
  cierraAt: r.cierra_at,
});

/** Cuota de un tipo de boleto en esa raid (null si no existe). */
export function cuotaDe(r: Raid, tipo: string): number | null {
  if (tipo === "jefe") return r.cuotas.jefe;
  if (tipo === "equipo") return r.cuotas.equipo;
  const k = tipo.startsWith("vivo:") ? r.equipo.indexOf(tipo.slice(5)) : -1;
  return k >= 0 ? r.cuotas.vivo[k]! : null;
}

export interface RaidServiceDeps {
  db: Db;
  settings: PeleaSettings;
  raid: RaidSettings;
  coins: CoinService;
  /** Seguro de Gakupo del mercado negro (sin mercado, no hay seguros). */
  seguro?: SeguroPort;
  now?: () => number;
  rnd?: () => number;
}

export class RaidService {
  private readonly now: () => number;
  private readonly rnd: () => number;
  private readonly results = new Map<string, ResultadoRaid>();

  /** Beneficios de boda (1 dic. 2026): Gakupo devuelve la mitad de lo perdido y Rin regala un boleto por raid. */
  boda?: BodaPort;

  constructor(private readonly d: RaidServiceDeps) {
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  get config(): RaidSettings {
    return this.d.raid;
  }

  /** Conecta el Seguro de Gakupo (el mercado negro se crea después). */
  useSeguro(port: SeguroPort): void {
    this.d.seguro = port;
  }

  /** Usos del Seguro de Gakupo que le quedan (0 sin mercado). */
  seguroUsos(userId: string): number {
    return this.d.seguro?.usos(userId) ?? 0;
  }

  /** ¿Aseguró sus boletos de esta raid? */
  asegurado(id: string, userId: string): boolean {
    return !!this.d.db.prepare("SELECT 1 FROM raid_seguros WHERE raid = ? AND user_id = ?").get(id, userId);
  }

  /** Asegura todos sus boletos de una raid abierta (gasta un uso). Una vez por raid; hace falta tener un boleto. */
  insure(id: string, userId: string): { ok: true; usos: number } | { ok: false; motivo: string } {
    const r = this.get(id);
    if (!r || r.estado !== "abierta" || this.now() >= r.cierraAt) return { ok: false, motivo: "Las apuestas de esta raid ya se cerraron. 👹" };
    return transaction(this.d.db, () => {
      if (!this.boletos(id, userId).length) return { ok: false as const, motivo: "Primero compra un boleto: el seguro cubre tus boletos de esta raid." };
      if (this.asegurado(id, userId)) return { ok: false as const, motivo: "Tus boletos de esta raid ya están asegurados. 🍆" };
      if (!this.d.seguro?.consume(userId)) return { ok: false as const, motivo: "No te quedan usos del Seguro de Gakupo (se compra en el mercado negro)." };
      this.d.db.prepare("INSERT INTO raid_seguros (raid, user_id) VALUES (?, ?)").run(id, userId);
      return { ok: true as const, usos: this.seguroUsos(userId) };
    });
  }

  get settings(): PeleaSettings {
    return this.d.settings;
  }

  private row(id: string): Row | undefined {
    return this.d.db.prepare("SELECT * FROM raids WHERE id = ?").get(id) as unknown as Row | undefined;
  }

  get(id: string): Raid | null {
    const r = this.row(id);
    return r ? toRaid(r) : null;
  }

  /** La raid en curso (abierta o peleando), si hay. Una a la vez. */
  active(): Raid | null {
    const r = this.d.db.prepare("SELECT * FROM raids WHERE estado IN ('abierta', 'peleando') ORDER BY creada_at DESC LIMIT 1").get() as unknown as Row | undefined;
    return r ? toRaid(r) : null;
  }

  /** El último jefe (para no repetirlo en la siguiente). */
  lastJefe(): FighterId | null {
    return (this.d.db.prepare("SELECT jefe FROM raids ORDER BY creada_at DESC LIMIT 1").get() as { jefe: string } | undefined)?.jefe ?? null;
  }

  /** Abre una raid: calibra la vida del jefe, calcula las cuotas fijas y abre las apuestas. null si ya hay otra. */
  open(jefe: FighterId, equipo: FighterId[], canal: string | null, lanzadaPor: string | null = null): Raid | null {
    if (this.active()) return null;
    if (equipo.includes(jefe) || new Set(equipo).size !== equipo.length) throw new Error("el jefe no va en el equipo y nadie se repite");
    const base = this.d.settings.luchadores[jefe];
    const ls = equipo.map((x) => this.d.settings.luchadores[x]);
    if (!base || ls.some((l) => !l)) throw new Error("hay un luchador que no está en config/peleas.json");
    const team = ls as NonNullable<(typeof ls)[number]>[];
    const vida = calibrarVida(this.d.settings, this.d.raid, base, team, this.rnd);
    const p = probabilidades(this.d.settings, this.d.raid, jefeDeRaid(base, vida, this.d.raid), team, this.d.settings.apuestas.simulaciones, this.rnd);
    const cuotas = cuotasRaid(this.d.settings, p);
    const t = this.now();
    const id = randomBytes(5).toString("hex");
    this.d.db
      .prepare("INSERT INTO raids (id, jefe, equipo, vida_jefe, cuotas, canal, lanzada_por, creada_at, cierra_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, jefe, equipo.join(","), vida, JSON.stringify(cuotas), canal, lanzadaPor, t, t + this.d.settings.apuestas.minutos * 60_000);
    return this.get(id);
  }

  setMessage(id: string, canal: string, mensaje: string): void {
    this.d.db.prepare("UPDATE raids SET canal = ?, mensaje = ? WHERE id = ?").run(canal, mensaje, id);
  }

  setRelato(id: string, relato: string): void {
    this.d.db.prepare("UPDATE raids SET relato = ? WHERE id = ?").run(relato, id);
  }

  relato(id: string): string | null {
    return (this.d.db.prepare("SELECT relato FROM raids WHERE id = ?").get(id) as { relato: string | null } | undefined)?.relato ?? null;
  }

  coinsOf(userId: string): number {
    return this.d.coins.wallet(userId).monedas;
  }

  boletos(id: string, userId?: string): Boleto[] {
    const rows = (userId
      ? this.d.db.prepare("SELECT id, user_id, tipo, cantidad, cuota, pago FROM raid_boletos WHERE raid = ? AND user_id = ? ORDER BY id").all(id, userId)
      : this.d.db.prepare("SELECT id, user_id, tipo, cantidad, cuota, pago FROM raid_boletos WHERE raid = ? ORDER BY id").all(id)) as { id: number; user_id: string; tipo: string; cantidad: number; cuota: number; pago: number }[];
    return rows.map((r) => ({ id: r.id, userId: r.user_id, tipo: r.tipo, cantidad: r.cantidad, cuota: r.cuota, pago: r.pago }));
  }

  /** Lo apostado a cada tipo de boleto (monto y Papus distintos). */
  totals(id: string): Map<string, { monto: number; papus: number }> {
    const out = new Map<string, { monto: number; papus: Set<string> }>();
    for (const b of this.boletos(id)) {
      const t = out.get(b.tipo) ?? { monto: 0, papus: new Set<string>() };
      t.monto += b.cantidad;
      t.papus.add(b.userId);
      out.set(b.tipo, t);
    }
    return new Map([...out].map(([k, v]) => [k, { monto: v.monto, papus: v.papus.size }]));
  }

  /** Un boleto más: `cantidad` Shaulitas a `tipo` ("jefe", "equipo" o "vivo:<id>"), con la cuota fija de la raid. */
  bet(id: string, userId: string, tipo: string, cantidad: number): ApuestaRaid {
    const r = this.get(id);
    if (!r || r.estado !== "abierta" || this.now() >= r.cierraAt) return { ok: false, motivo: "Las apuestas de esta raid ya se cerraron. 👹" };
    const cuota = cuotaDe(r, tipo);
    if (cuota === null) return { ok: false, motivo: "Esa apuesta no existe en esta raid." };
    const { minima } = this.d.settings.apuestas;
    const tope = this.d.raid.maximoPorRaid;
    if (!Number.isInteger(cantidad) || cantidad < minima) return { ok: false, motivo: `Cada boleto es de al menos ${minima} Shaulitas.` };
    const llevo = this.boletos(id, userId).reduce((a, b) => a + b.cantidad, 0);
    if (llevo + cantidad > tope) return { ok: false, motivo: `En una raid se apuesta hasta ${tope} Shaulitas en total: te quedan ${Math.max(0, tope - llevo)}.` };
    // Casado con Rin (beneficio de boda, 1 dic. 2026): el primer boleto de cada raid es gratis hasta su monto.
    const rinKey = `raid:rin:${id}:${userId}`;
    const gratis = kvGet(this.d.db, rinKey) ? 0 : Math.min(cantidad, this.boda?.valor(userId, "rin", "boleto") ?? 0);
    const cobra = cantidad - gratis;
    if (cobra > this.coinsOf(userId)) return { ok: false, motivo: `No te alcanza: tienes ${this.coinsOf(userId)} Shaulitas.` };
    return transaction(this.d.db, () => {
      const w = cobra > 0 ? this.d.coins.spend(userId, cobra, `boleto de raid ${id}`) : this.d.coins.wallet(userId);
      if (!w) return { ok: false as const, motivo: "No te alcanzan las Shaulitas." };
      if (gratis > 0) kvSet(this.d.db, rinKey, String(gratis));
      const res = this.d.db.prepare("INSERT INTO raid_boletos (raid, user_id, tipo, cantidad, cuota, at) VALUES (?, ?, ?, ?, ?, ?)").run(id, userId, tipo, cantidad, cuota, this.now());
      return { ok: true as const, boleto: { id: Number(res.lastInsertRowid), userId, tipo, cantidad, cuota, pago: 0 }, total: llevo + cantidad, monedas: w.monedas };
    });
  }

  /** Cierra las apuestas y simula la raid. null si ya no está abierta. */
  fight(id: string): ResultadoRaid | null {
    const r = this.get(id);
    if (!r || r.estado !== "abierta") return null;
    const base = this.d.settings.luchadores[r.jefe]!;
    const res = simulateRaid(this.d.settings, this.d.raid, jefeDeRaid(base, r.vidaJefe, this.d.raid), r.equipo.map((x) => this.d.settings.luchadores[x]!), this.rnd);
    const vivos = r.equipo.filter((_, i) => res.vivos[i]);
    this.d.db.prepare("UPDATE raids SET estado = 'peleando', ganador = ?, vivos = ? WHERE id = ?").run(res.ganador, vivos.join(","), id);
    this.results.set(id, res);
    return res;
  }

  /** Paga cada boleto acertado (apuesta × su cuota) y cierra la raid. */
  settle(id: string): LiquidacionRaid | null {
    const r = this.get(id);
    const res = this.results.get(id);
    if (!r || r.estado !== "peleando" || !res || !r.ganador) return null;
    const ganadores: Boleto[] = [];
    const perdedores: Boleto[] = [];
    transaction(this.d.db, () => {
      for (const b of this.boletos(id)) {
        if (!boletoGana(b.tipo, { ganador: r.ganador!, vivos: r.vivos })) {
          // Seguro de Gakupo: el boleto perdido se devuelve completo.
          if (this.asegurado(id, b.userId)) {
            this.d.coins.adjust(b.userId, "monedas", b.cantidad, `raid ${id} perdida (Seguro de Gakupo)`);
            this.d.db.prepare("UPDATE raid_boletos SET pago = ? WHERE id = ?").run(b.cantidad, b.id);
            perdedores.push({ ...b, pago: b.cantidad, seguro: true });
            continue;
          }
          // Casado con Gakupo (beneficio de boda, 1 dic. 2026): le devuelve una parte.
          const vuelve = Math.floor(b.cantidad * (this.boda?.valor(b.userId, "gakupo", "devuelve") ?? 0));
          if (vuelve > 0) {
            this.d.coins.adjust(b.userId, "monedas", vuelve, `raid ${id} perdida (boda con Gakupo)`);
            this.d.db.prepare("UPDATE raid_boletos SET pago = ? WHERE id = ?").run(vuelve, b.id);
            perdedores.push({ ...b, pago: vuelve });
          } else perdedores.push(b);
          continue;
        }
        // Apostó por el equipo con su espos@ dentro, o a que su espos@ sobrevive (beneficio de boda, 1 dic. 2026).
        const base = payout(b.cantidad, b.cuota);
        const espos = this.boda?.espos(b.userId) ?? null;
        const conEspos = !!espos && ((b.tipo === "equipo" && r.equipo.includes(espos)) || b.tipo === `vivo:${espos}`);
        const pago = base + (conEspos ? Math.floor(base * (this.boda?.apuestaEspos(b.userId, espos!) ?? 0)) : 0);
        this.d.coins.adjust(b.userId, "monedas", pago, `raid ${id} ganada`);
        this.d.db.prepare("UPDATE raid_boletos SET pago = ? WHERE id = ?").run(pago, b.id);
        ganadores.push({ ...b, pago });
      }
      this.d.db.prepare("UPDATE raids SET estado = 'terminada', terminada_at = ? WHERE id = ?").run(this.now(), id);
    });
    this.results.delete(id);
    ganadores.sort((a, b) => b.pago - a.pago);
    return { raid: { ...r, estado: "terminada" }, resultado: res, ganadores, perdedores };
  }

  /**
   * Raids que quedaron a medias: devuelve cada boleto y las marca 'devuelta'. Al reiniciar solo se devuelven las que
   * estaban 'peleando' (el resultado vivía en memoria); las 'abierta' se retoman con sus boletos (30 nov. 2026).
   */
  recover(estados: EstadoRaid[] = ["abierta", "peleando"]): { raid: Raid; devueltos: Boleto[] }[] {
    const rows = (this.d.db.prepare("SELECT * FROM raids WHERE estado IN ('abierta', 'peleando')").all() as unknown as Row[]).filter((r) => estados.includes(r.estado));
    return rows.map((row) =>
      transaction(this.d.db, () => {
        const devueltos = this.boletos(row.id);
        for (const b of devueltos) this.d.coins.adjust(b.userId, "monedas", b.cantidad, `raid ${row.id} cancelada (devolución)`);
        // El Seguro de Gakupo no se usó: vuelve su uso.
        for (const s of this.d.db.prepare("SELECT user_id FROM raid_seguros WHERE raid = ?").all(row.id) as { user_id: string }[]) this.d.seguro?.devolver(s.user_id);
        this.d.db.prepare("UPDATE raids SET estado = 'devuelta', terminada_at = ? WHERE id = ?").run(this.now(), row.id);
        this.results.delete(row.id);
        return { raid: toRaid({ ...row, estado: "devuelta" }), devueltos };
      }),
    );
  }

  /** Un Mod o GyroP cancela la raid en curso: se devuelve todo. */
  cancel(): { raid: Raid; devueltos: Boleto[] } | null {
    const r = this.active();
    if (!r) return null;
    return this.recover().find((x) => x.raid.id === r.id) ?? null;
  }
}
