"""Ropa, calzado, pelo y cara. Cada prenda es una malla alta con su clase de tinte y su atributo `color`, que multiplica al tinte."""
from cuerpos import *
import bmesh, random
from mathutils import Quaternion as Q, noise
from ropa import recorta, suaviza, infla, pliega, bordes, tela, aplica, tubo, curva, anillo, faldon, revolucion, caja, bvh, subdivide, Pelo, azimut

CLASES = ['fijo', 'arriba', 'abajo', 'piel', 'pelo', 'calzado', 'extra', 'sombrero']
ruido = lambda p, k=1., s=0.: noise.noise(V(p) * k + V((s, s * 1.7, 0)))


def normales(o): n = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('normal', n); return n.reshape(-1, 3)
def pon(o, x): o.data.vertices.foreach_set('co', np.asarray(x, float).ravel()); o.data.update(); return o
def rejilla(F, cierra=False, nombre='tela'):
    """Malla de F[i][j]; cierra: la última columna empata con la primera"""
    m, n = len(F), len(F[0]); N = n if cierra else n - 1; me = bpy.data.meshes.new(nombre); me.from_pydata([tuple(p) for f in F for p in f], [], [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(N)]); me.update(); return malla_ob(nombre, me)
def derecha(o):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o


def pinta(o, f):
    """f(co, normal) -> multiplicador: número o rgb por vértice"""
    c = np.asarray(f(coords(o.data), normales(o)), float); c = np.repeat(c[:, None], 3, 1) if c.ndim == 1 else c; a = o.data.attributes.get('color') or o.data.attributes.new('color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel()); return o


def viste(o, clase, tris, cuida=None, **dato):
    """Anota lo que baja.py necesita: clase, triángulos de cerca y de qué huesos cuelga"""
    o['clase'] = clase; o['tris'] = tris; [o.__setitem__(k, v) for k, v in dato.items()]; [setattr(p, 'use_smooth', True) for p in o.data.polygons]
    if 'color' not in o.data.attributes: pinta(o, lambda c, n: np.ones(len(c)))
    return o


def junta_obs(obs):
    bpy.ops.object.select_all(action='DESELECT'); [(pinta(o, lambda c, n: np.ones(len(c))) if 'color' not in o.data.attributes else 0, o.select_set(True)) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); return bpy.context.object


def fuera(o, arboles, d, veces=2, alisa=0):
    """Saca los vértices que quedaron a menos de d del cuerpo o de la prenda de abajo"""
    for _ in range(veces):
        for v in o.data.vertices:
            for a in arboles:
                p, n, _, _ = a.find_nearest(v.co, .2)
                if p and (h := (v.co - p).dot(n)) < d and (v.co - p - n * h).length < .004: v.co = p + n * d      # junto a una orilla el punto más cercano no dice de qué lado está
        o.data.update()
        if alisa: suaviza(o, alisa, .5, False)
    return o


def alisa_zona(o, w, n=12):
    """Alisa solo donde w(co) > 0"""
    c = coords(o.data); k = np.asarray(w(c), float)[:, None]; E = np.empty(len(o.data.edges) * 2, int); o.data.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); N = len(c); g = np.bincount(E.ravel(), minlength=N)[:, None].clip(1); b = bmesh.new(); b.from_mesh(o.data); k[[v.index for v in b.verts if v.is_boundary]] = 0; b.free()
    for _ in range(n): m = np.stack([np.bincount(E[:, 0], c[E[:, 1], j], N) + np.bincount(E[:, 1], c[E[:, 0], j], N) for j in range(3)], 1) / g; c += (m - c) * k * .6
    return pon(o, c)


def envuelve(o, g, capas, d=.005, z1=None):
    """Del pecho para abajo la prenda queda por fuera de las otras, medido desde el eje del torso"""
    e = g.e; z1 = z1 or g.J['brazo.L'][2] - .16 * e; ey = (g.J['pelvis'][1] + g.J['pecho'][1]) / 2; m = g.manga(coords(o.data))
    for v in o.data.vertices:
        if m[v.index] > .4 or v.co.z > z1: continue
        u = V((v.co.x, v.co.y - ey, 0)); r = u.length; u.normalize()
        for a in capas:
            h = a.ray_cast(V((0, ey, v.co.z)) + u * .45, -u, .45)
            if h[0] and .45 - h[3] + d > r: r = .45 - h[3] + d
        v.co.x, v.co.y = u.x * r, ey + u.y * r
    o.data.update(); return o


def nivela(o, veces=30):
    """Alisa cada orilla sobre sí misma"""
    b = bmesh.new(); b.from_mesh(o.data); vs = [v for v in b.verts if v.is_boundary]; ve = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in vs}
    for i in range(veces):
        f = .5 if i % 2 == 0 else -.52; nu = {v: v.co.lerp(sum((x.co for x in ve[v]), V()) / len(ve[v]), f) for v in vs}
        for v, c in nu.items(): v.co = c
    b.to_mesh(o.data); b.free(); o.data.update(); return o


def dobladillo(o, t=.006, alto=.012, cuales=None):
    """Mete la orilla hacia adentro para que la tela se vea gruesa. cuales(centro) escoge lazos; las caras nuevas quedan marcadas en `labio`"""
    b = bmesh.new(); b.from_mesh(o.data); marca = b.faces.layers.int.new('labio'); viejas = set(b.faces); b.normal_update(); pend = {e for e in b.edges if e.is_boundary}; lazos = []
    while pend:
        e = pend.pop(); g = [e]; pila = list(e.verts)
        while pila:
            for x in pila.pop().link_edges:
                if x in pend: pend.discard(x); g.append(x); pila += x.verts
        lazos.append(g)
    cl = b.verts.layers.float_color.get('color')
    for g in lazos:
        vs = {v for e in g for v in e.verts}; c = sum((v.co for v in vs), V()) / len(vs)
        if len(vs) < 8 or cuales and not cuales(c): continue
        for paso, (dn, dd) in enumerate(((t, 0), (0, alto))):
            no = {v: v.normal.copy() for v in vs}; den = {}
            if paso == 1: den = dentro
            else:
                dentro = {}
                for v in vs:
                    r = [e.other_vert(v).co for e in v.link_edges if not e.is_boundary]; x = (sum(r, V()) / len(r) - v.co) if r else V(); dentro[v] = (x - no[v] * x.dot(no[v])).normalized(); den[v] = V()
            r = bmesh.ops.extrude_edge_only(b, edges=g); nv = [x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)]; g2 = [x for x in r['geom'] if isinstance(x, bmesh.types.BMEdge)]; viejo = {}
            for v in nv:
                u = next(e.other_vert(v) for e in v.link_edges if e.other_vert(v) in vs); viejo[v] = u
            for v, u in viejo.items(): v.co = u.co - no[u] * dn + den.get(u, V()) * dd
            if paso == 0: dentro = {v: dentro[u] for v, u in viejo.items()}
            vs = set(nv); g = [e for e in g2 if all(x in vs for x in e.verts)]; b.normal_update()
    for f in b.faces: f[marca] = f not in viejas
    b.to_mesh(o.data); b.free(); return o


