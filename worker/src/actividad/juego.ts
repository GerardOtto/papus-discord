// Sala de la trivia multijugador (Actividad de Discord, PLAN §3.4): funciones puras, sin red ni Discord. El Durable
// Object (sala.ts) le pasa lo que hacen los Papus y el reloj, y reparte la vista a cada uno.
// - Todos ven la misma pregunta con su temporizador; en las de opciones se ve en vivo quien eligio cada una.
// - Si todos los que juegan ya contestaron, la pregunta termina al instante; si no, al acabarse el tiempo.
// - Se revela la correcta y cada acierto da XP (la aplica Teto, src/trivia/actividad.ts, con la regla de /trivia).
// Modos: eliminatoria (quien falla queda fuera; si fallan todos los que quedan, nadie cae) y cooperativo (el equipo
// pierde cuando todos fallaron al menos una vez). Las respuestas las revisa el codigo, nunca el LLM (regla 4).
import { isCorrect } from "../../../src/bodas/answer";
import type { ConsumiblesVista, Dificultad, Eleccion, JugadorVista, Modo, PreguntaPool, ResultadoVista, TipoConsumible, Vista } from "./tipos";

/**
 * Cuanto se muestra la respuesta antes de la siguiente pregunta: 3 s, con o sin dato curioso (pedido de GyroP, 9 nov.
 * 2026; antes 4,5 s y 2,5 s mas con dato).
 */
export const REVELAR_MS = 3000;
export const REVELAR_DATO_MS = 0;
/** Margen tras el limite (lo que tarda en llegar el clic). */
export const GRACIA_MS = 600;
export const MAX_JUGADORES = 30;
const ELECCIONES: Eleccion[] = ["mezcla", "facil", "medio", "dificil"];

/** Un acierto para que Teto le de su XP (tabla actividad_aciertos de D1). */
export interface Acierto {
  papu: string;
  pregunta: string;
  dificultad: Dificultad;
  racha: number;
  xp: number | null;
}

interface Jugador {
  id: string;
  nombre: string;
  avatar: string;
  conectado: boolean;
  juega: boolean;
  vivo: boolean;
  fallo: boolean;
  racha: number;
  aciertos: number;
  xp: number;
  orden: number;
}

interface Respuesta {
  opcion?: number;
  texto?: string;
}

interface Ronda {
  pregunta: PreguntaPool;
  n: number;
  opciones: string[];
  correcta: number;
  nonce: string;
  deadline: number;
  /** Segundos de la pregunta (con los de la boda con flower, si es de audio). */
  segundos: number;
  respuestas: Map<string, Respuesta>;
  /** Al revelar. */
  resultados?: Record<string, ResultadoVista>;
  caen?: string[];
  nadieCae?: boolean;
  hasta?: number;
}

export interface SalaDeps {
  pool: PreguntaPool[];
  now?: () => number;
  rnd?: () => number;
  /** XP de un acierto con esa racha (null = aun no se sabe; Teto la calcula igual al aplicarla). */
  xp?: (papu: string, racha: number) => number | null;
  /** Ruta de los archivos de imagen y audio. */
  mediaBase?: string;
  /** Sala del celular (23 nov. 2026): se pueden usar los consumibles de la trivia del mercado negro. */
  consumibles?: boolean;
}

/**
 * Beneficios de boda en la sala del celular (GyroP, 1 dic. 2026; los deja Neru en D1, celular_bodas): Luka borra una
 * incorrecta, flower da segundos de más en las de audio y Kanon salva la racha una vez por partida. 0 = no aplica.
 */
export interface BodaSala {
  luka: number;
  flower: number;
  kanon: number;
}

export const SIN_BODA: BodaSala = { luka: 0, flower: 0, kanon: 0 };

/** Consumibles de un Papu en la sala (los usos vienen de Teto por D1; la sala los descuenta al usarlos). */
interface Cons {
  boda: BodaSala;
  kanonUsada: boolean;
  /** La incorrecta que borró Luka en la pregunta en pantalla. */
  luka: { nonce: string; idx: number } | null;
  usos: Record<TipoConsumible, number>;
  vidas: number;
  espera: number;
  guitarra: boolean;
  baguetteUsada: boolean;
  revives: number;
  ocultas: { nonce: string; idx: number[] } | null;
  zanahoria: { nonce: string; categoria: string } | null;
  /** Falló en la ronda en pantalla y puede seguir: su racha antes de fallar. */
  salvable: { nonce: string; racha: number } | null;
}

