// Puente del bot con la página de personalizar la tarjeta (worker/src/tarjeta/api.ts). Crea la sesión con lo que el
// Papu tiene (enlace privado de 30 min) y lo necesario para que la PÁGINA dibuje la tarjeta (plan del 10 dic. 2026:
// la vista previa se dibuja en el navegador con el mismo código, worker/tarjeta/cliente/dibujo.ts). Mientras haya
// alguna sesión abierta, cada 3 s toma los pedidos de «guardar»: aplica lo elegido (solo lo que tiene). La VM ya no
// dibuja vistas previas; la tarjeta guardada se dibuja (y queda en el caché) la próxima vez que alguien la pida.
import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { CoinService } from "../coins/service";
import { aplicar, aSnapshot, snapshot, type Eleccion, type ObjetoSnapshot } from "../coins/tarjeta-web";
import { CARD_H, CARD_W, coverImage, type CardData } from "../levels/card";
import type { LevelStore } from "../levels/store";

export interface TarjetaWebDeps {
  coins: CoinService;
  store: LevelStore;
  /** Datos de su tarjeta (nivel, avatar, frase…), como en /nivel. */
  cardData: (userId: string) => Promise<CardData>;
  /** Número de fundador (para el borde de estrellas). */
  founder: (userId: string) => number | null;
  /** Título propio de su membresía (va en lugar del título equipado, como en /nivel); null sin él. */
  tituloPropio?: (userId: string) => string | null;
  /** https://papus-bots.<sub>.workers.dev (PAPUS_WEB en .env). */
  base: string;
  /** TARJETA_CLAVE en .env (la misma que tiene el worker). */
  clave: string;
  fetch?: typeof fetch;
  now?: () => number;
  log?: (msg: string) => void;
  /** Cuántas insignias puede ponerse (3, o 4 con membresía Baguette o más; PLAN §2). Sin esto, 3. */
  maxInsignias?: (userId: string) => Promise<number>;
}

const SESION_MS = 30 * 60_000;

/** Lo que la página necesita para dibujar la tarjeta (worker/tarjeta/cliente/dibujo.ts, `DatosDibujo`). */
export interface DatosDibujo {
  card: Omit<CardData, "avatar" | "background">;
  avatar: string | null;
  fondo: string | null;
  fundador: number | null;
  tituloPropio: string | null;
}

