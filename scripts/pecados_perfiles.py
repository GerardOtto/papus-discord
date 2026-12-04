"""Fotos (1024) y banners (1360x480) de los anfitriones de los 7 pecados -> assets/bots/pecados/<bot>_avatar.png y
<bot>_banner.png, y una vista previa de cada perfil (como se ve en Discord) en <carpeta>/vista-previa/.

Fuentes: las imágenes de inspiración de GyroP (Desktop\\Inspo Pecados Mothy, y la de Riliane en Descargas) y, donde no
hay una ilustración que sirva, los renders 3D del motor (../Proyecto1/assets/characters, solo lectura). Nunca se mezclan
ilustración y render en una misma imagen.

Uso: python scripts/pecados_perfiles.py [bots]   (INSPO_DIR por defecto el escritorio; ENGINE_DIR ../Proyecto1)
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENGINE = os.path.abspath(os.path.join(ROOT, os.environ.get("ENGINE_DIR", "../Proyecto1")))
HOME = os.path.expanduser("~")
INSPO = os.environ.get("INSPO_DIR", os.path.join(HOME, "Desktop", "Inspo Pecados Mothy"))
OUT = os.path.join(ROOT, "assets", "bots", "pecados")
VISTA = os.path.join(INSPO, "vista-previa")
AV, BW, BH = 1024, 1360, 480


def inspo(nombre):
    return os.path.join(INSPO, nombre)


def render(carpeta, pose):
    return os.path.join(ENGINE, "assets", "characters", carpeta, f"{pose}.png")


# Recorte de ilustración: (archivo, cx, cy, lado) con cx, cy y lado en fracción (lado = fracción del lado menor).
# Banner de ilustración: (archivo, cx, cy, ancho) con ancho = fracción del ancho de la imagen que se usa.
# Render: ("render", carpeta, pose, color1, color2) sobre un degradado (y para el banner, la figura a la derecha).
SPEC = {
    "kaito": {
        "avatar": ("ilus", os.path.join(HOME, "Downloads", "The_Greedy_Judge.webp"), 0.44, 0.37, 0.49),
        "banner": ("ilus", os.path.join(HOME, "Downloads", "The_Greedy_Judge.webp"), 0.5, 0.40, 1.0),
    },
    "rin": {
        "avatar": None,  # ya está (Riliane, 25 nov.)
        "banner": ("ilus", os.path.join(HOME, "Downloads", "descargar (35).jpg"), 0.5, 0.33, 1.0),
    },
    "meiko": {
        "avatar": ("ilus", os.path.join(HOME, "Downloads", "The_Evil_Food_Eater.webp"), 0.443, 0.218, 0.18),
        "banner": ("ilus", os.path.join(HOME, "Downloads", "The_Evil_Food_Eater.webp"), 0.5, 0.30, 1.0),
    },
    "luka": {
        "avatar": ("ilus", os.path.join(HOME, "Downloads", "The_Madly_Envious_Tailor_T.webp"), 0.342, 0.262, 0.15),
        "banner": ("ilus", os.path.join(HOME, "Downloads", "The_Madly_Envious_Tailor_T.webp"), 0.5, 0.36, 1.0),
    },
    "gakupo": {
        "avatar": ("ilus", os.path.join(HOME, "Downloads", "Sateriasis_Venomania.webp"), 0.5, 0.5, 1.0),
        "banner": ("ilus", inspo("Linaje_de_Venomania.webp"), 0.5, 0.47, 1.0),
    },
    "gumi": {
        # Cuadros del PV de Judgment con capucha y máscara (los de los banners de /nemesis, assets/nemesis/pv/).
        "avatar": ("ilus", os.path.join(ROOT, "assets", "nemesis", "pv", "nemesis_cerca.png"), 0.25, 0.50, 0.92),
        "banner": ("ilus", os.path.join(ROOT, "assets", "nemesis", "pv", "nemesis_trono.png"), 0.5, 0.45, 0.92),
    },
    "miku": {
        "avatar": ("ilus", inspo("images.jpg"), 0.5, 0.5, 1.0),
        "banner": ("ilus", os.path.join(HOME, "Downloads", "3F3F3F3F3F3F3F_-_3F3F3F3F3F3F3F3F.webp"), 0.5, 0.36, 1.0),
    },
}


def recorte_cuadrado(path, cx, cy, lado):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    s = round(min(w, h) * lado)
    x = min(max(round(cx * w - s / 2), 0), w - s)
    y = min(max(round(cy * h - s / 2), 0), h - s)
    return im.crop((x, y, x + s, y + s)).resize((AV, AV), Image.LANCZOS)


def recorte_banner(path, cx, cy, ancho):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    cw = round(w * ancho)
    ch = round(cw * BH / BW)
    if ch > h:  # imagen muy apaisada: manda la altura
        ch = h
        cw = round(ch * BW / BH)
    x = min(max(round(cx * w - cw / 2), 0), w - cw)
    y = min(max(round(cy * h - ch / 2), 0), h - ch)
    return im.crop((x, y, x + cw, y + ch)).resize((BW, BH), Image.LANCZOS)


def degradado(w, h, c1, c2):
    """Degradado radial: c1 en el centro-derecha, c2 en los bordes."""
    fondo = Image.new("RGB", (w, h), c2)
    luz = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(luz)
    r = max(w, h) * 0.55
    cx, cy = w * 0.62, h * 0.45
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    luz = luz.filter(ImageFilter.GaussianBlur(max(w, h) * 0.18))
    return Image.composite(Image.new("RGB", (w, h), c1), fondo, luz)


def figura(carpeta, pose):
    im = Image.open(render(carpeta, pose)).convert("RGBA")
    return im.crop(im.getbbox())


def avatar_render(carpeta, pose, c1, c2):
    fig = figura(carpeta, pose)
    fw, fh = fig.size
    s = round(fw * 0.78)  # busto: cuadrado desde arriba del pelo
    x = round((fw - s) / 2)
    busto = fig.crop((x, 0, x + s, s)).resize((AV, AV), Image.LANCZOS)
    base = degradado(AV, AV, c1, c2).convert("RGBA")
    base.alpha_composite(busto)
    return base.convert("RGB")


def banner_render(carpeta, pose, c1, c2):
    fig = figura(carpeta, pose)
    escala = BH * 1.15 / fig.size[1]
    fig = fig.resize((round(fig.size[0] * escala), round(fig.size[1] * escala)), Image.LANCZOS)
    base = degradado(BW, BH, c1, c2).convert("RGBA")
    base.alpha_composite(fig, (round(BW * 0.70 - fig.size[0] / 2), round(BH * 0.06)))
    return base.convert("RGB")


def fuente(tam, negrita=False):
    for f in (("seguisb.ttf" if negrita else "segoeui.ttf"), "arial.ttf"):
        try:
            return ImageFont.truetype(f, tam)
        except OSError:
            pass
    return ImageFont.load_default()


def vista_previa(bot, nombre, avatar, banner, bio):
    """Tarjeta de perfil como en Discord: banner, foto redonda con borde, nombre y biografía."""
    W = 680
    bh = round(W * BH / BW)
    alto = bh + 90 + 26 * (bio.count("\n") + 6) + 40
    card = Image.new("RGB", (W, alto), (17, 18, 20))
    card.paste(banner.resize((W, bh), Image.LANCZOS), (0, 0))
    a = 150
    mask = Image.new("L", (a, a), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, a - 1, a - 1), fill=255)
    ImageDraw.Draw(card).ellipse((18, bh - a // 2 - 8, 18 + a + 16, bh + a // 2 + 8), fill=(17, 18, 20))
    card.paste(avatar.resize((a, a), Image.LANCZOS), (26, bh - a // 2), mask)
    d = ImageDraw.Draw(card)
    d.text((28, bh + a // 2 + 14), nombre, font=fuente(30, True), fill=(242, 243, 245))
    y = bh + a // 2 + 60
    caja = (20, y - 10, W - 20, alto - 20)
    d.rounded_rectangle(caja, 10, fill=(30, 31, 34))
    texto = "".join(ch if ord(ch) < 0x2000 or ch in "«»" else "" for ch in bio)
    lineas = []
    f = fuente(20)
    for parrafo in texto.split("\n"):
        actual = ""
        for palabra in parrafo.strip().split(" "):
            prueba = f"{actual} {palabra}".strip()
            if d.textlength(prueba, font=f) > W - 80:
                lineas.append(actual)
                actual = palabra
            else:
                actual = prueba
        lineas.append(actual)
    for i, l in enumerate(lineas):
        d.text((36, y + 4 + i * 26), l, font=f, fill=(219, 222, 225))
    card = card.crop((0, 0, W, min(alto, y + 30 + 26 * len(lineas))))
    card.save(os.path.join(VISTA, f"{bot}.png"))


# Fondos de tarjeta del 1.er lugar (rareza Milenario, 1000x340 en assets/coleccion/fondos/pecados/<bot>.png): la
# ilustración del banner con el personaje a la derecha (fracción `px` del ancho) y el lado izquierdo oscurecido para que
# se lean el avatar y los datos. (archivo, cara_x, cara_y, ancho del recorte, posición del personaje, alto de la cara).
FONDO = {
    "kaito": (os.path.join(HOME, "Downloads", "The_Greedy_Judge.webp"), 0.44, 0.30, 0.62, 0.72, 0.48),
    "rin": (os.path.join(HOME, "Downloads", "descargar (35).jpg"), 0.484, 0.29, 0.55, 0.72, 0.45),
    "meiko": (os.path.join(HOME, "Downloads", "The_Evil_Food_Eater.webp"), 0.44, 0.19, 0.50, 0.72, 0.28),
    "gumi": (os.path.join(ROOT, "assets", "nemesis", "pv", "nemesis_trono.png"), 0.515, 0.26, 0.55, 0.72, 0.30),
    "gakupo": (inspo("Linaje_de_Venomania.webp"), 0.568, 0.39, 0.60, 0.72, 0.38),
    "luka": (os.path.join(HOME, "Downloads", "The_Madly_Envious_Tailor_T.webp"), 0.328, 0.243, 0.55, 0.72, 0.25),
    "miku": (os.path.join(HOME, "Downloads", "3F3F3F3F3F3F3F_-_3F3F3F3F3F3F3F3F.webp"), 0.5, 0.31, 0.70, 0.72, 0.40),
}
# Fondos de más (GyroP, 25 nov. 2026): el ganador de la Lujuria se lleva dos (ya había un fondo «Venomania» a la venta).
FONDO_EXTRA = {
    "gakupo-2": (os.path.join(HOME, "Downloads", "6b3241766b2981c28e0db999e1ce7c88.jpg"), 0.60, 0.36, 1.0, 0.60, 0.40),
}
FW, FH = 1000, 340


def fondo(path, fx, fy, ancho, px, py):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    cw = round(w * ancho)
    ch = round(cw * FH / FW)
    x = min(max(round(fx * w - px * cw), 0), w - cw)
    y = min(max(round(fy * h - py * ch), 0), h - ch)
    img = im.crop((x, y, x + cw, y + ch)).resize((FW, FH), Image.LANCZOS).convert("RGBA")
    sombra = Image.new("L", (FW, FH), 0)
    d = ImageDraw.Draw(sombra)
    for i in range(FW):
        a = max(0.0, 1 - i / (FW * 0.62))
        d.line([(i, 0), (i, FH)], fill=round(175 * a ** 1.4))
    negro = Image.new("RGBA", (FW, FH), (8, 4, 10, 255))
    img.paste(negro, (0, 0), sombra)
    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(VISTA, exist_ok=True)
    bios = json.load(open(os.path.join(ROOT, "content", "perfiles-pecados.json"), encoding="utf8"))
    nombres = {"kaito": "Kaito · Gallerian", "rin": "Rin · Riliane", "meiko": "Meiko · Conchita", "gumi": "Gumi · Nemesis",
               "gakupo": "Gakupo · Venomania", "luka": "Luka · Kayo", "miku": "Miku · Margarita"}
    bots = [a for a in sys.argv[1:] if not a.startswith("--")] or list(SPEC)
    for bot in bots:
        s = SPEC[bot]
        ap = os.path.join(OUT, f"{bot}_avatar.png")
        if s["avatar"] is None:
            avatar = Image.open(ap).convert("RGB")
        elif s["avatar"][0] == "ilus":
            avatar = recorte_cuadrado(*s["avatar"][1:])
        else:
            avatar = avatar_render(*s["avatar"][1:])
        avatar.save(ap)
        b = s["banner"]
        banner = recorte_banner(*b[1:]) if b[0] == "ilus" else banner_render(*b[1:])
        banner.save(os.path.join(OUT, f"{bot}_banner.png"))
        vista_previa(bot, nombres[bot], avatar, banner, bios[bot])
        fd = os.path.join(ROOT, "assets", "coleccion", "fondos", "pecados")
        os.makedirs(fd, exist_ok=True)
        fondo(*FONDO[bot]).save(os.path.join(fd, f"{bot}.png"))
        for extra, spec in FONDO_EXTRA.items():
            if extra.startswith(f"{bot}-"):
                fondo(*spec).save(os.path.join(fd, f"{extra}.png"))
        print(f"{bot}: ok")


main()
