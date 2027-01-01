"""Etapa 4: blender -b -P anima.py -- <carpeta> [persona ...]  -> gente.glb con esqueletos, un solo clip a 30 cuadros y los tres niveles
Con MIRA=archivo.png no exporta: retrata a la primera persona en varias poses.
Cuadros: 0-31 un ciclo de paso, desde que cae el talón izquierdo; 32-39 de pie, cuatro poses con sus dos extremos; 40-45 sentada, tres poses."""
import sys, os, math; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Matrix
from cuerpos import HUESOS, I, LADOS, PADRE, coords, suave
ORDEN = ('joven', 'mayor', 'senora', 'muchacha', 'senor', 'abuela', 'nino', 'estudiante'); PASO, PIE, SENTADO = 32, 8, 6; ASIENTO = .477
sal, *cuales = sys.argv[sys.argv.index('--') + 1:]; cuales = cuales or ORDEN
# zancada en estaturas (dos pasos), inclinación del tronco, vaivén de brazos, cuánto se abren los brazos y los pies, y qué llevan las manos
ANDAR = dict(joven=(.80, 3, 21, 8, 7, ''), mayor=(.66, 8, 13, 10, 10, ''), senora=(.72, 3, 15, 11, 6, 'bolsa'), muchacha=(.78, 2, 18, 9, 4, ''), senor=(.74, 2, 17, 13, 11, ''), abuela=(.60, 9, 4, 10, 7, 'rebozo'), nino=(.86, 4, 26, 10, 5, ''), estudiante=(.82, 5, 17, 11, 4, ''))
r_ = math.radians
def Rx(a): c, s = math.cos(r_(a)), math.sin(r_(a)); return np.array(((1, 0, 0), (0, c, -s), (0, s, c)))
def Ry(a): c, s = math.cos(r_(a)), math.sin(r_(a)); return np.array(((c, 0, s), (0, 1, 0), (-s, 0, c)))
def Rz(a): c, s = math.cos(r_(a)), math.sin(r_(a)); return np.array(((c, -s, 0), (s, c, 0), (0, 0, 1)))
def uni(v): return v / np.linalg.norm(v)
def eje(u, a): return np.array(Matrix.Rotation(r_(a), 3, u.tolist()))
def marco(d, h): d = uni(d); h = uni(h - d * (h @ d)); return np.c_[d, h, np.cross(d, h)]
X = np.array((1., 0, 0)); ABAJO = np.array((0, 0, -1.)); FRENTE = np.array((0, -1., 0))


