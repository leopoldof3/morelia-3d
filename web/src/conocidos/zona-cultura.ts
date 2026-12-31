import * as THREE from 'three'
import { HIERRO } from '../modelo'
import { lados, type Lienzo, nivel, type Punto } from '../palacios'
import { Talla } from '../talla'
import { cuatroAguas, type Clase, type Obra, type Taller } from './taller'

/** Teatro Ocampo, Mercado de Dulces, Cinépolis Centro, Museo del Estado, CAM y los edificios del Bosque Cuauhtémoc. */
type Lado = [Punto, Punto]
type XY = [number, number]
const V2 = THREE.Vector2
const MADERA = '#6e4030', VERDE = '#1f5b45', SETO = '#4c6b34', PASTO = '#7f9a52'
const veces = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }
const forma = (p: XY[]) => new THREE.Shape(p.map(q => new V2(...q)))
const saca = (s: THREE.Shape, depth: number, curveSegments = 7) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments })
const lado = (x0: number, x1: number, z = 0): Lado => [[x0, -z], [x1, -z]]
/** Rectángulo en ejes propios: x de izquierda a derecha y z hacia el frente. */
const caja = (x0: number, x1: number, z0: number, z1: number): Punto[] => [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]

/** Un vano: `a` es el eje, `y` su piso, `arco` la flecha del arco. */
type Vano = {
  a: number; w: number; y: number; h: number; arco?: number; corte?: 'ojiva' | 'lobulo'
  tipo?: 'ventana' | 'puerta' | 'reja' | 'abierto' | 'ciego'; hoja?: string; j?: number; tablero?: number
}
/** Contorno del vano, de su base izquierda a la derecha, ensanchado `e`. */
function perfil(v: Vano, e = 0): XY[] {
  const r = v.w / 2, x = r + e
  if (v.corte === 'ojiva') {
    const s = v.h - v.w * 0.866, izq = Array.from({ length: 6 }, (_, i): XY => { const q = i / 5 * Math.acos(r / (v.w + e)); return [r - Math.cos(q) * (v.w + e), s + Math.sin(q) * (v.w + e)] })
    return [[-x, 0], ...izq, ...izq.slice(0, 5).reverse().map(([a, b]): XY => [-a, b]), [x, 0]]
  }
  if (v.corte === 'lobulo') {
    const s = v.h - v.w * 0.78, k = 1 + e / r, u: XY[] = [[-1, 0], [-0.98, 0.25], [-0.82, 0.45], [-0.6, 0.5], [-0.62, 0.75], [-0.5, 1.02], [-0.25, 1.25], [0, 1.56]]
    const izq = u.map(([a, b]): XY => [a * r * k, s + b * r * k])
    return [[-x, 0], ...izq, ...izq.slice(0, -1).reverse().map(([a, b]): XY => [-a, b]), [x, 0]]
  }
  const s = Math.min(v.arco ?? 0, r)
  if (!s) return [[-x, 0], [-x, v.h + e], [x, v.h + e], [x, 0]]
  const R = (r * r + s * s) / (2 * s), cy = v.h - R, q = R + e, y0 = cy + Math.sqrt(Math.max(0, q * q - x * x)), t0 = Math.atan2(y0 - cy, -x), t1 = Math.atan2(y0 - cy, x)
  return [[-x, 0], ...Array.from({ length: 11 }, (_, i): XY => { const a = t0 + (t1 - t0) * i / 10; return [Math.cos(a) * q, cy + Math.sin(a) * q] }), [x, 0]]
}
/** Muro con sus vanos calados. */
function pared(l: Lienzo, a0: number, a1: number, y0: number, y1: number, color: string, vanos: Vano[], f = 0, grueso = 0.45) {
  const s = forma([[a0, y0], [a1, y0], [a1, y1], [a0, y1]])
  for (const v of vanos) if (v.tipo !== 'ciego') s.holes.push(new THREE.Path(perfil(v).map(([x, y]) => new V2(v.a + x, v.y + y))))
  l.pon(saca(s, grueso), color, 0, 0, f - grueso)
}
function marco(l: Lienzo, v: Vano, j: number, color: string, f = 0, sale = 0.1) {
  l.pon(saca(forma([...perfil(v, j), ...perfil(v).reverse()]), sale), color, v.a, v.y, f)
}
/** Pieza corrida entre a0 y a1 con el perfil dado en [vuelo, altura]. */
function corre(l: Lienzo, a0: number, a1: number, p: XY[], color: string) {
  l.pon(saca(forma(p), a1 - a0).rotateY(-Math.PI / 2), color, a1, 0, 0)
}
const barrote = (l: Lienzo, a: number, y0: number, y1: number, f: number, color = HIERRO) => l.pon(new THREE.CylinderGeometry(0.02, 0.02, y1 - y0, 3, 1, true), color, a, (y0 + y1) / 2, f)
function barandal(l: Lienzo, a0: number, a1: number, y0: number, y1: number, f: number, paso = 0.26, color = HIERRO) {
  const n = Math.max(1, Math.round((a1 - a0) / paso))
  veces(n + 1, i => barrote(l, a0 + (a1 - a0) * i / n, y0, y1, f, color))
  return l.bloque(a0, a1, y1 - 0.06, y1, f - 0.03, f + 0.03, color).bloque(a0, a1, y0 + 0.05, y0 + 0.09, f - 0.02, f + 0.02, color)
}
/** Muro calado con marcos, carpintería y cristales. */
function abre(t: Taller, q: Lado, k: Clase, a0: number, a1: number, y0: number, y1: number, color: string, vanos: Vano[], o: { marco?: string; madera?: string; cristal?: string; sale?: number; f?: number; piedra?: Clase } = {}) {
  const c = t.lienzo(o.piedra ?? 'cantera', q), l = t.lienzo('liso', q), d = t.lienzo('vidrio', q), m = o.madera ?? MADERA, F = o.f ?? 0
  pared(t.lienzo(k, q), a0, a1, y0, y1, color, vanos, F)
  for (const v of vanos) {
    const r = v.w / 2, y2 = v.y + v.h, f = F - 0.32
    if (v.j !== 0 && o.marco) marco(c, v, v.j ?? 0.28, o.marco, F, o.sale ?? 0.1)
    if (v.tipo === 'ciego') { c.pon(new THREE.ShapeGeometry(forma(perfil(v))), v.hoja ?? color, v.a, v.y, F + 0.04); continue }
    if (v.tipo === 'abierto') continue
    if (v.tipo === 'puerta') {
      l.bloque(v.a - r, v.a + r, v.y - 0.2, y2, f - 0.08, f, v.hoja ?? m)
      t.lienzo('cantera', q).labra(Talla.puerta, v.a - r, v.a + r, v.y, y2, f + 0.03, v.hoja ?? m)
      continue
    }
    d.bloque(v.a - r, v.a + r, v.y, y2, f - 0.06, f, o.cristal ?? '#4b5960')
    if (v.tipo === 'reja') { barandal(c, v.a - r, v.a + r, v.y + 0.03, y2 - (v.arco ?? 0) * 0.35, F - 0.12, 0.24); continue }
    for (const x of v.w > 0.9 ? [-r + 0.05, 0, r - 0.05] : [-r + 0.04, r - 0.04]) l.bloque(v.a + x - 0.05, v.a + x + 0.05, v.y, y2, f, f + 0.08, v.hoja ?? m)
    for (const z of [0.02, 0.36, 0.72]) l.bloque(v.a - r, v.a + r, v.y + v.h * z - 0.04, v.y + v.h * z + 0.05, f, f + 0.07, v.hoja ?? m)
    if (v.tablero) l.bloque(v.a - r, v.a + r, v.y, v.y + v.tablero, f, f + 0.06, v.hoja ?? m)
  }
}
/** Losa con ménsula moldurada y barandal. `lateral` dice qué extremos llevan regreso. */
function balcon(c: Lienzo, a0: number, a1: number, y: number, piedra: string, vuelo = 0.8, paso = 0.26, lateral: [boolean, boolean] = [true, true], rombos = false) {
  const [i, d] = lateral
  c.bloque(a0, a1, y - 0.15, y, 0, vuelo, piedra).bloque(a0 + (i ? 0.14 : 0), a1 - (d ? 0.14 : 0), y - 0.32, y - 0.15, 0, vuelo * 0.8, piedra).bloque(a0 + (i ? 0.32 : 0), a1 - (d ? 0.32 : 0), y - 0.52, y - 0.32, 0, vuelo * 0.5, piedra)
  if (rombos) {
    // Celosía de rombos: soleras y pletinas cruzadas
    const n = Math.round((a1 - a0) / 0.3), w = (a1 - a0 - 0.08) / n, f = vuelo - 0.06
    barandal(c, a0 + 0.04, a1 - 0.04, y, y + 1, f, 1.2)
    veces(n, i => { for (const q of [-1, 1]) for (const k of [0, 1]) c.pon(new THREE.PlaneGeometry(0.028, Math.hypot(w, 0.42)).rotateZ(q * Math.atan2(w, 0.42)), HIERRO, a0 + 0.04 + (i + 0.5) * w, y + 0.3 + k * 0.42, f) })
  } else barandal(c, a0 + 0.04, a1 - 0.04, y, y + 1, vuelo - 0.06, paso)
  ;[a0 + 0.05, a1 - 0.05].forEach((a, n) => {
    if (!lateral[n]) return
    c.bloque(a - 0.03, a + 0.03, y + 0.94, y + 1, 0, vuelo - 0.03, HIERRO)
    for (let f = 0.18; f < vuelo - 0.1; f += 0.27) barrote(c, a, y, y + 1, f)
  })
}
/** Tejadillo de losa sobre canes de piedra. */
function guardapolvo(c: Lienzo, a0: number, a1: number, y: number, vuelo: number, color: string, canes: number) {
  c.bloque(a0, a1, y, y + 0.14, 0, vuelo, color).bloque(a0 - 0.06, a1 + 0.06, y + 0.14, y + 0.22, 0, vuelo + 0.08, color)
  veces(canes, i => { const a = a0 + 0.18 + (a1 - a0 - 0.36) * i / Math.max(1, canes - 1); corre(c, a - 0.09, a + 0.09, [[0, y], [vuelo * 0.85, y], [vuelo * 0.8, y - 0.14], [0.2, y - 0.3], [0, y - 0.34]], color) })
}
/** Copa de piedra torneada sobre su dado. */
function copa(l: Lienzo, a: number, y: number, h: number, color: string, f = -0.25) {
  l.bloque(a - h * 0.16, a + h * 0.16, y, y + h * 0.16, f - h * 0.16, f + h * 0.16, color)
  l.pon(new THREE.LatheGeometry(([[0.1, 0.16], [0.06, 0.26], [0.18, 0.42], [0.2, 0.55], [0.13, 0.7], [0.16, 0.75], [0.06, 0.88], [0.02, 1]] as XY[]).map(p => new V2(p[0] * h, p[1] * h)), 8), color, a, y, f)
}
function balaustres(l: Lienzo, a0: number, a1: number, y: number, h: number, color: string, f = -0.22, paso = 0.36) {
  const n = Math.max(1, Math.round((a1 - a0) / paso)), w = (a1 - a0) / n
  l.bloque(a0, a1, y + h - 0.16, y + h, f - 0.17, f + 0.17, color).bloque(a0, a1, y, y + 0.12, f - 0.16, f + 0.16, color)
  veces(n, i => l.pon(new THREE.LatheGeometry([[0.07, 0], [0.11, 0.32], [0.05, 1]].map(p => new V2(p[0], p[1] * (h - 0.28))), 5), color, a0 + (i + 0.5) * w, y + 0.12, f))
}
const gargola = (l: Lienzo, a: number, y: number, color: string, largo = 1) => l.pon(new THREE.CylinderGeometry(0.09, 0.13, largo, 6).rotateX(Math.PI / 2 + 0.1), color, a, y, largo / 2)
const farol = (l: Lienzo, a: number, y: number, f = 0) => {
  l.bloque(a - 0.025, a + 0.025, y + 0.32, y + 0.37, f - 0.01, f + 0.8, HIERRO).bloque(a - 0.02, a + 0.02, y - 0.2, y + 0.35, f + 0.02, f + 0.06, HIERRO)
  l.pon(new THREE.CylinderGeometry(0.2, 0.11, 0.5, 6), '#e9d9b0', a, y - 0.05, f + 0.75).pon(new THREE.ConeGeometry(0.24, 0.2, 6), HIERRO, a, y + 0.3, f + 0.75)
}
/** Pilastra almohadillada, hilada por hilada. */
function sillares(l: Lienzo, a: number, w: number, y0: number, y1: number, color: string, paso = 0.5, sale = 0.16) {
  const n = Math.round((y1 - y0) / paso), h = (y1 - y0) / n
  veces(n, i => l.bloque(a - w / 2, a + w / 2, y0 + i * h + 0.06, y0 + (i + 1) * h, 0, sale, color))
}
/** Muros lisos con pretil y azotea; `sin` son los lados que llevan fachada propia. */
function volumen(t: Taller, contorno: Punto[], o: { y0: number; y1: number; color: string; clase?: Clase; techo?: string; pretil?: number; patios?: Punto[][]; corona?: string }, sin: number[] = []) {
  const k = o.clase ?? 'liso', y2 = o.y1 + (o.pretil ?? 0.7)
  lados(contorno).forEach((q, i) => {
    const m = t.lienzo(k, q as Lado)
    if (!sin.includes(i)) m.bloque(0, m.largo, o.y0, y2, -0.4, 0, o.color)
    if (o.corona) m.bloque(-0.04, m.largo + 0.04, y2, y2 + 0.16, -0.46, 0.06, o.corona)
  })
  for (const r of o.patios ?? []) for (const q of lados(r, true)) { const m = t.lienzo(k, q as Lado); m.bloque(0, m.largo, o.y0, y2, -0.3, 0, o.color) }
  t.losa('liso', contorno, o.y1, o.techo ?? '#bdb3a8', o.patios)
}
/** Letras de molde de cinco por siete para los rótulos que el edificio sí lleva. Cada renglón es un número de cinco bits. */
const MOLDE: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], C: [15, 16, 16, 16, 16, 16, 15], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], I: [4, 4, 4, 4, 4, 4, 4], L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14], Y: [17, 17, 10, 4, 4, 4, 4],
}
function letrero(l: Lienzo, texto: string, a: number, y: number, h: number, color: string, f: number) {
  const u = h / 7, w = u * 6.6, x0 = a - texto.length * w / 2
  ;[...texto].forEach((k, i) => {
    const m = MOLDE[k]
    if (m) for (let c = 0; c < 5; c++) for (let r = 0; r < 7;) {
      let n = 0
      while (r + n < 7 && m[r + n] >> (4 - c) & 1) n++
      if (n) l.pon(new THREE.PlaneGeometry(u, n * u), color, x0 + i * w + (c + 0.5) * u, y + (7 - r - n / 2) * u, f)
      r += n || 1
    }
  })
}
/** Cara de abajo de una losa, en metros de la ciudad. */
const plafon = (t: Taller, r: Punto[], y: number, color: string) => t.muro.add(new THREE.ShapeGeometry(forma(r.map(([x, n]): XY => [x, -n]))).rotateX(Math.PI / 2), color, 0, y, 0)
/** Quita el suavizado entre caras: el grano de la piedra se estira si la normal gira dentro de un paño. */
const facetas = (g: THREE.BufferGeometry) => { const q = g.toNonIndexed(); q.computeVertexNormals(); return q }
/** Escalones apilados sin encimarse: `y` es la huella de cada uno, de arriba a abajo, y `f` hasta dónde sale. */
function escalones(l: Lienzo, a0: number, a1: number, fondo: number, n: number, y: (i: number) => number, f: (i: number) => number, f0: number, colores: [string, string]) {
  veces(n, i => l.bloque(a0, a1, i < n - 1 ? y(i + 1) : fondo, y(i), f0, f(i), colores[i % 2]))
}
/** Superficie doblada sobre una malla de puntos, visible por los dos lados. */
function manta(t: Taller, k: Clase, nx: number, nz: number, en: (u: number, v: number) => [number, number, number], color: string, grueso = 0.06, abajo = color) {
  for (const d of [0, grueso]) {
    const pos: number[] = [], P = (i: number, j: number, d: number) => { const p = en(i / nx, j / nz); return [p[0], p[1] - d, p[2]] }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = P(i, j, d), b = P(i + 1, j, d), c = P(i + 1, j + 1, d), e = P(i, j + 1, d)
    pos.push(...(d ? [a, c, b, a, e, c] : [a, b, c, a, c, e]).flat())
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)).computeVertexNormals()
  t[k].add(g, d ? abajo : color)
  }
}
/** Barra entre dos puntos del espacio. */
function barra(t: Taller, k: Clase, a: [number, number, number], b: [number, number, number], r: number, color: string, n = 5) {
  const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), g = new THREE.CylinderGeometry(r, r, d.length(), n, 1, true)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()))
  t[k].add(g, color, p.x + d.x / 2, p.y + d.y / 2, p.z + d.z / 2)
}
const esfera = (t: Taller, r: number, x: number, y: number, z: number, color: string, k: Clase = 'liso') => t[k].add(new THREE.SphereGeometry(r, 9, 7), color, x, y, z)

