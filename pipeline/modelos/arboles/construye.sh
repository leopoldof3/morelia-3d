#!/bin/bash
# Rehace los árboles desde cero, unos cinco minutos:  bash construye.sh [carpeta de trabajo] [carpeta public del visor]
# ramitos de Poly Haven → tarjetas de follaje → especies (cerca y media) → retratos de lejos → texturas KTX2
set -e; cd "$(dirname "$0")"; export PYTHONDONTWRITEBYTECODE=1
T="${1:-$(mktemp -d)}"; mkdir -p "$T/fuentes" "$T/sal"; W="${2:-$PWD/../../../web/public}"; H=~/herramientas-3d; PY="$H/venvs/cad/bin/python"
# Tres Blender a la vez, a lo más
trio() { local g=$1; shift; printf '%s\n' "$@" | xargs -n1 -P3 bash -c '"$0" -b --python-exit-code 1 -P "$1.py" -- '"$( [ $g = racimos ] && echo '"$2/fuentes"')"' "$2" "$3" > "$2/$1_$3.log" 2>&1' "$H/bin/blender" $g "$T"; }
$PY fuentes.py "$T/fuentes"
trio racimos fresno laurel ralo flor cipres palma tupido
$PY texturas.py racimos "$T" "$T/fuentes/corteza" "$T/sal"
$PY especies.py "$T"
trio hornea fresno laurel alto jacaranda cipres palma podado seto
$PY texturas.py lejos "$T" "$T/sal"
"$H/bin/gltfpack" -i "$T/arboles-crudo.glb" -o "$T/sal/arboles.glb" -cc -kn -km -kv -ke -vpf -vtf
mkdir -p "$W/pbr" "$W/modelos"; cp "$T"/sal/*.ktx2 "$W/pbr/"; cp "$T/sal/arboles.glb" "$W/modelos/"; ls -l "$T/sal"
