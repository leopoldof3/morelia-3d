import * as THREE from 'three'
import { Talla } from './talla'
import { altura, type Malla } from './datos'
import { CANTERA, CLARA, cupulaMayor, HIERRO, HUECO, Modelo, OSCURA, torre } from './modelo'
import { azotea, lados, Lienzo, nivel, patio, piso, recta, type Punto, type Suelo } from './palacios'
import { facetas } from './torres'

const TEJA = '#b4553f', PASTO = '#7d9a4e'

/** Eje mapeado en OSM (way 182798189), en metros locales, desde el origen del agua hacia el centro. */
export const EJE_ACUEDUCTO = [[2466.9, -620.9], [1895.6, -507.7], [1731.3, -475.2], [1719.2, -471.9], [1566.8, -429.4], [1493.8, -381.5], [1143.7, -47.8], [1065.8, 23.6], [1072.7, 50.4], [1043, 118.8], [947.3, 138.8]]
export const ARCOS = 253
/** Distancias sobre el eje donde una calle pasa por debajo: ahí queda el centro de un arco, no un pilar. */
const PASOS = [752.9, 764.7, 1021.9, 1600.8, 1610.5, 1630.7, 1642.9, 1721]

const tramos = EJE_ACUEDUCTO.slice(1).map((b, i) => ({ a: EJE_ACUEDUCTO[i], b, l: Math.hypot(b[0] - EJE_ACUEDUCTO[i][0], b[1] - EJE_ACUEDUCTO[i][1]) }))
const LARGO = tramos.reduce((s, t) => s + t.l, 0)
function enEje(d: number) {
  for (const { a, b, l } of tramos) {
    if (d <= l) return [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]
    d -= l
  }
  return EJE_ACUEDUCTO[EJE_ACUEDUCTO.length - 1]
}
/** Posición de los 254 pilares: los arcos se reparten parejos entre un paso de calle y el siguiente. */
export function pilares() {
  const nudos = [[0, 0]], paso = LARGO / ARCOS
  let u = 0, d = 0
  PASOS.forEach((p, i) => {
    u = i ? u + Math.max(1, Math.round((p - d) / paso)) : Math.round(p / paso) + 0.5
    nudos.push([u, d = p])
  })
  nudos.push([ARCOS, LARGO])
  return Array.from({ length: ARCOS + 1 }, (_, k) => {
    const i = Math.max(1, nudos.findIndex(n => n[0] >= k)), [a, b] = [nudos[i - 1], nudos[i]]
    return a[1] + (b[1] - a[1]) * (k - a[0]) / (b[0] - a[0])
  })
}
/** Alto sobre el suelo: crece hacia Villalongín, donde se documentan 9.24 m. El arranque bajo sale de las fotos. */
const altoArco = (f: number) => f < 0.18 ? 5.4 + 2.2 * f / 0.18 : 7.6 + 1.64 * Math.min(1, (f - 0.18) / 0.57)

/** 253 arcos de medio punto sobre pilares escalonados: sillares abajo y en la rosca, mampostería arriba. */
export function acueducto(relieve: Malla) {
  const sillar = new Modelo(), tosca = new Modelo(), ds = pilares(), PIEDRA = '#cfa893'
  const puntos = ds.map(d => enEje(d)), suelos = puntos.map(p => altura(relieve, p[0], p[1]))
  const topes = suelos.map((s, i) => s + altoArco(i / ARCOS))
  for (let i = 0; i < ARCOS; i++) {
    const p = puntos[i], q = puntos[i + 1], w = Math.hypot(q[0] - p[0], q[1] - p[1]), giro = Math.atan2(q[1] - p[1], q[0] - p[0])
    const x = (p[0] + q[0]) / 2, z = -(p[1] + q[1]) / 2, tope = Math.min(topes[i], topes[i + 1]), r = Math.max(1.2, w / 2 - 0.98)
    const imposta = tope - r - 1.45, h = tope - imposta, n = [Math.sin(giro), Math.cos(giro)]
    const s = new THREE.Shape()
    s.moveTo(-w / 2, 0).lineTo(-r, 0).absarc(0, 0, r, Math.PI, 0, true).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).closePath()
    tosca.add(new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -0.9), PIEDRA, x, imposta, z, giro)
    const aro = new THREE.Shape()
    aro.absarc(0, 0, r + 0.5, 0, Math.PI, false).absarc(0, 0, r - 0.01, Math.PI, 0, true)
    sillar.add(new THREE.ExtrudeGeometry(aro, { depth: 1.9, bevelEnabled: false, curveSegments: 9 }).translate(0, 0, -0.95), i % 4 ? CANTERA : '#d2aa97', x, imposta, z, giro)
    // Cubierta del canal con sus dos bordos
    sillar.caja(w + 0.1, 2.05, tope - 0.12, tope + 0.08, x, z, OSCURA, giro)
    for (const l of [-0.72, 0.72]) sillar.caja(w + 0.1, 0.42, tope + 0.08, tope + 0.38, x + n[0] * l, z + n[1] * l, CLARA, giro)
    // Pilar al inicio del arco, más ancho en su mitad baja
    const media = suelos[i] + (imposta - suelos[i]) * 0.62
    sillar.caja(2.3, 2.55, suelos[i] - 1.5, media, p[0], -p[1], i % 3 ? CANTERA : '#cfa58f', giro)
    sillar.caja(2.12, 2.3, media, media + 0.22, p[0], -p[1], CLARA, giro).caja(1.96, 1.96, media + 0.22, imposta + 0.12, p[0], -p[1], CANTERA, giro)
  }
  const [ux, uy] = enEje(LARGO)
  sillar.caja(2.3, 2.55, suelos[ARCOS] - 1.5, topes[ARCOS], ux, -uy, CANTERA, -0.2)
  // Caja de agua del origen, un cubo de sillería, y la segunda, con cupulín sobre los arcos
  const giro = Math.atan2(113.2, -571.3), [cx, cy] = [2470.6, -621.6], b = altura(relieve, cx, cy)
  sillar.caja(6.4, 6.4, b - 1.5, b + 4.9, cx, -cy, CANTERA, giro).caja(6.9, 6.9, b + 4.9, b + 5.25, cx, -cy, CLARA, giro).caja(6.6, 6.6, b - 1, b + 0.5, cx, -cy, OSCURA, giro)
  const k = puntos.reduce((m, p, i) => Math.hypot(p[0] - 1896, p[1] + 507.7) < Math.hypot(puntos[m][0] - 1896, puntos[m][1] + 507.7) ? i : m, 0), t = topes[k]
  sillar.caja(3.6, 3.4, suelos[k] - 1, t + 2.4, puntos[k][0], -puntos[k][1], CANTERA, giro).caja(4, 3.8, t + 2.4, t + 2.7, puntos[k][0], -puntos[k][1], CLARA, giro)
  sillar.cupula(1.6, t + 2.7, 1.5, puntos[k][0], -puntos[k][1], CANTERA, 14).prisma(0.22, 8, t + 4.1, t + 5, puntos[k][0], -puntos[k][1], CLARA, 0.05)
  return [sillar, tosca]
}

