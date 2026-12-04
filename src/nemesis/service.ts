// Ruleta de Némesis (PLAN §3.12): desafíos entre dos Papus, la apuesta de cada uno (solo Shaulitas), el
// revólver (una bala en una recámara al azar) y el pago al que sobrevive, menos la tajada de Némesis. Una partida a la
// vez en todo el servidor. Si el bot se reinicia a la mitad, se devuelve todo (recover). Sin Discord:
// src/discord/nemesis.ts es el canal.
import { randomBytes } from "node:crypto";
import type { BodaPort } from "../bodas/beneficios";
import type { CoinService } from "../coins/service";
import { transaction, type Db } from "../db/database";
import { cachipun, ganadorTrivia, MANOS, marcadorTrivia, repartoSoborno, type Juego, type Mano, type PreguntaDuelo, type RespuestaDuelo } from "./juegos";
import { apuestaCasa, checkApuesta, reparto, shooterAt, type NemesisSettings } from "./rules";

export type EstadoDuelo = "pendiente" | "jugando" | "terminada" | "rechazada" | "vencida" | "devuelta";

export interface Duelo {
  id: string;
  retador: string;
  rival: string;
  apuesta: number;
  estado: EstadoDuelo;
  /** Recámara con la bala (0 = la primera que se dispara); null mientras no acepta. */
  bala: number | null;
  /** Quién jala primero: 0 = el retador, 1 = el rival. */
  primero: 0 | 1 | null;
  /** Turno en curso (0, 1, 2…) = recámaras ya disparadas. */
  turno: number;
  ganador: string | null;
  tajada: number | null;
  premio: number | null;
  canal: string | null;
  mensaje: string | null;
  mesa: string | null;
  /** El retador es un Vocaloid (desafío de la casa): no pone Shaulitas y, si gana, no cobra nada. */
  casa: boolean;
  /** Qué desafío es (23 nov. 2026); la ruleta es el de siempre. */
  juego: Juego;
  /** Estado de cachipún, soborno y trivia (null en la ruleta). */
  datos: DatosJuego | null;
  creadaAt: number;
  venceAt: number;
}

/** Lo que eligió cada uno ([retador, rival]) en cada ronda. `inicio` = cuándo empezó la ronda en curso (ms). */
export interface DatosJuego {
  inicio: number;
  manos?: [Mano | null, Mano | null][];
  /** Soborno: el número elegido (1 a 10) y lo que se le cobró a cada uno. */
  sobornos?: [number | null, number | null];
  cobrado?: [number, number];
  preguntas?: PreguntaDuelo[];
  resp?: [RespuestaDuelo | null, RespuestaDuelo | null][];
  /** A quién se le acabó el tiempo en la última ronda resuelta (para el texto). */
  auto?: [boolean, boolean];
}

export type Resultado<T> = ({ ok: true } & T) | { ok: false; motivo: string };

export interface Disparo {
  duelo: Duelo;
  /** Turno de este disparo y quién jaló (su id). */
  turno: number;
  quien: string;
  bang: boolean;
  /** Jaló Némesis porque se le acabó el tiempo. */
  auto: boolean;
}

export interface NemesisServiceDeps {
  db: Db;
  settings: NemesisSettings;
  coins: CoinService;
  now?: () => number;
  rnd?: () => number;
}

interface Row {
  id: string;
  retador: string;
  rival: string;
  apuesta: number;
  estado: EstadoDuelo;
  bala: number | null;
  primero: number | null;
  turno: number;
  ganador: string | null;
  tajada: number | null;
  premio: number | null;
  canal: string | null;
  mensaje: string | null;
  mesa: string | null;
  casa: number;
  juego: string | null;
  datos: string | null;
  creada_at: number;
  vence_at: number;
}

const toDuelo = (r: Row): Duelo => ({
  id: r.id,
  retador: r.retador,
  rival: r.rival,
  apuesta: r.apuesta,
  estado: r.estado,
  bala: r.bala,
  primero: r.primero === null ? null : (r.primero as 0 | 1),
  turno: r.turno,
  ganador: r.ganador,
  tajada: r.tajada,
  premio: r.premio,
  canal: r.canal,
  mensaje: r.mensaje,
  mesa: r.mesa,
  casa: r.casa === 1,
  juego: (r.juego ?? "ruleta") as Juego,
  datos: r.datos ? (JSON.parse(r.datos) as DatosJuego) : null,
  creadaAt: r.creada_at,
  venceAt: r.vence_at,
});

