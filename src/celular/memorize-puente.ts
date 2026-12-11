// Neru y los retos del Memorize (GyroP, 28 nov. 2026; worker/src/celular/memorize.ts). Los retos viven en D1; las
// Shaulitas, en la VM. Cada pocos segundos Neru: cobra la apuesta al retador (si no le alcanza, cancela) y al rival
// cuando acepta (si no le alcanza, cancela y devuelve), paga al ganador al terminar (o devuelve en empate, rechazo o
// vencimiento) y avisa en #general los retos nuevos y los resultados. Cada cobro queda anotado en la base local antes
// de tocar D1: nunca se cobra ni se paga dos veces (como el ajedrez, src/ajedrez/puente.ts). Sin LLM (regla 4).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { D1Query } from "../cloud/d1";
import type { CoinService } from "../coins/service";
import { kvGet, kvSet, type Db } from "../db/database";
import { MEMORIZE_DEFAULT, premioReto, verTiempo, type FilaReto, type MemorizeSettings } from "../../worker/src/celular/memorize";

/** Ajustes del Memorize (config/celular.json, memorize) sobre los de siempre. */
export function loadMemorizeSettings(file = path.resolve(import.meta.dirname, "../../config/celular.json")): MemorizeSettings {
  const s = { ...MEMORIZE_DEFAULT, ...(JSON.parse(readFileSync(file, "utf8")) as { memorize?: Partial<MemorizeSettings> }).memorize };
  const { minima, maxima } = s.reto.apuesta;
  if (!(minima > 0 && maxima >= minima) || !(s.reto.comision >= 0 && s.reto.comision < 0.5) || !(s.reto.horas >= 1)) throw new Error("config/celular.json: revisa memorize.reto");
  for (const t of s.tamanos) if (t.cartas % 2 || t.cartas < 4 || t.columnas < 2) throw new Error(`config/celular.json: tamaño ${t.id} inválido`);
  return s;
}

/** Nombre visible de un tamaño ("24 cartas"). */
export function nombreTamano(s: MemorizeSettings, id: string): string {
  const t = s.tamanos.find((x) => x.id === id);
  return t ? `${t.cartas} cartas` : id;
}

export interface AvisoMemorize {
  tipo: "reto" | "resultado" | "cancelada";
  texto: string;
  menciones: string[];
}

export interface MemorizePuenteDeps {
  db: Db;
  query: D1Query;
  coins: CoinService;
  /** Comisión del ganador (config/celular.json, memorize.reto.comision). */
  comision: number;
  /** Nombre visible de cada tamaño ("24 cartas"). */
  tamano: (id: string) => string;
  now?: () => number;
}

export class MemorizePuente {
  private readonly now: () => number;

  constructor(private readonly d: MemorizePuenteDeps) {
    this.now = d.now ?? Date.now;
  }

  private cobrados(id: string): string[] {
    return (kvGet(this.d.db, `memo:cobro:${id}`) ?? "").split(",").filter(Boolean);
  }

  private anotarCobro(id: string, papus: string[]): void {
    kvSet(this.d.db, `memo:cobro:${id}`, papus.join(","));
  }

  /** Una vuelta: vence, cobra, paga y arma los avisos para #general. */
  async tick(): Promise<AvisoMemorize[]> {
    const q = this.d.query;
    const now = this.now();
    await q("UPDATE celular_memo_retos SET estado = 'vencido', actualizado_at = ? WHERE estado IN ('jugando', 'esperando', 'aceptado') AND vence_at < ?", now, now);
    await q("UPDATE celular_memo_retos SET estado = 'terminado', ganador = retador, motivo = 'abandono', actualizado_at = ? WHERE estado = 'rival' AND vence_at < ?", now, now);
    const filas = await q<FilaReto>(
      `SELECT * FROM celular_memo_retos WHERE (apuesta > 0 AND pagada = 0 AND (
         (estado IN ('jugando', 'esperando') AND cobrada = 0) OR (estado = 'aceptado' AND cobrada_rival = 0)
         OR (estado IN ('terminado', 'rechazado', 'vencido', 'cancelado') AND (cobrada = 1 OR cobrada_rival = 1))))
       OR avisada < 2 LIMIT 50`,
    );
    const avisos: AvisoMemorize[] = [];
    for (const f of filas) {
      if (f.apuesta > 0 && !f.pagada) {
        if ((f.estado === "jugando" || f.estado === "esperando") && !f.cobrada) avisos.push(...(await this.cobrar(f, "retador")));
        else if (f.estado === "aceptado" && !f.cobrada_rival) avisos.push(...(await this.cobrar(f, "rival")));
        else if (["terminado", "rechazado", "vencido", "cancelado"].includes(f.estado) && (f.cobrada || f.cobrada_rival)) await this.pagar(f);
      }
      const nueva = (await q<FilaReto>("SELECT * FROM celular_memo_retos WHERE id = ?", f.id))[0] ?? f;
      avisos.push(...(await this.avisar(nueva)));
    }
    return avisos;
  }

