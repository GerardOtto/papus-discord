---
description: Instala el informe de canales (repo privado papus-informes, llave de despliegue en el servidor y timer) para la revisión automática de Claude
---

# Instalar el informe de canales

Objetivo: que el servidor de los bots suba tres veces al día (9:00, 15:00 y 21:00 de Chile) el informe de
`npm run informe` a un repo **privado** de GitHub, `GerardOtto/papus-informes`, que lee la revisión automática de Claude
(Claude Duet). Contexto y decisiones: `config/informe.json`, `src/review/informe.ts`, `scripts/informe.ts` y
`nube/LEEME.md` → "Informe de canales".

Reglas para esta tarea:
- El informe tiene nombres reales y mensajes de los Papus: el repo de informes **siempre privado**. Nunca subir informes
  a papus-discord (es público).
- No imprimir ni copiar tokens del `.env` ni la llave privada. Solo se muestra la llave **pública**.
- Antes de un paso que reinicia los bots (`nube\nube.cmd subir`) o que usa `sudo` en el servidor, avisarle a GyroP en
  una línea qué vas a hacer y esperar su sí.
- Los bots corren en el servidor de la nube; la conexión SSH está en `nube/conexion.json` (`host`, `usuario`, `llave`,
  `puerto`). Para comandos sueltos: `ssh -i <llave> -p <puerto> <usuario>@<host> "<comando>"`.

Pasos (marcar cada uno al terminar y parar si algo falla):

0. **Revisar el código.** Si el PR "Informe de canales para la revisión automática" (rama `informe-canales`) no está
   fusionado: `git fetch origin informe-canales && git checkout informe-canales`, luego `npm run typecheck` y
   `npm test -- informe`. Si fallan, corregir en esa rama. Fusionarlo es decisión de GyroP: preguntarle.
1. **Repo privado.** `gh auth status`; luego `gh repo view GerardOtto/papus-informes` y, si no existe,
   `gh repo create GerardOtto/papus-informes --private --add-readme --description "Informes privados de los canales del servidor"`.
   Confirmar que dice `"visibility": "PRIVATE"` con `gh repo view GerardOtto/papus-informes --json visibility`.
2. **Llave de despliegue en el servidor** (solo para ese repo):
   `ssh ... "test -f ~/.ssh/papus-informes || ssh-keygen -t ed25519 -N '' -f ~/.ssh/papus-informes -C papus-informes"`,
   leer `~/.ssh/papus-informes.pub` y agregarla con escritura:
   `gh api repos/GerardOtto/papus-informes/keys -f title="servidor de los bots" -f key="<llave pública>" -F read_only=false`.
3. **Clon en el servidor:**
   ```
   ssh ... "GIT_SSH_COMMAND='ssh -i ~/.ssh/papus-informes -o StrictHostKeyChecking=accept-new' git clone git@github.com:GerardOtto/papus-informes.git ~/papus/informes && git -C ~/papus/informes config core.sshCommand 'ssh -i ~/.ssh/papus-informes' && git -C ~/papus/informes config user.name 'Neru (informes)' && git -C ~/papus/informes config user.email informes@papus.invalid"
   ```
4. **`.env`:** agregar en el `.env` del PC `INFORMES_DIR=/home/<usuario>/papus/informes` (con el usuario de
   `nube/conexion.json`) y subir con `nube\nube.cmd subir` (sube el código del informe y el `.env`; **reinicia los
   bots**: pedir el sí de GyroP antes).
5. **Prueba:** `nube\nube.cmd npm informe --horas 8 --subir`. Debe decir "✔ subido al repo de informes" y verse un
   archivo nuevo en `informes/` con `gh api repos/GerardOtto/papus-informes/contents/informes --jq '.[].name'`.
   No abrir ni copiar el contenido del informe en el chat más allá de lo necesario para comprobar que salió.
6. **Timer** (usa `sudo` en el servidor: pedir el sí de GyroP antes): crear `papus-informe.service` y
   `papus-informe.timer` exactamente como en `nube/LEEME.md` → "Informe de canales", paso 6, y comprobar con
   `systemctl list-timers papus-informe.timer` que la próxima corrida es a las 9:00, 15:00 o 21:00.
7. **Cierre:** decirle a GyroP en una línea que quedó listo, para que se lo cuente a Claude en Claude Duet (así conecta
   papus-informes y deja armada la revisión de las 9, 15 y 21 h).
