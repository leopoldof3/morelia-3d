"""Último paso, después de ejes.py y calles.py: abre lugar a los modelos propios, remete las casas que pisan el arroyo, separa las que
se enciman y saca los árboles de donde no van. Trabaja sobre los datos ya publicados; una segunda pasada solo afina el
redondeo de unas cuantas casas.

(cd web && node herramientas/huellas.mjs)   # mide la planta de los modelos; repetir si cambia alguno
uv run --with 'shapely>=2.1' --with numpy python pipeline/ajusta.py
"""
import gzip
import json
import math
from collections import Counter, defaultdict

import numpy as np
import shapely
from shapely.geometry import Point, Polygon, box

from zona import BLOQUE, OESTE, OUT, SUR, guarda_cajas, hechos, lee_cajas, modelos

PISO = [3, 4.6, 4.2, 3, 3]  # los de colores.ts
CENTRO = box(-1250, -750, 1700, 750)  # sus calles las dibuja centro.bin
cuenta = Counter()
bloques = {f.stem: json.loads(f.read_text()) for f in sorted((OUT / "bloques").glob("*.json"))}
originales = {k: json.dumps(b) for k, b in bloques.items()}
esquina = lambda k: np.array([OESTE, SUR]) + np.array(list(map(int, k.split("_")))) * BLOQUE
abre = lambda d, o: np.cumsum(np.array(d).reshape(-1, 2), axis=0) / 10 + o
partes = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and not p.is_empty]
MITRA = dict(join_style="mitre")


def cierra(pts, o):
    """En decímetros desde la esquina del bloque y en diferencias."""
    q = np.round((np.array(pts) - o) * 10).astype(int)
    return np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist()


R = json.loads((OUT / "relieve.json").read_text())["cerca"]
Z = np.cumsum(np.array(R["z"]).reshape(R["rows"], R["cols"]), axis=1) / 10


def suelo(p):
    u = np.clip((p[:, 0] - R["west"]) / R["step"], 0, R["cols"] - 1.001)
    v = np.clip((p[:, 1] - R["south"]) / R["step"], 0, R["rows"] - 1.001)
    i, j = u.astype(int), v.astype(int)
    a, b = u - i, v - j
    # Los mismos dos triángulos por celda que dibuja el visor
    so, se, no, ne = Z[j, i], Z[j, i + 1], Z[j + 1, i], Z[j + 1, i + 1]
    return np.where(a >= b, so + (se - so) * a + (ne - se) * b, so + (no - so) * b + (ne - no) * a)


# ---------- arroyos del centro y las avenidas ----------
av, ce = (json.loads((OUT / f"{n}.json").read_text()) for n in ("avenidas", "centro"))


def arroyo(crudo, o, escala):
    """Triángulos de la capa 0 (arroyo) de una superficie empacada."""
    crudo = gzip.decompress(crudo)
    nt = int(np.frombuffer(crudo, "<u4", 1)[0])
    trozos = np.frombuffer(crudo, "<u4", nt * 2, 8).reshape(-1, 2).astype(int)
    ti, tv = trozos[:, 1].sum(), trozos[:, 0].sum()
    ind = np.frombuffer(crudo, "<u4", ti, 8 + nt * 8).astype(int)
    ver = np.frombuffer(crudo, "<u2", tv * 3, 8 + nt * 8 + int(ti) * 4).reshape(-1, 3).astype(int)
    ind = ind + np.repeat(np.r_[0, np.cumsum(trozos[:, 0])[:-1]], trozos[:, 1])
    t = ver[ind.reshape(-1, 3)]
    t = t[t[:, 0, 2] == 0]
    return shapely.polygons(t[:, :, :2] / escala + o)


PISTA = np.concatenate([arroyo((OUT / "centro.bin").read_bytes(), np.array(ce["origen"]), ce["escala"]),
                        *(arroyo(f.read_bytes(), esquina(f.stem), av["escala"]) for f in (OUT / "vias").glob("*.bin"))])
