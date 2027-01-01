"""Las dos piezas de bronce, a partir del cuerpo CC0 de ../constructores:
  blender -b -P figura.py -- <sentada|hombre> <carpeta>      malla alta, malla ligera y malla lejana
  blender -b -P figura.py -- hornea <carpeta>                 atlas común, normales y oclusión -> bronce_*.png y bronce.blend"""
import sys, os, math; sys.dont_write_bytecode = True
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'constructores')]
import bpy, bmesh
import numpy as np
from mathutils import Vector as V, Matrix as M, noise
from cuerpo import *
from ropa import *
from figuras import rasgos
que, sal = sys.argv[-2:]


def une(obs, voxel, alisa=2):
    for o in obs: o.data.materials.clear(); o.hide_viewport = False
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); a = bpy.context.object
    m = a.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; aplica(a); suaviza(a, alisa, .4); return a


def remalla(o, v, n=4): m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = v; aplica(o); suaviza(o, n, .5); return o


def casco(pts, nombre='casco'):
    b = bmesh.new(); [b.verts.new(p) for p in pts]; bmesh.ops.convex_hull(b, input=b.verts[:]); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); me = bpy.data.meshes.new(nombre); b.to_mesh(me); b.free(); return malla_ob(nombre, me)


def peina(p, alto, surco, Mc):
    """Pelo: crece desde la orilla y lleva surcos de la frente a la nuca"""
    from mathutils.kdtree import KDTree
    L = [x for l in bordes(p) for x in l]; kd = KDTree(len(L)); [kd.insert(x, i) for i, x in enumerate(L)]; kd.balance(); I = Mc.inverted()
    def f(q):
        r = I @ q; g = math.atan2(r.x, r.z - 1.60) * .085; k = min(1, kd.find(q)[2] / .022); w = noise.noise(V((g * 70 + 1.2 * noise.noise(r * 14), r.y * 9, r.z * 5))); return .0012 + (alto * (1 + .25 * noise.noise(r * 11)) + surco * (1 - 2.2 * abs(w))) * k ** .6
    infla(p, f)


def piel_barro(a, k=1.):
    """Huella de modelado"""
    b = bmesh.new(); b.from_mesh(a.data); b.normal_update(); cara = V(a.get('cara', (0, 0, 99)))
    for v, x in [(v, v.normal * k * ((.0016 * noise.noise(v.co * 26) + .0011 * noise.noise(v.co * 60)) * min(1, max(.2, ((v.co - cara).length - .06) / .08)))) for v in b.verts]: v.co += x
    b.to_mesh(a.data); b.free()


