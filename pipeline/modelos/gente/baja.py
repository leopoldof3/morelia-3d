"""Etapa 2: blender -b -P baja.py -- <carpeta> [persona ...]  -> baja_<persona>.blend y horno_<persona>.npz
De cada prenda alta saca la de cerca y la de media distancia con UV, pesos y horneado, y de todas juntas la de lejos."""
import sys, os, math, heapq, time; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from cuerpos import HUESOS, I, LADOS, PADRE, coords, suave, malla_ob
from ropa import bvh, aplica, infla
from prendas import CLASES

sal, *cuales = sys.argv[sys.argv.index('--') + 1:]
T1, T2 = int(os.environ.get('TEX', 1024)), 256
sc = bpy.context.scene


def copia(o, n): c = o.copy(); c.data = o.data.copy(); c.name = n; bpy.context.scene.collection.objects.link(c); return c
def triangulos(o): o.data.calc_loop_triangles(); return len(o.data.loop_triangles)


def reduce(o, tris, peso=None):
    n = triangulos(o)
    if n <= tris:
        if any(len(p.vertices) > 3 for p in o.data.polygons): m = o.modifiers.new('t', 'TRIANGULATE'); aplica(o)
        return o
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True
    if peso is not None: g = o.vertex_groups.new(name='cuida'); [g.add([i], float(w), 'REPLACE') for i, w in enumerate(peso(coords(o.data)))]; m.vertex_group = 'cuida'; m.vertex_group_factor = .8; m.invert_vertex_group = True
    aplica(o); o.vertex_groups.clear(); return o


def poda(o, otros, floja=False):
    """Quita lo que otra prenda tapa: nada se ve a través de ella ni cuando se mueve. Floja: basta con que la tape de frente, arriba y abajo"""
    ar = bvh(*otros); b = bmesh.new(); b.from_mesh(o.data); mal = set()
    for f in b.faces:
        c, n = f.calc_center_median(), f.normal; u = n.orthogonal().normalized(); w = n.cross(u)
        if all(ar.ray_cast(c - n * .002, (n + d).normalized(), .12)[0] for d in ((V(), V((0, 0, -1)), V((0, 0, .8))) if floja else (V(), u * .9, -u * .9, w * .9, -w * .9, V((0, 0, -1.4)), V((0, 0, 1.2))))): mal.add(f)
    for _ in range(1 if floja else 2): mal = {f for f in mal if all(e in mal for v in f.verts for e in v.link_faces)}
    bmesh.ops.delete(b, geom=list(mal), context='FACES'); b.to_mesh(o.data); b.free(); return len(mal)


def sin_labio(o):
    """La orilla doblada no cabe en la malla baja: se quita y queda un borde limpio"""
    if 'labio' not in o.data.attributes: return
    b = bmesh.new(); b.from_mesh(o.data); k = b.faces.layers.int['labio']; bmesh.ops.delete(b, geom=[f for f in b.faces if f[k]], context='FACES'); b.to_mesh(o.data); b.free()


