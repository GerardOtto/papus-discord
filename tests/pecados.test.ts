import { describe, expect, it } from "vitest";
import { esRegalo, loadCatalog, loadCoinSettings, priceOf, sobrePool } from "../src/coins/rules";
import { objetoCambiable } from "../src/intercambios/rules";
import { entregarPremio } from "../src/pecados/premios";
import { CoinService } from "../src/coins/service";
import { Comentarista, fuenteDe } from "../src/pecados/comentarista";
import { Vigia } from "../src/pecados/vigia";
import { finDeSemana, perfilPecados, lineasTabla, marcadorPecados, publicarPecados, textoInicio, textoMarcador, tocaActualizar } from "../src/pecados/discord";
import { existsSync, readFileSync } from "node:fs";
import { PersonaLibrary } from "../src/llm/prompt";
import { Phrases } from "../src/phrases/catalog";
import { DeckStore } from "../src/phrases/deck";
import { conPersonaje, diasRestantes, loadPecados, perfilesActivos, semanaDe, semanaTerminada, tablaAvaricia, tablaEnvidia, tablaGula, tablaIra, tablaLujuria, tablaSoberbia, valorAvaricia } from "../src/pecados/rules";
import { memDb } from "./helpers";

const S = loadPecados();
const TZ = "America/Santiago";
const avaricia = S.semanas.find((s) => s.id === "avaricia")!;

function setup(start = Date.UTC(2026, 10, 19, 15, 0)) {
  const db = memDb();
  let now = start;
  const coins = new CoinService({ db, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: TZ, now: () => now });
  return { db, coins, at: (t: number) => (now = t) };
}

describe("calendario de los pecados", () => {
  it("siete semanas seguidas, de jueves a miércoles, en el orden de GyroP", () => {
    expect(S.semanas.map((s) => s.id)).toEqual(["avaricia", "soberbia", "gula", "ira", "lujuria", "envidia", "pereza"]);
    expect(S.semanas[0]!.inicio).toBe("2026-11-19");
    expect(S.semanas[6]!.fin).toBe("2027-01-06");
  });
  it("anfitriones de mothy", () => {
    expect(Object.fromEntries(S.semanas.map((s) => [s.id, s.anfitrion]))).toEqual({ avaricia: "kaito", soberbia: "rin", gula: "meiko", ira: "gumi", lujuria: "gakupo", envidia: "luka", pereza: "miku" });
  });
  it("semana en curso, cierre y días restantes", () => {
    expect(semanaDe(S, "2026-11-18")).toBeNull();
    expect(semanaDe(S, "2026-11-19")?.id).toBe("avaricia");
    expect(semanaDe(S, "2026-11-25")?.id).toBe("avaricia");
    expect(semanaDe(S, "2026-11-26")?.id).toBe("soberbia");
    expect(semanaTerminada(S, "2026-11-26")?.id).toBe("avaricia");
    expect(semanaTerminada(S, "2026-11-25")).toBeNull();
    expect(diasRestantes(avaricia, "2026-11-19")).toBe(7);
    expect(diasRestantes(avaricia, "2026-11-25")).toBe(1);
  });
});

describe("Avaricia", () => {
  it("suma lo que entra y resta solo intercambios entregados, apuestas, quitas de GyroP y machetazos", () => {
    const r = S.avaricia.restar;
    expect(valorAvaricia(100, "pelea 3 ganada", r)).toBe(100);
    expect(valorAvaricia(50, "intercambio #4", r)).toBe(50);
    expect(valorAvaricia(-50, "intercambio #4", r)).toBe(-50);
    expect(valorAvaricia(-30, "apuesta pelea 3", r)).toBe(-30);
    expect(valorAvaricia(-30, "apuesta ruleta de Némesis", r)).toBe(-30);
    expect(valorAvaricia(-30, "apuesta de ajedrez 9", r)).toBe(-30);
    expect(valorAvaricia(-30, "boleto carrera 2", r)).toBe(-30);
    expect(valorAvaricia(-10, "machetazo 2026-11-20", r)).toBe(-10);
    expect(valorAvaricia(-200, "compra fondo_x", r)).toBe(0);
    expect(valorAvaricia(-200, "mercado atun", r)).toBe(0);
    expect(valorAvaricia(-200, "sobre", r)).toBe(0);
  });

  it("pasarse monedas entre amigos no sube a nadie en total", () => {
    const { db, coins } = setup();
    coins.adjust("a", "monedas", 1000, "nivel 10");
    coins.transfer("a", "b", 600, "intercambio #1");
    const t = tablaAvaricia(db, S, avaricia, TZ);
    expect(t).toEqual([
      { userId: "b", puntos: 600 },
      { userId: "a", puntos: 400 },
    ]);
  });

  it("solo cuenta los días de la semana (hora de Chile) y no resta lo gastado en la tienda", () => {
    const { db, coins, at } = setup();
    at(Date.UTC(2026, 10, 19, 2, 59)); // 18 nov. 23:59 en Chile: aún no empieza
    coins.adjust("a", "monedas", 5000, "nivel 30");
    at(Date.UTC(2026, 10, 19, 3, 0)); // 19 nov. 00:00 en Chile
    coins.adjust("a", "monedas", 100, "participación 2026-11-19");
    coins.spend("a", 300, "mercado atun");
    coins.spend("a", 40, "apuesta pelea 1");
    coins.adjust("a", "monedas", 80, "pelea 1 ganada");
    at(Date.UTC(2026, 10, 26, 3, 0)); // 26 nov.: ya es la Soberbia
    coins.adjust("a", "monedas", 9999, "nivel 31");
    expect(tablaAvaricia(db, S, avaricia, TZ)).toEqual([{ userId: "a", puntos: 140 }]);
  });

  it("tabla con medallas y sin pings", () => {
    expect(lineasTabla([], 5, "Shaulitas")).toMatch(/Nadie/);
    const txt = lineasTabla([{ userId: "1", puntos: 1500 }, { userId: "2", puntos: 20 }, { userId: "3", puntos: 10 }, { userId: "4", puntos: 5 }], 5, "Shaulitas");
    expect(txt.split("\n")).toHaveLength(4);
    expect(txt).toContain("🥇 <@1>");
    expect(txt).toContain("**4.** <@4>");
  });
});