  /** Cobra la apuesta a uno; si no le alcanza, cancela el reto (y lo cobrado se devuelve al pagar). */
  private async cobrar(f: FilaReto, quien: "retador" | "rival"): Promise<AvisoMemorize[]> {
    const papu = quien === "retador" ? f.retador : f.rival;
    const cobrados = this.cobrados(f.id);
    const now = this.now();
    const col = quien === "retador" ? "cobrada" : "cobrada_rival";
    if (!cobrados.includes(papu)) {
      if (!this.d.coins.spend(papu, f.apuesta, `apuesta de Memorize ${f.id}`)) {
        await this.d.query(`UPDATE celular_memo_retos SET estado = 'cancelado', motivo = 'sin_shaulitas', actualizado_at = ? WHERE id = ? AND estado = ?`, now, f.id, f.estado);
        const nombre = quien === "retador" ? f.nombre_retador : f.nombre_rival;
        return [{ tipo: "cancelada", texto: `🃏 Se canceló el reto de Memorize de **${f.nombre_retador}** a **${f.nombre_rival}**: a ${nombre} no le alcanzaban las ${f.apuesta} Shaulitas de la apuesta. Nadie perdió nada.`, menciones: [] }];
      }
      this.anotarCobro(f.id, [...cobrados, papu]);
    }
    // Cobrado el rival, ya puede jugar.
    await this.d.query(`UPDATE celular_memo_retos SET ${col} = 1${quien === "rival" ? ", estado = CASE WHEN estado = 'aceptado' THEN 'rival' ELSE estado END" : ""}, actualizado_at = ? WHERE id = ?`, now, f.id);
    return [];
  }

  /** Paga al ganador (las dos apuestas menos la comisión) o devuelve lo cobrado (empate, rechazo, vencido, cancelado). */
  private async pagar(f: FilaReto): Promise<void> {
    const key = `memo:pago:${f.id}`;
    if (!kvGet(this.d.db, key)) {
      kvSet(this.d.db, key, "1");
      const cobrados = this.cobrados(f.id);
      const gana = f.estado === "terminado" && f.ganador && f.ganador !== "empate" ? f.ganador : null;
      if (gana && cobrados.length === 2) this.d.coins.adjust(gana, "monedas", premioReto(f.apuesta, this.d.comision), `Memorize ${f.id} ganado`);
      else for (const p of cobrados) this.d.coins.adjust(p, "monedas", f.apuesta, `Memorize ${f.id} ${f.estado === "terminado" ? "empatado" : f.estado} (devolución)`);
    }
    await this.d.query("UPDATE celular_memo_retos SET pagada = 1 WHERE id = ?", f.id);
  }

  /** Avisos de #general: el reto (con @ al rival, cuando el retador ya jugó y pagó) y el resultado. */
  private async avisar(f: FilaReto): Promise<AvisoMemorize[]> {
    const out: AvisoMemorize[] = [];
    const apuesta = f.apuesta ? ` por **${f.apuesta}** Shaulitas` : "";
    const tam = this.d.tamano(f.tamano);
    if (f.avisada < 1 && f.estado === "esperando" && (!f.apuesta || f.cobrada)) {
      out.push({
        tipo: "reto",
        texto: `🃏 <@${f.retador}> retó a <@${f.rival}> a un Memorize de ${tam}${apuesta}. Los dos juegan el mismo tablero y gana el más rápido: ¿le ganas? Juégalo en 📱 el celular de Neru → 🃏 Memorize (tienes ${Math.max(1, Math.round((f.vence_at - this.now()) / 3_600_000))} h).`,
        menciones: [f.rival],
      });
      await this.d.query("UPDATE celular_memo_retos SET avisada = 1 WHERE id = ? AND avisada < 1", f.id);
    }
    if (f.avisada < 2 && f.estado === "terminado" && (!f.apuesta || f.pagada)) {
      let texto: string;
      if (f.ganador === "empate") texto = `🃏 ¡Empate exacto en el Memorize entre **${f.nombre_retador}** y **${f.nombre_rival}**!${f.apuesta ? " Cada uno recuperó su apuesta." : ""}`;
      else {
        const ganaRetador = f.ganador === f.retador;
        const gana = ganaRetador ? f.nombre_retador : f.nombre_rival;
        const pierde = ganaRetador ? f.nombre_rival : f.nombre_retador;
        const detalle =
          f.motivo === "abandono"
            ? `${pierde} no terminó a tiempo`
            : `${verTiempo((ganaRetador ? f.tiempo_retador : f.tiempo_rival) ?? 0)} contra ${verTiempo((ganaRetador ? f.tiempo_rival : f.tiempo_retador) ?? 0)}`;
        texto = `🃏 **${gana}** le ganó a **${pierde}** el reto de Memorize de ${tam} (${detalle}).${f.apuesta ? ` Se lleva **${premioReto(f.apuesta, this.d.comision)}** Shaulitas.` : ""}`;
      }
      out.push({ tipo: "resultado", texto, menciones: [] });
      await this.d.query("UPDATE celular_memo_retos SET avisada = 2 WHERE id = ?", f.id);
    } else if (f.avisada < 2 && ["rechazado", "vencido", "cancelado"].includes(f.estado) && (!f.apuesta || f.pagada || (!f.cobrada && !f.cobrada_rival))) {
      await this.d.query("UPDATE celular_memo_retos SET avisada = 2 WHERE id = ?", f.id);
    }
    return out;
  }
}
