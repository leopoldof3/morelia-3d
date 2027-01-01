"""Obra de piedra de las estatuas, con las piezas y la textura «piedra» de ../bulevar (comun.py, texturas.py). Cada función recibe un Nodo y le agrega sillares; N.L = versión lejana."""
import sys, os, math; sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'bulevar')]
from comun import *
from estatuas import ANILLO
TAU = 2 * math.pi; JUNTA = .006


def ruido(*p): return noise.noise(V(p))


def hilada(N, P, n, color, fase=0., tono=.12, junta=.012, lados=None, tinte=None):
    """Corona de n sillares con perfil P = [(radio, z)] de abajo hacia arriba y junta hundida entre ellos"""
    r = N.r; k = [1 + r.uniform(-tono, tono) for _ in range(n)]; ti = [r.random() for _ in range(n)]
    if N.L: A = [(TAU * i / (lados or 20) + fase, 0) for i in range(lados or 20)]
    else:
        A = []
        muro = abs(P[-1][1] - P[0][1]) > .25 and len(P) < 4
        for i in range(n): a = TAU * i / n + fase; d = JUNTA / P[0][0]; A += [(a, junta), (a + d, 0)] + [(a + TAU / n * .5, 0)] * muro + [(a + TAU / n - d, 0)]
        if muro: N.pon(torno([(q - .035, z) for q, z in P], 28), 'piedra', por(color, .3), liso=True)      # cierra la vista entre hiladas que no casan
    b = anillos([[((q - h) * math.sin(a), -(q - h) * math.cos(a), z - (h * .5 if abs(P[min(j + 1, len(P) - 1)][0] - P[max(0, j - 1)][0]) > .1 else 0)) for a, h in A] for j, (q, z) in enumerate(P)])
    def c(p, no):
        a = math.atan2(p.x, -p.y); i = int(((a - fase) % TAU) / TAU * n) % n; q = por(mezcla(color, tinte or color, ti[i] ** 2), k[i]); return q if N.L else por(q, .86 + .14 * paso(.0, .012, abs(((a - fase) / TAU * n + .5) % 1 - .5) * TAU / n * p.xy.length))
    lar = [0.]
    for (q0, z0), (q1, z1) in zip(P, P[1:]): lar.append(lar[-1] + math.hypot(q1 - q0, z1 - z0))
    def uv(p, no): a = (math.atan2(p.x, -p.y) - fase) % TAU; q = p.xy.length; j = min(range(len(P)), key=lambda j: abs(P[j][0] - q) + abs(P[j][1] - p.z) * 1.5); return (a * round(P[0][0] / 2 * TAU) / TAU, lar[j] / 2)      # la V sigue el perfil: sin estirones en las molduras
    return N.pon(b, 'piedra', c, uv=uv, liso=True)


def moja(c, r0, z0, z1):
    """Escurrimientos: vetas oscuras y sarro verdoso que bajan de la orilla"""
    def f(p, n): a = math.atan2(p.x, -p.y); v = max(0, ruido(a * 9, 2.1, p.z * .35) * 1.6 + .25) * paso(z0 - .05, z1, p.z + .25); return mezcla(c, por((c[0] * .55, c[1] * .60, c[2] * .55), 1), min(1, v))
    return f


def espiral(N, T, r, color):
    """Caracol en relieve, el motivo que se repite en los anillos"""
    b = bmesh.new(); m = 13; P = [];
    for i in range(m + 1): t = i / m; a = t * TAU * 1.55 + .6; q = r * (1 - .80 * t); P.append((q * math.cos(a), q * math.sin(a), r * .27 * (1 - .45 * t)))
    A = []
    for x, z, w in P: q = math.hypot(x, z) or 1; u, v = x / q, z / q; A.append((b.verts.new((x, .004, z)), b.verts.new((x - u * w * .5, -r * .30, z - v * w * .5)), b.verts.new((x - u * w, .004, z - v * w))))
    for p, q in zip(A, A[1:]): b.faces.new((p[0], q[0], q[1], p[1])); b.faces.new((p[1], q[1], q[2], p[2]))
    b.normal_update(); return N.pon(b, 'piedra', color, T)


