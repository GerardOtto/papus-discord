// Propuesta de fondos de la PRÓXIMA temporada (temporada 3; GyroP, 11 dic. 2026: «estos elementos y cosméticos serán
// para la siguiente temporada, no la actual»). Es una PROPUESTA: nombres, rarezas y qué entra los decide GyroP; nada de
// esto está en config/objetos.json. Lo dibuja `npm run temporada2 -- --t3` en assets/coleccion/fondos/t3.
//
// Todos los personajes salen de los marcos normalizados de los renders F2nd «método actual» (f2nd:<pj>/<pose>,
// assets/coleccion/f2nd, scripts/normalizar_f2nd.py): la cara mide lo mismo y queda a la misma altura en todos, así que
// en una tarjeta de grupo las cabezas quedan parejas (GyroP: «cuida el posicionamiento de los personajes en las
// tarjetas para que sea coherente y armónico entre ellos»).
//
// Fan supremo (GyroP, 11 dic. 2026): quien ya tiene la insignia se la queda; desde esta temporada, para conseguirla
// también hay que tener los objetos nuevos de la temporada.

import type { ArteT2, FondoT2 } from "./temporada2-catalogo";

/** Color de cada personaje (tarjetas de un solo personaje). */
const COLOR: Record<string, string> = {
  teto: "#E0383E", miku: "#39C5BB", luka: "#E285B2", neru: "#F6C744", rin: "#F5C542", len: "#F2D25C", kaito: "#3D6BFF",
  meiko: "#D9473D", haku: "#B8B8D0", gumi: "#7FCB4B", gakupo: "#8E5BD8", defoko: "#8A5CC7", momo: "#F4A0B8",
  tei: "#C9CED6", rukomoderna: "#5B8CFF", adachireimoderna: "#FF7A2F", lukafeedback: "#C77DFF",
};

function tono(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * f).toString(16).padStart(2, "0"));
  return `#${c.join("")}`;
}

/**
 * Escenarios detrás de los personajes (GyroP, 11 dic. 2026: «usa más fondos de escenario… escenarios de Project
 * Diva»): escenarios de los PV de Project DIVA Mega Mix+ fotografiados vacíos en Blender (Diva-a-Render
 * tools/_escenarios: la utilería del centro se esconde), guardados en assets/coleccion/fotos/escenarios. `y` es la
 * banda de la foto que se usa (0 arriba, 1 abajo).
 */
const DIVA = (archivo: string, cancion: string, y = 0.5, oscurecer = 0.22): NonNullable<FondoT2["foto"]> =>
  ({ fuente: `papus:assets/coleccion/fotos/escenarios/${archivo}.jpg`, y, oscurecer, credito: `Escenario de Project DIVA Mega Mix+ (${cancion})` });
const E = {
  resort: DIVA("verano-resort", "Summer Idol", 0.45, 0.12), resortMar: DIVA("verano-resort-mar", "Summer Idol", 0.55, 0.12),
  playa: DIVA("verano-playa", "Fire◎Flower", 0.5, 0.1), playaSol: DIVA("verano-playa-sol", "Fire◎Flower", 0.45, 0.1),
  yate: DIVA("verano-yate", "Fire◎Flower", 0.5, 0.12), palmeras: DIVA("verano-palmeras", "Fire◎Flower", 0.5, 0.12),
  cerezos: DIVA("cerezos-camino", "Sakura no Ame", 0.45, 0.15), cerezosEscuela: DIVA("cerezos-escuela", "Sakura no Ame", 0.45, 0.15),
  aulaSakura: DIVA("aula-sakura", "Sakura no Ame", 0.5, 0.18), azotea: DIVA("azotea", "Sakura no Ame", 0.45, 0.12),
  palacio: DIVA("palacio-dorado", "Tengaku", 0.5, 0.2), puebloNevado: DIVA("pueblo-nevado", "Snowman", 0.45, 0.2),
  jardinNevado: DIVA("jardin-nevado", "The Snow White Princess is...", 0.45, 0.2), estacion: DIVA("estacion", "Black Gold", 0.5, 0.25),
  bar: DIVA("bar-ciudad", "On The Rocks", 0.5, 0.15), aeropuerto: DIVA("aeropuerto", "Tricolore Airline", 0.45, 0.2),
  iglesia: DIVA("iglesia", "Continuing Dream", 0.5, 0.2), salon: DIVA("salon-baile", "Cendrillon", 0.5, 0.22),
  neon: DIVA("ciudad-neon", "Torinokocity", 0.5, 0.15), arcoiris: DIVA("cupula-arcoiris", "DYE", 0.5, 0.15),
  concierto: DIVA("sala-concierto", "Secret Police", 0.5, 0.18), teatro: DIVA("teatro", "Karakuri Pierrot", 0.5, 0.2),
  teatroCiudad: DIVA("teatro-ciudad", "Karakuri Pierrot", 0.5, 0.18), calle: DIVA("calle-comercial", "Pinky Swear", 0.45, 0.25),
  torii: DIVA("torii-cerezos", "Senbonzakura -F edition-", 0.5, 0.18), espacio: DIVA("espacio", "Tell Your World", 0.5, 0.1),
  cristal: DIVA("escenario-cristal", "Teo", 0.5, 0.25), escenario2d: DIVA("escenario-2d", "2D Dream Fever", 0.5, 0.2),
  bosque: DIVA("bosque", "Amatsu Kitsune", 0.5, 0.2), santuario: DIVA("santuario-luna", "Amatsu Kitsune", 0.45, 0.25),
  calleCorazon: DIVA("calle-corazon", "Miracle Paint", 0.5, 0.2), aula: DIVA("aula-clasica", "Monochrome∞Blue Sky", 0.5, 0.18),
  // Fotos del motor con licencia documentada (Wikimedia Commons).
  rosas: { fuente: "bg_dow_rosas", y: 0.45, oscurecer: 0.2, credito: "Arcos de rosas, Owen Memorial Rose Garden: Wikimedia Commons, CC BY 4.0 (Rick Obst)" },
  lago: { fuente: "bg_dow_lago", y: 0.5, oscurecer: 0.15, credito: "Niebla en Kakerdaja: Wikimedia Commons, CC BY-SA 3.0 (Abrget47j)" },
  lunaMar: { fuente: "bg_dow_luna_mar", y: 0.5, oscurecer: 0.1, credito: "Luna llena en las islas Andamán: Wikimedia Commons, CC BY 4.0 (Vyacheslav Argenberg)" },
  cieloNoche: { fuente: "bg_dow_cielo_noche", y: 0.4, oscurecer: 0.1, credito: "Cielo de noche: Wikimedia Commons, CC BY 3.0 (Ron Shawley)" },
} satisfies Record<string, NonNullable<FondoT2["foto"]>>;

/** Fondo de un solo personaje: su escenario (foto) y, si no trae, el degradado oscuro de su color. */
function solo(
  id: string, nombre: string, pj: string, pose: string, rareza: FondoT2["rareza"], efecto: string, descripcion: string, grupo: string,
  foto?: FondoT2["foto"], extra: Partial<FondoT2> = {},
): FondoT2 {
  const base = pj.replace(/(senbon|navidad|verano2?)$/, "");
  const c = COLOR[pj] ?? COLOR[base] ?? "#9A8CFF";
  return { id, nombre, rareza, efecto, colores: [tono(c, 0.14), tono(c, 0.42), c], pjs: [`f2nd:${pj}/${pose}`], descripcion, grupo, ...(foto ? { foto } : {}), ...extra };
}

// Primer plano (GyroP, 11 dic. 2026: «tarjetas de close-up, con los personajes no tan lejos y un poco más de zoom en
// sus rostros»): el mismo marco más grande (los de verano, UTAU y módulos de GUMI se guardan al doble
// para esto) y un poco más abajo.
const CERCA = (escala = 1.45, dx = 0, dy = 66): Partial<FondoT2> => ({ ajustes: [{ escala, dx, dy }] });

// ───────────────────────── El elenco en F2nd ─────────────────────────
const ELENCO: FondoT2[] = [
  solo("f2nd-teto-orgullosa", "Teto, la quimera", "teto", "orgullosa", "comun", "concierto", "Teto con las manos en la cintura: ¡la quimera de las baguettes!", "Elenco F2nd", E.teatroCiudad),
  solo("f2nd-teto-explicando", "Teto explica", "teto", "explicando", "rara", "monedas", "Teto te explica algo muy importante (que no lo es).", "Elenco F2nd", E.aula),
  solo("f2nd-miku-corazon", "Corazón de Miku", "miku", "corazon", "rara", "sakura", "Miku te hace un corazón bajo los cerezos.", "Elenco F2nd", E.cerezos),
  solo("f2nd-miku-explicando", "Miku de diva", "miku", "explicando", "comun", "concierto", "Miku presentando su próximo concierto.", "Elenco F2nd", E.concierto),
  solo("f2nd-luka-orgullosa", "Luka, la reina", "luka", "orgullosa", "rara", "estrellas", "Luka, segura de sí misma, en el salón de baile.", "Elenco F2nd", E.salon),
  solo("f2nd-luka-timida", "Luka tímida", "luka", "timida", "comun", "corazones", "Luka, por una vez, sonrojada.", "Elenco F2nd", E.rosas),
  solo("f2nd-neru-maldiciendo", "Neru maldice", "neru", "maldiciendo", "rara", "truenos", "Neru perdió el último tren.", "Elenco F2nd", E.estacion),
  solo("f2nd-neru-nerd", "Neru nerd", "neru", "nerd", "comun", "estrellas", "Neru con lentes: ahora sí sabe de lo que habla.", "Elenco F2nd", E.neon),
  solo("f2nd-rin-emocionada", "¡Rin!", "rin", "emocionada", "rara", "fuegos-artificiales", "Rin, saltando de emoción.", "Elenco F2nd", E.arcoiris),
  solo("f2nd-rin-saludando", "Rin saluda", "rin", "saludando", "comun", "sakura", "Rin te saluda desde la azotea.", "Elenco F2nd", E.azotea),
  solo("f2nd-len-orgullosa", "Len, el galán", "len", "orgullosa", "comun", "estrellas", "Len, convencido de que es irresistible.", "Elenco F2nd", E.bar),
  solo("f2nd-len-corazon", "Corazón de Len", "len", "corazon", "rara", "corazones", "Len te hace un corazón (no se lo cuentes a Tei).", "Elenco F2nd", E.calleCorazon),
  solo("f2nd-kaito-saludando", "Kaito saluda", "kaito", "saludando", "comun", "nieve", "Kaito, con su bufanda de siempre.", "Elenco F2nd", E.puebloNevado),
  solo("f2nd-kaito-nerd", "Kaito nerd", "kaito", "nerd", "rara", "monedas", "Kaito con lentes, calculando cuántos helados le alcanzan.", "Elenco F2nd", E.aeropuerto),
  solo("f2nd-meiko-orgullosa", "Meiko, la mayor", "meiko", "orgullosa", "comun", "fuego", "Meiko, la hermana mayor del elenco.", "Elenco F2nd", E.teatro),
  solo("f2nd-meiko-explicando", "Meiko explica", "meiko", "explicando", "rara", "concierto", "Meiko, con un micrófono imaginario.", "Elenco F2nd", E.cristal),
  solo("f2nd-haku-cansada", "Haku, cansada", "haku", "cansada", "comun", "estrellas", "Haku, como todos los lunes.", "Elenco F2nd", E.lunaMar),
  solo("f2nd-haku-corazon", "Corazón de Haku", "haku", "corazon", "rara", "sakura", "Haku, por una vez, contenta.", "Elenco F2nd", E.cerezosEscuela),
];

