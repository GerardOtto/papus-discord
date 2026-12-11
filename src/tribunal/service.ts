// El Tribunal de Gallerian (idea de GyroP, versión B elegida el 23 nov. 2026): un juicio abierto en #casino. Durante
// unos minutos, cada Papu le pasa al juez un soborno SECRETO de Shaulitas ganadas (se cobra al darlo, uno por Papu).
// Al cerrar, Gallerian «sospecha» del soborno más alto (los que lo dieron lo pierden) y falla a favor del SEGUNDO más
// alto, que se lleva el bote menos la tajada del juez (entre varios si empatan en ese monto). Si todos dieron lo mismo,
// Gallerian se queda con todo; con menos de `minimoPapus`, no hay juicio y se devuelve todo. Sin XP ni cuota (regla 1).
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { CoinService } from "../coins/service";
import { transaction, type Db } from "../db/database";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

export interface TribunalSettings {
  activo: boolean;
  /** Canal del juicio (y su respaldo). */
  canal: string;
  respaldo: string;
  /** Vocaloid que publica (Kaito hace de Gallerian). */
  bot: string;
  /** Juicios automáticos al día, entre las horas `desde` y `hasta` (zona de la cuota), separados por `esperaMinutos`. */
  porDia: number;
  desde: number;
  hasta: number;
  esperaMinutos: number;
  /** Minutos que el juicio recibe sobornos. */
  minutos: number;
  soborno: { minimo: number; maximo: number };
  /** Parte del bote que se queda Gallerian (0,2 = 20 %). */
  tajada: number;
  /** Papus necesarios para que haya juicio. */
  minimoPapus: number;
}

export function loadTribunalSettings(file = path.join(REPO_ROOT, "config/tribunal.json")): TribunalSettings {
  const s = JSON.parse(readFileSync(file, "utf8")) as TribunalSettings;
  const { minimo, maximo } = s.soborno ?? ({} as TribunalSettings["soborno"]);
  if (!(Number.isInteger(minimo) && minimo > 0 && Number.isInteger(maximo) && maximo >= minimo)) throw new Error("config/tribunal.json: soborno.minimo > 0 y maximo >= minimo (enteros)");
  if (!(s.tajada >= 0 && s.tajada < 1)) throw new Error("config/tribunal.json: tajada va de 0 a menos de 1");
  if (!(s.minutos >= 1 && s.minimoPapus >= 2 && s.porDia >= 0 && s.desde >= 0 && s.hasta <= 24 && s.desde < s.hasta)) throw new Error("config/tribunal.json: tiempos o mínimos inválidos");
  return s;
}

export interface Soborno {
  userId: string;
  monto: number;
}

export type Veredicto =
  | { tipo: "sin_juicio"; devuelto: number }
  | { tipo: "juez"; bote: number; sospechosos: string[] }
  | { tipo: "fallo"; bote: number; tajada: number; sospechosos: string[]; ganadores: string[]; premioCada: number };

/** El fallo de Gallerian (función pura). */
export function fallar(s: Pick<TribunalSettings, "tajada" | "minimoPapus">, sobornos: readonly Soborno[]): Veredicto {
  const bote = sobornos.reduce((t, x) => t + x.monto, 0);
  if (sobornos.length < s.minimoPapus) return { tipo: "sin_juicio", devuelto: bote };
  const alto = Math.max(...sobornos.map((x) => x.monto));
  const sospechosos = sobornos.filter((x) => x.monto === alto).map((x) => x.userId);
  const resto = sobornos.filter((x) => x.monto < alto);
  if (!resto.length) return { tipo: "juez", bote, sospechosos };
  const segundo = Math.max(...resto.map((x) => x.monto));
  const ganadores = resto.filter((x) => x.monto === segundo).map((x) => x.userId);
  const reparto = bote - Math.round(bote * s.tajada);
  const premioCada = Math.floor(reparto / ganadores.length);
  // Lo que no se puede repartir en partes iguales también se lo queda el juez.
  return { tipo: "fallo", bote, tajada: bote - premioCada * ganadores.length, sospechosos, ganadores, premioCada };
}

export interface Juicio {
  id: string;
  canal: string | null;
  mensaje: string | null;
  abiertoAt: number;
  cierraAt: number;
  estado: "abierto" | "cerrado" | "devuelto";
}

interface Row {
  id: string;
  canal: string | null;
  mensaje: string | null;
  abierto_at: number;
  cierra_at: number;
  estado: Juicio["estado"];
}
const toJuicio = (r: Row): Juicio => ({ id: r.id, canal: r.canal, mensaje: r.mensaje, abiertoAt: r.abierto_at, cierraAt: r.cierra_at, estado: r.estado });

export type Resultado<T> = ({ ok: true } & T) | { ok: false; motivo: string };

export class TribunalService {
  private readonly now: () => number;

  constructor(private readonly d: { db: Db; settings: TribunalSettings; coins: CoinService; now?: () => number }) {
    this.now = d.now ?? Date.now;
  }

  get settings(): TribunalSettings {
    return this.d.settings;
  }

  activo(): Juicio | null {
    const r = this.d.db.prepare("SELECT * FROM tribunal WHERE estado = 'abierto' ORDER BY abierto_at DESC LIMIT 1").get() as unknown as Row | undefined;
    return r ? toJuicio(r) : null;
  }

