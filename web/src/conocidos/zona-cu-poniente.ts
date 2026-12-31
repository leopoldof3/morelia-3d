import * as THREE from 'three'
import { azar } from '../datos'
import type { Modelo } from '../modelo'
import { palma } from '../oriente'
import { lados, type Lienzo, type Punto } from '../palacios'
import { cuerpo, type Clase, type Obra, type Taller } from './taller'

type P3 = [x: number, norte: number, alto: number]
type Lado = [Punto, Punto]
type Pon = (g: THREE.BufferGeometry, a: number, y: number) => void
const RAD = Math.PI / 180, PASTO = '#8a9f66', SETO = '#667f4b', BRONCE = '#36332f'
const rango = (n: number) => Array.from({ length: n }, (_, i) => i)

// ── Geometría suelta ──────────────────────────────────────────────

/** Caras planas convexas dadas por sus esquinas. Miran hacia afuera del punto `dentro`; sin él, hacia arriba. */
function caras(m: Modelo, color: string, dentro: P3 | null, ...polis: P3[][]) {
  const pos: number[] = [], V = (q: P3) => new THREE.Vector3(q[0], q[2], -q[1])
  for (const p of polis) for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[0], p[i], p[i + 1]].map(V), n = b.clone().sub(a).cross(c.clone().sub(a)), bien = dentro ? n.dot(a.clone().sub(V(dentro))) > 0 : n.y > 0
    for (const q of bien ? [a, b, c] : [a, c, b]) pos.push(q.x, q.y, q.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  return m.add(g, color)
}
/** Cuerpo convexo entre dos contornos del mismo número de esquinas, el de abajo y el de arriba. */
function tronco(m: Modelo, abajo: P3[], arriba: P3[], color: string, tapa = color, piso?: string) {
  const c = [...abajo, ...arriba], d = [0, 1, 2].map(i => c.reduce((s, p) => s + p[i], 0) / c.length) as P3
  caras(m, color, d, ...abajo.map((p, i) => { const j = (i + 1) % abajo.length; return [p, abajo[j], arriba[j], arriba[i]] }))
  caras(m, tapa, d, arriba)
  if (piso) caras(m, piso, d, abajo)
  return m
}
/** Losa inclinada: esquinas por arriba, con su canto y su plafón. */
const placa = (m: Modelo, arriba: P3[], grueso: number, color: string, canto = color, plafon = canto) => tronco(m, arriba.map(p => [p[0], p[1], p[2] - grueso]), arriba, canto, color, plafon)
/** Barra recta entre dos puntos. */
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1]), l = p.distanceTo(q)
  const g = new THREE.BoxGeometry(ancho, peralte, l).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Tubo entre dos puntos, con un radio en cada extremo. */
const palo = (a: P3, b: P3, r0: number, r1 = r0, n = 8) => {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1])
  return new THREE.CylinderGeometry(r1, r0, p.distanceTo(q), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Piso, pasto o agua que sigue el terreno. */
function manto(t: Taller, contorno: Punto[], color: string, sube = 0.12, huecos: Punto[][] = [], k: Clase = 'liso') {
  const V = (r: Punto[]) => r.map(p => new THREE.Vector2(...p)), sale: P3[][] = []
  const parte = (a: Punto, b: Punto, c: Punto) => {
    const l = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ d: Math.hypot(p[0] - q[0], p[1] - q[1]), p, q, r })).sort((u, v) => v.d - u.d)[0]
    if (l.d < 16) return void sale.push([a, b, c].map(p => [...p, t.suelo(...p) + sube] as P3))
    const m: Punto = [(l.p[0] + l.q[0]) / 2, (l.p[1] + l.q[1]) / 2]
    parte(l.p, m, l.r); parte(m, l.q, l.r)
  }
  const cc = lados(contorno).map(l => l[0]), todos = [cc, ...huecos].flat()
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(cc), huecos.map(V))) parte(todos[a], todos[b], todos[c])
  caras(t[k], color, null, ...sale)
}
/** Banda de ancho fijo sobre el terreno: rayas, guarniciones y andadores. */
function raya(t: Taller, linea: Punto[], ancho: number, color: string, sube = 0.16) {
  linea.slice(1).forEach((q, i) => {
    const p = linea[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), u = -(q[1] - p[1]) / L * ancho / 2, v = (q[0] - p[0]) / L * ancho / 2, n = Math.ceil(L / 14)
    for (const k of rango(n)) { const [a, b] = [k / n, (k + 1) / n].map(s => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]), z = (x: number, y: number): P3 => [x, y, t.suelo(x, y) + sube]; caras(t.liso, color, null, [z(a[0] - u, a[1] - v), z(b[0] - u, b[1] - v), z(b[0] + u, b[1] + v), z(a[0] + u, a[1] + v)]) }
  })
}
/** Punto a distancia r y acimut az (grados desde el norte, hacia el oriente). */
const polar = (c: Punto, r: number, az: number): Punto => [c[0] + Math.sin(az * RAD) * r, c[1] + Math.cos(az * RAD) * r]
const arco = (c: Punto, r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => polar(c, r, a0 + (a1 - a0) * i / n))
/** Tramos rectos de un muro curvo, vistos desde afuera y de izquierda a derecha. */
const tramos = (c: Punto, r: number, a0: number, a1: number, n: number): Lado[] => { const p = arco(c, r, a1, a0, n); return p.slice(1).map((q, i) => [p[i], q]) }
/** Los mismos ejes de `aparte`, pero en puntos de la ciudad: x a la derecha de quien mira el frente, z hacia él. */
const ejes = (c: Punto, rumbo: number) => (x: number, z: number): Punto => { const s = Math.sin(rumbo * RAD), k = Math.cos(rumbo * RAD); return [c[0] - k * x + s * z, c[1] + s * x + k * z] }
const entre = (p: Punto, q: Punto, s: number): Punto => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
const caja4 = (x0: number, x1: number, z0: number, z1: number, y: number): P3[] => [[x0, -z0, y], [x1, -z0, y], [x1, -z1, y], [x0, -z1, y]]

/** Trazos de cada letra sobre una cuadrícula de 4 por 6. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], B: [[0, 0, 0, 6], [0, 6, 3.4, 6], [3.4, 6, 3.4, 3.2], [0, 3.1, 3.8, 3.1], [3.9, 3, 3.9, 0], [3.9, 0, 0, 0]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]], D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]],
  E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]], F: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3]], G: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 2.8], [4, 2.8, 2.2, 2.8]],
  H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], J: [[3.4, 6, 3.4, 0], [3.4, 0, 0.4, 0], [0.4, 0, 0.4, 1.8]], L: [[0, 6, 0, 0], [0, 0, 4, 0]], M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]],
  N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 1, 0, 5], [0, 5, 1.2, 6], [1.2, 6, 2.8, 6], [2.8, 6, 4, 5], [4, 5, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 1.2, 0], [1.2, 0, 0, 1]],
  P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]], S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]], V: [[0, 6, 2, 0], [2, 0, 4, 6]], Z: [[0, 6, 4, 6], [4, 6, 0, 0], [0, 0, 4, 0]],
}
LETRAS.Í = [...LETRAS.I, [1.8, 7, 2.8, 7.8]]; LETRAS.Ó = [...LETRAS.O, [1.6, 7, 2.8, 7.8]]
/** Letras sueltas de barras, centradas en el renglón. */
function rotulo(texto: string, h: number, pon: Pon) {
  const u = h / 6, paso = u * 5.6, L = paso * texto.length - u * 1.6
  ;[...texto].forEach((c, i) => LETRAS[c]?.forEach(([x0, y0, x1, y1]) => {
    const d = Math.hypot(x1 - x0, y1 - y0) * u
    pon(new THREE.BoxGeometry(d + u * 0.8, u * 0.8, 0.07).rotateZ(Math.atan2(y1 - y0, x1 - x0)), i * paso - L / 2 + (x0 + x1) / 2 * u, (y0 + y1) / 2 * u)
  }))
}

// ── Jardín y gente de bronce ──────────────────────────────────────

/** Copa con bultos, para que no se lea como esfera; `cubo` la deja podada en bloque. */
function copa(r: number, h: number, semilla: number, cubo: boolean, d = 2) {
  const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, e = cubo ? 0.62 : 0.95
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], f = (Math.abs(x) ** (2 / e) + Math.abs(y) ** (2 / e) + Math.abs(z) ** (2 / e)) ** (-e / 2) * (1 + 0.1 * Math.sin(x * 9 + y * 7 + semilla) * Math.cos(z * 8 - y * 5) + 0.05 * Math.sin(y * 17 + x * 13 + z * 11))
    p.setXYZ(i, x * f, y * f, z * f)
    const n = new THREE.Vector3(x + 0.4 * Math.cos(x * 9 + y * 6), y + 0.25 * Math.sin(y * 15 + x * 12), z - 0.4 * Math.sin(z * 9 - y * 5)).normalize()
    g.attributes.normal.setXYZ(i, n.x, n.y, n.z)
  }
  return g.scale(r, h, r)
}
/** Ficus podado en bloque con el tronco encalado. */
function ficus(t: Taller, x: number, n: number, h: number, r: number) {
  const b = t.suelo(x, n), alto = h * 0.29
  t.liso.prisma(0.2, 7, b - 0.4, b + 1.4, x, -n, '#e9e5dc').prisma(0.17, 7, b + 1.3, b + h - alto * 1.4, x, -n, '#7a6248')
  for (const i of rango(3)) t.liso.add(palo([x, n, b + h - alto * 2.3], [x + Math.cos(i * 2.1) * r * 0.5, n + Math.sin(i * 2.1) * r * 0.5, b + h - alto * 1.3], 0.13, 0.08, 5), '#7a6248')
  t.liso.add(copa(r, alto, x, true), ['#7f9364', '#738758', '#8a9d6c'][Math.abs(Math.round(x)) % 3], x, b + h - alto, -n)
}
/** Ciprés alto y cerrado. */
function cipres(t: Taller, x: number, n: number, h: number, r: number) {
  const b = t.suelo(x, n)
  t.liso.prisma(0.25, 6, b - 0.5, b + 1.2, x, -n, '#6f5b46')
  for (const [y, k, a] of [[0.36, 1, 0.33], [0.6, 0.78, 0.28], [0.82, 0.42, 0.18]]) t.liso.add(copa(r * k, h * a, x + y, false), ['#4d6245', '#465a3f', '#54694a'][Math.round(y * 10) % 3], x, b + h * y, -n)
}
/** Seto recortado a lo largo de una línea. */
function seto(t: Taller, linea: Punto[], ancho: number, alto: number, color = SETO) {
  linea.slice(1).forEach((q, i) => { const p = linea[i], h = (c: Punto): P3 => [...c, t.suelo(...c) + alto / 2 - 0.15]; viga(t.liso, h(p), h(q), ancho, alto + 0.3, color) })
}
const mata = (t: Taller, x: number, n: number, r: number, color: string, y = t.suelo(x, n)) => t.liso.add(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.8, 1), color, x, y + r * 0.45, -n)
/** Luminaria de plaza de uno o dos brazos. */
function farol(t: Taller, x: number, n: number, h: number, color: string, giro = 0, dos = true) {
  const b = t.suelo(x, n), s = Math.sin(giro), c = Math.cos(giro)
  t.liso.prisma(0.1, 7, b - 0.5, b + h, x, -n, color, 0.06)
  for (const d of dos ? [-1, 1] : [1]) { t.liso.add(palo([x, n, b + h - 0.1], [x + c * d * 1.5, n + s * d * 1.5, b + h + 0.5], 0.04, 0.04, 5), color).add(new THREE.BoxGeometry(0.75, 0.09, 0.26), '#e9e4d2', x + c * d * 1.7, b + h + 0.52, -n - s * d * 1.7, giro) }
}
/** Barandal ligero o cerca de barras sobre una línea. */
function cerca(t: Taller, linea: Punto[], alto: number, paso: number, color: string, y?: number, grueso = 0.06) {
  linea.slice(1).forEach((q, i) => {
    const p = linea[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / paso)), h = (c: Punto) => y ?? t.suelo(...c)
    for (const s of [alto * 0.12, alto - 0.05]) viga(t.liso, [...p, h(p) + s], [...q, h(q) + s], grueso, grueso, color)
    for (const k of rango(n + 1)) { const c = entre(p, q, k / n); t.liso.caja(grueso, grueso, h(c) - 0.3, h(c) + alto, c[0], -c[1], color) }
  })
}
/** Escalinata sobre un lado: baja de y1 a y0 hacia afuera del lado. */
function grada(t: Taller, l: Lienzo, a0: number, a1: number, y0: number, y1: number, n: number, huella: number, color: string, f = 0) {
  for (const i of rango(n)) l.bloque(a0, a1, y0 - 2, y1 - (y1 - y0) * i / n, f + (i ? i * huella : 0) - (i ? 0.02 : 0), f + (i + 1) * huella, i % 2 ? color : new THREE.Color(color).multiplyScalar(0.95).getStyle())
}

// ── Muros con vanos metidos ───────────────────────────────────────

type Fila = { y0: number; y1: number; /** eje y ancho de cada vano */ vanos: [number, number][] }
type Pano = { y0: number; y1: number; color: string; filas: Fila[]; a0?: number; a1?: number; f?: number; fondo?: number; vidrio?: string; marco?: string; clase?: Clase; hiladas?: string; junta?: number; repisa?: string }
/** Vanos iguales repartidos entre dos medidas. */
const parejos = (a0: number, a1: number, n: number, w: number): [number, number][] => rango(n).map(i => [a0 + (a1 - a0) * (i + 0.5) / n, w])
/** Muro de un lado con sus ventanas metidas de verdad: machones, bandas corridas y vidrio al fondo. */
function pano(t: Taller, lado: Lado, o: Pano) {
  const m = t.lienzo(o.clase ?? 'liso', lado), v = t.lienzo('vidrio', lado), a0 = o.a0 ?? 0, a1 = o.a1 ?? m.largo, f = o.f ?? 0, d = o.fondo ?? 0.3
  const muro = (p: number, q: number, y0: number, y1: number) => { if (q - p > 0.01 && y1 - y0 > 0.01) m.bloque(p, q, y0, y1, f - d - 0.12, f, o.color) }
  let y = o.y0
  for (const r of [...o.filas].sort((p, q) => p.y0 - q.y0)) {
    muro(a0, a1, y, r.y0)
    let a = a0
    for (const [c, w] of [...r.vanos].sort((p, q) => p[0] - q[0])) {
      muro(a, c - w / 2, r.y0, r.y1)
      v.bloque(c - w / 2, c + w / 2, r.y0, r.y1, f - d - 0.1, f - d, o.vidrio ?? '#5c7480')
      if (o.marco) { for (const s of [-1, 1]) m.bloque(c + s * (w / 2 - 0.05) - 0.05, c + s * (w / 2 - 0.05) + 0.05, r.y0, r.y1, f - d, f - d + 0.08, o.marco); m.bloque(c - w / 2, c + w / 2, r.y1 - 0.09, r.y1, f - d, f - d + 0.08, o.marco).bloque(c - w / 2, c + w / 2, r.y0 + (r.y1 - r.y0) * 0.24, r.y0 + (r.y1 - r.y0) * 0.24 + 0.07, f - d, f - d + 0.07, o.marco) }
      if (o.repisa) m.bloque(c - w / 2 - 0.06, c + w / 2 + 0.06, r.y0 - 0.1, r.y0, f - d, f + 0.08, o.repisa)
      a = c + w / 2
    }
    muro(a, a1, r.y0, r.y1)
    y = r.y1
  }
  muro(a0, a1, y, o.y1)
  // Juntas de las hiladas, cortadas donde hay ventana
  if (o.hiladas) for (let h = o.y0 + 3 + (o.junta ?? 0.6); h < o.y1 - 0.2; h += o.junta ?? 0.6) {
    const r = o.filas.find(q => h > q.y0 - 0.12 && h < q.y1 + 0.02)
    let a = a0
    for (const [c, w] of r ? [...r.vanos].sort((p, q) => p[0] - q[0]) : []) { m.bloque(a, c - w / 2 - 0.02, h - 0.022, h + 0.022, f, f + 0.012, o.hiladas); a = c + w / 2 + 0.02 }
    m.bloque(a, a1, h - 0.022, h + 0.022, f, f + 0.012, o.hiladas)
  }
  return m
}

// ── Monumento a Lázaro Cárdenas ───────────────────────────────────

