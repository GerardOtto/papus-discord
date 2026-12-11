// Informe de los canales de config/informe.json para la revisión automática. SOLO LECTURA en Discord: Neru lee el
// historial; no escribe nada.
//   npm run informe                    -> últimas N horas (config/informe.json, 8 por defecto)
//   npm run informe -- --horas 12
//   npm run informe -- --desde-ultimo  -> desde el informe anterior de data/informes (como mucho 24 h; lo usa el timer)
//   npm run informe -- --subir         -> además lo sube al repo privado de informes (INFORMES_DIR en .env: carpeta con
//                                         un clon de ese repo y permiso para hacer push; nube/LEEME.md)
// Salida: data/informes/informe-<fecha>-<hora>.md (data/ no va a este repo; tiene nombres reales; se guardan 14 días). Con --subir se copia
// a INFORMES_DIR/informes/ y se borran de ahí los de más de 14 días.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv } from "../src/config";
import { channelKey } from "../src/discord/channels";
import { EngineReader } from "../src/engine/reader";
import { loadModerationSettings, RuleSet } from "../src/moderation/rules";
import { describeReadError, informeChannelFor, informeFileName, isMissingAccess, loadInformeSettings, renderInforme, type InformeMessage } from "../src/review/informe";

loadDotEnv();
const config = loadConfig();
const tz = config.quotaTimeZone;
const settings = loadInformeSettings();
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const outDir = path.join(config.dataDir, "informes");
/** Horas desde el último informe guardado (sin informe anterior: las de config/informe.json; tope 24 h). */
function hoursSinceLast(): number {
  const last = existsSync(outDir)
    ? Math.max(0, ...readdirSync(outDir).filter((f) => f.startsWith("informe-")).map((f) => statSync(path.join(outDir, f)).mtimeMs))
    : 0;
  if (!last) return settings.horas;
  return Math.min(24, Math.max(0.25, (Date.now() - last) / 3_600_000));
}
const hours = process.argv.includes("--desde-ultimo") ? hoursSinceLast() : Number(arg("--horas") ?? settings.horas);
if (!Number.isFinite(hours) || hours <= 0) throw new Error("--horas debe ser un número mayor que 0");
const upload = process.argv.includes("--subir");
const informesDir = process.env.INFORMES_DIR?.trim();
if (upload && !informesDir) throw new Error("--subir necesita INFORMES_DIR en .env (carpeta con el clon del repo privado de informes)");
const since = Date.now() - hours * 3_600_000;