# Las de colonia van con el ancho de su clase. Un acceso de cuatro metros sí puede entrar a un edificio o pasarle por debajo
LOCAL, acceso = [], []
for k, b in bloques.items():
    for clase, ancho, l in b["c"]:
        if clase == 0 and any(l[2:]):
            LOCAL.append(shapely.LineString(abre(l, esquina(k))).buffer(ancho / 20, quad_segs=4)); acceso.append(ancho < 60)
LOCAL = shapely.difference(np.array(LOCAL, dtype=object), CENTRO)  # con puntas redondas, como en el visor
fuera = ~shapely.is_empty(LOCAL)
LOCAL, acceso = LOCAL[fuera], np.array(acceso)[fuera]
ACCESO = np.r_[np.zeros(len(PISTA), bool), acceso]
TODA = np.concatenate([PISTA, LOCAL])
ARBOL_PISTA = shapely.STRtree(TODA)


# ---------- casas ----------
clave, orden, E, P = [], [], [], []
for k, b in bloques.items():
    o = esquina(k)
    for n, e in enumerate(b["e"]):
        r = [abre(a, o) for a in e[4]]
        clave.append(k); orden.append(n); E.append(e); P.append(Polygon(r[0], r[1:]))
P = np.array(P, dtype=object)
llena = lambda gs: shapely.make_valid(np.array(gs, dtype=object))
Q = llena(P)
alto = np.array([e[0] / 10 for e in E])
cota = np.array([suelo(np.array(p.exterior.coords)[:-1]).mean() for p in P]) + alto
area = shapely.area(Q)
queda = np.ones(len(P), bool)
nueva = {}  # casa: (polígono, marca de los lados nuevos)

MODELOS = np.array(modelos(), dtype=object)
arbol_q = shapely.STRtree(Q)
encima = defaultdict(list)
for m, i in zip(*arbol_q.query(MODELOS, predicate="intersects")):
    encima[i].append(MODELOS[m])
for i, gs in encima.items():
    g = shapely.union_all(gs)
    x = Q[i].intersection(g)
    # Un roce de medio metro es la colindancia de siempre
    if x.buffer(-0.35).is_empty:
        continue
    resto = [p for p in partes(Q[i].difference(g.buffer(0.1, **MITRA)).buffer(-1.3, **MITRA).buffer(1.3, **MITRA).simplify(0.15)) if p.area > 26]
    resto = max(resto, key=lambda p: p.area, default=None)
    # Una tira de menos de cuatro metros pegada al modelo no es una casa
    if x.area > 0.45 * area[i] or resto is None or resto.buffer(-2).is_empty:
        queda[i] = False
        cuenta["casas dentro de un modelo, fuera"] += 1
    else:
        nueva[i] = (resto, "0")
        cuenta["casas recortadas por un modelo"] += 1
# Las que quedaron sin quitar dentro de la zona que ya se había marcado para un modelo
zonas = [Polygon(z) for z in hechos()["quitar_huellas"]]
for z, i in zip(*arbol_q.query(zonas, predicate="intersects")):
    if queda[i] and Q[i].intersection(zonas[z]).area > 0.3 * area[i]:
        queda[i] = False
        nueva.pop(i, None)
        cuenta["casas en zona reservada, fuera"] += 1

# El ancho de la calle es una estimación y a veces muerde la huella: la casa se remete hasta dejar medio metro de banqueta
pisan = defaultdict(list)
for i, t in zip(*ARBOL_PISTA.query(Q, predicate="intersects")):
    pisan[i].append(t)
for i, ts in pisan.items():
    if not queda[i]:
        continue
    g = nueva[i][0] if i in nueva else Q[i]
    calle = shapely.union_all(TODA[ts], grid_size=0.01)
    x = g.intersection(calle)
    if x.area < 1:
        continue
    if ACCESO[ts].all() and (x.area > 0.25 * area[i] or len(partes(g.difference(calle))) > 1):
        continue
    for fino, minimo in ((1.3, 20), (0.9, 11)):  # un cuarto chico se conserva aunque quede angosto
        resto = [p for p in partes(g.difference(calle.buffer(0.5, **MITRA)).buffer(-fino, **MITRA).buffer(fino, **MITRA).simplify(0.3)) if p.area > minimo]
        resto = max(resto, key=lambda p: p.area, default=None)
        if resto is not None:
            break
    if resto is None or x.area > 0.5 * area[i]:
        queda[i] = False
        nueva.pop(i, None)
        cuenta["casas en el arroyo, fuera"] += 1
    else:
        nueva[i] = (resto, "0")
        cuenta["casas remetidas del arroyo"] += 1