export class NemesisService {
  private readonly now: () => number;
  private readonly rnd: () => number;

  /** Beneficio de boda (1 dic. 2026): casado con Haku, Némesis le cobra menos. */
  boda?: BodaPort;

  /** La config con la tajada de Némesis para ese ganador (con Haku, la de su boda). */
  private settingsPara(ganador: string): NemesisSettings {
    const haku = this.boda?.valor(ganador, "haku", "comision");
    return haku !== null && haku !== undefined && haku < this.d.settings.tajada ? { ...this.d.settings, tajada: haku } : this.d.settings;
  }

  constructor(private readonly d: NemesisServiceDeps) {
    this.now = d.now ?? Date.now;
    this.rnd = d.rnd ?? Math.random;
  }

  get settings(): NemesisSettings {
    return this.d.settings;
  }

  get(id: string): Duelo | null {
    const r = this.d.db.prepare("SELECT * FROM nemesis WHERE id = ?").get(id) as unknown as Row | undefined;
    return r ? toDuelo(r) : null;
  }

  /** La partida en curso (pendiente o jugando), si hay: una a la vez en todo el servidor. */
  active(): Duelo | null {
    const r = this.d.db.prepare("SELECT * FROM nemesis WHERE estado IN ('pendiente', 'jugando') ORDER BY creada_at DESC LIMIT 1").get() as unknown as Row | undefined;
    return r ? toDuelo(r) : null;
  }

  /** Shaulitas de un Papu (lo único que se apuesta). */
  coinsOf(userId: string): number {
    return this.d.coins.wallet(userId).monedas;
  }

  /** Id del Papu que jala en el turno en curso. */
  shooter(x: Duelo): string {
    return shooterAt(x.primero ?? 0, x.turno) === 0 ? x.retador : x.rival;
  }

  // ───────────────────────── desafío ─────────────────────────

