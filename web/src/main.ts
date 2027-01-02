import * as THREE from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import './estilo.css'
import { Andar } from './andar'
import { Avenidas, type DatosAvenidas } from './avenidas'
import { arboleda, troncos, Vivero } from './arboles'
import { abreEstacionados, type Estacionados } from './autos'
import { conectaBuscador } from './buscador'
import { Camara, FOV, type Pose } from './camara'
import { Centro } from './centro'
import { ambiente, diceHora, leeHora, PREDETERMINADAS } from './cielo'
import { Ciudad } from './ciudad'
import { abreMalla, AREA, altura, alturaPlana, cargar, cargarBin, esquina, LADO, type Indice, type Relieve } from './datos'
import { LUGARES, NEGOCIOS, TIPOS, VISTAS, type Lugar } from './lugares'
import { lente, materiales } from './materiales'
import { Conocidos } from './conocidos'
import { Constructores } from './constructores'
import { Esculturas } from './esculturas'
import { Entorno } from './entorno'
import { monumentos } from './monumentos'
import { Paseo } from './paseo'
import type { DatosPlazas } from './modernos'
import { encima, Nombres, type Caja, type DatosNombres } from './nombres'
import { Recorridos, type Ruta } from './recorridos'
import { abreRecursos, leeModelo, primeraVista, yaSeVe } from './recursos'
import { Solidos } from './solidos'
import { horizonte } from './terreno'
import { cargaMateriales } from './textura'
import { abreVehiculos, type Bulto, une } from './vehiculos'
import { abreGente } from './gente'
import { cierraConAtras, cuidaGraficos, vistaGuardada } from './visita'
import type { DatosCentro } from './trafico'

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const movil = matchMedia('(pointer: coarse), (max-width: 700px)').matches
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches

