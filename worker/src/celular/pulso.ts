// Latido del celular (revisión del 12 dic. 2026): cuando alguien usa el celular o la trivia multijugador, el worker
// anota la hora en una sola fila de D1 (celular_pulso). La VM la lee cada 10 s: con latido reciente consulta D1 al
// ritmo rápido de siempre (pedidos cada 2 s); sin él, espacia las vueltas y deja de gastar ~130.000 consultas al día.
// Como mucho una escritura cada LATIDO_MS, aunque haya muchos Papus a la vez.

/** Cada cuánto, como mucho, se reescribe la fila (y cada cuánto la página puede volver a avisar). */
export const LATIDO_MS = 20_000;

const RUTAS = ["/celular/api/", "/actividad/api/"];

/** Hora del último latido que mandó esta instancia del worker (las instancias no comparten memoria: igual hay tope en SQL). */
let ultimoLatido = 0;

/** ¿Este pedido cuenta como uso del celular y toca anotarlo? (marca la hora si toca). */
export function tocaLatir(pathname: string, now: number): boolean {
  if (!RUTAS.some((r) => pathname.startsWith(r))) return false;
  if (now - ultimoLatido < LATIDO_MS) return false;
  ultimoLatido = now;
  return true;
}

/** Solo para las pruebas. */
export function reiniciarLatido(): void {
  ultimoLatido = 0;
}

/** La escritura: si otra instancia ya latió hace menos de LATIDO_MS, no cambia ninguna fila (no gasta escrituras). */
export const SQL_LATIDO = `INSERT INTO celular_pulso (id, at) VALUES (1, ?1) ON CONFLICT(id) DO UPDATE SET at = excluded.at WHERE celular_pulso.at < excluded.at - ${LATIDO_MS}`;