  /** El retador desafía al rival: se le cobra su apuesta en el momento (se devuelve si no acepta). */
  challenge(retador: string, rival: string, apuesta: number, canal: string | null, juego: Juego = "ruleta"): Resultado<{ duelo: Duelo }> {
    if (retador === rival) return { ok: false, motivo: "No puedes desafiarte a ti mism@. Némesis no dispara dos veces al mismo pecador. 🔫" };
    if (this.active()) return { ok: false, motivo: "Ya hay un desafío de Némesis en curso: espera a que termine." };
    // Soborno a ciegas: no hay apuesta fija (cada uno paga lo que elige al jugar); basta con tener para el mínimo.
    if (juego === "soborno") apuesta = 0;
    const check = juego === "soborno" ? this.alcanzaSoborno(retador) : checkApuesta(this.d.settings, apuesta, this.coinsOf(retador), juego);
    if (!check.ok) return check;
    return transaction(this.d.db, () => {
      if (apuesta > 0 && !this.d.coins.spend(retador, apuesta, `apuesta ${juego} de Némesis`)) return { ok: false as const, motivo: "No te alcanzan las Shaulitas." };
      const id = randomBytes(5).toString("hex");
      const t = this.now();
      this.d.db
        .prepare("INSERT INTO nemesis (id, retador, rival, apuesta, canal, juego, creada_at, vence_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, retador, rival, apuesta, canal, juego, t, t + this.d.settings.aceptarMinutos * 60_000);
      return { ok: true as const, duelo: this.get(id)! };
    });
  }

  /**
   * Un Vocaloid (la casa) desafía a un Papu: al bot no se le cobra nada. La apuesta la decide la racha de la casa
   * (apuestaCasa); el Papu la paga si acepta, como siempre.
   */
  challengeHouse(botUserId: string, rival: string, canal: string | null): Resultado<{ duelo: Duelo }> {
    if (botUserId === rival) return { ok: false, motivo: "Un Vocaloid no se desafía a sí mismo." };
    if (this.active()) return { ok: false, motivo: "Ya hay una Ruleta de Némesis en curso." };
    const apuesta = this.houseBet();
    const check = checkApuesta(this.d.settings, apuesta, this.coinsOf(rival));
    if (!check.ok) return check;
    const id = randomBytes(5).toString("hex");
    const t = this.now();
    this.d.db
      .prepare("INSERT INTO nemesis (id, retador, rival, apuesta, canal, casa, creada_at, vence_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)")
      .run(id, botUserId, rival, apuesta, canal, t, t + this.d.settings.aceptarMinutos * 60_000);
    return { ok: true, duelo: this.get(id)! };
  }

  /** Victorias seguidas de la casa (desde su última derrota). Los rechazos y vencidos no cuentan. */
  houseStreak(): number {
    const rows = this.d.db.prepare("SELECT retador, ganador FROM nemesis WHERE casa = 1 AND estado = 'terminada' ORDER BY terminada_at DESC, rowid DESC LIMIT 50").all() as unknown as { retador: string; ganador: string }[];
    let n = 0;
    for (const r of rows) {
      if (r.ganador !== r.retador) break;
      n++;
    }
    return n;
  }

  /** Apuesta del próximo desafío de los Vocaloids: sube con cada victoria de la casa y vuelve al inicio si pierde. */
  houseBet(): number {
    return apuestaCasa(this.d.settings, this.houseStreak());
  }

  /** Desafíos de la casa creados desde `since` (ms). */
  houseChallengesSince(since: number): { rival: string; creadaAt: number }[] {
    return (this.d.db.prepare("SELECT rival, creada_at FROM nemesis WHERE casa = 1 AND creada_at >= ? ORDER BY creada_at DESC").all(since) as unknown as { rival: string; creada_at: number }[]).map((r) => ({ rival: r.rival, creadaAt: r.creada_at }));
  }

  setMessage(id: string, canal: string, mensaje: string): void {
    this.d.db.prepare("UPDATE nemesis SET canal = ?, mensaje = ? WHERE id = ?").run(canal, mensaje, id);
  }

  setMesa(id: string, mesa: string): void {
    this.d.db.prepare("UPDATE nemesis SET mesa = ? WHERE id = ?").run(mesa, id);
  }

  /** El rival acepta: paga su apuesta, se carga el revólver (bala al azar) y se sortea quién empieza. */
  accept(id: string, userId: string, preguntas: PreguntaDuelo[] = []): Resultado<{ duelo: Duelo }> {
    const x = this.get(id);
    if (!x || x.estado !== "pendiente") return { ok: false, motivo: "Este desafío ya no está abierto." };
    if (userId !== x.rival) return { ok: false, motivo: "Este desafío no es para ti. 🔫" };
    if (this.now() >= x.venceAt) return { ok: false, motivo: "El desafío ya venció." };
    const check = x.juego === "soborno" ? this.alcanzaSoborno(userId) : checkApuesta(this.d.settings, x.apuesta, this.coinsOf(userId), x.juego);
    if (!check.ok) return { ok: false, motivo: `${check.motivo.replace(/^No te alcanza/, "No te alcanza para aceptar")}` };
    if (x.juego === "trivia" && preguntas.length < 1) return { ok: false, motivo: "No encontré preguntas para el duelo. Inténtalo de nuevo." };
    if (x.juego !== "ruleta") return this.acceptJuego(x, userId, preguntas);
    return transaction(this.d.db, () => {
      if (!this.d.coins.spend(userId, x.apuesta, "apuesta ruleta de Némesis")) return { ok: false as const, motivo: "No te alcanzan las Shaulitas." };
      const bala = Math.min(this.d.settings.recamaras - 1, Math.floor(this.rnd() * this.d.settings.recamaras));
      const primero = this.rnd() < 0.5 ? 0 : 1;
      this.d.db.prepare("UPDATE nemesis SET estado = 'jugando', bala = ?, primero = ?, turno = 0 WHERE id = ?").run(bala, primero, id);
      return { ok: true as const, duelo: this.get(id)! };
    });
  }

  /** El rival rechaza (o el retador lo retira): se le devuelve la apuesta al retador. */
  reject(id: string, userId: string): Resultado<{ duelo: Duelo; retirado: boolean }> {
    const x = this.get(id);
    if (!x || x.estado !== "pendiente") return { ok: false, motivo: "Este desafío ya no está abierto." };
    if (userId !== x.rival && userId !== x.retador) return { ok: false, motivo: "Este desafío no es para ti. 🔫" };
    this.close(x, "rechazada");
    return { ok: true, duelo: this.get(id)!, retirado: userId === x.retador };
  }

  /** Desafío sin respuesta a tiempo: vence y se devuelve la apuesta. null si no venció ninguno. */
  expire(): Duelo | null {
    const x = this.active();
    if (!x || x.estado !== "pendiente" || this.now() < x.venceAt) return null;
    this.close(x, "vencida");
    return this.get(x.id);
  }

  private close(x: Duelo, estado: "rechazada" | "vencida"): void {
    transaction(this.d.db, () => {
      if (!x.casa && x.apuesta > 0) this.d.coins.adjust(x.retador, "monedas", x.apuesta, `${x.juego} de Némesis ${estado} (devolución)`);
      this.d.db.prepare("UPDATE nemesis SET estado = ?, terminada_at = ? WHERE id = ?").run(estado, this.now(), x.id);
    });
  }

  // ───────────────────────── el revólver ─────────────────────────

  /**
   * Jala el gatillo en el turno `turno` (el botón lo lleva, así un doble clic no dispara dos veces). `userId` = quien
   * tocó el botón (null = Némesis jala por él porque se le acabó el tiempo). Si sale la bala, paga al otro.
   */
  pull(id: string, turno: number, userId: string | null): Resultado<{ disparo: Disparo }> {
    return transaction(this.d.db, () => {
      const x = this.get(id);
      if (!x || x.estado !== "jugando" || x.bala === null) return { ok: false as const, motivo: "Esta partida ya terminó." };
      if (x.turno !== turno) return { ok: false as const, motivo: "Ese turno ya pasó." };
      const quien = this.shooter(x);
      if (userId !== null && userId !== quien) return { ok: false as const, motivo: userId === x.retador || userId === x.rival ? "No es tu turno: espera a que jale el otro. 🔫" : "No estás en esta partida. 🔫" };
      const bang = x.turno === x.bala;
      if (bang) {
        const ganador = quien === x.retador ? x.rival : x.retador;
        const { tajada, premio } = reparto(this.settingsPara(ganador), x.apuesta);
        // Desafío de la casa: si gana el Vocaloid, la apuesta del Papu sale de circulación (al bot no se le paga).
        if (!(x.casa && ganador === x.retador)) this.d.coins.adjust(ganador, "monedas", premio, `ruleta de Némesis ${id} ganada`);
        this.d.db.prepare("UPDATE nemesis SET estado = 'terminada', ganador = ?, tajada = ?, premio = ?, terminada_at = ? WHERE id = ?").run(ganador, tajada, premio, this.now(), id);
      } else this.d.db.prepare("UPDATE nemesis SET turno = turno + 1 WHERE id = ?").run(id);
      return { ok: true as const, disparo: { duelo: this.get(id)!, turno, quien, bang, auto: userId === null } };
    });
  }

  // ───────────────────────── cachipún, soborno y trivia ─────────────────────────

  private alcanzaSoborno(userId: string): { ok: true } | { ok: false; motivo: string } {
    const v = this.d.settings.juegos.soborno.valor;
    const tiene = this.coinsOf(userId);
    return tiene >= v ? { ok: true } : { ok: false, motivo: `No te alcanza: el soborno mínimo es de ${v} Shaulitas y tienes ${tiene}.` };
  }

  private acceptJuego(x: Duelo, userId: string, preguntas: PreguntaDuelo[]): Resultado<{ duelo: Duelo }> {
    return transaction(this.d.db, () => {
      if (x.apuesta > 0 && !this.d.coins.spend(userId, x.apuesta, `apuesta ${x.juego} de Némesis`)) return { ok: false as const, motivo: "No te alcanzan las Shaulitas." };
      const datos: DatosJuego = { inicio: this.now() };
      if (x.juego === "cachipun") datos.manos = [[null, null]];
      if (x.juego === "soborno") Object.assign(datos, { sobornos: [null, null], cobrado: [0, 0] });
      if (x.juego === "trivia") Object.assign(datos, { preguntas, resp: [[null, null]] });
      this.d.db.prepare("UPDATE nemesis SET estado = 'jugando', turno = 0, datos = ? WHERE id = ?").run(JSON.stringify(datos), x.id);
      return { ok: true as const, duelo: this.get(x.id)! };
    });
  }

  private lado(x: Duelo, userId: string): 0 | 1 | null {
    return userId === x.retador ? 0 : userId === x.rival ? 1 : null;
  }

  /**
   * Un jugador elige en secreto en la ronda `ronda` (el botón la lleva, así un doble clic no cuenta dos veces): una mano
   * del cachipún, un número del soborno (se cobra al elegir) o una opción de la trivia. Cuando eligieron los dos, se
   * resuelve la ronda. `completa` = la ronda ya se resolvió.
   */
  elegir(id: string, ronda: number, userId: string, valor: string | number): Resultado<{ duelo: Duelo; completa: boolean }> {
    return transaction(this.d.db, () => {
      const x = this.get(id);
      if (!x || x.estado !== "jugando" || !x.datos || x.juego === "ruleta") return { ok: false as const, motivo: "Esta partida ya terminó." };
      if (x.turno !== ronda) return { ok: false as const, motivo: "Esa ronda ya pasó." };
      const j = this.lado(x, userId);
      if (j === null) return { ok: false as const, motivo: "No estás en esta partida. 👀" };
      const d = x.datos;
      if (x.juego === "cachipun") {
        if (!MANOS.includes(valor as Mano)) return { ok: false as const, motivo: "Esa mano no existe." };
        if (d.manos![ronda]![j]) return { ok: false as const, motivo: "Ya elegiste en esta ronda. 🤫" };
        d.manos![ronda]![j] = valor as Mano;
      } else if (x.juego === "soborno") {
        const s = this.d.settings.juegos.soborno;
        const n = Number(valor);
        if (!Number.isInteger(n) || n < 1 || n > s.maximo) return { ok: false as const, motivo: `Elige un número del 1 al ${s.maximo}.` };
        if (d.sobornos![j] !== null) return { ok: false as const, motivo: "Ya le pasaste tu soborno a Gallerian. 🤫" };
        if (!this.d.coins.spend(userId, n * s.valor, "soborno a ciegas de Gallerian")) return { ok: false as const, motivo: `No te alcanza para ${n * s.valor} Shaulitas. Elige un número más bajo.` };
        d.sobornos![j] = n;
        d.cobrado![j] = n * s.valor;
      } else {
        const op = Number(valor);
        const p = d.preguntas![ronda];
        if (!p || !Number.isInteger(op) || op < 0 || op >= p.opciones.length) return { ok: false as const, motivo: "Esa opción no existe." };
        if (d.resp![ronda]![j]) return { ok: false as const, motivo: "Ya contestaste esta pregunta. 🤫" };
        d.resp![ronda]![j] = { op, ms: Math.max(0, this.now() - d.inicio) };
      }
      d.auto = [false, false];
      return this.quizasResolver(x, d);
    });
  }

  /** Se acabó el tiempo de la ronda `ronda`: Némesis elige por quien no eligió y se resuelve. */
  timeout(id: string, ronda: number): Resultado<{ duelo: Duelo; completa: boolean }> {
    return transaction(this.d.db, () => {
      const x = this.get(id);
      if (!x || x.estado !== "jugando" || !x.datos || x.juego === "ruleta" || x.turno !== ronda) return { ok: false as const, motivo: "Esa ronda ya pasó." };
      const d = x.datos;
      const auto: [boolean, boolean] = [false, false];
      for (const j of [0, 1] as const) {
        if (x.juego === "cachipun" && !d.manos![ronda]![j]) {
          d.manos![ronda]![j] = MANOS[Math.min(2, Math.floor(this.rnd() * 3))]!;
          auto[j] = true;
        }
        if (x.juego === "soborno" && d.sobornos![j] === null) {
          // Gallerian anota el soborno mínimo si le alcanza; si no, 0 (y pierde).
          const v = this.d.settings.juegos.soborno.valor;
          const paga = this.d.coins.spend(j === 0 ? x.retador : x.rival, v, "soborno a ciegas de Gallerian (tiempo agotado)");
          d.sobornos![j] = paga ? 1 : 0;
          d.cobrado![j] = paga ? v : 0;
          auto[j] = true;
        }
        if (x.juego === "trivia" && !d.resp![ronda]![j]) {
          d.resp![ronda]![j] = { op: -1, ms: this.d.settings.juegos.trivia.segundos * 1000 };
          auto[j] = true;
        }
      }
      d.auto = auto;
      return this.quizasResolver(x, d);
    });
  }

  /** Si los dos eligieron: resuelve la ronda (paga, empata o pasa a la siguiente). Guarda los datos siempre. */
  private quizasResolver(x: Duelo, d: DatosJuego): { ok: true; duelo: Duelo; completa: boolean } {
    const r = x.turno;
    const listos = x.juego === "cachipun" ? d.manos![r]!.every(Boolean) : x.juego === "soborno" ? d.sobornos!.every((n) => n !== null) : d.resp![r]!.every(Boolean);
    const guardar = (extra = "", ...args: (string | number | null)[]) => this.d.db.prepare(`UPDATE nemesis SET datos = ?${extra} WHERE id = ?`).run(JSON.stringify(d), ...args, x.id);
    if (!listos) {
      guardar();
      return { ok: true, duelo: this.get(x.id)!, completa: false };
    }
    const t = this.now();
    const siguiente = () => {
      d.inicio = t;
      guardar(", turno = turno + 1");
    };
    const pagar = (gana: 0 | 1) => {
      const ganador = gana === 0 ? x.retador : x.rival;
      const { tajada, premio } = reparto(this.settingsPara(ganador), x.apuesta);
      this.d.coins.adjust(ganador, "monedas", premio, `${x.juego} de Némesis ${x.id} ganado`);
      guardar(", estado = 'terminada', ganador = ?, tajada = ?, premio = ?, terminada_at = ?", ganador, tajada, premio, t);
    };
    const empate = () => {
      for (const p of [x.retador, x.rival]) this.d.coins.adjust(p, "monedas", x.apuesta, `${x.juego} de Némesis ${x.id} empatado (devolución)`);
      guardar(", estado = 'devuelta', terminada_at = ?", t);
    };
    if (x.juego === "cachipun") {
      const [a, b] = d.manos![r]! as [Mano, Mano];
      const res = cachipun(a, b);
      if (res !== 0) pagar(res === 1 ? 0 : 1);
      else if (r + 1 >= this.d.settings.juegos.cachipun.maxRondas) empate();
      else {
        d.manos!.push([null, null]);
        siguiente();
      }
    } else if (x.juego === "soborno") {
      const [a, b] = d.cobrado!;
      let res = repartoSoborno(this.d.settings.tajada, a, b);
      // Casado con Haku, Némesis le cobra menos (beneficio de boda, 1 dic. 2026).
      if (res.ganador !== null) res = repartoSoborno(this.settingsPara(res.ganador === 0 ? x.retador : x.rival).tajada, a, b);
      if (res.ganador === null) guardar(", estado = 'terminada', ganador = NULL, tajada = ?, premio = 0, terminada_at = ?", res.tajada, t);
      else {
        const ganador = res.ganador === 0 ? x.retador : x.rival;
        this.d.coins.adjust(ganador, "monedas", res.premio, `soborno de Gallerian ${x.id} ganado`);
        guardar(", estado = 'terminada', ganador = ?, tajada = ?, premio = ?, terminada_at = ?", ganador, res.tajada, res.premio, t);
      }
    } else if (r + 1 < d.preguntas!.length) {
      d.resp!.push([null, null]);
      siguiente();
    } else {
      const g = ganadorTrivia(marcadorTrivia(d.preguntas!, d.resp!));
      if (g === null) empate();
      else pagar(g);
    }
    return { ok: true, duelo: this.get(x.id)!, completa: true };
  }

  // ───────────────────────── reinicios ─────────────────────────

  /**
   * Partidas que quedaron a medias (el bot se reinició, o GyroP la canceló): se devuelve lo que puso cada uno y se
   * marcan 'devuelta'. Se llama al arrancar.
   */
  recover(): { duelo: Duelo; devuelto: number }[] {
    const rows = this.d.db.prepare("SELECT * FROM nemesis WHERE estado IN ('pendiente', 'jugando')").all() as unknown as Row[];
    return rows.map((row) =>
      transaction(this.d.db, () => {
        const x = toDuelo(row);
        let devuelto = 0;
        if (x.juego === "soborno") {
          const c = x.datos?.cobrado ?? [0, 0];
          [x.retador, x.rival].forEach((p, j) => c[j]! > 0 && this.d.coins.adjust(p, "monedas", c[j]!, `soborno de Némesis ${x.id} cancelado (devolución)`));
          devuelto = c[0] + c[1];
        } else if (!x.casa) {
          this.d.coins.adjust(x.retador, "monedas", x.apuesta, `${x.juego} de Némesis ${x.id} cancelada (devolución)`);
          devuelto += x.apuesta;
        }
        if (x.estado === "jugando" && x.juego !== "soborno") {
          this.d.coins.adjust(x.rival, "monedas", x.apuesta, `ruleta de Némesis ${x.id} cancelada (devolución)`);
          devuelto += x.apuesta;
        }
        this.d.db.prepare("UPDATE nemesis SET estado = 'devuelta', terminada_at = ? WHERE id = ?").run(this.now(), x.id);
        return { duelo: { ...x, estado: "devuelta" as const }, devuelto };
      }),
    );
  }

  /** GyroP o un Mod cancelan la partida en curso: se devuelve todo. */
  cancel(): { duelo: Duelo; devuelto: number } | null {
    const x = this.active();
    if (!x) return null;
    return this.recover().find((r) => r.duelo.id === x.id) ?? null;
  }
}
