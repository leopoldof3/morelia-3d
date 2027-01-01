"""Boulevard García de León, avenida Enrique Ramírez Miguel, calzada Ventura Puente, Camelinas, Altozano y Periférico (el Libramiento), con todo lo que se les une.

uv run --with 'shapely>=2.1' --with numpy python pipeline/avenidas.py

OpenStreetMap dice qué pasa arriba y qué pasa abajo, no a qué altura. El galibo (6 m), la hondura de los pasos
a desnivel (5.6 m) y las pendientes son estimados. Necesita web/public/data/bloques; se puede correr varias veces.
"""
import heapq
import json
import math
import random
import re
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, substring, unary_union
from shapely.prepared import prep
from trazo import pinta_ventura, AVENIDAS, SUR_COMERCIAL, ESCALA, de_avenidas, empaca, en, franja, libre, partes, partir, r1, via_de
from zona import BLOQUE, ESTE, KX, KY, LAT0, LON0, NORTE, OESTE, OUT, RAW, SUR, hechos, reservados

CENTRO = box(-1250, -750, 1700, 750)
GALIBO, HONDO, SUBE, BAJA, PASO = 6.0, 5.6, 0.05, 0.062, 8
# Vías cuyo eje en OSM pasa pegado a un muro con modelo propio: centro del ajuste, cuánto se aparta ahí y ancho si el mapa da menos carriles
APARTA = {105482073: ((332, 1446), (2.6, 0), 7),  # Morelos Norte junto al atrio de Santiaguito, dos carriles
          1318886709: ((4710, -869), (-0.45, -0.95), 0)}  # lateral frente a la agencia de la salida a Mil Cumbres
