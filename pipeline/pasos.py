"""Puentes peatonales: por dónde cruza cada uno, dónde se apoya y por dónde baja.

Va después de ajusta.py. OSM trae el eje del puente y a veces el de sus rampas, pero dibujado a mano: muchas puntas quedaban sobre
el arroyo. Aquí se conserva el cruce y se busca a cada lado el lugar libre más cercano donde quepa la bajada, entre la guarnición y
las casas. Si el mapa trae el doblez largo de una rampa se hace rampa; si no, escalera. Repetirlo no cambia nada.

uv run --with 'shapely>=2.1' --with numpy python pipeline/pasos.py
"""
import gzip
import json
import math
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box

from trazo import en, via_de
from zona import BLOQUE, KX, KY, LAT0, LON0, OESTE, OUT, RAW, SUR, modelos

LIBRE, ANCHO, PASILLO = 6.3, 2.0, 2.4  # metros del piso del puente sobre la calle, ancho de la bajada y del puente
PERALTE, HUELLA, DESCANSO, PENDIENTE = 0.175, 0.3, 1.4, 0.1
xy = lambda p: ((p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY)
esquina = lambda k: np.array([OESTE, SUR]) + np.array(list(map(int, k.split("_")))) * BLOQUE
abre = lambda d, o: np.cumsum(np.array(d).reshape(-1, 2), axis=0) / 10 + o
partes = lambda g, tipo="Polygon": [p for p in getattr(g, "geoms", [g]) if p.geom_type == tipo and not p.is_empty]
cuenta = Counter()
av = json.loads((OUT / "avenidas.json").read_text())
bloques = {f.stem: json.loads(f.read_text()) for f in sorted((OUT / "bloques").glob("*.json"))}

# ---------- terreno ----------
R = json.loads((OUT / "relieve.json").read_text())["cerca"]
Z = np.cumsum(np.array(R["z"]).reshape(R["rows"], R["cols"]), axis=1) / 10


def suelo(x, y):
    u, v = (x - R["west"]) / R["step"], (y - R["south"]) / R["step"]
    i, j = int(u), int(v)
    a, b = u - i, v - j
    so, se, no, ne = Z[j, i], Z[j, i + 1], Z[j + 1, i], Z[j + 1, i + 1]
    return float(so + (se - so) * a + (ne - se) * b if a >= b else so + (no - so) * b + (ne - no) * a)


# ---------- lo que no se puede pisar ----------
def banda(p, u, a0, a1, b0, b1):
    """Rectángulo: `a` hacia donde apunta u, `b` a su izquierda."""
    n = (-u[1], u[0])
    return Polygon([(p[0] + u[0] * a + n[0] * b, p[1] + u[1] * a + n[1] * b) for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))])


def patio(a, o):
    """Frente bardeado de una casa: la barda va al paño de la banqueta y sus costados llegan `fondo` hacia adentro."""
    p, q, fondo = np.array(a[:2]) / 10 + o, np.array(a[2:4]) / 10 + o, a[4] / 10
    d = (q - p) / max(math.dist(p, q), 0.01)
    n = np.array((d[1], -d[0])) * fondo
    return Polygon([p, q, q - n, p - n])


def capas(f):
    o, c = esquina(f.stem), gzip.decompress(f.read_bytes())
    nt = int(np.frombuffer(c, "<u4", 1)[0])
    trozos = np.frombuffer(c, "<u4", nt * 2, 8).reshape(-1, 2).astype(int)
    tv, ti = trozos.sum(0)
    ind = np.frombuffer(c, "<u4", ti, 8 + nt * 8).astype(int) + np.repeat(np.r_[0, np.cumsum(trozos[:, 0])[:-1]], trozos[:, 1])
    t = np.frombuffer(c, "<u2", tv * 3, 8 + nt * 8 + int(ti) * 4).reshape(-1, 3).astype(int)[ind.reshape(-1, 3)]
    return shapely.polygons(t[:, :, :2] / av["escala"] + o), t[:, 0, 2]


piezas = [capas(f) for f in sorted((OUT / "vias").glob("*.bin"))]
T, capa = (np.concatenate([p[n] for p in piezas]) for n in (0, 1))
pista, acera = T[np.isin(capa, (0, 8))], T[capa == 1]
PISTA, ACERA = shapely.STRtree(pista), shapely.STRtree(acera)
casas, firme = list(modelos()), []
for k, b in bloques.items():
    o = esquina(k)
    casas += [Polygon(r[0], r[1:]) for e in b["e"] for r in [[abre(a, o) for a in e[4]]]]
    firme += [LineString(abre(l, o)).buffer(w / 20, cap_style="flat") for clase, w, l in b["c"] if clase in (0, 2, 3) and any(l[2:])]
    firme += [Polygon(abre(an[0], o)) for t, an in b["a"] if t in ("agua", "zanja")]
    firme += [patio(a, o).buffer(0.2) for a in b.get("b", [])]
