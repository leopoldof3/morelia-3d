"""Mariposa, búho y xoloitzcuintle: caras planas de lámina doblada, con canto y costuras. Se definen en ejes del visor (x, y arriba, z al frente)."""
from comun import *
from cartas import a_px, T
from mathutils.geometry import delaunay_2d_cdt
import json
HOJAS = {}      # carta -> polígonos, para que pinta.py sepa dónde caen los dobleces


def solido(caras, espejo=False):
    """caras: listas de puntos (x, y, z) del visor. espejo agrega la mitad de x negativa."""
    b = bmesh.new(); vs = {}
    def v(p):
        k = tuple(round(c, 4) for c in p)
        if k not in vs: vs[k] = b.verts.new((k[0], -k[2], k[1]))
        return vs[k]
    for f in caras:
        for s in ((1, -1) if espejo else (1,)):
            q = [v((p[0] * s, p[1], p[2])) for p in f]; q = [x for i, x in enumerate(q) if x is not q[i - 1]]
            if len(set(q)) == len(q) > 2 and not b.faces.get(q): b.faces.new(q)
    bmesh.ops.triangulate(b, faces=b.faces); bmesh.ops.recalc_face_normals(b, faces=b.faces)
    # caras casi planas vuelven a ser una sola hoja
    bmesh.ops.dissolve_limit(b, angle_limit=math.radians(1.2), verts=b.verts, edges=b.edges); return b


def perfil(P, dentro=()):
    """Sólido simétrico a partir de un perfil lateral [(X, Y, medio ancho)] y dobleces interiores; X hacia adelante"""
    n = len(P); Q = [V(p[:2]) for p in (*P, *dentro)]; W = [p[2] for p in (*P, *dentro)]; r = delaunay_2d_cdt(Q, [(i, (i + 1) % n) for i in range(n)], [list(range(n))], 1, 1e-5); caras = []
    for f in r[2]:
        for s in (1, -1): caras.append([(s * W[i], Q[i].y, Q[i].x) for i in f])
    for i in range(n): j = (i + 1) % n; caras.append([(W[i], Q[i].y, Q[i].x), (W[j], Q[j].y, Q[j].x), (-W[j], Q[j].y, Q[j].x), (-W[i], Q[i].y, Q[i].x)])
    return caras


def viste(N, b, carta, canto=.011, parte=False):
    """carta(p, n) -> (nombre, u, v) en ejes del visor; decide por cara"""
    if parte: bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0))      # las cartas se doblan en x = 0
    b.normal_update(); L = b.loops.layers.uv.new('UVMap')
    for f in b.faces:
        if not N.L:
            for e in [carta(V((l.vert.co.x, l.vert.co.z, -l.vert.co.y)), V((f.normal.x, f.normal.z, -f.normal.y))) for l in f.loops][:1]: HOJAS.setdefault(e[0], []).append([carta(V((l.vert.co.x, l.vert.co.z, -l.vert.co.y)), V((f.normal.x, f.normal.z, -f.normal.y)))[1:] for l in f.loops])
    if not N.L: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.is_manifold and e.calc_face_angle(0) > .02], offset=canto, segments=2, profile=.6, affect='EDGES', clamp_overlap=True); b.normal_update()
    for f in b.faces:
        n = V((f.normal.x, f.normal.z, -f.normal.y))
        for l in f.loops: p = l.vert.co; c, u, v = carta(V((p.x, p.z, -p.y)), n); x, y = a_px(c, u, v); l[L].uv = (x / T, y / T)
    N.pon(b, 'pintado', lambda p, n: (1, 1, 1), uv='propia', liso=False)


