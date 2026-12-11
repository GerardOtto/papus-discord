// Papus fuera del servidor (plan del 10 dic. 2026; config/afuera.json): lo que se guarda de quien no es de Papus.
// - El premio de Némesis: si le gana a un Papu en la ruleta amistosa (/retar), quedan Shaulitas por cobrar con su id de
//   Discord, sin vencimiento. Una vez por persona en toda la vida. Se pagan al entrar a Papus con cualquier invitación.
// - Quién lo trajo: el último Papu que jugó con esa persona afuera. Si es su primera entrada a Papus, ese Papu gana su
//   premio por traerla (sin tope diario).
// Nada más de quien no es de Papus se guarda (juega de visita).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Db } from "../db/database";

export interface AfueraSettings {
  premioNemesis: number;
  premioReferido: number;
  ruleta: { recamaras: number; aceptarMinutos: number; turnoSegundos: number };
}

export function loadAfueraSettings(file = path.resolve(import.meta.dirname, "../../config/afuera.json")): AfueraSettings {
  const s = JSON.parse(readFileSync(file, "utf8")) as AfueraSettings;
  if (!(Number.isInteger(s.premioNemesis) && s.premioNemesis >= 0 && Number.isInteger(s.premioReferido) && s.premioReferido >= 0)) throw new Error("config/afuera.json: premios enteros >= 0");
  const r = s.ruleta;
  if (!(Number.isInteger(r?.recamaras) && r.recamaras >= 2 && r.recamaras <= 8 && r.aceptarMinutos > 0 && r.turnoSegundos >= 5)) throw new Error("config/afuera.json: ruleta inválida");
  return s;
}

/** Lo que se paga cuando alguien entra a Papus. */
export interface Entrada {
  /** Shaulitas de Némesis por cobrar que se le pagan ahora (0 si no tenía). */
  premio: number;
  /** El Papu que lo trajo y lo que gana (solo en su primera entrada). */
  referidor: string | null;
  bono: number;
  /** ¿Es la primera vez que entra a Papus? */
  primera: boolean;
}

export class AfueraService {
  private readonly now: () => number;

  constructor(private readonly d: { db: Db; settings: AfueraSettings; now?: () => number }) {
    this.now = d.now ?? Date.now;
  }

  get settings(): AfueraSettings {
    return this.d.settings;
  }

  /** Un Papu jugó con alguien que no es de Papus: queda como quien lo trajo (gana el último). */
  jugoCon(visita: string, papu: string, via: string): void {
    if (visita === papu) return;
    this.d.db
      .prepare("INSERT INTO afuera_referidos (user_id, referidor, via, at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET referidor = excluded.referidor, via = excluded.via, at = excluded.at WHERE afuera_referidos.pagado_at IS NULL")
      .run(visita, papu, via, this.now());
  }

  /** Le ganó a un Papu: su premio por cobrar. false si ya lo ganó antes (uno en toda la vida). */
  ganoNemesis(visita: string, papu: string): boolean {
    if (this.d.settings.premioNemesis <= 0) return false;
    return (
      this.d.db.prepare("INSERT OR IGNORE INTO afuera_premios (user_id, monto, rival, ganado_at) VALUES (?, ?, ?, ?)").run(visita, this.d.settings.premioNemesis, papu, this.now()).changes > 0
    );
  }

  /** Shaulitas que tiene por cobrar (0 si nada). */
  porCobrar(userId: string): number {
    const r = this.d.db.prepare("SELECT monto FROM afuera_premios WHERE user_id = ? AND pagado_at IS NULL").get(userId) as { monto: number } | undefined;
    return r?.monto ?? 0;
  }

  /**
   * Entró a Papus: marca lo que se paga (el que llama da las Shaulitas). `yaEstuvo` = hay rastro de que ya fue miembro
   * antes de que existiera esto (XP u otros datos): entonces no es su primera entrada.
   */
  alEntrar(userId: string, yaEstuvo: boolean): Entrada {
    const t = this.now();
    const db = this.d.db;
    const primera = !yaEstuvo && db.prepare("INSERT OR IGNORE INTO afuera_entradas (user_id, at) VALUES (?, ?)").run(userId, t).changes > 0;
    if (yaEstuvo) db.prepare("INSERT OR IGNORE INTO afuera_entradas (user_id, at) VALUES (?, ?)").run(userId, t);
    const p = db.prepare("UPDATE afuera_premios SET pagado_at = ? WHERE user_id = ? AND pagado_at IS NULL RETURNING monto").get(t, userId) as { monto: number } | undefined;
    let referidor: string | null = null;
    let bono = 0;
    if (primera && this.d.settings.premioReferido > 0) {
      const r = db.prepare("UPDATE afuera_referidos SET pagado_at = ? WHERE user_id = ? AND pagado_at IS NULL RETURNING referidor").get(t, userId) as { referidor: string } | undefined;
      if (r && r.referidor !== userId) {
        referidor = r.referidor;
        bono = this.d.settings.premioReferido;
      }
    }
    return { premio: p?.monto ?? 0, referidor, bono, primera };
  }
}
