"""Abre la banqueta de las avenidas donde les llega una calle de colonia, y el camellón donde la calle sigue hasta el otro sentido.
avenidas.py solo redondea los cruces entre avenidas: las demás calles topaban con la banqueta y el prado corridos.

Va después de ejes.py y antes de calles.py. Trabaja sobre vias/*.bin: dentro de la bocacalle la banqueta pasa a ser arroyo, con sus
esquinas redondeadas y su guarnición. Repetirlo no cambia nada.

uv run --with 'shapely>=2.1' --with numpy python pipeline/bocas.py
"""
import gzip
import json
import math
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import LineString, Point, box

from trazo import ESCALA, RODADAS, via_de
from zona import BLOQUE, KX, KY, LAT0, LON0, OESTE, OUT, RAW, SUR

ARROYO, BANQUETA, VERDE, BORDILLO, AMARILLO, RADIO, CANTO = 0, 1, 3, 4, 7, 2.5, 0.15
ALTAS = (1, 2, 3, 4, 7)  # banqueta, arenero, verde, bordillo y guarnición amarilla
MITRA = dict(join_style="mitre")
CENTRO = box(-1250, -750, 1700, 750)
cuenta = Counter()
partes = lambda g, tipo="Polygon": [p for p in getattr(g, "geoms", [g]) if p.geom_type == tipo and not p.is_empty]
esquina = lambda k: np.array([OESTE, SUR]) + np.array(list(map(int, k.split("_")))) * BLOQUE
av = json.loads((OUT / "avenidas.json").read_text())
assert av["escala"] == ESCALA

vias = {}
for f in sorted((OUT / "vias").glob("*.bin")):
    crudo, o = gzip.decompress(f.read_bytes()), esquina(f.stem)
    nt, nb = np.frombuffer(crudo, "<u4", 2).astype(int)
    trozos = np.frombuffer(crudo, "<u4", nt * 2, 8).reshape(-1, 2).astype(int)
    nv, ni = trozos.sum(0)
    p = 8 + nt * 8
    ind = np.frombuffer(crudo, "<u4", ni, p).astype(int) + np.repeat(np.r_[0, np.cumsum(trozos[:, 0])[:-1]], trozos[:, 1])
    ver = np.frombuffer(crudo, "<u2", nv * 3, p + ni * 4).reshape(-1, 3).astype(int)
    borde = np.frombuffer(crudo, "<u2", nb * 4, p + ni * 4 + nv * 6).reshape(-1, 4).astype(int)
    t = ver[ind.reshape(-1, 3)]
    vias[f.stem] = dict(t=t, capa=t[:, 0, 2], trozo=np.repeat(np.arange(nt), trozos[:, 1] // 3), borde=borde, g=shapely.polygons(t[:, :, :2] / ESCALA + o))
g, capa = (np.concatenate([v[n] for v in vias.values()]) for n in ("g", "capa"))
arroyo, alta = g[capa == ARROYO], g[np.isin(capa, (BANQUETA, BORDILLO))]
ARBOL_A, ARBOL_B = shapely.STRtree(arroyo), shapely.STRtree(alta)
verde, macizo = g[capa == VERDE], g[np.isin(capa, ALTAS)]
ARBOL_V, ARBOL_M = shapely.STRtree(verde), shapely.STRtree(macizo)

# ---------- calles que se quedan cortas ----------
# Su cruce en el mapa es con la avenida, pero al ensancharla, angostarla o centrar la calle quedó un hueco: se alargan hasta el arroyo.
# Las que en el mapa terminan solas son privadas y cerradas: ahí se quedan.
cruces = Counter(n for e in json.loads((RAW / "osm.json").read_text())["elements"] if e["type"] == "way" and via_de(e.get("tags", {})) in RODADAS
                 for n in {*zip(e["nodes"], ((p["lon"], p["lat"]) for p in e["geometry"]))})
cruces = shapely.STRtree(shapely.points([((x - LON0) * KX, (y - LAT0) * KY) for (_, (x, y)), n in cruces.items() if n > 1]))
for f in sorted((OUT / "bloques").glob("*.json")):
    b, o, cambia = json.loads(f.read_text()), esquina(f.stem), False
    suyas = [(c, np.cumsum(np.array(c[2]).reshape(-1, 2), axis=0) / 10 + o) for c in b["c"] if c[0] == 0 and c[1] >= 60 and any(c[2][2:])]
    if not suyas:
        continue
    arbol = shapely.STRtree([LineString(p) for _, p in suyas])
    for n, (c, p) in enumerate(suyas):
        for punta in (0, -1):
            a = Point(p[punta])
            if not ((p[punta] > o) & (p[punta] < o + BLOQUE)).all() or len(arbol.query(a, predicate="dwithin", distance=1)) > 1 or not len(cruces.query(a, predicate="dwithin", distance=5)):
                continue
            i = ARBOL_A.query(a, predicate="dwithin", distance=8)
            d = shapely.distance(arroyo[i], a) if len(i) else []
            if not len(d) or min(d) < 0.05:
                continue
            q = shapely.get_coordinates(shapely.shortest_line(a, arroyo[i[np.argmin(d)]]))[1]
            q = q + (q - p[punta]) / min(d) * 0.8
            p = np.vstack([q, p]) if punta == 0 else np.vstack([p, q])
            r = np.round((p - o) * 10).astype(int)
            c[2], cambia = np.vstack([r[:1], np.diff(r, axis=0)]).ravel().tolist(), True
            cuenta["calles alargadas"] += 1
    if cambia:
        f.write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))

