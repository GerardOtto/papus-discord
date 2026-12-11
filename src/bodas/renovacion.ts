// Renovación de votos (GyroP, 3 dic. 2026; PLAN §3.2). Cuando una boda termina sola (sin divorcio), su candidato le
// propone renovar a su espos@: tiene `ventanaHoras` para tocar «Renovar» y ahí le sale UNA pregunta sobre el candidato
// (4 opciones, `segundos` para responder). Si acierta, la boda sigue 24 h más (sin la XP de regalo, con su beneficio);
// si falla, se le acaba el tiempo o no toca el botón, la boda termina y el candidato vuelve a las adivinanzas.
// Mientras espera, el candidato queda apartado (WeddingService.reservadas).
// Premios por días cumplidos seguidos: `diasTitulo` → título «Fiel a…» y anillo de su color; `diasFondo` → el fondo de
// novios, una de sus poses al azar (primero las que no tiene; solo los candidatos con render). En `maxDias` la boda termina sola: luna de miel
// cumplida.
import { transaction, type Db } from "../db/database";
import type { PreguntaVotos } from "./preguntas";
import { anilloFiel, fondoNovios, tituloFiel, type BrideId, type RenovacionSettings } from "./rules";
import type { Wedding, WeddingService } from "./service";

export type EstadoRenovacion = "pendiente" | "jugando" | "renovada" | "fallo" | "tarde" | "vencida" | "cumplida";

export interface Renovacion {
  bodaId: number;
  userId: string;
  bot: BrideId;
  /** Días que se cumplieron con esta boda (la racha de la boda que terminó). */
  racha: number;
  /** Hasta cuándo puede tocar «Renovar». */
  hasta: number;
  estado: EstadoRenovacion;
  pregunta: { texto: string; opciones: string[]; correcta: number } | null;
  empezo: number | null;
  channelId: string | null;
  messageId: string | null;
}

interface Row {
  boda_id: number;
  user_id: string;
  bot: string;
  racha: number;
  hasta: number;
  estado: string;
  pregunta: string | null;
  empezo: number | null;
  channel_id: string | null;
  message_id: string | null;
}

const toRen = (r: Row): Renovacion => ({
  bodaId: r.boda_id,
  userId: r.user_id,
  bot: r.bot as BrideId,
  racha: r.racha,
  hasta: r.hasta,
  estado: r.estado as EstadoRenovacion,
  pregunta: r.pregunta ? (JSON.parse(r.pregunta) as Renovacion["pregunta"]) : null,
  empezo: r.empezo,
  channelId: r.channel_id,
  messageId: r.message_id,
});

/** Lo que trae una boda que termina sola. */
export type Termino =
  | { kind: "oferta"; ren: Renovacion; premios: string[] }
  /** Cumplió `maxDias`: la boda termina con honores, sin propuesta. */
  | { kind: "cumplida"; ren: Renovacion; premios: string[] };

export type Empezar =
  | { kind: "pregunta"; texto: string; opciones: string[]; fin: number }
  | { kind: "no_es" }
  | { kind: "vencida" }
  /** Ya tocó «Renovar» (una sola oportunidad). */
  | { kind: "ya" };

export type Respuesta =
  | { kind: "renovada"; boda: Wedding; ren: Renovacion }
  | { kind: "fallo"; correcta: string; ren: Renovacion }
  | { kind: "tarde"; correcta: string; ren: Renovacion }
  | { kind: "no_es" }
  | { kind: "ya" };

export interface RenovacionDeps {
  db: Db;
  weddings: WeddingService;
  settings: RenovacionSettings;
  banco: ReadonlyMap<BrideId, readonly PreguntaVotos[]>;
  /** Da un objeto del catálogo; false si ya lo tenía. */
  dar?: (userId: string, objetoId: string) => boolean;
  /** El objeto existe en el catálogo. */
  existe?: (objetoId: string) => boolean;
  /** Ids del catálogo que empiezan con el prefijo (las tarjetas de novios de un candidato; sin render, ninguna). */
  conPrefijo?: (prefijo: string) => string[];
  /** Lo que ya tiene el Papu (la tarjeta de novios sale entre las que le faltan). */
  tiene?: (userId: string) => Set<string>;
  now?: () => number;
  rnd?: () => number;
}