def tarascas(N):
    ROSA, CAFE, OCRE, HUMO = srgb('#dcc0b2'), srgb('#bba298'), srgb('#e0b294'), srgb('#b9b6aa'); L = N.L
    def arcos(P, n, c, **k): return hilada(N, P, n, c, **k)
    def cenefa(r, z, n, alto):      # ondas corridas bajo el filo de cada anillo
        if L: return
        for i in range(n):
            a = TAU * i / n; b = anillos([[(-alto * .9, .004, -alto / 2), (-alto * .2, .004, alto / 2), (alto * .5, .004, alto * .2), (alto * .9, .004, -alto / 2)], [(-alto * .55, -.02, -alto * .3), (-alto * .15, -.02, alto * .3), (alto * .3, -.02, alto * .05), (alto * .5, -.02, -alto * .3)]], True, False, True); N.pon(b, 'piedra', HUMO, giro(math.degrees(a)) @ mover(0, -r, z))
    # taza de abajo: zócalo, dos hiladas, moldura y brocal de canto redondo
    if L:
        arcos([(7.0, -1), (7.0, .82), (7.2, .95), (7.22, 1.15), (6.55, 1.16), (6.5, .85)], 1, ROSA, lados=24); arcos([(5.0, .85), (5.0, 1.9), (5.16, 2.02), (5.18, 2.2), (4.6, 2.24), (4.55, 1.9)], 1, CAFE, lados=20)
        for r, z0, z1 in ((2.62, 1.9, 2.45), (2.3, 2.45, 2.92), (1.98, 2.92, ANILLO)): arcos([(r, z0), (r, z1), (max(.02, r - .4) if z1 < ANILLO else .02, z1)], 1, HUMO, lados=16)
        return
    arcos([(7.12, -1.0), (7.12, .14), (7.06, .19), (6.98, .20)], 30, por(ROSA, .82)); arcos([(6.98, .20), (6.98, .50)], 36, ROSA, fase=.05, tono=.15, tinte=CAFE); arcos([(6.98, .505), (6.98, .80)], 36, ROSA, fase=.137, tono=.15, tinte=CAFE)
    arcos([(6.98, .80), (7.05, .815), (7.05, .87), (7.11, .90), (7.11, .925)], 30, por(ROSA, .9)); arcos([(7.11, .925), (7.20, .945), (7.245, 1.0), (7.245, 1.07), (7.20, 1.125), (7.12, 1.15), (6.60, 1.15), (6.55, 1.12), (6.55, .7)], 40, ROSA, fase=.03, tono=.13, tinte=OCRE)
    # taza de arriba, más alta y siempre escurriendo
    mj = moja(CAFE, 5, .8, 2.0); arcos([(5.08, .6), (5.08, 1.02), (4.98, 1.05)], 26, por(CAFE, .8))
    for z0, z1, f in ((1.05, 1.42, .02), (1.425, 1.80, .13)): arcos([(4.96, z0), (4.96, z1)], 28, por(CAFE, .92), fase=f, tono=.2, tinte=OCRE)
    arcos([(4.96, 1.80), (5.02, 1.82), (5.02, 1.88), (5.09, 1.91), (5.09, 1.95)], 28, por(CAFE, .8)); arcos([(5.09, 1.95), (5.20, 1.97), (5.25, 2.04), (5.25, 2.12), (5.20, 2.19), (5.12, 2.22), (4.66, 2.22), (4.60, 2.19), (4.60, 1.75)], 30, por(ROSA, .88), fase=.06, tono=.18, tinte=OCRE)
    # anillos labrados que sostienen a las mujeres
    vd = lambda p, n: mezcla(HUMO, srgb('#7fa79c'), .7 * paso(.05, .45, ruido(p.x * 2.1, p.y * 2.1, p.z * 1.5)))
    arcos([(2.66, 1.7), (2.66, 2.36), (2.62, 2.40), (2.58, 2.45), (2.28, 2.45)], 18, por(CAFE, .95), tono=.16); arcos([(2.32, 2.45), (2.32, 2.80)], 18, HUMO, fase=.1, tono=.09, tinte=CAFE); arcos([(2.32, 2.80), (2.36, 2.815), (2.36, 2.895), (2.33, 2.915), (1.96, 2.92)], 18, HUMO, fase=.02, tono=.08)
    arcos([(2.0, 2.92), (2.0, 3.29)], 16, HUMO, fase=.05, tono=.09); arcos([(2.0, 3.29), (2.04, 3.305), (2.04, 3.395), (2.01, ANILLO)], 16, HUMO, tono=.08); N.pon(torno([(2.01, ANILLO), (1.2, ANILLO), (.01, ANILLO)], 24), 'piedra', por(HUMO, .9), liso=True)
    for i in range(26):      # picos labrados del anillo de abajo
        a = TAU * i / 26; b = anillos([[(-.15, .004, .13), (0, .004, -.14), (.15, .004, .13)], [(-.06, -.035, .075), (0, -.035, -.04), (.06, -.035, .075)]], True, False, True); N.pon(b, 'piedra', por(CAFE, .9), giro(math.degrees(a)) @ mover(0, -2.655, 2.2))
    for i in range(34): espiral(N, giro(360 * i / 34) @ mover(0, -2.32, 2.62), .125, vd)
    for i in range(20): espiral(N, giro(360 * i / 20) @ mover(0, -2.0, 3.10), .125, vd)
    cenefa(2.36, 2.855, 46, .066); cenefa(2.04, 3.35, 40, .066)