# ---------- bocacalles ----------
bocas, ejes, vistas, cortes = [], [], [], []
# Bajo un puente alto la calle sigue de frente aunque entre los dos prados no haya arroyo
bajo = []
for medio, _, est, *_ in av["elevados"]:
    s = np.array(est, float).reshape(-1, 4) / [10, 10, 100, 1000]
    bajo += [LineString([a[:2], b[:2]]).buffer(medio + 3) for a, b in zip(s, s[1:]) if min(a[2], b[2]) > 4 and math.dist(a[:2], b[:2]) > 0.05]
bajo = shapely.union_all(bajo)
shapely.prepare(bajo)


def abre(q, eje, pista, franja, w):
    """Apunta la boca q con sus esquinas redondeadas: el rincón entre la calle y la avenida también es arroyo."""
    zona = q.buffer(RADIO + 1.5)
    junta = shapely.union_all([pista.intersection(zona), franja.intersection(zona)], grid_size=0.01)
    bocas.append(shapely.union_all([q, junta.buffer(RADIO, quad_segs=5).buffer(-RADIO, quad_segs=5).intersection(zona).difference(pista)], grid_size=0.01).buffer(0.02, **MITRA).simplify(0.03))
    p = shapely.get_coordinates(eje)
    if math.dist(p[0], p[-1]) > 0.5:
        ejes.append([*p[0], *p[-1], w])


for f in sorted((OUT / "bloques").glob("*.json")):
    o = esquina(f.stem)
    for clase, ancho, l in json.loads(f.read_text())["c"]:
        if clase or ancho < 60 or not any(l[2:]):
            continue
        p, w = np.cumsum(np.array(l).reshape(-1, 2), axis=0) / 10 + o, ancho / 20
        p = p[np.r_[True, np.any(np.diff(p, axis=0), axis=1)]]
        # Algunas calles acaban un metro antes del arroyo: se busca un poco más allá de sus puntas
        punta = lambda a, b: a + (a - b) * 1.5 / math.dist(a, b)
        linea = LineString([punta(p[0], p[1]), *p, punta(p[-1], p[-2])])
        franja = linea.buffer(w, cap_style="flat")
        cerca = ARBOL_B.query(franja, predicate="intersects")
        prado = ARBOL_V.query(linea, predicate="intersects")
        if not len(cerca) and not len(prado) or franja.intersects(CENTRO):
            continue
        pista = shapely.union_all(arroyo[ARBOL_A.query(franja.buffer(6), predicate="intersects")], grid_size=0.01)
        for q in partes(shapely.union_all(shapely.intersection(alta[cerca], franja), grid_size=0.01).buffer(0.03).buffer(-0.03)):
            # Solo lo que la calle atraviesa de frente para entrar a la avenida; una calle que corre pegada a la banqueta no la borra
            eje = linea.intersection(q)
            # o que entra muy de lado, si de veras termina en el arroyo
            entra = eje.length < 14 and q.area < 2 * w * 24 and any(pista.contains(Point(v)) and q.dwithin(Point(v), 9) for v in (p[0], p[-1]))
            if eje.length < 0.6 or q.area < 1 or q.area > 2 * w * 9 and not entra or not pista.dwithin(q, 0.1):
                continue
            c = shapely.get_coordinates(q.centroid)[0]
            if any(math.dist(c, v) < 1 for v in vistas):  # la misma calle viene en los dos bloques
                continue
            vistas.append(c)
            abre(q, eje, pista, franja, w)
        if not len(prado):
            continue
        # El camellón que la calle atraviesa de un sentido al otro
        alto = shapely.union_all(shapely.intersection(macizo[ARBOL_M.query(franja, predicate="intersects")], franja), grid_size=0.01)
        # Cada punta del paso da al arroyo, sigue bajo un puente o es donde la calle se vuelve avenida
        sigue = lambda v: pista.dwithin(v, 0.3) or bajo.contains(v) or min(v.distance(Point(p[k])) for k in (0, -1)) < 1.8 and pista.dwithin(v, 6)
        for eje in partes(shapely.line_merge(linea.intersection(alto.buffer(0.05))), "LineString"):
            if not 0.6 < eje.length < 45 or not shapely.union_all(verde[prado]).intersects(eje) or not all(sigue(Point(eje.coords[k])) for k in (0, -1)):
                continue
            c = eje.centroid.coords[0]
            if any(math.dist(c, v) < 1 for v in cortes):
                continue
            cortes.append(c)
            # Las cuñas que quedan a los lados son parte del mismo paso
            for q in partes(alto.intersection(eje.buffer(w * 1.6)).buffer(0.03).buffer(-0.03)):
                if q.dwithin(eje, w * 0.6):
                    abre(q, eje, pista, franja, w)
