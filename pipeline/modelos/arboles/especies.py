"""Arma los árboles de la ciudad, de un metro de alto: ramas por colonización del espacio y tarjetas de follaje en sus puntas.
python especies.py TRABAJO  →  TRABAJO/arboles.npz (para hornear) y TRABAJO/arboles-crudo.glb (para gltfpack)
Vértice: posición, normal suave de la copa, uv y color = (luz que le llega, 1 si es hoja, capa de la textura / 255, 1)."""
import json, struct, sys
import numpy as np
T = sys.argv[1]
# En el orden de racimos.ktx2
CAPA = {n: i for i, n in enumerate(['fresno', 'laurel', 'ralo', 'flor', 'cipres', 'palma', 'tupido', 'corteza'])}
Y = np.array([0., 1, 0])
uno = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

class Malla:
    def __init__(s): s.p, s.n, s.uv, s.c, s.i = [], [], [], [], []; s.k = 0
    def pon(s, p, n, uv, hoja, capa, caras, luz=1.):
        m = len(p); s.p.append(p); s.n.append(n); s.uv.append(uv); s.c.append(np.column_stack([np.broadcast_to(luz, m), np.full(m, hoja), np.full(m, CAPA[capa] / 255), np.ones(m)])); s.i.append(np.asarray(caras).reshape(-1, 3) + s.k); s.k += m
    def lista(s): return {k: np.concatenate(getattr(s, k)).astype(np.uint32 if k == 'i' else np.float32) for k in ('p', 'n', 'uv', 'c', 'i')}

def tubo(m, eje, radios, lados, luz=1., hoja=0, capa='corteza', mosaico=.09):
    """Tubo que sigue un eje. La corteza da vueltas enteras para no marcar costura."""
    eje = np.asarray(eje, float); radios = np.asarray(radios, float); t = uno(np.gradient(eje, axis=0)); a = uno(np.cross(t[0], [.31, .1, .95])); n = len(eje)
    largo = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(eje, axis=0), axis=1))]); vueltas = max(1, round(2 * np.pi * radios[0] / mosaico)); P, N, U = [], [], []
    for k in range(n):
        a = uno(a - t[k] * (a @ t[k])); b = np.cross(t[k], a); g = np.linspace(0, 2 * np.pi, lados + 1); d = np.cos(g)[:, None] * a + np.sin(g)[:, None] * b
        P.append(eje[k] + d * radios[k]); N.append(d); U.append(np.column_stack([g / (2 * np.pi) * vueltas, np.full(lados + 1, largo[k] / mosaico)]))
    L = lados + 1; caras = [[(k * L + j, k * L + j + 1, k * L + j + 1 + L), (k * L + j, k * L + j + 1 + L, k * L + j + L)] for k in range(n - 1) for j in range(lados)]
    m.pon(np.concatenate(P), np.concatenate(N), np.concatenate(U), hoja, capa, caras, np.repeat(np.broadcast_to(luz, n), L))

def ramas(r, brazos, lobulos, horqueta, inclina, paso=.032, puntos=300):
    """Tronco, brazos hacia cada lóbulo y ramas que buscan los puntos libres de la copa. Devuelve nodos, padre y radio."""
    nodos, padre = [np.zeros(3)], [-1]
    def camino(i, fin, curva):
        a = nodos[i].copy(); n = max(2, int(np.linalg.norm(fin - a) / paso))
        for k in range(1, n + 1):
            u = k / n; nodos.append(a + (fin - a) * u + curva * np.sin(np.pi * u) + r.normal(0, .0035, 3)); padre.append(i); i = len(nodos) - 1
        return i
    h = camino(0, np.array([inclina[0], horqueta, inclina[1]]), np.array([.006, 0, -.004]))
    for k in range(brazos):
        c, _ = lobulos[k]; base = max(0, h - (k % 3)); fuera = uno(c * [1, 0, 1]); camino(base, c * [.82, 1, .82] - Y * lobulos[k][1][1] * .55, fuera * .03 - Y * .012)
    P = []
    while len(P) < puntos:
        c, e = lobulos[r.integers(len(lobulos))]; d = uno(r.normal(size=3)) * r.random() ** .4; P.append(c + d * e)
    P = np.array(P)
    for _ in range(60):
        N = np.array(nodos); D = np.linalg.norm(P[:, None] - N[None], axis=2); cerca = D.argmin(1); vivos = D.min(1) < .3; jala = {}
        for q in np.where(vivos)[0]: jala.setdefault(cerca[q], []).append(uno(P[q] - N[cerca[q]]))
        if not jala: break
        for i, v in jala.items(): nodos.append(N[i] + uno(np.sum(v, 0) + r.normal(0, .25, 3) + Y * .12) * paso); padre.append(i)
        N = np.array(nodos); P = P[np.linalg.norm(P[:, None] - N[None], axis=2).min(1) > paso * 1.35]
        if len(P) < 4: break
    return np.array(nodos), np.array(padre)