  /** Juicios abiertos desde `since` (ms), para el tope diario y la espera entre uno y otro. */
  abiertosDesde(since: number): number[] {
    return (this.d.db.prepare("SELECT abierto_at FROM tribunal WHERE abierto_at >= ? ORDER BY abierto_at").all(since) as { abierto_at: number }[]).map((r) => r.abierto_at);
  }

  abrir(canal: string | null): Resultado<{ juicio: Juicio }> {
    if (this.activo()) return { ok: false, motivo: "Ya hay un juicio abierto." };
    const id = randomBytes(5).toString("hex");
    const t = this.now();
    this.d.db.prepare("INSERT INTO tribunal (id, canal, abierto_at, cierra_at) VALUES (?, ?, ?, ?)").run(id, canal, t, t + this.d.settings.minutos * 60_000);
    return { ok: true, juicio: this.get(id)! };
  }

  get(id: string): Juicio | null {
    const r = this.d.db.prepare("SELECT * FROM tribunal WHERE id = ?").get(id) as unknown as Row | undefined;
    return r ? toJuicio(r) : null;
  }

  setMensaje(id: string, canal: string, mensaje: string): void {
    this.d.db.prepare("UPDATE tribunal SET canal = ?, mensaje = ? WHERE id = ?").run(canal, mensaje, id);
  }

  sobornos(id: string): Soborno[] {
    return (this.d.db.prepare("SELECT user_id, monto FROM tribunal_sobornos WHERE tribunal = ? ORDER BY at").all(id) as { user_id: string; monto: number }[]).map((r) => ({ userId: r.user_id, monto: r.monto }));
  }

  /** Un Papu le pasa su soborno al juez: se cobra en el momento y no se puede cambiar. */
  sobornar(id: string, userId: string, monto: number): Resultado<{ juicio: Juicio; total: number; papus: number }> {
    const x = this.get(id);
    if (!x || x.estado !== "abierto" || this.now() >= x.cierraAt) return { ok: false, motivo: "Este juicio ya cerró." };
    const { minimo, maximo } = this.d.settings.soborno;
    if (!Number.isInteger(monto) || monto < minimo || monto > maximo) return { ok: false, motivo: `El soborno va de ${minimo} a ${maximo} Shaulitas (un número entero).` };
    return transaction(this.d.db, () => {
      if (this.d.db.prepare("SELECT 1 FROM tribunal_sobornos WHERE tribunal = ? AND user_id = ?").get(id, userId)) return { ok: false as const, motivo: "Ya le pasaste tu soborno a Gallerian. No se devuelven… ni se cambian. 🤫" };
      if (!this.d.coins.spend(userId, monto, "soborno del Tribunal de Gallerian")) return { ok: false as const, motivo: `No te alcanzan las Shaulitas para ${monto}.` };
      this.d.db.prepare("INSERT INTO tribunal_sobornos (tribunal, user_id, monto, at) VALUES (?, ?, ?, ?)").run(id, userId, monto, this.now());
      const s = this.sobornos(id);
      return { ok: true as const, juicio: x, total: s.reduce((t, y) => t + y.monto, 0), papus: s.length };
    });
  }

  /** Cierra el juicio (si ya venció, o `forzar`) y paga según el fallo. Null si no hay nada que cerrar. */
  cerrar(forzar = false): { juicio: Juicio; veredicto: Veredicto; sobornos: Soborno[] } | null {
    const x = this.activo();
    if (!x || (!forzar && this.now() < x.cierraAt)) return null;
    return transaction(this.d.db, () => {
      const sobornos = this.sobornos(x.id);
      const v = fallar(this.d.settings, sobornos);
      if (v.tipo === "sin_juicio") for (const s of sobornos) this.d.coins.adjust(s.userId, "monedas", s.monto, `Tribunal de Gallerian ${x.id} sin juicio (devolución)`);
      if (v.tipo === "fallo") for (const g of v.ganadores) this.d.coins.adjust(g, "monedas", v.premioCada, `Tribunal de Gallerian ${x.id} ganado`);
      this.d.db.prepare("UPDATE tribunal SET estado = ?, cerrado_at = ?, veredicto = ? WHERE id = ?").run(v.tipo === "sin_juicio" ? "devuelto" : "cerrado", this.now(), JSON.stringify(v), x.id);
      return { juicio: this.get(x.id)!, veredicto: v, sobornos };
    });
  }

  /** Al arrancar: un juicio que quedó abierto (reinicio) se cancela y se devuelve todo. */
  recover(): { juicio: Juicio; devuelto: number }[] {
    const rows = this.d.db.prepare("SELECT * FROM tribunal WHERE estado = 'abierto'").all() as unknown as Row[];
    return rows.map((r) =>
      transaction(this.d.db, () => {
        const s = this.sobornos(r.id);
        for (const y of s) this.d.coins.adjust(y.userId, "monedas", y.monto, `Tribunal de Gallerian ${r.id} cancelado (devolución)`);
        this.d.db.prepare("UPDATE tribunal SET estado = 'devuelto', cerrado_at = ? WHERE id = ?").run(this.now(), r.id);
        return { juicio: { ...toJuicio(r), estado: "devuelto" as const }, devuelto: s.reduce((t, y) => t + y.monto, 0) };
      }),
    );
  }
}
