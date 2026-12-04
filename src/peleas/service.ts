// 1vs1 de los Vocaloids (PLAN §3.7): abre la pelea con la cuota de cada uno, cobra las apuestas (solo Shaulitas
// ganadas), simula la pelea al cerrar las apuestas y paga a quien acerto. Si el bot se reinicia antes del final, todo
// lo apostado se devuelve (recover). Sin Discord: src/discord/peleas.ts es el canal.
import { randomBytes } from "node:crypto";
import type { FighterId } from "./rules";
import type { BodaPort } from "../bodas/beneficios";
import { transaction, type Db } from "../db/database";
import type { CoinService } from "../coins/service";
import { checkBet, esEquipo, miembros, oddsFor, payout, simulate, simulateTeams, winChance, winChanceTeams, type Luchador, type PeleaSettings, type Resultado, type ResultadoEquipos } from "./rules";

export type EstadoPelea = "abierta" | "peleando" | "terminada" | "devuelta";

export interface Pelea {
  id: string;
  a: FighterId;
  b: FighterId;
  cuotas: [number, number];
  canal: string | null;
  mensaje: string | null;
  estado: EstadoPelea;
  ganador: FighterId | null;
  creadaAt: number;
  cierraAt: number;
}

export interface Apuesta {
  userId: string;
  lado: FighterId;
  cantidad: number;
  pago: number;
  /** La aseguro con el Seguro de Gakupo (mercado negro): si pierde, se le devuelve completa. */
  seguro: boolean;
}

/** El Seguro de Gakupo (src/mercado/): usos, gastar uno y devolverlo si la pelea se cancela. */
export interface SeguroPort {
  usos(userId: string): number;
  consume(userId: string): boolean;
  devolver(userId: string): void;
}

export interface Bando {
  monto: number;
  papus: number;
}

export type BetResult = { ok: true; total: number; lado: FighterId; cuota: number; monedas: number } | { ok: false; motivo: string };

export interface Liquidacion {
  pelea: Pelea;
  /** 1vs1 o 2vs2 (si los lados son equipos, "teto+miku"). */
  resultado: Resultado | ResultadoEquipos;
  /** Quien acerto (pago = lo que recibio, apuesta incluida), de mayor a menor pago. */
  ganadores: Apuesta[];
  /** Quien fallo; las aseguradas ya recibieron su apuesta de vuelta (pago = lo devuelto). */
  perdedores: Apuesta[];
}

export interface PeleaServiceDeps {
  db: Db;
  settings: PeleaSettings;
  coins: CoinService;
  /** Seguro de Gakupo del mercado negro (sin mercado, no hay seguros). */
  seguro?: SeguroPort;
  now?: () => number;
  rnd?: () => number;
}

interface Row {
  id: string;
  a: string;
  b: string;
  cuota_a: number;
  cuota_b: number;
  canal: string | null;
  mensaje: string | null;
  estado: EstadoPelea;
  ganador: string | null;
  creada_at: number;
  cierra_at: number;
}

const toPelea = (r: Row): Pelea => ({
  id: r.id,
  a: r.a as FighterId,
  b: r.b as FighterId,
  cuotas: [r.cuota_a, r.cuota_b],
  canal: r.canal,
  mensaje: r.mensaje,
  estado: r.estado,
  ganador: r.ganador as FighterId | null,
  creadaAt: r.creada_at,
  cierraAt: r.cierra_at,
});

export class PeleaService {
  private readonly now: () => number;
  private readonly rnd: () => number;
  /** Probabilidad de ganar de cada pareja (izquierda vs derecha): se simula una vez por pareja. */
  private readonly chances = new Map<string, number>();
  /** Pelea ya simulada (entre que se cierran las apuestas y se paga). */
  private readonly results = new Map<string, Resultado | ResultadoEquipos>();

  /** Beneficios de boda (1 dic. 2026): Gakupo devuelve la mitad de lo perdido y apostar por tu espos@ paga más. */
  boda?: BodaPort;

