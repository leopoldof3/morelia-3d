"""Retrata cada especie desde 8 × 8 direcciones del cielo (hemisferio en octaedro) en una sola imagen, para dibujarla de lejos con un cuadro.
blender -b -P hornea.py -- TRABAJO especie   →  TRABAJO/lejos_<especie>_{luz,nor}.png"""
import bpy, sys
import numpy as np
from mathutils import Matrix
T, ESPECIE = sys.argv[sys.argv.index('--') + 1:]; LADO, PX = 8, 4096
CAPAS = ['fresno', 'laurel', 'ralo', 'flor', 'cipres', 'palma', 'tupido', 'corteza']
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; d = np.load(f'{T}/arboles.npz'); p, n, uv, c, tri = (d[f'{ESPECIE}/{k}0'] for k in ('p', 'n', 'uv', 'c', 'i')); cy, R = d[f'{ESPECIE}/esfera']
m = bpy.data.meshes.new('a'); m.from_pydata(((p - [0, cy, 0]) / R).tolist(), [], tri.tolist())
m.uv_layers.new(name='uv').data.foreach_set('uv', uv[tri.ravel()].ravel()); m.attributes.new('suave', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', n.ravel()); m.attributes.new('hoja', 'FLOAT', 'POINT').data.foreach_set('value', c[:, 1].copy()); m.attributes.new('luz', 'FLOAT', 'POINT').data.foreach_set('value', np.sqrt(c[:, 0]))
capa = np.round(c[tri[:, 0], 2] * 255).astype(int); usa = sorted(set(capa.tolist()))
def acabado(k, pase):
    x = bpy.data.materials.new(f'{k}{pase}'); x.use_nodes = True; a, l = x.node_tree.nodes, x.node_tree.links; a.clear()
    sal, e, mezcla, hueco, foto = (a.new('ShaderNode' + s) for s in ('OutputMaterial', 'Emission', 'MixShader', 'BsdfTransparent', 'TexImage')); foto.image = bpy.data.images.load(f'{T}/capa_{CAPAS[k]}.png', check_existing=True); foto.image.colorspace_settings.name = 'Non-Color'; foto.image.alpha_mode = 'CHANNEL_PACKED'
    l.new(foto.outputs['Alpha'], mezcla.inputs[0]); l.new(hueco.outputs[0], mezcla.inputs[1]); l.new(e.outputs[0], mezcla.inputs[2]); l.new(mezcla.outputs[0], sal.inputs[0])
    if CAPAS[k] in ('corteza', 'tupido'): l.remove(mezcla.inputs[0].links[0]); mezcla.inputs[0].default_value = 1
    else:
        # La tarjeta vista de canto se borra, como en el visor
        g, u, b, w, x2 = a.new('ShaderNodeNewGeometry'), a.new('ShaderNodeVectorMath'), a.new('ShaderNodeMath'), a.new('ShaderNodeMapRange'), a.new('ShaderNodeMath'); u.operation, b.operation, x2.operation = 'DOT_PRODUCT', 'ABSOLUTE', 'MULTIPLY'; w.interpolation_type = 'SMOOTHSTEP'; w.inputs[1].default_value, w.inputs[2].default_value = .08, .36
        l.new(g.outputs['True Normal'], u.inputs[0]); l.new(g.outputs['Incoming'], u.inputs[1]); l.new(u.outputs['Value'], b.inputs[0]); l.new(b.outputs[0], w.inputs[0]); l.new(w.outputs[0], x2.inputs[0]); l.new(foto.outputs['Alpha'], x2.inputs[1]); l.new(x2.outputs[0], mezcla.inputs[0])
    q = a.new('ShaderNodeAttribute'); q.attribute_name = 'luz' if pase == 'luz' else 'suave'
    if pase == 'luz':
        s = a.new('ShaderNodeSeparateColor'); v = a.new('ShaderNodeMath'); v.operation = 'MULTIPLY'; l.new(foto.outputs[0], s.inputs[0]); l.new(s.outputs[0], v.inputs[0]); l.new(q.outputs['Fac'], v.inputs[1])
        # La corteza va sin azul: así el visor la distingue de la hoja
        j, z, b = a.new('ShaderNodeCombineColor'), a.new('ShaderNodeAttribute'), a.new('ShaderNodeMath'); z.attribute_name = 'hoja'; b.operation = 'MULTIPLY'; l.new(v.outputs[0], b.inputs[0]); l.new(z.outputs['Fac'], b.inputs[1]); l.new(v.outputs[0], j.inputs[0]); l.new(v.outputs[0], j.inputs[1]); l.new(b.outputs[0], j.inputs[2]); l.new(j.outputs[0], e.inputs[0])
    else:
        g = a.new('ShaderNodeVectorTransform'); g.vector_type = 'VECTOR'; g.convert_from, g.convert_to = 'OBJECT', 'WORLD'; u = a.new('ShaderNodeVectorMath'); u.operation = 'NORMALIZE'; v = a.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = v.inputs[2].default_value = (.5, .5, .5)
        l.new(q.outputs['Vector'], g.inputs[0]); l.new(g.outputs[0], u.inputs[0]); l.new(u.outputs[0], v.inputs[0]); l.new(v.outputs[0], e.inputs[0])
    return x
for k in usa: m.materials.append(None)
m.polygons.foreach_set('material_index', [usa.index(k) for k in capa])
for j in range(LADO):
    for i in range(LADO):
        # La misma cuenta que hace el sombreador en web/src/arboles.ts
        a, b = i / (LADO - 1) * 2 - 1, j / (LADO - 1) * 2 - 1; x, z = (a + b) / 2, (a - b) / 2; v = np.array([x, 1 - abs(x) - abs(z), z]); v /= np.linalg.norm(v); r = np.cross([0, 1, 0], v); r /= np.linalg.norm(r); u = np.cross(v, r)
        o = bpy.data.objects.new('a', m); S.collection.objects.link(o); o.matrix_world = Matrix.Translation((i * 2 + 1 - LADO, j * 2 + 1 - LADO, 0)) @ Matrix((r, u, v)).to_4x4()
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2 * LADO; C = bpy.data.objects.new('c', cam); C.location = (0, 0, 6); S.collection.objects.link(C); S.camera = C
S.render.engine = 'CYCLES'; S.cycles.samples = 4; S.cycles.use_denoising = False; S.cycles.transparent_max_bounces = 40; S.cycles.max_bounces = 0; S.cycles.pixel_filter_type = 'BOX'; S.render.threads_mode = 'FIXED'; S.render.threads = 4
S.render.resolution_x = S.render.resolution_y = PX; S.render.film_transparent = True; S.view_settings.view_transform = 'Raw'; f = S.render.image_settings; f.file_format = 'PNG'; f.color_mode = 'RGBA'
for pase in ('luz', 'nor'):
    for i, k in enumerate(usa): m.materials[i] = acabado(k, pase)
    S.render.filepath = f'{T}/lejos_{ESPECIE}_{pase}.png'; bpy.ops.render.render(write_still=True)
