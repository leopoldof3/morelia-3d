"""Materiales y salida."""
import bpy, os
RELIEVE = {'piedra': 1., 'concreto': 1., 'espejo': 1., 'taller': 1., 'bronce': 1.}


def viste(sal):
    """Conecta las texturas de la carpeta de trabajo; el color por vértice multiplica al de la textura (así lo hace también three.js)"""
    ao = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not ao.interface.items_tree: ao.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); ao.nodes.new('NodeGroupInput')
    for m in bpy.data.materials:
        n = m.name; m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; li = t.links.new
        if not os.path.exists(f'{sal}/{n}_color.png'): continue

        def im(k, dato=True):
            x = t.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(f'{sal}/{n}_{k}.png', check_existing=True); x.image.name = f'{n}_{k}'
            if dato: x.image.colorspace_settings.name = 'Non-Color'
            return x
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; mz = t.nodes.new('ShaderNodeMix'); mz.data_type = 'RGBA'; mz.blend_type = 'MULTIPLY'; mz.inputs[0].default_value = 1; li(im('color', False).outputs[0], mz.inputs[6]); li(a.outputs[0], mz.inputs[7]); li(mz.outputs[2], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = .42; m.use_backface_culling = False
        if os.path.exists(f'{sal}/{n}_orm.png'):
            s = t.nodes.new('ShaderNodeSeparateColor'); li(im('orm').outputs[0], s.inputs[0]); li(s.outputs[1], b.inputs['Roughness']); li(s.outputs[2], b.inputs['Metallic']); g = t.nodes.new('ShaderNodeGroup'); g.node_tree = ao; li(s.outputs[0], g.inputs[0])
        if os.path.exists(f'{sal}/{n}_normal.png'): nm = t.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = RELIEVE.get(n, 1); li(im('normal').outputs[0], nm.inputs['Color']); li(nm.outputs[0], b.inputs['Normal'])