// ---------------------------------------------------------------- Teatro Ocampo
const OCAMPO: Punto[] = [[-186.2, 170.2], [-164.8, 169.6], [-163.6, 222.4], [-184.7, 222.7]]
function teatroOcampo(t: Taller) {
  const [S, , , O] = lados(OCAMPO) as Lado[], y0 = t.suelo(-184, 169.8) + 0.12, K = '#d3b49e', M = '#e0c6b2', T = '#b39b8b', H = y0 + 12.4
  const c = t.lienzo('cantera', S), l = t.lienzo('liso', S), L = c.largo, m = L / 2, arcos = [-1, 0, 1].map(i => m + i * 3), P = [0.62, 5.75, L - 5.75, L - 0.62]
  const alta = (a: number): Vano => ({ a, w: 1.25, y: y0 + 6.5, h: 2.5, tablero: 0.8, j: 0.24 })
  abre(t, S, 'cantera', 0.03, L, y0 - 3, H, K, [
    ...arcos.map((a): Vano => ({ a, w: 2.2, y: y0, h: 3.9, arco: 1.1, tipo: 'abierto', j: 0.42 })), ...arcos.map(alta), alta(3.2), alta(L - 3.2),
    ...[3.2, L - 3.2].map((a): Vano => ({ a, w: 1.5, y: y0, h: 3.15, tipo: 'puerta', hoja: '#8a5733', j: 0.32 })),
  ], { marco: M })
  // Pórtico: fondo con cancelería, pilares con basa y capitel, y rejas
  l.bloque(m - 4.7, m + 4.7, y0, y0 + 5, -3.4, -3.2, '#e2cfb9').bloque(m - 4.7, m + 4.7, y0 + 4.7, y0 + 5, -3.2, -0.45, '#cdb7a4')
  t.lienzo('vidrio', S).bloque(m - 4.3, m + 4.3, y0, y0 + 3, -3.2, -3.12, '#4f5c60')
  c.bloque(m - 4.7, m + 4.7, y0 - 1, y0 + 0.14, -3.2, 0.16, '#b9a596')
  for (const s of [-1, 1]) l.bloque(m + s * 4.7 - 0.1, m + s * 4.7 + 0.1, y0, y0 + 5, -3.2, -0.45, '#d9c3ae')
  for (const a of [-4.5, -1.5, 1.5, 4.5].map(d => m + d)) c.bloque(a - 0.52, a + 0.52, y0, y0 + 0.5, -0.5, 0.2, M).bloque(a - 0.44, a + 0.44, y0 + 0.5, y0 + 2.45, -0.48, 0.12, K).bloque(a - 0.5, a + 0.5, y0 + 2.45, y0 + 2.6, -0.5, 0.19, M).bloque(a - 0.58, a + 0.58, y0 + 2.6, y0 + 2.82, -0.52, 0.27, M)
  for (const a of arcos) barandal(c, a - 1.05, a + 1.05, y0 + 0.14, y0 + 3.2, -0.32, 0.2)
  letrero(c, 'TEATRO OCAMPO', m, y0 + 4.75, 0.52, '#4a3a33', 0.13)
  // Pilastras en dos tiempos: la de abajo es más gruesa y remata en talud
  for (const a of P) {
    c.bloque(a - 0.62, a + 0.62, y0 - 3, y0 + 3.6, 0, 0.42, K).bloque(a - 0.52, a + 0.52, y0 + 3.6, y0 + 6.1, 0, 0.26, K).bloque(a - 0.46, a + 0.46, y0 + 6.4, H - 0.5, 0, 0.18, K)
    corre(c, a - 0.62, a + 0.62, [[0, y0 + 3.6], [0.46, y0 + 3.6], [0.26, y0 + 3.95], [0, y0 + 3.95]], M)
    c.moldura(a - 0.7, a + 0.7, y0 + 6.42, 0.36, 0.46, 0, M)
    copa(c, a, H + 0.75, 1.5, M, -0.3)
  }
  for (const [a, b] of [[P[0], P[1]], [P[2], P[3]]]) c.moldura(a + 0.5, b - 0.5, y0 + 6.05, 0.3, 0.25, 0, M)
  balcon(c, m - 4.75, m + 4.75, y0 + 6.42, M, 1, 0.2, [true, true], true)
  for (const a of [3.2, L - 3.2]) { balcon(c, a - 1.35, a + 1.35, y0 + 6.42, M, 0.9, 0.2, [true, true], true); guardapolvo(c, a - 1.1, a + 1.1, y0 + 9.75, 0.75, T, 4); c.moldura(a - 1.35, a + 1.35, y0 + 4.05, 0.36, 0.42, 0, M) }
  guardapolvo(c, m - 4.6, m + 4.6, y0 + 9.75, 1.25, T, 13)
  c.moldura(-0.3, L + 0.3, H + 0.15, 0.55, 0.5, 0, M).bloque(0.03, L, H, H + 0.75, -0.45, 0, K).bloque(-0.05, L + 0.05, H + 0.75, H + 0.92, -0.5, 0.08, M)
  for (const a of [1.4, 9.2, L - 9.2, L - 1.4]) gargola(c, a, H - 0.75, T, 1.2)
  farol(c, 0.9, y0 + 3.9); farol(c, L - 1, y0 + 3.9)
  // Costado a Guillermo Prieto: mampostería, contrafuertes, ventanas tapiadas y óculos
  const w = t.lienzo('tosco', O), q = t.lienzo('cantera', O), W = w.largo, n = 8, paso = (W - 3.4) / n
  const puerta: Vano = { a: 1.7 + paso * 0.5, w: 2.7, y: t.suelo(-185, 219), h: 3.9, arco: 1.35, tipo: 'puerta', hoja: '#4c3a30', j: 0.4 }
  abre(t, O, 'tosco', 0, W, y0 - 6, H, T, [puerta], { marco: M })
  veces(n + 1, i => {
    const a = 1.7 + i * paso
    if (i < n) {
      const b = a + paso / 2
      q.pon(new THREE.CircleGeometry(0.62, 16), '#3f3531', b, H - 2, 0.05).pon(new THREE.TorusGeometry(0.72, 0.14, 5, 18), M, b, H - 2, 0.05)
      if (i) q.bloque(b - 0.85, b + 0.85, y0 + 3.6, y0 + 6.4, 0, 0.05, '#c4ad9c').bloque(b - 1.1, b + 1.1, y0 + 6.4, y0 + 6.75, 0, 0.14, M).bloque(b - 1.1, b + 1.1, y0 + 3.3, y0 + 3.6, 0, 0.14, M)
      gargola(q, b, H - 0.6, T, 1.1)
    }
    if (i && i < n) { w.bloque(a - 0.6, a + 0.6, y0 - 6, H - 1.5, 0, 0.75, T); corre(q, a - 0.62, a + 0.62, [[0, H - 1.5], [0.8, H - 1.5], [0.1, H - 0.6], [0, H - 0.6]], M) }
    if (i % 2 === 0) copa(q, a, H + 0.7, 1.3, M, -0.3)
  })
  q.moldura(0, W, H + 0.1, 0.4, 0.35, 0, M).bloque(0, W, H, H + 0.7, -0.45, 0, T).bloque(0, W, H + 0.7, H + 0.84, -0.5, 0.06, M)
  volumen(t, OCAMPO, { y0: y0 - 6, y1: H, color: '#bda999', techo: '#b8afa4', clase: 'tosco' }, [0, 3])
  // Caja de la sala, más alta que la fachada
  const sala: Punto[] = [[-182.6, 181], [-165.1, 180.5], [-164.2, 221.6], [-181.6, 221.8]]
  volumen(t, sala, { y0: H - 1, y1: y0 + 17.6, color: '#a39c94', clase: 'muro', techo: '#b8afa4', pretil: 0.5, corona: '#8e8780' })
  volumen(t, [[-180, 206], [-167.4, 205.7], [-167, 219.6], [-179.6, 219.9]], { y0: y0 + 17, y1: y0 + 19.6, color: '#aca59d', clase: 'muro', techo: '#c2bab0', pretil: 0.3 })
}

