"""Piezas de cantera y concreto: obelisco, bolardo, láminas, fuente (sin la figura), fuente hexagonal y pedestal."""
from comun import *

MEDIA = {'piedra': (.60, .455, .387), 'concreto': (.60, .585, .545)}      # color lineal medio de cada textura
def tono(hexa, mat='piedra'): return tuple(a / b for a, b in zip(srgb(hexa), MEDIA[mat]))
ROSA, CLARO, PARDO, SUCIO = tono('#bfa59c'), tono('#c6b09b'), tono('#866f5f'), srgb('#4a4038')


def intemperie(base, z0, z1, sem=0., fuerza=.35, esc=1.6):
    """Escurrimientos y tizne: más oscuro en franjas verticales y junto al suelo"""
    def f(p, n):
        r = noise.fractal(V((p.x * esc * 2, p.y * esc * 2, p.z * esc * .35 + sem)), 1, 2, 3); k = paso(.05, .7, r) * fuerza + .25 * (1 - paso(z0, z0 + .35, p.z)) * fuerza * 2
        return mezcla(por(base, 1 + .12 * noise.noise(p * 1.3 + V((sem, 0, 0)))), por(base, .45), k)
    return f


def obelisco(N):
    L = N.L; r = N.r; C = lambda b, s=0: intemperie(b, .0, 3, s, .4)
    # gradas: la primera corre por todo el rededor; las demás suben por cada cara entre las volutas
    sillares(N, 4.4, 4.4, 0, .17, C(ROSA), .02, .08, .75) if not L else N.pon(caja(4.4, 4.4, .17), 'piedra', ROSA)
    if not L: N.pon(caja(4.0, 4.0, .16), 'piedra', ROSA)
    for g in range(4):
        T = giro(90 * g)
        for i in range(1, 4):
            y1 = 1 + (4 - i) * .29; z = .17 * (i + 1); n = 1 if L else 4; an = 1.36 / n
            for k in range(n): N.pon(caja(an - .004, y1 - .9, .17 if i > 1 or 1 else z, 0 if L else .014), 'piedra', C(por(ROSA, r.uniform(.86, 1.06))), T @ mover(-.68 + an * (k + .5), -(y1 + .9) / 2, z - .17))
        # volutas: perfil en S con dos rollos
        P = curva([(0, 1.99), (.10, 2.05), (.24, 2.01), (.35, 1.84), (.45, 1.62), (.62, 1.47), (.80, 1.44), (.95, 1.36), (1.02, 1.21), (.97, 1.06), (.88, .98)], 7 if L else 22); P = [(p.x, p.y) for p in P] + [(.88, .17), (0, .17)]
        for s in (-1, 1):
            Q = T @ mover(s * .80, -.98, 0) @ giro(-90); b = lamina(P, .20)
            if not L: bmesh.ops.bevel(b, geom=[e for e in b.edges if len({round(v.co.y, 3) for v in e.verts}) == 1 and min(v.co.z for v in e.verts) > .9], offset=.018, segments=1, affect='EDGES')
            N.pon(b, 'piedra', C(tono('#b79c92'), s), Q)
            if not L:
                for x, z, R in ((.17, 1.85, .15), (.83, 1.21, .19)):
                    b = torno([(R * .35, -.135), (R * .8, -.135), (R, -.12), (R, .12), (R * .8, .135), (R * .35, .135)], 14, True, True); N.pon(b, 'piedra', C(tono('#b39a8f')), Q @ mover(x, 0, z) @ giro(90, 'X'), liso=True)
    # dado con huecos vacíos donde estuvieron las placas
    H = [(.60, 1.14), (1.14, 1.66), (1.66, 1.86), (1.86, 2.40), (2.40, 2.65)]; w, h = .66, .25
    if L: N.pon(caja(2, 2, 2.05), 'piedra', ROSA, mover(z=.6))
    for g in range(4):
        T = giro(90 * g)
        if L: N.pon(caja(w, .01, .54), 'concreto', tono('#8f978b', 'concreto'), T @ mover(0, -1.002, 1.86)); continue
        for j, (z0, z1) in enumerate(H):
            a = 1.0 if g % 2 == 0 else 1 - h; cs = [-a, -w / 2, None, w / 2, a] if j == 3 else ([-a, -.3 - .1 * g, .42, a] if j % 2 else [-a, .12 - .08 * g, a])
            for p, q in zip(cs[:-1], cs[1:]):
                if p is None or q is None: continue
                N.pon(caja(q - p - .004, h, z1 - z0 - .004, .008), 'piedra', C(por(ROSA, r.uniform(.84, 1.1)), g + j), T @ mover((p + q) / 2, -1 + h / 2, z0))
        N.pon(caja(w + .02, .02, .56), 'concreto', lambda p, n: mezcla(tono('#b9b3a4', 'concreto'), tono('#8da394', 'concreto'), paso(-.2, .5, noise.noise(p * 7))), T @ mover(0, -.945, 1.85))
        b = bmesh.new(); bmesh.ops.create_grid(b, x_segments=9, y_segments=7, size=.5); b.transform(giro(90, 'X') @ M.Diagonal((w, .54, 1, 1))); N.pon(b, 'concreto', lambda p, n: mezcla(tono('#cdc4b4', 'concreto'), tono('#7f9c8c', 'concreto'), paso(-.25, .45, noise.noise(p * 6 + V((g * 9, 0, 0))))), T @ mover(0, -.952, 2.13))
    # cornisa en tres cuerpos
    for a, z0, z1, bi in ((2.24, 2.65, 2.86, .02), (2.0, 2.86, 3.16, .012), (2.12, 3.16, 3.25, .03)): sillares(N, a, a, z0, z1, C(tono('#ab9488' if a != 2.0 else '#b9a090'), a), bi, .07, .8)
    if not L: N.pon(caja(1.72, 1.72, .06), 'piedra', C(tono('#a08a7e')), mover(z=3.165))  # cierra el hueco entre la cornisa y el fuste
    # fuste: hiladas alternadas clara y parda
    zs = [3.25, 3.78, 4.30, 4.82, 5.30, 5.78, 6.24, 6.70, 7.14, 7.57, 7.98, 8.38, 8.76, 9.12]; an = lambda z: 1.04 + (.44 - 1.04) * (z - 3.25) / 5.87; tonos = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0]
    for j, (z0, z1) in enumerate(zip(zs[:-1], zs[1:])):
        w0, w1 = an(z0), an(z1); n = 1 if L else (2 if j < 9 else 1); col = mezcla(CLARO, PARDO, tonos[j] * .7 + r.uniform(-.1, .12))
        for k in range(n):
            b = caja(1 / n - .004 / w0, 1, z1 - z0 - .003, 0); b.transform(mover((k + .5) / n - .5))
            for v in b.verts: s = w0 + (w1 - w0) * v.co.z / (z1 - z0); v.co.x *= s; v.co.y *= s
            if not L: bmesh.ops.bevel(b, geom=b.edges[:], offset=.009, segments=1, affect='EDGES')
            N.pon(b, 'piedra', intemperie(por(col, r.uniform(.92, 1.06)), 0, 9, j, .45), giro(90 * (j % 2)) @ mover(z=z0))
    N.pon(anillos([[(x * .21, y * .21, 9.12) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(x * .13, y * .13, 9.27) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]], True, True, True), 'piedra', por(PARDO, .7))
    # óvalos vacíos a media altura, donde hubo medallones
    if not L:
        for g in range(4):
            z = 7.0; b = torno([(.115, 0), (.115, .012), (.085, .012), (.075, -.0)], 16, False, False); b2 = torno([(.0001, .004), (.078, .004)], 16); T = giro(90 * g) @ mover(0, -an(z) / 2 - .002, z) @ giro(90 - 2.9, 'X') @ M.Diagonal((1, 1.35, 1, 1))
            N.pon(b, 'piedra', por(PARDO, .75), T); N.pon(b2, 'piedra', por(PARDO, .35), T)