describe("Gallerian comenta las ganancias", () => {
  function comentarista(start = Date.UTC(2026, 10, 19, 15, 0)) {
    const { db, coins, at } = setup(start);
    let now = start;
    const enviados: { canal: string; bot: string; texto: string }[] = [];
    const tareas: (() => void)[] = [];
    const c = new Comentarista({
      db,
      settings: S,
      phrases: new Phrases(new DeckStore(db)),
      timeZone: TZ,
      now: () => now,
      canal: (n) => `#${n}`,
      canalNemesis: (id) => (id === "n1" ? "#donde-se-jugo" : null),
      esBot: (u) => u === "bot",
      sendable: async (bot, canal) => ({ send: async (m: { content: string }) => void enviados.push({ canal, bot, texto: m.content }) }) as never,
      programar: (fn) => void tareas.push(fn),
      log: () => {},
    });
    coins.onGain = (u, n, m) => c.onGain(u, n, m);
    const correr = async () => {
      for (const t of tareas.splice(0)) t();
      await new Promise((r) => setTimeout(r, 0));
    };
    return { coins, enviados, correr, avanzar: (ms: number) => { now += ms; at(now); } };
  }

  it("fuentes: participar en el chat, devoluciones y GyroP no cuentan", () => {
    expect(fuenteDe(S, "pelea 7 ganada")).toBe("casino");
    expect(fuenteDe(S, "carrera 3 (boletos acertados)")).toBe("casino");
    expect(fuenteDe(S, "ruleta de Némesis n1 ganada")).toBe("nemesis");
    expect(fuenteDe(S, "ajedrez 4 ganado")).toBe("casino");
    expect(fuenteDe(S, "intercambio #12")).toBe("centro-de-comercio");
    expect(fuenteDe(S, "nivel 20")).toBe("general");
    expect(fuenteDe(S, "participación 2026-11-19")).toBeNull();
    expect(fuenteDe(S, "pelea 7 cancelada (devolución)")).toBeNull();
    expect(fuenteDe(S, "pelea 7 perdida (Seguro de Gakupo)")).toBeNull();
    expect(fuenteDe(S, "GyroP: regalo")).toBeNull();
  });

  it("Kaito comenta en el canal del evento, con su puesto, y no menos de 100", async () => {
    const { coins, enviados, correr } = comentarista();
    coins.adjust("a", "monedas", 99, "pelea 1 ganada");
    coins.adjust("b", "monedas", 150, "ruleta de Némesis n1 ganada");
    coins.adjust("bot", "monedas", 120, "pelea 2 ganada");
    await correr();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.bot).toBe("kaito");
    expect(enviados[0]!.canal).toBe("#donde-se-jugo");
    expect(enviados[0]!.texto).toContain("<@b>");
    expect(enviados[0]!.texto).toMatch(/va 1\.º/);
  });

  it("los ganadores del mismo evento van en un solo mensaje", async () => {
    const { coins, enviados, correr } = comentarista();
    coins.adjust("a", "monedas", 300, "pelea 5 ganada");
    coins.adjust("b", "monedas", 200, "pelea 5 ganada");
    await correr();
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.canal).toBe("#casino");
    expect(enviados[0]!.texto).toContain("<@a>");
    expect(enviados[0]!.texto).toContain("<@b>");
  });

  it("una vez cada 30 min y hasta 10 al día por Papu", async () => {
    const { coins, enviados, correr, avanzar } = comentarista(Date.UTC(2026, 10, 19, 4, 0));
    coins.adjust("a", "monedas", 100, "pelea 1 ganada");
    await correr();
    avanzar(29 * 60_000);
    coins.adjust("a", "monedas", 100, "pelea 2 ganada");
    await correr();
    expect(enviados).toHaveLength(1);
    for (let i = 0; i < 12; i++) {
      avanzar(31 * 60_000);
      coins.adjust("a", "monedas", 100, `pelea x${i} ganada`);
      await correr();
    }
    expect(enviados).toHaveLength(10);
  });

  it("fuera de la semana de la Avaricia no dice nada", async () => {
    const { coins, enviados, correr } = comentarista(Date.UTC(2026, 10, 26, 15, 0));
    coins.adjust("a", "monedas", 500, "pelea 1 ganada");
    await correr();
    expect(enviados).toHaveLength(0);
  });
});