/** Fuente de Las Tarascas: dos tazones de cantera, pedestal de tres anillos y tres mujeres purépechas que levantan una batea ancha de frutas. */
export function tarascas() {
  const m = new Modelo(), v = (p: number[][]) => p.map(q => new THREE.Vector2(q[0], q[1])), P = '#a68474', PC = '#b99888', PO = '#8d7061', AG = '#4d625f', BR = '#74807a', BO = '#59635d'
  const taza = (r: number, y0: number, y1: number, n: number) => m.add(facetas(new THREE.LatheGeometry(v([[r, y0], [r, y1 - 0.5], [r + 0.1, y1 - 0.4], [r - 0.04, y1 - 0.3], [r + 0.16, y1 - 0.16], [r + 0.16, y1], [r - 0.42, y1], [r - 0.46, y1 - 0.4]]), n)), P)
  taza(7.05, -1, 1.15, 40); taza(4.8, 0.5, 2.2, 30)
  m.add(new THREE.CircleGeometry(6.62, 40).rotateX(-Math.PI / 2), AG, 0, 0.92).add(new THREE.CircleGeometry(4.38, 30).rotateX(-Math.PI / 2), AG, 0, 1.98)
  // Pedestal escalonado, con discos labrados en el anillo de arriba
  for (const [r, y0, y1, c] of [[2.75, 1.4, 2.55, P], [2.4, 2.55, 2.95, PC], [2.05, 2.95, 3.35, P]] as [number, number, number, string][]) m.add(facetas(new THREE.CylinderGeometry(r, r, y1 - y0, 30)), c, 0, (y0 + y1) / 2)
  for (let i = 0; i < 30; i++) { const a = i * Math.PI / 15; m.add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8).rotateX(Math.PI / 2), PO, Math.sin(a) * 2.41, 2.75, Math.cos(a) * 2.41, a) }
  // Falda recta de pliegues, abierta apenas en el ruedo
  const falda = () => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 30, 6, true).translate(0, 0.5, 0), p = g.attributes.position, perfil = [0.64, 0.56, 0.5, 0.46, 0.43, 0.41, 0.38]
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), k = Math.round(y * 6), a = Math.atan2(p.getX(i), p.getZ(i)), r = perfil[k] * (1 + 0.075 * (1 - y * 0.6) * Math.cos(a * 10))
      p.setXYZ(i, Math.sin(a) * r, y * 1.36, Math.cos(a) * r)
    }
    g.computeVertexNormals()
    return g
  }
  const Y = 3.35
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.4, s = Math.sin(a), c = Math.cos(a)
    // `t` va de lado y `f` hacia afuera, hacia donde mira cada mujer
    const en = (t: number, y: number, f: number) => new THREE.Vector3(s * (0.95 + f) + c * t, Y + y, c * (0.95 + f) - s * t)
    const pon = (g: THREE.BufferGeometry, t: number, y: number, f: number, color = BR) => { const q = en(t, y, f); m.add(g, color, q.x, q.y, q.z, a) }
    const palo = (p: THREE.Vector3, q: THREE.Vector3, r0: number, r1: number, color = BR) => { const d = q.clone().sub(p), o = p.clone().add(q).multiplyScalar(0.5); m.add(new THREE.CylinderGeometry(r1, r0, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), color, o.x, o.y, o.z) }
    pon(falda(), 0, 0, 0)
    pon(new THREE.TorusGeometry(0.375, 0.06, 6, 18).rotateX(Math.PI / 2).scale(1, 1.5, 0.92), 0, 1.4, 0, BO)
    pon(new THREE.LatheGeometry(v([[0.265, 0], [0.24, 0.16], [0.27, 0.36], [0.33, 0.56], [0.31, 0.68], [0.15, 0.78], [0.095, 0.84], [0.09, 0.98]]), 16).scale(1.24, 1, 0.95), 0, 1.44, 0)
    for (const l of [-1, 1]) {
      pon(new THREE.SphereGeometry(0.13, 8, 6), l * 0.16, 1.87, 0.23)
      // Brazos en alto hasta la batea, con el codo apenas abierto
      const hombro = en(l * 0.37, 2.06, 0), codo = en(l * 0.56, 2.5, 0.05), mano = en(l * 0.56, 2.98, 0.02)
      palo(hombro, codo, 0.135, 0.11); palo(codo, mano, 0.11, 0.075)
      m.add(new THREE.SphereGeometry(0.145, 8, 6), BR, hombro.x, hombro.y, hombro.z).add(new THREE.SphereGeometry(0.115, 8, 6), BR, codo.x, codo.y, codo.z).add(new THREE.SphereGeometry(0.105, 7, 5).scale(1, 0.6, 1), BR, mano.x, mano.y, mano.z)
      palo(en(l * 0.1, 2.5, -0.08), en(l * 0.14, 1.75, -0.32), 0.05, 0.035, BO)
    }
    pon(new THREE.SphereGeometry(0.175, 12, 9).scale(0.86, 1.2, 1).rotateX(-0.25), 0, 2.52, 0.04)
    pon(new THREE.SphereGeometry(0.19, 12, 7, 0, Math.PI * 2, 0, 1.75).scale(0.95, 1.15, 1).rotateX(-0.55), 0, 2.54, -0.02, BO)
    pon(new THREE.ConeGeometry(0.03, 0.08, 5).rotateX(1.2), 0, 2.51, 0.22)
  }
  // Batea ancha y la fruta que la colma, casi al ras
  const B = Y + 2.95
  m.add(new THREE.LatheGeometry(v([[0, 0], [0.8, 0.04], [1.35, 0.2], [1.72, 0.52], [1.8, 0.84], [1.66, 1.05], [1.1, 1.22], [0, 1.32]]), 36), BR, 0, B)
  for (let k = 0; k < 4; k++) m.add(new THREE.TorusGeometry([0.9, 1.31, 1.59, 1.79][k], 0.035, 4, 30).rotateX(Math.PI / 2), BO, 0, B + [0.04, 0.19, 0.42, 0.76][k])
  for (let i = 0; i < 74; i++) {
    const r = 0.205 * Math.sqrt(i), t = i * 2.4, e = 0.13 + (i * 7 % 5) * 0.022
    m.add(new THREE.SphereGeometry(e, 7, 5).scale(1, i % 3 ? 0.9 : 1.35, 1), i % 3 ? BR : BO, Math.sin(t) * r, B + 1.32 - 0.42 * (r / 1.78) ** 2, Math.cos(t) * r)
  }
  // Arriate de flores, guarnición pintada y postes con cadena
  m.add(new THREE.RingGeometry(7, 8.3, 40).rotateX(-Math.PI / 2), '#5f7d3c', 0, 0.5)
  const FLOR = ['#c23a3f', '#d8688c', '#c23a3f', '#e2b23a']
  for (let i = 0; i < 300; i++) { const a = i * Math.PI / 150, r = 7.4 + (i % 3) * 0.32; m.add(new THREE.IcosahedronGeometry(0.16 + (i % 4) * 0.03, 0), i % 7 === 3 ? '#4f7030' : FLOR[Math.floor(i / 9) % 4], Math.sin(a) * r, 0.6, Math.cos(a) * r) }
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, c = i % 2 ? '#d9a02c' : '#c9652e'
    m.add(new THREE.CylinderGeometry(8.5, 8.5, 1.22, 3, 1, true, a, Math.PI / 12), c)
    m.add(new THREE.RingGeometry(8.24, 8.5, 3, 1, a - Math.PI / 2, Math.PI / 12).rotateX(-Math.PI / 2), c, 0, 0.61)
    const x = Math.sin(a) * 8.37, z = Math.cos(a) * 8.37, x1 = Math.sin(a + Math.PI / 12) * 8.37, z1 = Math.cos(a + Math.PI / 12) * 8.37, w = Math.hypot(x1 - x, z1 - z)
    m.prisma(0.06, 7, 0.55, 1.3, x, z, '#33363a').add(new THREE.SphereGeometry(0.09, 7, 5), '#33363a', x, 1.35, z)
    const caida = (t: number) => 1.2 - 0.9 * t * (1 - t)
    for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = t0 + 0.25, h = caida(t1) - caida(t0); m.add(new THREE.CylinderGeometry(0.02, 0.02, Math.hypot(w / 4, h), 4).rotateZ(Math.PI / 2 + Math.atan2(h, w / 4)), '#33363a', x + (x1 - x) * (t0 + 0.125), (caida(t0) + caida(t1)) / 2, z + (z1 - z) * (t0 + 0.125), Math.atan2(-(z1 - z), x1 - x)) }
  }
  return m
}
/** Cuatro penachos de espuma junto al tazón de arriba. Van con material translúcido. */
export function espumaTarascas() {
  const m = new Modelo()
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.95, x = Math.sin(a) * 3.6, z = Math.cos(a) * 3.6, h = i % 2 ? 3.4 : 4.2
    m.prisma(0.5, 9, 1.98, 1.98 + h * 0.55, x, z, '#ffffff', 0.24).prisma(0.26, 7, 1.98, 1.98 + h * 0.93, x, z, '#ffffff', 0.05)
    // Gotas al azar: abiertas abajo, cerradas en la punta
    for (let k = 0; k < 130; k++) {
      const azar = (n: number) => { const v = Math.sin(k * 127.1 + i * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v) }
      const t = azar(1) ** 1.3, b = azar(2) * 6.283, r = (0.12 + 0.62 * (1 - t) ** 0.7) * Math.sqrt(azar(3)), e = 0.06 + 0.1 * azar(4) * (1.2 - t)
      m.add(new THREE.OctahedronGeometry(e).scale(1, 1.7, 1), '#ffffff', x + Math.sin(b) * r, 2.05 + t * h, z + Math.cos(b) * r)
    }
    m.add(new THREE.CircleGeometry(0.72, 14).rotateX(-Math.PI / 2), '#e8f0f0', x, 2.02, z)
  }
  return m
}