# ------------------------------------------------------------------ piel y cara
def piel(g, ve, tris, labio=(.88, .66, .62), ceja=.24, edad=0., barba=0., boca=1., nino=False):
    """ve(P) -> vértices que la ropa no tapa. Pinta cejas, labios, pestañas y el rubor"""
    P = g.fino; c0 = P.co0; ez = g.ojos0[0][2]; x, y, z = np.abs(c0[:, 0]), c0[:, 1], c0[:, 2] - ez; cara = suave(-.03, -.08, y) * (P.w('cabeza') > .5); col = np.ones((len(x), 3))
    zb = -.0718 if not g.mujer else -.0672; w = .0255 * boca; s = np.clip(1 - (x / w) ** 2, 0, 1); arriba = .0085 * s ** .6 * (1 - .18 * np.exp(-(x / .004) ** 2)); abajo = -.0115 * s ** .55
    d = np.where(z - zb > 0, (z - zb) / np.maximum(arriba, 1e-5), (z - zb) / np.minimum(abajo, -1e-5)); lab = cara * suave(1.25, .9, d) * (x < w) * (y < -.125); tinta = lambda k, c: col.__setitem__(slice(None), col * (1 - k[:, None]) + col * np.array(c) * k[:, None])
    tinta(lab, labio); tinta(cara * np.exp(-((z - zb) / .0011) ** 2) * (x < w * .97) * (y < -.135), (.35, .25, .25))
    # Cejas: arco que se adelgaza hacia la sien
    t = np.clip((x - .012) / .040, 0, 1); zc = .0205 + .0075 * np.sin(np.clip(t * 1.25, 0, 1) * math.pi * .62) - .004 * t ** 3; gr = (.0054 if not g.mujer else .0030) * (1 - .62 * t ** 1.5); tinta(cara * suave(1.5, .6, np.abs(z - zc) / gr) * suave(.008, .014, x) * suave(.056, .050, x) * .92, (ceja,) * 3)
    # Pestañas y sombra de los párpados, alrededor del ojo
    ex = np.abs(x - .033); oj = np.hypot(ex / .0185, z / .0085); tinta(cara * np.exp(-((oj - 1.0) / .16) ** 2) * (z > -.002) * (y < -.10), (.30, .26, .26) if g.mujer else (.42, .38, .38)); tinta(cara * np.exp(-((oj - 1.25) / .5) ** 2) * .55, (.84, .76, .74))
    tinta(cara * np.exp(-(((x - .045) / .020) ** 2 + ((z + .037) / .018) ** 2)) * .6, (1, .86, .84)); tinta(cara * np.exp(-((x / .012) ** 2 + ((z + .036) / .012) ** 2)) * .5, (1, .88, .86))
    tinta((P.w('cabeza') > .5) * suave(.066, .078, x) * .5, (1, .82, .78)); tinta((g.brazo_u(P.co) > 2.55) * .45, (1, .86, .82))
    if edad:       # surcos de la boca, bolsas y frente
        for k in (0., .0085, .017): tinta(cara * np.exp(-((z - .043 - k - .003 * np.cos(x * 60)) / .0011) ** 2) * suave(.045, .03, x) * edad * .55, (.72, .62, .58))
        q = (z + .048) / .035; tinta(cara * np.exp(-((x - .024 - .010 * (-q) - .004 * q * q) / .0026) ** 2) * suave(1, .5, np.abs(q)) * edad * .45, (.68, .57, .54)); tinta(cara * np.exp(-((np.hypot(ex / .020, (z + .012) / .010) - 1) / .14) ** 2) * (z < -.014) * edad * .4, (.74, .64, .62))
        for a in (-.5, 0, .5): tinta(cara * np.exp(-((z - .002 - a * (x - .05)) / .0009) ** 2) * suave(.051, .055, x) * suave(.070, .062, x) * edad * .6, (.68, .58, .54))
    if hasattr(g, 'nace'): tinta(g.nace * .8, (.16, .13, .12))
    if barba: tinta(cara * np.maximum(suave(-.055, -.068, z) * suave(-.13, -.10, z), 0) * (1 - lab) * barba, (.62, .60, .60))
    me = P.malla(); a = me.attributes.new('color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(x))].astype(np.float32).ravel()); o = malla_ob('piel', me); q = ve(P); b = bmesh.new(); b.from_mesh(me); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.verts[i] for i in np.nonzero(~q)[0]], context='VERTS')
    b.to_mesh(me); b.free(); e = g.Mcab; return viste(o, 'piel', tris, cara=[*(e @ V((0, -.11, ez - .03))), e.to_scale()[0]])


def ojos(g, iris=(.060, .026, .012)):
    """Cuartos de esfera con iris, pupila y blanco"""
    out = []
    for o, f in g.ojos:
        r = np.ptp(o[:, 0]) / 2; c = np.array(((o[:, 0].max() + o[:, 0].min()) / 2, o[:, 1].max() - r, (o[:, 2].max() + o[:, 2].min()) / 2)); r *= .985; F = []
        for i in range(25):
            a = i / 24 * 1.25; F.append([c + r * 1.004 * np.array((math.sin(a) * math.cos(b), -math.cos(a), math.sin(a) * math.sin(b))) for b in np.arange(28) * 2 * math.pi / 28])
        m = derecha(rejilla(F, True, 'ojo')); k = lambda q, n: np.arccos(np.clip(-(q - c)[:, 1] / r, -1, 1))
        def col(q, n):
            a = k(q, n); ir, pu = suave(.57, .51, a)[:, None], suave(.25, .20, a)[:, None]; w = np.array((.40, .36, .33)) * (1 - .45 * suave(.6, 1.1, a))[:, None]; bor = (1 - .55 * np.exp(-((a - .52) / .06) ** 2))[:, None]; x = w * (1 - ir) + np.array(iris) * bor * ir; x = x * (1 - pu) + .006 * pu
            d = q - c; bri = np.exp(-(((d[:, 0] - .18 * r) / (.10 * r)) ** 2 + ((d[:, 2] - .22 * r) / (.10 * r)) ** 2))[:, None]; return x * (1 - bri) + .9 * bri
        pinta(m, col); out.append(m)
    return viste(junta_obs(out), 'fijo', 72, hueso='cabeza')


# ------------------------------------------------------------------ ropa
def pantalon(g, z1=.075, holgura=(.007, .012, .020, .026), crece=.035, sem=0, mezclilla=False, corto=None, tris=800, cintura=1.03, cuadros=26):
    """holgura: cintura, muslo, rodilla y tobillo, en metros"""
    P = g.medio; z = P.z0; fin = corto or z1; q = (z < cintura) & (z > fin) & (P.w('brazo', 'ante', 'mano', 'clav') < .2); o = P.recorta(q, 'pantalon'); suaviza(o, 14, .5); nivela(o); e = g.e; H = [0, .085, .50, .90, 1.1]; Z = lambda c: c[:, 2] / g.alto * 1.66
    n = normales(o); c = coords(o.data); k = np.interp(Z(c), H, [holgura[3], holgura[3], holgura[2], holgura[1], holgura[0]]); pon(o, c + n * k[:, None] * e); fuera(o, [g.arbol], .006, 2, 1); zt = coords(o.data)[:, 2].max()
    tela(o, [choque(g)], lambda p: suave(zt - .07, zt - .03, p.z), cuadros, crece, 10, .5, 1., dist=.005, lisa=3); subdivide(o); nivela(o)
    zt = coords(o.data)[:, 2].max(); J = g.J; kn, an_, mu = J['pierna.L'][2], J['pie.L'][2], J['muslo.L'][2]; zf = coords(o.data)[:, 2].min()
    def fr(c, n):      # corvas, tobillos e ingle
        x = np.abs(c[:, 0]); lado = np.sign(c[:, 0]) * .8; w = np.array([ruido(p, 9, sem) for p in c]); de = suave(.3, -.6, n[:, 1]); atras = 1 - de; z = c[:, 2]; y = z + .05 * w + .25 * (x - .1) * lado
        k = .0042 * onda(y / .034) * np.exp(-((z - kn) / .085) ** 2) * (.35 + .65 * atras) + (.0062 * onda((z + .035 * w + .12 * c[:, 1]) / .030, .4) * suave(zf + .20, zf + .05, z) * (not corto)); k = k + .0040 * onda((z - mu + .55 * x + .03 * w) / .045, 1) * np.exp(-((z - mu + .035) / .07) ** 2) * suave(.16, .05, x) + .0022 * onda((z * .35 + x * 1.2 + .05 * w) / .05) * suave(mu, kn + .1, z) * suave(kn, kn + .06, z)
        return k * suave(0, .02, zt - .03 - z) * g.e * np.clip(.6 + 1.7 * np.array([ruido(p, 8, sem + 9) for p in c]), .15, 1.2) * (suave(zf, zf + .02, z) if corto else 1)
    arruga(o, fr); suaviza(o, 1, .4, False); r = V((J['muslo.L'][0], J['muslo.L'][1], 0))
    def col(c, n):
        k = np.ones(len(c)); lado = np.abs(np.abs(c[:, 0]) - 0)
        if mezclilla:
            s = np.sign(c[:, 0]); t = np.clip((J['muslo.L'][2] - c[:, 2]) / (J['muslo.L'][2] - J['pie.L'][2]), 0, 1); ex = s * (J['muslo.L'][0] + (J['pie.L'][0] - J['muslo.L'][0]) * t); d = c[:, 0] - ex; k = .74 + .26 * np.exp(-(d / .05) ** 2) * suave(.02, -.05, c[:, 1]) * suave(1.0, .7, t) * (t > -.1) + .05 * np.array([ruido(p, 60) for p in c])
        ab = zt - c[:, 2]; mol = lambda d, w=.0016: np.exp(-(d / w) ** 2)
        ft = (c[:, 1] < .0); k = k * (1 - .42 * mol(ab - .038) ) * (1 - .35 * mol(c[:, 0] - .004, .0018) * ft * (ab < .17) * (ab > .038))
        bol = ab - .045 - .045 * np.clip((np.abs(c[:, 0]) - .07) / .05, 0, 1.6); k = k * (1 - .45 * mol(bol, .002) * ft * (np.abs(c[:, 0]) > .066)); tr = ~ft & (ab > .075) & (ab < .20); k = k * (1 - .4 * tr * mol(np.abs(np.abs(c[:, 0]) - .075) - .055)) * (1 - .4 * (~ft) * (np.abs(np.abs(c[:, 0]) - .075) < .055) * (mol(ab - .078) + mol(ab - .195)))
        return k * (1 - .35 * mol(c[:, 2] - c[:, 2].min() - .022)) if not corto else k
    pinta(o, col); dobladillo(o, .005, .016); return viste(o, 'abajo', tris, solo='pelvis,muslo,pierna,lomo')


def onda(t, sem=0.):
    """Cresta redonda y valle angosto, como arruga de tela"""
    return (np.abs(np.sin(t * math.pi + sem)) ** .7 - .62) * 1.3


def arruga(o, f):
    """Mueve la tela a lo largo de su normal lo que diga f(co, normal), en metros"""
    c = coords(o.data); n = normales(o); pon(o, c + n * f(c, n)[:, None]); return o


def cae(o, g, zalto, zbajo, fuerza=.8, suelta=.985):
    """La tela del torso cuelga de lo que sobresale arriba en vez de ceñir la cintura"""
    c = coords(o.data); e = g.e; eje = np.array((0, (g.J['pecho'][1] + g.J['pelvis'][1]) / 2)); d = c[:, :2] - eje; r = np.hypot(*d.T); a = np.arctan2(d[:, 0], -d[:, 1]); N, M = 40, 26; z = (zalto - c[:, 2]) / (zalto - zbajo); m = (z > 0) & (g.manga(c) < .4); R = np.zeros((M, N))
    j = ((a + math.pi) / (2 * math.pi) * N).astype(int) % N; i = np.clip((z * M).astype(int), 0, M - 1); np.maximum.at(R, (i[m], j[m]), r[m])
    for k in range(M): R[k] = np.where(R[k] == 0, R[k - 1] if k else 0, R[k]); R[k] = np.maximum(R[k], R[k - 1] * suelta) if k else R[k]
    for _ in range(6): R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
    for _ in range(4): R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    x = (a + math.pi) / (2 * math.pi) * N - .5; x0 = np.floor(x).astype(int); fx = x - x0; y = np.clip(z * M - .5, 0, M - 1.001); y0 = y.astype(int); fy = y - y0; q = lambda u, v: R[u, v % N]; Rm = (q(y0, x0) * (1 - fx) + q(y0, x0 + 1) * fx) * (1 - fy) + (q(y0 + 1, x0) * (1 - fx) + q(y0 + 1, x0 + 1) * fx) * fy
    k = np.where(m, np.maximum(0, Rm - r) * fuerza * suave(0, .12, z), 0); c[:, :2] += d / np.maximum(r, 1e-4)[:, None] * k[:, None]; return pon(o, c)


def alarga(o, g, z1, capas, off=.012, vuelo=.0, paso=.011, R=.42):
    """Baja el ruedo hasta z1 cayendo por fuera de la cadera"""
    b = bmesh.new(); b.from_mesh(o.data); m = g.manga(coords(o.data)); b.verts.ensure_lookup_table(); zm = min(v.co.z for v in b.verts if m[v.index] < .4); g_ = [e for e in b.edges if e.is_boundary and all(m[v.index] < .4 and v.co.z < zm + .08 for v in e.verts)]; ey = (g.J['pelvis'][1] + g.J['pecho'][1]) / 2; z0 = sum(v.co.z for e in g_ for v in e.verts) / len(g_) / 2
    for e in g_:
        for v in e.verts: v.co.z = z0
    n = max(1, round((z0 - z1) / paso))
    for i in range(n):
        r = bmesh.ops.extrude_edge_only(b, edges=g_); vs = [x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)]; g_ = [x for x in r['geom'] if isinstance(x, bmesh.types.BMEdge)]; z = z0 + (z1 - z0) * (i + 1) / n; rs = {}
        for v in vs:
            d = V((v.co.x, v.co.y - ey, 0)); r0 = d.length; d.normalize(); q = r0 + vuelo / n
            for a in capas:
                for dz in (0, -.03, -.06): h = a.ray_cast(V((0, ey, z + dz)) + d * R, -d, R); q = max(q, R - h[3] + off) if h[0] else q
            rs[v] = (d, min(q, r0 + .010))
        ve = {v: [e.other_vert(v) for e in v.link_edges if e in set(g_)] for v in vs}
        for _ in range(12): rs = {v: (d, (rs[ve[v][0]][1] + 2 * q + rs[ve[v][-1]][1]) / 4) for v, (d, q) in rs.items()}
        for v, (d, q) in rs.items(): v.co = V((0, ey, z)) + d * q
    b.to_mesh(o.data); b.free(); o.data.update(); return o


