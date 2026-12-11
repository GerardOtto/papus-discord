// Raid de jefe (GyroP, 28 nov. 2026): un jefe contra un equipo, cuotas fijas y boletos libres.
import { describe, expect, it } from "vitest";
import { CoinService } from "../src/coins/service";
import { loadCatalog, loadCoinSettings } from "../src/coins/rules";
import { lanzamientos } from "../src/membresias/rules";
import { boletoGana, calibrarVida, cuotasRaid, jefeDeRaid, jefesPosibles, lineaEvento, pickEquipo, probabilidades, simulateRaid, validarRaid } from "../src/peleas/raid";
import { PeleaService } from "../src/peleas/service";
import { bannerRaidEstilo } from "../src/peleas/raid-banners";
import { raidGif } from "../src/peleas/images";
import { cuotaDe, RaidService } from "../src/peleas/raid-service";
import { loadPeleaSettings, payout } from "../src/peleas/rules";
import { memDb, seededRng } from "./helpers";
import { readFileSync } from "node:fs";

const s = loadPeleaSettings();
const r = s.raid!;
const L = (id: string) => s.luchadores[id]!;
const equipo = ["teto", "miku", "luka", "rin"];

describe("reglas de la raid", () => {
  it("la config del repo es válida y los jefes son los invitados especiales", () => {
    expect(() => validarRaid(r, s)).not.toThrow();
    expect(jefesPosibles(r, s)).toContain("godzilla");
    expect(jefesPosibles(r, s)).not.toContain("teto");
  });

  it("termina cuando cae el jefe o todo el equipo, y los vivos cuadran con la vida", () => {
    const jefe = jefeDeRaid(L("godzilla"), 60, r);
    for (let k = 0; k < 50; k++) {
      const x = simulateRaid(s, r, jefe, equipo.map(L), seededRng(k));
      const last = x.turnos[x.turnos.length - 1]!;
      expect(x.vivos).toEqual(last.vidas.map((v) => v > 0));
      if (!x.porPuntos) expect(last.vidaJefe <= 0 || last.vidas.every((v) => v <= 0)).toBe(true);
      if (last.vidaJefe <= 0 && last.vidas.some((v) => v > 0)) expect(x.ganador).toBe("equipo");
      if (last.vidas.every((v) => v <= 0) && last.vidaJefe > 0) expect(x.ganador).toBe("jefe");
      expect(x.turnos.length).toBeLessThanOrEqual(r.maxTurnos);
    }
  });

  it("la vida del jefe se ajusta para que gane cerca del objetivo", () => {
    const rnd = seededRng(7);
    const vida = calibrarVida(s, r, L("godzilla"), equipo.map(L), rnd, 400);
    const p = probabilidades(s, r, jefeDeRaid(L("godzilla"), vida, r), equipo.map(L), 2000, rnd);
    expect(p.jefe).toBeGreaterThan(r.objetivoJefe - 0.12);
    expect(p.jefe).toBeLessThan(r.objetivoJefe + 0.12);
    const q = cuotasRaid(s, p);
    expect(q.vivo).toHaveLength(4);
    for (const c of [q.jefe, q.equipo, ...q.vivo]) {
      expect(c).toBeGreaterThanOrEqual(s.apuestas.cuotaMinima);
      expect(c).toBeLessThanOrEqual(s.apuestas.cuotaMaxima);
    }
  });

  it("qué boletos ganan", () => {
    const res = { ganador: "equipo" as const, vivos: ["teto"] };
    expect(boletoGana("equipo", res)).toBe(true);
    expect(boletoGana("jefe", res)).toBe(false);
    expect(boletoGana("vivo:teto", res)).toBe(true);
    expect(boletoGana("vivo:miku", res)).toBe(false);
  });

  it("el equipo no lleva al jefe ni repite", () => {
    const e = pickEquipo(Object.keys(s.luchadores), "godzilla", 4, seededRng(2));
    expect(new Set(e).size).toBe(4);
    expect(e).not.toContain("godzilla");
  });

  it("raids por membresía: Baguette y Celular 1, Triple Baka 3, el resto 0", () => {
    const niveles = (JSON.parse(readFileSync("config/membresias.json", "utf8")) as { niveles: Parameters<typeof lanzamientos>[0][] }).niveles;
    expect(Object.fromEntries(niveles.map((n) => [n!.id, lanzamientos(n, "raid").dia]))).toEqual({ puerro: 0, atun: 0, baguette: 1, celular: 1, "triple-baka": 3 });
  });

  it("el GIF del final mide lo que dice (gane el jefe o el equipo)", async () => {
    const av = readFileSync("assets/peleas/luchadores/godzilla.png");
    const x = { name: "Godzilla", color: "#ff4d4d", avatar: av };
    for (const ganaJefe of [true, false]) {
      // El último, hechizado por el jefe (Venomania): va en morado.
      const b = await raidGif({ jefe: x, equipo: [0, 1, 2, 3].map((k) => ({ ...x, vivo: k % 2 === 0, hechizado: k === 3 })), ganaJefe, subtitle: "en 20 turnos", seed: 3 });
      expect(b.subarray(0, 6).toString()).toBe("GIF89a");
      expect([b.readUInt16LE(6), b.readUInt16LE(8)]).toEqual([900, 500]);
    }
  });

  it("el banner mide lo que dice", async () => {
    const av = readFileSync("assets/peleas/luchadores/godzilla.png");
    const c = { name: "Godzilla", color: "#ff4d4d", avatar: av, vida: 60, ataque: 6, defensa: 2, agilidad: 3, cuota: 2.4 };
    const max = { vida: 34, ataque: 6, defensa: 4, agilidad: 80 };
    for (const estilo of ["videojuego", "barras", "fuerzas", "cartas"] as const) {
      const b = await bannerRaidEstilo(estilo, c, [c, c, c, c], 1.55, max);
      expect(b.readUInt32BE(16)).toBe(1500);
    }
  });
});

