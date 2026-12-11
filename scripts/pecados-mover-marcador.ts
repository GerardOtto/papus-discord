// Muda el marcador del pecado en curso al último aviso del anfitrión en #ranking (GyroP, 9 dic. 2026: se editaba el
// del primer día, 6 días más arriba). Desde ese día el bot lo hace solo con cada aviso de las 12:00
// (src/pecados/discord.ts, progreso); esto es para la semana que ya corría. El mensaje viejo queda con un aviso.
//   nube\nube.cmd npm pecados:mover-marcador            -> muestra qué haría
//   nube\nube.cmd npm pecados:mover-marcador --si       -> lo hace (el bot lo edita en menos de un minuto)
import path from "node:path";
import { loadConfig, loadDotEnv } from "../src/config";
import { kvGet, kvSet, openDb } from "../src/db/database";
import { loadPecados, semanaDe } from "../src/pecados/rules";
import { dayKey } from "../src/time";

loadDotEnv();
const SI = process.argv.includes("--si");
const config = loadConfig();
const db = openDb(path.join(config.dataDir, "papus.sqlite"));
const s = semanaDe(loadPecados(), dayKey(new Date(), config.quotaTimeZone));
if (!s) throw new Error("Hoy no hay ningún pecado en curso.");
const key = `pecados:marcador:${s.id}`;
const raw = kvGet(db, key);
if (!raw) throw new Error(`La ${s.nombre} no tiene marcador todavía.`);
const e = JSON.parse(raw) as { msgId: string; channelId: string; at: number; frase: string; n?: number };
const token = process.env[`DISCORD_TOKEN_${s.anfitrion.toUpperCase()}`];
if (!token) throw new Error(`Falta el token de ${s.anfitrion}`);

const api = async <T>(ruta: string, init: RequestInit = {}): Promise<T> => {
  const r = await fetch(`https://discord.com/api/v10${ruta}`, { ...init, headers: { authorization: `Bot ${token}`, "content-type": "application/json" } });
  if (!r.ok) throw new Error(`Discord ${ruta}: HTTP ${r.status} ${await r.text()}`);
  return (await r.json()) as T;
};
const yo = await api<{ id: string }>("/users/@me");
const msgs = await api<{ id: string; content: string; author: { id: string } }[]>(`/channels/${e.channelId}/messages?limit=100`);
const ultimo = msgs.find((m) => m.author.id === yo.id && m.content.includes(`Desafío de la ${s.nombre}`));
if (!ultimo) throw new Error(`No encontré avisos de ${s.anfitrion} sobre la ${s.nombre} en los últimos 100 mensajes.`);
if (ultimo.id === e.msgId) {
  console.log("El marcador ya es el último aviso. Nada que hacer.");
  process.exit(0);
}
const frase = ultimo.content.split("\n\n")[0] ?? e.frase;
console.log(`${s.emoji} ${s.nombre}: marcador ${e.msgId} → último aviso ${ultimo.id} (frase: «${frase}»)`);
if (!SI) {
  console.log("(sin --si no cambia nada)");
  process.exit(0);
}
kvSet(db, key, JSON.stringify({ ...e, msgId: ultimo.id, at: 0, frase }));
await api(`/channels/${e.channelId}/messages/${e.msgId}`, {
  method: "PATCH",
  body: JSON.stringify({ content: `${s.emoji} **Desafío de la ${s.nombre}** · la tabla al día está en el mensaje más reciente de este canal.`, allowed_mentions: { parse: [] } }),
}).catch((err) => console.log(`⚠️ No pude dejar el aviso en el mensaje viejo: ${(err as Error).message}`));
console.log("✔ Listo: el bot edita el último aviso en menos de un minuto.");
