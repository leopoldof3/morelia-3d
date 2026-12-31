import * as THREE from 'three'
import { azar } from '../datos'
import type { Modelo } from '../modelo'
import { palma } from '../oriente'
import { lados, type Lienzo, type Punto } from '../palacios'
import type { Clase, Obra, Taller } from './taller'

type P3 = [x: number, norte: number, alto: number]
type Lado = [Punto, Punto]
const RAD = Math.PI / 180, PASTO = '#8a9f66', SETO = '#667f4b', TEJADO = '#b5654c', MADERA = '#8f5a35'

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
/** Barra recta entre dos puntos. */
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1]), l = p.distanceTo(q)
  const g = new THREE.BoxGeometry(ancho, peralte, l).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Piso, pasto o agua que sigue el terreno. */
function manto(t: Taller, contorno: Punto[], color: string, sube = 0.12, huecos: Punto[][] = [], k: Clase = 'liso') {
  const V = (r: Punto[]) => r.map(p => new THREE.Vector2(...p)), todos = [contorno, ...huecos].flat(), sale: P3[][] = []
  const parte = (a: Punto, b: Punto, c: Punto) => {
    const l = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ d: Math.hypot(p[0] - q[0], p[1] - q[1]), p, q, r })).sort((u, v) => v.d - u.d)[0]
    if (l.d < 11) return void sale.push([a, b, c].map(p => [...p, t.suelo(...p) + sube] as P3))
    const m: Punto = [(l.p[0] + l.q[0]) / 2, (l.p[1] + l.q[1]) / 2]
    parte(l.p, m, l.r); parte(m, l.q, l.r)
  }
  const cc = lados(contorno).map(l => l[0]), c0 = [cc, ...huecos].flat()
  todos.length = 0; todos.push(...c0)
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(cc), huecos.map(V))) parte(todos[a], todos[b], todos[c])
  caras(t[k], color, null, ...sale)
}
/** Punto a distancia r y acimut az (grados desde el norte, hacia el oriente). */
const polar = (c: Punto, r: number, az: number): Punto => [c[0] + Math.sin(az * RAD) * r, c[1] + Math.cos(az * RAD) * r]
const arco = (c: Punto, r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => polar(c, r, a0 + (a1 - a0) * i / n))
/** Tramos rectos de un muro curvo, vistos desde afuera y de izquierda a derecha. */
const tramos = (c: Punto, r: number, a0: number, a1: number, n: number): Lado[] => { const p = arco(c, r, a1, a0, n); return p.slice(1).map((q, i) => [p[i], q]) }
const lerp = (a: P3, b: P3, s: number): P3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]
const centroide = (r: Punto[]): Punto => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]

/** Trazos de cada letra sobre una cuadrícula de 4 por 6. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]], D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]],
  E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0], [0, 0, 4, 0]], M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]],
  N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 1, 0, 5], [0, 5, 1.2, 6], [1.2, 6, 2.8, 6], [2.8, 6, 4, 5], [4, 5, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 1.2, 0], [1.2, 0, 0, 1]],
  P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]], S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]],
  T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]],
}
LETRAS.Q = [...LETRAS.O, [2.6, 1.6, 4.2, -0.4]]
/** Letras sueltas de barras; `a` es el centro del renglón y `en` dónde cae cada letra. */
function rotulo(texto: string, h: number, pon: (g: THREE.BufferGeometry, a: number, y: number) => void) {
  const u = h / 6, paso = u * 5.6, L = paso * texto.length - u * 1.6
  ;[...texto].forEach((c, i) => LETRAS[c]?.forEach(([x0, y0, x1, y1]) => {
    const d = Math.hypot(x1 - x0, y1 - y0) * u
    pon(new THREE.BoxGeometry(d + u * 0.8, u * 0.8, 0.07).rotateZ(Math.atan2(y1 - y0, x1 - x0)), i * paso - L / 2 + (x0 + x1) / 2 * u, (y0 + y1) / 2 * u)
  }))
}
const letrero = (l: Lienzo, texto: string, a: number, y: number, h: number, f: number, color: string) => rotulo(texto, h, (g, x, s) => l.pon(g, color, a + x, y + s, f))

// ── Jardín ────────────────────────────────────────────────────────

/** Copa con bultos, para que no se lea como esfera; `cubo` la deja podada en bloque. */
function copa(r: number, h: number, semilla: number, cubo: boolean) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, e = cubo ? 0.62 : 0.95
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], f = (Math.abs(x) ** (2 / e) + Math.abs(y) ** (2 / e) + Math.abs(z) ** (2 / e)) ** (-e / 2) * (1 + 0.1 * Math.sin(x * 9 + y * 7 + semilla) * Math.cos(z * 8 - y * 5) + 0.05 * Math.sin(y * 17 + x * 13 + z * 11))
    p.setXYZ(i, x * f, y * f, z * f)
    const d = new THREE.Vector3(x + 0.4 * Math.cos(x * 9 + y * 6), y + 0.25 * Math.sin(y * 15 + x * 12), z - 0.4 * Math.sin(z * 9 - y * 5)).normalize()
    g.attributes.normal.setXYZ(i, d.x, d.y, d.z)
  }
  return g.scale(r, h, r)
}
/** Ficus con el tronco encalado. */
function ficus(t: Taller, x: number, n: number, h: number, r: number, cubo = false) {
  const b = t.suelo(x, n), m = t.liso, alto = h * (cubo ? 0.3 : 0.32), K = ['#7f9364', '#738758', '#8a9d6c'], z = -n
  m.prisma(cubo ? 0.17 : 0.3, 7, b - 0.4, b + 1.5, x, z, '#e9e5dc').prisma(cubo ? 0.15 : 0.27, 7, b + 1.4, b + h - alto, x, z, '#7a6248')
  if (cubo) return m.add(copa(r, alto, x, true), K[Math.abs(Math.round(x)) % 3], x, b + h - alto, z)
  m.add(copa(r * 0.8, alto, x, false), K[0], x, b + h - alto, z)
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + x, d = r * 0.5; m.add(copa(r * (0.45 + i % 2 * 0.08), alto * 0.66, i + n, false), K[i % 3], x + Math.cos(a) * d, b + h - alto * (1.35 - i % 3 * 0.3), z + Math.sin(a) * d) }
}
/** Seto recortado a lo largo de una línea. */
function seto(t: Taller, linea: Punto[], ancho: number, alto: number, color = SETO) {
  linea.slice(1).forEach((q, i) => { const p = linea[i], h = (c: Punto): P3 => [...c, t.suelo(...c) + alto / 2 - 0.15]; viga(t.liso, h(p), h(q), ancho, alto + 0.3, color) })
}
/** Mata de hojas en espada o arbusto bajo. */
const mata = (t: Taller, x: number, n: number, r: number, color: string) => t.liso.add(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.75, 1), color, x, t.suelo(x, n) + r * 0.45, -n)
function bandera(t: Taller, x: number, n: number, h: number, colores: string[], y = t.suelo(x, n), giro = 0.5, w = h * 0.1) {
  t.liso.prisma(0.07, 6, y - 0.5, y + h, x, -n, '#e6e6e2', 0.04)
  colores.forEach((c, i) => t.liso.caja(w, 0.05, y + h - 0.2 - h * 0.15, y + h - 0.2, x + Math.cos(giro) * w * (i + 0.5), -n - Math.sin(giro) * w * (i + 0.5), c, giro))
}
const PATRIA = ['#4d8168', '#f6f6f2', '#b5565c']

// ── Planetario ────────────────────────────────────────────────────

