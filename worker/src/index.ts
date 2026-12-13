// Worker de Cloudflare: recibe las interacciones de Miku y Luka (comandos de barra), corre tareas cada 15 min y aloja
// la trivia multijugador (Actividad de Discord de Teto, /actividad/), el celular de Neru (/celular/) y el prototipo del mundo 3D de los Papus (/mundo/).
// Funciona 24/7, aunque el PC de GyroP este apagado. Despliegue: npm run worker:deploy.
import cast from "./cast.json";
import { actividad } from "./actividad/api";
import { identificar } from "./actividad/identidad";
import { Celular } from "./celular/api";
import datosCelular from "./celular/datos.json";
import { SQL_LATIDO, tocaLatir } from "./celular/pulso";
import type { DatosCelular } from "./celular/tipos";
import { mundo } from "./mundo/api";
import { tarjeta } from "./tarjeta/api";
import { PapusWorker, UserError } from "./app";
import { restApi, verifySignature, type BotKey } from "./discord";
import type { Sql } from "../../src/cloud/sql";

// Durable Object de la trivia multijugador (Actividad de Discord): una sala por instancia.
export { SalaTrivia } from "./actividad/sala";
// Prototipo del mundo 3D de los Papus: una plaza por instancia.
export { SalaMundo } from "./mundo/sala";

export interface Env {
  DB: D1Database;
  GUILD_ID: string;
  OWNER_ID: string;
  MIKU_TOKEN: string;
  LUKA_TOKEN: string;
  MIKU_PUBLIC_KEY: string;
  LUKA_PUBLIC_KEY: string;
  MIKU_COLOR: string;
  LUKA_COLOR: string;
  /** Trivia multijugador (Actividad de Discord de Teto): salas, id y secreto de la app de Teto. */
  SALAS: DurableObjectNamespace;
  /** Prototipo del mundo 3D: una plaza por instancia. */
  MUNDOS: DurableObjectNamespace;
  TETO_CLIENT_ID?: string;
  TETO_CLIENT_SECRET?: string;
  /** "1" solo en `wrangler dev`: deja entrar Papus de prueba sin Discord. */
  ACTIVIDAD_PRUEBA?: string;
  /**
   * "1" = el mundo 3D responde en /mundo/. Sin publicar hasta que GyroP abra la beta (9 nov. 2026): `npm run
   * worker:deploy` lo deja apagado salvo con `--con-mundo` (en `wrangler dev`, ponerlo en .dev.vars).
   */
  MUNDO_ABIERTO?: string;
  /** Secreto compartido con el bot para personalizar la tarjeta en la web (/tarjeta/; TARJETA_CLAVE en .env). */
  TARJETA_CLAVE?: string;
  /** Celular de Neru (PLAN §3.15): id y secreto de la app de Neru (su Actividad) y los archivos estáticos (Silueta). */
  NERU_CLIENT_ID?: string;
  NERU_CLIENT_SECRET?: string;
  ASSETS?: Fetcher;
}

function d1Sql(db: D1Database): Sql {
  return {
    get: async <T>(sql: string, ...args: unknown[]) => ((await db.prepare(sql).bind(...args).first<T>()) ?? undefined) as T | undefined,
    all: async <T>(sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<T>()).results,
    run: async (sql: string, ...args: unknown[]) => {
      const r = await db.prepare(sql).bind(...args).run();
      return { lastRowId: Number(r.meta.last_row_id ?? 0), changes: Number(r.meta.changes ?? 0) };
    },
  };
}

