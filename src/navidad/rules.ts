// Cajitas sorpresa de Navidad (GyroP, 10 dic. 2026; config/navidad.json). Funciones puras: cargar y validar la config,
// las fechas, el sorteo de premios y de cajas, y las horas de los regalos bajo el árbol. El premio lo decide el código,
// nunca el LLM (regla 4); las cajas solo se ganan jugando (regla 1: nada pagado es azar).
import { readFileSync } from "node:fs";
import path from "node:path";
import type { TipoSobre } from "../coins/rules";

export const TAMANOS = ["pequena", "mediana", "grande", "legendaria"] as const;
export type Tamano = (typeof TAMANOS)[number];

export type PremioCaja =
  | { tipo: "xp"; porcentaje: number; peso: number }
  | { tipo: "monedas"; valor: number; peso: number }
  | { tipo: "sobre"; sobre: TipoSobre; valor: number; peso: number }
  | { tipo: "cuota"; valor: number; peso: number }
  | { tipo: "tirada"; valor: number; peso: number }
  | { tipo: "consumible"; id: string; valor: number; peso: number }
  /** Carbón (GyroP, 11 dic. 2026): no da nada; cuenta para la lista de niños malos. */
  | { tipo: "carbon"; peso: number };

export interface CajaDef {
  nombre: string;
  emoji: string;
  /** Sorteos de la tabla al abrirla. */
  premios: number;
  tabla: PremioCaja[];
}

export interface Peso<T> {
  peso: number;
  caja?: T;
}

export interface NavidadSettings {
  activo: boolean;
  /** Días (de Chile, inclusive) en que se ganan cajas. */
  ganar: { desde: string; hasta: string };
  /** Último día (de Chile, inclusive) para abrirlas y regalarlas; el siguiente se borran. */
  vencen: string;
  xpMinima: number;
  cajas: Record<Tamano, CajaDef>;
  fabricar: Partial<Record<Tamano, { necesita: number; da: Tamano }>>;
  regalos: { cada: number; premio: { caja: Tamano; peso: number }[] };
  misiones: { caja: Tamano } | null;
  raid: { caja: Tamano } | null;
  /** Carbón: la insignia del primero que sale y el título del que más tiene (ids de config/objetos.json). */
  carbon?: { insignia: string; titulo: string } | null;
  sueltas: {
    porDia: number;
    desde: number;
    hasta: number;
    zona: string;
    minutos: number;
    maxPorPapuDia: number;
    /** Desde este momento (ISO) cuentan las cajas del tope del día: para reiniciar el tope de todos a mano. */
    reinicioTope?: string;
    cajas: { caja: Tamano; peso: number }[];
    /** Pesos de «Aleatorio» en /cajas soltar (sin el campo, los de `cajas`). */
    aleatorio?: { caja: Tamano; peso: number }[];
    canales: { canal: string; peso: number }[];
    bots: string[];
  } | null;
  /** Publicación en el foro #novedades al empezar (una sola vez). */
  anuncio?: { momento: string; bot: string; canal: string; titulo: string; etiquetas: string[]; texto: string } | null;
  nochebuena: { momento: string; canal: string; bot: string; primeros: number; cajaPrimeros: Tamano; cajaResto: Tamano; minutos: number } | null;
}

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const esTamano = (t: unknown): t is Tamano => TAMANOS.includes(t as Tamano);

/** Carga y valida config/navidad.json. `consumibles` = ids de los consumibles del mercado negro (para validar premios). */
export function loadNavidadSettings(file = path.join(REPO_ROOT, "config/navidad.json"), consumibles?: ReadonlySet<string>): NavidadSettings {
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  const s = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith("$"))) as unknown as NavidadSettings;
  validarNavidad(s, consumibles);
  return s;
}