def grosor(padre, base, punta=.0016, e=2.35):
    r = np.zeros(len(padre)); hijos = np.bincount(padre[1:], minlength=len(padre)); r[hijos == 0] = punta ** e
    # Cada nodo se creó después de su padre
    for i in range(len(padre) - 1, 0, -1): r[padre[i]] += r[i]
    r = r ** (1 / e); return punta + (r - punta) * (base - punta) / (r[0] - punta)
def cadenas(padre, r):
    hijos = [[] for _ in padre]
    for i in range(1, len(padre)): hijos[padre[i]].append(i)
    pila, sal = [(0, None)], []
    while pila:
        i, origen = pila.pop(); c = [i] if origen is None else [origen, i]
        while hijos[i]:
            h = sorted(hijos[i], key=lambda k: -r[k]); pila += [(k, i) for k in h[1:]]; i = h[0]; c.append(i)
        sal.append(c)
    return sal
def suaviza(v): return np.concatenate([v[:1], (v[:-2] + 2 * v[1:-1] + v[2:]) / 4, v[-1:]])
def simple(p, tol):
    if len(p) < 3: return list(range(len(p)))
    d = p[-1] - p[0]; t = np.clip(((p - p[0]) @ d) / max(d @ d, 1e-12), 0, 1); e = np.linalg.norm(p - p[0] - t[:, None] * d, axis=1); k = e.argmax()
    return [0, len(p) - 1] if e[k] < tol else simple(p[:k + 1], tol)[:-1] + [k + j for j in simple(p[k:], tol)]
def reparte(P, n, r, peso):
    """n puntos bien separados, con preferencia por los de mayor peso."""
    sal = [int(np.argmax(peso))]; d = np.linalg.norm(P - P[sal[0]], axis=1)
    while len(sal) < min(n, len(P)): k = int(np.argmax(d * peso)); sal.append(k); d = np.minimum(d, np.linalg.norm(P - P[k], axis=1))
    return np.array(sal)

def luz_en(p, copas, s, k, c, e):
    """Cuánto cielo ve un punto entre los racimos que lo rodean: menos cuantos más tenga encima y hacia fuera."""
    fuera = uno((p - c) / e) * .6 + Y * .7; d = copas[None] - p[:, None]; l = np.linalg.norm(d, axis=2); g = np.exp(-(l / (2.2 * s)) ** 2) * np.clip(.35 + np.einsum('ijk,ik->ij', d / np.maximum(l, .02)[..., None], uno(fuera)), 0, 1)
    return np.clip(np.exp(-k * g.sum(1)), .12, 1)

