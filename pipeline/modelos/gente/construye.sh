#!/bin/bash
# Rehace web/public/modelos/gente.glb desde cero (unos siete minutos, un Blender a la vez):  bash construye.sh [carpeta de trabajo] [salida.glb]
# Variables: SOLO="joven abuela"   solo esas personas, si las demás ya están en la carpeta de trabajo
#            DESDE=baja|texturas|anima   reaprovecha lo ya hecho en la carpeta de trabajo
#            HERRAMIENTAS     carpeta con blender, gltfpack y el entorno de Python (por defecto ~/herramientas-3d)
# El cuerpo es el de Human Base Meshes (CC0) por los constructores de ../constructores y ../esculturas. Para ver poses sin exportar: MIRA=hoja.png FILA=paso|pies blender -b -P anima.py -- <carpeta> joven
set -e; cd "$(dirname "$0")"; export PYTHONDONTWRITEBYTECODE=1
H="${HERRAMIENTAS:-$HOME/herramientas-3d}"; T="${1:-$(mktemp -d)}"; mkdir -p "$T"; T="$(cd "$T" && pwd)"; FIN="${2:-../../../web/public/modelos/gente.glb}"
paso=0; case "$DESDE" in baja) paso=1;; texturas) paso=2;; anima) paso=3;; esac
b() { local r="$1"; shift; "$H/bin/blender" -b --python-exit-code 1 -P "$@" < /dev/null > "$T/$r.log" 2>&1 || { tail -5 "$T/$r.log"; exit 1; }; }
for p in ${SOLO:-joven mayor senora muchacha senor abuela nino estudiante}; do
  [ $paso -lt 1 ] && b "alta_$p" personas.py -- "$T" "$p"
  [ $paso -lt 2 ] && b "baja_$p" baja.py -- "$T" "$p"
done
[ $paso -lt 3 ] && "$H/venvs/cad/bin/python" texturas.py "$T"
b anima anima.py -- "$T"
# -kn guarda los nombres de las mallas y -ke la zancada; el clip va a 30 cuadros porque gente.ts lo lee cuadro por cuadro
"$H/bin/gltfpack" -i "$T/gente.glb" -o "$FIN" -cc -tc -kn -km -ke -af 30 -vp 14 -vt 13 -tq color 7 -tq normal 5
python3 aparta.py "$FIN"      # las telas quedan en gente-color.ktx2 y gente-normal.ktx2
grep -a 'GLB \|PASO' "$T/anima.log"; ls -l "$FIN"