function planetario(t: Taller) {
  // Cuatro alas curvas entre cuatro accesos; todo el conjunto está girado 6 grados respecto del norte
  const C: Punto = [945.2, -1943.2], G = 6, b = t.suelo(...C) + 0.25, PLACA = ['#c9b7ac', '#c3b0a5', '#cdbdb2', '#c6b4a7'], MURO = '#cbbcb1', BLANCO = '#e9ebef', m = t.liso
  const alas = [24, 114, 204, 294].map(a => [a + G, a + 45 + G]), T = b + 5.3, ALTO = b + 5.9, R = 27, r = azar(1975)
  manto(t, arco(C, 40, 0, 360, 48).slice(1), '#a18a81', 0.1)
  /** Faldón de placas verticales de cantera en dos hiladas. */
  const faldon = (a0: number, a1: number, n: number, y0: number) => tramos(C, R, a0, a1, n).forEach(l => {
    const c = t.lienzo('liso', l), L = c.largo
    c.bloque(-0.02, L + 0.02, y0, ALTO, -0.35, 0, MURO)
    for (let k = 0; k < 3; k++) for (const [y, z] of [[y0, y0 + 1.05], [y0 + 1.08, ALTO]]) c.bloque(k * L / 3 + 0.015, (k + 1) * L / 3 - 0.015, y, z, 0, 0.05, PLACA[Math.floor(r() * 4)])
  })
  alas.forEach(([a0, a1], q) => {
    faldon(a0, a1, 10, b + 3.05)
    tramos(C, R, a0, a1, 10).forEach((l, i) => {
      const c = t.lienzo('liso', l), L = c.largo, ventana = i % 5 !== 0 && i !== 9
      c.bloque(-0.02, L + 0.02, b - 3, b + 0.55, -0.4, 0.12, '#b9aaa0')
      if (!ventana) return void c.bloque(-0.02, L + 0.02, b + 0.55, b + 3.05, -0.4, 0.02, MURO)
      t.lienzo('vidrio', l).bloque(0, L, b + 0.55, b + 3.05, -0.4, -0.28, '#3f5560')
      for (const s of [0, L]) c.bloque(s - 0.32, s + 0.32, b + 0.55, b + 3.05, -0.4, 0.05, MURO)
      for (const s of [0.36, L - 0.36]) c.bloque(s - 0.07, s + 0.07, b + 0.4, b + 3.05, -0.3, 0.38, '#d8cdc4')
    })
    // Costados del ala, a paño con el radio
    for (const [a, lado] of [[a0, 0], [a1, 1]] as const) {
      const p = polar(C, 20, a), e = polar(C, R, a), c = t.lienzo('liso', lado ? [p, e] : [e, p]), alOriente = q < 2 && lado !== q
      c.bloque(0, c.largo, b - 3, alOriente ? T - 0.05 : ALTO, -0.35, 0, MURO)
    }
    // Pasto y seto al pie, del ancho que marca el mapa
    manto(t, [...arco(C, 32, a0 + 1, a1 - 1, 12), ...arco(C, 27.3, a1 - 1, a0 + 1, 12)], PASTO, 0.2)
    seto(t, arco(C, 32, a0 + 1, a1 - 1, 12), 0.7, 0.7)
    for (let k = 0; k < 4; k++) mata(t, ...polar(C, 29.6, a0 + 7 + k * 10), 0.8 + (k + q) % 3 * 0.25, ['#a3a873', '#75895f', '#869a66'][(k + q) % 3])
  })
  // Acceso principal al oriente: el faldón pasa de largo sobre el vestíbulo abierto
  const E = 90 + G
  faldon(E - 21.05, E + 21.05, 10, b + 3)
  const boca = [...arco(C, R - 0.2, E - 21, E + 21, 10), ...arco(C, 20, E + 21, E - 21, 10)]
  t.losa('liso', boca, b + 3.02, '#7f746e').losa('liso', boca, b + 0.12, '#a59a92')
  for (let i = 0; i < 3; i++) t.losa('liso', [...arco(C, 23.4 - i * 0.45, E - 15, E + 15, 8), ...arco(C, 20, E + 15, E - 15, 8)], b + 0.27 + i * 0.15, '#9a8f87')
  for (const s of [-10, 10]) {
    const p = polar(C, 25.2, E + s), nudo: P3 = [...p, b + 1.25]
    m.prisma(0.55, 8, b - 1, b + 0.45, p[0], -p[1], '#8b837d')
    viga(m, [...p, b], nudo, 0.42, 0.42, '#5d5a5a')
    for (const d of [-3.2, 3.2]) viga(m, nudo, [...polar(C, 25.2, E + s + d), b + 3.1], 0.34, 0.34, '#5d5a5a')
  }
  for (const g of [0, 90, 180, 270]) {
    const a = g + G, este = g === 90, h = este ? 3.02 : 4
    tramos(C, 20.2, a - 21.4, a + 21.4, 8).forEach((l, i) => {
      const L = t.lienzo('vidrio', l).bloque(0, 9, b - 2, b + h, -0.3, 0, este ? '#4a4b4c' : '#6b7f87').largo
      t.lienzo('liso', l).bloque(-0.12, 0.12, b - 2, b + h, -0.2, 0.16, '#5b5552').bloque(0, L, b - 2, b + 0.3, -0.35, 0.06, '#a89c93')
      if (i === 7) t.lienzo('liso', l).bloque(L - 0.12, L + 0.12, b - 2, b + h, -0.2, 0.16, '#5b5552')
    })
    if (!este) tramos(C, 22.5, a - 21.4, a + 21.4, 8).forEach(l => t.lienzo('liso', l).bloque(-0.04, t.lienzo('liso', l).largo + 0.04, b + 4, ALTO - 0.2, -0.45, 0, '#e4dfd8'))
    if (!este) t.losa('liso', [...arco(C, 22.4, a - 21.4, a + 21.4, 8), ...arco(C, 20, a + 21.4, a - 21.4, 8)], b + 4.02, '#b7aea6')
  }
  // Azotea en anillo: sale sobre las alas y el acceso, y se mete en los otros tres lados
  const planta: Punto[] = [...arco(C, R - 0.3, 24 + G, 159 + G, 30), ...arco(C, 22.3, 159 + G, 204 + G, 10), ...arco(C, R - 0.3, 204 + G, 249 + G, 10), ...arco(C, 22.3, 249 + G, 294 + G, 10), ...arco(C, R - 0.3, 294 + G, 339 + G, 10), ...arco(C, 22.3, 339 + G, 384 + G, 10)]
  t.losa('liso', planta, T, '#cfc8bf', [arco(C, 12, 0, 360, 32).slice(1)])
  for (const [az, d, w, h] of [[20, 16, 2.2, 1.3], [66, 17.5, 2.6, 1.2], [70, 21, 1.3, 1], [118, 17, 2.4, 1.3], [170, 17, 1.8, 1.1], [214, 19, 2.2, 1.2], [262, 17, 2, 1.3], [320, 18, 2.4, 1.2]]) { const [x, n] = polar(C, d, az); m.caja(w, w * 0.8, T, T + h, x, -n, '#dfdeda', -az * RAD).caja(w * 0.7, 0.06, T + 0.25, T + h - 0.25, x + Math.sin(az * RAD) * w * 0.42, -n - Math.cos(az * RAD) * w * 0.42, '#8e9294', -az * RAD) }
  // Tambor blanco, recortado por el borde de las hojas
  const N = 8, PICO = 13.8, PUNTA = 13.1, yP = b + 12.6, yA = b + 16.7, yB = T + 0.25
  const pico = (i: number): P3 => [...polar(C, PICO, i * 45 + G), yP], punta = (i: number): P3 => [...polar(C, PUNTA, i * 45 + 22.5 + G), yB], apice: P3 = [...C, yA]
  for (let i = 0; i < N; i++) for (const s of [0, 1]) {
    const a = pico(i + s), v = punta(i), q = 5, sobre = (k: number): [Punto, number] => { const e = lerp(a, v, k / q), az = Math.atan2(e[0] - C[0], e[1] - C[1]) / RAD; return [polar(C, 12.25, az), Math.max(T + 0.4, e[2] + 0.35)] }
    for (let k = 0; k < q; k++) { const [p0, h0] = sobre(k), [p1, h1] = sobre(k + 1); caras(m, '#eceef1', [...C, T], [[...p0, T - 0.3], [...p1, T - 0.3], [...p1, h1], [...p0, h0]]) }
  }
  // Ocho hojas alabeadas que cuelgan entre pico y pico
  for (let i = 0; i < N; i++) {
    const A = pico(i), B = pico(i + 1), V = punta(i), n = 8, P = (u: number, v: number) => lerp(lerp(apice, A, u), lerp(B, V, u), v), hoja: P3[][] = []
    for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) hoja.push([P(u / n, v / n), P((u + 1) / n, v / n), P((u + 1) / n, (v + 1) / n), P(u / n, (v + 1) / n)])
    caras(m, BLANCO, [...C, T], ...hoja)
    const sube = (p: P3, h: number): P3 => [p[0], p[1], p[2] + h]
    viga(m, sube(apice, 0.12), sube(lerp(apice, A, 1.02), 0.12), 0.75, 0.5, '#f4f5f7')
    for (const q of [A, B]) viga(m, q, V, 0.5, 0.42, '#f4f5f7')
  }
  m.prisma(0.7, 8, yA - 0.3, yA + 0.35, C[0], -C[1], '#f4f5f7').prisma(0.05, 5, yA, yA + 2, C[0] + 0.4, -C[1], '#9b9b9b')
  // Domo motorizado del telescopio, del lado norte
  const [dx, dn] = polar(C, 21.5, 38)
  m.caja(9, 5.4, T, T + 1.1, dx, -dn, '#eceae6', -38 * RAD).prisma(1.95, 18, T + 1, T + 1.7, dx, -dn, '#e3e5e6').add(new THREE.SphereGeometry(1.95, 18, 12), '#f6f7f8', dx, T + 2.2, -dn)
  for (const s of [-0.45, 0.45]) m.add(new THREE.TorusGeometry(1.97, 0.05, 4, 20, Math.PI), '#cfd4d6', dx + s * 0.6, T + 2.2, -dn + s * 0.6, 0.8)
  // Cuerpo bajo del acceso norte, sobre su huella
  const N0: Punto[] = [[936.3, -1912.8], [951, -1911.6], [954.6, -1916.5], [951.5, -1920.8], [938.2, -1920.6]]
  lados(N0).forEach(l => {
    const c = t.lienzo('liso', l), L = c.largo
    c.bloque(0, L, b - 3, b + 0.5, -0.3, 0.05, '#b9aaa0').bloque(-0.1, L + 0.1, b + 3.1, b + 4, -0.4, 0.35, '#d9cec5')
    t.lienzo('vidrio', l).bloque(0, L, b + 0.5, b + 3.1, -0.3, -0.1, '#6b7f87')
    for (const a of [0.2, L / 2, L - 0.2]) c.bloque(a - 0.18, a + 0.18, b + 0.5, b + 3.1, -0.3, 0.05, '#cbbcb1')
  })
  t.losa('liso', N0, b + 3.8, '#cfc8bf')
}

// ── Teatro Morelos ────────────────────────────────────────────────

