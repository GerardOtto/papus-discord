import { describe, expect, it } from "vitest";
import { loadModerationSettings, RuleSet } from "../src/moderation/rules";
import { describeReadError, informeChannelFor, informeFileName, isMissingAccess, loadInformeSettings, renderInforme, type InformeMessage, type InformeSettings } from "../src/review/informe";

const settings: InformeSettings = {
  horas: 8,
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

  it("nombra el archivo con la fecha y hora de Chile", () => {
    expect(informeFileName(new Date("2026-12-11T12:05:00Z"), "America/Santiago")).toBe("informe-2026-12-11-0905.md");
  });
});
