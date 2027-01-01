"""Centra las calles de colonia entre sus casas. El eje de OSM suele venir corrido uno o dos metros de las huellas, que salen de
imagen aérea: el hueco entre fachadas casi siempre alcanza para la calle, pero el arroyo se dibujaba encima de una acera de casas.

Va antes de ajusta.py. Cada eje se corre lo mínimo para dejar banqueta de los dos lados, parejo a lo largo y sin despegar los
cruces; las avenidas y el centro no se mueven. Repetirlo ya casi no cambia nada.

uv run --with 'shapely>=2.1' --with numpy --with scipy python pipeline/ejes.py
"""
import gzip
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from time import time

import numpy as np
import shapely
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, box
from shapely.ops import substring

from zona import BLOQUE, OESTE, OUT, SUR, modelos

PASO, ALCANCE, BANQUETA, TOPE = 4, 14, 1.0, 5.5
RIGIDEZ, ANCLA, FUERZA = 12, 0.004, 3  # qué tan parejo se corre el eje, cuánto tira a quedarse en su lugar y cuánto empujan las casas
T0 = time()
CENTRO = box(-1250, -750, 1700, 750)
bloques = {f.stem: json.loads(f.read_text()) for f in sorted((OUT / "bloques").glob("*.json"))}
esquina = lambda k: np.array([OESTE, SUR]) + np.array(list(map(int, k.split("_")))) * BLOQUE
abre = lambda d, o: np.cumsum(np.array(d).reshape(-1, 2), axis=0) / 10 + o

casas = [Polygon(r[0], r[1:]) for k, b in bloques.items() for o in [esquina(k)] for e in b["e"] for r in [[abre(a, o) for a in e[4]]]]
casas = shapely.make_valid(np.array(casas + modelos(), dtype=object))
ARBOL = shapely.STRtree(casas)
# Sobre una cancha, un jardín o el agua la calle no avanza más de lo que ya estaba
campos = shapely.make_valid(np.array([Polygon(r[0], r[1:]) for k, b in bloques.items() for o in [esquina(k)] for t, an in b["a"] if t in ("parque", "cancha", "agua")
                                      for r in [[abre(a, o) for a in an if len(a) > 4]] if r], dtype=object))

# ---------- nodos cada cuatro metros, sin repetir lo que dos bloques comparten ----------
X, medio, tramo = [], [], []
n = 0
for k, b in bloques.items():
    o = esquina(k)
    for clase, ancho, l in b["c"]:
        if clase not in (0, 1, 4) or len(l) < 4:
            continue
        r = LineString(abre(l, o)).intersection(box(*o, *(o + BLOQUE)))
        for g in getattr(r, "geoms", [r]):
            if g.geom_type == "LineString" and g.length > 0.2:
                p = shapely.get_coordinates(shapely.segmentize(g, PASO))
                X.append(p); medio.append(np.full(len(p), ancho / 20))
                tramo.append(np.c_[np.arange(n, n + len(p) - 1), np.arange(n + 1, n + len(p))])
                n += len(p)
X, medio, tramo = np.concatenate(X), np.concatenate(medio), np.concatenate(tramo)
largo = np.maximum(np.hypot(*(X[tramo[:, 1]] - X[tramo[:, 0]]).T), 0.05)
u = (X[tramo[:, 1]] - X[tramo[:, 0]]) / largo[:, None]
T = np.zeros((n, 2))
for c in (0, 1):
    np.add.at(T, tramo[:, c], u)
