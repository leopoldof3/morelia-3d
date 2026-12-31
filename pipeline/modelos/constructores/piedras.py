"""Etapa 1b: blender -b -P piedras.py -- <carpeta>
Peñasco de bronce, dos bloques del cantero (el de arriba con la cornisa a medio labrar), losa de cantera y placa."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise, Quaternion
from mathutils.kdtree import KDTree
from ropa import *
from cuerpo import coords
from sitio import *

sal = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True); pies = []
for n in SITIO:
    with bpy.data.libraries.load(f'{sal}/alta_{n}.blend') as (de, a): a.objects = ['alta_' + n]
    c = coords(a.objects[0].data); M = np.array(matriz(n)); c = c[c[:, 2] < .03][::25]; pies += [tuple(x) for x in (c @ M[:3, :3].T + M[:3, 3])[:, :2]]
pies += [(BLOQUE[0] + x * .36, BLOQUE[1] + y * .34) for x in np.linspace(-1, 1, 7) for y in np.linspace(-1, 1, 7)]
kd = KDTree(len(pies)); [kd.insert((x, y, 0), i) for i, (x, y) in enumerate(pies)]; kd.balance()
# --- peñasco
N = 190; vs, fs = [], []; (cx, cy), (ax, ay) = PENA
for j in range(N + 1):
    for i in range(N + 1):
        # malla cuadrada llevada a un superóvalo irregular
        u, v = i / N * 2 - 1, j / N * 2 - 1; r = max(abs(u), abs(v)); a = math.atan2(v, u); q = (abs(math.cos(a)) ** 3.2 + abs(math.sin(a)) ** 3.2) ** (-1 / 3.2)
        q *= .93 + .10 * noise.noise((math.cos(a) * 1.7, math.sin(a) * 1.7, 3)) + .035 * noise.noise((math.cos(a) * 6, math.sin(a) * 6, 8))
        x, y = cx + ax * r * q * math.cos(a), cy + ay * r * q * math.sin(a); p = Vector((x, y, 0))
        d = min(1, max(0, (kd.find((x, y, 0))[2] - .03) / .22)); d = d * d * (3 - 2 * d)
        lomo = .080 * noise.noise(p * 1.6 + Vector((4, 1, 0))) + .050 * noise.noise(p * 3.6) + .022 * noise.noise(p * 9) + .012 * noise.noise(p * 24)
        esc = .045 * (noise.cell(p * 2.3 + Vector((noise.noise(p * 5) * .5, 0, 0))) - .5)      # lajas
        z = LOSA + (PISO - LOSA) * min(1, ((1 - r) / .16)) ** .55 + d * (lomo + esc) * min(1, (1 - r) / .12)
        if r > .985: z = LOSA - .02
        vs.append((x, y, max(z, LOSA - .02)))
for j in range(N):
    for i in range(N): k = j * (N + 1) + i; fs.append((k, k + 1, k + N + 2, k + N + 1))
me = bpy.data.meshes.new('pena'); me.from_pydata(vs, [], fs); me.update(); pena = malla_ob('pena', me); suaviza(pena, 2, .5, False)
bm = bmesh.new(); bm.from_mesh(me); L = [e for e in bm.edges if e.is_boundary]; bmesh.ops.contextual_create(bm, geom=L); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
# --- bloques
bx, by = BLOQUE; z = PISO - .03; q0 = Quaternion((0, 0, 1), math.radians(4)); obs = [pena]
obs += [caja((.76, .72, ALTO1), (bx, by, z + ALTO1 / 2), q0, .012, .010, 5, .018)]
z += ALTO1; q1 = Quaternion((0, 0, 1), math.radians(-5)); h = ALTO2
# mitad en bruto y mitad labrada: la cornisa sale en la esquina que mira al poniente y al cantero
obs += [caja((.36, .60, h - .01), Vector((bx, by, z + h / 2)) + q1 @ Vector((.12, 0, 0)), q1, .016, .020, 9, .016), caja((.60, .30, h - .02), Vector((bx, by, z + h / 2)) + q1 @ Vector((0, -.15, 0)), q1, .016, .020, 12, .016)]
for z0, z1, m in ((0, h - .235, .215), (h - .245, h - .205, .232), (h - .21, h - .165, .250), (h - .17, h - .085, .272), (h - .09, h, .300)):
    obs += [caja((2 * m, 2 * m, z1 - z0), Vector((bx, by, z + (z0 + z1) / 2)) + q1 @ Vector((0, 0, 0)), q1, .007 if z1 - z0 < .1 else .012)]
# esquirlas al pie
rnd = np.random.default_rng(4)
for i in range(9):
    a = rnd.uniform(2.2, 5.4); d = rnd.uniform(.50, .66); t = rnd.uniform(.05, .13); x, y = bx + d * math.cos(a), by + d * math.sin(a) * .9
    if abs(y) > 1.35: continue
    obs += [caja((t * 1.4, t, t * .7), (x, y, PISO + t * .15), Quaternion((rnd.uniform(-.3, .3), .2, 1), rnd.uniform(0, 3)), .014, .012, i, .012)]
for o in obs: o.data.materials.clear()
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); a = bpy.context.object
a.data.remesh_voxel_size = .009; bpy.ops.object.voxel_remesh(); m = a.modifiers.new('s', 'SMOOTH'); m.factor = .4; m.iterations = 1; aplica(a)
me = a.data; no = [v.normal.copy() for v in me.vertices]
for v, n in zip(me.vertices, no): v.co += n * (.0045 * noise.fractal(v.co * 13, 1, 2, 3) + .0028 * noise.noise(v.co * 48) + (.006 * noise.hetero_terrain(v.co * 7, .7, 2, 4, .1) - .004 if v.co.z < .5 and n.z > .3 else 0))
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.6 and f.calc_center_median().z < LOSA], context='FACES'); bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
me.attributes.new('tinte', 'FLOAT', 'POINT'); a.name = 'alta_piedras'; print('ALTA piedras', len(me.vertices), coords(me).min(0), coords(me).max(0))
bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/alta_piedras.blend', compress=True)
