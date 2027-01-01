import * as THREE from 'three'
import type { MapControls } from 'three/addons/controls/MapControls.js'
import { FOV, giroCorto, type Camara } from './camara'
import { disco } from './centro'
import { AREA } from './datos'
import { Gente } from './gente'
import type { Solidos } from './solidos'
import type { Trafico } from './trafico'
import { BRILLO, bulto, type Bulto, Flota, MEDIDAS, TIPOS } from './vehiculos'

export type Modo = 'pie' | 'auto'
type Ciudad = {
  suelo: (x: number, y: number) => number
  /** Está sobre un paso a desnivel, donde el terreno se abre. */ zanja: (x: number, y: number) => boolean
  solidos: Solidos
  /** Lo que está plantado en el suelo. */ quieto: (x: number, y: number, radio: number) => Bulto[]
  enMarcha: (x: number, y: number, z: number, radio: number, gente: boolean) => Bulto[]
  /** Lugares donde cabe un auto, con su rumbo. */ lugares: (x: number, y: number, radio: number) => [x: number, y: number, rumbo: number, h: number][]
  /** Ya llegó el detalle de alrededor. */ lista: () => boolean
  avisa: (i: Trafico['intruso']) => void
  cambia: (modo: Modo | null) => void
}

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const { clamp } = THREE.MathUtils
/** Hasta dónde se sube el piso de un paso a otro, y a qué alturas detiene un muro. Entre tramos de rampa quedan escalones sin muro: por eso el auto sube más de lo que salva. */
const ESCALON: Record<Modo, number> = { pie: .5, auto: .65 }, CORTES: Record<Modo, number[]> = { pie: [.45, 1.1], auto: [.34, .95] }
const CUERPO = .3, PASEO = 1.9, CORRE = 6, GRAVEDAD = 9.8, LENTE = 56
/** Con qué se puede salir: cada quien trae ropa y pinta propias, y cada auto su color. */
const GENTE = [['mujer', '#b7627b', .31], ['hombre', '#2f3b52', .12], ['mujer', '#3f6f63', .58], ['hombre', '#d2a23f', .67], ['hombre', '#a33a35', .93], ['mujer', '#6a87ab', .84]] as const
const AUTOS = [['vocho', '#a8241f'], ['sedan', '#c9ccce'], ['pickup', '#24406e'], ['combi', '#3a8f4b'], ['taxi', '#f2f2f0'], ['moto', '#2b2d30'], ['suv', '#3f5c55'], ['camion', '#2f62b0']] as const
/** Aceleración, velocidad tope en m/s y cuánto gira el volante. */
const BRIO: Partial<Record<typeof TIPOS[number], [number, number, number]>> = { vocho: [3.6, 27, .6], sedan: [4.6, 33, .58], pickup: [4.4, 32, .54], combi: [3.2, 25, .56], taxi: [4.6, 32, .58], moto: [6.2, 33, .62], suv: [4.7, 33, .55], camion: [2, 20, .52] }

/** Recorrer la ciudad a pie o en auto, con la cámara detrás o desde los ojos. El rumbo se mide desde el este, hacia el norte. */
export class Andar {
  readonly grupo = new THREE.Group()
  modo: Modo | null = null
  x = 0; y = 0; z = 0; rumbo = 0; v = 0
  private fase: 'vuela' | 'busca' | 'anda' = 'anda'
  private cae = 0; private volante = 0; private cabeceo = 0; private ladeo = 0; private rodado = 0; private zancada = 0; private anda = 0
  /** Hacia dónde mira la cámara, qué tan arriba y desde qué tan lejos. */
  private mira = 0; private sube = -.12; private alza = 0; private dentro = false; private lejos = 1; private corta = 9; private ojos = false; private suelto = 0; private altura = 0
  private antes = 0; private desde = 0; private cual = { pie: 0, auto: 0 }; private quietos: Bulto[] = []; private revisado = 0; private vuelve = false
  private teclas = new Set<string>(); private palanca = { x: 0, y: 0 }
  private gente: Gente | null = null; private flota: Flota | null = null; private haz: THREE.Mesh
  private noche = { value: 0 }; private color = new THREE.Color(); private m = new THREE.Matrix4()
  private o: [number, number] = [0, 0]; private a = new THREE.Vector3()

