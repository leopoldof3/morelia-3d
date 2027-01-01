"""Utilerías de las estatuas de bronce: cuerpo de mujer sobre el esqueleto de ../constructores, modelado por campo de distancia y malla alta.
Espacio de trabajo: Blender en metros, cada figura mira a -Y y su izquierda es +X."""
import sys, os, math, random; sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'constructores')]
import bpy, bmesh
import numpy as np
from mathutils import Vector as V, Matrix as M, Quaternion as Q, noise
from mathutils.kdtree import KDTree
import cuerpo
from cuerpo import Cuerpo, coords, malla_ob, DEDOS, HBM
from ropa import *

rad = math.radians


class Mujer(Cuerpo):
    """Las dos mallas del paquete tienen los mismos vértices: cada articulación se corre lo mismo que la piel que la rodea."""
    def __init__(self, nivel=2):
        with bpy.data.libraries.load(HBM) as (de, a): a.objects = ['GEO-body_male_realistic', 'GEO-body_female_realistic']
        h, m = a.objects; A = coords(h.data); D = coords(m.data) - A
        def corre(p): d = np.linalg.norm(A - np.array(p), axis=1); i = np.argsort(d)[:90]; w = 1 / (d[i] + .01); return tuple(np.array(p) + (D[i] * w[:, None]).sum(0) / w.sum())
        [bpy.data.objects.remove(o) for o in (h, m)]
        huesos, carga = cuerpo.huesos, bpy.data.libraries.load
        class Cambia:
            """Entrega el cuerpo femenino donde Cuerpo pide el masculino"""
            def __init__(s, r): s.c = carga(r)
            def __enter__(s):
                d, s.a = s.c.__enter__(); x = s
                class A_: objects = property(lambda _: x.a.objects, lambda _, v: setattr(x.a, 'objects', [q.replace('_male_', '_female_') for q in v]))
                return d, A_()
            def __exit__(s, *e): return s.c.__exit__(*e)
        class Datos:
            def __getattr__(s, k): return type('L', (), {'load': staticmethod(Cambia)}) if k == 'libraries' else getattr(bpy.data, k)
        class Bpy:
            def __getattr__(s, k): return Datos() if k == 'data' else getattr(bpy, k)
        def movidos(): return {k: (corre(c), corre(t), p) for k, (c, t, p) in huesos().items()}
        try: cuerpo.huesos, cuerpo.bpy = movidos, Bpy(); super().__init__(nivel)
        finally: cuerpo.huesos, cuerpo.bpy = huesos, bpy
        eje = np.mean([o.matrix_world.translation.x for o in self.ojos])      # los ojos vienen junto al cuerpo en la hoja del paquete
        for o in self.ojos: o.location.x -= eje
        bpy.context.view_layer.update()


def cabeza_firme(c, menton):
    """Al echar la cabeza atrás el cuello jala la quijada y abre la boca: la cara se mueve entera con el cráneo"""
    r = c.reposo_co; x = np.array(r); T = np.array(c.Mcabeza); x = x @ T[:3, :3].T + T[:3, 3]; me = c.posada; co = coords(me); f = np.clip((-.035 - r[:, 1]) / .03, 0, 1); z0 = menton + (1 - f) * .035
    w = np.clip((r[:, 2] - z0) / .022, 0, 1); w = (w * w * (3 - 2 * w))[:, None]; me.vertices.foreach_set('co', (co * (1 - w) + x * w).ravel()); me.update(); c.co = coords(me)


def viste(c, obs):
    """Mallas y árboles que piden las funciones de ropa"""
    c.r1, c.m1 = c.nivel(1); c.co1 = coords(c.m1); c.wbrazo = c.pesos(['brazo', 'ante', 'mano', *DEDOS], c.m1); c.wclav = c.pesos(['clavicula'], c.m1)
    c.torso = bvh(recorta(c.m1, c.wbrazo < .5, 'torso')); c.choque = malla_ob('choque_cuerpo', c.m1.copy()); c.choque.hide_render = True
    return obs


