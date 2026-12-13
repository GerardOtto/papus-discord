# CLAUDE.md — papus-discord

## Objetivo
Servidor de Discord de la comunidad ("Papus") del canal Vocaloid de GyroP: membresías de Ko-fi por niveles y cuatro
bots con personalidad (**Teto, Miku, Luka y Neru**) que conversan con LLM gratuitos, cumplen tareas del servidor y moderan,
más dieciséis que solo conversan (**Gakupo, Kaito, flower, IA, Haku, Gumi, Rin, Len, Meiko, Adachi Rei, Ruko, Defoko, Momo,
Kanon y Anon**; los cuatro últimos desde el 23 nov. 2026; y **Sukone Tei** desde el 4 dic. 2026, yandere de Len con modo extremo por disparador fijo; opcionales por token, rol 🎤 Coro, PLAN §4) y **Mango9374**, que imita a un Papu real: da los números del día y a veces frases fijas (sin LLM, PLAN §4).
**Plan completo y decisiones: `docs/PLAN.md`** (leer antes de cualquier cambio). Estado (16 oct. 2026): **abre al público
el 17 oct. 2026, sin prueba cerrada**; prueba de carga cuando esté lo mínimo (gratis + Puerro, Atún, Baguette). Hecho:
conversación con cuota y cola, LLM local (Ollama) + APIs con reparto, moderación de Neru + AutoMod, bienvenidas, servidor
estructurado (`config/servidor.json`), guías fijadas, emojis de nivel, arranque con Windows (tarea "Papus Discord").
Miku y Luka responden sus comandos 24/7 desde Cloudflare (`worker/`: pedidos, votaciones, calendario, estrenos, noticias,
tips). Bodas con las Vocaloids por adivinanzas (PLAN §3.2). Ruleta diaria por misiones (PLAN §3.3). Trivia con rachas en fácil, media y difícil y sobres por hitos de aciertos, `/trivia` (PLAN §3.4; ~5.750 preguntas, 5.014 generadas con `npm run trivia:generar`); trivia multijugador como Actividad de Discord de Teto en el worker (eliminatoria y cooperativa, pool de prueba de 50, `npm run actividad`; falta configurar el portal). `/donar` cuota y cuota sobrante → XP (PLAN §3). Sorteo de GyroP, `/sorteo` (PLAN §3.5). Tienda de Shaula-coins con sobres y objetos para la tarjeta, `/tienda` (PLAN §3.6). 1vs1 de 28 luchadores (Vocaloids e invitados) con apuestas de Shaula-coins ganadas (10-1.000), `/pelea` y wiki en #peleas (PLAN §3.7). Avisos (⚔️ Ludópata, 💍 Rizzler, 🎬 Estrenos, 🕶️ Traficante) en #tus-roles (PLAN §3.8). Pronombres y género en #tus-roles: opciones o escritos por el Papu, roles solo decorativos que crea el worker (PLAN §3.8). Mundo 3D DESCONTINUADO (9 dic. 2026, GyroP): fuera de la VM (main.ts no lo conecta, servicio de vista previa borrado) y sin rutas en el worker; el código queda en src/mundo/. Mercado negro de Neru, 1 h al día a hora sorpresa, solo con monedas ganadas: Atún de Luka, Baguette de Teto, Celular de Neru, Seguro de Gakupo, Helado de Kaito, Micrófono de Meiko, regalo de Rin y Len, Luna de IA (XP triple de la cuota 2 semanas), Sake de Haku, Zanahoria de Gumi, Doble helado de Kaito, Guitarra de flower, Bento de Tei (segunda pregunta en la renovación de votos) y Anillo de Margarita (si no apareces a renovar, se gasta solo y da 10 h más; ideas de kaffardlc, 8 dic. 2026), PC de Adachi Rei, Disquete de Adachi Rei y Machete de Neru (permanentes), rol pirata y adornos de burla; `/consumibles` (PLAN §3.9). Intercambios entre Papus como las ofertas de Steam (abiertas o dirigidas, contraofertas), `/intercambio` y #centro-de-comercio con modo lento (PLAN §3.11). Ruleta de Némesis: ruleta rusa entre dos Papus con 10-1.000 Shaula-coins ganadas, Némesis cobra el 20 %, `/nemesis` en el canal donde se usa (PLAN §3.12). Mango9374 también se casa (PLAN §3.2). Colores de todos los Vocaloids en #tus-roles, también las 4 chicas (dos menús). Insignias comunes «Fan de…» de corazones (PLAN §3.6). Teto publica el ranking cada día a las 12:00 en #ranking. Los Vocaloids ven imágenes con @: 2 al día por Papu, 1 mensaje más de cuota, sin guardarlas (`vision` en `config/llm.json`, PLAN §5.1; 14 nov. 2026, sin voz). Niveles por participación (1-99 y prestigios, PLAN §3.1;
cálculo inicial con `npm run niveles`). Pendiente: `/cumple` de Teto, aviso automático de compras de Ko-fi, exportar votaciones al motor.
**Rediseño del 13 nov. 2026, PUBLICADO el 13 nov. (PLAN §14)**: membresías nuevas (XP, lanzar peleas y bodas, sobres
temáticos, banners), premio de prestigio, Shaula-coins → **Shaulitas** en una sola moneda sin venta, temporadas
limitadas desde el 25 nov., sin cola de pedidos, canales reagrupados con 📦 Archivo (nada se borra), guías en el foro
#📚・guías y #🎨・fanart multimedia con migración del canal antiguo.
**Celular de Neru (PLAN §3.15), fase 1 SUBIDA el 17 nov. 2026 (worker + nube; sin anunciar, falta que GyroP la pruebe en Discord)**: Actividad de la app de Neru en
`/celular/` (inicio con tarjeta y Shaulitas, temas, Vocaloidle y Silueta con XP de 3/2/1 aciertos de trivia); `npm run
celular`, `worker/src/celular/`, `src/celular/`. Datos de Vocaloidle completos (investigados 17 nov.); arte del portal en assets/celular/. Trivia, Mi tarjeta, Tienda, Mochila, Mercado, Donar, Roles, Ruleta y Comercio SUBIDAS y anunciadas en #novedades el 17 nov. (PLAN §3.15).
**Parche de las ideas de los Papus (18 nov. 2026, SUBIDO y ANUNCIADO en #novedades el 18 nov.; PLAN §3.16)**: 🥭 de Mango, Némesis en
sus números, #despedidas, insignias «Fan de…» de todos, placa de membresía bajo el avatar, patrocinador del ranking,
2vs2 en las peleas, cumpleaños (#tus-roles, Ruko a las 12, XP ×2, pastel; fechas de los 15 Vocaloids), ofertas de los
Vocaloids en #centro-de-comercio, ♟️ Ajedrez en el celular (motor propio, rivales Vocaloid, retos con apuesta) y
premio de 100 Shaulitas por idea de esta actualización (`config/premios-ideas.json`, 1.000 en total). Objetos de broma de
cada Vocaloid (como el Machete): GyroP los está repensando, no trabajarlos por ahora.
**Parche del salón de la fama (23 nov. 2026, SUBIDO y ANUNCIADO en #novedades el 23 nov.)**: Defoko, Momo, Kanon y Anon en el
Coro; /nemesis con duelo (piedra, papel o tijera), soborno a ciegas de Gallerian y duelo de trivia (PLAN §3.12); ranking
ancho (nivel, Shaulitas, colección) y ranking de la trivia; banners nuevos y alternativos solo con un Papu de membresía;
botón del celular en los retos de ajedrez; curva de XP continua entre prestigios (sin anunciar, PLAN §3.1).
Segunda tanda (23 nov., SUBIDA y ANUNCIADA): Tribunal de Gallerian (#casino, /tribunal), insignia Fan supremo, ~1.100 preguntas
de Evillious (`npm run trivia:evillious`, solo videos de `videosPublicados` en config/trivia.json) y 30 cajitas musicales.
Tercera tanda (23 nov., SUBIDA, anuncio @everyone): **los juegos no tienen límite de XP** (`limites.sinLimite` en config/trivia.json),
🃏 Memorize en el celular y consumibles de la trivia en la Trivia del celular.
**¡Adivina, Papu! (20 nov. 2026, PLAN §3.17)**: adivinanzas al aire de cualquier tema (835 en `content/adivinanzas.json`),
pozo de 50 a 150 Shaulitas en 2 min, dorada, bote, 4 premios al día, 🧠 Sabelotodo semanal, `/adivinanza`; +100
adivinanzas de boda por personaje; las ofertas de #centro-de-comercio muestran las cartas de los objetos.
**Parche del 28 nov. 2026 (PLAN §3.18, SUBIDO y ANUNCIADO en #novedades el 28 nov.)**: ranking diario en tablero de 3 columnas con cambios de puesto contra
ayer; Memorize con 8 tamaños y retos contrarreloj con apuesta; raid de jefe (`/pelea modo:jefe`, 1 al día, cuotas fijas,
boletos libres); Busca-baguettes, Ahorcado, Rompecabezas y Conecta 4 en el celular; 50 logros (`/logros`); fuente para
letras de adorno en los nombres. Logros retroactivos: 346 a 56 Papus (37.300 Shaulitas).
**Jefes de raid con habilidad (30 nov. 2026, SUBIDO y ANUNCIADO en #novedades el 30 nov.)**: Goku Ultra Instinto, Banica Conchita, Sateriasis Venomania y Shrek
(grupo `"jefe"`, solo raid; PLAN §3.18); los 4 con avatar. Gallerian (Soborno) y diálogos en las peleas (`content/peleas-dialogos.json`) el 30 nov. Raid con jefe elegido: `/pelea modo:jefe` y el roster (GyroP y Mods) o `nube\nube.cmd npm raid:lanzar <jefe> [canal]`.
**Bodas con beneficios y pensión (1 dic. 2026, SUBIDO y ANUNCIADO en #novedades el 1 dic.; PLAN §3.2)**: cada candidato da un beneficio de 24 h
(`config/bodas.json` → `beneficios`, `src/bodas/beneficios.ts`) y el divorcio pasa por el Tribunal de Gallerian con pensión,
cobradora Neru, foto rota y lo que se le quita al ex para el próximo espos@ (`src/bodas/pension.ts`, `content/frases/divorcio.json`).
Worker desplegado el 1 dic. (tabla `celular_bodas`; Gumi, Anon y la Trivia del celular).
**Roster y 4 jefes nuevos (2 dic. 2026, PLAN §3.18; SUBIDO y ANUNCIADO en #novedades el 2 dic.)**: Riliane, Nemesis Sudou, Kayo Sudou y Margarita Blankenheim
como jefes de raid con habilidad (reverencia, furia, envidia, dormir en `src/peleas/raid.ts`); `/pelea` sin luchadores abre
un roster privado con cuadrícula de caras y botones (`src/discord/roster.ts`), también para elegir jefe y equipo de la raid.
**Parche en caliente (2 dic. 2026)**: filtro «❓ No obtenidos» (lo que falta, con «?» encima; solo se mira) en la tarjeta
web y en Mi tarjeta del celular (`faltan` en `src/coins/tarjeta-web.ts`); buscar Papus con letras de adorno («☆𝐤𝐚𝐭𝐡𝐲☆»
con «kathy», `src/discord/buscar-papus.ts`). Parches sin cortar partidas: `npm run worker:deploy -- --parche` (no rearma
trivia multijugador ni imágenes de juegos del celular) y `nube\nube.cmd subir --sin-reiniciar` + `nube reiniciar` en un hueco.
**Renovación de votos y novios (3 dic. 2026, SUBIDO y ANUNCIADO en #novedades el 3 dic.; PLAN §3.2)**: la boda que termina
sin divorcio ofrece renovar (2 h para el botón, pregunta del candidato en 15 s; `src/bodas/renovacion.ts`); 5 días =
título «Fiel a…» y anillo; 7 días = 1 de 57 tarjetas de novios al azar (`fondo-novios-<bot>-<pose>`, `npm run temporada2
-- --novios`). Renders de novios (Diva-a-Render `pairs/_novios/generar.py`, sin velo) en `assets/bodas/novios/`: banner
de boda a medio cuerpo, el mismo en la foto rota.
**Parche de reportes (6 dic. 2026, SUBIDO y ANUNCIADO; PLAN §3.2 y §3.4)**: renovación de votos en #💍・renovación-de-votos (oculto,
visible solo mientras alguien puede renovar; enlace desde #general y botón de Teto, porque los de Miku y Luka iban al
worker), `npm run bodas:reabrir` (gilberto0787 con Miku y le cafard con flower reabiertos), nombres dentro de títulos ya
no cuentan para las preguntas, **abandono** a las 20 h sin @ ni respuesta a su espos@ (aviso a las 12 h; `abandono` en
config/bodas.json) y emociones de la trivia revisadas a mano (`content/trivia-emociones.json`, 110 de 225). ANUNCIADO en #novedades el 6 dic.
**Papus fuera del servidor (10 dic. 2026, PLAN §3.19; SUBIDO y ANUNCIADO en #novedades el 10 dic., banner «Teto World Domination» de Proyecto1)**: caché de tarjetas en la VM,
un solo editor de tarjeta dibujado en el navegador (celular y «Probar» lo abren), app de Teto instalable en la cuenta
(`/trivia`, `/tarjeta`, `/teto`, «Pregúntale a Teto», `/retar`; su Actividad pasa a ser el celular), XP afuera ×0,5
(`multiplicadorAfuera`), invitado en el celular, invitación solo privada 1 vez al día y Némesis amistoso con 100 por
cobrar y 50 por traer Papus (config/afuera.json). Falta: portal de Teto (instalación de usuario, URL mapping `/` →
`papus-bots.tetociencia.workers.dev/celular`, prueba de 10 min): hechos por GyroP el 10 dic. Teto es pública; los bots salen solos de otros servidores.
**Cajitas de Navidad (10 dic. 2026, PLAN §3.20; HECHO en el repo, SIN SUBIR)**: 4 tamaños con premios al azar, se ganan del 20 al 25 dic.
(misiones de la ruleta, raid, regalos bajo el árbol, Nochebuena), `/cajas` para abrir, regalar y fabricar, intercambiables, vencen el 1 ene.;
premio secreto por regalar (no anunciarlo). Misiones nuevas de la ruleta (trivia, apostar, charlar) y la Envidia cuenta objetos llegados desde el 24.
**Objetos de la temporada 3 (Senbonzakura, personajes nuevos y verano; 11 dic. 2026, SUBIDOS ESCONDIDOS)**: 458 objetos en
`config/objetos-proxima.json` (`npm run temporada3:objetos` desde `scripts/temporada3-catalogo.ts`; propuesta visual en
docs/propuestas/t3/index.html). Ese archivo no lo lee el bot ni el worker: nadie los ve ni los consigue hasta que empiece la
T3 (prueba en tests/temporada3-objetos.test.ts). GyroP ya los tiene todos (`desbloquear --proxima`). Para activar: pasar
sus objetos y la temporada a config/objetos.json, cambiar `temporada` en config/monedas.json, sumar los temas «verano» y
«senbonzakura» y el nombre de t3 en src/coins/temas.ts, regenerar miniaturas, editor de tarjeta y catálogo, y subir.
Uso y archivos editables: `README.md`.
**Informe de canales para la revisión automática de Claude (11 dic. 2026)**: `npm run informe`, `config/informe.json`; instalación con el comando `/instalar-informe` (`.claude/commands/instalar-informe.md`). Sugerencias de Claude: `docs/propuestas/sugerencias-claude-*.md`.

Repo hermano: el motor de videos en `../Proyecto1` (fuente del lore, calendario y fuentes de noticias).
**Rutas de los datos del motor: `config/engine-paths.json`** (solo lectura; el bot nunca escribe en el motor).

## Reglas (no negociables)
1. **Ningún plan de pago da exclusividades con los bots, y nada pagado es azar.** **Cambio del 13 nov. 2026 (decisión
   de GyroP, consultada con los Papus; publicado el 13 nov.: PLAN §14)**: las membresías **sí dan ventajas de juego**
   (multiplicador de XP, lanzar peleas y bodas, sobres temáticos elegibles, recuperar objetos de vitrinas, descuentos;
   PLAN §2). Se mantiene: los bots son iguales para todos (ningún trato exclusivo con un Vocaloid ni prioridad en la
   cola del LLM), la cuota sale del nivel por participación, y nada pagado es azar (hay menores): los sobres de
   membresía se eligen y no traen renders. Ya no se venden monedas: una sola, las **Shaulitas**, que se ganan jugando.
   Para quien no tiene membresía sigue todo lo de antes: cuota diaria por Papu, compartida entre todos los bots, que depende **solo de su
   nivel por participación** (PLAN §3.1, `config/niveles.json`: 3 en el nivel 1 hasta 18, 20 con prestigio; desde el 20 oct. 2026, antes 12
   para todos); nada de pago (Ko-fi) da XP ni cuota; una unidad por cada @ en un mensaje; sin prioridad en la cola por pagar. Única excepción,
   regalo de GyroP y no de un nivel: 🍍♡Piña♡🍍 (`config/especiales.json`, PLAN §cuota); no se extiende a otros Papus.
   Excepción por juego: ganar una boda con una Vocaloid (y, desde el 8 dic. 2026, renovar sus votos) reinicia la cuota del día (PLAN §3.2; se gana adivinando, no pagando),
   y la ruleta puede dar mensajes extra del día (PLAN §3.3; se gana con misiones de participación); con la cuota llena, lo ganado
   se vuelve XP, y `/donar` pasa cuota de un Papu a otro sin subir la cuota diaria: va a un espacio de donados de hasta 5 sin usar (14 nov. 2026; PLAN §3). La trivia da XP por
   acierto (PLAN §3.4; se gana jugando) y el sorteo de GyroP puede dar XP, niveles y mensajes extra del día (PLAN §3.5; entran todos los Papus por igual).
   Las Shaula-coins solo adornan la tarjeta: no dan XP ni cuota (PLAN §3.6); las insignias de membresía también son solo adorno.
   Las apuestas del 1vs1 (PLAN §3.7) y de la Ruleta de Némesis (PLAN §3.12) solo usan monedas ganadas, nunca compradas, y no dan XP ni cuota.
   Excepción por juego: el mercado negro (PLAN §3.9) vende con monedas **ganadas** (nunca compradas) consumibles que
   reinician la cuota del día (PC de Adachi Rei), triplican la XP de la cuota (Luna de IA) o ayudan en la ruleta y la
   trivia; no suben la cuota diaria.
   Excepción por decisión de GyroP (10 nov. 2026): los **intercambios** entre Papus (PLAN §3.11) cambian Shaula-coins
   ganadas **y compradas**, XP, niveles, cuota de hoy, sobres, objetos y consumibles; así lo comprado puede llegar a ser
   XP o cuota de otro Papu de forma indirecta (GyroP lo aceptó). Las compradas siguen en su bolsillo, la cuota pasa como
   `/donar` y nadie sube su cuota diaria.
2. Los bots son omnipresentes (todos los canales) y no se responden solos entre ellos. Única excepción: la charla de
   #general (PLAN §4), donde un Vocaloid le pregunta a otro con @ y este contesta una sola vez; desde el 14 nov. 2026
   (GyroP), hasta 3 veces al día (12-23 h) esa pregunta puede ser un **minidrama** de 4 mensajes (PLAN §3.13); desde el 16 nov. 2026
   (GyroP), tras una carrera el Vocaloid que llegó mejor puede picar al que llegó peor (usa ese mismo cupo, PLAN §3.14).
3. La moderación es por reglas fijas + AutoMod de Discord, **nunca el LLM**. Neru no expulsa ni banea (solo GyroP y los 👑 Admin, que desde el 8 dic. 2026 son Administradores de Discord).
4. El LLM solo responde menciones libres, la charla espontánea de #general (cada 20 min, PLAN §4; no gasta cuota de Papus) y,
   desde el 14 nov. 2026 (GyroP), el **ambiente casual** con topes diarios (PLAN §3.13, `config/ambiente.json`): el
   Vocaloid metiche al que nombran sin @, los comentarios de eventos del servidor, los momentos del día y el resultado de
   las preguntas al aire; tampoco gasta cuota. Desde el 10 dic. 2026 (GyroP, PLAN §3.19), también `/teto` y «Pregúntale a Teto» de la app de Teto
   instalada en la cuenta: solo Teto, solo Papus, con su cuota, el contexto es solo su mensaje; a quien no es de Papus,
   una sola frase fija («Solo hablo con los Papus», excepción a los 30-40) y la invitación privada.
   Las reacciones con emoji y las preguntas al aire no usan el LLM. Bienvenidas, avisos, votaciones, moderación, cuota agotada, etc. usan grupos de
   30-40 frases fijas elegidas al azar sin repetir (estado persistido). Las frases fijas nunca gastan cuota.
5. No acoplar a un proveedor de LLM: interfaz única con cadena de respaldo (Groq, Gemini, OpenRouter y Cloudflare por turnos; el local de respaldo).
   Varios proveedores sí; varias cuentas del mismo proveedor, no. "local" = Ollama en el PC de GyroP (Gemma 4 E4B como
   `papus-gemma`, `config/ollama/`). Desde el 16 oct. 2026 (`"preferencia": "apis"` en `config/llm.json`, decisión de
   GyroP por calidad): las APIs se turnan según su cupo diario y el local es el respaldo. Con `"local"`, vuelve a ir primero.
6. El lore de los personajes se lee del motor (`$ENGINE_DIR/config/autopilot/lore.json`); no inventar datos de personajes.
7. Sin audio en la prueba cerrada (los clips de voz cuestan dinero).
8. Tokens y claves solo en `.env` (nunca en el repo ni en los registros).
9. Todo componente importante con prueba; nunca desactivar tests para pasar en verde.

## Decisiones ya tomadas (no volver a plantearlas)
- GyroP asume el riesgo de licencias de los personajes y revisa por su cuenta los términos de las APIs (menores, datos).
- Hosting: desde el 23 oct. 2026, Google Cloud e2-micro gratuita (`nube\nube.cmd`, `nube/LEEME.md`); el PC solo sincroniza datos
  del motor. Nunca los bots en el PC y en la nube a la vez. Volver al PC: `nube\nube.cmd volver`.
- Repo aparte del motor.

## Sobre el usuario
- Gerard Otto, nombre de productor **GyroP** (se pronuncia "yairo-pi"); escribe en español; está en Chile, el público es
  mexicano de 14 a 32 años (a los seguidores les dice "Papus").
- Quiere mecanizar todo lo posible y prefiere planes visuales (PDF, imágenes, calendarios), nunca Excel.
- Commits solo cuando lo pida.
