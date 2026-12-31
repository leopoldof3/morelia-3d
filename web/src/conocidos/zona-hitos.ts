import * as THREE from 'three'
import { azar } from '../datos'
import type { Modelo } from '../modelo'
import { palma } from '../oriente'
import { lados, type Lienzo, type Punto } from '../palacios'
import type { Obra, Taller } from './taller'

/** Hitos sueltos de los siglos XX y XXI: La Harinera, el edificio del INE, domos, arena, hospital, mercado, teatro y dos fuentes. */
type P3 = [x: number, norte: number, alto: number]
type Lado = [Punto, Punto]
const RAD = Math.PI / 180, BLANCO = '#faf9f5'
const veces = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }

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
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1])
  const g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Piso, pasto o agua que sigue el terreno. */
function manto(t: Taller, contorno: Punto[], color: string, sube = 0.12, huecos: Punto[][] = [], tope = 11) {
  const V = (r: Punto[]) => r.map(p => new THREE.Vector2(...p)), cc = lados(contorno).map(l => l[0]), todos = [cc, ...huecos].flat(), sale: P3[][] = []
  const parte = (a: Punto, b: Punto, c: Punto) => {
    const l = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ d: Math.hypot(p[0] - q[0], p[1] - q[1]), p, q, r })).sort((u, v) => v.d - u.d)[0]
    if (l.d < tope) return void sale.push([a, b, c].map(p => [...p, t.suelo(...p) + sube] as P3))
    const m: Punto = [(l.p[0] + l.q[0]) / 2, (l.p[1] + l.q[1]) / 2]
    parte(l.p, m, l.r); parte(m, l.q, l.r)
  }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(cc), huecos.map(V))) parte(todos[a], todos[b], todos[c])
  caras(t.liso, color, null, ...sale)
}
/** Punto a distancia r y acimut az (grados desde el norte, hacia el oriente). */
const polar = (c: Punto, r: number, az: number): Punto => [c[0] + Math.sin(az * RAD) * r, c[1] + Math.cos(az * RAD) * r]
const rect = (x0: number, y0: number, x1: number, y1: number): Punto[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
/** Caja en ejes de la ciudad, de oeste a este y de sur a norte. */
const caja = (m: Modelo, x0: number, y0: number, x1: number, y1: number, a: number, b: number, color: string) => m.caja(x1 - x0, y1 - y0, a, b, (x0 + x1) / 2, -(y0 + y1) / 2, color)
/** Barandal ligero de tubo: postes y dos largueros. */
function barandal(m: Modelo, p: P3, q: P3, h: number, color: string, paso = 1.5, g = 0.05) {
  const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / paso)), en = (s: number, z: number): P3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s + z]
  for (const z of [h, h * 0.52]) viga(m, en(0, z), en(1, z), g, g, color)
  veces(n + 1, i => { const [x, y, z] = en(i / n, 0); m.prisma(g * 0.55, 4, z, z + h, x, -y, color) })
}
/** Vano de medio punto con marco pintado que sale del muro. */
function arco(l: Lienzo, a: number, y: number, w: number, h: number, marco: string, vidrio: string, j = 0.17) {
  const s = (e: number) => { const r = w / 2 + e, f = new THREE.Shape(); f.moveTo(-r, -e).lineTo(-r, h - w / 2).absarc(0, h - w / 2, r, Math.PI, 0, true).lineTo(r, -e).closePath(); return f }
  const f = s(j)
  f.holes.push(s(0))
  l.pon(new THREE.ExtrudeGeometry(f, { depth: 0.12, bevelEnabled: false, curveSegments: 6 }), marco, a, y, 0).pon(new THREE.ShapeGeometry(s(0), 6), vidrio, a, y, 0.03)
}

/** Muro con vanos rectos calados: [eje, ancho, piso, alto]. */
function pared(l: Lienzo, a0: number, a1: number, y0: number, y1: number, color: string, vanos: number[][], grueso = 0.4) {
  const s = new THREE.Shape(([[a0, y0], [a1, y0], [a1, y1], [a0, y1]] as Punto[]).map(q => new THREE.Vector2(...q)))
  for (const [a, w, y, h] of vanos) s.holes.push(new THREE.Path([[a - w / 2, y], [a - w / 2, y + h], [a + w / 2, y + h], [a + w / 2, y]].map(q => new THREE.Vector2(q[0], q[1]))))
  l.pon(new THREE.ExtrudeGeometry(s, { depth: grueso, bevelEnabled: false }), color, 0, 0, -grueso)
}
/** Trazos de cada letra sobre una cuadrícula de 4 por 6. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], B: [[0, 0, 0, 6], [0, 6, 3.4, 5.6], [3.4, 5.6, 3.2, 3.2], [3.2, 3.2, 0, 3], [3.2, 3, 4, 1.5], [4, 1.5, 3, 0], [3, 0, 0, 0]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]], D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]],
  E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0], [0, 0, 4, 0]], M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]],
  O: [[0, 1, 0, 5], [0, 5, 1.2, 6], [1.2, 6, 2.8, 6], [2.8, 6, 4, 5], [4, 5, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 1.2, 0], [1.2, 0, 0, 1]], P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]],
  S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], V: [[0, 6, 2, 0], [2, 0, 4, 6]],
}
LETRAS.Ó = [...LETRAS.O, [1.6, 7, 2.8, 8]]
/** Renglón de letras sueltas centrado en `a`. */
function letrero(l: Lienzo, texto: string, a: number, y: number, h: number, f: number, color: string) {
  const u = h / 6, paso = u * 5.6, L = paso * texto.length - u * 1.6
  ;[...texto].forEach((c, i) => LETRAS[c]?.forEach(([x0, y0, x1, y1]) => l.pon(new THREE.BoxGeometry((Math.hypot(x1 - x0, y1 - y0) + 0.8) * u, u * 0.85, 0.07).rotateZ(Math.atan2(y1 - y0, x1 - x0)), color, a + i * paso - L / 2 + (x0 + x1) / 2 * u, y + (y0 + y1) / 2 * u, f)))
}
/** Reja de herrería con puntas sobre un rodapié de mampostería. */
function verja(t: Taller, linea: Punto[], h: number, base: number, color = '#34383b', paso = 0.42) {
  linea.slice(1).forEach((q, i) => {
    const p = linea[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 8)), en = (s: number): Punto => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
    veces(n, j => {
      const a = en(j / n), b = en((j + 1) / n), y = (t.suelo(...a) + t.suelo(...b)) / 2, c = t.lienzo('tosco', [a, b]), l = t.lienzo('liso', [a, b]), W = c.largo
      c.bloque(-0.1, W + 0.1, y - 1, y + base, -0.22, 0.22, '#c4ae95')
      l.bloque(-0.12, 0.12, y, y + base + h + 0.25, -0.12, 0.12, color)
      for (const z of [0.15, h * 0.82]) l.bloque(0, W, y + base + z, y + base + z + 0.06, -0.03, 0.03, color)
      for (let x = paso; x < W; x += paso) l.pon(new THREE.CylinderGeometry(0.012, 0.026, h, 3, 1, true), color, x, y + base + h / 2, 0)
    })
  })
}

// ── La Harinera ───────────────────────────────────────────────────

