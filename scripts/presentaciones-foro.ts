// #✌️・presentaciones pasa a foro (pedido de GyroP, 4 dic. 2026): cada Papu abre su publicación y la charla queda dentro.
// Una sola vez: crea el foro con etiquetas, trae las 8 presentaciones del canal de texto (cada una la publica el
// Vocaloid del color de rol del Papu; Meito → Meiko), una publicación fija «📌 Plantillas» de Teto y archiva el canal
// viejo en 📦 Archivo como #✌️・presentaciones-antiguas (solo lectura, nada se borra). Las nuevas las publica cada Papu.
//   node --import tsx scripts/presentaciones-foro.ts           -> muestra qué haría
//   node --import tsx scripts/presentaciones-foro.ts --apply   -> lo hace
import { REST, Routes } from "discord.js";
import { loadConfig, loadDotEnv } from "../src/config";

loadDotEnv();
const config = loadConfig();
const APPLY = process.argv.includes("--apply");
const G = config.guildId;
const VIEJO = "1578497396151689288";
const HILO_PLANTILLAS = "1578523739782389831";
const ARCHIVO = "1570876822294626374";
const INICIO = "1560087367476580462";
/** @everyone en un canal archivado (igual que #✨・novedades-antiguas). */
const SOLO_LECTURA = "563327910545408";
const NOMBRE = "✌️・presentaciones";
const TEMA = "¡Bienvenido, Papu! Abre una publicación con tu nombre y preséntate: copia una plantilla de «📌 Plantillas» y comparte solo lo que quieras (nada es obligatorio). Para saludar a alguien, responde dentro de su publicación. La charla general va en #general.";
const ETIQUETAS = [
  { name: "Vocaloid", emoji_name: "🎤" },
  { name: "Juegos", emoji_name: "🎮" },
  { name: "Anime", emoji_name: "📺" },
  { name: "Arte", emoji_name: "🎨" },
  { name: "Música", emoji_name: "🎵" },
  { name: "Plantillas", emoji_name: "📌", moderated: true },
];
const tok = (b: string) => (config.tokens as Record<string, string | undefined>)[b]!;
const rest = (b: string) => new REST().setToken(tok(b));
const teto = rest("teto");

/** Presentaciones: mensaje(s) del canal viejo, título, Vocaloid por color de rol (Meito → Meiko) y etiquetas. */
const PRESENTACIONES = [
  { titulo: "Alien", bot: "meiko", ids: ["1578506586786373654", "1578506605819863171"], tags: ["Vocaloid", "Juegos", "Anime"] },
  { titulo: "Yeik", bot: "gumi", ids: ["1578512129437474888"], tags: ["Vocaloid"] },
  { titulo: "Nyrex", bot: "meiko", ids: ["1578515549237805249"], tags: ["Vocaloid", "Juegos"] },
  { titulo: "Juan", bot: "gumi", ids: ["1578517731328790759"], tags: ["Vocaloid", "Anime", "Música"] },
  { titulo: "Isabella", bot: "haku", ids: ["1578538380554145804", "1578538417803886624"], tags: ["Vocaloid"] },
  { titulo: "Castel", bot: "flower", ids: ["1578539624274337824"], tags: ["Vocaloid", "Anime", "Juegos"] },
  { titulo: "ManiC / Milito", bot: "teto", ids: ["1578542678445138024"], tags: ["Vocaloid", "Juegos", "Música"] },
  { titulo: "Axel", bot: "kaito", ids: ["1578546895679266947"], tags: [] },
];
/** Plantillas: las 2 fijadas del canal viejo y las del hilo que no se repiten. */
const PLANTILLAS = [
  { ch: VIEJO, id: "1578510442379083828" },
  { ch: VIEJO, id: "1578513307428593685" },
];

type Msg = { id: string; content: string; author: { id: string; username: string } };
const leer = async (ch: string, id: string) => (await teto.get(Routes.channelMessage(ch, id))) as Msg;
const hilo = ((await teto.get(Routes.channelMessages(HILO_PLANTILLAS), { query: new URLSearchParams({ limit: "10", after: "0" }) })) as Msg[]).reverse();
// Las 4 primeras del hilo son plantillas de Alien; la de «Presentación!» ya está fijada en el canal.
const delHilo = hilo.slice(0, 4).filter((m) => !m.content.includes("P̠r̠e̠s̠e̠n̠t̠a̠c̠i̠ó̠n̠"));

