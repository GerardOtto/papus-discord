import { describe, expect, it } from "vitest";
import { renderCard } from "../src/levels/card";
import {
  eventEnd,
  levelFor,
  loadLevelSettings,
  messageXp,
  multiplierAt,
  nickWithLevel,
  passGate,
  progress,
  quotaFor,
  quotaWithTransition,
  rankFor,
  releaseWindows,
  stripNickTag,
  voiceXp,
  wordCount,
  xpToReach,
  xpCurvaContinua,
  xpConRendimiento,
  xpTramo,
  factorRendimiento,
  type LevelSettings,
} from "../src/levels/rules";
import { LevelService } from "../src/levels/service";
import { LevelStore } from "../src/levels/store";
import { StrikeStore } from "../src/moderation/strikes";
import { Quota } from "../src/quota/quota";
import { memDb } from "./helpers";
import { dayKey } from "../src/time";
import { kvGet } from "../src/db/database";

const TZ = "America/Santiago";
const S = loadLevelSettings();
// 21 de octubre de 2026, 12:00 en Chile (miercoles).
const NOON = new Date("2026-10-21T15:00:00Z");

describe("curva continua entre prestigios (23 nov. 2026)", () => {
  const gap = (l: number, p: number) => xpToReach(S, l + 1, p) - xpToReach(S, l, p);
  it("el prestigio 0 no cambia y el 1→2 del prestigio 1 cuesta más que el 98→99 del 0", () => {
    expect(xpToReach(S, 2, 0)).toBe(43);
    expect(gap(1, 1)).toBeGreaterThan(gap(98, 0));
    expect(gap(1, 2)).toBeGreaterThan(gap(98, 1));
    expect(xpToReach(S, 1, 3)).toBe(0);
    expect(levelFor(S, xpToReach(S, 52, 1), 1)).toBe(52);
    expect(levelFor(S, xpToReach(S, 52, 0), 1)).toBeLessThan(52);
  });

  it("la conversión conserva nivel y avance; el prestigio 0 queda igual", () => {
    const old = xpToReach(S, 52) + Math.floor(gap(52, 0) / 2);
    const nueva = xpCurvaContinua(S, old, 1);
    const p = progress(S, nueva, 1);
    expect(p.level).toBe(52);
    expect(p.into / p.needed).toBeCloseTo(0.5, 2);
    expect(xpCurvaContinua(S, 1234, 0)).toBe(1234);
  });

  it("el servicio convierte una sola vez a los prestigiados", () => {
    const db = memDb();
    const store = new LevelStore(db);
    store.raiseTo("p", 10);
    store.prestige("p");
    store.raiseTo("p", xpToReach(S, 52));
    store.raiseTo("cero", xpToReach(S, 30));
    const mk = () => new LevelService({ db, settings: S, timeZone: "America/Santiago", unranked: () => false });
    expect(mk().level("p")).toEqual({ level: 52, prestige: 1 });
    expect(mk().level("cero")).toEqual({ level: 30, prestige: 0 });
    const xp = store.get("p").xp;
    mk();
    expect(store.get("p").xp).toBe(xp);
  });
});

