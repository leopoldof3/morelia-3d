"""Vehículos de Morelia 3D. Genera autos.glb y autos-web.glb junto a este archivo.

  ~/herramientas-3d/bin/blender -b -P autos.py

Cada vehículo sale en tres niveles: de cerca (2: juntas hundidas, faros con fondo, rines, interior y
conductor), medio (1) y lejos (0). El color por vértice guarda oclusión (R) y a qué eje gira (G: 1 delantero, .5 trasero).

Se modela en el espacio del visor (glTF): +x frente, +y arriba, +z lado derecho, piso en y=0.
La carrocería es una malla continua por columnas (planta) y renglones (altura); vidrios, luces,
parrillas y juntas de puerta se recortan sobre esa malla, así que no hay calcas encimadas.
"""
import bpy, bmesh, math, os, subprocess, sys
from mathutils import Vector as V3
from mathutils.bvhtree import BVHTree

AQUI = os.path.dirname(os.path.abspath(__file__))
# nombre: (color sRGB, metalicidad, rugosidad)
MATERIALES = {
    'tinte': ('#ffffff', 0, .32), 'vidrio': ('#1f2a31', 0, .06), 'llanta': ('#1c1b1c', 0, .9),
    'metal': ('#b4b8bb', .85, .3), 'plastico': ('#26272a', 0, .6), 'faro': ('#f4f1e4', 0, .12),
    'calavera': ('#b3211c', 0, .18), 'placa': ('#f1efe9', 0, .4), 'interior': ('#121214', 0, .95),
    'rin': ('#a9adb0', .8, .32), 'disco': ('#77797b', .8, .45), 'mica': ('#dfe6ea', 0, .05), 'fondo': ('#c9cdd0', .9, .22),
    'direccional': ('#d8741c', 0, .2), 'forro': ('#8b877f', 0, .9), 'asiento': ('#35353a', 0, .85), 'pelo': ('#1a1310', 0, .8), 'casco': ('#a83232', 0, .3),
    'cinta': ('#6e1f2b', 0, .3), 'cinta2': ('#e3b021', 0, .3),
    'piel': ('#9a6544', 0, .7), 'pantalon': ('#2b3548', 0, .9), 'ropa': ('#ffffff', 0, .85),
}
NOMBRES = list(MATERIALES)
LARGOS = dict(sedan=4.3, compacto=3.7, pickup=5.1, combi=4.9, camion=9.6, moto=1.9, suv=4.4, van=4.9, taxi=4.3, vocho=4.0)
TOPES = (400, 2500, 12000)
SUELTAS = ('pieza', 'rueda', 'persona')   # no se funden con la carrocería ni se reducen

# ---------------------------------------------------------------- curvas y polígonos 2D

def curva(pts):
    """Interpolación cúbica monótona (PCHIP) por puntos (x, y)."""
    pts = sorted(pts)
    X, Y = [p[0] for p in pts], [p[1] for p in pts]
    n = len(X)
    if n == 1: return lambda x: Y[0]
    h = [X[i + 1] - X[i] for i in range(n - 1)]
    d = [(Y[i + 1] - Y[i]) / h[i] for i in range(n - 1)]
    m = [d[0]] + [0.] * (n - 2) + [d[-1]]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    def f(x):
        if x <= X[0]: return Y[0]
        if x >= X[-1]: return Y[-1]
        i = max(k for k in range(n - 1) if X[k] <= x)
        t = (x - X[i]) / h[i]
        return ((1 + 2 * t) * (1 - t) ** 2 * Y[i] + t * (1 - t) ** 2 * h[i] * m[i]
                + t * t * (3 - 2 * t) * Y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1])
    return f

def envolvente(p):
    p = sorted(set((round(a, 6), round(b, 6)) for a, b in p))
    def medio(q):
        s = []
        for c in q:
            while len(s) > 1 and (s[-1][0] - s[-2][0]) * (c[1] - s[-2][1]) - (s[-1][1] - s[-2][1]) * (c[0] - s[-2][0]) <= 1e-10: s.pop()
            s.append(c)
        return s
    return medio(p)[:-1] + medio(p[::-1])[:-1]          # sentido antihorario

def recorta(p, q, n):
    """Parte del polígono p donde (x - q)·n <= 0."""
    r, d = [], [(a - q[0]) * n[0] + (b - q[1]) * n[1] for a, b in p]
    for i in range(len(p)):
        j = (i + 1) % len(p)
        if d[i] <= 0: r.append(p[i])
        if d[i] * d[j] < 0:
            t = d[i] / (d[i] - d[j])
            r.append((p[i][0] + (p[j][0] - p[i][0]) * t, p[i][1] + (p[j][1] - p[i][1]) * t))
    return r

def lados(p):
    for i, a in enumerate(p):
        b = p[(i + 1) % len(p)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        if l > 1e-7: yield a, (dy / l, -dx / l)

def encoge(p, d):
    p = envolvente(p); r = p
    for a, n in lados(p):
        r = recorta(r, (a[0] - n[0] * d, a[1] - n[1] * d), n)
        if len(r) < 3: return []
    return r

FINURA = 2   # nivel que se está modelando: las esquinas redondas se afinan con él
def redondea(p, r, n=2):
    p = envolvente(p); s = []; n = min(n, FINURA) or 1
    for i, b in enumerate(p):
        a, c = p[i - 1], p[(i + 1) % len(p)]
        la, lc = math.dist(a, b), math.dist(c, b)
        k = min(r, la * .45, lc * .45)
        q0 = (b[0] + (a[0] - b[0]) * k / la, b[1] + (a[1] - b[1]) * k / la)
        q1 = (b[0] + (c[0] - b[0]) * k / lc, b[1] + (c[1] - b[1]) * k / lc)
        for j in range(n + 1):
            t = j / n
            s.append(tuple((1 - t) ** 2 * q0[m] + 2 * t * (1 - t) * b[m] + t * t * q1[m] for m in (0, 1)))
    return envolvente(s)

def area(p): return abs(sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))) / 2

# ---------------------------------------------------------------- malla con normales propias

def normales(V, F, ang):
    """Normal por esquina, ponderada por área y ángulo; el canto se marca donde el pliegue pasa de `ang`."""
    N, A = [], []
    for f, _ in F:
        n = V3((0, 0, 0))
        for i in range(len(f)): n += V[f[i - 1]].cross(V[f[i]])
        A.append(n.length); N.append(n.normalized() if n.length > 1e-12 else V3((0, 1, 0)))
    lim, por = math.cos(math.radians(ang)), {}
    for k, (f, _) in enumerate(F):
        for i, v in enumerate(f): por.setdefault(v, []).append((k, f[i - 1], f[(i + 1) % len(f)]))
    res = {}
    for v, l in por.items():
        padre = list(range(len(l)))
        def raiz(a):
            while padre[a] != a: a = padre[a]
            return a
        for a in range(len(l)):
            for b in range(a):
                if ({l[a][1], l[a][2]} & {l[b][1], l[b][2]}) and N[l[a][0]].dot(N[l[b][0]]) > lim: padre[raiz(a)] = raiz(b)
        suma = {}
        for a, (k, p, q) in enumerate(l):
            e, g = V[p] - V[v], V[q] - V[v]
            w = A[k] * (e.angle(g) if e.length > 1e-9 and g.length > 1e-9 else 0)
            suma[raiz(a)] = suma.get(raiz(a), V3((0, 0, 0))) + N[k] * w
        for a, (k, _, _) in enumerate(l):
            s = suma[raiz(a)]
            res[k, v] = s.normalized() if s.length > 1e-12 else N[k]
    return res

