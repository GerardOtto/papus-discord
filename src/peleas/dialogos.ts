// Diálogos de las peleas (GyroP, 30 nov. 2026): cuando un personaje habla, su línea sale aparte, debajo del turno, en
// negrita y entre «». Hablan en momentos clave (al usar su especial, al esquivar, al caer, al ganar) y cuando se cruzan
// con ciertos personajes (referencias del lore: Mesmerizer, el espejo de los Kagamine, Negitoro…). Frases fijas de
// content/peleas-dialogos.json, sin LLM (regla 4), sacadas del lore del motor y de content/lore-extra.json (regla 6).
// Una pelea no repite la misma frase. Lo usan el 1vs1, el 2vs2 y las raids.
import { readFileSync } from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

export const MOMENTOS = ["inicio", "especial", "esquiva", "cae", "gana"] as const;
export type Momento = (typeof MOMENTOS)[number];

/** Una línea dicha por alguien (id del luchador). */
export interface Dicho {
  dice: string;
  texto: string;
}

/** Cruce entre dos personajes: lo que se dicen si pelean uno contra otro y si van en el mismo equipo. */
export interface Cruce {
  a: string;
  b: string;
  contra?: Dicho[][];
  con?: Dicho[][];
}

export interface DatosDialogos {
  personajes: Record<string, Partial<Record<Momento, string[]>>>;
  cruces: Cruce[];
  /** Probabilidad de hablar en cada momento (los que falten: siempre). */
  probabilidad?: Partial<Record<Momento, number>>;
}

export function loadDialogos(file = path.join(REPO_ROOT, "content/peleas-dialogos.json")): DatosDialogos {
  const d = JSON.parse(readFileSync(file, "utf8")) as DatosDialogos;
  for (const [id, m] of Object.entries(d.personajes)) for (const k of Object.keys(m)) if (!MOMENTOS.includes(k as Momento)) throw new Error(`content/peleas-dialogos.json: ${id} tiene un momento desconocido «${k}»`);
  for (const c of d.cruces) {
    for (const g of [...(c.contra ?? []), ...(c.con ?? [])]) for (const x of g) if (x.dice !== c.a && x.dice !== c.b) throw new Error(`content/peleas-dialogos.json: en el cruce ${c.a}-${c.b} habla ${x.dice}`);
  }
  return d;
}

/** La línea tal como sale en el relato: «💬 **Teto: «¡Yo no soy una pera!»**». */
export const lineaDialogo = (nombre: string, texto: string): string => `💬 **${nombre}: «${texto}»**`;

/** Los diálogos de UNA pelea: no repite frases ni cruces. */
export class Dialogo {
  private readonly usadas = new Set<string>();
  private readonly cruzados = new Set<string>();

  constructor(
    private readonly d: DatosDialogos,
    private readonly nombre: (id: string) => string,
    private readonly rnd: () => number = Math.random,
  ) {}

  private sale(m: Momento): boolean {
    const p = this.d.probabilidad?.[m];
    return p === undefined || this.rnd() < p;
  }

  /** Lo que dice `id` en ese momento (null si no le toca o no tiene frases nuevas). `forzar`: sin sortear. */
  momento(id: string, m: Momento, forzar = false): string | null {
    if (!forzar && !this.sale(m)) return null;
    const libres = (this.d.personajes[id]?.[m] ?? []).filter((t) => !this.usadas.has(`${id}:${t}`));
    if (!libres.length) return null;
    const t = libres[Math.floor(this.rnd() * libres.length)]!;
    this.usadas.add(`${id}:${t}`);
    return lineaDialogo(this.nombre(id), t);
  }

  /** Lo que se dicen `a` y `b` la primera vez que se cruzan (contra o en el mismo equipo); [] si no hay nada. */
  cruce(a: string, b: string, tipo: "contra" | "con"): string[] {
    const k = `${tipo}:${[a, b].sort().join("+")}`;
    if (a === b || this.cruzados.has(k)) return [];
    this.cruzados.add(k);
    const c = this.d.cruces.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    const opciones = c?.[tipo] ?? [];
    if (!opciones.length) return [];
    const g = opciones[Math.floor(this.rnd() * opciones.length)]!;
    return g.map((x) => lineaDialogo(this.nombre(x.dice), x.texto));
  }

  /** El primer cruce «con» que haya dentro de un equipo (para el inicio de un 2vs2 o de una raid). */
  cruceEquipo(ids: string[]): string[] {
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const c = this.d.cruces.find((x) => (x.a === ids[i] && x.b === ids[j]) || (x.a === ids[j] && x.b === ids[i]));
      if (c?.con?.length) return this.cruce(ids[i]!, ids[j]!, "con");
    }
    return [];
  }

  /** Línea suelta de alguien (las frases de las habilidades de los jefes). */
  dice(id: string, texto: string): string {
    return lineaDialogo(this.nombre(id), texto);
  }
}