describe("curva de niveles", () => {
  it("empieza en 1, el 2 pide 43 XP y el maximo es 99", () => {
    expect(levelFor(S, 0)).toBe(1);
    expect(xpToReach(S, 2)).toBe(43);
    expect(levelFor(S, 42)).toBe(1);
    expect(levelFor(S, 43)).toBe(2);
    expect(levelFor(S, 10_000_000)).toBe(99);
  });

  it("cada nivel pide mas XP que el anterior", () => {
    for (let l = 2; l < 99; l++) expect(xpToReach(S, l + 1) - xpToReach(S, l)).toBeGreaterThan(xpToReach(S, l) - xpToReach(S, l - 1));
  });

  it("el avance dentro del nivel cuadra con la curva", () => {
    const p = progress(S, xpToReach(S, 10) + 5);
    expect(p).toEqual({ level: 10, into: 5, needed: xpToReach(S, 11) - xpToReach(S, 10) });
    expect(progress(S, 10_000_000)).toEqual({ level: 99, into: 1, needed: 1 });
  });

  it("rangos: Papu nuevo, honor en el 40 y Salon de la fama en el 99", () => {
    expect(rankFor(S, 1).nombre).toBe("Papu nuevo");
    expect(S.honor.nivel).toBe(40);
    expect(rankFor(S, S.honor.nivel)).toMatchObject({ nombre: "Papu de honor", estilo: 3 });
    expect(rankFor(S, 39).nombre).not.toBe("Papu de honor");
    expect(rankFor(S, 99)).toEqual({ index: S.rangos.length - 1, nombre: "Salón de la fama", estilo: 10 });
  });

  it("los rangos cambian cada 3 o 4 niveles hasta el 99 y su insignia nunca baja", () => {
    for (let i = 1; i < S.rangos.length; i++) {
      const [a, b] = [S.rangos[i - 1]!, S.rangos[i]!];
      expect(b.desde - a.desde, b.nombre).toBeGreaterThanOrEqual(3);
      expect(b.desde - a.desde, b.nombre).toBeLessThanOrEqual(5);
      expect(b.estilo, b.nombre).toBeGreaterThanOrEqual(a.estilo);
    }
    expect(new Set(S.rangos.map((r) => r.nombre)).size).toBe(S.rangos.length);
  });
});

describe("XP por mensaje", () => {
  it("cuenta solo palabras reales (sin enlaces, emojis personalizados ni menciones)", () => {
    expect(wordCount("hola <@123> mira https://youtu.be/x <:teto:999> 🥖 xd")).toBe(3);
    expect(wordCount("")).toBe(0);
  });

  it("un mensaje largo da mas que uno de una palabra, con tope", () => {
    expect(messageXp(S, "xd")).toBe(1);
    expect(messageXp(S, "qué buena canción")).toBe(3);
    expect(messageXp(S, "yo la escuché en el video de Teto ayer")).toBe(10);
    expect(messageXp(S, "palabra ".repeat(200))).toBe(14);
  });

  it("espera de 2 s entre mensajes y sin repetir los ultimos 3", () => {
    let g = passGate(S, { lastAt: 0, recent: [] }, "hola", 10_000)!;
    expect(g).not.toBeNull();
    expect(passGate(S, g, "otra cosa", 11_000)).toBeNull();
    expect(passGate(S, g, "HOLA ", 13_000)).toBeNull();
    g = passGate(S, g, "otra cosa", 13_000)!;
    expect(g.recent).toEqual(["otra cosa", "hola"]);
    // Solo imagen o sticker: no cuenta como repetido.
    g = passGate(S, g, "", 16_000)!;
    expect(passGate(S, g, "", 19_000)).not.toBeNull();
  });

  it("voz: xpPorPapu por cada otro Papu, 0 si estas solo, con tope", () => {
    expect(voiceXp(S, 0)).toBe(0);
    expect(voiceXp(S, 1)).toBeCloseTo(S.voz.xpPorPapu);
    expect(voiceXp(S, 4)).toBeCloseTo(4 * S.voz.xpPorPapu);
    expect(voiceXp(S, 50)).toBe(S.voz.maximoPorMinuto);
  });

  it("voz silenciado: lo de antes por 1,4 (decision de GyroP)", () => {
    expect(voiceXp(S, 5, true)).toBeCloseTo(5 * 1.4);
    expect(voiceXp(S, 50, true)).toBe(14);
  });

  it("voz: con 5 Papus en el nivel 50 se sube un nivel en unas 4 horas (decision de GyroP)", () => {
    const minutes = (xpToReach(S, 51) - xpToReach(S, 50)) / Math.round(voiceXp(S, 5));
    expect(minutes / 60).toBeGreaterThan(3.5);
    expect(minutes / 60).toBeLessThan(4.5);
  });
});

