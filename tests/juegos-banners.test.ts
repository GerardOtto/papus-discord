// Banners de los desafíos nuevos de /nemesis y del Tribunal de Gallerian (23 nov. 2026).
import { describe, expect, it } from "vitest";
import { bannerDuelo, bannerSoborno, bannerTribunal, bannerTriviaDuelo, JB_H, JB_W } from "../src/nemesis/juegos-banners";

const size = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];
const o = { retador: { name: "Wicho", avatar: null }, rival: { name: "Un Papu con un nombre larguísimo de verdad", avatar: Buffer.from("no es imagen") }, apuesta: 50 };

describe("banners de los juegos de Némesis", () => {
  it("todas las variantes dibujan un PNG de 1200×600 (sin avatar o con uno roto)", async () => {
    const all = await Promise.all([
      bannerSoborno({ ...o, valor: 10, maximo: 10 }, "a"),
      bannerSoborno({ ...o, valor: 10, maximo: 10 }, "b"),
      bannerDuelo(o, "a"),
      bannerDuelo(o, "c"),
      bannerTriviaDuelo({ ...o, preguntas: 5, segundos: 20, aciertos: [2, 3] }),
      bannerTribunal({ bote: 1240, minutos: 3 }, "a"),
      bannerTribunal({ bote: 1240, minutos: 3 }, "c"),
    ]);
    for (const b of all) expect(size(b)).toEqual([JB_W, JB_H]);
  });
});