# Dos casas en el mismo lugar: la más baja cede lo que la otra tapa, y desaparece si casi no le queda nada
forma = lambda i: nueva[i][0] if i in nueva else Q[i]
a, b = arbol_q.query(Q, predicate="intersects")
si = (a < b) & queda[a] & queda[b]
a, b = a[si], b[si]
comun = shapely.area(shapely.intersection(Q[a], Q[b]))
a, b = a[comun > 2], b[comun > 2]
tapan = defaultdict(list)
for i, j in zip(a, b):
    baja, alta = (i, j) if (cota[i], -i) < (cota[j], -j) else (j, i)
    tapan[baja].append(alta)
for i in sorted(tapan, key=lambda i: cota[i]):
    g = shapely.union_all([forma(j) for j in tapan[i] if queda[j]])
    x = forma(i).intersection(g)
    if x.buffer(-0.3).is_empty:
        continue
    resto = [p for p in partes(forma(i).difference(g.buffer(-0.15, **MITRA)).buffer(-0.9, **MITRA).buffer(0.9, **MITRA).simplify(0.12)) if p.area > 12]
    resto = max(resto, key=lambda p: p.area, default=None)
    if resto is None or x.area > 0.6 * forma(i).area:
        queda[i] = False
        nueva.pop(i, None)
        cuenta["casas duplicadas, fuera"] += 1
    elif len(resto.interiors) <= len(P[i].interiors):  # un cuarto sobre la azotea no abre un hoyo abajo
        nueva[i] = (resto, "0" if i in nueva else "x")  # si de verdad queda tapado se comprueba abajo
        cuenta["casas recortadas por su vecina"] += 1


def lados(i):
    """Anillos de la casa como puntos, con la marca de cada lado."""
    salida, k = [], 0
    for r in E[i][4]:
        pts = abre(r, esquina(clave[i]))
        salida.append((pts, list(E[i][3][k:k + len(pts)])))
        k += len(pts)
    return salida


L = {}
for i, (g, nuevo) in nueva.items():
    viejos = [(pts[k], pts[(k + 1) % len(pts)], m) for pts, ms in lados(i) for k, m in enumerate(ms)]
    ls, g = shapely.linestrings(np.array([[p, q] for p, q, _ in viejos])), shapely.orient_polygons(g)
    rumbos = np.array([(q - p) / max(math.dist(p, q), 0.01) for p, q, _ in viejos])
    L[i] = []
    for r in (g.exterior, *g.interiors):
        pts, ms = np.array(r.coords)[:-1], []
        for p, q in zip(pts, np.roll(pts, -1, axis=0)):
            # Conserva la marca del lado viejo del que salió, aunque al simplificar se haya corrido un poco
            u = (q - p) / max(math.dist(p, q), 0.01)
            lejos = shapely.distance(ls, Point((p + q) / 2)) + 9 * (rumbos @ u < 0.97)
            cerca = [np.argmin(lejos)] if lejos.min() < 0.6 else []
            m = viejos[cerca[0]][2] if len(cerca) else nuevo
            if not len(cerca) and ARBOL_PISTA.query(Point((p + q) / 2), predicate="dwithin", distance=0.9).size:
                m = "2" if "2" in E[i][3] else "1"  # el paño remetido sigue siendo la fachada
            ms.append(m if m in "0x" or math.dist(p, q) > 2.6 else "0")
        L[i].append((pts, ms))
    Q[i] = g

