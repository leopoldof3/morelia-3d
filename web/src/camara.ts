import * as THREE from 'three'
import type { MapControls } from 'three/addons/controls/MapControls.js'

/** Desde dónde se mira: punto en el mundo, distancia en metros, rumbo de la cámara desde el norte y ángulo desde el cenit, en radianes. */
export type Pose = { o: THREE.Vector3; d: number; rumbo: number; cenit: number }
export const FOV = 42
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2)), PLANA = 6, CENIT = 0.001
const suave = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
export const giroCorto = (a: number, b: number) => a + THREE.MathUtils.euclideanModulo(b - a + Math.PI, Math.PI * 2) - Math.PI

/** Cámara del mapa. En 2D mira desde arriba y se aleja mientras cierra el ángulo: la perspectiva casi desaparece y la ciudad queda como plano. */
export class Camara {
  plano = false
  private a = 0
  private pliegue: { t0: number; de: number } | null = null
  private vuelo: { t0: number; dur: number; de: Pose; a: Pose; salto: number } | null = null
  private inclinacion = THREE.MathUtils.degToRad(66)
  constructor(private camera: THREE.PerspectiveCamera, private controls: MapControls, private pide: () => void, private quieto: boolean) { this.limites() }

  /** Cuánto más lejos está la cámara de lo que aparenta. */
  get razon() { return PLANA ** this.a }
  get distancia() { return this.camera.position.distanceTo(this.controls.target) / this.razon }
  /** De 0 en perspectiva a 1 en plano. */
  get aplanado() { return this.a }
  get destino() { return this.vuelo && { o: this.vuelo.a.o, d: this.vuelo.a.d } }
  get enCamino() { return !!this.vuelo || !!this.pliegue }
  get pose(): Pose {
    const v = this.camera.position.clone().sub(this.controls.target), d = v.length()
    return { o: this.controls.target.clone(), d: d / this.razon, rumbo: Math.atan2(v.x, -v.z), cenit: d ? Math.acos(THREE.MathUtils.clamp(v.y / d, -1, 1)) : this.inclinacion }
  }
  /** Dónde estaría la cámara con el ángulo normal. Sirve para decidir detalle. */
  aparente(v: THREE.Vector3) { return v.copy(this.camera.position).sub(this.controls.target).divideScalar(this.razon).add(this.controls.target) }

  pon({ o, d, rumbo, cenit }: Pose) {
    if (this.a === 1) cenit = CENIT
    const r = d * this.razon, s = Math.sin(Math.max(cenit, CENIT)) * r
    this.controls.target.copy(o)
    this.camera.position.set(o.x + Math.sin(rumbo) * s, o.y + Math.cos(cenit) * r, o.z - Math.cos(rumbo) * s)
    this.limites()
  }
  private limites() {
    const c = this.controls
    c.minDistance = 6 * this.razon; c.maxDistance = 16000 * this.razon
    c.minPolarAngle = this.a === 1 ? CENIT : 0
    c.maxPolarAngle = this.a === 1 ? CENIT : 1.52
  }

  /** Vuela a otra pose. Lo que no se diga se queda como está. */
  ve(p: Partial<Pose>, dur?: number, directo = this.quieto) {
    const de = this.pose, a = { ...de, ...p }, lejos = a.o.distanceTo(de.o)
    a.d = THREE.MathUtils.clamp(a.d, 6, 15900)
    if (this.plano) a.cenit = CENIT
    a.rumbo = giroCorto(de.rumbo, a.rumbo)
    if (directo) { this.vuelo = null; this.pon(a) }
    else this.vuelo = { t0: performance.now(), dur: dur ?? 1400 + Math.min(2200, lejos), de, a, salto: lejos * 0.3 }
    this.pide()
  }
  /** Deja de volar. Si apenas está cambiando entre 2D y 3D, termina de inclinarse donde va. */
  suelta() {
    const v = this.vuelo, p = this.pliegue, de = this.pose, ahora = performance.now()
    this.vuelo = v && p ? { t0: ahora, dur: Math.max(1, 900 - ahora + p.t0), de, a: { ...de, cenit: v.a.cenit }, salto: 0 } : null
  }

  aplana(si: boolean, directo = this.quieto, mueve = true) {
    if (si === this.plano) return
    // A medio vuelo se conserva el destino: solo cambia el ángulo con el que llega
    const p = this.vuelo?.a ?? this.pose
    this.plano = si
    if (si) this.inclinacion = THREE.MathUtils.clamp(p.cenit, 0.6, 1.35)
    if (directo) { this.a = si ? 1 : 0; this.pliegue = null; this.lente() } else this.pliegue = { t0: performance.now(), de: this.a }
    if (mueve) this.ve({ ...p, cenit: si ? CENIT : this.inclinacion, d: si ? p.d * 1.1 : p.d / 1.1 }, this.vuelo ? undefined : 900, directo)
    else if (this.vuelo) this.vuelo.a.cenit = si ? CENIT : this.inclinacion
    this.pide()
  }
  private lente() {
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(TAN / this.razon))
    this.camera.updateProjectionMatrix()
  }

  /** Avanza las animaciones de cámara. */
  paso(ahora: number) {
    if (this.pliegue) {
      const p = this.pose, t = THREE.MathUtils.clamp((ahora - this.pliegue.t0) / 900, 0, 1), fin = this.plano ? 1 : 0
      this.a = t === 1 ? fin : this.pliegue.de + (fin - this.pliegue.de) * suave(t)
      if (t === 1) this.pliegue = null
      this.lente()
      this.pon(p)
      this.pide()
    }
    if (this.vuelo) {
      const { t0, dur, de, a, salto } = this.vuelo, t = THREE.MathUtils.clamp((ahora - t0) / dur, 0, 1), e = suave(t)
      this.pon({ o: de.o.clone().lerp(a.o, e), d: de.d * (a.d / de.d) ** e + Math.sin(Math.PI * e) * salto, rumbo: de.rumbo + (a.rumbo - de.rumbo) * e, cenit: de.cenit + (a.cenit - de.cenit) * e })
      if (t === 1) this.vuelo = null
      this.pide()
    }
  }
}
