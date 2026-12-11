// Raid de jefe (GyroP, 28 nov. 2026): un JEFE contra un equipo de Vocaloids, con las reglas del 1vs1. En cada turno el
// jefe se enfrenta a uno de los que siguen en pie (al azar) y a veces suelta un golpe en área que daña a los demás.
// Gana el equipo si el jefe cae; gana el jefe si caen todos; si se acaba el tiempo, quien conserve más vida (en %).
// La vida del jefe se ajusta en cada raid (simulando) para que gane más o menos el `objetivoJefe` de las veces.
// Apuestas libres como en el hipódromo (varios boletos), pero con cuota FIJA: al jefe, al equipo o a que un personaje
// siga vivo al final; la cuota sale de simular muchas raids y no cambia con lo que apuesten los Papus. Funciones puras;
// sin LLM (regla 4).
// Habilidades de los jefes propios de la raid (grupo "jefe", 30 nov. 2026; GyroP): Migatte no Gokui de Goku (esquiva el
// primer golpe de cada integrante y se cansa con los turnos), la gula de Banica Conchita (se come a un integrante débil
// y recupera vida) y el hechizo de Sateriasis Venomania (un integrante se pasa a su lado hasta que el duque cae). Van
// dentro de la simulación, así que la vida calibrada y las cuotas ya las cuentan.
// Los 4 pecados que faltaban (GyroP, 2 dic. 2026): la reverencia de Riliane (el que se arrodilla no le hace daño unos
// turnos), la ira de Nemesis Sudou (pega más mientras menos vida le queda), la envidia de Kayo Sudou (le quita ataque a
// un integrante y se lo queda) y el sueño de Margarita Blankenheim (un integrante se duerme unos turnos).
import { exchange, oddsFor, type FighterId, type Luchador, type PeleaSettings, type Turno } from "./rules";

export interface RaidSettings {
  activo: boolean;
  /** Raid automática del día ("HH:MM", zona de config/peleas.json). Vacío = sin raid automática. */
  horario: string;
  /** Jefes posibles (ids de luchadores). Vacío = los invitados especiales. */
  jefes: FighterId[];
  /** Integrantes del equipo. */
  equipo: number;
  /** Probabilidad de que gane el jefe a la que se ajusta su vida (0,2 a 0,8). */
  objetivoJefe: number;
  /** Ataque que suma el jefe. */
  ataqueExtra: number;
  maxTurnos: number;
  /** Golpe en área: probabilidad por turno y daño a cada integrante en pie que no está peleando con el jefe. */
  area: { probabilidad: number; dano: number };
  /** Lo máximo que apuesta un Papu en una raid sumando todos sus boletos. */
  maximoPorRaid: number;
}

/**
 * Lo que pasa en un evento de una habilidad: lo que dice el jefe, lo que dice el integrante (salen como diálogo, aparte,
 * en negrita y entre «») y una nota del narrador que va en la línea del evento.
 */
export interface EscenaRaid {
  jefe?: string;
  heroe?: string;
  nota?: string;
}

/** Escena por integrante (id del luchador) y la de cualquiera ("*"). */
export type FrasesRaid = Record<FighterId | "*", EscenaRaid>;

/** Integrante al que la habilidad no le hace efecto: su escena y el daño que le hace al jefe. */
export type InmuneRaid = EscenaRaid & { dano?: number };