// ───────────────────────── Modelos UTAU y Gakupo 2.0 (módulos de Project DIVA) ─────────────────────────
const UTAU: FondoT2[] = [
  solo("f2nd-defoko-orgullosa", "Defoko", "defoko", "orgullosa", "comun", "estrellas", "Uta Utane, la voz por defecto de UTAU.", "Modelos UTAU", E.espacio),
  solo("f2nd-defoko-saludando", "Defoko saluda", "defoko", "saludando", "rara", "sakura", "Defoko, con su boina de UTAU.", "Modelos UTAU", E.aulaSakura),
  solo("f2nd-momo-picara", "Momo pícara", "momo", "picara", "comun", "corazones", "Momone Momo, con su delantal verde.", "Modelos UTAU", E.calle),
  solo("f2nd-momo-corazon", "Corazón de Momo", "momo", "corazon", "rara", "corazones", "Momo te hace un corazón.", "Modelos UTAU", E.lago),
  solo("f2nd-tei-picara", "Tei te guiña", "tei", "picara", "comun", "truenos", "Sukone Tei, con una sonrisa que da miedo.", "Modelos UTAU", E.santuario),
  solo("f2nd-tei-timida", "Tei tímida", "tei", "timida", "rara", "corazones", "Tei, soñando con su boda con Len.", "Modelos UTAU", E.iglesia),
  solo("f2nd-ruko-orgullosa", "Ruko moderna", "rukomoderna", "orgullosa", "comun", "truenos", "Yokune Ruko con su traje moderno.", "Modelos UTAU", E.neon),
  solo("f2nd-ruko-picara", "Ruko pícara", "rukomoderna", "picara", "rara", "estrellas", "Ruko, tramando algo.", "Modelos UTAU", E.cieloNoche),
  solo("f2nd-adachi-emocionada", "Adachi Rei salta", "adachireimoderna", "emocionada", "rara", "fuegos-artificiales", "Adachi Rei moderna, saltando de emoción.", "Modelos UTAU", E.escenario2d),
  solo("f2nd-adachi-saludando", "Adachi Rei moderna", "adachireimoderna", "saludando", "comun", "concierto", "Adachi Rei con su traje moderno.", "Modelos UTAU", E.cristal),
  // Más tarjetas y primeros planos de las chicas nuevas (GyroP, 11 dic. 2026: «al menos 2 tarjetas más por cada chica
  // nueva… y sus close-ups»): las poses del set de 8 que no se usaban.
  solo("f2nd-defoko-corazon", "Corazón de Defoko", "defoko", "corazon", "rara", "corazones", "Defoko te hace un corazón (con cara de nada).", "Modelos UTAU", E.calleCorazon, { ajustes: [{ dy: 22 }] }),
  solo("f2nd-defoko-picara", "Defoko pícara", "defoko", "picara", "comun", "estrellas", "Defoko, la voz por defecto, con algo en mente.", "Modelos UTAU", E.neon, { ajustes: [{ dy: 22 }] }),
  solo("f2nd-defoko-cerca", "Defoko de cerca", "defoko", "feliz", "epica", "sakura", "Defoko, muy de cerca.", "Modelos UTAU", E.aulaSakura, CERCA(1.45, 0, 88)),
  solo("f2nd-momo-saludando", "Momo saluda", "momo", "saludando", "comun", "sakura", "Momo, lista para atender la tienda.", "Modelos UTAU", E.cerezos, { ajustes: [{ dy: 22 }] }),
  solo("f2nd-momo-feliz", "¡Momo!", "momo", "feliz", "rara", "fuegos-artificiales", "Momo, feliz de verte.", "Modelos UTAU", E.arcoiris, { ajustes: [{ dy: 22 }] }),
  solo("f2nd-momo-cerca", "Momo de cerca", "momo", "picara", "epica", "corazones", "Momo, muy de cerca.", "Modelos UTAU", E.calle, CERCA(1.45, 0, 88)),
  solo("f2nd-tei-corazon", "El corazón de Tei", "tei", "corazon", "rara", "corazones", "Tei te hace un corazón… pero es para Len.", "Modelos UTAU", E.iglesia),
  solo("f2nd-tei-orgullosa", "Tei vigila", "tei", "orgullosa", "comun", "truenos", "Tei, segura de que Len será suyo.", "Modelos UTAU", E.estacion),
  solo("f2nd-tei-cerca", "Tei de cerca", "tei", "picara", "epica", "incendio", "Tei, demasiado de cerca.", "Modelos UTAU", E.santuario, CERCA(1.45, 0, 88)),
  solo("f2nd-ruko-saludando", "Ruko saluda", "rukomoderna", "saludando", "comun", "estrellas", "Ruko te saluda desde la ciudad.", "Modelos UTAU", E.aeropuerto),
  solo("f2nd-ruko-corazon", "Corazón de Ruko", "rukomoderna", "corazon", "rara", "corazones", "Ruko te hace un corazón.", "Modelos UTAU", E.calleCorazon),
  solo("f2nd-ruko-cerca", "Ruko de cerca", "rukomoderna", "feliz", "epica", "truenos", "Ruko, muy de cerca.", "Modelos UTAU", E.neon, CERCA(1.45, 0, 88)),
  solo("f2nd-adachi-orgullosa", "Adachi Rei orgullosa", "adachireimoderna", "orgullosa", "comun", "monedas", "Adachi Rei, la robot más segura de sí misma.", "Modelos UTAU", E.teatroCiudad),
  solo("f2nd-adachi-picara", "Adachi Rei pícara", "adachireimoderna", "picara", "rara", "estrellas", "Adachi Rei te guiña un ojo.", "Modelos UTAU", E.espacio),
  solo("f2nd-adachi-cerca", "Adachi Rei de cerca", "adachireimoderna", "feliz", "epica", "concierto", "Adachi Rei, muy de cerca.", "Modelos UTAU", E.cristal, CERCA(1.45, 0, 88)),
  solo("f2nd-gakupo-orgullosa", "Gakupo, el samurái", "gakupo", "orgullosa", "comun", "sakura", "Kamui Gakupo con su kimono morado, en el palacio.", "Modelos UTAU", E.palacio),
  solo("f2nd-gakupo-saludando", "Gakupo saluda", "gakupo", "saludando", "rara", "sakura", "Gakupo te saluda con elegancia.", "Modelos UTAU", E.torii),
];

// ───────────────────────── Los módulos de GUMI (Project Megpoid; elegidos por GyroP el 3 dic. 2026) ─────────────────────────
const GUMIS: FondoT2[] = [
  // Dos sin foto, con las escenas nuevas dibujadas enteras (escenario de concierto y cielo de fuegos artificiales).
  solo("gumi-v3-adult", "GUMI V3 Adult", "gumiv3adult", "modulo", "rara", "concierto", "GUMI con el traje de Megpoid V3 Adult.", "Módulos de GUMI", undefined, { colores: ["#120A04", "#3A2008", "#FF9A2F", "#FFD23F", "#7FCB4B"] }),
  solo("gumi-v3-power-sweet", "GUMI V3 Power/Sweet", "gumiv3powersweet", "modulo", "rara", "fuegos-artificiales", "GUMI con el traje de Megpoid V3 Power y Sweet.", "Módulos de GUMI", undefined, { colores: ["#05061A", "#1A1440", "#FFB347", "#7FCB4B", "#FF5F7A"] }),
  solo("gumi-v3-whisper", "GUMI V3 Whisper", "gumiv3whisper", "modulo", "rara", "nieve", "GUMI con el traje de Megpoid V3 Whisper.", "Módulos de GUMI", E.jardinNevado),
  solo("gumi-urban-comfort", "Urban Comfort", "gumiurban", "modulo", "rara", "monedas", "GUMI con ropa de calle.", "Módulos de GUMI", E.calle, CERCA(1.35, 0, 72)),
  solo("gumi-pale-charm", "Pale Charm", "gumipalecharm", "modulo", "epica", "estrellas", "GUMI con el módulo Pale Charm.", "Módulos de GUMI", E.lago, { colores: ["#0E1410", "#2C4A34", "#B8E6C2"], ...CERCA(1.35, 0, 72) }),
  solo("gumi-drunkard", "Unaware Drunkard", "gumidrunkard", "modulo", "epica", "incendio", "GUMI con el qipao de Unaware Drunkard.", "Módulos de GUMI", E.palacio, { colores: ["#FF4A4A", "#FF9F1C", "#FFE14D"] }),
  solo("gumi-drunkard-alt", "Unaware Drunkard (alt.)", "gumidrunkardalt", "modulo", "epica", "truenos", "La versión alternativa de Unaware Drunkard.", "Módulos de GUMI", E.santuario, { colores: ["#100606", "#3A0C14", "#D9304A"] }),
  solo("gumi-ai-saludo", "AI Megpoid", "gumiai", "decidida", "rara", "monedas", "GUMI con el traje de AI Megpoid.", "Módulos de GUMI", E.aeropuerto),
  solo("gumi-ai-guino", "AI Megpoid coqueta", "gumiai", "coqueta", "epica", "corazones", "AI Megpoid te guiña un ojo.", "Módulos de GUMI", E.cerezos, { colores: ["#1A1004", "#5A3A08", "#FF9F1C"], ...CERCA(1.35, 0, 96) }),
  solo("gumi-ai-sv", "AI Megpoid SV", "gumiaisv", "guino_alegre", "epica", "estrellas", "GUMI con el traje de AI Megpoid SV.", "Módulos de GUMI", E.arcoiris, { colores: ["#0A1214", "#1E4048", "#7FE0F0"], ...CERCA(1.35, 0, 72) }),
  // Más poses de los módulos (las 9 del set de AI Megpoid SV) y sus primeros planos (11 dic. 2026).
  solo("gumi-urban-saludando", "Urban Comfort saluda", "gumiurban", "saludando", "comun", "monedas", "GUMI con ropa de calle, saltando de alegría.", "Módulos de GUMI", E.azotea),
  solo("gumi-urban-coqueta", "Urban Comfort coqueta", "gumiurban", "coqueta", "rara", "corazones", "GUMI con ropa de calle te guiña un ojo.", "Módulos de GUMI", E.calleCorazon),
  solo("gumi-urban-cerca", "Urban Comfort de cerca", "gumiurban", "contenta", "epica", "sakura", "GUMI con ropa de calle, muy de cerca.", "Módulos de GUMI", E.cerezos, CERCA(1.35, 0, 72)),
  solo("gumi-pale-orgullosa", "Pale Charm orgullosa", "gumipalecharm", "orgullosa", "rara", "estrellas", "GUMI con Pale Charm, segura de sí misma.", "Módulos de GUMI", E.iglesia, { colores: ["#0E1410", "#2C4A34", "#B8E6C2"] }),
  solo("gumi-pale-picara", "Pale Charm pícara", "gumipalecharm", "picara", "comun", "nieve", "GUMI con Pale Charm, de un salto.", "Módulos de GUMI", E.jardinNevado),
  solo("gumi-pale-cerca", "Pale Charm de cerca", "gumipalecharm", "sonrojada", "epica", "estrellas", "GUMI con Pale Charm, muy de cerca.", "Módulos de GUMI", E.lago, { colores: ["#0E1410", "#2C4A34", "#B8E6C2"], ...CERCA(1.35, 0, 72) }),
  solo("gumi-drunkard-coqueta", "Unaware Drunkard coqueta", "gumidrunkard", "coqueta", "rara", "corazones", "GUMI con el qipao te hace un corazón.", "Módulos de GUMI", E.bar, { colores: ["#FF4A4A", "#FF9F1C", "#FFE14D"] }),
  solo("gumi-drunkard-confiada", "Unaware Drunkard confiada", "gumidrunkard", "confiada", "comun", "fuego", "GUMI con el qipao, lista para el escenario.", "Módulos de GUMI", E.teatro),
  solo("gumi-drunkard-cerca", "Unaware Drunkard de cerca", "gumidrunkard", "guino_alegre", "epica", "incendio", "GUMI con el qipao, muy de cerca.", "Módulos de GUMI", E.palacio, { colores: ["#FF4A4A", "#FF9F1C", "#FFE14D"], ...CERCA(1.35, 0, 72) }),
  { id: "gumi-trio-megpoid", nombre: "Tres GUMIs", rareza: "legendaria", efecto: "concierto", colores: ["#0E1408", "#2E5A1C", "#7FCB4B", "#FF9F1C", "#7FE0F0"],
    pjs: ["f2nd:gumiai/sonrojada", "f2nd:gumi/guino", "f2nd:gumiaisv/contenta"], descripcion: "GUMI clásica, AI Megpoid y AI Megpoid SV, juntas en el escenario.", grupo: "Módulos de GUMI", foto: E.cristal },
];

// ───────────────────────── Senbonzakura ─────────────────────────
const SENBON: FondoT2[] = [
  solo("senbon-teto", "Teto Senbonzakura", "tetosenbon", "orgullosa", "rara", "sakura", "Teto con el uniforme de Senbonzakura.", "Senbonzakura", E.torii),
  solo("senbon-miku", "Miku Senbonzakura", "mikusenbon", "saludando", "rara", "sakura", "Miku con su gorra militar de Senbonzakura.", "Senbonzakura", E.cerezos),
  solo("senbon-luka", "Luka Senbonzakura", "lukasenbon", "orgullosa", "rara", "sakura", "Luka con el kimono de Senbonzakura, en el palacio.", "Senbonzakura", E.palacio),
  solo("senbon-kaito", "Kaito Senbonzakura", "kaitosenbon", "saludando", "rara", "pueblo", "Kaito con el uniforme de Senbonzakura.", "Senbonzakura", E.calle),
  solo("senbon-len", "Len Senbonzakura", "lensenbon", "orgullosa", "rara", "sakura", "Len con su gorra de Senbonzakura.", "Senbonzakura", E.santuario),
  solo("senbon-rin", "Rin Senbonzakura", "rinsenbon", "saludando", "rara", "nieve", "Rin con el abrigo de Senbonzakura.", "Senbonzakura", E.jardinNevado),
  { id: "senbon-miku-teto", nombre: "Mil cerezos", rareza: "epica", efecto: "sakura", colores: ["#14060C", "#4A1426", "#FF8AB0"],
    pjs: ["f2nd:mikusenbon/orgullosa", "f2nd:tetosenbon/saludando"], descripcion: "Miku y Teto con los uniformes de Senbonzakura.", grupo: "Senbonzakura", foto: E.torii },
  { id: "senbon-gemelos", nombre: "Gemelos de Senbonzakura", rareza: "epica", efecto: "sakura", colores: ["#100C06", "#3A2A14", "#F5C542"],
    pjs: ["f2nd:lensenbon/orgullosa", "f2nd:rinsenbon/saludando"], descripcion: "Rin y Len con los trajes de Senbonzakura.", grupo: "Senbonzakura", foto: E.cerezosEscuela },
  { id: "senbon-todos", nombre: "Senbonzakura", rareza: "legendaria", efecto: "sakura", colores: ["#14060C", "#4A1426", "#FF8AB0", "#3D6BFF"],
    pjs: ["f2nd:mikusenbon/saludando", "f2nd:kaitosenbon/orgullosa", "f2nd:lukasenbon/saludando"], descripcion: "Miku, Kaito y Luka entre mil cerezos.", grupo: "Senbonzakura", foto: E.palacio },
  // GyroP, 11 dic. 2026: «una tarjeta mítica con todo el elenco en Senbonzakura». Miku al centro (es su canción).
  { id: "senbon-elenco", nombre: "Senbonzakura: todo el elenco", rareza: "mitica", efecto: "sakura", colores: ["#14060C", "#4A1426", "#FF8AB0", "#F5C542", "#3D6BFF"],
    pjs: ["f2nd:mikusenbon/saludando", "f2nd:tetosenbon/orgullosa", "f2nd:lukasenbon/orgullosa", "f2nd:lensenbon/orgullosa", "f2nd:rinsenbon/saludando",
      "f2nd:kaitosenbon/saludando", "f2nd:meikosenbon/orgullosa"],
    descripcion: "Miku, Teto, Luka, Len, Rin, Kaito y Meiko con los trajes de Senbonzakura, bajo el torii.", grupo: "Senbonzakura", zona: [440, 1000], foto: E.torii,
    // Foto de grupo: Miku, Teto y Luka adelante; Len, Rin, Kaito y Meiko atrás, más chicos y más arriba (siete en fila no
    // caben a la derecha del texto). dx lleva a cada uno de su casilla a su lugar.
    ajustes: [{ dx: 56, dy: 81, escala: 0.92 }, { dx: 116, dy: 85, escala: 0.87 }, { dx: 52, dy: 85, escala: 0.87 },
      { dx: -44, dy: -16, escala: 0.71 }, { dx: 374, dy: -14, escala: 0.71 }, { dx: -222, dy: -19, escala: 0.71 }, { dx: 178, dy: -16, escala: 0.71 }] },
];

