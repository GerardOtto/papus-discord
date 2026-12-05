// Beneficios de boda (GyroP, 1 dic. 2026; PLAN §3.2, config/bodas.json -> beneficios). Mientras dura la boda (24 h;
// se pierde al divorciarse), cada candidato da algo distinto: Teto una tirada más, Neru descuento en el mercado negro,
// Kaito +5 % de Shaulitas… Cada sistema recibe un BodaPort y pregunta por el suyo: así ninguno depende de las bodas.
import type { BrideId, WeddingSettings } from "./rules";
import type { WeddingService } from "./service";

export interface BodaPort {
  /** Con quién está casado el Papu ahora (null = con nadie). */
  espos(userId: string, t?: number): BrideId | null;
  /** El número `clave` del beneficio de `bot` si el Papu está casado con él ahora; null si no lo está. */
  valor(userId: string, bot: BrideId, clave: string, t?: number): number | null;
  /** Fracción extra que pagan las apuestas por su espos@ (0 si no apostó por él). */
  apuestaEspos(userId: string, luchador: string, t?: number): number;
  /**
   * Como `valor`, pero si estuvo casado con `bot` en algún momento entre `desde` y `hasta` (beneficios «por día»: la
   * tirada de Teto no se pierde al terminar la boda a media tarde; caso de bblanxe, 4 dic. 2026).
   */
  valorEnRango?(userId: string, bot: BrideId, clave: string, desde: number, hasta: number): number | null;
}

export class BeneficiosBoda implements BodaPort {
  constructor(private readonly w: Pick<WeddingService, "weddingOf" | "casadoEntre">, private readonly s: WeddingSettings) {}

  valorEnRango(userId: string, bot: BrideId, clave: string, desde: number, hasta: number): number | null {
    if (!this.w.casadoEntre(userId, bot, desde, hasta)) return null;
    const v = this.s.beneficios?.[bot]?.[clave];
    return typeof v === "number" ? v : null;
  }

  espos(userId: string, t?: number): BrideId | null {
    return this.w.weddingOf(userId, t)?.bot ?? null;
  }

  valor(userId: string, bot: BrideId, clave: string, t?: number): number | null {
    if (this.espos(userId, t) !== bot) return null;
    const v = this.s.beneficios?.[bot]?.[clave];
    return typeof v === "number" ? v : v === undefined && clave === "activo" ? 1 : null;
  }

  apuestaEspos(userId: string, luchador: string, t?: number): number {
    const e = this.espos(userId, t);
    // En el 2vs2 el lado es "a+b": cuenta si su espos@ está en el equipo.
    return e && luchador.split(/[^a-z0-9]+/i).includes(e) ? (this.s.apuestaEspos ?? 0) : 0;
  }

  /** "15 % de descuento en el mercado negro" (para el anuncio de la boda). */
  texto(bot: BrideId): string | null {
    return this.s.beneficios?.[bot]?.texto ?? null;
  }
}

/** Para las pruebas y los sistemas sin bodas: nadie está casado. */
export const SIN_BODAS: BodaPort = { espos: () => null, valor: () => null, apuestaEspos: () => 0 };
