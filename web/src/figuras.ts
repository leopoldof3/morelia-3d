import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Cómo toma color cada parte: fijo, tinte de la instancia y luz. */
const enum P { fijo, tinte, faro }

/** Une piezas de una figura que mira hacia +x. */
class Figura {
  piezas: THREE.BufferGeometry[] = []
  add(g: THREE.BufferGeometry, color: string, parte = P.fijo) {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    const n = g.attributes.position.count, k = new THREE.Color(color).toArray()
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => k).flat(), 3))
    g.setAttribute('parte', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => parte), 1))
    this.piezas.push(g)
    return this
  }
  caja(l: number, h: number, w: number, x: number, y: number, z: number, color: string, parte = P.fijo) {
    return this.add(new THREE.BoxGeometry(l, h, w).translate(x, y, z), color, parte)
  }
  fin() { return mergeGeometries(this.piezas) }
}

const LLANTA = '#1c1b1c', BLANCO = '#ffffff'

function farol() {
  const f = new Figura(), H = '#2f3733'
  f.add(new THREE.CylinderGeometry(0.13, 0.19, 0.5, 8).translate(0, 0.25, 0), H).add(new THREE.CylinderGeometry(0.045, 0.075, 3.1, 7).translate(0, 2, 0), H)
  f.add(new THREE.CylinderGeometry(0.2, 0.12, 0.44, 6).translate(0, 3.8, 0), '#f6e6c4', P.faro).add(new THREE.CylinderGeometry(0.03, 0.26, 0.2, 6).translate(0, 4.12, 0), H).add(new THREE.CylinderGeometry(0.13, 0.05, 0.08, 6).translate(0, 3.55, 0), H)
  return f.fin()
}
/** Poste de avenida con dos brazos, sin foco hacia arriba. */
function luminaria() {
  const f = new Figura(), H = '#c9cdce'
  f.add(new THREE.CylinderGeometry(0.07, 0.13, 9, 7).translate(0, 4.5, 0), H).caja(0.4, 0.5, 0.4, 0, 0.1, 0, '#bdb7ab')
  for (const s of [-1, 1]) f.add(new THREE.CylinderGeometry(0.04, 0.05, 1.9, 5).rotateZ(-s * 1.25).translate(s * 0.9, 9.2, 0), H).caja(0.8, 0.12, 0.3, s * 2, 9.5, 0, '#8f9496').caja(0.6, 0.05, 0.24, s * 2, 9.42, 0, '#fff1cf', P.faro)
  return f.fin()
}
function banca() {
  const f = new Figura(), H = '#2f3a35'
  for (let i = 0; i < 4; i++) {
    f.caja(.105, .054, 1.7, -.17 + i * .116, .45, 0, H)
    f.caja(.056, .085, 1.7, -.24 - .014 * i, .55 + .108 * i, 0, H)
  }
  for (const s of [-.78,.78]) f.caja(.07, .52, .07, -.245, .68, s, H)
  for (const s of [-0.78, 0.78]) f.caja(0.46, 0.44, 0.07, 0, 0.22, s, H).caja(0.4, 0.05, 0.06, 0, 0.68, s, H)
  return f.fin()
}
function mesa() {
  const f = new Figura()
  f.add(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10).translate(0, 0.74, 0), '#e9dfd0').add(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 5).translate(0, 1.2, 0), '#d8d4cb')
  f.add(new THREE.ConeGeometry(1.45, 0.5, 8).translate(0, 2.45, 0), BLANCO, P.tinte)
  for (const s of [-1, 1]) f.caja(0.4, 0.04, 0.4, s * 0.85, 0.46, 0, '#5a4334').caja(0.04, 0.45, 0.4, s * 1.04, 0.68, 0, '#5a4334').caja(0.34, 0.44, 0.34, s * 0.85, 0.22, 0, '#493628')
  return f.fin()
}
function semaforo() {
  const f = new Figura(), H = '#3c4240'
  f.add(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 7).translate(0, 1.8, 0), H).caja(0.2, 0.92, 0.3, -0.05, 3.3, 0, '#22262a')
  return f.fin()
}
function carrito() {
  const f = new Figura()
  f.caja(1.5, 0.6, 0.8, 0, 0.78, 0, BLANCO, P.tinte).caja(1.6, 0.06, 0.9, 0, 1.1, 0, '#efe9dd')
  for (let k = 0; k < 6; k++) f.caja(0.18, 0.16, 0.22, -0.6 + k * 0.24, 1.2, (k % 2 - 0.5) * 0.36, ['#e3a83c', '#cf4c3c', '#7ea64a', '#f0d163', '#d96c86', '#e8843a'][k])
  for (const s of [-1, 1]) f.add(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10).rotateX(Math.PI / 2).translate(-0.3, 0.28, s * 0.44), LLANTA)
  f.caja(0.06, 0.5, 0.06, 0.6, 0.25, 0, '#55585a').caja(0.04, 1.3, 0.04, 0, 1.7, 0, '#d8d4cb').add(new THREE.ConeGeometry(1.25, 0.42, 8).translate(0, 2.4, 0), BLANCO, P.tinte)
  return f.fin()
}
function globos() {
  const f = new Figura(), C = ['#e0403a', '#f2c230', '#3b7ecb', '#e86ba5', '#4aa862', '#f08a34', '#8a5bc2', '#5cc3cf']
  f.add(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 4).translate(0.25, 1.7, 0), '#e8e4da')
  for (let k = 0; k < 18; k++) {
    const a = k * 2.4, r = 0.18 + 0.2 * Math.sqrt(k)
    f.add(new THREE.SphereGeometry(0.21, 7, 6).scale(1, 1.2, 1).translate(0.25 + Math.cos(a) * r, 2.7 + Math.sin(k * 1.7) * 0.42, Math.sin(a) * r), C[k % C.length])
  }
  return f.fin()
}
function kiosco() {
  const f = new Figura(), K = '#d9b4a2', H = '#3b4a43', oct = Math.PI / 8
  f.add(new THREE.CylinderGeometry(4.6, 4.8, 1.3, 8).rotateY(oct).translate(0, 0.65, 0), K).add(new THREE.CylinderGeometry(4.8, 4.8, 0.14, 8).rotateY(oct).translate(0, 1.36, 0), '#e8d0c2')
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, bronce = '#a1895c'
    const tramo = (g: THREE.BufferGeometry, y: number, d: number, t: number, color: string) =>
      f.add(g.translate(d, y, t).rotateY(a), color)
    tramo(new THREE.CylinderGeometry(.085,.13,3.6,8).rotateY(oct).translate(0,0,1.6), 3.2, 3.87, 0, H)
    for (const y of [1.52, 2.33, 4.45, 4.9]) tramo(new THREE.CylinderGeometry(.19,.19,.14,8), y, 3.87, 1.6, bronce)
    if (k !== 6) {
      for (const y of [1.62, 2.3]) tramo(new THREE.BoxGeometry(.06,.07,3.2), y, 3.87, 0, H)
      for (let j = -6; j <= 6; j++) tramo(new THREE.BoxGeometry(.035,.75,.035), 1.95, 3.87, j * .24, H)
    }
    for (const signo of [-1, 1]) {
      tramo(new THREE.TorusGeometry(.45,.035,4,12).rotateY(Math.PI/2), 4.42, 3.87, signo * 1.07, H)
      tramo(new THREE.BoxGeometry(.07,.07,1.6).rotateX(-signo * .74), 4.38, 3.87, signo * 1.02, H)
    }
    tramo(new THREE.BoxGeometry(.08,.14,3.75), 5.23, 4.46, 0, H)
    tramo(new THREE.BoxGeometry(3.91,.065,.075).rotateZ(-.41).rotateY(oct), 6.03, 3.1, -1.28, bronce)
    tramo(new THREE.SphereGeometry(.15,8,6), 4.67, 3.9, 0, '#ffdfac')
  }
  f.add(new THREE.CylinderGeometry(4.85, 4.85, .14, 8).rotateY(oct).translate(0, 4.93, 0), H)
  f.add(new THREE.CylinderGeometry(4.75, 4.75, 0.35, 8).rotateY(oct).translate(0, 5.1, 0), '#e6ddcf').add(new THREE.CylinderGeometry(1.6, 5.1, 1.5, 8).rotateY(oct).translate(0, 6, 0), '#7b4a3e')
  f.add(new THREE.CylinderGeometry(1.3, 1.3, 0.7, 8).rotateY(oct).translate(0, 7.05, 0), '#e6ddcf').add(new THREE.ConeGeometry(1.75, 1.1, 8).rotateY(oct).translate(0, 7.9, 0), '#7b4a3e').add(new THREE.CylinderGeometry(0.03, 0.05, 1, 5).translate(0, 8.8, 0), H)
  for (let k = 0; k < 4; k++) f.caja(0.42, 0.33 * (4 - k), 2.2, 0, 0.165 * (4 - k), 4.75 + k * 0.4, K)
  return f.fin()
}
function parada() {
  const f = new Figura(), H = '#4a5254'
  for (const s of [-1.6, 1.6]) f.caja(0.08, 2.5, 0.08, -0.6, 1.25, s, H)
  f.caja(1.6, 0.08, 3.8, 0, 2.52, 0, '#c9ccc9').caja(0.04, 1.6, 3.2, -0.6, 1.4, 0, '#9fb6bd').caja(0.4, 0.06, 2.6, -0.3, 0.48, 0, H)
  return f.fin()
}