// ───────────────────────── Luka Feedback ─────────────────────────
const FEEDBACK: FondoT2[] = [
  solo("feedback-luka-orgullosa", "Luka Feedback", "lukafeedback", "orgullosa", "epica", "truenos", "Luka con el módulo Feedback.", "Luka Feedback", E.concierto),
  solo("feedback-luka-explicando", "Feedback en vivo", "lukafeedback", "explicando", "rara", "concierto", "Luka Feedback, en pleno concierto.", "Luka Feedback", E.cristal),
];

// ───────────────────────── Dúos y tríos (caras a la misma altura) ─────────────────────────
const GRUPOS: FondoT2[] = [
  { id: "duo-kagamine", nombre: "Los Kagamine", rareza: "epica", efecto: "fuegos-artificiales", colores: ["#141004", "#4A3A0C", "#F5C542", "#FFD23F", "#5FD3FF"],
    pjs: ["f2nd:rin/saludando", "f2nd:len/orgullosa"], descripcion: "Rin y Len, espalda con espalda.", grupo: "Dúos y tríos", foto: E.arcoiris },
  { id: "duo-miku-luka", nombre: "Miku y Luka", rareza: "epica", efecto: "estrellas", colores: ["#06121A", "#1E3A4A", "#39C5BB", "#E285B2"],
    pjs: ["f2nd:luka/orgullosa", "f2nd:miku/corazon"], descripcion: "Las dos divas de Crypton en el salón de baile (Miku, más bajita, detrás).", grupo: "Dúos y tríos",
    ajustes: [{ dx: 40 }, { dx: -55 }], foto: E.salon },
  { id: "duo-kaito-meiko", nombre: "Los mayores", rareza: "epica", efecto: "estrellas", colores: ["#140A06", "#4A1E14", "#D9473D", "#3D6BFF"],
    pjs: ["f2nd:meiko/orgullosa", "f2nd:kaito/saludando"], descripcion: "Meiko y Kaito, los primeros de la familia, de noche en el bar.", grupo: "Dúos y tríos", foto: E.bar },
  { id: "duo-haku-neru", nombre: "Haku y Neru", rareza: "epica", efecto: "truenos", colores: ["#100E06", "#3A3214", "#F6C744", "#B8B8D0"],
    pjs: ["f2nd:neru/maldiciendo", "f2nd:haku/cansada"], descripcion: "Las dos derivadas más gruñonas, esperando el tren.", grupo: "Dúos y tríos", foto: E.estacion },
  { id: "duo-tei-len", nombre: "Tei acecha", rareza: "epica", efecto: "corazones", colores: ["#14060A", "#4A1424", "#FF4A6A"],
    pjs: ["f2nd:len/corazon", "f2nd:tei/picara"], descripcion: "Len, sin saber quién está detrás (ni que ella ya reservó la iglesia).", grupo: "Dúos y tríos", foto: E.iglesia },
  { id: "duo-gumi-gakupo", nombre: "INTERNET Co.", rareza: "epica", efecto: "sakura", colores: ["#0C0A26", "#2E1E50", "#7FCB4B", "#8E5BD8"],
    pjs: ["f2nd:gakupo/orgullosa", "f2nd:gumi/confiada"], descripcion: "Gakupo y Gumi, de la misma casa (Gumi, más bajita, detrás).", grupo: "Dúos y tríos",
    ajustes: [{ dx: 40 }, { dx: -55 }], foto: E.palacio },
  { id: "duo-ruko-adachi", nombre: "Ruko y Rei", rareza: "epica", efecto: "truenos", colores: ["#0A0E1A", "#1E2E5A", "#5B8CFF", "#FF7A2F"],
    pjs: ["f2nd:rukomoderna/orgullosa", "f2nd:adachireimoderna/saludando"], descripcion: "Ruko y Adachi Rei con sus trajes modernos.", grupo: "Dúos y tríos", foto: E.neon },
  { id: "trio-utau", nombre: "Las UTAU", rareza: "legendaria", efecto: "concierto", colores: ["#0E0A1A", "#2E1E4A", "#E0383E", "#8A5CC7", "#F4A0B8"],
    pjs: ["f2nd:teto/orgullosa", "f2nd:defoko/saludando", "f2nd:momo/picara"], descripcion: "Teto, Defoko y Momo: las tres UTAU originales, en el teatro.", grupo: "Dúos y tríos", foto: E.teatro },
  { id: "trio-crypton", nombre: "Crypton", rareza: "legendaria", efecto: "concierto", colores: ["#06121A", "#1E3A4A", "#39C5BB", "#F5C542", "#E285B2"],
    pjs: ["f2nd:miku/explicando", "f2nd:rin/emocionada", "f2nd:luka/timida"], descripcion: "Miku, Rin y Luka, en concierto.", grupo: "Dúos y tríos", foto: E.concierto },
  { id: "trio-papus", nombre: "Las de la casa", rareza: "legendaria", efecto: "monedas", colores: ["#14060A", "#4A1424", "#E0383E", "#39C5BB", "#F6C744"],
    pjs: ["f2nd:teto/explicando", "f2nd:miku/corazon", "f2nd:neru/nerd"], descripcion: "Teto, Miku y Neru, las que mandan en Tetociencia (hoy dan la clase).", grupo: "Dúos y tríos", foto: E.aula },
  { id: "elenco-completo", nombre: "Todo el elenco", rareza: "mitica", efecto: "luces-navidad", colores: ["#E0383E", "#39C5BB", "#E285B2", "#F6C744", "#3D6BFF"],
    pjs: ["f2nd:teto/orgullosa", "f2nd:miku/saludando", "f2nd:luka/orgullosa", "f2nd:kaito/saludando", "f2nd:neru/orgullosa"],
    descripcion: "Teto, Miku, Luka, Kaito y Neru, juntos.", grupo: "Dúos y tríos", zona: [440, 995] },
];

/** Las poses «explicando» van reflejadas (GyroP, 11 dic. 2026): así miran hacia los datos de la tarjeta. */
function reflejarExplicando(f: FondoT2): FondoT2 {
  if (!f.pjs.some((r) => r.endsWith("/explicando"))) return f;
  const ajustes = f.pjs.map((r, i) => (r.endsWith("/explicando") ? { ...(f.ajustes?.[i] ?? {}), espejo: true } : f.ajustes?.[i]));
  return { ...f, ajustes };
}

// Invitados (11 dic. 2026). GyroP: «un fondo mítico de Abo diciendo Gyaru! sería chistoso». Foto del peluche oficial
// (PNG transparente que mandó GyroP, assets/peleas/fuentes/abo-cuerpo.png); la escena «gyaru» lo hace girar.
const INVITADOS: FondoT2[] = [
  { id: "abo-gyaru", nombre: "¡Gyaru!", rareza: "mitica", efecto: "gyaru", colores: ["#183A78", "#3F86C0", "#5FE3F0", "#FF7AC0"],
    pjs: ["peleas:abo-cuerpo"], zona: [600, 860], ajustes: [{ escala: 0.7, dy: 22 }], grupo: "Invitados",
    descripcion: "Abo, el peluche de Ado, gira y gira (#giragira) y solo dice «¡Gyaru!». Atrás flotan palabrADOs." },
];

export const FONDOS_T3: FondoT2[] = [...ELENCO, ...UTAU, ...GUMIS, ...SENBON, ...FEEDBACK, ...GRUPOS, ...INVITADOS].map(reflejarExplicando);

// ───────────────────────── Temporada de verano (trajes de baño) ─────────────────────────
// GyroP, 11 dic. 2026: «extrae los módulos de traje de baño de F2nd e haz fondos de verano/playa/vacaciones, como
// temporada de verano». Módulos スイムウェア de Project DIVA con cabeza, manos y pelo F2nd (Diva-a-Render
// tools/_verano; marcos <pj>verano y <pj>verano2 en assets/coleccion/f2nd). El público va desde los 14 años: para los
// que se ven más chicos se usan los trajes más tapados (Rin con el tankini T, Len también con el traje de neopreno WS) y
// quedan fuera el traje escolar de Miku y el speedo de Kaito.
const V = "Verano";

