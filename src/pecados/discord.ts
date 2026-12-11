// Desafío de los 7 pecados en #ranking: el anfitrión de la semana publica el progreso justo después del ranking
// diario de Teto (GyroP, 18 nov. 2026) y, el día siguiente al fin, el cierre con el ganador.
import type { SendableChannels } from "discord.js";
import type { BotId } from "../config";
import type { Db } from "../db/database";
import { kvGet, kvSet } from "../db/database";
import type { Phrases } from "../phrases/catalog";
import { dayKey, nextDayStart } from "../time";
import { perfilesActivos, semanaDe, semanaTerminada, tablaPecado, type PecadosSettings, type Puesto, type SemanaPecado } from "./rules";

export interface PecadosDeps {
  db: Db;
  settings: PecadosSettings;
  phrases: Phrases;
  timeZone: string;
  /** Canal desde el bot pedido; si ese Vocaloid no está conectado, lanza (y se usa Teto). */
  sendable: (bot: BotId, channelId: string) => Promise<SendableChannels>;
  report: (text: string) => Promise<void>;
  log: (text: string) => void;
  /**
   * Entrega el premio de ese puesto (config/pecados.json premios; objetos, sobre y Shaulitas) y dice qué fue
   * ("fondo y título «…», sobre legendario y 1.000 Shaulitas"); null si no hay premio. Sin esto, no se entrega nada.
   */
  premiar?: (userId: string, puesto: number, s: SemanaPecado) => string | null;
  /** Id de un canal por su nombre (para `marcadorTambien`). */
  canal?: (nombre: string) => string | null;
}

const MEDALLAS = ["🥇", "🥈", "🥉"];
const fmt = (n: number) => n.toLocaleString("es-CL");

export function lineasTabla(tabla: Puesto[], top: number, unidad: string): string {
  if (!tabla.length) return "_Nadie suma todavía. ¡El título está libre!_";
  return tabla
    .slice(0, top)
    .map((p, i) => `${MEDALLAS[i] ?? `**${i + 1}.**`} <@${p.userId}> — ${fmt(p.puntos)} ${unidad}`)
    .join("\n");
}

const UNIDAD: Record<string, string> = { avaricia: "Shaulitas", soberbia: "aciertos seguidos", gula: "comidas", ira: "puntos", lujuria: "bodas", envidia: "objetos nuevos" };

async function canalDe(d: PecadosDeps, bot: BotId, channelId: string): Promise<SendableChannels> {
  try {
    return await d.sendable(bot, channelId);
  } catch {
    return d.sendable("teto", channelId);
  }
}

/** Llamar después del ranking del día (ya publicado una sola vez por día). */
export async function publicarPecados(d: PecadosDeps, channelId: string, day: string, now = Date.now()): Promise<void> {
  const cerrada = semanaTerminada(d.settings, day);
  if (cerrada) await cierre(d, cerrada, channelId);
  const s = semanaDe(d.settings, day);
  if (s) await progreso(d, s, channelId, now);
}

async function progreso(d: PecadosDeps, s: SemanaPecado, channelId: string, now: number): Promise<void> {
  const tabla = tablaPecado(d.db, d.settings, s, d.timeZone);
  if (!tabla || !d.phrases.has("pecados", `${s.id}_progreso`)) return;
  const ch = await canalDe(d, s.anfitrion, channelId);
  const frase = d.phrases.pick("pecados", `${s.id}_progreso`);
  // El aviso del día ES el marcador (GyroP, 9 dic. 2026: se editaba el del primer día, 6 días más arriba): desde aquí
  // se edita este, y el anterior queda con un aviso de que se mudó.
  const nuevo = (await ch.send({ content: textoMarcador(s, tabla, finDeSemana(s, d.timeZone), now, frase, false), allowedMentions: { parse: [] } })) as { id: string };
  const key = `pecados:marcador:${s.id}`;
  const raw = kvGet(d.db, key);
  const viejo = raw ? (JSON.parse(raw) as EstadoMarcador) : null;
  kvSet(d.db, key, JSON.stringify({ msgId: nuevo.id, channelId: ch.id, at: now, frase, n: viejo?.n ?? 0 } satisfies EstadoMarcador));
  if (viejo && viejo.msgId !== nuevo.id) {
    const msg = await mensajeDe(await canalDe(d, s.anfitrion, viejo.channelId), viejo.msgId).catch(() => null);
    await msg?.edit({ content: `${s.emoji} **Desafío de la ${s.nombre}** · la tabla al día está en el mensaje más reciente de este canal.`, allowedMentions: { parse: [] } }).catch(() => {});
  }
  d.log(`${s.emoji} Progreso de la ${s.nombre} publicado (es el marcador desde ahora)`);
}

