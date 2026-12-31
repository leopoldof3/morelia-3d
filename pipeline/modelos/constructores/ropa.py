"""Ropa, pelo y utilería: conchas sobre el cuerpo, faldones por revolución y tela simulada."""
import bpy, bmesh, math, random
import numpy as np
from mathutils import Vector, Matrix, Quaternion, noise
from mathutils.bvhtree import BVHTree
from cuerpo import coords, malla_ob
V = Vector


def bvh(*obs):
    vs, fs = [], []
    for o in obs:
        me = o.data if hasattr(o, 'data') else o
        k = len(vs); vs += [v.co.copy() for v in me.vertices]; fs += [[k + i for i in p.vertices] for p in me.polygons]
    return BVHTree.FromPolygons(vs, fs)


def recorta(me, quedan, nombre='region'):
    """Copia de la malla con las caras cuyos vértices quedan todos."""
    q = np.asarray(quedan)
    ids = np.nonzero(q)[0]; nuevo = -np.ones(len(q), int); nuevo[ids] = range(len(ids))
    fs = [[int(nuevo[i]) for i in p.vertices] for p in me.polygons if all(q[i] for i in p.vertices)]
    m = bpy.data.meshes.new(nombre); c = coords(me)
    m.from_pydata([tuple(x) for x in c[ids]], [], fs); m.update()
    bm = bmesh.new(); bm.from_mesh(m)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(m); bm.free()
    return malla_ob(nombre, m)


def suaviza(ob, n=10, f=.5, borde=True):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for _ in range(n):
        nue = []
        for v in bm.verts:
            if v.is_boundary:
                ve = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
                if not borde: ve = [v]
            else:
                ve = [e.other_vert(v) for e in v.link_edges]
            nue.append(v.co.lerp(sum((x.co for x in ve), V()) / max(1, len(ve)), f))
        for v, c in zip(bm.verts, nue): v.co = c
    bm.normal_update(); bm.to_mesh(ob.data); bm.free(); ob.data.update()


def infla(ob, f):
    """f: número o función(co) -> metros a lo largo de la normal"""
    me = ob.data; n = [v.normal.copy() for v in me.vertices]
    for v, k in zip(me.vertices, n):
        v.co += k * (f(v.co) if callable(f) else f)
    me.update()


def pliega(ob, uv, amp=.008, corto=13., largo=3.5, mascara=None, sem=0, borde=.02):
    """Pliegues esculpidos: crestas suaves alargadas. uv(co) -> (a lo largo, a través) en metros,
    o un vector fijo con la dirección de la cresta."""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.normal_update(); L = [v.co.copy() for v in bm.verts if v.is_boundary]
    from mathutils.kdtree import KDTree
    kd = KDTree(max(1, len(L))); [kd.insert(x, i) for i, x in enumerate(L)]; kd.balance(); mueve = []
    if not callable(uv):
        D = V(uv).normalized(); E = D.cross(V((0, 1, 0))).normalized(); G = D.cross(E)
        uv = lambda p: (p.dot(D), p.dot(E) + (.6 * p.dot(G) if p.y > 0 else -.6 * p.dot(G)))
    for v in bm.verts:
        p = v.co; u, t = uv(p); w = noise.noise(p * 4 + V((sem, 0, 0))) * .03
        q = V((u * largo + sem * 3.7, (t + w) * corto + sem * 1.3, 0))
        a = 1 - abs(noise.noise(q)) * 2.6; b = 1 - abs(noise.noise(q * 1.9 + V((9, 0, 0)))) * 2.4
        k = (max(0, a) ** 2 - .35) + .35 * (max(0, b) ** 2)
        m = mascara(p) if mascara else 1
        if L: m *= min(1, kd.find(p)[2] / borde)
        mueve.append(v.normal * amp * m * k)
    for v, x in zip(bm.verts, mueve): v.co += x
    bm.to_mesh(ob.data); bm.free(); ob.data.update(); suaviza(ob, 1, .4, False)
    return ob


def azimut(cx=0., cy=0., R=.2):
    """uv para faldones: a lo largo = altura, a través = arco alrededor del eje"""
    return lambda p: (p.z, math.atan2(p.x - cx, -(p.y - cy)) * R)


def bordes(ob):
    """Lazos de contorno, cada uno como lista ordenada de Vector."""
    bm = bmesh.new(); bm.from_mesh(ob.data); pend = {e for e in bm.edges if e.is_boundary}; out = []
    while pend:
        e = pend.pop(); a, b = e.verts; lazo = [a, b]
        while True:
            sig = [x for x in lazo[-1].link_edges if x in pend]
            if not sig: break
            pend.discard(sig[0]); lazo.append(sig[0].other_vert(lazo[-1]))
        if lazo[0] is lazo[-1]: lazo.pop()
        if len(lazo) > 8: out.append([v.co.copy() for v in lazo])
    bm.free()
    return sorted(out, key=lambda l: -sum(c.z for c in l) / len(l))


