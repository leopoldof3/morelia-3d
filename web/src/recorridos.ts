import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { giroCorto, type Camara, type Pose } from './camara'
import type { Lugar } from './lugares'

/** `vista` son la distancia y el ángulo de la cámara y la velocidad en m/s. `linea` va en decímetros por diferencias. */
export type Ruta = { id: string; nombre: string; dato: string; modo: 'pie' | 'auto'; vista: [number, number, number]; largo: number; paradas: [string, number][]; linea: number[] }
type Op = { camara: Camara; suelo: (x: number, y: number) => number; pose: (l: Lugar) => Pose; pide: () => void; quieto: boolean; cambia: () => void; ancho: () => number }
const ESPERA = 6.5, rad = THREE.MathUtils.degToRad
const km = (m: number) => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`

class Traza {
  readonly pts: [number, number][] = []
  private s: number[] = [0]
  private suaves: [number, number][] = []
  readonly paso: number
  constructor(readonly ruta: Ruta) {
    for (let i = 0, x = 0, y = 0; i < ruta.linea.length; i += 2) this.pts.push([(x += ruta.linea[i]) / 10, (y += ruta.linea[i + 1]) / 10])
    this.pts.forEach((p, i) => { if (i) this.s.push(this.s[i - 1] + Math.hypot(p[0] - this.pts[i - 1][0], p[1] - this.pts[i - 1][1])) })
    // La cámara sigue una versión sin esquinas de la calle
    this.paso = Math.max(4, this.largo / 1500)
    const n = Math.ceil(this.largo / this.paso), crudos = Array.from({ length: n + 1 }, (_, i) => this.crudo(i * this.paso))
    const r = Math.max(2, Math.round(ruta.vista[0] / 7 / this.paso))
    this.suaves = crudos.map((_, i) => {
      let x = 0, y = 0, w = 0
      const m = Math.min(r * 2, i, n - i)
      for (let k = -m; k <= m; k++) { const g = Math.exp(-((k / r) ** 2)); x += crudos[i + k][0] * g; y += crudos[i + k][1] * g; w += g }
      return [x / w, y / w]
    })
  }
  get largo() { return this.s[this.s.length - 1] }
  crudo(d: number): [number, number] {
    let i = 1
    while (i < this.s.length - 1 && this.s[i] < d) i++
    const a = this.pts[i - 1], b = this.pts[i], q = THREE.MathUtils.clamp((d - this.s[i - 1]) / (this.s[i] - this.s[i - 1] || 1), 0, 1)
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
  }
  en(d: number): [number, number] {
    const q = THREE.MathUtils.clamp(d / this.paso, 0, this.suaves.length - 1), i = Math.min(this.suaves.length - 2, Math.floor(q)), a = this.suaves[i], b = this.suaves[i + 1]
    return [a[0] + (b[0] - a[0]) * (q - i), a[1] + (b[1] - a[1]) * (q - i)]
  }
}

/** Resorte sin rebote: la cámara llega a donde debe sin tirones, aunque el destino salte. */
class Resorte {
  v = 0
  constructor(public x: number) {}
  a(meta: number, tarda: number, dt: number) {
    const w = 2 / tarda, k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k ** 3), c = this.x - meta, t = (this.v + w * c) * dt
    this.v = (this.v - w * t) * e
    return this.x = meta + (c + t) * e
  }
}

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!

export class Recorridos {
  readonly grupo = new THREE.Group()
  private traza: Traza | null = null
  private s = 0
  /** Parada donde está o, si va en camino, la que sigue. */
  private k = 0
  private espera = 0
  private corre = false
  private rapidez = 1
  private r: Record<'x' | 'y' | 'z' | 'd' | 'rumbo' | 'cenit', Resorte> | null = null
  private antes = 0
  private dicho = ''
  private lineas: LineMaterial[]
  private punto = $('#aqui')

  constructor(readonly rutas: Ruta[], private lugares: Lugar[], private op: Op) {
    this.lineas = [['#fff7ee', 8], ['#e2552c', 4.6]].map(([color, linewidth]) => new LineMaterial({ color: color as string, linewidth: linewidth as number, transparent: true, depthWrite: false, fog: false, toneMapped: false }))
    for (const r of rutas) {
      const b = document.createElement('button'), n = r.paradas.length
      const minutos = Math.round((r.largo / r.vista[2] + n * ESPERA) / 60)
      for (const [e, t] of [['strong', r.nombre], ['span', r.dato], ['small', `${km(r.largo)} ${r.modo === 'pie' ? 'a pie' : 'en auto'} · ${n} paradas · ${minutos} min`]]) b.append(Object.assign(document.createElement(e), { textContent: t }))
      b.onclick = () => this.abre(r.id)
      $('#rutas').append(b)
    }
    $('#pausa').onclick = () => this.anda(!this.corre)
    $('#previa').onclick = () => this.salta(this.k - 1)
    $('#siguiente').onclick = () => this.salta(this.espera > 0 ? this.k + 1 : this.k)
    $('#salir').onclick = () => this.cierra()
    $('#rapidez').onclick = () => { this.rapidez = this.rapidez === 1 ? 2 : this.rapidez === 2 ? 4 : 1; $('#rapidez').textContent = `${this.rapidez}×` }
    const barra = $<HTMLInputElement>('#avance')
    barra.oninput = () => { if (!this.traza) return; this.s = +barra.value / 1000 * this.traza.largo; this.espera = 0; this.k = this.proxima(); this.dice(); this.op.pide() }
  }
  get activa() { return this.traza?.ruta ?? null }
  get andando() { return this.corre }
  /** Número de cada parada, para las etiquetas del mapa. */
  numero(id: string) { return this.traza ? this.traza.ruta.paradas.findIndex(p => p[0] === id) + 1 : 0 }
  private proxima() { const i = this.traza!.ruta.paradas.findIndex(p => p[1] > this.s + 1); return i < 0 ? this.traza!.ruta.paradas.length - 1 : i }

  abre(id: string) {
    const ruta = this.rutas.find(r => r.id === id)
    if (!ruta) return false
    this.limpia()
    const t = this.traza = new Traza(ruta), p: number[] = []
    const n = Math.ceil(t.largo / 7)
    for (let i = 0; i <= n; i++) { const [x, y] = t.crudo(t.largo * i / n); p.push(x, this.op.suelo(x, y) + 0.9, -y) }
    const g = new LineGeometry().setPositions(p)
    this.lineas.forEach((m, i) => { const l = new Line2(g, m); l.renderOrder = 20 + i; l.frustumCulled = false; this.grupo.add(l) })
    document.body.classList.add('en-recorrido')
    $('#reproductor').hidden = false
    $('#ruta').textContent = ruta.nombre
    $('#marcas').replaceChildren(...ruta.paradas.map(([, d]) => { const m = document.createElement('i'); m.style.left = `${d / t.largo * 100}%`; return m }))
    history.replaceState(null, '', `#recorrido-${id}`)
    this.op.cambia()
    this.corre = true
    this.salta(0)
    return true
  }
  cierra() {
    if (!this.traza) return
    this.limpia()
    document.body.classList.remove('en-recorrido')
    $('#reproductor').hidden = true
    history.replaceState(null, '', location.pathname + location.search)
    this.op.cambia()
    this.op.pide()
  }
  private limpia() {
    ;(this.grupo.children[0] as Line2 | undefined)?.geometry.dispose()
    this.grupo.clear()
    this.traza = null
    this.corre = false
    this.r = null
    this.dicho = ''
  }
  anda(si: boolean) {
    if (!this.traza) return
    const u = this.traza.ruta.paradas
    // Al final, volver a tocar reproducir empieza de nuevo
    if (si && !this.corre && this.espera <= 0 && this.k === u.length - 1 && this.s >= u[this.k][1]) return this.corre = true, this.salta(0)
    this.corre = si
    this.r = null
    this.antes = 0
    this.boton()
    this.op.pide()
  }
  salta(k: number) {
    if (!this.traza) return
    const u = this.traza.ruta.paradas
    this.k = THREE.MathUtils.clamp(k, 0, u.length - 1)
    this.s = u[this.k][1]
    this.espera = ESPERA
    this.dice()
    this.boton()
    const l = this.lugar(this.k)
    this.r = null
    this.antes = 0
    this.op.camara.ve(this.op.pose(l))
    this.op.pide()
  }
  private lugar(k: number) { return this.lugares.find(l => l.id === this.traza!.ruta.paradas[k][0])! }
  private boton() {
    $('#pausa').classList.toggle('andando', this.corre)
    $('#pausa').setAttribute('aria-label', this.corre ? 'Pausar' : 'Reproducir')
  }
  /** Texto de la parada o de lo que viene. Solo toca la página cuando cambia. */
  private dice() {
    const t = this.traza!, u = t.ruta.paradas, l = this.lugar(this.k), enParada = this.espera > 0 || this.s >= u[this.k][1]
    const falta = Math.max(10, Math.ceil((u[this.k][1] - this.s) / 50) * 50)
    const clave = `${this.k}${enParada}${falta}`
    $<HTMLInputElement>('#avance').value = String(Math.round(this.s / t.largo * 1000))
    $('#reproductor').style.setProperty('--avance', `${this.s / t.largo * 100}%`)
    if (clave === this.dicho) return
    this.dicho = clave
    $('#donde').textContent = enParada ? `Parada ${this.k + 1} de ${u.length}` : `Sigue a ${km(falta)}`
    $('#parada').textContent = l.nombre
    $('#dato').textContent = l.dato
  }

  /** Avanza el recorrido. Va después de las animaciones de cámara. */
  paso(ahora: number) {
    const t = this.traza
    if (!t) { this.punto.hidden = true; return }
    const { camara, suelo, quieto } = this.op, dt = this.antes ? Math.min(0.1, (ahora - this.antes) / 1000) : 0
    this.antes = this.corre ? ahora : 0
    if (this.corre) {
      this.op.pide()
      const u = t.ruta.paradas, [lejos, cenit, rapidez] = t.ruta.vista
      // El vuelo a una parada termina antes de que corra su tiempo
      if (this.espera > 0) {
        if (!camara.destino) this.espera -= dt * Math.sqrt(this.rapidez)
        if (this.espera <= 0) {
          if (this.k === u.length - 1 && t.largo - this.s < 60) { this.corre = false; this.boton(); this.dice(); return }
          if (quieto && this.k < u.length - 1) { this.salta(this.k + 1); return }
          this.k = Math.min(this.k + 1, u.length - 1)
        }
      } else {
        const falta = u[this.k][1] - this.s, v = rapidez * this.rapidez
        // En una vuelta completa se cierra el anillo después de la última parada
        if (falta > 0) {
          this.s += Math.min(falta, v * dt * THREE.MathUtils.clamp(falta / (v * 1.1), 0.3, 1))
          if (this.s >= u[this.k][1] - 0.01) this.espera = ESPERA
        } else {
          this.s = Math.min(t.largo, this.s + v * dt)
          if (this.s === t.largo) { this.corre = false; this.boton() }
        }
      }
      if (!camara.destino) {
        const p = camara.pose
        if (!this.r) this.r = { x: new Resorte(p.o.x), y: new Resorte(p.o.y), z: new Resorte(p.o.z), d: new Resorte(Math.log(p.d)), rumbo: new Resorte(p.rumbo), cenit: new Resorte(p.cenit) }
        const r = this.r
        let meta: Pose, tarda = 1.1
        if (this.espera > 0) {
          meta = this.op.pose(this.lugar(this.k))
          meta.rumbo += (ESPERA - this.espera) * 0.035
          tarda = 1.5
        } else {
          const l = lejos * 0.35, [x, y] = t.en(this.s + l * 0.6), a = t.en(this.s - l * 0.5), b = t.en(this.s + l * 1.6)
          meta = { o: new THREE.Vector3(x, suelo(x, y) + 2, -y), d: lejos * this.op.ancho(), rumbo: Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI, cenit: rad(cenit) }
        }
        if (camara.plano) { meta.rumbo = p.rumbo; meta.cenit = 0; meta.d *= this.espera > 0 ? 1.3 : 2 }
        tarda /= Math.sqrt(this.rapidez)
        camara.pon({
          o: new THREE.Vector3(r.x.a(meta.o.x, tarda, dt), r.y.a(meta.o.y, tarda, dt), r.z.a(meta.o.z, tarda, dt)),
          d: Math.exp(r.d.a(Math.log(meta.d), tarda, dt)), rumbo: r.rumbo.a(giroCorto(r.rumbo.x, meta.rumbo), tarda * 1.4, dt), cenit: r.cenit.a(meta.cenit, tarda, dt),
        })
      }
      this.dice()
    }
    // De lejos o en plano la ruta se ve encima de todo
    const encima = camara.plano || camara.distancia > 700
    for (const m of this.lineas) if (m.depthTest === encima) { m.depthTest = !encima; m.needsUpdate = true }
  }
  private v = new THREE.Vector3()
  /** Punto de la ruta en la pantalla, después de mover la cámara. */
  marca(camera: THREE.Camera) {
    if (!this.traza) return
    const [x, y] = this.traza.crudo(this.s), v = this.v.set(x, this.op.suelo(x, y) + 1, -y).project(camera)
    this.punto.hidden = v.z > 1
    this.punto.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -50%)`
  }
}
