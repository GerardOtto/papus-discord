# Íconos de rol personalizados (nivel 2 de mejoras del servidor, 9 dic. 2026).
# Discord los muestra junto al nombre (unos 20 px) y en el perfil; pide PNG/JPG de al menos 64x64 y menos de 256 KB.
# Solo se ve el ícono del rol MÁS ALTO que tenga uno, así que un Admin con membresía muestra la corona.
#   - Membresías: las insignias de Ko-fi (assets/kofi/badge_*.png, 512 px) reducidas a 256.
#   - 🛡️ Mod y ⭐ Fundador: las insignias de la colección (128 px, scripts/coleccion.ts).
#   - 👑 Admin: corona dorada nueva, mismo estilo (borde blanco, brillo, sombra).
# Salida: assets/servidor/iconos-rol/<rol>.png y vista_previa.png (simulación del chat de Discord).
# Uso: python scripts/iconos_rol.py
import os
import shutil

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "servidor", "iconos-rol")
os.makedirs(OUT, exist_ok=True)

MEMBRESIAS = [("puerro", "badge_1_puerro"), ("atun", "badge_2_atun"), ("baguette", "badge_3_baguette"),
              ("celular", "badge_4_celular"), ("triple-baka", "badge_5_triple_baka")]


def guardar(img: Image.Image, nombre: str) -> str:
    p = os.path.join(OUT, f"{nombre}.png")
    img.save(p, optimize=True)
    assert os.path.getsize(p) < 256 * 1024, f"{nombre} pesa más de 256 KB"
    return p