function harinera(t: Taller) {
  const b = Math.min(t.suelo(-560, 565), t.suelo(-500, 565)) + 0.1, m = t.liso, FILO = '#8a3a35', ROJO = '#84504a', AMARILLO = '#c9a53f', OSCURO = '#3c454b'
  // Cuerpo aerodinámico: seis bandas de ventana que dan la vuelta a la punta redonda del poniente
  const T = b + 16, arcoO = Array.from({ length: 13 }, (_, i): Punto => polar([-570, 571], 6, 180 + i * 15)), nave: Punto[] = [[-550, 565], ...arcoO, [-550, 577]]
  t.losa('liso', nave, T - 0.7, '#b7aea2').losa('liso', nave.map(([x, y]): Punto => [x, y]), b + 1, '#6d6760')
  lados(nave).forEach(l => {
    const c = t.lienzo('liso', l), L = c.largo, recto = L > 5, este = Math.abs(l[0][0] + 550) < 0.1 && Math.abs(l[1][0] + 550) < 0.1
    if (este) return void c.bloque(0, L, b - 3, T, -0.4, 0, BLANCO)
    veces(7, i => {
      const y1 = i ? T - 2.35 - (i - 1) * 2.42 : T, y0 = i === 6 ? b - 3 : T - 1.2 - i * 2.42
      c.bloque(-0.02, L + 0.02, y0, y1, -0.4, 0, BLANCO)
      c.bloque(-0.03, L + 0.03, y1 - 0.09, y1, 0, 0.07, FILO)
      if (i < 6) c.bloque(-0.03, L + 0.03, y0, y0 + 0.08, 0, 0.06, FILO)
    })
    t.lienzo('vidrio', l).bloque(0, L, b + 1, T - 1.2, -0.36, -0.3, '#46545c')
    const n = recto ? 9 : 1
    if (recto) for (let i = 0; i <= n; i++) c.bloque(Math.max(0, i * L / n - 0.26), Math.min(L, i * L / n + 0.26), b + 1, T - 1.2, -0.3, -0.04, BLANCO)
  })
  for (const az of [195, 225, 262, 300, 340]) { const [x, y] = polar([-570, 571], 5.8, az); m.caja(0.5, 0.4, b + 1, T - 1.2, x, -y, BLANCO, (180 - az) * RAD) }
  // Caseta con ventana redonda y cubo de escalera junto al molino
  const torrecilla = (x0: number, y0: number, x1: number, y1: number, a: number, z: number) => { caja(m, x0, y0, x1, y1, a, z, BLANCO); caja(m, x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, z, z + 0.12, FILO) }
  torrecilla(-557.5, 566.2, -552.2, 571.5, T - 1, T + 1.7)
  t.lienzo('liso', [[-557.5, 566.2], [-552.2, 566.2]]).pon(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 16).rotateX(Math.PI / 2), OSCURO, 2.6, T + 0.75, 0.04)
  t.lienzo('liso', [[-557.5, 571.5], [-557.5, 566.2]]).bloque(1.6, 3.2, T + 0.5, T + 1.1, 0, 0.05, OSCURO)
  torrecilla(-550.2, 564.8, -545.9, 571, b - 3, T + 2.1)
  t.lienzo('liso', [[-550.2, 571], [-550.2, 564.8]]).bloque(3.4, 4.3, T + 0.2, T + 1.4, 0, 0.05, OSCURO)
  m.prisma(0.06, 5, T + 2.1, T + 7.5, -548, -568, '#8d8f90', 0.02)

  // Molino de 1922: dos arcos por piso al poniente y tres al sur
  const M = b + 11.4, mol = rect(-545.9, 559, -536, 571)
  lados(mol).forEach((l, i) => {
    const c = t.lienzo('liso', l)
    c.bloque(0, c.largo, b - 3, M, -0.4, 0, BLANCO).bloque(-0.12, c.largo + 0.12, M - 0.5, M - 0.32, 0, 0.14, '#dddad3').bloque(-0.2, c.largo + 0.2, M - 0.18, M, 0, 0.24, '#dddad3')
    if (i === 0) for (const [a, w] of [[1.9, 1], [4.9, 1], [7.9, 1]]) for (const [k, y] of [6.9, 3.7, 0.6].entries()) arco(c, a, b + y, a === 4.9 && k === 1 ? 1.5 : w, 2, FILO, OSCURO)
    if (i === 3) for (const a of [6.9, 10.1]) for (const y of [6.9, 3.7, 0.6]) arco(c, a, b + y, 1, 2, FILO, '#cfd3d2')
  })
  t.losa('liso', mol, M - 0.02, '#b9b2a8')
  // Azotea del molino: tejabán con tira de luz, y el cuerpo que sube hacia la torre
  caja(m, -544.6, 560.4, -536, 568.5, M, M + 0.95, '#cdbf9f'); caja(m, -544.9, 560.1, -535.9, 568.8, M + 0.95, M + 1.08, '#a59b8c')
  caja(m, -542, 565.4, -531.6, 577, b - 3, b + 15, BLANCO); caja(m, -542.1, 565.3, -531.5, 577.1, b + 15, b + 15.1, '#a89f94')
  // Torre esbelta con una columna de ventanas
  const X0 = -536, X1 = -531.4, H = b + 19.8
  caja(m, X0, 558.7, X1, 565.6, b - 3, H, BLANCO); caja(m, X0 - 0.07, 558.63, X1 + 0.07, 565.67, H, H + 0.14, '#cfcac1')
  const s = t.lienzo('liso', [[X0, 558.7], [X1, 558.7]]), sv = t.lienzo('vidrio', [[X0, 558.7], [X1, 558.7]]), o = t.lienzo('liso', [[X0, 565.6], [X0, 558.7]])
  for (const y of [15.4, 11.9, 8.1, 4.4, 0.9]) {
    sv.bloque(1.35, 3.15, b + y, b + y + 2.7, 0, 0.03, '#4a565c')
    for (const a of [1.35, 2.25, 3.15]) s.bloque(a - 0.05, a + 0.05, b + y, b + y + 2.7, 0, 0.09, '#5c6164')
    for (const k of [0, 0.9, 1.8, 2.7]) s.bloque(1.3, 3.2, b + y + k - 0.04, b + y + k + 0.04, 0, 0.09, '#5c6164')
  }
  o.bloque(1.2, 3.2, b + 13.4, b + 15.3, 0, 0.05, OSCURO).bloque(1.9, 3, b + 11.6, b + 12.6, 0, 0.05, OSCURO)

  // Diez silos en fila (dos de fondo) con la galería de ventanitas cuadradas encima
  const S = b + 11.4, G = b + 14.3, paso = 4.9, cil = (r: number, y0: number, y1: number, x: number, y: number, k: string, n = 18) => m.add(new THREE.CylinderGeometry(r, r, y1 - y0, n, 1, true), k, x, (y0 + y1) / 2, -y)
  caja(m, X1 - 0.1, 560.4, -529.5, 566, b - 3, b + 14.1, BLANCO); caja(m, X1 - 0.2, 560.3, -529.4, 566.1, b + 14.1, b + 14.24, FILO)
  t.lienzo('liso', [[X1, 560.4], [-529.5, 560.4]]).pon(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 14).rotateX(Math.PI / 2), OSCURO, 0.95, b + 12.5, 0.04)
  caja(m, -529.6, 564.4, -480.4, 569.6, b - 3, S - 0.2, '#dcdad5')
  veces(10, i => {
    const x = -529.5 + (i + 0.5) * paso
    for (const y of [564.6, 569.4]) {
      cil(paso / 2, b - 3, S, x, y, i % 2 ? '#efeeea' : '#eae9e5', 20)
      m.add(new THREE.CylinderGeometry(paso / 2 + 0.16, paso / 2 + 0.16, 0.22, 20), ROJO, x, S + 0.08, -y)
    }
  })
  caja(m, -529.5, 564.6, -480.5, 569.4, S - 0.1, S + 0.16, ROJO)
  caja(m, -529.5, 563.6, -480.6, 569.2, S, G, BLANCO); caja(m, -529.6, 563.5, -480.5, 569.3, G, G + 0.16, ROJO)
  for (const l of [[[-529.5, 563.6], [-480.6, 563.6]], [[-480.6, 569.2], [-529.5, 569.2]]] as Lado[]) {
    const c = t.lienzo('liso', l), v = t.lienzo('vidrio', l)
    veces(18, i => { const a = (i + 0.5) * c.largo / 18; v.bloque(a - 0.52, a + 0.52, S + 0.85, S + 1.75, 0, 0.04, '#566168'); c.bloque(a - 0.6, a + 0.6, S + 0.75, S + 0.85, 0, 0.09, '#d8d5ce') })
  }
  veces(9, i => { const x = -527 + i * 5.4; caja(m, x - 0.1, 563.6, x + 0.1, 569.2, G + 0.16, G + 0.42, '#8f4038') })
  veces(3, i => caja(m, -517 + i * 9, 565, -511.5 + i * 9, 568, G + 0.18, G + 0.3, '#4d5a6b'))

  // Silos altos de concreto: tres por dos, con su caseta blanca y la escalera amarilla
  const A = b + 28.4, r = azar(1922), GRIS = ['#c0b9ae', '#b9b2a7', '#c5beb3']
  veces(6, i => {
    const x = -522.6 + (i % 3) * 6.4, y = i < 3 ? 576.3 : 582.7
    cil(3.16, b - 3, A, x, y, GRIS[i % 3], 22)
    m.add(new THREE.CylinderGeometry(3.3, 3.3, 0.35, 22), '#8a423b', x, A + 0.12, -y)
    // Resanes claros sobre las grietas
    veces(26, () => {
      const a = r() * 360, z = b + 13 + r() * 14, alto = 0.6 + r() * 2.6, [px, py] = polar([x, y], 3.18, a)
      m.add(new THREE.PlaneGeometry(0.16, alto), '#e8e4dc', px, Math.min(z + alto / 2, A - alto / 2 - 0.2), -py, Math.PI - a * RAD)
      m.add(new THREE.CylinderGeometry(3.185, 3.185, 0.16, 5, 1, true, r() * 6.28, 0.3 + r() * 0.7), '#e8e4dc', x, z, -y)
    })
  })
  caja(m, -522.6, 576.3, -509.8, 582.7, A - 0.2, A + 0.29, '#8a423b')
  veces(28, i => {
    // Barandal que sigue el contorno de los cilindros
    const lado = i < 21 ? Math.floor(i / 7) : 3 + Math.floor((i - 21) / 7), x = -522.6 + (lado % 3) * 6.4, y = lado < 3 ? 576.3 : 582.7, az = (lado < 3 ? 105 : 0) + (i % 7) * 25, [p, q] = [az, az + 25].map(a => polar([x, y], 3.1, a))
    if (lado < 4) barandal(m, [...p, A + 0.3], [...q, A + 0.3], 1.1, '#b9b3aa', 2)
  })
  caja(m, -524, 576.6, -515.8, 583, A, b + 36.8, '#eceae4'); caja(m, -524.1, 576.5, -515.7, 583.1, b + 36.8, b + 36.96, FILO)
  caja(m, -515.8, 576.9, -506.9, 582.7, A, b + 32.2, '#eceae4'); caja(m, -515.8, 576.8, -506.8, 582.8, b + 32.2, b + 32.34, FILO)
  const cj = t.lienzo('liso', [[-524, 576.6], [-506.9, 576.6]])
  cj.bloque(3.3, 6.2, b + 33.2, b + 34.1, 0, 0.05, OSCURO).bloque(2.6, 4.6, A + 1.4, A + 2.4, 0, 0.05, OSCURO).bloque(6, 6.9, A + 0.3, A + 2.2, 0, 0.05, AMARILLO)
  for (const a of [9.6, 14]) cj.bloque(a, a + 2, A + 1.3, A + 2.2, -0.4, -0.25, OSCURO)
  m.prisma(0.08, 5, b + 36.9, b + 42, -520, -579, '#8d8f90', 0.02).prisma(0.06, 5, b + 36.9, b + 40, -522.6, -578, '#8d8f90', 0.02)
  // Torre de escalera de acero
  const E = [-529.4, 577.4, -526.2, 581.8], Z = b + 31.2
  for (const x of [E[0], E[2]]) for (const y of [E[1], E[3]]) caja(m, x - 0.11, y - 0.11, x + 0.11, y + 0.11, b - 2, Z, AMARILLO)
  const tramo = 2.55
  veces(12, i => {
    const z = b + 1 + i * tramo, ida = i % 2 === 0, xs = ida ? E[0] + 0.7 : E[2] - 0.7
    for (const [p, q] of [[[E[0], E[1]], [E[2], E[1]]], [[E[0], E[3]], [E[2], E[3]]], [[E[0], E[1]], [E[0], E[3]]], [[E[2], E[1]], [E[2], E[3]]]] as Lado[]) viga(m, [...p, z], [...q, z], 0.12, 0.16, AMARILLO)
    if (i < 11) viga(m, [xs, ida ? E[1] + 0.4 : E[3] - 0.4, z], [xs, ida ? E[3] - 0.4 : E[1] + 0.4, z + tramo], 1.1, 0.14, '#b8963a')
    if (i % 2 && i < 11) for (const y of [E[1], E[3]]) viga(m, [E[0], y, z], [E[2], y, z + tramo], 0.08, 0.08, AMARILLO)
  })
  caja(m, E[2], 578, -525, 580, A - 0.1, A + 0.05, '#b8963a')
  viga(m, [-526, 575, b + 24], [-531.8, 566, b + 15.5], 0.35, 0.35, '#5b5852')

  // Bodega de lámina del frente, tejabanes del patio y barda
  const BD = '#a89f88', bx = [-535, -481], y0 = 541.2, y1 = 554.6, al = b + 4.5, cu = b + 6.7, ym = (y0 + y1) / 2
  caja(m, bx[0], y0, bx[1], y1, b - 3, al, '#cfc9bd')
  caras(m, BD, null, [[bx[0] - 0.4, y0 - 0.6, al - 0.15], [bx[1] + 0.4, y0 - 0.6, al - 0.15], [bx[1] + 0.4, ym, cu], [bx[0] - 0.4, ym, cu]], [[bx[0] - 0.4, y1 + 0.6, al - 0.15], [bx[1] + 0.4, y1 + 0.6, al - 0.15], [bx[1] + 0.4, ym, cu], [bx[0] - 0.4, ym, cu]])
  for (const [i, x] of bx.entries()) caras(m, '#cfc9bd', [(bx[0] + bx[1]) / 2, ym, al], [[x, y0, al - 0.05], [x, y1, al - 0.05], [x, ym, cu - 0.06]].map(q => [q[0] + (i ? -0.02 : 0.02), q[1], q[2]] as P3))
  veces(36, i => { const x = bx[0] + (i + 0.5) * 1.5; for (const y of [y0 - 0.6, y1 + 0.6]) viga(m, [x, y, al - 0.11], [x, ym, cu + 0.04], 0.16, 0.08, '#93896f') })
  viga(m, [bx[0] - 0.4, ym, cu + 0.08], [bx[1] + 0.4, ym, cu + 0.08], 0.7, 0.1, '#c4b998')
  for (const [x0, y, x1, yy, a, z, k] of [[-568, 553, -537.5, 558.4, 3.6, 4.4, '#e9e8e4'], [-566, 548, -552, 552.6, 3.2, 4, '#7c6350']] as const) {
    caras(m, k, null, [[x0, y, b + a], [x1, y, b + a], [x1, yy, b + z], [x0, yy, b + z]])
    caja(m, x0 + 0.4, yy - 0.3, x1 - 0.4, yy, b - 1, b + z - 0.05, '#d9d5cd')
    for (let x = x0 + 0.4; x <= x1; x += (x1 - x0 - 0.8) / 5) m.prisma(0.09, 6, b - 1, b + a, x, -(y + 0.3), '#7d8183')
  }
  const barda = t.lienzo('liso', [[-567.5, 545.5], [-535, 545.5]])
  barda.bloque(0, 5, b - 2, b + 2.9, -0.2, 0, '#e7e4dd').bloque(5, 10.4, b - 1, b + 3.1, -0.15, 0.05, '#8c3530').bloque(10.4, 20, b - 2, b + 2.9, -0.2, 0, '#e7e4dd').bloque(20, 32.5, b - 2, b + 2.8, -0.2, 0, '#a9a69f')
}

// ── Edificio del INE y su bodega de piedra ────────────────────────

