import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { CoinService } from "../src/coins/service";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { aplicar, elegidos, snapshot, type Eleccion } from "../src/coins/tarjeta-web";
import { TarjetaWeb } from "../src/discord/tarjeta-web";
import { LevelStore } from "../src/levels/store";
import { sqliteSql } from "../src/cloud/sql";
import { leerEleccion, MAX_PEDIDOS, tarjeta } from "../worker/src/tarjeta/api";
import { memDb } from "./helpers";

const ROOT = path.resolve(import.meta.dirname, "..");
const CLAVE = "clave-de-prueba-123";
const PAPU = "123456789012345678";
const CAT = loadCatalog();

function worker(now: () => number) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(path.join(ROOT, "worker/schema.sql"), "utf8"));
  const deps = { sql: sqliteSql(db), clave: CLAVE, now };
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) =>
    (await tarjeta(new Request(String(url), init), deps)) ?? new Response("no", { status: 404 })) as typeof fetch;
  return { db, deps, fetchFn };
}

function bot(fetchFn: typeof fetch, now: () => number) {
  const db = memDb();
  const coins = new CoinService({ db, settings: loadCoinSettings(), catalog: CAT, timeZone: "America/Santiago", now });
  const store = new LevelStore(db);
  const web = new TarjetaWeb({
    coins,
    store,
    cardData: async () => ({
      name: "Papu", avatar: null, level: 5, max: 99, prestige: 0, into: 1, needed: 10, tier: 1, rankName: "Demo", position: 1,
      quota: null, frase: null, accent: "#3355AA", background: null, multiplier: 1,
    }),
    founder: () => null,
    tituloPropio: () => "La reina del puerro",
    base: "https://web.test",
    clave: CLAVE,
    fetch: fetchFn,
    now,
  });
  return { coins, store, web };
}

const borde = CAT.find((o) => o.tipo === "borde" && o.origen === "arte")!;
const otroBorde = CAT.find((o) => o.tipo === "borde" && o.origen === "arte" && o.id !== borde.id)!;
const insignias = CAT.filter((o) => o.tipo === "insignia" && o.rareza === "comun").slice(0, 4);
const vacio = (): Eleccion => ({ fondo: null, borde: null, barra: null, nombre: null, aro: null, titulo: null, insignias: [], lado: "izquierda" });

