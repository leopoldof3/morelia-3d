"""Revisión con EEVEE:  blender -b -P ver.py -- <archivo.blend|glb> <salida> <objeto:rumbo:alto de cámara:alto mirado:distancia[:lente[:x mirado:y mirado]],...>   [TAM=900x900]
rumbo 0 = de frente (la cámara al sur de la figura), 90 = desde su izquierda. Varias tomas del mismo archivo salen como <salida>_0.png, _1.png..."""
import bpy, sys, os, math; sys.dont_write_bytecode = True
from mathutils import Vector as V
arch, sal, tomas = sys.argv[sys.argv.index('--') + 1:]
if arch.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=arch)
else: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=arch)
sc = bpy.context.scene; todos = [o for o in bpy.data.objects if o.type == 'MESH']; ba = bpy.data.materials.new('barro'); ba.use_nodes = True; p = ba.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (.16, .13, .11, 1); p.inputs['Metallic'].default_value = .5; p.inputs['Roughness'].default_value = .5
for o in todos:
    if not o.data.materials: o.data.materials.append(ba)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(bpy.utils.system_resource('DATAFILES', path='studiolights/world'), 'forest.exr')); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0])
l = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); l.data.energy = 3.4; l.data.angle = .01; l.data.color = (1, .95, .87); sc.collection.objects.link(l)
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.film_transparent = True; W, H = map(int, os.environ.get('TAM', '900x900').split('x')); sc.render.resolution_x, sc.render.resolution_y = W, H
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .02
for k, q in enumerate(tomas.split(',')):
    n, *r = q.split(':'); az, al, mi, di, le, mx, my = [float(x) for x in r] + [50, 0, 0][len(r) - 4:]; az = math.radians(az)
    for x in todos: x.hide_render = x.name not in n.split('+')
    m = V((mx, my, mi)); cam.data.lens = le; cam.location = V((mx + math.sin(az) * di, my - math.cos(az) * di, al)); cam.rotation_euler = (m - cam.location).to_track_quat('-Z', 'Y').to_euler(); l.rotation_euler = (math.radians(48), 0, cam.rotation_euler.z - math.radians(50)); sc.render.filepath = f'{sal}_{k}.png'; bpy.ops.render.render(write_still=True)