def tela(ob, choque, fija, cuadros=30, crece=.0, rigidez=12, dobla=.6, gravedad=1., masa=.3, dist=.006, auto=False, lisa=5):
    """Simula la prenda. fija(co) -> peso de sujeción 0..1"""
    sc = bpy.context.scene
    vg = ob.vertex_groups.new(name='fija')
    for v in ob.data.vertices:
        w = float(fija(v.co))
        if w > 0: vg.add([v.index], min(1, w), 'REPLACE')
    for o in choque:
        if 'choque' not in o.modifiers:
            m = o.modifiers.new('choque', 'COLLISION'); o.collision.thickness_outer = dist; o.collision.cloth_friction = 12
    m = ob.modifiers.new('tela', 'CLOTH'); s = m.settings
    s.quality = 6; s.mass = masa; s.air_damping = 2; s.vertex_group_mass = 'fija'; s.pin_stiffness = 2
    s.tension_stiffness = s.compression_stiffness = rigidez; s.shear_stiffness = rigidez * .4; s.bending_stiffness = dobla
    s.tension_damping = s.compression_damping = s.shear_damping = 8; s.bending_damping = .8
    s.shrink_min = -crece; s.effector_weights.gravity = gravedad
    c = m.collision_settings; c.distance_min = dist; c.collision_quality = 3; c.use_self_collision = auto; c.self_distance_min = .006
    m.point_cache.frame_start = 1; m.point_cache.frame_end = cuadros
    sc.frame_start = 1; sc.frame_end = cuadros
    for f in range(1, cuadros + 1):
        sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    ob.modifiers.clear(); ob.data = me; sc.frame_set(1)
    if lisa: suaviza(ob, lisa, .5, False)
    return ob


def aplica(ob):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg); ob.modifiers.clear(); ob.data = me
    return ob


def grosor(ob, t=.012, hacia=-1.):
    m = ob.modifiers.new('g', 'SOLIDIFY'); m.thickness = t; m.offset = hacia; m.use_even_offset = False
    return aplica(ob)


def subdivide(ob, n=1):
    m = ob.modifiers.new('s', 'SUBSURF'); m.levels = n
    return aplica(ob)


def tubo(puntos, radios, cierra=False, lados=10, aplana=(1, 1), nombre='tubo', arriba=None):
    """Tubo de sección redonda (o aplanada) a lo largo de puntos; radios: número o lista."""
    P = [V(p) for p in puntos]; n = len(P); r = radios if hasattr(radios, '__len__') else [radios] * n
    vs, fs = [], []; ant = None
    for i, p in enumerate(P):
        t = (P[(i + 1) % n] - P[i - 1]) if cierra or 0 < i < n - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2])
        t.normalize()
        u = ant or (V(arriba) if arriba else (V((0, 0, 1)) if abs(t.z) < .9 else V((1, 0, 0))))
        u = (u - t * u.dot(t)).normalized(); w = t.cross(u); ant = u
        for k in range(lados):
            a = k * 2 * math.pi / lados
            vs.append(p + (u * math.cos(a) * aplana[0] + w * math.sin(a) * aplana[1]) * r[i])
    for i in range(n if cierra else n - 1):
        j = (i + 1) % n
        # al cerrar, empata el lado más cercano
        d = 0
        if cierra and j == 0:
            d = min(range(lados), key=lambda q: (vs[i * lados] - vs[q]).length)
        for k in range(lados):
            a, b = k, (k + 1) % lados
            fs.append((i * lados + a, i * lados + b, j * lados + (b + d) % lados, j * lados + (a + d) % lados))
    if not cierra:
        fs.append(tuple(range(lados))[::-1]); fs.append(tuple((n - 1) * lados + k for k in range(lados)))
    m = bpy.data.meshes.new(nombre); m.from_pydata([tuple(v) for v in vs], [], fs); m.update()
    bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free()
    return malla_ob(nombre, m)


def curva(ps, n):
    """Remuestrea una polilínea con Catmull-Rom."""
    P = [V(p) for p in ps]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; out = []
    for k in range(n):
        t = k / (n - 1) * (len(P) - 3); i = min(int(t), len(P) - 4); t -= i; a, b, c, d = P[i:i + 4]
        out.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out


