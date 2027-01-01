"""Relieves del pedestal de Morelos:  blender -b -P relieves.py -- <cuautla|apatzingan> <carpeta>
El sitio de Cuautla y la Constitución de Apatzingán. Se arma la escena con figuras de bulto vestidas y se aplana: cada punto del tablero guarda qué tan cerca queda lo
que tiene enfrente. Escribe alta_, altap_ y baja_ directamente, porque un relieve no necesita la reducción de ../constructores/baja.py. El tablero mira a -Y."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
from figuras import rasgos
from estatuas import TABLERO
PUNO = {'indice': (62, 82, 48), 'medio': (68, 84, 50), 'anular': (72, 86, 50), 'menique': (76, 86, 50)}; MANO = {'indice': (12, 18, 10), 'medio': (14, 20, 12), 'anular': (18, 22, 12), 'menique': (22, 24, 14)}
AN, AL = TABLERO


def hombre(der, izq, pd=(-.12, .02, .085), pi=(.12, .02, .085), giro=0, dobla=0, cadera=(0, 0, 0), cab=(0, 0), ropa='levita', gorro=None, puno='RL', sem=0):
    """Figura vestida: der/izq = (muñeca, codo) en su propio espacio; ropa: levita | manta"""
    c = Cuerpo(1); c.gira('pelvis', cabeceo=dobla * .3, mueve=cadera); c.gira('lomo', cabeceo=dobla * .3); c.gira('torax', cabeceo=dobla * .25); c.gira('pecho', cabeceo=dobla * .15); c.gira('cuello', cabeceo=cab[0] * .4, giro=cab[1] * .4); c.gira('cabeza', cabeceo=cab[0], giro=cab[1])
    for l, s, (m, k) in (('R', -1, der), ('L', 1, izq)):
        d = (V(m) - V(k)).normalized(); c.brazo(l, m, k, dedos=tuple(d), eje=tuple(d.cross(V((-s, .2, .1)))), clav=(max(0, (m[2] - 1.35) * 40), 0)); c.dedos(l, PUNO if l in puno else MANO, abre=-3)
        if l in puno: c.cierra_pulgar(l)
    c.pierna('R', pd, rodilla=(-.25, -1, .4), pie=14); c.pierna('L', pi, rodilla=(.25, -1, .4), pie=14); o = c.aplica(); o += rasgos(c); r, m1 = c.nivel(1); w = c.pesos(['mano', *DEDOS], m1); wb = c.pesos(['brazo', 'ante', 'mano', *DEDOS], m1); Mc = c.Mcabeza; pl = c.punto('lomo')
    q = (r[:, 2] < 1.43) & (w < .5) & (r[:, 2] > .07); t = recorta(m1, q, 'ropa'); suaviza(t, 10, .5); infla(t, .024 if ropa == 'levita' else .032); pliega(t, (.3, .4, 1), .016, 10, 3, None, sem, .02); o.append(grosor(t, .012))
    if ropa == 'levita':      # faldones, botas y cuello
        ar = bvh(t); W = anillo(ar, pl, (0, 0, 1), .004, 48, .5); F = [[p + V((p.x - pl.x, p.y - pl.y, 0)) * (.55 * k + .10 * k * math.sin(j * 1.1 + sem)) + V((0, 0, -.52 * k)) for j, p in enumerate(W)] for k in np.linspace(0, 1, 12)]
        F = [f[3:46] for f in F]; o += [grosor(rejilla(F, 'faldon'), .014), tubo(W, .013, True, 8, aplana=(1.5, .7), arriba=(0, 0, 1))]
        for l in 'LR': k, a = c.punto('pierna.' + l, .12), c.punto('pie.' + l); o.append(tubo([k, k.lerp(a, .4), a], [.080, .076, .060], lados=12)); o.append(tubo([k, k + (a - k) * .10], [.090, .090], lados=12))
        n = c.punto('cuello', .15); o.append(tubo([n + V((.070 * math.sin(a), .064 * -math.cos(a), .012)) for a in np.linspace(.35, 2 * math.pi - .35, 20)], .024, lados=8))
    else:      # faja, cruce de cananas y calzón remangado
        ar = bvh(t); o.append(tubo(anillo(ar, pl, (0, 0, 1), .004, 48, .5), .030, True, 8, aplana=(1.4, .6), arriba=(0, 0, 1))); A = anillo(ar, c.punto('torax', .3), V((.75, 0, 1)), .006, 48, .5); o.append(tubo(A, .022, True, 8, aplana=(1.4, .6), arriba=(.75, 0, 1)))
    if gorro == 'sombrero': o.append(revolucion([(.004, .125), (.045, .122), (.066, .10), (.080, .02), (.090, .006), (.185, .010), (.200, .024), (.200, .012), (.185, -.004), (.085, -.008), (.080, -.01)], Mc @ V((0, -.02, 1.655)), Mc.to_3x3() @ V((0, -.12, 1)), 32))
    elif gorro == 'chaco': o.append(revolucion([(.088, -.01), (.092, .02), (.098, .17), (.090, .178), (.004, .175)], Mc @ V((0, -.02, 1.63)), Mc.to_3x3() @ V((0, -.08, 1)), 28)); o.append(tubo([Mc @ V((0, -.11, 1.80)), Mc @ V((0, -.12, 1.90))], [.022, .006], lados=8))
    else:
        p2 = c.reposo_co; q = p2[:, 2] > np.interp(p2[:, 1], [-.125, -.10, -.05, .0, .12], [1.66, 1.63, 1.59, 1.53, 1.45]) - (.03 if gorro else 0); k = recorta(c.posada, q, 'pelo'); suaviza(k, 5, .5); infla(k, .014); pliega(k, lambda z: (z.x, z.z), .012 if not gorro else .006, 14, 4, None, sem); o.append(grosor(k, .018))
        if gorro == 'paliacate': C = Mc @ V((0, .115, 1.56)); o += [tubo([C, C + V((x, .04, -.06)), C + V((x * 1.6, .03, -.16))], [.010, .022, .012], lados=7, aplana=(.5, 1.4), arriba=(0, 1, 0)) for x in (-.03, .035)]; o.append(tubo(anillo(bvh(k), Mc @ V((0, -.03, 1.612)), Mc.to_3x3() @ V((0, .30, 1)), .002, 40, .25), .012, True, 8, aplana=(1.5, .7), arriba=(0, 0, 1)))
    return c, o


def coloca(o, x, y, z, giro, esc):
    T = M.Translation((x, y, z)) @ M.Rotation(rad(giro), 4, 'Z') @ M.Scale(esc, 4); [q.data.transform(T) for q in o if len(q.data.vertices) > 2]; bpy.context.view_layer.update(); return [q for q in o if len(q.data.vertices) > 2]


def fusil(a, b, bayo=True):
    """De la culata (a) hacia la boca (b)"""
    d = (b - a).normalized(); L = 1.35; u = V((0, 0, 1)); p = lambda t, z=0: a + d * t + u * z; out = [tubo([p(-.30, -.05), p(-.12, -.03), p(.0), p(.65)], [.050, .034, .026, .022], lados=8, aplana=(1.4, .8), arriba=u), tubo([p(-.02, .018), p(L - .30, .018)], .014, lados=8), tubo([p(.0, -.02), p(.05, -.055), p(.12, -.02)], .007, lados=6)]
    return out + ([tubo([p(L - .30, .03), p(L + .10, .03)], [.011, .003], lados=6)] if bayo else [])


def rueda(x, y, z, R, g=0):
    T = M.Translation((x, y, z)) @ M.Rotation(rad(g), 4, 'Z'); o = [tubo([V((R * math.cos(a), 0, R * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 41)[:-1]], .036, True, 10), revolucion([(.02, -.09), (.065, -.07), (.075, .05), (.03, .09)], (0, 0, 0), (0, -1, 0), 18)] + [tubo([V((.05 * math.cos(a), 0, .05 * math.sin(a))), V((R * math.cos(a), 0, R * math.sin(a)))], [.024, .017], lados=7) for a in (2 * math.pi * k / 12 for k in range(12))]; [q.data.transform(T) for q in o]; return o


def integra(Gx, Gy):
    """Superficie cuyas pendientes se parecen a las dadas (Poisson con orillas en espejo)"""
    n, m = Gx.shape; f = np.zeros((n, m)); f[:, 0] = Gx[:, 0]; f[:, 1:] = Gx[:, 1:] - Gx[:, :-1]; f[0] += Gy[0]; f[1:] += Gy[1:] - Gy[:-1]; f = np.block([[f, f[:, ::-1]], [f[::-1], f[::-1, ::-1]]])
    a, b = np.meshgrid(2 * np.cos(np.pi * np.arange(2 * m) / m) - 2, 2 * np.cos(np.pi * np.arange(2 * n) / n) - 2); q = a + b; q[0, 0] = 1; F = np.fft.fft2(f) / q; F[0, 0] = 0; return np.fft.ifft2(F).real[:n, :m]


def aplana(obs, fondo, nombre, sal, hondo=.17, base=.0):
    """Proyecta la escena sobre el tablero. fondo(x, z) = relieve de lo lejano, 0..1"""
    for o in obs: o.data.materials.clear()
    ar = bvh(*obs); P = .0058; nx, nz = round(AN / P) + 1, round(AL / P) + 1; H = np.zeros((nz, nx)); D = np.full((nz, nx), 9.)
    for i in range(nz):
        for j in range(nx):
            x, z = (j / (nx - 1) - .5) * AN, i / (nz - 1) * AL; h = ar.ray_cast(V((x, -5, z)), V((0, 1, 0)))
            if h[0]: D[i, j] = h[0].y
    hay = D < 9; y0, y1 = np.percentile(D[hay], .2), np.percentile(D[hay], 99.5); k = np.clip((y1 - D) / (y1 - y0), 0, 1)
    X, Z = np.meshgrid((np.arange(nx) / (nx - 1) - .5) * AN, np.arange(nz) / (nz - 1) * AL); f = np.vectorize(fondo)(X, Z) * .022 + .004; Y = np.where(hay, -D, -y1 - .12 + f * 5); g_ = lambda g, t=.0105: g / (1 + np.abs(g) / t); Gx = np.zeros_like(Y); Gy = np.zeros_like(Y); Gx[:, :-1] = np.diff(Y, axis=1); Gy[:-1] = np.diff(Y, axis=0)
    B = integra(g_(Gx), g_(Gy)); B = (B - np.percentile(B, 1)) / (np.percentile(B, 99.7) - np.percentile(B, 1)); H = np.clip(np.where(hay, .012 + hondo * .42 * k ** .85, .004) + hondo * .62 * B, .004, .21)      # los contornos se achatan y el modelado de caras y telas se conserva
    m = np.minimum(np.minimum(X + AN / 2, AN / 2 - X), np.minimum(Z, AL - Z)); H = H * np.clip((m - .055) / .03, 0, 1); H = np.maximum(H, .050 * (m < .055) - 9 * (m >= .055) * 0)      # marco
    for _ in range(1): q = np.pad(H, 1, mode='edge'); H = H * .6 + (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) * .1
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    a = rejilla([[V((X[i, j], -H[i, j], Z[i, j])) for j in range(nx)] for i in range(nz)], 'alta_' + nombre); [setattr(p, 'use_smooth', True) for p in a.data.polygons]; bm = bmesh.new(); bm.from_mesh(a.data); bm.normal_update()
    if sum(x.normal.y for x in bm.faces) > 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(a.data); bm.free(); barro(a, .8); bpy.data.libraries.write(f'{sal}/altap_{nombre}.blend', {a}, compress=True); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/alta_{nombre}.blend', compress=True)
    b = a.copy(); b.data = a.data.copy(); b.name = 'baja_' + nombre; bpy.context.scene.collection.objects.link(b); n = int(sys.argv[-1]) if sys.argv[-1].isdigit() else 2600; b.data.calc_loop_triangles(); md = b.modifiers.new('d', 'DECIMATE'); md.ratio = n / len(b.data.loop_triangles); md.use_collapse_triangulate = True; aplica(b)
    me = bpy.data.meshes.new('lejos_' + nombre); me.from_pydata([(-AN / 2, -.05, 0), (AN / 2, -.05, 0), (AN / 2, -.05, AL), (-AN / 2, -.05, AL)], [], [(0, 1, 2), (0, 2, 3)]); me.update(); l = malla_ob('lejos_' + nombre, me)
    for o in (b, l):
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        u = o.data.uv_layers.new(name='UVMap'); [setattr(u.data[q.index], 'uv', (.02 + .9 * (o.data.vertices[q.vertex_index].co.x / AN + .5), .02 + .9 * o.data.vertices[q.vertex_index].co.z / AN)) for q in o.data.loops]; [setattr(p, 'use_smooth', True) for p in o.data.polygons]; o['cara'] = [0., 0., 99.]; o['manos'] = [0., 0., 99.] * 2; o.data.calc_loop_triangles(); print('BAJA', o.name, len(o.data.loop_triangles))
    estira(b); bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/baja_{nombre}.blend', compress=True); print('ALTA', nombre, len(a.data.polygons), round(H.max(), 3))


def cuautla(sal):
    """El niño artillero prende el cañón en la bocacalle; la infantería avanza y Morelos manda atrás, a caballo del parapeto"""
    E = []; e = .80; f = lambda *a, **k: hombre(*a, **k)[1]
    # cañón de tres cuartos, apuntando a la izquierda
    ej = V((-.98, -.20, .16)).normalized(); c0 = V((.16, -.42, .46)); E += [revolucion([(.004, -.44), (.030, -.42), (.022, -.38), (.085, -.34), (.092, -.30), (.084, -.27), (.078, .05), (.085, .07), (.074, .09), (.062, .42), (.080, .47), (.076, .50), (.045, .50), (.040, .40)], c0, ej, 28)] + rueda(.20, -.62, .30, .29, 8) + rueda(.22, -.20, .32, .27, 8) + [tubo([c0 + V((.05, 0, -.10)), V((.62, -.36, .10)), V((.80, -.34, .03))], [.055, .050, .040], lados=8, aplana=(1.3, .8), arriba=(0, 0, 1))]
    E += coloca(f(((-.36, -.36, 1.12), (-.42, -.02, 1.10)), ((.30, .05, .98), (.42, .16, 1.12)), pd=(-.14, -.22, .085), pi=(.16, .20, .085), dobla=14, cadera=(0, 0, -.05), cab=(4, -14), ropa='manta', sem=1, puno='R'), .60, -.62, .0, -62, .60); m = V((.33, -.70, .66)); E.append(tubo([m + V((.02, 0, -.12)), m + V((-.06, .02, .02)), m + V((-.10, .08, .04))], [.012, .011, .016], lados=7))
    # infantería que avanza hacia la izquierda con la bayoneta calada
    for x, y, g, s, go, sem in ((-.52, -.55, -72, e, 'sombrero', 2), (-.86, -.28, -80, e * .95, 'sombrero', 3), (-.18, -.02, -66, e * .92, 'paliacate', 4), (.86, -.14, -60, e * .92, 'sombrero', 5)):
        R_, L_ = V((-.14, -.26, 1.02)), V((.10, -.56, 1.16)); o = f((R_, (-.38, .16, 1.10)), (L_, (.34, -.22, 1.06)), pd=(-.12, .34, .10), pi=(.12, -.36, .085), dobla=12, cadera=(0, 0, -.09), cab=(-6, 0), ropa='manta', gorro=go, sem=sem); E += coloca(o + fusil(R_, L_), x, y, .0, g, s)
    # Morelos y su abanderado detrás, sobre el parapeto
    E += coloca(f(((-.46, -.42, 1.52), (-.46, -.06, 1.34)), ((.24, -.20, 1.05), (.42, .10, 1.10)), dobla=2, cab=(2, -10), gorro='paliacate', sem=6, puno='L'), .16, .42, .43, -30, .72)
    r_ = V((-.20, -.30, 1.10)); E += coloca(f((r_, (-.42, .02, 1.10)), ((-.16, -.30, 1.34), (.26, -.18, 1.20)), dobla=2, cab=(-6, -16), gorro='chaco', sem=7) + [tubo([V((-.20, -.31, .55)), V((-.17, -.32, 2.12))], .017, lados=8), revolucion([(.004, -.02), (.026, .02), (.004, .10)], V((-.17, -.32, 2.12)), (0, 0, 1), 10)], .72, .34, .38, -14, .72)
    F = [[V((.60 + .62 * u, .62 + .05 * math.sin(u * 9 + v * 2), 1.63 + .40 * v - .10 * u + .05 * math.sin(u * 7 + v))) for u in np.linspace(0, 1, 40)] for v in np.linspace(-.5, .5, 20)]; E.append(grosor(rejilla(F, 'bandera'), .02))
    for i in range(16): x = -1.12 + i * .15; E.append(caja((.145, .20, .40 + .05 * math.sin(i * 5)), (x, .66, .20), bisel=.02, rudeza=.006, sem=i, corte=.03)) if x > -.4 else None
    for i in range(9): E.append(revolucion([(.02, -.11), (.055, -.09), (.066, 0), (.055, .09), (.02, .11)], (-.05 + i * .135, .52, .42 + .015 * (i % 2)), (1, .1, 0), 12))      # costales
    piso = [[V((x, y, .02 + .03 * noise.noise(V((x * 4, y * 4, 1))) + .10 * max(0, y + .2))) for x in np.linspace(-1.2, 1.2, 60)] for y in np.linspace(-1.2, .8, 30)]; E.append(rejilla(piso, 'piso'))
    def fondo(x, z):      # iglesia y casas entre el humo
        torre = (abs(x + .72) < .13 and z < 1.50) * .8 + (abs(x + .72) < .16 and abs(z - 1.22) < .02) * .3 - (abs(x + .72) < .05 and 1.27 < z < 1.43) * .8; cup = (((x + .28) / .20) ** 2 + ((z - 1.10) / .22) ** 2 < 1) * .65; nave = (-.60 < x < .1 and z < 1.10) * .5; hum = max(0, noise.fractal(V((x * 2.6, z * 2.6, 3)), 1, 2, 4)) * (z > .9) * 1.3; return max(torre, cup, nave) * (1 - .5 * min(1, hum)) + hum
    aplana(coloca(E, 0, 0, .07, 0, 1), fondo, 'cuautla', sal)


def apatzingan(sal):
    """Los diputados firman la Constitución de 1814 alrededor de la mesa; Morelos de pie al centro"""
    E = []; f = lambda *a, **k: hombre(*a, **k)[1]; e = .90
    E += [caja((1.25, .52, .045), (.02, -.30, .70), bisel=.01)] + [tubo([V((x, y, .70)), V((x * 1.02, y, .40)), V((x, y, .0))], [.035, .045, .030], lados=10) for x in (-.55, .59) for y in (-.52, -.08)]; F = [[V((x + .012 * math.sin(z * 9), -.575 - .016 * math.sin(x * 34 + z * 2) * (.4 + (.72 - z)), z)) for x in np.linspace(-.62, .66, 90)] for z in np.linspace(.72, .26, 14)]; E.append(grosor(rejilla(F, 'carpeta'), .02))
    E += [caja((.34, .24, .035), (.02, -.44, .745), Q((0, 0, 1), .1), .006), caja((.16, .22, .03), (-.07, -.44, .775), Q((0, 1, 0), .12), .004), caja((.16, .22, .03), (.11, -.44, .775), Q((0, 1, 0), -.12), .004), revolucion([(.004, 0), (.045, 0), (.040, .05), (.028, .06), (.004, .062)], (.38, -.46, .725), (0, 0, 1), 14), tubo([V((.38, -.46, .77)), V((.43, -.48, .95))], [.006, .022], lados=6, aplana=(1, .3))]
    # Morelos al centro con la mano sobre el libro
    E += coloca(f(((-.20, -.42, 1.02), (-.42, -.08, 1.10)), ((.30, -.44, 1.12), (.44, -.06, 1.08)), dobla=5, cab=(4, 6), gorro='paliacate', puno='', sem=1), .02, .10, .04, 0, .98)
    for x, y, g, s, d, sem, der, izq, pu in (
        (-.62, -.02, 38, e, 6, 2, ((-.24, -.30, 1.05), (-.42, .08, 1.08)), ((.20, -.34, 1.08), (.40, .04, 1.08)), 'R'), (.60, .02, -36, e, 6, 3, ((-.10, -.44, 1.10), (-.40, -.10, 1.08)), ((.26, -.22, 1.0), (.42, .12, 1.08)), 'L'),
        (-.93, -.34, 62, e * .98, 3, 4, ((-.28, -.18, .92), (-.42, .10, 1.08)), ((.08, -.30, 1.22), (.36, -.06, 1.08)), 'R'), (.94, -.30, -64, e * .98, 3, 5, ((-.08, -.28, 1.20), (-.36, -.06, 1.08)), ((.30, -.14, .90), (.42, .12, 1.08)), 'L'),
        (-.34, .46, 12, e * .95, 0, 6, ((-.24, -.24, 1.05), (-.42, .08, 1.08)), ((.24, -.24, 1.05), (.42, .08, 1.08)), 'RL'), (.36, .48, -14, e * .95, 0, 7, ((-.24, -.24, 1.05), (-.42, .08, 1.08)), ((.34, -.36, 1.30), (.42, .02, 1.14)), 'R'), (-.80, .40, 24, e * .93, 0, 9, ((-.24, -.24, 1.05), (-.42, .08, 1.08)), ((.24, -.24, 1.05), (.42, .08, 1.08)), 'RL'), (.82, .42, -26, e * .93, 0, 10, ((-.24, -.24, 1.05), (-.42, .08, 1.08)), ((.24, -.24, 1.05), (.42, .08, 1.08)), 'RL')):
        E += coloca(f(der, izq, dobla=d, cab=(8 if d else 2, 0), puno=pu, sem=sem), x, y, .04 + max(0, y) * .10, g, s)
    E.append(rejilla([[V((x, y, .02 + .10 * max(0, y))) for x in np.linspace(-1.2, 1.2, 30)] for y in np.linspace(-1.2, .8, 14)], 'piso'))
    def fondo(x, z):      # arcos de la casa y cortinaje
        s = 0
        for c in (-.72, 0, .72): d = math.hypot(x - c, max(0, z - 1.30)); s = max(s, (.27 < d < .33) * .9 if z > .2 else 0)
        s = max(s, (abs(z - 1.70) < .035) * 1.); return s + (z > 1.735) * (.5 + .4 * math.sin(x * 38 + 2 * math.sin(x * 5))) * .8
    aplana(coloca(E, 0, 0, .07, 0, 1), fondo, 'apatzingan', sal)


if __name__ == '__main__':
    i = sys.argv.index('--'); que, sal = sys.argv[i + 1:i + 3]; bpy.ops.wm.read_factory_settings(use_empty=True); globals()[que](sal)
