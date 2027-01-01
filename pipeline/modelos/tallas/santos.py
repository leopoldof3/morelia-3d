"""De la figura alta a la de nicho:
  blender -b -P santos.py -- baja <carpeta> <figura> [...]    malla de cerca y de lejos -> <carpeta>/baja_<figura>.blend
  blender -b -P santos.py -- hornea <carpeta>                 atlas común, normales y oclusión -> <carpeta>/santos.glb, donde cada persona mide 1 de alto"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gente import *
que, sal, *cuales = sys.argv[sys.argv.index('--') + 1:]; CERCA, LEJOS, T = 4300, 440, int(os.environ.get('TEX', 2048))


def copia(o, n): c = o.copy(); c.data = o.data.copy(); c.name = c.data.name = n; bpy.context.scene.collection.objects.link(c); return c


def reduce(o, n, peso=None):
    o.data.calc_loop_triangles(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, n / len(o.data.loop_triangles)); m.use_collapse_triangulate = True
    if peso:
        g = o.vertex_groups.new(name='cuida'); [g.add([i], float(w), 'REPLACE') for i, w in enumerate(peso(coords(o.data)))]; m.vertex_group = 'cuida'; m.vertex_group_factor = .7; m.invert_vertex_group = True
    aplica(o); o.vertex_groups.clear(); return o


def poda(o):
    """Quita lo que nadie ve: forros, cuerpo bajo la ropa y lo que da al piso"""
    p = bmesh.new(); bmesh.ops.create_grid(p, x_segments=1, y_segments=1, size=3); me = bpy.data.meshes.new('piso'); p.to_mesh(me); p.free(); me.transform(Matrix.Translation((0, 0, -.004))); ar = bvh(o, me); g = (1 + 5 ** .5) / 2; D = [V((math.sqrt(1 - z * z) * math.cos(2 * math.pi * i / g), math.sqrt(1 - z * z) * math.sin(2 * math.pi * i / g), z)) for i in range(72) for z in [1 - (2 * i + 1) / 72] if z > -.35]
    b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); mal = {f for f in b.faces if not any(d.dot(f.normal) > .02 and ar.ray_cast(f.calc_center_median() + f.normal * .0015, d, 4)[0] is None for d in D)}
    bmesh.ops.delete(b, geom=[f for f in mal if all(e in mal for ed in f.edges for e in ed.link_faces)], context='FACES'); vistos, chicas = set(), []
    for v in b.verts:
        if v in vistos: continue
        pila, isla = [v], [v]; vistos.add(v)
        while pila:
            for e in pila.pop().link_edges:
                for w in e.verts:
                    if w not in vistos: vistos.add(w); pila.append(w); isla.append(w)
        if len(isla) < 60: chicas += isla
    bmesh.ops.delete(b, geom=chicas, context='VERTS'); b.to_mesh(o.data); b.free(); return o


def despliega(o):
    [setattr(p, 'use_smooth', True) for p in o.data.polygons]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(64), island_margin=.003, area_weight=.6); bpy.ops.object.mode_set(mode='OBJECT')


if que == 'baja':
    for n in cuales:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        with bpy.data.libraries.load(f'{sal}/alta_{n}.blend') as (de, a): a.objects = ['alta_' + n]
        alta = a.objects[0]; bpy.context.scene.collection.objects.link(alta); cara, manos = np.array(alta['cara']), np.array(alta['manos']).reshape(-1, 3)
        def cuida(co):
            w = .55 * np.clip(1.45 - np.linalg.norm(co - cara, axis=1) / .13, 0, 1)
            for m in manos: w = np.maximum(w, .42 * np.clip(1.5 - np.linalg.norm(co - m, axis=1) / .065, 0, 1))
            return w
        a = poda(reduce(copia(alta, n), 60000)); b = copia(a, n + '_lejos'); reduce(a, CERCA, cuida)
        m = b.modifiers.new('g', 'SOLIDIFY'); m.thickness = .02; m = b.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .014; aplica(b); poda(b); reduce(b, LEJOS, lambda co: .5 * np.clip(1.8 - np.linalg.norm(co - cara - np.array((0, .06, .03)), axis=1) / .14, 0, 1))
        for o in (a, b): o.data.materials.clear(); despliega(o); print('BAJA', o.name, len(o.data.polygons), len(o.data.vertices), flush=True)
        bpy.data.libraries.write(f'{sal}/baja_{n}.blend', {a, b}, compress=True)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; altas, lig = {}, []
    for n in SANTOS:
        with bpy.data.libraries.load(f'{sal}/alta_{n}.blend') as (de, a): a.objects = ['alta_' + n]
        altas[n] = a.objects[0]
        with bpy.data.libraries.load(f'{sal}/baja_{n}.blend') as (de, a): a.objects = [n, n + '_lejos']
        lig += a.objects
    for o in [*altas.values(), *lig]: sc.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in lig]; bpy.context.view_layer.objects.active = lig[0]
    for o in lig:      # misma densidad en todas; la lejana, menos
        u = o.data.uv_layers[0].data; q = np.empty(len(u) * 2); u.foreach_get('uv', q); t = q.reshape(-1, 3, 2); d1, d2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; U = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2; u.foreach_set('uv', q * math.sqrt(sum(p.area for p in o.data.polygons) / U) * (.36 if 'lejos' in o.name else 1) * .2)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0014, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .30; mb = bpy.data.materials.new('santos'); mb.use_nodes = True; tr = mb.node_tree; tx = tr.nodes.new('ShaderNodeTexImage'); tr.nodes.active = tx; im = {}
    for tipo, mu in (('NORMAL', 4), ('AO', 28)):
        x = bpy.data.images.new(tipo, T, T, float_buffer=True, is_data=True); x.generated_color = (.5, .5, 1, 1) if tipo == 'NORMAL' else (1, 1, 1, 1); im[tipo] = x; tx.image = x; sc.cycles.samples = mu
        for o in lig:
            al = altas[o.name.split('_')[0]]; o.data.materials.clear(); o.data.materials.append(mb); k = .014 if 'lejos' not in o.name else .05
            for z in [*altas.values(), *lig]: z.hide_render = z not in (o, al)
            bpy.ops.object.select_all(action='DESELECT'); al.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type=tipo, use_selected_to_active=True, cage_extrusion=k, max_ray_distance=k * 3, margin=5, margin_type='EXTEND', use_clear=False, normal_space='TANGENT')
        print('HORNO', tipo, flush=True)
    ao = np.array(im['AO'].pixels[:], np.float32).reshape(T, T, 4)[..., 0]; no = np.array(im['NORMAL'].pixels[:], np.float32).reshape(T, T, 4)[..., :3]; img = {}
    for n, x in (('orm', np.stack([ao, np.full_like(ao, .93), ao * 0], -1)), ('normal', no)):
        i = bpy.data.images.new('s_' + n, T, T, is_data=True); i.pixels.foreach_set(np.concatenate([np.clip(x, 0, 1), np.ones((T, T, 1))], -1).astype(np.float32).ravel()); i.filepath_raw = f'{sal}/santos_{n}.png'; i.file_format = 'PNG'; i.save(); img[n] = bpy.data.images.load(f'{sal}/santos_{n}.png'); img[n].colorspace_settings.name = 'Non-Color'
    grupo = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); grupo.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); grupo.nodes.new('NodeGroupInput'); L = tr.links.new; b = tr.nodes['Principled BSDF']; tr.nodes.remove(tx)
    def nodo(k): x = tr.nodes.new('ShaderNodeTexImage'); x.image = img[k]; return x.outputs[0]
    s = tr.nodes.new('ShaderNodeSeparateColor'); L(nodo('orm'), s.inputs[0]); L(s.outputs[1], b.inputs['Roughness']); L(s.outputs[2], b.inputs['Metallic']); g = tr.nodes.new('ShaderNodeGroup'); g.node_tree = grupo; L(s.outputs[0], g.inputs[0]); nm = tr.nodes.new('ShaderNodeNormalMap'); L(nodo('normal'), nm.inputs['Color']); L(nm.outputs[0], b.inputs['Normal'])
    [bpy.data.objects.remove(o) for o in altas.values()]
    for o in lig: o.hide_render = False; o.data.transform(Matrix.Scale(1 / 1.70, 4)); [o.data.attributes.remove(a) for a in list(o.data.color_attributes)]
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in lig]
    bpy.ops.export_scene.gltf(filepath=f'{sal}/santos.glb', export_format='GLB', export_yup=True, export_animations=False, export_image_format='AUTO', export_normals=True, export_tangents=False, export_attributes=False, export_vertex_color='NONE', use_selection=True); print('GLB', [(o.name, len(o.data.polygons)) for o in lig])