  constructor(private readonly d: PeleaServiceDeps) {
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  get settings(): PeleaSettings {
    return this.d.settings;
  }

  /** Conecta el Seguro de Gakupo (el mercado negro se crea despues). */
  useSeguro(port: SeguroPort): void {
    this.d.seguro = port;
  }

  /** Usos del Seguro de Gakupo que le quedan (0 sin mercado). */
  seguroUsos(userId: string): number {
    return this.d.seguro?.usos(userId) ?? 0;
  }

  /**
   * Asegura su apuesta de una pelea abierta con el Seguro de Gakupo (gasta un uso). Cubre todo lo apostado, tambien lo
   * que sume despues. Una vez por pelea.
   */
  insure(id: string, userId: string): { ok: true; usos: number } | { ok: false; motivo: string } {
    const p = this.get(id);
    if (!p || p.estado !== "abierta" || this.now() >= p.cierraAt) return { ok: false, motivo: "Las apuestas de esta pelea ya se cerraron. ⚔️" };
    return transaction(this.d.db, () => {
      const mine = this.betOf(id, userId);
      if (!mine) return { ok: false as const, motivo: "Primero apuesta: el seguro cubre tu apuesta de esta pelea." };
      if (mine.seguro) return { ok: false as const, motivo: "Tu apuesta ya está asegurada. 🍆" };
      if (!this.d.seguro?.consume(userId)) return { ok: false as const, motivo: "No te quedan usos del Seguro de Gakupo (se compra en el mercado negro)." };
      this.d.db.prepare("UPDATE apuestas SET seguro = 1 WHERE pelea = ? AND user_id = ?").run(id, userId);
      return { ok: true as const, usos: this.seguroUsos(userId) };
    });
  }

  /** Vocaloids que pelean (los de la config, sin los jefes propios de la raid). */
  get fighters(): FighterId[] {
    return Object.keys(this.d.settings.luchadores).filter((id) => this.d.settings.luchadores[id]!.grupo !== "jefe") as FighterId[];
  }

  /** Frase del especial escrita por un Papu y aprobada (taller, PLAN §2): reemplaza la del luchador. False si no pelea. */
  setEspecial(id: FighterId, texto: string): boolean {
    const l = this.d.settings.luchadores[id];
    if (!l) return false;
    l.movimientos.especial.texto = texto;
    return true;
  }

  fighter(id: FighterId): Luchador {
    const l = this.d.settings.luchadores[id];
    if (!l) throw new Error(`${id} no pelea (no está en config/peleas.json)`);
    return l;
  }

  /** Los luchadores de un lado: uno (1vs1) o los dos de un equipo ("teto+miku"). */
  side(id: FighterId): Luchador[] {
    return miembros(id).map((x) => this.fighter(x));
  }

  /** Probabilidad de que gane `a` contra `b` (luchadores o equipos). */
  chance(a: FighterId, b: FighterId): number {
    const key = `${a}|${b}`;
    let p = this.chances.get(key) ?? (this.chances.has(`${b}|${a}`) ? 1 - this.chances.get(`${b}|${a}`)! : undefined);
    if (p === undefined) {
      p = esEquipo(a) ? winChanceTeams(this.d.settings, this.side(a), this.side(b), this.rnd) : winChance(this.d.settings, this.fighter(a), this.fighter(b), this.rnd);
      this.chances.set(key, p);
    }
    return p;
  }

  odds(a: FighterId, b: FighterId): [number, number] {
    const p = this.chance(a, b);
    return [oddsFor(this.d.settings, p), oddsFor(this.d.settings, 1 - p)];
  }

  // ───────────────────────── abrir ─────────────────────────

  private row(id: string): Row | undefined {
    return this.d.db.prepare("SELECT * FROM peleas WHERE id = ?").get(id) as unknown as Row | undefined;
  }

  get(id: string): Pelea | null {
    const r = this.row(id);
    return r ? toPelea(r) : null;
  }

  /** La pelea en curso (abierta o peleando), si hay. Solo hay una a la vez. */
  active(): Pelea | null {
    const r = this.d.db.prepare("SELECT * FROM peleas WHERE estado IN ('abierta', 'peleando') ORDER BY creada_at DESC LIMIT 1").get() as unknown as Row | undefined;
    return r ? toPelea(r) : null;
  }

  /** La pareja de la ultima pelea (para no repetirla en la siguiente automatica). */
  lastPair(): [FighterId, FighterId] | null {
    const r = this.d.db.prepare("SELECT a, b FROM peleas ORDER BY creada_at DESC LIMIT 1").get() as { a: string; b: string } | undefined;
    return r ? [r.a as FighterId, r.b as FighterId] : null;
  }

  /**
   * Abre una pelea (apuestas abiertas por `apuestas.minutos`). null si ya hay otra en curso. Los lados son dos
   * luchadores (1vs1) o dos equipos de dos (2vs2, "teto+miku"), sin nadie repetido.
   */
  open(a: FighterId, b: FighterId, canal: string | null): Pelea | null {
    const todos = [...miembros(a), ...miembros(b)];
    if (miembros(a).length !== miembros(b).length || miembros(a).length > 2) throw new Error("una pelea es 1vs1 o 2vs2");
    if (new Set(todos).size !== todos.length) throw new Error("un luchador no pelea contra sí mismo ni dos veces");
    for (const x of todos) this.fighter(x);
    if (this.active()) return null;
    const [ca, cb] = this.odds(a, b);
    const t = this.now();
    const id = randomBytes(5).toString("hex");
    this.d.db
      .prepare("INSERT INTO peleas (id, a, b, cuota_a, cuota_b, canal, creada_at, cierra_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, a, b, ca, cb, canal, t, t + this.d.settings.apuestas.minutos * 60_000);
    return this.get(id);
  }

  /** Guarda el relato completo de la pelea (para «📜 Ver relato»). */
  setRelato(id: string, relato: string): void {
    this.d.db.prepare("UPDATE peleas SET relato = ? WHERE id = ?").run(relato, id);
  }

  /** El relato completo de una pelea (null si no existe o aún no termina). */
  relato(id: string): string | null {
    return (this.d.db.prepare("SELECT relato FROM peleas WHERE id = ?").get(id) as { relato: string | null } | undefined)?.relato ?? null;
  }

  setMessage(id: string, canal: string, mensaje: string): void {
    this.d.db.prepare("UPDATE peleas SET canal = ?, mensaje = ? WHERE id = ?").run(canal, mensaje, id);
  }

  // ───────────────────────── apostar ─────────────────────────

  /** Shaulitas de un Papu (lo unico que se apuesta). */
  coinsOf(userId: string): number {
    return this.d.coins.wallet(userId).monedas;
  }

  bets(id: string): Apuesta[] {
    return (this.d.db.prepare("SELECT user_id, lado, cantidad, pago, seguro FROM apuestas WHERE pelea = ? ORDER BY at").all(id) as { user_id: string; lado: string; cantidad: number; pago: number; seguro: number }[]).map((r) => ({
      userId: r.user_id,
      lado: r.lado as FighterId,
      cantidad: r.cantidad,
      pago: r.pago,
      seguro: !!r.seguro,
    }));
  }

  betOf(id: string, userId: string): Apuesta | null {
    return this.bets(id).find((x) => x.userId === userId) ?? null;
  }

  /** Lo apostado a cada lado. */
  totals(p: Pelea): [Bando, Bando] {
    const out: [Bando, Bando] = [
      { monto: 0, papus: 0 },
      { monto: 0, papus: 0 },
    ];
    for (const x of this.bets(p.id)) {
      const k = x.lado === p.a ? 0 : 1;
      out[k].monto += x.cantidad;
      out[k].papus++;
    }
    return out;
  }

  /** Apuesta (o suma a su apuesta) `cantidad` Shaulitas a `lado`. */
  bet(id: string, userId: string, lado: FighterId, cantidad: number): BetResult {
    const p = this.get(id);
    if (!p || p.estado !== "abierta" || this.now() >= p.cierraAt) return { ok: false, motivo: "Las apuestas de esta pelea ya se cerraron. ⚔️" };
    if (lado !== p.a && lado !== p.b) return { ok: false, motivo: esEquipo(p.a) ? "Ese equipo no está en esta pelea." : "Ese Vocaloid no está en esta pelea." };
    const prev = this.betOf(id, userId);
    if (prev && prev.lado !== lado) return { ok: false, motivo: esEquipo(p.a) ? "Ya apostaste por el otro equipo: en cada pelea se apuesta a uno solo." : "Ya apostaste por el otro Vocaloid: en cada pelea se apuesta a uno solo." };
    const ganadas = this.d.coins.wallet(userId).monedas;
    const check = checkBet(this.d.settings, cantidad, prev?.cantidad ?? 0, ganadas);
    if (!check.ok) return check;
    return transaction(this.d.db, () => {
      const w = this.d.coins.spend(userId, cantidad, `apuesta pelea ${id}`);
      if (!w) return { ok: false as const, motivo: "No te alcanzan las Shaulitas." };
      this.d.db
        .prepare("INSERT INTO apuestas (pelea, user_id, lado, cantidad, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(pelea, user_id) DO UPDATE SET cantidad = cantidad + excluded.cantidad")
        .run(id, userId, lado, cantidad, this.now());
      return { ok: true as const, total: check.total, lado, cuota: lado === p.a ? p.cuotas[0] : p.cuotas[1], monedas: w.monedas };
    });
  }

  // ───────────────────────── pelear y pagar ─────────────────────────

  /** Cierra las apuestas y simula la pelea (el resultado se guarda hasta pagar). null si ya no esta abierta. */
  fight(id: string): Resultado | ResultadoEquipos | null {
    const p = this.get(id);
    if (!p || p.estado !== "abierta") return null;
    const r = esEquipo(p.a) ? simulateTeams(this.d.settings, this.side(p.a), this.side(p.b), this.rnd) : simulate(this.d.settings, this.fighter(p.a), this.fighter(p.b), this.rnd);
    this.d.db.prepare("UPDATE peleas SET estado = 'peleando', ganador = ?, turnos = ? WHERE id = ?").run(r.ganador === 0 ? p.a : p.b, r.turnos.length, id);
    this.results.set(id, r);
    return r;
  }

  /** Paga a quien acerto (apuesta × cuota, en Shaulitas) y cierra la pelea. Se llama al terminar de mostrarla. */
  settle(id: string): Liquidacion | null {
    const p = this.get(id);
    const r = this.results.get(id);
    if (!p || p.estado !== "peleando" || !r || !p.ganador) return null;
    const cuota = p.ganador === p.a ? p.cuotas[0] : p.cuotas[1];
    const ganadores: Apuesta[] = [];
    const perdedores: Apuesta[] = [];
    transaction(this.d.db, () => {
      for (const x of this.bets(id)) {
        if (x.lado !== p.ganador) {
          // Seguro de Gakupo: se le devuelve completa.
          if (x.seguro) {
            this.d.coins.adjust(x.userId, "monedas", x.cantidad, `pelea ${id} perdida (Seguro de Gakupo)`);
            this.d.db.prepare("UPDATE apuestas SET pago = ? WHERE pelea = ? AND user_id = ?").run(x.cantidad, id, x.userId);
            perdedores.push({ ...x, pago: x.cantidad });
            continue;
          }
          // Casado con Gakupo (beneficio de boda, 1 dic. 2026): le devuelve una parte.
          const vuelve = Math.floor(x.cantidad * (this.boda?.valor(x.userId, "gakupo", "devuelve") ?? 0));
          if (vuelve > 0) {
            this.d.coins.adjust(x.userId, "monedas", vuelve, `pelea ${id} perdida (boda con Gakupo)`);
            this.d.db.prepare("UPDATE apuestas SET pago = ? WHERE pelea = ? AND user_id = ?").run(vuelve, id, x.userId);
            perdedores.push({ ...x, pago: vuelve });
          } else perdedores.push(x);
          continue;
        }
        // Apostó por su espos@: paga un poco más (beneficio de boda).
        const base = payout(x.cantidad, cuota);
        const pago = base + Math.floor(base * (this.boda?.apuestaEspos(x.userId, x.lado) ?? 0));
        this.d.coins.adjust(x.userId, "monedas", pago, `pelea ${id} ganada`);
        this.d.db.prepare("UPDATE apuestas SET pago = ? WHERE pelea = ? AND user_id = ?").run(pago, id, x.userId);
        ganadores.push({ ...x, pago });
      }
      this.d.db.prepare("UPDATE peleas SET estado = 'terminada', terminada_at = ? WHERE id = ?").run(this.now(), id);
    });
    this.results.delete(id);
    ganadores.sort((x, y) => y.pago - x.pago);
    perdedores.sort((x, y) => y.cantidad - x.cantidad);
    return { pelea: { ...p, estado: "terminada" }, resultado: r, ganadores, perdedores };
  }

  /**
   * Peleas que quedaron a medias (el bot se reinicio): devuelve lo apostado a cada Papu y las marca 'devuelta'.
   * Se llama al arrancar, antes de abrir otra.
   */
  recover(): { pelea: Pelea; devueltas: Apuesta[] }[] {
    const rows = this.d.db.prepare("SELECT * FROM peleas WHERE estado IN ('abierta', 'peleando')").all() as unknown as Row[];
    return rows.map((row) =>
      transaction(this.d.db, () => {
        const devueltas = this.bets(row.id);
        for (const x of devueltas) {
          this.d.coins.adjust(x.userId, "monedas", x.cantidad, `pelea ${row.id} cancelada (devolución)`);
          // El Seguro de Gakupo no se uso: vuelve su uso.
          if (x.seguro) this.d.seguro?.devolver(x.userId);
        }
        this.d.db.prepare("UPDATE peleas SET estado = 'devuelta', terminada_at = ? WHERE id = ?").run(this.now(), row.id);
        this.results.delete(row.id);
        return { pelea: toPelea({ ...row, estado: "devuelta" }), devueltas };
      }),
    );
  }

  /** GyroP cancela la pelea en curso (antes del final): se devuelve todo. */
  cancel(): { pelea: Pelea; devueltas: Apuesta[] } | null {
    const p = this.active();
    if (!p) return null;
    return this.recover().find((x) => x.pelea.id === p.id) ?? null;
  }
}
