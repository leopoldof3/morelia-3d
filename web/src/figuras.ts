import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { VEHICULOS } from './vehiculos'

/** Cómo toma color cada parte: fijo, tinte de la instancia, pantalón, piel, pelo, luz blanca, luz roja y, en los vehículos, vidrio, metal, llanta, plástico, pintura y lámina blanca. */
const enum P { fijo, tinte, pantalon, piel, pelo, faro, calavera, vidrio, metal, llanta, plastico, pintura, lamina }

/** Une piezas de una figura que mira hacia +x. `balanceo` y `pivote` mueven brazos y piernas al caminar. */
class Figura {
  piezas: THREE.BufferGeometry[] = []
  add(g: THREE.BufferGeometry, color: string, parte = P.fijo, balanceo = 0, pivote = 0) {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    const n = g.attributes.position.count, k = new THREE.Color(color).toArray()
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => k).flat(), 3))
    g.setAttribute('rasgo', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [parte, balanceo, pivote]).flat(), 3))
    this.piezas.push(g)
    return this
  }
  caja(l: number, h: number, w: number, x: number, y: number, z: number, color: string, parte = P.fijo, balanceo = 0, pivote = 0) {
    return this.add(new THREE.BoxGeometry(l, h, w).translate(x, y, z), color, parte, balanceo, pivote)
  }
  /** Caja cuya tapa se encoge: cofres, cabinas, faldas. */
  trapecio(l: number, h: number, w: number, x: number, y: number, z: number, atras: number, adelante: number, lado: number, color: string, parte = P.fijo) {
    const g = new THREE.BoxGeometry(l, h, w), p = g.attributes.position
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) > 0 ? p.getX(i) - adelante : p.getX(i) + atras)
      p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * lado)
    }
    g.computeVertexNormals()
    return this.add(g.translate(x, y, z), color, parte)
  }
  fin() { return mergeGeometries(this.piezas) }
}

