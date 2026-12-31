"""Edificios que se ven en las alturas satelitales y no traen huella en los datos abiertos.

Las manchas con techo se ajustan a la línea de los vecinos y de la calle, y se reparten en lotes:
el contorno exterior es medido (celdas de 2 m); la división entre lotes es una suposición.
"""
import math
import multiprocessing
import random

import numpy as np
import shapely
from rasterio.features import rasterize, shapes
from rasterio.transform import from_origin
from scipy.ndimage import binary_dilation, binary_opening
from shapely import affinity
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union

import zonas

PLANO = dict(cap_style="flat", join_style="mitre")
VIA = {"motorway": 14, "trunk": 13, "primary": 11.5, "secondary": 10, "tertiary": 8.5, "residential": 7, "unclassified": 7, "living_street": 6, "service": 4, "pedestrian": 6}


def poligonos(g):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]


def rumbo(g, ejes, arbol):
    """Dirección del lote: la de la calle más cercana o, si no hay, la del propio contorno."""
    k = arbol.nearest(g.centroid)
    l = ejes[k]
    if l.distance(g) < 25:
        s = l.project(g.centroid)
        a, b = l.interpolate(max(0, s - 6)), l.interpolate(min(l.length, s + 6))
        if a.distance(b) > 1:
            return math.degrees(math.atan2(b.y - a.y, b.x - a.x))
    c = np.array(g.minimum_rotated_rectangle.exterior.coords)
    d = max(np.diff(c, axis=0), key=lambda v: np.hypot(*v))
    return math.degrees(math.atan2(d[1], d[0]))


def lotes(g, giro, frente, fondo, azar):
    """Parte una mancha en filas de lotes espalda con espalda, con frentes desiguales."""
    c = g.centroid
    r = affinity.rotate(g, -giro, origin=c)
    x0, y0, x1, y1 = r.bounds
    filas = max(1, round((y1 - y0) / fondo))
    salida = []
    for i in range(filas):
        a, b = y0 + (y1 - y0) * i / filas, y0 + (y1 - y0) * (i + 1) / filas
        x = x0
        while x < x1:
            w = azar.uniform(*frente)
            if x1 - x - w < frente[0] * 0.6:
                w = x1 - x + 1
            for p in poligonos(r.intersection(box(x, a, x + w, b))):
                salida.append(affinity.rotate(p, giro, origin=c))
            x += w
    return salida


def _parte(k):
    """Una de cada dieciséis manchas. Corre en un proceso hijo, que hereda los árboles ya armados."""
    lista, cuenta = [], dict(manchas=0, naves=0, lotes=0)
    for m in _manchas[k::16]:
        gs, c = _mancha(m)
        lista += gs
        for q in c:
            cuenta[q] += c[q]
    return lista, cuenta


def busca(huellas, alturas, ndvi, afin, vias, excluye, nucleo, industria):
    """`vias` son pares (línea, tipo) en metros locales; `nucleo` dice si un punto es del centro histórico e `industria`, si cae en suelo industrial."""
    forma = alturas.shape
    pinta = lambda gs: rasterize([(g, 1) for g in gs], forma, transform=afin, dtype="uint8").astype(bool)
    # La fachada de los vecinos marca hasta dónde llega el lote en cada calle
    ejes = [l for l, _ in vias]
    arbol = shapely.STRtree(ejes)
    centros = shapely.points(shapely.get_coordinates(shapely.centroid(huellas)))
    i, d = arbol.query_nearest(huellas, max_distance=16, return_distance=True, all_matches=False)
    junto = [[] for _ in ejes]
    for h, k, v in zip(*i, d):
        junto[k].append(v)
    franjas = []
    for (l, tipo), v in zip(vias, junto):
        medio = VIA.get(tipo, 7) / 2
        franjas.append(l.buffer(float(np.clip(np.quantile(v, 0.3), medio, medio + 5)) if len(v) > 2 else medio + 1.6, quad_segs=2))
    calle = shapely.STRtree(franjas)
    verde = np.kron(ndvi, np.ones((5, 5), "float32"))[:forma[0], :forma[1]] > 0.36
    falta = (alturas > 250) & ~binary_dilation(pinta(huellas)) & ~pinta(franjas) & ~pinta(excluye) & ~verde
    falta = binary_opening(falta, np.ones((3, 3)))
    vecinos = shapely.STRtree(huellas)
    fuera = shapely.STRtree(excluye)
    grandes = shapely.STRtree([h for h in huellas if h.area > 1200])
    manchas = [m for s, _ in shapes(falta.astype("uint8"), mask=falta, connectivity=4, transform=afin) if (m := shape(s)).area >= 36]

    def mancha(m):
        # La semilla sale del lugar: un cambio en otra manzana no mueve los lotes de esta
        azar = random.Random(round(m.bounds[0]) * 100003 + round(m.bounds[1]))
        salida, cuenta = [], dict(manchas=0, naves=0, lotes=0)
        # Cierra el margen que deja el ráster hasta la calle y los vecinos
        g = m.buffer(3.2, join_style="mitre")
        estorba = [huellas[k].buffer(0.12, join_style="mitre") for k in vecinos.query(g)] + [franjas[k] for k in calle.query(g)] + [excluye[k].buffer(1) for k in fuera.query(g)]
        g = g.difference(unary_union(estorba)) if estorba else g
        g = g.buffer(-1.6, join_style="mitre").buffer(1.6, join_style="mitre").simplify(1.3)
        for p in poligonos(g):
            if p.area < 40:
                continue
            p = Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area > 14])
            centro = nucleo(p.centroid)
            # Las orillas de una nave ya trazada no son otro edificio
            if not centro and p.area < 260 and (len(grandes.query(p.buffer(2), predicate="intersects")) or len(fuera.query(p.buffer(3), predicate="intersects"))):
                continue
            cuenta["manchas"] += 1
            giro, taller = rumbo(p, ejes, arbol), industria(p.centroid)
            x0, y0, x1, y1 = p.bounds
            c, f = int((x0 - afin.c) / 2), int((afin.f - y1) / 2)
            v = alturas[max(0, f):f + int((y1 - y0) / 2) + 2, max(0, c):c + int((x1 - x0) / 2) + 2]
            v = v[v > 250] / 100
            nave = taller and p.area < 2600 or not centro and p.area > 900 and len(v) and np.quantile(v, 0.85) - np.quantile(v, 0.15) < 2.6 and np.median(v) > 4.6
            if nave or p.area < (190 if centro else 130):
                piezas = [p]
                cuenta["naves"] += bool(nave)
            else:
                piezas = lotes(p, giro, (9, 19), 26, azar) if centro else lotes(p, giro, (26, 44), 48, azar) if taller else lotes(p, giro, (7, 10.5), 17, azar)
            for q in piezas:
                q = q.buffer(-0.9, join_style="mitre").buffer(0.9, join_style="mitre").intersection(p).simplify(0.4)
                for t in poligonos(q):
                    # Las casonas del centro se abren a un patio que el ráster de 2 m casi no distingue
                    if centro and t.area > 250 and azar.random() < 0.6:
                        o = t.representative_point() if not t.contains(t.centroid) else t.centroid
                        lado = min(9, math.sqrt(t.area) * 0.34)
                        patio = affinity.rotate(box(o.x - lado / 2, o.y - lado * 0.4, o.x + lado / 2, o.y + lado * 0.4), giro)
                        t = t.difference(patio) if t.buffer(-3.2).contains(patio) else t
                    if t.area > 26:
                        salida.append(shapely.orient_polygons(t))
                        cuenta["lotes"] += 1
        return salida, cuenta

    global _mancha, _manchas
    _mancha, _manchas = mancha, manchas
    with multiprocessing.get_context("fork").Pool(4) as grupo:
        partes = grupo.map(_parte, range(16))
    return [g for lista, _ in partes for g in lista], {k: sum(c[k] for _, c in partes) for k in ("manchas", "naves", "lotes")}



