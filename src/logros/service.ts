// Logros de los Papus (GyroP, 28 nov. 2026; config/logros.json). Cada logro mide una métrica que ya está en la base
// (mensajes, nivel, trivia, bodas, apuestas, ajedrez, colección, Shaulitas…) o un contador que deja el celular de Neru
// (partidas ganadas de cada juego). Se revisan cada pocos minutos para todos; al desbloquear uno, se paga su premio en
// Shaulitas (solo adorno: no dan XP ni cuota, regla 1). Son retroactivos: la primera revisión reparte los ya cumplidos
// sin avisar. Tablas logros y logros_contadores (migración 40). Sin LLM (regla 4).
import { readFileSync } from "node:fs";
import path from "node:path";
import { transaction, type Db } from "../db/database";

export type NivelLogro = "bronce" | "plata" | "oro";

export interface Logro {
  id: string;
  categoria: string;
  nivel: NivelLogro;
  emoji: string;
  nombre: string;
  descripcion: string;
  metrica: string;
  meta: number;
  secreto?: boolean;
}

export interface LogrosSettings {
  activo: boolean;
  premios: Record<NivelLogro, number>;
  /**
   * Victorias que cuentan, como mucho, contra un mismo rival en ajedrez y Némesis (GyroP, 28 nov. 2026): así no sirve
   * turnarse para perder con un amigo. Sin el campo, 5.
   */
  topePorRival?: number;
  canalAviso: string;
  categorias: { id: string; nombre: string; emoji: string }[];
  logros: Logro[];
}

const METRICAS_FIJAS = new Set([
  "mensajes",
  "nivel",
  "prestigio",
  "trivia_aciertos",
  "trivia_racha",
  "bodas",
  "bodas_distintas",
  "peleas_ganadas",
  "carreras_ganadas",
  "raids_ganadas",
  "raid_cuota4",
  "nemesis_ganados",
  "ajedrez_ganados",
  "coleccion",
  "coleccion_pct",
  "shaulitas",
]);

export function loadLogrosSettings(file = path.resolve(import.meta.dirname, "../../config/logros.json")): LogrosSettings {
  const s = JSON.parse(readFileSync(file, "utf8")) as LogrosSettings;
  const cats = new Set(s.categorias.map((c) => c.id));
  const ids = new Set<string>();
  for (const l of s.logros) {
    if (ids.has(l.id)) throw new Error(`config/logros.json: el logro ${l.id} está repetido`);
    ids.add(l.id);
    if (!cats.has(l.categoria)) throw new Error(`config/logros.json: ${l.id} tiene una categoría que no existe`);
    if (!["bronce", "plata", "oro"].includes(l.nivel)) throw new Error(`config/logros.json: ${l.id} necesita nivel bronce, plata u oro`);
    if (!METRICAS_FIJAS.has(l.metrica) && !/^celular:[a-z0-9]+$/.test(l.metrica)) throw new Error(`config/logros.json: ${l.id} usa una métrica que no existe (${l.metrica})`);
    if (!(l.meta > 0)) throw new Error(`config/logros.json: ${l.id} necesita una meta mayor que 0`);
  }
  return s;
}

/** Valor de cada métrica de cada Papu: métrica → (Papu → valor). */
export type Metricas = Map<string, Map<string, number>>;

/** Logros que cumple un Papu y todavía no tiene. */
export function nuevosLogros(logros: readonly Logro[], metricas: Metricas, userId: string, tiene: ReadonlySet<string>): Logro[] {
  return logros.filter((l) => !tiene.has(l.id) && (metricas.get(l.metrica)?.get(userId) ?? 0) >= l.meta);
}

export interface LogrosServiceDeps {
  db: Db;
  settings: LogrosSettings;
  /** Nivel y prestigio de cada Papu con nivel. */
  niveles: () => Map<string, { nivel: number; prestigio: number }>;
  /** Objetos de la tarjeta de cada Papu (sin regalos) y el total que se puede conseguir. */
  coleccion?: () => { userId: string; n: number; total: number }[];
  /** Shaulitas de cada Papu ahora. */
  shaulitas?: () => { userId: string; n: number }[];
  /** Paga el premio (Shaulitas). */
  pagar?: (userId: string, cantidad: number, motivo: string) => void;
  /** Papus que cuentan (los que siguen en el servidor, sin bots ni GyroP). */
  cuenta?: (userId: string) => boolean;
  now?: () => number;
}

export interface Desbloqueo {
  userId: string;
  logro: Logro;
  premio: number;
}

export class LogrosService {
  private readonly now: () => number;

  constructor(private readonly d: LogrosServiceDeps) {
    this.now = d.now ?? Date.now;
  }

  get settings(): LogrosSettings {
    return this.d.settings;
  }

  /** Suma uno a un contador (lo usa el celular de Neru: partidas ganadas de cada juego). */
  contar(userId: string, clave: string, n = 1): void {
    this.d.db.prepare("INSERT INTO logros_contadores (user_id, clave, n) VALUES (?, ?, ?) ON CONFLICT(user_id, clave) DO UPDATE SET n = n + excluded.n").run(userId, clave, n);
  }

  private agrupar(sql: string): Map<string, number> {
    const rows = this.d.db.prepare(sql).all() as { u: string; n: number }[];
    return new Map(rows.map((r) => [r.u, Number(r.n)]));
  }