describe("marcador en vivo de Gallerian", () => {
  it("la Avaricia termina a medianoche de Chile del 25 nov. (03:00 UTC del 26)", () => {
    expect(new Date(finDeSemana(avaricia, TZ)).toISOString()).toBe("2026-11-26T03:00:00.000Z");
  });

  it("muestra la hora de Discord con cuenta regresiva y no pingea", () => {
    const fin = finDeSemana(avaricia, TZ);
    const txt = textoMarcador(avaricia, [{ userId: "1", puntos: 500 }], fin, fin - 3_600_000, "Frase", false);
    expect(txt).toContain(`<t:${fin / 1000}:F>`);
    expect(txt).toContain(`<t:${fin / 1000}:R>`);
    expect(txt).toContain("🥇 <@1>");
    expect(textoMarcador(avaricia, [], fin, fin, "Frase", true)).toMatch(/Resultado final/);
  });

  it("publica una vez, edita cada hora y cierra al terminar", async () => {
    const { db, coins } = setup();
    coins.adjust("a", "monedas", 300, "pelea 1 ganada");
    const enviados: string[] = [];
    const ediciones: string[] = [];
    const canal = {
      send: async (m: { content: string }) => (enviados.push(m.content), { id: "m1" }),
      messages: { fetch: async () => ({ edit: async (m: { content: string }) => void ediciones.push(m.content) }) },
    };
    const deps = { db, settings: S, phrases: new Phrases(new DeckStore(db)), timeZone: TZ, sendable: async () => canal as never, report: async () => {}, log: () => {} };
    const t0 = Date.UTC(2026, 10, 25, 19, 0);
    await marcadorPecados(deps, "c", t0);
    await marcadorPecados(deps, "c", t0 + 60_000);
    await marcadorPecados(deps, "c", t0 + 59 * 60_000);
    expect(enviados).toHaveLength(1);
    expect(ediciones).toHaveLength(0);
    await marcadorPecados(deps, "c", t0 + 3_600_000);
    expect(ediciones).toHaveLength(1);
    await marcadorPecados(deps, "c", Date.UTC(2026, 10, 26, 3, 1)); // ya es 26 nov. en Chile
    expect(ediciones).toHaveLength(2);
    expect(ediciones[1]).toMatch(/Resultado final/);
    await marcadorPecados(deps, "c", Date.UTC(2026, 10, 26, 3, 30)); // el de la Avaricia ya no se toca; el de la Soberbia aún no cumple 1 h
    expect(ediciones).toHaveLength(2);
    expect(enviados).toHaveLength(3); // y abre el marcador de la Soberbia y anuncia su inicio
  });
});

describe("el aviso del día es el marcador (9 dic. 2026)", () => {
  it("se edita el último aviso del anfitrión (no el del primer día) y cada 2 ediciones sale también en #general", async () => {
    const { db, coins } = setup();
    coins.adjust("a", "monedas", 300, "pelea 1 ganada");
    let id = 0;
    const enviados: { canal: string; id: string; texto: string }[] = [];
    const ediciones: { id: string; texto: string }[] = [];
    const canal = (c: string) => ({
      id: c,
      send: async (m: { content: string }) => {
        const msg = { canal: c, id: `m${++id}`, texto: m.content };
        enviados.push(msg);
        return { id: msg.id };
      },
      messages: { fetch: async (mid: string) => ({ edit: async (m: { content: string }) => void ediciones.push({ id: mid, texto: m.content }) }) },
    });
    const deps = {
      db, settings: { ...S, marcadorTambien: { canal: "general", cada: 2 } }, phrases: new Phrases(new DeckStore(db)), timeZone: TZ,
      sendable: async (_b: unknown, c: string) => canal(c) as never, report: async () => {}, log: () => {}, canal: (n: string) => (n === "general" ? "g" : null),
    };
    const t0 = Date.UTC(2026, 10, 24, 4, 0);
    await marcadorPecados(deps, "rk", t0); // marcador viejo: m1
    const t12 = Date.UTC(2026, 10, 25, 15, 0); // 12:00 del último día
    await publicarPecados(deps, "rk", "2026-11-25", t12); // aviso del día: m2
    expect(enviados.map((e) => e.id)).toEqual(["m1", "m2"]);
    expect(enviados[1]!.texto).toContain("Se actualiza");
    expect(ediciones).toEqual([{ id: "m1", texto: expect.stringMatching(/mensaje más reciente/) }]);
    await marcadorPecados(deps, "rk", t12 + 3_600_000);
    expect(ediciones.at(-1)!.id).toBe("m2");
    expect(enviados.filter((e) => e.canal === "g")).toHaveLength(0);
    await marcadorPecados(deps, "rk", t12 + 2 * 3_600_000);
    expect(ediciones.at(-1)!.id).toBe("m2");
    const gen = enviados.filter((e) => e.canal === "g");
    expect(gen).toHaveLength(1);
    expect(gen[0]!.texto).toContain("<#rk>");
    await marcadorPecados(deps, "rk", t12 + 3 * 3_600_000);
    expect(enviados.filter((e) => e.canal === "g")).toHaveLength(1);
  });
});

