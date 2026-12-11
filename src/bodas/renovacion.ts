// Renovación de votos (GyroP, 3 dic. 2026; PLAN §3.2). Cuando una boda termina sola (sin divorcio), su candidato le
// propone renovar a su espos@: tiene `ventanaHoras` para tocar «Renovar» y ahí le sale UNA pregunta sobre el candidato
// (4 opciones, `segundos` para responder). Si acierta, la boda sigue 24 h más (con su beneficio; desde el 8 dic. 2026, la cuota del día reiniciada; desde el 9 dic., la XP de regalo de la boda, que da src/discord/bodas.ts);
// si falla, se le acaba el tiempo o no toca el botón, la boda termina y el candidato vuelve a las adivinanzas.
// Mientras espera, el candidato queda apartado (WeddingService.reservadas).
// Premios por días cumplidos seguidos: `diasTitulo` → título «Fiel a…» y anillo de su color; `diasFondo` → el fondo de
// novios, una de sus poses al azar (primero las que no tiene; solo los candidatos con render). En `maxDias` la boda termina sola: luna de miel
// cumplida.
// Desde el 6 dic. 2026 (GyroP) la pregunta sale en #renovación-de-votos: la propuesta de #general lleva un enlace al
// mensaje de Teto en ese canal (los botones de Miku y Luka los atiende el worker, que no sabe de renovaciones), y ahí
// se toca «Mostrar la pregunta». Una renovación que falló por culpa nuestra se puede reabrir (`reabrir`).
// Bento de Tei (idea de kaffardlc en #ideas-y-opiniones, 8 dic. 2026; mercado negro, PLAN §3.9): si falla la pregunta
// (o responde tarde) y tiene un Bento, Tei le ofrece una segunda pregunta distinta (estado 'bento', `bento.espera`
// segundos para decidir). Una sola vez por renovación; si no lo usa, termina como un fallo.
// Anillo de Margarita (otra idea de kaffardlc, 8 dic. 2026; la pereza; mercado negro): no se activa a mano. Si vence el
// plazo para tocar «Mostrar la pregunta» sin que el Papu aparezca y tiene uno, se gasta solo y el plazo crece
// `anillo.horas` (`anillos`). Uno por renovación.
import { transaction, type Db } from "../db/database";
import type { PreguntaVotos } from "./preguntas";
import { anilloFiel, fondoNovios, tituloFiel, type BrideId, type RenovacionSettings } from "./rules";
import type { Wedding, WeddingService } from "./service";

/** bento = falló y Tei le ofrece su Bento (segunda pregunta); empezo = cuándo se le ofreció. */
export type EstadoRenovacion = "pendiente" | "jugando" | "bento" | "renovada" | "fallo" | "tarde" | "vencida" | "cumplida";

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
  /** La propuesta de la Vocaloid en #general. */
  channelId: string | null;
  messageId: string | null;
  /** El mensaje de Teto con el botón en #renovación-de-votos. */
  salaMessageId: string | null;
  /** La reabrió GyroP porque la anterior falló por culpa nuestra. */
  reabierta: boolean;
  /** Ya usó el Bento de Tei en esta renovación (solo uno). */
  bento: boolean;
  /** Ya se gastó un Anillo de Margarita en esta renovación (solo uno). */
  anillo: boolean;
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
  sala_message_id?: string | null;
  reabierta?: number;
  bento?: number;
  anillo?: number;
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
  salaMessageId: r.sala_message_id ?? null,
  reabierta: !!r.reabierta,
  bento: !!r.bento,
  anillo: !!r.anillo,
});

/** Lo que trae una boda que termina sola. */
export type Termino =
  | { kind: "oferta"; ren: Renovacion; premios: string[] }
  /** Cumplió `maxDias`: la boda termina con honores, sin propuesta. */
  | { kind: "cumplida"; ren: Renovacion; premios: string[] };

export type Empezar =
  | { kind: "pregunta"; texto: string; opciones: string[]; fin: number; credito?: string }
  | { kind: "no_es" }
  | { kind: "vencida" }
  /** Ya tocó «Renovar» (una sola oportunidad). */
  | { kind: "ya" };