# ------------------------------------------------------------------ pedestal de Morelos
def corrida(N, hx, hy, P, color, mat='piedra', junta=0):
    """Moldura corrida alrededor de un rectángulo de medios lados hx, hy; P = [(saliente, z)]"""
    lar = [0.]
    for (a, z0), (b, z1) in zip(P, P[1:]): lar.append(lar[-1] + math.hypot(b - a, z1 - z0))
    for g, L, D in ((0, hx, hy), (90, hy, hx), (180, hx, hy), (270, hy, hx)):
        b = bmesh.new(); u = b.loops.layers.uv.new('UVMap'); R = [[b.verts.new((s * (L + q), -(D + q), z)) for s in (-1, 1)] for q, z in P]; o = (N.r.random(), N.r.random())
        for i in range(len(P) - 1):
            f = b.faces.new((R[i][0], R[i][1], R[i + 1][1], R[i + 1][0]))
            for l, k in zip(f.loops, (i, i, i + 1, i + 1)): l[u].uv = (l.vert.co.x / 2 + o[0], lar[k] / 2 + o[1])
        N.pon(b, mat, color, giro(g), uv='propia')


def corona(N, T, r, color):
    """Corona de laurel con su botón, para el friso"""
    F = [[((r + r * .30 * math.cos(t) * (.80 + .35 * (i % 2))) * math.sin(a), -max(0, r * .32 * math.sin(t)) * (.75 + .4 * (i % 2)) - .002, (r + r * .30 * math.cos(t) * (.80 + .35 * (i % 2))) * math.cos(a)) for t in (0, math.pi / 2, math.pi)] for i, a in enumerate(TAU * k / 18 for k in range(14))]
    b = bmesh.new(); R = [[b.verts.new(p) for p in f] for f in F]
    for i in range(14):
        for j in range(2): b.faces.new((R[i][j], R[(i + 1) % 14][j], R[(i + 1) % 14][j + 1], R[i][j + 1]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); b.normal_update()
    if sum(f.normal.y for f in b.faces) > 0: bmesh.ops.reverse_faces(b, faces=b.faces)
    N.pon(b, 'piedra', color, T, liso=True); c = torno([(r * .42, 0), (r * .36, r * .2), (.001, r * .3)], 8); N.pon(c, 'piedra', color, T @ giro(90, 'X'), liso=True)


def guirnalda(N, a, b, r, color):
    """Rollo de laurel de a a b, con hojas en escama y listones cruzados"""
    a, b = V(a), V(b); L = (b - a).length; d = (b - a) / L; u = V((0, 0, 1)); w = d.cross(u); n = 12 if not N.L else 6; m = max(4, round(L / .085)) if not N.L else 1; A = []
    for i in range(m + 1):
        t = i / m; k = []
        for j in range(n): th = TAU * j / n; q = r * (1 if N.L else (.92 + .10 * ((i + j) % 2)) * (1.10 if i % 11 in (5, 6) else 1) * (.80 if i in (0, m) else 1)); k.append(a + d * L * t + (u * math.sin(th) + w * math.cos(th)) * q)
        A.append(k)
    def c(p, no): t = (p - a).dot(d) / L * m; return por(color, .78 if round(t) % 11 in (5, 6) else (.9 + .16 * (round(t) % 2)))
    x = anillos(A, True, True, True); N.pon(x, 'piedra', c if not N.L else color, liso=True)


def rustico(N, dx, dy, z0, z1, color):
    """Zócalo de sillar almohadillado: el paño de cada piedra sale a golpes de cincel"""
    if N.L: return N.pon(caja(dx, dy, z1 - z0), 'piedra', color, mover(z=z0))
    r = N.r; h = z1 - z0; filas = 2; N.pon(caja(dx - .16, dy - .16, h - .01), 'piedra', por(color, .45), mover(z=z0))
    for lado, (a, b) in enumerate(((dx, dy), (dy, dx), (dx, dy), (dy, dx))):
        for f in range(filas):
            n = round(a / .82); cs = [-a / 2 + a * k / n + (r.uniform(-.09, .09) + (.18 if f else 0) if 0 < k < n else 0) for k in range(n + 1)]
            for p, q in zip(cs, cs[1:]):
                p, q = p + .008, q - .008; za, zb = z0 + h * f / filas + .006, z0 + h * (f + 1) / filas - .006; nx = max(3, round((q - p) / .25)); nz = 2; x = bmesh.new(); s_ = r.uniform(0, 90); G = []
                for i in range(nz + 1):
                    G.append([])
                    for j in range(nx + 1): orl = i in (0, nz) or j in (0, nx); G[-1].append(x.verts.new((p + (q - p) * j / nx, -b / 2 + (.045 if orl else -.030 - .035 * noise.noise(V((j * 1.3 + s_, i * 1.7, s_)))), za + (zb - za) * i / nz)))
                [x.faces.new((G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j])) for i in range(nz) for j in range(nx)]; k = r.uniform(.84, 1.12); N.pon(x, 'piedra', por(color, k), giro(90 * lado))


