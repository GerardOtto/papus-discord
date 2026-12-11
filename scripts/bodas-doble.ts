// Papus con dos bodas a la vez (fallo del 9 dic. 2026: ManiC se casó con otra mientras esperaba renovar sus votos y,
// al renovar, quedó con dos espos@s). Decisión de GyroP: se divorcia de la que lleva menos tiempo (menos días de
// matrimonio seguidos; si empatan, la más reciente). Sin pensión ni Tribunal: el error fue nuestro. Teto le quita el
// rol en su siguiente minuto y la candidata queda libre para otra adivinanza.
//   nube\nube.cmd npm bodas:doble            -> muestra qué haría
//   nube\nube.cmd npm bodas:doble -- --si    -> lo hace
import path from "node:path";
import { openDb } from "../src/db/database";
import { loadConfig, loadDotEnv } from "../src/config";
import { loadRiddles, loadWeddingSettings } from "../src/bodas/rules";
import { WeddingService, type Wedding } from "../src/bodas/service";
import { DeckStore } from "../src/phrases/deck";

loadDotEnv();
const SI = process.argv.includes("--si");
const config = loadConfig();
const db = openDb(path.join(config.dataDir, "papus.sqlite"));
const weddings = new WeddingService({ db, settings: loadWeddingSettings(), riddles: loadRiddles(), decks: new DeckStore(db) });

const porPapu = new Map<string, Wedding[]>();
for (const w of weddings.weddings()) porPapu.set(w.userId, [...(porPapu.get(w.userId) ?? []), w]);
const dobles = [...porPapu.values()].filter((l) => l.length > 1);
if (!dobles.length) console.log("Nadie tiene dos bodas a la vez.");
const fecha = (t: number) => new Date(t).toLocaleString("es-CL", { timeZone: config.quotaTimeZone });
for (const l of dobles) {
  for (const w of l) console.log(`  ${w.name} (${w.userId}) · boda ${w.id} con ${w.bot}: día ${w.racha}, desde ${fecha(w.startedAt)} hasta ${fecha(w.endsAt)}`);
  const sale = [...l].sort((a, b) => a.racha - b.racha || b.startedAt - a.startedAt)[0]!;
  if (!SI) console.log(`→ se divorciaría de ${sale.bot} (boda ${sale.id})`);
  else {
    const r = weddings.divorce(sale.userId, Date.now(), sale.id);
    console.log(r ? `✔ ${sale.name} divorciad@ de ${sale.bot} (boda ${sale.id})` : `✖ boda ${sale.id}: ya no estaba vigente`);
  }
}
if (!SI && dobles.length) console.log("\n(sin --si no cambia nada)");