xy = lambda p: ((p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY)
clave = lambda x, y: f"{int((x - OESTE) // BLOQUE)}_{int((y - SUR) // BLOQUE)}"
rumbo = lambda u: round(math.atan2(u[1], u[0]), 2)
PLANO = dict(cap_style="flat", join_style="round", quad_segs=3)


def empaca_bloque(a):
    k, capas, borde, zona = a
    return k, empaca(capas, borde, zona, BLOQUE)[:2]


def hexagono(x, y, r, giro):
    """El ágora: lados norte y sur a lo largo del bulevar."""
    return Polygon([(x + r * math.cos(math.radians(giro + 60 * k)), y + r * math.sin(math.radians(giro + 60 * k))) for k in range(6)])


def claro(c):
    if "poligono" in c:
        return Polygon(c["poligono"]).buffer(0)
    x, y, r = c["circulo"]
    return Point(x, y).buffer(r, quad_segs=14).difference(Point(x, y).buffer(c.get("hueco", 0), quad_segs=14))


def main():
    from time import time
    t0 = time()
    hito = lambda s: print(f"[{time() - t0:.0f} s] {s}", flush=True)
    random.seed(1828)
    osm = json.loads((RAW / "osm.json").read_text())["elements"]
    sueltos = json.loads((RAW / "avenidas.json").read_text())["elements"]
    H = de_avenidas(osm, xy, CENTRO)

    # ---------- alturas: qué cruza sobre qué ----------
    piso = lambda t: int(float(t.get("layer", "0") or 0)) if t.get("layer", "0").lstrip("-").isdigit() else 0
    abajo = [(e, LineString([xy(p) for p in e["geometry"]])) for e in osm if e["type"] == "way" and len(e["geometry"]) > 1
             and (via_de(e["tags"]) in ("trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "service") or e["tags"].get("railway") == "rail") and e["tags"].get("tunnel") != "building_passage"]
    arbol = shapely.STRtree([l for _, l in abajo])
    puente = lambda t: t.get("bridge", "no") != "no"
    # Cada vía se densifica: un nodo cada 8 m para poder darle altura
    nodo, crudas, vecinos, origen = {}, [], defaultdict(list), {}
    for i, (e, _) in H.items():
        t, ns, ps = e["tags"], e["nodes"], [xy(p) for p in e["geometry"]]
        n2, p2 = [ns[0]], [ps[0]]
        for k in range(1, len(ns)):
            d = math.dist(ps[k - 1], ps[k])
            m = max(1, math.ceil(d / PASO))
            for j in range(1, m):
                n2.append((i, k, j))
                p2.append((ps[k - 1][0] + (ps[k][0] - ps[k - 1][0]) * j / m, ps[k - 1][1] + (ps[k][1] - ps[k - 1][1]) * j / m))
            n2.append(ns[k])
            p2.append(ps[k])
        if aparta := APARTA.get(e["id"]):
            (cx, cy), (dx, dy), _ = aparta
            p2 = [(x + dx * f, y + dy * f) for x, y in p2 for f in [min(1, max(0, (60 - math.dist((x, y), (cx, cy))) / 32))]]
        sentido = {"yes": 1, "-1": -1}.get(t.get("oneway"), 1 if t.get("junction") == "roundabout" else 0)
        if sentido < 0:
            n2, p2 = n2[::-1], p2[::-1]
        for a, b, p, q in zip(n2, n2[1:], p2, p2[1:]):
            d = math.dist(p, q)
            menor = via_de(t) in ("residential", "tertiary", "unclassified", "living_street") and not puente(t)
            vecinos[a].append((b, d, menor))
            vecinos[b].append((a, d, menor))
        for n, p in zip(n2, p2):
            nodo[n] = p
            origen.setdefault(n, []).append(i)
        nombre, via, liga = t.get("name", ""), via_de(t), t["highway"].endswith("_link")
        av = "garcia" if "Garc" in nombre and via == "tertiary" else "enrique" if "Enrique Ram" in nombre else "libra" if AVENIDAS.search(nombre) and via == "trunk" else ""
        if nombre == "Calzada Ventura Puente":
            av = "ventura"
        bici = av == "ventura" and t.get("cycleway:right") == "lane"
        ancho = 14 if av == "ventura" else 6.4 if liga else {"trunk": 11.6, "primary": 9.6 if sentido else 12, "secondary": 8, "tertiary": 8.6, "residential": 7, "unclassified": 7, "living_street": 6}[via]
        if av in ("garcia", "enrique"):
            ancho = 9.6
        # Los ejes centrales y las laterales de Camelinas tienen el mismo nombre.
        # El espacio entre ellos se reserva para camellones, no estacionamiento.
        if nombre == "Avenida Camelinas":
            av = "camelinas" if via == "trunk" else "lateral"
            ancho = (7.0 if sentido else 13.6) if av == "camelinas" else 6.3
        elif re.match(SUR_COMERCIAL, nombre):
            av, ancho = "altozano", 6.8 if sentido else 8
        if aparta and aparta[2]:
            ancho = aparta[2]
        crudas.append(dict(n=n2, p=p2, uno=bool(sentido), ancho=ancho, via=via, clase=(via, liga, av, bici), id=i, anillo=t.get("junction") == "roundabout"))

    def propaga(semillas, g):
        v = dict(semillas)
        fila = [(-h, str(n), n) for n, h in v.items()]
        heapq.heapify(fila)
        while fila:
            h, _, n = heapq.heappop(fila)
            if -h < v.get(n, 0):
                continue
            for b, d, menor in vecinos[n]:
                q = -h - d * (g * 2.6 if menor else g)
                if q > 0.02 and q > v.get(b, 0):
                    v[b] = q
                    heapq.heappush(fila, (-q, str(b), b))
        return v

    sube, baja = {}, {}
    es_puente = {n for i, (e, _) in H.items() if puente(e["tags"]) for n in [c for c in crudas if c["id"] == i][0]["n"]}
    por_id = {c["id"]: c for c in crudas}
    for i, (e, l) in H.items():
        c, t = por_id[i], e["tags"]
        if t.get("tunnel") == "yes" or (piso(t) < 0 and not puente(t)):
            for n in c["n"]:
                baja[n] = HONDO
        if not puente(t):
            continue
        for k in arbol.query(l, predicate="crosses"):
            o, lo = abajo[k]
            if o["id"] == i or piso(o["tags"]) >= piso(t) or set(o["nodes"]) & set(e["nodes"]):
                continue
            if piso(o["tags"]) < 0:
                continue  # el de abajo ya va hundido
            alto = GALIBO * (2 if puente(o["tags"]) else 1)
            for q in partes(l.intersection(lo), "Point"):
                for n, p in zip(c["n"], c["p"]):
                    if math.dist(p, (q.x, q.y)) < 13:
                        sube[n] = max(sube.get(n, 0), alto)
    # Los viaductos largos van arriba casi todo su largo y bajan en sus puntas
    pisa = {n: 1e-6 for n in es_puente if any(not puente(H[i][0]["tags"]) for i in origen[n])}
    lejos = dict(pisa)
    fila = [(0, str(n), n) for n in pisa]
    while fila:
        d, _, n = heapq.heappop(fila)
        if d > lejos[n] + 1e-3:
            continue
        for b, m, _ in vecinos[n]:
            if b in es_puente and d + m < lejos.get(b, 1e9):
                lejos[b] = d + m
                heapq.heappush(fila, (d + m, str(b), b))
    for i, (e, l) in H.items():
        if puente(e["tags"]) and l.length > 180:
            for n in por_id[i]["n"]:
                h = min(GALIBO, SUBE * lejos.get(n, 0))
                if h > sube.get(n, 0.3):
                    sube[n] = h
    sube, baja = propaga(sube, SUBE), propaga(baja, BAJA)
    suave = lambda h, m: h if h >= m else m * (h / m) ** 2 * (3 - 2 * h / m)
    E = {n: suave(sube.get(n, 0), GALIBO) - (suave(baja.get(n, 0), HONDO) if not sube.get(n, 0) > 1 else 0) for n in nodo}
    raras = sorted({H[i][0]["tags"].get("name", str(i)) for n in nodo if E[n] > 1.6 for i in origen[n] if via_de(H[i][0]["tags"]) == "residential"})
    print("vías", len(H), "km", round(sum(l.length for _, l in H.values()) / 1000), "elevadas", sum(v > 0.25 for v in E.values()) * PASO, "m hundidas", sum(v < -0.25 for v in E.values()) * PASO, "m; calles con rampa", raras)

    # ---------- red ----------
    uso = defaultdict(int)
    for c in crudas:
        for q in c["n"][1:-1]:
            uso[q] += 2
        for q in (c["n"][0], c["n"][-1]):
            uso[q] += 1
    tramos = partir(crudas, uso)
    zonas = {clave(*p) for p in nodo.values() if OESTE < p[0] < ESTE and SUR < p[1] < NORTE}
    edificios, copas, bloques = [], [], {}
    for k in sorted({f"{int(a) + i}_{int(b) + j}" for a, b in (z.split("_") for z in zonas) for i in (-1, 0, 1) for j in (-1, 0, 1)}):
        f = OUT / f"bloques/{k}.json"
        if not f.exists():
            continue
        b = json.loads(f.read_text())
        if k in zonas:
            bloques[k] = b
        o = np.array([OESTE + int(k.split("_")[0]) * BLOQUE, SUR + int(k.split("_")[1]) * BLOQUE])
        for *_, anillos in b["e"]:
            edificios.append(shapely.make_valid(Polygon(np.cumsum(np.array(anillos[0]).reshape(-1, 2), axis=0) / 10 + o)))
        copas += [(o[0] + b["t"][q] / 10, o[1] + b["t"][q + 1] / 10) for q in range(0, len(b["t"]), 3)]
    edificios += [Polygon(z) for z in hechos()["quitar_huellas"][1:]]
    arbol_e = shapely.STRtree(edificios)

    # Separación entre los dos sentidos: de ahí sale el ancho y queda sitio para el camellón
    divididas = ("enrique", "libra", "camelinas", "altozano")
    suya = lambda t: t["clase"][2] if t["clase"][2] in divididas else "" if t["clase"][2] or t["clase"][1] or t["anillo"] else t["clase"][0]
    pares = [(suya(t), LineString(t["p"])) for t in tramos if t["uno"] and suya(t)]
    arbol_p = shapely.STRtree([l for _, l in pares])

    def separa(l, av):
        ds = []
        for d in np.arange(3, l.length, 8):
            p, u = en(l, d)
            rayo = LineString([(p[0] - u[1] * 2, p[1] + u[0] * 2), (p[0] - u[1] * 24, p[1] + u[0] * 24)])
            for k in arbol_p.query(rayo, predicate="intersects"):
                if pares[k][0] == av:
                    q = rayo.intersection(pares[k][1])
                    o = en(pares[k][1], pares[k][1].project(q.centroid))[1]
                    if o[0] * u[0] + o[1] * u[1] < -0.8:
                        ds.append(math.dist(p, (q.centroid.x, q.centroid.y)))
        return float(np.median(ds)) if len(ds) * 8 > l.length * 0.5 else 0

    unos = [LineString(t["p"]) for t in tramos if not t["clase"][1] and not t["anillo"]]
    arbol_u = shapely.STRtree(unos)

    def pegada(l):
        """A qué distancia corre, hacia el mismo lado, otra vía: la lateral junto a su avenida."""
        ds = []
        for d in np.arange(3, l.length, 8):
            p, u = en(l, d)
            rayo = LineString([(p[0] - u[1] * 12, p[1] + u[0] * 12), (p[0] + u[1] * 12, p[1] - u[0] * 12)])
            cerca = []
            for k in arbol_u.query(rayo, predicate="intersects"):
                q = rayo.intersection(unos[k]).centroid
                f, o = math.dist(p, (q.x, q.y)), en(unos[k], unos[k].project(q))[1]
                if f > 1.5 and abs(o[0] * u[0] + o[1] * u[1]) > 0.94:
                    cerca.append(f)
            if cerca:
                ds.append(min(cerca))
        return float(np.median(ds)) if len(ds) * 8 > l.length * 0.5 else 0

    red = []
    for t in tramos:
        l = LineString(t["p"])
        if l.length < 1 or not box(OESTE + 20, SUR + 20, ESTE - 20, NORTE - 20).contains(l):
            continue
        via, liga, av, bici = t["clase"]
        alto = max(abs(E[n]) for n in t["n"])
        hueco = libre(l, arbol_e, edificios) if alto < 1 and via != "trunk" else {1: 14, -1: 14}
        medio = max(2.3, min(t["ancho"] / 2, min(hueco.values()) - 1.1))
        aparte = separa(l, suya(t)) if t["uno"] and suya(t) else 0
        if aparte:
            medio = max(min(medio, 3.4), min(medio, aparte / 2 - 0.9))
        # Una lateral deja un separador si cabe; si no, los dos arroyos se tocan sin encimarse
        junto = pegada(l) if not av and not liga and not t["anillo"] else 0
        if junto and junto < medio + 4.8:
            medio = min(medio, max(2.3, junto / 2 - 0.8 if junto > 7.4 else junto / 2))
        ancho = medio * 2
        bici = bici and ancho >= 7.5
        estaciona = av not in ("ventura", "lateral", "altozano", "camelinas") and not liga and alto < 0.3 and (av in ("garcia", "enrique") or via in ("residential", "tertiary", "unclassified") and ancho >= (5 if t["uno"] else 7.4))
        util = ancho - (1.5 if bici else 2.2 if estaciona else 0) - (0.8 if via == "trunk" else 0)
        if t["uno"]:
            n = max(1, min(3, int(util / 3)))
            ida, vuelta = [r1(-util / 2 - (1.1 if estaciona else 0) + util * (k + 0.5) / n) for k in range(n)], []
        else:
            n, eje = max(1, min(2, int(util / 2 / 2.7))), -medio + util / 2
            ida = [r1(eje + util / 2 * (k + 0.5) / n) for k in range(n)]
            vuelta = [r1(-eje + util / 2 * (k + 0.5) / n) for k in range(n)]
        anda = via != "trunk" and not liga and alto < 0.3
        red.append(dict(l=l, n=t["n"], a=t["n"][0], b=t["n"][-1], medio=medio, uno=t["uno"], ida=ida, vuelta=vuelta, estaciona=estaciona, aparte=aparte, par=bool(aparte or junto), via=via, liga=liga, av=av, bici=bici,
                        e=[E[n] for n in t["n"]], acera=[r1(min(3.4, hueco[s] - medio)) if anda else 0 for s in (1, -1)]))
    grado, radio, tipos = defaultdict(int), defaultdict(float), defaultdict(set)
    for t in red:
        for n in (t["a"], t["b"]):
            grado[n] += 1
            radio[n] = max(radio[n], t["medio"])
            tipos[n].add("libre" if t["via"] == "trunk" or t["liga"] else "calle")
    semaforos_osm = shapely.STRtree([Point(xy(e)) for e in sueltos if e["type"] == "node" and e.get("tags", {}).get("highway") == "traffic_signals"])
    cruces_osm = shapely.STRtree([Point(xy(e)) for e in sueltos if e["type"] == "node" and e.get("tags", {}).get("highway") == "crossing"])
    lugar = {}
    for t in red:
        lugar[t["a"]], lugar[t["b"]] = t["l"].coords[0], t["l"].coords[-1]
    cruce = {n for n in lugar if grado[n] > 2 and abs(E[n]) < 0.6}
    con_semaforo = {n for n in cruce if len(semaforos_osm.query(Point(lugar[n]), predicate="dwithin", distance=22))}
    # Solo se corta la calle donde de veras hay cruce; las incorporaciones siguen de frente
    for t in red:
        largo = t["l"].length
        t["corte"] = [r1(min(radio[n] + 2.2, largo * 0.36)) if n in cruce and (n in con_semaforo or "libre" not in tipos[n]) else 0 for n in (t["a"], t["b"])]

    hito("red")
    # ---------- superficies ----------
    rasa = lambda h: abs(h) < 0.25
    suelo, elevados = [], []
    for t in red:
        c, k = list(t["l"].coords), 0
        while k < len(c) - 1:
            plano, j = rasa(t["e"][k]) and rasa(t["e"][k + 1]), k + 1
            while j < len(c) - 1 and (rasa(t["e"][j]) and rasa(t["e"][j + 1])) == plano:
                j += 1
            pieza = dict(t=t, l=LineString(c[k:j + 1]), e=t["e"][k:j + 1], n=t["n"][k:j + 1])
            (suelo if plano else elevados).append(pieza)
            k = j
    tapa = unary_union([Point(lugar[n]).buffer(radio[n], quad_segs=4) for n in lugar if rasa(E[n]) and grado[n] > 1])
    # Donde la vía sigue como calle común, el corte es recto y la banqueta no le da la vuelta
    puntas = unary_union([franja(*(lambda p, u: (p, u) if k else (p, (-u[0], -u[1])))(*en(t["l"], t["l"].length if k else 0)), 0, 9, -t["medio"] - 5, t["medio"] + 5) for t in red for k, n in enumerate((t["a"], t["b"])) if grado[n] == 1])
    calzada = unary_union([s["l"].buffer(s["t"]["medio"], **PLANO) for s in suelo] + [tapa])
    # Al redondear las esquinas no se debe tapar el camellón angosto
    angosto = [substring(t["l"], t["corte"][0] + 3, t["l"].length - t["corte"][1] - 3).buffer(t["aparte"] / 2 + 1.4, single_sided=True) for t in red if t["aparte"] and t["l"].length > sum(t["corte"]) + 12]
    # Las laterales corren en el mismo sentido que la vía rápida. El cierre
    # de las esquinas de 2.5 m se comería el separador arbolado entre ambas.
    for t in red:
        if t["av"] == "lateral" and t["uno"] and t["l"].length > sum(t["corte"]) + 12:
            tramo = substring(t["l"], t["corte"][0] + 3, t["l"].length - t["corte"][1] - 3)
            angosto.append(tramo.buffer(t["medio"] + 5, single_sided=True))
    angosto = unary_union([a for a in angosto if a.is_valid]).difference(calzada)
    calzada = calzada.buffer(2.5, quad_segs=3).buffer(-2.5, quad_segs=3).difference(angosto)
    # Zanjas: el hueco se abre en el suelo salvo donde otra calle pasa por encima
    arbol_s = shapely.STRtree([s["l"] for s in suelo])
    tuneles = unary_union([l.buffer(9, **PLANO).buffer(0.5) for e, l in H.values() if e["tags"].get("tunnel") == "yes"])
    huecos = []
    for p in elevados:
        if min(p["e"]) > -0.25:
            continue
        g = p["l"].buffer(p["t"]["medio"] + 0.35, **PLANO)
        encima = [suelo[k]["l"].buffer(suelo[k]["t"]["medio"] + 2, **PLANO) for k in arbol_s.query(p["l"], predicate="intersects") if not {suelo[k]["n"][0], suelo[k]["n"][-1]} & set(p["n"])]
        p["cubierta"] = unary_union([*encima, tuneles])
        huecos.append(g.difference(p["cubierta"]))
    # Las gradas del ágora de García de León bajan del nivel del parque
    bulevar = hechos()
    agora = [hexagono(*h["centro"], h["radio"], h["giro"]) for h in bulevar["bulevar_hundido"]]
    huecos = unary_union([*huecos, *agora])
    calzada = calzada.difference(huecos)
    macizo = unary_union([edificios[k] for k in arbol_e.query(calzada, predicate="dwithin", distance=30)])
    losas = unary_union([p["l"].buffer(p["t"]["medio"] + 0.5, **PLANO) for p in elevados])
    bajas = unary_union([LineString([c for c, h in zip(p["l"].coords, p["e"]) if h < 3.2]).buffer(p["t"]["medio"] + 0.6, **PLANO) for p in elevados if min(p["e"]) >= -0.25 and sum(h < 3.2 for h in p["e"]) > 1])
    # Camellones: lo que queda entre calzadas paralelas y dentro de las gazas
    ejes = unary_union([s["l"].buffer(s["t"]["medio"], **PLANO) for s in suelo + elevados if s["t"]["av"] or s["t"]["via"] == "trunk" or s["t"]["liga"] or s["t"]["par"]])
    cierre = ejes.buffer(17, quad_segs=2).buffer(-17, quad_segs=2)
    garcia = unary_union([s["l"].buffer(s["t"]["medio"], **PLANO) for s in suelo if s["t"]["av"] == "garcia"])
    cierre = cierre.union(garcia.buffer(24, quad_segs=2).buffer(-24, quad_segs=2))
    # Glorietas: el centro y las isletas que dejan sus entradas son jardín
    anillos = unary_union([l for e, l in H.values() if e["tags"].get("junction") == "roundabout"]).buffer(60)
    con_casas = lambda g: any(edificios[k].intersection(g).area > 2 for k in arbol_e.query(g, predicate="intersects"))
    islas = [g for g in polygonize(unary_union([s["l"] for s in suelo])) if g.area < 16000 and anillos.contains(g.centroid) and not con_casas(g)]
    cierre = unary_union([cierre, *islas])
    camellon = cierre.difference(unary_union([calzada.buffer(0.02), huecos.buffer(0.35), bajas, macizo.buffer(0.5)]))
    camellon = unary_union([p for p in partes(camellon.buffer(-0.35).buffer(0.35)) if p.area > 6])
    corredor = unary_union([s["l"].buffer(s["t"]["medio"] + max(1.6, min(3.4, max(s["t"]["acera"]))), cap_style="round", quad_segs=2) for s in suelo if s["t"]["via"] != "trunk" and not s["t"]["liga"]])
    banqueta = corredor.difference(unary_union([calzada, camellon, huecos.buffer(0.35), bajas, puntas]))
    arroyo = prep(calzada.union(camellon))
    for t in red:
        for k, s in enumerate((1, -1)):
            ds = np.arange(t["corte"][0], t["l"].length - t["corte"][1] + 0.1, 5)
            if t["acera"][k] and len(ds):
                tapado = 0
                for d in ds:
                    p, u = en(t["l"], d)
                    f = s * (t["medio"] + 1)
                    tapado += arroyo.contains(Point(p[0] + u[1] * f, p[1] - u[0] * f))
                if tapado > 0.12 * len(ds):
                    t["acera"][k] = 0

    hito("camellones")
    # Parque lineal: andador que serpentea por el camellón de García de León
    ida = shapely.line_merge(unary_union([t["l"] for t in red if t["av"] == "garcia"]))
    piezas_g = partes(ida, "LineString")
    este = max((l for l in piezas_g if l.coords[-1][0] > l.coords[0][0]), key=lambda l: l.length)
    otra = unary_union([l for l in piezas_g if l.coords[-1][0] < l.coords[0][0]])
    medios = []
    for d in np.arange(0, este.length, 7):
        p = este.interpolate(d)
        q = shapely.shortest_line(p, otra).coords[-1]
        ancho = math.dist((p.x, p.y), q)
        if ancho > 17 and p.x < 3278:  # termina en la glorieta del obelisco
            f = 0.5 + 0.9 * math.sin(d / 23) * 3 / ancho
            x, y = p.x + (q[0] - p.x) * f, p.y + (q[1] - p.y) * f
            # El andador rodea fuentes, esculturas y el ágora
            for ox, oy, radio_o, lado in bulevar["bulevar_rodeos"]:
                if abs(x - ox) < radio_o:
                    borde = oy + lado * math.sqrt(radio_o ** 2 - (x - ox) ** 2)
                    y = max(y, borde) if lado > 0 else min(y, borde)
            medios.append((x, y))
    andador, trozo = [], [medios[0]]
    for p in medios[1:]:
        if math.dist(trozo[-1], p) > 16:
            andador.append(trozo)
            trozo = []
        trozo.append(p)
    andador = [LineString(t).simplify(0.15) for t in [*andador, trozo] if len(t) > 3]
    plaza = {k: unary_union([claro(c) for c in bulevar["bulevar_claros"] if c["capa"] == k]).intersection(camellon.buffer(-0.3)) for k in ("concreto", "cantera")}
    glorietas = unary_union([Point(c["circulo"][:2]).buffer(c["circulo"][2]) for c in bulevar["bulevar_claros"] if "hueco" in c])
    camino = unary_union([unary_union([l.buffer(1.9, quad_segs=3) for l in andador]).difference(glorietas), plaza["concreto"]]).buffer(0.5).buffer(-0.5).intersection(camellon.buffer(-0.3)).difference(plaza["cantera"])
    juegos = []
    for l in andador:
        for d in np.arange(70, l.length - 30, 230):
            p, u = en(l, d)
            q = Point(p[0] - u[1] * 6.4, p[1] + u[0] * 6.4)
            if camellon.contains(q.buffer(4.6)) and not any(z.dwithin(q, 5.5) for z in plaza.values()) and not any(z.dwithin(q, 6) for z in agora):
                juegos.append((q.x, q.y, len(juegos) % 2, rumbo(u)))
    arenero = unary_union([Point(x, y).buffer(5, quad_segs=4) for x, y, *_ in juegos]).intersection(camellon.buffer(-0.5)).difference(camino) if juegos else Polygon()
    verde = camellon.difference(unary_union([camino, arenero, plaza["cantera"]]))
    canto = calzada.buffer(0.24, quad_segs=2).difference(calzada).difference(unary_union([huecos.buffer(0.3), losas]))
    amarillo = canto.intersection(camellon.buffer(0.5))
    bordillo = canto.difference(amarillo)
    banqueta, verde, camino, cantera = banqueta.difference(canto), verde.difference(canto), camino.difference(canto), plaza["cantera"].difference(canto)

    blanca, ambar, cebras, ciclista = [], [], [], []
    for t in red:
        l, m = t["l"], t["medio"]
        for extremo, n in ((0, t["a"]), (1, t["b"])):
            c = t["corte"][extremo]
            if c < 3 or not (n in con_semaforo or len(cruces_osm.query(Point(lugar[n]), predicate="dwithin", distance=16))):
                continue
            p, u = en(l, c - 1.3 if extremo == 0 else l.length - c + 1.3)
            huella = franja(p, u, -1.2, 1.2, -m, m)
            if any(huella.intersection(h).area > 1.5 for h in cebras):
                continue
            cebras.append(huella)
            (ambar if t["via"] == "trunk" else blanca).extend(franja(p, u, -1.2, 1.2, b, b + 0.5) for b in np.arange(-m + 0.35, m - 0.5, 1.05))
        p0, p1 = t["corte"][0] + 1, l.length - t["corte"][1] - 1
        rayas = [(a + b) / 2 for a, b in zip(t["ida"], t["ida"][1:])] if t["uno"] else []
        t["rayas"] = [r1(b) for b in rayas]
        if t["av"] == "ventura":
            pinta_ventura(t, blanca, ambar, ciclista)
            continue
        for b in rayas:
            for d in np.arange(p0, p1 - 3, 9):
                p, u = en(l, d + 1.5)
                blanca.append(franja(p, u, -1.6, 1.6, b - 0.08, b + 0.08))
        if t["av"] in ("camelinas", "lateral", "altozano") and t["uno"]:
            if p1 - p0 > 3:
                tramo = substring(l, p0, p1)
                for f, color in ((m - .22, blanca), (.22 - m, ambar)):
                    color.append(tramo.offset_curve(-f).buffer(.065, **PLANO))
            if p1 - p0 > 32:
                p, u = en(l, p1 - 12)
                for f in t["ida"]:
                    blanca.append(franja(p, u, -2, .7, f - .12, f + .12))
                    blanca.append(Polygon([(p[0]+u[0]*x+u[1]*(f+y), p[1]+u[1]*x-u[0]*(f+y))
                                           for x, y in ((.25, -.66), (2.2, 0), (.25, .66))]))
        elif t["via"] == "trunk" or t["av"] == "enrique":
            for b, lista in ((-m + 0.35, ambar), (m - 0.35, blanca)):
                g = l.offset_curve(-b)
                if not g.is_empty and t["via"] == "trunk":
                    lista.append(g.buffer(0.07, **PLANO))
        elif not t["uno"] and t["via"] not in ("residential", "living_street", "unclassified"):
            c = t["ida"][0] - (t["ida"][1] - t["ida"][0]) / 2 if len(t["ida"]) > 1 else (t["ida"][0] - t["vuelta"][0]) / 2
            for d in np.arange(p0, p1 - 3, 8):
                p, u = en(l, d + 1.5)
                ambar.append(franja(p, u, -1.6, 1.6, c - 0.08, c + 0.08))
    pinta = calzada.buffer(-0.1).difference(losas)
    blanca, ambar = unary_union(blanca).intersection(pinta), unary_union(ambar).intersection(pinta)

    hito("pintura")
    capas = [calzada, banqueta, arenero, verde, bordillo, blanca, ambar, amarillo, unary_union(ciclista).intersection(pinta), *[Polygon()] * 3, camino, cantera]
    for c in capas:
        shapely.prepare(c)
    contorno = calzada.simplify(0.04).boundary
    tareas = []
    for k in sorted(zonas):
        i, j = map(int, k.split("_"))
        z = (OESTE + i * BLOQUE, SUR + j * BLOQUE, OESTE + (i + 1) * BLOQUE, SUR + (j + 1) * BLOQUE)
        recorte = [shapely.clip_by_rect(c, *z) for c in capas]
        if k in bloques and any(not r.is_empty for r in recorte):
            tareas.append((k, recorte, shapely.clip_by_rect(contorno, *z), z))
    (OUT / "vias").mkdir(exist_ok=True)
    for f in (OUT / "vias").glob("*.bin"):
        f.unlink()
    peso = tri = 0
    with ProcessPoolExecutor(4) as pool:
        for k, (b, n) in pool.map(empaca_bloque, tareas):
            (OUT / f"vias/{k}.bin").write_bytes(b)
            peso, tri = peso + len(b), tri + n
    print("superficie", len(tareas), "bloques", tri, "triángulos", peso // 1000, "KB", len(cebras), "cebras")

    hito("cortes")
    # El suelo de cada bloque se abre donde hay zanja, y sus árboles dejan libre lo que ahora es calle o andador
    despeje = prep(unary_union([calzada.buffer(0.6), losas, huecos, camino.buffer(0.8), cantera.buffer(0.8), *(Point(x, y).buffer(8) for x, y, *_ in juegos)]))
    # El brocal del ágora tapa el margen que necesita el lienzo del suelo, que es más burdo
    suelo_abierto = unary_union([huecos.simplify(0.1), *(z.buffer(0.6) for z in agora)])
    for k, b in bloques.items():
        i, j = map(int, k.split("_"))
        x0, y0 = OESTE + i * BLOQUE, SUR + j * BLOQUE
        b["a"] = [a for a in b["a"] if a[0] != "zanja"]
        ox, oy = OESTE + int(k.split("_")[0]) * BLOQUE, SUR + int(k.split("_")[1]) * BLOQUE
        ternas = [b["t"][q:q + 3] for q in range(0, len(b["t"]), 3)]
        b["t"] = [v for a in ternas if not despeje.contains(Point(ox + a[0] / 10, oy + a[1] / 10)) for v in a]
        for p in partes(shapely.clip_by_rect(suelo_abierto, x0 - 5, y0 - 5, x0 + BLOQUE + 5, y0 + BLOQUE + 5)):
            anillos = []
            for borde in (p.exterior, *p.interiors):
                q = [(round((x - x0) * 10), round((y - y0) * 10)) for x, y in borde.coords[:-1]]
                anillos.append([*q[0], *(v for a, c in zip(q, q[1:]) for v in (c[0] - a[0], c[1] - a[1]))])
            b["a"].append(["zanja", anillos])
        (OUT / f"bloques/{k}.json").write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))

    # ---------- puentes, rampas y pasos a desnivel ----------
    cajas = [p["l"].buffer(p["t"]["medio"] - 0.2, **PLANO) for p in elevados]
    arbol_c = shapely.STRtree(cajas)
    salida_e, adentro = [], prep(calzada.buffer(-0.3))
    shapely.prepare(huecos)

    def alzada(k, x, y):
        p = elevados[k]
        c, d = p["l"].coords, p["l"].project(Point(x, y))
        s = 0
        for a in range(1, len(c)):
            l = math.dist(c[a - 1], c[a])
            if s + l >= d or a == len(c) - 1:
                return p["e"][a - 1] + (p["e"][a] - p["e"][a - 1]) * min(1, (d - s) / (l or 1))
            s += l

    for ip, p in enumerate(elevados):
        t, l, m = p["t"], p["l"], p["t"]["medio"]
        ps, barandal, cubre, pilas, ultima = [], ["", ""], "", [], -99
        c = list(l.coords)
        for a, (x, y) in enumerate(c):
            q0, q1 = c[max(0, a - 1)], c[min(len(c) - 1, a + 1)]
            n = math.dist(q0, q1) or 1
            u = ((q1[0] - q0[0]) / n, (q1[1] - q0[1]) / n)
            ps += [round(x * 10), round(y * 10), round(p["e"][a] * 100), round(math.atan2(u[1], u[0]) * 1000)]
            for k, s in enumerate((1, -1)):
                q = Point(x + s * u[1] * (m + 0.2), y - s * u[0] * (m + 0.2))
                tapado = any(o != ip and abs(alzada(o, q.x, q.y) - p["e"][a]) < 1.3 for o in arbol_c.query(q, predicate="intersects"))
                tapado = tapado or abs(p["e"][a]) < 0.8 and adentro.contains(q)
                barandal[k] += "0" if tapado else "1"
            cubre += "1" if "cubierta" in p and p["cubierta"].contains(Point(x, y)) else "0"
            d = l.project(Point(x, y))
            if p["e"][a] > 3.6 and d - ultima > 25 and not calzada.intersects(Point(x, y).buffer(1.2)) and not huecos.intersects(Point(x, y).buffer(1.2)):
                pilas.append(a)
                ultima = d
        # Las trabes blancas sobre marcos rojos son las del distribuidor de la salida a Pátzcuaro
        rojo = int(math.dist(l.interpolate(0.5, normalized=True).coords[0], (-2850, -2830)) < 330 and max(p["e"]) > 2)
        # En la salida a Charo las trabes van pintadas de rojo y verde por tramos
        if t["via"] == "primary" and max(p["e"]) > 3 and math.dist(l.interpolate(0.5, normalized=True).coords[0], (2790, 875)) < 200:
            rojo = 2
        # Y en el puente del Periférico junto al Estadio Morelos, de turquesa y morado
        if t["via"] == "trunk" and max(p["e"]) > 3 and math.dist(l.interpolate(0.5, normalized=True).coords[0], (-3755, 1870)) < 150:
            rojo = 3
        salida_e.append([r1(m), rojo, ps, *barandal, cubre, pilas, t["rayas"], clave(*l.interpolate(0.5, normalized=True).coords[0])])
    print("elevados", len(salida_e), "zanjas", round(huecos.area), "m2")

    hito("puentes")
    # ---------- red para el tráfico ----------
    ids, nodos = {}, []

    def nodo_red(n):
        if n not in ids:
            ids[n] = len(nodos)
            nodos.append([*map(r1, lugar[n]), 1 if n in con_semaforo else 0 if n in cruce and "libre" not in tipos[n] and grado[n] > 3 else 2])
        return ids[n]

    delta = lambda pts: [int(v) for v in np.diff(np.round(np.array(pts) * 10).astype(int), axis=0, prepend=np.zeros((1, 2), int)).ravel()]
    calles = []
    for m, t in enumerate(red):
        l = t["l"]
        alto = max(map(abs, t["e"])) > 0.05
        d = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(l.coords, l.coords[1:])])]
        # Una vía de varios kilómetros va en trozos: el visor reparte autos y gente según el centro de cada uno
        n = max(1, round(l.length / 350))
        for k in range(n):
            s0, s1 = l.length * k / n, l.length * (k + 1) / n
            trozo = substring(l, s0, s1) if n > 1 else l
            puntas = []
            for q, orilla, p in ((k, t["a"], trozo.coords[0]), (k + 1, t["b"], trozo.coords[-1])):
                if 0 < q < n:
                    orilla = ("trozo", m, q)
                    lugar[orilla] = p
                puntas.append(nodo_red(orilla))
            c = [*puntas, r1(t["medio"]), t["ida"], t["vuelta"], [t["corte"][0] if k == 0 else 0, t["corte"][1] if k == n - 1 else 0], t["acera"], delta(trozo.simplify(0.15).coords)]
            if alto:
                # Altura en centímetros cada 10 m
                c.append([round(float(v) * 100) for v in np.interp(s0 + np.arange(0, trozo.length + 10, 10), d, t["e"])])
            calles.append(c)
    puntos, pasos = [], []
    for l in andador:
        n = max(2, round(l.length / 9))
        for s in (-0.9, 0.9):
            base = len(puntos)
            g = l.offset_curve(s)
            puntos += [g.interpolate(k / n, normalized=True).coords[0] for k in range(n + 1)]
            pasos += [v for k in range(n) for v in (base + k, base + k + 1)]

    # ---------- mobiliario y plantas ----------
    faroles, luminarias, estacionados, arboles, palmas, arbustos, bancas, anuncios, senales = [], [], [], [], [], [], [], [], []
    no_calle, estorbo = prep(calzada.buffer(0.35)), shapely.STRtree(edificios)
    lib = lambda x, y, r: not len(estorbo.query(Point(x, y).buffer(r), predicate="intersects"))
    alto_en = lambda t, d: float(np.interp(d, np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(t["l"].coords, t["l"].coords[1:])])], t["e"]))
    verde_p, losas_p = prep(verde.buffer(-0.5)), prep(losas.difference(tuneles).buffer(2.5))
    camellon_p = shapely.STRtree(partes(camellon))
    for t in red:
        l, m, (c0, c1) = t["l"], t["medio"], t["corte"]
        grande = t["via"] == "trunk" or t["av"] == "enrique" or t["via"] == "primary"
        for i, d in enumerate(np.arange(c0 + 6, l.length - c1 - 4, 38 if grande else 34)):
            p, u = en(l, d)
            s = -1 if grande else (1 if i % 2 else -1)
            q = (p[0] + s * u[1] * (m + 0.7), p[1] - s * u[0] * (m + 0.7))
            h = alto_en(t, d)
            if h < -0.2 or h < 0.3 and (no_calle.contains(Point(q)) or not lib(*q, 0.3)):
                continue
            luminarias.append([r1(q[0]), r1(q[1]), rumbo((-s * u[1], s * u[0])), round(h, 1)])
        if t["estaciona"]:
            d = c0 + 6
            while d < l.length - c1 - 5:
                if random.random() < (0.72 if t["av"] else 0.5):
                    p, u = en(l, d)
                    q = (p[0] + u[1] * (m - 1.1), p[1] - u[0] * (m - 1.1))
                    if lib(*q, 1.1):
                        estacionados.append([r1(q[0]), r1(q[1]), rumbo(u)])
                d += random.uniform(5.3, 6.8)
        if t["av"] == "ventura":
            for lado in (-1, 1):
                for d in np.arange(c0 + 12, l.length - c1 - 7, 16):
                    p, u = en(l, d)
                    q = Point(p[0] + lado * u[1] * (m + .95), p[1] - lado * u[0] * (m + .95))
                    if banqueta.contains(q) and lib(q.x, q.y, 2.6) and not no_calle.contains(q):
                        arboles.append([r1(q.x), r1(q.y), r1(random.uniform(5, 8))])
        if t["av"] == "enrique":
            for d in np.arange(c0 + 9, l.length - c1 - 4, 19):
                p, u = en(l, d)
                centro = max(t["aparte"] / 2, m + 0.9)
                q = Point(p[0] - u[1] * centro, p[1] + u[0] * centro)
                if camellon_p.query(q, predicate="dwithin", distance=0.4).size and not no_calle.contains(q) and all(math.dist((q.x, q.y), a[:2]) > 9 for a in palmas):
                    palmas.append([r1(q.x), r1(q.y), r1(random.uniform(6, 9.5))])
        if t["av"] == "libra" and l.length > 60:
            for d in np.arange(40, l.length - 20, 260):
                p, u = en(l, d)
                q = (p[0] + u[1] * (m + 13), p[1] - u[0] * (m + 13))
                if random.random() < 0.6 and not no_calle.contains(Point(q)) and not losas_p.contains(Point(q)) and lib(*q, 6):
                    anuncios.append([r1(q[0]), r1(q[1]), rumbo(u), random.randint(0, 255)])
        if t["av"] == "libra" and l.length > 120 and alto_en(t, l.length / 2) < 0.2:
            p, u = en(l, l.length / 2)
            q = (p[0] + u[1] * (m + 1), p[1] - u[0] * (m + 1))
            if all(math.dist(q, s[:2]) > 420 for s in senales) and not no_calle.contains(Point(q)):
                senales.append([r1(q[0]), r1(q[1]), rumbo(u)])
    hito("mobiliario")
    # Árboles en los camellones: arboleda densa en García de León, más abierta en el Periférico
    zona_g = prep(garcia.buffer(20))
    palmas_a = shapely.STRtree([Point(q[:2]) for q in palmas])
    camino_p, juegos_p = prep(unary_union([camino, cantera]).buffer(0.9)), [Point(x, y) for x, y, *_ in juegos]
    for g in partes(verde):
        if g.area < 14:
            continue
        x0, y0, x1, y1 = g.bounds
        dentro = prep(g.buffer(-0.7))
        paso = 6.2 if zona_g.intersects(g) else 9.5
        for a in np.arange(x0, x1, paso):
            for b in np.arange(y0, y1, paso):
                x, y = a + random.uniform(0.3, paso - 0.3), b + random.uniform(0.3, paso - 0.3)
                p = Point(x, y)
                if not dentro.contains(p) or losas_p.contains(p):
                    continue
                enr = palmas_a.query(p, predicate="dwithin", distance=24).size > 0
                if paso < 7 and not enr:
                    if not camino_p.contains(p) and all(p.distance(j) > 8 for j in juegos_p) and all(math.dist((x, y), v[:2]) > v[2] for v in bulevar["bulevar_abierto"]):
                        arboles.append([r1(x), r1(y), r1(random.uniform(8, 13))])
                elif random.random() < 0.62:
                    (arbustos if enr or random.random() < 0.3 else arboles).append([r1(x), r1(y), r1(random.uniform(4.5, 8.5))])
    # Hileras en las franjas estrechas. Se busca el centro de la franja
    # verde a la izquierda de cada lateral, evitando accesos y puentes.
    ocupados = shapely.STRtree([Point(a[:2]) for a in arboles + palmas + luminarias] + [Point(a) for a in copas])
    hilera = []
    semilla = random.Random(1978)
    for t in red:
        if t["av"] not in ("lateral", "altozano") or not t["uno"]:
            continue
        l, m = t["l"], t["medio"]
        for i, d in enumerate(np.arange(t["corte"][0] + 8, l.length - t["corte"][1] - 5, 10.5)):
            p, u = en(l, d)
            puntos_verdes = []
            for f in np.arange(m + .65, m + 6, .5):
                q = Point(p[0] - u[1] * f, p[1] + u[0] * f)
                if verde_p.contains(q):
                    puntos_verdes.append(q)
                elif puntos_verdes:
                    break
            if not puntos_verdes:
                continue
            q = puntos_verdes[len(puntos_verdes) // 2]
            if losas_p.contains(q) or ocupados.query(q, predicate="dwithin", distance=3).size or not lib(q.x, q.y, 3):
                continue
            if any(math.dist((q.x, q.y), a) < 6 for a in hilera):
                continue
            hilera.append((q.x, q.y))
            destino = palmas if t["av"] == "altozano" and i % 3 == 1 else arboles
            destino.append([r1(q.x), r1(q.y), r1(semilla.uniform(6.8, 10.5))])
    print("árboles en las franjas del sur", len(hilera))
    for l in andador:
        for i, d in enumerate(np.arange(8, l.length - 4, 21)):
            p, u = en(l, d)
            s = 1 if i % 2 else -1
            q = (p[0] + s * u[1] * 2.6, p[1] - s * u[0] * 2.6)
            if verde_p.contains(Point(q)):
                faroles.append([r1(q[0]), r1(q[1]), rumbo((-s * u[1], s * u[0]))])
            q = (p[0] - s * u[1] * 1.5, p[1] + s * u[0] * 1.5)
            if i % 2 == 0:
                bancas.append([r1(q[0]), r1(q[1]), rumbo((s * u[1], -s * u[0]))])
    ocupa = prep(unary_union([glorietas, *(z.buffer(0.6) for z in agora), *(Point(q[1:3]).buffer(9.5 if q[0] == "hexagonal" else 3) for q in bulevar["bulevar_piezas"])]))
    faroles, bancas = ([a for a in lista if not ocupa.contains(Point(a[:2]))] for lista in (faroles, bancas))
    # Arriates junto al andador y en las islas de Enrique Ramírez. Se descartan
    # los tramos que invaden la circulación, las bancas o las áreas de juego.
    jardines = []
    pasos_libres = unary_union([cantera.buffer(1), glorietas, arenero.buffer(1), *(Point(a[:2]).buffer(2) for a in bancas + faroles)])
    jardin = prep(verde.buffer(-.61).difference(pasos_libres))
    for l in andador:
        for lado in (-1, 1):
            for i, d in enumerate(np.arange(4, l.length - 4, 1.25)):
                if i % 31 >= 12:
                    continue
                p, u = en(l, d)
                q = Point(p[0] + lado * u[1] * 2.85, p[1] - lado * u[0] * 2.85)
                if jardin.contains(q):
                    jardines.append([r1(q.x), r1(q.y), i % 4])
    # En las glorietas, seguir el contorno de la guarnición sin tapar las palmas.
    for g in partes(verde):
        if g.area < 45 or g.area > 1500 or not palmas_a.query(g, predicate="intersects").size:
            continue
        for isla in partes(g.buffer(-1.18)):
            anillo = isla.exterior
            for i, d in enumerate(np.arange(0, anillo.length, 1.25)):
                q = anillo.interpolate(d)
                if i % 19 < 14 and not palmas_a.query(q, predicate="dwithin", distance=1.4).size:
                    jardines.append([r1(q.x), r1(q.y), i % 4])
    hito("plantas")
    semaforos = []
    for i, t in enumerate(red):
        for extremo, n in ((0, t["a"]), (1, t["b"])):
            if n not in con_semaforo or (extremo == 0 and t["uno"]) or t["l"].length < 16:
                continue
            p, u = en(t["l"], t["corte"][0] + 0.4 if extremo == 0 else t["l"].length - t["corte"][1] - 0.4)
            u = (-u[0], -u[1]) if extremo == 0 else u
            semaforos.append([r1(p[0] + u[1] * (t["medio"] + 0.5)), r1(p[1] - u[0] * (t["medio"] + 0.5)), rumbo(u), i, extremo])
    # Gasolineras de OSM, giradas hacia la calle más cercana y solo donde cabe la marquesina
    def centro_de(e):
        if e["type"] == "node":
            return xy(e)
        g = [xy(p) for p in (e.get("geometry") or [q for m in e["members"] for q in m.get("geometry") or []])]
        return (sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g))

    todas = [(LineString([xy(p) for p in e["geometry"]])) for e in osm if e["type"] == "way" and via_de(e.get("tags", {})) in ("trunk", "primary", "secondary", "tertiary")]
    arbol_v, gasolineras = shapely.STRtree(todas), []
    for e in sueltos:
        if e.get("tags", {}).get("amenity") != "fuel":
            continue
        x, y = centro_de(e)
        if not (OESTE < x < ESTE and SUR < y < NORTE):
            continue
        v = todas[arbol_v.nearest(Point(x, y))]
        _, u = en(v, v.project(Point(x, y)))
        for dx, dy in sorted(((a, b) for a in range(-24, 25, 4) for b in range(-24, 25, 4)), key=lambda d: math.hypot(*d)):
            caja = franja((x + dx, y + dy), u, -9, 9, -6, 6)
            if not len(estorbo.query(caja, predicate="intersects")) and not calzada.intersects(caja) and not len(arbol_v.query(caja.buffer(5), predicate="intersects")):
                gasolineras.append([r1(x + dx), r1(y + dy), rumbo(u)])
                break
    orilla = prep(ejes.buffer(20))
    fijo = lambda *v: [(e, centro_de(e)) for e in sueltos if any(e.get("tags", {}).get(k) == w for k, w in v)]
    # Setos dorados alrededor del ancla y del obelisco
    setos, cabe = [], prep(verde.buffer(-0.55))
    for x, y, radio_s in bulevar["bulevar_setos"]:
        n = round(2 * math.pi * radio_s / 0.72)
        for k in range(n):
            q = (x + radio_s * math.cos(2 * math.pi * k / n), y + radio_s * math.sin(2 * math.pi * k / n))
            if cabe.contains(Point(q)):
                setos.append([r1(q[0]), r1(q[1])])
    # Donde hay un modelo propio el arbolado lo pone el modelo
    vacios, plazas = hechos()["sin_arboles"], [box(*z) for z in hechos()["sin_relleno"]]
    limpio = lambda lista: [a for a in lista if all(math.dist(a[:2], q[:2]) > q[2] for q in vacios)]
    arboles, palmas, arbustos = limpio(arboles), limpio(palmas), limpio(arbustos)
    luminarias = [a for a in luminarias if not any(z.contains(Point(a[:2])) for z in plazas)]
    propios = shapely.STRtree(reservados())
    fuera = lambda lista: [a for a in lista if not propios.query(Point(a[:2]), predicate="within").size]
    arboles, palmas, arbustos, luminarias, estacionados = fuera(arboles), fuera(palmas), fuera(arbustos), fuera(luminarias), fuera(estacionados)
    paradas = [[r1(p[0]), r1(p[1])] for e, p in fijo(("highway", "bus_stop")) if orilla.contains(Point(p)) and not no_calle.contains(Point(p))]
    # Celdas de 200 m con algo de la red, para saber cuándo animar
    celdas = sorted({(int((p[0] - OESTE) // 200)) * 100 + int((p[1] - SUR) // 200) for p in nodo.values()})
    cosas = dict(faroles=faroles, luminarias=luminarias, estacionados=estacionados, bancas=bancas, semaforos=semaforos, fuentes=[], estatuas=[], paradas=paradas, mesas=[], portales=[],
                 arboles=arboles, palmas=palmas, arbustos=arbustos, jardines=jardines, anuncios=anuncios, senales=senales, gasolineras=gasolineras, juegos=[[r1(x), r1(y), k, r] for x, y, k, r in juegos],
                 esculturas=[p for p in bulevar["bulevar_piezas"] if camellon.contains(Point(p[1:3])) or print("fuera del camellón", p)], setos=setos, elevados=salida_e, peatonales=[])  # los puentes peatonales los pone pasos.py
    salida = dict(origen=[OESTE, SUR], escala=ESCALA, nodos=nodos, calles=calles, puntos=delta(puntos), pasos=pasos, celdas=celdas, bloques=[k for k, *_ in tareas], agora=bulevar["bulevar_hundido"][0], **cosas)
    indice = json.loads((OUT / "indice.json").read_text())
    (OUT / "indice.json").write_text(json.dumps({**indice, "avenidas": salida["bloques"]}, separators=(",", ":")))
    (OUT / "avenidas.json").write_text(json.dumps(salida, separators=(",", ":"), ensure_ascii=False))
    print("tramos", len(red), "nodos", len(nodos), {k: len(v) for k, v in cosas.items() if v}, "KB", (OUT / "avenidas.json").stat().st_size // 1000)


if __name__ == "__main__":
    main()
