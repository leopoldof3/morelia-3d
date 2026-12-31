# Setup 3D para esta Mac (medido)

MacBook Air M5, 10 CPU / 10 GPU, 24 GB, macOS 27.3.1. Pruebas del 31 de diciembre de 2026. Gasto: $0.
Complementa a [investigacion-fotorealismo-3d.md](investigacion-fotorealismo-3d.md).

## Setup elegido

| Trabajo | Herramienta | Por qué |
|---|---|---|
| Monumentos y edificios fotografiables | **Object Capture** (`objcap`) → `limpiar-malla` → `gltfpack` | Seis minutos de fotos a malla, sin calcular poses aparte, y conserva el ladrillo. |
| Kits, portales, mobiliario | **Blender 5.3 sin ventana**, manejado por el agente | Misma calidad que las alternativas y menos contexto leído. También hornea, renderiza y repara mallas. |
| Materiales | **Poly Haven (CC0)**. Con foto propia: Marigold para el color, Lotus para la normal, rugosidad fija de 0.85 | Ningún método propio iguala a un material ya hecho. |
| Compresión para web | **`gltfpack`** nativo, texturas KTX2 | Ocupa entre 4 y 8 veces menos memoria de GPU que JPG o WebP. |
| Visor | **Seguir en `WebGLRenderer`** y pasar a PBR con iluminación de entorno | Cuesta cerca de 1 ms por cuadro a 3440×1440. |
| Splats (opcional) | **MetalSplat** por calidad, **msplat** por rapidez | Solo para luz fija. El visor actual necesitaría SparkJS para mostrarlos. |

## De fotos a la web

```sh
export PATH="$HOME/herramientas-3d/bin:$PATH"
doctor                                              # comprueba que todo arranque
objcap fotos/ captura/ --caras 250000 --textura 8192
limpiar-malla captura/*.obj limpia/edificio.obj     # quita cielo pegado y piezas sueltas
gltfpack -i limpia/edificio.obj -o edificio.glb -cc -tc -tl 4096 -si 0.4
```

El archivo final necesita `KTX2Loader` y `MeshoptDecoder` en el `GLTFLoader`. Probado en Three.js con `WebGLRenderer`:

| Versión | Triángulos | Tamaño |
|---|---|---|
| Ligera, sin limpiar (`-tl 2048 -si 0.2`) | 50 mil | 1.3 MB |
| Limpia (`-tl 4096 -si 0.4`) | 92 mil | 3.9 MB |
| Completa, sin limpiar (`-tl 4096`) | 250 mil | 4.7 MB |

Límites de este flujo:

- `limpiar-malla` tarda 2 segundos, pero en la prueba también se llevó la cúpula y parte del techo, unidos a la malla solo por el cielo. Techos y remates se completan en Blender.
- Los árboles salen como láminas. Conviene borrarlos y poner los del visor.
- `gltfpack` solo tomó el color. Object Capture también entrega normal, oclusión y rugosidad, que hay que conectar en Blender.
- La luz del día de la foto queda en la textura. Fotografiar con cielo nublado.

## Resultados

### Reconstrucción

«South Building» de COLMAP: 112 fotos para reconstruir y 16 reservadas para medir. PSNR y SSIM se calculan en las 16 reservadas, dentro de la zona que cubre Object Capture y solo donde cada malla tiene superficie; más alto es mejor. «Cobertura» es la parte de la imagen que el método logra llenar.

| Método | Tiempo | PSNR | SSIM | Cobertura | Resultado |
|---|---|---|---|---|---|
| MetalSplat | 182 s + poses | 22.03 | 0.689 | — | splat, 4.6 MB en `.sog` |
| msplat | 112 s + poses | 21.16 | 0.664 | — | splat, 3.7 MB en `.sog` |
| Brush | 327 s + poses | 21.13 | 0.631 | — | splat, 4.5 MB en `.sog` |
| **Object Capture** | **358 s** | 18.78 | 0.594 | 0.87 | malla, 250 mil triángulos |
| OpenMVS | unos 8–10 min + poses | 18.59 | 0.632 | 0.77 | malla, 836 mil triángulos |
| MapAnything | 41 s + poses | 16.70 | 0.286 | 0.63 | malla ruidosa, 38 fotos |

Los splats ganan en PSNR, pero se entrenaron a 800 px y emborronan el ladrillo que Object Capture conserva. Object Capture falla en ramas y postes delgados. En la misma zona exacta, OpenMVS empata en PSNR (18.59 contra 18.74) y gana en SSIM (0.632 contra 0.575), pero perdió la cúpula y el techo y necesita calcular poses antes.

Poses con COLMAP: 195 s en modo incremental (error de 0.58 px) y 149 s en modo global (0.95 px), más rasgos y emparejado. Los dos ubicaron las 128 fotos.

