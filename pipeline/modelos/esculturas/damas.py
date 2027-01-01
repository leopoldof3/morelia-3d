"""Las mujeres de bronce:  blender -b -P damas.py -- <bailarina|ninfa|justicia|danzantes|madre> <carpeta>
Bailarina del Palacio del Arte, aguadora de la fuente de Villalongín, pareja que danza en el patio del Conservatorio y madre con niño del Hospital de la Mujer.
Postura según fotos publicadas; aquí todas van vestidas, con el torso cubierto. Metros del cuerpo base, de cara a -Y, sobre z = 0."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from proceres import *
from alegorias import tunica, peinado, laurel
RIZO = {'indice': (24, 30, 16), 'medio': (28, 34, 18), 'anular': (32, 36, 18), 'menique': (34, 36, 18)}


def mujer(pose, z0=.045, vuelo=.05, sem=0, larga=False):
    c = Mujer(2); pose(c); obs = c.aplica(); cabeza_firme(c, 1.415); obs += rasgos_mujer(c); viste(c, obs); t, f, todo = tunica(c, obs, z0, vuelo, sem, not larga); obs += mangas(c, sem + 3, .018, .014, False, .90) if larga else []; c.saco, c.falda, c.todo = t, f, todo
    peinado(c, obs); return c, obs


def erguida(c, giro=0, cabeza=(2, 0, 0), ladeo=0):
    c.gira('pelvis', ladeo=ladeo, mueve=(0, 0, .035)); c.gira('lomo', cabeceo=-2, ladeo=-ladeo); c.gira('torax', cabeceo=-2, giro=giro * .4); c.gira('pecho', giro=giro * .4); c.gira('cuello', cabeceo=cabeza[0] * .4, giro=cabeza[1] * .4); c.gira('cabeza', cabeceo=cabeza[0], giro=cabeza[1], ladeo=cabeza[2])


def bailarina():
    """Falda de vuelo que sube en olas a los dos lados, un brazo en arco sobre la cabeza"""
    def p(c):
        erguida(c, -8, (-2, 18, 6), 3); c.brazo('L', (.175, -.110, 1.900), (.44, -.02, 1.640), dedos=(-.86, -.20, .18), eje=(-.15, -.85, -.30), clav=(24, 0)); c.dedos('L', RIZO, abre=4); c.brazo('R', (-.615, -.070, 1.400), (-.42, .06, 1.28), dedos=(-.92, -.10, .25), eje=(-.25, -.60, .60), clav=(10, 0)); c.dedos('R', PINZA); c.cierra_pulgar('R', .5)
        c.pierna('R', (-.085, .015, .115), pie=14); c.pierna('L', (.10, -.13, .125), rodilla=(.12, -1, .4), pie=22, talon=-10)
    c, o = mujer(p, .10, .02); pl = c.punto('lomo'); n, m = 720, 90; F = []; w = c.todo; lom = lambda a, a0, s: math.exp(-(((a - a0 + 180) % 360 - 180) / s) ** 2)
    base = [w.ray_cast(V((pl.x, pl.y, pl.z - .02)) + V((math.sin(a), -math.cos(a), 0)) * .5, V((-math.sin(a), math.cos(a), 0)), .5) for a in (2 * math.pi * j / 180 for j in range(180))]; base = [.5 - h[3] if h[0] else .14 for h in base]
    for i in range(m):
        k = i / (m - 1); f = []
        for j in range(n + 1):
            g = 360 * j / n; a = rad(g); d = V((math.sin(a), -math.cos(a), 0)); sube = 1.45 * lom(g, 262, 44) + 1.02 * lom(g, 88, 40) + .22 * lom(g, 180, 50) + .06 * math.sin(a * 3 + 1); R1 = .50 + .20 * min(1.4, sube) - .06 * lom(g, 262, 30); r0 = base[j % n * 180 // n] + .020
            P0 = V((r0, pl.z - .015)); P2 = V((R1, .06 + sube)); P1 = V((r0 + .17 + .10 * sube, pl.z - .06 + .10 * sube)); q = P0 * (1 - k) ** 2 + P1 * 2 * k * (1 - k) + P2 * k * k; t = ((P1 - P0) * (1 - k) + (P2 - P1) * k); t.normalize(); nn = V((-t.y, t.x)); wv = a + .10 * math.sin(3 * a + 1.3) + .05 * k * math.sin(5 * a)
            on = math.sin(wv * 19 + .8 * math.sin(k * 3 + 2 * a)); on = math.copysign(abs(on) ** .8, on); ol = max(0, (k - .80) / .20); am = .050 * k ** 1.3 * (.75 + .25 * math.sin(a * 2)); fi = math.sin(wv * 57 + 1.5 * math.sin(k * 5)) * (.006 * k + .016 * ol); q = q + nn * (am * on + fi + (.012 if .775 < k < .80 else 0)); f.append(V((pl.x, pl.y, 0)) + d * q.x + V((0, 0, q.y)) + V((-d.y, d.x, 0)) * -.03 * k * math.cos(wv * 19))
        F.append(f)
    s = rejilla(F, 'vuelo'); o += [grosor(s, .015), tubo(F[-1][:-1:2], .0095, True, 6)] + [tubo(F[int(k * m)][:-1:3], r, True, 6) for k, r in ((.60, .0075), (.79, .009))]
    for k in range(3): o.append(tubo(anillo(c.todo, pl + V((0, 0, .055 - .022 * k)), (0, .05, 1), .010, 60, .5), .014, True, 9, aplana=(1.2, .7), arriba=(0, 0, 1)))
    Mc = c.Mcabeza      # flores en el pelo y arracadas
    for x, y, z, r in ((.068, .012, 1.645, .026), (.082, .040, 1.605, .024), (.050, .045, 1.685, .022)): o.append(revolucion([(.003, .002), (r * .35, .010), (r, .014), (r * .8, .004), (r * .4, -.012)], Mc @ V((x, y, z)), Mc.to_3x3() @ V((1, .1, .5)), 25, ondula=lambda q, a: .005 * math.sin(a * 5) * (q > .015)))
    for s_ in (1, -1): o.append(tubo([Mc @ V((s_ * .080, -.010 + .015 * math.sin(a), 1.470 + .020 * math.cos(a))) for a in np.linspace(0, 6.28, 15)[:-1]], .0038, True, 6))
    return cierra(c, plinto(o, .84, .74, z=.036), det=[c.agarre('L')[0]], voxel=.0052)


def rolla(c, o, N, alto=.0, r=.030, sem=2):
    """Manto enrollado a la cadera, con paño que cae del lado izquierdo"""
    pl = c.punto('lomo') + V((0, 0, -.135 + alto)); A = anillo(c.todo, pl, N, .012, 96, .5); o += soga(A, r, .24); o.append(tubo(A, r * 1.05, True, 10)); F = []; ar = bvh(c.falda)
    for i in range(60):
        k = i / 59; f = []
        for j in range(61):
            u = j / 60; g = rad(22 + 118 * u - 16 * k * (1 - u)); q = min(A, key=lambda p: abs((math.degrees(math.atan2(p.x - pl.x, -(p.y - pl.y))) - math.degrees(g) + 180) % 360 - 180)); z1 = .20 + .34 * abs(math.sin(u * 2.7 + .3)) * (1 - u) + .10 * math.sin(u * 14); z = q.z + (z1 - q.z) * k; d = V((math.sin(g), -math.cos(g), 0)); h = ar.ray_cast(V((pl.x, pl.y, z)) + d * .7, -d, .7); R = .7 - h[3] if h[0] else .2; on = math.sin(u * 30 + 2 * math.sin(k * 2 + u * 4)); on = math.copysign(abs(on) ** .75, on); f.append(V((pl.x, pl.y, z)) + d * (R + .034 + .020 * k + (.008 + .016 * k) * on))
        F.append(f)
    s = rejilla(F, 'pano'); suaviza(s, 2, .5, False); o += [grosor(s, .013), tubo(F[-1][::2] , .0085, lados=7), tubo([f[0] for f in F[::2]], .0085, lados=7), tubo([f[-1] for f in F[::2]], .0085, lados=7)]


def ninfa():
    """Aguadora coronada de laurel: vacía un cántaro desde la cadera izquierda, entre tules, sobre una roca"""
    def p(c):
        erguida(c, 10, (10, 16, 4), -4); c.brazo('L', (.295, -.110, .955), (.44, .14, 1.05), dedos=(-.05, -.97, .05), eje=(.95, .0, .25), clav=(2, 0)); c.dedos('L', RIZO, abre=4); c.brazo('R', (.040, -.300, 1.120), (-.32, -.12, 1.10), dedos=(.93, -.25, -.12), eje=(-.10, -.45, .85), clav=(2, -8)); c.dedos('R', RIZO, abre=3)
        c.pierna('R', (-.085, .015, .115), pie=14); c.pierna('L', (.12, -.10, .125), rodilla=(.12, -1, .4), pie=22, talon=-10)
    c, o = mujer(p, .05, .07, 3, True); rolla(c, o, V((.22, -.05, 1)).normalized()); Mc = c.Mcabeza; R_ = random.Random(4)
    o += laurel([Mc @ V((s * x, y, z)) for s, x, y, z in ((1, .010, -.122, 1.640), (1, .055, -.092, 1.645), (1, .086, -.02, 1.655), (1, .075, .06, 1.645))], .0105, 13) + laurel([Mc @ V((-x, y, z)) for x, y, z in ((.010, -.122, 1.640), (.055, -.092, 1.645), (.086, -.02, 1.655), (.075, .06, 1.645))], .0105, 13)
    B = V((.275, -.225, 1.095)); e = V((.04, -.90, -.42)).normalized(); o.append(revolucion([(.003, -.15), (.050, -.146), (.058, -.130), (.095, -.070), (.108, -.010), (.098, .050), (.062, .105), (.044, .135), (.046, .165), (.068, .190), (.072, .198), (.060, .198), (.036, .160), (.003, .150)], B, e, 40, ondula=lambda r, a: .0)); up = V((0, -.4, .9)).normalized(); up = (up - e * up.dot(e)).normalized(); o.append(tubo(curva([B + e * .165 + up * .045, B + e * .150 + up * .105, B + e * .06 + up * .135, B - e * .01 + up * .100], 12), .0115, lados=8)); o += [tubo([B + e * h + (up * math.cos(a) + e.cross(up) * math.sin(a)) * r for a in np.linspace(0, 6.28, 41)[:-1]], .0055, True, 6) for h, r in ((.030, .104), (-.045, .104))]
    roca = Campo((-.55, -.50, -.30), (.55, .50, .12), .012)
    for i in range(16): a = i * 2.4; q = .10 + .024 * i; roca.bola((math.cos(a) * q * .85, math.sin(a) * q * .75, -.12 + R_.uniform(-.05, .02)), (R_.uniform(.12, .17), R_.uniform(.10, .15), R_.uniform(.10, .15)), (R_.uniform(-25, 25), R_.uniform(-25, 25), R_.uniform(0, 90)), .025)
    r = roca.malla('roca', 1)
    for v in r.data.vertices: v.co.z = min(v.co.z, .004) if v.co.z > -.24 else -.24
    pliega(r, (.4, .3, 1), .020, 9, 5, None, 3); o.append(r)
    for i in range(15):      # tules y hojas de agua por detrás y a los lados
        a = rad(100 + 172 * i / 14 + R_.uniform(-5, 5)); d = V((math.sin(a), -math.cos(a), 0)); h = R_.uniform(.42, .86); b = d * R_.uniform(.28, .34); c0 = V((0, 0, -.06)); L = [b + c0, b + d * .02 + V((0, 0, h * .55)), b + d * (.05 + .08 * (i % 3)) + V((0, 0, h))]
        if i % 3 == 1: o += [tubo(curva(L, 8), .0085, lados=7), revolucion([(.004, -.075), (.019, -.066), (.021, 0), (.019, .062), (.006, .074), (.004, .115)], L[-1], (L[-1] - L[1]).normalized(), 12)]
        else: L.append(L[-1] + d * .10 + V((0, 0, -.02 - .05 * (i % 2)))); o.append(tubo(curva(L, 12), [.014, .018, .021, .023, .024, .024, .023, .021, .018, .014, .009, .003], lados=8, aplana=(1, .35), arriba=d.cross(V((0, 0, 1)))))
    return cierra(c, o, det=[B, B + e * .15], voxel=.0048)


def justicia():
    """Espada en alto en la derecha y balanza en la izquierda"""
    def p(c):
        erguida(c, 4, (0, 8, 0), 3); c.brazo('R', (-.460, -.130, 1.700), (-.46, .02, 1.42), dedos=(.55, -.80, .10), eje=(-.15, .10, 1), clav=(16, 0)); c.brazo('L', (.500, -.180, 1.420), (.42, .02, 1.22), dedos=(.30, -.90, -.10), eje=(-.60, -.2, .75), clav=(8, 0))
        for l in 'LR': c.dedos(l, PUNO, abre=-4); c.cierra_pulgar(l)
        c.pierna('R', (-.085, .015, .115), pie=14); c.pierna('L', (.12, -.08, .125), rodilla=(.12, -1, .4), pie=22, talon=-10)
    c, o = mujer(p, .05, .07, 9, True); rolla(c, o, V((.18, -.05, 1)).normalized()); g = c.agarre('R')[0]; e = V((-.12, -.05, 1)).normalized(); o += [tubo([g - e * .10, g + e * .09], .013, lados=8), revolucion([(.003, -.02), (.021, -.008), (.021, .008), (.003, .02)], g - e * .115, e, 12), tubo([g + e * .10 + V((-.10, 0, -.01)), g + e * .10 + V((.10, 0, .01))], [.012, .012], lados=8), tubo([g + e * .10, g + e * .70, g + e * .80], [.026, .021, .003], lados=8, aplana=(1, .38), arriba=(1, 0, 0))]
    b = c.agarre('L')[0]; o += [tubo([b + V((0, 0, .05)), b + V((0, 0, -.09))], .010, lados=8), tubo(curva([b + V((-.215, 0, -.10)), b + V((-.10, 0, -.075)), b + V((0, 0, -.09)), b + V((.10, 0, -.075)), b + V((.215, 0, -.10))], 16), .011, lados=8)]
    for s in (1, -1):      # platillos con sus tres tirantes
        q = b + V((s * .215, 0, -.10)); f = q + V((0, 0, -.34)); o += [tubo([q, f + V((.098 * math.cos(a), .098 * math.sin(a), .012))], .0052, lados=5) for a in (.5, 2.6, 4.7)] + [revolucion([(.003, -.036), (.055, -.030), (.092, -.006), (.106, .014), (.098, .016), (.05, -.012), (.003, -.018)], f, (0, 0, 1), 26)]
    return cierra(c, plinto(o, .70, .60, z=.036), det=[b])


def danzantes():
    """Dos figuras lado a lado: se abrazan por la cintura y juntan en arco los brazos de fuera"""
    X = .235
    def p(c):
        erguida(c, 6, (-4, 16, 0), -5); c.brazo('R', (-.065 + X, -.075, 1.990), (-.36, -.02, 1.70), dedos=(.80, -.05, .45), eje=(-.35, .60, .60), clav=(26, 0)); c.dedos('R', SUAVE, abre=3); c.brazo('L', (.44, .175, 1.120), (.42, .10, 1.24), dedos=(.92, .10, -.10), eje=(.05, .25, .95), clav=(2, 4)); c.dedos('L', RIZO, abre=3)
        c.pierna('R', (-.115, .05, .115), pie=18); c.pierna('L', (.070, -.11, .125), rodilla=(.0, -1, .4), pie=10, talon=-14)
    c, o = mujer(p, .26, .11, 6, True); r = c.r1
    for l in 'LR': o.append(zapato(c, l))
    a = une([x for x in o if len(x.data.vertices) > 2], .0046, 1); cara = c.Mcabeza @ V((0, -.10, 1.525)); a.data.transform(M.Translation((-X, 0, 0))); b = a.copy(); b.data = a.data.copy(); bpy.context.scene.collection.objects.link(b); b.data.transform(M.Scale(-1, 4, (1, 0, 0)) @ M.Rotation(rad(0), 4, 'Z')); b.data.flip_normals(); z = min(v.co.z for v in a.data.vertices)
    a = une([a, b, caja((1.05, .56, .06), (0, 0, z - .012), bisel=.008)], .0050, 1); cara -= V((X, 0, 0)); barro(a, .6, cara); z = min(v.co.z for v in a.data.vertices); u = V((0, 0, -z)); a.data.transform(M.Translation(u)); s = V((-cara.x, cara.y, cara.z)); m = c.agarre('R')[0] - V((X, 0, 0)); return a, cara + u, [m + u, m + u], [s + u]


def madre():
    """Sentada en un bloque, de rebozo, con un niño envuelto en el brazo derecho"""
    def p(c):
        c.gira('pelvis', mueve=(0, .10, -.42)); c.gira('lomo', cabeceo=2); c.gira('torax', cabeceo=3); c.gira('pecho', cabeceo=3); c.gira('cuello', cabeceo=5, giro=-8); c.gira('cabeza', cabeceo=12, giro=-20)
        c.brazo('R', (-.030, -.265, .800), (-.34, -.02, .80), dedos=(.90, -.25, .10), eje=(-.05, -.5, .85), clav=(1, -4)); c.dedos('R', RIZO, abre=2); c.brazo('L', (.060, -.275, .905), (.35, -.02, .82), dedos=(-.92, -.20, .10), eje=(.05, -.45, .88), clav=(1, -6)); c.dedos('L', RIZO, abre=2)
        for l, (x, y) in (('L', (.13, -.44)), ('R', (-.13, -.38))): c.pierna(l, (x, y, .085), rodilla=(0, -1, 1.2), pie=10)
    c = Mujer(2); p(c); o = c.aplica(); cabeza_firme(c, 1.415); o += rasgos_mujer(c); viste(c, o); peinado(c, o); c.tb_ob = recorta(c.m1, c.wbrazo < .45, 'sinbrazos'); c.tb_ob.hide_render = True; ar = bvh(c.tb_ob); zp = c.punto('pecho', .1).z; r = c.r1
    h = faldon(ar, zp, .05, lambda z: (0, float(np.interp(z, [.3, .60, 1.0], [-.08, -.02, c.punto('pecho').y]))), .016, .06, n=170, m=96, pliegues=8, amp=.022, sem=4); suaviza(h, 3, .5, False); pliega(h, azimut(0, -.1, .30), .024, 6, 1.0, lambda q: min(1, max(0, (.50 - q.z) / .12)), 5); lz = min(bordes(h), key=lambda l: sum(x.z for x in l) / len(l)); o += [grosor(h, .013), tubo(lz[::3], .008, True, 7)] + mangas(c, 4, .026, .020, False, .88)
    t = recorta(c.m1, (r[:, 2] > 1.1) & (r[:, 2] < 1.40 + .2 * np.abs(r[:, 0])) & (c.wbrazo < .6), 'torso'); suaviza(t, 14, .5); infla(t, .022); o.append(grosor(t, .014)); g = (c.agarre('L')[0] + c.agarre('R')[0]) / 2; o += G.nino(g + V((-.02, -.035, .045)), Q((0, 1, 0), rad(207)), 1.25)
    nc = c.punto('cuello', .10); hom = recorta(c.m1, (r[:, 2] > .95) & (c.pesos(['ante', 'mano', *DEDOS], c.m1) < .5), 'hombros'); es = faldon(bvh(hom, t), nc.z + .005, nc.z - .46, ejez_(c, nc), .022, .05, n=170, m=56, abre=rad(24), pliegues=7, amp=.014, sem=6, tope=.30); suaviza(es, 6, .5, False); pliega(es, azimut(nc.x, nc.y, .22), .016, 8, 1.6, None, 3); L = bordes(es); o += [grosor(es, .013)] + [tubo(l[::3], .009, True, 7) for l in L] + [caja((.60, .46, .47), (0, .18, .235), bisel=.02)] + [zapato(c, l) for l in 'LR']
    return cierra(c, plinto(o, .78, 1.06, -.08, .06), det=[g + V((-.10, -.05, .14))], voxel=.0048)


if __name__ == '__main__':
    que, sal = sys.argv[-2:]; bpy.ops.wm.read_factory_settings(use_empty=True); guarda((r := globals()[que]())[0], que, sal, *r[1:])
