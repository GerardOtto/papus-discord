// Trivia de Evillious (23 nov. 2026): solo los videos publicados y sin títulos de videos sin publicar en las opciones.
import { describe, expect, it } from "vitest";
import { soloPublicados } from "../src/trivia/rules";
import { seededRng } from "./helpers";

const q = (id: string, video: string, respuesta: string, otras: string[]) => ({ id, video, pregunta: "¿?", respuesta, otras }) as never;

describe("soloPublicados", () => {
  const g = {
    $videos: ["A", "B", "C", "Secreto"],
    preguntas: [q("1", "A", "A", ["B", "Secreto", "C"]), q("2", "Secreto", "Secreto", ["A", "B", "C"])],
    clips: [],
    imagenes: [],
  };
  it("quita lo de videos sin publicar y cambia las opciones que los nombran", () => {
    const r = soloPublicados(g, ["A", "B", "C", "D"], seededRng(1));
    expect(r.preguntas.map((x) => (x as { id: string }).id)).toEqual(["1"]);
    const otras = (r.preguntas[0] as unknown as { otras: string[] }).otras;
    expect(otras).not.toContain("Secreto");
    expect(otras).toEqual(["B", "D", "C"]);
  });
  it("sin lista de publicados no sale nada", () => {
    expect(soloPublicados(g, []).preguntas).toEqual([]);
  });
});
