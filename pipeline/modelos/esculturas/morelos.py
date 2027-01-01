"""Morelos a caballo:  blender -b -P morelos.py -- ecuestre <carpeta>
Como el monumento de 1913: caballo al paso con la mano izquierda en el aire, jinete de levita con paliacate y el brazo derecho tendido con la palma arriba.
Medidas de cuerpo natural; s = hacia adelante (-Y). Las alegorías están en alegorias.py y los tableros en relieves.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
from figuras import rasgos, manga
from ropa import Pelo


def casco_caballo(p, d, alto=.082, r=.052):
    """Casco: p = centro de la corona, d = (adelante, arriba) en el plano del paso"""
    a = V((0, -d[0], d[1])).normalized(); f = V((1, 0, 0)).cross(a) * -1; f = f if f.y < 0 else -f; F = []
    for z, k, av in ((.012, .80, 0), (0, .98, 0), (-.004, 1.0, .001), (-.03, 1.09, .010), (-.06, 1.18, .019), (-.078, 1.24, .024), (-.082, 1.20, .024), (-.082, .3, .02)):
        F.append([V(p) + a * z * (alto / .082) + f * (av * 1.0 + r * k * 1.10 * math.cos(t) * (1 if math.cos(t) > 0 else .82)) + V((1, 0, 0)) * r * k * math.sin(t) for t in (i / 28 * 2 * math.pi for i in range(29))])
    o = rejilla(F, 'casco'); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o


def caballo():
    """Malla lisa del animal en pelo, sin crin ni cola"""
    c = Campo((-.46, -1.42, -.02), (.46, 1.0, 1.82), .0085); P = lambda s, z, x=0: (x, -s, z)
    c.tronco([(.86, 1.03, .84, .10, .5, 2.), (.79, 1.13, .75, .185, .5, 2.1), (.64, 1.215, .68, .245, .5, 2.2), (.44, 1.262, .66, .275, .5, 2.2), (.20, 1.262, .655, .285, .48, 2.2), (-.05, 1.25, .625, .305, .45, 2.2), (-.28, 1.305, .63, .292, .43, 2.1), (-.46, 1.395, .655, .250, .40, 1.9), (-.62, 1.36, .69, .225, .42, 1.9), (-.76, 1.24, .75, .19, .45, 2.), (-.85, 1.08, .85, .12, .5, 2.)], .02)
    H = lambda q, k=.03, **m: c.hueso([(x, -s, z, r) for s, z, x, r in q], k, **m)
    H([(.50, 1.10, 0, .29), (.63, 1.25, 0, .245), (.74, 1.375, 0, .200), (.835, 1.455, 0, .150), (.915, 1.490, 0, .112), (.955, 1.485, 0, .088)], .06, plano=1.75)      # cuello arqueado
    H([(.955, 1.490, 0, .088), (.975, 1.40, 0, .096), (.990, 1.29, 0, .078), (.995, 1.18, 0, .060), (.985, 1.105, 0, .055)], .03, plano=1.08); H([(.90, 1.31, 0, .058), (.93, 1.20, 0, .043), (.950, 1.10, 0, .036)], .03)      # cráneo, quijada y belfo
    for s in (1, -1):
        c.bola(P(.905, 1.365, s * .052), (.042, .088, .105), (12, 0, 0), .03); c.bola(P(.990, 1.425, s * .070), (.030, .040, .024), None, .02); H([(1.0, 1.37, s * .076, .013), (1.015, 1.27, s * .056, .009)], .018)      # carrillo, ceja y cresta de la cara
        H([(1.012, 1.135, s * .030, .024), (1.018, 1.100, s * .034, .021)], .015); H([(.985, 1.080, s * .016, .030), (.955, 1.070, s * .014, .024)], .015)      # ollares y belfos
        c.bola(P(1.034, 1.108, s * .046), (.012, .010, .019), (18, 0, s * 25), .008, True); H([(1.012, 1.090, s * .055, .0045), (.955, 1.105, s * .058, .0045), (.925, 1.125, s * .048, .003)], .006, quita=True)
        c.bola(P(.988, 1.408, s * .092), (.018, .027, .020), None, .010, True); c.bola(P(.987, 1.408, s * .082), (.0215,) * 3, None, .003); H([(.960, 1.402, s * .094, .005), (.985, 1.427, s * .098, .0065), (1.012, 1.412, s * .087, .005)], .006); H([(.962, 1.397, s * .093, .004), (.986, 1.388, s * .096, .0045), (1.010, 1.404, s * .087, .004)], .006)      # ojo con párpados
        H([(.925, 1.555, s * .044, .024), (.940, 1.610, s * .054, .030), (.965, 1.665, s * .060, .021), (.985, 1.712, s * .058, .006)], .012); H([(.965, 1.590, s * .062, .010), (.985, 1.635, s * .068, .019), (1.0, 1.680, s * .066, .008)], .008, quita=True)      # orejas
        # hombro, brazo y pecho
        c.bola(P(.52, 1.05, s * .195), (.075, .135, .270), (-24, 0, 0), .05); c.bola(P(.40, .93, s * .215), (.070, .150, .120), (25, 0, 0), .04); c.bola(P(.735, .955, s * .150), (.085, .085, .120), None, .06); c.bola(P(.780, .895, s * .085), (.085, .065, .140), (-14, 0, 0), .07)
        H([(.885, 1.27, s * .100, .012), (.83, 1.13, s * .135, .010)], .05, quita=True)      # canal de la yugular
        c.bola(P(-.27, 1.06, s * .325), (.055, .100, .105), None, .05, True)      # ijar
        # anca y muslo
        c.bola(P(-.50, 1.06, s * .150), (.140, .270, .185), (-8, 0, 0), .05); c.bola(P(-.32, 1.15, s * .215), (.055, .085, .05), None, .05)
        a = .06 if s < 0 else -.05; c.bola(P(-.46 + a, .86, s * .175), (.100, .215, .235), (-20 if s < 0 else 5, 0, 0), .05); H([(-.79, 1.02, s * .115, .075), (-.70 + a, .84, s * .155, .082), (-.58 + a * 1.4, .68, s * .17, .062)], .05)
    # remos: derecho = -X. La mano izquierda va en el aire y la pata izquierda se queda atrás
    H([(.56, .80, -.175, .105), (.69, .63, -.165, .076), (.80, .49, -.155, .053), (.835, .435, -.155, .053), (.855, .385, -.155, .043), (.885, .31, -.152, .034), (.935, .185, -.150, .033), (.962, .125, -.150, .043), (.995, .085, -.150, .036)], .022); H([(.838, .40, -.155, .030), (.865, .30, -.152, .017), (.915, .18, -.150, .018), (.935, .12, -.15, .024)], .012); c.bola(P(.60, .72, -.215), (.045, .06, .12), (-38, 0, 0), .03)
    H([(.58, .82, .175, .105), (.80, .735, .168, .080), (1.0, .690, .160, .055), (1.085, .680, .160, .054), (1.118, .640, .160, .044), (1.140, .575, .158, .034), (1.180, .450, .155, .033), (1.198, .385, .155, .043), (1.190, .335, .155, .036)], .022); H([(1.085, .635, .16, .028), (1.115, .55, .158, .017), (1.152, .44, .155, .018), (1.165, .375, .155, .024)], .012); c.bola(P(.70, .735, .215), (.045, .13, .06), (-20, 0, 0), .03)
    H([(-.27, .80, -.185, .118), (-.31, .66, -.183, .100), (-.38, .52, -.175, .074), (-.435, .41, -.168, .052), (-.445, .345, -.165, .055), (-.405, .295, -.162, .046), (-.30, .235, -.158, .037), (-.13, .160, -.152, .036), (-.055, .125, -.150, .044), (-.015, .085, -.150, .037)], .022); H([(-.49, .60, -.175, .035), (-.515, .47, -.168, .021), (-.510, .385, -.165, .029), (-.45, .295, -.162, .024), (-.29, .205, -.157, .018), (-.12, .13, -.152, .020), (-.075, .10, -.15, .023)], .014)
    H([(-.37, .79, .185, .118), (-.46, .65, .183, .098), (-.60, .52, .175, .072), (-.70, .415, .168, .052), (-.725, .350, .165, .055), (-.705, .295, .162, .046), (-.665, .225, .158, .037), (-.605, .150, .152, .035), (-.575, .115, .150, .043), (-.535, .080, .150, .037)], .022); H([(-.68, .62, .175, .035), (-.765, .48, .168, .021), (-.785, .390, .165, .029), (-.750, .300, .162, .024), (-.690, .20, .157, .018), (-.63, .125, .152, .020), (-.605, .10, .15, .022)], .014)
    c.bola(P(-.30, .84, -.185), (.095, .15, .19), (-18, 0, 0), .06); c.bola(P(-.40, .83, .185), (.095, .15, .19), (-10, 0, 0), .06); return c.malla('caballo', 3)


def cae(p, di, L, ar, n):
    """Hilo de tela que sale hacia di y baja lo más que puede sin atravesar lo que tiene debajo"""
    out = [p.copy()]; st = L / n
    for i in range(n):
        for e in range(-90, 41, 8):
            if e < -90 + 14 * max(0, 5 - i): continue      # el vuelo del talle
            q = p + (di * math.cos(rad(e)) + V((0, 0, math.sin(rad(e))))) * st; h = ar.find_nearest(q)
            if h[0] is None or ((q - h[0]).dot(h[1]) > 0 and h[3] > .014) or h[3] > .09: break
        p = q; out.append(p.copy())
    return out


def ecuestre():
    cab = caballo(); obs = [cab]; ar = bvh(cab); S = lambda s, z, x=0: V((x, -s, z)); R = random.Random(1913)
    for p, d in ((S(1.005, .078, -.150), (-.30, 1)), (S(1.180, .318, .155), (.10, 1)), (S(-.002, .078, -.150), (-.28, 1)), (S(-.522, .078, .150), (-.28, 1))): obs.append(casco_caballo(p, d))
    # ---- crin: mechones que nacen en la cresta y caen al lado izquierdo; del otro lado, solo el filo
    eje = curva([S(.46, 1.17), S(.60, 1.26), S(.72, 1.37), S(.82, 1.45), S(.91, 1.49), S(.955, 1.50)], 60)
    def cuello(t, f, off):      # punto de la piel: t a lo largo, f grados desde la cresta
        i = t * 58; k = min(58, int(i)); C = eje[k].lerp(eje[k + 1], i - k); T = (eje[k + 1] - eje[k]).normalized(); U = V((1, 0, 0)).cross(T); U = U if U.z > 0 else -U; d = U * math.cos(rad(f)) + V((1, 0, 0)) * math.sin(rad(f)); h = ar.ray_cast(C + d * .6, -d, .6); return (h[0] if h[0] else C + d * .2) + d * off
    for capa, (n, fin, r, off) in enumerate(((34, 112, .017, .010), (30, 92, .014, .021), (40, 60, .011, .028))):
        for i in range(n):
            t = .02 + .96 * (i + R.uniform(-.3, .3)) / n; t = min(.985, max(.0, t)); f1 = fin * R.uniform(.82, 1.12) * (1 - .25 * t); w = R.uniform(-.05, .05); ps = [cuello(min(.99, max(0, t - .10 * u * u - w * math.sin(u * 3))), -14 + (f1 + 14) * u, off * (1 - .5 * u) + .006 * math.sin(u * 7 + i)) for u in np.linspace(0, 1, 11)]; obs.append(tubo(ps, [r * (.55 + .75 * math.sin(min(1, u * 1.6 + .15) * math.pi / 2)) * (1 - .82 * u ** 3) for u in np.linspace(0, 1, 11)], lados=7, aplana=(.7, 1.3), arriba=(0, 0, 1)))
    for i in range(9): x = (i - 4) * .010; obs.append(tubo([S(.945, 1.575, x * .6), S(1.005, 1.585, x), S(1.062, 1.535, x * 1.4 + .004), S(1.085, 1.47, x * 1.5 + .008 * math.sin(i)), S(1.086, 1.40 + .02 * math.sin(i * 2), x * 1.1)], [.010, .014, .013, .011, .003], lados=7))      # copete
    # ---- cola: arranca alta, arquea y cae torciéndose
    cola = curva([S(-.80, 1.09), S(-.92, 1.135), S(-1.05, 1.09), S(-1.13, .95), S(-1.135, .78), S(-1.08, .62), S(-1.06, .50), S(-1.12, .37)], 40)
    for i in range(46):
        a = i * 2.4; q = math.sqrt((i + .5) / 46); fa = R.uniform(0, 6); L = R.uniform(.80, 1.) if q > .5 else 1; ps = []
        for j in range(16): t = j / 15 * L; k = min(38, int(t * 39)); C = cola[k].lerp(cola[k + 1], t * 39 - k); T = (cola[k + 1] - cola[k]).normalized(); u = V((1, 0, 0)); w = T.cross(u); g = .024 + .066 * math.sin(min(1, t * 1.35) * math.pi) ** .8 + .012 * (t > .6); an = a + t * 1.7; ps.append(C + (u * math.cos(an) * .80 + w * math.sin(an)) * g * q + (u * math.sin(t * 9 + fa) + w * math.cos(t * 8 + fa)) * .008 * t)
        obs.append(tubo(ps, [.0165 * (.75 + .5 * math.sin(u * 2.6)) * (1 - .85 * u ** 5) for u in np.linspace(0, 1, 16)], lados=7))
    obs.append(tubo(cola[:30], [.034 + .030 * math.sin(i / 29 * math.pi) for i in range(30)], lados=10))
    # ---- mantilla con orilla, montura y correaje
    F = []; ns, nf = 48, 72
    for i in range(ns + 1):
        s = -.50 + .90 * i / ns; fm = float(np.interp(s, [-.50, -.44, -.1, .3, .40], [104, 106, 92, 88, 74])); C = S(s, 1.0); f = []
        for j in range(nf + 1): a = rad((j / nf * 2 - 1) * fm); d = V((math.sin(a), 0, math.cos(a))); h = ar.ray_cast(C + d * .7, -d, .7); f.append((h[0] if h[0] else C + d * .3) + d * (.016 + .005 * abs(math.sin(a * 5 + s * 9)) * min(1, abs(a))))
        F.append(f)
    F = [list(x) for x in F]
    for _ in range(6):
        for i in range(1, ns):
            for j in range(1, nf): F[i][j] = (F[i][j] * 2 + F[i - 1][j] + F[i + 1][j] + F[i][j - 1] + F[i][j + 1]) / 6
    man = rejilla(F, 'mantilla'); obs.append(grosor(man, .014)); orla = [f[0] for f in F] + F[-1][1:] + [f[-1] for f in F[::-1]][1:] + F[0][::-1][1:-1]; obs.append(tubo(orla[::2], .0085, True, 7)); inn = [F[i][3] for i in range(3, ns - 2)] + F[ns - 3][4:nf - 3] + [F[i][nf - 3] for i in range(ns - 3, 2, -1)] + F[3][nf - 4:3:-1]; obs.append(tubo([p + (p - S(-p.y, 1.0)).normalized() * .003 for p in inn[::2]], .0055, True, 6))
    m2 = bvh(man, cab); c2 = Campo((-.40, -.55, .9), (.40, .40, 1.6), .008); c2.hueso([(0, .22, 1.330, .055), (0, .05, 1.305, .050), (0, -.18, 1.320, .050), (0, -.27, 1.375, .040)], .04, plano=.45); c2.hueso([(-.13, .235, 1.33, .028), (0, .270, 1.415, .030), (.13, .235, 1.33, .028)], .03); c2.hueso([(-.07, -.27, 1.36, .025), (0, -.30, 1.445, .028), (.07, -.27, 1.36, .025)], .03)
    for s in (1, -1): c2.bola((s * .27, -.12, 1.13), (.026, .15, .17), (0, s * -8, 0), .03)      # faldones
    obs.append(c2.malla('silla', 2)); cin = lambda C, N, r=.014, off=.004, ap=(1.9, .6), a=ar, RR=.7: obs.append(tubo(anillo(a, C, N, off, 72, RR), r, True, 8, aplana=ap, arriba=N))
    cin(S(.24, .95), (0, 1, 0), .020, .004); cin(S(.56, 1.02), V((0, -.80, .55)), .015, .003, a=ar)      # cincha y pretal
    for s in (1, -1):      # pistoleras del arzón
        c3 = [S(.33, 1.335, s * .245), S(.40, 1.26, s * .285), S(.49, 1.16, s * .300), S(.585, 1.055, s * .285)]; obs += [tubo(c3, [.046, .050, .038, .026], lados=12), tubo([c3[0].lerp(c3[1], t) for t in (.2, .75)], [.056, .058], lados=12), revolucion([(.004, -.012), (.030, -.008), (.032, .008), (.012, .016)], c3[3], c3[3] - c3[2], 12)]
    # ---- cabezada, bocado y riendas
    
    def hc(s, z, N, r=.0075, off=.003, RR=.30, atras=.885):      # sin la vuelta por el cuello
        A = anillo(ar, S(s, z), V(N), off, 72, RR); k = max(range(72), key=lambda i: A[i].y); A = [q for q in A[k:] + A[:k] if -q.y > atras]; obs.append(tubo(A, r, lados=8, aplana=(1.7, .6), arriba=V(N)))
    hc(.955, 1.215, (0, .06, 1)); hc(.945, 1.455, (0, .62, .78), .0075, .003, .34); hc(.965, 1.475, (0, -.42, .90), .0065, .004, .30)
    I = V((.062, -.235, 1.605))      # mano de la rienda
    for s in (1, -1):
        def pega(sv, z, off=.006): h = ar.ray_cast(S(sv, z, s * .5), V((-s, 0, 0)), .5); return (h[0] if h[0] else S(sv, z, s * .06)) + V((s * off, 0, 0))
        obs.append(tubo(curva([pega(.935, 1.50), pega(.935, 1.42), pega(.940, 1.32), pega(.950, 1.22), pega(.955, 1.125, .010)], 16), .0068, lados=7, aplana=(1.0, 1.0))); b = pega(.955, 1.112, .014)
        obs += [tubo([b + V((0, .022 * math.cos(a), .022 * math.sin(a))) for a in (i / 14 * 2 * math.pi for i in range(14))], .0052, True, 6), tubo([b + V((0, 0, .045)), b, b + V((0, .012, -.055)), b + V((0, .030, -.085))], [.005, .006, .005, .005], lados=6), revolucion([(.002, -.004), (.017, 0), (.012, .006), (.002, .010)], pega(.948, 1.465, .004), (s, 0, 0), 12)]
        g = [b + V((0, .032, -.085))] + [cuello(t, s * f, .014) for t, f in ((.50, 84), (.32, 50))] + [I + V((s * .012, -.05, .02)), I]; g = curva(g, 40)
        for q in g:
            h = ar.ray_cast(V((s * .5, q.y, q.z)), V((-s, 0, 0)), .5)
            if h[0] and h[0].x * s + .008 > q.x * s: q.x = h[0].x + s * .008
        obs.append(tubo(g, .0068, lados=7, aplana=(1.2, .7)))
    # ---- jinete
    c = Cuerpo(2); c.gira('pelvis', cabeceo=-4, mueve=(0, -.045, .475)); c.gira('lomo', cabeceo=-2); c.gira('torax', cabeceo=1, giro=-3); c.gira('pecho', cabeceo=1, giro=-4); c.gira('cuello', cabeceo=2, giro=-4); c.gira('cabeza', cabeceo=-1, giro=-8)
    c.brazo('R', (-.605, -.185, 1.705), (-.42, .10, 1.62), dedos=(-.90, -.34, .06), eje=(-.18, .80, .42), clav=(3, -6)); c.dedos('R', {'indice': (4, 12, 8), 'medio': (12, 18, 12), 'anular': (18, 24, 14), 'menique': (20, 26, 16)}, pulgar=(-6, 6, 8), abre=6)
    c.brazo('L', (.125, -.205, 1.615), (.36, .08, 1.56), dedos=(-.80, -.48, -.18), eje=(-.10, -.10, .98), clav=(1, -6)); c.dedos('L', {k: v for k, v in zip(('indice', 'medio', 'anular', 'menique'), ((58, 78, 46), (62, 80, 48), (66, 82, 50), (70, 84, 50)))}, abre=-4); c.cierra_pulgar('L')
    for l, s in (('L', 1), ('R', -1)): c.pierna(l, (s * .365, -.215, .800), rodilla=(s * .42, -1, .32), pie=12, talon=-10)
    o2 = c.aplica(); me = o2[0].data; r = c.reposo_co; nor = [v.normal.copy() for v in me.vertices]
    for i in np.nonzero(r[:, 2] > 1.42)[0]:      # hombre macizo, de cara llena
        v = me.vertices[int(i)]; no = nor[int(i)]; x, y, z = r[i]; g = lambda cx, cy, cz, s: math.exp(-(((abs(x) - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / s ** 2)); v.co += no * (.0100 * g(.045, -.085, 1.500, .032) + .0085 * g(.0, -.080, 1.475, .036) + .0012 * g(.012, -.14, 1.545, .013) + .0035 * g(.030, -.120, 1.590, .012))
    o2 += rasgos(c); c.r1, c.m1 = c.nivel(1); viste(c, o2); r1 = c.r1; Mc = c.Mcabeza; tb = c.torso
    # calzón, botas de montar y espuela
    wb = c.wbrazo < .3; q = (r1[:, 2] > .44) & (r1[:, 2] < 1.03) & wb & (np.abs(r1[:, 0]) < .26); p = recorta(c.m1, q, 'calzon'); suaviza(p, 10, .5); infla(p, .012); pliega(p, (.2, .5, 1), .009, 11, 3, None, 3, .03); o2.append(grosor(p, .012))
    for l, s in (('L', 1), ('R', -1)):
        t, k, pu = c.punto('pie.' + l), c.punto('pierna.' + l), c.punto('punta.' + l); d = (k - t).normalized(); q = (r1[:, 2] < .455) & (r1[:, 0] * s > 0) & wb; b = recorta(c.m1, q & (r1[:, 2] > .05), 'cana'); suaviza(b, 14, .5); infla(b, lambda z: .014 + .010 * max(0, 1 - (z - k).length / .12)); pliega(b, lambda z: ((z - t).cross(d).length * 0 + math.atan2(z.x - t.x, z.y - t.y) * .05, (z - t).dot(d)), .009, 17, 5, lambda z: max(0, 1 - abs((z - t).dot(d) - .07) / .08), 5 + s, .01); o2.append(grosor(b, .014))
        bm = bmesh.new(); [bm.verts.new(c.co1[i]) for i in np.nonzero((r1[:, 2] < .10) & (r1[:, 0] * s > 0))[0]]; bmesh.ops.convex_hull(bm, input=bm.verts[:]); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); me = bpy.data.meshes.new('pie'); bm.to_mesh(me); bm.free(); z = remalla(malla_ob('pie', me), .006, 5); infla(z, .010); o2.append(z)
        ab = bvh(b, z); o2.append(tubo(anillo(ab, t + d * .345, d, .004, 48, .3), .012, True, 9, aplana=(1.9, .8), arriba=d)); fw = V((pu.x - t.x, pu.y - t.y, pu.z - t.z)).normalized(); ta = t - fw * .065 - d * .035; o2.append(tubo([ta, ta - d * .030], [.034, .030], lados=12))      # tacón
        o2 += [tubo(anillo(ab, t - d * .010, d + fw * .35, .004, 40, .25), .0055, True, 6), tubo([t - fw * .075, t - fw * .135 + d * .012], [.007, .005], lados=6), revolucion([(.003, -.004), (.022, 0), (.003, .004)], t - fw * .145 + d * .014, (1, 0, 0), 10)]
        es = t.lerp(pu, .72) - d * .052; o2 += [tubo([es + V((s * .055 * math.cos(a), 0, 0)) + V((0, 0, 1)) * (.145 * max(0, math.sin(a)) if math.sin(a) > 0 else 0) + fw * 0 for a in np.linspace(0, math.pi, 13)], .0085, lados=8), tubo([es - V((s * .055, 0, 0)), es + V((s * .055, 0, 0))], .012, lados=8, aplana=(.7, 2.2), arriba=(0, 0, 1))]; hz = es + V((0, 0, .145)); o2.append(tubo([hz, V((s * .335, -.10, 1.03)), V((s * .30, -.05, 1.20))], .012, lados=8, aplana=(1.8, .5), arriba=(0, 1, 0)))      # estribo y su ación
    # chaleco, camisa y corbatón
    q = (r1[:, 2] > .97) & (r1[:, 2] < 1.40) & (np.abs(r1[:, 0]) < .13) & (r1[:, 1] < .02) & wb; ch = recorta(c.m1, q, 'chaleco'); suaviza(ch, 18, .5); infla(ch, lambda z: .014 + .014 * max(0, 1 - (z - c.punto('lomo', .3)).length / .20)); o2.append(grosor(ch, .012)); ac = bvh(ch); zt = c.punto('torax').z; xt = c.punto('torax').x
    for z in np.arange(zt - .16, zt + .12, .045):
        h = ac.ray_cast(V((xt, -1, z)), V((0, 1, 0)))
        if h[0]: o2.append(revolucion([(.004, -.004), (.0095, 0), (.0075, .005), (.003, .007)], h[0], h[1], 10))
    nc = c.punto('cuello', .15); Nc = c.P['cuello'].to_quaternion() @ V((0, 1, 0)); tb2 = bvh(recorta(c.m1, c.wbrazo < .5)); o2 += [tubo(anillo(tb2, nc + Nc * dz, Nc, .008, 48, .3), rr, True, 9, aplana=(1.6, .8), arriba=(0, 0, 1)) for dz, rr in ((.000, .014), (.024, .014), (.045, .010))]; fr = nc + V((0, -.085, -.01)); o2 += [revolucion([(.003, -.018), (.022, -.010), (.024, .006), (.005, .018)], fr, (0, -1, .1), 12), *[tubo([fr, fr + V((x * .5, -.014, -.045)), fr + V((x, -.006, -.105))], [.013, .022, .014], lados=9, aplana=(.5, 1.3), arriba=(0, -1, 0)) for x in (-.020, .022)]]
    # levita: talle abierto al frente, solapas, cuello alto, mangas con vuelta y faldones que caen sobre la montura
    ab_ = np.clip((r1[:, 2] - 1.03) * .24, .020, .072); q = (r1[:, 2] > .985) & (r1[:, 2] < 1.402 + .22 * np.abs(r1[:, 0])) & (c.wbrazo < .6) & ~((np.abs(r1[:, 0]) < ab_) & (r1[:, 1] < -.02)); tor = recorta(c.m1, q, 'levita'); suaviza(tor, 20, .5); infla(tor, .026); pliega(tor, (.4, 0, 1), .010, 9, 2.6, lambda q: min(1, max(0, .5 + q.x * 8)), 8); pliega(tor, (-.4, 0, 1), .010, 9, 2.6, lambda q: min(1, max(0, .5 - q.x * 8)), 9); o2.append(grosor(tor, .014)); at = bvh(tor); o2 += [tubo(l[::2], .013, True, 8) for l in bordes(tor) if abs(sum(q.x for q in l) / len(l) - c.punto('torax').x) > .10]
    for s in (1, -1):
        ps = []
        for z, x in ((1.392, .062), (1.355, .078), (1.30, .080), (1.22, .058), (1.13, .036), (1.05, .026), (.99, .024)): i = np.argmin(np.hypot(r1[:, 0] - s * x, r1[:, 2] - z) + (r1[:, 1] > (.03 if z > 1.33 else -.02)) * 9 + (r1[:, 1] < (-.115 if z > 1.33 else -9)) * 9); ps.append(V(c.co1[i]) + V((0, -.030, 0)))
        ps = curva(ps, 26); w = [.008 + .024 * math.sin(min(1, i / 16) * math.pi) ** .8 if i < 15 else .0085 for i in range(26)]; o2.append(tubo(ps, w, lados=12, aplana=(.36, 1.0), arriba=(0, -1, 0)))
        for z in np.arange(zt - .13, zt + .06, .055):      # botonadura
            h = at.ray_cast(V((xt + s * .060, -1, z)), V((0, 1, 0)))
            if h[0]: o2.append(revolucion([(.004, -.004), (.0095, 0), (.0075, .005), (.003, .007)], h[0] + V((0, -.002, 0)), h[1], 10))
    o2 += [tubo([x + V((0, .004, 0)) for x in anillo(tb2, nc + V((0, .006, .008)), Nc * .6 + V((0, 0, .5)), .020, 48, .3)][6:43], .015, lados=10, aplana=(2.6, .6), arriba=(0, 0, 1))]
    for l in 'LR':
        mg = manga(c, l, .021, -.05, .95, crece=.075, campana=.006, sem=5); o2.append(grosor(mg, .010)); am = bvh(mg, c.choque); u = c.punto('mano.' + l); a = c.punto('ante1.' + l); d = (u - a).normalized(); o2 += [tubo(anillo(am, a.lerp(u, .80), d, .006, 40, .15), .017, True, 10, aplana=(2.4, .6), arriba=d), tubo(anillo(am, a.lerp(u, .955), d, .001, 40, .12), .007, True, 8, aplana=(1.6, .8), arriba=d)]
    lo = c.punto('lomo', .05); W = anillo(at, lo + V((0, 0, .005)), (0, 0, 1), .002, 72, .5); sost = bvh(cab, man, c.m1, *[o for o in obs + o2 if o.name.startswith(('silla', 'calzon', 'cana'))]); F = []; n = 96
    for j in range(n + 1): a = rad(24 + 312 * j / n); k = a / 2 / math.pi * 72; p0 = W[int(k) % 72].lerp(W[(int(k) + 1) % 72], k % 1); di = V((p0.x - lo.x, p0.y - lo.y, 0)).normalized(); F.append(cae(p0, di, .50 + .17 * max(0, di.y) ** 2, sost, 34))
    F = [[F[j][i] for j in range(n + 1)] for i in range(35)]
    for _ in range(7): F = [F[0]] + [[(F[i][j] * 2 + F[i][max(0, j - 1)] + F[i][min(n, j + 1)] + F[i - 1][j] + F[min(34, i + 1)][j]) / 6 for j in range(n + 1)] for i in range(1, 35)]
    fal = rejilla(F, 'faldon'); infla(fal, lambda q: 0); ce_ = V((lo.x, lo.y, 1.1)); vz = [v.normal.copy() * (1 if v.normal.dot(v.co - ce_) > 0 else -1) for v in fal.data.vertices]
    for q, no in zip(fal.data.vertices, vz): i, j = divmod(q.index, n + 1); v = i / 34; q.co += no * (.010 + v ** .8 * (.017 * math.sin(j / n * 2 * math.pi * 7.5 + 1.2 * math.sin(v * 3 + j * .05)) + .008 * math.sin(j / n * 2 * math.pi * 17 + v * 3)))
    o2.append(grosor(fal, .013)); o2 += [tubo(l[::2], .0062, True, 7) for l in bordes(fal)[:1]]; o2.append(tubo([x + V((0, 0, .004)) for x in W], .008, True, 8, aplana=(1.4, .8), arriba=(0, 0, 1)))
    # paliacate ceñido con su nudo y puntas atrás, pelo a los lados
    r = c.reposo_co; plano = lambda y: 1.628 - (y + .13) * .36; q = (r[:, 2] > np.array([plano(y) for y in r[:, 1]])) & (r[:, 2] > 1.5); t = recorta(c.posada, q, 'paliacate'); suaviza(t, 12, .5); I_ = Mc.inverted(); infla(t, .013); pliega(t, lambda z: ((I_ @ z).y + .3 * (I_ @ z).x, (I_ @ z).z - .5 * abs((I_ @ z).x)), .007, 18, 4, None, 6, .008); o2.append(grosor(t, .015)); bt = bvh(t)
    pts = [];
    for i in range(48): a = 2 * math.pi * i / 48; x, y = math.sin(a), -math.cos(a); C = V((0, -.035, 1.635 - (y * .10 + .10) * .36)); di = V((x, y, 0)); h = bt.ray_cast(Mc @ (C + di * .4), (Mc.to_3x3() @ -di), .4); pts.append((h[0] if h[0] else Mc @ (C + di * .1)) + Mc.to_3x3() @ di * .003)
    o2.append(tubo(pts, [.0095 * (1 + .2 * noise.noise(q * 30)) for q in pts], True, 8, aplana=(1.9, .7), arriba=Mc.to_quaternion() @ V((0, 0, 1)))); nu = pts[24] + V((0, .012, 0)); o2 += [revolucion([(.004, -.020), (.017, -.012), (.019, .006), (.005, .018)], nu, (1, .2, .2), 12)] + [tubo(curva([nu, nu + V((x * .4, .035, -.015)), nu + V((x, .050, -.075)), nu + V((x * 1.5, .040, -.150))], 10), [.008, .013, .018, .021, .022, .021, .019, .016, .012, .004], lados=8, aplana=(.45, 1.5), arriba=(0, 1, 0)) for x in (-.03, .035)]
    pe = Pelo(c, 7); [pe.mechon(a, 74, 101 if a < 112 or a > 248 else 113, cuelga=.03, r=.0125, off=.003, riza=8, fin=.3) for a in np.arange(84, 277, 6)]; o2 += pe.obs
    # sable envainado al costado izquierdo, colgado de su tahalí
    va = curva([V((.330, -.07, 1.27)), V((.385, .02, 1.06)), V((.400, .11, .84)), V((.385, .21, .62)), V((.350, .32, .42))], 20); obs += [tubo(va, [.021 - .006 * i / 19 for i in range(20)], lados=10, aplana=(.65, 1.2), arriba=(1, 0, 0)), tubo([va[0], va[0] + (va[0] - va[2]).normalized() * .13], [.0125, .0145], lados=10), tubo([va[0] + V((0, .045, 0)), va[0], va[0] + V((0, -.05, .01))], .008, lados=7), tubo(curva([va[0] + V((0, -.05, .01)), va[0] + V((.03, -.07, .08)), va[0] + (va[0] - va[2]).normalized() * .13], 10), .006, lados=7), revolucion([(.004, -.012), (.020, -.006), (.020, .008), (.004, .014)], va[0] + (va[0] - va[2]).normalized() * .14, va[0] - va[2], 12)]
    obs += [tubo(anillo(bvh(va and obs[-5]), va[k], va[k + 1] - va[k], .003, 20, .1), .005, True, 6) for k in (3, 9)]
    a = une([o for o in obs + o2 if len(o.data.vertices) > 2], .0056, 1); cara = Mc @ V((0, -.11, 1.55)); barro(a, .6, cara); return a, cara, [c.agarre(l)[0] for l in 'LR'], [S(.97, 1.40), S(.99, 1.15), S(.95, 1.52)]


if __name__ == '__main__':
    que, sal = sys.argv[-2:]; bpy.ops.wm.read_factory_settings(use_empty=True); guarda((r := globals()[que]())[0], que, sal, *r[1:])