  constructor(private c: Ciudad, private camara: Camara, private camera: THREE.PerspectiveCamera, private controls: MapControls, private pide: () => void, movil: boolean) {
    this.haz = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: disco(), color: '#ffe2ad', opacity: .85, ...BRILLO, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
    this.haz.matrixAutoUpdate = this.haz.visible = false; this.haz.renderOrder = .5; this.haz.frustumCulled = false
    this.grupo.visible = false
    this.grupo.add(this.haz)
    this.conecta(movil)
  }
  /** Los modelos ya llegaron. */
  abre() {
    this.gente = new Gente(this.noche, 1)
    this.flota = new Flota(this.noche, Object.fromEntries(AUTOS.map(([t]) => [t, 1])), false, [60, 120])
    this.grupo.add(this.gente.grupo, this.flota.grupo)
  }
  /** Olvida los dedos que sigan en la pantalla. */
  private suelta = () => {}
  /** La altura a la que se cambió de caminar a manejar, para seguir en el mismo piso de un paso a desnivel. */
  private nivel: number | null = null
  private previa: Camara['pose'] | null = null; private reloj = 0
  alumbra(v: number) { this.noche.value = v }
  get activo() { return this.modo !== null }
  /** Ya lleva la cámara; mientras llega volando, no. */
  get manda() { return this.modo !== null && this.fase === 'anda' }
  private get tipo() { return AUTOS[this.cual.auto][0] }

  entra(modo: Modo) {
    if (!this.gente || modo === this.modo) return
    const estaba = this.modo !== null && this.fase === 'anda', o = this.controls.target
    this.modo = modo
    this.v = this.cae = this.volante = this.anda = this.cabeceo = this.ladeo = 0
    this.teclas.clear()
    this.controls.enabled = false
    this.desde = performance.now()
    this.letrero('Buscando por dónde…')
    if (!estaba) this.previa = this.camara.pose
    this.c.cambia(modo)
    // Después de salir del plano, que trae su propio lente
    this.camera.fov = LENTE
    this.camera.updateProjectionMatrix()
    this.nivel = estaba ? this.z : null
    if (estaba) {
      // Bajarse deja a la persona junto a la puerta; subirse la lleva al arroyo más cercano
      const ancho = MEDIDAS[this.tipo][1] / 2 + .6
      if (modo === 'pie') { this.x -= Math.sin(this.rumbo) * ancho; this.y += Math.cos(this.rumbo) * ancho }
      this.fase = 'busca'
    } else {
      const p = this.camara.pose
      this.x = o.x; this.y = -o.z
      this.mira = Math.atan2(-Math.cos(p.rumbo), -Math.sin(p.rumbo))
      this.fase = 'vuela'
      this.camara.ve({ o: new THREE.Vector3(o.x, this.c.suelo(o.x, -o.z) + 1.5, o.z), d: 22, cenit: 1.1 }, p.d > 400 ? 1800 : 900)
    }
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.pide()
  }

  sal(vuela = true) {
    if (!this.modo) return
    this.modo = null
    this.teclas.clear(); this.suelta()
    this.c.solidos.olvida()
    this.grupo.visible = false
    this.controls.enabled = true
    this.camera.fov = FOV
    this.camera.updateProjectionMatrix()
    this.c.avisa(null)
    this.c.cambia(null)
    if (vuela) this.camara.ve({ d: 130, cenit: 1.02 }, 900)
    this.pide()
  }

