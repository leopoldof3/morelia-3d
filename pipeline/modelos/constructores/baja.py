"""Etapa 2: blender -b -P baja.py -- <figura|piedras> <carpeta> <triángulos cerca> <triángulos lejos>
De la malla alta saca la ligera: quita lo que nadie ve, reduce cuidando cara y manos y despliega UV."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from ropa import bvh, aplica
from cuerpo import coords

nombre, sal, n1, n2 = sys.argv[-4:]; n1, n2 = int(n1), int(n2)
bpy.ops.wm.open_mainfile(filepath=f'{sal}/alta_{nombre}.blend')
alta = bpy.data.objects['alta_' + nombre]; sc = bpy.context.scene


def copia(o, n):
    c = o.copy(); c.data = o.data.copy(); c.name = n; sc.collection.objects.link(c); return c


def reduce(o, tris, peso=None):
    me = o.data; me.calc_loop_triangles(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(me.loop_triangles)); m.use_collapse_triangulate = True
    if peso is not None:
        g = o.vertex_groups.new(name='cuida'); co = coords(me)
        for i, w in enumerate(peso(co)): g.add([i], float(w), 'REPLACE')
        m.vertex_group = 'cuida'; m.vertex_group_factor = .7; m.invert_vertex_group = True
    aplica(o); o.vertex_groups.clear(); return o


def poda(o, dirs=56):
    """Borra las caras que no ven el cielo desde ningún ángulo razonable."""
    ar = bvh(o); g = (1 + 5 ** .5) / 2; D = []
    for i in range(dirs * 2):
        z = 1 - (2 * i + 1) / (dirs * 2)
        if z > -.45: a = 2 * math.pi * i / g; k = math.sqrt(1 - z * z); D.append(Vector((k * math.cos(a), k * math.sin(a), z)))
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); fuera = []
    for f in bm.faces:
        c = f.calc_center_median() + f.normal * .0015
        if not any(d.dot(f.normal) > .02 and ar.ray_cast(c, d, 4)[0] is None for d in D): fuera.append(f)
    # deja un anillo de seguridad alrededor de lo visible
    mal = set(fuera); quita = [f for f in fuera if all(e in mal for ed in f.edges for e in ed.link_faces)]
    bmesh.ops.delete(bm, geom=quita, context='FACES')
    # islas sueltas diminutas
    vistos = set(); chicas = []
    for v in bm.verts:
        if v in vistos: continue
        pila = [v]; vistos.add(v); isla = [v]
        while pila:
            for e in pila.pop().link_edges:
                for w in e.verts:
                    if w not in vistos: vistos.add(w); pila.append(w); isla.append(w)
        if len(isla) < 40: chicas += isla
    bmesh.ops.delete(bm, geom=chicas, context='VERTS'); bm.to_mesh(o.data); bm.free(); print('PODA', len(quita), 'islas', len(chicas)); return o


def funde(o, paso, minimo, podar):
    """Para la malla lejana: una sola cáscara cerrada, sin cavidades (volumen negativo) ni piezas menores al mínimo (m²)."""
    if podar: poda(o, 40)
    antes = sum(p.area for p in o.data.polygons)
    bm = bmesh.new(); bm.from_mesh(o.data); r = bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(bm, faces=r['faces']); bm.to_mesh(o.data); bm.free()
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = paso; aplica(o)
    bm = bmesh.new(); bm.from_mesh(o.data); vistas = set(); fuera = []; bm.faces.ensure_lookup_table()
    for f0 in bm.faces:
        if f0 in vistas: continue
        pila = [f0]; vistas.add(f0); isla = [f0]
        while pila:
            for v in pila.pop().verts:
                for f in v.link_faces:
                    if f not in vistas: vistas.add(f); pila.append(f); isla.append(f)
        if sum(f.calc_area() for f in isla) < minimo or sum(f.calc_center_median().dot(f.normal) * f.calc_area() for f in isla) < 0: fuera += isla
    print('FUNDE', o.name, len(bm.faces), len(fuera)); bmesh.ops.delete(bm, geom=fuera, context='FACES'); bm.to_mesh(o.data); bm.free()
    queda = sum(p.area for p in o.data.polygons) / antes; print('FUNDE queda', o.name, round(queda, 2))
    if queda > .6: return o
    if not podar: raise RuntimeError(f'{o.name}: la cáscara lejana salió rota')
    bpy.data.objects.remove(o); return funde(copia(alta, 'lejos_' + nombre), paso, minimo, False)      # un hueco mal cerrado vacía el volumen: se rehace sin podar


cara = np.array(alta.get('cara', (0, 0, 99))); manos = np.array(alta.get('manos', (0, 0, 99, 0, 0, 99))).reshape(2, 3)
detalle = np.array(alta.get('detalle', (0, 0, 99))).reshape(-1, 3)


def cuida(co):
    d = np.linalg.norm(co - cara, axis=1); w = .45 * np.clip(1.35 - d / .15, 0, 1)
    for m in detalle: w = np.maximum(w, .38 * np.clip(1.7 - np.linalg.norm(co - m, axis=1) / .10, 0, 1))
    for m in manos: w = np.maximum(w, .5 * np.clip(1.5 - np.linalg.norm(co - m, axis=1) / .062, 0, 1))
    return w


def cabeza(co): return .55 * np.clip(2 - np.linalg.norm(co - cara - np.array((0, .05, .03)), axis=1) / .13, 0, 1)


def cartas(o, cono=62, chica=.0025):
    """Costuras por crecimiento de región: pocas cartas, grandes y casi desarrollables."""
    import heapq
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); F = bm.faces; ar = [f.calc_area() for f in F]; de = -np.ones(len(F), int); lim = math.cos(math.radians(cono)); suma = {}; area = {}
    for s0 in sorted(range(len(F)), key=lambda i: -ar[i]):
        if de[s0] >= 0: continue
        k = s0; suma[k] = Vector(); area[k] = 0; cola = [(0, s0)]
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
    for _ in range(12):     # las cartas chicas se funden con la vecina que más borde comparte
        bor = {}
        for e in bm.edges:
            if len(e.link_faces) == 2:
                i, j = (de[f.index] for f in e.link_faces)
                if i != j: L = e.calc_length(); bor.setdefault(i, {}).setdefault(j, 0); bor[i][j] += L; bor.setdefault(j, {}).setdefault(i, 0); bor[j][i] += L
        cambio = {}
        for k in sorted(area, key=area.get):
            if area[k] / tot > chica or k not in bor or k in cambio.values(): continue
            q = max(bor[k], key=lambda j: bor[k][j] * (1.2 + suma[k].normalized().dot(suma[j].normalized())))
            if q in cambio: continue
            if suma[k].normalized().dot(suma[q].normalized()) > 0: cambio[k] = q
        if not cambio: break
        for i in range(len(de)): de[i] = cambio.get(de[i], de[i])
        for k, q in cambio.items(): suma[q] += suma.pop(k); area[q] += area.pop(k)
    for e in bm.edges: e.seam = bool(len(e.link_faces) != 2 or de[e.link_faces[0].index] != de[e.link_faces[1].index])
    bm.to_mesh(o.data); bm.free(); at = o.data.attributes.new('carta', 'INT', 'FACE'); at.data.foreach_set('value', de); print('CARTAS', o.name, len(area))


def despliega(o, margen, aumenta=True):
    for p in o.data.polygons: p.use_smooth = True
    cartas(o, *((58, .003) if o.name[0] == 'b' else (70, .012)))
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=True, margin=margen); bpy.ops.object.mode_set(mode='OBJECT')
    # las cartas que salen deformadas o volteadas se proyectan aparte
    de = o.data.attributes['carta']; ids = np.empty(len(o.data.polygons), int); de.data.foreach_get('value', ids)
    q = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', q); q = q.reshape(-1, 3, 2); d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    U = (d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2; A = np.empty(len(ids)); o.data.polygons.foreach_get('area', A); A = np.maximum(A, 1e-12); mal = np.zeros(len(ids), bool)
    for k in np.unique(ids):
        m = ids == k; u, a = U[m], A[m]; sg = np.sign(u.sum()) or 1; r = np.log(np.maximum(u * sg, 1e-12) / a); w = a / a.sum(); me_ = (r * w).sum(); de_ = math.sqrt((w * np.clip(r - me_, -5, 5) ** 2).sum())
        if de_ > .55 or w[u * sg <= 0].sum() > .02: mal |= m
    print('MALAS', o.name, len(np.unique(ids[mal])), round(A[mal].sum() / A.sum(), 3))
    o.data.polygons.foreach_set('select', mal); o.data.update(); bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    if mal.any():
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margen, area_weight=.5); bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')


b = funde(copia(alta, 'lejos_' + nombre), *((.02, .06, False) if nombre == 'piedras' else (.011, .008, True))); reduce(b, n2, None if nombre == 'piedras' else cabeza)
if nombre == 'piedras': a = copia(alta, 'baja_piedras'); reduce(a, n1)
else:
    # fuera las capas internas (cuerpo bajo la ropa): si se quedan, el horneado las toca
    poda(alta, 40); bpy.data.libraries.write(f'{sal}/altap_{nombre}.blend', {alta}, compress=True)
    a = copia(alta, 'baja_' + nombre); reduce(a, 60000); poda(a); reduce(a, n1, cuida)
for o in (a, b):
    despliega(o, .002); o.data.materials.clear()
    me = o.data; me.calc_loop_triangles(); print('BAJA', o.name, len(me.loop_triangles), len(me.vertices), flush=True)
    c = coords(me); print('  cerca de la cara', int((np.linalg.norm(c - cara, axis=1) < .12).sum()))
bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/baja_{nombre}.blend', compress=True)