export type MecanicaRaid =
  /** Esquiva el primer golpe de cada integrante; su agilidad baja `cansancio` por turno hasta `agilidadMinima`. */
  | { tipo: "migatte"; cansancio: number; agilidadMinima: number }
  /** Con `probabilidad` por turno se come al integrante más débil con `umbral` (0 a 1) de su vida o menos y recupera
   * `cura` (0 a 1) de la vida máxima de ese integrante. Hasta `maximo` por raid. */
  | { tipo: "devorar"; probabilidad: number; umbral: number; cura: number; maximo: number; frases: FrasesRaid }
  /** Con `probabilidad` por turno hechiza a un integrante (si quedan dos o más en pie): se pasa a su lado y cada turno
   * uno de los hechizados ataca al que pelea con el jefe. Si el jefe cae, el hechizo se rompe y vuelven; si no, se
   * quedan con él (no cuentan como vivos). Los `inmunes` no caen y pueden dañar al jefe. Hasta `maximo` por raid. */
  | { tipo: "seduccion"; probabilidad: number; maximo: number; inmunes: Record<FighterId, InmuneRaid>; frases: FrasesRaid }
  /** Con `probabilidad` por turno soborna a un integrante (si quedan dos o más en pie): deja de pelear, nadie lo ataca y
   * al final cuenta como vivo (gane quien gane), pero ya no ayuda al equipo. Los `inmunes` rechazan el soborno y pueden
   * dañar al jefe. Hasta `maximo` por raid (Gallerian, 30 nov. 2026). */
  | { tipo: "soborno"; probabilidad: number; maximo: number; inmunes: Record<FighterId, InmuneRaid>; frases: FrasesRaid }
  /** Con `probabilidad` por turno hace arrodillarse a un integrante en pie durante `turnos` turnos: mientras siga de
   * rodillas, sus golpes no le hacen daño al jefe. Los `inmunes` no se arrodillan. Hasta `maximo` por raid (Riliane). */
  | { tipo: "reverencia"; probabilidad: number; turnos: number; maximo: number; inmunes: Record<FighterId, InmuneRaid>; frases: FrasesRaid }
  /** Cada `paso` (0 a 1) de vida que pierde, el jefe suma `ataque`, hasta `maximo` veces; `frases[k]` es lo que dice al
   * subir al nivel k + 1 (Nemesis Sudou). */
  | { tipo: "furia"; paso: number; ataque: number; maximo: number; frases: string[] }
  /** Con `probabilidad` por turno le quita `robo` de ataque al integrante en pie con más ataque (sin bajar de 1) y lo
   * suma al suyo; una vez por cada uno de los `objetos` que le envidia (Kayo Sudou). */
  | { tipo: "envidia"; probabilidad: number; robo: number; objetos: string[]; frases: FrasesRaid }
  /** Con `probabilidad` por turno duerme a un integrante (si quedan dos o más en pie) durante `turnos` turnos: no pelea
   * ni lo atacan, y despierta solo (o si ya no queda nadie despierto). Hasta `maximo` por raid (Margarita). */
  | { tipo: "dormir"; probabilidad: number; turnos: number; maximo: number; frases: FrasesRaid }
  /** Con `probabilidad` por turno grita: cada integrante en pie (despierto, no hechizado ni sobornado) pierde `dano` de
   * vida, `sube` más en cada grito, hasta `maximo` gritos por raid; `frases[k]` es lo que grita la vez k + 1. Los
   * `inmunes` no lo sienten (y pueden dañar al jefe con `dano`). Con `dueto`, si `vocaloid` no está en el equipo, con su
   * `probabilidad` por turno lo llama y golpean juntos a un integrante en pie: el ataque de los dos + `extra`, menos la
   * mitad de la defensa; hasta su `maximo` por raid. Ado, 11 dic. 2026 (dueto con Miku: «Sakura Biyori and Time Machine»). */
  | {
      tipo: "grito";
      probabilidad: number;
      dano: number;
      sube: number;
      maximo: number;
      frases: string[];
      inmunes: Record<FighterId, InmuneRaid>;
      dueto?: { probabilidad: number; maximo: number; extra: number; vocaloid: FighterId; nombre: string; cancion?: string; jefe?: string; invocado?: string };
    }
  /** Con `probabilidad` por turno manda a pelear a uno de sus `vocaloids` que no esté en el equipo: le pega a un
   * integrante en pie con su ataque + `extra` (menos la mitad de la defensa). Hasta `maximo` por raid. Con `reinicio`,
   * una sola vez, al bajar de `umbral` (0 a 1) de vida, recupera `cura` (0 a 1) de su vida (Yairo Pi, 11 dic. 2026). */
  | {
      tipo: "invocar";
      probabilidad: number;
      maximo: number;
      extra: number;
      vocaloids: Record<FighterId, { nombre: string; jefe?: string; invocado?: string }>;
      reinicio?: { umbral: number; cura: number; frase?: string; nota?: string };
    };

/** Habilidad de un jefe de raid (se explica en el anuncio). */
export interface HabilidadRaid {
  nombre: string;
  descripcion: string;
  mecanica: MecanicaRaid;
}

const prob = (x: number) => x >= 0 && x <= 1;

export function validarHabilidad(id: FighterId, h: HabilidadRaid): void {
  const m = h.mecanica;
  const err = (t: string) => new Error(`config/peleas.json: habilidad de ${id}: ${t}`);
  if (!h.nombre || !h.descripcion) throw err("necesita nombre y descripcion");
  if (m.tipo === "migatte") {
    if (!(m.cansancio >= 0 && m.agilidadMinima >= 0)) throw err("cansancio y agilidadMinima >= 0");
  } else if (m.tipo === "devorar") {
    if (!prob(m.probabilidad) || !prob(m.umbral) || !prob(m.cura) || !(m.maximo >= 1)) throw err("probabilidad, umbral y cura van de 0 a 1 y maximo >= 1");
    if (!m.frases?.["*"]) throw err('falta la frase "*"');
    for (const [k, v] of Object.entries(m.frases)) if (!(v.jefe || v.heroe || v.nota)) throw err(`la frase ${k} necesita jefe, heroe o nota`);
  } else if (m.tipo === "seduccion" || m.tipo === "soborno" || m.tipo === "reverencia") {
    if (!prob(m.probabilidad) || !(m.maximo >= 1)) throw err("probabilidad va de 0 a 1 y maximo >= 1");
    if (m.tipo === "reverencia" && !(m.turnos >= 1)) throw err("turnos >= 1");
    if (!m.frases?.["*"]) throw err('falta la frase "*"');
    for (const [k, v] of Object.entries(m.inmunes ?? {})) if (!(v.jefe || v.heroe || v.nota) || !((v.dano ?? 0) >= 0)) throw err(`inmune ${k} necesita jefe, heroe o nota (y dano >= 0)`);
  } else if (m.tipo === "furia") {
    if (!(m.paso > 0 && m.paso < 1) || !(m.ataque >= 1) || !(m.maximo >= 1)) throw err("paso va de 0 a 1, ataque y maximo >= 1");
  } else if (m.tipo === "envidia") {
    if (!prob(m.probabilidad) || !(m.robo >= 1) || !m.objetos?.length) throw err("probabilidad va de 0 a 1, robo >= 1 y hace falta algún objeto");
    if (!m.frases?.["*"]) throw err('falta la frase "*"');
  } else if (m.tipo === "dormir") {
    if (!prob(m.probabilidad) || !(m.turnos >= 1) || !(m.maximo >= 1)) throw err("probabilidad va de 0 a 1, turnos y maximo >= 1");
    if (!m.frases?.["*"]) throw err('falta la frase "*"');
  } else if (m.tipo === "grito") {
    if (!prob(m.probabilidad) || !(m.dano >= 1) || !(m.sube >= 0) || !(m.maximo >= 1)) throw err("probabilidad va de 0 a 1, dano y maximo >= 1 y sube >= 0");
    if (!Array.isArray(m.frases) || m.frases.length < m.maximo) throw err("hace falta una frase por cada grito (maximo)");
    for (const [k, v] of Object.entries(m.inmunes ?? {})) if (!(v.jefe || v.heroe || v.nota) || !((v.dano ?? 0) >= 0)) throw err(`inmune ${k} necesita jefe, heroe o nota (y dano >= 0)`);
    const u = m.dueto;
    if (u && (!prob(u.probabilidad) || !(u.maximo >= 1) || !(u.extra >= 0) || !u.vocaloid || !u.nombre)) throw err("dueto: probabilidad de 0 a 1, maximo >= 1, extra >= 0, vocaloid y nombre");
  } else if (m.tipo === "invocar") {
    if (!prob(m.probabilidad) || !(m.maximo >= 1) || !(m.extra >= 0)) throw err("probabilidad va de 0 a 1, maximo >= 1 y extra >= 0");
    if (!Object.keys(m.vocaloids ?? {}).length) throw err("hace falta algún Vocaloid que mandar a pelear");
    for (const [k, v] of Object.entries(m.vocaloids)) if (!v.nombre) throw err(`el Vocaloid ${k} necesita nombre`);
    if (m.reinicio && (!prob(m.reinicio.umbral) || !prob(m.reinicio.cura))) throw err("reinicio: umbral y cura van de 0 a 1");
  } else throw err(`tipo desconocido ${(m as { tipo: string }).tipo}`);
}

