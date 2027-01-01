"""Hoja de revisión: blender -b -P retrato.py -- <archivo.blend> <salida.png> [frente,lado,atras,cara,tres] — la malla alta con su color"""
import bpy, sys, math, os
from mathutils import Vector as V
sys.dont_write_bytecode = True


def retrata(sal, vistas, alto=1.7, tam=(520, 1000), luz=1.):
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .63, .75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); l.data.energy = 3.2; l.data.angle = .03; l.data.color = (1, .95, .87); sc.collection.objects.link(l)
    bpy.ops.mesh.primitive_plane_add(size=30); g = bpy.data.materials.new('piso'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.35, .33, .31, 1); bpy.context.object.data.materials.append(g)
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.view_settings.view_transform = 'AgX'; c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c
    k = alto / 1.7; P = {'frente': ((0, -4.2, 1.1), .87, 62), 'lado': ((-4.2, -.3, 1.1), .87, 62), 'atras': ((.5, 4.2, 1.2), .87, 62), 'tres': ((2.5, -3.3, 1.3), .87, 62), 'cara': ((.45, -1.15, 1.66), 1.55, 92), 'perfil': ((-1.25, -.1, 1.62), 1.55, 92), 'mano': ((1.1, -1.1, 1.0), .85, 70), 'pies': ((.9, -1.5, .5), .10, 70), 'caraf': ((0, -1.25, 1.6), 1.54, 110)}
    out = []
    for v in vistas:
        p, z, f = P[v]; x = 0 if v != 'mano' else .3; c.location = V(p) * k; c.data.lens = f; c.data.sensor_fit = 'VERTICAL'; c.data.sensor_height = 36; c.rotation_euler = (V((x * k, 0, z * k)) - c.location).to_track_quat('-Z', 'Y').to_euler(); l.rotation_euler = (math.radians(48), 0, c.rotation_euler.z - math.radians(50))
        sc.render.resolution_x, sc.render.resolution_y = (tam if v not in ('cara', 'perfil', 'mano', 'pies', 'caraf') else (tam[1] * 7 // 10, tam[1])); sc.render.filepath = f'{sal}_{v}.png'; bpy.ops.render.render(write_still=True); out.append(sc.render.filepath)
    import numpy as np; ims = []
    for a in out:
        i = bpy.data.images.load(a); x = np.empty(len(i.pixels), np.float32); i.pixels.foreach_get(x); ims.append(x.reshape(i.size[1], i.size[0], 4)); os.remove(a)
    x = np.concatenate(ims, 1); i = bpy.data.images.new('h', x.shape[1], x.shape[0]); i.pixels.foreach_set(x.ravel()); i.filepath_raw = sal; i.file_format = 'PNG'; i.save()


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.open_mainfile(filepath=a[0]); retrata(a[1], a[2].split(','), bpy.context.scene.get('alto', 1.7))
