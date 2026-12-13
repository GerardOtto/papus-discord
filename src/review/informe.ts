// Informe de canales (npm run informe): lo que pasó en las últimas horas en los canales de config/informe.json, para la
// revisión automática que lee el repo privado de informes y avisa a GyroP de bugs, errores de bots, reclamos y mal
// comportamiento. Las conversaciones con los Vocaloids no entran (sus alucinaciones son parte del humor). Con nombres
// reales (para moderar hay que saber quién fue); el archivo nunca va a este repo (data/ está en .gitignore).
// La marca ⚠️ son reglas fijas de moderación, nunca el LLM (regla 3).
import { readFileSync } from "node:fs";
import path from "node:path";
import { channelKey } from "../discord/channels";
import type { RuleSet } from "../moderation/rules";
import { flagGeneral, type GeneralMessage } from "./general";

export interface InformeChannel {
  nombre: string;
  para: string;
  /** Solo entran los mensajes alrededor de cada alarma (⚠️), no el canal entero: #general (~6.000 mensajes al día). */
  soloAlarmas?: boolean;
}

export interface InformeSettings {
  horas: number;
  /** Minutos antes y después de cada alarma que entran en un canal con soloAlarmas. */
  ventanaAlarmaMinutos: number;
  canales: InformeChannel[];
}

export function loadInformeSettings(file = path.join(path.resolve(import.meta.dirname, "../.."), "config/informe.json")): InformeSettings {
  const raw = JSON.parse(readFileSync(file, "utf8")) as Partial<InformeSettings>;
  const horas = Number(raw.horas ?? 8);
  if (!Number.isFinite(horas) || horas <= 0) throw new Error("config/informe.json: horas debe ser un número mayor que 0");
  const ventanaAlarmaMinutos = Number(raw.ventanaAlarmaMinutos ?? 15);
  if (!Number.isFinite(ventanaAlarmaMinutos) || ventanaAlarmaMinutos < 0) throw new Error("config/informe.json: ventanaAlarmaMinutos debe ser 0 o más");
  const canales = (raw.canales ?? []).map((c) => ({
    nombre: channelKey(String(c.nombre)),
    para: String(c.para ?? ""),
    ...(c.soloAlarmas ? { soloAlarmas: true } : {}),
  }));
  if (!canales.length) throw new Error("config/informe.json: faltan canales");
  return { horas, ventanaAlarmaMinutos, canales };
}

/** Canal del informe al que pertenece un canal o hilo de Discord (por su nombre o el de su canal padre), o null. */
export function informeChannelFor(
  ch: { name: string; parent_id?: string | null },
  parentNames: ReadonlyMap<string, string>,
  settings: InformeSettings,
): string | null {
  const wanted = new Set(settings.canales.map((c) => c.nombre));
  const own = channelKey(ch.name);
  if (wanted.has(own)) return own;
  const parent = ch.parent_id ? parentNames.get(ch.parent_id) : undefined;
  return parent && wanted.has(channelKey(parent)) ? channelKey(parent) : null;
}

export interface InformeMessage extends GeneralMessage {
  /** Canal del informe (channelKey). `channel` es el canal o hilo donde se escribió. */
  informeChannel: string;
}

export interface InformeInput {
  messages: InformeMessage[];
  settings: InformeSettings;
  /** userId del bot -> nombre del personaje. */
  bots: ReadonlyMap<string, string>;
  owners: ReadonlySet<string>;
  rules: RuleSet;
  userNames?: ReadonlyMap<string, string>;
  /** Canales del informe que Neru no pudo leer. */
  unreadable?: string[];
  /** Canal o hilo -> error al leerlo que no es falta de permisos (red, Discord caído…). */
  failed?: ReadonlyMap<string, string>;
  title: string;
  timeZone: string;
}

