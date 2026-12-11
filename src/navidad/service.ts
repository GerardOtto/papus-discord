// Cajitas sorpresa de Navidad (GyroP, 10 dic. 2026; config/navidad.json). Todo el estado vive en SQLite (tablas cajas,
// cajas_registro, navidad_sueltas y navidad_tomas) y en kv (las horas de los regalos bajo el árbol), así un reinicio no
// olvida nada. Sin Discord: src/discord/navidad.ts muestra /cajas, publica los regalos y avisa.
//
// Se ganan solo jugando (misiones de la ruleta, raid, regalos bajo el árbol, Nochebuena, fabricar y el premio secreto de
// regalar), nunca pagando (regla 1). Las «propias» son las que ganó el Papu; las «recibidas» (regaladas o por
// intercambio) no cuentan para el premio secreto, así dos amigos no se pasan las mismas cajas para cobrarlo.
import type { TipoSobre } from "../coins/rules";
import { kvGet, kvSet, transaction, type Db } from "../db/database";
import { progress, type LevelSettings } from "../levels/rules";
import type { LevelChange } from "../levels/service";
import { dayStart } from "../mercado/rules";
import { dayKey } from "../time";
import { cajaAlAzar, enNavidad, horasSueltas, nombreCaja, premiosDe, SOBRE_NOMBRE, sortear, TAMANOS, vigentes, fmtNavidad as fmt, type NavidadSettings, type PremioCaja, type Tamano } from "./rules";

export interface NavidadDeps {
  db: Db;
  settings: NavidadSettings;
  /** Zona del día de la cuota (Chile): fechas de ganar y de vencer. */
  timeZone: string;
  coins: {
    adjust(userId: string, bolsillo: "monedas", cantidad: number, motivo: string): unknown;
    giveSobres(userId: string, tipo: TipoSobre, n: number): void;
    /** Carbón: la insignia (se la pone si tiene lugar) y el título de la lista de niños malos. */
    giftBadge?(userId: string, objetoId: string, origen: string): unknown;
    grant?(userId: string, objetoId: string, origen: string): boolean;
    transferObjeto?(fromId: string, toId: string, objetoId: string, origen: string): boolean;
  };
  levels: {
    settings: LevelSettings;
    store: { get(userId: string): { xp: number; prestige: number } };
    grant(userId: string, amount: number, at?: number, exento?: boolean): { xp: number; change: LevelChange | null };
    overflowXp(userId: string, units: number): number;
  };
  quota: { grant(userId: string, units: number, now?: Date): { added: number; overflow: number } };
  /** Tiradas de la ruleta de hoy (sin ruleta, ese premio se vuelve Shaulitas). */
  roulette?: { giftSpin(userId: string, t?: number): void } | null;
  /** Consumibles del mercado negro (sin mercado, ese premio se vuelve Shaulitas). */
  mercado?: { darUsos(userId: string, objetoId: string, n: number, detalle?: unknown): boolean; byId: Map<string, { nombre: string; emoji: string }> } | null;
  now?: () => number;
  rnd?: () => number;
}

export interface Inventario {
  propias: number;
  recibidas: number;
  total: number;
}

/** Lo que dio un premio al abrir una caja. */
export interface Abierto {
  premio: PremioCaja;
  /** Para mostrar: «⭐ 120 XP». */
  texto: string;
  xp: number;
  change: LevelChange | null;
}

/** Lo que dejó el carbón al abrir una caja. */
export interface CarbonAbierto {
  /** Carbones de esta caja. */
  n: number;
  /** Carbones que lleva en total. */
  total: number;
  /** Recibió ahora la insignia (su primer carbón). */
  insignia: boolean;
  /** Se llevó ahora el título «#1 en la lista de niños malos». */
  titulo: boolean;
  /** A quién se lo quitó (null si nadie lo tenía o ya era suyo). */
  quitadoA: string | null;
}

export type RegaloFail = "a_ti" | "sin_cajas" | "vencidas" | "apagado";
export type TomaFail = "no_existe" | "tomada" | "vencida" | "tope" | "ya_tienes";

export interface Suelta {
  id: number;
  tipo: "suelta" | "nochebuena";
  bot: string;
  canal: string;
  mensaje: string | null;
  caja: Tamano;
  creadaAt: number;
  venceAt: number;
  ganador: string | null;
}