export function palma(m: Modelo, x: number, y: number, z: number, h: number) {
  m.prisma(0.34, 7, y - 0.4, y + h, x, z, '#8d7a66', 0.24).prisma(0.42, 7, y + h - 1.1, y + h, x, z, '#a08a62', 0.5)
  // Hojas plegadas en dos, con nervio alto, folíolos y puntas colgantes.
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4, nivel = i % 3, largo = [2.05, 3.15, 2.65][nivel]
    const punto = (t: number, lado: number) => {
      const ancho = .49 * Math.sin(t * Math.PI) ** .65
      return [largo * t, t * (3.5 - nivel * .88 - 2.7 * t) - Math.abs(lado) * ancho * .55, lado * ancho]
    }
    const pos: number[] = []
    for (let k = 0; k < 8; k++) for (const lado of [-1, 1]) {
      const t = k / 8, u = (k + 1) / 8
      const A = punto(t, 0), B = punto(u, 0), C = punto(u, lado), D = punto(t + .025, lado)
      for (const p of lado > 0 ? [A,D,C,A,C,B] : [A,B,C,A,C,D]) pos.push(...p)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    m.add(g, ['#819547','#53773c','#42653b'][nivel], x, y + h - .14 * nivel, z, a)
  }
}

/** Morelos a caballo en la Plaza Morelos: basamento de cantera rosa, bronce y palmeras. */
export function morelos(suelo: Suelo) {
  const m = new Modelo(), [x, n] = [1459, -273], b = suelo(x, n), z = -n, B = '#3b3a34', R = '#c78f7f'
  m.prisma(12.5, 40, b - 1, b + 0.25, x, z, '#d9b8a8').caja(10.5, 9, b - 0.5, b + 0.75, x, z, R).caja(8.6, 7, b + 0.75, b + 1.5, x, z, CANTERA).caja(7.2, 5.4, b + 1.5, b + 3.1, x, z, R)
  m.caja(7.6, 5.8, b + 3.1, b + 3.4, x, z, CLARA).caja(5.6, 3.8, b + 3.4, b + 8, x, z, R).caja(3.7, 3.9, b + 4.1, b + 7.3, x, z, '#2e2f30').caja(5.7, 2.5, b + 4.1, b + 7.3, x, z, '#2e2f30')
  m.caja(6.1, 4.3, b + 8, b + 8.45, x, z, CLARA).caja(5, 3.2, b + 8.45, b + 9, x, z, B)
  // Caballo levantado de manos, mirando al poniente
  const y = b + 9, pieza = (g: THREE.BufferGeometry, dx: number, dy: number, dz = 0) => m.add(g, B, x + dx, y + dy, z + dz)
  pieza(new THREE.CapsuleGeometry(0.62, 1.9, 4, 10).rotateZ(Math.PI / 2 - 0.42), 0, 2.35)
  for (const s of [-0.32, 0.32]) {
    pieza(new THREE.CylinderGeometry(0.26, 0.13, 1.3, 7).rotateZ(-0.35), 1.1, 1.2, s)
    pieza(new THREE.CylinderGeometry(0.12, 0.11, 0.9, 6).rotateZ(0.25), 1.2, 0.35, s)
    pieza(new THREE.CylinderGeometry(0.2, 0.12, 1, 6).rotateZ(-1.05), -1.35, 2.55, s)
    pieza(new THREE.CylinderGeometry(0.1, 0.09, 0.85, 6).rotateZ(0.35), -1.75, 2, s)
  }
  pieza(new THREE.CylinderGeometry(0.28, 0.5, 1.5, 8).rotateZ(0.75), -1.35, 3.6)
  pieza(new THREE.CylinderGeometry(0.15, 0.28, 0.95, 7).rotateZ(1.9), -2.15, 3.95)
  pieza(new THREE.CylinderGeometry(0.05, 0.22, 1.5, 6).rotateZ(0.5), 1.65, 1.6)
  // Jinete con espada
  pieza(new THREE.CylinderGeometry(0.4, 0.3, 1.15, 9), 0.15, 3.65)
  pieza(new THREE.SphereGeometry(0.27, 10, 8), 0.1, 4.5)
  for (const s of [-0.5, 0.5]) pieza(new THREE.CylinderGeometry(0.17, 0.12, 1.35, 7).rotateZ(-0.25), 0, 2.6, s)
  pieza(new THREE.CylinderGeometry(0.1, 0.1, 0.95, 6).rotateZ(1), -0.4, 4.05, -0.42)
  pieza(new THREE.CylinderGeometry(0.1, 0.1, 0.85, 6).rotateZ(-0.3), 0.2, 3.6, 0.46)
  pieza(new THREE.BoxGeometry(1.5, 0.05, 0.1).rotateZ(-0.5), -1.25, 4.75, -0.42)
  // Aro de pasto, reja baja y palmeras
  for (let i = 0; i < 28; i++) if (i % 7) {
    const a = i * Math.PI / 14, c = Math.sin(a), s = Math.cos(a)
    m.caja(3.4, 2.6, b - 0.6, b + 0.32, x + c * 14.6, z + s * 14.6, PASTO, a).caja(3.6, 0.05, b + 0.85, b + 0.92, x + c * 16, z + s * 16, HIERRO, a)
    for (let k = -3; k <= 3; k++) m.caja(0.04, 0.04, b - 0.5, b + 1, x + c * 16 + s * k * 0.52, z + s * 16 - c * k * 0.52, HIERRO)
  }
  for (const [dx, dn, h] of [[-15, 9, 9], [-16, -8, 10.5], [14, 11, 8.5], [15, -9, 9.5], [-5, 18, 10], [6, 19, 8], [4, -19, 9], [-9, -18, 8.4], [22, 2, 10], [-24, 1, 9], [12, 26, 9.5], [16, -25, 10]]) palma(m, x + dx, suelo(x + dx, n + dn), -(n + dn), h)
  return m
}

