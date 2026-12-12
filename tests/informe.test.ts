import { describe, expect, it } from "vitest";
import { loadModerationSettings, RuleSet } from "../src/moderation/rules";
import { alarmWindows, describeReadError, informeChannelFor, informeFileName, isMissingAccess, loadInformeSettings, renderInforme, type InformeMessage, type InformeSettings } from "../src/review/informe";

const settings: InformeSettings = {
  horas: 8,
  ventanaAlarmaMinutos: 15,
  canales: [
    { nombre: "reportes-y-reclamos", para: "bugs" },
    { nombre: "registro-bots", para: "errores de bots" },
    { nombre: "general", para: "mal comportamiento" },
  ],
};
const bots = new Map([["900", "Teto"]]);
const owners = new Set(["1"]);
const msg = (over: Partial<InformeMessage>): InformeMessage => ({
  id: String(Math.random()),
  channel: "🐞・reportes-y-reclamos",
  informeChannel: "reportes-y-reclamos",
  authorId: "50",
  authorName: "Papu Uno (@papu1)",
  content: "",
  createdAt: Date.parse("2026-12-11T15:00:00Z"),
  replyToId: null,
  attachments: [],
  ...over,
});

describe("informe de canales", () => {
  it("la configuración tiene los canales elegidos y deja fuera las conversaciones con los Vocaloids", () => {
    const s = loadInformeSettings();
    const names = s.canales.map((c) => c.nombre);
    expect(names).toEqual(["reportes-y-reclamos", "ideas-y-opiniones", "registro-bots", "pruebas-bots", "moderacion", "general"]);
    expect(names).not.toContain("habla-con-los-vocaloids");
    expect(s.horas).toBeGreaterThan(0);
    expect(s.ventanaAlarmaMinutos).toBe(15);
    expect(s.canales.find((c) => c.nombre === "general")?.soloAlarmas).toBe(true);
    expect(s.canales.filter((c) => c.soloAlarmas).map((c) => c.nombre)).toEqual(["general"]);
  });

  it("reconoce canales con emoji y los hilos por su canal padre", () => {
    const parents = new Map([["10", "📋・registro-bots"], ["11", "🎤・charla-vocaloid"]]);
    expect(informeChannelFor({ name: "🐞・reportes-y-reclamos" }, parents, settings)).toBe("reportes-y-reclamos");
    expect(informeChannelFor({ name: "error en /trivia", parent_id: "10" }, parents, settings)).toBe("registro-bots");
    expect(informeChannelFor({ name: "otro hilo", parent_id: "11" }, parents, settings)).toBeNull();
    expect(informeChannelFor({ name: "💌・habla-con-los-vocaloids" }, parents, settings)).toBeNull();
  });

  it("agrupa por canal, dice cuáles quedaron vacíos y nombra bots, GyroP y Papus", () => {
    const out = renderInforme({
      messages: [
        msg({ content: "la /trivia no responde" }),
        msg({ authorId: "900", channel: "📋・registro-bots", informeChannel: "registro-bots", content: "", attachments: ["Error: timeout del LLM"] }),
        msg({ authorId: "1", channel: "error en /trivia", informeChannel: "reportes-y-reclamos", content: "lo reviso <@50>" }),
      ],
      settings,
      bots,
      owners,
      rules: new RuleSet(loadModerationSettings()),
      title: "Informe",
      timeZone: "America/Santiago",
    });
    expect(out).toContain("## #reportes-y-reclamos (bugs)");
    expect(out).toContain("**Papu Uno (@papu1)**: la /trivia no responde");
    expect(out).toContain('[hilo "error en /trivia"] **GyroP**: lo reviso @Papu Uno');
    expect(out).toContain("**Teto (bot)**: [adjunto: Error: timeout del LLM]");
    expect(out).toMatch(/## #general \(mal comportamiento\)\n\nSin mensajes en este periodo\./);
    expect(out).toContain("12:00"); // hora de Chile, no UTC
  });

  it("dice qué canales no pudo leer Neru", () => {
    const out = renderInforme({ messages: [], settings, bots, owners, rules: new RuleSet(loadModerationSettings()), unreadable: ["moderacion"], title: "I", timeZone: "America/Santiago" });
    expect(out).toContain("Sin acceso para Neru: #moderacion.");
  });

  it("separa la falta de permisos de los demás errores al leer", () => {
    expect(isMissingAccess(Object.assign(new Error("Missing Access"), { status: 403 }))).toBe(true);
    expect(isMissingAccess(Object.assign(new Error("Internal Server Error"), { status: 500 }))).toBe(false);
    expect(isMissingAccess(new TypeError("fetch failed"))).toBe(false);
    expect(describeReadError(Object.assign(new Error("Internal\nServer Error"), { status: 500 }))).toBe("500: Internal Server Error");
    expect(describeReadError(new TypeError("fetch failed"))).toBe("fetch failed");
    const out = renderInforme({
      messages: [],
      settings,
      bots,
      owners,
      rules: new RuleSet(loadModerationSettings()),
      failed: new Map([['registro-bots › hilo "error en /trivia"', "fetch failed"]]),
      title: "I",
      timeZone: "America/Santiago",
    });
    expect(out).toContain('Error al leer (no es falta de permisos; lo de ahí puede estar incompleto): #registro-bots › hilo "error en /trivia" (fetch failed).');
    expect(out).not.toContain("Sin acceso para Neru");
  });

  it("une las ventanas de alarmas que se tocan y deja fuera lo lejano", () => {
    const at = (min: number) => Date.parse("2026-12-11T15:00:00Z") + min * 60_000;
    const ms = [0, 20, 30, 44, 50, 70, 120, 200, 230].map((min) => ({ id: `m${min}`, createdAt: at(min) }));
    const blocks = alarmWindows(ms, new Set(["m30", "m50", "m200"]), 15);
    // 30 y 50 se tocan (15-45 y 35-65): un solo bloque; 200 va aparte (185-215); 0, 70, 120 y 230 quedan fuera.
    expect(blocks.map((b) => b.map((m) => m.id))).toEqual([["m20", "m30", "m44", "m50"], ["m200"]]);
    expect(alarmWindows(ms, new Set(), 15)).toEqual([]);
  });

  it("de #general solo pone los mensajes alrededor de cada alarma, o una línea si no hubo", () => {
    const rules = new RuleSet(loadModerationSettings());
    const gen = settings.canales.map((c) => (c.nombre === "general" ? { ...c, soloAlarmas: true } : c));
    const at = (min: number) => Date.parse("2026-12-11T15:00:00Z") + min * 60_000;
    const g = (min: number, content: string, authorId = "50") =>
      msg({ id: `g${min}`, channel: "💬・general", informeChannel: "general", authorId, content, createdAt: at(min) });
    const calm = [g(0, "hola papus"), g(5, "qué tal"), g(90, "me voy a dormir")];
    const quiet = renderInforme({ messages: calm, settings: { ...settings, canales: gen }, bots, owners, rules, title: "I", timeZone: "America/Santiago" });
    expect(quiet).toMatch(/## #general \(mal comportamiento\)\n\n3 mensajes, sin alarmas\./);
    expect(quiet).not.toContain("hola papus");

    const alarm = g(60, "voy a decirle a tu mamita que te aborte <@51>");
    const out = renderInforme({ messages: [...calm, g(50, "antes de la pelea", "51"), alarm, g(70, "después"), g(80, "ya lejos")], settings: { ...settings, canales: gen }, bots, owners, rules, title: "I", timeZone: "America/Santiago" });
    expect(out).toContain("7 mensajes; solo entran los 15 min antes y después de cada alarma (1 alarma).");
    expect(out).toContain("### 11/12, 12:50 a 11/12, 13:10 (3 mensajes)");
    expect(out).toContain("antes de la pelea");
    expect(out).toContain("después");
    expect(out).not.toContain("hola papus");
    expect(out).not.toContain("ya lejos");
    // Los demás canales siguen enteros.
    const full = renderInforme({ messages: [msg({ content: "bug en /cajas" })], settings: { ...settings, canales: gen }, bots, owners, rules, title: "I", timeZone: "America/Santiago" });
    expect(full).toContain("bug en /cajas");
  });

  it("nombra el archivo con la fecha y hora de Chile", () => {
    expect(informeFileName(new Date("2026-12-11T12:05:00Z"), "America/Santiago")).toBe("informe-2026-12-11-0905.md");
  });
});