export type Respuesta =
  | { kind: "renovada"; boda: Wedding; ren: Renovacion }
  | { kind: "fallo"; correcta: string; ren: Renovacion }
  | { kind: "tarde"; correcta: string; ren: Renovacion }
  /** Falló (o respondió tarde) y tiene un Bento: puede pedir otra pregunta hasta `hasta`. */
  | { kind: "bento"; tarde: boolean; hasta: number; usos: number; ren: Renovacion }
  | { kind: "no_es" }
  | { kind: "ya" };

/** El Bento de Tei del mercado negro (src/mercado/service.ts: port("bento")). */
export interface BentoPort {
  emoji: string;
  nombre: string;
  /** Segundos para decidir si lo usa. */
  espera: number;
  usos: (userId: string) => number;
  consume: (userId: string) => boolean;
}

/** El Anillo de Margarita del mercado negro (src/mercado/service.ts: port("anillo")). */
export interface AnilloPort {
  emoji: string;
  nombre: string;
  /** Horas que suma al plazo para renovar. */
  horas: number;
  usos: (userId: string) => number;
  consume: (userId: string) => boolean;
}

export type UsarBento =
  | { kind: "pregunta"; texto: string; opciones: string[]; fin: number; credito?: string; usos: number }
  | { kind: "sin_usos"; correcta: string; ren: Renovacion }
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
  /** Bento de Tei (lo conecta main.ts si existe en el mercado negro). Sin esto, una sola pregunta como antes. */
  bento: BentoPort | null = null;
  /** Anillo de Margarita (lo conecta main.ts si existe en el mercado negro). */
  anillo: AnilloPort | null = null;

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
    return (this.d.db.prepare("SELECT bot FROM bodas_renovaciones WHERE estado IN ('pendiente', 'jugando', 'bento')").all() as { bot: string }[]).map((r) => r.bot as BrideId);
  }

  /** La renovación que espera este Papu (pendiente, jugando o con el Bento), o null. */
  esperandoDe(userId: string): { bot: BrideId; hasta: number } | null {
    const r = this.d.db
      .prepare("SELECT bot, hasta FROM bodas_renovaciones WHERE user_id = ? AND estado IN ('pendiente', 'jugando', 'bento') ORDER BY hasta DESC LIMIT 1")
      .get(userId) as { bot: string; hasta: number } | undefined;
    return r ? { bot: r.bot as BrideId, hasta: r.hasta } : null;
  }

  /** La boda espera la renovación (su rol no se quita todavía). */
  esperando(bodaId: number): boolean {
    const r = this.get(bodaId);
    return !!r && (r.estado === "pendiente" || r.estado === "jugando" || r.estado === "bento");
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

  setSala(bodaId: number, messageId: string): void {
    this.d.db.prepare("UPDATE bodas_renovaciones SET sala_message_id = ? WHERE boda_id = ?").run(messageId, bodaId);
  }

  /** Hay alguien que todavía puede renovar (#renovación-de-votos se ve solo entonces). */
  hayPendientes(): boolean {
    return !!this.d.db.prepare("SELECT 1 FROM bodas_renovaciones WHERE estado IN ('pendiente', 'jugando', 'bento') LIMIT 1").get();
  }

  /** Propuestas pendientes que todavía no se publicaron (las reabiertas, o si Discord falló al publicar). */
  sinPublicar(): Renovacion[] {
    return (this.d.db.prepare("SELECT * FROM bodas_renovaciones WHERE estado = 'pendiente' AND sala_message_id IS NULL").all() as unknown as Row[]).map(toRen);
  }

  /**
   * Reabre una renovación que terminó mal por culpa nuestra (GyroP, 6 dic. 2026): vuelve a 'pendiente' con `horas`
   * para tocar el botón, la misma racha y el rol de vuelta (rol_quitado = 0: se quita de nuevo si no renueva). No se
   * reabre si el candidato o el Papu ya están en otra boda (o el candidato espera otra renovación). Con `aunqueOcupada`
   * (GyroP, 6 dic. 2026: gilberto0787, cuando Miku ya se había casado con otro), el candidato puede estar casad@: si el
   * Papu renueva, tiene dos espos@s ese día.
   */
  reabrir(bodaId: number, horas: number, t = this.now(), o: { aunqueOcupada?: boolean } = {}): { ok: true; ren: Renovacion } | { ok: false; motivo: string } {
    return transaction(this.d.db, () => {
      const r = this.get(bodaId);
      if (!r) return { ok: false, motivo: "no hay renovación de esa boda" };
      if (!["vencida", "fallo", "tarde"].includes(r.estado)) return { ok: false, motivo: `está ${r.estado}` };
      if (this.d.weddings.weddingOf(r.userId, t)) return { ok: false, motivo: "el Papu está casado con otr@" };
      if (!o.aunqueOcupada && this.d.weddings.ocupada(r.bot, t)) return { ok: false, motivo: "el candidato está casado o espera otra renovación" };
      this.d.db
        .prepare("UPDATE bodas_renovaciones SET estado = 'pendiente', hasta = ?, pregunta = NULL, empezo = NULL, channel_id = NULL, message_id = NULL, sala_message_id = NULL, reabierta = 1, bento = 0, anillo = 0 WHERE boda_id = ?")
        .run(t + horas * 3_600_000, bodaId);
      this.d.db.prepare("UPDATE bodas SET rol_quitado = 0 WHERE id = ?").run(bodaId);
      return { ok: true, ren: this.get(bodaId)! };
    });
  }

  /** Tocó «Renovar»: su pregunta (una sola vez). */
  empezar(bodaId: number, userId: string, t = this.now()): Empezar {
    const r = this.get(bodaId);
    if (!r || r.userId !== userId) return { kind: "no_es" };
    // Si el plazo acaba de vencer y tiene un Anillo de Margarita, se gasta ahora (antes de que pase el ciclo de Teto).
    if (r.estado === "pendiente" && t >= r.hasta && !r.anillo && this.anillos(t).length) return this.empezar(bodaId, userId, t);
    if (r.estado !== "pendiente") return ["jugando", "bento", "renovada", "fallo", "tarde"].includes(r.estado) ? { kind: "ya" } : { kind: "vencida" };
    if (t >= r.hasta) return { kind: "vencida" };
    const q = this.sacarPregunta(bodaId, r, "pendiente", t);
    return q ? { kind: "pregunta", ...q } : { kind: "ya" };
  }

  /** Una pregunta al azar del candidato (distinta de la anterior si hay otra) y la deja 'jugando'. null si otro llegó antes. */
  private sacarPregunta(bodaId: number, r: Renovacion, desde: EstadoRenovacion, t: number, extra = ""): { texto: string; opciones: string[]; fin: number; credito?: string } | null {
    const todas = this.d.banco.get(r.bot) ?? [];
    if (!todas.length) throw new Error(`renovación: no hay preguntas de ${r.bot}`);
    const otras = todas.filter((p) => p.texto !== r.pregunta?.texto);
    const banco = otras.length ? otras : todas;
    const p = banco[Math.floor(this.rnd() * banco.length)]!;
    const opciones = [p.correcta, ...p.otras.slice(0, 3)];
    for (let i = opciones.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [opciones[i], opciones[j]] = [opciones[j]!, opciones[i]!];
    }
    const pregunta = { texto: p.texto, opciones, correcta: opciones.indexOf(p.correcta) };
    const ok = this.d.db
      .prepare(`UPDATE bodas_renovaciones SET estado = 'jugando', pregunta = ?, empezo = ?${extra} WHERE boda_id = ? AND estado = ?`)
      .run(JSON.stringify(pregunta), t, bodaId, desde);
    if (!Number(ok.changes)) return null;
    return { texto: p.texto, opciones, fin: t + this.d.settings.segundos * 1000, ...(p.credito ? { credito: p.credito } : {}) };
  }

  /** Segundos que tiene para decidir si usa el Bento (sin Bento conectado, 0). */
  private get esperaBento(): number {
    return this.bento?.espera ?? 0;
  }

  /** Tocó «Usar el Bento»: gasta 1 y sale otra pregunta (la última oportunidad). */
  usarBento(bodaId: number, userId: string, t = this.now()): UsarBento {
    return transaction(this.d.db, () => {
      const r = this.get(bodaId);
      if (!r || r.userId !== userId) return { kind: "no_es" as const };
      if (r.estado !== "bento" || r.empezo === null || !this.bento) return { kind: "ya" as const };
      if (t > r.empezo + this.esperaBento * 1000 + GRACIA_MS) return { kind: "ya" as const };
      if (!this.bento.consume(userId)) {
        this.d.db.prepare("UPDATE bodas_renovaciones SET estado = 'fallo' WHERE boda_id = ?").run(bodaId);
        return { kind: "sin_usos" as const, correcta: r.pregunta!.opciones[r.pregunta!.correcta]!, ren: this.get(bodaId)! };
      }
      const q = this.sacarPregunta(bodaId, r, "bento", t, ", bento = 1");
      if (!q) return { kind: "ya" as const };
      return { kind: "pregunta" as const, ...q, usos: this.bento.usos(userId) };
    });
  }

  /** No quiso el Bento: termina como un fallo. */
  sinBento(bodaId: number, userId: string): Respuesta {
    return transaction(this.d.db, () => {
      const r = this.get(bodaId);
      if (!r || r.userId !== userId) return { kind: "no_es" as const };
      if (r.estado !== "bento" || !r.pregunta) return { kind: "ya" as const };
      this.d.db.prepare("UPDATE bodas_renovaciones SET estado = 'fallo' WHERE boda_id = ?").run(bodaId);
      return { kind: "fallo" as const, correcta: r.pregunta.opciones[r.pregunta.correcta]!, ren: this.get(bodaId)! };
    });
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
        // Bento de Tei: una segunda pregunta, si todavía no lo usó en esta renovación y le queda alguno.
        if (this.bento && !r.bento && this.bento.usos(userId) > 0) {
          this.d.db.prepare("UPDATE bodas_renovaciones SET estado = 'bento', empezo = ? WHERE boda_id = ?").run(t, bodaId);
          return { kind: "bento", tarde, hasta: t + this.esperaBento * 1000, usos: this.bento.usos(userId), ren: this.get(bodaId)! };
        }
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
   * Anillo de Margarita: las propuestas cuyo plazo venció sin que el Papu tocara «Mostrar la pregunta», si tiene un
   * anillo y no gastó otro en esta renovación, se alargan `anillo.horas` desde el fin del plazo. Devuelve las alargadas,
   * para avisar (llamar antes de `vencer`, que también lo hace).
   */
  anillos(t = this.now()): Renovacion[] {
    const a = this.anillo;
    if (!a) return [];
    return transaction(this.d.db, () => {
      const rows = this.d.db.prepare("SELECT * FROM bodas_renovaciones WHERE estado = 'pendiente' AND hasta <= ? AND anillo = 0").all(t) as unknown as Row[];
      const out: Renovacion[] = [];
      for (const r of rows) {
        if (a.usos(r.user_id) <= 0 || !a.consume(r.user_id)) continue;
        this.d.db.prepare("UPDATE bodas_renovaciones SET hasta = ?, anillo = 1 WHERE boda_id = ?").run(r.hasta + a.horas * 3_600_000, r.boda_id);
        out.push(this.get(r.boda_id)!);
      }
      return out;
    });
  }

  /**
   * Cierra lo vencido: propuestas sin tocar «Renovar» a tiempo (vencida), preguntas sin responder (tarde) y Bentos
   * ofrecidos sin decidir (fallo). Devuelve las que cambiaron, para avisar.
   */
  vencer(t = this.now()): Renovacion[] {
    // Primero los anillos: a quien tiene uno, el plazo vencido se alarga en vez de cerrarse.
    this.anillos(t);
    const limite = t - (this.d.settings.segundos * 1000 + GRACIA_MS + 3_000);
    const limiteBento = t - (this.esperaBento * 1000 + GRACIA_MS + 3_000);
    const rows = this.d.db
      .prepare("SELECT * FROM bodas_renovaciones WHERE (estado = 'pendiente' AND hasta <= ?) OR (estado = 'jugando' AND empezo <= ?) OR (estado = 'bento' AND empezo <= ?)")
      .all(t, limite, limiteBento) as unknown as Row[];
    const nuevo: Record<string, EstadoRenovacion> = { pendiente: "vencida", jugando: "tarde", bento: "fallo" };
    for (const r of rows) this.d.db.prepare("UPDATE bodas_renovaciones SET estado = ? WHERE boda_id = ?").run(nuevo[r.estado]!, r.boda_id);
    return rows.map((r) => this.get(r.boda_id)!);
  }
}
