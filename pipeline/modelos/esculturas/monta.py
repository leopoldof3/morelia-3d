"""Junta piedra y bronce y escribe el GLB sin comprimir:  blender -b -P monta.py -- <carpeta> <salida.glb>   (SOLO=estatua,... arma unas cuantas)"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cantera import *
import cantera
from estatuas import ESTATUAS, SUELTAS, VOLTEA
sys.path.append(os.path.join(AQUI, '..', 'bulevar')); from exporta import viste
sal, fin = sys.argv[-2:]; bpy.ops.wm.read_factory_settings(use_empty=True); solo = os.environ.get('SOLO')


def voltea(me, z0, g):
    """Gira la cabeza desde el cuello sobre su propio eje"""
    c = [v.co for v in me.vertices if v.co.z > z0 + .06 and abs(v.co.x) < .09]; ex, ey = sum(p.x for p in c) / len(c), sum(p.y for p in c) / len(c)
    for v in me.vertices:
        if abs(v.co.x) > .125 or v.co.z < z0 - .02 or v.co.z > z0 + .34: continue
        a = math.radians(g) * paso(z0 - .02, z0 + .09, v.co.z); x, y = v.co.x - ex, v.co.y - ey; v.co.x, v.co.y = ex + x * math.cos(a) - y * math.sin(a), ey + x * math.sin(a) + y * math.cos(a)


def bronce(que, L, solo=None):
    P = {n: p for n, p in ESTATUAS[que]['piezas'].items() if solo in (None, n)}; pre = 'lejos_' if L else 'baja_'; out = []; mat = bpy.data.materials.get('bronce_' + que) or bpy.data.materials.new('bronce_' + que)
    with bpy.data.libraries.load(f'{sal}/atlas_{que}.blend') as (de, a): a.objects = [pre + n for n in P]
    for n, o in zip(P, a.objects):
        z0, gs = VOLTEA.get(n, (0, ()))
        for i, T in enumerate(P[n][4]):
            me = o.data.copy()
            if i < len(gs) and gs[i]: voltea(me, z0, gs[i])
            me.transform(T); me.materials.clear(); me.materials.append(mat); [me.attributes.remove(x) for x in list(me.attributes) if x.name in ('carta', 'tinte', 'datos')]; [me.color_attributes.remove(x) for x in list(me.color_attributes)]; k = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); k.data.foreach_set('color', [1.] * len(k.data) * 4); me.uv_layers[0].name = 'UVMap'; c = bpy.data.objects.new(f'{n}_{i}', me); bpy.context.scene.collection.objects.link(c); out.append(c)
    return out


def metal(que):
    """Material de la estatua: el tono viaja en el factor y el relieve en su escala (patina.py)"""
    m = bpy.data.materials['bronce_' + que]; F = json.load(open(f'{sal}/factor_{que}.json')); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; li = t.links.new; ao = bpy.data.node_groups['glTF Material Output']
    def im(k, dato=True):
        x = t.nodes.new('ShaderNodeTexImage'); x.image = bpy.data.images.load(f'{sal}/bronce_{que}_{k}.png'); x.image.name = f'bronce_{que}_{k}'
        if dato: x.image.colorspace_settings.name = 'Non-Color'
        return x
    z = t.nodes.new('ShaderNodeMix'); z.data_type = 'RGBA'; z.blend_type = 'MULTIPLY'; z.inputs[0].default_value = 1; li(im('color', False).outputs[0], z.inputs[6]); z.inputs[7].default_value = (*F['factor'], 1); li(z.outputs[2], b.inputs['Base Color'])
    s = t.nodes.new('ShaderNodeSeparateColor'); li(im('orm').outputs[0], s.inputs[0]); li(s.outputs[1], b.inputs['Roughness']); li(s.outputs[2], b.inputs['Metallic']); g = t.nodes.new('ShaderNodeGroup'); g.node_tree = ao; li(s.outputs[0], g.inputs[0]); n = t.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = F['escala']; li(im('normal').outputs[0], n.inputs['Color']); li(n.outputs[0], b.inputs['Normal']); m.use_backface_culling = False


hechas = [q for q in ESTATUAS if not solo or q in solo.split(',')]
nodos = [(n, q, n if ESTATUAS[q].get('suelta') else None) for q in hechas for n in (ESTATUAS[q]['piezas'] if ESTATUAS[q].get('suelta') else [q])] + [(n, None, None) for n in SUELTAS if not solo or n in solo.split(',')]
for q, lote, pieza in nodos:
    for L in (False, True):
        obs = bronce(lote, L, pieza) if lote else []; f = getattr(cantera, q, None)
        if f: N = Nodo(q, L); f(N); obs.insert(0, N.cierra(ao=.5, dist=1., angulo=40, rayos=12 if L else 24, une=1e-5, poda=not L))
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = q + ('_lejos' if L else ''); o.data.validate(); o.data.calc_loop_triangles(); print('NODO', o.name, len(o.data.loop_triangles), 'triángulos', [m.name for m in o.data.materials], flush=True)
viste(sal); [metal(q) for q in hechas]; bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/monta.blend')
for o in bpy.data.objects: o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index = 0
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=fin, export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_image_format='AUTO', export_normals=True, export_tangents=False, export_attributes=False, export_vertex_color='ACTIVE', use_selection=True)