function celular(env: Env): Celular {
  return new Celular({
    sql: d1Sql(env.DB),
    datos: datosCelular as unknown as DatosCelular,
    clientId: env.NERU_CLIENT_ID,
    clientSecret: env.NERU_CLIENT_SECRET,
    // La Actividad de Teto también es el celular (instalable en la cuenta, para usarlo fuera de Papus; 10 dic. 2026).
    otrasApps: env.TETO_CLIENT_ID ? [{ clientId: env.TETO_CLIENT_ID, clientSecret: env.TETO_CLIENT_SECRET }] : [],
    guildId: env.GUILD_ID,
    prueba: env.ACTIVIDAD_PRUEBA === "1",
    identificar: (s) => identificar(s, env, "El celular es solo para los Papus del servidor."),
    asset: env.ASSETS ? (ruta) => env.ASSETS!.fetch(new Request(`https://assets.local${ruta}`)) : undefined,
    sala: (instancia, request) => env.SALAS.get(env.SALAS.idFromName(instancia)).fetch(request),
    roles: {
      estado: (papu) => worker(env).celularRoles(papu),
      elegir: async (papu, datos) => {
        try {
          return { ok: true, mensaje: await worker(env).celularRolesElegir(papu, (datos ?? {}) as { tipo?: string; valor?: string; valores?: string[]; texto?: string }) };
        } catch (e) {
          if (e instanceof UserError) return { ok: false, mensaje: e.message };
          console.error("celular roles", e);
          return { ok: false, mensaje: "Algo falló de mi lado. Prueba otra vez en un rato." };
        }
      },
    },
  });
}

function worker(env: Env): PapusWorker {
  return new PapusWorker({
    sql: d1Sql(env.DB),
    discord: restApi({ miku: env.MIKU_TOKEN, luka: env.LUKA_TOKEN }),
    guildId: env.GUILD_ID,
    ownerId: env.OWNER_ID,
    cast,
    colors: { miku: Number(env.MIKU_COLOR), luka: Number(env.LUKA_COLOR) },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    let url = new URL(request.url);
    // Dentro de la Actividad todo pasa por /celular (URL mapping del portal): el editor de la tarjeta que abre el
    // celular pide /tarjeta/… y llega como /celular/tarjeta/… (10 dic. 2026).
    if (url.pathname.startsWith("/celular/tarjeta/") || url.pathname === "/celular/tarjeta") {
      url = new URL(url.toString().replace("/celular/tarjeta", "/tarjeta"));
      request = new Request(url.toString(), request);
      // Los archivos (dibujo.js, mini/, a/, objetos.json) son estáticos: fuera de la Actividad los sirve Assets antes
      // que el worker, así que aquí hay que pedírselos primero (si no, la API contesta 404 y el editor sale sin estilo).
      const p = url.pathname.replace(/\/+$/, "");
      if (env.ASSETS && request.method === "GET" && p !== "/tarjeta" && p !== "/tarjeta/index.html" && !p.startsWith("/tarjeta/api/")) {
        const a = await env.ASSETS.fetch(request);
        if (a.status !== 404) return a;
      }
      const r = await tarjeta(request, { sql: d1Sql(env.DB), clave: env.TARJETA_CLAVE });
      if (r) return r;
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response("No encontrado", { status: 404 });
    }
    if (request.method === "GET" && url.pathname === "/") return new Response("Papus bots: en línea ✨");
    // Latido para que la VM consulte D1 rápido solo mientras alguien usa el celular (celular/pulso.ts). Sin esperar.
    if (tocaLatir(url.pathname, Date.now())) ctx.waitUntil(env.DB.prepare(SQL_LATIDO).bind(Date.now()).run().catch(() => {}));
    const act =
      (await celular(env).handle(request)) ??
      (await tarjeta(request, { sql: d1Sql(env.DB), clave: env.TARJETA_CLAVE })) ??
      (env.MUNDO_ABIERTO === "1" ? await mundo(request, env) : null) ??
      (await actividad(request, env));
    if (act) return act;
    const m = /^\/interactions\/(miku|luka)$/.exec(url.pathname);
    if (request.method !== "POST" || !m) return new Response("No encontrado", { status: 404 });
    const bot = m[1] as BotKey;
    const body = await request.text();
    const ok = await verifySignature(
      bot === "miku" ? env.MIKU_PUBLIC_KEY : env.LUKA_PUBLIC_KEY,
      request.headers.get("x-signature-ed25519") ?? "",
      request.headers.get("x-signature-timestamp") ?? "",
      body,
    );
    if (!ok) return new Response("Firma inválida", { status: 401 });
    const { response, work } = worker(env).handle(bot, JSON.parse(body));
    if (work) ctx.waitUntil(work());
    return Response.json(response);
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(worker(env).cron());
  },
};
