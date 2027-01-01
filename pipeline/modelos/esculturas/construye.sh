#!/bin/bash
# Rehace web/public/modelos/esculturas.glb y esculturas-grandes.glb desde cero (unos ocho minutos, un Blender a la vez):  bash construye.sh [carpeta de trabajo] [salida.glb]
# Variables: SOLO=tarascas,...   solo esas estatuas, lotes o piedras sueltas; sin salida explícita no toca el GLB publicado
#            DESDE=baja|horno|monta   reaprovecha lo ya hecho en la carpeta de trabajo
#            HERRAMIENTAS     carpeta con blender, gltfpack y el entorno de Python (por defecto ~/herramientas-3d)
# Qué piezas lleva cada estatua y con cuántos triángulos está en estatuas.py. El cuerpo base (CC0) y la ropa son los de ../constructores; la piedra, la de ../bulevar.
set -e; cd "$(dirname "$0")"; export PYTHONDONTWRITEBYTECODE=1
H="${HERRAMIENTAS:-$HOME/herramientas-3d}"; T="${1:-$(mktemp -d)}"; mkdir -p "$T"; T="$(cd "$T" && pwd)"; FIN="${2:-../../../web/public/modelos/esculturas.glb}"; [ -n "$SOLO" ] && FIN="${2:-$T/prueba.glb}"
PY="$H/venvs/cad/bin/python"; paso=0; case "$DESDE" in baja) paso=1;; horno) paso=2;; monta) paso=3;; esac
b() { local r="$1"; shift; "$H/bin/blender" -b --python-exit-code 1 -P "$@" < /dev/null > "$T/$r.log" 2>&1 || { tail -5 "$T/$r.log"; exit 1; }; }
[ -f "$T/piedra_color.png" ] || "$PY" ../bulevar/texturas.py "$T"
[ $paso -lt 3 ] && ./lista.py "$SOLO" > "$T/lista.txt" && while read -r e tono p arch n1 n2 forma; do
  if [ "$p" = = ]; then b "horno_$e" horno.py -- "$e" "$T"; "$PY" patina.py "$e" "$tono" "$T"; continue; fi
  [ $paso -lt 2 ] || continue
  if [ "$arch" = relieves.py ]; then b "$p" "$arch" -- "$p" "$T" "$n1"; continue; fi      # el relieve sale ya reducido
  [ $paso -lt 1 ] && b "$p" "$arch" -- "$p" "$T"
  b "baja_$p" ../constructores/baja.py -- "$p" "$T" "$n1" "$n2"
  [ "$forma" = - ] || b "silueta_$p" silueta.py -- "$p" "$T" ${forma/x/ } "$n1"
done < "$T/lista.txt"
b monta monta.py -- "$T" "$T/esculturas.glb"
# sin -vpf: gltfpack guarda la escala en el nodo, y Esculturas la respeta. Con estas calidades las dos primeras estatuas caben en 3 MB
comprime() { "$H/bin/gltfpack" -i "$1" -o "$2" -cc -tc -kn -km -vt 14 -tl color,attrib 1024 -tq color 7 -tq attrib 4 -tq normal 3; }
if [ -n "$SOLO" ]; then comprime "$T/esculturas.glb" "$FIN"; else
  python3 reparte.py "$T/esculturas.glb"
  comprime "$T/ciudad.glb" "$FIN"; comprime "$T/grandes.glb" "${FIN%.glb}-grandes.glb"
fi
grep -a NODO "$T/monta.log"; ls -l "${FIN%.glb}"*.glb
