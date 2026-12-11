// Sueldo semanal de los 🛡️ Mod (GyroP, 8 dic. 2026): cada lunes (hora de Chile) se paga la semana anterior (lunes a
// domingo). Cobra quien tenga el rol de Mod al pagar y haya escrito al menos `mensajesPorDia` mensajes en al menos
// `dias` días distintos de esa semana (mensajes_dia, todos los canales). Se paga por estar presente, nunca por
// sancionar (así no hay motivo para castigar de más). Shaulitas ganadas: solo adornan (regla 1).
import { kvGet, kvSet, transaction, type Db } from "../db/database";
import { dayKey } from "../time";

export interface SueldoSettings {
  activo: boolean;
  /** Shaulitas por semana. */
  monto: number;
  mensajesPorDia: number;
  dias: number;
}

const DIA = 86_400_000;

/** Suma `n` días a "AAAA-MM-DD". */
export function sumarDias(day: string, n: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10);
}

/** Lunes ("AAAA-MM-DD") de la semana del día dado. */
export function lunesDe(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(day, -((dow + 6) % 7));
}

export interface Liquidacion {
  /** Lunes de la semana pagada. */
  semana: string;
  pagados: { userId: string; dias: number }[];
  sinSueldo: { userId: string; dias: number }[];
}

export class SueldoMods {
  constructor(private readonly d: { db: Db; settings: SueldoSettings; timeZone: string; now?: () => number }) {}

  get settings(): SueldoSettings {
    return this.d.settings;
  }

  private hoy(): string {
    return dayKey(new Date(this.d.now?.() ?? Date.now()), this.d.timeZone);
  }

  /** Lunes de la semana que toca pagar (la anterior a la actual), o null si ya se pagó o está apagado. */
  pendiente(): string | null {
    if (!this.d.settings.activo) return null;
    const semana = sumarDias(lunesDe(this.hoy()), -7);
    return kvGet(this.d.db, `mods:sueldo:${semana}`) ? null : semana;
  }

  /** Días de la semana (desde su lunes) con al menos `mensajesPorDia` mensajes del Papu. */
  diasActivos(userId: string, semana: string): number {
    const dias = Array.from({ length: 7 }, (_, k) => sumarDias(semana, k));
    const r = this.d.db
      .prepare(`SELECT COUNT(*) AS n FROM mensajes_dia WHERE user_id = ? AND bot = 0 AND n >= ? AND day IN (${dias.map(() => "?").join(", ")})`)
      .get(userId, this.d.settings.mensajesPorDia, ...dias) as { n: number };
    return r.n;
  }

  /**
   * Paga la semana `semana` a los Mods que cumplieron (`pagar` da las Shaulitas) y la marca pagada, una sola vez.
   * Devuelve quién cobró y quién no, con sus días; null si esa semana ya estaba pagada.
   */
  liquidar(semana: string, mods: readonly string[], pagar: (userId: string, monto: number) => void): Liquidacion | null {
    return transaction(this.d.db, () => {
      const key = `mods:sueldo:${semana}`;
      if (kvGet(this.d.db, key)) return null;
      const out: Liquidacion = { semana, pagados: [], sinSueldo: [] };
      for (const userId of new Set(mods)) {
        const dias = this.diasActivos(userId, semana);
        if (dias >= this.d.settings.dias) {
          pagar(userId, this.d.settings.monto);
          out.pagados.push({ userId, dias });
        } else out.sinSueldo.push({ userId, dias });
      }
      kvSet(this.d.db, key, JSON.stringify({ pagados: out.pagados.length, en: Date.now() }));
      return out;
    });
  }
}