function ine(t: Taller) {
  const LAD = '#a87a61', VID = '#5a6d72', TEJA = '#a9725a', TOLDO = '#d9cfbd'
  t.aparte(-435.2, 577.1, 172.5, u => {
    const m = u.liso, B = 4.3, P = 4.4, T = B + P * 3, A = T + 4, W = 30, F = 20
    const L: Record<string, Lienzo> = { s: u.lienzo('liso', [[-W, 0], [W, 0]]), o: u.lienzo('liso', [[-W, F], [-W, 0]]), n: u.lienzo('liso', [[W, F], [-W, F]]), e: u.lienzo('liso', [[W, 0], [W, F]]) }
    m.caja(W * 2, F, -3, B, 0, -F / 2, LAD).caja(W * 2 + 0.1, F + 0.1, B, T + 0.9, 0, -F / 2, '#f4f4f1').caja(W * 2 - 0.6, F - 0.6, T + 0.86, T + 0.94, 0, -F / 2, '#84504a')
    // Último piso remetido: terrazas al sur, a los dos lados del cuerpo central
    m.caja(W * 2 - 1.6, F - 5.6, T, A + 0.7, 0, -F / 2 - 2.2, '#f4f4f1').caja(W * 2 - 2.4, F - 6.4, A + 0.68, A + 0.74, 0, -F / 2 - 2.2, '#c3c6c5')
    const hueco = (l: Lienzo, a: number, y: number) => { l.bloque(a - 0.62, a + 0.62, y, y + 1.55, 0, 0.09, VID).bloque(a - 0.04, a + 0.04, y, y + 1.55, 0.09, 0.13, '#eeeeea').bloque(a - 0.62, a + 0.62, y + 0.75, y + 0.83, 0.09, 0.13, '#eeeeea') }
    veces(3, i => {
      const y = B + i * P + 1.6
      veces(8, j => { hueco(L.s, 2.2 + j * 2.75, y); if (j < 6) hueco(L.s, 41.2 + j * 3.2, y) })
      veces(9, j => { hueco(L.o, 1.6 + j * 2.1, y); hueco(L.e, 1.6 + j * 2.1, y) })
      veces(18, j => hueco(L.n, 2.2 + j * 3.27, y))
    })
    const alto = u.lienzo('liso', [[-W + 0.8, 5], [W - 0.8, 5]]), aO = u.lienzo('liso', [[-W + 0.8, F - 0.6], [-W + 0.8, 5]])
    for (const a of [1.4, 4, 43.5, 47, 50.5, 54]) hueco(alto, a, T + 1.6)
    veces(7, j => hueco(aO, 1.3 + j * 2, T + 1.6))
    u.vidrio.caja(16, 0.2, T + 1, A - 0.2, -14.6, -4.85, '#3f5257')
    m.caja(17.4, 5, A - 0.35, A - 0.15, -14.6, -2.6, TOLDO)
    for (const x of [-23, -17.4, -11.8, -6.4]) m.caja(0.12, 0.12, T + 0.9, A - 0.3, x, -0.4, '#55595b')
    m.caja(W * 2 - 0.4, 0.06, T + 1.5, T + 1.56, 0, -0.1, '#8b8f90')
    // Cuerpo central: portada, tres terrazas voladas de ladrillo, paño liso y caja de ladrillo arriba
    const x0 = -5.6, x1 = 9.6, xc = (x0 + x1) / 2, w = x1 - x0, V = 4
    m.caja(w, 6, T, A + 0.7, xc, -3, '#f4f4f1').caja(w + 6, 9, A + 0.7, A + 3, xc - 3, -4.6, LAD).caja(w + 5, 8, A + 2.96, A + 3.04, xc - 3, -4.6, '#8a5a50')
    veces(3, i => {
      const y = B + i * P
      m.caja(w, V, y - 0.35, y + 0.15, xc, V / 2, '#f0efeb').caja(w + 0.1, 0.25, y + 0.15, y + 1.2, xc, V - 0.1, LAD)
      for (const x of [x0, x1]) m.caja(0.25, V, y + 0.15, y + 1.2, x, V / 2, LAD)
      u.vidrio.caja(w - 0.6, 0.2, y + 0.15, y + P - 0.35, xc, 0.4, '#3a4a50')
      for (const x of [x0 + 0.3, xc, x1 - 0.3]) m.caja(0.22, 0.22, y + 0.15, y + P - 0.35, x, V - 0.5, '#ecebe7')
    })
    m.caja(w + 0.8, V + 0.8, T - 0.6, T - 0.42, xc, V / 2 + 0.2, TOLDO)
    for (const x of [x0 + 0.7, x1 - 0.7]) m.caja(1.4, V + 0.4, -3, B - 0.35, x, V / 2 + 0.1, LAD)
    m.caja(w - 2, 0.3, B - 1.7, B - 0.36, xc, V + 0.2, '#f0efeb')
    u.vidrio.caja(w - 2.8, 0.2, -0.5, B - 0.4, xc, 1.2, '#2f3d43')
    // Base de ladrillo con huecos y marquesina del ala oriente
    for (const x of [14, 18.5, 23, 27.5]) u.vidrio.caja(2.6, 0.12, 0.6, 3, x, 0.08, '#44555b')
    for (const x of [-26, -21, -16, -11]) u.vidrio.caja(2.2, 0.12, 1, 2.8, x, 0.08, '#44555b')
    for (const x of [-24, -18.6, -13, 13, 17, 21.5, 26]) m.prisma(0.45, 7, 0, 7.5 + x % 3 * 0.4, x, 2.6, '#5b6f4a', 0.05)
    m.prisma(0.12, 5, A, A + 13, 4, -14, '#6f7476', 0.05)
  })
  // Anexo de techo rojo hacia los silos
  const b = t.suelo(-471, 575)
  caja(t.liso, -475.6, 568.5, -466.4, 588, b - 3, b + 5, '#efeeea'); caja(t.liso, -475.2, 568.9, -466.6, 587.6, b + 5, b + 5.06, '#84504a'); caja(t.liso, -475.7, 568.4, -466.3, 568.6, b - 3, b + 5.4, LAD)
  caja(t.vidrio, -473, 568.24, -468.6, 568.38, b + 0.2, b + 3, '#3f5257')
  for (const y of [572, 575, 578]) caja(t.liso, -475.72, y - 0.6, -475.6, y + 0.6, b + 1.6, b + 3, VID)
  // Bodega de piedra a dos aguas
  t.aparte(-460.4, 560.9, 177.7, u => {
    const W = 9.8, D = 5.35, al = 5.3, cu = 8.5, PIE = '#cbb299', cont: Punto[] = rect(-W, -D, W, D)
    lados(cont).forEach((l, i) => {
      const c = u.lienzo('tosco', l), k = u.lienzo('cantera', l), L = c.largo, li = u.lienzo('liso', l)
      c.bloque(0, L, -3, al, -0.5, 0, PIE)
      if (i % 2) {
        c.pon(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [L, 0], [L / 2, cu - al]].map(q => new THREE.Vector2(...q as Punto))), { depth: 0.5, bevelEnabled: false }), PIE, 0, al, -0.5)
        for (const [a, y] of [[2.6, 1.4], [8, 1.4], [L / 2, 5]]) { k.bloque(a - 0.62, a + 0.62, y - 0.15, y + 1.5, 0, 0.08, '#d8c5b0'); li.bloque(a - 0.42, a + 0.42, y, y + 1.3, 0.08, 0.1, '#4b5054') }
      } else for (const [a, puerta] of [[2.4, 0], [6.4, 1], [9.9, 0], [13.2, 1], [17, 0]]) { const w = puerta ? 1.5 : 1, y = puerta ? 0 : 1.4, h = puerta ? 3 : 1.4; k.bloque(a - w / 2 - 0.2, a + w / 2 + 0.2, y - 0.1, y + h + 0.22, 0, 0.08, '#d8c5b0'); li.bloque(a - w / 2, a + w / 2, y, y + h, 0.08, 0.11, puerta ? '#6f7f78' : '#4b5054') }
    })
    for (const s of [-1, 1]) {
      caras(u.liso, TEJA, null, [[-W - 0.4, s * (D + 0.5), al - 0.25], [W + 0.4, s * (D + 0.5), al - 0.25], [W + 0.4, 0, cu + 0.1], [-W - 0.4, 0, cu + 0.1]])
      veces(26, i => { const x = -W + 0.2 + i * 0.77; viga(u.liso, [x, s * (D + 0.5), al - 0.2], [x, 0, cu + 0.15], 0.18, 0.09, '#98624c') })
      for (const x of [-W - 0.3, W + 0.3]) viga(u.liso, [x, s * (D + 0.5), al - 0.16], [x, 0, cu + 0.2], 0.4, 0.16, '#c98d6d')
    }
    u.liso.caja(W * 2 + 0.6, 0.45, cu + 0.05, cu + 0.3, 0, 0, '#c98d6d')
    const solar: P3[] = [[1, -3.6, 0], [4.6, -3.6, 0], [4.6, -1.4, 0], [1, -1.4, 0]].map(([x, y]) => [x, y, cu + 0.3 - Math.abs(y) / (D + 0.5) * (cu - al + 0.35)])
    caras(u.liso, '#4a5a6e', null, solar)
    u.liso.caja(5.2, 0.12, 4.1, 4.75, 2.2, D + 0.12, '#a83a3c')
  })
}

// ── Domo Bicentenario ─────────────────────────────────────────────

/** Cubierta plegada: 14 costillas bajan de la cima a otras tantas puntas en el suelo y siete anillos las unen; al poniente se alarga en una cola con la boca de acceso. Nudos medidos sobre dos fotos aéreas. */
function domo(t: Taller) {
  const C: Punto = [485.3, 3123], b = t.suelo(...C), m = t.muro, r = azar(2010), PIEL = ['#ffffff', '#e3e9ed', '#f3f6f8', '#eaeff2', '#fbfcfd'], PANEL = '#c3c6c7', CONC = '#bbbab6', SOMBRA = '#2f3236'
  const S = [0.16, 0.3, 0.45, 0.58, 0.7, 0.8], Z = [29.3, 27.6, 24.5, 20.5, 16, 10.7]
  const PUNTAS: Punto[] = [[450.8, 3174.3], [471.3, 3176.3], [494.8, 3175.4], [515, 3167.4], [530.6, 3154.5], [537.8, 3133.5], [539, 3109], [528.9, 3085.8], [510.8, 3071.8], [488, 3068.2], [466.8, 3070], [451, 3075.3], [435.6, 3090.2], [421.8, 3109.4]]
  // Aberturas entre puntas: la primera sale del costado norte de la cola
  const HUECOS: P3[] = [[438.7, 3164.9, 11], [462.6, 3168.6, 9.2], [480.6, 3169.6, 8.8], [499, 3165, 8.6], [519.4, 3153, 8.4], [526.6, 3141, 8.2], [530, 3122, 7.9], [524.4, 3100.6, 7.6], [513, 3088.4, 8], [497, 3078.6, 8.4], [478, 3074.6, 8.8], [460.8, 3080.6, 8.2], [447.2, 3089.8, 8.6], [437.4, 3104.6, 8]]
  const z = (q: P3): P3 => [q[0], q[1], q[2] + b], pie = (p: Punto): P3 => [...p, t.suelo(...p) - 0.4], mezcla = (p: Punto, s: number): Punto => [C[0] + (p[0] - C[0]) * s, C[1] + (p[1] - C[1]) * s]
  const costilla = (p: Punto, zs = Z) => S.map((s, i): P3 => z([...mezcla(p, s), zs[i]]))
  const cola = ([[477, 3129, 29], [467, 3136, 26.6], [453, 3141.5, 24], [441, 3144, 21.5], [430, 3146, 18.7], [420.5, 3147.5, 16.2]] as P3[]).map(z), boca = ([[475.3, 3125.3, 29], [465, 3127.5, 26.9], [454, 3129, 24.2], [444.5, 3130, 21.2], [435, 3130.3, 17.7], [425, 3131, 15.2]] as P3[]).map(z)
  const R = [cola, costilla([438.7, 3164.9], [29.4, 27.8, 25.6, 23, 20.3, 17.4]), ...PUNTAS.map((p, i) => costilla(p, i === 13 ? [29.2, 27.4, 25.4, 23, 19.2, 13.7] : Z)), boca], H = HUECOS.map(z), P = PUNTAS.map(pie), n = R.length
  const cima = z([C[0], C[1], 33.4]), dentro = z([C[0] - 8, C[1], 2])
  // Los nudos alternos sobresalen: las diagonales quedan en arista y la piel se lee en rombos, como en la foto
  R.forEach((c, i) => { for (let k = 0; k < 5; k++) c[k][2] += (i + k) % 2 ? -0.35 : 0.55 })
  const pano = (...q: P3[]) => { for (let i = 1; i < q.length - 1; i++) caras(t.liso, PIEL[Math.floor(r() * 5)], dentro, [q[0], q[i], q[i + 1]]) }
  for (let i = 0; i < n; i++) {
    const A = R[i], B = R[(i + 1) % n]
    pano(cima, A[0], B[0])
    for (let k = 0; k < 5; k++) {
      if (k === 4 && i === n - 2) continue // sobre la boca lleva un nudo más
      const par = (i + k) % 2 === 0, claro = k < 2 && i % 2 === 0
      if (claro) {
        // Triángulos translúcidos, con la ranura oscura del borde levantado
        const T3: P3[] = par ? [A[k], A[k + 1], B[k + 1]] : [A[k], B[k], A[k + 1]]
        caras(t.liso, '#d3dfe5', dentro, T3); viga(t.liso, T3[1], T3[2], 0.3, 0.3, '#6d7478')
        pano(...(par ? [A[k], B[k + 1], B[k]] : [B[k], A[k + 1], B[k + 1]]))
      } else if (par) pano(A[k], A[k + 1], B[k + 1], B[k])
      else pano(A[k + 1], B[k + 1], B[k], A[k])
    }
  }
  // Juntas de las costillas y los anillos
  const junta = (p: P3, q: P3) => viga(t.liso, p, q, 0.16, 0.16, '#e2e7ea')
  R.forEach((c, i) => c.forEach((q, k) => { junta(k ? c[k - 1] : cima, q); if (i !== n - 2 || k < 4) junta(q, R[(i + 1) % n][k]) }))
  // Puntas: dos paños por delante y dos de panel gris hacia adentro
  for (let i = 0; i < 14; i++) {
    const K = R[i + 2][5], izq = H[i], der = H[i + 1]
    pano(K, izq, P[i])
    if (!der) continue
    pano(K, P[i], der); pano(K, der, R[i + 3][5])
    const F = pie(mezcla(PUNTAS[i], 0.87))
    caras(m, PANEL, null, [P[i], F, izq], [P[i], F, der])
  }
  // Cola y labio de la boca
  const [W5, M4, M5, K4, K5] = [cola[5], boca[4], boca[5], R[15][4], R[15][5]], A1 = z([412.3, 3145.6, 13.8]), A3 = z([431.4, 3124.8, 15.2]), sur = z([406.8, 3149.4, 11.8]), norte = z([410.5, 3158.9, 10.9]), L0 = z([408.4, 3145.6, 9.2]), L1 = z([419.2, 3128.5, 9.6]), L2 = z([425.4, 3115.4, 8.2]), PW = pie([408.2, 3154.6])
  pano(W5, norte, H[0]); pano(W5, H[0], R[1][5]); pano(R[1][5], H[0], R[2][5])
  pano(W5, A1, M5); pano(W5, sur, A1); pano(W5, norte, sur); pano(norte, PW, sur)
  pano(A1, sur, L0); pano(A1, L0, L1); pano(A1, L1, M5); pano(M5, L1, L2); pano(M5, L2, A3); pano(A3, L2, K5)
  pano(M4, M5, A3); pano(M4, A3, K4); pano(K4, A3, K5); pano(K5, L2, P[13])
  // Acceso: plafones plegados de concreto, un pilar en cuña y cancelería al fondo
  const hacia = (q: P3, f: number, a = 0, alto = q[2]): P3 => [q[0] + 0.87 * f - 0.47 * a, q[1] + 0.49 * f + 0.88 * a, alto], g = (q: P3): P3 => pie([q[0], q[1]]), N = hacia(L1, 7, 0, b + 5.4), TI = hacia(L1, 10, 7.5, b + 5), TD = hacia(L1, 10, -7.5, b + 5.2), BI = g(hacia(L1, 11, 3.6)), BD = g(hacia(L1, 11, -3.2)), IZ = g(hacia(L0, 7, -1)), DE = g(hacia(L2, 6, 1)), G0 = g([417.5, 3117, 0])
  const conc = (k: string, ...q: P3[]) => caras(m, k, null, q)
  conc('#c4c3bf', L0, L1, N); conc('#b0afab', L1, L2, N); conc(CONC, L0, N, TI); conc('#c0bfbb', L2, TD, N); conc('#b6b5b1', N, TI, BI); conc('#c8c7c3', N, BI, BD); conc('#adaca8', N, BD, TD)
  conc(CONC, L0, sur, PW); conc('#c2c1bd', L0, PW, IZ); conc('#b2b1ad', L0, IZ, TI); conc(CONC, L2, P[13], G0); conc('#c2c1bd', L2, G0, DE); conc('#b2b1ad', L2, DE, TD)
  for (const [p, q] of [[hacia(L0, 9, -2), hacia(L1, 13, 0)], [hacia(L1, 13, 0), hacia(L2, 9, 1)]]) t.lienzo('vidrio', [[p[0], p[1]], [q[0], q[1]]]).bloque(0, Math.hypot(q[0] - p[0], q[1] - p[1]), b - 1, b + 5.2, -0.1, 0.1, '#3a474d')
  // Penumbra del interior
  const fondo = [...R.slice(2, 16).map(c => mezcla([c[5][0], c[5][1]], 0.97)), ...([[438, 3119], [433, 3133], [424, 3146], [440, 3157]] as Punto[])]
  lados(fondo).forEach(l => t.lienzo('liso', l).bloque(0, Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), b - 2, b + 8.6, -0.2, 0, SOMBRA))
  // Andador de concreto, jardineras de tezontle y reja perimetral
  const orilla: Punto[] = [[398, 3166], [434, 3180], ...PUNTAS.map(p => mezcla(p, 1.16)), [398, 3096], [388, 3128]]
  manto(t, orilla, '#b7b2a8', 0.1, [], 16)
  for (const c of [[[392, 3131], [401, 3118], [406, 3121], [399, 3135]], [[403, 3108], [410, 3101], [415, 3104], [410, 3113]], [[402, 3160], [414, 3166], [430, 3169], [429, 3174], [401, 3163]]] as Punto[][]) manto(t, c, '#8d5a4c', 0.2)
  lados(orilla).forEach(([p, q]) => { if (Math.max(p[0], q[0]) > 399) barandal(t.liso, [...p, t.suelo(...p)], [...q, t.suelo(...q)], 2, '#5b6063', 3, 0.07) })
  m.prisma(0.1, 5, b + 33, b + 37, C[0], -C[1], '#8d9194', 0.03)
}

