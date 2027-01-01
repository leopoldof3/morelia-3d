"""Las dos alegorías del monumento a Morelos:  blender -b -P alegorias.py -- <libertad|patria> <carpeta>
Libertad alza los brazos con las cadenas rotas y un águila a los pies; Patria va de manto y corona mural, con escudo y laurel. En el bronce de 1913 la primera
lleva el torso descubierto; aquí las dos visten túnica cerrada con mangas. Metros del cuerpo base."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
PUNO = {'indice': (62, 82, 48), 'medio': (68, 84, 50), 'anular': (72, 86, 50), 'menique': (76, 86, 50)}
g = lambda x, s: math.exp(-(x / s) ** 2)


def tunica(c, obs, z0=.045, vuelo=.05, sem=0, mangas=True):
    """Túnica entallada con falda de paños: la falda sigue las piernas y se abre hacia el piso"""
    r = c.r1; pt, pl = c.punto('torax'), c.punto('lomo'); zc = pl.z + .02; busto = pt.z + .10
    q = (r[:, 2] > .95) & (r[:, 2] < 1.418) & (c.wbrazo < .62) & ~((np.abs(r[:, 0]) < .085) & (r[:, 2] > 1.34 + .5 * np.abs(r[:, 0])) & (r[:, 1] < .02)); t = recorta(c.m1, q, 'talle'); suaviza(t, 30, .5); infla(t, lambda p: .017 + .012 * g(p.z - zc - .06, .06) + .009 * g(p.z - busto, .09) * (p.y < pt.y)); suaviza(t, 6, .5)
    pliega(t, azimut(pt.x, pt.y, .14), .014, 15, 2., lambda p: min(1, max(0, (busto + .14 - p.z) / .06)), 5 + sem, .02); obs.append(grosor(t, .013)); obs += [tubo(l[::2], .0075, True, 8, aplana=(1.6, .8), arriba=(0, 0, 1)) for l in bordes(t) if min(x.z for x in l) > zc + .15 and abs(sum(x.x for x in l) / len(l) - pt.x) < .06]
    obs += [tubo(l[::2], .012, True, 8) for l in bordes(t) if abs(sum(x.x for x in l) / len(l) - pt.x) > .10]      # sisa
    if mangas:
        for l, s in (('L', 1), ('R', -1)):
            a, b = c.punto('brazo.' + l), c.punto('ante1.' + l); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); br = bvh(recorta(c.m1, c.pesos(['brazo.' + l, 'clavicula.' + l], c.m1) > .4)); F = []; ba = math.atan2(V((0, 0, -1)).dot(w), V((0, 0, -1)).dot(u))
            for i in range(17):
                v = i / 16; ce = a.lerp(b, -.12 + .68 * v); f = []
                for j in range(73):
                    an = j / 72 * 2 * math.pi; di = u * math.cos(an) + w * math.sin(an); h = br.ray_cast(ce + di * .25, -di, .25); R = min(.080, .25 - h[3]) if h[0] else .05; cae = max(0, math.cos(an - ba)) ** 2 * math.sin(min(1, v * 1.15) * math.pi) * .035      # la tela cuelga del brazo alzado
                    f.append(ce + di * (R + .013 + cae + .0065 * math.sin(an * 8 + 3 * v + s) * (.4 + v)))
                F.append(f)
            o = rejilla(F, 'manga'); obs += [grosor(o, .010), tubo(F[-1][:-1], .0075, True, 7, aplana=(1.5, .9), arriba=d)]
    cu = bvh(recorta(c.m1, c.wbrazo < .4)); n, m = 288, 84; R = np.zeros((m, n)); zs = np.linspace(zc + .02, z0, m); C = []
    for i, z in enumerate(zs):
        k = (zs[0] - z) / (zs[0] - z0); ce = V((pl.x * (1 - k), pl.y * (1 - k) + .01 * k, z)); C.append(ce)
        for j in range(n): an = 2 * math.pi * j / n; di = V((math.sin(an), -math.cos(an), 0)); h = cu.ray_cast(ce + di * .7, -di, .7); R[i, j] = max(.7 - h[3] + .016 if h[0] else 0, .115 + .085 * k ** .8)
    for _ in range(26): R = np.maximum(R, (np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 2 - .00005)      # tensa entre las piernas
    for i in range(1, m): R[i] = np.maximum(R[i], R[i - 1] - .0016)
    F = []
    for i in range(m):
        k = i / (m - 1); f = []
        for j in range(n + 1):
            an = 2 * math.pi * j / n; w = an + .10 * math.sin(2 * an + sem) + .07 * math.sin(k * 2.4 + an * 3) * k; on = math.sin(w * 13 + 1.3 * math.sin(w * 3 + sem)); on = math.copysign(abs(on) ** .75, on); fi = math.sin(w * 31 + k * 2 + sem); a = min(1, k * 4) * (.007 + .021 * k ** .9) * (.65 + .35 * math.sin(an * 2 + 1 + sem))
            f.append(C[i] + V((math.sin(an), -math.cos(an), 0)) * (R[i, j % n] + .010 + vuelo * k ** 3 + a * on + .0045 * fi * min(1, k * 5)) + V((0, 0, -.008 * on * k ** 8)))
        F.append(f)
    o = rejilla(F, 'falda'); obs.append(grosor(o, .012)); obs.append(tubo(F[-1][:-1:3], .009, True, 7)); todo = bvh(t, o); N = V((0, .05, 1)).normalized()
    for dz, rr in ((.040, .014), (.016, .017), (-.010, .015)): obs.append(tubo(anillo(todo, pl + V((0, 0, dz)), N + V((.05 * math.sin(dz * 80), 0, 0)), .004, 72, .5), rr, True, 10, aplana=(1.2, .75), arriba=(0, 0, 1)))
    return t, o, todo


def peinado(c, obs):
    """Cabello partido en medio, en ondas hacia la nuca, con chongo"""
    Mc = c.Mcabeza; p2 = c.reposo_co; raya = (p2[:, 2] > np.interp(p2[:, 1], [-.125, -.10, -.06, -.02, .03, .12], [1.625, 1.603, 1.560, 1.515, 1.475, 1.445])) & (np.abs(p2[:, 0]) < .079); o = recorta(c.posada, raya, 'pelo'); suaviza(o, 8, .5); I = Mc.inverted(); kd = [x for l in bordes(o) for x in l]; K = KDTree(len(kd)); [K.insert(x, i) for i, x in enumerate(kd)]; K.balance()
    def onda(q):
        p = I @ q; k = min(1, K.find(q)[2] / .018); az = math.atan2(abs(p.x), -(p.y - .02)); al = p.z - .35 * p.y; return k * (.016 + .0045 * math.sin(al * 230 + 2.2 * math.sin(az * 5)) + .003 * math.sin(al * 520 + 2.2 * math.sin(az * 5))) - .010 * math.exp(-(p.x / .005) ** 2) * (p.y < .03) + .002
    subdivide(o, 1); infla(o, onda); obs.append(grosor(o, .020)); pe = Pelo(c, 2); R = Mc.to_3x3(); nu = Mc @ (pe.sup(180, 98, .008)); e = (R @ V((0, .9, -.25))).normalized()
    obs.append(revolucion([(.004, -.03), (.036, -.016), (.040, .012), (.030, .034), (.012, .044), (.003, .045)], nu, e, 20)); u, w = R @ V((1, 0, 0)), e.cross(R @ V((1, 0, 0)))
    for k in range(4): obs.append(tubo([nu + e * (.0 + .012 * k) + u * math.cos(a) * (.040 - .0045 * k * k * .8) + w * math.sin(a) * (.043 - .0045 * k * k * .8) for a in np.linspace(0, 2 * math.pi, 22)[:-1]], .0085, True, 7))
    return pe


def cadena(ps, r=.0085, L=.052):
    """Eslabones alternados a lo largo de ps"""
    P = curva(ps, 120); d = 0; out = []; k = 0; prox = 0
    for a, b in zip(P, P[1:]):
        if d >= prox:
            T = (b - a).normalized(); u = T.cross(V((.3, .9, .2))).normalized(); w = T.cross(u); u = u if k % 2 else w; out.append(tubo([a + T * math.cos(t) * L * .5 + u * math.sin(t) * L * .34 for t in np.linspace(0, 2 * math.pi, 15)[:-1]], r, True, 7)); prox += L * .70; k += 1
        d += (b - a).length
    return out


def pluma(a, b, w, arriba, r=1.):
    """Pluma: lámina ahusada con raquis"""
    d = b - a; ps = [a + d * t + arriba * (.06 * d.length * math.sin(t * math.pi)) for t in (0, .2, .45, .7, .88, 1)]; return [tubo(ps, [w * k for k in (.45, .85, 1, .95, .7, .22)], lados=8, aplana=(1, .30), arriba=d.cross(arriba)), tubo(ps[:-1], [w * .26] * 5, lados=5)]


def aguila(o, esc=1.):
    """Águila de frente con las alas abiertas; o = punto entre las garras"""
    c = Campo((-.16, -.22, 0), (.16, .22, .62), .005); c.hueso([(0, .02, .13, .055), (0, .0, .22, .088), (0, -.02, .32, .082), (0, -.03, .40, .052), (0, -.035, .455, .042)], .04); c.hueso([(0, -.045, .485, .043), (0, -.075, .488, .034)], .02); c.hueso([(0, -.10, .487, .020), (0, -.128, .478, .013), (0, -.138, .455, .005)], .010)
    for s in (1, -1): c.hueso([(s * .045, 0, .17, .046), (s * .055, -.02, .10, .030), (s * .055, -.02, .035, .015)], .02); c.hueso([(s * .022, -.075, .503, .010), (s * .012, -.110, .502, .008)], .008); c.bola((s * .033, -.083, .490), (.007, .008, .006), None, .004, True)
    out = [c.malla('ave', 1)]; ar = bvh(out[0]); R = random.Random(5)
    for fila in range(12):      # plumón del pecho y el cuello
        z = .435 - fila * .026; n = 11 + fila % 2
        for j in range(n):
            an = (j + .5 * (fila % 2)) / n * 2 * math.pi; d = V((math.sin(an), -math.cos(an), 0)); h = ar.ray_cast(V((0, -.01, z)) + d * .3, -d, .3)
            if h[0]: out += [tubo([h[0] - d * .004, h[0] + d * .003 + V((0, 0, -.014)), h[0] + d * .007 + V((0, 0, -.030)), h[0] + d * .008 + V((0, 0, -.045))], [.010, .014, .012, .002], lados=9, aplana=(1, .40), arriba=d.cross(V((0, 0, 1))))]
    for s in (1, -1):
        for k in range(4):      # garras
            a = rad((-50, -15, 22, 180)[k]); f = V((s * .055, -.02, .030)); d = V((math.sin(a), -math.cos(a), 0)); out.append(tubo([f, f + d * .030 + V((0, 0, .004)), f + d * .055 + V((0, 0, -.012)), f + d * .070 + V((0, 0, -.026))], [.013, .011, .009, .003], lados=7))
        H, E_, W = V((s * .070, .0, .375)), V((s * .175, .055, .455)), V((s * .270, .060, .560)); out.append(tubo(curva([H, E_, W, W + V((s * .035, .0, .05))], 14), [.036 - .0016 * i for i in range(14)], lados=10, aplana=(1, .6), arriba=(0, 1, 0))); no = V((s * .25, -1, 0)).normalized()
        for i in range(8):      # remeras de la mano y del brazo, y dos hileras de cobertoras
            t = i / 7; a = W + V((s * .028 * (1 - t), 0, .045 * (1 - t))); an = rad(74 - 70 * t - 26 * t); L = .36 - .05 * abs(t - .35); out += pluma(a + V((0, .010 + .002 * i, 0)), a + V((s * math.cos(an) * L * .8, .05, math.sin(an) * L)), .026, no)
        for i in range(9): t = i / 8; a = W.lerp(H, t); out += pluma(a + V((0, .014 + .002 * i, 0)), a + V((s * (.13 - .10 * t), .045, -.27 - .03 * math.sin(t * 3))), .027, no)
        for f, (n, L, w) in enumerate(((12, .17, .021), (13, .10, .019), (14, .055, .016))):
            for i in range(n): t = i / (n - 1); a = (W + V((s * .03, 0, .04))).lerp(H, t); an = rad(20 - 105 * min(1, t * 2.2) - 15 * t); out += pluma(a + V((0, -.010 - .009 * f, 0)), a + V((s * math.cos(an) * L, .012 - .006 * f, math.sin(an) * L)), w, no)[:1]
    for i in range(7): x = (i - 3) / 3; out += pluma(V((x * .03, .06, .17)), V((x * .11, .14, .0)), .024, V((0, 1, .2)).normalized())
    T = M.Translation(o) @ M.Scale(esc, 4); [q.data.transform(T) for q in out]; return out


def laurel(ps, r=.012, n=26):
    """Rama de laurel: tallo y hojas en pares"""
    P = curva(ps, n); out = [tubo(P, r * .5, lados=6)]
    for i in range(1, n - 1):
        T = (P[i + 1] - P[i - 1]).normalized(); u = T.cross(V((0, 1, .1))).normalized()
        for s in (1, -1): d = (T * .62 + u * s * .78 + V((0, -.18 * (i % 2), 0))).normalized(); out.append(tubo([P[i], P[i] + d * r * 1.9, P[i] + d * r * 4.4], [r * .4, r * 1.05, r * .2], lados=7, aplana=(1, .42), arriba=d.cross(V((0, 1, 0)))))
    return out


def cierra(c, obs, cara, det=()):
    obs.append(caja((.86, .70, .05), (0, -.03, .025), bisel=.008)); a = une([o for o in obs if len(o.data.vertices) > 2], .0040, 1); barro(a, .55, cara); b = bmesh.new(); b.from_mesh(a.data)
    for v in b.verts: v.co.z = max(v.co.z, .001)
    b.to_mesh(a.data); b.free(); return a, cara, [c.agarre(l)[0] for l in 'LR'], list(det)


def libertad():
    c = Mujer(2); c.gira('pelvis', cabeceo=0, ladeo=-3, mueve=(-.015, 0, .035)); c.gira('lomo', cabeceo=-3, ladeo=3); c.gira('torax', cabeceo=-4, ladeo=2); c.gira('pecho', cabeceo=-3); c.gira('cuello', cabeceo=-4, giro=8); c.gira('cabeza', cabeceo=-9, giro=22)
    c.brazo('L', (.455, -.085, 1.795), (.42, .05, 1.52), dedos=(.55, -.25, .80), eje=(-.62, -.35, .55), clav=(22, -2)); c.brazo('R', (-.360, -.085, 1.800), (-.60, -.02, 1.50), dedos=(.30, -.10, .95), eje=(.80, -.50, -.25), clav=(20, -2))
    for l in 'LR': c.dedos(l, PUNO, abre=-5); c.cierra_pulgar(l)
    c.pierna('R', (-.085, .015, .115), pie=14); c.pierna('L', (.145, -.075, .125), rodilla=(.12, -1, .4), pie=22, talon=-10)
    obs = c.aplica(); cabeza_firme(c, 1.415); obs += rasgos_mujer(c); viste(c, obs); t, fa, todo = tunica(c, obs); peinado(c, obs); Mc = c.Mcabeza
    for l, s in (('L', 1), ('R', -1)):      # grilletes y cadena rota
        a, m = c.punto('ante2.' + l), c.punto('mano.' + l); d = (m - a).normalized(); am = bvh(recorta(c.m1, c.pesos(['ante', 'mano.'], c.m1) > .5)); obs.append(tubo(anillo(am, m - d * .035, d, .004, 40, .12), .013, True, 10, aplana=(1.7, .8), arriba=d))
    g_, _ = c.agarre('R'); obs += cadena([g_ + V((.045, .02, .045)), g_, g_ + V((-.045, -.03, -.025)), g_ + V((-.060, -.045, -.10)), g_ + V((-.055, -.045, -.22))], .0095, .058)
    g_, _ = c.agarre('L'); h = lambda x, z: (lambda q: (q[0] if q[0] else V((x, -.12, z))) + V((0, -.018, 0)))(todo.ray_cast(V((x, -1, z)), V((0, 1, 0)))); obs += cadena([g_ + V((.045, .02, .045)), g_, g_ + V((-.045, -.035, -.05)), g_ + V((-.12, -.06, -.23)), h(.115, 1.36), h(.075, 1.24), h(.060, 1.12), h(.075, 1.0)], .0095, .058)
    co = c.punto('lomo') + V((-.05, -.135, .01)); obs.append(revolucion([(.004, -.016), (.022, -.008), (.024, .010), (.006, .020)], co, (0, -1, 0), 14)); ar = bvh(fa)      # nudo del ceñidor y sus puntas
    for x, L in ((-.02, .42), (.025, .34)):
        ps = [co]
        for i in range(1, 9): z = co.z - L * i / 8; px = co.x + x * i / 5 + .012 * math.sin(i); q = ar.ray_cast(V((px, -1, z)), V((0, 1, 0))); ps.append(V((px, (q[0].y if q[0] else co.y) - .012, z)))
        obs.append(tubo(ps, [.012 + .002 * i for i in range(9)], lados=8, aplana=(1.5, .4), arriba=(1, 0, 0)))
    obs += aguila(V((-.13, -.27, .05)), .98); cara = Mc @ V((0, -.10, 1.525)); return cierra(c, obs, cara, [V((-.13, -.36, .52))])


def patria():
    c = Mujer(2); c.gira('pelvis', cabeceo=1, ladeo=2, mueve=(.012, 0, .035)); c.gira('lomo', cabeceo=-1, ladeo=-2); c.gira('torax', cabeceo=-2); c.gira('pecho', cabeceo=-1); c.gira('cuello', cabeceo=2, giro=-6); c.gira('cabeza', cabeceo=2, giro=-10)
    c.brazo('L', (.375, -.150, 1.005), (.46, .12, 1.10), dedos=(.05, -.80, -.55), eje=(-.95, -.10, .10), clav=(1, 0)); c.dedos('L', {'indice': (18, 26, 14), 'medio': (20, 28, 16), 'anular': (24, 30, 18), 'menique': (28, 32, 18)}, pulgar=(4, 8, 8), abre=4)
    c.brazo('R', (-.235, -.345, 1.275), (-.44, -.02, 1.08), dedos=(.18, -.86, .45), eje=(.30, .35, .85), clav=(3, -8)); c.dedos('R', PUNO, abre=-5); c.cierra_pulgar('R')
    c.pierna('L', (.095, .015, .115), pie=14); c.pierna('R', (-.150, -.070, .125), rodilla=(-.12, -1, .4), pie=22, talon=-10)
    obs = c.aplica(); obs += rasgos_mujer(c); viste(c, obs); t, fa, todo = tunica(c, obs, sem=3); pe = peinado(c, obs); Mc = c.Mcabeza; pt = c.punto('torax')
    # manto: prendido en los hombros, cae por la espalda hasta el piso
    den = bvh(recorta(c.m1, c.wbrazo < .5), t, fa); F = []; prev = np.zeros(121); z0 = c.punto('cuello').z + .005
    for i in range(80):
        v = i / 79; z = z0 + (.055 - z0) * v; ce = V((pt.x * (1 - v), pt.y * (1 - v) + .01, z)); med = rad(float(np.interp(v, [0, .06, .2, .5, 1], [118, 108, 82, 84, 88]))); Rz = []
        for j in range(121): an = (j / 120 * 2 - 1) * med; di = V((math.sin(an), math.cos(an), 0)); h = den.ray_cast(ce + di * .7, -di, .7); Rz.append(.7 - h[3] if h[0] else .05)
        Rz = np.array(Rz)
        for _ in range(12): Rz = np.maximum(Rz, (np.roll(Rz, 1) + np.roll(Rz, -1)) / 2); Rz[0], Rz[-1] = Rz[1], Rz[-2]
        Rz = np.maximum(Rz, prev - .0004); prev = Rz.copy(); f = []
        for j in range(121):
            u = j / 120 * 2 - 1; on = math.sin(u * 15 + 1.2 * math.sin(v * 3 + u * 2)); on = math.copysign(abs(on) ** .7, on); f.append(ce + V((math.sin(u * med), math.cos(u * med), 0)) * (Rz[j] + .016 + min(1, v * 7) * (.030 * v + (.010 + .026 * v) * (on + .3) + .006 * math.sin(u * 37 + v * 3))))
        F.append(f)
    o = rejilla(F, 'manto'); suaviza(o, 2, .5, False); obs.append(grosor(o, .013)); ori = [f[0] for f in F[::3]] + F[-1][3:-3:3] + [f[-1] for f in F[::-3]]; obs.append(tubo(ori, .0095, lados=8))
    ab = bvh(t); cue = [F[1][0]] + [(lambda q: (q[0] if q[0] else V((x, -.1, z))) + V((0, -.016, 0)))(ab.ray_cast(V((x + pt.x, -1, z)), V((0, 1, 0)))) for x, z in ((-.095, pt.z + .185), (-.05, pt.z + .150), (0, pt.z + .137), (.05, pt.z + .150), (.095, pt.z + .185))] + [F[1][-1]]; obs += soga(curva(cue, 30), .008, .04, False)
    for s, p in ((-1, cue[1]), (1, cue[-2])): obs.append(revolucion([(.003, -.010), (.022, -.004), (.020, .006), (.010, .010), (.003, .015)], p, (0, -1, .3), 14))
    # corona mural: aro con almenas
    cen = Mc @ V((0, -.012, 1.634)); up = (Mc.to_3x3() @ V((0, -.22, 1))).normalized(); fr = (Mc.to_3x3() @ V((0, -1, -.22))).normalized(); la = up.cross(fr); obs.append(revolucion([(.070, -.018), (.088, -.018), (.090, -.006), (.084, .0), (.086, .046), (.092, .050), (.092, .058), (.070, .058), (.068, .0)], cen, up, 40, aplana=(1.12, .98), frente=fr))
    for k in range(9): a = 2 * math.pi * k / 9; q = marco_(la, fr, up); obs.append(caja((.030, .022, .030), cen + fr * math.cos(a) * .092 + la * math.sin(a) * .080 + up * .068, (q @ M.Rotation(-a, 3, 'Z')).to_quaternion(), .003))
    # escudo apoyado en el piso, con rayos y sin emblema
    es = V((.375, -.190, .485)); N = V((.38, -.90, .10)).normalized(); obs.append(revolucion([(.004, -.012), (.20, -.030), (.262, -.045), (.278, -.040), (.278, -.026), (.250, -.012), (.232, .004), (.215, -.004), (.07, .026), (.060, .040), (.03, .055), (.004, .060)], V((0, 0, 0)), (0, 0, 1), 56)); e = obs[-1]; T = N.to_track_quat('Z', 'Y').to_matrix().to_4x4(); extra = [e]
    for k in range(16): a = 2 * math.pi * k / 16; d = V((math.cos(a), math.sin(a), 0)); extra.append(tubo([d * .075 + V((0, 0, .022)), d * .14 + V((0, 0, .016)), d * (.205 if k % 2 else .175) + V((0, 0, .002))], [.012, .009, .002], lados=6))
    for x in extra: x.data.transform(M.Translation(es) @ T @ M.Diagonal((.86, 1.62, 1, 1)))
    ga, ej = c.agarre('R'); obs += extra + laurel([ga - ej * .13 + V((0, .02, 0)), ga, ga + ej * .14, ga + ej * .27 + V((-.02, -.03, 0)), ga + ej * .38 + V((-.06, -.07, 0))], .015, 17)
    return cierra(c, obs, Mc @ V((0, -.10, 1.525)), [cen])


def marco_(x, y, z): return M((x, y, z)).transposed()


if __name__ == '__main__':
    que, sal = sys.argv[-2:]; bpy.ops.wm.read_factory_settings(use_empty=True); guarda((r := globals()[que]())[0], que, sal, *r[1:])
