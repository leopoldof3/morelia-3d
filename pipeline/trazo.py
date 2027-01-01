"""Piezas comunes para dibujar calles: tramos entre cruces, banquetas, pintura y corte sobre el relieve."""
import gzip
import math
import re
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union

ESCALA = 20  # 5 cm
CELDA = 50  # malla del relieve
r1 = lambda v: round(float(v), 1)


def partes(g, tipo="Polygon"):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == tipo and not p.is_empty]


def partir(crudas, uso):
    """Divide las vías en cada cruce y une los tramos seguidos que comparten un nodo sin cruce."""
    tramos = []
    for c in crudas:
        ini = 0
        for k in range(1, len(c["n"])):
            if k == len(c["n"]) - 1 or uso[c["n"][k]] > 2:
                tramos.append({**c, "n": c["n"][ini:k + 1], "p": c["p"][ini:k + 1]})
                ini = k
    cambio = True
    while cambio:
        cambio = False
        punta = defaultdict(list)
        for t in tramos:
            punta[t["n"][0]].append(t)
            punta[t["n"][-1]].append(t)
        fuera, tocados = set(), set()
        for n, ts in punta.items():
            if len(ts) != 2 or ts[0] is ts[1]:
                continue
            a, b = ts
            if a["uno"] != b["uno"] or abs(a["ancho"] - b["ancho"]) > 1.6 or a.get("clase") != b.get("clase") or {id(a), id(b)} & tocados:
                continue
            if a["n"][-1] != n and not a["uno"]:
                a["n"], a["p"] = a["n"][::-1], a["p"][::-1]
            if b["n"][0] != n and not b["uno"]:
                b["n"], b["p"] = b["n"][::-1], b["p"][::-1]
            if a["n"][-1] != n:
                a, b = b, a
            if a["n"][-1] != n or b["n"][0] != n:
                continue
            a["n"], a["p"] = a["n"] + b["n"][1:], a["p"] + b["p"][1:]
            fuera.add(id(b))
            tocados |= {id(a), id(b)}
            cambio = True
        tramos = [t for t in tramos if id(t) not in fuera]
    return tramos


def libre(l, arbol, edificios):
    """Distancia del eje a las fachadas de cada lado: 1 derecha, -1 izquierda."""
    lados = {1: [], -1: []}
    for d in np.arange(min(8, l.length / 3), l.length - min(8, l.length / 3) + 0.1, 4):
        p, q = l.interpolate(d), l.interpolate(min(d + 0.5, l.length))
        dx, dy = q.x - p.x, q.y - p.y
        n = math.hypot(dx, dy) or 1
        for s in lados:
            rayo = LineString([(p.x, p.y), (p.x + s * dy / n * 14, p.y - s * dx / n * 14)])
            c = [rayo.intersection(edificios[k]).distance(p) for k in arbol.query(rayo, predicate="intersects")]
            lados[s].append(min(c, default=14))
    return {s: float(np.percentile(v, 30)) if v else 6 for s, v in lados.items()}


def franja(p, u, a0, a1, b0, b1):
    """Rectángulo en ejes de la calle: a sobre la marcha, b hacia la derecha."""
    d = (u[1], -u[0])
    return Polygon([(p[0] + u[0] * a + d[0] * b, p[1] + u[1] * a + d[1] * b) for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))])


def en(l, d):
    p, q = l.interpolate(max(d - 0.3, 0)), l.interpolate(min(d + 0.3, l.length))
    n = math.hypot(q.x - p.x, q.y - p.y) or 1
    c = l.interpolate(d)
    return (c.x, c.y), ((q.x - p.x) / n, (q.y - p.y) / n)