describe("eventos de XP", () => {
  const withWeekly: LevelSettings = { ...S, eventos: [{ nombre: "Prueba", multiplicador: 1.5, semanal: { dia: 3, desde: "11:00", hasta: "13:00" } }] };

  it("vale el mayor y no se suman", () => {
    expect(multiplierAt(S, NOON, TZ)).toBe(1);
    expect(multiplierAt(withWeekly, NOON, TZ)).toBe(1.5);
    expect(multiplierAt(withWeekly, NOON, TZ, [{ multiplicador: 2, hasta: NOON.getTime() + 1 }])).toBe(2);
    expect(multiplierAt(withWeekly, NOON, TZ, [{ multiplicador: 3, hasta: NOON.getTime() }])).toBe(1.5);
  });

  it("aniversario del servidor el 17 de octubre", () => {
    expect(multiplierAt(S, new Date("2027-10-17T15:00:00Z"), TZ)).toBe(3);
  });

  it("estreno de un video: ventana desde su hora de salida", () => {
    const [w] = releaseWindows(S, [{ at: NOON.getTime() }]);
    expect(w!.hasta - w!.desde!).toBe(S.estrenos!.horas * 3_600_000);
    expect(multiplierAt(S, new Date(NOON.getTime() - 60_000), TZ, [w!])).toBe(1);
    expect(multiplierAt(S, new Date(NOON.getTime() + 60_000), TZ, [w!])).toBe(S.estrenos!.multiplicador);
  });

  it("un evento semanal termina a su hora", () => {
    expect(eventEnd(withWeekly.eventos[0]!, NOON, TZ)).toBe(Date.parse("2026-10-21T13:00:00-03:00"));
  });
});

describe("cuota por nivel (regla 1: nada de pago la cambia)", () => {
  it("sube con el nivel y con prestigio es la de prestigio", () => {
    expect(quotaFor(S, 1, 0)).toBe(3);
    expect(quotaFor(S, 5, 0)).toBe(5);
    expect(quotaFor(S, S.honor.nivel, 0)).toBe(12);
    expect(quotaFor(S, 99, 0)).toBe(18);
    expect(quotaFor(S, 1, 1)).toBe(S.cuotaPrestigio);
  });

  it("los veteranos conservan 12 hasta el fin de la transicion", () => {
    const end = Date.parse(S.transicion!.hasta);
    expect(quotaWithTransition(S, 1, 0, true, new Date(end - 1))).toBe(12);
    expect(quotaWithTransition(S, 1, 0, true, new Date(end))).toBe(3);
    expect(quotaWithTransition(S, 1, 0, false, new Date(end - 1))).toBe(3);
  });

  it("la cuota usa el limite de cada Papu", () => {
    const q = new Quota(memDb(), (id) => (id === "alto" ? 8 : 3), TZ);
    expect(q.reserve("bajo", 5, NOON).units).toBe(3);
    expect(q.reserve("alto", 5, NOON).units).toBe(5);
    expect(q.limitFor("alto", NOON)).toBe(8);
  });
});

describe("apodo con nivel", () => {
  it("agrega y quita la etiqueta", () => {
    expect(nickWithLevel("karin", 57, 0)).toBe("karin ✦57");
    expect(nickWithLevel("karin ✦3", 4, 2)).toBe("karin ✯2✦4");
    expect(stripNickTag("karin ★2✦4")).toBe("karin");
    expect(stripNickTag("sin etiqueta")).toBe("sin etiqueta");
  });

  it("nunca pasa de 32 caracteres: acorta el nombre, no el nivel", () => {
    const n = nickWithLevel("a".repeat(40), 99, 12);
    expect([...n].length).toBe(32);
    expect(n.endsWith(" 🌟12✦99")).toBe(true);
  });
});

