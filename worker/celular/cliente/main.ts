// Página del celular de Neru (PLAN §3.15). Sin framework: pide a la API del worker y dibuja. Dentro de Discord entra
// con el SDK de la Actividad (app de Neru); fuera, solo en modo de prueba (wrangler dev con ACTIVIDAD_PRUEBA=1).
// Siempre abre en el menú; cada app entra directo a jugar.
import { DiscordSDK } from "@discord/embedded-app-sdk";
import type { EstadoSilueta, EstadoVocaloidle, Inicio, Pista, Prefs, Tema } from "../../src/celular/tipos";
import type { Dificultad, Pedido as PedidoSala, Vista } from "../../src/actividad/tipos";
import { abrirAjedrez, cerrarAjedrez, verAlAbrir } from "./ajedrez";

const app = document.getElementById("app")!;
let sesion = "";
let inicio: Inicio | null = null;
type Pantalla = "inicio" | "vocaloidle" | "silueta" | "ajustes" | "trivia" | "tarjeta" | "mercado" | "mochila" | "donar" | "roles" | "ruleta" | "tienda" | "comercio" | "ajedrez" | "memorize" | "baguettes" | "ahorcado" | "rompecabezas" | "conecta4" | "logros" | "armar";
let pantalla: Pantalla = "inicio";
/** Cómo saluda a la sala de la trivia (el token de Discord o el Papu de prueba). */
let saludoSala: PedidoSala | null = null;

// ───────────────────────── utilidades ─────────────────────────

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (n: number) => new Intl.NumberFormat("es-CL").format(n);
const azar = <T>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!;

async function api<T>(ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(`api/${ruta}`, {
    method: cuerpo === undefined ? "GET" : "POST",
    headers: { "x-celular-sesion": sesion, ...(cuerpo === undefined ? {} : { "Content-Type": "application/json" }) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(j.error ?? "Algo falló. Prueba otra vez.");
  return j;
}

function aviso(texto: string): void {
  document.querySelector(".aviso")?.remove();
  const d = document.createElement("div");
  d.className = "aviso";
  d.textContent = texto;
  document.body.append(d);
  setTimeout(() => d.remove(), 3200);
}

/** Pantalla de espera con vida: Neru rebotando, puntos de «escribiendo…» y una barrita que avanza. */
function cargandoHtml(texto: string, cara = "neru-meh"): string {
  return `<div class="cargando vivo"><img class="rebote" src="img/${cara}.png" alt="" /><div class="puntos" aria-hidden="true"><i></i><i></i><i></i></div><p>${esc(texto)}</p><div class="progreso" aria-hidden="true"><i></i></div></div>`;
}

function error(texto: string): void {
  app.innerHTML = `<div class="cargando"><img src="img/neru-enojo.png" alt="" /><p>${esc(texto)}</p></div>`;
  // Dentro de una app, el error deja la barra de abajo para volver al menú.
  if (inicio && pantalla !== "inicio") barraInicio(true);
}

function enCuanto(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h ? `${h} h ${m} min` : `${m} min`;
}

const FLECHA_IZQ = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-label="es de antes"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`;
const FLECHA_DER = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-label="es de después"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
const ATRAS = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;

// ───────────────────────── temas ─────────────────────────

interface DefTema {
  nombre: string;
  bg: string;
  rejilla?: boolean;
  surface: string;
  surface2: string;
  sheet: string;
  accent: string;
  onAccent: string;
  text: string;
  muted: string;
  tile: string;
  tinte: string;
  claro?: boolean;
  frase: string;
}

const TEMAS: Record<Tema, DefTema> = {
  neru: { nombre: "Neru", bg: "#1B1D24", surface: "#262933", surface2: "#2C303B", sheet: "#22252E", accent: "#F2C230", onAccent: "#1B1D24", text: "#F4F1E6", muted: "#A9ADBA", tile: "#F7E4A3", tinte: "grayscale(1) sepia(1) saturate(3.2) hue-rotate(6deg)", frase: "Negro y amarillo, el predeterminado. Buen gusto." },
  canal: { nombre: "Canal", bg: "#2C2347", rejilla: true, surface: "rgba(17,24,51,0.55)", surface2: "rgba(17,24,51,0.7)", sheet: "#231C3B", accent: "#F6C744", onAccent: "#2C2347", text: "#FFFFFF", muted: "#D3C6E2", tile: "#D8CCF6", tinte: "grayscale(1) sepia(1) saturate(2.4) hue-rotate(215deg)", frase: "Los colores de los videos de GyroP. Muy de fan." },
  miku: { nombre: "Miku", bg: "#0E2226", surface: "#173439", surface2: "#1B3B41", sheet: "#132D31", accent: "#39C5BB", onAccent: "#06201D", text: "#EFFBFA", muted: "#9FC5C1", tile: "#BCEBE5", tinte: "grayscale(1) sepia(1) saturate(2.8) hue-rotate(132deg)", frase: "¿Turquesa? Qué original. Bueno, tú mandas." },
  luka: { nombre: "Luka", bg: "#25161F", surface: "#35202C", surface2: "#3C2533", sheet: "#2E1B26", accent: "#F08DB8", onAccent: "#2A0F1C", text: "#FBEFF5", muted: "#D0A9BD", tile: "#F8D0E2", tinte: "grayscale(1) sepia(1) saturate(2.6) hue-rotate(290deg)", frase: "Rosa. Ahora me va a pedir atún, seguro." },
  kaito: { nombre: "Kaito", bg: "#101A2C", surface: "#1A2740", surface2: "#1F2E4B", sheet: "#152137", accent: "#6FA8FF", onAccent: "#0B1730", text: "#EEF4FF", muted: "#A6B6D3", tile: "#CADCFF", tinte: "grayscale(1) sepia(1) saturate(2.8) hue-rotate(178deg)", frase: "Azul helado. No le digas a Kaito." },
  gumi: { nombre: "Gumi", bg: "#13211A", surface: "#1D3125", surface2: "#22392B", sheet: "#192A20", accent: "#7ED957", onAccent: "#0F2408", text: "#F0FAEE", muted: "#A8C4A4", tile: "#D0EFC1", tinte: "grayscale(1) sepia(1) saturate(2.6) hue-rotate(62deg)", frase: "Verde zanahoria… la parte de arriba. Da igual." },
  tienda: { nombre: "Tienda", bg: "#FFF4F8", surface: "#FFFFFF", surface2: "#FCE7F0", sheet: "#FFFFFF", accent: "#2E2445", onAccent: "#FFFFFF", text: "#2E2445", muted: "#6E6080", tile: "#FBDCE9", tinte: "grayscale(1) sepia(1) saturate(2.2) hue-rotate(295deg)", claro: true, frase: "Me arden los ojos. Pero bueno." },
};

function aplicarTema(p: Prefs): void {
  const t = TEMAS[p.tema] ?? TEMAS.neru;
  const r = document.documentElement.style;
  const rejilla = "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px) 0 0 / 39px 39px, linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px) 0 0 / 39px 39px, ";
  r.setProperty("--bg", t.bg);
  r.setProperty("--fondo", (t.rejilla ? rejilla : "") + t.bg);
  r.setProperty("--surface", t.surface);
  r.setProperty("--surface2", t.surface2);
  r.setProperty("--sheet", t.sheet);
  r.setProperty("--accent", t.accent);
  r.setProperty("--on-accent", t.onAccent);
  r.setProperty("--text", t.text);
  r.setProperty("--muted", t.muted);
  r.setProperty("--tile", t.tile);
  r.setProperty("--tinte", p.iconos === "tema" ? t.tinte : "none");
  document.documentElement.style.colorScheme = t.claro ? "light" : "dark";
}

// ───────────────────────── entrada ─────────────────────────

async function iniciar(): Promise<void> {
  const cfg = (await fetch("api/config").then((r) => r.json())) as { clientId: string | null; prueba: boolean };
  const params = new URLSearchParams(location.search);
  // En el celular Discord pone su barra («Neru» y «Salir») encima de la Actividad: se deja espacio arriba.
  if (params.get("platform") === "mobile" || (params.has("frame_id") && matchMedia("(pointer: coarse)").matches)) document.documentElement.classList.add("movil");
  let saludo: unknown;
  if (params.has("frame_id")) {
    if (!cfg.clientId) return error("El celular todavía no está configurado.");
    const sdk = new DiscordSDK(cfg.clientId);
    await sdk.ready();
    const { code } = await sdk.commands.authorize({ client_id: cfg.clientId, response_type: "code", state: "", prompt: "none", scope: ["identify", "guilds.members.read"] });
    const tok = (await fetch("api/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).then((r) => r.json())) as { access_token?: string; error?: string };
    if (!tok.access_token) return error(tok.error ?? "Discord no me dejó entrar.");
    await sdk.commands.authenticate({ access_token: tok.access_token });
    saludo = { token: tok.access_token };
    saludoSala = { t: "hola", token: tok.access_token };
  } else if (cfg.prueba) {
    const nombre = prompt("Modo de prueba: ¿tu nombre?") || "Papu";
    const prueba = { id: `prueba-${nombre.replace(/\W/g, "").slice(0, 12) || "papu"}`, nombre };
    saludo = { prueba };
    saludoSala = { t: "hola", prueba };
  } else {
    return error("Abre el celular desde Discord: escribe /celular o búscalo en 🚀 Actividades.");
  }
  const r = await fetch("api/entrar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(saludo) });
  const j = (await r.json().catch(() => ({}))) as { sesion?: string; error?: string };
  if (!j.sesion) return error(j.error ?? "No pude prender el celular.");
  sesion = j.sesion;
  await cargarInicio();
  void irAlRetoPendiente().catch(() => {});
}

/** Reto de ajedrez recibido y sin ver (el botón «Abrir el celular» del aviso de Neru, 22 nov. 2026): entra directo al
 * menú de retos, una sola vez por reto (se recuerda en este navegador; si no se puede guardar, una vez por sesión). */
const retosVistos = new Set<string>();
async function irAlRetoPendiente(): Promise<void> {
  if (!inicio) return;
  const yo = inicio.papu.id;
  // ?ir=1: si se tocó «👀 Ver partida» en #general, el worker dice qué partida abrir (y olvida la marca).
  const r = await api<{ activo: boolean; mias: { id: string; estado: string; rival: { id: string } }[]; irA?: string | null }>("ajedrez?ir=1");
  if (!r.activo) return;
  if (r.irA && pantalla === "inicio") {
    verAlAbrir(r.irA);
    return entrarAjedrez();
  }
  let guardados: string[] = [];
  try {
    guardados = JSON.parse(localStorage.getItem("aj-retos-vistos") ?? "[]") as string[];
  } catch {}
  const nuevo = r.mias.find((p) => p.estado === "reto" && p.rival.id === yo && !guardados.includes(p.id) && !retosVistos.has(p.id));
  if (!nuevo || pantalla !== "inicio") return;
  retosVistos.add(nuevo.id);
  try {
    localStorage.setItem("aj-retos-vistos", JSON.stringify([...guardados, nuevo.id].slice(-30)));
  } catch {}
  entrarAjedrez();
}

let esperaTarjeta: ReturnType<typeof setTimeout> | null = null;

async function cargarInicio(intento = 0): Promise<void> {
  inicio = await api<Inicio>("inicio");
  aplicarTema(inicio.prefs);
  if (pantalla === "inicio") dibujarInicio();
  // Neru dibuja la tarjeta en unos segundos: se vuelve a pedir hasta que llega (máx. ~1 min).
  if (esperaTarjeta) clearTimeout(esperaTarjeta);
  if (!inicio.perfil.tarjeta && intento < 15) esperaTarjeta = setTimeout(() => void cargarInicio(intento + 1).catch(() => {}), 4000);
}

// ───────────────────────── inicio ─────────────────────────

const SALUDOS = [
  "¿Otra vez tú? Ya, juega algo, pero no me gastes la batería.",
  "Toca algo rápido, que estoy chateando.",
  "Mi celular, mis reglas. Bueno, tus juegos.",
  "Si se me acaba la batería es tu culpa.",
  "El Vocaloidle de hoy está fácil. Mentira, no sé.",
  "No mires mis fotos. Ahí no hay nada. Nada.",
  "Volviste. Ya sabía, nadie puede vivir sin mi celular.",
  "Juega, gana XP y déjame en paz un rato.",
];

interface DefApp {
  id: string;
  nombre: string;
  icono: string;
  orig: string;
  abrir?: () => void;
  punto?: boolean;
}

function iconoApp(a: DefApp): string {
  const tile = inicio?.prefs.iconos === "orig" ? a.orig : "var(--tile)";
  const lista = !a.abrir;
  return `<button class="app${lista ? " apagada" : ""}" data-app="${a.id}">
    <div class="icono" style="background:${tile}"><img src="img/${a.icono}" alt="" style="filter:var(--tinte)" /></div>
    ${a.punto ? '<i class="punto"></i>' : ""}${lista ? '<b class="pronto">Pronto</b>' : ""}
    <span>${esc(a.nombre)}</span></button>`;
}

function dibujarInicio(): void {
  if (!inicio) return;
  const i = inicio;
  const juegos: DefApp[] = [
    { id: "trivia", nombre: "Trivia", icono: "trivia.svg", orig: "#FFE1E7", abrir: () => abrirTrivia() },
    { id: "vocaloidle", nombre: "Vocaloidle", icono: "vocaloidle.svg", orig: "#DDF5E6", abrir: () => void abrirVocaloidle(), punto: !i.vocaloidle.resuelto },
    { id: "silueta", nombre: "Silueta", icono: "silueta.svg", orig: "#E7E2FF", abrir: () => void abrirSilueta(), punto: !i.silueta.resuelto },
    { id: "ruleta", nombre: "Ruleta", icono: "ruleta.svg", orig: "#FFF0C9", abrir: () => void abrirRuleta() },
    { id: "memorize", nombre: "Memorize", icono: "memorize.svg", orig: "#E3EEFF", abrir: () => void abrirMemorize() },
    { id: "baguettes", nombre: "Busca-baguettes", icono: "baguettes.svg", orig: "#FFEFD6", abrir: () => void abrirBaguettes() },
    { id: "ahorcado", nombre: "Ahorcado", icono: "ahorcado.svg", orig: "#DDF5F2", abrir: () => void abrirAhorcado() },
    { id: "armar", nombre: "Rompecabezas", icono: "armar.svg", orig: "#EFE4FF", abrir: () => void abrirArmar() },
    { id: "rompecabezas", nombre: "Deslizante", icono: "rompecabezas.svg", orig: "#FFE3EE", abrir: () => void abrirRompecabezas() },
    { id: "conecta4", nombre: "Conecta 4", icono: "conecta4.svg", orig: "#E1EAFF", abrir: () => void abrirConecta4() },
    { id: "ajedrez", nombre: "Ajedrez", icono: "roles.svg", orig: "#DCEFFF", abrir: () => entrarAjedrez() },
  ];
  const tuyo: DefApp[] = [
    { id: "tarjeta", nombre: "Mi tarjeta", icono: "tarjeta.png", orig: "#DDF2EE", abrir: () => void abrirTarjeta() },
    { id: "tienda", nombre: "Tienda", icono: "tienda.png", orig: "#FFE6EE", abrir: () => void abrirTienda() },
    { id: "mochila", nombre: "Mochila", icono: "mochila.png", orig: "#ECE7FF", abrir: () => void abrirMochila() },
    { id: "logros", nombre: "Logros", icono: "logros.svg", orig: "#FFF3C9", abrir: () => void abrirLogros() },
    { id: "comercio", nombre: "Comercio", icono: "comercio.svg", orig: "#FFF0D9", abrir: () => void abrirComercio() },
    { id: "mercado", nombre: "Mercado", icono: "mercado.svg", orig: "#D9D5E3", abrir: () => void abrirMercado() },
    { id: "donar", nombre: "Donar", icono: "donar.svg", orig: "#FFE3EF", abrir: () => void abrirDonar() },
    { id: "roles", nombre: "Roles", icono: "roles.svg", orig: "#DDF4F0", abrir: () => void abrirRoles() },
    { id: "ajustes", nombre: "Ajustes", icono: "roles.svg", orig: "#E6E2D6", abrir: () => abrirAjustes() },
  ];
  const tarjeta = i.perfil.tarjeta ? `<img src="${esc(i.perfil.tarjeta)}" alt="Tu tarjeta de nivel" />` : `<div class="hueco brillo"><span>Neru está dibujando tu tarjeta</span><div class="puntos" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
  app.innerHTML = `
    <div class="barra"><div class="neruos">NeruOS</div><div class="derecha">
      <div class="monedas"><img src="img/moneda.png" alt="" /><span>${i.perfil.shaulitas == null ? "…" : fmt(i.perfil.shaulitas)}</span><span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden">Shaulitas</span></div>
      <div class="bateria">3 %</div></div></div>
    <button class="tarjeta" aria-label="Tu tarjeta">${tarjeta}</button>
    <div class="neru"><img src="img/neru-meh.png" alt="Neru" /><p>${esc(azar(SALUDOS))}</p></div>
    <div class="seccion">Juegos</div>
    <div class="apps">${juegos.map(iconoApp).join("")}</div>
    <div class="seccion">Lo tuyo</div>
    <div class="apps">${tuyo.map(iconoApp).join("")}</div>`;
  // El ícono del ajedrez es un caballo (no hay kawaii todavía).
  const caballo = app.querySelector<HTMLElement>('[data-app="ajedrez"] .icono');
  if (caballo) caballo.innerHTML = `<span style="font-size:34px;line-height:1;color:#2E2445" aria-hidden="true">♞</span>`;
  // El ícono de Ajustes es un engranaje dibujado (no hay kawaii todavía).
  const aj = app.querySelector<HTMLElement>('[data-app="ajustes"] .icono');
  if (aj) aj.innerHTML = `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#2E2445" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>`;
  for (const a of [...juegos, ...tuyo]) {
    app.querySelector(`[data-app="${a.id}"]`)?.addEventListener("click", () => (a.abrir ? a.abrir() : aviso(`${a.nombre} llega muy pronto al celular. Por ahora, úsalo con su comando en Discord.`)));
  }
  app.querySelector(".tarjeta")?.addEventListener("click", () => void abrirTarjeta());
}

/** ♟️ Ajedrez (worker/celular/cliente/ajedrez.ts): le pasa lo que necesita del celular. */
function entrarAjedrez(): void {
  if (!inicio) return;
  pantalla = "ajedrez";
  void abrirAjedrez({
    app,
    yo: () => ({ id: inicio!.papu.id, nombre: inicio!.papu.nombre }),
    api,
    esc,
    aviso,
    cabeza,
    alVolver,
    cargando: (t) => cargandoHtml(t),
    elegirPapu,
    enPantalla: () => pantalla === "ajedrez",
  });
}

function cabeza(titulo: string, sub: string, color: string): string {
  return `<div class="cabeza"><button class="volver" aria-label="Volver al inicio">${ATRAS}</button><div><h1 style="color:${color}">${esc(titulo)}</h1><small>${esc(sub)}</small></div></div>`;
}

/** Vuelve al menú de apps (botón de la app, barra de abajo, o el gesto/botón atrás del sistema). */
function irInicio(): void {
  if (pantalla === "inicio") return;
  pantalla = "inicio";
  cerrarSala();
  cerrarAjedrez();
  document.querySelector(".hoja")?.remove();
  barraInicio(false);
  void cargarInicio().catch((e: Error) => aviso(e.message));
}

/**
 * Barra fija abajo con «Inicio»: siempre a la vista dentro de una app (en el celular, Discord tapa la parte de arriba
 * de la Actividad y no deja usar el gesto de volver).
 */
function barraInicio(ver: boolean): void {
  let barra = document.querySelector<HTMLElement>(".dock");
  if (!barra) {
    barra = document.createElement("nav");
    barra.className = "dock";
    barra.innerHTML = `<button aria-label="Volver al inicio"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg><span>Inicio</span></button>`;
    barra.querySelector("button")!.addEventListener("click", () => {
      if (history.state?.celularApp) history.back();
      else irInicio();
    });
    document.body.append(barra);
  }
  barra.hidden = !ver;
  document.body.classList.toggle("con-dock", ver);
}

window.addEventListener("popstate", () => irInicio());

function alVolver(): void {
  barraInicio(true);
  // Una entrada en el historial por app abierta: el botón o gesto atrás del sistema vuelve al menú.
  if (!history.state?.celularApp) history.pushState({ celularApp: true }, "");
  app.querySelector(".volver")?.addEventListener("click", () => {
    if (history.state?.celularApp) history.back();
    else irInicio();
  });
}

// ───────────────────────── elegir personaje ─────────────────────────

function selector(opciones: { id: string; nombre: string }[], usados: Set<string>, alElegir: (id: string) => Promise<void>): string {
  setTimeout(() => {
    const input = app.querySelector<HTMLInputElement>(".elegir input");
    const lista = app.querySelector<HTMLElement>(".nombres");
    if (!input || !lista) return;
    const pintar = () => {
      const q = input.value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      lista.innerHTML = opciones
        .filter((o) => o.nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(q))
        .map((o) => `<button data-id="${esc(o.id)}" ${usados.has(o.id) ? "disabled" : ""}>${esc(o.nombre)}</button>`)
        .join("");
      for (const b of lista.querySelectorAll<HTMLButtonElement>("button:not([disabled])")) {
        b.onclick = async () => {
          for (const x of lista.querySelectorAll<HTMLButtonElement>("button")) x.disabled = true;
          await alElegir(b.dataset.id!).catch((e: Error) => (aviso(e.message), pintar()));
        };
      }
    };
    input.oninput = pintar;
    pintar();
  });
  return `<div class="elegir"><input placeholder="Busca un Vocaloid…" aria-label="Busca un Vocaloid" autocomplete="off" /><div class="nombres"></div></div>`;
}

function resultado(titulo: string, texto: string, aciertos: number | null, siguienteEn: number): string {
  setTimeout(() => {
    app.querySelector(".copiar")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(texto).then(
        () => aviso("Copiado. Pégalo en #general y presume."),
        () => aviso("No pude copiarlo; mantén presionado el texto para copiarlo."),
      );
    });
  });
  return `<div class="resultado"><h2>${esc(titulo)}</h2><pre>${esc(texto)}</pre>
    ${aciertos ? `<div class="nota">Ganaste la XP de ${aciertos} ${aciertos === 1 ? "acierto" : "aciertos"} de trivia (Neru te la da en unos segundos).</div>` : ""}
    <button class="boton copiar">Copiar resultado</button>
    <div class="nota">Nuevo reto en ${enCuanto(siguienteEn)} (00:00 de México).</div></div>`;
}

