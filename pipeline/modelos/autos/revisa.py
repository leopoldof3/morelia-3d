"""Hojas de revisión: blender -b -P revisa.py -- archivo.glb salida.png vehículo [vistas...]"""
import bpy, math, sys, os, tempfile, numpy as np
from mathutils import Vector as V3
glb, salida, nombre, *vistas = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
for o in list(bpy.data.objects):
    if o.name != nombre: bpy.data.objects.remove(o)
o = bpy.data.objects[nombre]
TINTE = dict(sedan=(.20, .23, .26), compacto=(.07, .16, .30), pickup=(.62, .64, .65), combi=(.03, .22, .07), camion=(.03, .12, .42), moto=(.5, .03, .02), suv=(.25, .03, .03), vocho=(.10, .28, .30)).get(nombre.split('_')[0], (.7, .7, .7))
import json, struct
B = open(glb, 'rb').read(); BASE = {m['name']: m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1]) for m in json.loads(B[20:20 + struct.unpack('<I', B[12:16])[0]])['materials']}
for m in bpy.data.materials:
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    if b and m.name.startswith('tinte'): b.inputs['Base Color'].default_value = (*TINTE, 1)
    if b and m.name.startswith('ropa'): b.inputs['Base Color'].default_value = (.12, .2, .28, 1)
    if b and m.name.split('.')[0] in ('vidrio', 'mica') and '_' not in nombre:
        b.inputs['Alpha'].default_value = .35 if m.name.startswith('vidrio') else .1; m.surface_render_method = 'BLENDED'
    elif b:   # oclusión horneada
        nt = m.node_tree; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = o.data.color_attributes[0].name; sp = nt.nodes.new('ShaderNodeSeparateColor'); mx = nt.nodes.new('ShaderNodeVectorMath')
        mx.operation = 'SCALE'; mx.inputs[0].default_value = (b.inputs['Base Color'].default_value if m.name.split('.')[0] in ('tinte', 'ropa') else BASE[m.name.split('.')[0]])[:3]; nt.links.new(at.outputs['Color'], sp.inputs[0]); nt.links.new(sp.outputs[0], mx.inputs['Scale']); nt.links.new(mx.outputs[0], b.inputs['Base Color'])
s = bpy.context.scene
s.render.engine = 'BLENDER_EEVEE'; s.eevee.taa_render_samples = 24
s.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
nt = w.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); r = nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], r.inputs[0]); nt.links.new(r.outputs[0], bg.inputs[0])
r.color_ramp.elements[0].color = (.30, .29, .27, 1); r.color_ramp.elements[0].position = 0
r.color_ramp.elements[1].color = (.22, .42, .85, 1); r.color_ramp.elements[1].position = .7
e = r.color_ramp.elements.new(.04); e.color = (.9, .93, 1, 1)
bg.inputs[1].default_value = .7
sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sol.data.energy = 3.2; sol.data.angle = .02
sol.rotation_euler = (math.radians(42), math.radians(18), math.radians(25)); s.collection.objects.link(sol)
bpy.ops.mesh.primitive_plane_add(size=200); p = bpy.context.object; m = bpy.data.materials.new('piso'); m.use_nodes = True
b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (.16, .16, .165, 1); b.inputs['Roughness'].default_value = .9; p.data.materials.append(m)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam
L, H = o.dimensions.x, o.dimensions.z
c = V3((0, 0, H * .47)); D = L * 2.3 if L > 3 else 5.2
# vista: (rumbo en grados desde el frente hacia la derecha del vehículo, elevación, distancia, focal)
T = dict(frente34=(38, 14, D, 50), atras34=(142, 16, D, 50), lado=(90, 4, D * 1.15, 50), lado_izq=(-90, 4, D * 1.15, 50), frente=(0, 8, D, 50), atras=(180, 8, D, 50),
         arriba=(50, 45, 25, 280 if L < 3 else 135 if L < 6 else 78), arriba_atras=(140, 45, 25, 280 if L < 3 else 135 if L < 6 else 78), izq34=(-38, 14, D, 50), planta=(90, 88, D * 1.2, 50), lejos=(50, 45, 25, 35),
         faro=(22, 14, D * .42, 85), costado=(75, 10, D * .5, 60),
         cerca=(30, 12, D * .55, 50), cerca_atras=(150, 14, D * .55, 50))
W, HH = (900, 560) if len(vistas) != 1 else (1500, 950)
s.render.resolution_x, s.render.resolution_y = W, HH
ims = []
for v in vistas:
    a, el, d, foc = T[v]; a, el = math.radians(a), math.radians(el)
    q = c + V3((math.cos(a) * math.cos(el), -math.sin(a) * math.cos(el), math.sin(el))) * d
    cam.location = q; cam.data.lens = foc; cam.rotation_euler = (c - q).to_track_quat('-Z', 'Y').to_euler()
    f = os.path.join(tempfile.gettempdir(), f'rev_{os.getpid()}.png'); s.render.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f, check_existing=False); A = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(A); ims.append(A.reshape(HH, W, 4)); bpy.data.images.remove(im); os.remove(f)
while len(ims) % 2 and len(ims) > 1: ims.append(np.ones_like(ims[0]))
filas = [np.hstack(ims[i:i + 2]) for i in range(0, len(ims), 2)][::-1] if len(ims) > 1 else ims
A = np.vstack(filas); im = bpy.data.images.new('hoja', A.shape[1], A.shape[0]); im.pixels.foreach_set(A.ravel()); im.filepath_raw = salida; im.file_format = 'PNG'; im.save()
