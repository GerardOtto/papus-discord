// Pensión por divorcio (GyroP, 1 dic. 2026; PLAN §3.2): monto que se multiplica en el mes, soborno a Gallerian,
// cuotas diarias, embargo de Neru sobre lo que entra y el acumulado que se lleva el próximo espos@.
import { describe, expect, it } from "vitest";
import { duracionTexto, fotoRotaGif, reciboPng } from "../src/bodas/divorcio-images";
import { renderWeddingBanner } from "../src/bodas/banner";
import { PensionService } from "../src/bodas/pension";
import { acreedoraDe, comidaTexto, costoSoborno, loadRiddles, loadWeddingSettings, pensionMonto, pensionSobornada, pensionVencida, rolDeudor } from "../src/bodas/rules";
import { WeddingService } from "../src/bodas/service";
import { CoinService } from "../src/coins/service";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { DeckStore } from "../src/phrases/deck";
import { memDb, seededRng } from "./helpers";

const S = loadWeddingSettings();
const P = S.pension!;
const H = 3_600_000;
// 13:00 de México (ya pasó la hora de cobro de ese día).
const T0 = Date.parse("2026-12-01T13:00:00-06:00");

function make(rnd = () => 0.99, settings = S) {
  const db = memDb();
  let t = T0;
  const now = () => t;
  const w = new WeddingService({ db, settings, riddles: loadRiddles(), decks: new DeckStore(db, seededRng(3)), now });
  const coins = new CoinService({ db, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: "America/Santiago", now });
  const pen = new PensionService({ db, settings, coins, now, rnd });
  coins.retener = (u, n) => pen.embargo(u, n);
  return { db, w, coins, pen, at: (x: number) => (t = x), advance: (ms: number) => (t += ms), now };
}

/** Se casa y se divorcia al rato. */
function divorciar(x: ReturnType<typeof make>, user = "a", bot: "teto" | "kaito" | "miku" = "teto", soborno = false) {
  x.w.marry(bot, user, "karin", 500);
  x.advance(H);
  const done = x.w.divorce(user)!;
  return x.pen.crear(done, soborno);
}

describe("reglas de la pensión", () => {
  it("decisiones de GyroP: 100 el primer divorcio del mes, ×2 cada uno más, con tope", () => {
    expect([1, 2, 3, 4].map((n) => pensionMonto(P, n))).toEqual([100, 200, 400, 800]);
    expect(pensionMonto(P, 30)).toBe(P.tope);
  });

  it("soborno: gratis (GyroP, 1 dic.), 30 % de que la Vocaloid se entere; baja a la mitad o se duplica", () => {
    expect(costoSoborno(P, 100)).toBe(0);
    expect(P.soborno.descubre).toBe(0.3);
    expect(costoSoborno({ ...P, soborno: { porcentaje: 0.3, descubre: 0.3 } }, 100)).toBe(30);
    expect(pensionSobornada(100, false)).toBe(50);
    expect(pensionSobornada(100, true)).toBe(200);
  });

  it("3 cuotas: lo vencido sube una cuota por día y no pasa del total", () => {
    expect([0, 1, 2, 3].map((d) => pensionVencida(P, 100, d))).toEqual([34, 68, 100, 100]);
  });

  it("la pensión se cuenta en la comida de cada candidato; Kaito la cobra Piña", () => {
    expect(comidaTexto(P, "teto", 120)).toBe("12 baguettes");
    expect(comidaTexto(P, "mango", 10)).toBe("1 mango");
    expect(comidaTexto(P, "luka", 35)).toBe("4 latas de atún");
    expect(acreedoraDe(S, "kaito")).toBe("Piña");
    expect(acreedoraDe(S, "teto")).toBe("Teto");
    for (const id of Object.keys(S.chicas)) expect(P.comida[id as "teto"], id).toBeDefined();
  });

  it("rol de deudor@ con su comida; desde el 3.er divorcio del mes, Divorciador@ serial", () => {
    expect(rolDeudor(P, "teto", 1)).toBe("🥖 Deudor@ de baguettes");
    expect(rolDeudor(P, "teto", 3)).toBe("🏃 Divorciador@ serial");
  });
});