class Pose:
    """Rotaciones de cada hueso en el mundo; las posiciones salen de la cadena"""
    def __init__(s, J, raiz, pelvis): s.J = J; s.S = {}; s.R = {'pelvis': pelvis}; s.p = {'pelvis': J['pelvis'] + raiz}
    def gira(s, h, R): a = PADRE[h]; s.p[h] = s.p[a] + s.R[a] @ (s.J[h] - s.J[a]); s.R[h] = R
    def en(s, h): a = PADRE[h]; return s.p[a] + s.R[a] @ (s.J[h] - s.J[a])
    def dos(s, a, b, c, W, atras):
        """Dos huesos que llegan a W doblando hacia el lado contrario de `atras` (rodilla) o hacia él (codo, con signo cambiado)"""
        J = s.J; S = s.en(a); A, B = np.linalg.norm(J[b] - J[a]), np.linalg.norm(J[c] - J[b]); v = W - S; L = np.linalg.norm(v); l = min(L, (A + B) * .9995); v = v / L; x = (A * A - B * B + l * l) / (2 * l); y = math.sqrt(max(0, A * A - x * x)); n = uni(np.cross(v, atras)); K = S + v * x + np.cross(v, n) * y * s.signo; s.gira(a, marco(K - S, n) @ marco(J[b] - J[a], X).T); s.gira(b, marco(S + v * l - K, n) @ marco(J[c] - J[b], X).T); return L / (A + B)
    def pierna(s, l, tobillo, pie, punta, abre): s.signo = 1; k = s.dos('muslo.' + l, 'pierna.' + l, 'pie.' + l, tobillo, -(Rz((1 if l == 'L' else -1) * abre) @ FRENTE)); s.gira('pie.' + l, pie); s.gira('punta.' + l, punta); return k
    def mano(s, l, W, codo, giro=0, dobla=0):
        s.signo = -1; s.dos('brazo.' + l, 'ante.' + l, 'mano.' + l, W, codo); s.tuerce(l, giro, dobla)
    def tuerce(s, l, giro, dobla=0): a = 'ante.' + l; R = s.R[a]; f = uni(R @ (s.J['mano.' + l] - s.J[a])); g = giro if l == 'L' else -giro; s.R[a] = eje(f, g * .45) @ R; M = eje(f, g) @ R; s.gira('mano.' + l, eje(M @ X, dobla) @ M)
    def cuelga(s, l, va, abre, codo, giro=0):
        """Brazo colgado: `va` grados al frente, codo doblado"""
        g = 1 if l == 'L' else -1; T = s.R['pecho'] @ s.recto; M = T @ Rx(-va) @ Ry(-g * abre); a = 'brazo.' + l; J = s.J; n = M @ X; d = M @ ABAJO; s.gira(a, marco(d, n) @ marco(J['ante.' + l] - J[a], X).T); d = eje(n, -codo) @ d; s.gira('ante.' + l, marco(d, n) @ marco(J['mano.' + l] - J['ante.' + l], X).T); s.tuerce(l, giro)
    def tronco(s, lomo, pecho, cabeza): s.gira('lomo', lomo); s.gira('pecho', pecho); s.gira('cuello', (pecho + cabeza) / 2); u, _, v = np.linalg.svd(s.R['cuello']); s.R['cuello'] = u @ v; s.gira('cabeza', cabeza); [s.gira('clav.' + l, pecho) for l, _ in LADOS]
    def falda(s, aF, bF, aT, bT, plana=(1, 1)):
        """Ángulos del paño y de lo que cuelga, adelante y atrás; `plana` los aplasta contra la pierna"""
        R = s.R['pelvis']
        for k, a, b, e in (('F', aF, bF, plana[0]), ('T', aT, bT, plana[1])): p, v = 'pano.' + k, 'vuelo.' + k; s.gira(p, R @ Rx(-a)); s.R[v] = R @ Rx(-b); s.p[v] = s.p[p] + s.R[p] @ (s.J[v] - s.J[p]); s.S[p] = s.S[v] = np.diag((1, e, 1))
    def angulos(s, l): f = lambda a, b: math.degrees(math.atan2(-(s.p[b] - s.p[a])[1], -(s.p[b] - s.p[a])[2])); return f('muslo.' + l, 'pierna.' + l), f('pierna.' + l, 'pie.' + l)
    def matrices(s): M = np.zeros((len(HUESOS), 3, 4)); [(M.__setitem__((I[h], slice(None), slice(0, 3)), s.R[h] @ s.S.get(h, np.eye(3))), M.__setitem__((I[h], slice(None), 3), s.p[h] - M[I[h], :, :3] @ s.J[h])) for h in s.R]; return M


def pies(J, l): d = J['punta.' + l] - J['pie.' + l]; return (1 if l == 'L' else -1), math.degrees(math.atan2((1 if l == 'L' else -1) * d[0], -d[1])), math.hypot(d[0], d[1])
def plano(J, l, abre, cabeceo=0): g, y0, _ = pies(J, l); return Rz(g * abre) @ Rx(cabeceo) @ Rz(-g * y0)


