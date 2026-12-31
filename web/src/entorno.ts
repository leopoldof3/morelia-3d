import * as THREE from 'three'
import type { Ambiente } from './cielo'

const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722

/** Luz ambiente y reflejos tomados del mismo cielo que se ve. Conserva la intensidad que cada hora tiene en su paleta. */
export class Entorno {
  private pmrem: THREE.PMREMGenerator
  private escena = new THREE.Scene()
  private bola: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private hecho: THREE.WebGLRenderTarget | null = null
  private antes = new THREE.Vector3(9, 9, 9); private tono = [0, 0, 0]
  /** `salto`: radianes que se mueve el sol antes de rehacerlo. */
  constructor(renderer: THREE.WebGLRenderer, private destino: THREE.Scene, cielo: THREE.ShaderMaterial, private salto: number) {
    this.pmrem = new THREE.PMREMGenerator(renderer)
    // El disco del sol ya alumbra como luz direccional; aquí solo daría chispas
    const m = cielo.clone()
    m.uniforms.disco.value = 0
    this.bola = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), m)
    this.escena.add(this.bola)
  }
  /** Rehace el entorno si la luz cambió lo suficiente. */
  pon(v: Ambiente, forzar = false) {
    // De noche la luna no se mueve, pero la paleta sigue oscureciendo
    const tono = [lum(v.cielo) * v.ambiente, lum(v.alto), lum(v.bajo)]
    if (!forzar && this.antes.angleTo(v.sol) < this.salto && tono.every((t, i) => Math.abs(t - this.tono[i]) <= 1.4 * this.salto * this.tono[i])) return
    this.antes.copy(v.sol); this.tono = tono
    const u = this.bola.material.uniforms
    for (const k of ['nube', 'sol'] as const) u[k].value.copy(v[k])
    // El azul que se ve en el cielo teñiría de más las sombras: se acerca al tono de la paleta, con el mismo brillo
    const [alto, bajo] = ([['alto', 0.68], ['bajo', 0.4]] as const).map(([k, q]) => u[k].value.copy(v[k]).lerp(new THREE.Color().copy(v.cielo).multiplyScalar(lum(v[k]) / lum(v.cielo)), q) as THREE.Color)
    u.brillo.value.copy(v.brillo).multiplyScalar(v.resplandor)
    u.estrellas.value = 0; u.nublado.value = v.nublado
    // Lo que el cielo da a una azotea y a un muro, contra lo que pide la paleta
    let techo = 0, muro = 0
    const c = new THREE.Color()
    for (let i = 0; i < 24; i++) {
      const h = (i + 0.5) / 24, l = lum(c.copy(bajo).lerp(alto, Math.min(1, h * 1.6) ** 0.6))
      techo += l * h / 12
      muro += l * Math.sqrt(1 - h * h) / 24 / 0.7854
    }
    const pide = lum(v.cielo) * v.ambiente / Math.PI, fuerza = THREE.MathUtils.clamp(pide / Math.max((techo + muro) / 2, 0.004), 0.3, 5)
    u.tierra.value.copy(v.tierra).multiplyScalar(v.ambiente / Math.PI / fuerza)
    const nuevo = this.pmrem.fromScene(this.escena, 0, 0.1, 100)
    this.hecho?.dispose()
    this.hecho = nuevo
    this.destino.environment = nuevo.texture
    this.destino.environmentIntensity = fuerza
  }
}