// ───────────────────────── Vocaloidle ─────────────────────────

const PISTAS_NERU = ["Vas bien. Te doy una pista: no soy yo. De nada.", "Mmm, no. Sigue intentando.", "Uy, casi. O no, no sé, no estaba mirando.", "Ese no es. ¿Seguro que eres fan?", "Los amarillos son casi. Los rojos, ni cerca."];

function celdaHtml(c: Pista["empresa"] & { flecha?: "antes" | "despues" | null }, k: number): string {
  const f = c.flecha === "antes" ? FLECHA_IZQ : c.flecha === "despues" ? FLECHA_DER : "";
  return `<div class="celda ${c.color}" style="animation-delay:${k * 0.12}s">${c.flecha === "antes" ? f : ""}${esc(c.valor)}${c.flecha === "despues" ? f : ""}</div>`;
}

async function abrirVocaloidle(): Promise<void> {
  pantalla = "vocaloidle";
  dibujarVocaloidle(await api<EstadoVocaloidle>("vocaloidle"));
}

function dibujarVocaloidle(e: EstadoVocaloidle): void {
  if (pantalla !== "vocaloidle" || !inicio) return;
  const filas = e.pistas
    .map((p) => `<div class="fila"><div class="quien">${esc(p.nombre)}</div>${[p.empresa, p.anio, p.pelo, p.origen, p.voz].map(celdaHtml).join("")}</div>`)
    .join("");
  const usados = new Set(e.pistas.map((p) => p.id));
  app.innerHTML = `${cabeza("Vocaloidle", `Reto n.º ${e.numero} · el mismo para todos hoy`, "#5FD4C8")}
    <div class="neru"><img src="img/neru-${e.resuelto ? "risa" : "meh"}.png" alt="Neru" /><p>${esc(e.resuelto ? "Bien. Ahora déjame chatear." : e.pistas.length ? azar(PISTAS_NERU) : "Adivina quién es. Yo ya sé, obvio.")}</p></div>
    <div class="tabla"><div class="fila titulos"><div>Intento</div><div>Empresa</div><div>Año</div><div>Pelo</div><div>Origen</div><div>Voz</div></div>${filas}</div>
    <div class="leyenda"><span><i style="background:var(--verde)"></i>Coincide</span><span><i style="background:var(--amarillo)"></i>Casi</span><span><i style="background:var(--rojo)"></i>No</span><span>${FLECHA_IZQ} es de antes</span><span>${FLECHA_DER} de después</span></div>
    ${e.resuelto ? resultado("¡Lo adivinaste!", e.compartir ?? "", e.aciertos, e.siguienteEn) : selector(inicio.opciones.vocaloidle, usados, async (id) => dibujarVocaloidle(await api<EstadoVocaloidle>("vocaloidle", { personaje: id })))}`;
  alVolver();
}

// ───────────────────────── Silueta ─────────────────────────

let imagenUrl = "";

async function abrirSilueta(): Promise<void> {
  pantalla = "silueta";
  await dibujarSilueta(await api<EstadoSilueta>("silueta"));
}

async function dibujarSilueta(e: EstadoSilueta): Promise<void> {
  if (pantalla !== "silueta" || !inicio) return;
  const usados = new Set(inicio.opciones.silueta.filter((o) => e.fallidos.includes(o.nombre)).map((o) => o.id));
  app.innerHTML = `${cabeza("Silueta", `Reto n.º ${e.numero} · se aclara con cada intento`, "#B9A8FF")}
    <div class="silueta brillo"><img alt="La imagen del reto de hoy" /></div>
    ${e.fallidos.length ? `<div class="fallidos">${e.fallidos.map((f) => `<span>${esc(f)}</span>`).join("")}</div>` : ""}
    ${e.resuelto ? resultado(`¡Era ${e.respuesta}!`, e.compartir ?? "", e.aciertos, e.siguienteEn) : `<div class="nota" style="margin-top:10px">Nivel ${e.nivel + 1} de ${e.niveles}</div>${selector(inicio.opciones.silueta, usados, async (id) => void (await dibujarSilueta(await api<EstadoSilueta>("silueta", { personaje: id }))))}`}`;
  alVolver();
  // La imagen pide la sesión: se baja con fetch y se muestra como blob.
  const r = await fetch(`api/silueta/imagen?nivel=${e.nivel}`, { headers: { "x-celular-sesion": sesion } });
  if (!r.ok) return;
  if (imagenUrl) URL.revokeObjectURL(imagenUrl);
  imagenUrl = URL.createObjectURL(await r.blob());
  const img = app.querySelector<HTMLImageElement>(".silueta img");
  if (img) {
    img.onload = () => img.parentElement?.classList.remove("brillo");
    img.src = imagenUrl;
  }
}

// ───────────────────────── ajustes (tema) ─────────────────────────

function abrirAjustes(): void {
  if (!inicio) return;
  pantalla = "ajustes";
  const p = inicio.prefs;
  const t = TEMAS[p.tema];
  app.innerHTML = `${cabeza("Ajustes", "Tema del celular · gratis para todos", "var(--accent)")}
    <div class="neru"><img src="img/neru-meh.png" alt="Neru" /><p>${esc(t.frase)}</p></div>
    <div class="seccion">Tema</div>
    <div class="temas">${(Object.keys(TEMAS) as Tema[])
      .map((k) => `<button class="tema${k === p.tema ? " activo" : ""}" data-tema="${k}"><div class="muestra"><i style="background:linear-gradient(135deg, ${TEMAS[k].bg} 50%, ${TEMAS[k].accent} 50%)"></i></div><span>${TEMAS[k].nombre}</span></button>`)
      .join("")}</div>
    <div class="seccion">Íconos</div>
    <div class="segmento"><button data-iconos="tema" class="${p.iconos === "tema" ? "activo" : ""}">A juego con el tema</button><button data-iconos="orig" class="${p.iconos === "orig" ? "activo" : ""}">Colores originales</button></div>`;
  alVolver();
  const guardar = async (cambio: Partial<Prefs>) => {
    inicio!.prefs = { ...inicio!.prefs, ...cambio };
    aplicarTema(inicio!.prefs);
    abrirAjustes();
    await api<Prefs>("prefs", inicio!.prefs).catch((e: Error) => aviso(e.message));
  };
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-tema]")) b.onclick = () => void guardar({ tema: b.dataset.tema as Tema });
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-iconos]")) b.onclick = () => void guardar({ iconos: b.dataset.iconos as Prefs["iconos"] });
}

// ───────────────────────── pedidos a Neru ─────────────────────────

/** Pide algo a Neru (apps con datos del bot) y espera su respuesta. */
async function pedir<T>(appId: string, accion: string, datos: unknown = null): Promise<T> {
  const { id } = await api<{ id: number }>("pedido", { app: appId, accion, datos });
  const hasta = Date.now() + 30_000;
  for (let espera = 500; Date.now() < hasta; espera = Math.min(1500, espera + 250)) {
    await new Promise((r) => setTimeout(r, espera));
    const r = await api<{ estado: string; resultado: (T & { mensaje?: string }) | null }>(`pedido/${id}`);
    if (r.estado === "listo") return r.resultado as T;
    if (r.estado === "error") throw new Error(r.resultado?.mensaje ?? "Algo falló.");
  }
  throw new Error("Neru no contestó. ¿Se le acabó la batería? Prueba otra vez.");
}

// ───────────────────────── Trivia ─────────────────────────

const DIFS: { id: Dificultad; nombre: string }[] = [
  { id: "facil", nombre: "Fácil" },
  { id: "medio", nombre: "Media" },
  { id: "dificil", nombre: "Difícil" },
];
let ws: WebSocket | null = null;
let vistaT: Vista | null = null;
let recibidaT = 0;
let marco = 0;
let audioT: HTMLAudioElement | null = null;
let claveT = "";

function difGuardada(): Dificultad {
  try {
    const d = localStorage.getItem("celular:trivia") as Dificultad | null;
    return d && DIFS.some((x) => x.id === d) ? d : "facil";
  } catch {
    return "facil";
  }
}

function cerrarSala(): void {
  cancelAnimationFrame(marco);
  audioT?.pause();
  audioT = null;
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  ws = null;
  vistaT = null;
}

function enviarSala(p: PedidoSala): void {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(p));
}

/** Entra directo a jugar: sala privada de la trivia multijugador, sola y en la última dificultad. */
function abrirTrivia(): void {
  if (!inicio || !saludoSala) return;
  pantalla = "trivia";
  cerrarSala();
  claveT = "";
  app.innerHTML = `${cabeza("Trivia", "Teto pregunta, tú respondes", "#ff9db0")}${cargandoHtml("Llamando a Teto…")}`;
  alVolver();
  const instancia = `celular-${inicio.papu.id}-${Date.now().toString(36)}`;
  const url = new URL(`api/trivia/sala?instancia=${encodeURIComponent(instancia)}`, location.href);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  const yo = new WebSocket(url);
  ws = yo;
  let empezada = false;
  yo.onopen = () => yo.send(JSON.stringify(saludoSala));
  yo.onmessage = (e) => {
    if (ws !== yo) return;
    const m = JSON.parse(String(e.data)) as { vista?: Vista; error?: string; aviso?: string };
    if (m.error) return error(m.error);
    if (m.aviso) aviso(m.aviso);
    if (!m.vista) return;
    vistaT = m.vista;
    recibidaT = performance.now();
    if (!empezada && m.vista.fase === "sala" && m.vista.host === m.vista.yo) {
      empezada = true;
      enviarSala({ t: "configurar", modo: "eliminatoria", eleccion: difGuardada() });
      enviarSala({ t: "empezar" });
      return;
    }
    dibujarTrivia();
  };
  yo.onclose = () => {
    if (ws === yo && pantalla === "trivia") error("Se cortó la conexión con Teto. Vuelve al inicio y entra de nuevo.");
  };
}

function cambiarDif(d: Dificultad): void {
  try {
    localStorage.setItem("celular:trivia", d);
  } catch {
    // sin almacenamiento: vale solo esta vez
  }
  if (vistaT?.fase === "fin") {
    enviarSala({ t: "otra" });
    enviarSala({ t: "configurar", modo: "eliminatoria", eleccion: d });
    enviarSala({ t: "empezar" });
  } else {
    aviso(`Listo: la próxima partida será en ${DIFS.find((x) => x.id === d)!.nombre.toLowerCase()}.`);
    dibujarTrivia(true);
  }
}

/** Nombre de cada tema del pool para la Zanahoria de Gumi. */
function temaNombre(c: string): string {
  const fijos: Record<string, string> = {
    "opciones-canciones": "Canciones",
    "opciones-personajes": "Personajes",
    "texto-personajes": "Personajes (escribir)",
    "opciones-historia": "Historia",
    "texto-historia": "Historia (escribir)",
    "opciones-servidor": "El servidor",
    "texto-adivinanzas": "Adivinanzas",
    "verdadero-falso": "Verdadero o falso",
    "opciones-emojis": "Emojis",
    "opciones-titulos": "Títulos",
    "texto-titulos": "Títulos (escribir)",
    "opciones-curiosidades": "Curiosidades",
    "opciones-evillious": "Evillious",
    "audio-opciones": "Música",
    "audio-texto": "Música (escribir)",
  };
  if (fijos[c]) return fijos[c]!;
  if (c.startsWith("imagen-")) return `Imágenes (${c.slice(7)})`;
  if (c.startsWith("figura-")) return `Siluetas (${c.slice(7)})`;
  return c;
}

/**
 * Consumibles de la trivia (como en /trivia, 23 nov. 2026): Celular de Neru (borra dos incorrectas), Guitarra de flower
 * (XP doble el resto de la partida) y Zanahoria de Gumi (tema de la siguiente). La Baguette sale al fallar.
 */
function consumiblesHtml(cuatroOpciones: boolean): string {
  const c = vistaT?.consumibles;
  if (!c) return "";
  const partes: string[] = [];
  if (c.usos.celular > 0 && cuatroOpciones && !c.ocultas.length) partes.push(`<button class="boton suave" id="c-celular">📱 Borrar 2 (${c.usos.celular})</button>`);
  if (c.kanon) partes.push(`<span class="nota">🖤 Kanon cuida tu racha (una vez)</span>`);
  if (c.guitarra) partes.push(`<span class="nota">🎸 La Guitarra suena: XP doble</span>`);
  else if (c.usos.guitarra > 0) partes.push(`<button class="boton suave" id="c-guitarra">🎸 XP doble (${c.usos.guitarra})</button>`);
  if (c.zanahoria) partes.push(`<span class="nota">🥕 La siguiente será de <b>${esc(temaNombre(c.zanahoria))}</b></span>`);
  else if (c.usos.zanahoria > 0 && c.temas.length)
    partes.push(`<select id="c-zanahoria" class="boton suave"><option value="">🥕 Tema de la siguiente (${c.usos.zanahoria})</option>${c.temas.map((t) => `<option value="${esc(t.categoria)}">${esc(temaNombre(t.categoria))} (${t.n})</option>`).join("")}</select>`);
  return partes.length ? `<div class="tconsumibles">${partes.join("")}</div>` : "";
}