function teatro(t: Taller) {
  const b = t.suelo(970, -2203) + 0.1, m = t.liso, OCRE = '#b27d49', CLARO = '#cfad92', SOMBRA = '#a4652f', LAMINA = '#a7adb0', c: Punto = [968, -2203]
  const P = (x: number, n: number, h: number): P3 => [x, n, b + h]
  // Bordes de arriba, tomados de la huella y del relieve satelital
  const G = P(948, -2176.5, 20.5), H = P(933.7, -2188.9, 20.8), A = P(931.4, -2209.9, 20), B = P(940, -2224.6, 17.6), S1 = P(953.6, -2222.5, 18.4), S2 = P(955.4, -2205, 21), S3 = P(956.8, -2177, 20.4)
  const E = P(1006.5, -2194.5, 9), F = P(986.7, -2178.3, 14.6), D = P(1004.3, -2220.5, 9), Q = P(982.9, -2230.6, 13.6), M1 = P(957, -2190, 18.8), M2 = P(978.6, -2177.9, 16.2), M3 = P(974.6, -2229.9, 16), M4 = P(954.6, -2211.5, 19), R = P(984.5, -2203.5, 18.2)
  /** Muro que se abre al subir: el pie se mete `mete` metros hacia el centro. */
  const pie = (p: P3, mete = 1.7): P3 => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); return [p[0] + (c[0] - p[0]) * mete / d, p[1] + (c[1] - p[1]) * mete / d, b - 3] }
  const muro = (p: P3, q: P3, color = OCRE) => { caras(m, color, [...c, b + 5], [p, q, pie(q), pie(p)]); viga(m, p, q, 0.5, 0.34, '#d8ab7c') }
  // Caja del escenario y sala
  const caja = [G, H, A, B, S1, S2, S3]
  caja.forEach((p, i) => muro(p, caja[(i + 1) % 7], i > 3 && i < 6 ? '#ba7436' : OCRE))
  caras(m, CLARO, null, [S2, S3, G, H], [S2, H, A], [S2, A, B, S1])
  muro(M1, M2, SOMBRA); muro(M2, F); muro(Q, M3); muro(M3, M4, SOMBRA)
  caras(m, LAMINA, null, [R, M3, M4], [R, M4, M1], [R, M1, M2])
  caras(m, CLARO, null, [M2, F, R], [F, E, R], [E, D, R], [D, Q, R], [Q, M3, R])
  viga(m, M2, R, 0.7, 0.3, '#d8b48a'); viga(m, R, M3, 0.7, 0.3, '#d8b48a')
  // Los muros nororiente y sureste se cortan en diagonal y dejan volar la punta del techo
  const PISO = 1.45, DINTEL = 4.9
  const corte = (alta: P3, baja: P3, s: number) => {
    const L = Math.hypot(alta[0] - baja[0], alta[1] - baja[1]), u = [(alta[0] - baja[0]) / L, (alta[1] - baja[1]) / L], k = u[0] * (c[1] - baja[1]) - u[1] * (c[0] - baja[0]) > 0 ? 1 : -1, v = [-u[1] * k, u[0] * k]
    const mete = 1.5, hb = baja[2] - b, ha = alta[2] - b, be = -mete / ha, g = -hb * be, al = -(ha * be + g) / L
    const en = (l: number, h: number): P3 => { const o = al * l + be * h + g; return [baja[0] + u[0] * l + v[0] * o, baja[1] + u[1] * l + v[1] * o, b + h] }
    const codo = en(s, DINTEL)
    caras(m, OCRE, [...c, b + 5], [codo, baja, alta, en(L, -3)], [codo, en(L, -3), en(s, -3)])
    viga(m, baja, alta, 0.5, 0.36, '#d8ab7c')
    return codo
  }
  const E1 = corte(F, E, 14.6), D1 = corte(Q, D, 13.4)
  caras(m, '#b9733a', [990, -2204, b + 30], [E, D, D1, E1])
  viga(m, E, D, 0.45, 0.4, '#d8ab7c')
  // Vestíbulo de vidrio bajo el voladizo, con faldón de madera
  const frente: Lado = [[D1[0], D1[1]], [E1[0], E1[1]]], f = t.lienzo('liso', frente), v = t.lienzo('vidrio', frente), L = f.largo
  f.bloque(0.05, L - 0.05, b + DINTEL - 0.75, b + DINTEL + 0.12, -0.5, 0.1, MADERA).bloque(0.05, L - 0.05, b + DINTEL - 0.82, b + DINTEL - 0.72, -0.5, 0.14, '#d3a26d')
  v.bloque(0, L, b + PISO, b + DINTEL - 0.75, -1.35, -1.2, '#6e6154')
  f.bloque(0, L, b - 3, b + PISO, -2, 0, '#5f4a42').bloque(0.2, L - 0.2, b + PISO, b + 3.6, -4.2, -4, '#a3683c')
  for (let i = 0; i <= 14; i++) f.bloque(i * L / 14 - 0.05, i * L / 14 + 0.05, b + PISO, b + DINTEL - 0.75, -1.22, -1.1, '#3b2f2a')
  for (const a of [0.24, 0.5, 0.76]) f.bloque(L * a - 0.8, L * a + 0.8, b + PISO, b + DINTEL - 0.75, -1.5, -0.45, '#4a342e')
  letrero(f, 'TEATRO MORELOS', L * 0.36, b + DINTEL - 0.7, 0.72, 0.26, '#e4f1f3')
  // Plataforma y escalinata de tabique oscuro
  const y0 = t.suelo(1003, -2207), n = 10, alto = (b + PISO - y0) / n, a0 = 5, a1 = L - 7
  f.bloque(1, L - 1, y0 - 2, b + PISO, 0, 4.6, '#6d5148')
  for (let i = 1; i < n; i++) f.bloque(a0, a1, y0 - 2, b + PISO - i * alto, 4.6, 4.6 + i * 0.36, i % 2 ? '#6a4d44' : '#775a4f')
  for (const [p, q] of [[1, a0], [a1, L - 1]]) f.bloque(p, q, y0 - 2, y0 + 0.75, 4.6, 8.6, '#d3a024').bloque(p, q, y0 + 0.75, y0 + 0.9, 4.55, 8.7, '#cfc5b6').bloque(p + 0.3, q - 0.3, y0 + 0.75, y0 + 1.25, 5, 8.2, SETO)
  for (const a of [a0 + (a1 - a0) / 3, a0 + (a1 - a0) * 2 / 3]) for (const d of [0, 3.6]) { const h = d ? y0 : b + PISO; f.bloque(a - 0.04, a + 0.04, h, h + 0.95, 4.6 + d - 0.04, 4.6 + d + 0.04, '#c9ccca') }
  // Azoteas bajas en los dos recodos entre la sala y el escenario
  for (const [r, h] of [[[[957, -2177], [976, -2177.8], [972, -2184], [957.4, -2191]], 3.4], [[[942, -2226.4], [972, -2229.2], [968, -2221], [955.5, -2212], [954.2, -2222], [941.4, -2224.6]], 6]] as [Punto[], number][]) {
    lados(r).forEach(l => { const k = t.lienzo('liso', l); k.bloque(0, k.largo, b - 3, b + h + 0.5, -0.3, 0, '#c07a3a') })
    t.losa('liso', r, b + h, '#dcd6cc')
  }
  for (const [x, n0] of [[938, -2199], [942, -2203], [938, -2206], [943, -2196]]) m.caja(2.4, 1.8, b + 20.5, b + 22, x, -n0, '#c9ccca', 0.1)
  // Plaza Magna: adoquín rojizo con cuatro cuadros de pasto, muretes amarillos y laureles
  manto(t, [[994, -2227], [996, -2184], [1002, -2177], [1016, -2174.5], [1056.5, -2179.5], [1055.5, -2199], [1051.8, -2236.5], [1046.4, -2246.4], [1036.8, -2238.6], [1006, -2239]], '#a9806f', 0.12)
  for (const [x, n0] of [[1022, -2193], [1042, -2195.2], [1020.2, -2214], [1040, -2216]]) {
    const w = 7.2, d = 8, q: Punto[] = [[x - w, n0 - d], [x + w, n0 - d + 1], [x + w, n0 + d + 1], [x - w, n0 + d]]
    manto(t, q, PASTO, 0.42)
    lados(q).forEach(l => { const k = t.lienzo('liso', l), y = Math.min(t.suelo(...l[0]), t.suelo(...l[1])); k.bloque(-0.15, k.largo + 0.15, y - 0.6, y + 0.62, -0.35, 0, '#cf9d2a').bloque(-0.2, k.largo + 0.2, y + 0.62, y + 0.74, -0.42, 0.06, '#c9c2b6') })
    ficus(t, x, n0 + 0.5, 8.4, 4.6)
    for (const [i, j] of [[-1, -1], [1, 1]]) mata(t, x + i * 5, n0 + j * 5.6, 0.9, '#a3a873')
  }
  // Hilera de ficus al pie del muro nororiente
  for (let i = 0; i < 5; i++) ficus(t, 1009 - i * 4.3, -2186.4 + i * 3.4, 4.6, 1.9, true)
  for (const [x, n0] of [[1012, -2183], [1012, -2205], [1010.5, -2226], [1031, -2204.6]]) { const y = t.suelo(x, n0); m.prisma(0.09, 6, y - 0.4, y + 5.2, x, -n0, '#4c4a48').add(new THREE.CylinderGeometry(0.42, 0.16, 0.5, 8), '#e8dfc8', x, y + 5.4, -n0) }
}

// ── Centro de exposiciones ────────────────────────────────────────