CHOQUE = []
def choque(g, *obs):
    """Cuerpo con el que chocan las telas"""
    if not CHOQUE: CHOQUE.append(malla_ob('choque_cuerpo', g.medio.malla())); CHOQUE[0].hide_render = True
    return CHOQUE[0]


def camisa(g, manga=.62, bajo=.90, cuello=.35, holgura=(.016, .014, .020), crece=.035, sem=0, tris=900, abajo=(), cuadros=0, tipo='playera', alisa=12, mangaw=.012, faja=None, dobla=.5, caida=.8, suelta=.985, hondo=1., hasta=None, vuelo=0.):
    """manga: avance por el brazo (1 codo, 2 muñeca); bajo: altura del ruedo en medidas base; tipo: playera, camisa o polo"""
    P = g.medio; z = P.z0; br = P.w('brazo', 'ante', 'mano'); u = P.u; q = ((z > bajo) | (br > .5)) & (P.w('cabeza') < .02) & (P.w('cuello') < cuello) & ((br < .5) | (u < manga)) & (P.w('mano') < .3); q &= ~((br >= .5) & (u >= manga)); o = P.recorta(q, 'camisa'); suaviza(o, alisa, .5); nivela(o); e = g.e; c = coords(o.data); n = normales(o)
    uu = g.brazo_u(c); enb = g.manga(c) > .5; zz = c[:, 2] / g.alto * 1.66; k = np.interp(zz, [.9, 1.05, 1.25, 1.36, 1.42], [holgura[0], holgura[0], holgura[1], .008, .004]); k = np.where(enb, np.interp(uu, [0, .25, max(.5, manga)], [.007, mangaw, holgura[2]]), k); pon(o, c + n * k[:, None] * e)
    capas = [g.arbol, *[bvh(a) for a in abajo]]; cae(o, g, g.J['brazo.L'][2] - .10 * e, c[:, 2].min(), caida, suelta) if caida else 0; fuera(o, capas, .007, 2, 1); alarga(o, g, hasta * e, capas, vuelo=vuelo) if hasta else 0; zp = g.J['brazo.L'][2]; alisa_zona(o, lambda c: suave(zp - .10 * e, zp - .17 * e, c[:, 2]) * (g.manga(c) < .35), 30); fuera(o, capas, .006, 1); envuelve(o, g, capas[1:], .007); nivela(o); lz = bordes(o); cu = lz[0]; cz = sum((p.z for p in cu)) / len(cu); cc = sum(cu, V()) / len(cu)
    for a in abajo: a.select_set(False)
    fj = (lambda p: 0) if faja is None else (lambda p: suave(faja + .03, faja, p.z) if abs(p.x) < .24 * e else 0)
    if cuadros: tela(o, [choque(g), *abajo], lambda p: max(float(suave(.105 * e, .075 * e, (p - cc).length)), float(fj(p))), cuadros, crece, 9, dobla, 1., dist=.005, lisa=3)
    for a in abajo: a.modifiers.clear()
    subdivide(o); nivela(o) if faja is None else 0; J = g.J; hx, hz = J['brazo.L'][0], J['brazo.L'][2]; c_ = coords(o.data); zb = c_[g.manga(c_) < .5, 2].min()
    def fr(c, n):      # de la axila al pecho, la cintura y la manga
        x = np.abs(c[:, 0]); z = c[:, 2]; s_ = np.sign(c[:, 0]); w = np.array([ruido(p, 8, sem + 3) for p in c]); u = g.brazo_u(c); man = suave(.3, .8, g.manga(c)); ax = np.hypot(x - hx, z - hz + .10 * e); an = np.arctan2(z - hz + .10 * e, hx - x + .02)
        k = .0050 * onda(an * 3.3 + 2.4 * w + s_ * .4) * np.exp(-((ax - .07 * e) / .075) ** 2) * (1 - man) * suave(.015, .05, ax); k = k + .0060 * onda((z * .9 + .45 * c[:, 0] * np.sign(n[:, 1]) + .07 * w) / .062, s_ * .6) * (1 - man) * suave(hz - .22 * e, zb + .10, z) * (.35 + .65 * np.abs(n[:, 0]) + .3 * (n[:, 1] > 0)) * suave(zb - .005, zb + .05, z)
        for cod in ((1.,) if manga > 1.2 else ()): k = k + .0055 * onda((u + .22 * w + .5 * n[:, 1]) / .13) * np.exp(-((u - cod) / .30) ** 2) * man
        k = k + .0040 * onda((u + .25 * w + .6 * n[:, 2]) / .20, 1) * man * suave(0, .2, u) * (suave(manga, manga - .15, u)) + (.0045 * onda((u + .1 * w) / .075) * suave(manga - .35, manga - .1, u) * man if manga > 1.2 else 0); return k * e * hondo * np.clip(.55 + 1.9 * np.array([ruido(p, 7, sem + 9) for p in c]), .12, 1.25)
    arruga(o, fr); suaviza(o, 1, .4, False); fuera(o, capas, .004, 1); envuelve(o, g, capas[1:], .004)
    if faja is not None:      # por dentro del cinto, con la tela algo sobrada arriba
        for v, m_ in zip(o.data.vertices, g.manga(coords(o.data))):
            if m_ > .4 or v.co.z > zb + .05 * e: continue
            t = float(suave(zb + .012, zb + .05 * e, v.co.z)); q_, n_, _, _ = capas[1].find_nearest(v.co); v.co = (q_ + n_ * .0015).lerp(v.co + V((v.co.x, v.co.y, 0)).normalized() * .006 * math.sin(t * math.pi), t) if q_ else v.co
        o.data.update()
    c = coords(o.data); n = normales(o); ft = (n[:, 1] < -.25) & (np.abs(c[:, 0]) < .1); arr = []
    if tipo != 'playera':
        zc = cz - .01; fin = -9 if tipo == 'camisa' else cz - .15 * e; x = c[:, 0] - .0; tap = ft * suave(.0165, .0145, np.abs(x)) * (c[:, 2] > fin); pon(o, c + n * (tap * .0024)[:, None]); ar = bvh(o)
        for i in range(12 if tipo == 'camisa' else 3):
            zz = zc - .035 * e - i * .078 * e if tipo == 'camisa' else zc - .03 * e - i * .04 * e; h = ar.ray_cast(V((0, -1, zz)), V((0, 1, 0)))
            if h[0] and h[0].y < 0 and zz > c[:, 2].min() + .03: arr.append(pinta(revolucion([(.001, .0004), (.0058, .0004), (.0055, .0026), (.001, .0022)], h[0], h[1], 10), lambda c, n: np.full(len(c), 1.35)))
    mol = lambda d, w=.0015: np.exp(-(d / w) ** 2); u2 = g.brazo_u(c); bz = g.manga(c); umax = u2[bz > .5].max() if manga > .2 else 9; zm = c[bz < .5, 2].min()
    def col(c, n):
        k = 1 - .30 * mol(c[:, 2] - zm - .020) * (bz < .5) - .32 * mol((u2 - umax + .07) * .28, .0016) * (bz > .5)
        sx = np.abs(c[:, 0]) - g.J['brazo.L'][0] * 1.0 - .25 * (c[:, 2] - g.J['brazo.L'][2]); k = k - .30 * mol(sx, .0018) * (c[:, 2] > g.J['brazo.L'][2] - .09)
        if tipo != 'playera': k = k - .45 * mol(np.abs(c[:, 0]) - .0155, .0012) * ft * (c[:, 2] > fin)
        return k
    pinta(o, col)
    if tipo == 'playera': arr.append(tubo(curva([*cu[::4], cu[0]], 60)[:-1], .0058, True, 8, aplana=(.9, 1.7)))
    else: arr.append(cuello_camisa(cu, e, tipo))
    dobladillo(o, .005, .014); return viste(junta_obs([o, *arr]), 'arriba', tris, fuera='cabeza,cuello,pie,pierna')