function dibujarTrivia(forzar = false): void {
  const v = vistaT;
  if (pantalla !== "trivia" || !v) return;
  const cv = v.consumibles;
  const clave = `${v.fase}:${v.pregunta?.nonce ?? ""}:${cv ? JSON.stringify([cv.usos, cv.guitarra, cv.ocultas, cv.luka, cv.zanahoria]) : ""}`;
  // La sala manda la vista cada vez que algo cambia: la pregunta no se redibuja (no se pierde lo escrito).
  if (!forzar && clave === claveT && v.fase === "pregunta") return;
  claveT = clave;
  const yo = v.jugadores.find((j) => j.id === v.yo);
  const dif = difGuardada();
  const chips = `<div class="segmento" style="grid-template-columns:repeat(3,1fr)">${DIFS.map((d) => `<button data-dif="${d.id}" class="${d.id === dif ? "activo" : ""}">${d.nombre}</button>`).join("")}</div>`;
  const barra = `<div class="tbarra"><span>Racha <b>${yo?.racha ?? 0}</b></span><span>XP <b>+${yo?.xp ?? 0}</b></span></div>`;
  let cuerpo = "";
  const p = v.pregunta;
  if (v.fase === "pregunta" && p) {
    const media = p.media
      ? p.media.tipo === "imagen"
        ? `<div class="tmedia"><img src="api/trivia/${esc(p.media.url)}" alt="" /></div>`
        : `<div class="tmedia"><button class="boton suave" id="oir">▶️ Escuchar de nuevo</button></div>`
      : "";
    const respuestas =
      p.tipo === "opciones"
        ? `<div class="topciones">${p.opciones.map((o, k) => (cv?.luka?.includes(k) ? `<button disabled class="borrada">🩷 borrada por Luka</button>` : cv?.ocultas.includes(k) ? `<button disabled class="borrada">📱 borrada por Neru</button>` : `<button data-op="${k}">${esc(o)}</button>`)).join("")}</div>`
        : `<div class="elegir"><input id="tx" placeholder="Escribe tu respuesta…" autocomplete="off" /><button class="boton" id="enviar">Responder</button></div>`;
    cuerpo = `<div class="ttiempo"><i id="tiempo"></i></div><div class="tpregunta">${esc(p.texto)}</div>${media}${respuestas}${consumiblesHtml(p.tipo === "opciones" && p.opciones.length >= 4)}`;
  } else if (v.fase === "revelar" && v.revelar) {
    const r = v.revelar.resultados[v.yo];
    const ok = !!r?.ok;
    const kanon = r?.kanon ? `<div class="nota">🖤 Kanon: «¿En serio, espos@? Concéntrate.» Te salvó la racha (una vez por partida).</div>` : "";
    cuerpo = `<div class="resultado"><h2 style="color:${ok ? "var(--verde)" : "var(--rojo)"}">${ok ? `¡Bien!${r?.xp ? ` +${r.xp} XP` : ""}` : "Uy, no."}</h2>${kanon}
      <div class="nota" style="text-align:left">Era: <b>${esc(v.revelar.respuesta)}</b></div>${v.revelar.dato ? `<pre>${esc(v.revelar.dato)}</pre>` : ""}
      ${cv?.seguir ? `<button class="boton" id="baguette">🥖 Seguir con la Baguette (${cv.seguir.vidas} ${cv.seguir.vidas === 1 ? "vida" : "vidas"})</button><div class="nota">${cv.usos.baguette} ${cv.usos.baguette === 1 ? "baguette" : "baguettes"} en tu mochila · tu racha no se pierde</div>` : ""}</div>`;
  } else if (v.fase === "fin") {
    const n = yo?.aciertos ?? 0;
    cuerpo = `<div class="resultado"><h2>${n ? `¡Racha de ${n}!` : "Esta vez no hubo racha."}</h2>
      <div class="nota" style="text-align:left">${yo?.xp ? `Ganaste ${yo.xp} XP (Teto te la da en unos segundos).` : "Esta vez no sumaste XP: ¡otra partida!"}</div>
      <button class="boton" id="otra">Otra partida</button></div>`;
  } else {
    cuerpo = cargandoHtml("Preparando la pregunta…");
  }
  app.innerHTML = `${cabeza("Trivia", "Teto pregunta, tú respondes", "#ff9db0")}${chips}${barra}${cuerpo}`;
  alVolver();
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-dif]")) b.onclick = () => cambiarDif(b.dataset.dif as Dificultad);
  app.querySelector("#otra")?.addEventListener("click", () => cambiarDif(difGuardada()));
  app.querySelector("#baguette")?.addEventListener("click", () => enviarSala({ t: "usar", tipo: "baguette" }));
  app.querySelector("#c-celular")?.addEventListener("click", () => enviarSala({ t: "usar", tipo: "celular" }));
  app.querySelector("#c-guitarra")?.addEventListener("click", () => enviarSala({ t: "usar", tipo: "guitarra" }));
  app.querySelector<HTMLSelectElement>("#c-zanahoria")?.addEventListener("change", (e) => {
    const categoria = (e.target as HTMLSelectElement).value;
    if (categoria) enviarSala({ t: "usar", tipo: "zanahoria", categoria });
  });
  if (v.fase === "pregunta" && p) {
    for (const b of app.querySelectorAll<HTMLButtonElement>("[data-op]")) {
      b.onclick = () => {
        for (const x of app.querySelectorAll<HTMLButtonElement>("[data-op]")) x.disabled = true;
        b.classList.add("elegida");
        enviarSala({ t: "responder", nonce: p.nonce, opcion: Number(b.dataset.op) });
      };
    }
    const tx = app.querySelector<HTMLInputElement>("#tx");
    const mandar = () => {
      if (!tx?.value.trim()) return;
      tx.disabled = true;
      enviarSala({ t: "responder", nonce: p.nonce, texto: tx.value.trim().slice(0, 120) });
    };
    app.querySelector("#enviar")?.addEventListener("click", mandar);
    tx?.addEventListener("keydown", (e) => e.key === "Enter" && mandar());
    if (p.media?.tipo === "audio") {
      audioT?.pause();
      audioT = new Audio(`api/trivia/${p.media.url}`);
      void audioT.play().catch(() => {});
      app.querySelector("#oir")?.addEventListener("click", () => {
        if (!audioT) return;
        audioT.currentTime = 0;
        void audioT.play();
      });
    }
    cancelAnimationFrame(marco);
    const total = p.segundos * 1000;
    const fin = recibidaT + p.restante;
    const paso = () => {
      const el = document.getElementById("tiempo");
      if (!el) return;
      el.style.width = `${Math.max(0, Math.min(1, (fin - performance.now()) / total)) * 100}%`;
      if (performance.now() < fin) marco = requestAnimationFrame(paso);
    };
    paso();
  } else audioT?.pause();
}

// ───────────────────────── Mi tarjeta ─────────────────────────

interface ObjetoT {
  id: string;
  nombre: string;
  tipo: string;
  rareza: string;
  animado: boolean;
  personajes?: string[];
  temporada?: string;
}
interface EleccionT {
  fondo: string | null;
  borde: string | null;
  barra: string | null;
  nombre: string | null;
  aro: string | null;
  titulo: string | null;
  insignias: string[];
  lado: "izquierda" | "derecha";
}
interface EstadoTarjeta {
  objetos: ObjetoT[];
  /** Lo que aún no tiene (filtro «No obtenidos», 2 dic. 2026): solo se mira, con un «?» encima. */
  faltan?: ObjetoT[];
  /** Nombres de las rarezas, personajes y temporadas (para los filtros; 28 nov. 2026). */
  nombres?: { rarezas: Record<string, string>; personajes: Record<string, string>; temporadas: Record<string, string> };
  equipado: EleccionT;
  imagen: string;
  mensaje?: string;
}

const TIPOS_T: { id: string; nombre: string }[] = [
  { id: "todo", nombre: "Todo" },
  { id: "fondo", nombre: "Fondos" },
  { id: "aro", nombre: "Aros" },
  { id: "borde", nombre: "Bordes" },
  { id: "barra", nombre: "Barras" },
  { id: "nombre", nombre: "Nombre" },
  { id: "titulo", nombre: "Títulos" },
  { id: "insignia", nombre: "Insignias" },
];
let tarjetaEstado: EstadoTarjeta | null = null;
let tarjetaElegida: EleccionT | null = null;
let tarjetaFiltro = "todo";
/** Filtros de la lista (28 nov. 2026): nombre, rareza, personaje y temporada; estado «faltan» = No obtenidos (2 dic. 2026). */
const tarjetaFiltros = { texto: "", rareza: "", personaje: "", temporada: "", estado: "" };
const verFaltan = (st: EstadoTarjeta) => tarjetaFiltros.estado === "faltan" && !!st.faltan;
const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function objetosFiltrados(st: EstadoTarjeta): ObjetoT[] {
  const f = tarjetaFiltros;
  const q = sinTildes(f.texto.trim());
  return (verFaltan(st) ? st.faltan! : st.objetos).filter(
    (o) =>
      (tarjetaFiltro === "todo" || o.tipo === tarjetaFiltro) &&
      (!q || sinTildes(o.nombre).includes(q)) &&
      (!f.rareza || o.rareza === f.rareza) &&
      (!f.personaje || (o.personajes ?? []).includes(f.personaje)) &&
      (!f.temporada || o.temporada === f.temporada),
  );
}

function filtrosTarjetaHtml(st: EstadoTarjeta): string {
  const n = st.nombres;
  if (!n) return "";
  const sel = (clave: "rareza" | "personaje" | "temporada", todos: string, opciones: Record<string, string>) => {
    const ops = Object.entries(opciones).sort((a, b) => a[1].localeCompare(b[1], "es"));
    if (ops.length < 2) return "";
    return `<select class="tfiltro" data-filtro="${clave}"><option value="">${todos}</option>${ops.map(([id, nombre]) => `<option value="${esc(id)}" ${tarjetaFiltros[clave] === id ? "selected" : ""}>${esc(nombre)}</option>`).join("")}</select>`;
  };
  const estado = st.faltan
    ? `<select class="tfiltro" data-filtro="estado"><option value="">✅ Obtenidos</option><option value="faltan" ${tarjetaFiltros.estado === "faltan" ? "selected" : ""}>❓ No obtenidos</option></select>`
    : "";
  return `<div class="tfiltros"><input class="tbuscar" type="search" placeholder="🔎 Buscar por nombre…" value="${esc(tarjetaFiltros.texto)}" />
    ${estado}${sel("rareza", "Toda rareza", n.rarezas)}${sel("personaje", "Todo personaje", n.personajes)}${sel("temporada", "Toda temporada", n.temporadas)}</div>`;
}
let tarjetaImagen = "";
let tarjetaNota = "";
let vistaPendiente: ReturnType<typeof setTimeout> | null = null;

async function abrirTarjeta(): Promise<void> {
  pantalla = "tarjeta";
  app.innerHTML = `${cabeza("Mi tarjeta", "Toca para probar · Guardar la deja puesta", "#39C5BB")}${cargandoHtml("Buscando tus cosas…")}`;
  alVolver();
  try {
    tarjetaEstado = await pedir<EstadoTarjeta>("tarjeta", "estado");
  } catch (e) {
    if (pantalla === "tarjeta") error((e as Error).message);
    return;
  }
  tarjetaElegida = structuredClone(tarjetaEstado.equipado);
  tarjetaImagen = tarjetaEstado.imagen;
  tarjetaNota = "";
  dibujarTarjeta();
}

function puesto(o: ObjetoT, e: EleccionT): boolean {
  return o.tipo === "insignia" ? e.insignias.includes(o.id) : (e as unknown as Record<string, string | null>)[o.tipo] === o.id;
}

function dibujarTarjeta(): void {
  const st = tarjetaEstado;
  const e = tarjetaElegida;
  if (pantalla !== "tarjeta" || !st || !e) return;
  const lista = objetosFiltrados(st);
  const cambiada = JSON.stringify(e) !== JSON.stringify(st.equipado);
  app.innerHTML = `${cabeza("Mi tarjeta", "Toca para probar · Guardar la deja puesta", "#39C5BB")}
    <div class="tarjeta" style="cursor:default"><img src="data:image/jpeg;base64,${tarjetaImagen}" alt="Tu tarjeta" /></div>
    <div class="nota" style="margin-top:6px">${esc(tarjetaNota || (cambiada ? "Vista previa: aún no se guarda." : "Así sale hoy en /nivel."))}</div>
    <div class="segmento"><button data-lado="izquierda" class="${e.lado === "izquierda" ? "activo" : ""}">Datos a la izquierda</button><button data-lado="derecha" class="${e.lado === "derecha" ? "activo" : ""}">Derecha</button></div>
    <div class="chips">${TIPOS_T.map((t) => `<button data-tipo="${t.id}" class="${t.id === tarjetaFiltro ? "activo" : ""}">${t.nombre}</button>`).join("")}</div>
    ${filtrosTarjetaHtml(st)}
    <div class="minis">${minisHtml(lista, e, verFaltan(st))}</div>
    <div class="acciones"><button class="boton suave" id="descartar" ${cambiada ? "" : "disabled"}>Descartar</button><button class="boton" id="guardar" ${cambiada ? "" : "disabled"}>Guardar</button></div>`;
  alVolver();
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-tipo]")) b.onclick = () => ((tarjetaFiltro = b.dataset.tipo!), dibujarTarjeta());
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-lado]")) b.onclick = () => ((e.lado = b.dataset.lado as EleccionT["lado"]), probar());
  // Filtros: se redibuja solo la lista (así el buscador no pierde el foco mientras se escribe).
  const refrescar = () => {
    const minis = app.querySelector<HTMLElement>(".minis");
    if (!minis) return;
    minis.innerHTML = minisHtml(objetosFiltrados(st), e, verFaltan(st));
    enlazarMinis(st, e);
  };
  const buscar = app.querySelector<HTMLInputElement>(".tbuscar");
  if (buscar) buscar.oninput = () => ((tarjetaFiltros.texto = buscar.value), refrescar());
  for (const s of app.querySelectorAll<HTMLSelectElement>("[data-filtro]")) s.onchange = () => ((tarjetaFiltros[s.dataset.filtro as "rareza" | "personaje" | "temporada" | "estado"] = s.value), refrescar());
  enlazarMinis(st, e);
  app.querySelector("#descartar")?.addEventListener("click", () => {
    tarjetaElegida = structuredClone(st.equipado);
    tarjetaImagen = st.imagen;
    tarjetaNota = "";
    dibujarTarjeta();
  });
  app.querySelector("#guardar")?.addEventListener("click", () => void guardarTarjeta());
}

function minisHtml(lista: ObjetoT[], e: EleccionT, faltan = false): string {
  if (faltan && lista.length)
    return lista.map((o) => `<button data-falta="${esc(o.nombre)}" class="falta" title="${esc(o.nombre)} (no lo tienes)"><img loading="lazy" src="api/mini/${esc(o.id)}" alt="" /><span class="q">?</span><span>${esc(o.nombre)}</span></button>`).join("");
  if (faltan) return `<p class="nota">${tarjetaFiltros.texto || tarjetaFiltros.rareza || tarjetaFiltros.personaje || tarjetaFiltros.temporada ? "Nada coincide con esos filtros." : "¡Ya los tienes todos!"}</p>`;
  if (lista.length) return lista.map((o) => `<button data-obj="${esc(o.id)}" class="${puesto(o, e) ? "puesto" : ""}" title="${esc(o.nombre)}"><img loading="lazy" src="api/mini/${esc(o.id)}" alt="" /><span>${esc(o.nombre)}</span></button>`).join("");
  const filtrando = tarjetaFiltros.texto || tarjetaFiltros.rareza || tarjetaFiltros.personaje || tarjetaFiltros.temporada;
  return `<p class="nota">${filtrando ? "Nada coincide con esos filtros." : "Aún no tienes de estos. Consíguelos en la Tienda."}</p>`;
}

function enlazarMinis(st: EstadoTarjeta, e: EleccionT): void {
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-falta]")) b.onclick = () => aviso(`Aún no tienes «${b.dataset.falta}». Consíguelo en la Tienda.`);
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-obj]")) {
    b.onclick = () => {
      const o = st.objetos.find((x) => x.id === b.dataset.obj);
      if (!o) return;
      if (o.tipo === "insignia") {
        if (e.insignias.includes(o.id)) e.insignias = e.insignias.filter((x) => x !== o.id);
        else if (e.insignias.length >= 3) return aviso("Máximo 3 insignias. Quita una primero.");
        else e.insignias = [...e.insignias, o.id];
      } else {
        const r = e as unknown as Record<string, string | null>;
        r[o.tipo] = r[o.tipo] === o.id ? null : o.id;
      }
      probar();
    };
  }
}

/** Vista previa real (la dibuja Neru), con un respiro para no pedir una por cada toque. */
function probar(): void {
  tarjetaNota = "Neru está dibujando…";
  dibujarTarjeta();
  if (vistaPendiente) clearTimeout(vistaPendiente);
  vistaPendiente = setTimeout(() => {
    const e = structuredClone(tarjetaElegida);
    pedir<{ imagen: string; mensaje: string }>("tarjeta", "vista", { eleccion: e })
      .then((r) => {
        if (JSON.stringify(e) !== JSON.stringify(tarjetaElegida)) return;
        tarjetaImagen = r.imagen;
        tarjetaNota = r.mensaje;
      })
      .catch((err: Error) => (tarjetaNota = err.message))
      .finally(() => dibujarTarjeta());
  }, 700);
}

async function guardarTarjeta(): Promise<void> {
  const b = app.querySelector<HTMLButtonElement>("#guardar");
  if (b) ocupado(b, "Guardando…");
  try {
    const r = await pedir<EstadoTarjeta>("tarjeta", "guardar", { eleccion: tarjetaElegida });
    tarjetaEstado = r;
    tarjetaElegida = structuredClone(r.equipado);
    tarjetaImagen = r.imagen;
    tarjetaNota = r.mensaje ?? "¡Guardado!";
    if (inicio) inicio.perfil.tarjeta = `data:image/jpeg;base64,${r.imagen}`;
    aviso("¡Guardado!");
  } catch (err) {
    aviso((err as Error).message);
  }
  dibujarTarjeta();
}

// ───────────────────────── piezas comunes de las apps ─────────────────────────


function cargandoApp(p: Pantalla, titulo: string, sub: string, color: string, texto = "Preguntándole a Neru…"): void {
  pantalla = p;
  app.innerHTML = `${cabeza(titulo, sub, color)}${cargandoHtml(texto)}`;
  alVolver();
}

/** Botón que pide un segundo toque antes de hacer algo que gasta (comprar, usar, regalar). */
function dobleToque(b: HTMLButtonElement, hacer: () => void, pregunta = "¿Seguro? Toca otra vez"): void {
  const original = b.innerHTML;
  let armado = false;
  let reloj: ReturnType<typeof setTimeout> | null = null;
  b.onclick = () => {
    if (!armado) {
      // Primer toque: cambia de color y late, para que se note que espera el segundo.
      armado = true;
      b.innerHTML = `⚠️ ${esc(pregunta)}`;
      b.classList.add("armado");
      reloj = setTimeout(() => {
        armado = false;
        b.innerHTML = original;
        b.classList.remove("armado");
      }, 4000);
      return;
    }
    if (reloj) clearTimeout(reloj);
    b.classList.remove("armado");
    ocupado(b);
    hacer();
  };
}

/** Botón trabajando: deshabilitado, con un circulito que gira. */
function ocupado(b: HTMLButtonElement, texto = "Un momento…"): void {
  b.disabled = true;
  b.classList.add("ocupado");
  b.innerHTML = `<span class="giro" aria-hidden="true"></span>${esc(texto)}`;
}

/** Hoja para elegir a un Papu del servidor (busca por nombre). */
function elegirPapu(titulo: string, alElegir: (p: { id: string; nombre: string }) => void): void {
  const capa = document.createElement("div");
  capa.className = "hoja";
  capa.innerHTML = `<div class="hoja-caja"><div class="hoja-tit">${esc(titulo)}</div><input placeholder="Escribe su nombre…" autocomplete="off" /><div class="papus"><p class="nota">Escribe al menos 2 letras.</p></div><button class="boton suave">Cancelar</button></div>`;
  document.body.append(capa);
  const input = capa.querySelector("input")!;
  const lista = capa.querySelector<HTMLElement>(".papus")!;
  const cerrar = () => capa.remove();
  capa.querySelector(".boton")!.addEventListener("click", cerrar);
  capa.addEventListener("click", (e) => e.target === capa && cerrar());
  let espera: ReturnType<typeof setTimeout> | null = null;
  input.oninput = () => {
    if (espera) clearTimeout(espera);
    const q = input.value.trim();
    if (q.length < 2) return void (lista.innerHTML = `<p class="nota">Escribe al menos 2 letras.</p>`);
    espera = setTimeout(async () => {
      lista.innerHTML = `<p class="nota">Buscando…</p>`;
      try {
        const r = await pedir<{ papus: { id: string; nombre: string }[] }>("donar", "buscar-papus", { q });
        if (input.value.trim() !== q) return;
        lista.innerHTML = r.papus.length ? r.papus.map((p) => `<button data-id="${esc(p.id)}">${esc(p.nombre)}</button>`).join("") : `<p class="nota">No encontré a nadie con ese nombre.</p>`;
        for (const b of lista.querySelectorAll<HTMLButtonElement>("button")) {
          b.onclick = () => {
            cerrar();
            alElegir({ id: b.dataset.id!, nombre: b.textContent ?? "" });
          };
        }
      } catch (e) {
        lista.innerHTML = `<p class="nota">${esc((e as Error).message)}</p>`;
      }
    }, 450);
  };
  input.focus();
}

