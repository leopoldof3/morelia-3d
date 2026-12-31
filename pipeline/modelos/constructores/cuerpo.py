"""Cuerpo humano con pose: malla CC0 "Human Base Meshes" (Blender Studio) + esqueleto propio.

Espacio de la figura: Blender, metros del cuerpo base (1.69 m), mira a -Y, su izquierda es +X.
"""
import bpy, math, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion

HBM = os.path.expanduser(os.environ.get('HBM', '~/herramientas-3d/dl/human-base-meshes/human_base_meshes_bundle.blend'))
V = Vector

# Articulaciones medidas sobre la malla (lado izquierdo, +X)
DEDOS = {
    'pulgar': [(.372, -.118, .852), (.370, -.136, .842), (.3685, -.1575, .824), (.370, -.175, .809)],
    'indice': [(.408, -.132, .815), (.421, -.154, .786), (.4215, -.163, .764), (.4205, -.167, .746)],
    'medio': [(.413, -.112, .811), (.434, -.127, .774), (.4335, -.138, .746), (.434, -.144, .723)],
    'anular': [(.410, -.091, .803), (.431, -.0965, .767), (.4305, -.106, .739), (.429, -.112, .717)],
    'menique': [(.405, -.071, .800), (.420, -.064, .767), (.422, -.0626, .745), (.420, -.0636, .726)],
}
LARGOS = ['indice', 'medio', 'anular', 'menique']


def huesos():
    """nombre -> (cabeza, cola, padre)"""
    h = {
        'pelvis': ((0, .01, .93), (0, .01, 1.03), None),
        'lomo': ((0, .01, 1.03), (0, .012, 1.15), 'pelvis'),
        'torax': ((0, .012, 1.15), (0, .02, 1.28), 'lomo'),
        'pecho': ((0, .02, 1.28), (0, .03, 1.41), 'torax'),
        'cuello': ((0, .03, 1.41), (0, -.015, 1.50), 'pecho'),
        'cabeza': ((0, -.015, 1.50), (0, -.03, 1.68), 'cuello'),
    }
    for l, s in (('L', 1), ('R', -1)):
        e = lambda p: (p[0] * s, p[1], p[2])
        codo, mun = V((.30, .005, 1.10)), V((.3795, -.085, .875))
        med = codo.lerp(mun, .5)
        h['clavicula.' + l] = (e((.03, .0, 1.385)), e((.185, .022, 1.36)), 'pecho')
        h['brazo.' + l] = (e((.185, .022, 1.36)), e(codo), 'clavicula.' + l)
        h['ante1.' + l] = (e(codo), e(med), 'brazo.' + l)
        h['ante2.' + l] = (e(med), e(mun), 'ante1.' + l)
        h['mano.' + l] = (e(mun), e((.411, -.102, .809)), 'ante2.' + l)
        for d, p in DEDOS.items():
            for i in range(3):
                h[f'{d}{i}.{l}'] = (e(p[i]), e(p[i + 1]), f'{d}{i-1}.{l}' if i else 'mano.' + l)
        h['muslo.' + l] = (e((.098, .0, .90)), e((.137, .002, .485)), 'pelvis')
        h['pierna.' + l] = (e((.137, .002, .485)), e((.172, .055, .085)), 'muslo.' + l)
        h['pie.' + l] = (e((.172, .055, .085)), e((.208, -.065, .018)), 'pierna.' + l)
        h['punta.' + l] = (e((.208, -.065, .018)), e((.235, -.134, .012)), 'pie.' + l)
    return h


