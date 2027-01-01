"""Gente vestida para los nichos y los relieves, a partir del cuerpo CC0 y la ropa de ../constructores.
Cada función de GENTE devuelve una sola malla, en metros, de pie en z = 0 y mirando a -Y."""
import sys, os, math, random; sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'constructores')]
import bpy, bmesh
import numpy as np
from mathutils import Vector as V, Quaternion as Q, noise
from cuerpo import *
from ropa import *
from figuras import base, manga, ejez, c_arbol
ABAJO = V((0, 0, -1))


# ------------------------------------------------------------------ poses
def tronco(c, giro=0, ladeo=0, cabeza=(6, 0, 0), baja=0., inclina=0, atras=0.):
    c.gira('pelvis', cabeceo=inclina * .3, giro=giro * .4, mueve=(0, atras, -baja)); c.gira('lomo', cabeceo=inclina * .3, ladeo=ladeo, giro=giro * .2); c.gira('torax', cabeceo=inclina * .2, ladeo=-ladeo * .5, giro=giro * .2); c.gira('pecho', cabeceo=inclina * .2, giro=giro * .2, ladeo=-ladeo * .5)
    c.gira('cuello', cabeceo=cabeza[0] * .4, giro=cabeza[1] * .4); c.gira('cabeza', cabeceo=cabeza[0], giro=cabeza[1], ladeo=cabeza[2])


SUAVE = {'indice': (10, 14, 8), 'medio': (14, 18, 10), 'anular': (18, 22, 12), 'menique': (20, 24, 12)}
PUNO = {'indice': (60, 74, 40), 'medio': (64, 76, 42), 'anular': (68, 78, 42), 'menique': (70, 78, 42)}
BENDICE = {'indice': (2, 6, 4), 'medio': (4, 8, 6), 'anular': (62, 70, 40), 'menique': (66, 70, 40)}


def brazo(c, l, que):
    s = 1 if l == 'L' else -1; e = lambda x, y, z: (s * x, y, z)
    P = {   # muñeca, codo, dedos, eje de meñique a índice, curva de los dedos
        'cae': (e(.27, -.10, .90), e(.36, .12, 1.10), e(-.05, -.25, -1), e(.1, -1, .2), SUAVE),
        'pecho': (e(.075, -.205, 1.20), e(.34, .02, 1.10), e(-.80, -.12, .50), e(.45, -.1, .85), SUAVE),
        'libro': (e(.185, -.235, 1.03), e(.33, .06, 1.03), e(-.72, -.42, .30), e(.25, -.70, .55), {'indice': (30, 34, 20), 'medio': (34, 36, 20), 'anular': (36, 38, 20), 'menique': (38, 38, 20)}),
        'baculo': (e(.300, -.215, 1.13), e(.40, .10, 1.06), e(-.45, -.85, .10), e(-.10, .08, 1), PUNO),
        'bendice': (e(.225, -.275, 1.30), e(.33, .02, 1.08), e(.02, -.25, 1), e(-.95, -.25, 0), BENDICE),
        'ofrece': (e(.125, -.33, 1.13), e(.30, .02, 1.03), e(-.32, -.86, .22), e(-.75, -.1, .35), SUAVE),
        'abierto': (e(.56, -.13, 1.55), e(.40, .02, 1.20), e(.55, -.12, .82), e(-.72, -.25, .55), {'indice': (2, 6, 4), 'medio': (4, 8, 6), 'anular': (8, 12, 8), 'menique': (10, 14, 8)}),
        'junta': (e(.012, -.245, 1.20), e(.28, .0, 1.05), e(-.10, -.30, .95), e(.12, -.95, -.30), (0, 3, 2)),
        'frente': (e(.10, -.20, 1.62), e(.34, -.12, 1.38), e(-.92, .0, .18), e(0, -.35, .95), SUAVE),
        'asombro': (e(.36, -.30, 1.42), e(.36, .02, 1.14), e(.10, -.30, .95), e(-.85, -.45, .05), SUAVE),
        'carga': (e(.06, -.23, 1.10), e(.33, .0, 1.05), e(-.95, -.22, .05), e(.05, -.4, .9), {'indice': (24, 30, 18), 'medio': (26, 32, 18), 'anular': (30, 34, 18), 'menique': (32, 34, 18)}),
    }[que]
    d = c.DESP if hasattr(c, 'DESP') else V()
    c.brazo(l, V(P[0]) + d, V(P[1]) + d, dedos=P[2], eje=P[3], clav=(3 if P[0][2] > 1.4 else 0, -6)); c.dedos(l, P[4], abre=4 if que in ('abierto', 'asombro') else 0)
    if P[4] is PUNO: c.cierra_pulgar(l)


def pose(izq, der, giro=0, ladeo=0, cabeza=(6, 0, 0), hinca=0, inclina=0):
    def f(c):
        baja, atras = (.435 if hinca == 1 else .40, .0) if hinca else (.004, 0)
        tronco(c, giro, ladeo, cabeza, baja, inclina, atras); c.DESP = c.P['pecho'].translation - V((0, .02, 1.28)); c.DESP.x *= .6
        brazo(c, 'L', izq); brazo(c, 'R', der)
        if hinca == 1:      # las dos rodillas en tierra
            for l, s in (('L', 1), ('R', -1)): c.pierna(l, (s * .11, .37, .10), rodilla=(0, -.6, -.8), talon=70)
        elif hinca == 2:    # una rodilla en tierra
            c.pierna('L', (.13, -.32, .085), rodilla=(0, -1, .6)); c.pierna('R', (-.11, .40, .10), rodilla=(0, -.5, -.9), talon=70)
        else: c.pierna('L', (.11, -.05, .085), pie=16); c.pierna('R', (-.12, .06, .085), pie=26)
    return f