const fmtN = (n: number) => fmt(Math.round(n));
const enMin = (t: number) => enCuanto(Math.max(0, t - Date.now()));

// ───────────────────────── Mercado y Mochila ─────────────────────────

interface EstadoMercado {
  abierto: boolean;
  cierra: number | null;
  horario: string;
  ganadas: number;
  vitrina: { id: string; nombre: string; emoji: string; precio: number; usos: number | null; descripcion: string; como: string | null; tiene: boolean; usosTuyos: number | null }[];
  consumibles: { id: string; nombre: string; emoji: string; usos: number | null; como: string; accion: string | null; activo: boolean }[];
  luna: number | null;
}

async function abrirMercado(): Promise<void> {
  cargandoApp("mercado", "Mercado negro", "Solo con Shaulitas ganadas", "#F2C230");
  try {
    dibujarMercado(await pedir<EstadoMercado>("mercado", "estado"));
  } catch (e) {
    if (pantalla === "mercado") error((e as Error).message);
  }
}

function dibujarMercado(st: EstadoMercado, nota = ""): void {
  if (pantalla !== "mercado") return;
  const cuerpo = st.abierto
    ? `<div class="nota" style="margin-top:6px">Cierra en ${enMin(st.cierra ?? 0)} · tienes ${fmtN(st.ganadas)} Shaulitas</div>
       <div class="cartas">${st.vitrina
         .map((o) => {
           const falta = o.precio - st.ganadas;
           const estado = o.tiene ? "Ya lo tienes" : o.usosTuyos ? `Tienes ${o.usosTuyos} usos` : "";
           return `<div class="carta"><div class="carta-cab"><span class="emoji">${o.emoji}</span><div><b>${esc(o.nombre)}</b><small>${fmtN(o.precio)} Shaulitas${o.usos ? ` · ${o.usos} usos` : ""}${estado ? ` · ${estado}` : ""}</small></div></div>
             <p>${esc(o.descripcion)}</p>${o.como ? `<p class="nota" style="text-align:left">${esc(o.como)}</p>` : ""}
             <button class="boton" data-comprar="${esc(o.id)}" ${o.tiene || falta > 0 ? "disabled" : ""}>${o.tiene ? "Ya lo tienes" : falta > 0 ? `Te faltan ${fmtN(falta)}` : `Comprar por ${fmtN(o.precio)}`}</button></div>`;
         })
         .join("")}</div>`
    : `<div class="resultado"><h2>Está cerrado.</h2><pre>Abre una hora al día, a una hora sorpresa ${esc(st.horario)}. Neru avisa a los 🕶️ Traficante (#tus-roles).</pre></div>`;
  app.innerHTML = `${cabeza("Mercado negro", "Solo con Shaulitas ganadas", "#F2C230")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}${cuerpo}<div class="acciones" style="grid-template-columns:1fr"><button class="boton suave" id="ir-mochila">Ver mi mochila</button></div>`;
  alVolver();
  app.querySelector("#ir-mochila")?.addEventListener("click", () => void abrirMochila());
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-comprar]")) {
    dobleToque(b, async () => {
      try {
        const r = await pedir<{ mensaje: string; estado: EstadoMercado }>("mercado", "comprar", { id: b.dataset.comprar });
        dibujarMercado(r.estado, r.mensaje);
      } catch (e) {
        aviso((e as Error).message);
        void abrirMercado();
      }
    });
  }
}

async function abrirMochila(nota = ""): Promise<void> {
  cargandoApp("mochila", "Mochila", "Tus consumibles", "#B19CFF");
  try {
    dibujarMochila(await pedir<EstadoMercado>("mochila", "estado"), nota);
  } catch (e) {
    if (pantalla === "mochila") error((e as Error).message);
  }
}

const USAR: Record<string, string> = {
  pc: "Reiniciar mi día",
  microfono: "Activar hoy",
  regalo: "Regalar una tirada",
  luna: "Activar (2 semanas)",
  sake: "Ver la pista",
  doblehelado: "Sobre común → raro",
};

function dibujarMochila(st: EstadoMercado, nota = ""): void {
  if (pantalla !== "mochila") return;
  const lista = st.consumibles.length
    ? st.consumibles
        .map(
          (c) => `<div class="carta"><div class="carta-cab"><span class="emoji">${c.emoji}</span><div><b>${esc(c.nombre)}</b><small>${c.usos === null ? "Para siempre" : `${c.usos} ${c.usos === 1 ? "uso" : "usos"}`}${c.activo ? " · activo" : ""}</small></div></div>
          <p class="nota" style="text-align:left">${esc(c.como)}</p>${c.accion ? `<button class="boton" data-usar="${c.accion}" ${c.activo ? "disabled" : ""}>${c.activo ? "Ya está activo" : USAR[c.accion] ?? "Usar"}</button>` : ""}</div>`,
        )
        .join("")
    : `<div class="resultado"><pre>No tienes consumibles. Se compran en el mercado negro, con Shaulitas ganadas.</pre></div>`;
  app.innerHTML = `${cabeza("Mochila", "Tus consumibles", "#B19CFF")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}${st.luna ? `<div class="nota" style="margin-top:6px">🌙 Luna de IA activa: termina en ${enMin(st.luna)}</div>` : ""}<div class="cartas">${lista}</div>
    <div class="acciones" style="grid-template-columns:1fr"><button class="boton suave" id="ir-mercado">${st.abierto ? "Ir al mercado negro (abierto)" : "Mercado negro (cerrado)"}</button></div>`;
  alVolver();
  app.querySelector("#ir-mercado")?.addEventListener("click", () => void abrirMercado());
  const usar = async (accion: string, para: string | null = null) => {
    try {
      const r = await pedir<{ mensaje: string; estado: EstadoMercado }>("mochila", "usar", { accion, para });
      dibujarMochila(r.estado, r.mensaje);
    } catch (e) {
      aviso((e as Error).message);
      void abrirMochila();
    }
  };
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-usar]")) {
    const accion = b.dataset.usar!;
    if (accion === "regalo") b.onclick = () => elegirPapu("¿A quién le regalas una tirada?", (p) => void usar("regalo", p.id));
    else if (accion === "pc" || accion === "luna") dobleToque(b, () => void usar(accion));
    else b.onclick = () => (ocupado(b), void usar(accion));
  }
}

// ───────────────────────── Donar ─────────────────────────

async function abrirDonar(nota = ""): Promise<void> {
  cargandoApp("donar", "Donar", "Regala mensajes de tu cuota de hoy", "#FF8FB8");
  try {
    dibujarDonar(await pedir<{ quedan: number; tope: number; sinLimite: boolean }>("donar", "estado"), nota);
  } catch (e) {
    if (pantalla === "donar") error((e as Error).message);
  }
}

function dibujarDonar(st: { quedan: number; tope: number; sinLimite: boolean }, nota = ""): void {
  if (pantalla !== "donar") return;
  let para: { id: string; nombre: string } | null = null;
  let n = 1;
  const max = Math.max(0, Math.min(st.quedan, st.tope));
  const pintar = () => {
    app.innerHTML = `${cabeza("Donar", "Regala mensajes de tu cuota de hoy", "#FF8FB8")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}
      <div class="resultado"><pre>${st.sinLimite ? "Tus mensajes no tienen límite: es un regalo solo para ti, así que no se pueden donar." : `Te quedan ${st.quedan} mensajes de tu cuota diaria hoy. Lo que regalas le llega a sus donados (máximo ${st.tope} sin usar) y lo pierdes tú. Teto lo anuncia en #general.`}</pre></div>
      ${st.sinLimite || !max ? "" : `<div class="fila-dato"><span>Para</span><button class="boton suave" id="elegir">${para ? esc(para.nombre) : "Elegir a un Papu"}</button></div>
      <div class="fila-dato"><span>Mensajes</span><div class="paso"><button id="menos" aria-label="Menos">−</button><b>${n}</b><button id="mas" aria-label="Más">+</button></div></div>
      <div class="acciones" style="grid-template-columns:1fr"><button class="boton" id="regalar" ${para ? "" : "disabled"}>Regalar ${n} ${n === 1 ? "mensaje" : "mensajes"}</button></div>`}`;
    alVolver();
    app.querySelector("#elegir")?.addEventListener("click", () => elegirPapu("¿A quién le regalas?", (p) => ((para = p), pintar())));
    app.querySelector("#menos")?.addEventListener("click", () => ((n = Math.max(1, n - 1)), pintar()));
    app.querySelector("#mas")?.addEventListener("click", () => ((n = Math.min(max, n + 1)), pintar()));
    const b = app.querySelector<HTMLButtonElement>("#regalar");
    if (b && para) {
      const destino = para;
      dobleToque(b, async () => {
        try {
          const r = await pedir<{ mensaje: string; estado: { quedan: number; tope: number; sinLimite: boolean } }>("donar", "donar", { para: destino.id, cantidad: n });
          dibujarDonar(r.estado, r.mensaje);
        } catch (e) {
          aviso((e as Error).message);
          b.disabled = false;
        }
      });
    }
  };
  pintar();
}

// ───────────────────────── Roles ─────────────────────────

interface EstadoRoles {
  colores: { clave: string; nombre: string; color: string; puesto: boolean }[];
  paises: { clave: string; nombre: string; puesto: boolean }[];
  avisos: { clave: string; nombre: string; descripcion: string; puesto: boolean }[];
  pronombres: { opciones: { clave: string; nombre: string }[]; actual: string | null };
  genero: { opciones: { clave: string; nombre: string }[]; actual: string | null };
}

async function abrirRoles(nota = ""): Promise<void> {
  cargandoApp("roles", "Roles", "Los de #tus-roles, aquí", "#8FD9CC");
  try {
    dibujarRoles(await api<EstadoRoles>("roles"), nota);
  } catch (e) {
    if (pantalla === "roles") error((e as Error).message);
  }
}

function dibujarRoles(st: EstadoRoles, nota = ""): void {
  if (pantalla !== "roles") return;
  const avisos = new Set(st.avisos.filter((a) => a.puesto).map((a) => a.clave));
  const ident = (tipo: "pronombres" | "genero", t: string) =>
    `<div class="seccion">${t}${st[tipo].actual ? ` · ${esc(st[tipo].actual!)}` : ""}</div><div class="chips envolver">${st[tipo].opciones
      .map((o) => `<button data-${tipo}="${esc(o.clave)}" class="${st[tipo].actual?.endsWith(o.nombre) ? "activo" : ""}">${esc(o.nombre)}</button>`)
      .join("")}<button data-${tipo}="quitar">Quitar</button><button data-escribir="${tipo}">Escribir los míos</button></div>`;
  app.innerHTML = `${cabeza("Roles", "Los de #tus-roles, aquí", "#8FD9CC")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}
    <div class="seccion">Color de tu nombre</div>
    <div class="colores">${st.colores.map((c) => `<button data-color="${esc(c.clave)}" class="${c.puesto ? "activo" : ""}" title="${esc(c.nombre)}"><i style="background:${esc(c.color)}"></i><span>${esc(c.nombre)}</span></button>`).join("")}<button data-color="ninguno"><i style="background:var(--surface2)"></i><span>Sin color</span></button></div>
    <div class="seccion">Avisos</div>
    <div class="avisos">${st.avisos.map((a) => `<label><input type="checkbox" data-aviso="${esc(a.clave)}" ${avisos.has(a.clave) ? "checked" : ""}/><span><b>${esc(a.nombre)}</b><small>${esc(a.descripcion)}</small></span></label>`).join("")}</div>
    <div class="acciones" style="grid-template-columns:1fr;position:static"><button class="boton suave" id="guardar-avisos">Guardar avisos</button></div>
    ${ident("pronombres", "Pronombres")}${ident("genero", "Género")}
    <div class="seccion">País</div>
    <div class="chips envolver">${st.paises.map((p) => `<button data-pais="${esc(p.clave)}" class="${p.puesto ? "activo" : ""}">${esc(p.nombre)}</button>`).join("")}<button data-pais="ninguno">Quitar</button></div>`;
  alVolver();
  const cambiar = async (datos: Record<string, unknown>) => {
    try {
      const r = await api<{ mensaje: string }>("roles", datos);
      await abrirRoles(r.mensaje);
    } catch (e) {
      aviso((e as Error).message);
    }
  };
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-color]")) b.onclick = () => void cambiar({ tipo: "color", valor: b.dataset.color });
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-pais]")) b.onclick = () => void cambiar({ tipo: "pais", valor: b.dataset.pais });
  for (const tipo of ["pronombres", "genero"] as const) for (const b of app.querySelectorAll<HTMLButtonElement>(`[data-${tipo}]`)) b.onclick = () => void cambiar({ tipo, valor: b.getAttribute(`data-${tipo}`) });
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-escribir]")) {
    b.onclick = () => {
      const tipo = b.dataset.escribir!;
      const texto = prompt(tipo === "pronombres" ? "Escribe tus pronombres (ej.: elle/le)" : "Escribe tu género");
      if (texto?.trim()) void cambiar({ tipo, texto: texto.trim().slice(0, 60) });
    };
  }
  app.querySelector("#guardar-avisos")?.addEventListener("click", () => {
    const valores = [...app.querySelectorAll<HTMLInputElement>("[data-aviso]")].filter((x) => x.checked).map((x) => x.dataset.aviso);
    void cambiar({ tipo: "avisos", valores });
  });
}

// ───────────────────────── Ruleta ─────────────────────────

interface EstadoRuleta {
  misiones: { nombre: string; hecha: boolean; avance: string }[];
  quedan: number;
  usadas: number;
  bloqueada: boolean;
  regaladas: number;
  atun: number;
  pendiente: EleccionRuleta | null;
  premios: { icono: string; etiqueta: string; color: string }[];
}
interface EleccionRuleta {
  indice: number;
  premio: string;
  puedeOtra: boolean;
  girosExtra: number;
  gastaAtun: boolean;
}
let giroRuleta = 0;

// ───────────────────────── 🃏 Memorize (23 nov. 2026; tamaños y retos desde el 28 nov.) ─────────────────────────

interface CartaVista {
  pos: number;
  img: string;
  nombre: string;
}
interface TamanoM {
  id: string;
  dificultad: "facil" | "media" | "dificil" | "experto";
  cartas: number;
  columnas: number;
  tramos: [number, number][];
  minimo: number;
  disponible: boolean;
}
interface RetoM {
  id: string;
  retador: { id: string; nombre: string };
  rival: { id: string; nombre: string };
  tamano: string;
  apuesta: number;
  premio: number;
  estado: string;
  vence_at: number;
  ganador: string | null;
  motivo: string | null;
  retadorTiempo: number | null;
  retadorIntentos: number | null;
  rivalTiempo: number | null;
  rivalIntentos: number | null;
}
interface MenuM {
  tamanos: TamanoM[];
  penalizacionSeg: number;
  reto: { apuesta: { minima: number; maxima: number }; comision: number; horas: number };
  retos: RetoM[];
}
interface EstadoM {
  id: string;
  tamano: string;
  columnas: number;
  total: number;
  hechas: { pos: number; img: string }[];
  intentos: number;
  reto?: string;
}
interface Memo {
  id: string;
  tamano: string;
  columnas: number;
  total: number;
  caras: Map<number, CartaVista>;
  hechas: Set<number>;
  abierta: number | null;
  intentos: number;
  ocupado: boolean;
  /** Cuándo volteó la primera carta (reloj de pantalla; el que vale lo mide el servidor). */
  desde: number | null;
  reto: string | null;
  fin: { intentos: number; aciertos: number; tiempo: number; reto?: string } | null;
}
let memo: Memo | null = null;
let menuM: MenuM | null = null;
let relojM: ReturnType<typeof setInterval> | null = null;
let esperaM: ReturnType<typeof setInterval> | null = null;

const DIF_M: Record<TamanoM["dificultad"], { nombre: string; color: string; punto: string }> = {
  facil: { nombre: "Fácil", color: "#7ee08a", punto: "🟢" },
  media: { nombre: "Media", color: "#ffd86b", punto: "🟡" },
  dificil: { nombre: "Difícil", color: "#ff9f6b", punto: "🟠" },
  experto: { nombre: "Experto", color: "#ff6b8a", punto: "🔴" },
};

/** «1:08,3» o «58,1 s». */
function verTiempoM(ms: number): string {
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1).replace(".", ",")} s`;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).replace(".", ",").padStart(4, "0")}`;
}

function nombreTamano(id: string): string {
  const t = menuM?.tamanos.find((x) => x.id === id);
  return t ? `${DIF_M[t.dificultad].punto} ${t.cartas} cartas` : id;
}

function pararMemo(): void {
  if (relojM) clearInterval(relojM);
  if (esperaM) clearInterval(esperaM);
  relojM = esperaM = null;
}

/** Menú: tamaños por dificultad (jugar solo), retar a un Papu y mis retos. */
async function abrirMemorize(nota = ""): Promise<void> {
  pararMemo();
  memo = null;
  cargandoApp("memorize", "Memorize", "Encuentra las parejas de Vocaloids", "#5B8DEF", "Barajando las cartas…");
  try {
    menuM = await api<MenuM>("memorize");
    dibujarMenuM(nota);
  } catch (e) {
    if (pantalla === "memorize") error((e as Error).message);
  }
}

function tarjetaRetoM(r: RetoM): string {
  const yo = inicio?.papu.id ?? "";
  const soyRival = r.rival.id === yo;
  const otro = soyRival ? r.retador : r.rival;
  const apuesta = r.apuesta ? ` · 🪙 ${fmt(r.apuesta)}` : "";
  const tam = nombreTamano(r.tamano);
  let linea = "", botones = "";
  if (r.estado === "esperando" && soyRival) {
    linea = `<b>${esc(otro.nombre)}</b> te retó · ${tam}${apuesta} · vence en ${enMin(r.vence_at)}`;
    botones = `<button class="boton" data-acc="aceptar" data-id="${r.id}">Aceptar y jugar</button><button class="boton suave" data-acc="rechazar" data-id="${r.id}">Rechazar</button>`;
  } else if ((r.estado === "rival" || r.estado === "aceptado") && soyRival) {
    linea = `Reto de <b>${esc(otro.nombre)}</b> · ${tam}${apuesta}`;
    botones = `<button class="boton" data-jugar="${r.id}">${r.estado === "aceptado" ? "Neru te está cobrando…" : "▶ Jugar"}</button>`;
  } else if (r.estado === "jugando") {
    linea = `Retaste a <b>${esc(otro.nombre)}</b> · ${tam}${apuesta} · no terminaste tu partida`;
  } else if (["esperando", "aceptado", "rival"].includes(r.estado)) {
    linea = `Retaste a <b>${esc(otro.nombre)}</b> · ${tam}${apuesta} · tu tiempo ${r.retadorTiempo !== null ? verTiempoM(r.retadorTiempo) : "—"} · ${r.estado === "esperando" ? "esperando" : "está jugando"}`;
  } else if (r.estado === "terminado") {
    const res = r.ganador === "empate" ? "Empate" : r.ganador === yo ? "Ganaste" : "Perdiste";
    const mio = soyRival ? r.rivalTiempo : r.retadorTiempo;
    const suyo = soyRival ? r.retadorTiempo : r.rivalTiempo;
    const tiempos = r.motivo === "abandono" ? "no terminó a tiempo" : `${mio !== null ? verTiempoM(mio) : "—"} vs ${suyo !== null ? verTiempoM(suyo) : "—"}`;
    linea = `<b>${res}</b> contra <b>${esc(otro.nombre)}</b> · ${tam}${apuesta} · ${tiempos}`;
  } else {
    const res = r.estado === "rechazado" ? "Rechazado" : r.estado === "vencido" ? "Venció" : "Cancelado (faltaron Shaulitas)";
    linea = `${res} · ${esc(otro.nombre)} · ${tam}${apuesta}`;
  }
  return `<div class="aj-partida"><p>${linea}</p>${botones ? `<div class="aj-fila">${botones}</div>` : ""}</div>`;
}

function dibujarMenuM(nota = ""): void {
  const m = menuM;
  if (pantalla !== "memorize" || !m) return;
  const grupos = (Object.keys(DIF_M) as TamanoM["dificultad"][])
    .map((d) => {
      const ts = m.tamanos.filter((t) => t.dificultad === d);
      if (!ts.length) return "";
      const botones = ts
        .map((t) => {
          const xp = t.tramos.length ? `${t.minimo}-${t.tramos[0]![1]}` : String(t.minimo);
          return `<button class="mtam" data-tam="${t.id}" ${t.disponible ? "" : "disabled"} style="--c:${DIF_M[d].color}"><b>${t.cartas} cartas</b><small>${t.columnas}×${t.cartas / t.columnas} · ${t.cartas / 2} parejas</small><small>⭐ ${xp} aciertos de XP</small></button>`;
        })
        .join("");
      return `<div class="mgrupo"><h3 style="color:${DIF_M[d].color}">${DIF_M[d].punto} ${DIF_M[d].nombre}</h3><div class="mtams">${botones}</div></div>`;
    })
    .join("");
  const pend = m.retos.filter((r) => r.rival.id === inicio?.papu.id && ["esperando", "aceptado", "rival"].includes(r.estado)).length;
  app.innerHTML = `${cabeza("Memorize", "Encuentra las parejas de Vocaloids", "#5B8DEF")}
    ${nota ? `<p class="nota" style="margin:10px 16px 0">${esc(nota)}</p>` : ""}
    <div class="aj-fila"><button class="boton" id="retarM">⚔️ Retar a un Papu</button></div>
    <p class="nota" style="margin:6px 16px 0">Toca un tamaño para jugar solo. Menos intentos, más XP · sin límite de partidas.</p>
    ${grupos}
    <h3 class="mtit">📋 Mis retos${pend ? ` · ${pend} para ti` : ""}</h3>
    <div class="aj-partidas">${m.retos.length ? m.retos.map(tarjetaRetoM).join("") : `<p class="nota">Todavía no tienes retos. Reta a alguien: los dos juegan el mismo tablero y gana el más rápido (cada pareja fallada suma ${m.penalizacionSeg} s).</p>`}</div>`;
  alVolver();
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-tam]")) b.onclick = () => void jugarMemo("memorize/nueva", { tamano: b.dataset.tam });
  app.querySelector("#retarM")?.addEventListener("click", () => retarM());
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-acc]")) b.onclick = () => void responderM(b.dataset.id!, b.dataset.acc as "aceptar" | "rechazar", b);
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-jugar]")) b.onclick = () => void jugarRetoM(b.dataset.jugar!);
}

function retarM(): void {
  const m = menuM!;
  elegirPapu("¿A quién retas?", (p) => {
    const capa = document.createElement("div");
    capa.className = "hoja";
    const opciones = m.tamanos
      .filter((t) => t.disponible)
      .map((t) => `<option value="${t.id}" ${t.id === "m24" ? "selected" : ""}>${DIF_M[t.dificultad].nombre} · ${t.cartas} cartas</option>`)
      .join("");
    capa.innerHTML = `<div class="hoja-caja"><div class="hoja-tit">Reto de Memorize a ${esc(p.nombre)}</div>
      <label class="nota">Tamaño (los dos juegan el mismo tablero)</label>
      <select class="mselect">${opciones}</select>
      <label class="nota">Apuesta (0 = sin apuesta; de ${m.reto.apuesta.minima} a ${fmt(m.reto.apuesta.maxima)} Shaulitas ganadas)</label>
      <input type="number" inputmode="numeric" min="0" max="${m.reto.apuesta.maxima}" value="0" />
      <p class="nota">Juegas tú primero. ${esc(p.nombre)} no verá tu tiempo hasta terminar; tiene ${m.reto.horas} h para jugarlo.</p>
      <button class="boton">⚔️ Jugar y retar</button><button class="boton suave">Cancelar</button></div>`;
    document.body.append(capa);
    const [enviar, cancelar] = capa.querySelectorAll<HTMLButtonElement>("button");
    cancelar!.onclick = () => capa.remove();
    enviar!.onclick = async () => {
      enviar!.disabled = true;
      try {
        const e = await api<EstadoM>("memorize/retar", { rival: p, tamano: capa.querySelector("select")!.value, apuesta: Number(capa.querySelector("input")!.value || 0) });
        capa.remove();
        empezarMemo(e);
      } catch (err) {
        aviso((err as Error).message);
        enviar!.disabled = false;
      }
    };
  });
}

async function responderM(id: string, accion: "aceptar" | "rechazar", b: HTMLButtonElement): Promise<void> {
  ocupado(b);
  try {
    const r = await api<RetoM>("memorize/responder", { id, accion });
    if (accion === "rechazar") return void (await abrirMemorize("Rechazaste el reto."));
    if (r.estado === "rival") return void (await jugarRetoM(id));
    // Con apuesta: Neru cobra en unos segundos y el reto pasa a «rival».
    await abrirMemorize("Neru te está cobrando la apuesta. En cuanto termine, empieza tu partida.");
    esperarCobroM(id);
  } catch (e) {
    aviso((e as Error).message);
    await abrirMemorize();
  }
}

function esperarCobroM(id: string): void {
  let vueltas = 0;
  esperaM = setInterval(async () => {
    if (pantalla !== "memorize" || ++vueltas > 30) return pararMemo();
    try {
      const m = await api<MenuM>("memorize");
      const r = m.retos.find((x) => x.id === id);
      if (r?.estado === "rival") {
        pararMemo();
        await jugarRetoM(id);
      } else if (!r || r.estado !== "aceptado") {
        pararMemo();
        menuM = m;
        dibujarMenuM(r?.estado === "cancelado" ? "Se canceló: no te alcanzaban las Shaulitas. Nadie perdió nada." : "");
      }
    } catch {
      /* se reintenta en la próxima vuelta */
    }
  }, 2000);
}

async function jugarRetoM(id: string): Promise<void> {
  try {
    empezarMemo(await api<EstadoM>("memorize/jugar", { id }));
  } catch (e) {
    aviso((e as Error).message);
  }
}

async function jugarMemo(ruta: string, cuerpo: unknown): Promise<void> {
  try {
    const e = await api<EstadoM & { error?: string }>(ruta, cuerpo);
    if (e.error) throw new Error(e.error);
    empezarMemo(e);
  } catch (err) {
    aviso((err as Error).message);
  }
}

function empezarMemo(e: EstadoM): void {
  pararMemo();
  const caras = new Map<number, CartaVista>(e.hechas.map((h) => [h.pos, { pos: h.pos, img: h.img, nombre: "" }]));
  memo = { id: e.id, tamano: e.tamano, columnas: e.columnas, total: e.total, caras, hechas: new Set(e.hechas.map((h) => h.pos)), abierta: null, intentos: e.intentos, ocupado: false, desde: null, reto: e.reto ?? null, fin: null };
  dibujarMemorize();
  relojM = setInterval(() => {
    const el = document.getElementById("mreloj");
    if (!memo || pantalla !== "memorize" || !el) return pararMemo();
    if (memo.desde && !memo.fin) el.textContent = `⏱ ${verTiempoM(Date.now() - memo.desde)}`;
  }, 100);
}

function dibujarMemorize(): void {
  const m = memo;
  if (pantalla !== "memorize" || !m) return;
  const cartas = Array.from({ length: m.total }, (_, k) => {
    const c = m.caras.get(k);
    const hecha = m.hechas.has(k);
    return `<button class="mcarta${c ? " vuelta" : ""}${hecha ? " hecha" : ""}" data-pos="${k}" ${c || m.fin ? "disabled" : ""}>${c ? `<img src="${esc(c.img)}" alt="${esc(c.nombre)}" />` : `<span>?</span>`}</button>`;
  }).join("");
  let pie = `<div class="nota" style="text-align:center">${m.reto ? "Partida de reto: cuenta el tiempo (+1 s por pareja fallada)" : "Menos intentos, más XP · sin límite de partidas"}</div>`;
  if (m.fin) {
    const xp = `ganas la XP de <b>${m.fin.aciertos}</b> ${m.fin.aciertos === 1 ? "acierto" : "aciertos"} de trivia (Neru te la da en unos segundos)`;
    const reto = m.reto ? `<div class="nota">Tu tiempo del reto: <b>${verTiempoM(m.fin.tiempo)}</b> (con la penalización por parejas falladas). El resultado sale en «Mis retos» y Neru lo avisa en #general.</div>` : "";
    pie = `<div class="resultado"><h2>¡Todas las parejas! 🎉</h2><div class="nota">En <b>${m.fin.intentos}</b> intentos: ${xp}.</div>${reto}<button class="boton" id="otra">${m.reto ? "Ver mis retos" : "Otra partida"}</button><button class="boton suave" id="menuM">Cambiar tamaño</button></div>`;
  }
  app.innerHTML = `${cabeza("Memorize", nombreTamano(m.tamano), "#5B8DEF")}
    <div class="tbarra"><span>Intentos <b>${m.intentos}</b></span><span id="mreloj">⏱ ${m.fin ? verTiempoM(m.fin.tiempo) : m.desde ? verTiempoM(Date.now() - m.desde) : "0,0 s"}</span><span>Parejas <b>${m.hechas.size / 2}/${m.total / 2}</b></span></div>
    <div class="mtablero" style="grid-template-columns:repeat(${m.columnas},1fr)${m.columnas >= 6 ? ";gap:5px" : ""}">${cartas}</div>${pie}`;
  alVolver();
  app.querySelector("#otra")?.addEventListener("click", () => (m.reto ? void abrirMemorize() : void jugarMemo("memorize/nueva", { tamano: m.tamano })));
  app.querySelector("#menuM")?.addEventListener("click", () => void abrirMemorize());
  for (const b of app.querySelectorAll<HTMLButtonElement>(".mcarta[data-pos]")) b.onclick = () => void voltearMemorize(Number(b.dataset.pos));
}