const VIDRIO = '#26323a', LLANTA = '#1c1b1c', BLANCO = '#ffffff'
function ruedas(f: Figura, ejes: number[], ancho: number, r = 0.32) {
  for (const x of ejes) for (const s of [-1, 1]) {
    f.add(new THREE.CylinderGeometry(r, r, 0.2, 9).rotateX(Math.PI / 2).translate(x, r, s * (ancho / 2 - 0.08)), LLANTA)
    f.caja(0.26, 0.26, 0.03, x, r, s * (ancho / 2 + 0.03), '#a9adb0')
  }
}
function luces(f: Figura, largo: number, ancho: number, y: number) {
  for (const s of [-1, 1]) {
    f.caja(0.06, 0.14, 0.34, largo / 2, y, s * (ancho / 2 - 0.27), '#f4f1e4', P.faro)
    f.caja(0.06, 0.14, 0.3, -largo / 2, y + 0.06, s * (ancho / 2 - 0.23), '#b3211c', P.calavera)
  }
}
function sedan() {
  const f = new Figura()
  f.caja(4.3, 0.42, 1.72, 0, 0.5, 0, BLANCO, P.tinte).trapecio(4.26, 0.2, 1.7, 0, 0.8, 0, 0.12, 0.25, 0.06, BLANCO, P.tinte)
  f.trapecio(2.5, 0.48, 1.54, -0.2, 1.12, 0, 0.42, 0.62, 0.14, VIDRIO).caja(1.42, 0.05, 1.24, -0.3, 1.38, 0, BLANCO, P.tinte)
  f.caja(4.36, 0.16, 1.5, 0, 0.34, 0, '#2d2e30').caja(0.04, 0.12, 0.5, -2.17, 0.62, 0, '#eceae0')
  luces(f, 4.3, 1.72, 0.66)
  ruedas(f, [-1.32, 1.35], 1.72)
  return f.fin()
}
function compacto() {
  const f = new Figura()
  f.caja(3.7, 0.46, 1.66, 0, 0.53, 0, BLANCO, P.tinte).trapecio(3.66, 0.2, 1.64, 0, 0.85, 0, 0.04, 0.3, 0.05, BLANCO, P.tinte)
  f.trapecio(2.55, 0.52, 1.52, -0.42, 1.2, 0, 0.18, 0.66, 0.12, VIDRIO).caja(1.75, 0.05, 1.28, -0.66, 1.48, 0, BLANCO, P.tinte)
  f.caja(3.76, 0.16, 1.46, 0, 0.36, 0, '#2d2e30').caja(0.04, 0.12, 0.5, -1.87, 0.66, 0, '#eceae0')
  luces(f, 3.7, 1.66, 0.7)
  ruedas(f, [-1.18, 1.18], 1.66)
  return f.fin()
}
function pickup() {
  const f = new Figura()
  f.caja(5.1, 0.5, 1.84, 0, 0.72, 0, BLANCO, P.tinte).trapecio(1.4, 0.18, 1.8, 1.8, 1.05, 0, 0, 0.15, 0.05, BLANCO, P.tinte)
  f.trapecio(2.1, 0.62, 1.68, 0.25, 1.28, 0, 0.16, 0.6, 0.14, VIDRIO).caja(1.36, 0.06, 1.38, 0.04, 1.61, 0, BLANCO, P.tinte)
  for (const s of [-1, 1]) f.caja(1.72, 0.36, 0.08, -1.68, 1.13, s * 0.88, BLANCO, P.tinte)
  f.caja(0.08, 0.36, 1.84, -2.5, 1.13, 0, BLANCO, P.tinte).caja(5.16, 0.16, 1.6, 0, 0.46, 0, '#2d2e30')
  luces(f, 5.1, 1.84, 0.86)
  ruedas(f, [-1.55, 1.6], 1.84, 0.38)
  return f.fin()
}
/** Camioneta colectiva blanca, con la franja del color de su ruta. */
function combi() {
  const f = new Figura()
  f.caja(4.9, 1.0, 1.82, 0, 0.88, 0, '#f1efe9').caja(4.94, 0.26, 1.86, 0, 0.98, 0, BLANCO, P.tinte)
  f.trapecio(4.8, 0.68, 1.76, -0.05, 1.7, 0, 0.08, 0.55, 0.1, VIDRIO).trapecio(4.25, 0.2, 1.62, -0.25, 2.1, 0, 0.1, 0.2, 0.1, '#f1efe9')
  for (const x of [-1.5, -0.5, 0.5]) for (const s of [-1, 1]) f.caja(0.12, 0.7, 0.06, x, 1.7, s * 0.83, '#f1efe9')
  f.caja(0.1, 0.24, 1.1, 1.86, 2.12, 0, BLANCO, P.tinte).caja(4.96, 0.16, 1.6, 0, 0.4, 0, '#2d2e30')
  luces(f, 4.9, 1.82, 0.72)
  ruedas(f, [-1.5, 1.55], 1.82, 0.34)
  return f.fin()
}
function camion() {
  const f = new Figura()
  f.caja(9.6, 1.15, 2.4, 0, 1.0, 0, '#f1efe9').caja(9.64, 0.34, 2.44, 0, 0.98, 0, BLANCO, P.tinte)
  f.caja(9.5, 0.95, 2.36, 0, 2.04, 0, VIDRIO).caja(9.6, 0.36, 2.4, 0, 2.68, 0, BLANCO, P.tinte)
  for (let x = -4; x <= 4; x += 1.6) for (const s of [-1, 1]) f.caja(0.16, 0.96, 0.06, x, 2.04, s * 1.18, '#f1efe9')
  f.caja(2, 0.22, 1.4, -1, 2.94, 0, '#dcdad4').caja(0.05, 0.24, 1.5, 4.82, 2.66, 0, '#ffb347', P.faro)
  luces(f, 9.6, 2.4, 0.8)
  ruedas(f, [-2.9, 3.1], 2.4, 0.48)
  return f.fin()
}
function moto() {
  const f = new Figura()
  for (const x of [-0.62, 0.65]) f.add(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 9).rotateX(Math.PI / 2).translate(x, 0.29, 0), LLANTA)
  f.caja(0.95, 0.24, 0.26, 0, 0.6, 0, BLANCO, P.tinte).caja(0.6, 0.1, 0.26, -0.3, 0.78, 0, LLANTA).caja(0.08, 0.5, 0.6, 0.52, 0.86, 0, '#55585a')
  f.caja(0.08, 0.14, 0.16, 0.66, 0.86, 0, '#f4f1e4', P.faro).caja(0.05, 0.08, 0.14, -0.68, 0.74, 0, '#b3211c', P.calavera)
  f.trapecio(0.3, 0.55, 0.42, -0.12, 1.1, 0, 0.03, 0.03, 0.02, '#3c4a5c').add(new THREE.IcosahedronGeometry(0.17, 1).translate(0, 1.52, 0), BLANCO, P.tinte)
  for (const s of [-1, 1]) f.caja(0.45, 0.13, 0.13, 0.08, 0.8, s * 0.2, '#fff', P.pantalon).caja(0.5, 0.1, 0.1, 0.18, 1.18, s * 0.24, '#3c4a5c')
  return f.fin()
}