def follaje(m, r, P, dirs, n, talla, capa, c, e, lobs, denso, cuelga=0., plano=.55, domo=.2):
    """Tarjetas abombadas de cinco vértices, de fuera hacia dentro para que las de atrás se descarten pronto."""
    rel = np.linalg.norm((P - c) / e, axis=1); k = reparte(P, n, r, .35 + rel ** 1.5); P, dirs, rel = P[k], dirs[k], rel[k]; orden = np.argsort(-rel); P, dirs = P[orden], dirs[orden]
    LC = np.array([l[0] for l in lobs]); LE = np.array([l[1] for l in lobs]); M = len(P); s = talla * r.uniform(.8, 1.2, M)
    fuera = uno((P - c) / e); cual = np.linalg.norm((P[:, None] - LC) / LE, axis=2).argmin(1); lob = uno((P - LC[cual]) / LE[cual])
    # La cara mira hacia fuera y algo hacia arriba, con desorden; el pie de la tarjeta sigue a la rama
    cara = uno(fuera * .45 + lob * .5 + Y * .35 + r.normal(0, plano, (M, 3))); eje = uno(dirs + fuera * .5 - Y * cuelga * 3 + r.normal(0, .3, (M, 3)))
    if cuelga: cara = uno(cara * [1, .25, 1])
    v = uno(eje - cara * np.einsum('ij,ij->i', eje, cara)[:, None]); u = np.cross(v, cara) * np.where(r.random(M) < .5, -1, 1)[:, None]
    esquinas = [(-1, -1), (1, -1), (1, 1), (-1, 1), (0, 0)]; Q = np.stack([P + ((u * a * .98 + v * b) + cara * (domo if a == 0 else -domo * .5)) * s[:, None] for a, b in esquinas], 1); q = Q.reshape(-1, 3)
    lc, le = np.repeat(LC[cual], 5, 0), np.repeat(LE[cual], 5, 0)
    suave = uno(uno((q - c) / e / e) * .55 + uno((q - lc) / le) * .75 + np.repeat(cara, 5, 0) * .2)
    luz = luz_en(q, P, talla, denso, c, e); uv = np.tile([[(a + 1) / 2, (b + 1) / 2] for a, b in esquinas], (M, 1))
    m.pon(q, suave, uv, 1, capa, [[(5 * i + j, 5 * i + (j + 1) % 4, 5 * i + 4) for j in range(4)] for i in range(M)], luz)
    return P

def arbol(semilla, lobulos, brazos, horqueta, base, capa, tarjetas, talla, denso, inclina=(.01, 0), delgado=.0042, **mas):
    r = np.random.default_rng(semilla); lobulos = [(np.array(c, float), np.array(e, float)) for c, e in lobulos]
    N, padre = ramas(r, brazos, lobulos, horqueta, inclina); R = grosor(padre, base); R[:4] *= [1.35, 1.12, 1.03, 1]
    # La punta más alta queda en un metro, contando la tarjeta
    esc = (1 - talla * .75) / N[:, 1].max(); N *= esc; lobulos = [(c * esc, e * esc) for c, e in lobulos]
    dirs = np.array([N[i] - N[padre[i]] if i else Y for i in range(len(N))]); dirs = uno(dirs); hoja = (R < .0034) & (N[:, 1] > min(c[1] - x[1] for c, x in lobulos) * .9)
    P = N[hoja]; c = (P.max(0) + P.min(0)) / 2; e = (P.max(0) - P.min(0)) / 2 + talla * .55; sal = []
    for lejos in (0, 1):
        m = Malla(); fino = delgado * (2.1 if lejos else 1); B = N + (c - N) * .16 * np.clip((N[:, 1:2] - c[1] + e[1]) / e[1], 0, 1); n = int(tarjetas * (.36 if lejos else 1)); s = talla * (1.5 if lejos else 1); hojas = Malla(); copas = follaje(hojas, np.random.default_rng(semilla + 9), P + dirs[hoja] * talla * .25, dirs[hoja], n, s, capa, c, e, lobulos, denso * (2.3 if lejos else 1), **mas)
        for k in cadenas(padre, R):
            k = [i for i in k if R[i] > fino * .8]
            if len(k) < 3 or R[k[1]] < fino: continue
            if k[0]: R0 = np.minimum(R[k], R[k[1]] * 1.05)
            else: R0 = R[k]
            # Las ramas quedan un poco adentro de las hojas, y sin escalones en las horquetas
            E = B[k]
            for _ in range(3): R0, E = suaviza(R0), suaviza(E)
            i = simple(E, .011 if lejos else .0055); g = R[k[1]]; lados = (5 if g > .012 else 3) if lejos else 8 if g > .018 else 6 if g > .01 else 4 if g > .006 else 3
            tubo(m, E[i], R0[i], lados, np.where(N[k][i][:, 1] < c[1] - e[1] * .7, 1, luz_en(N[k][i], copas, s, denso, c, e)))
        for a in ('p', 'n', 'uv', 'c'): getattr(m, a).extend(getattr(hojas, a))
        m.i += [x + m.k for x in hojas.i]; m.k += hojas.k; sal.append(m.lista())
    return sal, [float(c[1]), float((e[0] + e[2]) / 2), float(e[1])]

