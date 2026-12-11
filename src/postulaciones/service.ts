// Postulaciones a 🛡️ Mod (idea de los Papus en #ideas-y-opiniones, 8 dic. 2026). Un Papu con nivel y antigüedad
// suficientes, sin machetazos activos, llena un formulario (/postular); la postulación llega a #moderación y solo GyroP
// la acepta (Teto le da el rol) o la rechaza. GyroP las abre y las cierra (/postulaciones). Sin LLM: todo por reglas.
import { readFileSync } from "node:fs";
import path from "node:path";
import { kvGet, kvSet, transaction, type Db } from "../db/database";
import type { SueldoSettings } from "./sueldo";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const DIA = 86_400_000;

export interface PreguntaPostulacion {
  id: string;
  texto: string;
  /** Una línea (true) o párrafo. */
  corta: boolean;
  max: number;
  obligatoria: boolean;
}

export interface PostulacionesSettings {
  activo: boolean;
  /** Valor inicial; después manda lo que GyroP elija con /postulaciones. */
  abiertas: boolean;
  canal: string;
  nivelMinimo: number;
  diasEnServidor: number;
  diasEntrePostulaciones: number;
  preguntas: PreguntaPostulacion[];
  /** Sueldo semanal de los Mods (src/postulaciones/sueldo.ts). */
  sueldo?: SueldoSettings;
  /** Insignia de la colección para los Mods y admins (para siempre). */
  insignia?: string;
}

export function loadPostulacionesSettings(file = path.join(REPO_ROOT, "config/postulaciones.json")): PostulacionesSettings {
  const s = JSON.parse(readFileSync(file, "utf8")) as PostulacionesSettings;
  if (!s.preguntas.length || s.preguntas.length > 5) throw new Error("config/postulaciones.json: de 1 a 5 preguntas (límite de los formularios de Discord)");
  if (new Set(s.preguntas.map((p) => p.id)).size !== s.preguntas.length) throw new Error("config/postulaciones.json: ids de pregunta repetidos");
  for (const p of s.preguntas) {
    // Discord: etiqueta de hasta 45 caracteres y respuesta de hasta 4000.
    if ([...p.texto].length > 45) throw new Error(`config/postulaciones.json: «${p.texto}» pasa de 45 caracteres`);
    if (p.max < 1 || p.max > 4000) throw new Error(`config/postulaciones.json: max de «${p.id}» debe ir de 1 a 4000`);
  }
  return s;
}

export type EstadoPostulacion = "pendiente" | "aceptada" | "rechazada" | "retirada";

export interface Postulacion {
  id: number;
  userId: string;
  nombre: string;
  respuestas: Record<string, string>;
  nivel: number;
  estado: EstadoPostulacion;
  creada: number;
  decidida: number | null;
  decididaPor: string | null;
  channelId: string | null;
  messageId: string | null;
}

/** Lo que se sabe del Papu al postular (lo arma la parte de Discord). */
export interface Postulante {
  userId: string;
  nivel: number;
  prestigio: number;
  /** Cuándo entró al servidor (ms), o null si no se sabe. */
  entro: number | null;
  machetazos: number;
  /** Ya es Mod o es GyroP. */
  staff: boolean;
}

export type Chequeo =
  | { ok: true }
  | { ok: false; motivo: "cerradas" | "staff" | "pendiente" | "nivel" | "antiguedad" | "machetazos" | "espera"; hasta?: number };

type Row = {
  id: number;
  user_id: string;
  nombre: string;
  respuestas: string;
  nivel: number;
  estado: string;
  creada: number;
  decidida: number | null;
  decidida_por: string | null;
  channel_id: string | null;
  message_id: string | null;
};

const fromRow = (r: Row): Postulacion => ({
  id: r.id,
  userId: r.user_id,
  nombre: r.nombre,
  respuestas: JSON.parse(r.respuestas) as Record<string, string>,
  nivel: r.nivel,
  estado: r.estado as EstadoPostulacion,
  creada: r.creada,
  decidida: r.decidida,
  decididaPor: r.decidida_por,
  channelId: r.channel_id,
  messageId: r.message_id,
});

export class PostulacionService {
  constructor(
    private readonly d: { db: Db; settings: PostulacionesSettings; now?: () => number },
  ) {}