// ---------------------------------------------------------------- Mercado de Dulces y Artesanías
const TOSCA = '#ac9c90', LADRILLO = '#b5a298'
const PONIENTE = (y: number) => -377.4 + (y - 115.2) * 0.01816, ORIENTE = (y: number) => y < 219 ? -368.6 + (y - 124.8) * 0.0165 : -370.6 + (y - 219) * 0.021
function toldo(t: Taller, q: Lado, a0: number, a1: number, y: number, vuelo: number, color: string, faldon = 0.5) {
  const l = t.lienzo('liso', q)
  corre(l, a0, a1, [[-0.3, y + 0.85], [vuelo, y + faldon], [vuelo, y], [vuelo - 0.05, y], [vuelo - 0.05, y + faldon - 0.05], [-0.3, y + 0.75]], color)
}
function mercado(t: Taller) {
  const piso = t.suelo(-365, 114.5), alto = piso + 6.3
  const cabeza: Punto[] = [[-377.4, 115.2], [-353, 114.7], [-352.9, 124.4], [-368.6, 124.8], [-377.2, 125]]
  const Q = lados(cabeza) as Lado[], c = t.lienzo('tosco', Q[0]), l = t.lienzo('liso', Q[0]), L = c.largo
  const ejes = [3.5, 9.6, 15.5, 21.2], anchos = [4.7, 4.5, 4.3, 3.9]
  abre(t, Q[0], 'tosco', 0, L, piso - 3, alto, TOSCA, ejes.map((a, i): Vano => ({ a, w: anchos[i], y: piso, h: i ? 4.3 : 4.6, arco: anchos[i] / 2, tipo: 'abierto', j: 0.34 })), { marco: '#a49186', sale: 0.05, piedra: 'tosco' })
  // La nave interior, con sus puestos iluminados al fondo
  l.bloque(0.6, L - 0.5, piso - 0.5, piso + 0.06, -8.8, -0.1, '#9a5540').bloque(0.6, L - 0.5, alto - 1.2, alto - 1.1, -8.8, -0.45, '#d8cfc0')
  t.lienzo('vidrio', Q[0]).bloque(0.6, L - 0.5, piso, piso + 3.6, -4.1, -4, '#6b5a43')
  l.bloque(0.6, L - 0.5, piso + 3.6, alto - 1.1, -4.1, -4, '#4d4038')
  ejes.forEach((a, i) => {
    const w = anchos[i]
    toldo(t, Q[0], a - w / 2 + 0.05, a + w / 2 - 0.05, piso + 2.35, 1.05, VERDE, 0.72)
    if (i) barandal(t.lienzo('cantera', Q[0]), a - w / 2 + 0.1, a + w / 2 - 0.1, piso, piso + 2.5, -0.3, 0.2, '#38403c')
    else veces(3, k => l.bloque(a - 1.9 + k * 1.35, a - 0.95 + k * 1.35, piso, piso + 1.1 + k * 0.25, -1.2, -0.6, ['#c9793f', '#b5424a', '#d9b25a'][k]))
  })
  letrero(l, 'MERCADO DE DULCES', ejes[0], piso + 2.74, 0.27, '#f3f1ea', 1.07); letrero(l, 'Y ARTESANIAS', ejes[0], piso + 2.42, 0.24, '#f3f1ea', 1.07)
  for (const a of [6.55, 12.6]) gargola(t.lienzo('cantera', Q[0]), a, alto - 0.35, '#a3948a', 0.9)
  farol(t.lienzo('cantera', Q[0]), 6.55, alto - 1.7); farol(t.lienzo('cantera', Q[0]), 18.5, alto - 1.7)
  const corona = (q: Lado, y: number) => { const m = t.lienzo('tosco', q); m.bloque(0, m.largo, y, y + 0.22, -0.5, 0.07, LADRILLO).bloque(0, m.largo, y + 0.22, y + 0.3, -0.4, 0, '#a59186') }
  // Contrafuerte de la esquina
  c.bloque(0, 1, piso - 3, piso + 2.1, 0, 0.3, TOSCA); c.bloque(-0.02, 1.05, piso + 2.1, piso + 2.25, 0, 0.35, '#a49186')
  Q.forEach((q, i) => {
    if (i === 3) return
    corona(q, alto)
    if (i) { const m = t.lienzo('tosco', q); m.bloque(0, m.largo, piso - 3, alto, -0.45, 0, TOSCA) }
  })
  t.losa('liso', cabeza, alto - 0.35, '#b39a8a')
  // La galería baja por Gómez Farías en tramos, siguiendo la pendiente
  const Y = [125, 149.5, 174, 198.5, 219, 247.35]
  veces(5, i => {
    const [y0, y1] = [Y[i], Y[i + 1]], x = [PONIENTE(y0), ORIENTE(y0 + 0.1), ORIENTE(y1 - 0.1), PONIENTE(y1)]
    const tramo: Punto[] = [[x[0], y0], [x[1], y0], [x[2], y1], [x[3], y1]], s = t.suelo(x[0], (y0 + y1) / 2), H = s + 6.4, q = lados(tramo) as Lado[]
    const p = t.lienzo('tosco', q[3]), n = Math.round(p.largo / 4.9), w = p.largo / n
    abre(t, q[3], 'tosco', 0, p.largo, s - 4, H, TOSCA, Array.from({ length: n }, (_, k): Vano => ({ a: (k + 0.5) * w, w: 3.1, y: s + 1.4, h: 3.5, arco: 1.55, tipo: 'abierto', j: 0.3 })), { marco: '#a49186', sale: 0.05, piedra: 'tosco' })
    t.lienzo('vidrio', q[3]).bloque(0.5, p.largo - 0.5, s + 1, H - 1, -0.62, -0.55, '#5d5140')
    veces(n, k => { barandal(t.lienzo('cantera', q[3]), (k + 0.5) * w - 1.5, (k + 0.5) * w + 1.5, s + 1.4, s + 4.2, -0.25, 0.3, '#2f4a40'); if (k % 2) gargola(t.lienzo('cantera', q[3]), k * w, H - 0.5, '#a3948a', 0.8) })
    const e = t.lienzo('tosco', q[1]), z = t.suelo(x[1], (y0 + y1) / 2)
    abre(t, q[1], 'tosco', 0, e.largo, z - 4, H, TOSCA, Array.from({ length: n }, (_, k): Vano => ({ a: (k + 0.5) * w * e.largo / p.largo, w: 2.8, y: z + 0.9, h: 3.4, arco: 1.4, tipo: 'ciego', hoja: '#3f3a34' })), {})
    for (const k of [0, 2]) { const m = t.lienzo('tosco', q[k]); m.bloque(0, m.largo, s - 4, H, -0.4, 0, TOSCA) }
    for (const r of q) corona(r, H)
    t.losa('liso', tramo, H - 0.3, '#b39a8a')
  })
  // Jardineras con seto y cerca baja de aros, y el módulo de información
  for (const [x0, y0, x1, y1] of [[-371, 103.6, -357, 110.1], [-371.4, 85.5, -357.2, 94.3]]) {
    const r: Punto[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], s = nivel(r, t.suelo), m = t.liso
    t.tosco.caja(x1 - x0 + 0.5, y1 - y0 + 0.5, s - 1.5, s + 0.12, (x0 + x1) / 2, -(y0 + y1) / 2, '#a3917f')
    m.caja(x1 - x0, y1 - y0, s, s + 0.2, (x0 + x1) / 2, -(y0 + y1) / 2, PASTO)
    veces(4, i => m.add(new THREE.IcosahedronGeometry(0.85, 1).scale(1.25, 0.95, 1.1), i % 2 ? SETO : '#5d7a3c', x0 + 2 + i * (x1 - x0 - 4) / 3, s + 0.6, -(y0 + 1.6 + (i % 2) * (y1 - y0 - 3.2))))
    for (const q of lados(r) as Lado[]) {
      const v = t.lienzo('liso', q), n = Math.round(v.largo / 0.85), w = v.largo / n
      veces(n, i => v.pon(new THREE.TorusGeometry(w * 0.52, 0.022, 3, 6, Math.PI), '#2e5a4a', (i + 0.5) * w, s + 0.3, 0.12))
      v.bloque(0, v.largo, s + 0.26, s + 0.31, 0.1, 0.14, '#2e5a4a')
    }
  }
  const k: Lado = [[-363.6, 110.9], [-358.8, 110.8]], m = t.lienzo('liso', k), s = t.suelo(-361, 111)
  m.bloque(0, 4.8, s - 0.5, s + 2.7, -2, 0, '#7f9993').bloque(1.3, 4.6, s + 1, s + 2.4, 0, 0.03, '#2d2f2e').bloque(-0.1, 4.9, s + 2.7, s + 2.82, -2.1, 0.1, '#5f7a73')
  toldo(t, k, 1.2, 4.8, s + 2, 1.1, VERDE, 0.3)
}

// ---------------------------------------------------------------- Cinépolis Centro
const CINE: Punto[] = [[-369.2, 271.2], [-335.1, 270.9], [-334.6, 328.3], [-368.6, 328.6]]
function cine(t: Taller) {
  const [S, E, , O] = lados(CINE) as Lado[], y0 = t.suelo(-352, 270.5) + 0.05, K = '#d9c0aa', M = '#e5cfbd', H = y0 + 9.1, c = t.lienzo('cantera', S), l = t.lienzo('liso', S), L = c.largo, m = L / 2, w = 4.1, A = m - 2 * w, B = m + 2 * w, P = y0 + 1.15
  const chica = (a: number): Vano => ({ a, w: 1.05, y: y0 + 3.35, h: 1.75, tipo: 'reja', j: 0.3 }), lateral = [1.55, 4, 6.45]
  for (const [a0, a1, v] of [[0, A, lateral.map(chica)], [B, L, lateral.map(a => chica(L - a))]] as [number, number, Vano[]][]) {
    abre(t, S, 'cantera', a0, a1, y0 - 3, H, K, v, { marco: M, sale: 0.12, cristal: '#33403f', f: 0.35 })
    for (const q of v) c.bloque(q.a - 0.95, q.a + 0.95, q.y - 0.16, q.y, 0.35, 0.6, M)
    c.moldura(a0 - 0.1, a1 + 0.1, H - 0.9, 0.25, 0.14, 0.35, M).moldura(a0 - 0.2, a1 + 0.2, H + 0.1, 0.5, 0.5, 0.35, M)
  }
  for (const a of [A, B]) { const s = a === A ? 1 : -1; c.bloque(Math.min(a, a + s * 0.02), Math.max(a, a + s * 0.02), y0 - 3, H, -0.4, 0.34, K) }
  // Pórtico de cuatro arcos sobre tres columnas toscanas; los extremos descansan en ménsulas
  const r = w / 2 - 0.27, imp = y0 + 3.45, s = forma([[A, H], [A, imp]])
  veces(4, i => s.lineTo(A + (i + 0.5) * w - r, imp).absarc(A + (i + 0.5) * w, imp, r, Math.PI, 0, true))
  s.lineTo(B, imp).lineTo(B, H).closePath()
  c.pon(saca(s, 0.55, 12), K, 0, 0, -0.55)
  veces(4, i => c.pon(saca(new THREE.Shape().absarc(0, 0, r + 0.25, 0, Math.PI, false).absarc(0, 0, r, Math.PI, 0, true) as THREE.Shape, 0.06, 12), M, A + (i + 0.5) * w, imp, 0))
  for (const i of [1, 2, 3]) {
    const a = A + i * w, tubo = (r0: number, r1: number, p: number, q: number) => c.pon(new THREE.CylinderGeometry(r1, r0, q - p, 14), M, a, (p + q) / 2, -0.27)
    c.bloque(a - 0.36, a + 0.36, y0 - 1, y0 + 0.38, -0.63, 0.09, M); tubo(0.34, 0.3, y0 + 0.38, y0 + 0.55); tubo(0.27, 0.23, y0 + 0.55, imp - 0.42); tubo(0.27, 0.27, imp - 0.47, imp - 0.4); tubo(0.24, 0.34, imp - 0.36, imp - 0.2)
    c.bloque(a - 0.37, a + 0.37, imp - 0.2, imp, -0.64, 0.1, M)
  }
  for (const a of [A + 0.15, B - 0.15]) { c.bloque(a - 0.2, a + 0.2, imp - 0.2, imp, -0.55, 0.12, M); c.pon(new THREE.SphereGeometry(0.24, 8, 6).scale(1, 1.4, 1), M, a, imp - 0.42, -0.05) }
  veces(7, i => c.bloque(A, B, y0 - 1, y0 + 0.17 * (i + 1), -0.45 - (i + 1) * 0.3, -0.12 - i * 0.3, i % 2 ? '#a39184' : '#ad9b8d'))
  l.bloque(A, B, y0 - 1, P + 0.04, -6.5, -2.5, '#a08f83').bloque(A, B, y0 + 5.45, y0 + 5.6, -6.5, -0.55, '#c9ab8c').bloque(A, B, y0 + 3.9, y0 + 5.5, -5.6, -5.45, '#c3a484')
  for (const [a, b] of [[A - 0.3, A], [B, B + 0.3]]) c.bloque(a, b, y0, y0 + 5.6, -6.5, -0.5, K)
  t.lienzo('vidrio', S).bloque(A, B, P, y0 + 3.9, -5.6, -5.5, '#5e6b70')
  t.lienzo('muro', S).bloque(A + 0.03, A + 0.1, P + 0.4, P + 2.1, -3.8, -2.6, '#2b3338').bloque(B - 0.1, B - 0.03, P + 0.4, P + 2.1, -3.8, -2.6, '#2b3338')
  c.moldura(A, B, H - 1.35, 0.22, 0.14, 0, M).moldura(A, B, H - 0.75, 0.22, 0.14, 0, M).moldura(A, B, H + 0.1, 0.5, 0.4, 0, M)
  // Escudo central que baja del remate
  c.bloque(m - 0.55, m + 0.55, H - 1.35, H - 0.3, 0, 0.2, M).pon(saca(forma([[-0.55, 0], [-0.62, -0.35], [-0.35, -0.6], [-0.3, -0.9], [0, -1.05], [0.3, -0.9], [0.35, -0.6], [0.62, -0.35], [0.55, 0]]), 0.16), M, m, H - 1.35, 0)
  for (const a of [-1, 0, 1]) gargola(c, m + a * w, y0 + 6.1, '#c9ae98', 0.95)
  for (const a of [A - 0.7, B + 0.7]) farol(c, a, y0 + 5, 0.35)
  for (const a of [2.8, L - 2.8]) farol(c, a, y0 + 6.3, 0.35)
  for (const a of [0.7, A - 0.4, m, B + 0.4, L - 0.7]) copa(c, a, H + 0.1, 1.15, M, a === m ? 0 : 0.2)
  // Costado oriente: aplanado claro sobre guardapolvo olivo, con ventanas de dos en dos
  const e = t.lienzo('liso', E), LE = e.largo, z = t.suelo(-334.5, 280)
  const F = (a: number, y: number): Vano => ({ a, w: 1.15, y, h: 1.8, hoja: '#5d6a68', j: 0.28 })
  abre(t, E, 'liso', 0, 11, y0 - 4, H, '#d6cccb', [F(3.2, y0 + 3.05), F(8, y0 + 3.05), F(3.2, y0 + 6.1), F(8, y0 + 6.1)], { marco: K, cristal: '#414d4e', f: 0.03 })
  e.bloque(11, LE + 0.03, y0 - 6, H - 0.9, -0.4, 0.03, '#d6cccb')
  pared(e, 0.02, LE + 0.05, z - 5, y0 + 2.95, '#b0a26f', [], 0.08, 0.08)
  t.lienzo('cantera', E).moldura(-0.3, 11.2, H + 0.1, 0.5, 0.45, 0, M); copa(t.lienzo('cantera', E), 10.6, H + 0.1, 1.15, M, -0.1)
  for (const a of [19, 31, 43]) farol(t.lienzo('cantera', E), a, y0 + 3.4)
  volumen(t, CINE, { y0: y0 - 6, y1: H - 1, color: '#d9d2cc', techo: '#c9c1b4', pretil: 0.3 }, [0, 1])
  t.lienzo('liso', O).bloque(45, t.lienzo('liso', O).largo, y0, H, -0.4, 0.02, '#d9d2cc')
  // Volumen blanco de las salas y terraza con barandal de vidrio
  volumen(t, [[-345, 283], [-335.4, 282.9], [-335.1, 296], [-345, 296]], { y0: H - 2, y1: H + 4.6, color: '#eceae6', techo: '#d8d4cd', pretil: 0.3 })
  volumen(t, [[-368.6, 296], [-335.1, 296], [-334.9, 328], [-368.3, 328.2]], { y0: H - 2, y1: H + 2.6, color: '#e2ded8', techo: '#cfcac2', pretil: 0.4 })
  t.losa('muro', [[-368.8, 271.6], [-335.4, 271.4], [-335.3, 296], [-368.6, 296]], H + 0.06, '#a8a097')
  for (const [q, a0, a1, f] of [[S, 1.2, L - 1.2, -0.15], [E, 1, 11, -0.35]] as [Lado, number, number, number][]) {
    t.lienzo('vidrio', q).bloque(a0, a1, H + 0.15, H + 1.05, f - 0.03, f, '#c9d6d8')
    t.lienzo('muro', q).bloque(a0, a1, H + 1.05, H + 1.1, f - 0.05, f + 0.02, '#c9ced0')
  }
  // La lona tensada: seis paños sobre costillas curvas, que suben hacia el oriente
  const nudo = (u: number, v: number): [number, number, number] => { const b = u * 6, g = Math.abs(Math.sin(b * Math.PI)); return [-367.8 + u * 24.5, H + 2.7 + u * 2.7 + Math.sin(v * Math.PI) * 1.5 + g * 0.45 + v * 0.5, -(271.9 + v * 19 + Math.sin(b * Math.PI) ** 2 * (v < 0.5 ? 0.7 : -0.7))] }
  manta(t, 'liso', 24, 8, nudo, '#efe7d6', 0.07, '#fffaf0')
  veces(7, i => {
    veces(6, k => barra(t, 'muro', nudo(i / 6, k / 6), nudo(i / 6, (k + 1) / 6), 0.09, '#d8d3c8'))
    if (i % 2 === 0) for (const v of [0.12, 0.92]) { const p = nudo(i / 6, v); barra(t, 'muro', [p[0], H, p[2]], p, 0.1, '#cfcac0', 7) }
  })
}