def parte(huellas, origen, entera, alturas, afin, vias, zona):
    """Reparte en lotes las huellas que juntan casas. Devuelve huellas, su origen y los índices de las que son nave."""
    global _mancha, _manchas
    ejes = [l for l, _ in vias]
    arbol = shapely.STRtree(ejes)
    area = shapely.area(huellas)

    def mancha(k):
        p = huellas[k]
        x0, y0, x1, y1 = p.bounds
        azar = random.Random(round(x0) * 100003 + round(y0))
        c, f = max(0, int((x0 - afin.c) / 2)), max(0, int((afin.f - y1) / 2))
        v = alturas[f:f + int((y1 - y0) / 2) + 2, c:c + int((x1 - x0) / 2) + 2]
        v = v[v > 250] / 100
        # Techo parejo y alto en toda la planta: es una nave o un edificio, no una hilera de casas
        pareja = len(v) > 20 and np.quantile(v, 0.85) - np.quantile(v, 0.15) < 2.2 and np.median(v) > 5.2
        if pareja and area[k] > 700 or area[k] < 900 and len(v) and np.quantile(v, 0.6) > 11:
            return [(p, area[k] > 1100)], {}
        z = zona(p.centroid.x, p.centroid.y)
        piezas = lotes(p, rumbo(p, ejes, arbol), zonas.FRENTE[z], 18, azar)
        # Las tiras angostas se quedan con el lote de junto
        buenas, sobras = [], []
        for q in piezas:
            for t in poligonos(q.buffer(0)):
                (buenas if t.area > 34 and not t.buffer(-1.4).is_empty else sobras).append(t)
        for t in sobras:
            junto = max(range(len(buenas)), key=lambda n: buenas[n].buffer(0.05).intersection(t.buffer(0.05)).area, default=None)
            if junto is not None and buenas[junto].buffer(0.05).intersects(t):
                u = unary_union([buenas[junto].buffer(0.02, join_style="mitre"), t.buffer(0.02, join_style="mitre")])
                if u.geom_type == "Polygon":
                    buenas[junto] = u
        return [(shapely.orient_polygons(t.simplify(0.25)), False) for t in buenas] or [(p, False)], {}

    def tarea(k):
        return [(k, *t) for t in mancha(k)[0]], {}
    corta = (~entera) & (area > 215)
    _mancha, _manchas = tarea, list(np.flatnonzero(corta))
    with multiprocessing.get_context("fork").Pool(4) as grupo:
        nuevas = [t for lista, _ in grupo.map(_parte, range(16)) for t in lista]
    dejar = np.flatnonzero(~corta)
    Q = np.concatenate([huellas[dejar], np.array([g for _, g, _ in nuevas], dtype=object)])
    de = np.concatenate([origen[dejar], [origen[k] if n else -1 for k, _, n in nuevas]]).astype(int)
    naves = np.concatenate([np.flatnonzero(area[dejar] > 1400), len(dejar) + np.flatnonzero([n for _, _, n in nuevas])]).astype(int)
    return Q, de, naves


if __name__ == "__main__":
    print("Se usa desde construir.py")