def pisa(J, l, ph, Z, abre, x0, y0_):
    """Tobillo y giros del pie en la fase ph de su propio ciclo; apoyado, retrocede justo lo que avanza el cuerpo"""
    A = J['pie.' + l]; g, y0, largo = pies(J, l); FIN = .61; talon = np.array((0, .045, -A[2])); bola = np.array((0, -largo, J['punta.' + l][2] - A[2]))
    def apoyo(p):
        ref = np.array((g * x0, y0_ + Z * p, A[2])); c = -17 * (1 - suave(0, .09, p)) + 56 * suave(.29, .65, p) ** 1.25; q = talon if c < 0 else bola; return ref + Rz(g * abre) @ (q - Rx(c) @ q), c
    if ph <= FIN: a, c = apoyo(ph); t = Rz(g * abre) @ Rx(min(c, 0) + max(c - 40, 0) * .8) @ Rz(-g * y0); return a, plano(J, l, abre, c), t
    t = (ph - FIN) / (1 - FIN); d = .004; a0, c0 = apoyo(FIN); a1, c1 = apoyo(0); v0 = (apoyo(FIN)[0] - apoyo(FIN - d)[0]) / d * (1 - FIN); v1 = (apoyo(d)[0] - a1) / d * (1 - FIN); h = lambda p, q, m, n: (2 * t ** 3 - 3 * t * t + 1) * p + (t ** 3 - 2 * t * t + t) * m + (-2 * t ** 3 + 3 * t * t) * q + (t ** 3 - t * t) * n
    a = h(a0, a1, v0 * .7, v1); a[2] += .030 * math.sin(math.pi * min(1, t * 1.0)) ** 2; c = c0 + (c1 - c0) * suave(0, .85, t); k = suave(0, .35, t); return a, plano(J, l, abre, c), Rz(g * abre) @ Rx(c * k + (1 - k) * max(c0 - 40, 0) * .8) @ Rz(-g * y0)


def sube(w, alto): return .020 * alto / 1.7 * math.cos(2 * (w - 2 * math.pi * .31))
def cadera(J, Z, abre, x0, y0, alto):
    """Cuánto hay que bajar la cadera para que las dos piernas alcancen el piso en todo el ciclo"""
    H = J['muslo.L']; L = .993 * (np.linalg.norm(J['pierna.L'] - H) + np.linalg.norm(J['pie.L'] - J['pierna.L'])); b = 0
    for i in range(PASO): a = pisa(J, 'L', i / PASO, Z, abre, x0, y0)[0]; w = 2 * math.pi * i / PASO; d = a - H - (.016 * math.sin(w), 0, 0); d[1] += .0095 * math.cos(w); b = max(b, H[2] + sube(w, alto) - a[2] - math.sqrt(max(0, L * L - d[0] ** 2 - d[1] ** 2)))
    return b


def camina(n, J, alto):
    z, inc, vai, ab, ap, que = ANDAR[n]; Z = z * alto; x0 = .048 * alto / 1.7 + .012; out = []; k = []; mujer = n in ('senora', 'muchacha', 'abuela', 'estudiante'); cad = 1.25 if mujer else 1.
    y0 = min(np.arange(-.36, -.24, .01) * Z, key=lambda y: cadera(J, Z, ap, x0, y, alto)); baja = cadera(J, Z, ap, x0, y0, alto)      # dónde cae el talón para agacharse lo menos posible
    for i in range(PASO):
        f = i / PASO; w = 2 * math.pi * f; c, s_ = math.cos(w), math.sin(w); R = Rz(-5.5 * cad * c) @ Ry(-3.2 * cad * s_) @ Rx(inc * .35); s = Pose(J, np.array((.016 * s_, 0, sube(w, alto) - baja)), R); s.recto = Rx(-inc * .8)
        s.tronco(Rz(-1.5 * c) @ Ry(-.5 * s_) @ Rx(inc * .8), Rz(4.5 * c) @ Ry(1.6 * s_) @ Rx(inc), Rz(1 * c) @ Rx(inc * .25 + .6 * math.cos(2 * w)))
        for l, g in LADOS: k.append(s.pierna(l, *pisa(J, l, (f + (0 if g > 0 else .5)) % 1, Z, ap, x0, y0), ap * .7))
        for l, g in LADOS:
            v = -g * c
            if que == 'rebozo': P = s.p['pecho']; B = s.R['pecho']; s.mano(l, P + B @ np.array((g * .035 * alto / 1.5, -.215, -.020 if l == 'L' else -.055)) + (0, .006 * v, .004 * math.sin(2 * w)), B @ np.array((g * .55, .6, -.5)), 50, 0)
            elif que == 'bolsa' and l == 'R': s.cuelga(l, 2 + vai * .35 * v, ab + 4, 20 + 4 * v, 10)
            else: s.cuelga(l, 1 + vai * (.85 if v > 0 else 1) * v, ab, 13 + 8 * (v + 1) * vai / 20, 12)
        (a1, b1), (a2, b2) = s.angulos('L'), s.angulos('R'); m = lambda a, b, q: math.log(math.exp(a / q) + math.exp(b / q)) * q; F = m(a1, a2, 6) - 3; T = -m(-a1, -a2, 6) + 3; s.falda(F * .92, F * .45 + .3 * (b1 if a1 > a2 else b2) * abs(a1 - a2) / 40, T * .95, T * .6 + .35 * min(0, max(-38, (b1 if a1 < a2 else b2)))); out.append(s)
    print('PASO', n, 'zancada', round(Z, 3), 'baja', round(baja, 3), 'talón', round(y0 / Z, 2), 'estira', round(max(k), 3), flush=True); return out, Z