class Cuerpo:
    def __init__(self, nivel=2):
        with bpy.data.libraries.load(HBM) as (de, a):
            a.objects = ['GEO-body_male_realistic', 'GEO-body_male_realistic.eye.L', 'GEO-body_male_realistic.eye.R']
        self.ob, *ojos = a.objects
        sc = bpy.context.scene
        for o in a.objects:
            sc.collection.objects.link(o)
        self.ob.location = (0, 0, 0)
        self.ob.data.materials.clear()
        bpy.context.view_layer.update()
        self.ojos = ojos
        self.H = huesos()
        ar = bpy.data.objects.new('esqueleto', bpy.data.armatures.new('esqueleto'))
        sc.collection.objects.link(ar)
        bpy.context.view_layer.objects.active = ar
        bpy.ops.object.mode_set(mode='EDIT')
        eb = ar.data.edit_bones
        for n, (c, t, p) in self.H.items():
            b = eb.new(n)
            b.head, b.tail = c, t
            if p:
                b.parent = eb[p]
        bpy.ops.object.mode_set(mode='OBJECT')
        self.ar = ar
        # Pesos por difusión de calor sobre la malla base; el multires se queda encima
        mr = self.ob.modifiers[0]
        mr.levels = mr.render_levels = 0
        bpy.ops.object.select_all(action='DESELECT')
        self.ob.select_set(True); ar.select_set(True)
        bpy.context.view_layer.objects.active = ar
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        bpy.context.view_layer.objects.active = self.ob
        self.ob.modifiers.move(self.ob.modifiers.find('esqueleto') if 'esqueleto' in self.ob.modifiers else len(self.ob.modifiers) - 1, 0)
        mr.levels = mr.render_levels = nivel
        self.P = {}
        self.reposo = self._malla()
        self.reposo_co = coords(self.reposo)

    def _malla(self):
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        return bpy.data.meshes.new_from_object(self.ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)

    # ---- cinemática directa; cada giro queda en self.P[hueso] (matriz 4x4 de armadura)
    def _base(self, n):
        b = self.ar.data.bones[n]
        return self.P[b.parent.name] @ b.parent.matrix_local.inverted() @ b.matrix_local if b.parent else b.matrix_local.copy()

    def _fija(self, n, rot, base):
        m = rot.to_matrix().to_4x4()
        m.translation = base.translation
        self.P[n] = m

    def gira(self, n, cabeceo=0, giro=0, ladeo=0, mueve=(0, 0, 0)):
        """cabeceo hacia adelante, giro hacia su izquierda, ladeo hacia su izquierda (grados)."""
        b = self._base(n)
        q = Quaternion((0, 0, 1), math.radians(giro)) @ Quaternion((0, 1, 0), math.radians(ladeo)) @ Quaternion((1, 0, 0), math.radians(cabeceo))
        b.translation += V(mueve)
        self._fija(n, q @ b.to_quaternion(), b)

    def apunta(self, n, d, tuerce=0):
        b = self._base(n); d = V(d).normalized()
        q = b.to_quaternion()
        r = (q @ V((0, 1, 0))).rotation_difference(d)
        self._fija(n, Quaternion(d, math.radians(tuerce)) @ r @ q, b)

    def deja(self, n):
        self.P[n] = self._base(n)

    def _doblez(self, a, meta, l1, l2, polo):
        d = meta - a; D = min(d.length, (l1 + l2) * .999); u = d.normalized()
        x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = math.sqrt(max(0, l1 * l1 - x * x))
        p = V(polo) - a; p = (p - u * p.dot(u)).normalized()
        c = a + u * x + p * h
        return c - a, a + u * D - c

    def brazo(self, l, muneca, codo, dedos=None, eje=None, clav=(0, 0)):
        """muneca/codo en espacio de la figura; dedos = dirección de los dedos, eje = de meñique a índice."""
        s = 1 if l == 'L' else -1
        self.gira('clavicula.' + l, ladeo=-s * clav[0], giro=-s * clav[1])
        self.deja('brazo.' + l)
        a = self.P['brazo.' + l].translation
        bo = self.ar.data.bones
        l1, l2 = bo['brazo.' + l].length, bo['ante1.' + l].length + bo['ante2.' + l].length
        d1, d2 = self._doblez(a, V(muneca), l1, l2, V(codo))
        # torsión natural: el plano de flexión del codo mira a la mano
        self.apunta('brazo.' + l, d1)
        self.apunta('ante1.' + l, d2); self.apunta('ante2.' + l, d2); self.deja('mano.' + l)
        if dedos is not None:
            m = bo['mano.' + l].matrix_local
            f0 = (V(bo['medio0.' + l].tail_local) - m.translation).normalized()
            a0 = V(bo['indice0.' + l].head_local) - V(bo['menique0.' + l].head_local)
            R0 = marco(f0, a0); R1 = marco(V(dedos), V(eje))
            meta = (R1 @ R0.transposed()).to_quaternion() @ m.to_quaternion()
            rel = meta @ self.P['mano.' + l].to_quaternion().inverted()
            u = d2.normalized()
            tw = 2 * math.atan2(V((rel.x, rel.y, rel.z)).dot(u), rel.w)
            tw = (tw + math.pi) % (2 * math.pi) - math.pi
            self.apunta('ante1.' + l, d2, math.degrees(tw) * .35)
            self.apunta('ante2.' + l, d2, math.degrees(tw) * .4)
            b = self._base('mano.' + l)
            self._fija('mano.' + l, meta, b)

    def dedos(self, l, curva, pulgar=(20, 15, 15), abre=0, aduce=0):
        """curva: grados por falange, un trío para los cuatro o un dict por dedo."""
        s = 1 if l == 'L' else -1
        R = self.P['mano.' + l].to_quaternion() @ self.ar.data.bones['mano.' + l].matrix_local.to_quaternion().inverted()
        bo = self.ar.data.bones
        a0 = (V(bo['indice0.' + l].head_local) - V(bo['menique0.' + l].head_local)).normalized()
        f0 = (V(bo['medio0.' + l].tail_local) - V(bo['mano.' + l].head_local)).normalized()
        n0 = f0.cross(a0).normalized() * s      # normal de la palma en reposo
        for k, d in enumerate(LARGOS):
            c = curva[d] if isinstance(curva, dict) else curva
            for i in range(3):
                b = self._base(f'{d}{i}.{l}')
                eje = R @ (f0.cross(n0)).normalized()
                # el eje acompaña a la falange anterior: todas giran sobre la misma bisagra
                q = Quaternion(eje, math.radians(c[i]))
                if i == 0:
                    q = Quaternion(R @ n0, math.radians(s * abre * (1.5 - k) * 1.0)) @ q
                self._fija(f'{d}{i}.{l}', q @ b.to_quaternion(), b)
        ej = R @ a0
        for i in range(3):
            b = self._base(f'pulgar{i}.{l}')
            q = Quaternion(ej, math.radians(-s * pulgar[i])) if i == 0 else Quaternion((R @ (f0.cross(n0) * .5 - a0 * 0 + f0 * .0 + n0 * .0)).normalized(), math.radians(pulgar[i]))
            if i == 0 and aduce:
                q = Quaternion(R @ n0, math.radians(-s * aduce)) @ q
            self._fija(f'pulgar{i}.{l}', q @ b.to_quaternion(), b)

    def cierra_pulgar(self, l, t=.7):
        s = 1 if l == 'L' else -1
        R = self.P['mano.' + l].to_quaternion() @ self.ar.data.bones['mano.' + l].matrix_local.to_quaternion().inverted()
        n = R @ V((-s, 0, 0))
        a = self.agarre(l)[1]
        m1 = self.punto('indice1.' + l, .55) + n * .019 + a * .006
        m2 = self.punto('medio1.' + l, .6) + n * .021 + a * .008
        for i in range(3):
            b = self._base(f'pulgar{i}.{l}'); y = (b.to_quaternion() @ V((0, 1, 0)))
            d = ((m1 if i < 2 else m2) - b.translation).normalized()
            self.apunta(f'pulgar{i}.{l}', y.lerp(d, t if i == 0 else .95))

    def pierna(self, l, tobillo, rodilla=(0, -1, .5), pie=0, talon=0):
        """tobillo en espacio de la figura; pie = grados hacia afuera; talon = grados que se levanta."""
        s = 1 if l == 'L' else -1
        self.deja('muslo.' + l)
        a = self.P['muslo.' + l].translation; bo = self.ar.data.bones
        d1, d2 = self._doblez(a, V(tobillo), bo['muslo.' + l].length, bo['pierna.' + l].length, a + V(rodilla))
        self.apunta('muslo.' + l, d1); self.apunta('pierna.' + l, d2)
        r = bo['pie.' + l]
        q = Quaternion((0, 0, 1), math.radians(s * (pie - 17))) @ Quaternion((1, 0, 0), math.radians(talon))
        self._fija('pie.' + l, q @ r.matrix_local.to_quaternion(), self._base('pie.' + l))
        self._fija('punta.' + l, Quaternion((0, 0, 1), math.radians(s * (pie - 17))) @ bo['punta.' + l].matrix_local.to_quaternion(), self._base('punta.' + l))

    def punto(self, n, t=0.):
        return self.P[n] @ V((0, self.ar.data.bones[n].length * t, 0))

    def agarre(self, l):
        """Centro y eje (hacia el índice) de lo que empuña la mano."""
        ps = [self.punto(f'{d}{i}.{l}') for d in LARGOS for i in (0, 1, 2)] + [self.punto(f'{d}2.{l}', 1) for d in LARGOS]
        c = sum(ps, V()) / len(ps)
        return c, (self.punto('indice1.' + l) + self.punto('indice0.' + l) - self.punto('menique1.' + l) - self.punto('menique0.' + l)).normalized()

    def aplica(self):
        for b in self.ar.data.bones:
            if b.name not in self.P:
                pass
        orden = [n for n in self.H]
        for n in orden:
            if n not in self.P:
                self.deja(n)
            self.ar.pose.bones[n].matrix_basis = self._base(n).inverted() @ self.P[n]
        me = self._malla()
        self.posada = me; self.co = coords(me)
        mc = self.P['cabeza'] @ self.ar.data.bones['cabeza'].matrix_local.inverted()
        self.Mcabeza = mc
        out = [malla_ob('piel', me)]
        for o in self.ojos:
            m = o.data.copy(); m.transform(Matrix.Scale(.98, 4)); m.transform(mc @ Matrix.Translation(o.matrix_world.translation)); m.materials.clear()
            out.append(malla_ob('ojo', m))
        for o in [self.ob, self.ar, *self.ojos]:
            o.hide_render = o.hide_viewport = True
        return out

    def nivel(self, n):
        """(coordenadas en reposo, malla posada) con n subdivisiones"""
        mr = [m for m in self.ob.modifiers if m.type == 'MULTIRES'][0]; ant = mr.levels
        ar = [m for m in self.ob.modifiers if m.type == 'ARMATURE'][0]
        self.ob.hide_viewport = False
        mr.levels = mr.render_levels = n
        me = self._malla(); ar.show_viewport = False; r = coords(self._malla()); ar.show_viewport = True
        mr.levels = mr.render_levels = ant; self.ob.hide_viewport = True
        return r, me

    def pesos(self, prefijos, malla=None):
        """Suma de pesos por vértice de la malla posada para los huesos dados."""
        idx = {g.index for g in self.ob.vertex_groups if any(g.name.startswith(p) for p in prefijos)}
        malla = malla or self.posada
        w = np.zeros(len(malla.vertices))
        for v in malla.vertices:
            for g in v.groups:
                if g.group in idx:
                    w[v.index] += g.weight
        return w