// Segunda tanda (GyroP, 11 dic. 2026: «poca variedad… poco uso de objetos (una Luka con su Atún gigante), más
// sombreros y accesorios de cabeza… close-up»; «usa poses de pie»): objetos de mano del Visor Diva de Proyecto1,
// accesorios de cabeza de Project DIVA y poses del método actual (Diva-a-Render tools/_verano/lista_extra.json).
const VERANO: FondoT2[] = [
  // Los de la primera tanda que quedan (una pose distinta por personaje).
  solo("verano-miku-b", "Miku en el yate", "mikuverano2", "corazon", "rara", "playa", "Miku con el traje de baño B, de paseo en yate.", V, E.yate),
  solo("verano-teto", "Teto tropical", "tetoverano", "orgullosa", "rara", "playa", "Teto con su flor de hibisco.", V, E.palmeras),
  solo("verano-rin", "Rin en la piscina", "rinverano2", "saludando", "comun", "playa", "Rin con el traje de baño T.", V, E.resort),
  solo("verano-len", "Len en la playa", "lenverano", "orgullosa", "comun", "playa", "Len, listo para tirarse al agua.", V, E.palmeras),
  solo("verano-meiko", "Meiko al sol", "meikoverano", "orgullosa", "comun", "playa", "Meiko con su traje de baño rojo.", V, E.playaSol),
  solo("verano-kaito", "Kaito y su bufanda", "kaitoverano", "saludando", "comun", "playa", "Kaito en traje de baño… y con bufanda.", V, E.playa),
  solo("verano-neru", "Neru en la piscina", "neruverano", "corazon", "comun", "playa", "Neru, de buen humor por una vez, en la piscina.", V, E.resort),
  solo("verano-haku", "Haku de vacaciones", "hakuverano", "timida", "comun", "playa", "Haku, por fin descansando.", V, E.resortMar, { ajustes: [{ dy: 44 }] }),
  // Con objetos.
  solo("verano-luka-atun", "Luka y el atún gigante", "lukaverano2", "atun_saludando", "epica", "playa", "Luka pescó el atún más grande de la playa.", V, E.yate),
  solo("verano-luka-atun-lentes", "Luka, reina del muelle", "lukaverano", "atun_orgullosa", "legendaria", "estrellas", "Luka con lentes de sol y su atún: nadie le discute.", V, E.lunaMar),
  solo("verano-teto-chef", "Chef Teto", "tetoverano", "baguette_feliz", "epica", "monedas", "Teto con gorro de chef y una baguette recién horneada.", V, E.palmeras),
  solo("verano-teto-dango", "Picnic de Teto", "tetoverano", "dango_sorprendida", "rara", "playa", "Teto, con pollitos en la cabeza, y su brocheta de dango.", V, E.playa, { ajustes: [{ dy: 16 }] }),
  solo("verano-teto-leche", "¡Leche fría!", "tetoverano", "leche_gritando", "comun", "playa", "Teto con antiparras, gritando por un vaso de leche.", V, E.resort),
  solo("verano-miku-puerro", "Miku y su puerro", "mikuverano", "puerro_picara", "rara", "playa", "Miku con su sombrero de verano y un puerro, claro.", V, E.playaSol),
  solo("verano-miku-helado", "Miku y su helado", "mikuverano2", "helado_feliz", "rara", "playa", "Miku con lentes de sol y un helado que no piensa compartir.", V, E.resortMar),
  solo("verano-kaito-helado", "Kaito y su helado", "kaitoverano", "helado_saludando", "rara", "playa", "Kaito con lentes de sol: el helado es suyo.", V, E.playa),
  solo("verano-rin-caramelo", "Rin y su caramelo", "rinverano2", "caramelo_feliz", "rara", "corazones", "Rin con orejas de gato y un caramelo gigante.", V, E.arcoiris),
  solo("verano-rin-pollitos", "Rin y los pollitos", "rinverano2", "bebida_avergonzada", "comun", "playa", "Rin, con pollitos en la cabeza y algo frío para tomar.", V, E.resort, { ajustes: [{ dy: 16 }] }),
  solo("verano-len-manzana", "Len y su manzana", "lenverano2", "manzana_neutral", "comun", "playa", "Len con antiparras y una manzana para después de nadar.", V, E.yate),
  solo("verano-len-bebida", "Len refrescándose", "lenverano", "bebida_provocando", "rara", "playa", "Len brinda con lentes rojos de sol.", V, E.palmeras),
  solo("verano-meiko-abanico", "Meiko y su abanico", "meikoverano", "abanico_saludando", "rara", "fuego", "Meiko con lentes rojos y un abanico contra el calor.", V, E.playaSol),
  solo("verano-neru-telefono", "Neru, siempre conectada", "neruverano", "telefono_feliz", "rara", "monedas", "Neru con orejas de perro y el celular en la mano, hasta en la playa.", V, E.neon),
  solo("verano-neru-bebida", "Neru se refresca", "neruverano", "bebida_neutral", "comun", "playa", "Neru con lentes de sol y algo frío para tomar.", V, E.resortMar),
  solo("verano-haku-telefono", "Haku al teléfono", "hakuverano", "telefono_saludando", "comun", "playa", "Haku con orejas de gato, contestando el celular.", V, E.resort, { ajustes: [{ dy: 44 }] }),
  solo("verano-luka-abanico", "Luka y su abanico", "lukaverano", "abanico_picara", "rara", "estrellas", "Luka con una mini chistera y un abanico para el calor.", V, E.salon),
  // Accesorios de cabeza.
  solo("verano-miku-sombrero", "Recuerdo de verano", "mikuverano", "sombrero_saludando", "comun", "playa", "Miku con el sombrero de Summer Memory.", V, E.playa),
  solo("verano-miku-bigote", "Miku de incógnito", "mikuverano2", "bigote_feliz", "rara", "corazones", "Miku con lentes y bigote: nadie la va a reconocer.", V, E.calle),
  solo("verano-kaito-corona", "El rey del verano", "kaitoverano", "corona_orgullosa", "epica", "monedas", "Kaito con corona de oro, rey de la playa.", V, E.palacio),
  solo("verano-meiko-corona", "Reina Meiko", "meikoverano2", "corona_picara", "epica", "estrellas", "Meiko con corona de platino.", V, E.palacio, { ajustes: [{ dy: 16 }] }),
  solo("verano-rin-conejo", "Rin conejita", "rinverano2", "conejo_saludando", "comun", "corazones", "Rin con orejas de conejo.", V, E.resort),
  solo("verano-len-gato", "Len gatito", "lenverano2", "gato_sorprendida2", "comun", "corazones", "Len con orejas de gato (se las puso Rin).", V, E.yate),
  solo("verano-haku-halo", "Haku angelical", "hakuverano", "halo_neutral", "rara", "estrellas", "Haku con aureola: por una vez, se portó bien.", V, E.cieloNoche),
  // Primeros planos.
  solo("verano-cerca-luka", "Luka de cerca", "lukaverano2", "atun_saludando", "epica", "playa", "Luka y su atún, muy de cerca.", V, E.yate, CERCA()),
  solo("verano-cerca-teto", "Teto de cerca", "tetoverano", "baguette_feliz", "epica", "monedas", "La chef Teto, muy de cerca.", V, E.palmeras, CERCA()),
  solo("verano-cerca-miku", "Miku de cerca", "mikuverano", "sombrero_saludando", "rara", "playa", "Miku con su sombrero de verano, muy de cerca.", V, E.playaSol, CERCA()),
  solo("verano-cerca-rin", "Rin de cerca", "rinverano2", "caramelo_feliz", "rara", "corazones", "Rin y su caramelo, muy de cerca.", V, E.arcoiris, CERCA()),
  solo("verano-cerca-kaito", "Kaito de cerca", "kaitoverano", "helado_saludando", "rara", "playa", "Kaito y su helado, muy de cerca.", V, E.playa, CERCA()),
  solo("verano-cerca-neru", "Neru de cerca", "neruverano", "telefono_feliz", "rara", "monedas", "Neru y su celular, muy de cerca.", V, E.neon, CERCA()),
  solo("verano-cerca-len", "Len de cerca", "lenverano", "bebida_provocando", "rara", "playa", "Len con lentes rojos, muy de cerca.", V, E.palmeras, CERCA()),
  solo("verano-cerca-haku", "Haku de cerca", "hakuverano", "halo_neutral", "epica", "estrellas", "Haku con aureola, muy de cerca.", V, E.cieloNoche, CERCA()),
  // De a varios.
  { id: "verano-festival", nombre: "Festival de verano", rareza: "epica", efecto: "fuegos-artificiales", colores: ["#05061A", "#1A1440", "#F5C542", "#5FD3FF", "#FF5F7A"],
    pjs: ["f2nd:rinverano2/conejo_saludando", "f2nd:lenverano2/gato_sorprendida2"], descripcion: "Rin y Len, con orejas, viendo los fuegos artificiales.", grupo: V },
  { id: "verano-miku-luka", nombre: "Miku y Luka en la piscina", rareza: "epica", efecto: "playa", colores: ["#1E6FD9", "#7FD6F5"],
    pjs: ["f2nd:lukaverano2/atun_saludando", "f2nd:mikuverano/puerro_picara"], descripcion: "Las dos divas de vacaciones: una con su atún, la otra con su puerro.", grupo: V,
    ajustes: [{ dx: 30 }, { dx: 30 }], foto: E.resort },
  { id: "verano-noche", nombre: "Noche de verano", rareza: "epica", efecto: "estrellas", colores: ["#04061C", "#1C2A5A", "#FFE9A8"],
    pjs: ["f2nd:meikoverano/abanico_saludando", "f2nd:hakuverano/halo_neutral"], descripcion: "Meiko con su abanico y Haku con aureola, en la playa bajo la luna.", grupo: V, foto: E.lunaMar },
  { id: "verano-heladeria", nombre: "La heladería", rareza: "legendaria", efecto: "playa", colores: ["#1E6FD9", "#7FD6F5"],
    pjs: ["f2nd:kaitoverano/helado_saludando", "f2nd:mikuverano2/helado_feliz"], descripcion: "Kaito y Miku, cada uno con su helado (y lentes de sol).", grupo: V, foto: E.playaSol },
  { id: "verano-vacaciones", nombre: "Vacaciones", rareza: "legendaria", efecto: "playa", colores: ["#1E6FD9", "#7FD6F5"],
    pjs: ["f2nd:tetoverano/baguette_feliz", "f2nd:neruverano/telefono_feliz", "f2nd:mikuverano2/corazon"], descripcion: "Teto, Neru y Miku: las de la casa, de vacaciones.", grupo: V, foto: E.playaSol },
  { id: "verano-realeza", nombre: "Realeza de playa", rareza: "legendaria", efecto: "monedas", colores: ["#2A1A05", "#6A4A10", "#F5C542"],
    pjs: ["f2nd:kaitoverano/corona_orgullosa", "f2nd:meikoverano2/corona_picara"], descripcion: "Kaito y Meiko, coronados reyes del verano.", grupo: V, foto: E.palacio },
  { id: "verano-elenco", nombre: "Verano en Tetociencia", rareza: "mitica", efecto: "playa", colores: ["#1E6FD9", "#7FD6F5"],
    pjs: ["f2nd:tetoverano/baguette_feliz", "f2nd:mikuverano/sombrero_saludando", "f2nd:lukaverano2/atun_saludando", "f2nd:kaitoverano/helado_saludando", "f2nd:rinverano2/caramelo_feliz"],
    descripcion: "Teto, Miku, Luka, Kaito y Rin, cada uno con lo suyo, en el resort.", grupo: V, zona: [440, 995], foto: E.resortMar },
];

export const FONDOS_VERANO: FondoT2[] = VERANO;

// ───────────────────────── arte propio (bordes y barras de XP) ─────────────────────────
// Propuesta (GyroP, 11 dic. 2026: «diseñar el resto de accesorios que vayan acorde a las tarjetas diseñadas en su
// temática, estética y estilo… primero con los bordes de las tarjetas y las barras de experiencia»). Dibujados con
// código en src/coins/arte-t3.ts, sin renders. `fondo` es la tarjeta de la temporada sobre la que se muestra.

export interface ArteT3 extends ArteT2 {
  temporada: "t3" | "verano";
  fondo: string;
  /** Diseño del que es variante (misma forma, otra paleta). */
  variante?: string;
}