describe("Soberbia", () => {
  const soberbia = S.semanas.find((s) => s.id === "soberbia")!;
  it("la mejor racha de trivia difícil de la semana; empate para quien la logró primero", () => {
    const db = memDb();
    const ins = db.prepare("INSERT INTO trivia_partidas (user_id, day, racha, xp, fin, at, dificultad) VALUES (?, ?, ?, 0, 'error', ?, ?)");
    ins.run("a", "2026-11-26", 7, 2, "dificil");
    ins.run("a", "2026-11-27", 4, 3, "dificil");
    ins.run("b", "2026-11-28", 7, 1, "dificil"); // misma racha, pero antes (at menor)
    ins.run("c", "2026-11-26", 30, 4, "facil"); // fácil no cuenta
    ins.run("d", "2026-11-25", 50, 5, "dificil"); // antes de la semana
    ins.run("e", "2026-12-03", 50, 6, "dificil"); // después
    ins.run("f", "2026-11-29", 0, 7, "dificil");
    expect(tablaSoberbia(db, soberbia)).toEqual([
      { userId: "b", puntos: 7 },
      { userId: "a", puntos: 7 },
    ]);
  });
});

describe("perfil del anfitrión", () => {
  const bios = { evento: JSON.parse(readFileSync("content/perfiles-pecados.json", "utf8")), base: JSON.parse(readFileSync("content/perfiles.json", "utf8")) };

  it("fotos, banners, biografías y personalidades de evento de los 7 existen (y las de vuelta)", () => {
    for (const s of S.semanas) {
      expect(s.avatar && existsSync(s.avatar), s.id).toBeTruthy();
      expect(s.banner && existsSync(s.banner), s.id).toBeTruthy();
      expect(existsSync(`assets/bots/navidad/${s.anfitrion}_avatar.png`), s.id).toBe(true);
      expect(existsSync(`assets/bots/navidad/${s.anfitrion}_banner.png`), s.id).toBe(true);
      expect(existsSync(`content/personajes/pecados/${s.anfitrion}.md`), s.id).toBe(true);
      const bio = bios.evento[s.anfitrion] as string;
      expect(bio.length, s.id).toBeGreaterThan(0);
      expect(bio.length, s.id).toBeLessThanOrEqual(400);
    }
  });

  it("los 7 a la vez hasta el 6 ene., con pausa el 24 y 25 de dic.; reintenta si Discord falla", async () => {
    const db = memDb();
    const cambios: string[] = [];
    let falla: string | null = null;
    const deps = {
      db,
      settings: S,
      timeZone: TZ,
      bios,
      setPerfil: async (bot: string, p: { avatar: string; banner?: string; bio?: string }) => {
        if (falla === bot) throw new Error("429");
        cambios.push(`${bot}:${p.avatar.includes("/pecados/") ? "evento" : p.avatar.includes("/navidad/") ? "navidad" : "normal"}:${p.bio === bios.evento[bot] ? "evento" : "base"}`);
      },
      log: () => {},
    };
    const bots = S.semanas.map((s) => s.anfitrion);
    await perfilPecados(deps, Date.UTC(2026, 10, 25, 2, 0)); // 24 nov. en Chile: aún no
    expect(cambios).toEqual([]);
    falla = "rin";
    await expect(perfilPecados(deps, Date.UTC(2026, 10, 25, 19, 0))).rejects.toThrow("429");
    expect(cambios).toEqual(["kaito:evento:evento"]); // Kaito antes que Rin en la lista
    falla = null;
    await perfilPecados(deps, Date.UTC(2026, 10, 25, 19, 5)); // Rin espera 10 min; los demás siguen
    expect(cambios.map((c) => c.split(":")[0])).toEqual(["kaito", ...bots.slice(2)]);
    await perfilPecados(deps, Date.UTC(2026, 10, 25, 19, 11));
    expect(cambios).toHaveLength(7);
    expect(cambios.every((c) => c.endsWith(":evento:evento"))).toBe(true);
    await perfilPecados(deps, Date.UTC(2026, 11, 10, 15, 0)); // sigue igual
    expect(cambios).toHaveLength(7);
    await perfilPecados(deps, Date.UTC(2026, 11, 24, 15, 0)); // Navidad: vuelven los de siempre
    expect(cambios.slice(7)).toEqual(bots.map((b) => `${b}:navidad:base`));
    await perfilPecados(deps, Date.UTC(2026, 11, 25, 15, 0));
    expect(cambios).toHaveLength(14);
    await perfilPecados(deps, Date.UTC(2026, 11, 26, 15, 0)); // vuelve el evento
    expect(cambios.slice(14)).toEqual(bots.map((b) => `${b}:evento:evento`));
    await perfilPecados(deps, Date.UTC(2027, 0, 7, 15, 0)); // terminó: los de siempre, ya sin traje de Santa
    expect(cambios.slice(21)).toEqual(bots.map((b) => `${b}:normal:base`));
  });
});