const NAVE: Punto[] = [[1522.5, -162], [1521.8, -175.2], [1551.9, -177.2], [1551.6, -182], [1563.7, -182.8], [1563.5, -185.8], [1578.6, -186.9], [1579.3, -178.8], [1581.5, -178.9], [1583, -157.4], [1540.4, -154.4], [1539.8, -163.2]]
const CONVENTO: Punto[] = [[1521.8, -175.2], [1518.6, -223.4], [1530.7, -224.2], [1531, -219], [1551.8, -220.3], [1551.4, -226.5], [1560.8, -227.1], [1562, -208.8], [1577.1, -209.8], [1578.6, -186.9], [1563.5, -185.8], [1563.7, -182.8], [1551.6, -182], [1551.9, -177.2]]
const PATIOS_CONVENTO: Punto[][] = [[[1550.8, -207.6], [1550.3, -215.3], [1536.2, -214.5], [1536.7, -206.8]], [[1546.7, -193.9], [1534.8, -193.1], [1535.7, -180.2], [1547.5, -181]]]
/** Santuario de Guadalupe (San Diego) con su fachada a dos aguas, y el antiguo convento con el reloj. */
export function santuario(suelo: Suelo) {
  const m = new Modelo(), b = suelo(1520, -185), H = b + 12.6
  for (const l of lados(NAVE)) {
    const t = recta(m, l, H)
    t.bloque(0, t.largo, b - 4, H, -0.6, 0, CANTERA).cornisa(H, 0.35, 0.35)
    if (t.largo > 25) for (let a = 5; a < t.largo - 3; a += 7.5) t.vano(a, 1.5, b + 7, b + 9.6)
  }
  azotea(m, NAVE, [], H - 0.2, '#b75f49')
  // Frente al poniente con piñón
  const f = recta(m, [[1521.9, -161.4], [1521.2, -175.8]], H), c = f.largo / 2, G = b + 18.6
  f.bloque(0, f.largo, b - 4, H, -1.4, 0, CANTERA)
  const s = new THREE.Shape([[-c, 0], [c, 0], [c - 0.3, 0.8], [1.5, 6], [1.5, 7.4], [-1.5, 7.4], [-1.5, 6], [-c + 0.3, 0.8]].map(p => new THREE.Vector2(p[0], p[1])))
  f.pon(new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false }), CANTERA, c, H, -1.4)
  for (const k of [-1, 1]) f.pon(new THREE.BoxGeometry(7.6, 0.4, 1.7).rotateZ(-k * 0.735), CLARA, c + k * 4.2, H + 3.5, -0.7).jarron(c + k * (c - 0.5), H + 0.6, 2.2, -0.6)
  f.bloque(c - 1.9, c + 1.9, G + 1.3, G + 1.7, -1.6, 0.25, CLARA).jarron(c, G + 1.7, 2.4, -0.6)
  // Portada labrada en dos cuerpos y nicho
  f.bloque(c - 3.3, c + 3.3, b - 0.5, b + 6.7, 0, 0.35, OSCURA).bloque(c - 2.7, c + 2.7, b + 6.7, b + 12.4, 0, 0.3, OSCURA).bloque(c - 1.5, c + 1.5, b + 12.4, b + 15.6, 0, 0.26, OSCURA)
  for (const [y, w] of [[6.7, 3.7], [12.4, 3.1], [15.6, 1.9]]) f.bloque(c - w, c + w, b + y - 0.25, b + y + 0.2, 0, 0.7, CLARA)
  for (const k of [-1, 1]) f.pilastra(c + k * 2.7, b, b + 6.4, 0.6, CLARA, 0.6).pilastra(c + k * 2.2, b + 7, b + 12.1, 0.5, CLARA, 0.5).pilastra(c + k * 1.1, b + 12.7, b + 15.3, 0.3, CLARA, 0.4).jarron(c + k * 3.2, b + 6.9, 1.4, 0.3)
  const arco = (a: number, y: number, w: number, h: number, sale: number) => { const [x, z] = f.en(a, sale); m.vano(w, h, x, y, z, f.giro) }
  f.porton(c, b, 2.5, 4.9, 0.35).nicho(c, b + 13, 0.9, 1.9, 41, 0.26); arco(c, b + 7.7, 1.7, 3.4, 0.3)
  f.friso(c - 3.1, c + 3.1, b + 5.95, b + 6.42, 0.38).friso(c - 2.6, c + 2.6, b + 11.6, b + 12.1, 0.33)
  for (const k of [-1, 1]) f.labra(Talla.escudo, c + k * 1.55 - 0.45, c + k * 1.55 + 0.45, b + 8.4, b + 10.6, 0.33)
  // Torre al sur del frente, con barandal y remate en corona
  const [tx, tz] = [1525.4, 178.9]
  torre(m, tx, tz, [{ w: 6.2, y0: b - 3, y1: b + 15.4 }, { w: 5.4, y0: b + 15.4, y1: b + 21, vanos: 2 }], { cupula: b + 21.4, linterna: b + 21.6, cruz: b + 21.7 })
  m.prisma(3.5, 8, b + 21, b + 21.3, tx, tz, CLARA)
  for (let i = 0; i < 24; i++) m.prisma(0.09, 5, b + 21.3, b + 22.2, tx + Math.sin(i * Math.PI / 12) * 3.3, tz + Math.cos(i * Math.PI / 12) * 3.3, CLARA)
  m.add(new THREE.TorusGeometry(3.3, 0.12, 4, 24).rotateX(Math.PI / 2), CLARA, tx, b + 22.25, tz)
  torre(m, tx, tz, [{ w: 4.6, y0: b + 21.3, y1: b + 26.2, vanos: 1, octagono: true }], { cupula: b + 29.2, linterna: b + 30.2, cruz: b + 32 })
  for (let i = 0; i < 8; i++) m.pinaculo(tx + Math.sin(i * Math.PI / 4) * 2.3, tz + Math.cos(i * Math.PI / 4) * 2.3, b + 26.2, 1.3)
  cupulaMayor(m, 1561, 169.5, 5.6, H - 0.4, b + 15.2, b + 20, b + 22.6, b + 24.4, TEJA)

  // Convento: dos pisos hacia la plaza, reloj sobre la puerta
  const C = b + 10.9, E = b + 5.6
  lados(CONVENTO).forEach((l, i) => {
    const t = recta(m, l, C)
    if (i > 7) return
    t.bloque(0, t.largo, b - 4, C, -0.6, 0, '#dfc3b3').cornisa(C, 0.4, 0.45)
    if (t.largo < 7) return
    t.bloque(0, t.largo, b - 4, b + 0.9, 0, 0.15, OSCURA).cornisa(E, 0.3, 0.3)
    const n = Math.round(t.largo / 4.3), w = t.largo / n, frente = i === 0, puerta = 6
    for (let k = 0; k < n; k++) {
      const a = (k + 0.5) * w
      if (frente && (k === 0 || k === puerta)) continue
      t.vano(a, 1.4, b + 1.3, b + 3.9, { reja: true }).vano(a, 1.4, E + 0.6, E + 3.3, { ceja: 'recta', hoja: '#3a3431' })
      if (k) t.pilastra(k * w, b + 0.9, C - 0.8, 0.4, CLARA, 0.14)
    }
    if (!frente) return
    const a = (puerta + 0.5) * w
    for (const d of [-2.5, 2.5]) t.pilastra(a + d, b, C, 0.75, CLARA, 0.4)
    t.vano(a, 2.5, b, b + 4.5, { puerta: true, ceja: 'recta', hoja: '#33251f' }).vano(a, 1.7, E + 0.3, E + 3.4, { ceja: 'recta' }).balcon(a, 3.8, E + 0.25, 0.9)
    const r = new THREE.Shape()
    r.moveTo(-3.1, 0).quadraticCurveTo(-2.9, 1.6, -1.8, 1.9).quadraticCurveTo(-1.6, 3.6, 0, 3.7).quadraticCurveTo(1.6, 3.6, 1.8, 1.9).quadraticCurveTo(2.9, 1.6, 3.1, 0).closePath()
    t.pon(new THREE.ExtrudeGeometry(r, { depth: 0.9, bevelEnabled: false, curveSegments: 6 }), CLARA, a, C, -0.5)
    t.pon(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 24).rotateX(Math.PI / 2), OSCURA, a, C + 1.9, 0.44).pon(new THREE.CylinderGeometry(0.8, 0.8, 0.16, 24).rotateX(Math.PI / 2), '#f4efe2', a, C + 1.9, 0.48)
    t.bloque(a - 0.03, a + 0.03, C + 1.9, C + 2.5, 0.57, 0.6, HIERRO).bloque(a, a + 0.42, C + 1.87, C + 1.93, 0.57, 0.6, HIERRO)
    t.bloque(a - 0.7, a + 0.7, C + 3.6, C + 4.6, -0.4, 0.3, CLARA).jarron(a, C + 4.6, 1.7, -0.05).pon(new THREE.CylinderGeometry(0.05, 0.08, 7, 6), HIERRO, a - 1.6, C + 5.5, -0.9)
  })
  azotea(m, CONVENTO, PATIOS_CONVENTO, C - 0.5, '#bb7a63')
  for (const p of PATIOS_CONVENTO) {
    const y = nivel(p, suelo), l = lados(p, true).slice(0, 2).map(([q, r]) => Math.max(2, Math.round(Math.hypot(r[0] - q[0], r[1] - q[1]) / 3)))
    piso(m, p, y)
    patio(m, p, y, { n: [l[0], l[1]], piso: 5, alto: C - 0.2, dos: true, muro: '#efe9df', fondo: 2.4 })
  }
  return m
}