function persona(vestido: boolean, sentada = false) {
  const f = new Figura(), C = 0.86
  for (const s of [-1, 1]) {
    if (sentada) f.caja(0.46, 0.15, 0.15, 0.2, 0.5, s * 0.1, BLANCO, P.pantalon).caja(0.14, 0.46, 0.13, 0.4, 0.25, s * 0.1, vestido ? BLANCO : BLANCO, vestido ? P.piel : P.pantalon).caja(0.24, 0.07, 0.1, 0.45, 0.035, s * 0.1, '#2e2826')
    else {
      f.add(new THREE.CylinderGeometry(0.085, 0.06, 0.82, 6).translate(0, 0.46, s * 0.095), BLANCO, vestido ? P.piel : P.pantalon, s * 0.6, C)
      f.caja(0.25, 0.08, 0.1, 0.05, 0.04, s * 0.095, '#2e2826', P.fijo, s * 0.6, C)
    }
  }
  const y = sentada ? 0.52 : C
  if (vestido && !sentada) f.add(new THREE.CylinderGeometry(0.15, 0.25, 0.48, 9).translate(0, C - 0.17, 0), BLANCO, P.pantalon)
  f.add(new THREE.CylinderGeometry(0.2, 0.155, 0.56, 8).scale(0.72, 1, 1).translate(0, y + 0.27, 0), BLANCO, P.tinte)
  f.add(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6).translate(0, y + 0.58, 0), BLANCO, P.piel)
  f.add(new THREE.SphereGeometry(0.115, 8, 6).scale(1, 1.18, 0.92).translate(0.01, y + 0.73, 0), BLANCO, P.piel)
  f.add(new THREE.SphereGeometry(0.128, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 1.15, 0.98).translate(-0.02, y + 0.75, 0), BLANCO, P.pelo)
  if (vestido) f.caja(0.07, 0.3, 0.2, -0.11, y + 0.62, 0, BLANCO, P.pelo)
  for (const s of [-1, 1]) {
    f.add(new THREE.CylinderGeometry(0.05, 0.042, 0.34, 5).translate(0, y + 0.35, s * 0.235), BLANCO, P.tinte, -s * 0.5, y + 0.5)
    f.add(new THREE.CylinderGeometry(0.038, 0.034, 0.28, 5).translate(0.02, y + 0.06, s * 0.24), BLANCO, P.piel, -s * 0.5, y + 0.5)
  }
  return f.fin()
}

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
function fuente() {
  const f = new Figura(), K = '#c4a08f', A = '#50635f'
  f.add(new THREE.CylinderGeometry(2.5, 2.6, 0.6, 8, 1, true).translate(0, 0.3, 0), K).add(new THREE.RingGeometry(2.15, 2.6, 8).rotateX(-Math.PI / 2).translate(0, 0.61, 0), '#e2c2b2')
  f.add(new THREE.CylinderGeometry(2.15, 2.15, 0.02, 8).translate(0, 0.46, 0), A).add(new THREE.CylinderGeometry(0.2, 0.34, 1.6, 8).translate(0, 0.9, 0), K)
  f.add(new THREE.CylinderGeometry(1, 0.35, 0.3, 10).translate(0, 1.6, 0), K).add(new THREE.CylinderGeometry(0.86, 0.86, 0.02, 10).translate(0, 1.76, 0), A).add(new THREE.CylinderGeometry(0.06, 0.16, 0.7, 7).translate(0, 2.05, 0), K)
  for (let k = 0; k < 8; k++) f.add(new THREE.CylinderGeometry(0.02, 0.035, 1.2, 4).rotateZ(0.35).translate(1.13, 1.1, 0).rotateY(k * Math.PI / 4), '#dcebee')
  return f.fin()
}
function estatua() {
  const f = new Figura(), B = '#5a5b4c'
  f.caja(1.7, 0.3, 1.7, 0, 0.15, 0, '#d3ac9a').caja(1.1, 1.6, 1.1, 0, 1.1, 0, '#dcb9a8').caja(1.3, 0.16, 1.3, 0, 1.96, 0, '#e4c8b9')
  for (const s of [-1, 1]) f.add(new THREE.CylinderGeometry(0.13, 0.11, 1, 6).translate(0, 2.5, s * 0.14), B).add(new THREE.CylinderGeometry(0.08, 0.07, 0.8, 6).translate(0.05, 3.3, s * 0.36), B)
  f.add(new THREE.CylinderGeometry(0.3, 0.24, 0.85, 8).translate(0, 3.35, 0), B).add(new THREE.SphereGeometry(0.19, 8, 6).translate(0, 4, 0), B)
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
  sedan, compacto, pickup, combi, camion, moto, hombre: () => persona(false), mujer: () => persona(true), sentado: () => persona(false, true), sentada: () => persona(true, true),
  farol, luminaria, banca, mesa, semaforo, carrito, globos, fuente, estatua, kiosco, parada,
}
export type Forma = keyof typeof FORMAS