// ---------------------------------------------------------------- Museo del Estado
const ESTADO: Punto[] = [[-184.3, 255.8], [-184.7, 222.7], [-173.5, 222.5], [-173.5, 226.2], [-167.6, 226.1], [-167.6, 222.4], [-140.3, 222.1], [-140.2, 228.4], [-144, 228.5], [-143.7, 255.4]]
const PATIOS_ESTADO: Punto[][] = [[[-173.2, 248.1], [-164.9, 247.9], [-165.1, 238], [-173.4, 238.1]], [[-150.9, 245.8], [-151, 233.2], [-155.2, 233.2], [-155.1, 245.8]], [[-161.2, 227.6], [-157.2, 227.5], [-157.3, 222.9], [-161.3, 222.9]], [[-147.1, 227.1], [-147.2, 222.6], [-151.2, 222.6], [-151.1, 227.1]]]
function museoEstado(t: Taller) {
  const q = lados(ESTADO) as Lado[], O = q[0], N = q[9], K = '#ebdfc6', M = '#c2a994', s0 = t.suelo(-184.5, 256), H = s0 + 8.9, U = s0 + 4.85
  const co = t.lienzo('cantera', O), cn = t.lienzo('cantera', N), LO = co.largo, LN = cn.largo
  const alta = (a: number): Vano => ({ a, w: 1.15, y: U, h: 2.45, j: 0.26, tablero: 0.7 })
  const pie = (l: Lienzo, a: number) => { const [x, z] = l.en(a, 0.5); return t.suelo(x, -z) + 0.1 }
  const baja = (l: Lienzo, a: number, w: number, h: number, tipo: Vano['tipo'], alza = 0, j = 0.42): Vano => ({ a, w, y: pie(l, a) + alza, h, tipo, j, tablero: tipo === 'ventana' ? 0.8 : 0, hoja: tipo === 'puerta' ? '#54382a' : undefined })
  abre(t, O, 'liso', 0, LO, s0 - 4, H, K, [
    ...[1.7, 4.2, 13.6, 21.6, 24.6].map(alta), baja(co, 2.2, 1.5, 2.9, 'puerta'), baja(co, 6, 1.3, 2.9, 'puerta'), baja(co, 9.6, 1.6, 3, 'ventana', 0.35, 0.55), baja(co, 13.4, 1.5, 3, 'ventana', 0.3, 0.55),
    baja(co, 17.4, 1.75, 2.9, 'puerta', 0, 0.5), baja(co, 22, 2, 2.2, 'ventana', 0.45, 0.45), baja(co, 25.4, 1.2, 2.5, 'puerta', 0, 0.36), baja(co, 29, 1.2, 2.35, 'puerta', 0, 0.34),
  ], { marco: M, sale: 0.07 })
  abre(t, N, 'liso', 0, LN, s0 - 4, H, K, [
    ...[2.6, 7, 11.4, 15.8].map((a): Vano => ({ ...alta(a), y: U + 0.5, h: 1.95, tablero: 0 })), ...[LN - 19.6, LN - 14.6, LN - 9.4, LN - 2.3].map(alta),
    baja(cn, LN - 5, 1.7, 3, 'puerta', 0, 0.55), baja(cn, LN - 10, 1.2, 2.7, 'ventana', 0.4), ...[3, 8.2, 13.4, 18.8, 24].map(a => baja(cn, a, 1.15, 1.9, 'reja', 1.1, 0.32)),
  ], { marco: M, sale: 0.07 })
  // Balcón en escuadra de la esquina, con su guardapolvo
  balcon(cn, LN - 5.4, LN + 0.9, U, M, 0.9, 0.28, [true, false]); balcon(co, -0.84, 5.6, U - 0.004, M, 0.9, 0.28, [false, true])
  guardapolvo(cn, LN - 4.4, LN + 0.75, U + 3, 0.75, '#b39c8a', 5); guardapolvo(co, -0.7, 5.4, U + 2.99, 0.75, '#b39c8a', 7)
  for (const a of [LN - 19.6, LN - 14.6, LN - 9.4]) balcon(cn, a - 1.2, a + 1.2, U, M, 0.7, 0.28)
  balcon(co, 12, 15.2, U, M, 0.8, 0.28); balcon(co, 20.2, 26, U, M, 0.85, 0.28); guardapolvo(co, 20.2, 26, U + 3, 1.1, '#b39c8a', 8)
  for (const a of [2.6, 7, 11.4, 15.8, LN - 19.6, LN - 14.6, LN - 9.4]) cn.moldura(a - 1, a + 1, U + 3.2, 0.22, 0.24, 0, M)
  co.moldura(12.5, 14.7, U + 3.2, 0.22, 0.24, 0, M)
  veces(9, i => gargola(cn, 1.6 + i * 4.6, H - 0.15, '#a8917f', 1.15)); veces(7, i => gargola(co, 7 + i * 4.2, H - 0.15, '#a8917f', 1.15))
  farol(cn, LN - 7, U - 1.2); farol(co, 7.8, U - 1.2); farol(co, 11.5, U - 0.7)
  for (const [l, L] of [[co, LO], [cn, LN]] as [Lienzo, number][]) l.bloque(-0.05, L + 0.05, H + 0.5, H + 0.62, -0.5, 0.1, M)
  t.lienzo('liso', O).bloque(0, LO, H, H + 0.5, -0.4, 0, K); t.lienzo('liso', N).bloque(0, LN, H, H + 0.5, -0.4, 0, K)
  volumen(t, ESTADO, { y0: s0 - 1, y1: H - 0.1, color: K, techo: '#a58c80', pretil: 0.6, patios: PATIOS_ESTADO }, [0, 9])
  for (const r of PATIOS_ESTADO) t.losa('cantera', r, nivel(r, t.suelo) + 0.05, '#b9a596')
  // Corredor del patio principal
  for (const l of lados(PATIOS_ESTADO[0], true) as Lado[]) {
    const c = t.lienzo('cantera', l), y = nivel(PATIOS_ESTADO[0], t.suelo) + 0.05, w = c.largo / 3
    veces(3, i => { const v: Vano = { a: (i + 0.5) * w, w: w * 0.74, y, h: 3.1, arco: w * 0.37 }; c.pon(new THREE.ShapeGeometry(forma(perfil(v))), '#57443a', v.a, y, 0.05); marco(c, v, 0.25, M, 0, 0.12); c.bloque(v.a - 0.6, v.a + 0.6, y + 4.3, y + 6.2, 0, 0.05, '#4a3a32').moldura(v.a - 0.9, v.a + 0.9, y + 6.6, 0.25, 0.25, 0, M) })
  }
}