function expocentro(t: Taller) {
  const b = -8.9, m = t.muro, T = b + 17, OPALO = '#e3e8e6', BLANCO = '#f2f4f3', PIEDRA = '#5a5a5d'
  const NO: Punto = [962, -2245.1], NE: Punto = [1036.1, -2246.7]
  const nave: Punto[] = [[930, -2254.1], [929.8, -2305.2], [1022.2, -2306.8], [1034.8, -2307], NE, NO, [961.8, -2254.8]], patio: Punto[] = [[997, -2291], [1020, -2291], [1020, -2270], [997, -2270]]
  const volumen = (r: Punto[], y: number, color: string, sin: number[] = []) => lados(r).forEach((l, i) => { if (sin.includes(i)) return; const c = t.lienzo('muro', l); c.bloque(0, c.largo, b - 3, y + 0.7, -0.4, 0, color).bloque(-0.05, c.largo + 0.05, y + 0.7, y + 0.86, -0.5, 0.08, BLANCO) })
  const iN = lados(nave).findIndex(([p, q]) => p === NE && q === NO)
  volumen(nave, T, OPALO, [iN])
  t.losa('muro', nave, T, '#bfc4c2', [patio]).losa('muro', patio, b + 12.5, '#a9aeac')
  for (const l of lados(patio, true)) { const c = t.lienzo('muro', l); c.bloque(0, c.largo, b + 12, T + 0.6, -0.3, 0, '#dfe3e1') }
  // Cuerpo poniente más alto, ala sur y anexo bajo del norte
  const pon: Punto[] = [[917.5, -2253.9], [916.4, -2304.9], [929.8, -2305.2], [930, -2254.1]], sur: Punto[] = [[934.9, -2305.3], [934.8, -2314.3], [1022, -2316], [1022.2, -2306.8]], bajo: Punto[] = [[932.7, -2239], [932.4, -2254], [961.7, -2254.7], [962, -2239.4]]
  volumen(pon, b + 20.4, '#d7dcda'); t.losa('muro', pon, b + 20.4, '#bfc4c2')
  volumen(sur, b + 15.4, '#d9dedc'); t.losa('muro', sur, b + 15.4, '#b4b9b7')
  volumen(bajo, b + 4.8, '#e6e9e7'); t.losa('muro', bajo, b + 4.8, '#c4c8c6')
  lados(bajo).forEach(l => { const v = t.lienzo('vidrio', l), L = v.largo; for (let a = 1.5; a < L - 3; a += 4.2) v.bloque(a, a + 3, b + 0.4, b + 3.3, 0, 0.06, '#7e9297') })
  for (let i = 0; i < 9; i++) m.caja(3.4, 2.4, T, T + 1.7, 940 + i * 6.2, 2266 + (i % 3) * 13, '#d5d8d6', 0.02).caja(2, 0.1, T + 0.4, T + 1.3, 940 + i * 6.2, 2264.75 + (i % 3) * 13, '#8f9593')
  for (let i = 0; i < 6; i++) m.caja(1.6, 34, T, T + 0.5, 942 + i * 9, 2285, '#cdd6d8', 0.02)
  // Cortina de vidrio del norte: franjas claras y, detrás, columnas y rampa blancas
  const norte: Lado = [NE, NO], v = t.lienzo('vidrio', norte), c = t.lienzo('muro', norte), L = v.largo, y0 = b - 0.4
  const franjas: [number, number, string][] = [[-3, 1.6, '#d3dcd9'], [1.6, 5.4, '#a5b8b4'], [5.4, 8.8, '#d0dcd9'], [8.8, 12.8, '#b7c8c5'], [12.8, 17.1, '#e2ebe8']]
  for (const [d, h, k] of franjas) v.bloque(0, L, b + d, b + h, -0.5, 0, k)
  c.bloque(0, L, b - 3, y0 + 0.15, -0.5, 0.12, '#6b6d6d')
  for (let i = 0; i <= 8; i++) c.bloque(Math.max(0, i * L / 8 - 0.45), Math.min(L, i * L / 8 + 0.45), y0, T, 0, 0.05, BLANCO)
  for (const h of [4.6, 8.8, 12.9]) c.bloque(0, L, b + h - 0.05, b + h + 0.05, 0, 0.07, '#dfe8e6')
  for (let a = 1.55; a < L; a += 3.1) { v.bloque(a - 0.05, a + 0.05, y0, T, 0, 0.32, '#d7e6e2'); for (const h of [4.6, 8.8, 12.9]) c.bloque(a - 0.09, a + 0.09, b + h - 0.09, b + h + 0.09, 0.3, 0.42, '#eef0ef') }
  for (const [p, q, h0, h1] of [[8, 38, 2.4, 6], [38, 66, 6, 9.6]]) { const n = Math.atan2(h1 - h0, q - p); c.pon(new THREE.BoxGeometry(Math.hypot(q - p, h1 - h0), 1.1, 0.04).rotateZ(n), '#e9eeec', (p + q) / 2, b + (h0 + h1) / 2, 0.03) }
  for (const [a, w] of [[6, 5], [44, 6]]) v.bloque(a - w / 2, a + w / 2, y0, b + 2.7, 0, 0.09, '#3f4d50')
  // Visera de lamas
  for (let a = 0; a <= L + 0.1; a += L / 24) c.bloque(a - 0.05, a + 0.05, T - 0.15, T + 0.1, -0.2, 2.6, BLANCO)
  for (let i = 0; i < 6; i++) v.pon(new THREE.BoxGeometry(L + 0.4, 0.06, 0.38).rotateX(0.5), '#d6e8e4', L / 2, T + 0.12, 0.25 + i * 0.45)
  // Esquina nororiente: marco blanco con un tramo de vidrio antes del muro opalino
  const oriente: Lado = [[1034.8, -2307], NE], w = t.lienzo('vidrio', oriente), o = t.lienzo('muro', oriente), W = o.largo
  for (const [d, h, k] of franjas) w.bloque(W - 8.6, W - 1.2, b + Math.max(d, 0), b + Math.min(h, 16), 0, 0.06, k)
  w.bloque(W - 7.6, W - 1.6, b - 0.6, b + 4.3, 0.06, 0.12, '#33403f')
  o.bloque(W - 1.2, W + 0.1, b - 3, T + 0.86, -0.2, 0.14, BLANCO).bloque(W - 9, W - 8.6, b - 3, T + 0.86, 0, 0.2, '#cfe0dc').bloque(W - 8.6, W, b + 15.6, b + 16.6, 0, 0.12, BLANCO)
  for (const h of [2.6, 6.2, 9.8, 13.4]) o.bloque(0, W - 9, b + h, b + h + 0.05, 0, 0.03, '#b9c4c1')
  // Cubo de acceso: losa blanca sobre postes, cristal suelto y el nombre
  const K: Punto[] = [[1008, -2238.2], [1021, -2238.5], [1020.7, -2226], [1007.7, -2225.7]], s = t.suelo(1014, -2232) + 0.15, V = 6.4
  t.losa('muro', K, s + V, BLANCO).losa('muro', K, s + V - 0.35, '#e3e6e5').losa('muro', K, s + 0.18, '#8f8f8e')
  lados(K).forEach(l => { const k = t.lienzo('muro', l); k.bloque(-0.2, k.largo + 0.2, s + V - 0.35, s + V + 0.15, -0.4, 0.2, BLANCO) })
  for (const [x, n] of K) m.prisma(0.28, 12, s - 1, s + V - 0.3, x + (x < 1014 ? 0.6 : -0.6), -(n + (n < -2232 ? 0.6 : -0.6)), BLANCO)
  const nK: Lado = [[1020.2, -2226.4], [1010.4, -2226.2]], k = t.lienzo('muro', nK), kv = t.lienzo('vidrio', nK)
  k.bloque(0, k.largo, s, s + 5.2, -5.4, -0.6, '#eceeec')
  kv.bloque(0, k.largo, s + 0.05, s + 5.6, -0.1, 0, '#cfdcd9')
  letrero(k, 'CECONEXPO', k.largo / 2, s + 1.5, 1.15, 0.06, '#5b6062')
  for (const l of [[[1008.3, -2226.4], [1008.5, -2237.8]], [[1020.8, -2237.8], [1020.5, -2226.4]]] as Lado[]) { const q = t.lienzo('vidrio', l); for (const a of [0, q.largo - 3.6]) q.bloque(a, a + 3.6, s, s + 5.6, -0.05, 0.03, '#b7c9c6') }
  manto(t, [[962, -2244.8], [1036.6, -2246.6], [1036.6, -2253], [1046, -2253], [1046.4, -2246.4], [1036.8, -2238.6], [1006, -2238.6], [1006, -2224.4], [990, -2224.4], [988, -2233], [962, -2239]], '#8b8987', 0.21)
  manto(t, [[1005.8, -2239], [1024, -2239], [1024, -2224], [1005.8, -2224]], '#8b8987', 0.28)
  // Escalinata de piedra oscura que sube al sur, entre el edificio y el muro de tabique
  const sube: [number, number, number][] = [[-2252, 6, 0], [-2268, 5, 6], [-2284, 4, 11]], g0 = t.suelo(1041, -2250) + 0.05, fin = t.suelo(1040, -2300) + 0.15, p = (fin - g0) / 15
  for (const [n, cuantos, van] of sube) for (let i = 0; i < cuantos; i++) {
    const cara = -n + i * 0.4, tope = i < cuantos - 1 ? cara + 0.4 : n === -2284 ? 2304 : n === -2252 ? 2268 : 2284
    m.caja(9.2, tope - cara, g0 - 1.5, g0 + (van + i + 1) * p, 1040.7 - (cara - 2250) * 0.02, (cara + tope) / 2, i % 2 ? '#57575a' : '#4d4d50')
  }
  const barda = t.lienzo('cantera', [[1045.2, -2303], [1046.4, -2251]]), h = t.suelo(1046, -2276) + 5.4
  barda.bloque(0, barda.largo, b - 4, h, -0.9, 0, PIEDRA)
  t.lienzo('cantera', [[1044.3, -2303], [1045.5, -2251]]).bloque(0, barda.largo, h, h + 0.12, -0.05, 0.95, '#57575a')
  for (let i = 0; i < 5; i++) for (const x of [1037.2, 1044]) { const y = g0 + Math.min(15, i * 4) * p; m.prisma(0.11, 6, y, y + 1, x - i * 0.15, 2251 + i * 9, '#d8dad9') }
  bandera(t, 1046, -2256, 15, PATRIA, h - 1, 0.35)
}