def marco(f, a):
    f = f.normalized(); a = (a - f * a.dot(f)).normalized()
    return Matrix((f, a, f.cross(a))).transposed()


def coords(me):
    c = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', c)
    return c.reshape(-1, 3)


def malla_ob(n, me):
    o = bpy.data.objects.new(n, me)
    bpy.context.scene.collection.objects.link(o)
    return o


# ------------------------------------------------------------------ poses
def pose_tameme(c):
    c.gira('pelvis', cabeceo=9, mueve=(0, 0, -.025)); c.gira('lomo', cabeceo=7); c.gira('torax', cabeceo=7); c.gira('pecho', cabeceo=5)
    c.gira('cuello', cabeceo=10); c.gira('cabeza', cabeceo=22, giro=6)
    for l, s in (('L', 1), ('R', -1)):
        c.brazo(l, (s * .242, .225, 1.0), (s * .42, .28, .90), dedos=(s * -.10, .82, -.56), eje=(0, .56, .82), clav=(0, 14))
        c.dedos(l, {'indice': (4, 10, 8), 'medio': (6, 12, 8), 'anular': (8, 14, 10), 'menique': (10, 16, 10)}, pulgar=(0, 8, 8), abre=5)
    c.pierna('L', (.12, -.13, .085), pie=10); c.pierna('R', (-.155, .13, .085), pie=24, rodilla=(-.25, -1, .5))