// ---------------------------------------------------------------- Centro Administrativo de Morelia
const PANEL = '#cbbaa6', PIEDRA_CAM = '#b9aa98', VIDRIO_CAM = '#5b6f78'
/** Muro de paneles con ranuras de piso a techo: dos ventanas con un tablero oscuro en medio. */
function ranuras(t: Taller, q: Lado, y0: number, y1: number, ejes: number[], ancho = 0.95) {
  const m = t.lienzo('muro', q), v = t.lienzo('vidrio', q), b = y0 + 0.55, h = y1 - y0 - 1.25
  pared(m, 0, m.largo, y0, y1 + 0.7, PANEL, ejes.map((a): Vano => ({ a, w: ancho, y: b, h })), 0, 0.55)
  for (const a of ejes) { v.bloque(a - ancho / 2, a + ancho / 2, b, b + h, -0.62, -0.5, VIDRIO_CAM); m.bloque(a - ancho / 2, a + ancho / 2, b + h * 0.42, b + h * 0.58, -0.5, -0.42, '#454b50') }
  // Juntas de los paneles
  for (const y of [0.36, 0.68]) m.bloque(0, m.largo, y0 + (y1 - y0) * y - 0.015, y0 + (y1 - y0) * y + 0.015, -0.2, 0.03, '#a99a89')
}
/** Ranuras repartidas sin ritmo fijo, siempre las mismas. */
const sueltas = (L: number, semilla: number) => { const r: number[] = []; for (let a = 2.2, i = semilla; a < L - 1.8; i++) { r.push(a); a += [1.9, 3.1, 1.9, 4.6, 2.4, 3.6][i * 5 % 6] } return r }
function lucernario(t: Taller, x0: number, x1: number, y0: number, y1: number, y: number) {
  t.muro.caja(x1 - x0, y1 - y0, y, y + 0.7, (x0 + x1) / 2, -(y0 + y1) / 2, '#d8d2c8'); t.vidrio.caja(x1 - x0 - 0.5, y1 - y0 - 0.5, y + 0.6, y + 1, (x0 + x1) / 2, -(y0 + y1) / 2, '#8fa6ad')
}
const rect = (x0: number, y0: number, x1: number, y1: number): Punto[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
function arbolito(t: Taller, x: number, y: number, z: number, h: number) { t.arbol(x, y, h, 0.9, z) }
function cam(t: Taller) {
  const D = -16.1, B = -18.95, m = t.muro
  // Basamento de paneles hacia las calles y cubierta de la plaza alta
  const base = (r: Punto[], y: number, color = '#b7aea2', pretil = 1) => volumen(t, r, { y0: -26, y1: y, color: PIEDRA_CAM, clase: 'muro', techo: color, pretil })
  base(rect(-469.6, 389.25, -427, 463), D); base(rect(-401.5, 411.4, -381.6, 488), D, '#b7aea2', 0.6)
  volumen(t, rect(-463.4, 485, -387.4, 493), { y0: -27, y1: -19.6, color: PIEDRA_CAM, clase: 'muro', techo: '#aaa196', pretil: 1 })
  t.losa('muro', rect(-427, 389.25, -401.5, 416), D, '#b7aea2')
  t.losa('muro', rect(-427, 416, -401.5, 485), B, '#a9a196')
  // Plaza escalonada: gradas anchas, descanso, y a un lado la escalera con su jardinera
  veces(5, i => m.caja(20.7, 1.7, B - 0.5, D - 0.36 * i - 0.3, -416.55, -(416.8 + i * 1.7), i % 2 ? '#bcb4a9' : '#b2aa9f'))
  m.caja(19.3, 7, B - 0.5, D - 1.95, -417.2, -428, '#b9b1a6')
  veces(4, i => m.caja(19.3, 0.6, B - 0.5, D - 1.95 - 0.18 * (i + 1), -417.2, -(431.8 + i * 0.6), i % 2 ? '#aaa297' : '#bcb4a9'))
  veces(16, i => m.caja(4, 0.5, B - 0.5, D - 0.168 * (i + 1), -404.2, -(416.2 + i * 0.5), i % 2 ? '#aaa297' : '#c0b8ad'))
  m.caja(1.3, 24, B - 0.4, B + 1.15, -406.9, -437, PANEL); veces(13, i => t.liso.add(new THREE.IcosahedronGeometry(0.65, 0), i % 2 ? SETO : '#6f8748', -406.9, B + 1.5, -(427.5 + i * 1.6)))
  m.caja(0.5, 47, B, D + 1, -427.2, -439.5, PANEL)
  veces(20, i => t.liso.add(new THREE.IcosahedronGeometry(0.5, 0), i % 3 ? SETO : '#6f8748', -428, D + 0.8, -(417.5 + i * 2.3)))
  t.lienzo('muro', [[-426, 416.1], [-407, 416.1]]).bloque(0, 19, D + 0.95, D + 1, -0.03, 0.03, '#4c5053').bloque(0, 19, D + 0.5, D + 0.53, -0.02, 0.02, '#4c5053')
  veces(7, i => m.caja(0.06, 0.06, D, D + 1, -426 + i * 3.16, -416.1, '#4c5053'))
  for (const [x, y] of [[-424, 408], [-418, 408], [-412, 408], [-433, 424], [-433, 433], [-433, 442], [-433, 451], [-443, 428], [-443, 440], [-443, 452]]) { m.caja(1.9, 1.9, D, D + 0.95, x, -y, '#cfc3b3'); arbolito(t, x, y, D + 0.9, 3.4) }
  for (const y of [420, 428, 436, 444, 452]) m.caja(3.4, 0.6, D, D + 0.48, -437.5, -y, '#ddd4c7')
  // Alas: planta baja remetida de vidrio, columnas y el volumen de paneles volado
  const ala = (r: Punto[], hueco: Punto[], y0: number, y1: number, ejes: number[][]) => {
    ;(lados(r) as Lado[]).forEach((q, i) => ranuras(t, q, y0, y1, ejes[i]))
    t.losa('muro', r, y1, '#c9c5be').losa('muro', [...r], y0 + 0.02, '#d8d0c5')
    plafon(t, r, y0, '#bfb5a8')
    for (const q of lados(hueco) as Lado[]) { const v = t.lienzo('vidrio', q); v.bloque(0, v.largo, D, y0, -0.2, 0, '#3f4c52') }
  }
  const E = rect(-401, 413, -387, 486), O = rect(-467.5, 413, -451, 485), YE = D + 3, YA = D + 10.2
  ala(E, rect(-399, 421, -388.5, 484), YE, YA, [[8.6, 11], sueltas(73, 2), [4, 9.5], sueltas(73, 0)])
  ala(O, rect(-466.5, 420, -452.5, 484), YE, YA + 0.4, [[3.4, 6.4], sueltas(72, 1), [4, 8, 12], sueltas(72, 3)])
  for (const [x, y] of [[-399.8, 414.6], [-388.4, 414.6], [-399.8, 419], [-466, 414.6], [-452.4, 414.6]]) m.add(new THREE.CylinderGeometry(0.34, 0.34, YE - D, 14), '#d5cabb', x, (D + YE) / 2, -y)
  lucernario(t, -395.4, -392.8, 424, 470, YA); lucernario(t, -460.6, -458, 424, 466, YA + 0.4)
  // Sótano acristalado que da a la plaza baja
  const p: Lado = [[-401.6, 463], [-401.6, 428]]; t.lienzo('vidrio', p).bloque(1, 34, B, D - 0.35, 0, 0.12, '#33434a'); veces(9, i => t.lienzo('muro', p).bloque(1 + i * 4.1, 1.12 + i * 4.1, B, D - 0.35, 0.12, 0.2, '#262d31'))
  // Ala norte: cubierta que vuela al frente, macizo de paneles y puente de vidrio
  const N = rect(-451, 461, -412, 485.4), YN = D + 11.2, YB = D + 4.4
  ;(lados(N) as Lado[]).forEach((q, i) => i === 2 ? ranuras(t, q, YB, YN, sueltas(39, 1)) : i === 0 ? ranuras(t, q, YB, YN, []) : ranuras(t, q, YB, YN, []))
  t.losa('muro', N, YN, '#c9c5be'); plafon(t, N, YB, '#bfb5a8')
  for (const q of lados(rect(-438, 464, -413, 485)) as Lado[]) { const l = t.lienzo('muro', q); l.bloque(0, l.largo, -26, YB, -0.4, 0, '#c6b39d'); for (let a = 0.6; a < l.largo; a += 0.62) l.bloque(a, a + 0.03, B, YB, 0, 0.03, '#a08f7c') }
  for (const q of lados(rect(-451, 466, -438, 485)) as Lado[]) t.lienzo('vidrio', q).bloque(0, t.lienzo('vidrio', q).largo, -26, YB, -0.3, 0, '#485860')
  lucernario(t, -444, -420, 471, 474, YN)
  for (const [q, L] of [[[[-412, 464], [-401, 464]], 11], [[[-401, 483], [-412, 483]], 11]] as [Lado, number][]) {
    const l = t.lienzo('muro', q)
    l.bloque(0, L, YA - 1.1, YA + 0.6, -0.4, 0, PANEL).bloque(0, L, YE + 1.5, YE + 2.3, -0.4, 0, '#4d5458'); t.lienzo('vidrio', q).bloque(0, L, YE + 2.3, YA - 1.1, -0.3, -0.1, '#8ea3aa')
    veces(6, i => l.bloque(0.05 + i * 2.17, 0.13 + i * 2.17, YE + 2.3, YA - 1.1, -0.1, -0.03, '#565d61'))
  }
  t.losa('muro', rect(-412, 464, -401, 483), YA + 0.1, '#c9c5be'); plafon(t, rect(-412, 464, -401, 483), YE + 1.5, '#aaa196')
  // Acceso bajo en la esquina suroriente
  const A = rect(-401.5, 389.25, -382.3, 410.6), q = lados(A) as Lado[]
  abre(t, q[3], 'muro', 0, 21.35, -19.5, D + 4.8, PANEL, [3, 7.4, 11.8, 16.2].map((a): Vano => ({ a, w: 2.6, y: D, h: 3, j: 0 })), { madera: '#2e3437', cristal: '#3c484d' })
  volumen(t, A, { y0: -24, y1: D + 4.3, color: PANEL, clase: 'muro', techo: '#c9c5be', pretil: 0.5 }, [3])
}
/** Edificio de la antigua central, al sur del conjunto: aplanado blanco con marcos de cantera y portal sobre Eduardo Ruiz. */
function camSur(t: Taller) {
  const y0 = -13.9, H = y0 + 12.1, K = '#ece6dc', M = '#c39f8b', C = rect(-470.2, 366.2, -383.1, 389.2), q = lados(C) as Lado[], n = 11
  q.forEach((l, i) => {
    const c = t.lienzo('cantera', l), L = c.largo, k = i % 2 ? 3 : n, w = L / k, filas = [y0 + 5.7, y0 + 8.6], bajos: Vano[] = []
    if (i === 0) veces(n, j => bajos.push({ a: (j + 0.5) * w, w: 1.8, y: y0, h: 3, tipo: j % 3 === 1 ? 'puerta' : 'ventana', j: 0.25 }))
    if (i === 2) veces(n, j => bajos.push({ a: (j + 0.5) * w, w: 1.7, y: y0 + 2, h: 2, j: 0 }))
    abre(t, l, 'liso', 0, L, y0 - 6, H, K, [...bajos, ...filas.flatMap(y => Array.from({ length: k }, (_, j): Vano => ({ a: (j + 0.5) * w, w: 1.6, y, h: 1.75, j: 0.34 })))], { marco: M, sale: 0.08, madera: '#51585a' })
    for (let j = 0; j <= k; j++) c.bloque(Math.max(0, j * w - 0.35), Math.min(L, j * w + 0.35), y0 + 5.2, H - 0.5, 0, 0.14, M)
    c.moldura(-0.3, L + 0.3, H + 0.1, 0.8, 0.5, 0, M).bloque(0, L, y0 + 4.95, y0 + 5.25, 0, 0.12, '#a5504a')
    t.lienzo('liso', l).bloque(0, L, H, H + 0.6, -0.4, 0, K)
  })
  t.losa('liso', C, H + 0.04, '#d9d4cb')
  const s: Lado = [[-470.2, 362.3], [-383.1, 362.1]], c = t.lienzo('cantera', s), l = t.lienzo('liso', s), L = c.largo, w = L / 12
  c.bloque(0, L, y0 - 3, y0 + 0.05, -4.2, 0, '#b9a596').bloque(-0.1, L + 0.1, y0 + 4.1, y0 + 4.8, -4.05, 0.15, M); l.bloque(0, L, y0 + 4.8, y0 + 4.9, -4.05, 0, '#c9beb0')
  veces(13, i => { const a = Math.min(L - 0.35, Math.max(0.35, i * w)); c.bloque(a - 0.35, a + 0.35, y0 - 0.5, y0 + 4.1, -0.7, 0, '#cdb09d').bloque(a - 0.45, a + 0.45, y0 + 3.85, y0 + 4.1, -0.8, 0.08, M) })
}

// ---------------------------------------------------------------- Museo de Arte Contemporáneo Alfredo Zalce
const BLANCO = '#f1f0ee', ROSA = '#bd9f92', ROSA2 = '#cbb0a2', TEJADO = '#a07a66', ALERO = '#4a2f27'
/** Gablete apuntado de piedra sobre una ventana. */
function gablete(l: Lienzo, a: number, y: number, w: number, h: number, color: string, f = 0) {
  l.pon(saca(forma([[-w / 2, 0], [-w / 2, 0.12], [0, h], [w / 2, 0.12], [w / 2, 0], [0.2 * w, 0], [0, h * 0.55], [-0.2 * w, 0]]), 0.22), color, a, y, f)
}
/** Escalera recta que baja de z0 a z1 en x, con pasamanos de balaustres inclinado del lado del frente. */
function tramo(t: Taller, x0: number, x1: number, z0: number, z1: number, alto: number, color: string) {
  const n = 11, d = (x1 - x0) / n, s = Math.sign(d)
  veces(n, i => t.cantera.caja(Math.abs(d) + 0.02, z1 - z0, -1.5, alto * (1 - (i + 1) / (n + 1)), x0 + (i + 0.5) * d, (z0 + z1) / 2, i % 2 ? '#a89186' : '#b29b8f'))
  for (const z of [z1 + 0.12]) {
    const c = t.cantera, L = Math.abs(x1 - x0), k = alto / L
    c.add(saca(forma([[0, -1.5], [L, -1.5], [L, 0.1], [0, alto + 0.05]].map(([a, b]): XY => [s * a, b])), 0.24), color, x0, 0, z - 0.12)
    c.add(saca(forma([[0, alto + 0.8], [0, alto + 0.98], [L, 0.98], [L, 0.8]].map(([a, b]): XY => [s * a, b])), 0.3), color, x0, 0, z - 0.15)
    veces(10, i => { const a = (i + 0.6) * L / 10.4; c.add(new THREE.LatheGeometry([[0.07, 0], [0.11, 0.25], [0.05, 0.86]].map(p => new V2(...p as XY)), 5), color, x0 + s * a, alto - a * k + 0.02, z) })
    c.caja(0.42, 0.42, -1.5, 1.2, x1, z, color); c.caja(0.5, 0.5, 1.2, 1.32, x1, z, ROSA2); esfera(t, 0.2, x1, 1.5, z, color, 'cantera')
  }
}
function macaz(t: Taller) {
  const P = 2, A = 6.3, H = 10, W = 16.4, c = t.cantera
  const ventana = (a: number, y: number, h: number, w = 1.15): Vano => ({ a, w, y, h, j: 0.26 })
  const o = { marco: ROSA, madera: '#c9c3b4', cristal: '#8c9591' }
  // Hastial: piedra, con dos tableros encalados y el gran arco ojival ciego
  const h: Lado = lado(0, 6.2, 0.35), l = t.lienzo('cantera', h), b = t.lienzo('liso', h)
  l.pon(saca(forma([[0, -3], [6.2, -3], [6.2, H - 0.2], [3.1, H + 2.9], [0, H - 0.2]]), 0.5), ROSA, 0, 0, -0.5)
  l.bloque(-0.12, 6.32, -3, P, 0, 0.22, '#ab8f83').moldura(-0.15, 6.35, P + 0.12, 0.24, 0.34, 0, ROSA2).moldura(0, 6.2, A - 0.05, 0.4, 0.22, 0, ROSA2)
  for (const [a0, a1] of [[0.75, 5.45]]) b.bloque(a0, a1, P + 0.75, A - 0.7, 0, 0.03, BLANCO)
  const ojo: Vano = { a: 3.1, w: 4.1, y: A + 0.35, h: 4.6, corte: 'ojiva' }
  b.pon(new THREE.ShapeGeometry(forma(perfil(ojo))), BLANCO, 3.1, ojo.y, 0.03); marco(l, ojo, 0.36, ROSA2, 0, 0.16)
  for (const v of [ventana(3.1, P + 0.95, 2.5, 1.2), ventana(3.1, A + 0.75, 2, 0.85)]) {
    l.vano(v.a, v.w, v.y, v.y + v.h, { marco: ROSA, hoja: '#c9c3b4', ceja: v.w > 1 ? 'recta' : undefined })
    t.lienzo('vidrio', h).bloque(v.a - v.w / 2, v.a + v.w / 2, v.y, v.y + v.h, 0.03, 0.064, '#8c9591')
    if (v.w < 1) gablete(l, v.a, v.y + v.h + 0.1, 1.6, 1.05, ROSA, 0.06)
  }
  for (const s of [-1, 1]) corre2(t, [3.1 + s * 3.75, H - 0.55, 0.35], [3.1, H + 3.1, 0.35], ROSA2)
  // Cruz labrada en la clave del arco
  l.bloque(2.98, 3.22, H + 1.35, H + 2.35, 0, 0.14, ROSA2).bloque(2.7, 3.5, H + 1.75, H + 1.95, 0, 0.14, ROSA2)
  // Centro remetido: pórtico abajo y balcón arriba
  const f = lado(6.2, 15.4, -2.4), g = t.lienzo('cantera', f), ejes = [1.6, 4.55, 7.5]
  abre(t, f, 'liso', 0, 9.2, 0, H, BLANCO, [...ejes.map((a): Vano => ({ a, w: 1.25, y: P, h: 2.75, j: 0.3 })), ...ejes.map((a): Vano => ({ a, w: 1.1, y: A, h: 2.1, j: 0.24 }))], o)
  for (const a of ejes) { g.moldura(a - 1.05, a + 1.05, P + 3.4, 0.3, 0.3, 0, ROSA2); gablete(g, a, A + 2.2, 1.9, 1.1, ROSA, 0.02) }
  for (let y = P + 0.4; y < H; y += 0.42) if (Math.abs(y - A) > 0.3) t.lienzo('liso', f).bloque(0, 9.2, y, y + 0.025, 0, 0.012, '#d5d3cf')
  c.caja(9.2, 2.75, -3, P, 10.8, -1.02, ROSA).caja(9.2, 2.6, A - 0.35, A, 10.8, -1.1, ROSA2)
  const z = t.lienzo('cantera', lado(6.2, 15.4, 0.36))
  z.moldura(0, 9.2, P + 0.1, 0.26, 0.16, 0, ROSA2)
  for (const x of [9.35, 12.25]) c.add(new THREE.CylinderGeometry(0.11, 0.14, A - P - 0.35, 10), ROSA2, x, (A + P - 0.35) / 2, 0.02).caja(0.4, 0.4, P, P + 0.3, x, 0.02, ROSA2).caja(0.42, 0.42, A - 0.55, A - 0.35, x, 0.02, ROSA2)
  barandal(z, 0, 9.2, A, A + 1.05, -0.2, 0.16, '#1f1f21')
  for (const [a, e] of [[0.05, 2.9], [6.2, 9.15]]) balaustres(z, a, e, P, 0.95, ROSA, -0.18, 0.34)
  // Doble escalera de piedra desde el descanso central
  c.caja(3.3, 1.95, -2, P, 10.75, 1.3, ROSA); const d = t.lienzo('cantera', lado(9.1, 12.4, 2.28)); balaustres(d, 0, 3.3, P, 0.95, ROSA, -0.15, 0.36)
  tramo(t, 9.1, 5.5, 0.4, 2.1, P, ROSA); tramo(t, 12.4, 16, 0.4, 2.1, P, ROSA)
  // Torreón octagonal con balcón corrido y techo acampanado
  const R = 3.65, cx = 18.7, cz = -0.55, oct = (r: number, k = 0): Punto[] => Array.from({ length: 8 }, (_, i): Punto => { const a = (i + 0.5 + k) * Math.PI / 4; return [cx + Math.cos(a) * r, -(cz - Math.sin(a) * r)] })
  ;(lados(oct(R)) as Lado[]).forEach((q, i) => {
    const k = t.lienzo('cantera', q), L = k.largo, vista = i === 5 || i === 7
    abre(t, q, 'liso', 0, L, 0, H + 0.4, BLANCO, vista ? [ventana(L / 2, P + 0.9, 2.5), ventana(L / 2, A + 0.1, 2.6)] : [], o)
    k.bloque(-0.06, L + 0.06, -3, P, 0, 0.2, '#ab8f83').moldura(-0.12, L + 0.12, P + 0.12, 0.24, 0.32, 0, ROSA2).moldura(-0.1, L + 0.1, H + 0.4, 0.4, 0.25, 0, ROSA2)
    for (const y of [P + 0.12, A]) for (const a of [0.14, L - 0.14]) k.bloque(a - 0.17, a + 0.17, y, y === A ? H + 0.1 : A - 0.35, 0, 0.09, ROSA)
    if (vista) for (const y of [P + 3.75, A + 3.05]) k.moldura(L / 2 - 0.95, L / 2 + 0.95, y, 0.24, 0.26, 0, ROSA2)
  })
  const ANILLO = lados(oct(R + 0.95)) as Lado[]
  c.add(facetas(new THREE.CylinderGeometry(R + 1, R + 0.25, 0.4, 8)), ROSA2, cx, A - 0.2, cz, Math.PI / 8)
  ANILLO.forEach((q, i) => { if (i !== 3) barandal(t.lienzo('cantera', q), 0, t.lienzo('cantera', q).largo, A, A + 1.05, -0.05, 0.17, '#1f1f21') })
  const cono = (p: XY[], color: string) => t.liso.add(facetas(new THREE.LatheGeometry(p.map(q => new V2(...q)), 8)), color, cx, 0, cz, Math.PI / 8)
  cono([[R + 0.95, H + 0.3], [R + 0.95, H + 0.48]], ALERO); cono([[0.1, H + 0.36], [R + 0.95, H + 0.3]], ALERO)
  cono([[R + 1, H + 0.48], [R - 0.35, H + 1.35], [2.1, H + 2.6], [1.1, H + 4.4], [0.5, H + 6.1]], TEJADO)
  c.add(new THREE.CylinderGeometry(0.62, 0.42, 0.7, 8), ROSA, cx, H + 6.4, cz).caja(0.05, 0.05, H + 6.7, H + 7.7, cx, cz, HIERRO)
  // Cuerpos de atrás: crujía al frente, ala suroriente, patio y bloque del fondo
  const muro = (x0: number, x1: number, z0: number, z1: number, y1: number, nx: number, nz: number, pisos: number, sin: number[] = []) => {
    const q = lados(caja(x0, x1, z0, z1)) as Lado[]
    q.forEach((s, i) => {
      if (sin.includes(i)) return
      const k = t.lienzo('cantera', s), L = k.largo, n = i % 2 ? nz : nx, v: Vano[] = []
      for (let p = 0; p < pisos; p++) veces(n, j => v.push(ventana((j + 0.5) * L / n, p ? A : P + 0.7, y1 < 5 ? 1.35 : p ? 2.2 : 2.3, 1.05)))
      abre(t, s, 'liso', 0, L, 0, y1, BLANCO, v, o)
      k.bloque(0, L, -3, P - 0.4, 0, 0.12, '#ab8f83').bloque(0, L, y1 - 0.3, y1, 0, 0.12, ROSA2)
    })
  }
  muro(0, W, -15.4, -0.15, H, 5, 4, 2, [0]); muro(0, 7.6, -36, -15.4, 8.4, 2, 5, 2, [2]); muro(14, W, -36, -15.4, 4.6, 1, 4, 1, [2]); muro(-6, 16.2, -47.2, -36, 6.4, 6, 3, 1)
  const m = t.liso
  // Aleros oscuros y tejados de barro
  const techo = (x0: number, x1: number, z0: number, z1: number, y: number, sube: number, vuelo = 0.6) => { m.caja(x1 - x0 + vuelo * 2, z1 - z0 + vuelo * 2, y, y + 0.14, (x0 + x1) / 2, (z0 + z1) / 2, ALERO); cuatroAguas(m, x1 - x0, z1 - z0, y + 0.14, sube, (x0 + x1) / 2, (z0 + z1) / 2, TEJADO, vuelo + 0.04) }
  techo(6.3, W, -15.2, 0, H, 2.5); techo(0, 7.6, -36.4, -15.6, 8.4, 1.8); techo(14, W, -36.2, -15.8, 4.6, 0.6, 0.4); techo(-6, 16.2, -47.2, -36.2, 6.4, 1.9)
  const s = forma([[-0.5, H - 0.28], [3.1, H + 3.16], [6.7, H - 0.28]])
  m.add(saca(s, 15.5), TEJADO, 0, 0, -15.2)
  m.caja(6.6, 20.6, -0.6, 0.15, 10.8, -25.7, '#a9988c')
  // Escultura y setos del jardín
  const E = '#c79a68', x = 10.75, y = 7.2
  for (const k of [-0.62, 0.62]) c.caja(0.5, 0.45, 0.25, 1.9, x + k, y, E)
  c.add(saca(forma([[-0.87, 0], [-0.8, 0.5], [-0.42, 0.75], [-0.45, 1.5], [0.45, 1.5], [0.42, 0.75], [0.8, 0.5], [0.87, 0], [0.37, 0], [0, 0.4], [-0.37, 0]]), 0.45), E, x, 1.9, y - 0.22).caja(2, 0.8, -0.3, 0.25, x, y, ROSA2)
  for (const k of [-1, 1]) m.add(new THREE.IcosahedronGeometry(1, 1).scale(1.5, 0.75, 0.8), SETO, x + k * 2.6, 0.5, 5.4)
  m.add(new THREE.ConeGeometry(0.9, 3.4, 9), '#5d7a3c', x, 1.9, 4.6)
}
/** Cornisa inclinada de un hastial, de la punta baja al vértice. */
function corre2(t: Taller, a: [number, number, number], b: [number, number, number], color: string) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new THREE.BoxGeometry(L, 0.3, 0.75).rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0]))
  t.cantera.add(g, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] - 0.12)
}

