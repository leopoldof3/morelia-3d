"""Volúmenes de los grandes centros comerciales y autos estacionados. Va después de centro.py y avenidas.py.

uv run --with 'shapely>=2.1' --with numpy --with scipy --with rasterio python pipeline/plazas.py

Los volúmenes salen de Open Buildings 2.5D: las celdas de 2 m se giran al eje del edificio, se agrupan
por altura en una retícula de 6 m y se recortan con la huella de OpenStreetMap.
"""
import json
import math
from collections import defaultdict
import random

import numpy as np
import shapely
from rasterio.features import shapes
from scipy.ndimage import label, map_coordinates
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import polygonize, unary_union
from zona import BLOQUE, ESTE, KX, KY, LAT0, LON0, NORTE, OESTE, OUT, RAW, SUR, reservados

xy = lambda p: ((p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY)
osm = json.loads((RAW / "osm.json").read_text())["elements"]
alturas = np.load(RAW / "alturas.npy", mmap_mode="r")
random.seed(1541)
CELDA = 6


def huella(ident):
    e = next(e for e in osm if e["id"] == ident)
    if e["type"] == "way":
        return Polygon([xy(p) for p in e["geometry"]]).buffer(0)
    fuera, dentro = ([LineString([xy(p) for p in m["geometry"]]) for m in e["members"] if m["role"] == r] for r in ("outer", "inner"))
    g = unary_union(list(polygonize(unary_union(fuera))))
    return g.difference(unary_union(list(polygonize(unary_union(dentro))))) if dentro else g


def eje(g):
    """Rumbo dominante de los lados, para que la retícula siga al edificio."""
    peso = np.zeros(90)
    for r in (p.exterior for p in getattr(g, "geoms", [g])):
        c = np.array(r.coords)
        for a, b in zip(c, c[1:]):
            peso[int(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))) % 90] += math.hypot(*(b - a))
    return int(np.argmax(np.convolve(np.r_[peso[-2:], peso, peso[:2]], np.ones(5), "valid")))