describe("personalizar la tarjeta en la web", () => {
  it("la página solo puede pedir ids con forma válida (y hasta 4 insignias; el bot recorta a 3 sin membresía)", () => {
    expect(leerEleccion({ borde: "aro-simple", insignias: ["a", "b"], lado: "derecha" })).toMatchObject({ borde: "aro-simple", lado: "derecha" });
    expect(leerEleccion({ borde: "<script>" })).toBeNull();
    expect(leerEleccion({ insignias: ["a", "b", "c", "d"] })).not.toBeNull();
    expect(leerEleccion({ insignias: ["a", "b", "c", "d", "e"] })).toBeNull();
    expect(leerEleccion("hola")).toBeNull();
  });

  it("solo aplica lo que el Papu tiene y del tipo correcto", () => {
    const { coins } = bot(worker(() => 0).fetchFn, () => 0);
    coins.grant(PAPU, borde.id, "prueba");
    coins.grant(PAPU, insignias[0]!.id, "prueba");
    const e = { ...vacio(), borde: otroBorde.id, fondo: borde.id, insignias: [insignias[0]!.id, insignias[1]!.id] };
    expect(elegidos(coins, PAPU, e).descartados.sort()).toEqual([otroBorde.id, borde.id, insignias[1]!.id].sort());
    aplicar(coins, PAPU, { ...e, borde: borde.id });
    expect(coins.equipped(PAPU).get("borde")?.id).toBe(borde.id);
    expect(coins.equipped(PAPU).get("fondo")).toBeUndefined();
    expect(coins.equipped(PAPU).get("insignia1")?.id).toBe(insignias[0]!.id);
    expect(snapshot(coins, PAPU, "Papu", null).objetos.map((o) => o.id).sort()).toEqual([borde.id, insignias[0]!.id].sort());
  });

  it("el cuarto espacio de insignias solo con maxInsignias 4 (membresía Baguette o más)", () => {
    const { coins } = bot(worker(() => 0).fetchFn, () => 0);
    for (const o of insignias) coins.grant(PAPU, o.id, "prueba");
    const e = { ...vacio(), insignias: insignias.map((o) => o.id) };
    aplicar(coins, PAPU, e);
    expect(coins.equipped(PAPU).has("insignia4")).toBe(false);
    expect(snapshot(coins, PAPU, "Papu", null).maxInsignias).toBe(3);
    aplicar(coins, PAPU, e, 4);
    expect(coins.equipped(PAPU).get("insignia4")?.id).toBe(insignias[3]!.id);
    expect(snapshot(coins, PAPU, "Papu", null, 4).equipado.insignias).toHaveLength(4);
  });

  it("de punta a punta: enlace con lo necesario para dibujar, guardar y el enlace vence", async () => {
    let t = 1_800_000_000_000;
    const now = () => t;
    const w = worker(now);
    const { coins, store, web } = bot(w.fetchFn, now);
    coins.grant(PAPU, borde.id, "prueba");
    const url = await web.abrir(PAPU, "Ana");
    const tok = new URL(url).searchParams.get("t")!;
    expect(tok.length).toBeGreaterThanOrEqual(40);
    const page = (p: string, init?: RequestInit) => w.fetchFn(`https://web.test/tarjeta/api/s/${tok}${p}`, init);

    // Plan del 10 dic. 2026: la página dibuja la tarjeta; la sesión trae los datos, no una imagen ya dibujada.
    const datos = (await (await page("")).json()) as { nombre: string; objetos: { id: string }[]; tarjeta?: string; dibujo: { card: { level: number; avatar?: unknown }; avatar: null; tituloPropio: string } };
    expect(datos.nombre).toBe("Ana");
    expect(datos.objetos.map((o) => o.id)).toEqual([borde.id]);
    expect(datos.tarjeta).toBeUndefined();
    expect(datos.dibujo).toMatchObject({ card: { level: 5 }, avatar: null, tituloPropio: "La reina del puerro" });
    expect(datos.dibujo.card.avatar).toBeUndefined();

    // La vista previa ya no se le pide al bot.
    const pedir = async (tipo: string, eleccion: Eleccion) =>
      ((await (await page("/pedido", { method: "POST", body: JSON.stringify({ tipo, eleccion }) })).json()) as { id: number }).id;
    expect((await page("/pedido", { method: "POST", body: JSON.stringify({ tipo: "vista", eleccion: vacio() }) })).status).toBe(400);

    // Guardar: lo pone (y el lado), pero no lo que no tiene.
    const g = await pedir("guardar", { ...vacio(), borde: borde.id, fondo: otroBorde.id, lado: "derecha" });
    expect(await web.tick()).toBe(1);
    expect(((await (await page(`/pedido/${g}`)).json()) as { mensaje: string }).mensaje).toMatch(/Guardado.*no se pusieron/);
    expect(coins.equipped(PAPU).get("borde")?.id).toBe(borde.id);
    expect(coins.equipped(PAPU).get("fondo")).toBeUndefined();
    expect(store.get(PAPU).card.lado).toBe("derecha");
    const despues = (await (await page("")).json()) as { nombre: string; equipado: Eleccion };
    expect(despues).toMatchObject({ nombre: "Ana", equipado: { borde: borde.id, lado: "derecha" } });

    // A los 30 min el enlace vence.
    t += 31 * 60_000;
    expect((await page("")).status).toBe(410);
  });

  it("la API del bot pide la clave; la página no puede apilar pedidos", async () => {
    const t = 1_800_000_000_000;
    const w = worker(() => t);
    const sin = await w.fetchFn("https://web.test/tarjeta/api/pendientes", { headers: { "x-papus-clave": "otra" } });
    expect(sin.status).toBe(401);
    const s = await w.fetchFn("https://web.test/tarjeta/api/sesion", {
      method: "POST",
      headers: { "x-papus-clave": CLAVE },
      body: JSON.stringify({ papu: PAPU, datos: { nombre: "Ana", objetos: [], equipado: vacio() } }),
    });
    const { token } = (await s.json()) as { token: string };
    const pedir = () => w.fetchFn(`https://web.test/tarjeta/api/s/${token}/pedido`, { method: "POST", body: JSON.stringify({ tipo: "guardar", eleccion: vacio() }) });
    expect((await pedir()).status).toBe(200);
    expect((await pedir()).status).toBe(429); // el anterior sigue pendiente
    expect((await w.fetchFn("https://web.test/tarjeta/api/s/token-que-no-existe-0123456789/pedido/1")).status).toBe(410);
    expect(MAX_PEDIDOS).toBeGreaterThan(10);
    // La página se sirve y no la indexan los buscadores.
    const html = await w.fetchFn("https://web.test/tarjeta/");
    expect(html.headers.get("x-robots-tag")).toBe("noindex");
    const texto = await html.text();
    expect(texto).toContain("/tarjeta/dibujo.js");
    expect(texto).not.toContain("Vista previa");
    // Sin estilos ni código dentro del HTML: la Actividad de Discord los bloquea (CSP); van en archivos aparte.
    expect(texto).not.toContain("<style>");
    expect(texto).not.toMatch(/<script type="module">\s*\S/);
    expect(texto).toContain('/tarjeta/editor.css');
    const css = await w.fetchFn("https://web.test/tarjeta/editor.css");
    expect(css.headers.get("content-type")).toContain("text/css");
    expect(await css.text()).toContain(".obj{");
    const js = await w.fetchFn("https://web.test/tarjeta/editor.js");
    expect(js.headers.get("content-type")).toContain("javascript");
    const codigo = await js.text();
    expect(codigo).toContain("const TIPOS=");
    // Deshacer (10 dic. 2026): todo o solo la ranura que se mira.
    expect(codigo).toContain("↩️ Deshacer todo");
    expect(codigo).toContain("deshacer-ranura");
  });

  it("«Probar» de la tienda: la sesión trae el objeto aunque no lo tenga, y guardar no lo pone", async () => {
    const t = 1_800_000_000_000;
    const w = worker(() => t);
    const { coins, web } = bot(w.fetchFn, () => t);
    const url = await web.abrir(PAPU, "Ana", { probar: otroBorde.id });
    const tok = new URL(url).searchParams.get("t")!;
    const page = (p: string, init?: RequestInit) => w.fetchFn(`https://web.test/tarjeta/api/s/${tok}${p}`, init);
    const datos = (await (await page("")).json()) as { probar: { id: string; tiene: boolean } };
    expect(datos.probar).toMatchObject({ id: otroBorde.id, tiene: false });
    await page("/pedido", { method: "POST", body: JSON.stringify({ tipo: "guardar", eleccion: { ...vacio(), borde: otroBorde.id } }) });
    await web.tick();
    expect(coins.equipped(PAPU).get("borde")).toBeUndefined();
  });
});

