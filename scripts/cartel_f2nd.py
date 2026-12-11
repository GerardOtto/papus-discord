# Segundo cartel del servidor (9 dic. 2026): los 9 Vocaloids con renders de F2nd «Método actual»
# (../Proyecto1/assets/characters_f2nd/<bot>/<pose>.png, 1400x2100 de cuerpo entero), en grupo y cortados por los muslos
# para que las caras se lean a 240 px en la barra lateral. Escribe
# assets/servidor/cartel_servidor_f2nd.html; el PNG lo saca: node scripts/render-servidor.mjs banner2
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F2ND = os.path.join(ROOT, "..", "Proyecto1", "assets", "characters_f2nd")

# Cada pose de F2nd viene escalada distinto (todas llenan el mismo alto), así que la referencia es la CABEZA: se midió
# en cada PNG (coronilla sin coletas/moños/antenas → barbilla, y su centro x) y cada render se escala para que su cabeza
# mida lo de su fila. Más cerca = cabeza más grande, más abajo en el cuadro y dibujado encima (z por tamaño de cabeza).
# Filas: (alto de cabeza en px, y de la coronilla).
FILAS = {0: (165, 150), 1: (250, 330)}
# (bot, pose, centro x de la cabeza en el cartel, espejo, fila, (coronilla, barbilla, centro x) medidos en el PNG).
ELENCO = [
    ("rin", "emocionado", 190, False, 0, (230, 460, 600)),
    ("kaito", "saludando", 560, False, 0, (60, 300, 690)),
    ("haku", "neutral", 960, False, 0, (90, 330, 610)),
    ("meiko", "presumido", 1360, True, 0, (60, 350, 730)),
    ("len", "presumido", 1740, True, 0, (120, 460, 780)),
    ("miku", "saludando", 330, False, 1, (110, 380, 660)),
    ("luka", "presumido", 760, False, 1, (70, 420, 750)),
    ("neru", "riendo", 1170, True, 1, (110, 340, 810)),
    ("teto", "feliz", 1590, True, 1, (130, 400, 640)),
]

capas = []
for bot, pose, cx, espejo, fila, (coronilla, barbilla, hx) in ELENCO:
    cabeza, arriba = FILAS[fila]
    ruta = os.path.join(F2ND, bot, f"{pose}.png")
    s = cabeza / (barbilla - coronilla)
    mid = hx if not espejo else 1400 - hx
    left, tp = cx - mid * s, arriba - coronilla * s
    rel = os.path.relpath(ruta, os.path.join(ROOT, "assets", "servidor")).replace(os.sep, "/")
    cls = "back" if fila == 0 else "front"
    flip = "transform:scaleX(-1);" if espejo else ""
    capas.append((cabeza, f'  <img class="{cls}" src="{rel}" style="left:{left:.0f}px;top:{tp:.0f}px;width:{1400 * s:.0f}px;{flip}" alt="">'))
imgs = [html for _, html in sorted(capas, key=lambda c: c[0])]  # cabezas más chicas primero (quedan detrás)

html = f"""<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<!-- Cartel del servidor, versión F2nd (lo GENERA scripts/cartel_f2nd.py: editar allí). 1920x1080, 16:9.
     En la barra lateral se ve a ~240 px y Discord escribe el nombre arriba a la izquierda: sin texto propio.
     Render: node scripts/render-servidor.mjs banner2 -->
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{ width: 1920px; height: 1080px; overflow: hidden; }}
  body {{ position: relative; background: radial-gradient(ellipse 75% 70% at 50% 35%, #2b4a8f 0%, #1d2563 45%, #0d0f2e 100%); }}
  .rays {{ position: absolute; inset: 0; opacity: .35;
           background: repeating-conic-gradient(from 0deg at 50% 18%, rgba(255,255,255,.16) 0deg 6deg, transparent 6deg 18deg);
           -webkit-mask-image: radial-gradient(ellipse at 50% 18%, #000 10%, transparent 70%); }}
  .halo {{ position: absolute; left: 50%; top: 18%; width: 1400px; height: 900px; transform: translate(-50%, -50%);
           background: radial-gradient(closest-side, rgba(255,224,102,.35), rgba(255,95,162,.18) 55%, transparent); }}
  .dots {{ position: absolute; inset: 0; opacity: .18;
           background-image: radial-gradient(#fff 2px, transparent 2.5px); background-size: 48px 48px;
           -webkit-mask-image: linear-gradient(to bottom, #000, transparent 70%); }}
  img {{ position: absolute; }}
  .back {{ filter: drop-shadow(0 10px 16px rgba(0,0,0,.45)) brightness(.8) saturate(.9); }}
  .front {{ filter: drop-shadow(0 16px 26px rgba(0,0,0,.55)); }}
  .floor {{ position: absolute; left: 0; right: 0; bottom: 0; height: 260px;
            background: linear-gradient(to top, rgba(13,15,46,.85), transparent); }}
  .confeti span {{ position: absolute; width: 14px; height: 26px; border-radius: 3px; }}
  .strip {{ position: absolute; left: 0; right: 0; bottom: 0; height: 12px; display: flex; }}
  .strip span {{ flex: 1; }}
</style>
</head>
<body>
<div class="rays"></div>
<div class="halo"></div>
<div class="dots"></div>
<div class="confeti" id="confeti"></div>
<div class="cast">
{chr(10).join(imgs)}
</div>
<div class="floor"></div>
<div class="strip"><span style="background:#3b6fe0"></span><span style="background:#39c5bb"></span><span style="background:#e0587f"></span><span style="background:#e8d44d"></span><span style="background:#e285b2"></span></div>
<script>
  // Confeti en posiciones fijas (sin azar: el render es reproducible), detrás del elenco.
  const C = ["#39c5bb", "#ff5fa2", "#ffe066", "#9b6cff", "#ffffff"];
  let h = "";
  for (let i = 0; i < 46; i++) {{
    const x = (i * 211) % 1920, y = 20 + ((i * 97) % 420), r = (i * 47) % 180;
    h += `<span style="left:${{x}}px;top:${{y}}px;background:${{C[i % 5]}};transform:rotate(${{r}}deg);opacity:${{.55 + (i % 4) * .1}}"></span>`;
  }}
  document.getElementById("confeti").innerHTML = h;
</script>
</body>
</html>
"""
open(os.path.join(ROOT, "assets", "servidor", "cartel_servidor_f2nd.html"), "w", encoding="utf-8").write(html)
print("ok assets/servidor/cartel_servidor_f2nd.html")