def cuello_camisa(lazo, e, tipo):
    """Pie de cuello y solapa doblada con sus dos puntas"""
    c = sum(lazo, V()) / len(lazo); th = lambda p: math.atan2(p.x - c.x, -(p.y - c.y)); L = sorted(lazo, key=th); T = [th(p) for p in L]; f = lambda k, a: float(np.interp(a, T, [p[k] for p in L], period=2 * math.pi)); F = []
    for dr, dz, t in ((0, -.004, 0), (-.003, .012, 0), (-.005, .026, 0), (-.001, .032, .0), (.005, .029, .2), (.010, .014, .6), (.013, .002, 1), (.0125, -.002, 1.06)):
        fila = []
        for i in range(61):
            a = math.radians(5 + 350 * i / 60); p = V((f(0, a), f(1, a), f(2, a))); d = V((p.x - c.x, p.y - c.y, 0)).normalized(); fr = min(a, 2 * math.pi - a); pu = max(0, 1 - fr / .75); q = p + d * dr * e * 1.1 + V((0, 0, dz * e)); q += V((math.copysign(.012, math.sin(a)) * pu * t, -.004 * pu * t, -.026 * pu ** 1.4 * t)) * e; fila.append(q)
        F.append(fila)
    o = derecha(subdivide(rejilla(F, False, 'cuello'))); return pinta(o, lambda c, n: np.full(len(c), .96))