async function voltearMemorize(pos: number): Promise<void> {
  const m = memo;
  if (!m || m.ocupado || m.fin || m.caras.has(pos)) return;
  m.ocupado = true;
  m.desde ??= Date.now();
  try {
    const r = await api<{ carta: CartaVista; otra?: CartaVista; par?: boolean; intentos: number; fin?: Memo["fin"] }>("memorize/voltear", { id: m.id, pos });
    if (memo !== m) return;
    m.caras.set(r.carta.pos, r.carta);
    m.intentos = r.intentos;
    if (!r.otra) {
      m.abierta = r.carta.pos;
      dibujarMemorize();
      return;
    }
    m.caras.set(r.otra.pos, r.otra);
    m.abierta = null;
    if (r.par) {
      m.hechas.add(r.carta.pos).add(r.otra.pos);
      if (r.fin) m.fin = r.fin;
      dibujarMemorize();
      return;
    }
    // No hicieron pareja: se ven un momento y se vuelven a tapar.
    dibujarMemorize();
    await new Promise((res) => setTimeout(res, 900));
    if (memo !== m) return;
    m.caras.delete(r.carta.pos);
    m.caras.delete(r.otra.pos);
    dibujarMemorize();
  } catch (e) {
    aviso((e as Error).message);
  } finally {
    m.ocupado = false;
  }
}

// ───────────────────────── juegos repetibles (28 nov. 2026) ─────────────────────────
// Busca-baguettes, Ahorcado Vocaloid, Rompecabezas y Conecta 4: la solución vive en el servidor (worker/src/celular/juegos.ts).

function chipsNivel(opciones: { id: string; nombre: string }[], activo: string): string {
  return `<div class="chips">${opciones.map((o) => `<button data-nivel="${o.id}" class="${o.id === activo ? "activo" : ""}">${esc(o.nombre)}</button>`).join("")}</div>`;
}

function premioTexto(aciertos: number): string {
  return aciertos > 0 ? `Ganas la XP de <b>${aciertos}</b> ${aciertos === 1 ? "acierto" : "aciertos"} de trivia (Neru te la da en unos segundos).` : "Esta vez no hay XP. ¡Otra!";
}

// 🥖 Busca-baguettes

interface EstadoBag {
  id: string;
  nivel: string;
  filas: number;
  cols: number;
  baguettes: number;
  abiertas: Map<number, number>;
  banderas: Set<number>;
  marcar: boolean;
  ocupado: boolean;
  fin: { gano: boolean; aciertos: number; baguettes: number[]; boom?: number } | null;
}
let bag: EstadoBag | null = null;
const NIVELES_BAG = [
  { id: "facil", nombre: "🟢 Fácil 8×8" },
  { id: "media", nombre: "🟡 Media 9×11" },
  { id: "dificil", nombre: "🔴 Difícil 10×14" },
];

async function abrirBaguettes(nivel = localStorage.getItem("bag-nivel") ?? "facil"): Promise<void> {
  cargandoApp("baguettes", "Busca-baguettes", "El buscaminas de Teto", "#E9A23B", "Teto está escondiendo las baguettes…");
  try {
    const r = await api<{ id: string; filas: number; cols: number; baguettes: number }>("juegos/baguettes/nueva", { nivel });
    localStorage.setItem("bag-nivel", nivel);
    bag = { ...r, nivel, abiertas: new Map(), banderas: new Set(), marcar: false, ocupado: false, fin: null };
    dibujarBaguettes();
  } catch (e) {
    if (pantalla === "baguettes") error((e as Error).message);
  }
}

function dibujarBaguettes(): void {
  const b = bag;
  if (pantalla !== "baguettes" || !b) return;
  const malas = new Set(b.fin?.baguettes ?? []);
  const COLOR = ["", "#3A6FD8", "#2E9E4F", "#D8453A", "#7A3FD8", "#B5651D", "#1A9C9C", "#333", "#777"];
  const celdas = Array.from({ length: b.filas * b.cols }, (_, k) => {
    const n = b.abiertas.get(k);
    if (b.fin && malas.has(k)) return `<button class="bcelda abierta${b.fin.boom === k ? " boom" : ""}" disabled>🥖</button>`;
    if (n !== undefined) return `<button class="bcelda abierta" disabled style="color:${COLOR[n]}">${n || ""}</button>`;
    return `<button class="bcelda" data-pos="${k}" ${b.fin ? "disabled" : ""}>${b.banderas.has(k) ? "🚩" : ""}</button>`;
  }).join("");
  const pie = b.fin
    ? `<div class="resultado"><h2>${b.fin.gano ? "¡Encontraste todas las baguettes! 🥖🎉" : "¡Pisaste una baguette! 💥"}</h2><div class="nota">${b.fin.gano ? premioTexto(b.fin.aciertos) : "Teto: «¡Mi baguette! …bueno, otra vez.»"}</div><button class="boton" id="otra">Otra partida</button></div>`
    : `<div class="aj-fila"><button class="boton ${b.marcar ? "" : "suave"}" id="marcar">${b.marcar ? "🚩 Marcando (toca para abrir)" : "🚩 Marcar baguettes"}</button></div>`;
  app.innerHTML = `${cabeza("Busca-baguettes", "Abre todo menos las baguettes de Teto", "#E9A23B")}
    ${chipsNivel(NIVELES_BAG, b.nivel)}
    <div class="tbarra"><span>Baguettes <b>${b.baguettes}</b></span><span>Marcadas <b>${b.banderas.size}</b></span></div>
    <div class="btablero" style="grid-template-columns:repeat(${b.cols},1fr)">${celdas}</div>${pie}
    <p class="nota" style="margin:8px 16px 0">El número dice cuántas baguettes hay alrededor. El primer toque nunca tiene baguette.</p>`;
  alVolver();
  for (const c of app.querySelectorAll<HTMLButtonElement>("[data-nivel]")) c.onclick = () => void abrirBaguettes(c.dataset.nivel!);
  app.querySelector("#otra")?.addEventListener("click", () => void abrirBaguettes(b.nivel));
  app.querySelector("#marcar")?.addEventListener("click", () => ((b.marcar = !b.marcar), dibujarBaguettes()));
  for (const c of app.querySelectorAll<HTMLButtonElement>(".bcelda[data-pos]")) {
    const pos = Number(c.dataset.pos);
    c.onclick = () => {
      if (b.marcar) {
        if (b.banderas.has(pos)) b.banderas.delete(pos);
        else b.banderas.add(pos);
        return dibujarBaguettes();
      }
      if (!b.banderas.has(pos)) void abrirCasillaBag(pos);
    };
    c.oncontextmenu = (e) => {
      e.preventDefault();
      if (b.banderas.has(pos)) b.banderas.delete(pos);
      else b.banderas.add(pos);
      dibujarBaguettes();
    };
  }
}

async function abrirCasillaBag(pos: number): Promise<void> {
  const b = bag;
  if (!b || b.ocupado || b.fin) return;
  b.ocupado = true;
  try {
    const r = await api<{ abiertas: { pos: number; n: number }[]; fin?: { gano: boolean; aciertos: number; baguettes: number[] } }>("juegos/baguettes/abrir", { id: b.id, pos });
    if (bag !== b) return;
    for (const x of r.abiertas) {
      b.abiertas.set(x.pos, x.n);
      b.banderas.delete(x.pos);
    }
    if (r.fin) b.fin = { ...r.fin, ...(r.fin.gano ? {} : { boom: pos }) };
    dibujarBaguettes();
  } catch (e) {
    aviso((e as Error).message);
  } finally {
    b.ocupado = false;
  }
}

