#!/bin/bash
# Rehace los cuatro GLB desde cero:  bash construye.sh [carpeta de trabajo]
# El cuerpo base (CC0) es de Blender Studio:
#   https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip
#   descomprimido en ~/herramientas-3d/dl/human-base-meshes/
# Exporta las dos figuras que quedaron tras febrero de 2022; las cuatro de 1995:  SIN= bash construye.sh
set -e; cd "$(dirname "$0")"; export SIN="${SIN-fraile,alarife}"; export PYTHONDONTWRITEBYTECODE=1
T="${1:-$(mktemp -d)}"; mkdir -p "$T"; H=~/herramientas-3d; B="$H/bin/blender -b --python-exit-code 1 -P"; F="tameme cantero alarife fraile"
espera() { for p in "$@"; do wait "$p"; done; }
P=(); for f in $F; do $B alta.py -- $f "$T" > "$T/alta_$f.log" 2>&1 & P+=($!); done; espera "${P[@]}"
$B piedras.py -- "$T" > "$T/piedras.log" 2>&1
P=(); while read -r f n l; do $B baja.py -- $f "$T" $n $l < /dev/null > "$T/baja_$f.log" 2>&1 & P+=($!); done <<< "tameme 6100 385
cantero 6100 385
alarife 6300 410
fraile 5700 390
piedras 3400 390"; espera "${P[@]}"
$B atlas.py -- "$T" > "$T/atlas.log" 2>&1
P=(); for g in "tameme piedras" "cantero fraile" "alarife"; do (for f in $g; do $B hornea.py -- $f "$T" > "$T/horno_$f.log" 2>&1; done) & P+=($!); done; espera "${P[@]}"
"$H/venvs/cad/bin/python" texturas.py "$T"
$B exporta.py -- "$T" "$PWD/constructores.glb" > "$T/exporta.log" 2>&1
"$H/bin/gltfpack" -i constructores.glb -o constructores-web.glb -cc -tc -kn -km -vt 13 -tl color,attrib 1024 -tq color 9 -tq attrib 6 -tl normal 1536 -tq normal 7
$B poste.py -- "$PWD/poste.glb" > "$T/poste.log" 2>&1
"$H/bin/gltfpack" -i poste.glb -o poste-web.glb -cc -kn -km -vpf      # -vpf: el nodo conserva la transformación identidad
ls -l *.glb