describe("jefes propios de la raid y sus habilidades (30 nov. 2026)", () => {
  const sims = (jefeId: string, eq: string[], n = 300, vida = 60) => {
    const jefe = jefeDeRaid(L(jefeId), vida, r);
    return Array.from({ length: n }, (_, k) => simulateRaid(s, r, jefe, eq.map(L), seededRng(100 + k)));
  };

  it("Goku, Banica, Venomania y Shrek son jefes, no luchadores del 1vs1", () => {
    for (const id of ["goku", "banica", "venomania", "shrek", "gallerian"]) {
      expect(L(id).grupo).toBe("jefe");
      expect(jefesPosibles(r, s)).toContain(id);
    }
    const service = new PeleaService({ db: memDb(), settings: s, coins: new CoinService({ db: memDb(), settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: "America/Santiago" }) });
    expect(service.fighters).not.toContain("goku");
    expect(service.fighters).toContain("teto");
  });

  it("una habilidad mal escrita no pasa la validación", () => {
    const malo = { ...L("banica"), habilidad: { nombre: "x", descripcion: "y", mecanica: { tipo: "devorar", probabilidad: 2, umbral: 0.4, cura: 0.5, maximo: 1, frases: { "*": "ñam" } } } } as never;
    expect(() => validarRaid(r, { ...s, luchadores: { ...s.luchadores, banica: malo } })).toThrow(/habilidad de banica/);
  });

  it("Migatte: esquiva solo el primer golpe que le acierta cada integrante y se cansa una vez", () => {
    let vistos = 0;
    for (const x of sims("goku", equipo)) {
      const ev = x.turnos.flatMap((t) => t.eventos);
      const migatte = ev.filter((e) => e.tipo === "migatte").map((e) => (e as { heroe: number }).heroe);
      expect(new Set(migatte).size).toBe(migatte.length);
      expect(ev.filter((e) => e.tipo === "cansancio").length).toBeLessThanOrEqual(1);
      for (const t of x.turnos) if (t.eventos.some((e) => e.tipo === "migatte")) expect(t.turno.dano[0]).toBe(0);
      vistos += migatte.length;
    }
    expect(vistos).toBeGreaterThan(0);
  });

  it("Banica se come a un integrante débil (hasta 2), lo deja fuera y se cura", () => {
    const m = L("banica").habilidad!.mecanica as { maximo: number; cura: number };
    let comidos = 0;
    for (const x of sims("banica", equipo)) {
      let antes = 60;
      for (const t of x.turnos) {
        for (const e of t.eventos)
          if (e.tipo === "devora") {
            comidos++;
            expect(t.vidas[e.heroe]).toBe(0);
            expect(t.caen).toContain(e.heroe);
            expect(e.cura).toBe(Math.max(1, Math.round(L(equipo[e.heroe]!).vida * m.cura)));
          }
        antes = t.vidaJefe;
      }
      expect(antes).toBeLessThanOrEqual(60);
      expect(x.turnos.flatMap((t) => t.eventos).filter((e) => e.tipo === "devora").length).toBeLessThanOrEqual(m.maximo);
    }
    expect(comidos).toBeGreaterThan(0);
  });

  it("Venomania hechiza (nunca a un inmune); si cae, el hechizo se rompe, y si gana, los hechizados no cuentan como vivos", () => {
    const eq = ["kaito", "miku", "luka", "teto"];
    let hechizos = 0;
    let inmunes = 0;
    for (const x of sims("venomania", eq, 400)) {
      const ev = x.turnos.flatMap((t) => t.eventos);
      const sed = ev.filter((e) => e.tipo === "seduce").map((e) => (e as { heroe: number }).heroe);
      hechizos += sed.length;
      inmunes += ev.filter((e) => e.tipo === "inmune").length;
      expect(sed).not.toContain(0); // Kaito
      expect(sed.length).toBeLessThanOrEqual(2);
      const last = x.turnos[x.turnos.length - 1]!;
      if (last.vidaJefe <= 0) {
        expect(last.hechizados.every((h) => !h)).toBe(true);
        if (sed.length) expect(last.eventos.some((e) => e.tipo === "libera")).toBe(true);
      } else last.hechizados.forEach((h, i) => h && expect(x.vivos[i]).toBe(false));
      // Nadie del equipo ataca a un hechizado: el golpe en área no los toca.
      x.turnos.forEach((t, k) => t.area?.forEach((d, i) => d && expect(k > 0 && x.turnos[k - 1]!.hechizados[i]).toBe(false)));
    }
    expect(hechizos).toBeGreaterThan(0);
    expect(inmunes).toBeGreaterThan(0);
  });

  it("el relato usa las frases del video: el evento en su línea y lo que dicen, aparte, en negrita y entre «»", () => {
    const v = { nombre: "Sateriasis Venomania", habilidad: L("venomania").habilidad };
    const ids = ["kaito", "miku"];
    const kaito = lineaEvento({ tipo: "inmune", heroe: 0, dano: 3 }, v, ["Kaito", "Miku"], ids);
    expect(kaito[0]).toContain("puñal envenenado");
    expect(kaito[1]).toBe("💬 **Kaito: «Un disfraz magnífico, ¿verdad, duque?»**");
    const miku = lineaEvento({ tipo: "seduce", heroe: 1 }, v, ["Kaito", "Miku"], ids);
    expect(miku).toHaveLength(3); // el evento, lo que dice el duque y lo que dice Miku
    expect(miku[1]).toContain("Sateriasis Venomania: «Qué raro");
    expect(miku[2]).toContain("Miku: «¡Ya sé! Eres un príncipe demonio");
    const b = { nombre: "Banica Conchita", habilidad: L("banica").habilidad };
    expect(lineaEvento({ tipo: "devora", heroe: 0, cura: 6 }, b, ["Kaito", "Miku"], ids).join("\n")).toContain("cabello azul");
    expect(lineaEvento({ tipo: "devora", heroe: 1, cura: 6 }, b, ["Kaito", "Miku"], ids).join("\n")).toContain("¿a qué sabrás tú?");
    const g = { nombre: "Gallerian Marlon", habilidad: L("gallerian").habilidad };
    expect(lineaEvento({ tipo: "inmune", heroe: 0, dano: 3 }, g, ["Gumi"], ["gumi"])[1]).toContain("Número Ocho");
  });

  it("Gallerian soborna (nunca a Gumi ni a Miku): el sobornado no pelea, nadie lo ataca y cuenta como vivo", () => {
    const eq = ["gumi", "teto", "luka", "rin"];
    let sobornos = 0;
    for (const x of sims("gallerian", eq, 400)) {
      const ev = x.turnos.flatMap((t) => t.eventos);
      const sob = ev.filter((e) => e.tipo === "soborna").map((e) => (e as { heroe: number }).heroe);
      sobornos += sob.length;
      expect(sob).not.toContain(0); // Gumi, la Número Ocho
      expect(sob.length).toBeLessThanOrEqual(2);
      const last = x.turnos[x.turnos.length - 1]!;
      last.sobornados.forEach((b, i) => b && expect(x.vivos[i]).toBe(last.vidas[i]! > 0));
      x.turnos.forEach((t, k) => {
        if (k === 0) return;
        const antes = x.turnos[k - 1]!.sobornados;
        // Un sobornado no vuelve a pelear ni le llega el golpe en área.
        antes.forEach((b, i) => b && (expect(t.heroe).not.toBe(i), expect(t.area?.[i] ?? 0).toBe(0)));
      });
    }
    expect(sobornos).toBeGreaterThan(0);
  });

  it("la vida de cada jefe nuevo se calibra cerca del objetivo", () => {
    for (const id of ["goku", "banica", "venomania", "shrek", "gallerian", "riliane", "nemesis", "kayo", "margarita"]) {
      const rnd = seededRng(11);
      const vida = calibrarVida(s, r, L(id), equipo.map(L), rnd, 300);
      const p = probabilidades(s, r, jefeDeRaid(L(id), vida, r), equipo.map(L), 1500, rnd);
      expect(p.jefe, id).toBeGreaterThan(r.objetivoJefe - 0.15);
      expect(p.jefe, id).toBeLessThan(r.objetivoJefe + 0.15);
    }
  });
});