class Vehiculo:
    def __init__(self, fino):
        global FINURA
        FINURA = fino
        self.fino = fino
        self.bm = bmesh.new()
        self.nrm = self.bm.loops.layers.float_vector.new('nrm')
        self.zona = self.bm.faces.layers.int.new('zona')
        self.hoyo = self.bm.verts.layers.int.new('hoyo')
        self.zonas = {}
        self.arbol = None; self.gente = []

    def z(self, nombre): return self.zonas.setdefault(nombre, len(self.zonas) + 1)

    def mete(self, V, F, ang=38, zona='', eje=False):
        """Agrega caras [(índices, material)] o [(índices, material, zona)] soldando vértices repetidos."""
        idx, U, m = {}, [], []
        for p in V:
            k = tuple(round(c, 4) for c in p)
            if k not in idx: idx[k] = len(U); U.append(V3(p))
            m.append(idx[k])
        G, Z = [], []
        for c in F:
            f = []
            for i in c[0]:
                if m[i] not in f: f.append(m[i])
            if len(f) > 2: G.append((f, c[1])); Z.append(c[2] if len(c) > 2 else zona)
        nn = normales(U, G, ang)
        vs = [self.bm.verts.new(p) for p in U]
        for k, (f, mat) in enumerate(G):
            try: c = self.bm.faces.new([vs[i] for i in f])
            except ValueError: continue
            c.material_index = NOMBRES.index(mat); c[self.zona] = self.z(Z[k]); c.smooth = True
            for l, i in zip(c.loops, f):
                n = nn[k, i].copy()
                if eje and abs(U[i].z) < 1e-4: n.z = 0; n.normalize()
                l[self.nrm] = n
        self.bm.normal_update(); self.arbol = None

    def pieza(self, V, F, ang=38, zona='pieza', espejo=False):
        """Pieza suelta: se orienta hacia afuera y, si se pide, se repite del otro lado."""
        V = [V3(p) for p in V]
        c = sum(V, V3((0, 0, 0))) / len(V)
        s = sum(sum((V[f[i - 1]].cross(V[f[i]]) for i in range(len(f))), V3((0, 0, 0))).dot(V[f[0]] - c) for f, *_ in F)
        if s < 0: F = [(list(f)[::-1], *r) for f, *r in F]
        self.mete(V, F, ang, zona)
        if espejo: self.mete([V3((p.x, p.y, -p.z)) for p in V], [(list(f)[::-1], *r) for f, *r in F], ang, zona)

    def rayo(self, o, d):
        if self.arbol is None: self.arbol = BVHTree.FromBMesh(self.bm)
        p, n, _, _ = self.arbol.ray_cast(V3(o), V3(d))
        if p is None: raise RuntimeError(f'rayo sin carrocería: {o} {d}')
        return p, n
    def L(self, x, y): return self.rayo((x, y, 3), (0, 0, -1))[0]
    def Fr(self, z, y): return self.rayo((9, y, z), (-1, 0, 0))[0]
    def T(self, z, y): return self.rayo((-9, y, z), (1, 0, 0))[0]

    def simplifica(self, grados, zonas=True):
        bm = self.bm
        # mientras falten cortes una cara no debe cruzar de zona; las piezas sueltas nunca se funden con la carrocería
        for ed in bm.edges: ed.seam = zonas and len({f[self.zona] for f in ed.link_faces}) > 1
        x0, x1 = min(v.co.x for v in bm.verts) + .002, max(v.co.x for v in bm.verts) - .002   # las puntas fijan el largo
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(grados), use_dissolve_boundaries=False,
                                 verts=[v for v in bm.verts if x0 < v.co.x < x1], edges=[a for a in bm.edges if any(x0 < v.co.x < x1 for v in a.verts)], delimit={'MATERIAL', 'SEAM'})
        bmesh.ops.connect_verts_concave(bm, faces=bm.faces[:])
        largas = [f for f in bm.faces if len(f.verts) > 8]   # las caras enormes se cortan mejor ya en triángulos
        if largas: bmesh.ops.triangulate(bm, faces=largas, quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.normal_update(); self.arbol = None

    def corta(self, pts, d, mat, zona=None, r=0, n=2, margen=0, inset=0):
        """Recorta sobre la carrocería la silueta convexa de `pts` proyectada en la dirección `d`."""
        d = V3(d).normalized()
        a = V3((1, 0, 0)) if abs(d.y) > .9 else V3((d.z, 0, -d.x)).normalized()
        b = d.cross(a)
        P = [(V3(p).dot(a), V3(p).dot(b)) for p in pts]
        P = redondea(P, r, n) if r else envolvente(P)
        if inset: P = encoge(P, inset)
        if margen:
            self._corta(P, a, b, d, 'plastico', zona)
            P = encoge(P, margen)
        self._corta(P, a, b, d, mat, zona)

    def _corta(self, P, a, b, d, mat, zona):
        bm = self.bm
        zs = None if zona is None else {self.z(k) for k in ([zona] if isinstance(zona, str) else zona)}
        cand = []
        for f in bm.faces:
            if zs and f[self.zona] not in zs: continue
            if f.normal.dot(d) < .06: continue
            q = [(v.co.dot(a), v.co.dot(b)) for v in f.verts]
            for p, m in lados(P):
                q = recorta(q, p, m)
                if len(q) < 3: break
            if len(q) > 2 and area(q) > 1e-7: cand.append(f)
        for p, m in lados(P):
            if not cand: return []
            co, no = a * p[0] + b * p[1], a * m[0] + b * m[1]
            g = set(cand)
            for f in cand: g.update(f.edges); g.update(f.verts)
            r = bmesh.ops.bisect_plane(bm, geom=list(g), dist=2e-5, plane_co=co, plane_no=no)
            fs = {x for x in r['geom'] if isinstance(x, bmesh.types.BMFace)} | {f for f in cand if f.is_valid}
            cand = [f for f in fs if min((v.co - co).dot(no) for v in f.verts) < -4e-5 and max((v.co - co).dot(no) for v in f.verts) < 4e-5]
        if mat:
            for f in cand: f.material_index = NOMBRES.index(mat)
        bm.normal_update()
        return cand

    def junta(self, pts, d, zona=None, ancho=.013, mat='interior'):
        """Línea de puerta o cofre que sigue la polilínea: de cerca, canal hundido con cantos boleados; de media distancia ya no se ve."""
        if self.fino < 2 and ancho < .018: return
        canal = mat == 'interior' and ancho < .018
        d = V3(d).normalized()
        a = V3((1, 0, 0)) if abs(d.y) > .9 else V3((d.z, 0, -d.x)).normalized()
        b = d.cross(a)
        P = [(V3(p).dot(a), V3(p).dot(b)) for p in pts]
        for w in ((.015, .0055) if canal else (ancho,)):
            for f in self._tira(P, a, b, d, w, None if w == .015 else mat, zona):
                if w == .0055:
                    for v in f.verts: v[self.hoyo] = 1

    def _tira(self, P, a, b, d, ancho, mat, zona):
        izq, der, r = [], [], []
        for i, p in enumerate(P):
            q0, q1 = P[max(i - 1, 0)], P[min(i + 1, len(P) - 1)]
            t = V3((q1[0] - q0[0], q1[1] - q0[1], 0)).normalized()
            izq.append((p[0] - t.y * ancho / 2, p[1] + t.x * ancho / 2)); der.append((p[0] + t.y * ancho / 2, p[1] - t.x * ancho / 2))
        for i in range(len(P) - 1): r += self._corta(envolvente([izq[i], izq[i + 1], der[i + 1], der[i]]), a, b, d, mat, zona)
        return r

    def hunde(self):
        """Baja el fondo de los canales y bolea la normal de sus cantos."""
        bm, h = self.bm, self.hoyo
        vs = [v for v in bm.verts if v[h]]
        if not vs: return
        nn = {}
        for v in vs:
            n = sum((l[self.nrm] for l in v.link_loops), V3((0, 0, 0)))
            if abs(v.co.z) < 2e-4: n.z = 0
            nn[v] = n.normalized()
        oscuro = NOMBRES.index('interior'); nuevas = {}
        for e in {e for v in vs for e in v.link_edges}:
            fs = e.link_faces
            if len(fs) != 2 or not all(v[h] for v in e.verts) or (fs[0].material_index == oscuro) == (fs[1].material_index == oscuro): continue
            f = fs[0] if fs[1].material_index == oscuro else fs[1]; u = (e.verts[1].co - e.verts[0].co).normalized()
            for l in f.loops:
                if l.vert not in e.verts: continue
                n = nn[l.vert]; q = l.vert.co - f.calc_center_median(); q -= u * q.dot(u); q -= n * q.dot(n)
                if q.length > 1e-7: nuevas[l] = (n + q.normalized() * 1.1).normalized()
        for l, n in nuevas.items(): l[self.nrm] = n
        for v in vs: v.co -= nn[v] * .006; v[h] = 0
        bm.normal_update(); self.arbol = None

    def cuenca(self, zonas, d, prof=.055):
        """Vacía un faro: la cara queda como mica y detrás van el reflector y dos proyectores."""
        d = V3(d).normalized(); k = NOMBRES.index('faro'); zs = {self.z(z) for z in zonas}
        fs = [f for f in self.bm.faces if f.material_index == k and f[self.zona] in zs]
        if not fs: return
        A = sum(f.calc_area() for f in fs); c = sum((f.calc_center_median() * f.calc_area() for f in fs), V3((0, 0, 0))) / A
        vs = list({v for f in fs for v in f.verts}); num = {v: i for i, v in enumerate(vs)}; n = len(vs)
        def hondo(p): q = p - c; z = d * q.dot(d); return c + (q - z) * .84 + z * .6 - d * prof
        V = [v.co.copy() for v in vs] + [hondo(v.co) for v in vs]
        F = [([num[v] + n for v in f.verts], 'fondo') for f in fs]
        dentro = set(fs)
        for f in fs:
            for l in f.loops:
                if all(g in dentro for g in l.edge.link_faces): continue
                a, b = num[l.vert], num[l.link_loop_next.vert]
                F.append(([a, b, b + n, a + n], 'plastico'))
        for f in fs: f.material_index = NOMBRES.index('mica')
        P = [v.co - c for v in vs]; P = [p - d * p.dot(d) for p in P]
        u = max(P, key=lambda p: p.length).normalized(); u = u if u.x < 0 else -u; w = d.cross(u)
        lu = max(p.dot(u) for p in P) - min(p.dot(u) for p in P); R = min(A / lu * .40, .085)
        self.mete(V, F, 35, 'pieza')
        for s in ((-.17, .17) if lu > 3.6 * R else (0,)):
            o = c + u * lu * s - d * prof * .9
            self.pieza(*loft([aro(o, u, w, R, R, 14), aro(o + d * prof * .5, u, w, R, R, 14), aro(o + d * prof * .5, u, w, R * .84, R * .84, 14), aro(o + d * prof * .2, u, w, R * .78, R * .78, 14)], 'fondo', (False, False)), 35)
            self.pieza(*loft([aro(o + d * prof * .2, u, w, R * .78, R * .78, 14), aro(o + d * prof * .42, u, w, R * .6, R * .6, 14), aro(o + d * prof * .5, u, w, R * .25, R * .25, 14)], 'faro', (False, True)), 60)

    def refleja(self):
        """Duplica la mitad z >= 0 y suelda el eje."""
        self.hunde()
        bm, par = self.bm, {}
        for v in bm.verts[:]:
            if abs(v.co.z) < 2e-4: v.co.z = 0; par[v] = v
            else: par[v] = bm.verts.new((v.co.x, v.co.y, -v.co.z))
        for f in bm.faces[:]:
            ls = list(f.loops)[::-1]
            try: c = bm.faces.new([par[l.vert] for l in ls])
            except ValueError: continue
            c.material_index, c.smooth, c[self.zona] = f.material_index, True, f[self.zona]
            for n, l in zip(c.loops, ls):
                q = l[self.nrm]; n[self.nrm] = V3((q.x, q.y, -q.z))
        self.simplifica((13, 7, .8)[self.fino])

    def estira(self, kx, ky, kz, dy, m):
        """Cambia las proporciones de la carrocería ya cortada y de sus medidas `m`."""
        def p(c): c.x *= kx; c.y = dy + c.y * ky; c.z *= kz
        for v in self.bm.verts: p(v.co)
        for f in self.bm.faces:
            for l in f.loops: n = l[self.nrm]; l[self.nrm] = V3((n.x / kx, n.y / ky, n.z / kz)).normalized()
        for c in {id(c): c for k in ('pf', 'pr') for q in m[k] for c in q}.values(): p(c)
        for c in m['orilla']: p(c)
        b = m['base']; m['base'] = lambda x: dy + b(x / kx) * ky
        self.bm.normal_update(); self.arbol = None

    def objeto(self, nombre, largo, tope, alto=None):
        self.hunde()
        bm = self.bm
        self.simplifica((13, 7, .8)[self.fino], False)
        if '-v' in sys.argv:
            d, nom = {}, {v: k for k, v in self.zonas.items()}
            for f in bm.faces: d[nom[f[self.zona]]] = d.get(nom[f[self.zona]], 0) + len(f.verts) - 2
            print('  ', nombre, d)
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY', ngon_method='BEAUTY')
        bm.verts.index_update()
        suelta = {self.zonas.get(z, -1): i + 1 for i, z in enumerate(SUELTAS)}
        P = [v.co.copy() for v in bm.verts]
        T = [([v.index for v in f.verts], f.material_index, [V3(l[self.nrm]) for l in f.loops], suelta.get(f[self.zona], 0)) for f in bm.faces if f.calc_area() > 1e-8]
        bm.free()
        antes = len(T); T = reduce_malla(P, T, tope)
        x0, x1 = min(P[i].x for t in T for i in t[0]), max(P[i].x for t in T for i in t[0])
        k = largo / (x1 - x0)
        # la llanta es un polígono: se baja todo hasta apoyar en y=0; la versión lejana toma el alto de la cercana
        y0, y1 = min(P[i].y for t in T for i in t[0]), max(P[i].y for t in T for i in t[0]); h = alto / (y1 - y0) if alto else 1
        T = [t for t in T if (P[t[0][1]] - P[t[0][0]]).cross(P[t[0][2]] - P[t[0][0]]).length > 1e-6]
        print(f'{nombre}: {antes} -> {len(T)} triángulos, largo modelado {x1 - x0:.3f}, ajuste {k:.4f}')
        vivos = sorted({i for t in T for i in t[0]}); num = {v: i for i, v in enumerate(vivos)}
        # del espacio del visor al de Blender: (x, y, z) -> (x, -z, y)
        V = [((P[i].x - (x0 + x1) / 2) * k, -P[i].z, (P[i].y - y0) * h) for i in vivos]
        me = bpy.data.meshes.new(nombre); me.from_pydata(V, [], [[num[i] for i in t[0]] for t in T])
        usados = sorted({t[1] for t in T})
        for i in usados: me.materials.append(material(NOMBRES[i]))
        N = []
        for f, t in zip(me.polygons, T):
            f.material_index = usados.index(t[1]); f.use_smooth = True
            for q in t[2]:
                q = V3((q.x / k, -q.z, q.y / h)); q = q.normalized() if q.length > 1e-6 else f.normal.copy()
                N.append(f.normal.copy() if q.dot(f.normal) < .05 else q)
        me.normals_split_custom_set(N)
        def quien(t):
            c = sum((P[i] for i in t[0]), V3((0, 0, 0))) / 3
            return min(range(len(self.gente)), key=lambda j: (self.gente[j].x - c.x) ** 2 + (self.gente[j].z - c.z) ** 2) * .37 % 1 if t[3] == 3 and self.gente else 0
        hornea(me, [t[1] for t in T], [t[3] for t in T], [quien(t) for t in T])
        o = bpy.data.objects.new(nombre, me)
        bpy.context.scene.collection.objects.link(o)
        return o

def reduce_malla(P, T, tope):
    """Colapsa aristas de la carrocería por menor error cuadrático hasta llegar a `tope`.

    Respeta orillas de material y cantos marcados, conserva las normales guardadas y no toca las piezas sueltas."""
    T = [[list(f), m, list(n), fija] for f, m, n, fija in T]
    vivo = [True] * len(T); de = {}
    for k, t in enumerate(T):
        for v in t[0]: de.setdefault(v, set()).add(k)
    def plano(f):
        n = (P[f[1]] - P[f[0]]).cross(P[f[2]] - P[f[0]])
        return n.normalized() if n.length > 1e-14 else None
    def esquina(k, v): return T[k][2][T[k][0].index(v)]
    def comunes(a, b): return [k for k in de[a] if b in T[k][0]]
    def rasgo(a, b):
        c = comunes(a, b)
        if len(c) != 2: return True
        return T[c[0]][1] != T[c[1]][1] or any(esquina(c[0], v).dot(esquina(c[1], v)) < .985 for v in (a, b))
    def vecinos(v): return {w for k in de[v] for w in T[k][0]} - {v}
    Q = {}
    def suma(v, n, p, w): Q.setdefault(v, []).append((n, -n.dot(p), w))
    for k, t in enumerate(T):
        n = plano(t[0])
        if n is None: continue
        for v in t[0]: suma(v, n, P[v], 1.)
        for i in range(3):
            a, b = t[0][i], t[0][(i + 1) % 3]
            if rasgo(a, b):
                q = (P[b] - P[a]).cross(n)
                if q.length > 1e-12:
                    q.normalize(); suma(a, q, P[a], 8.); suma(b, q, P[b], 8.)
    xs = [p.x for p in P]; punta = {i for i, p in enumerate(P) if p.x < min(xs) + 2e-3 or p.x > max(xs) - 2e-3}   # fijan el largo
    def costo(u, v):
        return sum(w * (n.dot(P[v]) + d) ** 2 for n, d, w in Q.get(u, ())) + 2e-7 * (P[u] - P[v]).length_squared
    def puede(u, v):
        fs = de[u]
        if u in punta or any(T[k][3] for k in fs): return None
        r = [w for w in vecinos(u) if rasgo(u, w)]
        if r and (len(r) != 2 or v not in r): return None
        c = comunes(u, v)
        if len(vecinos(u) & vecinos(v)) != len(c): return None
        cambios = []
        for k in fs:
            if k in c: continue
            f = [v if w == u else w for w in T[k][0]]
            a, b = plano(T[k][0]), plano(f)
            if b is None or (a is not None and a.dot(b) < .55): return None
            l = [(P[f[i]] - P[f[i - 1]]).length for i in range(3)]
            if (P[f[1]] - P[f[0]]).cross(P[f[2]] - P[f[0]]).length / max(l) < 6e-4: return None
            nu = esquina(k, u); cand = max((esquina(j, v) for j in de[v] if T[j][1] == T[k][1]), key=lambda q: q.dot(nu), default=None)
            if cand is None or cand.dot(nu) < .75 or cand.dot(b) < .3: return None
            cambios.append((k, cand))
        return c, cambios
    import heapq
    cola, ver = [], {}
    def mete(v):
        ver[v] = ver.get(v, 0) + 1
        for w in vecinos(v):
            heapq.heappush(cola, (costo(v, w), v, w, ver[v], ver.get(w, 0)))
    for v in list(de):
        ver.setdefault(v, 0)
    for v in list(de):
        if not any(T[k][3] for k in de[v]):
            for w in vecinos(v): heapq.heappush(cola, (costo(v, w), v, w, 0, 0))
    n, peor = len(T), 0
    while n > tope and cola:
        e, u, v, a, b = heapq.heappop(cola)
        if u not in de or v not in de or ver[u] != a or ver[v] != b: continue
        r = puede(u, v)
        if r is None: continue
        c, cambios = r; toc = vecinos(u) | {v}
        for k in c:
            vivo[k] = False; n -= 1
            for w in T[k][0]: de[w].discard(k)
        for k, nn in cambios:
            i = T[k][0].index(u); T[k][0][i] = v; T[k][2][i] = nn; de[v].add(k)
        Q.setdefault(v, []).extend(Q.pop(u, [])); del de[u]; peor = max(peor, e)
        for w in toc: ver[w] += 1
        for w in toc:
            for x in vecinos(w):
                heapq.heappush(cola, (costo(w, x), w, x, ver[w], ver[x]))
                if x not in toc: heapq.heappush(cola, (costo(x, w), x, w, ver[x], ver[w]))
    if peor: print(f'   error de la reducción: {math.sqrt(peor) * 1000:.1f} mm')
    return [t for k, t in enumerate(T) if vivo[k]]

def hornea(me, mats, sueltas, gente, rayos=56):
    """Color por esquina: R oclusión, G eje, B pasajero. Oclusión por esquina contra el propio vehículo y el piso. El vidrio deja pasar y el conductor no tapa, porque a veces no está."""
    V = [v.co.copy() for v in me.vertices]; F = [list(p.vertices) for p in me.polygons]
    claro = {NOMBRES.index(k) for k in ('vidrio', 'mica')}
    arbol = BVHTree.FromPolygons(V, [f for f, m, s in zip(F, mats, sueltas) if m not in claro and s != 3])
    D, oro, hecho = [], math.pi * (3 - math.sqrt(5)), {}
    for i in range(rayos):
        r = math.sqrt((i + .5) / rayos); D.append((r * math.cos(i * oro), r * math.sin(i * oro), math.sqrt(1 - r * r)))
    at = me.color_attributes.new('dato', 'FLOAT_COLOR', 'CORNER'); alcance = 1.1
    for p, f, m, s, g in zip(me.polygons, F, mats, sueltas, gente):
        eje = (1. if p.center.x > 0 else .5) if s == 2 else 0
        for li, vi in zip(p.loop_indices, f):
            n = me.corner_normals[li].vector; k = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k not in hecho:
                n = V3(n); a = n.orthogonal().normalized(); b = n.cross(a); tapa = 0
                o = V[vi].lerp(p.center, .02) + n * .004
                for x, y, z in D:
                    d = a * x + b * y + n * z
                    _, _, _, t = arbol.ray_cast(o, d, alcance)
                    if t is not None: tapa += 1 - t / alcance
                    elif d.z < 0 and o.z / -d.z < alcance: tapa += .75 * (1 - o.z / -d.z / alcance)
                hecho[k] = max(0, 1 - tapa / rayos) ** 1.15
            at.data[li].color = (hecho[k], eje, g, 1)

def material(nombre):
    m = bpy.data.materials.get(nombre)
    if m: return m
    hexa, metal, rug = MATERIALES[nombre]
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    m = bpy.data.materials.new(nombre); m.use_nodes = True; m.use_backface_culling = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rug
    m.diffuse_color = (*c, 1)
    return m

# ---------------------------------------------------------------- piezas sueltas

def aro(c, u, v, a, b, n, pot=2., giro=0.):
    c, u, v = V3(c), V3(u), V3(v); r = []
    for i in range(n):
        t = 2 * math.pi * (i + giro) / n; x, y = math.cos(t), math.sin(t)
        r.append(c + u * a * math.copysign(abs(x) ** (2 / pot), x) + v * b * math.copysign(abs(y) ** (2 / pot), y))
    return r

def loft(aros, mat, tapas=(True, True), mats=None):
    """Une aros del mismo número de puntos. `mats` da el material de cada tramo."""
    n = len(aros[0]); V = [p for r in aros for p in r]; F = []
    for k in range(len(aros) - 1):
        for i in range(n):
            j = (i + 1) % n
            F.append(([k * n + i, k * n + j, k * n + n + j, k * n + n + i], mats[k] if mats else mat))
    if tapas[0]: F.append((list(range(n))[::-1], mats[0] if mats else mat))
    if tapas[1]: F.append(([len(V) - n + i for i in range(n)], mats[-1] if mats else mat))
    return V, F

def tubo(pts, radios, n, mat, tapas=(True, True), aplana=1.):
    pts = [V3(p) for p in pts]; aros = []
    if not isinstance(radios, (list, tuple)): radios = [radios] * len(pts)
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = V3((0, 0, 1)) if abs(t.z) < .8 else V3((0, 1, 0))
        u = t.cross(ref).normalized(); v = t.cross(u)
        aros.append(aro(p, u, v, radios[i], radios[i] * aplana, n, giro=.5))
    return loft(aros, mat, tapas)

def tableta(pol, base, a, b, d, alto, bisel, mat, mat_lado=None):
    """Placa con bisel: polígono 2D (en a, b) que sobresale `alto` en la dirección d."""
    base, a, b, d = V3(base), V3(a), V3(b), V3(d)
    q = envolvente(pol); c = (sum(p[0] for p in q) / len(q), sum(p[1] for p in q) / len(q))
    def enc(p): 
        dx, dy = p[0] - c[0], p[1] - c[1]; l = math.hypot(dx, dy); k = max(0, 1 - bisel / l)
        return c[0] + dx * k, c[1] + dy * k
    A = [base + a * p[0] + b * p[1] for p in q]; B = [base + a * x + b * y + d * alto for x, y in map(enc, q)]
    n = len(q); F = [([i, (i + 1) % n, n + (i + 1) % n, n + i], mat_lado or mat) for i in range(n)] + [(list(range(n, 2 * n)), mat)]
    # orientación explícita: la tapa mira hacia d
    nn = sum((B[i - 1].cross(B[i]) for i in range(n)), V3((0, 0, 0)))
    if nn.dot(d) < 0: F = [(f[::-1], m) for f, m in F]
    return A + B, F

def bloque(x0, x1, y0, y1, z0, z1, bis, mat):
    """Bloque con las cuatro aristas largas (eje x) y los extremos biselados."""
    def r(x, k): return [V3((x, y, z)) for y, z in ((y0 + k, z0 + bis + k), (y0 + bis + k, z0 + k), (y1 - bis - k, z0 + k), (y1 - k, z0 + bis + k), (y1 - k, z1 - bis - k), (y1 - bis - k, z1 - k), (y0 + bis + k, z1 - k), (y0 + k, z1 - bis - k))]
    return loft([r(x0, bis * .6), r(x0 + bis, 0), r(x1 - bis, 0), r(x1, bis * .6)], mat)

def rueda_fina(car, x, z, r, ancho, rin, estilo, n=26):
    """Llanta torneada con hombro redondo, aro, disco de freno y rin de uno de cuatro diseños."""
    def torno(perfil, mats, ang=32, m=n):
        V = [V3((x + a * math.cos(2 * math.pi * (i + .5) / m), r + a * math.sin(2 * math.pi * (i + .5) / m), z + b)) for a, b in perfil for i in range(m)]
        F = [([k * m + i, k * m + (i + 1) % m, k * m + m + (i + 1) % m, k * m + m + i], mats if isinstance(mats, str) else mats[k]) for k in range(len(perfil) - 1) for i in range(m)]
        # hacia afuera: el lado derecho de quien recorre el perfil
        q = (V[F[0][0][1]] - V[F[0][0][0]]).cross(V[F[0][0][2]] - V[F[0][0][1]])
        da, db = perfil[1][0] - perfil[0][0], perfil[1][1] - perfil[0][1]; t = math.pi / m * 2
        if q.x * math.cos(t) * db + q.y * math.sin(t) * db - q.z * da < 0: F = [(f[::-1], k) for f, k in F]
        for s in (1, -1): car.mete([V3((p.x, p.y, p.z * s)) for p in V], F if s > 0 else [(f[::-1], k) for f, k in F], ang, 'rueda')
    def plano(pts, mat):
        """Cara suelta que mira hacia afuera."""
        q = sum((pts[i - 1].cross(pts[i]) for i in range(len(pts))), V3((0, 0, 0))); f = list(range(len(pts)))
        for s in (1, -1): car.mete([V3((p.x, p.y, p.z * s)) for p in pts], [(f if (q.z > 0) == (s > 0) else f[::-1], mat)], 20, 'rueda')
    def punto(a, rr, dz, lado=0.): return V3((x + rr * math.cos(a) - lado * math.sin(a), r + rr * math.sin(a) + lado * math.cos(a), z + dz))
    h = r - rin
    torno([(rin * .7, .008 - ancho), (r - .03, -ancho), (r, .03 - ancho), (r, -.034), (r - .010, -.014), (r - .032, -.003), (rin + h * .42, .002), (rin + h * .10, -.005), (rin, -.012)], 'llanta', 48)
    acero = estilo == 'acero'
    torno([(rin, -.012), (rin * .975, -.004), (rin * .93, -.010), (rin * .90, -.03), (rin * .86, -.11)], ['rin', 'rin', 'rin', 'rin' if acero else 'disco'], 40)
    plano([punto(2 * math.pi * i / 20, rin * .87, -.11) for i in range(20)], 'interior')
    if acero:
        # plato estampado con ventanas ovaladas y tapa al centro
        torno([(rin * .90, -.03), (rin * .80, -.052), (rin * .60, -.040), (rin * .46, -.026), (rin * .30, -.034), (rin * .2, -.034)], 'rin', 50)
        for k in range(9):
            a = 2 * math.pi * k / 9; plano([punto(a, rin * (.70 + .075 * math.cos(w)), -.0445 - .009 * math.cos(w) + .004, rin * .10 * math.sin(w)) for w in (2 * math.pi * q / 8 for q in range(8))], 'interior')
        torno([(rin * .27, -.034), (rin * .25, -.008), (rin * .17, .002), (.001, .004)], 'metal', 40, 14)
        return
    torno([(rin * .62, -.085), (rin * .20, -.085)], 'disco', 30, 20)
    nr, par, w0, w1, prof = dict(rayos=(5, .16, .105, .085, .045), aspas=(8, 0, .17, .235, .03), grueso=(6, 0, .20, .25, .05), fino=(10, 0, .09, .10, .045))[estilo]
    for k in range(nr):
        for des in ((-par, par) if par else (0,)):
            a0 = 2 * math.pi * (k + .25) / nr; V, F = [], []
            for q, (rr, w, dz) in enumerate(((.20, w0, -.022), (.60, (w0 + w1) / 2, -.012), (.94, w1, -.014))):
                a = a0 + des * (.55 + .45 * q / 2)
                V += [punto(a, rin * rr, dz - .007, -rin * w * .5), punto(a, rin * rr, dz, -rin * w * .34), punto(a, rin * rr, dz, rin * w * .34), punto(a, rin * rr, dz - .007, rin * w * .5), punto(a, rin * rr, dz - prof, rin * w * .62), punto(a, rin * rr, dz - prof, -rin * w * .62)]
            for q in range(2):
                for c0, c1, m in ((0, 1, 'rin'), (1, 2, 'rin'), (2, 3, 'rin'), (3, 4, 'disco'), (5, 0, 'disco')):
                    F.append(([q * 6 + c0, q * 6 + 6 + c0, q * 6 + 6 + c1, q * 6 + c1], m))
            if (V[F[1][0][1]] - V[F[1][0][0]]).cross(V[F[1][0][2]] - V[F[1][0][1]]).z < 0: F = [(f[::-1], m) for f, m in F]
            for s in (1, -1): car.mete([V3((p.x, p.y, p.z * s)) for p in V], F if s > 0 else [(f[::-1], m) for f, m in F], 35, 'rueda')
    torno([(rin * .27, -.055), (rin * .26, -.020), (rin * .22, -.012), (rin * .12, -.010), (.001, -.008)], ['rin', 'rin', 'rin', 'disco'], 40, 16)
    for k in range(5):
        a = 2 * math.pi * (k + .75) / 5; plano([punto(a + .30 * math.cos(w) / 2.2, rin * .19 + .008 * math.sin(w), -.0108) for w in (0, 1.05, 2.09, 3.14, 4.19, 5.24)], 'interior')

def rueda(car, x, z, r, ancho, rin, estilo='rayos', n=18):
    """Rueda con centro en (x, r); la cara exterior queda en z. Un par, izquierda y derecha."""
    if car.fino == 2: return rueda_fina(car, x, z, r, ancho, rin, estilo)
    F, V = [], []
    def anillo(rr, dz):
        i0 = len(V)
        for i in range(n):
            t = 2 * math.pi * (i + .5) / n
            V.append(V3((x + rr * math.cos(t), r + rr * math.sin(t), z + dz)))
        return i0
    def banda(a, b, m):
        for i in range(n): F.append(([a + i, a + (i + 1) % n, b + (i + 1) % n, b + i], m))
    if not car.fino:
        a, b, c = anillo(r, -ancho), anillo(r, 0), anillo(rin, .0)
        # el piso de la llanta solo se ve por debajo del arco
        F += [([a + i, a + (i + 1) % n, b + (i + 1) % n, b + i], 'llanta') for i in range(n) if math.sin(2 * math.pi * (i + 1) / n) < .1]
        banda(b, c, 'llanta'); F.append(([c + i for i in range(n)], 'metal'))
        return car.pieza(V, F, 50, espejo=True, zona='rueda')
    b, c, d, e = anillo(r, -ancho), anillo(r, -.03), anillo(r * .955, -.006), anillo(rin, 0)
    banda(b, c, 'llanta'); banda(c, d, 'llanta'); banda(d, e, 'llanta')
    F.append(([b + i for i in range(n)][::-1], 'llanta'))
    f = anillo(rin * .9, -.018); banda(e, f, 'metal')
    if estilo == 'rayos':
        g = len(V); V.append(V3((x, r, z - .085)))
        for i in range(n): F.append(([f + i, f + (i + 1) % n, g], 'interior'))
        car.pieza(V, F, 42, espejo=True, zona='rueda')
        nr = 5; hub = rin * .24
        A, B = [], []
        for k in range(nr):
            t = 2 * math.pi * (k + .25) / nr; u, w = V3((math.cos(t), math.sin(t), 0)), V3((-math.sin(t), math.cos(t), 0)); o = V3((x, r, 0))
            i = len(A)
            def p(ra, l, dz): A.append(o + u * ra + w * l + V3((0, 0, z + dz)))
            p(hub * .7, -rin * .10, -.022); p(hub * .7, rin * .10, -.022); p(rin * .92, rin * .17, -.014); p(rin * .92, -rin * .17, -.014)
            p(hub * .7, -rin * .16, -.06); p(hub * .7, rin * .16, -.06); p(rin * .92, rin * .25, -.05); p(rin * .92, -rin * .25, -.05)
            B += [([i, i + 3, i + 2, i + 1], 'metal'), ([i, i + 4, i + 7, i + 3], 'metal'), ([i + 1, i + 2, i + 6, i + 5], 'metal')]
        q = V3((0, 0, 0))
        for f_, _ in B[:1]:
            for i in range(4): q += A[f_[i - 1]].cross(A[f_[i]])
        if q.z < 0: B = [(f_[::-1], m) for f_, m in B]
        car.mete(A, B, 30, 'rueda'); car.mete([V3((p.x, p.y, -p.z)) for p in A], [(f_[::-1], m) for f_, m in B], 30, 'rueda')
        car.pieza(*loft([aro((x, r, z - .03), (1, 0, 0), (0, 1, 0), hub, hub, 8), aro((x, r, z - .012), (1, 0, 0), (0, 1, 0), hub * .8, hub * .8, 8)], 'metal', (False, True)), 30, espejo=True, zona='rueda')
    else:
        # rin de acero: plato hundido, ventanas oscuras sugeridas y maza al centro
        g = anillo(rin * .74, -.075); banda(f, g, 'metal')
        h = anillo(rin * .60, -.085); banda(g, h, 'interior')
        k = anillo(rin * .36, -.04); banda(h, k, 'metal'); F.append(([k + i for i in range(n)], 'metal'))
        car.pieza(V, F, 42, espejo=True, zona='rueda')
        car.pieza(*loft([aro((x, r, z - .042), (1, 0, 0), (0, 1, 0), rin * .2, rin * .2, 8), aro((x, r, z - .005), (1, 0, 0), (0, 1, 0), rin * .15, rin * .15, 8)], 'plastico', (False, True)), 30, espejo=True, zona='rueda')

# ---------------------------------------------------------------- interior

def forra(car):
    """Forro de la cabina: la lámina que queda entre vidrios, vista por dentro. Se llama ya con los vidrios cortados y antes de reflejar."""
    if car.fino < 2: return
    bm, zs, vid = car.bm, {car.z(k) for k in ('cabina', 'techo', 'parabrisas', 'medallon')}, NOMBRES.index('vidrio')
    V, F, num = [], [], {}
    for f in bm.faces:
        if f[car.zona] not in zs or f.material_index == vid: continue
        ids = []
        for v in f.verts:
            if v not in num:
                num[v] = len(V); n = V3((0, 0, 0))
                for l in v.link_loops: n += l[car.nrm]
                p = v.co - n.normalized() * (.004 if any(g.material_index == vid for g in v.link_faces) else .028)
                if abs(v.co.z) < 2e-4: p.z = 0
                V.append(p)
            ids.append(num[v])
        F.append((ids[::-1], 'forro'))
    car.mete(V, F, 45, 'forro_', eje=True)
    fs = [f for f in bm.faces if f[car.zona] == car.z('forro_')]
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(9), use_dissolve_boundaries=False, verts=list({v for f in fs for v in f.verts if abs(v.co.z) > 2e-4}), edges=list({e for f in fs for e in f.edges}))
    bm.normal_update(); car.arbol = None