def ancla_relieve(e=.024):
    """Ancla plana de unos 0.38 m para el bolardo: contorno en (x, z)"""
    arco = lambda R, a0, a1, n, c: [(R * math.cos(math.radians(a0 + (a1 - a0) * i / n)), c + R * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
    piezas = [lamina([(-.017, .04), (.017, .04), (.013, .32), (-.013, .32)], e), lamina([(-.075, .262), (.075, .262), (.075, .288), (-.075, .288)], e)]
    fuera, dentro = arco(.150, 205, 335, 10, .150), arco(.128, 332, 208, 10, .172); piezas.append(lamina(fuera[:5] + [(0, -.022)] + fuera[6:] + dentro, e))
    for s in (-1, 1): q = [(s * .155, .150), (s * .168, .070), (s * .100, .092)]; piezas.append(lamina(q if s < 0 else q[::-1], e))
    piezas.append(tubo([(.027 * math.cos(a), 0, .345 + .027 * math.sin(a)) for a in (i * math.pi / 5 for i in range(10))], .009, 5, True, 'hierro')); return piezas


def bolardo(N):
    def oct(a, c, z): return [(x * a - (x * c if k else 0), y * a - (0 if k else y * c), z) for x, y, k in ((-1, -1, 1), (1, -1, 1), (1, -1, 0), (1, 1, 0), (1, 1, 1), (-1, 1, 1), (-1, 1, 0), (-1, -1, 0))]
    A = [(.265, .05, 0), (.265, .05, .085), (.285, .062, .10), (.232, .055, .715), (.222, .05, .735), (.228, .05, .765), (.095, .022, .95)]
    if N.L: A = [A[0], A[4], A[6]]
    b = anillos([oct(*a) for a in A], True, False, True)
    if not N.L: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.is_manifold and e.calc_face_angle(0) > .5 and min(v.co.z for v in e.verts) > .09], offset=.010, segments=1, affect='EDGES')
    N.pon(b, 'piedra', intemperie(tono('#b89c90'), 0, .9, 2, .5, 2.4))
    if N.L: N.pon(lamina([(-.13, .08), (0, .0), (.13, .08), (.02, .10), (.02, .34), (-.02, .34), (-.02, .10)], .02), 'taller', por(srgb('#2c2c2e'), 3), mover(0, -.262, .22) @ giro(-4.8, 'X'), 'hierro'); return
    for q in ancla_relieve(): N.pon(q, 'taller', por(srgb('#2c2c2e'), 4), mover(0, -.266, .235) @ giro(-4.8, 'X'), 'hierro' if not q.loops.layers.uv.active else 'propia')
    for s in (-1, 1): N.pon(tubo([(s * .232 + s * .035 * math.cos(a), 0, .70 + .035 * math.sin(a)) for a in (i * math.pi / 4 for i in range(8))], .009, 5, True, 'hierro'), 'taller', por(srgb('#2c2c2e'), 4), uv='propia')