def pose_cantero(c):
    c.gira('pelvis', cabeceo=2, giro=6, mueve=(.0, 0, -.012)); c.gira('lomo', cabeceo=4, giro=2); c.gira('torax', cabeceo=4, giro=2); c.gira('pecho', cabeceo=3)
    c.gira('cuello', cabeceo=8, giro=10); c.gira('cabeza', cabeceo=13, giro=14, ladeo=4)
    puno = {'indice': (62, 82, 48), 'medio': (68, 84, 50), 'anular': (72, 86, 50), 'menique': (76, 86, 50)}
    c.brazo('R', (-.255, -.215, 1.285), (-.46, -.02, 1.08), dedos=(.55, -.70, .30), eje=(-.42, .05, .90), clav=(4, -8))
    c.dedos('R', puno, abre=-5); c.cierra_pulgar('R')
    c.brazo('L', (.285, -.235, 1.195), (.44, .02, 1.12), dedos=(-.55, -.72, -.25), eje=(-.42, .20, .88), clav=(2, -10))
    c.dedos('L', puno, abre=-5); c.cierra_pulgar('L')
    c.pierna('L', (.135, -.08, .085), pie=16); c.pierna('R', (-.17, .06, .085), pie=26)


def pose_alarife(c):
    c.gira('pelvis', cabeceo=0, giro=-4, mueve=(0, 0, -.01)); c.gira('lomo', cabeceo=1); c.gira('torax', cabeceo=2, giro=2); c.gira('pecho', cabeceo=2, giro=2)
    c.gira('cuello', cabeceo=4, giro=6); c.gira('cabeza', cabeceo=9, giro=10)
    pinza = {'indice': (48, 42, 22), 'medio': (52, 46, 24), 'anular': (56, 48, 26), 'menique': (60, 50, 26)}
    for l, s in (('L', 1), ('R', -1)):
        c.brazo(l, (s * .315, -.25, 1.07), (s * .42, .20, 1.02), dedos=(s * -.35, -.92, .05), eje=(s * -.35, .1, .93), clav=(0, -8))
        c.dedos(l, pinza, abre=-3); c.cierra_pulgar(l, .45)
    c.pierna('L', (.14, -.10, .085), pie=18); c.pierna('R', (-.15, .08, .085), pie=28)