# Cajones de estacionamiento, igual que los guarda plazas.py
cajones = np.fromfile(OUT / "cajones.bin", np.dtype([("x", "<u2"), ("y", "<u2"), ("r", "u1"), ("s", "u1")]))
n = 0
for k, m in json.loads((OUT / "cajones.json").read_text()).items():
    o = esquina(k)
    for x, y, r, _ in cajones[n:n + m].tolist():
        a = r / 256 * math.tau
        firme.append(banda((x / 10 + o[0], y / 10 + o[1]), (math.cos(a), math.sin(a)), -2.5, 2.5, -1.3, 1.3))
    n += m
losa = []
for medio, _, est, *_ in av["elevados"]:
    s, m = np.array(est, float).reshape(-1, 4) / [10, 10, 100, 1000], medio + 0.5
    for p, q in zip(s, s[1:]):
        if math.dist(p[:2], q[:2]) > 0.05:
            losa.append(Polygon([(e[0] + l * math.sin(e[3]) * m, e[1] - l * math.cos(e[3]) * m) for e, l in ((p, 1), (q, 1), (q, -1), (p, -1))]).buffer(0))
FIRME = shapely.STRtree(shapely.make_valid(np.array(casas + firme + losa, dtype=object)))
CASAS, LOSA = shapely.STRtree(shapely.make_valid(np.array(casas, dtype=object))), shapely.STRtree(losa)
RED = [(LineString(np.cumsum(np.array(c[7]).reshape(-1, 2), axis=0) / 10)) for c in av["calles"]]
ARBOL_RED = shapely.STRtree(RED)

# ---------- puentes del mapa ----------
osm = json.loads((RAW / "osm.json").read_text())["elements"]
pies = [e for e in osm if e["type"] == "way" and e.get("tags", {}).get("highway") in ("footway", "pedestrian", "steps") and len(e["geometry"]) > 1]
grandes = shapely.STRtree([LineString([xy(p) for p in e["geometry"]]) for e in osm if e["type"] == "way" and via_de(e.get("tags", {})) in ("trunk", "primary", "secondary") and len(e["geometry"]) > 1])
union = {}
for e in pies:
    if e["tags"].get("bridge", "no") == "no":
        for n in (e["nodes"][0], e["nodes"][-1]):
            union.setdefault(n, []).append([xy(p) for p in (e["geometry"] if e["nodes"][0] == n else e["geometry"][::-1])])


def cruce(p):
    """El tramo que atraviesa la avenida: el que corta más carriles de frente."""
    def corta(k):
        l, n = LineString(p[k:k + 2]), 0
        u = (p[k + 1] - p[k]) / max(l.length, 0.01)
        for i in ARBOL_RED.query(l, predicate="intersects"):
            v = en(RED[i], RED[i].project(l.intersection(RED[i]).centroid))[1]
            n += abs(u[0] * v[1] - u[1] * v[0]) > 0.5
        return n, l.length
    return max(range(len(p) - 1), key=corta)


def bajada(p, sale, hacia, alto, tipo, largo=0):
    """Tramos desde la punta p del puente y las bandas de su huella. Un tramo: clase (0 descanso, 1 escalera, 2 rampa), de dónde a dónde, alturas de 1 (puente) a 0 (suelo) y ancho."""
    a, M, A = np.array(hacia), PASILLO / 2, ANCHO
    b = np.array((-a[1], a[0])) * (1 if a[0] * sale[1] - a[1] * sale[0] > 0 else -1)  # a escuadra aunque el puente llegue sesgado
    medio = largo or math.ceil(alto / PERALTE / 2) * HUELLA
    clase = 2 if tipo == "rampa" else 1
    q0 = p + a * M
    q1 = q0 + a * medio
    q2 = q1 + a * DESCANSO
    sube = [(0, p - a * M, q0, 1, 1, PASILLO), (clase, q0, q1, 1, 0.5, A)]
    if tipo == "recta":
        q3 = q2 + a * medio
        return [*sube, (0, q1, q2, 0.5, 0.5, A), (clase, q2, q3, 0.5, 0, A)], [(p, a, -M, M + medio * 2 + DESCANSO + 0.9, -M, M, 0)]
    vuelta = A + 0.2  # el segundo tramo regresa junto al primero
    w = q1 + b * vuelta
    return ([*sube, (0, q1 + b * vuelta / 2, q2 + b * vuelta / 2, 0.5, 0.5, A + vuelta), (clase, w, w - a * medio, 0.5, 0, A)],
            [(p, a, -M, M + medio + DESCANSO, -M, M, 0), (p, a, M - 1, M + medio + DESCANSO, vuelta - A / 2, vuelta + A / 2, 1)])