# ---------- lados sin dibujar ----------
# Un lado x no se dibuja porque lo tapa un vecino más alto. Si ese vecino se fue o se encogió, el muro vuelve, y con ventanas si
# quedó al aire. Las mismas distancias que en construir.py.
vivas = np.flatnonzero(queda)
arbol_v = shapely.STRtree(Q[vivas])
de, sondas = [], []
for i in vivas:
    if i not in L and "x" not in E[i][3]:
        continue
    for n, (pts, ms) in enumerate(L.get(i) or lados(i)):
        for k, m in enumerate(ms):
            if m == "x":
                p, q = pts[k], pts[(k + 1) % len(pts)]
                w = max(math.dist(p, q), 0.01)
                fuera = np.array([q[1] - p[1], p[0] - q[0]]) / w
                de.append((i, n, k, w)); sondas.append([*(p + (q - p) * t + fuera * 0.7 for t in (0.06, 0.5, 0.94)), (p + q) / 2 + fuera * 1.6])
sondas, suyo = np.array(sondas), np.array([d[0] for d in de])
toca = np.zeros((len(de), 4), bool)
for t in range(4):
    l, v = arbol_v.query(shapely.points(sondas[:, t]), predicate="intersects")
    v = vivas[v]
    si = (v != suyo[l]) & ((t == 3) | (cota[v] > cota[suyo[l]]))
    toca[l[si], t] = True
toca[shapely.STRtree(MODELOS).query(shapely.points(sondas[:, 3]), predicate="intersects")[0], 3] = True
for (i, n, k, w), t in zip(de, toca):
    if not t[:3].all():
        L.setdefault(i, lados(i))[n][1][k] = "0" if t[3] or w < 2.6 else "1"
        cuenta["muros que volvieron a quedar a la vista"] += 1

# ---------- ventanas que corta un vecino ----------
# Un lado que el vecino tapa solo en parte se divide: la parte tapada queda ciega si la azotea de junto cae a media ventana
de, extremos = [], []
for i in vivas:
    for n, (pts, ms) in enumerate(L.get(i) or lados(i)):
        for k, m in enumerate(ms):
            p, q = pts[k], pts[(k + 1) % len(pts)]
            if m in "12" and (w := math.dist(p, q)) > 2.6:
                u = (q - p) / w
                fuera = np.array([u[1], -u[0]]) * 0.45
                de.append((i, n, k, w)); extremos.append([p + fuera + u * 0.15, q + fuera - u * 0.15])
extremos = np.array(extremos)
lineas = shapely.linestrings(extremos)
li, vi = arbol_v.query(lineas, predicate="intersects")
vi = vivas[vi]
si = np.array([de[l][0] for l in li]) != vi
li, vi = li[si], vi[si]
tramos = shapely.intersection(lineas[li], Q[vi])
largos = shapely.length(tramos)
tapa = defaultdict(list)
for l, v, t, w in zip(li, vi, tramos, largos):
    if w > 0.4:
        s = shapely.line_locate_point(lineas[l], shapely.points(shapely.get_coordinates(t)))
        tapa[l].append((s.min() + 0.15, s.max() + 0.15, cota[v]))
piso_de = dict(zip(tapa, suelo(extremos[list(tapa)].mean(axis=1))))
cortes = defaultdict(dict)
for l, vecinos in tapa.items():
    i, n, k, w = de[l]
    tipo, base, techo = E[i][1], piso_de[l] + 0.1, cota[i]
    niveles = max(1, round((alto[i] - 0.3) / PISO[tipo]))
    sube = techo if niveles == 1 else min(techo, base + PISO[tipo] + 0.3)
    planta = (techo - sube) / max(1, niveles - 1)
    vanos = [(base + 0.4, base + 0.85 * (sube - base))] + [(sube + planta * (j + 0.05), sube + planta * (j + 0.88)) for j in range(niveles - 1) if planta > 1]
    filas = [(s0, s1, c >= techo - 0.4 or any(y0 < c < y1 for y0, y1 in vanos)) for s0, s1, c in vecinos if c > base + 0.6]
    if not filas:
        continue
    marcas = sorted({0, w, *(0 if s < 0.5 else w if s > w - 0.5 else s for f in filas for s in f[:2])})
    piezas = []
    for s0, s1 in zip(marcas, marcas[1:]):
        m = (s0 + s1) / 2
        que = max((1 + f[2] for f in filas if f[0] - 0.3 <= m <= f[1] + 0.3), default=0)
        if piezas and (piezas[-1][2] == que or s1 - s0 < 0.5):
            piezas[-1][1] = s1
        else:
            piezas.append([s0, s1, que])
    if len(piezas) == 1 and piezas[0][2] < 2:
        continue
    cortes[i][n, k] = piezas