/** Mensaje del cierre: la frase del anfitrión, el podio y los premios entregados. */
export function textoCierre(frase: string, s: SemanaPecado, tabla: Puesto[], premios: string[]): string {
  const podio = `${s.emoji} **${s.titulo}** · resultado final\n${lineasTabla(tabla, 3, UNIDAD[s.id] ?? "puntos")}`;
  const lista = premios.length ? `\n\n**Premios** (ya están en su colección y su monedero)\n${premios.join("\n")}` : "";
  return `${frase}\n\n${podio}${lista}`;
}

async function cierre(d: PecadosDeps, s: SemanaPecado, channelId: string): Promise<void> {
  const key = `pecados:cierre:${s.id}`;
  if (kvGet(d.db, key)) return;
  const tabla = tablaPecado(d.db, d.settings, s, d.timeZone);
  if (!tabla || !d.phrases.has("pecados", `${s.id}_cierre`)) return;
  kvSet(d.db, key, "1");
  const ganador = tabla[0];
  const ch = await canalDe(d, s.anfitrion, channelId);
  if (!ganador) {
    await ch.send({ content: `${s.emoji} La semana de la ${s.nombre} terminó sin nadie en la tabla. El título queda sin dueño.`, allowedMentions: { parse: [] } });
    return;
  }
  const unidad = UNIDAD[s.id] ?? "puntos";
  // Premios (GyroP, 25 nov. 2026): se entregan solos, una vez por Papu y semana.
  const premios: string[] = [];
  const resto: string[] = [];
  let restoPremio: string | null = null;
  tabla.slice(0, Math.max(d.settings.premios.top.hasta, d.settings.premios.puestos.length)).forEach((p, i) => {
    const pk = `pecados:premio:${s.id}:${p.userId}`;
    if (!d.premiar || kvGet(d.db, pk)) return;
    const que = d.premiar(p.userId, i + 1, s);
    kvSet(d.db, pk, String(i + 1));
    if (!que) return;
    if (i < 3) premios.push(`${MEDALLAS[i]} <@${p.userId}>: ${que}`);
    else (resto.push(`<@${p.userId}>`), (restoPremio = que));
  });
  if (resto.length) premios.push(`🎖️ Del 4.º al ${3 + resto.length}.º, ${restoPremio} cada uno: ${resto.join(", ")}`);
  const podio = tabla.slice(0, 3).map((p) => p.userId);
  await ch.send({
    content: textoCierre(d.phrases.pick("pecados", `${s.id}_cierre`, { papu: `<@${ganador.userId}>`, monedas: fmt(ganador.puntos), racha: fmt(ganador.puntos), puntos: fmt(ganador.puntos) }), s, tabla, premios),
    allowedMentions: { users: podio },
  });
  await d.report(`${s.emoji} Terminó la ${s.nombre}: ganó <@${ganador.userId}> con ${fmt(ganador.puntos)} ${unidad}. ${d.premiar ? `Premios entregados a ${Math.min(tabla.length, d.settings.premios.top.hasta)} Papus.` : `Falta entregarle el título «${s.titulo}».`}`).catch(() => {});
  d.log(`${s.emoji} Cierre de la ${s.nombre}: ${ganador.userId}`);
}