describe("filtros de la lista de objetos (28 nov. 2026)", () => {
  it("cada objeto trae rareza, personajes y temporada, y vienen sus nombres", async () => {
    const { loadCatalog } = await import("../src/coins/rules");
    const { snapshot } = await import("../src/coins/tarjeta-web");
    const cat = loadCatalog();
    const conPersonaje = cat.find((o) => o.personajes?.includes("adachirei"))!;
    const own = new Set([conPersonaje.id, cat[0]!.id]);
    const s = snapshot({ catalog: cat, owned: () => own, equipped: () => new Map() }, "x", "Ana", null);
    expect(s.objetos.find((o) => o.id === conPersonaje.id)).toMatchObject({ personajes: expect.arrayContaining(["adachirei"]), temporada: conPersonaje.temporada });
    expect(s.nombres.personajes.adachirei).toBe("Adachi Rei");
    expect(Object.keys(s.nombres.rarezas).length).toBeGreaterThan(0);
    expect(s.nombres.temporadas[conPersonaje.temporada]).not.toBe(conPersonaje.temporada); // el nombre, no el id
  });
});

describe("filtro «No obtenidos» (2 dic. 2026)", () => {
  it("faltan trae todo el catálogo que no tiene, sin repetir lo que tiene, y sus nombres para los filtros", async () => {
    const { loadCatalog } = await import("../src/coins/rules");
    const { snapshot } = await import("../src/coins/tarjeta-web");
    const cat = loadCatalog();
    const own = new Set([cat[0]!.id, cat[1]!.id]);
    const s = snapshot({ catalog: cat, owned: () => own, equipped: () => new Map() }, "x", "Ana", null);
    expect(s.objetos.map((o) => o.id)).toEqual([cat[0]!.id, cat[1]!.id]);
    expect(s.faltan).toHaveLength(cat.length - 2);
    expect(s.faltan.some((o) => own.has(o.id))).toBe(false);
    for (const o of s.faltan) expect(s.nombres.temporadas[o.temporada]).toBeTruthy();
  });

  it("aunque la página pida un objeto que falta, no se pone", () => {
    const { coins } = bot(worker(() => 0).fetchFn, () => 0);
    const falta = snapshot(coins, PAPU, "Papu", null).faltan.find((o) => o.tipo === "borde")!;
    expect(elegidos(coins, PAPU, { ...vacio(), borde: falta.id }).descartados).toEqual([falta.id]);
  });

  it("la página trae el filtro y el «?» encima", async () => {
    const html = await (await worker(() => 1_800_000_000_000).fetchFn("https://web.test/tarjeta/editor.js")).text();
    expect(html).toContain("No obtenidos");
    expect(html).toContain('class="q">?</span>');
  });
});

