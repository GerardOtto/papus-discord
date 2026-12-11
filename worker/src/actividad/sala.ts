// Durable Object de la trivia multijugador: una sala por instancia de la Actividad (cada vez que alguien la abre en un
// canal). Recibe a los Papus por WebSocket, comprueba quien es cada uno con Discord, mueve la sala (juego.ts) con su
// reloj y guarda los aciertos en D1 para que Teto les de su XP (src/trivia/actividad.ts). Sin LLM (regla 4).
import poolJson from "./pool.json";
import { Sala, SIN_BODA, type BodaSala, type SalaDeps } from "./juego";
import { identificar } from "./identidad";
import { xpDeAcierto, type Perfil } from "./perfil";
import type { Pedido, Pool, TipoConsumible } from "./tipos";
import nivelesConfig from "../../../config/niveles.json";

export interface SalaEnv {
  DB: D1Database;
  GUILD_ID: string;
  /** "1" = acepta Papus de prueba sin Discord (solo en `wrangler dev`). */
  ACTIVIDAD_PRUEBA?: string;
}

const POOL = poolJson as unknown as Pool;
/** XP fuera de Papus (config/niveles.json, 10 dic. 2026): la sala la muestra ya multiplicada. */
const FACTOR_AFUERA = (nivelesConfig as { multiplicadorAfuera?: number }).multiplicadorAfuera ?? 0.5;