  get settings(): PostulacionesSettings {
    return this.d.settings;
  }

  private now(): number {
    return this.d.now?.() ?? Date.now();
  }

  abiertas(): boolean {
    const v = kvGet(this.d.db, "postulaciones:abiertas");
    return v === null ? this.d.settings.abiertas : v === "1";
  }

  setAbiertas(abiertas: boolean): void {
    kvSet(this.d.db, "postulaciones:abiertas", abiertas ? "1" : "0");
  }

  get(id: number): Postulacion | null {
    const r = this.d.db.prepare("SELECT * FROM postulaciones_mod WHERE id = ?").get(id) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  pendienteDe(userId: string): Postulacion | null {
    const r = this.d.db.prepare("SELECT * FROM postulaciones_mod WHERE user_id = ? AND estado = 'pendiente' ORDER BY id DESC LIMIT 1").get(userId) as Row | undefined;
    return r ? fromRow(r) : null;
  }

  pendientes(): Postulacion[] {
    return (this.d.db.prepare("SELECT * FROM postulaciones_mod WHERE estado = 'pendiente' ORDER BY id").all() as Row[]).map(fromRow);
  }

  /** ¿Puede postular ahora? (antes de mostrarle el formulario y otra vez al enviarlo) */
  puede(p: Postulante): Chequeo {
    const s = this.d.settings;
    const now = this.now();
    if (p.staff) return { ok: false, motivo: "staff" };
    if (!this.abiertas()) return { ok: false, motivo: "cerradas" };
    if (this.pendienteDe(p.userId)) return { ok: false, motivo: "pendiente" };
    if (p.prestigio <= 0 && p.nivel < s.nivelMinimo) return { ok: false, motivo: "nivel" };
    if (p.entro !== null && now - p.entro < s.diasEnServidor * DIA) return { ok: false, motivo: "antiguedad", hasta: p.entro + s.diasEnServidor * DIA };
    if (p.machetazos > 0) return { ok: false, motivo: "machetazos" };
    // Tras un rechazo (o retirarla), espera antes de volver a postular.
    const ultima = this.d.db
      .prepare("SELECT decidida FROM postulaciones_mod WHERE user_id = ? AND estado IN ('rechazada', 'retirada') ORDER BY decidida DESC LIMIT 1")
      .get(p.userId) as { decidida: number | null } | undefined;
    if (ultima?.decidida) {
      const hasta = ultima.decidida + s.diasEntrePostulaciones * DIA;
      if (now < hasta) return { ok: false, motivo: "espera", hasta };
    }
    return { ok: true };
  }

  /** Guarda la postulación (vuelve a revisar los requisitos: el formulario pudo quedar abierto un rato). */
  crear(p: Postulante, nombre: string, respuestas: Record<string, string>): { ok: true; postulacion: Postulacion } | Extract<Chequeo, { ok: false }> {
    return transaction(this.d.db, () => {
      const c = this.puede(p);
      if (!c.ok) return c;
      const limpias = Object.fromEntries(this.d.settings.preguntas.map((q) => [q.id, (respuestas[q.id] ?? "").trim().slice(0, q.max)]));
      const r = this.d.db
        .prepare("INSERT INTO postulaciones_mod (user_id, nombre, respuestas, nivel, estado, creada) VALUES (?, ?, ?, ?, 'pendiente', ?)")
        .run(p.userId, nombre, JSON.stringify(limpias), p.nivel, this.now());
      return { ok: true as const, postulacion: this.get(Number(r.lastInsertRowid))! };
    });
  }

  setMensaje(id: number, channelId: string, messageId: string): void {
    this.d.db.prepare("UPDATE postulaciones_mod SET channel_id = ?, message_id = ? WHERE id = ?").run(channelId, messageId, id);
  }

  /** GyroP la acepta o la rechaza; el Papu puede retirarla. Solo cambia si sigue pendiente. */
  decidir(id: number, estado: Exclude<EstadoPostulacion, "pendiente">, por: string): Postulacion | null {
    const r = this.d.db.prepare("UPDATE postulaciones_mod SET estado = ?, decidida = ?, decidida_por = ? WHERE id = ? AND estado = 'pendiente'").run(estado, this.now(), por, id);
    return Number(r.changes) > 0 ? this.get(id) : null;
  }
}