describe("los 4 pecados que faltaban (2 dic. 2026)", () => {
  const sims = (jefeId: string, eq: string[], n = 300, vida = 60) => {
    const jefe = jefeDeRaid(L(jefeId), vida, r);
    return Array.from({ length: n }, (_, k) => simulateRaid(s, r, jefe, eq.map(L), seededRng(500 + k)));
  };

  it("son jefes con avatar de evento y su habilidad es válida", () => {
    for (const id of ["riliane", "nemesis", "kayo", "margarita"]) {
      expect(L(id).grupo).toBe("jefe");
      expect(jefesPosibles(r, s)).toContain(id);
    }
    const malo = { ...L("kayo"), habilidad: { nombre: "x", descripcion: "y", mecanica: { tipo: "envidia", probabilidad: 0.2, robo: 1, objetos: [], frases: { "*": { jefe: "a" } } } } } as never;
    expect(() => validarRaid(r, { ...s, luchadores: { ...s.luchadores, kayo: malo } })).toThrow(/habilidad de kayo/);
  });

  it("Riliane: el que se arrodilla no le hace daño por 3 turnos; Len y Kaito no se arrodillan", () => {
    const eq = ["len", "kaito", "teto", "miku"];
    let rodillas = 0;
    let anulados = 0;
    for (const x of sims("riliane", eq, 400)) {
      const ev = x.turnos.flatMap((t) => t.eventos);
      const arr = ev.filter((e) => e.tipo === "arrodilla").map((e) => (e as { heroe: number }).heroe);
      rodillas += arr.length;
      expect(arr).not.toContain(0);
      expect(arr).not.toContain(1);
      expect(arr.length).toBeLessThanOrEqual(3);
      x.turnos.forEach((t, k) => {
        if (k > 0 && x.turnos[k - 1]!.arrodillados[t.heroe]) {
          expect(t.turno.dano[0]).toBe(0);
          if (t.eventos.some((e) => e.tipo === "rodillas")) anulados++;
        }
        const e = t.eventos.find((e) => e.tipo === "arrodilla") as { heroe: number } | undefined;
        // Se arrodilla 3 turnos: los 3 siguientes sigue marcado (si está vivo) y el cuarto ya no.
        if (e && k + 4 < x.turnos.length && x.turnos[k + 4]!.vidas[e.heroe]! > 0 && !x.turnos.slice(k + 1, k + 5).some((u) => u.eventos.some((f) => f.tipo === "arrodilla" && f.heroe === e.heroe))) {
          expect([1, 2].map((d) => x.turnos[k + d]!.arrodillados[e.heroe])).toEqual([true, true]);
          expect(x.turnos[k + 3]!.arrodillados[e.heroe]).toBe(false);
        }
      });
    }
    expect(rodillas).toBeGreaterThan(0);
    expect(anulados).toBeGreaterThan(0);
  });

  it("Nemesis: se enfurece una vez por cada cuarto de vida perdida (hasta 3) y pega más", () => {
    const m = L("nemesis").habilidad!.mecanica as { paso: number; maximo: number; ataque: number };
    let furias = 0;
    for (const x of sims("nemesis", equipo)) {
      const niveles = x.turnos.flatMap((t) => t.eventos.flatMap((e) => (e.tipo === "furia" ? [e] : [])));
      furias += niveles.length;
      expect(niveles.length).toBeLessThanOrEqual(m.maximo);
      niveles.forEach((e, k) => k && expect(e.nivel).toBeGreaterThan(niveles[k - 1]!.nivel));
      for (const t of x.turnos)
        for (const e of t.eventos) if (e.tipo === "furia") expect(t.vidaJefe).toBeLessThanOrEqual(60 * (1 - e.nivel * m.paso));
    }
    expect(furias).toBeGreaterThan(0);
    const n = { nombre: "Nemesis Sudou", habilidad: L("nemesis").habilidad };
    expect(lineaEvento({ tipo: "furia", nivel: 1, ataque: 1 }, n, ["Teto"], ["teto"])[1]).toBe("💬 **Nemesis Sudou: «Objetivo localizado.»**");
  });

  it("Kayo: le quita 1 de ataque al que más tiene, una vez por objeto, y nunca lo deja en 0", () => {
    const eq = ["gakupo", "neru", "teto", "miku"];
    let robos = 0;
    for (const x of sims("kayo", eq)) {
      const env = x.turnos.flatMap((t) => t.eventos.flatMap((e) => (e.tipo === "envidia" ? [e] : [])));
      robos += env.length;
      expect(env.length).toBeLessThanOrEqual(3);
      env.forEach((e, k) => expect(e.objeto).toBe(k));
      // El primer robo es al de más ataque de los que siguen en pie (antes, nadie tiene el ataque cambiado).
      const t = x.turnos.find((t) => t.eventos.some((e) => e.tipo === "envidia"));
      if (t && env[0]) {
        const max = Math.max(...eq.flatMap((id, i) => (t.vidas[i]! > 0 ? [L(id).ataque] : [])));
        expect(L(eq[env[0].heroe]!).ataque).toBe(max);
      }
    }
    expect(robos).toBeGreaterThan(0);
    // No toca la config: los luchadores siguen con su ataque.
    expect(L("gakupo").ataque).toBe(6);
    const k = { nombre: "Kayo Sudou", habilidad: L("kayo").habilidad };
    expect(lineaEvento({ tipo: "envidia", heroe: 0, objeto: 1, robo: 1 }, k, ["Gakupo"], ["gakupo"])[0]).toContain("el obi verde");
  });

  it("Margarita: duerme a uno (nunca al último despierto) 3 turnos; dormido no pelea ni recibe el área, y despierta", () => {
    let suenos = 0;
    let despiertan = 0;
    for (const x of sims("margarita", equipo, 400)) {
      const ev = x.turnos.flatMap((t) => t.eventos);
      suenos += ev.filter((e) => e.tipo === "duerme").length;
      despiertan += ev.filter((e) => e.tipo === "despierta").length;
      expect(ev.filter((e) => e.tipo === "duerme").length).toBeLessThanOrEqual(3);
      x.turnos.forEach((t, k) => {
        if (k === 0) return;
        const antes = x.turnos[k - 1]!.dormidos;
        // Un dormido no pelea ni le llega el golpe en área (salvo que despierte ese mismo turno).
        const desperto = t.eventos.some((e) => e.tipo === "despierta" && e.heroes.includes(t.heroe));
        if (antes[t.heroe]) expect(desperto).toBe(true);
        antes.forEach((d, i) => d && !t.eventos.some((e) => e.tipo === "despierta" && e.heroes.includes(i)) && expect(t.area?.[i] ?? 0).toBe(0));
      });
      // Nunca se quedan todos dormidos: si el jefe sigue en pie, alguien vivo está despierto.
      for (const t of x.turnos) if (t.vidaJefe > 0 && t.vidas.some((v) => v > 0)) expect(t.vidas.some((v, i) => v > 0 && !t.dormidos[i])).toBe(true);
    }
    expect(suenos).toBeGreaterThan(0);
    expect(despiertan).toBeGreaterThan(0);
  });
});