export const ARTE_T3: ArteT3[] = [
  // Temporada 3: bordes.
  { id: "laca-de-torii", nombre: "Laca de torii", tipo: "borde", rareza: "comun", temporada: "t3", fondo: "senbon-todos",
    descripcion: "Madera bermellón de torii, con la viga negra arriba y herrajes dorados en las esquinas." },
  { id: "trenza-de-oficial", nombre: "Trenza de oficial", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "senbon-gemelos",
    descripcion: "La trenza dorada del uniforme de Senbonzakura sobre paño azul marino, con botones de estrella." },
  { id: "candado-de-tei", nombre: "Candado de Tei", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "duo-tei-len",
    descripcion: "Una cadena de corazones que no se suelta, cerrada con un candado. Tei no te deja ir." },
  { id: "tormenta", nombre: "Tormenta", tipo: "borde", rareza: "rara", animado: true, temporada: "t3", fondo: "duo-haku-neru",
    descripcion: "Marco de nubarrón con rayos que caen por los cuatro lados, con destello doble." },
  { id: "mil-cerezos", nombre: "Mil cerezos", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku-teto",
    descripcion: "Ramas de cerezo en flor alrededor de la tarjeta y pétalos que el viento hace dar la vuelta." },
  { id: "focos-de-escenario", nombre: "Focos de escenario", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "trio-crypton",
    descripcion: "Rieles de focos que se prenden en cadena y dos haces que barren desde las esquinas, como en un concierto." },
  { id: "cerezo-dorado", nombre: "Cerezo dorado", tipo: "borde", rareza: "legendaria", animado: true, temporada: "t3", fondo: "duo-gumi-gakupo",
    descripcion: "Marco de oro con un brillo que lo recorre, flores girando en las esquinas y pétalos." },
  { id: "petalos-del-elenco", nombre: "Pétalos del elenco", tipo: "borde", rareza: "mitica", animado: true, temporada: "t3", fondo: "senbon-elenco",
    descripcion: "Pétalos de los colores de todo el elenco dando la vuelta sobre un marco que cambia de color." },
  // Temporada 3: barras.
  { id: "barra-de-laca", nombre: "Viga de torii", tipo: "barra", rareza: "comun", temporada: "t3", fondo: "senbon-todos",
    descripcion: "Bermellón lacado con la franja negra arriba y remaches dorados." },
  { id: "trenza-dorada", nombre: "Trenza dorada", tipo: "barra", rareza: "rara", temporada: "t3", fondo: "senbon-gemelos",
    descripcion: "La trenza del uniforme de Senbonzakura de punta a punta." },
  { id: "latido", nombre: "Latido de Tei", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "duo-tei-len",
    descripcion: "Un electrocardiograma que avanza hasta un corazón que late en la punta." },
  { id: "descarga-electrica", nombre: "Descarga eléctrica", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "duo-ruko-adachi",
    descripcion: "Un rayo amarillo que cruza la barra y cambia de forma." },
  { id: "petalos-al-viento", nombre: "Pétalos al viento", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku-teto",
    descripcion: "Rosa de cerezo con pétalos que el viento empuja hacia adelante." },
  { id: "luces-de-escenario", nombre: "Luces de escenario", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "trio-utau",
    descripcion: "Haces de colores que barren la barra y una fila de focos que se prenden en cadena." },
  { id: "oro-y-cerezo", nombre: "Oro y cerezo", tipo: "barra", rareza: "legendaria", animado: true, temporada: "t3", fondo: "duo-gumi-gakupo",
    descripcion: "Oro con flores de cerezo que giran y un brillo que la recorre." },
  { id: "cinta-del-elenco", nombre: "Cinta del elenco", tipo: "barra", rareza: "mitica", animado: true, temporada: "t3", fondo: "elenco-completo",
    descripcion: "Franjas con los colores de todo el elenco que avanzan, con pétalos y un brillo." },
  // Verano: bordes.
  { id: "toalla-de-playa", nombre: "Toalla de playa", tipo: "borde", rareza: "comun", temporada: "verano", fondo: "verano-miku-luka",
    descripcion: "Una toalla a rayas azul, blanca y coral alrededor de la tarjeta." },
  { id: "conchas-y-estrellas", nombre: "Conchas y estrellas", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-vacaciones",
    descripcion: "Orilla de arena con conchas de abanico y estrellas de mar." },
  { id: "gotas-de-helado", nombre: "Gotas de helado", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-heladeria",
    descripcion: "Helado de fresa, menta y vainilla chorreando desde arriba, con chispas, sobre un barquillo." },
  { id: "sol-de-verano", nombre: "Sol de verano", tipo: "borde", rareza: "rara", animado: true, temporada: "verano", fondo: "verano-teto-chef",
    descripcion: "Marco anaranjado con un sol que gira sus rayos en la esquina." },
  { id: "olas-del-mar", nombre: "Olas del mar", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-luka-atun",
    descripcion: "Tres capas de olas que dan la vuelta a la tarjeta, con espuma y destellos." },
  { id: "farolillos", nombre: "Farolillos", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-noche",
    descripcion: "Farolillos de papel colgados arriba que se mecen y luciérnagas abajo: noche de verano." },
  { id: "fuegos-de-verano", nombre: "Fuegos de verano", tipo: "borde", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-festival",
    descripcion: "Fuegos artificiales que estallan en el contorno, sobre un marco de noche con escarcha dorada." },
  { id: "atardecer-tropical", nombre: "Atardecer tropical", tipo: "borde", rareza: "mitica", animado: true, temporada: "verano", fondo: "verano-elenco",
    descripcion: "Un atardecer que cambia de color, palmeras que se mecen en las esquinas y destellos del mar." },
  // Verano: barras.
  { id: "barra-de-sandia", nombre: "Sandía", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-rin-caramelo",
    descripcion: "Una tajada de sandía con su cáscara y sus pepitas." },
  { id: "toalla-a-rayas", nombre: "Toalla a rayas", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-miku-luka",
    descripcion: "Rayas azules, coral y amarillas de toalla de playa." },
  { id: "arena-y-mar", nombre: "Arena y mar", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-vacaciones",
    descripcion: "El mar encima y la arena abajo, con una línea de espuma." },
  { id: "paleta-de-hielo", nombre: "Paleta de hielo", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-heladeria",
    descripcion: "Paleta de fresa, mango y menta, con su brillo." },
  { id: "oleaje", nombre: "Oleaje", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-luka-atun",
    descripcion: "Olas que corren por la barra con espuma." },
  { id: "bengala", nombre: "Bengala", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-noche",
    descripcion: "Una bengala en la punta de la barra que suelta chispas doradas mientras subes." },
  { id: "noche-de-fuegos", nombre: "Noche de fuegos", tipo: "barra", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-festival",
    descripcion: "Cielo de noche con fuegos artificiales que estallan a lo largo de la barra." },
  { id: "atardecer", nombre: "Atardecer", tipo: "barra", rareza: "mitica", animado: true, temporada: "verano", fondo: "verano-elenco",
    descripcion: "Un atardecer que va cambiando de color, con destellos de mar y un brillo." },
  // Más diseños (GyroP, 11 dic. 2026): objetos de las tarjetas de verano, Senbonzakura y los personajes nuevos.
  { id: "puerros-de-miku", nombre: "Puerros de Miku", tipo: "borde", rareza: "comun", temporada: "verano", fondo: "verano-miku-puerro",
    descripcion: "Puerros de punta a punta alrededor de la tarjeta, con sus hojas abiertas." },
  { id: "baguettes-de-teto", nombre: "Baguettes de Teto", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-teto-chef",
    descripcion: "Baguettes doradas puestas de punta a punta." },
  { id: "brochetas-de-dango", nombre: "Brochetas de dango", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-teto-dango",
    descripcion: "Brochetas de dango rosa, blanco y verde alrededor de la tarjeta." },
  { id: "pollitos", nombre: "Pollitos", tipo: "borde", rareza: "rara", animado: true, temporada: "verano", fondo: "verano-rin-pollitos",
    descripcion: "Pollitos que caminan dando saltitos por arriba y por abajo." },
  { id: "atunes-de-luka", nombre: "Atunes de Luka", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-luka-atun",
    descripcion: "Atunes gigantes que nadan alrededor de la tarjeta, entre burbujas." },
  { id: "uchiwas-de-verano", nombre: "Uchiwas de verano", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-meiko-abanico",
    descripcion: "Abanicos redondos que se mueven en las esquinas y viento que corre por los lados." },
  { id: "burbujas-de-soda", nombre: "Burbujas de soda", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-len-bebida",
    descripcion: "Vidrio de botella de soda con burbujas que corren y una canica en la esquina." },
  { id: "coronas-de-playa", nombre: "Coronas de playa", tipo: "borde", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-realeza",
    descripcion: "Marco de oro con perlas, coronas en las esquinas y un brillo que lo recorre." },
  { id: "halo-de-haku", nombre: "Halo de Haku", tipo: "borde", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-haku-halo",
    descripcion: "Luz blanca que respira, plumitas que caen y un halo que brilla arriba." },
  { id: "seigaiha", nombre: "Seigaiha", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "senbon-luka",
    descripcion: "Banda de olas en escamas azules y blancas, el patrón japonés del mar." },
  { id: "asanoha", nombre: "Asanoha", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "senbon-teto",
    descripcion: "Banda roja con el patrón de hoja de cáñamo en dorado, como un kimono." },
  { id: "noren-de-sakura", nombre: "Noren de sakura", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku-teto",
    descripcion: "Cortina noren arriba con el emblema de sakura, que el viento mece." },
  { id: "medallas-de-honor", nombre: "Medallas de honor", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-gemelos",
    descripcion: "Paño azul con ribete dorado y medallas colgando de sus cintas, como en los uniformes." },
  { id: "luna-y-cerezos", nombre: "Luna y cerezos", tipo: "borde", rareza: "legendaria", animado: true, temporada: "t3", fondo: "senbon-todos",
    descripcion: "Luna creciente, una rama de cerezo que cruza arriba y pétalos que caen." },
  { id: "duraznos-de-momo", nombre: "Duraznos de Momo", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "f2nd-momo-feliz",
    descripcion: "Borde rosado con duraznos en las esquinas: momo es durazno en japonés." },
  { id: "zanahorias-de-gumi", nombre: "Zanahorias de GUMI", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "gumi-urban-saludando",
    descripcion: "Zanahorias alrededor de la tarjeta." },
  { id: "berenjenas-de-gakupo", nombre: "Berenjenas de Gakupo", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "f2nd-gakupo-orgullosa",
    descripcion: "Berenjenas brillantes sobre un borde morado." },
  { id: "pentagrama-de-defoko", nombre: "Pentagrama de Defoko", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "f2nd-defoko-saludando",
    descripcion: "Un pentagrama morado alrededor de la tarjeta con notas que lo recorren." },
  { id: "mitad-y-mitad", nombre: "Mitad y mitad", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "f2nd-ruko-picara",
    descripcion: "Como Ruko: el marco es azul de un lado y rojo del otro, con un destello que va y viene." },
  { id: "circuito-de-rei", nombre: "Circuito de Rei", tipo: "borde", rareza: "legendaria", animado: true, temporada: "t3", fondo: "f2nd-adachi-picara",
    descripcion: "Pistas de circuito naranjas con pulsos de luz que las recorren y un chip en la esquina." },
  { id: "barra-de-baguette", nombre: "Baguette", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-teto",
    descripcion: "Una baguette dorada con sus cortes." },
  { id: "barra-de-dango", nombre: "Dango", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-teto-dango",
    descripcion: "Dango rosa, blanco y verde en su palito." },
  { id: "barra-de-puerro", nombre: "Puerro", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-miku-puerro",
    descripcion: "De la raíz blanca a las hojas verdes a medida que subes." },
  { id: "barra-de-atun", nombre: "Atún", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-luka-atun-lentes",
    descripcion: "Lomo azul, panza plateada con escamas y aletas amarillas." },
  { id: "chispas-de-helado", nombre: "Chispas de helado", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-kaito-helado",
    descripcion: "Helado de vainilla con chispas de colores." },
  { id: "barra-de-pollitos", nombre: "Pollitos en fila", tipo: "barra", rareza: "rara", animado: true, temporada: "verano", fondo: "verano-rin-pollitos",
    descripcion: "Pollitos que caminan hacia la punta de la barra." },
  { id: "barra-de-soda", nombre: "Soda", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-neru-bebida",
    descripcion: "Soda celeste con burbujas que suben." },
  { id: "barra-de-perlas", nombre: "Perlas", tipo: "barra", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-kaito-corona",
    descripcion: "Oro con una fila de perlas y un brillo." },
  { id: "barra-seigaiha", nombre: "Seigaiha", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "senbon-luka",
    descripcion: "Olas en escamas azules y blancas que avanzan." },
  { id: "barra-asanoha", nombre: "Asanoha", tipo: "barra", rareza: "rara", temporada: "t3", fondo: "senbon-teto",
    descripcion: "Hoja de cáñamo dorada sobre rojo." },
  { id: "cinta-de-medalla", nombre: "Cinta de medalla", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-gemelos",
    descripcion: "Cinta militar a franjas con una medalla que brilla en la punta." },
  { id: "barra-de-kimono", nombre: "Kimono", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku",
    descripcion: "Tela de kimono rosa con flores de cerezo y nubes doradas." },
  { id: "barra-de-zanahoria", nombre: "Zanahoria", tipo: "barra", rareza: "comun", temporada: "t3", fondo: "gumi-pale-orgullosa",
    descripcion: "Una zanahoria con sus hojas en la punta." },
  { id: "barra-de-berenjena", nombre: "Berenjena", tipo: "barra", rareza: "comun", temporada: "t3", fondo: "f2nd-gakupo-saludando",
    descripcion: "Una berenjena morada y brillante." },
  { id: "barra-de-durazno", nombre: "Durazno", tipo: "barra", rareza: "rara", temporada: "t3", fondo: "f2nd-momo-saludando",
    descripcion: "Durazno con su pelusa y su hoja en la punta." },
  { id: "osciloscopio", nombre: "Osciloscopio", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-adachi-emocionada",
    descripcion: "La onda naranja de Adachi Rei corriendo sobre una rejilla." },
  { id: "barra-de-defoko", nombre: "Notas de Defoko", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "f2nd-defoko-picara",
    descripcion: "Notas que avanzan sobre un pentagrama morado." },
  { id: "barra-mitad-y-mitad", nombre: "Mitad y mitad", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "f2nd-ruko-corazon",
    descripcion: "Mitad azul y mitad roja, como Ruko, con la costura que brilla." },
  // Aros y efectos de nombre (GyroP, 11 dic. 2026).
  { id: "aro-de-laca", nombre: "Aro de laca", tipo: "aro", rareza: "comun", temporada: "t3", fondo: "senbon-todos",
    descripcion: "Laca bermellón con una franja negra y remaches dorados." },
  { id: "aro-de-trenza", nombre: "Aro de trenza", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "senbon-gemelos",
    descripcion: "La trenza dorada del uniforme alrededor del avatar." },
  { id: "corona-de-cerezos", nombre: "Corona de cerezos", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "senbon-miku-teto",
    descripcion: "Una corona de flores de cerezo." },
  { id: "aro-seigaiha", nombre: "Aro seigaiha", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "senbon-luka",
    descripcion: "Banda de olas en escamas azules y blancas con ribete dorado." },
  { id: "aro-de-tormenta", nombre: "Aro de tormenta", tipo: "aro", rareza: "rara", animado: true, temporada: "t3", fondo: "duo-haku-neru",
    descripcion: "Nubarrón con rayos que caen en distintos lugares del aro." },
  { id: "aro-de-tei", nombre: "Aro de Tei", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "duo-tei-len",
    descripcion: "Cadena de corazones cerrada con un candado." },
  { id: "aro-de-durazno", nombre: "Aro de durazno", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "f2nd-momo-saludando",
    descripcion: "Rosado de Momo con un durazno arriba." },
  { id: "aro-de-zanahorias", nombre: "Aro de zanahorias", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "gumi-drunkard-confiada",
    descripcion: "Zanahorias de GUMI alrededor del avatar, como un sol." },
  { id: "aro-de-berenjenas", nombre: "Aro de berenjenas", tipo: "aro", rareza: "rara", temporada: "t3", fondo: "f2nd-gakupo-saludando",
    descripcion: "Morado de Gakupo con cuatro berenjenas." },
  { id: "petalos-en-orbita", nombre: "Pétalos en órbita", tipo: "aro", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku",
    descripcion: "Aro rosa con pétalos que le dan la vuelta." },
  { id: "aro-de-focos", nombre: "Aro de focos", tipo: "aro", rareza: "epica", animado: true, temporada: "t3", fondo: "trio-crypton",
    descripcion: "Focos de escenario que se prenden en cadena." },
  { id: "aro-de-notas", nombre: "Aro de notas", tipo: "aro", rareza: "epica", animado: true, temporada: "t3", fondo: "f2nd-defoko-orgullosa",
    descripcion: "Pentagrama morado de Defoko con notas que le dan la vuelta." },
  { id: "aro-mitad-y-mitad", nombre: "Aro mitad y mitad", tipo: "aro", rareza: "epica", animado: true, temporada: "t3", fondo: "f2nd-ruko-saludando",
    descripcion: "Mitad azul y mitad roja, como Ruko, con un destello en la costura." },
  { id: "aro-cerezo-dorado", nombre: "Aro de cerezo dorado", tipo: "aro", rareza: "legendaria", animado: true, temporada: "t3", fondo: "duo-gumi-gakupo",
    descripcion: "Oro con un brillo que da la vuelta y cuatro flores que giran." },
  { id: "aro-de-luna", nombre: "Aro de luna", tipo: "aro", rareza: "legendaria", animado: true, temporada: "t3", fondo: "senbon-kaito",
    descripcion: "Una luna creciente detrás del avatar y pétalos que caen." },
  { id: "aro-de-circuito", nombre: "Aro de circuito", tipo: "aro", rareza: "legendaria", animado: true, temporada: "t3", fondo: "f2nd-adachi-saludando",
    descripcion: "Circuito naranja de Adachi Rei con pulsos de luz que giran." },
  { id: "aro-del-elenco", nombre: "Aro del elenco", tipo: "aro", rareza: "mitica", animado: true, temporada: "t3", fondo: "senbon-elenco",
    descripcion: "Los colores de todo el elenco girando, con pétalos de colores." },
  { id: "aro-del-coro", nombre: "Aro del Coro", tipo: "aro", rareza: "mitica", animado: true, temporada: "t3", fondo: "trio-utau",
    descripcion: "Los colores del Coro girando, con estrellas." },
  { id: "flotador", nombre: "Flotador", tipo: "aro", rareza: "comun", temporada: "verano", fondo: "verano-miku-luka",
    descripcion: "Un flotador a franjas rojas y blancas." },
  { id: "aro-de-sandia", nombre: "Aro de sandía", tipo: "aro", rareza: "comun", temporada: "verano", fondo: "verano-rin",
    descripcion: "Una tajada de sandía con sus pepitas alrededor del avatar." },
  { id: "flotador-de-dona", nombre: "Flotador de dona", tipo: "aro", rareza: "rara", temporada: "verano", fondo: "verano-heladeria",
    descripcion: "Un flotador como dona glaseada de rosa con chispas." },
  { id: "aro-de-conchas", nombre: "Aro de conchas", tipo: "aro", rareza: "rara", temporada: "verano", fondo: "verano-vacaciones",
    descripcion: "Arena con conchas y estrellas de mar." },
  { id: "aro-de-sol", nombre: "Aro de sol", tipo: "aro", rareza: "rara", animado: true, temporada: "verano", fondo: "verano-teto-chef",
    descripcion: "Un sol detrás del avatar con rayos que giran." },
  { id: "aro-de-pollitos", nombre: "Aro de pollitos", tipo: "aro", rareza: "rara", animado: true, temporada: "verano", fondo: "verano-rin-pollitos",
    descripcion: "Pollitos que caminan por arriba del aro." },
  { id: "aro-de-olas", nombre: "Aro de olas", tipo: "aro", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-luka-abanico",
    descripcion: "Tres capas de olas que dan la vuelta al avatar." },
  { id: "aro-de-farolillos", nombre: "Aro de farolillos", tipo: "aro", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-noche",
    descripcion: "Farolillos que cuelgan alrededor y se mecen." },
  { id: "aro-de-atunes", nombre: "Aro de atunes", tipo: "aro", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-luka-atun",
    descripcion: "Atunes que nadan en círculo alrededor del avatar." },
  { id: "aro-de-burbujas", nombre: "Aro de burbujas", tipo: "aro", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-len-bebida",
    descripcion: "Vidrio de soda con burbujas que suben." },
  { id: "aro-de-perlas", nombre: "Aro de perlas", tipo: "aro", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-realeza",
    descripcion: "Collar de perlas sobre oro, con una corona arriba." },
  { id: "aro-halo", nombre: "Halo", tipo: "aro", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-haku-halo",
    descripcion: "El halo de Haku arriba del avatar y una luz que respira." },
  { id: "aro-de-fuegos", nombre: "Aro de fuegos", tipo: "aro", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-festival",
    descripcion: "Fuegos artificiales que estallan alrededor del avatar." },
  { id: "aro-atardecer", nombre: "Aro de atardecer", tipo: "aro", rareza: "mitica", animado: true, temporada: "verano", fondo: "verano-elenco",
    descripcion: "Un atardecer tropical que gira sus colores, con destellos que titilan alrededor." },
  { id: "nombre-de-laca", nombre: "Laca", tipo: "nombre", rareza: "comun", temporada: "t3", fondo: "senbon-todos",
    descripcion: "Bermellón de torii con contorno negro." },
  { id: "durazno", nombre: "Durazno", tipo: "nombre", rareza: "comun", temporada: "t3", fondo: "f2nd-momo-feliz",
    descripcion: "El color del durazno de Momo." },
  { id: "oro-de-oficial", nombre: "Oro de oficial", tipo: "nombre", rareza: "rara", temporada: "t3", fondo: "senbon-gemelos",
    descripcion: "Letras de oro con sombra azul marino, como las insignias del uniforme." },
  { id: "sakura", nombre: "Sakura", tipo: "nombre", rareza: "rara", temporada: "t3", fondo: "senbon-miku-teto",
    descripcion: "Rosa de cerezo con brillo blanco." },
  { id: "relampago", nombre: "Relámpago", tipo: "nombre", rareza: "rara", animado: true, temporada: "t3", fondo: "duo-haku-neru",
    descripcion: "Amarillo eléctrico que destella dos veces por vuelta." },
  { id: "violeta-de-defoko", nombre: "Violeta de Defoko", tipo: "nombre", rareza: "rara", temporada: "t3", fondo: "f2nd-defoko-corazon",
    descripcion: "El violeta de Defoko con un brillo." },
  { id: "yozakura", nombre: "Yozakura", tipo: "nombre", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku",
    descripcion: "Blanco, lavanda y rosa que se mueven, como cerezos de noche." },
  { id: "nombre-de-petalos", nombre: "Pétalos", tipo: "nombre", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-luka",
    descripcion: "Rosa que se mueve con pétalos cayendo detrás de las letras." },
  { id: "latido-carmesi", nombre: "Latido carmesí", tipo: "nombre", rareza: "epica", animado: true, temporada: "t3", fondo: "duo-tei-len",
    descripcion: "Carmesí de Tei con un brillo que late." },
  { id: "nombre-mitad-y-mitad", nombre: "Mitad y mitad", tipo: "nombre", rareza: "epica", temporada: "t3", fondo: "f2nd-ruko-orgullosa",
    descripcion: "La mitad del nombre azul y la otra roja, como Ruko." },
  { id: "neon-de-rei", nombre: "Neón de Rei", tipo: "nombre", rareza: "legendaria", animado: true, temporada: "t3", fondo: "f2nd-adachi-orgullosa",
    descripcion: "Neón naranja de Adachi Rei con un brillo que pasa." },
  { id: "nombre-del-elenco", nombre: "Elenco", tipo: "nombre", rareza: "mitica", animado: true, temporada: "t3", fondo: "elenco-completo",
    descripcion: "Los colores de todo el elenco, que avanzan." },
  { id: "nombre-del-coro", nombre: "Coro", tipo: "nombre", rareza: "mitica", animado: true, temporada: "t3", fondo: "trio-utau",
    descripcion: "Los colores del Coro, que avanzan." },
  { id: "arena", nombre: "Arena", tipo: "nombre", rareza: "comun", temporada: "verano", fondo: "verano-vacaciones",
    descripcion: "El color de la arena de playa." },
  { id: "nombre-de-sandia", nombre: "Sandía", tipo: "nombre", rareza: "comun", temporada: "verano", fondo: "verano-rin",
    descripcion: "Rojo sandía con contorno verde." },
  { id: "mar", nombre: "Mar", tipo: "nombre", rareza: "rara", temporada: "verano", fondo: "verano-luka-abanico",
    descripcion: "De azul a turquesa con contorno blanco." },
  { id: "helado", nombre: "Helado", tipo: "nombre", rareza: "rara", temporada: "verano", fondo: "verano-heladeria",
    descripcion: "Fresa, menta y vainilla con contorno de barquillo." },
  { id: "noche-de-verano", nombre: "Noche de verano", tipo: "nombre", rareza: "rara", temporada: "verano", fondo: "verano-noche",
    descripcion: "Blanco y dorado con el brillo de un farolillo." },
  { id: "soda", nombre: "Soda", tipo: "nombre", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-neru-bebida",
    descripcion: "Turquesa y blanco que corren, con burbujas detrás." },
  { id: "nombre-atardecer", nombre: "Atardecer", tipo: "nombre", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-festival",
    descripcion: "Los colores del atardecer, que avanzan." },
  { id: "oro-de-playa", nombre: "Oro de playa", tipo: "nombre", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-realeza",
    descripcion: "Oro con un brillo blanco que pasa." },
  { id: "fuegos-artificiales", nombre: "Fuegos artificiales", tipo: "nombre", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-festival",
    descripcion: "Colores que avanzan y un brillo que cambia de color." },
  { id: "tropical", nombre: "Tropical", tipo: "nombre", rareza: "mitica", animado: true, temporada: "verano", fondo: "verano-elenco",
    descripcion: "Todos los colores del verano con un contorno oscuro." },
  // Variantes (GyroP, 11 dic. 2026): el mismo diseño con otra paleta.
  { id: "laca-negra", nombre: "Laca negra", tipo: "borde", rareza: "comun", temporada: "t3", fondo: "senbon-kaito", variante: "laca-de-torii",
    descripcion: "Torii lacado en negro, con la viga roja y herrajes dorados." },
  { id: "laca-de-noche", nombre: "Torii de medianoche", tipo: "borde", rareza: "comun", temporada: "t3", fondo: "senbon-len", variante: "laca-de-torii",
    descripcion: "Laca añil con herrajes de plata, como un torii bajo la luna." },
  { id: "trenza-de-plata", nombre: "Trenza de plata", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "senbon-teto", variante: "trenza-de-oficial",
    descripcion: "Trenza plateada sobre paño vino, para el uniforme de gala." },
  { id: "trenza-carmesi", nombre: "Trenza carmesí", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "senbon-miku-teto", variante: "trenza-de-oficial",
    descripcion: "La trenza dorada sobre paño carmesí." },
  { id: "cerezos-de-noche", nombre: "Cerezos de noche", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku", variante: "mil-cerezos",
    descripcion: "Yozakura: ramas oscuras con flores blancas y azuladas bajo la luna." },
  { id: "ciruelo-rojo", nombre: "Ciruelo rojo", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-rin", variante: "mil-cerezos",
    descripcion: "Ramas de ciruelo con flores rojas que el viento hace dar la vuelta." },
  { id: "focos-utau", nombre: "Focos UTAU", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "trio-utau", variante: "focos-de-escenario",
    descripcion: "Los focos del escenario con los colores de las UTAU." },
  { id: "focos-de-gumi", nombre: "Focos de GUMI", tipo: "borde", rareza: "epica", animado: true, temporada: "t3", fondo: "gumi-trio-megpoid", variante: "focos-de-escenario",
    descripcion: "Los focos del escenario en verde y naranja." },
  { id: "tormenta-azul", nombre: "Tormenta azul", tipo: "borde", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-ruko-orgullosa", variante: "tormenta",
    descripcion: "Rayos azules como el pelo de Ruko." },
  { id: "tormenta-naranja", nombre: "Tormenta naranja", tipo: "borde", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-adachi-orgullosa", variante: "tormenta",
    descripcion: "Rayos naranjas como los de Adachi Rei." },
  { id: "tormenta-violeta", nombre: "Tormenta violeta", tipo: "borde", rareza: "rara", animado: true, temporada: "t3", fondo: "duo-haku-neru", variante: "tormenta",
    descripcion: "Nubarrón morado con rayos violetas." },
  { id: "candado-negro", nombre: "Candado negro", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "f2nd-tei-picara", variante: "candado-de-tei",
    descripcion: "La cadena de corazones en negro y violeta, gótica." },
  { id: "candado-rosa", nombre: "Candado rosa", tipo: "borde", rareza: "rara", temporada: "t3", fondo: "f2nd-tei-corazon", variante: "candado-de-tei",
    descripcion: "La cadena de corazones en rosa pastel: parece tierna." },
  { id: "cerezo-plateado", nombre: "Cerezo plateado", tipo: "borde", rareza: "legendaria", animado: true, temporada: "t3", fondo: "senbon-luka", variante: "cerezo-dorado",
    descripcion: "Marco de plata con flores blancas y pétalos azulados." },
  { id: "cerezo-carmesi", nombre: "Cerezo carmesí", tipo: "borde", rareza: "legendaria", animado: true, temporada: "t3", fondo: "senbon-teto", variante: "cerezo-dorado",
    descripcion: "Marco carmesí con flores de cerezo girando en las esquinas." },
  { id: "petalos-del-coro", nombre: "Pétalos del Coro", tipo: "borde", rareza: "mitica", animado: true, temporada: "t3", fondo: "trio-utau", variante: "petalos-del-elenco",
    descripcion: "Pétalos de los colores del Coro: Defoko, Momo, Tei, Ruko, Rei, GUMI, Gakupo y Teto." },
  { id: "petalos-de-oro", nombre: "Pétalos de oro", tipo: "borde", rareza: "mitica", animado: true, temporada: "t3", fondo: "senbon-elenco", variante: "petalos-del-elenco",
    descripcion: "Pétalos dorados y rosados sobre un marco que brilla." },
  { id: "viga-negra", nombre: "Viga negra", tipo: "barra", rareza: "comun", temporada: "t3", fondo: "senbon-kaito", variante: "barra-de-laca",
    descripcion: "Laca negra con la franja roja arriba y remaches dorados." },
  { id: "cordon-de-plata", nombre: "Cordón de plata", tipo: "barra", rareza: "rara", temporada: "t3", fondo: "senbon-teto", variante: "trenza-dorada",
    descripcion: "Trenza plateada sobre paño vino." },
  { id: "cordon-carmesi", nombre: "Cordón carmesí", tipo: "barra", rareza: "rara", temporada: "t3", fondo: "senbon-miku-teto", variante: "trenza-dorada",
    descripcion: "Trenza dorada sobre paño carmesí." },
  { id: "descarga-azul", nombre: "Descarga azul", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-ruko-saludando", variante: "descarga-electrica",
    descripcion: "Un rayo azul que cruza la barra." },
  { id: "descarga-naranja", nombre: "Descarga naranja", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-adachi-saludando", variante: "descarga-electrica",
    descripcion: "Un rayo naranja que cruza la barra." },
  { id: "latido-violeta", nombre: "Latido violeta", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-defoko-corazon", variante: "latido",
    descripcion: "El electrocardiograma en violeta." },
  { id: "latido-de-hielo", nombre: "Latido de hielo", tipo: "barra", rareza: "rara", animado: true, temporada: "t3", fondo: "f2nd-miku-corazon", variante: "latido",
    descripcion: "El electrocardiograma en celeste, frío como el hielo." },
  { id: "petalos-de-noche", nombre: "Pétalos de noche", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-miku", variante: "petalos-al-viento",
    descripcion: "Pétalos blancos que vuelan sobre un cielo añil." },
  { id: "petalos-de-ciruelo", nombre: "Pétalos de ciruelo", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "senbon-rin", variante: "petalos-al-viento",
    descripcion: "Pétalos rojos de ciruelo al viento." },
  { id: "luces-utau", nombre: "Luces UTAU", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "trio-utau", variante: "luces-de-escenario",
    descripcion: "Haces rojos, morados y rosados de las UTAU." },
  { id: "luces-de-gumi", nombre: "Luces de GUMI", tipo: "barra", rareza: "epica", animado: true, temporada: "t3", fondo: "gumi-trio-megpoid", variante: "luces-de-escenario",
    descripcion: "Haces verdes y naranjas sobre un escenario verde." },
  { id: "plata-y-cerezo", nombre: "Plata y cerezo", tipo: "barra", rareza: "legendaria", animado: true, temporada: "t3", fondo: "senbon-luka", variante: "oro-y-cerezo",
    descripcion: "Plata con flores de cerezo y un brillo que la recorre." },
  { id: "cinta-del-coro", nombre: "Cinta del Coro", tipo: "barra", rareza: "mitica", animado: true, temporada: "t3", fondo: "trio-utau", variante: "cinta-del-elenco",
    descripcion: "Franjas con los colores del Coro que avanzan, con pétalos y un brillo." },
  { id: "toalla-tropical", nombre: "Toalla tropical", tipo: "borde", rareza: "comun", temporada: "verano", fondo: "verano-vacaciones", variante: "toalla-de-playa",
    descripcion: "Toalla a rayas verdes, naranjas y amarillas." },
  { id: "toalla-rosa", nombre: "Toalla rosa", tipo: "borde", rareza: "comun", temporada: "verano", fondo: "verano-miku-luka", variante: "toalla-de-playa",
    descripcion: "Toalla a rayas rosadas y moradas." },
  { id: "conchas-de-nacar", nombre: "Conchas de nácar", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-realeza", variante: "conchas-y-estrellas",
    descripcion: "Arena blanca con conchas de nácar y estrellas de mar violetas." },
  { id: "arena-negra", nombre: "Arena negra", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-noche", variante: "conchas-y-estrellas",
    descripcion: "Playa volcánica de arena negra con conchas y estrellas de mar." },
  { id: "gotas-de-chocolate", nombre: "Gotas de chocolate", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-kaito-helado", variante: "gotas-de-helado",
    descripcion: "Helado de chocolate, caramelo y vainilla chorreando sobre un barquillo." },
  { id: "gotas-de-moras", nombre: "Gotas de moras", tipo: "borde", rareza: "rara", temporada: "verano", fondo: "verano-miku-helado", variante: "gotas-de-helado",
    descripcion: "Helado de moras, arándanos y frambuesa." },
  { id: "sol-de-fresa", nombre: "Sol de fresa", tipo: "borde", rareza: "rara", animado: true, temporada: "verano", fondo: "verano-rin-caramelo", variante: "sol-de-verano",
    descripcion: "Marco rosado con un sol de fresa que gira sus rayos." },
  { id: "olas-del-atardecer", nombre: "Olas del atardecer", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-festival", variante: "olas-del-mar",
    descripcion: "Olas rosadas y naranjas del mar al atardecer." },
  { id: "olas-tropicales", nombre: "Olas tropicales", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-vacaciones", variante: "olas-del-mar",
    descripcion: "Olas turquesa de mar tropical." },
  { id: "olas-de-noche", nombre: "Olas de noche", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-noche", variante: "olas-del-mar",
    descripcion: "Olas oscuras del mar de noche." },
  { id: "farolillos-azules", nombre: "Farolillos azules", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-kaito", variante: "farolillos",
    descripcion: "Farolillos azules y celestes que se mecen." },
  { id: "farolillos-de-colores", nombre: "Farolillos de colores", tipo: "borde", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-festival", variante: "farolillos",
    descripcion: "Farolillos rosados, verdes y morados." },
  { id: "fuegos-dorados", nombre: "Fuegos dorados", tipo: "borde", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-realeza", variante: "fuegos-de-verano",
    descripcion: "Fuegos artificiales de oro y blanco." },
  { id: "fuegos-de-sakura", nombre: "Fuegos de sakura", tipo: "borde", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-festival", variante: "fuegos-de-verano",
    descripcion: "Fuegos artificiales rosados, como cerezos en el cielo." },
  { id: "noche-tropical", nombre: "Noche tropical", tipo: "borde", rareza: "mitica", animado: true, temporada: "verano", fondo: "verano-noche", variante: "atardecer-tropical",
    descripcion: "Una noche tropical que cambia de color, con palmeras y destellos de luna." },
  { id: "sandia-amarilla", nombre: "Sandía amarilla", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-rin", variante: "barra-de-sandia",
    descripcion: "Una tajada de sandía amarilla." },
  { id: "barra-de-melon", nombre: "Melón", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-teto", variante: "barra-de-sandia",
    descripcion: "Una tajada de melón con su cáscara." },
  { id: "rayas-tropicales", nombre: "Rayas tropicales", tipo: "barra", rareza: "comun", temporada: "verano", fondo: "verano-vacaciones", variante: "toalla-a-rayas",
    descripcion: "Rayas verdes, naranjas y coral." },
  { id: "arena-al-atardecer", nombre: "Arena al atardecer", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-festival", variante: "arena-y-mar",
    descripcion: "El mar rosado del atardecer sobre arena dorada." },
  { id: "paleta-de-uva", nombre: "Paleta de uva", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-miku-helado", variante: "paleta-de-hielo",
    descripcion: "Paleta de uva, frambuesa y arándano." },
  { id: "paleta-de-limon", nombre: "Paleta de limón", tipo: "barra", rareza: "rara", temporada: "verano", fondo: "verano-heladeria", variante: "paleta-de-hielo",
    descripcion: "Paleta de limón, lima y menta." },
  { id: "oleaje-tropical", nombre: "Oleaje tropical", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-vacaciones", variante: "oleaje",
    descripcion: "Olas turquesa que corren por la barra." },
  { id: "oleaje-al-atardecer", nombre: "Oleaje al atardecer", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-festival", variante: "oleaje",
    descripcion: "Olas rosadas y naranjas que corren por la barra." },
  { id: "bengala-azul", nombre: "Bengala azul", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-noche", variante: "bengala",
    descripcion: "Una bengala que suelta chispas azules." },
  { id: "bengala-rosa", nombre: "Bengala rosa", tipo: "barra", rareza: "epica", animado: true, temporada: "verano", fondo: "verano-festival", variante: "bengala",
    descripcion: "Una bengala que suelta chispas rosadas." },
  { id: "noche-dorada", nombre: "Noche dorada", tipo: "barra", rareza: "legendaria", animado: true, temporada: "verano", fondo: "verano-realeza", variante: "noche-de-fuegos",
    descripcion: "Fuegos artificiales dorados a lo largo de la barra." },
  { id: "amanecer", nombre: "Amanecer", tipo: "barra", rareza: "mitica", animado: true, temporada: "verano", fondo: "verano-elenco", variante: "atardecer",
    descripcion: "Un amanecer pastel que va cambiando de color." },
];

