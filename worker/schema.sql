-- Base D1 del worker (Cloudflare). Se aplica en cada despliegue: solo crea lo que falta.

-- Personalizar la tarjeta en la web (worker/src/tarjeta/api.ts): sesiones de 30 min con lo que el Papu tiene y los
-- pedidos de vista previa o guardar que toma el bot (imagen = la tarjeta dibujada, JPEG en base64).
CREATE TABLE IF NOT EXISTS tarjeta_sesiones (
  token     TEXT PRIMARY KEY,
  papu_id   TEXT NOT NULL,
  datos     TEXT NOT NULL,
  vence_at  INTEGER NOT NULL,
  creado_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tarjeta_pedidos (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  token     TEXT NOT NULL,
  papu_id   TEXT NOT NULL,
  tipo      TEXT NOT NULL,
  datos     TEXT NOT NULL,
  estado    TEXT NOT NULL,
  mensaje   TEXT,
  imagen    TEXT,
  creado_at INTEGER NOT NULL,
  hecho_at  INTEGER
);
CREATE INDEX IF NOT EXISTS tarjeta_pedidos_estado ON tarjeta_pedidos (estado);
-- Pre-sets de la tarjeta (worker/src/tarjeta/presets.ts, 9 dic. 2026): 3 combinaciones guardadas por Papu, compartidas
-- entre la web y el celular. Solo ids: el bot comprueba lo que tiene al guardar la tarjeta.
CREATE TABLE IF NOT EXISTS tarjeta_presets (
  papu_id        TEXT NOT NULL,
  ranura         INTEGER NOT NULL,
  datos          TEXT NOT NULL,
  actualizado_at INTEGER NOT NULL,
  PRIMARY KEY (papu_id, ranura)
);

-- Pronombres y género de #tus-roles (src/setup/identidad.ts): los roles que creó el worker (solo esos toca o borra)
-- y cuál tiene cada Papu. `escrito` = escrito a mano (se borra cuando nadie lo tiene); 0 = de la lista del menú.
CREATE TABLE IF NOT EXISTS identidad_roles (
  role_id   TEXT PRIMARY KEY,
  tipo      TEXT NOT NULL,
  clave     TEXT NOT NULL,
  nombre    TEXT NOT NULL,
  escrito   INTEGER NOT NULL,
  creado_at INTEGER NOT NULL,
  UNIQUE (tipo, clave)
);
CREATE TABLE IF NOT EXISTS identidad_papus (
  papu_id TEXT NOT NULL,
  tipo    TEXT NOT NULL,
  role_id TEXT NOT NULL,
  PRIMARY KEY (papu_id, tipo)
);
-- Cumpleaños de los Papus (#tus-roles, src/setup/cumple.ts; 18 nov. 2026): solo día y mes. El Papu lo registra una
-- vez; cambiarlo o borrarlo es de GyroP y los Mods (/cumple de Teto, que escribe aquí desde el bot). `por` = quién lo
-- dejó (el Papu o el staff).
CREATE TABLE IF NOT EXISTS cumpleanos (
  papu_id   TEXT PRIMARY KEY,
  dia       INTEGER NOT NULL,
  mes       INTEGER NOT NULL,
  creado_at INTEGER NOT NULL,
  por       TEXT NOT NULL
);
-- Ajedrez entre Papus (celular de Neru, src/ajedrez/partidas.ts; 18 nov. 2026). El worker valida las jugadas y lleva
-- los relojes (ms que le quedan a cada uno; turno_desde = desde cuándo piensa el que mueve). Neru (el bot) cobra las
-- apuestas (cobrada), paga al terminar (pagada) y avisa en #general (avisada: 1 = el reto, 2 = el resultado).
CREATE TABLE IF NOT EXISTS ajedrez_partidas (
  id             TEXT PRIMARY KEY,
  retador        TEXT NOT NULL,
  rival          TEXT NOT NULL,
  nombre_retador TEXT NOT NULL,
  nombre_rival   TEXT NOT NULL,
  blanco         TEXT,
  apuesta        INTEGER NOT NULL DEFAULT 0,
  estado         TEXT NOT NULL,
  fen            TEXT NOT NULL,
  jugadas        TEXT NOT NULL DEFAULT '',
  reloj_blanco   INTEGER NOT NULL,
  reloj_negro    INTEGER NOT NULL,
  turno_desde    INTEGER,
  ganador        TEXT,
  motivo         TEXT,
  creado_at      INTEGER NOT NULL,
  actualizado_at INTEGER NOT NULL,
  cobrada        INTEGER NOT NULL DEFAULT 0,
  pagada         INTEGER NOT NULL DEFAULT 0,
  avisada        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ajedrez_papus ON ajedrez_partidas (retador, rival, estado);
CREATE INDEX IF NOT EXISTS ajedrez_pendientes ON ajedrez_partidas (estado, cobrada, pagada, avisada);
-- Espectadores (2 dic. 2026): cada consulta de quien mira anota la hora (a lo más cada 4 s); «👀 N mirando» cuenta
-- los de los últimos 10 s. Las filas de más de 1 h se borran.
CREATE TABLE IF NOT EXISTS ajedrez_miradas (
  partida TEXT NOT NULL,
  papu    TEXT NOT NULL,
  at      INTEGER NOT NULL,
  PRIMARY KEY (partida, papu)
);
-- Botón «👀 Ver partida» del aviso del reto en #general (2 dic. 2026): Neru (la VM) anota qué partida abrir y el
-- celular entra directo a ella al prender (vale 2 min, se borra al leerla).
CREATE TABLE IF NOT EXISTS ajedrez_ir (
  papu_id TEXT PRIMARY KEY,
  partida TEXT NOT NULL,
  at      INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pedidos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  origen        TEXT NOT NULL,
  papu_id       TEXT,
  comprador     TEXT,
  producto      TEXT NOT NULL,
  ocasion       TEXT NOT NULL,
  para          TEXT NOT NULL,
  pronunciacion TEXT,
  vocaloids     TEXT NOT NULL,
  detalles      TEXT,
  fecha_limite  TEXT,
  publicar      INTEGER NOT NULL DEFAULT 0,
  estado        TEXT NOT NULL,
  motivo        TEXT,
  revisar       TEXT,
  creado_at     INTEGER NOT NULL,
  plazo_at      INTEGER NOT NULL,
  entregado_at  INTEGER
);
CREATE INDEX IF NOT EXISTS pedidos_estado ON pedidos (estado, creado_at);
CREATE INDEX IF NOT EXISTS pedidos_papu ON pedidos (papu_id, origen, creado_at);

CREATE TABLE IF NOT EXISTS tips (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  papu_id     TEXT NOT NULL,
  texto       TEXT NOT NULL,
  fuente      TEXT NOT NULL,
  message_id  TEXT,
  usado_video TEXT,
  usado_at    INTEGER,
  creado_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS votaciones (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  canal      TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  pregunta   TEXT NOT NULL,
  opciones   TEXT NOT NULL,
  ends_at    INTEGER NOT NULL,
  recordado  INTEGER NOT NULL DEFAULT 0,
  cerrada    INTEGER NOT NULL DEFAULT 0,
  ganador    TEXT,
  creado_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS decks (
  deck_key   TEXT PRIMARY KEY,
  order_json TEXT NOT NULL,
  pos        INTEGER NOT NULL,
  size       INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS kv (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Votacion semanal (config/votaciones.json). estado del candidato: espera | en_votacion | sigue (segundo lugar, vuelve
-- a la ronda siguiente) | ganador | descartado | quitado.
CREATE TABLE IF NOT EXISTS candidatos (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre    TEXT NOT NULL UNIQUE COLLATE NOCASE,
  estado    TEXT NOT NULL DEFAULT 'espera',
  creado_at INTEGER NOT NULL
);

-- estado de la ronda: abierta | desempate (empate por el primer lugar: decide GyroP) | cerrada.
CREATE TABLE IF NOT EXISTS rondas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  votacion_id INTEGER NOT NULL,
  opciones    TEXT NOT NULL,
  estado      TEXT NOT NULL,
  votos       TEXT,
  empate      TEXT,
  ganador     TEXT,
  segundo     TEXT,
  abierta_at  INTEGER NOT NULL
);

-- Votacion de los Papus de honor (config/votaciones.json -> honor). Videos que GyroP tiene listos para subir:
-- estado espera | en_votacion | ganador | quitado. Las ideas de #charla-de-honor ya usadas quedan en kv (idea_usada:<id>).
CREATE TABLE IF NOT EXISTS listos (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre    TEXT NOT NULL UNIQUE COLLATE NOCASE,
  estado    TEXT NOT NULL DEFAULT 'espera',
  creado_at INTEGER NOT NULL
);

-- Estrenos anunciados con /estreno: el bot del PC los lee y abre la XP multiplicada desde "at" (config/niveles.json).
CREATE TABLE IF NOT EXISTS estrenos (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rondas_honor (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  votacion_id INTEGER NOT NULL,
  opciones    TEXT NOT NULL,
  estado      TEXT NOT NULL,
  ganador     TEXT,
  abierta_at  INTEGER NOT NULL
);

-- Trivia multijugador (Actividad de Discord de Teto, PLAN §3.4). La sala pide el perfil del Papu al entrar (pedido_at);
-- Teto (src/trivia/actividad.ts) calcula su XP base por acierto y lo que le queda del tope del dia de la trivia, y lo
-- deja aqui (actualizado_at). Cada acierto de una partida queda en actividad_aciertos hasta que Teto le da su XP
-- (aplicado = 1, xp = la que dio de verdad; xp_mostrada = la que vio el Papu en la Actividad).
CREATE TABLE IF NOT EXISTS actividad_perfiles (
  papu_id        TEXT PRIMARY KEY,
  xp_base        INTEGER NOT NULL DEFAULT 0,
  tope           INTEGER NOT NULL DEFAULT 0,
  pedido_at      INTEGER NOT NULL DEFAULT 0,
  actualizado_at INTEGER NOT NULL DEFAULT 0
);
-- Índice parcial (9 dic. 2026): la VM pregunta cada pocos segundos por los perfiles pedidos; sin él recorría la tabla entera
-- en cada vuelta y las lecturas de D1 se acercaban al límite gratis de 5 millones al día.
CREATE INDEX IF NOT EXISTS actividad_perfiles_pedidos ON actividad_perfiles (pedido_at) WHERE pedido_at >= actualizado_at;

CREATE TABLE IF NOT EXISTS actividad_aciertos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  partida     TEXT NOT NULL,
  papu_id     TEXT NOT NULL,
  pregunta    TEXT NOT NULL,
  dificultad  TEXT NOT NULL,
  racha       INTEGER NOT NULL,
  xp_mostrada INTEGER,
  canal       TEXT,
  creado_at   INTEGER NOT NULL,
  aplicado    INTEGER NOT NULL DEFAULT 0,
  xp          INTEGER
);
CREATE INDEX IF NOT EXISTS actividad_aciertos_pendientes ON actividad_aciertos (aplicado, id);

-- Consumibles del mercado negro en la Trivia del celular (GyroP, 23 nov. 2026): Teto deja aquí cuántos usos le quedan
-- a cada Papu (y las vidas y segundos de la Baguette); la sala los gasta en actividad_consumos y Teto los descuenta de
-- verdad en su base (aplicado = 1). Una Guitarra en una partida dobla la XP de los aciertos que vienen después.
CREATE TABLE IF NOT EXISTS actividad_consumibles (
  papu_id        TEXT PRIMARY KEY,
  celular        INTEGER NOT NULL DEFAULT 0,
  guitarra       INTEGER NOT NULL DEFAULT 0,
  zanahoria      INTEGER NOT NULL DEFAULT 0,
  baguette       INTEGER NOT NULL DEFAULT 0,
  vidas          INTEGER NOT NULL DEFAULT 0,
  espera         INTEGER NOT NULL DEFAULT 10,
  actualizado_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS actividad_consumos (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  partida   TEXT NOT NULL,
  papu_id   TEXT NOT NULL,
  tipo      TEXT NOT NULL,
  creado_at INTEGER NOT NULL,
  aplicado  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS actividad_consumos_pendientes ON actividad_consumos (aplicado, id);
CREATE INDEX IF NOT EXISTS actividad_consumos_partida ON actividad_consumos (partida, papu_id, tipo);

-- Mundo de los Papus (prototipo de Actividad 3D, /mundo/). Un @ a un Vocaloid de la plaza queda en mundo_menciones
-- (con las ultimas lineas del chat de esa plaza como historial); el bot (src/mundo/puente.ts) lo toma (tomado = 1), lo
-- responde con la misma cuota, cola y LLM que en Discord y deja en mundo_respuestas lo que dice cada Vocaloid
-- (texto, "escribiendo" o una reaccion); al terminar marca tomado = 2. La sala entrega las respuestas (entregado = 1).
-- mundo_perfiles: nivel y cuota del dia de cada Papu para mostrarlos en la plaza (la sala los pide al entrar).
CREATE TABLE IF NOT EXISTS mundo_menciones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sala        TEXT NOT NULL,
  papu_id     TEXT NOT NULL,
  papu_nombre TEXT NOT NULL,
  texto       TEXT NOT NULL,
  bots        TEXT NOT NULL,
  historial   TEXT NOT NULL DEFAULT '[]',
  creado_at   INTEGER NOT NULL,
  tomado      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mundo_menciones_pendientes ON mundo_menciones (tomado, id);

CREATE TABLE IF NOT EXISTS mundo_respuestas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sala       TEXT NOT NULL,
  mencion_id INTEGER NOT NULL,
  papu_id    TEXT NOT NULL,
  bot        TEXT NOT NULL,
  tipo       TEXT NOT NULL,
  texto      TEXT NOT NULL,
  creado_at  INTEGER NOT NULL,
  entregado  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mundo_respuestas_sala ON mundo_respuestas (sala, entregado, id);

CREATE TABLE IF NOT EXISTS mundo_perfiles (
  papu_id        TEXT PRIMARY KEY,
  nivel          INTEGER NOT NULL DEFAULT 1,
  prestigio      INTEGER NOT NULL DEFAULT 0,
  restante       INTEGER,
  limite         INTEGER,
  ruletas        INTEGER NOT NULL DEFAULT 0,
  pedido_at      INTEGER NOT NULL DEFAULT 0,
  actualizado_at INTEGER NOT NULL DEFAULT 0
);
-- Índice parcial (9 dic. 2026): la VM pregunta cada pocos segundos por los perfiles pedidos; sin él recorría la tabla entera
-- en cada vuelta y las lecturas de D1 se acercaban al límite gratis de 5 millones al día.
CREATE INDEX IF NOT EXISTS mundo_perfiles_pedidos ON mundo_perfiles (pedido_at) WHERE pedido_at >= actualizado_at;

-- Registro del chat de la plaza en Discord (#plaza-papus, solo lectura: decision de GyroP, 9 nov. 2026). La sala deja
-- cada mensaje publicado (de un Papu o la respuesta de un Vocaloid) y el bot los publica en grupos (publicado = 1).
CREATE TABLE IF NOT EXISTS mundo_chat (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  sala       TEXT NOT NULL,
  papu_id    TEXT,
  autor      TEXT NOT NULL,
  bot        TEXT,
  texto      TEXT NOT NULL,
  creado_at  INTEGER NOT NULL,
  publicado  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mundo_chat_pendientes ON mundo_chat (publicado, id);

-- Foto del servidor para las zonas de la plaza (boda, pelea, mercado, fama, sorteo): la deja el bot cada minuto si
-- cambio (src/mundo/estado.ts). mundo_aspectos: como se ve el Papu de cada uno en la plaza (para el altar y los podios).
CREATE TABLE IF NOT EXISTS mundo_estado (
  clave          TEXT PRIMARY KEY,
  valor          TEXT NOT NULL,
  actualizado_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS mundo_aspectos (
  papu_id        TEXT PRIMARY KEY,
  aspecto        TEXT NOT NULL,
  actualizado_at INTEGER NOT NULL
);

-- Acciones de la plaza que ejecuta el bot con las reglas de Discord (/ruleta…; worker/src/mundo/acciones.ts): la sala
-- las deja (tomado 0), el bot las toma (1) y deja el resultado (2, JSON {ok, datos | motivo}); la sala lo entrega al
-- Papu (entregado 1). `ref` = numero que puso la pagina para reconocer el resultado.
CREATE TABLE IF NOT EXISTS mundo_acciones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sala        TEXT NOT NULL,
  papu_id     TEXT NOT NULL,
  papu_nombre TEXT NOT NULL,
  accion      TEXT NOT NULL,
  datos       TEXT NOT NULL DEFAULT 'null',
  ref         INTEGER NOT NULL DEFAULT 0,
  creado_at   INTEGER NOT NULL,
  tomado      INTEGER NOT NULL DEFAULT 0,
  resultado   TEXT,
  entregado   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mundo_acciones_pendientes ON mundo_acciones (tomado, id);
CREATE INDEX IF NOT EXISTS mundo_acciones_listas ON mundo_acciones (sala, tomado, entregado);

-- Lo que pasa en Discord y la plaza muestra (decision de GyroP, 9 nov. 2026): giros de la ruleta (todas las plazas lo
-- ven) y avisos para un Papu ("ya tienes una tirada"; papu_id). Lo deja el bot; cada plaza lee los nuevos por id y
-- deja pasar los viejos. El bot borra los de mas de un dia.
CREATE TABLE IF NOT EXISTS mundo_eventos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  papu_id    TEXT,
  tipo       TEXT NOT NULL,
  datos      TEXT NOT NULL,
  creado_at  INTEGER NOT NULL
);

-- Celular de Neru (PLAN §3.15). Sesiones de 12 h (el token es la llave; la identidad sale de Discord), tema de cada
-- Papu, perfil que deja Neru (Shaulitas y tarjeta: la pide la pagina con pedido_at, Neru la dibuja y pone
-- actualizado_at), intentos de los retos del dia (Vocaloidle y Silueta; intentos = JSON con los ids en orden) y la XP
-- pendiente al resolverlos (Neru la aplica y marca aplicado = 1 antes, para no darla dos veces).
CREATE TABLE IF NOT EXISTS celular_sesiones (
  token      TEXT PRIMARY KEY,
  papu_id    TEXT NOT NULL,
  nombre     TEXT NOT NULL,
  avatar     TEXT NOT NULL,
  vence_at   INTEGER NOT NULL,
  creado_at  INTEGER NOT NULL
);

-- Celular abierto fuera de Papus o por alguien que no es Papu (plan del 10 dic. 2026, app de Teto en la cuenta). Solo
-- hay fila si afuera o invitado es 1: dentro de Papus nada cambia. invitado: no es del servidor, juega sin guardar nada.
CREATE TABLE IF NOT EXISTS celular_contexto (
  token      TEXT PRIMARY KEY,
  afuera     INTEGER NOT NULL DEFAULT 0,
  invitado   INTEGER NOT NULL DEFAULT 0,
  guild_id   TEXT,
  vence_at   INTEGER NOT NULL
);
-- Premios del celular ganados fuera de Papus: Teto da su XP ×multiplicadorAfuera (config/niveles.json).
CREATE TABLE IF NOT EXISTS celular_premios_afuera (
  premio_id  INTEGER PRIMARY KEY
);
-- Datos que deja la VM para el worker: invitaciones permanentes a Papus (general y de Némesis) y el enlace para
-- instalar la app de Teto en la cuenta.
CREATE TABLE IF NOT EXISTS papus_config (
  clave      TEXT PRIMARY KEY,
  valor      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS celular_prefs (
  papu_id        TEXT PRIMARY KEY,
  tema           TEXT NOT NULL DEFAULT 'neru',
  iconos         TEXT NOT NULL DEFAULT 'tema',
  actualizado_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS celular_perfiles (
  papu_id        TEXT PRIMARY KEY,
  shaulitas      INTEGER,
  tarjeta        TEXT,
  pedido_at      INTEGER NOT NULL DEFAULT 0,
  actualizado_at INTEGER NOT NULL DEFAULT 0
);
-- Índice parcial (9 dic. 2026): la VM pregunta cada pocos segundos por los perfiles pedidos; sin él recorría la tabla entera
-- en cada vuelta y las lecturas de D1 se acercaban al límite gratis de 5 millones al día.
CREATE INDEX IF NOT EXISTS celular_perfiles_pedidos ON celular_perfiles (pedido_at) WHERE pedido_at > actualizado_at;
-- Datos para dibujar la tarjeta del inicio en el teléfono, animada, con el mismo código del editor (10 dic. 2026). Los
-- deja la VM junto al PNG de celular_perfiles, que queda de respaldo. Tabla aparte: D1 no agrega columnas con el esquema.
-- Latido del celular (12 dic. 2026, worker/src/celular/pulso.ts): una sola fila con la hora del último uso. La VM la
-- lee cada 10 s y solo consulta D1 a ritmo rápido si hubo uso en los últimos minutos.
CREATE TABLE IF NOT EXISTS celular_pulso (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS celular_dibujos (
  papu_id TEXT PRIMARY KEY,
  datos   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS celular_retos (
  papu_id        TEXT NOT NULL,
  juego          TEXT NOT NULL,
  dia            TEXT NOT NULL,
  intentos       TEXT NOT NULL DEFAULT '[]',
  resuelto       INTEGER NOT NULL DEFAULT 0,
  actualizado_at INTEGER NOT NULL,
  PRIMARY KEY (papu_id, juego, dia)
);

CREATE TABLE IF NOT EXISTS celular_premios (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  papu_id    TEXT NOT NULL,
  juego      TEXT NOT NULL,
  dia        TEXT NOT NULL,
  intentos   INTEGER NOT NULL,
  aciertos   INTEGER NOT NULL,
  creado_at  INTEGER NOT NULL,
  aplicado   INTEGER NOT NULL DEFAULT 0,
  xp         INTEGER,
  UNIQUE (papu_id, juego, dia)
);
CREATE INDEX IF NOT EXISTS celular_premios_pendientes ON celular_premios (aplicado, id);

-- Pedidos de las apps del celular que necesitan los datos del bot (Mi tarjeta, Tienda, Mochila, Donar, Roles, Comercio…):
-- la pagina deja el pedido (app, accion, datos), Neru lo toma (estado 'tomado'), lo resuelve con las mismas reglas que
-- los comandos y deja el resultado (estado 'listo' o 'error'). La pagina lo lee por id; el bot borra los viejos.
CREATE TABLE IF NOT EXISTS celular_pedidos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  papu_id    TEXT NOT NULL,
  nombre     TEXT NOT NULL,
  app        TEXT NOT NULL,
  accion     TEXT NOT NULL,
  datos      TEXT NOT NULL DEFAULT 'null',
  estado     TEXT NOT NULL DEFAULT 'pendiente',
  resultado  TEXT,
  creado_at  INTEGER NOT NULL,
  hecho_at   INTEGER
);
CREATE INDEX IF NOT EXISTS celular_pedidos_pendientes ON celular_pedidos (estado, id);

-- 🃏 Memorize del celular (GyroP, 23 nov. 2026; worker/src/celular/memorize.ts): el mazo de cada partida vive aquí y
-- la página solo ve las cartas que voltea. abierta = posición de la primera carta del intento (-1 = ninguna).
-- 28 nov. 2026: tamaños (tamano), reloj del servidor (primer_at → terminado_at) y retos (reto_id, rol). La tabla vieja
-- (celular_memorize, sin esas columnas) se reemplaza: solo tenía partidas sueltas.
DROP TABLE IF EXISTS celular_memorize;
CREATE TABLE IF NOT EXISTS celular_memo (
  id           TEXT PRIMARY KEY,
  papu_id      TEXT NOT NULL,
  tamano       TEXT NOT NULL,
  cartas       TEXT NOT NULL,
  hechas       TEXT NOT NULL DEFAULT '[]',
  abierta      INTEGER NOT NULL DEFAULT -1,
  intentos     INTEGER NOT NULL DEFAULT 0,
  primer_at    INTEGER,
  creado_at    INTEGER NOT NULL,
  terminado_at INTEGER,
  reto_id      TEXT,
  rol          TEXT
);
CREATE INDEX IF NOT EXISTS celular_memo_papu ON celular_memo (papu_id, creado_at);
CREATE UNIQUE INDEX IF NOT EXISTS celular_memo_reto ON celular_memo (reto_id, rol);

-- Retos contrarreloj del Memorize (28 nov. 2026): el mismo tablero (cartas) para los dos. cobrada / cobrada_rival =
-- Neru ya cobró la apuesta a cada uno; pagada = ya pagó o devolvió; avisada = 1 reto avisado en #general, 2 resultado.
CREATE TABLE IF NOT EXISTS celular_memo_retos (
  id               TEXT PRIMARY KEY,
  retador          TEXT NOT NULL,
  rival            TEXT NOT NULL,
  nombre_retador   TEXT NOT NULL,
  nombre_rival     TEXT NOT NULL,
  tamano           TEXT NOT NULL,
  cartas           TEXT NOT NULL,
  apuesta          INTEGER NOT NULL DEFAULT 0,
  estado           TEXT NOT NULL,
  tiempo_retador   INTEGER,
  intentos_retador INTEGER,
  tiempo_rival     INTEGER,
  intentos_rival   INTEGER,
  ganador          TEXT,
  motivo           TEXT,
  creado_at        INTEGER NOT NULL,
  vence_at         INTEGER NOT NULL,
  actualizado_at   INTEGER NOT NULL,
  cobrada          INTEGER NOT NULL DEFAULT 0,
  cobrada_rival    INTEGER NOT NULL DEFAULT 0,
  pagada           INTEGER NOT NULL DEFAULT 0,
  avisada          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS celular_memo_retos_papus ON celular_memo_retos (retador, rival, estado);
CREATE INDEX IF NOT EXISTS celular_memo_retos_pendientes ON celular_memo_retos (estado, cobrada, pagada, avisada);

-- Juegos repetibles del celular (28 nov. 2026; worker/src/celular/juegos.ts): Busca-baguettes, Ahorcado, Rompecabezas y
-- Conecta 4. secreto = lo que la página no puede ver (las baguettes, la palabra, el tablero inicial); estado = lo visible.
CREATE TABLE IF NOT EXISTS celular_juegos (
  id           TEXT PRIMARY KEY,
  papu_id      TEXT NOT NULL,
  juego        TEXT NOT NULL,
  nivel        TEXT NOT NULL,
  secreto      TEXT NOT NULL,
  estado       TEXT NOT NULL,
  creado_at    INTEGER NOT NULL,
  terminado_at INTEGER
);
CREATE INDEX IF NOT EXISTS celular_juegos_papu ON celular_juegos (papu_id, creado_at);

-- Bodas para el celular (GyroP, 1 dic. 2026; worker/src/celular/bodas.ts): Neru deja quién está casado con quién y
-- los números de su beneficio (Gumi: vida más en el Ahorcado; Anon: segundos menos en los retos de Memorize).
CREATE TABLE IF NOT EXISTS celular_bodas (
  papu_id TEXT PRIMARY KEY,
  bot     TEXT NOT NULL,
  hasta   INTEGER NOT NULL,
  valores TEXT NOT NULL DEFAULT '{}'
);
