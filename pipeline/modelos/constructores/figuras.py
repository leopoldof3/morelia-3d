"""Las cuatro figuras vestidas. Cada función devuelve la lista de mallas (alta) en espacio de la figura."""
import math, random
import numpy as np
from mathutils import Vector, Quaternion, Matrix, noise
from cuerpo import *
from ropa import *

R90 = math.pi / 2


def rasgos(c):
    """Párpados, cejas y labios marcados: a la escala del vóxel se pierden los del cuerpo base."""
    M = c.Mcabeza; ar = c_arbol(c); out = []
    for s in (1, -1):
        e = V((s * .0335, -.1195, 1.5695))
        for el, rr, k in ((20, .0026, .0150), (-28, .0017, .0144)):
            ps = [e + V((s * math.sin(math.radians(a)) * math.cos(math.radians(el * (1 - (a / 75) ** 2))), -math.cos(math.radians(a)) * math.cos(math.radians(el * (1 - (a / 75) ** 2))), math.sin(math.radians(el * (1 - (a / 75) ** 2))))) * k for a in range(-70, 71, 14)]
            out.append(tubo([M @ p for p in ps], [rr * (.5 + .5 * math.sin(i / 10 * math.pi)) for i in range(11)], lados=6))
        for dz, of in ((0, -.0005), (.0035, -.0012)):
            ps = []
            for i in range(9):
                t = i / 8; x = s * (.013 + .040 * t); z = 1.5885 + .0075 * math.sin(t * 2.2) - .004 * t + dz
                h = ar.ray_cast(V((x, -1, z)), V((0, 1, 0))); ps.append((h[0] if h[0] else V((x, -.13, z))) + V((0, -of, 0)))
            out.append(tubo([M @ p for p in ps], [.0032 * (.45 + .55 * math.sin((i + 1) / 10 * math.pi)) for i in range(9)], lados=6))
    return out


def base(nombre, orejas=True):
    c = Cuerpo(2); POSES[nombre](c); obs = c.aplica(); obs += rasgos(c)
    if not orejas:          # el pelo las tapa: se pliegan contra el cráneo
        for i in np.nonzero((np.abs(c.reposo_co[:, 0]) > .073) & (c.reposo_co[:, 2] > 1.49))[0]:
            x, y, z = c.reposo_co[i]; obs[0].data.vertices[int(i)].co = c.Mcabeza @ V((.073 * np.sign(x), y, z))
    c.r1, c.m1 = c.nivel(1); c.co1 = coords(c.m1)
    c.wbrazo = c.pesos(['brazo', 'ante', 'mano', *DEDOS], c.m1)
    c.wclav = c.pesos(['clavicula'], c.m1)
    c.torso = bvh(recorta(c.m1, c.wbrazo < .5, 'torso'))
    c.choque = malla_ob('choque_cuerpo', c.m1.copy()); c.choque.hide_render = True
    return c, obs


def pantalon(c, z0, z1, off, crece=.10, sem=0, cuadros=26, bolsa=0., fuerza=1.):
    """Calzón entre las cotas de reposo z0 (cintura) y z1 (bajo la rodilla)."""
    r = c.r1; q = (r[:, 2] < z0) & (r[:, 2] > z1) & (np.abs(r[:, 0]) < .235) & (c.wbrazo < .3)
    p = recorta(c.m1, q, 'pantalon'); suaviza(p, 14, .5)
    infla(p, lambda co: off + bolsa * max(0, 1 - abs(co.z - z1 - .10) / .22))
    bs = bordes(p); from mathutils.kdtree import KDTree
    kd = KDTree(sum(map(len, bs))); k = 0
    for l in bs:
        for x in l: kd.insert(x, k); k += 1
    kd.balance()
    fija = lambda co: 1 if kd.find(co)[2] < .012 else 0
    for v in p.data.vertices: v.co += v.normal * (.008 * noise.noise(v.co * V((7, 7, 4)) + V((sem, 0, 0))) + .005 * noise.noise(v.co * V((14, 14, 22)) + V((sem, 5, 0))))
    tela(p, [c.choque], fija, cuadros, crece=crece, dobla=1.2, rigidez=9, lisa=6)
    ce = c.punto('pelvis'); rod = {s: c.punto('pierna.' + l) for l, s in (('L', 1), ('R', -1))}
    lado = lambda q: 1 if (q - rod[1]).length < (q - rod[-1]).length else -1
    kz = lambda q: q.z - rod[lado(q)].z
    def ingle(q):       # crestas de la ingle hacia afuera
        g = lado(q); x = q.x * g; return (x * .68 - q.z * .73, x * .73 + q.z * .68 + (.5 * q.y) + g)
    pliega(p, ingle, .015 * fuerza, 9, 3., lambda q: min(1, max(0, (kz(q) - .05) / .10)), sem)
    pliega(p, lambda q: (math.atan2(q.x - rod[lado(q)].x, -(q.y - rod[lado(q)].y)) * .08, q.z + lado(q) * 2), .014 * fuerza, 15, 4, lambda q: max(0, 1 - abs(kz(q) + .02) / .14), sem + 5, .03)    # acordeón sobre el bajo
    return p