def maceton(N, x, y, z, barro, hoja):
    r = N.r; s = r.uniform(.94, 1.06); n = 6 if N.L else 12; N.pon(torno([(.20 * s, 0), (.30 * s, .46), (.36 * s, .47), (.37 * s, .57), (.31 * s, .57), (.29 * s, .50)] if not N.L else [(.2, 0), (.35, .55), (.0, .55)], n), 'piedra', barro, mover(x, y, z), liso=True)
    if not N.L: N.pon(torno([(.30, .51), (.001, .54)], n), 'piedra', srgb('#3d2c22'), mover(x, y, z))
    for i in range(5 if N.L else 11):
        a = i * 2.4 + r.random(); L = r.uniform(.42, .70); ab = r.uniform(.35, 1.0); d = V((math.cos(a), math.sin(a), 0)); w = V((-math.sin(a), math.cos(a), 0)) * (.07 if N.L else .030); b = bmesh.new(); P = [(d * .05 + V((0, 0, .50)), .8), (d * (.05 + L * ab * .35) + V((0, 0, .50 + L * .62)), 1), (d * (.05 + L * ab * .85) + V((0, 0, .50 + L * (1.0 - .45 * ab))), .15)]; R = [(b.verts.new(p - w * k), b.verts.new(p + w * k)) for p, k in P]
        for p, q in zip(R, R[1:]): b.faces.new((p[0], p[1], q[1], q[0]))
        k = r.uniform(.75, 1.25); N.pon(b, 'piedra', lambda p, no, k=k: por(hoja, k * (.55 + .7 * paso(.5, 1., p.z - z))), mover(x, y, z), liso=True)


