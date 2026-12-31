"""Poste de luz de colonia: blender -b -P poste.py -- <poste.glb>
Todo se escribe en ejes del visor (x, y arriba, z), en metros. Respeta las cotas de formaPoste():
fuste de 7.7, cruceta de 1.05 a 7.35, luminaria en x=1.87 a 6.7 y cables a
(±.45, 7.35, 0), (0, 7.5, 0) y (.1, 6.1, 0). Sin texturas ni UV, una sola malla."""
import sys, math
import bpy, bmesh
from mathutils import Vector, Matrix

fin = sys.argv[-1]
MATS = {  # color sRGB, metal, rugosidad, brillo propio
    'concreto': ('b9b2a6', 0, .92, 0), 'madera': ('7d6c57', 0, .88, 0), 'metal': ('9da2a4', .75, .48, 0),
    'ceramica': ('6e3a26', 0, .22, 0), 'transformador': ('8c9691', .1, .5, 0), 'lampara': ('ffffff', 0, .35, 1.4)}
IDX = {n: i for i, n in enumerate(MATS)}
bm = bmesh.new()
radio = lambda y: .15 - .065 * y / 7.7      # el fuste se adelgaza hacia arriba


def cara(vs, m, suave=True):
    f = bm.faces.new(vs); f.material_index = IDX[m]; f.smooth = suave


def tubo(pts, radios, lados, m, tapas=(1, 1), giro=0, aplasta=1):
    """Anillos perpendiculares a la ruta; radio 0 cierra en punta."""
    pts = [Vector(p) for p in pts]; an = []; ref = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if ref is None: ref = t.orthogonal().normalized() if abs(t.y) < .9 else Vector((1, 0, 0))
        u = (ref - t * ref.dot(t)).normalized(); ref = u; w = t.cross(u)
        an.append([bm.verts.new(p + (u * math.cos(a) + w * aplasta * math.sin(a)) * radios[i]) for a in (giro + 2 * math.pi * k / lados for k in range(lados))])
    for a, b in zip(an, an[1:]):
        for k in range(lados): cara((a[k], a[(k + 1) % lados], b[(k + 1) % lados], b[k]), m)
    if tapas[0]: cara(an[0][::-1], m)
    if tapas[1]: cara(an[-1], m)


def eje(o, d, perfil, lados, m, tapas=(1, 1), giro=0):
    """Pieza torneada: perfil = (distancia sobre el eje, radio)."""
    o, d = Vector(o), Vector(d).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); an = []
    for s, r in perfil: an.append([bm.verts.new(o + d * s + (u * math.cos(a) + w * math.sin(a)) * r) for a in (giro + 2 * math.pi * k / lados for k in range(lados))])
    for a, b in zip(an, an[1:]):
        for k in range(lados): cara((a[k], a[(k + 1) % lados], b[(k + 1) % lados], b[k]), m)
    if tapas[0]: cara(an[0][::-1], m)
    if tapas[1]: cara(an[-1], m)


def bloque(c, t, m, bisel=0, ang=0):
    """Caja girada `ang` en el plano xy, con chaflán opcional."""
    b2 = bmesh.new(); bmesh.ops.create_cube(b2, size=1, matrix=Matrix.Diagonal((*t, 1)))
    if bisel: bmesh.ops.bevel(b2, geom=list(b2.edges), offset=bisel, segments=1, affect='EDGES')
    M = Matrix.Translation(c) @ Matrix.Rotation(ang, 4, 'Z'); de = {v: bm.verts.new(M @ v.co) for v in b2.verts}
    for f in b2.faces: cara([de[v] for v in f.verts], m)
    b2.free()


def cincho(y, alto=.045):
    r = radio(y); eje((0, y - alto / 2, 0), (0, 1, 0), ((0, r - .004), (0, r + .009), (alto, r + .009)), 10, 'metal', (0, 0), math.pi / 10)


# --- fuste: va .3 bajo el piso y remata con chaflán
eje((0, 0, 0), (0, 1, 0), ((-.3, radio(-.3)), (7.68, radio(7.68)), (7.7, .068)), 10, 'concreto', (0, 1), math.pi / 10)
# --- cruceta con sus tornapuntas y placas
bloque((0, 7.35, 0), (1.05, .09, .09), 'madera', .010)
for s in (-1, 1):
    a, b = Vector((s * .36, 7.312, .051)), Vector((s * .055, 6.98, .078)); d = b - a
    bloque((a + b) / 2, (d.length, .032, .008), 'metal', 0, math.atan2(d.y, d.x))
    bloque((0, 7.35, s * .092), (.105, .125, .014), 'metal')
# --- aisladores de remate: el cable sale por su eje a cada lado
REM = ((0, .024), (.032, .045), (.070, .021), (.120, .034))
for x, y, z0 in ((-.45, 7.35, .043), (.45, 7.35, .043), (0, 7.5, .080)):
    for s in (-1, 1): eje((x, y, s * z0), (0, 0, s), REM, 5, 'ceramica', (0, 1), math.pi / 2)