describe("PensionService", () => {
  it("cada divorcio del mes duplica la pensión; el mes siguiente vuelve a empezar", () => {
    const x = make();
    expect(x.pen.cotizar("a").monto).toBe(100);
    expect(divorciar(x).pension.total).toBe(100);
    x.advance(5 * 24 * H);
    expect(x.pen.cotizar("a")).toMatchObject({ n: 2, monto: 200 });
    expect(divorciar(x, "a", "miku").pension.total).toBe(200);
    x.at(Date.parse("2027-01-05T13:00:00-06:00"));
    expect(x.pen.cotizar("a").monto).toBe(100);
  });

  it("cobra la cuota del día de sus Shaulitas y lo junta para el próximo espos@ de la Vocaloid", () => {
    const x = make();
    x.coins.adjust("a", "monedas", 1000, "prueba");
    const { pension } = divorciar(x);
    const c = x.pen.cobrar(pension.id)!;
    expect(c).toMatchObject({ cobrado: 34, saldo: 66, atrasado: 0, saldada: false });
    expect(x.coins.wallet("a").monedas).toBe(966);
    expect(x.pen.acumulado("teto")).toBe(34);
    // El mismo día no vuelve a cobrar.
    expect(x.pen.porCobrar()).toEqual([]);
    // Al día siguiente, después de la hora de cobro, otra cuota; al tercero, saldada.
    x.advance(24 * H);
    expect(x.pen.porCobrar().map((p) => p.id)).toEqual([pension.id]);
    expect(x.pen.cobrar(pension.id)).toMatchObject({ cobrado: 34, saldo: 32 });
    x.advance(24 * H);
    expect(x.pen.cobrar(pension.id)).toMatchObject({ cobrado: 32, saldo: 0, saldada: true });
    expect(x.pen.deudas("a")).toEqual([]);
    expect(x.pen.acumulado("teto")).toBe(100);
    // El nuevo espos@ de Teto se lleva lo que pagó su ex.
    expect(x.pen.entregarAcumulado("teto", "b")).toBe(100);
    expect(x.coins.wallet("b").monedas).toBe(100);
    expect(x.pen.acumulado("teto")).toBe(0);
    expect(x.pen.entregarAcumulado("teto", "b")).toBe(0);
  });

  it("sin Shaulitas, Neru embarga la mitad de lo que gana hasta ponerse al día (y no más de lo vencido)", () => {
    const x = make();
    const { pension } = divorciar(x);
    expect(x.pen.cobrar(pension.id)).toMatchObject({ cobrado: 0, atrasado: 34 });
    x.coins.adjust("a", "monedas", 40, "trivia");
    expect(x.coins.wallet("a").monedas).toBe(20);
    expect(x.pen.get(pension.id)).toMatchObject({ pagado: 20, embargado: 20 });
    x.coins.adjust("a", "monedas", 100, "pelea");
    // Solo faltaban 14 de lo vencido hoy: lo demás es suyo.
    expect(x.coins.wallet("a").monedas).toBe(20 + 86);
    expect(x.pen.get(pension.id)!.pagado).toBe(34);
    x.coins.adjust("a", "monedas", 50, "trivia");
    expect(x.pen.get(pension.id)!.pagado).toBe(34);
    // El recibo del día siguiente cuenta lo embargado desde el anterior y descuenta la nueva cuota de sus Shaulitas.
    x.advance(24 * H);
    expect(x.pen.cobrar(pension.id)).toMatchObject({ cobrado: 34, embargado: 34 });
    expect(x.pen.acumulado("teto")).toBe(68);
  });

  it("soborno cubierto: gratis, aunque no tenga Shaulitas, y la pensión baja a la mitad", () => {
    const x = make(() => 0.99);
    expect(x.pen.puedeSobornar("a")).toBe(true);
    const r = divorciar(x, "a", "teto", true);
    expect(r.costoSoborno).toBe(0);
    expect(r.pension).toMatchObject({ total: 50, soborno: "cubierto" });
    expect(x.coins.wallet("a").monedas).toBe(0);
  });

  it("si el soborno volviera a costar, se cobra al sobornar", () => {
    const x = make(() => 0.99, { ...S, pension: { ...P, soborno: { porcentaje: 0.3, descubre: 0.3 } } });
    x.coins.adjust("a", "monedas", 500, "prueba");
    const r = divorciar(x, "a", "teto", true);
    expect(r.costoSoborno).toBe(30);
    expect(x.coins.wallet("a").monedas).toBe(470);
  });

  it("soborno descubierto: la Vocaloid se entera y la pensión se duplica", () => {
    const x = make(() => 0.01);
    x.coins.adjust("a", "monedas", 500, "prueba");
    expect(divorciar(x, "a", "teto", true).pension).toMatchObject({ total: 200, soborno: "descubierto" });
  });

  it("si costara y no le alcanzan las Shaulitas, va sin soborno", () => {
    const x = make(() => 0.99, { ...S, pension: { ...P, soborno: { porcentaje: 0.3, descubre: 0.3 } } });
    expect(x.pen.puedeSobornar("a")).toBe(false);
    expect(divorciar(x, "a", "teto", true)).toMatchObject({ costoSoborno: null, pension: { total: 100, soborno: null } });
  });

  it("antes de la hora de cobro no se cobra el día nuevo", () => {
    const x = make();
    const { pension } = divorciar(x);
    x.pen.cobrar(pension.id);
    x.at(Date.parse("2026-12-02T11:00:00-06:00"));
    expect(x.pen.porCobrar()).toEqual([]);
    x.at(Date.parse("2026-12-02T12:30:00-06:00"));
    expect(x.pen.porCobrar()).toHaveLength(1);
  });
});

