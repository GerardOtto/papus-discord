// Renders de novios en el banner de la boda (GyroP, 3 dic. 2026; PLAN §3.2).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { figuraNovios, rendersNovios } from "../src/bodas/novios";

describe("renders de novios", () => {
  it("elige uno de los PNG del candidato; sin carpeta, null (usa su figura de siempre)", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "novios-"));
    mkdirSync(path.join(dir, "teto"));
    for (const f of ["a.png", "b.png", "notas.txt"]) writeFileSync(path.join(dir, "teto", f), f);
    expect(rendersNovios("teto", dir).map((f) => path.basename(f))).toEqual(["a.png", "b.png"]);
    expect(figuraNovios("teto", dir, () => 0)?.png.toString()).toBe("a.png");
    expect(figuraNovios("teto", dir, () => 0.99)?.png.toString()).toBe("b.png");
    expect(figuraNovios("momo", dir)).toBeNull();
  });

  it("el corazón de los chicos sale reflejado en el banner (se inclina hacia el Papu); el de las chicas, no", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "novios-"));
    for (const bot of ["kaito", "miku"]) {
      mkdirSync(path.join(dir, bot));
      writeFileSync(path.join(dir, bot, "corazon.png"), "x");
    }
    expect(figuraNovios("kaito", dir)).toMatchObject({ pose: "corazon", espejo: true });
    expect(figuraNovios("miku", dir)).toMatchObject({ pose: "corazon", espejo: false });
  });
});
