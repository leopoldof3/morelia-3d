"""Convierte los datos crudos en web/public/data. Coordenadas en decímetros.

uv run --with shapely --with numpy --with scipy --with rasterio --with pillow python pipeline/construir.py
"""
import json
import math
import random
import re
import shutil
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import shapely
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import binary_dilation, gaussian_filter, map_coordinates
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union
from shapely.prepared import prep
import faltantes
import zonas
from trazo import AVENIDAS, SIN, de_avenidas
from zona import BLOQUE, ESTE, KX, KY, LAT0, LON0, NORTE, OESTE, OUT, RAW, SUR, hechos

ROOT = RAW.parents[2]
AREA = box(OESTE, SUR, ESTE, NORTE)
random.seed(1541)  # Año de fundación de la ciudad. Fija el resultado entre corridas.
rng = np.random.default_rng(1541)
HECHOS = hechos()

xy = lambda lon, lat: ((lon - LON0) * KX, (lat - LAT0) * KY)
dm = lambda v: round(v * 10)
numero = lambda v: float(m[0]) if (m := re.match(r"\d+(\.\d+)?", str(v or ""))) else None
celda = lambda x, y: (int((x - OESTE) // BLOQUE), int((y - SUR) // BLOQUE))


def cadena(pts, c):
    """Primer punto relativo al bloque y después diferencias, para que comprima mejor."""
    q = [(dm(p[0] - OESTE - c[0] * BLOQUE), dm(p[1] - SUR - c[1] * BLOQUE)) for p in pts]
    return [*q[0], *(v for a, b in zip(q, q[1:]) for v in (b[0] - a[0], b[1] - a[1]))]


def poligonos(g):
    if g is None or g.is_empty:
        return []
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon"]


def lineas(g):
    return [l for l in getattr(g, "geoms", [g]) if l.geom_type == "LineString" and not l.is_empty]


osm = json.loads((RAW / "osm.json").read_text())["elements"]


def poligono_osm(e):
    if e["type"] == "way":
        ring = [xy(p["lon"], p["lat"]) for p in e.get("geometry", [])]
        return Polygon(ring).buffer(0) if len(ring) > 3 and ring[0] == ring[-1] else None
    partes = {"outer": [], "inner": []}
    for m in e.get("members", []):
        if len(m.get("geometry") or []) > 1:
            partes["inner" if m.get("role") == "inner" else "outer"].append(LineString([xy(p["lon"], p["lat"]) for p in m["geometry"]]))
    fuera = unary_union(list(polygonize(unary_union(partes["outer"])))) if partes["outer"] else None
    if fuera is None or fuera.is_empty:
        return None
    return fuera.difference(unary_union(list(polygonize(partes["inner"])))) if partes["inner"] else fuera


bloques = defaultdict(lambda: dict(e=[], p=[], c=[], a=[], t=[]))

# ---------- edificios ----------
ANCHO = {"motorway": 14, "trunk": 13, "primary": 11.5, "secondary": 10, "tertiary": 8.5, "residential": 7, "unclassified": 7, "living_street": 6,
         "service": 4, "pedestrian": 6, "footway": 2, "path": 1.8, "steps": 2.2, "cycleway": 2, "track": 3, "bridleway": 2}
sin_base = [Polygon(z) for z in HECHOS["quitar_huellas"]]
templos = [box(*z) for z in HECHOS["templos"]]  # muros lisos: el modelo pone puertas y ventanas
sin_partes = [box(*z) for z in HECHOS["quitar_partes"]]
NUCLEO = prep(Polygon([(-950, -520), (-900, 480), (-300, 640), (620, 560), (1000, 180), (900, -380), (300, -640), (-500, -640)]))
geoms, props, mapeado = [], [], []
with open(RAW / "edificios.jsonl") as f:
    for linea in f:
        r = json.loads(linea.lstrip("\x1e"))
        geoms.append(json.dumps(r["geometry"]))
        p = r["properties"]
        props.append((p.get("height"), p.get("num_floors")))
        mapeado.append(any(o["dataset"] == "OpenStreetMap" for o in p["sources"]) or bool(p.get("subtype")))
geoms = shapely.make_valid(shapely.transform(shapely.from_geojson(geoms), lambda c: (c - [LON0, LAT0]) * [KX, KY]))
geoms = shapely.simplify(geoms, 0.35)
partes, origen = shapely.get_parts(geoms, return_index=True)
pt = shapely.get_coordinates(shapely.point_on_surface(partes))
ok = (shapely.get_type_id(partes) == 3) & (shapely.area(partes) >= 9)
ok &= (pt[:, 0] > OESTE) & (pt[:, 0] < ESTE) & (pt[:, 1] > SUR) & (pt[:, 1] < NORTE)
for z in sin_base:
    cerca = np.flatnonzero(ok & shapely.intersects(partes, z))
    ok[cerca] &= shapely.area(shapely.intersection(partes[cerca], z)) < 0.3 * shapely.area(partes[cerca])
partes, origen = partes[ok], origen[ok]
# Una huella automática puede juntar toda la cuadra con el edificio que tiene modelo propio: se queda solo lo de los vecinos
for z in sin_base:
    cerca = np.flatnonzero(shapely.intersects(partes, z))
    for k in cerca[shapely.area(shapely.intersection(partes[cerca], z)) > 60]:
        print("recorta", [round(v) for v in partes[k].bounds], round(partes[k].intersection(z).area), "m2")
        partes[k] = partes[k].difference(z.buffer(0.3))
partes, k = shapely.get_parts(partes, return_index=True)
ok = shapely.area(partes) >= 9
Q, origen = shapely.orient_polygons(partes[ok]), origen[k][ok]
pt = shapely.get_coordinates(shapely.point_on_surface(Q))
DE_HUELLA = len(Q)

raster = np.load(RAW / "alturas.npy")
afin = from_origin(OESTE, NORTE, 2, 2)
vias = [(LineString([xy(p["lon"], p["lat"]) for p in e["geometry"]]), e["tags"]["highway"].replace("_link", "")) for e in osm
        if e["type"] == "way" and e.get("tags", {}).get("highway", "").replace("_link", "") in faltantes.VIA and len(e["geometry"]) > 1 and e["tags"].get("tunnel") != "yes"]
# Donde hay cancha, plaza, parque chico o agua no se inventa nada, ni sobre lo que ya tiene modelo propio
sin_relleno = [g for e in osm if e["type"] != "node" and (e["tags"].get("leisure") in ("pitch", "track", "stadium", "garden") or e["tags"].get("natural") == "water" or e["tags"].get("place") == "square")
               and (g := poligono_osm(e)) is not None and not g.is_empty]
# Techos de gasolinera y estacionamientos: los dibujan avenidas.py y plazas.py
for archivo, margen in (("avenidas", 17), ("plazas", 1)):
    for e in json.loads((RAW / f"{archivo}.json").read_text())["elements"]:
        t = e.get("tags", {})
        if t.get("amenity") == "fuel" or t.get("amenity") == "parking" and t.get("parking") not in ("multi-storey", "underground"):
            g = Point(*xy(e["lon"], e["lat"])) if e["type"] == "node" else poligono_osm(e)
            if g is not None and not g.is_empty and (margen == 1) == (t["amenity"] == "parking"):
                sin_relleno.append(g.buffer(margen) if e["type"] == "node" or margen == 1 else g)
INDUSTRIA = prep(unary_union([g for e in osm if e["type"] != "node" and e["tags"].get("landuse") == "industrial" and (g := poligono_osm(e)) is not None]))
propios = sin_base + templos + [Polygon(z) for z in HECHOS["recortes"]] + [box(*z) for z in HECHOS["sin_relleno"]]
nuevos, cuenta = faltantes.busca(Q, raster, np.load(RAW / "imagen.npz")["ndvi"], afin, vias, propios + sin_relleno, NUCLEO.contains, INDUSTRIA.contains)
print("sin huella", cuenta, "hectáreas", round(sum(g.area for g in nuevos) / 1e4), flush=True)
Q, origen = np.concatenate([Q, np.array(nuevos, dtype=object)]), np.concatenate([origen, np.full(len(nuevos), -1)])
# Las huellas automáticas juntan casas pegadas: se parten en lotes, salvo lo dibujado a mano en OSM y lo que tiene uso de edificio grande
usos = json.loads((RAW / "usos.json").read_text())["elements"]
GRANDES = prep(unary_union([g for e in usos if e["type"] != "node" and not {"place"} & e["tags"].keys() and e["tags"].get("landuse") not in ("residential", "farmland", "construction")
                            and (g := poligono_osm(e)) is not None and g.area < 2e6]))
mapeado = np.array([k >= 0 and mapeado[k] for k in origen])
entera = mapeado | np.array([NUCLEO.contains(g.centroid) or GRANDES.contains(g.centroid) for g in Q])
Q, origen, NAVES = faltantes.parte(Q, origen, entera, raster, afin, vias, zonas.zona)
pt = shapely.get_coordinates(shapely.point_on_surface(Q))
print("lotes al partir manzanas", len(Q) - len(entera), "naves", len(NAVES), flush=True)
N, area = len(Q), shapely.area(Q)
print("edificios", N, flush=True)

# Alturas de Open Buildings 2.5D: percentil 75 de las celdas de 2 m dentro de cada huella
etiqueta = rasterize(zip(Q, range(1, N + 1)), raster.shape, transform=afin, dtype="int32", fill=0)
sel = (etiqueta > 0) & (raster > 150)
lab, val = etiqueta[sel], raster[sel]
orden = np.lexsort((val, lab))
lab, val = lab[orden], val[orden]
n_px = np.bincount(lab, minlength=N + 1)[1:]
ini = np.concatenate([[0], np.cumsum(n_px)[:-1]])
sat = np.where(n_px > 0, val[np.minimum(ini + (n_px * 0.75).astype(int), len(val) - 1)] / 100, 0)
del sel, orden

nucleo = np.array([NUCLEO.contains(Point(*p)) for p in pt]) | np.array([any(z.intersects(q) for z in templos) if abs(p[0]) < 1700 and abs(p[1]) < 600 else False for p, q in zip(pt, Q)])
nave = np.zeros(N, bool)
nave[NAVES] = True
nave &= ~nucleo
zona = np.array([zonas.zona(*p) for p in pt])
# La altura del satélite de una torre se derrama sobre las casas vecinas: donde las fotos lo muestran se pone tope
for x0, y0, x1, y1, tope in HECHOS.get("alto_maximo", []):
    ahi = (pt[:, 0] > x0) & (pt[:, 0] < x1) & (pt[:, 1] > y0) & (pt[:, 1] < y1)
    sat[ahi] = np.minimum(sat[ahi], tope)
piso = np.where(nucleo, 4.6, 3.0)
alto, fuente = np.zeros(N), Counter()
comparar = []
for i in range(N):
    h, niveles = props[origen[i]] if origen[i] >= 0 else (None, None)
    if h or niveles:
        alto[i] = h or niveles * piso[i] + 0.6
        fuente["osm"] += 1
        if sat[i]:
            comparar.append((alto[i], sat[i]))
    elif sat[i]:
        # El satélite empareja vecinas y se queda corto en las torres, no en las naves extensas. Las casas se llevan a niveles completos
        h = sat[i] * (1.25 if sat[i] > 12 and 200 < area[i] < 4000 and not nucleo[i] else 1)
        if not nucleo[i] and not nave[i] and h > 2.6 and area[i] > 30:
            h = max(1, round((h - 0.4) / 2.95)) * 2.95 + 0.35 + random.random() * 0.75
        alto[i] = max(h, 2.8 if area[i] > 25 else 2.3)
        fuente["satelite"] += 1
    else:
        alto[i] = (1 if area[i] < 60 or random.random() < 0.6 else 2) * piso[i] + 0.4
        fuente["estimada"] += 1
c = np.array(comparar)
print("alturas", dict(fuente), "contra OSM: error absoluto mediano", round(float(np.median(abs(c[:, 0] - c[:, 1]))), 2), "sesgo", round(float(np.median(c[:, 1] - c[:, 0])), 2), len(c), flush=True)

semilla = rng.integers(0, 256, N)  # la comparten la versión cercana y la lejana para que no cambien de color
for i in range(N):
    if fijas := zonas.fijas(*pt[i]):
        zona[i], semilla[i] = zonas.MEDIA, fijas[semilla[i] % len(fijas)]
tipo = np.where(nucleo, 1, np.where(nave, 2, zona))
# ---------- relieve: hace falta para saber qué vecino queda más alto ----------
# Terreno LiDAR de INEGI, sin casas ni árboles. Un suavizado mayor aplana las calles empinadas del Punhuato y de Santa María.
D = np.load(RAW / "dem_lidar.npz")
cota_suelo = gaussian_filter(D["z"], 0.6)[::-2, ::2]
fy, cx = np.mgrid[:cota_suelo.shape[0], :cota_suelo.shape[1]]
for x0, y0, r in HECHOS["nivelar"]:  # estadios sobre terreno plano, con transición de 100 m
    lejania = np.hypot(cx * 50 + float(D["west"]) - x0, fy * 50 + float(D["south"]) - y0)
    peso_n = np.clip((r + 100 - lejania) / 100, 0, 1)
    cota_suelo = cota_suelo * (1 - peso_n) + np.median(cota_suelo[lejania < r]) * peso_n
# Los centros comerciales se asientan en terrazas: se nivelan y se ligan a las laderas.
x_m, y_m = cx * 50 + float(D["west"]), fy * 50 + float(D["south"])
for x0, y0, x1, y1 in [(2850, -3200, 3350, -2950), (3500, -1600, 3800, -1350)]:
    d = np.hypot(np.maximum(0, np.maximum(x0 - x_m, x_m - x1)), np.maximum(0, np.maximum(y0 - y_m, y_m - y1)))
    peso = np.clip(1 - d / 155, 0, 1)
    cota_suelo += (np.median(cota_suelo[d == 0]) - cota_suelo) * peso ** 2 * (3 - 2 * peso)

# Fachadas: un lado lleva ventanas si a 1.6 m no hay otro edificio
coords, dueno_anillo = [], []
anillos, anillo_de = shapely.get_rings(Q, return_index=True)
co, idx = shapely.get_coordinates(anillos, return_index=True)
sig = np.arange(len(co)) + 1
ultimo = np.r_[idx[1:] != idx[:-1], True]
validos = ~ultimo
a, b = co[validos], co[sig[validos]]
d = b - a
largo = np.hypot(d[:, 0], d[:, 1])
u = d / np.maximum(largo, 0.01)[:, None]
sonda = shapely.points((a + b) / 2 + np.c_[u[:, 1], -u[:, 0]] * 1.6)
arbol = shapely.STRtree(Q)
hit_p, hit_q = arbol.query(sonda, predicate="intersects")
de = anillo_de[idx[validos]]
tapada = np.zeros(len(sonda), bool)
tapada[hit_p[hit_q != de[hit_p]]] = True
for z in templos:
    tapada |= shapely.contains(z, sonda) | (shapely.contains(z, shapely.points(a)) & shapely.contains(z, shapely.points(b)))
marca = np.where(tapada | (largo < 2.6), "0", "1")
# x: el vecino, más alto, tapa todo el lado y no hace falta dibujarlo
cota = alto + map_coordinates(cota_suelo, [(pt[:, 1] - float(D["south"])) / 50, (pt[:, 0] - float(D["west"])) / 50], order=1, mode="nearest")
cubre = np.ones(len(a), bool)
candidatos = np.flatnonzero(tapada)
for t in (0.06, 0.5, 0.94):
    p = shapely.points((a + (b - a) * t)[candidatos] + (np.c_[u[:, 1], -u[:, 0]] * 0.7)[candidatos])
    hp, hq = arbol.query(p, predicate="intersects")
    si = (hq != de[candidatos[hp]]) & (cota[hq] > cota[de[candidatos[hp]]] + 0.12)
    v = np.zeros(len(a), bool)
    v[candidatos[hp[si]]] = True
    cubre &= v
marca[cubre] = "x"
print("lados tapados", int(cubre.sum()), "de", len(a), flush=True)
# Marca 2: el frente da hacia una de las avenidas, no a un patio o a una calle posterior.
ejes = shapely.STRtree([LineString([xy(p["lon"], p["lat"]) for p in e["geometry"]])
                         for e in osm if e["type"] == "way" and "highway" in e["tags"] and
                         AVENIDAS.search(e["tags"].get("name", "")) and not SIN.search(e["tags"]["name"])])
frentes = np.flatnonzero((marca == "1") & (largo > 5) & ~nucleo[de] & (idx[validos] == np.flatnonzero(np.r_[True, np.diff(anillo_de) != 0])[de]))
origen = (a[frentes] + b[frentes]) / 2
normal = np.c_[u[frentes, 1], -u[frentes, 0]]
rayos = shapely.linestrings(np.stack([origen, origen + normal * 32], axis=1))
i, j = ejes.query(rayos, predicate="intersects")
# La fachada debe estar casi paralela a la calzada y tener línea de vista hacia ella.
for k, j in zip(i, j):
    l = ejes.geometries[j]
    p = Point(origen[k])
    q = l.interpolate(l.project(p))
    if q.distance(p) < 3 or np.dot(normal[k], np.array(q.coords[0]) - origen[k]) < .8 * q.distance(p):
        continue
    if not arbol.query(LineString([origen[k] + normal[k] * .25, q]), predicate="intersects").size:
        marca[frentes[k]] = "2"
print("frentes de avenida", (marca == "2").sum(), flush=True)
# Bardas y portones: la casa remetida de una calle local se cierra al paño de la banqueta
CALLES_CASA = ("residential", "unclassified", "living_street", "tertiary")
locales = [(l, ANCHO[t]) for l, t in vias if t in CALLES_CASA]
ejes_l, medio_l = np.array([l for l, _ in locales], dtype=object), np.array([w / 2 for _, w in locales])
sola = np.flatnonzero((marca == "1") & (largo > 4) & (largo < 18) & np.isin(tipo[de], (0, 3, 4)))
medio, nor = (a[sola] + b[sola]) / 2, np.c_[u[sola, 1], -u[sola, 0]]
arbol_l = shapely.STRtree(ejes_l)
ri, ci = arbol_l.query(shapely.linestrings(np.stack([medio, medio + nor * 16], axis=1)), predicate="intersects")
cruce = shapely.intersection(shapely.linestrings(np.stack([medio[ri], medio[ri] + nor[ri] * 16], axis=1)), ejes_l[ci])
hueco = shapely.distance(shapely.points(medio[ri]), cruce) - medio_l[ci] - 1.6
queda = np.full(len(sola), np.inf)
np.minimum.at(queda, ri, hueco)
ok = np.flatnonzero((queda > 1.4) & (queda < 9))
patio_f = shapely.polygons(np.stack([a[sola[ok]] + nor[ok] * 0.3, a[sola[ok]] + nor[ok] * queda[ok, None], b[sola[ok]] + nor[ok] * queda[ok, None], b[sola[ok]] + nor[ok] * 0.3, a[sola[ok]] + nor[ok] * 0.3], axis=1))
estorbo = np.zeros(len(ok), bool)
estorbo[arbol.query(shapely.buffer(patio_f, -0.4), predicate="intersects")[0]] = True
estorbo[shapely.STRtree(patio_f).query(shapely.union_all([l.buffer(w + 1.2) for l, w in zip(ejes_l, medio_l)], grid_size=0.1), predicate="intersects")] = True
estorbo |= np.array([GRANDES.intersects(g) for g in patio_f])
por_casa, bardas = {}, 0
for j, g in zip(ok[~estorbo], patio_f[~estorbo]):
    d0 = de[sola[j]]
    if d0 not in por_casa or queda[j] < queda[por_casa[d0]]:
        por_casa[d0] = j
for d0, j in por_casa.items():
    k = celda(*pt[d0])
    p, q = a[sola[j]] + nor[j] * queda[j], b[sola[j]] + nor[j] * queda[j]
    bloques[k].setdefault("b", []).append([dm(v - o) for v, o in zip((*p, *q), (OESTE + k[0] * BLOQUE, SUR + k[1] * BLOQUE) * 2)] + [dm(queda[j]), int(zona[d0]), int(semilla[d0])])
    bardas += 1
print("bardas", bardas, flush=True)
corte_co = np.r_[0, np.flatnonzero(ultimo) + 1]
marcas_por = np.split(marca, np.flatnonzero(np.diff(de)) + 1)
anillos_por = np.split(np.arange(len(anillos)), np.flatnonzero(np.diff(anillo_de)) + 1)
for i in range(N):
    k = celda(*pt[i])
    rs = [cadena(co[corte_co[r]:corte_co[r + 1] - 1], k) for r in anillos_por[i]]
    bloques[k]["e"].append([dm(alto[i]), int(tipo[i]), int(semilla[i]), "".join(marcas_por[i]), rs])
print("fachadas", int((marca != "0").sum()), flush=True)

# Versión lejana: una caja orientada por edificio, 12 bytes
sobre = shapely.oriented_envelope(Q)
sc = shapely.get_coordinates(sobre).reshape(-1, 5, 2)
e1, e2 = sc[:, 1] - sc[:, 0], sc[:, 2] - sc[:, 1]
w, h = np.hypot(*e1.T), np.hypot(*e2.T)
f = np.sqrt(area / np.maximum(w * h, 1))
centro = shapely.get_coordinates(shapely.centroid(Q))
ci, cj = ((centro[:, 0] - OESTE) // BLOQUE).astype(int), ((centro[:, 1] - SUR) // BLOQUE).astype(int)
ci, cj = ((pt - [OESTE, SUR]) // BLOQUE).astype(int).T
clave = ci * 1000 + cj + 100
usa = np.flatnonzero((area > 22) & np.isfinite(w * h * f))
usa = usa[np.lexsort((-area[usa], clave[usa]))]
caja = np.zeros(len(usa), np.dtype([("x", "<u2"), ("y", "<u2"), ("w", "<u2"), ("d", "<u2"), ("h", "u1"), ("a", "u1"), ("t", "u1"), ("s", "u1")]))
caja["x"], caja["y"] = ((centro[usa] - [OESTE, SUR]) * 2).round().clip(0, 65535).T
caja["w"], caja["d"] = (w * f * 10)[usa].clip(0, 65535), (h * f * 10)[usa].clip(0, 65535)
caja["h"] = (alto[usa] * 2).clip(4, 255)
caja["a"] = (np.arctan2(e1[usa, 1], e1[usa, 0]) % math.pi / math.pi * 256).astype(int) % 256
caja["t"], caja["s"] = tipo[usa], semilla[usa]
claves, cuantos = np.unique(clave[usa], return_counts=True)
lejos_idx = {f"{k // 1000}_{k % 1000 - 100}": int(v) for k, v in zip(claves, cuantos)}

# ---------- partes con forma propia mapeadas en OSM ----------
for e in osm:
    t = e.get("tags", {})
    if "building:part" not in t:
        continue
    for q in poligonos(poligono_osm(e)):
        cp = q.centroid
        if any(z.contains(cp) for z in sin_partes) or not AREA.contains(cp):
            continue
        k, q = celda(cp.x, cp.y), shapely.orient_polygons(q.simplify(0.05))
        hh = numero(t.get("height")) or (numero(t.get("building:levels")) or 1) * 4.6
        bloques[k]["p"].append([dm(hh), dm(numero(t.get("min_height")) or 0), dm(numero(t.get("roof:height")) or 0),
                                t.get("roof:shape", "flat"), t.get("roof:colour", ""), cadena(list(q.exterior.coords)[:-1], k)])


def reparte(g, margen=20):
    """Bloques que toca una geometría y el recorte correspondiente."""
    x0, y0, x1, y1 = g.bounds
    for i in range(max(0, celda(x0 - margen, 0)[0]), min(21, celda(x1 + margen, 0)[0]) + 1):
        for j in range(max(0, celda(0, y0 - margen)[1]), min(16, celda(0, y1 + margen)[1]) + 1):
            bx, by = OESTE + i * BLOQUE, SUR + j * BLOQUE
            r = shapely.clip_by_rect(g, bx - margen, by - margen, bx + BLOQUE + margen, by + BLOQUE + margen)
            if not r.is_empty:
                yield (i, j), r


# ---------- calles, agua y áreas ----------
AGUA = {"river": 14, "canal": 6, "stream": 3}
mascara_calles, dibujo, alumbrado, areas, nombres = [], [], [], [], defaultdict(list)
avenida = de_avenidas(osm, lambda p: xy(p["lon"], p["lat"]), box(-1250, -750, 1700, 750))  # las dibuja avenidas.py
for e in osm:
    t = e.get("tags", {})
    if e["type"] == "way" and (t.get("highway") or t.get("waterway") or t.get("railway")):
        via = (t.get("highway") or "").replace("_link", "")
        pts = [xy(p["lon"], p["lat"]) for p in e["geometry"]]
        if len(pts) < 2:
            continue
        if t.get("area") == "yes" and len(pts) > 3:
            areas.append(("plaza", Polygon(pts).buffer(0)))
            continue
        clase, ancho = (0, ANCHO[via]) if via in ANCHO else (2, AGUA[t["waterway"]]) if t.get("waterway") in AGUA else (3, 3) if t.get("railway") else (None, 0)
        if clase is None or t.get("tunnel") in ("yes", "culvert"):
            continue
        if via in ("pedestrian", "footway", "path", "steps", "cycleway", "bridleway"):
            clase = 1
        elif via == "track":
            clase = 4
        l = LineString(pts).simplify(0.3)
        for k, r in reparte(l) if e["id"] not in avenida else ():
            bloques[k]["c"] += [[clase, dm(ancho), cadena(s.coords, k)] for s in lineas(r)]
        mascara_calles.append((l.buffer(ancho / 2 + 1.2, quad_segs=1), 1))
        if clase == 0 and ancho >= 6:
            alumbrado.append((l, 90 if ancho < 8.5 else 255))
        if clase == 0 and ancho >= 8.5:
            dibujo.append((l.buffer(max(ancho / 2, 4), quad_segs=1), 1))
        if via in ANCHO and clase < 2 and t.get("name"):
            nombres[t["name"].strip()].append(l)
        continue
    ocio, uso, nat = t.get("leisure"), t.get("landuse"), t.get("natural")
    clase = ("agua" if nat == "water" else "bosque" if t.get("boundary") == "protected_area" else "parque" if ocio in ("park", "garden", "golf_course") or uso in ("grass", "recreation_ground", "cemetery")
             else "cancha" if ocio in ("pitch", "track") else "plaza" if t.get("place") == "square" else "bosque" if nat in ("wood", "scrub") or uso == "forest" else None)
    if clase and e["type"] != "node":
        g = poligono_osm(e)
        if g is not None and g.intersects(AREA):
            areas.append((clase, g))
for clase, g in sorted(areas, key=lambda v: (v[0] == "agua", -v[1].area)):
    for k, r in reparte(g):
        for q in poligonos(r):
            if q.area > 4:
                bloques[k]["a"].append([clase, [cadena(r2.coords[:-1], k) for r2 in (q.exterior, *q.interiors)]])
print("calles y areas", len(mascara_calles), len(areas), flush=True)

# ---------- árboles ----------
img = np.load(RAW / "imagen.npz")
ocupado = binary_dilation(etiqueta > 0, iterations=1)
ocupado |= rasterize(mascara_calles, raster.shape, transform=afin, dtype="uint8").astype(bool)
ocupado |= rasterize([(Point(*p).buffer(r), 1) for *p, r in HECHOS["sin_arboles"]] + [(z.buffer(3), 1) for z in sin_base], raster.shape, transform=afin, dtype="uint8").astype(bool)
ocupado |= rasterize([(g, 1) for c0, g in areas if c0 in ("agua", "cancha")], raster.shape, transform=afin, dtype="uint8").astype(bool)
vistos, total = set(), Counter()


def planta(x, y, size, origen_arbol, forzar=False):
    if not (OESTE < x < ESTE and SUR < y < NORTE):
        return
    lugar = (round(x / 4), round(y / 4))
    if lugar in vistos or (not forzar and ocupado[int((NORTE - y) / 2), int((x - OESTE) / 2)]):
        return
    vistos.add(lugar)
    k = celda(x, y)
    bloques[k]["t"] += [dm(x - OESTE - k[0] * BLOQUE), dm(y - SUR - k[1] * BLOQUE), dm(size)]
    total[origen_arbol] += 1


for e in osm:
    if e["type"] == "node" and e.get("tags", {}).get("natural") == "tree":
        planta(*xy(e["lon"], e["lat"]), numero(e["tags"].get("height")) or random.uniform(6, 10), "mapeados", True)
for clase, g in areas:
    if clase != "parque" or g.area < 120 or abs(g.centroid.x) > 1700 or abs(g.centroid.y) > 1100:
        continue
    zona, (x0, y0, x1, y1), paso = prep(g.buffer(-1.5)), g.bounds, 10 if g.area > 20000 else 8
    for ix in range(int((x1 - x0) / paso) + 1):
        for iy in range(int((y1 - y0) / paso) + 1):
            x, y = x0 + (ix + random.random()) * paso, y0 + (iy + random.random()) * paso
            if zona.contains(Point(x, y)):
                planta(x, y, random.uniform(7, 14) if g.area > 20000 else random.uniform(5, 9), "parques")
# Vegetación verde en plena sequía (marzo): árboles o riego. El tope por bloque cuida la memoria.
nd = img["ndvi"]
fil, col = np.nonzero(nd > 0.36)
mezcla = rng.permutation(len(fil))
paso = (ESTE - OESTE) / nd.shape[1]
tope = Counter()
for m in mezcla:
    v = nd[fil[m], col[m]]
    x, y = OESTE + (col[m] + random.random()) * paso, NORTE - (fil[m] + random.random()) * paso
    k = celda(min(x, ESTE - 1), max(y, SUR + 1))
    if tope[k] < 1500 and random.random() < 0.25 + (v - 0.36) * 2.4:
        tope[k] += 1
        planta(x, y, random.uniform(4.5, 7) + v * 6, "satelite")
# El monte del Punhuato es matorral que en marzo está seco: su umbral es más bajo y sus árboles, más chicos.
monte = shapely.union_all([poligono_osm(e) for e in osm if e["type"] != "node" and e.get("tags", {}).get("boundary") == "protected_area"])
x0, y0, x1, y1 = (int(v // paso * paso) for v in monte.bounds)
for bx in np.arange(x0, x1, paso):
    for by in np.arange(y0, y1, paso):
        x, y = bx + random.random() * paso, by + random.random() * paso
        if not (OESTE < x < ESTE and SUR < y < NORTE):
            continue
        v = nd[int((NORTE - y) / paso), int((x - OESTE) / paso)]
        if 0.19 < v <= 0.36 and random.random() < (v - 0.15) * 3 and monte.contains(Point(x, y)):
            planta(x, y, random.uniform(2.6, 4.6) + v * 4, "monte")
print("arboles", dict(total), flush=True)

# ---------- relieve ----------
# GLO-30 mide superficie: un percentil bajo descarta azoteas y copas, el filtro suaviza el resto.
L = np.load(RAW / "dem_lejos.npz")
base = float(cota_suelo[round(-float(D["south"]) / 50), round(-float(D["west"]) / 50)])


def malla(a, west, south, step):
    v = np.round((a - base) * 10).astype(int)
    return dict(cols=a.shape[1], rows=a.shape[0], west=west, south=south, step=step,
                z=np.diff(v, axis=1, prepend=0).ravel().tolist())  # cada fila en diferencias


# ---------- textura de toda la ciudad ----------
rgb = img["rgb"].astype("float32") / 255
rgb = np.clip(rgb * 1.25, 0, 1) ** 0.78
gris = rgb.mean(-1, keepdims=True)
rgb = np.clip((gris + (rgb - gris) * 0.9) * [1.04, 1.0, 0.93], 0, 1)
via = rasterize(dibujo, rgb.shape[:2], transform=from_origin(OESTE, NORTE, 5, 5), dtype="uint8")[..., None] * 0.55
rgb = rgb * (1 - via) + np.array([0.62, 0.59, 0.57]) * via
# Sombra difusa y vegetación en las vistas aéreas, incluso más allá
# del radio de los árboles y las sombras dinámicas.
masa = np.array(Image.fromarray((etiqueta > 0).astype("uint8") * 255).resize((rgb.shape[1], rgb.shape[0]), Image.BOX), dtype="float32") / 255
rgb *= (1 - .28 * gaussian_filter(masa, 1.2))[..., None]
dosel = np.clip((img["ndvi"].astype("float32") - .27) * 2.8, 0, 1)
dosel = np.array(Image.fromarray(dosel).resize((rgb.shape[1], rgb.shape[0]), Image.BILINEAR))
dosel = (dosel * (1 - via[..., 0]) * .58)[..., None]
rgb = rgb * (1 - dosel) + np.array([.22, .315, .185]) * dosel
foto = Image.fromarray((rgb * 255).astype("uint8"))

# Alumbrado nocturno: calles, con más luz en las avenidas
luz = rasterize(sorted(alumbrado, key=lambda a: a[1]), rgb.shape[:2], transform=from_origin(OESTE, NORTE, 5, 5), dtype="uint8", all_touched=True).astype("float32")
luz = np.clip(luz * 0.55 + gaussian_filter(luz, 2) * 0.7 + gaussian_filter(luz, 9) * 0.6, 0, 255).astype("uint8")

# ---------- buscador ----------
indice = []
for nombre, ls in nombres.items():
    grupos = defaultdict(list)
    for l in ls:
        grupos[round(l.centroid.x / 2500), round(l.centroid.y / 2500)].append(l)
    for g in grupos.values():
        p = max(g, key=lambda l: l.length).interpolate(0.5, normalized=True)
        if AREA.contains(p):
            indice.append([nombre, round(p.x), round(p.y), 0])
for e in osm:
    t = e.get("tags", {})
    if t.get("name") and not any(k in t for k in ("highway", "waterway", "railway")):
        g = Point(*xy(e["lon"], e["lat"])) if e["type"] == "node" else poligono_osm(e)
        if g is not None and not g.is_empty and AREA.contains(g.centroid):
            indice.append([t["name"].strip(), round(g.centroid.x), round(g.centroid.y), 1])
indice = sorted({(n, x // 200, y // 200): [n, x, y, k] for n, x, y, k in indice}.values())

# ---------- salida ----------
shutil.rmtree(OUT, ignore_errors=True)
(OUT / "bloques").mkdir(parents=True)
vuelca = lambda nombre, dato: (OUT / nombre).write_text(json.dumps(dato, separators=(",", ":"), ensure_ascii=False))
for (i, j), b in bloques.items():
    if firme := zonas.firme(OESTE + (i + 0.5) * BLOQUE, SUR + (j + 0.5) * BLOQUE):
        b["f"] = firme
    vuelca(f"bloques/{i}_{j}.json", b)
caja.tofile(OUT / "lejos.bin")
with ThreadPoolExecutor(3) as hilos:
    list(hilos.map(lambda v: v[0].resize(v[1], Image.LANCZOS).save(OUT / v[2], quality=v[3], method=6),
                   [(foto, (4096, 3165), "suelo.webp", 74), (foto, (2048, 1583), "suelo-chico.webp", 74), (Image.fromarray(luz), (2048, 1583), "luces.webp", 60)]))
vuelca("relieve.json", dict(base=round(base, 1), cerca=malla(cota_suelo, float(D["west"]), float(D["south"]), 50), lejos=malla(L["z"][::-1], -30000, -30000, 500)))
vuelca("buscar.json", indice)
vuelca("indice.json", dict(bloques=sorted(f"{i}_{j}" for i, j in bloques), casas={f"{i}_{j}": len(b["e"]) for (i, j), b in sorted(bloques.items())}, lejos=lejos_idx))
cifras = dict(edificios=N, sin_huella=len(nuevos), alturas=dict(fuente), arboles=dict(total), calles_con_nombre=len(nombres), busquedas=len(indice), bloques=len(bloques), altitud_base=round(base, 1),
              imagenes=[str(v) for v in img["fechas"]])
vuelca("cifras.json", cifras)
peso = sorted(((p.stat().st_size, p.name) for p in OUT.rglob("*") if p.is_file()), reverse=True)
print(cifras, "MB", round(sum(p[0] for p in peso) / 1e6, 1), peso[:8])
