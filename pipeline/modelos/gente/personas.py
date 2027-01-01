"""Etapa 1: blender -b -P personas.py -- <carpeta> [persona ...]  -> alta_<persona>.blend, con cada prenda en malla alta"""
import sys, os; sys.dont_write_bytecode = True; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prendas import *


def rostro(g, parpado=1., nariz=0., quijada=0., labios=0., ojo=1.):
    """Cambios chicos sobre la cara base: párpados más caídos, nariz, quijada y labios"""
    ez = g.ojos0[0][2]; boca = -.0718 if not g.mujer else -.0672
    def f(c):
        x, y, z = c[:, 0].copy(), c[:, 1].copy(), c[:, 2] - ez; ax = np.abs(x); fr = suave(-.05, -.09, y); ex = np.exp(-((ax - .033) / .019) ** 4)
        c[:, 2] -= .0035 * parpado * ex * np.exp(-((z - .0070) / .0055) ** 2) * fr; c[:, 2] += .0009 * parpado * ex * np.exp(-((z + .0075) / .004) ** 2) * fr
        c[:, 0] += np.sign(x) * nariz * np.exp(-(((ax - .014) / .010) ** 2 + ((z + .040) / .013) ** 2)) * suave(-.10, -.13, y); c[:, 0] *= 1 + quijada * suave(-.045, -.085, z) * suave(-.16, -.10, z) * suave(.03, -.03, y); c[:, 1] -= labios * np.exp(-((z - boca) / .008) ** 2) * suave(.027, .012, ax) * suave(-.12, -.135, y)
        for o in g.ojos0:      # los párpados se cierran por fuera del ojo
            d = c - o; l = np.linalg.norm(d, axis=1); i = (l < .0158) & (d[:, 1] < -.004); c[i] = o + d[i] * (.0158 / l[i])[:, None]
        return c
    return f


# Lo que la ropa deja ver
def ve(manga=.5, cuello=1.36, pierna=0.):
    return lambda P: (P.w('cabeza') > .3) | (P.w('cuello') > .15) | (P.z0 > cuello) & (P.w('brazo', 'ante', 'mano') < .5) & (np.abs(P.co0[:, 0]) < .11) | (P.u > manga) & (P.w('brazo', 'ante', 'mano') > .5) | (P.z0 < pierna) & (P.z0 > .035)


def joven():
    g = Gente(); g.forma(1.70, grueso=dict(brazo=.90, ante=.92, clav=.97, pecho=.93, lomo=.95, muslo=.95, cuello=.93), cara=rostro(g, 1.3, nariz=.0018, labios=.001)); pe = corto(g)
    p = pantalon(g, mezclilla=True, cintura=1.0); c = camisa(g, .66, .97, abajo=[p], hasta=.80)
    return g, [piel(g, ve(.5), 1500, barba=.25), ojos(g), pe, p, c, zapato(g)]


def mayor():
    g = Gente(); g.forma(1.64, grueso=dict(brazo=.84, ante=.88, clav=.95, pecho=.92, lomo=.98, pelvis=.97, muslo=.86, pierna=.90, cuello=.90, mano=1.02), panza=.035, cara=rostro(g, 1.5, nariz=.003, quijada=-.03)); pe = corto(g, 8, .006, sombrero=True, tris=170)
    p = pantalon(g, holgura=(.008, .020, .030, .036), sem=4, cintura=1.02, tris=760); c = camisa(g, 1.93, 1.03, .30, abajo=[p], tipo='camisa', holgura=(.016, .016, .016), mangaw=.016, sem=2, tris=900, caida=.5, hasta=.985, faja=1); ci = cinturon(g, c, .990)
    return g, [piel(g, ve(1.8), 1250, edad=1., ceja=.5), ojos(g, (.05, .024, .012)), pe, bigote(g, r=.85), sombrero(g), p, c, ci, zapato(g, 'zapato')]