export const FORMAS = {
  farol, luminaria, banca, mesa, semaforo, carrito, globos, kiosco, parada,
}
export type Forma = keyof typeof FORMAS

/** Un solo material para todas las figuras. */
export function materialFigura(noche: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true })
  m.onBeforeCompile = s => {
    s.uniforms.noche = noche
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float parte; attribute vec3 tinte;
      varying float vLuz;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        if (parte > .5 && parte < 1.5) vColor.rgb *= tinte;
        vLuz = step(1.5, parte);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float noche;\nvarying float vLuz;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.92, .14, vLuz);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLuz * noche * diffuseColor.rgb * 2.2 + diffuseColor.rgb * vec3(1., .62, .3) * noche * .14;')
  }
  return m
}

/** Grupo de figuras iguales que se reescribe por cuadro o cuando cambia la zona visible. */
export class Tropa {
  readonly grupo: THREE.InstancedMesh
  private matriz: Float32Array; private tinte: Float32Array
  n = 0
  constructor(forma: Forma, material: THREE.Material, private tope: number, fija: boolean) {
    const g = FORMAS[forma](), malla = this.grupo = new THREE.InstancedMesh(g, material, tope), uso = fija ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage
    this.matriz = malla.instanceMatrix.array as Float32Array; this.tinte = new Float32Array(tope * 3)
    malla.instanceMatrix.setUsage(uso)
    g.setAttribute('tinte', new THREE.InstancedBufferAttribute(this.tinte, 3).setUsage(uso))
    malla.frustumCulled = false
    malla.castShadow = fija
    malla.receiveShadow = true
    malla.renderOrder = 1
  }
  limpia() { this.n = 0 }
  pon(x: number, y: number, z: number, giro: number, cabeceo: number, esc: number, color: THREE.Color) {
    if (this.n >= this.tope) return
    const i = this.n++, m = this.matriz, k = i * 16, c = Math.cos(giro), s = Math.sin(giro), a = Math.cos(cabeceo) * esc, b = Math.sin(cabeceo) * esc
    m[k] = c * a; m[k + 1] = b; m[k + 2] = -s * a; m[k + 3] = 0
    m[k + 4] = -c * b; m[k + 5] = a; m[k + 6] = s * b; m[k + 7] = 0
    m[k + 8] = s * esc; m[k + 9] = 0; m[k + 10] = c * esc; m[k + 11] = 0
    m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1
    this.tinte[i * 3] = color.r; this.tinte[i * 3 + 1] = color.g; this.tinte[i * 3 + 2] = color.b
  }
  sube() {
    const malla = this.grupo, at = malla.geometry.attributes
    malla.count = this.n
    malla.visible = this.n > 0
    for (const a of [malla.instanceMatrix, at.tinte] as THREE.InstancedBufferAttribute[]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
  }
}