/** Hombre de traje, de pie, de 1.75 de alto: mano derecha recargada y sombrero en la izquierda. */
function general(): THREE.BufferGeometry[] {
  const saco = new THREE.LatheGeometry([[0.2, 0.74], [0.215, 0.8], [0.2, 1], [0.205, 1.2], [0.225, 1.36], [0.19, 1.45], [0.08, 1.5], [0.07, 1.56]].map(p => new THREE.Vector2(...p)), 16).scale(1.12, 1, 0.68)
  const e = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z)
  return [
    saco, e(0.1, 0, 1.65, 0.02, 0.85, 1.2, 1), e(0.103, 0, 1.68, -0.005, 0.88, 1.12, 1), e(0.02, 0, 1.64, 0.125),
    ...[-1, 1].flatMap(s => [palo([s * 0.12, -0.02, 0.05], [s * 0.095, 0, 0.8], 0.075, 0.105, 10), e(0.085, s * 0.13, 0.05, 0.08, 0.8, 0.62, 1.75)]),
    palo([-0.22, 0, 1.4], [-0.4, -0.02, 1.2], 0.08, 0.062, 9), palo([-0.4, -0.02, 1.2], [-0.66, -0.06, 1.12], 0.062, 0.045, 9), e(0.05, -0.7, 1.11, 0.07, 1.3, 0.7, 1),
    palo([0.22, 0, 1.4], [0.31, 0, 1.1], 0.08, 0.062, 9), palo([0.31, 0, 1.1], [0.33, -0.08, 0.82], 0.062, 0.045, 9), e(0.05, 0.33, 0.78, 0.09),
    e(0.075, -0.225, 1.39, 0), e(0.075, 0.225, 1.39, 0),
    new THREE.CylinderGeometry(0.2, 0.2, 0.025, 18).rotateZ(Math.PI / 2 - 0.2).rotateY(-0.5).translate(0.4, 0.66, 0.1), new THREE.SphereGeometry(0.11, 12, 6, 0, 6.3, 0, 1.6).rotateZ(-Math.PI / 2 - 0.2).rotateY(-0.5).translate(0.41, 0.66, 0.1),
    new THREE.BoxGeometry(0.05, 0.26, 0.02).translate(0, 1.33, 0.142),
  ]
}
const PLAZA: Punto[] = [[-1566.2, -32.8], [-1512, -29], [-1487, -27.4], [-1502.9, -39.8], [-1551.3, -89.8], [-1576.4, -110.9], [-1584.4, -109.3], [-1595.4, -99], [-1596.9, -93.6], [-1585.9, -64.7], [-1573.6, -37.9]]
function obelisco(t: Taller) {
  const C: Punto = [-1564.5, -69], G = 48, W = ejes(C, G), ALTO = 0.42, b = t.suelo(...C) + ALTO, PIEDRA = '#a88b7b', NEGRA = '#4b4644', CONCRETO = '#b9b4aa'
  // Explanada de adoquín, con gradas por el poniente y el norte
  manto(t, PLAZA, '#ab8f86', ALTO)
  lados(PLAZA).forEach(l => {
    const m = t.lienzo('liso', l), y = Math.min(t.suelo(...l[0]), t.suelo(...l[1])), alto = Math.max(t.suelo(...l[0]), t.suelo(...l[1])) + ALTO, grada = l[1][0] < l[0][0] - 1 && l[0][1] > -45 || l[0][0] < -1573 && l[0][1] > -95
    m.bloque(0, m.largo, y - 1.5, alto + 0.02, -0.35, 0, '#cdbcb0')
    if (grada) for (const i of [0, 1]) m.bloque(0, m.largo, y - 1.5, alto - 0.14 * (i + 1), i * 0.4 - 0.02, (i + 1) * 0.4, i ? '#bfaea2' : '#c8b7ab')
  })
  for (const r of [14, 22, 30]) raya(t, arco(C, r, r > 20 ? 20 : 0, r > 25 ? 60 : r > 20 ? 80 : 95, 8), 0.45, '#cfbcb0', ALTO + 0.04)
  // Prado con seto detrás del monumento
  const D = W(0, -0.6)
  manto(t, [...arco(D, 9.6, G + 84, G + 292, 26), ...arco(D, 4.4, G + 292, G + 84, 14)], PASTO, ALTO + 0.12)
  seto(t, arco(D, 9.6, G + 84, G + 292, 26), 0.6, 1)
  for (const [r, a, c] of [[7, 100, '#9b5a62'], [7.6, 118, '#6f8a52'], [6.8, 255, '#a3696a'], [7.8, 275, '#6f8a52'], [8, 185, '#7d9560']] as const) mata(t, ...polar(D, r, G + a), 0.75, c, b)
  // Estrado de piedra negra con ábside, y sus gradas al frente
  const estrado = [W(-7.6, 0), W(-7.6, 18.3), W(7.75, 18.3), W(7.75, 14), W(11.2, 5), W(11.2, -1.4), W(4.2, -1.4), ...arco(D, 4.2, G + 270 - 8, G + 98, 12)]
  cuerpo(t, estrado, { y0: b - 1, y1: b + 0.95, color: NEGRA, techo: '#8d827b', pretil: 0.04 })
  const fr = t.lienzo('liso', [W(-7.6, 18.3), W(7.75, 18.3)])
  for (const i of rango(5)) fr.bloque(3.5, fr.largo - 3.5, b - 1, b + 0.8 - i * 0.16, i * 0.38 - (i ? 0.02 : 0), (i + 1) * 0.38, i % 2 ? '#8b827b' : '#978d86')
  t.aparte(...C, G, s => {
    const m = s.tosco, y = 0.95, T = 5.5, r = azar(1986), tono = ['#a88b7b', '#98796a', '#b39584', '#a1827a', '#bb9f8c']
    // Base, muro donde recarga la mano y pedestal de la estatua
    m.caja(3.6, 3.6, y - 1, y + T, 0, 0, PIEDRA).caja(4.4, 1.9, y - 1, y + T, 3.9, 0.6, '#a18474')
    tronco(m, [[3.9, -1.75, y - 1], [9.4, -1.95, y - 1], [10.3, -1.2, y - 1], [10.3, 0.6, y - 1], [3.9, 0.6, y - 1]], [[3.9, -1.75, y + 2.8], [9.4, -1.95, y + 2.8], [10.3, -1.2, y + 2.8], [10.3, 0.6, y + 2.8], [3.9, 0.6, y + 2.8]], '#9e8171', '#b0a094')
    s.cantera.caja(3.72, 3.72, y + T - 0.02, y + T + 0.12, 0, 0, '#9d8a7c').caja(4.44, 2.02, y + T - 0.02, y + T + 0.1, 3.9, 0.6, '#9d8a7c').caja(6.4, 0.16, y + 1.05, y + 1.2, 7, 1.92, '#6e4f42')
    // Sillares salientes: finos al frente, rústicos en los costados
    for (const f of rango(11)) {
      const h = T / 11, y0 = y + f * h
      for (let a = -1.8 - (f % 2) * 0.35; a < 5.9;) { const w = 0.55 + r() * 0.75, a0 = Math.max(a, -1.8), a1 = Math.min(a + w, a < 1.8 ? 1.8 : 6.1), z = a < 1.8 ? 1.8 : 1.55; if (a1 - a0 > 0.2 && !(a > 4 && f < 6)) m.caja(a1 - a0 - 0.04, 0.12, y0 + 0.02, y0 + h - 0.02, (a0 + a1) / 2, z, tono[Math.floor(r() * 5)]); a = a1 === 1.8 ? 1.81 : a + w }
      for (const x of [-1.8, 1.8]) for (let z = -1.8; z < 1.75;) { const w = 0.5 + r() * 0.6, z1 = Math.min(z + w, 1.8), g = 0.16 + r() * 0.28; if (x < 0 || f > 9) m.caja(g, z1 - z - 0.05, y0 + 0.03, y0 + h - 0.03, x, (z + z1) / 2, tono[Math.floor(r() * 5)]); z = z1 }
      if (f < 6) for (let a = 3.95 + (f % 2) * 0.3; a < 9.3;) { const w = 0.6 + r() * 0.7, a1 = Math.min(a + w, 9.4); if (a1 - a > 0.2) m.caja(a1 - a - 0.04, 0.1, y0 + 0.02, Math.min(y0 + h - 0.02, y + 2.78), (a + a1) / 2, 1.75 + (a - 3.9) * 0.036 + 0.03, tono[Math.floor(r() * 5)]); a = a1 }
    }
    rotulo('LAZARO CARDENAS', 0.27, (g, a, h) => m.add(g, '#5a4136', a, y + 4.55 + h, 1.9))
    // Fuste de concreto: se adelgaza hacia arriba y lleva una canal a todo lo alto en dos caras
    const y0 = y + T + 0.1, y1 = y0 + 25, a = 1.6, c = 1.25
    for (const z of [-1, 1]) tronco(s.muro, caja4(-a, a, z * 0.3, z * a, y0), caja4(-c, c, z * 0.24, z * c, y1).map(p => [p[0], p[1], y1 + p[0] * 0.18] as P3), CONCRETO, '#a5a096')
    tronco(s.muro, caja4(-a + 0.42, a - 0.42, -0.3, 0.3, y0), caja4(-c + 0.36, c - 0.36, -0.24, 0.24, y1 - 0.1), '#847e74')
    s.liso.prisma(0.06, 5, y1, y1 + 0.75, 0, 0, '#4b4644', 0.02)
    // Estatua de bronce
    for (const g of general()) s.liso.add(g.scale(2.38, 2.38, 2.38), BRONCE, 7.4, y + 2.86, 0.7)
    s.liso.caja(1.7, 1.3, y + 2.8, y + 2.9, 7.4, 0.8, BRONCE)
  }, b)
  // Jardineras, ficus podados, bancas y parada de autobús
  for (const p of [[-1554.8, -40.8], [-1581.4, -100.1]] as Punto[]) { t.liso.prisma(2.6, 6, b - 1, b + 0.55, p[0], -p[1], '#cdbcb0').prisma(2.3, 6, b, b + 0.62, p[0], -p[1], '#8a9f66'); mata(t, ...p, 1.1, '#6f8a52', b + 0.5) }
  for (const i of rango(9)) { const p = i < 8 ? entre([-1572.6, -43.5], [-1593.2, -90], i / 7) : [-1558.5, -36.4] as Punto; ficus(t, ...p, 4.9 + i % 3 * 0.2, 2.1); t.liso.caja(1.5, 1.5, b - 1, b + 0.05, p[0], -p[1], '#6d5b48', 0.4) }
  const P: Lado = [[-1549.5, -84.6], [-1504.5, -40.6]], l = t.lienzo('liso', P)
  for (const i of rango(5)) { const a = 8 + i * 12.5, y = b - 0.05; l.bloque(a - 4, a + 4, y + 2.75, y + 2.9, 0.4, 2.7, '#6b2040').bloque(a - 4, a + 4, y + 0.5, y + 0.62, 0.55, 1, '#d8d2c8'); for (const s of [-3.6, 3.6]) l.bloque(a + s - 0.07, a + s + 0.07, y - 0.4, y + 2.75, 0.5, 0.64, '#6b2040'); t.lienzo('vidrio', P).bloque(a - 3.5, a + 3.5, y + 0.4, y + 2.4, 0.45, 0.52, '#8fa3a8') }
  for (const [x, n] of [[-1545, -36], [-1590, -80], [-1534, -72]] as Punto[]) farol(t, x, n, 8, '#3d5a4a', 0.8)
}

// ── Estación Obelisco del teleférico ──────────────────────────────

const ACERO = '#3b3e43'
function estacionObelisco(t: Taller) {
  const C: Punto = [-1612, -136], PANEL = '#ded6cc', b = t.suelo(...C)
  manto(t, [[-1609.6, -103.5], [-1582.5, -123.6], [-1622.8, -162], [-1629.4, -151.6]], '#b9b2a9', 0.1)
  t.aparte(...C, 240, s => {
    const m = s.muro, l = s.liso, P = 8.9
    // Cuerpo de tableros de concreto, cerrado al norte y abierto en columnas al sur
    const planta: Punto[] = [[-13, 15.5], [7, 16.8], [11.5, -4], [-13, -1.5]]
    lados(planta).forEach(q => { const w = s.lienzo('muro', q); w.bloque(0, w.largo, -3, P, -0.4, 0, PANEL); for (let a = 2.4; a < w.largo - 0.5; a += 2.4) w.bloque(a - 0.03, a + 0.03, 0, P, 0, 0.03, '#b3a99e'); w.bloque(0, w.largo, 4.4, 4.46, 0, 0.03, '#b3a99e') })
    m.caja(4.8, 9, -3, 12.4, -10.6, -2.6, '#e2dbd2').caja(5, 7.6, -3, 13.6, -5.8, 1.6, '#d9d1c6')
    for (const y of [3, 6, 9, 12]) m.caja(4.84, 9.04, y, y + 0.05, -10.6, -2.6, '#b3a99e').caja(5.04, 7.64, y + 0.6, y + 0.65, -5.8, 1.6, '#b3a99e')
    s.vidrio.caja(0.1, 1.7, 3.2, 5, -13.02, -1.2, '#3e484e').caja(1.8, 0.1, 3.2, 5, -10.6, 1.92, '#3e484e')
    for (const x of [-7.2, -6.7]) l.caja(0.16, 0.1, 9.4, 12.4, x, 5.42, '#5b5650')
    // Andén: losa volada, pretil blanco y barandal
    const anden: Punto[] = [[-17.5, 12.5], [-15.5, 16], [7.6, 17.6], [16, -9.5], [16, -13.8], [-4.8, -14.6], [-4.8, -1], [-17.5, 2]]
    s.losa('liso', anden, P + 0.35, '#a8a49d'); s.losa('liso', anden, P - 0.35, '#8f8a83')
    lados(anden).forEach(q => { const w = s.lienzo('liso', q); w.bloque(0, w.largo, P - 0.4, P + 1.15, -0.25, 0, '#e8e8e6') })
    for (const [x, z] of [[-1, 13], [4.8, 13], [10.8, 13], [15, 12.4], [12.2, 1.5], [4.6, 5.4], [-15.5, -10]]) m.caja(1.15, 1.15, -3, P - 0.3, x, z, '#b8b0a6')
    for (const z of [5.4, 13]) m.caja(17, 0.8, P - 1.4, P - 0.3, 6.4, z, '#d8d6d1')
    // Vestíbulo de vidrio al fondo del andén y cuarto de máquinas
    s.vidrio.caja(16, 7, P + 0.3, 13.2, -0.5, -12.6, '#5d727c'); m.caja(16.6, 7.6, 13.2, 13.6, -0.5, -12.6, '#d8d6d1')
    s.vidrio.caja(13, 5, P + 0.3, 12.4, 4, 8.6, '#33393d')
    // Celosía blanca que envuelve la esquina
    const celosia = (p: Punto, q: Punto, y0: number, y1: number, n: number) => {
      const w = s.lienzo('liso', [p, q]), L = w.largo, f = 0.55, h = (y1 - y0) / 3
      const barra = (a0: number, z0: number, a1: number, z1: number, g: number) => w.pon(new THREE.BoxGeometry(Math.hypot(a1 - a0, z1 - z0), g, g).rotateZ(Math.atan2(z1 - z0, a1 - a0)), '#ffffff', (a0 + a1) / 2, (z0 + z1) / 2, f)
      for (const y of [y0, y1]) barra(-f, y, L + f, y, 0.26)
      for (const k of [1, 2]) barra(0, y0 + k * h, L, y0 + k * h, 0.1)
      for (const i of rango(n + 1)) barra(i * L / n, y0, i * L / n, y1, i % 2 ? 0.1 : 0.18)
      for (const i of rango(n)) for (const k of rango(3)) if ((i + k) % 2 || k === 1) { barra(i * L / n, y0 + k * h, (i + 1) * L / n, y0 + (k + 1) * h, 0.06); barra(i * L / n, y0 + (k + 1) * h, (i + 1) * L / n, y0 + k * h, 0.06) }
    }
    celosia([-5, -15], [11.4, -15], 7.3, 13.4, 14); celosia([-5, -4.4], [-5, -15], 7.3, 13.4, 9); celosia([11.9, -14], [16.4, -14], 7.6, 12.4, 4); celosia([16.4, -14], [16.4, -5], 7.6, 12.4, 7)
    // Dos techos blancos de canto oscuro, encimados
    placa(l, [[-20.5, 20.3, 19.3], [10.8, 21, 17.7], [11.6, 0, 17.7], [-20, -0.6, 19.3]], 0.95, '#ffffff', ACERO, '#c9ccce')
    placa(l, [[-9.6, -1, 18.5], [18.8, -1.6, 20.6], [18.4, -19.6, 20.4], [-9.4, -19, 18.3]], 0.95, '#ffffff', ACERO, '#c9ccce')
    for (const [x, z, w, h] of [[-6, -14, 9, 18.64], [2, 8, 13, 19.42], [7, 13, 11, 19.72]]) l.add(new THREE.BoxGeometry(w, 0.12, 0.5).rotateZ(z > 0 ? 0.071 : -0.051), '#c3c6c8', x, h + (z > 0 ? 0.1 : 0.02), z)
    for (const x of [-15.5, -7.5, 0.5, 7.5]) for (const z of [-17.2, -2.6]) l.caja(0.42, 0.42, P, 17.9 - (x > 5 ? 0.8 : 0), x, z, ACERO)
    for (const x of [-3, 4, 11, 15.6]) for (const z of [4, 13.4]) l.caja(0.45, 0.45, P, 18 + (x + 11) * 0.07, x, z, ACERO)
    for (const z of [-17.2, -2.6]) viga(l, [-19.6, -z, 18.1], [10, -z, 16.6], 0.3, 0.55, ACERO)
    for (const z of [4, 13.4]) viga(l, [-9, -z, 17.5], [18, -z, 19.4], 0.3, 0.55, ACERO)
    for (const x of [-3, 4, 11]) for (const z of [4, 13.4]) for (const d of [-2.2, 2.2]) viga(l, [x, -z, 15.4 + (x + 11) * 0.07], [x + d, -z, 17.6 + (x + 11 + d) * 0.07], 0.2, 0.2, ACERO)
    // Tren de poleas en diagonal y sus tornapuntas
    const G = '#aeb3b6', r0: P3 = [-19, 9.6, 14.6], r1: P3 = [18.5, -10.8, 14.6], en = (k: number, u = 0, y = 0): P3 => [r0[0] + (r1[0] - r0[0]) * k + u * 0.478, r0[1] + (r1[1] - r0[1]) * k + u * 0.878, r0[2] + y]
    for (const u of [-1.6, 1.6]) { viga(l, en(-0.06, u), en(1.06, u), 0.45, 0.7, G); viga(l, en(-0.02, u, 1.3), en(1.02, u, 1.3), 0.14, 0.14, '#d9dcdd'); for (const k of rango(15)) viga(l, en(k / 14, u, 0.2), en(k / 14, u, 1.35), 0.1, 0.1, '#d9dcdd') }
    for (const k of rango(12)) viga(l, en(k / 11, -1.8, 0.1), en(k / 11, 1.8, 0.1), 0.2, 0.2, '#8d9396')
    for (const k of [0.03, 0.97]) for (const u of [-1.6, 1.6]) l.add(new THREE.CylinderGeometry(1.5, 1.5, 0.22, 20), '#7f8588', en(k, u)[0], 15.2, -en(k, u)[1])
    l.add(palo([-15.5, 9.4, -0.5], en(-0.03), 0.6, 0.5, 12), G).add(palo([12.4, -7.5, -0.5], en(1.03), 0.6, 0.5, 12), G)
  }, b)
}

// ── Palacio de Justicia José María Morelos ────────────────────────