def gira(V, c, ang):
    """Gira puntos alrededor del eje z que pasa por c (x, y)."""
    co, si = math.cos(ang), math.sin(ang)
    return [V3((c[0] + (p.x - c[0]) * co - (p.y - c[1]) * si, c[1] + (p.x - c[0]) * si + (p.y - c[1]) * co, p.z)) for p in V]

def asiento(car, x, y, z, w, alto=.60, cabeceras=(0,), mat='asiento'):
    """Asiento con la cadera en x y el cojín a la altura y. `w` es el medio ancho."""
    if len(cabeceras) == 0:   # banca corrida: dos cajas de arista viva suavizada
        for (x0, x1, y0, y1), g in (((x - .12, x + .38, y - .13, y), .09), ((x - .29, x - .19, y - .10, y + alto), .24)):
            V = [V3((a, b, c)) for a in (x0, x1) for b, c in ((y0, z - w), (y1, z - w), (y1, z + w), (y0, z + w))]
            car.pieza(gira(V, (x - .1, y), g), [([0, 1, 2, 3], mat), ([7, 6, 5, 4], mat)] + [([i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4][::-1], mat) for i in range(4)], 40)
        return
    V, F = bloque(x - .12, x + .40, y - .15, y, z - w, z + w, .035, mat); car.pieza(gira(V, (x, y), .09), F, 40)
    V, F = bloque(x - .30, x - .16, y - .10, y + alto, z - w, z + w, .045, mat); car.pieza(gira(V, (x - .2, y), .24), F, 40)
    for c in cabeceras:
        V, F = bloque(x - .275, x - .175, y + alto + .03, y + alto + .19, z + c - .12, z + c + .12, .035, mat); car.pieza(gira(V, (x - .2, y), .24), F, 40)

def sentado(car, x, y, z, volante=None, k=.9):
    """Persona sentada, con la cadera en (x, y, z); si hay volante lo toma con las dos manos."""
    car.gente.append(V3((x + .2, y, z)))
    def q(a, b, c=0.): return (x + a * k, y + b * k, z + c * k)
    a10, a7 = (10, 7) if volante else (7, 4)
    X, Z = V3((1, -.18, 0)).normalized(), (0, 0, 1)
    def pon(g, ang=60): car.pieza(*g, ang, 'persona')
    pon(loft([aro(q(a, b), Z, X, w * k, d * k, a10, 2.3, .5) for a, b, w, d in ((.02, .02, .165, .12), (-.02, .20, .155, .11), (-.06, .38, .18, .12), (-.085, .50, .185, .10), (-.09, .565, .12, .075), (-.085, .60, .06, .055))], 'ropa'))
    pon(tubo([q(-.085, .58), q(-.055, .70)], .052 * k, a7, 'piel', (False, False)))
    cara = [(.66, .05, .055, -.02), (.69, .07, .085, -.06), (.74, .078, .095, -.085), (.80, .08, .093, -.095), (.85, .072, .075, -.09), (.89, .045, .035, -.06)]
    pon(loft([aro(q(-.04 + (a + b) / 2, h), Z, (1, 0, 0), w * k, (a - b) / 2 * k, a10, 2.1, .5) for h, w, a, b in cara], 'piel'))
    pelo = [(.74, .084, -.01, -.10), (.80, .088, .02, -.108), (.845, .086, .085, -.104), (.88, .066, .065, -.085), (.905, .03, .02, -.04)]
    pon(loft([aro(q(-.04 + (a + b) / 2, h), Z, (1, 0, 0), w * k, (a - b) / 2 * k, a10, 2.1, .5) for h, w, a, b in pelo], 'pelo'))
    for s in (1, -1):
        pon(tubo([q(.0, .0, .09 * s), q(.25, .05, .11 * s), q(.44, .04, .12 * s), q(.60, -.30, .11 * s)], [.085 * k, .08 * k, .065 * k, .05 * k], a7, 'pantalon'))
        h = volante and (volante[0] - .02, volante[1] + .05, volante[2] + .16 * s)
        codo = q(.10, .23, .25 * s) if volante else q(.08, .20, .23 * s)
        mano = h or q(.33, .13, .10 * s)
        pon(tubo([q(-.085, .52, .12 * s), q(-.08, .50, .19 * s), codo, V3(codo).lerp(V3(mano), .8)], [.055 * k, .058 * k, .046 * k, .036 * k], a7, 'ropa'))
        pon(tubo([V3(codo).lerp(V3(mano), .76), V3(mano)], [.032 * k, .036 * k], a7 - 1, 'piel'))

def habitaculo(car, m, piso, conductor, bancas=(), repisa=None, tabl=.30, mampara=None, largo_cofre=None):
    """Tina, tablero, volante, asientos y quien maneja. Se llama después de reflejar: conductor y bancas son (x, y[, z, medio ancho])."""
    if car.fino < 2: return
    o = m['orilla']; lado = [V3((p.x, p.y + .01, p.z - .012)) for p in o]; pf0, pr0 = m['pf'][0][0], m['pr'][0][0]
    atras = mampara if mampara is not None else o[-1].x + .04
    lado = [p for p in lado if p.x > atras + .05] + [V3((atras, m['base'](max(atras, o[-1].x)) + .01, min(lado, key=lambda p: abs(p.x - atras)).z))]
    for s in (1, -1):
        V = [V3((p.x, p.y, p.z * s)) for p in lado] + [V3((p.x, p.y - .10, (p.z - .05) * s)) for p in lado] + [V3((p.x, piso, (p.z - .08) * s)) for p in lado]; n = len(lado); F = []
        for k in (0, n):
            for i in range(n - 1):
                f = [k + i, k + i + 1, k + n + i + 1, k + n + i]; q = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]])
                F.append((f if q.z * s < 0 else f[::-1], 'asiento' if k else 'interior'))
        car.mete(V, F, 40, 'pieza')
    fondo = [V3((p.x, piso, (p.z - .08) * s)) for s in (1, -1) for p in (lado if s > 0 else lado[::-1])]
    q = sum((fondo[i - 1].cross(fondo[i]) for i in range(len(fondo))), V3((0, 0, 0))); f = list(range(len(fondo))); car.mete(fondo, [(f if q.y > 0 else f[::-1], 'interior')], 20, 'pieza')
    w0, w1 = lado[0].z, lado[-1].z
    def pared(x, y0, y1, w, hacia, mat, mete=0.):
        V = [V3((x, y0, -w)), V3((x, y0, w)), V3((x, y1, w - mete)), V3((x, y1, mete - w))]; q = (V[1] - V[0]).cross(V[2] - V[0]); f = [0, 1, 2, 3]; car.mete(V, [(f if q.x * hacia > 0 else f[::-1], mat)], 20, 'pieza')
    pared(lado[0].x, piso, lado[0].y, w0, -1, 'interior')
    pared(atras, piso, 1.9 if mampara is not None else lado[-1].y, w1, 1, 'forro' if mampara is not None else 'interior', .14 if mampara is not None else 0) # la caja se cierra hacia arriba
    # tablero: entra bajo el cofre hasta la base del parabrisas y remata en curva hacia la cabina
    xb, yb = o[0].x, o[0].y; w = w0 - .02
    def corte(s):
        p = en_panel(m['pf'], abs(s) * .96, 0); g = math.copysign(p.z, s) * .98
        return [V3((x, y, z)) for x, y, z in ((p.x - .01, p.y - .02, g), *((a, b, s * w) for a, b in ( (xb - tabl * .2, yb - .015), (xb - tabl * .7, yb - .02), (xb - tabl * .95, yb - .055), (xb - tabl, yb - .12), (xb - tabl * .85, yb - .30), (xb - tabl * .4, yb - .36))), (p.x - .01, p.y - .36, g))]
    car.pieza(*loft([corte(s) for s in (-1, -.8, -.5, 0, .5, .8, 1)], 'plastico'), 50)
    xc, yc, zc = conductor[:3]; xt = xb - tabl
    vx, vy = min(xt - .10, xc + .56), yc + .37
    car.pieza(*bloque(xt - .03, xt + .16, yb - .05, yb + .035, zc - .17, zc + .17, .03, 'plastico'), 40)
    c, u, v = V3((vx, vy, zc)), V3((0, 0, 1)), V3((-.42, 1, 0)).normalized(); na = u.cross(v); R = .185
    nt, V, F = 18, [], []
    for i in range(nt):
        a = 2 * math.pi * i / nt; e = u * math.cos(a) + v * math.sin(a)
        V += [c + e * (R + .014 * math.cos(b)) + na * .014 * math.sin(b) for b in (0, math.pi / 2, math.pi, 3 * math.pi / 2)]
    for i in range(nt):
        for j in range(4): F.append(([i * 4 + j, (i + 1) % nt * 4 + j, (i + 1) % nt * 4 + (j + 1) % 4, i * 4 + (j + 1) % 4], 'interior'))
    car.pieza(V, F, 70)
    for a in (0, math.pi, -math.pi / 2): car.pieza(*tubo([c, c + (u * math.cos(a) + v * math.sin(a)) * R], [.03, .016], 4, 'interior', (False, False)), 50)
    car.pieza(*tubo([c - na * (.02 if na.x < 0 else -.02), V3((xt + .05, vy - .12, zc))], [.055, .05], 8, 'interior'), 50)
    asiento(car, xc, yc, zc, .235); asiento(car, xc, yc, -zc, .235)
    sentado(car, xc, yc + .03, zc, (vx, vy, zc))
    for b in bancas: asiento(car, *b[:4], alto=b[4] if len(b) > 4 else .56, cabeceras=b[5] if len(b) > 5 else ())
    repisa = repisa or (atras, lado[-1].y - .01)
    if mampara is None: # tapa tras el último respaldo, a la altura de la ventana
        V, F = [], []
        for s in (-1, -.8, -.5, 0, .5, .8, 1):
            p = en_panel(m['pr'], abs(s) * .96, 0); V += [V3((*repisa, s * w1)), V3((min(p.x + .01, repisa[0] - .02), p.y - .015, math.copysign(p.z, s) * .97))]
        for k in range(6):
            f = [2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2]; q = (V[f[1]] - V[f[0]]).cross(V[f[2]] - V[f[0]]); F.append((f if q.y > 0 else f[::-1], 'interior'))
        car.mete(V, F, 20, 'pieza')

# ---------------------------------------------------------------- carrocería continua

def afina(e):
    """Más renglones, columnas y puntos de planta para el nivel de cerca; las curvas de la hoja no cambian."""
    e = dict(e); R = e['renglones']; n = len(R)
    de = {k: curva([(i, q.get(k, 0)) for i, q in enumerate(R)]) for k in ('w', 'dn', 'dr')}
    def medio(i):
        a, b = curva(R[i]['y']), curva(R[i + 1]['y'])
        return dict(y=lambda x: (a(x) + b(x)) / 2, **{k: f(i + .5) for k, f in de.items()})
    e['renglones'] = [R[0]] + [q for i in range(1, n - 1) for q in (R[i], medio(i))] + [R[-1]]
    e['K'] = 2 * e.get('K', 3) - 1
    for k in ('fz', 'rz'): e[k] = [e[k][0]] + [q for a, b in zip(e[k], e[k][1:]) for q in ((a + b) / 2, b)]
    e['seg'] = e.get('seg', 8) * 2
    a, b = e.get('xd', e['xR'] * .8), e.get('xc', e['xN'] * .8); m = max(6, round((b - a) / .17))
    e['extra'] = e['extra'] + [a + (b - a) * i / m for i in range(1, m)]
    return e