def sentada():
    """Figura sentada de espalda encorvada, cubierta por una túnica; una rodilla arriba y la otra pierna recogida"""
    c = Cuerpo(2); c.gira('pelvis', cabeceo=-4, mueve=(0, .02, -.79)); c.gira('lomo', cabeceo=13); c.gira('torax', cabeceo=16, giro=3); c.gira('pecho', cabeceo=15, giro=3); c.gira('cuello', cabeceo=2, giro=6); c.gira('cabeza', cabeceo=-34, giro=10)
    c.pierna('L', (.02, -.46, .075), rodilla=(.9, -.55, .02), pie=-60); c.pierna('R', (-.13, -.40, .085), rodilla=(-.05, -.6, 1), pie=8)
    c.brazo('L', (.33, .17, .075), (.42, .30, .30), dedos=(.45, .60, -.38), eje=(.75, -.60, .05)); c.dedos('L', (6, 10, 8), pulgar=(0, 6, 6), abre=5)
    c.brazo('R', (-.10, -.44, .43), (-.40, -.12, .42), dedos=(.80, -.10, -.35), eje=(.2, .55, .80)); c.dedos('R', (16, 22, 14), pulgar=(4, 8, 8), abre=2)
    obs = c.aplica(); obs += rasgos(c); r1, m1 = c.nivel(1); co = coords(m1); peso = lambda *n: c.pesos(list(n), m1); cuerpo = bvh(m1)
    pier, pie, mano, cab, braz = peso('muslo', 'pierna', 'pelvis'), peso('pie', 'punta'), peso('mano', *DEDOS), peso('cabeza', 'cuello'), peso('brazo', 'ante')
    # torso y mangas: concha holgada con pliegues atravesados en la espalda
    t = recorta(m1, (mano < .3) & (cab < .35) & (pier < .9), 'tunica'); suaviza(t, 16, .5); infla(t, lambda p: .019 + .010 * noise.noise(p * 6)); pliega(t, (.15, .55, 1.), .017, 9, 2.6, sem=3, borde=.03); obs.append(grosor(t, .016))
    # falda: tela tendida entre las rodillas y el suelo
    ids = np.nonzero((pier > .5) & (pie < .35))[0]; f = remalla(casco([V(co[i]) for i in ids]), .010, 10); b = bmesh.new(); b.from_mesh(f.data); b.normal_update()
    for v in b.verts:
        n, no, _, d = cuerpo.find_nearest(v.co); v.co -= v.normal * min(.085, max(0, d - .012) * .50); v.co += v.normal * .016; v.co.z = max(v.co.z, .004)
        if v.co.z < .16: k = 1 + .10 * (1 - v.co.z / .16) ** 2; v.co.x *= k; v.co.y = (v.co.y + .2) * k - .2
    b.to_mesh(f.data); b.free(); suaviza(f, 5, .5); rod = c.punto('pierna.R')
    def rayos(p): q = p - rod; return (q.length, math.atan2(q.x, -q.z) * .30 + .22 * math.atan2(q.y, -q.z))      # los pliegues caen de la rodilla
    pliega(f, rayos, .020, 11, 2.2, lambda p: min(1, max(.25, (p - rod).length / .22)), 7, .01); obs.append(f)
    # pelo recogido en una trenza que baja por la espalda
    M_ = c.Mcabeza; r2 = c.reposo_co; w = (r2[:, 2] > 1.50) & (np.abs(r2[:, 0]) < .079) & ((r2[:, 2] > 1.645 - .9 * np.clip(r2[:, 1] + .075, 0, .13)) & (r2[:, 1] > -.118)); p = recorta(c.posada, w, 'pelo'); suaviza(p, 6, .5); peina(p, .017, .0042, M_); obs.append(grosor(p, .02))
    nuca = M_ @ V((0, .085, 1.57)); ar = bvh(t); ps = []
    for i in range(34):
        s = i / 33; q = nuca.lerp(c.punto('torax') + V((.03, .19, .02)), s); h = ar.find_nearest(q); q = h[0] + h[1] * .030 if s > .28 and h[0] else q; ps.append(q)
    ps = [sum(ps[max(0, i - 2):i + 3], V()) / len(ps[max(0, i - 2):i + 3]) for i in range(34)]
    for fase in (0, 1, 2):
        q = []
        for i, x in enumerate(ps): a = i / 33 * 7 * math.pi * 2 / 2 + fase * 2 * math.pi / 3; q.append(x + V((math.sin(a) * .019, 0, 0)) + V((0, 1, .3)).normalized() * math.sin(2 * a) * .010)
        obs.append(tubo(q, [.0175 * (1 - .45 * i / 33) for i in range(34)], lados=8))
    obs.append(tubo([ps[-1], ps[-1] + V((0, .012, -.03)), ps[-1] + V((0, .012, -.075))], [.014, .020, .004], lados=8))
    a = une(obs, .0048, 2); a['cara'] = list(M_ @ V((0, -.11, 1.57))); a['manos'] = [x for l in 'LR' for x in c.agarre(l)[0]]; piel_barro(a, 1.2); b = bmesh.new(); b.from_mesh(a.data)
    for v in b.verts: v.co.z = max(v.co.z, .002)
    b.to_mesh(a.data); b.free(); return a, 1.15


