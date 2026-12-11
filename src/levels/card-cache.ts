// Caché de tarjetas dibujadas (plan del 10 dic. 2026): una tarjeta animada cuesta segundos de CPU en la VM chica y antes
// se dibujaba entera cada vez que alguien la pedía. Ahora se guarda en el DISCO (no en RAM, que es lo que falta) con
// una clave sacada de todo lo que se dibuja; mientras nada cambie, se manda el mismo archivo.
// Se vacía al arrancar (cada despliegue reinicia los bots, y así un cambio en el dibujo o en el arte nunca deja
// tarjetas viejas). Al pasar el límite de tamaño borra las que se usaron hace más tiempo.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CardData, CardEquip } from "./card";

/** Súbelo si cambia el dibujo sin reiniciar los bots (en la práctica, cada despliegue ya vacía el caché). */
export const CARD_RENDER_VERSION = 1;

const sha1 = (data: string | Buffer) => createHash("sha1").update(data).digest("hex");

/**
 * Clave de una tarjeta: todo lo que cambia el dibujo. null = no se puede guardar (un equipo armado a mano, sin
 * `firma`, podría traer dibujos que la clave no ve).
 */
export function claveTarjeta(d: CardData, e: CardEquip, formato: string): string | null {
  const resto = Object.keys(e).filter((k) => k !== "animado" && k !== "firma");
  const firma = e.firma ?? (resto.length === 0 ? "" : null);
  if (firma === null) return null;
  const datos = JSON.stringify(d, (_k, v: unknown) => {
    if (Buffer.isBuffer(v)) return `sha1:${sha1(v)}`;
    // JSON.stringify convierte los Buffer con toJSON antes de llamar al reemplazo.
    if (v && typeof v === "object" && (v as { type?: unknown }).type === "Buffer" && Array.isArray((v as { data?: unknown }).data))
      return `sha1:${sha1(Buffer.from((v as { data: number[] }).data))}`;
    return v;
  });
  return sha1(JSON.stringify([CARD_RENDER_VERSION, formato, datos, firma, !!e.animado, e.lado ?? null]));
}

export class CardCache {
  private bytes = 0;
  private readonly enCurso = new Map<string, Promise<Buffer>>();
  aciertos = 0;
  fallos = 0;

  constructor(
    private readonly dir: string,
    private readonly maxBytes = 500 * 1024 * 1024,
    vaciar = true,
  ) {
    if (vaciar) rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) this.bytes += statSync(path.join(dir, f)).size;
  }

  /** El archivo guardado con esa clave, o lo dibuja una sola vez (aunque lo pidan varios a la vez) y lo guarda. */
  async get(key: string, ext: string, make: () => Promise<Buffer>): Promise<Buffer> {
    const file = path.join(this.dir, `${key}.${ext}`);
    const guardada = this.leer(file);
    if (guardada) {
      this.aciertos++;
      return guardada;
    }
    const id = `${key}.${ext}`;
    const pendiente = this.enCurso.get(id);
    if (pendiente) return pendiente;
    this.fallos++;
    const p = make()
      .then((data) => {
        this.guardar(file, data);
        return data;
      })
      .finally(() => this.enCurso.delete(id));
    this.enCurso.set(id, p);
    return p;
  }

  private leer(file: string): Buffer | null {
    try {
      const data = readFileSync(file);
      const ahora = new Date();
      utimesSync(file, ahora, ahora);
      return data;
    } catch {
      return null;
    }
  }

  private guardar(file: string, data: Buffer): void {
    try {
      writeFileSync(file, data);
      this.bytes += data.length;
      if (this.bytes > this.maxBytes) this.recortar();
    } catch {
      // Sin disco, la tarjeta igual se entrega: solo no queda guardada.
    }
  }

  /** Borra las usadas hace más tiempo hasta quedar en el 80 % del límite. */
  private recortar(): void {
    const archivos = readdirSync(this.dir)
      .map((f) => {
        const p = path.join(this.dir, f);
        const s = statSync(p);
        return { p, size: s.size, t: s.mtimeMs };
      })
      .sort((a, b) => a.t - b.t);
    this.bytes = archivos.reduce((n, a) => n + a.size, 0);
    for (const a of archivos) {
      if (this.bytes <= this.maxBytes * 0.8) break;
      rmSync(a.p, { force: true });
      this.bytes -= a.size;
    }
  }
}

let tarjetas: CardCache | null = null;
let avatares: CardCache | null = null;

/** Lo llama main al arrancar; sin esto (pruebas, scripts) todo se dibuja como antes. */
export function configurarCacheTarjetas(dataDir: string): void {
  tarjetas = new CardCache(path.join(dataDir, "cache-tarjetas"));
  avatares = new CardCache(path.join(dataDir, "cache-avatares"), 50 * 1024 * 1024, false);
}

export function cacheTarjetas(): CardCache | null {
  return tarjetas;
}

/** Dibuja con caché si se puede (clave conocida y caché configurado); si no, dibuja directo. */
export function conCache(d: CardData, e: CardEquip, formato: string, ext: string, make: () => Promise<Buffer>): Promise<Buffer> {
  const key = tarjetas ? claveTarjeta(d, e, formato) : null;
  return key && tarjetas ? tarjetas.get(key, ext, make) : make();
}

/** Avatar de Discord guardado en disco: la URL cambia cuando el Papu cambia su avatar. */
export async function avatarConCache(url: string, bajar: (url: string) => Promise<Buffer | null>): Promise<Buffer | null> {
  if (!avatares) return bajar(url);
  try {
    return await avatares.get(sha1(url), "png", async () => {
      const b = await bajar(url);
      if (!b) throw new Error("sin avatar");
      return b;
    });
  } catch {
    return null;
  }
}
