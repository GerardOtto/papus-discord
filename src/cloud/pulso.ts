// Ritmo de las consultas a D1 (revisión del 12 dic. 2026). Antes el bot preguntaba a D1 ~1,5 veces por segundo todo el
// día (pedidos del celular cada 2 s, celular y trivia cada 8 s, ajedrez y Memorize cada 5 s), unas 130.000 consultas
// al día aunque nadie usara el celular, cerca de un tercio del límite de la API de Cloudflare.
// Ahora el worker anota un latido (worker/src/celular/pulso.ts) y el bot lo lee cada 10 s: con uso en los últimos
// minutos, todo va al ritmo rápido de antes; sin él, cada temporizador da una vuelta cada tanto (por si acaso).
// Si no se puede leer el latido (worker sin la tabla, D1 caído), se queda en el ritmo rápido: nunca más lento que antes.

/** Minutos sin uso tras los que se pasa al ritmo tranquilo. */
export const VENTANA_MS = 3 * 60_000;
/** Cada cuánto se lee el latido del worker. */
export const LEER_CADA_MS = 10_000;

export class Pulso {
  private remoto = 0;
  private local = 0;
  private fallo = false;
  private readonly now: () => number;
  private readonly ventana: number;

  constructor(
    private readonly leer: () => Promise<number>,
    opts: { ventanaMs?: number; now?: () => number } = {},
  ) {
    this.now = opts.now ?? Date.now;
    this.ventana = opts.ventanaMs ?? VENTANA_MS;
  }

  /** El bot encontró trabajo (un pedido, un premio, un perfil): también cuenta como uso. */
  marcar(): void {
    this.local = this.now();
  }

  /** Lee el latido del worker. Nunca lanza: si falla, queda en ritmo rápido hasta la próxima lectura buena. */
  async refrescar(): Promise<void> {
    try {
      this.remoto = await this.leer();
      this.fallo = false;
    } catch {
      this.fallo = true;
    }
  }

  /** ¿Alguien usó el celular hace poco? */
  activo(): boolean {
    return this.fallo || this.now() - Math.max(this.remoto, this.local) < this.ventana;
  }

  /**
   * Para un temporizador que corre al ritmo rápido: devuelve una función que dice si esta vuelta toca. Con uso
   * reciente, siempre; sin él, solo si pasaron `lentoMs` desde la última vuelta.
   */
  ritmo(lentoMs: number): () => boolean {
    let ultima = -Infinity;
    return () => {
      const t = this.now();
      if (!this.activo() && t - ultima < lentoMs) return false;
      ultima = t;
      return true;
    };
  }
}
