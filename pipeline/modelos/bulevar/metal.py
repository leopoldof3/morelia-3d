"""Piezas de metal, espejo, juegos y mobiliario."""
from comun import *
from piedra import tono, intemperie
from mathutils.geometry import tessellate_polygon
NEGRO = por(srgb('#2b2b2e'), 4.2)      # la franja de hierro ronda el gris medio


def herrumbre(p, n): return por(mezcla(NEGRO, (.22, .115, .07), .55 * paso(.25, .7, noise.fractal(p * 3.1, 1, 2, 3))), 1 + .25 * noise.noise(p * 5))


def una(L):
    """Uña en escudo: u a lo largo (0 = lado ancho, .80 = punta), eje x a lo ancho, y espesor"""
    n = 3 if L else 9; P = []
    for i in range(n + 1):
        u = i / n; P.append((u * .82, .365 * (1 - u ** 2.3) ** .78 * (.90 + .10 * math.sin(min(1, u * 3) * math.pi / 2)) + .012))
    b = bmesh.new(); filas = []
    for lado in (-1, 1):
        for u, w in P: filas.append([b.verts.new((w * k, lado * .017 - .05 * k * k - .02 * math.sin(u * 3), u - (.04 * k * k if u < .01 else 0))) for k in ((-1, 0, 1) if L else (-1, -.55, 0, .55, 1))])
    m = len(P); f = b.faces.new
    for q in range(2):
        for i in range(m - 1):
            for k in range(len(filas[0]) - 1): f((filas[q * m + i][k], filas[q * m + i][k + 1], filas[q * m + i + 1][k + 1], filas[q * m + i + 1][k]))
    for i in range(m - 1):
        for k in (0, -1): f((filas[i][k], filas[i + 1][k], filas[m + i + 1][k], filas[m + i][k]))
    for i in (0, m - 1):
        for k in range(len(filas[0]) - 1): f((filas[i][k], filas[i][k + 1], filas[m + i][k + 1], filas[m + i][k]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); return b


def ancla(N):
    L = N.L; n = 6 if L else 16; C, S = V((0, 1.80, 1.52)), V((0, -2.08, .13)); eje = (S - C).normalized(); col = herrumbre
    pon = lambda b, uv='propia', amp=.006, T=None: N.pon(b if L or not amp else abulta(b, amp, 9, N.r.random() * 9), 'taller', col, T, uv, liso=True)
    k = 3 if L else 26; pon(tubo([S.lerp(C, .10 + .90 * i / k) for i in range(k + 1)], [.098 + .036 * i / k for i in range(k + 1)], n, banda='hierro'))
    # brazos: el de abajo cae hasta el suelo y el de arriba es su reflejo sobre la caña
    bajo = [(1.86, 1.50), (1.915, 1.10), (1.90, .66), (1.80, .24), (1.735, .015)]; ref = lambda p: C + eje * (2 * (p - C).dot(eje)) - (p - C)
    B = curva([(0, y, z) for y, z in bajo], 5 if L else 15); r = [.128 - .056 * (i / (len(B) - 1)) ** 1.1 for i in range(len(B))]; r[-1] = .034; r[-2] = .052
    pico = C - eje * .10
    for f in (lambda p: p, ref):
        q = [pico + (f(B[0]) - pico) * .25, *[f(p) for p in B[1 if L else 1:]]]; pon(tubo(q, [.105, *r[1:]], n, banda='hierro', plano=(1, .86), arriba=(1, 0, 0)))
        # uña por la cara que mira a la caña
        i = len(B) - 1; punta = f(B[i]); t = (f(B[i]) - f(B[int(i * .55)])).normalized(); x = V((1, 0, 0)); y = t.cross(x); dentro = eje - t * eje.dot(t)
        if y.dot(dentro) < 0: y = -y
        R = M((x, y, t)).transposed().to_4x4(); pon(una(L), 'hierro', .003, M.Translation(punta - t * .83 + y * .055) @ R)
    if not L: pon(tubo([C + eje * .34, C + eje * .16, C + eje * .02, pico], [.134, .150, .160, .11], n, banda='hierro'))
    # cabeza de la caña: ojo del cepo y del grillete
    T = M.Translation(S.lerp(C, .045)) @ (-eje).to_track_quat('Z', 'X').to_matrix().to_4x4(); b = caja(.235, .215, .62, 0 if L else .05, True, 2); b.transform(mover(z=-.24)); pon(b, 'hierro', .008, T)
    if not L: pon(tubo([S.lerp(C, t) for t in (.115, .13, .145, .16)], [.105, .126, .126, .10], n, banda='hierro'))
    # cepo: barra atravesada con un extremo doblado
    yc = -1.86; P = [(1.86, yc, .075), (1.80, yc, .075), (1.0, yc, .115), (0, yc, .185), (-1.0, yc, .115), (-1.62, yc, .078), (-1.80, yc + .05, .082), (-1.87, yc + .20, .10), (-1.88, yc + .42, .125)]
    m = 6 if L else 30; q = [V(P[0]), V(P[3]), V(P[5]), V(P[6]), V(P[8])] if L else curva(P, m); rr = [.082 - .012 * abs(p.x) / 1.9 for p in q]
    if not L: rr[0] = .070; rr[1] = .076; rr[-1] = .066; rr[-2] = .070
    pon(tubo(q, rr, 5 if L else 12, banda='hierro', arriba=(0, 0, 1)), amp=.007)
    if not L:
        for s in (-1, 1): pon(torno([(.065, -.05), (.115, -.045), (.125, 0), (.115, .045), (.06, .05)], 14), 'hierro', .004, mover(s * .135, yc, .183) @ giro(90, 'Y'))
        pon(tubo([(.24, yc, .06), (.235, yc + .02, .42)], [.012, .010], 6, banda='hierro'), amp=0)
        # grillete en U
        a = S + V((0, -.02, 0)); pon(tubo(curva([a + V((-.13, .10, .05)), a + V((-.125, -.06, .03)), a + V((-.07, -.20, .015)), a + V((.07, -.20, .015)), a + V((.125, -.06, .03)), a + V((.13, .10, .05))], 14), .036, 8, banda='hierro')); pon(tubo([a + V((-.175, .10, .05)), a + V((.175, .10, .05))], .042, 8, banda='hierro'), amp=.002)
    k = 10 if L else 30; pon(tubo([(-.10 + .345 * math.cos(a), -2.52 + .345 * math.sin(a), .075 + .035 * math.sin(a)) for a in (i * 2 * math.pi / k for i in range(k))], .044, 4 if L else 10, True, 'hierro', arriba=(0, 0, 1)), amp=.004)
    for v in N.bm.verts: v.co.y += .32; v.co.z = max(v.co.z, .0)


def cadena(N, medio=.5, n=6, flecha=.17):
    """Aros grandes unidos por eslabones chicos; extremos en x = ±medio a 0.6 m"""
    L = N.L; f = lambda t: V((medio * t, 0, .6 - flecha * (1 - t * t))); a = 12 if not L else 5; col = por(NEGRO, 1.1)
    ts = np.linspace(-1, 1, 4001); s = np.concatenate([[0], np.cumsum([(f(q) - f(p)).length for p, q in zip(ts[:-1], ts[1:])])]); en = lambda d: f(float(np.interp(d * s[-1], s, ts)))
    paso_ = 1 / n; R = s[-1] * paso_ * .40; rr = s[-1] * paso_ * .20
    for i in range(n):
        c, d = en((i + .5) * paso_), (en((i + .8) * paso_) - en((i + .2) * paso_)).normalized(); gi = 18 * math.sin(i * 2.3)
        w = (M.Rotation(math.radians(gi), 3, d) @ V((0, 0, 1)).cross(d).cross(d)).normalized(); q = [c + (d * math.cos(k) + w * math.sin(k)) * R for k in (j * 2 * math.pi / a for j in range(a))]
        N.pon(tubo(q, R * .13, 5 if not L else 3, True, 'hierro'), 'taller', col, uv='propia', liso=True)
        if L: continue
        if i < n - 1:
            c = en((i + 1) * paso_); d = (en((i + 1.2) * paso_) - en((i + .8) * paso_)).normalized(); h = d.cross(V((0, 0, 1))).normalized(); N.pon(tubo([c + d * math.cos(k) * rr * 1.25 + h * math.sin(k) * rr * .7 for k in (j * 2 * math.pi / 6 for j in range(6))], R * .11, 4, True, 'hierro'), 'taller', col, uv='propia', liso=True)
    for t in (-1, 1): p = f(t); d = (f(t * .9) - p).normalized(); N.pon(tubo([p, p + d * s[-1] * paso_ * .16], R * .12, 4, banda='hierro'), 'taller', col, uv='propia', liso=True)


def cadena_larga(N): cadena(N, 1.35, 15, .34)


def roja(N):
    """Interpretación: planos verticales de placa roja, angostos al pie y abiertos en pico arriba"""
    L = N.L; e = .10
    def rojo(p, n): return por(mezcla(srgb('#b3161a'), srgb('#6d1013'), .5 * paso(.1, .7, noise.fractal(V((p.x * 2, p.y * 2, p.z * .6)), 1, 2, 3)) + .3 * (1 - paso(0, .5, p.z))), 1.15)
    def placa(P, T, g=e):
        b = lamina(P, g)
        if not L: bmesh.ops.bevel(b, geom=b.edges[:], offset=.010, segments=1, affect='EDGES')
        N.pon(b, 'taller', rojo, T, 'pintura')
    for s in (-1, 1):
        m = lambda P: [(x * s, z) for x, z in (P if s > 0 else P[::-1])]
        placa(m([(.34, 0), (.66, 0), (.84, 2.55), (.98, 3.35), (1.72, 4.52), (1.02, 4.10), (.52, 3.10), (.40, 2.2)]), mover(0, .05) @ giro(-14 * s))      # costado con el pico
        placa(m([(.10, 0), (.36, 0), (.50, 2.7), (.86, 4.18), (.30, 3.42), (.16, 2.3)]), mover(0, .36) @ giro(10 * s))      # plano de atrás, medio paso adentro
        placa(m([(.20, 0), (.60, 0), (.50, 1.9), (.24, 2.75)]), mover(s * .42, -.02) @ giro(74 * s), .08)      # nervio que da fondo
    placa([(-.24, .0), (.24, .0), (.30, 2.15), (.0, 2.62), (-.30, 2.15)], mover(0, -.20) @ giro(3, 'X'))
    if not L:
        for z in (.75, 1.5): N.pon(caja(1.0, .07, .10, .01), 'taller', por(srgb('#8d1417'), 1), mover(0, .16, z), 'pintura')
        for x in (-.46, .46): N.pon(caja(.52, .95, .025, .006), 'taller', por(srgb('#7d1316'), 1), mover(x, .1, 0), 'pintura')
        for x in (-.66, -.26, .26, .66):
            for y in (-.28, .48): N.pon(torno([(.022, 0), (.022, .05), (.0001, .05)], 6), 'taller', (.3, .29, .28), mover(x, y, .02), 'cepillado')


def eme(N):
    """La m: asta alta a la izquierda, dos lomos que se hacen chicos a la derecha y vanos de medio punto"""
    L = N.L; D = 1.; X0 = 3.45; k = 5 if L else 18; el = lambda cx, cz, rx, rz, a0, a1, n: [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + rz * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
    # recorrido horario: techo de izquierda a derecha y luego pies y vanos de regreso
    techo = [(0, 0), (0, 5.5), (1.62, 5.5), (1.62, 5.0)] + el(2.55, 3.35, 2.12, 1.78, 104, 14, k) + el(5.62, 2.92, 1.30, 1.20, 140, 0, k)
    pies = [(6.92, 0), (5.92, 0)] + el(5.36, 2.70, .56, .56, 0, 180, k) + [(4.80, 0), (3.42, 0)] + el(2.57, 3.35, .85, .85, 0, 180, k) + [(1.72, 0)]
    P = [(x - X0, z) for x, z in techo + pies]
    b = bmesh.new(); u = b.loops.layers.uv.new('UVMap'); fr = [b.verts.new((x, -D / 2, z)) for x, z in P]; at = [b.verts.new((x, D / 2, z)) for x, z in P]; n = len(P); s = 0
    for i in range(n):
        j = (i + 1) % n; d = math.dist(P[i], P[j])
        if not (P[i][1] == 0 and P[j][1] == 0):
            f = b.faces.new((fr[i], at[i], at[j], fr[j]))
            for l, (a, c) in zip(f.loops, ((s, 0), (s, D), (s + d, D), (s + d, 0))): l[u].uv = (c / 1.6, a / 1.6)
        s += d
    caras = [b.faces.new(fr), b.faces.new(at[::-1])]
    tri = tessellate_polygon([[V((x, z, 0)) for x, z in P]]); datos = []
    for v, f in zip((fr, at), caras):
        datos += [[v[i] for i in t] for t in tri]
    bmesh.ops.delete(b, geom=caras, context='FACES_ONLY')
    for k, t in enumerate(datos):
        f = b.faces.new(t); f.normal_update()
        if (f.normal.y > 0) == (k < len(tri)): f.normal_flip()
        for l in f.loops: l[u].uv = (l.vert.co.x / 1.6, l.vert.co.z / 1.6)
    b.normal_update()
    if not L:
        for eje, w in [(0, x) for x in np.arange(-3, 3.5, .85)] + [(2, z) for z in np.arange(.55, 5.4, .8)]: no = [0, 0, 0]; no[eje] = 1; co = [0, 0, 0]; co[eje] = w; bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=co, plane_no=no)
    def color(p, n): return por(mezcla((1, 1, 1), (.97, .80, .70), .6 * (1 - paso(.4, 2.2, p.z + 1.2 * noise.noise(p * .8)))), 1 - .28 * paso(-.1, .5, noise.noise(p * .9 + V((4, 4, 4)))))
    N.pon(b, 'espejo', color, uv='propia'); neg = por(srgb('#141416'), 1)
    if not L:
        for y in (-D / 2, D / 2):
            for x, z, w, h in ((1.62, 4.55, .07, .85), (2.95, 4.62, .52, .40), (.85, 4.10, 1.62, .045), (1.15, 2.45, .05, .55), (.92, 2.72, .50, .05), (4.10, 1.55, .06, .9)): N.pon(caja(w, .03, h, .004), 'taller', neg, mover(x - X0, y, z), 'pintura')
    for x, w in ((-.35, .75), (6.95, .85)): N.pon(caja(w, .10, .05, 0 if L else .006), 'taller', neg, mover(x - X0, .30), 'pintura'); N.pon(caja(w, .10, .05, 0 if L else .006), 'taller', neg, mover(x - X0, -.30), 'pintura')


def domo(N):
    L = N.L; am = srgb('#f2a01c'); pol = lambda r, a, z: V((r * math.sin(math.radians(a)), -r * math.cos(math.radians(a)), z)); g0 = 0
    T = [pol(1.30, 90 * i, 3.02) for i in range(4)]; H = [pol(1.98, 45 * i, 1.72) for i in range(8)]; B = [pol(1.30, 90 * i, .115) for i in range(4)]; A = V((0, 0, 3.40)); n = 4 if L else 8
    pares = [(T[i], T[(i + 1) % 4]) for i in range(4)] + [(B[i], B[(i + 1) % 4]) for i in range(4)] + [(H[i], H[(i + 1) % 8]) for i in range(8)] + [(A, t) for t in T]
    for i in range(4): pares += [(X[i], H[(2 * i + k) % 8]) for X in (T, B) for k in (-1, 0, 1)]
    for a, b in pares: N.pon(tubo([a, b], .038, n, tapas=False), 'taller', am, uv='propia', liso=True)
    for X, r in ((T, .105), (H, .115), (B, .105), ([A], .10)):
        for p in X: N.pon(esfera(r, 5 if L else 10, 3 if L else 7), 'taller', am, mover(*p), 'pintura', liso=True)
    if L: return
    ne = por(srgb('#1b1b1d'), 1.6); cu = lambda a, b, hu=.0: N.pon(tubo([a, (a + b) / 2 - V((0, 0, hu)), b] if hu else [a, b], .011, 3, banda='cuerda', tapas=False), 'taller', ne, uv='propia', liso=True)
    # red: tres telarañas dentro del domo, tensadas a los nodos
    niveles = [(T, 2.62, .62), (H, 1.60, 1.25), (B, .62, .7)]; anill = []
    for X, z, r in niveles:
        c = [pol(r, 45 * i, z) for i in range(8)]; d = [pol(r * .5, 45 * i, z - .05) for i in range(8)]; anill.append((c, d))
        for i in range(8):
            cu(c[i], c[(i + 1) % 8], .04); cu(d[i], d[(i + 1) % 8], .02); cu(c[i], d[i])
            if len(X) == 8: cu(X[i], c[i], .03)
            elif i % 2 == 0: cu(X[i // 2], c[i], .02)
            if i % 2 == 0: cu(d[i], V((0, 0, z - .08)))
    for (c, d), (e, f) in zip(anill[:-1], anill[1:]):
        for i in range(8): cu(c[i], e[i])
    for i in range(8): cu(H[i], anill[0][0][i]); cu(H[i], anill[2][0][i])


def serpentina(N):
    L = N.L; ro = srgb('#c3171f'); am = srgb('#f3c60f'); ne = por(srgb('#1b1b1d'), 1.6); n = 5 if L else 10
    onda = [(-3.0, -.05), (-2.86, .75), (-2.45, 1.62), (-1.80, 2.16), (-1.10, 2.14), (-.42, 1.62), (.10, .92), (.60, .32), (1.20, .10), (1.85, .32), (2.28, .95), (2.38, 1.62), (2.18, 2.12)]; c = lambda s: [p for p in curva([(x, s * (.78 + .10 * math.sin(x)), z) for x, z in onda], 12 if L else 40)]
    a, b = c(-1), c(1); arco = curva([a[-1], V((1.92, -.60, 2.40)), V((1.74, 0, 2.50)), V((1.92, .60, 2.40)), b[-1]], 5 if L else 15)[1:-1]; N.pon(tubo(a + arco + b[::-1], .052, n), 'taller', ro, uv='propia', liso=True)
    pon = lambda ps, r, co=ro, k=None: N.pon(tubo(ps, r, k or (4 if L else 8), banda='pintura'), 'taller', co, uv='propia', liso=True)
    pon([(-1.52, 0, 2.18), (2.62, 0, 2.18)], .034); pon([(2.62, 0, 0), (2.62, 0, 2.95)], .05); pon([(-1.50, -.80, 2.15), (-1.50, .80, 2.15)], .034)
    if not L: N.pon(esfera(.058, 8, 5), 'taller', ro, mover(2.62, 0, 2.95), 'pintura', liso=True)
    for i, (x, y) in enumerate(((-1.25, -.28), (-.65, .28), (-.05, -.28), (.55, .28), (1.15, -.22))):
        pon([(x, y, .34), (x, y, 2.18)], .022, k=3 if L else 6); pon([(x, 0, 2.18), (x, y * 1.05, 2.18)], .022, k=3 if L else 6); N.pon(torno([(.0001, .30), (.13, .30), (.155, .325), (.155, .345), (.12, .37), (.025, .385)], 6 if L else 14), 'taller', am, mover(x, y), 'pintura', liso=True)
    if L: return
    m = lambda q, t: q[int(t * (len(q) - 1))]; cu = lambda p, q: N.pon(tubo([p, q], .010, 3, banda='cuerda', tapas=False), 'taller', ne, uv='propia', liso=True)
    for t0, t1, k in ((.03, .30, 7), (.60, .97, 9)):      # red entre los dos tubos
        F = [[m(a, t0 + (t1 - t0) * i / k).lerp(m(b, t0 + (t1 - t0) * i / k), j / 4) for j in range(5)] for i in range(k + 1)]
        for i in range(k + 1):
            cu(F[i][0], F[i][4])
            if i < k: [cu(F[i][j], F[i + 1][j]) for j in (1, 2, 3)]


MADERA = (.52, .27, .17)
def tablas(N, largo, ancho, alto, z, n, T=None, e=.035, col=MADERA, luz=.014):
    if N.L: return N.pon(caja(largo, ancho, e), 'taller', por(col, .9), (T or M()) @ mover(z=z), 'madera')
    w = ancho / n
    for i in range(n): N.pon(caja(largo, w - luz, e, .005), 'taller', por(col, N.r.uniform(.78, 1.15)), (T or M()) @ mover(N.r.uniform(-.004, .004), -ancho / 2 + w * (i + .5), z), 'madera')


def mesa(N):
    fe = por(srgb('#232326'), 1.); bi = 0 if N.L else .004; hierro = lambda dx, dy, dz, x, y, z: N.pon(caja(dx, dy, dz, bi), 'taller', fe, mover(x, y, z), 'pintura')
    tablas(N, 1.80, .76, 0, .715, 5)
    for s in (-1, 1):
        tablas(N, 1.70, .34, 0, .415, 2, mover(0, s * .72))
        for x in (-.72, .72):
            hierro(.06, .06, .715, x, s * .30, 0)
            for y in (.60, .84): hierro(.05, .05, .415, x, s * y, 0)
        if not N.L: [hierro(.05, .24, .05, x, s * .72, .365) for x in (-.72, .72)]
    for x in (-.72, .72): hierro(.05, .66, .05, x, 0, .665); hierro(.05, 1.72, .05, x, 0, .12) if not N.L else None


def banca(N):
    co = tono('#a9a59c', 'concreto')
    for s in (-1, 1): N.pon(caja(.30, .46, .38, 0 if N.L else .015), 'concreto', co, mover(s * .72), lambda p, n: ((p.x + p.y) * .9, (p.z + p.y * abs(n.z)) * .9))
    if not N.L: N.pon(caja(1.2, .10, .08, .008), 'concreto', por(co, .9), mover(0, 0, .28))
    tablas(N, 2.0, .50, 0, .40, 5, e=.05, col=(.62, .36, .22), luz=.012)
    if not N.L: [N.pon(caja(.05, .48, .022, .003), 'taller', por(srgb('#232326'), 1.), mover(s * .72, 0, .379), 'pintura') for s in (-1, 1)]


def bolardito(N):
    n = 8 if N.L else 24; ne = por(srgb('#1d1d1f'), 1.1); am = srgb('#f2c200'); r = .075
    N.pon(torno([(r, 0), (r, .70)] if N.L else [(.10, 0), (.10, .012), (r, .016), (r, .70)], n), 'taller', ne, uv='pintura', liso=True); N.pon(torno([(r + .001, .70), (r + .001, .78)], n), 'taller', am, uv='pintura', liso=True)
    N.pon(torno([(r, .78), (r, .90), (.0001, .90)] if N.L else [(r, .78), (r, .875), (.066, .893), (.045, .90), (.0001, .902)], n), 'taller', ne, uv='pintura', liso=True)


def columna(N):
    """Columna de acero del busto; las alturas parten de una base cónica de concreto"""
    n = 10 if N.L else 40; ac = (.80, .79, .77); z = .14
    N.pon(torno([(.56, 0), (.54, .03), (.385, z), (.36, z + .01)] if not N.L else [(.56, 0), (.37, z)], n), 'concreto', tono('#a8a49b', 'concreto'), liso=True)
    P = [(.36, z), (.365, z + .015), (.365, z + .235), (.355, z + .25), (.292, z + .252), (.290, z + 1.66), (.345, z + 1.662), (.350, z + 1.675), (.350, z + 1.815), (.343, z + 1.83), (.285, z + 1.832), (.283, z + 1.985), (.275, z + 2.0), (.0001, z + 2.0)]
    if N.L: P = [P[i] for i in (1, 2, 4, 5, 7, 8, 10, 12, 13)]
    a, b = franja('cepillado')
    N.pon(torno(P, n), 'taller', lambda p, m: por(ac, 1 - .16 * paso(.0, .6, noise.fractal(V((p.x * 6, p.y * 6, p.z)), 1, 2, 2))), uv=lambda p, m: (p.z / LARGO + .13 * (abs(m.z) > .5), a + (b - a) * abs(math.atan2(p.x, p.y)) / math.pi), liso=True)
    if N.L: return
    b = bmesh.new(); L = b.loops.layers.uv.new('UVMap'); A = [[b.verts.new(((.292 + e) * math.sin(t), -(.292 + e) * math.cos(t), zz)) for t in np.linspace(-.58, .58, 9)] for zz, e in ((1.36, 0), (1.362, .012), (1.588, .012), (1.59, 0))]
    for i in range(3):
        for k in range(8): b.faces.new((A[i][k], A[i][k + 1], A[i + 1][k + 1], A[i + 1][k]))
    N.pon(b, 'taller', (.10, .092, .085), uv='placa', liso=True)
    for zz, R, k in ((z + 1.745, .350, 8), (z + .13, .365, 8), (z + 1.90, .284, 6)):
        for i in range(k): N.pon(torno([(.011, 0), (.009, .007), (.0001, .008)], 6), 'taller', (.55, .54, .52), giro(360 / k * (i + .5)) @ mover(0, -R, zz) @ giro(90, 'X'), 'cepillado')


def pedestal(N):
    bl = por(srgb('#e6e5e2'), 1.1); f = lambda s: intemperie(bl, 0, 1.3, s, .22, 1.2); bi = 0 if N.L else .02
    N.pon(caja(2.1, 1.15, .36, bi), 'taller', f(1) if not N.L else bl, uv='pintura'); N.pon(caja(1.12, .46, .94, bi * .7), 'taller', f(4) if not N.L else bl, mover(z=.36), 'pintura')
    N.pon(caja(.76, .012, .54, 0 if N.L else .003), 'taller', (.52, .50, .47), mover(0, -.236, .60), 'placa')
    if not N.L: [N.pon(torno([(.016, 0), (.012, .008), (.0001, .009)], 8), 'taller', (.8, .8, .78), mover(x, -.242, z) @ giro(90, 'X'), 'cepillado') for x in (-.345, .345) for z in (.635, 1.105)]


def hexagonal(N):
    L = N.L; r = N.r; hx = lambda R, f=0: [(R * math.sin(math.radians(60 * i + f)), -R * math.cos(math.radians(60 * i + f))) for i in range(6)]; H = .55
    can = tono('#a8948a'); losa = tono('#b69a8d'); co = tono('#cfcdc6', 'concreto')
    anillo = lambda R0, R1, z: anillos([[(x, y, z) for x, y in hx(R1, 30)], [(x, y, z) for x, y in hx(R0, 30)]])
    lado = lambda R: 2 * R * math.sin(math.pi / 6)
    if L:
        # de lejos: tarima lisa, un tramo de pretil por cara (dos al frente), los escalones y la pila clara
        an = lambda P, fondo: anillos([[(x, y, z) for x, y in hx(R, 30)] for R, z in P], True, False, fondo); ap = 7 * math.cos(math.pi / 6)
        N.pon(an(((7, 0), (7, H), (4.2, H)), False), 'piedra', losa); N.pon(an(((4.24, H - .05), (4.24, .95), (3.96, .95), (3.96, .32)), True), 'concreto', co)
        for g in range(6):
            for p, q in ((-3.5, -1), (1, 3.5)) if g == 0 else ((-3.5, 3.5),): N.pon(caja(q - p, .44, .87 - H, 0), 'piedra', can, giro(60 * g) @ mover((p + q) / 2, -ap + .22, H))
        for i in range(3): N.pon(caja(1.98, .34, H * (3 - i) / 3, 0), 'piedra', losa, mover(0, -ap - .02 - i * .32 + .16))
    else:
        # muro de mampostería con pretil; se abre en la cara del frente con tres escalones
        for g in range(6):
            T = giro(60 * g); ap = 7 * math.cos(math.pi / 6); fren = g == 0
            for j, (z0, z1) in enumerate(((0, .20), (.20, .40), (.40, .60), (.60, .78))):
                e = .40; n = 9; cs = np.linspace(-3.5 + .115, 3.5 - .115, n + 1); cs[1:-1] += [r.uniform(-.1, .1) + (.12 if j % 2 else -.12) for _ in range(n - 1)]
                for p, q in zip(cs[:-1], cs[1:]):
                    if fren and q > -1.0 and p < 1.0:
                        if p < -1.0: q = -1.0
                        elif q > 1.0: p = 1.0
                        else: continue
                    if q - p < .06: continue
                    b = caja(q - p - .008, e, z1 - z0 - .006, .014); k = r.uniform(.78, 1.12)
                    N.pon(b, 'piedra', intemperie(por(can, k), 0, .8, g + j, .35), T @ mover((p + q) / 2, -ap + e / 2, z0))
            for p, q in (((-3.56, -1.0), (1.0, 3.56)) if fren else ((-3.56, 0), (0, 3.56))): N.pon(caja(q - p - .01, .46, .09, .018), 'piedra', intemperie(por(can, r.uniform(1.0, 1.12)), 0, 1, g, .3), T @ mover((p + q) / 2, -ap + .20, .78))
            if fren:
                for i in range(3): N.pon(caja(1.98, .34, H * (3 - i) / 3, .014), 'piedra', por(losa, r.uniform(.9, 1.05)), mover(0, -ap - .02 - i * .32 + .16))
            # losas de la tarima: tres hiladas concéntricas
            for j in range(3):
                R0, R1 = 4.2 + j * .81, 4.2 + (j + 1) * .81 - .012; n = 5 + j; h = math.cos(math.pi / 6)
                for i in range(n):
                    u = [-.5 + (i + a) / n for a in (0, 1)]; P = [(u[0] * R0 + .004, -R0 * h), (u[1] * R0 - .004, -R0 * h), (u[1] * R1 - .004, -R1 * h), (u[0] * R1 + .004, -R1 * h)]
                    N.pon(poligono(P[::-1], H - .04, H + r.uniform(-.004, .004), False), 'piedra', intemperie(por(losa, r.uniform(.82, 1.1)), -9, 9, g + i, .4, .5), T)
        # pila de concreto claro
        N.pon(anillos([[(x, y, z) for x, y in hx(R, 30)] for R, z in ((4.24, H - .05), (4.24, .92), (4.20, .95), (4.00, .95), (3.96, .92), (3.96, .34), (3.6, .32), (2.4, .32), (1.2, .31))], True, False, True), 'concreto', lambda p, n: mezcla(co, por(co, .55), .7 * paso(.0, .6, noise.fractal(p * 1.1, 1, 2, 3)) * (1 if p.z < .5 else .4)))
    # surtidor: piedra bruta sobre un dado
    N.pon(torno([(.62, .30), (.60, .46), (.45, .50), (.0001, .50)], 6 if L else 12), 'concreto', por(co, .8)); roca(N, .48, V((0, 0, .72)), 3, tono('#6f655e'), 1.25)
    # rocas volcánicas alrededor
    q = random.Random(77); n = 0; puestas = []
    while n < 25:
        a = q.choice([q.gauss(62, 24), q.gauss(-70, 26), q.gauss(180, 38), q.uniform(0, 360)]); d = abs((a + 180) % 360 - 180)
        if d < 16: continue
        s = q.choice([.42, .5, .55, .62, .75, .95]) * q.uniform(.85, 1.15); R = 7.05 * math.cos(math.pi / 6) / math.cos(math.radians((a + 30) % 60 - 30)) + s * .85 + q.random() ** 2 * 1.5; p = V((R * math.sin(math.radians(a)), -R * math.cos(math.radians(a)), s * .34))
        if any((p - o).length < (s + t) * .78 for o, t in puestas): continue
        puestas.append((p, s)); n += 1; roca(N, s, p, n, tono(q.choice(['#7d6f66', '#6f6660', '#8a7668', '#75655c', '#8b8078'])), q.uniform(.62, .95))


def roca(N, s, p, sem, col, alto=.8):
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=1 if N.L else (2 if s < .55 else 3), radius=1); R = random.Random(sem * 31)
    planos = [(V((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.1, .8))).normalized(), R.uniform(.62, .92)) for _ in range(9)]
    for v in b.verts:
        for n, d in planos:
            e = v.co.dot(n) - d
            if e > 0: v.co -= n * e * .92
        v.co *= 1 + .16 * noise.noise(v.co * 1.3 + V((sem * 3, 0, 0)))
        if not N.L: v.co += v.co.normalized() * .05 * noise.fractal(v.co * 4 + V((sem, 0, 0)), 1, 2, 3)
    if not N.L: m = bpy.data.meshes.new('r'); b.to_mesh(m); b.free(); o = bpy.data.objects.new('r', m); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = (.5 if s < .55 else .135); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); b = bmesh.new(); b.from_mesh(m2)
    b.transform(M.Diagonal((s, s * R.uniform(.7, .95), s * alto, 1)))
    N.pon(b, 'piedra', lambda c, n: por(col, 1 + .35 * noise.noise(c * 2.2) + .18 * n.z), mover(*p) @ giro(R.uniform(0, 360)) @ giro(R.uniform(-14, 14), 'X'), liso=True)