T /= np.maximum(np.hypot(*T.T), 1e-6)[:, None]
NOR = np.c_[-T[:, 1], T[:, 0]]
# Cruces: el mismo punto en dos calles, o la punta de una sobre otra
par = cKDTree(X).query_pairs(0.16, output_type="ndarray")
grado = np.bincount(tramo.ravel(), minlength=n)
puntas = np.flatnonzero(grado == 1)
SEG = shapely.linestrings(X[tramo])
a, s = shapely.STRtree(SEG).query(shapely.points(X[puntas]), predicate="dwithin", distance=0.45)
si = (tramo[s] != puntas[a][:, None]).all(1)
a, s = puntas[a[si]], s[si]
cercano = lambda a, s: np.where(np.hypot(*(X[tramo[s, 0]] - X[a]).T) < np.hypot(*(X[tramo[s, 1]] - X[a]).T), tramo[s, 0], tramo[s, 1])
par = np.concatenate([par, np.c_[a, cercano(a, s)]])
cerradas = np.setdiff1d(puntas, par)  # donde la calle se acaba
# Dos calzadas paralelas sin casas en medio se corren juntas, para no cerrar el camellón
ancha = np.flatnonzero(medio >= 3)
a, s = shapely.STRtree(SEG).query(shapely.points(X[ancha]), predicate="dwithin", distance=medio[ancha] + 9)
a = ancha[a]
si = (medio[tramo[s, 0]] >= 3) & (np.abs((u[s] * T[a]).sum(1)) > 0.93)
a, s = a[si], s[si]
t = (((X[a] - X[tramo[s, 0]]) * u[s]).sum(1) / largo[s]).clip(0, 1)[:, None]
d = X[tramo[s, 0]] * (1 - t) + X[tramo[s, 1]] * t - X[a]
lado = np.abs((d * NOR[a]).sum(1))
si = (lado > 2) & (np.abs((d * T[a]).sum(1)) < 1) & (lado < medio[a] + medio[tramo[s, 0]] + 4)
gemelas = np.c_[a[si], cercano(a[si], s[si])]

# ---------- lo que no se mueve ----------
fijo = shapely.intersects_xy(CENTRO.buffer(3), X)
for f in (OUT / "vias").glob("*.bin"):
    crudo = gzip.decompress(f.read_bytes())
    nt = int(np.frombuffer(crudo, "<u4", 1)[0])
    tz = np.frombuffer(crudo, "<u4", nt * 2, 8).reshape(-1, 2).astype(int)
    ti, tv = tz[:, 1].sum(), tz[:, 0].sum()
    ind = np.frombuffer(crudo, "<u4", ti, 8 + nt * 8).astype(int) + np.repeat(np.r_[0, np.cumsum(tz[:, 0])[:-1]], tz[:, 1])
    ver = np.frombuffer(crudo, "<u2", tv * 3, 8 + nt * 8 + int(ti) * 4).reshape(-1, 3).astype(int)
    t = ver[ind.reshape(-1, 3)]
    pista = shapely.polygons(t[t[:, 0, 2] == 0][:, :, :2] / json.loads((OUT / "avenidas.json").read_text())["escala"] + esquina(f.stem))
    o = esquina(f.stem)
    cerca = np.flatnonzero(((X > o - 5) & (X < o + BLOQUE + 5)).all(1))
    fijo[cerca[shapely.STRtree(pista).query(shapely.points(X[cerca]), predicate="dwithin", distance=1)[0]]] = True