def falda(g, z1=.50, vuelo=.05, pliegues=7, amp=.014, cintura=1.02, sem=2, tris=600, off=.010, hondo=.008, tablas=0):
    e = g.e; z0 = cintura * g.alto / (1.641 if g.mujer else 1.684); ar = bvh(recorta(g.medio.malla(), (g.medio.w('brazo', 'ante', 'mano', 'clav') < .2) & (g.medio.z0 < 1.08) & (g.medio.z0 > .2), 'r')); pel = g.J['pelvis']; o = faldon(ar, z0, z1 * e, lambda z: (0, pel[1] * .5), off * e, vuelo * e, n=168, m=60, pliegues=pliegues, amp=amp * e, sem=sem, tope=.30 * e)
    c = coords(o.data); a = np.arctan2(c[:, 0], -(c[:, 1])); t = (z0 - c[:, 2]) / (z0 - z1 * e); r = np.hypot(c[:, 0], c[:, 1])[:, None]
    if tablas: k = (a * tablas / (2 * math.pi)) % 1; c[:, :2] += c[:, :2] / r * ((np.abs(k - .5) * 2 - .5) * .022 * e * np.clip(t * 1.6, 0, 1))[:, None]; pon(o, c)
    else: pliega(o, azimut(0, 0, .2), hondo * e, 9, 1.4, lambda p: min(1, max(0, (z0 - p.z) / .25)), sem)
    mol = lambda d, w=.0016: np.exp(-(d / w) ** 2); pinta(o, lambda c, n: 1 - .35 * mol(z0 - c[:, 2] - .034) - .3 * mol(c[:, 2] - c[:, 2].min() - .024)); o = subdivide(o); dobladillo(o, .005, .015); return viste(derecha(o), 'abajo', tris, falda=1)


def zapato(g, tipo='tenis', tris=300):
    """Horma por secciones del talón a la punta: suela y corte. tipo: tenis, zapato, bota o flat"""
    out = []; e = g.e; S = .022 if tipo == 'tenis' else .014
    for l, s in LADOS:
        q = (g.medio.w('pie', 'punta') > .5) & (g.medio.co[:, 0] * s > 0); c = g.medio.co[q]; c = c[c[:, 2] < .10 * e]; pl = c[c[:, 2] < .05 * e]; d = g.fin['punta.' + l][:2] - g.J['pie.' + l][:2]; d = d / np.linalg.norm(d); w = np.array((-d[1], d[0])); o0 = g.J['pie.' + l][:2]; a = (pl[:, :2] - o0) @ d; b = (pl[:, :2] - o0) @ w; a0, a1 = a.min() - .006, a.max() + .014; L = a1 - a0; F, Su = [], []; n = 40
        for i in range(33):
            t = i / 32; x = a0 + L * t; m = np.abs(a - min(max(x, a.min() + .012), a.max() - .02)) < .012; bb = b[m]; cb = (bb.max() + bb.min()) / 2; h = (bb.max() - bb.min()) / 2 + .005; cap = max(0, 1 - max(0, (t - .84) / .16) ** 2.4) ** .5 * max(0, 1 - max(0, (.11 - t) / .11) ** 2.6) ** .5; h = max(.003, h * cap)
            alto = float(np.interp(t, [0, .10, .30, .46, .70, .9, 1], {'tenis': [.072, .078, .074, .068, .048, .036, .020], 'zapato': [.062, .068, .064, .058, .042, .031, .018], 'bota': [.11, .115, .115, .078, .046, .033, .018], 'flat': [.046, .050, .030, .018, .020, .027, .014]}[tipo])) * e * (1 if cap > .6 else .55 + .75 * cap)
            fila = []
            for j in range(n + 1):
                v = math.pi * j / n; k = abs(math.cos(v)) ** (.62 if t > .5 else .5); pr = math.sin(v) ** .8; ap = 1 - .18 * pr * (t < .55); fila.append((*(o0 + d * x + w * (cb + math.copysign(h * k * ap, math.cos(v)))), S * .6 + alto * pr))
            F.append(fila); hs = h + .0045; z = .010 * e * max(0, (t - .8) / .2) ** 2; fs = []
            for v in np.arange(24) * 2 * math.pi / 24: cx, sx = math.cos(v), math.sin(v); fs.append((*(o0 + d * (x + (.004 if t > .9 else -.003 if t < .1 else 0)) + w * (cb + math.copysign(hs * abs(cx) ** .35, cx))), z + S * .5 + S * .5 * math.copysign(abs(sx) ** .35, sx)))
            Su.append(fs)
        corte = rejilla(F, False, 'corte'); corte = derecha(subdivide(corte)); suela = rejilla(Su, True, 'suela'); b = bmesh.new(); b.from_mesh(suela.data); bmesh.ops.holes_fill(b, edges=[x for x in b.edges if x.is_boundary], sides=0); b.to_mesh(suela.data); b.free(); derecha(suela); tob = g.J['pie.' + l]; o3 = np.array((*o0, 0)); d3 = np.array((*d, 0)); w3 = np.array((*w, 0))
        mol = lambda q_, k=.0016: np.exp(-(q_ / k) ** 2)
        def col(c, n):
            x = ((c - o3) @ d3 - a0) / L; y = (c - o3) @ w3; z = c[:, 2]; k = np.ones(len(c))
            if tipo == 'tenis': k = k * (1 - .5 * mol((x - .74) * L, .002)) * (1 - .45 * mol((x - .24 - z * 1.2) * L, .002)); lz = (x > .40) & (x < .70) & (np.abs(y) < .024 * e) & (n[:, 2] > .3); k = np.where(lz, .55 + .9 * (np.abs(((x - .40) / .30 * 6) % 1 - .5) < .24), k)
            elif tipo == 'flat': k = np.where((n[:, 2] > .2) & (x < .68) & (x > .1) & (z > .02), .35, k)
            else: k = k * (1 - .4 * mol((x - .70) * L, .002)) * (1 - .5 * mol((x - .34 - z) * L, .0016) * (tipo == 'zapato'))
            return k
        pinta(corte, col); pinta(suela, lambda c, n: np.full(len(c), 1.5 if tipo == 'tenis' else .5)); corte['clase'] = 'calzado'; out += [corte, suela]
    return viste(junta_obs(out), 'calzado', tris, pie=1, suela=S)


def calcetas(g, alto=.40, tris=120, color=1.):
    P = g.medio; o = P.recorta((P.w('pierna', 'pie', 'muslo') > .5) & (P.z0 < alto) & (P.z0 > .03), 'calceta'); infla(o, .004); nivela(o); mol = lambda d, w=.002: np.exp(-(d / w) ** 2); zt = coords(o.data)[:, 2].max(); pinta(o, lambda c, n: np.full(len(c), .78 * color) * (1 - .25 * (np.abs(zt - c[:, 2] - .015) < .004))); dobladillo(o, .004, .006, lambda c: c.z > .15); return viste(o, 'fijo', tris, solo='pierna,pie')