describe("personalidad de evento", () => {
  it("los 7 anfitriones la usan durante todo el evento, salvo el 24 y 25 de dic.", () => {
    expect(perfilesActivos(S, "2026-11-24")).toBe(false);
    expect(perfilesActivos(S, "2026-11-25")).toBe(true);
    expect(perfilesActivos(S, "2026-12-24")).toBe(false);
    expect(perfilesActivos(S, "2026-12-25")).toBe(false);
    expect(perfilesActivos(S, "2026-12-26")).toBe(true);
    expect(perfilesActivos(S, "2027-01-06")).toBe(true);
    expect(perfilesActivos(S, "2027-01-07")).toBe(false);
    let hoy = "2026-11-26";
    const lib = new PersonaLibrary(undefined, (bot) => conPersonaje(S, bot, hoy));
    expect(lib.get("rin")).toContain("Riliane");
    expect(lib.get("rin")).toContain("Reglas del papel");
    expect(lib.variety("rin")).toContain("!exigir una reverencia");
    expect(lib.get("kaito")).toContain("Gallerian");
    expect(lib.get("miku")).toContain("Margarita");
    expect(lib.get("teto")).not.toContain("Reglas del papel");
    hoy = "2026-12-24";
    expect(lib.get("rin")).not.toContain("Riliane");
    expect(lib.get("kaito")).not.toContain("Gallerian");
  });
});

describe("horario del marcador (cada hora desde el 4 dic. 2026)", () => {
  const soberbia = S.semanas.find((s) => s.id === "soberbia")!;
  const h = (d: number, hh: number, mm = 0) => Date.UTC(2026, 10, d, hh + 3, mm); // hora de Chile (UTC-3)
  it("todos los pecados, cada hora, cualquier día", () => {
    expect(tocaActualizar(S, avaricia, h(25, 10), h(25, 10, 59), TZ)).toBe(false);
    expect(tocaActualizar(S, avaricia, h(25, 10), h(25, 11), TZ)).toBe(true);
    expect(tocaActualizar(S, soberbia, h(27, 12), h(27, 12, 59), TZ)).toBe(false);
    expect(tocaActualizar(S, soberbia, h(27, 12), h(27, 13), TZ)).toBe(true);
    expect(tocaActualizar(S, soberbia, h(27, 3), h(27, 4), TZ)).toBe(true); // también de madrugada
  });
});