def mariposa(N):
    zc = lambda x: -.24 * abs(x); t = lambda x: .20 - .045 * abs(x); f = lambda x, y, k: (x, y, zc(x) + k * t(x))
    G, H, A, B, B2, C, D = (.03, 1.24), (.30, 1.76), (1.70, 3.04), (2.20, 2.99), (2.18, 2.66), (1.20, 1.33), (.94, 1.24); aro = [G, H, A, B, B2, C, D]; a = {p: f(*p, .5) for p in aro}; z = {p: f(*p, -.5) for p in aro}
    H1, A1, B1 = f(.40, 1.62, 1.05), f(1.72, 2.86, 1.05), f(2.06, 2.83, 1.05); O, R, Cb = (.02, 1.30, -.36), f(1.88, 2.84, -1.5), f(1.02, 1.42, -1.45)
    ala = [[a[H], a[A], A1, H1], [a[A], a[B], B1, A1], [a[B], a[B2], B1], [H1, A1, B1, a[B2], a[C]], [H1, a[C], a[D], a[G]], [a[G], a[H], H1], [z[H], z[A], R, O], [z[A], z[B], R], [z[B], z[B2], R], [R, z[B2], z[C], Cb], [O, R, Cb], [Cb, z[C], z[D]], [O, Cb, z[D], z[G]], [z[G], z[H], O]] + [[a[p], a[q], z[q], z[p]] for p, q in zip(aro, aro[1:] + aro[:1])]
    D2, D3, E, F, G2 = (.90, 1.19), (1.02, 1.09), (.44, .13), (.15, .13), (.03, 1.17); aro = [G2, D2, D3, E, F]; a = {p: f(*p, .55) for p in aro}; z = {p: f(*p, -.55) for p in aro}; g = [f(.12, 1.06, 1.), f(.84, 1.06, .95), f(.38, .26, .8)]; Ob, Eb = (.03, 1.12, -.33), f(.40, .32, -1.3)
    baja = [[a[G2], a[D2], g[1], g[0]], [a[D2], a[D3], g[1]], [a[D3], a[E], g[2], g[1]], [a[E], a[F], g[2]], [a[F], a[G2], g[0], g[2]], [g[0], g[1], g[2]], [Ob, z[D2], z[D3], Eb], [z[D3], z[E], Eb], [z[E], z[F], Eb], [z[F], z[G2], Ob, Eb], [z[G2], z[D2], Ob]] + [[a[p], a[q], z[q], z[p]] for p, q in zip(aro, aro[1:] + aro[:1])]
    c = [(.10, 1.22, .10), (.12, .84, .16), (.0, 1.20, .24), (.0, .80, .36), (.0, .02, .05), (.10, 1.22, -.12), (.11, .80, -.10), (.0, 1.22, -.2), (.0, .8, -.18), (.0, .02, -.03), (.02, .03, .01)]
    cuerpo = [[c[2], c[0], c[1], c[3]], [c[3], c[1], c[10], c[4]], [c[0], c[5], c[6], c[1]], [c[1], c[6], c[10]], [c[5], c[7], c[8], c[6]], [c[6], c[8], c[9], c[10]], [c[2], c[7], c[5], c[0]], [c[4], c[10], c[9]]]
    def carta(p, n):
        if abs(n.z) > .42: return ('mariposa_frente' if n.z > 0 else 'mariposa_atras', abs(p.x), p.y)
        return ('mariposa_canto', p.z, p.y if abs(n.x) > abs(n.y) else abs(p.x) * 1.3)
    for q in (ala, baja): viste(N, partes(solido(q, True)), carta)
    viste(N, solido(cuerpo, True), carta)
    # bastidor de tubo cuadrado apoyado en el suelo
    bl = (.80, .80, .78)
    for a_, b_ in (((-1.55, .30), (1.55, .30)), ((-1.45, .28), (0, -.95)), ((1.45, .28), (0, -.95)), ((0, .30), (0, -.95))):
        d = V((b_[0] - a_[0], b_[1] - a_[1], 0)); N.pon(caja(d.length, .07, .07, 0 if N.L else .006), 'taller', bl, mover((a_[0] + b_[0]) / 2, -(a_[1] + b_[1]) / 2) @ M.Rotation(math.atan2(-d.y, d.x), 4, 'Z'), 'pintura')
    if not N.L: [N.pon(tubo([(s * .27, .06, .05), (s * .27, .10, .30)], .03, 6), 'taller', bl, uv='propia', liso=True) for s in (-1, 1)]


def partes(b): return b


