#!/bin/bash
# Rehace santos.glb y tallas*.ktx2 desde cero, unos diez minutos:  bash construye.sh [carpeta de trabajo] [carpeta public del visor]
# gente.py viste a cada figura → santos.py la aligera y la hornea → relieves.py esculpe y retrata cada capa → texturas.py las junta
# El cuerpo base (CC0) es el de ../constructores.  Variables: HERRAMIENTAS, HBM, y CAPAS="cristo reyes" para repetir solo esas
set -e; cd "$(dirname "$0")"; export PYTHONDONTWRITEBYTECODE=1
H="${HERRAMIENTAS:-$HOME/herramientas-3d}"; T="${1:-$(mktemp -d)}"; mkdir -p "$T"; W="${2:-$PWD/../../../web/public}"; B="$H/bin/blender -b --python-exit-code 1 -P"; SANTOS="libro vara obispo monja angel fraile"
corre() { local n=$1; shift; $B "$@" > "$T/$n.log" 2>&1 || { tail -20 "$T/$n.log"; exit 1; }; }
if [ -z "$CAPAS" ]; then
  corre alta1 alta.py -- "$T" $SANTOS cristo moises elias; corre alta2 alta.py -- "$T" pedro juan santiago maria madre jose pastor zagal gaspar melchor baltasar
  corre baja santos.py -- baja "$T" $SANTOS; corre horno santos.py -- hornea "$T"
  "$H/bin/gltfpack" -i "$T/santos.glb" -o "$W/modelos/santos.glb" -cc -tc -kn -km -vpf -tq normal 8 -tq attrib 5 -tl attrib 1024
fi
for c in ${CAPAS:-hojas friso tablero estrias cristo adoracion escudo puerta concha reyes capitel}; do corre "capa_$c" relieves.py -- "$T" $c; done
"$H/venvs/cad/bin/python" texturas.py "$T" "$W/pbr" --vista
ls -l "$W/modelos/santos.glb" "$W"/pbr/tallas*.ktx2
