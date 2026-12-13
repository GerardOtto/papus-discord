import { beforeEach, describe, expect, it } from "vitest";
import { Pulso } from "../src/cloud/pulso";
import { LATIDO_MS, reiniciarLatido, SQL_LATIDO, tocaLatir } from "../worker/src/celular/pulso";

describe("Pulso (ritmo de D1 en la VM)", () => {
  let t = 1_000_000;
  const now = () => t;
  beforeEach(() => {
    t = 1_000_000;
  });

  it("sin latido reciente, el temporizador rápido da una vuelta cada lentoMs", async () => {
    const p = new Pulso(async () => 0, { now, ventanaMs: 180_000 });
    await p.refrescar();
    const toca = p.ritmo(30_000);
    expect(toca()).toBe(true); // la primera vuelta siempre
    t += 2_000;
    expect(toca()).toBe(false);
    t += 28_000;
    expect(toca()).toBe(true);
    t += 2_000;
    expect(toca()).toBe(false);
  });

  it("con latido del worker en la ventana, todas las vueltas tocan", async () => {
    let latido = 0;
    const p = new Pulso(async () => latido, { now, ventanaMs: 180_000 });
    const toca = p.ritmo(30_000);
    toca();
    latido = t;
    await p.refrescar();
    for (let i = 0; i < 5; i++) {
      t += 2_000;
      expect(toca()).toBe(true);
    }
    // Pasada la ventana sin otro latido, vuelve al ritmo tranquilo.
    t = latido + 180_000;
    expect(p.activo()).toBe(false);
    toca();
    t += 2_000;
    expect(toca()).toBe(false);
  });

  it("el trabajo que encuentra el bot también lo mantiene rápido", () => {
    const p = new Pulso(async () => 0, { now, ventanaMs: 180_000 });
    expect(p.activo()).toBe(false);
    p.marcar();
    t += 179_000;
    expect(p.activo()).toBe(true);
  });

  it("si no puede leer el latido (worker sin la tabla), se queda en el ritmo rápido de antes", async () => {
    const p = new Pulso(async () => Promise.reject(new Error("D1: no such table: celular_pulso")), { now });
    await p.refrescar();
    expect(p.activo()).toBe(true);
    const toca = p.ritmo(30_000);
    toca();
    t += 2_000;
    expect(toca()).toBe(true);
  });
});

describe("latido del worker", () => {
  beforeEach(() => reiniciarLatido());

  it("solo las rutas del celular y la trivia, como mucho una vez cada LATIDO_MS", () => {
    expect(tocaLatir("/interactions/miku", 1_000_000)).toBe(false);
    expect(tocaLatir("/tarjeta/api/x", 1_000_000)).toBe(false);
    expect(tocaLatir("/celular/api/inicio", 1_000_000)).toBe(true);
    expect(tocaLatir("/actividad/api/token", 1_000_000 + LATIDO_MS - 1)).toBe(false);
    expect(tocaLatir("/actividad/api/token", 1_000_000 + LATIDO_MS)).toBe(true);
  });

  it("la escritura no cambia la fila si otra instancia latió hace poco", () => {
    expect(SQL_LATIDO).toContain(`WHERE celular_pulso.at < excluded.at - ${LATIDO_MS}`);
  });
});