describe("rendimiento decreciente del día (23 nov. 2026)", () => {
  const R: LevelSettings = { ...S, rendimientoDiario: { tramos: [{ hasta: 3000, factor: 1 }, { hasta: 8000, factor: 0.6 }, { hasta: 20000, factor: 0.3 }, { factor: 0.1 }] } };

  it("el casual no lo nota y el tryhard sube mucho menos", () => {
    expect(xpConRendimiento(R, 2000)).toBe(2000);
    expect(xpConRendimiento(R, 8000)).toBe(6000);
    expect(xpConRendimiento(R, 20000)).toBe(9600);
    expect(xpConRendimiento(R, 175000)).toBe(25100);
    expect(factorRendimiento(R, 0)).toBe(1);
    expect(factorRendimiento(R, 9000)).toBe(0.3);
    expect(factorRendimiento(R, 1e6)).toBe(0.1);
  });

  it("de a poco da lo mismo que de una vez (sin error de redondeo)", () => {
    let bruta = 0, total = 0;
    for (let i = 0; i < 5000; i++) (total += xpTramo(R, bruta, 7)), (bruta += 7);
    expect(total).toBe(Math.round(xpConRendimiento(R, bruta)));
  });

  it("sin tramos vale entera", () => {
    expect(xpConRendimiento({ ...S, rendimientoDiario: undefined }, 50000)).toBe(50000);
  });

  it("el servicio aplica el tramo, después la membresía, y el sorteo no pasa por él", () => {
    const lv = new LevelService({ db: memDb(), settings: R, timeZone: TZ });
    const t = NOON.getTime();
    expect(lv.grant("a", 2500, t).xp).toBe(2500);
    expect(lv.grant("a", 1000, t).xp).toBe(500 + 300);
    expect(lv.grant("a", 1000, t, true).xp).toBe(1000);
    expect(lv.store.bruta("a", dayKey(new Date(t), TZ))).toBe(3500);
    lv.membershipBoost = () => 2;
    expect(lv.grant("b", 4000, t).xp).toBe((3000 + 600) * 2);
  });

  it("la XP de afuera (×0,5) va al final: después del tramo y de la membresía (10 dic. 2026)", () => {
    const lv = new LevelService({ db: memDb(), settings: { ...R, multiplicadorAfuera: 0.5 }, timeZone: TZ });
    const t = NOON.getTime();
    expect(lv.factorAfuera).toBe(0.5);
    lv.membershipBoost = () => 2;
    expect(lv.grant("a", 4000, t, false, lv.factorAfuera).xp).toBe((3000 + 600) * 2 * 0.5);
    // El tramo cuenta la XP bruta entera (el ×0,5 no la abarata).
    expect(lv.store.bruta("a", dayKey(new Date(t), TZ))).toBe(4000);
  });

  it("solo los juegos pasan por él: mensajes y voz dan su XP entera y no cuentan para los tramos (25 nov. 2026)", () => {
    const lv = new LevelService({ db: memDb(), settings: R, timeZone: TZ });
    let t = NOON.getTime();
    const day = dayKey(new Date(t), TZ);
    lv.grant("a", 9000, t); // juego: ya pasó al tramo ×0,3
    const antes = lv.store.get("a").xp;
    let ganada = 0;
    for (let i = 0; i < 5; i++) ganada += lv.onMessage("a", `mensaje numero ${i} con varias palabras aqui`, (t += 70_000)).base;
    expect(ganada).toBeGreaterThan(0);
    expect(lv.store.get("a").xp - antes).toBe(ganada); // entera, aunque el juego ya lo tenga en ×0,3
    expect(lv.store.bruta("a", day)).toBe(9000); // no suma a los tramos
    expect(lv.grant("a", 1000, t).xp).toBe(300); // el juego sigue en su tramo
  });

  it("recalcula una vez lo ganado hoy antes del parche, respetando la membresía", () => {
    const db = memDb();
    const now = Date.now();
    const day = dayKey(new Date(now), TZ);
    const viejo = new LevelStore(db);
    viejo.add("tryhard", 30000, day);
    viejo.add("casual", 1500, day);
    viejo.add("socio", 20000, day); // con membresía ×2: 10.000 brutos
    viejo.add("antes", 30000, "2026-11-22"); // antes de la trivia sin límite: no se toca
    const lv = new LevelService({ db, settings: R, timeZone: TZ });
    lv.membershipBoost = (id) => (id === "socio" ? 2 : 1);
    lv.grant("tryhard", 1000, now); // entre el arranque y el recalculo: ya va con su tramo (×0,1)
    expect(lv.store.get("tryhard").xp).toBe(30100);
    const { changes, subidos } = lv.recalcularRendimiento();
    expect(subidos.tryhard).toBe(levelFor(R, 30100) - levelFor(R, 100));
    expect(subidos.antes).toBeUndefined();
    expect(lv.store.get("tryhard").xp).toBe(10600 + 100);
    expect(lv.store.get("casual").xp).toBe(1500);
    expect(lv.store.get("antes").xp).toBe(30000);
    expect(lv.store.get("socio").xp).toBe((3000 + 3000 + 600) * 2);
    expect(lv.store.bruta("tryhard", day)).toBe(31000);
    expect(changes.find((c) => c.userId === "tryhard")!.to).toBeLessThan(changes.find((c) => c.userId === "tryhard")!.from);
    expect(lv.recalcularRendimiento().changes).toEqual([]);
    expect(JSON.parse(kvGet(db, "niveles:rendimiento-recalculo")!).hecho).toBe(true);
    // Un reinicio después no vuelve a recalcular.
    const otra = new LevelService({ db, settings: R, timeZone: TZ });
    expect(otra.recalcularRendimiento().changes).toEqual([]);
    expect(otra.store.get("tryhard").xp).toBe(10700);
  });
});