// ───────────────────────── Insignias y títulos (propuesta, 11 dic. 2026) ─────────────────────────

/** Insignia dibujada (128×128, src/coins/arte-t3-insignias.ts): va junto al nombre, hasta 3. */
export interface InsigniaT3 {
  id: string;
  nombre: string;
  /** «exclusivo»: el «Fan supremo», que llega solo (como los del catálogo). */
  rareza: ArteT2["rareza"] | "exclusivo";
  descripcion: string;
  temporada: "t3" | "verano";
  /** Sección de la galería: temporada, tei, supremo, diva o variante. */
  grupo?: "tei" | "supremo" | "diva";
  /** Variante de paleta de otra insignia (su id). */
  variante?: string;
  /** «render»: objeto de mano del juego (Project DIVA), solo con Shaulitas como los demás renders. */
  origen?: "render";
}

const INSIGNIAS_BASE_T3: InsigniaT3[] = [
  { id: "insignia-sakura", nombre: "Flor de cerezo", rareza: "comun", temporada: "t3", descripcion: "Una flor de cerezo doble entre pétalos." },
  { id: "insignia-torii", nombre: "Torii", rareza: "comun", temporada: "t3", descripcion: "El portal bermellón contra el atardecer." },
  { id: "insignia-dango", nombre: "Dango", rareza: "comun", temporada: "t3", descripcion: "La brocheta de tres colores del hanami." },
  { id: "insignia-luna", nombre: "Luna de los cerezos", rareza: "rara", temporada: "t3", descripcion: "Luna llena con pétalos que caen." },
  { id: "insignia-durazno", nombre: "Durazno de Momo", rareza: "rara", temporada: "t3", descripcion: "El durazno de Momo con su hoja." },
  { id: "insignia-zanahoria", nombre: "Zanahoria de GUMI", rareza: "rara", temporada: "t3", descripcion: "Un manojo de zanahorias en abanico, como las que GUMI siempre trae." },
  { id: "insignia-berenjena", nombre: "Berenjena de Gakupo", rareza: "rara", temporada: "t3", descripcion: "La berenjena del samurái, con brillo." },
  { id: "insignia-nota", nombre: "Nota de Defoko", rareza: "rara", temporada: "t3", descripcion: "Una corchea lila, la voz por defecto del UTAU." },
  { id: "insignia-candado", nombre: "Candado de Tei", rareza: "rara", temporada: "t3", descripcion: "El candado de corazón de Tei. Ya no te suelta." },
  { id: "insignia-gorra", nombre: "Gorra de oficial", rareza: "epica", temporada: "t3", descripcion: "La gorra del uniforme de Senbonzakura con su cerezo de oro." },
  { id: "insignia-mitad", nombre: "Mitad y mitad", rareza: "epica", temporada: "t3", descripcion: "Ruko: un corazón partido en rojo y azul." },
  { id: "insignia-chip", nombre: "Chip de Rei", rareza: "epica", temporada: "t3", descripcion: "El chip de Adachi Rei con sus circuitos encendidos." },
  { id: "insignia-senbonzakura", nombre: "Mil cerezos", rareza: "legendaria", temporada: "t3", descripcion: "Un cerezo de oro rodeado de pétalos, con aro dorado." },
  { id: "insignia-sandia", nombre: "Sandía", rareza: "comun", temporada: "verano", descripcion: "Una rebanada de sandía." },
  { id: "insignia-helado", nombre: "Helado de tres bolas", rareza: "comun", temporada: "verano", descripcion: "Menta, fresa y vainilla con su cereza." },
  { id: "insignia-concha", nombre: "Concha", rareza: "comun", temporada: "verano", descripcion: "Una concha de la orilla." },
  { id: "insignia-sol", nombre: "Sol con lentes", rareza: "comun", temporada: "verano", descripcion: "El sol de verano, con lentes oscuros." },
  { id: "insignia-pollito", nombre: "Pollito de Rin", rareza: "rara", temporada: "verano", descripcion: "Uno de los pollitos de Rin." },
  { id: "insignia-atun-de-luka", nombre: "Atún de Luka", rareza: "rara", temporada: "verano", descripcion: "El atún de Luka nadando." },
  { id: "insignia-baguette-de-teto", nombre: "Baguette de Teto", rareza: "rara", temporada: "verano", descripcion: "La baguette de Teto, recién horneada." },
  { id: "insignia-puerro-de-miku", nombre: "Puerro de Miku", rareza: "rara", temporada: "verano", descripcion: "El puerro de Miku." },
  { id: "insignia-uchiwa", nombre: "Uchiwa", rareza: "rara", temporada: "verano", descripcion: "El abanico redondo del festival." },
  { id: "insignia-soda", nombre: "Ramune", rareza: "epica", temporada: "verano", descripcion: "Botella de soda con su canica." },
  { id: "insignia-flotador", nombre: "Flotador", rareza: "epica", temporada: "verano", descripcion: "Un flotador rojo y blanco." },
  { id: "insignia-farolillo", nombre: "Farolillo", rareza: "epica", temporada: "verano", descripcion: "Un farolillo de papel de la noche de festival." },
  { id: "insignia-fuegos", nombre: "Fuegos artificiales", rareza: "epica", temporada: "verano", descripcion: "Tres fuegos artificiales en el cielo de verano." },
  { id: "insignia-corona-de-playa", nombre: "Corona de la playa", rareza: "legendaria", temporada: "verano", descripcion: "La corona de la realeza de verano sobre el mar, con aro dorado." },
  // Tei (yandere de Len) y su bento.
  { id: "insignia-cuchillo-con-mono", nombre: "Cuchillo con moño", rareza: "rara", temporada: "t3", grupo: "tei", descripcion: "Tei le puso un moño rosa. Sigue siendo un cuchillo." },
  { id: "insignia-bento-de-tei", nombre: "Bento de Tei", rareza: "rara", temporada: "t3", grupo: "tei", descripcion: "El bento que Tei le prepara a Len, con su notita." },
  { id: "insignia-cuchillo-de-tei", nombre: "Cuchillo de Tei", rareza: "epica", temporada: "t3", grupo: "tei", descripcion: "En la hoja se refleja Len. Corazones alrededor." },
  { id: "insignia-cuchillos-cruzados", nombre: "Solo mío", rareza: "legendaria", temporada: "t3", grupo: "tei", descripcion: "Dos cuchillos cruzados y un corazón con «LEN», con aro dorado." },
];

