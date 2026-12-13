// Puente del celular de Neru (PLAN §3.15): la página y sus retos corren en el worker de Cloudflare
// (worker/src/celular/); los datos de los Papus viven aquí. Neru, cada pocos segundos:
// 1) toma los retos del día resueltos (celular_premios) y da su XP: N aciertos de trivia con la misma fórmula, aparte
//    del tope de la trivia (decisión de GyroP, 17 nov. 2026). Cada premio se marca ANTES de dar la XP: nunca dos veces;
// 2) deja el perfil que pidió la página (Shaulitas, la tarjeta de nivel como PNG de respaldo y los datos para que el
//    teléfono la dibuje animada, en celular_dibujos);
// 3) cada 2 s, resuelve los pedidos de las apps con datos del bot (Mi tarjeta, Tienda…; src/discord/celular.ts).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { BodaPort } from "../bodas/beneficios";
import { aciertosPorIntentos, type CelularSettings } from "./rules";
import { d1Client, workerDatabaseId, type D1Query } from "../cloud/d1";
import type { LevelChange } from "../levels/service";
import type { TriviaService } from "../trivia/service";

const LOTE = 100;
/** Espera antes de aplicar un premio, para que el worker alcance a marcarlo como ganado fuera de Papus. */
const ESPERA_AFUERA_MS = 3000;
/** Tarjetas por vuelta: dibujarlas cuesta CPU en la VM chica. */
const PERFILES_POR_VUELTA = 4;

export interface PuenteDeps {
  query: D1Query;
  trivia: Pick<TriviaService, "dailyGameXp">;
  now?: () => number;
}

/** Un pedido de una app del celular (worker/src/celular/api.ts). */
export interface PedidoCelular {
  id: number;
  papu: string;
  nombre: string;
  app: string;
  accion: string;
  datos: unknown;
}

/** Lo que no se puede hacer y se le dice tal cual al Papu (sin registrarlo como error). */
export class NoSePuede extends Error {}

/**
 * Shaulitas y tarjeta (PNG) del Papu; null si ya no está en el servidor. `dibujo` (10 dic. 2026): lo que necesita el
 * teléfono para dibujarla animada en el inicio, como el editor (/tarjeta/dibujo.js); el PNG queda de respaldo.
 */
export type PerfilFn = (userId: string) => Promise<{ shaulitas: number; tarjeta: Buffer; dibujo?: { datos: unknown; equipado: unknown; maxInsignias: number } } | null>;

export class PuenteCelular {
  private readonly now: () => number;
  /** Subió de nivel con la XP de un reto: apodo, rol y la frase. Lo conecta Discord. */
  onChange: ((change: LevelChange) => Promise<void>) | null = null;
  /** Lo conecta Discord (necesita la tarjeta y el monedero). Sin él, el perfil queda vacío. */
  perfil: PerfilFn | null = null;
  /** Cada partida ganada en el celular (para los logros: src/logros/). Lo conecta Discord. */
  onPremio: ((userId: string, juego: string) => void) | null = null;
  /** Resuelve un pedido de una app (lo conecta Discord). Lanza NoSePuede con el mensaje para el Papu. */
  manejar: ((p: PedidoCelular) => Promise<unknown>) | null = null;
  /**
   * Beneficios de boda (1 dic. 2026): Defoko da XP doble en Silueta y Vocaloidle y Gumi un intento gratis en el
   * Vocaloidle (aquí); Gumi y Anon en el Ahorcado y Memorize, en el worker (con `bodas`).
   */
  boda: BodaPort | null = null;
  /** Bodas vigentes con los números de su beneficio (las deja en D1 para el worker). */
  bodas: (() => { papu: string; bot: string; hasta: number; valores: Record<string, number> }[]) | null = null;
  private bodasEnviadas = "";
  private bodasFallida = "";
  private bodasFalloAt = 0;
  private xpCelular: CelularSettings["xp"] | null = null;

  constructor(private readonly d: PuenteDeps) {
    this.now = d.now ?? Date.now;
  }

  /**
   * Hora del último uso del celular que anotó el worker (worker/src/celular/pulso.ts); 0 si nunca. Lanza si la tabla
   * aún no existe (worker sin desplegar): src/cloud/pulso.ts lo toma como «ritmo rápido».
   */
  async latido(): Promise<number> {
    return (await this.d.query<{ at: number }>("SELECT at FROM celular_pulso WHERE id = 1"))[0]?.at ?? 0;
  }