describe("LevelService", () => {
  const make = (excluded: string[] = []) => new LevelService({ db: memDb(), settings: S, timeZone: TZ, unranked: (id) => excluded.includes(id) });

  it("suma XP por mensaje y avisa al subir de nivel", () => {
    const lv = make();
    let t = NOON.getTime();
    let change = null;
    for (let i = 0; i < 20 && !change; i++) change = lv.onMessage("papu", `mensaje numero ${i} con varias palabras aqui`, (t += 3000)).change;
    expect(change).toMatchObject({ userId: "papu", from: 1, to: 2, rankUp: null, honor: false });
  });

  it("/estreno abre la XP multiplicada desde el anuncio, sin borrar los del calendario", () => {
    const lv = make();
    const t = NOON.getTime();
    lv.setReleases([{ title: "Del calendario", at: t + 10 * 3_600_000 }]);
    expect(lv.multiplier(new Date(t))).toBe(1);
    lv.setLaunched([{ title: "Triple Baka", at: t - 60_000 }]);
    expect(lv.multiplier(new Date(t))).toBe(S.estrenos!.multiplicador);
    expect(lv.activeRelease(t)?.title).toBe("Triple Baka");
    expect(lv.multiplier(new Date(t + S.estrenos!.horas * 3_600_000))).toBe(1);
    expect(lv.multiplier(new Date(t + 10 * 3_600_000 + 60_000))).toBe(S.estrenos!.multiplicador);
  });

  it("un estreno con XP propia (×2 por 12 h) dura lo suyo, y Miku anuncia el último que salió", () => {
    const lv = make();
    const t = NOON.getTime();
    lv.setReleases([
      { title: "Capítulo 5", at: t, multiplicador: 2, horas: 12 },
      { title: "Capítulo 6", at: t + 8 * 60_000, multiplicador: 2, horas: 12 },
    ]);
    expect(lv.activeRelease(t + 60_000)?.title).toBe("Capítulo 5");
    expect(lv.activeRelease(t + 10 * 60_000)).toMatchObject({ title: "Capítulo 6", window: { hasta: t + 8 * 60_000 + 12 * 3_600_000 } });
    expect(lv.multiplier(new Date(t + 11 * 3_600_000))).toBe(2);
    expect(lv.multiplier(new Date(t + 12 * 3_600_000 + 9 * 60_000))).toBe(1);
  });

  it("doble XP cuando un Vocaloid contesta", () => {
    const lv = make();
    const { base } = lv.onMessage("papu", "hola Teto como estas hoy", NOON.getTime());
    lv.onBotReply("papu", base, NOON.getTime());
    expect(lv.store.get("papu").xp).toBe(base * 2);
  });

  it("GyroP sube de nivel como todos (solo para verlo; el ranking no lo cuenta)", () => {
    const lv = make(["gyrop"]);
    expect(lv.onMessage("gyrop", "hola a todos los papus", NOON.getTime()).base).toBeGreaterThan(0);
    expect(lv.store.get("gyrop").xp).toBeGreaterThan(0);
    expect(lv.standings(() => true).map((s) => s.userId)).not.toContain("gyrop");
  });

  it("voz: XP solo con otros Papus en el canal", () => {
    const lv = make();
    const p = (id: string, muted = false) => ({ id, muted });
    lv.onVoiceMinute([[p("solo")], [p("a"), p("b"), p("c", true)]], NOON.getTime());
    expect(lv.store.get("solo").xp).toBe(0);
    expect(lv.store.get("a").xp).toBe(Math.round(voiceXp(S, 2)));
    // Silenciado: gana menos, pero cuenta para los demas.
    expect(lv.store.get("c").xp).toBe(Math.round(voiceXp(S, 2, true)));
    expect(lv.store.get("c").xp).toBeLessThan(lv.store.get("a").xp);
  });

  it("voz: tope de minutos por dia, que se renueva al dia siguiente", () => {
    const lv = make();
    const call = [{ id: "a", muted: false }, { id: "b", muted: true }];
    const max = S.voz.maximoMinutosDia!;
    for (let m = 0; m < max + 30; m++) lv.onVoiceMinute([call], NOON.getTime() + m * 60_000);
    expect(lv.store.get("a").xp).toBe(max * Math.round(voiceXp(S, 1)));
    expect(lv.store.get("b").xp).toBe(max * Math.round(voiceXp(S, 1, true)));
    const before = lv.store.get("a").xp;
    lv.onVoiceMinute([call], NOON.getTime() + 24 * 3_600_000);
    expect(lv.store.get("a").xp).toBeGreaterThan(before);
  });

  it("cruzar el nivel de honor lo anuncia una vez (sin estrellas)", () => {
    const lv = make();
    lv.store.raiseTo("papu", xpToReach(S, S.honor.nivel) - 1);
    const { change } = lv.onMessage("papu", "un mensaje largo para cruzar el nivel", NOON.getTime());
    expect(change).toMatchObject({ honor: true, rankUp: "Papu de honor", to: S.honor.nivel });
  });

  it("el rol de honor da al menos su piso (25) y no toca a quien ya esta mas arriba", () => {
    const lv = make();
    expect(lv.ensureHonor("papu")).toMatchObject({ to: S.honor.pisoRolManual });
    expect(lv.ensureHonor("papu")).toBeNull();
    lv.store.raiseTo("alto", xpToReach(S, 33));
    expect(lv.ensureHonor("alto")).toBeNull();
    expect(lv.level("alto").level).toBe(33);
  });

  it("un strike quita la XP del dia (solo la de ese dia)", () => {
    const lv = make();
    const ayer = NOON.getTime() - 86_400_000;
    lv.onMessage("papu", "mensaje de ayer con algunas palabras", ayer);
    const before = lv.store.get("papu").xp;
    lv.onMessage("papu", "mensaje de hoy con algunas palabras", NOON.getTime());
    lv.onStrike("papu", NOON.getTime());
    expect(lv.store.get("papu").xp).toBe(before);
  });

  it("los machetazos de Neru avisan a los niveles", () => {
    const db = memDb();
    const strikes = new StrikeStore(db);
    const seen: string[] = [];
    strikes.onAdd = (id) => void seen.push(id);
    strikes.add({ userId: "papu", reason: "insulto" });
    expect(seen).toEqual(["papu"]);
  });

  it("con 2 machetazos no gana XP de ninguna forma; perdonar devuelve la XP quitada y levanta el castigo", () => {
    const db = memDb();
    const strikes = new StrikeStore(db);
    const lv = new LevelService({ db, settings: S, timeZone: TZ, xpBlocked: (id, at) => strikes.xpBlocked(id, at) });
    strikes.onAdd = (id, at) => lv.onStrike(id, at);
    const t = NOON.getTime();
    lv.onMessage("papu", "un mensaje con algunas palabras para ganar XP", t);
    const earned = lv.store.get("papu").xp;
    expect(earned).toBeGreaterThan(0);

    strikes.add({ userId: "papu", reason: "insulto" }, t + 1000);
    expect(lv.store.get("papu").xp).toBe(0);
    expect(lv.store.dayStats("papu", "2026-10-21").castigo).toBe(true);
    // Con uno solo, sigue ganando (pero no recupera lo de hoy).
    lv.onMessage("papu", "otro mensaje distinto con varias palabras más", t + 120_000);
    const after1 = lv.store.get("papu").xp;
    expect(after1).toBeGreaterThan(0);

    strikes.add({ userId: "papu", reason: "insulto" }, t + 130_000);
    expect(lv.store.get("papu").xp).toBe(0);
    expect(lv.canEarn("papu", t + 140_000)).toBe(false);
    expect(lv.onMessage("papu", "un tercer mensaje, también con palabras", t + 300_000).change).toBeNull();
    expect(lv.bonus("papu", 500, t + 300_000)).toBeNull();
    expect(lv.store.get("papu").xp).toBe(0);

    const cleared = strikes.clear("papu", t + 400_000);
    lv.onForgive("papu", cleared.xp, t + 400_000);
    expect(lv.store.get("papu").xp).toBe(earned + after1);
    expect(lv.store.dayStats("papu", "2026-10-21").castigo).toBe(false);
    expect(lv.canEarn("papu", t + 400_000)).toBe(true);
  });

  it("prestigio solo en el 99: vuelve al 1 con una estrella y cuota de prestigio", () => {
    const lv = make();
    expect(lv.prestige("papu")).toBeNull();
    lv.store.raiseTo("papu", xpToReach(S, 99));
    expect(lv.prestige("papu")).toBe(1);
    expect(lv.level("papu")).toEqual({ level: 1, prestige: 1 });
    expect(lv.limitFor("papu", NOON)).toBe(S.cuotaPrestigio);
  });

  it("puesto en el servidor: primero las estrellas, despues la XP", () => {
    const lv = make();
    lv.store.raiseTo("a", 500);
    lv.store.raiseTo("b", 900);
    lv.store.prestige("c");
    expect([lv.store.position("c"), lv.store.position("b"), lv.store.position("a")]).toEqual([1, 2, 3]);
  });

  it("evento manual multiplica y se puede terminar", () => {
    const lv = make();
    lv.startEvent(2, 1, NOON.getTime());
    expect(lv.multiplier(NOON)).toBe(2);
    lv.endEvent();
    expect(lv.multiplier(NOON)).toBe(1);
  });

  it("el /evento multiplica la XP de todas las fuentes, sin contar doble en los mensajes", () => {
    const t = NOON.getTime();
    const sin = make();
    const con = make();
    con.startEvent(2, 1, t);
    // XP de regalo (cajitas, bodas, ruleta…) y de juegos.
    expect(con.grant("a", 100, t, true).xp).toBe(2 * sin.grant("a", 100, t, true).xp);
    expect(con.grant("b", 100, t).xp).toBe(2 * sin.grant("b", 100, t).xp);
    // Mensajes: el ×2 viene una sola vez (por multiplier()).
    const texto = "un mensaje con algunas palabras para ganar XP";
    const base = sin.onMessage("c", texto, t).base;
    expect(con.onMessage("c", texto, t).base).toBe(base * 2);
    expect(con.store.get("c").xp).toBe(base * 2);
    // Terminado el evento, vuelve a la normal.
    con.endEvent();
    expect(con.grant("d", 100, t, true).xp).toBe(100);
  });

  it("el calculo inicial marca veteranos y fija la XP", () => {
    const lv = make();
    lv.store.importInitial(new Map([["a", 1000]]), ["a", "b"]);
    expect(lv.store.get("a")).toMatchObject({ xp: 1000, veteran: true });
    expect(lv.limitFor("b", NOON)).toBe(12);
  });
});

describe("tarjeta de nivel", () => {
  it("dibuja un PNG en todos los rangos, con y sin avatar ni fondo", async () => {
    for (const [i, r] of S.rangos.entries()) {
      const png = await renderCard({
        name: "karin_vocaloid ✿",
        avatar: null,
        level: r.desde,
        max: 99,
        prestige: r.estilo === 10 ? 2 : 0,
        into: 10,
        needed: 100,
        tier: r.estilo,
        rankName: r.nombre,
        position: 1,
        quota: { daily: 2, limit: 3, donated: 0, donatedCap: 5 },
        frase: i % 2 ? null : "Teto es la mejor",
        accent: "#E285B2",
        background: i === 3 ? Buffer.from("no es una imagen") : null,
        multiplier: i === 5 ? 2 : 1,
      });
      expect(png.subarray(1, 4).toString()).toBe("PNG");
    }
  });
});
