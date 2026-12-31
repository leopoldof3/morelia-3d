"""Anota en cada bloque las avenidas que lo cruzan, para que el visor no ponga postes ni autos de colonia encima.
Va después de avenidas.py. Se puede repetir sin cambiar el resultado."""
import json
from collections import defaultdict

import numpy as np
from shapely.geometry import LineString, box

from zona import BLOQUE, OESTE, OUT, RAW, SUR, reservados

por_bloque = defaultdict(list)
for calle in json.loads((OUT / "avenidas.json").read_text())["calles"]:
    ancho, linea = calle[2], calle[7]
    pts = np.cumsum(np.array(linea).reshape(-1, 2), axis=0) / 10
    l = LineString(pts).simplify(0.6)
    x0, y0, x1, y1 = l.bounds
    for i in range(int((x0 - 12 - OESTE) // BLOQUE), int((x1 + 12 - OESTE) // BLOQUE) + 1):
        for j in range(int((y0 - 12 - SUR) // BLOQUE), int((y1 + 12 - SUR) // BLOQUE) + 1):
            o = np.array([OESTE + i * BLOQUE, SUR + j * BLOQUE])
            r = l.intersection(box(*(o - 12), *(o + BLOQUE + 12)))
            for g in getattr(r, "geoms", [r]):
                if g.geom_type == "LineString" and g.length > 0.5:
                    dm = np.round((np.array(g.coords) - o) * 10).astype(int)
                    por_bloque[f"{i}_{j}"].append([round(ancho * 10), np.vstack([dm[:1], np.diff(dm, axis=0)]).ravel().tolist()])
propios = defaultdict(list)
for z in reservados():
    x0, y0, x1, y1 = z.bounds
    for i in range(int((x0 - OESTE) // BLOQUE), int((x1 - OESTE) // BLOQUE) + 1):
        for j in range(int((y0 - SUR) // BLOQUE), int((y1 - SUR) // BLOQUE) + 1):
            o = np.array([OESTE + i * BLOQUE, SUR + j * BLOQUE])
            g = z.intersection(box(*o, *(o + BLOQUE)))
            for q in getattr(g, "geoms", [g]):
                if q.geom_type == "Polygon" and q.area > 4:
                    dm = np.round((np.array(q.exterior.coords)[:-1] - o) * 10).astype(int)
                    propios[f"{i}_{j}"].append(np.vstack([dm[:1], np.diff(dm, axis=0)]).ravel().tolist())
n = 0
for f in (OUT / "bloques").glob("*.json"):
    b = json.loads(f.read_text())
    v = por_bloque.get(f.stem, [])
    if b.get("v", []) != v or b.get("m", []) != propios.get(f.stem, []):
        b["v"], b["m"] = v, propios.get(f.stem, [])
        f.write_text(json.dumps(b, separators=(",", ":"), ensure_ascii=False))
        n += 1
print("bloques con avenidas", len(por_bloque), "actualizados", n)