def de_pie(n, J, alto):
    e = alto / 1.7; inc = ANDAR[n][1] * .8; ab = ANDAR[n][3]; out = []; B0 = J['pecho']
    # peso a un lado, giro de la cabeza y qué hacen las manos: sueltas, al frente, platicando, atrás
    for q, (lado, gira, manos) in enumerate(((1, 9, 'sueltas'), (-1, -6, 'frente'), (1, 5, 'platica'), (-1, 12, 'atras'))):
        for x in (-1, 1):
            d = (.022 + .007 * x) * lado * e; s = Pose(J, np.array((d, 0, -.012 * e)), Rz(lado * 3) @ Ry(-lado * (2.4 + .5 * x)) @ Rx(inc * .3)); s.recto = Rx(-inc * .8); s.tronco(Ry(-lado * .4) @ Rx(inc * .7 + .3 * x), Rz(-lado * 1.5) @ Ry(lado * 1.2) @ Rx(inc + .5 * x), Rz(gira + 7 * x) @ Rx(inc * .25 + (3 if manos == 'platica' else 1) * x))
            for l, g in LADOS:
                carga = g == lado; a = 9 if carga else 17; A = J['pie.' + l] * (0, 0, 1) + np.array((g * (.075 if carga else .105) * e, .03 if carga else -.055 * e, 0)); R = plano(J, l, a); s.pierna(l, A, R, R, a)
            B = s.R['pecho'] @ s.recto; P = s.p['pecho']; h = J['brazo.L'][2] - B0[2]
            for l, g in LADOS:
                if n == 'abuela' or manos == 'frente': s.mano(l, P + B @ (np.array((g * .030, -.205, -.02 if n == 'abuela' else -.155)) * (e, 1, e) + (0, 0, .018 * e if l == 'L' else -.014 * e)), B @ np.array((g * .8, .5, -.4)), 55, 0)
                elif manos == 'platica' and l == 'R': s.mano(l, P + B @ (np.array((-.155 + .02 * x, -.30, .03 + .045 * x)) * e), B @ np.array((-.5, .5, -.8)), -28, -8 + 6 * x)
                elif manos == 'atras' and n not in ('estudiante', 'senora'): s.mano(l, P + B @ (np.array((g * .035, .165, -.215 + (.016 if l == 'L' else -.016))) * (e, 1, e)), B @ np.array((g, .25, 0)), -60, 0)
                else: s.cuelga(l, 3 + 1.2 * x, ab + .6 * x, 15 + x, 14)
            (a1, _), (a2, _) = s.angulos('L'), s.angulos('R'); s.falda(max(a1, a2) * .8, max(a1, a2) * .4, 0, 0); out.append(s)
    return out


