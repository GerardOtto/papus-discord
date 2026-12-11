// Cajitas sorpresa de Navidad (GyroP, 10 dic. 2026; config/navidad.json, src/navidad/).
import { describe, expect, it } from "vitest";
import { loadMercadoSettings } from "../src/mercado/rules";
import { loadNavidadSettings, nombreCaja, premiosDe, validarNavidad, type NavidadSettings } from "../src/navidad/rules";
import { NavidadService } from "../src/navidad/service";
import { loadLevelSettings } from "../src/levels/rules";
import { LevelService } from "../src/levels/service";
import { Quota } from "../src/quota/quota";
import { missions, loadRouletteSettings } from "../src/ruleta/rules";
import { extrasDelDia } from "../src/ruleta/extras";
import { memDb, seededRng } from "./helpers";

const TZ = "America/Santiago";
const chile = (d: string, h = 15, m = 0) => Date.parse(`${d}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-03:00`);
const CONSUMIBLES = new Set(loadMercadoSettings().objetos.map((o) => o.id));
const S = loadNavidadSettings(undefined, CONSUMIBLES);

function setup(t0 = chile("2026-12-21"), settings: NavidadSettings = S) {
  const db = memDb();
  let now = t0;
  const levels = new LevelService({ db, settings: loadLevelSettings(), timeZone: TZ });
  const quota = new Quota(db, () => 3, TZ);
  const monedas: Record<string, number> = {};
  const sobres: string[] = [];
  const tiradas: string[] = [];
  const usos: string[] = [];
  const darObjeto = (u: string, id: string) => db.prepare("INSERT OR IGNORE INTO inventario (user_id, objeto_id, origen, at) VALUES (?, ?, 'test', 0)").run(u, id).changes > 0;
  const n = new NavidadService({
    db,
    settings,
    timeZone: TZ,
    coins: {
      adjust: (u, _b, c) => (monedas[u] = (monedas[u] ?? 0) + c),
      giveSobres: (u, t, k) => sobres.push(`${u}:${t}:${k}`),
      // Colección de mentira en la tabla real (el título de niños malos se busca en `inventario`).
      giftBadge: (u, id) => (darObjeto(u, id) ? { id } : null),
      grant: (u, id) => darObjeto(u, id),
      transferObjeto: (de, a, id) => db.prepare("UPDATE inventario SET user_id = ? WHERE user_id = ? AND objeto_id = ?").run(a, de, id).changes > 0,
    },
    levels,
    quota,
    roulette: { giftSpin: (u) => void tiradas.push(u) },
    mercado: { darUsos: (u, id, k) => (usos.push(`${u}:${id}:${k}`), true), byId: new Map([...CONSUMIBLES].map((id) => [id, { nombre: id, emoji: "🎒" }])) },
    now: () => now,
    rnd: seededRng(7),
  });
  return { db, n, levels, monedas, sobres, tiradas, usos, at: (t: number) => (now = t), get now() { return now; } };
}

describe("config de las cajitas", () => {
  it("carga: 4 tamaños, del 20 al 25 dic., se abren hasta el 1 ene. y los consumibles existen en el mercado", () => {
    expect(S.ganar).toEqual({ desde: "2026-12-20", hasta: "2026-12-25" });
    expect(S.vencen).toBe("2027-01-01");
    expect(Object.keys(S.cajas)).toEqual(["pequena", "mediana", "grande", "legendaria"]);
    expect(S.regalos.cada).toBe(3);
  });

  it("rechaza un consumible que no está en el mercado y una fabricación que no sube de tamaño", () => {
    const malo = structuredClone(S);
    malo.cajas.pequena.tabla.push({ tipo: "consumible", id: "no-existe", valor: 1, peso: 1 });
    expect(() => validarNavidad(malo, CONSUMIBLES)).toThrow(/no-existe/);
    const malo2 = structuredClone(S);
    malo2.fabricar.grande = { necesita: 3, da: "mediana" };
    expect(() => validarNavidad(malo2)).toThrow(/fabricar/);
  });

  it("nombres en singular y plural", () => {
    expect(nombreCaja(S, "pequena")).toBe("🎁 Cajita pequeña");
    expect(nombreCaja(S, "pequena", 3)).toBe("3 🎁 Cajitas pequeñas");
    expect(nombreCaja(S, "grande", 1)).toBe("1 🎄 Caja grande");
  });

  it("cada caja da tantos premios como dice su config", () => {
    const rnd = seededRng(1);
    for (const t of ["pequena", "mediana", "grande", "legendaria"] as const) expect(premiosDe(S, t, rnd)).toHaveLength(S.cajas[t].premios);
  });
});