/** Cedro o pino alto de silueta dispareja: ramas sueltas que caen hacia afuera y se acortan hacia la punta. */
function cedro(m: Modelo, x: number, y: number, z: number, h: number, ancho: number, desde: number) {
  let q = Math.abs(x * 3.7 + z * 1.9) % 1
  const r = () => (q = (q * 9301.7 + 0.4927) % 1), n = Math.round(h * 9)
  m.prisma(0.38, 6, y - 0.5, y + h * 0.9, x, z, '#6b5a4a', 0.08)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = i * 2.4 + r() * 0.8, k = Math.min(1, 0.6 + t * 2.6) * (1 - t) ** 0.75, L = ancho * k * (0.7 + r() * 0.5) + 0.5, g = new THREE.OctahedronGeometry(1, 0).scale(L / 2, 0.3 + L * 0.13, 0.35 + L * 0.17)
    g.translate(L * 0.42, 0, 0).rotateZ(-0.3 - r() * 0.35 + t * 0.9).rotateY(a)
    // Sombreado de copa entera, no de cada rama
    const v = new THREE.Vector3(), p = g.attributes.position
    for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); v.y += 0.9; v.normalize(); g.attributes.normal.setXYZ(j, v.x, v.y, v.z) }
    m.add(g, ['#4d6b41', '#5c7a48', '#6b7f4a', '#456239'][Math.floor(r() * 4)], x, y + h * (desde + t * (1 - desde)), z)
  }
}

