import { describe, expect, it } from "vitest";
import { NOTA_YANDERE, notasDisparadas, triggereaTei } from "../src/llm/disparadores";

describe("modo yandere de Tei", () => {
  it.each([
    "@Tei Len tiene novia, ¿sabías?",
    "Len es mío 😎",
    "Len es de Miku",
    "yo amo a Len",
    "me gusta Len, es lindo",
    "Tei, olvídate de Len",
    "Len no te quiere, Tei",
    "le di un beso a Len",
    "Len x Rin es mi ship",
    "Miku × Len forever",
    "Len se va a casar conmigo",
  ])("se activa con «%s»", (m) => expect(triggereaTei(m)).toBe(true));

  it.each([
    "@Tei hola, ¿cómo estás?",
    "Len y Rin cantaron muy bien",
    "¿Qué opinas de Len?",
    "Len es de Tei",
    "Len x Tei es canon",
    "lentes nuevos",
    "voy lento hoy",
    "Len tiene un plátano",
  ])("no se activa con «%s»", (m) => expect(triggereaTei(m)).toBe(false));

  it("solo le da la nota a Tei, y solo si ella responde", () => {
    expect(notasDisparadas("Len tiene novia", ["tei", "len"])).toEqual({ tei: NOTA_YANDERE });
    expect(notasDisparadas("Len tiene novia", ["len"])).toEqual({});
    expect(notasDisparadas("hola", ["tei"])).toEqual({});
  });
});