# ------------------------------------------------------------------ campo de distancia con uniones suaves
class Campo:
    """Se suman volúmenes blandos (musculatura, fruta) y al final sale una sola malla."""
    def __init__(self, lo, hi, paso):
        self.lo, self.p = np.array(lo, float), paso; self.n = np.ceil((np.array(hi) - lo) / paso).astype(int) + 1; self.f = np.full(self.n, 9., np.float32)

    def _caja(self, a, b, m):
        i = np.clip(((np.array(a) - m - self.lo) / self.p).astype(int), 0, self.n - 1); j = np.clip(((np.array(b) + m - self.lo) / self.p).astype(int) + 2, 1, self.n); s = tuple(slice(x, y) for x, y in zip(i, j))
        return s, np.stack(np.meshgrid(*[self.lo[k] + self.p * np.arange(i[k], j[k]) for k in range(3)], indexing='ij'), -1)

    def _junta(self, s, d, k, quita=False):
        f = self.f[s]
        if quita: d = -d; h = np.clip(.5 - .5 * (f - d) / k, 0, 1); self.f[s] = f * (1 - h) + d * h + k * h * (1 - h)
        else: h = np.clip(.5 + .5 * (f - d) / k, 0, 1); self.f[s] = f * (1 - h) + d * h - k * h * (1 - h)

    def bola(self, c, r, rot=None, k=.03, quita=False):
        """Elipsoide de radios r; rot: matriz 3x3 o (cabeceo, ladeo, giro) en grados"""
        r = np.array(r if hasattr(r, '__len__') else (r,) * 3, float); s, P = self._caja(np.array(c) - r.max(), np.array(c) + r.max(), k * 1.5); q = P - np.array(c)
        if rot is not None:
            if not hasattr(rot[0], '__len__'): rot = (M.Rotation(rad(rot[2]), 3, 'Z') @ M.Rotation(rad(rot[1]), 3, 'Y') @ M.Rotation(rad(rot[0]), 3, 'X'))
            q = q @ np.array(rot)
        a = np.linalg.norm(q / r, axis=-1); b = np.linalg.norm(q / r ** 2, axis=-1); self._junta(s, np.where(a > 1e-6, a * (a - 1) / np.maximum(b, 1e-6), -r.min()), k, quita); return self

    def hueso(self, ps, k=.03, quita=False, plano=1., eje=(1, 0, 0)):
        """Cadena de conos redondeados: ps = [(x, y, z, radio)]; plano aplasta a lo largo de eje (<1 = más ancho)"""
        e = np.array(eje, float); e /= np.linalg.norm(e)
        for a, b in zip(ps[:-1], ps[1:]):
            pa, pb, ra, rb = np.array(a[:3], float), np.array(b[:3], float), a[3], b[3]; m = max(ra, rb) * max(1, 1 / plano); s, P = self._caja(np.minimum(pa, pb) - m, np.maximum(pa, pb) + m, k * 1.5)
            u = pb - pa; t = np.clip((P - pa) @ u / max(u @ u, 1e-9), 0, 1)[..., None]; q = P - (pa + u * t); q = q + e * (q @ e)[..., None] * (plano - 1)
            self._junta(s, (np.linalg.norm(q, axis=-1) - (ra + (rb - ra) * t[..., 0])) * min(1, 1 / plano), k, quita)
        return self

    def tronco(self, S, k=.03):
        """Cuerpo por secciones a lo largo de Y: S = [(y, z arriba, z abajo, medio ancho, altura relativa del ancho mayor, exponente)]"""
        S = np.array(sorted(S), float); s, P = self._caja((-S[:, 3].max(), S[0, 0], S[:, 2].min()), (S[:, 3].max(), S[-1, 0], S[:, 1].max()), k * 1.5); y = np.clip(P[0, :, 0, 1], S[0, 0], S[-1, 0])
        from numpy import interp
        def suave(j):      # interpolación cúbica entre secciones
            x, v = S[:, 0], S[:, j]; d = np.gradient(v, x); i = np.clip(np.searchsorted(x, y) - 1, 0, len(x) - 2); h = x[i + 1] - x[i]; t = (y - x[i]) / h
            return (2 * t ** 3 - 3 * t ** 2 + 1) * v[i] + (t ** 3 - 2 * t ** 2 + t) * h * d[i] + (-2 * t ** 3 + 3 * t ** 2) * v[i + 1] + (t ** 3 - t ** 2) * h * d[i + 1]
        za, zb, w, q, n = (suave(j)[None, :, None] for j in range(1, 6)); zc = zb + (za - zb) * q; dz = P[..., 2] - zc; rz = np.where(dz > 0, za - zc, zc - zb); a = np.abs(P[..., 0]) / w; b = np.abs(dz) / rz
        g = (a ** n + b ** n) ** (1 / n); d = (g - 1) * np.minimum(w, rz) * .9; f = np.maximum(S[0, 0] - P[..., 1], P[..., 1] - S[-1, 0]); d = np.where(f > 0, np.hypot(np.maximum(d, 0), f), np.maximum(d, f)); self._junta(s, d, k); return self

    def malla(self, nombre, alisa=2):
        import openvdb
        g = openvdb.FloatGrid(1.); g.copyFromArray(np.minimum(self.f, 1.)); g.transform = openvdb.createLinearTransform(self.p); v, t, q = g.convertToPolygons(0., 0.); me = bpy.data.meshes.new(nombre); me.from_pydata((v + self.lo).tolist(), [], [tuple(int(i) for i in f)[::-1] for f in (*t, *q)]); me.update()
        o = malla_ob(nombre, me); b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
        if alisa: suaviza(o, alisa, .5)
        return o


# ------------------------------------------------------------------ malla alta
def une(obs, voxel, alisa=2):
    for o in obs: o.data.materials.clear(); o.hide_viewport = False
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); a = bpy.context.object
    m = a.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; aplica(a)
    if alisa: suaviza(a, alisa, .4)
    return a