export const INSIGNIAS_DIBUJADAS_T3: InsigniaT3[] = [
  ...INSIGNIAS_BASE_T3,
  // «Fan supremo» de las chicas nuevas (el mismo diseño A, del color de cada una).
  ...([["defoko", "Defoko"], ["momo", "Momo"], ["kanon", "Kanon"], ["anon", "Anon"], ["tei", "Tei"]] as const).map(([p, n]): InsigniaT3 => ({
    id: `insignia-supremo-${p}`, nombre: `Fan supremo de ${n}`, rareza: "exclusivo", temporada: "t3", grupo: "supremo",
    descripcion: `Llega sola cuando juntas todos los objetos de ${n} (sin contar los regalos), como las demás «Fan supremo».`,
  })),
  // Objetos de mano del visor DIVA (renders del juego, en diagonal o de pie).
  { id: "insignia-diva-atun", nombre: "Atún congelado", rareza: "epica", temporada: "verano", grupo: "diva", origen: "render", descripcion: "El atún de Luka, del visor DIVA." },
  { id: "insignia-diva-puerro", nombre: "Puerro", rareza: "epica", temporada: "verano", grupo: "diva", origen: "render", descripcion: "El puerro de Miku, del visor DIVA." },
  { id: "insignia-diva-baguette", nombre: "Baguette", rareza: "epica", temporada: "verano", grupo: "diva", origen: "render", descripcion: "La baguette de Teto, del visor DIVA." },
  { id: "insignia-diva-telefono", nombre: "Celular", rareza: "epica", temporada: "verano", grupo: "diva", origen: "render", descripcion: "El celular de Neru, del visor DIVA." },
  { id: "insignia-diva-helado", nombre: "Cono de helado", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "El helado de Kaito, del visor DIVA." },
  { id: "insignia-diva-dango", nombre: "Dango", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "Una brocheta de dango, del visor DIVA." },
  { id: "insignia-diva-abanico", nombre: "Abanico", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "El abanico de Luka, del visor DIVA." },
  { id: "insignia-diva-caramelo", nombre: "Paleta", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "La paleta de Rin, del visor DIVA." },
  { id: "insignia-diva-oso", nombre: "Osito", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "El osito de peluche de Rin, del visor DIVA." },
  { id: "insignia-diva-manzana", nombre: "Manzana", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "Una manzana roja, del visor DIVA." },
  { id: "insignia-diva-bebida", nombre: "Refresco", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "Un vaso de refresco con popote, del visor DIVA." },
  { id: "insignia-diva-botella", nombre: "Botella de té", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "Una botella de té verde, del visor DIVA." },
  { id: "insignia-diva-leche", nombre: "Leche", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "Un frasco de leche, del visor DIVA." },
  { id: "insignia-diva-onigiri", nombre: "Onigiri", rareza: "rara", temporada: "verano", grupo: "diva", origen: "render", descripcion: "Un onigiri con su alga, del visor DIVA." },
  // Variantes de paleta.
  ...([
    ["insignia-sakura-blanco", "insignia-sakura", "Cerezo blanco", "Una flor de cerezo blanca, casi de nieve."],
    ["insignia-sakura-azul", "insignia-sakura", "Cerezo azul", "Una flor de cerezo azul de noche."],
    ["insignia-torii-de-noche", "insignia-torii", "Torii de noche", "El portal bajo un cielo nocturno."],
    ["insignia-luna-azul", "insignia-luna", "Luna azul", "Luna fría con pétalos azules."],
    ["insignia-gorra-blanca", "insignia-gorra", "Gorra de gala", "La gorra de oficial en blanco, para las ceremonias."],
    ["insignia-candado-violeta", "insignia-candado", "Candado violeta", "El candado de Tei en violeta."],
    ["insignia-mitad-invertida", "insignia-mitad", "Mitad y mitad (al revés)", "Ruko de espejo: azul a la izquierda y rojo a la derecha."],
    ["insignia-chip-rojo", "insignia-chip", "Chip en rojo", "El chip de Adachi Rei en alerta."],
    ["insignia-mil-cerezos-de-plata", "insignia-senbonzakura", "Mil cerezos de plata", "El cerezo de Senbonzakura en plata."],
    ["insignia-cuchillo-de-luna", "insignia-cuchillo-de-tei", "Cuchillo bajo la luna", "El cuchillo de Tei en azul de medianoche."],
  ] as const).map(([id, variante, nombre, descripcion]): InsigniaT3 => {
    const base = INSIGNIAS_BASE_T3.find((x) => x.id === variante)!;
    return { id, nombre, descripcion, variante, rareza: base.rareza, temporada: base.temporada, grupo: base.grupo };
  }),
  ...([
    ["insignia-helado-de-uva", "insignia-helado", "Helado de uva", "Tres bolas de uva, mora y lavanda."],
    ["insignia-sol-del-atardecer", "insignia-sol", "Sol del atardecer", "El sol con lentes cuando ya se pone."],
    ["insignia-flotador-azul", "insignia-flotador", "Flotador azul", "El flotador en azul y blanco."],
    ["insignia-ramune-de-fresa", "insignia-soda", "Ramune de fresa", "La soda con canica, sabor fresa."],
    ["insignia-farolillo-azul", "insignia-farolillo", "Farolillo azul", "Un farolillo de luz azul."],
    ["insignia-fuegos-dorados", "insignia-fuegos", "Fuegos dorados", "Fuegos artificiales de oro."],
    ["insignia-uchiwa-rosa", "insignia-uchiwa", "Uchiwa rosa", "El abanico redondo en rosa."],
    ["insignia-corona-de-plata", "insignia-corona-de-playa", "Corona de plata", "La corona de la playa en plata."],
  ] as const).map(([id, variante, nombre, descripcion]): InsigniaT3 => {
    const base = INSIGNIAS_BASE_T3.find((x) => x.id === variante)!;
    return { id, nombre, descripcion, variante, rareza: base.rareza, temporada: base.temporada, grupo: base.grupo };
  }),
];

