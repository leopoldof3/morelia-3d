"""Puntos donde el visor escribe el nombre de las avenidas: uv run --with 'shapely>=2.1' --with numpy python pipeline/nombres.py"""
import json
import math
import re
from collections import defaultdict

from shapely.geometry import LineString, MultiLineString
from shapely.ops import linemerge
from zona import ESTE, KX, KY, LAT0, LON0, NORTE, OESTE, OUT, RAW, SUR

CADA = 170  # metros entre dos letreros de la misma avenida
RANGO = {"motorway": 0, "trunk": 0, "primary": 0, "secondary": 0, "tertiary": 1}
GRANDE = re.compile(r"^(Avenida|Calzada|Bulevar|Periférico|Circuito Periférico|Libramiento|Acueducto)\b")
ARREGLOS = [(r"^Av\.\s*", "Avenida "), (r"^Prol\. Av\.\s*", "Prolongación "), (r"^Avenidad ", "Avenida "), (r"^Boulevard ", "Bulevar "),
            (r"Anómimos", "Anónimos"), (r"Francisco I Madero", "Francisco I. Madero"), (r"^Circuito Periférico Paseo", "Periférico Paseo"),
            (r"^Carretera (Estatal|Municipal|Estata)\b.*", ""), (r"^A .*", ""), (r"^(?!Carretera).* ?- ?.*", "")]


def limpio(n):
    n = " ".join(n.split())
    if n.isupper():
        n = n.title()
    for a, b in ARREGLOS:
        n = re.sub(a, b, n)
    return n


vias = defaultdict(lambda: ([], []))
for e in json.loads((RAW / "osm.json").read_text())["elements"]:
    t = e.get("tags", {})
    if e["type"] == "way" and t.get("highway") in RANGO and t.get("name") and t.get("junction") != "roundabout" and (n := limpio(t["name"])):
        pts = [((p["lon"] - LON0) * KX, (p["lat"] - LAT0) * KY) for p in e["geometry"]]
        vias[n][0].append(LineString(pts))
        vias[n][1].append(RANGO[t["highway"]])

# Lomo de los puentes que dibuja avenidas.py: x, y, metros sobre el terreno, rumbo en grados y medio ancho
puentes = [(ps[k] / 10, ps[k + 1] / 10, ps[k + 2] / 100, math.degrees(ps[k + 3] / 1000), medio)
           for medio, _, ps, *_ in json.loads((OUT / "avenidas.json").read_text())["elevados"] for k in range(0, len(ps), 4) if ps[k + 2] > 150]


def sobre_puente(x, y, giro):
    altos = [h for a, b, h, g, medio in puentes if math.dist((a, b), (x, y)) < medio + 5 and abs((g - giro + 90) % 180 - 90) < 25]
    return [round(max(altos), 1)] if altos else []


nombres, puntos = [], []
for n, (lineas, rangos) in sorted(vias.items(), key=lambda v: (min(v[1][1]), -sum(l.length for l in v[1][0]))):
    largo = sum(l.length for l in lineas)
    if largo < 220:
        continue
    # Las avenidas se leen desde un poco más lejos que las calles que solo conectan colonias
    rango = 0 if min(rangos) == 0 or (GRANDE.match(n) and largo > 1000) else 1
    unidas = linemerge(MultiLineString(lineas))
    puestos = []
    for l in sorted(getattr(unidas, "geoms", [unidas]), key=lambda l: -l.length):
        if l.length < 60:
            continue
        cuantos = max(1, round(l.length / CADA))
        for i in range(cuantos):
            s = (i + 0.5) * l.length / cuantos
            p = l.interpolate(s)
            # La otra calzada de la misma avenida no repite el letrero
            if not (OESTE < p.x < ESTE and SUR < p.y < NORTE) or any(math.dist(q, (p.x, p.y)) < CADA * 0.8 for q in puestos):
                continue
            a, b = l.interpolate(max(0, s - 22)), l.interpolate(min(l.length, s + 22))
            giro = round(math.degrees(math.atan2(b.y - a.y, b.x - a.x))) % 180
            # Junto a una vía mayor que corre paralela, como la lateral del Periférico, basta un nombre
            if any(math.dist(q[1:3], (p.x, p.y)) < 90 and abs((q[3] - giro + 90) % 180 - 90) < 25 for q in puntos):
                continue
            puestos.append((p.x, p.y))
            puntos.append([len(nombres), round(p.x), round(p.y), giro, *sobre_puente(p.x, p.y, giro)])
    if puestos:
        nombres.append([n, rango])
(OUT / "nombres.json").write_text(json.dumps({"nombres": nombres, "puntos": puntos}, ensure_ascii=False, separators=(",", ":")))
print("avenidas con nombre", sum(not r for _, r in nombres), "otras", sum(r for _, r in nombres), "letreros", len(puntos), "en puentes", sum(len(p) > 4 for p in puntos), (OUT / "nombres.json").stat().st_size // 1024, "KB")