# --- carrete de baja tensión: la garganta queda en x=.1
bloque((.120, 6.155, 0), (.085, .008, .034), 'metal'); bloque((.120, 6.045, 0), (.085, .008, .034), 'metal')
eje((.132, 6.052, 0), (0, 1, 0), ((0, .040), (.048, .024), (.096, .040)), 6, 'ceramica', (0, 0))
# --- transformador de bote colgado del lado contrario a la luminaria
tx, ty, tr = -.345, 6.02, .195
eje((tx, ty, 0), (0, 1, 0), ((0, tr - .022), (.022, tr), (.585, tr), (.585, tr + .014), (.612, tr + .014), (.655, tr * .45)), 12, 'transformador')
for y in (6.16, 6.50): bloque((-.125, y, 0), (.09, .05, .10), 'metal')
cincho(6.16); cincho(6.50)
for z in (-.085, .085):
    eje((tx, ty + .625, z), (z * -1.2, 1, z * 3.2), ((0, .038), (.060, .034), (.135, .013)), 5, 'ceramica', (0, 1))
# --- brazo curvo con cincho y luminaria de cabeza de cobra
bloque((.092, 6.29, 0), (.022, .15, .085), 'metal')
tubo(((.075, 6.30, 0), (.36, 6.475, 0), (.80, 6.625, 0), (1.25, 6.700, 0), (1.62, 6.722, 0)), (.030, .030, .028, .026, .025), 5, 'metal', (0, 0))
SEC = ((1.575, .034, .030, .030), (1.70, .092, .056, .040), (1.95, .112, .066, .043), (2.10, .082, .045, .040), (2.155, .035, .014, .026)); an = []
for x, an_z, sube, baja in SEC:      # sección: lomo redondo y vientre plano
    an.append([bm.verts.new(Vector((x, 6.70 + dy, dz))) for dz, dy in ((an_z, -baja * .55), (an_z * .82, sube * .55), (an_z * .34, sube), (-an_z * .34, sube), (-an_z * .82, sube * .55), (-an_z, -baja * .55), (0, -baja))])
for a, b in zip(an, an[1:]):
    for k in range(7): cara((a[k], a[(k + 1) % 7], b[(k + 1) % 7], b[k]), 'metal')
cara(an[0][::-1], 'metal'); cara(an[-1], 'metal')
an = [[bm.verts.new((1.87 + sx * lx, y, sz * lz)) for sx, sz in ((1, .5), (.72, 1), (-.72, 1), (-1, .5), (-1, -.5), (-.72, -1), (.72, -1), (1, -.5))] for y, lx, lz in ((6.676, .22, .080), (6.634, .175, .052))]
for a, b in zip(an, an[1:]):
    for k in range(8): cara((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]), 'lampara')
cara(an[-1], 'lampara')
eje((1.80, 6.755, 0), (0, 1, 0), ((0, .030), (.050, .026)), 6, 'metal', (0, 1))      # fotocelda
# --- bajante con mufa, pegada al fuste
g = math.radians(118); q = lambda y, m=.030: (math.cos(g) * (radio(y) + m), y, math.sin(g) * (radio(y) + m)); f = Vector((math.cos(g), 0, math.sin(g)))
tubo((q(-.1), q(5.62)), (.024, .024), 6, 'metal', (0, 0))
p = Vector(q(5.60)); tubo((p, p + Vector((0, .090, 0)) + f * .025, p + Vector((0, .070, 0)) + f * .115), (.034, .046, .036), 6, 'metal', (0, 1))
for y in (1.9, 4.4): bloque(q(y, .024), (.066, .030, .064), 'metal')      # abrazaderas

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for v in bm.verts: v.co = Vector((v.co.x, -v.co.z, v.co.y))
bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY')
for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(80 if e.link_faces[0].material_index == IDX['ceramica'] else 48)
bpy.ops.wm.read_factory_settings(use_empty=True); me = bpy.data.meshes.new('poste'); bm.to_mesh(me); bm.free()
lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))
for n, (h, k, r, e) in MATS.items():
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; m.use_backface_culling = True
    b.inputs['Base Color'].default_value = (*lin(h), 1); b.inputs['Metallic'].default_value = k; b.inputs['Roughness'].default_value = r
    if e: b.inputs['Emission Color'].default_value = (1, .93, .80, 1); b.inputs['Emission Strength'].default_value = e
    me.materials.append(m)
o = bpy.data.objects.new('poste', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60; bpy.ops.object.modifier_apply(modifier='w')
cu = {n: 0 for n in MATS}
for p_ in me.polygons: cu[list(MATS)[p_.material_index]] += 1
print('POSTE', len(me.polygons), cu)
bpy.ops.export_scene.gltf(filepath=fin, export_format='GLB', export_yup=True, export_animations=False, export_normals=True, export_texcoords=False, export_attributes=False, export_vertex_color='NONE', use_selection=True)
