# Sugerencias de Claude (11 dic. 2026)

Primera tanda, sacada de la documentación del repo (CLAUDE.md, docs/PLAN.md, nube/LEEME.md y .github/). Cuando lleguen
los informes de canales (`npm run informe`), las siguientes se basarán también en lo que pasa en el servidor. Cada una
respeta las reglas de CLAUDE.md (sobre todo la 1: nada pagado es azar). GyroP decide cuáles se hacen.

## 1. CI en cada PR (corrección)
Hoy el único workflow es el despliegue manual de la Plaza (`.github/workflows/plaza-preview.yml`). Un workflow que
corra `npm run typecheck`, `npm run worker:typecheck` y `npm test` en cada PR y en `main` evita fusionar con errores
(regla 9). Node 24, como pide `package.json`.

## 2. Aviso automático de compras de Ko-fi (monetización)
Sigue pendiente en CLAUDE.md. Al comprar una membresía, Teto agradece con una frase fija y confirma el rol (o avisa en
#registro-bots si Ko-fi no lo asignó). Un agradecimiento visible ayuda a vender sin dar ventajas con los bots ni azar.
Ver `docs/KOFI.md`.

## 3. Temporada 3 (update)
La temporada 2 («Navidad y los 7 pecados») termina el 6 ene. 2027 (PLAN §3.6). Conviene decidir ahora el tema, los
objetos y la fecha de apertura para que no quede un hueco sin temporada, y anunciarla en #novedades antes del cierre.

## 4. Corregir `nube/LEEME.md` (documentación)
El título dice "Oracle Always Free", pero según CLAUDE.md los bots corren en Google Cloud e2-micro desde el 23 oct.
2026. Poner Google Cloud como camino principal y dejar Oracle como alternativa.

## 5. Limpiar un pendiente del PLAN (documentación)
PLAN §3.6 dice que con las insignias «Fan de…» el arte de la temporada suma 9.850 y el paquete Tesoro (9.500) ya no
alcanza. Desde el rediseño del 13 nov. 2026 ya no se venden monedas (una sola, las Shaulitas). Confirmar si el pendiente
sigue vigente o borrarlo.