def cuerpo_en(f, orejas=True, joven=False):
    POSES['_'] = f; c, obs = base('_', orejas)
    if joven:       # sin arco de las cejas, quijada angosta, labios llenos
        obs = [o for i, o in enumerate(obs) if i not in (len(obs) - 6, len(obs) - 5, len(obs) - 2, len(obs) - 1)]; me = obs[0].data; no = [v.normal.copy() for v in me.vertices]; R = c.Mcabeza.to_quaternion(); g = lambda q, x, y, z, s_: math.exp(-((abs(q[0]) - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2) / s_ ** 2)
        for i in np.nonzero(c.reposo_co[:, 2] > 1.45)[0]:
            q = c.reposo_co[i]; v = me.vertices[int(i)]; v.co += no[i] * (-.0060 * g(q, .026, -.125, 1.588, .016) + .0045 * g(q, .036, -.105, 1.530, .022) + .0022 * g(q, .010, -.135, 1.522, .010) - .004 * g(q, .0, -.15, 1.55, .012)) - R @ V((q[0] * .16 * min(1, max(0, (1.545 - q[2]) / .04)) * (q[1] < .02), 0, 0))
    c.tb = bvh(recorta(c.m1, c.wbrazo < .45)); c.hombros = bvh(recorta(c.m1, c.pesos(['ante', 'mano', *DEDOS], c.m1) < .5)); return c, obs


# ------------------------------------------------------------------ ropa
def centro(c): p = c.punto('pelvis'); return ejez((0, p.x, p.y + .01), (.5, p.x, p.y), (p.z, p.x, p.y), (c.punto('pecho').z, c.punto('pecho').x, c.punto('pecho').y))


def tunica(c, vuelo=.09, pliegues=9, amp=.046, sem=1, ciñe=.030, z1=.006, hondo=.030):
    """Hasta el suelo, ceñida con cinto, con blusa encima y pliegues tubulares abajo"""
    zp = c.punto('pecho', .1).z; zc = c.punto('lomo', .35).z; s = faldon(c.tb, zp, z1, centro(c), .014, vuelo, n=150, m=70, pliegues=pliegues, amp=amp, sem=sem); e = centro(c)
    for v in s.data.vertices:
        x, y = e(v.co.z); d = V((v.co.x - x, v.co.y - y, 0)); d.normalize(); t = v.co.z - zc
        v.co -= d * (ciñe * math.exp(-(t / .030) ** 2) - ciñe * .75 * math.exp(-((t - .075) / .045) ** 2)); v.co.z = max(v.co.z, .004)
    pliega(s, azimut(0, 0, .24), hondo, 8, 1.1, lambda p: .35 + .65 * min(1, max(0, (zc - p.z) / .3)), sem); pliega(s, azimut(0, 0, .24), hondo * .7, 15, 2.4, lambda p: max(0, 1 - abs(p.z - zc) / .22), sem + 3)
    c.zc = zc; c.falda = s; tor = recorta(c.m1, (c.r1[:, 2] > 1.1) & (c.r1[:, 2] < 1.40 + .22 * np.abs(c.r1[:, 0])) & (c.wbrazo < .6), 'torso'); suaviza(tor, 16, .5); infla(tor, .019); pliega(tor, (.35, 0, 1), .016, 10, 2.4, None, sem); c.tor = tor
    return [grosor(s, .012), grosor(tor, .014)]


def mangas(c, off=.022, campana=.020, cuelga=.05, t1=.93, sem=1, lados='LR'):
    out = []; c.mangas = getattr(c, 'mangas', [])
    for l in lados:
        m = manga(c, l, off, -.05, t1, crece=.05, campana=campana, sem=sem, cuadros=10); u = c.punto('mano.' + l); a = c.punto('ante1.' + l); d = (u - a).normalized()
        h0 = c.punto('brazo.' + l); hd = (a - h0).normalized(); nm = [v.normal.copy() for v in m.data.vertices]
        for v, n_ in zip(m.data.vertices, nm): v.co -= n_ * .020 * min(1, max(0, 1 - ((v.co - h0).dot(hd) + .02) / .09))
        for v in m.data.vertices:
            k = max(0, (v.co - a).dot(d) / (u - a).length); eje = a + d * (v.co - a).dot(d); b = min(1, max(0, (eje.z - v.co.z) / .05 + .3)); v.co.z -= cuelga * k * k * b
        lz = max(bordes(m), key=lambda l_: sum(((p - c.punto('brazo.' + l)).length for p in l_)) / len(l_)); out += [tubo(lz[::2], .0055, True, 7), grosor(m, .010)]; c.mangas.append(m)
    return out


def cinto(c, soga_=False, caida=0.):
    ar = bvh(c.falda); pt = anillo(ar, c.punto('lomo', .35), (0, 0, 1), .004, 64); out = soga(pt, .010) if soga_ else [tubo(pt, .009, True, 8, aplana=(2.1, .8), arriba=(0, 0, 1))]
    if caida:
        f = min(pt, key=lambda p: p.y + abs(p.x - .05)); L = []
        for i in range(12): z = f.z - caida * i / 11; h = ar.ray_cast(V((f.x + .012 * math.sin(i), -1, z)), V((0, 1, 0))); L.append(h[0] + V((0, -.010, 0)) if h[0] else V((f.x, f.y - .02, z)))
        out += soga(L, .0085, .04, False) if soga_ else [tubo(L, .011, lados=8, aplana=(1.6, .6), arriba=(1, 0, 0))]
        if soga_: out += [revolucion([(.004, -.018), (.017, -.010), (.019, 0), (.017, .010), (.004, .018)], L[i] + V((0, -.004, 0)), (0, 0, 1), 12) for i in (4, 7, 10)]
    return out


def manto(c, abre, z1=.10, off=.030, vuelo=.05, pliegues=8, amp=.036, sem=5, tope=.29, diag=None, orla=.0085, hondo=.034, cola=.14, z0=None):
    """Paño sobre los hombros. abre(z) -> (desde, hasta) del hueco, en grados desde el frente hacia su izquierda; None si cierra."""
    z0 = z0 or c.punto('cuello', .15).z; ar = bvh(recorta(c.m1, (c.pesos(['ante', 'mano', *DEDOS], c.m1) < .5) & (c.r1[:, 2] < 1.46)), c.falda); e0 = centro(c); n = 180
    s = faldon(ar, z0, z1, e0, off, vuelo, n=n, m=80, pliegues=pliegues, amp=amp, sem=sem, tope=tope); ang = lambda p: math.degrees(math.atan2(p.x - e0(p.z)[0], -(p.y - e0(p.z)[1])))
    pliega(s, diag or azimut(0, 0, .26), hondo, 7, 1.3, lambda p: min(1, max(.15, (z0 - p.z) / .25)), sem)
    for v in s.data.vertices: a = math.radians(ang(v.co)); k = min(1, max(0, (z0 - .5 - v.co.z) / .5)) if z0 - z1 > .7 else 0; v.co.z += k * cola * (.5 + .5 * math.sin(a + sem) + .22 * math.sin(3 * a + sem))
    q = []
    for v in s.data.vertices: h = abre(v.co.z - c.DESP.z); a = ang(v.co); q.append(not (h and h[0] < a < h[1]))
    r = recorta(s.data, np.array(q), 'manto'); bpy.data.objects.remove(s); out = [tubo([p for p in l[::3]], orla, True, 7) for l in bordes(r)]; suaviza(r, 1, .4, False); c.manto = r; return out + [grosor(r, .016)]


def lazada(z_alto, z_bajo, izq=30, der=-120):
    """Hueco del manto terciado: descubre el hombro derecho y se cierra en la cadera"""
    def f(z):
        t = (z - z_bajo) / (z_alto - z_bajo)
        if t <= 0: return None
        t = min(1, t); return (12 + (der - 12) * t ** .6, 14 + (izq - 14) * t ** .7)
    return f


def velo(c, z1=1.16, abre=62, off=.016, sem=2, tope=.27, vuelo=.03):
    """Paño de la coronilla a los hombros, abierto en la cara"""
    M = c.Mcabeza; pe = Pelo(c, 3); r = c.reposo_co; o = recorta(c.posada, (r[:, 2] > np.where(r[:, 1] < -.085, 1.655, 1.60)) & (np.abs(r[:, 0]) < .078), 'velo'); suaviza(o, 14, .5); infla(o, off + .004); out = [grosor(o, .022)]
    ar = bvh(recorta(c.m1, (c.wbrazo < .6) & (np.abs(c.r1[:, 0]) < .23) & (c.r1[:, 2] > 1.05)), o); nc = c.punto('cuello', .3); ce = M @ V((0, -.03, 1.60)); z0 = ce.z + .012; zz = c.DESP.z
    s = faldon(ar, z0, z1 + zz, ejez((z1 + zz, nc.x, nc.y + .01), (nc.z, nc.x, nc.y + .01), (ce.z, ce.x, ce.y)), .004, vuelo, n=150, m=48, pliegues=7, amp=.016, sem=sem, tope=tope); e = ejez((nc.z, nc.x, nc.y), (ce.z, ce.x, ce.y)); mira = math.degrees(math.atan2(*[(M.to_quaternion() @ V((0, -1, 0)))[i] * (1, -1)[i] for i in (0, 1)]))
    pliega(s, azimut(0, 0, .16), .011, 11, 1.6, None, sem); q = [abs((math.degrees(math.atan2(v.co.x - e(v.co.z)[0], -(v.co.y - e(v.co.z)[1]))) - mira + 180) % 360 - 180) > abre * (1 if v.co.z > nc.z + .02 else .8) for v in s.data.vertices]
    w = recorta(s.data, np.array(q), 'velo2'); bpy.data.objects.remove(s); return out + [tubo(l[::3], .0075, True, 7) for l in bordes(w)[:1]] + [grosor(w, .014)]


# ------------------------------------------------------------------ cabeza
def melena(c, largo=.12, corta=False, sem=5, entrada=0.):
    pe = Pelo(c, sem); pe.casco(lambda x, y: 1.640 + entrada if y < -.095 else (1.59 if y < -.03 else 1.52), .010)
    for f0, n, off in ((4, 13, .009), (26, 22, .012), (48, 34, .009)):
        for i in range(n):
            a = (360 * i / n + f0 + 180) % 360 - 180
            if abs(a) < 40: pe.mechon(a, f0 + 4, 52, r=.011, off=off, riza=9, abre=30 if a > 0 else -30, fin=.3, ancho=1.3)
            else: pe.mechon(a, f0, 96 if abs(a) < 110 else 110, cuelga=.02 if corta else largo * pe.rnd.uniform(.75, 1.1), r=.0135, off=off, riza=12 if corta else 7, fin=.3, ancho=1.25)
    return pe.obs


def barba(c, largo=.07, sem=8):
    M = c.Mcabeza; ar = c_arbol(c); rn = random.Random(sem); out = []
    def pega(x, z, off): h = ar.ray_cast(V((x, -1, z)), V((0, 1, 0))); return (h[0] if h[0] else V((x, -.05, z))) + V((0, -off, 0))
    r = c.reposo_co; x, y, z = np.abs(r[:, 0]), r[:, 1], r[:, 2]; boca = (x < .026) & (np.abs(z - 1.529) < .008); m = recorta(c.posada, (z > 1.470) & (z < 1.519 + np.interp(x, [0, .03, .05, .066, .08], [-.004, .002, .022, .050, .062])) & (y < -.005) & (x < .076) & ~boca, 'barba'); suaviza(m, 6, .5); cz = M @ V((0, 0, 1.50))
    infla(m, lambda p: .0085 + .0050 * math.sin(p.x * 420 + 5 * noise.noise(p * 30)) + .004 * min(1, max(0, (cz.z - p.z) / .03))); out.append(grosor(m, .014))
    for fila, (dz, k) in enumerate(((0, 1.), (-.014, .9), (-.028, .8))):
        for i in range(17):
            u = (i - 8) / 8 + rn.uniform(-.03, .03); x = u * .056; z = 1.508 + .034 * abs(u) ** 2.2 + dz * (1 - .5 * abs(u)); a = pega(x, z, .001); L = largo * k * (1 - .45 * abs(u)) * rn.uniform(.85, 1.15)
            b = a + V((x * .08, -.010 * (1 - abs(u)), -L * .45)); d = b + V((-x * .22 + .006 * math.sin(i * 2.1), .004, -L * .6)); ps = curva([a, a.lerp(b, .5) + V((0, -.006, 0)), b, d], 9)
            out.append(tubo([M @ p for p in ps], [.0045, .0072, .0082, .0084, .0078, .0068, .0054, .0038, .0016], lados=6, aplana=(1.15, .8), arriba=(1, 0, 0)))
    for s in (1, -1):
        for k in range(4):
            ps = [pega(s * .004, 1.5365 - k * .0025, .003), pega(s * .016, 1.5335 - k * .002, .006), pega(s * .030, 1.525 - k * .002, .005), pega(s * .036, 1.508, .006)]
            out.append(tubo([M @ p for p in curva(ps, 8)], [.0035, .005, .0056, .0055, .0048, .004, .003, .0014], lados=6))
    return out


def nimbo(c, r=.17, rayos=0):
    ce = c.Mcabeza @ V((0, .055, 1.62)); return [revolucion([(.004, -.006), (r * .94, -.006), (r, .0), (r * .94, .006), (.004, .006)], ce, (0, -1, 0), 40)]


# ------------------------------------------------------------------ lo que llevan
def libro(c, l='L', giro=12):
    s = 1 if l == 'L' else -1; g = c.agarre(l)[0]; ce = g + V((-s * .030, -.020, .085)); q = Q((0, 0, 1), math.radians(-s * 14)) @ Q((0, 1, 0), math.radians(s * giro)) @ Q((1, 0, 0), math.radians(-10)); o = [caja((.150, .046, .215), ce, q, .006), caja((.158, .012, .225), ce + q @ V((0, -.024, 0)), q, .004), caja((.158, .012, .225), ce + q @ V((0, .024, 0)), q, .004)]
    return o + [caja((.018, .010, .150), ce + q @ V((0, -.032, 0)), q, .003), caja((.095, .010, .018), ce + q @ V((0, -.032, .028)), q, .003)]


def vara(c, l, alto, r=.012, abajo=.01):
    ce, _ = c.agarre(l); return ce, [tubo([V((ce.x, ce.y, abajo)), V((ce.x, ce.y, (alto + abajo) / 2)), V((ce.x, ce.y, alto))], r, lados=10)]


def cruz_en(p, alto, q=Q()):
    return [caja((alto * .11, alto * .09, alto), p, q, .003), caja((alto * .58, alto * .09, alto * .11), p + q @ V((0, 0, alto * .20)), q, .003)]


def flor(p, r=.030, sem=0):
    o = [revolucion([(.002, -r * .3), (r * .35, -r * .2), (r * .4, r * .15), (.002, r * .3)], p, (0, -1, .2), 10)]
    for i in range(6): a = i * math.pi / 3 + sem; d = V((math.cos(a), -.35, math.sin(a))); o.append(tubo([p, p + d * r * .6 + V((0, -r * .2, 0)), p + d * r * 1.25], [r * .16, r * .42, r * .08], lados=8, aplana=(1, .5), arriba=(-math.sin(a), 0, math.cos(a))))
    return o


def corona(c, alto=.075, puntas=8, r=(.088, .102)):
    ce = c.Mcabeza @ V((0, -.028, 1.648)); q = c.Mcabeza.to_quaternion(); o = []; n = 64; vs, fs = [], []
    for j in range(7):
        for i in range(n):
            a = 2 * math.pi * i / n; k = j / 6; h = .028 + alto * (.35 + .65 * abs(math.cos(a * puntas / 2)) ** 1.6); vs.append(ce + q @ V((math.sin(a) * r[0] * (1 + .16 * k), -math.cos(a) * r[1] * (1 + .16 * k), h * k)))
    for j in range(6):
        for i in range(n): b = (i + 1) % n; fs.append((j * n + i, j * n + b, (j + 1) * n + b, (j + 1) * n + i))
    me = bpy.data.meshes.new('corona'); me.from_pydata(vs, [], fs); o.append(grosor(malla_ob('corona', me), .010, 0))
    o.append(tubo([ce + q @ V((math.sin(2 * math.pi * i / 40) * r[0] * 1.02, -math.cos(2 * math.pi * i / 40) * r[1] * 1.02, .006)) for i in range(40)], .009, True, 8))
    return o + [revolucion([(.001, -.010), (.010, 0), (.001, .010)], ce + q @ V((math.sin(a) * r[0] * 1.18, -math.cos(a) * r[1] * 1.18, .030 + alto)), (0, 0, 1), 8) for a in (2 * math.pi * i / puntas for i in range(puntas))]


def mitra(c, alto=.255):
    ce = c.Mcabeza @ V((0, -.030, 1.632)); q = c.Mcabeza.to_quaternion() @ Q((1, 0, 0), math.radians(-5)); n = 96; vs, fs = [], []; m = 16
    for j in range(m + 1):
        k = j / m
        for i in range(n):
            a = 2 * math.pi * i / n; frente = abs(math.cos(a)); pico = .30 + .70 * max(0, 1 - (abs(math.sin(a)) ** 1.25)); h = alto * pico * k; ab = 1 + .14 * math.sin(min(1, h / alto / .5) * math.pi / 2) - .18 * max(0, h / alto - .5)
            vs.append(ce + q @ V((math.sin(a) * .089 * ab, -math.cos(a) * .106 * (1 - .52 * (h / alto) ** 1.5), h)))
    for j in range(m):
        for i in range(n): b = (i + 1) % n; fs.append((j * n + i, j * n + b, (j + 1) * n + b, (j + 1) * n + i))
    me = bpy.data.meshes.new('mitra'); me.from_pydata(vs, [], fs); o = [grosor(malla_ob('mitra', me), .012, 0)]; fila = lambda j: [V(vs[j * n + i]) for i in range(0, n, 2)]
    o += [tubo(fila(0), .008, True, 8, aplana=(1.8, .8), arriba=(0, 0, 1)), tubo(fila(3), .0045, True, 6), tubo(fila(m), .0070, True, 8)]
    for s in (0, n // 2): o.append(tubo([V(vs[j * n + s]) + (V(vs[j * n + s]) - ce).normalized() * .003 for j in range(m + 1)], .0085, lados=8, aplana=(1.6, .6), arriba=(1, 0, 0)))
    for x in (-.042, .042): o.append(revolucion([(.002, -.006), (.017, 0), (.002, .010)], ce + q @ V((x, -.098, .105)), (0, -1, .1), 8))
    tapa = casco_de([ce + q @ V((math.sin(a) * .085 * e, -math.cos(a) * .10 * e, z)) for a in np.linspace(0, 6.28, 16) for e, z in ((1, 0), (.7, .09))]); return o + [tapa]


def casco_de(pts):
    b = bmesh.new(); [b.verts.new(p) for p in pts]; bmesh.ops.convex_hull(b, input=b.verts[:]); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); me = bpy.data.meshes.new('casco'); b.to_mesh(me); b.free(); return malla_ob('casco', me)


def pluma(p, d, largo, ancho, no):
    """Pluma: hoja larga, abombada y con raquis"""
    d = V(d).normalized(); no = V(no); no = (no - d * no.dot(d)).normalized(); w = d.cross(no); vs, fs = [], []; m, n = 14, 9
    for j in range(m + 1):
        t = j / m; an = ancho * min(1, (t * 4 + .25)) * (1 - max(0, (t - .72) / .28) ** 2.2) ** .5 + 1e-4
        for i in range(n): u = i / (n - 1) * 2 - 1; vs.append(p + d * largo * (t - .06 * abs(u) ** 2) + w * u * an + no * (.012 * (1 - u * u) + (.006 if abs(u) < .05 else 0) + .0025 * math.cos(u * 18 + t * 30) * abs(u)))
    for j in range(m):
        for i in range(n - 1): k = j * n + i; fs.append((k, k + 1, k + n + 1, k + n))
    me = bpy.data.meshes.new('pluma'); me.from_pydata(vs, [], fs); return grosor(malla_ob('pluma', me), .012, -1)


def alas(c, abre=.06, sube=-.02):
    """Plegadas: arrancan de la espalda, rebasan los hombros y bajan hasta las corvas"""
    o = []; b = c.punto('pecho', .3)
    for s in (1, -1):
        r = b + V((s * .06, .135, -.02)); cod = b + V((s * (.17 + abre * .4), .175, .27 + sube)); f = [r, r.lerp(cod, .5) + V((s * .035, .01, .02)), cod, cod + V((s * .060, .0, -.075))]; borde = curva(f, 16)
        o.append(tubo(borde, [.022 + .016 * math.sin(i / 15 * 3.1) for i in range(16)], lados=10))
        for fila, (n, L, an, y) in enumerate(((10, .80, .036, .018), (9, .46, .032, .0), (9, .24, .028, -.016))):
            for i in range(n):
                t = i / (n - 1); p = V(borde[int(3 + t * 12)]) + V((0, y, 0)); d = V((s * (-.10 + (.10 + abre * .55) * t), .02, -1)); o.append(pluma(p, d, L * (.62 + .38 * t), an, (s * .15, -1, 0)))
    return o


# ------------------------------------------------------------------ una sola malla
def funde(c, obs, voxel=.0032, barro=1.):
    manos = [x for l in 'LR' for x in c.agarre(l)[0]]; cara = c.Mcabeza @ V((0, -.11, 1.57))
    for o in list(bpy.data.objects):
        if o not in obs: bpy.data.objects.remove(o)
    for o in obs: o.data.materials.clear(); o.hide_viewport = o.hide_render = False
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); a = bpy.context.object
    m = a.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; aplica(a); suaviza(a, 2, .4); b = bmesh.new(); b.from_mesh(a.data); b.normal_update()
    for v, x in [(v, v.normal * barro * min(1, max(.15, ((v.co - cara).length - .06) / .08)) * (.0016 * noise.noise(v.co * 24) + .0008 * noise.noise(v.co * 70))) for v in b.verts]: v.co += x; v.co.z = max(v.co.z, 0)
    b.to_mesh(a.data); b.free(); [setattr(p, 'use_smooth', True) for p in a.data.polygons]; a['cara'] = list(cara); a['manos'] = manos; return a