const ROSA = '#f1d0c7', JUNTA = '#d9b0a5', ROSADO = '#e8c0b5', MARCO = '#7fa19d', TECHO = '#b98f82'
/** Frontón partido con balaustradas y escudo de piedra, sobre un entablamento con dentículos. */
function porticoJusticia(s: Taller, F: number) {
  const m = s.liso, c = s.cantera, W = 15.2, Z = 5.6, y = F + 7.4
  for (const i of rango(6)) {
    const x = -13.8 + i * 5.52, z = Z - 0.95
    c.caja(1.75, 1.75, F - 0.3, F + 0.25, x, z, ROSA).prisma(0.8, 20, F + 0.25, F + 0.5, x, z, ROSA, 0.72)
    // Fuste estriado: veinte medias cañas vivas
    const sec = rango(40).map(k => { const a = k * Math.PI / 20, r = k % 2 ? 0.6 : 0.69; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r) })
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(sec), { depth: 6.2, bevelEnabled: false }).rotateX(-Math.PI / 2), p = g.attributes.position
    for (let k = 0; k < p.count; k++) { const e = 1 - p.getY(k) / 6.2 * 0.16; p.setX(k, p.getX(k) * e); p.setZ(k, p.getZ(k) * e) }
    g.computeVertexNormals()
    m.add(g, ROSA, x, F + 0.5, z)
    c.prisma(0.6, 20, F + 6.68, F + 6.95, x, z, ROSA, 0.86).caja(1.85, 1.85, F + 6.95, F + 7.4, x, z, ROSA)
  }
  // Plafón, arquitrabe liso, dentículos y cornisa
  m.caja(W * 2 - 0.6, Z + 1, y - 0.05, y + 0.25, 0, Z / 2 - 0.6, '#efd0b8')
  for (const i of rango(5)) for (const z of [1.4, 3.4]) m.caja(0.3, 0.3, y - 0.08, y - 0.03, -11 + i * 5.5, z, '#8d6e62')
  m.caja(W * 2, 1.1, y - 0.1, y + 1.75, 0, Z - 0.55, ROSA)
  for (const x of [-1, 1]) m.caja(1.1, Z, y - 0.1, y + 1.75, x * (W - 0.55), Z / 2 - 0.05, ROSA)
  m.caja(W * 2 + 0.3, Z + 0.2, y + 1.75, y + 2.3, 0, Z / 2 + 0.02, ROSADO)
  for (const i of rango(37)) m.caja(0.42, 0.32, y + 1.83, y + 2.24, -W + 0.2 + i * (W * 2 - 0.4) / 36, Z + 0.24, '#ecc4b7')
  for (const k of [-1, 1]) for (const i of rango(7)) m.caja(0.32, 0.42, y + 1.83, y + 2.24, k * (W + 0.27), Z - 0.5 - i * 0.82, '#ecc4b7')
  m.caja(W * 2 + 1.1, Z + 0.8, y + 2.3, y + 2.62, 0, Z / 2 + 0.05, ROSA)
  rotulo('PALACIO DE JUSTICIA JOSE M', 0.72, (g, a, h) => m.add(g, '#4a4546', a - 5.05, y + 0.5 + h, Z + 0.05))
  rotulo('A', 0.3, (g, a, h) => m.add(g, '#4a4546', a + 4.35, y + 0.94 + h, Z + 0.05)); rotulo('MORELOS', 0.72, (g, a, h) => m.add(g, '#4a4546', a + 7.6, y + 0.5 + h, Z + 0.05))
  // Tímpano hundido y dos vertientes que se cortan antes de encontrarse
  const b = y + 2.62, H = 3.3, alza = (x: number) => b + H * (1 - Math.abs(x) / (W + 0.4))
  caras(m, ROSADO, null, [[-W, -(Z - 1.3), b], [W, -(Z - 1.3), b], [0, -(Z - 1.35), b + H]]); caras(m, '#e3bbb0', [0, 40, b], [[-W, -(Z - 1.2), b], [W, -(Z - 1.2), b], [0, -(Z - 1.2), b + H - 0.25]])
  for (const k of [-1, 1]) {
    const x1 = k * 3.3
    placa(m, [[k * (W + 0.55), -(Z + 0.5), b + 0.12], [x1, -(Z + 0.5), alza(x1) + 0.12], [x1, 0.4, alza(x1) + 0.12], [k * (W + 0.55), 0.4, b + 0.12]], 0.42, TECHO, ROSA)
    caras(m, ROSADO, [k * 9, -Z, b], [[k * W, 0.3, b], [x1, 0.3, b], [x1, 0.3, alza(x1)]])
    // Balaustrada de piedra gris en el hueco
    c.caja(4.4, 0.4, b + 0.1, b + 0.4, k * 6, Z - 0.5, '#a08d84').caja(4.4, 0.4, b + 1.15, b + 1.4, k * 6, Z - 0.5, '#a08d84')
    for (const i of rango(8)) c.prisma(0.13, 6, b + 0.4, b + 1.15, k * 6 - 1.85 + i * 0.53, Z - 0.5, '#a08d84', 0.09)
    for (const x of [k * 8.3, k * 3.7]) c.caja(0.5, 0.5, b + 0.1, b + 1.55, x, Z - 0.5, '#a08d84')
    c.add(new THREE.TorusGeometry(0.75, 0.2, 6, 14, Math.PI), '#a08d84', k * 2.7, b + 0.35, Z - 0.35)
  }
  // Escudo en arco, sin su dibujo
  const e = new THREE.Shape(); e.moveTo(-1.6, 0).lineTo(-1.6, 1.9).absarc(0, 1.9, 1.6, Math.PI, 0, true).lineTo(1.6, 0).closePath()
  c.add(new THREE.ExtrudeGeometry(e, { depth: 0.7, bevelEnabled: false }), '#a08d84', 0, b + 0.3, Z - 1)
  c.add(new THREE.TorusGeometry(1.35, 0.17, 6, 22, Math.PI), '#b3a198', 0, b + 2.2, Z - 0.3)
  c.add(new THREE.CylinderGeometry(0.95, 0.75, 0.3, 14).rotateX(Math.PI / 2).scale(1, 1.25, 1), '#b9a89e', 0, b + 1.75, Z - 0.25)
  c.caja(3.8, 0.9, b, b + 0.35, 0, Z - 0.6, '#a08d84').add(new THREE.SphereGeometry(0.32, 9, 7), '#a08d84', 0, b + 3.95, Z - 0.65)
}
function justicia(t: Taller) {
  const C: Punto = [-1751.7, -332.2], G = 136, W = ejes(C, G), T = -20.1, F = T + 1.2, Q = F + 10.6
  const FONDO: Punto[] = [[-38, -36], [-38, -14], [37, -14], [37, -35], [13.5, -36.4], [9.4, -40], [-9.3, -40.5], [-13.4, -36.4]].map(p => W(p[0], p[1]))
  t.aparte(...C, G, s => {
    const muro = (p: Punto, q: Punto, filas: Fila[], frente = false) => pano(s, [[p[0], -p[1]], [q[0], -q[1]]], { y0: T - 4, y1: Q, color: ROSA, filas, hiladas: frente ? JUNTA : undefined, junta: 0.75, marco: frente ? MARCO : undefined, vidrio: '#5f8583', repisa: '#8f7f78' }), fila = (v: [number, number][], h = 2.3): Fila[] => [{ y0: F + 1.1, y1: F + 1.1 + h, vanos: v }, { y0: F + 5.7, y1: F + 5.7 + h, vanos: v }]
    const tapa = (r: Punto[], y: number) => { const p = r.map(c => [c[0], -c[1]] as Punto); s.losa('liso', p, y, TECHO); lados(p).forEach(q => { const l = s.lienzo('liso', q); l.bloque(0, l.largo, y - 0.3, y + 0.5, -0.35, 0.05, ROSADO) }) }
    // Cuerpo central: dos ejes de ventanas a la izquierda, siete tras el pórtico y uno a la derecha
    const arriba: [number, number][] = [[2.6, 2.5], [6.6, 2.3], ...parejos(9.8, 38, 7, 2.2), [42.3, 2.6]], abajo: [number, number][] = [[2.6, 2.5], [6.6, 2.3], [11.6, 2.1], [33.6, 2.1], [37, 2.1], [42.3, 2.6]]
    muro([-23.4, 0], [23.6, 0], [{ y0: F + 1.1, y1: F + 3.4, vanos: abajo }, { y0: F + 5.4, y1: F + 7.5, vanos: arriba }], true)
    muro([-23.4, -5.6], [-23.4, 0], []); muro([23.6, 0], [23.6, -2.7], [])
    // Vestíbulo hundido bajo el pórtico, con puertas de vidrio
    s.liso.caja(17, 0.5, F, F + 4.3, 0.2, 0.02, '#dcb2a7').caja(17.4, 0.9, F + 4.3, F + 4.75, 0.2, 0.1, ROSA)
    s.vidrio.caja(9, 0.2, F, F + 3.6, -2.4, 0.24, '#33454a'); for (const x of [-6.9, -4.6, -2.4, -0.1, 2.1]) s.liso.caja(0.14, 0.3, F, F + 3.7, x, 0.28, '#a9b4b2'); s.liso.caja(9.2, 0.34, F + 3.6, F + 3.75, -2.4, 0.27, '#a9b4b2')
    // Alas remetidas: la izquierda con ventanitas en grupo, la derecha con dos pisos parejos
    muro([-56, -5.7], [-23.4, -5.7], [{ y0: F + 1.1, y1: F + 3.1, vanos: parejos(1, 24, 7, 1.7) }, { y0: F + 5.6, y1: F + 7.6, vanos: parejos(1, 24, 7, 1.7) }], true)
    for (const y of [1.5, 3.1, 4.7, 6.3]) for (const x of [-29.6, -28.2, -26.8]) s.vidrio.caja(0.55, 0.06, F + y, F + y + 0.55, x, -5.67, '#4a4f52')
    muro([23.6, -2.7], [55.3, -2.7], fila(parejos(1.5, 31, 10, 1.6), 2), true)
    muro([-56, -32.4], [-56, -5.7], fila(parejos(1, 25.7, 8, 1.7), 2)); muro([55.3, -2.7], [55.3, -32], fila(parejos(1, 28.3, 9, 1.7), 2))
    muro([55.3, -32], [37, -32], fila(parejos(1, 17.3, 5, 1.6), 2)); muro([-38, -32.4], [-56, -32.4], fila(parejos(1, 17, 5, 1.6), 2))
    tapa([[-56, -32.4], [-56, -5.7], [-23.4, -5.7], [-23.4, 0], [23.6, 0], [23.6, -2.7], [55.3, -2.7], [55.3, -32]], Q - 0.2)
    // Cuerpo posterior, un poco más alto
    const f = FONDO.map(p => { const d = [p[0] - C[0], p[1] - C[1]], a = Math.sin(G * RAD), k = Math.cos(G * RAD); return [-k * d[0] + a * d[1], a * d[0] + k * d[1]] as Punto })
    lados(f.map(c => [c[0], -c[1]] as Punto)).forEach(q => { const n = Math.floor(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 3.6); pano(s, q, { y0: T - 4, y1: F + 13.6, color: '#edcac0', filas: n > 1 && q[0][1] > 20 ? fila(parejos(0.4, n * 3.6, n, 1.7), 2) : [], vidrio: '#5f8583' }) })
    tapa(f, F + 13.4)
    for (const [x, z, w, d] of [[-22, -26, 7, 5], [16, -24, 9, 6], [2, -30, 5, 5]]) s.liso.caja(w, d, F + 13.3, F + 15.2, x, z, '#e6c1b6').caja(w + 0.3, d + 0.3, F + 15.2, F + 15.4, x, z, TECHO)
    s.liso.caja(4, 11, Q - 0.3, Q + 1.4, -42, -20, '#c6cacb').caja(3, 3, Q - 0.3, Q + 1.6, 44, -14, '#c6cacb')
    // Basamento y gradas del pórtico, que dan vuelta por la izquierda
    s.liso.caja(33.4, 7, T - 3, F, 0.4, 2.7, '#c79a88')
    for (const i of rango(7)) s.liso.caja(33.4 + i * 0.76, 7 + i * 0.38, T - 3, F - (i + 1) * 0.165, 0.4, 2.7 + i * 0.19, i % 2 ? '#e2c3b4' : '#d5b2a2')
    s.tosco.caja(4.4, 3.2, T - 2, F + 0.15, 7.6, 8.2, '#b9a08d'); mata(s, 6.8, -8, 0.8, '#7f9b5c', F); mata(s, 8.6, -8.4, 0.7, '#7f9b5c', F)
    for (const x of [-23.6, 24.4]) caras(s.liso, '#e8bfb3', [x, 0, T], [[x - 5.6, -2, T], [x + 5.6, -2, T], [x + 5.6, -2, x < 0 ? F : T + 0.4], [x - 5.6, -2, x < 0 ? T + 1 : F]]), s.liso.caja(11.2, 2, T - 2, T + 0.9, x, 0.95, '#e8bfb3')
    porticoJusticia(s, F)
  }, 0)
  // Terraza enladrillada: talud hacia la avenida, pretil rosa y barras claras; escalera a la esquina
  const orilla: Punto[] = [[-1784.2, -394.5], [-1743.6, -355.9], [-1717.1, -301.5]], dentro: Punto[] = [[-1782.9, -389.4], [-1745.9, -354.2], [-1719.9, -301]], TERRAZA: Punto[] = [[-1795.6, -377.9], ...dentro, [-1734.8, -315.8], [-1768.6, -348.2], [-1772.4, -344.7], [-1796, -367], [-1790.5, -373]]
  t.losa('liso', TERRAZA, T, '#dcc3a3')
  for (const l of lados(TERRAZA)) { const m = t.lienzo('liso', l); m.bloque(0, m.largo, T - 3, T - 0.02, -0.3, 0, ROSADO) }
  for (const k of [0.25, 0.5, 0.75]) for (const [p, q] of [[entre(dentro[0], dentro[1], k), entre([-1795.6, -377.9], [-1768.6, -348.2], k)], [entre(dentro[1], dentro[2], k), entre([-1768.6, -348.2], [-1734.8, -315.8], k)]] as Lado[]) viga(t.liso, [...p, T], [...entre(p, q, 0.9), T], 0.5, 0.06, '#b98f7d')
  orilla.slice(1).forEach((q, i) => {
    const p = orilla[i], z = (c: Punto, h: number): P3 => [...c, t.suelo(...c) + h]
    caras(t.liso, '#e0b5a9', null, [z(p, 0.75), z(q, 0.75), [...dentro[i + 1], T], [...dentro[i], T]])
    for (const k of rango(6)) { const a = entre(p, q, k / 6), b = entre(p, q, (k + 1) / 6); viga(t.liso, z(a, 0), z(b, 0), 0.4, 2, '#dfb1a5'); cerca(t, [a, b], 2.1, 0.44, '#d9dcdd', (t.suelo(...a) + t.suelo(...b)) / 2 + 0.95, 0.09) }
  })
  cerca(t, dentro, 1, 1.6, '#d9dcdd', T, 0.08)
  const e = t.lienzo('liso', lados([[-1795.6, -377.9], [-1782.9, -389.4], [-1770, -370]]).find(l => l[0][1] < -370 && l[1][1] < -370)!)
  grada(t, e, 0, e.largo, T - 1.3, T, 8, 0.38, '#b89080')
  for (const a of [0, e.largo]) e.bloque(a - 0.25, a + 0.25, T - 3, T + 0.5, -0.3, 1.6, ROSADO).bloque(a - 0.25, a + 0.25, T - 3, T - 0.3, 1.6, 3.4, ROSADO)
  t.tosco.caja(5, 0.7, T - 3, T + 1.6, -1786, 396.8, '#6d625c', 0.82)
  t.liso.prisma(0.75, 10, T, T + 0.9, -1781, 384, '#c96a48', 0.95); mata(t, -1781, -384, 1.1, '#a3b04e', T + 0.8)
  for (const [x, n] of [[-1762, -365], [-1738, -335]] as Punto[]) farol(t, x, n, 6.5, '#c9cccd', 0.8)
}