// Id de usuario de cada bot: la primera parte del token (sin llamar a Discord). Nombre: el del motor.
const engine = new EngineReader(config.engineDir);
const bots = new Map<string, string>();
for (const id of config.activeBots) {
  const userId = Buffer.from(config.tokens[id]!.split(".")[0]!.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString();
  bots.set(userId, engine.character(id).displayName);
}

const rest = new REST().setToken(config.tokens.neru);
const G = config.guildId;
const guild = (await rest.get(Routes.guild(G))) as { owner_id: string };
const owners = new Set([guild.owner_id, ...(config.ownerId ? [config.ownerId] : [])]);

type Channel = { id: string; name: string; type: number; parent_id?: string | null };
type ApiUser = { id: string; username: string; global_name?: string | null };
type ApiMessage = {
  id: string;
  author: ApiUser;
  content: string;
  timestamp: string;
  message_reference?: { message_id?: string };
  mentions?: ApiUser[];
  attachments?: { filename: string }[];
  sticker_items?: { name: string }[];
  embeds?: { type?: string; title?: string; description?: string }[];
};
const userName = (u: ApiUser) => `${u.global_name || u.username} (@${u.username})`;
const TEXT_TYPES = new Set([0, 2, 5, 10, 11, 12]); // texto, chat de voz, anuncios e hilos (los de foros llegan como hilos)
const all = (await rest.get(Routes.guildChannels(G))) as Channel[];
const parentNames = new Map(all.map((c) => [c.id, c.name]));
const channels = all.filter((c) => TEXT_TYPES.has(c.type));
const threads = ((await rest.get(Routes.guildActiveThreads(G))) as { threads: Channel[] }).threads;

const messages: InformeMessage[] = [];
const userNames = new Map<string, string>();
const unreadable = new Set<string>();
/** Canal o hilo -> error que no es falta de permisos (red, Discord caído…): el informe quedó incompleto ahí. */
const failed = new Map<string, string>();
for (const ch of [...channels, ...threads]) {
  const key = informeChannelFor(ch, parentNames, settings);
  if (!key) continue;
  let before: string | undefined;
  try {
    for (;;) {
      const query = new URLSearchParams({ limit: "100", ...(before ? { before } : {}) });
      const page = (await rest.get(Routes.channelMessages(ch.id), { query })) as ApiMessage[];
      for (const m of page) {
        const at = Date.parse(m.timestamp);
        if (at < since) continue;
        for (const u of m.mentions ?? []) userNames.set(u.id, userName(u));
        messages.push({
          id: m.id,
          channel: ch.name,
          informeChannel: key,
          authorId: m.author.id,
          authorName: userName(m.author),
          content: m.content,
          createdAt: at,
          replyToId: m.message_reference?.message_id ?? null,
          attachments: [
            ...(m.attachments ?? []).map((a) => a.filename),
            ...(m.sticker_items ?? []).map((s) => `sticker "${s.name}"`),
            // Los bots avisan con embeds en #registro-bots: sin su texto el informe no diría qué falló.
            ...(m.content ? [] : (m.embeds ?? []).map((e) => [e.title, e.description].filter(Boolean).join(": ") || e.type || "embed")),
          ],
        });
      }
      const oldest = page.at(-1);
      if (page.length < 100 || !oldest || Date.parse(oldest.timestamp) < since) break;
      before = oldest.id;
    }
  } catch (err) {
    // Solo un 403 de Discord es falta de permisos; cualquier otro error se informa como tal para no esconderlo.
    if (isMissingAccess(err)) unreadable.add(key);
    else {
      const where = channelKey(ch.name) === key ? key : `${key} › hilo "${ch.name}"`;
      failed.set(where, describeReadError(err));
      console.error(`✖ no se pudo leer #${where}: ${describeReadError(err)}`);
    }
  }
}

const now = new Date();
const name = informeFileName(now, tz);
const out = path.join(outDir, name);
mkdirSync(outDir, { recursive: true });
writeFileSync(
  out,
  renderInforme({
    messages,
    settings,
    bots,
    owners,
    rules: new RuleSet(loadModerationSettings()),
    userNames,
    unreadable: [...unreadable],
    failed,
    title: `Informe de canales (últimas ${Math.round(hours * 10) / 10} h)`,
    timeZone: tz,
  }),
);
console.log(
  `✔ ${messages.length} mensajes de ${settings.canales.length} canales${unreadable.size ? ` (sin acceso: ${[...unreadable].join(", ")})` : ""}${failed.size ? ` (con error: ${[...failed.keys()].join(", ")})` : ""}`,
);
console.log(`✔ informe: ${out}`);

// En el servidor el disco es chico: data/informes guarda solo los últimos 14 días (el repo privado, igual).
const keepFrom = now.getTime() - 14 * 86_400_000;
for (const f of readdirSync(outDir)) {
  const d = /^informe-(\d{4}-\d{2}-\d{2})/.exec(f)?.[1];
  if (d && Date.parse(`${d}T23:59:59Z`) < keepFrom) rmSync(path.join(outDir, f));
}

if (upload && informesDir) {
  const git = (...args: string[]) => execFileSync("git", ["-C", informesDir, ...args], { stdio: "inherit" });
  git("pull", "--ff-only", "--quiet");
  const dest = path.join(informesDir, "informes");
  mkdirSync(dest, { recursive: true });
  copyFileSync(out, path.join(dest, name));
  const cutoff = now.getTime() - 14 * 86_400_000;
  for (const f of readdirSync(dest)) {
    const d = /^informe-(\d{4}-\d{2}-\d{2})/.exec(f)?.[1];
    if (d && Date.parse(`${d}T23:59:59Z`) < cutoff) rmSync(path.join(dest, f));
  }
  git("add", "-A", "informes");
  git("commit", "--quiet", "-m", `Informe ${name.replace(/^informe-|\.md$/g, "")}`);
  git("push", "--quiet");
  console.log(`✔ subido al repo de informes (${dest})`);
}