def anillo(arbol, centro, normal, off=.006, n=72, R=.7, frente=(0, -1, 0)):
    """Contorno del cuerpo en un plano: rayos de fuera hacia el centro."""
    N = V(normal).normalized(); u = V(frente); u = (u - N * u.dot(N)).normalized(); w = N.cross(u); c = V(centro); r = []
    for k in range(n):
        a = k * 2 * math.pi / n; d = u * math.cos(a) + w * math.sin(a)
        h = arbol.ray_cast(c + d * R, -d, R)
        r.append(R - h[3] if h[0] else np.nan)
    r = np.array(r); ok = ~np.isnan(r)
    r = np.interp(range(n), np.nonzero(ok)[0], r[ok]) if ok.any() else np.full(n, .1)
    for _ in range(3): r = (np.roll(r, 1) + r * 2 + np.roll(r, -1)) / 4
    return [c + (u * math.cos(k * 2 * math.pi / n) + w * math.sin(k * 2 * math.pi / n)) * (r[k] + off) for k in range(n)]


def soga(pts, r=.0085, paso=.05, cierra=True):
    """Cuerda de dos cabos torcidos."""
    n = len(pts); obs = []
    L = sum((pts[(i + 1) % n] - pts[i]).length for i in range(n if cierra else n - 1)); vueltas = max(1, round(L / paso)); m = vueltas * 10
    den = []
    for i in range(m):
        t = i / (m if cierra else m - 1) * (n if cierra else n - 1); a = int(t); f = t - a
        den.append(pts[a % n].lerp(pts[(a + 1) % n], f) if a < n - 1 or cierra else pts[-1].copy())
    for fase in (0, math.pi):
        ps = []
        for i, p in enumerate(den):
            t = (den[(i + 1) % m] - den[i - 1]) if cierra or 0 < i < m - 1 else (den[1] - den[0] if i == 0 else den[-1] - den[-2]); t.normalize()
            u = V((0, 0, 1)) if abs(t.z) < .9 else V((1, 0, 0)); u = (u - t * u.dot(t)).normalized(); w = t.cross(u); a = i / 10 * math.pi * 2 + fase
            ps.append(p + (u * math.cos(a) + w * math.sin(a)) * r * .62)
        obs.append(tubo(ps, r * .72, cierra, 7))
    return obs