// ── Hotel y escultura ─────────────────────────────────────────────

function hotel(t: Taller) {
  const b = -12.1, m = t.muro, GRIS = '#d2cdca', SOMBRA = '#bdb7b3', ROJO = '#a9574f', P1 = b + 6.1, PISO = 2.9, T = P1 + PISO * 6
  const V: Punto[] = [[888.4, -2035], [886.7, -2059.3], [932.8, -2090], [983.7, -2067.3], [985.5, -2044.9], [936.5, -2066.8], [927.7, -2063.3]]
  lados(V).forEach(l => {
    const c = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = c.largo, cuartos = L > 40, frente = cuartos && l[0][1] + l[1][1] < l[0][0] * 0 - 4135
    c.bloque(0, L, T - 0.35, T + 0.95, -1.4, 0.2, GRIS)
    if (!cuartos) {
      c.bloque(0, L, b - 3, T, -0.5, 0, GRIS)
      for (let i = 0; i < 6; i++) c.bloque(0, L, P1 + i * PISO - 0.2, P1 + i * PISO + 0.12, 0, 0.12, SOMBRA)
      return
    }
    const n = 7, w = L / n
    // Cartón de huevo: losas, antepechos y aletas por delante de la ventana corrida
    for (let i = 0; i < 6; i++) {
      const y = P1 + i * PISO
      v.bloque(0.3, L - 0.3, y + 1.15, y + PISO - 0.3, -1.5, -1.3, i % 2 ? '#d3dfe3' : '#dde6e9')
      c.bloque(0, L, y - 0.3, y + 0.14, -1.5, 0.12, GRIS).bloque(0, L, y + 0.14, y + 1.15, -1.5, -0.95, SOMBRA)
      c.pon(new THREE.BoxGeometry(L, 0.1, 1.05).rotateX(0.62), GRIS, L / 2, y + 0.62, -0.5)
      for (let j = 0; j < n; j++) v.bloque(j * w + w * 0.5 - 0.09, j * w + w * 0.5 + 0.09, y + 1.15, y + PISO - 0.3, -1.3, -1.22, '#e9ecec')
    }
    for (let j = 0; j <= n; j++) { const a = Math.min(L - 0.24, Math.max(0.24, j * w)); c.bloque(a - 0.24, a + 0.24, P1 - 0.3, T, -1.5, 0.22, GRIS) }
    // Planta baja de vidrio bajo un faldón ancho
    const vuela = frente ? 2.8 : 0.3
    v.bloque(0, L, b - 2, b + 3.6, -1.2, -1, '#4d5a5f')
    c.bloque(0, L, b - 3, b + 0.25, -1.3, 0, '#a39d99').bloque(0, L, b + 3.5, P1 - 0.75, -1.5, vuela, GRIS).bloque(0, L, P1 - 0.75, P1 - 0.3, -1.5, -0.7, '#7d7774')
    if (frente) c.bloque(0, L, P1 - 0.78, P1 - 0.7, -0.7, vuela - 0.2, GRIS)
    for (let j = 0; j <= n; j++) { const a = Math.min(L - 0.4, Math.max(0.4, j * w)); c.bloque(a - 0.4, a + 0.4, b - 2, b + 3.5, -1.2, vuela - 0.6, GRIS) }
  })
  t.losa('muro', V, T + 0.2, '#c3beba').losa('muro', V, b + 3.6, GRIS)
  m.caja(10, 9, T, T + 3.6, 932, 2071, GRIS, 0.2).caja(10.4, 9.4, T + 3.6, T + 3.9, 932, 2071, SOMBRA, 0.2).prisma(0.12, 6, T + 3, T + 9, 934, 2071, '#8c8c8c')
  for (const [x, z] of [[900, 2055], [912, 2063], [952, 2068], [968, 2061]]) m.caja(3, 2.2, T, T + 1.5, x, z, '#dcdad7', 0.4)
  // Vestíbulo y salones: cuerpo bajo de faldón ancho y azotea roja
  const lobby: Punto[] = [[896.2, -2107.6], [906.3, -2115.7], [920.3, -2116.3], [930.7, -2112.1], [936.1, -2118.2], [944.2, -2115.1], [947.4, -2086.2], [932.8, -2092.9], [891.5, -2065.4], [891.1, -2092.2]]
  lados(lobby).forEach(l => {
    const c = t.lienzo('muro', l), L = c.largo, yy = (l[0][1] + l[1][1]) / 2, pegado = yy > -2091 && Math.min(l[0][0], l[1][0]) > 891.2
    if (pegado) return
    t.lienzo('vidrio', l).bloque(0, L, b - 2, b + 3.4, -1.6, -1.4, '#4d5a5f')
    c.bloque(-0.3, L + 0.3, b + 3.3, b + 6, -0.7, 0.3, GRIS).bloque(0, L, b - 3, b + 0.3, -1.8, -0.2, '#a39d99')
    const n = Math.max(1, Math.round(L / 6))
    for (let j = 0; j <= n; j++) { const a = Math.min(L - 0.3, Math.max(0.3, j * L / n)); c.bloque(a - 0.3, a + 0.3, b - 2, b + 3.3, -1.5, -0.1, GRIS) }
  })
  t.losa('muro', lobby, b + 5.6, ROJO).losa('muro', lobby, b + 3.35, '#c9c4c0')
  for (let i = 0; i < 7; i++) viga(m, [903 + i * 4.6, -2098 - i % 2 * 5, b + 5.9], [907 + i * 4.6, -2096 - i % 2 * 5, b + 5.9], 0.7, 0.6, '#d5d6d4')
  for (const [x, z] of [[905, 2106], [912, 2110], [926, 2106], [938, 2110], [899, 2096]]) m.caja(2.6, 2, b + 5.6, b + 7, x, z, '#d9d9d6', 0.3)
  const salon: Punto[] = [[891, -2092.3], [876.2, -2100.6], [874.8, -2117.9], [896.1, -2107.7]]
  lados(salon).forEach(l => { const c = t.lienzo('muro', l); c.bloque(0, c.largo, b - 3, b + 10.6, -0.4, 0, GRIS).bloque(-0.1, c.largo + 0.1, b + 9.4, b + 10.7, 0, 0.25, GRIS) })
  t.losa('muro', salon, b + 10.1, ROJO)

  // Glorieta con la escultura de anillos, setos y astas
  const O: Punto = [965, -2107], s = t.suelo(...O)
  seto(t, arco(O, 7.6, 0, 360, 24), 1, 0.85, '#748a55')
  seto(t, arco(O, 4.6, 120, 330, 10), 0.7, 0.7, '#7d9160')
  tramos(O, 8.7, 0, 360, 32).forEach(l => { const c = t.lienzo('liso', l); c.bloque(0, c.largo, s - 0.5, s + 0.2, -0.2, 0, '#e2ad2e') })
  manto(t, arco(O, 8.5, 0, 360, 24).slice(1), PASTO, 0.14)
  escultura(t, 963.4, -2107.6, s)
  ;[PATRIA, ['#f2f2ee', '#f2f2ee', '#f2f2ee'], ['#f2f2ee', '#dfe3e6', '#f2f2ee']].forEach((k, i) => bandera(t, 968.6 + i * 1.3, -2111.2 + i * 0.5, 7.4, k, s, 0.3, 0.38))
  for (const [dx, dn, h] of [[2.4, 2.2, 2.6], [3.6, 0.6, 2.2], [1.6, 3.6, 2]]) palma(t.liso, O[0] + dx, s, -(O[1] + dn), h)
  for (const [dx, dn] of [[-4, 3], [-1, 5], [4.5, -3], [0, -5.2], [-5, -1]]) mata(t, O[0] + dx, O[1] + dn, 0.75, '#83986a')
  manto(t, [[948.6, -2084.6], [983, -2069], [984.6, -2101], [979, -2101], [976, -2098], [968, -2095.4], [959.4, -2096.4], [953.6, -2101.5], [951, -2112], [949.5, -2121], [944.8, -2119.4], [944.6, -2115]], '#7a706c', 0.11)
  for (let i = 0; i < 8; i++) { const a = [954 + i * 3.4, -2087.4 + i * 1.5]; m.caja(0.16, 4.4, b + 0.15, b + 0.19, a[0], -a[1], '#ece9e4', 0.9) }

  // Jardín del norte: alberca, chapoteadero, sombrillas y las dos canchas de tenis
  const elipse = (x: number, n: number, rx: number, ry: number, giro: number): Punto[] => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, u = Math.cos(a) * rx, w = Math.sin(a) * ry, c = Math.cos(giro), e = Math.sin(giro); return [x + u * c - w * e, n + u * e + w * c] })
  manto(t, elipse(918, -2034, 12.5, 9.5, 0.25), '#c59a7c', 0.16); manto(t, elipse(903.6, -2037.6, 7, 5.4, 0.2), '#c59a7c', 0.15)
  manto(t, elipse(918, -2034, 9.3, 6.3, 0.25), '#e6ddcf', 0.22); manto(t, elipse(903.6, -2037.6, 4.6, 3, 0.2), '#e6ddcf', 0.22)
  manto(t, elipse(918, -2034, 8.9, 5.9, 0.25), '#3f74b8', 0.27); manto(t, elipse(903.6, -2037.6, 4.2, 2.6, 0.2), '#5088c4', 0.27)
  for (const [x, n] of [[928.8, -2028], [929.6, -2034], [923, -2025], [916, -2025], [909, -2030], [921, -2042.6], [912, -2042]]) { const y = t.suelo(x, n); t.liso.prisma(0.05, 5, y, y + 2.4, x, -n, '#e6e6e2').add(new THREE.ConeGeometry(1.7, 0.6, 8), '#4a7db8', x, y + 2.5, -n); t.liso.caja(0.7, 1.9, y + 0.1, y + 0.5, x + 1.5, -n, '#f1f1ee', 0.4) }
  for (const r of [[[973.7, -2004.1], [986, -2004.8], [984.7, -2028.7], [972.4, -2028]], [[959, -2003.4], [971, -2004.1], [969.7, -2028.1], [957.6, -2027.5]]] as Punto[][]) {
    const c = centroide(r), y = t.suelo(...c) + 0.24, q = (f: number, g = f): Punto[] => r.map(p => [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * g])
    manto(t, r, '#a8685a', 0.16); manto(t, q(0.72, 0.84), '#7fa08d', 0.21)
    lados(q(0.7, 0.82)).forEach(l => { const k = t.lienzo('liso', l); k.bloque(0, k.largo, y - 0.03, y + 0.02, -0.08, 0, '#f3f3ee') })
    t.liso.caja(9.6, 0.08, y, y + 1, c[0], -c[1], '#e4e6e2', -0.055).caja(6, 0.09, y - 0.03, y + 0.02, c[0], -c[1] - 5.4, '#f3f3ee', -0.055).caja(6, 0.09, y - 0.03, y + 0.02, c[0], -c[1] + 5.4, '#f3f3ee', -0.055)
  }
}
/** Poste que se adelgaza, gancho, anillo grande y anillo chico inclinado, todo de lámina roja. Mira al sur-sureste. */
function escultura(t: Taller, x: number, n: number, s: number) {
  const ROJO = '#99594c', V = (p: number[][]) => p.map(q => new THREE.Vector2(q[0], q[1])), giro = Math.PI - 164 * RAD
  const placa = (forma: THREE.Shape, hondo: number, color = ROJO) => t.liso.add(new THREE.ExtrudeGeometry(forma, { depth: hondo, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -hondo / 2), color, x, s, -n, giro)
  const anillo = (cx: number, cy: number, w: number, h: number, wi: number, hi: number, incl: number) => {
    const ovalo = (a: number, b: number) => Array.from({ length: 28 }, (_, i) => { const u = i / 28 * Math.PI * 2, C = Math.cos(u), S = Math.sin(u), e = 0.74, px = Math.sign(C) * Math.abs(C) ** e * a, py = Math.sign(S) * Math.abs(S) ** e * b; return [cx + px * Math.cos(incl) - py * Math.sin(incl), cy + px * Math.sin(incl) + py * Math.cos(incl)] })
    const f = new THREE.Shape(V(ovalo(w / 2, h / 2)))
    f.holes.push(new THREE.Path(V(ovalo(wi / 2, hi / 2))))
    return f
  }
  t.liso.add(new THREE.CylinderGeometry(0.72 * Math.SQRT2, 1.1 * Math.SQRT2, 9.6, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.8), ROJO, x, s + 4.5, -n, giro)
  placa(anillo(0.45, 11.3, 3.5, 4.3, 1.35, 2.35, -0.06), 1.05)
  placa(anillo(3.05, 12.75, 1.95, 2.75, 0.85, 1.4, 0.3), 1)
  // Gancho que abraza el anillo por abajo a la izquierda
  const g = new THREE.Shape(V([[0.6, 9], [-0.5, 8.8], [-1.6, 9.3], [-2.3, 10.2], [-2.45, 11.2], [-1.75, 11.3], [-1.55, 10.6], [-0.9, 9.95], [0, 9.6], [0.8, 9.6]]))
  placa(g, 1)
}

// ── Orquidario ────────────────────────────────────────────────────

function orquidario(t: Taller) {
  const F: Punto = [1138.2, -1909.6], BLANCO = '#eceae5', m = t.liso
  ;([[1124.9, -1916], [1139.2, -1893.8], [1151.4, -1917]] as Punto[]).forEach((c, i) => {
    const b = t.suelo(...c) + 0.1, az = Math.atan2(F[0] - c[0], F[1] - c[1]) / RAD, R = 7.5, E = 8.9, y1 = b + 4.7, y2 = b + 5.9
    tramos(c, R, az + 24, az + 336, 24).forEach(l => { const k = t.lienzo('liso', l); k.bloque(-0.03, k.largo + 0.03, b - 2, y1, -0.35, 0, BLANCO) })
    // Aletas radiales que cargan el faldón
    for (let j = 0; j < 8; j++) {
      const a = az + 32 + j * 296 / 7, [x, n] = polar(c, R + 0.5, a)
      m.caja(0.42, 1.7, b - 2, y1, x, -n, '#f1efea', -a * RAD)
    }
    tramos(c, E, az, az + 360, 32).forEach(l => { const k = t.lienzo('liso', l); k.bloque(-0.04, k.largo + 0.04, y1, y2, -1.75, 0, '#f2f0eb') })
    m.prisma(E - 0.4, 32, y1 - 0.05, y1 + 0.12, c[0], -c[1], '#d9d6cf')
    // Entrada con cancel en cuadrícula hacia la fuente
    const p = polar(c, R - 0.15, az - 24), q = polar(c, R - 0.15, az + 24), e: Lado = [q, p], k = t.lienzo('liso', e), L = k.largo
    t.lienzo('vidrio', e).bloque(0, L, b - 1, y1, -0.2, 0, '#39443f')
    for (let j = 0; j <= 4; j++) k.bloque(j * L / 4 - 0.05, j * L / 4 + 0.05, b, y1, 0, 0.1, '#e3e3de')
    for (const h of [0.06, 1.5, 2.55, 3.6]) k.bloque(0, L, b + h - 0.04, b + h + 0.04, 0, 0.09, '#e3e3de')
    k.bloque(L / 2 - 0.75, L / 2 + 0.75, b, b + 2.1, 0.02, 0.07, '#8fa29c')
    // Letras una por una sobre el faldón curvo
    if (i === 0) rotulo('ORQUIDARIO', 0.6, (g, a, y) => { const w = az - a / E / RAD, [x, n] = polar(c, E + 0.04, w); m.add(g, '#a8874a', x, y1 + 0.32 + y, -n, Math.PI - w * RAD) })
    // Cúpula rebajada, mate, con costillas de lámina
    const cu = E - 1.3, sube = 3
    m.cupula(cu, y2 - 0.25, sube, c[0], -c[1], '#b3bfc2', 32)
    for (let j = 0; j < 12; j++) { const g = new THREE.TorusGeometry(cu + 0.02, 0.06, 3, 8, Math.PI / 2); g.scale(1, (sube + 0.03) / cu, 1); m.add(g, '#8d999c', c[0], y2 - 0.25, -c[1], j * Math.PI / 6) }
    for (const f of [0.42, 0.78]) m.add(new THREE.TorusGeometry(cu * Math.cos(f), 0.05, 3, 32).rotateX(Math.PI / 2), '#8d999c', c[0], y2 - 0.25 + (sube + 0.03) * Math.sin(f), -c[1])
    for (const s of [-34, 34]) for (const d of [8.6, 9.6]) mata(t, ...polar(c, d, az + s + d), 0.55, '#83986a')
  })
  // Fuente de piedra volcánica con la figura de bronce
  const s = t.suelo(...F), x = F[0], z = -F[1], BRONCE = '#6b8c80'
  manto(t, arco(F, 7.6, 0, 360, 24).slice(1), '#9c8f86', 0.14)
  tramos(F, 3.9, 22.5, 382.5, 8).forEach(l => { const k = t.lienzo('tosco', l); k.bloque(-0.12, k.largo + 0.12, s - 0.6, s + 0.95, -0.55, 0, '#6f665f').bloque(-0.16, k.largo + 0.16, s + 0.95, s + 1.07, -0.62, 0.06, '#8a8079') })
  m.prisma(3.45, 8, s, s + 0.82, x, z, '#8db4c2')
  m.prisma(0.95, 8, s, s + 1.25, x, z, '#6f665f', 0.6).prisma(0.2, 8, s + 1.2, s + 2.5, x, z, BRONCE)
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7; m.add(new THREE.ConeGeometry(0.24, 1.35, 5).scale(1, 1, 0.3).rotateZ(-1.95).translate(0.66, 0, 0), BRONCE, x, s + 2.55, z, a) }
  m.add(new THREE.LatheGeometry([[0.01, 0], [0.2, 0.02], [0.17, 0.5], [0.24, 1], [0.27, 1.25], [0.17, 1.6], [0.24, 1.95], [0.21, 2.12], [0.07, 2.2], [0.06, 2.3]].map(p => new THREE.Vector2(...p as [number, number])), 9), BRONCE, x, s + 2.5, z).add(new THREE.SphereGeometry(0.16, 8, 7), BRONCE, x, s + 4.93, z)
  for (const k of [-1, 1]) { viga(m, [x + k * 0.22, F[1], s + 4.55], [x + k * 0.5, F[1], s + 4.95], 0.09, 0.09, BRONCE); viga(m, [x + k * 0.5, F[1], s + 4.95], [x + k * 0.14, F[1], s + 5.1], 0.08, 0.08, BRONCE) }
  for (const a of [30, 150, 270]) { const [bx, bn] = polar(F, 6.4, a); m.caja(1.7, 0.5, s + 0.45, s + 0.52, bx, -bn, '#35332f', -a * RAD).caja(1.7, 0.08, s + 0.5, s + 1.05, bx + Math.sin(a * RAD) * 0.25, -bn - Math.cos(a * RAD) * 0.25, '#35332f', -a * RAD) }
}