def casco(car, e, mat='tinte'):
    """Carrocería a partir de su hoja de medidas `e`. Construye solo la mitad z >= 0."""
    fino = car.fino
    if fino == 2: e = afina(e)
    xN, xR = e['xN'], e['xR']
    fz, rz = e['fz'], e['rz']
    if not fino: fz, rz = [fz[i] for i in e['lejos_z']], [rz[i] for i in e['lejos_z']]
    pf, pr = curva(e['frente']), curva(e['atras'])
    ren = e['renglones']
    if not fino: ren = [ren[i] for i in e.get('lejos_r', (0, 1, 3, 5))]
    K = (e.get('K', 3)) if fino else 2
    Y = [q['y'] if callable(q['y']) else curva(q['y']) for q in ren]
    # columnas: (x, z, tipo)
    front = [(xN - pf(z), z) for z in fz]; rear = [(xR + pr(z), z) for z in rz][::-1]
    ancho = curva([front[-1], rear[0]] + e['anchos'])
    R, arcos, xs = e['R'], e['ejes'], list(e['extra'] if fino else e.get('extra_lejos', []))
    seg = e.get('seg', 8) if fino else e.get('seg_lejos', 4)
    for cx in arcos: xs += [cx + R * math.cos(math.pi * k / seg) for k in range(seg + 1)]
    xs += [e['xc']] if e.get('cofre', True) else []
    xs += [e['xd']] if e.get('cajuela') or e.get('caja') else []
    xs = sorted({round(x, 5) for x in xs if rear[0][0] + .02 < x < front[-1][0] - .02}, reverse=True)
    fijas = {round(e.get(k, 99), 5) for k in ('xc', 'xd')} | {round(cx + s * R, 5) for cx in arcos for s in (1, -1)}
    lim = [xs[0]]
    for x in xs[1:]:
        if lim[-1] - x > .035: lim.append(x)
        elif x in fijas and lim[-1] not in fijas: lim[-1] = x
        elif x in fijas: lim.append(x)
    cols = front + [(x, ancho(x)) for x in lim] + rear
    nf, nr, N = len(front) - 1, len(rear) - 1, len(cols)
    P = []
    xaf, xar = front[-1][0] - .05, rear[0][0] + .05
    dentro = []
    for x0, z0 in cols:
        ys = [f(x0) for f in Y]
        perfil = curva(list(zip(ys, [q['w'] for q in ren])))
        an = max(0, min(1, (x0 - xaf) / (xN - xaf))); ar = max(0, min(1, (xar - x0) / (xar - xR)))
        arco = 0
        for cx in arcos:
            h = R * R - (x0 - cx) ** 2
            if h > 1e-6: arco = max(arco, e['r'] + math.sqrt(h) * e.get('achata', 1))
        esta = arco > ys[1] + 1e-4
        yy = list(ys)
        if esta:
            for r in range(1, K): yy[r] = arco + (ys[K] - arco) * (ys[r] - ys[1]) / (ys[K] - ys[1])
        enarco = any(abs(x0 - cx) <= R + 1e-4 for cx in arcos)
        fila = []
        for r, q in enumerate(ren):
            vuelo = e.get('vuelo', .012) * (r == 1 and enarco)
            fila.append(V3((x0 - q.get('dn', 0) * an ** 1.6 + q.get('dr', 0) * ar ** 1.6, yy[r], z0 * perfil(yy[r]) + vuelo)))
        P.append(fila); dentro.append(esta)
    V, F = [], []
    def pon(p): V.append(V3(p)); return len(V) - 1
    def malla2(G, m, zona, arriba):
        """Rejilla de puntos a caras; `arriba` es un vector hacia afuera por cara (función del centro)."""
        ids = [[pon(p) for p in fila] for fila in G]
        for i in range(len(G) - 1):
            for j in range(len(G[0]) - 1):
                f = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]]
                q = V3((0, 0, 0))
                for k in range(4): q += V[f[k - 1]].cross(V[f[k]])
                c = sum((V[k] for k in f), V3((0, 0, 0))) / 4
                if q.dot(arriba(c)) < 0: f = f[::-1]
                F.append((f, m, zona))
    # cinturón: costados, defensas y hombros
    afuera = lambda c: V3((max(0, c.x - xaf) * 3 - max(0, xar - c.x) * 3, .05, max(c.z, .02)))
    for c in range(N - 1):
        for r in range(len(ren) - 1):
            if r == 0 and (dentro[c] or dentro[c + 1]): continue
            z = 'frente' if c < nf else 'cola' if c >= N - 1 - nr else 'costado'
            malla2([[P[c][r], P[c][r + 1]], [P[c + 1][r], P[c + 1][r + 1]]], mat, z, afuera)
    # pasos de rueda
    prof = e.get('prof', .3)
    for cx in arcos:
        ids = [c for c in range(N) if abs(cols[c][0] - cx) <= R + 1e-4]
        borde = [P[ids[0]][0], P[ids[0]][1]] + [P[c][1] for c in ids[1:-1]] + [P[ids[-1]][1], P[ids[-1]][0]]
        fondo = [V3((p.x, p.y, p.z - prof)) for p in borde]
        if fino: malla2([borde, fondo], 'interior', 'paso', lambda c: V3((cx - c.x, e['r'] - c.y - .02, 0)))
        else: fondo = [V3((p.x, p.y, p.z - .02)) for p in borde]
        i0 = [pon(p) for p in fondo]; q = V3((0, 0, 0))
        for k in range(len(i0)): q += V[i0[k - 1]].cross(V[i0[k]])
        F.append((i0 if q.z > 0 else i0[::-1], 'interior', 'paso'))
    # panza
    sil = [P[c][0] for c in range(N) if not dentro[c]]
    if not fino: sil = [P[0][0], P[nf][0], P[N - 1 - nr][0], P[-1][0]]
    i0 = [pon(p) for p in sil]; q = V3((0, 0, 0))
    for k in range(len(i0)): q += V[i0[k - 1]].cross(V[i0[k]])
    F.append((i0 if q.y < 0 else i0[::-1], 'interior', 'panza'))
    # cofre y cajuela: parche entre la orilla del cinturón y la base del vidrio
    top = len(ren) - 1
    zf0, zr0 = cols[nf][1], cols[N - 1 - nr][1]
    ff = [z / zf0 for z in fz]; fr = [z / zr0 for z in rz]
    def parche(ids, orilla, ff, arco, corona, zona):
        """ids: columnas del costado, de la orilla exterior (nariz o cola) hacia el vidrio."""
        x0, x1 = P[ids[0]][top].x, P[ids[-1]][top].x; G = []
        for c in ids:
            q = P[c][top]; t = (q.x - x0) / (x1 - x0)
            fila = []
            for i, f in enumerate(ff):
                o = orilla[i]
                y = q.y + (o.y - P[ids[0]][top].y) * (1 - t) + corona * (1 - (1 - t) ** 2) * (1 - f ** 2.4)
                fila.append(V3((q.x + (o.x - x0) * (1 - t) + arco * t * (1 - f * f), y, q.z * f)))
            G.append(fila)
        malla2(G, mat, zona, lambda c: V3((0, 1, 0)))
        return G[-1]
    if e.get('cofre', True):
        ic = min(range(N), key=lambda c: abs(cols[c][0] - e['xc']) if cols[c][1] > zf0 * .9 else 99)
        base_f = parche(list(range(nf, ic + 1)), [P[c][top] for c in range(nf + 1)], ff, e['arco_f'], e['corona_c'], 'cofre')
    else: ic, base_f = nf, [P[c][top] for c in range(nf + 1)]
    jr = N - 1 - nr
    if e.get('cajuela') or e.get('caja'): idd = min(range(ic + 1, jr), key=lambda c: abs(cols[c][0] - e['xd']))
    if e.get('cajuela'):
        base_r = parche(list(range(jr, idd - 1, -1)), [P[c][top] for c in range(N - 1, jr - 1, -1)], fr, -e['arco_r'], e['corona_t'], 'cajuela')
    elif e.get('caja'):
        q = P[idd][top]; base_r = [V3((q.x, q.y, q.z * f)) for f in fr]
    else: idd, base_r = jr, [P[c][top] for c in range(N - 1, jr - 1, -1)]
    # cabina
    xf, xr = e['xTf'], e['xTr']; zt, yt = curva(e['zt']), curva(e['yt'])
    lado = list(range(ic, idd + 1)); xa, xb = P[ic][top].x, P[idd][top].x
    vu, vz = e.get('canto', (.05, .035))
    corona = e['corona_r']
    def techo(x, z, f): return V3((x, yt(x) + corona * (1 - f ** 2.6), z))
    tl = []
    for c in lado:
        t = (P[c][top].x - xa) / (xb - xa); x = xf + (xr - xf) * t; tl.append((x, zt(x)))
    G = []
    for j, (x, z) in enumerate(tl):
        t = (x - xf) / (xr - xf)
        G.append([techo(x + e['arco_tf'] * (1 - a * a) * max(0, 1 - 2.2 * t) - e['arco_tr'] * (1 - a * a) * max(0, 2.2 * t - 1.2), z * (a + (b - a) * t), a + (b - a) * t) for a, b in zip(ff, fr)])
    malla2(G, mat, 'techo', lambda c: V3((0, 1, 0)))
    vv = NIVEL_V[:-1] if fino == 2 else [0, .5, .92] if fino else [0]
    comba = e.get('comba', .02)
    def panel(B, T, zona, hacia, es_lado):
        filas = []
        for b, t in zip(B, T):
            tp = V3((t.x, t.y - vu, t.z + vz)) if es_lado else None
            col = []
            for v in vv:
                if es_lado: p = b.lerp(tp, v / .92); p.z += comba * 4 * (v / .92) * (1 - v / .92)
                else: p = b.lerp(t, v); p += hacia(p).normalized() * comba * 3 * v * (1 - v)
                col.append(p)
            filas.append(col + [t])
        return filas
    pf_, pl_, pr_ = panel(base_f, G[0], 'parabrisas', lambda c: V3((1, .6, 0)), False), panel([P[c][top] for c in lado], [g[-1] for g in G], 'cabina', None, True), panel(base_r, G[-1], 'medallon', lambda c: V3((-1, .4, 0)), False)
    pf_[-1] = pl_[0]; pr_[-1] = pl_[-1]
    malla2(pf_, mat, 'parabrisas', lambda c: V3((1, .3, 0)))
    malla2(pl_, mat, 'cabina', lambda c: V3((0, .1, 1)))
    malla2(pr_, mat, 'medallon', lambda c: V3((-1, .3, 0)))
    # caja de carga hueca
    if e.get('caja'):
        g, piso, xi = e['caja']['grueso'], e['caja']['piso'], xR + e['caja']['tapa']
        ids = list(range(idd, N)); zi = min(P[c][top].z for c in ids if c <= jr) - g
        fuera = [P[c][top] for c in ids]
        den = [V3((max(p.x, xi), p.y, min(p.z, zi))) for p in fuera]; den[0].x = fuera[0].x
        for c, p in zip(ids, den):
            if c > jr: p.x = xi
        aba = [V3((p.x, piso, p.z)) for p in den]
        malla2([fuera, den], mat, 'canto', lambda c: V3((0, 1, 0)))
        malla2([den, aba], mat, 'forro', lambda c: V3((-1.6 - c.x, 0, -c.z)))
        malla2([[den[0], aba[0]], [V3((den[0].x, den[0].y, 0)), V3((den[0].x, piso, 0))]], mat, 'forro', lambda c: V3((-1, 0, 0)))
        i0 = [pon(p) for p in aba] + [pon((den[0].x, piso, 0))]
        q = V3((0, 0, 0))
        for k in range(len(i0)): q += V[i0[k - 1]].cross(V[i0[k]])
        F.append((i0 if q.y > 0 else i0[::-1], 'plastico', 'forro'))
    car.mete(V, F, e.get('pliegue', 33) if fino else 33, eje=True)
    car.simplifica((12, 1.6, .7)[fino])
    # medidas útiles para los recortes
    m = dict(base=curva([(P[c][top].x, P[c][top].y) for c in lado]), rail=curva([(x, yt(x) - vu) for x, _ in tl]), xf=xf, xr=xr,
             pf=pf_, pr=pr_, orilla=[P[c][top].copy() for c in lado])
    return m

NIVEL_V = [0, .23, .46, .69, .92, 1]
def en_panel(filas, f, v):
    """Punto del parabrisas o medallón: f de 0 (centro) a 1 (poste), v de 0 (base) a 1 (techo)."""
    zs = [c[0].z for c in filas]; zm = zs[-1]; k = f * zm
    i = max(j for j in range(len(zs) - 1) if zs[j] <= k + 1e-9)
    t = (k - zs[i]) / (zs[i + 1] - zs[i])
    def col(c):
        a = v * (len(c) - 1) if len(c) == 2 else None
        if a is not None: return c[0].lerp(c[1], v)
        ns = NIVEL_V if len(c) == 6 else [0, .5, .92, 1]; j = max(q for q in range(len(ns) - 1) if ns[q] <= v + 1e-9)
        return c[j].lerp(c[j + 1], (v - ns[j]) / (ns[j + 1] - ns[j]))
    return col(filas[i]).lerp(col(filas[i + 1]), t)

def cristales(car, m, pol, cortes, marco=.022, poste=.05, r=.05):
    """Ventanas laterales: un vano oscuro y, dentro, un vidrio por puerta separado por postes."""
    P = redondea(pol, r, 2 if car.fino else 1)
    if not car.fino:
        return _lado(car, encoge(pol, .02), 'vidrio')
    _lado(car, P, 'plastico')
    dentro = encoge(P, marco)
    xs = [9] + cortes + [-9]
    for a, b in zip(xs, xs[1:]):
        q = recorta(dentro, (a - poste / 2, 0), (1, 0)); q = recorta(q, (b + poste / 2, 0), (-1, 0))
        if len(q) > 2: _lado(car, redondea(q, .025, 1), 'vidrio')

def _lado(car, pol, mat, zona='cabina'):
    car.corta([(x, y, 0) for x, y in pol], (0, 0, 1), mat, zona)

def espejos(car, x, y, z, esc=1., mat='tinte', brazo=.06, alto=1., n=8):
    """Espejo lateral con carcasa redondeada; el cristal mira hacia atrás."""
    if not car.fino:
        return car.pieza(*loft([aro((x - .05 * esc, y, z + brazo + .07 * esc), (0, 0, 1), (0, 1, 0), .10 * esc, .08 * esc * alto, 3, giro=.25), aro((x + .05 * esc, y - .01, z + brazo + .05 * esc), (0, 0, 1), (0, 1, 0), .06 * esc, .05 * esc * alto, 3, giro=.25)], mat, (True, False)), 30, espejo=True)
    u, v, c = (0, 0, 1), (0, 1, 0), z + brazo + .075 * esc
    car.pieza(*loft([aro((x - .055 * esc, y, c), u, v, .092 * esc, .062 * esc * alto, n, 2.6, .5), aro((x - .005, y, c - .004), u, v, .095 * esc, .066 * esc * alto, n, 2.6, .5), aro((x + .05 * esc, y - .006, c - .02 * esc), u, v, .058 * esc, .04 * esc * alto, n, 2.4, .5)], mat, (False, True)), 60, espejo=True)
    V, F = loft([aro((x - .055 * esc, y, c), u, v, .092 * esc, .062 * esc * alto, n, 2.6, .5), aro((x - .05 * esc, y, c), u, v, .078 * esc, .05 * esc * alto, n, 2.6, .5)], 'plastico', (False, False))
    F.append((list(range(n, 2 * n)), 'metal'))
    q = V[n].cross(V[n + 1]) + V[n + 1].cross(V[n + 2]) + V[n + 2].cross(V[n])
    if q.x > 0: F = [(f[::-1], k) for f, k in F]
    for s in (1, -1): car.mete([V3((p.x, p.y, p.z * s)) for p in V], F if s > 0 else [(f[::-1], k) for f, k in F], 30, 'pieza')
    car.pieza(*tubo([(x + .01, y - .045 * esc * alto, z - .03), (x, y - .03 * esc, z + brazo + .03)], [.022, .017], 4, 'plastico', (False, False)), 60, espejo=True)

def manija(car, x, y, lados_=(1, -1), mat='tinte'):
    if car.fino < 2: return
    for s in lados_:
        p, n = car.rayo((x, y, 3 * s), (0, 0, -s))
        base = p - n * .004
        car.mete(*tableta([(-.085, -.012), (-.07, .014), (.075, .014), (.085, -.004), (.07, -.014), (-.07, -.016)], base, (1, 0, 0), V3((1, 0, 0)).cross(n).normalized() * (1 if V3((1, 0, 0)).cross(n).y > 0 else -1), n, .03, .008, mat), 25, 'pieza')

def matricula(car, y, atras, x=0):
    s = -1 if atras else 1
    if not x: x = s * max(s * (car.T if atras else car.Fr)(z, y + a).x for z in (0, .15) for a in (-.09, 0, .09)) + s * .001
    p = V3((x, y, 0))
    car.mete(*tableta([(-.17, -.092), (.17, -.092), (.17, .092), (-.17, .092)], p, (0, 0, 1), (0, 1, 0), (s, 0, 0), .014, .034, 'placa', 'plastico'), 20, 'pieza')

def limpiadores(car, m, zs=((.08, .62), (-.5, .05)), v=.03):
    """Brazos apoyados en el vidrio curvo: cresta de tres puntos con dos caras inclinadas."""
    if car.fino < 2: return
    for za, zb in zs:
        V, F = [], []
        for k in range(3):
            z = za + (zb - za) * k / 2
            y = en_panel(m['pf'], min(abs(z) / m['pf'][-1][0].z, 1), v).y + .022 * k
            p, n = car.rayo((9, y, z), (-1, 0, 0)); w = V3((0, 0, 1)).cross(n).normalized() * .010
            if w.y < 0: w = -w
            V += [p - w + n * .002, p + n * .016, p + w + n * .002]
        for k in (0, 3): F += [([k, k + 3, k + 4, k + 1], 'plastico'), ([k + 1, k + 4, k + 5, k + 2], 'plastico')]
        n = sum((V[F[0][0][i - 1]].cross(V[F[0][0][i]]) for i in range(4)), V3((0, 0, 0)))
        if n.x < 0: F = [(f[::-1], q) for f, q in F]
        car.mete(V, F, 20, 'pieza')

# ---------------------------------------------------------------- hojas de medidas

SEDAN = dict(
    xN=2.15, xR=-2.15, r=.312, R=.352, ejes=(1.33, -1.28), prof=.27,
    fz=[0, .22, .42, .58, .70, .775], rz=[0, .24, .44, .60, .71, .78], lejos_z=(0, 3, 5),
    frente=[(0, 0), (.22, .012), (.42, .055), (.58, .135), (.70, .25), (.775, .385)],
    atras=[(0, 0), (.24, .008), (.44, .035), (.60, .09), (.71, .19), (.78, .36)],
    anchos=[(1.5, .835), (.9, .86), (-.6, .86), (-1.3, .84)],
    extra=[.62, .25, -.2, -.62], extra_lejos=[],
    renglones=[
        dict(y=[(-2.15, .27), (-1.7, .2), (0, .175), (1.7, .185), (2.15, .19)], w=.93, dn=.07, dr=.10),
        dict(y=[(-2.15, .38), (-1.6, .315), (0, .30), (1.65, .31), (2.15, .34)], w=.985, dn=.0, dr=.0),
        dict(y=[(-2.15, .57), (-1.3, .54), (0, .52), (1.3, .52), (2.15, .50)], w=.985, dn=.012, dr=.0),
        dict(y=[(-2.15, .80), (-1.3, .775), (0, .745), (1.3, .72), (1.8, .67), (2.15, .62)], w=1, dn=.055, dr=.045),
        dict(y=[(-2.15, .955), (-1.5, .945), (-.5, .905), (.8, .87), (1.4, .815), (1.8, .745), (2.15, .68)], w=.96, dn=.11, dr=.05),
        dict(y=[(-2.15, 1.0), (-1.5, .995), (-.5, .955), (.8, .925), (1.4, .87), (1.8, .795), (2.15, .715)], w=.885, dn=.19, dr=.10)],
    xc=.90, arco_f=.19, corona_c=.05, cajuela=True, xd=-1.60, arco_r=.10, corona_t=.035,
    xTf=.12, xTr=-1.02, arco_tf=.12, arco_tr=.08, zt=[(-1.05, .53), (-.4, .565), (.15, .55)], yt=[(-1.1, 1.355), (-.75, 1.405), (-.3, 1.42), (.15, 1.375)],
    corona_r=.048)