// 🔤 Ahorcado Vocaloid

interface EstadoAh {
  id: string;
  patron: string;
  pista: string;
  fallos: number;
  max: number;
  usadas: Set<string>;
  ocupado: boolean;
  fin: { gano: boolean; palabra: string; aciertos: number } | null;
}
let ah: EstadoAh | null = null;

async function abrirAhorcado(): Promise<void> {
  cargandoApp("ahorcado", "Ahorcado Vocaloid", "Adivina el personaje letra por letra", "#39C5BB", "Neru está pensando un nombre…");
  try {
    const r = await api<{ id: string; patron: string; pista: string; fallos: number; max: number }>("juegos/ahorcado/nuevo", {});
    ah = { ...r, usadas: new Set(), ocupado: false, fin: null };
    dibujarAhorcado();
  } catch (e) {
    if (pantalla === "ahorcado") error((e as Error).message);
  }
}

function dibujarAhorcado(): void {
  const a = ah;
  if (pantalla !== "ahorcado" || !a) return;
  const vidas = "❤️".repeat(Math.max(0, a.max - a.fallos)) + "🖤".repeat(Math.min(a.max, a.fallos));
  const letras = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("");
  const teclas = letras.map((l) => `<button class="tecla${a.usadas.has(l) ? (a.patron.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(l) ? " bien" : " mal") : ""}" data-l="${l}" ${a.usadas.has(l) || a.fin ? "disabled" : ""}>${l}</button>`).join("");
  const pie = a.fin
    ? `<div class="resultado"><h2>${a.fin.gano ? "¡Lo adivinaste! 🎉" : "¡Se acabaron las vidas! 💀"}</h2><div class="nota">Era <b>${esc(a.fin.palabra)}</b>. ${a.fin.gano ? premioTexto(a.fin.aciertos) : ""}</div><button class="boton" id="otra">Otra palabra</button></div>`
    : `<div class="teclado">${teclas}</div>`;
  app.innerHTML = `${cabeza("Ahorcado Vocaloid", "Adivina el personaje letra por letra", "#39C5BB")}
    <div class="tbarra"><span>${esc(a.pista)}</span><span>${vidas}</span></div>
    <div class="apatron">${[...a.patron].map((ch) => (ch === " " ? "<i></i>" : `<b>${esc(ch === "_" ? "" : ch)}</b>`)).join("")}</div>${pie}
    <p class="nota" style="margin:8px 16px 0">Menos fallos, más XP · sin límite de partidas</p>`;
  alVolver();
  app.querySelector("#otra")?.addEventListener("click", () => void abrirAhorcado());
  for (const t of app.querySelectorAll<HTMLButtonElement>("[data-l]")) t.onclick = () => void letraAhorcado(t.dataset.l!);
}

async function letraAhorcado(letra: string): Promise<void> {
  const a = ah;
  if (!a || a.ocupado || a.fin) return;
  a.ocupado = true;
  try {
    const r = await api<{ patron: string; fallos: number; usadas: string[]; fin?: EstadoAh["fin"] }>("juegos/ahorcado/letra", { id: a.id, letra });
    if (ah !== a) return;
    a.patron = r.patron;
    a.fallos = r.fallos;
    a.usadas = new Set(r.usadas);
    a.fin = r.fin ?? null;
    dibujarAhorcado();
  } catch (e) {
    aviso((e as Error).message);
  } finally {
    a.ocupado = false;
  }
}

// 🧱 Rompecabezas

interface EstadoRc {
  id: string;
  lado: number;
  tablero: number[];
  imagen: string;
  movimientos: number[];
  enviando: boolean;
  fin: { movimientos: number; aciertos: number } | null;
}
let rc: EstadoRc | null = null;
const LADOS_RC = [
  { id: "3", nombre: "🟢 3×3" },
  { id: "4", nombre: "🟡 4×4" },
  { id: "5", nombre: "🔴 5×5" },
];

async function abrirRompecabezas(lado = Number(localStorage.getItem("rc-lado") ?? 3)): Promise<void> {
  cargandoApp("rompecabezas", "Deslizante", "Desliza las piezas hasta armar la cara", "#FF8FB1", "Neru está desarmando la imagen…");
  try {
    const r = await api<{ id: string; lado: number; tablero: number[]; imagen: string }>("juegos/rompecabezas/nuevo", { lado });
    localStorage.setItem("rc-lado", String(lado));
    rc = { ...r, movimientos: [], enviando: false, fin: null };
    dibujarRompecabezas();
  } catch (e) {
    if (pantalla === "rompecabezas") error((e as Error).message);
  }
}

function dibujarRompecabezas(): void {
  const r = rc;
  if (pantalla !== "rompecabezas" || !r) return;
  const L = r.lado;
  const piezas = r.tablero
    .map((v, k) => {
      if (!v && !r.fin) return `<div class="rpieza hueco"></div>`;
      const n = (v || L * L) - 1;
      const x = (n % L) * (100 / (L - 1)), y = Math.floor(n / L) * (100 / (L - 1));
      return `<button class="rpieza" data-pos="${k}" ${r.fin ? "disabled" : ""} style="background-image:url('${esc(r.imagen)}');background-size:${L * 100}% ${L * 100}%;background-position:${x}% ${y}%"></button>`;
    })
    .join("");
  const pie = r.fin
    ? `<div class="resultado"><h2>¡Armado! 🧩</h2><div class="nota">En <b>${r.fin.movimientos}</b> movimientos. ${premioTexto(r.fin.aciertos)}</div><button class="boton" id="otra">Otro rompecabezas</button></div>`
    : `<div class="rmodelo"><img src="${esc(r.imagen)}" alt="Así queda" /><span class="nota">Así queda. Toca una pieza al lado del hueco para moverla.</span></div>`;
  app.innerHTML = `${cabeza("Deslizante", "Desliza las piezas hasta armar la cara", "#FF8FB1")}
    ${chipsNivel(LADOS_RC, String(L))}
    <div class="tbarra"><span>Movimientos <b>${r.movimientos.length}</b></span><span>Menos movimientos, más XP</span></div>
    <div class="rtablero" style="grid-template-columns:repeat(${L},1fr)">${piezas}</div>${pie}`;
  alVolver();
  for (const c of app.querySelectorAll<HTMLButtonElement>("[data-nivel]")) c.onclick = () => void abrirRompecabezas(Number(c.dataset.nivel));
  app.querySelector("#otra")?.addEventListener("click", () => void abrirRompecabezas(L));
  for (const p of app.querySelectorAll<HTMLButtonElement>(".rpieza[data-pos]")) p.onclick = () => moverRc(Number(p.dataset.pos));
}

function moverRc(pos: number): void {
  const r = rc;
  if (!r || r.fin || r.enviando) return;
  const L = r.lado, h = r.tablero.indexOf(0);
  if (Math.abs(Math.floor(h / L) - Math.floor(pos / L)) + Math.abs((h % L) - (pos % L)) !== 1) return;
  [r.tablero[h], r.tablero[pos]] = [r.tablero[pos]!, r.tablero[h]!];
  r.movimientos.push(pos);
  const listo = r.tablero.every((v, k) => v === (k === r.tablero.length - 1 ? 0 : k + 1));
  dibujarRompecabezas();
  if (listo) void enviarRc();
}

async function enviarRc(): Promise<void> {
  const r = rc;
  if (!r) return;
  r.enviando = true;
  try {
    r.fin = await api<{ movimientos: number; aciertos: number }>("juegos/rompecabezas/resolver", { id: r.id, movimientos: r.movimientos });
    if (rc === r) dibujarRompecabezas();
  } catch (e) {
    aviso((e as Error).message);
  } finally {
    r.enviando = false;
  }
}

// 🟡 Conecta 4

interface EstadoC4 {
  id: string;
  nivel: string;
  rival: string;
  tablero: number[];
  ultima: number | null;
  ocupado: boolean;
  fin: { resultado: "gana" | "pierde" | "empate"; linea: number[] | null; aciertos: number } | null;
}
let c4: EstadoC4 | null = null;
const RIVALES_C4: Record<string, { nombre: string; frase: string }> = {
  teto: { nombre: "Teto", frase: "¡Mis fichas son baguettes redondas!" },
  miku: { nombre: "Miku", frase: "¡Cuatro en línea, como un acorde!" },
  luka: { nombre: "Luka", frase: "Piensa bien dónde la dejas caer." },
};
const NIVELES_C4 = [
  { id: "facil", nombre: "🟢 Teto · fácil" },
  { id: "media", nombre: "🟡 Miku · media" },
  { id: "dificil", nombre: "🔴 Luka · difícil" },
];

async function abrirConecta4(nivel = localStorage.getItem("c4-nivel") ?? "facil"): Promise<void> {
  cargandoApp("conecta4", "Conecta 4", "Cuatro en línea contra un Vocaloid", "#5B8DEF", "Preparando el tablero…");
  try {
    const r = await api<{ id: string; tablero: number[]; rival: string; ia: number | null }>("juegos/conecta4/nuevo", { nivel });
    localStorage.setItem("c4-nivel", nivel);
    c4 = { id: r.id, nivel, rival: r.rival, tablero: r.tablero, ultima: r.ia === null ? null : r.tablero.findIndex((v, k) => v === 2 && k % 7 === r.ia), ocupado: false, fin: null };
    dibujarConecta4(r.ia === null ? "Empiezas tú (fichas amarillas)." : `${RIVALES_C4[r.rival]?.nombre ?? r.rival} empezó. Te toca (fichas amarillas).`);
  } catch (e) {
    if (pantalla === "conecta4") error((e as Error).message);
  }
}

function dibujarConecta4(nota = ""): void {
  const g = c4;
  if (pantalla !== "conecta4" || !g) return;
  const linea = new Set(g.fin?.linea ?? []);
  const riv = RIVALES_C4[g.rival] ?? { nombre: g.rival, frase: "" };
  const celdas = g.tablero.map((v, k) => `<div class="c4celda${v === 1 ? " papu" : v === 2 ? " rival" : ""}${linea.has(k) ? " linea" : ""}${g.ultima === k ? " ultima" : ""}"></div>`).join("");
  const cols = Array.from({ length: 7 }, (_, c) => `<button class="c4col" data-col="${c}" ${g.fin || g.ocupado || g.tablero[c] ? "disabled" : ""} aria-label="Columna ${c + 1}"></button>`).join("");
  const res = g.fin ? (g.fin.resultado === "gana" ? `¡Le ganaste a ${riv.nombre}! 🎉` : g.fin.resultado === "pierde" ? `${riv.nombre} ganó esta vez. 😅` : "¡Empate! 🤝") : "";
  const pie = g.fin
    ? `<div class="resultado"><h2>${res}</h2><div class="nota">${premioTexto(g.fin.aciertos)}</div><button class="boton" id="otra">Otra partida</button></div>`
    : `<p class="nota" style="margin:10px 16px 0">${esc(nota || `${riv.nombre}: «${riv.frase}»`)}</p>`;
  app.innerHTML = `${cabeza("Conecta 4", `Contra ${riv.nombre}`, "#5B8DEF")}
    ${chipsNivel(NIVELES_C4, g.nivel)}
    <div class="c4tablero"><div class="c4celdas">${celdas}</div><div class="c4cols">${cols}</div></div>${pie}`;
  alVolver();
  for (const c of app.querySelectorAll<HTMLButtonElement>("[data-nivel]")) c.onclick = () => void abrirConecta4(c.dataset.nivel!);
  app.querySelector("#otra")?.addEventListener("click", () => void abrirConecta4(g.nivel));
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-col]")) b.onclick = () => void jugarC4(Number(b.dataset.col));
}

async function jugarC4(col: number): Promise<void> {
  const g = c4;
  if (!g || g.ocupado || g.fin) return;
  g.ocupado = true;
  // Se ve su ficha al tiro; la del Vocaloid llega con la respuesta.
  for (let f = 5; f >= 0; f--)
    if (!g.tablero[f * 7 + col]) {
      g.tablero[f * 7 + col] = 1;
      g.ultima = f * 7 + col;
      break;
    }
  dibujarConecta4(`${RIVALES_C4[g.rival]?.nombre ?? "El Vocaloid"} está pensando…`);
  try {
    const r = await api<{ tablero: number[]; ia: number | null; fin?: EstadoC4["fin"] }>("juegos/conecta4/jugar", { id: g.id, col });
    if (c4 !== g) return;
    const antes = g.tablero;
    g.tablero = r.tablero;
    g.ultima = r.ia === null ? g.ultima : r.tablero.findIndex((v, k) => v === 2 && k % 7 === r.ia && !antes[k]);
    g.fin = r.fin ?? null;
    g.ocupado = false;
    dibujarConecta4("Te toca.");
  } catch (e) {
    g.ocupado = false;
    aviso((e as Error).message);
    void abrirConecta4(g.nivel);
  }
}

// ───────────────────────── 🏅 Logros (28 nov. 2026) ─────────────────────────

interface LogroC {
  id: string;
  categoria: string;
  nivel: "bronce" | "plata" | "oro";
  emoji: string;
  nombre: string;
  descripcion: string;
  secreto: boolean;
  valor: number;
  meta: number;
  at: number | null;
  pct: number;
}
interface EstadoLogros {
  premios: Record<string, number>;
  categorias: { id: string; nombre: string; emoji: string }[];
  logros: LogroC[];
}
let logrosEstado: EstadoLogros | null = null;
let logrosFiltro = "todo";
const MEDALLA_C: Record<LogroC["nivel"], { e: string; color: string }> = {
  bronce: { e: "🥉", color: "#C98B55" },
  plata: { e: "🥈", color: "#AEB6C4" },
  oro: { e: "🥇", color: "#F2C230" },
};

async function abrirLogros(): Promise<void> {
  cargandoApp("logros", "Logros", "Tus medallas y lo que te falta", "#F2C230");
  try {
    logrosEstado = await pedir<EstadoLogros>("logros", "estado");
    dibujarLogros();
  } catch (e) {
    if (pantalla === "logros") error((e as Error).message);
  }
}

function dibujarLogros(): void {
  const st = logrosEstado;
  if (pantalla !== "logros" || !st) return;
  const hechos = st.logros.filter((l) => l.at !== null);
  const por = (n: LogroC["nivel"]) => hechos.filter((l) => l.nivel === n).length;
  const filtros = [{ id: "todo", nombre: "Todos" }, { id: "hechos", nombre: "✅ Conseguidos" }, ...st.categorias.map((c) => ({ id: c.id, nombre: `${c.emoji} ${c.nombre}` }))];
  const lista = st.logros
    .filter((l) => logrosFiltro === "todo" || (logrosFiltro === "hechos" ? l.at !== null : l.categoria === logrosFiltro))
    // Los conseguidos al final dentro de cada filtro, salvo en «Conseguidos»; los que faltan, los más cerca primero.
    .sort((a, b) => Number(a.at !== null) - Number(b.at !== null) || (b.meta ? b.valor / b.meta : 0) - (a.meta ? a.valor / a.meta : 0));
  const tarjeta = (l: LogroC) => {
    const m = MEDALLA_C[l.nivel];
    const hecho = l.at !== null;
    const frac = hecho ? 1 : l.meta ? Math.min(1, l.valor / l.meta) : 0;
    const avance = hecho
      ? `<span class="lhecho">✅ ${new Date(l.at!).toLocaleDateString("es-MX", { day: "numeric", month: "short" })} · +${fmt(st.premios[l.nivel] ?? 0)} Shaulitas</span>`
      : l.meta
        ? `<div class="barrita"><div style="width:${Math.round(frac * 100)}%;background:${m.color}"></div></div><span class="lnum">${fmt(l.valor)} / ${fmt(l.meta)}</span>`
        : `<span class="lnum">🔒 ${fmt(st.premios[l.nivel] ?? 0)} Shaulitas al descubrirlo</span>`;
    return `<div class="logro${hecho ? " hecho" : ""}">
      <div class="lmedalla" style="background:${m.color}">${esc(l.emoji)}<i>${m.e}</i></div>
      <div class="lcuerpo"><b>${esc(l.nombre)}</b><small>${esc(l.descripcion)}</small>${avance}</div>
      <div class="lpct">${l.pct < 1 ? "<1" : fmt(Math.round(l.pct))} %<small>de Papus</small></div></div>`;
  };
  app.innerHTML = `${cabeza("Logros", "Tus medallas y lo que te falta", "#F2C230")}
    <div class="lresumen"><div><b>${hechos.length}</b><small>de ${st.logros.length}</small></div><div><b>🥉 ${por("bronce")}</b></div><div><b>🥈 ${por("plata")}</b></div><div><b>🥇 ${por("oro")}</b></div></div>
    <p class="nota" style="margin:8px 16px 0">Premios: 🥉 ${fmt(st.premios.bronce ?? 0)} · 🥈 ${fmt(st.premios.plata ?? 0)} · 🥇 ${fmt(st.premios.oro ?? 0)} Shaulitas. Neru los revisa cada 10 minutos.</p>
    <div class="chips envolver">${filtros.map((f) => `<button data-f="${f.id}" class="${f.id === logrosFiltro ? "activo" : ""}">${esc(f.nombre)}</button>`).join("")}</div>
    <div class="logros">${lista.length ? lista.map(tarjeta).join("") : `<p class="nota">Todavía no tienes logros aquí. ¡A jugar!</p>`}</div>`;
  alVolver();
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-f]")) b.onclick = () => ((logrosFiltro = b.dataset.f!), dibujarLogros());
}

// 🧩 Rompecabezas de arrastrar (28 nov. 2026): las piezas (con pestañas) empiezan amontonadas abajo, encimadas como
// un montón real y sin tener que bajar la pantalla. Se arrastran y quedan donde se sueltan (también sobre el tablero);
// si se sueltan cerca de su lugar, encajan y quedan fijas (GyroP). Al terminar se manda el orden en que encajaron y el
// servidor lo revisa (y el tiempo mínimo) antes de dar la XP.

interface EstadoArmar {
  id: string;
  nivel: string;
  lado: number;
  imagen: string;
  semilla: number;
  /** Pestañas: +1 sale, −1 entra. h[f][c] = borde entre la fila f y f+1; v[f][c] = entre la columna c y c+1. */
  h: number[][];
  v: number[][];
  /** Dónde está cada pieza suelta (esquina de su caja, en px de la mesa); se reparte al dibujar la primera vez. */
  pos: Map<number, { x: number; y: number }>;
  /** Orden de apilado (la última, encima). */
  orden: number[];
  puestas: Set<number>;
  jugadas: { p: number; c: number }[];
  enviando: boolean;
  fin: { errores: number; aciertos: number } | null;
}
let armar: EstadoArmar | null = null;
const NIVELES_ARMAR = [
  { id: "facil", nombre: "🟢 16 piezas" },
  { id: "media", nombre: "🟡 36" },
  { id: "dificil", nombre: "🟠 49" },
  { id: "experto", nombre: "🔴 64" },
];