def huecos(X, NOR, medio):
    """Cuánto puede correrse cada nodo a su izquierda: entre qué y qué. Sin casas a la vista, lo que sea."""
    rayo = shapely.linestrings(np.stack([X - NOR * ALCANCE, X + NOR * ALCANCE], axis=1))
    i, j = ARBOL.query(rayo, predicate="intersects")
    x = shapely.intersection(rayo[i], casas[j])
    c, de = shapely.get_coordinates(x, return_index=True)
    t = ((c - X[i[de]]) * NOR[i[de]]).sum(1)
    t0, t1 = np.full(len(i), 99.0), np.full(len(i), -99.0)
    np.minimum.at(t0, de, t); np.maximum.at(t1, de, t)
    izq, der = np.full(len(X), 99.0), np.full(len(X), -99.0)
    # Lo que está claramente de un lado
    np.minimum.at(izq, i[t0 > 0], t0[t0 > 0]); np.maximum.at(der, i[t1 < 0], t1[t1 < 0])
    ocupado = np.zeros(len(X), bool); ocupado[i[(t0 <= 0) & (t1 >= 0)]] = True
    for m in np.flatnonzero(ocupado | (izq - der < 2 * medio - 1)):
        # El eje pasa por una casa o por una rendija: se busca el hueco de calle más cercano
        q = slice(*np.searchsorted(i, [m, m + 1]))
        libres, fin = [], -99.0
        for p, r in sorted(zip(t0[q], t1[q])):
            if p > fin:
                libres.append((fin, p))
            fin = max(fin, r)
        libres.append((fin, 99.0))
        buenos = [(a, b) for a, b in libres if b - a >= min(2 * medio[m], 7) * 0.75] or [(-99.0, 99.0)]
        der[m], izq[m] = min(buenos, key=lambda h: max(h[0], -h[1], 0) + (max(h[0] + medio[m], medio[m] - h[1], 0)) * 0.5)
    h = medio + BANQUETA
    lo, hi = der + h, izq - h
    justo = lo > hi  # no cabe con banqueta: a la mitad del hueco
    lo[justo] = hi[justo] = ((der + izq) / 2)[justo]
    i, j = shapely.STRtree(campos).query(rayo, predicate="intersects")
    c, de = shapely.get_coordinates(shapely.intersection(rayo[i], campos[j]), return_index=True)
    t = ((c - X[i[de]]) * NOR[i[de]]).sum(1)
    t0, t1 = np.full(len(i), 99.0), np.full(len(i), -99.0)
    np.minimum.at(t0, de, t); np.maximum.at(t1, de, t)
    izq, der = np.full(len(X), 99.0), np.full(len(X), -99.0)
    np.minimum.at(izq, i[t0 > 0], t0[t0 > 0]); np.maximum.at(der, i[t1 < 0], t1[t1 < 0])
    hi = np.maximum(np.minimum(hi, (izq - medio).clip(0)), lo)
    lo = np.minimum(np.maximum(lo, (der + medio).clip(None, 0)), hi)
    return lo.clip(-TOPE, TOPE), hi.clip(-TOPE, TOPE)


lo, hi = huecos(X, NOR, medio)
print("nodos", n, "cruces", len(par), "gemelas", len(gemelas), "fijos", int(fijo.sum()), "con que correrse", int(((lo > 0) | (hi < 0)).sum()), round(time() - T0), "s", flush=True)

# ---------- corrimiento parejo ----------
peso_t = RIGIDEZ * PASO / largo.clip(1)
i = np.r_[tramo[:, 0], par[:, 0], gemelas[:, 0]]; j = np.r_[tramo[:, 1], par[:, 1], gemelas[:, 1]]; w = np.r_[peso_t, np.full(len(par), 400.0), np.full(len(gemelas), 60.0)]
Lap = coo_matrix((np.r_[w, w, -w, -w], (np.r_[i, j, i, j], np.r_[i, j, j, i])), shape=(n, n)).tocsr()
D, Y, Z = np.zeros((n, 2)), np.zeros(n), np.zeros(n)
M = Lap + diags(np.where(fijo, 1e4, ANCLA) + 1)
jacobi = diags(1 / M.diagonal())
# ADMM: D es el corrimiento parejo; Z, el mismo metido en su hueco. Una casa suelta muy adentro de la calle pesa poco.
with ThreadPoolExecutor(2) as hilos:
    for vuelta in range(60):
        s = (D * NOR).sum(1)
        b = D + ((Z - Y) - s)[:, None] * NOR
        nueva = np.stack(list(hilos.map(lambda c: cg(M, b[:, c], x0=D[:, c], rtol=3e-3, maxiter=60, M=jacobi)[0], (0, 1))), axis=1)
        cambio, D = np.percentile(np.abs(nueva - D).max(1), 99.9), nueva
        s = (D * NOR).sum(1)
        v = s + Y
        cabe = v.clip(lo, hi)
        c = FUERZA / (1 + ((s - s.clip(lo, hi)) / 2) ** 2)
        Z = (c * cabe + v) / (c + 1)
        Y = v - Z
        if vuelta % 10 == 9:
            print("vuelta", vuelta + 1, "cambio", round(float(cambio), 3), "fuera de su hueco", int((np.abs(s - s.clip(lo, hi)) > 0.5).sum()), round(time() - T0), "s", flush=True)
D[fijo] = 0
mide = np.hypot(*D.T)
D *= np.minimum(1, TOPE / np.maximum(mide, 1e-6))[:, None]
mide = np.hypot(*D.T)
print("corrimiento p50 p90 p99", np.percentile(mide, [50, 90, 99]).round(2), flush=True)