COMPACTO = dict(
    xN=1.85, xR=-1.85, r=.30, R=.340, ejes=(1.20, -1.20), prof=.26,
    fz=[0, .22, .41, .56, .67, .74], rz=[0, .26, .47, .62, .71, .76], lejos_z=(0, 3, 5),
    frente=[(0, 0), (.22, .016), (.41, .065), (.56, .15), (.67, .235), (.74, .29)],
    atras=[(0, 0), (.26, .012), (.47, .05), (.62, .12), (.71, .20), (.76, .28)],
    anchos=[(1.2, .81), (.7, .83), (-.6, .83), (-1.2, .815)],
    extra=[.42, .0, -.4], extra_lejos=[], pliegue=44,
    renglones=[
        dict(y=[(-1.85, .27), (-1.5, .21), (0, .185), (1.5, .195), (1.85, .2)], w=.93, dn=.06, dr=.08),
        dict(y=[(-1.85, .37), (-1.4, .31), (0, .30), (1.4, .31), (1.85, .34)], w=.985, dn=.0, dr=.0),
        dict(y=[(-1.85, .56), (-1.2, .54), (0, .52), (1.2, .52), (1.85, .50)], w=.985, dn=.01, dr=.0),
        dict(y=[(-1.85, .80), (-1.2, .775), (0, .75), (1.2, .73), (1.55, .69), (1.85, .645)], w=1, dn=.045, dr=.03),
        dict(y=[(-1.85, .955), (-1.2, .945), (-.4, .915), (.7, .89), (1.2, .84), (1.55, .775), (1.85, .715)], w=.955, dn=.10, dr=.07),
        dict(y=[(-1.85, 1.005), (-1.2, 1.0), (-.4, .965), (.7, .945), (1.2, .895), (1.55, .83), (1.85, .755)], w=.89, dn=.18, dr=.12)],
    xc=.74, arco_f=.20, corona_c=.06, cajuela=False,
    xTf=.02, xTr=-1.36, arco_tf=.13, arco_tr=.13, zt=[(-1.4, .55), (-.5, .59), (.05, .565)], yt=[(-1.5, 1.385), (-1.0, 1.44), (-.4, 1.46), (.05, 1.41)],
    corona_r=.05)

SUV = dict(COMPACTO, xTr=-1.52, arco_tr=.09, zt=[(-1.55, .575), (-.5, .60), (.05, .575)], yt=[(-1.6, 1.42), (-1.1, 1.455), (-.4, 1.465), (.05, 1.415)])

PICKUP = dict(
    xN=2.55, xR=-2.47, r=.36, R=.415, ejes=(1.68, -1.52), prof=.3, achata=.97, vuelo=.03,
    fz=[0, .26, .48, .66, .78, .845], rz=[0, .30, .56, .74, .83, .868], lejos_z=(0, 3, 5),
    frente=[(0, 0), (.26, .012), (.48, .05), (.66, .125), (.78, .24), (.845, .39)],
    atras=[(0, 0), (.30, .0), (.56, .004), (.74, .012), (.83, .035), (.868, .10)],
    anchos=[(1.68, .895), (1.0, .905), (-.9, .905), (-1.9, .90)],
    extra=[.95, .45, -.05, -.45], extra_lejos=[], pliegue=36,
    renglones=[
        dict(y=[(-2.47, .50), (-2.0, .42), (0, .37), (2.1, .38), (2.55, .37)], w=.94, dn=.09, dr=.02),
        dict(y=[(-2.47, .58), (-1.9, .47), (0, .455), (2.05, .47), (2.55, .50)], w=.985, dn=.0, dr=.0),
        dict(y=[(-2.47, .75), (0, .67), (1.7, .68), (2.55, .64)], w=1, dn=.0, dr=.0),
        dict(y=[(-2.47, .90), (0, .875), (1.7, .885), (2.1, .86), (2.55, .80)], w=.99, dn=.06, dr=.0),
        dict(y=[(-2.47, 1.055), (-.5, 1.045), (1.0, 1.03), (1.7, 1.0), (2.1, .975), (2.55, .93)], w=.97, dn=.10, dr=.0),
        dict(y=[(-2.47, 1.105), (-.5, 1.10), (1.0, 1.085), (1.7, 1.055), (2.1, 1.025), (2.55, .97)], w=.925, dn=.16, dr=.01)],
    xc=.98, arco_f=.15, corona_c=.055, xd=-.86, caja=dict(grueso=.05, piso=.72, tapa=.075),
    xTf=.33, xTr=-.76, arco_tf=.09, arco_tr=.02, zt=[(-.8, .635), (-.2, .65), (.35, .625)], yt=[(-.8, 1.64), (-.3, 1.67), (.35, 1.625)],
    corona_r=.045)

COMBI = dict(
    xN=2.45, xR=-2.45, r=.335, R=.38, ejes=(1.60, -1.42), prof=.28,
    fz=[0, .28, .52, .70, .81, .86], rz=[0, .30, .56, .75, .85, .885], lejos_z=(0, 3, 5),
    frente=[(0, 0), (.28, .014), (.52, .06), (.70, .14), (.81, .25), (.86, .36)],
    atras=[(0, 0), (.30, .004), (.56, .016), (.75, .045), (.85, .10), (.885, .19)],
    anchos=[(1.6, .90), (1.0, .91), (-1.5, .91), (-2.0, .905)],
    extra=[.85, .2, -.5], extra_lejos=[], pliegue=36,
    renglones=[
        dict(y=[(-2.45, .34), (-2.0, .27), (0, .24), (2.0, .25), (2.45, .25)], w=.94, dn=.06, dr=.05),
        dict(y=[(-2.45, .46), (-1.9, .36), (0, .35), (2.0, .36), (2.45, .40)], w=.985, dn=.0, dr=.0),
        dict(y=[(-2.45, .64), (0, .60), (1.6, .60), (2.45, .58)], w=1, dn=.0, dr=.0),
        dict(y=[(-2.45, .86), (0, .84), (1.6, .83), (2.45, .76)], w=.998, dn=.035, dr=.012),
        dict(y=[(-2.45, 1.09), (0, 1.08), (1.5, 1.05), (2.05, .99), (2.45, .90)], w=.985, dn=.11, dr=.03),
        dict(y=[(-2.45, 1.16), (0, 1.15), (1.5, 1.12), (2.05, 1.05), (2.45, .955)], w=.955, dn=.19, dr=.045)],
    xc=1.78, arco_f=.24, corona_c=.055, cajuela=False,
    xTf=1.08, xTr=-2.20, arco_tf=.15, arco_tr=.06, zt=[(-2.25, .70), (-1.5, .73), (.6, .73), (1.1, .695)], yt=[(-2.3, 2.02), (-1.6, 2.07), (.3, 2.07), (1.1, 1.985)],
    corona_r=.10, canto=(.08, .06), comba=.03)

VAN = COMBI
COMBI = dict(VAN, zt=[(-2.25, .64), (-1.5, .665), (.6, .665), (1.1, .66)], yt=[(-2.3, 2.0), (-2.05, 2.13), (-1.6, 2.19), (.3, 2.19), (.72, 2.14), (1.1, 1.985)], canto=(.30, .12), corona_r=.09)

CAMION = dict(
    xN=4.8, xR=-4.8, r=.48, R=.575, ejes=(2.95, -2.75), prof=.42, vuelo=.0, seg=12, lejos_r=(0, 1, 5), seg_lejos=3,
    fz=[0, .42, .78, 1.02, 1.13, 1.18], rz=[0, .42, .78, 1.02, 1.13, 1.18], lejos_z=(0, 3, 5),
    frente=[(0, 0), (.42, .015), (.78, .06), (1.02, .14), (1.13, .235), (1.18, .36)],
    atras=[(0, 0), (.42, .006), (.78, .025), (1.02, .07), (1.13, .135), (1.18, .24)],
    anchos=[(4.0, 1.2), (0, 1.2), (-4.0, 1.2)],
    extra=[4.1, 1.6, 0, -1.2, -4.0], extra_lejos=[], pliegue=36,
    renglones=[
        dict(y=[(-4.8, .46), (-4.2, .36), (0, .33), (4.2, .34), (4.8, .34)], w=.975, dn=.05, dr=.04),
        dict(y=[(-4.8, .55), (-4.2, .48), (4.2, .48), (4.8, .50)], w=.995, dn=.0, dr=.0),
        dict(y=[(-4.8, .82), (4.8, .80)], w=1, dn=.0, dr=.0),
        dict(y=[(-4.8, 1.14), (4.8, 1.12)], w=1, dn=.01, dr=.0),
        dict(y=[(-4.8, 1.36), (4.8, 1.30)], w=1, dn=.025, dr=.0),
        dict(y=[(-4.8, 1.50), (3.6, 1.50), (4.3, 1.40), (4.8, 1.38)], w=.998, dn=.035, dr=.0)],
    cofre=False, cajuela=False,
    xTf=4.22, xTr=-4.44, arco_tf=.30, arco_tr=.18, zt=[(-4.5, 1.02), (-4, 1.05), (4, 1.05), (4.3, 1.02)], yt=[(-4.5, 2.78), (-4.0, 2.83), (3.8, 2.83), (4.3, 2.78)],
    corona_r=.13, canto=(.16, .11), comba=.012)

# ---------------------------------------------------------------- vehículos

def faro_y_calavera(car, faro, calavera, df, da):
    L, F, T = car.L, car.Fr, car.T
    pf = [dict(L=L, F=F, T=T)[k](a, b) for k, a, b in faro]; zf = ('frente', 'costado', 'cofre')
    car.corta(pf, df, 'faro', zf, r=.03 if car.fino else 0, margen=.007 if car.fino else 0)
    if car.fino == 2: car.cuenca(zf, df)
    car.corta([dict(L=L, F=F, T=T)[k](a, b) for k, a, b in calavera], da, 'calavera', ('cola', 'costado', 'cajuela'), r=.02 if car.fino else 0, margen=.006 if car.fino else 0)

def frontal(car, pol, mat, r=.03, zona='frente', d=(1, 0, 0), **k):
    """Recorte simétrico al frente o atrás; pol en (z, y), solo la mitad derecha."""
    car.corta([(0, y, z) for z, y in pol], d, mat, zona, r=0 if not r or not car.fino else r, **k)

def media(pol, r, n=2):
    """Redondea un polígono simétrico respecto a z=0 y regresa su mitad derecha."""
    p = redondea(pol + [(-z, y) for z, y in pol], r, n)
    return recorta(p, (0, 0), (-1, 0))

def vidrios_extremos(car, m, pb, md, fino):
    """Parabrisas y medallón con cenefa negra. pb/md: (f abajo, f arriba, v abajo, v arriba)."""
    for filas, (fa, fb, va, vb), zona, d in ((m['pf'], pb, 'parabrisas', (1, 0, 0)), (m['pr'], md, 'medallon', (-1, 0, 0))):
        def pol(k):
            q = [en_panel(filas, f, v) for f, v in ((0, va + k), (fa - k, va + k), (fb - k, vb - k), (0, vb - k))]
            # la base y el techo son curvos: se agrega un punto intermedio para seguirlos
            q += [en_panel(filas, fa * .6, va + k), en_panel(filas, fb * .6, vb - k)]
            return [(p.z, p.y) for p in q]
        if fino:
            frontal(car, media(pol(0), .05), 'plastico', 0, zona, d); frontal(car, media(pol(.035), .045), 'vidrio', 0, zona, d)
        else: frontal(car, pol(.02), 'vidrio', 0, zona, d)

def sedan(fino, taxi=False):
    car = Vehiculo(fino); e = SEDAN; m = casco(car, e, BLANCO if taxi else 'tinte')
    if taxi:   # franjas guinda y amarilla bajo la ventana, como en los sitios de Morelia
        franja(car, .785, .835, 'cinta', ('costado',), .035)
        franja(car, .755, .779, 'cinta2', ('costado',), .035)
    L, Fr, T = car.L, car.Fr, car.T
    vidrios_extremos(car, m, (.93, .90, .03, .95), (.90, .88, .06, .93), fino)
    b, t = m['base'], m['rail']
    cristales(car, m, [(.70, b(.7) + .03), (.02, t(.02) - .035), (-.45, t(-.45) - .03), (-.93, t(-.93) - .04), (-1.33, b(-1.33) + .06), (-1.25, b(-1.25) + .03)], [-.27, -1.0])
    forra(car)
    if fino: car.junta([(1.92, 0, .60), (1.80, 0, .635), (1.45, 0, .68), (.98, 0, .69)], (0, 1, 0), ('cofre', 'frente'))
    faro_y_calavera(car, [('F', .40, .565), ('F', .43, .635), ('L', 1.60, .775), ('L', 1.66, .72), ('F', .66, .565)],
                    [('T', .40, .76), ('T', .41, .905), ('L', -1.74, .925), ('L', -1.82, .79), ('T', .62, .71)], (.8, 0, .6), (-.8, 0, .6))
    if fino:
        frontal(car, media([(0, .64), (.36, .64), (.25, .475), (0, .475)], .03), 'plastico', 0)
        frontal(car, [(0, .60), (.335, .60), (.32, .585), (0, .585)], 'metal', 0); frontal(car, [(0, .535), (.285, .535), (.275, .522), (0, .522)], 'metal', 0)
        frontal(car, media([(0, .365), (.42, .365), (.48, .245), (0, .245)], .03), 'plastico', 0)
        car.corta([Fr(.56, .40), Fr(.70, .43), Fr(.70, .30), Fr(.56, .29)], (.85, 0, .5), 'plastico', ('frente', 'costado'), r=.03)
        frontal(car, media([(0, .36), (.40, .36), (.44, .27), (0, .27)], .02), 'plastico', 0, 'cola', (-1, 0, 0))
        # puertas, cofre y cajuela
        s = (0, 0, 1); zc = ('costado', 'cabina')
        car.junta([(.80, .885, 0), (.80, .62, 0), (.74, .33, 0)], s, 'costado')
        car.junta([(-.27, .97, 0), (-.27, .60, 0), (-.30, .33, 0)], s, 'costado')
        car.junta([(-1.16, .98, 0), (-1.08, .80, 0), (-.94, .66, 0), (-.86, .50, 0), (-.84, .33, 0)], s, 'costado')
        car.junta([(.74, .335, 0), (-.84, .335, 0)], s, 'costado')
        car.junta([(-1.70, 0, .60), (-1.95, 0, .60)], (0, 1, 0), 'cajuela')
        car.junta([(0, .97, .585), (0, .72, .57), (0, .645, .49), (0, .645, 0)], (-1, 0, 0), 'cola')
    else: frontal(car, [(0, .64), (.36, .64), (.25, .475), (0, .475)], 'plastico')
    car.refleja()
    habitaculo(car, m, .26, (-.20, .50, -.36), [(-1.02, .50, 0, .60, .52, (-.34, .34))], (-1.22, .96))
    ruedas(car, e, .845, .185, .215, 'aspas' if taxi else 'rayos')
    if fino:
        matricula(car, .42, False); matricula(car, .80, True)
        for x in (-.12, -.93): manija(car, x, .80, mat=BLANCO if taxi else 'tinte')
        limpiadores(car, m)
        car.pieza(*tubo([(-1.95, .235, .45), (-2.13, .235, .45)], .03, 8, 'metal'), 40)
    if taxi:   # copete del techo
        y = car.rayo((-.25, 3, 0), (0, -1, 0))[0].y - .01
        car.pieza(*loft([[V3((-.25 + a * k, y + h, b * k)) for a, b in ((.10, .24), (-.10, .24), (-.10, -.24), (.10, -.24))] for h, k in ((0, 1), (.10, .92), (.125, .8))], 'cinta2', (False, True)), 30)
    espejos(car, .62, .985, .77)
    return car

def ruedas(car, e, z, ancho, rin, estilo='rayos', n=None):
    for x in e['ejes']: rueda(car, x, z, e['r'], ancho, rin, estilo, n or (6, 11, 0)[car.fino])