# ------------------------------------------------------------------ los santos
def libro_():
    """Apóstol con libro: túnica, manto terciado, barba"""
    c, o = cuerpo_en(pose('libro', 'pecho', giro=8, ladeo=3, cabeza=(8, -12, 4)), False); o += tunica(c, sem=2) + mangas(c, sem=2) + cinto(c) + manto(c, lazada(1.42, .84, 34, -125), .20, sem=4, diag=lambda p: (-p.z * .8 + p.x * .6, p.x * .8 + p.z * .6 + (.6 * p.y if p.y > 0 else -.6 * p.y))) + melena(c, .06, entrada=.012) + barba(c, .085) + libro(c); return c, o


def vara_():
    """San José: vara florida"""
    c, o = cuerpo_en(pose('pecho', 'baculo', giro=-6, ladeo=-3, cabeza=(8, 14, -4)), False); o += tunica(c, sem=7) + mangas(c, sem=5) + cinto(c, caida=.30) + manto(c, lambda z: (-62, 30 + max(0, 1.1 - z) * 20) if z > .3 else (-55, 45), .16, sem=9) + melena(c, .11) + barba(c, .055, 3); ce, v = vara(c, 'R', 1.74); o += v
    for i, (dx, dz) in enumerate(((0, 1.78), (.045, 1.71), (-.04, 1.69), (.03, 1.62), (-.03, 1.60))): o += flor(V((ce.x + dx, ce.y - .02, dz)), .030, i)
    return c, o


