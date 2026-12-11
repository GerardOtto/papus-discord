// Banner de cumpleaños a mano (GyroP, 7 dic. 2026): Ruko publica en #general el banner de los Papus que cumplen hoy
// (o del que se indique), para cuando el aviso de las 12:00 ya salió sin banner. Solo la API de Discord (REST): se
// corre en el PC aunque los bots estén en la nube. Sin LLM; la frase sale de content/frases/ruko.json (cumple_hoy).
//   npm run cumple:banner                         -> vista previa: guarda los PNG en data/cumple-banner/
//   npm run cumple:banner -- <papuId> --estilo 1  -> un Papu y un estilo (0 fiesta, 1 pastel, 2 foto de grupo)
//   npm run cumple:banner -- --apply              -> lo publica
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { REST, Routes } from "discord.js";
import { d1FromEnv } from "../src/cloud/d1";
import { loadConfig, loadDotEnv } from "../src/config";
import { ESTILOS_CUMPLE, renderBannerCumple } from "../src/cumpleanos/banner";
import { loadCumpleSettings } from "../src/cumpleanos/service";
import { channelKey } from "../src/discord/channels";
import { fechaTexto } from "../src/setup/cumple";
import { dayKey } from "../src/time";

loadDotEnv();
const config = loadConfig();
const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const iEstilo = args.indexOf("--estilo");
const estiloArg = iEstilo >= 0 ? Number(args[iEstilo + 1]) : null;
const ids = args.filter((a, i) => /^\d{15,21}$/.test(a) && args[i - 1] !== "--estilo");
const settings = loadCumpleSettings();
const token = (config.tokens as Record<string, string | undefined>)[settings.bot];
if (!token) throw new Error(`No hay token para ${settings.bot} en .env.`);

const [y, m, d] = dayKey(new Date(), config.quotaTimeZone).split("-").map(Number);
if (!ids.length) {
  const q = d1FromEnv(process.env);
  if (!q) throw new Error("Sin CLOUDFLARE_DEPLOY_TOKEN: indica el id del Papu.");
  ids.push(...(await q<{ papu_id: string }>("SELECT papu_id FROM cumpleanos WHERE dia = ? AND mes = ?", d, m)).map((r) => r.papu_id));
}
if (!ids.length) throw new Error("Hoy no cumple nadie.");

const rest = new REST().setToken(token);
const salida = path.join(ROOT, "data/cumple-banner");
mkdirSync(salida, { recursive: true });
const files: { name: string; data: Buffer }[] = [];
const presentes: string[] = [];
for (const [i, id] of ids.slice(0, 10).entries()) {
  const mb = (await rest.get(Routes.guildMember(config.guildId, id)).catch(() => null)) as {
    nick?: string | null;
    avatar?: string | null;
    user: { id: string; global_name?: string | null; username: string; avatar?: string | null };
  } | null;
  if (!mb) {
    console.log(`${id}: ya no está en el servidor.`);
    continue;
  }
  const url = mb.avatar
    ? `https://cdn.discordapp.com/guilds/${config.guildId}/users/${id}/avatars/${mb.avatar}.png?size=512`
    : mb.user.avatar
      ? `https://cdn.discordapp.com/avatars/${id}/${mb.user.avatar}.png?size=512`
      : null;
  const avatar = url ? await fetch(url).then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null)) : null;
  const nombre = mb.nick ?? mb.user.global_name ?? mb.user.username;
  const estilo = estiloArg ?? (y! + m! + d! + i) % ESTILOS_CUMPLE;
  const png = await renderBannerCumple({ estilo, nombre, avatar, fecha: fechaTexto({ dia: d!, mes: m! }), multiplicador: settings.multiplicador, seed: (y! * 400 + m! * 31 + d!) * 13 + Number(BigInt(id) % 9973n) });
  const name = `cumple-${files.length + 1}.png`;
  writeFileSync(path.join(salida, `${id}.png`), png);
  files.push({ name, data: png });
  presentes.push(id);
  console.log(`${nombre} (${id}): estilo ${estilo} → data/cumple-banner/${id}.png`);
}
if (!files.length) throw new Error("Ningún Papu de hoy sigue en el servidor.");

const frases = (JSON.parse(readFileSync(path.join(ROOT, "content/frases/ruko.json"), "utf8")) as Record<string, string[]>).cumple_hoy!;
const papus = presentes.map((id) => `<@${id}>`).join(", ");
const content = `🎂 ${frases[Math.floor(Math.random() * frases.length)]!.replaceAll("{papus}", papus)}\n-# XP ×${settings.multiplicador} todo el día y la insignia del pastel en su tarjeta.`;
const channels = (await rest.get(Routes.guildChannels(config.guildId))) as { id: string; name: string; type: number }[];
const ch = channels.find((c) => [0, 5].includes(c.type) && channelKey(c.name) === channelKey(settings.canal));
if (!ch) throw new Error(`No encontré #${settings.canal}.`);
console.log(`${settings.bot} en #${ch.name}: ${content}`);
if (!APPLY) {
  console.log("(vista previa: agrega --apply para publicarlo)");
} else {
  await rest.post(Routes.channelMessages(ch.id), { body: { content, allowed_mentions: { users: presentes } }, files });
  console.log("Publicado.");
}
