// Prueba de equilibrio de la raid de jefe (config/peleas.json -> raid): calibra la vida de cada jefe contra equipos al
// azar y muestra cuánto gana el jefe, las cuotas y cuántos turnos dura. Solo lectura.
//   node --import tsx scripts/raid-prueba.ts
import { calibrarVida, cuotasRaid, jefeDeRaid, jefesPosibles, pickEquipo, probabilidades, simulateRaid, type RaidSettings } from "../src/peleas/raid";
import { loadPeleaSettings } from "../src/peleas/rules";

const s = loadPeleaSettings();
const r = (s as unknown as { raid: RaidSettings }).raid;
const ids = Object.keys(s.luchadores).filter((id) => s.luchadores[id]!.grupo !== "jefe"); // el equipo: sin los jefes propios
for (const j of jefesPosibles(r, s)) {
  const eq = pickEquipo(ids, j, r.equipo);
  const t0 = Date.now();
  const vida = calibrarVida(s, r, s.luchadores[j]!, eq.map((x) => s.luchadores[x]!));
  const jefe = jefeDeRaid(s.luchadores[j]!, vida, r);
  const p = probabilidades(s, r, jefe, eq.map((x) => s.luchadores[x]!), s.apuestas.simulaciones);
  const q = cuotasRaid(s, p);
  let turnos = 0;
  for (let k = 0; k < 500; k++) turnos += simulateRaid(s, r, jefe, eq.map((x) => s.luchadores[x]!)).turnos.length;
  console.log(
    `${j.padEnd(9)} vida ${String(vida).padStart(3)} · gana ${(p.jefe * 100).toFixed(0)} % · jefe ×${q.jefe} equipo ×${q.equipo} · vivos ${eq.map((x, i) => `${x} ×${q.vivo[i]}`).join(", ")} · ${(turnos / 500).toFixed(1)} turnos · ${Date.now() - t0} ms`,
  );
}