/** Edificio B del mismo conjunto: entrada curva sobre columnas, un nivel arriba de la plaza. */
function justiciaB(t: Taller) {
  const C: Punto = [-1820.5, -402], y = -21.3, F = y + 3.7, Q = y + 11
  t.aparte(...C, 46, s => {
    const l = s.liso, K = '#eac5bc', dos = (v: [number, number][]): Fila[] => [{ y0: y + 1.4, y1: y + 3.4, vanos: v }, { y0: F + 1.7, y1: F + 3.8, vanos: v }]
    const muro = (p: Punto, q: Punto, filas: Fila[], y1 = Q) => pano(s, [[p[0], -p[1]], [q[0], -q[1]]], { y0: y - 4.5, y1, color: K, filas, marco: MARCO, vidrio: '#6f8f8c', hiladas: '#d6aca1', junta: 0.9 })
    const chicas = (x0: number, z: number) => { for (const f of [0, 1]) for (const i of rango(6)) s.vidrio.caja(0.62, 0.06, F + 2.2 + f * 1.25, F + 2.82 + f * 1.25, x0 + i * 0.98 + (i > 2 ? 0.5 : 0), z, '#3f4648') }
    muro([-57, -1], [-33, -1], dos(parejos(1, 23.4, 6, 2.1))); muro([13.7, -0.7], [35.8, -0.5], dos(parejos(0.8, 21.4, 6, 2.1)))
    muro([-33, 0.8], [-23, 0.8], [], Q + 1.4); chicas(-30.9, 0.83); muro([3.8, 0.9], [13.7, 0.9], [], Q + 1.4); chicas(6, 0.93)
    for (const [x, d] of [[-33, 1], [-23, -1], [3.8, 1], [13.7, -1]]) muro(d > 0 ? [x, -6] : [x, 0.9], d > 0 ? [x, 0.9] : [x, -6], [], Q + 1.4)
    muro([-23, -1], [3.8, -1], [{ y0: F + 1.7, y1: F + 3.8, vanos: [[2, 2], [24.8, 2]] }])
    muro([-57, -29.8], [-57, -1], dos(parejos(1, 27.8, 8, 1.9))); muro([35.8, -0.5], [36.2, -29.3], dos(parejos(1, 27.8, 8, 1.9)))
    muro([36.2, -29.3], [-1.1, -29.5], dos(parejos(1, 36, 10, 1.9))); muro([-1.1, -29.5], [-1.1, -24], []); muro([-1.1, -24], [-18.7, -24], dos(parejos(1, 16.6, 5, 1.8))); muro([-18.7, -24], [-18.8, -29.7], []); muro([-18.8, -29.7], [-57, -29.8], dos(parejos(1, 37, 10, 1.9)))
    s.losa('liso', [[-57, 1], [-33, 1], [3.8, 1], [35.8, 0.5], [36.2, 29.3], [-1.1, 29.5], [-1.1, 24], [-18.7, 24], [-18.8, 29.7], [-57, 29.8]], Q - 0.6, '#b98578')
    for (const [x, z, w, d] of [[-28, -2.6, 10, 6.8], [8.75, -2.55, 9.9, 6.9]]) l.caja(w - 0.5, d - 0.5, Q - 0.5, Q + 0.7, x, z, '#b98578')
    l.caja(70, 12, Q - 0.6, Q + 1.6, -10, -19, '#e2b8ad').caja(70.4, 12.4, Q + 1.6, Q + 1.85, -10, -19, '#b98578')
    // Pérgola de acero en la azotea del ala derecha del que mira desde la plaza
    for (const x of [-50, -46, -42, -38]) for (const z of [-4, -8]) l.caja(0.2, 0.2, Q - 0.6, Q + 2, x, z, '#4a4f55')
    l.caja(14, 0.25, Q + 1.8, Q + 2.05, -44, -4, '#4a4f55').caja(14, 0.25, Q + 1.8, Q + 2.05, -44, -8, '#4a4f55'); for (const i of rango(8)) l.caja(0.12, 4.4, Q + 2.05, Q + 2.2, -50.5 + i * 1.85, -6, '#4a4f55')
    // Faldón curvo sobre cinco columnas y vidrio detrás
    const c: Punto = [-9.8, 13.6], R = 17.4, h = 33, arcoB = (r: number, y0: number, y1: number, k: Clase, color: string, g: number) => tramos(c, r, 180 - h, 180 + h, 12).forEach(q => { const m = s.lienzo(k, q); m.bloque(-0.03, m.largo + 0.03, y0, y1, -g, 0, color) })
    arcoB(R, F + 4.1, Q + 0.6, 'liso', '#ecc8be', 0.6); arcoB(R + 0.12, Q + 0.45, Q + 0.75, 'liso', '#d6aca1', 0.7); arcoB(14.6, F, F + 4.2, 'vidrio', '#4c6266', 0.2)
    const fan = [...arco(c, R - 0.2, 180 - h, 180 + h, 12), [0, 1.5], [-19.6, 1.5]] as Punto[]
    s.losa('liso', fan, F + 4.15, '#ecd9cf').losa('liso', fan, Q + 0.3, '#b98578').losa('liso', fan, F, '#c9b3a6')
    for (const g of [-28, -14, 0, 14, 28]) { const p = polar(c, R - 0.95, 180 + g); l.prisma(0.62, 18, y - 1, F + 4.15, p[0], -p[1], '#e2b5a9') }
    rotulo('EDIFICIO B', 0.62, (g, a, h) => { const [px, pn] = polar(c, R + 0.14, 180 - a / R / RAD); l.add(g, '#f7e9e3', px, F + 5.7 + h, -pn, a / R) })
    // Terraplén de acceso, muro de piedra gris y escaleras gemelas
    l.caja(28, 6.6, y - 2, F - 0.03, -9.8, 3.6, '#c9a89b')
    s.tosco.caja(9.6, 0.9, y - 1.5, F + 0.7, -9.8, 11.4, '#8b8b88'); for (const x of [-14.7, -4.9]) l.caja(0.6, 1.2, y - 1.5, F + 0.8, x, 11.4, '#d9d2ca')
    l.caja(9.4, 4.6, y - 1.5, F - 0.04, -9.8, 8.9, '#c9a89b'); cerca(s, [[-14.6, -10.7], [-5, -10.7]], 1, 1.5, '#dfe1e0', F, 0.08)
    for (const x of [-19.4, -0.2]) for (const i of rango(20)) l.caja(8.4, 0.3, y - 1.5, F - (i + 1) * 0.176, x, 7.05 + i * 0.28, i % 2 ? '#d3aca0' : '#dfbbaf')
    for (const x of [-23.6, -15.4, -4.2, 4]) { viga(l, [x, -6.9, F + 0.95], [x, -12.5, y + 1.1], 0.09, 0.09, '#dfe1e0'); viga(l, [x, -6.9, F - 0.15], [x, -12.5, y - 0.1], 0.3, 0.9, K); for (const i of rango(4)) l.caja(0.07, 0.07, F - i * 1.18 - 0.2, F + 0.95 - i * 1.18, x, 6.95 + i * 1.86, '#dfe1e0') }
    // Pretil bajo y prado de los lados
    for (const [x0, x1, d] of [[-52, -24.5, 0.9], [5, 35.4, 0]]) { l.caja(x1 - x0, 0.4, y - 2, y + 1.1 + d, (x0 + x1) / 2, 7.4, '#e2b8ad').caja(x1 - x0, 0.7, y + 1.1 + d, y + 1.25 + d, (x0 + x1) / 2, 7.4, '#e2b5a9').caja(x1 - x0, 7, y - 2, y + 0.65 + d, (x0 + x1) / 2, 3.8, '#93a66e') }
  }, 0)
  const W = ejes(C, 46)
  manto(t, [W(-52, 12.4), W(35.4, 12.4), W(35.4, 7.4), W(5, 7.4), W(4, 12), W(-23.6, 12), W(-24.5, 7.4), W(-52, 7.4)], '#c9b6a5', 0.14)
}

// ── Ciudad Universitaria: rectoría nueva ──────────────────────────

/** Marco gigante blanco al norte, con vestíbulo hundido, pérgola y escalinata; lo demás casi ciego. */
function rectoria(t: Taller) {
  const C: Punto = [-1841.9, -1218.7], G = 350.5, W = 26.3, D = 47.1, b = t.suelo(...C)
  t.aparte(...C, G, s => {
    const l = s.liso, K = '#ffffff', F = 3.1, H = 17.2, X0 = -15.5, X1 = 20.6, V = 8.5, T = 13.6, OSC = '#4b4d4f'
    // Marco: muro ciego a la izquierda, dintel y machón derecho, con el hueco de dos niveles
    l.caja(X0 + W, V, -3, H, (X0 - W) / 2, -V / 2, K).caja(W - X1, V, -3, H, (X1 + W) / 2, -V / 2, K).caja(X1 - X0, 1.1, T, H, (X0 + X1) / 2, -0.55, K)
    // Lados y fondo
    const muro = (p: Punto, q: Punto, filas: Fila[]) => pano(s, [p, q], { y0: -3, y1: H, color: K, filas, vidrio: '#3f4a50' })
    const grupo = (a: number) => rango(6).map(i => [a + i * 0.85, 0.5] as [number, number])
    const chicas = (y: number, a: number[]): Fila => ({ y0: y, y1: y + 1.05, vanos: a.flatMap(grupo) })
    muro([-W, D], [-W, V - 0.1], [chicas(F + 2.6, [4, 23]), chicas(F + 7.4, [4, 23]), chicas(F + 10.8, [23])])
    muro([W, V - 0.1], [W, D], [chicas(F + 2.6, [13, 28]), chicas(F + 7.4, [4, 13, 28])])
    // Fondo remetido de lámina blanca acanalada
    for (const x of [-1, 1]) l.caja(7.5, 1.6, -3, H, x * (W - 3.75), -D + 0.8, K)
    l.caja(W * 2 - 15, 0.4, -3, H - 3.4, 0, -D + 1.7, '#e4e5e4').caja(W * 2 - 15, 0.4, H - 3.4, H, 0, -D + 2.8, K); for (const i of rango(38)) l.caja(0.3, 0.14, 0, H - 3.4, -18.4 + i * 0.995, -D + 1.44, '#f4f5f4')
    // Azotea con franjas rojizas y tragaluz del patio
    s.losa('liso', caja4(-W + 0.2, W - 0.2, -D + 3, -V, 0).map(p => [p[0], p[1]] as Punto), H - 0.7, '#e9e8e4')
    for (const x of [-1, 1]) l.caja(9.5, D - V - 7, H - 0.8, H - 0.6, x * 19.5, -(D + V) / 2 + 0.6, '#b98a7c')
    l.caja(11.4, 19, H - 0.8, H + 0.5, 0, -27, K); s.vidrio.caja(10.6, 18.2, H + 0.4, H + 0.75, 0, -27, '#9db3ba'); for (const i of rango(7)) l.caja(10.8, 0.16, H + 0.7, H + 0.85, 0, -35.4 + i * 2.8, '#dfe2e2')
    for (const [x, z] of [[-14, -14], [13, -40], [-12, -39]]) l.caja(3, 2.4, H - 0.7, H + 0.9, x, z, '#c9cccb')
    // Cortina de vidrio de dos niveles, antepecho opaco y planta baja abierta y oscura
    const cx = (X0 + X1) / 2, w = X1 - X0, y0 = F + 3.7
    s.vidrio.caja(w, 0.2, y0, T, cx, -V + 0.3, '#8ba0a4'); l.caja(w, 0.12, y0 + 0.15, y0 + 1.5, cx, -V + 0.46, '#eceeec').caja(w, 0.7, y0 - 0.45, y0 + 0.1, cx, -V + 0.1, K)
    for (const i of rango(15)) l.caja(0.09, 0.16, y0, T, X0 + i * w / 14, -V + 0.5, '#6d7577')
    for (const y of [y0 + 1.5, y0 + 3.3, y0 + 5.1]) l.caja(w, 0.1, y, y + 0.09, cx, -V + 0.52, '#6d7577')
    l.caja(w, 0.4, F - 1, y0, cx, -V - 5.5, '#8d8f8d').caja(w, 6, y0 - 0.5, y0 - 0.3, cx, -V - 2.6, '#d9d9d5'); s.vidrio.caja(w * 0.62, 0.2, F, F + 3, cx + 2, -V - 5.1, '#39464b')
    for (const x of [X0 + 6, X0 + 14, X1 - 14, X1 - 6]) l.caja(0.7, 0.7, F - 1, y0, x, -V - 0.6, '#dedfdc')
    // Pérgola de lamas oscuras entre vigas de acero; un paño queda techado
    for (const i of rango(29)) l.caja(0.12, V - 1, T - 0.35, T - 0.02, X0 + 1.1 + i * 0.75, -V / 2 - 0.5, OSC)
    for (const x of [X0 + 0.25, X0 + 22.3, X1 - 6.8, X1 - 0.2]) l.caja(0.35, V - 0.6, T - 0.8, T - 0.02, x, -V / 2 - 0.4, OSC)
    l.caja(13.6, V - 1, T + 0.1, T + 0.4, X1 - 6.9, -V / 2 - 0.5, K)
    // Vestíbulo y escalinata de piedra gris en dos tramos, con barandales
    l.caja(w, V + 6, -3, F, cx, -V / 2 - 3, '#8f8f8d')
    for (const i of rango(18)) { const z = i * 0.36 + (i > 8 ? 1.6 : 0); l.caja(w, i === 8 ? 1.98 : 0.38, -3, F - (i + 1) * 0.168, cx, z + (i === 8 ? 0.98 : 0.18), i % 2 ? '#8b8c8b' : '#979896') }
    for (const x of [X0 + 0.2, cx, X1 - 0.2]) for (const h of [0.5, 1]) { viga(l, [x, 0, F + h], [x, -2.9, F - 1.34 + h], 0.06, 0.06, OSC); viga(l, [x, -4.6, F - 1.5 + h], [x, -8, h], 0.06, 0.06, OSC) }
    for (const x of [X0 + 0.2, cx, X1 - 0.2]) for (const [z, y] of [[0.1, F], [2.9, F - 1.34], [4.6, F - 1.5], [8, 0]]) l.caja(0.07, 0.07, y - 0.4, y + 1, x, z, OSC)
    // Talud de pasto alrededor
    const p = (x: number, z: number, y: number): P3 => [x, -z, y], A = 2.9, S = 6.5
    for (const q of [[p(-W, 0, A), p(-W, -D, A), p(-W - S, -D - S, -0.85), p(-W - S, 5, -0.2)], [p(W, 0, A), p(W, -D, A), p(W + S, -D - S, -0.85), p(W + S, 5, -0.2)], [p(-W, -D, A), p(W, -D, A), p(W + S, -D - S, -0.85), p(-W - S, -D - S, -0.85)],
      [p(-W, 0, A), p(X0, 0, A), p(X0, 7.5, -0.2), p(-W - S, 5, -0.2)], [p(X1, 0, A), p(W, 0, A), p(W + S, 5, -0.2), p(X1, 7.5, -0.2)]]) caras(l, '#8b9a5e', null, q)
    for (const x of [X0 - 0.2, X1 + 0.2]) caras(l, '#8f8f8d', [x + 3, 0, 0], [[x, 0.02, -1], [x, 0.02, A + 0.25], [x, -8.2, -1]]), caras(l, '#8f8f8d', [x - 3, 0, 0], [[x, 0.02, -1], [x, 0.02, A + 0.25], [x, -8.2, -1]])
  }, b)
  const R = ejes(C, G)
  manto(t, [R(-20, 7.4), R(25, 7.4), R(25, 16), R(-20, 16)], '#b9b6af', 0.12)
}

// ── Centro de Información, Arte y Cultura (CIAC) ──────────────────