for i, cs in cortes.items():
    anillos = []
    for n, (pts, ms) in enumerate(L.get(i) or lados(i)):
        np_, nm = [], []
        for k, (p, m) in enumerate(zip(pts, ms)):
            if (n, k) not in cs:
                np_.append(p); nm.append(m)
                continue
            q = pts[(k + 1) % len(pts)]
            u = (q - p) / math.dist(p, q)
            for s0, s1, que in cs[n, k]:
                np_.append(p + u * s0)
                nm.append("0" if que == 2 or s1 - s0 < 2.6 else m)
            cuenta["lados con ventanas que cortaba el vecino"] += 1
        anillos.append((np.array(np_), nm))
    L[i] = anillos

# Dos luminarias espalda con espalda en el mismo camellón: queda una, que ya trae dos brazos
LUZ = shapely.points([a[:2] for a in av["luminarias"]])
una = np.ones(len(LUZ), bool)
for a, b in sorted(zip(*shapely.STRtree(LUZ).query(LUZ, predicate="dwithin", distance=7))):
    if a < b and una[a] and una[b] and abs(av["luminarias"][a][3] - av["luminarias"][b][3]) < 1:
        una[b] = False
        cuenta["luminarias encimadas, fuera"] += 1
av["luminarias"] = [a for a, si in zip(av["luminarias"], una) if si]

# ---------- cajas lejanas ----------
indice = json.loads((OUT / "indice.json").read_text())
cajas = lee_cajas()
dueno = np.concatenate([np.full(n, j) for j, (_, n) in enumerate(sorted(indice["lejos"].items(), key=lambda v: int(v[0].split("_")[0]) * 100 + int(v[0].split("_")[1])))])
claves = sorted(indice["lejos"], key=lambda k: int(k.split("_")[0]) * 100 + int(k.split("_")[1]))
donde = {k: np.flatnonzero(dueno == j) for j, k in enumerate(claves)}
fuera_caja = np.zeros(len(cajas), bool)
for i in [*np.flatnonzero(~queda), *nueva]:
    k = donde.get(clave[i], [])
    if not len(k):
        continue
    c = shapely.get_coordinates(shapely.centroid(P[i]))[0]
    d = np.hypot(cajas["x"][k] / 2 + OESTE - c[0], cajas["y"][k] / 2 + SUR - c[1]) + 99 * ((cajas["t"][k] != E[i][1]) | (cajas["s"][k] != E[i][2]) | fuera_caja[k])
    j = k[np.argmin(d)]
    if d.min() > 1.5:
        continue
    if not queda[i]:
        fuera_caja[j] = True
        continue
    s = shapely.get_coordinates(shapely.oriented_envelope(Q[i]))
    e1, e2 = s[1] - s[0], s[2] - s[1]
    w, h = np.hypot(*e1), np.hypot(*e2)
    f, c = math.sqrt(Q[i].area / max(w * h, 1)), Q[i].centroid
    cajas["x"][j], cajas["y"][j] = round((c.x - OESTE) * 2), round((c.y - SUR) * 2)
    cajas["w"][j], cajas["d"][j] = int(w * f * 10), int(h * f * 10)
    cajas["a"][j] = int(math.atan2(e1[1], e1[0]) % math.pi / math.pi * 256) % 256
cuenta["cajas lejanas fuera"] = int(fuera_caja.sum())
for j, k in enumerate(claves):
    indice["lejos"][k] -= int(fuera_caja[donde[k]].sum())

for k in bloques:
    bloques[k]["e"] = []
for i in vivas:
    o = esquina(clave[i])
    if i in L:
        E[i] = [*E[i][:3], "".join("".join(ms) for _, ms in L[i]), [cierra(pts, o) for pts, _ in L[i]]]
    bloques[clave[i]]["e"].append(E[i])
