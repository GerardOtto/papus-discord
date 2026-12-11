import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CardCache, claveTarjeta } from "../src/levels/card-cache";
import type { CardData } from "../src/levels/card";

const base: CardData = {
  name: "Papu",
  avatar: Buffer.from([1, 2, 3]),
  level: 12,
  max: 99,
  prestige: 0,
  into: 50,
  needed: 200,
  tier: 1,
  rankName: "Voz de regadera",
  position: 3,
  quota: null,
  frase: null,
  accent: "#39C5BB",
  background: null,
  multiplier: 1,
};

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(path.join(os.tmpdir(), "cache-tarjetas-"));
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("claveTarjeta", () => {
  it("es la misma con los mismos datos y cambia con la XP, el objeto, el avatar o el formato", () => {
    const k = claveTarjeta(base, { firma: "fondo=mar", animado: true }, "any");
    expect(k).toBe(claveTarjeta({ ...base }, { firma: "fondo=mar", animado: true }, "any"));
    expect(claveTarjeta({ ...base, into: 51 }, { firma: "fondo=mar", animado: true }, "any")).not.toBe(k);
    expect(claveTarjeta(base, { firma: "fondo=nieve", animado: true }, "any")).not.toBe(k);
    expect(claveTarjeta({ ...base, avatar: Buffer.from([9]) }, { firma: "fondo=mar", animado: true }, "any")).not.toBe(k);
    expect(claveTarjeta(base, { firma: "fondo=mar", animado: true }, "png")).not.toBe(k);
    expect(claveTarjeta(base, { firma: "fondo=mar", animado: true, lado: "derecha" }, "any")).not.toBe(k);
  });

  it("no guarda un equipo armado a mano sin firma, pero sí uno vacío", () => {
    expect(claveTarjeta(base, { borde: () => {} }, "any")).toBeNull();
    expect(claveTarjeta(base, {}, "any")).not.toBeNull();
    expect(claveTarjeta(base, { animado: false }, "png")).not.toBeNull();
  });
});

describe("CardCache", () => {
  it("dibuja una sola vez y después entrega el archivo guardado", async () => {
    const c = new CardCache(tmp());
    let dibujos = 0;
    const make = async () => (dibujos++, Buffer.from("GIF"));
    expect((await c.get("k", "gif", make)).toString()).toBe("GIF");
    expect((await c.get("k", "gif", make)).toString()).toBe("GIF");
    expect(dibujos).toBe(1);
    expect([c.aciertos, c.fallos]).toEqual([1, 1]);
  });

  it("dos pedidos a la vez de la misma tarjeta la dibujan una sola vez", async () => {
    const c = new CardCache(tmp());
    let dibujos = 0;
    const make = () => new Promise<Buffer>((r) => setTimeout(() => (dibujos++, r(Buffer.from("x"))), 20));
    await Promise.all([c.get("k", "png", make), c.get("k", "png", make), c.get("k", "png", make)]);
    expect(dibujos).toBe(1);
  });

  it("si el dibujo falla no guarda nada y se puede reintentar", async () => {
    const c = new CardCache(tmp());
    await expect(c.get("k", "png", async () => Promise.reject(new Error("x")))).rejects.toThrow();
    expect((await c.get("k", "png", async () => Buffer.from("ok"))).toString()).toBe("ok");
  });

  it("al pasar el límite borra las usadas hace más tiempo", async () => {
    const dir = tmp();
    const c = new CardCache(dir, 100);
    for (const k of ["a", "b", "c"]) {
      await c.get(k, "png", async () => Buffer.alloc(40));
      await new Promise((r) => setTimeout(r, 15));
    }
    const quedan = readdirSync(dir);
    expect(quedan).not.toContain("a.png");
    expect(quedan).toContain("c.png");
  });

  it("se vacía al arrancar", async () => {
    const dir = tmp();
    await new CardCache(dir).get("k", "png", async () => Buffer.from("x"));
    new CardCache(dir);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("tarjeta «vitrina» para mostrar afuera (plan del 10 dic. 2026)", () => {
  it("quita la cuota, el multiplicador y el rendimiento, redondea la barra a pasos de 10 % y usa el puesto publicado", async () => {
    const { datosVitrina } = await import("../src/discord/levels");
    const d = { ...base, into: 157, needed: 400, quota: { daily: 2, limit: 8, donated: 0, donatedCap: 5 }, multiplier: 2, rendimiento: 0.5, position: 9 };
    expect(datosVitrina(d, 4)).toMatchObject({ into: 120, quota: null, multiplier: 1, rendimiento: undefined, position: 4 });
    expect(datosVitrina(d, null).position).toBe(9);
    // Ganar un poco de XP no cambia la tarjeta (sigue saliendo del caché).
    expect(claveTarjeta(datosVitrina({ ...d, into: 158 }, 4), {}, "vitrina")).toBe(claveTarjeta(datosVitrina(d, 4), {}, "vitrina"));
    expect(claveTarjeta(datosVitrina({ ...d, into: 200 }, 4), {}, "vitrina")).not.toBe(claveTarjeta(datosVitrina(d, 4), {}, "vitrina"));
  });
});