export function validarRaid(r: RaidSettings, s: PeleaSettings): void {
  if (r.horario && !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.horario)) throw new Error("config/peleas.json: raid.horario es HH:MM");
  if (!(r.equipo >= 2 && r.equipo <= 4)) throw new Error("config/peleas.json: raid.equipo va de 2 a 4 (los botones de Discord no dan para más)");
  if (!(r.objetivoJefe >= 0.2 && r.objetivoJefe <= 0.8)) throw new Error("config/peleas.json: raid.objetivoJefe va de 0,2 a 0,8");
  if (!(r.maxTurnos >= 10) || !(r.ataqueExtra >= 0)) throw new Error("config/peleas.json: raid.maxTurnos >= 10 y ataqueExtra >= 0");
  if (!(r.area.probabilidad >= 0 && r.area.probabilidad <= 1 && r.area.dano >= 0)) throw new Error("config/peleas.json: revisa raid.area");
  if (!(r.maximoPorRaid >= s.apuestas.minima)) throw new Error("config/peleas.json: raid.maximoPorRaid >= apuestas.minima");
  for (const j of r.jefes) if (!s.luchadores[j]) throw new Error(`config/peleas.json: el jefe ${j} no es un luchador`);
  for (const [id, l] of Object.entries(s.luchadores)) if (l.habilidad) validarHabilidad(id, l.habilidad);
}

/** Jefes posibles: los de la config o, si no hay, los invitados especiales y los jefes propios de la raid. */
export function jefesPosibles(r: RaidSettings, s: PeleaSettings): FighterId[] {
  return r.jefes.length ? r.jefes : Object.keys(s.luchadores).filter((id) => s.luchadores[id]!.grupo === "especial" || s.luchadores[id]!.grupo === "jefe");
}

/** El jefe con su vida de raid y el ataque extra. */
export function jefeDeRaid(base: Luchador, vida: number, r: RaidSettings): Luchador {
  return { ...base, vida, ataque: base.ataque + r.ataqueExtra };
}

/** Lo que hizo la habilidad del jefe en un turno (índices del equipo). */
export type EventoRaid =
  /** Migatte: esquivó el primer golpe de ese integrante. */
  | { tipo: "migatte"; heroe: number }
  /** Migatte: llegó a su agilidad mínima. */
  | { tipo: "cansancio" }
  | { tipo: "devora"; heroe: number; cura: number }
  | { tipo: "seduce"; heroe: number }
  /** El hechizo o el soborno no le hizo efecto (y quizás dañó al jefe). */
  | { tipo: "inmune"; heroe: number; dano: number }
  /** Soborno: ese integrante deja de pelear. */
  | { tipo: "soborna"; heroe: number }
  /** Un hechizado atacó al que peleaba con el jefe. */
  | { tipo: "aliado"; aliado: number; heroe: number; dano: number }
  /** El jefe cayó y el hechizo se rompió: vuelven con el equipo. */
  | { tipo: "libera"; heroes: number[] }
  /** Reverencia: ese integrante se arrodilla. */
  | { tipo: "arrodilla"; heroe: number }
  /** Reverencia: el que está de rodillas le acertó, pero no le hizo daño. */
  | { tipo: "rodillas"; heroe: number }
  /** Furia: el jefe sube al nivel `nivel` (1 en adelante) y su ataque extra queda en `ataque`. */
  | { tipo: "furia"; nivel: number; ataque: number }
  /** Envidia: le quitó `robo` de ataque a ese integrante con el objeto número `objeto`. */
  | { tipo: "envidia"; heroe: number; objeto: number; robo: number }
  | { tipo: "duerme"; heroe: number }
  | { tipo: "despierta"; heroes: number[] }
  /** Yairo Pi manda a pelear a `vocaloid` (id), que le pega `dano` al integrante `heroe`. */
  | { tipo: "invoca"; vocaloid: FighterId; heroe: number; dano: number }
  /** Yairo Pi reinicia el server y recupera `cura`. */
  | { tipo: "reinicia"; cura: number }
  /** Grito de Ado (nivel = cuántos lleva): `heroes` pierden `dano`; a los `inmunes` no les hace nada. */
  | { tipo: "dueto"; heroe: number; dano: number }
  | { tipo: "grito"; nivel: number; dano: number; heroes: number[]; inmunes: number[]; danoJefe: number };

