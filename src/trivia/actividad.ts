// Trivia multijugador (Actividad de Discord de Teto, PLAN §3.4): la sala corre en el worker de Cloudflare
// (worker/src/actividad/) y deja en su base D1 los aciertos de cada partida. Teto, cada pocos segundos:
// 1) calcula el perfil de los Papus que entraron a una sala (XP base por acierto y tope del dia que le queda), para
//    que la Actividad muestre la XP de cada acierto como la da /trivia;
// 2) toma los aciertos nuevos y les da todo lo de /trivia (TriviaService.answerShared: XP con la misma regla, partidas
//    con XP y tope del dia, preguntas superadas, sobres, hitos, secreto y mejor racha); avisa niveles y premios. Cada acierto se marca antes de dar la XP: nunca se da dos veces.
import path from "node:path";
import { d1Client, workerDatabaseId, type D1Query } from "../cloud/d1";
import type { LevelChange } from "../levels/service";
import type { Dificultad } from "./rules";
import type { Milestone, TriviaService } from "./service";

/** Premio que gano con un acierto (sobre por completar una dificultad, hito o el secreto): Teto lo anuncia como en /trivia. */
export interface PremioActividad {
  completed: Dificultad | null;
  secret: boolean;
  milestone: Milestone | null;
}

/** Aciertos por vuelta (los demas quedan para la siguiente). */
const LOTE = 200;

export interface ActividadDeps {
  query: D1Query;
  trivia: TriviaService;
  now?: () => number;
}

export class ActividadTrivia {
  private readonly now: () => number;
  /** Subio o bajo de nivel: apodo, rol y la frase de Teto (canal de la Actividad, si se sabe). Lo conecta Discord. */
  onChange: ((change: LevelChange, channelId: string | null) => Promise<void>) | null = null;
  /** Gano un premio de la trivia (sobre, hito o el secreto del Papu Lince). Lo conecta Discord. */
  onPremio: ((userId: string, premio: PremioActividad, channelId: string | null) => Promise<void>) | null = null;

  constructor(private readonly d: ActividadDeps) {
    this.now = d.now ?? Date.now;
  }

  /**
   * Nombres de las membresías Celular y más para la portada de la Actividad («Con el apoyo de…», PLAN §2). Los deja
   * en el kv de D1 solo si cambiaron. Lo llama Discord cada hora.
   */
  async setMecenas(nombres: string[]): Promise<void> {
    const value = JSON.stringify([...nombres].sort((a, b) => a.localeCompare(b, "es")));
    if (value === this.mecenas) return;
    await this.d.query("INSERT INTO kv (key, value) VALUES ('actividad:mecenas', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", value);
    this.mecenas = value;
  }
  private mecenas = "";

  /** Una vuelta: aciertos pendientes y perfiles pedidos. Devuelve cuantos aciertos aplico. */
  async sync(): Promise<number> {
    const aplicados = await this.aplicar();
    await this.perfiles();
    return aplicados;
  }

  /**
   * Consumibles que gastó la Trivia del celular (23 nov. 2026): se descuentan de verdad aquí. Se marcan antes (como los
   * aciertos); si ya no le quedaba (lo gastó en Discord a la vez), no pasa nada más.
   */
  private async consumos(): Promise<Set<string>> {
    const rows = await this.d.query<{ id: number; papu_id: string; tipo: string }>(
      `UPDATE actividad_consumos SET aplicado = 1 WHERE id IN (SELECT id FROM actividad_consumos WHERE aplicado = 0 ORDER BY id LIMIT ${LOTE}) RETURNING id, papu_id, tipo`,
    );
    const tocados = new Set<string>();
    for (const r of rows.sort((a, b) => a.id - b.id)) {
      this.d.trivia.consumirActividad(r.papu_id, r.tipo);
      tocados.add(r.papu_id);
    }
    return tocados;
  }

  /** ¿Sonaba la Guitarra de flower en esa partida cuando acertó? (dobla la XP del acierto). */
  private async guitarra(partida: string, papu: string, at: number): Promise<boolean> {
    const r = await this.d.query<{ n: number }>("SELECT COUNT(*) AS n FROM actividad_consumos WHERE partida = ? AND papu_id = ? AND tipo = 'guitarra' AND creado_at <= ?", partida, papu, at);
    return (r[0]?.n ?? 0) > 0;
  }