def lobulo(a, d, y, rx, ry): return ((np.cos(a) * d, y, np.sin(a) * d), (rx, ry, rx))
def cuerpo_tupido(m, forma, lat, lon, luz, rep=3.2):
    """Cuerpo cerrado cubierto con la carpeta de hojas. `forma(d)` lleva una dirección a la superficie."""
    P, U = [], []
    for i in range(lat + 1):
        f = np.pi * (i / lat - .5)
        for j in range(lon + 1): a = 2 * np.pi * j / lon; P.append(forma(np.array([np.cos(f) * np.cos(a), np.sin(f), np.cos(f) * np.sin(a)]))); U.append((j / lon * round(rep * 2), i / lat * rep))
    P = np.array(P); caras = [t for i in range(lat) for j in range(lon) for k in [i * (lon + 1) + j] for t in [(k, k + lon + 1, k + lon + 2), (k, k + lon + 2, k + 1)]]; N = np.zeros_like(P)
    for t in caras: x = np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]); N[list(t)] += x
    N[::lon + 1] += N[lon::lon + 1]; N[lon::lon + 1] = N[::lon + 1]; m.pon(P, uno(N), np.array(U), 1, 'tupido', caras, luz(P))

def cipres():
    r = np.random.default_rng(5); sal = []; ancho = lambda y: .118 * np.clip((y - .035) / .2, 0, 1) ** .6 * np.clip((1.02 - y) / .72, 0, 1) ** .62
    c, e = np.array([0, .5, 0]), np.array([.13, .52, .13])
    for n, lados, s in ((120, 9, .088), (42, 6, .135)):
        m = Malla(); tubo(m, [(0, -.02, 0), (0, .1, 0)], (.018, .014), 5); ys = np.array([.045, .16, .32, .5, .68, .84, .96]); tubo(m, [(0, y, 0) for y in ys], ancho(ys) * .78, lados, .3 + .35 * ys, 1, 'tupido', .16)
        y = .06 + .9 * (np.arange(n) + .5) / n; a = np.arange(n) * 2.39996; d = np.column_stack([np.cos(a), np.zeros(n), np.sin(a)]); P = d * (ancho(y) * .86)[:, None] + Y * y[:, None]; P += r.normal(0, .006, P.shape); q = []; orden = np.argsort(-y)
        for i in orden:
            v = uno(Y + d[i] * .22 * (1 if y[i] < .8 else -.2) + r.normal(0, .1, 3)); cara = uno(d[i] - v * (d[i] @ v)); cara = uno(cara + np.cross(v, cara) * r.normal(0, .5)); u = np.cross(v, cara); t = s * r.uniform(.8, 1.2)
            q.append([P[i] + (u * x * .72 + v * z) * t + cara * (.012 if x == 0 else -.012) for x, z in [(-1, -1), (1, -1), (1, 1), (-1, 1), (0, 0)]])
        q = np.array(q).reshape(-1, 3); dq = np.repeat(d[orden], 5, 0); h = np.repeat(y[orden], 5)
        m.pon(q, uno(dq + uno(q * [1, 0, 1]) * .5 + Y * .25), np.tile([[0, 0], [1, 0], [1, 1], [0, 1], [.5, .5]], (n, 1)), 1, 'cipres', [[(5 * i + j, 5 * i + (j + 1) % 4, 5 * i + 4) for j in range(4)] for i in range(n)], np.clip(.55 + .5 * h, 0, 1) * np.clip(.4 + np.linalg.norm(q * [1, 0, 1], axis=1) / np.maximum(ancho(np.clip(h, .05, .95)), .02) * .55, .3, 1))
        sal.append(m.lista())
    return sal, [.5, .13, .5]