describe("Ado, jefa de raid (11 dic. 2026)", () => {
  const sims = (eq: string[], n = 400, vida = 60) => {
    const jefe = jefeDeRaid(L("ado"), vida, r);
    return Array.from({ length: n }, (_, k) => simulateRaid(s, r, jefe, eq.map(L), seededRng(900 + k)));
  };

  it("es especial (pelea en el 1vs1 y sale de jefa) con avatar, su habilidad es válida y Abo es luchador del 1vs1", () => {
    expect(L("ado").grupo).toBe("especial");
    expect(jefesPosibles(r, s)).toContain("ado");
    expect(L("abo").grupo).toBe("especial");
    const malo = { ...L("ado"), habilidad: { nombre: "x", descripcion: "y", mecanica: { tipo: "grito", probabilidad: 0.2, dano: 2, sube: 1, maximo: 3, frases: ["a"], inmunes: {} } } } as never;
    expect(() => validarRaid(r, { ...s, luchadores: { ...s.luchadores, ado: malo } })).toThrow(/habilidad de ado/);
  });

  it("Usseewa: grita hasta 3 veces, cada vez más fuerte, a todos los que siguen en pie; Abo y Miku no lo sienten", () => {
    const eq = ["abo", "miku", "teto", "neru"];
    let gritos = 0;
    for (const x of sims(eq)) {
      const gs = x.turnos.flatMap((t) => t.eventos.flatMap((e) => (e.tipo === "grito" ? [e] : [])));
      gritos += gs.length;
      expect(gs.length).toBeLessThanOrEqual(3);
      gs.forEach((e, k) => {
        expect(e.nivel).toBe(k + 1);
        expect(e.dano).toBe(2 + k);
        expect(e.heroes).not.toContain(0);
        expect(e.heroes).not.toContain(1);
      });
      for (const t of x.turnos) {
        const e = t.eventos.find((e) => e.tipo === "grito") as { heroes: number[]; inmunes: number[] } | undefined;
        // Les llega a todos los que siguen en pie (no solo al que pelea): quien termina el turno vivo lo oyó.
        if (e) t.vidas.forEach((v, i) => v > 0 && expect([...e.heroes, ...e.inmunes]).toContain(i));
      }
    }
    expect(gritos).toBeGreaterThan(0);
    const ado = { nombre: "Ado", habilidad: L("ado").habilidad };
    const [linea, ...dichos] = lineaEvento({ tipo: "grito", nivel: 2, dano: 3, heroes: [2], inmunes: [0, 1], danoJefe: 0 }, ado, ["Abo", "Miku", "Teto"], ["abo", "miku", "teto"]);
    expect(linea).toContain("**Teto** **−3**");
    expect(linea).toContain("no tiene orejas");
    expect(dichos[0]).toBe("💬 **Ado: «¡Usseewa, usseewa, usseewa!»**");
    expect(dichos).toContain("💬 **Miku: «¡Sakura Biyori and Time Machine otra vez!»**");
  });

  it("dueto con Miku: si Miku no está en el equipo la llama (hasta 2) y golpean juntas; si está, no", () => {
    let duetos = 0;
    for (const x of sims(["teto", "luka", "rin", "neru"])) {
      const ev = x.turnos.flatMap((t) => t.eventos.flatMap((e) => (e.tipo === "dueto" ? [e] : [])));
      duetos += ev.length;
      expect(ev.length).toBeLessThanOrEqual(2);
      for (const e of ev) expect(e.dano).toBeGreaterThanOrEqual(L("ado").ataque + r.ataqueExtra + L("miku").ataque - 2);
    }
    expect(duetos).toBeGreaterThan(0);
    for (const x of sims(["teto", "miku", "rin", "neru"], 200)) expect(x.turnos.some((t) => t.eventos.some((e) => e.tipo === "dueto"))).toBe(false);
    const [linea, ...dichos] = lineaEvento({ tipo: "dueto", heroe: 0, dano: 8 }, { nombre: "Ado", habilidad: L("ado").habilidad }, ["Teto"], ["teto"]);
    expect(linea).toContain("«Sakura Biyori and Time Machine»");
    expect(dichos).toEqual(["💬 **Ado: «Miku, ¿me ayudas? Como en Sakura Biyori and Time Machine.»**", "💬 **Miku: «¡Cantemos juntas otra vez!»**"]);
  });

  it("la vida de Ado se calibra cerca del objetivo", () => {
    const rnd = seededRng(11);
    const vida = calibrarVida(s, r, L("ado"), equipo.map(L), rnd, 300);
    const p = probabilidades(s, r, jefeDeRaid(L("ado"), vida, r), equipo.map(L), 1500, rnd);
    expect(p.jefe).toBeGreaterThan(r.objetivoJefe - 0.15);
    expect(p.jefe).toBeLessThan(r.objetivoJefe + 0.15);
  });
});