def senora():
    g = Gente(True); g.forma(1.57, grueso=dict(pelvis=1.07, lomo=1.10, pecho=1.05, brazo=1.10, ante=1.05, muslo=1.06, cuello=1.04), panza=.035, cara=rostro(g, 1.1, nariz=.002, quijada=.05, labios=.0012)); pe = recogido(g, alta=-.006)
    f = falda(g, .47, vuelo=.045, cintura=1.02); c = camisa(g, .55, .95, .30, abajo=[f], hasta=.84, holgura=(.014, .015, .020), sem=5, tris=820, alisa=30)
    return g, [piel(g, ve(.4, 1.30, .56), 1560, edad=.35), ojos(g), pe, f, c, bolsa(g, c), zapato(g, 'flat', 240)]


def muchacha():
    g = Gente(True); g.forma(1.61, grueso=dict(brazo=1.03), cara=rostro(g, .9, nariz=.0014, labios=.0012)); p = pantalon(g, mezclilla=True, holgura=(.005, .006, .008, .012), crece=.01, sem=7, cintura=.98); c = camisa(g, .42, .93, .28, abajo=[p], hasta=.83, holgura=(.011, .013, .016), sem=8, tris=820, caida=.55, alisa=30)
    return g, [(pe := largo(g, .125, ropa=[c])) and piel(g, ve(.3, 1.28), 1450), ojos(g), pe, p, c, zapato(g)]


def senor():
    g = Gente(); g.forma(1.68, grueso=dict(pelvis=1.06, lomo=1.12, pecho=1.04, brazo=1.0, ante=1.02, muslo=1.02, cuello=1.10, cabeza=1.02), panza=.075, cara=rostro(g, 1.4, nariz=.003, quijada=.07)); pe = corto(g, 11, .010, copete=.014, lados=.006)
    p = pantalon(g, holgura=(.008, .018, .026, .032), sem=9, cintura=1.0); c = camisa(g, .72, 1.01, .30, abajo=[p], tipo='camisa', holgura=(.016, .014, .022), sem=6, tris=900, caida=.6, hasta=.965, faja=1); ci = cinturon(g, c, .970)
    return g, [piel(g, ve(.55), 1420, edad=.45, barba=.45), ojos(g), pe, p, c, ci, zapato(g, 'zapato')]


def abuela():
    g = Gente(True); g.forma(1.50, grueso=dict(pelvis=1.10, lomo=1.18, pecho=1.08, brazo=1.08, ante=1.0, muslo=1.05, cuello=1.02, cabeza=1.03), panza=.05, cara=rostro(g, 1.5, nariz=.003, quijada=.07)); pe = recogido(g, 'trenza', cae=.22, alta=-.004)
    f = falda(g, .30, vuelo=.07, cintura=1.04, sem=6, amp=.018, hondo=.012, tris=560); c = camisa(g, 1.9, .97, .32, abajo=[f], hasta=.90, holgura=(.014, .014, .016), mangaw=.014, sem=12, tris=560)
    return g, [piel(g, ve(1.8, 1.32, .40), 1300, edad=1.1, ceja=.55), ojos(g, (.05, .024, .012)), pe, f, c, rebozo(g, c), zapato(g, 'flat', 240)]


NINO = dict(largo=dict(cabeza=1.17, cuello=.9, muslo=.95, pierna=.95, pecho=.98), grueso=dict(cuello=.78, clav=.84, pecho=.86, lomo=.90, pelvis=.88, brazo=.74, ante=.80, mano=.92, muslo=.80, pierna=.82, pie=.95))
def infantil(g):
    """Cara de niño: frente amplia, quijada chica, nariz corta y cachetes"""
    f = rostro(g, .55); ez = g.ojos0[0][2]
    def h(c):
        c = f(c); x, y, z = c[:, 0].copy(), c[:, 1].copy(), c[:, 2] - ez; ax = np.abs(x); cab = suave(-.125, -.095, z); b = suave(-.012, -.10, z); fr = suave(-.02, -.07, y); c[:, 2] += .014 * b * cab * fr; c[:, 1] += .007 * fr * suave(-.05, -.105, z) * cab; c[:, 0] *= 1 - .03 * suave(-.06, -.11, z) * cab
        c[:, 1] += .010 * np.exp(-((ax / .013) ** 2 + ((z + .028) / .018) ** 2)) * suave(-.13, -.15, y); c[:, 1] += .005 * np.exp(-((z - .025) / .014) ** 2) * fr * suave(.055, .03, ax); k = np.exp(-(((ax - .046) / .018) ** 2 + ((z + .048) / .020) ** 2)) * fr; c[:, 0] += np.sign(x) * .002 * k; c[:, 1] -= .002 * k; return c
    return h