def laminas(N):
    H = 2.7; nz = 4 if N.L else 12; ns = 2 if N.L else 6; B = 0 if N.L else .035
    for i in range(7):
        x = (i - 3) * 1.25; g = -3 + 4.2 * i; A = []; col = tono(['#c9c4b8', '#c2bdb1', '#cbc6bb'][i % 3], 'concreto')
        for j in range(nz + 1):
            h = j / nz; f = (1 - h) ** 1.9; me = .72 + .78 * f; t0 = .25 + .085 * f; an = []
            corre = .10 * f * (i / 6)            # las últimas se abren también de canto
            for s in (-1, 1):
                for k in range(ns + 1):
                    q = (-1 + 2 * k / ns) * s; hueco = (.115 * (1 - q * q) ** 1.2) * (.35 + .65 * math.sin(math.pi * min(1, .15 + h * .85)) ** .8); y = q * (me - B)
                    an.append((s * (t0 - hueco) + corre * (1 - 2 * k / ns) * 0, y, h * H))
                if B: an.insert(len(an) - ns - 1, (s * (t0 - B), -s * me, h * H)); an.append((s * (t0 - B), s * me, h * H))
            A.append([tuple(giro(g + 3 * (1 - h) * (i / 6)) @ V(p)) for p in an])
        b = anillos(A, True, False, True)
        # aristas de colado: el borde superior apenas matado
        def color(p, n, col=col, i=i): return mezcla(por(col, 1 + .16 * noise.fractal(p * .9 + V((i * 7, 0, 0)), 1, 2, 3)), por(col, .5), .5 * paso(.15, .75, noise.fractal(V((p.x * 3 + i, p.y * 3, p.z * .5)), 1, 2, 2)) + .35 * (1 - paso(0, .3, p.z)))
        N.pon(b, 'concreto', color, mover(x), liso=True)


# ------------------------------------------------------------------ fuente de la Plaza Centenaria
OCRE, GRIS, CEMENTO = tono('#987c61'), tono('#97897b'), tono('#c9c9c6')


