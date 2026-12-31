#!/bin/sh
# Baja los datos abiertos a data/raw/ciudad (unos 560 MB). Necesita curl y uv.
# negocios.json no lo lee ningún paso: es la lista de referencia con la que se eligieron los hoteles, restaurantes y agencias de lugares.ts
set -eu
cd "$(dirname "$0")/.."
mkdir -p data/raw/ciudad
# Overpass atiende pocas consultas a la vez: van de dos en dos
baja() { curl -fsS -m "$1" -A 'city-3d-build/1.0' --data-urlencode "data@pipeline/$2.txt" \
  https://overpass-api.de/api/interpreter -o "data/raw/ciudad/$3.json"; }
{ baja 180 overpass osm && baja 100 plazas plazas && baja 100 usos usos; } & a=$!
{ baja 100 centro centro && baja 100 avenidas avenidas && baja 180 negocios negocios; } & f=$!
uvx overturemaps download --bbox=-101.33,19.60,-101.06,19.80 -f geojsonseq --type=building \
  -o data/raw/ciudad/edificios.jsonl & b=$!
raster="uv run -q --with rasterio --with numpy python pipeline/rasters.py"
$raster relieve & c=$!
$raster alturas & d=$!
$raster imagen & e=$!
uv run -q --with rasterio --with numpy python pipeline/lidar.py & g=$!
for p in $a $b $c $d $e $f $g; do wait "$p"; done