def nino():
    g = Gente(); g.forma(1.27, **NINO, cara=infantil(g)); pe = corto(g, 14, -.012, copete=.022, lados=.011, patilla=1.566); p = pantalon(g, holgura=(.012, .022, .026, .028), sem=3, cintura=.99, tris=700); c = camisa(g, .85, .97, .30, abajo=[p], hasta=.78, holgura=(.022, .018, .028), sem=15, tris=800, alisa=24)
    return g, [piel(g, ve(.65), 1500, labio=(.93, .74, .72), ceja=.45), ojos(g, (.055, .024, .011)), pe, p, c, zapato(g)]


def estudiante():
    g = Gente(); k = {a: dict(b) for a, b in NINO.items()}; k['grueso'] |= dict(pelvis=.90); g.forma(1.34, **k, cara=infantil(g)); pe = None; f = falda(g, .52, vuelo=.06, tablas=18, cintura=1.02, amp=.004, hondo=.0); c = camisa(g, .62, .98, .30, abajo=[f], tipo='polo', hasta=.84, holgura=(.016, .014, .022), sem=17, tris=760, alisa=24); pe = recogido(g, 'cola', ropa=[c], cae=.20, alta=-.008)
    return g, [piel(g, ve(.45, 1.34, .56), 1420, labio=(.93, .72, .70), ceja=.45), ojos(g, (.055, .024, .011)), pe, f, c, calcetas(g), mochila(g, c), zapato(g, 'zapato', 240)]


GENTE = {f.__name__: f for f in (joven, mayor, senora, muchacha, senor, abuela, nino, estudiante)}
if __name__ == '__main__':
    import time; sal, *cuales = sys.argv[sys.argv.index('--') + 1:]
    for n in cuales or GENTE:
        t = time.time(); [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; CHOQUE.clear(); g, obs = GENTE[n]()
        for o in list(bpy.data.objects):
            if o not in obs: bpy.data.objects.remove(o)
        su = max(o.get('suela', 0) for o in obs)      # la suela levanta el cuerpo
        for o in obs:
            o.name = f'{o["clase"]}_{n}' ; m = bpy.data.materials.new(o.name); m.use_nodes = True; N = m.node_tree; a = N.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'color'; x = N.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*{'fijo': (1, 1, 1), 'arriba': (.55, .62, .70), 'abajo': (.05, .08, .16), 'piel': (.42, .24, .155), 'pelo': (.035, .022, .016), 'calzado': (.30, .30, .32), 'extra': (.35, .08, .10), 'sombrero': (.62, .50, .30)}[o['clase']], 1)
            N.links.new(a.outputs['Color'], x.inputs[6]); N.links.new(x.outputs[2], N.nodes['Principled BSDF'].inputs['Base Color']); N.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; o.data.materials.clear(); o.data.materials.append(m)
            if not o.get('pie'): o.data.transform(Matrix.Translation((0, 0, su)))
            if 'cara' in o: c = list(o['cara']); c[2] += su; o['cara'] = c
        for h in g.J: g.J[h][2] += su
        for h in g.fin: g.fin[h][2] += su
        P = g.medio; sc = bpy.context.scene; sc['alto'] = g.alto; np.savez(f'{sal}/hueso_{n}.npz', co=P.co + (0, 0, su), W=P.W, J=np.array([g.J.get(h, (0, 0, 0)) for h in HUESOS]), suela=su, alto=g.alto)
        bpy.ops.wm.save_as_mainfile(filepath=f'{sal}/alta_{n}.blend', compress=True); print('ALTA', n, [(o['clase'], len(o.data.vertices)) for o in obs], round(time.time() - t, 1), flush=True)