print("bocacalles", len(vistas), "camellones abiertos", len(cortes))
if not bocas:
    raise SystemExit
BOCAS = shapely.STRtree(bocas)

# ---------- triángulos y guarnición ----------
for k, v in vias.items():
    o = esquina(k)
    alto = np.isin(v["capa"], ALTAS)
    i, j = BOCAS.query(v["g"], predicate="intersects")
    toca = {}
    for a, b in zip(i, j):
        if alto[a]:
            toca.setdefault(a, []).append(bocas[b])
    if not toca:
        continue
    salen = [[] for _ in range(v["trozo"].max() + 1)]
    for n, (t, c) in enumerate(zip(v["t"], v["trozo"])):
        if n not in toca:
            salen[c].append(t)
            continue
        boca, capa, tri = shapely.union_all(toca[n]), int(t[0, 2]), v["g"][n]
        canto = boca.buffer(CANTO, **MITRA).difference(boca)
        piezas = [(capa, tri.difference(boca))]
        piezas.append((ARROYO, tri.intersection(boca)))
        if capa in (BANQUETA, VERDE):
            piezas.append((BORDILLO if capa == BANQUETA else AMARILLO, tri.intersection(canto)))
            piezas[0] = (capa, tri.difference(boca).difference(canto))
        for capa, pieza in piezas:
            for q in partes(pieza):
                for r in partes(shapely.constrained_delaunay_triangles(q)):
                    p = np.round((shapely.get_coordinates(shapely.orient_polygons(r))[:3] - o) * ESCALA).astype(int).clip(0, BLOQUE * ESCALA)
                    if abs(np.cross(p[1] - p[0], p[2] - p[0])) > 1:
                        salen[c].append(np.c_[p, [capa] * 3])
    # La guarnición que cerraba la boca se quita y aparece la de sus costados, solo donde había banqueta
    l = shapely.linestrings(v["borde"].reshape(-1, 2, 2) / ESCALA + o)
    mias = shapely.union_all(np.array(bocas, dtype=object)[np.unique(j)])
    linea = [q for s in shapely.difference(l, mias.buffer(0.03)) for q in partes(s, "LineString")]
    suelo = [q for n in toca if v["capa"][n] in (BANQUETA, BORDILLO, VERDE, AMARILLO) for q in partes(v["g"][n].buffer(-0.01).intersection(mias.boundary), "LineString")]
    pista = shapely.STRtree(v["g"][v["capa"] == ARROYO])
    suelo = [q for q in suelo if not len(pista.query(q.interpolate(0.5, normalized=True), predicate="dwithin", distance=0.06))]
    borde = []
    for q in linea + suelo:
        c = np.round((np.array(q.coords) - o) * ESCALA).astype(int).clip(0, BLOQUE * ESCALA)
        borde += [[*a, *b] for a, b in zip(c, c[1:]) if (a != b).any()]
    vertices, indices, trozos = [], [], []
    for ts in salen:
        todos = np.concatenate(ts).reshape(-1, 3)
        _, primero, inv = np.unique(todos, axis=0, return_index=True, return_inverse=True)
        orden = np.argsort(primero)  # en el orden en que aparecen se comprime a la mitad
        vertices.append(todos[primero[orden]]); indices.append(np.argsort(orden)[inv.ravel()]); trozos.append([len(primero), inv.size])
    crudo = (np.array([len(trozos), len(borde)], "<u4").tobytes() + np.array(trozos, "<u4").tobytes() + np.concatenate(indices).astype("<u4").tobytes()
             + np.concatenate(vertices).astype("<u2").tobytes() + np.array(borde, "<u2").tobytes())
    (OUT / f"vias/{k}.bin").write_bytes(gzip.compress(crudo, 9, mtime=0))
    cuenta["bloques"] += 1

