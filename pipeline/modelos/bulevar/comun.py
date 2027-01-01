"""Herramientas de modelado: piezas en bmesh con UV en metros, color por vértice (tono, manchas y oclusión) y exportación por nodo.
Espacio de trabajo: Blender (Z arriba, frente hacia -Y), que al exportar queda +Y arriba y frente hacia +Z."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector as V, Matrix as M, noise
from mathutils.bvhtree import BVHTree
from bandas import franja, LARGO

ESCALA = {'piedra': 2., 'concreto': 2., 'espejo': 1.6}       # metros por repetición
MATERIALES = ['piedra', 'concreto', 'espejo', 'taller', 'pintado', 'bronce']


def srgb(h):
    """'#rrggbb' -> color lineal"""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def mezcla(a, b, t): t = min(1, max(0, t)); return tuple(x + (y - x) * t for x, y in zip(a, b))
def por(c, k): return tuple(x * k for x in c)
def paso(a, b, x): t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def mover(x=0, y=0, z=0): return M.Translation((x, y, z))
def giro(g, eje='Z'): return M.Rotation(math.radians(g), 4, eje)


class Nodo:
    """Acumula piezas ya texturizadas. L = versión lejana."""
    def __init__(self, nombre, L=False):
        self.n = nombre + ('_lejos' if L else ''); self.L = L; self.bm = bmesh.new(); self.uv = self.bm.loops.layers.uv.new('UVMap'); self.col = self.bm.loops.layers.float_color.new('Color'); self.r = random.Random(nombre)

    def pon(self, b, mat, color=(1, 1, 1), T=None, uv='caja', liso=False, suelto=True):
        """b: bmesh de la pieza. color: tupla lineal o función(co, normal). uv: 'caja' (proyección en metros), 'propia', una franja de «taller»
        ('hierro', 'madera'...; el eje largo de la pieza va a lo largo) o función(co, normal) -> (u, v)."""
        if T: b.transform(T)
        b.normal_update(); lay = b.loops.layers.uv.active; self.bm.verts.ensure_lookup_table(); of = (self.r.random(), self.r.random()) if suelto else (0, 0); mi = MATERIALES.index(mat)
        cos = [v.co for v in b.verts]; d = [max(c[i] for c in cos) - min(c[i] for c in cos) for i in range(3)]; lo = [min(c[i] for c in cos) for i in range(3)]; largo = max(range(3), key=lambda i: d[i])
        nv = {v: self.bm.verts.new(v.co) for v in b.verts}
        for f in b.faces:
            try: g = self.bm.faces.new([nv[v] for v in f.verts])
            except ValueError: continue
            g.material_index = mi; g.smooth = liso; k = max(range(3), key=lambda i: abs(f.normal[i]))
            for l, m in zip(f.loops, g.loops):
                p = l.vert.co; n = f.normal if not liso else l.vert.normal
                if uv == 'propia': q = l[lay].uv
                elif uv == 'caja': e = ESCALA[mat]; q = [((p.y, p.z), (p.x, p.z), (p.x, p.y))[k][i] / e + of[i] for i in (0, 1)]
                elif callable(uv): q = uv(p, n)
                else:
                    a, z = franja(uv); otros = [i for i in range(3) if i != largo and i != k] or [i for i in range(3) if i != k]; j = otros[0]
                    s = min(1, d[j] / LARGO / (z - a)) if d[j] else 1; s = s if uv in ('madera', 'hierro') else 1; q = ((p[largo] if k != largo else p[(largo + 1) % 3]) / LARGO + of[0], a + (z - a) * ((1 - s) * of[1] + s * (p[j] - lo[j]) / (d[j] or 1)))
                m[self.uv].uv = q; c = color(p, n) if callable(color) else color; m[self.col] = (*c, 1)
        b.free(); return self

    def cierra(self, ao=.55, dist=1.2, suelo=True, angulo=32, rayos=28, une=1e-5, poda=False):
        """Suelda, reparte la oclusión en el color y crea el objeto. poda: quita las caras escondidas entre sillares o bajo tierra."""
        bm = self.bm; bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=une); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
        for e in bm.edges: e.smooth = e.is_manifold and e.calc_face_angle(0) < math.radians(angulo) and all(f.smooth for f in e.link_faces) and e.link_faces[0].material_index == e.link_faces[1].material_index
        if ao:
            b2 = bm.copy()
            if suelo:
                z = min(v.co.z for v in b2.verts) - .002; b2.faces.new([b2.verts.new((x * 60, y * 60, z)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            ar = BVHTree.FromBMesh(b2); b2.free(); gol = (1 + 5 ** .5) / 2; D = []
            for i in range(rayos * 2): z = 1 - (2 * i + 1) / (rayos * 2); a = 2 * math.pi * i / gol; k = math.sqrt(1 - z * z); D.append(V((k * math.cos(a), k * math.sin(a), z)))
            hecho = {}
            if poda:
                fuera = []
                for f in bm.faces:
                    c = f.calc_center_median(); p = [v.co for v in f.verts]; ps = [c, *[c.lerp(x, .93) for x in p], *[c.lerp((x + y) / 2, .9) for x, y in zip(p, p[1:] + p[:1])]]
                    if max(x.z for x in p) < -.03 or all(ar.ray_cast(x + f.normal * .0015, q, .06)[0] is not None for x in ps for q in D if q.dot(f.normal) > .12): fuera.append(f)
                bmesh.ops.delete(bm, geom=fuera, context='FACES')
            for f in bm.faces:
                ce = f.calc_center_median()
                for l in f.loops:
                    n = f.normal; p = l.vert.co.lerp(ce, .06) + n * .004; k = (l.vert.index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                    if k not in hecho:
                        s = t = 0
                        for q in D:
                            w = q.dot(n)
                            if w > .05:
                                t += w; h = ar.ray_cast(p, q, dist); s += w * (1 if h[0] is None else (h[3] / dist) ** .7)
                        hecho[k] = 1 - ao * (1 - s / t)
                    c = l[self.col]; k = hecho[k]; l[self.col] = (c[0] * k, c[1] * k, c[2] * k, 1)
        me = bpy.data.meshes.new(self.n); bm.to_mesh(me); bm.free(); usados = sorted({p.material_index for p in me.polygons}); idx = [p.material_index for p in me.polygons]
        for i in usados: me.materials.append(bpy.data.materials.get(MATERIALES[i]) or bpy.data.materials.new(MATERIALES[i]))
        for p, i in zip(me.polygons, idx): p.material_index = usados.index(i)
        me.color_attributes.active_color = me.color_attributes['Color']; o = bpy.data.objects.new(self.n, me); bpy.context.scene.collection.objects.link(o)
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); print('NODO', self.n, len(me.polygons), 'tri', (co.max(0) - co.min(0)).round(2)[[0, 2, 1]], 'min', co.min(0).round(2), [m.name for m in me.materials], flush=True)
        return o


# ------------------------------------------------------------------ piezas
def caja(dx, dy, dz, bisel=0., z0=True, seg=1):
    """Caja centrada en x, y; apoyada en z=0 si z0"""
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(dx, dy, dz), verts=b.verts)
    if bisel: bmesh.ops.bevel(b, geom=b.edges[:], offset=bisel, segments=seg, affect='EDGES')
    if z0: bmesh.ops.translate(b, vec=(0, 0, dz / 2), verts=b.verts)
    return b


def anillos(A, cierra=True, tapa0=False, tapa1=False):
    """Superficie que une anillos de puntos del mismo tamaño"""
    b = bmesh.new(); R = [[b.verts.new(p) for p in a] for a in A]; n = len(A[0])
    for a, c in zip(R[:-1], R[1:]):
        for i in range(n if cierra else n - 1): b.faces.new((a[i], a[(i + 1) % n], c[(i + 1) % n], c[i]))
    if tapa0: b.faces.new(R[0][::-1])
    if tapa1: b.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces) if tapa0 and tapa1 else b.normal_update(); return b


def torno(perfil, n=32, tapa0=False, tapa1=False, fase=0, forma=None):
    """perfil: [(radio, z)] de abajo hacia arriba; forma(ángulo, z) -> factor del radio"""
    c = [(fase + i * 2 * math.pi / n) for i in range(n)]
    return anillos([[(r * (forma(a, z) if forma else 1) * math.cos(a), r * (forma(a, z) if forma else 1) * math.sin(a), z) for a in c] for r, z in perfil], True, tapa0, tapa1)


def poligono(P, z0, z1, tapa0=True):
    """Prisma de planta P (antihoraria)"""
    return anillos([[(x, y, z0) for x, y in P], [(x, y, z1) for x, y in P]], True, tapa0, True)


def lamina(P, e, eje='y'):
    """Contorno plano P en (x, z) con espesor e centrado en y"""
    b = anillos([[(x, -e / 2, z) for x, z in P], [(x, e / 2, z) for x, z in P]], True, True, True); return b


def tubo(ps, r, n=8, cierra=False, banda='pintura', plano=(1, 1), arriba=None, tapas=True, rep=1.):
    """Tubo a lo largo de ps con UV de la franja «banda»; r número o lista. La V va y vuelve para no dejar costura."""
    P = [V(p) for p in ps]; k = len(P); R = r if hasattr(r, '__len__') else [r] * k; b = bmesh.new(); L = b.loops.layers.uv.new('UVMap'); A = []; ant = None; s = [0.]
    for i in range(1, k + 1): s.append(s[-1] + (P[i % k] - P[i - 1]).length)
    if cierra: rep = max(1, round(s[k] / LARGO * rep)) * LARGO / s[k]
    for i, p in enumerate(P):
        t = (P[(i + 1) % k] - P[i - 1]) if cierra or 0 < i < k - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2]); t.normalize(); u = ant or V(arriba or ((0, 0, 1) if abs(t.z) < .9 else (1, 0, 0))); u = (u - t * u.dot(t)).normalized(); w = t.cross(u); ant = u
        A.append([b.verts.new(p + (u * math.cos(a) * plano[0] + w * math.sin(a) * plano[1]) * R[i]) for a in (j * 2 * math.pi / n for j in range(n))])
    v0, v1 = franja(banda); vv = [v0 + (v1 - v0) * (1 - abs(1 - 2 * j / n)) * min(1, (max(R) * math.pi / LARGO) / (v1 - v0) if banda in ('hierro', 'madera') else 1) for j in range(n + 1)]; d = 0
    if cierra: d = min(range(n), key=lambda q: (A[-1][0].co + (P[0] - P[-1]) - A[0][q].co).length)
    for i in range(k if cierra else k - 1):
        c = A[(i + 1) % k]; e = d if cierra and i == k - 1 else 0
        for j in range(n):
            f = b.faces.new((A[i][j], A[i][(j + 1) % n], c[(j + 1 + e) % n], c[(j + e) % n]))
            for l, q in zip(f.loops, ((s[i], j), (s[i], j + 1), (s[i + 1], j + 1), (s[i + 1], j))): l[L].uv = (q[0] / LARGO * rep, vv[q[1]])
    if tapas and not cierra:
        for X in (A[0][::-1], A[-1]):
            f = b.faces.new(X); c = f.calc_center_median()
            for l in f.loops: l[L].uv = (.1 + (l.vert.co - c).length * .3, (v0 + v1) / 2)
    b.normal_update(); return b


def esfera(r, n=12, m=8, f=None):
    b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=n, v_segments=m, radius=r)
    if f:
        for v in b.verts: v.co = V(f(v.co))
    return b


def curva(ps, n):
    """Catmull-Rom por los puntos ps"""
    P = [V(p) for p in ps]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for k in range(n):
        t = k / (n - 1) * (len(P) - 3); i = min(int(t), len(P) - 4); t -= i; a, b, c, d = P[i:i + 4]; out.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out


def abulta(b, amp, esc, sem=0, oct=2):
    """Relieve irregular a lo largo de la normal"""
    b.normal_update()
    for v, k in [(v, v.normal * amp * noise.fractal(v.co * esc + V((sem * 3.1, sem, 0)), 1, 2, oct)) for v in b.verts]: v.co += k
    return b


def sillares(N, dx, dy, z0, z1, color, bisel=.012, tono=.10, largo=.6, T=None, centro=True, grieta=0.):
    """Hilada: caja dx·dy partida en bloques por sus cuatro caras, con junta hundida. En la versión lejana, una sola caja."""
    r = N.r
    if N.L: return N.pon(caja(dx, dy, z1 - z0), 'piedra', color, (T or M()) @ mover(z=z0))
    g = min(.22, dx * .3, dy * .3); j = .004
    for lado, (a, b) in enumerate(((dx, dy), (dy, dx), (dx, dy), (dy, dx))):
        n = max(1, round(a / largo)); w = a if lado % 2 == 0 else a - 2 * g; cs = np.linspace(-w / 2, w / 2, n + 1); cs[1:-1] += [r.uniform(-.08, .08) * a / n for _ in range(n - 1)]
        for p, q in zip(cs[:-1], cs[1:]):
            k = 1 + r.uniform(-tono, tono); c0 = color; f = (lambda co, no, k=k, c0=c0: por(c0(co, no) if callable(c0) else c0, k))
            N.pon(caja(q - p - j, g, z1 - z0 - j, bisel), 'piedra', f, (T or M()) @ giro(90 * lado) @ mover((p + q) / 2, -b / 2 + g / 2, z0))
    return N