function ciac(t: Taller) {
  const b = -9.1, K = '#ffffff', ROJO = '#c07460', l = t.liso, C: Punto = [-1662, -1262], y = (h: number) => b + h, hacia = (p: Punto, d: number): Punto => { const L = Math.hypot(C[0] - p[0], C[1] - p[1]); return [p[0] + (C[0] - p[0]) / L * d, p[1] + (C[1] - p[1]) / L * d] }
  const muro = (p: Punto, q: Punto, y0: number, y1: number, color = K, g = 0.35, k: Clase = 'liso') => { const m = t.lienzo(k, [p, q]); m.bloque(0, m.largo, y0, y1, -g, 0, color) }
  /** Lomo de pasto que sube de la orilla a un muro blanco interior. */
  const lomo = (orilla: Punto[], fondo: number, altos: number[]) => {
    const dentro = orilla.map(p => hacia(p, fondo)), medio = orilla.map(p => hacia(p, fondo * 0.5))
    orilla.slice(1).forEach((q, i) => {
      const p = orilla[i], [a, c] = [altos[i], altos[i + 1]], s = (r: Punto): P3 => [...r, t.suelo(...r) - 0.1]
      caras(l, i % 2 ? '#7f9054' : '#84955a', null, [s(p), s(q), [...medio[i + 1], y(c * 0.56)], [...medio[i], y(a * 0.56)]], [[...medio[i], y(a * 0.56)], [...medio[i + 1], y(c * 0.56)], [...dentro[i + 1], y(c)], [...dentro[i], y(a)]])
      tronco(l, [[...dentro[i], y(-1.5)], [...dentro[i + 1], y(-1.5)], [...hacia(q, fondo + 0.4), y(-1.5)], [...hacia(p, fondo + 0.4), y(-1.5)]], [[...dentro[i], y(a + 0.25)], [...dentro[i + 1], y(c + 0.25)], [...hacia(q, fondo + 0.4), y(c + 0.25)], [...hacia(p, fondo + 0.4), y(a + 0.25)]], K)
    })
    // Costados cortados por muros de concreto
    for (const i of [0, orilla.length - 1]) { const o = orilla[i], d = dentro[i], h = altos[i], u: P3[] = [[...hacia(o, -1.5), y(-1.5)], [...hacia(o, -1.5), y(0.3)], [...medio[i], y(h * 0.58 + 0.2)], [...d, y(h + 0.25)], [...d, y(-1.5)]]; if (h > 2) for (const s of [-1, 1]) { const n: Punto = [-(d[1] - o[1]) / fondo * 0.2 * s, (d[0] - o[0]) / fondo * 0.2 * s]; caras(l, K, [(o[0] + d[0]) / 2, (o[1] + d[1]) / 2, y(1)], u.map(v => [v[0] + n[0], v[1] + n[1], v[2]] as P3)) } }
    return dentro
  }
  const N: Punto[] = [[-1626.4, -1248.4], [-1631.7, -1241], [-1639, -1235.9], [-1647.4, -1231.2], [-1657.7, -1229], [-1673, -1229.7], [-1683.8, -1233], [-1691.1, -1236.9], [-1696, -1243]]
  const norte = lomo(N, 9, [6.3, 6.4, 6.5, 6.5, 6.4, 5.6, 3.9, 2, 0.3])
  const S: Punto[] = [[-1663.8, -1290.5], [-1653, -1290], [-1643.4, -1289.6], [-1633.2, -1285], [-1626.4, -1279], [-1623.2, -1271.3]]
  const sur = lomo(S, 8.5, [3.6, 4.6, 5.4, 6, 6.2, 6.3])
  for (const p of [[-1662, -1233.5], [-1669, -1234], [-1676, -1235.5], [-1683, -1238.5]] as Punto[]) l.caja(1.9, 1.9, y(1), y(5.4 - (-1662 - p[0]) * 0.13), p[0], -p[1], K, 0.3).caja(1.5, 1.5, y(2), y(5.5 - (-1662 - p[0]) * 0.13), p[0], -p[1], '#8fa3a8', 0.3)
  for (const p of [[-1637, -1282.5], [-1643, -1285.6], [-1650, -1286.4]] as Punto[]) l.prisma(1, 16, y(1.5), y(5), p[0], -p[1], K, 1)
  // Azotea blanca del vestíbulo y las salas
  const sala: Punto[] = [[-1626.2, -1248.6], [-1623.4, -1271], ...[...sur].reverse().slice(1), [-1664.7, -1284], [-1669, -1282.5], [-1674, -1280], [-1680, -1276], [-1684.5, -1270], [-1686, -1264], [-1684, -1257.6], [-1669.6, -1259.6], [-1666.6, -1254], [-1646, -1254], [-1645, -1245.5], norte[2], norte[1]]
  t.losa('liso', sala, y(6.3), '#efeeea')
  // Fachada de acceso: pilares de canto con vidrio entre ellos
  const E: Lado = [[-1623.2, -1271.3], [-1626.4, -1248.4]], e = t.lienzo('liso', E), L = e.largo
  t.lienzo('vidrio', E).bloque(0, L, y(-0.3), y(5.7), -2.4, -2.2, '#6f8489')
  for (const h of [2.7, 4.2]) e.bloque(0, L, y(h), y(h + 0.12), -2.2, -2.08, '#e4e6e4')
  e.bloque(0, L, y(5.6), y(6.5), -2.5, 0.1, K).bloque(0, L, y(-1), y(0.12), -2.6, 1.2, '#c4bdb2')
  for (const i of rango(9)) e.bloque(0.9 + i * (L - 1.8) / 8 - 0.35, 0.9 + i * (L - 1.8) / 8 + 0.35, y(-1), y(5.7), -2, 0.35, K)
  // Pérgola blanca que sale a la plaza y techumbre ligera que la sigue
  for (const f of rango(9)) { for (const a of [L - 5.4, L - 0.6]) e.bloque(a - 0.17, a + 0.17, y(-1), y(4.3), 1.5 + f * 1.9, 1.84 + f * 1.9, K); e.bloque(L - 5.6, L - 0.4, y(4.3), y(4.75), 1.5 + f * 1.9, 1.84 + f * 1.9, K) }
  for (const a of [L - 5.4, L - 0.6]) e.bloque(a - 0.17, a + 0.17, y(4.3), y(4.75), 0.3, 17, K)
  e.bloque(L - 6, L, y(3.5), y(3.75), 17.6, 40, K); for (const f of rango(6)) for (const a of [L - 5.4, L - 0.6]) e.bloque(a - 0.1, a + 0.1, y(-0.8), y(3.5), 18.4 + f * 4.1, 18.6 + f * 4.1, '#e3e5e4')
  // Explanada de concreto entre el acceso y la avenida interior
  manto(t, [[-1621.8, -1275], [-1579.5, -1269], [-1583.3, -1241], [-1625.6, -1247]], '#cbc6bb', 0.13)
  // Gran cuña blanca que se levanta hacia el norte y vuela sobre el acceso
  const q = (x: number, n: number, h: number): P3 => [x, n, y(h)], A = q(-1639.5, -1296, 7.3), B = q(-1656, -1291, 7.3), F = q(-1645.5, -1245.5, 12.6), G = q(-1628.5, -1246.5, 12.6), m = (p: P3, r: P3, k: number, h: number): P3 => [p[0] + (r[0] - p[0]) * k, p[1] + (r[1] - p[1]) * k, y(h)]
  tronco(l, [m(A, G, 0, 6.35), m(B, F, 0, 6.35), m(B, F, 0.62, 8.3), m(A, G, 0.62, 8.3)], [A, B, m(B, F, 0.62, 10.58), m(A, G, 0.62, 10.58)], K, '#fafaf8', '#c9c9c5')
  tronco(l, [m(A, G, 0.62, 8.3), m(B, F, 0.62, 8.3), m(B, F, 1, 11.9), m(A, G, 1, 11.9)], [m(A, G, 0.62, 10.58), m(B, F, 0.62, 10.58), F, G], K, '#fafaf8', '#a9aba9')
  tronco(t.vidrio, [m(A, G, 0.3, 6.2), m(B, F, 0.3, 6.2), m(B, F, 0.82, 6.2), m(A, G, 0.82, 6.2)].map((p, i) => [p[0] + (i % 3 ? 0.8 : -0.8), p[1], p[2]] as P3), [m(A, G, 0.3, 7), m(B, F, 0.3, 7), m(B, F, 0.82, 10), m(A, G, 0.82, 10)].map((p, i) => [p[0] + (i % 3 ? 0.8 : -0.8), p[1], p[2]] as P3), '#51666c')
  // Cono truncado de concreto, abierto arriba
  const O: Punto = [-1675, -1265.5]
  l.add(new THREE.CylinderGeometry(5.1, 6.1, 6.6, 40, 1, true), K, O[0], y(9.3), -O[1]).add(new THREE.CylinderGeometry(4.6, 4.9, 1.6, 40, 1, true).scale(-1, 1, 1), '#d5d5d0', O[0], y(11.8), -O[1]).add(new THREE.RingGeometry(4.6, 5.1, 40).rotateX(-Math.PI / 2), K, O[0], y(12.6), -O[1]).add(new THREE.CircleGeometry(4.75, 32).rotateX(-Math.PI / 2), '#4c4f50', O[0], y(11.05), -O[1])
  // Corona de teja con aletas blancas hacia el estacionamiento
  const X: Punto[] = [[-1700.8, -1254.8], [-1702.1, -1262.9], [-1700.4, -1272.4], [-1693.5, -1281.8], [-1685.3, -1288.7], [-1674.3, -1294.6], [-1664.7, -1297.1]], I: Punto[] = [[-1684, -1257.5], [-1686, -1264], [-1684.5, -1270], [-1680, -1276], [-1674, -1280], [-1669, -1282.5], [-1664.7, -1284]]
  X.slice(1).forEach((p, i) => {
    const o = X[i], L = Math.hypot(p[0] - o[0], p[1] - o[1]), w = t.lienzo('liso', [o, p])
    placa(l, [[...o, y(7)], [...p, y(7)], [...I[i + 1], y(6.75)], [...I[i], y(6.75)]], 0.5, ROJO, K)
    w.bloque(0, L, y(-1.6), y(6.4), -1.2, -0.9, '#dcdad3').bloque(-0.1, L + 0.1, y(6.4), y(7.45), -0.5, 0.15, K)
    t.lienzo('vidrio', [o, p]).bloque(0, L, y(0.6), y(5.6), -0.92, -0.8, '#5d7075')
    const n = Math.round(L / 2.3); for (const j of rango(n)) w.bloque((j + 0.5) * L / n - 0.17, (j + 0.5) * L / n + 0.17, y(-1.5), y(7.3), -1, 0.55, K)
    muro(I[i + 1], I[i], y(6), y(7.3), K, 0.2)
  })
  muro([-1664.7, -1297.1], [-1663.8, -1284], y(-1.5), y(7.2)); muro([-1684, -1257], [-1700.6, -1254], y(-1.5), y(6.9))
  // Brazo recto de techo salmón, volado sobre el estacionamiento
  const P: Lado = [[-1718, -1250.9], [-1669.6, -1260]], a = t.lienzo('liso', P), Z = 11.7
  a.bloque(0, 49.3, y(3.6), y(8.1), -Z, 0, K).bloque(0.5, 48.8, y(8.05), y(8.2), -Z + 0.5, -0.5, ROJO)
  for (const [f0, f1] of [[-0.35, 0], [-Z, -Z + 0.35]]) a.bloque(0, 49.3, y(8.05), y(8.55), f0, f1, K); for (const [u, v] of [[0, 0.35], [48.95, 49.3]]) a.bloque(u, v, y(8.05), y(8.55), -Z + 0.35, -0.35, K)
  a.bloque(16, 49, y(-1.5), y(3.7), -Z + 0.4, -0.4, '#e2dfd6'); for (const u of [1.6, 8.5]) for (const f of [-1.2, -Z + 1.2]) a.bloque(u - 0.4, u + 0.4, y(-1.5), y(3.7), f - 0.4, f + 0.4, '#dcdad3')
  t.lienzo('vidrio', P).bloque(20, 46, y(4.9), y(6.6), 0, 0.05, '#4f646b').bloque(4, 46, y(5), y(6.5), -Z - 0.05, -Z, '#4f646b')
  const w = t.lienzo('liso', [[-1716, -1239.5], [-1718, -1250.9]]); t.lienzo('vidrio', [[-1716, -1239.5], [-1718, -1250.9]]).bloque(1, 6.4, y(5.2), y(6.3), 0, 0.05, '#4a5a60'); w.bloque(1, 6.4, y(6.3), y(6.5), 0, 0.35, K)
  // Patio de ladrillo entre el brazo y el lomo, con bancas blancas
  manto(t, [[-1647, -1254], [-1666.6, -1254], [-1667.6, -1249], [-1690, -1244.8], norte[7], norte[6], norte[5], norte[4], norte[3], [-1646, -1246]], '#b87a66', 0.3)
  for (const i of rango(3)) for (const j of rango(4)) l.caja(3.2, 0.6, y(-0.3), y(0.85), -1652.5 - i * 4.6 - j * 0.4, 1251.8 - j * 3.2, K, -0.1)
  t.lienzo('vidrio', [[-1666.6, -1254], [-1646, -1254]]).bloque(0, 20.6, y(0.2), y(6), 0, 0.1, '#5a6e74'); t.lienzo('liso', [[-1646, -1254], [-1666.6, -1254]]).bloque(0, 20.6, y(-1), y(6.2), -0.3, -0.12, K)
  const v = t.lienzo('vidrio', [[-1645.4, -1246], [-1646, -1254]]); v.bloque(0, v.largo, y(0.2), y(6.2), -0.1, 0.1, '#5a6e74')
  // Dos anexos bajos al sur
  for (const [r, h] of [[[[-1637.4, -1297.2], [-1645.2, -1297], [-1645.6, -1301.7], [-1637.9, -1302]], 3.4], [[[-1660.3, -1325.8], [-1645.2, -1326.2], [-1645, -1314.7], [-1660, -1314.3]], 3.2]] as [Punto[], number][]) cuerpo(t, r, { y0: b - 0.6, y1: y(h - 0.5), color: K, techo: '#d9d6cf', pretil: 0.35 })
}

// ── Auditorio de Usos Múltiples ───────────────────────────────────

function auditorio(t: Taller) {
  const C: Punto = [-1594.1, -1426.7], b = t.suelo(...C), V = '#5dbb88', K = '#ffffff', GRIS = '#b9b7b1'
  t.aparte(...C, 99, s => {
    const l = s.liso, X = 17.2, Z = 26.4, Q = 28, H = 9.6, P = 5, Hb = 7.9, Pb = 3.5
    // Bóveda rebajada de lámina, de fachada a fachada, con sus dos tímpanos
    const n = 24, arcoZ = (k: number, e = 0): [number, number] => { const u = k / n * 2 - 1; return [u * (Z + 1.4 - e), H + 0.35 - e + 7.4 * (1 - u * u)] }
    for (const k of rango(n)) { const [z0, y0] = arcoZ(k), [z1, y1] = arcoZ(k + 1); placa(l, [[-X - 0.7, -z0, y0], [X + 0.7, -z0, y0], [X + 0.7, -z1, y1], [-X - 0.7, -z1, y1]], 0.3, k % 2 ? '#e9ebea' : '#e4e7e6', '#f4f5f4', '#b5bab8') }
    for (const x of [-X, X]) { const p = rango(n + 1).map(k => { const [z, y] = arcoZ(k, 0.3); return [x, -z, y] as P3 }); for (const k of rango(n)) caras(s.muro, k % 2 ? '#c5cac9' : '#bcc2c1', [0, 0, H], [p[k], p[k + 1], [x, p[k + 1][1], Hb - 1], [x, p[k][1], Hb - 1]]) }
    // Cuatro esquinas y dos cabeceras con faldón, más bajas y metidas que las fachadas largas
    for (const x of [-1, 1]) {
      const e: Punto[] = [[x * X, Z - 3.4], [x * (X + 3), Z - 4], [x * Q, 16.6], [x * Q, -16.6], [x * (X + 3), -Z + 4], [x * X, -Z + 3.4]]
      // Costado blanco de la fachada larga, con su puntal verde
      for (const z of [-1, 1]) { l.caja(0.4, 5.4, -2, H + 0.1, x * (X - 0.25), z * (Z - 2.9), K); viga(l, [x * (X + 0.02), -z * (Z + 0.2), P - 0.4], [x * (X + 0.02), -z * (Z - 4.6), 0], 0.36, 0.9, V) }
      e.slice(1).forEach((q, i) => {
        const p = e[i], lado: Lado = x > 0 ? [[p[0], -p[1]], [q[0], -q[1]]] : [[q[0], -q[1]], [p[0], -p[1]]], m = s.lienzo('liso', lado), L = m.largo, N = Math.max(1, Math.round(L / 6.4))
        s.lienzo('vidrio', lado).bloque(0, L, -2, Pb - 0.4, -2.6, -2.4, '#39464b'); m.bloque(0, L, Pb - 0.7, Pb, -2.6, 0.1, V).bloque(0, L, Pb, Hb - 1, -0.6, -0.25, K).bloque(0, L, Hb - 1.1, Hb - 0.2, -0.6, 0.12, V).bloque(0, L, -3, 0.8, -2.5, -2.1, '#cfcdc6')
        for (const j of rango(N + 1)) if (L > 4 || j === 0) { const a = Math.min(L - 0.3, Math.max(0.3, j * L / N)); m.bloque(a - 0.32, a + 0.32, Pb - 1.4, Hb - 0.2, -0.7, 0.3, V); const [px, pz] = m.en(a, -0.2), [qx, qz] = m.en(a, -2.6); viga(l, [px, -pz, Pb - 0.5], [qx, -qz, -0.5], 0.6, 0.8, V) }
        // Lámina que sube de la orilla al tímpano
        const alto = (r: Punto): P3 => [x * (X - 0.1), -r[1] * 0.92, Hb + 0.4 + 2.4 * (1 - Math.abs(r[1]) / Z)], fuera = (r: Punto): P3 => [r[0] * (Math.abs(r[0]) > X ? 1.045 : 1), -r[1] * 1.035, Hb]
        caras(l, i % 2 ? '#e3e6e5' : '#ebedec', null, [fuera(p), fuera(q), alto(q), alto(p)]); viga(l, fuera(p), fuera(q), 0.25, 0.3, '#f4f5f4')
      })
    }
    // Fachadas largas: piso alto volado con tableros blancos entre marcos verdes y puntales en Y
    for (const g of [0, Math.PI]) s.aparte(0, 0, g ? 0 : 180, u => {
      const m = u.liso, f = Z
      m.caja(X * 2, 1.2, P, H - 0.3, 0, f - 0.5, K).caja(X * 2, 1.5, P - 0.75, P + 0.35, 0, f - 0.2, V).caja(X * 2, 1.5, H - 1.3, H - 0.2, 0, f - 0.2, V).caja(X * 2, 5, P - 0.9, P - 0.6, 0, f - 3, '#dfe1dc')
      u.vidrio.caja(X * 2, 0.2, -2, P - 0.8, 0, f - 5, '#2f3a3f'); m.caja(X * 2, 0.4, -3, 0.9, 0, f - 4.8, '#d9d7d0')
      caras(m, '#4a5052', null, [[-X, -(f - 1.6), 2.7], [X, -(f - 1.6), 2.7], [X, -(f - 4.8), 4.1], [-X, -(f - 4.8), 4.1]])
      for (const j of rango(7)) { const x = -X + 0.4 + j * (X * 2 - 0.8) / 6; m.caja(0.75, 1.7, P - 1, H + 0.1, x, f - 0.1, V); viga(m, [x, -(f + 0.3), P + 0.2], [x, -(f - 3.4), 1.4], 0.7, 1.1, V); viga(m, [x, -(f - 4.6), P - 0.5], [x, -(f - 3), 1.6], 0.6, 0.7, V); m.caja(0.8, 1.2, -3, 1.9, x, f - 3.4, V).prisma(0.22, 8, H - 0.2, H + 0.25, x, f + 0.5, '#5d6462') }
    })
    // Escalera exterior en V invertida
    const f = Z, sube = (x: number): number => P - 0.35 - (Math.abs(x) - 1.6) * 0.62
    l.caja(3.4, 3.4, P - 0.75, P - 0.35, 0, f + 2.1, GRIS).caja(3.2, 1, P + 0.6, P + 0.72, 0, f + 0.6, GRIS)
    for (const x of [-1, 1]) {
      for (const z of [f + 0.75, f + 3.55]) { viga(l, [x * 1.5, -z, P + 0.05], [x * 9.4, -z, 0.3], 0.3, 1.5, GRIS); viga(l, [x * 9.2, -z, 0.35], [x * 10.8, -z, 0.35], 0.3, 1.2, GRIS); for (const [u, v] of [[1.9, 1.2], [2.6, 4.3]]) viga(l, [x * u, -z, sube(u) - 0.4], [x * v, -z, -0.8], 0.34, 0.5, GRIS) }
      for (const i of rango(15)) l.caja(0.54, 2.6, sube(1.6 + i * 0.52) - 0.6, sube(1.6 + i * 0.52), x * (1.9 + i * 0.52), f + 2.15, i % 2 ? '#a5a39d' : '#b1afa8')
    }
    for (const z of [f + 3.7]) l.caja(3.4, 0.25, P - 0.7, P + 0.7, 0, z, GRIS)
    l.caja(3, 2.4, -1, 2.9, 0, f + 1, K); s.vidrio.caja(1.5, 0.1, 1, 2.1, 0, f + 2.23, '#4d5c61')
    // Escudo liso al centro del piso alto
    l.add(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 24).rotateX(Math.PI / 2).scale(1, 1.2, 1), '#8fb0c4', 2.9, 7.1, f + 0.17)
  }, b)
  // Cipreses, arbustos en bola y guarnición amarilla
  const W = ejes(C, 99)
  for (const [x, z, h] of [[-19, 36, 14], [9.5, 35, 14.5]] as const) cipres(t, ...W(x, z), h, 2.3)
  for (const x of [-24, -15, -7.5, 3, 14, 20.5]) { const p = W(x, 38.5), y = t.suelo(...p); t.liso.prisma(0.16, 6, y - 0.4, y + 1.6, p[0], -p[1], '#7a6248').add(copa(1.35, 0.85, x, true), '#8ba152', p[0], y + 2.1, -p[1]) }
  manto(t, [W(-26, 33), W(26, 33), W(26, 41), W(-26, 41)], PASTO, 0.14)
  raya(t, [W(-26, 41.1), W(26, 41.1)], 0.3, '#e0b52e', 0.24); seto(t, [W(-25, 33.6), W(-3, 33.6)], 0.8, 0.7); seto(t, [W(3, 33.6), W(25, 33.6)], 0.8, 0.7)
  cerca(t, [W(-26, 40.4), W(4, 40.4)], 2.3, 2.6, '#5f8a72'); cerca(t, [W(8, 40.4), W(26, 40.4)], 2.3, 2.6, '#5f8a72')
}

// ── Acceso principal, andadores techados y antigua rectoría ───────