// ---------------------------------------------------------------- Antiguo Hospital Infantil
const HOSP = '#d7d8d8', AZULG = '#4a6d80', VINO = '#8c2f4d', AMARILLO = '#dba93a'
/** Módulos de dos pisos con franja de ventanas de acero en lo alto de cada uno. */
function modulos(t: Taller, q: Lado, y0: number, y1: number, n: number, pisos: number, op: { sin?: number[]; franja?: boolean; alto?: number } = {}) {
  const m = t.lienzo('muro', q), v = t.lienzo('vidrio', q), L = m.largo, w = L / n, hp = (y1 - y0 - 0.5) / pisos, hv = op.alto ?? hp * 0.4
  v.bloque(0, L, y0 - 0.1, y1 - 0.2, -0.4, -0.24, '#6f8289')
  veces(pisos, p => {
    const y = y0 + p * hp + hp - hv - 0.1
    veces(n, i => { if (p || !op.sin?.includes(i)) m.bloque(i * w, (i + 1) * w, y0 + p * hp - (p ? 0.12 : 4), y, -0.42, 0, HOSP) })
    m.bloque(0, L, y + hv, y0 + (p + 1) * hp + (p === pisos - 1 ? 1.1 : 0.05), -0.42, 0.02, HOSP)
    veces(n, i => { for (const k of [0.25, 0.5, 0.75]) m.bloque((i + k) * w - 0.03, (i + k) * w + 0.03, y, y + hv, -0.24, -0.16, '#aab0b1'); m.bloque(i * w, (i + 1) * w, y + hv * 0.4, y + hv * 0.4 + 0.05, -0.24, -0.16, '#aab0b1') })
  })
  if (op.franja) veces(n, i => { if (!op.sin?.includes(i)) for (const [a, b, c] of [[-3, 1.15, AZULG], [1.15, 1.6, AMARILLO], [1.6, 1.78, VINO]] as [number, number, string][]) m.bloque(i * w, (i + 1) * w, y0 + a, y0 + b, 0, 0.05, c) })
  return w
}
const FRENTE_H: Punto[] = Array.from({ length: 16 }, (_, i): Punto => { const u = i / 15, k = 4 * u * (1 - u) * 3.4; return [1162 - 4.5 * u + k * 0.998, -296.4 - 70.4 * u - k * 0.064] })
function hospital(t: Taller) {
  const y0 = t.suelo(1159, -330) + 0.95, H = y0 + 8.3
  const aletas = (q: Lado, y1: number) => t.lienzo('muro', q).bloque(-0.17, 0.17, y0 - 4, y1, -0.1, 0.62, '#e4e5e5').bloque(-0.18, 0.18, y0 - 4, y0 + 1.15, -0.1, 0.66, AZULG)
  // Frente cóncavo de quince módulos; el acceso ocupa tres
  veces(15, i => {
    const q: Lado = [FRENTE_H[i], FRENTE_H[i + 1]], dentro = i > 5 && i < 9
    modulos(t, q, y0, H, 1, 2, { sin: dentro ? [0] : [], franja: true }); if (!(i > 6 && i < 9)) aletas(q, H + 0.5)
    else { t.lienzo('muro', q).bloque(-0.17, 0.17, y0 + 4, H + 0.5, -0.1, 0.62, '#e4e5e5') }
    if (dentro) t.lienzo('muro', q).bloque(0, t.lienzo('muro', q).largo, y0 - 3, y0, -2, 0.02, '#4a4e50')
  })
  const fin: Lado = [[1157.5, -366.8], [1169.9, -367.6]]; aletas(fin, H + 0.5)
  const cuerpo: Punto[] = [...FRENTE_H, [1169.9, -367.6], [1171.6, -341], [1178.4, -341.4], [1178.6, -297.5]]
  ;(lados(cuerpo) as Lado[]).forEach((q, i) => { if (i > 14) modulos(t, q, y0, H, Math.max(1, Math.round(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 4.4)), 2, { franja: i === 15 }) })
  t.losa('liso', cuerpo, H + 0.2, '#b9b6b0')
  // Marquesina inclinada, colgada de tirantes, sobre tres postes
  const e: Lado = [FRENTE_H[6], FRENTE_H[9]], m = t.lienzo('muro', e), L = m.largo
  corre(m, -0.6, L + 0.6, [[-0.2, y0 + 3.5], [5.4, y0 + 4.05], [5.4, y0 + 4.32], [-0.2, y0 + 3.8]], '#e9eaea')
  corre(m, 0, L, [[0.1, y0 + 3.47], [5, y0 + 3.95], [5, y0 + 4], [0.1, y0 + 3.52]], '#a9bdc0')
  for (const a of [0.8, L / 2, L - 0.8]) { m.bloque(a - 0.32, a + 0.32, y0 - 2, y0 + 3.75, 1.6, 2.2, '#e6e7e7').bloque(a - 0.33, a + 0.33, y0 + 2.9, y0 + 3.35, 1.58, 2.22, AZULG); const [x, z] = m.en(a, 0), [u, v] = m.en(a, 5); barra(t, 'muro', [x, H - 0.8, z], [u, y0 + 4.3, v], 0.05, '#dcdddd') }
  escalones(m, -0.3, L + 0.3, y0 - 2, 6, i => y0 - 0.17 * i, i => 2.6 + i * 0.34, 0, ['#5b5f61', '#4d5153'])
  // Cuerpo alto de atrás, con celosía de barro en la azotea, y las alas bajas
  const alto = (r: Punto[], y1: number, pisos: number, techo = '#b9b6b0') => { for (const q of lados(r) as Lado[]) modulos(t, q, y0, y1, Math.max(1, Math.round(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / 5)), pisos, { alto: 1.5 }); t.losa('liso', r, y1 + 0.2, techo) }
  alto([[1187.7, -311.6], [1184.8, -356.6], [1209.3, -358.2], [1204.7, -313.2]], y0 + 12.6, 4)
  alto([[1188, -311.5], [1212.6, -313.2], [1212.9, -303.2], [1188.6, -302.6]], y0 + 14, 4)
  const torre: Punto[] = [[1190, -330], [1189.6, -337], [1201.5, -337.8], [1201.8, -330.8]]
  for (const q of lados(torre) as Lado[]) { const l = t.lienzo('muro', q); l.bloque(0, l.largo, y0 + 12.4, y0 + 14.2, -0.3, 0, '#cfcac2').bloque(0, l.largo, y0 + 14.2, y0 + 15.7, -0.25, -0.05, '#a98a78').bloque(-0.1, l.largo + 0.1, y0 + 15.7, y0 + 15.95, -0.5, 0.15, '#d8d4cc'); for (let a = 0.3; a < l.largo; a += 0.6) l.bloque(a, a + 0.08, y0 + 14.2, y0 + 15.7, -0.05, 0.02, '#d6c6ba') }
  t.losa('liso', torre, y0 + 15.8, '#bdb9b2')
  alto([[1178.6, -297.5], [1178.4, -311], [1188.6, -311.6], [1188.6, -304.6], [1193.8, -304.9], [1193.2, -298.4], [1194.2, -281.4], [1179.7, -280.5]], H - 0.6, 2)
  alto([[1178.4, -311], [1178.4, -341.4], [1185.8, -341.9], [1187.6, -311.6]], y0 + 4, 1)
  alto([[1204.9, -329.9], [1206.9, -353.7], [1221.6, -354.6], [1223.2, -329]], y0 + 4, 1)
  // Explanada con la fuente rectangular y los niños de bronce
  const pl: Punto[] = [[1147, -316], [1144.6, -346], [1158.6, -347], [1160.9, -331], [1160.6, -315]], s = nivel(pl, t.suelo)
  t.losa('muro', pl, s + 0.02, '#a98f80')
  const F = (dx: number, dy: number): Punto => [1150.4 + dx + dy * 0.064, -331 + dy], g = (w: number, d: number, a: number, b: number, dy: number, color: string) => { const [x, y] = F(0, dy); t.muro.add(new THREE.BoxGeometry(w, b - a, d), color, x, (a + b) / 2, -y, -0.064) }
  for (const k of [-2.1, 2.1]) { const [x, y] = F(k, 0); t.muro.add(new THREE.BoxGeometry(0.4, 1.3, 11), '#3f4548', x, s, -y, -0.064) }
  g(4.6, 0.4, s - 0.6, s + 0.65, 5.4, '#3f4548'); g(4.6, 0.4, s - 0.6, s + 0.65, -5.4, '#3f4548'); g(3.9, 10.6, s - 0.5, s + 0.4, 0, '#9fb6c0')
  for (const d of [-2.8, 2.8]) { g(2.4, 2.2, s, s + 0.75, d, '#8fa3ae'); for (const k of [-0.75, 0.75]) { const [x, y] = F(k, d); t.muro.add(new THREE.CylinderGeometry(0.1, 0.13, 0.7, 6), '#4a4a40', x, s + 1.1, -y).add(new THREE.SphereGeometry(0.14, 7, 5), '#4a4a40', x, s + 1.58, -y).add(new THREE.BoxGeometry(0.42, 0.08, 0.08), '#4a4a40', x, s + 1.3, -y, 0.6) } }
}