describe("ganar, abrir y vencer", () => {
  it("solo se ganan del 20 al 25 dic. (hora de Chile)", () => {
    const x = setup(chile("2026-12-19", 23, 59));
    expect(x.n.dar("a", "pequena", 1, "test")).toBe(0);
    x.at(chile("2026-12-20", 0, 1));
    expect(x.n.dar("a", "pequena", 1, "test")).toBe(1);
    x.at(chile("2026-12-25", 23, 59));
    expect(x.n.dar("a", "pequena", 1, "test")).toBe(1);
    x.at(chile("2026-12-26", 0, 1));
    expect(x.n.dar("a", "pequena", 1, "test")).toBe(0);
    expect(x.n.de("a", "pequena").total).toBe(2);
  });

  it("abrir gasta una caja y da sus premios (XP, Shaulitas, sobres, cuota, tiradas o consumibles)", () => {
    const x = setup();
    x.n.dar("a", "legendaria", 2, "test");
    const r = x.n.abrir("a", "legendaria");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.premios).toHaveLength(4);
    expect(r.quedan).toBe(1);
    for (const p of r.premios) expect(p.texto).not.toBe("");
    const algo = Object.keys(x.monedas).length + x.sobres.length + x.tiradas.length + x.usos.length + r.premios.filter((p) => p.xp > 0 || p.premio.tipo === "cuota").length;
    expect(algo).toBeGreaterThan(0);
    expect(x.n.abrir("b", "legendaria")).toEqual({ ok: false, motivo: "sin_cajas" });
  });

  it("se abren después del 25 hasta el 1 ene.; el 2 ene. se borran", () => {
    const x = setup();
    x.n.dar("a", "pequena", 3, "test");
    x.at(chile("2027-01-01", 23));
    expect(x.n.abrir("a", "pequena").ok).toBe(true);
    x.at(chile("2027-01-02", 0, 1));
    expect(x.n.abrir("a", "pequena")).toEqual({ ok: false, motivo: "vencidas" });
    expect(x.n.vencer()).toBe(2);
    expect(x.db.prepare("SELECT COUNT(*) AS n FROM cajas").get()).toEqual({ n: 0 });
  });
});

describe("carbón y la lista de niños malos (11 dic. 2026)", () => {
  // Cajas que solo dan carbón, para no depender del azar.
  const soloCarbon = structuredClone(S);
  for (const c of Object.values(soloCarbon.cajas)) c.tabla = [{ tipo: "carbon", peso: 1 }];
  const tiene = (x: ReturnType<typeof setup>, u: string, id: string) => !!x.db.prepare("SELECT 1 FROM inventario WHERE user_id = ? AND objeto_id = ?").get(u, id);

  it("todas las cajas pueden dar carbón y la config apunta a la insignia y al título", () => {
    for (const c of Object.values(S.cajas)) expect(c.tabla.some((p) => p.tipo === "carbon")).toBe(true);
    expect(S.carbon).toEqual({ insignia: "insignia-carbon", titulo: "titulo-ninos-malos" });
  });

  it("el carbón no da nada; el primero trae la insignia y el título si nadie lo tiene", () => {
    const x = setup(undefined, soloCarbon);
    x.n.dar("a", "pequena", 2, "test");
    const r = x.n.abrir("a", "pequena");
    expect(r.ok && r.premios.map((p) => p.premio.tipo)).toEqual(["carbon"]);
    expect(r.ok && r.carbon).toEqual({ n: 1, total: 1, insignia: true, titulo: true, quitadoA: null });
    expect(x.monedas).toEqual({});
    expect(tiene(x, "a", "insignia-carbon") && tiene(x, "a", "titulo-ninos-malos")).toBe(true);
    const r2 = x.n.abrir("a", "pequena");
    expect(r2.ok && r2.carbon).toEqual({ n: 1, total: 2, insignia: false, titulo: false, quitadoA: null });
  });

  it("el título pasa a quien supera al dueño; en empate se queda", () => {
    const x = setup(undefined, soloCarbon);
    x.n.dar("a", "mediana", 1, "test"); // 2 carbones
    x.n.abrir("a", "mediana");
    x.n.dar("b", "mediana", 1, "test");
    const empate = x.n.abrir("b", "mediana");
    expect(empate.ok && empate.carbon).toMatchObject({ total: 2, insignia: true, titulo: false });
    expect(x.n.ninoMasMalo()).toBe("a");
    x.n.dar("b", "pequena", 1, "test");
    const supera = x.n.abrir("b", "pequena");
    expect(supera.ok && supera.carbon).toMatchObject({ total: 3, titulo: true, quitadoA: "a" });
    expect(x.n.ninoMasMalo()).toBe("b");
    expect(tiene(x, "a", "titulo-ninos-malos")).toBe(false);
    expect(tiene(x, "a", "insignia-carbon")).toBe(true);
    expect(x.n.listaNinosMalos()).toEqual([{ userId: "b", n: 3 }, { userId: "a", n: 2 }]);
  });
});