export function validarNavidad(s: NavidadSettings, consumibles?: ReadonlySet<string>): void {
  const err = (m: string) => {
    throw new Error(`config/navidad.json: ${m}`);
  };
  if (!DIA.test(s.ganar?.desde ?? "") || !DIA.test(s.ganar?.hasta ?? "") || s.ganar.desde > s.ganar.hasta) err("ganar.desde y ganar.hasta son AAAA-MM-DD y desde va antes");
  if (!DIA.test(s.vencen ?? "") || s.vencen < s.ganar.hasta) err("vencen es AAAA-MM-DD y va después de ganar.hasta");
  for (const t of TAMANOS) {
    const c = s.cajas?.[t];
    if (!c) err(`falta la caja ${t}`);
    if (!(Number.isInteger(c!.premios) && c!.premios >= 1)) err(`${t}: premios es un entero desde 1`);
    if (!c!.tabla.length) err(`${t}: la tabla está vacía`);
    for (const p of c!.tabla) {
      if (!(p.peso > 0)) err(`${t}: cada premio necesita peso mayor que 0`);
      if (p.tipo === "xp" ? !(p.porcentaje > 0) : p.tipo !== "carbon" && !(Number.isInteger(p.valor) && p.valor > 0)) err(`${t}: premio ${p.tipo} sin valor`);
      if (p.tipo === "sobre" && !["comun", "raro", "legendario"].includes(p.sobre)) err(`${t}: sobre ${p.sobre} no existe`);
      if (p.tipo === "consumible" && consumibles && !consumibles.has(p.id)) err(`${t}: el consumible ${p.id} no está en config/mercado.json`);
      if (!["xp", "monedas", "sobre", "cuota", "tirada", "consumible", "carbon"].includes(p.tipo)) err(`${t}: tipo de premio desconocido`);
    }
  }
  for (const [t, f] of Object.entries(s.fabricar ?? {})) {
    if (!esTamano(t) || !esTamano(f.da) || TAMANOS.indexOf(f.da) <= TAMANOS.indexOf(t)) err(`fabricar.${t}: da una caja más grande`);
    if (!(Number.isInteger(f.necesita) && f.necesita >= 2)) err(`fabricar.${t}: necesita es un entero desde 2`);
  }
  if (!(Number.isInteger(s.regalos?.cada) && s.regalos.cada >= 1) || !s.regalos.premio.length || s.regalos.premio.some((p) => !esTamano(p.caja) || !(p.peso > 0))) err("regalos: cada y premio");
  if (s.misiones && !esTamano(s.misiones.caja)) err("misiones.caja");
  if (s.raid && !esTamano(s.raid.caja)) err("raid.caja");
  if (s.carbon && (!s.carbon.insignia || !s.carbon.titulo)) err("carbon: insignia y titulo");
  const su = s.sueltas;
  if (su) {
    if (!(Number.isInteger(su.porDia) && su.porDia >= 0)) err("sueltas.porDia");
    if (!(Number.isInteger(su.desde) && Number.isInteger(su.hasta) && su.desde >= 0 && su.hasta <= 24 && su.desde < su.hasta)) err("sueltas.desde y sueltas.hasta son horas de 0 a 24");
    if (!(su.minutos > 0) || !(su.maxPorPapuDia >= 1)) err("sueltas.minutos y sueltas.maxPorPapuDia");
    if (!su.cajas.length || su.cajas.some((c) => !esTamano(c.caja) || !(c.peso > 0))) err("sueltas.cajas");
    if (su.aleatorio && (!su.aleatorio.length || su.aleatorio.some((c) => !esTamano(c.caja) || !(c.peso > 0)))) err("sueltas.aleatorio");
    if (su.reinicioTope !== undefined && Number.isNaN(Date.parse(su.reinicioTope))) err("sueltas.reinicioTope es una fecha ISO");
    if (!su.canales.length || su.canales.some((c) => !c.canal || !(c.peso > 0))) err("sueltas.canales");
    if (!su.bots.length) err("sueltas.bots");
  }
  const an = s.anuncio;
  if (an && (Number.isNaN(Date.parse(an.momento)) || !an.titulo || an.titulo.length > 100 || !an.texto || an.texto.length > 2000)) err("anuncio: momento, titulo (hasta 100) y texto (hasta 2000)");
  const n = s.nochebuena;
  if (n && (Number.isNaN(Date.parse(n.momento)) || !esTamano(n.cajaPrimeros) || !esTamano(n.cajaResto) || !(n.primeros >= 0) || !(n.minutos > 0))) err("nochebuena");
}

/** ¿Se ganan cajas ese día (de Chile)? */
export const enNavidad = (s: NavidadSettings, day: string): boolean => s.activo && day >= s.ganar.desde && day <= s.ganar.hasta;

/** ¿Todavía se pueden abrir y regalar ese día? (después de `vencen` se borran). */
export const vigentes = (s: NavidadSettings, day: string): boolean => day <= s.vencen;

/** Elige al azar según los pesos. Devuelve el índice. */
export function sortear(lista: readonly { peso: number }[], rnd: () => number = Math.random): number {
  const total = lista.reduce((a, p) => a + p.peso, 0);
  let r = rnd() * total;
  for (let i = 0; i < lista.length; i++) {
    r -= lista[i]!.peso;
    if (r < 0) return i;
  }
  return lista.length - 1;
}

/** Los premios que salen al abrir una caja (sorteos de su tabla). */
export function premiosDe(s: NavidadSettings, t: Tamano, rnd: () => number = Math.random): PremioCaja[] {
  const c = s.cajas[t];
  return Array.from({ length: c.premios }, () => c.tabla[sortear(c.tabla, rnd)]!);
}

/** Caja al azar de una lista con pesos. */
export const cajaAlAzar = (lista: readonly { caja: Tamano; peso: number }[], rnd: () => number = Math.random): Tamano => lista[sortear(lista, rnd)]!.caja;

/** Horas (ms) de los regalos bajo el árbol de un día: `porDia` momentos al azar entre `desde` y `hasta`, ordenados. */
export function horasSueltas(inicioDia: number, su: NonNullable<NavidadSettings["sueltas"]>, rnd: () => number = Math.random): number[] {
  const a = inicioDia + su.desde * 3_600_000;
  const b = inicioDia + su.hasta * 3_600_000;
  return Array.from({ length: su.porDia }, () => Math.floor(a + rnd() * (b - a))).sort((x, y) => x - y);
}

const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(Math.round(n));
const SOBRE: Record<TipoSobre, [string, string]> = { comun: ["sobre común", "sobres comunes"], raro: ["sobre raro", "sobres raros"], legendario: ["sobre legendario", "sobres legendarios"] };

/** Nombre de una caja con su emoji ("🎁 Cajita pequeña"), en plural si n ≠ 1 ("3 🎁 Cajitas pequeñas"). */
export function nombreCaja(s: NavidadSettings, t: Tamano, n?: number): string {
  const c = s.cajas[t];
  if (n === undefined) return `${c.emoji} ${c.nombre}`;
  if (n === 1) return `1 ${c.emoji} ${c.nombre}`;
  const plural = c.nombre
    .split(" ")
    .map((w) => (/[aeiouáéíóú]$/i.test(w) ? `${w}s` : w))
    .join(" ");
  return `${fmt(n)} ${c.emoji} ${plural}`;
}

export { fmt as fmtNavidad, SOBRE as SOBRE_NOMBRE };