  /** Busca un lugar libre, empezando por donde se está mirando. */
  private busca() {
    const { solidos, lugares, quieto, enMarcha, zanja, suelo } = this.c, auto = this.modo === 'auto', o = this.o, { nivel } = this
    const sirve = (x: number, y: number, rumbo: number, h: number) => {
      const z = this.pisa(x, y, this.c.suelo(x, y) + h, .3), cuerpo = auto ? bulto(TIPOS.indexOf(this.tipo), x, y, rumbo) : [[x, y, CUERPO] as Bulto]
      solidos.mira(x, y, z, 1e3, 70)
      // Al cambiar de modo se queda en el mismo piso, aunque tenga un puente encima
      if (nivel !== null ? Math.abs(z - nivel) > 1.5 : !h && zanja(x, y)) return false
      if (h > -1 && nivel === null && solidos.techado(x, y, z + 2)) return false
      // Con aire alrededor, para no aparecer pegado a un auto en marcha
      const ajenos = [...(Math.abs(h) < 2 ? quieto(x, y, 9) : []), ...enMarcha(x, y, z, 9, false).map(([u, v, w]): Bulto => [u, v, w + (auto ? 1 : 0)])]
      return cuerpo.every(([a, b, r]) => { solidos.aparta(a, b, r, CORTES.auto.map(k => k + z), o); return Math.hypot(o[0], o[1]) < .05 && !ajenos.some(([u, v, w]) => Math.hypot(u - a, v - b) < w + r + .1) })
    }
    const aqui = (x: number, y: number, rumbo: number, h: number) => { this.x = x; this.y = y; this.rumbo = rumbo; this.z = this.pisa(x, y, this.c.suelo(x, y) + h, .3); return true }
    const x = this.x, y = this.y, rumbo = this.mira
    const junto = (vale: (u: number, v: number) => boolean) => {
      for (let i = 0; i < 70; i++) { const r = Math.sqrt(i) * .9, a = i * 2.4, u = x + Math.cos(a) * r, v = y + Math.sin(a) * r, h = nivel === null ? 0 : nivel - suelo(u, v); if (vale(u, v) && sirve(u, v, rumbo, h)) return aqui(u, v, rumbo, h) }
      return false
    }
    if (!auto && junto(nivel === null ? this.abierto(x, y) : () => true)) return true
    const lejos = ([u, v, , h]: number[]) => Math.hypot(u - x, v - y) + (nivel === null ? 0 : Math.abs(suelo(u, v) + h - nivel) * 10)
    for (const radio of [60, 400]) {
      const l = lugares(x, y, radio).sort((p, q) => lejos(p) - lejos(q))
      for (const [u, v, g, h] of l.slice(0, 120)) if (sirve(u, v, g, h)) return aqui(u, v, g, h)
    }
    return !auto && junto(() => true)
  }
  /** Desde qué lugares cercanos se puede salir caminando, para no aparecer encerrado en un patio o entre dos casas. */
  private abierto(x: number, y: number) {
    const { solidos, suelo } = this.c, R = 11, L = R * 2 + 1, o = this.o, libre: boolean[] = [], sale = new Set<number>()
    solidos.mira(x, y, suelo(x, y), 1e3, 70)
    for (let i = 0; i < L * L; i++) {
      const u = x + Math.floor(i / L) - R, v = y + i % L - R, z = this.pisa(u, v, suelo(u, v), .3)
      solidos.aparta(u, v, CUERPO, CORTES.pie.map(k => k + z), o)
      libre[i] = Math.hypot(o[0], o[1]) < .05 && !solidos.techado(u, v, z + 2)
    }
    const orilla = (i: number) => i < L || i >= L * (L - 1) || i % L === 0 || i % L === L - 1, van = libre.flatMap((l, i) => l && orilla(i) ? [i] : [])
    for (const i of van) sale.add(i)
    for (let i = van.pop(); i !== undefined; i = van.pop()) for (const j of [i - L, i + L, i % L ? i - 1 : -1, i % L < L - 1 ? i + 1 : -1]) if (libre[j] && !sale.has(j)) { sale.add(j); van.push(j) }
    return (u: number, v: number) => sale.has((Math.round(u - x) + R) * L + Math.round(v - y) + R)
  }

  /** Altura del piso bajo un punto para quien viene a la altura `z`. */
  private pisa(x: number, y: number, z: number, escalon: number) {
    const s = this.c.solidos.piso(x, y, z + escalon), t = this.c.suelo(x, y)
    // Bajo el nivel de la calle, el terreno queda de techo
    return s > -1e3 && (this.c.zanja(x, y) || t > z + 1.2 && s > z - 2) ? s : Math.max(s, t)
  }