async function iniciar() {
  const foto = new Image()
  foto.src = `./data/${movil ? 'suelo-chico' : 'suelo'}.webp`
  const [relieve, indice, datosCentro, sitios] = await Promise.all([
    cargar('relieve.json').then(r => r.json() as Promise<Relieve>), cargar('indice.json').then(r => r.json() as Promise<Indice>), cargar('centro.json').then(r => r.json() as Promise<DatosCentro>), cargar('sitios.json').then(r => r.json() as Promise<DatosPlazas>), foto.decode(),
  ])
  abreMalla(relieve.cerca)
  abreMalla(relieve.lejos)
  const suelo = (x: number, y: number) => altura(relieve.cerca, x, y)
  const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('#vista'), antialias: true })
  // Las hojas dejan en el lienzo el alfa de su orilla: sobre negro no se nota
  renderer.domElement.style.background = '#000'
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  const scene = new THREE.Scene(), fog = scene.fog = new THREE.Fog('#fff', 1500, 30000)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 2, 90000)
  const controls = new MapControls(camera, renderer.domElement)
  Object.assign(controls, { enableDamping: !quieto, dampingFactor: 0.09, zoomToCursor: true })

  const cielo = new THREE.Mesh(new THREE.SphereGeometry(60000, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { alto: { value: new THREE.Color() }, bajo: { value: new THREE.Color() }, sol: { value: new THREE.Vector3() }, brillo: { value: new THREE.Color() }, nube: { value: new THREE.Color() }, estrellas: { value: 0 }, nublado: { value: 1 }, disco: { value: 1 }, tierra: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 mira; void main() { mira = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 mira; uniform vec3 alto, bajo, sol, brillo, nube, tierra; uniform float estrellas, nublado, disco;
      float az(vec2 p) { vec3 a = fract(p.xyx * vec3(.1031, .103, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
      float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(az(i), az(i + vec2(1, 0)), f.x), mix(az(i + vec2(0, 1)), az(i + 1.), f.x), f.y); }
      float capas(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * ruido(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
      void main() {
        vec3 m = normalize(mira);
        float h = m.y, haz = max(dot(m, sol), 0.);
        vec3 k = mix(bajo, alto, pow(clamp(h * 1.6, 0., 1.), .6));
        k += brillo * (.22 * pow(haz, 6.) + .5 * pow(haz, 90.) + 6. * disco * smoothstep(.99972, .99985, haz));
        if (h > .01) {
          vec2 p = m.xz / (h + .16) * vec2(1.15, 1.7) + 3.1;
          float n = capas(p + .7 * capas(p * .6)), densa = smoothstep(.5, .78, n) * smoothstep(.015, .17, h) * nublado;
          k = mix(k, nube * (.8 + .28 * smoothstep(.9, .55, n)) + brillo * .2 * pow(haz, 8.), densa);
          vec2 c = m.xz / (h + .4) * 190., q = floor(c);
          k += estrellas * step(.9955, az(q)) * smoothstep(.32, .0, length(fract(c) - .5)) * (.35 + .65 * az(q + 9.)) * smoothstep(.06, .4, h) * (1. - densa);
        }
        // Solo el entorno de los reflejos ve el suelo
        if (disco < .5) k = mix(tierra, k, smoothstep(-.04, .02, h));
        gl_FragColor = vec4(k, 1.);
        #include <colorspace_fragment>
      }`,
  }))
  const sol = new THREE.DirectionalLight(), entorno = new Entorno(renderer, scene, cielo.material, movil ? 0.08 : 0.03)
  sol.castShadow = true
  sol.shadow.mapSize.setScalar(movil ? 2048 : 4096)
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  abreRecursos(renderer)
  cargaMateriales(movil, maxAniso).then(() => pide()).catch(e => console.error('Sin texturas de materiales', e))
  const vehiculos = Promise.all([abreVehiculos().catch(e => console.error('Sin modelos de vehículos', e)), abreGente(() => pide()).catch(e => console.error('Sin gente', e))])
  const mat = materiales(maxAniso), vivero = new Vivero(movil, mat.calle), hojas = vivero.hojas, piedra = monumentos(relieve.cerca, sitios, movil, sombra => { renovarSombra ||= !!sombra; pide() })
  const ciudad = new Ciudad(relieve.cerca, indice, foto, mat, { hojas, movil, px: movil ? 1024 : 1536, radio: movil ? 420 : 900, anisotropy: maxAniso, portales: datosCentro.portales.flatMap(p => Array.from({ length: p.length / 2 - 1 }, (_, i) => p.slice(i * 2, i * 2 + 4))), cambio: () => { renovarSombra = true; pide() } })
  leeModelo('./modelos/poste.glb').then(e => { ciudad.poste.copy(une(e)); renovarSombra = true; pide() }).catch(e => console.error('Sin modelo de poste', e))
  const conocidos = new Conocidos(relieve.cerca, { cantera: piedra.materiales[0], tosco: piedra.materiales[1], liso: piedra.liso, muro: piedra.muro, vidrio: piedra.vidrio }, piedra.finos, movil, hojas)
  scene.add(cielo, sol, sol.target, horizonte(relieve, ciudad.mapa), ciudad.grupo, piedra.group, conocidos.grupo, vivero.grupo)
  vivero.listo.then(() => { renovarSombra = true; pide() }).catch(e => console.error('Sin árboles', e))
  const paseo = datosCentro.paseo && new Paseo(relieve.cerca, datosCentro.paseo, piedra.materiales[0], hojas, movil)
  if (paseo) scene.add(paseo.grupo)
  scene.add(arboleda(hojas, piedra.plantas))
  const constructores = new Constructores(relieve.cerca, hojas, () => { renovarSombra = true; pide() })
  const esculturas = new Esculturas(relieve.cerca, movil, datosCentro.fuentes, () => { renovarSombra = true; pide() })
  scene.add(constructores.grupo, esculturas.grupo)

  let renovarSombra = true, hora = PREDETERMINADAS.dia, luz = ambiente(hora), sucio = true
  const luzSombra = new THREE.Vector3()
  const centroSombra = new THREE.Vector3(1e6, 0, 0)
  function pide() { if (!sucio) { sucio = true; requestAnimationFrame(cuadro) } }
  const camara = new Camara(camera, controls, pide, quieto)

  // El centro se mueve solo cuando se ve de cerca. En celular descansa tras un rato sin tocarlo.
  let centro: Centro | null = null, movimiento = !quieto, antes = 0, tocado = performance.now()
  let parados: Estacionados | null = null
  const nocheAutos = { value: 0 }
  let andar: Andar | null = null
  // Las avenidas se piden la primera vez que alguien se acerca a una
  let avenidas: Avenidas | null = null, pedidas = false
  const vivo = () => [centro, avenidas?.vida].find(z => z && z.grupo.visible && z.dentro(controls.target.x, -controls.target.z, 150)) ?? null
  const seMueve = () => movimiento && camara.distancia < 900 && !!vivo() && !(movil && performance.now() - tocado > 90000)
  const botonVida = $<HTMLButtonElement>('#vida')
  const ponVida = (si: boolean) => { movimiento = si; botonVida.setAttribute('aria-pressed', String(si)); antes = 0; pide() }
  botonVida.onclick = () => ponVida(!movimiento)
  botonVida.setAttribute('aria-pressed', String(movimiento))
  for (const e of ['pointerdown', 'wheel', 'keydown']) addEventListener(e, () => { tocado = performance.now(); if (!sucio && seMueve()) { antes = 0; pide() } }, { passive: true })

  let medida = 0, sinSombra = 0
  const sombra = () => {
    // La sombra cubre más terreno, con menos detalle, conforme se aleja la cámara
    const quiere = 150 * 2 ** Math.max(0, Math.ceil(Math.log2(camara.distancia / 150)))
    if (!renovarSombra && quiere === medida && centroSombra.distanceTo(controls.target) < medida * 0.28) return
    renovarSombra = false
    medida = quiere
    const c = sol.shadow.camera, lejos = Math.max(2000, medida * 2)
    c.right = c.top = medida; c.left = c.bottom = -medida; c.far = lejos * 2
    c.updateProjectionMatrix()
    sol.shadow.normalBias = medida / (movil ? 1250 : 2200)
    centroSombra.copy(controls.target)
    sol.target.position.copy(centroSombra)
    sol.position.copy(luzSombra.copy(luz.luzDe)).multiplyScalar(lejos).add(centroSombra)
    renderer.shadowMap.needsUpdate = true
    vivero.sombrea(luzSombra, centroSombra, medida)
  }
  const reloj = $<HTMLInputElement>('#hora'), corredia = $<HTMLButtonElement>('#corre-dia')
  let pasaElDia = false, antesDia = 0
  /** Pone la luz de cualquier hora, en horas y fracción. */
  const ponHora = (t: number) => {
    hora = (t + 24) % 24
    const v = luz = ambiente(hora), u = cielo.material.uniforms
    sol.color.copy(v.luz); sol.intensity = v.fuerza
    u.alto.value.copy(v.alto); u.bajo.value.copy(v.bajo); u.sol.value.copy(v.sol)
    u.brillo.value.copy(v.brillo).multiplyScalar(v.resplandor)
    u.nube.value.copy(v.nube); u.estrellas.value = v.estrellas; u.nublado.value = v.nublado
    entorno.pon(v)
    fog.color.copy(v.velo)
    mat.fachada.emissiveIntensity = mat.caja.emissiveIntensity = v.ventanas
    mat.calle.value = v.farolas
    ciudad.luces(v.farolas * 1.5)
    for (const m of piedra.materiales) m.emissiveIntensity = v.cantera
    piedra.ponRelojes(hora)
    piedra.muro.emissiveIntensity = piedra.liso.emissiveIntensity = v.cantera * 0.3
    piedra.vidrio.emissiveIntensity = v.farolas * 0.8
    centro?.alumbra(v.farolas)
    paseo?.noche(v.farolas)
    constructores.alumbra(v.farolas)
    esculturas.alumbra(v.farolas)
    avenidas?.noche(v.farolas)
    nocheAutos.value = v.farolas
    andar?.alumbra(v.farolas)
    parados?.noche(v.farolas)
    document.documentElement.dataset.hora = v.clase
    const minutos = Math.round(hora * 12) * 5 % 1440, dice = diceHora(minutos / 60)
    if (!pasaElDia || +reloj.value !== minutos) { reloj.value = String(minutos); reloj.setAttribute('aria-valuetext', dice); $('#dice-hora').textContent = dice }
    // Mover la sombra cuesta: espera a que la luz gire un tercio de grado
    if (luz.luzDe.angleTo(luzSombra) > 0.006) renovarSombra = true
    pide()
  }
  const ponDia = (si: boolean) => { pasaElDia = si; antesDia = 0; corredia.setAttribute('aria-pressed', String(si)); pide() }
  reloj.oninput = () => { ponDia(false); ponHora(+reloj.value / 60) }
  corredia.onclick = () => ponDia(!pasaElDia)

  type Vista = { x: number; y: number; alto: number; rumbo: number; distancia: number; cenit: number }
  const ancho = () => Math.max(1, 1.15 / Math.sqrt(camera.aspect))
  const pose = (l: Vista): Pose => ({
    o: new THREE.Vector3(l.x, suelo(l.x, l.y) + l.alto * 0.4, -l.y), d: l.distancia * ancho(),
    rumbo: THREE.MathUtils.degToRad(l.rumbo), cenit: THREE.MathUtils.degToRad(l.cenit),
  })
  // En plano se conserva la orientación: solo cambia el lugar
  const irA = (l: Vista, directo = quieto) => { const p = pose(l); camara.ve(camara.plano ? { o: p.o, d: p.d * 1.2 } : p, undefined, directo) }

  // Etiquetas y lista
  const ficha = $('#ficha'), etiquetas = LUGARES.map(l => {
    const b = document.createElement('button')
    b.className = 'etiqueta'
    b.textContent = l.nombre
    b.onclick = () => { const n = recorridos?.numero(l.id); n ? recorridos!.salta(n - 1) : elige(l) }
    $('#etiquetas').append(b)
    const li = document.createElement('button')
    li.textContent = l.nombre
    li.onclick = () => elige(l)
    $('#lista').append(li)
    return { l, b, li, p: new THREE.Vector3(l.x, suelo(l.x, l.y) + l.alto, -l.y), ancho: b.offsetWidth }
  })
  // Mientras el panel muestra un tipo, el mapa enseña solo sus etiquetas
  let tipo: Lugar['tipo'] | '' = ''
  const filtros = (['', ...Object.keys(TIPOS)] as typeof tipo[]).map(k => {
    const b = document.createElement('button')
    b.textContent = k ? TIPOS[k] : 'Todos'
    b.onclick = () => filtra(k)
    $('#tipos').append(b)
    return { k, b }
  })
  const filtra = (k: typeof tipo) => {
    tipo = k
    for (const f of filtros) f.b.setAttribute('aria-pressed', String(f.k === k))
    for (const e of etiquetas) e.li.hidden = !!k && e.l.tipo !== k
    $('#lista').scrollTop = 0
    pide()
  }
  filtra('')
  let recorridos: Recorridos | null = null
  const elige = (l: Lugar | null, directo?: boolean, sinMover = false) => {
    andar?.sal(false)
    recorridos?.cierra()
    abre(null)
    etiquetas.forEach(e => e.li.setAttribute('aria-pressed', String(e.l === l)))
    ficha.hidden = !l
    if (l) {
      ficha.querySelector('h2')!.textContent = l.nombre
      ficha.querySelector('p')!.textContent = l.dato
    }
    history.replaceState(null, '', l ? `#${l.id}` : location.pathname + location.search)
    if (!sinMover) irA(l ?? VISTAS.centro, directo)
  }
  /** Abre uno de los dos paneles de abajo, o ninguno. */
  const abre = (cual: 'rutas' | 'lugares' | null) => {
    // Con teclado, el foco entra al panel y al cerrarlo vuelve a su botón
    for (const k of ['rutas', 'lugares'] as const) if (k !== cual && $('#' + k).contains(document.activeElement)) $('#abre-' + k).focus({ preventScroll: true })
    for (const k of ['rutas', 'lugares'] as const) { $('#' + k).hidden = k !== cual; $('#abre-' + k).setAttribute('aria-expanded', String(k === cual)) }
    document.body.classList.toggle('con-panel', !!cual)
    if (cual) { ficha.hidden = true; $('#' + cual).querySelector('button')?.focus({ preventScroll: true }) }
    pide()
  }
  for (const k of ['rutas', 'lugares'] as const) $('#abre-' + k).onclick = () => abre($('#' + k).hidden ? k : null)
  addEventListener('keydown', e => { if (e.key === 'Escape') abre(null) })
  renderer.domElement.addEventListener('pointerdown', () => abre(null))
  const v = new THREE.Vector3()
  // Lo que ocupan los botones y paneles, para no escribir debajo
  const controlesEnPantalla: Caja[] = []
  let nombres: Nombres | null = null
  const colocaEtiquetas = () => {
    const w = innerWidth, h = innerHeight, puestas: Caja[] = [...controlesEnPantalla], enRuta = recorridos?.activa, filtro = $('#lugares').hidden ? '' : tipo
    const orden = etiquetas.filter(e => { if (enRuta && !recorridos!.numero(e.l.id)) { e.b.style.visibility = 'hidden'; return false } return true }).map(e => ({ e, d: camera.position.distanceTo(e.p) / camara.razon })).sort((a, b) => a.d - b.d)
    // Hoteles, restaurantes y agencias son muchos: sus etiquetas salen de cerca o al elegir su tipo
    const cabe = (l: Lugar, d: number) => filtro ? l.tipo === filtro : !NEGOCIOS.has(l.tipo) || camara.distancia < 650 && d < 1000 || l.id === location.hash.slice(1)
    // Desde lejos gana el orden de la lista, que empieza por la Catedral
    if (camara.distancia > 2500) orden.sort((a, b) => etiquetas.indexOf(a.e) - etiquetas.indexOf(b.e))
    for (const { e, d } of orden) {
      v.copy(e.p).project(camera)
      const real = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h
      // Junto a la orilla la etiqueta se recorre para leerse completa
      const x = THREE.MathUtils.clamp(real, e.ancho / 2 + 6, w - e.ancho / 2 - 6), caja: Caja = [x, y - 13, e.ancho, 26]
      const ver = (!!enRuta || cabe(e.l, d)) && !(andar?.activo && d > 300) && v.z < 1 && d < Math.min(14000, Math.max(2200, camara.distancia * 9)) && real > 0 && real < w && y > 26 && y < h && !puestas.some(p => encima(p, caja))
      e.b.style.visibility = ver ? 'visible' : 'hidden'
      if (!ver) continue
      puestas.push(caja)
      e.b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    }
    nombres?.coloca(camera, camara.distancia, puestas)
  }
  const mideControles = () => {
    controlesEnPantalla.length = 0
    for (const e of document.querySelectorAll('header > *, #reloj, #mandos > *, #panel > *')) {
      const r = e.getBoundingClientRect()
      if (r.width) controlesEnPantalla.push([r.x + r.width / 2, r.y + r.height / 2, r.width, r.height])
    }
    pide()
  }
  const vigia = new ResizeObserver(mideControles)
  for (const e of document.querySelectorAll('header > *, #reloj, #mandos > *, #panel, #panel > *')) vigia.observe(e)

  function cuadro(ahora: number) {
    sucio = false
    const anima = seMueve()
    // En celular la animación va a 30 cuadros por segundo; el arrastre conserva los suyos
    if (anima && movil && !camara.enCamino && antes && ahora - antes < 30) { pide(); return }
    camara.paso(ahora)
    recorridos?.paso(ahora)
    if (pasaElDia) {
      if (antesDia) ponHora(hora + Math.min(0.1, (ahora - antesDia) / 1000) * 0.5)
      antesDia = ahora
      pide()
    }
    if (andar?.activo) andar.paso(ahora)
    const o = controls.target, suelta = !andar?.manda
    if (suelta) controls.update()
    const x = THREE.MathUtils.clamp(o.x, AREA.west, AREA.east), z = THREE.MathUtils.clamp(o.z, -AREA.north, -AREA.south)
    camera.position.x += x - o.x; camera.position.z += z - o.z
    o.x = x; o.z = z
    if (suelta) camera.position.y = Math.max(camera.position.y, suelo(camera.position.x, -camera.position.z) + 3)
    const d = camara.distancia, real = d * camara.razon, plano = camara.aplanado
    const cercano = suelta ? THREE.MathUtils.lerp(THREE.MathUtils.clamp(real / 50, 0.5, 60), real * 0.25, plano) : camera.near, fondo = 90000 + plano * real
    if (camera.near !== cercano || camera.far !== fondo) { camera.near = cercano; camera.far = fondo; camera.updateProjectionMatrix() }
    lente.value = camara.razon
    cielo.visible = plano < 0.5
    $('#aguja').style.transform = `rotate(${Math.atan2(camera.position.x - o.x, camera.position.z - o.z).toFixed(4)}rad)`
    // La bruma atenúa las cajas lejanas en las vistas a nivel de calle.
    fog.near = Math.max(80, d * .78) + plano * real * 4
    fog.far = Math.min(38000, 4250 + d * 3.1) + plano * real * 8
    // En vuelo se prepara el destino, no lo que pasa por debajo
    const vuelo = camara.destino, m = vuelo?.o ?? o
    ciudad.mira(m.x, -m.z, vuelo?.d ?? d)
    const ojo = camara.aparente(v)
    ciudad.aligera(ojo)
    // Los que quepan en 8 ms por cuadro, y ninguno mientras la cámara vuela. La sombra se rehace cada tanto y al terminar.
    if (conocidos.mira(o.x, -o.z, real)) renovarSombra = true
    if (!vuelo) {
      const t = performance.now()
      let falta = conocidos.sigue()
      if (falta) sinSombra ||= t
      while (falta && performance.now() < t + 8) falta = conocidos.sigue()
      if (falta) pide()
      if (sinSombra && (!falta || t - sinSombra > 500)) { renovarSombra = true; sinSombra = 0 }
    }
    cielo.position.copy(camera.position)
    constructores.mira(ojo)
    esculturas.mira(ojo)
    piedra.santos.mira(ojo)
    if (avenidas) {
      avenidas.grupo.visible = d < 2600
      if (d < 2600 && !vuelo) avenidas.sigue(ciudad.cercanos)
      avenidas.bulevar.mira(ojo)
    } else if (!pedidas && d < 2600 && !vuelo && indice.avenidas.some(k => ciudad.cercanos.has(k))) {
      pedidas = true
      Promise.all([cargar('avenidas.json').then(r => r.json() as Promise<DatosAvenidas>), vehiculos]).then(([v]) => {
        avenidas = new Avenidas(relieve.cerca, v, hojas, movil, () => { renovarSombra = true; pide() })
        scene.add(avenidas.grupo)
        Object.assign(window, { avenidas })
        ponHora(hora)
      }).catch(e => console.error('Sin avenidas', e))
    }
    for (const z of [centro, avenidas?.vida]) if (z) {
      z.mira(ojo, camera)
      z.grupo.visible = d < 2600 && z.dentro(o.x, -o.z, z === centro ? 900 : 600)
      if (z.grupo.visible && !vuelo && z.enfoca(o.x, -o.z)) renovarSombra = true
    }
    if (anima) {
      if (antes) { vivo()?.paso((ahora - antes) / 1000); vivero.sopla((ahora - antes) / 1000) }
      antes = ahora
      pide()
    } else antes = 0
    if (parados) {
      parados.mira(ojo, camera)
      parados.grupo.visible = d < 1300
      if (parados.grupo.visible && !vuelo && parados.enfoca(o.x, -o.z)) renovarSombra = true
    }
    const nuevos = renovarSombra
    sombra()
    vivero.mira(camera, ojo, nuevos)
    nombres?.prepara(camera, o, d)
    renderer.render(scene, camera)
    colocaEtiquetas()
    recorridos?.marca(camera)
  }
  // A pie o en auto: lo que estorba sale de lo mismo que se dibuja
  const zonas = () => [centro, avenidas?.vida].filter(z => !!z && z.grupo.visible) as Centro[]
  const trazas = (x: number, y: number, radio: number) => [...ciudad.trazas].filter(([k]) => { const [a, b] = esquina(k); return x > a - radio && x < a + LADO + radio && y > b - radio && y < b + LADO + radio }).map(t => t[1])
  const cubre = (anillos: number[][], x: number, y: number) => {
    let d = false
    for (const l of anillos) for (let i = 0, p = l.length - 2; i < l.length; p = i, i += 2) if (l[i + 1] > y !== l[p + 1] > y && x < l[i] + (y - l[i + 1]) / (l[p + 1] - l[i + 1]) * (l[p] - l[i])) d = !d
    return d
  }
  const solidos = new Solidos(() => [ciudad.grupo, piedra.group, conocidos.grupo, constructores.grupo, esculturas.grupo, paseo?.grupo, centro?.grupo, avenidas?.grupo].filter(g => !!g) as THREE.Object3D[])
  const andador = new Andar({
    suelo: (x, y) => alturaPlana(relieve.cerca, x, y), solidos,
    zanja: (x, y) => trazas(x, y, 0).some(t => t.zanjas.some(a => cubre(a, x, y))),
    quieto: (x, y, radio) => {
      const cerca = ([a, b]: Bulto) => Math.hypot(a - x, b - y) < radio
      return [...zonas().flatMap(z => z.quieto(x, y, radio)), ...troncos.cerca(x, -y, radio).map(([a, b, r]): Bulto => [a, -b, r]), ...trazas(x, y, radio).flatMap(t => t.postes.filter(cerca)), ...(parados?.puestos.filter(cerca) ?? [])]
    },
    enMarcha: (x, y, h, radio, gente) => zonas().flatMap(z => z.enMarcha(x, y, h, radio, gente)),
    lugares: (x, y, radio) => {
      // Los carriles del tráfico; donde no hay, el lado derecho de cada calle
      const o = zonas().flatMap(z => z.lugares(x, y, radio))
      for (const t of trazas(x, y, radio)) for (const [ancho, l] of t.calles) for (let i = 2; i < l.length; i += 2) {
        const dx = l[i] - l[i - 2], dy = l[i + 1] - l[i - 1], largo = Math.hypot(dx, dy), ux = dx / largo, uy = dy / largo
        for (let s = 3; s < largo - 3; s += 6) { const a = l[i - 2] + ux * s + uy * ancho / 4, b = l[i - 1] + uy * s - ux * ancho / 4; if (Math.hypot(a - x, b - y) < radio) o.push([a, b, Math.atan2(uy, ux), 0]) }
      }
      return o
    },
    lista: () => !ciudad.faltan && !conocidos.faltan && !!centro && !!parados,
    avisa: i => { for (const z of [centro, avenidas?.vida]) if (z) z.intruso = i },
    cambia: modo => {
      recorridos?.cierra()
      abre(null)
      ficha.hidden = true
      if (camara.plano) ponPlano(false, true)
      document.body.classList.toggle('andando-calle', !!modo)
      document.body.dataset.modo = modo ?? ''
      $('#calle').hidden = !modo
    },
  }, camara, camera, controls, pide, movil)
  andar = andador
  scene.add(andador.grupo)
  vehiculos.then(() => { andador.abre(); $<HTMLButtonElement>('#a-pie').disabled = $<HTMLButtonElement>('#en-auto').disabled = false })
  controls.addEventListener('change', pide)
  controls.addEventListener('start', () => { camara.suelta(); if (recorridos?.andando) recorridos.anda(false) })
  const ajusta = () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
    mideControles()
  }
  addEventListener('resize', ajusta)
  // Brújula, acercamiento y plano
  $('#norte').onclick = () => camara.ve({ rumbo: Math.PI }, 600)
  const acerca = (k: number) => { if (recorridos?.andando) recorridos.anda(false); camara.ve({ d: (camara.destino?.d ?? camara.distancia) * k }, 350) }
  $('#acerca').onclick = () => acerca(0.6)
  $('#aleja').onclick = () => acerca(1 / 0.6)
  const ponPlano = (si: boolean, directo?: boolean) => {
    camara.aplana(si, directo, !recorridos?.andando)
    $('#plano').setAttribute('aria-pressed', String(si))
    $('#relieve').setAttribute('aria-pressed', String(!si))
  }
  $('#plano').onclick = () => ponPlano(true)
  $('#relieve').onclick = () => ponPlano(false)
  $('#toda').onclick = () => {
    elige(null)
    irA(VISTAS.ciudad)
  }
  conectaBuscador(LUGARES, (nombre, x, y) => {
    const propio = LUGARES.find(l => l.nombre === nombre && l.x === x && l.y === y)
    if (propio) return elige(propio)
    elige(null, undefined, true)
    ficha.querySelector('h2')!.textContent = nombre
    ficha.querySelector('p')!.textContent = 'Resultado de OpenStreetMap'
    ficha.hidden = false
    irA({ x, y, alto: 10, rumbo: 200, distancia: 260, cenit: 58 })
  })
  $('#inicio').onclick = () => elige(null)
  $('#cerrar').onclick = () => { ficha.hidden = true }
  cierraConAtras(ficha, () => { ficha.hidden = true })
  for (const k of ['rutas', 'lugares'] as const) cierraConAtras($('#' + k), () => abre(null))
  cierraConAtras($('#reproductor'), () => recorridos?.cierra())
  cierraConAtras($('#calle'), () => andar?.sal())
  cierraConAtras($('#hallazgos'), () => $('#buscador input').blur())
  cierraConAtras($('#creditos'), () => $('#creditos').removeAttribute('open'))

  const vuelta = vistaGuardada<{ pose: Pose; plano: boolean; hora: number }>()
  cuidaGraficos(renderer.domElement, () => ({ pose: camara.pose, plano: camara.plano, hora }), () => {
    // Three.js vuelve a subir mallas y texturas. Falta lo que solo vivía en la tarjeta gráfica
    entorno.pon(luz, true)
    ciudad.repinta()
    nombres?.olvida()
    renovarSombra = true
    pide()
  })

  const q = new URLSearchParams(location.search)
  document.body.classList.toggle('limpio', q.has('limpio'))
  ajusta()
  ponHora(vuelta?.hora ?? leeHora(q.get('hora')) ?? PREDETERMINADAS.dia)
  if (vuelta?.plano ?? q.has('2d')) ponPlano(true, true)
  const pedido = () => location.hash.match(/^#recorrido-(.+)/)?.[1]
  const lugarPedido = () => LUGARES.find(l => l.id === location.hash.slice(1)) ?? null
  const rutaInicial = vuelta ? undefined : pedido()
  elige(lugarPedido(), true)
  addEventListener('hashchange', () => { const r = pedido(); andar?.sal(false); if (!r || !recorridos?.abre(r)) elige(lugarPedido()) })
  if (q.has('ciudad')) irA(VISTAS.ciudad, true)
  if (vuelta) camara.pon(vuelta.pose)
  sucio = false
  cuadro(performance.now())
  const lejos = (q.has('ciudad') ? Promise.resolve() : primeraVista).then(() => ciudad.cargaLejos()).catch(e => console.error('Sin edificios lejanos', e))
  const traza = Promise.all([cargarBin('centro.bin'), vehiculos]).then(([b]) => {
    centro = new Centro(relieve.cerca, datosCentro, b, { movil })
    scene.add(centro.grupo)
    ponHora(hora)
    Object.assign(window, { centro })
  }).catch(e => console.error('Sin detalle del centro', e))
  vehiculos.then(() => abreEstacionados(relieve.cerca, movil, nocheAutos, ciudad.autos)).then(e => {
    parados = e
    scene.add(e.grupo)
    e.noche(nocheAutos.value)
    Object.assign(window, { estacionados: e })
    pide()
  }).catch(e => console.error('Sin estacionamientos', e))
  cargar('recorridos.json').then(r => r.json() as Promise<Ruta[]>).then(rutas => {
    recorridos = new Recorridos(rutas, LUGARES, { camara, suelo, pose, pide, quieto, ancho, cambia: () => {
      ficha.hidden = true
      abre(null)
      for (const e of etiquetas) { const n = recorridos!.numero(e.l.id); if (n) e.b.dataset.n = String(n); else delete e.b.dataset.n; e.ancho = e.b.offsetWidth }
    } })
    scene.add(recorridos.grupo)
    Object.assign(window, { recorridos })
    if (rutaInicial) recorridos.abre(rutaInicial)
  }).catch(e => { console.error('Sin recorridos', e); $('#abre-rutas').hidden = true })
  cargar('nombres.json').then(r => r.json() as Promise<DatosNombres>).then(d => { nombres = new Nombres(d, suelo, renderer.getContext() as WebGL2RenderingContext, pide); scene.add(nombres.grupo); pide() }).catch(e => console.error('Sin nombres de avenidas', e))
  // La portada espera, como máximo unos segundos, el detalle de alrededor. Entonces se pide lo demás; si la red es rápida, también alcanza a entrar antes de levantarla.
  const espera = (ms: number) => new Promise(r => setTimeout(r, ms)), limite = performance.now() + 6000
  if (q.has('ciudad')) await lejos
  await Promise.race([traza, espera(6000)])
  while ((ciudad.faltan || conocidos.faltan) && performance.now() < limite) await espera(50)
  yaSeVe()
  await Promise.race([lejos, espera(1200)])
  document.body.classList.add('listo')
  // Para medir el visor desde herramientas/verificar.mjs
  Object.assign(window, { morelia: { andar, solidos, info: renderer.info, vivero, camera, controls, camara, ciudad, conocidos, suelo } })
}

iniciar().catch(e => {
  console.error(e)
  $('#carga').textContent = 'No pudimos abrir el mapa. Revisa que tu navegador tenga WebGL 2 y vuelve a cargar la página.'
})