describe("imágenes del divorcio", () => {
  it("duración legible", () => {
    expect(duracionTexto(3 * H + 12 * 60_000)).toBe("3 h 12 min");
    expect(duracionTexto(11 * 60_000)).toBe("11 min");
    expect(duracionTexto(20_000)).toBe("20 s");
  });

  it("la foto rota es un GIF y el recibo un PNG", async () => {
    const banner = await renderWeddingBanner({
      style: 0,
      bride: { name: "Teto", color: "#e0485a", figure: null },
      crowd: [],
      papu: { name: "karin", avatar: null },
      role: "❤️ Espos@ de Teto",
      before: { level: 5, into: 10, needed: 100 },
      after: { level: 6, into: 5, needed: 120, max: 99, tier: 0, rankName: "Papu" },
      gained: 95,
      multiplier: 1,
      date: "1 dic. 2026",
      seed: 1,
    });
    const gif = await fotoRotaGif({ banner, duracion: "11 min", record: "¡Nuevo récord del servidor!" });
    expect(gif.subarray(0, 6).toString()).toBe("GIF89a");
    const png = await reciboPng({ papu: "karin", acreedora: "Piña", cuota: "Cuota 1 de 3", comida: "4 helados", cobrado: 34, embargado: 0, saldo: 66, saldada: false, fecha: "1 dic. 2026", neru: null });
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  }, 30_000);
});

describe("abandono (6 dic. 2026)", () => {
  it("cuando la Vocaloid lo deja por ignorarla, no cuenta como divorcio del mes (no sube la pensión)", () => {
    const x = make();
    x.w.marry("teto", "a", "Karin", 0, x.now());
    x.advance(S.abandono!.horas * H);
    expect(x.w.abandonos().map((a) => a.kind)).toEqual(["abandono"]);
    expect(x.pen.divorciosMes("a")).toBe(0);
    x.w.marry("miku", "a", "Karin", 0, x.now());
    x.w.divorce("a");
    expect(x.pen.divorciosMes("a")).toBe(1);
  });
});
