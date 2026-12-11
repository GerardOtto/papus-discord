// Pide una raid con un jefe elegido (GyroP, 30 nov. 2026): deja el pedido en la base y el bot la lanza en su siguiente
// minuto en el canal pedido o en el de las peleas (#casino), con equipo al azar. Si ya hay una raid en curso, espera a
// que termine.
// Uso (en la nube, donde está la base): nube\nube.cmd npm raid:lanzar goku [general]   (canal opcional)
import path from "node:path";
import { loadConfig, loadDotEnv } from "../src/config";
import { kvSet, openDb } from "../src/db/database";
import { PEDIDO_KEY } from "../src/discord/raids";
import { jefesPosibles } from "../src/peleas/raid";
import { loadPeleaSettings } from "../src/peleas/rules";

loadDotEnv();
const config = loadConfig();
const s = loadPeleaSettings();
const jefes = jefesPosibles(s.raid!, s);
const jefe = process.argv[2]?.trim().toLowerCase();
if (!jefe || !jefes.includes(jefe)) throw new Error(`Elige un jefe: ${jefes.join(", ")}`);
const canal = process.argv[3]?.trim();
const db = openDb(path.join(config.dataDir, "papus.sqlite"));
kvSet(db, PEDIDO_KEY, canal ? `${jefe}@${canal}` : jefe);
db.close();
console.log(`👹 Raid de ${s.luchadores[jefe]!.nombre ?? jefe} pedida: sale en menos de un minuto en #${canal ?? s.canal}.`);
