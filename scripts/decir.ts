// Un Vocaloid dice un mensaje fijo en un canal (avisos sueltos de GyroP; 2 dic. 2026). Solo usa la API de Discord
// (REST), sin conectarse como bot: se puede correr en el PC aunque los bots estén en la nube. Sin LLM.
//   npm run decir -- neru general "Ya se pueden ver…"           -> muestra qué haría
//   npm run decir -- neru general "Ya se pueden ver…" --apply   -> lo envía
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv, type CoreBotId } from "../src/config";
import { channelKey } from "../src/discord/channels";

loadDotEnv();
const config = loadConfig();
const APPLY = process.argv.includes("--apply");
const [bot, canal, ...resto] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const texto = resto.join(" ").trim();
const token = bot ? (config.tokens as Record<string, string | undefined>)[bot] : undefined;
if (!bot || !canal || !texto) throw new Error('Uso: npm run decir -- <bot> <canal> "<texto>" [--apply]');
if (!token) throw new Error(`No hay token para ${bot} en .env.`);
if (texto.length > 2000) throw new Error("Discord acepta hasta 2.000 caracteres.");

const rest = new REST().setToken(token);
const channels = (await rest.get(Routes.guildChannels(config.guildId))) as { id: string; name: string; type: number }[];
const ch = channels.find((c) => [0, 5].includes(c.type) && channelKey(c.name) === channelKey(canal));
if (!ch) throw new Error(`No encontré el canal #${canal}.`);
console.log(`${bot as CoreBotId} en #${ch.name}: ${texto}`);
if (!APPLY) {
  console.log("(vista previa: agrega --apply para enviarlo)");
} else {
  // Sin menciones: un aviso suelto no etiqueta a nadie aunque lleve @.
  await rest.post(Routes.channelMessages(ch.id), { body: { content: texto, allowed_mentions: { parse: [] } } });
  console.log("Enviado.");
}
