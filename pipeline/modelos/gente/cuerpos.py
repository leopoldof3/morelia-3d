"""Cuerpos de la gente: la malla CC0 de Blender Studio con otras proporciones y huesos en numpy.
Metros reales, de pie en z = 0 descalzos, mira a -Y y su izquierda es +X."""
import sys, os, math; sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [AQUI, *(os.path.join(AQUI, '..', d) for d in ('esculturas', 'constructores'))]
import bpy
import numpy as np
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from cuerpo import Cuerpo, DEDOS, coords, malla_ob
from taller import Mujer

LADOS = (('L', 1), ('R', -1))
PADRE = {'pelvis': None, 'lomo': 'pelvis', 'pecho': 'lomo', 'cuello': 'pecho', 'cabeza': 'cuello'}
for l, _ in LADOS: PADRE |= {f'clav.{l}': 'pecho', f'brazo.{l}': f'clav.{l}', f'ante.{l}': f'brazo.{l}', f'mano.{l}': f'ante.{l}', f'muslo.{l}': 'pelvis', f'pierna.{l}': f'muslo.{l}', f'pie.{l}': f'pierna.{l}', f'punta.{l}': f'pie.{l}'}
# Faldas: un paño de enfrente y otro de atrás, y lo que cuelga de la rodilla; los cuatro van sueltos de la pelvis porque al sentarse se aplanan
PADRE |= {h: 'pelvis' for h in ('pano.F', 'vuelo.F', 'pano.T', 'vuelo.T')}
HUESOS = list(PADRE); I = {h: i for i, h in enumerate(HUESOS)}


def junta(n):
    """Hueso fino del cuerpo base -> hueso de la gente"""
    b, _, l = n.partition('.')
    if b == 'torax': return 'pecho'
    if b == 'clavicula': return 'clav.' + l
    if b in ('ante1', 'ante2'): return 'ante.' + l
    if b[:-1] in DEDOS: return 'mano.' + l
    return n