  /** Un cuadro. Pide el siguiente mientras algo se mueva. */
  paso(ahora: number) {
    const dt = this.antes && ahora - this.antes < 400 ? clamp((ahora - this.antes) / 1000, 0, .05) : .016
    this.antes = ahora
    if (this.fase === 'vuela') {
      if (this.camara.destino) return this.pide()
      this.fase = 'busca'; this.desde = performance.now()
    }
    if (this.fase === 'busca') {
      const z = this.nivel ?? this.c.suelo(this.x, this.y)
      this.c.solidos.mira(this.x, this.y, z, 6, 70)
      // Se espera a conocer los muros, pero no para siempre
      if ((!this.c.lista() || this.c.solidos.faltan) && performance.now() - this.desde < 9000) return this.pide()
      if (!this.busca()) { this.sal(false); if (this.previa) this.camara.ve(this.previa, 900); return this.avisa('Aquí no hay calle cerca') }
      this.fase = 'anda'
      this.mira = this.rumbo; this.sube = -.12; this.suelto = 0; this.corta = 9; this.altura = this.z
      this.grupo.visible = true
      this.letrero(this.modo === 'pie' ? 'Caminando' : 'Manejando')
    }
    this.c.solidos.mira(this.x, this.y, this.z)
    if (ahora - this.revisado > 400) { this.revisado = ahora; this.quietos = Math.abs(this.z - this.c.suelo(this.x, this.y)) < 2 ? this.c.quieto(this.x, this.y, 16) : [] }
    const n = Math.max(1, Math.ceil(Math.abs(this.v) * dt / .2))
    for (let i = 0; i < n; i++) this.modo === 'pie' ? this.camina(dt / n) : this.maneja(dt / n)
    this.x = clamp(this.x, AREA.west + 20, AREA.east - 20); this.y = clamp(this.y, AREA.south + 20, AREA.north - 20)
    // La cámara no brinca con cada escalón
    this.altura += (this.z - this.altura) * (Math.abs(this.z - this.altura) > 2 ? 1 : 1 - Math.exp(-dt * 11))
    this.c.avisa({ x: this.x, y: this.y, h: this.z - this.c.suelo(this.x, this.y), cuerpo: this.cuerpo(), corre: this.modo === 'auto' && Math.abs(this.v) > .6 })
    this.encuadra(dt)
    this.dibuja()
    $('#va').textContent = this.modo === 'auto' ? `${Math.round(Math.abs(this.v) * 3.6)} km/h` : ''
    if (this.teclas.size || this.palanca.x || this.palanca.y || Math.abs(this.v) > .02 || this.anda > .01 || this.cae || Math.abs(this.z - this.altura) > .004 || this.vuelve) this.pide()
  }
  private cuerpo(): Bulto[] { return this.modo === 'auto' ? bulto(TIPOS.indexOf(this.tipo), this.x, this.y, this.rumbo) : [[this.x, this.y, CUERPO]] }
  private mando() {
    const t = (...k: string[]) => k.some(q => this.teclas.has(q)) ? 1 : 0, p = this.palanca
    return { ve: clamp(t('KeyW', 'ArrowUp') - t('KeyS', 'ArrowDown') + p.y, -1, 1), lado: clamp(t('KeyD', 'ArrowRight') - t('KeyA', 'ArrowLeft') + p.x, -1, 1), prisa: !!t('ShiftLeft', 'ShiftRight') || Math.hypot(p.x, p.y) > .92, freno: !!t('Space') }
  }
  /** Baja o sube al piso; si queda lejos, cae. */
  private asienta(piso: number, dt: number) {
    if (piso > this.z - .5) { this.z = piso; this.cae = 0 } else { this.cae += GRAVEDAD * dt; this.z = Math.max(piso, this.z - this.cae * dt); if (this.z === piso) this.cae = 0 }
  }
  /** Saca un círculo de muros, postes y vehículos. */
  private topa(x: number, y: number, z: number, r: number, ajenos: Bulto[]) {
    const { solidos } = this.c, o = this.o, alturas = CORTES[this.modo!].map(h => h + z)
    let a = x, b = y
    for (let vez = 0; vez < 2; vez++) {
      for (const [u, v, w] of ajenos) { const d = Math.hypot(a - u, b - v), hondo = r + w - d; if (hondo > 0) { a += (a - u) / (d || 1) * hondo; b += (b - v) / (d || 1) * hondo } }
      solidos.aparta(a, b, r, alturas, o); a += o[0]; b += o[1]
    }
    o[0] = a - x; o[1] = b - y
    return o
  }