# ---------- lo que estaba plantado enfrente ----------
E = np.array(ejes)
medio, rumbo = (E[:, :2] + E[:, 2:4]) / 2, E[:, 2:4] - E[:, :2]
rumbo /= np.maximum(np.hypot(*rumbo.T), 0.01)[:, None]


def enfrente(x, y, margen, fondo):
    """En qué boca cae un punto y qué tan al lado de su eje."""
    d = np.array([x, y]) - medio
    largo, lado = (d * rumbo).sum(1), d[:, 1] * rumbo[:, 0] - d[:, 0] * rumbo[:, 1]
    si = np.flatnonzero((np.abs(largo) < np.hypot(*(E[:, 2:4] - E[:, :2]).T) / 2 + fondo) & (np.abs(lado) < E[:, 4] + margen))
    return (si[0], lado[si[0]]) if len(si) else None


BOCA = shapely.union_all(bocas)
shapely.prepare(BOCA)
fuera = set()
for m, a in enumerate(av["luminarias"]):
    p = Point(a[:2])
    if len(ARBOL_V.query(p, predicate="dwithin", distance=0.6)):
        # En un camellón se recorre a lo largo del prado, a donde termina el paso
        if BOCA.dwithin(p, 0.7):
            resto = shapely.union_all(verde[ARBOL_V.query(p, predicate="dwithin", distance=16)], grid_size=0.01).buffer(0.25).difference(BOCA.intersection(p.buffer(30)).buffer(1)).buffer(-0.5)
            if resto.is_empty or resto.distance(p) > 15:
                fuera.add(m)
            else:
                a[:2] = [round(float(v), 1) for v in shapely.get_coordinates(shapely.shortest_line(p, resto))[1]]
            cuenta["luminarias de camellón " + ("fuera" if m in fuera else "recorridas")] += 1
    elif h := enfrente(a[0], a[1], 0.5, 1):
        n, lado = h
        corre = math.copysign(E[n, 4] + 1.4, lado) - lado
        a[0], a[1] = round(float(a[0] - rumbo[n, 1] * corre), 1), round(float(a[1] + rumbo[n, 0] * corre), 1)
        cuenta["luminarias recorridas"] += 1
av["luminarias"] = [a for m, a in enumerate(av["luminarias"]) if m not in fuera]
for nombre, margen in (("arboles", 0.8), ("palmas", 0.8), ("arbustos", 0.5), ("jardines", 0.5), ("bancas", 0.9), ("faroles", 0.5), ("setos", 0.5)):
    toca = shapely.dwithin(shapely.points(np.array([a[:2] for a in av[nombre]], float).reshape(-1, 2)), BOCA, margen)
    cuenta[nombre + " de camellón fuera"] = int(toca.sum())
    av[nombre] = [a for a, f in zip(av[nombre], toca) if not f]
for nombre, margen, fondo in (("estacionados", 2.6, 5), ("arbustos", 0.6, 0.5), ("bancas", 1, 0.5), ("anuncios", 1, 0.5), ("senales", 0.5, 0.5)):
    quedan = [a for a in av[nombre] if not enfrente(a[0], a[1], margen, fondo)]
    cuenta[nombre + " fuera"] = len(av[nombre]) - len(quedan)
    av[nombre] = quedan
(OUT / "avenidas.json").write_text(json.dumps(av, separators=(",", ":"), ensure_ascii=False))
print(dict(cuenta), sum(f.stat().st_size for f in (OUT / "vias").glob("*.bin")) // 1000, "KB")