def pose_fraile(c):
    c.gira('pelvis', mueve=(0, 0, 0)); c.gira('lomo', cabeceo=-1, giro=3); c.gira('torax', cabeceo=1, giro=3); c.gira('pecho', cabeceo=1, giro=3)
    c.gira('cuello', cabeceo=3, giro=8); c.gira('cabeza', cabeceo=4, giro=12)
    c.brazo('L', (.40, -.44, 1.375), (.42, -.10, 1.15), dedos=(.25, -.72, .62), eje=(-.9, -.28, .1), clav=(8, -10))
    c.dedos('L', {'indice': (0, 10, 8), 'medio': (6, 14, 10), 'anular': (10, 18, 12), 'menique': (8, 16, 10)}, pulgar=(-8, 6, 6), abre=5)
    c.brazo('R', (-.315, -.085, .875), (-.40, .2, 1.1), dedos=(.05, -.18, -.98), eje=(.2, -.98, .1), clav=(0, 0))
    c.dedos('R', {'indice': (48, 60, 30), 'medio': (52, 62, 32), 'anular': (56, 64, 34), 'menique': (60, 64, 34)}, abre=-3); c.cierra_pulgar('R', .5)
    c.pierna('L', (.12, -.03, .085), pie=12); c.pierna('R', (-.13, .06, .085), pie=20)


POSES = {'tameme': pose_tameme, 'cantero': pose_cantero, 'alarife': pose_alarife, 'fraile': pose_fraile}