  private camina(dt: number) {
    const { ve, lado, prisa } = this.mando(), fuerza = Math.min(1, Math.hypot(ve, lado)), quiere = fuerza < .08 ? 0 : (prisa ? CORRE : PASEO) * Math.max(.45, fuerza)
    this.v += (quiere - this.v) * Math.min(1, dt * 9)
    if (this.v < .03 && !quiere) this.v = 0
    if (quiere) {
      const hacia = giroCorto(this.rumbo, this.mira - Math.atan2(lado, ve))
      this.rumbo += (hacia - this.rumbo) * Math.min(1, dt * 11)
      // Caminar de lado también gira la vista, así basta el teclado
      this.mira -= lado * 1.5 * dt
    }
    const x = this.x, y = this.y
    this.x += Math.cos(this.rumbo) * this.v * dt; this.y += Math.sin(this.rumbo) * this.v * dt
    const [a, b] = this.topa(this.x, this.y, this.z, CUERPO, [...this.quietos, ...this.c.enMarcha(this.x, this.y, this.z, 8, false)])
    this.x += a; this.y += b
    this.asienta(this.pisa(this.x, this.y, this.z, ESCALON.pie), dt)
    // Contra un muro se deja de dar pasos
    const fue = Math.hypot(this.x - x, this.y - y), camina = fue > this.v * dt * .2 && this.v > .1
    this.anda += ((camina ? 1 : 0) - this.anda) * Math.min(1, dt * 7)
    this.zancada += fue * 4.1 * (this.v > 3 ? .68 : 1)
  }