def compacto(fino, suv=False):
    car = Vehiculo(fino); e = SUV if suv else COMPACTO; m = casco(car, e); L, Fr, T = car.L, car.Fr, car.T
    vidrios_extremos(car, m, (.93, .90, .03, .95), (.88, .84, .08, .88), fino)
    b, t = m['base'], m['rail']
    cristales(car, m, [(.55, b(.55) + .03), (-.06, t(-.06) - .035), (-.5, t(-.5) - .03), (-1.12, t(-1.12) - .04), *([(-1.34, t(-1.34) - .06), (-1.50, b(-1.5) + .06)] if suv else [(-1.36, b(-1.36) + .12)]), (-1.20, b(-1.2) + .03)], [-.36, -1.02])
    forra(car)
    if suv:   # molduras negras de las salpicaderas y el estribo
        for cx in e['ejes']: car.corta([(cx + .385 * math.cos(k * math.pi / 12), e['r'] + .385 * math.sin(k * math.pi / 12), 0) for k in range(24)], (0, 0, 1), 'plastico', ('costado', 'cola', 'frente'))
        franja(car, 0, .43, 'plastico', ('costado', 'cola', 'frente'))
    if fino: car.junta([(1.66, 0, .54), (1.55, 0, .585), (1.2, 0, .64), (.82, 0, .66)], (0, 1, 0), ('cofre', 'frente'))
    faro_y_calavera(car, [('F', .42, .625), ('F', .42, .715), ('L', 1.42, .835), ('L', 1.44, .755), ('F', .62, .625)] if suv else [('F', .40, .60), ('F', .44, .70), ('L', 1.37, .845), ('L', 1.42, .74), ('F', .62, .575)],
                    [('T', .60, .70), ('T', .58, .97), ('L', -1.52, .985), ('L', -1.55, .82), ('T', .68, .69)], (.8, 0, .6), (-.75, 0, .66))
    if fino and suv:
        frontal(car, media([(0, .715), (.375, .715), (.34, .53), (0, .53)], .03), 'plastico', 0)
        for y in (.57, .615, .66): frontal(car, [(0, y), (.345, y), (.35, y + .014), (0, y + .014)], 'metal', 0)
    elif fino:
        frontal(car, media([(0, .655), (.32, .665), (.29, .60), (0, .585)], .02), 'plastico', 0)
        frontal(car, [(0, .625), (.27, .637), (.27, .625), (0, .612)], 'metal', 0)
    if fino:
        frontal(car, media([(0, .43), (.36, .43), (.46, .28), (0, .245)], .05), 'plastico', 0)
        car.corta([Fr(.53, .37), Fr(.62, .38), Fr(.62, .30), Fr(.53, .29)], (.85, 0, .5), 'faro', 'frente', r=.03, margen=.014)
        frontal(car, media([(0, .37), (.46, .37), (.50, .27), (0, .27)], .03), 'plastico', 0, 'cola', (-1, 0, 0))
        s = (0, 0, 1)
        car.junta([(.66, .905, 0), (.66, .62, 0), (.60, .33, 0)], s, 'costado')
        car.junta([(-.36, .98, 0), (-.36, .60, 0), (-.38, .33, 0)], s, 'costado')
        car.junta([(-1.10, .99, 0), (-1.02, .80, 0), (-.87, .65, 0), (-.80, .50, 0), (-.78, .33, 0)], s, 'costado')
        car.junta([(.60, .335, 0), (-.78, .335, 0)], s, 'costado')
        car.junta([(0, .99, .565), (0, .70, .565), (0, .575, .50), (0, .575, 0)], (-1, 0, 0), 'cola')
        frontal(car, media([(0, .925), (.16, .925), (.16, .895), (0, .895)], .01, 1), 'metal', 0, 'cola', (-1, 0, 0))
    else: frontal(car, [(0, .43), (.36, .43), (.46, .28), (0, .245)], 'plastico')
    car.refleja()
    kx, ky, kz, dy = (1.19, 1.10, 1.09, .055) if suv else (1, 1, 1, 0); X, Y = lambda x: x * kx, lambda y: dy + y * ky
    if suv:
        car.estira(kx, ky, kz, dy, m)
        habitaculo(car, m, .40, (-.28, .70, -.38), [(-1.16, .71, 0, .60, .54, (-.32, .32))], (-1.40, 1.13), .30)
        ruedas(car, dict(ejes=[X(x) for x in e['ejes']], r=.355), .885, .21, .25, 'grueso')
    else:
        habitaculo(car, m, .27, (-.30, .53, -.34), [(-1.02, .54, 0, .56, .50, (-.3, .3))], (-1.20, .98), .27)
        ruedas(car, e, .815, .175, .205, 'fino')
    if fino:
        matricula(car, Y(.47 if suv else .50), False); matricula(car, Y(.74), True)
        for x in (-.22, -.93): manija(car, X(x), Y(.82))
        limpiadores(car, m, ((.06, .58), (-.48, .03)))
        # tercera luz y limpiador trasero
        p = T(0, Y(1.375)); car.mete(*tableta([(-.13, -.012), (.13, -.012), (.12, .012), (-.12, .012)], p - V3((-.004, 0, 0)), (0, 0, 1), (0, 1, 0), V3((-1, .15, 0)).normalized(), .022, .006, 'calavera', 'plastico'), 20, 'pieza')
        if suv:
            for s in (1, -1):
                q = [car.rayo((x, 4, .60 * s), (0, -1, 0))[0] for x in (.0, -.45, -.9, -1.35, -1.65)]
                car.pieza(*tubo([q[0], *[a + V3((0, .045, 0)) for a in q[1:-1]], q[-1]], .016, 5, 'metal'), 60)
    espejos(car, X(.50), Y(1.01), .745 * kz, 1.15 if suv else 1, 'plastico' if suv else 'tinte')
    return car

def pickup(fino):
    car = Vehiculo(fino); e = PICKUP; m = casco(car, e); L, Fr, T = car.L, car.Fr, car.T
    vidrios_extremos(car, m, (.94, .91, .03, .95), (.84, .84, .14, .88), fino)
    b, t = m['base'], m['rail']
    cristales(car, m, [(.80, b(.8) + .035), (.24, t(.24) - .035), (-.2, t(-.2) - .035), (-.70, t(-.7) - .035), (-.76, b(-.76) + .035)], [-.03])
    forra(car)
    if fino: car.junta([(2.43, 0, .57), (2.34, 0, .625), (2.2, 0, .69), (1.7, 0, .74), (1.06, 0, .755)], (0, 1, 0), ('cofre', 'frente'))
    faro_y_calavera(car, [('F', .47, .74), ('F', .47, .915), ('L', 2.10, .945), ('L', 2.14, .80), ('F', .70, .72)],
                    [('T', .765, .74), ('T', .765, 1.03), ('L', -2.36, 1.03), ('L', -2.36, .74)], (.8, 0, .6), (-.8, 0, .6))
    if fino:
        frontal(car, media([(0, .90), (.42, .90), (.40, .745), (0, .745)], .03), 'metal', 0)
        frontal(car, media([(0, .88), (.40, .88), (.38, .765), (0, .765)], .02), 'plastico', 0)
        frontal(car, [(0, .83), (.39, .83), (.385, .815), (0, .815)], 'metal', 0)
        # defensa negra que abraza la esquina
        car.corta([Fr(0, .68) - V3((0, 0, .15)), Fr(0, .40) - V3((0, .06, .15)), (2.14, .34, .87), (2.14, .66, .87)], (.7, 0, .7), 'plastico', 'frente')
        frontal(car, [(0, .62), (.36, .62), (.40, .50), (0, .50)], 'interior', 0)
        car.corta([Fr(.60, .60), Fr(.70, .60), Fr(.70, .51), Fr(.60, .51)], (.85, 0, .5), 'faro', 'frente', r=.035)
        s = (0, 0, 1)
        car.junta([(.93, 1.045, 0), (.93, .72, 0), (.90, .48, 0)], s, 'costado')
        car.junta([(-.03, 1.10, 0), (-.03, .48, 0)], s, 'costado')
        car.junta([(-.80, 1.10, 0), (-.80, .80, 0), (-.72, .62, 0), (-.70, .48, 0)], s, 'costado')
        car.junta([(.90, .485, 0), (-.70, .485, 0)], s, 'costado')
        car.junta([(-.885, 1.2, 0), (-.885, .38, 0)], s, 'costado', ancho=.028)
        car.junta([(0, 1.12, .74), (0, .67, .74), (0, .67, 0)], (-1, 0, 0), 'cola')
        frontal(car, media([(0, .985), (.11, .985), (.11, .92), (0, .92)], .015, 1), 'plastico', 0, 'cola', (-1, 0, 0))
    else:
        frontal(car, [(0, .90), (.42, .90), (.40, .745), (0, .745)], 'plastico')
        car.corta([Fr(0, .68) - V3((0, 0, .15)), Fr(0, .40) - V3((0, .06, .15)), (2.14, .40, .87), (2.14, .66, .87)], (.7, 0, .7), 'plastico', ('frente', 'costado'))
    car.refleja()
    habitaculo(car, m, .48, (.10, .72, -.38), [(-.50, .74, 0, .62, .50)], None, .28)
    ruedas(car, e, .905, .22, .245, 'grueso')
    if fino:
        # defensa trasera con escalón
        def r(x0, z, k): return [V3((x0 + a, y, z)) for a, y in ((.10, .47 + k), (-.045, .47 + k), (-.065, .50 + k), (-.065, .60 - k), (-.05, .62 - k), (.10, .62 - k))]
        car.pieza(*loft([r(-2.44, -.87, .01), r(-2.47, -.78, 0), r(-2.485, -.4, 0), r(-2.485, .4, 0), r(-2.47, .78, 0), r(-2.44, .87, .01)], 'metal'), 30)
        matricula(car, .56, False); matricula(car, .545, True, -2.552)
        for x in (.12, -.62): manija(car, x, .97, mat='plastico')
        limpiadores(car, m)
        car.pieza(*tubo([(-1.95, .42, -.55), (-2.4, .40, -.6)], .032, 8, 'metal'), 40)
        # costillas del piso de la caja
        for z in (-.6, -.36, -.12, .12, .36, .6):
            V = [V3(p) for p in ((-.88, .722, z - .05), (-2.38, .722, z - .05), (-2.38, .722, z + .05), (-.88, .722, z + .05), (-.88, .738, z - .03), (-2.38, .738, z - .03), (-2.38, .738, z + .03), (-.88, .738, z + .03))]
            car.mete(V, [([4, 5, 6, 7], 'plastico'), ([0, 1, 5, 4], 'plastico'), ([3, 7, 6, 2], 'plastico')], 20, 'pieza')
        # tolvas dentro de la caja
        for s in (1, -1):
            V = [V3((e['ejes'][1] + .42 * math.cos(math.pi * k / 6), .72 + .20 * math.sin(math.pi * k / 6) ** .7 if 0 < k < 6 else .72, s * z)) for z in (.79, .57) for k in range(7)]
            F = [([k, k + 1, k + 8, k + 7], 'tinte') for k in range(6)] + [([7 + k for k in range(7)], 'tinte')]
            q = (V[8] - V[7]).cross(V[9] - V[7])
            if q.z * s > 0: F[-1] = (F[-1][0][::-1], 'tinte')
            q = (V[1] - V[0]).cross(V[7] - V[0])
            if q.y * 1 + q.x < 0: F[:-1] = [(f[::-1], k) for f, k in F[:-1]]
            car.mete(V, F, 40, 'pieza')
    else:
        car.pieza(*loft([[V3((x, y, z)) for y, z in ((.47, -.86), (.62, -.86), (.62, .86), (.47, .86))] for x in (-2.42, -2.55)], 'metal', (False, True)), 20)
    espejos(car, .72, 1.18, .83, 1.25, 'plastico', alto=1.25)
    return car

def franja(car, y0, y1, mat, zonas, sube=0.):
    """Franja horizontal pintada alrededor de la carrocería (se corta con dos planos)."""
    bm, zs = car.bm, {car.z(k) for k in zonas}
    for y in (y0, y1):
        fs = [f for f in bm.faces if f[car.zona] in zs]
        fs = bmesh.ops.triangulate(bm, faces=fs)['faces']
        g = set(fs)
        for f in fs: g.update(f.edges); g.update(f.verts)
        bmesh.ops.bisect_plane(bm, geom=list(g), dist=2e-5, plane_co=(0, y, 0), plane_no=(sube, 1, 0))
    for f in bm.faces:
        c = f.calc_center_median()
        if f[car.zona] in zs and y0 < c.y + sube * c.x < y1: f.material_index = NOMBRES.index(mat)
    bm.normal_update(); car.arbol = None

BLANCO = 'placa'   # lámina blanca fija de combi y camión: el visor solo tiñe "tinte"

def combi(fino, van=False):
    car = Vehiculo(fino); e = VAN if van else COMBI; M = 'tinte' if van else BLANCO; m = casco(car, e, M); L, Fr, T = car.L, car.Fr, car.T
    if not van:   # franja ancha del color de la ruta entre dos hilos
        franja(car, .86, 1.05, 'tinte', ('costado', 'cola'))
        if fino == 2:
            for y in (.825, 1.07): franja(car, y, y + .015, 'tinte', ('costado', 'cola'))
    vidrios_extremos(car, m, (.94, .91, .03, .90), (.84, .84, .10, .72), fino)
    b, t = m['base'], m['rail']
    arriba = lambda x: 1.80
    cristales(car, m, [(1.44, b(1.44) + .07), (.98, arriba(0)), (.62, arriba(0)), (.62, b(.6) + .05), (1.3, b(1.3) + .05)], [], poste=.0)
    if van: pass
    elif fino:
        cristales(car, m, [(.50, b(.5) + .06), (.50, arriba(0)), (-2.10, arriba(0)), (-2.12, b(-2.1) + .06)], [-.42, -1.27], poste=.08)
    else: _lado(car, [(.50, 1.21), (.50, 1.80), (-2.1, 1.80), (-2.1, 1.21)], 'vidrio')
    forra(car)
    if fino: car.junta([(2.27, 0, .64), (2.16, 0, .70), (1.98, 0, .755), (1.84, 0, .77)], (0, 1, 0), ('cofre', 'frente'))
    faro_y_calavera(car, [('F', .48, .72), ('F', .50, .87), ('L', 2.10, .955), ('L', 2.12, .80), ('F', .72, .69)],
                    [('T', .72, .70), ('T', .72, 1.13), ('L', -2.33, 1.13), ('L', -2.33, .70)], (.8, 0, .6), (-.8, 0, .6))
    if fino:
        frontal(car, media([(0, .86), (.44, .86), (.42, .745), (0, .73)], .03), 'plastico', 0)
        frontal(car, [(0, .805), (.42, .81), (.42, .796), (0, .79)], 'metal', 0)
        frontal(car, media([(0, .47), (.52, .47), (.56, .34), (0, .33)], .03), 'plastico', 0)
        car.corta([Fr(.62, .47), Fr(.72, .47), Fr(.72, .38), Fr(.62, .38)], (.85, 0, .5), 'faro', 'frente', r=.035, margen=.012)
        frontal(car, [(0, .56), (.95, .56), (.95, .30), (0, .30)], 'plastico', 0, 'cola', (-1, 0, 0))
        s = (0, 0, 1)
        car.junta([(1.32, 1.075, 0), (1.29, .88, 0), (1.17, .70, 0), (1.14, .37, 0)], s, 'costado')
        car.junta([(.56, 1.16, 0), (.56, .37, 0)], s, 'costado')
        car.junta([(1.14, .375, 0), (.56, .375, 0)], s, 'costado')
        car.junta([(.56, b(.56) - .02, 0), (.56, 1.92, 0)], s, 'cabina')
        car.junta([(0, 1.2, .70), (0, .59, .70), (0, .59, 0)], (-1, 0, 0), 'cola')
        car.junta([(0, 1.12, .70), (0, 1.94, .635), (0, 1.94, 0)], (-1, 0, 0), 'medallon')
    else:
        frontal(car, [(0, .86), (.44, .86), (.42, .745), (0, .73)], 'plastico')
    car.refleja()
    if van: habitaculo(car, m, .52, (.98, .90, -.40), [], None, .22, .42)
    else: habitaculo(car, m, .52, (.98, .90, -.40), [(.02, .88, -.28, .50, .50), (-.72, .88, -.28, .50, .50), (-1.50, .88, -.28, .50, .50), (-.72, .88, .62, .2, .50), (-1.50, .88, .62, .2, .50)], None, .22)
    if fino == 2 and not van:
        for p in ((.02, .91, -.5), (-.72, .91, .62), (-1.50, .91, -.1)): sentado(car, *p)
    if fino:
        # puerta corrediza del lado derecho (banqueta) y su riel
        s = (0, 0, 1)
        car.junta([(-.42, 1.16, 0), (-.42, .37, 0)], s, 'costado'); car.junta([(-.42, 1.13, 0), (-.42, 1.92, 0)], s, 'cabina')
        car.junta([(.56, .375, 0), (-.42, .375, 0)], s, 'costado'); car.junta([(-.42, 1.10, 0), (-2.0, 1.10, 0)], s, 'costado', ancho=.02)
        matricula(car, .60, False); matricula(car, .80, True)
        manija(car, .72, .99, mat='plastico'); manija(car, .40, .99, (1,), 'plastico')
        p = T(0, .96); car.mete(*tableta([(-.12, -.02), (.12, -.02), (.12, .02), (-.12, .02)], p - V3((-.004, 0, 0)), (0, 0, 1), (0, 1, 0), (-1, 0, 0), .025, .008, 'plastico'), 20, 'pieza')
        limpiadores(car, m, ((.06, .66), (-.6, .02)))
    # letrero de ruta sobre el toldo, con el color de la ruta
    y = 2.09
    if van: pass
    elif fino:
        def r(x, h, w): return [V3((x, a, z)) for a, z in ((y - .02, -w), (y + h - .03, -w), (y + h, -w + .04), (y + h, w - .04), (y + h - .03, w), (y - .02, w))]
        car.pieza(*loft([r(.84, .06, .40), r(.90, .145, .43), r(1.00, .155, .44), r(1.03, .155, .44)], 'tinte'), 30)
        car.mete(*tableta([(-.42, -.06), (.42, -.06), (.42, .06), (-.42, .06)], (1.028, y + .072, 0), (0, 0, 1), (0, 1, 0), (1, 0, 0), .012, .01, 'faro', 'tinte'), 20, 'pieza')
    else: car.pieza(*loft([[V3((x, a, z)) for a, z in ((y, -.46), (y + .2, -.46), (y + .2, .46), (y, .46))] for x in (.86, 1.03)], 'tinte', mats=['tinte']), 20)
    if van and fino == 2:   # tableros hundidos de la caja
        for s in (1, -1):
            for a, b_ in ((.34, -.34), (-.50, -1.26), (-1.40, -2.08)):
                car.junta([(a, 1.28, 0), (a, 1.80, 0), (b_, 1.80, 0), (b_, 1.28, 0), (a, 1.28, 0)], (0, 0, s), 'cabina')
    ruedas(car, e, .895, .20, .215, 'acero')
    espejos(car, 1.40, 1.33, .86, 1.2, 'plastico', brazo=.09, alto=1.6)
    return car