// ───────────────────────── marcador en vivo (GyroP, 25 nov. 2026) ─────────────────────────
// Un solo mensaje del anfitrión en #ranking que él mismo edita (cada hora desde el 4 dic. 2026, pedido de GyroP; antes
// una vez al día a las 12:00 y cada 2 h el último día; ver tocaActualizar): cuánto queda (hora de Discord, cada Papu la ve en su zona, con cuenta regresiva) y la
// tabla, sin pings. Al terminar la semana queda con el resultado final.

export const MARCADOR_CADA_MS = 3_600_000;

/**
 * ¿Toca editar el marcador? Cada hora, todos los días (GyroP, 4 dic. 2026: cuesta una consulta chica y una edición del
 * mismo mensaje, sin LLM ni notificaciones). Antes (25 nov.): una vez al día desde las 12:00 y cada 2 h el último día.
 */
export function tocaActualizar(_settings: PecadosSettings, _s: SemanaPecado, ultima: number, now: number, _timeZone: string): boolean {
  return now - ultima >= MARCADOR_CADA_MS;
}
const MARCADOR_TOP = 10;

interface EstadoMarcador {
  msgId: string;
  channelId: string;
  at: number;
  frase: string;
  final?: boolean;
  /** Ediciones hechas (para publicar también en `marcadorTambien` cada tantas). */
  n?: number;
}

/** Momento (ms) en que termina la semana: la medianoche (zona de la cuota) que sigue a su último día. */
export function finDeSemana(s: SemanaPecado, timeZone: string): number {
  return nextDayStart(new Date(Date.parse(`${s.fin}T12:00:00Z`)), timeZone);
}

export function textoMarcador(s: SemanaPecado, tabla: Puesto[], fin: number, now: number, frase: string, final: boolean): string {
  const t = Math.floor(fin / 1000);
  const unidad = UNIDAD[s.id] ?? "puntos";
  const cabeza = final
    ? `${s.emoji} **Desafío de la ${s.nombre}** · terminó el <t:${t}:F>. Resultado final:`
    : `${s.emoji} **Desafío de la ${s.nombre}** · termina el <t:${t}:F> (<t:${t}:R>)`;
  const pie = final ? "-# Marcador cerrado." : `-# Se actualiza cada hora · última vez: <t:${Math.floor(now / 1000)}:t>`;
  const meta = s.meta && !final ? `\n🎯 ${s.meta}` : "";
  return `${frase}\n\n${cabeza}${meta}\n${lineasTabla(tabla, MARCADOR_TOP, unidad)}\n\n${pie}`;
}

/** El marcador resumido para otro canal (#general): el top y dónde está la tabla completa. */
export function textoMarcadorCorto(s: SemanaPecado, tabla: Puesto[], fin: number, top: number, rankingId: string): string {
  const t = Math.floor(fin / 1000);
  return `${s.emoji} **Desafío de la ${s.nombre}** · termina <t:${t}:R>\n${lineasTabla(tabla, top, UNIDAD[s.id] ?? "puntos")}\n-# La tabla completa, en <#${rankingId}>.`;
}

/** Anuncio de inicio del pecado en la publicación del evento (#novedades): la meta, cuándo termina y los premios. */
export function textoInicio(settings: PecadosSettings, s: SemanaPecado, fin: number, rankingId: string): string {
  const t = Math.floor(fin / 1000);
  const p = settings.premios;
  const [uno, dos, tres] = p.puestos;
  const fmtM = (n?: number) => (n ?? 0).toLocaleString("es-CL");
  return [
    `${s.emoji} **¡Empieza la ${s.nombre}!**${s.personaje ? ` Presenta ${s.personaje}.` : ""}`,
    `🎯 ${s.meta}`,
    `⏳ Termina el <t:${t}:F> (<t:${t}:R>). La tabla, en <#${rankingId}>.`,
    `🏆 1.º: fondo y título «${s.titulo}» (Milenario), sobre legendario y ${fmtM(uno?.monedas)} Shaulitas · 2.º: título de su personaje (Mítica), sobre raro y ${fmtM(dos?.monedas)} · 3.º: sobre raro y ${fmtM(tres?.monedas)} · hasta el ${p.top.hasta}.º: ${fmtM(p.top.monedas)} Shaulitas.`,
  ].join("\n");
}