  /** Las cuatro puntas del auto, que la fila de círculos no alcanza a cubrir. */
  private esquinas(ux: number, uy: number): Bulto[] {
    if (this.tipo === 'moto') return []
    const [l, a] = MEDIDAS[this.tipo], r = .28, k = l / 2 - r - .08, f = a / 2 - r
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [this.x + ux * k * i - uy * f * j, this.y + uy * k * i + ux * f * j, r])
  }

  private maneja(dt: number) {
    const { ve, lado, freno } = this.mando(), [brio, tope, gira] = BRIO[this.tipo]!, [largo] = MEDIDAS[this.tipo], tipo = TIPOS.indexOf(this.tipo), v = Math.abs(this.v)
    if (freno) this.v -= Math.sign(this.v) * Math.min(v, 11 * dt)
    else if (ve * this.v < 0 && v > .3) this.v -= Math.sign(this.v) * Math.min(v, 9 * Math.abs(ve) * dt)
    else if (ve > 0) this.v += brio * ve * (1 - (this.v / tope) ** 2) * dt
    else if (ve < 0) this.v = Math.max(-5.5, this.v + 3 * ve * dt)
    else this.v -= Math.sign(this.v) * Math.min(v, (.7 + v * .09) * dt)
    // A más velocidad, menos volante
    this.volante += (lado * gira / (1 + (v / 9) ** 2) - this.volante) * Math.min(1, dt * (lado ? 4.5 : 7))
    this.rumbo -= this.v / (largo * .6) * Math.tan(this.volante) * dt
    this.x += Math.cos(this.rumbo) * this.v * dt; this.y += Math.sin(this.rumbo) * this.v * dt
    this.rodado = (this.rodado + this.v * dt + 1e3) % 1e3
    // Cada tramo del auto topa por su cuenta: empuja, y si es una punta también lo gira para que se talle y no se trabe
    const ajenos = [...this.quietos, ...this.c.enMarcha(this.x, this.y, this.z, 14, true)], ux = Math.cos(this.rumbo), uy = Math.sin(this.rumbo)
    let mx = 0, my = 0, giro = 0
    for (const [x, y, r] of [...bulto(tipo, this.x, this.y, this.rumbo), ...this.esquinas(ux, uy)]) {
      const k = (x - this.x) * ux + (y - this.y) * uy, f = (y - this.y) * ux - (x - this.x) * uy, [a, b] = this.topa(x, y, this.z + Math.tan(this.cabeceo) * k, r, ajenos)
      if (!a && !b) continue
      if (Math.abs(a) > Math.abs(mx)) mx = a
      if (Math.abs(b) > Math.abs(my)) my = b
      giro += clamp((k * (b * ux - a * uy) - f * (a * ux + b * uy)) / (k * k + largo * largo / 8), -.03, .03)
      const d = Math.hypot(a, b), frente = (a * ux + b * uy) / d
      if (frente * this.v < 0) this.v *= Math.max(0, 1 - Math.abs(frente) * Math.min(1, .35 + d * 12))
    }
    this.x += mx; this.y += my; this.rumbo += giro
    // Las cuatro orillas tocan el piso
    const e = largo * .32, w = MEDIDAS[this.tipo][1] * .42, en = (k: number, f: number) => this.pisa(this.x + ux * k - uy * f, this.y + uy * k + ux * f, this.z + Math.tan(this.cabeceo) * k, ESCALON.auto)
    const f = (en(e, w) + en(e, -w)) / 2, t = (en(-e, w) + en(-e, -w)) / 2, izq = (en(e, w) + en(-e, w)) / 2, der = (en(e, -w) + en(-e, -w)) / 2, k = Math.min(1, dt * 14)
    this.asienta((f + t) / 2, dt)
    if (!this.cae) {
      this.cabeceo += (clamp(Math.atan2(f - t, e * 2), -.5, .5) - this.cabeceo) * k
      this.ladeo += (clamp(Math.atan2(der - izq, w * 2), -.4, .4) + (this.tipo === 'moto' ? -clamp(this.v * this.v / 9.8 * Math.tan(this.volante) / (largo * .6), -.55, .55) : 0) - this.ladeo) * k
    }
  }

  private dibuja() {
    const flota = this.flota!, gente = this.gente!, auto = this.modo === 'auto'
    flota.limpia(); gente.limpia()
    if (!this.ojos && !this.dentro) {
      if (auto) flota.pon(TIPOS.indexOf(this.tipo), this.x, this.z + .05, -this.y, this.rumbo, this.cabeceo, this.ladeo, this.color.set(AUTOS[this.cual.auto][1]), .5, true, this.rodado, -this.volante)
      else { const [quien, ropa, semilla] = GENTE[this.cual.pie]; gente.pon(quien, this.x, this.z + .01, -this.y, this.rumbo, 1, this.color.set(ropa), semilla, this.zancada, this.anda) }
    }
    for (const g of [flota, gente]) { g.mira(this.camera.position, this.camera); g.sube() }
    this.haz.visible = auto && this.noche.value > .3
    if (!this.haz.visible) return
    const ux = Math.cos(this.rumbo), uy = Math.sin(this.rumbo), d = MEDIDAS[this.tipo][0] / 2 + 7.5, x = this.x + ux * d, y = this.y + uy * d, t = Math.tan(this.cabeceo)
    // Se acuesta sobre el piso que alumbra, sea calle, rampa o puente
    const piso = (k: number, f: number) => this.pisa(x + ux * k - uy * f, y + uy * k + ux * f, this.z + t * (d + k), .9), lejos = piso(6, 0), ante = piso(-6, 0)
    this.haz.matrix.copy(this.m.set(ux * 18, 0, uy * 7, x, (lejos - ante) / 12 * 18, 1, (piso(0, -2) - piso(0, 2)) / 4 * 7, Math.max(piso(0, 0), (lejos + ante) / 2) + .2, -uy * 18, 0, ux * 7, -y, 0, 0, 0, 1))
    this.haz.matrixWorldNeedsUpdate = true
  }

  private encuadra(dt: number) {
    const auto = this.modo === 'auto', [largo] = MEDIDAS[this.tipo]
    this.suelto = Math.max(0, this.suelto - dt)
    this.vuelve = false
    // En auto la cámara regresa sola detrás; a pie se queda donde uno la deja
    if (auto && !this.suelto) {
      const falta = giroCorto(this.mira, this.rumbo) - this.mira, k = this.ojos ? 9 : .6 + Math.min(1, Math.abs(this.v) / 3) * 2.6
      if (Math.abs(this.v) > .3) { this.mira += falta * Math.min(1, dt * k); this.sube += (-.13 - this.sube) * Math.min(1, dt * 1.6); this.vuelve = Math.abs(falta) > .002 }
    } else if (auto && this.ojos) this.mira -= this.v / (largo * .6) * Math.tan(this.volante) * dt
    const adelante = this.ojos && auto ? largo * .16 : this.ojos ? .1 : 0, alto = auto ? this.ojos ? this.tipo === 'camion' ? 2.3 : 1.35 : this.tipo === 'camion' ? 2.6 : 1.35 : this.ojos ? 1.6 : 1.42
    const x = this.x + Math.cos(this.rumbo) * adelante, y = this.y + Math.sin(this.rumbo) * adelante, z = this.altura + alto
    const cerca = auto ? largo / 2 + 1.5 : 1.3, quiere = Math.max(cerca, (auto ? largo * .75 + 3.6 : 3.3) * this.lejos * (this.camera.aspect < 1 ? 1.4 : 1)), tapan = this.ojos ? [] : this.detras(x, y, z, quiere + .35)
    // Si un auto se forma detrás, la cámara sube para ver por encima
    let falta = Math.max(0, ...tapan.map(([d, alto]) => Math.min(.85, Math.atan2(alto, d)) + this.sube + .02))
    // Con un muro a la espalda también sube, para no meterse en la cabeza o en la cabina
    if (!this.ojos) {
      const cabe = (sube: number) => { const c = Math.cos(sube); return this.c.solidos.rayo(x, y, z, -Math.cos(this.mira) * c, -Math.sin(this.mira) * c, -Math.sin(sube), cerca + .35) - .35 }
      const atras = cabe(this.sube)
      if (atras < cerca - .01) { const arriba = Math.min(1.25, Math.acos(clamp(atras * Math.cos(this.sube) / cerca, 0, 1))); if (cabe(-arriba) > cerca * .72) falta = Math.max(falta, arriba + this.sube) }
    }
    this.alza += (falta - this.alza) * Math.min(1, dt * (falta > this.alza ? 9 : 3))
    if (Math.abs(falta - this.alza) > .004) this.vuelve = true
    const sube = this.sube - (this.ojos ? 0 : this.alza), ux = Math.cos(this.mira) * Math.cos(sube), uy = Math.sin(this.mira) * Math.cos(sube), uz = Math.sin(sube)
    const { position } = this.camera, { target } = this.controls, near = this.ojos ? .16 : .25
    if (this.camera.near !== near) { this.camera.near = near; this.camera.updateProjectionMatrix() }
    if (this.ojos) { position.set(x, z, -y); target.set(x + ux * 2, z + uz * 2, -y - uy * 2) } else {
      // Si un muro se atraviesa, la cámara se acerca de golpe; al quitarse, se aleja despacio
      const plano = Math.cos(sube), hasta = Math.min(quiere + .35, ...tapan.filter(([d, alto]) => d * Math.tan(-sube) < alto - .15).map(([d]) => d / plano))
      const libre = Math.max(.5, this.c.solidos.rayo(x, y, z, -ux, -uy, -uz, hasta) - .35)
      this.corta = libre < this.corta ? libre : this.corta + (libre - this.corta) * Math.min(1, dt * 3)
      if (libre - this.corta > .01) this.vuelve = true
      position.set(x - ux * this.corta, z - uz * this.corta, -y + uy * this.corta)
      // Si ni así cabe, mejor no verse por dentro
      this.dentro = this.corta < cerca * .72
      const piso = this.pisa(position.x, -position.z, this.altura, .6) + .3
      if (position.y < piso) position.y = piso
      target.set(x, z, -y)
    }
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(this.ojos ? target : this.a.set(position.x + ux, position.y + uz + (auto ? .05 : .03), position.z - uy))
  }

  /** Vehículos que tapan la vista hacia atrás: desde qué distancia y qué tan altos sobre el punto de mira. */
  private detras(x: number, y: number, z: number, largo: number) {
    const ux = Math.cos(this.mira), uy = Math.sin(this.mira), o: [d: number, alto: number][] = []
    for (const [u, v, r, alto] of [...this.quietos, ...this.c.enMarcha(x, y, this.z, largo + 6, false)]) {
      if (!alto) continue
      const s = (x - u) * ux + (y - v) * uy, lado = Math.abs((u - x) * uy - (v - y) * ux), R = r + .3
      if (s < 1 || lado > R) continue
      const d = s - Math.sqrt(R * R - lado * lado)
      if (d > .8 && d < largo) o.push([d, this.altura + alto + .2 - z])
    }
    return o
  }

  private letrero(t: string) { $('#como').textContent = t }
  private avisa(t: string) {
    const a = $('#aviso')
    a.textContent = t; a.hidden = false
    clearTimeout(this.reloj); this.reloj = setTimeout(() => { a.hidden = true }, 3500)
  }
  private cambia() { const l = { pie: GENTE, auto: AUTOS }[this.modo!].length; this.cual[this.modo!] = (this.cual[this.modo!] + 1) % l; this.revisado = 0; this.pide() }
  private mirada() { this.ojos = !this.ojos; $('#desde').setAttribute('aria-pressed', String(this.ojos)); this.sube = this.ojos ? -.03 : -.12; this.pide() }

  private conecta(movil: boolean) {
    const lienzo = this.controls.domElement as HTMLElement
    $('#a-pie').onclick = () => this.entra('pie')
    $('#en-auto').onclick = () => this.entra('auto')
    $('#sube').onclick = () => this.entra(this.modo === 'pie' ? 'auto' : 'pie')
    $('#desde').onclick = () => this.mirada()
    $('#otro').onclick = () => this.cambia()
    $('#deja').onclick = () => this.sal()
    // El ratón no deja el foco en el botón, o la barra lo volvería a oprimir en vez de frenar
    $('#calle').addEventListener('click', e => { if (e.detail) (document.activeElement as HTMLElement | null)?.blur() })
    const USA = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space'])
    const escribe = (e: KeyboardEvent) => (e.target as HTMLElement).matches?.('input, select, textarea')
    addEventListener('keydown', e => {
      if (!this.modo) return
      if (e.code === 'Escape') return this.sal()
      if (escribe(e) || e.metaKey || e.ctrlKey || e.altKey) return
      // Con el foco en un botón, la barra lo oprime
      if (e.code === 'Space' && (e.target as HTMLElement).matches?.('button')) return
      if (USA.has(e.code)) { e.preventDefault(); this.teclas.add(e.code); return this.pide() }
      if (e.repeat) return
      if (e.code === 'KeyV') this.mirada()
      if (e.code === 'KeyC') this.cambia()
      if (e.code === 'KeyE' && this.fase === 'anda') this.entra(this.modo === 'pie' ? 'auto' : 'pie')
    })
    addEventListener('keyup', e => { this.teclas.delete(e.code); if (this.modo) this.pide() })
    addEventListener('blur', () => this.teclas.clear())
    let dedo = -1, px = 0, py = 0
    lienzo.addEventListener('pointerdown', e => { if (this.modo && dedo < 0) { dedo = e.pointerId; px = e.clientX; py = e.clientY; lienzo.setPointerCapture(dedo) } })
    lienzo.addEventListener('pointermove', e => {
      if (e.pointerId !== dedo || !this.modo) return
      const k = e.pointerType === 'touch' ? .006 : .0045
      this.mira -= (e.clientX - px) * k; this.sube = clamp(this.sube - (e.clientY - py) * k, this.ojos ? -1.2 : -1.1, this.ojos ? 1.3 : .75)
      px = e.clientX; py = e.clientY; this.suelto = 2.2
      this.pide()
    })
    for (const k of ['pointerup', 'pointercancel'] as const) lienzo.addEventListener(k, e => { if (e.pointerId === dedo) dedo = -1 })
    lienzo.addEventListener('wheel', e => { if (this.modo) { e.preventDefault(); this.lejos = clamp(this.lejos * Math.exp(e.deltaY * .0012), .55, 3.2); this.pide() } }, { passive: false })
    const base = $('#palanca'), bola = base.firstElementChild as HTMLElement
    let pulgar = -1
    this.suelta = () => { dedo = pulgar = -1; this.palanca.x = this.palanca.y = 0; bola.style.transform = '' }
    const jala = (e: PointerEvent) => {
      const r = base.getBoundingClientRect(), R = r.width / 2
      if (!R) return
      const x = (e.clientX - r.x - R) / R, y = (r.y + R - e.clientY) / R, l = Math.max(1, Math.hypot(x, y))
      this.palanca.x = x / l; this.palanca.y = y / l
      bola.style.transform = `translate(${this.palanca.x * R * .6}px, ${-this.palanca.y * R * .6}px)`
      this.pide()
    }
    base.onpointerdown = e => { if (pulgar < 0) { pulgar = e.pointerId; base.setPointerCapture(pulgar); jala(e) } }
    base.onpointermove = e => { if (e.pointerId === pulgar) jala(e) }
    base.onpointerup = base.onpointercancel = e => { if (e.pointerId === pulgar) { pulgar = -1; this.palanca.x = this.palanca.y = 0; bola.style.transform = ''; this.pide() } }
    document.body.classList.toggle('tactil', movil)
  }
}
