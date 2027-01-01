"""Mallas ligeras de la batea:  blender -b -P silueta.py -- <pieza> <carpeta> <radio> <gajos> [triángulos cerca]
Cientos de frutas sueltas no se dejan reducir: salen astillas. De cerca, la fruta es un paño visto desde arriba (altura por punto, como un relieve) y el cuenco una
superficie de revolución; de lejos, dos discos. Relevan a baja_<pieza> y lejos_<pieza>, así que va después de ../constructores/baja.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
from tarascas import perfil
i = sys.argv.index('--') + 1; n, sal, R, G = sys.argv[i:i + 4]; R = float(R); G = int(G); CERCA = int((sys.argv[i + 4:] or [9600])[0]); bpy.ops.wm.open_mainfile(filepath=f'{sal}/baja_{n}.blend')
with bpy.data.libraries.load(f'{sal}/altap_{n}.blend') as (de, a): a.objects = ['alta_' + n]
ar = bvh(a.objects[0]); [bpy.data.objects.remove(bpy.data.objects[p + n]) for p in ('lejos_', 'baja_')]


def malla(nombre, vs, fs, uv):
    me = bpy.data.meshes.new(nombre); me.from_pydata(vs, [], fs); me.update(); L = me.uv_layers.new(name='UVMap'); [setattr(L.data[l.index], 'uv', uv(l.vertex_index, V(vs[l.vertex_index]))) for l in me.loops]; [setattr(p, 'use_smooth', True) for p in me.polygons]
    o = malla_ob(nombre, me); o['cara'] = [0., 0., 99.]; o['manos'] = [0., 0., 99.] * 2; return o


# ---- cerca
P = .0115; m = round(1.9 / P); H = {}
for x in range(-m, m + 1):
    for y in range(-m, m + 1):
        q = math.hypot(x, y) * P
        if q > 1.9: continue
        h = ar.ray_cast(V((x * P, y * P, 9)), V((0, 0, -1)))[0]
        if h and h.z > (.44 if q < 1.6 else .24): H[x, y] = h.z
for _ in range(2): H = {k: (z * 4 + sum(H.get((k[0] + a, k[1] + b), z) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))) / 8 for k, z in H.items()}
ks = {k: j for j, k in enumerate(H)}; fs = [(ks[x, y], ks[x + 1, y], ks[x + 1, y + 1], ks[x, y + 1]) for x, y in ks if (x + 1, y) in ks and (x, y + 1) in ks and (x + 1, y + 1) in ks]; o = malla('baja_' + n, [(x * P, y * P, z) for (x, y), z in H.items()], fs, lambda _, p: (.25 + p.x * .12, .5 + p.y * .12))
A = [(.001, None), (.35, None), (.7, None), (.98, None), (1.2, None), (1.36, None), (1.47, None), (1.54, None), (1.60, .42), (1.632, .485), (1.60, .545)]; A = [(r, perfil(r) - .024 if z is None else z) for r, z in A]; g = 44; arco = [0.]
for (r0, z0), (r1, z1) in zip(A, A[1:]): arco.append(arco[-1] + math.hypot(r1 - r0, z1 - z0))
vs = [(math.sin(t) * r, -math.cos(t) * r, z) for r, z in A for t in (2 * math.pi * j / g for j in range(g))]; fs = [(i * g + j, (i + 1) * g + j, (i + 1) * g + (j + 1) % g, i * g + (j + 1) % g) for i in range(len(A) - 1) for j in range(g)]
c = malla('cuenco', vs, fs, lambda i, p: (.75 + arco[i // g] * .12 * math.sin(2 * math.pi * (i % g) / g), .5 - arco[i // g] * .12 * math.cos(2 * math.pi * (i % g) / g)))
o.data.calc_loop_triangles(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = (CERCA - 2 * len(fs)) / len(o.data.loop_triangles); d.use_collapse_triangulate = True; aplica(o); b = bmesh.new(); b.from_mesh(o.data); vistos = set(); islas = []
for v in b.verts:      # solo el paño principal: sin islas ni cuellos de un vértice, que atoran el despliegue
    if v in vistos: continue
    pila = [v]; vistos.add(v); isla = []
    while pila: x = pila.pop(); isla.append(x); y = [e.other_vert(x) for e in x.link_edges]; y = [z for z in y if z not in vistos]; vistos.update(y); pila += y
    islas.append(isla)
islas.sort(key=len); bmesh.ops.delete(b, geom=[v for i in islas[:-1] for v in i], context='VERTS'); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-4)
for _ in range(4): bmesh.ops.delete(b, geom=[v for v in b.verts if not v.is_manifold or len(v.link_faces) < 2], context='VERTS')
bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(o.data); b.free(); estira(o)
def densidad(o): me = o.data; me.calc_loop_triangles(); u = me.uv_layers[0].data; return math.sqrt(sum(abs((u[t.loops[1]].uv - u[t.loops[0]].uv).cross(u[t.loops[2]].uv - u[t.loops[0]].uv)) / 2 for t in me.loop_triangles) / sum(t.area for t in me.loop_triangles))
k = densidad(c) / densidad(o) * 1.15; print('ESCALA UV', k)
for q in o.data.uv_layers[0].data: q.uv = q.uv * k      # misma finura que el cuenco, un poco más
bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(o.data); b.free(); print('BAJA', o.name, len(o.data.polygons), len(o.data.vertices))
# ---- lejos
vs, fs, uv = [], [], []; K = [0, .3, .56, .78, .93, 1]
for lado in (1, -1):      # dos discos: arriba y abajo
    b0 = len(vs)
    for k in K:
        for j in range(G):
            t = 2 * math.pi * j / G; x, y = math.sin(t) * R * k, -math.cos(t) * R * k; hs = [ar.ray_cast(V((x * f, y * f, lado * 9)), V((0, 0, -lado)))[0] for f in (1, .97, .94)]; h = [q.z for q in hs if q]; vs.append((x, y, (sum(h) / len(h) if h else .45) if k < 1 else .47)); uv.append((.25 + (0 if lado > 0 else .5) + .24 * k * math.sin(t), .5 - .24 * k * math.cos(t)))
    for i in range(len(K) - 1):
        for j in range(G):
            p, q = b0 + i * G + j, b0 + i * G + (j + 1) % G; r, s = p + G, q + G
            for f in ([(p, r, s)] if i == 0 else [(p, r, s), (p, s, q)]): fs.append(f if lado > 0 else f[::-1])
malla('lejos_' + n, vs, fs, lambda i, p: uv[i]); bpy.data.objects.remove(a.objects[0]); print('SILUETA', n, len(fs)); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/baja_{n}.blend', compress=True)