/** Azar con semilla (las pestañas salen iguales si se vuelve a dibujar). */
function azarSemilla(semilla: number): () => number {
  let s = semilla >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 2 ** 32;
  };
}

async function abrirArmar(nivel = localStorage.getItem("armar-nivel") ?? "facil"): Promise<void> {
  cargandoApp("armar", "Rompecabezas", "Arrastra cada pieza a su lugar", "#9B6CFF", "Neru está cortando las piezas…");
  try {
    const r = await api<{ id: string; lado: number; imagen: string; semilla: number }>("juegos/armar/nuevo", { nivel });
    localStorage.setItem("armar-nivel", nivel);
    const rnd = azarSemilla(r.semilla);
    const L = r.lado;
    const signo = () => (rnd() < 0.5 ? 1 : -1);
    const h = Array.from({ length: L - 1 }, () => Array.from({ length: L }, signo));
    const v = Array.from({ length: L }, () => Array.from({ length: L - 1 }, signo));
    const orden = Array.from({ length: L * L }, (_, k) => k);
    for (let i = orden.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [orden[i], orden[j]] = [orden[j]!, orden[i]!];
    }
    armar = { id: r.id, nivel, lado: L, imagen: r.imagen, semilla: r.semilla, h, v, pos: new Map(), orden, puestas: new Set(), jugadas: [], enviando: false, fin: null };
    dibujarArmar();
  } catch (e) {
    if (pantalla === "armar") error((e as Error).message);
  }
}

/** Contorno de una pieza (casilla de lado S con margen m para las pestañas), recorrido en el sentido del reloj. */
function contornoPieza(a: EstadoArmar, k: number, S: number, m: number): string {
  const L = a.lado, f = Math.floor(k / L), c = k % L;
  const arriba = f > 0 ? -a.h[f - 1]![c]! : 0;
  const derecha = c < L - 1 ? a.v[f]![c]! : 0;
  const abajo = f < L - 1 ? a.h[f]![c]! : 0;
  const izquierda = c > 0 ? -a.v[f]![c - 1]! : 0;
  const t = 0.22; // alto de la pestaña (proporción del lado)
  let d = `M ${m} ${m}`;
  const borde = (x0: number, y0: number, x1: number, y1: number, s: number) => {
    if (!s) return ` L ${x1} ${y1}`;
    const dx = (x1 - x0) / S, dy = (y1 - y0) / S;
    const nx = dy * s, ny = -dx * s;
    const P = (u: number, w: number) => `${(x0 + dx * u * S + nx * w * t * S).toFixed(2)} ${(y0 + dy * u * S + ny * w * t * S).toFixed(2)}`;
    return ` L ${P(0.38, 0)} C ${P(0.42, 0)} ${P(0.42, 0.35)} ${P(0.36, 0.55)} C ${P(0.3, 0.95)} ${P(0.45, 1.15)} ${P(0.5, 1.15)} C ${P(0.55, 1.15)} ${P(0.7, 0.95)} ${P(0.64, 0.55)} C ${P(0.58, 0.35)} ${P(0.58, 0)} ${P(0.62, 0)} L ${x1} ${y1}`;
  };
  d += borde(m, m, m + S, m, arriba);
  d += borde(m + S, m, m + S, m + S, derecha);
  d += borde(m + S, m + S, m, m + S, abajo);
  d += borde(m, m + S, m, m, izquierda);
  return `${d} Z`;
}

/** La pieza como SVG: la imagen entera recortada con su contorno. */
function piezaSvg(a: EstadoArmar, k: number, S: number): string {
  const m = S * 0.3, L = a.lado, f = Math.floor(k / L), c = k % L, T = S + 2 * m;
  const d = contornoPieza(a, k, S, m);
  const idc = `pz${a.id}-${k}`;
  return `<svg class="apieza-svg" width="${T}" height="${T}" viewBox="0 0 ${T} ${T}"><defs><clipPath id="${idc}"><path d="${d}"/></clipPath></defs>
    <image href="${esc(a.imagen)}" x="${m - c * S}" y="${m - f * S}" width="${L * S}" height="${L * S}" clip-path="url(#${idc})" preserveAspectRatio="none"/>
    <path d="${d}" fill="none" stroke="rgba(0,0,0,.55)" stroke-width="1.5"/><path d="${d}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width=".8"/></svg>`;
}

/** Medidas de la mesa: el tablero arriba al centro y el montón debajo, hasta el borde de la pantalla. */
function medidasArmar(a: EstadoArmar, mesaTop: number): { M: number; H: number; W: number; S: number; m: number; bx: number; pila: number } {
  const M = Math.min(app.clientWidth || window.innerWidth, 460) - 16;
  const W = Math.min(M - 24, 380);
  const S = W / a.lado, m = S * 0.3;
  const T = S + 2 * m;
  // Hasta el borde de abajo, sin meterse bajo el botón «Inicio» (fijo, ~80 px).
  const H = Math.max(W + T * 2.2, window.innerHeight - mesaTop - 92);
  return { M, H, W, S, m, bx: (M - W) / 2, pila: W + 14 };
}

function dibujarArmar(): void {
  const a = armar;
  if (pantalla !== "armar" || !a) return;
  const L = a.lado;
  const pie = a.fin
    ? `<div class="resultado"><h2>¡Rompecabezas armado! 🧩</h2><div class="nota">${premioTexto(a.fin.aciertos)}</div><button class="boton" id="otra">Otro rompecabezas</button></div>`
    : "";
  app.innerHTML = `${cabeza("Rompecabezas", "Arrastra cada pieza a su lugar", "#9B6CFF")}
    ${chipsNivel(NIVELES_ARMAR, a.nivel)}
    <div class="tbarra"><span>Puestas <b id="apuestas">${a.puestas.size}/${L * L}</b></span><button class="aver" id="ver">👁️ Ver imagen</button></div>
    <div class="amesa" id="amesa"></div>${pie}`;
  alVolver();
  for (const c of app.querySelectorAll<HTMLButtonElement>("[data-nivel]")) c.onclick = () => void abrirArmar(c.dataset.nivel!);
  app.querySelector("#otra")?.addEventListener("click", () => void abrirArmar(a.nivel));
  const mesa = document.getElementById("amesa")!;
  const { M, H, W, S, m, bx, pila } = medidasArmar(a, mesa.getBoundingClientRect().top + window.scrollY);
  const T = S + 2 * m;
  mesa.style.width = `${M}px`;
  mesa.style.height = `${a.fin ? W + 8 : H}px`;
  // Primera vez: las piezas se desparraman encimadas en la zona de abajo (con semilla: igual si se redibuja).
  if (!a.pos.size) {
    const rnd = azarSemilla(a.semilla ^ 0x5bd1e995);
    for (const k of a.orden) a.pos.set(k, { x: rnd() * Math.max(1, M - T), y: pila + rnd() * Math.max(1, H - pila - T) });
  }
  mesa.innerHTML = `<div class="atablero" style="left:${bx}px;width:${W}px;height:${W}px;--celda:${S}px"><img class="afantasma" src="${esc(a.imagen)}" alt="" /></div>`;
  const fantasma = mesa.querySelector<HTMLElement>(".afantasma");
  const ver = app.querySelector<HTMLButtonElement>("#ver");
  if (ver && fantasma) {
    const mostrar = (on: boolean) => fantasma.classList.toggle("visible", on);
    ver.onpointerdown = () => mostrar(true);
    ver.onpointerup = ver.onpointerleave = () => mostrar(false);
  }
  const lugar = (k: number) => ({ x: bx + (k % L) * S - m, y: Math.floor(k / L) * S - m });
  for (const k of a.orden) {
    const el = document.createElement("div");
    const fija = a.puestas.has(k);
    const p = fija ? lugar(k) : a.pos.get(k)!;
    el.className = `apieza${fija ? " puesta" : ""}`;
    el.style.left = `${p.x}px`;
    el.style.top = `${p.y}px`;
    el.style.zIndex = fija ? "1" : String(10 + a.orden.indexOf(k));
    el.innerHTML = piezaSvg(a, k, S);
    mesa.append(el);
    if (!fija && !a.fin) moverPiezaArmar(el, k, { M, H, S, m, T, lugar });
  }
}

/** Arrastrar una pieza por la mesa: queda donde se suelta; cerca de su lugar, encaja y no se mueve más. */
function moverPiezaArmar(el: HTMLElement, k: number, g: { M: number; H: number; S: number; m: number; T: number; lugar: (k: number) => { x: number; y: number } }): void {
  el.onpointerdown = (ev) => {
    const a = armar;
    if (!a || a.fin || a.enviando || a.puestas.has(k)) return;
    ev.preventDefault();
    try {
      el.setPointerCapture(ev.pointerId);
    } catch {
      /* sin captura igual se arrastra mientras el dedo siga sobre la pieza */
    }
    // Arriba del montón.
    a.orden = [...a.orden.filter((x) => x !== k), k];
    el.style.zIndex = String(10 + a.orden.length);
    el.classList.add("agarrada");
    const p0 = a.pos.get(k)!;
    const dx = ev.clientX - p0.x, dy = ev.clientY - p0.y;
    const alMover = (e: PointerEvent) => {
      const x = Math.min(g.M - g.T * 0.5, Math.max(-g.T * 0.5, e.clientX - dx));
      const y = Math.min(g.H - g.T * 0.5, Math.max(-g.T * 0.3, e.clientY - dy));
      a.pos.set(k, { x, y });
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    };
    const alSoltar = () => {
      el.removeEventListener("pointermove", alMover);
      el.removeEventListener("pointerup", alSoltar);
      el.removeEventListener("pointercancel", alSoltar);
      el.classList.remove("agarrada");
      const p = a.pos.get(k)!, ok = g.lugar(k);
      // Encaja si quedó a menos de un tercio de casilla de su lugar.
      if (Math.hypot(p.x - ok.x, p.y - ok.y) < g.S * 0.34) {
        a.puestas.add(k);
        a.jugadas.push({ p: k, c: k });
        el.style.left = `${ok.x}px`;
        el.style.top = `${ok.y}px`;
        el.style.zIndex = "1";
        el.classList.add("puesta", "encaja");
        el.onpointerdown = null;
        const cuenta = document.getElementById("apuestas");
        if (cuenta) cuenta.textContent = `${a.puestas.size}/${a.lado * a.lado}`;
        if (a.puestas.size === a.lado * a.lado) void terminarArmar();
      }
    };
    el.addEventListener("pointermove", alMover);
    el.addEventListener("pointerup", alSoltar);
    el.addEventListener("pointercancel", alSoltar);
  };
}

async function terminarArmar(): Promise<void> {
  const a = armar;
  if (!a) return;
  a.enviando = true;
  try {
    a.fin = await api<{ errores: number; aciertos: number }>("juegos/armar/resolver", { id: a.id, jugadas: a.jugadas });
    if (armar === a) dibujarArmar();
  } catch (e) {
    aviso((e as Error).message);
  } finally {
    a.enviando = false;
  }
}

async function abrirRuleta(nota = ""): Promise<void> {
  cargandoApp("ruleta", "Ruleta", "Una tirada por cada misión cumplida", "#FFCB45");
  try {
    dibujarRuleta(await pedir<EstadoRuleta>("ruleta", "estado"), nota);
  } catch (e) {
    if (pantalla === "ruleta") error((e as Error).message);
  }
}

function ruedaHtml(premios: EstadoRuleta["premios"]): string {
  const n = premios.length || 1;
  const conic = premios.map((p, k) => `${p.color} ${(k * 360) / n}deg ${((k + 1) * 360) / n}deg`).join(", ");
  const iconos = premios.map((p, k) => `<span style="transform:rotate(${(k + 0.5) * (360 / n)}deg) translateY(-104px) rotate(${-(k + 0.5) * (360 / n)}deg)">${esc(p.icono)}</span>`).join("");
  return `<div class="rueda-caja"><i class="puntero"></i><div class="rueda" id="rueda" style="background:conic-gradient(${conic});transform:rotate(${giroRuleta}deg)">${iconos}</div></div>`;
}

/** Gira la rueda hasta dejar la casilla `indice` bajo el puntero (arriba). */
function girarHasta(indice: number, n: number): Promise<void> {
  const el = document.getElementById("rueda");
  if (!el) return Promise.resolve();
  const centro = (indice + 0.5) * (360 / n);
  const destino = giroRuleta - (giroRuleta % 360) + 360 * 5 + (360 - centro);
  giroRuleta = destino;
  el.style.transition = "transform 3.2s cubic-bezier(.17,.67,.2,1)";
  el.style.transform = `rotate(${destino}deg)`;
  return new Promise((r) => setTimeout(r, 3300));
}

function dibujarRuleta(st: EstadoRuleta, nota = "", eleccion: EleccionRuleta | null = st.pendiente): void {
  if (pantalla !== "ruleta") return;
  const n = st.premios.length;
  app.innerHTML = `${cabeza("Ruleta", "Una tirada por cada misión cumplida", "#FFCB45")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}
    ${ruedaHtml(st.premios)}
    ${
      eleccion
        ? `<div class="resultado"><h2>Te salió: ${esc(eleccion.premio)}</h2><pre>🐟 ${eleccion.puedeOtra ? (eleccion.gastaAtun ? `Descartarlo gasta 1 uso del Atún de Luka (te quedan ${st.atun}).` : `Te quedan ${eleccion.girosExtra} giros extra en este giro.`) : "Ya no puedes descartarlo: este premio es el tuyo."}</pre>
          <div class="acciones" style="position:static;padding:0"><button class="boton suave" id="otra" ${eleccion.puedeOtra ? "" : "disabled"}>Descartar y girar</button><button class="boton" id="quedar">Me lo quedo</button></div></div>`
        : `<div class="acciones" style="grid-template-columns:1fr;position:static"><button class="boton" id="girar" ${st.quedan > 0 && !st.bloqueada ? "" : "disabled"}>${st.bloqueada ? "Hoy no puedes girar" : st.quedan > 0 ? `Girar (${st.quedan})` : "Sin tiradas"}</button></div>`
    }
    <div class="seccion">Misiones de hoy</div>
    <div class="misiones">${st.misiones.map((m) => `<div class="${m.hecha ? "hecha" : ""}"><span>${m.hecha ? "✅" : "⬜"} ${esc(m.nombre)}</span><small>${esc(m.avance)}</small></div>`).join("")}</div>
    ${st.regaladas ? `<div class="nota">🍊 Te regalaron ${st.regaladas} ${st.regaladas === 1 ? "tirada" : "tiradas"} hoy.</div>` : ""}${st.atun ? `<div class="nota">🐟 Atún de Luka: ${st.atun} usos (verás el premio antes de quedártelo).</div>` : ""}`;
  alVolver();
  const accion = async (a: string) => {
    for (const b of app.querySelectorAll<HTMLButtonElement>(".boton")) b.disabled = true;
    try {
      const r = await pedir<{ eleccion?: EleccionRuleta; resultado?: { indice: number; premio: string; texto: string; canal: string | null }; estado: EstadoRuleta }>("ruleta", "girar", { accion: a });
      const indice = r.eleccion?.indice ?? r.resultado?.indice ?? 0;
      if (a !== "quedar") await girarHasta(indice, n);
      if (r.eleccion) return dibujarRuleta(r.estado, "", r.eleccion);
      dibujarRuleta(r.estado, `¡${r.resultado!.premio}! ${r.resultado!.texto}.${r.resultado!.canal ? ` Teto lo publica en #${r.resultado!.canal}.` : ""}`, null);
    } catch (e) {
      aviso((e as Error).message);
      void abrirRuleta();
    }
  };
  for (const [id, a, texto] of [["#girar", "girar", "Girando…"], ["#quedar", "quedar", "Un momento…"], ["#otra", "otra", "Girando…"]] as const) {
    const b = app.querySelector<HTMLButtonElement>(id);
    if (b) b.onclick = () => (ocupado(b, texto), void accion(a));
  }
}

// ───────────────────────── Tienda ─────────────────────────

interface ObjetoTienda {
  id: string;
  nombre: string;
  tipo: string;
  rareza: string;
  precio: number;
  tiene: boolean;
}
interface EstadoTienda {
  monedas: number;
  ecos: number;
  descuento: number;
  temporada: string;
  vitrina: { cambia: string; objetos: ObjetoTienda[] } | null;
  sobres: {
    gratis: number;
    gratisRaro: number;
    gratisLeg: number;
    pago: { tipo: string; nombre: string; precio: number }[];
    tematico: { precio: number; ecos: number; temas: { id: string; nombre: string; emoji: string; faltan: number }[] } | null;
    regalados: { id: number; nombre: string }[];
    membresia: number;
  };
}
interface SobreAbierto {
  titulo: string;
  objetos: { id: string; nombre: string; tipo: string; rareza: string; nuevo: boolean; ecos: number }[];
  helado: number;
}
let pestanaTienda: "vitrina" | "sobres" = "vitrina";

async function abrirTienda(nota = ""): Promise<void> {
  cargandoApp("tienda", "Tienda", "Shaulitas para tu tarjeta", "#FF8FB6");
  try {
    dibujarTienda(await pedir<EstadoTienda>("tienda", "estado"), nota);
  } catch (e) {
    if (pantalla === "tienda") error((e as Error).message);
  }
}

function dibujarTienda(st: EstadoTienda, nota = "", abierto: SobreAbierto | null = null): void {
  if (pantalla !== "tienda") return;
  if (inicio) inicio.perfil.shaulitas = st.monedas;
  const tabs = `<div class="segmento"><button data-tab="vitrina" class="${pestanaTienda === "vitrina" ? "activo" : ""}">Tienda de la semana</button><button data-tab="sobres" class="${pestanaTienda === "sobres" ? "activo" : ""}">Sobres</button></div>`;
  let cuerpo = "";
  if (abierto) {
    cuerpo = `<div class="resultado"><h2>${esc(abierto.titulo)}</h2>${abierto.helado ? `<div class="nota" style="text-align:left">🍦 El Helado de Kaito le puso ${abierto.helado} más.</div>` : ""}</div>
      <div class="minis">${abierto.objetos.map((o) => `<div class="mini-ver ${o.nuevo ? "nuevo" : ""}"><img src="api/mini/${esc(o.id)}" alt="" /><span>${esc(o.nombre)}</span><small>${o.nuevo ? "¡Nuevo!" : `Repetido · +${o.ecos} Ecos`}</small></div>`).join("")}</div>
      <div class="acciones"><button class="boton suave" id="otro">Abrir otro</button><button class="boton" id="a-tarjeta">Ponérmelo</button></div>`;
  } else if (pestanaTienda === "vitrina") {
    cuerpo = st.vitrina
      ? `<div class="nota" style="margin-top:6px">Cambia ${esc(st.vitrina.cambia)}${st.descuento ? ` · tu membresía: ${st.descuento} % de descuento` : ""}</div>
         <div class="minis">${st.vitrina.objetos
           .map((o) => `<div class="mini-ver"><img src="api/mini/${esc(o.id)}" alt="" /><span>${esc(o.nombre)}</span><small>${esc(o.rareza)} · ${esc(o.tipo)}</small><button class="boton chico" data-comprar="${esc(o.id)}" ${o.tiene || o.precio > st.monedas ? "disabled" : ""}>${o.tiene ? "Ya lo tienes" : `${fmtN(o.precio)}`}</button></div>`)
           .join("")}</div>`
      : `<div class="resultado"><pre>No hay vitrina abierta ahora: la temporada aún no empieza o ya terminó.</pre></div>`;
  } else {
    const s = st.sobres;
    const gratis = [
      s.gratis ? `<button class="boton" data-sobre="gratis:comun">Abrir común regalado (${s.gratis})</button>` : "",
      s.gratisRaro ? `<button class="boton" data-sobre="gratis:raro">Abrir raro regalado (${s.gratisRaro})</button>` : "",
      s.gratisLeg ? `<button class="boton" data-sobre="gratis:legendario">Abrir legendario regalado (${s.gratisLeg})</button>` : "",
      ...s.regalados.map((r) => `<button class="boton" data-sobre="tabrir:${r.id}">Abrir sobre de ${esc(r.nombre)} (regalo)</button>`),
    ].join("");
    cuerpo = `<div class="pila">${gratis || `<div class="nota">No tienes sobres regalados. Salen en la ruleta, las misiones del día, la trivia y cada lunes.</div>`}
      <div class="seccion" style="margin:10px 4px 2px">Comprar con Shaulitas</div>
      ${s.pago.map((p) => `<button class="boton suave" data-sobre="pago:${p.tipo}" ${p.precio > st.monedas ? "disabled" : ""}>${esc(p.nombre)} · ${fmtN(p.precio)}</button>`).join("")}
      ${
        s.tematico
          ? `<div class="seccion" style="margin:10px 4px 2px">Sobre temático (${fmtN(s.tematico.precio)} o un común regalado + ${fmtN(s.tematico.ecos)} Ecos)</div>
             <select id="tema">${s.tematico.temas.map((t) => `<option value="${esc(t.id)}">${t.emoji} ${esc(t.nombre)} · te faltan ${t.faltan}</option>`).join("")}</select>
             <div class="acciones" style="position:static;padding:0"><button class="boton suave" id="tpago" ${s.tematico.precio > st.monedas ? "disabled" : ""}>Comprar</button><button class="boton suave" id="tregalo" ${s.gratis < 1 || st.ecos < s.tematico.ecos ? "disabled" : ""}>Común + Ecos</button></div>`
          : ""
      }
      ${s.membresia ? `<div class="nota">Tienes ${s.membresia} sobre(s) de membresía: esos se eligen en /tienda → Mi membresía.</div>` : ""}</div>`;
  }
  app.innerHTML = `${cabeza("Tienda", `${fmtN(st.monedas)} Shaulitas · ${fmtN(st.ecos)} Ecos`, "#FF8FB6")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}${abierto ? "" : tabs}${cuerpo}`;
  alVolver();
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-tab]")) b.onclick = () => ((pestanaTienda = b.dataset.tab as typeof pestanaTienda), dibujarTienda(st));
  app.querySelector("#otro")?.addEventListener("click", () => ((pestanaTienda = "sobres"), dibujarTienda(st)));
  app.querySelector("#a-tarjeta")?.addEventListener("click", () => void abrirTarjeta());
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-comprar]")) {
    dobleToque(b, async () => {
      try {
        const r = await pedir<{ mensaje: string; estado: EstadoTienda }>("tienda", "comprar", { id: b.dataset.comprar });
        dibujarTienda(r.estado, r.mensaje);
      } catch (e) {
        aviso((e as Error).message);
        void abrirTienda();
      }
    }, "¿Comprar?");
  }
  const abrir = async (modo: string, arg: string) => {
    for (const x of app.querySelectorAll<HTMLButtonElement>(".boton")) x.disabled = true;
    try {
      const r = await pedir<{ abierto: SobreAbierto; estado: EstadoTienda }>("tienda", "sobre", { modo, arg });
      dibujarTienda(r.estado, "", r.abierto);
    } catch (e) {
      aviso((e as Error).message);
      void abrirTienda();
    }
  };
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-sobre]")) {
    const [modo, arg] = b.dataset.sobre!.split(":") as [string, string];
    if (modo === "pago") dobleToque(b, () => void abrir(modo, arg), "¿Comprar el sobre?");
    else b.onclick = () => (ocupado(b, "Abriendo…"), void abrir(modo, arg));
  }
  const tema = () => app.querySelector<HTMLSelectElement>("#tema")?.value ?? "";
  const tp = app.querySelector<HTMLButtonElement>("#tpago");
  if (tp) dobleToque(tp, () => void abrir("tpago", tema()), "¿Comprar?");
  const tr = app.querySelector<HTMLButtonElement>("#tregalo");
  if (tr) dobleToque(tr, () => void abrir("tregalo", tema()), "¿Seguro?");
}

