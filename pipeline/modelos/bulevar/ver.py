"""Hojas de revisión con EEVEE:  blender -b -P ver.py -- <archivo.blend|glb> <salida.png> <nodo:rumbo:alto:zoom,...>  [TAM=ancho x alto]
rumbo 0 = de frente (desde +Z del visor), 90 = desde +X. Pone una silueta de 1.70 m al lado para la escala."""
import bpy, sys, os, math; sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector as V
arch, sal, tomas = sys.argv[sys.argv.index('--') + 1:]
if arch.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=arch)
else: bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=arch)
sc = bpy.context.scene; nodos = [o for o in bpy.data.objects if o.type == 'MESH']; ba = bpy.data.materials.new('barro'); ba.diffuse_color = (.2, .1, .1, 1); ba.use_nodes = True; ba.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.22, .15, .11, 1)
for o in nodos:
    if not o.data.materials: o.data.materials.append(ba)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); d = bpy.utils.system_resource('DATAFILES', path='studiolights/world'); e.image = bpy.data.images.load(os.path.join(d, 'forest.exr')); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0])
l = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); l.data.energy = 3.2; l.data.angle = .01; l.data.color = (1, .95, .87); sc.collection.objects.link(l)
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -.004)); g = bpy.data.materials.new('suelo'); g.use_nodes = True; b = g.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.20, .18, .16, 1); b.inputs['Roughness'].default_value = 1; bpy.context.object.data.materials.append(g)
bpy.ops.mesh.primitive_cylinder_add(radius=.2, depth=1.45, location=(0, 0, .725)); c = bpy.context.object; bpy.ops.mesh.primitive_uv_sphere_add(radius=.125, location=(0, 0, 1.575)); s = bpy.context.object; s.parent = c; s.matrix_parent_inverse = c.matrix_world.inverted(); m = bpy.data.materials.new('per'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.05, .12, .3, 1); c.data.materials.append(m); s.data.materials.append(m)
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.use_raytracing = True; sc.eevee.taa_render_samples = 24; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
W, H = map(int, os.environ.get('TAM', '900x700').split('x')); sc.render.resolution_x, sc.render.resolution_y = W, H
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 40
for k, q in enumerate(tomas.split(',')):
    n, az, al, zo = (q.split(':') + ['0', '1.7', '1'])[:4] if q.count(':') == 3 else (q.split(':') + ['25', '1.7', '1'])[:4]; az, al, zo = math.radians(float(az)), float(al), float(zo); o = bpy.data.objects[n]
    for x in nodos: x.hide_render = x != o
    bb = [o.matrix_world @ V(x) for x in o.bound_box]; a, z = V([min(p[i] for p in bb) for i in range(3)]), V([max(p[i] for p in bb) for i in range(3)]); ce = (a + z) / 2; r = (z - a).length / 2
    if zo > 1.6: ce.z = a.z + (z.z - a.z) * float(os.environ.get('MIRA', .5))
    D = V((math.sin(az), -math.cos(az), 0)); lado = V((math.cos(az), math.sin(az), 0)); dist = r / math.tan(math.atan(18 * min(1, H / W) / 40)) * 1.05 / zo; cam.location = ce + D * dist; cam.location.z = al if al > 0 else ce.z; cam.rotation_euler = (ce - cam.location).to_track_quat('-Z', 'Y').to_euler()
    ancho = max(abs((p - ce).dot(lado)) for p in bb); c.location = ce + lado * (ancho + .45); c.location.z = .725; c.hide_render = s.hide_render = zo > 1.6 or r < .2
    l.rotation_euler = (math.radians(46), 0, cam.rotation_euler.z - math.radians(50)); sc.render.filepath = f'{sal}_{k}.png'; bpy.ops.render.render(write_still=True)