def hombre():
    """Busto genérico: hombre maduro, pelo corto hacia atrás, saco, camisa y corbata"""
    c = Cuerpo(2); [c.gira(h) for h in ('pelvis', 'lomo', 'torax', 'pecho', 'cuello')]; c.gira('cabeza', cabeceo=1); obs = c.aplica(); r = c.reposo_co; me = obs[0].data; nor = [v.normal.copy() for v in me.vertices]      # leer v.normal tras mover un vértice recalcula toda la malla
    for i in np.nonzero(r[:, 2] > 1.42)[0]:        # rasgos de edad: papada, mejillas y nariz más anchas, frente más alta
        v = me.vertices[int(i)]; no = nor[int(i)]; x, y, z = r[i]; g = lambda cx, cy, cz, s: math.exp(-(((abs(x) - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / s ** 2))
        v.co += no * (.0085 * g(.045, -.085, 1.500, .030) + .0065 * g(.0, -.075, 1.475, .035) + .0040 * g(.014, -.14, 1.545, .012) + .0030 * g(.030, -.120, 1.590, .012)) ; v.co.x *= 1 + .05 * g(.055, -.04, 1.50, .06)
        v.co -= no * .0022 * g(.038, -.118, 1.528, .010); v.co -= no * .0018 * g(.036, -.118, 1.553, .009)
    obs += rasgos(c); M_ = c.Mcabeza; r1, m1 = c.nivel(1); x, y, z = r.T
    pelo = (z > 1.505) & (np.abs(x) < .083) & (z > np.interp(y, [-.13, -.095, -.06, -.02, .02, .06, .12], [1.648, 1.638, 1.615, 1.585, 1.578, 1.52, 1.50])) & ~((np.abs(x) > .068) & (z < 1.60) & (y < .035)); p = recorta(c.posada, pelo, 'pelo'); suaviza(p, 5, .5)
    peina(p, .011, .0034, M_); obs.append(grosor(p, .013))
    # torso con el escote del saco
    w = c.pesos(['brazo', 'ante', 'mano', *DEDOS], m1); a, b_, d_ = r1.T; q = (b_ * 0 + d_ > 1.08) & (d_ < 1.455) & (w < .92); zb = 1.17; dentro = lambda p: p.y < .02 and abs(p.x) < max(0, (p.z - zb) * .30) + .002
    cam = recorta(m1, q & (d_ < 1.47), 'camisa'); suaviza(cam, 8, .5); infla(cam, .007); obs.append(grosor(cam, .012)); saco = subdivide(recorta(m1, q & (d_ < 1.425 + .030 * (b_ > .0)), 'saco'), 1); suaviza(saco, 22, .5); infla(saco, lambda p: .023 + .006 * max(0, 1 - abs(p.z - 1.36) / .06) * (abs(p.x) > .10))
    pliega(saco, (.25, 0, 1), .006, 10, 2.5, sem=4, borde=.03); s2 = recorta(saco.data, np.array([not dentro(v.co) for v in saco.data.vertices]), 'saco2'); bpy.data.objects.remove(saco); obs.append(grosor(s2, .013)); piel = bvh(s2, cam)
    def parche(P, off, e=.007, n=3):
        """Pieza cortada en el plano frontal y tendida sobre el pecho"""
        b = bmesh.new(); b.faces.new([b.verts.new((u, 0, v)) for u, v in P]); bmesh.ops.triangulate(b, faces=b.faces); bmesh.ops.subdivide_edges(b, edges=b.edges[:], cuts=5, use_grid_fill=True)
        for v in b.verts: h = piel.ray_cast(V((v.co.x, -1, v.co.z)), V((0, 1, 0))); v.co.y = (h[0].y if h[0] else -.05) - off
        b.normal_update(); me = bpy.data.meshes.new('parche'); b.to_mesh(me); b.free(); o = malla_ob('parche', me); suaviza(o, 6, .5, False); return grosor(o, e, 0.)
    for s in (-1, 1):
        obs.append(parche([(s * .003, zb - .005), (s * .062, 1.300), (s * .092, 1.335), (s * .070, 1.345), (s * .078, 1.372), (s * .058, 1.415), (s * .040, 1.395), (s * .022, 1.29)][::s], .009, .013))       # solapa
        obs.append(parche([(s * .004, 1.392), (s * .034, 1.350), (s * .056, 1.392), (s * .050, 1.428), (s * .030, 1.420)][::s], .012, .010))      # cuello de la camisa
    obs.append(parche([(-.015, 1.398), (.015, 1.398), (.011, 1.368), (-.011, 1.368)], .020, .018)); obs.append(parche([(-.011, 1.370), (.011, 1.370), (.026, 1.23), (.016, 1.14), (-.016, 1.14), (-.026, 1.23)], .013, .012))
    obs.append(tubo([M_ @ V((.058 * math.sin(t), .012 - .066 * math.cos(t), 1.412 + .034 * (1 - math.cos(t)) / 2)) for t in (i * 2 * math.pi / 28 for i in range(28))], .012, True, 8, aplana=(2.2, .8), arriba=(0, 0, 1)))
    A = une(obs, .0024, 1); b = bmesh.new(); b.from_mesh(A.data)
    # corte del busto: base plana, hombros recortados en curva y espalda abierta hacia abajo
    for co, no in (((0, 0, 1.165), (0, 0, -1)), ((.205, 0, 1.30), (1, 0, -.30)), ((-.205, 0, 1.30), (-1, 0, -.30)), ((.10, 0, 1.165), (.75, 0, -1)), ((-.10, 0, 1.165), (-.75, 0, -1))):
        g = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=co, plane_no=no, clear_outer=True); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0)
    bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 4]); b.to_mesh(A.data); b.free(); 
    pie = casco([(x * .085, y * .075 - .0, z) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)) for z in (1.12, 1.24)]); A = une([A, pie], .0024, 1); A['cara'] = list(M_ @ V((0, -.11, 1.57))); piel_barro(A, .9); b = bmesh.new(); b.from_mesh(A.data); bmesh.ops.translate(b, verts=b.verts, vec=(0, .01, -1.121)); b.to_mesh(A.data); b.free(); A['cara'] = list(M_ @ V((0, -.11, .449))); return A, 1.26