  /** Pedidos de las apps (vuelta rápida, cada 2 s). */
  pedidos(log?: (msg: string) => void): Promise<number> {
    return resolverPedidos({ query: this.d.query, now: this.now, log }, this.manejar);
  }

  /** Una vuelta. Devuelve cuántos premios aplicó y cuántos perfiles dejó. */
  async sync(): Promise<{ premios: number; perfiles: number }> {
    await this.enviarBodas().catch(() => {});
    return { premios: await this.premios(), perfiles: await this.perfiles() };
  }

  private async premios(): Promise<number> {
    const rows = await this.d.query<{ id: number; papu_id: string; aciertos: number; juego: string; intentos: number }>(
      // Solo los de hace más de 3 s: el worker marca los ganados fuera de Papus justo después de crearlos.
      `UPDATE celular_premios SET aplicado = 1 WHERE id IN (SELECT id FROM celular_premios WHERE aplicado = 0 AND creado_at < ? ORDER BY id LIMIT ${LOTE}) RETURNING id, papu_id, aciertos, juego, intentos`,
      this.now() - ESPERA_AFUERA_MS,
    );
    const ids = rows.map((r) => r.id);
    const afuera = new Set(
      ids.length ? (await this.d.query<{ premio_id: number }>(`SELECT premio_id FROM celular_premios_afuera WHERE premio_id IN (${ids.map(() => "?").join(",")})`, ...ids)).map((r) => r.premio_id) : [],
    );
    for (const r of rows.sort((a, b) => a.id - b.id)) {
      // Papus de prueba e invitados (no son del servidor: juegan sin guardar nada, plan del 10 dic. 2026).
      if (/^(prueba|invitado)-/.test(r.papu_id)) continue;
      const { xp, change } = this.d.trivia.dailyGameXp(r.papu_id, this.aciertosConBoda(r), this.now(), afuera.has(r.id));
      try {
        this.onPremio?.(r.papu_id, r.juego);
      } catch {
        /* un logro que falla no frena la XP */
      }
      await this.d.query("UPDATE celular_premios SET xp = ? WHERE id = ?", xp, r.id);
      if (change && this.onChange) await this.onChange(change).catch(() => {});
    }
    return rows.length;
  }