// ── Pabellón Don Vasco ────────────────────────────────────────────

function donVasco(t: Taller) {
  const C: Punto = [1035, 2740], R = 34.6, b = Math.min(...[0, 90, 180, 270].map(a => t.suelo(...polar(C, R, a)))) + 0.1, m = t.liso, MAG = '#8f435a', H = 12.8, BL = '#f3f1ec', N = 36
  // Muro anular: 36 crujías con pilastras magenta y un arco por crujía
  veces(N, i => {
    const az = i * 360 / N, l: Lado = [polar(C, R, az + 360 / N), polar(C, R, az)], c = t.lienzo('liso', l), v = t.lienzo('vidrio', l), L = c.largo, a = L / 2
    c.bloque(0, L, b - 3, b + H, -0.5, 0, BL)
    c.bloque(-0.35, 0.35, b - 3, b + H, -0.2, 0.4, MAG).bloque(-0.05, L + 0.05, b + H - 0.75, b + H + 0.1, -0.3, 0.3, MAG).bloque(0, L, b + 10.1, b + 10.55, 0, 0.2, MAG).bloque(0, L, b - 3, b + 0.8, 0, 0.12, MAG)
    const s = new THREE.Shape(), r = 1.75
    s.moveTo(-r, 0).lineTo(-r, 7.6).absarc(0, 7.6, r, Math.PI, 0, true).lineTo(r, 0).closePath()
    v.pon(new THREE.ShapeGeometry(s, 8), '#3a4246', a, b + 0.8, 0.05)
    c.bloque(a - r, a + r, b + 4.1, b + 4.5, 0.05, 0.12, BL)
    c.pon(new THREE.RingGeometry(r, r + 0.22, 10, 1, 0, Math.PI), '#dcd8d0', a, b + 8.4, 0.07)
  })
  // Túneles de acceso rojo terracota
  for (const az of [205, 295, 25, 160]) {
    const p = polar(C, R + 2.6, az), u = t.lienzo('liso', [polar(p, 2.6, az + 90), polar(p, 2.6, az - 90)])
    for (const [x, w] of [[0, 0.5], [4.7, 0.5]]) u.bloque(x, x + w, b - 2, b + 5.4, -3, 1.4, '#a2584a')
    u.bloque(-0.2, 5.4, b + 5.4, b + 5.8, -3, 1.6, BL).bloque(0.5, 4.7, b - 1, b + 5.4, -2.4, -2.3, '#3b3230')
  }
  // Domo de gajos con sus costuras y el anillo de la cima
  const perfil = Array.from({ length: 13 }, (_, i) => { const q = 1 - i / 12; return new THREE.Vector2(Math.max(0.01, q * (R + 0.6)), H + 0.1 + (28 - H) * (1 - q * q) ** 0.9) }), gajo = new THREE.LatheGeometry(perfil, N)
  m.add(gajo, '#f6f5f2', C[0], b, -C[1])
  veces(N / 2, i => perfil.slice(1).forEach((q, j) => { const p = perfil[j], P = (v: THREE.Vector2): P3 => [...polar(C, v.x, i * 20), b + v.y + 0.06]; if (j < 11) viga(m, P(p), P(q), 0.22, 0.1, '#d5d4d0') }))
  m.prisma(3.2, 18, b + 27.7, b + 28.7, C[0], -C[1], '#e2e1dd').add(new THREE.ConeGeometry(3.5, 1, 18), '#f6f5f2', C[0], b + 29.2, -C[1])
  // Paño magenta con el nombre, sobre tres crujías hacia la avenida
  for (const k of [-1, 0, 1]) {
    const az = 250 + k * 10, l: Lado = [polar(C, R + 1, az + 5), polar(C, R + 1, az - 5)], c = t.lienzo('liso', l)
    c.bloque(-0.04, c.largo + 0.04, b + 9.6, b + H + 1.3, -0.8, 0, MAG)
    // Un solo renglón corrido sobre los tres paños
    ;[...'PABELLÓN DON VASCO'].forEach((x, i) => { const s = (i - 8.5) * 0.84 + c.largo * 1.5; if (Math.floor(s / c.largo) === 1 - k) letrero(c, x, s % c.largo, b + 11.3, 0.9, 0.05, '#f6f1ec') })
  }
  // Nave de cañón, abierta por los costados y colgada de armaduras blancas
  t.aparte(1106.5, 2736.6, 98, u => {
    const l = u.liso, W = 17.6, L = 37, S = 11.6, rise = 5.6, AC = '#eceeef', n = 9, arco = (e: number, z: number, k: number): P3 => { const a = Math.PI * k; return [Math.cos(a) * (W + 0.8 - e), -z, S + 0.8 + Math.sin(a) * (rise - e)] }
    const tira = (e: number) => Array.from({ length: 17 }, (_, i) => new THREE.Vector2(Math.cos(Math.PI * i / 16) * (W + 1.4 - e), Math.sin(Math.PI * i / 16) * (rise + 0.3 - e))), piel = new THREE.Shape([...tira(0), ...tira(0.16).reverse()])
    l.add(new THREE.ExtrudeGeometry(piel, { depth: L * 2 + 1, bevelEnabled: false }), '#f4f4f2', 0, S + 0.8, -L - 0.5)
    for (let i = 0; i <= n; i++) {
      const z = -L + i * L * 2 / n, extremo = i === 0 || i === n
      veces(14, k => { viga(l, arco(0.3, z, k / 14), arco(0.3, z, (k + 1) / 14), 0.16, 0.16, AC); if (extremo) { viga(l, arco(1.3, z, k / 14), arco(1.3, z, (k + 1) / 14), 0.16, 0.16, AC); viga(l, arco(k % 2 ? 0.3 : 1.3, z, k / 14), arco(k % 2 ? 1.3 : 0.3, z, (k + 1) / 14), 0.1, 0.1, AC) } })
      for (const s of [-1, 1]) {
        l.caja(0.25, 0.25, S - 0.8, S + 1, s * W, z, AC)
        if (i < n) for (const d of [-1, 1]) viga(l, [s * W, -(z + L / n + d * L / n), S - 0.8], [s * W, -(z + L / n + d * 0.5), -1], 0.42, 0.42, AC)
      }
    }
    // Armadura corrida de cada costado
    for (const s of [-1, 1]) {
      for (const y of [S - 0.8, S + 0.4]) l.caja(0.22, L * 2 + 2, y - 0.1, y + 0.1, s * W, 0, AC)
      veces(54, i => { const z = -L + i * L / 27; viga(l, [s * W, -z, i % 2 ? S - 0.8 : S + 0.4], [s * W, -(z + L / 27), i % 2 ? S + 0.4 : S - 0.8], 0.09, 0.09, AC) })
      // Gradas y malla oscura del interior
      veces(5, i => l.caja(1.6, L * 2 - 10, -1, 1 + i * 0.8, s * (W - 8 + i * 1.6), 0, '#c9c6bf'))
      l.caja(0.06, L * 2 - 8, 4.6, S - 3.6, s * (W - 0.5), 0, '#565a5d')
    }
    l.caja(W * 2 - 1, L * 2, -1.5, 0.06, 0, 0, '#b3a893')
  }, b)
  // Cuerpos bajos a los costados de la nave
  const bajo = (c: Punto[], h: number) => lados(c).forEach(l => { const q = t.lienzo('liso', l); q.bloque(0, q.largo, b - 3, b + h, -0.3, 0, BL).bloque(0, q.largo, b - 3, b + 0.9, 0, 0.08, MAG).bloque(-0.1, q.largo + 0.1, b + h, b + h + 0.18, -0.4, 0.1, MAG); if (q.largo > 12) for (let a = 4; a < q.largo - 3; a += 5.4) arcoCiego(q, a) })
  const arcoCiego = (q: Lienzo, a: number) => arco(q, a, b + 0.9, 1.8, 2.7, '#d9d3c8', '#4a5357')
  for (const [c, h] of [[[[1093.4, 2714.2], [1137, 2706.1], [1138.3, 2714], [1094.6, 2720.4]], 5.6], [[[1073, 2760.4], [1139, 2751.8], [1139.8, 2756.6], [1073.8, 2764.8]], 4.8]] as [Punto[], number][]) { bajo(c, h); t.losa('liso', c, b + h - 0.05, '#a8604f') }
  verja(t, [[976, 2731], [975.4, 2697], [1040, 2694.6], [1088, 2700]], 2.5, 1)
}

// ── Hospital Star Médica ──────────────────────────────────────────