def cinturon(g, o, z, tris=90, ancho=.017, color=(.035, .022, .016)):
    """Cinto y hebilla sobre la pretina"""
    c = coords(o.data); z = z * g.e; pt = anillo(bvh(recorta(o.data, g.manga(c) < .4, 'to')), (0, g.J['pelvis'][1], z), (0, 0, 1), .0035, 72, .5); t = tubo(pt, ancho, True, 8, aplana=(1, .16), arriba=(0, 0, 1)); pinta(t, lambda c, n: np.tile(color, (len(c), 1)))
    f = min(pt, key=lambda p: p.y + abs(p.x)); h = caja((.040, .007, .032), f + V((0, -.004, 0)), bisel=.002); pinta(h, lambda c, n: np.tile((.42, .38, .30), (len(c), 1))); return viste(junta_obs([t, h]), 'fijo', tris, solo='lomo,pelvis')


# ------------------------------------------------------------------ pelo
class Peinado(Pelo):
    """Mechones medidos en el cráneo base, ya en su lugar. El de mujer se corre para usar las mismas alturas."""
    def __init__(s, g, sem=3):
        dz = g.J0['cabeza'][2] - 1.5; dy = g.J0['cabeza'][1] + .015; P = g.medio; co = P.co0 - (0, dy, dz)
        class C: pass
        c = C(); c.reposo = P.malla(co); c.reposo_co = co; c.posada = P.malla(); c.Mcabeza = g.Mcab @ Matrix.Translation((0, dy, dz)); super().__init__(c, sem); s.g = g; s.e = g.Mcab.to_scale()[0]

    def fin(s, voxel=.0042, tris=420, tono=.55, **k):
        """Junta los mechones; el tono por hebra va en `color`"""
        o = junta_obs([pinta(x, lambda c, n, i=i: np.full(len(c), 1 - (.28 * ((i * 37) % 11) / 10))) for i, x in enumerate(s.obs)]); ce = np.array(s.M @ s.C)
        def raya(c, n): a = np.arctan2(c[:, 0] - ce[0], -(c[:, 1] - ce[1])); return .86 + .14 * np.sin(a * 95 + 5 * np.sin(c[:, 2] * 60)) * np.sin(a * 41 + c[:, 2] * 30)
        c = coords(o.data); k0 = np.empty(len(c) * 4, np.float32); o.data.attributes['color'].data.foreach_get('color', k0); pinta(o, lambda c, n: k0.reshape(-1, 4)[:, 0] * raya(c, n)); return viste(o, 'pelo', tris, funde=voxel, **k)


def hebras(a, v, sem=0.):
    """Relieve de mechón: a a través y v a lo largo, en radianes y metros; de 0 a 1"""
    return np.array([.50 * (1 - abs(noise.noise((x * 5.5 + sem, y * 9, 1)))) ** 2 + .32 * (1 - abs(noise.noise((x * 15, y * 14 + sem, 4)))) ** 2 + .18 * (1 - abs(noise.noise((x * 42, y * 20, 8)))) for x, y in zip(a, v)])


def mata(p, linea, espesor, remolino=(0, .035, 1.69), sem=0., relieve=.45, orilla=.016, lado=False):
    """Pelo pegado al cráneo como una sola masa. linea(x, y): altura mínima; espesor(x, y, z) en metros, todo en el cráneo base"""
    P = p.g.fino; d = np.array(p.M.translation) * 0; dz = p.g.J0['cabeza'][2] - 1.5; dy = p.g.J0['cabeza'][1] + .015; r = P.co0 - (0, dy, dz); L = np.array([linea(abs(x), y) if z > 1.45 else 9 for x, y, z in r]); q = (r[:, 2] > L) & (P.w('cabeza') > .5); ore = (np.abs(r[:, 0]) > .0805) & (r[:, 2] < 1.588) & (r[:, 1] > -.056) & (r[:, 1] < .006); q &= ~ore
    o = P.recorta(q, 'mata', r); suaviza(o, 6, .5, False); nivela(o); o = subdivide(o) if len(o.data.vertices) < 16000 else o; c = coords(o.data); n = normales(o); K = np.array(remolino); t = c - K; a = np.arctan2(t[:, 0], -t[:, 1]); v = np.linalg.norm(t, axis=1); h = hebras(c[:, 1] * 13, np.abs(c[:, 0] - remolino[0]) * 1.2, sem) if lado else hebras(a * (.35 + 4.2 * np.minimum(v, .12)), v, sem)
    from mathutils.kdtree import KDTree as T_
    B = [x for l in bordes(o) for x in l]; kd = T_(len(B)); [kd.insert(x, i) for i, x in enumerate(B)]; kd.balance(); db = np.array([kd.find(x)[2] for x in c]); E = np.array([espesor(abs(x), y, z) for x, y, z in c]) * (.02 + .98 * suave(0, orilla, db) ** .7); c = c + n * (E * (1 - relieve + relieve * 1.4 * h))[:, None]
    pon(o, c); suaviza(o, 1, .3, False); pinta(o, lambda c, n: .48 + .52 * np.clip(h * 1.5 - .25, 0, 1)); o.data.transform(p.M); p.obs.append(o); return o


def sombra_pelo(p, linea):
    """Nacimiento del pelo sobre la piel, para que la orilla no se vea pegada"""
    P = p.g.fino; dz = p.g.J0['cabeza'][2] - 1.5; dy = p.g.J0['cabeza'][1] + .015; r = P.co0 - (0, dy, dz); L = np.array([linea(abs(x), y) if z > 1.44 else 9 for x, y, z in r]); p.g.nace = suave(-.011, .004, r[:, 2] - L) * (P.w('cabeza') > .5) * (1 - suave(.0800, .083, np.abs(r[:, 0])))


def frente(alta, patilla=1.555, nuca=1.495):
    """Nacimiento del pelo de la frente a la nuca, con patilla y rodeando la oreja"""
    Y = [-.135, -.100, -.086, -.074, -.064, -.055, -.046, -.010, .006, .045, .12]
    return lambda x, y: float(np.interp(y, Y, [1.640 + alta, 1.640 + alta + .006 * math.exp(-((x - .046) / .012) ** 2), 1.612 + alta * .6, 1.590, patilla + .010, patilla, 1.587, 1.583, 1.535, nuca, nuca]))


def corto(g, sem=5, entrada=0., nuca=1.492, tris=380, copete=.020, lados=.007, patilla=1.552, sombrero=False):
    """Corto de hombre: más alto arriba, rebajado a los lados"""
    p = Peinado(g, sem); li = frente(entrada, patilla, nuca); sombra_pelo(p, li); up = lambda x, y, z: lados + (copete - lados) * float(suave(1.572, 1.668, z)) * (1 + .35 * float(suave(-.02, -.10, y)))
    if sombrero: up = lambda x, y, z: .004
    o = mata(p, li, up, sem=sem); M = p.M; return viste(o, 'pelo', tris, hueso='cabeza')


def bigote(g, tris=46, r=1.):
    p = Peinado(g); ar = p.arbol; cz = -.0718 + (1.574 if not g.mujer else 1.5)
    for s in (1, -1):
        for k in range(5):
            ps = []
            for x, z in ((-.0015, .0150), (.011, .0140), (.020, .0100), (.0255, .0055)): h = ar.ray_cast(V((s * x, -1, cz + z - k * .0019)), V((0, 1, 0))); ps.append(p.M @ ((h[0] or V((s * x, -.14, cz + z))) + V((0, -.0022, 0))))
            p.obs.append(tubo(curva(ps, 8), [.0022 * r, .0032 * r, .0036 * r, .0036 * r, .0032 * r, .0026 * r, .002 * r, .001], lados=6))
    return p.fin(tris=tris, hueso='cabeza')


