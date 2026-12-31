"""Recorridos guiados sobre calles reales: camino más corto entre paradas en la red de OSM.

uv run --with numpy --with 'shapely>=2.1' python pipeline/recorridos.py
"""
import heapq
import json
import math
from collections import defaultdict

from shapely.geometry import LineString
from zona import KX, KY, LAT0, LON0, OUT, RAW

SALIDA = OUT / "recorridos.json"
CALLE = {"motorway": 1, "trunk": 1, "primary": 1, "secondary": 1.05, "tertiary": 1.15, "unclassified": 1.4, "residential": 1.5, "living_street": 1.6}
PIE = {"pedestrian": 1, "footway": 1, "path": 1.2, "living_street": 1, "residential": 1, "unclassified": 1, "tertiary": 1, "secondary": 1.05, "primary": 1.05, "trunk": 1.3}

# Cada parada: punto por donde pasa la ruta y, si es un lugar del mapa, su id. Sin id solo guía el camino.
RUTAS = [
    dict(id="centro", nombre="Centro histórico", dato="Templos, plazas y palacios de cantera.", modo="pie", vista=[120, 62, 24], paradas=[
        ("catedral", 0, 48), ("gobierno", 75, 52), ("san-jose", 345, 329), ("monjas", 425, 50), ("san-francisco", 345, -65), ("san-agustin", -140, -178),
        ("plaza", -140, 45), ("san-nicolas", -262, 52), ("clavijero", -345, 130), ("rosas", -284, 258)]),
    dict(id="acueducto", nombre="Acueducto y Calzada de San Diego", dato="De Las Monjas a la caja de agua, bajo los arcos.", modo="pie", vista=[130, 64, 28], paradas=[
        ("monjas", 425, 50), ("tarascas", 1015, 45), ("calzada", 1165, -8), ("santuario", 1500, -160), ("morelos", 1459, -300), ("bosque", 1480, -400), ("cuartel", 2250, -520), ("constructores", 2460, -600)]),
    dict(id="bulevares", nombre="Bulevares del sur", dato="Ventura Puente, García de León y Enrique Ramírez.", modo="auto", vista=[190, 62, 55], paradas=[
        ("bosque", 1320, -640), ("ventura-puente", 1318, -1356), ("camelinas", 2050, -2268), ("garcia-de-leon", 2978, -1550), ("enrique-ramirez", 3445, -1200), ("americas", 3560, -1420), ("plaza-morelia", 4260, -1560)]),
    dict(id="altozano", nombre="De la Catedral a Altozano", dato="La subida del centro a la loma, con la ciudad al fondo.", modo="auto", vista=[210, 62, 70], paradas=[
        ("catedral", 0, 50), ("tarascas", 1015, 45), ("ventura-puente", 1318, -1356), ("planetario", 1060, -1960), ("altozano", 3140, -3060)]),
    dict(id="periferico", nombre="Periférico completo", dato="La vuelta entera al Paseo de la República.", modo="auto", vista=[430, 58, 230], anillo=True, paradas=[
        ("salida-charo", 2745, 895), ("plaza-morelia", 4180, -1660), ("camelinas", 2050, -2268), ("libramiento", -2845, -2830), ("estadio", -4080, 1500), ("terminal", -3560, 2040)]),
]


def lee():
    vistos = {}
    for archivo in ("osm", "centro"):
        for e in json.loads((RAW / f"{archivo}.json").read_text())["elements"]:
            if e["type"] == "way" and "highway" in e.get("tags", {}) and "geometry" in e:
                vistos[e["id"]] = e
    return list(vistos.values())


def red(vias, pesos, sentido, preferida=lambda nombre: False):
    g, pos, propios = defaultdict(list), {}, set()
    for e in vias:
        t = e["tags"]
        via = t["highway"].replace("_link", "")
        if via not in pesos or t.get("access") in ("private", "no"):
            continue
        # Sin id de nodo basta la coordenada: OSM la repite exacta en los cruces
        ps = [(round(p["lon"], 7), round(p["lat"], 7)) for p in e["geometry"] if p]
        xy = [((x - LON0) * KX, (y - LAT0) * KY) for x, y in ps]
        ida = t.get("oneway") in ("yes", "1", "true") or t.get("junction") in ("roundabout", "circular") or via == "motorway"
        if preferida(t.get("name", "")):
            propios.update(ps)
        for a, b, p, q in zip(ps, ps[1:], xy, xy[1:]):
            pos[a], pos[b] = p, q
            d = math.dist(p, q)
            peso = d * pesos[via] * (1.15 if t["highway"].endswith("_link") else 1) * (0.25 if preferida(t.get("name", "")) else 1)
            if t.get("oneway") != "-1" or not sentido:
                g[a].append((b, peso))
            if not (sentido and ida):
                g[b].append((a, peso))
    return g, pos, propios