function starMedica(t: Taller) {
  t.aparte(75.4, -2165.6, 124.6, u => {
    const m = u.liso, BL = '#f9f8f4', GR = '#dedbd4', VID = '#769f99', P0 = 5.2, P = 3.52, T = P0 + P * 6, H = 30, X = 44.8
    /** Paño con la retícula de ventanas cuadradas. */
    const pano = (l: Lado, y1: number, ejes: number[], pisos: number[], y0 = -3, extra: number[][] = []) => {
      const c = u.lienzo('liso', l), L = c.largo, vanos = [...pisos.flatMap(k => ejes.map(a => [a, 1.5, P0 + k * P + 0.85, 1.8])), ...extra]
      pared(c, 0, L, y0, y1, BL, vanos)
      for (const [a, w, y, h] of vanos) { u.lienzo('vidrio', l).bloque(a - w / 2, a + w / 2, y, y + h, -0.36, -0.28, VID); c.bloque(a - w / 2, a + w / 2, y + h * 0.2, y + h * 0.2 + 0.07, -0.28, -0.2, '#eceae5') }
      return c
    }
    const serie = (a: number, n: number, d: number) => Array.from({ length: n }, (_, i) => a + i * d), seis = [0, 1, 2, 3, 4, 5]
    // Cuerpo del suroeste: seis pisos de ventanas, ático volado y testero ciego
    const x0 = -X, x1 = -X + 38, F = -21
    const s = pano([[x0, 0], [x1, 0]], H - 1, serie(2, 13, 2.86), seis, -3, serie(3.4, 7, 5.2).map(a => [a, 3.6, 0.4, 3.4]))
    s.bloque(2.2, 38, T + 0.2, H, 0, 0.9, BL).bloque(1.2, 37, P0 - 0.75, P0 - 0.35, 0, 3.4, GR).bloque(1.2, 37, P0 - 0.35, P0 - 0.2, 0, 2.6, '#efece6')
    s.pon(new THREE.CylinderGeometry(0.28, 0.28, 35.8, 8).rotateZ(Math.PI / 2), '#f4f2ed', 19.1, P0 - 0.52, 3.4)
    for (const a of [4, 11, 18, 25, 32]) s.pon(new THREE.CylinderGeometry(0.14, 0.14, P0, 8), '#8f8d88', a, P0 / 2 - 0.6, 3)
    const te = u.lienzo('liso', [[x0, -F], [x0, 0]])
    te.bloque(0, 21, -3, H, -0.4, 0, '#f1efea')
    const estrella = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.95 : 2.4; return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r) }))
    te.pon(new THREE.ExtrudeGeometry(estrella, { depth: 0.25, bevelEnabled: false }), '#27406e', 13.2, 23.6, 0.05)
    pano([[x1, -F], [x0, -F]], H, serie(2.4, 9, 4.1), seis)
    u.lienzo('liso', [[x1, 0], [x1, -F]]).bloque(0, 21, -3, H, -0.4, 0, BL)
    m.caja(37.4, 20.4, H - 1.1, H - 1, (x0 + x1) / 2, F / 2, '#b9b7b2').caja(37.6, 0.3, H - 1, H, (x0 + x1) / 2, F + 0.15, BL).caja(12, 7, H - 1, H + 2, x0 + 20, -12, '#d8d5ce')
    // Volumen de media caña al pie del testero
    const R = 6.4, cz = -10.6, media = Array.from({ length: 13 }, (_, i): Punto => [x0 - 1.6 - Math.sin(Math.PI * i / 12) * R, 10.6 + Math.cos(Math.PI * i / 12) * R])
    const contorno: Punto[] = [[x0 + 0.2, 10.6 - R], [x0 + 0.2, 10.6 + R], ...media]
    lados(contorno).forEach(l => {
      const c = u.lienzo('liso', l), L = c.largo
      if (l[0][0] > x0 && l[1][0] > x0) return
      c.bloque(-0.01, L + 0.01, -3, 15.8, -0.35, 0, BL)
      if (L < 1.8) c.bloque(L / 2 - 0.55, L / 2 + 0.55, 3, 4.3, 0, 0.05, '#4b5f60')
    })
    u.losa('liso', contorno, 15.2, '#b9b7b2')
    m.caja(6.5, 0.45, -3, 17.4, x0 - 3, cz + R, BL)
    // Claro central: una trabe alta de lado a lado y, detrás, los paños sesgados del vestíbulo
    const v0 = x1, v1 = x1 + 14, y0 = 17.6
    u.lienzo('liso', [[v0 - 0.4, 0.15], [v1 + 11, 0.15]]).bloque(0, 25.4, y0, 28.6, -2.6, 0, BL)
    // El volumen de atrás es más bajo a la izquierda: por ahí se ve el cielo bajo la trabe
    for (const [a, b, h] of [[v0, v0 + 8, 13.2], [v0 + 8, v1, 18.6]]) m.caja(b - a, 12, -3, h, (a + b) / 2, -15, BL).caja(b - a - 0.4, 11.6, h, h + 0.06, (a + b) / 2, -15, '#b9b7b2')
    pano([[v0, 9], [v0 + 8, 9]], 13.2, [2.2, 5.6], [0, 1], -3, [[4, 6.5, 0.3, 3.6]])
    pano([[v0 + 8, 9], [v1 + 0.1, 0.3]], y0 + 0.2, [2.4], [2, 3], -3, [[5.4, 7.8, P0 + 0.5, 1.7], [5.4, 7.8, P0 + 3.6, 1.7]])
    // Pabellón de vidrio con velaria
    u.vidrio.caja(8, 4.6, -0.5, 4.2, v0 + 5.2, -3.4, '#7fa8a0')
    const pico: P3 = [v0 + 5.6, -0.6, 6.4], lona: P3[] = [[v0 + 0.2, 1.6, 4.4], [v0 + 11.6, 2, 3.4], [v0 + 10.6, 7.4, 4.8], [v0 + 0.8, 7.2, 4.8]]
    lona.forEach((q, i) => caras(m, '#d9d5ca', null, [pico, q, lona[(i + 1) % 4]]))
    m.prisma(0.12, 8, -0.5, 6.7, pico[0], 0.6, '#d5d6d6')
    // Cuerpo del noreste, que remata girado
    const B: Punto[] = [[v1, 0], [44.8, 0], [49.4, -3.8], [62.4, 11.4], [39, 31], [30.2, 20.8], [v1, 20.8]], HB = 27
    lados(B).forEach(l => {
      const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1])
      if (L > 30 && l[0][1] === 0) pano(l, HB, serie(14.2, 8, 2.9), seis, -3, [[6, 9, 0.3, 3.9], [18, 8, 0.3, 3.6], [30, 8, 0.3, 3.6]])
      else pano(l, HB, L < 8 ? [L / 2] : serie(2.6, Math.floor((L - 2) / 3.4), 3.4), seis)
    })
    u.losa('liso', B, HB - 0.7, '#b9b7b2')
    m.caja(9, 6, HB - 0.8, HB + 2.2, 34, -14, '#d8d5ce')
    u.lienzo('liso', [[v1, 0], [44.8, 0]]).bloque(1, 37, P0 - 0.75, P0 - 0.4, 0, 2.2, GR)
  })
}

// ── Colegio de Morelia (antes Poliforum) ──────────────────────────

/** Tira continua de sección rectangular que sigue una curva; `sale` es la normal hacia afuera en cada punto. */
function cinta(m: Modelo, p: P3[], sale: Punto[], fondo: number, alto: number, color: string) {
  const pos: number[] = [], e = (i: number, f: number, h: number) => [p[i][0] + sale[i][0] * f, p[i][2] + h, -(p[i][1] + sale[i][1] * f)]
  const quad = (a: number[], b: number[], c: number[], d: number[]) => pos.push(...a, ...b, ...c, ...a, ...c, ...d)
  for (let i = 0; i < p.length - 1; i++) {
    const j = i + 1
    quad(e(i, fondo, 0), e(j, fondo, 0), e(j, fondo, alto), e(i, fondo, alto)); quad(e(j, 0, 0), e(i, 0, 0), e(i, 0, alto), e(j, 0, alto))
    quad(e(i, fondo, alto), e(j, fondo, alto), e(j, 0, alto), e(i, 0, alto)); quad(e(i, 0, 0), e(j, 0, 0), e(j, fondo, 0), e(i, fondo, 0))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)).computeVertexNormals()
  return m.add(g, color)
}
function colegio(t: Taller) {
  const m = t.liso, CONC = '#b9b3a6', LAMA = '#d8d3c8', ACERO = '#6d7073', b = Math.max(t.suelo(-514, 2232), t.suelo(-530, 2262), t.suelo(-508, 2210)) + 0.1, H = 10.6
  // Frente ondulado, de sur a norte
  const eje = new THREE.CatmullRomCurve3(([[-506, 2199.5], [-505.6, 2210], [-505.4, 2222], [-510, 2231.5], [-518, 2236.5], [-522, 2245.5], [-523.4, 2256], [-531, 2264.5], [-539, 2272.5], [-541, 2284], [-539.5, 2291.5], [-545, 2296.4]] as Punto[]).map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal')
  const M = 56, pts = eje.getSpacedPoints(M).map((v): Punto => [v.x, v.z]), nor = pts.map((_, i): Punto => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(M, i + 1)], d = Math.hypot(c[0] - a[0], c[1] - a[1]); return [(c[1] - a[1]) / d, -(c[0] - a[0]) / d] })
  const fuera = (i: number, f: number): Punto => [pts[i][0] + nor[i][0] * f, pts[i][1] + nor[i][1] * f], i0 = 5
  // Cuerpo: vidrio oscuro remetido, faja alta de concreto y costados ciegos
  const planta: Punto[] = [...pts.slice(i0).map((_, k) => fuera(k + i0, -1.4)), [-568.3, 2290.4], [-534.9, 2203.5], fuera(i0, -4)]
  const n = M - i0
  lados(planta).forEach(l => {
    const largo = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1])
    if (largo < 4) t.lienzo('vidrio', l).bloque(-0.02, largo + 0.02, b - 3, b + 7.6, -0.2, 0, '#3f4a50')
    else {
      const c = t.lienzo('muro', l)
      c.bloque(0, largo, b - 4, b + H, -0.5, 0, CONC)
      if (largo > 40) for (let a = 7; a < largo - 5; a += 8.5) t.lienzo('vidrio', l).bloque(a - 2.6, a + 2.6, b + 5.4, b + 7.4, 0, 0.05, '#4d5a60')
    }
  })
  t.losa('liso', planta, b + H - 0.5, '#bdb9b0')
  const tramo = (f: number, z: number) => pts.slice(i0).map((_, k): P3 => [...fuera(k + i0, f), b + z])
  cinta(t.muro, tramo(-1.8, 7.3), nor.slice(i0), 1.5, H - 7.3, CONC)
  for (let k = 0; k < n; k += 5) { const [x, y] = fuera(k + i0 + 1, -0.8); m.prisma(0.36, 12, b - 3, b + 7.4, x, -y, '#cfcbc2') }
  caja(m, -555, 2243.5, -544.4, 2262, b + H - 0.6, b + 16.4, '#efeeea'); caja(m, -551, 2262, -540, 2272, b + H - 0.6, b + 13.4, '#dddad3')
  m.prisma(0.14, 4, b + 16, b + 25, -546, -2258, '#a9aaa8', 0.05)
  // Celosía de lamas: se abre hacia arriba en la punta sur y se mete en el norte
  const L = 17, sesgo = (i: number) => 2.4 - 4 * i / M, sale = (i: number, k: number) => 1.5 + sesgo(i) * (k / (L - 1) - 0.4)
  veces(L, k => {
    // Las de abajo empiezan más al norte y dejan la punta en vuelo
    const desde = Math.max(0, Math.round(4 - k * 0.3))
    cinta(m, pts.slice(desde).map((_, i): P3 => [...fuera(i + desde, sale(i + desde, k)), b + 0.5 + k * 0.69]), nor.slice(desde), 0.36, 0.15, LAMA)
  })
  for (let i = 0; i <= M; i += 4) {
    const p = (k: number, d = -0.16): P3 => [...fuera(i, sale(i, k) + d), b + 0.5 + k * 0.69]
    viga(m, [...fuera(i, sale(i, 0) - 0.16), b - 1], p(16.6), 0.22, 0.4, ACERO)
    if (i % 8 === 0 && i > i0) viga(m, p(13), [...fuera(i, -0.3), b + 9.4], 0.12, 0.12, ACERO)
  }
  // Patio hundido junto al extremo norte, dentro de su pretil curvo
  const pretil = new THREE.CatmullRomCurve3(([[-528, 2263.5], [-525.6, 2267.5], [-528.6, 2273], [-532, 2279], [-531.5, 2287], [-533.5, 2296]] as Punto[]).map(p => new THREE.Vector3(p[0], 0, p[1]))).getSpacedPoints(18).map((v): P3 => [v.x, v.z, t.suelo(v.x, v.z) - 0.6])
  cinta(t.muro, pretil, pretil.map((_, i) => { const a = pretil[Math.max(0, i - 1)], c = pretil[Math.min(18, i + 1)], d = Math.hypot(c[0] - a[0], c[1] - a[1]); return [(c[1] - a[1]) / d, -(c[0] - a[0]) / d] }), 0.45, 1.75, '#c9c4b8')
  manto(t, [...pretil.map((p): Punto => [p[0], p[1]]), ...pts.slice(30, 54).reverse()], '#77736b', 0.06, [], 8)
  // Muro bajo y jardineras hacia la avenida
  const orilla = pts.slice(2, 32).map((_, i): P3 => { const q = fuera(i + 2, 5.2); return [...q, t.suelo(...q) - 0.5] })
  cinta(t.muro, orilla, nor.slice(2, 32), 0.3, 1.3, '#c4bfb3')
  for (const i of [9, 16, 23]) palma(m, fuera(i, 3.8)[0], t.suelo(...fuera(i, 3.8)), -fuera(i, 3.8)[1], 3.2)
}

// ── Mercado Independencia ─────────────────────────────────────────

