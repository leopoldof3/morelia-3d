"""Hornea las tarjetas del follaje: junta ramitos de Poly Haven (CC0) en un cuadro de 2 × 2 y lo retrata de frente.
blender -b -P racimos.py -- FUENTES TRABAJO capa   →  TRABAJO/racimo_<capa>_{luz,nor}.png   (luz = tono de la hoja por su sombra propia; A = recorte)"""
import bpy, math, os, random, sys
from mathutils import Euler, Matrix, Vector
FUENTES, T, CAPA = sys.argv[sys.argv.index('--') + 1:]
R = random.Random(CAPA); G = R.gauss; TAU = math.tau
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
RAMITOS = {'tree_small_02': ['tree_small_02_leaves_%s_LOD0' % c for c in 'abc'], 'island_tree_02': ['island_tree_leaves_%s_LOD0' % c for c in 'abc'], 'jacaranda_tree': ['jacaranda_tree_leaves_%s_LOD0' % c for c in 'cde']}

def acabado(m, pase, tono=1):
    """Emisión pura: el tono con su oclusión, o la normal vista por la cámara."""
    n = bpy.data.materials.new(m.name + pase) if m else bpy.data.materials.new('liso' + pase); n.use_nodes = True
    a, l = n.node_tree.nodes, n.node_tree.links
    a.clear(); sal = a.new('ShaderNodeOutputMaterial'); e = a.new('ShaderNodeEmission'); mezcla = a.new('ShaderNodeMixShader'); hueco = a.new('ShaderNodeBsdfTransparent')
    l.new(hueco.outputs[0], mezcla.inputs[1]); l.new(e.outputs[0], mezcla.inputs[2]); l.new(mezcla.outputs[0], sal.inputs[0]); mezcla.inputs[0].default_value = 1
    fotos = {k: next((x for x in bpy.data.images if m and x.name.startswith(m.name.replace('branches', 'branch') if 'small' in m.name else m.name) and k in x.name), None) for k in ('diff', 'alpha')}
    def foto(k):
        f = a.new('ShaderNodeTexImage'); f.image = fotos[k]
        if k == 'alpha': f.image.colorspace_settings.name = 'Non-Color'
        return f.outputs[0]
    if fotos['alpha']: l.new(foto('alpha'), mezcla.inputs[0])
    if pase == 'nor':
        g = a.new('ShaderNodeNewGeometry'); v = a.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'; v.inputs[1].default_value = v.inputs[2].default_value = (.5, .5, .5)
        l.new(g.outputs['Normal'], v.inputs[0]); l.new(v.outputs[0], e.inputs[0]); return n
    o = a.new('ShaderNodeAmbientOcclusion'); o.samples = 6; o.inputs['Distance'].default_value = .5; o.inputs['Color'].default_value = (tono,) * 3 + (1,)
    if fotos['diff']:
        gris = a.new('ShaderNodeRGBToBW'); l.new(foto('diff'), gris.inputs[0]); k = a.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = tono
        l.new(gris.outputs[0], k.inputs[0]); l.new(k.outputs[0], o.inputs['Color'])
    azar = a.new('ShaderNodeObjectInfo'); q = a.new('ShaderNodeMapRange'); q.inputs['To Min'].default_value = .72; q.inputs['To Max'].default_value = 1.28
    l.new(azar.outputs['Random'], q.inputs[0]); l.new(o.outputs[0], e.inputs[0]); l.new(q.outputs[0], e.inputs[1])
    return n

def trae(k):
    with bpy.data.libraries.load(f'{FUENTES}/{k}/{k}.blend') as (de, a): a.objects = [n for n in de.objects if n in RAMITOS[k]]
    for o in a.objects:
        # Tallo en el origen, a lo largo de +Y y de un metro
        o.modifiers.clear(); v = [x.co for x in o.data.vertices]; y0 = min(p.y for p in v); pie = [p for p in v if p.y < y0 + .02 * o.dimensions.y] or v
        c = sum(pie, Vector()) / len(pie); o.data.transform(Matrix.Scale(1 / (max(p.y for p in v) - y0), 4) @ Matrix.Translation(-c)); o.matrix_world = Matrix()
    return list(a.objects)