def fuente(N):
    L = N.L; X, Y = 3.0, 2.25
    # perfil exterior (saliente, altura) del suelo al borde y por dentro hasta el fondo
    F = [(.055, 0), (.055, .11), (.055, .235), (.036, .25), (.064, .285), (.012, .34), (0, .36), (0, .50), (0, .655), (.022, .672), (.026, .70), (.085, .745), (.092, .80), (.055, .872), (.0, .89), (-.27, .892), (-.30, .85), (-.30, .10)]
    if L: F = [(.055, 0), (.055, .30), (0, .36), (0, .66), (.09, .75), (.085, .85), (0, .89), (-.29, .89), (-.30, .10)]
    vert = [0]
    for a, b in zip(F[:-1], F[1:]): vert.append(vert[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
    lados = [((-X, -Y), (1, 0), 2 * X), ((X, -Y), (0, 1), 2 * Y), ((X, Y), (-1, 0), 2 * X), ((-X, Y), (0, -1), 2 * Y)]
    juntas = {}; r = N.r
    for q, (o, d, largo) in enumerate(lados):
        n = round(largo / .52); js = [largo * k / n + r.uniform(-.05, .05) for k in range(1, n)]; juntas[q] = [(s, r.uniform(.6, 1.15), r.random()) for s in js] + [(largo + 9, r.uniform(.7, 1.1), r.random())]
        grietas = [r.uniform(.12, .88) * largo for _ in range(4 if q % 2 == 0 else 3)]
        if L: cs = [0, largo]
        else: cs = sorted({0, largo, *[k * largo / round(largo / .105) for k in range(1, round(largo / .105))]})
        nx, ny = d[1], -d[0]          # hacia afuera
        A = []
        for sa, z in F:
            fila = []
            for s in cs:
                t = s if 0 < s < largo else (s - sa if s == 0 else s + sa)     # inglete en las esquinas
                t = min(max(t, -sa), largo + sa); p = V((o[0] + d[0] * t + nx * sa, o[1] + d[1] * t + ny * sa, z))
                if not L and sa >= 0 and .02 < z < .87 and 0 < s < largo: p += V((nx, ny, 0)) * (.010 * noise.noise(p * 4) - (.012 if noise.noise(p * 2.3 + V((5, 5, 5))) > .35 else 0))
                fila.append(p)
            A.append(fila)
        b = bmesh.new(); lay = b.loops.layers.uv.new('UVMap'); G = [[b.verts.new(p) for p in f] for f in A]
        for i in range(len(F) - 1):
            for k in range(len(cs) - 1):
                f = b.faces.new((G[i][k], G[i][k + 1], G[i + 1][k + 1], G[i + 1][k]))
                for l, (a, c) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))): l[lay].uv = (cs[c] / 2 + q * .37, vert[a] / 2 + q * .21)
        def color(p, n, q=q, o=o, d=d, grietas=grietas):      # sillares ocres y pardos, tizne y resanes de cemento
            s = (p.x - o[0]) * d[0] + (p.y - o[1]) * d[1]; k = next((j for j in juntas[q] if j[0] > s), juntas[q][-1]); dz = noise.fractal(p * 2.6, 1, 2, 3); fu = noise.noise(p * 7)
            dentro = (p.x - o[0]) * d[1] - (p.y - o[1]) * d[0] < -.12
            c = mezcla(OCRE, GRIS, paso(.25, .75, k[2]) if p.z < .72 else .8); c = por(c, k[1] if p.z < .7 else .95)
            c = mezcla(c, por(GRIS, .35), .75 * paso(.05, .55, dz + .3 * fu)); 
            if dentro: c = mezcla(por(GRIS, .8), por(GRIS, .3), 1 - paso(.3, .75, p.z))
            else: c = mezcla(c, por(GRIS, .28), .6 * paso(.62, .70, p.z) * (1 - paso(.72, .76, p.z)))
            # resanes: escurren en las juntas rotas y se extienden al pie
            g = min(abs(s - x + .07 * noise.noise(V((p.z * 5, x, 0)))) for x in grietas); m = 1 - paso(.045 + .03 * dz, .075 + .03 * dz, g + .05 * fu)
            pie = 1 - paso(-.03, .03, p.z - .20 + .10 * fu - .30 * noise.noise(V((s * 1.1, q * 5 + 9, 0)))); c = mezcla(c, por(CEMENTO, .72 + .45 * dz), max(m * .85, pie * .8) if not dentro else m * .4)
            j = min(abs(s - k_[0]) for k_ in juntas[q]); return por(c, 1 - .35 * (1 - paso(.0, .05, j)) * (0 if dentro else 1))
        N.pon(b, 'piedra', color if not L else (lambda p, n: mezcla(OCRE, GRIS, .45) if .02 < p.z < .7 else por(GRIS, .9)), uv='propia', liso=True)
    N.pon(caja(2 * X - .5, 2 * Y - .5, .10), 'concreto', tono('#6d6a5c', 'concreto'))
    # columna: plinto, molduras, fuste ochavado con canales, capitel y platón
    cq = lambda a, c, z: [(x * a - (x * c if k else 0), y * a - (0 if k else y * c), z) for x, y, k in ((-1, -1, 1), (1, -1, 1), (1, -1, 0), (1, 1, 0), (1, 1, 1), (-1, 1, 1), (-1, 1, 0), (-1, -1, 0))]
    CR = lambda s: intemperie(tono('#b3a797'), .3, 3, s, .45, 2)
    for A in ([(.40, .03, .10), (.40, .03, .62), (.385, .03, .64)], [(.385, .035, .64), (.40, .05, .67), (.395, .05, .705), (.365, .07, .72), (.365, .08, .74), (.372, .085, .765), (.345, .085, .79), (.31, .085, .82), (.292, .085, .86)]) if not L else ([(.40, .03, .10), (.40, .03, .70), (.29, .08, .86)],): N.pon(anillos([cq(*a) for a in A], True, False, True), 'piedra', CR(1), liso=not L)
    def fuste(a, z):
        # planta: cuadrado de lado .56 ochavado; cada cara lleva un canal con remate redondo
        o = math.radians(45); s = (a % o) / o; s = min(s, 1); base = 1 / max(abs(math.cos(a)), abs(math.sin(a)), (abs(math.cos(a)) + abs(math.sin(a))) / 1.30); return base
    zf = [.86, .98, 1.02, 1.06, 1.12, 1.4, 1.8, 2.0, 2.05, 2.09, 2.12, 2.18] if not L else [.86, 2.18]; nf = 48 if not L else 8; anf = []
    for z in zf:
        fila = []
        for i in range(nf):
            a = (i + (.5 if L else 0)) * 2 * math.pi / nf; R = (.285 - .035 * (z - .86) / 1.32) * fuste(a, z); q = ((a / (math.pi / 4) + .5) % 1) - .5; arco = 1 - paso(2.02, 2.12, z + abs(q) * .13); arco *= paso(.98, 1.06, z - abs(q) * .08); R -= 0 if L else .042 * arco * (1 if abs(q) < .19 else (.6 if abs(q) < .27 else 0)); fila.append((R * math.cos(a), R * math.sin(a), z))
        anf.append(fila)
    N.pon(anillos(anf), 'piedra', CR(3), liso=not L)
    K = [(.25, .07, 2.18), (.275, .07, 2.20), (.275, .07, 2.235), (.255, .06, 2.25), (.262, .05, 2.33), (.30, .04, 2.345), (.325, .03, 2.39), (.33, .02, 2.42), (.42, .01, 2.44), (.50, .005, 2.50), (.565, .002, 2.565), (.595, .002, 2.575), (.595, .002, 2.62), (.56, .002, 2.635), (.0, .0, 2.64)]
    if L: K = [K[0], K[7], K[10], K[12], K[14]]
    N.pon(anillos([cq(*k) if k[0] else [(x * .01, y * .01, k[2]) for x, y, _ in cq(1, .1, 0)] for k in K]), 'piedra', CR(5), liso=not L)
    N.pon(caja(1.0, 1.0, .10, 0 if L else .012), 'piedra', CR(7), mover(z=2.62))
    if not L:      # ovas en el borde del platón
        for g in range(4):
            for k in range(17):
                x = (k - 8) * .066; b = esfera(1, 5, 3); bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().y > .3], context='FACES'); N.pon(b, 'piedra', tono('#a3968a'), giro(90 * g) @ mover(x, -.545, 2.535) @ giro(38, 'X') @ M.Diagonal((.026, .016, .05, 1)), liso=True)
        for x, y, h in ((-1.35, -.5, 1.18), (1.05, .7, 1.28)): N.pon(tubo([(x, y, .1), (x, y, .7), (x + .03, y, h - .1), (x + .07, y, h)], .022, 6), 'taller', (.75, .74, .70), uv='propia')       # chiflones de tubo blanco