function mercado(t: Taller) {
  const y = Math.max(t.suelo(368, -700), t.suelo(444, -702), t.suelo(406, -700)) + 0.05
  manto(t, [[318.8, -691], [318.8, -701.6], [464.4, -719.2], [464.4, -604], [446, -604], [446, -691]], '#b9ada3', 0.12)
  // Ejes propios: el frente de bóvedas mira a la calle del sur
  t.aparte(406, -700.6, 181.9, u => {
    const m = u.liso, CAN = '#cdb0a3', FILO = '#eceae4', H = 6.2, N = 12, W = 76 / N, X = -38, F = -59.5, vuelta = (e: number, r: number) => Array.from({ length: 13 }, (_, i) => { const k = i / 12 * 2 - 1; return new THREE.Vector2(k * (W / 2 - 0.12 - e), (1 - k * k) ** 0.78 * (r - e)) })
    // Muro ciego de placas de cantera, con bajadas de agua y faroles
    const caja4 = lados(rect(X, 0, -X, -F)), azarPlaca = azar(41)
    caja4.forEach((l, i) => {
      const c = u.lienzo('liso', l), L = c.largo, frente = i === 0 || i === 2, paso = frente ? W : L / 9, n = Math.round(L / 1.58)
      c.bloque(0, L, -3, H, -0.45, 0, '#a98f84').bloque(0, L, -3, 0.4, 0, 0.08, '#8d7a72')
      veces(n, j => veces(7, k => c.pon(new THREE.PlaneGeometry(L / n - 0.035, 0.8), ['#e0c4b5', '#d8bbac', '#e4cabc', '#d3b4a5'][Math.floor(azarPlaca() * 4)], (j + 0.5) * L / n, 0.81 + k * 0.83, 0.03)))
      for (let a = paso * 2; a < L - 1; a += paso * 2) {
        c.bloque(a - 0.07, a + 0.07, 0, H + 0.2, 0.035, 0.16, '#3d3a3a')
        const f = a - paso
        c.bloque(f - 0.03, f + 0.03, 5.2, 5.75, 0.035, 0.1, '#33383a').bloque(f - 0.03, f + 0.03, 5.66, 5.72, 0.05, 0.6, '#33383a').pon(new THREE.CylinderGeometry(0.2, 0.12, 0.5, 6), '#dfe3dc', f, 5.28, 0.58).pon(new THREE.ConeGeometry(0.26, 0.22, 6), '#33383a', f, 5.64, 0.58)
      }
      // Accesos con marquesina
      for (const e of i === 0 ? [L * 0.71] : i === 2 ? [] : [L / 2]) {
        u.lienzo('vidrio', l).bloque(e - 2.6, e + 2.6, 0, 3.3, 0.04, 0.09, '#2c3032')
        c.bloque(e - 3, e - 2.6, 0, 3.7, 0, 0.3, FILO).bloque(e + 2.6, e + 3, 0, 3.7, 0, 0.3, FILO).bloque(e - 3.4, e + 3.4, 3.5, 3.85, 0, 1.6, FILO)
      }
    })
    u.losa('liso', rect(X + 0.3, 0.3, -X - 0.3, -F - 0.3), H - 0.1, '#cfccc5')
    // Bóvedas rebajadas; las parte en dos la nave alta
    const tramo = (x: number, z0: number, z1: number, caras: number[]) => {
      const s = new THREE.Shape([...vuelta(0, 1.62), ...vuelta(0.26, 1.62).reverse()]), g = new THREE.Shape(vuelta(0.26, 1.62))
      m.add(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }), FILO, x, H + 0.25, z0).caja(0.5, z1 - z0, H - 0.1, H + 0.6, x - W / 2, (z0 + z1) / 2, FILO)
      for (const d of caras) {
        const z = d > 0 ? z1 - 0.55 : z0 + 0.55, cel = (w: number, h: number, a: number, b: number) => m.add(new THREE.PlaneGeometry(w, h).rotateY(d > 0 ? 0 : Math.PI), '#a0685c', x + a, b, z + d * 0.06)
        m.add(new THREE.ShapeGeometry(g).rotateY(d > 0 ? 0 : Math.PI), '#4a2a26', x, H + 0.25, z).caja(W - 0.3, 0.5, H - 0.1, H + 0.3, x, z, '#8d5a4e')
        // Celosía de barro: hiladas y juntas verticales recortadas por el arco
        for (let k = 1; k < 6; k++) { const q = k * 0.22, w = 2 * (W / 2 - 0.4) * Math.sqrt(Math.max(0, 1 - (q / 1.36) ** 1.28)); cel(w, 0.1, 0, H + 0.25 + q) }
        for (let a = -2.7; a < 2.75; a += 0.27) { const h = 1.36 * (1 - (a / (W / 2 - 0.38)) ** 2) ** 0.78; cel(0.1, h, a, H + 0.25 + h / 2) }
      }
    }
    veces(N, i => {
      const x = X + (i + 0.5) * W
      if (i < 9) { tramo(x, -23, 0.3, [1]); tramo(x, F - 0.3, -37, [-1]) } else tramo(x, F - 0.3, 0.3, [1, -1])
    })
    m.caja(0.5, 0.3 - F, H - 0.1, H + 0.6, -X, F / 2, FILO)
    // Nave alta con ventanería corrida y bóveda de oriente a poniente
    const n0 = X + 0.2, n1 = X + 9 * W - 0.2, nx = (n0 + n1) / 2, L = n1 - n0
    m.caja(L, 13.4, H - 0.2, 9.6, nx, -30, FILO).caja(L, 13.4, 11.2, 11.7, nx, -30, FILO)
    u.vidrio.caja(L - 0.3, 13, 9.5, 11.3, nx, -30, '#50626a')
    for (let k = 0; k <= 18; k++) for (const z of [-23.35, -36.65]) m.caja(0.3, 0.3, 9.5, 11.3, n0 + 0.15 + k * (L - 0.3) / 18, z, FILO)
    const lomo = Array.from({ length: 15 }, (_, i) => { const k = i / 14 * 2 - 1; return new THREE.Vector2(k * 7, (1 - k * k) ** 0.8 * 2.8) })
    m.add(new THREE.ExtrudeGeometry(new THREE.Shape(lomo), { depth: L + 0.6, bevelEnabled: false }).rotateY(Math.PI / 2), '#e4e2dc', n0 - 0.3, 11.65, -30)
    // Ala del poniente alrededor de un patio, y su crujía baja hacia la calle
    const ala: Punto[] = rect(-80, 5, X - 0.05, 60), patio = rect(-77.5, 30, -59, 41)
    lados(ala).forEach((l, i) => {
      if (i === 1) return
      const c = u.lienzo('cantera', l), Q = c.largo
      c.bloque(0, Q, -3, 8.6, -0.4, 0, CAN).bloque(-0.1, Q + 0.1, 8.6, 8.95, -0.5, 0.12, FILO).bloque(0, Q, -3, 0.7, 0, 0.06, '#8d7a72')
      veces(Math.floor(Q / 6), k => { const a = (k + 0.5) * Q / Math.floor(Q / 6); u.lienzo('vidrio', l).bloque(a - 2, a + 2, 6.4, 7.8, 0, 0.05, '#4c5a60'); c.bloque(a - 2.15, a + 2.15, 6.2, 6.4, 0, 0.14, FILO) })
    })
    lados(patio, true).forEach(l => { const c = u.lienzo('liso', l); c.bloque(0, c.largo, -1, 8.9, -0.3, 0, '#d9cbbd') })
    u.losa('liso', ala, 8.3, '#c9c4bb', [patio])
    veces(5, i => m.caja(1.6, 14, 8.3, 9.1, -72 + i * 6.4, -17, '#dfe2e0').caja(1.6, 12, 8.3, 9.1, -72 + i * 6.4, -51, '#dfe2e0'))
    m.caja(12.4, 56, -3, 4.6, -86.2, -33, '#cfae9e').caja(12.7, 56.3, 4.6, 4.85, -86.2, -33, FILO)
    veces(12, i => m.caja(0.12, 3.4, 0, 3, -92.44, -7.6 - i * 4.6, i % 3 ? '#7f8a90' : '#5a6468'))
    // Estacionamiento nuevo de dos plataformas al norte
    const E = rect(-50, 62.5, 50, 98), CO = '#c6c3bc'
    for (const [q, c] of [[2.9, 0], [5.9, 1]]) {
      u.losa('muro', E, q + 0.02, c ? '#8f8f8d' : '#a5a39e'); m.caja(100, 35.5, q - 0.42, q, 0, -80.25, CO)
      lados(E).forEach(l => { const z = u.lienzo('muro', l); z.bloque(0, z.largo, q - 0.4, q + 0.95, -0.2, 0.03, CO) })
    }
    for (let i = 0; i <= 10; i++) for (const z of [-63, -74.7, -86.3, -97.5]) m.caja(0.5, 0.5, -2, 5.6, Math.max(-49.6, Math.min(49.6, -50 + i * 10)), z, '#b5b2ab')
    for (const z of [-65.5, -74, -80, -88.5]) veces(31, i => { if (i * 2.6 < 78) m.caja(0.1, 4.6, 5.93, 5.96, -44 + i * 2.6, z, '#eeeeea') })
    // Autos en la azotea
    const suerte = azar(77)
    for (const z of [-65.5, -74, -80, -88.5]) veces(29, i => {
      if (suerte() < 0.45) return
      const x = -42.7 + i * 2.6, col = ['#e8e8e6', '#8f9497', '#33373a', '#7c3f3d', '#4b6078', '#c8c4ba'][Math.floor(suerte() * 6)]
      m.caja(1.75, 4.2, 6.2, 6.85, x, z, col).caja(1.5, 2.1, 6.85, 7.4, x, z - 0.1, '#2e3438').caja(1.4, 1.7, 7.4, 7.46, x, z - 0.1, col)
    })
    m.caja(9, 6, -3, 8.7, 43.5, -84, CAN).caja(9.3, 6.3, 8.7, 9, 43.5, -84, FILO)
    // Puestos de lámina y lona: pegados al muro, una segunda fila con pasillo al sur y otra al oriente
    const lonas = ['#d8d9d6', '#8093a3', '#c9c3b4', '#a07a74', '#aab0b2', '#8d9a8c'], tono = () => lonas[Math.floor(suerte() * 6)]
    // `a` corre a lo largo de la fila; `f` va de la espalda del puesto (0) a su frente
    const puesto = (en: (a: number, f: number) => [number, number], gira: boolean) => {
      const caja2 = (a: number, w: number, f: number, d: number, y0: number, y1: number, c: string) => { const [x, z] = en(a, f); m.caja(gira ? d : w, gira ? w : d, y0, y1, x, z, c) }, h = 2.75 + suerte() * 0.4
      for (const f of [0.3, 2.3]) for (const a of [-1.5, 1.5]) caja2(a, 0.07, f, 0.07, -0.5, f > 1 ? h - 0.4 : h, '#6d5a52')
      const q = ([[-1.65, 0.15, h + 0.05], [1.65, 0.15, h + 0.05], [1.65, 2.6, h - 0.43], [-1.65, 2.6, h - 0.43]] as P3[]).map(([a, f, y]): P3 => { const [x, z] = en(a, f); return [x, -z, y] })
      caras(m, tono(), null, q)
      caja2(0, 2.8, 1.4, 1.1, -0.5, 0.85, tono())
      // Mercancía colgada al fondo
      veces(3, k => caja2(-0.95 + k * 0.95, 0.8, 0.45, 0.12, 1.05, 1.9 + suerte() * 0.5, tono()))
    }
    veces(22, i => {
      const x = X + 2 + i * 3.4
      if (Math.abs(x + 38 - 76 * 0.71) < 4.2) return
      puesto((a, f) => [x + a, f], false); puesto((a, f) => [x + a, 7 - f], false)
    })
    veces(17, i => { const z = -1.9 - i * 3.45; if (Math.abs(z - F / 2) > 4.2) puesto((a, f) => [-X + f, z + a], true) })
  }, y)
}

// ── Teatro Morelia Stella Inda ────────────────────────────────────

