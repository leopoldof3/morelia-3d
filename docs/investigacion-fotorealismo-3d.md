# Investigación: Técnicas Óptimas de Modelado 3D para Fotorrealismo Masivo y Económico en Apple M5

> **Fecha:** Diciembre 2026  
> **Hardware objetivo verificado:** MacBook Air (`Mac17,3`) · **Apple M5** (CPU 10 núcleos: 4 Super + 6 Eficiencia; GPU 10 núcleos con **Neural Accelerators por núcleo**, **Metal 4** y **MetalRT** de 3.ª gen.) · **24 GB de memoria unificada** (153 GB/s) · **Sin ventilador (enfriamiento pasivo)** · macOS 27.3.1 · Xcode instalado · ~318 GB SSD libres · **Sin NVIDIA/CUDA**.  
> **Contexto del repositorio:** [`morelia-3d`](../README.md) — visor web de ciudad completa (22 × 17 km, ~396,650 edificios, Three.js `0.188.0`, hosting estático, licencia MIT, sin Google Maps/Street View).

> **Corregido el 31-dic-2026:** varias afirmaciones de este reporte se midieron en esta Mac y no se sostuvieron. Las corregidas llevan la marca «Medido». Los resultados y el setup elegido están en [setup-mac-m5.md](setup-mac-m5.md).

---

## Resumen Ejecutivo

El fotorrealismo masivo y económico **no se logra con una sola herramienta de IA 3D**, sino con una **arquitectura híbrida ("Pirámide 80 / 20 / 1")** que alinea cada técnica con las fortalezas reales del Apple M5 y evita quemar tokens de LLM, créditos de GPU o memoria del navegador:

1. **80%+ del volumen urbano (~390,000 edificios genéricos):** Geometría ligera desde datos abiertos (Overture Maps + INEGI LiDAR) vestida con **atlas PBR reales rectificados con OpenCV**, **Interior Mapping** en shader (profundidad interior con 0 triángulos extra), compresión **KTX2** (-75% a -87.5% de VRAM) y entrega por **`BatchedMesh` / OGC 3D Tiles 1.1 (`EXT_meshopt_compression`)**. **Costo de cómputo e IA: $0.**
2. **15–20% (corredores, plazas, edificios reconocibles y mobiliario urbano):** **Kits modulares instanciados** creados por agentes de código mediante motores headless diseñados para agentes (**Bob `Bndrwe/bob`**, **Sculta**, **Blender 5.0 Headless MetalRT + Geometry Nodes / Buildify** y **`build123d`**) con materiales PBR reales obtenidos a **$0 en local** (**Poly Haven / ambientCG** CC0 → **Material Maker** → **Marigold IID + Lotus** en M5 MPS). Esto sustituye los >1.2 MB de geometría escrita a mano en `web/src/conocidos/*.ts` por piezas reutilizables y más realistas.
3. **1% (50–150 monumentos e hitos héroe — Catedral, Acueducto, Clavijero, Tarascas, Santuario):**
   - **Para escenas con iluminación dinámica (día/tarde/noche):** Fotogrametría real en Metal (**Apple RealityKit Object Capture** `.custom` OBJ+PBR, elegido tras medir; alternativa: **COLMAP 4.2** + **OpenMVS**) → mallas PBR re-iluminables decimadas y horneadas en Blender MetalRT.
   - **Para ornamentación barroca compleja o recorridos de luz fija:** **3D Gaussian Splatting (3DGS)** entrenado localmente en Metal en **3–5 minutos** (**`msplat`** o **`Brush`**) y servido en **`.spz`** (nativo en Three.js `0.188.0`) o **`.rad`** (streaming con LOD en **SparkJS 2.0**).
   - **Para esculturas/props únicos sin captura propia:** Ráfagas de GPU en nube con **`TRELLIS.2`** (**Modal** da **$30/mes gratis** ≈ 800–1,400 assets/mes a ~$0.02/asset) o **Meta `SAM 3D Objects`** (**$0.015–$0.02/foto** en `fal.ai`), siempre decimados y horneados a mapas normales en el M5 local antes de subirlos a la web.

---

## 1. Realidad del Hardware: Qué Vuela y Qué Se Atora en esta MacBook Air M5