  private async aplicar(): Promise<number> {
    for (const id of await this.consumos()) await this.guardarConsumibles(id);
    // Se marcan primero (RETURNING): si Teto se cae a mitad, a lo sumo se pierde la XP de un lote, nunca se repite.
    const rows = await this.d.query<{ id: number; partida: string; papu_id: string; pregunta: string; racha: number; canal: string | null; creado_at: number }>(
      `UPDATE actividad_aciertos SET aplicado = 1 WHERE id IN (SELECT id FROM actividad_aciertos WHERE aplicado = 0 ORDER BY id LIMIT ${LOTE}) RETURNING id, partida, papu_id, pregunta, racha, canal, creado_at`,
    );
    const tocados = new Map<string, string>();
    for (const r of rows.sort((a, b) => a.id - b.id)) {
      // Invitados del celular (no son de Papus, plan del 10 dic. 2026): juegan sin guardar nada.
      if (/^invitado-/.test(r.papu_id)) continue;
      // canal 'afuera': Trivia del celular abierto fuera de Papus (XP ×multiplicadorAfuera; sin canal donde avisar).
      const afuera = r.canal === "afuera";
      const canal = afuera ? null : r.canal;
      const factor = (await this.guitarra(r.partida, r.papu_id, r.creado_at)) ? 2 : 1;
      const res = this.d.trivia.answerShared(r.papu_id, r.partida, r.pregunta, r.racha, factor, afuera);
      tocados.set(r.papu_id, r.partida);
      await this.d.query("UPDATE actividad_aciertos SET xp = ? WHERE id = ?", res.xp, r.id);
      if (res.change && this.onChange) await this.onChange(res.change, canal).catch(() => {});
      if ((res.completed || res.secret || res.milestone) && this.onPremio) await this.onPremio(r.papu_id, res, canal).catch(() => {});
    }
    // Su tope del dia cambio: perfil nuevo para la sala.
    for (const [id, partida] of tocados) await this.guardarPerfil(id, partida);
    return rows.length;
  }

  private async perfiles(): Promise<void> {
    const rows = await this.d.query<{ papu_id: string }>("SELECT papu_id FROM actividad_perfiles WHERE pedido_at >= actualizado_at LIMIT 50");
    for (const r of rows) await this.guardarPerfil(r.papu_id);
  }

  /** Usos de los consumibles de la trivia para la sala del celular. */
  private async guardarConsumibles(papu: string): Promise<void> {
    const c = this.d.trivia.consumiblesActividad(papu);
    await this.d.query(
      "INSERT INTO actividad_consumibles (papu_id, celular, guitarra, zanahoria, baguette, vidas, espera, actualizado_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(papu_id) DO UPDATE SET celular = excluded.celular, guitarra = excluded.guitarra, zanahoria = excluded.zanahoria, baguette = excluded.baguette, vidas = excluded.vidas, espera = excluded.espera, actualizado_at = excluded.actualizado_at",
      papu,
      c.celular,
      c.guitarra,
      c.zanahoria,
      c.baguette,
      c.vidas,
      c.espera,
      this.now() + 1,
    );
  }

  private async guardarPerfil(papu: string, partida: string | null = null): Promise<void> {
    await this.guardarConsumibles(papu);
    const p = this.d.trivia.sharedProfile(papu, partida);
    await this.d.query(
      "INSERT INTO actividad_perfiles (papu_id, xp_base, tope, pedido_at, actualizado_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(papu_id) DO UPDATE SET xp_base = excluded.xp_base, tope = excluded.tope, actualizado_at = excluded.actualizado_at",
      papu,
      p.base,
      p.tope,
      this.now() + 1,
    );
  }
}

/** null si falta el token de Cloudflare o el worker no esta desplegado: la Actividad no da XP (la sala igual funciona). */
export function actividadFromEnv(env: NodeJS.ProcessEnv, trivia: TriviaService, root = path.resolve(import.meta.dirname, "../..")): ActividadTrivia | null {
  const token = env.CLOUDFLARE_DEPLOY_TOKEN?.trim();
  const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = workerDatabaseId(root);
  if (!token || !accountId || !databaseId) return null;
  return new ActividadTrivia({ query: d1Client({ accountId, token, databaseId }), trivia });
}