def morelos(N):
    """Frente a -Y, como el caballo. Alturas del monumento real medidas en foto: 6.8 m de cantera"""
    from estatuas import TABLERO, PISO_CABALLO
    ROSA, HONDA, CLARA = srgb('#dbbcae'), srgb('#c2a295'), srgb('#e6cdc0'); L = N.L; q = lambda c: (lambda p, n: mezcla(c, por(c, .70), max(0, .9 * ruido(p.x * .9, p.y * .9 + 7, p.z * .7)) * .8))
    N.pon(caja(7.8, 9.4, .5), 'piedra', HONDA, mover(z=-.5)); rustico(N, 7.8, 9.4, 0, .60, HONDA); corrida(N, 3.9, 4.7, [(.02, .60), (.05, .62), (.05, .70), (.03, .72), (-1.3, .72)], por(ROSA, .92))
    sillares(N, 5.9, 7.3, .72, 1.12, q(ROSA), .02, .10, 1.45); N.pon(caja(5.4, 6.8, .39), 'piedra', HONDA, mover(z=.72))
    corrida(N, 2.0, 2.9, [(.06, 1.12), (.06, 1.26), (.03, 1.30), (0, 1.34), (0, 1.47), (-.3, 1.47)], ROSA)
    # cuerpo de la dedicatoria
    for z0, z1 in ((1.47, 1.98), (1.98, 2.44)): sillares(N, 3.5, 5.3, z0, z1, q(CLARA), .008, .07, 1.2)
    corrida(N, 1.75, 2.65, [(0, 2.40), (.05, 2.43), (.05, 2.50), (.03, 2.52), (-1.2, 2.52)], ROSA)
    if not L:
        for g in (0, 180):      # tarjas con orejas, lisas: la inscripción real no se alcanza a leer en las fotos
            T = giro(g) @ mover(0, -2.65, 1.70); N.pon(caja(1.9, .05, .52, .012), 'piedra', por(ROSA, .82), T)
            for a, b, x, z in ((1.96, .05, 0, -.03), (1.96, .05, 0, .50), (.05, .58, -.98, -.03), (.05, .58, .93, -.03)): N.pon(caja(a if a > .1 else .05, .10, b if a < .1 else .05, .012), 'piedra', CLARA, T @ mover(x + (.025 if x else 0), -.01, z))
            for s in (1, -1): N.pon(caja(.16, .08, .22, .012), 'piedra', CLARA, T @ mover(s * 1.05, 0, .15))
    # pedestales de las alegorías y guirnalda que ciñe el arranque
    for s in (1, -1):
        T = giro(0 if s > 0 else 180)
        for a, b, z0, z1 in ((1.56, 1.16, 2.52, 2.62), (1.44, 1.08, 2.62, 3.07)): N.pon(caja(a, b, z1 - z0, 0 if L else .014), 'piedra', q(CLARA), T @ mover(0, -2.04 + (.04 if z0 < 2.6 else 0), z0))
        for t in (1, -1): guirnalda(N, (t * .80, s * 1.70, 2.70), (t * 1.18, s * 1.70, 2.70), .165, ROSA)
        guirnalda(N, (s * 1.10, -1.84, 2.70), (s * 1.10, 1.84, 2.70), .165, ROSA)
    # dado: basa, fuste de sillares, tableros, friso con coronas y cornisa
    corrida(N, .925, 1.525, [(.20, 2.52), (.20, 2.90), (.17, 2.95), (.17, 3.02), (.13, 3.08), (.07, 3.12), (.05, 3.20), (0, 3.26), (0, 3.30)] if not L else [(.2, 2.52), (.2, 2.95), (0, 3.26)], ROSA)
    zs = np.linspace(3.30, 5.62, 6)
    if L: N.pon(caja(1.85, 3.05, 2.8), 'piedra', ROSA, mover(z=3.28))
    else:
        for i, (a, b) in enumerate(zip(zs, zs[1:])): sillares(N, 1.85, 3.05, a, b, q(ROSA), .008, .08, .95 if i % 2 else .62)
        N.pon(caja(1.62, 2.82, 2.4), 'piedra', por(HONDA, .5), mover(z=3.28))
        for s in (1, -1):      # marco del relieve
            T = giro(90 * s) @ mover(0, -.925, 3.44); a, h = TABLERO
            for dx, dz, x, z in ((a + .22, .11, 0, -.11), (a + .22, .11, 0, h), (.11, h, -a / 2 - .055, 0), (.11, h, a / 2 + .055, 0)): N.pon(caja(dx, .14, dz, .014), 'piedra', CLARA, T @ mover(x, 0, z))
    corrida(N, .925, 1.525, [(0, 5.62), (.05, 5.65), (.05, 5.71), (.015, 5.73), (.015, 6.10), (.05, 6.12), (.07, 6.18)] if not L else [(0, 5.62), (.03, 6.15)], CLARA)
    corrida(N, .925, 1.525, [(.07, 6.18), (.12, 6.20), (.14, 6.26), (.22, 6.33), (.24, 6.35), (.24, 6.46), (.27, 6.48), (.31, 6.55), (.31, 6.59), (.10, 6.63)] if not L else [(.03, 6.15), (.25, 6.35), (.31, 6.58), (.1, 6.63)], ROSA)
    N.pon(caja(2.06, 3.26, .02), 'piedra', HONDA, mover(z=6.62)); N.pon(caja(1.72, 3.24, PISO_CABALLO - 6.63 - .05, 0 if L else .012), 'piedra', ROSA, mover(z=6.63)); N.pon(caja(1.50, 3.04, .05, 0 if L else .008), 'piedra', srgb('#6f6863'), mover(z=PISO_CABALLO - .05))
    if not L:
        for g, D, xs in ((0, 1.54, (-.40, .40)), (180, 1.54, (-.40, .40)), (90, .94, (-1.05, -.35, .35, 1.05)), (270, .94, (-1.05, -.35, .35, 1.05))):
            for x in xs: corona(N, giro(g) @ mover(x, -D, 5.915), .115, CLARA)
    for x, y, z in ((3.35, 4.15, .72), (3.35, 0, .72), (2.42, 3.1, 1.12)):
        for a in (1, -1):
            for b in ((1, -1) if y else (1,)): maceton(N, x * a, y * b, z, srgb('#d08a62'), srgb('#86a552'))