def caminos(g, a, metas):
    """Costo y ruta desde `a` hasta cada meta alcanzable."""
    mejor, de, cola, faltan = {a: 0}, {}, [(0, a)], set(metas)
    while cola and faltan:
        c, n = heapq.heappop(cola)
        if c > mejor[n]:
            continue
        faltan.discard(n)
        for m, d in g[n]:
            if c + d < mejor.get(m, 1e18):
                mejor[m], de[m] = c + d, n
                heapq.heappush(cola, (c + d, m))
    salida = {}
    for m in metas:
        if m in mejor:
            ruta = [m]
            while ruta[-1] in de:
                ruta.append(de[ruta[-1]])
            salida[m] = (mejor[m], ruta[::-1])
    return salida


vias, salida = lee(), []
for r in RUTAS:
    pie = r["modo"] == "pie"
    anillo = (lambda nombre: nombre.startswith(("Periférico", "Circuito Periférico")) or "Camelinas" in nombre) if r.get("anillo") else (lambda nombre: False)
    g, pos, propios = red(vias, PIE if pie else CALLE, not pie, anillo)
    # Solo sirven nodos desde los que se puede seguir y a los que se puede llegar
    llegan = {m for l in g.values() for m, _ in l}
    nodos = [n for n in pos if g.get(n) and n in llegan and (n in propios or not propios)]

    def opciones(x, y):
        """Hasta seis nodos junto a la parada: el sentido de la calle decide cuál evita rodeos."""
        orden = sorted(nodos, key=lambda n: math.dist(pos[n], (x, y)))
        elegidos = []
        for n in orden:
            if elegidos and (len(elegidos) == 6 or math.dist(pos[n], (x, y)) > math.dist(pos[orden[0]], (x, y)) + 45):
                break
            if all(math.dist(pos[n], pos[m]) > 7 for m in elegidos):
                elegidos.append(n)
        return elegidos

    grupos = [opciones(x, y) for _, x, y in r["paradas"]]
    mejores = []
    for inicio in grupos[0] if r.get("anillo") else [None]:
        frente = {n: (0, [[n]]) for n in ([inicio] if inicio else grupos[0])}
        for grupo in grupos[1:] + ([[inicio]] if inicio else []):
            nuevo = {}
            for n, (costo, tramos) in frente.items():
                for m, (d, ruta) in caminos(g, n, grupo).items():
                    if costo + d < nuevo.get(m, (1e18,))[0]:
                        nuevo[m] = (costo + d, tramos + [ruta])
            frente = nuevo
        mejores += frente.values()
    _, tramos = min(mejores, key=lambda v: v[0])
    linea, cortes = [pos[tramos[0][0]]], [0.0]
    for ruta in tramos[1:]:
        linea += [pos[n] for n in ruta[1:]]
        cortes.append(LineString(linea).length if len(linea) > 1 else 0)
    puntos = [tramos[0][0]] + [t[-1] for t in tramos[1:]]
    l = LineString(linea)
    s = l.simplify(0.8)
    # Una vuelta en U delata una parada mal puesta
    for i in range(1, len(s.coords) - 1):
        p, q, t = s.coords[i - 1:i + 2]
        u, v = (q[0] - p[0], q[1] - p[1]), (t[0] - q[0], t[1] - q[1])
        if (u[0] * v[0] + u[1] * v[1]) / (math.hypot(*u) * math.hypot(*v) or 1) < -0.9:
            print("  vuelta en U", r["id"], [round(c) for c in q])
    paradas = [[k, round(c * s.length / l.length)] for (k, *_), c in zip(r["paradas"], cortes)]
    plano = [round(c * 10) for p in s.coords for c in p]
    dif = plano[:2] + [b - a for a, b in zip(plano, plano[2:])]
    salida.append(dict(id=r["id"], nombre=r["nombre"], dato=r["dato"], modo=r["modo"], vista=r["vista"], largo=round(l.length), paradas=paradas, linea=dif))
    print(r["id"], round(l.length), "m", len(s.coords), "puntos", paradas, [round(math.dist(pos[p], q[1:])) for p, q in zip(puntos, r["paradas"])])
SALIDA.write_text(json.dumps(salida, separators=(",", ":"), ensure_ascii=False))
print("KB", SALIDA.stat().st_size // 1024)
