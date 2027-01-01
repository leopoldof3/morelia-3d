"""Las Tarascas:  blender -b -P tarascas.py -- <tarasca|batea> <carpeta>
Una mujer purépecha con los brazos en alto (la fuente lleva tres, ver monta.py) y la batea colmada de fruta. En la fuente real van con el torso
descubierto; aquí llevan huanengo, faja, rollo plisado, collares y rebozo. La mujer va en metros del cuerpo base; la batea, en metros de la fuente con su origen en el centro del fondo."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
from estatuas import E_TARASCA as E, RADIO, FONDO


def perfil(r):
    """Alto de la cara de abajo de la batea a r metros del centro"""
    return float(np.interp(r, [0, .7, 1.05, 1.3, 1.46, 1.55, 1.57], [0, .02, .06, .14, .25, .38, .46]))


def tarasca():
    c = Mujer(2); c.gira('pelvis', cabeceo=2, mueve=(0, .0, .015)); c.gira('lomo', cabeceo=-4); c.gira('torax', cabeceo=-6); c.gira('pecho', cabeceo=-6); c.gira('cuello', cabeceo=-10); c.gira('cabeza', cabeceo=-24)
    for l, s in (('L', 1), ('R', -1)):      # palmas arriba, dedos hacia la orilla de la batea
        y = -.075; r = math.hypot(.30, RADIO / E - y); z = (FONDO + perfil(r * E)) / E - .028
        c.brazo(l, (s * .30, y, z - .012), (s * .55, -.02, 1.55), dedos=(s * .30, -.94, .20), eje=(s * .93, .33, .05), clav=(26, 2)); c.dedos(l, {'indice': (6, 10, 8), 'medio': (4, 10, 8), 'anular': (6, 12, 8), 'menique': (10, 14, 10)}, pulgar=(-4, 6, 6), abre=7)
        c.pierna(l, (s * .11, -.01, .09), pie=12)
    obs = c.aplica(); cabeza_firme(c, 1.415); obs += rasgos_mujer(c); viste(c, obs); r = c.r1; Mc = c.Mcabeza; tb = c.torso; pt, pl = c.punto('torax'), c.punto('lomo')
    zc = pl.z + .015      # cintura
    # ---- huanengo: blusa holgada de cuello cuadrado y manga corta con olán
    esc = (np.abs(r[:, 0]) < .105) & (r[:, 2] > 1.285) & (r[:, 1] < .0); nuca = (r[:, 2] > 1.355) & (np.abs(r[:, 0]) < .10)
    q = (r[:, 2] > .94) & (r[:, 2] < 1.40) & (c.wbrazo < .62) & ~esc & ~nuca; t = recorta(c.m1, q, 'huanengo'); suaviza(t, 34, .5); busto = pt.z + .10
    infla(t, lambda p: .019 + .012 * max(0, 1 - abs(p.z - zc - .05) / .10) + .010 * max(0, 1 - abs(p.z - busto) / .12) * (p.y < pt.y)); suaviza(t, 8, .5)
    pliega(t, azimut(0, pt.y, .14), .011, 17, 2.2, lambda p: min(1, max(0, (busto + .11 - p.z) / .05)), 3, .02); obs.append(grosor(t, .014)); ab = bvh(t)
    for lz in bordes(t):
        if min(x.z for x in lz) > zc + .12 and max(abs(x.x) for x in lz) < .135:      # orilla bordada del escote
            for d, rr, ap in ((0, .010, (1.9, .8)), (-.021, .006, (1.2, 1))): obs.append(tubo([x + V((0, 0, d)) + V((x.x, x.y - pt.y, 0)).normalized() * (.004 - d * .15) for x in lz[::2]], rr, True, 8, aplana=ap, arriba=(0, 0, 1)))
    for k in range(-5, 6):      # flores bordadas en el canesú
        h = ab.ray_cast(V((k * .021, -1, busto + .062 - .004 * (k % 2))), V((0, 1, 0)))
        if h[0]: obs.append(revolucion([(.002, -.003), (.0095, 0), (.0075, .004), (.004, .0035), (.0028, .007), (.001, .007)], h[0], h[1], 10, ondula=None))
    for l, s in (('L', 1), ('R', -1)):
        a, b = c.punto('brazo.' + l), c.punto('ante1.' + l); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); br = bvh(recorta(c.m1, c.pesos(['brazo.' + l, 'clavicula.' + l], c.m1) > .4)); F = []
        for i in range(15):      # manga: del hombro a medio brazo, con vuelo y olán
            v = i / 14; ce = a.lerp(b, -.10 + .60 * v); f = []
            for j in range(61):
                an = j / 60 * 2 * math.pi; di = u * math.cos(an) + w * math.sin(an); h = br.ray_cast(ce + di * .25, -di, .25); R = min(.078, .25 - h[3]) if h[0] else .05; ol = max(0, (v - .72) / .28)
                f.append(ce + di * (R + .012 + .016 * math.sin(v * 2.6) + .003 * math.sin(an * 9 + 2) * v + ol * (.010 + .009 * math.sin(an * 14 + s))))
            F.append(f)
        o = rejilla(F, 'manga'); obs.append(grosor(o, .010)); obs.append(tubo([p for p in F[10][:-1]], .0062, True, 7, aplana=(1.5, .9), arriba=d))
    # ---- rollo: falda de lana de tablas finas que llega al piso
    zs = [zc + .03, zc, .95, .88, .80, .65, .45, .25, .10, .0]; rx = [.142, .150, .178, .194, .202, .216, .234, .254, .272, .284]; ry = [.112, .118, .146, .162, .172, .190, .212, .236, .256, .268]; N = 34; F = []
    for i in range(80):
        z = zs[0] * (1 - i / 79); ax, ay = (float(np.interp(z, zs[::-1], q[::-1])) for q in (rx, ry)); f = []; cy = float(np.interp(z, [0, 1.03], [.015, pl.y]))
        for j in range(N * 10 + 1):
            an = j / (N * 10) * 2 * math.pi; on = an + .035 * math.sin(3 * an + z * 2.2) + .012 * noise.noise(V((math.cos(an) * 2, math.sin(an) * 2, z * 3))); ph = (on * N / 2 / math.pi) % 1; tab = 1 - (1 - ph) ** 3 if ph > .16 else (1 - ph / .16) * .93      # tabla: sube suave y cae de golpe
            k = (tab - .55) * (.012 + .021 * (1 - z)) * min(1, (zc + .03 - z) / .05); f.append((math.sin(an) * (ax + k), cy - math.cos(an) * (ay + k), z))
        F.append(f)
    o = rejilla(F, 'rollo'); obs.append(grosor(o, .012)); caida = bvh(o)
    # el sobrante de la falda asoma arriba de la faja en olán, y la faja da tres vueltas con su rollo torcido debajo
    todo = bvh(t, o); nz = V((0, .06, 1)).normalized()
    for dz, rr, ap in ((.052, .017, (1.25, .75)), (.022, .017, (1.25, .75)), (-.008, .017, (1.25, .75))): obs.append(tubo(anillo(todo, pl + V((0, 0, dz)), nz + V((.04 * math.sin(dz * 90), 0, 0)), .004, 72, .5), rr, True, 10, aplana=ap, arriba=(0, 0, 1)))
    obs += soga(anillo(todo, pl + V((0, 0, -.044)), nz, .013, 90, .5), .021, .075)
    for x, L in ((.074, .30), (.102, .25)):      # puntas de la faja con fleco
        h = caida.ray_cast(V((x, -1, zc - .05)), V((0, 1, 0))); ps = [V((x, h[0].y - .022, zc - .03))]
        for i in range(1, 9): z = zc - .03 - L * i / 8; h = caida.ray_cast(V((x + .012 * i / 8, -1, z)), V((0, 1, 0))); ps.append(V((x + .012 * i / 8, h[0].y - .021, z)))
        obs.append(tubo(ps, .0135, lados=8, aplana=(1.5, .5), arriba=(1, 0, 0))); obs += [tubo([ps[-1] + V((d, 0, .004)), ps[-1] + V((d * 1.5, -.002, -.045))], [.0042, .0028], lados=5) for d in (-.014, -.005, .005, .014)]
    # ---- collares de coral, en vueltas
    cu = c.punto('cuello', .15); tor = bvh(t, recorta(c.m1, c.wbrazo < .5))
    for k in range(4):
        ps = []
        for i in range(44):
            an = i / 44 * 2 * math.pi; fr = max(0, math.cos(an)); p = cu + V((math.sin(an) * (.060 + .011 * k), -math.cos(an) * (.058 + .006 * k), .012 - fr ** 1.4 * (.030 + .026 * k))); h = tor.find_nearest(p)
            d = h[1] if (p - h[0]).dot(h[1]) > 0 else h[1]; ps.append(h[0] + d * .0065)
        for p in ps: obs.append(revolucion([(.001, -.0058), (.0056, -.003), (.0062, 0), (.0056, .003), (.001, .0058)], p, (0, 0, 1), 7))
        obs.append(tubo(ps, .0034, True, 5))
    # ---- pelo partido en medio, tirante hacia las trenzas
    p2 = c.reposo_co; raya = (p2[:, 2] > np.interp(p2[:, 1], [-.125, -.10, -.06, -.02, .03, .12], [1.625, 1.603, 1.565, 1.530, 1.49, 1.46])) & (np.abs(p2[:, 0]) < .079); o = recorta(c.posada, raya, 'pelo'); suaviza(o, 6, .5); I = Mc.inverted(); kd = [x for l in bordes(o) for x in l]; K = KDTree(len(kd)); [K.insert(x, i) for i, x in enumerate(kd)]; K.balance()
    def hebra(q):
        p = I @ q; k = min(1, K.find(q)[2] / .02); az = math.atan2(p.x, -(p.y + .02)); return k * (.012 + .0028 * math.sin(p.z * 210 + 26 * abs(p.x) + 5 * math.sin(az * 2)) - .011 * math.exp(-(p.x / .005) ** 2) * (p.z > 1.55)) + .002
    subdivide(o, 1); infla(o, hebra); obs.append(grosor(o, .016))
    for s in (1, -1):      # aretes y trenzas que bajan al frente
        lo = Mc @ V((s * .076, -.010, 1.492)); obs += [revolucion([(.001, .008), (.006, .004), (.0085, -.003), (.0095, -.010), (.003, -.014)], lo + V((s * .004, 0, -.014)), (0, 0, -1), 10)]
        ps = [Mc @ V((s * .070, .030, 1.500)), Mc @ V((s * .076, .018, 1.455))]
        for x, z in ((.088, 1.325), (.080, 1.25), (.074, 1.16), (.071, 1.075), (.070, 1.03)): h = ab.ray_cast(V((s * x, -1, z)), V((0, 1, 0))); ps.append((h[0] if h[0] else V((s * x, pt.y - .1, z))) + V((0, -.016, 0)))
        obs += trenza(ps, .0165)
    # ---- rebozo: ceñido a la cabeza, cae por la espalda hasta media falda con las orillas en ondas
    cap = (p2[:, 2] > np.interp(p2[:, 1], [-.125, -.095, -.05, .0, .05, .12], [1.70, 1.640, 1.610, 1.560, 1.50, 1.47])) & (np.abs(p2[:, 0]) < .081); o = recorta(c.posada, cap, 'capucha'); suaviza(o, 14, .5); infla(o, .032); suaviza(o, 6, .5); pliega(o, lambda q: ((I @ q).y, (I @ q).x + .4 * (I @ q).z), .007, 16, 4, None, 4, .004); obs.append(grosor(o, .013)); capu = bvh(o)
    obs += [tubo(x[::2], .0065, True, 7, aplana=(1.3, 1)) for x in bordes(o)[:1]]
    dentro = bvh(recorta(c.m1, c.wbrazo < .55), t); z0 = (Mc @ V((0, .05, 1.585))).z; F = []; prev = None
    for i in range(90):
        v = i / 89; z = z0 + (.43 - z0) * v; f = []; ce = V((0, float(np.interp(z, [.4, 1.0, 1.20, z0], [.015, pl.y, pt.y + .02, (Mc @ V((0, -.03, 1.56))).y])), z)); med = rad(float(np.interp(v, [0, .12, .25, .5, 1], [96, 80, 60, 62, 58]))); Rz = []
        for j in range(97):
            an = (j / 96 * 2 - 1) * med; di = V((math.sin(an), math.cos(an), 0)); R = .06
            for ar in (dentro, capu, caida):
                h = ar.ray_cast(ce + di * .6, -di, .6)
                if h[0]: R = max(R, .6 - h[3])
            if abs(z - pl.z) < .09: h = todo.ray_cast(ce + di * .6, -di, .6); R = max(R, (.6 - h[3] if h[0] else 0) + .036)      # libra la faja y su rollo
            Rz.append(R)
        Rz = np.array(Rz)
        for _ in range(10): Rz = np.maximum(Rz, (np.roll(Rz, 1) + np.roll(Rz, -1)) / 2); Rz[0], Rz[-1] = Rz[1], Rz[-2]
        if prev is not None: Rz = np.maximum(Rz, prev - .0009)
        prev = Rz.copy()
        for j in range(97):
            u = j / 96 * 2 - 1; an = u * med; on = max(0, abs(u) - .62) / .38; baja = min(1, v * 6)
            pl_ = .013 * math.sin(u * 13 + 1.6 * math.sin(v * 3) + .6) + .006 * math.sin(u * 29 + v * 4); a2 = an + on * .17 * math.sin(v * 21 + (0 if u > 0 else 1.7)) * baja; R = Rz[j] - .008 + .024 * min(1, v * 9) + baja * (pl_ + on * .040 * (1 + math.sin(v * 21 + 1.4 + (0 if u > 0 else 1.7)))); f.append(ce + V((math.sin(a2), math.cos(a2), 0)) * R)
        F.append(f)
    o = rejilla(F, 'rebozo'); suaviza(o, 2, .5, False); obs.append(grosor(o, .012, 0)); ps = [V(x) for x in F[-1]]
    for i in range(0, 97, 3): obs.append(tubo([ps[i], ps[i] + V((0, .002, -.022)), ps[i] + V((.004 * math.sin(i), .004, -.060))], [.0050, .0044, .0026], lados=5))      # rapacejo
    for b in obs[:]:
        if len(b.data.vertices) < 3: obs.remove(b)
    a = une(obs, .0036, 1); cara = Mc @ V((0, -.10, 1.525)); barro(a, .5, cara); b = bmesh.new(); b.from_mesh(a.data)
    for v in b.verts: v.co.z = max(v.co.z, .001)
    b.to_mesh(a.data); b.free(); return a, cara, [c.agarre(l)[0] for l in 'LR']


# ---------------------------------------------------------------- batea
def cupo(r, th): return .55 + .25 * max(0, 1 - (r / 1.42) ** 2) ** .8 + .02 * math.sin(3 * th)      # lomo sobre el que descansa la fruta


def fruta(que, k, R):
    """Pieza de fruta en su espacio: eje largo en Z"""
    out = []; f = R.uniform(.94, 1.08)
    def rev(p, n=28, forma=None):
        me = []; F = [[(q * (forma(j / n * 2 * math.pi, h) if forma else 1) * math.cos(j / n * 2 * math.pi), q * (forma(j / n * 2 * math.pi, h) if forma else 1) * math.sin(j / n * 2 * math.pi), h) for j in range(n + 1)] for q, h in p]; return rejilla(F, que)
    arc = lambda a, b, n=14, e=1.: [(max(.001, a * math.sin(t) ** e), -b * math.cos(t)) for t in np.linspace(0, math.pi, n)]
    if que == 'pina':
        F = []; n, m = 90, 70
        for i in range(m + 1):
            t = i / m; z = -.17 + .34 * t; r0 = .105 * math.sin(math.pi * (.10 + .82 * t)) ** .55; fi = []
            for j in range(n + 1): a = j / n * 2 * math.pi; u, w = (a / 2 / math.pi * 8 + t * 7) % 1, (a / 2 / math.pi * 8 - t * 7) % 1; d = min(1, 4.2 * min(u, 1 - u, w, 1 - w)); fi.append((math.cos(a) * (r0 + .013 * d), math.sin(a) * (r0 + .013 * d), z))
            F.append(fi)
        out.append(rejilla(F, 'pina')); out += [tubo([V((0, 0, .15)) + V((math.cos(a), math.sin(a), 0)) * .02 * q, V((math.cos(a) * .035 * q, math.sin(a) * .035 * q, .22)), V((math.cos(a) * .085 * q, math.sin(a) * .085 * q, .30 - .03 * q))], [.013, .015, .002], lados=6, aplana=(.45, 1.3), arriba=(math.cos(a), math.sin(a), 0)) for q, m_ in ((1.25, 9), (.85, 8), (.4, 5)) for a in (i * 2 * math.pi / m_ + q * 3 for i in range(m_))]
    elif que == 'platanos':
        for i in range(6):
            a = (i - 2.5) * .24; ps = []
            for t in np.linspace(0, 1, 9): b = -.9 + 1.9 * t; ps.append(V((math.sin(a) * (.05 + .20 * math.cos(b)), .20 * math.sin(b) + .02 * i % 2, .20 * math.cos(b) * math.cos(a) - .10)))
            out.append(tubo(ps, [.009, .021, .029, .032, .032, .031, .028, .019, .007], lados=5, aplana=(1, 1)))
        out.append(tubo([(0, -.145, .02), (0, -.20, .03)], [.030, .016], lados=8))
    elif que == 'uvas':
        for i in range(46): t = i / 45; r = .085 * (1 - t) ** .6 + .008; a = i * 2.4; out.append(revolucion([(.001, -.024), (.016, -.016), (.023, 0), (.016, .016), (.001, .024)], (math.cos(a) * r, math.sin(a) * r * .8, .11 - .27 * t), (math.cos(a), math.sin(a), .4), 9))
        out.append(tubo([(0, 0, .10), (.01, 0, .16), (.03, .01, .19)], [.006, .005, .007], lados=6))
    elif que == 'elote':
        F = [[((.034 * (1 - max(0, t - .55) ** 2 * 2.6) + .0055 * abs(math.sin(j / 72 * math.pi * 10)) * abs(math.sin(t * math.pi * 17))) * math.cos(j / 72 * 2 * math.pi), (.034 * (1 - max(0, t - .55) ** 2 * 2.6) + .0055 * abs(math.sin(j / 72 * math.pi * 10)) * abs(math.sin(t * math.pi * 17))) * math.sin(j / 72 * 2 * math.pi), -.10 + .27 * t) for j in range(73)] for t in np.linspace(0, 1, 86)]; out.append(rejilla(F, 'elote'))
        for a in (0, 2.0, 4.1): out.append(tubo([V((math.cos(a) * .01, math.sin(a) * .01, -.15)), V((math.cos(a) * .043, math.sin(a) * .043, -.07)), V((math.cos(a) * .062, math.sin(a) * .062, .04)), V((math.cos(a) * .11, math.sin(a) * .11, .13))], [.016, .034, .030, .003], lados=8, aplana=(.35, 1.2), arriba=(math.cos(a), math.sin(a), 0)))
    elif que == 'chirimoya':
        F = []; n = 60
        for t in np.linspace(.01, .99, 44): r0 = .095 * math.sin(math.pi * t ** .85) ** .7; F.append([((r0 + .010 * abs(math.sin(j / n * math.pi * 9 + (int(t * 9) % 2) * 1.57)) * abs(math.sin(t * 9 * math.pi)) ** .6) * math.cos(j / n * 2 * math.pi), (r0 + .010 * abs(math.sin(j / n * math.pi * 9 + (int(t * 9) % 2) * 1.57)) * abs(math.sin(t * 9 * math.pi)) ** .6) * math.sin(j / n * 2 * math.pi), .10 - .20 * t) for j in range(n + 1)])
        out.append(rejilla(F, 'chirimoya'))
    elif que == 'calabaza': out += [rev([(.02, .055), *[(x, -y) for x, y in arc(.15, .088, 16, .8)][::-1][2:]], 72, lambda a, h: 1 + .07 * abs(math.sin(a * 5.5)) - .04), tubo([(0, 0, .05), (.01, 0, .10), (.035, 0, .13)], [.020, .013, .016], lados=7)]
    elif que == 'sandia': out += [rev(arc(.155, .23, 22, .9), 40, lambda a, h: 1 + .006 * math.sin(a * 11 + 2 * math.sin(h * 30)))]
    elif que == 'tajada':      # rebanada de sandía con sus pepitas
        F = [[(.0 + s, .19 * r * math.cos(b), .19 * r * math.sin(b) - .07) for b in np.linspace(.12, math.pi - .12, 26)] for s, r in ((-.032, .02), (-.034, .55), (-.036, .86), (-.040, .88), (-.040, 1), (.040, 1), (.040, .88), (.036, .86), (.034, .55), (.032, .02))]; o = rejilla(F, 'tajada'); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); b.to_mesh(o.data); b.free(); out.append(o)
        out += [revolucion([(.001, -.004), (.006, 0), (.001, .004)], (s * .037, .13 * math.cos(b), .13 * math.sin(b) - .07), (1, 0, 0), 7, (1, 1.7)) for s in (-1, 1) for b in (.5, .95, 1.4, 1.85, 2.3, 2.7)]
    elif que == 'mango': out += [rev(arc(.068, .100, 16, .9), 26, lambda a, h: 1 + .10 * math.cos(a) * (h > 0) - .06 * math.cos(2 * a)), tubo([(0, 0, .095), (.006, 0, .115)], .005, lados=6)]
    elif que == 'aguacate': out += [rev([(.001, -.075), (.030, -.070), (.052, -.048), (.058, -.018), (.049, .020), (.034, .052), (.022, .074), (.001, .083)], 24), tubo([(0, 0, .08), (0, .004, .097)], .006, lados=6)]
    else: out += [rev([(.004, .046), (.018, .058), (.042, .056), (.064, .028), (.066, -.004), (.054, -.040), (.030, -.058), (.010, -.052), (.001, -.046)], 26, lambda a, h: 1 + .02 * math.cos(5 * a)), tubo([(0, 0, .042), (.008, 0, .075)], .0045, lados=6)]      # manzana
    for o in out:      # el vóxel vacía lo que no está cerrado
        b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=2e-4); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); o.data.transform(M.Scale(f, 4))
    return out


def hoja(P, a0, L, W, sube=.012, onda=.02, sem=0):
    """Hoja tendida sobre la superficie P(u, v); u a lo largo del nervio, en metros. a0 = (u, v, rumbo)"""
    u0, v0, g = a0; F = []; cs, sn = math.cos(g), math.sin(g)
    for i in range(17):
        t = i / 16; w = W * math.sin(math.pi * min(1, t * .96 + .03)) ** .75 * (1 - .3 * t); f = []
        for j in range(15): s = j / 7 - 1; x = L * (t - .5) - .05 * L * abs(s) * (1 - t); y = w * s; p, n = P(u0 + cs * x - sn * y, v0 + sn * x + cs * y); f.append(p + n * (sube + .010 * math.exp(-(s / .13) ** 2) - .004 * abs(math.sin((t * 7 + abs(s) * 1.8) * math.pi)) + onda * abs(s) ** 2 * math.sin(t * 9 + sem + s) ))
        F.append(f)
    o = rejilla(F, 'hoja'); return grosor(o, .026)


def batea():
    R = random.Random(19); obs = []; TAU = 2 * math.pi
    def cuenco(r, th, d=0): return V((math.sin(th) * r, -math.cos(th) * r, perfil(r) + d))
    # cuerpo de la batea: tejido por fuera, orilla gruesa e irregular
    F = []
    for r in [0.001, .15, .3, .45, .6, .75, .9, 1.0, 1.1, 1.2, 1.28, 1.36, 1.42, 1.47, 1.51, 1.54, 1.56, 1.57]: F.append([cuenco(r, j / 180 * TAU) for j in range(181)])
    F += [[V((math.sin(a) * r, -math.cos(a) * r, z)) for a in (j / 180 * TAU for j in range(181))] for r, z in ((1.54, .52), (1.44, .53), (1.2, .50), (.8, .56), (.4, .62), (.001, .64))]
    obs.append(rejilla(F, 'cuenco'))
    def P(u, v):      # u: del centro hacia afuera en metros de arco; v: alrededor, en metros a radio 1.2
        r = min(1.57, max(.05, u)); th = v / 1.2; p = cuenco(r, th); e = .02; a, b = cuenco(min(1.57, r + e), th), cuenco(r - e, th); t = (a - b).normalized(); n = V((math.sin(th), -math.cos(th), 0)); n = (t.cross(V((math.cos(th), math.sin(th), 0)))).normalized(); n = n if n.z < .2 or n.dot(V((math.sin(th), -math.cos(th), 0))) > 0 else -n
        return p, (n if n.z < 0 or (n.x * math.sin(th) - n.y * math.cos(th)) > 0 else -n)
    for k in range(4):      # cuatro coronas de hojas traslapadas, como la batea real
        rr, n, L, W = ((.45, 9, .62, .17), (.88, 15, .66, .20), (1.22, 24, .60, .17), (1.43, 27, .46, .14))[k]
        for i in range(n): obs.append(hoja(P, (rr + R.uniform(-.05, .05), (i + .5 * (k % 2) + R.uniform(-.2, .2)) / n * TAU * 1.2, R.uniform(-.55, .55)), L * R.uniform(.85, 1.15), W * R.uniform(.85, 1.2), .010 + .007 * (i % 3), .008, i + k))
    def orilla(a, d=0, z=0): r = 1.555 + .02 * math.sin(5 * a) + d; return V((math.sin(a) * r, -math.cos(a) * r, .50 + .018 * math.sin(4 * a + 1) + z))
    for f, rr in ((0, .038), (2.1, .032), (4.2, .034)): obs.append(tubo([orilla(a, .034 * math.cos(a * 17 + f), .030 * math.sin(a * 17 + f)) for a in (i / 220 * TAU for i in range(220))], [rr * (1 + .25 * noise.noise(V((i * .11, f, 0)))) for i in range(220)], True, 8))      # orilla torcida de bejuco
    for i in range(30):      # hojas de la orilla que se doblan hacia afuera
        a = (i + R.uniform(-.3, .3)) / 30 * TAU; g = R.uniform(-1.2, 1.2); L = R.uniform(.18, .28); p0 = orilla(a, -.03, .03); d = V((math.sin(a + g), -math.cos(a + g), 0)); s_ = d.cross(V((0, 0, 1))); F = []
        for j in range(11): t = j / 10; w = .30 * L * math.sin(math.pi * min(1, .08 + .9 * t)) ** .8; c0 = p0 + d * L * t + V((0, 0, .05 * math.sin(t * 2.6) - .20 * t * t)); F.append([c0 + s_ * w * q + V((0, 0, .012 * abs(q) - .008 * math.exp(-(q / .2) ** 2))) for q in np.linspace(-1, 1, 9)])
        obs.append(grosor(rejilla(F, 'hoja'), .010))
    # fruta: primero las grandes, luego se rellenan los huecos
    pone = []; TAM = {'sandia': .20, 'pina': .165, 'calabaza': .155, 'platanos': .17, 'tajada': .15, 'uvas': .11, 'chirimoya': .10, 'elote': .115, 'mango': .083, 'aguacate': .066, 'manzana': .066}
    lista = ['sandia'] * 3 + ['pina'] * 7 + ['calabaza'] * 5 + ['platanos'] * 6 + ['tajada'] * 6 + ['uvas'] * 9 + ['chirimoya'] * 7 + ['elote'] * 13 + ['mango'] * 20 + ['aguacate', 'manzana', 'mango', 'manzana'] * 120
    for q in lista:
        r_ = TAM[q]; mejor = None
        for _ in range(260):
            r = math.sqrt(R.random()) * (1.52 - r_ * .35); a = R.random() * TAU
            if q in ('sandia',) and r > .95: continue
            if q == 'uvas' and r < 1.15: continue
            x, y = math.sin(a) * r, -math.cos(a) * r; hueco = min([math.hypot(x - X, y - Y) - r_ * .86 - S for X, Y, S, _ in pone], default=9)
            if r_ > .09: hueco, cabe = -min([math.hypot(x - X, y - Y) for X, Y, S, q2 in pone if q2 == q], default=0) - (.3 * min([math.hypot(x - X, y - Y) for X, Y, S, _ in pone], default=0)), hueco > -.012      # las grandes se reparten; las chicas se apiñan
            else: cabe = hueco > -.018
            if cabe and (mejor is None or hueco < mejor[4]): mejor = (r, a, x, y, hueco)
        if not mejor: continue
        r, a, x, y, _ = mejor; pone.append((x, y, r_ * .86, q)); z = cupo(r, a) + r_ * {'sandia': .45, 'pina': .42, 'calabaza': .35, 'platanos': .55, 'tajada': .55, 'uvas': .45, 'elote': .22}.get(q, .42); fu = V((math.sin(a), -math.cos(a), 0)); eje = {'pina': fu + V((0, 0, .85)), 'sandia': V((R.uniform(-1, 1), R.uniform(-1, 1), .1)), 'calabaza': fu * .35 + V((0, 0, 1)), 'platanos': fu * .5 + V((0, 0, 1)), 'tajada': V((0, 0, 1)) + fu * .2, 'uvas': -fu * .8 + V((0, 0, .75)), 'elote': V((R.uniform(-1, 1), R.uniform(-1, 1), .25)), 'chirimoya': fu * .4 + V((0, 0, 1))}.get(q, V((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-.3, 1))))
        T = M.Translation((x, y, z)) @ V((0, 0, 1)).rotation_difference(eje.normalized()).to_matrix().to_4x4() @ M.Rotation(R.uniform(0, TAU), 4, 'Z')
        for o in fruta(q, 0, R): o.data.transform(T); obs.append(o)
    print('FRUTAS', len(pone), flush=True); a = une(obs, .0062, 1); barro(a, 1.1, None, 1.3); return a, None, None


if __name__ == '__main__':
    que, sal = sys.argv[-2:]; bpy.ops.wm.read_factory_settings(use_empty=True); a, cara, manos = {'tarasca': tarasca, 'batea': batea}[que](); guarda(a, que, sal, cara, manos)