# ------------------------------------------------------------------ pedestales y fuentes de los jardines
def lama(c, fuerza=.8):
    """Manchas de humedad que oscurecen la cantera desde abajo y a vetas"""
    return lambda p, n: mezcla(c, por((c[0] * .92, c[1], c[2] * .95), .60), fuerza * max(max(0, ruido(p.x * 1.3, p.y * 1.3 + 7, p.z * .8) * 1.3), .75 * paso(.55, -.1, p.z)))


def pedestal(N):
    """El de Don Vasco y Cervantes: gradas, basa, dado con tablero y placa oscura, y cornisa. 2.2 m, corona de 1.62"""
    ROSA, HONDA, CLARA = srgb('#dccabd'), srgb('#bfaca0'), srgb('#e8d9cd'); L = N.L
    for a, z0, z1 in ((2.7, -1.1, .16), (2.3, .16, .34)): N.pon(caja(a, a, z1 - z0, 0 if L else .02), 'piedra', lama(HONDA), mover(z=z0)) if L else (sillares(N, a, a, z0, z1, lama(HONDA), .014, .10, .9), N.pon(caja(a - .06, a - .06, z1 - z0 - .012), 'piedra', por(HONDA, .5), mover(z=z0)))      # el macizo cierra la vista por las juntas
    corrida(N, .70, .70, [(.24, .34), (.24, .50), (.21, .52), (.20, .57), (.13, .61), (.06, .64), (.04, .68), (0, .70)] if not L else [(.24, .34), (.22, .54), (0, .70)], lama(ROSA)); N.pon(caja(1.88, 1.88, .02), 'piedra', HONDA, mover(z=.33))
    if L: N.pon(caja(1.4, 1.4, 1.24), 'piedra', ROSA, mover(z=.68))
    else:
        N.pon(caja(1.30, 1.30, 1.24), 'piedra', por(ROSA, .82), mover(z=.68))
        for g in range(4):      # marco que deja hundido el tablero
            T = giro(90 * g) @ mover(0, -.66, .69)
            for dx, dz, x, z in ((1.40, .15, 0, 0), (1.40, .15, 0, 1.08), (.17, .93, -.615, .15), (.17, .93, .615, .15)): N.pon(caja(dx, .08, dz, .012), 'piedra', lama(por(CLARA, N.r.uniform(.93, 1.05)), .6), T @ mover(x, 0, z))
            for dx, dz, x, z in ((.98, .025, 0, .19), (.98, .025, 0, 1.015), (.025, .85, -.48, .19), (.025, .85, .48, .19)): N.pon(caja(dx, .03, dz, .006), 'piedra', ROSA, T @ mover(x, 0, z))
    N.pon(caja(.70, .03, .46, 0 if L else .008), 'piedra', srgb('#2b2927'), mover(0, -.665 if not L else -.71, 1.08))
    corrida(N, .70, .70, [(0, 1.90), (.03, 1.92), (.03, 1.96), (.05, 1.98), (.11, 2.03), (.13, 2.04), (.13, 2.10), (.15, 2.12), (.15, 2.17), (.11, 2.20), (-.7, 2.20)] if not L else [(0, 1.90), (.13, 2.05), (.15, 2.2), (-.7, 2.2)], CLARA)


