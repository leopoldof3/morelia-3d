"""Baja relieve, alturas e imágenes: uv run --with rasterio --with numpy python pipeline/rasters.py relieve|alturas|imagen"""
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from zona import ESTE, KX, KY, LAT0, LON0, NORTE, OESTE, RAW, SUR, rejilla

import rasterio
from rasterio.enums import Resampling
from rasterio.warp import reproject, transform_bounds


def mosaico(urls, area, step, banda, remuestreo, dtype="float32", nodata=0):
    transform, rows, cols = rejilla(*area, step)

    def uno(url):
        out = np.full((rows, cols), np.nan, "float32")
        with rasterio.open("/vsicurl/" + url) as src:
            # Lee del nivel de la pirámide cercano al paso pedido, no la resolución completa
            res = src.res[0] * (1 if src.crs.is_projected else KX)
            # Hay archivos con los niveles de mayor a menor: se busca la posición real del factor
            factores = src.overviews(banda)
            util = [f for f in factores if f * res <= step * 1.01]
            nivel = factores.index(max(util)) + 1 if util else 0
        with rasterio.open("/vsicurl/" + url, **({"overview_level": nivel - 1} if nivel else {})) as src:
            reproject(rasterio.band(src, banda), out, dst_transform=transform, dst_crs="EPSG:4326",
                      src_nodata=nodata, dst_nodata=np.nan, resampling=remuestreo, num_threads=2)
        return out

    total = np.full((rows, cols), np.nan, "float32")
    with ThreadPoolExecutor(6) as pool:
        for parte in pool.map(uno, urls):
            total = np.where(np.isnan(total), parte, total)
    return total


def relieve():
    base = "https://copernicus-dem-30m.s3.amazonaws.com/"
    def urls(w, s, e, n):
        lats = range(math.floor(LAT0 + s / KY), math.floor(LAT0 + n / KY) + 1)
        lons = range(math.floor(LON0 + w / KX), math.floor(LON0 + e / KX) + 1)
        for la in lats:
            for lo in lons:
                name = f"Copernicus_DSM_COG_10_N{la:02d}_00_W{-lo:03d}_00_DEM"
                yield f"{base}{name}/{name}.tif"
    # La malla se centra en los nudos, por eso se extiende medio paso
    for nombre, (w, s, e, n), p in (("cerca", (OESTE - 500, SUR - 500, ESTE + 500, NORTE + 500), 25), ("lejos", (-30000, -30000, 30000, 30000), 500)):
        z = mosaico(urls(w, s, e, n), (w - p / 2, s - p / 2, e + p / 2, n + p / 2), p, 1, Resampling.bilinear if p < 60 else Resampling.average)
        assert not np.isnan(z).any(), nombre
        np.savez(RAW / f"dem_{nombre}.npz", z=z, west=w, south=s, step=p)
        print(nombre, z.shape, z.min(), z.max())


def alturas():
    base = "https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/842d4_2023_06_30/tile_"
    urls = [f"{base}{i}.tif" for i in "hnKwy43XXeY QIpA2-nq4GE T-2zC9PJehw yliC4siEqVg 8xNPjarHr9A ep2yBdZwV0w".split()]
    limites = {}
    for u in urls:
        with rasterio.open("/vsicurl/" + u) as src:
            limites[u] = transform_bounds(src.crs, "EPSG:4326", *src.bounds)

    def bloque(k):
        w, s = k
        e, n = w + 1000, s + 1000
        lon, lat = (LON0 + w / KX, LON0 + e / KX), (LAT0 + s / KY, LAT0 + n / KY)
        usa = [u for u, b in limites.items() if b[0] < lon[1] and b[2] > lon[0] and b[1] < lat[1] and b[3] > lat[0]]
        z = mosaico(usa, (w, s, e, n), 2, 2, Resampling.bilinear, nodata=None)
        return k, np.clip(np.nan_to_num(z) * 100, 0, 65535).astype("uint16")

    salida = np.zeros(((NORTE - SUR) // 2, (ESTE - OESTE) // 2), "uint16")
    bloques = [(w, s) for w in range(OESTE, ESTE, 1000) for s in range(SUR, NORTE, 1000)]
    with ThreadPoolExecutor(24) as pool:
        for i, ((w, s), z) in enumerate(pool.map(bloque, bloques)):
            f, c = (NORTE - s - 1000) // 2, (w - OESTE) // 2
            salida[f:f + 500, c:c + 500] = z
            if i % 60 == 0:
                print(i, len(bloques), flush=True)
    np.save(RAW / "alturas.npy", salida)
    print("alturas", salida.shape, "con edificio", float((salida > 150).mean()), "máx", salida.max() / 100)


def imagen():
    def escena(desde, hasta):
        cuerpo = {"collections": ["sentinel-2-l2a"], "bbox": [-101.30, 19.62, -101.09, 19.78], "datetime": f"{desde}T00:00:00Z/{hasta}T23:59:59Z",
                  "query": {"eo:cloud_cover": {"lt": 4}, "s2:nodata_pixel_percentage": {"lt": 60}}, "limit": 60}
        r = urllib.request.Request("https://earth-search.aws.element84.com/v1/search", json.dumps(cuerpo).encode(), {"Content-Type": "application/json"})
        items = json.load(urllib.request.urlopen(r, timeout=30))["features"]
        dias = {}
        for i in items:
            dias.setdefault(i["properties"]["datetime"][:10], []).append(i)
        # El día que cubre más cuadrículas, y entre ellos el más despejado
        dia = min(dias, key=lambda d: (-len({i["properties"]["grid:code"] for i in dias[d]}), sum(i["properties"]["eo:cloud_cover"] for i in dias[d])))
        print(dia, [(i["id"], i["properties"]["eo:cloud_cover"]) for i in dias[dia]], flush=True)
        return dia, dias[dia]
    area = (OESTE, SUR, ESTE, NORTE)
    (lluvias, a), (secas, b) = escena("2025-10-10", "2026-01-15"), escena("2026-03-01", "2026-05-15")
    tareas = [([i["assets"]["visual"]["href"] for i in a], k) for k in (1, 2, 3)] + [([i["assets"][n]["href"] for i in b], 1) for n in ("red", "nir")]
    with ThreadPoolExecutor(5) as pool:
        r = list(pool.map(lambda t: mosaico(t[0], area, 5 if t[1] and len(t[0]) and "TCI" in t[0][0] else 10, t[1], Resampling.cubic), tareas))
    np.savez(RAW / "imagen.npz", rgb=np.nan_to_num(np.stack(r[:3], -1)).clip(0, 255).astype("uint8"),
             ndvi=((r[4] - r[3]) / np.maximum(r[4] + r[3], 1)).astype("float32"), fechas=[lluvias, secas])
    print("imagen", r[0].shape, "sin dato", float(np.isnan(r[0]).mean()), float(np.isnan(r[3]).mean()))


globals()[sys.argv[1]]()
