"""Normaliza renders F2nd «método actual» (cuerpo entero, 1400x2100) a un marco fijo para las tarjetas.

Problema (GyroP, 11 dic. 2026: «cuida el posicionamiento de los personajes en las tarjetas para que sea coherente y
armónico entre ellos»): el render encuadra todo el cuerpo, así que con un brazo arriba o un salto el personaje sale más
chico, y la tarjeta, que escala por la silueta, lo achica aún más. Aquí se busca la cara (la mancha de piel más grande
bajo el pelo, sin las manos) y se recorta un marco de MARCO_W x MARCO_H donde todas las caras miden lo mismo y quedan
a la misma altura. temporada2.ts dibuja estos marcos enteros (origen «f2nd:»), sin recortar a la silueta.

Uso: python scripts/normalizar_f2nd.py [--hoja] [--solo Teto,Miku]
     -> assets/coleccion/f2nd/<personaje>_<pose>.png y assets/coleccion/f2nd/caras.json (cara detectada por imagen)
     --hoja: hoja de revisión con la cara marcada en docs/propuestas/t3/caras.png
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(os.path.expanduser("~"), "Desktop", "Proyecto vocaloid", "3. Recursos", "Modelos 3D favoritos",
                   "1. Método actual (poses leídas del juego)")
UTAU = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "utau_mod", "sets")
OUT = os.path.join(ROOT, "assets", "coleccion", "f2nd")

MARCO_W, MARCO_H = 760, 620  # marco de salida: hasta la cadera, con aire para una mano levantada
CARA = 62  # tamaño de la cara (raíz del área de piel visible) en el marco
CARA_Y = 175  # altura del centro de la cara en el marco

# Fuentes: carpeta -> (id de personaje en el bot, prefijo de archivo)
CARPETAS = {
    "Teto": ("teto", "Teto_"), "Miku": ("miku", "Miku_"), "Luka": ("luka", "Luka_"), "Neru": ("neru", "Neru_"),
    "Rin": ("rin", "Rin_"), "Len": ("len", "Len_"), "Kaito": ("kaito", "Kaito_"), "Meiko": ("meiko", "Meiko_"),
    "Haku": ("haku", "Haku_"), "Luka Feedback": ("lukafeedback", "LukaFeedback_"),
    os.path.join("Gumi", "Megpoid GUMI 1400 (65 emociones)"): ("gumi", "Gumi_"),
}
# Trajes: carpeta -> (sufijo del id, separador). Senbonzakura: <Pj>_<Rin|Teto>_<pose> (pose leída de Rin o de Teto);
# Navidad: <Pj>_navidad_<pose>.
TRAJES = {"Senbonzakura": "senbon", "Navidad": "navidad"}
# De pie (prueba): versiones corregidas de algunas poses; reemplazan a la del personaje.
DE_PIE = {"Teto_nerd_de_pie.png": ("teto", "nerd"), "Teto_nerd2_de_pie.png": ("teto", "nerd2"),
          "Teto_pensando2_de_pie.png": ("teto", "pensando2"), "Teto_stop_de_pie.png": ("teto", "stop"),
          "Teto_corazon2_falda_corregida.png": ("teto", "corazon2"),
          "Rin_nerd_de_pie.png": ("rin", "nerd"), "Rin_nerd2_de_pie.png": ("rin", "nerd2"),
          "Rin_pensando2_de_pie.png": ("rin", "pensando2"), "Rin_stop_de_pie.png": ("rin", "stop")}
UTAU_BOTS = {"Defoko": "defoko", "Momo": "momo", "Tei": "tei", "Ruko": "rukomoderna", "AdachiRei": "adachireimoderna",
             "Gakupo20": "gakupo"}
# Corrección a mano por personaje (después de la medida de los ojos), si alguno queda desparejo en la fila de revisión.
ESCALA_PJ: dict = {
    "adachireimoderna": 1.007,
    "defoko": 0.954,
    "gakupo": 0.874,
    "gumi": 1.0,
    "gumiai": 0.9,
    "gumiaisv": 0.9,
    "gumidrunkard": 0.95,
    "gumidrunkardalt": 0.8,
    "gumipalecharm": 0.95,
    "gumiurban": 0.95,
    "gumiv3adult": 0.9,
    "gumiv3powersweet": 1.05,
    "gumiv3whisper": 1.2,
    "haku": 1.008,
    "hakunavidad": 1.1,
    "kaito": 0.765,
    "kaitosenbon": 0.85,
    "lensenbon": 0.95,
    "luka": 1.365,
    "lukafeedback": 0.846,
    "lukanavidad": 0.95,
    "lukasenbon": 1.3,
    "meiko": 1.33,
    "miku": 0.81,
    "mikunavidad": 0.95,
    "mikusenbon": 0.95,
    "momo": 0.893,
    "neru": 0.76,
    "nerunavidad": 0.9,
    "rin": 0.95,
    "rukomoderna": 1.235,
    "tei": 0.893,
    "teto": 0.893,
    "tetonavidad": 1.75,
    "tetosenbon": 0.95,
}
DY_PJ: dict = {"lukafeedback": 45, "defoko": 15, "gakupo": 25, "gumidrunkardalt": 20, "gumiurban": 25, "luka": -45, "lukasenbon": -45, "meiko": 25, "momo": -10, "nerunavidad": 15, "rukomoderna": 20, "tei": 20}  # px del marco que se sube la cara (positivo = el personaje baja)
# Módulos de GUMI elegidos por GyroP para las tarjetas (3 dic. 2026, Project Megpoid Module Pack): un render de
# cuerpo entero de cada uno (Escritorio, «Gumi/Project Megpoid (20 módulos)») y las 65 emociones de AI Megpoid (1494).
MEGPOID = {"1439_megpoid_gumi_v3_adult": "gumiv3adult", "1440_megpoid_gumi_v3_power_sweet": "gumiv3powersweet",
           "1441_megpoid_gumi_v3_whisper": "gumiv3whisper", "1488_urban_comfort": "gumiurban",
           "1490_pale_charm": "gumipalecharm", "1492_unaware_drunkard": "gumidrunkard",
           "1493_unaware_drunkard_alt": "gumidrunkardalt", "1494_ai_megpoid": "gumiai", "1495_ai_megpoid_sv": "gumiaisv",
           "1400_megpoid_gumi": "gumi"}
GUMI_1494 = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "cast_emociones", "gumi_f2nd_1494", "sak")
# AI Megpoid SV (1495): 9 poses del set de 1494 (11 dic. 2026, GyroP pidió otras poses que la del pack).
GUMI_1495 = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "cast_emociones", "gumi_f2nd_1495", "sak")
# Urban Comfort, Pale Charm y Unaware Drunkard con esas mismas 9 poses (11 dic. 2026, GyroP: «al menos 2 tarjetas más
# por cada chica nueva… y sus close-ups»): Diva-a-Render avatars/gumi_megpoid/gumi_f2nd_<n>.json.
GUMI_POSES = {"gumiai": GUMI_1494, "gumiaisv": GUMI_1495, **{pid: os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders",
              "output", "cast_emociones", f"gumi_f2nd_{n}", "sak") for n, pid in (("1488", "gumiurban"), ("1490",
              "gumipalecharm"), ("1492", "gumidrunkard"))}}
# Las del set de 65 de GUMI (otra cámara que el elenco, aunque las poses se llamen igual).
GUMI65 = {"gumi"} | set(GUMI_POSES)
# Verano (11 dic. 2026, GyroP: «extrae los módulos de traje de baño de F2nd»): Diva-a-Render tools/_verano, las
# mismas poses y cámara que el elenco (el cuerpo entero llena el cuadro igual), así que cada traje usa la medida de su
# personaje de base en esa pose (con traje de baño casi todo es piel y la medida de la cara no sirve).
VERANO = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "verano_set")
VERANO_PJ = {"miku": ("mikuverano", "miku"), "mikub": ("mikuverano2", "miku"), "rin": ("rinverano", "rin"),
             "rint": ("rinverano2", "rin"), "len": ("lenverano", "len"), "lenws": ("lenverano2", "len"),
             "luka": ("lukaverano", "luka"), "lukap": ("lukaverano2", "luka"), "meiko": ("meikoverano", "meiko"),
             "meikob": ("meikoverano2", "meiko"), "kaito": ("kaitoverano", "kaito"), "neru": ("neruverano", "neru"),
             "haku": ("hakuverano", "haku"), "teto": ("tetoverano", "teto")}
# Verano con objetos, sombreros y más poses (11 dic. 2026, GyroP: «poca variedad… una Luka con su Atún gigante… más
# sombreros… close-up»): Diva-a-Render tools/_verano/extra.py. Un objeto en la mano cambia el encuadre del cuerpo
# entero y muchas poses no están en el elenco, así que se encuadran por la cabeza que render_pair deja en
# <nombre>.head.json (hueso j_kao_wj y cuántos px miden 10 cm a esa distancia). La relación entre esa medida y el
# marco del elenco se calcula en cada pasada por personaje con VERANO_CALIB (las poses de verano_set rehechas con
# head.json), contra la cara medida del personaje de base en la misma pose.
VERANO_EXTRA = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "verano_extra")
MEIKO_SENBON_CABEZA = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "sakura_meiko_cabeza")
VERANO_CALIB = os.path.join(ROOT, "..", "Diva-a-Render", "DivaRenders", "output", "verano_calib")
REF_CARA = {"gumiurban": "gumi", "gumipalecharm": "gumi", "gumidrunkard": "gumi"}
# Marcos guardados al doble (11 dic. 2026): las chicas nuevas tienen tarjetas de primer plano que agrandan el marco.
HD = set(UTAU_BOTS.values()) | GUMI65 - {"gumi"} | {"gumidrunkardalt"}
# Corrección a mano por pose (revisada en las tiras de cabezas de Teto y Kaito, 11 dic. 2026): en estas poses todos
# tapan la cara igual (lentes, una mano) o la giran, y la medida de piel se equivoca en el mismo sentido para todos.
AJUSTE_POSE = {"nerd": 0.75, "nerd2": 0.74, "avergonzada": 0.85, "timida": 0.87, "llorando": 0.93, "sorprendida": 0.93,
               "negando": 0.95, "cansada": 1.18, "maldiciendo": 1.15, "corazon2": 1.05}
# Vista desde arriba: no sirve para el marco.
EXCLUIR = {"triste"}
# La cara no se detecta bien (una mano levantada pasa por cara, o el traje tapa casi toda la piel): fuera del marco.
EXCLUIR_PJ = {"meikosenbon"}
EXCLUIR_PAR = {("gumiai", p) for p in ("alerta", "saludando", "seria", "sorprendido", "enojado_3")} | \
    {("rinsenbon", p) for p in ("no", "nerd2", "timida", "corazon2")}


def fuentes(solo):
    out = {}
    for carpeta, (pid, pre) in CARPETAS.items():
        d = os.path.join(LIB, carpeta)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if f.startswith(pre) and f.endswith(".png"):
                pose = f[len(pre):-4]
                out[(pid, pose)] = os.path.join(d, f)
    for carpeta, suf in TRAJES.items():
        d = os.path.join(LIB, carpeta)
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            partes = f[:-4].split("_")
            if not f.endswith(".png") or len(partes) != 3:
                continue
            out[(partes[0].lower().replace("lukafeedback", "lukafeedback") + suf, partes[2])] = os.path.join(d, f)
    d = os.path.join(LIB, "Gumi", "Project Megpoid (20 módulos)")
    for f, pid in MEGPOID.items():
        if os.path.exists(os.path.join(d, f + ".png")):
            out[(pid, "modulo")] = os.path.join(d, f + ".png")
    for pid, carpeta in GUMI_POSES.items():
        for f in sorted(os.listdir(carpeta)) if os.path.isdir(carpeta) else []:
            if f.startswith("sak_") and f.endswith(".png"):
                out[(pid, f[4:-4])] = os.path.join(carpeta, f)
    for f, (pid, pose) in DE_PIE.items():
        p = os.path.join(LIB, "De pie (prueba)", f)
        if os.path.exists(p):
            out[(pid, pose)] = p
    for f in sorted(os.listdir(UTAU)) if os.path.isdir(UTAU) else []:
        if f.endswith(".png") and "_" in f:
            n, pose = f[:-4].split("_", 1)
            if n in UTAU_BOTS:
                out[(UTAU_BOTS[n], pose)] = os.path.join(UTAU, f)
    out = {k: v for k, v in out.items() if k[1] not in EXCLUIR and k[0] not in EXCLUIR_PJ and k not in EXCLUIR_PAR}
    if solo:
        out = {k: v for k, v in out.items() if k[0] in solo}
    return out


def piel(rgb):
    r, g, b = (rgb[..., i].astype(np.int16) for i in range(3))
    return (r > 150) & (r >= g) & (g >= b - 6) & (r - b > 18) & (r - b < 120) & (r - g < 75) & (r - g > 2)


def cara(img):
    """(cx, cy, tamaño) de la cara en píxeles de la imagen, o None."""
    a = np.asarray(img)
    alpha = a[..., 3] > 128
    ys, xs = np.nonzero(alpha)
    if not len(ys):
        return None
    top, bottom = ys.min(), ys.max()
    alto = bottom - top
    # Franja de la cabeza: hasta el 30 % del alto del cuerpo.
    lim = int(top + alto * 0.30)
    m = piel(a[..., :3]) & alpha
    m[lim:] = False
    # Separar manos y cuello de la cara: apertura.
    m = ndimage.binary_opening(m, iterations=3)
    lab, n = ndimage.label(m)
    if not n:
        return None
    # Centro de la cabeza: el medio de la silueta en la franja del 4 al 9 % (sin brazos levantados).
    b0, b1 = int(top + alto * 0.04), int(top + alto * 0.09)
    cols = np.nonzero(alpha[b0:b1].any(axis=0))[0]
    hx = (cols[0] + cols[-1]) / 2 if len(cols) else a.shape[1] / 2
    mejor = None
    for k in range(1, n + 1):
        yy, xx = np.nonzero(lab == k)
        area = len(yy)
        if area < 400:
            continue
        cy, cx = yy.mean(), xx.mean()
        # La cara tiene agujeros (ojos y boca) dentro de la piel; una mano no.
        y0, y1, x0, x1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
        comp = lab[y0:y1, x0:x1] == k
        hoyos = int(ndimage.binary_fill_holes(comp).sum() - comp.sum())
        # Puntaje: con ojos, grande, cerca del centro de la cabeza, y arriba.
        score = (area + 12 * hoyos) * (1 + (hoyos > 150) * 4) / (1 + (abs(cx - hx) / 160) ** 2) / (1 + max(0, (cy - top) / alto - 0.14) * 8)
        if mejor is None or score > mejor[0]:
            mejor = (score, cx, cy, area, (y0, x0), comp)
    if not mejor:
        return None
    _, cx, cy, area, (y0, x0), comp = mejor
    return float(cx), float(cy), float(np.sqrt(area)), None


def enmarcar(img, s, cx, cy, nombre, guardado=0.75):
    """Escala la imagen y la pega en el marco con la cara en (centro, CARA_Y); lo guarda al 75 % (570x465: la tarjeta lo
    dibuja a 430 px de alto como mucho). Verano lo guarda al 150 %: las tarjetas de primer plano lo agrandan (la
    tarjeta dibuja el marco entero a la altura que pide, así que el tamaño en píxeles no cambia el encuadre)."""
    w, h = round(img.width * s), round(img.height * s)
    im = img.resize((w, h), Image.LANCZOS)
    g = guardado / 0.75
    if g != 1:  # se arma directo al tamaño de guardado (sin pasar por el marco chico)
        w, h = round(img.width * s * guardado), round(img.height * s * guardado)
        im = img.resize((w, h), Image.LANCZOS)
        grande = Image.new("RGBA", (round(MARCO_W * guardado), round(MARCO_H * guardado)), (0, 0, 0, 0))
        grande.paste(im, (round((MARCO_W / 2 - cx * s) * guardado), round((CARA_Y - cy * s) * guardado)), im)
        grande.save(os.path.join(OUT, f"{nombre}.png"), optimize=True)
        return grande.resize((MARCO_W, MARCO_H), Image.LANCZOS)
    marco = Image.new("RGBA", (MARCO_W, MARCO_H), (0, 0, 0, 0))
    marco.paste(im, (round(MARCO_W / 2 - cx * s), round(CARA_Y - cy * s)), im)
    marco.resize((MARCO_W * 3 // 4, MARCO_H * 3 // 4), Image.LANCZOS).save(os.path.join(OUT, f"{nombre}.png"), optimize=True)
    return marco


def _cabeza(path):
    """(x, y de j_kao_wj, px por 10 cm) en píxeles de la imagen de tamaño completo, o None."""
    hj = path[:-4] + ".head.json"
    if not os.path.exists(hj):
        return None
    h = json.load(open(hj, encoding="utf-8"))
    k = 1400 / h["size"][0]  # la calibración puede ser un render chico
    return h["kao"][0] * k, h["kao"][1] * k, h["px10cm"] * k


def calibracion(tf):
    # Calibración por personaje de base: dónde cae la cara medida respecto de la cabeza (en unidades de 10 cm) y la
    # escala del marco por px de 10 cm, medianas sobre sus poses (cada una ruidosa por la medida de piel).
    cal = {}
    for f in sorted(os.listdir(VERANO_CALIB)) if os.path.isdir(VERANO_CALIB) else []:
        t, _, pose = f[:-4].partition("_")
        if not f.endswith(".png") or t not in VERANO_PJ:
            continue
        base = VERANO_PJ[t][1]
        c = _cabeza(os.path.join(VERANO_CALIB, f))
        if c is None or (base, pose) not in tf:
            continue
        s, cx, cy = tf[(base, pose)]
        kx, ky, p = c
        cal.setdefault(base, []).append(((cx - kx) / p, (cy - ky) / p, s * p))
    return {b: tuple(float(np.median([v[i] for v in vs])) for i in range(3)) for b, vs in cal.items()}


def por_cabeza(img_path, head_path, base, vpid, med):
    """(img, s, cx, cy) encuadrado por la cabeza de head_path con la calibración de su personaje de base, o None."""
    c = _cabeza(head_path)
    if c is None or base not in med:
        return None
    kx, ky, p = c
    ax, ay, sp = med[base]
    s = sp / p * ESCALA_PJ.get(vpid, 1.0)
    return Image.open(img_path).convert("RGBA"), s, kx + ax * p, ky + ay * p - DY_PJ.get(vpid, 0) / s


def verano_extra(tf, solo, med):
    """Marcos de VERANO_EXTRA encuadrados por la cabeza: [((vpid, pose), (img, s, cx, cy))]."""
    if not os.path.isdir(VERANO_EXTRA):
        return []
    out = []
    for f in sorted(os.listdir(VERANO_EXTRA)):
        t, _, pose = f[:-4].partition("_")
        if not f.endswith(".png") or t not in VERANO_PJ:
            continue
        vpid, base = VERANO_PJ[t]
        if solo and vpid not in solo:
            continue
        r = por_cabeza(os.path.join(VERANO_EXTRA, f), os.path.join(VERANO_EXTRA, f), base, vpid, med)
        if r is None:
            print(f"✘ verano sin cabeza o sin calibración: {f}", file=sys.stderr)
            continue
        out.append(((vpid, pose), r))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo")
    ap.add_argument("--hoja", action="store_true")
    a = ap.parse_args()
    solo = set(a.solo.split(",")) if a.solo else None
    verano = {}
    for f in sorted(os.listdir(VERANO)) if os.path.isdir(VERANO) else []:
        t, _, pose = f[:-4].partition("_")
        # «emocionada» de Navidad/verano es otra pose que la del elenco (salto con el brazo arriba): la medida no sirve.
        if f.endswith(".png") and t in VERANO_PJ and pose not in EXCLUIR | {"emocionada"} and (not solo or VERANO_PJ[t][0] in solo):
            verano[(VERANO_PJ[t][0], pose)] = (VERANO_PJ[t][1], os.path.join(VERANO, f))
    if solo:
        solo |= {b for b, _ in verano.values()}
    os.makedirs(OUT, exist_ok=True)
    caras_p = os.path.join(OUT, "caras.json")
    caras = json.load(open(caras_p, encoding="utf-8")) if os.path.exists(caras_p) and solo else {}
    hoja = []
    tf = {}
    src = fuentes(solo)
    # Tamaño de cara por personaje: la mediana de sus poses (una pose suelta con la cara girada o tapada no lo
    # cambia); cada pose se escala según su propia cara relativa a esa mediana solo si se aleja poco.
    det = {}
    for (pid, pose), path in src.items():
        img = Image.open(path).convert("RGBA")
        c = cara(img)
        if c is None:
            print(f"✘ sin cara: {pid} {pose}", file=sys.stderr)
            continue
        det[(pid, pose)] = (img, c)
    # Por personaje: la mediana de la cara medida (área de piel). Cada pose se escala según su propia cara, acotada a
    # ±12 % de esa mediana (la cara medida cambia con el giro de la cabeza o una mano delante). La medida depende de
    # cuánta piel deja ver cada modelo (flequillo, cuello, escote): ESCALA_PJ y DY_PJ la corrigen por personaje.
    por_pj = {}
    for (pid, _), (_, c) in det.items():
        por_pj.setdefault(pid, []).append(c[2])
    # La cámara de cada pose es la misma para todos los personajes (encuadre del cuerpo entero), así que lo que achica
    # una pose (un brazo arriba, un salto) es parecido en todos: el factor de cada pose es la mediana, entre los
    # personajes que la tienen, de su cara en esa pose sobre la de siempre. Una medida suelta ruidosa no cuenta.
    # Las poses del set de 65 de GUMI tienen otra cámara aunque se llamen igual que las del elenco («saludando»).
    fam = lambda pid, pose: ("gumi65" if pid in GUMI65 else "elenco", pose)
    rel = {}
    for (pid, pose), (_, c) in det.items():
        rel.setdefault(fam(pid, pose), []).append(c[2] / float(np.median(por_pj[pid])))
    for (pid, pose), (img, (cx, cy, t, _o)) in sorted(det.items()):
        # Mismo modelo de GUMI y misma cámara: el tamaño de la cara es el de la GUMI de base (la medida de piel cambia
        # con el cuello y el flequillo de cada módulo y agrandaba Pale Charm y Unaware Drunkard, 11 dic. 2026).
        ref = REF_CARA.get(pid, pid) if REF_CARA.get(pid) in por_pj else pid
        med = float(np.median(por_pj[ref]))
        rp = rel[fam(pid, pose)]
        f = float(np.median(rp)) if len(rp) >= 3 else t / med
        d = med * min(max(f, 0.75), 1.35)  # la cámara de «orgullosa» queda ~25 % más cerca
        s = CARA / d * ESCALA_PJ.get(pid, 1.0) * (AJUSTE_POSE.get(pose, 1.0) if pid not in GUMI65 else 1.0)
        cy -= DY_PJ.get(pid, 0) * med / CARA
        tf[(pid, pose)] = (s, cx, cy)
        marco = enmarcar(img, s, cx, cy, f"{pid}_{pose}", guardado=1.5 if pid in HD else 0.75)
        caras[f"{pid}_{pose}"] = {"cx": round(cx), "cy": round(cy), "cara": round(d, 1)}
        if a.hoja:
            hoja.append((f"{pid}_{pose}", marco))
    for (vpid, pose), (base, path) in sorted(verano.items()):
        if (base, pose) not in tf:
            print(f"✘ verano sin medida de base: {vpid} {pose}", file=sys.stderr)
            continue
        s, cx, cy = tf[(base, pose)]
        s *= ESCALA_PJ.get(vpid, 1.0)
        cy -= DY_PJ.get(vpid, 0) / s * CARA / CARA
        marco = enmarcar(Image.open(path).convert("RGBA"), s, cx, cy, f"{vpid}_{pose}", guardado=1.5)
        det[(vpid, pose)] = None
        if a.hoja:
            hoja.append((f"{vpid}_{pose}", marco))
    med_cab = calibracion(tf)
    # Meiko Senbonzakura (11 dic. 2026, GyroP: «una tarjeta mítica con todo el elenco en Senbonzakura»): su cara no se
    # detecta con el kimono (EXCLUIR_PJ) y el kimono cambia el encuadre del cuerpo entero, así que se encuadra por la
    # cabeza (MEIKO_SENBON_CABEZA: las mismas poses rehechas chicas con head.json) y la calibración de Meiko.
    d_sb = os.path.join(LIB, "Senbonzakura")
    for f in sorted(os.listdir(d_sb)) if os.path.isdir(d_sb) and (not solo or "meikosenbon" in solo) else []:
        partes = f[:-4].split("_")
        if not (f.endswith(".png") and len(partes) == 3 and partes[0] == "Meiko") or partes[2] in EXCLUIR:
            continue
        r = por_cabeza(os.path.join(d_sb, f), os.path.join(MEIKO_SENBON_CABEZA, f), "meiko", "meikosenbon", med_cab)
        if r is None:
            print(f"✘ Meiko Senbonzakura sin cabeza: {f}", file=sys.stderr)
            continue
        marco = enmarcar(*r, f"meikosenbon_{partes[2]}")
        det[("meikosenbon", partes[2])] = None
        if a.hoja:
            hoja.append((f"meikosenbon_{partes[2]}", marco))
    for (vpid, pose), (img, s, cx, cy) in verano_extra(tf, solo, med_cab):
        marco = enmarcar(img, s, cx, cy, f"{vpid}_{pose}", guardado=1.5)
        det[(vpid, pose)] = None
        if a.hoja:
            hoja.append((f"{vpid}_{pose}", marco))
    if not solo:  # pasada completa: se quitan los marcos que ya no salen (poses excluidas después)
        hechos = {f"{pid}_{pose}.png" for (pid, pose) in det}
        for f in os.listdir(OUT):
            if f.endswith(".png") and f not in hechos:
                os.remove(os.path.join(OUT, f))
    json.dump(caras, open(caras_p, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"{len(det)} marcos en {OUT}")
    if a.hoja and hoja:
        W, H, cols = 180, 200, 10
        S = Image.new("RGB", (cols * W, ((len(hoja) + cols - 1) // cols) * (H + 14)), (40, 40, 48))
        d = ImageDraw.Draw(S)
        for k, (n, m) in enumerate(hoja):
            t = m.resize((W, H), Image.LANCZOS)  # (la hoja usa el marco a tamaño completo)
            x, y = (k % cols) * W, (k // cols) * (H + 14)
            S.paste(t, (x, y), t)
            d.line((x, y + CARA_Y * H / MARCO_H, x + W, y + CARA_Y * H / MARCO_H), fill=(255, 80, 80))
            d.text((x + 2, y + H), n[:28], fill=(255, 255, 255))
        dest = os.path.join(ROOT, "docs", "propuestas", "t3")
        os.makedirs(dest, exist_ok=True)
        S.save(os.path.join(dest, "caras.png"))


if __name__ == "__main__":
    main()