/** Precio de reemplazo de los premios que no se pueden dar (tirada sin ruleta, consumible sin mercado). */
const REEMPLAZO = 50;
const fila = (r: Record<string, unknown>): Suelta => ({
  id: r.id as number,
  tipo: r.tipo as Suelta["tipo"],
  bot: r.bot as string,
  canal: r.canal as string,
  mensaje: (r.mensaje as string | null) ?? null,
  caja: r.caja as Tamano,
  creadaAt: r.creada_at as number,
  venceAt: r.vence_at as number,
  ganador: (r.ganador as string | null) ?? null,
});

export class NavidadService {
  private readonly now: () => number;
  private readonly rnd: () => number;

  constructor(private readonly d: NavidadDeps) {
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  get settings(): NavidadSettings {
    return this.d.settings;
  }

  dia(t = this.now()): string {
    return dayKey(new Date(t), this.d.timeZone);
  }

  /** ¿Se ganan cajas hoy? */
  ganando(t = this.now()): boolean {
    return enNavidad(this.d.settings, this.dia(t));
  }

  /** ¿Se pueden abrir, regalar y cambiar hoy? */
  abiertas(t = this.now()): boolean {
    return this.d.settings.activo && vigentes(this.d.settings, this.dia(t));
  }

  nombre(t: Tamano, n?: number): string {
    return nombreCaja(this.d.settings, t, n);
  }

  // ───────────────────────── inventario ─────────────────────────

  private row(userId: string, t: Tamano): { propias: number; recibidas: number } {
    return (this.d.db.prepare("SELECT propias, recibidas FROM cajas WHERE user_id = ? AND tamano = ?").get(userId, t) as { propias: number; recibidas: number } | undefined) ?? { propias: 0, recibidas: 0 };
  }

  /** Las que tiene de un tamaño (0 si ya vencieron). */
  de(userId: string, t: Tamano, now = this.now()): Inventario {
    if (!this.abiertas(now)) return { propias: 0, recibidas: 0, total: 0 };
    const r = this.row(userId, t);
    return { ...r, total: r.propias + r.recibidas };
  }

  inventario(userId: string, now = this.now()): Record<Tamano, Inventario> {
    return Object.fromEntries(TAMANOS.map((t) => [t, this.de(userId, t, now)])) as Record<Tamano, Inventario>;
  }

  total(userId: string, now = this.now()): number {
    return TAMANOS.reduce((a, t) => a + this.de(userId, t, now).total, 0);
  }

  private sumar(userId: string, t: Tamano, n: number, campo: "propias" | "recibidas"): void {
    this.d.db
      .prepare(`INSERT INTO cajas (user_id, tamano, ${campo}) VALUES (?, ?, ?) ON CONFLICT(user_id, tamano) DO UPDATE SET ${campo} = ${campo} + excluded.${campo}`)
      .run(userId, t, n);
  }

  /** Quita `n` cajas (primero de `primero`). Devuelve cuántas salieron de cada lado, o null si no tiene tantas. */
  private quitar(userId: string, t: Tamano, n: number, primero: "propias" | "recibidas"): { propias: number; recibidas: number } | null {
    const r = this.row(userId, t);
    if (r.propias + r.recibidas < n) return null;
    const otro = primero === "propias" ? "recibidas" : "propias";
    const a = Math.min(n, r[primero]);
    const out = { [primero]: a, [otro]: n - a } as { propias: number; recibidas: number };
    this.d.db.prepare("UPDATE cajas SET propias = propias - ?, recibidas = recibidas - ? WHERE user_id = ? AND tamano = ?").run(out.propias, out.recibidas, userId, t);
    return out;
  }

  private log(userId: string, t: Tamano, accion: string, n: number, extra: { otro?: string; origen?: string; cuenta?: boolean; detalle?: unknown } = {}): void {
    this.d.db
      .prepare("INSERT INTO cajas_registro (user_id, tamano, accion, n, otro, origen, cuenta, detalle, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(userId, t, accion, n, extra.otro ?? null, extra.origen ?? null, extra.cuenta ? 1 : 0, extra.detalle === undefined ? null : JSON.stringify(extra.detalle), this.now());
  }

  /**
   * Le da cajas ganadas (propias). Fuera de los días de Navidad no da nada, salvo con `siempre` (regalos bajo el árbol
   * y Nochebuena, que ya se programan solo en esos días, y el premio secreto, que sale mientras se pueda regalar).
   */
  dar(userId: string, t: Tamano, n: number, origen: string, now = this.now(), siempre = false): number {
    if (n <= 0 || !(siempre ? this.abiertas(now) : this.ganando(now))) return 0;
    transaction(this.d.db, () => {
      this.sumar(userId, t, n, "propias");
      this.log(userId, t, "gana", n, { origen });
    });
    return n;
  }

  // ───────────────────────── abrir ─────────────────────────

  /** Abre una caja (primero las recibidas: las propias quedan para regalar). */
  abrir(userId: string, t: Tamano, now = this.now()): { ok: true; premios: Abierto[]; quedan: number; carbon: CarbonAbierto | null } | { ok: false; motivo: "sin_cajas" | "vencidas" | "apagado" } {
    if (!this.d.settings.activo) return { ok: false, motivo: "apagado" };
    if (!this.abiertas(now)) return { ok: false, motivo: "vencidas" };
    return transaction(this.d.db, () => {
      if (!this.quitar(userId, t, 1, "recibidas")) return { ok: false as const, motivo: "sin_cajas" as const };
      const premios = premiosDe(this.d.settings, t, this.rnd).map((p) => this.aplicar(userId, p, now));
      this.log(userId, t, "abre", 1, { detalle: premios.map((p) => p.texto) });
      const n = premios.filter((p) => p.premio.tipo === "carbon").length;
      const carbon = n ? this.carbon(userId, t, n) : null;
      return { ok: true as const, premios, quedan: this.de(userId, t, now).total, carbon };
    });
  }

  private aplicar(userId: string, p: PremioCaja, now: number): Abierto {
    const motivo = "cajita de Navidad";
    const xpDe = (amount: number) => this.d.levels.grant(userId, amount, now, true);
    switch (p.tipo) {
      case "xp": {
        const rec = this.d.levels.store.get(userId);
        const { needed } = progress(this.d.levels.settings, rec.xp, rec.prestige);
        const r = xpDe(Math.round(Math.max(this.d.settings.xpMinima, p.porcentaje * needed)));
        return { premio: p, texto: `⭐ **${fmt(r.xp)}** XP`, xp: r.xp, change: r.change };
      }
      case "monedas":
        this.d.coins.adjust(userId, "monedas", p.valor, motivo);
        return { premio: p, texto: `🪙 **${fmt(p.valor)}** Shaulitas`, xp: 0, change: null };
      case "sobre":
        this.d.coins.giveSobres(userId, p.sobre, p.valor);
        return { premio: p, texto: `🎴 **${p.valor}** ${SOBRE_NOMBRE[p.sobre][p.valor === 1 ? 0 : 1]} (ábrelo en /tienda)`, xp: 0, change: null };
      case "cuota": {
        const { added, overflow } = this.d.quota.grant(userId, p.valor, new Date(now));
        const r = overflow > 0 ? xpDe(this.d.levels.overflowXp(userId, overflow)) : { xp: 0, change: null };
        const partes = [added ? `💌 **${added}** ${added === 1 ? "mensaje extra" : "mensajes extra"} con los Vocaloids (hoy)` : "", r.xp ? `⭐ **${fmt(r.xp)}** XP (tu cuota ya estaba llena)` : ""];
        return { premio: p, texto: partes.filter(Boolean).join(" y "), xp: r.xp, change: r.change };
      }
      case "tirada":
        if (!this.d.roulette) break;
        for (let k = 0; k < p.valor; k++) this.d.roulette.giftSpin(userId, now);
        return { premio: p, texto: `🎰 **${p.valor}** ${p.valor === 1 ? "tirada" : "tiradas"} de la ruleta (hoy, en /ruleta)`, xp: 0, change: null };
      case "carbon":
        return { premio: p, texto: "🪨 **Carbón**… te portaste mal este año", xp: 0, change: null };
      case "consumible": {
        const o = this.d.mercado?.byId.get(p.id);
        if (!o || !this.d.mercado!.darUsos(userId, p.id, p.valor, { cajita: true })) break;
        return { premio: p, texto: `${o.emoji} **${p.valor}** ${p.valor === 1 ? "uso" : "usos"} de ${o.nombre} (en /consumibles)`, xp: 0, change: null };
      }
    }
    // Sin ruleta o sin mercado: Shaulitas en su lugar (nunca sale vacío).
    const v = REEMPLAZO * ("valor" in p ? p.valor : 1);
    this.d.coins.adjust(userId, "monedas", v, motivo);
    return { premio: p, texto: `🪙 **${fmt(v)}** Shaulitas`, xp: 0, change: null };
  }

  // ───────────────────────── carbón y la lista de niños malos ─────────────────────────

  /** Carbones que sacó un Papu (de todas sus cajas). */
  carbones(userId: string): number {
    return (this.d.db.prepare("SELECT COALESCE(SUM(n), 0) AS n FROM cajas_registro WHERE user_id = ? AND accion = 'carbon'").get(userId) as { n: number }).n;
  }

  /** La lista de niños malos: quienes más carbón sacaron (en empate, quien llegó antes). */
  listaNinosMalos(limit = 5): { userId: string; n: number }[] {
    return (
      this.d.db
        .prepare("SELECT user_id, SUM(n) AS n, MAX(at) AS ultimo FROM cajas_registro WHERE accion = 'carbon' GROUP BY user_id HAVING n > 0 ORDER BY n DESC, ultimo ASC LIMIT ?")
        .all(limit) as { user_id: string; n: number }[]
    ).map((r) => ({ userId: r.user_id, n: r.n }));
  }

  /** Quien tiene ahora el título de la lista de niños malos (null si nadie). */
  ninoMasMalo(): string | null {
    const c = this.d.settings.carbon;
    if (!c) return null;
    const r = this.d.db.prepare("SELECT user_id FROM inventario WHERE objeto_id = ? LIMIT 1").get(c.titulo) as { user_id: string } | undefined;
    return r?.user_id ?? null;
  }

  /** Anota el carbón, da la insignia del primero y pasa el título si ahora es quien más tiene (en empate se queda). */
  private carbon(userId: string, t: Tamano, n: number): CarbonAbierto {
    this.log(userId, t, "carbon", n);
    const total = this.carbones(userId);
    const c = this.d.settings.carbon;
    const out: CarbonAbierto = { n, total, insignia: false, titulo: false, quitadoA: null };
    if (!c) return out;
    if (total === n && this.d.coins.giftBadge) out.insignia = !!this.d.coins.giftBadge(userId, c.insignia, "carbón de Navidad");
    const dueno = this.ninoMasMalo();
    if (dueno === userId) return out;
    if (!dueno) out.titulo = this.d.coins.grant?.(userId, c.titulo, "lista de niños malos") ?? false;
    else if (total > this.carbones(dueno) && this.d.coins.transferObjeto?.(dueno, userId, c.titulo, "lista de niños malos")) {
      out.titulo = true;
      out.quitadoA = dueno;
    }
    return out;
  }

  // ───────────────────────── regalar, fabricar, intercambiar ─────────────────────────

  /**
   * Le regala una caja a otro Papu, gratis. Sale primero de las propias. `cuenta`: si quien la recibe sirve para el
   * premio secreto (nivel y días en el servidor; lo revisa Discord). Cada `regalos.cada` regalos que cuentan, una caja
   * al azar de `regalos.premio` (SECRETO: no se anuncia). `bono` = la caja del premio, si tocó.
   */
  regalar(fromId: string, toId: string, t: Tamano, cuenta: boolean, now = this.now()): { ok: true; bono: Tamano | null; quedan: number } | { ok: false; motivo: RegaloFail } {
    if (!this.d.settings.activo) return { ok: false, motivo: "apagado" };
    if (fromId === toId) return { ok: false, motivo: "a_ti" };
    if (!this.abiertas(now)) return { ok: false, motivo: "vencidas" };
    return transaction(this.d.db, () => {
      const q = this.quitar(fromId, t, 1, "propias");
      if (!q) return { ok: false as const, motivo: "sin_cajas" as const };
      this.sumar(toId, t, 1, "recibidas");
      const suma = cuenta && q.propias > 0;
      this.log(fromId, t, "regala", 1, { otro: toId, cuenta: suma });
      this.log(toId, t, "recibe", 1, { otro: fromId });
      const bono = suma ? this.bono(fromId) : null;
      return { ok: true as const, bono, quedan: this.de(fromId, t, now).total };
    });
  }

  /** Regalos que cuentan para el premio secreto y premios ya dados. */
  secreto(userId: string): { cuentan: number; bonos: number } {
    const c = this.d.db.prepare("SELECT COALESCE(SUM(CASE WHEN accion = 'regala' AND cuenta = 1 THEN n END), 0) AS cuentan, COALESCE(SUM(CASE WHEN accion = 'bono' THEN 1 END), 0) AS bonos FROM cajas_registro WHERE user_id = ?").get(userId) as {
      cuentan: number;
      bonos: number;
    };
    return c;
  }

  private bono(userId: string): Tamano | null {
    const { cuentan, bonos } = this.secreto(userId);
    if (Math.floor(cuentan / this.d.settings.regalos.cada) <= bonos) return null;
    const t = cajaAlAzar(this.d.settings.regalos.premio, this.rnd);
    this.sumar(userId, t, 1, "propias");
    this.log(userId, t, "bono", 1, { origen: "regalar" });
    return t;
  }

  /** Fabrica: `necesita` cajas de un tamaño se vuelven 1 más grande (propia solo si todas las que usó eran propias). */
  fabricar(userId: string, t: Tamano, now = this.now()): { ok: true; da: Tamano; usadas: number } | { ok: false; motivo: "no_se_fabrica" | "faltan" | "vencidas" } {
    const f = this.d.settings.fabricar[t];
    if (!f) return { ok: false, motivo: "no_se_fabrica" };
    if (!this.abiertas(now)) return { ok: false, motivo: "vencidas" };
    return transaction(this.d.db, () => {
      const q = this.quitar(userId, t, f.necesita, "propias");
      if (!q) return { ok: false as const, motivo: "faltan" as const };
      this.sumar(userId, f.da, 1, q.recibidas ? "recibidas" : "propias");
      this.log(userId, t, "fabrica", f.necesita, { detalle: { da: f.da } });
      return { ok: true as const, da: f.da, usadas: f.necesita };
    });
  }

  /** Intercambio (/intercambio): pasa cajas de un Papu a otro; llegan como recibidas. False si no tiene tantas. */
  transfer(fromId: string, toId: string, t: Tamano, n: number, now = this.now()): boolean {
    if (n <= 0) return true;
    if (!this.abiertas(now)) return false;
    return transaction(this.d.db, () => {
      if (!this.quitar(fromId, t, n, "recibidas")) return false;
      this.sumar(toId, t, n, "recibidas");
      this.log(fromId, t, "intercambio", -n, { otro: toId });
      this.log(toId, t, "intercambio", n, { otro: fromId });
      return true;
    });
  }

  /** Para /intercambio: cada tamaño se cambia como un consumible «caja-<tamaño>». */
  consumiblesExtra(): { id: string; nombre: string; emoji: string; usos: (userId: string) => number; transfer: (fromId: string, toId: string, n: number) => boolean }[] {
    return TAMANOS.map((t) => ({
      id: `caja-${t}`,
      nombre: this.d.settings.cajas[t].nombre,
      emoji: this.d.settings.cajas[t].emoji,
      usos: (userId: string) => this.de(userId, t).total,
      transfer: (fromId: string, toId: string, n: number) => this.transfer(fromId, toId, t, n),
    }));
  }

  /** Después de `vencen`: borra las cajas sin abrir (queda en el registro). Devuelve cuántas se borraron. */
  vencer(now = this.now()): number {
    if (vigentes(this.d.settings, this.dia(now))) return 0;
    return transaction(this.d.db, () => {
      const rows = this.d.db.prepare("SELECT user_id, tamano, propias + recibidas AS n FROM cajas WHERE propias + recibidas > 0").all() as { user_id: string; tamano: Tamano; n: number }[];
      for (const r of rows) this.log(r.user_id, r.tamano, "vence", r.n);
      this.d.db.prepare("DELETE FROM cajas").run();
      return rows.reduce((a, r) => a + r.n, 0);
    });
  }

  // ───────────────────────── misiones y raid ─────────────────────────

  /** Misiones de la ruleta cumplidas en Navidad: una caja por misión. Devuelve la caja (o null fuera de Navidad). */
  porMisiones(userId: string, n: number, now = this.now()): Tamano | null {
    const m = this.d.settings.misiones;
    return m && this.dar(userId, m.caja, n, "misión de la ruleta", now) ? m.caja : null;
  }

  /** Raid acertada en Navidad: una caja a cada uno. Devuelve la caja (o null fuera de Navidad). */
  porRaid(userIds: string[], now = this.now()): Tamano | null {
    const r = this.d.settings.raid;
    if (!r || !userIds.length || !this.ganando(now)) return null;
    for (const u of userIds) this.dar(u, r.caja, 1, "raid", now);
    return r.caja;
  }

  // ───────────────────────── regalos bajo el árbol y Nochebuena ─────────────────────────

  /** Día en la zona de los regalos bajo el árbol (México). */
  private diaSueltas(now: number): string {
    return dayKey(new Date(now), this.d.settings.sueltas?.zona ?? this.d.timeZone);
  }

  /** Las horas de hoy (se sortean la primera vez que se piden y quedan guardadas). Vacío fuera de Navidad. */
  horasDeHoy(now = this.now()): number[] {
    const su = this.d.settings.sueltas;
    if (!su || !this.d.settings.activo) return [];
    const day = this.diaSueltas(now);
    if (!enNavidad(this.d.settings, day)) return [];
    const key = `navidad:sueltas:${day}`;
    const raw = kvGet(this.d.db, key);
    if (raw) return (JSON.parse(raw) as { horas: number[] }).horas;
    const horas = horasSueltas(dayStart(day, su.zona), su, this.rnd);
    kvSet(this.d.db, key, JSON.stringify({ horas, hechas: 0 }));
    return horas;
  }

  /**
   * ¿Toca soltar un regalo ahora? Devuelve la caja, el bot y el canal (al azar) y lo da por hecho; null si no toca. Las
   * horas que pasaron con el bot apagado se sueltan de a una (como mucho una por llamada).
   */
  proximaSuelta(now = this.now(), botsActivos?: ReadonlySet<string>): { caja: Tamano; bot: string; canal: string } | null {
    const su = this.d.settings.sueltas;
    const horas = this.horasDeHoy(now);
    if (!su || !horas.length) return null;
    const key = `navidad:sueltas:${this.diaSueltas(now)}`;
    const st = JSON.parse(kvGet(this.d.db, key)!) as { horas: number[]; hechas: number };
    if (st.hechas >= horas.length || horas[st.hechas]! > now) return null;
    kvSet(this.d.db, key, JSON.stringify({ ...st, hechas: st.hechas + 1 }));
    // Si se cayó el bot varias horas, las que quedaron muy atrás (más que su duración) se saltan.
    if (now - horas[st.hechas]! > su.minutos * 60_000) return this.proximaSuelta(now, botsActivos);
    const bots = su.bots.filter((b) => !botsActivos || botsActivos.has(b));
    if (!bots.length) return null;
    return {
      caja: cajaAlAzar(su.cajas, this.rnd),
      bot: bots[Math.floor(this.rnd() * bots.length)]!,
      canal: su.canales[sortear(su.canales, this.rnd)]!.canal,
    };
  }

  /** ¿Toca publicar el anuncio? (desde su momento, hasta que salga). */
  anuncioPendiente(now = this.now()): boolean {
    const a = this.d.settings.anuncio;
    return !!a && this.d.settings.activo && now >= Date.parse(a.momento) && !kvGet(this.d.db, "navidad:anuncio") && this.abiertas(now);
  }

  anuncioHecho(id: string, now = this.now()): void {
    kvSet(this.d.db, "navidad:anuncio", JSON.stringify({ id, at: now }));
  }

  /** ¿Toca la Nochebuena ahora? (una sola vez, dentro de sus minutos). */
  nochebuenaAhora(now = this.now()): boolean {
    const n = this.d.settings.nochebuena;
    if (!n || !this.d.settings.activo) return false;
    const at = Date.parse(n.momento);
    if (now < at || now >= at + n.minutos * 60_000 || kvGet(this.d.db, "navidad:nochebuena")) return false;
    kvSet(this.d.db, "navidad:nochebuena", String(now));
    return true;
  }

  /** Anota un regalo publicado (antes de publicarlo, para tener su id en el botón). */
  crearSuelta(tipo: Suelta["tipo"], bot: string, canal: string, caja: Tamano, now = this.now()): Suelta {
    const n = this.d.settings.nochebuena;
    const vence = tipo === "nochebuena" && n ? Date.parse(n.momento) + n.minutos * 60_000 : now + (this.d.settings.sueltas?.minutos ?? 30) * 60_000;
    const id = Number(this.d.db.prepare("INSERT INTO navidad_sueltas (tipo, bot, canal, caja, creada_at, vence_at) VALUES (?, ?, ?, ?, ?, ?)").run(tipo, bot, canal, caja, now, vence).lastInsertRowid);
    return this.suelta(id)!;
  }

  fijarMensaje(id: number, mensaje: string): void {
    this.d.db.prepare("UPDATE navidad_sueltas SET mensaje = ? WHERE id = ?").run(mensaje, id);
  }

  suelta(id: number): Suelta | null {
    const r = this.d.db.prepare("SELECT * FROM navidad_sueltas WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    return r ? fila(r) : null;
  }

  /** Cuántos regalos bajo el árbol se llevó hoy (día de México). */
  /** Tamaño de «Aleatorio» en /cajas soltar. */
  cajaAleatoria(): Tamano {
    const su = this.d.settings.sueltas;
    return su ? cajaAlAzar(su.aleatorio ?? su.cajas, this.rnd) : "pequena";
  }

  tomadasHoy(userId: string, now = this.now()): number {
    // El tope se reinicia a medianoche de Chile (GyroP, 11 dic. 2026), no en la zona de las horas de los regalos.
    const reinicio = Date.parse(this.d.settings.sueltas?.reinicioTope ?? "") || 0;
    const desde = Math.max(dayStart(this.dia(now), this.d.timeZone), reinicio);
    return (this.d.db.prepare("SELECT COUNT(*) AS n FROM navidad_sueltas WHERE tipo = 'suelta' AND ganador = ? AND tomada_at >= ?").get(userId, desde) as { n: number }).n;
  }

  /**
   * Toca el botón de un regalo. Bajo el árbol: el primero se lo lleva (con tope por día). Nochebuena: los `primeros`
   * se llevan la grande y los demás la pequeña, una por Papu. `puesto` = su lugar en la Nochebuena.
   */
  tomar(id: number, userId: string, now = this.now()): { ok: true; caja: Tamano; puesto: number | null; suelta: Suelta } | { ok: false; motivo: TomaFail } {
    return transaction(this.d.db, () => {
      const s = this.suelta(id);
      if (!s) return { ok: false as const, motivo: "no_existe" as const };
      if (now >= s.venceAt) return { ok: false as const, motivo: "vencida" as const };
      if (s.tipo === "suelta") {
        if (s.ganador) return { ok: false as const, motivo: "tomada" as const };
        if (this.tomadasHoy(userId, now) >= (this.d.settings.sueltas?.maxPorPapuDia ?? Infinity)) return { ok: false as const, motivo: "tope" as const };
        this.d.db.prepare("UPDATE navidad_sueltas SET ganador = ?, tomada_at = ?, cerrada = 1 WHERE id = ? AND ganador IS NULL").run(userId, now, id);
        this.dar(userId, s.caja, 1, "bajo el árbol", now, true);
        return { ok: true as const, caja: s.caja, puesto: null, suelta: { ...s, ganador: userId } };
      }
      const nb = this.d.settings.nochebuena!;
      if (this.d.db.prepare("SELECT 1 FROM navidad_tomas WHERE suelta = ? AND user_id = ?").get(id, userId)) return { ok: false as const, motivo: "ya_tienes" as const };
      const puesto = (this.d.db.prepare("SELECT COUNT(*) AS n FROM navidad_tomas WHERE suelta = ?").get(id) as { n: number }).n + 1;
      const caja = puesto <= nb.primeros ? nb.cajaPrimeros : nb.cajaResto;
      this.d.db.prepare("INSERT INTO navidad_tomas (suelta, user_id, caja, at) VALUES (?, ?, ?, ?)").run(id, userId, caja, now);
      this.dar(userId, caja, 1, "Nochebuena", now, true);
      return { ok: true as const, caja, puesto, suelta: s };
    });
  }

  /** Quienes ya tomaron de la Nochebuena, en orden. */
  tomas(id: number): { userId: string; caja: Tamano }[] {
    return (this.d.db.prepare("SELECT user_id, caja FROM navidad_tomas WHERE suelta = ? ORDER BY at, rowid").all(id) as { user_id: string; caja: Tamano }[]).map((r) => ({ userId: r.user_id, caja: r.caja }));
  }

  /** Regalos que vencieron sin cerrarse (para editar su mensaje). Los da por cerrados. */
  vencidas(now = this.now()): Suelta[] {
    return transaction(this.d.db, () => {
      const rows = (this.d.db.prepare("SELECT * FROM navidad_sueltas WHERE cerrada = 0 AND vence_at <= ?").all(now) as Record<string, unknown>[]).map(fila);
      if (rows.length) this.d.db.prepare("UPDATE navidad_sueltas SET cerrada = 1 WHERE cerrada = 0 AND vence_at <= ?").run(now);
      return rows;
    });
  }
}