def palma():
    r = np.random.default_rng(8); sal = []; alto = .66
    for n, filas, cols in ((34, 5, 3), (17, 4, 2)):
        m = Malla(); g = np.linspace(0, 1, 6 if cols == 3 else 3); tubo(m, np.column_stack([.012 * np.sin(g * 2.4), -.02 + (alto + .02) * g, .008 * g]), .0215 - .006 * g + .006 * (g > .95), 8 if cols == 3 else 5, 1, mosaico=.07)
        c = np.array([.012 * np.sin(2.4), alto, .008]); hojas = []
        for i in range(n):
            t = (i + .5) / n; a = i * 2.39996; sube = 1.35 - 2.15 * t ** .85 + r.normal(0, .08); l = .36 * (.82 + .3 * np.sin(np.pi * min(1, t + .25))) * r.uniform(.9, 1.1); d = np.array([np.cos(a), 0, np.sin(a)]); p = c.copy(); eje = [p]; ang = sube
            for _ in range(filas - 1): p = p + (d * np.cos(ang) + Y * np.sin(ang)) * l / (filas - 1); eje.append(p); ang -= 1.25 / (filas - 1) * (.7 + .5 * t)
            hojas.append((np.array(eje), np.cross(Y, d), t))
        for eje, u, t in hojas:
            f = len(eje); g = np.linspace(0, 1, f); w = .082; tg = uno(np.gradient(eje, axis=0)); arriba = uno(np.cross(tg, u)); arriba *= np.sign(arriba[:, 1:2] + 1e-6); xs = (-1, 0, 1) if cols == 3 else (-1, 1)
            q = np.concatenate([eje + u * x * w - arriba * abs(x) * w * .32 for x in xs]); nn = np.concatenate([uno(arriba + u * x * .45 + uno(eje - c + 1e-6) * .35) for x in xs]); uv = np.concatenate([np.column_stack([np.full(f, (x + 1) / 2), g]) for x in xs])
            m.pon(q, nn, uv, 1, 'palma', [[(k * f + j, (k + 1) * f + j, (k + 1) * f + j + 1), (k * f + j, (k + 1) * f + j + 1, k * f + j + 1)] for k in range(len(xs) - 1) for j in range(f - 1)], np.tile(np.clip(.42 + .6 * g, 0, 1) * (1 - .45 * t), len(xs)))
        x = m.lista(); sal.append(x)
    s = 1 / sal[0]['p'][:, 1].max()
    for x in sal: x['p'] *= s
    return sal, [alto * s, .33 * s, .25 * s]

def recortado(forma, c, e, tronco, tarjetas, talla, semilla, lat, lon):
    """Follaje podado: un cuerpo tupido con ramitos que rompen la orilla."""
    sal = []
    for lejos in (0, 1):
        r = np.random.default_rng(semilla); m = Malla(); luz = lambda P: np.clip(.62 + .42 * (P[:, 1] - c[1]) / e[1], .25, 1)
        if tronco: tubo(m, [(0, -.03, 0), (.01, tronco, 0)], (.036, .028), 5 if lejos else 7)
        cuerpo_tupido(m, lambda d: c + forma(d) * e * .95, 6 if lejos else 10, 8 if lejos else 16, lambda P: luz(P) * .75)
        # Ramitos parejos por toda la superficie, cada uno con la cara hacia donde mira su pared
        n = tarjetas // 3 if lejos else tarjetas; d = uno(r.normal(size=(2500, 3))); d = d[d[:, 1] > -.8]; P = np.array([forma(x) for x in d]); d, P = d[P[:, 1] > -.72], P[P[:, 1] > -.72]; k = reparte(P, n, r, np.ones(len(P))); d = uno(np.sign(P[k]) * np.abs(P[k]) ** 1.4 + d[k] * .3); P = c + P[k] * e; k = r.normal(0, .8, (n, 3)); u = uno(np.cross(d, k)); v = uno(np.cross(u, d) + d * .45); s = talla * r.uniform(.75, 1.25, n) * (1.35 if lejos else 1)
        q = np.stack([P + (u * x + v * (z + .25)) * s[:, None] for x, z in [(-1, -1), (1, -1), (1, 1), (-1, 1)]], 1).reshape(-1, 3)
        m.pon(q, uno(np.repeat(d, 4, 0)), np.tile([[0, 0], [1, 0], [1, 1], [0, 1.]], (n, 1)), 1, 'fresno', [[(4 * j, 4 * j + 1, 4 * j + 2), (4 * j, 4 * j + 2, 4 * j + 3)] for j in range(n)], luz(q)); sal.append(m.lista())
    return sal, [float(c[1]), float(e[0]), float(e[1])]