| Dimensión | Capacidad real del MacBook Air M5 (24 GB) | Implicación directa en tu flujo 3D |
| --- | --- | --- |
| **GPU + Metal 4 + Neural Accelerators** | 10 núcleos GPU con aceleradores matriciales dentro de cada núcleo, Metal 4 TensorOps y ray tracing por hardware (MetalRT 3.ª gen., ~45% más rápido que M4; >4× pico de cómputo IA GPU vs M4) ([Apple M5](https://www.apple.com/)). | **MLX**, **RealityKit Object Capture**, **Blender 5.0 MetalRT** (Cycles baking/renders cortos), **`msplat`** y **`Brush`** vuelan localmente a $0. |
| **Memoria unificada (24 GB @ 153 GB/s)** | macOS reserva ~4–6 GB y topa la memoria GPU cableada al ~70–75% (**techo práctico ~16–18 GB**). Puede elevarse temporalmente con `sudo sysctl iogpu.wired_limit_mb=20000` (nunca pasar de ~20 GB para evitar kernel panic). | Cabe inferencia PBR (`Marigold`/`Lotus` ~4–6 GB), `MapAnything` con `minibatch_size=1`, 3DGS hasta ~6–8M splats (`OpenSplat`: ~2 GB / 1M splats). **No caben** `DA3-BASE` multivista (medido: 29 GB con 16 fotos) ni pipelines combinados >24 GB (`Hunyuan3D-2.1` 29 GB, `SAM 3D` ≥32 GB). |
| **Chasis sin ventilador (Fanless)** | Rinde al 100% en ráfagas de **2 a 10 minutos**; tras ~10–15 min de GPU sostenida satura térmicamente y baja relojes ~15–25%. | **Regla de oro:** Diseñar todo en **lotes cortos / troceados** (`global_mapper`, `msplat` ~3–5 min, `OpenMVS MvsScalablePipeline`, baking por asset) en vez de corridas monolíticas de horas. Elevar la laptop o usar flujo de aire en lotes nocturnos. |
| **Ausencia de NVIDIA / CUDA** | No existen en macOS: `nvdiffrast`, `nvdiffrec`, `cumesh`, `o_voxel._C`, `spconv`, `gsplat` (upstream), `kaolin`, `flash-attn`, `cupy-cuda12x`, `colmap patch_match_stereo`, ni `Meshroom DepthMap`. | **Nunca pelear compilando CUDA en Mac:** usar alternativas nativas Metal/CPU/MPS locales o delegar únicamente la generación 3D pesada a GPU serverless por segundos (**Modal / fal.ai / RunPod**). |

---

## 2. Motores y Herramientas Open Source para Agentes IA (Incluyendo Bob)

El error más caro al modelar con agentes IA hoy es pedirles que escriban miles de líneas de Three.js a mano (como los >1.2 MB en `web/src/conocidos/*.ts`) o que iteren mandando capturas PNG gigantes al chat. En 2025–2026 surgió una categoría nueva de herramientas hechas explícitamente para agentes.

### 2.1 `Bob` (`Bndrwe/bob`) y `Sculta` — Motores Headless para Agentes

* **`Bob`** ([`github.com/Bndrwe/bob`](https://github.com/Bndrwe/bob) · **Licencia MIT**):
  * **Qué es:** Un binario estático único de **~1.23 MB** sin dependencias externas, pensado para que un agente IA escriba scripts cortos en lenguaje `.pipe`, lea diagnósticos geométricos compactos, corrija sus propios errores y exporte **GLB (PBR + animaciones), USDZ, OBJ, STL, 3MF o STEP**.
  * **Medido:** no ahorra tokens en piezas reales. Con el mismo encargo, los agentes con Bob gastaron lo mismo que con Blender (37–38 mil tokens de salida contra 35–45 mil), y Blender leyó menos contexto. La calidad fue equivalente.
  * **Lo que ofrece, según su README:**
    * Toda la gramática base cabe en **`bob spec` (~1,200 tokens)**; el resto se pide bajo demanda (`bob spec gear`). Vía su servidor MCP (`tools/mcp/README.md`), el script se envía una sola vez y después solo diffs; construir 20 variantes en lote cuesta menos de la mitad de tokens por modelo.
    * **Autodiagnóstico geométrico sin tokens de visión:** Cada ejecución devuelve si la malla es cerrada (`WT=ok`), género/huecos (`g=1`), caras (`F`), volumen, `bbox` y alertas de piezas que *casi* se tocan (`warning: parts "mug" and "handle" almost touch (gap 0.0055)`). El agente detecta errores flotantes o desalineados **sin renderizar ni gastar tokens de visión**.
    * **Velocidad:** En su benchmark de 31 piezas es **252× más rápido que Blender en promedio (hasta 629×)** con ~1.9 MB de RAM pico.
    * **Soporte Apple Silicon:** Tiene binario nativo macOS y módulo experimental de **ray tracing en Metal** ([`tools/metal/README.md`](https://github.com/Bndrwe/bob/blob/main/tools/metal/README.md)), además de path tracer CPU con cielos físicos, HDRI, texturas fotográficas y `mat("windows")` (interiores iluminados detrás de ventanas para calles de casas) y visor en vivo `bob-live`.
  * **Límite real en fotorrealismo masivo:** `Bob` es excelente para **mobiliario urbano, kits arquitectónicos modulares (arcos, balcones, cúpulas, herrería, postes, quioscos, fuentes, bancas) y hitos geométricos limpios**, pero **no** sustituye la fotogrametría ni 3DGS para relieves barrocos orgánicos escaneados de la realidad ni es un motor de streaming de ciudad en navegador.
* **`Sculta`** (antes *Forma*, [`github.com/wrong-nebula/sculta`](https://github.com/wrong-nebula/sculta) · **Licencia MIT**): Alternativa en Rust puro (~1.2–6 MB) con sintaxis `sculta-pipe`, servidor MCP integrado, validación topológica en milisegundos y exportación GLB/OBJ/STL/3MF. (En benchmarks de `Bob`, `Bob` corre ~1.9× más rápido en promedio y suma path tracing PBR/Metal y físicas).

### 2.2 Blender 5.0 Headless (MetalRT) + MCP + Kits Procedurales de Ciudad

* **Blender 5.0+ en M5** ([`blender.org`](https://www.blender.org/)): Desde la versión 5.0 las compilaciones de macOS son **exclusivamente Apple Silicon (`arm64`)** con **Metal + MetalRT** por hardware.
  * **Modo recomendado para agentes (Headless CLI):** `blender --background --python script.py` evita overhead de interfaz, es reproducible y versionable en Git.
  * **Dos detalles críticos en macOS:** (1) `--background` arranca Cycles en CPU salvo que el script active `METAL` explícitamente (`prefs.compute_device_type = 'METAL'`); (2) EEVEE en headless puro sin sesión gráfica Aqua puede producir cuadros negros — usa **Cycles Metal GPU (16–32 samples + OpenImageDenoise)** para previsualizaciones y horneado PBR infalibles en segundos.
* **Servidores MCP para Blender:**
  * **`mcp-for-blender`** (antes `blender-mcp`, [`github.com/ahujasid/mcp-for-blender`](https://github.com/ahujasid/mcp-for-blender) · 42.8k★ · GPL-3.0): Permite inspeccionar escenas, ejecutar Python, tomar capturas del viewport y buscar/importar assets CC0 de **Poly Haven** sin API key. Requiere Blender GUI abierto; úsalo para *look-dev* interactivo, y scripts headless para producción por lotes.
  * **`blender-assets-mcp`** ([`github.com/TimotheFCN/blender-assets-mcp`](https://github.com/TimotheFCN/blender-assets-mcp)): Añade búsqueda anónima directa tanto en **Poly Haven** como en **ambientCG**.
* **Multiplicadores procedurales de ciudad dentro de Blender (todos nativos en M5):**
  * **Buildify** ([`paveloliva.gumroad.com/l/buildify`](https://paveloliva.gumroad.com/l/buildify) · $0+, Geometry Nodes) y **BuildingNodes** ([`github.com/Durman/BuildingNodes`](https://github.com/Durman/BuildingNodes)): Toman huellas planas de OSM y generan edificios modulares completos (portales en planta baja, balcones, cornisas, azoteas) instanciando kits arquitectónicos reutilizables.
  * **Blosm** ([`github.com/vvoovv/blosm`](https://github.com/vvoovv/blosm) · GPL base / Pro pago) y **BlenderGIS** ([`github.com/domlysz/BlenderGIS`](https://github.com/domlysz/BlenderGIS) · GPL-3.0): Importación directa de OSM, Shapefiles, GeoTIFF DEM y ortofotos a Blender.
  * **Infinigen** (Princeton VL, [`github.com/princeton-vl/infinigen`](https://github.com/princeton-vl/infinigen) · **BSD-3-Clause**): Genera vegetación fotorrealista procedural (árboles, palmeras, arbustos), rocas y materiales en Blender/Geometry Nodes (en macOS funcionan objetos, materiales y terreno CPU; omitir terreno CUDA).

### 2.3 CAD Paramétrico y Utilidades de Malla / Empaquetado (100% Nativos `arm64`)

| Herramienta | Fuente primaria | Licencia | Rol exacto en el pipeline económico en M5 |
| --- | --- | --- | --- |
| **`build123d`** / **CadQuery** | [`github.com/build123d/build123d`](https://github.com/build123d/build123d) · [`github.com/CadQuery/cadquery`](https://github.com/CadQuery/cadquery) | Apache-2.0 | Modelado B-Rep exacto (OpenCASCADE) en Python para arcos, molduras, barandales, faroles y herrería sin artefactos booleanos. |
| **PyMeshLab** | [`github.com/cnr-isti-vclab/PyMeshLab`](https://github.com/cnr-isti-vclab/PyMeshLab) | GPL-3.0 | Wheels `osx-arm64` oficiales: decimación cuádrica, cierre de huecos, reparación manifold y bake de AO en lotes Python. |
| **Instant Meshes** / **QuadriFlow** | [`github.com/wjakob/instant-meshes`](https://github.com/wjakob/instant-meshes) · [`github.com/hjwdzh/QuadriFlow`](https://github.com/hjwdzh/QuadriFlow) | BSD-3 | Retopología automática a quads (QuadriFlow ya viene integrado en Blender vía `bpy.ops.object.quadriflow_remesh()`). |
| **Trimesh** / **Open3D** | [`github.com/mikedh/trimesh`](https://github.com/mikedh/trimesh) · [`github.com/isl-org/Open3D`](https://github.com/isl-org/Open3D) | MIT | `trimesh`: validaciones geométricas en 0 tokens (escala, piso `z=0`, triángulos, UVs). `Open3D`: fusión TSDF/Poisson de nubes de puntos y LiDAR. |
| **`gltfpack`** | [`github.com/zeux/meshoptimizer`](https://github.com/zeux/meshoptimizer) | MIT | **Medido:** comprime la geometría casi 3 veces mejor que `gltf-transform meshopt` (portal de 14,860 triángulos: 49 KB contra 141 KB, con gzip). |
| **`@gltf-transform/cli`** | [`github.com/donmccurdy/glTF-Transform`](https://github.com/donmccurdy/glTF-Transform) · [`gltf-transform.dev/cli`](https://gltf-transform.dev/cli) | MIT | **Paso obligatorio final:** deduplica, instancia (`EXT_mesh_gpu_instancing`), comprime mallas (`meshopt`) y transcodifica texturas a **KTX2**. |

---

## 3. Visión Computacional (OpenCV), Fotogrametría, 3DGS y Reconstrucción Neuronal a $0 en M5

### 3.1 El Superpoder Subestimado de `OpenCV` para Fotorrealismo Masivo

[`OpenCV`](https://github.com/opencv/opencv) (**Apache-2.0**, nativo `arm64`) no modela edificios completos por sí solo, pero es el **mayor multiplicador de eficiencia** antes y después de reconstruir:

1. **Extracción inteligente de keyframes de video (ahorro de 10×–30× en cómputo y calor):** Grabar caminatas o vuelos en 4K/60fps, filtrar nitidez con varianza Laplaciana (`cv2.Laplacian(gray, cv2.CV_64F).var()`) y espaciado geométrico por flujo óptico/homografía (`cv2.findHomography(..., cv2.RANSAC)`). Convierte 10,000 cuadros redundantes en 200–400 fotos ultra-nítidas antes de tocar SfM o 3DGS.
2. **Rectificación ortogonal de fachadas (ahorro de 1,000× en polígonos):** Detectar líneas estructurales (`HoughLinesP`/LSD) → agrupar puntos de fuga ortogonales → aplicar `cv2.getPerspectiveTransform` + `cv2.warpPerspective` para enderezar fotos callejeras en **tiras fronto-paralelas 4K** listas para pegar como atlas PBR sobre cajas simples de edificios. Una cuadra entera se ve fotorrealista con cientos de triángulos en lugar de millones.
3. **Costura sin uniones visibles:** `cv2.detail.ExposureCompensator` (`GainCompensator`) + `cv2.detail.MultiBandBlender` (pirámides Laplacianas) fusionan múltiples fotos de una manzana compensando cambios de exposición sin costuras.
4. **Calibración y enmascaramiento:** Desdistorsión a cámara `PINHOLE` (requerida por `MetalSplat`/`OpenMVS`) y máscaras ONNX para quitar autos, peatones y cielo antes de reconstruir.

### 3.2 Fotogrametría Clásica y Nativa sin CUDA en Apple Silicon

| Herramienta | Fuente primaria | Licencia | Nativo en M5 (sin CUDA) | Mejor uso práctico en esta Mac (24 GB) |
| --- | --- | --- | --- | --- |
| **Apple RealityKit Object Capture (`PhotogrammetrySession`)** | [`developer.apple.com/documentation/realitykit/photogrammetrysession`](https://developer.apple.com/documentation/realitykit/photogrammetrysession) | $0 macOS SDK (comercial OK) | **Sí (Metal nativo)** | **Mejor opción $0 para monumentos/fachadas héroe (80–250 fotos/bloque).** Usar `detail: .custom` (`maximumPolygonCount`, `maximumTextureDimension`), **`isObjectMaskingEnabled = false`** (para edificios), `sampleOrdering: .sequential` en recorridos y destino carpeta para exportar **OBJ + mapas PBR separados** (albedo, normal, AO, roughness, displacement). |
| **COLMAP 4.2.1 (`global_mapper`)** | [`github.com/colmap/colmap`](https://github.com/colmap/colmap) · GLOMAP absorbido ([`github.com/colmap/glomap`](https://github.com/colmap/glomap)) | BSD-3-Clause | **Sí para SfM disperso** (CPU Ceres). **NO para MVS denso** (`patch_match_stereo` exige CUDA). | **GLOMAP se integró oficialmente en COLMAP como `global_mapper`.** Medido con 128 fotos: 149 s contra 195 s del incremental, con más error (0.95 px contra 0.58 px); con unas cien fotos conviene el incremental. Además, el COLMAP 4.2.1 de Homebrew se cae al emparejar en CPU: hay que emparejar con `pycolmap` y desde 4.2.0 reconstruye múltiples tramos desconectados. Ideal para calcular poses exactas de cámara antes de `OpenMVS`, `MapAnything`, `msplat` o `Brush`. |
| **OpenMVS** | [`github.com/cdcseacave/openMVS`](https://github.com/cdcseacave/openMVS) | AGPL-3.0 *(solo software, no tus mallas)* | **Sí (`arm64` CPU multi-hilo)** | **Medido:** fachadas al nivel de Object Capture, pero perdió techo y cúpula y necesita poses de COLMAP; queda como alternativa. **Reemplazo de COLMAP MVS en Mac:** `InterfaceCOLMAP → DensifyPointCloud → ReconstructMesh → RefineMesh → TextureMesh`. Incluye **`scripts/python/MvsScalablePipeline.py`**, que divide escenas que exceden 24 GB RAM en sub-escenas y las fusiona al final. |
| **OpenDroneMap (ODM / WebODM)** | [`github.com/OpenDroneMap/ODM`](https://github.com/OpenDroneMap/ODM) · [`docs.opendronemap.org`](https://docs.opendronemap.org/) | AGPL-3.0 *(output tuyo)* | **Sí (Docker `linux/arm64` CPU)** | **Estándar $0 para fotogrametría aérea con dron:** ortofotos georreferenciadas, DSM/DTM y mallas texturizadas OBJ/glTF/3D Tiles. Usar `--split` para mantenerse dentro de 24 GB y evitar sobrecalentamiento. |
| **AliceVision Meshroom** | [`github.com/alicevision/Meshroom`](https://github.com/alicevision/Meshroom) | MPL-2.0 | **No recomendado en Mac** | Sin CUDA en macOS pierde el nodo `DepthMap` (MVS denso) y PopSIFT, quedando solo en mallas borrador. Evitar en M5. |

### 3.3 3D Gaussian Splatting (3DGS / 2DGS) en Apple Silicon

En 2025–2026 ya no hace falta NVIDIA para entrenar 3DGS de alta calidad localmente:

| Entrenador 3DGS | Fuente primaria | Licencia | Backend en M5 | Rendimiento / RAM verificados | Cuándo elegirlo |
| --- | --- | --- | --- | --- | --- |
| **`msplat`** | [`github.com/rayanht/msplat`](https://github.com/rayanht/msplat) | **Apache-2.0** | **100% shaders Metal fusionados** (sin PyTorch/CUDA) | Mip-NeRF 360 full-res en **~70 s** y ~350 FPS en M4 Max (**~3–5 min** estimados en GPU 10-core M5 — termina *antes* del throttling térmico). | **Entrenamiento más rápido en MacBook Air M5** para lotes de monumentos desde poses COLMAP/Polycam. |
| **`Brush`** | [`github.com/ArthurBrussee/brush`](https://github.com/ArthurBrussee/brush) (5.6k★) | **Apache-2.0** | Rust + Burn + WebGPU (`wgpu` → **Metal nativo**) | Binario único, visor interactivo en vivo, densificación MCMC, soporte de máscaras (cielo/gente), exporta `.ply` y `.compressed.ply`. | **Herramienta integral #1 en Mac** cuando necesitas visor interactivo, enmascarar peatones/cielo y escenas amplias. |
| **`OpenSplat`** | [`github.com/WebODM/OpenSplat`](https://github.com/WebODM/OpenSplat) (2.3k★) | AGPL-3.0 | C++ + LibTorch **Metal (`MPS`)** | Regla de RAM del README: **~2 GB por cada 1M de Gaussianas** (techo práctico ~6–8M splats en 24 GB). ~5–15 min/escena. Exporta `.ply`, `.splat`, **`.spz`**, `.rad`. | Cuando encadenas directo desde **OpenDroneMap/OpenSfM** o quieres salida `.spz`/`.rad` directa. |
| **`MetalSplat`** | [`github.com/tchauffi/metalsplat`](https://github.com/tchauffi/metalsplat) | **MIT** | PyTorch MPS + shaders MSL compilados al vuelo | Soporta **3DGS y 2DGS** (profundidad + normales en mundo). Mip-NeRF 360 garden (15k iters, ½ res) en **3.3 min en M3 Pro**; render 93 FPS. | Cuando quieres extraer **normales/profundidad 2DGS** en Metal para fusionar malla vía Open3D TSDF. |
| **`gsplat-mlx`** | [`github.com/RobotFlow-Labs/gsplat-mlx`](https://github.com/RobotFlow-Labs/gsplat-mlx) | **Apache-2.0** | **Apple MLX** nativo + Metal | Pipeline diferenciable 3DGS + 2DGS en MLX. *(Ojo: `mlx-splat` es solo visor, no entrena.)* | Pipelines experimentales en ecosistema MLX puro. |
| *No usar en M5:* `Nerfstudio/gsplat`, `LichtFeld Studio` (`master`), `2DGS`/`SuGaR`/`PGSR`/`MILo` upstream | Varios (CUDA-only) | `2DGS`/`SuGaR`/`PGSR`/`MILo` son además **no comerciales** (Inria/ZJU) | **Bloqueados por CUDA** en macOS (`LichtFeld` tiene port Metal aún inmaduro en rama `dev`). | N/A en local | Reemplazar por `msplat`, `Brush` o `MetalSplat` (o `COLMAP + OpenMVS` para mallas limpias). |

> **Regla física crítica — 3DGS vs. Mallas PBR para iluminación dinámica (Día / Tarde / Noche):**  
> Los 3DGS almacenan **radiancia horneada** en armónicos esféricos (color + sombras proyectadas + reflejos del cielo mezclados). Si cambias el sol de mediodía a atardecer o noche (como hace `morelia-3d` con `?hora=noche`), un splat no proyecta sombras nuevas ni recibe luz realista de faroles: se ve "auto-iluminado" o pegado.  
> **Decisión técnica:** Fotografía bajo **cielo nublado/difuso** siempre que puedas; usa **mallas PBR** para todo lo que requiera cambio de hora dinámico y reserva **3DGS** para hitos de luz fija, vegetación ultra-densa, rejas/herrería intrincada o recorridos fotográficos puros.

### 3.4 Reconstrucción Neuronal Feed-Forward (2025–2026): MVS sin CUDA en Segundos

Estos modelos predicen geometría 3D métrica y poses directamente en una sola pasada de red neuronal, resolviendo muros lisos de estuco o capturas con pocas fotos donde SIFT tradicional falla:

| Modelo | Fuente primaria | Parámetros | Licencia (**¡Atención a los pesos!**) | Compatibilidad M5 (24 GB) | Valor único en tu flujo |
| --- | --- | --- | --- | --- | --- |
| **Meta `MapAnything`** | [`github.com/facebookresearch/map-anything`](https://github.com/facebookresearch/map-anything) · [`hf.co/facebook/map-anything-apache`](https://huggingface.co/facebook/map-anything-apache) | ~394M | **Apache-2.0 (100% comercial)** usando el checkpoint `-apache` *(evitar `facebook/map-anything` que es CC-BY-NC)*. | **PyTorch MPS** (`bf16`, `memory_efficient_inference=True`, `minibatch_size=1`): escala a **~150–300+ vistas en 24 GB**. | **Medido:** 38 fotos en 32 s y 12 GB, pero la malla sale ruidosa (16.7 dB contra 18.8 de Object Capture); sirve para vista previa. `demo_inference_on_colmap_outputs.py` ejecuta **MVS neuronal directo sobre poses de COLMAP**, reemplazando al COLMAP MVS que requiere CUDA. Entrega escala métrica real y exporta GLB/COLMAP. |
| **ByteDance `Depth Anything 3` (DA3)** | [`github.com/ByteDance-Seed/Depth-Anything-3`](https://github.com/ByteDance-Seed/Depth-Anything-3) · [`arxiv.org/abs/2511.10647`](https://arxiv.org/abs/2511.10647) | 80M–1.4B | **Apache-2.0 solo en:** `DA3-SMALL` (80M), `DA3-BASE` (120M, depth+pose multivista), `DA3METRIC-LARGE` (350M), `DA3MONO-LARGE` (350M). *(Large-1.1/Giant son CC-BY-NC).* | **PyTorch MPS** (2–8 GB; omitir cabezal `gsplat` CUDA). **`DA3-Streaming`** procesa videos callejeros largos en **<12 GB de memoria** por ventanas deslizantes. | **Medido:** `DA3-BASE` usó 29 GB con 16 fotos y pidió un búfer de 30.6 GB con 38. Descartado en esta Mac. `DA3-Streaming` no se probó. |
| **Apple `Depth Pro` v1** | [`github.com/apple-aiml-research/ml-depth-pro`](https://github.com/apple-aiml-research/ml-depth-pro) · [`arxiv.org/abs/2410.02073`](https://arxiv.org/abs/2410.02073) | ViT | **Permisiva** (Apple Sample Code License en código **y** pesos v1). *(Ojo: **Depth Pro 2** sí restringe pesos a **no comercial**).* | **PyTorch MPS** nativo (~0.3 s en GPU, mapas 2.25 MP métricos + focal sin EXIF). | Extraer mapas de profundidad/relieve métricos de alta nitidez desde fotos individuales para desplazar o texturizar fachadas. |
| **Meta `VGGT`** | [`github.com/facebookresearch/vggt`](https://github.com/facebookresearch/vggt) · [`hf.co/facebook/VGGT-1B-Commercial`](https://huggingface.co/facebook/VGGT-1B-Commercial) | ~1.0B | **Comercial OK** usando `VGGT-1B-Commercial` *(sin uso militar; evitar `VGGT-1B` CC-BY-NC)*. | **PyTorch MPS** (~50–120 cuadros caben en 24 GB con el fix de retención de tensores; atención $O(N^2)$ limita lotes gigantes). | Inicialización ultra-rápida de poses y nube de puntos exportable directo a COLMAP (`demo_colmap.py --use_ba`). |
| **Depth Anything V2 Small** | [`github.com/DepthAnything/Depth-Anything-V2`](https://github.com/DepthAnything/Depth-Anything-V2) · [`hf.co/apple/coreml-depth-anything-v2-small`](https://huggingface.co/apple/coreml-depth-anything-v2-small) | 24.8M | **Apache-2.0 solo en `Small`** *(Base/Large/Giant son CC-BY-NC)*. | **Core ML oficial de Apple** (ANE/GPU, ms/cuadro, <1 GB RAM), MLX, MPS. | Filtrado ultrarrápido de profundidad en tiempo real / mapas de parallax. |
| *Trampas no comerciales:* **Apple `SHARP`** (`ml-sharp`), **Apple `Depth Pro 2`**, **`DUSt3R`/`MASt3R`**, **`MASt3R-SLAM`** | [`apple-aiml-research/ml-sharp`](https://github.com/apple-aiml-research/ml-sharp) · [`naver/mast3r`](https://github.com/naver/mast3r) | — | **Estrictamente NO comerciales** (`SHARP` y `Depth Pro 2` prohíben uso comercial en `LICENSE_MODEL`; `DUSt3R`/`MASt3R` son CC-BY-NC-SA 4.0). | `SHARP` corre en MPS (<5 s, solo 1 vista/parallax, no 360°); `MASt3R-SLAM` requiere CUDA `.cu`. | Solo útiles para experimentos personales/académicos; **no incluir en proyectos comerciales o de licencia abierta permisiva**. |

---

## 4. IA Generativa 3D, Retopología y Economía Local M5 vs. Cloud Burst

### 4.1 Estado del Arte Open-Weight (2025–2026)

| Modelo | Fuente primaria | PBR nativo | Licencia y advertencias | VRAM oficial | Realidad en M5 (24 GB) vs. Nube |
| --- | --- | --- | --- | --- | --- |
| **`TRELLIS.2` (4B, Microsoft)** | [`github.com/microsoft/TRELLIS.2`](https://github.com/microsoft/TRELLIS.2) · [`hf.co/microsoft/TRELLIS.2-4B`](https://huggingface.co/microsoft/TRELLIS.2-4B) | **Sí** (Base Color, Roughness, Metallic, Opacity; arquitectura **O-Voxel** que maneja hojas, rejas y superficies abiertas). | **MIT** (pesos/código MS). *Auditoría comercial:* sustituir `briaai/RMBG-2.0` (CC-BY-NC) por `rembg`/BiRefNet (MIT) y revisar `nvdiffrast` si se despliega en producción. | ≥24 GB CUDA (~17 s en H100 @ 1024³) | Upstream bloqueado por CUDA (`cumesh`, `o-voxel`, `nvdiffrast`). El port comunitario [`trellis-mac`](https://github.com/shivampkumar/trellis-mac) (MIT) corre `512p` en **~3.5–5 min** en 24 GB Mac (sirve para pruebas aisladas, malo en lote por calor). **En nube (`Modal`):** ~$0.02–$0.035/asset a `1024³`. |
| **`Hunyuan3D 2.1` (Tencent)** | [`github.com/Tencent-Hunyuan/Hunyuan3D-2.1`](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1) · [`hf.co/tencent/Hunyuan3D-2.1`](https://huggingface.co/tencent/Hunyuan3D-2.1) | **Sí** (3.3B Shape + 1.3B PaintPBR). *(Nota: 2.5/3.0/3.1 son solo API propietaria).* | **Tencent Community License:** comercial OK **excepto UE, Reino Unido y Corea del Sur**, tope <1M MAU. | 10 GB shape / 21 GB paint / **29 GB combinado** | **No cabe combinado en 24 GB** y exige `cupy-cuda12x` + rasterizador CUDA. Correr en RunPod L40S 48 GB si se requiere. |
| **Meta `SAM 3D Objects`** | [`github.com/facebookresearch/sam-3d-objects`](https://github.com/facebookresearch/sam-3d-objects) · [`arxiv.org/abs/2511.16624`](https://arxiv.org/abs/2511.16624) | Geometría + RGB/3DGS + layout desde fotos reales con oclusiones (sin roughness/metallic). | **SAM License** (comercial libre de regalías). | **≥32 GB CUDA** | Ports locales en 24 GB tardan 40–80 min y crashean arriba de calidad baja. **Nunca correr en local:** cuesta **$0.015–$0.02/foto** en `fal.ai`. |
| **`PartCrafter`** (NeurIPS 2025) | [`github.com/wgsxm/PartCrafter`](https://github.com/wgsxm/PartCrafter) | Genera **partes semánticas separadas** desde 1 imagen. | **MIT** (código y pesos). | ≥8 GB CUDA | Útil en cloud burst cuando quieres columnas/pedestales/techos ya separados para re-texturizar. |

### 4.2 Por Qué las Mallas IA Crudas Destruyen Ciudades (y Cómo Corregirlo a $0 en M5)

Una salida cruda de `TRELLIS.2` o `Hunyuan3D` entrega **400,000 a 2,000,000 de triángulos** desordenados y texturas PNG 4K sin comprimir. Colocar 300 edificios y 2,000 props así equivale a **>1,000 millones de triángulos** → colapso inmediato del navegador.

**Presupuesto sano para ciudad WebGL/WebGPU:**
* Monumentos héroe: **15K–50K tris** · Kits de fachada instanciados: **200–2K tris** · Mobiliario instanciado (bancas, faroles, árboles): **500–3K tris**.

**Pipeline obligatorio local ($0 en M5 MetalRT, segundos por asset):**
1. Importar el `.glb` crudo de alta resolución en **Blender 5.0 headless**.
2. Duplicar y reducir a malla baja con **Decimate (Collapse/Planar)** o **`QuadriFlow`** / **Instant Meshes** (800K → 5K–15K tris).
3. Desplegar UVs limpias (`Smart UV Project` / `xatlas`) y hacer **Bake Selected-to-Active en Cycles Metal GPU** (Normal + AO + Roughness + Base Color): se conserva el 100% del micro-relieve visual con 98% menos geometría.
4. Optimizar con **`gltf-transform optimize`** (`meshopt` + `ktx2` + `instance`).
*(Evitar `MeshAnything V2`: licencia S-Lab no comercial y tope de 1,600 caras.)*

### 4.3 Economía Real: MacBook Air M5 Local vs. Cloud Burst GPU (Tarifas Verificadas)

| Proveedor | Tarifa verificada (USD) | Costo efectivo por asset (`TRELLIS.2 1024³`) | Cuándo conviene |
| --- | --- | --- | --- |
| **M5 24 GB Local (`trellis-mac`)** | $0 (3.5–5 min @ 512p, throttling en lote) | $0 (alto costo térmico/tiempo) | Pruebas offline puntuales; **no** para lotes. |
| **Modal** ([`modal.com/pricing`](https://modal.com/pricing)) | **Plan Starter $0/mes incluye $30/mes GRATIS.** L40S 48 GB `$0.000553/s` ($1.99/h); H100 `$0.001192/s` ($4.29/h); pago por segundo, scale-to-zero. | **~$0.020–$0.035/asset** en caliente (**$30 gratis ≈ 800–1,400 assets/mes a $0 real**) | **Ganador absoluto** para 30–1,000+ assets en ráfagas automatizadas. |
| **RunPod** ([`runpod.io/pricing`](https://www.runpod.io/pricing)) | L40S 48 GB **`$1.09/h`**; RTX 4090 24 GB `$0.89/h` (Spot ~$0.34–$0.60/h). | **~$0.010–$0.015/asset** en sprint de 1 h (~100 assets por $1.09) | Sprints concentrados de 1–2 horas (cabe `Hunyuan3D-2.1` 29 GB y `TRELLIS.2` en L40S 48 GB). |
| **fal.ai** ([`fal.ai/models/fal-ai/trellis-2`](https://fal.ai/models/fal-ai/trellis-2) · [`sam-3/3d-objects`](https://fal.ai/models/fal-ai/sam-3/3d-objects)) | `sam-3/3d-objects`: **$0.015–$0.02** · `trellis` v1: **$0.02** · `trellis-2`: **$0.25 (512) / $0.30 (1024) / $0.35 (1536)** · `hunyuan-3d` v3.1: $0.225–$0.50+. | **$0.02** (SAM 3D) / **$0.30** (TRELLIS.2) | <30 assets sin configurar contenedores, o extracción masiva de props con **SAM 3D** ($2 = 100 objetos). |
| **Vast.ai** ([`vast.ai/pricing`](https://vast.ai/pricing)) | L40S ~$0.47–$1.20/h; RTX 4090 ~$0.29–$0.76/h. | ~$0.005–$0.012/asset | Lotes muy grandes con menor costo absoluto (más variabilidad de hosts). |
| **Replicate** ([`replicate.com/pricing`](https://replicate.com/pricing)) | L40S `$0.000975/s` ($3.51/h); H100 `$0.001525/s` ($5.49/h). | ~$0.03–$0.05/asset | 1.76× más caro que Modal en L40S. |
| **HF Spaces ZeroGPU** ([`huggingface.co/pricing`](https://huggingface.co/pricing)) | RTX PRO 6000 Blackwell (48–96 GB): Gratis o PRO $9/mes. | $0 interactivo | Probar demos oficiales antes de desplegar un contenedor. |

---

## 5. Materiales PBR Reales y *Delighting* a $0 Localmente en M5

En una ciudad entera, **los materiales PBR reales (Albedo sin sombras + Normal + Roughness + AO) aportan más fotorrealismo por megabyte que triplicar polígonos**: un solo set de cantera rosa de Morelia, aplanado colonial desgastado, adoquín o teja cubre cientos de manzanas.

**Stack 100% comercial y local en M5 ($0):**
1. **Consultar primero librerías CC0 con API gratuita sin llave:**
   * **Poly Haven** ([`polyhaven.com`](https://polyhaven.com/), API: `https://api.polyhaven.com/types` · CC0).
   * **ambientCG** ([`ambientcg.com`](https://ambientcg.com/), API: `https://ambientcg.com/api/v2/full_json` · CC0, sets 1K–8K).
2. **Materiales procedurales sin repetición — `Material Maker`** ([`github.com/RodZill4/material-maker`](https://github.com/RodZill4/material-maker) · **MIT**, binario nativo `arm64` en macOS): Genera mapas PBR infinitamente *tileables* (cantera, ladrillo, estuco, adoquín, concreto) exportables por CLI, cero sombras horneadas y cero alucinaciones de IA.
3. **Convertir fotos propias en mapas PBR limpios (*delighting* + normales) en M5 MPS:**
   * **`Marigold IID v1.1`** (ETH Zürich, [`github.com/prs-eth/Marigold`](https://github.com/prs-eth/Marigold) · Apache-2.0 / OpenRAIL++-M comercial): [`marigold-iid-appearance-v1-1`](https://huggingface.co/prs-eth/marigold-iid-appearance-v1-1) descompone una foto en **Albedo sin luz + Roughness + Metallic** (~4–6 GB en `diffusers` `device="mps"`). Medido: su albedo mejora la foto (+1.6 dB al devolverle el detalle), pero su rugosidad es peor que un valor fijo de 0.85.
   * **`Lotus`** ([`github.com/EnVision-Research/Lotus`](https://github.com/EnVision-Research/Lotus) · **Apache-2.0**): Difusión en **1 solo paso** (~1–3 s/imagen en M5 MPS) para mapas **Normal** y **Depth** ([`lotus-normal-g-v1-0`](https://huggingface.co/jingheya/lotus-normal-g-v1-0)).
   * **`StableDelight`** ([`github.com/Stable-X/StableDelight`](https://github.com/Stable-X/StableDelight) · **Apache-2.0**): Difusión en **1 paso** para eliminar reflejos especulares duros de piedra brillante, asfalto húmedo o vidrio antes de generar PBR. Medido: exige una versión vieja de `diffusers` y solo terminó 1 de 4 materiales, con peor color que la foto original. Descartado.
* *Evitar por licencia no comercial:* **Ubisoft CHORD** (solo investigación) y **Adobe RGB↔X** (no comercial).

---

## 6. Entrega Web Masiva y Fotorrealista (Aprovechando Three.js `0.188.0` en `morelia-3d`)

`morelia-3d` ya usa **`three: ^0.188.0`** ([r188](https://github.com/mrdoob/three.js/releases/tag/r188)), lo que desbloquea capacidades de 2026 sin cambiar de motor:

### 6.1 Upgrade de Renderizado en Three.js `0.188.0`
* **Medido:** `GTAONode` y `GaussianSplat` de r188 solo funcionan con `WebGPURenderer`; el visor usa `WebGLRenderer` y tiene 15 parches `onBeforeCompile` en 8 archivos, que `WebGPURenderer` no admite y habría que reescribir en TSL.
* **`WebGPURenderer` (producción desde r186)** + **TSL (`three/tsl`)**: Fallback transparente a `WebGLBackend` (WebGL 2) en navegadores sin WebGPU; un solo grafo de shader en JS/TS reemplaza los parches frágiles de `onBeforeCompile` en `textura.ts`.
* **`BatchedMesh`:** Empaqueta miles de edificios con geometrías *distintas* que comparten material/atlas en **1 sola draw call** (`WEBGL_multi_draw` / indirect draw en WebGPU) con frustum culling por edificio y cambio de LOD por distancia (ver ejemplo oficial `webgl_batch_lod_bvh.html`).
* **`LOD.transition` (nuevo en r188):** Transición suave con *dithering* entre niveles de detalle sin saltos bruscos ("popping"), preservando el nivel de LOD en las pasadas de sombra.
* **Iluminación y profundidad fotorrealista barata:**
  * **`PMREMGenerator` (renovado en r187–r188)** para IBL (iluminación ambiental real del cielo sobre vidrio, metal y piedra, en lugar de solo `HemisphereLight`).
  * **`RenderPipeline` + `GTAONode`** (oclusión ambiental en esquinas, arcos, patios y cornisas — el mayor salto instantáneo de realismo arquitectónico en tiempo real) + sombras de contacto / lightmaps horneados.
  * **Interior Mapping (TSL / GLSL):** Con un solo quad plano por ventana (**0 triángulos extra**), un raycast en espacio tangente proyecta habitaciones 3D con profundidad real, techo, paredes y luces nocturnas aleatorias desde un atlas KTX2 ([van Dongen, 2008](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf)) — evolución directa del atlas Canvas 2D actual de `web/src/materiales.ts`.

### 6.2 Compresión, 3D Tiles 1.1 y Streaming de 3DGS en Web

| Estándar / Formato | Fuente primaria | Reducción de tamaño / VRAM | Rol óptimo en `morelia-3d` |
| --- | --- | --- | --- |
| **OGC 3D Tiles 1.1** + **`3DTilesRendererJS`** (`NASA-AMMOS`) | [`OGC 22-025r4`](https://docs.ogc.org/cs/22-025r4/22-025r4.html) · [`3DTilesRendererJS`](https://github.com/NASA-AMMOS/3DTilesRendererJS) (Apache-2.0) | Quadtree implícito estático (`content/{z}/{x}/{y}.glb` + `.subtree` binario) + `BatchedTilesPlugin`. | Escalar los 383 bloques actuales con LOD jerárquico real en hosting estático sin servidor backend. |
| **`KHR_mesh_quantization` + `EXT_meshopt_compression`** | [`meshoptimizer`](https://github.com/zeux/meshoptimizer) (MIT) | ~40–60% menos VRAM en vértices + alta compresión; decodificador WASM de **~30 KB a ~1 GB/s**. | **Preferido sobre Draco para tiles en streaming** (evita micro-tirones al cargar bloques); soporta `EXT_mesh_gpu_instancing`. *(Reservar Draco para mallas héroe densas aisladas.)* |
| **KTX2 / Basis Universal (`ETC1S` y `UASTC`)** | [`KTX-Software`](https://github.com/KhronosGroup/KTX-Software) (`toktx`) · [`glTF-Transform`](https://gltf-transform.dev/cli) | **`ETC1S`:** **-87.5% VRAM** (~2.8 MB vs 22.3 MB para 2048²+mips). **`UASTC`:** **-75% VRAM** (~5.6 MB vs 22.3 MB). | **`ETC1S`** para albedo, emisivo y AO; **`UASTC`** obligatorio para mapas **normales**, ORM y texturas de monumentos héroe. |
| **Niantic `SPZ` v4** + **`KHR_gaussian_splatting`** | [`nianticlabs/spz`](https://github.com/nianticlabs/spz) (MIT) · [`Khronos KHR_gaussian_splatting`](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_gaussian_splatting/README.md) (ratificada sept 2026) | **~90% más pequeño (~10×)** que `.ply`; ZSTD paralelo; eje RUB nativo de Three.js. | **Soportado nativamente en tu `three@0.188.0`** vía `SPZLoader` + `GaussianSplat` + `GLTFGaussianSplatLoaderExtension`, pero **solo con `WebGPURenderer`** (medido); con el `WebGLRenderer` actual hace falta SparkJS. |
| **PlayCanvas `SOG` / Streamed SOG + `SuperSplat`** | [`playcanvas/splat-transform`](https://github.com/playcanvas/splat-transform) · [`supersplat`](https://github.com/playcanvas/supersplat) (MIT) | **~95% más pequeño (~15–20×)** empaquetando atributos en imágenes **WebP lossless** en orden Morton. | Usar **SuperSplat** en navegador para limpiar/recortar artefactos flotantes de tus escaneos antes de exportar `.spz`/`.sog`/`.ply`. |
| **SparkJS 2.0 (`@sparkjsdev/spark`)** / **Radix** | [`github.com/sparkjsdev/spark`](https://github.com/sparkjsdev/spark) · [`sparkjsdev/radix`](https://github.com/sparkjsdev/radix) (MIT) | Streaming progresivo por rango de bytes (`.rad`) con árbol LOD; presupuesto fijo 500K–2.5M splats/cuadro en **WebGL 2** (y WebGPU en Radix). | Mejor opción si mezclas **múltiples escaneos 3DGS masivos** con profundidad unificada junto a tus mallas Three.js. |

---

## 7. Datos Abiertos Legales para México / Morelia (Cero Riesgo Legal)

`morelia-3d` es MIT y descarta correctamente Google Maps/Street View. La regla clave para escalar sin enredos legales es **mantener el código bajo MIT y separar los activos/datos de terceros en un `DATA_LICENSES.md`**:

| Fuente | Datos clave para fotorrealismo | Licencia exacta y compatibilidad con MIT |
| --- | --- | --- |
| **INEGI** ([`Términos de Libre Uso`](https://www.inegi.org.mx/inegi/terminos.html) · [`MDE 5m`](https://www.inegi.org.mx/app/geo2/elevacionesmex/) · [`Mapas`](https://www.inegi.org.mx/app/mapas/)) | **MDE LiDAR 5 m** (**MDT** terreno + **MDS** superficie → `nDSM = MDS − MDT` da alturas reales medidas para edificios sin dato en OSM) + **Ortofotos digitales** (color real de azoteas y suelo). | **Permisiva sin ShareAlike** (permite adaptación y uso comercial citando `Fuente: INEGI, [producto], [año]` e indicando modificaciones). **100% compatible con MIT.** |
| **Overture Maps Buildings v2.0** ([`Building Schema`](https://docs.overturemaps.org/schema/reference/buildings/building/) · [`BuildingPart`](https://docs.overturemaps.org/schema/reference/buildings/building_part/)) | Además de huellas: `building_part` (volúmenes apilados/portales/torres), `facade_color`, `facade_material`, `roof_shape`, `roof_material`, `roof_color`, `roof_height`, `roof_direction`. | **ODbL** ([`attribution`](https://docs.overturemaps.org/attribution/)). Los tiles 3D renderizados son *Produced Work* (requieren atribución `© OpenStreetMap contributors, Overture Maps Foundation`); no redistribuir la base modificada como MIT. |
| **Mapillary API v4** ([`Terms`](https://www.mapillary.com/terms?locale=en_US) · [`API Docs`](https://www.mapillary.com/developer/api-documentation?locale=en_US)) | Fotos callejeras con `computed_geometry`, `computed_rotation` (poses OpenSfM), `sfm_cluster` y `mesh`. | **CC BY-SA 4.0.** *Trampa:* Recortar/rectificar fotos de Mapillary para redistribuirlas como atlas de texturas crea obra derivada **CC BY-SA 4.0** (no se puede etiquetar MIT; sí se puede aislar con atribución CC BY-SA 4.0 o limitarse a medir parámetros factuales como paleta de colores/niveles). |
| **Panoramax** ([`docs.panoramax.fr`](https://docs.panoramax.fr/)) / **KartaView** | Alternativas abiertas (STAC API en Panoramax). | Etalab 2.0 (permisiva) o CC BY-SA 4.0 según instancia; cobertura en Morelia aún muy baja frente a Mapillary. |
| **Captura propia (Smartphone + Dron ≤ 250 g)** | Fotos de fachadas típicas de Morelia (100% libres de ShareAlike) + monumentos héroe. En México, la [`NOM-107-SCT3-2019`](https://dof.gob.mx/nota_detalle.php?codigo=5578808&fecha=14/11/2019) exime de registro AFAC a **micro RPAS ≤ 250 g** para vuelo recreativo/no comercial diurno en VLOS fuera de zonas restringidas/aeropuerto (MLM); uso comercial o filmación comercial de monumentos históricos requiere permisos AFAC/INAH. | **100% propia (MIT-clean).** Es la forma más limpia y barata de construir un atlas PBR fotográfico de Morelia (20–30 fotos rectificadas con OpenCV bastan para vestir el 80% de la ciudad). |

---

## 8. Protocolo Agéntico de Mínimo Consumo de Tokens (4 Compuertas)

Un loop agéntico ingenuo (generar mallas/TS gigante + acumular 6 capturas PNG base64 en el historial) supera fácilmente **>1 millón de tokens de entrada (> $1 USD por un solo edificio)**. Con este patrón el costo cae a **~$0.01–$0.03 por kit reutilizable**:

1. **Compuerta 0 — Kits Paramétricos, No Geometría Cruda:** El agente escribe scripts cortos de **`Bob` (`.pipe`)**, **Blender Python/Geometry Nodes** o **`build123d`** (50–200 líneas) + manifiestos JSON de colocación, referenciando materiales CC0/Material Maker/OpenCV.
2. **Compuerta 1 — Validación Determinista (0 tokens de visión):** Antes de renderizar un solo píxel, `bob` (salida JSON `WT=ok`, `gap`, `bbox`) o `trimesh` + `gltf-transform inspect` validan escala en metros, contacto con piso `z=0`, conteo de triángulos, UVs y tamaño en KB. Todo fallo geométrico se corrige en texto puro.
3. **Compuerta 2 — Una Sola Hoja de Contacto 4-Vistas (Local en M5 a $0):** Un comando headless (`blender --background`, `bob --fast` o el `capturas.mjs` de Playwright que ya existe en `morelia-3d`) compone **4 ángulos (Frente, 3/4, Perfil, Planta/Wireframe) en UN solo JPEG de 1024×1024** (~1K tokens en vez de 4 imágenes sin recortar).
4. **Compuerta 3 — Crítico VLM sin Estado (máx. 2–3 iteraciones):** Se envía únicamente la última hoja de contacto y la especificación a un subagente evaluador sin historial acumulado, que devuelve una lista corta de correcciones puntuales. Una vez aprobado el kit, el instanciado lo multiplica por cientos de manzanas a costo marginal cero.

---

## 9. Trampas de Licencia a Evitar (Auditoría Rápida)

| Herramienta / Modelo | Qué evitar | Alternativa limpia y comercializable |
| --- | --- | --- |
| **Apple SHARP / Depth Pro 2** | Pesos bajo *Apple ML Research License* (**no comercial**) | **Apple Object Capture** / **`Depth Pro v1`** / **`DA3-BASE`** |
| **Meta `VGGT-1B` / `MapAnything` base** | Checkpoints por defecto son **CC-BY-NC-4.0** | **`VGGT-1B-Commercial`** y **`facebook/map-anything-apache`** (Apache-2.0) |
| **`Depth Anything V2` (B/L/G) y `DA3` (L/G/Nested)** | Pesos **CC-BY-NC-4.0** | **`DA2-Small`**, **`DA3-SMALL`**, **`DA3-BASE`**, **`DA3METRIC-LARGE`** (Apache-2.0) |
| **`DUSt3R` / `MASt3R` / `MASt3R-SLAM`** | **CC-BY-NC-SA 4.0** (+ CUDA en SLAM) | **`MapAnything-Apache`** + **`COLMAP 4.2 global_mapper`** |
| **`2DGS` / `SuGaR` / `PGSR` / `MILo` upstream** | Licencias **no comerciales** (Inria/ZJU) + CUDA | **`MetalSplat`** (MIT) / **`gsplat-mlx`** / **`Brush`** / **`msplat`** (Apache-2.0) |
| **Ubisoft `CHORD` / Adobe `RGB↔X` / `MeshAnything V2`** | Estrictamente **no comerciales** | **`Material Maker`** (MIT) + **`Marigold IID`** + **`Lotus`** + **`StableDelight`** + Blender Bake |
| **`TRELLIS.2` dependencias default** | `briaai/RMBG-2.0` (CC-BY-NC) y `nvdiffrast` (NVIDIA NC) | Cambiar segmentador a `rembg`/BiRefNet (MIT) y hornear en Blender local |
| **`Hunyuan3D 2.0 / 2.1`** | Prohibido en UE, Reino Unido y Corea del Sur; <1M MAU | **`TRELLIS.2`** (MIT) o **Meta `SAM 3D Objects`** (SAM License) |
| **Texturas recortadas de Mapillary** | **CC BY-SA 4.0** (incompatible con re-etiquetar MIT) | Fotos propias rectificadas con **OpenCV** (MIT-clean) o aislamiento dual-license |

---

## 10. Hoja de Ruta Recomendada para `morelia-3d` (Mayor Impacto Visual por Menor Costo)

1. **Fase 1 — Salto inmediato de fotorrealismo en toda la ciudad ($0, 100% local en M5):**
   * Reemplazar el atlas Canvas 2D de [`web/src/materiales.ts`](../web/src/materiales.ts) por **2–3 atlas PBR KTX2 reales** (20–30 fotos propias de fachadas de Morelia rectificadas con **OpenCV** + *delighting* con **`Marigold IID`** + normales con **`Lotus`** + cantera/teja procedural en **`Material Maker`**), empaquetados con `toktx` (`ETC1S` albedo, `UASTC` normal/ORM).
   * Añadir **Interior Mapping** en shader para ventanas, **IBL (`PMREMGenerator`)** y **`GTAONode`** migrando gradualmente a `WebGPURenderer` + TSL en tu Three.js `0.188.0`.
   * Explotar `MDS − MDT` de INEGI 5m y campos `facade_color`/`roof_shape`/`building_part` de Overture Maps v2.0.
2. **Fase 2 — Industrializar edificios conocidos y mobiliario con agentes ($0):**
   * Usar **Blender** sin ventana como base y **`gltfpack`** para comprimir (ya instalados; ver [setup-mac-m5.md](setup-mac-m5.md)). **`Bob`** queda como alternativa ligera.
   * En lugar de seguir creciendo los archivos `.ts` de `web/src/conocidos/`, generar kits modulares (portales, balcones, quioscos, bancas, faroles, cúpulas, árboles `Infinigen`) en `.pipe` / Blender Geometry Nodes → exportar `.glb` instanciado (`meshopt` + `ktx2`) validado con el loop de 4 compuertas + tu `capturas.mjs`.
3. **Fase 3 — Monumentos Héroe Fotorrealistas (Catedral, Acueducto, Clavijero, Tarascas, Santuario):**
   * Capturar caminatas en video 4K bajo cielo nublado → extraer keyframes con **OpenCV** → reconstruir mallas PBR re-iluminables con **Apple Object Capture** (`.custom` OBJ+PBR) o **COLMAP → `OpenMVS`** → decimar y hornear a 20K–50K tris + KTX2 UASTC en Blender MetalRT (listos también para el estándar GLB de México 3D).
   * Opcionalmente añadir 3DGS (`.spz` nativo en r188 o `.rad` con SparkJS 2.0) entrenado en 3–5 min con **`msplat`/`Brush`** para vistas detalladas de portadas barrocas y esculturas.
4. **Fase 4 — Ráfagas IA 3D selectivas y Streaming 3D Tiles 1.1:**
   * Usar los **$30/mes gratis de Modal** (`TRELLIS.2`) o **`fal.ai` SAM 3D ($0.02)** exclusivamente para estatuas, fuentes y ornamentos difíciles de fotografiar en 360°, siempre pasados por Blender Decimate+Bake + `gltfpack`.
   * Migrar los 383 bloques estáticos a **OGC 3D Tiles 1.1** (quadtree implícito) con `3DTilesRendererJS` + `BatchedTilesPlugin` si el peso de activos PBR/héroe supera el presupuesto actual de descarga.
