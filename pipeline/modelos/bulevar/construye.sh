#!/bin/bash
# Rehace web/public/modelos/bulevar.glb desde cero (algo más de un minuto):  bash construye.sh [carpeta de trabajo] [salida.glb]
# Variables: SOLO=ancla,buho  solo esos nodos, sin tocar el GLB publicado si no se da la salida
#            SIN_BRONCE=1     no rehace las dos figuras de bronce (usa las de la carpeta de trabajo)
#            HERRAMIENTAS     carpeta con blender, gltfpack y el entorno de Python (por defecto ~/herramientas-3d)
# El cuerpo base (CC0) y sus utilerías son los de ../constructores; todo lo demás, texturas incluidas, se genera aquí.
set -e; cd "$(dirname "$0")"; export PYTHONDONTWRITEBYTECODE=1
H="${HERRAMIENTAS:-$HOME/herramientas-3d}"; T="${1:-$(mktemp -d)}"; mkdir -p "$T"; T="$(cd "$T" && pwd)"; FIN="${2:-../../../web/public/modelos/bulevar.glb}"; [ -n "$SOLO" ] && FIN="${2:-$T/prueba.glb}"
B="$H/bin/blender -b --python-exit-code 1 -P"; export PY="$H/venvs/cad/bin/python"
"$PY" texturas.py "$T"
if [ -z "$SIN_BRONCE" ]; then
  $B figura.py -- sentada "$T" > "$T/sentada.log" 2>&1 & P1=$!; $B figura.py -- hombre "$T" > "$T/hombre.log" 2>&1 & P2=$!; wait $P1; wait $P2
  $B figura.py -- hornea "$T" > "$T/horno.log" 2>&1
fi
$B todo.py -- "$T" "$T/bulevar.glb" > "$T/todo.log" 2>&1
# -vpf: los nodos conservan la transformación identidad (se pueden instanciar tal cual); -vt 16: las UV repiten varias veces
"$H/bin/gltfpack" -i "$T/bulevar.glb" -o "$FIN" -cc -tc -kn -km -vpf -vt 16 -tq color 8 -tq attrib 5 -tq normal 6 -tl attrib 1024
ls -l "$FIN"
