"""Baja el terreno LiDAR de 5 m de INEGI (sin casas ni árboles): uv run --with rasterio --with numpy python pipeline/lidar.py"""
import json
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import numpy as np
from zona import RAW, rejilla

from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject

SITIO = "https://www.inegi.org.mx/app/geo2/elevacionesmex/getF10KDescarga.do"
CARTAS = ["E14A13" + k for k in ("D3", "D4", "E3", "E4", "F3")] + ["E14A23" + k for k in "A1 A2 A3 A4 B1 B2 B3 B4 C1 C3 D1 D2 E1 E2 F1".split()]
DIR = RAW / "lidar"
AREA = (-11512.5, -9512.5, 11512.5, 8512.5)  # celdas de 25 m centradas en los nudos de la malla


def carta(cve):
    """Baja la edición más nueva: BIL de 2018 o, donde no hay, los puntos XYZ de 2011."""
    ya = sorted(DIR.glob(f"{cve}_*.zip"))
    if ya:
        return ya[-1]
    cuerpo = urllib.parse.urlencode({"res": "5", "mod": "T", "cve": cve}).encode()
    fichas = json.load(urllib.request.urlopen(urllib.request.Request(SITIO, cuerpo, {"User-Agent": "city-3d-build/1.0"}), timeout=60))
    fichas = [(f["edicion"], sufijo, f) for f in fichas if f["res"] == "5" for sufijo in ("_b.zip", "_as.zip") if sufijo in f["archivo"]]
    if not fichas:
        print(cve, "sin terreno de 5 m")
        return None
    edicion, sufijo, f = max(fichas, key=lambda f: (f[0], f[1] == "_b.zip"))
    destino = DIR / f"{cve}{sufijo}"
    with urllib.request.urlopen(urllib.request.Request(f["url_descarga"] + sufijo, headers={"User-Agent": "city-3d-build/1.0"}), timeout=170) as r:
        tmp = destino.with_suffix(".parte")
        tmp.write_bytes(r.read())
        tmp.rename(destino)
    print(cve, edicion, f["datum"], destino.stat().st_size // 1024, "KB", flush=True)
    return destino


def lee(ruta):
    """Alturas, transformación y proyección (UTM 14 norte) de una carta."""
    with zipfile.ZipFile(ruta) as z:
        nombres = {n.lower().rsplit(".", 1)[-1]: n for n in z.namelist() if n.lower().endswith((".bil", ".hdr", ".xyz"))}
        if "bil" in nombres:
            h = dict(l.split(None, 1) for l in z.read(nombres["hdr"]).decode().splitlines() if len(l.split(None, 1)) == 2)
            a = np.frombuffer(z.read(nombres["bil"]), "<f4").reshape(int(h["NROWS"]), int(h["NCOLS"]))
            paso = float(h["XDIM"])
            # ULXMAP y ULYMAP marcan el centro de la primera celda
            return a.copy(), from_origin(float(h["ULXMAP"]) - paso / 2, float(h["ULYMAP"]) + paso / 2, paso, paso)
        x, y, alto = np.array(z.read(nombres["xyz"]).split(), "float64").reshape(-1, 3).T
    paso, x0, y1 = 5.0, x.min(), y.max()
    a = np.full((round((y1 - y.min()) / paso) + 1, round((x.max() - x0) / paso) + 1), np.nan, "float32")
    a[np.round((y1 - y) / paso).astype(int), np.round((x - x0) / paso).astype(int)] = alto
    return a, from_origin(x0 - paso / 2, y1 + paso / 2, paso, paso)


def acomoda(ruta):
    """Promedia una carta en la malla de 25 m del proyecto."""
    transform, rows, cols = rejilla(*AREA, 25)
    parte = np.full((rows, cols), np.nan, "float32")
    z, origen = lee(ruta)
    z[(z < 1000) | (z > 4000)] = np.nan
    reproject(z, parte, src_transform=origen, src_crs="EPSG:32614", dst_transform=transform, dst_crs="EPSG:4326",
              src_nodata=np.nan, dst_nodata=np.nan, resampling=Resampling.average)
    return parte


def main():
    DIR.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        rutas = [r for r in pool.map(carta, CARTAS) if r]
    # Las cartas de 2018 van primero; las de 2011 solo llenan lo que falta
    rutas.sort(key=lambda r: r.name.endswith("_as.zip"))
    with ProcessPoolExecutor(4) as pool:
        partes = list(pool.map(acomoda, rutas))
    total = partes[0]
    for ruta, parte in zip(rutas, partes):
        ambos = total - parte
        if parte is not total and np.isfinite(ambos).any():
            print(ruta.name, "diferencia en el traslape", round(float(np.nanmedian(ambos)), 2), flush=True)
        total = np.where(np.isnan(total), parte, total)
    if np.isnan(total).any():
        raise SystemExit(f"Faltan alturas en {np.isnan(total).mean():.2%} de la malla. Cartas leídas: {len(rutas)} de {len(CARTAS)}. No se guardó nada.")
    np.savez(RAW / "dem_lidar.npz", z=total, west=-11500.0, south=-9500.0, step=25.0)
    print("lidar", total.shape, "sin dato", float(np.isnan(total).mean()), np.nanmin(total), np.nanmax(total))


if __name__ == "__main__":
    main()