def camion(fino):
    car = Vehiculo(fino); e = CAMION; m = casco(car, e, BLANCO); L, Fr, T = car.L, car.Fr, car.T
    franja(car, 1.12, 1.40, 'tinte', ('costado', 'cola', 'frente'))
    # franja alta del color de la ruta y toldo blanco
    franja(car, 2.40, 2.70, 'tinte', ('cabina', 'medallon', 'parabrisas') if fino else ('cabina', 'parabrisas'))
    pol = [(0, 1.50), (.94, 1.52), (.98, 1.60), (.965, 2.36), (.93, 2.40), (0, 2.42)]
    if fino:
        frontal(car, media(pol, .05), 'plastico', 0, 'parabrisas');
        frontal(car, media([(0, 1.53), (.92, 1.55), (.945, 1.62), (.93, 2.34), (.90, 2.37), (0, 2.39)], .04), 'vidrio', 0, 'parabrisas')
        car.junta([(0, 1.50, .0), (0, 2.42, .0)], (1, 0, 0), 'parabrisas', ancho=.05, mat='plastico')
        frontal(car, media([(0, 2.46), (.78, 2.46), (.78, 2.66), (0, 2.66)], .02), 'plastico', 0, 'parabrisas')
        frontal(car, media([(0, 2.49), (.75, 2.49), (.75, 2.63), (0, 2.63)], .01, 1), 'faro', 0, 'parabrisas')
        frontal(car, media([(0, 1.72), (.80, 1.72), (.80, 2.30), (0, 2.30)], .06), 'plastico', 0, 'medallon', (-1, 0, 0))
        frontal(car, media([(0, 1.75), (.77, 1.75), (.77, 2.27), (0, 2.27)], .05), 'vidrio', 0, 'medallon', (-1, 0, 0))
    else:
        frontal(car, [(0, 1.52), (.93, 1.54), (.92, 2.38), (0, 2.40)], 'vidrio', 0, 'parabrisas'); frontal(car, [(0, 2.47), (.76, 2.47), (.76, 2.65), (0, 2.65)], 'faro', 0, 'parabrisas')
        frontal(car, [(0, 1.74), (.78, 1.74), (.78, 2.28), (0, 2.28)], 'vidrio', 0, 'medallon', (-1, 0, 0))
    faro_y_calavera(car, [('F', .74, .84), ('F', .74, 1.06), ('F', 1.08, 1.06), ('F', 1.08, .84)],
                    [('T', .84, .86), ('T', .84, 1.30), ('T', 1.06, 1.30), ('T', 1.06, .86)], (.85, 0, .5), (-.85, 0, .5))
    # defensas oscuras
    zf, zr = [(0, .74), (1.3, .74), (1.3, .30), (0, .30)], [(0, .70), (1.3, .70), (1.3, .30), (0, .30)]
    frontal(car, zf, 'plastico', 0)
    if fino: frontal(car, zr, 'plastico', 0, 'cola', (-1, 0, 0))
    if fino:
        frontal(car, media([(0, 1.06), (.60, 1.06), (.55, .82), (0, .82)], .03), 'plastico', 0)
        for y in (.88, .94, 1.0): frontal(car, [(0, y), (.56, y), (.56, y + .014), (0, y + .014)], 'metal', 0)
        frontal(car, media([(0, 1.26), (.62, 1.26), (.62, .86), (0, .86)], .03), 'interior', 0, 'cola', (-1, 0, 0))
        for y in (.93, 1.01, 1.09, 1.17): frontal(car, [(0, y), (.59, y), (.59, y + .03), (0, y + .03)], 'plastico', 0, 'cola', (-1, 0, 0))
        car.corta([Fr(.80, .62), Fr(.92, .62), Fr(.92, .52), Fr(.80, .52)], (.85, 0, .5), 'faro', 'frente', r=.04)
    car.refleja()
    # costados: el derecho lleva dos puertas
    PUERTAS = ((4.36, 3.62), (-.35, -1.45))
    vent = {1: [(3.40, 2.34), (2.24, 1.18), (1.08, .02), (-1.72, -2.82), (-2.92, -4.02)],
            -1: [(4.30, 3.48), (3.36, 2.26), (2.14, 1.04), (.92, -.18), (-.30, -1.40), (-1.52, -2.62), (-2.74, -3.94)]}
    for s, lista in vent.items():
        d = (0, 0, s)
        if fino:
            for a, b in lista:
                y0 = 1.58
                car.corta([(x, y, 0) for x, y in redondea([(a, y0), (b, y0), (b, 2.34), (a, 2.34)], .05, 1)], d, 'plastico', 'cabina')
                q = [(a - .03, y0 + .03), (b + .03, y0 + .03), (b + .03, 2.31), (a - .03, 2.31)]
                car.corta([(x, y, 0) for x, y in q], d, 'vidrio', 'cabina')
                car.junta([(a - .04, 2.09, 0), (b + .04, 2.09, 0)], d, 'cabina', ancho=.025, mat='metal')
        else:
            for a, b in ([(3.40, .02), (-1.72, -4.02)] if s > 0 else [(4.3, -3.94)]): car.corta([(a, 1.58, 0), (b, 1.58, 0), (b, 2.34, 0), (a, 2.34, 0)], d, 'vidrio', 'cabina')
    for a, b in PUERTAS:
        z = ('costado', 'cabina'); c = (a + b) / 2
        if not fino:
            car.corta([(a, .42, 0), (b, .42, 0), (b, 2.36, 0), (a, 2.36, 0)], (0, 0, 1), 'vidrio', z); continue
        car.corta([(a, .38, 0), (b, .38, 0), (b, 2.36, 0), (a, 2.36, 0)], (0, 0, 1), 'plastico', z)
        for p, q in ((a - .04, c + .025), (c - .025, b + .04)):
            car.corta([(p, 1.02, 0), (q, 1.02, 0), (q, 2.30, 0), (p, 2.30, 0)], (0, 0, 1), 'vidrio', z, r=.03, n=1)
            car.corta([(p, .46, 0), (q, .46, 0), (q, .94, 0), (p, .94, 0)], (0, 0, 1), 'vidrio', z, r=.03, n=1)
    forra(car)
    filas = [2.55 - .80 * i for i in range(9)]
    habitaculo(car, m, .86, (3.55, 1.36, -.72), [(x, 1.34, z, .43, .62) for x in filas for z in (-.72, .72) if z < 0 or not -1.9 < x < .1], None, .40)
    if fino == 2:
        for i, x in enumerate(filas):
            if i in (0, 2, 3, 6): sentado(car, x, 1.37, -.72 - .2 * (-1) ** i)
            if i in (1, 7): sentado(car, x, 1.37, .8)
    if fino:
        s = (0, 0, 1)
        for d in (s, (0, 0, -1)):
            car.junta([(2.28, .60, 0), (-2.08, .60, 0)], d, 'costado', ancho=.03, mat='plastico')
        matricula(car, .60, False); matricula(car, .58, True)
        # limpiadores
        for za in (.12, -.80):
            p, _ = car.rayo((9, 1.56, za), (-1, 0, 0)); q, n = car.rayo((9, 1.66, za + .68), (-1, 0, 0))
            car.pieza(*tubo([p + n * .015, q + n * .015], .010, 3, 'plastico', (False, False)), 20)
        # escotillas, unidad de techo y luces de gálibo
        def tapa(x, l, w, h, mat):
            y = 2.83 + e['corona_r'] - .05
            k = .06
            def r(yy, q): return [V3((x + a * (l / 2 - q) , yy, b * (w / 2 - q))) for a, b in ((1, .8), (.86, 1), (-.86, 1), (-1, .8), (-1, -.8), (-.86, -1), (.86, -1), (1, -.8))]
            car.pieza(*loft([r(y, 0), r(y + h - .03, .01), r(y + h, k)], mat, (False, True)), 30)
        tapa(2.1, .8, .8, .11, BLANCO); tapa(-3.2, .8, .8, .11, BLANCO); tapa(-.6, 1.9, 1.35, .22, BLANCO)
        for z in (-.8, -.4, 0, .4, .8):
            p, n = car.rayo((4.30, 4, z), (0, -1, 0))
            car.mete(*tableta([(-.05, -.03), (.05, -.03), (.05, .03), (-.05, .03)], p - n * .005, (0, 0, 1), V3((0, 0, 1)).cross(n) * -1, n, .035, .012, 'faro'), 20, 'pieza')
        # escape
        car.pieza(*tubo([(-4.4, .36, -.7), (-4.78, .34, -.7)], .05, 8, 'metal'), 40)
    else:
        V, F = loft([[V3((x, y, z)) for x, z in ((.35, -.67), (.35, .67), (-1.55, .67), (-1.55, -.67))] for y in (2.9, 3.13)], BLANCO, (False, True)); car.pieza(V, F, 20)
    ruedas(car, e, 1.185, .28, .30, 'acero', None)
    # espejos de brazo, por delante del parabrisas
    if fino:
        for s in (1, -1):
            pts = [(4.40, 2.44, 1.02), (4.67, 2.46, 1.24), (4.72, 2.30, 1.34)]
            car.pieza(*tubo([(x, y, z * s) for x, y, z in pts], .018, 5, 'plastico'), 60)
            car.pieza(*loft([aro((4.68, 2.07, 1.34 * s), (0, 0, 1), (0, 1, 0), .10, .24, 10, 3.2, .5), aro((4.72, 2.07, 1.34 * s), (0, 0, 1), (0, 1, 0), .105, .245, 10, 3.2, .5), aro((4.77, 2.07, 1.34 * s), (0, 0, 1), (0, 1, 0), .07, .2, 10, 3, .5)], 'plastico', (False, True)), 45)
            V = aro((4.677, 2.07, 1.34 * s), (0, 0, 1), (0, 1, 0), .10, .24, 10, 3.2, .5); f = list(range(10))
            q = V[0].cross(V[1]) + V[1].cross(V[2]) + V[2].cross(V[0]); car.mete(V, [(f if q.x < 0 else f[::-1], 'metal')], 20, 'pieza')
    else:
        V = [V3((4.72, y, z)) for y, z in ((1.84, 1.24), (2.32, 1.24), (2.32, 1.44), (1.84, 1.44))]
        for s in (1, -1): car.mete([V3((p.x, p.y, p.z * s)) for p in V] + [V3((p.x - .01, p.y, p.z * s)) for p in V], [([0, 1, 2, 3], 'plastico'), ([7, 6, 5, 4], 'plastico')], 20, 'pieza')
    return car

def vocho(fino):
    """Sedán de motor trasero de los sesenta: cuerpo torneado, cabina de burbuja, cuatro salpicaderas sueltas y estribos."""
    car = Vehiculo(fino); X, Y, Z = V3((1, 0, 0)), V3((0, 1, 0)), V3((0, 0, 1)); na = (8, 16, 36)[fino]; r, ejes = .315, (1.20, -1.20)
    est = [(1.80, .14, .42, .66), (1.74, .32, .37, .765), (1.60, .43, .33, .85), (1.35, .48, .30, .905), (1.0, .55, .29, .925), (.66, .60, .28, .918), (.0, .655, .28, .90), (-.6, .655, .28, .905), (-1.0, .62, .29, .90), (-1.3, .56, .31, .855), (-1.55, .48, .34, .755), (-1.75, .36, .38, .62), (-1.84, .18, .42, .52)]
    cw, cb, ct = (curva([(q[0], q[k]) for q in est]) for k in (1, 2, 3))
    xs = [q[0] for q in est] if fino < 2 else [1.80, 1.775, 1.74, 1.68, 1.60, 1.48, 1.35, 1.18, 1.0, .83, .66, .35, .0, -.3, -.6, -.8, -1.0, -1.15, -1.3, -1.43, -1.55, -1.66, -1.75, -1.805, -1.84]
    if not fino: xs = [1.80, 1.60, 1.0, .0, -1.0, -1.55, -1.84]
    def cuerpo(x):
        a, b, w = cb(x), ct(x), cw(x)
        if not fino: # ocho lados de elipse adelgazan los hombros y la cabina queda en el aire
            d = [(.82 * w, a), (w, a + .35 * (b - a)), (.98 * w, a + .84 * (b - a)), (.78 * w, b)]; return [V3((x, y, z)) for z, y in d] + [V3((x, y, -z)) for z, y in d[::-1]]
        return aro((x, (a + b) / 2, 0), Z, Y, w, (b - a) / 2, na, 3., .5)
    V, F = loft([cuerpo(x) for x in xs], 'tinte'); car.pieza(V, F, 50, 'costado')
    # cabina: plantas de la ventana al techo
    pl = [(.875, .68, -1.20, .625), (.98, .605, -1.155, .612), (1.10, .52, -1.08, .588), (1.22, .42, -.97, .552), (1.33, .29, -.80, .495), (1.41, .12, -.60, .40), (1.455, -.06, -.42, .27), (1.475, -.19, -.30, .10)]
    if not fino: pl = [pl[i] for i in (0, 2, 4, 6)]
    def planta(y, a, b, w, k=na): return aro(((a + b) / 2, y, 0), X, Z, (a - b) / 2, w, k, 2.7, .5)
    V, F = loft([planta(*q) for q in pl], 'tinte', (False, True)); car.pieza(V, F, 50, 'cabina')
    wz = curva([(q[0], q[3]) for q in pl])
    for s in (1, -1):
        d = (0, 0, s); v1 = [(.44, .935), (.285, 1.27), (-.20, 1.315), (-.20, .935)]; v2 = [(-.27, .935), (-.27, 1.315), (-.56, 1.27), (-.80, 1.06), (-.80, .945)]
        for v in ((v1, v2) if fino else ([(.42, .95), (.28, 1.29), (-.52, 1.29), (-.76, 1.05), (-.74, .95)],)):
            car.corta([(x, y, 0) for x, y in v], d, 'vidrio', 'cabina', r=.05 if fino else 0, margen=.018 if fino else 0)
    for d, v in (((1, 0, 0), [(.47, .955), (.43, 1.27), (.20, 1.30)]), ((-1, 0, 0), [(.36, 1.00), (.32, 1.24), (.15, 1.27)])):
        car.corta([(0, y, z * s) for z, y in v for s in (1, -1)], d, 'vidrio', 'cabina', r=.06 if fino else 0, margen=.018 if fino else 0)
    forra(car)
    s = (0, 0, 1)
    for s in ((0, 0, 1), (0, 0, -1)): car.junta([(.53, .93, 0), (.55, .70, 0), (.50, .36, 0), (-.235, .36, 0), (-.235, .93, 0)], s, 'costado')
    car.junta([(1.70, 0, .22), (1.45, 0, .33), (1.05, 0, .40), (.74, 0, .42)], (0, 1, 0), 'costado'); car.junta([(1.70, 0, -.22), (1.45, 0, -.33), (1.05, 0, -.40), (.74, 0, -.42)], (0, 1, 0), 'costado')
    car.junta([(0, .84, .30), (0, .60, .33), (0, .47, .20), (0, .47, -.20), (0, .60, -.33), (0, .84, -.30), (0, .84, .30)], (-1, 0, 0), 'costado')
    # salpicaderas: bóveda sobre cada rueda que baja por delante y por detrás
    nt, nv = ((4, 2), (8, 3), (20, 8))[fino]
    for cx, sg in ((1.20, 1), (-1.20, -1)):
        G = []
        for i in range(nt + 1):
            a = math.radians((-6 if sg > 0 else -16) + (202 if sg > 0 else 202) * i / nt); c, si = math.cos(a), math.sin(a); fuera = max(0, c * sg); largo = 1 + .40 * fuera + .10 * max(0, -c * sg)
            fila = []
            for j in range(nv + 1):
                u = math.pi / 2 * j / nv; R = .375 + .135 * math.cos(u) ** .8 * (1 if si > 0 else .6)
                fila.append(V3((cx + R * c * largo, r + .01 + R * si, .27 + .495 * math.sin(u) ** .8 * (1 - .13 * fuera))))
            G.append(fila)
        V = [p for f in G for p in f]; m1 = nv + 1
        for lado in (1, -1):
            W = [V3((p.x, p.y, p.z * lado)) for p in V]; F = []
            for i in range(nt):
                for j in range(nv):
                    f = [i * m1 + j, (i + 1) * m1 + j, (i + 1) * m1 + j + 1, i * m1 + j + 1]; q = (W[f[1]] - W[f[0]]).cross(W[f[2]] - W[f[1]]); h = sum((W[k] for k in f), V3((0, 0, 0))) / 4 - V3((cx, r, .38 * lado))
                    F.append((f if q.dot(h) > 0 else f[::-1], 'tinte'))
            car.mete(W, F, 60, 'pieza')
            # el hueco, visto desde fuera
            n0 = len(W); B = [W[i * m1 + nv] for i in range(nt + 1)]; H = [V3((cx + (p.x - cx) * .99, p.y, .42 * lado)) for p in B]; F = [([i, i + 1, nt + 1 + i + 1, nt + 1 + i], 'interior') for i in range(nt)] + [([nt + 1 + i for i in range(nt + 1)], 'interior')] if fino == 2 else [(list(range(nt + 1)), 'interior')]
            W2 = B + H; G2 = []
            for f, k in F:
                q = sum((W2[f[i - 1]].cross(W2[f[i]]) for i in range(len(f))), V3((0, 0, 0))); h = V3((cx, r, .7 * lado)) - sum((W2[i] for i in f), V3((0, 0, 0))) / len(f); G2.append((f if q.dot(h) > 0 else f[::-1], k))
            car.mete(W2, G2, 40, 'pieza')
    nl = (4, 10, 20)[fino]
    for s in (1, -1):
        # faro redondo parado sobre la salpicadera
        d = V3((1, .18, 0)).normalized(); u, w = Z, d.cross(Z); o = V3((1.70, .645, .575 * s)); A = lambda k, a: aro(o + d * k, u, w, a, a, nl)
        if not fino:
            car.pieza(*loft([A(-.03, .11), A(.035, .07)], 'faro', (False, True)), 60)
            o = V3((-1.68, .60, .60 * s)); car.pieza(*loft([aro(o, Z, Y, .06, .09, 4), aro(o - X * .03, Z, Y, .04, .07, 4)], 'calavera', (False, False)), 60)
            car.pieza(*loft([[V3((x, y, z * s)) for y, z in ((.255, .46), (.30, .46), (.30, .755), (.255, .755))] for x in (-.8, .8)], 'plastico', (False, False)), 20)
            continue
        car.pieza(*loft([A(-.16, .085), A(-.03, .112), A(.0, .108), A(.012, .096)] + ([A(.0, .090), A(-.06, .05)] if fino == 2 else []), 'tinte', (False, fino == 2), ['tinte', 'tinte', 'metal', 'fondo', 'fondo'][:5 if fino == 2 else 3]), 50)
        if fino == 2:
            V = A(.006, .096) + A(.032, .06) + [o + d * .04]; k = nl; F = [([i, (i + 1) % k, k + (i + 1) % k, k + i], 'mica') for i in range(k)] + [([k + i, k + (i + 1) % k, 2 * k], 'mica') for i in range(k)]; car.pieza(V, F, 60)
            car.pieza(*loft([A(-.05, .03), A(-.02, .026), A(-.01, .012)], 'faro', (False, True)), 60)
        else: car.pieza(*loft([A(.008, .094), A(.03, .05)], 'faro', (False, True)), 60)
        d = V3((-1, .25, 0)).normalized(); w = d.cross(Z); o = V3((-1.70, .62, .60 * s)); A = lambda k, a: aro(o + d * k, Z, w, a * .62, a, nl)
        car.pieza(*loft([A(-.12, .10), A(.0, .10), A(.005, .088), A(.03, .06)], 'metal', (False, True), ['tinte', 'metal', 'calavera']), 50)
        car.pieza(*bloque(-.80, .80, .255, .30, *sorted((.46 * s, .755 * s)), .012, 'plastico'), 40)
        if fino: manija(car, -.16, .83, (s,), 'metal')
        # bajo el cuerpo y entre salpicaderas
    for x, g in ((1.95, 1), (-1.94, -1)):
        pts = [(x, .40, -.74), (x, .40, .74)] if not fino else [(x - .10 * g, .40, -.74), (x - .015 * g, .41, -.60), (x, .41, -.3), (x, .41, .3), (x - .015 * g, .41, .60), (x - .10 * g, .40, .74)]
        car.pieza(*loft([aro(p, X, Y, .022, .05, (4, 4, 10)[fino], 2.5, .5) for p in pts], 'metal', (fino > 0,) * 2), 60)
        if fino:
            for s in (1, -1): car.pieza(*tubo([(x - .2 * g, .42, .34 * s), (x - .01 * g, .42, .34 * s)], .022, 6 if fino == 2 else 4, 'metal', (fino == 2,) * 2), 60)
    if fino:
        car.pieza(*tubo([(1.55, .815, 0), (1.2, .880, 0), (.8, .903, 0)], [.006, .010, .006], 5, 'metal'), 60)
        matricula(car, .47, False, 2.0); matricula(car, .58, True, -1.875)
        for s in (.16, -.16): car.pieza(*tubo([(-1.7, .33, s), (-1.97, .325, s)], .020, 8, 'metal'), 50)
        for s in (1, -1):
            car.pieza(*loft([aro((.47, .99, .71 * s), Z, Y, .06, .06, 12), aro((.50, .99, .71 * s), Z, Y, .045, .045, 12)], 'metal'), 50)
            car.pieza(*tubo([(.47, .88, .60 * s), (.485, .965, .69 * s)], .009, 4, 'metal'), 50)
        for za, zb in ((.03, .34), (-.36, -.05)):
            p, n = car.rayo((9, .945, za), (-1, 0, 0)); q, k = car.rayo((9, .965, zb), (-1, 0, 0)); car.pieza(*tubo([p + n * .01, q + k * .01], .006, 4, 'plastico'), 50)
    if fino == 2:
        fr = [p for p in aro(((pl[0][1] + pl[0][2]) / 2, .875, 0), X, Z, (pl[0][1] - pl[0][2]) / 2, pl[0][3], 72, 2.7) if p.z >= -1e-6]
        de = lambda g: [[V3((p.x * .95, .85, p.z * .84)), V3((g * .4 - .3, 1.3, p.z * .7))] for p in sorted((V3(q) for q in fr if (q.x + .26) * g > .12), key=lambda p: p.z)]
        lado = sorted((V3((p.x * .96, .825, p.z * .93)) for p in fr if p.z > .30), key=lambda p: -p.x)
        m = dict(orilla=lado, pf=de(1), pr=de(-1), base=lambda x: .825)
        habitaculo(car, m, .33, (-.16, .52, -.30), [(-.62, .50, 0, .46, .40)], (-.92, .86), .16)
    for x in ejes: rueda(car, x, .735, r, .155, .205, 'acero', 9 if fino else 5)
    return car