def ligera(a, n, nombre, cuida=True):
    o = a.copy(); o.data = a.data.copy(); o.name = nombre; bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(o.data.polygons) / 2; m.use_collapse_triangulate = True
    if cuida:
        g = o.vertex_groups.new(name='cuida'); co = coords(o.data); w = .55 * np.clip(1.4 - np.linalg.norm(co - np.array(a['cara']), axis=1) / (.15 * a['escala']), 0, 1)
        for q in np.array(a.get('manos', [0, 0, 99])).reshape(-1, 3): w = np.maximum(w, .35 * np.clip(1.4 - np.linalg.norm(co - q, axis=1) / (.08 * a['escala']), 0, 1))
        for i, k in enumerate(w): g.add([i], float(k), 'REPLACE')
        m.vertex_group = 'cuida'; m.vertex_group_factor = .7; m.invert_vertex_group = True
    aplica(o); o.vertex_groups.clear(); return o


if que in ('sentada', 'hombre'):
    bpy.ops.wm.read_factory_settings(use_empty=True); a, e = {'sentada': sentada, 'hombre': hombre}[que](); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o != a]
    a.data.transform(M.Scale(e, 4)); a['cara'] = [x * e for x in a['cara']]; a['escala'] = e
    if 'manos' in a: a['manos'] = [x * e for x in a['manos']]
    a.name = a.data.name = 'alta_' + que
    for p in a.data.polygons: p.use_smooth = True
    for pre, n in (('baja_', {'sentada': 4500, 'hombre': 5600}[que]), ('lejos_', 520)):
        o = ligera(a, n, pre + que, pre == 'baja_'); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.003, area_weight=.6); bpy.ops.object.mode_set(mode='OBJECT')
    co = coords(a.data); print('ALTA', que, len(a.data.polygons), co.min(0).round(3), co.max(0).round(3), [(o.name, len(o.data.polygons)) for o in bpy.data.objects], flush=True); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/{que}.blend', compress=True)
