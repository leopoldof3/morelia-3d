"""Pinta el atlas de las tres figuras de papiroflexia:  python pinta.py <carpeta>
Diseño propio: plumas, flores y grecas en colores planos. Lee hojas.json (los dobleces de cada figura) y escribe pintado_color.png."""
import sys, os, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cartas import *
sal = sys.argv[-1]; H = json.load(open(f'{sal}/hojas.json')); S = 2; R = random.Random(1541)
NAR, COR, MAG, TUR, AMA, AZU, HUE, VER, VIN, MOR, CIE, NEG = '#f0861c', '#e4502f', '#b52a6c', '#18a99b', '#f6c51d', '#1c5fa8', '#f4ecdc', '#3c8f3f', '#5a1833', '#6a3f98', '#8fd0dc', '#1d1a22'


class Carta:
    def __init__(self, n, fondo):
        self.n = n; self.x, self.y, self.u0, self.v0, self.w, self.h = CARTAS[n]; self.im = Image.new('RGB', (int(self.w * PXM * S), int(self.h * PXM * S)), fondo); self.m = None
    def p(self, q): return [((u - self.u0) * PXM * S, (self.v0 + self.h - v) * PXM * S) for u, v in q]
    def poli(self, q, c):
        if self.m is None: ImageDraw.Draw(self.im).polygon(self.p(q), fill=c)
        else: k = Image.new('L', self.im.size, 0); ImageDraw.Draw(k).polygon(self.p(q), fill=255); self.im.paste(c, (0, 0), ImageChops.multiply(k, self.m))
    def linea(self, q, c, g):
        k = Image.new('L', self.im.size, 0); d = ImageDraw.Draw(k); P = self.p(q); w = max(1, int(g * PXM * S)); d.line(P, fill=255, width=w, joint='curve'); [d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255) for x, y in (P[0], P[-1])]
        self.im.paste(c, (0, 0), k if self.m is None else ImageChops.multiply(k, self.m))
    def zona(self, *polis):
        """Limita lo que se pinta a esos polígonos"""
        self.m = None
        if polis: self.m = Image.new('L', self.im.size, 0); d = ImageDraw.Draw(self.m); [d.polygon(self.p(q), fill=255) for q in polis]
    def degrada(self, q, a, b, c0, c1):
        """Relleno con degradado de c0 en a hasta c1 en b"""
        W, A = self.im.size; yy, xx = np.mgrid[0:A, 0:W]; u = xx / PXM / S + self.u0; v = self.v0 + self.h - yy / PXM / S; d = np.array(b) - a; t = np.clip(((u - a[0]) * d[0] + (v - a[1]) * d[1]) / (d @ d), 0, 1)[..., None]
        h = lambda x: np.array([int(x[i:i + 2], 16) for i in (1, 3, 5)]); im = Image.fromarray((h(c0) + (h(c1) - h(c0)) * t).astype(np.uint8)); k = Image.new('L', self.im.size, 0); ImageDraw.Draw(k).polygon(self.p(q), fill=255); self.im.paste(im, (0, 0), k if self.m is None else ImageChops.multiply(k, self.m))
    # ---- motivos
    def gira(self, q, x, y, a): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); return [(x + u * c - v * s, y + u * s + v * c) for u, v in q]
    def gota(self, x, y, a, l, w, c, c2=None):
        """Pétalo o pluma: punta en (x, y) y panza hacia a"""
        f = lambda l, w: self.gira([(l * t, w * math.sin(math.pi * t ** 1.5) * s) for s, r in ((1, range(17)), (-1, range(15, 0, -1))) for t in (i / 16 for i in r)], x, y, a); self.poli(f(l, w), c)
        if c2: x, y = x + .14 * l * math.cos(math.radians(a)), y + .14 * l * math.sin(math.radians(a)); self.poli(f(l * .68, w * .52), c2)
    def disco(self, x, y, r, c): self.poli([(x + r * math.cos(k * math.pi / 14), y + r * math.sin(k * math.pi / 14)) for k in range(28)], c)
    def flor(self, x, y, r, n, c, c2, cen, a=0):
        for k in range(n): self.gota(x, y, a + 360 * k / n, r, r * 1.35 / n * 1.35, c, c2)
        self.disco(x, y, r * .24, cen); self.disco(x, y, r * .11, VIN)
    def abanico(self, x, y, a0, a1, n, l, w, cs, r0=0., c2=None):
        for k in range(n): a = a0 + (a1 - a0) * k / max(1, n - 1); g = math.radians(a); self.gota(x + r0 * math.cos(g), y + r0 * math.sin(g), a, l * (1 - .10 * (k % 2)), w, cs[k % len(cs)], c2)
    def curva(self, P, n=40):
        P = [P[0], *P, P[-1]]; out = []
        for i in range(len(P) - 3):
            for j in range(n // (len(P) - 3) + 1): t = j / (n // (len(P) - 3)); out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*P[i:i + 4])))
        return out
    def greca(self, a, b, h, c, c2=None):
        """Xicalcoliuhqui: escalera y gancho cuadrado, repetido de a hacia b con altura h hacia la izquierda"""
        L = math.dist(a, b); n = max(1, round(L / (h * 1.45))); d = L / n; g = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])); s = h / 6
        if c2: self.poli(self.gira([(0, 0), (L, 0), (L, h), (0, h)], *a, g), c2)
        for k in range(n):
            q = [(0, 0), (d * .92, 0), (d * .92, s), (d * .74, s), (d * .74, 2 * s), (d * .56, 2 * s), (d * .56, 5.4 * s), (d * .04, 5.4 * s), (d * .04, 2.4 * s), (d * .32, 2.4 * s), (d * .32, 3.6 * s), (d * .19, 3.6 * s), (d * .19, 4.4 * s), (d * .42, 4.4 * s), (d * .42, 1.2 * s), (0, 1.2 * s)]; self.poli(self.gira([(u + k * d, v) for u, v in q], *a, g), c)
    def escamas(self, x0, x1, y0, y1, w, l, cs, borde, a=-90, raya=True):
        """Plumas en hileras traslapadas, de abajo hacia arriba"""
        f = 0; y = y0
        while y < y1 + l:
            for k in range(int((x1 - x0) / w) + 3):
                x = x0 + (k - .5 * (f % 2)) * w; c = cs[(f * 2 + k) % len(cs)] if len(cs) > 3 else cs[f % len(cs)]
                for e, co in ((1, borde), (.84, c)): self.poli([(x - w / 2 * e, y + l), *[(x - w / 2 * e * math.cos(math.pi * i / 12), y + l * .42 - l * .42 * e * math.sin(math.pi * i / 12)) for i in range(13)], (x + w / 2 * e, y + l)], co)
                if raya: self.linea([(x, y + l * .20), (x, y + l * .75)], borde, .010)
            y += l * .52; f += 1
    def dobleces(self, claro=HUE, g=.010):
        """Costuras: hilo oscuro con filo claro a un lado, más desgaste"""
        self.m = None; k = Image.new('L', self.im.size, 0); d = ImageDraw.Draw(k); k2 = Image.new('L', self.im.size, 0); d2 = ImageDraw.Draw(k2); w = max(1, int(g * PXM * S))
        for q in H.get(self.n, []): P = self.p([(u, v) for u, v in q]); P.append(P[0]); d.line(P, fill=105, width=w); d2.line([(x + w, y + w) for x, y in P], fill=45, width=w)
        self.im.paste(claro, (0, 0), k2); self.im.paste(NEG, (0, 0), k)
    def pega(self, at):
        a = np.asarray(self.im.resize((int(self.w * PXM), int(self.h * PXM)), Image.LANCZOS)).astype(float); q, t = a.shape[:2]; r = np.random.default_rng(len(self.n)); n = Image.fromarray((r.random((q // 24 + 2, t // 24 + 2)) * 255).astype(np.uint8)).resize((t, q), Image.BICUBIC); a *= (.93 + .10 * np.asarray(n) / 255)[..., None] * (1 + .02 * r.standard_normal((q, t)))[..., None]
        im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); y = T - self.y - q
        for e in (5, 3, 1): at.paste(im.resize((t + 2 * e, q + 2 * e)), (self.x - e, y - e))       # margen para las reducciones
        at.paste(im, (self.x, y))


ALA, BAJA = [(.0, 1.20), (.28, 1.80), (1.70, 3.1), (2.27, 3.1), (2.27, 2.6), (1.22, 1.29), (.94, 1.20)], [(0, 1.20), (.93, 1.22), (1.06, 1.08), (.46, .06), (0, .06)]
borde_ala = [(.30, 1.76), (1.70, 3.04), (2.20, 2.99), (2.18, 2.66), (1.20, 1.33), (.94, 1.24)]


def ala_mariposa(C, frente):
    O = (.02, 1.30); f1, f2, f3 = (AMA, NAR, MAG) if not frente else (CIE, TUR, AZU)
    C.zona(ALA); C.degrada(ALA, (.1, 1.3), (1.15, 2.1), f1, f2); C.degrada([(.9, 1.0), (.55, 2.4), (1.6, 3.2), (2.4, 3.2), (2.4, 2.3)], (1.05, 2.0), (2.1, 2.95), f2, f3)
    # venas de la monarca y, entre ellas, plumas
    rumbos = [58, 50, 42, 34, 26]; cs = [(HUE, TUR), (VIN, AMA), (HUE, COR), (VIN, AMA)] if not frente else [(HUE, MAG), (AZU, AMA), (HUE, NAR), (AZU, AMA)]
    for i, a in enumerate((54, 46.5, 38.5, 30)):
        for j, (r, l, w) in enumerate(((.42, .62, .055), (1.08, .66, .085), (1.80, .60, .085))): g = math.radians(a); C.gota(O[0] + r * math.cos(g), O[1] + r * math.sin(g), a, l * (1 - .05 * i), w, *cs[(i + j) % 4])
    for a in rumbos: g = math.radians(a); C.linea([(O[0] + r * math.cos(g), O[1] + r * math.sin(g)) for r in (.1, 1, 2, 2.9)], VIN if not frente else AZU, .016)
    # orilla oscura con puntos claros
    C.linea(borde_ala + [(.03, 1.24), (.30, 1.76)], VIN if not frente else '#123a6b', .20)
    for a, b in zip(borde_ala[:-1], borde_ala[1:]):
        L = math.dist(a, b); n = max(1, round(L / .115)); nx, ny = (b[1] - a[1]) / L, -(b[0] - a[0]) / L
        for k in range(n): t = (k + .5) / n; C.disco(a[0] + (b[0] - a[0]) * t + nx * .045, a[1] + (b[1] - a[1]) * t + ny * .045, .022 if k % 2 else .032, HUE if k % 2 else AMA)
    # ala baja: flor y greca
    q = BAJA; C.zona(q); C.degrada(q, (.1, 1.2), (.6, .2), TUR if not frente else NAR, AZU if not frente else MAG); C.abanico(.04, 1.16, -84, -14, 7, .92, .075, [HUE, AMA, COR] if not frente else [HUE, AMA, TUR], .10); C.flor(.60, .86, .24, 8, MAG if not frente else HUE, COR if not frente else CIE, AMA, 10); C.flor(.36, .42, .15, 7, HUE, NAR, AMA)
    C.linea([(.94, 1.22), (1.02, 1.09), (.44, .13), (.15, .13)], AZU if not frente else VIN, .15); C.greca((.45, .15), (1.00, 1.06), .085, AMA)
    C.zona()


def mariposa():
    f, a, c = Carta('mariposa_frente', AZU), Carta('mariposa_atras', NAR), Carta('mariposa_canto', AZU); ala_mariposa(f, True); ala_mariposa(a, False)
    for X in (f, a): X.zona([(0, 1.23), (.115, 1.23), (.13, .84), (.02, 0), (0, 0)]); X.poli([(0, 2), (.3, 2), (.3, 0), (0, 0)], VIN); [X.poli([(0, y), (.2, y + .05), (.2, y + .09), (0, y + .04)], AMA if k % 2 else COR) for k, y in enumerate(np.arange(.12, 1.2, .11))]; X.zona(); X.dobleces()
    c.degrada([(-1, 0), (1, 0), (1, 3.2), (-1, 3.2)], (0, .1), (0, 3.0), AZU, COR); c.degrada([(-1, 1.22), (1, 1.22), (1, 3.2), (-1, 3.2)], (0, 1.25), (0, 3.0), AMA, COR); return f, a, c


def buho():
    F, A, L = Carta('buho_frente', MOR), Carta('buho_atras', MOR), Carta('buho_lado', MOR); pl = [TUR, AZU, MOR, MAG]
    for X in (A, L): X.escamas(X.u0, X.u0 + X.w, -.05, 3.1, .24, .34, pl, NEG)
    # pecho en dos paños: escamas a los lados y al centro un ramo sobre fondo cálido
    F.escamas(0, 1.35, -.05, 2.2, .20, .30, [MAG, MOR, AZU, COR], NEG); pecho = [(0, 2.12), (.42, 2.10), (.62, 1.45), (.50, .55), (.30, -.05), (0, -.05)]; F.zona(pecho); F.degrada(pecho, (0, 2.0), (0, .1), AMA, COR); F.linea([(.42, 2.12), (.62, 1.45), (.50, .55), (.30, -.05)], VIN, .07)
    F.linea([(0, .1), (0, 1.5)], VER, .05)
    for y, l in ((.30, .40), (.62, .46), (.95, .38)): F.gota(0, y, 38, l, .075, VER, TUR); F.gota(0, y + .13, 8, l * .7, .05, TUR, HUE)
    F.flor(0, 1.52, .34, 10, HUE, MAG, AMA, 18); F.flor(.30, 1.10, .13, 7, MAG, HUE, AMA); F.flor(.27, .50, .12, 7, HUE, COR, AMA); F.flor(.37, 1.82, .10, 6, TUR, HUE, AMA)
    # rostro: disco de plumas alrededor del ojo
    cara = [(1.28, 3.0), (0, 2.14), (0, 2.02), (1.05, 2.12), (1.05, 2.24)]; F.zona(cara); F.poli([(0, 1.9), (1.4, 1.9), (1.4, 3.1), (0, 3.1)], HUE); ox, oy = .66, 2.415
    F.abanico(ox, oy, 0, 345, 24, .60, .042, [NAR, HUE, MAG], .13, None); F.disco(ox, oy, .205, NEG); F.disco(ox, oy, .180, AMA); F.disco(ox, oy, .125, NAR); F.disco(ox, oy, .085, NEG); F.disco(ox - .03, oy + .035, .024, HUE)
    # frente: penacho claro que baja al pico, con greca en la ceja
    tapa = [(1.28, 3.02), (0, 2.985), (0, 2.13)]; F.zona(tapa); F.poli([(0, 2), (1.4, 2), (1.4, 3.1), (0, 3.1)], VIN)
    for k in range(7):
        for j in range(4): x = .045 + .17 * k + .085 * (j % 2); F.gota(x, 2.40 + .16 * j + x * .30, 62 - 26 * x, .30, .038, [HUE, CIE, HUE, AMA][j], [MOR, TUR, AZU, COR][j])
    F.greca((0, 2.145), (1.28, 3.005), .085, AMA, NEG); F.zona([(0, 2.30), (.115, 2.215), (.06, 2.06), (0, 2.0)]); F.poli([(0, 1.9), (.3, 1.9), (.3, 2.4), (0, 2.4)], AMA); F.linea([(0, 2.13), (.12, 2.18)], NAR, .018); F.zona()
    # pie con greca
    for X, a, b in ((F, (0, .02), (.80, .02)), (A, (0, .02), (.70, .02)), (L, (-1, .02), (1, .02))): X.greca(a, b, .17, AMA, NEG)
    A.zona([(0, 2.62), (.34, 2.1), (0, 1.6)]); A.poli([(0, 0), (1, 0), (1, 3), (0, 3)], AMA); A.greca((0, 1.62), (.36, 2.12), .12, COR); A.zona()
    A.flor(0, 1.0, .36, 12, HUE, COR, AMA); A.flor(0, 2.12, .20, 9, HUE, TUR, AMA)
    for X in (F, A, L): X.dobleces()
    return F, A, L


def xolo():
    C, L, P = Carta('xolo_lado', HUE), Carta('xolo_lomo', HUE), Carta('xolo_pecho', HUE); r = R
    lomo = [(-1.6, 1.66), (.12, 1.70), (.52, 1.10), (.32, .98), (-1.6, .98)]; C.zona(lomo); C.degrada(lomo, (0, 1.0), (0, 1.7), CIE, TUR)
    # guirnalda del costado: tallo ondulado con hojas y flores
    t = C.curva([(-1.45, 1.10), (-1.05, 1.45), (-.60, 1.16), (-.15, 1.46), (.30, 1.18), (.55, 1.50)], 60); C.zona(); C.linea(t, VER, .035)
    for k in range(3, 58, 5): x, y = t[k]; C.gota(x, y, 75 + 30 * math.sin(k), .19, .040, VER, AMA); C.gota(x, y, -80 + 30 * math.sin(k), .17, .036, VER, HUE)
    for x, y, q, c, c2 in ((-1.05, 1.36, .20, NAR, AMA), (-.58, 1.27, .17, MAG, COR), (-.13, 1.36, .21, NAR, AMA), (.33, 1.27, .16, MOR, CIE)): C.flor(x, y, q, 11, c, c2, AMA, x * 50)
    C.greca((-1.52, .84), (.86, .98), .15, COR, HUE); C.linea([(-1.52, .83), (.86, .97)], AZU, .022); C.linea([(-1.55, 1.0), (.86, 1.14)], AZU, .022)
    # vientre: abanicos de pluma
    for x, y, n in ((-.55, .82, 9), (-.10, .86, 9)): C.abanico(x, y, 200, 340, n, .46, .050, [TUR, AMA, MAG], .05)
    # patas: listones que suben y puntos
    for x0, x1, xm in ((-1.42, -.97, -1.18), (.52, .80, .56)):
        for k, c in enumerate((TUR, NAR, VER, AMA, MAG)): u = x0 + (x1 - x0) * (k + .5) / 5; C.linea(C.curva([(u, .0), (u + .06, .25), (u - .05 + (xm - u) * .2, .48), (u + (xm - u) * .5, .74)], 24), c, .055)
        C.greca((x0 - .04, .02), (x1 + .06, .02), .10, VIN, AMA)
    # cuello y cabeza
    cu = [(.12, 1.62), (.58, 2.25), (.80, 1.70), (.84, 1.05), (.45, 1.12)]; C.zona(cu); C.poli(cu, AMA); C.abanico(.86, 1.95, 175, 292, 12, .80, .062, [COR, MAG, NAR], .16, None); C.zona()
    ca = [(.58, 2.36), (1.62, 2.36), (1.62, 1.5), (1.0, 1.42), (.80, 1.66)]; C.zona(ca); C.poli(ca, HUE); C.abanico(.70, 2.02, -38, 38, 9, .34, .036, [TUR, MAG], .20, None); C.disco(.98, 2.09, .098, NEG); C.disco(.98, 2.09, .078, AMA); C.disco(.985, 2.09, .046, NEG); C.disco(.97, 2.107, .013, HUE)
    for k in range(5): C.gota(1.56, 1.98, 158 + 11 * k, .30 - .02 * abs(k - 2), .024, [COR, AZU][k % 2]); C.linea([(1.12, 1.775), (1.6, 1.80)], VIN, .02)
    C.poli([(1.49, 2.2), (1.65, 2.2), (1.65, 1.99), (1.54, 2.0)], NEG); C.flor(.92, 1.68, .13, 8, MAG, HUE, AMA)
    # oreja y cola
    o = [(.10, 1.62), (.30, 2.24), (.70, 2.84), (.63, 2.30), (.45, 2.05)]; C.zona(o); C.degrada(o, (.2, 1.7), (.68, 2.75), MAG, NAR); C.abanico(.34, 1.95, 52, 72, 3, .72, .04, [AMA, HUE], .06); C.zona(); q = [(-1.24, 1.60), (-1.03, 2.16), (-.88, 2.28), (-.85, 1.62)]; C.zona(q); C.poli(q, NAR); [C.poli([(-1.4, y), (-.7, y + .12), (-.7, y + .19), (-1.4, y + .07)], c) for y, c in zip(np.arange(1.55, 2.2, .14), (AMA, TUR, MAG, AMA, TUR))]; C.zona()
    L.poli([(0, -2), (1, -2), (1, 2), (0, 2)], TUR); L.greca((.02, -1.55), (.02, 1.64), -.12, HUE); [L.gota(.0, x, 35, .26, .04, AMA if k % 2 else COR) for k, x in enumerate(np.arange(-1.5, 1.6, .16))]
    P.escamas(0, .66, 0, 2.8, .20, .26, [TUR, NAR, MAG, AMA], VIN)
    for X in (C, L, P): X.dobleces()
    return C, L, P


at = Image.new('RGB', (T, T), '#8a7f74')
for c in (*mariposa(), *buho(), *xolo()): c.pega(at)
at.save(f'{sal}/pintado_color.png'); print('PINTADO')