def largo(g, cae_=.25, sem=4, tris=560, ropa=(), raya=.25, fin=1.):
    """Suelto, con raya a un lado: un manto del cráneo a la espalda, con las puntas hacia adentro"""
    p = Peinado(g, sem); li = frente(-.003, 1.55, 1.50); sombra_pelo(p, li); capas = [g.arbol, *[bvh(x) for x in ropa]]; F = []; n = 150; m = 52; e = p.e; A = np.linspace(math.radians(46), math.radians(314), n); Hx = []
    cen = p.C; top = V((.012, -.02, 1.687)); rn = noise
    for i in range(m):
        t = i / (m - 1); fila = []; hh = []
        for a in A:
            fr = min(a, 2 * math.pi - a); az = math.degrees(a); az = az if az < 180 else az - 360; fi = 3 + 100 * min(1, t / .42); ab = max(0, 1 - (fr - math.radians(50)) / .55); az2 = math.copysign(abs(az) * (min(1, t / .16) * .35 + .65) if abs(az) < 110 else abs(az), az); q = p.sup(az2, min(fi, 96), .013 + .010 * math.sin(min(1, t / .42) * math.pi * .8)); 
            if t > .42:
                k = (t - .42) / .58; b = p.sup(az2, 96, .018); d = V((b.x - cen.x, b.y - cen.y, 0)).normalized(); q = b + d * (.010 * math.sin(k * math.pi) - .016 * k ** 3) + V((0, .006 * k, -k * (cae_ / e) * (.90 + .10 * float(suave(95, 145, abs(az)))) * (1 - .06 * abs(rn.noise((a * 3, 2, sem))))))
            x = p.M @ q; fila.append(x); hh.append(a)
        F.append(fila)
    o = derecha(rejilla(F, False, 'melena')); fuera(o, capas, .010, 2, 1); suaviza(o, 10, .5, False); o = subdivide(o); c = coords(o.data); n_ = normales(o); w = np.array((p.M @ p.C)); a = np.arctan2(c[:, 0] - w[0], -(c[:, 1] - w[1])); v = np.linalg.norm(c - w, axis=1); h = hebras(a * .62, v * .35, sem); zt = c[:, 2].max(); pon(o, c + n_ * ((h - .5) * .016 * e * suave(0, .05, zt - c[:, 2]))[:, None]); fuera(o, capas, .004, 1); nivela(o, 12); pinta(o, lambda c, n: .46 + .54 * np.clip(h * 1.5 - .25, 0, 1)); p.obs.append(o)
    mata(p, li, lambda x, y, z: .010 + .006 * float(suave(1.60, 1.66, z)), remolino=(.018, -.03, 1.69), sem=sem, relieve=.35, lado=True); o = junta_obs(p.obs); return viste(o, 'pelo', tris, melena=1)


def hebra(o, i): return pinta(o, lambda c, n: (.72 + .28 * np.sin(c[:, 0] * 900 + c[:, 1] * 700 + i)) * (1 - .25 * ((i * 37) % 11) / 10))


def recogido(g, tipo='chongo', sem=6, tris=420, ropa=(), cae=.20, alta=.0):
    """Estirado hacia atrás: chongo, cola o trenza"""
    p = Peinado(g, sem); li = frente(alta, 1.556, 1.508); sombra_pelo(p, li); nudo = p.sup(180, *{'chongo': (74, .018), 'cola': (52, .016), 'trenza': (96, .010)}[tipo]); e = p.e; mata(p, li, lambda x, y, z: .007 + .004 * float(suave(1.62, 1.67, z)), remolino=nudo, sem=sem, relieve=.42, orilla=.018); N = p.M @ nudo
    if tipo == 'chongo':
        for k in range(5): R = .026 * e; p.obs.append(tubo([N + V((math.cos(t) * R * (1 - .10 * k), .006 * k * e + .004 * math.sin(2 * t + k), math.sin(t) * R * (1 - .10 * k))) for t in np.linspace(0, 2 * math.pi, 20, False)], .0125 * e, True, 8))
        p.obs.append(revolucion([(.002, -.012), (.022, -.010), (.026, 0), (.020, .018), (.002, .024)], N, (0, 1, 0), 16))
    elif tipo == 'cola':
        for i in range(16):
            a = i * 2.4; r = .007 * math.sqrt(i) * .9; d = V((math.cos(a) * r, math.sin(a) * r * .8, 0)) * e; L = cae * p.rnd.uniform(.85, 1.05); p.obs.append(tubo(curva([N + d * .4 + V((0, -.02 * e, 0)), N + d * .6 + V((0, .028 * e, .008)), N + d * 1.2 + V((0, .046 * e, -L * .35)), N + d * 1.3 + V((0, .034 * e, -L * .7)), N + d * .7 + V((0, .028 * e, -L))], 14), [.006, .009, .011, .012, .0125, .0125, .012, .012, .011, .010, .009, .007, .005, .003], lados=7))
        p.obs.append(tubo([N + V((math.cos(t) * .013, .014 * e, math.sin(t) * .013)) for t in np.linspace(0, 2 * math.pi, 14, False)], .0055, True, 7))
    else:
        P = curva([N + V((0, 0, 0)), N + V((0, .020, -.05)), N + V((.0, .012, -.14)), N + V((0, .020, -cae))], 50)
        for f in range(3): p.obs.append(tubo([x + V((math.sin(i * .62 + f * 2.094) * .013, math.sin(2 * (i * .62 + f * 2.094)) * .006, 0)) * (1 - .5 * i / 49) * e for i, x in enumerate(P)], [.0115 * e * (1 - .55 * i / 49) for i in range(50)], lados=8))
    for i, x in enumerate(p.obs[1:]): hebra(x, i)
    o = viste(junta_obs(p.obs), 'pelo', tris, **(dict(hueso='cabeza') if tipo == 'chongo' else dict(melena=1)))
    if tipo != 'chongo': fuera(o, [g.arbol, *[bvh(x) for x in ropa]], .006, 1)
    return o


# ------------------------------------------------------------------ lo que llevan
def sombrero(g, ala=.092, copa=.094, tris=230):
    """De palma, copa hundida y ala algo levantada a los lados"""
    M = g.Mcab @ Matrix.Translation((0, 0, g.J0['cabeza'][2] - 1.5)); ce = V((0, -.018, 1.632)); F = []; n = 84
    perf = [(1 + ala / .095, 0), (1 + ala / .095 * .97, .004), (1 + ala / .095 * .8, .001), (1 + ala / .095 * .5, -.001), (1 + ala / .095 * .2, .0), (1.05, .003), (1.0, .012), (.97, .035), (.915, .065), (.84, copa * .93), (.74, copa), (.62, copa * .99), (.40, copa * .90), (.2, copa * .84), (.02, copa * .83)]
    for r, h in perf:
        fila = []
        for k in range(n):
            a = 2 * math.pi * k / n; ex, ey = .0875 * r, .1065 * r; al = max(0, r - 1.05) / (ala / .095); z = h + .030 * al ** 1.5 * math.sin(a) ** 2 - .012 * al * math.cos(a) ** 2; pel = .012 * math.exp(-((r - .75) / .2) ** 2) * (abs(math.sin(a)) ** 6) * (math.cos(a) > -.2) if h > .06 else 0; fila.append(M @ (ce + V((math.sin(a) * (ex - pel), -math.cos(a) * ey, z - (.010 * math.exp(-(math.sin(a) / .35) ** 2) if r < .7 else 0)))))
        F.append(fila)
    o = derecha(subdivide(subdivide(rejilla(F, True, 'sombrero')))); q = M.inverted(); zc = M @ ce
    def col(c, n):
        d = c - np.array(zc); r = np.hypot(d[:, 0], d[:, 1]); a = np.arctan2(d[:, 0], -d[:, 1]); h = d[:, 2]; k = .90 + .07 * np.sin(r * 1500) * np.sin(a * 60) + .05 * np.sin(h * 1200); cinta = (r < .112) & (h > .006) & (h < .030); return np.where(cinta, .16, k)
    pinta(o, col); return viste(o, 'sombrero', tris, hueso='cabeza')