describe("Yairo Pi, jefe de raid (11 dic. 2026)", () => {
  const sims = (eq: string[], n = 400, vida = 60) => {
    const jefe = jefeDeRaid(L("gyrop"), vida, r);
    return Array.from({ length: n }, (_, k) => simulateRaid(s, r, jefe, eq.map(L), seededRng(1300 + k)));
  };

  it("manda a pelear a Luka, Neru, Gumi, Haku, Miku o Teto, nunca a uno del equipo, hasta 4 veces", () => {
    const eq = ["teto", "miku", "rin", "len"];
    let invocados = 0;
    for (const x of sims(eq)) {
      const ev = x.turnos.flatMap((t) => t.eventos.flatMap((e) => (e.tipo === "invoca" ? [e] : [])));
      invocados += ev.length;
      expect(ev.length).toBeLessThanOrEqual(4);
      for (const e of ev) {
        expect(["luka", "neru", "gumi", "haku"]).toContain(e.vocaloid);
        expect(e.dano).toBeGreaterThan(0);
      }
    }
    expect(invocados).toBeGreaterThan(0);
    const g = { nombre: "Yairo Pi", habilidad: L("gyrop").habilidad };
    const [linea, ...dichos] = lineaEvento({ tipo: "invoca", vocaloid: "neru", heroe: 0, dano: 5 }, g, ["Teto"], ["teto"]);
    expect(linea).toContain("manda a **Neru** a pelear");
    expect(dichos).toEqual(["💬 **Yairo Pi: «Neru, suelta el celular y ve.»**", "💬 **Neru: «Ya voy, ya voy… (sin soltar el celular)»**"]);
  });

  it("reinicia el server una sola vez, bajo el 30 % de vida, y se cura el 40 %", () => {
    let reinicios = 0;
    for (const x of sims(equipo)) {
      const rs = x.turnos.filter((t) => t.eventos.some((e) => e.tipo === "reinicia"));
      expect(rs.length).toBeLessThanOrEqual(1);
      for (const t of rs) {
        reinicios++;
        expect(t.eventos.find((e) => e.tipo === "reinicia")).toEqual({ tipo: "reinicia", cura: 24 });
        expect(t.vidaJefe).toBeGreaterThan(24);
      }
    }
    expect(reinicios).toBeGreaterThan(0);
  });

  it("su vida se calibra cerca del objetivo y tiene avatar", () => {
    expect(L("gyrop").grupo).toBe("jefe");
    expect(jefesPosibles(r, s)).toContain("gyrop");
    const rnd = seededRng(11);
    const vida = calibrarVida(s, r, L("gyrop"), equipo.map(L), rnd, 300);
    const p = probabilidades(s, r, jefeDeRaid(L("gyrop"), vida, r), equipo.map(L), 1500, rnd);
    expect(p.jefe).toBeGreaterThan(r.objetivoJefe - 0.15);
    expect(p.jefe).toBeLessThan(r.objetivoJefe + 0.15);
  });
});