// ───────────────────────── Comercio ─────────────────────────

interface Paquete {
  monedas: number;
  xp: number;
  niveles: number;
  cuota: number;
  sobres: { comun: number; raro: number; legendario: number };
  objetos: string[];
  consumibles: Record<string, number>;
}
interface InventarioC {
  monedas: number;
  xp: number;
  niveles: number;
  sobres: { comun: number; raro: number; legendario: number };
  objetos: { id: string; nombre: string; tipo: string; rareza: string }[];
  consumibles: { id: string; nombre: string; emoji: string; usos: number }[];
}
interface OfertaC {
  id: number;
  de: { id: string; nombre: string | null };
  para: { id: string; nombre: string | null } | null;
  padre: number | null;
  da: string[];
  pide: string[];
  daPaquete: Paquete;
  pidePaquete: Paquete;
  vence: number;
  mia: boolean;
}
interface EstadoComercio {
  activo: boolean;
  puede: string | null;
  maxAbiertas: number;
  mias: OfertaC[];
  paraMi: OfertaC[];
  abiertas: OfertaC[];
  inventario: InventarioC;
}
interface Borrador {
  para: { id: string; nombre: string } | null;
  padre: number | null;
  da: Paquete;
  pide: Paquete;
  lado: "da" | "pide";
  suyo: InventarioC | null;
}
const paqueteVacio = (): Paquete => ({ monedas: 0, xp: 0, niveles: 0, cuota: 0, sobres: { comun: 0, raro: 0, legendario: 0 }, objetos: [], consumibles: {} });
let comercioEstado: EstadoComercio | null = null;
let borrador: Borrador | null = null;

async function abrirComercio(nota = ""): Promise<void> {
  cargandoApp("comercio", "Comercio", "Intercambios entre Papus", "#FFA94D");
  try {
    comercioEstado = await pedir<EstadoComercio>("comercio", "estado");
    borrador = null;
    dibujarOfertas(nota);
  } catch (e) {
    if (pantalla === "comercio") error((e as Error).message);
  }
}

function tarjetaOferta(o: OfertaC, tipo: "paraMi" | "abierta" | "mia"): string {
  const quien = o.mia ? (o.para ? `Para ${esc(o.para.nombre ?? "un Papu")}` : "🌐 Abierta") : `De ${esc(o.de.nombre ?? "un Papu")}`;
  const botones =
    tipo === "mia"
      ? `<button class="boton suave chico" data-ret="${o.id}">Retirar</button>`
      : `<button class="boton chico" data-acc="${o.id}">Aceptar</button><button class="boton suave chico" data-con="${o.id}">Contraoferta</button>${tipo === "paraMi" ? `<button class="boton suave chico" data-rec="${o.id}">Rechazar</button>` : ""}`;
  return `<div class="carta"><div class="carta-cab"><span class="emoji">🤝</span><div><b>Oferta #${o.id}${o.padre ? ` · contraoferta a #${o.padre}` : ""}</b><small>${quien} · vence en ${enMin(o.vence)}</small></div></div>
    <div class="lados"><div><small>${o.mia ? "Entregas" : "Te da"}</small>${o.da.map((l) => `<p>${esc(l)}</p>`).join("") || "<p>—</p>"}</div><div><small>${o.mia ? "Pides" : "Te pide"}</small>${o.pide.map((l) => `<p>${esc(l)}</p>`).join("") || "<p>—</p>"}</div></div>
    <div class="botonera">${botones}</div></div>`;
}

function dibujarOfertas(nota = ""): void {
  const st = comercioEstado;
  if (pantalla !== "comercio" || !st) return;
  const seccion = (t: string, xs: OfertaC[], tipo: "paraMi" | "abierta" | "mia") => (xs.length ? `<div class="seccion">${t}</div><div class="cartas">${xs.map((o) => tarjetaOferta(o, tipo)).join("")}</div>` : "");
  app.innerHTML = `${cabeza("Comercio", "Intercambios entre Papus", "#FFA94D")}${nota ? `<div class="aviso-linea">${esc(nota)}</div>` : ""}
    ${st.puede ? `<div class="resultado"><pre>${esc(st.puede.replace(/\*\*/g, ""))}</pre></div>` : ""}
    ${seccion("Para ti", st.paraMi, "paraMi")}${seccion("Tuyas", st.mias, "mia")}${seccion("Abiertas a todos", st.abiertas, "abierta")}
    ${!st.paraMi.length && !st.mias.length && !st.abiertas.length ? `<div class="nota" style="margin-top:14px">No hay ofertas por ahora. ¡Arma la primera!</div>` : ""}
    <div class="acciones" style="grid-template-columns:1fr"><button class="boton" id="nueva" ${st.puede || !st.activo || st.mias.length >= st.maxAbiertas ? "disabled" : ""}>Nueva oferta</button></div>`;
  alVolver();
  app.querySelector("#nueva")?.addEventListener("click", () => {
    borrador = { para: null, padre: null, da: paqueteVacio(), pide: paqueteVacio(), lado: "da", suyo: null };
    dibujarBorrador();
  });
  const responder = async (id: string, accion: string) => {
    try {
      const r = await pedir<{ mensaje: string; estado: EstadoComercio }>("comercio", "responder", { id: Number(id), accion });
      comercioEstado = r.estado;
      dibujarOfertas(r.mensaje);
    } catch (e) {
      aviso((e as Error).message);
      void abrirComercio();
    }
  };
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-acc]")) dobleToque(b, () => void responder(b.dataset.acc!, "aceptar"), "¿Aceptar? No se deshace");
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-rec]")) dobleToque(b, () => void responder(b.dataset.rec!, "rechazar"));
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-ret]")) dobleToque(b, () => void responder(b.dataset.ret!, "retirar"));
  for (const b of app.querySelectorAll<HTMLButtonElement>("[data-con]")) {
    b.onclick = async () => {
      const o = [...st.paraMi, ...st.abiertas].find((x) => x.id === Number(b.dataset.con));
      if (!o) return;
      // Los lados al revés: lo que pidió es lo que tú entregarías.
      borrador = { para: { id: o.de.id, nombre: o.de.nombre ?? "un Papu" }, padre: o.id, da: structuredClone(o.pidePaquete), pide: structuredClone(o.daPaquete), lado: "da", suyo: null };
      await cargarSuyo();
      dibujarBorrador();
    };
  }
}

async function cargarSuyo(): Promise<void> {
  if (!borrador?.para) return;
  try {
    borrador.suyo = await pedir<InventarioC>("comercio", "inventario", { de: borrador.para.id });
  } catch (e) {
    aviso((e as Error).message);
  }
}

function dibujarBorrador(): void {
  const st = comercioEstado;
  const b = borrador;
  if (pantalla !== "comercio" || !st || !b) return;
  const inv = b.lado === "da" ? st.inventario : b.suyo;
  const p = b[b.lado];
  const quien = b.lado === "da" ? "Tienes" : `Tiene`;
  const paso = (clave: string, nombre: string, valor: number, max: number | null) =>
    `<div class="fila-dato"><span>${nombre}${max !== null ? `<small>${quien} ${fmtN(max)}</small>` : ""}</span><div class="paso"><button data-menos="${clave}" aria-label="Menos">−</button><input data-valor="${clave}" inputmode="numeric" value="${valor}" /><button data-mas="${clave}" aria-label="Más">+</button></div></div>`;
  const objetos = inv?.objetos.length
    ? `<div class="minis">${inv.objetos.map((o) => `<button data-obj="${esc(o.id)}" class="${p.objetos.includes(o.id) ? "puesto" : ""}"><img loading="lazy" src="api/mini/${esc(o.id)}" alt="" /><span>${esc(o.nombre)}</span></button>`).join("")}</div>`
    : `<p class="nota">${b.lado === "pide" && !b.para ? "En una oferta abierta solo se piden cantidades y sobres. Para pedir objetos, elige a un Papu." : "Sin objetos que se puedan cambiar."}</p>`;
  const consumibles = (inv?.consumibles ?? []).map((c) => paso(`c=${c.id}`, `${c.emoji} ${c.nombre}`, p.consumibles[c.id] ?? 0, c.usos)).join("");
  const resumen = (q: Paquete) => {
    const l: string[] = [];
    if (q.monedas) l.push(`${fmtN(q.monedas)} Shaulitas`);
    if (q.xp) l.push(`${fmtN(q.xp)} XP`);
    if (q.niveles) l.push(`${q.niveles} niveles`);
    if (q.cuota) l.push(`${q.cuota} mensajes de hoy`);
    for (const [t, n] of Object.entries(q.sobres)) if (n) l.push(`${n} sobre ${t}`);
    if (q.objetos.length) l.push(`${q.objetos.length} objetos`);
    for (const [, n] of Object.entries(q.consumibles)) if (n) l.push(`${n} usos de consumible`);
    return l.join(" · ") || "nada todavía";
  };
  app.innerHTML = `${cabeza(b.padre ? `Contraoferta a #${b.padre}` : "Nueva oferta", b.para ? `Para ${b.para.nombre}` : "🌐 Abierta: cualquier Papu la acepta", "#FFA94D")}
    <div class="fila-dato"><span>Para</span><div class="botonera" style="margin:0">${b.padre ? `<b>${esc(b.para?.nombre ?? "")}</b>` : `<button class="boton suave chico" id="para">${b.para ? esc(b.para.nombre) : "Elegir a un Papu"}</button>${b.para ? `<button class="boton suave chico" id="abierta">Hacerla abierta</button>` : ""}`}</div></div>
    <div class="resumen"><p><b>Entregas:</b> ${esc(resumen(b.da))}</p><p><b>Pides:</b> ${esc(resumen(b.pide))}</p></div>
    <div class="segmento"><button data-lado="da" class="${b.lado === "da" ? "activo" : ""}">Tu inventario (das)</button><button data-lado="pide" class="${b.lado === "pide" ? "activo" : ""}">${b.para ? `El de ${esc(b.para.nombre)} (pides)` : "Lo que pides"}</button></div>
    ${paso("monedas", "🪙 Shaulitas", p.monedas, inv?.monedas ?? null)}${paso("xp", "✨ XP", p.xp, inv?.xp ?? null)}${paso("niveles", "🆙 Niveles", p.niveles, inv?.niveles ?? null)}${paso("cuota", "💬 Mensajes de hoy", p.cuota, null)}
    ${paso("sobre:comun", "📦 Sobres comunes", p.sobres.comun, inv?.sobres.comun ?? null)}${paso("sobre:raro", "💜 Sobres raros", p.sobres.raro, inv?.sobres.raro ?? null)}${paso("sobre:legendario", "💛 Sobres legendarios", p.sobres.legendario, inv?.sobres.legendario ?? null)}
    ${consumibles}
    <div class="seccion">Objetos</div>${objetos}
    <div class="acciones"><button class="boton suave" id="cancelar">Cancelar</button><button class="boton" id="publicar">Publicar</button></div>`;
  alVolver();
  const leer = (clave: string): number => {
    if (clave.startsWith("sobre:")) return p.sobres[clave.slice(6) as keyof Paquete["sobres"]];
    if (clave.startsWith("c=")) return p.consumibles[clave.slice(2)] ?? 0;
    return p[clave as "monedas" | "xp" | "niveles" | "cuota"];
  };
  const poner = (clave: string, v: number) => {
    const n = Math.max(0, Math.floor(Number.isFinite(v) ? v : 0));
    if (clave.startsWith("sobre:")) p.sobres[clave.slice(6) as keyof Paquete["sobres"]] = n;
    else if (clave.startsWith("c=")) p.consumibles[clave.slice(2)] = n;
    else p[clave as "monedas" | "xp" | "niveles" | "cuota"] = n;
  };
  const salto = (clave: string) => (clave === "monedas" ? 50 : clave === "xp" ? 100 : 1);
  for (const x of app.querySelectorAll<HTMLButtonElement>("[data-menos]")) x.onclick = () => (poner(x.dataset.menos!, leer(x.dataset.menos!) - salto(x.dataset.menos!)), dibujarBorrador());
  for (const x of app.querySelectorAll<HTMLButtonElement>("[data-mas]")) x.onclick = () => (poner(x.dataset.mas!, leer(x.dataset.mas!) + salto(x.dataset.mas!)), dibujarBorrador());
  for (const x of app.querySelectorAll<HTMLInputElement>("[data-valor]")) x.onchange = () => (poner(x.dataset.valor!, Number(x.value.replace(/\D/g, ""))), dibujarBorrador());
  for (const x of app.querySelectorAll<HTMLButtonElement>("[data-obj]")) {
    x.onclick = () => {
      const id = x.dataset.obj!;
      p.objetos = p.objetos.includes(id) ? p.objetos.filter((o) => o !== id) : [...p.objetos, id];
      dibujarBorrador();
    };
  }
  for (const x of app.querySelectorAll<HTMLButtonElement>("[data-lado]")) x.onclick = () => ((b.lado = x.dataset.lado as Borrador["lado"]), dibujarBorrador());
  app.querySelector("#para")?.addEventListener("click", () =>
    elegirPapu("¿A quién se la ofreces?", async (papu) => {
      b.para = papu;
      b.pide.objetos = [];
      await cargarSuyo();
      dibujarBorrador();
    }),
  );
  app.querySelector("#abierta")?.addEventListener("click", () => ((b.para = null), (b.suyo = null), (b.pide.objetos = []), dibujarBorrador()));
  app.querySelector("#cancelar")?.addEventListener("click", () => ((borrador = null), dibujarOfertas()));
  const pub = app.querySelector<HTMLButtonElement>("#publicar");
  if (pub) {
    dobleToque(pub, async () => {
      try {
        const r = await pedir<{ mensaje: string; estado: EstadoComercio }>("comercio", "publicar", { para: b.para?.id ?? null, padre: b.padre, da: b.da, pide: b.pide });
        comercioEstado = r.estado;
        borrador = null;
        dibujarOfertas(r.mensaje);
      } catch (e) {
        aviso((e as Error).message);
        pub.disabled = false;
      }
    }, "¿Publicar?");
  }
}

iniciar().catch((e: Error) => error(e.message || "No pude prender el celular."));
