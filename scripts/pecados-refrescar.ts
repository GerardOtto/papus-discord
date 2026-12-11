// Fuerza que el marcador del pecado en curso se actualice ya (GyroP, 4 dic. 2026: la meta de la Gula cambió a media
// semana y no había que esperar a las 12:00 del día siguiente). Solo marca el estado como «viejo» en la base; el bot,
// en su revisión de cada minuto, edita el mensaje de #ranking con la tabla y la meta nuevas. Correrlo donde están los
// bots (la base es la suya):
//   nube\nube.cmd npm pecados:refrescar            -> muestra qué haría
//   nube\nube.cmd npm pecados:refrescar -- --apply -> lo hace
import path from "node:path";
import { loadConfig, loadDotEnv } from "../src/config";
import { kvGet, kvSet, openDb } from "../src/db/database";
import { loadPecados, semanaDe, tablaPecado } from "../src/pecados/rules";
import { dayKey } from "../src/time";

loadDotEnv();
const config = loadConfig();
const APPLY = process.argv.includes("--apply");
const db = openDb(path.join(config.dataDir, "papus.sqlite"));
const settings = loadPecados();
const s = semanaDe(settings, dayKey(new Date(), config.quotaTimeZone));
if (!s) throw new Error("Hoy no hay ningún pecado en curso.");
const key = `pecados:marcador:${s.id}`;
const raw = kvGet(db, key);
if (!raw) throw new Error(`La ${s.nombre} todavía no tiene marcador: el bot lo publica solo.`);
const tabla = tablaPecado(db, settings, s, config.quotaTimeZone) ?? [];
console.log(`${s.emoji} ${s.nombre}: ${tabla.length} Papus en la tabla; primeros: ${tabla.slice(0, 5).map((p) => `${p.userId} (${p.puntos})`).join(", ") || "nadie"}`);
if (!APPLY) console.log("(vista previa: agrega --apply y el bot lo edita en menos de un minuto)");
else {
  // `at` = 0: para tocaActualizar, la última edición fue hace mucho (vale tanto el día normal como el último).
  kvSet(db, key, JSON.stringify({ ...(JSON.parse(raw) as object), at: 0 }));
  console.log("Listo: el bot actualiza el marcador en su próxima revisión (cada minuto).");
}
