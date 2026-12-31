"""Calles, banquetas, red de tráfico, andadores y mobiliario del centro. Necesita web/public/data/bloques.

uv run --with 'shapely>=2.1' --with numpy python pipeline/centro.py
"""
import json
import math
import random
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.ops import substring, unary_union
from shapely.prepared import prep
import paseo
from trazo import corta_ventura, pinta_ventura, ESCALA, empaca, en, franja, libre, partes, partir, r1
from zona import BLOQUE, KX, KY, LAT0, LON0, OESTE, OUT, RAW, SUR, hechos

random.seed(1541)
rng = np.random.default_rng(1541)
X0, Y0, X1, Y1 = -1250, -750, 1700, 750  # múltiplos de la celda del relieve
ZONA = box(X0, Y0, X1, Y1)
HECHOS = hechos()
osm = json.loads((RAW / "centro.json").read_text())["elements"]
xy = lambda p: ((p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY)


# ---------- edificios ya procesados ----------
RECORTES = [Polygon(z) for z in HECHOS["recortes"]]


def recorta(e, o):
    """Quita a un edificio genérico lo que ocupa el modelo de un templo. Los lados nuevos quedan ciegos."""
    *datos, marcas, anillos = e
    r = [np.cumsum(np.array(a).reshape(-1, 2), axis=0) / 10 + o for a in anillos]
    huella = shapely.make_valid(Polygon(r[0], r[1:]))
    tocan = [z for z in RECORTES if z.intersection(huella).area > 1]
    if not tocan:
        return [e]
    lados = [LineString([p, q]) for a in r for p, q in zip(a, np.roll(a, -1, axis=0))]
    salida = []
    for g in partes(huella.difference(unary_union(tocan).buffer(0.1, join_style="mitre")).buffer(-0.4).buffer(0.4, join_style="mitre")):
        if g.area < 12:
            continue
        g, nuevas, rs = shapely.orient_polygons(g.simplify(0.15)), "", []
        for a in (g.exterior, *g.interiors):
            dm = np.round((np.array(a.coords)[:-1] - o) * 10).astype(int)
            dm = dm[np.any(dm != np.roll(dm, 1, axis=0), axis=1)]
            for p, q in zip(dm, np.roll(dm, -1, axis=0)):
                medio = Point((p + q) / 20 + o)
                k = min(range(len(lados)), key=lambda n: lados[n].distance(medio))
                nuevas += marcas[k] if lados[k].distance(medio) < 0.3 else "0"
            rs.append(np.diff(dm, axis=0, prepend=[[0, 0]]).ravel().tolist())
        salida.append([*datos, nuevas, rs])
    return salida


# Plaza de Armas: laureles podados en las orillas y en la explanada, árboles grandes solo al centro. Una altura negativa marca la copa podada
JARDIN = Polygon([(-183, 43), (-183, -53), (-106, -54), (-106, 42)])
CENTRAL = Polygon([(-172, 35), (-172, -43), (-114, -44), (-114, 34)])
EXPLANADA = box(-104, -55, -40, 45)
# Plaza Melchor Ocampo: el monumento y su pileta tienen modelo propio; los árboles grandes solo quedan hacia Madero
OCAMPO, MONUMENTO = box(24, -56, 86, 24), box(57, -46, 72, -34)


def laureles():
    for g, paso in ((JARDIN.buffer(-2.4), 7.2), (CENTRAL.buffer(-2.8), 6.6)):
        anillo = g.exterior
        for s in np.arange(0, anillo.length, anillo.length / round(anillo.length / paso)):
            p = anillo.interpolate(s)
            # Las entradas quedan libres en las esquinas y a media cuadra
            if all(abs(p.x - x) + abs(p.y - y) > 5.5 for x, y in ((-144.5, 42), (-144.5, -53), (-183, -5), (-106, -5), (-144.5, 35), (-144.5, -43), (-172, -5), (-114, -5), (-172, 35), (-172, -43), (-114, 34), (-114, -44))):
                yield p.x, p.y, -4.7
    for x in (-64, -77, -90):
        for y in np.arange(-34, 40, 7.4):
            if math.hypot(x + 84, y - 32) > 8 and math.hypot(x + 84, y + 46) > 9:
                yield x, y, -4.9


podados = [t for t in laureles()]
edificios, copas = [], []
quitados, cuantas = 0, {}
for i in range((X0 - OESTE) // BLOQUE, (X1 - OESTE) // BLOQUE + 1):
    for j in range((Y0 - SUR) // BLOQUE, (Y1 - SUR) // BLOQUE + 1):
        b = json.loads((OUT / f"bloques/{i}_{j}.json").read_text())
        o = np.array([OESTE + i * BLOQUE, SUR + j * BLOQUE])
        # La Calzada de San Diego lleva su propio arbolado
        quedan = [v for k in range(0, len(b["t"]), 3) if not paseo.zona.contains(Point(o[0] + b["t"][k] / 10, o[1] + b["t"][k + 1] / 10)) for v in b["t"][k:k + 3]]
        silvestre = lambda x, y, h: h > 0 and not EXPLANADA.contains(Point(x, y)) and not OCAMPO.contains(Point(x, y)) and (not JARDIN.contains(Point(x, y)) or CENTRAL.buffer(-9).contains(Point(x, y)))
        quedan = [v for k in range(0, len(quedan), 3) if silvestre(o[0] + quedan[k] / 10, o[1] + quedan[k + 1] / 10, quedan[k + 2]) for v in quedan[k:k + 3]]
        quedan += [int(round(v * 10)) for x, y, h in podados if o[0] <= x < o[0] + BLOQUE and o[1] <= y < o[1] + BLOQUE for v in (x - o[0], y - o[1], h)]
        casas = [n for e in b["e"] for n in recorta(e, o)]
        cuantas[f"{i}_{j}"] = len(casas)
        if quedan != b["t"] or casas != b["e"]:
            quitados += (len(b["t"]) - len(quedan)) // 3
            b["t"], b["e"] = quedan, casas
            (OUT / f"bloques/{i}_{j}.json").write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))
        for *_, anillos in b["e"]:
            r = [np.cumsum(np.array(a).reshape(-1, 2), axis=0) / 10 + o for a in anillos]
            edificios.append(shapely.make_valid(Polygon(r[0], r[1:])))
        copas += [(o[0] + b["t"][k] / 10, o[1] + b["t"][k + 1] / 10) for k in range(0, len(b["t"]), 3)]
edificios += RECORTES + [Polygon(z) for z in HECHOS["quitar_huellas"]] + [box(*z) for z in HECHOS["templos"]]
# El anexo de la Catedral forma parte del modelo, no del inventario de edificios genéricos.
edificios.extend([box(-70, -54, -42, -25), box(-43, -54, -25, -32)])
arbol = shapely.STRtree(edificios)
macizo = unary_union([edificios[k] for k in arbol.query(ZONA)])

# ---------- calles divididas en cada cruce ----------
ANCHO = {"trunk": 13, "primary": 12.5, "secondary": 10, "tertiary": 8.5, "residential": 7, "unclassified": 7, "living_street": 6, "service": 4}
crudas, uso = [], defaultdict(int)
for e in osm:
    t = e.get("tags", {})
    via = t.get("highway", "").replace("_link", "")
    if e["type"] != "way" or via not in ANCHO or t.get("covered") == "yes" or t.get("area") == "yes":
        continue
    e = corta_ventura(e, xy, Y0, True)
    if len(e["geometry"]) < 2:
        continue
    ns, ps = e["nodes"], [xy(p) for p in e["geometry"]]
    junto = t.get("name") == paseo.CALLE
    if junto:
        ns, ps = paseo.calle_norte(ns, ps)
    sentido = {"yes": 1, "-1": -1}.get(t.get("oneway"), 0)
    if sentido < 0:
        ns, ps = ns[::-1], ps[::-1]
    ventura = t.get("name") == "Calzada Ventura Puente"
    bici = ventura and t.get("cycleway:right") == "lane"
    ancho = 14 if ventura else ANCHO[via]
    if sentido and via == "primary":
        ancho = 8
    if junto:
        ancho = 4.6
    crudas.append(dict(n=ns, p=ps, uno=bool(sentido), ancho=ancho, via=via, clase=(ventura, bici, junto)))
    if via != "service":
        for q in ns[1:-1]:
            uso[q] += 2
        for q in (ns[0], ns[-1]):
            uso[q] += 1
servicio = [LineString(c["p"]) for c in crudas if c["via"] == "service"]
tramos = partir([c for c in crudas if c["via"] != "service"], uso)

red = []
for t in tramos:
    l = LineString(t["p"])
    if not ZONA.contains(l.centroid) or l.length < 1:
        continue
    # El arroyo cabe entre las fachadas y deja lugar para las banquetas
    hueco = libre(l, arbol, edificios)
    medio = max(2.3, min(t["ancho"] / 2, min(hueco.values()) - 1.3))
    ancho = medio * 2
    ventura, bici, junto = t["clase"]
    bici = bici and ancho >= 7.5
    estaciona = not ventura and t["via"] in ("residential", "tertiary", "unclassified") and (junto or ancho >= (5 if t["uno"] else 7.4))
    util = ancho - (1.5 if bici else 2.2 if estaciona else 0)
    if t["uno"]:
        n = max(1, min(3, int(util / 2.7)))
        ida, vuelta = [r1(-medio + util * (k + 0.5) / n) for k in range(n)], []
    else:
        n = max(1, min(2, int(util / 2 / 2.7)))
        eje = -medio + util / 2  # desplazado hacia la izquierda si hay autos estacionados
        ida = [r1(eje + util / 2 * (k + 0.5) / n) for k in range(n)]
        vuelta = [r1(-eje + util / 2 * (k + 0.5) / n) for k in range(n)]
    red.append(dict(l=l, a=t["n"][0], b=t["n"][-1], medio=medio, uno=t["uno"], ida=ida, vuelta=vuelta, estaciona=estaciona, via=t["via"], ventura=ventura, bici=bici,
                    acera=[0 if junto else r1(min(4, hueco[1] - medio)), r1(min(4, hueco[-1] - medio))]))

grado, radio = defaultdict(int), defaultdict(float)
for t in red:
    for n in (t["a"], t["b"]):
        grado[n] += 1
        radio[n] = max(radio[n], t["medio"])
for t in red:
    largo = t["l"].length
    t["corte"] = [r1(min(radio[n] + 2.6, largo * 0.36)) if grado[n] > 2 else 0 for n in (t["a"], t["b"])]
print("tramos", len(red), "km", round(sum(t["l"].length for t in red) / 1000, 1))

# ---------- superficies ----------
plano = dict(cap_style="flat", join_style="round", quad_segs=3)
calzada = unary_union([t["l"].buffer(t["medio"], cap_style="round", quad_segs=3) for t in red] + [s.buffer(1.9, **plano) for s in servicio])
calzada = calzada.buffer(2.2, quad_segs=3).buffer(-2.2, quad_segs=3).difference(paseo.ancho)
paseo_osm = {}
peatonal, verdes, andadores, aguas = [box(-32, -52, 32, 34), box(-70, -26, -31, 39), Point(1034, 50).buffer(12)], [], [], []
for e in osm:
    t = e.get("tags", {})
    if e["type"] == "relation":
        if t.get("leisure") in ("park", "garden"):
            verdes += [Polygon([xy(p) for p in m["geometry"]]).buffer(0) for m in e["members"] if m.get("role") == "outer" and len(m.get("geometry") or []) > 3]
        continue
    if e["type"] != "way":
        continue
    ps, via = [xy(p) for p in e["geometry"]], t.get("highway")
    if e["id"] in (paseo.ANDADOR, paseo.PARQUE, paseo.REMATE):
        paseo_osm[e["id"]] = ps
        continue
    cerrado = len(ps) > 3 and ps[0] == ps[-1]
    if via in ("pedestrian", "footway", "path", "steps"):
        if t.get("area") == "yes" and cerrado:
            peatonal.append(Polygon(ps).buffer(0))
        elif t.get("covered") != "yes" and t.get("footway") not in ("crossing",):
            l = LineString(ps)
            libre = 5 if via == "pedestrian" else 1.3
            peatonal.append(l.buffer(libre, **plano))
            if t.get("footway") != "sidewalk":
                andadores.append(l)
    elif cerrado and t.get("place") == "square":
        peatonal.append(Polygon(ps).buffer(0))
    elif cerrado and t.get("amenity") == "fountain":
        aguas.append(Polygon(ps).buffer(0))
    elif cerrado and (t.get("leisure") in ("park", "garden") or t.get("landuse") == "grass"):
        verdes.append(Polygon(ps).buffer(0))
peatonal, verdes = unary_union(peatonal), unary_union(verdes)
losas, empedrado, acera, jardin = paseo.superficies(calzada, macizo, Polygon(paseo_osm[paseo.PARQUE]).buffer(0), LineString([*paseo_osm[paseo.REMATE], paseo.mundo(paseo.LARGO - 4, -0.7)]).buffer(4.75, **plano))
propio = unary_union([losas, empedrado, acera, jardin])
peatonal = peatonal.difference(calzada).buffer(0.01).difference(propio)
# El andador que rodea el jardín central de la Plaza de Armas es de losa, no de pasto
orilla = JARDIN.buffer(1).difference(CENTRAL).difference(calzada.buffer(1.5)).difference(macizo)
verdes, peatonal = verdes.difference(orilla), peatonal.union(orilla)
verde = verdes.difference(calzada.buffer(1.5)).difference(peatonal).difference(propio).union(jardin)
corredor = unary_union([t["l"].buffer(t["medio"] + 7, cap_style="round", quad_segs=2) for t in red]).union(verdes)
banqueta = corredor.union(acera).difference(unary_union([calzada, peatonal, verde, losas, empedrado]))
# Entre dos sentidos paralelos no hay banqueta
arroyo = prep(calzada)
for t in red:
    for k, s in enumerate((1, -1)):
        ds = np.arange(t["corte"][0], t["l"].length - t["corte"][1] + 0.1, 5)
        tapado = 0
        for d in ds:
            p, q = t["l"].interpolate(d), t["l"].interpolate(min(d + 0.5, t["l"].length))
            q = p if q.equals(p) else q
            n = math.hypot(q.x - p.x, q.y - p.y) or 1
            f = s * (t["medio"] + 1) / n
            tapado += arroyo.contains(Point(p.x + (q.y - p.y) * f, p.y - (q.x - p.x) * f))
        if len(ds) and tapado > 0.12 * len(ds):
            t["acera"][k] = 0
bordillo = calzada.buffer(0.22, quad_segs=2).difference(calzada)
peatonal, banqueta, losas, empedrado = (g.difference(bordillo) for g in (peatonal, banqueta, losas, empedrado))

# ---------- pintura ----------
pintura, cebras, huellas, ambar, ciclista = [], 0, [], [], []


semaforos_osm = MultiPoint([xy(e) for e in osm if e["type"] == "node" and e.get("tags", {}).get("highway") == "traffic_signals"])
cruces_osm = MultiPoint([xy(e) for e in osm if e["type"] == "node" and e.get("tags", {}).get("highway") == "crossing"])
lugar = {}
for t in red:
    lugar[t["a"]], lugar[t["b"]] = t["l"].coords[0], t["l"].coords[-1]
con_semaforo = {n for n, p in lugar.items() if grado[n] > 2 and semaforos_osm.distance(Point(p)) < 22}
for t in sorted(red, key=lambda t: -t["medio"]):
    l, m = t["l"], t["medio"]
    for extremo, n in ((0, t["a"]), (1, t["b"])):
        c = t["corte"][extremo]
        if c < 3 or not (n in con_semaforo or cruces_osm.distance(Point(lugar[n])) < 16):
            continue
        p, u = en(l, c - 1.3 if extremo == 0 else l.length - c + 1.3)
        huella = franja(p, u, -1.1, 1.1, -m, m)
        if any(huella.intersection(h).area > 1.5 for h in huellas):
            continue
        huellas.append(huella)
        cebras += 1
        pintura += [franja(p, u, -1.1, 1.1, b, b + 0.45) for b in np.arange(-m + 0.35, m - 0.5, 0.95)]
    p0, p1 = t["corte"][0] + 1, l.length - t["corte"][1] - 1
    if t["ventura"]:
        pinta_ventura(t, pintura, ambar, ciclista)
        continue
    rayas = []
    if t["uno"]:
        rayas = [(a + b) / 2 for a, b in zip(t["ida"], t["ida"][1:])]
    elif t["via"] != "residential":
        rayas = [t["ida"][0] - (t["ida"][1] - t["ida"][0]) / 2 if len(t["ida"]) > 1 else (t["ida"][0] - t["vuelta"][0]) / 2]
    for b in rayas:
        for d in np.arange(p0, p1 - 2, 5):
            p, u = en(l, d + 1)
            pintura.append(franja(p, u, -1, 1, b - 0.08, b + 0.08))
pintura = unary_union(pintura).intersection(calzada)

# ---------- superficie ----------
binario, n_tri, n_ver, n_borde = empaca([calzada, banqueta, peatonal, verde, bordillo, pintura, unary_union(ambar), Polygon(), unary_union(ciclista), Polygon(), losas, empedrado], calzada.simplify(0.04).boundary, (X0, Y0, X1, Y1), 500)
(OUT / "centro.bin").write_bytes(binario)
print("superficie", n_tri, "triángulos", n_ver, "vértices", n_borde, "guarnición", cebras, "cebras")

# ---------- red para el tráfico ----------
ids, nodos = {}, []


def nodo(n):
    if n not in ids:
        ids[n] = len(nodos)
        nodos.append([*map(r1, lugar[n]), int(n in con_semaforo)])
    return ids[n]


delta = lambda pts: [int(v) for v in np.diff(np.round(np.array(pts) * 10).astype(int), axis=0, prepend=np.zeros((1, 2), int)).ravel()]
calles = [[nodo(t["a"]), nodo(t["b"]), r1(t["medio"]), t["ida"], t["vuelta"], t["corte"], t["acera"], delta(t["l"].simplify(0.15).coords)] for t in red]

# ---------- andadores: senderos de OSM y una malla de recorridos dentro de cada plaza ----------
fuentes = [xy(e) for e in osm if e["type"] == "node" and e.get("tags", {}).get("amenity") == "fountain"] + [a.centroid.coords[0] for a in aguas]
estatuas = [xy(e) for e in osm if e["type"] == "node" and e.get("tags", {}).get("artwork_type") in ("statue", "bust")]
KIOSCO = (-142.2, 0.5)  # centro de su huella en los datos abiertos
fresnos = paseo.arbolado(calzada)
estorbo = unary_union([macizo.buffer(0.6), MONUMENTO, *[box(x - 2.8, y - 2.8, x + 2.8, y + 2.8) for x in (54, 74) for y in (-24, -12, 0)], paseo.huellas, *[Point(p).buffer(3.4) for p in fuentes], *[Point(p).buffer(1.6) for p in estatuas], Point(KIOSCO).buffer(6.5),
                       Point(1034, 50).buffer(12.5), *[Point(p).buffer(0.6) for p in copas if abs(p[0]) < 1700 and abs(p[1]) < 750]])
plazas = [p for p in partes(peatonal.union(losas).buffer(-0.7).difference(estorbo)) if p.area > 60]
pn, pe, rejilla = [], set(), defaultdict(list)


def punto(p, junta=1.2):
    cx, cy = int(p[0] // 4), int(p[1] // 4)
    for a in range(cx - 1, cx + 2):
        for b in range(cy - 1, cy + 2):
            for k in rejilla[a, b]:
                if math.dist(pn[k], p) < junta:
                    return k
    pn.append(p)
    rejilla[cx, cy].append(len(pn) - 1)
    return len(pn) - 1


for p in plazas:
    dentro, (x0, y0, x1, y1) = prep(p), p.bounds
    aqui = []
    paso = 5
    for a in np.arange(x0, x1, paso):
        for b in np.arange(y0, y1, paso):
            q = (float(a + rng.uniform(0.6, paso - 0.6)), float(b + rng.uniform(0.6, paso - 0.6)))
            if dentro.contains(Point(q)):
                aqui.append(punto(q))
    if len(aqui) < 3:
        continue
    pos = np.array([pn[k] for k in aqui])
    for i, k in enumerate(aqui):
        d = np.hypot(*(pos - pos[i]).T)
        for m in np.argsort(d)[1:7]:
            if d[m] < 13 and aqui[m] != k and dentro.contains(LineString([pn[k], pn[aqui[m]]])):
                pe.add((min(k, aqui[m]), max(k, aqui[m])))
# Senderos en jardines y arboledas, fuera de las plazas ya cubiertas
libre = ZONA.difference(estorbo).difference(calzada.buffer(0.5))
cubierto = unary_union(plazas).buffer(0.5)
for l in andadores:
    for s in partes(l.intersection(libre), "LineString"):
        if s.length < 6 or cubierto.contains(s.centroid) and s.length < 20:
            continue
        n = max(1, round(s.length / 8))
        ks = [punto(s.interpolate(k / n, normalized=True).coords[0], 2) for k in range(n + 1)]
        pe |= {(min(a, b), max(a, b)) for a, b in zip(ks, ks[1:]) if a != b}
# Solo quedan los recorridos con espacio para caminar
padre = list(range(len(pn)))


def raiz(k):
    while padre[k] != k:
        padre[k] = padre[padre[k]]
        k = padre[k]
    return k


for a, b in pe:
    padre[raiz(a)] = raiz(b)
largo = defaultdict(float)
for a, b in pe:
    largo[raiz(a)] += math.dist(pn[a], pn[b])
pe = sorted((a, b) for a, b in pe if largo[raiz(a)] > 60)
usados = {k: i for i, k in enumerate(sorted({k for e in pe for k in e}))}
print("plazas", len(plazas), "puntos", len(usados), "recorridos", len(pe))

# ---------- mobiliario ----------
nodos_osm = lambda k, *v: [xy(e) for e in osm if e["type"] == "node" and e.get("tags", {}).get(k) in v and ZONA.contains(Point(xy(e)))]
rumbo = lambda u: round(math.atan2(u[1], u[0]), 2)
faroles, estacionados, paradas = [], [], []
libre_calle = prep(calzada.buffer(0.35))
for t in red:
    l, m, (c0, c1) = t["l"], t["medio"], t["corte"]
    for i, d in enumerate(np.arange(c0 + 2, l.length - c1 - 1, 27)):
        s = 1 if i % 2 else -1
        if t["acera"][0 if s > 0 else 1] < 1.1:
            continue
        p, u = en(l, d)
        q = (p[0] + s * u[1] * (m + 0.5), p[1] - s * u[0] * (m + 0.5))
        if not libre_calle.contains(Point(q)) and not macizo.intersects(Point(q).buffer(0.25)):
            faroles.append([r1(q[0]), r1(q[1]), rumbo((-s * u[1], s * u[0]))])
    if t["estaciona"]:
        d = c0 + 4
        while d < l.length - c1 - 4:
            if random.random() < 0.8:
                p, u = en(l, d)
                q = Point(p[0] + u[1] * (m - 1.05), p[1] - u[0] * (m - 1.05))
                if not macizo.intersects(q.buffer(1.1)):
                    s = 1 if t["uno"] or random.random() < 0.95 else -1
                    estacionados.append([r1(q.x), r1(q.y), rumbo((u[0] * s, u[1] * s))])
            d += random.uniform(5.2, 6.4)
contorno_plaza = [p for p in plazas if p.area > 500]
for p in contorno_plaza:
    for d in np.arange(6, p.exterior.length, 19):
        q = p.exterior.interpolate(d)
        if all(math.dist((q.x, q.y), f[:2]) > 12 for f in faroles) and calzada.distance(q) > 0.6:
            faroles.append([r1(q.x), r1(q.y), 0])
faroles = [f for f in faroles if not paseo.zona.contains(Point(f[:2]))] + paseo.faroles(fresnos)
bancas = []


def banca(q, hacia):
    if all(math.dist(q, b[:2]) > 2.6 for b in bancas) and not macizo.intersects(Point(q).buffer(0.9)) and calzada.distance(Point(q)) > 0.8:
        bancas.append([r1(q[0]), r1(q[1]), rumbo((hacia[0] - q[0], hacia[1] - q[1]))])


for q in nodos_osm("amenity", "bench"):
    c = min(plazas, key=lambda p: p.distance(Point(q))).representative_point()
    banca(q, (c.x, c.y))
# A la orilla de los prados, mirando hacia el andador
for g in partes(verde.buffer(-0.2)):
    if g.area < 60 or abs(g.centroid.x) > 1600:
        continue
    for d in np.arange(5, g.exterior.length, 21):
        q, s = g.exterior.interpolate(d), g.exterior.interpolate(d + 0.3)
        u = (s.x - q.x, s.y - q.y)
        n = math.hypot(*u) or 1
        lado = 1 if g.exterior.is_ccw else -1
        f = (q.x + lado * u[1] / n, q.y - lado * u[0] / n)
        if peatonal.contains(Point(f)):
            banca((f[0], f[1]), (f[0] + lado * u[1] / n, f[1] - lado * u[0] / n))

portales = []
for e in osm:
    if e.get("tags", {}).get("covered") == "building_arcade":
        portales.append([r1(v) for p in e["geometry"] for v in xy(p)])
# Mesas: junto a los cafés y restaurantes de OSM que dan a una plaza o andador
mesas, zona_mesas = [], unary_union(plazas)
for q in nodos_osm("amenity", "cafe", "restaurant", "bar"):
    if zona_mesas.distance(Point(q)) > 16:
        continue
    c = shapely.shortest_line(zona_mesas, Point(q)).coords[0]
    for _ in range(14):
        m = (c[0] + random.uniform(-6, 6), c[1] + random.uniform(-6, 6))
        cerca = macizo.distance(Point(m))
        if 1.2 < cerca < 5 and zona_mesas.contains(Point(m)) and all(math.dist(m, k[:2]) > 2.7 for k in mesas):
            mesas.append([r1(m[0]), r1(m[1]), round(random.random() * 6.28, 2)])
            if sum(math.dist(k[:2], c) < 9 for k in mesas) >= 4:
                break
semaforos = []
for i, t in enumerate(red):
    for extremo, n in ((0, t["a"]), (1, t["b"])):
        if n not in con_semaforo or (extremo == 0 and t["uno"]) or t["l"].length < 16:
            continue
        p, u = en(t["l"], t["corte"][0] + 0.4 if extremo == 0 else t["l"].length - t["corte"][1] - 0.4)
        if extremo == 0:
            u = (-u[0], -u[1])
        q = (p[0] + u[1] * (t["medio"] + 0.5), p[1] - u[0] * (t["medio"] + 0.5))
        semaforos.append([r1(q[0]), r1(q[1]), rumbo(u), i, extremo])
redondo = lambda ps: [[r1(a), r1(b)] for a, b in ps if ZONA.contains(Point(a, b))]
libre_de = lambda lista, g: [a for a in lista if not g.contains(Point(a[:2]))]
fuentes, estatuas = libre_de(fuentes, MONUMENTO), libre_de(estatuas, MONUMENTO)
for p in HECHOS.get("sin_fuente", []):  # patios cuyo modelo ya trae la suya
    fuentes = libre_de(fuentes, Point(p).buffer(6))
    bancas = libre_de(bancas, Point(p).buffer(4.5))
# En la Plaza de Armas las bancas son corridas y de cantera, y van con el modelo
bancas = libre_de(bancas, CENTRAL.exterior.buffer(3.2))
mesas = libre_de(mesas, MONUMENTO)
cosas = dict(faroles=faroles, estacionados=estacionados, bancas=bancas, mesas=mesas, semaforos=semaforos, fuentes=redondo(dict.fromkeys((round(a), round(b)) for a, b in fuentes)),
             estatuas=redondo(estatuas), paradas=redondo(nodos_osm("highway", "bus_stop")), kiosco=KIOSCO, paseo=paseo.datos(fresnos))
salida = dict(origen=[X0, Y0], escala=ESCALA, nodos=nodos, calles=calles, portales=portales,
              puntos=delta([pn[k] for k in usados]), pasos=[usados[k] for e in pe for k in e], **cosas)
(OUT / "centro.json").write_text(json.dumps(salida, separators=(",", ":")))
print({k: len(v) for k, v in cosas.items()}, "KB", [(OUT / f).stat().st_size // 1000 for f in ("centro.json", "centro.bin")])
indice = json.loads((OUT / "indice.json").read_text())
indice["casas"].update(cuantas)
(OUT / "indice.json").write_text(json.dumps(indice, separators=(",", ":")))