  /** Todas las métricas, de todos los Papus, en pocas consultas. */
  metricas(): Metricas {
    const m: Metricas = new Map();
    const db = this.d.db;
    m.set("mensajes", this.agrupar("SELECT user_id AS u, SUM(n) AS n FROM mensajes_dia WHERE bot = 0 GROUP BY user_id"));
    const nv = this.d.niveles();
    m.set("nivel", new Map([...nv].map(([u, x]) => [u, x.prestigio > 0 ? Infinity : x.nivel])));
    m.set("prestigio", new Map([...nv].map(([u, x]) => [u, x.prestigio])));
    m.set("trivia_aciertos", this.agrupar("SELECT user_id AS u, SUM(aciertos) AS n FROM trivia_hitos GROUP BY user_id"));
    m.set("trivia_racha", this.agrupar("SELECT user_id AS u, MAX(racha) AS n FROM trivia_partidas GROUP BY user_id"));
    m.set("bodas", this.agrupar("SELECT user_id AS u, COUNT(*) AS n FROM bodas GROUP BY user_id"));
    m.set("bodas_distintas", this.agrupar("SELECT user_id AS u, COUNT(DISTINCT bot) AS n FROM bodas GROUP BY user_id"));
    m.set("peleas_ganadas", this.agrupar("SELECT user_id AS u, COUNT(*) AS n FROM apuestas WHERE pago > cantidad GROUP BY user_id"));
    m.set("carreras_ganadas", this.agrupar("SELECT user_id AS u, COUNT(*) AS n FROM boletos WHERE pago > 0 GROUP BY user_id"));
    m.set("raids_ganadas", this.agrupar("SELECT user_id AS u, COUNT(*) AS n FROM raid_boletos WHERE pago > 0 GROUP BY user_id"));
    m.set("raid_cuota4", this.agrupar("SELECT user_id AS u, COUNT(*) AS n FROM raid_boletos WHERE pago > 0 AND cuota >= 4 GROUP BY user_id"));
    // Ajedrez y Némesis son entre Papus: contra cada rival cuentan como mucho `topePorRival` victorias.
    const tope = Math.max(1, Math.floor(this.d.settings.topePorRival ?? 5));
    m.set(
      "nemesis_ganados",
      this.agrupar(
        `SELECT u, SUM(MIN(n, ${tope})) AS n FROM (SELECT ganador AS u, CASE WHEN ganador = retador THEN rival ELSE retador END AS r, COUNT(*) AS n
         FROM nemesis WHERE estado = 'terminada' AND ganador IS NOT NULL GROUP BY u, r) GROUP BY u`,
      ),
    );
    m.set("ajedrez_ganados", this.agrupar(`SELECT u, SUM(MIN(n, ${tope})) AS n FROM (SELECT ganador AS u, perdedor AS r, COUNT(*) AS n FROM ajedrez_resultados GROUP BY u, r) GROUP BY u`));
    const col = this.d.coleccion?.() ?? [];
    m.set("coleccion", new Map(col.map((c) => [c.userId, c.n])));
    m.set("coleccion_pct", new Map(col.map((c) => [c.userId, c.total ? Math.floor((100 * c.n) / c.total) : 0])));
    m.set("shaulitas", new Map((this.d.shaulitas?.() ?? []).map((c) => [c.userId, c.n])));
    for (const r of db.prepare("SELECT user_id, clave, n FROM logros_contadores").all() as { user_id: string; clave: string; n: number }[]) {
      const k = `celular:${r.clave}`;
      if (!m.has(k)) m.set(k, new Map());
      m.get(k)!.set(r.user_id, r.n);
    }
    return m;
  }

  /** Logros que ya tiene un Papu (id → cuándo). */
  tiene(userId: string): Map<string, number> {
    const rows = this.d.db.prepare("SELECT logro, at FROM logros WHERE user_id = ?").all(userId) as { logro: string; at: number }[];
    return new Map(rows.map((r) => [r.logro, r.at]));
  }

  /** Cuántos Papus tienen cada logro (para «solo el 4 % lo tiene»). */
  conteo(): Map<string, number> {
    return this.agrupar("SELECT logro AS u, COUNT(*) AS n FROM logros GROUP BY logro");
  }

  /** Revisa a todos, anota los logros nuevos y paga sus premios. Devuelve los desbloqueos. */
  revisar(): Desbloqueo[] {
    if (!this.d.settings.activo) return [];
    const m = this.metricas();
    const usuarios = new Set<string>();
    for (const x of m.values()) for (const u of x.keys()) usuarios.add(u);
    const ya = new Map<string, Set<string>>();
    for (const r of this.d.db.prepare("SELECT user_id, logro FROM logros").all() as { user_id: string; logro: string }[]) {
      if (!ya.has(r.user_id)) ya.set(r.user_id, new Set());
      ya.get(r.user_id)!.add(r.logro);
    }
    const out: Desbloqueo[] = [];
    const now = this.now();
    for (const u of usuarios) {
      if (this.d.cuenta && !this.d.cuenta(u)) continue;
      for (const l of nuevosLogros(this.d.settings.logros, m, u, ya.get(u) ?? new Set())) {
        const premio = this.d.settings.premios[l.nivel] ?? 0;
        transaction(this.d.db, () => {
          const r = this.d.db.prepare("INSERT OR IGNORE INTO logros (user_id, logro, at) VALUES (?, ?, ?)").run(u, l.id, now);
          if (r.changes && premio > 0) this.d.pagar?.(u, premio, `logro ${l.id}`);
          if (r.changes) out.push({ userId: u, logro: l, premio });
        });
      }
    }
    return out;
  }

  /** Avance de un Papu en cada logro (para /logros). */
  avance(userId: string): { logro: Logro; valor: number; at: number | null }[] {
    const m = this.metricas();
    const t = this.tiene(userId);
    return this.d.settings.logros.map((l) => ({ logro: l, valor: Math.min(l.meta, m.get(l.metrica)?.get(userId) ?? 0), at: t.get(l.id) ?? null }));
  }
}