def sentada(n, J, alto, co, W):
    e = alto / 1.7; mujer = n in ('senora', 'muchacha', 'abuela', 'estudiante'); out = []; ab = .070 if mujer else .125; W = np.asarray(W)
    for q, (inc, cab, manos) in enumerate(((-5, 4, 'muslos'), (1, 9, 'regazo'), (13, -2, 'apoyado'))):
        for x in (-1, 1):
            z = ASIENTO + .088 * e - J['pelvis'][2]
            for vuelta in range(4):      # la cadera baja hasta que el cuerpo toca el asiento
                s = Pose(J, np.array((0, .045 - J['pelvis'][1], z)), Rx(-9 + inc * .5)); s.recto = Rx(-inc * .6); s.tronco(Rx(inc * .8 - 2), Rx(inc + .6 * x), Rz((8 if q != 1 else -5) * x) @ Rx(cab + 1.5 * x))
                for l, g in LADOS:
                    H = s.en('muslo.' + l); A, B = np.linalg.norm(J['pierna.' + l] - J['muslo.' + l]), np.linalg.norm(J['pie.' + l] - J['pierna.' + l]); a = 5 if mujer else 12; ad = (.03 if g > 0 else -.03) * (q == 2) + (.02 if l == 'L' else -.015); cae = H[2] - B - J['pie.' + l][2] > .05; W_ = np.array((g * ab * e, H[1] - A * .97 - .03 - ad, J['pie.' + l][2])); R = plano(J, l, a)
                    if cae: W_ = np.array((g * ab * e, H[1] - A * .99 - .05 - ad, H[2] - .02 - B * .985)); R = plano(J, l, a, 14)
                    s.pierna(l, W_, R, R, a * .5 + 2)
                M = s.matrices(); t = W[:, [I[h] for h in ('pelvis', 'muslo.L', 'muslo.R')]].sum(1) > .9; p = np.einsum('ij,ijkl,il->ik', W[t], np.broadcast_to(M, (t.sum(), *M.shape)), np.c_[co[t], np.ones(t.sum())]); m = p[(p[:, 1] < .09) & (p[:, 1] > -.20)]; z += ASIENTO - .004 - np.percentile(m[:, 2], 4)
            B = s.R['pecho'] @ s.recto; P = s.p['pecho']
            for l, g in LADOS:
                K, H = s.p['pierna.' + l], s.p['muslo.' + l]; sobre = lambda f, h, dx=0: H + (K - H) * f + np.array((g * dx, 0, h * e))
                if manos == 'regazo' or n == 'abuela': s.mano(l, np.array((g * .045 * e, H[1] - .175 * e, max(H[2], K[2]) + (.095 if l == 'L' else .075) * e + .05 * (n in ('senora', 'abuela')))), np.array((g * .9, .5, -.3)), 62, 0)
                elif manos == 'muslos': s.mano(l, sobre(.60 if l == 'L' else .52, .088 + .045 * (n in ('senora', 'abuela')), .005), np.array((g * .7, .6, -.3)), 74, 6)
                else: s.mano(l, sobre(.80, .115 + .03 * (n in ('senora', 'abuela')), -.03 if l == 'L' else -.01), np.array((g * .9, .4, .1)), 50, 0)
            (a1, b1), (a2, b2) = s.angulos('L'), s.angulos('R'); q_ = math.degrees(math.asin(s.R['pelvis'][2, 1])); s.falda(max(a1, a2) + q_, (b1 + b2) / 2 + q_ + 2, min(a1, a2) + q_, (b1 + b2) / 2 + q_, (.56, .42)); out.append(s)
    print('SENTADA', n, 'cadera', round(out[0].p['muslo.L'][2], 3), flush=True); return out