/** Un solo material para todas las figuras. `dato` lleva fase del paso, amplitud y semilla de color. */
export function materialFigura(noche: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true })
  m.onBeforeCompile = s => {
    s.uniforms.noche = noche
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 rasgo, dato, tinte;
      varying float vLuz; varying vec2 vAcabado;
      vec3 elige(vec3 a, vec3 b, vec3 c, vec3 d, float t) { return t < .25 ? a : t < .5 ? b : t < .75 ? c : d; }`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        float parte = rasgo.x, s1 = fract(dato.z * 7.13), s2 = fract(dato.z * 13.7), s3 = fract(dato.z * 29.3);
        if (parte > .5 && parte < 1.5 || parte > 10.5 && parte < 11.5) vColor.rgb *= tinte;
        else if (parte > 1.5 && parte < 2.5) vColor.rgb = elige(vec3(.03, .05, .11), vec3(.035, .033, .035), vec3(.22, .16, .1), vec3(.12, .15, .2), s1);
        else if (parte > 2.5 && parte < 3.5) vColor.rgb = elige(vec3(.46, .25, .15), vec3(.36, .18, .1), vec3(.56, .33, .21), vec3(.27, .13, .07), s2);
        else if (parte > 3.5 && parte < 4.5) vColor.rgb = elige(vec3(.012, .009, .008), vec3(.03, .017, .01), vec3(.07, .035, .017), vec3(.3, .29, .28), s3 * s3 + .1);
        vLuz = parte > 4.5 && parte < 6.5 && dato.y > -.5 ? 1. : 0.;
        // Rugosidad y metal: laca, llanta, metal, vidrio y micas; lo demás es mate
        vAcabado = parte > 10.5 ? vec2(.26, .08) : parte > 9.5 ? vec2(.6, 0.) : parte > 8.5 ? vec2(.92, 0.) : parte > 7.5 ? vec2(.32, .85) : parte > 6.5 ? vec2(.05, .6) : parte > 4.5 ? vec2(.14, 0.) : vec2(.92, 0.);
        if (parte > 6.5 && parte < 7.5) vColor.rgb = vec3(.1, .12, .13);`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float giro = sin(dato.x) * rasgo.y * dato.y, seno = sin(giro), cose = cos(giro);
        objectNormal.xy = vec2(objectNormal.x * cose - objectNormal.y * seno, objectNormal.x * seno + objectNormal.y * cose);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float giroV = sin(dato.x) * rasgo.y * dato.y, sv = sin(giroV), cv = cos(giroV), yv = transformed.y - rasgo.z;
        if (rasgo.y != 0.) transformed.xy = vec2(transformed.x * cv - yv * sv, rasgo.z + transformed.x * sv + yv * cv);
        transformed.y += abs(cos(dato.x)) * .035 * dato.y;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float noche;\nvarying float vLuz; varying vec2 vAcabado;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAcabado.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAcabado.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLuz * noche * diffuseColor.rgb * 2.2 + diffuseColor.rgb * vec3(1., .62, .3) * noche * .14;')
  }
  return m
}

/** Grupo de figuras iguales que se reescribe por cuadro o cuando cambia la zona visible.
 * Los vehículos llevan dos mallas: el modelo completo junto a la cámara y el ligero en el resto. */