describe("premios de cada semana (25 nov. 2026)", () => {
  const catalog = loadCatalog();
  const premiados = catalog.filter((o) => o.premio?.startsWith("pecados:"));

  it("cada pecado trae fondo y título Milenario para el 1.º y un título Mítica para el 2.º", () => {
    for (const s of S.semanas) {
      const uno = premiados.filter((o) => o.premio === `pecados:${s.id}:1`);
      // La Lujuria trae dos fondos (GyroP: ya había un fondo «Venomania» a la venta).
      expect(uno.map((o) => `${o.tipo}:${o.rareza}`).sort(), s.id).toEqual(s.id === "lujuria" ? ["fondo:milenario", "fondo:milenario", "titulo:milenario"] : ["fondo:milenario", "titulo:milenario"]);
      expect(uno.find((o) => o.tipo === "titulo")!.valor).toBe(s.titulo);
      const dos = premiados.filter((o) => o.premio === `pecados:${s.id}:2`);
      expect(dos.map((o) => `${o.tipo}:${o.rareza}`), s.id).toEqual(["titulo:mitica"]);
      for (const o of uno.filter((x) => x.imagen)) expect(existsSync(`assets/coleccion/${o.imagen}`), o.id).toBe(true);
      for (const o of [...uno, ...dos]) expect(existsSync(`assets/coleccion/miniaturas/${o.id}.png`), o.id).toBe(true);
    }
  });

  it("nunca salen en sobres ni se venden, pero sí se intercambian", () => {
    const pool = sobrePool(catalog, ["t1", "t2"], "2026-11-26");
    for (const o of premiados) {
      expect(esRegalo(o), o.id).toBe(true);
      expect(pool.some((x) => x.id === o.id), o.id).toBe(false);
      expect(priceOf(loadCoinSettings(), o), o.id).toBeNull();
      expect(objetoCambiable(o), o.id).toBe(true);
    }
  });

  it("entrega a cada puesto lo suyo", () => {
    const { coins } = setup();
    const premio = (u: string, puesto: number) => entregarPremio(coins, S, avaricia, u, puesto);
    expect(premio("a", 1)).toBe("fondo y título «El Demonio de la Avaricia», un sobre legendario y 1.000 Shaulitas");
    expect(premio("b", 2)).toBe("título «Juez de la Avaricia», un sobre raro y 500 Shaulitas");
    expect(premio("c", 3)).toBe("un sobre raro y 200 Shaulitas");
    expect(premio("d", 10)).toBe("100 Shaulitas");
    expect(premio("e", 11)).toBeNull();
    const lujuria = S.semanas.find((s) => s.id === "lujuria")!;
    expect(entregarPremio(coins, S, lujuria, "f", 1)).toBe("2 fondos y título «El Demonio de la Lujuria», un sobre legendario y 1.000 Shaulitas");
    expect([...coins.owned("a")].sort()).toEqual(["fondo-demonio-avaricia", "titulo-demonio-avaricia"]);
    expect([...coins.owned("b")]).toEqual(["titulo-pecado-avaricia"]);
    expect(coins.wallet("a").monedas).toBe(1000);
    expect(coins.sobresGratis("a", "legendario")).toBe(1);
    expect(coins.sobresGratis("c", "raro")).toBe(1);
    expect(coins.wallet("d").monedas).toBe(100);
  });

  it("al cierre los entrega una sola vez y los anuncia con el podio", async () => {
    const { db, coins, at } = setup();
    for (const [i, u] of ["a", "b", "c", "d", "e"].entries()) coins.adjust(u, "monedas", 1000 - i * 100, "pelea 1 ganada");
    at(Date.UTC(2026, 10, 26, 15, 0));
    const enviados: { texto: string; menciones: string[] }[] = [];
    const canal = { send: async (m: { content: string; allowedMentions: { users?: string[] } }) => (enviados.push({ texto: m.content, menciones: m.allowedMentions.users ?? [] }), { id: "m" }) };
    const deps = {
      db, settings: S, phrases: new Phrases(new DeckStore(db)), timeZone: TZ, sendable: async () => canal as never, report: async () => {}, log: () => {},
      premiar: (u: string, p: number, s: typeof avaricia) => entregarPremio(coins, S, s, u, p),
    };
    await publicarPecados(deps, "c", "2026-11-26");
    await publicarPecados(deps, "c", "2026-11-26");
    const cierre = enviados.find((m) => m.texto.includes("resultado final"))!;
    expect(enviados.filter((m) => m.texto.includes("resultado final"))).toHaveLength(1);
    expect(cierre.texto).toContain("🥇 <@a>: fondo y título «El Demonio de la Avaricia»");
    expect(cierre.texto).toContain("🎖️ Del 4.º al 5.º, 100 Shaulitas cada uno: <@d>, <@e>");
    expect(cierre.menciones).toEqual(["a", "b", "c"]);
    expect(coins.wallet("a").monedas).toBe(1000 + 1000);
    expect(coins.owned("a").has("titulo-demonio-avaricia")).toBe(true);
  });
});

describe("anuncio de inicio y meta (25 nov. 2026)", () => {
  const soberbia = S.semanas.find((s) => s.id === "soberbia")!;
  it("el marcador muestra la meta y el inicio la anuncia con los premios", () => {
    const fin = finDeSemana(soberbia, TZ);
    expect(textoMarcador(soberbia, [], fin, fin - 1000, "F", false)).toContain("🎯 Logra la racha más larga");
    expect(textoMarcador(soberbia, [], fin, fin, "F", true)).not.toContain("🎯");
    const t = textoInicio(S, soberbia, fin, "123");
    expect(t).toContain("¡Empieza la Soberbia!");
    expect(t).toContain("Presenta Riliane.");
    expect(t).toContain("<#123>");
    expect(t).toContain("«El Demonio de la Soberbia» (Milenario)");
    expect(t.length).toBeLessThan(2000);
  });

  it("la Soberbia se anuncia una vez al abrir su marcador; la Avaricia (ya abierta) no", async () => {
    const db = memDb();
    const enviados: { canal: string; texto: string }[] = [];
    const deps = {
      db, settings: S, phrases: new Phrases(new DeckStore(db)), timeZone: TZ, report: async () => {}, log: () => {},
      sendable: async (_bot: string, canal: string) => ({ send: async (m: { content: string }) => (enviados.push({ canal, texto: m.content }), { id: "m" }), messages: { fetch: async () => ({ edit: async () => {} }) } }) as never,
    };
    await marcadorPecados(deps, "rk", Date.UTC(2026, 10, 25, 19, 0)); // Avaricia: marcador nuevo, pero ya había empezado antes del anuncio
    await marcadorPecados(deps, "rk", Date.UTC(2026, 10, 26, 3, 1)); // empieza la Soberbia
    await marcadorPecados(deps, "rk", Date.UTC(2026, 10, 27, 15, 30));
    const anuncios = enviados.filter((m) => m.canal === S.anuncioHilo);
    expect(anuncios.map((m) => m.texto.split("\n")[0])).toEqual(["👑 **¡Empieza la Soberbia!** Presenta Riliane."]);
  });
});

