"""Hojas de revisión: blender -b -P ver.py -- <archivo.glb> <nodo> <salida.png> <vista,...>
Usa los cielos HDR que trae Blender."""
import bpy, sys, math, os
from mathutils import Vector
glb, nodo, sal, *vis = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=glb); sc = bpy.context.scene
for o in bpy.data.objects: o.hide_render = o.name != nodo
VISTAS = {  # posición y mira en ejes del visor (x, y arriba, z), distancia focal, sol
    'general': ((-5.4, 1.7, 3.6), (.25, 1.15, 0), 34), 'prensa': ((-3.9, .75, -3.6), (.1, 1.45, 0), 30), 'sur': ((.6, 1.7, 7.6), (.2, 1.2, 0), 36), 'surorienta': ((5.6, 1.7, 4.6), (.3, 1.2, 0), 36),
    'norte': ((1.6, 1.7, -6.6), (.2, 1.2, 0), 36), 'tameme': ((-3.6, 1.9, -1.6), (-.85, 1.65, -.45), 45), 'cantero': ((-2.6, 2.0, 1.2), (0, 1.75, .45), 42), 'alarife': ((-1.0, 1.9, -3.0), (1.1, 1.75, -.7), 42),
    'fraile': ((-.9, 2.2, -1.2), (1.4, 1.85, .4), 34), 'placa': ((-4.0, 1.7, 0), (-1.9, .2, 0), 34), 'caras1': ((-2.35, 1.75, -.35), (-1.1, 1.95, -.45), 40), 'caras2': ((-1.35, 2.1, .45), (-.1, 2.2, .3), 45), 'caras3': ((-.35, 2.2, -.8), (1.05, 2.32, -.72), 48), 'caras4': ((.1, 2.35, -.15), (1.3, 2.35, .4), 45),
    'lejos': ((-60, 6, 60), (.2, 1.2, 0), 300), 'poste': ((5.2, 3.4, 9.5), (.45, 3.75, 0), 34), 'poste2': ((2.4, 5.0, 3.2), (.55, 6.65, 0), 42), 'poste3': ((-1.9, 7.4, 2.0), (-.02, 6.75, 0), 40)}
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); d = bpy.utils.system_resource('DATAFILES', path='studiolights/world'); e.image = bpy.data.images.load(os.path.join(d, 'forest.exr' if 'forest.exr' in os.listdir(d) else sorted(os.listdir(d))[0]))
t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = 1.0; sc.render.film_transparent = False
l = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); l.data.energy = 3.4; l.data.angle = .01; l.data.color = (1, .95, .87); sc.collection.objects.link(l); l.rotation_euler = (math.radians(48), 0, math.radians(-120 + 180))
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -.002)); g = bpy.data.materials.new('pasto'); g.use_nodes = True; b = g.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.10, .14, .045, 1); b.inputs['Roughness'].default_value = 1; bpy.context.object.data.materials.append(g)
sc.render.engine = 'CYCLES' if os.environ.get('CYCLES') else 'BLENDER_EEVEE'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
sc.eevee.use_raytracing = True; sc.eevee.taa_render_samples = 32; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
W, H = map(int, os.environ.get('TAM', '1000x760').split('x')); sc.render.resolution_x, sc.render.resolution_y = W, H
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .02; cam.data.clip_end = 500
for v in vis:
    p, m, f = VISTAS[v]; b = lambda q: Vector((q[0], -q[2], q[1])); cam.data.lens = f; cam.location = b(p); cam.rotation_euler = (b(m) - b(p)).to_track_quat('-Z', 'Y').to_euler()
    l.rotation_euler = (math.radians(50), 0, cam.rotation_euler.z - math.radians(55)); sc.render.filepath = sal.replace('*', v); bpy.ops.render.render(write_still=True)
