"""Zona del proyecto y proyección local: metros, +x este, +y norte, origen en la Catedral."""
import json
import math
import os
from pathlib import Path

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="40", GDAL_HTTP_MAX_RETRY="3",
                  GDAL_HTTP_RETRY_DELAY="1", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", VSI_CACHE="TRUE")
RAIZ = Path(__file__).resolve().parents[1]
RAW = RAIZ / "data/raw/ciudad"
OUT = Path(os.environ.get("SALIDA_DATOS", RAIZ / "web/public/data"))  # otra carpeta para probar sin tocar la publicada
LON0, LAT0 = -101.1923, 19.7024
KX, KY = 111320 * math.cos(math.radians(LAT0)), 110700
OESTE, SUR, ESTE, NORTE = -11000, -9000, 11000, 8000  # múltiplos del bloque de 1 km
BLOQUE = 1000


def rejilla(west, south, east, north, step):
    """Transformación afín, filas y columnas de una malla local vista como EPSG:4326."""
    from rasterio.transform import from_origin
    return (from_origin(LON0 + west / KX, LAT0 + north / KY, step / KX, step / KY),
            round((north - south) / step), round((east - west) / step))


def hechos():
    """monumentos.json más las listas de pipeline/conocidos/*.json, una por zona de edificios con modelo propio."""
    h = json.loads((RAIZ / "pipeline/monumentos.json").read_text())
    for f in sorted((RAIZ / "pipeline/conocidos").glob("*.json")):
        for k, v in json.loads(f.read_text()).items():
            h.setdefault(k, []).extend(v)
    return h


def reservados():
    """Lugares con modelo propio donde los generadores no ponen árboles, postes ni autos."""
    from shapely.geometry import Polygon
    h = hechos()
    return [Polygon(z).buffer(0) for k in ("quitar_huellas", "recortes", "reservado") for z in h.get(k, [])]