/** Relieve de bronce del IMSS: águila que cubre con las alas a una madre con su hijo. `l` es el muro, `a` el eje y `y` el pie. */
function aguila(l: Lienzo, a: number, y: number, e: number) {
  const BR = '#a58a5c', V = (p: number[][]) => p.map(q => new THREE.Vector2((q[0] - 525) * 0.0225 * e, (300 - q[1]) * 0.0192 * e))
  const pieza = (p: number[][], f: number, g: number, color: string, hueco?: number[][]) => {
    const s = new THREE.Shape().setFromPoints(new THREE.SplineCurve([...V(p), V(p)[0]]).getPoints(p.length * 3))
    if (hueco) s.holes.push(new THREE.Path().setFromPoints(new THREE.SplineCurve([...V(hueco), V(hueco)[0]]).getPoints(hueco.length * 3)))
    l.pon(new THREE.ExtrudeGeometry(s, { depth: g, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 4 }), color, a, y, f)
  }
  pieza([[430, 186], [450, 172], [446, 132], [460, 106], [486, 112], [499, 134], [491, 152], [514, 146], [520, 118], [543, 92], [553, 58], [574, 40], [598, 44], [611, 70], [610, 130], [598, 205], [580, 272], [548, 297], [502, 300], [478, 284], [463, 240], [457, 190], [440, 190]], 0.1, 0.4, '#8f7549', [[536, 150], [548, 118], [558, 126], [556, 168], [546, 178]])
  pieza([[432, 186], [462, 166], [490, 158], [512, 164], [488, 180], [456, 186], [440, 191]], 0.55, 0.14, BR)
  pieza([[522, 150], [534, 122], [560, 96], [566, 62], [582, 52], [596, 72], [592, 100], [566, 108], [545, 130], [534, 156]], 0.55, 0.12, BR)
  for (const [k, q] of [[0, 0], [1, 11], [2, 22]]) pieza([[560 + q, 112], [568 + q, 112], [572 + q * 0.8, 170 + k * 6], [562 + q * 0.6, 226 - k * 8], [557 + q * 0.6, 200], [563 + q * 0.8, 160]], 0.55, 0.1, k % 2 ? BR : '#b0956a')
  pieza([[478, 214], [490, 186], [518, 178], [548, 190], [562, 224], [556, 268], [526, 292], [494, 286], [480, 254]], 0.55, 0.16, BR, [[492, 222], [502, 200], [520, 196], [534, 214], [530, 250], [516, 268], [498, 256]])
  l.pon(new THREE.SphereGeometry(0.36 * e, 9, 7).scale(0.85, 1.1, 0.5), '#b79c70', a - 0.42 * e, y + 1.62 * e, 0.6).pon(new THREE.SphereGeometry(0.3 * e, 9, 7).scale(1.1, 0.8, 0.5), '#b79c70', a - 0.2 * e, y + 0.82 * e, 0.6)
}
function stellaInda(t: Taller) {
  const y = Math.max(t.suelo(-1068, 55), t.suelo(-1040, 59), t.suelo(-1074, 100)) + 0.1
  t.aparte(-1068, 55.1, 172.8, u => {
    const m = u.liso, PI = '#e2cec2', CAPA = '#6f5d55', V = '#39444a', P = '#514d4e', S = 4.2, H = 9.2, X = 29.5, F = 24.7, N = 76.8, W = 12.8
    const muro = (l: Lado) => u.lienzo('muro', l)
    // Piso del pórtico, plafón y cancel remetido entre pilares de piedra
    m.caja(W + 1.6, N + 1.4, -3, 0.06, W / 2 - 0.8, -N / 2 + 0.7, '#a79d95').caja(W - 1, N - 1, S + 0.03, S + 0.25, W / 2, -N / 2, '#dedad3')
    const cancel = (l: Lado, y0: number, y1: number, paso: number, pilar = 0) => {
      const v = u.lienzo('vidrio', l), c = u.lienzo('liso', l), L = c.largo, n = Math.round(L / paso)
      v.bloque(0, L, y0, y1, -0.3, -0.06, '#2c3438')
      for (let i = 0; i <= n; i++) c.bloque(i * L / n - 0.04, i * L / n + 0.04, y0, y1, -0.06, 0.04, '#26292b')
      for (const z of y1 - y0 > 3 ? [y0 + 0.05, y0 + 1.5, y0 + 2.75] : [y0 + 0.02]) c.bloque(0, L, z, z + 0.08, -0.06, 0.04, '#26292b')
      if (pilar) for (let i = 0; i <= Math.round(L / pilar); i++) u.lienzo('muro', l).bloque(Math.max(0, i * L / Math.round(L / pilar) - 0.35), Math.min(L, i * L / Math.round(L / pilar) + 0.35), y0, y1, -0.3, 0.12, '#c4ac9c')
    }
    cancel([[6.6, N], [6.6, 1.8]], 0.06, S, 1.25, 6.2); cancel([[6.6, 1.8], [W, 1.8]], 0.06, S, 1.25)
    muro([[6.6, N], [6.6, N - 1]]).bloque(0, 1, 0, S, -0.4, 0.2, PI)
    // Piso alto volado con ventana corrida
    const alto = (l: Lado, ventana: boolean) => {
      const c = muro(l), L = c.largo
      if (ventana) {
        c.bloque(0, L, S, 5.95, -0.4, 0, PI).bloque(0, L, 7.95, H, -0.4, 0, PI).bloque(0, 1.6, 5.95, 7.95, -0.4, 0, PI).bloque(L - 1.6, L, 5.95, 7.95, -0.4, 0, PI)
        cancel([[l[0][0], l[0][1]], [l[1][0], l[1][1]]].map((q, i) => { const d = i ? -1.6 : 1.6; return [q[0] + (l[1][0] - l[0][0]) / L * d, q[1] + (l[1][1] - l[0][1]) / L * d] }) as Lado, 5.95, 7.95, 1.3)
      } else c.bloque(0, L, S, H, -0.4, 0, PI)
      u.lienzo('liso', l).bloque(-0.08, L + 0.08, H, H + 0.16, -0.5, 0.08, CAPA)
    }
    alto([[0, N], [0, 0]], true); alto([[0, 0], [X, 0]], false); alto([[W, F], [W, N]], true); alto([[W, N], [0, N]], false)
    for (const l of [[[W, F], [W, N]], [[W, N], [6.6, N]]] as Lado[]) muro(l).bloque(0, muro(l).largo, -3, S, -0.4, 0, PI)
    veces(8, i => u.lienzo('vidrio', [[W, F], [W, N]]).bloque(3 + i * 6.4, 7 + i * 6.4, 1.1, 2.9, 0, 0.05, V))
    u.losa('liso', rect(0.3, 0.3, W - 0.3, N - 0.3), H - 0.5, '#b8b0a8').losa('liso', rect(W - 0.4, 0.3, X, F), H - 0.5, '#b8b0a8')
    // Pilares oscuros que suben por delante de la fachada
    for (let i = 0; i <= 12; i++) m.caja(0.75, 0.42, -3, H + 0.7, -0.5, -0.4 - i * 6.3, i % 4 === 0 ? P : '#7a7877')
    // Frente a la avenida: machón, zócalo de ventanas, cartelera y letras
    muro([[11.4, 0], [W, 0]]).bloque(0, 1.4, -3, S, -1.8, 0, '#c6a59a')
    pared(muro([[W, 0], [X, 0]]), 0, X - W, -3, S, PI, [[4.4, 7.6, 2.5, 1.5], [12.6, 6.4, 2.5, 1.5]])
    cancel([[W + 0.3, 0.3], [X - 0.3, 0.3]], 2.4, S, 1.3)
    muro([[X, F], [W, F]]).bloque(0, X - W, -3, H, -0.4, 0, PI)
    const f = u.lienzo('liso', [[0, 0], [X, 0]])
    f.bloque(5.4, 22.6, 4.75, 7.75, 0, 0.42, '#e4e2dd').bloque(5.55, 11.2, 4.9, 7.6, 0.42, 0.46, '#55616b').bloque(11.3, 16.8, 4.9, 7.6, 0.42, 0.46, '#a9b4b8').bloque(16.9, 22.45, 4.9, 7.6, 0.42, 0.46, '#3a3437').bloque(18.6, 19.9, 5.2, 7.3, 0.46, 0.48, '#8f6a62')
    letrero(f, 'TEATRO MORELIA STELLA INDA', 17.7, 8.02, 0.78, 0.34, '#c9a95e')
    f.bloque(8.2, 27.2, 7.9, 7.98, 0.05, 0.36, '#8a7447')
    // Caja de escena ciega con el relieve, y cuerpo bajo del oriente
    const E = 45.5, T = 17, escena = rect(X, 0.35, E, F - 0.4)
    lados(escena).forEach(l => { const c = muro(l), L = c.largo; c.bloque(0, L, -3, T, -0.4, 0, PI); u.lienzo('liso', l).bloque(-0.08, L + 0.08, T, T + 0.18, -0.5, 0.08, CAPA) })
    u.losa('liso', escena, T - 0.6, '#b8b0a8')
    aguila(muro([[X, 0.35], [E, 0.35]]), 4.9, 4.3, 1.4)
    const fin = rect(E - 0.4, 2, 59.6, F)
    lados(fin).forEach((l, i) => {
      if (i === 3) return
      const c = muro(l), L = c.largo
      c.bloque(0, L, -3, 7.8, -0.4, 0, PI); u.lienzo('liso', l).bloque(-0.08, L + 0.08, 7.8, 7.96, -0.5, 0.08, CAPA)
      if (i === 1) { u.lienzo('vidrio', l).bloque(9, 13, 0, 3, 0, 0.06, '#4d5357'); veces(5, k => u.lienzo('vidrio', l).bloque(2 + k * 4.2, 4.6 + k * 4.2, 5, 6.4, 0, 0.05, V)) }
    })
    u.losa('liso', fin, 7.3, '#b8b0a8'); m.caja(3, 2.4, 7.3, 9.2, 52, -14, '#cfcac3')
    // Reja verde sobre muro de piedra oscura, con el pasamanos de la rampa
    const VE = '#3f6454', r = u.lienzo('liso', [[W + 0.4, -2.6], [59.6, -2.6]]), R = r.largo
    u.lienzo('tosco', [[W + 0.4, -2.6], [59.6, -2.6]]).bloque(0, R, -3, 1.05, -0.4, 0, '#6d6460')
    for (const z of [1.2, 2.15]) r.bloque(0, R, z, z + 0.07, -0.24, -0.16, VE)
    for (let a = 0.1; a < R; a += 0.26) r.bloque(a - 0.028, a + 0.028, 1.05, 2.4, -0.23, -0.17, VE)
    viga(m, [X - 6, -0.7, 1.4], [E + 4, -0.7, 2.6], 0.08, 0.08, VE)
    veces(3, i => m.caja(11.6, 0.38, -2, -0.1 - i * 0.16, 5.6, 1.59 + i * 0.38, '#b0a69e'))
  }, y)
}

// ── El Pípila ─────────────────────────────────────────────────────