/** Una vez por pecado: el anfitrión lo anuncia en la publicación del evento (si no puede, Teto). */
async function anunciarInicio(d: PecadosDeps, s: SemanaPecado, fin: number, rankingId: string): Promise<void> {
  const key = `pecados:anuncio:${s.id}`;
  if (!s.meta || !d.settings.anuncioHilo || kvGet(d.db, key)) return;
  kvSet(d.db, key, "1");
  const msg = { content: textoInicio(d.settings, s, fin, rankingId), allowedMentions: { parse: [] } };
  try {
    await (await d.sendable(s.anfitrion, d.settings.anuncioHilo)).send(msg);
  } catch {
    // El anfitrión no puede escribir en el foro (permisos): lo publica Teto.
    await (await d.sendable("teto", d.settings.anuncioHilo)).send(msg);
  }
  d.log(`${s.emoji} Inicio de la ${s.nombre} anunciado`);
}

async function mensajeDe(ch: SendableChannels, id: string) {
  const msgs = (ch as unknown as { messages?: { fetch: (id: string) => Promise<{ edit: (o: object) => Promise<unknown> }> } }).messages;
  return msgs ? msgs.fetch(id).catch(() => null) : null;
}

/** Cada minuto: crea el marcador de la semana en curso, lo edita cada hora y lo cierra al terminar. */
export async function marcadorPecados(d: PecadosDeps, channelId: string, now = Date.now()): Promise<void> {
  const day = dayKey(new Date(now), d.timeZone);
  const cerrada = semanaTerminada(d.settings, day);
  if (cerrada) await tickMarcador(d, cerrada, channelId, now, true);
  const s = semanaDe(d.settings, day);
  if (s) await tickMarcador(d, s, channelId, now, false);
}

async function tickMarcador(d: PecadosDeps, s: SemanaPecado, channelId: string, now: number, final: boolean): Promise<void> {
  const key = `pecados:marcador:${s.id}`;
  const raw = kvGet(d.db, key);
  const e = raw ? (JSON.parse(raw) as EstadoMarcador) : null;
  if (final && (!e || e.final)) return;
  if (!final && e && !tocaActualizar(d.settings, s, e.at, now, d.timeZone)) return;
  const tabla = tablaPecado(d.db, d.settings, s, d.timeZone);
  if (!tabla) return;
  const fin = finDeSemana(s, d.timeZone);
  const ch = await canalDe(d, s.anfitrion, e?.channelId ?? channelId);
  const msg = e ? await mensajeDe(ch, e.msgId) : null;
  if (msg && e) {
    await msg.edit({ content: textoMarcador(s, tabla, fin, now, e.frase, final), allowedMentions: { parse: [] } });
    const n = (e.n ?? 0) + 1;
    kvSet(d.db, key, JSON.stringify({ ...e, at: now, final, n }));
    const otro = d.settings.marcadorTambien;
    const otroId = otro && !final && n % otro.cada === 0 ? d.canal?.(otro.canal) : null;
    if (otro && otroId) {
      const ch2 = await canalDe(d, s.anfitrion, otroId);
      await ch2.send({ content: textoMarcadorCorto(s, tabla, fin, d.settings.top, ch.id), allowedMentions: { parse: [] } }).catch((err) => d.log(`⚠️ Marcador de la ${s.nombre} en #${otro.canal}: ${String(err)}`));
    }
    return;
  }
  if (final) return; // se borró el mensaje: el cierre ya lo anuncia publicarPecados
  const frase = d.phrases.has("pecados", `${s.id}_progreso`) ? d.phrases.pick("pecados", `${s.id}_progreso`) : "";
  const nuevo = (await ch.send({ content: textoMarcador(s, tabla, fin, now, frase, false), allowedMentions: { parse: [] } })) as { id: string };
  kvSet(d.db, key, JSON.stringify({ msgId: nuevo.id, channelId, at: now, frase }));
  d.log(`${s.emoji} Marcador de la ${s.nombre} publicado`);
  // Pecado que empieza (no había marcador y es su primer día): se anuncia su meta en la publicación del evento.
  if (!e && dayKey(new Date(now), d.timeZone) === s.inicio) await anunciarInicio(d, s, fin, channelId).catch((err) => d.log(`⚠️ Anuncio de la ${s.nombre}: ${String(err)}`));
}