describe("regalar (premio secreto)", () => {
  it("cada 3 cajas propias regaladas a Papus que cuentan, una grande o legendaria", () => {
    const x = setup();
    x.n.dar("a", "pequena", 6, "test");
    const r1 = x.n.regalar("a", "b", "pequena", true);
    const r2 = x.n.regalar("a", "c", "pequena", true);
    expect(r1.ok && r1.bono).toBe(null);
    expect(r2.ok && r2.bono).toBe(null);
    const r3 = x.n.regalar("a", "b", "pequena", true);
    expect(r3.ok && ["grande", "legendaria"].includes(r3.bono!)).toBe(true);
    expect(x.n.de("b", "pequena")).toEqual({ propias: 0, recibidas: 2, total: 2 });
  });

  it("no cuentan: lo que te regalaron, lo que te llegó por intercambio ni lo que das a quien no cuenta", () => {
    const x = setup();
    x.n.dar("a", "pequena", 3, "test");
    for (let k = 0; k < 3; k++) x.n.regalar("a", "b", "pequena", false); // b no cuenta (cuenta nueva)
    expect(x.n.secreto("a")).toEqual({ cuentan: 0, bonos: 0 });
    // b se las pasa a c y c se las devuelve: no son suyas, no cuentan.
    for (let k = 0; k < 3; k++) x.n.regalar("b", "c", "pequena", true);
    for (let k = 0; k < 3; k++) x.n.regalar("c", "b", "pequena", true);
    expect(x.n.secreto("b").cuentan + x.n.secreto("c").cuentan).toBe(0);
    expect(x.n.regalar("a", "a", "pequena", true)).toEqual({ ok: false, motivo: "a_ti" });
  });

  it("regala primero las propias y abre primero las recibidas", () => {
    const x = setup();
    x.n.dar("a", "pequena", 1, "test");
    x.n.dar("b", "pequena", 1, "test");
    x.n.regalar("b", "a", "pequena", true);
    expect(x.n.de("a", "pequena")).toEqual({ propias: 1, recibidas: 1, total: 2 });
    x.n.abrir("a", "pequena");
    expect(x.n.de("a", "pequena")).toEqual({ propias: 1, recibidas: 0, total: 1 });
    x.n.dar("a", "pequena", 1, "test");
    x.n.regalar("a", "c", "pequena", true);
    expect(x.n.secreto("a").cuentan).toBe(1);
  });

  it("se puede regalar hasta el 1 ene. y el premio secreto llega igual", () => {
    const x = setup();
    x.n.dar("a", "pequena", 3, "test");
    x.at(chile("2026-12-30"));
    x.n.regalar("a", "b", "pequena", true);
    x.n.regalar("a", "b", "pequena", true);
    const r = x.n.regalar("a", "b", "pequena", true);
    expect(r.ok && r.bono).toBeTruthy();
  });
});

describe("fabricar e intercambiar", () => {
  it("3 pequeñas → 1 mediana; 3 medianas → 1 grande; la legendaria no se fabrica", () => {
    const x = setup();
    x.n.dar("a", "pequena", 7, "test");
    expect(x.n.fabricar("a", "pequena")).toEqual({ ok: true, da: "mediana", usadas: 3 });
    expect(x.n.fabricar("a", "pequena")).toEqual({ ok: true, da: "mediana", usadas: 3 });
    expect(x.n.fabricar("a", "pequena")).toEqual({ ok: false, motivo: "faltan" });
    expect(x.n.de("a", "mediana").propias).toBe(2);
    expect(x.n.fabricar("a", "legendaria")).toEqual({ ok: false, motivo: "no_se_fabrica" });
  });

  it("si usa alguna recibida, la fabricada también es recibida (no sirve para el premio secreto)", () => {
    const x = setup();
    x.n.dar("a", "pequena", 2, "test");
    x.n.dar("b", "pequena", 1, "test");
    x.n.regalar("b", "a", "pequena", true);
    x.n.fabricar("a", "pequena");
    expect(x.n.de("a", "mediana")).toEqual({ propias: 0, recibidas: 1, total: 1 });
  });

  it("se intercambian como un consumible «caja-<tamaño>» y llegan como recibidas", () => {
    const x = setup();
    x.n.dar("a", "grande", 2, "test");
    const extra = x.n.consumiblesExtra().find((e) => e.id === "caja-grande")!;
    expect(extra.usos("a")).toBe(2);
    expect(extra.transfer("a", "b", 3)).toBe(false);
    expect(extra.transfer("a", "b", 2)).toBe(true);
    expect(x.n.de("b", "grande")).toEqual({ propias: 0, recibidas: 2, total: 2 });
  });
});

