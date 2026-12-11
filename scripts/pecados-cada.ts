// Actualiza el marcador del pecado en curso cada N minutos hasta una hora dada (GyroP, 9 dic. 2026: la Gula cada 30 min
// su último día), sin tocar el código del bot ni reiniciarlo: igual que pecados:refrescar, marca el estado como «viejo»
// y el bot edita el mensaje en su revisión de cada minuto. Se deja corriendo solo en el servidor y termina solo.
//   nube\nube.cmd npm pecados:cada -- --cada 30 --hasta 2026-12-10T02:45:00Z
// Registro en data/pecados-cada.log (nube\nube.cmd npm pecados:cada --estado lo muestra). Para cortarlo antes: borrar data/pecados-cada.on (lo revisa en cada vuelta).
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadConfig, loadDotEnv } from "../src/config";
import { kvGet, kvSet, openDb } from "../src/db/database";
import { loadPecados, semanaDe } from "../src/pecados/rules";
import { dayKey } from "../src/time";

loadDotEnv();
const config = loadConfig();
const args = process.argv.slice(2);
const val = (k: string) => (args.indexOf(k) >= 0 ? args[args.indexOf(k) + 1] : undefined);
if (args.includes("--estado")) {
  const LOG0 = path.join(config.dataDir, "pecados-cada.log");
  console.log(existsSync(LOG0) ? readFileSync(LOG0, "utf8").trim().split("\n").slice(-12).join("\n") : "Sin registro todavía.");
  console.log(existsSync(path.join(config.dataDir, "pecados-cada.on")) ? "(activo)" : "(detenido)");
  // El mensaje del marcador y cuándo lo editó el bot por última vez (at = 0: pendiente de editar).
  const db0 = openDb(path.join(config.dataDir, "papus.sqlite"));
  const s0 = semanaDe(loadPecados(), dayKey(new Date(), config.quotaTimeZone));
  const raw0 = s0 ? kvGet(db0, `pecados:marcador:${s0.id}`) : null;
  if (raw0) {
    const e = JSON.parse(raw0) as { msgId?: string; channelId?: string; at?: number };
    const cuando = e.at ? new Date(e.at).toLocaleString("es-CL", { timeZone: config.quotaTimeZone }) : "pendiente (en menos de un minuto)";
    console.log(`Marcador de la ${s0!.nombre}: mensaje ${e.msgId} en el canal ${e.channelId}; última edición: ${cuando}`);
  }
  process.exit(0);
}
const cadaMin = Number(val("--cada") ?? 30);
const hasta = Date.parse(val("--hasta") ?? "");
if (!(cadaMin >= 5) || !Number.isFinite(hasta)) throw new Error("Uso: npm run pecados:cada -- --cada 30 --hasta <fecha ISO>");
const LOG = path.join(config.dataDir, "pecados-cada.log");
const ON = path.join(config.dataDir, "pecados-cada.on");
const log = (m: string) => appendFileSync(LOG, `${new Date().toISOString()} ${m}\n`);

if (!args.includes("--hijo")) {
  // Se separa de la sesión (ssh) y sigue solo.
  writeFileSync(ON, String(process.pid));
  const hijo = spawn(process.execPath, [...process.execArgv, process.argv[1]!, ...args, "--hijo"], { detached: true, stdio: "ignore", cwd: process.cwd() });
  hijo.unref();
  console.log(`✔ Corriendo en segundo plano (pid ${hijo.pid}): cada ${cadaMin} min hasta ${new Date(hasta).toISOString()}. Registro: ${LOG}`);
  process.exit(0);
}

const db = openDb(path.join(config.dataDir, "papus.sqlite"));
const settings = loadPecados();
log(`inicio: cada ${cadaMin} min hasta ${new Date(hasta).toISOString()}`);
while (Date.now() < hasta && existsSync(ON)) {
  const s = semanaDe(settings, dayKey(new Date(), config.quotaTimeZone));
  const key = s ? `pecados:marcador:${s.id}` : null;
  const raw = key ? kvGet(db, key) : null;
  if (s && key && raw) {
    kvSet(db, key, JSON.stringify({ ...(JSON.parse(raw) as object), at: 0 }));
    log(`${s.nombre}: marcador marcado para actualizar`);
  } else log("sin pecado en curso o sin marcador");
  const espera = Math.min(cadaMin * 60_000, hasta - Date.now());
  if (espera <= 0) break;
  await new Promise((r) => setTimeout(r, espera));
}
rmSync(ON, { force: true });
log("fin");