def cartas(o, cono=66, chica=.012):
    """Costuras por crecimiento de región: pocas cartas, grandes y casi desarrollables"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); F = bm.faces; ar = [max(f.calc_area(), 1e-9) for f in F]; de = -np.ones(len(F), int); lim = math.cos(math.radians(cono)); suma, area = {}, {}
    for s0 in sorted(range(len(F)), key=lambda i: -ar[i]):
        if de[s0] >= 0: continue
        k = s0; suma[k] = V(); area[k] = 0; cola = [(0, s0)]
        while cola:
            c, i = heapq.heappop(cola)
            if de[i] >= 0: continue
            f = F[i]
            if area[k] and suma[k].normalized().dot(f.normal) < lim: continue
            de[i] = k; suma[k] += f.normal * ar[i]; area[k] += ar[i]; n = suma[k].normalized()
            for e in f.edges:
                for g in e.link_faces:
                    if de[g.index] < 0 and n.dot(g.normal) > lim: heapq.heappush(cola, (1 - n.dot(g.normal) + (1 - f.normal.dot(g.normal)) * .6, g.index))
    tot = sum(ar)
    for _ in range(12):
        bor = {}
        for e in bm.edges:
            if len(e.link_faces) == 2:
                i, j = (de[f.index] for f in e.link_faces)
                if i != j: L = e.calc_length(); bor.setdefault(i, {}).setdefault(j, 0); bor[i][j] += L; bor.setdefault(j, {}).setdefault(i, 0); bor[j][i] += L
        cambio = {}
        for k in sorted(area, key=area.get):
            if area[k] / tot > chica or k not in bor or k in cambio.values(): continue
            q = max(bor[k], key=lambda j: bor[k][j] * (1.2 + suma[k].normalized().dot(suma[j].normalized())))
            if q not in cambio and suma[k].normalized().dot(suma[q].normalized()) > -.2: cambio[k] = q
        if not cambio: break
        for i in range(len(de)): de[i] = cambio.get(de[i], de[i])
        for k, q in cambio.items(): suma[q] += suma.pop(k); area[q] += area.pop(k)
    for e in bm.edges: e.seam = bool(len(e.link_faces) != 2 or de[e.link_faces[0].index] != de[e.link_faces[1].index])
    bm.to_mesh(o.data); bm.free(); at = o.data.attributes.new('carta', 'INT', 'FACE'); at.data.foreach_set('value', de); return len(area)


def edita(obs, f):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.context.tool_settings.mesh_select_mode = (False, False, True); f(); bpy.ops.object.mode_set(mode='OBJECT')
def uvs(o): q = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', q); return q.reshape(-1, 3, 2)


def despliega(obs, margen, cara, factor):
    """UV de todas las prendas en un cuadro; la cara recibe más textura"""
    for o in obs:
        for p in o.data.polygons: p.use_smooth = True
        cartas(o); [o.data.uv_layers.remove(u) for u in list(o.data.uv_layers)]; o.data.uv_layers.new(name='UVMap')
        edita([o], lambda: (bpy.ops.mesh.select_all(action='SELECT'), bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=.001)))
        ids = np.empty(len(o.data.polygons), int); o.data.attributes['carta'].data.foreach_get('value', ids); q = uvs(o); d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; U = (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2; A = np.empty(len(ids)); o.data.polygons.foreach_get('area', A); A = np.maximum(A, 1e-12); mal = np.zeros(len(ids), bool)
        for k in np.unique(ids):      # las que salen deformadas o volteadas se proyectan aparte
            m = ids == k; u, a = U[m], A[m]; sg = np.sign(u.sum()) or 1; r = np.log(np.maximum(u * sg, 1e-12) / a); w = a / a.sum(); me_ = (r * w).sum()
            if math.sqrt((w * np.clip(r - me_, -5, 5) ** 2).sum()) > .6 or w[u * sg <= 0].sum() > .03: mal |= m
        if mal.any(): o.data.polygons.foreach_set('select', mal); o.data.update(); edita([o], lambda: bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.001, area_weight=.5))
    edita(obs, lambda: (bpy.ops.mesh.select_all(action='SELECT'), bpy.ops.uv.select_all(action='SELECT'), bpy.ops.uv.average_islands_scale()))
    for o in obs:
        k = {'piel': 1., 'fijo': 1., 'pelo': .8, 'calzado': .75, 'sombrero': .8}.get(o['clase'], .88); q = uvs(o).reshape(-1, 2)
        if o['clase'] in ('piel', 'fijo'):
            c = np.array([p.center for p in o.data.polygons]); d = np.linalg.norm(c - np.array(cara[:3]), axis=1); cerca = (d < .125 * cara[3]) if o['clase'] == 'piel' else np.full(len(d), o.get('hueso') == 'cabeza'); b = bmesh.new(); b.from_mesh(o.data); uv = b.loops.layers.uv[0]; b.faces.ensure_lookup_table(); vistas = set()
            for f0 in b.faces:      # isla por isla, para no partirlas
                if f0.index in vistas: continue
                pila = [f0]; vistas.add(f0.index); isla = [f0]
                while pila:
                    for l in pila.pop().loops:
                        for m in l.edge.link_loops:
                            g = m.face
                            if g.index not in vistas and {tuple(round(x, 5) for x in y[uv].uv) for y in (l, l.link_loop_next)} == {tuple(round(x, 5) for x in y[uv].uv) for y in (m, m.link_loop_next)}: vistas.add(g.index); pila.append(g); isla.append(g)
                a = np.array([f.calc_area() for f in isla]); e = factor if (a * cerca[[f.index for f in isla]]).sum() > .4 * a.sum() else k
                for f in isla:
                    for l in f.loops: l[uv].uv *= e
            b.to_mesh(o.data); b.free()
        else: o.data.uv_layers[0].data.foreach_set('uv', (q * k).ravel())
    edita(obs, lambda: (bpy.ops.mesh.select_all(action='SELECT'), bpy.ops.uv.select_all(action='SELECT'), bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margen, shape_method='CONCAVE')))


def hereda(vale):
    """Lo que pesaría en un hueso vedado pasa al más cercano de la cadena que sí vale: el ruedo sigue a la pierna y no al pie"""
    T = np.zeros((len(HUESOS),) * 2)
    for i, n in enumerate(HUESOS):
        sube = n
        while sube and not vale[I[sube]]: sube = PADRE[sube]
        if not sube: sube = next((b for b in HUESOS if vale[I[b]] and PADRE[b] == n), None) or next((b for b in HUESOS if vale[I[b]]), n)
        T[i, I[sube]] = 1
    return T


def pesos(o, h, kd):
    """Pesos de cada vértice según de qué cuelga la prenda"""
    c = coords(o.data); W = np.zeros((len(c), len(HUESOS))); J = {n: h['J'][I[n]] for n in HUESOS}; lado = np.where(c[:, 0] > 0, 0, 1)
    if 'hueso' in o: W[:, I[o['hueso']]] = 1
    elif o.get('pie'):
        for k, (l, _) in enumerate(LADOS): d = J['punta.' + l] - J['pie.' + l]; d[2] = 0; L = np.linalg.norm(d); t = ((c - J['pie.' + l]) @ (d / L)) - L; w = suave(-.022, .022, t); m = lado == k; W[m, I['punta.' + l]] = w[m]; W[m, I['pie.' + l]] = 1 - w[m]
    elif o.get('falda'):
        zc, zr = J['muslo.L'][2], J['pierna.L'][2]; y0 = J['muslo.L'][1]; a = np.arctan2(c[:, 0], -(c[:, 1] - y0)); f = suave(2.1, 1.05, np.abs(a)); p = suave(zc + .03, zc - .16, c[:, 2]); v = suave(zr + .07, zr - .07, c[:, 2]); W[:, I['pelvis']] = 1 - p
        for k, x in (('F', f), ('T', 1 - f)): W[:, I['pano.' + k]] = p * x * (1 - v); W[:, I['vuelo.' + k]] = p * x * v
    elif o.get('melena'): z = J['cuello'][2]; w = suave(z + .05, z - .04, c[:, 2]); W[:, I['pecho']] = w * .85; W[:, I['cabeza']] = 1 - w * .85
    else:
        si = o.get('solo', '').split(','); no = o.get('fuera', '').split(','); vale = [(si == [''] or n.split('.')[0] in si) and n.split('.')[0] not in no for n in HUESOS]; M = h['W'] @ hereda(vale)
        for i, p in enumerate(c):
            for _, j, d in kd.find_n(p, 8): W[i] += M[j] / (d + .004)
        if o['clase'] != 'piel':      # la tela reparte más que la piel
            E = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); W /= W.sum(1, keepdims=True)
            for _ in range(2): S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]]); W = .5 * W + .5 * S / S.sum(1, keepdims=True).clip(1e-9)
    W /= W.sum(1, keepdims=True); k = np.argsort(-W, 1)[:, 4:]; np.put_along_axis(W, k, 0, 1); W[W < .02] = 0; W /= W.sum(1, keepdims=True); pon_pesos(o, W)


def pon_pesos(o, W):
    o.vertex_groups.clear()
    for b, n in enumerate(HUESOS):
        g = o.vertex_groups.new(name=n)
        for i in np.nonzero(W[:, b])[0]: g.add([int(i)], float(W[i, b]), 'REPLACE')


def clase(o, k, claro=None):
    """COLOR_0: la clase de tinte y, en la de lejos, cuánto oscurece"""
    n = len(o.data.vertices); [o.data.attributes.remove(a) for a in list(o.data.attributes) if a.name in ('color', 'carta', 'tinte')]; a = o.data.color_attributes.new('tinte', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.broadcast_to(np.asarray(k) * 16 / 255, n), np.ones(n) if claro is None else claro, np.zeros(n), np.ones(n)].astype(np.float32).ravel())


def macizo(o):
    """Cierra la prenda para que la fusión en vóxeles la tome como bulto y no como lámina; el rebozo, que no cierra, solo engorda"""
    sin_labio(o)
    if o['clase'] == 'extra' and 'fuera' in o: m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .05; m.offset = -1; aplica(o); return
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 4]); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free()


def sueltas(o):
    """Deja solo los cascarones grandes que miran hacia afuera"""
    b = bmesh.new(); b.from_mesh(o.data); vistos = set(); chicas = []
    for f0 in b.faces:
        if f0 in vistos: continue
        pila = [f0]; vistos.add(f0); isla = [f0]
        while pila:
            for v in pila.pop().verts:
                for g in v.link_faces:
                    if g not in vistos: vistos.add(g); pila.append(g); isla.append(g)
        if sum(f.calc_area() for f in isla) < .03 or sum(f.calc_center_median().dot(f.normal) * f.calc_area() for f in isla) < 0: chicas += isla
    bmesh.ops.delete(b, geom=chicas, context='FACES'); b.to_mesh(o.data); b.free()


def hornea(bajas, altas, T, ext):
    """Normal, oclusión y color de cada prenda alta sobre su baja, todas en la misma imagen"""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .22; im = {t: bpy.data.images.new(t, T, T, alpha=True, float_buffer=True, is_data=True) for t in ('NORMAL', 'AO', 'EMIT')}
    for i in im.values(): i.generated_color = (0, 0, 0, 0)
    md = bpy.data.materials.new('destino'); md.use_nodes = True; tx = md.node_tree.nodes.new('ShaderNodeTexImage'); md.node_tree.nodes.active = tx
    for b in bajas: b.data.materials.clear(); b.data.materials.append(md)
    for b in bajas:
        src = [a for a in altas if a.name in b['de'].split('|')]
        for x in bajas: x.hide_render = x is not b
        bpy.ops.object.select_all(action='DESELECT'); [a.select_set(True) for a in src]; b.select_set(True); bpy.context.view_layer.objects.active = b
        for t, n in (('NORMAL', 4), ('AO', 20), ('EMIT', 4)): tx.image = im[t]; sc.cycles.samples = n; bpy.ops.object.bake(type=t, use_selected_to_active=True, cage_extrusion=ext, max_ray_distance=ext * 2.6, margin=3 if T > 512 else 2, margin_type='EXTEND', use_clear=False, normal_space='TANGENT')
    out = {}
    for t, i in im.items(): x = np.empty(T * T * 4, np.float32); i.pixels.foreach_get(x); out[t] = x.reshape(T, T, 4)[::-1].astype(np.float16); bpy.data.images.remove(i)
    return out


for n in cuales:
    t0 = time.time(); bpy.ops.wm.open_mainfile(filepath=f'{sal}/alta_{n}.blend'); h = dict(np.load(f'{sal}/hueso_{n}.npz')); altas = [o for o in bpy.data.objects if 'clase' in o]; kd = KDTree(len(h['co'])); [kd.insert(p, i) for i, p in enumerate(h['co'])]; kd.balance(); P = next(o for o in altas if o['clase'] == 'piel'); cara = list(P['cara']); manos = [h['J'][I['mano.' + l]] for l in 'LR']
    for a in altas:      # el color alto sale por emisión
        m = a.data.materials[0]; N = m.node_tree; N.nodes.clear(); x = N.nodes.new('ShaderNodeAttribute'); x.attribute_name = 'color'; e = N.nodes.new('ShaderNodeEmission'); s = N.nodes.new('ShaderNodeOutputMaterial'); N.links.new(x.outputs['Color'], e.inputs[0]); N.links.new(e.outputs[0], s.inputs[0])

    def cuida(c):      # cara y manos se reducen menos; el cráneo y lo demás, más
        d = np.linalg.norm((c - np.array(cara[:3])) / (1, 1.15, 1.25), axis=1) / cara[3]; w = np.clip(1.5 - d / .075, 0, 1) * .97
        for m in manos: d = np.linalg.norm(c - np.array(m), axis=1); w = np.maximum(w, .62 * np.clip(2.3 - d / .085, 0, 1))
        return w
    Jc = h['J'][I['cuello']]; cuello = lambda c: .55 * np.clip(2.2 - np.linalg.norm(c - Jc - (0, -.02, -.03), axis=1) / .075, 0, 1)
    out = {}; capas = {'baja': [], 'medio': []}
    for a in sorted(altas, key=lambda a: a is P):      # la piel al final: se ajusta a lo que dejan las demás
        otros = [x for x in altas if x is not a and (x['clase'] in ('arriba', 'abajo', 'extra', 'sombrero', 'pelo') or x.get('solo') == 'pierna,pie') and not (a['clase'] == 'fijo') and not (a['clase'] == 'arriba' and x['clase'] == 'extra' and 'fuera' not in x)]; base = copia(a, 'base_' + a.name); sin_labio(base); q = poda(base, otros, a['clase'] == 'abajo') if otros and a['clase'] in ('abajo', 'piel', 'arriba', 'pelo') else 0
        if 'funde' in a: m = base.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = a['funde']; aplica(base)
        b = copia(base, 'baja_' + a.name); reduce(b, min(a['tris'], 3960 - sum(map(triangulos, capas['baja']))) if a is P else a['tris'], cuida if a is P else cuello if a['clase'] == 'arriba' else None); b['de'] = a.name; capas['baja'].append(b); infla(b, .003) if a.get('solo') == 'lomo,pelvis' else None
        if not (a['clase'] == 'fijo' and a.get('hueso') == 'cabeza') and 'funde' not in a:
            b = copia(base, 'medio_' + a.name); k = {'piel': .20, 'fijo': .22, 'calzado': .20, 'extra': .24}.get(a['clase'], .24); reduce(b, min(a['tris'] * k, 885 - sum(map(triangulos, capas['medio']))) if a is P else max(16, a['tris'] * k), (lambda c: cuida(c) * .9) if a is P else None); b['de'] = '|'.join([a.name, *(x.name for x in altas if a is P and (x.get('hueso') == 'cabeza' and x['clase'] == 'fijo' or 'funde' in x))]); capas['medio'].append(b)
        bpy.data.objects.remove(base)
    fa = next((a for a in altas if a.get('falda')), None); calceta = next((a for a in altas if a.get('solo') == 'pierna,pie'), None)
    for b in [*capas['baja'], *capas['medio']]:
        if fa and b['clase'] == 'arriba':      # el ruedo de la blusa se abre para que la falda no lo atraviese al andar
            c = coords(b.data); m = np.abs(c[:, 0]) < .8 * np.abs(h['J'][I['ante.L']][0]) + .03; z = c[m, 2].min(); k = suave(z + .11, z, c[:, 2]) * m * .016; r = c[:, :2] - h['J'][I['pelvis']][:2]; c[:, :2] += r / np.linalg.norm(r, axis=1, keepdims=True) * k[:, None]; b.data.vertices.foreach_set('co', c.ravel()); b.data.update()
        if calceta and b['clase'] == 'piel': z = coords(calceta.data)[:, 2].max() - .03; q = bmesh.new(); q.from_mesh(b.data); bmesh.ops.delete(q, geom=[f for f in q.faces if f.calc_center_median().z < z], context='FACES'); q.to_mesh(b.data); q.free()
    lista = {}
    for k, T, mg, f, ext in (('baja', T1, .0022, 2.1, .008), ('medio', T2, .008, 1.5, .016)):
        bs = capas[k]; despliega(bs, mg, cara, f); [setattr(o, 'hide_render', True) for q in capas.values() for o in q]; out |= {f'{k}_{t}': x for t, x in hornea(bs, altas, T, ext).items()}
        for b in bs: pesos(b, h, kd); clase(b, CLASES.index(b['clase'])); b.data.materials.clear()
        tr = [(b['clase'], triangulos(b)) for b in bs]; bpy.ops.object.select_all(action='DESELECT'); [b.select_set(True) for b in bs]; bpy.context.view_layer.objects.active = bs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = o.data.name = n + ('' if k == 'baja' else '_medio'); lista[k] = o; capas[k] = [o]; print('NIVEL', o.name, triangulos(o), len(o.data.vertices), tr, flush=True)
    # De lejos: un solo bulto
    k0 = lista['baja']; j = [copia(a, 'j') for a in altas if a.get('hueso') != 'cabeza' or a['clase'] in ('pelo', 'sombrero') and 'funde' not in a]; [macizo(x) for x in j]; bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in j]; bpy.context.view_layer.objects.active = j[0]; bpy.ops.object.join(); todo = bpy.context.object; todo.data.materials.clear()
    for voxel in (.014, .019, .026, .036):      # asas, flecos y huecos no dejan reducir: se cierran con vóxeles más gordos
        L = copia(todo, n + '_lejos'); m = L.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; aplica(L); sueltas(L); reduce(L, 156, lambda c: .6 * np.clip(2 - np.linalg.norm(c - np.array(cara[:3]), axis=1) / .13, 0, 1)); L.data.name = n + '_lejos'
        if triangulos(L) <= 160: break
        bpy.data.objects.remove(L)
    c0 = coords(k0.data); W0 = np.zeros((len(c0), len(HUESOS)))
    for v in k0.data.vertices:
        for g in v.groups: W0[v.index, g.group] = g.weight
    K = KDTree(len(c0)); [K.insert(p, i) for i, p in enumerate(c0)]; K.balance(); q = np.empty(len(c0) * 4, np.float32); k0.data.color_attributes['tinte'].data.foreach_get('color', q); cl0 = np.round(q.reshape(-1, 4)[:, 0] * 255 / 16).astype(int)
    # Cada cara es de una sola prenda: los puntos se parten donde cambian
    def prenda(f):
        voto = {}; m = f.calc_center_median()
        for q in (m, *(m.lerp(v.co, .55) for v in f.verts)):
            for _, x, d in K.find_n(q + f.normal * .03, 3): voto[cl0[x]] = voto.get(cl0[x], 0) + 1 / (d + .01)
        return max(voto, key=voto.get)
    b = bmesh.new(); b.from_mesh(L.data); b.faces.ensure_lookup_table(); de = [prenda(f) for f in b.faces]; bmesh.ops.split_edges(b, edges=[e for e in b.edges if len(e.link_faces) == 2 and de[e.link_faces[0].index] != de[e.link_faces[1].index]]); b.verts.index_update(); cl = np.zeros(len(b.verts), int)
    for f in b.faces:
        for v in f.verts: cl[v.index] = de[f.index]
    b.to_mesh(L.data); b.free(); c = coords(L.data); W = np.zeros((len(c), len(HUESOS))); nl = np.empty(len(c) * 3); L.data.vertices.foreach_get('normal', nl); nl = nl.reshape(-1, 3)
    for i, p in enumerate(c):
        for _, x, d in K.find_n(p, 4): W[i] += W0[x] / (d + .01)
    W /= W.sum(1, keepdims=True); np.put_along_axis(W, np.argsort(-W, 1)[:, 2:], 0, 1); W /= W.sum(1, keepdims=True); pon_pesos(L, W); [L.data.uv_layers.remove(u) for u in list(L.data.uv_layers)]; uv = L.data.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', np.full(len(L.data.loops) * 2, -1.)); clase(L, cl, np.where(cl == 0, .7 if calceta else .04, .80)); print('NIVEL', L.name, triangulos(L), len(L.data.vertices), flush=True)
    for o in list(bpy.data.objects):
        if o not in (*lista.values(), L): bpy.data.objects.remove(o)
    for o in (*lista.values(), L):
        for p in o.data.polygons: p.use_smooth = True
    np.savez(f'{sal}/horno_{n}.npz', **out); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/baja_{n}.blend', compress=True); print('BAJA', n, round(time.time() - t0, 1), flush=True)