export function renderInforme(input: InformeInput): string {
  const stamp = (t: number) =>
    new Intl.DateTimeFormat("es-CL", { timeZone: input.timeZone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t);
  const names = new Map<string, string>(input.userNames);
  for (const m of input.messages) names.set(m.authorId, who(m, input));
  const short = (id: string) => names.get(id)?.replace(/ \(@.*\)$/, "") ?? "alguien";
  const plain = (text: string) => text.replace(/<@!?(\d+)>/g, (_, id: string) => `@${short(id)}`).replace(/\n/g, " ");
  const line = (m: GeneralMessage) => {
    const files = m.attachments.length ? ` [adjunto: ${m.attachments.join(", ")}]` : "";
    return `${plain(m.content)}${files}`.trim() || "_(sin texto)_";
  };
  const where = (m: InformeMessage) => (channelKey(m.channel) === m.informeChannel ? `#${m.informeChannel}` : `#${m.informeChannel} › hilo "${m.channel}"`);

  // Solo los mensajes de Papus se marcan (flagGeneral salta bots y a GyroP).
  const flagged = flagGeneral({ messages: input.messages, bots: input.bots, owners: input.owners, rules: input.rules });
  const flaggedIds = new Set(flagged.map((f) => f.message.id));
  const byId = new Map(input.messages.map((m) => [m.id, m]));

  const lines = [`# ${input.title}`, "", `${input.messages.length} mensajes. ⚠️ = las reglas fijas de moderación lo marcarían (${flagged.length}).`];
  if (input.unreadable?.length) lines.push(`Sin acceso para Neru: ${input.unreadable.map((c) => `#${c}`).join(", ")}.`);
  if (input.failed?.size) {
    lines.push(`Error al leer (no es falta de permisos; lo de ahí puede estar incompleto): ${[...input.failed].map(([c, e]) => `#${c} (${e})`).join(", ")}.`);
  }
  if (flagged.length) {
    lines.push("", "## ⚠️ Para revisar primero");
    for (const f of flagged) {
      const m = f.message as InformeMessage;
      lines.push(`- ${stamp(m.createdAt)} · ${where(m)} · **${names.get(m.authorId)}** · ${f.detail}: ${line(m)}`);
    }
  }
  for (const c of input.settings.canales) {
    const own = input.messages.filter((m) => m.informeChannel === c.nombre).sort((a, b) => a.createdAt - b.createdAt);
    lines.push("", `## #${c.nombre} (${c.para})`, "");
    if (!own.length) {
      lines.push("Sin mensajes en este periodo.");
      continue;
    }
    const entry = (m: InformeMessage) => {
      const replied = m.replyToId ? byId.get(m.replyToId) : undefined;
      const to = replied ? ` ↪ ${short(replied.authorId)}` : "";
      const thread = channelKey(m.channel) === c.nombre ? "" : ` [hilo "${m.channel}"]`;
      return `- ${flaggedIds.has(m.id) ? "⚠️ " : ""}${stamp(m.createdAt)}${thread} **${names.get(m.authorId)}**${to}: ${line(m)}`;
    };
    if (!c.soloAlarmas) {
      for (const m of own) lines.push(entry(m));
      continue;
    }
    const min = input.settings.ventanaAlarmaMinutos;
    const blocks = alarmWindows(own, flaggedIds, min);
    const alarms = own.filter((m) => flaggedIds.has(m.id)).length;
    if (!blocks.length) {
      lines.push(`${own.length} mensajes, sin alarmas.`);
      continue;
    }
    lines.push(`${own.length} mensajes; solo entran los ${min} min antes y después de cada alarma (${alarms} ${alarms === 1 ? "alarma" : "alarmas"}).`);
    for (const b of blocks) {
      lines.push("", `### ${stamp(b[0]!.createdAt)} a ${stamp(b.at(-1)!.createdAt)} (${b.length} mensajes)`, "");
      for (const m of b) lines.push(entry(m));
    }
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Mensajes alrededor de cada alarma: los que caen a `minutes` minutos o menos de una alarma, en bloques; si dos
 * ventanas se tocan, quedan en un solo bloque. `sorted` va por hora.
 */
export function alarmWindows<T extends { id: string; createdAt: number }>(sorted: readonly T[], flaggedIds: ReadonlySet<string>, minutes: number): T[][] {
  const span = minutes * 60_000;
  const ranges: [number, number][] = [];
  for (const m of sorted) {
    if (!flaggedIds.has(m.id)) continue;
    const last = ranges.at(-1);
    if (last && m.createdAt - span <= last[1]) last[1] = m.createdAt + span;
    else ranges.push([m.createdAt - span, m.createdAt + span]);
  }
  return ranges.map(([from, to]) => sorted.filter((m) => m.createdAt >= from && m.createdAt <= to)).filter((b) => b.length > 0);
}

function who(m: GeneralMessage, input: Pick<InformeInput, "bots" | "owners">): string {
  const bot = input.bots.get(m.authorId);
  if (bot) return `${bot} (bot)`;
  return input.owners.has(m.authorId) ? "GyroP" : m.authorName;
}

/** Nombre del archivo del informe: informe-AAAA-MM-DD-HHMM.md en la zona dada. */
export function informeFileName(now: Date, timeZone: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `informe-${p.year}-${p.month}-${p.day}-${p.hour}${p.minute}.md`;
}

/** ¿El error es de Discord por falta de permisos (403: Missing Access o Missing Permissions)? */
export function isMissingAccess(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { status?: unknown }).status === 403;
}

/** Texto corto del error para el informe (sin pilas ni saltos de línea). */
export function describeReadError(err: unknown): string {
  const status = typeof err === "object" && err !== null ? (err as { status?: unknown }).status : undefined;
  const text = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, " ").trim().slice(0, 160);
  return typeof status === "number" ? `${status}: ${text}` : text || "error desconocido";
}