def empaca(capas, borde_de, zona, lado):
    """Corta las capas por los triángulos del relieve, para que cada pieza quede plana sobre el suelo, y las comprime."""
    X0, Y0, X1, Y1 = zona
    triangulos = []
    for x in range(X0, X1, CELDA):
        for y in range(Y0, Y1, CELDA):
            a, b, c, d = (x, y), (x + CELDA, y), (x + CELDA, y + CELDA), (x, y + CELDA)
            triangulos += [Polygon([a, b, c]), Polygon([a, c, d])]
    malla_suelo = shapely.STRtree(triangulos)
    vertices, indices, trozos = [], [], []
    cubos = defaultdict(list)
    for capa, g in enumerate(capas):
        for q in partes(g.simplify(0.04)):
            for k in malla_suelo.query(q, predicate="intersects"):
                for r in partes(shapely.intersection(q, triangulos[k])):
                    if r.area < 0.02:
                        continue
                    c = triangulos[k].centroid
                    for tr in partes(shapely.constrained_delaunay_triangles(r)):
                        p = shapely.get_coordinates(shapely.orient_polygons(tr))[:3]
                        cubos[int((c.x - X0) // lado), int((c.y - Y0) // lado)].append((capa, p))
    for clave in sorted(cubos):
        vistos, vi, ii = {}, [], []
        for capa, p in cubos[clave]:
            for x, y in p:
                v = (round((x - X0) * ESCALA), round((y - Y0) * ESCALA), capa)
                if v not in vistos:
                    vistos[v] = len(vi)
                    vi.append(v)
                ii.append(vistos[v])
        vertices += vi
        indices += ii
        trozos.append([len(vi), len(ii)])
    borde = []
    for l in partes(borde_de, "LineString"):
        for k in malla_suelo.query(l, predicate="intersects"):
            for r in partes(l.intersection(triangulos[k]), "LineString"):
                c = np.round((np.array(r.coords) - [X0, Y0]) * ESCALA).astype(int)
                borde += [[*a, *b] for a, b in zip(c, c[1:])]
    crudo = (np.array([len(trozos), len(borde)], "<u4").tobytes() + np.array(trozos, "<u4").tobytes() + np.array(indices, "<u4").tobytes()
             + np.array(vertices, "<u2").tobytes() + np.array(borde, "<u2").tobytes())
    # Comprimido aquí porque GitHub Pages no comprime los .bin; el visor lo abre con DecompressionStream
    return gzip.compress(crudo, 9, mtime=0), len(indices) // 3, len(vertices), len(borde)


SUR_COMERCIAL = r"^(?:Avenida (?:Camelinas|Paseo Altozano|Montaña Monarca(?: Norte)?)|Calle Montaña Monarca)$"
AVENIDAS = re.compile(SUR_COMERCIAL + r"|Garc.a de Le.n|Enrique Ram.rez Miguel|Ventura Puente|Perif.rico")
SIN = re.compile(r"Segundo Anillo|Porfirio|Cerrada|1er\. Retorno")
RODADAS = ("trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street")


ANCHO_VIA = {"trunk": 11.6, "primary": 9.6, "secondary": 8, "tertiary": 8.6, "residential": 7, "unclassified": 7, "living_street": 6}


def sentido(t):
    """De un solo sentido y que no sea glorieta."""
    return t.get("oneway") in ("yes", "-1") and t.get("junction") != "roundabout"


def via_de(t):
    return t.get("highway", "").replace("_link", "")


def corta_ventura(e, xy, limite, norte):
    """Divide la calzada en la frontera del centro, sin perder los nodos de los cruces."""
    if e.get("tags", {}).get("name") != "Calzada Ventura Puente":
        return e
    ns, ps = [], []
    for i, (n, p) in enumerate(zip(e["nodes"], e["geometry"])):
        y = xy(p)[1] - limite
        if i and y * anterior < 0:
            a = e["geometry"][i - 1]
            ns.append(-e["id"])
            ps.append({k: a[k] + (p[k] - a[k]) * anterior / (anterior - y) for k in ("lat", "lon")})
        if (norte and y >= 0) or (not norte and y <= 0):
            ns.append(n)
            ps.append(p)
        anterior = y
    return {**e, "nodes": ns, "geometry": ps}


def pinta_ventura(t, blanca, ambar, ciclista):
    """Los carriles de vuelta se miden hacia la derecha de quien viene en sentido opuesto."""
    l, m = t["l"], t["medio"]
    inicio, fin = t["corte"][0] + 0.4, l.length - t["corte"][1] - 0.4
    if fin - inicio < 2:
        return
    tramo = substring(l, inicio, fin)
    centro = (t["ida"][0] - t["vuelta"][0]) / 2
    ambar.append(tramo.offset_curve(-centro).buffer(.09, cap_style="flat"))
    if t["bici"]:
        blanca.append(tramo.offset_curve(1.45 - m).buffer(.09, cap_style="flat"))
        ciclista.append(tramo.offset_curve(.78 - m).buffer(.55, cap_style="flat"))
    for signo, carriles in ((1, t["ida"]), (-1, t["vuelta"])):
        for a, b in zip(carriles, carriles[1:]):
            f = signo * (a + b) / 2
            for d in np.arange(inicio + 1.5, fin - 1.5, 7):
                blanca.append(franja(*en(l, d), -1.4, 1.4, f - .08, f + .08))
        if fin - inicio < 23:
            continue
        p, u = en(l, fin - 8 if signo > 0 else inicio + 8)
        u = (signo * u[0], signo * u[1])
        for f in carriles:
            blanca.append(Polygon([(p[0]+u[0]*x+u[1]*(f+y), p[1]+u[1]*x-u[0]*(f+y))
                                   for x,y in ((-2,-.16),(.3,-.16),(.1,-.62),(2,0),(.1,.62),(.3,.16),(-2,.16))]))


def de_avenidas(osm, xy, fuera=None):
    """Vías que redibuja avenidas.py: García de León, Enrique Ramírez, Ventura Puente, Camelinas, Altozano, el Periférico y todo lo que se les une o cruza."""
    vias = [e for e in osm if e["type"] == "way" and via_de(e.get("tags", {})) in RODADAS and len(e["geometry"]) > 1
            and e["tags"].get("tunnel") != "building_passage" and e["tags"].get("area") != "yes"]
    if fuera is not None:
        vias = [corta_ventura(e, xy, fuera.bounds[1], False) for e in vias]
        vias = [e for e in vias if len(e["geometry"]) > 1]
    ls = [LineString([xy(p) for p in e["geometry"]]) for e in vias]
    eje = [l for e, l in zip(vias, ls) if AVENIDAS.search(e["tags"].get("name", "")) and not SIN.search(e["tags"]["name"])]
    zona = unary_union([l.buffer(28, quad_segs=2) for l in eje])
    shapely.prepare(zona)
    salen = {e["id"]: (e, l) for e, l in zip(vias, ls) if zona.intersects(l) and (e["tags"].get("name") == "Calzada Ventura Puente" or fuera is None or not fuera.intersects(l))}
    # Las glorietas entran completas, con todas las calles que desembocan en ellas
    anillo = lambda e: e["tags"].get("junction") == "roundabout"
    while True:
        nodos = {n for e, _ in salen.values() if anillo(e) for n in e["nodes"]}
        todos = {n for e, _ in salen.values() for n in e["nodes"]}
        nuevas = {e["id"]: (e, l) for e, l in zip(vias, ls) if e["id"] not in salen and not (fuera is not None and fuera.intersects(l))
                  and set(e["nodes"]) & (todos if anillo(e) else nodos)}
        if not nuevas:
            break
        salen |= nuevas
    # Dos tramos más de cada avenida grande que cruza, para no cortar un sentido a media calle
    for _ in range(2):
        nodos = {n for e, _ in salen.values() for n in (e["nodes"][0], e["nodes"][-1])}
        salen |= {e["id"]: (e, l) for e, l in zip(vias, ls) if e["id"] not in salen and via_de(e["tags"]) in ("trunk", "primary", "secondary")
                  and not (fuera is not None and fuera.intersects(l)) and nodos & {e["nodes"][0], e["nodes"][-1]}}
    # El otro sentido de la misma avenida y las laterales que van pegadas: si se quedan como calle de colonia, la banqueta de la avenida les cae encima
    while True:
        arbol = shapely.STRtree([l for _, l in salen.values()])
        mias = list(salen.values())
        nuevas = {}
        for e, l in zip(vias, ls):
            if e["id"] in salen or l.length < 12 or not len(arbol.query(l, predicate="dwithin", distance=26)) or fuera is not None and fuera.intersects(l):
                continue
            junto = total = 0
            for d in np.arange(4, max(l.length - 3, 5), 8):
                p, u = en(l, min(d, l.length))
                total += 1
                for k in arbol.query(Point(p), predicate="dwithin", distance=26):
                    o, lo = mias[k]
                    a = lo.project(Point(p))
                    if not 0.5 < a < lo.length - 0.5:
                        continue
                    q, v = en(lo, a)
                    rumbo, lejos = u[0] * v[0] + u[1] * v[1], math.dist(p, q)
                    par = rumbo < -0.9 and sentido(e["tags"]) and sentido(o["tags"]) and e["tags"].get("name") and e["tags"].get("name") == o["tags"].get("name") and via_de(e["tags"]) == via_de(o["tags"])
                    if par or abs(rumbo) > 0.94 and lejos < (ANCHO_VIA[via_de(e["tags"])] + ANCHO_VIA[via_de(o["tags"])]) / 2 + 2:
                        junto += 1
                        break
            if junto > total * 0.5:
                nuevas[e["id"]] = (e, l)
        if not nuevas:
            return salen
        salen |= nuevas