def pedestal_alto(N):
    """El de Cuauhtémoc: fuste ochavado que se adelgaza, faja labrada en grecas y gradas de ocho lados. 5.3 m, corona de 1.3"""
    ROSA, HONDA, CLARA = srgb('#d9c5b7'), srgb('#b8a497'), srgb('#e5d4c7'); L = N.L; F = math.pi / 8; pz = lambda P, c, **k: N.pon(torno(P, 8, fase=F, **k), 'piedra', c)
    for r, z0, z1 in ((2.5, -1.1, .22), (2.05, .22, .44), (1.62, .44, .66)): pz([(r, z0), (r, z1 - .02), (r - .02, z1), (.4, z1)], lama(HONDA))
    pz([(1.25, .66), (1.25, .98), (1.20, 1.03), (1.12, 1.06), (1.08, 1.14)], lama(ROSA)); zs = np.linspace(1.14, 4.30, 7); R = lambda z: 1.05 - .33 * (z - 1.14) / 3.16
    for a, b in zip(zs, zs[1:]):
        if L: pz([(R(a), a), (R(b), b)], ROSA)
        else: k = N.r.uniform(.90, 1.08); pz([(R(a) - .02, a), (R(a), a + .02), (R(b), b - .02), (R(b) - .02, b)], lama(por(ROSA, k)))
    pz([(.72, 4.30), (.78, 4.33), (.78, 4.40), (.74, 4.42), (.74, 4.92), (.80, 4.95), (.88, 5.03), (.90, 5.05), (.90, 5.20), (.86, 5.24), (.86, 5.30), (.02, 5.30)], CLARA)
    if L: return
    ap = .74 * math.cos(F)
    for g in range(8):
        T = giro(45 * g) @ mover(0, -ap, 4.67)
        for i in range(4): x = -.21 + .14 * i; s = 1 if i % 2 else -1; N.pon(caja(.17, .06, .045, .008), 'piedra', ROSA, T @ mover(x, 0, 0) @ giro(52 * s, 'Y') @ mover(z=-.022))
        for z in (-.205, .16): N.pon(caja(.56, .05, .045, .008), 'piedra', ROSA, T @ mover(0, 0, z))


def copa(N, r, z, color, n=22):
    """Taza gallonada: gajos por fuera, labio redondo y fondo cóncavo"""
    m = 1 if N.L else 6; k = 16 if N.L else n * m; b = anillos([[(q * (1 + g * (abs(math.cos(a * n / 2)) - .5)) * math.sin(a), -q * (1 + g * (abs(math.cos(a * n / 2)) - .5)) * math.cos(a), z + h * r) for a in (TAU * i / k for i in range(k))] for q, h, g in ([(r * .20, -.50, 0), (r * .30, -.47, .05), (r * .62, -.36, .10), (r * .88, -.18, .10), (r * .97, -.07, .06), (r * .96, -.04, 0), (r * 1.02, -.02, 0), (r * 1.04, .02, 0), (r * 1.01, .055, 0), (r * .94, .05, 0), (r * .88, -.04, 0), (r * .2, -.16, 0)] if not N.L else [(r * .2, -.5, 0), (r * .9, -.16, 0), (r * 1.03, .02, 0), (r * .92, .05, 0), (r * .2, -.1, 0)])]); N.pon(b, 'piedra', color, liso=True)