// ── Salones de teja ───────────────────────────────────────────────

/** Faldones de teja entre dos cantos paralelos, con canales, cumbreras y plafón de madera. */
function tejado(t: Taller, abajo: P3[], arriba: P3[], cierra: boolean, plafon = true) {
  const m = t.liso, n = cierra ? abajo.length : abajo.length - 1
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % abajo.length, A = abajo[i], B = abajo[j], C = arriba[j], D = arriba[i], L = Math.hypot(A[0] - B[0], A[1] - B[1]), k = Math.max(2, Math.round(L / 1.25))
    caras(m, i % 2 ? TEJADO : '#bb6c52', null, [A, B, C, D])
    const alza = (p: P3): P3 => [p[0], p[1], p[2] + 0.06]
    for (let q = 1; q < k; q++) viga(m, alza(lerp(A, B, q / k)), alza(lerp(D, C, q / k)), 0.22, 0.14, '#c4795f')
    viga(m, alza(A), alza(D), 0.4, 0.26, '#a85a44'); viga(m, A, B, 0.22, 0.26, '#7c4a30')
    if (plafon) caras(m, MADERA, [A[0], A[1], 1e3], [A, B, lerp(B, C, 0.3), lerp(A, D, 0.3)].map((p, q) => [p[0], p[1], q > 1 ? A[2] - 0.15 : p[2] - 0.14] as P3))
  }
}
function plazaCantera(t: Taller) {
  const b = -10.2, PARED = '#b27459', piso = b + 0.15
  const O: Punto[] = [[1062.3, -2196.3], [1056.8, -2239.8], [1069.1, -2253.1], [1083.6, -2255.1], [1096.7, -2244.6], [1102.3, -2201.4], [1092.3, -2188.1], [1075.2, -2185.7]]
  const I: Punto[] = [[1074.1, -2201.8], [1069.5, -2235.7], [1073.8, -2241.1], [1080.8, -2242], [1086.4, -2237.4], [1090.4, -2203.9], [1085.9, -2198.6], [1079.5, -2197.8]]
  const entre = (f: number): Punto[] => O.map((p, i) => [p[0] + (I[i][0] - p[0]) * f, p[1] + (I[i][1] - p[1]) * f]), con = (r: Punto[], h: number) => r.map(p => [...p, b + h] as P3)
  const lomo = con(entre(0.52), 6.9)
  tejado(t, con(O, 3.5), lomo, true); tejado(t, con(I, 4), lomo, true)
  const talud = (r: Punto[], dentro: boolean) => lados(r, dentro).forEach(l => {
    const c = t.lienzo('liso', l), v = t.lienzo('vidrio', l), L = c.largo, n = Math.max(2, Math.round(L / 3.2))
    c.bloque(0, L, b - 3, piso + 0.7, -0.35, 0, PARED)
    v.bloque(0, L, piso + 0.7, b + 3.9, -0.25, -0.12, '#4d5d66')
    for (let i = 0; i <= n; i++) c.bloque(Math.max(0, i * L / n - 0.13), Math.min(L, i * L / n + 0.13), piso + 0.7, b + 3.9, -0.3, 0.02, '#6d452c')
    if (L > 12) for (const a of [0.12, 0.88]) c.bloque(L * a - 1.3, L * a + 1.3, piso, b + 3.9, -0.3, 0.12, PARED)
  })
  talud(entre(0.17), false); talud(entre(0.86), true)
  manto(t, I, '#c0a794', 0.14)
  // Vestíbulo norte en abanico: el techo sube hacia la calle
  const W: Punto = [1073.1, -2176.2], E: Punto = [1098.1, -2178.8], y = t.suelo(1085, -2180)
  tejado(t, [[1075.2, -2185.7, b + 3.9], [1092.3, -2188.1, b + 3.9]], [[...W, b + 6], [...E, b + 6]], false, false)
  caras(t.liso, MADERA, [1085, -2182, 1e3], [[1075.2, -2185.7, b + 3.7], [1092.3, -2188.1, b + 3.7], [...E, b + 5.7], [...W, b + 5.7]])
  const f = t.lienzo('liso', [E, W]), L = f.largo
  f.bloque(-0.2, L + 0.2, b + 5.55, b + 6.15, -0.25, 0.1, '#7c4a30')
  for (const a of [1, L - 1]) f.bloque(a - 0.5, a + 0.5, y - 2, b + 5.7, -1.6, -0.6, PARED)
  manto(t, [[1075, -2185], [1092.6, -2187.6], [1098.3, -2178.6], [1072.9, -2176]], '#a9806f', 0.12)
  const e = t.lienzo('vidrio', [[1093, -2184.6], [1075.6, -2182.2]])
  e.bloque(0, e.largo, y - 1, b + 4.35, -0.1, 0, '#4d5d66')
  // Jardineras y setos del frente poniente
  const s: Punto[] = [[1058.7, -2198.4], [1054.2, -2238]]
  seto(t, s, 0.9, 0.9, '#98a46c'); seto(t, s.map(p => [p[0] + 1.3, p[1]] as Punto), 0.9, 1.2, SETO)
  for (let i = 0; i < 11; i++) mata(t, 1060.5 - i * 0.42, -2200 - i * 3.6, 0.5, i % 3 ? '#7d9468' : '#b8737a')
}
function salonMichoacan(t: Taller) {
  const c: Punto = [1074.2, -2271.5], b = t.suelo(...c), m = t.liso, BARRO = '#b27459', y1 = b + 9.9
  const oct = (r: number, h: number) => Array.from({ length: 8 }, (_, i) => [...polar(c, r, 345 - i * 45), h] as P3), pie = oct(18.6, b - 3), alto = oct(19.1, y1)
  alto.forEach((p, i) => { const j = (i + 1) % 8; caras(m, i % 2 ? BARRO : '#b77c63', [...c, b], [p, alto[j], pie[j], pie[i]]); viga(m, p, alto[j], 0.6, 0.4, '#93543f') })
  // Techo de teja muy tendido con linterna octagonal al centro
  tejado(t, oct(18.8, y1 - 0.1), oct(6.4, y1 + 1.5), true, false)
  const l0 = oct(6.4, y1 + 1.3), l1 = oct(6.4, y1 + 2.1), l2 = oct(0.3, y1 + 3.3)
  l1.forEach((p, i) => { const j = (i + 1) % 8; caras(m, '#93543f', [...c, b], [p, l1[j], l0[j], l0[i]]); caras(m, '#ad614b', null, [p, l1[j], l2[j], l2[i]]) })
  // Terraza baja del sur, con tejado y vidrio
  const fuera: Punto[] = [[1046.2, -2283], [1058.3, -2299.3], [1083.2, -2301.9], [1098.2, -2290]], dentro = [3, 4, 5, 6].map(i => polar(c, 18.7, 255 - (i - 3) * 45 + 0)), s = b + 1
  tejado(t, fuera.map(p => [...p, s + 3.2] as P3), dentro.map(p => [...p, s + 5.6] as P3), false)
  fuera.slice(1).forEach((q, i) => {
    const mete = (p: Punto, d: Punto): Punto => [p[0] + (d[0] - p[0]) * 0.18, p[1] + (d[1] - p[1]) * 0.18], l: Lado = [mete(fuera[i], dentro[i]), mete(q, dentro[i + 1])], k = t.lienzo('liso', l), L = k.largo, n = Math.round(L / 3.4)
    t.lienzo('vidrio', l).bloque(0, L, s - 1, s + 3.4, -0.25, -0.1, '#4d5d66'); k.bloque(0, L, b - 3, s + 0.6, -0.35, 0, BARRO)
    for (let j = 0; j <= n; j++) k.bloque(Math.max(0, j * L / n - 0.15), Math.min(L, j * L / n + 0.15), s, s + 3.4, -0.3, 0.04, '#6d452c')
  })
  for (const [p, q] of [[fuera[0], dentro[0]], [fuera[3], dentro[3]]]) caras(m, BARRO, [...c, b], [[...p, b - 3], [...q, b - 3], [...q, s + 5.5], [...p, s + 3.1]])
}