def planta(bandas, sale):
    """Huella de la bajada. El segundo tramo de una vuelta va del lado de `sale`."""
    g = []
    for p, a, a0, a1, b0, b1, doble in bandas:
        lado = a[0] * sale[1] - a[1] * sale[0]
        g.append(banda(p, a, a0, a1, *((b0, b1) if not doble or lado > 0 else (-b1, -b0))))
    return shapely.union_all(g)


salida, huellas, lineas, sin_lugar = [], [], [], []
for e in pies:
    if e["tags"].get("bridge", "no") == "no":
        continue
    l = LineString([xy(p) for p in e["geometry"]]).simplify(0.5)
    if l.length < 20 or not len(grandes.query(l, predicate="crosses")) or not len(ARBOL_RED.query(l, predicate="crosses")):
        continue
    encima = shapely.union_all(np.array(losa, dtype=object)[LOSA.query(l, predicate="dwithin", distance=2.5)])
    if l.intersection(encima.buffer(2.5)).length > l.length * 0.6:
        cuenta["banquetas de un puente de autos, sin puente propio"] += 1
        continue
    p = np.array(l.coords)
    k = cruce(p)
    nodos = e["nodes"]
    mejores = []
    for orden in (1, -1):
        q = p if orden > 0 else p[::-1]
        i = k + 1 if orden > 0 else len(p) - 1 - k
        punta, cola = q[i], q[i:]
        u = (q[i] - q[i - 1]) / math.dist(q[i], q[i - 1])
        largo_cola = LineString(cola).length if len(cola) > 1 else 0
        # Hacia dónde baja según el mapa: el doblez del propio puente o la escalera que le sigue
        sigue = union.get(nodos[-1] if orden > 0 else nodos[0], [])
        rumbos = [np.array(cola[1]) - cola[0]] if len(cola) > 1 else [np.array(s[1]) - s[0] for s in sigue]
        mejores.append((punta, u, largo_cola, rumbos))
    # El pasillo va a nivel, LIBRE metros sobre el punto más alto que cruza, igual que en avenidas.ts
    cima = LIBRE + max(suelo(*l.interpolate(d).coords[0]) for d in np.arange(0, l.length, 4)) + 0.15

    def busca(corre, aire=0.35):
        """La mejor bajada de cada lado con el puente recorrido `corre` metros a lo largo de la avenida."""
        elegidas, total, frente = [], abs(corre) * 0.5, mejores[0][1]
        for punta, u, largo_cola, rumbos in mejores:
            r = ARBOL_RED.query_nearest(Point(punta))[0]
            v = np.array(en(RED[r], RED[r].project(Point(punta)))[1])
            if abs(v @ u) > 0.8:
                v = np.array((-u[1], u[0]))
            # Los dos lados se recorren parejo, aunque cada sentido de la avenida apunte al revés
            v = v * (1 if v[0] * frente[1] - v[1] * frente[0] > 0 else -1)
            base, mejor = punta + v * corre, None
            tipos = [("rampa", a) for a in (32, 28, 24)] if largo_cola > 45 else []
            for avance in np.arange(-8, 22.1, 0.5):
                c = base + u * avance
                piso = PASILLO / 2 + aire - 0.05
                if PISTA.query(Point(c).buffer(piso), predicate="intersects").size:
                    continue
                paso = LineString([base - u * 8, c]).buffer(1.5, cap_style="flat")
                if CASAS.query(paso, predicate="intersects").size:
                    break
                for tipo, pierna in [*tipos, ("recta", 0), ("vuelta", 0), ("frente", 0)]:
                    for s in (1, -1):
                        hacia = u if tipo == "frente" else v * s
                        if tipo == "frente" and s < 0:
                            continue
                        for lado in ((1,) if tipo in ("recta", "frente") else (1, -1)):
                            sale = u * lado if tipo != "frente" else v
                            alto = cima - suelo(*(c + hacia * (13 if tipo in ("recta", "frente") else 2)))
                            tramos, bandas = bajada(c, sale, hacia, alto, "recta" if tipo == "frente" else tipo, pierna)
                            g = planta(bandas, sale)
                            costo = abs(avance) * 0.35 + {"rampa": -12, "recta": 0, "vuelta": 1.5, "frente": 2}[tipo]
                            if rumbos:
                                n = max(float(r0 @ hacia) / (np.hypot(*r0) or 1) for r0 in rumbos)
                                costo += (1 - n) * 2
                            if mejor and costo >= mejor[0]:
                                continue
                            ancha = g.buffer(aire, join_style="mitre")
                            if PISTA.query(ancha, predicate="intersects").size or FIRME.query(ancha, predicate="intersects").size:
                                continue
                            j = ACERA.query(g, predicate="intersects")
                            costo += shapely.area(shapely.intersection(acera[j], g)).sum() * 0.08
                            if not mejor or costo < mejor[0]:
                                mejor = (costo, c, tramos, g, tipo)
            if not mejor:
                return None
            elegidas.append(mejor)
            total += mejor[0]
        return total, elegidas

    opciones = [r for r in map(busca, (0, 3, -3, 6, -6, 9, -9)) if r]
    for aire, corre in ((0.1, (0, 3, -3, 6, -6, 9, -9)), (0.35, (13, -13, 18, -18, 24, -24))):  # en una banqueta angosta, más justo; si ni así, más lejos
        opciones = opciones or [r for c in corre if (r := busca(c, aire))]
    centro = [round(float(v)) for v in l.interpolate(0.5, normalized=True).coords[0]]
    if not opciones:
        sin_lugar.append((centro, round(l.length)))
        continue
    _, lados = min(opciones, key=lambda r: r[0])
    a, b = (m[1] for m in lados[::-1])
    cubierta = LineString([a, b])
    u = (b - a) / cubierta.length
    # Columnas donde no estorban: en las puntas y, si cabe, en los camellones
    libres = []
    for d in np.arange(6, cubierta.length - 6, 0.5):
        q = a + u * d
        if not PISTA.query(Point(q).buffer(0.95), predicate="intersects").size and not FIRME.query(Point(q).buffer(0.8), predicate="intersects").size:
            libres.append(d)
    pilas = []
    while libres:
        cortes = [0, *sorted(pilas), cubierta.length]
        d = max(libres, key=lambda d: min(abs(d - c) for c in cortes))
        if min(abs(d - c) for c in cortes) < 9:
            break
        pilas.append(d)
    dm = lambda q: [round(float(q[0]) * 10), round(float(q[1]) * 10)]
    salida.append(dict(eje=dm(a) + dm(b), pilas=[v for d in sorted(pilas) for v in dm(a + u * d)],
                       bajadas=[[[c, *dm(p0), *dm(p1), round(t0 * 100), round(t1 * 100), round(w * 100)] for c, p0, p1, t0, t1, w in m[2]] for m in lados[::-1]]))
    huellas += [m[3] for m in lados]
    lineas.append(cubierta)
    cuenta["puentes"] += 1
    for m in lados:
        cuenta[m[4]] += 1
