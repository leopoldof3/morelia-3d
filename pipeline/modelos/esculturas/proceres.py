"""Los hombres de bronce de plazas y jardines:  blender -b -P proceres.py -- <hidalgo|vasco|cervantes|ocampo|cardenas|mendoza|cuauhtemoc|fraile|busto> <carpeta>
Postura, traje y lo que llevan siguen fotos publicadas de cada estatua; las caras son genéricas. Metros del cuerpo base, de cara a -Y, sobre z = 0."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *
sys.path.append(os.path.join(AQUI, '..', 'tallas'))
import gente as G
from figuras import manga, zapato, c_arbol
from ropa import Pelo
PUNO = {'indice': (62, 82, 48), 'medio': (68, 84, 50), 'anular': (72, 86, 50), 'menique': (76, 86, 50)}
SUAVE = {'indice': (8, 14, 8), 'medio': (12, 18, 10), 'anular': (16, 22, 12), 'menique': (20, 24, 12)}
PINZA = {'indice': (34, 40, 22), 'medio': (38, 42, 24), 'anular': (42, 44, 24), 'menique': (46, 44, 24)}
FRENTE = V((0, -1, 0)); ORILLAS = {}; _grosor, _bordes = grosor, bordes


def grosor(ob, *a): ORILLAS[ob.name] = _bordes(ob); return _grosor(ob, *a)      # al dar grueso se cierra la orilla: se guarda antes para poder ribetearla
def bordes(ob): return ORILLAS.get(ob.name) or _bordes(ob)
G.grosor = grosor


def pecho(ar, x, z, of=.0): h = ar.ray_cast(V((x, -1, z)), V((0, 1, 0))); return (h[0] if h[0] else V((x, -.13, z))) + V((0, -of, 0)), (h[1] if h[0] else FRENTE)


# ------------------------------------------------------------------ prendas
def calzon(c, z0=1.03, z1=.075, off=.022, sem=0, hondo=.011, bota=.020):
    """Pantalón que cae al zapato, con arrugas en la ingle, la corva y el bajo; bota = vuelo del bajo"""
    r = c.r1; p = recorta(c.m1, (r[:, 2] < z0) & (r[:, 2] > z1) & (np.abs(r[:, 0]) < .245) & (c.wbrazo < .3), 'calzon'); suaviza(p, 14, .5); k = {s: (c.punto('muslo.' + l), c.punto('pierna.' + l), c.punto('pie.' + l)) for l, s in (('L', 1), ('R', -1))}
    lado = lambda q: 1 if min((q - k[1][i]).length for i in (1, 2)) < min((q - k[-1][i]).length for i in (1, 2)) else -1
    infla(p, lambda q: off + bota * max(0, 1 - (q - k[lado(q)][2]).length / .26)); pliega(p, (.12, .3, 1), hondo * .8, 9, 2.4, None, sem, .03)
    pliega(p, lambda q: (math.atan2(q.x - k[lado(q)][1].x, -(q.y - k[lado(q)][1].y)) * .08, q.z + .3 * q.y + lado(q)), hondo * 1.3, 13, 4, lambda q: max(0, 1 - (q - k[lado(q)][1]).length / .14) + max(0, 1 - (q - k[lado(q)][2]).length / .17), sem + 5, .02)
    return [grosor(p, .012)] + [tubo(l[::2], .0065, True, 7) for l in sorted(bordes(p), key=lambda l: sum(x.z for x in l) / len(l))[:2]]


def botas(c, alto=.455, vuelta=.012):
    """Botas de montar: caña arrugada en el empeine, vuelta arriba y tacón"""
    r = c.r1; o = []
    for l, s in (('L', 1), ('R', -1)):
        t, k, pu = c.punto('pie.' + l), c.punto('pierna.' + l), c.punto('punta.' + l); d = (k - t).normalized(); q = (r[:, 2] < alto) & (r[:, 0] * s > 0) & (r[:, 2] > .05) & (c.wbrazo < .3); b = recorta(c.m1, q, 'cana'); suaviza(b, 14, .5); infla(b, .015)
        pliega(b, lambda z: (math.atan2(z.x - t.x, z.y - t.y) * .05, (z - t).dot(d)), .010, 17, 5, lambda z: max(0, 1 - abs((z - t).dot(d) - .08) / .10), 5 + s, .01); z = zapato(c, l); infla(z, .003); ab = bvh(b, z); o += [grosor(b, .014), z, tubo(anillo(ab, t + d * (alto - .10), d, .004, 48, .3), vuelta, True, 9, aplana=(2.2, .8), arriba=d)]
    return o


def chaleco(c, botones=6, off=.014):
    r = c.r1; h = recorta(c.m1, (r[:, 2] > .97) & (r[:, 2] < 1.40) & (np.abs(r[:, 0]) < .135) & (r[:, 1] < .02) & (c.wbrazo < .3), 'chaleco'); suaviza(h, 18, .5); infla(h, off); a = bvh(h); zt, xt = c.punto('torax').z, c.punto('torax').x; o = [grosor(h, .012)]
    for z in np.linspace(zt - .16, zt + .09, botones): p, n = pecho(a, xt, z); o.append(boton(p, n))
    return o


def boton(p, n, r=.0095): return revolucion([(.003, -.004), (r, 0), (r * .8, .005), (.002, .007)], p, n, 10)


def abrigo(c, z1=.48, ang=34, cierra=False, sem=5, off=.026, vuelo=.05, amp=.016, pliegues=6, z0=.985):
    """Levita o saco: talle entallado, faldones hasta z1 abiertos 'ang' grados a cada lado del frente"""
    r = c.r1; ab = np.clip((r[:, 2] - 1.17) * .36, .0, .066) if cierra else np.clip((r[:, 2] - 1.03) * .24, .020, .072); q = (r[:, 2] > z0) & (r[:, 2] < 1.402 + .22 * np.abs(r[:, 0])) & (c.wbrazo < .6) & ~((np.abs(r[:, 0]) < ab) & (r[:, 1] < -.02)); t = recorta(c.m1, q, 'levita'); suaviza(t, 20, .5); infla(t, off)
    for s in (1, -1): pliega(t, (.4 * s, 0, 1), .010, 9, 2.6, lambda q: min(1, max(0, .5 + s * q.x * 8)), 8 + s)
    zc = c.punto('lomo', .25).z; f = faldon(bvh(c.tb_ob), zc + .03, z1, G.centro(c), off + .002, vuelo, n=150, m=54, abre=rad(ang) if ang else None, pliegues=pliegues, amp=amp, sem=sem); pliega(f, azimut(0, 0, .22), .010, 7, 1.4, lambda p: min(1, max(0, (zc - p.z) / .15)), sem); c.saco = t; c.faldones = f
    return [grosor(t, .014), grosor(f, .013)] + [tubo(l[::3], .0062, True, 7) for l in bordes(f)[:1]] + [tubo(l[::2], .012, True, 8) for l in bordes(t) if abs(sum(x.x for x in l) / len(l) - c.punto('torax').x) > .10]


def solapas(c, abajo=1.05, ancho=.026, cuello=.015):
    """Solapas que bajan del cuello al primer botón"""
    r = c.r1; at = bvh(c.saco); o = []
    for s in (1, -1):
        ps = []
        for z, x in ((1.392, .060), (1.355, .078), (1.30, .082), (1.22, .064), ((1.22 + abajo) / 2, .042), (abajo, .016)): i = np.argmin(np.hypot(r[:, 0] - s * x, r[:, 2] - z) + (r[:, 1] > (.03 if z > 1.33 else -.02)) * 9 + (r[:, 1] < (-.115 if z > 1.33 else -9)) * 9); ps.append(V(c.co1[i]) + V((0, -.032, 0)))
        ps = curva(ps, 26); o.append(tubo(ps, [.008 + ancho * math.sin(min(1, (i + 2) / 22) * math.pi) ** .8 for i in range(26)], lados=12, aplana=(.34, 1.0), arriba=(0, -1, 0)))
    nc = c.punto('cuello', .15); N = c.P['cuello'].to_quaternion() @ V((0, 1, 0)); return o + [tubo([x + V((0, .004, 0)) for x in anillo(c.tb, nc + V((0, .006, .006)), N * .6 + V((0, 0, .5)), .018, 48, .3)][6:43], cuello, lados=10, aplana=(2.4, .6), arriba=(0, 0, 1))]


def corbatin(c, mono=True):
    nc = c.punto('cuello', .15); N = c.P['cuello'].to_quaternion() @ V((0, 1, 0)); o = [tubo(anillo(c.tb, nc + N * dz, N, .007, 48, .3), rr, True, 9, aplana=(1.6, .8), arriba=(0, 0, 1)) for dz, rr in ((.0, .012), (.022, .012), (.042, .009))]; f, _ = pecho(bvh(*o), nc.x, nc.z - .004, .008)
    if mono: return o + [revolucion([(.003, -.013), (.014, -.008), (.015, .006), (.004, .013)], f, (1, 0, 0), 12)] + [tubo([f, f + V((s * .030, -.004, .010)), f + V((s * .060, .006, .002))], [.008, .018, .013], lados=9, aplana=(.5, 1), arriba=(0, -1, 0)) for s in (1, -1)]
    a = bvh(c.m1); L = [pecho(a, nc.x, nc.z - .01 - .022 * i, .022)[0] for i in range(11)]; return o + [revolucion([(.003, -.016), (.015, -.010), (.019, .006), (.005, .014)], f, (0, -.2, -1), 12), tubo(L, [.012 + .0012 * i for i in range(11)], lados=9, aplana=(1.6, .45), arriba=(1, 0, 0))]


def mangas(c, sem=5, off=.020, campana=.004, vuelta=True, t1=.94):
    o = []
    for l in 'LR':
        m = manga(c, l, off, -.05, t1, crece=.06, campana=campana, sem=sem, cuadros=14); o.append(grosor(m, .010)); a = bvh(m, c.choque); u, e = c.punto('mano.' + l), c.punto('ante1.' + l); d = (u - e).normalized()
        if vuelta: o.append(tubo(anillo(a, e.lerp(u, t1 - .06), d, .003, 40, .13), .011, True, 9, aplana=(2.2, .6), arriba=d))
    return o


def corto(c, sem=5, entrada=0., nuca=1.50):
    """Pelo corto peinado hacia atrás"""
    pe = Pelo(c, sem); pe.casco(lambda x, y: 1.648 + entrada if y < -.09 else (1.60 if y < -.03 else nuca), .006)
    for f0, n in ((6, 16), (30, 26), (54, 34)):
        for i in range(n):
            a = (360 * i / n + f0 + 180) % 360 - 180
            if abs(a) > (34 if f0 > 6 else 0): pe.mechon(a, f0, min(f0 + 34, 82 if abs(a) < 110 else 104), r=.0095, off=.006, riza=6, fin=.35, n=8)
    return pe.obs


def bigote(c, caida=.012, r=1.):
    M_ = c.Mcabeza; ar = c_arbol(c); o = []
    for s in (1, -1):
        for k in range(4): ps = [pecho(ar, s * x, z - k * .0024, f)[0] for x, z, f in ((.004, 1.5365, .003), (.015, 1.5340, .006), (.027, 1.528, .005), (.034, 1.528 - caida, .005))]; o.append(tubo([M_ @ p for p in curva(ps, 8)], [q * r for q in (.0035, .0048, .0054, .0052, .0045, .0036, .0026, .0014)], lados=6))
    return o


def sienta(c, manos, cabeza=(4, 0, 0), pies=((.155, -.47), (-.155, -.43)), inclina=-2):
    """Sentado con los antebrazos en los brazos del sillón"""
    c.gira('pelvis', cabeceo=inclina, mueve=(0, .10, -.405)); c.gira('lomo', cabeceo=inclina); c.gira('torax', cabeceo=3); c.gira('pecho', cabeceo=2); c.gira('cuello', cabeceo=cabeza[0] * .5, giro=cabeza[1] * .4); c.gira('cabeza', cabeceo=cabeza[0], giro=cabeza[1], ladeo=cabeza[2])
    for l, s in (('L', 1), ('R', -1)):
        c.brazo(l, (s * .265, -.255, .735), (s * .36, .16, .72), dedos=(s * -.10, -.80, -.55), eje=(s * -.95, .05, .1), clav=(1, 0)); c.dedos(l, manos, pulgar=(8, 8, 8), abre=3)
    for (l, s), (x, y) in zip((('L', 1), ('R', -1)), pies): c.pierna(l, (x, y, .085), rodilla=(s * .10, -1, 1.2), pie=16)


def sillon(ancho=.66, hondo=.62, alto=.98):
    """Sillón frailero de costados macizos, con respaldo y remates"""
    w = ancho / 2; o = [caja((ancho, hondo, .07), (0, .12, .435), bisel=.008), caja((ancho, .07, alto), (0, .12 + hondo / 2 - .03, alto / 2), bisel=.008)] + [caja(d, (x, .12 + hondo / 2 + .008, z), bisel=.006) for d, x, z in (((ancho - .02, .03, .07), 0, alto - .045), ((ancho - .02, .03, .07), 0, .50), ((ancho - .02, .03, .08), 0, .05), *(((.07, .03, alto - .02), s * (w - .045), alto / 2) for s in (1, -1)))]
    for s in (1, -1): o += [caja((.06, hondo, .44), (s * (w - .02), .12, .22), bisel=.008), caja((.05, hondo - .10, .20), (s * (w - .02), .14, .54), bisel=.006), tubo([(s * (w - .01), .44, .665), (s * (w - .01), .12, .672), (s * (w - .01), -.16, .668), (s * (w - .01), -.215, .655)], [.038, .040, .043, .034], lados=12, aplana=(.75, 1.2), arriba=(0, 0, 1)), revolucion([(.002, -.045), (.032, -.042), (.040, 0), (.032, .042), (.002, .045)], (s * (w - .01), -.215, .645), (1, 0, 0), 16), revolucion([(.03, 0), (.036, .02), (.018, .045), (.030, .07), (.004, .10)], (s * (w - .04), .12 + hondo / 2 - .03, alto - .03), (0, 0, 1), 14)]
    return o


def plinto(o, dx=.62, dy=.52, y=0., alto=.05, z=.004): return o + [caja((dx, dy, alto), (0, y, z - alto / 2), bisel=.006)]


def cierra(c, obs, barro_=.6, det=(), voxel=.0045):
    """Funde todo, apoya la base en cero y devuelve lo que pide taller.guarda"""
    cara = c.Mcabeza @ V((0, -.11, 1.55)); m = [c.agarre(l)[0] for l in 'LR']; a = une([o for o in obs if o and len(o.data.vertices) > 2], voxel, 1); barro(a, barro_, cara); z = min(v.co.z for v in a.data.vertices); a.data.transform(M.Translation((0, 0, -z))); u = V((0, 0, -z)); return a, cara + u, [q + u for q in m], [V(d) + u for d in det]


def nuevo(pose, orejas=True):
    c, o = G.cuerpo_en(pose, orejas); c.DESP = c.P['pecho'].translation - V((0, .02, 1.28)); c.tb_ob = recorta(c.m1, c.wbrazo < .45, 'sinbrazos'); c.tb_ob.hide_render = True; return c, o


def de_pie(c, giro=0, ladeo=0, cabeza=(4, 0, 0), pies=((.12, -.05, 16), (-.13, .05, 26))):
    G.tronco(c, giro, ladeo, cabeza, .004)
    for l, (x, y, g) in zip('LR', pies): c.pierna(l, (x, y, .085), pie=g)


# ------------------------------------------------------------------ las estatuas
def ocampo():
    """De levita y chaleco, la derecha al pecho y carpeta en la izquierda"""
    def p(c):
        de_pie(c, 4, 2, (3, 8, 0)); c.brazo('R', (-.100, -.205, 1.225), (-.37, .0, 1.08), dedos=(.90, .10, .30), eje=(-.24, -.12, .92), clav=(2, -6)); c.dedos('R', SUAVE, pulgar=(4, 6, 6), abre=2); c.brazo('L', (.315, -.090, .885), (.38, .14, 1.10), dedos=(-.05, -.30, -1), eje=(0, -1, .25)); c.dedos('L', PUNO); c.cierra_pulgar('L', .6)
    c, o = nuevo(p, False); o += calzon(c, sem=3) + [zapato(c, l) for l in 'LR'] + chaleco(c) + abrigo(c, .50, 40) + solapas(c) + corbatin(c) + mangas(c); o += corto(c, 7, -.002, 1.475)
    g = c.agarre('L')[0]; q = Q((0, 0, 1), rad(-8)) @ Q((1, 0, 0), rad(-14)); o += [caja((.040, .30, .215), g + V((.004, -.02, -.060)), q, .005), caja((.052, .31, .012), g + V((.004, -.02, -.060)) + q @ V((0, 0, .107)), q, .003)]
    return cierra(c, plinto(o))


def cardenas():
    """Traje de calle, la derecha recargada en el muro y el sombrero en la izquierda"""
    def p(c):
        de_pie(c, 0, -2, (2, -4, 0), ((.135, -.03, 14), (-.12, .04, 24))); c.brazo('R', (-.560, -.110, 1.105), (-.42, .10, 1.20), dedos=(-.80, -.50, -.12), eje=(.42, -.86, .05), clav=(4, -2)); c.dedos('R', {k: (4, 8, 6) for k in PUNO}, pulgar=(-6, 6, 6), abre=5); c.brazo('L', (.320, -.080, .880), (.38, .14, 1.10), dedos=(-.02, -.22, -1), eje=(.1, -1, .2)); c.dedos('L', PINZA); c.cierra_pulgar('L', .5)
    c, o = nuevo(p); o += calzon(c, off=.026, sem=8, hondo=.013, bota=.026) + [zapato(c, l) for l in 'LR'] + chaleco(c, 0, .010) + abrigo(c, .79, 5, True, off=.028, vuelo=.012, amp=.006, z0=.96) + solapas(c, 1.14, .022, .013) + corbatin(c, False) + mangas(c, 11, .024, .006, False); a = bvh(c.saco, c.faldones); x = c.punto('torax').x
    for z in (1.12, 1.04, .96): q, n = pecho(a, x + .012, z); o.append(boton(q, n, .012))
    for s in (1, -1): q, n = pecho(a, x + s * .115, .905, .004); o.append(caja((.105, .012, .040), q, Q((0, 0, 1), rad(s * 28)), .004))      # carteras de las bolsas
    q, n = pecho(a, x + .095, 1.235, .003); o.append(caja((.070, .010, .014), q, Q((0, 0, 1), rad(18)) @ Q((0, 1, 0), rad(-8)), .003)); o += corto(c, 5) + bigote(c, .004, .8)
    g = c.agarre('L')[0]; e = V((.90, .16, -.10)).normalized(); onda = lambda r, a: .012 * math.sin(2 * a + .6) * max(0, (r - .10) / .09); o.append(revolucion([(.03, -.004), (.11, -.004), (.185, -.003), (.189, .001), (.185, .006), (.112, .007), (.108, .026), (.101, .075), (.080, .094), (.05, .088), (.003, .090)], g + V((.012, -.010, -.155)), e, 52, (1, .86), onda, (0, 0, 1)))
    return cierra(c, plinto(o, .66, .50))


def hidalgo():
    """Sotana de calle ceñida con banda, estandarte en la derecha y la izquierda tendida"""
    def p(c):
        de_pie(c, 0, -2, (0, 14, 0), ((.125, -.09, 14), (-.12, .05, 24))); c.brazo('R', (-.350, -.235, 1.480), (-.47, .02, 1.22), dedos=(.55, -.80, .12), eje=(-.12, .08, 1), clav=(10, -8)); c.dedos('R', PUNO, abre=-4); c.cierra_pulgar('R')
        c.brazo('L', (.085, -.330, 1.075), (.36, .02, 1.05), dedos=(-.86, -.46, .06), eje=(.40, -.80, .28), clav=(1, -8)); c.dedos('L', SUAVE, abre=4)
    c, o = nuevo(p); o += calzon(c, z0=.70, z1=.15, sem=2) + [zapato(c, l) for l in 'LR'] + G.tunica(c, vuelo=.075, pliegues=6, amp=.026, sem=4, z1=.27, hondo=.016, ciñe=.018); b = bvh(c.falda); o += [tubo(anillo(b, c.punto('pelvis') * 0 + V((c.punto('pelvis').x, c.punto('pelvis').y, .275)), (0, 0, 1), .001, 90), .0075, True, 7)] + mangas(c, 9, .024, .008)
    zc = c.zc; cn = c.punto('lomo', .35)      # banda de tres vueltas con su nudo y cabos al costado
    for dz, rr in ((-.026, .013), (0, .015), (.026, .013)): o.append(tubo(anillo(b, cn + V((0, 0, dz)), (.03, 0, 1), .004, 72), rr, True, 9, aplana=(1.3, .7), arriba=(0, 0, 1)))
    k = V((cn.x + .150, cn.y - .075, zc)); o.append(revolucion([(.004, -.026), (.028, -.016), (.030, .012), (.006, .026)], k, (.7, -.7, 0), 14)); fa = bvh(c.falda)
    for x, L in ((.02, .33), (-.02, .25)):
        ps = [k]
        for i in range(1, 8): z = zc - L * i / 7; d = V((.72, -.62 + x * 4, 0)).normalized(); h = fa.ray_cast(V((cn.x, cn.y, z)) + d * .8, -d, .8); ps.append((h[0] if h[0] else k) + d * .012)
        o.append(tubo(ps, [.014 + .003 * i for i in range(8)], lados=8, aplana=(1.4, .4), arriba=d.cross(V((0, 0, 1)))))
    # pecho cruzado de anchas solapas, abotonado al costado
    a = bvh(c.tor, c.falda); x = c.punto('torax').x
    for s in (1, -1): ps = curva([pecho(a, x + s * u, z, .006)[0] for u, z in ((.062, 1.385), (.088, 1.33), (.095, 1.26), (.055, 1.18), (-.02 if s > 0 else .02, 1.09))], 22); o.append(tubo(ps, [.010 + .026 * math.sin(min(1, (i + 2) / 20) * math.pi) ** .8 for i in range(22)], lados=12, aplana=(.34, 1), arriba=(0, -1, 0)))
    o += [boton(*pecho(a, x + .070, z), r=.011) for z in (1.16, 1.11)] + [tubo([pecho(a, x + .075 + .015 * i / 9, zc - .05 - .62 * i / 9 * .98, .003)[0] for i in range(10)], .005, lados=6)] + corbatin(c)[:3]
    pe = Pelo(c, 9); [pe.mechon(d, 62 if abs(d) < 120 else 50, 98 if abs(d) < 120 else 112, cuelga=.012, r=.0125, off=.004, riza=10, abre=8 if d > 0 else -8, fin=.3) for d in [*range(72, 181, 7), *range(-179, -71, 7)]]; [pe.mechon(d, 78, 100, cuelga=.01, r=.011, off=.010, riza=14, fin=.3) for d in [*range(80, 181, 12), *range(-176, -79, 12)]]; o += pe.obs      # calvo, con pelo a los lados
    # asta con moharra y la bandera recogida, que cae en pliegues
    g = c.agarre('R')[0]; o += [tubo([(g.x, g.y, .0), (g.x, g.y, 1.2), (g.x, g.y, 2.48)], .0135, lados=10), revolucion([(.004, -.02), (.020, -.012), (.014, .010), (.030, .035), (.020, .085), (.002, .155)], (g.x, g.y, 2.48), (0, 0, 1), 12, (1, .5))]; F = []; m, n = 54, 60
    for i in range(m + 1):
        v = i / m; z = 2.42 - .78 * v; f = []
        for j in range(n + 1):
            u = j / n; an = 2 * math.pi * u; R = (.024 + .078 * math.sin(min(1, v * 1.15 + .08) * math.pi * .62) ** 1.1) * (1 - .35 * max(0, (v - .8) / .2)); on = math.sin(an * 5 + 2.2 * v + math.sin(an * 2)); f.append(V((g.x - .030 * v - .040 * math.sin(v * 2.6), g.y + .030 * v, z - .10 * v * math.sin(an + .8) ** 2)) + V((math.sin(an), -math.cos(an) * .72, 0)) * R * (1 + .30 * math.copysign(abs(on) ** .7, on) * min(1, v * 3)))
        F.append(f)
    t = rejilla(F, 'bandera'); o += [grosor(t, .010), tubo(F[-1][:-1:2], .007, True, 7)]
    return cierra(c, plinto(o, .86, .60), det=[g + V((0, 0, .5))])


def vasco():
    """Don Vasco sentado: hábito, esclavina y capa que cubre el sillón"""
    c, o = nuevo(lambda c: sienta(c, SUAVE, (3, 0, 0))); ar = bvh(c.tb_ob); zp = c.punto('pecho', .1).z; pe_ = c.punto('pelvis'); e = lambda z: (0, float(np.interp(z, [.3, .60, 1.0], [-.08, -.02, c.punto('pecho').y])))
    h = faldon(ar, zp, .055, e, .016, .05, n=170, m=96, pliegues=7, amp=.020, sem=4); suaviza(h, 3, .5, False); pliega(h, azimut(0, -.1, .30), .022, 6, 1.0, lambda p: min(1, max(0, (.50 - p.z) / .12)), 5); pliega(h, lambda p: (p.x, p.z * 1.2 - .4 * p.y), .010, 8, 1.6, lambda p: max(0, 1 - abs(p.z - .62) / .16), 8); o += [grosor(h, .013)] + [tubo(min(bordes(h), key=lambda l: sum(x.z for x in l) / len(l))[::3], .008, True, 7)] + [zapato(c, l) for l in 'LR'] + mangas(c, 4, .030, .030, False, .90) + sillon()
    r = c.r1; t = recorta(c.m1, (r[:, 2] > 1.1) & (r[:, 2] < 1.41) & (c.wbrazo < .6), 'torso'); suaviza(t, 14, .5); infla(t, .022); o.append(grosor(t, .014)); nc = c.punto('cuello', .10); hom = recorta(c.m1, (r[:, 2] > .95) & (c.pesos(['ante', 'mano', *DEDOS], c.m1) < .5), 'hombros')
    es = faldon(bvh(hom, t), nc.z + .015, nc.z - .30, ejez_(c, nc), .020, .05, n=150, m=44, pliegues=6, amp=.012, sem=6, tope=.30); suaviza(es, 6, .5, False); pliega(es, azimut(nc.x, nc.y, .22), .013, 8, 1.6, None, 3); o += [grosor(es, .013), tubo(min(bordes(es), key=lambda l: sum(x.z for x in l) / len(l))[::3], .0075, True, 7), tubo(anillo(c.tb, nc + V((0, 0, .022)), (0, -.25, 1), .012, 48, .3), .017, True, 10, aplana=(2., .8), arriba=(0, 0, 1))]
    # capa: baja de los hombros por fuera de los brazos del sillón hasta el piso
    den = bvh(hom, es, *[x for x in o if x.name.startswith(('caja', 'manga', 'tubo'))]); F = []; pr = np.zeros(121)
    for i in range(70):
        v = i / 69; z = nc.z - .10 + (.03 - nc.z + .10) * v; med = rad(float(np.interp(v, [0, .3, .5, 1], [150, 128, 122, 128]))); cy = float(np.interp(v, [0, .4, 1], [nc.y, .06, .08])); R = []
        for j in range(121): an = (j / 120 * 2 - 1) * med; d = V((math.sin(an), math.cos(an), 0)); k = den.ray_cast(V((0, cy, z)) + d * .9, -d, .9); R.append(min(.9 - k[3], .47) if k[0] else .1)
        R = np.array(R)
        for _ in range(14): R = np.maximum(R, (np.roll(R, 1) + np.roll(R, -1)) / 2 * .998); R[0], R[-1] = R[1], R[-2]
        for _ in range(3): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
        R = np.maximum(R, pr - .001); pr = R.copy(); f = []
        for j in range(121): u = j / 120 * 2 - 1; on = math.sin(u * 17 + 1.4 * math.sin(v * 3 + u * 2)); on = math.copysign(abs(on) ** .7, on); f.append(V((0, cy, z)) + V((math.sin(u * med), math.cos(u * med), 0)) * (R[j] + .016 + .020 * v * (on + 1) + .004 * math.sin(u * 41 + v * 3)))
        F.append(f)
    k = rejilla(F, 'capa'); suaviza(k, 3, .5, False); o += [grosor(k, .014), tubo([f[0] for f in F[::2]] + F[-1][2:-2:3] + [f[-1] for f in F[::-2]], .010, lados=8)] + corto(c, 3, .008)
    return cierra(c, plinto(o, 1.04, 1.24, -.10, .06), voxel=.005)


def ejez_(c, nc): from figuras import ejez; return ejez((.8, nc.x, nc.y + .01), (1.45 + nc.z, nc.x, nc.y))


def cervantes():
    """Sentado, de jubón abotonado, gorguera, calzas, botas y el ferreruelo echado al hombro izquierdo"""
    c, o = nuevo(lambda c: sienta(c, {k: (30, 40, 22) for k in PUNO}, (3, -10, 0), ((.18, -.40), (-.15, -.50)))); r = c.r1; q = (r[:, 2] < 1.03) & (r[:, 2] > .42) & (np.abs(r[:, 0]) < .245) & (c.wbrazo < .3); g = recorta(c.m1, q, 'gregescos'); suaviza(g, 16, .5); infla(g, .024); pliega(g, (.1, 1, .1), .016, 12, 1.6, None, 4, .02); o += [grosor(g, .012)] + botas(c, .50) + mangas(c, 7, .024, 0, True, .92) + sillon()
    t = recorta(c.m1, (r[:, 2] > .93) & (r[:, 2] < 1.40 + .22 * np.abs(r[:, 0])) & (c.wbrazo < .6), 'jubon'); suaviza(t, 18, .5); infla(t, .022); pliega(t, (.3, 0, 1), .009, 9, 2.4, None, 3); c.saco = t; a = bvh(t); lz = min(bordes(t), key=lambda l: sum(x.z for x in l) / len(l)); o += [grosor(t, .014), tubo(lz[::2], .012, True, 8)]; z0, z1 = c.punto('lomo', .0).z, c.punto('pecho', .6).z; L = [pecho(a, c.punto('torax').x, z)[0] for z in np.linspace(z0, z1, 14)]; o += [tubo(L, .006, lados=6)] + [boton(p + V((0, -.004, 0)), FRENTE, .009) for p in L[1:]]
    for l in 'LR': o.append(tubo(anillo(bvh(t, c.m1), c.punto('brazo.' + l), c.punto('ante1.' + l) - c.punto('brazo.' + l), .020, 40, .2), .017, True, 9, aplana=(1.5, .8), arriba=c.punto('ante1.' + l) - c.punto('brazo.' + l)))      # hombreras
    nc = c.punto('cuello', .30); N = (c.P['cuello'].to_quaternion() @ V((0, 1, 0)) + V((0, .05, .8))).normalized(); u = N.cross(V((1, 0, 0))).normalized(); w = N.cross(u); F = []      # gorguera de lechuguilla
    for i in range(9): k = i / 8; F.append([nc + (u * math.cos(b) + w * math.sin(b)) * (.062 + .078 * k) + N * (.017 * math.sin(b * 22) * min(1, k * 3) - .012 * k) for b in np.linspace(0, 2 * math.pi, 309)])
    f = rejilla(F, 'gola'); f2 = f.copy(); f2.data = f.data.copy(); bpy.context.scene.collection.objects.link(f2); f2.data.transform(M.Translation(N * -.020)); o += [grosor(f, .008), grosor(f2, .008), revolucion([(.055, -.03), (.095, -.030), (.095, .012), (.055, .012)], nc, N, 30)]
    # ferreruelo: del hombro izquierdo al regazo y al piso, por dentro del brazo del sillón
    den = bvh(recorta(c.m1, r[:, 2] < 1.36), t, g, *[x for x in o if x.name.startswith(('caja', 'cana', 'manga'))]); F = []; pt = c.punto('brazo.L')
    for j in range(25):
        x = .085 + .185 * j / 24; ps = []
        for y, z in ((.24, 1.02), (.18, 1.20)): h = den.find_nearest(V((x + .03, y, z))); ps.append((h[0] if h[0] else V((x, y, z))) + V((0, .024, 0)))
        for k in range(46):
            v = k / 45; y = .10 - .62 * min(1, v * 1.45); h = den.ray_cast(V((x + .03 * (1 - v), y, 1.20 if y > .02 else 1.10)), V((0, 0, -1))); z = (h[0].z if h[0] else .5) if v < .69 else None
            if z is None: ps.append(V((x + .02 * math.sin(v * 9), ps[-1].y - .001, ps[-1].z - .030)))
            else: ps.append(V((x + .05 * (1 - v), y, z + .022)))
        ps = [p for p in ps if p.z > .25 + .05 * math.sin(j * .5)]; ps = curva(ps, 60)
        F.append(ps)
    F = [[F[j][k] + V((0, -.5, .8)) * (.019 * math.sin(j * 1.05 + math.sin(k * .1) * 1.3)) for j in range(25)] for k in range(60)]; t2 = rejilla(F, 'ferreruelo'); suaviza(t2, 5, .5); o += [grosor(t2, .013), tubo([f_[0] for f_ in F[::2]], .008, lados=7), tubo([f_[-1] for f_ in F[::2]], .008, lados=7)]
    o += corto(c, 8, .014) + G.barba(c, .045, 4) + bigote(c, .010, 1.2); return cierra(c, plinto(o, .84, 1.20, -.12, .06), voxel=.0048)


def mendoza():
    """El virrey: gorra de media vuelta, capa corta, calzas acuchilladas, botas y espada al costado"""
    def p(c):
        de_pie(c, 0, 2, (2, 12, 0), ((.12, -.10, 12), (-.13, .06, 28))); c.brazo('R', (-.245, -.200, 1.030), (-.42, .10, 1.06), dedos=(.45, -.75, -.30), eje=(.45, .1, .85), clav=(0, -4)); c.dedos('R', PINZA); c.cierra_pulgar('R', .5); c.brazo('L', (.270, -.090, .985), (.42, .16, 1.10), dedos=(-.25, -.75, -.45), eje=(-.5, .0, .8)); c.dedos('L', PUNO); c.cierra_pulgar('L', .6)
    c, o = nuevo(p); r = c.r1; g = recorta(c.m1, (r[:, 2] < 1.04) & (r[:, 2] > .60) & (np.abs(r[:, 0]) < .245) & (c.wbrazo < .3), 'gregescos'); suaviza(g, 16, .5); infla(g, lambda q: .018 + .030 * max(0, 1 - abs(q.z - .74) / .16)); pliega(g, (.05, .05, 1), .018, 13, 1., None, 4, .02); o += [grosor(g, .012)] + [tubo(l[::2], .011, True, 8) for l in bordes(g)[1:3]] + botas(c, .50) + chaleco(c, 7, .018) + mangas(c, 7, .024, 0, True)
    t = recorta(c.m1, (r[:, 2] > .97) & (r[:, 2] < 1.40 + .22 * np.abs(r[:, 0])) & (c.wbrazo < .6), 'jubon'); suaviza(t, 18, .5); infla(t, .020); pliega(t, (.3, 0, 1), .009, 9, 2.4, None, 3); c.tor = c.saco = t; c.falda = recorta(c.m1, r[:, 2] > .5, 'f'); c.falda.hide_render = True; c.zc = c.punto('lomo', .35).z; o.append(grosor(t, .014)); nc = c.punto('cuello', .16); o.append(tubo(anillo(c.tb, nc + V((0, 0, .02)), (0, -.25, 1), .010, 48, .3), .016, True, 10, aplana=(1.6, .9), arriba=(0, 0, 1)))
    o += G.manto(c, lambda z: (-46 - max(0, 1.30 - z) * 60, 30 + max(0, 1.30 - z) * 70) if z < 1.42 else None, .62, off=.034, vuelo=.12, amp=.030, pliegues=7, sem=8, hondo=.032, tope=.33, cola=.02) + G.barba(c, .045, 9) + corto(c, 6)
    # cinto, espada envainada hacia atrás y gorra
    ab = bvh(t, g); o.append(tubo(anillo(ab, c.punto('lomo', .05), (.06, 0, 1), .004, 64), .010, True, 8, aplana=(1.9, .7), arriba=(0, 0, 1))); h = V((.235, -.165, .985)); b = V((.370, .52, .52)); d = (b - h).normalized(); o += [tubo([h, h.lerp(b, .5), b], [.0135, .012, .007], lados=8, aplana=(1, .7)), tubo([h, h - d * .115], [.010, .012], lados=9), revolucion([(.003, -.018), (.019, -.008), (.019, .008), (.003, .018)], h - d * .128, d, 14), tubo([h + V((-.05, -.045, .045)), h, h + V((.05, .045, -.045))], .0075, lados=7)]
    Mc = c.Mcabeza; R = Mc.to_quaternion(); up = R @ V((.10, .10, 1)).normalized(); o += [revolucion([(.070, .0), (.104, -.004), (.118, .006), (.114, .020), (.106, .024), (.112, .038), (.104, .058), (.07, .072), (.003, .076)], Mc @ V((0, -.018, 1.640)), up, 44, (1.06, .92), lambda r_, a: .004 * math.sin(a * 13) * (r_ > .10)), tubo(curva([Mc @ V((.095, -.02, 1.665)), Mc @ V((.13, .04, 1.72)), Mc @ V((.11, .12, 1.735)), Mc @ V((.06, .19, 1.70))], 12), [.010, .015, .020, .023, .024, .024, .023, .021, .018, .014, .009, .003], lados=9, aplana=(.45, 1.2))]
    return cierra(c, plinto(o, .64, .54), det=[Mc @ V((0, -.05, 1.68))])


def cuauhtemoc():
    """Túnica corta de orla labrada, manto a la espalda, casquete y lanza de penacho en la izquierda en alto"""
    def p(c):
        de_pie(c, 0, 2, (-3, -12, 0), ((.13, -.08, 18), (-.13, .07, 28))); c.brazo('L', (.500, -.160, 1.475), (.46, .10, 1.24), dedos=(-.35, -.90, .15), eje=(.06, .1, 1), clav=(8, -4)); c.dedos('L', PUNO, abre=-4); c.cierra_pulgar('L'); c.brazo('R', (-.400, -.170, .985), (-.41, .16, 1.10), dedos=(-.35, -.75, -.45), eje=(.65, -.45, .35), clav=(0, 2)); c.dedos('R', SUAVE, abre=6)
    c, o = nuevo(p, False); o += G.tunica(c, vuelo=.085, pliegues=6, amp=.030, sem=9, z1=.40, hondo=.020, ciñe=.020) + G.cinto(c, caida=.30); f = bvh(c.falda); pe_ = c.punto('pelvis'); w = c.tor
    for z, rr in ((.405, .009), (.455, .006)): o.append(tubo(anillo(f, V((pe_.x, pe_.y, z)), (0, 0, 1), .003, 90), rr, True, 7))
    A = anillo(f, V((pe_.x, pe_.y, .430)), (0, 0, 1), .004, 88); o.append(tubo([p_ + V((0, 0, .014 * (1 if i // 2 % 2 else -1))) for i, p_ in enumerate(A)], .0055, True, 6))      # greca de la orla
    o += [tubo(l[::2], .010, True, 8) for l in bordes(w) if abs(sum(x.x for x in l) / len(l) - c.punto('torax').x) > .10]; a = bvh(w, c.falda); x = c.punto('torax').x
    q, n = pecho(a, x, 1.275, .002); o += [revolucion([(.004, -.004), (.066, -.004), (.070, .004), (.055, .010), (.050, .005), (.030, .007), (.022, .014), (.004, .017)], q, n, 30)] + [tubo(curva([pecho(a, x + s * u, z, .006)[0] for u, z in ((.085, 1.40), (.075, 1.36), (.045, 1.32))], 9), .0065, lados=6) for s in (1, -1)]
    o += G.manto(c, lambda z: (-88, 88) if z < 1.42 else None, .34, off=.034, vuelo=.09, amp=.030, pliegues=7, sem=3, hondo=.030, tope=.30, cola=.03) + G.melena(c, .075, sem=6)
    Mc = c.Mcabeza; o += [revolucion([(.094, -.012), (.104, -.008), (.104, .014), (.096, .018), (.092, .040), (.074, .078), (.045, .105), (.018, .120), (.003, .124)], Mc @ V((0, -.022, 1.625)), (Mc.to_3x3() @ V((0, -.10, 1))), 36, (1.10, .92))]
    for l, s in (('L', 1), ('R', -1)):      # huaraches y ajorcas
        t, k, pu = c.punto('pie.' + l), c.punto('pierna.' + l), c.punto('punta.' + l); d = (k - t).normalized(); b = bvh(c.m1); fw = (pu - t); fw.z = 0; fw.normalize(); o += [tubo(anillo(b, t + d * z, d, .002, 40, .10), rr, True, 7, aplana=(1.6, .8), arriba=d) for z, rr in ((.05, .008), (.27, .010), (.30, .007))]; m_ = t + fw * .06; o += [caja((.10, .27, .018), (t.x + fw.x * .055, t.y + fw.y * .055, .006), Q((0, 0, 1), math.atan2(fw.x, -fw.y)), .006), tubo([m_ + V((.045, 0, -.055)), m_ + V((0, 0, -.006)) - fw * .02, m_ + V((-.045, 0, -.055))], .0075, lados=7)]
        m, u = c.punto('mano.' + l), c.punto('ante1.' + l); e = (m - u).normalized(); ab = bvh(recorta(c.m1, c.pesos(['ante', 'mano.', 'brazo.'], c.m1) > .5)); o += [tubo(anillo(ab, u.lerp(m, v), e, .002, 40, .12), .009, True, 8, aplana=(1.8, .7), arriba=e) for v in (.80, .90)]
    g = c.agarre('L')[0]; o.append(tubo([(g.x - .070, g.y + .04, .0), (g.x, g.y, g.z), (g.x + .022, g.y - .01, 2.22)], .013, lados=10)); T = V((g.x + .022, g.y - .01, 2.10)); o += [revolucion([(.016, -.12), (.030, -.10), (.024, -.05), (.034, 0), (.026, .04), (.018, .06)], T, (0, 0, 1), 16)]
    for i in range(13): a = i * 2.4; o.append(tubo(curva([T + V((0, 0, .02)), T + V((math.cos(a) * .040, math.sin(a) * .040, .14)), T + V((math.cos(a) * .045 + .03, math.sin(a) * .045, .28)), T + V((math.cos(a) * .040 + .085, math.sin(a) * .04, .34 - .05 * (i % 3)))], 9), [.007, .011, .014, .015, .015, .014, .012, .009, .003], lados=7, aplana=(.6, 1.2)))
    return cierra(c, plinto(o, 1.00, .70), det=[T + V((0, 0, .1))])


def fraile():
    """El San Francisco de ../tallas, vaciado en bronce: hábito, capucha y cordón"""
    c, o = G.fraile(); return cierra(c, plinto(o, .72, .62))


def busto():
    """Busto de levita, cortado bajo el pecho, sobre su peana"""
    def p(c):
        de_pie(c, 0, 0, (2, 6, 0))
        for l in 'LR': G.brazo(c, l, 'cae')
    c, o = nuevo(p); o += chaleco(c, 4) + abrigo(c, .80, 30) + solapas(c, 1.10) + corbatin(c) + mangas(c, 3) + corto(c, 5) + bigote(c, .014, 1.1); cara = c.Mcabeza @ V((0, -.11, 1.55)); a = une([x for x in o if len(x.data.vertices) > 2], .0036, 1); b = bmesh.new(); b.from_mesh(a.data); zc = 1.135
    bmesh.ops.delete(b, geom=[v for v in b.verts if v.co.z < zc + 1.5 * max(0, abs(v.co.x) - .075) ** 1.35 or abs(v.co.x) > .262], context='VERTS'); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(a.data); b.free(); y = c.punto('torax').y - .02
    a = une([a, revolucion([(.115, -.215), (.115, -.19), (.095, -.175), (.062, -.150), (.050, -.105), (.056, -.050), (.085, -.010), (.092, .05)], (0, y, zc), (0, 0, 1), 36)], .0036, 1); barro(a, .5, cara); z = zc - .215; a.data.transform(M.Translation((0, -y, -z))); u = V((0, -y, -z)); return a, cara + u, None, [cara + u + V((0, .02, -.17))]


if __name__ == '__main__':
    que, sal = sys.argv[-2:]; bpy.ops.wm.read_factory_settings(use_empty=True); guarda((r := globals()[que]())[0], que, sal, *r[1:])