// ---------------------------------------------------------------- Museo de Historia Natural
const MUHNA: Punto[] = [[1386.7, -518.5], [1391.5, -519.1], [1390.9, -523], [1398.4, -524], [1398.9, -520.7], [1402.7, -521.1], [1405.4, -519.4], [1405.9, -515.1], [1403.7, -512.9], [1400.1, -512.4], [1400.6, -508.6], [1393.2, -507.5], [1392.6, -511.4], [1386.8, -510.7], [1384.9, -512.4], [1384.4, -516.4]]
/** Pretil rojo de ondas con puntas en los extremos de cada tramo. */
function ondas(t: Taller, a: Punto, b: Punto, y0: number, y1: number, h: number, n: number) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), p: XY[] = [[0, -0.3]], w = L / n
  veces(n, i => veces(7, k => { const u = k / 6; p.push([(i + u) * w, h * (0.52 + 0.48 * (2 * u - 1) ** 2) + (y1 - y0) * (i + u) / n]) }))
  p.push([L, y1 - y0 - 0.3])
  const l = t.lienzo('liso', [a, b]); l.pon(saca(forma(p), 0.3), '#a34c3e', 0, y0, -0.15)
}
const saliente = (p: Punto) => {
  const n = MUHNA.length, i = MUHNA.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01), [a, b] = [MUHNA[(i + n - 1) % n], MUHNA[(i + 1) % n]]
  return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) > 0
}
function muhna(t: Taller) {
  const q = lados(MUHNA) as Lado[], g = t.suelo(1405, -517), y0 = g + 1.55, U = y0 + 4, H = y0 + 8.4, K = '#b9a192', M = '#c8b1a2', HOJA = '#7c5236'
  const sup = (a: number, w = 1.15): Vano => ({ a, w, y: U + 0.1, h: 2.75, hoja: HOJA, j: 0.2, tablero: 0.7 }), inf = (a: number, w = 1.05): Vano => ({ a, w, y: y0 + 0.75, h: 2.1, tipo: 'reja', j: 0.2 })
  q.forEach((l, i) => {
    const c = t.lienzo('cantera', l), L = c.largo, v: Vano[] = i === 6 ? [{ a: L / 2, w: 1.75, y: y0, h: 3.15, tipo: 'reja', j: 0.24 }, sup(L / 2, 1.6)] : [5, 7, 3, 9, 13, 15].includes(i) ? [inf(L / 2), sup(L / 2)] : [2, 10, 14].includes(i) ? [inf(L / 2), sup(L / 2, 1.2)] : i === 0 || i === 12 ? [sup(L / 2, 1)] : []
    abre(t, l, 'cantera', 0, L, g - 3, H, K, v, { marco: M, sale: 0.05, madera: HOJA, cristal: '#39434a' })
    for (const w of v) if (w.y > U) { c.bloque(w.a - w.w / 2 - 0.3, w.a + w.w / 2 + 0.3, U - 0.06, U + 0.08, 0, 0.42, M); barandal(c, w.a - w.w / 2 - 0.25, w.a + w.w / 2 + 0.25, U + 0.08, U + 1.08, 0.36, 0.17); for (const s of [-1, 1]) c.bloque(w.a + s * (w.w / 2 + 0.25) - 0.02, w.a + s * (w.w / 2 + 0.25) + 0.02, U + 1.02, U + 1.08, 0, 0.36, HIERRO) }
    // Cadenas de sillar en las esquinas, imposta y cornisa
    for (const a of [0, L]) if (saliente(l[a ? 1 : 0])) veces(17, k => { const s = k % 2 ? 0.34 : 0.5; c.bloque(a ? L - s : 0, a ? L : s, g + 0.02 + k * 0.58, g + 0.55 + k * 0.58, 0, 0.035, M) })
    c.moldura(-0.12, L + 0.12, U - 0.05, 0.3, 0.24, 0, M).moldura(-0.3, L + 0.3, H + 0.1, 0.5, 0.45, 0, M).bloque(0, L, H, H + 0.55, -0.4, 0, K)
  })
  t.losa('liso', MUHNA, H + 0.04, '#a89f95')
  // Terraza con pretiles rojos y escalinata al oriente
  const T: Punto[] = [[1398.8, -524.6], [1404.6, -524], [1408.2, -521.4], [1409, -515], [1406.4, -510.6], [1400.6, -509.8], [1400.2, -512.6], [1403.6, -513], [1405.8, -515.2], [1405.3, -519.3], [1402.6, -521]], c = t.lienzo('tosco', [T[2], T[3]])
  ;(lados(T) as Lado[]).slice(0, 5).forEach(l => { const m = t.lienzo('tosco', l); m.bloque(0, m.largo, g - 3, y0 - 0.06, -0.35, 0, '#a8968a') })
  t.losa('cantera', T, y0 - 0.02, '#b7a497')
  const m = c.largo / 2, en = (a: number, f: number): Punto => { const [x, z] = c.en(a, f); return [x, -z] }
  escalones(c, m - 1.25, m + 1.25, g - 1, 8, i => y0 - 0.02 - (i + 1) * 0.175, i => 0.34 * (i + 1), 0.01, ['#b8a89b', '#a99a8e'])
  for (const s of [-1, 1]) { const p = en(m + s * 1.42, -0.08), r = en(m + s * 1.6, 3); s < 0 ? ondas(t, p, r, y0, g + 0.2, 0.85, 3) : ondas(t, r, p, g + 0.2, y0, 0.85, 3); t.liso.caja(0.45, 0.45, g - 0.5, g + 1.15, r[0], -r[1], '#a34c3e') }
  ondas(t, en(0, -0.1), en(m - 1.4, -0.1), y0, y0, 0.95, 1); ondas(t, en(m + 1.4, -0.1), en(c.largo, -0.1), y0, y0, 0.95, 1)
  ondas(t, T[1], T[2], y0, y0, 0.95, 2); ondas(t, T[0], T[1], y0, y0, 0.95, 2); ondas(t, T[3], T[4], y0, y0, 0.95, 2); ondas(t, T[4], T[5], y0, y0, 0.95, 2)
  // Jardín del frente: seto, andador y fuente baja
  const seto = (x: number, y: number, w: number, d: number, giro: number) => { const z = t.suelo(x, y); t.liso.add(new THREE.BoxGeometry(w, 1.2, d), SETO, x, z + 0.4, -y, giro).add(new THREE.BoxGeometry(w - 0.25, 0.12, d - 0.25), '#688a42', x, z + 1.02, -y, giro) }
  seto(1420.4, -520.8, 13, 1.3, -0.14); seto(1419.8, -515.4, 11, 1.3, -0.14); seto(1411.8, -526.2, 1.2, 5, 0)
  const [fx, fy] = [1415.4, -525.6], z = t.suelo(fx, fy)
  for (const [r, a, b, r1] of [[1.9, -0.4, 0.2, 1.9], [1.45, 0.2, 0.62, 1.45], [0.28, 0.6, 1.25, 0.2], [0.25, 1.25, 1.55, 0.85]]) t.cantera.add(new THREE.CylinderGeometry(r1, r, b - a, 16), '#cdc2b2', fx, z + (a + b) / 2, -fy)
}

// ---------------------------------------------------------------- Quiosco del Bosque Cuauhtémoc
function quiosco(t: Taller) {
  const r = 4.15, base = 2.3, K = '#d9c6ad', M = '#e6d6c0', c = t.cantera, F = '#b9b3a9'
  const oct = (R: number): Punto[] => Array.from({ length: 8 }, (_, i): Punto => [Math.cos((i + 0.5) * Math.PI / 4) * R, Math.sin((i + 0.5) * Math.PI / 4) * R])
  const aro = (r0: number, r1: number, y0: number, y1: number, color: string) => c.add(facetas(new THREE.CylinderGeometry(r1, r0, y1 - y0, 8)), color, 0, (y0 + y1) / 2, 0, Math.PI / 8)
  aro(r + 0.75, r + 0.75, -1, 0.2, '#c4b19a'); aro(r + 0.45, r + 0.45, 0.2, 0.42, M); aro(r + 0.4, r + 0.1, 0.42, 0.75, K); aro(r, r, 0.75, base - 0.25, K); aro(r + 0.12, r + 0.24, base - 0.25, base, M)
  ;(lados(oct(r)) as Lado[]).forEach((q, i) => {
    const l = t.lienzo('cantera', q), L = l.largo, [x, z] = l.en(0, -0.12)
    l.bloque(-0.22, 0.22, 0.42, base - 0.2, -0.12, 0.16, M)
    if (i !== 1) l.bloque(L / 2 - 0.95, L / 2 + 0.95, 0.98, 1.78, 0, 0.05, M).bloque(L / 2 - 0.8, L / 2 + 0.8, 1.08, 1.68, 0.05, 0.08, i % 2 ? '#b8a894' : '#cbb89f')
    // Columnas de hierro sobre cada vértice y barandal
    c.caja(0.42, 0.42, base, base + 0.35, x, z, M)
    t.muro.add(new THREE.CylinderGeometry(0.075, 0.1, 4, 8), '#d8d2c6', x, base + 2.35, z).add(new THREE.CylinderGeometry(0.16, 0.08, 0.3, 8), '#d8d2c6', x, base + 4.4, z)
    if (i !== 1) barandal(l, 0.2, L - 0.2, base, base + 0.95, -0.12, 0.17)
  })
  // Arriates bajos alrededor, abiertos frente a la escalera
  ;(lados(oct(r + 3.1)) as Lado[]).forEach((q, i) => { const l = t.lienzo('liso', q); if (i !== 1) l.bloque(0.5, l.largo - 0.5, -0.8, 0.42, -0.9, 0, i % 2 ? SETO : '#5a7a3c') })
  // Escalera al norte
  const s = t.lienzo('cantera', lados(oct(r))[1] as Lado); escalones(s, s.largo / 2 - 0.9, s.largo / 2 + 0.9, -0.8, 9, i => base - 0.25 * (i + 1), i => 0.32 * (i + 1), 0.02, ['#d2bfa8', '#c4b19a'])
  const Y = base + 4.55, cono = (p: XY[], color: string) => t.liso.add(facetas(new THREE.LatheGeometry(p.map(q => new V2(...q)), 8)), color, 0, 0, 0, Math.PI / 8)
  cono([[r + 0.95, Y], [r + 1, Y + 0.16]], '#8f8a83'); cono([[0.05, Y + 0.25], [r + 0.95, Y]], '#94765f')
  cono([[r + 1, Y + 0.16], [3.4, Y + 0.7], [2.3, Y + 1.55], [1.2, Y + 2.9], [0.32, Y + 4.1]], F)
  // Costillas de la lámina y remate de bola
  veces(8, i => { const a = (i + 0.5) * Math.PI / 4, P: XY[] = [[r + 1, Y + 0.18], [3.4, Y + 0.72], [2.3, Y + 1.57], [1.2, Y + 2.92], [0.32, Y + 4.12]]; veces(4, k => barra(t, 'muro', [Math.cos(a) * P[k][0], P[k][1], Math.sin(a) * P[k][0]], [Math.cos(a) * P[k + 1][0], P[k + 1][1], Math.sin(a) * P[k + 1][0]], 0.045, '#8f8a84', 4)) })
  t.muro.add(new THREE.CylinderGeometry(0.16, 0.34, 0.4, 8), F, 0, Y + 4.25, 0).add(new THREE.SphereGeometry(0.58, 12, 8).scale(1, 0.72, 1), F, 0, Y + 4.75, 0).add(new THREE.ConeGeometry(0.2, 0.6, 8), F, 0, Y + 5.4, 0).add(new THREE.CylinderGeometry(0.025, 0.04, 1.2, 5), HIERRO, 0, Y + 6.1, 0).caja(0.4, 0.04, Y + 6.35, Y + 6.4, 0, 0, HIERRO)
}