describe("Gula, Ira, Lujuria y Envidia (25 nov. 2026)", () => {
  const sem = (id: string) => S.semanas.find((s) => s.id === id)!;
  const chile = (d: string, h = 15) => Date.parse(`${d}T${String(h).padStart(2, "0")}:00:00-03:00`);

  it("Gula: usos de comida en la semana (el Sake también; la Luna no)", () => {
    const db = memDb();
    const ins = db.prepare("INSERT INTO mercado_registro (user_id, objeto, accion, at) VALUES (?, ?, ?, ?)");
    ins.run("a", "baguette-teto", "uso", chile("2026-12-03"));
    ins.run("a", "sake-haku", "uso", chile("2026-12-04"));
    ins.run("b", "atun-luka", "uso", chile("2026-12-03", 10));
    ins.run("b", "luna-ia", "uso", chile("2026-12-04")); // no es comida
    ins.run("b", "atun-luka", "compra", chile("2026-12-04")); // comprar no cuenta
    ins.run("c", "helado-kaito", "uso", chile("2026-12-02")); // antes de la semana
    expect(tablaGula(db, S, sem("gula"), TZ)).toEqual([
      { userId: "a", puntos: 2 },
      { userId: "b", puntos: 1 },
    ]);
  });

  it("Ira: máximo 3 victorias contra el mismo rival por día, peleas a medio punto con tope de 5, sin la victoria del Vocaloid", () => {
    const db = memDb();
    const nem = db.prepare("INSERT INTO nemesis (id, retador, rival, apuesta, estado, ganador, creada_at, vence_at, terminada_at, casa, juego) VALUES (?, ?, ?, 10, 'terminada', ?, 0, 0, ?, ?, ?)");
    for (let i = 0; i < 5; i++) nem.run(`n${i}`, "a", "b", "a", chile("2026-12-10", 10 + i), 0, i % 2 ? "cachipun" : "ruleta");
    nem.run("n9", "a", "b", "a", chile("2026-12-11"), 0, "soborno"); // otro día: vuelve a contar
    nem.run("bot1", "kaito-bot", "c", "kaito-bot", chile("2026-12-10"), 1, "ruleta"); // ganó el Vocaloid: no cuenta
    nem.run("bot2", "kaito-bot", "c", "c", chile("2026-12-10", 16), 1, "trivia"); // le ganó al Vocaloid: cuenta
    db.prepare("INSERT INTO ajedrez_resultados (id, ganador, perdedor, jugadas, at) VALUES ('x1', 'c', 'a', 20, ?)").run(chile("2026-12-12"));
    const pel = db.prepare("INSERT INTO peleas (id, a, b, cuota_a, cuota_b, estado, ganador, creada_at, cierra_at, terminada_at) VALUES (?, 'teto', 'miku', 2, 2, 'terminada', 'teto', 0, 0, ?)");
    const apu = db.prepare("INSERT INTO apuestas (pelea, user_id, lado, cantidad, at) VALUES (?, ?, ?, 10, 0)");
    for (let i = 0; i < 14; i++) {
      pel.run(`p${i}`, chile("2026-12-13", 8 + i));
      apu.run(`p${i}`, "d", "teto"); // acierta 14: tope de 5 puntos
    }
    apu.run("p0", "e", "miku"); // falla
    expect(tablaIra(db, S, sem("ira"), TZ)).toEqual([
      { userId: "d", puntos: 5 },
      { userId: "a", puntos: 4 },
      { userId: "c", puntos: 2 },
    ]);
  });

  it("Lujuria: bodas de la semana", () => {
    const db = memDb();
    const b = db.prepare("INSERT INTO bodas (bot, user_id, nombre, inicio, fin) VALUES (?, ?, 'x', ?, ?)");
    b.run("miku", "a", chile("2026-12-17"), chile("2026-12-18"));
    b.run("mango", "a", chile("2026-12-18"), chile("2026-12-19"));
    b.run("luka", "b", chile("2026-12-16"), chile("2026-12-17"));
    expect(tablaLujuria(db, sem("lujuria"), TZ)).toEqual([{ userId: "a", puntos: 2 }]);
  });

  it("Envidia: objetos que le llegaron en la semana, aunque los tuviera antes; cada uno suma una vez", () => {
    const { db, coins, at } = setup(chile("2026-12-20"));
    const [o1, o2, o3] = loadCatalog().filter((o) => !o.premio && o.rareza === "comun");
    coins.grant("a", o1!.id, "test"); // antes de la semana: no suma
    coins.grant("c", o3!.id, "test");
    coins.transferObjeto("c", "a", o3!.id, "intercambio #0"); // a lo tuvo antes de la semana
    coins.transferObjeto("a", "c", o3!.id, "intercambio #0b");
    at(chile("2026-12-24"));
    coins.grant("a", o2!.id, "test");
    coins.transferObjeto("a", "b", o1!.id, "intercambio #1"); // b: +1
    coins.transferObjeto("b", "a", o1!.id, "intercambio #2"); // a lo recupera en la semana: +1 (ya lo tenía antes)
    coins.transferObjeto("a", "b", o1!.id, "intercambio #3"); // b otra vez el mismo: no vuelve a sumar
    coins.transferObjeto("b", "a", o1!.id, "intercambio #4"); // a otra vez: tampoco
    coins.transferObjeto("c", "a", o3!.id, "intercambio #5"); // a: +1 (lo había tenido antes del 24)
    expect(tablaEnvidia(db, sem("envidia"), TZ)).toEqual([
      { userId: "a", puntos: 3 },
      { userId: "b", puntos: 1 },
    ]);
  });
  it("Envidia: de intercambios entre Papus suman hasta 5 al día (las ofertas de los Vocaloids no tienen tope)", () => {
    const { db, coins, at } = setup(chile("2026-12-24"));
    const objs = loadCatalog().filter((o) => !o.premio && o.rareza === "comun").slice(0, 8);
    for (const o of objs) coins.grant("a", o.id, "test");
    for (const o of objs.slice(0, 7)) coins.transferObjeto("a", "b", o.id, "intercambio #9");
    expect(tablaEnvidia(db, sem("envidia"), TZ).find((p) => p.userId === "b")?.puntos).toBe(5);
    at(chile("2026-12-25"));
    coins.transferObjeto("a", "b", objs[7]!.id, "intercambio #10");
    for (const o of objs.slice(0, 7)) coins.transferObjeto("b", "c", o.id, "intercambio #11");
    coins.transferObjeto("c", "b", objs[5]!.id, "intercambio #12"); // uno que ayer pasó el tope: hoy sí suma
    expect(tablaEnvidia(db, sem("envidia"), TZ).find((p) => p.userId === "b")?.puntos).toBe(7);
  });
});

