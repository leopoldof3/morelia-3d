import * as THREE from 'three'
import { materialCalle } from './centro'
import { alturaPlana, azar, type Malla } from './datos'
import { arboleda } from './arboles'
import { leeModelo } from './recursos'

/** Centro del conjunto y rumbo del camellón, en metros. */
const X = 2485, Y = -625.86, RUMBO = Math.atan2(-4.2, 20.5)
/** Fuerza de la luz que lo alumbra de noche. */
const REFLECTOR = 0.5
/** Desde aquí se pide el modelo: más lejos mide menos de diez pixeles. */
const PIDE = 2000
/** Media anchura del arriate a lo largo del camellón: angosto junto a la caja de agua y en punta hacia el oriente. */
const PERFIL: [number, number][] = [[-9.6, 0], [-9.45, 1.4], [-9, 2.2], [-8, 2.7], [-5, 2.95], [4, 2.95], [7, 2.7], [9.4, 2.15], [11.2, 1.5], [12.4, 0.8], [12.9, 0]]

/** Monumento a Los Constructores, modelado en Blender, sobre el arriate del camellón de Acueducto. */
export class Constructores {
  grupo = new THREE.Group()
  private noche = { value: 0 }
  private piezas = new Set<THREE.MeshStandardMaterial>()
  private cerca: THREE.Object3D | null = null; private lejos: THREE.Object3D | null = null
  private pedido = false; private base = new THREE.Group()
  constructor(relieve: Malla, hojas: THREE.Material, private cambio: () => void) {
    const c = Math.cos(RUMBO), s = Math.sin(RUMBO)
    /** De metros sobre el camellón (u a lo largo, v a la izquierda) a la escena. */
    const en = (u: number, v: number, sube: number) => { const x = X + c * u - s * v, y = Y + s * u + c * v; return new THREE.Vector3(x, alturaPlana(relieve, x, y) + sube, -y) }
    const orilla = [...PERFIL, ...PERFIL.slice(1, -1).reverse().map(([u, w]) => [u, -w])].map(([u, w]) => new THREE.Vector2(u, w))
    const curva = new THREE.SplineCurve([...orilla, orilla[0]]).getSpacedPoints(96).slice(0, -1), n = curva.length
    const fuera = curva.map((p, i) => { const a = curva[(i + n - 1) % n], b = curva[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y); return [p.x - (b.y - a.y) / l * 0.16, p.y + (b.x - a.x) / l * 0.16] })
    const pos: number[] = [], nor: number[] = [], capa: number[] = []
    const tri = (k: number, normal: number[], ...v: THREE.Vector3[]) => { for (const p of v) { pos.push(p.x, p.y, p.z); nor.push(...normal); capa.push(k) } }
    const eje = (u: number) => [u, 0] as const
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = curva[i], b = curva[j], [au, av] = fuera[i], [bu, bv] = fuera[j]
      // Pasto en lomo, bordillo de cantera y su cara hacia la calle
      const A = en(a.x, a.y, 0.24), B = en(b.x, b.y, 0.24), P = en(...eje(a.x), 0.36), Q = en(...eje(b.x), 0.36)
      tri(3, [0, 1, 0], A, Q, B); tri(3, [0, 1, 0], A, P, Q)
      const A1 = en(a.x, a.y, 0.31), B1 = en(b.x, b.y, 0.31), C1 = en(au, av, 0.31), D1 = en(bu, bv, 0.31), C0 = en(au, av, -0.1), D0 = en(bu, bv, -0.1)
      tri(4, [0, 1, 0], A1, B1, D1); tri(4, [0, 1, 0], A1, D1, C1)
      const l = new THREE.Vector3().subVectors(C1, A1).setY(0).normalize(), h = [l.x, 0, l.z], d = [-l.x, 0, -l.z]
      tri(4, h, C1, D1, D0); tri(4, h, C1, D0, C0)
      tri(4, d, A1, en(b.x, b.y, 0.2), B1); tri(4, d, A1, en(a.x, a.y, 0.2), en(b.x, b.y, 0.2))
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute('capa', new THREE.Float32BufferAttribute(capa, 1))
    const suelo = materialCalle(this.noche)
    suelo.side = THREE.DoubleSide
    const cama = new THREE.Mesh(g, suelo)
    cama.receiveShadow = cama.castShadow = true
    this.grupo.add(cama)
    // Setos podados a lo largo de la orilla, sin tapar el monumento
    const r = azar(1785), donde: [number, number, number][] = []
    let previo = new THREE.Vector2(99, 99)
    for (const p of new THREE.SplineCurve([...orilla, orilla[0]]).getSpacedPoints(400)) {
      const q = new THREE.Vector2(p.x * 0.955, p.y * 0.8)
      if (q.distanceTo(previo) < 0.98 || donde.some(([u, v]) => Math.hypot(u - q.x, v - q.y) < 0.8)) continue
      previo = q
      donde.push([q.x, q.y, 0.78 + r() * 0.22])
    }
    this.grupo.add(arboleda(hojas, donde.map(([u, v, e]) => {
      const { x, y, z } = en(u, v, 0.22)
      return { x, y, z, alto: e * 0.92, ancho: 1.08, giro: r() * 6.3, color: new THREE.Color().setHSL(0.235 + r() * 0.05, 0.42 + r() * 0.12, 0.2 + r() * 0.06), especie: 'seto', brillo: 0.3 }
    })))
    this.base.position.copy(en(0, 0, 0.26)); this.base.rotation.y = RUMBO
    this.grupo.add(this.base)
  }
  private pide() {
    leeModelo('./modelos/constructores.glb').then(escena => {
      this.cerca = escena.getObjectByName('monumento') ?? null; this.lejos = escena.getObjectByName('monumento_lejos') ?? null
      for (const o of [this.cerca, this.lejos]) if (o) {
        o.traverse(p => {
          if (!(p instanceof THREE.Mesh)) return
          p.castShadow = p.receiveShadow = true
          // De noche lo bañan los reflectores del arriate: su propio color, encendido
          const m = p.material as THREE.MeshStandardMaterial
          m.emissiveMap = m.map; m.emissive.copy(m.color).multiply(new THREE.Color(1, 0.72, 0.42)); m.emissiveIntensity = this.noche.value * REFLECTOR
          this.piezas.add(m)
        })
        this.base.add(o)
      }
      this.cambio()
    }).catch(e => console.error('Sin el monumento a Los Constructores', e))
  }
  /** Pide el monumento al acercarse. El modelo ligero releva al completo cuando la cámara se aleja. */
  mira(camara: THREE.Vector3) {
    const d = Math.hypot(camara.x - X, camara.z + Y), cerca = d < 170
    this.grupo.visible = d < 4000
    if (!this.pedido && d < PIDE) { this.pedido = true; this.pide() }
    if (this.cerca) this.cerca.visible = cerca || !this.lejos
    if (this.lejos) this.lejos.visible = !cerca || !this.cerca
  }
  alumbra(v: number) {
    this.noche.value = v
    for (const m of this.piezas) m.emissiveIntensity = v * REFLECTOR
  }
}