export interface TurnoRaid {
  n: number;
  /** Integrante del equipo que se enfrentó al jefe. */
  heroe: number;
  /** El intercambio: índice 0 = el jefe, 1 = el integrante. */
  turno: Turno;
  /** Daño del golpe en área a cada integrante (null si no hubo). */
  area: number[] | null;
  vidaJefe: number;
  vidas: number[];
  /** Integrantes que cayeron en este turno (también los que se comió el jefe). */
  caen: number[];
  /** Lo que hizo la habilidad del jefe. */
  eventos: EventoRaid[];
  /** Quién está hechizado al final del turno. */
  hechizados: boolean[];
  /** Quién está sobornado al final del turno (no pelea, pero sigue vivo). */
  sobornados: boolean[];
  /** Quién está dormido al final del turno (no pelea; sigue vivo). */
  dormidos: boolean[];
  /** Quién está de rodillas al final del turno (pelea, pero no le hace daño al jefe). */
  arrodillados: boolean[];
}

export interface ResultadoRaid {
  turnos: TurnoRaid[];
  ganador: "jefe" | "equipo";
  porPuntos: boolean;
  /** Quién del equipo sigue vivo al final. */
  vivos: boolean[];
}

/** Id de cada integrante (los luchadores son los mismos objetos de config/peleas.json). */
function idsDe(s: PeleaSettings, equipo: Luchador[]): (FighterId | null)[] {
  const ids = Object.keys(s.luchadores);
  return equipo.map((l) => ids.find((k) => s.luchadores[k] === l) ?? null);
}

/** Frase de una habilidad para ese integrante (la suya o la de cualquiera). */
export const fraseDe = (f: FrasesRaid, id: FighterId | null | undefined): EscenaRaid => (id && f[id]) || f["*"] || {};