function accesoCU(t: Taller) {
  const C: Punto = [-1069.6, -1298.4], AZUL = '#3d5480', b = t.suelo(...C)
  t.aparte(...C, 10, s => {
    const l = s.liso, y = (z: number) => 4.55 + (z + 7) * 0.075
    // Cubierta: losa delgada con vigas y casetones oscuros
    placa(l, [[-5.6, 7.5, y(-7.5)], [5.6, 7.5, y(-7.5)], [5.6, -6.5, y(6.5)], [-5.6, -6.5, y(6.5)]], 0.16, '#3a5078', AZUL, '#3c4046')
    for (const x of [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5]) viga(l, [x, 7.5, y(-7.5) - 0.36], [x, -6.5, y(6.5) - 0.36], Math.abs(x) > 5 ? 0.18 : 0.12, 0.44, AZUL)
    for (const i of rango(9)) { const z = -7.4 + i * 1.73; viga(l, [-5.5, -z, y(z) - 0.3], [5.5, -z, y(z) - 0.3], i % 8 ? 0.07 : 0.18, i % 8 ? 0.2 : 0.46, i % 8 ? '#8f98a6' : AZUL) }
    for (const x of [-4.1, 4.1]) for (const z of [-5, 3.6]) l.prisma(0.34, 14, -1, 2.9, x, z, AZUL).prisma(0.22, 14, 2.9, y(z) - 0.3, x, z, AZUL)
    // Banderas en asta inclinada sobre el canto que da a la calle
    ;[['#6a4a9c'], ['#c94b4b', '#e2b93b', '#4d9a5d'], ['#f2f2ee'], ['#5a4a9c', '#e2b93b'], ['#f6f6f2']].forEach((c, i) => { const x = -4.9 + i * 2.45, z0 = y(6.5); l.add(palo([x, -6.4, z0 - 0.1], [x, -7.9, z0 + 2.6], 0.035), '#d9dadb'); const Q = [[7.3, 1.6], [7.9, 2.5], [8.9, 1.6], [8.2, 0.9]], u = (v: number, h: number): P3 => { const g = (n: number) => { const [m, o] = h ? [Q[1][n], Q[2][n]] : [Q[0][n], Q[3][n]]; return m + (o - m) * v }; return [x, -g(0), z0 + g(1)] }; c.forEach((k, j) => { const v0 = j / c.length, v1 = (j + 1) / c.length; for (const o of [-5, 5]) caras(l, k, [x + o, 0, 0], [u(v0, 0), u(v0, 1), u(v1, 1), u(v1, 0)]) }) })
    // Dintel blanco con el nombre, casetas y torniquetes
    l.caja(9.4, 0.7, 3, 3.75, 0, -5.6, '#dfe0dd').caja(2, 5, -1, 2.95, -4.9, -8, AZUL).caja(2, 5, -1, 2.95, 4.9, -8, AZUL).caja(12, 6, 2.95, 3.15, 0, -8, '#dfe0dd')
    rotulo('UMSNH CIUDAD UNIVERSITARIA', 0.29, (g, a, h) => l.add(g, '#3f4c63', a, 3.2 + h, -5.2))
    for (const i of rango(5)) l.caja(0.3, 1.4, -0.5, 1.05, -2.8 + i * 1.4, -6.6, '#c3c7c9')
    // Tótem acanalado con escudo liso
    l.caja(3.3, 0.9, -1, 9.3, -13.6, -2.4, AZUL); for (const i of rango(24)) l.caja(3.36, 0.98, 0.2 + i * 0.38, 0.38 + i * 0.38, -13.6, -2.4, '#34507f')
    l.caja(2.2, 0.1, 6, 8.6, -13.6, -1.85, '#263b63').add(new THREE.CylinderGeometry(0.72, 0.72, 0.08, 22).rotateX(Math.PI / 2).scale(1, 1.15, 1), '#d9dce0', -13.6, 7.35, -1.76); rotulo('UMSNH', 0.44, (g, a, h) => l.add(g, '#c9b27a', -13.6 + a, 5.1 + h, -1.84))
    // Bancas y bolardos con franja amarilla
    for (const x of [-12, -6, 9]) l.caja(2.6, 0.5, 0.4, 0.55, x, 4.4, '#5b6270').caja(0.12, 0.45, -0.5, 0.4, x - 1.1, 4.4, '#5b6270').caja(0.12, 0.45, -0.5, 0.4, x + 1.1, 4.4, '#5b6270')
  }, b)
  const W = ejes(C, 10)
  manto(t, [W(-20, 7.2), W(20, 7.2), W(20, -3), W(6, -3), W(6, -10), W(-6, -10), W(-6, -3), W(-20, -3)], '#c3beb4', 0.14)
  for (const x of [-17, -14, -11, -8, -5, -2, 1, 4, 7, 10, 13, 16]) { const p = W(x, 6.6), y = t.suelo(...p); t.liso.prisma(0.3, 12, y - 0.4, y + 0.6, p[0], -p[1], '#c6c1b6').prisma(0.31, 12, y + 0.34, y + 0.45, p[0], -p[1], '#dcb23a') }
  cerca(t, [W(-36, -3), W(-5.9, -3)], 2.5, 0.42, AZUL, undefined, 0.11); cerca(t, [W(5.9, -3), W(34, -3)], 2.5, 0.42, AZUL, undefined, 0.11)
  for (const [x, z, h] of [[-20, -7, 12], [12, -9, 11], [23, -8, 13]] as const) { const p = W(x, z); palma(t.liso, p[0], t.suelo(...p), -p[1], h) }
  // Andadores: cubierta delgada con plafón de madera sobre postes azules
  const RED: Punto[][] = [[[-1070.6, -1308.6], [-1070.4, -1340], [-1070.3, -1369.3]], [[-1067.3, -1369.3], [-1048.5, -1369.3]], [[-1048.5, -1372.3], [-1048.9, -1420], [-1049.2, -1465.4]], [[-1100.2, -1421], [-1100.4, -1465.4]], [[-1103.6, -1468.4], [-1049, -1468.4], [-975.6, -1468.4]]]
  for (const r of RED) r.slice(1).forEach((q, i) => {
    const p = r[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / 8), u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], g = Math.atan2(u[1], u[0])
    for (const k of rango(n)) {
      const a = entre(p, q, k / n), c = entre(p, q, (k + 1) / n), e = (o: Punto, s: number): P3 => [o[0] - u[1] * s, o[1] + u[0] * s, t.suelo(...o) + 3.25]
      placa(t.liso, [e(a, -2.7), e(c, -2.7), e(c, 2.7), e(a, 2.7)], 0.2, '#97a0ae', AZUL, '#c79a6c')
      raya(t, [a, c], 4.6, '#c3bbae', 0.13)
      for (const f of [0, 0.5]) for (const s of [-2.45, 2.45]) { const o = entre(a, c, f), y = t.suelo(...o); t.liso.caja(0.13, 0.13, y - 0.5, y + 3.08, o[0] - u[1] * s, -(o[1] + u[0] * s), AZUL, g) }
    }
  })
}
function antiguaRectoria(t: Taller) {
  const R: Punto[] = [[-1456.3, -1292.1], [-1480.3, -1292.1], [-1480.3, -1316.8], [-1456.4, -1316.8]], b = t.base(R) + 0.3, K = '#ffffff'
  for (const q of lados(R)) {
    const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), m = pano(t, q, { y0: b - 3, y1: b + 10.1, color: K, fondo: 0.45, vidrio: '#6f93a8', filas: [0, 1, 2].map(i => ({ y0: b + 1 + i * 3.15, y1: b + 2.65 + i * 3.15, vanos: [[L / 2, L - 2.6]] })) })
    for (const i of rango(9)) m.bloque(1.3 + i * (L - 2.6) / 8 - 0.09, 1.3 + i * (L - 2.6) / 8 + 0.09, b + 1, b + 9, -0.42, -0.2, '#dfe3e2')
  }
  t.losa('liso', R, b + 9.5, '#d9d5cc'); t.liso.caja(6, 5, b + 9.4, b + 11.6, -1470, 1306, K)
  t.lienzo('vidrio', [R[1], R[0]]).bloque(10, 14, b - 0.2, b + 2.7, 0, 0.08, '#48606c'); t.lienzo('liso', lados(R).find(l => l[0][1] > -1300 && l[1][1] > -1300)!).bloque(9, 15, b + 2.75, b + 3, 0, 1.8, K)
}

// ── Fiscalía General del Estado ───────────────────────────────────

/** Justicia de bronce: túnica, espada en alto y balanza. */
function bronceJusticia(): THREE.BufferGeometry[] {
  const e = (r: number, x: number, y: number, z: number, sy = 1) => new THREE.SphereGeometry(r, 10, 8).scale(1, sy, 1).translate(x, y, z)
  return [
    new THREE.LatheGeometry([[0.28, 0], [0.2, 0.5], [0.19, 0.9], [0.15, 1.05], [0.19, 1.3], [0.17, 1.42], [0.05, 1.5], [0.05, 1.56]].map(p => new THREE.Vector2(...p)), 12).scale(1, 1, 0.75), e(0.1, 0, 1.65, 0, 1.2),
    palo([-0.17, 0, 1.4], [-0.42, 0, 1.6], 0.055, 0.045, 7), palo([-0.42, 0, 1.6], [-0.62, 0, 1.95], 0.045, 0.035, 7), palo([-0.55, 0, 1.85], [-1.05, 0.05, 2.35], 0.03, 0.012, 5),
    palo([0.17, 0, 1.4], [0.45, 0, 1.42], 0.055, 0.045, 7), palo([0.45, 0, 1.42], [0.72, 0, 1.6], 0.045, 0.035, 7), palo([0.5, 0, 1.6], [0.98, 0, 1.6], 0.018, 0.018, 5),
    ...[0.5, 0.98].flatMap(x => [palo([x, 0, 1.6], [x, 0, 1.25], 0.01, 0.01, 4), new THREE.CylinderGeometry(0.12, 0.05, 0.05, 9).translate(x, 1.24, 0)]),
  ]
}
function fiscalia(t: Taller) {
  const b = -31, AZUL = '#33549a', NARANJA = '#e8a06a', NEGRO = '#2a3238', y = (h: number) => b + h, l = t.liso
  // Dos alas cóncavas que se encuentran en el pórtico central
  const curva = (p: Punto, c: Punto, q: Punto, n: number) => rango(n + 1).map(i => { const s = i / n, u = 1 - s; return [u * u * p[0] + 2 * s * u * c[0] + s * s * q[0], u * u * p[1] + 2 * s * u * c[1] + s * s * q[1]] as Punto })
  const O = curva([-4444, -2291.8], [-4424.6, -2301.2], [-4410.4, -2315], 9), S = curva([-4405.4, -2322.4], [-4398.8, -2333.5], [-4402, -2348.2], 8)
  const atras: Punto[] = [[-4375, -2357], [-4372.6, -2349.5], [-4379.5, -2346.3], [-4378.8, -2326], [-4383.3, -2311], [-4389.9, -2304.5], [-4386.1, -2300.6], [-4406.4, -2282.7], [-4408.1, -2284.9], [-4432.4, -2270.7]]
  const frente = (p: Punto[]) => p.slice(1).forEach((q, i) => {
    const m = t.lienzo('liso', [p[i], q]), v = t.lienzo('vidrio', [p[i], q]), L = m.largo
    v.bloque(-0.02, L + 0.02, y(0), y(4), -0.7, -0.5, NEGRO).bloque(-0.02, L + 0.02, y(4.9), y(7.7), -0.35, -0.15, NEGRO)
    m.bloque(-0.05, L + 0.05, y(-3), y(0.14), -0.9, 0, '#a9a7a1').bloque(-0.02, L + 0.02, y(3.9), y(5), -0.8, -0.2, '#8f9599')
    for (const k of rango(6)) m.bloque(-0.02, L + 0.02, y(4 + k * 0.17), y(4.07 + k * 0.17), -0.2, 0.06, '#d7dbdd')
    m.bloque(-0.03, L + 0.03, y(7.6), y(8.05), -0.6, 0.42, NARANJA).bloque(-0.04, L + 0.04, y(8.05), y(8.6), -0.6, 0.5, '#ffffff').bloque(-0.03, L + 0.03, y(8.6), y(11), -0.6, 0.4, AZUL)
  })
  frente(O); frente(S)
  const FGE = 'FISCALÍA GENERAL DEL ESTADO', h = 1.25, largo = O.slice(1).map((q, i) => Math.hypot(q[0] - O[i][0], q[1] - O[i][1])), total = largo.reduce((s, v) => s + v, 0)
  rotulo(FGE, h, (g, a, s) => { let d = a + total / 2 - 0.6, i = 0; while (i < largo.length - 1 && d > largo[i]) d -= largo[i++]; t.lienzo('liso', [O[i], O[i + 1]]).pon(g, '#ffffff', d, y(9.2) + s, 0.5) })
  // Costados y espalda sobrios, con ventanas corridas
  const cuerpoF = [...O, ...S, ...atras], fondo = [S[S.length - 1], ...atras, O[0]]
  fondo.slice(1).forEach((q, i) => { const p = fondo[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]); pano(t, [p, q], { y0: b - 3, y1: y(11), color: '#dcdcd8', vidrio: NEGRO, filas: L > 8 ? [{ y0: y(1.2), y1: y(3), vanos: parejos(0.8, L - 0.8, Math.round(L / 4.5), 2.8) }, { y0: y(5.4), y1: y(7.2), vanos: parejos(0.8, L - 0.8, Math.round(L / 4.5), 2.8) }] : [] }); const m = t.lienzo('liso', [p, q]); m.bloque(0, L, y(8.6), y(11.05), 0, 0.06, AZUL) })
  t.losa('liso', cuerpoF, y(10.2), '#8c5248')
  for (const p of [[-4425, -2291], [-4397, -2307], [-4391, -2338]] as Punto[]) l.caja(4, 3, y(10), y(11.6), p[0], -p[1], '#d5d7d6', 0.6)
  // Pórtico de placas grises que se cierra hacia abajo, con el escudo liso y la estatua
  t.aparte(-4409.5, -2319, 233.4, s => {
    const m = s.liso, G = '#c2c6c8', f = new THREE.Shape(([[-5.4, 12.2], [5.4, 12.2], [4.4, 3.9], [3.1, 3.9], [3.9, 8.7], [-3.9, 8.7], [-3.1, 3.9], [-4.4, 3.9]]).map(p => new THREE.Vector2(...p as Punto)))
    m.add(new THREE.ExtrudeGeometry(f, { depth: 5.6, bevelEnabled: false }), G, 0, 0, -2.4)
    for (const x of [-3.7, -1.85, 0, 1.85, 3.7]) m.caja(0.04, 0.05, 8.7, 12.2, x, 3.2, '#9da2a5'); m.caja(10.2, 0.05, 10.4, 10.44, 0, 3.2, '#9da2a5')
    for (const x of [-3.7, 3.7]) m.caja(0.9, 1.4, -1, 3.95, x, 2, '#d3d6d7').caja(0.9, 1.4, -1, 3.95, x, -1.6, '#d3d6d7')
    s.vidrio.caja(9.4, 0.2, 0, 8.7, 0, -2.6, NEGRO).caja(7, 0.2, 0, 3.7, 0, -0.6, '#38434a'); m.caja(7.6, 2, 3.8, 5, 0, -1.4, '#8f9599'); for (const k of rango(6)) m.caja(7.4, 0.2, 3.9 + k * 0.18, 3.97 + k * 0.18, 0, -0.35, '#d7dbdd')
    m.add(new THREE.CylinderGeometry(1.25, 1.25, 0.14, 28).rotateX(Math.PI / 2), '#3f4448', 0, 10.5, 3.26).add(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 28).rotateX(Math.PI / 2), '#dfe1e2', 0, 10.55, 3.33)
    for (const [x, w, k] of [[-1.3, 1.2, 1.5], [-0.3, 1.3, 1.8], [0.8, 1.3, 1.7], [1.7, 0.8, 1.4]]) s.muro.caja(w, 1.6, 12.1, 12.2 + k, x, 0.8, '#5a5856', x * 0.05)
    for (const g of bronceJusticia()) m.add(g.scale(1.75, 1.75, 1.75), '#8b6f45', 0, 13.9, 0.8)
  }, b)
  // Prado, andador, palmas y escultura roja plegada
  manto(t, [[-4447, -2295], [-4427, -2304], [-4413, -2317], [-4408, -2325], [-4403.5, -2336], [-4405, -2349], [-4420, -2353], [-4434, -2340], [-4448, -2322], [-4457, -2303]], '#8fa862', 0.14)
  raya(t, [[-4437, -2341], [-4411, -2320.5]], 6, '#a8a49b', 0.2); raya(t, [[-4446, -2297.5], [-4427, -2307], [-4414, -2319]], 2.2, '#8f8d88', 0.2)
  for (const [x, n, k] of [[-4429, -2313, 4.4], [-4427.6, -2314.4, 2.6], [-4410, -2334, 4], [-4411, -2343, 5]] as const) { palma(t.liso, x, t.suelo(x, n), -n, k); t.liso.prisma(1.5, 10, t.suelo(x, n), t.suelo(x, n) + 0.28, x, -n, '#a4695a') }
  t.aparte(-4424, -2337, 233, s => {
    const P: P3[] = [[-4.6, 0, -0.4], [-3.7, -0.4, 5.6], [0.4, 0.4, 0.2], [2.2, -0.3, 6.4], [4, 0.5, 2.6], [7, 0, -0.4]], R = ['#c43d56', '#a92e46', '#d04a63', '#b53550', '#c94059']
    P.slice(1).forEach((q, i) => viga(s.liso, P[i], q, 0.5, 1.5, R[i])); viga(s.liso, [-3.7, 0.4, 5.4], [3.6, 0.8, 2.4], 0.45, 1.3, R[3]); viga(s.liso, [3.8, 0.4, 2.8], [3, -1.6, -0.4], 0.45, 1.3, R[1])
  })
}

// ── Secretaría de Educación ───────────────────────────────────────