def _fuente(N, R, tazas, n):
    ROSA, CAFE, HUMO = srgb('#decbbe'), srgb('#bcaaa0'), srgb('#b7aea3'); L = N.L; mj = lambda c: moja(c, 1, -.1, .5)
    arcos = lambda P, k, c, **o: hilada(N, P, k, c, **({**o, 'lados': 22} if L else o)); T = .66
    arcos([(R + .62, -.9), (R + .62, .07), (R + .58, .10), (R + .02, .10)], n, por(CAFE, .9), fase=.04)      # andén
    if L: arcos([(R, .08), (R, T - .16), (R + .10, T - .08), (R + .04, T), (R - .36, T), (R - .40, .3)], 1, ROSA)
    else:
        N.pon(torno([(R - .10, .09), (R - .10, T - .03)], 36), 'piedra', por(CAFE, .5)); arcos([(R + .06, .10), (R + .06, .19), (R, .23), (R - .14, .23)], n, por(ROSA, .85)); arcos([(R, .23), (R, T - .19)], n, ROSA, fase=.09, tono=.14, tinte=CAFE)
        arcos([(R - .14, T - .19), (R, T - .19), (R + .05, T - .175), (R + .11, T - .13), (R + .13, T - .075), (R + .10, T - .02), (R + .04, T), (R - .32, T), (R - .36, T - .03), (R - .36, .12)], n, ROSA, fase=.03, tono=.10, tinte=CAFE)
    N.pon(torno([(R - .3, .13), (.3, .13)][::-1], 24), 'piedra', por(HUMO, .5))
    # pila central: dado, balaustre y tazas
    N.pon(caja(.92, .92, .82, 0 if L else .025), 'piedra', mj(CAFE)); corrida(N, .40, .40, [(.10, .82), (.12, .86), (.12, .93), (.06, .97), (-.2, .98)] if not L else [(.1, .82), (.12, .93), (-.2, .98)], ROSA)
    if not L:
        for g in range(4): N.pon(torno([(.17, 0), (.17, .03), (.12, .045), (.09, .02), (.001, .05)], 16), 'piedra', HUMO, giro(90 * g) @ mover(0, -.455, .66) @ giro(90, 'X'), liso=True)
    z = .96; esc = 1.
    for i, r in enumerate(tazas):
        h = (.60 if i == 0 else .46); q = .30 * esc; P = [(q * .9, 0), (q * .9, .05), (q * .62, .10), (q * .58, .16), (q * .92, .30), (q * 1.0, .40), (q * .84, .55), (q * .52, .72), (q * .46, .80), (q * .66, .85), (q * .66, .90), (q * .5, .94), (q * .55, 1.0)]; N.pon(torno([(a, z + b * h) for a, b in (P if not L else P[::3])], 20 if not L else 8), 'piedra', mj(HUMO), liso=True); z += h + r * .42; copa(N, r, z, mj(ROSA if i == 0 else HUMO), 22 if i == 0 else 16); z -= r * .16; esc *= .62
    P = [(.10, 0), (.12, .06), (.07, .12), (.06, .20), (.11, .28), (.13, .36), (.10, .45), (.04, .52), (.05, .57), (.001, .62)]; N.pon(torno([(a, z + b) for a, b in P], 14 if not L else 6), 'piedra', HUMO, liso=True)


def fuente(N): _fuente(N, 3.75, (.86,), 26)                 # la del Jardín de las Rosas: brocal ancho y una taza chica
def fuente_chica(N): _fuente(N, 2.35, (.98, .50), 18)      # la de plazuelas y patios: dos tazas
