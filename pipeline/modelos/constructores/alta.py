"""Etapa 1: blender -b -P alta.py -- <figura> <carpeta de trabajo>
Construye la figura, une todo con remallado de vóxel y agrega la textura de modelado en barro."""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import noise, Vector
from ropa import *
from figuras import FIGURAS

nombre, sal = sys.argv[-2:]
VOX = float(os.environ.get('VOX', .003)); t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
c, obs = FIGURAS[nombre](); print('ARMADO', round(time.time() - t0, 1), len(obs), flush=True)
manos = [x for l in 'LR' for x in c.agarre(l)[0]]
for o in list(bpy.data.objects):
    if o not in obs: bpy.data.objects.remove(o)
for o in obs:
    o.hide_viewport = o.hide_render = False; o.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); a = bpy.context.object
if os.environ.get('CRUDO'): bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/crudo_{nombre}.blend')
a.data.remesh_voxel_size = VOX; bpy.ops.object.voxel_remesh()
m = a.modifiers.new('s', 'SMOOTH'); m.factor = .45; m.iterations = 2; aplica(a)
me = a.data; n = len(me.vertices); cara = c.Mcabeza @ Vector((0, -.11, 1.55))
co = coords(me); nor = np.empty(n * 3); me.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3)
d = np.empty(n)
for i in range(n):          # paletadas de barro y poros de fundición
    p = Vector(co[i]); f = min(1, max(.25, ((p - cara).length - .05) / .08))
    d[i] = f * (.0016 * noise.noise(p * 26) + .0012 * noise.voronoi(p * 38, distance_metric='DISTANCE')[0][0] - .0006) + .00045 * noise.noise(p * 95)
co += nor * d[:, None]; me.vertices.foreach_set('co', co.ravel()); me.update()
for p in me.polygons: p.use_smooth = True
# ojos: iris oscurecido (el vóxel no alcanza a tallarlo); se hornea como tinte
at = me.attributes.new('tinte', 'FLOAT', 'POINT'); t = np.zeros(n)
for s in (1, -1):
    q = np.array(c.Mcabeza @ Vector((s * .0335, -.1315, 1.5685))); t = np.maximum(t, np.clip(1.5 - np.linalg.norm(co - q, axis=1) / .0042, 0, 1))
at.data.foreach_set('value', t)
a['cara'] = list(cara); a['manos'] = manos; a['detalle'] = [x for p in getattr(c, 'detalle', []) for x in p] or [0., 0., 99.]
if hasattr(c, 'punta_cincel'): a['cincel'] = list(c.punta_cincel)
a.name = 'alta_' + nombre; me.name = a.name
print('ALTA', nombre, n, len(me.polygons), 'cinta', getattr(c, 'punta_cincel', None), co.min(0).round(3), co.max(0).round(3), round(time.time() - t0, 1), flush=True)
bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/alta_{nombre}.blend', compress=True)