def volumenes(g, niveles):
    giro, c = eje(g), g.centroid
    r = affinity.rotate(g, -giro, origin=c)
    x0, y0, x1, y1 = r.bounds
    nx, ny = math.ceil((x1 - x0) / 2 / 3) * 3 + 3, math.ceil((y1 - y0) / 2 / 3) * 3 + 3
    gx, gy = np.meshgrid(x0 + 1 + 2 * np.arange(nx), y0 + 1 + 2 * np.arange(ny))
    dentro = shapely.contains_xy(r.buffer(-4), gx, gy)  # la orilla del ráster está mezclada con la calle
    a, co, se = math.radians(giro), math.cos(math.radians(giro)), math.sin(math.radians(giro))
    ex, ey = c.x + (gx - c.x) * co - (gy - c.y) * se, c.y + (gx - c.x) * se + (gy - c.y) * co
    z = map_coordinates(np.asarray(alturas, "float32"), [(NORTE - ey) / 2 - 0.5, (ex - OESTE) / 2 - 0.5], order=1) / 100
    z = np.where(dentro, z, np.nan).reshape(ny // 3, 3, nx // 3, 3).transpose(0, 2, 1, 3).reshape(ny // 3, nx // 3, 9)
    with np.errstate(all="ignore"):
        import warnings
        warnings.simplefilter("ignore")
        z = np.nanmedian(z, axis=2)
    hay = np.isfinite(z)
    # Agrupa alturas parecidas (k medias en una dimensión)
    v = z[hay]
    k = np.quantile(v, np.linspace(0.04, 0.97, niveles))
    for _ in range(30):
        q = np.abs(v[:, None] - k).argmin(1)
        k = np.array([v[q == i].mean() if (q == i).any() else k[i] for i in range(niveles)])
    clase = np.full(z.shape, -1)
    clase[hay] = q
    # Las celdas sin dato y las manchas chicas toman la clase de sus vecinas
    for _ in range(60):
        cambia = clase < 0
        for i in range(niveles):
            m, n = label(clase == i)
            t = np.bincount(m.ravel())
            cambia |= (m > 0) & (t[m] < 7)
        if not cambia.any():
            break
        votos = np.stack([sum(np.roll(np.pad(np.where(cambia, -9, clase), 1, constant_values=-9), d, (0, 1))[1:-1, 1:-1] == i for d in ((0, 1), (0, -1), (1, 0), (-1, 0))) for i in range(niveles)])
        nueva = np.where(cambia & (votos.max(0) > 0), votos.argmax(0), np.where(cambia, -1, clase))
        if (nueva == clase).all():
            break
        clase = nueva
    piezas = []
    for i in range(niveles):
        for s, _ in shapes((clase == i).astype("uint8"), mask=clase == i, connectivity=4):
            p = affinity.translate(affinity.scale(shape(s), CELDA, CELDA, origin=(0, 0)), x0, y0).intersection(r)
            for q in getattr(p, "geoms", [p]):
                if q.geom_type == "Polygon" and q.area > 30:
                    q = affinity.rotate(shapely.simplify(q, 0.4), giro, origin=c)
                    piezas.append((max(3.5, float(k[i])), shapely.orient_polygons(q)))
    return piezas


# Cortes entre cuerpos reconocibles. La retícula de alturas por sí sola deja
# escalones de 6 m sobre las fachadas curvas y parte los ventanales.
CUERPOS = {
    "americas": [
        box(3642, -1640, 3810, -1500),   # terraza y extremo de la torre
        box(3470, -1411, 3605, -1320),   # cine
        box(3470, -1620, 3579, -1512),   # esquina curva
        Polygon([(3575, -1390), (3614, -1590), (3670, -1590), (3670, -1390)]),
    ],
    "altozano": [
        box(3117, -3040, 3226, -2950),   # bloque alto al fondo del paseo
        box(2840, -3220, 2950, -3070),   # tienda poniente
        box(3248, -3190, 3390, -3097),   # tienda oriente
        box(3050, -3165, 3170, -3090),
        box(3067, -3090, 3248, -3000),
        box(2945, -3205, 3067, -3020),
    ],
}


def por_cuerpos(nombre, planta, piezas):
    """Conserva el perímetro OSM. Cada cuerpo recibe la mediana de las
    alturas satelitales, ponderadas por área de intersección."""
    if nombre not in CUERPOS:
        return piezas
    salida = []
    resto = planta
    for corte in [*CUERPOS[nombre], planta]:
        zona = resto.intersection(corte)
        resto = resto.difference(corte)
        for p in getattr(zona, "geoms", [zona]):
            if p.geom_type != "Polygon" or p.area < 1:
                continue
            pesos = sorted((h, q.intersection(p).area) for h, q in piezas if q.intersects(p))
            mitad = sum(a for _, a in pesos) / 2
            altura = 10
            for h, area in pesos:
                mitad -= area
                if mitad <= 0:
                    altura = h
                    break
            salida.append((altura, shapely.orient_polygons(shapely.set_precision(p, .1))))
    return salida


SITIOS = {"altozano": (12103587, 7), "americas": (464959490, 6), "plaza-morelia": (464959489, 5), "expo": (17977514, 4)}
sitios = {}
for nombre, (ident, niveles) in SITIOS.items():
    planta = huella(ident)
    piezas = por_cuerpos(nombre, planta, volumenes(planta, niveles))
    # Un lado compartido con un volumen más alto queda oculto: 0 oculto, 1 interior entre azoteas, 2 fachada a la calle
    arbol = shapely.STRtree([p for _, p in piezas])
    todo = unary_union([p.buffer(0.3) for _, p in piezas])
    salida = []
    for h, p in piezas:
        anillos, lados = [], []
        for r in (p.exterior, *p.interiors):
            c = np.array(r.coords)
            anillos.append([round(v, 1) for q in c[:-1] for v in q])
            for a, b in zip(c, c[1:]):
                d = b - a
                m = (a + b) / 2 + np.array([d[1], -d[0]]) / max(np.hypot(*d), 0.01) * 1.2
                vecinos = [piezas[j][0] for j in arbol.query(Point(m), predicate="intersects")]
                lados.append(0 if vecinos and max(vecinos) >= h else 1 if vecinos or todo.contains(Point(m)) else 2)
        salida.append([round(h, 1), anillos, "".join(map(str, lados))])
    sitios[nombre] = salida
    print(nombre, [(round(h, 1), round(p.area)) for h, p in piezas])

# ---------- estacionamientos ----------
lotes = [g for e in json.loads((RAW / "plazas.json").read_text())["elements"] if len(e["geometry"]) > 3 and (g := Polygon([xy(p) for p in e["geometry"]]).buffer(0)).area > 300]
lotes = [p for g in lotes for p in getattr(g, "geoms", [g]) if OESTE < p.centroid.x < ESTE and SUR < p.centroid.y < NORTE]
vias = [(LineString([xy(p) for p in e["geometry"]]), e["tags"]) for e in osm if e["type"] == "way" and e.get("tags", {}).get("highway") and len(e["geometry"]) > 1]
pasillos = [v for v, t in vias if t.get("service") in ("parking_aisle", "driveway") or t["highway"] == "service"]
otras = shapely.STRtree([v for v, _ in vias])
arbol_p = shapely.STRtree(pasillos)

bloques = {}
clave = lambda x, y: f"{int((x - OESTE) // BLOQUE)}_{int((y - SUR) // BLOQUE)}"


def bloque(k):
    if k not in bloques:
        f = OUT / f"bloques/{k}.json"
        bloques[k] = json.loads(f.read_text()) if f.exists() else None
    return bloques[k]


def cerca(g, que):
    """Edificios o árboles de los bloques que toca un lote."""
    x0, y0, x1, y1 = g.bounds
    for i in range(int((x0 - OESTE) // BLOQUE), int((x1 - OESTE) // BLOQUE) + 1):
        for j in range(int((y0 - SUR) // BLOQUE), int((y1 - SUR) // BLOQUE) + 1):
            b = bloque(f"{i}_{j}")
            if not b:
                continue
            ox, oy = OESTE + i * BLOQUE, SUR + j * BLOQUE
            if que == "t":
                t = np.array(b["t"], float).reshape(-1, 3) / 10
                yield from (Point(ox + x, oy + y).buffer(2.3, quad_segs=1) for x, y, _ in t if x0 - 3 < ox + x < x1 + 3 and y0 - 3 < oy + y < y1 + 3)
            else:
                for e in b["e"]:
                    c = np.cumsum(np.array(e[4][0], float).reshape(-1, 2), axis=0) / 10 + [ox, oy]
                    if c[:, 0].max() > x0 and c[:, 0].min() < x1 and c[:, 1].max() > y0 and c[:, 1].min() < y1:
                        yield Polygon(c).buffer(0.6)


grandes = [huella(i).buffer(1) for i, _ in SITIOS.values()] + [Point(4376, -1451).buffer(34)]
# Algunos polígonos de estacionamiento llegan al eje de la calle. Respetar
# el ancho modelado de la vía y su banqueta antes de repartir los cajones.
corredores = []
for capa in ("centro", "avenidas"):
    for calle in json.loads((OUT / f"{capa}.json").read_text())["calles"]:
        medio, aceras, delta = calle[2], calle[6], calle[7]
        eje_vial = LineString(np.cumsum(np.array(delta).reshape(-1, 2), axis=0) / 10)
        corredores.append(eje_vial.buffer(medio + max(aceras), quad_segs=3))
calles = shapely.STRtree(corredores)
autos, asfalto, islas, ESTADIO = [], [], [], (-4319, 1816)
for g in lotes:
    carriles = [c for i in arbol_p.query(g, predicate="intersects") for c in getattr(pasillos[i].intersection(g), "geoms", [pasillos[i].intersection(g)]) if c.geom_type == "LineString" and c.length > 8]
    if sum(c.length for c in carriles) < g.area / 45:
        # Sin pasillos mapeados: filas a lo largo del lado mayor
        giro = eje(g)
        r = affinity.rotate(g, -giro, origin=(0, 0))
        x0, y0, x1, y1 = r.bounds
        largo = x1 - x0 >= y1 - y0
        carriles = []
        for t in np.arange((y0 if largo else x0) + 8.2, (y1 if largo else x1) - 5, 16.4):
            l = LineString([(x0, t), (x1, t)] if largo else [(t, y0), (t, y1)]).intersection(r)
            carriles += [affinity.rotate(c, giro, origin=(0, 0)) for c in getattr(l, "geoms", [l]) if c.length > 8]
    if not carriles:
        continue
    asfalto.append(g)
    bordes = [corredores[i] for i in calles.query(g, predicate="intersects")]
    estorbo = shapely.STRtree([*cerca(g, "e"), *cerca(g, "t"), *bordes, *(b for b in grandes if b.intersects(g))])
    ruta = unary_union([c.buffer(2.6, cap_style="flat") for c in carriles] + [vias[i][0].buffer(2.2) for i in otras.query(g, predicate="intersects")])
    shapely.prepare(ruta)
    dentro = g.buffer(0.2)
    shapely.prepare(dentro)
    puestos, llenos = defaultdict(list), random.uniform(0.45, 0.85)
    if math.dist(g.centroid.coords[0], ESTADIO) < 620:
        llenos *= 0.18  # solo se llena los días de partido
    for c in carriles:
        for i in range(int((c.length - 5) / 2.6)):
            d = 2.5 + (i + 0.5) * 2.6
            a, b = c.interpolate(d - 0.5), c.interpolate(d + 0.5)
            ux, uy = b.x - a.x, b.y - a.y
            for s in (1, -1):
                x, y = (a.x + b.x) / 2 - s * uy * 5.3, (a.y + b.y) / 2 + s * ux * 5.3
                caja = Polygon([(x + ux * p - uy * q, y + uy * p + ux * q) for p, q in ((-1.2, -2.3), (1.2, -2.3), (1.2, 2.3), (-1.2, 2.3))])
                if not dentro.contains(caja) or ruta.intersects(caja) or len(estorbo.query(caja, predicate="intersects")):
                    continue
                # Dos filas pueden cruzarse: se comparan los cajones completos, no solo sus centros
                angosta = caja.buffer(-0.06)
                celda = (int(x // 5.5), int(y // 5.5))
                if any(angosta.intersects(otra) for ix in (-1, 0, 1) for iy in (-1, 0, 1) for otra in puestos[celda[0] + ix, celda[1] + iy]):
                    continue
                puestos[celda].append(caja)
                rumbo = math.atan2(s * ux, -s * uy) + (math.pi if random.random() < 0.25 else 0)
                # Reservar cajones completos para jardineras en las filas de Altozano.
                lleno = random.random() < llenos
                if 2800 < x < 3400 and -3380 < y < -3140 and i % 13 == 5 and s == 1:
                    islas.append([round(x, 1), round(y, 1), round(rumbo, 3)])
                else:
                    autos.append((x, y, rumbo, lleno))
propios = shapely.STRtree(reservados())
autos = [a for a in autos if not propios.query(Point(a[:2]), predicate="within").size]
# Camellones de Plaza Morelia: huecos del lote que no son pasillo ni cajón
topiarios, lote_pm = [], unary_union([g for g in asfalto if 4100 < g.centroid.x < 4460 and -1700 < g.centroid.y < -1400])
ocupa = unary_union([Point(a[0], a[1]).buffer(2.7) for a in autos if 4080 < a[0] < 4480 and -1720 < a[1] < -1380] + [pasillos[i].buffer(2.4) for i in arbol_p.query(lote_pm)] + [b for b in grandes])
hueco_pm = lote_pm.buffer(-1.5).difference(ocupa)
x0, y0, x1, y1 = lote_pm.bounds
for x in np.arange(x0, x1, 3):
    for y in np.arange(y0, y1, 3):
        if hueco_pm.contains(Point(x, y)) and all(math.hypot(x - p[0], y - p[1]) > 11 for p in topiarios):
            topiarios.append([round(float(x), 1), round(float(y), 1), round(math.radians(random.choice([57, -33])), 2)])
print("topiarios", len(topiarios))
print("lotes", len(asfalto), "cajones", len(autos), "autos", sum(a[3] for a in autos))

# Patios entre edificios y frente a las fachadas: jardineras, sombrillas y palmeras fuera de calles y cajones
red_patio, enlaces = [], []
jardines, andadores = dict(topiarios=topiarios, islas=islas), []
rodadas = [(v.buffer(3.5 if t["highway"] in ("footway", "path", "steps", "pedestrian") else 6), t["highway"]) for v, t in vias]
arbol_r = shapely.STRtree([g for g, _ in rodadas])
for nombre in ("altozano", "americas", "plaza-morelia"):
    g = huella(SITIOS[nombre][0])
    cerco = g.buffer(52 if nombre == "altozano" else 16, join_style="mitre").buffer(-42 if nombre == "altozano" else -4, join_style="mitre")
    if nombre == "altozano":
        cerco = cerco.union(g.convex_hull)  # la explanada central se abre hacia el estacionamiento
    libre = cerco.difference(g.buffer(1.5)).difference(unary_union([rodadas[i][0] for i in arbol_r.query(cerco) if rodadas[i][1] not in ("footway", "path", "steps", "pedestrian")] + asfalto)).buffer(-1).buffer(1)
    andadores += [p for p in getattr(libre, "geoms", [libre]) if p.area > 60]
    patio, puntos = libre.buffer(-2.2), []
    x0, y0, x1, y1 = patio.bounds
    paso = 11 if nombre == "altozano" else 8.5
    for x in np.arange(x0, x1, paso):
        for y in np.arange(y0, y1, paso):
            p = Point(x + random.uniform(-1.5, 1.5), y + random.uniform(-1.5, 1.5))
            if patio.contains(p) and random.random() < 0.62:
                puntos.append([round(p.x, 1), round(p.y, 1), random.choice([0, 0, 0, 1, 1, 2])])
    jardines[nombre] = puntos
    print("jardín", nombre, len(puntos), round(libre.area))
    if nombre in CUERPOS:
        # Las parejas de puntos solo se conectan cuando todo el segmento
        # cabe en el patio, fuera de mobiliario, muros, vialidades y cajones.
        obstaculos = [Point(x, y).buffer(2.1) for x, y, _ in puntos]
        obstaculos.extend(corredores[i] for i in calles.query(libre, predicate="intersects"))
        if nombre == "altozano":
            obstaculos.extend(Point(x, y).buffer(2) for x, y in [(3060, -3024), (3218, -3066), (2975, -3122)])
        paso_libre = libre.buffer(-.9).difference(unary_union(obstaculos))
        shapely.prepare(paso_libre)
        ids = {}
        def indice_patio(p):
            if p not in ids:
                ids[p] = len(red_patio) // 2
                red_patio.extend(p)
            return ids[p]

        for x in range(math.floor(x0), math.ceil(x1), 6):
            for y in range(math.floor(y0), math.ceil(y1), 6):
                if not paso_libre.contains(Point(x, y)):
                    continue
                for dx, dy in ((6, 0), (0, 6), (6, 6), (6, -6)):
                    a, b = (x, y), (x + dx, y + dy)
                    if paso_libre.contains(LineString([a, b])):
                        enlaces.extend([indice_patio(a), indice_patio(b)])
        print("recorridos peatonales", nombre, len(ids), "nodos")
avenidas = json.loads((OUT / "avenidas.json").read_text())
avenidas["patios"] = dict(puntos=red_patio, pasos=enlaces)
(OUT / "avenidas.json").write_text(json.dumps(avenidas, separators=(",", ":"), ensure_ascii=False))
(OUT / "sitios.json").write_text(json.dumps(dict(volumenes=sitios, jardines=jardines), separators=(",", ":")))

# x, y en decímetros desde la esquina del bloque; rumbo en 1/255 de vuelta; 0 vacío, 1 a 255 semilla
por = {}
for x, y, r, lleno in autos:
    por.setdefault(clave(x, y), []).append((round((x - OESTE) % BLOQUE * 10), round((y - SUR) % BLOQUE * 10), int(r / math.tau * 256) % 256, random.randint(1, 255) if lleno else 0))
tabla = np.zeros(len(autos), np.dtype([("x", "<u2"), ("y", "<u2"), ("r", "u1"), ("s", "u1")]))
tabla[:] = [c for k in sorted(por) for c in por[k]]
tabla.tofile(OUT / "cajones.bin")
(OUT / "cajones.json").write_text(json.dumps({k: len(por[k]) for k in sorted(por)}, separators=(",", ":")))

# El piso de cada lote se pinta con el bloque. Se puede correr varias veces sin duplicar.
for f in (OUT / "bloques").glob("*.json"):
    bloque(f.stem)
for b in bloques.values():
    if b:
        b["a"] = [a for a in b["a"] if a[0] not in ("asfalto", "andador")]
for tipo, g in [*(("asfalto", g) for g in asfalto), *(("andador", g) for g in andadores)]:
    x0, y0, x1, y1 = g.bounds
    for i in range(int((x0 - OESTE) // BLOQUE), int((x1 - OESTE) // BLOQUE) + 1):
        for j in range(int((y0 - SUR) // BLOQUE), int((y1 - SUR) // BLOQUE) + 1):
            b = bloque(f"{i}_{j}")
            if not b:
                continue
            ox, oy = OESTE + i * BLOQUE, SUR + j * BLOQUE
            r = g.intersection(box(ox - 20, oy - 20, ox + BLOQUE + 20, oy + BLOQUE + 20)).simplify(0.2)
            for p in getattr(r, "geoms", [r]):
                if p.geom_type == "Polygon" and not p.is_empty:
                    anillos = []
                    for borde in (p.exterior, *p.interiors):
                        q = [(round((x - ox) * 10), round((y - oy) * 10)) for x, y in borde.coords[:-1]]
                        anillos.append([*q[0], *(v for a, c in zip(q, q[1:]) for v in (c[0] - a[0], c[1] - a[1]))])
                    b["a"].append([tipo, anillos])
for k, b in bloques.items():
    if b:
        (OUT / f"bloques/{k}.json").write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))