def corona() -> Image.Image:
    S = 1024  # se dibuja grande y se reduce (bordes suaves)
    capa = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    # Silueta: base + 3 picos con bolitas.
    cuerpo = [(150, 760), (110, 330), (330, 560), (512, 230), (694, 560), (914, 330), (874, 760)]
    base = (150, 740, 874, 880)
    bolas = [(110, 300, 62), (512, 190, 72), (914, 300, 62)]

    def silueta(dib: ImageDraw.ImageDraw, color, grow=0):
        pts = [(x + (grow if x > 512 else -grow if x < 512 else 0), y + (-grow if y < 700 else grow)) for x, y in cuerpo]
        dib.polygon(pts, fill=color)
        dib.rounded_rectangle((base[0] - grow, base[1] - grow, base[2] + grow, base[3] + grow), radius=40 + grow, fill=color)
        for x, y, r in bolas:
            dib.ellipse((x - r - grow, y - r - grow, x + r + grow, y + r + grow), fill=color)

    # Sombra
    sombra = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    silueta(ImageDraw.Draw(sombra), (0, 0, 0, 120), grow=30)
    sombra = sombra.transform((S, S), Image.AFFINE, (1, 0, 0, 0, 1, -24)).filter(ImageFilter.GaussianBlur(26))
    capa.alpha_composite(sombra)
    # Borde blanco y relleno dorado con degradado vertical.
    silueta(d, (255, 255, 255, 255), grow=30)
    mask = Image.new("L", (S, S), 0)
    silueta(ImageDraw.Draw(mask), 255)
    grad = Image.new("RGBA", (S, S))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        t = min(max((y - 150) / 750, 0), 1)
        a, b, c = (255, 228, 120), (245, 185, 66), (196, 120, 20)
        col = tuple(int(a[i] + (b[i] - a[i]) * t / 0.55) if t < 0.55 else int(b[i] + (c[i] - b[i]) * (t - 0.55) / 0.45) for i in range(3))
        gd.line([(0, y), (S, y)], fill=col + (255,))
    capa.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(capa)
    # Banda de la base más oscura con 3 gemas en los colores del canal.
    d.rounded_rectangle((170, 760, 854, 862), radius=32, fill=(214, 140, 30, 255))
    for x, col in [(300, (57, 197, 187)), (512, (255, 95, 162)), (724, (155, 108, 255))]:
        d.ellipse((x - 44, 767, x + 44, 855), fill=(255, 255, 255, 255))
        d.ellipse((x - 34, 777, x + 34, 845), fill=col + (255,))
        d.ellipse((x - 20, 785, x - 2, 803), fill=(255, 255, 255, 200))
    # Brillo arriba a la izquierda (recortado a la corona).
    brillo = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(brillo).ellipse((230, 450, 470, 560), fill=(255, 255, 255, 110))
    brillo = brillo.rotate(25, center=(350, 505)).filter(ImageFilter.GaussianBlur(6))
    bm = Image.new("L", (S, S), 0)
    bm.paste(brillo.getchannel("A"), (0, 0), mask)
    brillo.putalpha(bm)
    capa.alpha_composite(brillo)
    # Recorte centrado por el dibujo real (bbox) y margen.
    bb = capa.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    w, h = bb[2] - bb[0], bb[3] - bb[1]
    lado = int(max(w, h) * 1.06)
    lienzo = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    lienzo.alpha_composite(capa.crop(bb), ((lado - w) // 2, (lado - h) // 2))
    return lienzo.resize((256, 256), Image.LANCZOS)


rutas = {}
for nombre, src in MEMBRESIAS:
    im = Image.open(os.path.join(ROOT, "assets", "kofi", f"{src}.png")).convert("RGBA").resize((256, 256), Image.LANCZOS)
    rutas[nombre] = guardar(im, nombre)
for nombre in ("mod", "fundador"):
    dst = os.path.join(OUT, f"{nombre}.png")
    shutil.copyfile(os.path.join(ROOT, "assets", "coleccion", "insignias", f"{nombre}.png"), dst)
    rutas[nombre] = dst
rutas["admin"] = guardar(corona(), "admin")

# Vista previa: así se ve en el chat (tema oscuro), con el ícono a 20 px como en Discord.
filas = [("admin", "GyroP", "#F5B942"), ("mod", "Yukina", "#E5484D"), ("fundador", "Nyrex", "#FFD166"),
         ("triple-baka", "Piña", "#9B6CFF"), ("celular", "Wicho", "#E8D44D"), ("baguette", "kaffardlc", "#E91E63"),
         ("atun", "gilberto", "#E285B2"), ("puerro", "Papu nuevo", "#39C5BB")]
try:
    fuente = ImageFont.truetype("seguisb.ttf", 32)
    texto = ImageFont.truetype("segoeui.ttf", 30)
except OSError:
    fuente = texto = ImageFont.load_default()
ESC = 2  # se dibuja al doble para que se lea en pantalla
W, FILA = 1000, 66
prev = Image.new("RGBA", (W, 40 + FILA * len(filas) + 40 + 180), (49, 51, 56, 255))
d = ImageDraw.Draw(prev)
y = 30
for rol, nombre, color in filas:
    d.ellipse((30, y, 30 + 52, y + 52), fill=(88, 101, 242))
    d.text((100, y + 8), nombre, font=fuente, fill=color)
    x = 100 + d.textlength(nombre, font=fuente) + 10
    ic = Image.open(rutas[rol]).convert("RGBA").resize((20 * ESC, 20 * ESC), Image.LANCZOS)
    prev.alpha_composite(ic, (int(x), y + 8))
    d.text((x + 20 * ESC + 14, y + 10), "hoy 21:57", font=texto, fill=(148, 155, 164))
    y += FILA
y += 30
d.text((30, y), "Más grandes (se suben a 256 px):", font=texto, fill=(219, 222, 225))
y += 50
x = 30
for rol in ("admin", "mod", "fundador", "triple-baka", "celular", "baguette", "atun", "puerro"):
    ic = Image.open(rutas[rol]).convert("RGBA").resize((110, 110), Image.LANCZOS)
    prev.alpha_composite(ic, (x, y))
    x += 118
prev.save(os.path.join(OUT, "vista_previa.png"))
for k, v in rutas.items():
    print(k, os.path.getsize(v) // 1024, "KB")