// ───────────────────────── perfil del anfitrión (GyroP, 25 nov. 2026) ─────────────────────────
// Mientras duren los perfiles (config/pecados.json -> perfiles: los 7 a la vez, salvo los días de pausa) cada anfitrión
// lleva foto, banner y biografía del evento (avatar/banner y content/perfiles-pecados.json); fuera, los de siempre (por
// defecto los navideños y content/perfiles.json).
// Estado en kv pecados:avatar:<id> = "puesto" | "devuelto". Si Discord falla (límite de cambios de avatar), reintenta
// 10 min después. La personalidad del evento la elige el prompt con conPersonaje (src/main.ts).

export const AVATAR_REINTENTO_MS = 10 * 60_000;

export interface Perfil {
  avatar: string;
  banner?: string;
  bio?: string;
}

export interface AvatarDeps {
  db: Db;
  settings: PecadosSettings;
  timeZone: string;
  /** Biografías: las del evento (content/perfiles-pecados.json) y las de siempre (content/perfiles.json). */
  bios: { evento: Record<string, string>; base: Record<string, string> };
  setPerfil: (bot: BotId, perfil: Perfil) => Promise<void>;
  log: (text: string) => void;
}

/** Perfil del anfitrión durante su semana ("puesto") o al terminar ("devuelto"). */
export function perfilDe(s: SemanaPecado, estado: "puesto" | "devuelto", bios: AvatarDeps["bios"], terminado = false): Perfil {
  if (estado === "puesto") return { avatar: s.avatar!, banner: s.banner, bio: bios.evento[s.anfitrion] };
  // En la pausa (Navidad), los navideños; terminado el evento (enero), los de siempre, sin traje de Santa.
  const dir = terminado ? "assets/bots" : "assets/bots/navidad";
  return {
    avatar: s.volver ?? `${dir}/${s.anfitrion}_avatar.png`,
    banner: s.banner ? (s.volverBanner ?? `${dir}/${s.anfitrion}_banner.png`) : undefined,
    bio: bios.evento[s.anfitrion] ? bios.base[s.anfitrion] : undefined,
  };
}

export async function perfilPecados(d: AvatarDeps, now = Date.now()): Promise<void> {
  const day = dayKey(new Date(now), d.timeZone);
  for (const s of d.settings.semanas) {
    if (!s.avatar) continue;
    const key = `pecados:avatar:${s.id}`;
    const estado = kvGet(d.db, key);
    // Antes de los perfiles no se toca; durante, el de evento (salvo los días de pausa); después, el de siempre.
    const quiere = day < d.settings.perfiles.desde ? null : perfilesActivos(d.settings, day) ? "puesto" : "devuelto";
    if (!quiere || estado === quiere) continue;
    const intento = Number(kvGet(d.db, `${key}:intento`) ?? 0);
    if (now - intento < AVATAR_REINTENTO_MS) continue;
    kvSet(d.db, `${key}:intento`, String(now));
    const perfil = perfilDe(s, quiere, d.bios, day > d.settings.perfiles.hasta);
    await d.setPerfil(s.anfitrion, perfil);
    kvSet(d.db, key, quiere);
    d.log(`${s.emoji} ${s.anfitrion}: perfil ${quiere === "puesto" ? `de la ${s.nombre}` : "de siempre"} (${perfil.avatar})`);
  }
}