/**
 * Cuartel de la 21 Zona Militar, solo por fuera. Planta y alturas de datos abiertos; el frente de cantera, sus torres,
 * el frontón curvo, las fuentes y el monumento de la explanada siguen fotos publicadas.
 */
export function cuartel(suelo: Suelo) {
  const m = new Modelo(), MURO = '#fbe3c4', PIEDRA = '#b0917c', VENTANA = '#3f4649'
  const cuadros: { fuera: Punto[]; patio: Punto[]; alto: number }[] = [
    { fuera: [[2283.8, -529.8], [2382.8, -538.5], [2391.3, -442.7], [2292.2, -434]], patio: [[2293.2, -524.3], [2371.2, -530.7], [2378, -448.9], [2299.9, -442.6]], alto: 9.8 },
    { fuera: [[2292.2, -434], [2391.3, -442.7], [2398, -365.6], [2298.8, -357]], patio: [[2305.6, -425], [2380.4, -431.6], [2385.2, -377], [2310.4, -370.4]], alto: 8.8 },
  ]
  for (const { fuera, patio: hueco, alto } of cuadros) {
    const b = Math.max(...fuera.map(p => suelo(...p))), H = b + alto
    const calle = lados(fuera), dentro = lados(hueco, true)
    ;[...calle, ...dentro].forEach((l, i) => {
      const t = new Lienzo(m, l[0], l[1], H), principal = i === 0 && alto > 9, interior = i > 3, L = t.largo
      const muro = principal ? MURO : interior ? '#e2ab93' : PIEDRA
      t.bloque(0, L, b - 5, H, -0.4, 0, muro).bloque(0, L, b - 5, b + 0.9, 0, 0.14, interior ? '#a8432f' : OSCURA)
      if (!principal) {
        const n = Math.round(L / (interior ? 4.2 : 9)), w = L / n
        t.cornisa(H, 0.3, 0.3, CLARA)
        for (let k = 0; k < n; k++) {
          const a = (k + 0.5) * w
          if (interior) {
            const [x, z] = t.en(a, 0.02)
            // Arco plano: son más de cien y desde fuera sólo se ve su silueta
            const arco = (r: number, alto: number) => { const s = new THREE.Shape(); s.moveTo(-r, 0).lineTo(-r, alto - r).absarc(0, alto - r, r, Math.PI, 0, true).lineTo(r, 0).closePath(); return new THREE.ShapeGeometry(s, 5) }
            m.add(arco(w * 0.31 + 0.35, 4.25), CLARA, x, b, z, t.giro).add(arco(w * 0.31, 3.9), HUECO, x + Math.sin(t.giro) * 0.05, b, z + Math.cos(t.giro) * 0.05, t.giro)
            t.bloque(a - 0.75, a + 0.75, b + 5.8, b + 8, 0, 0.1, CLARA).bloque(a - 0.6, a + 0.6, b + 5.9, b + 7.9, 0.1, 0.13, VENTANA)
          } else t.bloque(a - 0.6, a + 0.6, b + 1.7, b + 3.7, 0, 0.12, CLARA).bloque(a - 0.45, a + 0.45, b + 1.8, b + 3.6, 0.12, 0.15, VENTANA)
        }
        return
      }
      const c = L / 2, E = b + 5
      // Almohadillado, entrepiso y una arquería ciega bajo la cornisa
      for (let y = b + 1.3; y < E - 0.5; y += 0.55) t.bloque(0, L, y, y + 0.05, 0, 0.03, OSCURA)
      t.bloque(0, L, E - 0.15, E + 0.2, 0, 0.22, CLARA).bloque(0, L, H - 0.55, H, 0, 0.55, CLARA)
      for (let a = 0.4; a < L; a += 0.85) t.bloque(a - 0.12, a + 0.12, H - 1.15, H - 0.55, 0, 0.34, CLARA)
      // Ventanas de dintel apenas curvo, con jambas de cantera, guardapolvo sobre ménsulas y balconcito en la planta alta
      const luz = (w: number, h: number, flecha: number) => { const f = new THREE.Shape(); f.moveTo(-w, 0).lineTo(-w, h - flecha).quadraticCurveTo(0, h + flecha, w, h - flecha).lineTo(w, 0).closePath(); return f }
      const vano = (a: number) => {
        for (const [y, h] of [[b + 1.5, 2.3], [E + 0.6, 2.8]]) {
          t.pon(new THREE.ExtrudeGeometry(luz(0.92, h + 0.24, 0.14), { depth: 0.12, bevelEnabled: false, curveSegments: 2 }), CLARA, a, y - 0.08, 0)
          t.pon(new THREE.ExtrudeGeometry(luz(0.68, h, 0.14), { depth: 0.05, bevelEnabled: false, curveSegments: 2 }), VENTANA, a, y, 0.12)
          t.bloque(a - 0.025, a + 0.025, y, y + h - 0.02, 0.17, 0.2, '#7d817c')
          for (const k of [0.35, 0.7]) t.bloque(a - 0.66, a + 0.66, y + h * k - 0.02, y + h * k + 0.02, 0.17, 0.19, '#7d817c')
          if (y > E) { t.bloque(a - 1.15, a + 1.15, y + h + 0.34, y + h + 0.54, 0, 0.34, CLARA); for (const s of [-1, 1]) t.bloque(a + s * 0.98 - 0.11, a + s * 0.98 + 0.11, y + h - 0.05, y + h + 0.34, 0, 0.22, CLARA) }
        }
        t.bloque(a - 0.95, a + 0.95, E + 0.35, E + 0.5, 0, 0.5, CLARA).reja(a - 0.92, a + 0.92, E + 0.5, E + 1.35, 0.46, 0.2)
      }
      const n = 11
      for (const s of [-1, 1]) for (let k = 0; k < n; k++) vano(c + s * (9.2 + k * (c - 11.4) / (n - 1)))
      // Pabellones de las orillas con pretil escalonado
      for (const s of [-1, 1]) {
        const a = c + s * (c - 3.9)
        t.bloque(a - 3.9, a + 3.9, H, H + 1, -0.5, 0.2, MURO)
        for (const d of [-3.1, 0, 3.1]) t.bloque(a + d - 0.8, a + d + 0.8, H + 1, H + 1.55, -0.5, 0.25, CLARA)
        for (const d of [-3.7, 3.7]) t.bloque(a + d - 0.25, a + d + 0.25, b, H, 0, 0.2, CLARA)
      }
      // Cuerpo central entre dos torres
      t.bloque(c - 4.2, c + 4.2, b - 5, H + 0.7, -5, 0.5, MURO).bloque(c - 4.3, c + 4.3, H + 0.2, H + 0.8, -5, 0.95, CLARA)
      for (const s of [-1, 1]) {
        const a = c + s * 5.2, T = H + 3.6
        t.bloque(a - 1.7, a + 1.7, b - 5, T, -3.2, 1.2, MURO)
        for (const y of [b + 1, E, H + 0.5]) t.bloque(a - 1.95, a + 1.95, y - 0.2, y + 0.2, -3.4, 1.45, CLARA)
        for (const [y, h] of [[b + 1.6, 2.8], [E + 0.8, 3]]) for (const d of [-0.6, 0.6]) t.bloque(a + d - 0.16, a + d + 0.16, y, y + h, 1.2, 1.24, HUECO)
        for (const d of [-0.5, 0.5]) t.bloque(a + d - 0.22, a + d + 0.22, H + 1.3, H + 2.1, 1.2, 1.24, HUECO)
        t.bloque(a - 2.1, a + 2.1, T - 0.6, T, -3.6, 1.6, CLARA)
        for (const d of [-1.7, 0, 1.7]) for (const f of [-3.2, 1.2]) t.bloque(a + d - 0.38, a + d + 0.38, T, T + 0.5, f - 0.35, f + 0.35, CLARA)
      }
      const [px, pz] = t.en(c, 0.52)
      m.vano(3.4, 4.4, px, b, pz, t.giro)
      t.bloque(c - 2.4, c + 2.4, E, E + 0.25, 0.4, 1.5, CLARA)
      for (let a = -2.2; a <= 2.2; a += 0.44) t.bloque(c + a - 0.09, c + a + 0.09, E + 0.25, E + 1, 1.2, 1.38, CLARA)
      t.bloque(c - 2.4, c + 2.4, E + 1, E + 1.18, 1.1, 1.5, CLARA)
      for (const d of [-1.35, 0, 1.35]) t.bloque(c + d - 0.55, c + d + 0.55, E + 0.4, E + 3.5, 0.5, 0.6, '#c9d6da').bloque(c + d - 0.03, c + d + 0.03, E + 0.4, E + 3.5, 0.6, 0.65, VENTANA)
      const f = new THREE.Shape()
      f.moveTo(-2.7, 0).quadraticCurveTo(-1.9, 0.5, -1.7, 2.2).lineTo(-2, 2.5).quadraticCurveTo(0, 4.2, 2, 2.5).lineTo(1.7, 2.2).quadraticCurveTo(1.9, 0.5, 2.7, 0).closePath()
      t.pon(new THREE.ExtrudeGeometry(f, { depth: 0.8, bevelEnabled: false, curveSegments: 7 }), CLARA, c, H + 0.8, -0.3)
      t.pon(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 20).rotateX(Math.PI / 2), '#4d463c', c, H + 2.1, 0.55)
      t.pon(new THREE.CylinderGeometry(0.06, 0.1, 9, 6), HIERRO, c, H + 8, -1.2)
      ;['#1f6b45', '#f2efe8', '#b5302c'].forEach((k, j) => t.bloque(c + j * 0.85, c + (j + 1) * 0.85, H + 10.6, H + 12.2, -1.23, -1.17, k))
    })
    azotea(m, fuera, [hueco], H - 0.5, '#c5b8a8')
  }
  // Explanada: águila sobre roca, dos fuentes de cantera, postes y cedros altos
  const B = '#4a443b', [ax, an] = [2329.5, -566], a = suelo(ax, an)
  m.caja(9, 4.4, a - 0.5, a + 0.9, ax, -an, '#8d837a', -0.1).caja(1.8, 1.6, a, a + 2.6, ax + 2.6, -an + 1.6, '#9a9087', -0.1)
  m.add(new THREE.IcosahedronGeometry(2, 1).scale(1.1, 0.95, 0.85), B, ax, a + 2.2, -an).add(new THREE.ConeGeometry(1, 1.9, 7), B, ax, a + 4.4, -an)
  m.add(new THREE.SphereGeometry(0.62, 9, 7).scale(0.8, 1.5, 0.8), B, ax, a + 5.7, -an).add(new THREE.SphereGeometry(0.3, 7, 6), B, ax, a + 6.8, -an + 0.15)
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) m.add(new THREE.BoxGeometry(2.7 - k * 0.45, 0.1, 0.5).translate(1.3, 0, 0).rotateZ(0.42 - k * 0.2).rotateY(s < 0 ? Math.PI : 0), B, ax + s * 0.3, a + 6.2 - k * 0.12, -an - 0.4 + k * 0.32)
  for (const [x, n] of [[2302, -560], [2356.5, -567]]) {
    const y = suelo(x, n), z = -n
    m.prisma(6.4, 28, y - 0.5, y + 0.18, x, z, '#8f8982').prisma(5.2, 28, y, y + 0.34, x, z, '#a39c94').prisma(4.3, 28, y, y + 1, x, z, '#8f8982').prisma(4, 28, y + 1, y + 1.03, x, z, '#6fc0cf')
    // Pedestal, dos tazas gallonadas y remate en obelisco
    const GRIS = '#cfc6b8', taza = (r: number, h: number, alto: number) => {
      m.add(new THREE.LatheGeometry([[0.3, -0.5], [r * 0.5, -0.36], [r * 0.9, -0.08], [r, 0.05], [r, 0.22], [r * 0.9, 0.22], [r * 0.82, 0.06], [0, 0.04]].map(p => new THREE.Vector2(...p as [number, number])), 22), GRIS, x, h, z)
      for (let k = 0; k < 22; k++) { const g = k * Math.PI / 11; m.add(new THREE.SphereGeometry(r * 0.14, 5, 4), GRIS, x + Math.sin(g) * r, h + 0.06, z + Math.cos(g) * r) }
      m.prisma(alto, 10, h + 0.04, h + 1.3, x, z, GRIS, alto * 0.8)
    }
    m.caja(1.9, 1.9, y + 0.8, y + 2, x, z, GRIS).add(new THREE.LatheGeometry([[0.75, 0], [0.95, 0.35], [0.8, 0.75], [0.45, 1], [0.55, 1.2]].map(p => new THREE.Vector2(...p as [number, number])), 16), GRIS, x, y + 2, z)
    taza(2.2, y + 3.5, 0.55); taza(1.45, y + 5.1, 0.5)
    m.prisma(0.62, 4, y + 6.2, y + 9, x, z, GRIS, 0.32).prisma(0.32, 4, y + 9, y + 9.5, x, z, GRIS, 0.02)
  }
  for (const [x, n, h, w, desde] of [[2289, -553, 15, 4.2, 0.22], [2313, -567, 13, 3.8, 0.25], [2340.5, -558, 21, 2.7, 0.12], [2372, -560, 14, 4.4, 0.28], [2345, -573, 12, 3.6, 0.24], [2368, -578, 17, 2.5, 0.14]]) cedro(m, x, suelo(x, n), -n, h, w, desde)
  for (const [x, n] of [[2280, -545], [2319, -549], [2340, -551], [2381, -555], [2317, -571], [2341, -576]]) {
    const y = suelo(x, n)
    m.caja(1, 1, y - 0.4, y + 0.8, x, -n, OSCURA).caja(0.62, 0.62, y + 0.8, y + 4, x, -n, CANTERA).caja(0.95, 0.95, y + 4, y + 4.3, x, -n, CLARA).add(new THREE.SphereGeometry(0.32, 8, 6).scale(1, 1.4, 1), CLARA, x, y + 4.7, -n)
    m.caja(0.7, 0.07, y + 3.6, y + 3.66, x + 0.6, -n, HIERRO).prisma(0.16, 6, y + 2.9, y + 3.4, x + 0.85, -n, '#f3dfb2', 0.24)
  }
  return m
}