export function simulateRaid(s: PeleaSettings, r: RaidSettings, jefe: Luchador, equipo: Luchador[], rnd: () => number = Math.random): ResultadoRaid {
  const m = jefe.habilidad?.mecanica;
  const ids = m && ("inmunes" in m || m.tipo === "invocar") ? idsDe(s, equipo) : [];
  // Copias: la envidia de Kayo les baja el ataque, y los luchadores son los objetos de la config.
  equipo = equipo.map((l) => ({ ...l }));
  let vidaJefe = jefe.vida;
  const vidas = equipo.map((l) => l.vida);
  const usado = equipo.map(() => false);
  const hechizado = equipo.map(() => false);
  const sobornado = equipo.map(() => false);
  const leido = equipo.map(() => false);
  let usadoJefe = false;
  let cansado = false;
  let devorados = 0;
  let hechizos = 0;
  /** Turnos que le quedan dormido (Margarita) o de rodillas (Riliane) a cada integrante. */
  const sueno = equipo.map(() => 0);
  const rodillas = equipo.map(() => 0);
  let furia = 0;
  let envidias = 0;
  let robado = 0;
  let gritos = 0;
  let duetos = 0;
  let invocados = 0;
  let reiniciado = false;
  const turnos: TurnoRaid[] = [];
  const enPie = () => vidas.flatMap((v, i) => (v > 0 && !hechizado[i] && !sobornado[i] && !sueno[i] ? [i] : []));
  /** Despierta a los que ya cumplieron su sueño (o a todos) y les descuenta un turno a los demás. */
  const despertar = (eventos: EventoRaid[], todos: boolean) => {
    const heroes = sueno.flatMap((t, i) => (t > 0 && vidas[i]! > 0 && (todos || t === 1) ? [i] : []));
    sueno.forEach((t, i) => (sueno[i] = heroes.includes(i) ? 0 : todos ? t : Math.max(0, t - 1)));
    if (heroes.length) eventos.push({ tipo: "despierta", heroes });
  };
  for (let n = 1; n <= r.maxTurnos; n++) {
    const eventos: EventoRaid[] = [];
    // El sueño de Margarita se acaba solo.
    if (m?.tipo === "dormir" && n > 1) despertar(eventos, false);
    let J = jefe;
    if (m?.tipo === "furia") J = { ...jefe, ataque: jefe.ataque + furia * m.ataque };
    if (m?.tipo === "envidia" && robado) J = { ...jefe, ataque: jefe.ataque + robado };
    if (m?.tipo === "migatte") {
      const ag = Math.max(m.agilidadMinima, jefe.agilidad - m.cansancio * (n - 1));
      J = { ...jefe, agilidad: ag };
      if (!cansado && ag === m.agilidadMinima && ag < jefe.agilidad) {
        cansado = true;
        eventos.push({ tipo: "cansancio" });
      }
    }
    const pie = enPie();
    const h = pie[Math.floor(rnd() * pie.length)]!;
    const us: [boolean, boolean] = [usadoJefe, usado[h]!];
    const vida: [number, number] = [vidaJefe, vidas[h]!];
    const x = exchange(s, [J, equipo[h]!], vida, us, rnd);
    usadoJefe = us[0];
    usado[h] = us[1];
    // Migatte no Gokui: el primer golpe que le acierta cada integrante no lo toca (salvo que se estuviera cubriendo).
    if (m?.tipo === "migatte" && x.dano[0] > 0) {
      if (!leido[h] && x.acciones[0] !== "bloqueo") {
        x.dano[0] = 0;
        x.esquivo[0] = true;
        eventos.push({ tipo: "migatte", heroe: h });
      }
      leido[h] = true;
    }
    // Reverencia de Riliane: de rodillas, su golpe no le hace daño.
    if (rodillas[h]! > 0 && x.dano[0] > 0) {
      x.dano[0] = 0;
      eventos.push({ tipo: "rodillas", heroe: h });
    }
    vidaJefe = Math.min(jefe.vida, vidaJefe + x.cura[0]) - x.dano[0];
    vidas[h] = Math.min(equipo[h]!.vida, vidas[h]! + x.cura[1]) - x.dano[1];
    const caen: number[] = vidas[h]! <= 0 ? [h] : [];
    const cae = (i: number) => {
      if (vidas[i]! <= 0 && !caen.includes(i)) caen.push(i);
    };
    // Un hechizado ataca al que pelea con el jefe.
    const aliados = hechizado.flatMap((v, i) => (v ? [i] : []));
    if (vidaJefe > 0 && aliados.length && vidas[h]! > 0) {
      const a = aliados[Math.floor(rnd() * aliados.length)]!;
      const d = Math.max(1, equipo[a]!.ataque - Math.floor(equipo[h]!.defensa / 2));
      vidas[h] = vidas[h]! - d;
      eventos.push({ tipo: "aliado", aliado: a, heroe: h, dano: d });
      cae(h);
    }
    let area: number[] | null = null;
    if (vidaJefe > 0 && r.area.dano > 0 && rnd() < r.area.probabilidad) {
      area = vidas.map((v, i) => (i !== h && v > 0 && !hechizado[i] && !sobornado[i] && !sueno[i] ? r.area.dano : 0));
      area.forEach((d, i) => {
        if (!d) return;
        vidas[i] = vidas[i]! - d;
        cae(i);
      });
    }
    // Ado: «¡Usseewa!» a todos los que siguen en pie, cada vez más fuerte (los inmunes no lo sienten).
    if (m?.tipo === "grito" && vidaJefe > 0 && gritos < m.maximo && rnd() < m.probabilidad) {
      const d = m.dano + gritos * m.sube;
      gritos++;
      const heroes: number[] = [];
      const inmunes: number[] = [];
      let danoJefe = 0;
      for (const i of enPie()) {
        const inm = ids[i] ? m.inmunes[ids[i]!] : undefined;
        if (inm) {
          inmunes.push(i);
          danoJefe += inm.dano ?? 0;
          continue;
        }
        heroes.push(i);
        vidas[i] = vidas[i]! - d;
        cae(i);
      }
      vidaJefe -= danoJefe;
      eventos.push({ tipo: "grito", nivel: gritos, dano: d, heroes, inmunes, danoJefe });
    }
    // Ado: dueto con Miku (si no está en el equipo): golpean juntas a un integrante en pie.
    const u = m?.tipo === "grito" ? m.dueto : undefined;
    if (u && vidaJefe > 0 && duetos < u.maximo && s.luchadores[u.vocaloid] && !ids.includes(u.vocaloid) && rnd() < u.probabilidad) {
      const pie = enPie();
      if (pie.length) {
        const k = pie[Math.floor(rnd() * pie.length)]!;
        const d = Math.max(1, J.ataque + s.luchadores[u.vocaloid]!.ataque + u.extra - Math.floor(equipo[k]!.defensa / 2));
        vidas[k] = vidas[k]! - d;
        duetos++;
        eventos.push({ tipo: "dueto", heroe: k, dano: d });
        cae(k);
      }
    }
    // Yairo Pi: manda a pelear a uno de sus Vocaloids (que no esté en el equipo) contra un integrante en pie.
    if (m?.tipo === "invocar" && vidaJefe > 0 && invocados < m.maximo && rnd() < m.probabilidad) {
      const libres = Object.keys(m.vocaloids).filter((v) => s.luchadores[v] && !ids.includes(v));
      const pie = enPie();
      if (libres.length && pie.length) {
        const v = libres[Math.floor(rnd() * libres.length)]!;
        const k = pie[Math.floor(rnd() * pie.length)]!;
        const d = Math.max(1, s.luchadores[v]!.ataque + m.extra - Math.floor(equipo[k]!.defensa / 2));
        vidas[k] = vidas[k]! - d;
        invocados++;
        eventos.push({ tipo: "invoca", vocaloid: v, heroe: k, dano: d });
        cae(k);
      }
    }
    // Yairo Pi: una vez, al quedar bajo el umbral, reinicia el server y se recupera.
    if (m?.tipo === "invocar" && m.reinicio && !reiniciado && vidaJefe > 0 && vidaJefe <= jefe.vida * m.reinicio.umbral) {
      const cura = Math.max(1, Math.round(jefe.vida * m.reinicio.cura));
      vidaJefe = Math.min(jefe.vida, vidaJefe + cura);
      reiniciado = true;
      eventos.push({ tipo: "reinicia", cura });
    }
    // La gula de Banica: se come al más débil (si está bajo el umbral) y recupera vida.
    if (m?.tipo === "devorar" && vidaJefe > 0 && devorados < m.maximo && rnd() < m.probabilidad) {
      const presa = enPie()
        .filter((i) => vidas[i]! <= equipo[i]!.vida * m.umbral)
        .sort((a, b) => vidas[a]! / equipo[a]!.vida - vidas[b]! / equipo[b]!.vida)[0];
      if (presa !== undefined) {
        const cura = Math.max(1, Math.round(equipo[presa]!.vida * m.cura));
        vidas[presa] = 0;
        vidaJefe = Math.min(jefe.vida, vidaJefe + cura);
        devorados++;
        eventos.push({ tipo: "devora", heroe: presa, cura });
        cae(presa);
      }
    }
    // El hechizo de Venomania (se pasa a su lado) o el soborno de Gallerian (deja de pelear); nunca el último en pie.
    if ((m?.tipo === "seduccion" || m?.tipo === "soborno") && vidaJefe > 0 && hechizos < m.maximo && rnd() < m.probabilidad) {
      const libres = enPie();
      if (libres.length >= 2) {
        const k = libres[Math.floor(rnd() * libres.length)]!;
        const inm = ids[k] ? m.inmunes[ids[k]!] : undefined;
        if (inm) {
          const d = inm.dano ?? 0;
          vidaJefe -= d;
          eventos.push({ tipo: "inmune", heroe: k, dano: d });
        } else if (m.tipo === "soborno") {
          sobornado[k] = true;
          hechizos++;
          eventos.push({ tipo: "soborna", heroe: k });
        } else {
          hechizado[k] = true;
          hechizos++;
          eventos.push({ tipo: "seduce", heroe: k });
        }
      }
    }
    for (let i = 0; i < rodillas.length; i++) if (rodillas[i]! > 0) rodillas[i]!--;
    // Riliane: «¡Ahora, arrodíllense!» (puede ser el último en pie: sigue peleando, pero sin hacerle daño).
    if (m?.tipo === "reverencia" && vidaJefe > 0 && hechizos < m.maximo && rnd() < m.probabilidad) {
      const libres = enPie().filter((i) => !rodillas[i]);
      if (libres.length) {
        const k = libres[Math.floor(rnd() * libres.length)]!;
        const inm = ids[k] ? m.inmunes[ids[k]!] : undefined;
        if (inm) {
          const d = inm.dano ?? 0;
          vidaJefe -= d;
          eventos.push({ tipo: "inmune", heroe: k, dano: d });
        } else {
          rodillas[k] = m.turnos;
          hechizos++;
          eventos.push({ tipo: "arrodilla", heroe: k });
        }
      }
    }
    // Nemesis: cada tramo de vida perdida, más ataque (desde su próximo golpe).
    if (m?.tipo === "furia" && vidaJefe > 0) {
      const nivel = Math.min(m.maximo, Math.floor((1 - vidaJefe / jefe.vida) / m.paso));
      if (nivel > furia) {
        furia = nivel;
        eventos.push({ tipo: "furia", nivel, ataque: nivel * m.ataque });
      }
    }
    // Kayo: le quita ataque al que más tiene (si le queda algo que quitar).
    if (m?.tipo === "envidia" && vidaJefe > 0 && envidias < m.objetos.length && rnd() < m.probabilidad) {
      const k = enPie()
        .filter((i) => equipo[i]!.ataque > 1)
        .sort((a, b) => equipo[b]!.ataque - equipo[a]!.ataque)[0];
      if (k !== undefined) {
        const robo = Math.min(m.robo, equipo[k]!.ataque - 1);
        equipo[k] = { ...equipo[k]!, ataque: equipo[k]!.ataque - robo };
        robado += robo;
        eventos.push({ tipo: "envidia", heroe: k, objeto: envidias, robo });
        envidias++;
      }
    }
    // Margarita: «Vamos, duerme» (nunca al último despierto).
    if (m?.tipo === "dormir" && vidaJefe > 0 && hechizos < m.maximo && rnd() < m.probabilidad) {
      const libres = enPie();
      if (libres.length >= 2) {
        const k = libres[Math.floor(rnd() * libres.length)]!;
        sueno[k] = m.turnos + 1;
        hechizos++;
        eventos.push({ tipo: "duerme", heroe: k });
      }
    }
    // Si cayeron todos los despiertos, los dormidos despiertan y siguen.
    if (vidaJefe > 0 && !enPie().length) despertar(eventos, true);
    turnos.push({
      n,
      heroe: h,
      turno: { n, ...x, vida: [vidaJefe, vidas[h]!] },
      area,
      vidaJefe,
      vidas: [...vidas],
      caen,
      eventos,
      hechizados: [...hechizado],
      sobornados: [...sobornado],
      dormidos: sueno.map((t, i) => t > 0 && vidas[i]! > 0),
      arrodillados: rodillas.map((t, i) => t > 0 && vidas[i]! > 0),
    });
    if (vidaJefe <= 0 || !enPie().length) break;
  }
  const jefeCae = vidaJefe <= 0;
  // Si el jefe cae, el hechizo se rompe: los hechizados vuelven con el equipo.
  if (jefeCae && hechizado.some(Boolean)) {
    const last = turnos[turnos.length - 1]!;
    last.eventos.push({ tipo: "libera", heroes: hechizado.flatMap((v, i) => (v ? [i] : [])) });
    hechizado.fill(false);
    last.hechizados = [...hechizado];
  }
  const equipoCae = !enPie().length;
  let ganador: "jefe" | "equipo";
  if (jefeCae !== equipoCae) ganador = jefeCae ? "equipo" : "jefe";
  else {
    const pj = Math.max(0, vidaJefe) / jefe.vida;
    const pe = vidas.reduce((a, v, i) => a + (hechizado[i] || sobornado[i] ? 0 : Math.max(0, v)), 0) / equipo.reduce((a, l) => a + l.vida, 0);
    ganador = pj === pe ? (rnd() < 0.5 ? "jefe" : "equipo") : pj > pe ? "jefe" : "equipo";
  }
  return { turnos, ganador, porPuntos: !jefeCae && !equipoCae, vivos: vidas.map((v, i) => v > 0 && !hechizado[i]) };
}

