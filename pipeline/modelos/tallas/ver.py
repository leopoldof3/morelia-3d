"""Hoja de revisión: blender -b -P ver.py -- <salida.png> <archivo.blend:objeto> [...]"""
import bpy, sys, math
import numpy as np
from mathutils import Vector as V
sal, *obs = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; x = 0
m = bpy.data.materials.new('p'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.55, .45, .38, 1); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9
for q in obs:
    f, n = q.split(':')
    with bpy.data.libraries.load(f) as (de, a): a.objects = [n]
    for g in (0, 40):
        o = a.objects[0].copy(); sc.collection.objects.link(o); o.location.x = x; o.rotation_euler.z = math.radians(g); x += .95
        if not g: o.data.materials.clear(); o.data.materials.append(m)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 4; l.rotation_euler = (math.radians(50), 0, math.radians(-40)); sc.collection.objects.link(l)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(x, 2.1); cam.location = (x / 2 - .47, -20, 1.0); cam.rotation_euler = (math.radians(90), 0, 0)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = True; W = 460 * 2 * len(obs); sc.render.resolution_x = W; sc.render.resolution_y = int(W * 2.1 / max(x, 2.1)); sc.render.filepath = sal; bpy.ops.render.render(write_still=True)