/** Mosaico del muro triangular: teselas de color ordenadas alrededor de soles, un árbol claro y llamas; no copia el dibujo. */
function mosaico(s: Taller, x: number, L: number, H: number, afuera: number) {
  const r = azar(1974), P = { rojo: ['#a04a45', '#8c3f3e', '#b0614f', '#7c4a58'], azul: ['#4c6f8f', '#41607f', '#6288a0'], verde: ['#4f8478', '#44756a', '#6c988a'], oro: ['#cfa35c', '#d8b26e', '#bf8a4c'], claro: ['#dfd5bc', '#d4c6a2'] }, w = 0.3
  // Llena el muro completo, desde su canto alto, y se detiene bajo el remate blanco
  for (let z = -1.4; z < L - 0.5; z += w) for (let y = 0.15; y + w < H * (1 - (z + w + 1.5) / (L + 1.5)) - 0.04; y += w) {
    const d = (a: number, b: number) => Math.hypot(z - a, y - b), sol = d(3.2, 3.4), sol2 = d(0.1, 6.7), arbol = Math.hypot((z - 6.4) / 1, (y - 1.4) / 1.25)
    const k = sol < 0.7 ? P.oro : sol < 1.5 ? P.claro : sol < 1.9 ? P.verde : sol < 2.3 ? P.claro : sol2 < 0.55 ? P.claro : sol2 < 1.05 ? P.oro : sol2 < 1.4 ? P.azul : arbol < 1.25 ? Math.abs(z - 6.4) < 0.25 ? P.azul : P.claro : d(6, 4) < 1.1 ? P.oro : Math.sin(z * 1.7 + y * 1.3) + Math.sin(y * 2.6 - z) > 0.55 ? P.azul : Math.sin(z * 2.9 - y * 2.1) > 0.75 ? P.verde : Math.sin(z * 4.1 + y * 3) > 0.9 ? P.oro : P.rojo
    caras(s.liso, k[Math.floor(r() * k.length)], [x - afuera * 5, -z, y], [[x, -z, y], [x, -(z + w), y], [x, -(z + w), y + w], [x, -z, y + w]])
  }
}
const ROSADA = '#d9568f'
function educacion(t: Taller) {
  const R: Punto[] = [[-4308, -1872.4], [-4326.6, -1836.4], [-4339.8, -1835.3], [-4353.4, -1842.2], [-4331.9, -1883.9], [-4326.3, -1881], [-4314.6, -1903.7], [-4268.5, -1880.3], [-4272.9, -1871.7], [-4250, -1860.1], [-4278.1, -1805.3], [-4285.1, -1808.9], [-4293.1, -1793.3], [-4330.5, -1812.4], [-4324.2, -1824.6], [-4320.7, -1822.9], [-4317.3, -1829.7], [-4311.1, -1831], [-4299.2, -1824.9], [-4281.7, -1859]]
  const b = -29.5, H = 8, VIDRIO = '#4a5960'
  // Alas de dos pisos: planta baja con canceles, antepecho blanco, ventana corrida y faja magenta
  for (const l of lados(R)) {
    // El frente al norponiente se arma aparte
    if ([l[0], l[1]].every(p => p[0] < -4326 && p[1] > -1842.5 && p[1] < -1835)) continue
    const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), n = Math.max(1, Math.round(L / 5)), corto = L < 10
    const m = pano(t, l, { y0: b - 3, y1: b + H, color: '#ffffff', fondo: 0.35, vidrio: VIDRIO, filas: corto ? [] : [{ y0: b + 0.9, y1: b + 2.6, vanos: parejos(0.6, L - 0.6, n, (L - 1.2) / n - 0.9) }, { y0: b + 4.5, y1: b + 5.8, vanos: [[L / 2, L - 1.6]] }] })
    if (corto) continue
    for (const i of rango(n * 2 - 1)) m.bloque(0.8 + (i + 1) * (L - 1.6) / (n * 2) - 0.05, 0.8 + (i + 1) * (L - 1.6) / (n * 2) + 0.05, b + 4.5, b + 5.8, -0.36, -0.2, '#e6e6e2')
    m.bloque(0.6, L - 0.6, b + 5.8, b + H + 0.02, 0, 0.14, ROSADA)
    // Muro blanco en cuña al remate de los lados largos
    if (L > 20) for (const a of l[0][0] === -4308 || l[1][0] === -4308 ? [] : [0.2, L - 0.2]) { const [x0, z0] = m.en(a, 0); if (Math.hypot(x0 + 4330.5, z0 - 1812.4) < 2) continue; const [x1, z1] = m.en(a, 3.4), u = Math.cos(m.giro) * 0.22, v = Math.sin(m.giro) * 0.22, c = (x: number, z: number, y: number): P3[] => [[x - u, -z - v, y], [x + u, -z + v, y]]; const [A, B] = c(x0, z0, b - 1), [C, D] = c(x1, z1, b - 1), [E, F] = c(x0, z0, b + H + 0.5); tronco(t.liso, [A, B, D, C], [E, F, ...c(x1, z1, b + 0.3).reverse()] as P3[], '#ffffff') }
  }
  t.losa('liso', R, b + H - 0.5, '#cfc3bb')
  // El ala nororiente lleva techo rojo
  const rojo: Punto[] = [[-4278.8, -1807], [-4284.8, -1810.2], [-4292.8, -1794.8], [-4329, -1813], [-4323.6, -1823.6], [-4320.2, -1821.6], [-4316.8, -1828.6], [-4311, -1829.8], [-4298.8, -1823.4], [-4281.6, -1857.4], [-4252, -1859.6]]
  t.losa('liso', rojo, b + H - 0.42, '#c0514a')
  for (const p of [[-4330, -1860], [-4300, -1885], [-4270, -1840], [-4305, -1810]] as Punto[]) t.liso.caja(3, 2.4, b + H - 0.6, b + H + 0.9, p[0], -p[1], '#dcdad4', 0.48)
  const C: Punto = [-4341.3, -1836], G = 332.7, g = t.suelo(...C)
  t.aparte(...C, G, s => {
    const l = s.liso, W = 13.6, T = 9.4, h = 15.5
    // Cuerpo del frente: faja con el nombre, ventana corrida y visera de costados sesgados
    l.caja(W * 2, 7, -3, 4.7, 0, -3.5, '#ffffff'); s.vidrio.caja(W * 2 - 1.4, 0.2, 4.7, 6.1, 0, -0.5, VIDRIO); l.caja(W * 2, 6.2, 4.6, 6.2, 0, -3.9, '#d9dad8')
    l.caja(W * 2 - 0.4, 0.3, 2.5, 4.7, 0, 0.16, '#dccfdc').caja(W * 2 - 0.2, 0.5, 2.3, 2.5, 0, 0.22, '#ffffff')
    for (const i of rango(13)) l.caja(0.09, 0.12, 4.7, 6.1, -W + 1.6 + i * 2, -0.38, '#dfe1e0')
    tronco(l, [[-W, 0.3, 6.1], [W, 0.3, 6.1], [W, 7, 6.1], [-W, 7, 6.1]].map(p => [p[0], p[1] - 0.8, p[2]] as P3), [[-W + 1.9, 1, T], [W - 1.9, 1, T], [W - 1.9, 7, T], [-W + 1.9, 7, T]], '#ffffff', '#f4f3ef')
    rotulo('SECRETARÍA DE EDUCACIÓN', 0.86, (q, a, y) => l.add(q, '#6a3f63', a, 3.15 + y, 0.36))
    // Dos muros triangulares que bajan hacia la plaza; el de la izquierda lleva el mosaico
    for (const x of [-W, W]) {
      const c = x < 0 ? 0.45 : 0.4, P = (z: number, y: number): P3[] => [[x - c, -z, y], [x + c, -z, y]]
      tronco(l, [...P(-1.5, -2), ...P(h, -2).reverse()], [...P(-1.5, T - 0.3), ...P(h, 0.05).reverse()], '#ffffff')
      tronco(l, [...P(-1.5, T - 0.3), ...P(h, 0.05).reverse()].map((p, i) => [p[0] + (i % 3 ? 0.1 : -0.1), p[1], p[2]] as P3), [...P(-1.5, T), ...P(h, 0.35).reverse()].map((p, i) => [p[0] + (i % 3 ? 0.1 : -0.1), p[1], p[2]] as P3), '#ffffff')
    }
    mosaico(s, -W - 0.49, h, T - 0.3, -1)
    // Talud de pasto con cerca blanca
    caras(l, '#8fa35c', null, [[-W + 0.4, -0.3, 2.4], [W - 0.4, -0.3, 2.4], [W - 0.4, -9, 0.7], [-W + 0.4, -9, 0.7]]); l.caja(W * 2 - 0.8, 0.3, -1, 0.75, 0, 9.1, '#d9d6cf')
    for (const y of [0.9, 1.9]) l.caja(W * 2 - 0.9, 0.06, y, y + 0.08, 0, 9.6, '#ffffff'); for (const i of rango(66)) l.caja(0.13, 0.05, -0.3, 2.2, -W + 0.6 + i * (W * 2 - 1.2) / 65, 9.65, '#ffffff')
    // Cubierta ligera sobre armadura a la derecha
    placa(l, [[W + 1.5, 4, 8.6], [W + 11, 4, 6.2], [W + 11, -6, 6.2], [W + 1.5, -6, 8.6]], 0.14, '#eceeec', '#dfe2e0')
    for (const z of [-3.6, 5.4]) { viga(l, [W + 1.8, -z, 8.2], [W + 10.8, -z, 5.9], 0.16, 0.3, '#ffffff'); l.add(palo([W + 5, -z, -0.5], [W + 3, -z, 8], 0.12), '#ffffff').add(palo([W + 5, -z, -0.5], [W + 9, -z, 6.4], 0.12), '#ffffff') }
  }, g)
  // Plaza de concreto con franjas oscuras y guarnición amarilla
  const W = ejes(C, G), Z: Punto[] = [[-4309, -1870], [-4326.2, -1837], W(-13, -7), W(-14, 9.8), W(14, 9.8), W(14, 21), W(-20, 21), [-4324.6, -1825.4], [-4320.8, -1824.2], [-4317.6, -1830.6], [-4311, -1832], [-4299.8, -1826.2], [-4283.2, -1858.4]]
  manto(t, Z, '#cfc8ba', 0.14)
  for (const [p, q] of [[[-4322, -1829], [-4297, -1864]], [[-4313, -1834], [-4290, -1861]], [[-4322, -1845], [-4306, -1831]], [[-4316, -1857], [-4297, -1835]], [W(-14, 18.4), W(14, 18.4)], [W(0, 15.8), W(0, 21)]] as Lado[]) raya(t, [p, q], 0.7, '#7d7871', 0.19)
  raya(t, [W(-20, 21.1), W(14, 21.1)], 0.3, '#e0b52e', 0.26)
}

// ── Estación Estadio del teleférico ───────────────────────────────

function estacionEstadio(t: Taller) {
  const C: Punto = [-3858, 1878], G = 212, b = t.suelo(...C) + 0.2, W = ejes(C, G), PANEL = '#ded2c6', TERRA = '#cb9581'
  // Plaza de concreto con jardineras ovaladas; al norponiente, cajones de estacionamiento
  manto(t, [W(-44, -21), W(43, -21), W(43, 20), W(36, 33), W(8, 37), W(-20, 33), W(-44, 33)], '#d3cabb', 0.17)
  for (const [x, z, r, k] of [[31, -11, 6.5, 0.6], [35, 3, 4.6, 0.7], [29, 13, 4.4, 0.55], [20, 24, 1, 1], [8, 26, 1, 1], [-4, 28, 1, 1], [36, 22, 3.6, 0.6]]) {
    const o = rango(18).map(i => { const a = i * Math.PI / 9; return W(x + Math.cos(a) * r, z + Math.sin(a) * r * k) }); manto(t, o, '#9b6452', 0.3); raya(t, [...o, o[0]], 0.25, '#b9b2a6', 0.34)
    if (r > 2) for (const i of rango(7)) mata(t, ...W(x + Math.cos(i * 2.4) * r * 0.55, z + Math.sin(i * 2.4) * r * k * 0.55), 0.45, ['#7d8f58', '#8f9a62', '#6c8050'][i % 3])
  }
  seto(t, [W(43.2, -14), W(43.2, 20), W(36, 33.4), W(8, 37.4), W(-20, 33.4)], 1.6, 0.6, '#75885a')
  for (const i of rango(12)) raya(t, [W(-43, -18 + i * 3), W(-37.6, -18 + i * 3)], 0.12, '#f3f1ea', 0.22)
  raya(t, [W(-26, -20), W(-26, 32)], 0.18, '#e0b52e', 0.22)
  for (const [x, z] of [[24, 21], [12, 23], [-2, 24], [-14, 25], [27, 2], [28, -16]]) farol(t, ...W(x, z), 5.5, '#7d868b', G * RAD, false)
  t.aparte(...C, G, s => {
    const m = s.muro, l = s.liso, v = s.vidrio, L0 = -20, L1 = 20, Z1 = 16
    const losetas = (x0: number, x1: number, z: number, y0: number, y1: number, f: number) => { for (let x = x0 + 3; x < x1 - 1; x += 3) m.caja(0.04, 0.04, y0, y1, x, z + f * 0.02, '#c3b6a9'); for (let y = y0 + 1.6; y < y1; y += 1.6) m.caja(x1 - x0, 0.04, y, y + 0.04, (x0 + x1) / 2, z + f * 0.02, '#c3b6a9') }
    // Mitad norte: caja de tableros con techo de lámina gris y pretil que sube al norponiente
    tronco(m, [[L0, 0, -3], [L1, 0, -3], [L1, 17, -3], [L0, 17, -3]], [[L0, 0, 11.2], [L1, 0, 10], [L1, 17, 10], [L0, 17, 11.2]], PANEL, '#cfd2d2')
    for (const z of [-16.8, -0.4]) placa(m, [[L0, -z - 0.2, 11.8], [L1, -z - 0.2, 10.6], [L1, -z + 0.2, 10.6], [L0, -z + 0.2, 11.8]], 1, PANEL)
    for (const x of [L0 + 0.2, L1 - 0.2]) m.caja(0.4, 16.8, 9, x < 0 ? 11.8 : 10.6, x, -8.6, PANEL)
    for (const i of rango(13)) placa(l, [[L0 + 0.5, 1.4 + i * 1.2, 11.3], [L1 - 0.5, 1.4 + i * 1.2, 10.1], [L1 - 0.5, 1.5 + i * 1.2, 10.1], [L0 + 0.5, 1.5 + i * 1.2, 11.3]], 0.12, '#b9bfc0')
    // Fachada de la calle: base terracota con cortinas metálicas y cinco ranuras
    m.caja(40.1, 0.3, -3, 4.1, 0, -17.1, TERRA); losetas(L0, L1, -17.05, 4.1, 10.4, -1)
    for (const x of [-16.4, -9.2, -2, 5.2, 12.4]) v.caja(0.75, 0.2, 5.1, 7.6, x, -17.02, '#3c4a4f')
    for (const x of [-14.5, -4.5]) { l.caja(7, 0.2, 1.3, 3.5, x, -17.28, '#8e9496').caja(7.4, 0.5, 3.4, 3.9, x, -17.35, '#4b5052'); v.caja(7, 0.2, 0, 1.4, x, -17.24, '#39464b'); for (const k of rango(9)) l.caja(7, 0.06, 1.35 + k * 0.24, 1.42 + k * 0.24, x, -17.4, '#7b8183') }
    v.caja(15, 0.2, 0, 3.4, 10.5, -17.28, '#46565c'); l.caja(15.4, 0.6, 3.4, 3.75, 10.5, -17.35, '#4b5052')
    m.caja(0.3, 17, -3, 4, L1 + 0.05, -8.6, TERRA).caja(0.3, 17, -3, 1.6, L0 - 0.05, -8.6, TERRA); losetas(L0, L1, 0, 5, 9, 1)
    for (const z of [-4.5, -7.5]) v.caja(0.2, 0.8, 5, 7.2, L1 + 0.02, z, '#3c4a4f'); v.caja(0.2, 3.4, 0, 2.6, L1 + 0.24, -5.6, '#39464b')
    // Mitad sur: andén bajo la cubierta en V, cerrado a la calle interior y abierto al oriente
    m.caja(35, 0.4, -3, 7.4, L1 - 17.5 - 4 + 1.5, Z1, PANEL).caja(0.4, Z1, -3, 8.4, -17.4, Z1 / 2, PANEL); losetas(-17.4, 17.4, Z1 + 0.2, 0.2, 7.4, 1)
    m.caja(22, 0.1, 0.7, 2.1, -6.2, Z1 + 0.24, TERRA).caja(10.6, 0.1, 2.9, 4.5, 12.1, Z1 + 0.24, TERRA).caja(0.9, 0.9, -3, 8.6, 17.4, Z1, '#e9e7e2')
    v.caja(9, 0.1, 4.7, 6, -6.5, Z1 + 0.25, '#42525a'); for (const i of rango(7)) l.caja(0.08, 0.12, 4.7, 6, -11 + i * 1.5, Z1 + 0.3, '#3b4247')
    v.caja(4.6, 0.1, 0, 3.2, 7.6, Z1 + 0.27, '#2b3438'); l.caja(5.6, 1.6, 3.2, 3.45, 7.6, Z1 + 0.8, '#5a6166'); for (const i of rango(4)) l.caja(7 + i * 0.5, 0.36, -1, 0.75 - (i + 1) * 0.17, 5.4, Z1 + 0.4 + i * 0.35, '#c9c2b5')
    rotulo('ESTACION ESTADIO', 0.62, (g, a, y) => l.add(g, '#5b4a86', 12.2 + a * 0.98, 5.4 + y, Z1 + 0.3))
    // Base del andén, piso, fondo oscuro y barandal
    m.caja(37, Z1 - 0.2, -3, 4, 1.4, Z1 / 2, TERRA).caja(37.2, Z1 - 0.3, 4, 4.25, 1.4, Z1 / 2, '#8f8a84'); m.caja(37, 0.3, 4.2, 10, 0.6, 0.25, '#4c4a4a').caja(0.3, Z1 - 0.6, 4.2, 9.6, -15.6, Z1 / 2, '#3f4042')
    v.caja(2.4, 0.1, 0.4, 2.8, 8, 0, '#39464b'); v.caja(0.1, 1.2, 1.2, 2.6, 19.95, 12.6, '#39464b').caja(0.12, 3, 0, 2.7, 19.95, 3.6, '#2b3438')
    for (const y of [4.8, 5.3]) l.caja(0.06, Z1 - 1, y, y + 0.06, 19.7, Z1 / 2, '#dfe2e2'); for (const i of rango(10)) l.caja(0.05, 0.05, 4.2, 5.35, 19.7, 0.8 + i * 1.6, '#dfe2e2')
    // Cubierta blanca en V con canto oscuro
    const NEGRO = '#33373c', f0 = -0.6, f1 = 18.2
    placa(l, [[-26, -f0, 11.9], [-1, -f0, 9.6], [-1, -f1, 9.6], [-26, -f1, 11.9]], 0.9, '#ffffff', NEGRO, '#4a4f55'); placa(l, [[-1, -f0, 9.6], [24, -f0, 13], [24, -f1, 13], [-1, -f1, 9.6]], 0.9, '#ffffff', NEGRO, '#4a4f55')
    l.caja(0.6, f1 - f0, 9.55, 9.72, -1, (f0 + f1) / 2, '#7a8084')
    for (const x of [-21, -13, -5, 5, 13, 19]) for (const z of [1, 15.4]) l.caja(0.4, 0.4, x < -17 ? -1 : 4, x < -1 ? 9.6 + (-1 - x) * 0.092 - 0.7 : 9.6 + (x + 1) * 0.136 - 0.7, x, z, NEGRO)
    for (const i of rango(9)) { const x = 2 + i * 2.6; viga(l, [x, 0.2, 9.6 + (x + 1) * 0.136 - 1.05], [x, -17.8, 9.6 + (x + 1) * 0.136 - 1.05], 0.16, 0.34, '#8a4a38') }
    // Torre de la línea al oriente, con su cruceta y tren de poleas
    const A = '#b9bec1', z0 = 8
    l.prisma(1.1, 8, -1, 0.7, 24.5, z0, '#cfcac0').prisma(0.62, 16, 0.5, 12, 24.5, z0, A, 0.5).caja(0.5, 7.4, 11.4, 12, 24.5, z0, A).caja(0.4, 6.2, 8.6, 9, 23.6, z0, A)
    for (const z of [z0 - 3, z0 + 3]) { viga(l, [14, -z, 8.2], [28, -z, 11.6], 0.5, 0.34, A); viga(l, [14, -z, 9], [28, -z, 12.4], 0.1, 0.1, '#dfe2e2'); for (const i of rango(9)) l.add(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 10).rotateX(Math.PI / 2), '#5d6467', 15 + i * 1.5, 8.05 + i * 0.364, z).caja(0.06, 0.06, 8.4 + i * 0.364, 9.2 + i * 0.364, 15 + i * 1.5, z, '#dfe2e2'); viga(l, [24.5, -z0, 9.6], [24.5, -z, 11.4], 0.2, 0.2, A) }
    for (const i of rango(16)) l.caja(0.06, 0.5, 1.2 + i * 0.65, 1.26 + i * 0.65, 25.3, z0, '#dfe2e2')
    l.caja(24, 7.4, 7.8, 8.2, 2, z0, '#7e8588').add(new THREE.CylinderGeometry(3, 3, 0.35, 26), '#d9b13e', 11, 7.3, z0); for (const x of [-7, 2, 11]) for (const z of [z0 - 2, z0 + 2]) l.caja(0.5, 0.5, 4, 7.9, x, z, '#9aa1a4')
  }, b)
}

