"""Etapa 6: blender -b -P exporta.py -- <carpeta> <constructores.glb>"""
import sys, os, json
import bpy
from mathutils import Matrix
sal, fin = sys.argv[-2:]
bpy.ops.wm.open_mainfile(filepath=f'{sal}/atlas.blend')
FACTOR = json.load(open(f'{sal}/factor.json'))
ao = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); ao.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); ao.nodes.new('NodeGroupInput')
for n in ('bronce', 'cantera', 'placa'):
    m = bpy.data.materials[n]; m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links.new

    def im(k, dato):
        x = t.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(f'{sal}/{n}_{k}.png'); x.image.name = f'{n}_{k}'
        if dato: x.image.colorspace_settings.name = 'Non-Color'
        return x
    mz = t.nodes.new('ShaderNodeMix'); mz.data_type = 'RGBA'; mz.blend_type = 'MULTIPLY'; mz.inputs[0].default_value = 1; L(im('color', 0).outputs[0], mz.inputs[6]); mz.inputs[7].default_value = (*FACTOR[n], 1); L(mz.outputs[2], b.inputs['Base Color']); o = im('orm', 1); s = t.nodes.new('ShaderNodeSeparateColor'); L(o.outputs[0], s.inputs[0]); L(s.outputs[1], b.inputs['Roughness']); L(s.outputs[2], b.inputs['Metallic'])
    g = t.nodes.new('ShaderNodeGroup'); g.node_tree = ao; L(s.outputs[0], g.inputs[0]); nm = t.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = FACTOR['escala']; L(im('normal', 1).outputs[0], nm.inputs['Color']); L(nm.outputs[0], b.inputs['Normal']); m.use_backface_culling = False
for pre, nombre in (('baja_', 'monumento'), ('lejos_', 'monumento_lejos')):
    obs = [o for o in bpy.data.objects if o.name.startswith(pre) and o.name[len(pre):] not in os.environ.get('SIN', '').split(',')]   # SIN: figuras que no se exportan; construye.sh quita las dos derribadas en 2022
    for o in obs:
        bpy.context.view_layer.objects.active = o; print('VALIDA', o.name, o.data.validate(verbose=False))
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        for a in list(o.data.attributes):
            if a.name in ('carta', 'tinte'): o.data.attributes.remove(a)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = nombre; o.data.name = nombre
    o.matrix_world = Matrix(); [o.data.attributes.remove(a) for a in list(o.data.color_attributes)]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=fin, export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_image_format='AUTO', export_normals=True, export_tangents=False, export_attributes=False, export_vertex_color='NONE', use_selection=True)
bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/final.blend', compress=True)