# ---------- de vuelta a los bloques ----------
SEGS = shapely.STRtree(SEG)
CERRADAS = cKDTree(X[cerradas])
cuenta = Counter()
for k, b in bloques.items():
    o, c = esquina(k), []
    cual = [m for m, v in enumerate(b["c"]) if v[0] in (0, 1, 4) and np.any(v[2][2:])]
    if not cual:
        continue
    pts = [shapely.get_coordinates(shapely.segmentize(LineString(abre(b["c"][m][2], o)), PASO)) for m in cual]
    todos = np.concatenate(pts)
    s = np.empty(len(todos), int)
    a, v = SEGS.query_nearest(shapely.points(todos), all_matches=False)
    s[a] = v
    t = (((todos - X[tramo[s, 0]]) * u[s]).sum(1) / largo[s]).clip(0, 1)[:, None]
    d = D[tramo[s, 0]] * (1 - t) + D[tramo[s, 1]] * t
    # Fuera de la ciudad medida no hay de dónde tomar el corrimiento
    d[shapely.distance(shapely.points(todos), SEG[s]) > 3] = 0
    fin = 0
    for m, p in zip(cual, pts):
        dm, ini, fin = d[fin:fin + len(p)], fin, fin + len(p)
        quieta = np.hypot(*dm.T).max() < 0.15
        if quieta:
            dm = 0 * dm
        l, topa = LineString(p + dm).simplify(0.12), []
        if b["c"][m][0] == 0:
            # La punta de una calle cerrada es redonda: si topa con una casa, termina medio ancho antes
            w, fin_l = b["c"][m][1] / 20, l.length
            topa = [CERRADAS.query(q, distance_upper_bound=0.2)[0] < 0.2 and len(ARBOL.query(l.interpolate(e).buffer(w * 0.9), predicate="intersects")) for q, e in ((p[0], 0), (p[-1], fin_l))]
            if any(topa) and fin_l > 2 * w + 4:
                l = substring(l, w * bool(topa[0]), fin_l - w * bool(topa[1]))
                cuenta["puntas recogidas"] += sum(map(bool, topa))
        if quieta and not any(topa):
            continue
        r = np.round((shapely.get_coordinates(l) - o) * 10).astype(int)
        b["c"][m][2] = np.vstack([r[:1], np.diff(r, axis=0)]).ravel().tolist()
        cuenta["tramos corridos"] += 1
    if b.get("b"):
        # La barda del frente está al paño de la banqueta: se recorre con su calle y el patio crece o se achica
        v = np.array(b["b"], float)
        p, q = v[:, :2] / 10 + o, v[:, 2:4] / 10 + o
        fuera = np.c_[(q - p)[:, 1], -(q - p)[:, 0]] / np.maximum(np.hypot(*(q - p).T), 0.01)[:, None]
        m = (p + q) / 2
        a, s = SEGS.query(shapely.points(m + fuera * 2), predicate="dwithin", distance=9)
        recto = np.abs((u[s] * fuera[a]).sum(1)) < 0.5
        a, s = a[recto], s[recto]
        lejos = shapely.distance(shapely.points(m[a]), SEG[s])
        orden = np.lexsort((lejos, a))
        a, cual = np.unique(a[orden], return_index=True)
        s = s[orden][cual]
        t = (((m[a] - X[tramo[s, 0]]) * u[s]).sum(1) / largo[s]).clip(0, 1)[:, None]
        corre = np.zeros(len(v))
        corre[a] = ((D[tramo[s, 0]] * (1 - t) + D[tramo[s, 1]] * t) * fuera[a]).sum(1).clip(None, 1.5)
        corre[np.abs(corre) < 0.1] = 0
        v[:, :4] = np.round(v[:, :4] + np.tile(fuera * corre[:, None] * 10, 2))
        v[:, 4] = np.round(v[:, 4] + corre * 10)
        caben = v[:, 4] >= 12
        b["b"] = v[caben].astype(int).tolist()
        cuenta["bardas recorridas"] += int((corre[caben] != 0).sum()); cuenta["bardas sin patio, fuera"] += int((~caben).sum())
    (OUT / f"bloques/{k}.json").write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))
print(dict(cuenta))