def faldon(arbol, z0, z1, eje, off0, vuelo, n=96, m=36, abre=None, pliegues=9, amp=.02, fase=0., sem=1, tope=9.):
    """Tubo de z0 (arriba) a z1 (abajo) que envuelve lo que haya dentro y se abre hacia abajo.
    eje(z) -> (x, y); vuelo: metros que gana el radio abajo; abre: medio ángulo abierto al frente (rad)."""
    vs, fs = [], []; R = .8; prev = None
    rnd = random.Random(sem); fa = [rnd.random() * 6.28 for _ in range(6)]
    for i in range(m + 1):
        t = i / m; z = z0 + (z1 - z0) * t; cx, cy = eje(z); r = np.full(n, np.nan)
        for k in range(n):
            a = 2 * math.pi * k / n; d = V((math.sin(a), -math.cos(a), 0))
            h = arbol.ray_cast(V((cx, cy, z)) + d * R, -d, R)
            if h[0]: r[k] = min(R - h[3], tope)
        ok = ~np.isnan(r); r = np.interp(np.arange(n), np.nonzero(ok)[0], r[ok], period=n) if ok.any() else prev - off0
        for _ in range(8): r = np.maximum(r, (np.roll(r, 1) + np.roll(r, -1)) / 2 * .995)
        r = r + off0
        if prev is not None: r = np.maximum(r, prev + vuelo / m * (.4 + 1.2 * t))
        for _ in range(4): r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4
        prev = r.copy()
        th = np.arange(n) * 2 * math.pi / n
        g = np.sin(pliegues * th + fa[0] + 1.2 * np.sin(2 * th + fa[1])) + .5 * np.sin((pliegues * 1.7 // 1) * th + fa[2] + t * 1.5)
        rr = r + amp * t ** .7 * g
        if abre:
            th = abre + th * (2 * math.pi - 2 * abre) / (2 * math.pi * (n - 1) / n)
            rr = np.interp(th, np.arange(n + 1) * 2 * math.pi / n, np.append(rr, rr[0]))
        vs += [(cx + rr[k] * math.sin(th[k]), cy - rr[k] * math.cos(th[k]), z) for k in range(n)]
    for i in range(m):
        for k in range(n - 1 if abre else n):
            j = (k + 1) % n; fs.append((i * n + k, (i + 1) * n + k, (i + 1) * n + j, i * n + j))
    me = bpy.data.meshes.new('faldon'); me.from_pydata(vs, [], fs); me.update()
    return malla_ob('faldon', me)


def caja(dim, centro, rot=Quaternion(), bisel=.012, rudeza=0., sem=0, corte=.02):
    """Bloque labrado: cubo biselado, denso y con relieve de cincel."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=dim, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bisel, segments=2, affect='EDGES')
    me = bpy.data.meshes.new('caja'); bm.to_mesh(me); bm.free(); ob = malla_ob('caja', me)
    if rudeza:
        m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = corte / 2; aplica(ob)
        d = V((sem * 7.3, 0, 0))
        nor = [v.normal.copy() for v in ob.data.vertices]
        for v, k in zip(ob.data.vertices, nor):
            v.co += k * rudeza * (noise.fractal((v.co + d) * 9, 1, 2, 4) + .5 * noise.noise((v.co + d) * 34))
    q = rot.to_matrix().to_4x4(); q.translation = V(centro); ob.data.transform(q)
    return ob


def revolucion(perfil, centro, eje, n=40, aplana=(1, 1), ondula=None, frente=(0, -1, 0)):
    """Sólido de revolución; perfil = [(r, h)] a lo largo de eje."""
    N = V(eje).normalized(); u = V(frente); u = (u - N * u.dot(N)).normalized(); w = N.cross(u); vs, fs = [], []; c = V(centro)
    for i, (r, h) in enumerate(perfil):
        for k in range(n):
            a = 2 * math.pi * k / n; dh = ondula(r, a) if ondula else 0
            vs.append(c + (u * math.cos(a) * aplana[0] + w * math.sin(a) * aplana[1]) * r + N * (h + dh))
    m = len(perfil)
    for i in range(m - 1):
        for k in range(n): j = (k + 1) % n; fs.append((i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k))
    fs += [tuple(range(n))[::-1], tuple((m - 1) * n + k for k in range(n))]
    me = bpy.data.meshes.new('rev'); me.from_pydata([tuple(v) for v in vs], [], fs); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return malla_ob('rev', me)


class Pelo:
    """Mechones que bajan pegados al cráneo y luego cuelgan con la gravedad."""
    def __init__(self, c, sem=3):
        self.c = c; self.rnd = random.Random(sem); self.C = V((0, -.035, 1.585)); self.obs = []
        me = c.reposo; r = c.reposo_co; q = r[:, 2] > 1.42
        o = recorta(me, q, 'craneo')
        for v in o.data.vertices:      # sin orejas
            if v.co.z > 1.49: v.co.x = max(-.074, min(.074, v.co.x))
        self.arbol = bvh(o); bpy.data.objects.remove(o)
        self.M = c.Mcabeza

    def sup(self, az, fi, off):
        a, f = math.radians(az), math.radians(fi); d = V((math.sin(a) * math.sin(f), -math.cos(a) * math.sin(f), math.cos(f)))
        h = self.arbol.ray_cast(self.C + d * .4, -d, .4)
        return (h[0] if h[0] else self.C + d * .1) + d * off

    def mechon(self, az, fi0, fi1, cuelga=.0, r=.010, off=.006, riza=6, abre=0., n=12, fin=.45, ancho=1.35):
        g = self.rnd.gauss; ps = []; w = g(0, 1) * riza; k0 = 7
        for i in range(k0):
            t = i / (k0 - 1); ps.append(self.M @ self.sup(az + w * math.sin(t * 2.4) + abre * t, fi0 + (fi1 - fi0) * t, off + .004 * math.sin(t * 3 + az)))
        if cuelga:
            d = (ps[-1] - ps[-2]).normalized(); f = ps[-1] - (self.M @ self.C); f.z = 0; f.normalize(); p = ps[-1]
            for i in range(4):
                d = d.lerp(V((0, 0, -1)) + f * .12 * g(0, 1) + V((g(0, .12), g(0, .12), 0)), .6).normalized(); p = p + d * cuelga / 4; ps.append(p)
        pts = curva(ps, n); m = len(pts)
        rs = [r * (.45 + .75 * math.sin(min(1, (i / (m - 1)) * 1.9) * math.pi / 2)) * (1 - (1 - fin) * (i / (m - 1)) ** 3) for i in range(m)]
        ce = self.M @ self.C; j = m // 3; fuera = (pts[j] - ce).normalized()
        self.obs.append(tubo(pts, rs, lados=9, aplana=(.62, ancho), arriba=fuera))

    def casco(self, plano, off):
        """Masa continua bajo los mechones para que no queden huecos."""
        c = self.c; r = c.reposo_co
        o = recorta(c.posada, (r[:, 2] > np.array([plano(x, y) for x, y in r[:, :2]])) & (r[:, 2] > 1.45), 'casco'); suaviza(o, 10, .5); infla(o, off); self.obs.append(grosor(o, off + .006))