// ── Glorieta del Águila ───────────────────────────────────────────

/** Relieve de una cara de estela: figuras de pie en tres filas, con pliegues, brazos y manos en alto, y surcos al pie. */
function relieve(l: Lienzo, ancho: number, y0: number, y1: number, semilla: number, color: string) {
  const r = azar(semilla), pie = 1.3, filas = 3, h = (y1 - y0 - pie) / filas, claro = '#dcc6ba', w0 = ancho - 0.3
  const barra = (a: number, y: number, b: number, z: number, g: number, f: number, k = color) => l.pon(new THREE.CylinderGeometry(g, g, Math.hypot(b - a, z - y), 4, 1, true).rotateZ(-Math.atan2(b - a, z - y)), k, (a + b) / 2, (y + z) / 2, f)
  for (let k = 0; k < 4; k++) for (let i = 0, n = Math.round(w0 / 0.42); i < n; i++) barra(0.15 + w0 * i / n, y0 + 0.12 + k * 0.32 + (i % 2) * 0.14, 0.15 + w0 * (i + 1) / n, y0 + 0.12 + k * 0.32 + ((i + 1) % 2) * 0.14, 0.05, 0.02)
  for (let f = 0; f < filas; f++) {
    const n = Math.max(2, Math.round(ancho / 0.62)) - (f === 1 && ancho > 2 ? 1 : 0), w = w0 / n, y = y0 + pie + f * h
    for (let i = 0; i < n; i++) {
      const a = 0.15 + (i + 0.5) * w, t = h * (0.86 + r() * 0.1), k = r() < 0.5 ? color : claro, c = y + t * 0.86, g = w * 0.12 * (r() - 0.5)
      // Túnica con pliegues, hombros y cabeza
      l.pon(new THREE.CylinderGeometry(w * 0.3, w * 0.42, t * 0.74, 7, 1, true).scale(1, 1, 0.42), k, a, y + t * 0.37, 0)
      for (const d of [-0.2, 0.12]) barra(a + d * w * 1.2, y + 0.05, a + d * w * 0.7, y + t * 0.55, 0.035, w * 0.17, claro)
      l.pon(new THREE.SphereGeometry(w * 0.4, 6, 3).scale(1, 0.55, 0.45), k, a, y + t * 0.7, 0).pon(new THREE.SphereGeometry(w * 0.26, 6, 4).scale(0.85, 1.15, 0.7), claro, a + g, c, 0.05)
      // Un brazo cruzado y, a veces, otro en alto con la mano abierta
      const s = i % 2 ? 1 : -1, alza = r() < 0.45
      barra(a - s * w * 0.34, y + t * 0.66, a + s * w * 0.2, y + t * 0.48, 0.05, w * 0.2, k)
      if (alza) barra(a + s * w * 0.34, y + t * 0.68, a + s * w * 0.44, y + t * 1.02, 0.045, 0.08, claro)
      else barra(a + s * w * 0.34, y + t * 0.68, a + s * w * 0.4, y + t * 0.3, 0.05, 0.08, k)
    }
  }
}
function aguila(t: Taller) {
  const C: Punto = [-357.8, -2238.7], s = Math.max(...arco(C, 9.6, 0, 345, 23).map(p => t.suelo(...p))) - 0.05, P = '#cdb2a3', m = t.cantera, X = C[0], Z = -C[1]
  // Pileta de borde bajo con repisón y surtidores
  tramos(C, 10, 0, 360, 32).forEach(l => { const c = t.lienzo('cantera', l); c.bloque(-0.04, c.largo + 0.04, s - 3, s + 0.55, -0.5, 0, '#a99384').bloque(-0.06, c.largo + 0.06, s + 0.55, s + 0.7, -0.62, 0.12, '#bfae9f') })
  t.liso.prisma(9.55, 32, s - 0.5, s + 0.42, X, Z, '#9db9bb')
  m.prisma(2.7, 8, s - 0.5, s + 0.75, X, Z, '#a08a7c', 2.5).prisma(2.1, 8, s + 0.75, s + 1.05, X, Z, '#b5a090', 2.8).prisma(1.5, 10, s + 1.05, s + 1.45, X, Z, '#a9917f')
  for (let i = 0; i < 14; i++) {
    const q = [0, 1, 2, 3, 4, 5, 6].map(j => { const k = j / 6, p = polar(C, 8.6 - k * 4.6, i / 14 * 360); return new THREE.Vector3(p[0], s + 0.42 + 4 * k * (1 - k) * 1.7, -p[1]) })
    t.liso.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 9, 0.035, 3), '#f4f9fa')
  }
  // Águila de alas recogidas: mira al norte y tuerce la cabeza hacia la serpiente
  const y = s + 1.4, bola = (rx: number, ry: number, rz: number, x: number, h: number, z: number, giro = 0, k = P, n = 12) => m.add(new THREE.SphereGeometry(1, n, 9).scale(rx, ry, rz).rotateZ(giro), k, X + x, y + h, Z + z)
  bola(0.8, 1.35, 0.72, 0, 1.45, 0.1); bola(0.62, 0.9, 0.5, 0, 1.75, -0.35, 0, '#d6beb0')
  for (const k of [-1, 1]) { bola(0.46, 1.35, 0.8, k * 0.78, 1.35, 0.12, k * 0.12, '#c4a796'); for (let i = 0; i < 4; i++) bola(0.1, 0.85 - i * 0.08, 0.16, k * (1.1 - i * 0.1), 0.95, -0.42 + i * 0.32, k * 0.1, i % 2 ? '#cdb2a3' : '#bb9d8d', 6); bola(0.24, 0.42, 0.3, k * 0.36, 0.35, -0.5) }
  bola(0.4, 0.5, 0.42, 0.05, 2.72, -0.2); bola(0.36, 0.3, 0.46, 0.14, 2.98, -0.35, 0.2, '#d6beb0')
  m.add(new THREE.ConeGeometry(0.17, 0.62, 7).rotateX(-2.3).rotateY(-0.5), '#bb9d8d', X + 0.36, y + 2.82, Z - 0.78)
  for (const [r, h, x, g] of [[0.5, 1.9, 0.05, 0.4], [0.36, 1.2, -0.08, 3.4], [0.3, 0.62, 0.12, 0.7]]) m.add(new THREE.TorusGeometry(r, 0.12, 6, 12, Math.PI * 1.25).rotateZ(g), '#bb9d8d', X + x, y + h, Z - 0.84)
  bola(0.9, 0.22, 0.72, 0, 0.05, 0)
  // Setos amarillos y matas alrededor de la pileta, con cuatro pasos al centro
  for (let q = 0; q < 4; q++) {
    const a = q * 90 + 12
    manto(t, [...arco(C, 17.4, a, a + 66, 10), ...arco(C, 12, a + 66, a, 10)], '#6f8a45', 0.18)
    for (const [d, n, c, h] of [[16.7, 7, '#dcd05c', 0.62], [14.9, 6, '#7f9861', 0.8], [13, 5, '#d5c855', 0.6]] as const) for (let k = 0; k < n; k++) {
      const w = a + (k + 0.5) * 66 / n, [x, y] = polar(C, d + Math.sin(k * 2.1 + q) * 0.25, w), v = (k * 7 + q) % 3 * 0.07
      t.liso.add(new THREE.IcosahedronGeometry(1, 1).scale(d * 33 * RAD / n * 1.65, h + v, 1.02 + v), (k + q) % 5 === 1 ? '#8fa069' : c, x, t.suelo(x, y) + 0.12, -y, -w * RAD)
    }
  }
  // Tres estelas labradas por los cuatro lados, sobre base de concreto abocinada
  ;([[-367.4, -2268.8, 8], [-356.6, -2273.2, -4], [-361.8, -2284.2, 2]] as const).forEach(([x, n, g], i) => t.aparte(x, n, g, u => {
    const W = 2.6, D = 1.5, y0 = 1.8, y1 = 9.8, K = ['#d2b7a8', '#cbad9e', '#cfb3a4'][i], base = [[1.75, -1.6], [1.7, 0], [1.45, 0.22], [1.24, 0.6], [1.14, 1.1], [1.1, 1.8]]
    base.slice(1).forEach(([f, h], j) => { const [f0, h0] = base[j]; u.liso.add(new THREE.CylinderGeometry(f * Math.SQRT1_2, f0 * Math.SQRT1_2, h - h0, 4, 1).rotateY(Math.PI / 4).scale(W, 1, D * (f0 > 1.5 ? 1.12 : 1)), '#dccfc2', 0, (h + h0) / 2, 0) })
    u.cantera.caja(W, D, y0, y1, 0, 0, K).caja(W + 0.14, D + 0.14, y1 - 0.12, y1 + 0.06, 0, 0, '#bb9d8d')
    const e: Punto[] = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]]
    lados(e).forEach((l, j) => { const c = u.lienzo('cantera', l); relieve(c, c.largo, y0 + 0.1, y1 - 0.25, i * 10 + j + 3, K); for (const a of [0.06, c.largo - 0.06]) c.bloque(a - 0.06, a + 0.06, y0, y1, 0, 0.12, K) })
  }, Math.min(t.suelo(x, n + 1), t.suelo(x, n)) + 0.05))
  for (const [x, n, r] of [[-370, -2265.8, 0.7], [-364, -2266.6, 0.8], [-353.5, -2269.4, 0.8], [-359.5, -2270.5, 0.6], [-364.8, -2274, 0.7], [-358, -2279.5, 0.8], [-364.6, -2287.5, 0.7], [-360, -2290, 0.8]]) mata(t, x, n, r, r > 0.7 ? '#bdb874' : '#869a66')
}

export const OBRAS: Obra[] = [
  { id: 'planetario', centro: [945, -1943], haz: planetario },
  { id: 'teatro-morelos', centro: [970, -2203], haz: teatro },
  { id: 'expocentro', centro: [976, -2277], haz: expocentro },
  { id: 'hotel-cantalagua', centro: [935, -2075], haz: hotel },
  { id: 'orquidario', centro: [1138, -1909], haz: orquidario },
  { id: 'salones-plaza-cantera', centro: [1080, -2216], haz: plazaCantera },
  { id: 'salon-michoacan', centro: [1074, -2274], haz: salonMichoacan },
  { id: 'fuente-aguila', centro: [-358, -2250], haz: aguila },
]