def buho(N):
    E, T_, K, Q = (1.28, 3.0, .12), (0, 2.965, .0), (0, 2.14, 1.02), (1.05, 2.24, .52); J, Qs, W, Me, B, No = (0, 2.06, .74), (1.02, 2.15, .42), (1.32, 1.40, .02), (0, 1.16, .92), (.78, 0, .40), (0, 0, .60); S, P, P0, Bb, Nb = (0, 2.74, -.74), (.90, 1.52, -.82), (0, 1.50, -.95), (.60, 0, -.42), (0, 0, -.50)
    q = [[E, T_, K], [E, K, Q], [K, J, Qs, Q], [J, Qs, Me], [Qs, W, Me], [Me, W, B], [Me, B, No], [Q, Qs, W], [E, Q, W], [E, W, P], [E, P, S], [E, S, T_], [S, P, P0], [P, W, Bb], [W, B, Bb], [P, Bb, Nb, P0], [No, B, Bb, Nb]]
    def carta(p, n):
        if abs(n.x) > .80 and n.y < .5: return ('buho_lado', p.z, p.y)
        return ('buho_frente' if n.z > -.12 else 'buho_atras', abs(p.x), p.y)
    viste(N, solido(q, True), carta, .013)


def xolo(N):
    cuerpo = perfil([(-1.21, 1.61, .15), (.10, 1.64, .17), (.62, 1.36, .24), (.83, .97, .20), (.58, .56, .24), (.14, .44, .15), (-.51, .27, .13), (-.92, .60, .32), (-1.52, .72, .30)], [(-1.12, 1.02, .53), (.34, 1.02, .55), (-.42, .92, .47)])
    cabeza = perfil([(.02, 1.42, .20), (.12, 1.68, .17), (.60, 2.31, .17), (.96, 2.30, .16), (1.14, 2.16, .15), (1.59, 2.14, .11), (1.60, 1.98, .12), (1.565, 1.80, .10), (1.14, 1.77, .15), (1.43, 1.61, .08), (1.07, 1.53, .14), (.89, 1.40, .20), (.80, 1.00, .24), (.30, .98, .30)], [(.86, 1.93, .33), (.46, 1.50, .40), (1.20, 1.96, .20)])
    cola = perfil([(-1.21, 1.58, .12), (-1.01, 2.12, .05), (-.91, 2.22, .02), (-.87, 1.62, .12)], [(-1.02, 1.72, .15)])
    def pata(ex, cr, w0, w1):
        """ex: contorno lateral de la cara externa; cr: doblez central"""
        o = [(w0[k] if y > .4 else w1, y, x) for k, (x, y) in enumerate(ex)]; i = [(.14 if y > .4 else .24, y, x) for x, y in ex]; c = (cr[2], cr[1], cr[0]); n = len(ex)
        return [[o[k], o[(k + 1) % n], c] for k in range(n)] + [i] + [[o[k], o[(k + 1) % n], i[(k + 1) % n], i[k]] for k in range(n)]
    atras = pata([(-1.52, .74), (-1.16, 1.0), (-.84, .80), (-.97, 0), (-1.42, 0)], (-1.18, .52, .57), (.31, .535, .42), .45); frente = pata([(.02, .92), (.34, 1.03), (.82, .98), (.80, 0), (.52, 0)], (.52, .62, .565), (.46, .555, .24), .45)
    oreja = [[(.13, 1.66, .14), (.30, 2.20, .33), (.24, 2.78, .69)], [(.30, 2.20, .33), (.17, 2.31, .62), (.24, 2.78, .69)], [(.17, 2.31, .62), (.05, 2.12, .44), (.24, 2.78, .69)], [(.05, 2.12, .44), (.13, 1.66, .14), (.24, 2.78, .69)], [(.13, 1.66, .14), (.30, 2.20, .33), (.17, 2.31, .62), (.05, 2.12, .44)]]
    def carta(p, n):
        if abs(n.x) > .40: return ('xolo_lado', p.z, p.y)
        return ('xolo_lomo', abs(p.x), p.z) if abs(n.y) > abs(n.z) else ('xolo_pecho', abs(p.x), p.y)
    for q, e in ((cuerpo, 0), (cabeza, 0), (cola, 0), (atras, 1), (frente, 1), (oreja, 1)): viste(N, solido(q, bool(e)), carta, parte=not e)


def guarda_hojas(ruta): json.dump(HOJAS, open(ruta, 'w'))