export function barajar<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export class Sala {
  fase: Vista["fase"] = "sala";
  modo: Modo = "eliminatoria";
  eleccion: Eleccion = "mezcla";
  host: string | null = null;
  private readonly jugadores = new Map<string, Jugador>();
  private orden: PreguntaPool[] = [];
  private ronda: Ronda | null = null;
  private jugadas = 0;
  /** Cuantos empezaron la partida (en eliminatoria, con 2 o mas gana el ultimo en pie). */
  private empezaron = 0;
  private finInfo: Vista["fin"] | null = null;
  private contador = 0;
  private aciertos: Acierto[] = [];
  private readonly cons = new Map<string, Cons>();
  private readonly now: () => number;
  private readonly rnd: () => number;

  constructor(private readonly d: SalaDeps) {
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  // ───────────────────────── Papus ─────────────────────────

  /** Entra (o vuelve) un Papu. Si la partida ya empezo y no jugaba, mira hasta la siguiente. */
  unir(p: { id: string; nombre: string; avatar: string }): { ok: boolean; motivo?: string } {
    const prev = this.jugadores.get(p.id);
    if (prev) {
      Object.assign(prev, { nombre: p.nombre, avatar: p.avatar, conectado: true });
    } else {
      if (this.jugadores.size >= MAX_JUGADORES) return { ok: false, motivo: `La sala está llena (${MAX_JUGADORES} Papus).` };
      const enJuego = this.fase === "pregunta" || this.fase === "revelar";
      this.jugadores.set(p.id, { ...p, conectado: true, juega: !enJuego, vivo: !enJuego, fallo: false, racha: 0, aciertos: 0, xp: 0, orden: this.contador++ });
    }
    if (!this.host || !this.jugadores.get(this.host)?.conectado) this.host = p.id;
    return { ok: true };
  }

  /** Se fue (cerro la Actividad). Si era el anfitrion, pasa al siguiente; si ya no queda nadie, la partida se cierra. */
  salir(id: string): void {
    const j = this.jugadores.get(id);
    if (!j) return;
    j.conectado = false;
    if (this.fase === "sala" || this.fase === "fin") this.jugadores.delete(id);
    if (this.host === id) this.host = this.conectados()[0]?.id ?? null;
    if ((this.fase === "pregunta" || this.fase === "revelar") && !this.conectados().some((x) => x.juega)) {
      this.terminar("abandonaron");
      return;
    }
    if (this.fase === "pregunta" && this.todosRespondieron()) this.revelar();
  }

  private conectados(): Jugador[] {
    return [...this.jugadores.values()].filter((j) => j.conectado).sort((a, b) => a.orden - b.orden);
  }

  /** Los que deben contestar la pregunta en pantalla (eliminatoria: los que siguen en pie). */
  private participantes(): Jugador[] {
    return [...this.jugadores.values()].filter((j) => j.juega && (this.modo === "cooperativo" || j.vivo));
  }

  // ───────────────────────── sala ─────────────────────────

  /** El anfitrion elige modo y preguntas (antes de empezar o al terminar). */
  configurar(by: string, c: { modo?: Modo; eleccion?: Eleccion }): boolean {
    if (by !== this.host || (this.fase !== "sala" && this.fase !== "fin")) return false;
    if (c.modo === "eliminatoria" || c.modo === "cooperativo") this.modo = c.modo;
    if (c.eleccion && ELECCIONES.includes(c.eleccion)) this.eleccion = c.eleccion;
    return true;
  }

  private cuentas: Record<Eleccion, number> | null = null;

  /** Cuantas preguntas hay para cada eleccion (se calcula una vez: el pool completo tiene miles). */
  disponibles(): Record<Eleccion, number> {
    if (!this.cuentas) {
      const n = (e: Eleccion) => this.d.pool.filter((q) => e === "mezcla" || q.dificultad === e).length;
      this.cuentas = { mezcla: n("mezcla"), facil: n("facil"), medio: n("medio"), dificil: n("dificil") };
    }
    return this.cuentas;
  }

  /** Empieza la partida con todos los conectados (solo el anfitrion). */
  empezar(by: string): { ok: boolean; motivo?: string } {
    if (by !== this.host) return { ok: false, motivo: "Solo el anfitrión puede empezar." };
    if (this.fase !== "sala" && this.fase !== "fin") return { ok: false, motivo: "La partida ya empezó." };
    const preguntas = this.d.pool.filter((q) => this.eleccion === "mezcla" || q.dificultad === this.eleccion);
    if (!preguntas.length) return { ok: false, motivo: "No hay preguntas de esa dificultad." };
    for (const j of this.jugadores.values()) {
      if (!j.conectado) this.jugadores.delete(j.id);
      else Object.assign(j, { juega: true, vivo: true, fallo: false, racha: 0, aciertos: 0, xp: 0 });
    }
    this.empezaron = this.jugadores.size;
    for (const c of this.cons.values()) Object.assign(c, { guitarra: false, baguetteUsada: false, revives: 0, ocultas: null, zanahoria: null, salvable: null, kanonUsada: false, luka: null });
    this.orden = barajar(preguntas, this.rnd);
    this.jugadas = 0;
    this.finInfo = null;
    this.siguiente();
    return { ok: true };
  }

  /** Vuelve a la sala para elegir otra partida (solo el anfitrion, al terminar). */
  otra(by: string): boolean {
    if (by !== this.host || this.fase !== "fin") return false;
    this.fase = "sala";
    this.finInfo = null;
    this.ronda = null;
    for (const j of this.jugadores.values()) Object.assign(j, { juega: true, vivo: true, fallo: false, racha: 0 });
    return true;
  }

  // ───────────────────────── preguntas ─────────────────────────

  private siguiente(): void {
    const pregunta = this.orden.shift()!;
    this.jugadas++;
    const opciones = pregunta.tipo === "opciones" ? barajar([pregunta.respuesta, ...pregunta.otras], this.rnd) : [];
    const correcta = opciones.indexOf(pregunta.respuesta);
    const nonce = `${this.now().toString(36)}${(this.contador++).toString(36)}`;
    // Beneficios de boda: flower alarga las de audio (el reloj es uno para la sala) y Luka borra una incorrecta.
    const boda = this.d.consumibles ? this.participantes().map((j) => this.cons.get(j.id)).filter((c): c is Cons => !!c) : [];
    const extra = pregunta.media?.tipo === "audio" ? Math.max(0, ...boda.map((c) => c.boda.flower)) : 0;
    const malas = opciones.map((_, k) => k).filter((k) => k !== correcta);
    for (const c of boda) c.luka = c.boda.luka > 0 && opciones.length >= 3 ? { nonce, idx: malas[Math.floor(this.rnd() * malas.length)]! } : null;
    this.ronda = {
      pregunta,
      n: this.jugadas,
      opciones,
      correcta,
      nonce,
      deadline: this.now() + (pregunta.segundos + extra) * 1000,
      segundos: pregunta.segundos + extra,
      respuestas: new Map(),
    };
    this.fase = "pregunta";
  }

  /** Contesta la pregunta en pantalla (una sola vez). Devuelve false si no vale (vieja, fuera de tiempo, ya contesto…). */
  responder(id: string, nonce: string, r: { opcion?: number; texto?: string }): boolean {
    const ronda = this.ronda;
    if (this.fase !== "pregunta" || !ronda || ronda.nonce !== nonce) return false;
    if (this.now() > ronda.deadline + GRACIA_MS) return false;
    if (!this.participantes().some((j) => j.id === id) || ronda.respuestas.has(id)) return false;
    if (ronda.pregunta.tipo === "opciones") {
      if (!Number.isInteger(r.opcion) || r.opcion! < 0 || r.opcion! >= ronda.opciones.length) return false;
      ronda.respuestas.set(id, { opcion: r.opcion });
    } else {
      const texto = (r.texto ?? "").trim().slice(0, 100);
      if (!texto) return false;
      ronda.respuestas.set(id, { texto });
    }
    if (this.todosRespondieron()) this.revelar();
    return true;
  }

  /** ¿Ya contestaron todos los que siguen conectados y deben contestar? */
  private todosRespondieron(): boolean {
    const r = this.ronda!;
    const faltan = this.participantes().filter((j) => j.conectado && !r.respuestas.has(j.id));
    return faltan.length === 0;
  }

  private revelar(): void {
    const r = this.ronda!;
    const q = r.pregunta;
    const resultados: Record<string, ResultadoVista> = {};
    const fallaron: Jugador[] = [];
    const participantes = this.participantes();
    for (const j of participantes) {
      const resp = r.respuestas.get(j.id);
      const ok = !!resp && (q.tipo === "opciones" ? resp.opcion === r.correcta : isCorrect(resp.texto ?? "", q.aceptadas));
      let xp: number | null = 0;
      let kanon = false;
      if (ok) {
        j.racha++;
        j.aciertos++;
        xp = this.d.xp ? this.d.xp(j.id, j.racha) : null;
        if (xp && this.cons.get(j.id)?.guitarra) xp *= 2;
        if (xp) j.xp += xp;
        this.aciertos.push({ papu: j.id, pregunta: q.id, dificultad: q.dificultad, racha: j.racha, xp });
      } else {
        const c = this.d.consumibles ? this.cons.get(j.id) : undefined;
        if (c && c.boda.kanon > 0 && !c.kanonUsada) {
          // Boda con Kanon: salva la racha una vez por partida (sigue en pie, sin gastar nada).
          c.kanonUsada = true;
          kanon = true;
        } else {
          if (c && this.modo === "eliminatoria" && this.puedeSeguir(c)) c.salvable = { nonce: r.nonce, racha: j.racha };
          j.racha = 0;
          fallaron.push(j);
        }
      }
      resultados[j.id] = { ok, xp: ok ? xp : 0, ...(kanon ? { kanon: true } : {}), ...(resp?.opcion !== undefined ? { opcion: resp.opcion } : {}), ...(resp?.texto !== undefined ? { texto: resp.texto } : {}) };
    }
    let caen: string[] = [];
    let nadieCae = false;
    if (this.modo === "eliminatoria") {
      // Con 2 o mas en pie, si fallan todos nadie cae (asi siempre hay un ganador). Solo, fallar es perder.
      if (participantes.length >= 2 && fallaron.length === participantes.length) nadieCae = true;
      else for (const j of fallaron) (j.vivo = false), caen.push(j.id);
    } else {
      for (const j of fallaron) j.fallo = true;
      caen = [];
    }
    // Si alguien que cae puede seguir con la Baguette, se le da su tiempo para decidir.
    const espera = Math.max(0, ...caen.map((id) => (this.cons.get(id)?.salvable?.nonce === r.nonce ? this.cons.get(id)!.espera * 1000 : 0)));
    Object.assign(r, { resultados, caen, nadieCae, hasta: this.now() + Math.max(REVELAR_MS + (q.dato ? REVELAR_DATO_MS : 0), espera) });
    this.fase = "revelar";
  }

  /** Tras revelar: la siguiente pregunta o el final. */
  private avanzar(): void {
    const juegan = [...this.jugadores.values()].filter((j) => j.juega);
    if (this.modo === "eliminatoria") {
      const vivos = juegan.filter((j) => j.vivo);
      if (vivos.length === 0) return this.terminar("eliminados");
      if (this.empezaron >= 2 && vivos.length === 1) return this.terminar("ganador", vivos[0]!.id);
    } else if (juegan.length && juegan.every((j) => j.fallo)) return this.terminar("todos-fallaron");
    if (!this.orden.length) return this.terminar("sin-preguntas");
    this.siguiente();
  }

  private terminar(motivo: NonNullable<Vista["fin"]>["motivo"], ganador?: string): void {
    this.fase = "fin";
    this.finInfo = { motivo, preguntas: this.jugadas, ...(ganador ? { ganador } : {}) };
    this.orden = [];
    for (const j of this.jugadores.values()) if (!j.conectado) this.jugadores.delete(j.id);
    if (this.host && !this.jugadores.has(this.host)) this.host = this.conectados()[0]?.id ?? null;
  }

  // ───────────────────────── consumibles (sala del celular) ─────────────────────────

  /** Usos de un Papu (los deja Teto en D1). Conserva lo que ya pasó en la partida en curso. */
  setConsumibles(id: string, c: { usos: Record<TipoConsumible, number>; vidas: number; espera: number; boda?: BodaSala }): void {
    const prev = this.cons.get(id);
    const boda = c.boda ?? SIN_BODA;
    if (prev) Object.assign(prev, { ...c, boda });
    else this.cons.set(id, { ...c, boda, kanonUsada: false, luka: null, guitarra: false, baguetteUsada: false, revives: 0, ocultas: null, zanahoria: null, salvable: null });
  }

  private puedeSeguir(c: Cons): boolean {
    return c.vidas > 0 && c.revives < c.vidas && (c.baguetteUsada || c.usos.baguette > 0);
  }

  /** Temas que quedan por salir en la partida (para la Zanahoria), con cuántas preguntas tiene cada uno. */
  private temas(): { categoria: string; n: number }[] {
    const m = new Map<string, number>();
    for (const q of this.orden) m.set(q.categoria, (m.get(q.categoria) ?? 0) + 1);
    return [...m].map(([categoria, n]) => ({ categoria, n })).sort((a, b) => b.n - a.n);
  }

  /**
   * Usa un consumible (solo en la sala del celular). `gasto` = se descontó un uso (Teto lo descuenta de verdad);
   * la Baguette gasta solo la primera vez en la partida, como en /trivia.
   */
  usar(id: string, tipo: TipoConsumible, categoria?: string): { ok: boolean; motivo?: string; gasto?: boolean } {
    const c = this.cons.get(id);
    const r = this.ronda;
    if (!this.d.consumibles || !c) return { ok: false, motivo: "Aquí no se pueden usar consumibles." };
    const sin = { ok: false, motivo: "Ya no te quedan usos de ese consumible." };
    if (tipo === "baguette") {
      if (this.fase !== "revelar" || !r || c.salvable?.nonce !== r.nonce) return { ok: false, motivo: "La Baguette se usa al fallar." };
      if (!this.puedeSeguir(c)) return sin;
      const j = this.jugadores.get(id)!;
      const gasto = !c.baguetteUsada;
      if (gasto) c.usos.baguette--;
      c.baguetteUsada = true;
      c.revives++;
      j.vivo = true;
      j.racha = c.salvable.racha;
      c.salvable = null;
      r.caen = (r.caen ?? []).filter((x) => x !== id);
      r.hasta = this.now();
      return { ok: true, gasto };
    }
    if (this.fase !== "pregunta" || !r || r.respuestas.has(id) || !this.participantes().some((j) => j.id === id)) return { ok: false, motivo: "Úsalo mientras se contesta una pregunta." };
    if (c.usos[tipo] <= 0) return sin;
    if (tipo === "celular") {
      if (r.pregunta.tipo !== "opciones" || r.opciones.length < 4 || c.ocultas?.nonce === r.nonce) return { ok: false, motivo: "El Celular de Neru va en preguntas de 4 opciones (una vez por pregunta)." };
      // Siempre queda al menos una incorrecta (con la de Luka ya borrada, borra una sola).
      const lukaIdx = c.luka?.nonce === r.nonce ? c.luka.idx : -1;
      const quedan = r.opciones.map((_, k) => k).filter((k) => k !== r.correcta && k !== lukaIdx);
      const malas = barajar(quedan, this.rnd).slice(0, Math.min(2, quedan.length - 1));
      c.ocultas = { nonce: r.nonce, idx: malas.sort((a, b) => a - b) };
    } else if (tipo === "guitarra") {
      if (c.guitarra) return { ok: false, motivo: "La Guitarra ya suena en esta partida." };
      c.guitarra = true;
    } else {
      if (c.zanahoria?.nonce === r.nonce) return { ok: false, motivo: "Ya elegiste el tema de la siguiente." };
      const k = this.orden.findIndex((q) => q.categoria === categoria);
      if (!categoria || k < 0) return { ok: false, motivo: "Ese tema ya no tiene preguntas." };
      const [q] = this.orden.splice(k, 1);
      this.orden.unshift(q!);
      c.zanahoria = { nonce: r.nonce, categoria };
    }
    c.usos[tipo]--;
    return { ok: true, gasto: true };
  }

  private consumiblesVista(yo: string): ConsumiblesVista | undefined {
    const c = this.d.consumibles ? this.cons.get(yo) : undefined;
    if (!c) return undefined;
    const r = this.ronda;
    const seguir = this.fase === "revelar" && r && c.salvable?.nonce === r.nonce && this.puedeSeguir(c) ? { vidas: c.vidas - c.revives, restante: Math.max(0, (r.hasta ?? 0) - this.now()) } : null;
    return {
      usos: { ...c.usos },
      guitarra: c.guitarra,
      ocultas: r && c.ocultas?.nonce === r.nonce ? c.ocultas.idx : [],
      luka: r && c.luka?.nonce === r.nonce ? [c.luka.idx] : [],
      kanon: c.boda.kanon > 0 && !c.kanonUsada,
      temas: this.fase === "pregunta" ? this.temas() : [],
      zanahoria: r && c.zanahoria?.nonce === r.nonce ? c.zanahoria.categoria : null,
      seguir,
    };
  }

  // ───────────────────────── reloj ─────────────────────────

  /** Lo llama el temporizador: cierra la pregunta vencida o pasa de la respuesta a la siguiente. */
  tick(): void {
    const t = this.now();
    if (this.fase === "pregunta" && this.ronda && t >= this.ronda.deadline + GRACIA_MS) this.revelar();
    else if (this.fase === "revelar" && this.ronda?.hasta !== undefined && t >= this.ronda.hasta) this.avanzar();
  }

  /** Cuando hay que llamar a tick (null = nada pendiente). */
  proximo(): number | null {
    if (this.fase === "pregunta" && this.ronda) return this.ronda.deadline + GRACIA_MS;
    if (this.fase === "revelar" && this.ronda?.hasta !== undefined) return this.ronda.hasta;
    return null;
  }

  /** Aciertos nuevos desde la ultima vez (para guardarlos en D1). */
  sacarAciertos(): Acierto[] {
    const a = this.aciertos;
    this.aciertos = [];
    return a;
  }

  /** Ids de quienes juegan la partida en curso. */
  ids(): string[] {
    return [...this.jugadores.values()].filter((j) => j.conectado).map((j) => j.id);
  }

  // ───────────────────────── vista ─────────────────────────

  vista(yo: string): Vista {
    const r = this.ronda;
    const t = this.now();
    const jugadores: JugadorVista[] = [...this.jugadores.values()]
      .sort((a, b) => a.orden - b.orden)
      .map((j) => ({
        id: j.id,
        nombre: j.nombre,
        avatar: j.avatar,
        conectado: j.conectado,
        juega: j.juega,
        vivo: j.vivo,
        fallo: j.fallo,
        racha: j.racha,
        aciertos: j.aciertos,
        xp: j.xp,
        respondio: this.fase === "pregunta" && !!r?.respuestas.has(j.id),
      }));
    const v: Vista = { fase: this.fase, modo: this.modo, eleccion: this.eleccion, host: this.host, yo, jugadores, disponibles: this.disponibles() };
    const cv = this.consumiblesVista(yo);
    if (cv) v.consumibles = cv;
    if (r && (this.fase === "pregunta" || this.fase === "revelar")) {
      const q = r.pregunta;
      const elecciones = r.opciones.map(() => [] as string[]);
      for (const [id, resp] of r.respuestas) if (resp.opcion !== undefined) elecciones[resp.opcion]?.push(id);
      v.pregunta = {
        n: r.n,
        nonce: r.nonce,
        dificultad: q.dificultad,
        tipo: q.tipo,
        texto: q.texto,
        ...(q.credito ? { credito: q.credito } : {}),
        opciones: r.opciones,
        ...(q.media ? { media: { tipo: q.media.tipo, url: `${this.d.mediaBase ?? "media/"}${q.media.archivo}` } } : {}),
        segundos: r.segundos,
        restante: Math.max(0, r.deadline - t),
        elecciones,
      };
      if (this.fase === "revelar") {
        v.revelar = {
          correcta: r.correcta,
          respuesta: q.respuesta,
          ...(q.dato ? { dato: q.dato } : {}),
          resultados: r.resultados ?? {},
          caen: r.caen ?? [],
          nadieCae: r.nadieCae ?? false,
          restante: Math.max(0, (r.hasta ?? t) - t),
        };
      }
    }
    if (this.fase === "fin" && this.finInfo) v.fin = this.finInfo;
    return v;
  }
}