### Modelado con agentes

Mismo encargo para Opus 5.6: un portal de cantera y un farol. Todas las piezas pasaron las comprobaciones automáticas. La nota promedia la fidelidad, el detalle y la limpieza que dio un juez sin saber qué herramienta era.

| Herramienta | Portal: min / tokens de salida / nota | Farol: min / tokens de salida / nota |
|---|---|---|
| Blender | 11.7 / 44,815 / 8.2 | 7.9 / 35,285 / 8.4 |
| Bob | 9.4 / 38,156 / 8.7 | 7.3 / 37,294 / 8.7 |
| Sculta | 9.4 / 45,359 / 8.9 | 7.1 / 31,527 / 8.8 |
| build123d | 13.3 / 50,646 / 7.7 | 9.1 / 40,695 / 9.2 |

Con una sola corrida por celda, estas diferencias no bastan para declarar un ganador. Blender se elige por lo que además sabe hacer. Bob y Sculta son buenas alternativas ligeras.

### Materiales

Cuatro materiales CC0 iluminados en Blender, con la respuesta correcta conocida.

| Mapa | Referencia simple | OpenCV | Modelo de IA | Mejor opción |
|---|---|---|---|---|
| Color (PSNR, más es mejor) | foto cruda: 23.48 | 22.95 | Marigold: 24.34 | Marigold + detalle de la foto: **25.12** |
| Normal (error, menos es mejor) | plana: 14.66° | 23.14° | Lotus: **12.03°** | Lotus |
| Rugosidad (error, menos es mejor) | fija en 0.85: **0.105** | — | Marigold: 0.326 | valor fijo |

### Visor a 3440×1440

Escena de prueba con 3,600 edificios, no el visor de Morelia. Para 60 cuadros por segundo hay 16.7 ms.

| Configuración | ms por cuadro |
|---|---|
| WebGL, Lambert (el tipo de material actual) | 1.42 |
| **WebGL, PBR + luz de entorno** | **2.34** |
| WebGPU, PBR + interiores simulados | 2.57 |
| Lo anterior + oclusión ambiental a media resolución | 6.61 |
| Lo anterior con oclusión a resolución completa | 16.32 |

La oclusión ambiental (`GTAONode`) y los splats nativos de Three.js r188 exigen `WebGPURenderer`. Migrar obliga a reescribir 15 parches `onBeforeCompile` en 8 archivos. PBR y la luz de entorno no lo necesitan.

### Compresión

| Textura de color 2K | Archivo | Fidelidad (PSNR) | Memoria de GPU |
|---|---|---|---|
| **KTX2 ETC1S** | 730 KB | 35.4 | 2.7 MB |
| KTX2 UASTC | 4,109 KB | 43.6 | 5.3 MB |
| WebP | 630 KB | 39.0 | 21.3 MB |
| JPG | 901 KB | 39.9 | 21.3 MB |

Geometría del portal con gzip: `gltfpack` 49 KB, Draco 75 KB, meshopt de `gltf-transform` 141 KB.

## Descartado o sin probar

- **Depth Anything 3:** usó 29 GB con solo 16 fotos.
- **StableDelight:** terminó 1 de 4 materiales y empeoró el color.
- **OpenCV para normales:** peor que una normal plana. Sirve para filtrar fotos borrosas.
- **MapAnything:** rápido, útil para una vista previa, no para mallas finales.
- **TRELLIS.2 local: sin probar.** Depende de DINOv3, que pide aprobación con una cuenta de Hugging Face.

## Fallas conocidas

- El COLMAP 4.2.1 de Homebrew se cae al emparejar en CPU. Usar `pycolmap` (190 pares en 6.7 s).
- `TextureMesh` de OpenMVS dañó los colores; se arregló con `--global-seam-leveling 0 --local-seam-leveling 0`.
- El `gltfpack` de npm no genera KTX2. El de `bin/` es el nativo.
- msplat mueve las coordenadas al exportar. Pasar `keep_crs=True`.
- La TSDF clásica de Open3D 0.20 devuelve mallas vacías. Usar `t.geometry.VoxelBlockGrid`.

## Instalación

Todo está en `~/herramientas-3d` (13 GB, de ellos 4.7 GB en `bench/`) y los modelos en `~/.cache/huggingface/hub` (18 GB en total). Con Homebrew se instalaron `colmap`, `cmake`, `ninja`, `exiftool`, `blender` y `material-maker`. `bench/` guarda los scripts y resultados de estas pruebas.

## Qué tan firmes son

Un edificio, dos piezas modeladas, cuatro materiales y una corrida por caso. Alcanza para elegir por dónde empezar, no para diferencias pequeñas. No apareció ningún aviso térmico, pero ninguna prueba fue de horas. Falta repetirlo con fotos de Morelia.