# Casas de los bloques de junto que se meten en este o quedan a menos de 8 m de una suya: el visor arma cada bloque aparte y las
# necesita para no cruzarlas con cables, postes ni autos y para no ponerles una puerta enfrente
for b in bloques.values():
    b["o"] = []
numero = {k: n for n, k in enumerate(bloques)}
suyo = np.array([numero[clave[i]] for i in vivas])
orilla = np.array([np.abs((c - [OESTE, SUR]) / BLOQUE - np.round((c - [OESTE, SUR]) / BLOQUE)).min() for c in shapely.get_coordinates(shapely.centroid(Q[vivas]))]) < 0.1
a, c = arbol_v.query(Q[vivas[orilla]], predicate="dwithin", distance=8)
a = np.flatnonzero(orilla)[a]
visitan = defaultdict(set)
for x, y in zip(a[suyo[a] != suyo[c]], c[suyo[a] != suyo[c]]):
    visitan[vivas[y]].add(clave[vivas[x]])
for i in vivas:
    u, w = map(int, clave[i].split("_"))
    p = np.cumsum(np.array(E[i][4][0]).reshape(-1, 2), axis=0)
    (x0, y0), (x1, y1) = p.min(0), p.max(0)
    for du in range((x0 + 5) // 10000, (x1 - 5) // 10000 + 1):
        for dw in range((y0 + 5) // 10000, (y1 - 5) // 10000 + 1):
            b = bloques.get(f"{u + du}_{w + dw}")
            if (du or dw) and b is not None:
                visitan[i].add(f"{u + du}_{w + dw}")
    for k in sorted(visitan.get(i, ())):
        q = p - (np.array(list(map(int, k.split("_")))) - [u, w]) * 10000
        bloques[k]["o"].append([E[i][0], np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist()])
indice["casas"] = {k: len(bloques[k]["e"]) for k in indice["casas"]}
# Bardas que cruzaban un modelo
arbol_m = shapely.STRtree(MODELOS)
for k, b in bloques.items():
    if b.get("b"):
        o = esquina(k)
        v = np.array([x[:4] for x in b["b"]]) / 10
        l = shapely.linestrings(v.reshape(-1, 2, 2) + o)
        malas = set(arbol_m.query(l, predicate="intersects")[0])
        cuenta["bardas sobre un modelo, fuera"] += len(malas)
        calle = set(ARBOL_PISTA.query(shapely.line_interpolate_point(l[:, None], [0.15, 0.5, 0.85], normalized=True).ravel(), predicate="intersects")[0] // 3) - malas
        cuenta["bardas en el arroyo, fuera"] += len(calle)
        malas |= calle
        # Ni encima de una casa: el frente y los dos costados del patio, menos lo que se recarga en las vecinas
        n = np.c_[v[:, 3] - v[:, 1], v[:, 0] - v[:, 2]]
        n *= (np.array([x[4] for x in b["b"]]) / 10 / np.maximum(np.hypot(*n.T), 0.01))[:, None]
        patio = shapely.buffer(shapely.polygons(np.stack([v[:, :2], v[:, 2:], v[:, 2:] - n, v[:, :2] - n], axis=1) + o), -0.5)
        casa = set(arbol_v.query(patio, predicate="intersects")[0]) - malas
        cuenta["bardas sobre una casa, fuera"] += len(casa)
        malas |= casa
        b["b"] = [x for n, x in enumerate(b["b"]) if n not in malas]

# ---------- árboles ----------
pisos = [PISTA]
for k, b in bloques.items():
    o, v = esquina(k), []
    for clase, ancho, l in b["c"]:
        if clase in (0, 2, 4) and len(l) > 2:
            v.append(shapely.LineString(abre(l, o)).buffer(ancho / 20, cap_style="flat"))
    if v:
        v = np.array(v, dtype=object)
        pisos.append(v[~shapely.intersects(v, CENTRO)])
ARROYO = shapely.STRtree(np.concatenate(pisos))
CASAS = shapely.STRtree(Q[vivas])
losas, alturas = [], []
for medio, _, est, *_ in av["elevados"]:
    s = np.array(est, float).reshape(-1, 4) / [10, 10, 100, 1000]
    for p, q in zip(s, s[1:]):
        if max(p[2], q[2]) > 0.35 and math.dist(p[:2], q[:2]) > 0.05:
            m = medio + 0.5
            losas.append(Polygon([(e[0] + lado * math.sin(e[3]) * m, e[1] - lado * math.cos(e[3]) * m) for e, lado in ((p, 1), (q, 1), (q, -1), (p, -1))]).buffer(0))
            alturas.append(min(p[2], q[2]))
LOSAS, alturas = shapely.STRtree(losas), np.array(alturas)


def estorba(p, h):
    """Por qué un árbol de alto h no puede ir en cada punto: '' si puede."""
    g, que = shapely.points(p), np.full(len(p), "", dtype=object)
    for nombre, t, margen in (("modelo", arbol_m, 0.3), ("casa", CASAS, 0.3), ("arroyo", ARROYO, 0.45)):
        que[t.query(g, predicate="dwithin", distance=margen)[0]] = nombre
    # La copa empieza a un tercio del alto y mide de radio poco más de un tercio
    i, j = LOSAS.query(g, predicate="dwithin", distance=5)
    d = shapely.distance(g[i], LOSAS.geometries[j])
    que[i[(d < 0.34 * h[i]) & (h[i] > alturas[j] - 1.4) & ((d < 0.6) | (0.3 * h[i] < alturas[j] + 1))]] = "puente"
    return que


def acomoda(lista, h, nombre):
    """Recorre hasta 3 m el que estorba, o lo quita. Devuelve puntos y cuáles quedan."""
    p = np.array(lista, float)
    que = estorba(p, h)
    malos = np.flatnonzero(que != "")
    sigue = np.ones(len(p), bool)
    sigue[malos] = False
    for r in (0.6, 1.2, 1.8, 2.4, 3):
        falta = malos[~sigue[malos]]
        if not len(falta):
            break
        ang = np.arange(16) * math.pi / 8
        prueba = (p[falta][:, None] + r * np.c_[np.cos(ang), np.sin(ang)]).reshape(-1, 2)
        libre = (estorba(prueba, np.repeat(h[falta], 16)) == "").reshape(-1, 16)
        for n, fila in zip(falta, libre):
            if fila.any():
                a = ang[np.argmax(fila)]
                p[n] += r * np.array([math.cos(a), math.sin(a)])
                sigue[n] = True
    for n in malos:
        cuenta[f"{nombre} en {que[n]}, {'recorridos' if sigue[n] else 'fuera'}"] += 1
    return p, sigue


T = [(k, *(np.array(b["t"][q:q + 2]) / 10 + esquina(k)), b["t"][q + 2] / 10) for k, b in bloques.items() for q in range(0, len(b["t"]), 3)]
de_bloque = [t[0] for t in T]
h = np.array([t[3] for t in T])
p, sigue = acomoda([t[1:3] for t in T], h, "árboles")
ternas = defaultdict(list)
for k, (x, y), a, s in zip(de_bloque, p, h, sigue):
    if s:
        o = esquina(k)
        ternas[k] += [round((x - o[0]) * 10), round((y - o[1]) * 10), round(a * 10)]
for k, b in bloques.items():
    b["t"] = ternas[k]
for nombre in ("arboles", "palmas"):
    l = av[nombre]
    p, sigue = acomoda([a[:2] for a in l], np.array([a[2] for a in l], float), nombre + " de avenida")
    av[nombre] = [[round(float(x), 1), round(float(y), 1), a[2]] for (x, y), a, s in zip(p, l, sigue) if s]

n = 0
for k, b in bloques.items():
    if json.dumps(b) != originales[k]:
        (OUT / f"bloques/{k}.json").write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))
        n += 1
guarda_cajas(cajas[~fuera_caja])
vuelca = lambda nombre, d: (OUT / nombre).write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False))
vuelca("indice.json", indice)
vuelca("avenidas.json", av)
print(dict(cuenta), "bloques cambiados", n)