/** Segundos de gracia por la demora de Discord al tocar la respuesta. */
const GRACIA_MS = 2_000;

export class RenovacionService {
  private readonly now: () => number;
  private readonly rnd: () => number;

  constructor(private readonly d: RenovacionDeps) {
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  get settings(): RenovacionSettings {
    return this.d.settings;
  }

  get(bodaId: number): Renovacion | null {
    const r = this.d.db.prepare("SELECT * FROM bodas_renovaciones WHERE boda_id = ?").get(bodaId) as unknown as Row | undefined;
    return r ? toRen(r) : null;
  }

  /** Candidatos que esperan la respuesta de su espos@ (apartados de las adivinanzas). */
  reservadas(): BrideId[] {
    return (this.d.db.prepare("SELECT bot FROM bodas_renovaciones WHERE estado IN ('pendiente', 'jugando')").all() as { bot: string }[]).map((r) => r.bot as BrideId);
  }

  /** La boda espera la renovación (su rol no se quita todavía). */
  esperando(bodaId: number): boolean {
    const r = this.get(bodaId);
    return !!r && (r.estado === "pendiente" || r.estado === "jugando");
  }

  /**
   * Bodas que terminaron solas y todavía no tienen propuesta. Solo las que terminaron dentro de la ventana (al subir el
   * parche, las viejas no reciben una propuesta ya vencida).
   */
  porOfrecer(t = this.now()): Wedding[] {
    const desde = t - this.d.settings.ventanaHoras * 3_600_000;
    return this.d.weddings
      .endedSince(desde, t)
      .filter((w) => w.divorcedAt === null && !this.get(w.id));
  }

  /** Premios por los días cumplidos con esta boda (los ids que se dieron de verdad). */
  private premios(w: Wedding): string[] {
    const s = this.d.settings;
    const ids: string[] = [];
    if (w.racha === s.diasTitulo) ids.push(tituloFiel(w.bot), anilloFiel(w.bot));
    if (w.racha === s.diasFondo) {
      // Una tarjeta de novios al azar entre las poses del candidato, primero las que todavía no tiene.
      const todas = this.d.conPrefijo?.(fondoNovios(w.bot)) ?? [];
      const ya = this.d.tiene?.(w.userId) ?? new Set<string>();
      const faltan = todas.filter((id) => !ya.has(id));
      const pool = faltan.length ? faltan : todas;
      if (pool.length) ids.push(pool[Math.floor(this.rnd() * pool.length)]!);
    }
    return ids.filter((id) => (this.d.existe?.(id) ?? true) && (this.d.dar?.(w.userId, id) ?? true));
  }

  /** La boda terminó sola: premios por los días y la propuesta de renovar (o la luna de miel cumplida). */
  terminar(w: Wedding, t = this.now()): Termino {
    return transaction(this.d.db, () => {
      const cumplida = w.racha >= this.d.settings.maxDias;
      const hasta = w.endsAt + this.d.settings.ventanaHoras * 3_600_000;
      this.d.db
        .prepare("INSERT INTO bodas_renovaciones (boda_id, user_id, bot, racha, hasta, estado, creada) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(w.id, w.userId, w.bot, w.racha, hasta, cumplida ? "cumplida" : "pendiente", t);
      const premios = this.premios(w);
      const ren = this.get(w.id)!;
      return cumplida ? { kind: "cumplida", ren, premios } : { kind: "oferta", ren, premios };
    });
  }

  setMensaje(bodaId: number, channelId: string, messageId: string): void {
    this.d.db.prepare("UPDATE bodas_renovaciones SET channel_id = ?, message_id = ? WHERE boda_id = ?").run(channelId, messageId, bodaId);
  }

  /** Tocó «Renovar»: su pregunta (una sola vez). */
  empezar(bodaId: number, userId: string, t = this.now()): Empezar {
    const r = this.get(bodaId);
    if (!r || r.userId !== userId) return { kind: "no_es" };
    if (r.estado !== "pendiente") return r.estado === "jugando" || r.estado === "renovada" || r.estado === "fallo" || r.estado === "tarde" ? { kind: "ya" } : { kind: "vencida" };
    if (t >= r.hasta) return { kind: "vencida" };
    const banco = this.d.banco.get(r.bot) ?? [];
    if (!banco.length) throw new Error(`renovación: no hay preguntas de ${r.bot}`);
    const p = banco[Math.floor(this.rnd() * banco.length)]!;
    const opciones = [p.correcta, ...p.otras.slice(0, 3)];
    for (let i = opciones.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [opciones[i], opciones[j]] = [opciones[j]!, opciones[i]!];
    }
    const pregunta = { texto: p.texto, opciones, correcta: opciones.indexOf(p.correcta) };
    const ok = this.d.db
      .prepare("UPDATE bodas_renovaciones SET estado = 'jugando', pregunta = ?, empezo = ? WHERE boda_id = ? AND estado = 'pendiente'")
      .run(JSON.stringify(pregunta), t, bodaId);
    if (!Number(ok.changes)) return { kind: "ya" };
    return { kind: "pregunta", texto: p.texto, opciones, fin: t + this.d.settings.segundos * 1000 };
  }

  /** Su respuesta: acierta a tiempo = la boda sigue 24 h más (racha + 1). */
  responder(bodaId: number, userId: string, opcion: number, t = this.now()): Respuesta {
    return transaction(this.d.db, () => {
      const r = this.get(bodaId);
      if (!r || r.userId !== userId) return { kind: "no_es" };
      if (r.estado !== "jugando" || !r.pregunta || r.empezo === null) return { kind: "ya" };
      const correcta = r.pregunta.opciones[r.pregunta.correcta]!;
      const tarde = t > r.empezo + this.d.settings.segundos * 1000 + GRACIA_MS;
      if (tarde || opcion !== r.pregunta.correcta) {
        const estado = tarde ? "tarde" : "fallo";
        this.d.db.prepare("UPDATE bodas_renovaciones SET estado = ? WHERE boda_id = ?").run(estado, bodaId);
        const ren = this.get(bodaId)!;
        return tarde ? { kind: "tarde", correcta, ren } : { kind: "fallo", correcta, ren };
      }
      const vieja = this.d.weddings.byId(bodaId);
      if (!vieja) return { kind: "no_es" };
      const boda = this.d.weddings.marry(r.bot, userId, vieja.name, 0, t, r.racha + 1);
      this.d.db.prepare("UPDATE bodas_renovaciones SET estado = 'renovada' WHERE boda_id = ?").run(bodaId);
      // El rol sigue: la boda nueva lo usa (Teto no lo quita al ver la vieja terminada).
      this.d.weddings.roleRemoved(bodaId);
      return { kind: "renovada", boda, ren: this.get(bodaId)! };
    });
  }

  /**
   * Cierra lo vencido: propuestas sin tocar «Renovar» a tiempo (vencida) y preguntas sin responder (tarde). Devuelve
   * las que cambiaron, para avisar.
   */
  vencer(t = this.now()): Renovacion[] {
    const limite = t - (this.d.settings.segundos * 1000 + GRACIA_MS + 3_000);
    const rows = this.d.db
      .prepare("SELECT * FROM bodas_renovaciones WHERE (estado = 'pendiente' AND hasta <= ?) OR (estado = 'jugando' AND empezo <= ?)")
      .all(t, limite) as unknown as Row[];
    for (const r of rows)
      this.d.db.prepare("UPDATE bodas_renovaciones SET estado = ? WHERE boda_id = ?").run(r.estado === "pendiente" ? "vencida" : "tarde", r.boda_id);
    return rows.map((r) => this.get(r.boda_id)!);
  }
}