describe("misiones y raid", () => {
  it("cada misión de la ruleta cumplida en Navidad da una cajita pequeña", () => {
    const x = setup();
    expect(x.n.porMisiones("a", 2)).toBe("pequena");
    expect(x.n.de("a", "pequena").total).toBe(2);
    x.at(chile("2026-12-26"));
    expect(x.n.porMisiones("a", 1)).toBe(null);
  });

  it("la raid acertada da una mediana a cada uno", () => {
    const x = setup();
    expect(x.n.porRaid(["a", "b"])).toBe("mediana");
    expect(x.n.de("b", "mediana").total).toBe(1);
  });
});

describe("regalos bajo el árbol y Nochebuena", () => {
  it("20 al día entre las 9 y las 24 de México, solo del 20 al 25", () => {
    const x = setup(Date.parse("2026-12-21T08:00:00-06:00"));
    const horas = x.n.horasDeHoy();
    expect(horas).toHaveLength(20);
    for (const h of horas) {
      expect(h).toBeGreaterThanOrEqual(Date.parse("2026-12-21T09:00:00-06:00"));
      expect(h).toBeLessThan(Date.parse("2026-12-22T00:00:00-06:00"));
    }
    expect(x.n.horasDeHoy()).toEqual(horas); // quedan guardadas
    x.at(Date.parse("2026-12-26T12:00:00-06:00"));
    expect(x.n.horasDeHoy()).toEqual([]);
  });

  it("suelta las que tocan de a una; el primero se la lleva y hay tope por Papu al día", () => {
    const x = setup(Date.parse("2026-12-21T08:00:00-06:00"));
    const horas = x.n.horasDeHoy();
    expect(x.n.proximaSuelta()).toBe(null);
    x.at(horas[0]! + 1000);
    const p = x.n.proximaSuelta(x.now, new Set(["teto", "miku"]))!;
    expect(["teto", "miku"]).toContain(p.bot);
    const s = x.n.crearSuelta("suelta", p.bot, "canal", "pequena");
    expect(x.n.tomar(s.id, "a")).toMatchObject({ ok: true, caja: "pequena" });
    expect(x.n.tomar(s.id, "b")).toEqual({ ok: false, motivo: "tomada" });
    for (let k = 1; k < S.sueltas!.maxPorPapuDia; k++) x.n.tomar(x.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a");
    expect(x.n.tomar(x.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a")).toEqual({ ok: false, motivo: "tope" });
    const tarde = x.n.crearSuelta("suelta", "teto", "c", "grande");
    x.at(x.now + 31 * 60_000);
    expect(x.n.tomar(tarde.id, "b")).toEqual({ ok: false, motivo: "vencida" });
    expect(x.n.vencidas().map((v) => v.id)).toContain(tarde.id);
  });

  it("el tope de regalos se reinicia a medianoche de Chile y con reinicioTope", () => {
    const su = { ...S.sueltas!, maxPorPapuDia: 1 };
    const x = setup(chile("2026-12-21", 23, 50), { ...S, sueltas: su });
    expect(x.n.tomar(x.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a")).toMatchObject({ ok: true });
    expect(x.n.tomar(x.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a")).toEqual({ ok: false, motivo: "tope" });
    x.at(chile("2026-12-22", 0, 5)); // en México todavía es el 21
    expect(x.n.tomar(x.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a")).toMatchObject({ ok: true });
    const y = setup(chile("2026-12-21", 10), { ...S, sueltas: { ...su, reinicioTope: new Date(chile("2026-12-21", 12)).toISOString() } });
    expect(y.n.tomar(y.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a")).toMatchObject({ ok: true });
    y.at(chile("2026-12-21", 13));
    expect(y.n.tomar(y.n.crearSuelta("suelta", "teto", "c", "pequena").id, "a")).toMatchObject({ ok: true });
  });

  it("«Aleatorio» de /cajas soltar sale de los pesos de 'aleatorio'", () => {
    const x = setup(chile("2026-12-21"), { ...S, sueltas: { ...S.sueltas!, aleatorio: [{ caja: "legendaria", peso: 1 }] } });
    expect(x.n.cajaAleatoria()).toBe("legendaria");
  });

  it("Nochebuena: a las 00:00 de México, los 10 primeros se llevan la grande y el resto la pequeña, una por Papu", () => {
    const x = setup(Date.parse("2026-12-24T23:59:00-06:00"));
    expect(x.n.nochebuenaAhora()).toBe(false);
    x.at(Date.parse("2026-12-25T00:00:30-06:00"));
    expect(x.n.nochebuenaAhora()).toBe(true);
    expect(x.n.nochebuenaAhora()).toBe(false); // una sola vez
    const s = x.n.crearSuelta("nochebuena", "teto", "general", "grande");
    for (let k = 1; k <= 10; k++) expect(x.n.tomar(s.id, `p${k}`)).toMatchObject({ ok: true, caja: "grande", puesto: k });
    expect(x.n.tomar(s.id, "p11")).toMatchObject({ ok: true, caja: "pequena", puesto: 11 });
    expect(x.n.tomar(s.id, "p1")).toEqual({ ok: false, motivo: "ya_tienes" });
    expect(x.n.de("p11", "pequena").total).toBe(1);
  });
});

describe("anuncio del evento", () => {
  it("sale desde las 00:00 del 20 dic. (Chile), una sola vez y sin el premio secreto", () => {
    const x = setup(chile("2026-12-19", 23, 59));
    expect(x.n.anuncioPendiente()).toBe(false);
    x.at(chile("2026-12-20", 0, 0));
    expect(x.n.anuncioPendiente()).toBe(true);
    x.n.anuncioHecho("123");
    expect(x.n.anuncioPendiente()).toBe(false);
    expect(S.anuncio!.texto.length).toBeLessThanOrEqual(2000);
    expect(S.anuncio!.texto).not.toMatch(/cada 3|secreto|3 regal/i);
  });
});

describe("misiones nuevas de la ruleta (10 dic. 2026)", () => {
  const R = loadRouletteSettings();
  const base = { vozMin: 0, mensajes: 0, subio: false, castigo: false };

  it("trivia, apostar y charlar siempre; regalar una cajita solo en Navidad", () => {
    const ids = (extra = {}) => missions(R, { ...base, ...extra }).map((m) => m.id);
    expect(ids()).toEqual(["voz", "mensajes", "nivel", "trivia", "apuesta", "charla"]);
    expect(ids({ regalos: 0 })).toContain("regalo");
    const m = missions(R, { ...base, aciertos: 12, apuestas: 1, charlas: 2, regalos: 1 });
    expect(Object.fromEntries(m.map((x) => [x.id, x.done]))).toMatchObject({ trivia: true, apuesta: true, charla: false, regalo: true });
  });

  it("lee de la base los aciertos, las apuestas, las charlas (sin bajar con el PC) y las cajitas regaladas", () => {
    const x = setup();
    const day = "2026-12-21";
    x.db.prepare("INSERT INTO trivia_partidas (user_id, day, racha, xp, fin, at) VALUES ('a', ?, 7, 0, 'fallo', ?), ('a', ?, 4, 0, 'fallo', ?)").run(day, x.now, day, x.now);
    x.db.prepare("INSERT INTO raid_boletos (raid, user_id, tipo, cantidad, cuota, at) VALUES ('r', 'a', 'equipo', 10, 2, ?)").run(x.now);
    x.db.prepare("INSERT INTO quota_usage (user_id, day, used) VALUES ('a', ?, 3)").run(day);
    x.n.dar("a", "pequena", 1, "test");
    x.n.regalar("a", "b", "pequena", true);
    const ex = extrasDelDia(x.db, TZ, S);
    expect(ex("a", day)).toEqual({ aciertos: 11, apuestas: 1, charlas: 3, regalos: 1 });
    x.db.prepare("UPDATE quota_usage SET used = 0 WHERE user_id = 'a'").run(); // PC de Adachi Rei
    expect(ex("a", day).charlas).toBe(3);
    expect(ex("a", "2026-12-28").regalos).toBe(null);
  });
});