def obispo():
    c, o = cuerpo_en(pose('baculo', 'bendice', giro=4, cabeza=(4, -6, 0))); o += tunica(c, sem=3, ciñe=.012) + mangas(c, off=.026, campana=.030, sem=3) + manto(c, lambda z: (-26 - max(0, 1.38 - z) * 34, 26 + max(0, 1.38 - z) * 34) if z < 1.33 else None, .05, off=.034, vuelo=.09, sem=12, orla=.013) + barba(c, .05, 5) + mitra(c); pe = Pelo(c, 3); [pe.mechon(a, 74, 104, cuelga=.02, r=.011, off=.002, riza=5, n=8) for a in range(70, 291, 7)]; o += pe.obs
    x = c.punto('pecho', .2); h = bvh(c.manto, c.tor).ray_cast(V((x.x, -1, 1.325)), V((0, 1, 0)))[0] or V((x.x, -.15, 1.325)); o += [revolucion([(.004, -.004), (.034, -.002), (.040, .006), (.026, .014), (.004, .020)], h, (0, -1, .1), 20), caja((.16, .020, .034), h + V((0, .004, 0)), Q(), .006)]
    ar = bvh(c.falda, c.tor)      # estolón y orla del alba
    for s in (-.055, .055):
        L = [ar.ray_cast(V((x.x + s, -1, z)), V((0, 1, 0)))[0] for z in np.linspace(1.24, .38, 16)]; o.append(tubo([p + V((0, -.006, 0)) for p in L if p], .012, lados=8, aplana=(1.9, .5), arriba=(1, 0, 0)))
    ce, v = vara(c, 'L', 1.70, .0125); o += v; o += [revolucion([(.012, -.03), (.024, -.015), (.026, 0), (.024, .015), (.012, .03)], V((ce.x, ce.y, 1.70)), (0, 0, 1), 16)]
    o.append(tubo([V((ce.x - .070 * (1 - i / 34 * .78) * math.cos(3.14 - i * .27) - .070 + .0, ce.y, 1.80 + .078 * (1 - i / 34 * .78) * math.sin(3.14 - i * .27))) if i else V((ce.x, ce.y, 1.71)) for i in range(35)], [.0125 - .005 * i / 34 for i in range(35)], lados=9)); return c, o