def bajos(p, r, sem=0, n=2):
    """Vuelta enrollada en cada bajo del pantalón."""
    out = []
    for lazo in sorted(bordes(p), key=lambda l: sum(x.z for x in l) / len(l))[:n]:
        L = lazo[::max(1, len(lazo) // 40)]; ce = sum(L, V()) / len(L)
        L = [ce + (x - ce) * 1.02 for x in L]
        rs = [r * (1 + .28 * noise.noise(x * 22 + V((sem, 3, 0)))) for x in L]
        out.append(tubo(L, rs, True, 12, aplana=(1.25, .85), arriba=(0, 0, 1)))
        L2 = [x + V((0, 0, r * 1.1)) + (x - ce).normalized() * r * .15 for x in L]
        out.append(tubo(L2, [q * .7 for q in rs], True, 10, aplana=(1.2, .8), arriba=(0, 0, 1)))
    return out


def zapato(c, l, tubo_alto=None):
    s = 1 if l == 'L' else -1; r = c.r1; co = c.co1
    q = (r[:, 2] < .082) & (r[:, 0] * s > 0)
    bm = bmesh.new(); vs = [bm.verts.new(co[i]) for i in np.nonzero(q)[0]]
    bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    me = bpy.data.meshes.new('zapato'); bm.to_mesh(me); bm.free(); o = malla_ob('zapato', me)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .006
    m = o.modifiers.new('s', 'SMOOTH'); m.iterations = 6; m.factor = .5
    m = o.modifiers.new('d', 'DISPLACE'); m.strength = .012; m.mid_level = 0
    aplica(o)
    z0 = min(v.co.z for v in o.data.vertices); suela = []
    # suela: contorno inferior aplanado
    for v in o.data.vertices:
        if v.co.z < z0 + .012: v.co.z = z0 + .0
        v.co.z = max(v.co.z, 0)
    return o


def concha(c, q, off, lisa=10, sem=0, arruga=.0):
    o = recorta(c.m1, q, 'concha'); suaviza(o, lisa, .5)
    infla(o, (lambda co: off + arruga * noise.fractal(co * 9 + V((sem, 0, 0)), 1, 2, 3)) if arruga else off)
    return o


def manga(c, l, off, t0=0., t1=1., crece=.12, cuadros=24, campana=0., sem=0):
    """Manga por peso del brazo; t en 0..1 sobre brazo + antebrazo."""
    s = 1 if l == 'L' else -1; r = c.r1
    h, k, m = (np.array(x) for x in ((s * .185, .022, 1.36), (s * .30, .005, 1.10), (s * .3795, -.085, .875)))
    L1, L2 = np.linalg.norm(k - h), np.linalg.norm(m - k)
    a1 = (r - h) @ (k - h) / L1; a2 = (r - k) @ (m - k) / L2
    t = np.where(a1 < L1, a1, L1 + np.clip(a2, 0, None)) / (L1 + L2)
    w = c.pesos(['brazo.' + l, 'ante1.' + l, 'ante2.' + l, 'mano.' + l, 'clavicula.' + l], c.m1)
    q = (w > .35) & (t > t0) & (t < t1) & (r[:, 0] * s > .10)
    o = recorta(c.m1, q, 'manga'); suaviza(o, 10, .5)
    fin = V(c.punto('mano.' + l)); infla(o, lambda co: off + campana * max(0, 1 - (co - fin).length / .22))
    from mathutils.kdtree import KDTree
    bs = bordes(o); kd = KDTree(sum(map(len, bs))); i = 0
    for lz in bs:
        for x in lz: kd.insert(x, i); i += 1
    kd.balance()
    for v in o.data.vertices: v.co += v.normal * (.007 * noise.noise(v.co * 9 + V((sem, 0, 0))) + .004 * noise.noise(v.co * 20 + V((sem, 0, 0))))
    tela(o, [c.choque], lambda co: 1 if kd.find(co)[2] < .010 else 0, cuadros, crece=crece, dobla=1., rigidez=8, lisa=6)
    a, b, e = c.punto('brazo.' + l), c.punto('ante1.' + l), c.punto('mano.' + l)
    def d(q):       # arrugas atravesadas, un poco en espiral
        x, o_, t = ((b - a).normalized(), a, 0) if (q - a).length < (b - a).length else ((e - b).normalized(), b, (b - a).length)
        y = x.orthogonal().normalized(); g = math.atan2((q - o_).dot(x.cross(y)), (q - o_).dot(y))
        return g * .05, t + (q - o_).dot(x) + .012 * math.sin(g)
    pliega(o, d, .012, 13, 5, lambda q: .5 + .7 * max(0, 1 - (q - b).length / .13), sem)
    return o


def ejez(*pts):
    """Interpola (z, x, y) -> función z -> (x, y)"""
    P = sorted(pts); z = [p[0] for p in P]
    return lambda q: (float(np.interp(q, z, [p[1] for p in P])), float(np.interp(q, z, [p[2] for p in P])))


# --------------------------------------------------------------- tameme
def tameme():
    c, obs = base('tameme', False)
    piel = obs[0].data; ro = c.reposo_co; pw = c.pesos(['brazo', 'ante', 'mano']); no = [v.normal.copy() for v in piel.vertices]
    for i, v in enumerate(piel.vertices):       # costillas y vientre hundido: es un cargador flaco
        x, y, z = ro[i]
        if pw[i] < .3 and .98 < z < 1.27:
            lat = min(1, max(0, (abs(x) - .045) / .05)); m = lat * math.sin((z - .98) / .29 * math.pi)
            f = math.sin((z + .42 * abs(x) - .25 * max(0, y)) * 2 * math.pi / .034)
            v.co += no[i] * (.0042 * m * f - .010 * math.exp(-((z - 1.06) / .05) ** 2) * (1 if y < .03 else .3))
    p = pantalon(c, 1.0, .37, .013, crece=.07, sem=1, bolsa=.010); vueltas = bajos(p, .021, 1); obs += vueltas + [grosor(p, .01)]
    ar = bvh(*[o for o in obs if o.name.startswith('concha')], recorta(c.m1, c.wbrazo < .5))
    ce = c.punto('pelvis', .72); N = c.P['pelvis'].to_quaternion() @ V((0, 1, 0))
    cint = anillo(ar, ce, N + V((0, .05, 0)), .013)
    obs += soga(cint, .0095)
    f = min(cint, key=lambda x: x.y + abs(x.x - .012)); d = V((0, -1, 0))
    obs += [revolucion([(.004, -.016), (.016, -.010), (.019, 0), (.016, .010), (.004, .016)], f + d * .012, (1, .3, .2), 12)]
    for dx, l, k in ((-.022, .15, 0), (.024, .11, 1)):
        ps = curva([f + d * .012, f + V((dx * .6, -.026, -.03)), f + V((dx, -.024, -l * .6)), f + V((dx * 1.2, -.030, -l))], 14)
        obs += soga(ps, .0065, .035, False) + [revolucion([(.003, -.014), (.012, -.007), (.011, .006), (.003, .013)], ps[-1], (0, 0, 1), 10)]
    # Tocado: paño ceñido a la frente, con vueltas y cola a la espalda
    r = c.reposo_co; plano = lambda y: 1.612 - (y + .13) * .30
    q = (r[:, 2] > np.array([plano(y) for y in r[:, 1]])) & (r[:, 2] > 1.5)
    t = recorta(c.posada, q, 'tocado'); suaviza(t, 12, .5); infla(t, lambda co: .013 + .010 * abs(noise.noise((co + V((.3 * co.x, 0, .5 * co.x))) * V((9, 9, 30)))) + .004 * noise.noise(co * 14)); obs += [grosor(t, .016)]
    pe = Pelo(c, 5); M = c.Mcabeza
    for k, (dz, ry, rr, al) in enumerate(((-.002, 2, .0115, 1.7), (.016, -7, .0105, 1.7), (.033, 8, .010, 1.6))):
        pts = []
        for i in range(48):
            a = 360 * i / 48; y = -math.cos(math.radians(a)); x = math.sin(math.radians(a))
            z = 1.618 - (y * .10 + .10) * .30 + dz + x * .1 * math.tan(math.radians(ry)); C = V((0, -.035, z)); di = V((x, y, 0))
            h = pe.arbol.ray_cast(C + di * .4, -di, .4); pts.append(M @ ((h[0] if h[0] else C + di * .05) + di * .012))
        obs += [tubo(pts, [rr * (1 + .2 * noise.noise(q * 30)) for q in pts], True, 8, aplana=(al, .7), arriba=M.to_quaternion() @ V((0, 0, 1)))]
    # melena: cae hacia adelante porque lleva la cabeza agachada
    pe.casco(lambda x, y: 1.60 if y < -.085 else 1.545 - .25 * (y + .05), .009)
    for a in (58, 78, 98, 262, 282, 302): pe.mechon(a, 62, 98, cuelga=.105, r=.021, off=.002, riza=2, fin=.5, ancho=1.5)
    for a in np.arange(40, 321, 6):
        lado = a < 130 or a > 230
        pe.mechon(a, 62 if lado else 70, 100 if lado else 112, cuelga=pe.rnd.uniform(.10, .135) if lado else pe.rnd.uniform(.06, .09), r=.0135, off=.004, riza=4, fin=.22, ancho=1.2)
        if lado: pe.mechon(a + 3, 66, 96, cuelga=pe.rnd.uniform(.06, .11), r=.0115, off=.011, riza=6, fin=.2, ancho=1.1)
    obs += pe.obs
    # bloque labrado que carga a la espalda, sostenido con las manos
    q = Quaternion((1, 0, 0), math.radians(24))
    m = (c.agarre('L')[0] + c.agarre('R')[0]) / 2
    x = abs(c.agarre('L')[0].x - c.agarre('R')[0].x) - .045
    b = caja((x, .26, .285), m + V((0, .005, .055)), q, .010, .004, 3, .014); obs += [b]
    # huaraches
    for l in 'LR': obs += huarache(c, l)
    return c, obs


def huarache(c, l):
    s = 1 if l == 'L' else -1; r = c.r1
    q = (r[:, 2] < .012) & (r[:, 0] * s > 0); co = c.co1[q][:, :2]
    from mathutils.geometry import convex_hull_2d
    h = co[convex_hull_2d([tuple(x) for x in co])]; ce = h.mean(0); h = ce + (h - ce) * 1.05
    pts = [V((*x, 0)) for x in h]; m = bpy.data.meshes.new('suela'); n = len(pts)
    vs = [(p.x, p.y, z) for z in (-.014, .004) for p in pts]
    m.from_pydata(vs, [], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
    o = malla_ob('suela', m); ar = bvh(recorta(c.m1, (r[:, 0] * s > 0) & (r[:, 2] < .25)))
    out = [o]; t = c.punto('pie.' + l); pu = c.punto('punta.' + l); d = (pu - t); d.z = 0; d.normalize()
    e = lambda ce, N, of: tubo(anillo(ar, ce, N, of, 40, .3, d), .0055, True, 6, aplana=(1.9, .8), arriba=N)
    out += [e(t + V((0, 0, .022)), V((0, 0, 1)) - d * .1, .002), tubo(anillo(bvh(recorta(c.m1, (r[:, 0] * s > 0) & (r[:, 2] < .10))), t.lerp(pu, .62) + V((0, 0, -.004)), d, .002, 40, .3, (0, 0, 1)), .0055, True, 6, aplana=(1.9, .8), arriba=d)]
    return out


# --------------------------------------------------------------- cantero
def cantero():
    c, obs = base('cantero', False); r = c.r1
    # túnica sin mangas, ceñida con cinto
    h = {s: np.array((s * .185, .022, 1.36)) for s in (1, -1)}; k = {s: np.array((s * .115, -.017, -.26)) / .285 for s in (1, -1)}
    t = np.where(r[:, 0] > 0, (r - h[1]) @ k[1], (r - h[-1]) @ k[-1])
    cuello = 1.385 + .30 * np.abs(r[:, 0]) + .25 * np.clip(r[:, 1], -.02, .1)
    q = (r[:, 2] > .93) & (r[:, 2] < np.minimum(cuello, 1.45)) & ((c.wbrazo < .45) | (t < .035)) & (np.abs(r[:, 0]) < .30)
    tor = recorta(c.m1, q, 'tunica'); suaviza(tor, 16, .5); infla(tor, lambda co: .016 + .007 * noise.fractal(co * V((9, 9, 5)), 1, 2, 2))
    zc = c.punto('lomo', .05).z
    lim = [x for l in bordes(tor) for x in l]
    from mathutils.kdtree import KDTree
    kd = KDTree(len(lim)); [kd.insert(x, i) for i, x in enumerate(lim)]; kd.balance()
    tela(tor, [c.choque], lambda co: 1 if kd.find(co)[2] < .014 or abs(co.z - zc) < .012 else 0, 22, crece=.035, dobla=1.5, rigidez=12, lisa=8)
    pliega(tor, (.45, 0, 1), .012, 9, 2.6, lambda q: min(1, max(0, .5 + q.x * 8)), 2); pliega(tor, (-.45, 0, 1), .012, 9, 2.6, lambda q: min(1, max(0, .5 - q.x * 8)), 3)
    pliega(tor, azimut(0, 0, .15), .010, 18, 5, lambda q: max(0, 1 - abs(q.z - zc - .02) / .10), 6)
    obs += [tubo(l[::2], .0065, True, 8, aplana=(1.3, .8)) for l in bordes(tor) if min(x.z for x in l) > zc + .1]
    obs += [grosor(tor, .013)]
    ar = bvh(recorta(c.m1, c.wbrazo < .5))
    ps = c.punto('pelvis')
    f = faldon(ar, zc + .02, .735, ejez((.7, ps.x, .0), (1.1, ps.x, ps.y - .01)), .018, .05, pliegues=6, amp=.022, sem=4, m=30)
    tela(f, [c.choque], lambda co: 1 if co.z > zc - .02 else 0, 34, crece=.02, dobla=1.5, rigidez=12, lisa=5)
    pliega(f, azimut(0, 0, .18), .011, 10, 2, None, 3)
    obs += bajo_grueso(f, .006) + [grosor(f, .011)]
    todo = bvh(tor, f)
    cint = anillo(todo, c.punto('lomo', .05), c.P['lomo'].to_quaternion() @ V((0, 1, 0)), .004)
    obs += [tubo(cint, .010, True, 10, aplana=(2.0, .75), arriba=(0, 0, 1)), tubo([x + V((0, 0, .022)) for x in cint], .0035, True, 6), tubo([x - V((0, 0, .022)) for x in cint], .0035, True, 6)]
    p = pantalon(c, .98, .40, .010, crece=.06, sem=7); obs += bajos(p, .010, 7) + [grosor(p, .01)]
    # polainas cortas atadas y calzado
    for l in 'LR':
        s = 1 if l == 'L' else -1
        g = concha(c, (r[:, 2] < .385) & (r[:, 2] > .06) & (r[:, 0] * s > 0) & (np.abs(r[:, 0]) < .3) & (c.wbrazo < .1), .009, 10, s, .005); obs += [grosor(g, .01), zapato(c, l)]
        ar2 = bvh(g); a, b = c.punto('pierna.' + l), c.punto('pie.' + l)
        for u in (.30, .42, .54, .66, .78): obs += [tubo(anillo(ar2, a.lerp(b, u), (b - a) + V((.12 * s * (1 if int(u * 50) % 2 else -1), 0, 0)), .001, 40, .3), .0045, True, 6, aplana=(1.6, .9), arriba=(0, 0, 1))]
    # pelo revuelto a la altura de la nuca, con fleco
    pe = Pelo(c, 11)
    pe.casco(lambda x, y: 1.625 if y < -.10 else (1.56 if y < -.03 else 1.50), .012)
    for f0, n, off in ((1, 13, .010), (24, 23, .013), (46, 32, .010)):
        for i in range(n):
            a = 360 * i / n + f0; a = (a + 180) % 360 - 180
            if abs(a) < 48: pe.mechon(a, f0, 75 - abs(a) * .05, r=.0125, off=off, riza=10, abre=12 if a > 0 else -9, fin=.22, ancho=1.25)
            else: pe.mechon(a, f0, 100 if abs(a) < 110 else 112, cuelga=.045 if abs(a) < 110 else .05, r=.0135, off=off, riza=10, fin=.25, ancho=1.25)
    obs += pe.obs
    # mazo y cincel
    ce, ej = c.agarre('R'); m0 = ce - ej * .085; m1 = ce + ej * .165
    obs += [tubo([m0, m0.lerp(m1, .3), m1], [.0125, .011, .0115], lados=12)]
    lat = ej.cross(V((0, 0, 1))).normalized(); lat = (lat * .75 + ej.cross(lat) * .65).normalized()
    c.detalle = [ce + ej * .145 + lat * x for x in (-.05, .05)]
    obs += [revolucion([(.030, -.068), (.036, -.062), (.040, -.03), (.041, 0), (.040, .03), (.036, .062), (.030, .068)], ce + ej * .145, lat, 28)]
    ce, ej = c.agarre('L'); punta = ce - ej * .155; cab = ce + ej * .095
    obs += [tubo([punta, punta + ej * .035, punta + ej * .10, cab - ej * .012, cab], [.004, .0095, .0115, .0125, .0145], lados=12), revolucion([(.010, -.006), (.017, -.002), (.017, .006), (.012, .010)], cab, ej, 14)]
    c.punta_cincel = punta
    return c, obs


def bordes_de(o, n): return bordes(o)[:n]


def bajo_grueso(f, r):
    """Dobladillo: cordón en el borde inferior."""
    bs = bordes(f); b = min(bs, key=lambda l: sum(x.z for x in l) / len(l))
    return [tubo(b[::2], r * .7, True, 8, aplana=(1.6, .8), arriba=(0, 0, 1))] if min(x.z for x in b) < max(x.z for x in b) + 1 else []


# --------------------------------------------------------------- alarife
def alarife():
    c, obs = base('alarife'); r = c.r1
    p = pantalon(c, .98, .455, .010, crece=.07, sem=3, bolsa=.012); obs += bajos(p, .009, 3) + [grosor(p, .01)]
    for l in 'LR': obs += [zapato(c, l)]
    for l in 'LR':   # hebilla
        t = c.punto('pie.' + l); pu = c.punto('punta.' + l); d = (pu - t); d.z = 0; d.normalize()
        obs += [caja((.036, .026, .012), t.lerp(pu, .42) + V((0, 0, .036)), Quaternion((0, 0, 1), math.atan2(d.x, -d.y)) @ Quaternion((1, 0, 0), .45), .004)]
    # casaca: concha del torso abierta al frente + mangas + faldón
    cuello = 1.402 + .22 * np.abs(r[:, 0])
    ab = np.clip((r[:, 2] - 1.12) * .28, .012, .075)
    q = (r[:, 2] > .97) & (r[:, 2] < cuello) & (c.wbrazo < .6) & ~((np.abs(r[:, 0]) < ab) & (r[:, 1] < -.02))
    tor = concha(c, q, .020, 18, 2, .006); suaviza(tor, 4, .5); pliega(tor, (.4, 0, 1), .010, 9, 2.6, lambda q: min(1, max(0, .5 + q.x * 8)), 8); pliega(tor, (-.4, 0, 1), .010, 9, 2.6, lambda q: min(1, max(0, .5 - q.x * 8)), 9); solapa = [l for l in bordes(tor)]
    obs += [grosor(tor, .014)]
    # solapas y cuello
    ar = bvh(tor); fr = []
    for s in (1, -1):
        ps = []
        for z, x in ((1.402, .058), (1.35, .074), (1.30, .074), (1.22, .052), (1.13, .030), (1.05, .020), (.98, .020)):
            i = np.argmin(np.linalg.norm(r - np.array((s * x, -.12, z)), axis=1) + (r[:, 1] > 0) * 9); ps.append(V(c.co1[i]) + V((0, -.021, 0)))
        ps = curva(ps, 26); w = [.007 + .016 * math.sin(min(1, i / 16) * math.pi) ** .8 if i < 15 else .0085 for i in range(26)]
        obs += [tubo(ps, w, lados=12, aplana=(.42, 1.0), arriba=(0, -1, 0))]; fr.append(ps)
    nc = c.punto('cuello', .12); N = c.P['cuello'].to_quaternion() @ V((0, 1, 0)); tb = bvh(recorta(c.m1, c.wbrazo < .5))
    an = anillo(tb, nc + V((0, .004, .012)), N * .6 + V((0, 0, .5)), .013, 48, .3)
    obs += [tubo([x - V((0, 0, .004)) for x in an], .013, True, 10, aplana=(2.0, .75), arriba=(0, 0, 1)), tubo(anillo(tb, nc + V((0, -.012, .045)), N, .006, 40, .3), .009, True, 8, aplana=(1.8, .7), arriba=(0, 0, 1))]
    # camisa y botonadura
    q = (r[:, 2] > .97) & (r[:, 2] < 1.40) & (np.abs(r[:, 0]) < .11) & (r[:, 1] < 0) & (c.wbrazo < .3)
    ch = concha(c, q, .008, 14, 9, .004); obs += [grosor(ch, .012)]; ac = bvh(ch)
    for z in np.arange(1.03, 1.36, .05):
        h = ac.ray_cast(V((c.punto('torax').x, -1, z)), V((0, 1, 0)))
        if h[0]: obs += [revolucion([(.004, -.004), (.0085, 0), (.007, .004), (.003, .006)], h[0], h[1], 10)]
    cx = c.punto('lomo')
    f = faldon(tb, cx.z + .03, .53, ejez((.5, 0, .0), (1.1, cx.x, cx.y)), .030, .085, abre=.16, pliegues=8, amp=.026, sem=2, m=34)
    tela(f, [c.choque], lambda co: 1 if co.z > cx.z - .02 else 0, 36, crece=.01, dobla=2, rigidez=14, lisa=5)
    pliega(f, azimut(0, 0, .2), .011, 10, 1.8, None, 4)
    obs += [grosor(f, .013)]
    for l in 'LR':
        m = manga(c, l, .019, -.05, .93, crece=.075, campana=.006, sem=5); obs += [grosor(m, .010)]
        am = bvh(m, c.choque); u = c.punto('mano.' + l); a = c.punto('ante1.' + l); d = (u - a).normalized()
        obs += [tubo(anillo(am, a.lerp(u, .86), d, .004, 40, .15), .011, True, 10, aplana=(2.4, .8), arriba=d)]
    # cinta de la casaca (costura del talle)
    obs += [tubo(anillo(bvh(tor, f), cx + V((0, 0, .02)), (0, 0, 1), .001), .005, True, 6)]
    # sombrero de ala corta
    M = c.Mcabeza; Q = M.to_quaternion() @ Quaternion((1, 0, 0), math.radians(-4)); N = Q @ V((0, 0, 1)); ce = M @ V((0, -.036, 1.622)); fr_ = Q @ V((0, -1, 0))
    onda = lambda rr, a: (-.012 * math.cos(2 * a) + .004 * math.sin(3 * a)) * max(0, (rr - .09) / .05)
    c.detalle = [ce + N * .03]
    obs += [revolucion([(.02, -.004), (.100, -.004), (.146, -.002), (.150, .003), (.146, .007), (.104, .008), (.098, .014), (.096, .045), (.091, .066), (.074, .079), (.035, .082), (.004, .080)], ce, N, 48, (1.10, .92), onda, fr_),
            revolucion([(.096, .010), (.1035, .012), (.1035, .028), (.096, .030)], ce, N, 48, (1.10, .92), None, fr_)]
    # patillas, bigote y perilla
    pe = Pelo(c, 21)
    for i in range(40):
        a = 62 + (298 - 62) * i / 39; at = (a > 120 and a < 240); pe.mechon(a, 70, 98 if not at else 113, cuelga=.03 if at else 0, r=.0125, off=.004, riza=4)
    obs += pe.obs + barba(c)
    # plano de la obra
    a, b = (c.agarre(l)[0] for l in 'LR'); m = (a + b) / 2; W = (a - b).length + .05; H = .47; vs, fs = [], []; nx, ny = 32, 24
    for j in range(ny + 1):
        for i in range(nx + 1):
            u = i / nx * 2 - 1; v = j / ny; z = .085 * abs(u) ** 2.2 - .05 + .10 * v + .05 * (2 * v - 1) ** 2 + .008 * math.sin(u * 5 + v * 4)
            vs.append((m.x + u * W / 2, m.y + .17 - v * H, m.z + z - .035 - .05 * (2 * v - 1) ** 2 * abs(u)))
    for j in range(ny):
        for i in range(nx): k = j * (nx + 1) + i; fs.append((k, k + 1, k + nx + 2, k + nx + 1))
    me = bpy.data.meshes.new('plano'); me.from_pydata(vs, [], fs); pl = malla_ob('plano', me); ap = bvh(pl); obs += [grosor(pl, .011, 0)]
    # trazo: arcos del acueducto y su planta
    def linea(ps, rr=.0032):
        q = [ap.ray_cast(V((m.x + x, m.y + .17 - y, 3)), V((0, 0, -1)))[0] for x, y in ps]; q = [x + V((0, 0, .005)) for x in q if x]
        return tubo(q, rr, lados=5)
    w = W / 2 - .06
    for i in range(4):
        x0 = -w + 2 * w * i / 4; d = 2 * w / 4
        obs += [linea([(x0 + .012, .34), (x0 + .012, .22)] + [(x0 + d / 2 - (d / 2 - .012) * math.cos(t), .22 - (d / 2 - .012) * math.sin(t)) for t in np.linspace(.2, 2.94, 9)] + [(x0 + d - .012, .22), (x0 + d - .012, .34)])]
    obs += [linea([(-w, .12), (0, .12), (w, .12)]), linea([(-w, .34), (0, .34), (w, .34)]), linea([(-w, .39), (0, .39), (w, .39)])]
    return c, obs


def barba(c):
    M = c.Mcabeza; out = []; rn = random.Random(8); ar = c_arbol(c)
    def pega(x, y0, z, off): h = ar.ray_cast(V((x, -1, z)), V((0, 1, 0))); return (h[0] if h[0] else V((x, y0, z))) + V((0, -off, 0))
    for i in range(13):       # perilla
        x = (i - 6) * .0052; a = pega(x, -.15, 1.508 - abs(x) * .3, .001); b = pega(x * .9, -.15, 1.488, .006)
        ps = [a, a.lerp(b, .5) + V((0, -.004, 0)), b, b + V((-x * .35, -.006, -.022)), b + V((-x * .75, -.004, -.048 + abs(x) * .7))]
        out.append(tubo([M @ p for p in curva(ps, 9)], [.0055, .0065, .007, .0068, .006, .005, .004, .003, .0016], lados=6))
    for s in (1, -1):         # bigote
        for k in range(4):
            ps = [pega(s * .004, -.16, 1.5365 - k * .0022, .003), pega(s * .016, -.16, 1.5335 - k * .002, .005), pega(s * .028, -.15, 1.527 - k * .002, .004), pega(s * .032, -.15, 1.518, .004)]
            out.append(tubo([M @ p for p in curva(ps, 8)], [.0035, .0045, .005, .0048, .0042, .0034, .0024, .0014], lados=6))
    return out


def c_arbol(c):
    o = recorta(c.reposo, c.reposo_co[:, 2] > 1.40, 'cabeza_reposo'); a = bvh(o); bpy.data.objects.remove(o); return a


# --------------------------------------------------------------- fraile
def fraile():
    c, obs = base('fraile'); r = c.r1; tb = bvh(recorta(c.m1, c.wbrazo < .45)); pt = c.punto('torax'); pp = c.punto('pelvis')
    eje = ejez((0, 0, -.022), (.9, 0, .01), (1.3, pt.x, pt.y))
    # sotana hasta el suelo
    s = faldon(tb, 1.27, .012, eje, .014, .125, n=132, m=60, pliegues=10, amp=.038, sem=6)
    tela(s, [c.choque], lambda co: 1 if co.z > 1.235 else 0, 44, crece=0, dobla=1.5, rigidez=14, masa=.4)
    for v in s.data.vertices: v.co.z = max(v.co.z, .004)
    s_ob = s
    # sobrepelliz: segunda falda más corta con orla ondulada
    s2 = faldon(bvh(s, recorta(c.m1, c.wbrazo < .45)), 1.26, .60, eje, .013, .05, n=132, m=36, pliegues=9, amp=.030, sem=9)
    s.modifiers.new('choque', 'COLLISION'); s.collision.thickness_outer = .006
    tela(s2, [s], lambda co: 1 if co.z > 1.225 else 0, 34, crece=.0, dobla=1.2, rigidez=12); s.modifiers.clear()
    pliega(s, azimut(0, 0, .24), .012, 8, 1.2, None, 1); pliega(s2, azimut(0, 0, .22), .011, 9, 1.6, None, 2)
    for v in s2.data.vertices:      # orla: vuelo rizado en los últimos centímetros
        t = max(0, (.70 - v.co.z) / .10); a = math.atan2(v.co.x, -v.co.y)
        d = V((v.co.x, v.co.y, 0)).normalized(); v.co += d * t * (.012 + .009 * math.sin(a * 26 + 2 * math.sin(a * 3)))
    b = min(bordes(s2), key=lambda l: sum(x.z for x in l))
    fila = lambda ob, i, n: [ob.data.vertices[i * n + k].co.copy() for k in range(n)]; o1 = [p + V((p.x, p.y, 0)).normalized() * .002 for p in fila(s2, 31, 132)]
    obs += [grosor(s, .012), tubo(b[::2], .0065, True, 8, aplana=(1.5, .8), arriba=(0, 0, 1)), tubo(o1, .0065, True, 7, aplana=(1.4, .9), arriba=(0, 0, 1))]
    obs += [grosor(s2, .012)]
    tor = concha(c, (r[:, 2] > 1.1) & (r[:, 2] < 1.41) & (c.wbrazo < .6), .012, 14); obs += [tor and grosor(tor, .012)]
    for l in 'LR':
        m = manga(c, l, .024, -.05, .95, crece=.08, campana=.010, sem=3); obs += [grosor(m, .011)]
        u = c.punto('mano.' + l); a = c.punto('ante1.' + l); d = (u - a).normalized(); am = bvh(m, c.choque)
        obs += [tubo(anillo(am, a.lerp(u, .88), d, -.003, 40, .15), .009, True, 9, aplana=(2.0, .7), arriba=d), tubo(anillo(am, a.lerp(u, .70), d, .001, 40, .15), .005, True, 6, aplana=(1.3, .8), arriba=d)]
        c.mangas = getattr(c, 'mangas', []) + [m]
    # esclavina: cae a plomo desde lo que toca (hombros, brazo derecho y brazo extendido)
    nc = c.punto('cuello', .10); N = V((0, -.25, 1)).normalized()
    e = faldon(bvh(recorta(c.m1, r[:, 2] > .95), tor, *c.mangas), 1.445, 1.115, ejez((1.0, pt.x, pt.y), (1.45, nc.x, nc.y)), .016, .045, n=132, m=52, pliegues=9, amp=.016, sem=5, tope=.285)
    suaviza(e, 8, .5, False)
    for v in e.data.vertices: v.co.z += (1.445 - v.co.z) * .10 * math.sin(3 * math.atan2(v.co.x, -v.co.y) + 1)
    pliega(e, lambda q: (-q.z + .5 * math.hypot(q.x - nc.x, q.y - nc.y), math.atan2(q.x - nc.x, -(q.y - nc.y)) * .2), .013, 10, 2.4, lambda q: min(1, max(0, 1.44 - q.z) / .08), 7)
    b = [e.data.vertices[52 * 132 + k].co.copy() for k in range(0, 132, 2)]
    obs += [tubo(b, .0065, True, 8, aplana=(1.4, .8), arriba=(0, 0, 1)), grosor(e, .012)]
    # cuello, cordón y cruz pectoral
    obs += [tubo(anillo(tb, nc + V((0, -.004, .026)), N, .010, 48, .3), .013, True, 10, aplana=(2.0, .75), arriba=(0, 0, 1))]
    ae = bvh(e); ps = []
    for s_ in (1, -1):
        for t in np.linspace(0, 1, 9):
            x, z = s_ * .075 * (1 - t) ** .8 + pt.x, 1.40 - .165 * t; h = ae.ray_cast(V((x, -1, z)), V((0, 1, 0)))
            if h[0]: ps.append((s_, t, h[0] + V((0, -.006, 0))))
    A = [p for s_, t, p in ps if s_ == 1]; B = [p for s_, t, p in ps if s_ == -1][::-1]
    if A and B:
        obs += [tubo(A, .0055, lados=6), tubo(B, .0055, lados=6)]; k = A[-1]
        obs += [caja((.021, .016, .112), k + V((0, -.012, -.056)), Quaternion(), .003), caja((.074, .016, .021), k + V((0, -.012, -.038)), Quaternion(), .003)]
    # cerquillo
    pe = Pelo(c, 31)
    for i in range(46):
        a = 70 + 220 * i / 45; at = 105 < a < 255; pe.mechon(a, 74, 100 if not at else 110, r=.0105, off=.001, riza=5, n=8)
    obs += pe.obs
    # sombrero en la mano derecha
    ce, ej = c.agarre('R'); d = V((-.97, .10, .22)).normalized(); o = ce + V((-.012, .0, -.125))
    onda = lambda rr, a: .010 * math.sin(2 * a + .6) * max(0, (rr - .09) / .08)
    obs += [revolucion([(.03, -.004), (.10, -.004), (.166, -.003), (.170, .001), (.166, .006), (.102, .007), (.094, .016), (.090, .050), (.074, .064), (.03, .068), (.003, .068)], o, d, 52, (1, .92), onda, (0, 0, 1))]
    return c, obs


FIGURAS = {'tameme': tameme, 'cantero': cantero, 'alarife': alarife, 'fraile': fraile}
