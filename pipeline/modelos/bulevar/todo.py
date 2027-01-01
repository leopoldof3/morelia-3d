"""Construye los nodos y escribe el GLB sin comprimir:
  blender -b -P todo.py -- <carpeta> <bulevar.glb>      SOLO=nodo,nodo construye unos cuantos y guarda además <carpeta>/bulevar.blend para ver.py"""
import sys, os, subprocess; sys.dont_write_bytecode = True  # Blender ignora PYTHONDONTWRITEBYTECODE
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import *
import nodos
from exporta import viste
sal, fin = sys.argv[-2:]; solo = os.environ.get('SOLO', ''); cuales = solo.split(',') if solo else list(nodos.NODOS)
bpy.ops.wm.read_factory_settings(use_empty=True)
# la figura mira a -X (al poniente del modelo) cuando el paño largo queda al frente, como en las fotos
BRONCE = {'fuente': ('sentada', mover(-.17, 0, 2.716) @ giro(-90)), 'busto': ('hombre', mover(0, .01, 2.135))}
for n in cuales:
    for o in nodos.construye(n):
        if n not in BRONCE or not os.path.exists(f'{sal}/bronce.blend'): continue
        q, T = BRONCE[n]
        with bpy.data.libraries.load(f'{sal}/bronce.blend') as (de, a): a.objects = [('lejos_' if o.name.endswith('_lejos') else 'baja_') + q]
        b = a.objects[0]; bpy.context.scene.collection.objects.link(b); b.data.transform(T); mat = bpy.data.materials.get('bronce'); b.data.materials.clear(); b.data.materials.append(mat or bpy.data.materials.new('bronce'))
        [b.data.attributes.remove(x) for x in list(b.data.color_attributes)]; c = b.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', [1.] * len(c.data) * 4); b.data.uv_layers[0].name = 'UVMap'
        bpy.ops.object.select_all(action='DESELECT'); b.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); print('CON BRONCE', o.name, len(o.data.polygons), [m.name for m in o.data.materials])
if nodos.papiro.HOJAS and len(nodos.papiro.HOJAS) > 8: nodos.papiro.guarda_hojas(f'{sal}/hojas.json'); subprocess.run([os.environ.get('PY', 'python3'), os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pinta.py'), sal], check=True)
viste(sal); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/bulevar.blend')
for o in bpy.data.objects: o.data.validate(); o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index = 0
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=fin, export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_image_format='AUTO', export_normals=True, export_tangents=False, export_attributes=False, export_vertex_color='ACTIVE', use_selection=True)