def remalla(o, v, n=4):
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = v; aplica(o); suaviza(o, n, .5); return o


def barro(a, k=1., cara=None, esc=1.):
    """Paletadas de barro en la malla alta; la cara queda lisa"""
    me = a.data; n = len(me.vertices); co = coords(me); no = np.empty(n * 3); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); d = np.empty(n); c = V(cara) if cara else None
    for i in range(n):
        p = V(co[i]); f = min(1, max(.2, ((p - c).length - .06 * esc) / (.08 * esc))) if c else 1; d[i] = k * esc * f * (.0016 * noise.noise(p * 26 / esc) + .0011 * noise.noise(p * 60 / esc))
    me.vertices.foreach_set('co', (co + no * d[:, None]).ravel()); me.update()


def guarda(a, nombre, sal, cara=None, manos=None, detalle=()):
    """Deja solo la malla alta con las zonas que ../constructores/baja.py debe cuidar al reducir"""
    for o in list(bpy.data.objects):
        if o != a: bpy.data.objects.remove(o)
    a.name = a.data.name = 'alta_' + nombre; [setattr(p, 'use_smooth', True) for p in a.data.polygons]; a['cara'] = [float(x) for x in cara or (0, 0, 99)]; a['manos'] = [float(x) for m in manos or ((0, 0, 99),) * 2 for x in m]; a['detalle'] = [float(x) for m in detalle or ((0, 0, 99),) for x in m]
    c = coords(a.data); print('ALTA', nombre, len(a.data.polygons), c.min(0).round(3), c.max(0).round(3), flush=True); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/alta_{nombre}.blend', compress=True)


def estira(o, vueltas=40):
    """UV de un paño visto de frente: relajadas, para que las caras empinadas no queden en rayas"""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', fill_holes=True, no_flip=True, iterations=vueltas, margin=.002); bpy.ops.object.mode_set(mode='OBJECT')


def rejilla(F, nombre='tela'):
    """Malla de una rejilla de puntos F[i][j]"""
    m, n = len(F), len(F[0]); me = bpy.data.meshes.new(nombre); me.from_pydata([tuple(p) for f in F for p in f], [], [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(m - 1) for j in range(n - 1)]); me.update(); return malla_ob(nombre, me)


def trenza(ps, r, n=None, fin=.55):
    """Trenza de tres cabos a lo largo de ps, con moño en la punta"""
    P = curva(ps, 60); L = sum((b - a).length for a, b in zip(P, P[1:])); n = n or max(3, L / (r * 5.2)); out = []
    for f in range(3):
        q = []
        for i, x in enumerate(P):
            t = i / 59; T = (P[min(59, i + 1)] - P[max(0, i - 1)]).normalized(); u = T.cross(V((0, 1, 0))).normalized(); w = u.cross(T); a = t * n * 2 * math.pi / 1.5 + f * 2 * math.pi / 3; k = 1 - (1 - fin) * t; q.append(x + (u * math.sin(a) * r * .95 + w * math.sin(2 * a) * r * .5) * k)
        out.append(tubo(q, [r * .78 * (1 - (1 - fin) * i / 59) for i in range(60)], lados=8))
    d = (P[-1] - P[-2]).normalized(); out.append(tubo([P[-1] - d * r * .5, P[-1] + d * r, P[-1] + d * r * 4], [r * .75, r * .95, r * .25], lados=8)); return out


def rasgos_mujer(c):
    """Párpados, cejas, labios: finos, para que sobrevivan al vóxel. Se miden desde los ojos del propio cuerpo."""
    Mc = c.Mcabeza; me = c.reposo; ar = bvh(recorta(me, c.reposo_co[:, 2] > 1.36, 'cab')); out = []
    for o in c.ojos:
        e = o.matrix_world.translation.copy(); s = 1 if e.x > 0 else -1; R = max(o.dimensions) / 2
        for el, rr in ((24, .0024), (-26, .0015)):
            ps = []
            for a in range(-72, 73, 12): f = el * (1 - (a / 78) ** 2); ps.append(Mc @ (e + V((s * math.sin(rad(a)) * math.cos(rad(f)), -math.cos(rad(a)) * math.cos(rad(f)), math.sin(rad(f)))) * R * 1.07))
            out.append(tubo(ps, [rr * (.45 + .55 * math.sin(i / 12 * math.pi)) for i in range(13)], lados=6))
        ps = []
        for i in range(9):
            t = i / 8; x = e.x + s * (-.021 + .042 * t); z = e.z + .0185 + .006 * math.sin(t * 2.3) - .003 * t; h = ar.ray_cast(V((x, -1, z)), V((0, 1, 0))); ps.append(Mc @ ((h[0] or V((x, -.12, z))) + V((0, .0004, 0))))
        out.append(tubo(ps, [.0028 * (.4 + .6 * math.sin((i + 1) / 10 * math.pi)) for i in range(9)], lados=6))
    return out