const posts: { titulo: string; bot: string; tags: string[]; content: string }[] = [];
for (const p of PRESENTACIONES) {
  const ms = await Promise.all(p.ids.map((id) => leer(VIEJO, id)));
  const papu = ms[0].author.id;
  const texto = ms.map((m) => m.content.replace(/^bu me robo esta plantilla\n/, "")).join("\n");
  const content = `✌️ **Te presento a <@${papu}>**\n-# Se presentó en el canal antiguo. ¡Dale la bienvenida aquí abajo!\n\n${texto}`;
  if (content.length > 2000) throw new Error(`${p.titulo}: ${content.length} caracteres`);
  posts.push({ ...p, content });
}
const plantillas = [...(await Promise.all(PLANTILLAS.map((x) => leer(x.ch, x.id)))), ...delHilo];
const autores = [...new Set(plantillas.map((m) => m.author.id))];
const intro = `📌 **Plantillas para presentarte**\nCopia la que más te guste, cambia los «here» por lo tuyo y abre tu publicación con **Nueva publicación**. Borra lo que no quieras contar: nada es obligatorio.\n-# Plantillas de ${autores.map((a) => `<@${a}>`).join(" y ")} 💜 · GIFs para decorar: <#${HILO_PLANTILLAS}>`;

console.log(`Foro #${NOMBRE} en 📢 Inicio, etiquetas: ${ETIQUETAS.map((e) => e.emoji_name + " " + e.name).join(", ")}`);
console.log(`📌 Plantillas (Teto, fijada): intro + ${plantillas.length} plantillas`);
for (const p of posts) console.log(`• «${p.titulo}» por ${p.bot} [${p.tags.join(", ")}] ${p.content.length} car.`);
console.log(`Canal viejo → #✌️・presentaciones-antiguas en 📦 Archivo, solo lectura`);
if (!APPLY) {
  console.log("\n--- muestra ---\n" + posts[2].content + "\n---\n" + intro);
  console.log("\n(vista previa: agrega --apply)");
  process.exit(0);
}

const viejo = (await teto.get(Routes.channel(VIEJO))) as { permission_overwrites: { id: string; type: number; allow: string; deny: string }[] };
const foro = (await teto.post(Routes.guildChannels(G), {
  body: {
    name: NOMBRE, type: 15, parent_id: INICIO, topic: TEMA,
    permission_overwrites: viejo.permission_overwrites,
    available_tags: ETIQUETAS, default_reaction_emoji: { emoji_name: "👋" }, default_forum_layout: 1, default_sort_order: 1,
  },
})) as { id: string; available_tags: { id: string; name: string }[] };
console.log("✔ foro", foro.id);
const tagId = (n: string) => foro.available_tags.find((t) => t.name === n)!.id;
const nada = { parse: [] as string[] };

for (const p of posts) {
  const t = (await rest(p.bot).post(Routes.threads(foro.id), {
    body: { name: p.titulo, applied_tags: p.tags.map(tagId), message: { content: p.content, allowed_mentions: nada } },
  })) as { id: string };
  console.log("✔", p.titulo, t.id);
}
const pt = (await teto.post(Routes.threads(foro.id), {
  body: { name: "📌 Plantillas para presentarte", applied_tags: [tagId("Plantillas")], message: { content: intro, allowed_mentions: nada } },
})) as { id: string };
for (const m of plantillas) await teto.post(Routes.channelMessages(pt.id), { body: { content: m.content, allowed_mentions: nada } });
await teto.patch(Routes.channel(pt.id), { body: { flags: 2 } });
console.log("✔ Plantillas fijada", pt.id);

await teto.patch(Routes.channel(VIEJO), {
  body: {
    name: "✌️・presentaciones-antiguas", parent_id: ARCHIVO,
    topic: `Las presentaciones de antes (hasta el 4 dic. 2026). Ahora cada Papu se presenta en el foro <#${foro.id}>.`,
    permission_overwrites: [...viejo.permission_overwrites.filter((o) => o.id !== G), { id: G, type: 0, allow: "0", deny: SOLO_LECTURA }],
  },
});
console.log("✔ canal viejo archivado");
