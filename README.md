<img src="assets/icon.svg" width="64" height="64" alt="">

# Morelia 3D

Visor 3D abierto de toda la ciudad de Morelia, Michoacán (22 × 17 km), hecho para sumarse a [México 3D](https://coystan.github.io/mexico-3d/). Usa Three.js y archivos estáticos. Requiere WebGL 2.

[![Catedral de Morelia al atardecer](registro/centro-tarde.webp)](registro/centro-tarde.webp)

[Plaza de Armas](registro/centro-plaza.webp) · [Turotel y Más Vida](registro/turotel-mas-vida.webp) · [García de León](registro/garcia-de-leon.webp) · [Portada de la Catedral](registro/portada-catedral.webp) · [Vista 2D](registro/plano-2d.webp) · [Recorridos](registro/recorrido.webp) · [Calzada de San Diego](registro/calzada-san-diego.webp) · [Ventura Puente](registro/ventura-puente.webp) · [Enrique Ramírez](registro/enrique-ramirez.webp) · [Camelinas](registro/camelinas.webp) · [Las Américas](registro/americas.webp) · [Altozano](registro/altozano.webp) · [Una colonia](registro/colonia.webp) · [Libramiento](registro/libramiento.webp) · [Salida a Charo de noche](registro/libramiento-noche.webp) · [La Harinera](registro/harinera.webp) · [Museo Alfredo Zalce](registro/macaz.webp) · [Plaza de Toros](registro/plaza-toros.webp) · [Estadio Venustiano Carranza](registro/carranza.webp) · [La Inmaculada](registro/inmaculada.webp) · [Mater Dolorosa](registro/mater-dolorosa.webp) · [Mercado de Dulces](registro/mercado-dulces.webp) · [Domo Bicentenario](registro/domo-bicentenario.webp) · [Belco Tower](registro/belco-tower.webp) · [Estadio Morelos](registro/estadio-morelos.webp)

## Desarrollo

```sh
cd web
npm ci
npm run dev     # visor local
npm run build   # sitio en web/dist
```

Para tomar capturas del sitio compilado (requiere Chrome), deja corriendo `npm run preview` y ejecuta:

```sh
node herramientas/capturas.mjs http://localhost:4173/ /tmp 1280x800 'inicio=' 'noche=?hora=noche#catedral'
```

La dirección acepta `?hora=17:30` (o `dia`, `tarde` y `noche`), `?2d` para abrir en plano, `?limpio` para ocultar la interfaz, `#recorrido-centro` (o el `id` de otra ruta) y `#catedral` (o el `id` de otro lugar en `web/src/lugares.ts`).

`node herramientas/comprobar.mjs URL` revisa en tamaño de celular los controles (norte, 2D, hora y recorridos), la carga, el tráfico y los peatones, el dibujo en reposo, el buscador, la carga por bloques, los autos de banqueta, los pasos a desnivel y la continuidad de los carriles de Ventura Puente en el límite del centro. Corre cuatro partes a la vez (`inicio`, `avenidas`, `buscador` y `controles`); para repetir una sola, agrega su nombre al final.

`node herramientas/revisar-autos.mjs` recorre todos los autos estacionados de la ciudad y avisa si alguno queda sobre una casa, un área verde, un camellón u otro auto. También cuenta los tramos de carril que rozan una casa. Con `--lista` da las coordenadas y con `--corrige` quita los que vienen en los datos.

## Cómo funciona

La ciudad se divide en 383 bloques de 1 km. Los cercanos al punto que miras se descargan y un worker levanta sus fachadas, calles y árboles. El resto se dibuja con cajas instanciadas (`lejos.bin`) sobre la imagen satelital.

`calles.ts` arma en el worker un mapa por bloque con la distancia a la orilla de cada calle, la luz de los postes y el tipo de terreno. Con él, el material del suelo dibuja arroyo, guarnición, banqueta, patios, baldíos y explanadas con orillas nítidas a cualquier distancia. También coloca postes, cables, autos junto a la banqueta, topes, árboles y matorral, sin invadir el centro ni las avenidas, que tienen su propia capa.

El centro histórico (unos 3 × 1.5 km) lleva una capa propia, `centro.json` y `centro.bin`: arroyos, banquetas, cruces, plazas, mobiliario y la red por la que se mueven autos y peatones. `trafico.ts` simula semáforos, alcances, vueltas y cruces peatonales; `centro.ts` lo dibuja con instancias. Solo se anima cuando se mira de cerca. El botón Movimiento lo detiene, y empieza detenido si el sistema pide menos movimiento.

Los templos y palacios llevan relieve labrado: `talla.ts` dibuja al cargar nueve motivos (follaje, frisos, tableros, estrías, escenas, escudos, puertas de madera) como mapas de altura, y el material de cantera los convierte en sombra y desgaste. `portadas.ts` compone las portadas. `pipeline/centro.py` recorta los edificios genéricos que invadían los templos con los polígonos `recortes` de `monumentos.json`.

`camara.ts` lleva la cámara. En 2D cierra el ángulo de 42° a 7° mientras se aleja, así la ciudad queda como plano y conserva todo el detalle. `cielo.ts` calcula el sol de Morelia para cada hora y mezcla la luz según su altura. Usa siempre el 21 de junio, cuando el sol también alumbra las fachadas que miran al norte. `recorridos.ts` guía la cámara por las rutas que `pipeline/recorridos.py` traza sobre las calles de OSM; las de auto respetan los sentidos.

La Calzada de San Diego se arma aparte: `pipeline/paseo.py` traza sobre su eje el andador, las doce bancas corridas, el empedrado, los árboles y las luces, y `paseo.ts` labra las bancas pieza por pieza siguiendo el relieve.

El bulevar García de León, Enrique Ramírez, Ventura Puente, el Periférico (Libramiento) y sus enlaces usan `avenidas.json` y una malla por bloque en `vias/`. El tramo norte de Ventura Puente pertenece al centro. Las dos capas comparten el punto de unión y la sección de la calzada, aunque cada una simula su propio tráfico. `pipeline/avenidas.py` calcula camellones, puentes, rampas y pasos a desnivel. `avenidas.ts` carga las mallas al acercarse y mueve el tráfico a la altura de la vía.

Los materiales son PBR: color, rugosidad y relieve de asfalto, concreto, tierra, pasto, cantera y aplanados salen de texturas de Poly Haven, juntas en dos arreglos KTX2 (`web/public/pbr`, con una versión chica para celular) que prepara `pipeline/materiales/preparar.py`. `web/src/textura.ts` las repite en metros, las lee dos veces con distinto giro para que no se note la repetición y les suma un grano a cuatro escalas. `entorno.ts` toma la luz ambiente y los reflejos del mismo cielo que se ve a cada hora.

Los vehículos, el poste y el monumento a Los Constructores se modelan en Blender con los scripts de `pipeline/modelos` y se guardan en `web/public/modelos`. Cada uno trae una versión completa para verlo de cerca y una ligera; el poste solo tiene una. Los scripts esperan Blender y gltfpack en `~/herramientas-3d` ([cómo se instala](docs/setup-mac-m5.md)); el cuerpo base de las esculturas es [Human Base Meshes](https://www.blender.org/download/demo-files/), de Blender Studio, CC0.

OSM traza cada sentido de una avenida con ancho fijo. Donde el camellón lleva obra propia, `ISLAS` en `datos.ts` le abre lugar al arroyo. Para distinguir los frentes comerciales, `pipeline/construir.py` detecta los muros que miran hacia una avenida sin otro edificio de por medio. El visor añade aparadores, marcos y rótulos genéricos en planta baja.

Fuera del centro, `pipeline/plazas.py` convierte las alturas satelitales en los volúmenes de los centros comerciales (`sitios.json`) y distribuye 25 111 cajones en 222 estacionamientos de OSM, sin cajones encimados y dejando libres las calzadas y banquetas modeladas (`cajones.bin`). `modernos.ts` les pone fachadas y `autos.ts` dibuja los autos alrededor del punto que miras.

Los edificios reconocibles fuera de `monumentos.ts` y `modernos.ts` viven en `web/src/conocidos/`. Cada `zona-*.ts` exporta una lista `OBRAS` y `taller.ts` da las piezas comunes: muros, portales, retículas de ventanas, bóvedas, torres y árboles. Se arman de uno en uno, primero el más cercano; el detalle fino se agrega al acercarse. El archivo del mismo nombre en `pipeline/conocidos/` dice qué huellas genéricas se quitan o recortan para dejarles lugar.

`lugares.ts` reúne los lugares destacados por tipo. El panel Lugares filtra por tipo y el buscador los pone primero. Las etiquetas de hoteles, restaurantes y agencias salen de cerca, o al elegir su tipo en el panel.

`nombres.ts` escribe el nombre de las avenidas a lo largo de la calle cuando la cámara está a menos de unos 500 m, y el de las calles que conectan colonias a menos de 300. Pregunta a la tarjeta gráfica si la calle quedó a la vista, para no escribir sobre un edificio que la tapa. `pipeline/nombres.py` elige los puntos con los nombres de OSM.

El relieve sale de los datos LiDAR de INEGI (`pipeline/lidar.py`), que ya vienen sin casas ni árboles. Las celdas miden 50 m: en las calles empinadas junto al Punhuato, la pendiente dibujada es, en la mediana, el 91 % de la medida a 5 m.

`pipeline/faltantes.py` busca construcciones que se ven en las alturas satelitales pero no tienen huella. `pipeline/zonas.py` reparte los colores de muros y azoteas según la colonia.

## Datos

`web/public/data` ya incluye los datos procesados (41 MB). Para rehacerlos, con [uv](https://docs.astral.sh/uv/):

```sh
sh pipeline/descargar.sh
uv run --with shapely --with numpy --with scipy --with rasterio --with pillow python pipeline/construir.py
uv run --with 'shapely>=2.1' --with numpy python pipeline/centro.py   # después de construir.py
uv run --with 'shapely>=2.1' --with numpy python pipeline/avenidas.py   # después de centro.py
uv run --with 'shapely>=2.1' --with numpy --with scipy --with rasterio python pipeline/plazas.py   # después de avenidas.py
uv run --with 'shapely>=2.1' --with numpy python pipeline/calles.py   # después de plazas.py
(cd web && node herramientas/revisar-autos.mjs --corrige)   # después de calles.py
uv run --with 'shapely>=2.1' --with numpy python pipeline/recorridos.py   # solo necesita los datos crudos
uv run --with 'shapely>=2.1' --with numpy python pipeline/nombres.py      # después de avenidas.py
```

| Capa | Fuente | Licencia |
| --- | --- | --- |
| Huellas | Overture Maps 2026-12-16.0: OpenStreetMap, Microsoft y Google | ODbL 1.0 |
| Alturas | [Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/), Google, 2023 | CC BY 4.0 |
| Calles, parques, agua, cúpulas y nombres | OpenStreetMap | ODbL 1.0 |
| Hoteles, restaurantes y agencias | OpenStreetMap, [DENUE de INEGI](https://www.inegi.org.mx/app/mapa/denue/) (nov-2026) y los sitios oficiales de cada negocio | ODbL 1.0 y términos de libre uso de INEGI |
| Suelo y vegetación | Copernicus Sentinel-2, 16-nov-2025 y 26-mar-2026 | Términos de Copernicus |
| Relieve de la ciudad | [INEGI, modelo digital de elevación tipo terreno de 5 m](https://www.inegi.org.mx/app/geo2/elevacionesmex/), cartas de 2018 y 2011 | [Términos de libre uso de INEGI](https://www.inegi.org.mx/inegi/terminos.html) |
| Cerros del horizonte | Copernicus DEM GLO-30 | Términos de Copernicus DEM |
| Texturas de materiales | [Poly Haven](https://polyhaven.com): asphalt_02, concrete_floor_worn_001, dry_ground_rocks, leafy_grass, sandstone_cracks, white_plaster_02, grey_plaster_02 y withered_grass | CC0 1.0 |
| Medidas de la Catedral | [Manuel González Galván, Anales del IIE, UNAM](https://www.analesiie.unam.mx/index.php/analesiie/article/download/1402/1389/1407) | Cita |

No se usan Google Maps, Street View ni sus fotos: sus términos no permiten derivar modelos o mapas.

## Qué es medido y qué es estimado

- De los 396 650 edificios genéricos, 812 traen altura o niveles en OSM, 377 059 usan la estimación satelital y 18 779 una altura supuesta por zona y tamaño. Contra 773 edificios de OSM, la diferencia mediana de la estimación satelital es de 1.6 m.
- 54 919 de esos edificios no tienen huella en los datos abiertos: se ven en las alturas satelitales y se agregaron para llenar los huecos. Su contorno exterior es medido, en celdas de 2 m. La división en lotes es supuesta, igual que la de las manzanas que los datos traen como un solo bloque.
- La proporción de colores de muros y azoteas por zona se calculó a ojo sobre unas 275 fotos publicadas. El color de cada casa es al azar.
- Los modelos de `web/src/conocidos/` se interpretaron mirando fotos publicadas en prensa, tesis y sitios de sus dueños, que no se copian ni se incluyen aquí. No llevan logotipos. Casi siempre hay foto de un solo lado: los costados, las partes traseras y muchos interiores son supuestos y sobrios.
- No se encontró foto exterior de Edificio Géminis, Torres Diamante ni el anexo oriente del IMSS HGZ 83: solo su volumen y altura vienen de los datos. La Central de Abastos es un modelo de tipo. No está comprobado que la foto usada para la torre de ladrillo de Carlos Chávez sea de esa torre, ni que la huella elegida en Tres Marías sea la capilla abierta de las fotos. El tamaño y la orientación de Torre Palmas se dedujeron de una foto.
- Los 15 modelos de `zona-instituciones.ts` (Plaza de Toros, ENES, hospitales, Tecmilenio, UNLA, Papelera y otros) tomaron posiciones, contornos y patios de la imagen aérea World Imagery de Esri, leída con una cuadrícula métrica. La imagen no se incluye. Hay que revisar sus términos antes de publicar esos modelos con licencia abierta, o rehacer su planta con los datos abiertos.
- Los hoteles, restaurantes y agencias de `lugares.ts` se comprobaron con al menos una fuente en diciembre de 2026 y pueden cerrar o cambiar de marca. Quince edificios se modelaron para esta lista (`zona-corredor.ts` y `zona-hospedaje.ts`) y algunos hoteles ya tenían modelo en otra zona; los demás son la etiqueta sobre el edificio genérico. La posición de Chirey, Mercedes-Benz, Suzuki, Hyundai, GMC y MG es menos segura.
- En esos quince modelos, el volumen y la altura vienen de los datos abiertos y el frente, de fotos publicadas. No hay foto exterior de la agencia Nissan de Acueducto y solo una parcial de Kia y Toyota: su fachada es supuesta. También es estimado dónde se dividen Turotel, Sol de Michoacán y Nissan, que los datos traen como un solo contorno.
- Los colores, las ventanas y el alumbrado son una representación.
- En las colonias, el trazo de las calles viene de OSM. El ancho depende del tipo de vía y la banqueta mide 1.75 m en todas. Los postes, los cables, los autos, los topes, los árboles de banqueta, el matorral, los calentadores solares, los tanques de gas y los equipos de aire son ambientación. Las nubes también.
- Más allá de los 22 × 17 km, el terreno repite en espejo la imagen satelital y se mezcla con un color de monte: solo sirve de horizonte.
- En el centro, el trazo y el sentido de las calles, los cruces, los semáforos, las fuentes, las estatuas, los portales y 43 bancas vienen de OSM. El ancho del arroyo se ajusta al espacio entre fachadas.
- Los Constructores muestra las dos figuras que quedaron, el tameme y el cantero. El conjunto de 1995 tenía cuatro; en febrero de 2022 derribaron a fray Antonio de San Miguel y al alarife. No hay foto reciente que confirme si quedan restos de esas dos sobre la base, así que se deja vacía. Las medidas, las caras y las poses se estimaron mirando fotos publicadas. El ancho del camellón también es una estimación. `SIN= bash pipeline/modelos/constructores/construye.sh` hace la versión con las cuatro.
- El tráfico, la gente, los autos estacionados, los vendedores, los faroles, el resto de las bancas, los letreros, los toldos y los tinacos son ambientación. No representan datos en vivo ni negocios reales.
- Los 3 000 árboles y arbustos del cerro del Punhuato se reparten donde Sentinel-2 muestra algo de verde. Su posición es ilustrativa.
- 890 árboles están mapeados en OSM. Los demás se reparten en parques y donde Sentinel-2 muestra vegetación verde en marzo.
- La Catedral usa 66.80 m en las torres, 40 m en la cúpula (ambas con cruz) y 77.10 m de largo. Los niveles intermedios vienen de OSM. Las molduras, los nichos, las rejas y los relojes son interpretaciones de la [fachada](https://commons.wikimedia.org/wiki/File:Catedral_de_more.jpg) y el [pórtico](https://commons.wikimedia.org/wiki/File:P%C3%B3rticoMorelia2.jpg).
- El acueducto reparte 253 arcos sobre el eje de OSM y llega a 9.24 m, cifra de fuentes secundarias. Los arcos se acomodan para que las calles pasen por el claro. La forma de pilares y arcos sigue fotos libres; la altura menor al inicio es una estimación.
- Palacio de Gobierno, San Nicolás, Clavijero, la Compañía y el Conservatorio siguen su huella y sus patios de los datos abiertos. El número de vanos, los arcos, las torres y los remates se interpretaron de fotos libres de Wikimedia Commons. Los siete arcos por lado del patio de Clavijero están [documentados](https://www.ciudadespatrimonio.mx/palace-of-clavijero-old-college-of-san-francisco-javier/?lang=en). Las alturas se estimaron por proporción en esas fotos y superan hasta en 3 m a las de OSM. Los costados y los patios menores son una aproximación.
- Las portadas de la Catedral, San José, San Francisco, San Agustín, Las Monjas, Las Rosas y el Santuario siguen la composición que se ve en fotos publicadas. Los relieves, los santos y el follaje son dibujos propios y simplificados, no copias ni escaneos.
- San José, San Francisco, San Agustín y Las Monjas usan alturas de OSM. Las Rosas es una aproximación. El estadio Venustiano Carranza se acomodó sobre fotos publicadas.
- Las Tarascas, el Santuario de Guadalupe con su convento, Morelos a caballo, Los Constructores, el Palacio del Arte, El Domo y el exterior del Estadio Morelos se interpretaron de fotos libres de Wikimedia Commons, con huellas y alturas de los datos abiertos.
- En la Calzada de San Diego, el eje, el parque y la estela a Isaac Arriaga vienen de OSM. Que son doce bancas largas de cantera, seis por lado, lo documenta [La Voz de Michoacán](https://www.lavozdemichoacan.com.mx/michoacan/morelia-appmobil/imagenes-nuestras-calzada-de-san-diego-testigo-de-la-antigua-valladolid/). Las medidas de la banca, los pasos entre tramos, el ancho del andador, la posición de cada árbol y las esferas de luz se estimaron mirando fotos publicadas, que no se incluyen. La calle vecina se apartó unos metros para no invadir el andador.
- Paseo Altozano, Espacio Las Américas, Plaza Morelia, el centro de convenciones, la terminal y las torres tienen planta y alturas de los datos abiertos. Las fachadas de las tres plazas y de las torres de Altozano se interpretaron mirando fotos publicadas en internet, que no se copian ni se incluyen aquí; no llevan logotipos. La de la terminal es una representación.
- El cuartel de la 21 Zona Militar muestra solo su exterior. La portada y la plaza se interpretaron de fotos publicadas en internet.
- En las avenidas, el trazo, los sentidos, los puentes, los túneles, los pasos peatonales, las glorietas, la fuente y cuatro esculturas vienen de OSM. La altura de los puentes, la hondura de los pasos, las pendientes, el ancho de los carriles y los apoyos son una estimación. Las juntas, los reflejantes y la ubicación de los letreros son ilustrativos. Las bocas de túnel, los jardines y las trabes de color de la salida a Charo se interpretaron de una foto publicada en internet.
- En Ventura Puente se estimó un ancho de 14 m. La franja verde identifica los tramos con carril ciclista en OSM. Las flechas y los colores del [balizamiento](https://red113.mx/sedum-inicia-trabajos-de-balizamiento-en-avenida-ventura-puente/) son ilustrativos. La planta y altura de la torre junto al cruce con García de León se aproximaron con Open Buildings 2.5D. Su fachada y el cuerpo bajo son interpretaciones.
- En el parque lineal de García de León, el recorrido del andador, los juegos, el arco de espejos y la figura de las esculturas son aproximados. Los árboles, las palmeras, las flores, los anuncios, las señales y la forma de las gasolineras son ambientación.
- Los autos de los estacionamientos y las jardineras de las plazas son ambientación.

## Pendientes

- Medir en sitio los puentes y pasos a desnivel del Periférico.
- Conseguir fotos de los lados que no se han visto y de los edificios sin foto.
- Corregir huellas faltantes con recorridos o fotos propias.
- Afinar los patios menores y los interiores de los palacios con fotos propias.
- Exportar los monumentos a GLB con el [estándar de México 3D](https://github.com/CoyStan/mexico-3d/blob/main/spec/LANDMARK_SPEC.md).

## Licencia

Código y modelos: MIT. Los datos conservan las licencias de la tabla.