function pipila(t: Taller) {
  const y = t.suelo(388.6, 902) + 0.02
  t.aparte(388.6, 902, 4, u => {
    const c = u.cantera, m = u.liso, CAN = '#e8c2a6', CLA = '#efcfb6', GRIS = '#8c8a87', BL = 6.7
    const hueso = (a: P3, b: P3, r0: number, r1: number, color: string) => { const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1]), d = q.clone().sub(p), o = p.clone().add(q).multiplyScalar(0.5); m.add(new THREE.CylinderGeometry(r1, r0, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), color, o.x, o.y, o.z) }
    c.caja(18.4, 7.4, -1.5, 0.16, 0, 0.6, '#b7a59b')
    // Bloque con las esquinas de atrás redondeadas y su dado
    const planta = (e: number, r: number) => { const f = new THREE.Shape(), w = 1.6 + e, d = 1.25 + e; f.moveTo(-w, -d).lineTo(w, -d).lineTo(w, d - r).quadraticCurveTo(w, d, w - r, d).lineTo(-w + r, d).quadraticCurveTo(-w, d, -w, d - r).closePath(); return f }
    const bloque = (e: number, r: number, y0: number, y1: number, color: string) => c.add(new THREE.ExtrudeGeometry(planta(e, r), { depth: y1 - y0, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2), color, 0, y0, 0)
    bloque(0, 0.45, -1, BL - 0.3, CAN); bloque(-0.12, 0.5, BL - 0.3, BL, CLA); bloque(0.12, 0.45, 0, 0.8, CAN)
    c.caja(1.9, 1.6, BL, BL + 0.34, 0, 0, CLA)
    // Lápida lisa: la inscripción no se alcanza a leer en las fotos
    c.caja(2.2, 0.08, 4.5, 6, 0, 1.27, CLA)
    // Alas con remate cóncavo y tramo bajo en voluta
    for (const s of [-1, 1]) {
      const ala = new THREE.Shape().moveTo(1.4, 0).lineTo(1.4, 4.75).lineTo(3.3, 4.75).quadraticCurveTo(3.42, 3.7, 4.15, 3.55).lineTo(4.15, 0).closePath() as THREE.Shape
      const cola = new THREE.Shape().moveTo(4, 0).lineTo(4, 3.1).bezierCurveTo(4.5, 3.75, 5.7, 3.6, 6, 2.75).bezierCurveTo(6.25, 2, 7.1, 2.1, 8, 1.35).lineTo(8, 0).closePath() as THREE.Shape
      const pon = (f: THREE.Shape, g: number, color: string) => { const x = new THREE.ExtrudeGeometry(f, { depth: g, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -g / 2); c.add(s > 0 ? x : x.rotateY(Math.PI), color) }
      pon(ala, 1.5, CAN); pon(cola, 1.05, CAN)
      c.caja(4.1, 1.25, 0, 0.75, s * 6.05, 0, '#d8b096')
      for (const f of [-1, 1]) {
        // Espiral labrada
        const e: P3[] = Array.from({ length: 19 }, (_, i) => { const k = i / 18, a = s * (0.4 + k * 11), r = 0.72 * (1 - k * 0.86); return [s * 4.95 + Math.cos(a) * r, -f * 0.55, 2.72 + Math.sin(a) * r] })
        veces(18, i => { viga(c, e[i], e[i + 1], 0.12, 0.13, CLA) })
      }
    }
    // Pilón de piedra gris y taza de concha acanalada
    const pil = u.lienzo('tosco', [[-3.3, -4], [3.3, -4]])
    pil.bloque(0, 6.6, -1, 0.95, -0.4, 0, GRIS)
    for (const s of [-1, 1]) u.tosco.caja(0.4, 2.4, -1, 0.95, s * 3.1, 2.4, GRIS).caja(1.6, 0.4, -1, 0.95, s * 2.3, 1.4, GRIS)
    c.caja(6.9, 0.55, 0.95, 1.1, 0, 3.8, '#9b9894').caja(0.55, 2.9, 0.95, 1.1, -3.1, 2.5, '#9b9894').caja(0.55, 2.9, 0.95, 1.1, 3.1, 2.5, '#9b9894')
    m.caja(5.8, 2.6, 0.5, 0.72, 0, 2.5, '#6c8580')
    const taza = new THREE.LatheGeometry([[0.12, 1.45], [0.5, 1.55], [1.05, 1.9], [1.42, 2.4], [1.52, 2.62], [1.4, 2.66], [1.1, 2.4], [0.1, 2.35]].map(q => new THREE.Vector2(q[0], q[1])), 40, -Math.PI / 2, Math.PI), pp = taza.attributes.position
    for (let i = 0; i < pp.count; i++) { const a = Math.atan2(pp.getX(i), pp.getZ(i)), r = Math.hypot(pp.getX(i), pp.getZ(i)), k = r > 0.4 && pp.getY(i) < 2.65 ? 1 + 0.06 * Math.cos(a * 20) : 1; pp.setX(i, pp.getX(i) * k); pp.setZ(i, pp.getZ(i) * k) }
    taza.computeVertexNormals()
    c.add(taza, '#dbb399', 0, 0, 1.22).add(new THREE.SphereGeometry(0.24, 8, 6), CLA, 0, 2.95, 1.3)
    m.add(new THREE.CircleGeometry(1.32, 14, Math.PI, Math.PI).rotateX(-Math.PI / 2), '#7f9893', 0, 2.52, 1.24)
    // Figura de piedra: una pierna sobre la roca y los brazos hacia la losa que lleva a la espalda
    const F = '#dcbda6', b = BL + 0.34, desde = m.piezas.length
    m.caja(1.5, 1.2, b, b + 0.14, 0, 0, F)
    hueso([-0.2, -0.05, b], [-0.2, -0.05, b + 0.62], 0.13, 0.15, F); hueso([-0.2, -0.05, b + 0.6], [-0.13, 0, b + 1.24], 0.16, 0.21, F)
    hueso([0.3, -0.32, b + 0.3], [0.32, -0.36, b + 0.85], 0.12, 0.15, F); hueso([0.32, -0.36, b + 0.85], [0.13, -0.02, b + 1.22], 0.16, 0.2, F)
    m.caja(0.6, 0.55, b, b + 0.36, 0.32, 0.34, '#bd9b8a').caja(0.9, 0.34, b, b + 1.15, 0, -0.36, '#c4a292')
    hueso([0, 0, b + 1.12], [0, 0.02, b + 1.55], 0.27, 0.25, F); hueso([0, 0.02, b + 1.5], [0, 0.02, b + 2.02], 0.25, 0.35, F); hueso([0, 0.02, b + 2], [0, 0, b + 2.24], 0.16, 0.1, F)
    m.add(new THREE.SphereGeometry(0.34, 10, 7).scale(1.05, 0.8, 0.95), '#c4a292', 0.03, b + 1.12, 0.06).caja(0.3, 0.1, b + 0.62, b + 1.1, -0.12, 0.2, '#c4a292')
    for (const s of [-1, 1]) { hueso([s * 0.36, 0.02, b + 1.95], [s * 0.5, 0.12, b + 1.5], 0.12, 0.1, F); hueso([s * 0.5, 0.12, b + 1.5], [s * 0.42, 0.02, b + 1.08], 0.1, 0.08, F) }
    m.add(new THREE.SphereGeometry(0.19, 10, 8).scale(0.9, 1.15, 1), F, 0, b + 2.4, 0.02).add(new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, 1.6), '#bd9b8a', 0, b + 2.46, -0.02)
    // La figura mide casi lo que el bloque de ancho
    for (const g of m.piezas.slice(desde)) g.translate(0, -b, 0).scale(1.3, 1.3, 1.3).translate(0, b, 0)
    // Setos, ficus recortado y faroles
    const suerte = azar(9)
    c.caja(13, 1.7, -1, 0.3, 0, 6.6, '#a99a90')
    veces(24, i => m.add(new THREE.SphereGeometry(0.4, 7, 5).scale(1.05, 0.8 + suerte() * 0.25, 1.05), ['#5f7a4c', '#546f45', '#6b8455'][i % 3], -5.9 + i * 0.513, 0.45, 6.6 + (i % 2 ? 0.28 : -0.28)))
    for (const s of [-1, 1]) m.prisma(0.07, 6, 0, 4.6, s * 9.8, 3.4, '#5f6466', 0.05).prisma(0.12, 6, 4.6, 5.2, s * 9.8, 3.4, '#dfe0d8', 0.27).prisma(0.28, 6, 5.2, 5.26, s * 9.8, 3.4, '#5f6466')
  }, y)
}

// ── Fuente de los Patos ───────────────────────────────────────────

/** Peñasco de cemento: bola abollada en facetas, gris con manchas ocres. */
function pena(m: Modelo, x: number, y: number, z: number, r: number, alto: number, color: string, s: () => number, n = 8) {
  const g = new THREE.SphereGeometry(1, n, Math.round(n * 0.7)), p = g.attributes.position, [a, b, c] = [s() * 6, s() * 6, s() * 6], ancho = 0.85 + s() * 0.3
  for (let i = 0; i < p.count; i++) {
    const [u, v, w] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.17 * Math.sin(u * 3.1 + a) * Math.cos(w * 2.7 + b) + 0.12 * Math.sin(v * 4 + c + u * 2) + 0.05 * Math.sin(u * 8 + b) * Math.sin(w * 7 + c)
    p.setXYZ(i, u * k * r * ancho, v * k * alto, w * k * r / ancho)
  }
  // Una normal por cara: así la piedra no estira la textura
  const h = g.toNonIndexed()
  h.computeVertexNormals()
  m.add(h, color, x, y, z, s() * 6)
  const { position: q, color: t } = m.piezas[m.piezas.length - 1].attributes, ocre = new THREE.Color('#cdb98a')
  for (let i = 0; i < q.count; i++) {
    const f = Math.floor(i / 3) * 3, mancha = Math.min(0.75, Math.max(0, Math.sin(q.getX(f) * 1.7 + a) * Math.cos(q.getZ(f) * 1.9 + b) * 1.5 - 0.35)), luz = 0.9 + 0.12 * Math.sin(f * 2.3)
    t.setXYZ(i, ...([t.getX(i) + (ocre.r - t.getX(i)) * mancha, t.getY(i) + (ocre.g - t.getY(i)) * mancha, t.getZ(i) + (ocre.b - t.getZ(i)) * mancha].map(e => e * luz) as [number, number, number]))
  }
}
function patos(t: Taller) {
  const C: Punto = [1147.5, -213], R = 17.3, m = t.liso, s = azar(23), HI = '#33373a'
  const alturas = Array.from({ length: 24 }, (_, i) => t.suelo(...polar(C, R, i * 15))), b = Math.max(...alturas) + 0.32, X = C[0], Z = -C[1]
  // Andador de tierra, vaso de cemento y agua somera
  manto(t, Array.from({ length: 40 }, (_, i) => polar(C, R + 3.4, i * 9)), '#b39c84', 0.17, [Array.from({ length: 40 }, (_, i) => polar(C, R - 0.3, i * 9))], 5)
  m.add(new THREE.LatheGeometry([[R - 0.05, 0.05], [R - 0.05, 0.62], [R + 0.35, 0.62], [R + 0.35, -2.5]].map(q => new THREE.Vector2(q[0], q[1])).reverse(), 48), '#b5b4ae', X, b, Z)
  m.add(new THREE.CircleGeometry(R, 48).rotateX(-Math.PI / 2), '#a8aaa0', X, b + 0.1, Z)
  for (const [az, r, w] of [[200, 7.5, 2.6], [170, 12, 2.1], [60, 11, 2.4], [310, 11.5, 2.2], [255, 10, 1.8]]) { const p = polar(C, r, az); m.add(new THREE.CircleGeometry(w, 12).scale(1.7, 0.75, 1).rotateX(-Math.PI / 2), '#9b9d82', p[0], b + 0.14, -p[1], az) }
  // Montículo de rocas: ruedo de peñas, segundo cuerpo y remate en forma de nube
  const GR = ['#b3b8ba', '#a7adb1', '#bfc2c0', '#bab6a8', '#aeb3b5']
  veces(15, i => { const a = i * 24 + s() * 8, r = 0.95 + s() * 0.75, p = polar(C, 4.6 + s() * 0.7, a); pena(m, p[0], b + r * 0.45, -p[1], r, r * 0.95, GR[Math.floor(s() * 5)], s) })
  veces(11, i => { const a = i * 33 + s() * 10, r = 0.95 + s() * 0.55, p = polar(C, 3.1 + s() * 0.6, a); pena(m, p[0], b + 1.25 + s() * 0.5, -p[1], r, r * 1.1, GR[Math.floor(s() * 5)], s) })
  veces(6, i => { const a = i * 60 + s() * 14, r = 1 + s() * 0.35, p = polar(C, 1.5, a); pena(m, p[0], b + 2.45, -p[1], r, r, GR[Math.floor(s() * 3)], s) })
  m.prisma(4.2, 9, b - 0.5, b + 2.6, X, Z, '#8d9397', 1.6)
  for (const [dx, dz, y, r, h] of [[-0.95, 0.1, 4.1, 1.35, 0.95], [0.75, -0.2, 4.05, 1.25, 0.85], [0.1, 0.7, 3.8, 0.95, 0.7]]) pena(m, X + dx, b + y, Z + dz, r, h, '#b1b7ba', s, 14)
  veces(22, i => { const p = polar(C, 5.6 + s() * 1.3, i * 16.4 + s() * 10), r = 0.35 + s() * 0.4; pena(m, p[0], b + 0.15, -p[1], r, r, GR[Math.floor(s() * 5)], s, 6) })
  // Peña suelta y tubería sobre piedras alrededor
  const q = polar(C, 12.6, 75)
  pena(m, q[0], b + 0.15, -q[1], 1.9, 0.5, '#b3b8ba', s); pena(m, q[0], b + 0.9, -q[1], 1.05, 0.95, '#bfb18d', s)
  const tubo = Array.from({ length: 10 }, (_, i): P3 => [...polar(C, 10.6, i * 36 + 12), b + 0.4])
  tubo.forEach((p, i) => { viga(m, p, tubo[(i + 1) % 10], 0.09, 0.09, '#8f9394'); pena(m, p[0], b + 0.28, -p[1], 0.42, 0.45, '#b0b2ae', s, 7) })
  // Reja de hierro con aros y puntas
  const n = 100, P = (i: number, h: number): P3 => [...polar(C, R + 0.15, i * 360 / n), b + 0.62 + h]
  for (const h of [0.12, 0.72, 0.98]) veces(25, i => { viga(m, P(i * 4, h), P(i * 4 + 4, h), 0.035, 0.035, HI) })
  veces(n, i => {
    const [x, z, y] = P(i, 0), a = i * 360 / n * RAD
    m.add(new THREE.CylinderGeometry(0.014, 0.018, 1.3, 3, 1, true), HI, x, y + 0.65, -z)
    const [u, w, v] = P(i + 0.5, 0.85), aro = new THREE.RingGeometry(0.11, 0.155, 9, 1)
    m.add(aro, HI, u, v, -w, -a)
  })
  // Patos blancos y negros
  veces(9, i => {
    const p = polar(C, 8 + s() * 7.5, s() * 360), g = s() * 6, K = i % 3 ? '#f1efe9' : '#3a3a38', c = Math.cos(g), d = Math.sin(g), en = (f: number): [number, number] => [p[0] + f * c, -p[1] - f * d]
    m.add(new THREE.SphereGeometry(0.2, 6, 4).scale(1.5, 0.8, 0.85), K, p[0], b + 0.24, -p[1], g)
    const [x, z] = en(0.24), [x2, z2] = en(0.38)
    m.prisma(0.05, 5, b + 0.26, b + 0.5, x, z, K).add(new THREE.SphereGeometry(0.075, 5, 3), K, x, b + 0.53, z).caja(0.12, 0.05, b + 0.49, b + 0.53, x2, z2, '#b9824a', g)
  })
}

const obra = (id: string, x: number, y: number, haz: (t: Taller) => void): Obra => ({ id, centro: [x, y], haz })
export const OBRAS: Obra[] = [
  obra('harinera', -528, 566, harinera),
  obra('ine-harinera', -440, 580, ine),
  obra('domo-bicentenario', 474, 3124, domo),
  obra('pabellon-don-vasco', 1060, 2738, donVasco),
  obra('star-medica', 72, -2155, starMedica),
  obra('colegio-de-morelia', -532, 2250, colegio),
  obra('mercado-independencia', 392, -650, mercado),
  obra('teatro-stella-inda', -1044, 80, stellaInda),
  obra('el-pipila', 388.6, 902, pipila),
  obra('fuente-de-los-patos', 1147.5, -213, patos),
]