export class SalaTrivia implements DurableObject {
  private readonly sala: Sala;
  private readonly sockets = new Map<WebSocket, string | null>();
  private readonly perfiles = new Map<string, Perfil>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private canal: string | null = null;
  /** Trivia del celular abierto fuera de Papus (lo pone la API del celular, nunca la página). */
  private afuera = false;
  /** Deja entrar a quien no es de Papus, como invitado-<id>, sin guardar nada (celular en modo invitado). */
  private invitados = false;
  private partida = "";
  private faseAnterior = "sala";
  private readonly deps: SalaDeps;

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: SalaEnv,
  ) {
    this.deps = {
      pool: POOL.preguntas,
      xp: (papu, racha) => {
        const p = this.perfiles.get(papu);
        if (!p) return null;
        const xp = Math.round(xpDeAcierto(p, racha, POOL.racha) * (this.afuera ? FACTOR_AFUERA : 1));
        p.tope -= xp;
        return xp;
      },
    };
    this.sala = new Sala(this.deps);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("Se espera un WebSocket", { status: 426 });
    const url = new URL(request.url);
    const canal = url.searchParams.get("canal");
    if (canal && /^\d{5,25}$/.test(canal)) this.canal = canal;
    // Trivia del celular (sala privada de un Papu): con los consumibles de la trivia (23 nov. 2026).
    if ((url.searchParams.get("instancia") ?? "").startsWith("celular-")) {
      this.deps.consumibles = true;
      // Solo la API del celular arma este pedido (worker/src/celular/api.ts): la página no llega directo aquí.
      if (url.searchParams.get("afuera") === "1") this.afuera = true;
      if (url.searchParams.get("invitados") === "1") this.invitados = true;
    }
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    this.sockets.set(server, null);
    server.addEventListener("message", (e) => void this.mensaje(server, String(e.data)).catch((err) => this.enviar(server, { error: String(err?.message ?? err) })));
    const cerrar = () => {
      const id = this.sockets.get(server);
      this.sockets.delete(server);
      // Si el mismo Papu sigue conectado desde otra pestaña, no sale.
      if (id && ![...this.sockets.values()].includes(id)) this.sala.salir(id);
      this.despues();
    };
    server.addEventListener("close", cerrar);
    server.addEventListener("error", cerrar);
    return new Response(null, { status: 101, webSocket: client });
  }

  private enviar(ws: WebSocket, data: unknown): void {
    try {
      ws.send(JSON.stringify(data));
    } catch {
      // Socket cerrado: lo limpia su evento close.
    }
  }

  private async mensaje(ws: WebSocket, raw: string): Promise<void> {
    if (raw.length > 4000) return;
    const m = JSON.parse(raw) as Pedido;
    const id = this.sockets.get(ws);
    if (!id) {
      if (m.t !== "hola") return;
      const p = await identificar(m, this.env, "Esta trivia es del servidor de los Papus: entra al servidor para jugar. 🧠");
      if (!p) return this.enviar(ws, { error: "No pude comprobar quién eres. Cierra y vuelve a abrir la Actividad." });
      if ("motivo" in p && !(this.invitados && p.usuario)) return this.enviar(ws, { error: p.motivo });
      const quien = "motivo" in p ? { ...p.usuario!, id: `invitado-${p.usuario!.id}` } : p;
      const res = this.sala.unir(quien);
      if (!res.ok) return this.enviar(ws, { error: res.motivo });
      this.sockets.set(ws, quien.id);
      if (!quien.id.startsWith("invitado-")) {
        await this.pedirPerfil(quien.id);
        await this.leerConsumibles([quien.id]);
      }
      return this.despues();
    }
    let aviso: string | undefined;
    if (m.t === "usar") {
      const res = this.sala.usar(id, m.tipo, m.categoria);
      if (!res.ok) aviso = res.motivo;
      else if (res.gasto) await this.gastar(id, m.tipo);
    }
    if (m.t === "configurar") this.sala.configurar(id, m);
    else if (m.t === "empezar") aviso = this.sala.empezar(id).motivo;
    else if (m.t === "responder") this.sala.responder(id, m.nonce, m);
    else if (m.t === "otra") this.sala.otra(id);
    if (aviso) this.enviar(ws, { aviso });
    this.despues();
  }

  /** Pide a Teto la XP base y el tope del dia del Papu (los calcula el bot y los deja en D1). */
  private async pedirPerfil(papu: string): Promise<void> {
    const now = Date.now();
    await this.env.DB.prepare(
      "INSERT INTO actividad_perfiles (papu_id, pedido_at) VALUES (?, ?) ON CONFLICT(papu_id) DO UPDATE SET pedido_at = excluded.pedido_at",
    )
      .bind(papu, now)
      .run();
    await this.leerPerfiles([papu]);
  }

  /** Usos de los consumibles de la trivia (los deja Teto en D1). Solo en la sala del celular. */
  private async leerConsumibles(ids: string[]): Promise<void> {
    if (!this.deps.consumibles || !ids.length) return;
    const rows = await this.env.DB.prepare(`SELECT * FROM actividad_consumibles WHERE papu_id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids)
      .all<{ papu_id: string; celular: number; guitarra: number; zanahoria: number; baguette: number; vidas: number; espera: number }>();
    // Beneficios de boda (1 dic. 2026): Neru deja las bodas vigentes en celular_bodas.
    const bodas = new Map<string, BodaSala>();
    const filas = await this.env.DB.prepare(`SELECT papu_id, bot, valores FROM celular_bodas WHERE hasta > ? AND papu_id IN (${ids.map(() => "?").join(",")})`)
      .bind(Date.now(), ...ids)
      .all<{ papu_id: string; bot: string; valores: string }>()
      .catch(() => null);
    for (const f of filas?.results ?? []) {
      let v: Record<string, number> = {};
      try {
        v = JSON.parse(f.valores) as Record<string, number>;
      } catch {
        /* sin números */
      }
      bodas.set(f.papu_id, { luka: f.bot === "luka" ? (v.quita ?? 0) : 0, flower: f.bot === "flower" ? (v.segundos ?? 0) : 0, kanon: f.bot === "kanon" ? (v.salva ?? 0) : 0 });
    }
    const vistos = new Set<string>();
    for (const r of rows.results) {
      vistos.add(r.papu_id);
      this.sala.setConsumibles(r.papu_id, { usos: { celular: r.celular, guitarra: r.guitarra, zanahoria: r.zanahoria, baguette: r.baguette }, vidas: r.vidas, espera: r.espera, boda: bodas.get(r.papu_id) ?? SIN_BODA });
    }
    // Sin datos todavía (Teto los deja en unos segundos): sin usos.
    for (const id of ids) if (!vistos.has(id)) this.sala.setConsumibles(id, { usos: { celular: 0, guitarra: 0, zanahoria: 0, baguette: 0 }, vidas: 0, espera: 10, boda: bodas.get(id) ?? SIN_BODA });
  }

  /** Un uso gastado: Teto lo descuenta de verdad del inventario (src/trivia/actividad.ts). */
  private async gastar(papu: string, tipo: TipoConsumible): Promise<void> {
    await this.env.DB.prepare("INSERT INTO actividad_consumos (partida, papu_id, tipo, creado_at) VALUES (?, ?, ?, ?)").bind(this.partida, papu, tipo, Date.now()).run();
    await this.env.DB.prepare(`UPDATE actividad_consumibles SET ${tipo} = MAX(0, ${tipo} - 1) WHERE papu_id = ?`).bind(papu).run();
  }

  /** Lee de D1 los perfiles que Teto ya calculo (solo los mas nuevos que los que tiene la sala). */
  private async leerPerfiles(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const rows = await this.env.DB.prepare(`SELECT papu_id, xp_base, tope, actualizado_at FROM actividad_perfiles WHERE actualizado_at > 0 AND papu_id IN (${ids.map(() => "?").join(",")})`)
      .bind(...ids)
      .all<{ papu_id: string; xp_base: number; tope: number; actualizado_at: number }>();
    for (const r of rows.results) {
      const prev = this.perfiles.get(r.papu_id);
      if (!prev || r.actualizado_at > prev.at) this.perfiles.set(r.papu_id, { base: r.xp_base, tope: r.tope, at: r.actualizado_at });
    }
  }

  /** Tras cada cambio: guarda los aciertos, reparte la vista y arma el temporizador. */
  private despues(): void {
    const fase = this.sala.fase;
    if (fase === "pregunta" && this.faseAnterior !== "pregunta" && this.faseAnterior !== "revelar") this.partida = `${Date.now().toString(36)}-${this.state.id.toString().slice(0, 8)}`;
    // Al empezar cada pregunta se refrescan los perfiles (Teto pudo recalcularlos al aplicar la XP).
    if (fase === "pregunta" && this.faseAnterior !== "pregunta") {
      this.state.waitUntil(this.leerPerfiles(this.sala.ids()).catch(() => {}));
      // Los usos de los consumibles también (Teto los deja unos segundos después de entrar).
      this.state.waitUntil(this.leerConsumibles(this.sala.ids()).catch(() => {}));
    }
    this.faseAnterior = fase;
    // Los invitados no guardan nada (plan del 10 dic. 2026).
    const aciertos = this.sala.sacarAciertos().filter((a) => !a.papu.startsWith("invitado-"));
    if (aciertos.length) {
      const now = Date.now();
      const stmt = this.env.DB.prepare("INSERT INTO actividad_aciertos (partida, papu_id, pregunta, dificultad, racha, xp_mostrada, canal, creado_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      this.state.waitUntil(this.env.DB.batch(aciertos.map((a) => stmt.bind(this.partida, a.papu, a.pregunta, a.dificultad, a.racha, a.xp, this.afuera ? "afuera" : this.canal, now))).then(() => undefined, (e) => console.error("actividad: aciertos a D1", e)));
    }
    for (const [ws, id] of this.sockets) if (id) this.enviar(ws, { vista: this.sala.vista(id) });
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const at = this.sala.proximo();
    if (at !== null) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.sala.tick();
        this.despues();
      }, Math.max(0, at - Date.now()) + 20);
    }
  }
}