# ---------------------------------------------------------------- motoneta con conductor

# casco integral: altura, medio ancho, frente y nuca respecto al centro de la cabeza
CASCO = [(1.405, .075, .115, -.085), (1.43, .10, .150, -.115), (1.475, .115, .160, -.135), (1.50, .121, .150, -.145),
         (1.555, .126, .138, -.152), (1.60, .121, .120, -.148), (1.645, .098, .085, -.122), (1.675, .055, .035, -.072)]

def moto(fino):
    car = Vehiculo(fino); X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    n = (5, 7, 12)[fino]
    def ambos(V, F, ang=50): car.pieza(V, F, ang, espejo=True)
    r = .262
    nacen = len(car.bm.faces)
    # ruedas completas: se ven por los dos lados
    ns = (7, 11, 24)[fino]
    for x in (.665, -.625):
        def an(rr, z): return [V3((x + rr * math.cos(2 * math.pi * (i + .5) / ns), r + rr * math.sin(2 * math.pi * (i + .5) / ns), z)) for i in range(ns)]
        if fino:
            car.pieza(*loft([an(.165, -.038), an(.23, -.05), an(r, -.022), an(r, .022), an(.23, .05), an(.165, .038)], 'llanta', (False, False)), 60)
            for s in (1, -1):
                V, F = loft([an(.165, .038 * s), an(.145, .026 * s), an(.05, .034 * s)], 'metal', (False, True), ['metal', 'interior'])
                F[-1] = (F[-1][0], 'metal'); q = (V[1] - V[0]).cross(V[ns] - V[0]); c = sum(V[-ns:], V3((0, 0, 0))) / ns
                nn = sum((V[2 * ns + i - 1].cross(V[2 * ns + i]) if i else V[3 * ns - 1].cross(V[2 * ns]) for i in range(ns)), V3((0, 0, 0)))
                # orienta cada cara hacia afuera (lado s)
                G = []
                for f, k in F:
                    q = V3((0, 0, 0))
                    for i in range(len(f)): q += V[f[i - 1]].cross(V[f[i]])
                    G.append((f if q.z * s > 0 else f[::-1], k))
                car.mete(V, G, 40, 'pieza')
            # rayos del rin
                A, B = [], []
                for k in range(3):
                    t = 2 * math.pi * (k + .2) / 3; u, w = V3((math.cos(t), math.sin(t), 0)), V3((-math.sin(t), math.cos(t), 0)); o = V3((x, r, .041 * s)); i = len(A)
                    A += [o + u * .03 - w * .022, o + u * .03 + w * .022, o + u * .15 + w * .012, o + u * .15 - w * .012]
                    B.append(([i, i + 3, i + 2, i + 1] if s > 0 else [i, i + 1, i + 2, i + 3], 'metal'))
                q = (A[B[0][0][1]] - A[B[0][0][0]]).cross(A[B[0][0][2]] - A[B[0][0][0]])
                if q.z * s < 0: B = [(f[::-1], k) for f, k in B]
                car.mete(A, B, 20, 'pieza')
        else:
            V, F = loft([an(.16, -.045), an(r, -.045), an(r, .045), an(.16, .045)], 'llanta'); F[-2:] = [(f, 'metal') for f, _ in F[-2:]]; car.pieza(V, F, 30)
    car.bm.faces.ensure_lookup_table()
    for f in car.bm.faces[nacen:]: f[car.zona] = car.z('rueda')
    # salpicadera delantera (arco sobre la llanta)
    m = 7 if fino else 3
    aros = []
    for k in range(m):
        t = math.radians(34 + (158 - 34) * k / (m - 1)); c, s_ = math.cos(t), math.sin(t); g = 1 - .25 * abs(2 * k / (m - 1) - 1) ** 2
        def q(rr, z): return V3((.665 + rr * c, r + rr * s_, z))
        aros.append([q(.272, -.068 * g), q(.298, -.05 * g), q(.31, 0), q(.298, .05 * g), q(.272, .068 * g)] if fino else [q(.285, -.06), q(.32, 0), q(.285, .06)])
    car.pieza(*loft(aros, 'tinte'), 50)
    # horquilla
    if fino: ambos(*tubo([(.665, .262, .07), (.60, .47, .07), (.50, .66, .05)], .017, 6, 'metal', (True, False)))
    # escudo frontal: de la columna al piso, con curva hacia el conductor
    esc = [(.31, .27, .10, .05), (.355, .36, .155, .055), (.41, .50, .19, .06), (.445, .66, .195, .065), (.455, .80, .175, .07), (.435, .91, .12, .065), (.41, .965, .07, .05)]
    if not fino: esc = [esc[0], esc[3], esc[-1]]
    car.pieza(*loft([aro((x, y, 0), Z, X, w, d, n + 2 if fino else 5, 2.3, .5) for x, y, w, d in esc], 'tinte'), 50)
    if fino:   # moldura central y direccionales
        car.pieza(*loft([aro((x + d * .93, y, 0), Z, X, w * .20, .012, 5, 2) for x, y, w, d in esc[1:-1]], 'plastico'), 50)
        for s in (1, -1): car.pieza(*loft([aro((.495, .765, .115 * s), Z, Y, .035, .022, 6), aro((.52, .765, .11 * s), Z, Y, .022, .012, 6)], 'faro', (False, True)), 40)
    # piso
    car.pieza(*(bloque(-.18, .36, .265, .325, -.155, .155, .02, 'plastico') if fino else loft([[V3((x, y, z)) for y, z in ((.27, -.15), (.325, -.15), (.325, .15), (.27, .15))] for x in (-.18, .36)], 'plastico')), 30)
    # carenado trasero
    cola = [(-.06, .47, .10, .16), (-.12, .50, .135, .20), (-.28, .53, .155, .195), (-.48, .585, .16, .155), (-.68, .64, .13, .11), (-.84, .69, .075, .06)]
    if not fino: cola = [cola[0], cola[2], cola[-1]]
    car.pieza(*loft([aro((x, y, 0), Z, Y, w, h, n if fino else 5, 2.5, .5) for x, y, w, h in cola], 'tinte'), 50)
    # asiento
    asi = [(.0, .675, .06, .02), (-.04, .70, .105, .04), (-.22, .722, .125, .045), (-.42, .745, .125, .045), (-.62, .775, .105, .042), (-.72, .785, .06, .025)]
    if not fino: asi = [asi[0], asi[2], asi[-1]]
    car.pieza(*loft([aro((x, y, 0), Z, Y, w, h, 8 if fino else 4, 2.6, .5) for x, y, w, h in asi], 'interior'), 50)
    if fino:
        # motor, salpicadera trasera, escape, parrilla de carga
        car.pieza(*loft([aro((x, y, z), Z, Y, w, h, 8, 3, .5) for x, y, z, w, h in ((-.18, .31, .0, .08, .06), (-.24, .32, -.02, .11, .09), (-.45, .30, -.06, .07, .09), (-.66, .27, -.075, .035, .06), (-.70, .265, -.075, .02, .03))], 'plastico'), 45)
        car.pieza(*tubo([(-.28, .30, .10), (-.42, .27, .115), (-.50, .29, .12), (-.86, .36, .125), (-.88, .365, .125)], [.018, .02, .048, .05, .03], 8, 'metal'), 45)
        aros = []
        for k in range(5):
            t = math.radians(80 + 95 * k / 4); c, s_ = math.cos(t), math.sin(t)
            def q(rr, z): return V3((-.625 + rr * c, r + rr * s_, z))
            aros.append([q(.285, -.06), q(.31, -.035), q(.31, .035), q(.285, .06)])
        car.pieza(*loft(aros, 'plastico'), 50)
        for s in (1, -1): car.pieza(*tubo([(-.66, .735, .105 * s), (-.80, .80, .10 * s), (-.93, .80, .06 * s), (-.945, .80, 0)], .012, 5, 'metal', (False, False)), 60)
        # tablero y manubrio
        car.pieza(*loft([aro((x, y, 0), Z, Y, w, h, 10, 2.4, .5) for x, y, w, h in ((.33, 1.0, .05, .03), (.36, 1.0, .10, .055), (.43, .99, .115, .075), (.485, .985, .085, .065))], 'tinte'), 50)
        car.pieza(*loft([aro((x, y, 0), Z, Y, w, h, 10, 2.4, .5) for x, y, w, h in ((.48, .985, .078, .06), (.505, .983, .068, .05), (.515, .982, .035, .025))], 'faro', (False, True)), 50)
        ambos(*tubo([(.38, 1.0, .08), (.36, 1.02, .19), (.33, 1.025, .22)], .014, 6, 'metal', (False, False)))
        ambos(*tubo([(.335, 1.025, .215), (.29, 1.025, .335)], .02, 6, 'plastico'))
        ambos(*tubo([(.35, 1.02, .19), (.36, 1.13, .235), (.35, 1.19, .26)], .007, 4, 'plastico', (False, False)))
        ambos(*loft([aro((.335, 1.215, .27), Z, Y, .05, .034, 8), aro((.35, 1.215, .27), Z, Y, .052, .036, 8), aro((.368, 1.215, .27), Z, Y, .03, .02, 8)], 'plastico', mats=['metal', 'plastico']), 40)
        # calavera y placa
        car.pieza(*loft([aro((-.825, .69, 0), Z, Y, .074, .05, 8, 3, .5), aro((-.868, .692, 0), Z, Y, .062, .04, 8, 3, .5), aro((-.878, .692, 0), Z, Y, .045, .025, 8, 3, .5)], 'calavera', (False, True)), 40)
        car.pieza(*bloque(-.905, -.86, .50, .62, -.02, .02, .006, 'plastico'), 30)
        car.mete(*tableta([(-.09, -.06), (.09, -.06), (.09, .06), (-.09, .06)], (-.905, .56, 0), Z, Y, V3((-1, .15, 0)).normalized(), .01, .006, 'placa', 'plastico'), 20, 'pieza')
        car.mete([V3((-.904, y, z)) for y, z in ((.50, -.09), (.50, .09), (.62, .09), (.62, -.09))], [([3, 2, 1, 0], 'plastico')], 20, 'pieza')
    else:
        car.pieza(*loft([aro((.36, 1.0, 0), Z, Y, .11, .06, 5), aro((.48, .985, 0), Z, Y, .09, .06, 5)], 'tinte', mats=['tinte']), 40)
        V = aro((.485, .985, 0), Z, Y, .08, .055, 5); q = V[0].cross(V[1]) + V[1].cross(V[2]) + V[2].cross(V[0]); f = list(range(5)); car.mete(V, [(f if q.x > 0 else f[::-1], 'faro')])
        V = aro((-.845, .69, 0), Z, Y, .07, .05, 4); q = V[0].cross(V[1]) + V[1].cross(V[2]) + V[2].cross(V[0]); f = list(range(4)); car.mete(V, [(f if q.x < 0 else f[::-1], 'calavera')])
        car.pieza(*tubo([(.32, 1.02, -.33), (.32, 1.02, .33)], .018, 3, 'plastico', (False, False)), 60)
        V = [V3((-.95, y, z)) for y, z in ((.50, -.08), (.62, -.08), (.62, .08), (.50, .08))]; q = (V[1] - V[0]).cross(V[2] - V[0]); f = [0, 1, 2, 3]; car.mete(V, [(f if q.x < 0 else f[::-1], 'placa')])
    # conductor
    nacen = len(car.bm.faces)
    k = (4, 6, 9)[fino]
    # piernas: cadera, rodilla, tobillo
    mus = [(-.27, .80, .085), (-.10, .835, .115), (.14, .825, .145), (.205, .795, .15)]
    esp = [(.205, .795, .15), (.21, .70, .145), (.155, .52, .125), (.125, .40, .115)]
    if fino:
        ambos(*tubo([*mus, (.215, .74, .148), *esp[2:]], [.085, .085, .066, .066, .062, .054, .045], k, 'pantalon'), 70)
        # zapatos
        ambos(*loft([aro((x, y, .12), Z, Y, w, h, 8, 2.8, .5) for x, y, w, h in ((.075, .365, .03, .035), (.10, .37, .042, .045), (.20, .362, .046, .037), (.29, .35, .043, .025), (.325, .345, .022, .015))], 'pelo'), 50)
        # torso: cadera, cintura, pecho, hombros
        tor = [(-.27, .765, .135, .10), (-.27, .86, .165, .118), (-.255, 1.0, .155, .105), (-.225, 1.15, .175, .115), (-.195, 1.27, .185, .105), (-.175, 1.335, .13, .08), (-.165, 1.365, .065, .06)]
        A = [aro((x, y, 0), Z, V3((1, -.15, 0)).normalized(), w, d, (0, 8, 14)[fino], 2.3, .5) for x, y, w, d in tor]
        car.pieza(*loft(A, 'ropa', mats=['pantalon'] + ['ropa'] * 5), 60)
        # brazos: hombro, codo, muñeca, mano
        ambos(*tubo([(-.19, 1.30, .09), (-.19, 1.295, .15), (-.178, 1.25, .195), (-.075, 1.10, .262), (-.035, 1.06, .275), (.09, 1.045, .275), (.20, 1.035, .275)], [.045, .058, .058, .05, .048, .043, .036], 7, 'ropa', (False, True)), 80)
        ambos(*tubo([(.19, 1.036, .275), (.25, 1.045, .275), (.315, 1.04, .275), (.335, 1.015, .275)], [.028, .04, .036, .02], 6, 'piel', aplana=1.), 60)
        car.pieza(*tubo([(-.17, 1.33, 0), (-.145, 1.44, 0)], .055, 8, 'piel', (False, False)), 60)
        # cara y casco abierto de la motoneta con mica
        cx, cy = -.115, 1.53
        V, F = loft([aro((cx + (a + b) / 2, y, 0), Z, X, w, (a - b) / 2, 14, 2.15, .5) for y, w, a, b in CASCO], 'casco')
        F = [(f, 'pelo' if j // 14 in (3, 4) and j % 14 in (1, 2, 3, 4) else k_) for j, (f, k_) in enumerate(F)]
        car.pieza(V, F, 60)
    else:
        ambos(*tubo([mus[0], mus[3], esp[3]], [.085, .068, .05], 4, 'pantalon', (False, False)), 70)
        ambos(*loft([[V3((x, y, z)) for y, z in ((.33, .08), (.40, .08), (.40, .16), (.33, .16))] for x in (.07, .32)], 'pelo', (False, True)), 30)
        car.pieza(*loft([aro((x, y, 0), Z, X, w, d, 6, 2.3, .5) for x, y, w, d in ((-.27, .80, .16, .11), (-.225, 1.17, .175, .11), (-.17, 1.36, .07, .06))], 'ropa'), 60)
        ambos(*tubo([(-.185, 1.28, .18), (-.05, 1.07, .275), (.30, 1.03, .275)], [.06, .05, .035], 3, 'ropa', (False, True)), 70)
        car.pieza(*tubo([(-.17, 1.33, 0), (-.145, 1.44, 0)], .055, 3, 'piel', (False, False)), 70)
        aros = [aro((-.127, 1.53 + .145 * math.sin(math.radians(a)), 0), Z, X, .125 * math.cos(math.radians(a)) ** .8, .15 * math.cos(math.radians(a)) ** .8, 7, 2.1, 0) for a in (-60, -22, 24, 62)]
        V, F = loft(aros, 'casco')
        F = [(f, 'pelo' if sum(V[i].x for i in f) / len(f) + .115 > .06 and abs(sum(V[i].y for i in f) / len(f) - 1.53) < .03 else k_) for f, k_ in F]
        car.pieza(V, F, 60)
    car.bm.faces.ensure_lookup_table()
    for f in car.bm.faces[nacen:]: f[car.zona] = car.z('persona')
    return car

# ---------------------------------------------------------------- salida

def principal():
    args = [a for a in sys.argv[sys.argv.index('--') + 1:] if a[0] != '-'] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    hacer = dict(sedan=sedan, compacto=compacto, pickup=pickup, combi=combi, camion=camion, moto=moto, suv=lambda n: compacto(n, True), van=lambda n: combi(n, True), taxi=lambda n: sedan(n, True), vocho=vocho)
    malo = False
    for nombre, f in hacer.items():
        alto = None
        if args and nombre not in args: continue
        for suf, fino in (('', 2), ('_medio', 1), ('_lejos', 0)):
            tope = TOPES[fino]
            o = f(fino).objeto(nombre + suf, LARGOS[nombre], tope, alto); alto = o.dimensions.z; n = len(o.data.polygons)
            print(f'>> {nombre + suf}: {n} triángulos (tope {tope})' + ('  EXCEDE' if n > tope else ''))
            malo |= n > tope
    glb = os.path.join(AQUI, 'autos.glb' if not args else 'parcial.glb')
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True, export_texcoords=False, export_normals=True,
                              export_materials='EXPORT', export_vertex_color='NAME', export_vertex_color_name='dato', export_animations=False, export_skins=False, export_morph=False)
    if not args:
        subprocess.run([os.path.expanduser('~/herramientas-3d/bin/gltfpack'), '-i', glb, '-o', glb.replace('.glb', '-web.glb'), '-cc', '-kn', '-km', '-kv', '-vp', '14'], check=True)
    if malo: raise SystemExit('hay piezas sobre el tope de triángulos')

principal()