// ---------------------------------------------------------------- Templo de la Visitación y Cruz Roja
const EJE = 99.55 * Math.PI / 180, ORIGEN: Punto = [1382.3, -835.7]
const propio = ([x, y]: Punto): Punto => { const dx = x - ORIGEN[0], dy = y - ORIGEN[1]; return [-dx * Math.cos(EJE) + dy * Math.sin(EJE), -(dx * Math.sin(EJE) + dy * Math.cos(EJE))] }
const CRUZ: Punto[] = ([[1382.3, -835.7], [1398.3, -740.7], [1368.3, -735.7], [1367.3, -741.8], [1348.2, -738.6], [1340.9, -781.7], [1346.4, -782.6], [1338.6, -828.4]] as Punto[]).map(propio)
const PATIO_CRUZ: Punto[] = ([[1377.8, -798.8], [1386.1, -748.7], [1367, -745.5], [1369.8, -752.6], [1369.2, -755.7], [1370.5, -755.9], [1363.8, -796.5]] as Punto[]).map(propio)
function visitacion(t: Taller) {
  const F = 1.9, K = '#c2a596', M = '#cdb5a8', CAL = '#f0eeec', c = t.cantera, X0 = 14.2, X1 = 32.2, C = 23.2, Y1 = F + 6.9, Y2 = F + 11.9
  const S = lado(X0, X1, 0.12), l = t.lienzo('cantera', S), W = l.largo, m = W / 2, ROJIZO = '#8a4129'
  const oji = (d: number, w = 1.25): Vano => ({ a: m + d, w, y: Y1 + 1, h: 3.35, corte: 'ojiva', j: 0.26, hoja: '#6e4738' })
  abre(t, S, 'cantera', 0, W, -4, Y2, K, [
    { a: m, w: 1.85, y: F, h: 4.55, corte: 'lobulo', tipo: 'puerta', hoja: ROJIZO, j: 0.42 },
    ...[-6.55, 6.55].map((d): Vano => ({ a: m + d, w: 1.9, y: F, h: 4.7, tipo: 'puerta', hoja: ROJIZO, j: 0.16 })), ...[-3.1, 3.1].map((d): Vano => ({ a: m + d, w: 1.25, y: F + 1.25, h: 3.35, hoja: '#5c2b1f', j: 0.24 })),
    ...[-6.55, -3.1, 3.1, 6.55].map(d => oji(d)), oji(-0.62, 0.82), oji(0.62, 0.82),
  ], { marco: M, sale: 0.12, cristal: '#55666a' })
  const lz = t.lienzo('liso', S)
  // Montante de las puertas altas y tímpano oscuro de la central
  for (const d of [-6.55, 6.55]) { lz.bloque(m + d - 0.95, m + d + 0.95, F + 3.75, F + 4.7, -0.3, -0.24, '#3c3a38'); l.bloque(m + d - 0.95, m + d + 0.95, F + 2.55, F + 2.72, -0.3, -0.16, ROJIZO) }
  l.pon(new THREE.ShapeGeometry(forma([[-0.5, 0], [-0.62, 0.35], [-0.25, 0.62], [0, 0.95], [0.25, 0.62], [0.62, 0.35], [0.5, 0]])), '#3a302c', m, F + 3.4, -0.26)
  // Alfiz conopial sobre la puerta central
  l.pon(saca(forma([[-1.55, 0], [-1.5, 0.5], [-1.1, 1], [-0.45, 1.35], [0, 2], [0.45, 1.35], [1.1, 1], [1.5, 0.5], [1.55, 0], [1.3, 0], [1.22, 0.4], [0.9, 0.78], [0.3, 1.1], [0, 1.55], [-0.3, 1.1], [-0.9, 0.78], [-1.22, 0.4], [-1.3, 0]]), 0.2), M, m, F + 3.35, 0)
  for (const d of [-8.5, -4.6, -1.75, 1.75, 4.6, 8.5]) {
    sillares(l, m + d, 0.85, F, Y1 - 1.1, M, 0.42, 0.18)
    l.bloque(m + d - 0.42, m + d + 0.42, F, Y1 - 0.6, 0, 0.11, K).bloque(m + d - 0.5, m + d + 0.5, Y1 - 1.05, Y1 - 0.62, 0, 0.24, M).labra(Talla.hojas, m + d - 0.45, m + d + 0.45, Y1 - 1.03, Y1 - 0.64, 0.255, M)
    l.bloque(m + d - 0.33, m + d + 0.33, Y1 + 0.3, Y2 - 0.55, 0, 0.13, M).bloque(m + d - 0.45, m + d + 0.45, Y1 + 0.1, Y1 + 0.95, 0, 0.2, M).bloque(m + d - 0.42, m + d + 0.42, Y2 - 0.95, Y2 - 0.55, 0, 0.22, M)
    copa(l, m + d * 0.99, Y2 + 0.02, Math.abs(d) < 2 ? 1.9 : 1.75, M, -0.22)
  }
  for (const [y, a, v] of [[Y1 + 0.12, 0.62, 0.55], [Y2 + 0.05, 0.62, 0.6], [Y1 - 0.62, 0.16, 0.14], [Y2 - 0.55, 0.16, 0.16], [F + 3.35, 0.2, 0.12]]) if (y > F + 3.4) l.moldura(-0.3, W + 0.3, y, a, v, 0, M)
  for (const [a, b] of [[0.6, 1.4], [3.4, 4.2], [4.7, 5.05], [6.75, 7.1], [W - 1.4, W - 0.6], [W - 4.2, W - 3.4], [W - 5.05, W - 4.7], [W - 7.1, W - 6.75]]) l.bloque(a, b, F + 3.55, F + 3.75, 0, 0.12, M)
  for (const d of [-6.55, -3.1, 0, 3.1, 6.55]) l.bloque(m + d - 1, m + d + 1, Y1 + 0.75, Y1 + 0.95, 0, 0.22, M)
  for (const d of [-3.1, 3.1]) l.bloque(m + d - 0.9, m + d + 0.9, F + 1.02, F + 1.24, 0, 0.2, M)
  l.bloque(0, W, F - 4, F + 0.55, 0, 0.09, '#b2968a')
  for (const [a, b] of [[0.9, m - 5], [m - 4.2, m - 2.1], [m + 2.1, m + 4.2], [m + 5, W - 0.9]]) balaustres(l, a, b, Y2 + 0.05, 1.05, M, -0.22, 0.37)
  // Frontón curvo con roleos y cruz
  l.pon(saca(forma([[-1.75, 0], [-1.7, 0.95], [-1.25, 1.05], [-0.85, 1.35], [-0.7, 1.75], [-0.38, 1.9], [-0.3, 2.25], [0.3, 2.25], [0.38, 1.9], [0.7, 1.75], [0.85, 1.35], [1.25, 1.05], [1.7, 0.95], [1.75, 0]]), 0.55), K, m, Y2, -0.5)
  for (const s of [-1, 1]) { l.pon(new THREE.TorusGeometry(0.3, 0.12, 5, 12), M, m + s * 1.28, Y2 + 1.18, 0.08); l.pon(new THREE.TorusGeometry(0.17, 0.08, 5, 10), M, m + s * 0.5, Y2 + 1.98, 0.08) }
  l.bloque(m - 0.42, m + 0.42, Y2 + 2.25, Y2 + 2.4, -0.55, 0.12, M); c.cruz(Y2 + 2.4, Y2 + 4.6, C, -0.12)
  farol(l, m - 1.55, F + 4.3, 0.18); farol(l, m + 1.55, F + 4.3, 0.18)
  // Nave de mampostería con sus lancetas y techo rojizo a dos aguas
  for (const s of [-1, 1]) {
    const z: Lado = s < 0 ? [[X0, 25], [X0, 0.4]] : [[X1, 0.4], [X1, 25]], q = t.lienzo('cantera', z), n = 5
    abre(t, z, 'tosco', 0, 24.6, -4, Y2, '#b7a392', Array.from({ length: n }, (_, i): Vano => ({ a: s < 0 ? 24.6 - 3 - i * 4.6 : 3 + i * 4.6, w: i ? 0.95 : 1.15, y: i ? Y1 + 0.9 : Y1 + 0.2, h: i ? 2.7 : 3.6, corte: 'ojiva', j: 0.24, hoja: '#5b473d' })), { marco: M, cristal: '#4f5d62', sale: 0.07 })
    q.moldura(0, 24.6, Y2 + 0.05, 0.4, 0.3, 0, M); q.bloque(0, 24.6, Y2, Y2 + 0.8, -0.4, 0, '#b7a392').bloque(0, 24.6, Y2 + 0.8, Y2 + 0.95, -0.45, 0.06, M)
    q.bloque(s < 0 ? 23.7 : 0, s < 0 ? 24.6 : 0.9, -2, Y2, 0, 0.06, M)
  }
  t.tosco.caja(X1 - X0, 0.5, -4, Y2 + 1.2, C, -25.2, '#b7a392')
  t.liso.add(saca(forma([[-8.55, 0], [8.55, 0], [0, 1.9]]), 23.6), '#745a52', C, Y2 + 0.05, -24.8)
  // Alas encaladas: tres arcos al sur y arcos pareados al norte
  const ala = (x0: number, x1: number, arcos: number[], w: number, h: number) => {
    const s = lado(x0, x1), a = t.lienzo('cantera', s), L = a.largo, top = F + 5.2
    abre(t, s, 'liso', 0, L, -4, top, CAL, arcos.map((e): Vano => ({ a: e, w, y: F + 1.25, h, arco: w / 2, tipo: 'reja', j: 0.24 })), { marco: M, sale: 0.1, cristal: '#30383a' })
    a.bloque(0, L, -4, F + 1.05, 0, 0.12, K).moldura(0, L, F + 1.2, 0.2, 0.2, 0, M).moldura(-0.1, L + 0.1, top + 0.1, 0.45, 0.3, 0, M).bloque(0, L, top, top + 0.9, -0.4, 0.02, K).bloque(-0.05, L + 0.05, top + 0.9, top + 1.05, -0.48, 0.12, M)
    // Imposta corrida que une los arcos
    let p = 0; for (const e of [...arcos, L + w]) { const b = Math.min(L, e - w / 2 - 0.24); if (b > p + 0.05) a.bloque(p, b, F + 1.25 + h - w / 2 - 0.1, F + 1.25 + h - w / 2 + 0.12, 0, 0.07, M); p = e + w / 2 + 0.24 }
  }
  ala(0, X0, [2.7, 7, 11.3], 1.75, 3.55)
  ala(X1, 96.33, Array.from({ length: 20 }, (_, i) => 1.9 + Math.floor(i / 2) * 6.25 + (i % 2) * 2.35), 1.05, 3.1)
  for (const x of [5, 9.2]) farol(t.lienzo('cantera', lado(0, X0)), x, F + 4.2)
  for (let x = 5; x < 62; x += 12.5) farol(t.lienzo('cantera', lado(X1, 96)), x + 1, F + 4.2)
  // Resto del conjunto de la Cruz Roja, de una planta alrededor del patio
  ;(lados(CRUZ) as Lado[]).forEach((q, i) => {
    if (!i) return
    const a = t.lienzo('cantera', q), L = a.largo, n = Math.max(1, Math.round(L / 5))
    abre(t, q, 'liso', 0, L, -4, F + 5.2, i === 7 ? '#cbb7aa' : CAL, Array.from({ length: n }, (_, k): Vano => ({ a: (k + 0.5) * L / n, w: 1.2, y: F + 1.4, h: 2, j: 0.2, tipo: 'reja' })), { marco: M })
    a.bloque(0, L, -4, F + 1, 0, 0.1, K).bloque(0, L, F + 5.2, F + 6, -0.4, 0.02, K).bloque(-0.05, L + 0.05, F + 6, F + 6.12, -0.46, 0.1, M)
  })
  const H = F + 5.3, templo: Punto[] = [[X0 + 0.2, -0.2], [X1 - 0.2, -0.2], [X1 - 0.2, 25], [X0 + 0.2, 25]]
  t.losa('liso', CRUZ, H, '#b8a99c', [PATIO_CRUZ, templo])
  const pisoP = 2.35
  t.losa('liso', PATIO_CRUZ, pisoP, '#b9aa9b')
  for (const q of lados(PATIO_CRUZ, true) as Lado[]) {
    const a = t.lienzo('liso', q), b = t.lienzo('cantera', q), L = a.largo, n = Math.round(L / 3.6)
    a.bloque(0, L, pisoP - 1, H + 0.4, -0.35, 0, '#e6edee').bloque(0, L, pisoP, pisoP + 1, 0, 0.04, '#8e3b33')
    if (L < 9) continue
    // Corredor: pilares de cantera y tejado de una hoja
    corre(a, 0, L, [[0, H - 0.3], [2.6, H - 1.3], [2.6, H - 1.55], [0, H - 0.55]], '#dfe6e6')
    veces(n + 1, k => { const x = Math.min(L - 0.3, Math.max(0.3, k * L / n)); b.bloque(x - 0.2, x + 0.2, pisoP, H - 1.4, 2.15, 2.55, '#c6b3a6'); if (k < n && k % 2 === 0) a.bloque(x + 1.2, x + 2.4, pisoP, pisoP + 2.6, 0.04, 0.09, '#5d3d2e') })
  }
  for (const [u, v] of [[45, -17], [58, -17], [71, -17]]) t.liso.caja(9, 5, pisoP - 0.2, pisoP + 0.14, u, v, PASTO).caja(9.4, 0.5, pisoP, pisoP + 0.8, u, v - 2.6, SETO).caja(9.4, 0.5, pisoP, pisoP + 0.8, u, v + 2.6, SETO)
  // Plataforma con muro que sube en curva y escalones junto a la puerta
  const A = 2.15, zp = lado(0, X1 + 1, A), p = t.lienzo('cantera', zp)
  p.bloque(0, 23, -3, F, -A, 0, '#b59c8f')
  p.pon(saca(forma([[0, -3], [22.6, -3], [22.6, F + 0.75], [9.6, F + 0.75], [8.8, F + 0.62], [8.2, F + 0.32], [7.5, F + 0.1], [6.6, F], [0, F]]), 0.35), '#bfa597', 0, 0, -0.3)
  p.bloque(6.4, 22.7, F + 0.7, F + 0.86, -0.4, 0.1, M).bloque(22.25, 22.6, -1, F + 0.8, -A, 0, '#bfa597')
  escalones(p, 22.6, X1 + 1, -2, 5, i => F - i * 0.17, i => -A + 0.45 + i * 0.42, -A, ['#b1a094', '#a08f84'])
}

export const OBRAS: Obra[] = [
  { id: 'teatro-ocampo', centro: [-175, 196], haz: teatroOcampo },
  { id: 'mercado-dulces', centro: [-369, 165], haz: mercado },
  { id: 'cinepolis-centro', centro: [-352, 299], haz: cine },
  { id: 'museo-estado', centro: [-164, 239], haz: museoEstado },
  { id: 'cam', centro: [-426, 452], haz: cam },
  { id: 'cam-sur', centro: [-426, 376], haz: camSur },
  { id: 'macaz', centro: [1323, -282], haz: t => t.aparte(1345.4, -270.6, 42.85, macaz) },
  { id: 'hospital-infantil', centro: [1180, -328], haz: hospital },
  { id: 'muhna', centro: [1396, -516], haz: muhna },
  { id: 'quiosco-bosque', centro: [1260.7, -494], haz: t => t.aparte(1260.7, -494, 160, quiosco) },
  { id: 'visitacion', centro: [1375, -795], haz: t => t.aparte(ORIGEN[0], ORIGEN[1], 99.55, visitacion) },
]
