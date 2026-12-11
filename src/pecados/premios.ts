// Premios de cada semana de los 7 pecados (GyroP, 25 nov. 2026; config/pecados.json premios): al cierre, el 1.º recibe
// el fondo y el título «El Demonio de la …» (Milenario), un sobre legendario y 1.000 Shaulitas; el 2.º, el título de su
// personaje (Mítica), un sobre raro y 500; el 3.º, un sobre raro y 200; del 4.º al 10.º, 100. Todo intercambiable.
import type { Objeto, TipoSobre } from "../coins/rules";
import { premioDe, type PecadosSettings, type SemanaPecado } from "./rules";

/** Lo que usa del monedero (src/coins/service.ts). */
export interface MonederoPremios {
  catalog: Objeto[];
  grant: (userId: string, objetoId: string, origen: string) => boolean;
  giveSobres: (userId: string, tipo: TipoSobre, n?: number) => void;
  adjust: (userId: string, bolsillo: "monedas", cantidad: number, motivo: string) => unknown;
}

const SOBRE: Record<TipoSobre, string> = { comun: "un sobre común", raro: "un sobre raro", legendario: "un sobre legendario" };
const TIPO: Record<string, string> = { fondo: "fondo", titulo: "título" };

/** Entrega el premio del puesto y devuelve qué fue, en palabras; null si ese puesto no tiene premio. */
export function entregarPremio(c: MonederoPremios, settings: PecadosSettings, s: SemanaPecado, userId: string, puesto: number): string | null {
  const p = premioDe(settings, c.catalog, s, puesto);
  if (!p) return null;
  const partes: string[] = [];
  const objetos = p.objetos.map((id) => c.catalog.find((o) => o.id === id)!).filter(Boolean);
  for (const o of objetos) c.grant(userId, o.id, `premio de la ${s.nombre}`);
  // «fondo y título «El Demonio de la Avaricia»» o «título «Juez de la Avaricia»».
  const fondos = objetos.filter((o) => o.tipo === "fondo");
  const otros = objetos.filter((o) => o.tipo !== "fondo");
  if (fondos.length && otros.length === 1 && otros[0]!.tipo === "titulo") partes.push(`${fondos.length > 1 ? `${fondos.length} fondos` : "fondo"} y título «${otros[0]!.valor}»`);
  else for (const o of objetos) partes.push(`${TIPO[o.tipo] ?? o.tipo} «${o.tipo === "titulo" ? o.valor : o.nombre}»`);
  if (p.sobre) {
    c.giveSobres(userId, p.sobre, 1);
    partes.push(SOBRE[p.sobre]);
  }
  if (p.monedas > 0) {
    c.adjust(userId, "monedas", p.monedas, `premio de la ${s.nombre} (${puesto}.º lugar)`);
    partes.push(`${p.monedas.toLocaleString("es-CL")} Shaulitas`);
  }
  if (!partes.length) return null;
  return partes.length === 1 ? partes[0]! : `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
}