describe("servicio de la raid", () => {
  function setup() {
    const db = memDb();
    const coins = new CoinService({ db, settings: loadCoinSettings(), catalog: loadCatalog(), timeZone: "America/Santiago" });
    let t = 1_000_000;
    const raids = new RaidService({ db, settings: { ...s, apuestas: { ...s.apuestas, simulaciones: 300 } }, raid: r, coins, now: () => t, rnd: seededRng(5) });
    return { raids, coins, avanzar: (ms: number) => (t += ms) };
  }

  it("boletos libres con cuota fija, tope por raid, y paga cada boleto acertado", () => {
    const { raids, coins, avanzar } = setup();
    coins.adjust("ana", "monedas", 2000, "t");
    const raid = raids.open("godzilla", equipo, "canal")!;
    expect(raids.open("shaula", equipo, "canal")).toBeNull(); // una a la vez
    expect(raids.bet(raid.id, "ana", "jefe", 5).ok).toBe(false); // menos del mínimo
    expect(raids.bet(raid.id, "ana", "vivo:godzilla", 100).ok).toBe(false); // no está en el equipo
    const b1 = raids.bet(raid.id, "ana", "jefe", 300);
    const b2 = raids.bet(raid.id, "ana", "equipo", 300);
    const b3 = raids.bet(raid.id, "ana", "vivo:teto", 300);
    expect([b1.ok, b2.ok, b3.ok]).toEqual([true, true, true]);
    expect(raids.bet(raid.id, "ana", "vivo:miku", 200).ok).toBe(false); // pasa de 1.000 en total
    expect(raids.bet(raid.id, "ana", "vivo:miku", 100).ok).toBe(true);
    expect(coins.wallet("ana").monedas).toBe(1000);
    // La cuota del boleto es la de la raid, no cambia con lo apostado.
    expect(raids.boletos(raid.id, "ana").map((b) => b.cuota)).toEqual([cuotaDe(raid, "jefe"), cuotaDe(raid, "equipo"), cuotaDe(raid, "vivo:teto"), cuotaDe(raid, "vivo:miku")]);
    avanzar(s.apuestas.minutos * 60_000);
    expect(raids.bet(raid.id, "ana", "jefe", 10).ok).toBe(false); // cerrada
    const res = raids.fight(raid.id)!;
    const liq = raids.settle(raid.id)!;
    const esperado = raids.boletos(raid.id, "ana").reduce((a, b) => {
      const vivos = equipo.filter((_, k) => res.vivos[k]);
      return a + (boletoGana(b.tipo, { ganador: res.ganador, vivos }) ? payout(b.cantidad, b.cuota) : 0);
    }, 0);
    expect(coins.wallet("ana").monedas).toBe(1000 + esperado);
    expect(liq.ganadores.length + liq.perdedores.length).toBe(4);
    expect(raids.settle(raid.id)).toBeNull(); // nunca dos veces
  });

  it("boda (1 dic. 2026): con su espos@ en el equipo elegido o apostando a que vive, paga +10 %; Rin regala el primer boleto", () => {
    const { raids, coins, avanzar } = setup();
    // Casada con Teto (que está en el equipo); otro Papu casado con Rin.
    raids.boda = {
      espos: (u) => (u === "ana" ? "teto" : u === "rin" ? "rin" : null),
      valor: (u, bot, clave) => (u === "rin" && bot === "rin" && clave === "boleto" ? 50 : null),
      apuestaEspos: (u, l) => (u === "ana" && l === "teto" ? 0.1 : 0),
    };
    coins.adjust("ana", "monedas", 1000, "t");
    coins.adjust("rin", "monedas", 1000, "t");
    const raid = raids.open("godzilla", equipo, null)!;
    raids.bet(raid.id, "ana", "jefe", 300);
    raids.bet(raid.id, "ana", "equipo", 300);
    raids.bet(raid.id, "rin", "jefe", 100);
    raids.bet(raid.id, "rin", "equipo", 100);
    // Rin: el primer boleto costó 50 menos; el segundo, completo.
    expect(coins.wallet("rin").monedas).toBe(1000 - 50 - 100);
    avanzar(s.apuestas.minutos * 60_000);
    raids.fight(raid.id);
    const liq = raids.settle(raid.id)!;
    for (const b of liq.ganadores.filter((x) => x.userId === "ana")) {
      const base = payout(b.cantidad, b.cuota);
      expect(b.pago, b.tipo).toBe(b.tipo === "equipo" ? base + Math.floor(base * 0.1) : base);
    }
  });

  it("Seguro de Gakupo: cubre todos sus boletos (también los de después) y devuelve los perdidos", () => {
    const { raids, coins, avanzar } = setup();
    let usos = 2;
    const devueltos: string[] = [];
    raids.useSeguro({ usos: () => usos, consume: () => (usos > 0 ? (usos--, true) : false), devolver: (u) => (devueltos.push(u), usos++) });
    coins.adjust("ana", "monedas", 1000, "t");
    const raid = raids.open("godzilla", equipo, null)!;
    expect(raids.insure(raid.id, "ana").ok).toBe(false); // primero un boleto
    raids.bet(raid.id, "ana", "jefe", 200);
    expect(raids.insure(raid.id, "ana")).toEqual({ ok: true, usos: 1 });
    expect(raids.insure(raid.id, "ana").ok).toBe(false); // una vez por raid
    raids.bet(raid.id, "ana", "equipo", 200); // también cubierto
    avanzar(s.apuestas.minutos * 60_000);
    raids.fight(raid.id);
    const liq = raids.settle(raid.id)!;
    // Uno de los dos boletos (jefe o equipo) pierde: Gakupo lo devuelve completo.
    const perdido = liq.perdedores.find((b) => b.tipo === "jefe" || b.tipo === "equipo")!;
    expect(perdido).toMatchObject({ seguro: true, pago: 200 });
    const ganado = liq.ganadores.find((b) => b.tipo === "jefe" || b.tipo === "equipo")!;
    expect(coins.wallet("ana").monedas).toBe(600 + 200 + ganado.pago);
    expect(devueltos).toEqual([]);
  });

  it("si la raid se cancela, el Seguro de Gakupo devuelve su uso", () => {
    const { raids, coins } = setup();
    let usos = 1;
    raids.useSeguro({ usos: () => usos, consume: () => (usos > 0 ? (usos--, true) : false), devolver: () => usos++ });
    coins.adjust("ana", "monedas", 500, "t");
    const raid = raids.open("shaula", equipo, null)!;
    raids.bet(raid.id, "ana", "jefe", 100);
    raids.insure(raid.id, "ana");
    expect(usos).toBe(0);
    raids.cancel();
    expect(usos).toBe(1);
    expect(coins.wallet("ana").monedas).toBe(500);
  });

  it("al reiniciar con las apuestas abiertas, la raid se retoma con sus boletos (no se devuelven)", () => {
    const { raids, coins, avanzar } = setup();
    coins.adjust("ana", "monedas", 500, "t");
    const raid = raids.open("banica", equipo, null)!;
    raids.bet(raid.id, "ana", "jefe", 200);
    expect(raids.recover(["peleando"])).toEqual([]);
    expect(raids.active()?.estado).toBe("abierta");
    expect(coins.wallet("ana").monedas).toBe(300);
    // Pasado el cierre se pelea igual y se paga con la cuota de siempre.
    avanzar(s.apuestas.minutos * 60_000);
    expect(raids.fight(raid.id)).not.toBeNull();
    expect(raids.settle(raid.id)!.ganadores.length + raids.boletos(raid.id).filter((b) => !b.pago).length).toBe(1);
  });

  it("si se reinicia a la mitad, devuelve todo", () => {
    const { raids, coins } = setup();
    coins.adjust("beto", "monedas", 500, "t");
    const raid = raids.open("shaula", equipo, null)!;
    raids.bet(raid.id, "beto", "jefe", 200);
    raids.bet(raid.id, "beto", "vivo:rin", 100);
    const rec = raids.recover();
    expect(rec[0]!.devueltos).toHaveLength(2);
    expect(coins.wallet("beto").monedas).toBe(500);
    expect(raids.active()).toBeNull();
  });
});
