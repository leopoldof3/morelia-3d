"""Altorrelieves de las tallas: blender -b -P relieves.py -- <carpeta> <capa> [...]   -> <carpeta>/capa_<capa>.npz
Cada capa se esculpe a su proporción (LIENZO, en metros: x a la derecha, z arriba, el relieve sale hacia -Y) y se retrata de frente: normal, altura y oclusión.
Las que se repiten llevan copias de sus piezas a los lados, así empalman solas."""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gente import *
LADO = int(os.environ.get('LADO', 1024))
# ancho, alto, se repite en (x, z), relieve máximo
LIENZO = {'hojas': (1, 1, 1, 1, .17), 'friso': (1.3, 1, 1, 0, .19), 'tablero': (1, 6, 0, 0, .17), 'estrias': (1, 6, 1, 0, .30), 'cristo': (3.1, 5.2, 0, 0, .75), 'adoracion': (2.6, 2.85, 0, 0, .70), 'escudo': (1, 1.2, 0, 0, .24), 'puerta': (1, 2.13, 0, 0, .055), 'concha': (1.6, 1, 0, 0, .24), 'reyes': (2.6, 2.85, 0, 0, .70), 'capitel': (1.2, 1, 1, 0, .32)}


def rejilla(f, nu, nv, nombre='rejilla', cierra=False):
    """Superficie f(u, v) -> punto, u y v de 0 a 1"""
    vs = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]; me = bpy.data.meshes.new(nombre); me.from_pydata([tuple(v) for v in vs], [], [(k, k + 1, k + nu + 2, k + nu + 1) for j in range(nv) for i in range(nu) for k in [j * (nu + 1) + i]]); return malla_ob(nombre, me)


def placa(pts, y0, y1, bisel=.012, huecos=(), vueltas=3):
    """Tabla recortada con canto moldurado; y1 es la cara del frente (hacia -Y)"""
    cu = bpy.data.curves.new('placa', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(1e-4, (y0 - y1) / 2 - bisel); cu.bevel_depth = bisel; cu.bevel_resolution = vueltas; cu.offset = -bisel
    for L in (pts, *huecos):
        s = cu.splines.new('POLY'); s.points.add(len(L) - 1); s.use_cyclic_u = True
        for p, q in zip(s.points, L): p.co = (q[0], q[1], 0, 1)
    o = bpy.data.objects.new('placa', cu); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); me.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, (y0 + y1) / 2), (0, 1, 0, 0), (0, 0, 0, 1)))); return malla_ob('placa', me)


