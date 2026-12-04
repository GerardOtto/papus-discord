// Banners alternativos para eventos con al menos un Papu de membresía (GyroP, 23 nov. 2026).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bannerRuletaAlt } from "../src/nemesis/juegos-banners";
import { bannerPeleaAlt } from "../src/peleas/banner-alt";
import { avatarFile } from "../src/peleas/images";
import { loadRouletteSettings } from "../src/ruleta/rules";
import { renderWheelGif } from "../src/ruleta/wheel";

const size = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];
const card = (id: "teto" | "neru", cuota: number) => ({ name: id, color: "#e8d44d", avatar: readFileSync(avatarFile(id)), vida: 20, ataque: 5, defensa: 2, agilidad: 15, cuota });
const max = { vida: 34, ataque: 6, defensa: 4, agilidad: 80 };
const m = (id: "teto" | "neru") => ({ name: id, color: "#39c5bb", avatar: readFileSync(avatarFile(id)) });

describe("banners alternativos", () => {
  it("pelea 1vs1 y 2vs2 (y sin miembros completos, cae al 1vs1)", async () => {
    expect(size(await bannerPeleaAlt(card("neru", 1.85), card("teto", 2.05), max))).toEqual([1000, 560]);
    expect(size(await bannerPeleaAlt(card("neru", 1.9), card("teto", 2), max, [[m("neru"), m("teto")], [m("teto"), m("neru")]]))).toEqual([1000, 560]);
    expect(size(await bannerPeleaAlt(card("neru", 1.9), card("teto", 2), max, [[m("neru")], []]))).toEqual([1000, 560]);
  });

  it("Ruleta de Némesis con el trono", async () => {
    const png = await bannerRuletaAlt({ retador: { name: "Wicho", avatar: null }, rival: { name: "Piña", avatar: null }, apuesta: 500, premio: 900, recamaras: 6 });
    expect(size(png)).toEqual([1000, 560]);
  });

  it("ruleta diaria de feria: sigue siendo un GIF que no se repite y pesa poco", async () => {
    const R = loadRouletteSettings();
    const gif = await renderWheelGif({ prizes: R.premios.map((p) => ({ icono: p.icono, etiqueta: p.etiqueta, color: p.color })), winner: 2, papu: { name: "Papu", avatar: null }, host: { name: "Teto", color: "#d64f6b", figure: null }, title: "¡+2 mensajes!", subtitle: "solo hoy", seed: 3, estilo: "feria" });
    expect(gif.subarray(0, 6).toString()).toBe("GIF89a");
    expect(gif.includes(Buffer.from("NETSCAPE2.0"))).toBe(false);
    expect(gif.length).toBeLessThan(8 * 1024 * 1024);
  }, 30_000);
});