describe("comentarios de los anfitriones (vigía, 25 nov. 2026)", () => {
  const chile = (d: string, h = 15, m = 0) => Date.parse(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-03:00`);
  function vigia() {
    const db = memDb();
    const enviados: { bot: string; canal: string; texto: string }[] = [];
    const topes = new Map<string, number>();
    const v = new Vigia({
      db, settings: S, phrases: new Phrases(new DeckStore(db)), timeZone: TZ,
      canal: (n) => `#${n}`,
      esBot: (u) => u === "bot",
      usarTope: (u) => ((topes.set(u, (topes.get(u) ?? 0) + 1), topes.get(u)!) <= 2),
      objeto: (id) => `obj:${id}`,
      sendable: async (bot, canal) => ({ send: async (m: { content: string }) => void enviados.push({ bot, canal, texto: m.content }) }) as never,
      log: () => {},
    });
    return { db, v, enviados };
  }

  it("Rin comenta las rachas de 5 o más en la difícil, no lo de antes de arrancar", async () => {
    const { db, v, enviados } = vigia();
    const ins = db.prepare("INSERT INTO trivia_partidas (user_id, day, racha, xp, fin, at, dificultad) VALUES (?, '2026-11-26', ?, 0, 'error', ?, ?)");
    ins.run("viejo", 9, chile("2026-11-26", 9), "dificil"); // antes del primer tick: no
    await v.tick(chile("2026-11-26", 10));
    ins.run("a", 7, chile("2026-11-26", 10, 1), "dificil");
    ins.run("b", 4, chile("2026-11-26", 10, 1), "dificil"); // menos de 5: no
    ins.run("c", 9, chile("2026-11-26", 10, 1), "media"); // no es la difícil: no
    await v.tick(chile("2026-11-26", 10, 2));
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.bot).toBe("rin");
    expect(enviados[0]!.canal).toBe("#general");
    expect(enviados[0]!.texto).toContain("<@a> racha de 7 en la trivia difícil · va 2.º en la Soberbia"); // «viejo» (9) cuenta en la tabla aunque no se comente
    await v.tick(chile("2026-11-26", 10, 3));
    expect(enviados).toHaveLength(1); // no repite
  });

  it("Nemesis comenta los duelos en su canal, nunca al Vocaloid que gana, y respeta el tope por Papu", async () => {
    const { db, v, enviados } = vigia();
    await v.tick(chile("2026-12-10", 10));
    const nem = db.prepare("INSERT INTO nemesis (id, retador, rival, apuesta, estado, ganador, creada_at, vence_at, terminada_at, casa, juego, canal) VALUES (?, ?, ?, 10, 'terminada', ?, 0, 0, ?, ?, 'ruleta', 'casino-id')");
    for (let i = 0; i < 4; i++) nem.run(`n${i}`, "a", "b", "a", chile("2026-12-10", 10, 1), 0);
    nem.run("v1", "bot", "c", "bot", chile("2026-12-10", 10, 1), 1);
    await v.tick(chile("2026-12-10", 10, 2));
    expect(enviados.map((e) => `${e.bot}@${e.canal}`)).toEqual(["gumi@casino-id", "gumi@casino-id"]); // tope de 2 en la prueba
    expect(enviados[0]!.texto).toContain("le ganó a <@b> en Némesis");
  });
});