/**
 * Líneas del relato para un evento de la habilidad del jefe: la del evento y, debajo, lo que dicen (diálogos aparte, en
 * negrita y entre «»). `nombres` e `ids` = los del equipo, en orden; `dice(nombre, texto)` da formato a un diálogo.
 */
export function lineaEvento(
  e: EventoRaid,
  jefe: { nombre: string; habilidad?: HabilidadRaid },
  nombres: string[],
  ids: FighterId[],
  dice: (nombre: string, texto: string) => string = (n, t) => `💬 **${n}: «${t}»**`,
): string[] {
  const J = jefe.nombre;
  const m = jefe.habilidad?.mecanica;
  const hab = jefe.habilidad?.nombre ?? "";
  const escena = (x: EscenaRaid | undefined, heroe: number) => [...(x?.jefe ? [dice(J, x.jefe)] : []), ...(x?.heroe ? [dice(nombres[heroe]!, x.heroe)] : [])];
  const nota = (x: EscenaRaid | undefined) => (x?.nota ? ` ${x.nota}` : "");
  const frases = m && "frases" in m && !Array.isArray(m.frases) ? m.frases : undefined;
  const inmunes = m && "inmunes" in m ? m.inmunes : undefined;
  switch (e.tipo) {
    case "migatte":
      return [`🌀 **${hab}**: el cuerpo de ${J} se mueve solo y esquiva el primer golpe de ${nombres[e.heroe]}`];
    case "cansancio":
      return [`😮‍💨 ${J} ya no puede sostener el **${hab}**: ¡ahora sí se le puede pegar!`];
    case "devora": {
      const x = frases ? fraseDe(frases, ids[e.heroe]) : undefined;
      return [`🍽️ ¡${J} se come a **${nombres[e.heroe]}**!${nota(x)} → ${J} **+${e.cura}**`, ...escena(x, e.heroe)];
    }
    case "seduce": {
      const x = frases ? fraseDe(frases, ids[e.heroe]) : undefined;
      return [`💜 ${J} hechiza a **${nombres[e.heroe]}**.${nota(x)} ¡Ahora pelea en su bando!`, ...escena(x, e.heroe)];
    }
    case "soborna": {
      const x = frases ? fraseDe(frases, ids[e.heroe]) : undefined;
      return [`💰 ${J} soborna a **${nombres[e.heroe]}**.${nota(x)} Se sienta a contar su dinero: ya no pelea.`, ...escena(x, e.heroe)];
    }
    case "inmune": {
      const x = inmunes?.[ids[e.heroe] ?? ""];
      const que = m?.tipo === "soborno" ? "sobornar" : "hechizar";
      return [`🛡️ ${J} intenta ${que} a **${nombres[e.heroe]}**… ¡no funciona!${nota(x)}${e.dano ? ` → ${J} **−${e.dano}**` : ""}`, ...escena(x, e.heroe)];
    }
    case "aliado":
      return [`💜 ${nombres[e.aliado]}, bajo el hechizo, ataca a ${nombres[e.heroe]} → ${nombres[e.heroe]} **−${e.dano}**`];
    case "libera":
      return [`💔 ¡El hechizo se rompió! ${e.heroes.map((i) => `**${nombres[i]}**`).join(", ")} ${e.heroes.length > 1 ? "vuelven" : "vuelve"} con el equipo.`];
    case "arrodilla": {
      const x = frases ? fraseDe(frases, ids[e.heroe]) : undefined;
      const t = m?.tipo === "reverencia" ? m.turnos : 0;
      return [`👑 **${hab}**: ${J} ordena «¡Ahora, arrodíllense!» y **${nombres[e.heroe]}** se arrodilla.${nota(x)} Sus golpes no le harán daño${t ? ` por ${t} turnos` : ""}.`, ...escena(x, e.heroe)];
    }
    case "rodillas":
      return [`🙇 ${nombres[e.heroe]} está de rodillas: su golpe no le hace nada a ${J}`];
    case "furia": {
      const dice_ = m?.tipo === "furia" ? m.frases[e.nivel - 1] : undefined;
      return [`🔥 **${hab}**: ¡${J} se enfurece! Su ataque sube (**+${e.ataque}** en total)`, ...(dice_ ? [dice(J, dice_)] : [])];
    }
    case "envidia": {
      const x = frases ? fraseDe(frases, ids[e.heroe]) : undefined;
      const objeto = m?.tipo === "envidia" ? m.objetos[e.objeto] : undefined;
      return [`✂️ **${hab}**: a ${J} le gusta lo que tiene **${nombres[e.heroe]}** y se queda con ${objeto ?? "algo suyo"}.${nota(x)} ${nombres[e.heroe]} ataque **−${e.robo}** · ${J} ataque **+${e.robo}**`, ...escena(x, e.heroe)];
    }
    case "duerme": {
      const x = frases ? fraseDe(frases, ids[e.heroe]) : undefined;
      const t = m?.tipo === "dormir" ? m.turnos : 0;
      return [`💤 **${hab}**: ${J} le hace un regalo a **${nombres[e.heroe]}**, que se queda dormido.${nota(x)} No pelea${t ? ` por ${t} turnos` : ""}.`, ...escena(x, e.heroe)];
    }
    case "invoca": {
      const v = m?.tipo === "invocar" ? m.vocaloids[e.vocaloid] : undefined;
      const quien = v?.nombre ?? e.vocaloid;
      return [
        `📣 **${hab}**: ${J} manda a **${quien}** a pelear, que le pega a **${nombres[e.heroe]}** → ${nombres[e.heroe]} **−${e.dano}**`,
        ...(v?.jefe ? [dice(J, v.jefe)] : []),
        ...(v?.invocado ? [dice(quien, v.invocado)] : []),
      ];
    }
    case "reinicia": {
      const x = m?.tipo === "invocar" ? m.reinicio : undefined;
      return [`🔄 **Reiniciar el server**: ${J} reinicia el server.${x?.nota ? ` ${x.nota}` : ""} → ${J} **+${e.cura}**`, ...(x?.frase ? [dice(J, x.frase)] : [])];
    }
    case "dueto": {
      const u = m?.tipo === "grito" ? m.dueto : undefined;
      const quien = u?.nombre ?? "su invitada";
      return [
        `🌸 **Dueto**: ${J} llama a **${quien}**${u?.cancion ? ` y cantan «${u.cancion}»` : ""}: golpean juntas a **${nombres[e.heroe]}** → ${nombres[e.heroe]} **−${e.dano}**`,
        ...(u?.jefe ? [dice(J, u.jefe)] : []),
        ...(u?.invocado ? [dice(quien, u.invocado)] : []),
      ];
    }
    case "grito": {
      const grita = m?.tipo === "grito" ? m.frases[e.nivel - 1] : undefined;
      const de = m?.tipo === "grito" ? ` (${e.nivel} de ${m.maximo})` : "";
      const lista = (xs: number[]) => xs.map((i) => `**${nombres[i]}**`).join(", ");
      const golpe = e.heroes.length ? ` ${lista(e.heroes)} **−${e.dano}**` : "";
      const sordos = e.inmunes.map((i) => {
        const x = inmunes?.[ids[i] ?? ""];
        return ` 🛡️ A **${nombres[i]}** no le hace nada.${nota(x)}`;
      });
      const dichos = e.inmunes.flatMap((i) => escena(inmunes?.[ids[i] ?? ""], i));
      return [
        `📢 **${hab}**${de}: ¡${J} grita con todo!${golpe}${sordos.join("")}${e.danoJefe ? ` → ${J} **−${e.danoJefe}**` : ""}`,
        ...(grita ? [dice(J, grita)] : []),
        ...dichos,
      ];
    }
    case "despierta":
      return [`⏰ ¡${e.heroes.map((i) => `**${nombres[i]}**`).join(", ")} ${e.heroes.length > 1 ? "despiertan" : "despierta"} y ${e.heroes.length > 1 ? "vuelven" : "vuelve"} a pelear!`];
  }
}

