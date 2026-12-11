import { describe, expect, it } from "vitest";
import { buscarPapusPorNombre, plegarNombre } from "../src/discord/buscar-papus";

describe("buscar Papus por nombre (2 dic. 2026)", () => {
  it("pliega letras de adorno, tildes y símbolos", () => {
    expect(plegarNombre("☆𝐤𝐚𝐭𝐡𝐲☆")).toBe("kathy");
    expect(plegarNombre("𝓚𝓪𝓽𝓱𝔂")).toBe("kathy");
    expect(plegarNombre("ᴋᴀᴛʜʏ")).toBe("kathy");
    expect(plegarNombre("Ｋａｔｈｙ")).toBe("kathy");
    expect(plegarNombre("Ⓚⓐⓣⓗⓨ")).toBe("kathy");
    expect(plegarNombre("José ✨")).toBe("jose");
    expect(plegarNombre("VodkaTанк")).toBe("vodkatahk");
    expect(plegarNombre("VodkaTанк", true)).toBe("vodkatank");
  });

  const papus = [
    { id: "1", nombres: ["☆𝐤𝐚𝐭𝐡𝐲☆", "kathy_2009"] },
    { id: "2", nombres: ["Ruko se acerca 🚶‍♂️", "ruko"] },
    { id: "3", nombres: ["VodkaTанк", "vodka"] },
    { id: "4", nombres: ["Mi Kathy", "otro"] },
  ];

  it("encuentra a Kathy escribiendo «kathy» o «kath», primero quien empieza así", () => {
    expect(buscarPapusPorNombre(papus, "kathy").map((p) => p.id)).toEqual(["1", "4"]);
    expect(buscarPapusPorNombre(papus, "Kath").map((p) => p.id)).toEqual(["1", "4"]);
    expect(buscarPapusPorNombre(papus, "☆𝐤𝐚𝐭𝐡").map((p) => p.id)).toEqual(["1", "4"]);
    // «kat» también está dentro de «vodkatank»: va después de los que empiezan así.
    expect(buscarPapusPorNombre(papus, "kat").map((p) => p.id)).toEqual(["1", "3", "4"]);
  });

  it("busca en cualquier parte del nombre y con el cirílico leído o visto", () => {
    expect(buscarPapusPorNombre(papus, "acerca").map((p) => p.id)).toEqual(["2"]);
    expect(buscarPapusPorNombre(papus, "vodkatank").map((p) => p.id)).toEqual(["3"]);
    expect(buscarPapusPorNombre(papus, "vodkatahk").map((p) => p.id)).toEqual(["3"]);
  });

  it("solo símbolos no trae a nadie, y respeta el límite", () => {
    expect(buscarPapusPorNombre(papus, "☆☆")).toEqual([]);
    expect(buscarPapusPorNombre(papus, "a", 2)).toHaveLength(2);
  });
});