def monja():
    """Santa Rosa o Santa Catalina: hábito, escapulario, toca, velo y flores"""
    c, o = cuerpo_en(pose('carga', 'pecho', giro=-5, ladeo=2, cabeza=(9, 10, 4)), joven=True); o += tunica(c, sem=11, ciñe=.012, pliegues=11) + mangas(c, off=.030, campana=.050, cuelga=.12, sem=9); ar = bvh(c.falda, c.tor)
    # escapulario
    vs, fs = [], []; m = 60; x0 = c.punto('torax').x
    for j in range(m + 1):
        z = 1.34 + (.17 - 1.34) * j / m
        for i in range(13): x = x0 + (i / 12 * 2 - 1) * (.092 + .035 * j / m); h = ar.ray_cast(V((x, -1, z)), V((0, 1, 0)))[0]; vs.append((x, (h.y if h else -.12), z))
    y = np.array(vs)[:, 1].reshape(m + 1, 13)
    for _ in range(4): y[1:-1] = (y[:-2] + y[1:-1] + y[2:]) / 3
    vs = [(v[0], y[k // 13, k % 13] - .020 - .004 * math.sin(k % 13 * 1.4), v[2]) for k, v in enumerate(vs)]
    for j in range(m):
        for i in range(12): k = j * 13 + i; fs.append((k, k + 1, k + 14, k + 13))
    me = bpy.data.meshes.new('esc'); me.from_pydata(vs, [], fs); e = malla_ob('esc', me); o += [tubo(l[::2], .0055, True, 6) for l in bordes(e)] + [grosor(e, .012, 0)]
    # toca: ciñe la cara y cubre el cuello
    M = c.Mcabeza; r = c.reposo_co; dentro = ((r[:, 0] / .060) ** 2 + ((r[:, 2] - 1.560) / .090) ** 2 < 1) & (r[:, 1] < -.04); t = recorta(c.posada, (r[:, 2] > 1.40) & (np.abs(r[:, 0]) < .16) & ~dentro, 'toca'); suaviza(t, 12, .5); infla(t, .008); o += [tubo(min(bordes(t), key=lambda l: (sum(l, V()) / len(l) - M @ V((0, -.12, 1.57))).length)[::2], .0060, True, 8), grosor(t, .014)]
    o += velo(c, 1.02, 58, .020, 4)
    ce = (c.agarre('L')[0] + c.agarre('R')[0]) / 2 + V((-.01, -.045, .035))
    for i, (x, z) in enumerate(((0, 0), (.045, .012), (-.042, .015), (.022, .050), (-.022, .052), (0, .088))): o += flor(ce + V((x, -.012 * (1 - abs(x) * 10), z)), .027, i)
    o += [tubo([ce + V((0, .01, -.01)), ce + V((.02, .0, -.10))], [.022, .010], lados=8)] + cinto(c, True, .36); return c, o


def angel():
    c, o = cuerpo_en(pose('junta', 'junta', cabeza=(10, 6, 5), ladeo=3), False, True); o += tunica(c, sem=14, vuelo=.11, amp=.044, pliegues=8, ciñe=.040) + mangas(c, off=.026, campana=.035, cuelga=.07, sem=4) + cinto(c, caida=.22) + melena(c, .035, True, 9) + alas(c)
    s = faldon(bvh(c.falda), c.zc + .02, .62, centro(c), .012, .06, n=150, m=30, pliegues=8, amp=.030, sem=5); pliega(s, azimut(0, 0, .24), .014, 9, 1.4, None, 3); lz = min(bordes(s), key=lambda l: sum(p.z for p in l) / len(l)); o += [tubo(lz[::3], .0075, True, 7), grosor(s, .013)]; return c, o


def fraile():
    """San Francisco: hábito, capucha, cordón de tres nudos y crucifijo"""
    c, o = cuerpo_en(pose('pecho', 'carga', giro=5, ladeo=-3, cabeza=(10, 12, 6))); o += tunica(c, sem=5, vuelo=.07, pliegues=8, amp=.040, ciñe=.030, hondo=.032) + mangas(c, off=.032, campana=.045, cuelga=.10, sem=6) + cinto(c, True, .52)
    nc = c.punto('cuello', .10); e = faldon(bvh(recorta(c.m1, c.r1[:, 2] > 1.0), c.tor), 1.44, 1.19, ejez((1.0, nc.x, nc.y), (1.45, nc.x, nc.y)), .018, .03, n=132, m=30, pliegues=7, amp=.012, sem=5, tope=.235); suaviza(e, 6, .5, False); pliega(e, azimut(nc.x, nc.y, .2), .010, 9, 2, None, 4); lz = min(bordes(e), key=lambda l: sum(p.z for p in l) / len(l)); o += [tubo(lz[::3], .0075, True, 7), grosor(e, .014)]
    for dz, r, k in ((.006, .024, 1.20), (.034, .020, 1.10)): o.append(tubo([nc + (p - nc) * k + V((0, .018, dz + .050 * max(0, p.y - nc.y) / .1)) for p in anillo(c.tb, nc + V((0, 0, .015)), (0, -.25, 1), .012, 48, .3)], r, True, 10, aplana=(1.2, .9), arriba=(0, 0, 1)))
    pe = Pelo(c, 31); [pe.mechon(a, 62, 88 if not 100 < a % 360 < 260 else 106, r=.012, off=.004, riza=5, n=8) for a in range(0, 360, 8)]; o += pe.obs + barba(c, .040, 6); ce = (c.agarre('L')[0] + c.agarre('R')[0]) / 2; o += cruz_en(ce + V((-.02, -.050, .075)), .30, Q((0, 1, 0), math.radians(-16)) @ Q((1, 0, 0), math.radians(-8))); return c, o


# ------------------------------------------------------------------ los de los relieves
def cristo():
    c, o = cuerpo_en(pose('abierto', 'abierto', cabeza=(-6, 4, 3), ladeo=3), False); o += tunica(c, sem=21, vuelo=.10, amp=.045, pliegues=8, hondo=.032) + mangas(c, off=.030, campana=.045, cuelga=.13, sem=2) + cinto(c) + manto(c, lazada(1.42, .80, 34, -120), .30, sem=8, hondo=.036, diag=lambda p: (-p.z * .75 + p.x * .65, p.x * .75 + p.z * .65)) + melena(c, .13) + barba(c, .055); return c, o


def profeta(brazos, cabeza, sem, tablas=False, largo=.12):
    c, o = cuerpo_en(pose(*brazos, giro=-10, cabeza=cabeza), False); o += tunica(c, sem=sem, amp=.044) + mangas(c, off=.028, campana=.03, cuelga=.08, sem=sem) + cinto(c) + manto(c, lazada(1.42, .82, 34, -120), .22, sem=sem + 1, hondo=.036) + melena(c, .08, entrada=.014) + barba(c, largo)
    if tablas:
        g = c.agarre('L')[0]; q = Q((0, 0, 1), -.2) @ Q((0, 1, 0), .15)
        for s in (-1, 1): p = g + V((-.03 + s * .062, -.035, .12)); o += [caja((.118, .034, .25), p, q, .006), revolucion([(.004, -.017), (.059, -.017), (.059, .017), (.004, .017)], p + q @ V((0, 0, .12)), q @ V((0, -1, 0)), 28)] + [caja((.075, .008, .010), p + q @ V((0, -.019, .09 - .034 * i)), q, .002) for i in range(5)]
    return c, o


def hincado(brazos, cabeza, sem, hinca=1, inclina=8, pelo=.08, barbado=.05, extra=None, manto_=True):
    c, o = cuerpo_en(pose(*brazos, cabeza=cabeza, hinca=hinca, inclina=inclina), False, not barbado); o += tunica(c, sem=sem, vuelo=.10, amp=.045, pliegues=9, hondo=.032, ciñe=.02) + mangas(c, off=.028, campana=.03, cuelga=.07, sem=sem) + cinto(c)
    if manto_: o += manto(c, lazada(1.42, 1.0, 34, -115), .04, vuelo=.08, sem=sem + 2, tope=.32, hondo=.036)
    o += melena(c, pelo, sem=sem) + (barba(c, barbado, sem) if barbado else []); o += extra(c) if extra else []; return c, o


def cofre(c): g = (c.agarre('L')[0] + c.agarre('R')[0]) / 2; return [caja((.23, .13, .085), g + V((0, -.02, .050)), Q(), .008), tubo([g + V((x, -.03, .092)) for x in (-.11, 0, .11)], .055, lados=14), caja((.03, .012, .04), g + V((0, -.10, .075)), Q(), .003)]


def copa(c): g = (c.agarre('L')[0] + c.agarre('R')[0]) / 2; return [revolucion([(.002, -.06), (.045, -.06), (.045, -.05), (.014, -.03), (.014, 0), (.045, .025), (.055, .06), (.055, .09), (.060, .095), (.040, .125), (.012, .15), (.016, .165), (.002, .18)], g + V((0, -.03, .02)), (0, 0, 1), 26)]


def rey(brazos, cabeza, sem, extra, hinca=0, largo=.07):
    c, o = cuerpo_en(pose(*brazos, cabeza=cabeza, hinca=hinca, giro=6, inclina=5 if hinca else 0), False); o += tunica(c, sem=sem, amp=.045, hondo=.032) + mangas(c, off=.030, campana=.04, cuelga=.10, sem=sem) + cinto(c, caida=0 if hinca else .25) + manto(c, lambda z: (-48 - 14 * math.sin(z * 4), 48 + 14 * math.sin(z * 4)), .02, vuelo=.13, off=.034, sem=sem + 3, orla=.016, hondo=.036, tope=.31) + melena(c, .07, sem=sem) + (barba(c, largo, sem) if largo else []) + corona(c) + extra(c); return c, o


def nino(p, q=Q(), k=1.):
    """Niño envuelto en pañales, acostado a lo largo de X"""
    o = [revolucion([(.004, -.17), (.030, -.165), (.050, -.10), (.062, 0), (.058, .08), (.034, .125), (.004, .13)], V(), (1, 0, 0), 24)]; o += [tubo([V((x + .018 * math.sin(a), -.064 * math.cos(a) * s, .064 * math.sin(a) * s)) for a in np.linspace(0, 6.1, 26)], .0065, True, 6) for x, s in ((-.11, .72), (-.06, .92), (-.01, 1.0), (.04, 1.0))]
    ce = V((.185, 0, .012)); o += [revolucion([(.001, -.066), (.030, -.056), (.050, -.022), (.052, .012), (.036, .046), (.001, .060)], ce, (1, 0, 0), 24), revolucion([(.001, -.012), (.010, 0), (.001, .010)], ce + V((-.005, -.052, 0)), (0, -1, 0), 10), tubo([ce + V((.02, -.046, s * .018)) + V((0, 0, x)) for s in (-1, 1) for x in (-.006, .006)][:2], .004, lados=5), tubo([ce + V((.02, -.046, .018 + x)) for x in (-.006, .006)], .004, lados=5)]
    o += [revolucion([(.001, -.010), (.013, 0), (.001, .010)], ce + V((.034 * math.cos(a) + .012, -.036 * math.sin(a) * .6 + .004, .050 * math.cos(b))), (0, -1, 0), 8) for a in (0, .8, 1.6) for b in (0, 1, 2, 3)]
    for x in o: x.data.transform((Matrix.Translation(V(p)) @ q.to_matrix().to_4x4() @ Matrix.Scale(k, 4)))
    return o


def maria(brazos=('junta', 'junta'), cabeza=(16, -14, -6), hinca=1, extra=None, sem=17):
    c, o = cuerpo_en(pose(*brazos, cabeza=cabeza, hinca=hinca, inclina=6), False, True); o += tunica(c, sem=sem, amp=.045, hondo=.032) + mangas(c, off=.026, campana=.025, cuelga=.06, sem=sem) + cinto(c) + manto(c, lambda z: (-46, 40), .02, vuelo=.13, off=.034, sem=sem + 1, tope=.31, hondo=.036) + melena(c, .05, sem=2) + velo(c, 1.05, 56, .018, 7) + (extra(c) if extra else []); return c, o


def sienta_nino(c):
    g = (c.agarre('L')[0] + c.agarre('R')[0]) / 2; return nino(g + V((-.02, -.055, .085)), Q((0, 1, 0), math.radians(-28)), 1.1)


def cordero(c):
    g = (c.agarre('L')[0] + c.agarre('R')[0]) / 2 + V((0, -.03, .04)); rn = random.Random(4); o = [tubo([g + V((-.15, 0, 0)), g + V((-.09, -.01, .02)), g + V((.06, -.01, .025)), g + V((.13, -.02, .05))], [.035, .075, .072, .04], lados=14), tubo([g + V((.12, -.03, .06)), g + V((.17, -.05, .11)), g + V((.215, -.07, .085))], [.035, .036, .016], lados=10)]
    o += [revolucion([(.001, -.016), (.024, 0), (.001, .016)], g + V((rn.uniform(-.14, .08), -.078 + rn.uniform(-.006, .006), rn.uniform(-.045, .085))), (0, -1, 0), 8) for _ in range(60)]; return o + [tubo([g + V((x, -.03, -.05)), g + V((x + .02, -.055, -.14))], [.016, .010], lados=7) for x in (-.09, -.05, .05, .09)] + [tubo([g + V((.155, -.03 + s * .03, .125)), g + V((.135, -.03 + s * .06, .115))], [.013, .005], lados=6) for s in (-1, 1)]


GENTE = {
    'libro': libro_, 'vara': vara_, 'obispo': obispo, 'monja': monja, 'angel': angel, 'fraile': fraile, 'cristo': cristo,
    'moises': lambda: profeta(('libro', 'pecho'), (0, -10, 0), 23, True), 'elias': lambda: profeta(('pecho', 'asombro'), (0, 12, 0), 27, largo=.09),
    'pedro': lambda: hincado(('asombro', 'pecho'), (-24, 22, 0), 31), 'juan': lambda: hincado(('frente', 'cae'), (-26, 0, 6), 33, 2, 0, .12, 0), 'santiago': lambda: hincado(('junta', 'junta'), (-26, -24, 0), 35, barbado=.07),
    'maria': maria, 'madre': lambda: maria(('carga', 'carga'), (18, 12, 4), 1, sienta_nino, 19), 'jose': lambda: vara_(),
    'pastor': lambda: hincado(('junta', 'junta'), (10, 8, 0), 41, 1, 10, .05, .04, None, False), 'zagal': lambda: hincado(('carga', 'carga'), (8, 14, 4), 43, 0, 0, .04, 0, cordero, False),
    'gaspar': lambda: rey(('ofrece', 'ofrece'), (2, 8, 0), 51, cofre, 1, .09), 'melchor': lambda: rey(('ofrece', 'ofrece'), (6, 14, 0), 53, copa), 'baltasar': lambda: rey(('carga', 'pecho'), (4, 16, 0), 55, copa, largo=0),
}
SANTOS = ['libro', 'vara', 'obispo', 'monja', 'angel', 'fraile']