def suave(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Piel:
    """Malla de la piel: co, caras de cuatro lados, W pesos por hueso y co0, las medidas del cuerpo base para escoger regiones"""
    def __init__(s, me, de):
        s.co = coords(me); s.co0 = s.co.copy(); s.caras = np.array([p.vertices[:] if len(p.vertices) == 4 else (*p.vertices, p.vertices[0]) for p in me.polygons]); W = np.zeros((len(s.co), len(HUESOS)))
        for v in me.vertices:
            for g in v.groups: W[v.index, de[g.group]] += g.weight
        s.W = W / W.sum(1, keepdims=True).clip(1e-6)

    def w(s, *bs): return s.W[:, [I[h] for h in HUESOS if h.split('.')[0] in bs]].sum(1)

    def malla(s, co=None, nombre='piel'):
        me = bpy.data.meshes.new(nombre); me.from_pydata((s.co if co is None else co).tolist(), [], s.caras.tolist()); me.update(); return me

    def recorta(s, q, nombre='region', co=None):
        """Objeto con las caras cuyos vértices cumplen q"""
        ids = np.nonzero(q)[0]; nu = -np.ones(len(q), int); nu[ids] = np.arange(len(ids)); f = nu[s.caras]; f = f[(f >= 0).all(1)]; us = np.unique(f); n2 = -np.ones(len(ids), int); n2[us] = np.arange(len(us))
        me = bpy.data.meshes.new(nombre); me.from_pydata((s.co if co is None else co)[ids[us]].tolist(), [], n2[f].tolist()); me.update(); return malla_ob(nombre, me)


class Gente:
    """medio y fino: la piel con una y dos subdivisiones; J: articulaciones. `forma` cambia las proporciones."""
    def __init__(s, mujer=False, mano=(14, 20, 12)):
        c = (Mujer if mujer else Cuerpo)(2); c.P = {}
        for l, _ in LADOS:
            [c.deja(n) for n in c.H if n not in c.P]
            c.dedos(l, {d: (mano[0] + 3 * k, mano[1] + 3 * k, mano[2]) for k, d in enumerate(('indice', 'medio', 'anular', 'menique'))}, pulgar=(0, 8, 8))
        piel, *ojos = c.aplica(); de = {g.index: I[junta(g.name)] for g in c.ob.vertex_groups}; s.fino = Piel(piel.data, de); s.medio = Piel(c.nivel(1)[1], de); s.J = {}; s.mujer = mujer
        for n, (a, b, _) in c.H.items():
            if junta(n) not in s.J: s.J[junta(n)] = np.array(a, float)
        s.fin = {'cabeza': np.array(c.H['cabeza'][1], float)}
        for l, _ in LADOS: s.J['punta.' + l] = np.array(c.H['punta.' + l][0], float); s.fin['punta.' + l] = np.array(c.H['punta.' + l][1], float); s.fin['mano.' + l] = np.array(c.H['medio0.' + l][1], float)
        s.ojos = [(coords(o.data), [p.vertices[:] for p in o.data.polygons]) for o in ojos]; s.ojos0 = [o.mean(0) for o, _ in s.ojos]; s.J0 = {k: v.copy() for k, v in s.J.items()}
        for P in (s.fino, s.medio):      # la cara va entera con el cráneo: si el cuello la jala, los ojos se salen
            y, z = P.co0[:, 1], P.co0[:, 2] - s.ojos0[0][2]; f = np.maximum(suave(-.128, -.102, z) * suave(-.005, -.035, y), suave(-.06, -.03, z))[:, None] * (P.w('cabeza', 'cuello') > .5)[:, None]; u = np.zeros(len(HUESOS)); u[I['cabeza']] = 1; P.W = P.W * (1 - f) + u * f
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)

    def forma(s, alto, largo={}, grueso={}, panza=0., cara=None, liso=0.):
        """largo y grueso por hueso, sin lado; panza en metros hacia el frente; cara(x, base) deforma en medidas del cuerpo base"""
        k = lambda d, h: d.get(h.split('.')[0], 1.); J0 = s.J0; J = {}; hijo = {p: h for h, p in PADRE.items() if p}
        for h in HUESOS[:-4]:
            p = PADRE[h]
            if not p: J[h] = J0[h].copy(); continue
            g = k(grueso, p); J[h] = J[p] + (J0[h] - J0[p]) * (np.array((g, g, k(largo, p))) if p in ('pelvis', 'lomo', 'pecho') else k(largo, p))

        def mueve(h, q):
            L, g = k(largo, h), k(grueso, h)
            if h.split('.')[0] in ('cabeza', 'mano', 'pie', 'punta'): return J[h] + (q - J0[h]) * (L * g)
            u = np.array((0, 0, 1.))
            if h not in ('pelvis', 'lomo', 'pecho'): u = (J0[hijo[h]] if h in hijo else s.fin[h]) - J0[h]; u = u / np.linalg.norm(u)
            d = q - J0[h]; a = (d @ u)[:, None]; return J[h] + u * a * L + (d - u * a) * g
        for P in (s.fino, s.medio):
            x = np.zeros_like(P.co0); b = cara(P.co0.copy()) if cara else P.co0
            for h in HUESOS[:-4]:
                w = P.W[:, I[h]]; i = w > 1e-5; x[i] += mueve(h, b[i]) * w[i, None]
            if panza:
                z = P.co0[:, 2]; t = 1 - P.w('brazo', 'ante', 'mano'); f = np.exp(-((z - 1.05) / .11) ** 2) * t; x[:, 1] -= panza * f * suave(.06, -.10, P.co0[:, 1]); x[:, 0] *= 1 + panza * 1.5 * f
            P.co = x
        s.ojos = [(mueve('cabeza', o + (cara(o.mean(0)[None].copy())[0] - o.mean(0)) if cara else o), f) for o, f in s.ojos]; fin = {h: mueve(h, v[None])[0] for h, v in s.fin.items()}
        z0 = s.fino.co[:, 2].min(); e = alto / (s.fino.co[:, 2].max() - z0); m = lambda q: (q - (0, 0, z0)) * e
        for P in (s.fino, s.medio): P.co = m(P.co)
        s.J = {h: m(q) for h, q in J.items()}; s.fin = {h: m(q) for h, q in fin.items()}; s.ojos = [(m(o), f) for o, f in s.ojos]; s.e = e; s.alto = alto
        q = k(largo, 'cabeza') * k(grueso, 'cabeza') * e; s.Mcab = Matrix.Translation(s.J['cabeza']) @ Matrix.Scale(q, 4) @ Matrix.Translation(-V(J0['cabeza']))      # del cráneo base al de la figura
        for P in (s.fino, s.medio): P.u = s.brazo_u(P.co); P.z0 = P.co0[:, 2]
        s.arbol = BVHTree.FromPolygons(s.medio.co.tolist(), s.medio.caras.tolist()); s.kd = KDTree(len(s.medio.co)); [s.kd.insert(p, i) for i, p in enumerate(s.medio.co)]; s.kd.balance(); return s

    def brazo_u(s, co):
        """Avance por el brazo: 0 hombro, 1 codo, 2 muñeca"""
        u = np.full(len(co), -1.); d0 = np.full(len(co), 9.)
        for l, _ in LADOS:
            P = [s.J[f'{b}.{l}'] for b in ('brazo', 'ante', 'mano')] + [s.fin['mano.' + l]]
            for i in range(3):
                a, b = P[i], P[i + 1]; v = b - a; t = ((co - a) @ v) / (v @ v); d = np.linalg.norm(co - a - np.clip(t, 0, 1)[:, None] * v, axis=1); m = d < d0; d0[m] = d[m]; u[m] = i + (t if i == 2 else np.minimum(t, 1) if i == 0 else np.clip(t, 0, 1))[m]
        return u

    def manga(s, co):
        """Cuánto pertenece cada punto al brazo"""
        w = s.medio.w('brazo', 'ante', 'mano'); return np.array([sum(w[j] for _, j, _ in s.kd.find_n(p, 3)) / 3 for p in co])

    def pesos(s, co, k=6, solo=None, fuera=()):
        """Pesos de la piel más cercana, promediados; solo y fuera escogen huesos"""
        W = np.zeros((len(co), len(HUESOS))); M = s.medio.W
        for i, p in enumerate(co):
            for _, j, d in s.kd.find_n(p, k): W[i] += M[j] / (d + .004)
        q = np.array([(not solo or h.split('.')[0] in solo) and h.split('.')[0] not in fuera for h in HUESOS], float); W = W * q + 1e-9 * q; return W / W.sum(1, keepdims=True)