caja = lambda d: np.sign(d) * np.abs(d) ** .42
bulto = lambda d: d * (1 + .1 * np.sin(d[0] * 5 + 2) * np.cos(d[2] * 6) + .06 * np.sin(d[1] * 7))
# El orden es el de `Especie` en web/src/arboles.ts
ESPECIES = {
    'fresno': arbol(11, [lobulo(.3, .23, .60, .19, .17), lobulo(1.9, .22, .64, .19, .18), lobulo(3.5, .24, .57, .18, .15), lobulo(5.0, .20, .67, .18, .17), lobulo(.9, .06, .83, .20, .15), lobulo(4.2, .10, .80, .17, .14)], 5, .15, .031, 'fresno', 190, .098, .30, (.012, .008)),
    'laurel': arbol(23, [lobulo(.0, .19, .52, .20, .20), lobulo(1.6, .20, .56, .20, .20), lobulo(3.1, .20, .50, .20, .20), lobulo(4.6, .19, .57, .20, .19), lobulo(2.4, .05, .78, .23, .17), lobulo(5.6, .1, .74, .2, .17)], 4, .19, .034, 'laurel', 215, .1, .3, (-.01, .012)),
    'alto': arbol(37, [lobulo(.6, .12, .46, .12, .12), lobulo(2.9, .14, .56, .12, .12), lobulo(4.8, .13, .68, .12, .12), lobulo(1.3, .11, .77, .12, .11), lobulo(3.6, .05, .90, .11, .09)], 5, .26, .023, 'ralo', 125, .093, .25, (.02, -.01), cuelga=.35, plano=.7),
    'jacaranda': arbol(41, [lobulo(.2, .27, .66, .17, .12), lobulo(1.5, .25, .73, .17, .12), lobulo(2.8, .28, .64, .17, .11), lobulo(4.1, .24, .74, .17, .12), lobulo(5.3, .27, .67, .16, .11), lobulo(.0, .04, .86, .18, .1)], 5, .2, .025, 'flor', 150, .092, .22, (-.014, .01)),
    'cipres': cipres(),
    'palma': palma(),
    'podado': recortado(caja, np.array([0, .74, 0]), np.array([.42, .26, .42]), .54, 300, .058, 3, 8, 16),
    'seto': recortado(bulto, np.array([0, .44, 0]), np.array([.46, .42, .46]), 0, 130, .1, 4, 8, 14),
}

nodos, mallas, acc, vistas, crudo, todo = [], [], [], [], b'', {}
def mete(a, tipo, comp, destino):
    global crudo
    crudo += b'\0' * (-len(crudo) % 4); vistas.append(dict(buffer=0, byteOffset=len(crudo), byteLength=a.nbytes, target=destino)); x = dict(bufferView=len(vistas) - 1, componentType=comp, count=len(a), type=tipo)
    if tipo == 'VEC3': x |= dict(min=a.min(0).tolist(), max=a.max(0).tolist())
    crudo += a.tobytes(); acc.append(x); return len(acc) - 1
for n, (lods, copa) in ESPECIES.items():
    p = lods[0]['p']; cy = float((p[:, 1].min() + p[:, 1].max()) / 2); radio = float(max(np.linalg.norm(l['p'] - [0, cy, 0], axis=1).max() for l in lods)) * 1.01
    print(n.ljust(10), 'cerca', len(lods[0]['i']), 'media', len(lods[1]['i']), 'triángulos · ancho', np.round(np.ptp(p[:, 0]), 2), 'alto', np.round(p[:, 1].max(), 2), 'copa', np.round(copa, 2), 'radio', round(radio, 3))
    todo |= {f'{n}/{k}{j}': v for j, l in enumerate(lods) for k, v in l.items()} | {f'{n}/esfera': np.array([cy, radio])}
    for l, sufijo in zip(lods, ('', '_media')):
        mallas.append(dict(name=n + sufijo, primitives=[dict(attributes=dict(POSITION=mete(l['p'], 'VEC3', 5126, 34962), NORMAL=mete(l['n'], 'VEC3', 5126, 34962), TEXCOORD_0=mete(l['uv'], 'VEC2', 5126, 34962), COLOR_0=mete(l['c'], 'VEC4', 5126, 34962)), indices=mete(l['i'].ravel(), 'SCALAR', 5125, 34963), material=0)]))
        nodos.append(dict(name=n + sufijo, mesh=len(mallas) - 1) | ({} if sufijo else dict(extras=dict(copa=[round(float(x), 4) for x in copa], esfera=[round(cy, 4), round(radio, 4)]))))
np.savez(f'{T}/arboles.npz', **todo)
crudo += b'\0' * (-len(crudo) % 4)
j = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodos))))], nodes=nodos, meshes=mallas, materials=[dict(name='arbol', doubleSided=True)], accessors=acc, bufferViews=vistas, buffers=[dict(byteLength=len(crudo))])).encode(); j += b' ' * (-len(j) % 4)
open(f'{T}/arboles-crudo.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(crudo)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(crudo), 0x4E4942) + crudo)
