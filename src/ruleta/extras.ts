// Lo del día que piden las misiones nuevas de la ruleta (GyroP, 10 dic. 2026) y que no guarda xp_dia: aciertos de
// trivia, apuestas (peleas, raids y carreras), mensajes con los Vocaloids y, en Navidad, cajitas regaladas.
import { addDays } from "../coins/rules";
import { kvGet, kvSet, type Db } from "../db/database";
import { dayStart } from "../mercado/rules";
import { enNavidad, type NavidadSettings } from "../navidad/rules";
import type { DayStats } from "./rules";

export function extrasDelDia(db: Db, timeZone: string, navidad: NavidadSettings | null = null): (userId: string, day: string) => Partial<DayStats> {
  // dayStart recorre el día hora por hora: se guarda (esto corre en cada mensaje).
  const inicios = new Map<string, number>();
  const inicio = (d: string) => {
    let t = inicios.get(d);
    if (t === undefined) {
      if (inicios.size > 60) inicios.clear();
      inicios.set(d, (t = dayStart(d, timeZone)));
    }
    return t;
  };
  return (userId, day) => {
    const desde = inicio(day);
    const hasta = inicio(addDays(day, 1));
    const n = (sql: string, ...args: (string | number)[]) => (db.prepare(sql).get(...args) as { n: number | null }).n ?? 0;
    const aciertos = n("SELECT SUM(racha) AS n FROM trivia_partidas WHERE user_id = ? AND day = ?", userId, day);
    const apuestas =
      n("SELECT COUNT(*) AS n FROM apuestas WHERE user_id = ? AND at >= ? AND at < ?", userId, desde, hasta) +
      n("SELECT COUNT(*) AS n FROM raid_boletos WHERE user_id = ? AND at >= ? AND at < ?", userId, desde, hasta) +
      n("SELECT COUNT(*) AS n FROM boletos WHERE user_id = ? AND at >= ? AND at < ?", userId, desde, hasta);
    // Mensajes con los Vocaloids (de su cuota y de lo donado). El PC de Adachi Rei y las bodas reinician la cuota: se
    // guarda el máximo del día para que la misión cumplida no se deshaga.
    const q = db.prepare("SELECT used, donadas, gastadas_rec FROM quota_usage WHERE user_id = ? AND day = ?").get(userId, day) as { used: number; donadas: number; gastadas_rec: number } | undefined;
    const ahora = q ? Math.max(0, q.used - q.donadas) + q.gastadas_rec : 0;
    const key = `ruleta:charlas:${day}:${userId}`;
    const antes = Number(kvGet(db, key) ?? 0);
    if (ahora > antes) kvSet(db, key, String(ahora));
    const regalos = navidad && enNavidad(navidad, day) ? n("SELECT SUM(n) AS n FROM cajas_registro WHERE user_id = ? AND accion = 'regala' AND at >= ? AND at < ?", userId, desde, hasta) : null;
    return { aciertos, apuestas, charlas: Math.max(ahora, antes), regalos };
  };
}