else:
    T = 1536; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; obs = {}
    for q in ('sentada', 'hombre'):
        with bpy.data.libraries.load(f'{sal}/{q}.blend') as (de, a): a.objects = [p + q for p in ('alta_', 'baja_', 'lejos_')]
        for o in a.objects: sc.collection.objects.link(o); obs[o.name] = o
    lig = [o for n, o in obs.items() if n[0] != 'a']; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in lig]; bpy.context.view_layer.objects.active = lig[0]
    for o in lig:        # misma densidad; la lejana, menos
        u = o.data.uv_layers[0].data; q = np.empty(len(u) * 2); u.foreach_get('uv', q); t = q.reshape(-1, 3, 2); d1, d2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; U = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2; A = sum(p.area for p in o.data.polygons); u.foreach_set('uv', q * math.sqrt(A / U) * (.42 if o.name[0] == 'l' else (1.5 if 'hombre' in o.name else 1.)) * .3)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.002, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .5; mb = bpy.data.materials.new('bronce'); mb.use_nodes = True; tx = mb.node_tree.nodes.new('ShaderNodeTexImage'); mb.node_tree.nodes.active = tx; im = {}
    for tipo, mu in (('NORMAL', 4), ('AO', 32)):
        x = bpy.data.images.new(tipo, T, T, float_buffer=True, is_data=True); x.generated_color = (.5, .5, 1, 1) if tipo == 'NORMAL' else (1, 1, 1, 1); im[tipo] = x
        for o in lig:
            q = o.name.split('_')[1]; o.data.materials.clear(); o.data.materials.append(mb); tx.image = x; sc.cycles.samples = mu
            for z in obs.values(): z.hide_render = z not in (o, obs['alta_' + q])
            k = .016 if o.name[0] == 'b' else .05; bpy.ops.object.select_all(action='DESELECT'); obs['alta_' + q].select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type=tipo, use_selected_to_active=True, cage_extrusion=k, max_ray_distance=k * 3, margin=6, margin_type='EXTEND', use_clear=False, normal_space='TANGENT')
    px = lambda x: np.array(x.pixels[:], np.float32).reshape(T, T, 4)[..., :3]; ao = px(im['AO'])[..., 0]; no = px(im['NORMAL'])
    # pátina: café oscuro, verdoso en lo hondo y gastado en lo alto
    R = np.random.default_rng(7); f = np.hypot(*np.meshgrid(np.fft.fftfreq(T) * T, np.fft.fftfreq(T) * T)); ru = np.fft.ifft2(np.fft.fft2(R.standard_normal((T, T))) * np.exp(-(f / 60) ** 2) / np.maximum(f, 4)).real; ru /= ru.std(); h = np.clip(ao, 0, 1)[..., None]
    c = np.array((.165, .150, .135)) * (1 - h) + np.array((.375, .325, .275)) * h; c = c * (1 + .07 * ru[..., None]); c = c + (np.array((.24, .30, .27)) - c) * (np.clip(ru - .7, 0, 1) * .45 * (1.2 - ao))[..., None]; orm = np.stack([.35 + .65 * ao, np.clip(.46 + .05 * ru + .16 * (1 - ao), .3, .8), np.full_like(ao, .82)], -1)
    for n, x in (('color', c), ('orm', orm), ('normal', no)):
        i = bpy.data.images.new('s_' + n, T, T, is_data=n != 'color'); i.pixels.foreach_set(np.concatenate([np.clip(x, 0, 1), np.ones((T, T, 1))], -1).astype(np.float32).ravel()); i.filepath_raw = f'{sal}/bronce_{n}.png'; i.file_format = 'PNG'; i.save()
    [bpy.data.objects.remove(o) for n, o in obs.items() if n[0] == 'a']; bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/bronce.blend', compress=True); print('HORNO listo')