def pon(o, p, giro, e):
    q = bpy.data.objects.new('r', o.data); q.matrix_world = Matrix.Translation(p) @ giro.to_matrix().to_4x4() @ Matrix.Diagonal((*(e if hasattr(e, '__len__') else (e,) * 3), 1)); S.collection.objects.link(q); return q
def malla(nombre, verts, caras):
    m = bpy.data.meshes.new(nombre); m.from_pydata(verts, [], caras); m.materials.append(None); return bpy.data.objects.new(nombre, m)
def vara(a, b, r):
    d = (b - a); u = d.cross(Vector((0, 0, 1))).normalized() * r; w = d.cross(u).normalized() * r
    o = malla('vara', [a + u, a + w, a - u, a - w, b + u * .5, b + w * .5, b - u * .5, b - w * .5], [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)]); o.name = 'vara'; S.collection.objects.link(o)
def bolas(seg=6, aro=4): bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=aro, radius=1); o = bpy.context.object; S.collection.objects.unlink(o); o.data.materials.append(None); return o

def ramal(n, l):
    """Ramas delgadas y torcidas que suben desde el pie de la tarjeta."""
    for i in range(n):
        a = math.pi / 2 + (i - (n - 1) / 2) * .62; p = Vector((0, -.45, -.05)); k = R.uniform(-.25, .25)
        for j in range(5): a += k + G(0, .12); q = p + Vector((math.cos(a), math.sin(a), 0)) * l / 3.2; vara(p, q, .012 - j * .0018); p = q
def orilla(a, k): return 1 + .2 * math.sin(a * 2 + k) + .14 * math.sin(a * 3 + 2.1 * k) + .1 * math.sin(a * 5 + k * 3)
if CAPA in ('fresno', 'laurel'):
    # Rama que se abre desde el pie de la tarjeta; los ramitos salen de ella hacia fuera
    tipos = trae('tree_small_02') if CAPA == 'fresno' else trae('island_tree_02'); talla = .4 if CAPA == 'fresno' else .42
    for i in range(104 if CAPA == 'fresno' else 92):
        a = R.random() * TAU; d = .8 * R.random() ** .6 * orilla(a, 1.3 if CAPA == 'fresno' else 4) * .78; p = Vector((math.cos(a) * d, math.sin(a) * d, G(0, .13)))
        pon(R.choice(tipos), p, Euler((G(.25, .45), G(0, .5), a - math.pi / 2 + G(0, .55)), 'XYZ'), talla * R.uniform(.75, 1.15))
    ramal(5, .6)
elif CAPA == 'ralo':
    # Follaje colgante y suelto
    tipos = trae('island_tree_02') + trae('tree_small_02')[:2]
    for i in range(92):
        x = R.uniform(-.84, .84); y = R.uniform(-.5, .98) * math.sqrt(max(0, 1 - x * x)); hueco = math.sin(x * 7 + 1) * math.cos(y * 5 + x * 3)
        if hueco < -.45: continue
        pon(R.choice(tipos), Vector((x, y, G(0, .15))), Euler((G(0, .4), G(0, .6), math.pi + G(0, .5) - x * .7), 'XYZ'), (.34 * R.uniform(.8, 1.2), .46 * R.uniform(.8, 1.25), .4))
    ramal(5, .6)