  /** Aciertos del premio con los beneficios de boda: Gumi (un intento gratis en el Vocaloidle) y Defoko (doble). */
  aciertosConBoda(r: { papu_id: string; aciertos: number; juego: string; intentos: number }): number {
    let n = r.aciertos;
    if (r.juego === "vocaloidle" && r.intentos > 1 && this.boda?.valor(r.papu_id, "gumi", "vidas")) {
      this.xpCelular ??= (JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../config/celular.json"), "utf8")) as CelularSettings).xp;
      n = Math.max(n, aciertosPorIntentos({ xp: this.xpCelular } as CelularSettings, r.intentos - 1));
    }
    const defoko = r.juego === "vocaloidle" || r.juego === "silueta" ? this.boda?.valor(r.papu_id, "defoko", "factor") : null;
    return defoko ? Math.round(n * defoko) : n;
  }

  /**
   * Deja en D1 las bodas vigentes (solo si cambiaron) para los beneficios que aplica el worker. Una fila por Papu (la
   * boda que termina más tarde): el 9 dic. 2026 una boda doble chocaba con la clave, el error se tragaba y la vuelta
   * de 8 s reescribía la tabla entera sin parar hasta agotar las escrituras gratis de D1 (el celular no prendía).
   * Si algo falla igual, no se reintenta antes de 10 min.
   */
  private async enviarBodas(): Promise<void> {
    if (!this.bodas) return;
    const porPapu = new Map<string, ReturnType<NonNullable<typeof this.bodas>>[number]>();
    for (const b of this.bodas()) if (!porPapu.has(b.papu) || b.hasta > porPapu.get(b.papu)!.hasta) porPapu.set(b.papu, b);
    const lista = [...porPapu.values()];
    const firma = JSON.stringify(lista);
    if (firma === this.bodasEnviadas) return;
    if (firma === this.bodasFallida && this.now() - this.bodasFalloAt < 600_000) return;
    try {
      await this.d.query("DELETE FROM celular_bodas");
      for (const b of lista) await this.d.query("INSERT OR REPLACE INTO celular_bodas (papu_id, bot, hasta, valores) VALUES (?, ?, ?, ?)", b.papu, b.bot, b.hasta, JSON.stringify(b.valores));
      this.bodasEnviadas = firma;
    } catch (e) {
      this.bodasFallida = firma;
      this.bodasFalloAt = this.now();
      throw e;
    }
  }

  private async perfiles(): Promise<number> {
    const rows = await this.d.query<{ papu_id: string }>(
      `SELECT papu_id FROM celular_perfiles WHERE pedido_at > actualizado_at ORDER BY pedido_at LIMIT ${PERFILES_POR_VUELTA}`,
    );
    let n = 0;
    for (const r of rows) {
      const p = /^prueba-/.test(r.papu_id) ? null : await (this.perfil?.(r.papu_id) ?? Promise.resolve(null)).catch(() => null);
      await this.d.query(
        "UPDATE celular_perfiles SET shaulitas = ?, tarjeta = ?, actualizado_at = ? WHERE papu_id = ?",
        p?.shaulitas ?? null,
        p ? `data:image/png;base64,${p.tarjeta.toString("base64")}` : null,
        this.now(),
        r.papu_id,
      );
      // Aparte y sin frenar el PNG: si el worker aún no tiene la tabla (esquema sin aplicar), el inicio usa la imagen.
      await (p?.dibujo
        ? this.d.query("INSERT OR REPLACE INTO celular_dibujos (papu_id, datos) VALUES (?, ?)", r.papu_id, JSON.stringify(p.dibujo))
        : this.d.query("DELETE FROM celular_dibujos WHERE papu_id = ?", r.papu_id)
      ).catch(() => {});
      n++;
    }
    // Sesiones vencidas y retos de hace más de 40 días: la base queda chica.
    if (n || Math.random() < 0.01) {
      await this.d.query("DELETE FROM celular_sesiones WHERE vence_at < ?", this.now());
      await this.d.query("DELETE FROM celular_retos WHERE actualizado_at < ?", this.now() - 40 * 86_400_000);
    }
    return n;
  }
}

/** Pedidos por vuelta. */
const PEDIDOS_LOTE = 10;

export async function resolverPedidos(
  d: { query: D1Query; now: () => number; log?: (msg: string) => void },
  manejar: ((p: PedidoCelular) => Promise<unknown>) | null,
): Promise<number> {
  if (!manejar) return 0;
  const rows = await d.query<{ id: number; papu_id: string; nombre: string; app: string; accion: string; datos: string }>(
    `UPDATE celular_pedidos SET estado = 'tomado' WHERE id IN (SELECT id FROM celular_pedidos WHERE estado = 'pendiente' ORDER BY id LIMIT ${PEDIDOS_LOTE}) RETURNING id, papu_id, nombre, app, accion, datos`,
  );
  for (const r of rows.sort((a, b) => a.id - b.id)) {
    let estado = "listo";
    let resultado: unknown;
    try {
      resultado = await manejar({ id: r.id, papu: r.papu_id, nombre: r.nombre, app: r.app, accion: r.accion, datos: JSON.parse(r.datos) as unknown });
    } catch (e) {
      estado = "error";
      const nos = e instanceof NoSePuede;
      if (!nos) d.log?.(`celular ${r.app}/${r.accion}: ${(e as Error).message}`);
      resultado = { mensaje: nos ? (e as Error).message : "Algo falló de mi lado. Prueba otra vez en un rato." };
    }
    await d.query("UPDATE celular_pedidos SET estado = ?, resultado = ?, hecho_at = ? WHERE id = ?", estado, JSON.stringify(resultado ?? null), d.now(), r.id);
  }
  if (rows.length || Math.random() < 0.002) await d.query("DELETE FROM celular_pedidos WHERE creado_at < ?", d.now() - 3_600_000);
  return rows.length;
}

/** null si falta el token de Cloudflare o el worker no está desplegado: el celular no da XP (los retos igual andan). */
export function puenteFromEnv(
  env: NodeJS.ProcessEnv,
  deps: Omit<PuenteDeps, "query">,
  root = path.resolve(import.meta.dirname, "../.."),
): PuenteCelular | null {
  const token = env.CLOUDFLARE_DEPLOY_TOKEN?.trim();
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = workerDatabaseId(root);
  if (!token || !accountId || !databaseId) return null;
  return new PuenteCelular({ ...deps, query: d1Client({ accountId, token, databaseId }) });
}
