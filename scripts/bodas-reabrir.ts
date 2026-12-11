// Reabre renovaciones de votos que fallaron por culpa nuestra (GyroP, 6 dic. 2026; src/bodas/renovacion.ts, reabrir):
// vuelven a 'pendiente' con la misma racha y otro plazo; en su siguiente minuto el bot publica la propuesta en #general
// y #renovación-de-votos, y le devuelve el rol de la boda al Papu.
//   npm run bodas:reabrir -- 354 347              -> muestra qué haría (no cambia nada)
//   npm run bodas:reabrir -- 354 347 --horas 12 --si
//   ... --aunque-ocupada   (el candidato puede estar casad@ con otro: si renueva, tiene dos espos@s ese día)
// En la nube: nube\nube.cmd npm bodas:reabrir 354 347 --si
import path from "node:path";
import { openDb } from "../src/db/database";
import { loadConfig, loadDotEnv } from "../src/config";
import { RenovacionService } from "../src/bodas/renovacion";
import { loadRiddles, loadWeddingSettings } from "../src/bodas/rules";
import { WeddingService } from "../src/bodas/service";
import { DeckStore } from "../src/phrases/deck";

loadDotEnv();
const args = process.argv.slice(2);
const SI = args.includes("--si");
const AUNQUE = args.includes("--aunque-ocupada");
const iH = args.indexOf("--horas");
const horas = iH >= 0 ? Number(args[iH + 1]) : 12;
const ids = args.filter((a, i) => /^\d+$/.test(a) && (iH < 0 || i !== iH + 1)).map(Number);
if (!ids.length || !(horas > 0)) throw new Error("Uso: npm run bodas:reabrir -- <boda_id>... [--horas 12] [--si]");

const config = loadConfig();
const db = openDb(path.join(config.dataDir, "papus.sqlite"));
const settings = loadWeddingSettings();
if (!settings.renovacion) throw new Error("config/bodas.json no tiene 'renovacion'");
const weddings = new WeddingService({ db, settings, riddles: loadRiddles(), decks: new DeckStore(db) });
const rv = new RenovacionService({ db, weddings, settings: settings.renovacion, banco: new Map() });
weddings.reservadas = () => rv.reservadas();

for (const id of ids) {
  const r = rv.get(id);
  const w = weddings.byId(id);
  if (!r || !w) {
    console.log(`✖ ${id}: no hay renovación de esa boda`);
    continue;
  }
  const quien = `${w.name} (${r.userId}) con ${r.bot}, día ${r.racha}, estado ${r.estado}`;
  if (!SI) {
    const libre = !weddings.weddingOf(r.userId) && (AUNQUE || !weddings.ocupada(r.bot));
    console.log(`${["vencida", "fallo", "tarde"].includes(r.estado) && libre ? "→" : "✖"} ${id}: ${quien}${libre ? "" : " (ocupad@)"}`);
    continue;
  }
  const res = rv.reabrir(id, horas, Date.now(), { aunqueOcupada: AUNQUE });
  console.log(res.ok ? `✔ ${id}: ${quien} → pendiente por ${horas} h` : `✖ ${id}: ${quien}: ${res.motivo}`);
}
if (!SI) console.log(`\n(sin --si no cambia nada; plazo: ${horas} h)`);