def esqueleto(n, h):
    """Huesos todos hacia +Y: su giro en reposo es la identidad y los del clip son los del mundo"""
    J = {b: np.array(h['J'][I[b]]) for b in HUESOS}; ym, zm, zr = J['muslo.L'][1], J['muslo.L'][2], J['pierna.L'][2]; J |= {'pano.F': np.array((0, ym, zm)), 'pano.T': np.array((0, ym, zm)), 'vuelo.F': np.array((0, ym, zr)), 'vuelo.T': np.array((0, ym, zr))}
    a = bpy.data.objects.new('hueso_' + n, bpy.data.armatures.new('hueso_' + n)); bpy.context.scene.collection.objects.link(a); bpy.context.view_layer.objects.active = a; bpy.ops.object.mode_set(mode='EDIT')
    for b in HUESOS: q = a.data.edit_bones.new(b); q.head = J[b]; q.tail = J[b] + (0, .04, 0); q.roll = 0; q.parent = a.data.edit_bones[PADRE[b]] if PADRE[b] else None
    bpy.ops.object.mode_set(mode='OBJECT'); alto = float(h['alto']); paso, Z = camina(n, J, alto); a['zancada'] = Z; a['alto'] = alto; P = [*paso, *de_pie(n, J, alto), *sentada(n, J, alto, h['co'], h['W'])]
    for b in a.pose.bones: b.rotation_mode = 'QUATERNION'
    antes = {}
    for i, s in enumerate(P):
        for b in HUESOS:
            p = PADRE[b]; R = (s.R[p].T if p else np.eye(3)) @ s.R[b]; q = Matrix(R.tolist()).to_quaternion()
            if b in antes and antes[b].dot(q) < 0: q.negate()
            antes[b] = q; x = a.pose.bones[b]; x.rotation_quaternion = q; x.keyframe_insert('rotation_quaternion', frame=i)
            if not p: x.location = s.p[b] - J[b]; x.keyframe_insert('location', frame=i)
            elif b in s.S: x.location = s.R[p].T @ (s.p[b] - s.p[p]) - (J[b] - J[p]); x.scale = np.diag(s.S[b]); x.keyframe_insert('location', frame=i); x.keyframe_insert('scale', frame=i)
    for c in curvas(a):
        for k in c.keyframe_points: k.interpolation = 'LINEAR'
    return a


def curvas(a):
    x = a.animation_data.action
    return x.fcurves if hasattr(x, 'fcurves') else [c for l in x.layers for t in l.strips for b in t.channelbags for c in b.fcurves]


bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = 30; sc.frame_start, sc.frame_end = 0, PASO + PIE + SENTADO - 1
im = {k: bpy.data.images.load(f'{sal}/gente_{k}.png') for k in ('color', 'normal')}; im['normal'].colorspace_settings.name = 'Non-Color'
m = bpy.data.materials.new('gente'); m.use_nodes = True; N = m.node_tree; b = N.nodes['Principled BSDF']; t = {k: N.nodes.new('ShaderNodeTexImage') for k in im}; nm = N.nodes.new('ShaderNodeNormalMap'); b.inputs['Roughness'].default_value = .85
for k in im: t[k].image = im[k]
N.links.new(t['color'].outputs[0], b.inputs['Base Color']); N.links.new(t['normal'].outputs[0], nm.inputs['Color']); N.links.new(nm.outputs[0], b.inputs['Normal']); liso = bpy.data.materials.new('lejos'); obs = []
for n in cuales:
    with bpy.data.libraries.load(f'{sal}/baja_{n}.blend') as (de, a): a.objects = [o for o in de.objects if o in (n, n + '_medio', n + '_lejos')]
    a_ = esqueleto(n, dict(np.load(f'{sal}/hueso_{n}.npz'))); k = ORDEN.index(n); obs.append(a_)
    for o in a.objects:
        sc.collection.objects.link(o); o.parent = a_; x = o.modifiers.new('h', 'ARMATURE'); x.object = a_; o.data.materials.clear(); lejos = o.name.endswith('_lejos'); o.data.materials.append(liso if lejos else m); obs.append(o); [o.pop(c) for c in list(o.keys())]
        if lejos: o.data.uv_layers.remove(o.data.uv_layers[0]); continue
        u = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2); T, x, y = (256, k * 256, 2048) if o.name.endswith('_medio') else (1024, k % 4 * 1024, k // 4 * 1024); u = np.c_[(x + u[:, 0] * T) / 4096, 1 - (y + (1 - u[:, 1]) * T) / 2304]; o.data.uv_layers[0].data.foreach_set('uv', u.ravel())
if os.environ.get('MIRA'):
    from retrato import retrata
    n = cuales[0]; nivel = os.environ.get('NIVEL', ''); a = bpy.data.objects['hueso_' + n]; at = N.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'tinte'; sp = N.nodes.new('ShaderNodeSeparateColor'); ra = N.nodes.new('ShaderNodeValToRGB'); mx = N.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    ma = N.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY'; ma.inputs[1].default_value = 255 / 128; ra.color_ramp.interpolation = 'CONSTANT'; T = ((1.5, 1.5, 1.5), (.75, .8, .9), (.08, .13, .26), (.63, .36, .23), (.05, .035, .025), (.4, .4, .42), (.55, .10, .14), (.9, .75, .45)); e = ra.color_ramp.elements
    while len(e) < 8: e.new(.5)
    for i, c in enumerate(T): e[i].position = max(0, (i - .4) / 8); e[i].color = (*c, 1)
    N.links.new(at.outputs['Color'], sp.inputs[0]); N.links.new(sp.outputs[0], ma.inputs[0]); N.links.new(ma.outputs[0], ra.inputs[0]); N.links.new(ra.outputs[0], mx.inputs[6]); N.links.new(t['color'].outputs[0], mx.inputs[7]); N.links.new(mx.outputs[2], b.inputs['Base Color'])
    if nivel == '_lejos': L = liso; L.use_nodes = True; M = L.node_tree
    for o in obs:
        if o.type == 'MESH' and o.name != n + nivel: o.hide_render = True
    if os.environ.get('CARA'): sc.frame_set(33); retrata(os.environ['MIRA'], os.environ['CARA'].split(','), float(a['alto'])); sys.exit()
    o = bpy.data.objects[n + nivel]; dep = bpy.context.evaluated_depsgraph_get(); filas = {'paso': [0, 4, 8, 12, 16, 20, 24, 28], 'pies': [32, 34, 36, 38, 40, 42, 44]}[os.environ.get('FILA', 'paso')]; gira = float(os.environ.get('GIRA', 90))
    for j, f in enumerate(filas):
        sc.frame_set(f); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); c = bpy.data.objects.new(f'c{f}', me); sc.collection.objects.link(c); c.rotation_euler.z = r_(gira); c.location.x = (j - (len(filas) - 1) / 2) * (.95 if gira else .8)
        if f >= 40: bpy.ops.mesh.primitive_cube_add(size=1); q = bpy.context.object; q.scale = (.36, .36, .05) ; q.location = (c.location.x, 0, ASIENTO - .025)
    o.hide_render = True; l = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); l.data.energy = 3.2; l.rotation_euler = (.8, .2, -.6); sc.collection.objects.link(l); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .63, .75, 1)
    bpy.ops.mesh.primitive_plane_add(size=30); c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.type = 'ORTHO'; c.data.ortho_scale = 7.8; c.location = (0, -6, 1.15); c.rotation_euler = (r_(88), 0, 0); sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.render.resolution_x, sc.render.resolution_y = 1950, 480; sc.render.filepath = os.environ['MIRA']; bpy.ops.render.render(write_still=True); sys.exit()
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]
bpy.ops.export_scene.gltf(filepath=f'{sal}/gente.glb', export_format='GLB', use_selection=True, export_extras=True, export_yup=True, export_skins=True, export_influence_nb=4, export_all_influences=False, export_animations=True, export_animation_mode='SCENE', export_anim_scene_split_object=False, export_force_sampling=True, export_frame_range=True, export_optimize_animation_size=False, export_optimize_animation_keep_anim_armature=True, export_def_bones=False, export_rest_position_armature=True, export_normals=True, export_tangents=False, export_vertex_color='NAME', export_vertex_color_name='tinte', export_image_format='AUTO')
for o in obs:
    if o.type == 'MESH': o.data.calc_loop_triangles(); print('GLB', o.name, len(o.data.loop_triangles), len(o.data.vertices))