av["peatonales"] = salida

# ---------- lo que estaba en su lugar ----------
huella, cubierta = shapely.union_all(huellas), shapely.union_all([l.buffer(PASILLO / 2, cap_style="flat") for l in lineas])
shapely.prepare(huella), shapely.prepare(cubierta)
for nombre, bajo, alto in (("arboles", 2, 3.2), ("palmas", 1.5, 2.6), ("arbustos", 0.8, 0), ("jardines", 0.8, 0), ("luminarias", 0.5, 1), ("anuncios", 2, 5), ("senales", 1, 3.5), ("bancas", 1.2, 0), ("faroles", 0.5, 1)):
    g = shapely.points(np.array([a[:2] for a in av[nombre]], float).reshape(-1, 2))
    fuera = shapely.dwithin(g, huella, bajo) | (alto > 0) & shapely.dwithin(g, cubierta, alto)
    cuenta[nombre + " fuera"] = int(fuera.sum())
    av[nombre] = [a for a, f in zip(av[nombre], fuera) if not f]
(OUT / "avenidas.json").write_text(json.dumps(av, separators=(",", ":"), ensure_ascii=False))
for k, b in bloques.items():
    antes, o = json.dumps(b), esquina(k)
    # Con la huella apuntada entre lo que tiene modelo propio, el visor no pone ahí postes, autos ni plantas de colonia
    b["m"] = [m for m in b.get("m", []) if not (len(m) == 10 and m[8:] == [0, 0])]
    zona = box(*o, *(o + BLOQUE))
    if huella.intersects(zona):
        for h in huellas:
            for q in partes(h.intersection(zona)):
                for r in partes(q.minimum_rotated_rectangle):
                    d = np.round((np.array(r.exterior.coords)[:4] - o) * 10).astype(int)
                    b["m"].append([*np.vstack([d[:1], np.diff(d, axis=0)]).ravel().tolist(), 0, 0])
    if b["t"] and (huella.intersects(zona) or cubierta.intersects(zona)):
        t = np.array(b["t"]).reshape(-1, 3)
        g = shapely.points(t[:, :2] / 10 + o)
        fuera = shapely.dwithin(g, huella, 0.9) | shapely.dwithin(g, cubierta, 2.2)
        cuenta["árboles de colonia fuera"] += int(fuera.sum())
        b["t"] = t[~fuera].ravel().tolist()
    if json.dumps(b) != antes:
        (OUT / f"bloques/{k}.json").write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))
print(dict(cuenta), "sin lugar", sin_lugar)