/** Una imagen como JPEG en data: URL, del tamaño justo (el fondo ya recortado como lo dibuja la tarjeta). */
async function dataUrl(buf: Buffer | null, w: number, h: number, cubrir: boolean): Promise<string | null> {
  if (!buf) return null;
  try {
    const img = await loadImage(buf);
    const c = createCanvas(w, h);
    const ctx = c.getContext("2d");
    if (cubrir) coverImage(ctx, img);
    else ctx.drawImage(img, 0, 0, w, h);
    return `data:image/jpeg;base64,${c.toBuffer("image/jpeg", 85).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Datos de su tarjeta sin las imágenes grandes: el avatar a 256 px y el fondo propio a la medida de la tarjeta. */
export async function datosDibujo(d: Pick<TarjetaWebDeps, "cardData" | "founder" | "tituloPropio">, userId: string): Promise<DatosDibujo> {
  const { avatar, background, ...card } = await d.cardData(userId);
  return {
    card,
    avatar: await dataUrl(avatar, 256, 256, false),
    fondo: await dataUrl(background, CARD_W, CARD_H, true),
    fundador: d.founder(userId),
    tituloPropio: d.tituloPropio?.(userId) ?? null,
  };
}

export class TarjetaWeb {
  private abiertaHasta = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private trabajando = false;

  constructor(private readonly d: TarjetaWebDeps) {}

  private get f(): typeof fetch {
    return this.d.fetch ?? fetch;
  }

  private now(): number {
    return this.d.now?.() ?? Date.now();
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const r = await this.f(`${this.d.base}/tarjeta/api/${path}`, {
      ...init,
      headers: { "content-type": "application/json", "x-papus-clave": this.d.clave, ...(init.headers ?? {}) },
    });
    if (!r.ok) throw new Error(`tarjeta web ${path}: HTTP ${r.status}`);
    return (await r.json()) as T;
  }

  /**
   * Crea la sesión y devuelve el enlace privado. Empieza a escuchar pedidos. Con `probar` (un objeto de la tienda que
   * quizá no tiene), la página lo muestra puesto, marcado «aún no lo tienes», y no deja guardarlo.
   */
  async abrir(userId: string, nombre: string, opciones: { probar?: string } = {}): Promise<string> {
    const lado = this.d.store.get(userId).card.lado;
    const datos: ReturnType<typeof snapshot> & { dibujo?: DatosDibujo; probar?: ObjetoSnapshot & { tiene: boolean } } = snapshot(this.d.coins, userId, nombre, lado, await this.max(userId));
    datos.dibujo = await datosDibujo(this.d, userId);
    const probar = opciones.probar ? this.d.coins.byId.get(opciones.probar) : undefined;
    if (probar) datos.probar = { ...aSnapshot(probar), tiene: this.d.coins.owned(userId).has(probar.id) };
    const r = await this.api<{ token: string }>("sesion", { method: "POST", body: JSON.stringify({ papu: userId, datos }) });
    this.abiertaHasta = this.now() + SESION_MS;
    this.iniciar();
    return `${this.d.base}/tarjeta/?t=${r.token}`;
  }

  private async max(userId: string): Promise<number> {
    return (await this.d.maxInsignias?.(userId).catch(() => 3)) ?? 3;
  }

  private iniciar(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), 3000);
    this.timer.unref?.();
  }

  /** Toma y resuelve los pedidos pendientes. Se apaga solo cuando ya no queda ninguna sesión abierta. */
  async tick(): Promise<number> {
    if (this.trabajando) return 0;
    if (this.now() > this.abiertaHasta) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      return 0;
    }
    this.trabajando = true;
    try {
      const pedidos = await this.api<{ id: number; papu: string; tipo: string; eleccion: Eleccion }[]>("pendientes");
      for (const p of pedidos) await this.resolver(p).catch((e) => this.d.log?.(`tarjeta web pedido ${p.id}: ${(e as Error).message}`));
      return pedidos.length;
    } catch (e) {
      this.d.log?.(`tarjeta web: ${(e as Error).message}`);
      return 0;
    } finally {
      this.trabajando = false;
    }
  }

  private async resolver(p: { id: number; papu: string; tipo: string; eleccion: Eleccion }): Promise<void> {
    if (p.tipo !== "guardar") {
      await this.api("resultado", { method: "POST", body: JSON.stringify({ id: p.id, ok: false, mensaje: "Recarga la página: la vista previa ahora se dibuja sola." }) });
      return;
    }
    const lado = p.eleccion.lado === "derecha" ? "derecha" : "izquierda";
    const nota = (descartados: string[]) => (descartados.length ? ` (${descartados.length} objeto(s) que no tienes no se pusieron)` : "");
    try {
      const max = await this.max(p.papu);
      const { descartados } = aplicar(this.d.coins, p.papu, p.eleccion, max);
      this.d.store.setCard(p.papu, { lado: lado === "derecha" ? "derecha" : null });
      const datos = snapshot(this.d.coins, p.papu, "", this.d.store.get(p.papu).card.lado, max);
      await this.api("resultado", {
        method: "POST",
        body: JSON.stringify({ id: p.id, ok: true, mensaje: `¡Guardado! Así sale en /nivel.${nota(descartados)}`, datos: { ...datos, nombre: undefined } }),
      });
    } catch (e) {
      await this.api("resultado", { method: "POST", body: JSON.stringify({ id: p.id, ok: false, mensaje: "No pude guardar tu tarjeta. Prueba de nuevo." }) });
      throw e;
    }
  }
}