export class Tropa {
  readonly grupo = new THREE.Group()
  private capas: { malla: THREE.InstancedMesh; matriz: Float32Array; dato: Float32Array; tinte: Float32Array; tope: number }[]
  private matriz: Float32Array; private dato: Float32Array; private tinte: Float32Array
  private ojo = new THREE.Vector3(1e9); private repartido = new THREE.Vector3(1e9)
  n = 0
  constructor(forma: Forma, material: THREE.Material, private tope: number, fija: boolean, private alcance = 90) {
    const uso = fija ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage, modelo = VEHICULOS.get(forma)
    const capa = (g: THREE.BufferGeometry, tope: number) => {
      const malla = new THREE.InstancedMesh(g, material, tope), dato = new Float32Array(tope * 3), tinte = new Float32Array(tope * 3)
      malla.instanceMatrix.setUsage(uso)
      g.setAttribute('dato', new THREE.InstancedBufferAttribute(dato, 3).setUsage(uso))
      g.setAttribute('tinte', new THREE.InstancedBufferAttribute(tinte, 3).setUsage(uso))
      malla.frustumCulled = false
      malla.castShadow = fija
      malla.receiveShadow = true
      this.grupo.add(malla)
      return { malla, matriz: malla.instanceMatrix.array as Float32Array, dato, tinte, tope }
    }
    this.capas = modelo ? [capa(modelo.lejos.clone(), tope), capa(modelo.cerca.clone(), Math.min(tope, 160))] : [capa(FORMAS[forma](), tope)]
    // Con dos mallas se escribe aparte y `reparte` decide a cuál va cada una
    const [c] = this.capas
    this.matriz = modelo ? new Float32Array(tope * 16) : c.matriz
    this.dato = modelo ? new Float32Array(tope * 3) : c.dato
    this.tinte = modelo ? new Float32Array(tope * 3) : c.tinte
  }
  limpia() { this.n = 0 }
  pon(x: number, y: number, z: number, giro: number, cabeceo: number, esc: number, color: THREE.Color, fase = 0, amplitud = 0, semilla = 0) {
    if (this.n >= this.tope) return
    const i = this.n++, m = this.matriz, k = i * 16, c = Math.cos(giro), s = Math.sin(giro), a = Math.cos(cabeceo) * esc, b = Math.sin(cabeceo) * esc
    m[k] = c * a; m[k + 1] = b; m[k + 2] = -s * a; m[k + 3] = 0
    m[k + 4] = -c * b; m[k + 5] = a; m[k + 6] = s * b; m[k + 7] = 0
    m[k + 8] = s * esc; m[k + 9] = 0; m[k + 10] = c * esc; m[k + 11] = 0
    m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1
    this.dato[i * 3] = fase; this.dato[i * 3 + 1] = amplitud; this.dato[i * 3 + 2] = semilla
    this.tinte[i * 3] = color.r; this.tinte[i * 3 + 1] = color.g; this.tinte[i * 3 + 2] = color.b
  }
  /** Vuelve a repartir cuando la cámara avanza, aunque el movimiento esté detenido. */
  mira(ojo: THREE.Vector3) {
    if (this.capas.length < 2) return
    this.ojo.copy(ojo)
    if (this.n && this.repartido.distanceTo(ojo) > this.alcance / 8) this.sube()
  }
  sube() {
    const [lejos, cerca] = this.capas
    if (!cerca) return this.manda(lejos, this.n)
    const { x, y, z } = this.repartido.copy(this.ojo), R = this.alcance ** 2, cuantos = [0, 0], m = this.matriz
    for (let i = 0; i < this.n; i++) {
      const k = i * 16, junto = (m[k + 12] - x) ** 2 + (m[k + 13] - y) ** 2 + (m[k + 14] - z) ** 2 < R && cuantos[1] < cerca.tope ? 1 : 0, c = this.capas[junto], j = cuantos[junto]++
      for (let q = 0; q < 16; q++) c.matriz[j * 16 + q] = m[k + q]
      for (let q = 0; q < 3; q++) { c.dato[j * 3 + q] = this.dato[i * 3 + q]; c.tinte[j * 3 + q] = this.tinte[i * 3 + q] }
    }
    this.manda(lejos, cuantos[0]); this.manda(cerca, cuantos[1])
  }
  private manda({ malla }: { malla: THREE.InstancedMesh }, n: number) {
    malla.count = n
    malla.visible = n > 0
    const at = malla.geometry.attributes
    for (const a of [malla.instanceMatrix, at.dato, at.tinte] as THREE.InstancedBufferAttribute[]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, n * a.itemSize)
      a.needsUpdate = true
    }
  }
}