// ── Planta industrial del Distribuidor Monarca ────────────────────

/** Nave de bóveda rebajada entre dos puntos del eje, con muros y costillas translúcidas. */
function nave(t: Taller, a: Punto, c: Punto, ancho: number, piso: number, muro: number, sube: number, op: { color?: string; franja?: string; cada?: number; abierta?: boolean } = {}) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]), rumbo = Math.atan2(c[0] - a[0], c[1] - a[1]) / RAD, n = 10, A = ancho / 2, y = (k: number) => muro + sube * (1 - (k / n * 2 - 1) ** 2), x = (k: number) => (k / n * 2 - 1) * A
  t.aparte((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, rumbo, s => {
    const l = s.liso, Z = L / 2, K = op.color ?? '#e9eded', cada = op.cada ?? 9, tramosN = Math.max(1, Math.round(L / cada))
    if (op.abierta) for (const u of [-A + 0.3, A - 0.3]) for (const i of rango(tramosN + 1)) l.caja(0.4, 0.4, -3, muro, u, -Z + 0.3 + i * (L - 0.6) / tramosN, '#ffffff')
    else { for (const u of [-A + 0.15, A - 0.15]) l.caja(0.3, L, -4, muro, u, 0, '#ffffff'); for (const z of [-1, 1]) caras(l, '#ffffff', [0, 0, muro], [[-A, -z * (Z - 0.05), -4], [A, -z * (Z - 0.05), -4], ...rango(n + 1).map(k => [x(n - k), -z * (Z - 0.05), y(n - k)] as P3)]) }
    for (const k of rango(n)) placa(l, [[x(k), Z + 0.35, y(k) + 0.12], [x(k + 1), Z + 0.35, y(k + 1) + 0.12], [x(k + 1), -Z - 0.35, y(k + 1) + 0.12], [x(k), -Z - 0.35, y(k) + 0.12]], 0.14, K, '#e4e7e8', '#8d9498')
    for (const i of rango(tramosN)) { const z = -Z + (i + 0.5) * L / tramosN; for (const k of rango(n)) caras(l, op.franja ?? '#a9b3b6', null, [[x(k), -z + 0.55, y(k) + 0.16], [x(k + 1), -z + 0.55, y(k + 1) + 0.16], [x(k + 1), -z - 0.55, y(k + 1) + 0.16], [x(k), -z - 0.55, y(k) + 0.16]]) }
  }, piso)
}
function planta(t: Taller) {
  const R: Punto[] = [[-2793.3, -2991.2], [-2792.7, -2904], [-2819.2, -2905.1], [-2842.7, -2906], [-2846.4, -2906.2], [-2862.6, -2932.8], [-2861.8, -2949.3], [-2872.3, -2949.7], [-2883.4, -2969.1], [-2888.9, -2997.7], [-2872.2, -3000.4], [-2827.2, -2997.8], [-2827, -2992.7]]
  const b = -4.6, l = t.liso, y = (h: number) => b + h
  manto(t, R, '#a9a49b', 0.12)
  for (const q of lados(R)) { const m = t.lienzo('liso', q), s = Math.min(t.suelo(...q[0]), t.suelo(...q[1])), f = Math.max(t.suelo(...q[0]), t.suelo(...q[1])); m.bloque(0, m.largo, s - 2, f + 3.4, -0.3, 0, '#ffffff') }
  // Naves paralelas; el piso sube hacia el sur
  nave(t, [-2819, -2915.6], [-2851.5, -2915.6], 18.6, y(0), 6.4, 3, { cada: 7 })
  nave(t, [-2819, -2934.2], [-2861, -2934.2], 17.8, y(0.4), 6.8, 2.8, { cada: 6, franja: '#8f9a9e' })
  nave(t, [-2819, -2952.4], [-2867, -2952.4], 17.8, y(0.9), 7, 2.8, { cada: 4, franja: '#b98d88' })
  nave(t, [-2819, -2970.2], [-2876, -2970.2], 17, y(1.4), 7.2, 2.6, { cada: 4, franja: '#a2adb1' })
  nave(t, [-2828, -2987.2], [-2884, -2987.2], 16.4, y(1.9), 6.8, 2.4, { cada: 8 })
  nave(t, [-2806, -2906], [-2806, -2934], 24.6, y(0.4), 8.6, 3.4, { cada: 7, abierta: true, color: '#e9ecec', franja: '#8d989c' }); nave(t, [-2806, -2934.4], [-2806, -2990.4], 24.6, y(1.6), 8.6, 3.2, { cada: 8 })
  // Acceso bajo hacia el distribuidor, con marquesina y disco liso
  const acceso: Punto[] = [[-2819.4, -2905], [-2819.4, -2899.1], [-2827.8, -2899.4], [-2827.9, -2895.7], [-2836.4, -2896.1], [-2836.2, -2899.7], [-2842.9, -2899.9], [-2842.7, -2906]]
  cuerpo(t, acceso, { y0: -5.4, y1: -0.9, color: '#ffffff', techo: '#e9e9e6', pretil: 0.7 })
  const f = lados(acceso).find(q => q[0][1] > -2896.5 && q[1][1] > -2896.5)!, F = t.lienzo('liso', f); t.lienzo('vidrio', f).bloque(2.6, 5.9, -5.4, -2.9, 0, 0.06, '#3f4d53'); F.bloque(0, F.largo, -2.7, -0.2, 0, 0.35, '#ffffff').pon(new THREE.CylinderGeometry(1, 1, 0.12, 26).rotateX(Math.PI / 2), '#c9ced0', F.largo / 2, -1.35, 0.4)
  // Edificio de oficinas del lado del camino y prisma liso entre las naves
  const o: Punto[] = [[-2872.6, -2951.5], [-2882.4, -2969.3], [-2876, -2973.6], [-2866, -2956]]
  for (const q of lados(o)) { const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]); pano(t, q, { y0: b - 3, y1: y(10.8), color: '#ffffff', filas: L > 12 ? [{ y0: y(3.4), y1: y(4.6), vanos: parejos(2, L - 2, 4, 1.8) }, { y0: y(7), y1: y(8.4), vanos: parejos(1, L - 1, 5, 2.4) }] : [], vidrio: '#46545a' }) }
  t.losa('liso', o, y(10.3), '#eceeee')
  l.caja(18, 11.5, y(1), y(18.4), -2852, 2973, '#f3f6f8').caja(17.4, 10.9, y(18.4), y(18.55), -2852, 2973, '#dfe4e6'); for (const x of [-6.6, 6.6]) for (const s of [-1, 1]) l.caja(0.5, 0.06, y(9), y(18.2), -2852 + x, 2973 + s * 5.78, '#e2d9a0')
  // Al otro lado de la calle: nave con hastial curvo y gran prisma blanco a dos aguas
  const D: Punto = [-2805.2, -3041.6]
  nave(t, [-2806.8, -3005.6], [-2805.6, -3031.4], 34, -2.2, 6.6, 3.6, { cada: 9 })
  t.aparte(...D, 2.6, s => { const m = s.liso, X = 17.4, Z = 11, H = 18.6; for (const z of [-Z, Z]) caras(m, '#ffffff', [0, 0, 5], [[-X, z, -4], [X, z, -4], [X, z, H], [0, z, H + 2.2], [-X, z, H]]); for (const x of [-X, X]) m.caja(0.2, Z * 2, -4, H, x * 0.995, 0, '#ffffff'); for (const x of [-1, 1]) placa(m, [[x * (X + 0.2), Z + 0.2, H + 0.02], [0, Z + 0.2, H + 2.28], [0, -Z - 0.2, H + 2.28], [x * (X + 0.2), -Z - 0.2, H + 0.02]], 0.2, '#f3f5f5', '#dcdfe0') }, -2)
}

// ── Estadio Universitario ─────────────────────────────────────────

/** Grada techada en ejes propios: el público mira a +z, el frente está en z = 0. */
function grada130(t: Taller, C: Punto, rumbo: number, fondo: number, filas: number, techo: number) {
  t.aparte(...C, rumbo, s => {
    const l = s.liso, X = 64.8, AZUL = '#33507f', h = 0.42, d = 0.82, y0 = 1.7, z0 = -2.2, S = 12, w = X * 2 / S, arriba = y0 + filas * h, zf = z0 - filas * d
    // Muro frontal con barandal, andador y escalones de concreto
    l.caja(X * 2, 0.35, -2, y0, 0, -0.2, AZUL).caja(X * 2, 2.1, -2, y0 - 0.12, 0, -1.2, '#c9c6bf'); cerca(s, [[-X, 0.2], [X, 0.2]], 1, 2.4, AZUL, y0, 0.07)
    for (const i of rango(filas)) s.muro.caja(X * 2, d + 0.02, i ? y0 + i * h - 0.5 : -2, y0 + (i + 1) * h, 0, z0 - (i + 0.5) * d, i % 2 ? '#c8c5be' : '#d0cdc6')
    // Butacas por sección: rojo a los lados, blanco y azul al centro con cortes en diagonal
    const K = ['#cf4a4a', '#ffffff', '#3f6cb0']
    for (const j of rango(S)) for (const i of rango(filas)) {
      const boca = [2, 5, 8, 11].includes(j + 1) && i > filas - 8, x0 = -X + j * w + 0.6, x1 = x0 + w - 1.2, c = (j + (j > 5 ? 1 : 0)) % 3, corte = x0 + (x1 - x0) * (j % 2 ? i / filas : 1 - i / filas), y = y0 + (i + 1) * h
      if (boca) continue
      for (const [a, e, k] of [[x0, corte, K[c]], [corte, x1, K[(c + 1) % 3]]] as const) if (e - a > 0.3) l.caja(e - a, 0.42, y, y + 0.36, (a + e) / 2, z0 - (i + 0.55) * d, k)
    }
    // Bocas de acceso de concreto ocre
    for (const j of [1, 4, 7, 10]) { const x = -X + (j + 0.5) * w, y = arriba - 6 * h; tronco(l, caja4(x - 2.6, x + 2.6, zf, zf + 5.4, y - 1), [[x - 2.6, -zf, arriba + 2.1], [x + 2.6, -zf, arriba + 2.1], [x + 2.6, -(zf + 4.4), arriba + 1.4], [x - 2.6, -(zf + 4.4), arriba + 1.4]], '#b7a585'); l.caja(3.6, 0.1, y, y + 2.3, x, zf + 5.1, '#3c3d42') }
    // Muro alto azul, hueco de luz y cubierta de armadura
    l.caja(X * 2, 0.4, arriba - 1.5, arriba + 2.7, 0, zf - 0.3, AZUL).caja(X * 2, 0.3, -3, arriba - 1.2, 0, zf - 1.4, '#d9d7d1').caja(X * 2, 1.6, arriba - 1.6, arriba - 1.2, 0, zf - 0.8, '#c9c6bf')
    for (const x of [-X, X]) tronco(l, [[x - 0.2, 0, -2], [x + 0.2, 0, -2], [x + 0.2, -zf + 1.4, -2], [x - 0.2, -zf + 1.4, -2]], [[x - 0.2, 0, y0], [x + 0.2, 0, y0], [x + 0.2, -zf + 1.4, arriba + 2.7], [x - 0.2, -zf + 1.4, arriba + 2.7]], '#d9d7d1')
    const T = techo, atras = -fondo - 0.6, y = (z: number) => T + (z - atras) * 0.07, G = '#cfd4d6'
    placa(l, [[-X - 0.6, -atras, y(atras)], [X + 0.6, -atras, y(atras)], [X + 0.6, -1.6, y(1.6)], [-X - 0.6, -1.6, y(1.6)]], 0.18, '#ffffff', '#dfe3e4', '#aeb5b8')
    for (const i of rango(14)) {
      const x = -X + 0.8 + i * (X * 2 - 1.6) / 13, zc = zf - 0.9
      l.caja(0.5, 0.5, -3, y(zc) - 0.2, x, zc, G); viga(l, [x, -atras - 0.2, y(atras) - 0.4], [x, -1.2, y(1.2) - 0.4], 0.2, 0.24, G); viga(l, [x, -zc, y(zc) - 2], [x, -1.2, y(1.2) - 0.7], 0.2, 0.24, G)
      for (const k of rango(6)) { const a = zc + (1.2 - zc) * k / 6, e = zc + (1.2 - zc) * (k + 0.5) / 6, g = zc + (1.2 - zc) * (k + 1) / 6, bajo = (z: number) => y(zc) - 2 + (y(1.2) - 0.7 - y(zc) + 2) * (z - zc) / (1.2 - zc); viga(l, [x, -a, y(a) - 0.5], [x, -e, bajo(e)], 0.12, 0.12, G); viga(l, [x, -e, bajo(e)], [x, -g, y(g) - 0.5], 0.12, 0.12, G) }
    }
    for (const z of [-4, -10]) viga(l, [-X, -z, y(z) - 0.45], [X, -z, y(z) - 0.45], 0.16, 0.24, G)
  })
}
function estadioUniversitario(t: Taller) {
  const C: Punto = [-2101.6, -1512], G = 12.7, W = ejes(C, G)
  /** Óvalo de pista: dos rectas y dos medias vueltas a distancia r del eje. */
  const ovalo = (r: number, n = 16) => { const s = 42.2, p: Punto[] = []; for (const i of rango(n + 1)) { const a = Math.PI * i / n; p.push(W(Math.cos(a) * r, -s - Math.sin(a) * r)) } for (const i of rango(n + 1)) { const a = Math.PI + Math.PI * i / n; p.push(W(Math.cos(a) * r, s - Math.sin(a) * r)) } return p }
  const banda = (r0: number, r1: number, color: string, sube: number) => { const a = ovalo(r0), c = ovalo(r1), q = (p: Punto): P3 => [...p, t.suelo(...p) + sube]; a.forEach((p, i) => { const j = (i + 1) % a.length, n = i === 16 || i === 33 ? 5 : 1; for (const k of rango(n)) caras(t.liso, color, null, [q(entre(p, a[j], k / n)), q(entre(p, a[j], (k + 1) / n)), q(entre(c[i], c[j], (k + 1) / n)), q(entre(c[i], c[j], k / n))]) }) }
  manto(t, ovalo(36.4, 12), '#8db35e', 0.2)
  banda(36.4, 45.2, '#cf7a5e', 0.22); for (const i of rango(8)) banda(36.5 + i * 1.22, 36.62 + i * 1.22, '#f4ece2', 0.26)
  // Cancha: franjas de corte, líneas y porterías
  for (const i of rango(10)) if (i % 2) { const z = -50 + i * 10; manto(t, [W(-32, z), W(32, z), W(32, z + 10), W(-32, z + 10)], '#99bd6a', 0.24) }
  const lin = (p: Punto[]) => raya(t, p.map(q => W(q[0], q[1])), 0.16, '#ffffff', 0.29)
  lin([[-32, -50], [32, -50], [32, 50], [-32, 50], [-32, -50]]); lin([[-32, 0], [32, 0]]); lin(rango(25).map(i => [Math.cos(i * Math.PI / 12) * 9.15, Math.sin(i * Math.PI / 12) * 9.15]))
  for (const s of [-1, 1]) { lin([[-20, s * 50], [-20, s * 33.5], [20, s * 33.5], [20, s * 50]]); lin([[-9, s * 50], [-9, s * 44.5], [9, s * 44.5], [9, s * 50]]); const p = W(-3.66, s * 50.2), q = W(3.66, s * 50.2), z = t.suelo(...p); for (const c of [p, q]) t.liso.caja(0.12, 0.12, z, z + 2.6, c[0], -c[1], '#ffffff'); viga(t.liso, [...p, z + 2.6], [...q, z + 2.6], 0.12, 0.12, '#ffffff') }
  grada130(t, [-2046.5, -1524.1], 282.6, 22.6, 20, 14.4)
  grada130(t, [-2156.7, -1499.6], 102.6, 19.4, 15, 11.2)
}

export const OBRAS: Obra[] = [
  { id: 'obelisco-cardenas', centro: [-1564.5, -69], haz: obelisco },
  { id: 'estacion-obelisco', centro: [-1612, -136], haz: estacionObelisco },
  { id: 'palacio-justicia', centro: [-1751.7, -332.2], haz: justicia },
  { id: 'justicia-edificio-b', centro: [-1820.5, -402], haz: justiciaB },
  { id: 'rectoria-umsnh', centro: [-1838, -1242], haz: rectoria },
  { id: 'ciac', centro: [-1662, -1262], haz: ciac },
  { id: 'auditorio-cu', centro: [-1594, -1426], haz: auditorio },
  { id: 'acceso-cu', centro: [-1069.6, -1298.4], haz: accesoCU },
  { id: 'antigua-rectoria', centro: [-1468, -1304], haz: antiguaRectoria },
  { id: 'fiscalia-general', centro: [-4407, -2315], haz: fiscalia },
  { id: 'secretaria-educacion', centro: [-4310, -1850], haz: educacion },
  { id: 'estacion-estadio', centro: [-3858, 1878], haz: estacionEstadio },
  { id: 'planta-monarca', centro: [-2838, -2955], haz: planta },
  { id: 'estadio-universitario', centro: [-2101.6, -1512], haz: estadioUniversitario },
]
