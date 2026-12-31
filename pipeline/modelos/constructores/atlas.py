"""Etapa 3: blender -b -P atlas.py -- <carpeta>
Coloca las mallas ligeras, reparte el atlas del bronce (más texeles a caras y manos) y agrega losa y placa."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler, noise
from sitio import *
from cuerpo import malla_ob

sal = sys.argv[-1]; bpy.ops.wm.read_factory_settings(use_empty=True); PARTES = [*SITIO, 'piedras']; obs = []; foco = []
for n in PARTES:
    M = matriz(n) if n in SITIO else Matrix()
    with bpy.data.libraries.load(f'{sal}/baja_{n}.blend') as (de, a): a.objects = ['baja_' + n, 'lejos_' + n]
    for o in a.objects:
        bpy.context.scene.collection.objects.link(o); o.data.transform(M); o.data.update(); obs.append(o)
    if n in SITIO:
        o = a.objects[0]; foco.append((M @ Vector(o['cara']), .26, 1.75)); m = o['manos']; foco += [(M @ Vector(m[i:i + 3]), .14, 1.35) for i in (0, 3)]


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
                    a, b = l, l.link_loop_next; c, d = k, k.link_loop_next
                    if k.vert == l.vert: igual = (a[uv].uv - c[uv].uv).length < 1e-5 and (b[uv].uv - d[uv].uv).length < 1e-5
                    else: igual = (a[uv].uv - d[uv].uv).length < 1e-5 and (b[uv].uv - c[uv].uv).length < 1e-5
                    if igual: vistos.add(k.face.index); pila.append(k.face)
        yield isla


for o in obs:           # misma densidad para todos y luego prioridad por zona
    bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv.active; A = sum(f.calc_area() for f in bm.faces); U = 0; n = 0
    for f in bm.faces:
        p = [l[uv].uv for l in f.loops]; U += abs((p[1] - p[0]).cross(p[2] - p[0])) / 2
    k0 = math.sqrt(A / U) * .1 * ({'l': .42}.get(o.name[0], 1)) * (.52 if 'piedras' in o.name else 1)
    for isla in islas(bm, uv):
        n += 1; c = sum((f.calc_center_median() for f in isla), Vector()) / len(isla); k = k0
        if o.name[0] == 'b':
            for p, r, z in foco:
                if (c - p).length < r: k = max(k, k0 * z)
        for f in isla:
            for l in f.loops: l[uv].uv = l[uv].uv * k
    bm.to_mesh(o.data); bm.free(); print(o.name, 'islas', n)
bpy.ops.object.select_all(action='DESELECT')
for o in obs: o.select_set(True)
bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=.0016, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
u = 0; UV = {}
for o in obs:
    q = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', q); q = q.reshape(-1, 3, 2); UV[o.name] = q; d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; u += np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2
print('OCUPACION', round(u, 3)); np.savez(f'{sal}/uv.npz', **UV)
bronce = bpy.data.materials.new('bronce'); cantera = bpy.data.materials.new('cantera'); placa = bpy.data.materials.new('placa')
for o in obs: o.data.materials.clear(); o.data.materials.append(bronce)


# ---- losa de cantera en sillares y marco de la placa
def sillar(bm, dim, M, bisel, sem=0):
    b2 = bmesh.new(); bmesh.ops.create_cube(b2, size=1); bmesh.ops.scale(b2, vec=dim, verts=b2.verts)
    if bisel: bmesh.ops.bevel(b2, geom=[e for e in b2.edges if min(v.co.z for v in e.verts) > -dim[2] * .49], offset=bisel, segments=1, affect='EDGES')
    bmesh.ops.delete(b2, geom=[f for f in b2.faces if f.normal.z < -.9], context='FACES')
    uv = b2.loops.layers.uv.new('UVMap')
    for f in b2.faces:
        n = f.normal; k = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co; q = {0: (p.y, p.z), 1: (p.x, p.z), 2: (p.x, p.y)}[k]; l[uv].uv = (q[0] / 1.1 + sem * .37, q[1] / 1.1 + sem * .61)
    b2.transform(M); me = bpy.data.meshes.new('t'); b2.to_mesh(me); b2.free(); bm.from_mesh(me)


def losa(nombre, detalle):
    bm = bmesh.new(); (cx, cy), _ = PENA; X0, X1, Y0, Y1 = -1.52, 2.58, -1.50, 1.50; k = 0
    if detalle:
        # hilera perimetral: es lo único que se ve; el centro lo tapa el peñasco
        def fila(a, b, n, fijo, ancho, eje):
            nonlocal k
            pts = np.linspace(a, b, n + 1); pts[1:-1] += np.random.default_rng(k + 3).uniform(-.07, .07, n - 1)
            for p, q in zip(pts[:-1], pts[1:]):
                k += 1; L = q - p - .008; h = LOSA * (1 + .05 * math.sin(k * 5)); c = (p + q) / 2
                sillar(bm, (L, ancho, h) if eje == 'x' else (ancho, L, h), Matrix.Translation((c, fijo, h / 2) if eje == 'x' else (fijo, c, h / 2)), .012, k)
        w = .46
        fila(X0, X1, 6, Y0 + w / 2, w, 'x'); fila(X0, X1, 6, Y1 - w / 2, w, 'x'); fila(Y0 + w + .008, Y1 - w - .008, 3, X0 + w / 2, w, 'y'); fila(Y0 + w + .008, Y1 - w - .008, 3, X1 - w / 2, w, 'y')
    else: sillar(bm, (X1 - X0, Y1 - Y0, LOSA), Matrix.Translation(((X0 + X1) / 2, 0, LOSA / 2)), 0)
    px, py, an, fo = PLACA; R = Matrix.Translation((px, py, .0)) @ Matrix.Rotation(math.radians(-13), 4, 'Y'); H = .34
    # marco: cuatro piezas con la placa rehundida
    if detalle:
        g = .085; bi = .012; z1 = .16 + .06; b2 = bmesh.new(); uv = b2.loops.layers.uv.new('UVMap'); anillos = []
        for hx, hy, z in ((fo / 2, an / 2, z1 - H), (fo / 2, an / 2, z1 - bi), (fo / 2 - bi, an / 2 - bi, z1), (fo / 2 - g + .006, an / 2 - g + .006, z1), (fo / 2 - g, an / 2 - g, z1 - .006), (fo / 2 - g, an / 2 - g, z1 - .03)):
            anillos.append([b2.verts.new((x * hx, y * hy, z)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for A, B in zip(anillos[:-1], anillos[1:]):
            for i in range(4): b2.faces.new((A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]))
        b2.normal_update()
        for f in b2.faces:
            n = f.normal; k_ = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops: p = l.vert.co; q = {0: (p.y, p.z), 1: (p.x, p.z), 2: (p.x, p.y)}[k_]; l[uv].uv = (q[0] / 1.1, q[1] / 1.1)
        b2.transform(R); me = bpy.data.meshes.new('t'); b2.to_mesh(me); b2.free(); bm.from_mesh(me)
    else: sillar(bm, (fo, an, H), R @ Matrix.Translation((0, 0, .16 - H / 2 + .045)), 0)
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free(); o = malla_ob(nombre, me); me.materials.append(cantera)
    for p in me.polygons: p.use_smooth = True
    m = o.modifiers.new('w', 'WEIGHTED_NORMAL'); m.keep_sharp = True; m.weight = 100
    e = malla_ob(nombre.replace('losa', 'placa'), bpy.data.meshes.new('placa')); g = .08
    q = [R @ Vector((x, y, .16 + (.045 if detalle else .052))) for x, y in ((-fo / 2 + g, an / 2 - g), (-fo / 2 + g, -an / 2 + g), (fo / 2 - g, -an / 2 + g), (fo / 2 - g, an / 2 - g))]
    e.data.from_pydata([tuple(v) for v in q], [], [(0, 1, 2, 3)]); L = e.data.uv_layers.new(name='UVMap')
    # se lee desde el poniente mirando al oriente: el norte queda a la izquierda
    for l, t in zip(L.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = t
    e.data.materials.append(placa); return o, e


losa('baja_losa', True); losa('lejos_losa', False)
bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/atlas.blend', compress=True)
for o in bpy.data.objects: o.data.calc_loop_triangles(); print(o.name, len(o.data.loop_triangles))