/** Título: reemplaza la frase de la tarjeta (máximo 30 letras; el mítico va en arcoíris). `fondo`: la tarjeta de la muestra. */
export interface TituloT3 {
  id: string;
  /** De la tanda de chiste «… mi vieja we» (su propia sección en la galería). */
  chiste?: boolean;
  rareza: ArteT2["rareza"];
  valor: string;
  descripcion: string;
  temporada: "t3" | "verano";
  fondo: string;
}

export const TITULOS_T3: TituloT3[] = [
  { id: "titulo-bajo-los-cerezos", rareza: "comun", valor: "Bajo los cerezos", temporada: "t3", fondo: "senbon-todos", descripcion: "Para quien se sienta a ver caer los pétalos." },
  { id: "titulo-hanami", rareza: "comun", valor: "Hanami todo el día", temporada: "t3", fondo: "senbon-elenco", descripcion: "Con dango y sin prisa." },
  { id: "titulo-petalo", rareza: "comun", valor: "Pétalo al viento", temporada: "t3", fondo: "senbon-miku", descripcion: "A donde lo lleve la canción." },
  { id: "titulo-voz-por-defecto", rareza: "rara", valor: "Voz por defecto", temporada: "t3", fondo: "f2nd-defoko-saludando", descripcion: "Defoko: la voz que venía con el UTAU." },
  { id: "titulo-mitad-y-mitad", rareza: "rara", valor: "Mitad y mitad", temporada: "t3", fondo: "f2nd-ruko-picara", descripcion: "Ruko: un lado de cada color." },
  { id: "titulo-durazno", rareza: "rara", valor: "Dulce como un durazno", temporada: "t3", fondo: "f2nd-momo-feliz", descripcion: "Momo aprueba." },
  { id: "titulo-zanahorias", rareza: "rara", valor: "Cosecha de zanahorias", temporada: "t3", fondo: "gumi-trio-megpoid", descripcion: "GUMI nunca tiene suficientes." },
  { id: "titulo-berenjenas", rareza: "rara", valor: "Samurái de las berenjenas", temporada: "t3", fondo: "duo-gumi-gakupo", descripcion: "Gakupo te enseña el camino." },
  { id: "titulo-bateria", rareza: "rara", valor: "Batería al 100 %", temporada: "t3", fondo: "f2nd-adachi-picara", descripcion: "Adachi Rei terminó de cargarse." },
  { id: "titulo-oficial", rareza: "epica", valor: "Oficial de Senbonzakura", temporada: "t3", fondo: "senbon-miku-teto", descripcion: "Con gorra, guantes y cerezo de oro." },
  { id: "titulo-a-salvo-de-tei", rareza: "epica", valor: "A salvo de Tei (por ahora)", temporada: "t3", fondo: "duo-tei-len", descripcion: "Tei solo tiene ojos para Len. Por ahora." },
  { id: "titulo-trio-utau", rareza: "epica", valor: "Fan del trío UTAU", temporada: "t3", fondo: "trio-utau", descripcion: "Teto, Defoko y Momo, las tres UTAU originales." },
  { id: "titulo-guardian", rareza: "legendaria", valor: "Guardián de los mil cerezos", temporada: "t3", fondo: "senbon-luka", descripcion: "Ni un pétalo cae sin su permiso." },
  { id: "titulo-dueto", rareza: "legendaria", valor: "Dueto perfecto", temporada: "t3", fondo: "duo-ruko-adachi", descripcion: "Para quien juntó a todos los dúos de la temporada." },
  { id: "titulo-mil-cerezos-en-flor", rareza: "legendaria", valor: "Mil cerezos en flor", temporada: "t3", fondo: "senbon-todos", descripcion: "Senbonzakura (千本桜) quiere decir «mil cerezos»." },
  { id: "titulo-senbonzakura", rareza: "mitica", valor: "Senbonzakura bajo la luna", temporada: "t3", fondo: "senbon-gemelos", descripcion: "Mil cerezos a la luz de la luna (arcoíris, como los títulos míticos)." },
  { id: "titulo-sin-bloqueador", rareza: "comun", valor: "Sin bloqueador solar", temporada: "verano", fondo: "verano-vacaciones", descripcion: "Mañana se arrepiente." },
  { id: "titulo-castillo", rareza: "comun", valor: "Castillo de arena", temporada: "verano", fondo: "verano-elenco", descripcion: "Antes de que llegue la ola." },
  { id: "titulo-conchas", rareza: "comun", valor: "Coleccionista de conchas", temporada: "verano", fondo: "verano-miku-luka", descripcion: "Se lleva media playa en los bolsillos." },
  { id: "titulo-helado", rareza: "comun", valor: "Helado derretido", temporada: "verano", fondo: "verano-heladeria", descripcion: "Se tardó en elegir el sabor." },
  { id: "titulo-atunes", rareza: "rara", valor: "Pescador de atunes", temporada: "verano", fondo: "verano-luka-atun", descripcion: "Luka te deja la caña." },
  { id: "titulo-baguette", rareza: "rara", valor: "Baguette bajo el sol", temporada: "verano", fondo: "verano-teto-chef", descripcion: "Teto la horneó en la arena." },
  { id: "titulo-puerro", rareza: "rara", valor: "Puerro de playa", temporada: "verano", fondo: "verano-miku-puerro", descripcion: "Miku lo trae hasta al mar." },
  { id: "titulo-pollitos", rareza: "rara", valor: "Cuidador de pollitos", temporada: "verano", fondo: "verano-rin-pollitos", descripcion: "Rin te encargó a todos." },
  { id: "titulo-abanico", rareza: "rara", valor: "Abanico en mano", temporada: "verano", fondo: "verano-luka-abanico", descripcion: "Hace calor en el festival." },
  { id: "titulo-salvavidas", rareza: "epica", valor: "Salvavidas de los Papus", temporada: "verano", fondo: "verano-haku-halo", descripcion: "Nadie se ahoga en su turno." },
  { id: "titulo-fuegos", rareza: "epica", valor: "Noche de fuegos artificiales", temporada: "verano", fondo: "verano-festival", descripcion: "Mira al cielo, no al celular." },
  { id: "titulo-realeza", rareza: "epica", valor: "Realeza de verano", temporada: "verano", fondo: "verano-realeza", descripcion: "Corona, trono de arena y flotador." },
  { id: "titulo-atardecer", rareza: "legendaria", valor: "Atardecer tropical", temporada: "verano", fondo: "verano-noche", descripcion: "Se queda hasta que se pone el sol." },
  { id: "titulo-ola", rareza: "legendaria", valor: "La ola perfecta", temporada: "verano", fondo: "verano-vacaciones", descripcion: "La esperó todo el verano." },
  { id: "titulo-verano-eterno", rareza: "mitica", valor: "Verano eterno", temporada: "verano", fondo: "verano-elenco", descripcion: "Que no se acabe nunca (arcoíris, como los títulos míticos)." },
];

/**
 * Títulos de chiste «<personaje> mi vieja we» (pedido de GyroP, 11 dic. 2026, sobre «Luka mi vieja we»): todos los
 * personajes del servidor y los luchadores, legendarios (míticos los cuatro principales). Con Mango9374 y Ado; sin Piña
 * (GyroP, 11 dic. 2026). `fondo`: una tarjeta de T3 del personaje si la hay; si no, el elenco completo.
 */
const MI_VIEJA: [string, string, string?][] = [
  ["teto", "Teto", "f2nd-teto-orgullosa"], ["miku", "Miku", "f2nd-miku-corazon"], ["luka", "Luka", "f2nd-luka-timida"], ["neru", "Neru", "f2nd-neru-maldiciendo"],
  ["rin", "Rin", "f2nd-rin-saludando"], ["len", "Len", "f2nd-len-corazon"], ["kaito", "Kaito", "f2nd-kaito-saludando"], ["meiko", "Meiko", "f2nd-meiko-orgullosa"],
  ["gumi", "GUMI", "gumi-urban-saludando"], ["gakupo", "Gakupo", "f2nd-gakupo-saludando"], ["ia", "IA"], ["haku", "Haku", "f2nd-haku-corazon"], ["flower", "flower"],
  ["adachirei", "Adachi Rei", "f2nd-adachi-saludando"], ["ruko", "Ruko", "f2nd-ruko-picara"], ["defoko", "Defoko", "f2nd-defoko-corazon"], ["momo", "Momo", "f2nd-momo-corazon"],
  ["kanon", "Kanon"], ["anon", "Anon"], ["tei", "Tei", "f2nd-tei-corazon"], ["ted", "Ted"], ["nero", "Nero"], ["lily", "Lily"], ["kafu", "KAFU"],
  ["donramon", "Don Ramón"], ["godzilla", "Godzilla"], ["shaula", "Shaula"], ["meowl", "Meowl"], ["abo", "Abo"], ["goku", "Goku"], ["banica", "Banica"],
  ["venomania", "Venomania"], ["shrek", "Shrek"], ["gallerian", "Gallerian"], ["riliane", "Riliane"], ["nemesis", "Nemesis"], ["kayo", "Kayo"],
  ["margarita", "Margarita"], ["gyrop", "Yairo Pi"], ["mango", "Mango9374"], ["ado", "Ado"],
];
const PRINCIPALES = new Set(["teto", "miku", "luka", "neru"]);
TITULOS_T3.push(...MI_VIEJA.map(([id, n, fondo]): TituloT3 => ({
  id: `titulo-mi-vieja-${id}`, rareza: PRINCIPALES.has(id) ? "mitica" : "legendaria", valor: `${n} mi vieja we`, temporada: "t3", fondo: fondo ?? "elenco-completo",
  descripcion: id === "luka" ? "El original." : `De chiste, como «Luka mi vieja we».`, chiste: true,
})));

/** Tarjeta de muestra de cada temporada para las insignias (3 por tarjeta). */
export const FONDO_INSIGNIAS_T3 = { t3: ["senbon-todos", "trio-utau", "duo-tei-len", "senbon-miku-teto", "duo-ruko-adachi"], verano: ["verano-elenco", "verano-festival", "verano-heladeria", "verano-noche", "verano-realeza"] } as const;
