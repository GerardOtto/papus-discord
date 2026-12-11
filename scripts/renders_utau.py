"""Renders F2nd («Método actual») de los modelos del UTAU Module Pack y de Gakupo 2.0 (Diva-a-Render, 11 dic. 2026)
para la colección y los banners.

Entrada: Diva-a-Render/DivaRenders/output/utau_mod/sets/<Modelo>_<reaccion>.png (1400x2100, cuerpo entero;
pairs/utau_mod/sets/run.sh). Salida:
  assets/coleccion/renders/<bot>_<reaccion>.png   busto 1024x1024, nombres de la colección (fondos de tarjeta,
                                                   scripts/temporada2.ts, origen "modelo:")
  assets/cumple/renders/<bot>_<pose>.png          600x630, parte de arriba (banner de cumpleaños; solo se usan si el
                                                   bot está en PERSONAJES_CUMPLE)
Uso: python scripts/renders_utau.py [--diva <carpeta sets>]
"""
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIVA = os.path.abspath(os.path.join(ROOT, "../Diva-a-Render/DivaRenders/output/utau_mod/sets"))

# Modelo de Diva-a-Render -> id del bot en las imágenes. Adachi Rei: «Clásica» = la de antes (adachirei_*),
# «Moderna» = la del pack (decisión de GyroP, 11 dic.). Ruko: la del pack queda como rukomoderna, igual que Adachi
# (sin «_»: el catálogo y el banner de cumpleaños separan bot y reacción por el primer «_»).
BOTS = {"Defoko": "defoko", "Momo": "momo", "Tei": "tei", "Ruko": "rukomoderna", "AdachiRei": "adachireimoderna",
        "Gakupo20": "gakupo"}
# Set de F2nd -> nombre en la colección (las 6 reacciones de los modelos nuevos) y en el banner de cumpleaños.
COLECCION = {"feliz": "feliz", "saludando": "saludando", "timida": "timido", "emocionada": "emocionado",
             "orgullosa": "presumido", "picara": "broma"}
CUMPLE = ["corazon", "corazon2", "emocionada", "orgullosa", "saludando"]


def recorte(img, alto, ancho_por_alto):
    """Parte de arriba del contenido visible: `alto` = fracción del alto del cuerpo; centrada en la cabeza."""
    x0, y0, x1, y1 = img.getchannel("A").getbbox()
    h = int((y1 - y0) * alto)
    w = int(h * ancho_por_alto)
    # Centro: la cabeza (franja de arriba), no el ancho total, que cambia con los brazos.
    cab = img.crop((x0, y0, x1, y0 + int((y1 - y0) * 0.12))).getchannel("A").getbbox()
    cx = x0 + (cab[0] + cab[2]) // 2 if cab else (x0 + x1) // 2
    top = y0 - int(h * 0.04)
    caja = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    caja.alpha_composite(img.crop((cx - w // 2, top, cx - w // 2 + w, top + h)))
    return caja


def main():
    src = sys.argv[sys.argv.index("--diva") + 1] if "--diva" in sys.argv else DIVA
    col = os.path.join(ROOT, "assets/coleccion/renders")
    cum = os.path.join(ROOT, "assets/cumple/renders")
    for modelo, bot in BOTS.items():
        n = 0
        for f2nd, nombre in COLECCION.items():
            p = os.path.join(src, f"{modelo}_{f2nd}.png")
            if not os.path.exists(p):
                print(f"  falta {p}")
                continue
            recorte(Image.open(p).convert("RGBA"), 0.50, 1.0).resize((1024, 1024), Image.LANCZOS).save(
                os.path.join(col, f"{bot}_{nombre}.png"), optimize=True)
            n += 1
        for pose in CUMPLE:
            p = os.path.join(src, f"{modelo}_{pose}.png")
            if os.path.exists(p):
                recorte(Image.open(p).convert("RGBA"), 0.62, 600 / 630).resize((600, 630), Image.LANCZOS).save(
                    os.path.join(cum, f"{bot}_{pose}.png"), optimize=True)
                n += 1
        print(f"ok {bot} ({n})")


if __name__ == "__main__":
    main()