describe("pre-sets de la tarjeta (9 dic. 2026)", () => {
  async function sesion(w: ReturnType<typeof worker>) {
    const s = await w.fetchFn("https://web.test/tarjeta/api/sesion", {
      method: "POST",
      headers: { "x-papus-clave": CLAVE },
      body: JSON.stringify({ papu: PAPU, datos: { nombre: "Ana", objetos: [], equipado: vacio() } }),
    });
    const { token } = (await s.json()) as { token: string };
    return (p: string, body?: unknown) =>
      w.fetchFn(`https://web.test/tarjeta/api/s/${token}${p}`, body === undefined ? undefined : { method: "POST", body: JSON.stringify(body) });
  }

  it("3 espacios por Papu: guardar, reemplazar, borrar; vienen con los datos de la sesión", async () => {
    let t = 1_800_000_000_000;
    const w = worker(() => t);
    const page = await sesion(w);
    expect(((await (await page("")).json()) as { presets: unknown[] }).presets).toEqual([null, null, null]);

    const e = { ...vacio(), borde: borde.id, insignias: insignias.slice(0, 2).map((o) => o.id), lado: "derecha" as const };
    const r = await page("/presets", { accion: "guardar", ranura: 2, eleccion: e });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { presets: unknown[] }).presets).toEqual([null, { ranura: 2, eleccion: e, actualizado_at: t }, null]);

    // Un respiro de 1 s entre cambios.
    expect((await page("/presets", { accion: "guardar", ranura: 1, eleccion: e })).status).toBe(429);
    t += 1000;
    await page("/presets", { accion: "guardar", ranura: 2, eleccion: { ...e, borde: otroBorde.id } });
    t += 1000;
    const datos = (await (await page("")).json()) as { presets: ({ eleccion: Eleccion } | null)[] };
    expect(datos.presets[1]?.eleccion.borde).toBe(otroBorde.id);

    expect((await page("/presets", { accion: "borrar", ranura: 2 })).status).toBe(200);
    expect(((await (await page("")).json()) as { presets: unknown[] }).presets).toEqual([null, null, null]);
  });

  it("rechaza espacios fuera de 1-3 y elecciones con ids raros; el enlace vencido no toca nada", async () => {
    let t = 1_800_000_000_000;
    const w = worker(() => t);
    const page = await sesion(w);
    expect((await page("/presets", { accion: "guardar", ranura: 4, eleccion: vacio() })).status).toBe(400);
    expect((await page("/presets", { accion: "guardar", ranura: 0, eleccion: vacio() })).status).toBe(400);
    expect((await page("/presets", { accion: "guardar", ranura: 1, eleccion: { borde: "<script>" } })).status).toBe(400);
    expect((await page("/presets", { accion: "hackear", ranura: 1 })).status).toBe(400);
    t += 31 * 60_000;
    expect((await page("/presets", { accion: "guardar", ranura: 1, eleccion: vacio() })).status).toBe(410);
    expect(w.db.prepare("SELECT COUNT(*) AS n FROM tarjeta_presets").get()).toEqual({ n: 0 });
  });

  it("la página trae la sección de pre-sets", async () => {
    const w = worker(() => 1_800_000_000_000);
    expect(await (await w.fetchFn("https://web.test/tarjeta/editor.js")).text()).toContain("presetsHtml");
  });
});