export interface Probabilidades {
  jefe: number;
  /** Probabilidad de que cada integrante siga vivo al final. */
  vivo: number[];
}

export function probabilidades(s: PeleaSettings, r: RaidSettings, jefe: Luchador, equipo: Luchador[], n: number, rnd: () => number = Math.random): Probabilidades {
  let jefeGana = 0;
  const vivo = equipo.map(() => 0);
  for (let k = 0; k < n; k++) {
    const x = simulateRaid(s, r, jefe, equipo, rnd);
    if (x.ganador === "jefe") jefeGana++;
    x.vivos.forEach((v, i) => (vivo[i]! += v ? 1 : 0));
  }
  return { jefe: jefeGana / n, vivo: vivo.map((v) => v / n) };
}

/**
 * Vida del jefe para que gane cerca del `objetivoJefe` de las veces (búsqueda binaria simulando). Entre la vida de un
 * luchador y la de todo el equipo junto por 3.
 */
export function calibrarVida(s: PeleaSettings, r: RaidSettings, base: Luchador, equipo: Luchador[], rnd: () => number = Math.random, n = 600): number {
  let lo = base.vida;
  let hi = Math.max(lo + 1, equipo.reduce((a, l) => a + l.vida, 0) * 3);
  for (let k = 0; k < 12 && hi - lo > 1; k++) {
    const mid = Math.round((lo + hi) / 2);
    const p = probabilidades(s, r, jefeDeRaid(base, mid, r), equipo, n, rnd).jefe;
    if (p < r.objetivoJefe) lo = mid;
    else hi = mid;
  }
  return hi;
}