elif CAPA == 'flor':
    # Panículas de jacaranda: campanas chicas en racimos cónicos
    campana = bolas(7, 5)
    for i in range(66):
        a = R.random() * TAU; d = .92 * R.random() ** .55 * orilla(a, 2.4) * .84; c = Vector((math.cos(a) * d, math.sin(a) * d, G(0, .15))); eje = Vector((math.cos(a) * .5, math.sin(a) * .5 + .3, G(0, .5))).normalized()
        for j in range(26):
            t = j / 26; r = .085 * (1 - t * .75); b = j * 2.4; u = eje.orthogonal().normalized(); w = eje.cross(u)
            p = c + eje * (t * .26 - .1) + (u * math.cos(b) + w * math.sin(b)) * r; q = (p - c - eje * .02).normalized()
            pon(campana, p, q.to_track_quat('Y', 'Z').to_euler(), (.0165, .032, .0165))
    ramal(6, .7)
elif CAPA == 'cipres':
    tipos = trae('jacaranda_tree')
    for i in range(210):
        x = G(0, .33); y = R.uniform(-.92, .62); an = .62 * (1 - max(0, y) * .7)
        if abs(x) > an: continue
        pon(R.choice(tipos), Vector((x, y, G(0, .12))), Euler((G(0, .35), G(0, .8), -x * .75 + G(0, .2)), 'XYZ'), (.15 * R.uniform(.8, 1.2), .4 * R.uniform(.7, 1.15), .16))
elif CAPA == 'palma':
    # Una hoja pinnada de pie a punta
    vara(Vector((0, -1, 0)), Vector((0, .8, 0)), .013)
    for i in range(74):
        t = (i // 2) / 36; s = -1 if i % 2 else 1; y = -.88 + 1.62 * t; l = .7 * math.sin(math.pi * min(1, .16 + .84 * (1 - t) ** .8)) ** .7 + .05; a = .5 + .85 * t + G(0, .05); d = Vector((s * math.cos(a), math.sin(a), G(0, .16) - .1)); n = Vector((-d.y, d.x, 0)) * .017
        b = Vector((0, y, 0)); m = b + d * l * .5 + Vector((0, 0, .02)); f = b + d * l + Vector((0, -.05 * l, -.05))
        S.collection.objects.link(malla('foliolo', [b - n * .5, b + n * .5, m - n, m + n, f], [(0, 1, 3, 2), (2, 3, 4)]))
elif CAPA == 'tupido':
    # Carpeta de hojas que se repite sin costura
    tipos = trae('tree_small_02')
    for i in range(330):
        x, y, z, g, o, e = R.uniform(-1, 1), R.uniform(-1, 1), G(0, .1), Euler((G(.5, .5), G(0, .5), R.random() * TAU), 'XYZ'), R.choice(tipos), .3 * R.uniform(.8, 1.2)
        for dx in (-2, 0, 2):
            for dy in (-2, 0, 2):
                if abs(x + dx) < 1.35 and abs(y + dy) < 1.35: pon(o, Vector((x + dx, y + dy, z)), g, e)

cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2; C = bpy.data.objects.new('c', cam); C.location = (0, 0, 6); S.collection.objects.link(C); S.camera = C
S.render.engine = 'CYCLES'; S.cycles.samples = 36; S.cycles.use_denoising = False; S.cycles.transparent_max_bounces = 40; S.cycles.max_bounces = 0; S.cycles.pixel_filter_type = 'BOX'
S.render.resolution_x = S.render.resolution_y = 1024; S.render.film_transparent = True; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_depth = '16'; S.render.image_settings.color_mode = 'RGBA'; S.render.threads_mode = 'FIXED'; S.render.threads = 4
mallas = {o.data for o in S.objects if o.type == 'MESH'}; propios = {m: [s for s in m.materials] for m in mallas}
for pase in ('luz', 'nor'):
    hechos = {}
    for m, ms in propios.items():
        for i, x in enumerate(ms):
            tono = .16 if m.name.startswith('vara') else .5
            k = (x, tono if not x else 0)
            if k not in hechos: hechos[k] = acabado(x, pase, tono if not x else 1)
            m.materials[i] = hechos[k]
    S.render.filepath = f'{T}/racimo_{CAPA}_{pase}.png'; bpy.ops.render.render(write_still=True)