rect = lambda x0, z0, x1, z1: [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
def redondo(P, n=8):
    """Polilínea con tramos curvos: un punto con tercer valor es el control de una curva cuadrática"""
    out = []; m = len(P)
    for i, p in enumerate(P):
        if len(p) == 2: out.append(p); continue
        a, b = P[i - 1][:2], P[(i + 1) % m][:2]; out += [((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * p[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * p[1] + t * t * b[1]) for t in (k / n for k in range(1, n))]
    return out
espejo = lambda P, eje=.5: P + [(2 * eje - q[0], *q[1:]) for q in P[::-1]]


def cordon(ps, r, y=0., aplana=(1, 1), lados=12, n=None): L = curva([(p[0], y - (p[2] if len(p) > 2 else 0), p[1]) for p in ps], n or max(12, len(ps) * 4)); return tubo(L, r if not callable(r) else [r(i / (len(L) - 1)) for i in range(len(L))], lados=lados, aplana=aplana, arriba=(0, -1, 0))
def cuenta(x, z, r, y=0., alto=1.): return rejilla(lambda u, v: V((x + r * math.sin(v * 1.62) * math.cos(u * 6.2832), y - r * alto * math.cos(v * 1.62), z + r * math.sin(v * 1.62) * math.sin(u * 6.2832))), 20, 8)


def acanto(x, z, ang, largo, ancho, dobla=0., alto=.06, y=0., lobulos=4, riza=.6):
    """Hoja de acanto: nervio hondo, lóbulos con sus canales y la punta que se vuelve hacia quien mira"""
    n = 40; P = [(x, z)]; a = ang; T = []
    for i in range(n): a = ang + dobla * (i / n) ** 1.3; T.append((math.cos(a), math.sin(a))); P.append((P[-1][0] + T[-1][0] * largo / n, P[-1][1] + T[-1][1] * largo / n))
    T.append(T[-1])
    def f(u, v):
        s = u * 2 - 1; i = min(n, int(v * n)); fr = v * n - i; j = min(n, i + 1); px, pz = P[i][0] + (P[j][0] - P[i][0]) * fr, P[i][1] + (P[j][1] - P[i][1]) * fr; tx, tz = T[i]; w = lobulos * (v * .96) + .18; dien = abs(math.sin(math.pi * w)) ** .55; env = min(1, v * 5 + .35) * (1 - max(0, (v - .45) / .55) ** 1.7) ** .75 + .02
        an = ancho * env * (.60 + .40 * dien); av = largo * .13 * abs(s) ** 1.6 * (1 - v)      # los lóbulos miran hacia adelante
        canal = .30 * abs(s) * math.cos(2 * math.pi * (w - .5 - .22 * abs(s))) - .55 * math.exp(-(s / .10) ** 2); h = alto * ((1 - .75 * s * s) * (.45 + .55 * math.sin(min(1, v * 1.25) * math.pi / 2)) + .34 * canal * env + riza * max(0, (v - .62) / .38) ** 1.5 * (1 - max(0, (v - .90) / .10)))
        return V((px + tx * av - tz * s * an, y - h, pz + tz * av + tx * s * an))
    return rejilla(f, 26, 60)


def roseta(x, z, r, y=0., petalos=6, giro=0., alto=.35):
    o = []
    for capa, (k, n, e) in enumerate(((1, petalos, .5), (.62, petalos, .8))):
        for i in range(n):
            a = giro + (i + capa * .5) * 2 * math.pi / n
            def f(u, v, a=a, k=k, e=e): s = u * 2 - 1; an = r * k * .60 * math.sin(min(1, v * 1.1 + .12) * math.pi * .86) ** .8; d = r * k * (.12 + .88 * v) - r * k * .10 * s * s; h = r * alto * (e + .5 * math.sin(v * 2.6) - .55 * s * s * v - .30 * math.exp(-(s / .16) ** 2)); return V((x + math.cos(a) * d - math.sin(a) * s * an, y - h, z + math.sin(a) * d + math.cos(a) * s * an))
            o.append(rejilla(f, 12, 14))
    return o + [cuenta(x, z, r * .20, y - r * alto * .9)] + [cuenta(x + math.cos(b) * r * .16, z + math.sin(b) * r * .16, r * .07, y - r * alto * 1.15) for b in (i * .7854 for i in range(8))]


def roleo(x, z, r, dir_, a0, alto=.05, vueltas=1.45, hojas=6, flor=True, grueso=.085):
    """Tallo en espiral que adelgaza, con hojas de acanto por fuera y una flor al centro"""
    N = 60; q = lambda t: r * (1 - t * .74); an = lambda t: a0 + dir_ * t * vueltas * 2 * math.pi; P = [(x + math.cos(an(t)) * q(t), z + math.sin(an(t)) * q(t), alto * (.55 + .5 * t)) for t in (i / N for i in range(N + 1))]
    o = [cordon(P, lambda t: r * grueso * (1.15 - .55 * t), n=140, aplana=(1, 1.1)), cordon([(p[0], p[1], p[2] + r * grueso * .9) for p in P], lambda t: r * grueso * .22, n=140)]
    for i in range(hojas):
        t = .02 + .60 * i / hojas; a = an(t); tg = a + dir_ * math.pi / 2; L = r * (1.02 - .66 * t); o.append(acanto(x + math.cos(a) * q(t), z + math.sin(a) * q(t), tg - dir_ * .60, L, L * .40, dir_ * 1.5, alto * 1.15, -alto * .25))
        o.append(acanto(x + math.cos(a) * q(t), z + math.sin(a) * q(t), tg + dir_ * .62, L * .60, L * .24, dir_ * 1.0, alto * .8, -alto * .15, 3))
    return o + (roseta(x, z, r * .36, -alto * .35) if flor else [cuenta(x, z, r * .16, -alto * .6)])


# ------------------------------------------------------------------ ornato
def hojas():
    o = []
    for x, z, d in ((.25, .25, 1), (.75, .25, -1), (.25, .75, -1), (.75, .75, 1)): o += roleo(x, z, .190, d, (1.35 if d > 0 else 1.79) if z < .5 else (-1.35 if d < 0 else -1.79), .062)
    for x, z in ((.5, .5), (0, 0)): o += [acanto(x, z - .02, math.pi / 2 + a, .27 - .07 * abs(a), .078, a * .6, .066, -.016, 4) for a in (-1.05, -.52, 0, .52, 1.05)] + [cordon([(x - .05, z - .01), (x, z + .012), (x + .05, z - .01)], .016, -.05)]
    for x, z in ((.5, 0), (0, .5)): o += roseta(x, z, .100, -.012, 6) + [acanto(x + math.cos(a) * .07, z + math.sin(a) * .07, a, .13, .045, 0, .045, -.004, 3) for a in (.785, 2.356, 3.927, 5.498)]
    return o


def friso():
    o = roleo(.325, .5, .24, 1, -2.35, .072) + roleo(.975, .5, .24, -1, 2.35, .072); o.append(cordon([(x, .5 + .285 * math.sin(x / 1.3 * 2 * math.pi + .35), .035) for x in np.linspace(-.3, 1.6, 40)], .024, n=160))
    for x, s in ((0, -1), (.65, 1)): o += [acanto(x, .5 - s * .20, s * math.pi / 2 + a, .30 - .07 * abs(a), .070, a * .6, .068, -.02, 4) for a in (-.95, -.45, .45, .95, 0)]
    for z in (.045, .955): o += [cuenta((i + .5) * 1.3 / 14, z, .036, -.012) for i in range(14)]
    for z in (.105, .895): o.append(rejilla(lambda u, v, z=z: V((1.3 * u, -.020 * math.sin(v * math.pi) - .004, z + .022 * (v - .5) * 2)), 4, 12))
    return o


def tablero():
    o = [placa(rect(-.1, -.1, 1.1, 6.1), .02, -.095, .022, [rect(.13, .13, .87, 5.87)]), placa(rect(.155, .155, .845, 5.845), .02, -.055, .016, [rect(.195, .195, .805, 5.805)])]
    # Alma del tablero, con hombros curvos
    alma = redondo([(.30, .55), (.37, .55, 1), (.37, .42), (.63, .42), (.63, .55, 1), (.70, .55), (.70, 5.30), (.30, 5.30)]); o.append(placa(alma, .02, -.050, .022))
    # Guardamalletas encimadas: paño recortado con borla
    def malleta(z, w, h, y):
        a = .5; P = [(a - w, z), (a - w, z - h * .42), (a - w * .80, z - h * .47, 1), (a - w * .74, z - h * .60), (a - w * .50, z - h * .60), (a - w * .46, z - h * .78, 1), (a - w * .22, z - h * .82), (a - w * .10, z - h * .86, 1), (a, z - h)]; P = redondo(P + [(2 * a - q[0], *q[1:]) for q in P[-2::-1]])
        k = .80; Q_ = [(a + (p[0] - a) * k, z - (z - p[1]) * k - h * .03) for p in P]; return [placa(P, .02, y, .016), placa(Q_, .02, y - .028, .013)] + [cuenta(a, z - h - .055, .038, y * .6, .9), cuenta(a, z - h - .125, .024, y * .5)] + [acanto(a + s * .012, z - h * .20, -math.pi / 2 + s * .95, w * .74, w * .20, -s * .8, .030, y - .022, 3) for s in (-1, 1)] + [cuenta(a, z - h * .20, .042, y - .024, .7), acanto(a, z - h * .26, -math.pi / 2, h * .46, w * .20, 0, .028, y - .022, 3)]
    o += malleta(3.95, .235, 1.05, -.066) + malleta(5.72, .300, 1.60, -.078)
    o += roseta(.5, 2.05, .19, -.045, 8, alto=.28) + [placa([(.5 + .245 * math.cos(t), 2.05 + .33 * math.sin(t)) for t in np.linspace(0, 6.2832, 40)[:-1]], .02, -.062, .012)]
    for s in (1, -1): o += [acanto(.5, 2.05 + s * .33, s * math.pi / 2 + a, .42 - .1 * abs(a), .075, -a, .032, -.045, 4) for a in (-.55, 0, .55)]
    return o + [acanto(.5, .24, math.pi / 2 + a, .52 - .14 * abs(a), .085, a * .8, .040, -.05, 4) for a in (-.8, .8, -.4, .4, 0)]


def estrias():
    def f(u, v):
        x, z = u, v * 6; t = abs((x % 1) - .5); m = .36; a = max(0, abs(z - 3) - (3 - .10 - m)); r = math.hypot(t, a) if a > 0 else t; y = -.285 if r >= m else -.285 + .27 * math.sqrt(max(0, 1 - (r / m) ** 2)) ** .9; return V((x, y - .018 * math.exp(-((r - m - .045) / .035) ** 2), z))
    return [rejilla(f, 240, 700)]


def concha():
    x0, z0, n = .8, .10, 11; R = (.74, .84)
    def f(u, v):
        a = math.pi * (1.04 - 1.08 * u); g = abs(math.sin(u * n * math.pi)) ** .75; k = .10 + .90 * v * (1 + .045 * (g - .5) * v * 2); ele = .20 * math.sin(min(1, v * 1.02) * math.pi * .60) * (.40 + .60 * g) + .016 * math.sin(v * 46) * v ** 2 * g * .35; return V((x0 + math.cos(a) * R[0] * k, -ele * (1 - .75 * max(0, (v - .93) / .07) ** 2) - .012, z0 + math.sin(a) * R[1] * k))
    o = [rejilla(f, 330, 90)]; o += [cordon([(x0 + s * x, z0 + z, .06) for x, z in ((.0, .06), (.10, .05), (.20, -.01), (.235, -.055), (.20, -.075), (.175, -.05))], lambda t: .040 - .018 * t, -.03) for s in (-1, 1)]
    return o + [cuenta(x0, z0 + .04, .085, -.03, 1.2), cuenta(x0, z0 + .04, .040, -.12)]


def capitel():
    banda = lambda z, r, y: rejilla(lambda u, v: V((1.2 * u, -y * math.sin(v * math.pi) ** .5, z + r * (2 * v - 1))), 4, 20); o = [banda(.02, .035, .10), banda(.965, .035, .17), banda(.905, .016, .12)]
    for x in (0, .6): o.append(acanto(x, .05, math.pi / 2, .62, .215, 0, .150, -.05, 5, .9))
    for x in (.3, .9):
        o.append(acanto(x, .05, math.pi / 2, .84, .20, 0, .105, -.0, 6, .7)); o += [acanto(x + s * .02, .05, math.pi / 2, .36, .10, -s * .5, .12, -.06, 3) for s in (-1, 1)]
        for s in (-1, 1): L = [(x + s * (.165 - .115 * (1 - i / 34) * math.cos(i * .30 + .2)), .785 + .115 * (1 - i / 34) * math.sin(i * .30 + .2), .10 + .05 * i / 34) for i in range(33)]; o.append(cordon(L, lambda t: .030 - .014 * t, -.03, (1, 1.6), n=120))
    return o


def escudo():
    c, z0 = .5, .50; o = []; el = lambda rx, rz, n=80: [(c + rx * math.cos(t), z0 + rz * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n + 1)[:-1]]
    # Cartela: cueros recortados y enrollados alrededor del óvalo
    o.append(placa(redondo([(.5, .06), (.36, .05, 1), (.28, .13), (.12, .10, 1), (.10, .28), (.17, .36, 1), (.09, .46), (.02, .58, 1), (.10, .70), (.18, .76, 1), (.14, .84), (.20, .93, 1), (.34, .88), (.42, .86, 1), (.5, .90), (.58, .86, 1), (.66, .88), (.80, .93, 1), (.86, .84), (.82, .76, 1), (.90, .70), (.98, .58, 1), (.91, .46), (.83, .36, 1), (.90, .28), (.88, .10, 1), (.72, .13), (.64, .05, 1)]), .02, -.075, .026))
    for s in (-1, 1):
        for x, z, r, d, a in ((.350, .155, .088, 1, -1.9), (.392, .40, .062, -1, 1.6), (.360, .845, .082, -1, 1.7)):
            L = [(c + s * (x + r * (1 - i / 40) * math.cos(a + d * i * .27)), z + r * (1 - i / 40) * math.sin(a + d * i * .27), .06 + .055 * i / 40) for i in range(38)]; o.append(cordon(L, lambda t: .028 - .012 * t, -.03, (1, 1.5), n=130))
        o += [acanto(c + s * .33, .30, (math.pi / 2) - s * .55, .30, .062, s * .95, .055, -.055, 4), acanto(c + s * .30, .70, -math.pi / 2 + s * .75, .25, .052, -s * .9, .05, -.055, 4), acanto(c + s * .06, .085, -math.pi / 2 + s * 1.35, .24, .055, s * .9, .05, -.055, 4)]
        # guirnalda de frutos
        o += [cuenta(c + s * (.445 - .05 * math.sin(i / 6 * 3.14)), .50 + i * .034, .026 - .002 * abs(i - 3), -.075, 1.1) for i in range(7)]
    o.append(rejilla(lambda u, v: V((c + .245 * v * math.cos(u * 6.2832), -.080 - .088 * math.sqrt(max(0, 1 - v * v * .96)), z0 + .315 * v * math.sin(u * 6.2832))), 72, 24)); o.append(tubo([(p[0], -.105, p[1]) for p in el(.258, .328)], .030, True, 14)); o += [cuenta(c + .258 * math.cos(t), z0 + .328 * math.sin(t), .013, -.134) for t in np.linspace(0, 6.2832, 41)[:-1]]
    o += roseta(c, z0, .135, -.155, 8, alto=.30) + [acanto(c, z0 + s * .11, s * math.pi / 2 + a, .17 - .05 * abs(a), .036, a * .7, .030, -.128, 3) for s in (1, -1) for a in (-.7, 0, .7)]
    # Corona imperial
    o.append(tubo([(c + .175 * math.cos(t), -.05 - .115 * math.sin(t), .925 - .012 * math.sin(t)) for t in np.linspace(0, math.pi, 30)], .026, lados=12, aplana=(1.3, .8), arriba=(0, 0, 1))); o += [cuenta(c + .165 * math.cos(t), .922, .014, -.075 - .115 * math.sin(t)) for t in np.linspace(.25, 2.9, 7)]
    for t in np.linspace(0, math.pi, 7): x, y = math.cos(t), math.sin(t); o += [tubo([(c + .175 * x, -.05 - .10 * y, .935), (c + .215 * x, -.05 - .14 * y, 1.02), (c + .13 * x, -.05 - .09 * y, 1.085), (c, -.06, 1.095)], [.013, .013, .012, .012], lados=8), acanto(c + .180 * x, .935, math.pi / 2 - x * .25, .095, .030, 0, .03, -.05 - .13 * y, 3)]
    return o + [cuenta(c, 1.115, .030, -.03, 1.6), placa(rect(c - .009, 1.13, c + .009, 1.195), -.02, -.06, .004), placa(rect(c - .028, 1.155, c + .028, 1.173), -.02, -.06, .004)]


def puerta():
    o = []; X = [.052, .272, .526, .746]; W, H = .202, .252; Z = [.05 + i * .297 for i in range(7)]; marcos = [rect(x, z, x + W, z + H) for x in X for z in Z]
    for lado in (0, 1): o.append(placa(rect(-.05 if not lado else .505, -.05, .495 if not lado else 1.05, 2.2), .02, -.022, .004, [m for i, m in enumerate(marcos) if (i < 14) != bool(lado)]))
    o.append(placa(rect(.484, -.05, .516, 2.2), .0, -.036, .008)); o += [cuenta(.5, z, .011, -.034) for z in np.arange(.05, 2.1, .1)]
    for i, m in enumerate(marcos):
        (x0, z0), (x1, z1) = m[0], m[2]; e = lambda k: rect(x0 + k, z0 + k, x1 - k, z1 - k); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; col, fila = divmod(i, 7)
        o += [placa(e(.004), .02, -.030, .009, [e(.020)]), placa(e(.024), .02, -.013, .004, [e(.034)])]
        if (col + fila) % 2 == 0:      # diamante
            o.append(rejilla(lambda u, v: V((x0 + .042 + (W - .084) * u, -.004 - .030 * min(1, 2.6 * min(u, 1 - u, (v) * (H - .084) / (W - .084), (1 - v) * (H - .084) / (W - .084))), z0 + .042 + (H - .084) * v)), 40, 48)); o += roseta(cx, cz, .030, -.030, 6, alto=.32)
        else:                          # follaje en cruz
            o.append(placa([(cx + .060 * math.cos(t) * (1 + .10 * math.cos(4 * t)), cz + .083 * math.sin(t) * (1 + .10 * math.cos(4 * t))) for t in np.linspace(0, 6.2832, 41)[:-1]], .02, -.014, .005)); o += roseta(cx, cz, .036, -.012, 8, alto=.34) + [acanto(cx + math.cos(a) * .030, cz + math.sin(a) * .036, a, .062 if a % 3.14 > .1 else .040, .017, 0, .016, -.010, 3) for a in (0, math.pi / 2, math.pi, -math.pi / 2)]
            o += [acanto(cx + sx * .083, cz + sz * .108, math.atan2(-sz, -sx), .050, .014, .5 * sx * sz, .012, -.004, 3) for sx in (-1, 1) for sz in (-1, 1)]
    # Clavos en los cruces y a media cabecera
    for x in (.026, .263, .474, .526 + .0, .737, .974):
        for z in [.024 + i * .297 for i in range(8)]: o += [cuenta(x, z, .0125, -.020, 1.1), placa([(x + .017 * math.cos(t), z + .017 * math.sin(t)) for t in np.linspace(0, 6.2832, 9)[:-1]], .0, -.026, .002)]
    for x in X: o += [cuenta(x + W * k, .024 + i * .297, .0075, -.020) for k in (.33, .67) for i in range(8)]
    for s in (-1, 1): c = .5 + s * .115; o += [placa([(c + .026 * math.cos(t), .92 + .034 * math.sin(t)) for t in np.linspace(0, 6.2832, 25)[:-1]], .0, -.040, .005), tubo([(c + .030 * math.sin(t), -.046, .885 - .036 * math.cos(t) - .0) for t in np.linspace(0, 6.2832, 29)[:-1]], .0062, True, 10), cuenta(c, .925, .011, -.040), cuenta(c, .850, .010, -.044)]
    return o


# ------------------------------------------------------------------ escenas
def figura(n, x, z, k=1., giro=0., y=-.12, hondo=.52, ladeo=0.):
    """Trae una figura, la gira hacia su izquierda y la aplasta contra el fondo"""
    global CARPETA
    with bpy.data.libraries.load(f'{CARPETA}/alta_{n}.blend') as (de, a): a.objects = ['alta_' + n]
    o = a.objects[0]; o = bpy.data.objects.new(n, o.data.copy()); bpy.context.scene.collection.objects.link(o); m = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((k, k * hondo, k, 1)) @ Matrix.Rotation(math.radians(ladeo), 4, 'Y') @ Matrix.Rotation(math.radians(giro), 4, 'Z'); o.data.transform(m); return o


def nubes(P, sem=1, y=0.):
    """Cúmulos de volutas: bolas fundidas con su espiral marcada"""
    rn = random.Random(sem); o = []
    for x, z, w, h in P:
        n = max(6, int(w / .085))
        for i in range(n):
            u = (i + .5) / n * 2 - 1; r = h * (.44 + .24 * rn.random()) * (1 - .45 * u * u); bx, bz = x + u * w / 2, z + rn.uniform(-.18, .22) * h * (1 - u * u); o.append(rejilla(lambda a, b, r=r, bx=bx, bz=bz: V((bx + r * math.sin(b * 1.6) * math.cos(a * 6.2832), y - r * .62 * math.cos(b * 1.6), bz + r * .88 * math.sin(b * 1.6) * math.sin(a * 6.2832))), 28, 12)); s = rn.choice((-1, 1)); g0 = rn.random() * 6
            o.append(cordon([(bx + s * r * .62 * (1 - k / 22) * math.cos(g0 + k * .36), bz + r * .55 * (1 - k / 22) * math.sin(g0 + k * .36), r * .62 * math.sqrt(max(.05, 1 - (.62 * (1 - k / 22)) ** 2))) for k in range(19)], r * .075, y, n=50))
    return o


def rayos(x, z, r0, r1, n, y=0., rx=1.): return [rejilla(lambda u, v, a=a, L=L: V((x + (math.cos(a) * (r0 + (L - r0) * v) - math.sin(a) * (u - .5) * .052 * (1 - .75 * v) * r1) * rx, y - .030 * (1 - abs(u * 2 - 1)) * (1 - .5 * v), z + math.sin(a) * (r0 + (L - r0) * v) + math.cos(a) * (u - .5) * .052 * (1 - .75 * v) * r1)), 4, 8) for a, L in ((2 * math.pi * i / n, r1 * (1 if i % 2 else .74)) for i in range(n))]


def querube(x, z, k=1., y=-.05, giro=0.):
    """Cabecita con dos alas"""
    o = [rejilla(lambda u, v: V((x + k * .070 * math.sin(v * 3.14) * math.cos(u * 6.2832), y - k * (.075 * math.sin(v * 3.14) * math.sin(-u * 6.2832) + .045), z + k * .086 * math.cos(v * 3.14))), 32, 20)]; rn = random.Random(int(x * 100)); o += [cuenta(x + k * .072 * math.cos(a), z + k * (.012 + .080 * math.sin(a)), k * .026, y - k * .055) for a in np.linspace(-.1, 3.24, 13)] + [cuenta(x + s * k * .032, z - k * .022, k * .024, y - k * .092, .55) for s in (-1, 1)] + [cuenta(x, z - k * .012, k * .010, y - k * .112, .8), cuenta(x, z - k * .062, k * .020, y - k * .085, .7), cordon([(x - k * .018, z - k * .038, .0), (x, z - k * .043, .004), (x + k * .018, z - k * .038, 0)], k * .006, y - k * .108, n=12)] + [cordon([(x + s * k * .042, z + k * .010), (x + s * k * .026, z + k * .018), (x + s * k * .012, z + k * .010)], k * .005, y - k * .108, n=10) for s in (-1, 1)]
    for s in (-1, 1): o += [acanto(x + s * k * .045, z - k * .05, math.pi / 2 - s * (.75 + j * .38), k * (.26 - .03 * j), k * .040, -s * .35, k * .04, y + .02 - j * k * .008, 1, .2) for j in range(4)]
    return o


def marco(w, h, g=.085, y=-.16): return [placa(rect(-.2, -.2, w + .2, h + .2), .05, y, .030, [rect(g, g, w - g, h - g)]), placa(rect(g, g, w - g, h - g), .05, y * .55, .018, [rect(g * 1.45, g * 1.45, w - g * 1.45, h - g * 1.45)])]


def cristo():
    cx = 1.55; o = marco(3.1, 5.2) + rayos(cx, 3.72, .62, 1.62, 44, 0, .82)
    o.append(placa([(cx + .60 * math.cos(t), 3.68 + 1.02 * math.sin(t)) for t in np.linspace(0, 6.2832, 60)[:-1]], .03, -.045, .025)); o.append(tubo([(cx + .60 * math.cos(t), -.045, 3.68 + 1.02 * math.sin(t)) for t in np.linspace(0, 6.2832, 60)[:-1]], .028, True, 10))
    o += nubes([(cx, 2.58, 1.45, .40), (.55, 2.02, .95, .34), (2.55, 2.02, .95, .34), (.45, 4.72, .75, .30), (2.65, 4.72, .75, .30)], 4, -.02) + querube(.42, 4.42, 1.15) + querube(2.68, 4.42, 1.15) + querube(cx, 4.93, 1.0)
    o += [figura('cristo', cx, 2.70, 1.10, 0, -.16, .62), figura('moises', .62, 2.14, .98, 42, -.12, .55), figura('elias', 2.48, 2.14, .98, -42, -.12, .55)]
    # Peñas del Tabor y los tres apóstoles deslumbrados
    o += [rejilla(lambda u, v: V((-.1 + 3.3 * u, -.10 - .16 * (1 - v) - .06 * noise.fractal(V((u * 6, v * 3, 2)), 1, 2, 4), .10 + v * (.80 + .30 * math.sin(u * 5.2 + .6) + .14 * noise.noise(V((u * 7, 0, 1)))))), 120, 40)]
    return o + [figura('pedro', .62, .27, 1.18, 38, -.20, .60), figura('santiago', 2.46, .27, 1.18, -40, -.20, .60), figura('juan', cx, .11, 1.12, 8, -.26, .60)]


def establo(w, h):
    """Portal en ruinas: dos pilares, arco de dovelas, tejaván"""
    o = [placa(rect(x - .13, .1, x + .13, 1.72), .03, -.07, .012) for x in (.30, w - .30)] + [placa(rect(x - .17, 1.70, x + .17, 1.82), .03, -.11, .02) for x in (.30, w - .30)]; r0, r1 = w / 2 - .43, w / 2 - .17; n = 13
    for i in range(n): a, b = math.pi * (i + .06) / n, math.pi * (i + .94) / n; o.append(placa([(w / 2 + r0 * math.cos(a), 1.82 + r0 * .62 * math.sin(a)), (w / 2 + r1 * math.cos(a), 1.82 + r1 * .62 * math.sin(a)), (w / 2 + r1 * math.cos(b), 1.82 + r1 * .62 * math.sin(b)), (w / 2 + r0 * math.cos(b), 1.82 + r0 * .62 * math.sin(b))], .03, -.075, .010))
    return o


def suelo_(w): return [rejilla(lambda u, v: V((-.1 + (w + .2) * u, -.42 * (1 - v) - .03 * noise.fractal(V((u * 7, v * 3, 5)), 1, 2, 4), .02 + v * .30)), 100, 24)]


def estrella(x, z, r, y=-.05): return [rejilla(lambda u, v, a=a, L=L: V((x + math.cos(a) * L * v - math.sin(a) * (u - .5) * .30 * r * (1 - v), y - .05 * (1 - abs(2 * u - 1)) * (1 - v), z + math.sin(a) * L * v + math.cos(a) * (u - .5) * .30 * r * (1 - v))), 4, 6) for a, L in ((math.pi / 4 * i + math.pi / 2, r * (1 if i % 2 == 0 else .55)) for i in range(8))]


def adoracion():
    w, h = 2.6, 2.85; o = marco(w, h) + establo(w, h) + suelo_(w) + nubes([(w / 2, 2.42, 1.7, .30)], 7, -.02) + querube(.86, 2.50, 1.2) + querube(1.74, 2.50, 1.2) + querube(1.30, 2.60, 1.2) + rayos(1.30, 1.95, .1, .62, 22, -.01)
    # Pesebre
    x0, z0 = 1.30, .30; o += [placa([(x0 - .40, z0 + .30), (x0 + .40, z0 + .30), (x0 + .28, z0), (x0 - .28, z0)], -.20, -.46, .014)] + [tubo([(x0 + s * .34, -.47, z0 + .32), (x0 - s * .10 + s * .1, -.47, z0 - .06)], .020, lados=8) for s in (-1, 1)]; rn = random.Random(3)
    o += [tubo([(x0 + rn.uniform(-.38, .38), -.30 - rn.random() * .16, z0 + .30), (x0 + rn.uniform(-.44, .44), -.36 - rn.random() * .14, z0 + .36 + rn.random() * .05)], .009, lados=5) for _ in range(70)] + nino((x0 - .02, -.40, z0 + .43), Q((0, 1, 0), .16), 1.25)
    return o + [figura('jose', .60, .30, 1.12, 26, -.10, .55), figura('zagal', 2.05, .32, 1.10, -30, -.10, .55), figura('maria', .72, .07, 1.10, 52, -.24, .62), figura('pastor', 1.96, .05, 1.12, -52, -.24, .62)]


def reyes():
    w, h = 2.6, 2.85; o = marco(w, h) + establo(w, h) + suelo_(w) + estrella(1.62, 2.36, .30) + rayos(1.62, 2.36, .12, .55, 26, -.01) + nubes([(.55, 2.42, .7, .26), (2.2, 2.36, .5, .24)], 9, -.02) + querube(.62, 2.50, 1.1)
    o += [placa(rect(.24, .16, 1.30, .56), -.02, -.52, .03), placa(rect(.16, .10, 1.38, .24), -.02, -.60, .02)]
    return o + [figura('jose', .38, .34, 1.04, 22, -.06, .5), figura('melchor', 1.58, .30, 1.10, -24, -.10, .55), figura('baltasar', 2.18, .28, 1.08, -32, -.14, .55), figura('madre', .78, .50, 1.08, 22, -.20, .60), figura('gaspar', 1.78, .03, 1.10, -58, -.28, .62)]


# ------------------------------------------------------------------ retrato
def retrata(capa, obs):
    w, h, ru, rv, alto = LIENZO[capa]; sc = bpy.context.scene; obs = list(obs)
    for o in obs: [setattr(p, 'use_smooth', True) for p in o.data.polygons]; m = o.modifiers.new('n', 'EDGE_SPLIT') if capa in ('puerta', 'tablero') and len(o.data.polygons) < 4000 else None; m and setattr(m, 'split_angle', math.radians(40))
    for o in obs:
        for i in (-1, 0, 1) if ru else (0,):
            for j in (-1, 0, 1) if rv else (0,):
                if i or j: q = o.copy(); sc.collection.objects.link(q); q.location = (i * w, 0, j * h)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(w / 2, .001, h / 2), rotation=(math.radians(90), 0, 0)); f = bpy.context.object; f.scale = (w * 3, h * 3, 1)
    m = bpy.data.materials.new('datos'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); L = t.links.new; g = t.nodes.new('ShaderNodeNewGeometry'); e = t.nodes.new('ShaderNodeEmission'); s = t.nodes.new('ShaderNodeOutputMaterial'); L(e.outputs[0], s.inputs[0]); ao = t.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = alto * 1.5; ao.samples = 4
    sn, sp, cb = t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeCombineXYZ'); L(g.outputs['Normal'], sn.inputs[0]); L(g.outputs['Position'], sp.inputs[0]); L(sn.outputs[0], cb.inputs[0]); L(sn.outputs[2], cb.inputs[1]); L(sp.outputs[1], cb.inputs[2]); ad = t.nodes.new('ShaderNodeVectorMath'); ad.operation = 'ADD'; ad.inputs[1].default_value = (2, 2, 2); L(cb.outputs[0], ad.inputs[0])
    for o in bpy.data.objects:
        if o.type == 'MESH': o.data.materials.clear(); o.data.materials.append(m)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.location = (w / 2, -5, h / 2); cam.rotation_euler = (math.radians(90), 0, 0)
    r = sc.render; r.resolution_x = r.resolution_y = LADO; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = w; r.pixel_aspect_x, r.pixel_aspect_y = (1, h / w) if h >= w else (w / h, 1); cam.data.ortho_scale = w
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.max_bounces = 0; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGB'; r.image_settings.color_depth = '32'; out = {}
    for que, mu in (('datos', 24), ('ao', 28)):
        L(ad.outputs[0] if que == 'datos' else ao.outputs['AO'], e.inputs[0]); sc.cycles.samples = mu; r.filepath = f'{CARPETA}/_{capa}_{que}.exr'; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(r.filepath, check_existing=False); i.colorspace_settings.name = 'Non-Color'; px = np.empty(LADO * LADO * 4, np.float32); i.pixels.foreach_get(px); out[que] = px.reshape(LADO, LADO, 4)[..., :3].copy(); os.remove(r.filepath)
    d = out['datos'] - 2; np.savez_compressed(f'{CARPETA}/capa_{capa}.npz', nx=d[..., 0], nz=d[..., 1], alto=np.clip(-d[..., 2] / alto, 0, 1), ao=out['ao'][..., 0]); print('CAPA', capa, 'alto', round(float(-d[..., 2].min()), 3), round(float((-d[..., 2]).max()), 3), 'ao', round(float(out['ao'][..., 0].mean()), 2), flush=True)


ESCENAS = {'hojas': hojas, 'friso': friso, 'tablero': tablero, 'estrias': estrias, 'cristo': cristo, 'adoracion': adoracion, 'escudo': escudo, 'puerta': puerta, 'concha': concha, 'reyes': reyes, 'capitel': capitel}
CARPETA, *que = sys.argv[sys.argv.index('--') + 1:]
for n in que: bpy.ops.wm.read_factory_settings(use_empty=True); retrata(n, ESCENAS[n]())