export interface CuotasRaid {
  jefe: number;
  equipo: number;
  /** Cuota de «sigue vivo al final» de cada integrante (en el orden del equipo). */
  vivo: number[];
}

/** Cuotas fijas de la raid (las mismas reglas que el 1vs1: margen de la casa y topes de config/peleas.json). */
export function cuotasRaid(s: PeleaSettings, p: Probabilidades): CuotasRaid {
  return { jefe: oddsFor(s, p.jefe), equipo: oddsFor(s, 1 - p.jefe), vivo: p.vivo.map((x) => oddsFor(s, x)) };
}

/** Tipo de boleto: "jefe", "equipo" o "vivo:<id>". */
export type TipoBoleto = "jefe" | "equipo" | `vivo:${string}`;

/** ¿Ganó ese boleto? */
export function boletoGana(tipo: string, res: { ganador: "jefe" | "equipo"; vivos: FighterId[] }): boolean {
  if (tipo === "jefe" || tipo === "equipo") return res.ganador === tipo;
  return tipo.startsWith("vivo:") && res.vivos.includes(tipo.slice(5));
}

/** Equipo al azar de `n` luchadores distintos sin el jefe. */
export function pickEquipo(ids: readonly FighterId[], jefe: FighterId, n: number, rnd: () => number = Math.random): FighterId[] {
  const pool = ids.filter((x) => x !== jefe);
  if (pool.length < n) throw new Error(`hacen falta ${n} luchadores además del jefe`);
  const out: FighterId[] = [];
  for (let k = 0; k < n; k++) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
  return out;
}