def mochila(g, ropa, tris=260):
    """Cuerpo acolchado, bolsa al frente y dos tirantes por los hombros"""
    e = g.e; ar = bvh(ropa); pc = g.J['pecho']; cu = g.J['cuello']; h = ar.ray_cast(V((0, 1, pc[2] + .06)), V((0, -1, 0))); y = h[0].y; alto, an, fo = .36 * e, .27 * e, .12 * e; ce = V((0, y + fo * .5 - .004, cu[2] - .035 - alto / 2))
    def bulto(d, c, k=1.):
        b = caja(d, c, bisel=min(d) * .32); m = b.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .007; aplica(b); suaviza(b, 8, .5); return b
    a = bulto((an, fo, alto), ce); b = bulto((an * .80, fo * .42, alto * .46), ce + V((0, fo * .52, -alto * .19))); mol = lambda d, w=.0025: np.exp(-(d / w) ** 2)
    pinta(a, lambda c, n: 1 - .6 * mol(np.hypot((np.abs(c[:, 0]) - 0) / an * 2, (c[:, 2] - ce.z) / alto * 2) - .97, .012) * (c[:, 1] > ce.y)); pinta(b, lambda c, n: np.full(len(c), .88) * (1 - .6 * mol(c[:, 2] - ce.z + alto * .03)))
    suaviza(a, 14, .5); out = [a, b]; ja = g.J['brazo.L'][0]; to = recorta(ropa.data, g.manga(coords(ropa.data)) < .5, 'to'); ar = bvh(to)
    for s in (1, -1):
        x = s * ja * .60; pt = anillo(ar, (x, pc[1], cu[2] - .13 * e), (-1, 0, 0), .006, 72, .4, (0, 0, 1)); i0 = min(range(72), key=lambda i: abs(pt[i].z - ce.z - alto * .36) + 9 * (pt[i].y < pc[1])); paso = 1 if pt[(i0 + 3) % 72].z > pt[i0].z else -1; ps = []
        for k in range(72):
            q = pt[(i0 + paso * k) % 72].copy(); q.x += s * .035 * e * float(suave(cu[2] - .10 * e, cu[2] - .24 * e, q.z)) * (q.y < pc[1])
            if q.y < pc[1] and q.z < cu[2] - .25 * e: break
            ps.append(q)
        f = ps[-1]; co_ = V((s * .2 * e, 0, f.z - .05 * e)); h = ar.ray_cast(V((s * .5, pc[1], co_.z)), V((-s, 0, 0))); ps = ps[::3] + [h[0] + V((s * .005, 0, 0)), V((s * an * .44, ce.y - fo * .30, co_.z - .03 * e))]; out.append(pinta(tubo(curva(ps, 40), .0185 * e, lados=8, aplana=(.20, 1), arriba=(0, 1, .2)), lambda c, n: np.full(len(c), .82)))
    return viste(junta_obs(out), 'extra', tris, hueso='pecho')


def bolsa(g, ropa, lado=-1, tris=170):
    """Bolso de mano colgado al hombro contrario"""
    e = g.e; ar = bvh(ropa); z = g.J['pelvis'][2] - .02; h = ar.ray_cast(V((lado, -.01, z)), V((-lado, 0, 0))); ce = h[0] + V((lado * .038, -.01, -.02)); b = caja((.055, .23, .17), ce, bisel=.018); m = b.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .006; aplica(b); suaviza(b, 4, .5); mol = lambda d, w=.002: np.exp(-(d / w) ** 2)
    pinta(b, lambda c, n: (1 - .6 * mol(c[:, 2] - ce.z - .02)) * np.where(np.abs(c[:, 1] - ce.y) + np.abs(c[:, 2] - ce.z - .012) < .012, 1.6, 1)); ho = V((-lado * g.J['brazo.L'][0] * .74, g.J['brazo.L'][1], g.J['brazo.L'][2] + .05)); out = [b]
    to = recorta(ropa.data, g.manga(coords(ropa.data)) < .5, 'to'); d = (ho - ce).normalized(); pt = anillo(bvh(to), ce.lerp(ho, .55) * V((1, 0, 1)) + V((0, g.J['pecho'][1], 0)), d.cross(V((0, 1, 0))), .004, 96, .5, d); k0 = ce.z + .10      # la correa rodea el torso
    i0 = max(range(96), key=lambda i: (pt[i] - ho).dot(d)); L = []
    for s in (1, -1):
        for k in range(96):
            q = pt[(i0 + s * k) % 96]
            if q.z < k0 and q.x * lado > 0: break
            L.insert(0, q) if s > 0 else L.append(q) if k else 0
    L = [ce + V((0, (L[0].y > ce.y) * .16 - .08, .075)), *L[::4], ce + V((0, (L[-1].y > ce.y) * .16 - .08, .075))]; u = L[len(L) // 2] - (ce + ho) / 2; out.append(tubo(curva(L, 70), .0085, lados=6, aplana=(.3, 1), arriba=L[1] * V((1, 1, 0)) - V((0, g.J['pecho'][1], 0))))
    return viste(junta_obs(out), 'extra', tris, solo='pelvis,lomo,pecho')


def rebozo(g, ropa, tris=560, sem=3):
    """Paño sobre los hombros que cruza al frente"""
    P = g.medio; e = g.e; J = g.J; br = P.w('brazo', 'ante', 'mano'); ar = bvh(recorta(P.malla(), (P.w('cabeza') < .02) & (P.z0 > .9) & ((br < .5) | (P.u < .62)), 'r'), recorta(ropa.data, (g.manga(coords(ropa.data)) < .5) | (g.brazo_u(coords(ropa.data)) < .62), 'r2')); z0 = J['cuello'][2] + .012 * e; z1 = J['ante.L'][2] - .02 * e; ey = J['pecho'][1]
    o = faldon(ar, z0, z1, lambda z: (0, ey), .012 * e, .0, n=190, m=84, abre=.20, pliegues=9, amp=.010 * e, sem=sem, tope=.30 * e); suaviza(o, 5, .5); c = coords(o.data); a = np.abs(np.arctan2(c[:, 0], -(c[:, 1] - ey))); t = (z0 - c[:, 2]) / (z0 - z1)
    c[:, 2] -= (.20 * e * suave(1.0, .55, a) + .07 * e * suave(2.3, 3.1, a) - .05 * e * np.exp(-((a - 1.6) / .5) ** 2)) * np.clip((t - .25) / .75, 0, 1) ** 1.3; c[:, 0] *= 1 + .0 * t; k = suave(1.0, .55, a) * suave(.55, 1, t); c[:, 1] += .035 * e * k; pon(o, c); capas = [g.arbol, bvh(ropa)]; fuera(o, capas, .008, 2, 2)
    pliega(o, azimut(0, ey, .22), .011 * e, 9, 1.2, lambda p: min(1, max(.1, (z0 - p.z) / .2)), sem); pliega(o, (.9, 0, .5), .006 * e, 10, 1.5, lambda p: min(1, max(0, (p.z - z1) / .15)), sem + 4); subdivide(o); nivela(o, 8); fuera(o, capas, .005, 1); mol = lambda d, w: np.exp(-(d / w) ** 2)
    def col(c, n): a = np.arctan2(c[:, 0], -(c[:, 1] - ey)) * .2; return .80 + .20 * np.sign(np.sin(a * 190)) * (np.abs(np.sin(a * 24)) > .6) + .04 * np.sin(c[:, 2] * 1100)
    pinta(o, col); dobladillo(o, .005, .010); return viste(o, 'extra', tris, fuera='cabeza,cuello,pierna,pie,mano,muslo')
