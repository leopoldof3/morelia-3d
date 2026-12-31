"""Etapa 4: blender -b -P hornea.py -- <parte> <carpeta>  -> normales, oclusión y datos (curvatura, tinte, altura)"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix
from sitio import *
from cuerpo import coords

parte, sal = sys.argv[-2:]; T = int(os.environ.get('TEX', 2048)); t0 = time.time()
bpy.ops.wm.open_mainfile(filepath=f'{sal}/atlas.blend'); sc = bpy.context.scene
for o in list(bpy.data.objects):
    if o.name not in ('baja_' + parte, 'lejos_' + parte): bpy.data.objects.remove(o)
altas = {}
for n in [*SITIO, 'piedras']:
    with bpy.data.libraries.load(f'{sal}/alta{"" if n == "piedras" else "p"}_{n}.blend') as (de, a): a.objects = ['alta_' + n]
    o = a.objects[0]; sc.collection.objects.link(o); o.data.transform(matriz(n) if n in SITIO else Matrix()); o.data.update(); altas[n] = o
alta = altas[parte]; me = alta.data; n = len(me.vertices)
# curvatura a dos escalas por difusión en la malla
E_ = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E_); E_ = E_.reshape(-1, 2); co = coords(me); no = np.empty(n * 3); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
gr = np.bincount(E_.ravel(), minlength=n)[:, None].clip(1)


def difunde(x, k):
    for _ in range(k):
        s = np.stack([np.bincount(E_[:, 0], x[E_[:, 1], j], n) + np.bincount(E_[:, 1], x[E_[:, 0], j], n) for j in range(x.shape[1])], 1); x = x * .4 + s / gr * .6
    return x


c1 = ((co - difunde(co, 6)) * no).sum(1); c2 = ((co - difunde(co, 40)) * no).sum(1); esc = 1 if parte == 'piedras' else .5
cur = np.clip(.5 + c1 / (.0032 * esc * 2) * .5 + c2 / (.013 * esc * 2) * .35, 0, 1); cur = difunde(cur[:, None], 1)[:, 0]
t = np.empty(n); me.attributes['tinte'].data.foreach_get('value', t)
at = me.attributes.new('datos', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.stack([cur, t, np.clip(co[:, 2] / 2.8, 0, 1), np.ones(n)], 1).astype(np.float32).ravel())
m = bpy.data.materials.new('hd'); m.use_nodes = True; N = m.node_tree; N.nodes.clear(); a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'datos'; e = N.nodes.new('ShaderNodeEmission'); s = N.nodes.new('ShaderNodeOutputMaterial'); N.links.new(a.outputs['Color'], e.inputs[0]); N.links.new(e.outputs[0], s.inputs[0])
for o in altas.values(): o.data.materials.clear(); o.data.materials.append(m)
# suelo para que la oclusión no entre por abajo
bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, .0))
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 1.2
mb = bpy.data.materials.new('destino'); mb.use_nodes = True; tx = mb.node_tree.nodes.new('ShaderNodeTexImage'); mb.node_tree.nodes.active = tx
out = {}
for pre, ext, ray in (('baja_', .034, .085), ('lejos_', .07, .19)):
    b = bpy.data.objects[pre + parte]; b.data.materials.clear(); b.data.materials.append(mb)
    otra = bpy.data.objects[('lejos_' if pre == 'baja_' else 'baja_') + parte]; otra.hide_render = True; b.hide_render = False
    bpy.ops.object.select_all(action='DESELECT'); alta.select_set(True); b.select_set(True); bpy.context.view_layer.objects.active = b
    for tipo, muestras in (('NORMAL', 4), ('AO', 40), ('EMIT', 4)):
        im = bpy.data.images.new(tipo + pre, T, T, alpha=True, float_buffer=True, is_data=True); im.generated_color = (0, 0, 0, 0); tx.image = im; sc.cycles.samples = muestras
        bpy.ops.object.bake(type=tipo, use_selected_to_active=True, cage_extrusion=ext * (1.6 if parte == 'piedras' else 1), max_ray_distance=ray * (1.6 if parte == 'piedras' else 1), margin=5, margin_type='EXTEND', use_clear=True, normal_space='TANGENT')
        x = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(x); out[pre + tipo] = x.reshape(T, T, 4)[::-1].astype(np.float16); bpy.data.images.remove(im)
np.savez(f'{sal}/horno_{parte}.npz', **out); print('HORNO', parte, round(time.time() - t0, 1), flush=True)
