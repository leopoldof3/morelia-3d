"""Atlas y horneado de una estatua:  blender -b -P horno.py -- <estatua> <carpeta>   (TEX = lado del atlas)
Toma baja_<pieza>.blend y altap_<pieza>.blend; deja atlas_<estatua>.blend y horno_<estatua>.npz (normales, oclusión, curvatura y altura)."""
import sys, os, math, time; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
from estatuas import ESTATUAS, mover
que, sal = sys.argv[-2:]; T = int(os.environ.get('TEX', 2048)); t0 = time.time(); P = {n: ((*p[:4], [mover(6 * i) @ m for m in p[4]]) if ESTATUAS[que].get('suelta') else p) for i, (n, p) in enumerate(ESTATUAS[que]['piezas'].items())}      # las sueltas se hornean lejos una de otra, para no hacerse sombra
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; lig = []; altas = {}; copias = []


def trae(arch, ns):
    with bpy.data.libraries.load(arch) as (de, a): a.objects = ns
    [sc.collection.objects.link(o) for o in a.objects]; return a.objects


def islas(bm, uv):
    vistos = set(); bm.faces.ensure_lookup_table()
    for f in bm.faces:
        if f.index in vistos: continue
        pila = [f]; vistos.add(f.index); isla = []
        while pila:
            g = pila.pop(); isla.append(g)
            for l in g.loops:
                for k in l.edge.link_loops:
                    if k.face.index in vistos: continue
                    a, b, c, d = l, l.link_loop_next, k, k.link_loop_next
                    if k.vert != l.vert: c, d = d, c
                    if (a[uv].uv - c[uv].uv).length < 1e-5 and (b[uv].uv - d[uv].uv).length < 1e-5: vistos.add(k.face.index); pila.append(k.face)
        yield isla


for n, (_, _, _, peso, mats) in P.items():
    b, l = trae(f'{sal}/baja_{n}.blend', ['baja_' + n, 'lejos_' + n]); h, = trae(f'{sal}/altap_{n}.blend', ['alta_' + n]); altas[n] = h
    foco = [(mats[0] @ V(b['cara']), .26, 1.7)] + [(mats[0] @ V(b['manos'][i:i + 3]), .14, 1.3) for i in (0, 3)]; h.data.transform(mats[0]); h.data.update()
    for m in mats[1:]: o = h.copy(); sc.collection.objects.link(o); o.matrix_world = m @ mats[0].inverted(); copias.append(o)      # las repetidas solo dan sombra
    for o in (b, l):
        o.data.transform(mats[0]); o.data.update(); bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.active; A = U = 0
        for f in bm.faces: q = [x[uv].uv for x in f.loops]; U += abs((q[1] - q[0]).cross(q[2] - q[0])) / 2; A += f.calc_area()
        k0 = math.sqrt(A / U) * .1 * peso * (1 if o is b else .42)
        for isla in islas(bm, uv):
            c = sum((f.calc_center_median() for f in isla), V()) / len(isla); k = max([k0] + [k0 * z for p, r, z in foco if o is b and (c - p).length < r])
            for f in isla:
                for x in f.loops: x[uv].uv = x[uv].uv * k
        bm.to_mesh(o.data); bm.free(); o['pieza'] = n; lig.append(o)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in lig]; bpy.context.view_layer.objects.active = lig[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=.0015, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); UV = {}; u = 0
for o in lig:
    q = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', q); q = q.reshape(-1, 3, 2); UV['uv_' + o.name] = q; d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; u += np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2
print('OCUPACION', round(u, 3), flush=True)
# curvatura a dos escalas por difusión en la malla alta
m = bpy.data.materials.new('hd'); m.use_nodes = True; N = m.node_tree; N.nodes.clear(); a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'datos'; e = N.nodes.new('ShaderNodeEmission'); s = N.nodes.new('ShaderNodeOutputMaterial'); N.links.new(a.outputs['Color'], e.inputs[0]); N.links.new(e.outputs[0], s.inputs[0]); zmax = max(max(v.co.z for v in o.data.vertices) for o in lig); zmin = min(min(v.co.z for v in o.data.vertices) for o in lig)
for h in altas.values():
    me = h.data; n = len(me.vertices); E_ = np.empty(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E_); E_ = E_.reshape(-1, 2); co = coords(me); no = np.empty(n * 3); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); gr = np.bincount(E_.ravel(), minlength=n)[:, None].clip(1)
    def difunde(x, k):
        for _ in range(k): x = x * .4 + np.stack([np.bincount(E_[:, 0], x[E_[:, 1], j], n) + np.bincount(E_[:, 1], x[E_[:, 0], j], n) for j in range(x.shape[1])], 1) / gr * .6
        return x
    c1 = ((co - difunde(co, 6)) * no).sum(1); c2 = ((co - difunde(co, 40)) * no).sum(1); cur = difunde(np.clip(.5 + c1 / .0032 * .5 + c2 / .013 * .35, 0, 1)[:, None], 1)[:, 0]
    [me.attributes.remove(x) for x in [me.attributes.get('datos')] if x]; at = me.attributes.new('datos', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', np.stack([cur, np.clip(no[:, 2] * .5 + .5, 0, 1), np.clip((co[:, 2] - zmin) / (zmax - zmin), 0, 1), np.ones(n)], 1).astype(np.float32).ravel()); me.materials.clear(); me.materials.append(m)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 1.2; mb = bpy.data.materials.new('destino'); mb.use_nodes = True; tx = mb.node_tree.nodes.new('ShaderNodeTexImage'); mb.node_tree.nodes.active = tx; out = {}
for tipo, mu in (('NORMAL', 4), ('AO', 32), ('EMIT', 4)):
    im = bpy.data.images.new(tipo, T, T, alpha=True, float_buffer=True, is_data=True); im.generated_color = (0, 0, 0, 0); tx.image = im; sc.cycles.samples = mu
    for o in lig:
        n = o['pieza']; o.data.materials.clear(); o.data.materials.append(mb); esc = P[n][4][0].to_scale().x; cerca = o.name[0] == 'b'; k = (.030 if cerca else .07) * esc
        for z in lig: z.hide_render = z is not o
        bpy.ops.object.select_all(action='DESELECT'); altas[n].select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type=tipo, use_selected_to_active=True, cage_extrusion=k, max_ray_distance=k * 2.6, margin=5, margin_type='EXTEND', use_clear=False, normal_space='TANGENT')
    x = np.empty(T * T * 4, np.float32); im.pixels.foreach_get(x); out[tipo] = x.reshape(T, T, 4)[::-1].astype(np.float16); print(tipo, round(time.time() - t0, 1), flush=True)
np.savez(f'{sal}/horno_{que}.npz', **out, **UV)
for o in [*altas.values(), *copias]: bpy.data.objects.remove(o)
for o in lig:      # vuelven a su espacio: monta.py las coloca
    o.data.transform(P[o['pieza']][4][0].inverted()); o.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/atlas_{que}.blend', compress=True); print('HORNO', que, round(time.time() - t0, 1))
