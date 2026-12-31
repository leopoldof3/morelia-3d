import * as THREE from 'three'
import type { Modelo } from '../modelo'
import { lados, type Lienzo, type Punto } from '../palacios'
import { boveda, cuerpo, type Clase, type Cuerpo, type Obra, type Taller } from './taller'

/** Instituciones: plaza de toros, escuelas, hospitales, la casa de gobierno y dos fábricas. */
type P3 = [x: number, norte: number, alto: number]
type Lado = [Punto, Punto]
/** Hueco de un muro: eje, ancho, piso y alto. */
type Vano = [eje: number, ancho: number, piso: number, alto: number]
const RAD = Math.PI / 180, PASTO = '#8a9f66', ROJO = '#8c5246', ASFALTO = '#8b8a88'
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
function tronco(m: Modelo, abajo: P3[], arriba: P3[], color: string, tapa = color) {
  const c = [...abajo, ...arriba], d = [0, 1, 2].map(i => c.reduce((s, p) => s + p[i], 0) / c.length) as P3
  caras(m, color, d, ...abajo.map((p, i) => { const j = (i + 1) % abajo.length; return [p, abajo[j], arriba[j], arriba[i]] }), abajo)
  return caras(m, tapa, d, arriba)
}
/** Losa plana o inclinada dada por sus esquinas de arriba. */
const placa = (m: Modelo, arriba: P3[], grueso: number, color: string, canto = color) => tronco(m, arriba.map(p => [p[0], p[1], p[2] - grueso]), arriba, canto, color)
/** Barra recta entre dos puntos. */
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1])
  const g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Piso, pasto o agua que sigue el terreno. */
function manto(t: Taller, contorno: Punto[], color: string, sube = 0.12, huecos: Punto[][] = [], tope = 14) {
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
const arco = (c: Punto, r: number, a0: number, a1: number, n: number) => rango(n + 1).map(i => polar(c, r, a0 + (a1 - a0) * i / n))
/** Tramos rectos de un muro curvo, vistos desde afuera y de izquierda a derecha. */
const tramos = (c: Punto, r: number, a0: number, a1: number, n: number): Lado[] => { const p = arco(c, r, a1, a0, n); return p.slice(1).map((q, i) => [p[i], q]) }
/** Los mismos ejes de `aparte`, pero en puntos de la ciudad: x a la derecha de quien mira el frente, z hacia él. */
const ejes = (c: Punto, rumbo: number) => (x: number, z: number): Punto => { const s = Math.sin(rumbo * RAD), k = Math.cos(rumbo * RAD); return [c[0] - k * x + s * z, c[1] + s * x + k * z] }
const entre = (p: Punto, q: Punto, s: number): Punto => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
/** Rectángulo de suroeste a noreste. Sus lados: 0 sur, 1 oriente, 2 norte, 3 poniente. */
const rect = (x0: number, y0: number, x1: number, y1: number): Punto[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
/** Superficie de revolución facetada alrededor de c: perfil de [radio, alto]. */
function torno(m: Modelo, c: Punto, y: number, perfil: Punto[], color: string, seg = 48, a0 = 0, a1 = 360) {
  const V = (r: number, h: number, i: number): P3 => [...polar(c, r, a0 + (a1 - a0) * i / seg), y + h]
  perfil.slice(1).forEach((q, k) => { const p = perfil[k]; caras(m, color, null, ...rango(seg).map(i => [V(...p, i), V(...p, i + 1), V(...q, i + 1), V(...q, i)])) })
  return m
}
/** Pieza torneada chica: jarrones, copas, pedestales. */
const jarra = (m: Modelo, x: number, n: number, y: number, h: number, color: string, perfil: Punto[], lados = 8) => m.add(new THREE.LatheGeometry(perfil.map(p => new THREE.Vector2(p[0] * h, p[1] * h)), lados), color, x, y, -n)
const URNA: Punto[] = [[0.16, 0], [0.1, 0.14], [0.28, 0.32], [0.26, 0.54], [0.12, 0.65], [0.15, 0.76], [0, 1]]

// ── Muros y cubiertas ─────────────────────────────────────────────

/** Muro con vanos rectos calados. */
function pared(l: Lienzo, a0: number, a1: number, y0: number, y1: number, color: string, vanos: Vano[], grueso = 0.35) {
  const s = new THREE.Shape(([[a0, y0], [a1, y0], [a1, y1], [a0, y1]] as Punto[]).map(q => new THREE.Vector2(...q)))
  for (const [a, w, y, h] of vanos) s.holes.push(new THREE.Path([[a - w / 2, y], [a - w / 2, y + h], [a + w / 2, y + h], [a + w / 2, y]].map(q => new THREE.Vector2(q[0], q[1]))))
  l.pon(new THREE.ExtrudeGeometry(s, { depth: grueso, bevelEnabled: false }), color, 0, 0, -grueso)
}
/** Muro calado con un solo vidrio corrido detrás de todos sus vanos. */
function pano(t: Taller, lado: Lado, y0: number, y1: number, color: string, vanos: Vano[], o: { clase?: Clase; vidrio?: string; a0?: number; a1?: number; marco?: string; grueso?: number } = {}) {
  const l = t.lienzo(o.clase ?? 'liso', lado), a0 = o.a0 ?? 0, a1 = o.a1 ?? l.largo, g = o.grueso ?? 0.35
  if (!vanos.length) return l.bloque(a0, a1, y0, y1, -g, 0, color)
  pared(l, a0, a1, y0, y1, color, vanos, g)
  const x0 = Math.min(...vanos.map(v => v[0] - v[1] / 2)), x1 = Math.max(...vanos.map(v => v[0] + v[1] / 2)), z0 = Math.min(...vanos.map(v => v[2])), z1 = Math.max(...vanos.map(v => v[2] + v[3]))
  t.lienzo('vidrio', lado).bloque(x0 - 0.05, x1 + 0.05, z0 - 0.05, z1 + 0.05, -g - 0.04, -g * 0.6, o.vidrio ?? '#4c5a62')
  if (o.marco) for (const [a, w, y, h] of vanos) {
    for (const s of [-1, 1]) l.bloque(a + s * (w / 2 + 0.09) - 0.09, a + s * (w / 2 + 0.09) + 0.09, y - 0.18, y + h + 0.18, 0, 0.09, o.marco)
    for (const z of [y - 0.18, y + h]) l.bloque(a - w / 2, a + w / 2, z, z + 0.18, 0, 0.09, o.marco)
  }
  return l
}
/** Vanos iguales repartidos de m0 a m1. */
const fila = (n: number, m0: number, m1: number, ancho: number, piso: number, alto: number): Vano[] => rango(n).map(i => [m0 + (m1 - m0) * (i + 0.5) / n, ancho, piso, alto])
/** Volumen con vanos en los lados que se indiquen, contados como en `lados(contorno)`. */
function nave(t: Taller, contorno: Punto[], c: Cuerpo, vanos: Record<number, (largo: number) => Vano[]> = {}, vidrio?: string) {
  cuerpo(t, contorno, c, Object.keys(vanos).map(Number))
  lados(contorno).forEach((l, i) => {
    if (!vanos[i]) return
    const m = t.lienzo(c.clase ?? 'liso', l), y1 = c.y1 + (c.pretil ?? 0.8)
    pano(t, l, c.y0 - 3, y1, c.color, vanos[i](m.largo), { clase: c.clase, vidrio })
    if (c.corona) m.bloque(-0.1, m.largo + 0.1, y1, y1 + 0.18, -0.5, 0.1, c.corona)
  })
}
/** Techo a dos aguas sobre x0..x1, z0..z1 en ejes propios, con la cumbrera a lo largo de `eje`, hastiales cerrados y costillas. */
function aguas(m: Modelo, [x0, x1, z0, z1]: number[], y: number, sube: number, color: string, eje: 'x' | 'z', o: { hastial?: string; costillas?: number; costilla?: string; vuelo?: number } = {}) {
  const v = o.vuelo ?? 0.4, [a0, a1, b0, b1] = eje === 'x' ? [x0 - v, x1 + v, z0 - v, z1 + v] : [z0 - v, z1 + v, x0 - v, x1 + v], c = (b0 + b1) / 2, P = (a: number, b: number, h: number): P3 => eje === 'x' ? [a, -b, h] : [b, -a, h], d = P((a0 + a1) / 2, c, y + sube / 3)
  caras(m, color, d, [P(a0, b0, y), P(a1, b0, y), P(a1, c, y + sube), P(a0, c, y + sube)], [P(a0, b1, y), P(a1, b1, y), P(a1, c, y + sube), P(a0, c, y + sube)])
  caras(m, o.hastial ?? color, d, ...[a0, a1].map(a => [P(a, b0, y), P(a, b1, y), P(a, c, y + sube)]), [P(a0, b0, y), P(a1, b0, y), P(a1, b1, y), P(a0, b1, y)])
  if (o.costillas) for (const i of rango(o.costillas + 1)) { const a = a0 + 0.2 + (a1 - a0 - 0.4) * i / o.costillas; for (const b of [b0, b1]) viga(m, P(a, b, y + 0.08), P(a, c, y + sube + 0.08), 0.35, 0.22, o.costilla ?? color) }
  return m
}
/** Reja de barrotes de lámina sobre murete, con larguero arriba y abajo. */
function reja(t: Taller, linea: Punto[], h: number, base: number, color: string, muro: string, paso = 0.65) {
  linea.slice(1).forEach((q, i) => {
    const p = linea[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 12))
    for (const j of rango(n)) {
      const a = entre(p, q, j / n), b = entre(p, q, (j + 1) / n), y = (t.suelo(...a) + t.suelo(...b)) / 2, l = t.lienzo('liso', [a, b]), W = l.largo
      l.bloque(-0.05, W + 0.05, y - 1, y + base, -0.16, 0.16, muro)
      for (const z of [0.25, h - 0.3]) l.bloque(0, W, y + base + z, y + base + z + 0.08, -0.05, 0.05, color)
      for (let x = paso / 2; x < W; x += paso) l.pon(new THREE.CylinderGeometry(0.085, 0.085, h, 4, 1, true), color, x, y + base + h / 2, 0)
    }
  })
}
/** Copa con bultos, para que no se lea como esfera. */
function copa(r: number, h: number, semilla: number, d = 1) {
  const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position
  for (const i of rango(p.count)) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], f = 1 + 0.16 * Math.sin(x * 5 + y * 4 + semilla) * Math.cos(z * 6 - y * 3) + 0.08 * Math.sin(y * 9 + x * 7 + z * 8)
    p.setXYZ(i, x * f, y * f, z * f)
    const n = new THREE.Vector3(x + 0.35 * Math.cos(x * 9 + y * 6), y + 0.3 * Math.sin(y * 11 + x * 8), z - 0.35 * Math.sin(z * 9 - y * 5)).normalize()
    g.attributes.normal.setXYZ(i, n.x, n.y, n.z)
  }
  return g.scale(r, h, r)
}
/** Árbol de la ciudad con copa de radio r; con color es jacaranda. */
function arbol(t: Taller, x: number, n: number, h: number, r: number, color?: string) { t.arbol(x, n, h, r / h / 0.37, t.suelo(x, n), !!color) }
/** Ciprés alto y cerrado. */
function cipres(t: Taller, x: number, n: number, h: number, r: number) {
  const b = t.suelo(x, n)
  for (const [y, k, a] of [[0.38, 1, 0.38], [0.72, 0.62, 0.28]]) t.liso.add(copa(r * k, h * a, x + y, 1), ['#4d6245', '#465a3f'][Math.round(y * 10) % 2], x, b + h * y, -n)
}

/** Trazos de cada letra sobre una cuadrícula de 4 por 6. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]], D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]], E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]],
  F: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3]], G: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 2.8], [4, 2.8, 2.2, 2.8]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], J: [[3.4, 6, 3.4, 0], [3.4, 0, 0.4, 0], [0.4, 0, 0.4, 1.8]], L: [[0, 6, 0, 0], [0, 0, 4, 0]],
  M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 1, 0, 5], [0, 5, 1.2, 6], [1.2, 6, 2.8, 6], [2.8, 6, 4, 5], [4, 5, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 1.2, 0], [1.2, 0, 0, 1]], P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]],
  R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]], S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]], V: [[0, 6, 2, 0], [2, 0, 4, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]],
  8: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 0, 4, 0], [0, 3, 4, 3], [0, 6, 4, 6]], 0: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 0, 4, 0], [0, 6, 4, 6]], '.': [[1.8, 0, 2.2, 0]],
}
LETRAS.Z = [[0, 6, 4, 6], [4, 6, 0, 0], [0, 0, 4, 0]]; LETRAS[3] = [[0, 6, 4, 6], [1, 3, 4, 3], [0, 0, 4, 0], [4, 0, 4, 6]]; LETRAS.É = [...LETRAS.E, [1.6, 7, 2.8, 7.8]]; LETRAS.Á = [...LETRAS.A, [1.6, 7, 2.8, 7.8]]; LETRAS.Ó = [...LETRAS.O, [1.6, 7, 2.8, 7.8]]
/** Renglón de letras sueltas centrado en `a`; `ancho` ajusta el paso para que quepa. */
function letrero(l: Lienzo, texto: string, a: number, y: number, h: number, f: number, color: string, ancho?: number, trazo = 0.9) {
  const u = h / 6, natural = u * 6.3 * texto.length, k = ancho ? Math.min(1, ancho / natural) : 1, ux = u * k, paso = ux * 6.3, L = paso * texto.length - ux * 2.3
  ;[...texto].forEach((c, i) => LETRAS[c]?.forEach(([x0, y0, x1, y1]) => {
    const dx = (x1 - x0) * ux, dy = (y1 - y0) * u
    l.pon(new THREE.BoxGeometry(Math.hypot(dx, dy) + (trazo - 0.1) * ux, ux * trazo, 0.06).rotateZ(Math.atan2(dy, dx)), color, a + i * paso - L / 2 + (x0 + x1) / 2 * ux, y + (y0 + y1) / 2 * u, f)
  }))
}

/** Vanos iguales a lo largo de todo un lado. */
const hilera = (n: number, ancho: number, piso: number, alto: number, m = 0.8) => (L: number) => fila(n, m, L - m, ancho, piso, alto)
/** Varias alturas de una misma hilera. */
const pisos = (n: number, ancho: number, alto: number, ...bases: number[]) => (L: number) => bases.flatMap(y => fila(n, 0.8, L - 0.8, ancho, y, alto))
type Ala = { r: [number, number, number, number]; h: number; techo?: string; patios?: Punto[][]; v?: Record<number, (largo: number) => Vano[]>; color?: string; pretil?: number }
/** Alas rectangulares de un conjunto, en ejes propios. */
function alas(q: Taller, o: { color: string; pretil?: number; y0?: number; techo?: string; vidrio?: string }, lista: Ala[]) {
  for (const a of lista) nave(q, rect(...a.r), { y0: o.y0 ?? 0, y1: a.h, color: a.color ?? o.color, techo: a.techo ?? o.techo ?? ROJO, pretil: a.pretil ?? o.pretil ?? 0.35, patios: a.patios }, a.v, o.vidrio)
}
/** Techo de teja a dos vertientes alrededor de un patio. */
function claustro(m: Modelo, [x0, y0, x1, y1]: number[], [a0, b0, a1, b1]: number[], y: number, sube: number, color: string) {
  const E = rect(x0, y0, x1, y1), I = rect(a0, b0, a1, b1)
  for (const i of rango(4)) {
    const j = (i + 1) % 4, me = entre(E[i], I[i], 0.5), mf = entre(E[j], I[j], 0.5)
    caras(m, color, null, [[...E[i], y], [...E[j], y], [...mf, y + sube], [...me, y + sube]], [[...I[i], y], [...I[j], y], [...mf, y + sube], [...me, y + sube]])
  }
}

// ── Plaza de Toros Monumental ─────────────────────────────────────

const RUEDO: Punto = [-1967, -220.5]
function toros(t: Taller) {
  const C = RUEDO, R = 39, b = t.suelo(...C), m = t.liso, CONCRETO = '#a7a69e', OCRE = '#d9971f', PIEDRA = '#b9b2a8', CAFE = '#b39a6f', G = 7.5
  const ciegos = [31.25, 83.75, 136.25, 173.75, 218.75, 263.75, 308.75, 346.25], piedra = [301.25, 293.75, 286.25, 278.75, 271.25, 166.25, 158.75, 151.25, 143.75], bajos = [23.75, 338.75, 353.75, 181.25, 188.75, 196.25, 203.75, 211.25]
  for (const i of rango(48)) {
    const az = (20 + i * G + G / 2) % 360, lado = tramos(C, R, az - G / 2, az + G / 2, 1)[0], l = t.lienzo('liso', lado), W = l.largo, c = t.lienzo('muro', lado)
    if (az > 357 || az < 20) continue
    if (ciegos.includes(az)) {
      c.bloque(0, W, b - 3, b + 15.5, -0.35, 0.12, CONCRETO)
      for (const y of [3.4, 6.4, 9.4, 12.4]) c.bloque(0.3, W - 0.3, b + y, b + y + 0.05, 0.1, 0.15, '#8c8b84')
      for (const a of [1.35, 2.55, 3.75]) c.bloque(a - 0.02, a + 0.02, b, b + 15.4, 0.1, 0.14, '#959489')
      continue
    }
    l.bloque(0, W, b + 9.4, b + 15.1, -0.3, 0, '#f2f3ee')
    if (piedra.includes(az)) {
      const chica = az < 280, v: Vano[] = chica ? [[W / 2, 0.75, b + 1.6, 1.4]] : [[W / 2, 0.8, b + 1.4, 1.5], [W / 2, 0.8, b + 4.8, az === 301.25 || az === 166.25 ? 2.2 : 1.4]]
      pano(t, lado, b - 3, b + 9.4, PIEDRA, v, { clase: 'cantera', vidrio: '#2f3133' })
      if (v[1]?.[3] === 2.2) balcon(l, W / 2, 1.5, b + 4.75)
    } else if (bajos.includes(az)) {
      pano(t, lado, b - 3, b + 3.9, PIEDRA, [[W / 2, 1, b + 1.1, 1.7]], { clase: 'cantera', vidrio: '#34383a', marco: '#d3cdc2' })
      c.bloque(0, W, b + 3.9, b + 4.1, -0.45, 0.06, '#cfcac0')
    } else {
      c.bloque(0, W, b + 3.9, b + 4.35, -0.5, -0.08, CONCRETO)
      // Antepecho crema de la planta baja
      l.bloque(0, W, b - 3, b + 1.1, -0.9, -0.6, '#cdb98f')
    }
  }
  // Pilastras con su capitel y su urna, columnas de atrás y trabes que cargan las gradas
  for (const i of rango(48)) {
    const az = (20 + i * G) % 360, [x, y] = polar(C, R + 0.05, az), giro = Math.PI - az * RAD, junto = Math.abs(az - 308.75) < 4
    if (az > 357 || az < 20) continue
    m.caja(0.78, 1, b - 3, b + 15.9, x, -y, CONCRETO, giro)
    if (!junto) { m.caja(0.95, 1.15, b + 15.9, b + 16.1, x, -y, '#efece4', giro).caja(1.2, 1.35, b + 16.1, b + 16.35, x, -y, '#f4f2ec', giro); jarra(m, x, y, b + 16.35, 1.7, OCRE, URNA, 6) }
    if (Math.min(...ciegos.concat(piedra).map(c => Math.abs(c - az))) < 4) continue
    const [cx, cy] = polar(C, 33.5, az)
    viga(t.muro, [...polar(C, 38.6, az), b + 9.1], [...polar(C, 25, az), b + 2.3], 0.4, 0.8, '#8a857c')
    t.muro.caja(0.5, 0.5, b - 2, b + 6.6, cx, -cy, '#938e85', giro)
  }
  // Gradas: se ven por dentro desde arriba y por fuera a contraluz entre las pilastras
  const filas: Punto[] = [[23.4, 0], [23.4, 2.2]]
  for (const i of rango(14)) filas.push([23.4 + (i + 1) * 0.76, 2.2 + i * 0.49], [23.4 + (i + 1) * 0.76, 2.2 + (i + 1) * 0.49])
  filas.push([34.9, 9.06], [34.9, 10.6])
  for (const i of rango(5)) filas.push([34.9 + (i + 1) * 0.72, 10.6 + i * 0.5], [34.9 + (i + 1) * 0.72, 10.6 + (i + 1) * 0.5])
  torno(t.muro, C, b, filas, '#a89c8a')
  // Envés escalonado de las gradas, siempre en sombra
  torno(m, C, b, [[26, 3.4], [28.2, 3.4], [28.2, 4.85], [30.4, 4.85], [30.4, 6.25], [32.6, 6.25], [32.6, 7.65], [34.7, 7.65], [34.7, 9.2], [38.6, 9.2]], '#6e655a')
  for (const i of rango(16)) { const az = 16.25 + i * 22.5; viga(m, [...polar(C, 23.6, az), b + 2.45], [...polar(C, 34, az), b + 9.15], 1.1, 0.3, '#cfc8bb') }
  torno(m, C, b, [[26.5, -2], [26.5, 4]], '#77716a')
  manto(t, arco(C, 38.6, 0, 345, 23), '#9a958c', 0.13, [arco(C, 24, 0, 337.5, 15)])
  const disco = (r: number, h: number, color: string) => t.losa('liso', arco(C, r, 0, 352.5, 47), b + h, color)
  disco(23.4, 0.16, '#bfae92'); disco(20.4, 0.24, '#c9a877')
  torno(m, C, b, [[15.1, 0.27], [15.4, 0.27]], '#f4efe6'); torno(m, C, b, [[10.6, 0.27], [10.9, 0.27]], '#f4efe6')
  torno(m, C, b, [[20.4, 0], [20.4, 1.45], [20.65, 1.45], [20.65, 0]], '#a8402f')
  torno(m, C, b, [[20.36, 0.5], [20.36, 0.62]], '#f4efe6')
  for (const az of [8.75, 98.75, 188.75, 278.75]) { const [x, y] = polar(C, 19.6, az); m.caja(2.2, 0.14, b, b + 1.5, x, -y, '#a8402f', Math.PI - az * RAD) }
  // Portada de cantera, apenas saliente
  t.aparte(...polar(C, 38.35, 8.75), 8.75, q => {
    const c = q.cantera, l = q.lienzo('cantera', [[-7.75, 0], [7.75, 0]]), L = 7.75, OSC = '#a08a68', HOJA = '#3c322b'
    c.caja(15.5, 1.4, -3, 15.7, 0, 0, CAFE)
    for (const s of [-1, 1]) {
      for (const [x, z, h] of [[7.45, 0.45, 15.9], [4.35, 0.75, 15.9]]) c.caja(0.75, 1.5, -3, h, s * x, z, '#a8946f').caja(1.05, 1.6, h, h + 0.3, s * x, z, x > 7 ? '#f0ece2' : OSC)
      for (const [x, z] of [[7.45, 0.45], [4.35, 0.75]]) jarra(q.liso, s * x, -z, 16.2, 1.7, OCRE, URNA)
    }
    // Paño central con remate mixtilíneo de canto grueso
    const alto = (u: number) => 15.4 + (Math.abs(u) < 2.5 ? 0.75 + Math.sqrt(6.25 - u * u) * 0.62 : 0.55 - (Math.abs(u) - 2.5) * 0.35)
    const curva = rango(25).map(i => { const u = -4.1 + i * 8.2 / 24; return new THREE.Vector2(u, alto(u)) })
    const f = new THREE.Shape([new THREE.Vector2(-4.1, -3), new THREE.Vector2(4.1, -3), ...[...curva].reverse()])
    // Tres puertas de medio punto y el medallón
    for (const x of [-2.55, 0, 2.55]) { const p = new THREE.Path(); p.moveTo(x - 0.8, 0).lineTo(x - 0.8, 2.6).absarc(x, 2.6, 0.8, Math.PI, 0, true).lineTo(x + 0.8, 0).closePath(); f.holes.push(p) }
    c.add(new THREE.ExtrudeGeometry(f, { depth: 1.3, bevelEnabled: false, curveSegments: 7 }), '#b8a279', 0, 0, 0)
    q.liso.caja(7, 0.1, 0, 3.6, 0, 0.75, HOJA)
    const canto = new THREE.Shape([...curva, ...[...curva].reverse().map(v => new THREE.Vector2(v.x * 0.985, v.y - 0.42))])
    c.add(new THREE.ExtrudeGeometry(canto, { depth: 0.5, bevelEnabled: false }), '#7d6a52', 0, 0.05, 1.15)
    l.pon(new THREE.TorusGeometry(1.05, 0.13, 5, 18).scale(0.85, 1.15, 1), '#8d7a5e', L, 14.2, 1.32).pon(new THREE.CircleGeometry(1, 18).scale(0.85, 1.15, 1), '#a89878', L, 14.2, 1.34)
    // Tableros del segundo cuerpo, cornisa y columnas pareadas con sus remates
    for (const x of [-2.4, 0, 2.4]) l.bloque(L + x - 1.02, L + x + 1.02, 6.4, 9.6, 1.28, 1.36, '#aa9672')
    l.bloque(L - 4.3, L + 4.3, 4.75, 5.05, 1.2, 1.85, OSC).bloque(L - 4.5, L + 4.5, 5.05, 5.35, 1.2, 2.15, '#8d7a5e')
    for (const x of [-3.85, -1.3, 1.3, 3.85]) { l.columna(L + x, 0, 4.75, 0.24, 1.65, CAFE); jarra(c, x, -1.7, 5.35, 1.45, OSC, URNA) }
    c.caja(8.8, 2, -1, 0.12, 0, 2.1, '#a49a8a')
  }, b)
  anexo(t, polar(C, 38.8, 279), 279, 1, b, true)
  anexo(t, polar(C, 38.8, 143.75), 143.75, -1, b, false)
  antena(t, -2009.5, -235, 28)
  // Construcciones bajas del costado oriente
  cuerpo(t, [[-1935, -193], [-1926.6, -193], [-1925, -223.5], [-1919.5, -223], [-1922, -186], [-1935, -187]], { y0: b, y1: b + 3.9, color: '#e6dcc4', techo: ROJO, pretil: 0.15 })
  const lona: Punto[] = [[-1929, -228], [-1934, -247], [-1934, -261], [-1918, -260.5], [-1919.5, -228]]
  t.losa('liso', lona, b + 5, '#e3cf8d')
  lados(lona).forEach(l => { t.lienzo('liso', l).bloque(0, t.lienzo('liso', l).largo, b + 4.7, b + 5, -0.1, 0, '#d8c27c'); m.caja(0.2, 0.2, b - 1, b + 4.9, l[0][0], -l[0][1], '#8a857c') })
  // Cierre del predio: reja sobre murete al norte y poniente, barda de piedra con portones rojos al oriente y sur
  const NE: Punto = [-1921, -175], N: Punto = [-2016, -181.5], SO: Punto = [-2011.5, -263.5], SE: Punto = [-1916.5, -262], CAFES = '#3a2f2b', MURETE = '#c2ad91'
  reja(t, [[NE[0] - 5, NE[1] - 0.3], N], 2.6, 0.95, CAFES, MURETE); reja(t, [N, [-2014, -222], SO], 2.6, 0.95, CAFES, MURETE)
  const pilar = (x: number, y: number) => {
    const z = t.suelo(x, y)
    m.caja(0.75, 0.75, z - 1, z + 3.2, x, -y, MURETE).caja(1.05, 1.05, z + 3.2, z + 3.45, x, -y, '#efece4')
    jarra(m, x, y, z + 3.45, 0.75, '#2c2a29', [[0.2, 0], [0.12, 0.2], [0.42, 0.6], [0.5, 1]], 6); jarra(m, x, y, z + 4.1, 0.95, '#2c2a29', [[0.05, 0], [0.22, 0.3], [0.08, 0.6], [0.02, 1]], 5)
  }
  for (const i of rango(9)) pilar(...entre(N, NE, i / 8 * 0.965)); for (const i of rango(3)) pilar(...entre([-2014, -222], SO, (i + 0.4) / 2.6)); for (const i of rango(3)) pilar(...entre(N, [-2014, -222], (i + 1) / 3.6))
  for (const [p, q] of [[SE, NE], [SO, SE]] as Lado[]) {
    const l = t.lienzo('tosco', [p, q]), n = Math.round(l.largo / 14)
    for (const i of rango(n)) {
      const a = entre(p, q, i / n), z = t.suelo(...a), W = l.largo / n, puerta = p === SE && [1, 4].includes(i)
      l.bloque(i * W, (i + 1) * W, z - 1, z + 3.4, -0.4, 0, '#b3a083')
      if (puerta) t.lienzo('liso', [p, q]).bloque((i + 0.5) * W - 1.8, (i + 0.5) * W + 1.8, z, z + 3, -0.45, 0.06, '#a03a2c')
    }
  }
  const e = t.suelo(...NE)
  t.aparte(NE[0] - 2.5, NE[1] - 1, 40, q => { q.liso.caja(4.6, 0.6, -1, 4, 0, 0, '#cbbda6').caja(5.2, 1, 4, 4.4, 0, 0, '#efece4').caja(2, 0.1, 0.1, 2.9, 0, 0.33, '#a03a2c') }, e)
  manto(t, [N, NE, SE, SO, [-2014, -222]], '#a7a39b', 0.1, [arco(C, 38, 0, 345, 23)])
}
/** Balcón de herrería: piso y barrotes. */
function balcon(l: Lienzo, a: number, w: number, y: number, f = 0) {
  l.bloque(a - w / 2, a + w / 2, y - 0.08, y, f, f + 0.55, '#2f2d2c').bloque(a - w / 2, a + w / 2, y + 0.95, y + 1, f + 0.5, f + 0.55, '#2f2d2c')
  for (const i of rango(9)) l.bloque(a - w / 2 + i * (w - 0.04) / 8, a - w / 2 + i * (w - 0.04) / 8 + 0.04, y, y + 0.95, f + 0.5, f + 0.54, '#2f2d2c')
}
/** Anexo de block con escalera de concreto en zigzag; `s` lo refleja. */
function anexo(t: Taller, c: Punto, rumbo: number, s: number, b: number, caseta: boolean) {
  t.aparte(...c, rumbo, q => {
    const P = '#b5afa6', K = '#aaa9a1', X = (a: number, w: number): Punto[] => { const [x0, x1] = [s * a, s * (a + w)].sort((u, v) => u - v); return rect(x0, -5, x1, 1) }, H = caseta ? 11.3 : 8.6, V = '#2f3133'
    const cc = X(-6.8, 7.4), ll = lados(cc)
    ll.forEach((l, i) => {
      const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), v: Vano[] = i === 2 ? [] : L > 6.5 ? [[L * 0.28, 0.8, 1.4, 1.4], [L * 0.28, 0.8, 4.4, 2.1], [L * 0.75, 0.8, 1.4, 1.4], [L * 0.75, 0.8, 5.2, 1.4]] : [[L / 2, 0.8, 1.4, 1.4], [L / 2, 0.8, 4.8, 1.5]]
      const m = pano(q, l, -3, H, P, v, { clase: 'cantera', vidrio: V })
      if (i === 0) balcon(m, L * 0.28, 1.5, 4.35)
    })
    q.losa('muro', cc, H - 0.6, '#a39c90')
    // Escalera: cuatro apoyos, tramos al frente y al fondo, descansos y barandal rojo
    const x = (a: number) => s * a, sube = caseta ? [[4.4, 0, 3.6, -1], [4.4, 3.6, 6.7, 1], [0.8, 6.7, 10.2, -1], [4.4, 10.2, 13.2, 1]] : [[4.4, 0, 3.6, -1], [4.4, 3.6, 6.7, 1]]
    for (const a of [1.1, 6.4]) for (const z of [0.4, 4.7]) q.muro.caja(0.55, 0.7, -3, caseta ? 13.4 : 8, x(a), z, K)
    for (const [z, y0, y1, d] of sube) {
      const [a0, a1] = d > 0 ? [1.1, 6.4] : [6.4, 1.1]
      viga(q.muro, [x(a0), -z, y0 + 0.1], [x(a1), -z, y1 + 0.1], 1.4, 0.75, K)
      for (const h of [0.75, 1.3]) viga(q.liso, [x(a0), -z - 0.65, y0 + h], [x(a1), -z - 0.65, y1 + h], 0.06, 0.06, '#8d4a3c')
      q.muro.caja(1.7, 5.2, y1 - 0.25, y1, x(d > 0 ? 7 : 0.7), 2.4, K)
      if (d > 0) for (const z1 of [0.2, 4.9]) viga(q.liso, [x(7.8), -z1, y1 + 1.1], [x(6.2), -z1, y1 + 1.1], 0.06, 0.06, '#8d4a3c')
    }
    if (!caseta) return
    // Palco de autoridades sobre el borde, blanco y con tejadillo
    const p = rect(-6.6, -0.6, 2.4, 6)
    lados(p).forEach(l => { const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]); pano(q, l, 12.8, 16.7, '#f2f3ee', fila(L > 7 ? 4 : 3, 0.3, L - 0.3, L > 7 ? 1.75 : 1.6, 15.1, 1.15), { vidrio: '#5a4f45' }) })
    q.liso.caja(9.9, 7.5, 16.7, 16.95, -2.1, -2.7, '#7d3f31').caja(8.8, 6.4, 16.95, 17.05, -2.1, -2.7, '#c9c4ba')
  }, b)
}
/** Torre de celosía con platos. */
function antena(t: Taller, x: number, n: number, h: number) {
  const b = t.suelo(x, n), m = t.liso, w = (y: number) => 0.95 - 0.55 * y / h, E: Punto[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], P = (i: number, y: number): P3 => [x + E[i % 4][0] * w(y), n + E[i % 4][1] * w(y), b + y], N = 9, color = (i: number) => i % 4 < 2 ? '#b5483a' : '#e8e4dc'
  for (const k of rango(N)) for (const i of rango(4)) {
    const y0 = h * k / N, y1 = h * (k + 1) / N
    viga(m, P(i, y0), P(i, y1), 0.11, 0.11, color(k)); viga(m, P(i, y0), P(i + 1, y1), 0.05, 0.05, color(k)); viga(m, P(i, y1), P(i + 1, y1), 0.05, 0.05, color(k))
  }
  for (const [y, az] of [[27, 40], [22, 80], [18.5, 300], [14.5, 20]]) { const [a, c] = polar([x, n], w(y) + 0.5, az); m.add(new THREE.CylinderGeometry(0.75, 0.6, 0.45, 12).rotateX(Math.PI / 2), '#dfe3e4', a, b + y, -c, Math.PI - az * RAD) }
}

// ── Hospital de la Mujer ──────────────────────────────────────────

function mujer(t: Taller) {
  const w = ejes([3960, -1100], 156.5), piso = (color: string, sube: number, ...c: Punto[]) => manto(t, c.map(([u, v]) => w(u, -v)), color, sube, [], 8)
  piso('#a8a59d', 0.1, [6, 25], [46, 28], [46, 44], [10, 44], [6, 38]); piso('#b08573', 0.17, [6, 25], [50, 25], [50, 28.6], [17, 28.6], [11.5, 34], [11.5, 40], [6, 38])
  const PARDO = '#7f5c49', TEJADO = '#8a5f47', NIEVE = '#efece3', GUINDA = '#6b2a33', VID = '#3b4247', J = '#8f7aa6'
  t.aparte(3960, -1100, 156.5, q => {
    const m = q.liso
    // Cuerpo de la entrada, con tragaluz corrido y patio
    nave(q, [[-21, -3], [10, -3], [10, 25], [6, 25], [6, 38], [-21, 38]], { y0: 0, y1: 8, color: NIEVE, techo: ROJO, pretil: 0.5, patios: [rect(-8, 5, -3, 15)] }, { 0: hilera(15, 0.8, 5.6, 0.9), 5: pisos(9, 1.4, 1.2, 1.4, 5), 4: pisos(6, 1.5, 1.3, 1.2, 5) }, VID)
    q.vidrio.caja(6, 19, 8, 8.5, -6, -28, '#46566b')
    for (const i of rango(7)) m.caja(6.4, 0.25, 8.4, 8.75, -6, -19 - i * 3, '#dcd8cd')
    alas(q, { color: NIEVE, techo: ROJO, vidrio: VID }, [
      { r: [10, -4, 52, 25], h: 6.4, techo: PARDO, patios: [rect(12, 5, 18, 14), rect(40.5, -1, 51, 5)], v: { 2: L => [...rango(5).map((i): Vano => [L - 3 - i * 2.1, 0.8, 4.2, 0.8]), ...fila(5, 1, L - 17, 1.5, 3.6, 1.2)] } },
      { r: [38, 20, 45, 28], h: 7.6, techo: '#7c4a38' },
      { r: [52, -30, 67, 17], h: 7.4, v: { 1: hilera(13, 1.6, 3.4, 1.4), 2: hilera(4, 1.6, 3.4, 1.4) } },
      { r: [60, 17, 66, 26], h: 5.4, techo: PARDO },
      { r: [34, -17, 54, -8], h: 10, techo: '#99948a', v: { 0: hilera(7, 1.6, 7.8, 1), 2: hilera(7, 1.6, 7.8, 1) } },
      { r: [20, -30, 52, -4], h: 6.6 }, { r: [12, -42, 20, -25], h: 7, v: { 0: hilera(3, 1.2, 3.6, 1.2), 3: hilera(5, 1.2, 3.6, 1.2) } },
      { r: [-21, -20, -14, -3], h: 6.8, v: { 0: hilera(3, 1, 3.4, 1.2) } }, { r: [7.6, -36, 12, -6], h: 5.2, techo: '#7c4a38' }, { r: [-14, -37, -10.4, -12], h: 5, techo: PARDO, v: { 0: hilera(1, 1.2, 1, 2.2) } },
      { r: [-28, -37, -14, -17], h: 6, v: { 0: hilera(6, 1.1, 2.6, 1.3) } }, { r: [-33, -38, -28, -13], h: 5, techo: '#7c4a38' },
      { r: [-60, -39, -50, -13], h: 6, v: { 0: hilera(4, 1.1, 2.6, 1.3), 3: hilera(9, 1.1, 2.6, 1.3) } },
      { r: [-73, -9, -64, 17], h: 5.4, techo: PARDO, v: { 0: hilera(3, 1.2, 1.6, 1.4), 3: hilera(8, 1.2, 1.6, 1.4) } }, { r: [-36, 14, -25, 27], h: 5.2 }, { r: [-30, -8, -24, 0], h: 5.4, techo: PARDO },
    ])
    // Salas de teja
    for (const [x0, x1, y0, y1, eje] of [[-10, 7.6, -37, -12, 'x'], [-50, -33, -40, -14, 'x'], [28, 60, -50, -34, 'x']] as [number, number, number, number, 'x' | 'z'][]) {
      nave(q, rect(x0, y0, x1, y1), { y0: 0, y1: 5.2, color: NIEVE, pretil: 0 }, { 0: hilera(Math.round((x1 - x0) / 2.6), 1.2, 2.2, 1.3) }, VID)
      aguas(m, [x0, x1, -y1, -y0], 5.2, 2.1, TEJADO, eje)
    }
    // Claustro de la jacaranda
    nave(q, rect(-64, -9, -36, 28), { y0: 0, y1: 5, color: NIEVE, pretil: 0, patios: [rect(-56, 7, -44, 20)] }, { 0: hilera(8, 1.2, 1.5, 1.5), 2: hilera(8, 1.2, 1.5, 1.5) }, VID)
    claustro(m, [-64.5, -9.5, -35.5, 28.5], [-55.6, 7.4, -44.4, 19.6], 5.05, 1.9, TEJADO)
    q.losa('liso', rect(-56, 7, -44, 20), 0.2, PASTO)
    arbol(q, -51, 14, 9, 4.6, J); arbol(q, -29, 7, 12, 6.2)
    // Entrada: dintel ancho, tres vanos altos de arco rebajado y el cilindro
    const e: Lado = [[6, 25], [6, 38]], l = q.lienzo('liso', e), f = new THREE.Shape()
    f.moveTo(0, -3).lineTo(9.6, -3).lineTo(9.6, 6.2).lineTo(0, 6.2).closePath()
    for (const a of [1.95, 4.8, 7.65]) { const p = new THREE.Path(); p.moveTo(a - 1.27, 0).lineTo(a - 1.27, 4.5).quadraticCurveTo(a, 5.6, a + 1.27, 4.5).lineTo(a + 1.27, 0).closePath(); f.holes.push(p) }
    m.caja(0.35, 13, -3, 8.5, 5.4, -31.5, NIEVE)
    l.pon(new THREE.ExtrudeGeometry(f, { depth: 0.6, bevelEnabled: false, curveSegments: 6 }), '#f4f2ea', 0, 0, 0)
    q.lienzo('vidrio', e).bloque(0.5, 9.2, 0, 5.4, 0.05, 0.16, '#2a2a2c')
    l.bloque(-0.4, 10.2, 5.7, 7.4, 0, 3.2, '#f4f2ea').bloque(-0.4, 10.2, 7.4, 7.55, 0, 3.3, '#d5d3cc')
    letrero(l, 'HOSPITAL DE LA MUJER', 5.4, 6.15, 0.75, 3.24, '#77777a', 8.6)
    m.prisma(3.4, 24, -3, 9, 6.2, -38.2, '#f4f2ea').prisma(3.5, 24, 9, 9.25, 6.2, -38.2, '#ddd9cf').prisma(3.1, 24, 9.2, 9.32, 6.2, -38.2, ROJO).prisma(3.45, 24, -3, 1.1, 6.2, -38.2, GUINDA)
    q.lienzo('liso', [[52, 25], [10, 25]]).bloque(0, 42, -1, 1.1, 0, 0.06, GUINDA)
    for (const i of rango(6)) m.caja(1.7, 0.55, 0.42, 0.5, 13 + i * 2, -25.9, '#a9aaa8').caja(1.7, 0.08, 0.5, 0.95, 13 + i * 2, -25.7, '#a9aaa8')
    // Explanada de ladrillo y glorieta con la escultura de bronce
    const G: Punto = [21, 37], g = t.suelo(...w(21, -37)) - t.suelo(3958, -1070)
    m.prisma(4.4, 28, g - 1.5, g + 0.4, G[0], -G[1], '#e0b83c').prisma(4.1, 28, g, g + 0.47, G[0], -G[1], '#8d9a5c')
    m.caja(1.7, 1.7, g, g + 1.5, 21.6, -37.8, GUINDA).caja(1.5, 1.5, g + 1.5, g + 3.1, 21.6, -37.8, NIEVE).caja(1.75, 1.75, g + 3.1, g + 3.3, 21.6, -37.8, '#b98a72').caja(0.05, 1, g + 1.8, g + 2.6, 22.38, -37.8, '#4d4a40')
    figura(m, 21.6, 37.8, g + 3.3, 1.9)
    // Arbusto recortado: un cojín de cantos redondos
    const seto = new THREE.BoxGeometry(2, 2, 2, 6, 4, 8), sp = seto.attributes.position
    for (const i of rango(sp.count)) { const v = [sp.getX(i), sp.getY(i), sp.getZ(i)], f = Math.pow(v.reduce((a, c) => a + Math.abs(c) ** 5, 0), -0.2); sp.setXYZ(i, v[0] * f * 1.15, v[1] * f * 0.95, v[2] * f * 2.1) }
    seto.computeVertexNormals()
    m.add(seto, '#66804a', 20.6, g + 2.3, -34.8).prisma(0.18, 6, g + 0.3, g + 1.6, 20.6, -34.8, '#7a6248')
  }, t.suelo(3958, -1070))
}
/** Mujer sentada con un niño en brazos, en bronce. */
function figura(m: Modelo, x: number, n: number, y: number, h: number) {
  const B = '#4a3c30', bola = (r: number, a: number, b: number, c: number, e: [number, number, number] = [1, 1, 1]) => m.add(new THREE.IcosahedronGeometry(r * h, 1).scale(...e), B, x + a * h, y + b * h, -n + c * h)
  m.prisma(0.3 * h, 8, y, y + 0.3 * h, x, -n, B, 0.24 * h)
  bola(0.2, 0, 0.45, 0, [0.85, 1.35, 1]); bola(0.11, 0.02, 0.86, 0); bola(0.11, 0.22, 0.34, 0.1, [2, 0.8, 0.9]); bola(0.11, 0.22, 0.34, -0.1, [2, 0.8, 0.9]); bola(0.13, 0.17, 0.52, 0, [0.9, 1.1, 0.9]); bola(0.07, 0.2, 0.68, 0)
}

// ── Hospital General de Zona 83 ───────────────────────────────────

function hgz83(t: Taller) {
  const w = ejes([1700, -2240], 192.5)
  manto(t, ([[-17.2, -39], [18, -31], [50, -24], [50, -14.5], [-17.2, -14.4]] as Punto[]).map(([u, v]) => w(u, -v)), ASFALTO, 0.1, [], 8)
  const MURO = '#e6e7e3', LAMINA = '#eceeed', CREMA = '#d9d8c8', VID = '#39474a', PATIO = '#a7a39b'
  t.aparte(1700, -2240, 192.5, q => {
    const m = q.liso, O = { color: MURO, techo: '#85473f', pretil: 0.45, vidrio: VID }
    // Azotea roja con patios y cuartos de lámina; encima, la nave larga con su franja de ventilas
    alas(q, O, [
      { r: [-38, -14, 50, 21], h: 5, patios: [rect(12, -3, 22, 5), rect(28, 8, 38, 18)], v: { 1: hilera(9, 1.6, 2, 1.4) } },
      { r: [0, 21, 13, 29], h: 5 }, { r: [21, 21, 44, 29], h: 5 },
      { r: [1, 8, 6, 18], h: 6.8, techo: LAMINA }, { r: [1, -13, 6, -5], h: 6.8, techo: LAMINA }, { r: [28, -13, 38, -5], h: 6.8, techo: LAMINA }, { r: [44, -3, 47, 18], h: 6.8, techo: LAMINA },
      { r: [-62, -14, -42, -5], h: 5, techo: LAMINA }, { r: [-42, -14, -38, -5], h: 4.4, techo: LAMINA }, { r: [-68, 22, -38, 30], h: 4, techo: '#a5665a', v: { 0: hilera(8, 1.6, 1.4, 1.4) } },
      { r: [-73, 31, -63, 48], h: 4, techo: LAMINA }, { r: [-25, 21, -16, 29], h: 4.4, techo: LAMINA }, { r: [-12, 21, 0, 30], h: 4.4, techo: LAMINA }, { r: [-20, 30, 50, 33], h: 3.4, techo: LAMINA },
    ])
    for (const [x0, y0, x1, y1] of [[12, -3, 22, 5], [28, 8, 38, 18]]) q.losa('liso', rect(x0, y0, x1, y1), 0.15, x0 < 20 ? PASTO : PATIO)
    arbol(q, 17, 1.5, 8.5, 4.6, '#8f7aa6')
    // [x0, x1, y0, y1, muro, cumbre, eje, color del techo]
    const N = (x0: number, x1: number, y0: number, y1: number, h: number, sube: number, eje: 'x' | 'z', v: Record<number, (L: number) => Vano[]> = {}, techo = LAMINA) => {
      nave(q, rect(x0, y0, x1, y1), { y0: 0, y1: h, color: CREMA, pretil: 0 }, v, VID)
      aguas(m, [x0, x1, -y1, -y0], h, sube, techo, eje, { hastial: CREMA, costillas: Math.round((eje === 'x' ? x1 - x0 : y1 - y0) / 7), costilla: '#d6d9d8' })
    }
    N(-33, -4, -3, 20, 8, 1.3, 'x', { 0: hilera(14, 1.6, 6.4, 0.9), 2: hilera(14, 1.6, 6.4, 0.9), 1: hilera(9, 1.8, 6.4, 0.9) })
    N(-71, -39, -5, 20, 6.6, 1.4, 'x', { 3: hilera(9, 1.6, 4.4, 1.1) }, '#dcdbcc')
    N(-57, -32, -23, -15, 5, 0.7, 'x', { 0: hilera(8, 1.6, 3, 1) })
    N(-72, -17.2, -40, -23, 6, 1.9, 'x', { 0: hilera(18, 1.7, 3.6, 1.2), 3: hilera(5, 1.7, 3.6, 1.2) })
    N(-70, -53, 63, 101, 6.4, 1.7, 'z', { 0: hilera(3, 3, 0.3, 3.6), 3: hilera(9, 2, 4.4, 1) }); N(-53, -36, 63, 113, 6.4, 1.7, 'z', { 0: hilera(3, 3, 0.3, 3.6) }); N(-36, -18, 51, 102, 6.4, 1.7, 'z', { 0: hilera(3, 3, 0.3, 3.6) }); N(-16, 0.5, 70, 99, 6, 1.5, 'z', { 1: hilera(7, 2, 3.8, 1) })
    for (const i of rango(8)) N(-16 + i * 9.6, -7.6 + i * 9.6, 33, 67, 4, 1.1, 'z', { 2: hilera(2, 2.2, 1.4, 1.6) })
    // Muro ciego de la entrada, apenas curvo, y el pórtico remetido
    const curva: Punto[] = [[-4.6, -15.4], [8, -16.4], [22, -16.8], [36, -16.3], [50.4, -14.9]]
    curva.slice(1).forEach((p, i) => q.lienzo('liso', [curva[i], p]).bloque(0, Math.hypot(p[0] - curva[i][0], p[1] - curva[i][1]), -3, 6.9, -0.5, 0, '#dfe2e1'))
    m.caja(0.5, 2, -3, 6.9, -4.7, 14.9, '#dfe2e1')
    const fondo: Lado = [[-17.2, -14.4], [-4.6, -14.4]]
    pano(q, fondo, -3, 6.4, CREMA, [[2.6, 4.2, 0.1, 4], [6.4, 2.6, 0.1, 4], [10, 4, 0.1, 4]], { vidrio: '#2f4a42' })
    q.liso.caja(2.2, 0.1, 0.1, 4.1, -10.8, 14.42, '#3f8f63')
    q.lienzo('liso', fondo).bloque(0.4, 12.2, 2.2, 2.42, 0, 0.16, '#d9dcda')
    q.lienzo('liso', [[-17.2, -40], [-17.2, -14]]).bloque(0, 25.6, -3, 6, -0.4, 0.1, CREMA)
    // Toldo inclinado de paneles sobre armadura
    const T = (a: number, b: number, baja = 0): P3 => [-17 + a * 12.6, -15 - b * 11.5, 5.7 + b * 1.7 - baja]
    placa(m, [T(0, 0), T(1, 0), T(1, 1), T(0, 1)], 0.12, '#86a096', '#a9b3b0')
    for (const i of rango(6)) { viga(m, T(i / 5, 0, 0.95), T(i / 5, 1, 0.95), 0.09, 0.09, '#c3c8c8'); viga(m, T(0, i / 5, 0.95), T(1, i / 5, 0.95), 0.09, 0.09, '#c3c8c8') }
    for (const i of rango(5)) for (const j of rango(5)) for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 1]]) viga(m, T((i + a) / 5, (j + b) / 5, 0.95), T((i + 0.5) / 5, (j + 0.5) / 5, 0.1), 0.06, 0.06, '#b4baba')
    for (const [a, b] of [[0.04, 0.9], [0.96, 0.9]]) { const [x, n, y] = T(a, b, 0.95); m.prisma(0.28, 12, -2, y, x, -n, '#9aa3a5') }
    // Rampa, jardinera de piedra negra y barandal
    m.caja(12.6, 11, -1, 0.12, -10.8, 20, '#8f9190')
    nave(q, [[-0.5, -17.4], [17, -28], [34, -27], [34, -17]], { y0: 0, y1: 1.1, color: '#4b4a48', clase: 'tosco', pretil: 0.1, techo: '#7b7977', corona: '#2f6b4d' })
    letrero(q.lienzo('liso', [curva[0], curva[1]]), 'H.G.Z. 83', 7.6, 3.5, 0.75, 0.05, '#4a3b32')
    for (const x of [-20, -6, 8, 24, 41]) m.caja(0.3, x < 0 ? 10.5 : 34, 5, 5.22, x, x < 0 ? 8.6 : -3.5, '#7a3730')
    m.caja(54, 0.3, 5, 5.23, 23, 9.4, '#7a3730')
    for (const [p, r] of [[[-2.6, -17.6], [8, -24.4]], [[8, -24.4], [15, -28.6]]] as Lado[]) { for (const h of [0.5, 0.95]) viga(m, [...p, h], [...r, h], 0.07, 0.07, '#4d78a8'); for (const i of rango(7)) { const [x, n] = entre(p, r, i / 6); m.caja(0.07, 0.07, -0.5, 0.95, x, -n, '#4d78a8') } }
    for (const [x, n, h, r] of [[29, -20, 10, 4.8], [16, -25, 9, 4.2], [40, -21, 9.5, 4.6], [50, -24, 9, 4.2], [30, -30, 8, 3.6], [-76, -2, 7, 2.8], [-76, 14, 7, 3], [-76, -26, 7, 2.8], [55, 38, 9, 4.6]]) arbol(q, x, n, h, r)
  }, t.suelo(1690, -2258))
}
/** Vecino institucional al oriente del HGZ 83, resuelto con la vista de satélite. */
function anexo83(t: Taller) {
  t.aparte(1842, -2228, 192.5, q => {
    const CREMA = '#ddd2b8', TECHO = '#8a5140', m = q.liso, NERVIO = '#a5705d'
    const v = (n: number) => pisos(n, 1.8, 1.5, 1.2, 4.8)
    alas(q, { color: CREMA, techo: TECHO, pretil: 0.2, vidrio: '#46545a' }, [
      { r: [-28, -12, 32, 12], h: 8.6, v: { 0: v(16), 1: v(6), 2: v(16), 3: v(6) } }, { r: [-28, -33, 7.5, -17], h: 7.8, v: { 0: v(10), 1: v(4), 3: v(4) } }, { r: [-20, -17, -5, -12], h: 7.4 },
      { r: [18, 12, 30, 18], h: 6 }, { r: [-43, 27, 10, 40], h: 5.6, techo: '#8d7a78', v: { 0: hilera(16, 1.8, 1.4, 1.5) } }, { r: [-27, 14, -21, 23], h: 4, techo: '#8d7a78' },
    ])
    aguas(m, [-28, 32, -12, 12], 8.85, 1.2, TECHO, 'x', { costillas: 8, costilla: NERVIO, vuelo: 0.3 }); aguas(m, [-28, 7.5, 17, 33], 8.05, 0.9, TECHO, 'x', { costillas: 5, costilla: NERVIO, vuelo: 0.3 })
    for (const i of rango(8)) m.caja(0.3, 13.4, 5.5, 6.05, -43 + i * 7.55, -33.5, '#c9beab')
    for (const [x, n, h, r] of [[-2, 20, 11, 4.6], [6, 23, 8, 3.2], [18, 21, 5, 2], [20, -20, 9, 4], [13, -27, 8, 3.4], [-15, -36, 8, 3]]) arbol(q, x, n, h, r)
  })
}

// ── Casa Michoacán ────────────────────────────────────────────────

function casaMichoacan(t: Taller) {
  const SILLAR = '#d3b7a3', MARCO = '#e0d3c4', MADERA = '#3a2a22', TEJADO = '#96604a', VID = '#5b666b'
  t.aparte(-1080, -2662, 233, q => {
    const m = q.liso, c = q.cantera
    // Ventana chica con derrame ancho de cantera
    const ventana = (lado: Lado, a: number, y: number, w = 1.1, h = 1.5) => { const l = q.lienzo('cantera', lado), v = q.lienzo('vidrio', lado); for (const s of [-1, 1]) l.bloque(a + s * (w / 2 + 0.25) - 0.25, a + s * (w / 2 + 0.25) + 0.25, y - 0.45, y + h + 0.45, 0, 0.14, MARCO); for (const z of [y - 0.45, y + h]) l.bloque(a - w / 2, a + w / 2, z, z + 0.45, 0, 0.14, MARCO); v.bloque(a - w / 2, a + w / 2, y, y + h, 0, 0.05, VID) }
    // Casa de teja con hastiales y alas bajas de azotea roja
    cuerpo(q, rect(-27, -9.5, 30, 10.5), { y0: 0, y1: 7, color: SILLAR, clase: 'cantera', pretil: 0 })
    aguas(m, [-25.7, 28.7, -10.5, 9.5], 7.02, 3, TEJADO, 'x', { vuelo: 0.9, hastial: SILLAR })
    for (const x of [-27.15, 30.15]) { const s = new THREE.Shape([[-10.2, 0], [10.2, 0], [10.2, 0.35], [0, 3.75], [-10.2, 0.35]].map(p => new THREE.Vector2(...p as Punto))); c.add(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }), SILLAR, x, 7, -0.5, Math.PI / 2).add(new THREE.BoxGeometry(0.01, 0.01, 0.01), SILLAR, x, 7, 0) }
    for (const s of [-1, 1]) for (const x of [-26.9, 30.4]) viga(m, [x, 0.5 + s * 10.3, 7.4], [x, 0.5, 10.82], 0.62, 0.12, '#efe9de')
    alas(q, { color: SILLAR, techo: ROJO, pretil: 0.4 }, [{ r: [-16, -20, 5, -9.5], h: 5.6 }, { r: [5, -22, 17, -9.5], h: 6.6 }].map(a => ({ ...a, r: a.r as Ala['r'] })))
    cuerpo(q, rect(-27, -20.5, -16, -9.5), { y0: 0, y1: 5, color: SILLAR, clase: 'cantera', techo: ROJO, pretil: 0.45, corona: '#efe9de' })
    const largo: Lado = [[30, 10.5], [-27, 10.5]], sureste: Lado = [[30, -9.5], [30, 10.5]], suroeste: Lado = [[-16, -20], [5, -20]], NO: Lado = [[-27, 10.5], [-27, -20.5]]
    for (const i of rango(10)) for (const y of [1.3, 4.7]) ventana(largo, 3.5 + i * 5.55, y)
    for (const i of rango(4)) for (const y of [1.3, 4.7]) ventana(sureste, 3 + i * 4.7, y)
    for (const i of rango(5)) ventana(suroeste, 2.4 + i * 4.1, 1.5)
    for (const i of rango(3)) for (const y of [1.2, 4.2]) ventana([[5, -22], [17, -22]], 2 + i * 4, y)
    for (const [a, y, w] of [[4, 1.2, 1.3], [9.2, 1.2, 1.3], [16, 1.2, 0.9], [4, 4.8, 1.2], [12, 4.8, 1.2], [26, 1.2, 0.9], [29.2, 1.2, 0.9]]) ventana(NO, a, y, w)
    // Tragaluces de la azotea y teja del costado suroriente
    for (const [x, n] of [[-13, -14], [-8.5, -12.4], [2, -11.5], [6.5, -12]]) q.vidrio.caja(3, 2.2, 5.6, 6.9, x, -n, '#7d878a')
    placa(m, [[17, -26.5, 5.6], [21.8, -26.5, 4], [21.8, -9.6, 4], [17, -9.6, 5.6]], 0.18, TEJADO, '#7d4b34')
    c.caja(0.5, 17, -3, 5.4, 17.2, 18, SILLAR); for (const i of rango(5)) m.prisma(0.2, 8, -2, 3.9, 21.4, 11 + i * 3.7, MARCO)
    // Pórtico para coches: columnas toscanas, vigas oscuras, faldón de teja y balaustrada
    const l = q.lienzo('cantera', NO), a0 = 19.4, a1 = 28.4, F = 7
    for (const a of [a0 + 0.8, a1 - 0.8]) for (const f of [1.1, F - 0.6]) {
      l.bloque(a - 0.5, a + 0.5, -2, 0.4, f - 0.5, f + 0.5, MARCO)
      l.pon(new THREE.CylinderGeometry(0.28, 0.35, 3.1, 14), MARCO, a, 1.95, f).pon(new THREE.CylinderGeometry(0.44, 0.44, 0.2, 14), MARCO, a, 0.5, f).pon(new THREE.CylinderGeometry(0.37, 0.37, 0.12, 14), MARCO, a, 3.2, f).pon(new THREE.CylinderGeometry(0.46, 0.32, 0.22, 14), MARCO, a, 3.6, f)
      l.bloque(a - 0.5, a + 0.5, 3.7, 3.92, f - 0.5, f + 0.5, MARCO)
    }
    const d = q.lienzo('liso', NO)
    for (const a of [a0 + 0.8, a1 - 0.8]) d.bloque(a - 0.2, a + 0.2, 3.92, 4.45, 0, F + 0.1, MADERA)
    for (const f of [1.1, F - 0.6]) d.bloque(a0 - 0.1, a1 + 0.1, 3.94, 4.47, f - 0.2, f + 0.2, MADERA)
    for (const i of rango(13)) d.bloque(a0 - 0.6 + i * 0.85 - 0.07, a0 - 0.6 + i * 0.85 + 0.07, 4.47, 4.65, 0, F + 0.9, MADERA)
    d.bloque(a0 - 0.7, a1 + 0.7, 4.65, 4.8, 0, F + 0.8, '#5a4334')
    for (const [p, r] of [[[a0 - 0.72, 0], [a0 - 0.72, F + 0.75]], [[a1 + 0.72, 0], [a1 + 0.72, F + 0.75]], [[a0 - 0.72, F + 0.75], [a1 + 0.72, F + 0.75]]] as Lado[]) d.bloque(Math.min(p[0], r[0]) - 0.06, Math.max(p[0], r[0]) + 0.06, 4.42, 4.66, Math.min(p[1], r[1]), Math.max(p[1], r[1]) + 0.06, '#efe9de')
    const W = (a: number, f: number, y: number): P3 => { const [x, z] = l.en(a, f); return [x, -z, y] }, e = 1.35, i0 = 0.35
    placa(m, [W(a0 - e, F + e, 4.72), W(a1 + e, F + e, 4.72), W(a1 - i0, F - i0, 5.4), W(a0 + i0, F - i0, 5.4)], 0.14, TEJADO, '#7d4b34')
    placa(m, [W(a0 - e, 0, 4.72), W(a0 - e, F + e, 4.72), W(a0 + i0, F - i0, 5.4), W(a0 + i0, 0, 5.4)], 0.14, TEJADO, '#7d4b34')
    placa(m, [W(a1 + e, 0, 4.72), W(a1 + e, F + e, 4.72), W(a1 - i0, F - i0, 5.4), W(a1 - i0, 0, 5.4)], 0.14, TEJADO, '#7d4b34')
    for (const i of rango(18)) { const a = a0 - e + 0.2 + i * (a1 - a0 + 2 * e - 0.4) / 17; viga(m, W(a, F + e, 4.76), W(Math.min(a1 - i0, Math.max(a0 + i0, a)), F - i0, 5.44), 0.2, 0.1, i % 2 ? '#a86b4c' : '#87523c') }
    l.bloque(a0 + i0, a1 - i0, 5.2, 5.45, 0, F - i0, '#cbb29f')
    const bal = (p: P3, r: P3, n: number) => { viga(c, [p[0], p[1], 6.42], [r[0], r[1], 6.42], 0.34, 0.16, MARCO); viga(c, [p[0], p[1], 5.5], [r[0], r[1], 5.5], 0.34, 0.14, MARCO); for (const i of rango(n)) { const x = p[0] + (r[0] - p[0]) * (i + 0.5) / n, y = p[1] + (r[1] - p[1]) * (i + 0.5) / n; c.add(new THREE.LatheGeometry([[0.07, 0], [0.13, 0.22], [0.06, 0.5], [0.12, 0.78]].map(k => new THREE.Vector2(...k as Punto)), 7), MARCO, x, 5.57, -y) } }
    const A = a0 + 0.6, B = a1 - 0.6, Z = F - 0.6
    bal(W(A, 0.3, 0), W(A, Z, 0), 15); bal(W(B, 0.3, 0), W(B, Z, 0), 15); bal(W(A, Z, 0), W(B, Z, 0), 19)
    for (const [a, f] of [[A, Z], [B, Z]]) { const [x, n] = W(a, f, 0); c.caja(0.55, 0.55, 5.4, 6.7, x, -n, MARCO); jarra(c, x, n, 6.7, 0.95, MARCO, [[0.2, 0], [0.12, 0.15], [0.34, 0.45], [0.26, 0.8], [0.36, 1]]) }
    // Puerta en arco con escalones y faroles
    const p = 22.6
    l.pon(new THREE.RingGeometry(1.35, 1.75, 16, 1, 0, Math.PI), MARCO, p, 2, 0.1)
    for (const s of [-1, 1]) l.bloque(p + s * 1.55 - 0.2, p + s * 1.55 + 0.2, 0, 2, 0, 0.1, MARCO)
    d.pon(new THREE.CircleGeometry(1.36, 16, 0, Math.PI), MADERA, p, 2, 0.06).bloque(p - 1.35, p + 1.35, 0.5, 2, 0, 0.06, MADERA)
    for (const i of rango(3)) l.pon(new THREE.CylinderGeometry(2.7 - i * 0.4, 2.7 - i * 0.4, 0.17, 18, 1, false, -Math.PI / 2, Math.PI), '#cbb7a6', p, 0.09 + i * 0.17, 0)
    for (const s of [-1, 1]) d.bloque(p + s * 2.5 - 0.13, p + s * 2.5 + 0.13, 2.2, 2.8, 0.1, 0.36, '#26221f')
    l.bloque(a0 - 4, a1 + 5, -1, 0.06, 0, F + 5, '#b49c8c')
    // Edificio de la ayudantía, al fondo del patio de llegada
    alas(q, { color: '#e7ddcd', techo: '#9a5842', pretil: 0.3 }, [{ r: [-67, -1, -36, 8.5], h: 4, v: { 0: hilera(8, 1.4, 1.3, 1.5), 1: hilera(2, 1.4, 1.3, 1.5) } }])
    for (const [x, n, h, r] of [[-15, 17, 11, 5], [-7, 15, 10, 4.4], [4, 16, 10, 4.6], [13, 17, 11, 5], [-29, 18, 10, 4.6], [31, 14, 10, 4.4], [35, 4, 12, 5.4], [33, -12, 11, 4.8], [-1, -24, 9, 4], [-31, -26, 8, 3.6], [14, -29, 10, 4.2]]) arbol(q, x, n, h, r)
  })
}

// ── ENES Unidad Morelia ───────────────────────────────────────────

const PEDRISCO = '#a9705f', COLADO = '#b3b2ac', AZOTEA = '#8c4f43'
/** Franjas corridas sobre una línea quebrada, vista con el exterior a la derecha del recorrido. */
function franjas(t: Taller, linea: Punto[], k: Clase, bandas: [y0: number, y1: number, color: string][], vidrio?: [y0: number, y1: number, color: string, fondo: number], grueso = 0.4) {
  linea.slice(1).forEach((q, i) => {
    const l: Lado = [linea[i], q], m = t.lienzo(k, l)
    for (const [y0, y1, c] of bandas) m.bloque(-0.02, m.largo + 0.02, y0, y1, -grueso, 0, c)
    if (vidrio) t.lienzo('vidrio', l).bloque(0, m.largo, vidrio[0], vidrio[1], -vidrio[3] - 0.1, -vidrio[3], vidrio[2])
  })
}
/** Edificio curvo de aulas: vidrio y cantera al frente, corredores atrás y testeros de concreto más altos que la azotea. */
function aulas(t: Taller, frente: Punto[], atras: Punto[], b: number, piso = 3.6) {
  const H = b + piso * 3, m = t.muro, VID = '#7f97a3'
  franjas(t, frente, 'cantera', [[b - 5, b + 0.9, PEDRISCO], [b + 3.05, b + piso + 0.85, PEDRISCO], [b + piso + 3.05, b + piso * 2 + 0.85, PEDRISCO], [b + piso * 2 + 3.05, H + 0.7, PEDRISCO]], [b + 0.8, H - 0.4, VID, 0.3])
  frente.slice(1).forEach((q, i) => { const l = t.lienzo('muro', [frente[i], q]), n = Math.max(1, Math.round(l.largo / 4.6)); for (const j of rango(n)) l.bloque((j + 0.5) * l.largo / n - 0.22, (j + 0.5) * l.largo / n + 0.22, b, H, -0.35, 0.06, '#9c958c') })
  franjas(t, atras, 'cantera', [[b - 5, b + 0.3, PEDRISCO], [b + piso - 0.35, b + piso + 1, PEDRISCO], [b + piso * 2 - 0.35, b + piso * 2 + 1, PEDRISCO], [H - 0.45, H + 0.7, PEDRISCO]], undefined, 0.25)
  atras.slice(1).forEach((q, i) => {
    const par: Lado = [atras[i], q], l = t.lienzo('liso', par), v = t.lienzo('vidrio', par), L = l.largo
    l.bloque(0, L, b - 1, H, -2.6, -2.3, '#cdb3a2')
    for (const k of rango(3)) { l.bloque(0, L, b + piso * k - 0.3, b + piso * k + 0.02, -2.4, -0.2, '#a8a49c'); v.bloque(0.4, L - 0.4, b + piso * k + 1.3, b + piso * k + 2.7, -2.34, -2.24, VID) }
    for (const a of [0.2, L / 2]) t.lienzo('muro', par).bloque(a - 0.2, a + 0.2, b - 2, H, -0.75, -0.3, COLADO)
  })
  t.losa('liso', [...atras, ...frente], H + 0.1, AZOTEA)
  for (const [p, q] of [[atras[atras.length - 1], frente[0]], [frente[frente.length - 1], atras[0]]] as Lado[]) {
    const l = t.lienzo('muro', [p, q]), L = l.largo
    l.bloque(-0.9, L + 0.9, b - 5, H + 1.9, -0.7, 0.45, COLADO)
    for (const y of [2.7, 5.5, 8.3, 11.1]) l.bloque(-0.9, L + 0.9, b + y, b + y + 0.05, 0.4, 0.49, '#98978f')
  }
  return m
}
/** Torre de escalera abierta con frente redondo, pretiles escalonados y remate macizo. */
function caracol(t: Taller, x: number, n: number, y0: number, r: number, b: number, h: number) {
  const c: Punto[] = [[x - r, y0], ...arco([x, n], r, 270, 90, 8), [x + r, y0]], cc = lados(c), N = Math.floor((h - 2.4) / 1.8)
  for (const i of rango(N)) for (const l of cc) { const m = t.lienzo('muro', l); m.bloque(0, m.largo, b + i * 1.8 - (i ? 0.2 : 4), b + i * 1.8 + 0.95, -0.25, 0, COLADO) }
  for (const i of rango(N)) if (i) t.losa('muro', c, b + i * 1.8 + 0.02, '#a5a49e')
  t.muro.caja(0.4, y0 - n + r * 0.4, b - 3, b + h - 0.5, x, -(y0 + n - r * 0.4) / 2, '#a3a29b')
  for (const l of cc) { const m = t.lienzo('muro', l); m.bloque(0, m.largo, b + h - 1.7, b + h, -0.3, 0, COLADO) }
  t.losa('liso', c, b + h - 0.15, '#7c4a3d')
}
/** Lona tensada entre cuatro esquinas, con comba al centro. */
function lona(m: Modelo, [a, b, c, d]: P3[], comba: number, color = '#f4f3ee', n = 6) {
  const P = (u: number, v: number): P3 => [0, 1, 2].map(i => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v + (i === 2 ? comba * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) : 0)) as P3
  caras(m, color, null, ...rango(n * n).map(k => { const i = k % n, j = Math.floor(k / n); return [P(i / n, j / n), P((i + 1) / n, j / n), P((i + 1) / n, (j + 1) / n), P(i / n, (j + 1) / n)] }))
}
/** Techo a dos aguas sobre cuatro esquinas cualesquiera; la cumbrera va del medio de d-a al medio de b-c. */
function aguas4(m: Modelo, [a, b, c, d]: Punto[], y: number, sube: number, color: string, hastial = color, costillas = 0, nervio = color) {
  const e = entre(a, d, 0.5), f = entre(b, c, 0.5), z = (p: Punto, h: number): P3 => [...p, h], o: P3 = [...entre(e, f, 0.5), y + sube / 3]
  caras(m, color, o, [z(a, y), z(b, y), z(f, y + sube), z(e, y + sube)], [z(d, y), z(c, y), z(f, y + sube), z(e, y + sube)])
  caras(m, hastial, o, [z(a, y), z(d, y), z(e, y + sube)], [z(b, y), z(c, y), z(f, y + sube)])
  for (const i of rango(costillas ? costillas + 1 : 0)) { const k = 0.004 + 0.992 * i / costillas, s = z(entre(e, f, k), y + sube + 0.05); for (const [p, q] of [[a, b], [d, c]]) viga(m, z(entre(p, q, k), y + 0.05), s, 0.3, 0.2, nervio) }
}
const ENES: Punto = [-3140, -5830]
function enes(t: Taller) {
  const m = t.liso, S = (x: number, y: number) => t.suelo(x, y), VID = '#66808b'
  // Docencia A, B, C y D
  const bA = 50, bB = 48.9, bC = 46.8, bD = 47.6
  aulas(t, [[-3177.5, -5800.6], [-3186.8, -5794.9], [-3196.6, -5791.9], [-3210.5, -5791.3], [-3217.4, -5792.3], [-3227.6, -5795]], [[-3223.5, -5809.9], [-3209.2, -5805], [-3197.1, -5806.3], [-3182.1, -5814.5]], bA)
  aulas(t, [[-3129, -5805.6], [-3137.9, -5810.6], [-3144.4, -5812], [-3153.1, -5811.7], [-3159.7, -5810.1], [-3166.3, -5805.5]], [[-3175.5, -5818.6], [-3165.5, -5823.7], [-3153.4, -5826.7], [-3142.7, -5827.1], [-3129.9, -5823.6], [-3119.8, -5819.3]], bB)
  aulas(t, [[-3042.6, -5784.2], [-3046, -5782.6], [-3060.3, -5777], [-3076.8, -5775], [-3095.8, -5779.4]], [[-3089.9, -5792.9], [-3081.8, -5789.8], [-3068, -5790.3], [-3056.7, -5793.8], [-3051.2, -5797.9]], bC)
  aulas(t, [[-3014, -5809.6], [-3023, -5814.5], [-3032.8, -5815.6], [-3043.9, -5813.7], [-3053.8, -5805.8]], [[-3063.2, -5819.7], [-3056.2, -5823.5], [-3048.4, -5826.3], [-3034.7, -5828.7], [-3014.6, -5826.5], [-3006.8, -5823.3]], bD)
  const tA = t.lienzo('liso', [[-3227.6, -5795], [-3223.5, -5809.9]])
  manto(t, [[-3227, -5792], [-3237, -5794], [-3232.4, -5813.5], [-3221, -5811.5], [-3223.5, -5809.9], [-3227.6, -5795]], '#7f9358', 0.22, [], 5)
  for (const i of rango(4)) { const l = t.lienzo('tosco', [entre([-3237, -5794], [-3232.4, -5813.5], i / 4), entre([-3237, -5794], [-3232.4, -5813.5], (i + 1) / 4)]), z = t.suelo(-3235.8 + i * 1.15, -5796.4 - i * 4.9); l.bloque(0, l.largo, z - 1.5, z + 0.6, -0.5, 0, '#a39a8b') }
  ;['ESCUELA NACIONAL', 'DE ESTUDIOS SUPERIORES', 'UNIDAD MORELIA'].forEach((r, i) => letrero(tA, r, 5.6 - [1.25, 0, 1.55][i], bA + 10.3 - i * 1.05, 0.62, 0.5, '#e9ebea', [5.8, 8.2, 5.2][i]))
  letrero(tA, 'A', 13.9, bA + 9.6, 1.5, 0.5, '#f4f4f0')
  // Paneles solares sobre A, escaleras y puentes
  for (const [x, y, g, w] of [[-3219, -5797.6, 8, 7], [-3218, -5802.4, 14, 7], [-3207.5, -5794.7, 3, 9], [-3207, -5799.2, -2, 9], [-3194.5, -5796.2, -14, 8], [-3193.5, -5801, -16, 9], [-3184.5, -5800.4, -30, 7], [-3183.6, -5806.6, -30, 7]]) m.add(new THREE.BoxGeometry(w, 0.1, 3.3).rotateX(0.16), '#26344b', x, bA + 11.6, -y, g * RAD)
  t.muro.prisma(4.2, 24, bA - 4, bA + 14, -3196, 5811.6, COLADO).prisma(3.9, 24, bA + 13.9, bA + 14.05, -3196, 5811.6, '#c5c3bc')
  for (const i of rango(4)) for (const j of rango(3)) { const [x, y] = polar([-3196, -5811.6], 4.2, 170 + j * 22 + (i % 2) * 6); m.caja(0.6, 0.14, bA + 1.6 + i * 3.2 + j * 0.5, bA + 2.9 + i * 3.2 + j * 0.5, x, -y, '#3b4850', Math.PI - (170 + j * 22 + (i % 2) * 6) * RAD) }
  caracol(t, -3153.2, -5838.5, -5826.9, 3.4, bB, 15.6); caracol(t, -3078.6, -5800, -5790, 3.5, bC, 15.6); caracol(t, -3043.4, -5836, -5827.5, 3.4, bD, 15.6)
  nave(t, [[-3182.1, -5814.5], [-3175.5, -5818.6], [-3166.8, -5804.4], [-3173.4, -5800.4]], { y0: 48.8, y1: 60.4, color: '#8d8984', clase: 'muro', techo: '#8a9a9b', pretil: 0.3 }, { 0: () => fila(2, 0.8, 7, 2.4, 49.4, 2.6).concat(fila(2, 0.8, 7, 2.4, 53, 2.6), fila(2, 0.8, 7, 2.4, 56.6, 2.6)), 2: () => fila(2, 0.8, 7, 2.4, 49.4, 2.6).concat(fila(2, 0.8, 7, 2.4, 53, 2.6), fila(2, 0.8, 7, 2.4, 56.6, 2.6)) }, VID)
  nave(t, [[-3069.2, -5816.1], [-3063.2, -5819.7], [-3051.2, -5797.9], [-3054.3, -5795.6]], { y0: 47, y1: 59.6, color: COLADO, clase: 'muro', techo: '#7c4a3d', pretil: 0.3 }, { 1: L => [0, 3.6, 7.2].flatMap(y => fila(4, 1, L - 1, 3, 48.3 + y, 1.6)), 3: L => [0, 3.6, 7.2].flatMap(y => fila(4, 1, L - 1, 3, 48.3 + y, 1.6)) }, VID)
  // Centro de información (F)
  aulas(t, [[-3110.9, -5910.4], [-3109.9, -5907.4], [-3108.6, -5898.2], [-3108.8, -5883.5], [-3112, -5868.1], [-3118.7, -5856.5], [-3129.8, -5844.2]], [[-3147.6, -5863.5], [-3139.8, -5873.3], [-3137.2, -5880.3], [-3135.7, -5888.6], [-3136.3, -5903.4]], 50.2, 4)
  for (const [x, y, w, d] of [[-3121, -5872, 8, 5], [-3118, -5893, 5, 9]]) t.muro.caja(w, d, 62, 64.4, x, -y, '#a89a90', 0.2)
  // Apoyo y gobierno (G): barra rosada, ala baja al oriente y volumen inclinado al poniente
  const ROSA = '#bd8f7b', v3 = (n: number, b: number) => (L: number) => [0, 3.9, 7.8].flatMap(y => fila(n, 1, L - 1, 1.7, b + 1.2 + y, 1.5))
  nave(t, [[-3215.3, -5863.4], [-3198, -5865.1], [-3195.1, -5830.9], [-3212, -5829.2]], { y0: 51.4, y1: 63.6, color: ROSA, techo: AZOTEA, pretil: 0.6 }, { 0: v3(4, 51.4), 1: v3(9, 51.4), 2: v3(4, 51.4), 3: v3(9, 51.4) }, VID)
  nave(t, [[-3196.4, -5848.4], [-3168.8, -5851.1], [-3167.3, -5836.2], [-3194.9, -5833.4]], { y0: 50.6, y1: 56, color: ROSA, techo: '#aaa7a0', pretil: 0.6 }, { 0: hilera(8, 2.2, 51.8, 1.8), 1: hilera(4, 2.2, 51.8, 1.8), 2: hilera(8, 2.2, 51.8, 1.8) }, VID)
  t.vidrio.caja(11, 11, 56, 56.7, -3185, 5842, '#8ba0a8', 0.09).caja(5, 6, 56, 57, -3173, 5843.5, '#55636b', 0.09)
  const cu: Punto[] = [[-3226.2, -5845.2], [-3213.4, -5846.5], [-3212, -5832.4], [-3224.8, -5831.1]], fuera = cu.map(([x, y], i): P3 => [i === 0 || i === 3 ? x - 2.2 : x, i === 3 ? y + 1.2 : y, 60.6])
  tronco(m, cu.map((p): P3 => [...p, 46]), fuera, ROSA, '#aaa7a0')
  for (const y of [53.2, 57]) for (const i of rango(4)) { const k = (y - 46) / 14.6, [p, q] = [0, 3].map(j => [cu[j][0] + (fuera[j][0] - cu[j][0]) * k, cu[j][1] + (fuera[j][1] - cu[j][1]) * k] as Punto), c = entre(p, q, (i + 0.5) / 4); m.caja(0.24, 1.5, y - 0.7, y + 0.7, c[0], -c[1], '#46545b', -0.1) }
  // Investigación (I): dos barras con machones de concreto al sur y un puente
  const barra = (c: Punto[], b: number, h: number, n: number) => {
    nave(t, c, { y0: b, y1: b + h, color: PEDRISCO, clase: 'cantera', techo: AZOTEA, pretil: 0.7 }, { 2: L => rango(Math.floor(h / 3.6)).flatMap(k => fila(n * 2, 0.5, L - 0.5, 2.4, b + 1 + k * 3.6, 1.7)) }, VID)
    const l = t.lienzo('muro', [c[0], c[1]]), v = t.lienzo('vidrio', [c[0], c[1]]), L = l.largo, w = L / n
    for (const k of rango(Math.floor(h / 3.6))) v.bloque(0.3, L - 0.3, b + 1 + k * 3.6, b + 2.9 + k * 3.6, 0, 0.1, VID)
    for (const i of rango(n)) l.bloque((i + 0.5) * w - 1.7, (i + 0.5) * w + 1.7, b - 4, b + h + 0.4, 0, 1.9, '#c3c0b8')
    for (const s of [1, 3]) { const e = lados(c)[s], g = t.lienzo('muro', e); g.bloque(-0.2, g.largo + 0.2, b - 4, b + h + 1.5, -0.1, 0.4, COLADO) }
  }
  barra([[-3056.4, -5872.6], [-2993.6, -5877.8], [-2992.4, -5862.8], [-3055.1, -5857.4]], 48.2, 14.8, 7)
  barra([[-3071.6, -5910.2], [-3014.6, -5915.1], [-3013.3, -5898.2], [-3070.1, -5893.1]], 49.3, 12, 6)
  nave(t, [[-3068.9, -5870.4], [-3056.6, -5871.5], [-3055.4, -5857.4], [-3067.7, -5856.4]], { y0: 48.2, y1: 53, color: PEDRISCO, clase: 'cantera', techo: AZOTEA }, { 0: hilera(3, 2.4, 49.6, 1.7), 3: hilera(3, 2.4, 49.6, 1.7) }, VID)
  nave(t, [[-3047.4, -5890.2], [-3019, -5892.7], [-3018.3, -5883.5], [-3046.6, -5881.1]], { y0: 48.8, y1: 58.4, color: PEDRISCO, clase: 'cantera', techo: AZOTEA }, { 0: L => [0, 3.6].flatMap(y => fila(7, 0.6, L - 0.6, 2.6, 50 + y, 1.8)), 1: hilera(2, 2.6, 53.6, 1.8), 3: hilera(2, 2.6, 53.6, 1.8) }, VID)
  nave(t, [[-3041.5, -5897], [-3037.6, -5897], [-3036.7, -5873], [-3040.6, -5873]], { y0: 48.6, y1: 57, color: COLADO, clase: 'muro', techo: AZOTEA })
  // Servicios escolares (H)
  nave(t, [[-3273.1, -5841.3], [-3260.8, -5839], [-3268.6, -5797.4], [-3280.9, -5799.7]], { y0: 53, y1: 61.6, color: PEDRISCO, clase: 'cantera', techo: AZOTEA, pretil: 0.7 }, { 1: L => [0, 4.2].flatMap(y => fila(10, 1, L - 1, 2.8, 54 + y, 1.9)), 3: L => [0, 4.2].flatMap(y => fila(10, 1, L - 1, 2.8, 54 + y, 1.9)) }, VID)
  for (const l of [[[-3273.3, -5841.5], [-3260.6, -5839.1]], [[-3268.4, -5797.2], [-3281.1, -5799.5]]] as Lado[]) { const g = t.lienzo('muro', l); g.bloque(-0.3, g.largo + 0.3, 48, 62.8, -0.4, 0.3, COLADO) }
  for (const [x, y] of [[-3271, -5809], [-3269, -5820]]) m.caja(2.6, 2.2, 61.6, 62.9, x, -y, '#d6d4cd', 0.19)
  nave(t, [[-3271.5, -5848], [-3262.5, -5846.4], [-3261.2, -5839.8], [-3270.2, -5841.4]], { y0: 53.6, y1: 57.6, color: COLADO, clase: 'muro', techo: '#b5b2aa' })
  // Cafetería (J), con techo rojo quebrado, velaria y plaza redonda
  const bJ = 49, nj: Punto[] = [[-3230.5, -5766.5], [-3215.5, -5764], [-3215.3, -5759.6], [-3216.2, -5754.7], [-3221.4, -5746.9], [-3228.8, -5742.3], [-3236.6, -5757.7], [-3232.1, -5761.9]]
  nave(t, nj, { y0: bJ, y1: bJ + 5, color: '#efece4', techo: AZOTEA, pretil: 0.6 }, { 0: hilera(4, 2.8, bJ + 0.5, 3), 2: hilera(1, 3, bJ + 0.8, 2.4), 3: hilera(3, 2.2, bJ + 0.8, 2.4), 4: hilera(2, 3, bJ + 0.8, 2.4) }, VID)
  tronco(m, [[-3231.5, -5762, bJ + 5], [-3216, -5763.6, bJ + 5], [-3216.6, -5755.4, bJ + 5], [-3222, -5748, bJ + 5]], [[-3231.5, -5762, bJ + 5.7], [-3216, -5763.6, bJ + 7.6], [-3216.6, -5755.4, bJ + 7.2], [-3222, -5748, bJ + 5.7]], '#efece4', AZOTEA)
  lona(m, [[-3231, -5766.4, bJ + 5.4], [-3231, -5773.4, bJ + 4.4], [-3218.2, -5782, bJ + 6], [-3214.8, -5764.4, bJ + 5.4]], 1.6)
  for (const [x, y] of [[-3231, -5773.4], [-3218.2, -5782], [-3215.8, -5773]]) m.prisma(0.14, 8, bJ - 1, bJ + 5.2, x, -y, '#dcdad4')
  const PR: Punto = [-3241, -5768]
  for (const l of tramos(PR, 8, 20, 150, 9)) { const w = t.lienzo('liso', l); w.bloque(0, w.largo, bJ - 2, bJ + 3, -0.3, 0, '#c2937c') }
  manto(t, arco(PR, 7.6, 0, 345, 23), '#d8d2c6', 0.14); manto(t, arco(PR, 3, 0, 330, 11), PASTO, 0.2); arbol(t, ...PR, 5, 2.2)
  // Foro abierto (K): velaria sobre concreto y gradas de pasto
  const bK = S(-3146, -5772)
  t.muro.caja(16, 6.5, bK - 3, bK + 0.7, -3146, 5769.8, COLADO).caja(12, 0.4, bK, bK + 4, -3146, 5767, COLADO)
  for (const x of [-3154, -3138]) t.muro.caja(0.7, 4.4, bK - 2, bK + 3.4, x, 5769, COLADO)
  for (const i of rango(5)) { const a = -3155.6 + i * 3.84, y = (k: number) => bK + 5.2 + Math.sin(Math.PI * k / 5) * 1.2; lona(m, [[a, -5776, y(i) + 1.2], [a + 3.84, -5776, y(i + 1) + 1.2], [a + 3.84, -5765.6, y(i + 1) - 1.2], [a, -5765.6, y(i) - 1.2]], 0.55, '#f6f5f1', 4) }
  for (const x of [-3155.6, -3136.4]) viga(m, [x, -5767, bK], [x, -5776, bK + 6.4], 0.25, 0.3, '#3f5872')
  for (const i of rango(5)) for (const l of tramos([-3146, -5768], 14 + i * 4, 150, 210, 5 + i)) { const w = t.lienzo('muro', l), y = S(...entre(...l, 0.5)); w.bloque(0.1, w.largo - 0.1, y - 0.6, y + 0.45, -0.5, 0, '#bdbab2') }
  // Prado, lagos y carpas
  manto(t, [[-3205, -5744], [-3192, -5738], [-3186, -5760], [-3126, -5763], [-3118, -5768], [-3116, -5802], [-3129, -5805], [-3144, -5811], [-3160, -5809], [-3176, -5799], [-3187, -5794], [-3211, -5790.6], [-3212, -5782]], '#7f9358', 0.26, [], 7)
  const by = S(-3211, -5773)
  for (const y of [-5768, -5778]) m.prisma(0.1, 6, by - 1, by + 2.6, -3210.5 - (y + 5768) * -0.1, -y, '#5b646a')
  placa(m, [[-3214, -5779.5, by + 2.9], [-3211, -5780, by + 2.9], [-3208.2, -5767, by + 2.9], [-3211.6, -5766.6, by + 2.9]], 0.18, '#6b747a')
  const lago = (c: Punto[]) => { manto(t, c, '#8b8462', 0.32, [], 7); const g = c.reduce((s, p): Punto => [s[0] + p[0] / c.length, s[1] + p[1] / c.length], [0, 0]); manto(t, c.map(p => entre(p, g, 0.1)), '#33463f', 0.4, [], 7) }
  lago([[-3189.7, -5746.7], [-3185.1, -5740], [-3166.2, -5736.8], [-3135.4, -5732.4], [-3126.4, -5736.4], [-3122.7, -5746.2], [-3123.9, -5755.5], [-3130.4, -5760], [-3154.5, -5761.2], [-3179.2, -5762.5], [-3186.8, -5758.1]])
  lago([[-3173.9, -5860.4], [-3169.5, -5859.9], [-3161.8, -5861.9], [-3154.5, -5867.2], [-3150.7, -5873.5], [-3149.4, -5878.2], [-3153.3, -5881.6], [-3158.4, -5879.9], [-3160.7, -5875.2], [-3163.9, -5869.5], [-3168.8, -5867.2]])
  for (const [x, y, r, g] of [[-3203.8, -5906, 5.6, 45], [-3174, -5889.2, 3.2, 8], [-3163.6, -5926.8, 3.2, 15], [-3097.2, -5909, 3.4, 30], [-3084.7, -5821.3, 3.2, 25]]) {
    const y0 = S(x, y), e = rango(4).map(i => polar([x, y], r, g + 45 + i * 90))
    for (const p of e) m.prisma(0.07, 6, y0 - 1, y0 + 2.6, p[0], -p[1], '#d5d5d1')
    caras(m, '#f4f3ee', null, ...e.map((p, i): P3[] => [[...p, y0 + 2.6], [...e[(i + 1) % 4], y0 + 2.6], [x, y, y0 + 4.4]]))
  }
}

// ── Antiguo Hospital Civil ────────────────────────────────────────

/** Hombre de pie con levita, en bronce, viendo a −z. */
function dePie(m: Modelo, x: number, z: number, y: number, h: number) {
  const B = '#454641', pieza = (r: number, a: number, b: number, c: number, e: Punto) => m.add(new THREE.SphereGeometry(r * h, 8, 6).scale(1, ...e), B, x + a * h, y + b * h, z + c * h)
  const barra = (a: P3, b: P3, g: number) => viga(m, [x + a[0] * h, -z + a[1] * h, y + a[2] * h], [x + b[0] * h, -z + b[1] * h, y + b[2] * h], g * h, g * h, B)
  for (const s of [-1, 1]) { m.prisma(0.05 * h, 7, y, y + 0.42 * h, x + s * 0.06 * h, z - (s > 0 ? 0.03 * h : 0), B, 0.065 * h); m.caja(0.08 * h, 0.16 * h, y, y + 0.05 * h, x + s * 0.06 * h, z - 0.05 * h, B) }
  m.add(new THREE.LatheGeometry([[0.16, 0.28], [0.12, 0.55], [0.15, 0.76], [0.12, 0.83], [0.045, 0.85], [0.04, 0.9]].map(p => new THREE.Vector2(p[0] * h, p[1] * h)), 10).scale(1, 1, 0.72), B, x, y, z)
  pieza(0.066, 0, 0.935, 0, [1.25, 1.1]); barra([-0.15, 0, 0.8], [-0.19, 0.02, 0.6], 0.075); barra([-0.19, 0.02, 0.6], [-0.12, 0.14, 0.52], 0.065); barra([0.15, 0, 0.8], [0.2, 0.03, 0.6], 0.075); barra([0.2, 0.03, 0.6], [0.16, 0.2, 0.68], 0.065)
}
function civil(t: Taller) {
  const MURO = '#ece9e1', VID = '#4f7f80', CANT = '#b3a296', TECHO = '#8b5044'
  t.aparte(965, -350, 142.5, q => {
    const m = q.liso, N: Lado = [[33, 21], [-42, 21]], l = q.lienzo('liso', N), v = q.lienzo('vidrio', N), c = q.lienzo('cantera', N), A = (u: number) => 33 - u
    // Barra del frente: tres niveles de ventanería corrida, portada al centro y pretil con el nombre
    const o = { y0: 0, y1: 11, color: MURO, techo: TECHO, pretil: 0.7 }
    nave(q, rect(-42, 10, 33, 21), o, { 0: L => pisos(18, 2.6, 1.6, 1.2, 4.8, 8.4)(L), 1: hilera(3, 1.8, 8.4, 1.4), 2: L => [...[1.1, 4.7].flatMap(y => [...fila(9, A(-19), L - 0.6, 2.1, y, 1.8), ...fila(4, 0.6, A(21) - 0.6, 2.1, y, 1.8)]), ...fila(24, 0.6, L - 0.6, 2.7, 8.3, 1.5)], 3: hilera(3, 1.8, 8.4, 1.4) }, VID)
    const a0 = A(0) + 0.3, a1 = A(-18), P = (i: number) => a0 + 0.9 + i * (a1 - a0 - 1.8) / 3, w = (a1 - a0 - 1.8) / 3
    pared(l, a0, a1, 0, 7.4, MURO, rango(3).flatMap((i): Vano[] => [[P(i) + w / 2, w - 0.8, 0.1, 3.1], [P(i) + w / 2, w - 0.8, 3.95, 3]]))
    v.bloque(a0, a1, 0, 7.2, 0.05, 0.14, VID)
    for (const i of rango(3)) { for (const k of [1, 2, 3]) l.bloque(P(i) + 0.4 + k * (w - 0.8) / 4 - 0.04, P(i) + 0.4 + k * (w - 0.8) / 4 + 0.04, 0.1, 6.9, 0.12, 0.24, '#e8ecea'); for (const y of [2.3, 5.1, 6.1]) l.bloque(P(i) + 0.4, P(i) + w - 0.4, y, y + 0.08, 0.12, 0.24, '#e8ecea') }
    // El mismo paño, al frente del marco de cantera
    pared(l, a0, a1, 0, 7.4, MURO, rango(3).flatMap((i): Vano[] => [[P(i) + w / 2, w - 0.8, 0.1, 3.1], [P(i) + w / 2, w - 0.8, 3.95, 3]]), -0.35)
    for (const a of [a0, a1]) c.bloque(a - 0.35, a + 0.35, 3.6, 7.9, 0, 1.5, CANT)
    c.bloque(a0 - 0.6, a1 + 0.6, 7.5, 7.95, 0, 1.8, CANT)
    l.bloque(a0 - 0.5, a1 + 0.5, 3.45, 3.68, 0, 2.2, '#dcd8cf')
    l.bloque(a0 - 6, a1 + 2.5, 10.1, 12.7, 0, 0.35, '#f1efe9')
    letrero(l, 'HOSPITAL GENERAL', (a0 + a1) / 2 - 1, 11.55, 0.75, 0.39, '#22242a', 15.5); letrero(l, 'DR. MIGUEL SILVA', (a0 + a1) / 2 - 1, 10.45, 0.75, 0.39, '#22242a', 15.5)
    placa(m, [[-27.5, 25, 10.6], [-19, 25, 10.6], [-19, 21, 9.9], [-27.5, 21, 9.9]], 0.12, '#cdbf9c', '#d8d0bd')
    // Cuerpo de dos niveles a la izquierda, con el guardapolvo azul, amarillo y guinda
    nave(q, rect(0.4, 21, 21, 26.6), { y0: 0, y1: 7, color: MURO, techo: '#e2dfd6', pretil: 0.5 }, { 2: pisos(6, 2.2, 1.7, 2.1, 4.9), 3: pisos(2, 1.8, 1.7, 2.1, 4.9), 1: pisos(2, 1.8, 1.7, 2.1, 4.9) }, VID)
    const bandas = (e: Lado, x0: number, x1: number) => { const g = q.lienzo('liso', e); g.bloque(x0, x1, -1, 1.25, 0, 0.05, '#51606d').bloque(x0, x1, 1.25, 1.7, 0, 0.05, '#dda63a').bloque(x0, x1, 1.7, 1.88, 0, 0.05, '#8e3049') }
    bandas([[21, 26.6], [0.4, 26.6]], 0, 20.6); bandas([[0.4, 26.6], [0.4, 21]], 0, 5.6); bandas(N, a1 + 0.4, 75); bandas(N, 0, A(21))
    // Torre de hospitalización: cinco hileras corridas de ventana
    const S: Lado = [[-37, -31], [34.5, -31]], NN: Lado = [[34.5, -18], [-37, -18]]
    nave(q, rect(-37, -31, 34.5, -18), { y0: 0, y1: 17, color: '#eef0ef', techo: TECHO, pretil: 0.6 }, { 0: L => rango(5).flatMap(k => fila(24, 0.5, L - 0.5, 2.5, 1.2 + k * 3.35, 1.6)), 2: L => rango(2).flatMap(k => fila(24, 0.5, L - 0.5, 2.5, 11.2 + k * 3, 1.5)) }, '#5b7c88')
    for (const k of rango(5)) { q.lienzo('liso', S).bloque(0, 71.5, 0.95 + k * 3.35, 1.15 + k * 3.35, 0, 0.35, '#f6f7f6'); q.lienzo('liso', S).bloque(0, 71.5, 2.9 + k * 3.35, 3.05 + k * 3.35, 0, 0.25, '#e2e5e4') }
    q.lienzo('liso', NN).bloque(28, 42, 17, 19.6, -7, -2, '#dcd9d0')
    // Alas intermedias
    alas(q, { color: MURO, techo: TECHO, vidrio: VID }, [
      { r: [-44, -4, -14.5, 10], h: 8.6, v: { 3: pisos(4, 1.8, 1.4, 1.4, 5) } }, { r: [-37, -16, -14.5, -4], h: 8 }, { r: [-44, -11, -37, -4], h: 6.6 }, { r: [-12, -18, 5, 10], h: 8.4 }, { r: [5, -16, 45, 2], h: 8.8, v: { 1: hilera(5, 1.6, 5.4, 1.4) } },
      { r: [5, 2, 33, 10], h: 6.4 }, { r: [12, 2.4, 27, 9.4], h: 7.6, techo: '#eceae3' }, { r: [35, -21, 45, -16], h: 5, techo: '#dedbd2' },
    ])
    for (const [x, n, w, d] of [[-6, -2, 4, 4.6], [0.5, 12, 6, 3.6], [1, -10.5, 4, 3], [-5, -14, 3, 3]]) m.caja(w, d, 8.4, 10.4, x, -n, '#cfccc4')
    m.prisma(1.7, 18, 11, 12.6, -10.5, -15.4, '#e6e2d6').cupula(1.7, 12.6, 0.7, -10.5, -15.4, '#e6e2d6', 18)
    // Ala poniente en ángulo
    nave(q, [[-59, 4], [-44, 3.2], [-44, 21], [-31.2, 21], [-31.2, 38], [-42, 38], [-52, 27], [-61, 13]], { y0: 0, y1: 6.6, color: MURO, techo: TECHO, pretil: 0.4 }, { 3: hilera(6, 1.8, 1.4, 1.6), 5: hilera(5, 1.8, 1.4, 1.6), 6: hilera(5, 1.8, 1.4, 1.6), 7: hilera(3, 1.8, 1.4, 1.6) }, VID)
    // Teja del pabellón de la calle
    nave(q, [[31, 22], [38, 30.5], [11, 54.5], [3, 47.5]], { y0: 0, y1: 4.4, color: '#e4d9c6', pretil: 0 }, { 0: hilera(4, 1.6, 1.4, 1.5), 1: hilera(9, 1.6, 1.4, 1.5), 3: hilera(9, 1.6, 1.4, 1.5) }, VID)
    aguas4(m, [[31.2, 21.2], [2.2, 47.4], [11, 55.3], [39, 30.6]], 4.4, 1.8, '#a5654a', '#e4d9c6')
    // Explanada, estatua en su pedestal y accesos
    m.caja(20, 27, -0.6, 0.06, -9, -34.6, '#bdb9b0').caja(60, 5.4, -0.6, 0.05, -12, -23.8, '#aeaba3')
    const G: Punto = [-9, 38]
    m.prisma(3.2, 24, -0.5, 0.45, G[0], -G[1], '#a9b07e').prisma(3.4, 24, -0.5, 0.3, G[0], -G[1], '#d9d4c8')
    q.cantera.caja(2.6, 2.6, 0, 1.6, G[0], -G[1], '#d8cdbd').caja(1.9, 1.9, 1.6, 2, G[0], -G[1], '#d8cdbd').caja(1.45, 1.45, 2, 4.9, G[0], -G[1], '#d8cdbd').caja(1.9, 1.9, 4.9, 5.2, G[0], -G[1], '#d8cdbd')
    m.caja(0.7, 0.06, 2.6, 4, G[0], -G[1] - 0.76, '#6b5b4b')
    dePie(m, G[0], -G[1], 5.2, 2.5)
    for (const s of [-1, 1]) m.caja(1, 18, 0, 0.9, -9 + s * 10.5, -36, '#5f7747')
    for (const [x, n, h, r] of [[-28, 31, 9, 4], [-26, 41, 10, 4.6], [12, 34, 8, 3.4], [7, 43, 8, 3.4], [-54, 34, 10, 4.6], [-60, 24, 9, 4.2], [-54, -8, 9, 4], [-54, -20, 9, 4.2], [14, -37, 9, 4], [-10, -40, 7, 3], [48, -26, 9, 4]]) arbol(q, x, n, h, r)
  }, t.suelo(945, -337))
  const b = -5.6
  nave(t, [[993, -312], [1008, -313], [1012, -321], [1003, -330], [1009, -336], [1021.5, -327], [1039.5, -330.5], [1044, -308], [1041.5, -304.5], [1012, -303], [1011, -305.5], [993, -305.4]], { y0: b, y1: b + 7.4, color: MURO, techo: TECHO, pretil: 0.5 }, { 6: hilera(7, 1.8, b + 4.6, 1.5), 8: L => [1.3, 4.7].flatMap(y => fila(9, 1, L - 1, 1.8, b + y, 1.5)), 5: hilera(5, 1.8, b + 4.6, 1.5) }, VID)
}

// ── Tecmilenio ────────────────────────────────────────────────────

function tecmilenio(t: Taller) {
  const b = 197.6, m = t.liso, B = '#eceae2', CREMA = '#ddd5c2', VID = '#3f6e70', P = 4.3
  const SO: Punto[] = [[2899.4, -5070], [2931.1, -5088.3], [2954.2, -5112.3], [2970, -5133.9], [2983.8, -5149.7], [3000.8, -5162.5], [3022.9, -5176]]
  const NE: Punto[] = [[3063, -5127], [3031.1, -5112.3], [3010.1, -5092.5], [2989.6, -5064.2], [2972.1, -5044.7], [2948.3, -5028.3], [2932.4, -5020.4]]
  const SE: Punto[] = [[3022.9, -5176], [3036, -5168], [3049, -5150], [3063, -5127]], NO: Punto[] = [[2932.4, -5020.4], [2899.4, -5070]]
  // Antepechos blancos corridos y ventanería verde en sombra
  const bandas = (y: number): [number, number, string][] => [[y - 6, y + 1.3, CREMA], [y + P - 0.5, y + P + 1.3, B], [y + P * 2 - 0.5, y + P * 2 + 1.3, B]]
  for (const l of [SO, SE, NO]) franjas(t, l, 'liso', bandas(b), [b + 1, b + P * 2, VID, 1.5], 0.35)
  franjas(t, NE, 'liso', [[b, b + P * 2 + 1.6, B]], undefined, 0.35)
  for (const l of [SO, SE, NO]) l.slice(1).forEach((q, i) => { const w = t.lienzo('liso', [l[i], q]), n = Math.round(w.largo / 6); for (const k of [1, 2]) w.bloque(0, w.largo, b + P * k - 0.5, b + P * k - 0.3, -1.6, -0.3, '#c9c4b7'); for (const j of rango(n)) w.bloque((j + 0.5) * w.largo / n - 0.3, (j + 0.5) * w.largo / n + 0.3, b - 2, b + P * 2, -1.3, -0.5, B) })
  // Vidrio verde de piso a techo en el tramo del acceso
  const ac: Lado = [SO[2], SO[3]], av = t.lienzo('vidrio', ac)
  av.bloque(3, 23, b + 0.4, b + P * 2 + 1, 0.05, 0.2, '#4f9a8a')
  for (const i of rango(6)) t.lienzo('liso', ac).bloque(3 + i * 4 - 0.12, 3 + i * 4 + 0.12, b, b + P * 2 + 1.3, 0.1, 0.4, B)
  const todo = [...SO, ...SE.slice(1), ...NE.slice(1)]
  t.losa('liso', todo, b + P * 2 + 0.15, '#6d6a66')
  // Pérgola blanca sobre el perímetro
  const T = b + 13, celosia = (l: Punto[], ancho: number, paso: number, gira = 1) => l.slice(1).forEach((q, i) => {
    const p = l[i], w = t.lienzo('liso', [p, q]), L = w.largo, n = Math.max(1, Math.round(L / paso))
    for (const f of [0, -2.6, -ancho]) w.bloque(0, L, T - 0.55, T, f - 0.45, f, B)
    for (const j of rango(n * 2)) w.bloque((j + 0.5) * L / n / 2 - 0.16, (j + 0.5) * L / n / 2 + 0.16, T - 0.5, T - 0.05, -2.6, 0, B)
    for (const j of rango(n)) if (j % 3 === 0) w.bloque((j + 0.5) * L / n - 0.2, (j + 0.5) * L / n + 0.2, T - 0.5, T - 0.05, -ancho, -2.6, B)
    for (const j of rango(Math.max(1, Math.round(L / 9)))) { const a = (j + 0.5) * L / Math.max(1, Math.round(L / 9)); for (const f of [-0.25, -ancho + 0.2]) w.bloque(a - 0.22, a + 0.22, b + P * 2, T - 0.3, f - 0.22, f + 0.22, gira ? B : CREMA) }
  })
  celosia(SO, 9.5, 2.4); celosia(NE.slice(2), 7, 2.4); celosia(NO, 6, 2.4)
  // Gran cubierta curva acanalada
  const [a, c, d, e] = [[2916, -5059], [2939, -5034], [2992, -5082], [2970, -5107]] as Punto[], nu = 14, nv = 8
  const borde = (p: Punto, q: Punto, u: number, comba: number): Punto => { const r = entre(p, q, u), L = Math.hypot(q[0] - p[0], q[1] - p[1]), s = Math.sin(Math.PI * u) * comba; return [r[0] - (q[1] - p[1]) / L * s, r[1] + (q[0] - p[0]) / L * s] }
  const V = (u: number, v: number): P3 => { const p = borde(a, e, u, 5), q = borde(c, d, u, 5); return [...entre(p, q, v), b + 13.6 + Math.sin(Math.PI * v) * 2.4] }
  caras(m, '#e9e9e6', null, ...rango(nu * nv).map(k => { const i = k % nu, j = Math.floor(k / nu); return [V(i / nu, j / nv), V((i + 1) / nu, j / nv), V((i + 1) / nu, (j + 1) / nv), V(i / nu, (j + 1) / nv)] }))
  for (const i of rango(29)) if (i % 2) for (const j of rango(4)) viga(m, V(i / 28, j / 4), V(i / 28, (j + 1) / 4), 0.5, 0.14, '#d2d3d0')
  for (const u of rango(9)) for (const v of [0, 1]) { const p = V(u / 8, v); m.caja(0.45, 0.45, b + P * 2, p[2], p[0], -p[1], B) }
  for (const v of [0, 1]) for (const i of rango(nu)) viga(m, V(i / nu, v), V((i + 1) / nu, v), 0.5, 0.8, B)
  for (const u of [0, 1]) caras(m, '#d9d8d2', null, ...rango(nv).map(j => { const p = V(u, j / nv), q = V(u, (j + 1) / nv); return [[p[0], p[1], b + P * 2], [q[0], q[1], b + P * 2], q, p] as P3[] }))
  // Lona sobre armadura espacial, tragaluz verde y cubierta acanalada del oriente
  const L4: P3[] = [[2978, -5111, b + 12.4], [2994, -5098, b + 14.6], [3015, -5116, b + 14.6], [2996, -5135, b + 12.4]], X = (u: number, v: number, baja: number): P3 => [0, 1, 2].map(i => (L4[0][i] * (1 - u) + L4[1][i] * u) * (1 - v) + (L4[3][i] * (1 - u) + L4[2][i] * u) * v - (i === 2 ? baja : 0)) as P3
  lona(m, L4, 0.5, '#ddd3b2')
  for (const i of rango(6)) { viga(m, X(i / 5, 0, 0.9), X(i / 5, 1, 0.9), 0.14, 0.14, '#e6e7e4'); viga(m, X(0, i / 5, 0.9), X(1, i / 5, 0.9), 0.14, 0.14, '#e6e7e4') }
  for (const i of rango(5)) for (const j of rango(5)) for (const [k, l] of [[0, 0], [1, 1], [1, 0], [0, 1]]) viga(m, X((i + k) / 5, (j + l) / 5, 0.9), X((i + 0.5) / 5, (j + 0.5) / 5, 0.05), 0.08, 0.08, '#e6e7e4')
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0], [0.5, 1]]) { const p = X(u, v, 0.9); m.prisma(0.22, 10, b + P * 2, p[2], p[0], -p[1], '#e6e7e4') }
  tronco(t.vidrio, ([[2998, -5136], [3006, -5127], [3019, -5137], [3012, -5147]] as Punto[]).map((p): P3 => [...p, b + P * 2]), ([[2998, -5136], [3006, -5127], [3019, -5137], [3012, -5147]] as Punto[]).map((p, i): P3 => [...p, b + (i === 1 || i === 2 ? 12.4 : 11)]), '#7fa7a4')
  const Q: Punto[] = [[3013, -5147], [3039, -5164], [3056, -5140], [3030, -5123]]
  cuerpo(t, Q, { y0: b + 8, y1: b + 11.8, color: B, pretil: 0 }); aguas4(m, Q, b + 11.8, 1.5, '#e4e4e1', B, 12, '#cfd0cd')
  // Terraza baja del sureste
  cuerpo(t, [[3022.9, -5176], [3017.6, -5184.7], [3039.7, -5194.5], [3049.2, -5172.7], [3055.6, -5152], [3049, -5150], [3036, -5168]], { y0: 198.5, y1: 202, color: CREMA, techo: '#e6dfca', pretil: 0.9 })
  for (const [x, n] of [[3047, -5160], [3050, -5156], [3043, -5172]]) { m.prisma(0.06, 6, 202, 204.4, x, -n, '#8a8a86'); m.add(new THREE.ConeGeometry(1.5, 0.6, 8), '#b9bdb6', x, 204.6, -n) }
  // Cipreses al pie del talud
  for (const i of rango(6)) { const l = t.lienzo('liso', [SO[i], SO[i + 1]]); for (let a0 = 2.5; a0 < l.largo; a0 += 5.6) { if (i === 2 && a0 > 8 && a0 < 19) continue; const [x, z] = l.en(a0, 9 + (Math.round(a0) % 3)); cipres(t, x, -z, 7 + (Math.round(a0 * 3) % 3), 0.95) } }
  // Escalinata del acceso
  const es = t.lienzo('liso', ac); for (const i of rango(7)) es.bloque(8, 17, b - 5, b + 0.3 - i * 0.35, 0.2 + i * 1.1, 1.3 + i * 1.1, i % 2 ? '#d9cfb6' : '#cfc4aa')
  // Alberca olímpica
  const y = Math.max(...rango(7).flatMap(i => rango(5).map(j => t.suelo(2862 + j * 10, -5155 - i * 10.5)))) + 0.05
  m.caja(40, 63, y - 4, y, 2882, 5186.5, '#d8d5cc').caja(25.4, 50.6, y, y + 0.1, 2884.5, 5180.5, '#eceae4').caja(25, 50, y + 0.05, y + 0.16, 2884.5, 5180.5, '#3f7fb0')
  for (const i of rango(9)) m.caja(0.22, 50, y + 0.12, y + 0.2, 2874.5 + i * 2.5, 5180.5, i % 2 ? '#c9d8e2' : '#2e5f8c')
  for (const i of rango(8)) m.caja(0.6, 0.7, y, y + 0.75, 2875.8 + i * 2.5, 5154.6, '#f0f0ee')
  for (const [x, n] of [[2865, -5158], [2865, -5214], [2899, -5214], [2899, -5158]]) m.prisma(0.12, 8, y, y + 8, x, -n, '#eceded').caja(1.2, 0.4, y + 7.8, y + 8.1, x, -n, '#55595c')
}

// ── UNLA ──────────────────────────────────────────────────────────

function unla(t: Taller) {
  const C: Punto = [-4566.2, -420.4], b = -22.4, m = t.liso, B = '#eceded', R = 22.4, VID = '#43585f', AZ = '#a34a42'
  // Planta en D: curva al sur y oriente, lado recto al norte y entrada de vidrio al poniente
  const curva = arco(C, R, 228, 80, 24), O: Punto[] = [[-4544, -415.2], [-4587.8, -412.6], [-4588.5, -421.5], [-4577, -421.9]], cierre: Punto[] = [[-4577, -421.9], [-4576.6, -425.7], [-4574.9, -428.9], curva[0]]
  franjas(t, curva, 'liso', [[b - 4, b + 0.4, '#a6614f'], [b + 3.4, b + 5.7, B], [b + 7.3, b + 10.2, B]], [b + 0.3, b + 7.4, VID, 0.3])
  curva.slice(1).forEach((q, i) => t.lienzo('liso', [curva[i], q]).bloque(-0.35, 0.35, b, b + 7.4, -0.3, -0.02, i % 2 ? B : '#a6614f'))
  const recto: Lado = [[-4543.8, -416.2], O[1]]
  pano(t, recto, b - 4, b + 10.2, B, [...fila(12, 1, 43, 1.6, b + 6, 1.1), ...fila(8, 1, 43, 1.8, b + 1.4, 1.5)], { vidrio: VID })
  pano(t, [O[1], O[2]], b - 4, b + 10.2, B, fila(3, 0.6, 8.3, 1.2, b + 6, 1.1), { vidrio: VID }); pano(t, [O[2], O[3]], b - 4, b + 10.2, B, fila(3, 0.8, 10.6, 1.6, b + 6, 1.2), { vidrio: VID })
  cierre.slice(1).forEach((q, i) => { const l: Lado = [cierre[i], q], w = t.lienzo('liso', l); t.lienzo('vidrio', l).bloque(0, w.largo, b - 1, b + 8.4, -0.3, -0.15, '#5f8d89'); w.bloque(0, w.largo, b + 8.4, b + 10.2, -0.3, 0, B) })
  t.losa('liso', [...curva, recto[0], ...O.slice(1), ...cierre.slice(1, -1)], b + 9.5, AZ)
  // Tragaluces y paneles solares
  const luna = (c: Punto, r: number, a0: number, a1: number) => {
    const p = arco(c, r, a0, a1, 10), h = b + 9.6
    caras(t.vidrio, '#6f9c96', null, p.map((q): P3 => [...q, h + 0.8]))
    for (const l of lados(p)) { const w = t.lienzo('liso', l); w.bloque(0, w.largo, h - 0.2, h + 0.9, -0.15, 0.1, B) }
  }
  luna([-4566.4, -423.6], 6.9, 90, 270)
  const panel = (x0: number, x1: number, y: number) => { const g = -0.06, L = x1 - x0; m.add(new THREE.BoxGeometry(L, 0.09, 1.9).rotateX(0.2), '#22304a', (x0 + x1) / 2, b + 10.35, -(y - (x0 + x1 + 9132) / 2 * 0.06), g) }
  for (const [x0, x1, y] of [[-4585, -4547, -415.4], [-4585, -4546.6, -418.4], [-4557, -4546.6, -421.6], [-4557.6, -4547.4, -424.8], [-4558, -4548.4, -428], [-4577, -4551, -433.4], [-4575.5, -4554, -436.6], [-4572.5, -4558.5, -439.6]]) panel(x0, x1, y)
  // Anillo exterior: losa roja, borde blanco y parasoles
  const an = arco(C, 26.4, 232, 100, 24)
  torno(m, C, b, [[R - 0.2, 3.9], [26, 3.9]], AZ, 24, 100, 232)
  an.slice(1).forEach((q, i) => { const w = t.lienzo('liso', [an[i], q]), L = w.largo; w.bloque(-0.05, L + 0.05, b + 3.1, b + 4.5, -0.5, 0, B); for (const j of rango(2)) w.bloque((j + 0.5) * L / 2 - 0.14, (j + 0.5) * L / 2 + 0.14, b - 3, b + 3.1, -0.9, -0.05, B) })
  // Naves en abanico, con techito curvo en la unión
  for (const [n, y0] of [[[[-4541, -424.6], [-4509, -422.5], [-4512, -405], [-4541, -414]], -25], [[[-4549.1, -437.3], [-4521.5, -456.9], [-4510.8, -439.4], [-4543.5, -428]], -23.6], [[[-4560.5, -444.1], [-4545.6, -475.2], [-4528.6, -465.2], [-4550.3, -438.3]], -21.8]] as [Punto[], number][]) {
    const y1 = b + 6.4
    nave(t, n, { y0, y1, color: B, pretil: 0 }, { 0: L => fila(8, 1, L - 1, 2.2, y1 - 2.3, 1.3), 1: L => fila(5, 1, L - 1, 2, y1 - 2.6, 1.6), 2: L => fila(8, 1, L - 1, 2.2, y1 - 2.3, 1.3) }, VID)
    aguas4(m, n, y1, 1.1, '#f3f4f4', B)
    const c = entre(n[0], n[3], 0.5), az = Math.atan2(c[0] - C[0], c[1] - C[1])
    t.aparte(...polar(C, 25.4, az / RAD), az / RAD, q => { boveda(q.liso, 6.4, 1.3, 5, -1.6, 4.6, '#f1f2f2', { grueso: 0.15 }); for (const s of [-1, 1]) q.liso.caja(0.3, 6, -3, 5.1, s * 2.9, 1.5, B) }, b)
  }
  // Bloque de cuatro niveles al poniente, con testero ciego
  const by = -20.2, bl: Punto[] = [[-4640.4, -393.7], [-4595.4, -396.1], [-4594.7, -383], [-4639.7, -380.7]], v = (L: number) => rango(4).flatMap(k => fila(14, 1, L - 1, 1.25, by + 1.2 + k * 3.4, 1.25))
  nave(t, bl, { y0: by, y1: by + 13.4, color: '#f0f1f1', pretil: 0 }, { 0: v, 2: v, 3: L => rango(3).map((k): Vano => [L / 2, 1.2, by + 5 + k * 3.4, 1.2]) }, VID)
  aguas4(m, bl, by + 13.4, 1.7, '#f5f6f6', '#f0f1f1')
  nave(t, [[-4623.5, -403.5], [-4614.8, -403.8], [-4614.5, -395], [-4623, -394.6]], { y0: by, y1: by + 12, color: '#f0f1f1', techo: AZ, pretil: 0.6 }, { 0: () => rango(3).flatMap(k => fila(2, 1, 7.7, 2, by + 1.6 + k * 3.6, 1.6)) }, VID)
  for (const [x, y, h, r] of [[-4605, -404, 12, 4.6], [-4630, -402, 13, 5], [-4642, -408, 12, 5], [-4590, -398, 11, 4.2], [-4523, -427, 8, 3.8], [-4576, -455, 11, 5], [-4590, -452, 12, 5], [-4604, -440, 11, 4.6]]) arbol(t, x, y, h, r)
}

// ── Instituto Tecnológico de Morelia ──────────────────────────────

function itm(t: Taller) {
  const FAJA = '#823f37', CREMA = '#d8cdaf', VID = '#3f4a4d', w = ejes([534.2, 2145], 188.1), y = t.suelo(522, 2147)
  manto(t, ([[-18.6, -17], [-14, -17], [-14, 15], [-19.5, 15]] as Punto[]).map(([u, v]) => w(u, -v)), '#7f9b54', 0.1, [], 8)
  manto(t, ([[-26, 15.5], [-14, 15.5], [-6, 15.5], [-6, 22.5], [-26, 22.5]] as Punto[]).map(([u, v]) => w(u, -v)), '#bbb6ab', 0.12, [], 8)
  t.aparte(534.2, 2145, 188.1, q => {
    const m = q.liso, W: Lado = [[-12.8, 16.2], [-12.8, -16.2]]
    // Dos niveles de ventana entre columnas rojas, bajo una faja volada
    nave(q, rect(-11.4, -14.8, 11.4, 14.8), { y0: 0, y1: 6.2, color: CREMA, pretil: 0 }, { 0: pisos(5, 3.4, 1.9, 0.9, 3.9), 1: pisos(7, 3.3, 1.9, 0.9, 3.9), 2: pisos(5, 3.4, 2.1, 0.6, 3.9), 3: pisos(7, 3.3, 1.9, 0.9, 3.9) }, VID)
    for (const i of rango(6)) for (const s of [-1, 1]) m.caja(0.45, 0.6, -2, 6.3, -12 + i * 4.8, s * 15.5, FAJA)
    for (const i of rango(8)) for (const s of [-1, 1]) m.caja(0.6, 0.45, -2, 6.3, s * 12.1, -15.5 + i * 4.43, FAJA)
    m.caja(28.6, 35.4, 6.1, 6.35, 0, 0, '#e3d9c0').caja(29, 35.8, 6.3, 7.9, 0, 0, FAJA).caja(29.3, 36.1, 7.75, 7.95, 0, 0, '#94524a').caja(28.2, 35, 7.9, 8, 0, 0, '#7d5549')
    const f = q.lienzo('liso', [[-14.5, 17.9], [-14.5, -17.9]])
    letrero(f, 'TECNOLÓGICO NACIONAL DE MÉXICO', 19, 6.75, 0.72, 0.05, '#e6d3a0', 19)
    // Muro exento de cantera con marco crema
    const c = q.lienzo('cantera', W), l = q.lienzo('liso', W)
    c.bloque(4.6, 31.4, -2, 5, 1.6, 2, '#c6a08e')
    l.bloque(4.2, 31.8, 4.9, 5.25, 1.5, 2.15, '#e6d9ae').bloque(4.2, 31.8, -1, 0.35, 1.5, 2.15, '#e6d9ae')
    for (const a of [4.4, 31.6]) l.bloque(a - 0.2, a + 0.2, -1, 5.2, 1.5, 2.15, '#e6d9ae')
    letrero(l, 'INSTITUTO TECNOLÓGICO DE MORELIA', 19.5, 3.35, 0.6, 2.04, '#3f7d69', 17.5)
    // Marquesina de la entrada, al norte del muro, y toldo blanco del sur
    m.caja(15, 6, 3, 3.75, -13.5, -19.2, FAJA).caja(14.6, 5.6, 2.9, 3.02, -13.5, -19.2, '#e3d9c0')
    for (const x of [-20, -14, -8]) for (const z of [-17.2, -21.2]) m.caja(0.35, 0.35, -2, 3, x, z, FAJA)
    m.caja(15, 6.4, -1, 0.16, -13.5, -19.2, '#c3bdb1')
    m.caja(16, 7, 3.1, 3.35, 0.5, 18.8, '#f1f0eb'); for (const x of [-7, 0.5, 8]) for (const z of [16.8, 21.8]) m.prisma(0.12, 8, -2, 3.1, x, z, '#e3e2dd')
    // Arbustos en copa
    for (const v of [9.5, 4, -2, -8, -13]) m.add(new THREE.LatheGeometry([[0.3, 0], [0.55, 0.45], [1.05, 1.5], [1.2, 2.1], [1, 2.6], [0.55, 2.9], [0, 3]].map(p => new THREE.Vector2(...p as Punto)), 9), '#64763f', -17.4 - (v % 2), 0, -v)
  }, y)
}

// ── ISSSTE, delegación estatal ────────────────────────────────────

function issste(t: Taller) {
  const g = -23.75, b = g + 1.4, H = b + 8.4, m = t.liso, MURO = '#eceff0', VID = '#2b3234', TECHO = '#7b6157', N: Lado = [[-1281.6, -32.7], [-1310.7, -38.8]], l = t.lienzo('liso', N), v = t.lienzo('vidrio', N)
  const c: Punto[] = [[-1310.7, -38.8], [-1297.8, -100.1], [-1263.2, -92.9], [-1259.7, -109.5], [-1223.2, -103.9], [-1281.6, -32.7]]
  nave(t, c, { y0: g, y1: H - 0.5, color: MURO, techo: TECHO, pretil: 0.5 }, { 5: () => [[3, 4.4, b + 0.8, 3.1], [8.6, 4.8, b + 0.8, 3.1], [14.4, 4.8, b + 0.8, 3.1], [20, 4.6, b + 0.05, 3.85], [26, 5, b + 0.8, 3.1]], 1: hilera(9, 2.2, H - 2.6, 1.1), 3: hilera(7, 4.2, b + 0.4, 4.6) }, VID)
  // Frente: faja gris, ventanales oscuros, puerta con marco saliente y rodapié guinda
  l.bloque(-0.05, 29.8, b + 5.2, H + 0.05, 0, 0.12, '#74787b').bloque(0, 17.6, b, b + 0.75, 0, 0.05, '#7a1f35').bloque(22.4, 29.7, b, b + 0.75, 0, 0.05, '#7a1f35').bloque(0, 17.6, b + 0.75, b + 0.83, 0, 0.06, '#c9a24a').bloque(22.4, 29.7, b + 0.75, b + 0.83, 0, 0.06, '#c9a24a')
  for (const a of [18.2, 21.8]) l.bloque(a - 0.25, a + 0.25, b, b + 2.9, 0, 0.5, '#f5f6f6')
  l.bloque(17.95, 22.05, b + 2.6, b + 2.95, 0, 0.55, '#f5f6f6'); v.bloque(18.4, 21.6, b, b + 2.6, 0.05, 0.15, '#3c474a')
  letrero(l, 'DELEGACIÓN ESTATAL', 21.5, b + 7.15, 0.62, 0.17, '#f2f3f3', 8.6); letrero(l, 'MICHOACÁN', 21.5, b + 5.85, 0.95, 0.17, '#f2f3f3', 8.6)
  for (const a of [4, 12, 20, 27]) l.bloque(a - 0.15, a + 0.15, H + 0.3, H + 0.65, -0.1, 0.25, '#3a3d3f')
  // Plataforma, escalinata amarilla de nueve peldaños y pretiles inclinados
  l.bloque(9.5, 29.6, g - 2, b, 0, 1.6, '#a9a7a1')
  for (const i of rango(9)) l.bloque(11.5, 28.2, g - 1.5, b - i * 0.155, 1.6 + i * 0.36, 1.6 + (i + 1) * 0.36, '#8f8d88').bloque(11.5, 28.2, b - i * 0.155 - 0.145, b - i * 0.155 + 0.01, 1.6 + (i + 1) * 0.36 - 0.02, 1.6 + (i + 1) * 0.36 + 0.04, '#eeb22a').bloque(11.5, 28.2, b - i * 0.155 - 0.02, b - i * 0.155 + 0.015, 1.6 + (i + 1) * 0.36 - 0.14, 1.6 + (i + 1) * 0.36, '#eeb22a')
  const P = (a: number, f: number, y: number): P3 => { const [x, z] = l.en(a, f); return [x, -z, y] }
  for (const a of [11.1, 28.6]) tronco(m, [P(a - 0.3, 1.5, g - 1), P(a + 0.3, 1.5, g - 1), P(a + 0.3, 5.3, g - 1), P(a - 0.3, 5.3, g - 1)], [P(a - 0.3, 1.5, b + 0.8), P(a + 0.3, 1.5, b + 0.8), P(a + 0.3, 5.3, g + 0.75), P(a - 0.3, 5.3, g + 0.75)], MURO)
  // Azotea con nervios
  for (const k of [0.14, 0.32, 0.5, 0.68, 0.86]) { const p = entre(c[0], c[1], k), q = entre(c[5], c[4], k * 0.92); viga(m, [...p, H - 0.4], [...entre(p, q, 0.985), H - 0.4], 0.6, 0.3, '#97796d') }
  for (const [k, n] of [[0.35, 0.87], [0.68, 0.93]]) { const p = entre(c[5], c[0], k); viga(m, [p[0] + 0.1, p[1] - 0.5, H - 0.38], [p[0] + 12.9 * n, p[1] - 61.3 * n, H - 0.38], 0.6, 0.3, '#97796d') }
  // Patio con cancha verde, astas y toldo beige del poniente
  placa(m, [[-1313.5, -34, g + 3.4], [-1305.5, -32.4, g + 3.4], [-1306.8, -16, g + 3.4], [-1313.8, -16.6, g + 3.4]], 0.2, '#ddd3ba')
  for (const [x, y] of [[-1313, -33.4], [-1306, -32], [-1307.2, -16.6], [-1313.4, -17]]) m.prisma(0.1, 6, g - 1, g + 3.3, x, -y, '#c9c5bb')
  const X = (a: number, f: number): Punto => { const [x, z] = l.en(a, f); return [x, -z] }
  manto(t, [X(10, 4.9), X(29, 4.9), [-1307.5, -17], [-1294, -14.5]], ASFALTO, 0.08, [], 8)
  manto(t, [X(14.5, 8), X(25, 8), X(25, 15), X(14.5, 15)], '#4c7a5c', 0.14, [], 8)
  for (const a of [11.4, 13]) { const [x, n] = X(a, 6.6); m.prisma(0.09, 8, g - 1, g + 10, x, -n, '#e2e4e5', 0.05) }
}

// ── IMSS, Unidad de Medicina Familiar 80 ──────────────────────────

function umf80(t: Taller) {
  const b = -23.2, m = t.liso, MURO = '#e9ebec', VID = '#4a5a62', TECHO = '#805a50', OSC = '#4a2f2a', H = b + 8
  const c: Punto[] = [[-1177, 101], [-1155, 103.7], [-1156.7, 118], [-1123.6, 121.9], [-1124.1, 126.1], [-1115.4, 127.1], [-1113.8, 113.6], [-1098.2, 115.5], [-1106.4, 184], [-1122.7, 182], [-1119.4, 154.1], [-1127.5, 153.1], [-1128.8, 164], [-1141, 162.5], [-1141.8, 168.9], [-1161, 166.6], [-1160.3, 160.7], [-1180.2, 158.3], [-1179.5, 152.7], [-1196.8, 150.6], [-1192.3, 113.3], [-1178.7, 114.9]]
  const v = (L: number) => pisos(Math.max(1, Math.round(L / 3.3)), 2.1, 1.5, b + 1, b + 4.7)(L)
  nave(t, c, { y0: b, y1: H, color: MURO, techo: TECHO, pretil: 0.6 }, { 0: () => [[11, 21, b, 4.3]], 1: v, 2: v, 5: v, 6: v, 7: v, 8: v, 9: v, 10: v, 12: v, 13: v, 14: v, 15: v, 16: v, 17: v, 18: v, 19: v, 20: v, 21: v }, VID)
  // Pórtico: losa blanca volada, dintel terracota y tres tramos de vidrio entre columnas oscuras
  const S: Lado = [c[0], c[1]], l = t.lienzo('liso', S), L = l.largo
  l.bloque(-0.4, L + 0.4, b + 6.3, b + 7.1, 0, 5.5, '#f2f2ef').bloque(0, L, b + 4.35, b + 6.3, 0, 0.7, '#b0583c')
  letrero(l, 'UNIDAD DE MEDICINA FAMILIAR NO. 80', L / 2, b + 4.95, 0.8, 0.74, '#f4f2ee', 19)
  for (const i of rango(4)) l.bloque(0.35 + i * (L - 0.7) / 3 - 0.3, 0.35 + i * (L - 0.7) / 3 + 0.3, b - 3, b + 4.35, 0, 0.6, OSC)
  for (const i of rango(3)) for (const k of [0.25, 0.5, 0.75]) l.bloque(0.35 + (i + k) * (L - 0.7) / 3 - 0.04, 0.35 + (i + k) * (L - 0.7) / 3 + 0.04, b, b + 4.3, -0.15, 0.05, '#3a3230')
  l.bloque(0, L, b + 2.9, b + 3.05, -0.15, 0.08, '#3a3230')
  for (const a of [1, L - 1]) l.bloque(a - 0.25, a + 0.25, b - 3, b + 6.3, 4.6, 5.1, OSC)
  // Nervios de la azotea, tragaluz, bóveda blanca y casetas
  for (const [p, q] of [[[-1193, 119], [-1125, 127]], [[-1194.5, 131.5], [-1118, 140.6]], [[-1196, 144], [-1161, 148.2]], [[-1186, 114.5], [-1190.6, 151]], [[-1172, 103], [-1178.6, 158]], [[-1160, 104], [-1165.7, 159.5]], [[-1147, 119.5], [-1152, 167]], [[-1134, 121], [-1139, 162]], [[-1106, 115], [-1114.5, 182]], [[-1115, 130], [-1100.6, 131.7]], [[-1117, 147], [-1102.6, 148.7]], [[-1119, 164], [-1104.6, 165.7]]] as Lado[]) viga(m, [...p, H + 0.08], [...q, H + 0.08], 0.5, 0.28, '#b98a7b')
  t.vidrio.caja(8.5, 14, H, H + 0.5, -1180.6, -139, '#75827f', -0.12)
  t.aparte(-1147.5, 144, 173, q => boveda(q.liso, 9.5, 2.2, 0, -8, 8, '#eceeed', { grueso: 0.3, tapas: '#dfe2e1' }), H)
  for (const [x, y, w, d, h] of [[-1131, 146, 11, 11, 3], [-1109, 164, 7, 6.5, 2.8], [-1112, 151, 4, 4, 2.6]]) m.caja(w, d, H, H + h, x, -y, '#dcdcd8', -0.12).caja(w + 0.2, d + 0.2, H + h, H + h + 0.12, x, -y, TECHO, -0.12)
  manto(t, [[-1180, 84], [-1150, 87.5], [-1155, 103.6], [-1177, 100.9]], '#b7ada5', 0.24, [], 6)
  for (const [x, y, h, r, k] of [[-1184, 104, 8, 3.6], [-1148, 109, 6, 2.6], [-1137, 106, 10, 5.4], [-1122, 98, 9, 5], [-1109, 104, 9, 4.6], [-1144, 86, 8, 4]] as [number, number, number, number, string?][]) arbol(t, x, y, h, r, k)
}

// ── Facultad de Odontología ───────────────────────────────────────

function odontologia(t: Taller) {
  const AZUL = '#435a74', MURO = '#f1f2f7', VID = '#bccac3', TECHO = '#90523f'
  t.aparte(1500, -630, 191.5, q => {
    const m = q.liso, S: Lado = [[-20, -17.5], [-4, -17.5]], l = q.lienzo('liso', S), v = q.lienzo('vidrio', S), c = q.lienzo('cantera', S)
    nave(q, rect(-20, -17.4, -4, 0.4), { y0: 0, y1: 7.6, color: MURO, techo: TECHO, pretil: 0.5, corona: AZUL }, { 0: () => [[8, 15.2, 0.1, 6.1]], 3: pisos(6, 1.8, 1.7, 0.9, 4.2) }, '#59655f')
    // Marcos azules, marquesina corrida y dos ventanales de retícula
    for (const [a, w] of [[0.2, 0.5], [8, 0.5], [15.8, 0.5]]) l.bloque(a - w / 2, a + w / 2, -2, 7.2, 0, 0.35, AZUL)
    l.bloque(-1.6, 17, 2.95, 3.55, 0, 2.2, AZUL).bloque(-1.5, 16.9, 2.86, 2.96, 0, 2.1, '#e9e9e6').bloque(-0.1, 16.1, 6.2, 7.1, 0, 0.45, AZUL)
    v.bloque(0.45, 7.75, 3.6, 6.2, 0.05, 0.12, VID).bloque(8.25, 15.55, 3.6, 6.2, 0.05, 0.12, '#d3dfd9').bloque(0.45, 7.75, 1.2, 2.9, 0.05, 0.12, '#7d8a82').bloque(8.25, 10.6, 0.2, 2.9, 0.05, 0.12, '#46514e').bloque(13.6, 15.55, 0.2, 2.9, 0.05, 0.12, '#46514e')
    const barra = (a0: number, a1: number, y0: number, y1: number) => l.bloque(a0, a1, y0, y1, 0.1, 0.2, '#f7f7f5')
    for (const [a0, a1, n] of [[0.45, 7.75, 4], [8.25, 15.55, 4]]) { for (const i of rango(n + 1)) barra(a0 + (a1 - a0) * i / n - 0.04, a0 + (a1 - a0) * i / n + 0.04, 3.6, 6.2); for (const y of [3.6, 4.45, 5.3, 6.12]) barra(a0, a1, y, y + 0.08) }
    for (const i of rango(5)) barra(0.45 + i * 1.825 - 0.04, 0.45 + i * 1.825 + 0.04, 1.2, 2.9); for (const y of [1.2, 2, 2.82]) barra(0.45, 7.75, y, y + 0.08)
    l.bloque(0.45, 7.75, 0.6, 1.2, 0, 0.12, MURO).bloque(0.45, 7.75, -1, 0.6, 0, 0.14, AZUL).bloque(10.7, 13.5, 0.05, 2.9, 0, 0.1, '#23211f')
    for (const a of [8.3, 9, 9.7, 10.4, 13.7, 14.4, 15.1]) barra(a - 0.04, a + 0.04, 0.1, 2.9)
    for (const y of [0.9, 1.9]) barra(8.25, 10.6, y, y + 0.08)
    // Remate de cantera con el nombre, escalonado al centro
    l.bloque(-0.1, 10.9, 7.1, 10.6, -1, 0, AZUL).bloque(2.8, 8.4, 10.6, 10.95, -1, 0, AZUL)
    c.bloque(0.35, 10.3, 7.12, 9.75, 0, 0.12, '#b5968a')
    l.bloque(-0.1, 10.9, 9.75, 10.55, 0, 0.16, AZUL); for (const a of [0.1, 10.6]) l.bloque(a - 0.25, a + 0.25, 7.1, 9.8, 0, 0.16, AZUL)
    letrero(l, 'FACULTAD DE', 3.9, 9.88, 0.5, 0.2, '#f7f7f5', 4.8, 1.3); letrero(l, 'ODONTOLOGIA', 5.35, 8.15, 1.05, 0.2, '#f7f7f5', 9.2, 1.5); letrero(l, 'PROGRAMA ACREDITADO', 4.8, 6.42, 0.45, 0.49, '#f7f7f5', 7, 1.3)
    l.bloque(10.9, 16.1, 7.1, 8.3, -3, -2.6, MURO).bloque(10.9, 16.1, 8.3, 8.75, -3.1, -2.5, AZUL)
    // Cuerpo blanco de la derecha, barra del fondo y pasillo cubierto
    nave(q, rect(-4, -16, 0.2, 1), { y0: 0, y1: 6, color: MURO, techo: '#8a5a4c', pretil: 0.4, corona: AZUL }, { 0: () => [[1.3, 0.6, 4, 1.4], [3, 0.6, 4, 1.4]], 1: pisos(7, 0.7, 1.6, 0.9, 3.9) }, '#2b3338')
    q.lienzo('liso', [[-4, -16], [0.2, -16]]).bloque(0, 4.2, 2.95, 3.5, 0, 0.2, AZUL)
    cuerpo(q, rect(-17, 0.4, -5, 8.6), { y0: 0, y1: 6.4, color: MURO, techo: '#eceae4', pretil: 0.3 })
    nave(q, rect(-20, 8.6, 29, 17), { y0: 0, y1: 6.4, color: MURO, techo: TECHO, pretil: 0.35, corona: AZUL }, { 0: L => pisos(18, 1.9, 1.6, 0.9, 4)(L), 2: pisos(18, 1.9, 1.6, 0.9, 4), 1: pisos(3, 1.7, 1.6, 0.9, 4), 3: pisos(3, 1.7, 1.6, 0.9, 4) }, '#46545c')
    m.caja(3, 24.6, 2.9, 3.15, 2.6, 4.8, '#dcd9d0'); for (const i of rango(7)) m.caja(0.2, 0.2, -1, 2.9, 3.8, -6.5 + i * 3.9, AZUL)
    // Reja blanca y bancas
    for (let x = -32; x < -20.4; x += 0.32) m.caja(0.07, 0.07, -0.6, 1.9, x, 17.6, '#f0f0ee')
    for (const y of [0.3, 1.6]) m.caja(11.8, 0.06, y, y + 0.08, -26.2, 17.6, '#f0f0ee')
    for (const x of [-18.6, -16]) m.caja(2.3, 0.5, 0.42, 0.5, x, 18.3, '#f3f3f1').caja(2.3, 0.06, 0.55, 0.9, x, 18.05, '#f3f3f1').caja(0.08, 0.4, -0.3, 0.45, x - 0.9, 18.25, '#f3f3f1').caja(0.08, 0.4, -0.3, 0.45, x + 0.9, 18.25, '#f3f3f1')
    for (const [x, n, h, r] of [[9, -8, 6, 2.6], [22, -1, 7, 3], [15, 4, 8, 3.8], [25, -8, 5, 2]]) arbol(q, x, n, h, r)
  }, t.suelo(1490, -648) + 0.3)  // al nivel de la banqueta
}

// ── Kimberly-Clark, la Papelera ───────────────────────────────────

const PAPELERA: Punto = [-7900, -6000]
function papelera(t: Taller) {
  const w = ejes(PAPELERA, 213.5), s = (u: number, v: number) => t.suelo(...w(u, -v)), CLARO = '#dcd8ce', LAMINA = '#e6e7e5', GRIS = '#b4b8b9', AZUL = '#6f8fae', NARANJA = '#c88f70', TUBO = '#8d9296'
  t.aparte(...PAPELERA, 213.5, q => {
    const m = q.liso
    // Nave industrial: muro con zócalo, cubiertas a dos aguas en crujías y ventilas
    const galera = (u0: number, v0: number, u1: number, v1: number, y: number, h: number, n: number, eje: 'x' | 'z', techo: string, muro = CLARO, v: Record<number, (L: number) => Vano[]> = {}) => {
      nave(q, rect(u0, v0, u1, v1), { y0: y - 5, y1: y + h, color: muro, clase: 'muro', pretil: 0 }, v, '#5d676c')
      const [a, b] = eje === 'x' ? [v0, v1] : [u0, u1], d = (b - a) / n
      for (const i of rango(n)) aguas(m, eje === 'x' ? [u0, u1, -a - (i + 1) * d, -a - i * d] : [a + i * d, a + (i + 1) * d, -v1, -v0], y + h, d * 0.07, techo, eje, { hastial: muro, vuelo: 0.05, costillas: Math.round((eje === 'x' ? u1 - u0 : v1 - v0) / 12), costilla: '#cfd1cf' })
    }
    const puertas = (y: number, n: number) => (L: number): Vano[] => [...fila(n, 3, L - 3, 4.2, y + 0.2, 4.6), ...fila(n * 2, 3, L - 3, 5, y + 10.4, 1.2)]
    // Bodegas del sur
    const y1 = s(60, -165)
    galera(-13, -229, 132, -106, y1, 15, 4, 'z', LAMINA, CLARO, { 0: puertas(y1, 12), 1: puertas(y1, 10), 2: L => fila(10, 3, L - 30, 5, y1 + 11, 1.2) }); galera(106, -106, 133.6, -57, y1, 13.6, 1, 'z', LAMINA, CLARO, { 1: puertas(y1, 4) })
    const y2 = s(-60, -190)
    galera(-111, -234, -13, -177, y2, 15, 2, 'z', LAMINA, CLARO, { 0: puertas(y2, 8), 3: puertas(y2, 5) }); galera(-62, -177, -13, -101, y2, 15, 1, 'z', LAMINA, CLARO, { 2: hilera(4, 4.2, y2 + 0.4, 4.6) }); galera(-111, -150, -62, -101, y2, 14, 1, 'z', LAMINA, CLARO, { 2: hilera(4, 4.2, y2 + 0.4, 4.6), 3: hilera(4, 4.2, y2 + 0.4, 4.6) })
    // Máquinas de papel: crujías claras, grises y azules
    const y3 = s(50, -10), y4 = s(-60, 60)
    galera(-13, -66, 106, 11, y3, 15, 2, 'x', LAMINA, CLARO, { 0: L => fila(22, 3, L - 3, 3.2, y3 + 9, 2.2) }); galera(-13, 11, 114, 48.6, y3, 16.5, 1, 'x', '#aebbc6', '#c9cccb', { 1: puertas(y3, 3), 2: L => fila(16, 3, L - 3, 5, y3 + 12.6, 1.4) }); galera(106, -57, 134, 5, y3, 13.6, 2, 'x', LAMINA, CLARO, { 1: puertas(y3, 5) })
    galera(-86.5, -57, -13, 7, y3, 13.5, 2, 'x', '#bfc2c1', '#cfcdc5', { 3: hilera(5, 4.4, y3 + 0.4, 4.8), 0: L => fila(9, 3, L - 3, 4, y3 + 9.6, 1.4) }); galera(-48, 7, -13, 46, y3, 14.4, 1, 'z', LAMINA)
    galera(-128, 44, -60, 100, y4, 13.4, 2, 'x', AZUL, '#8fa3b3', { 3: puertas(y4, 4), 0: puertas(y4, 4) }); galera(-128, 100, -60, 155, y4, 13.4, 2, 'x', AZUL, '#8fa3b3', { 3: puertas(y4, 4) }); galera(-60, 46, 16, 74, y4, 14.6, 1, 'x', '#a8b6bf', '#b9c0c3'); galera(-60, 74, -14, 110, y4, 15.2, 1, 'x', LAMINA)
    galera(-60, 110, 102, 138, y4, 16.5, 1, 'x', '#c3c5c2', CLARO, { 1: puertas(y4, 2), 0: L => fila(22, 40, L - 3, 4, y4 + 12, 1.4), 2: L => fila(22, 3, L - 3, 4, y4 + 12, 1.4) }); galera(-60, 138, 24, 157, y4, 14.5, 1, 'x', LAMINA, CLARO, { 2: L => fila(12, 3, L - 3, 4, y4 + 10, 1.4) })
    for (const [u, v, h] of [[-75, -20, 5], [20, -30, 4], [45, -45, 4], [70, -20, 4], [-90, 70, 4], [10, 125, 5], [60, 125, 5], [-30, 92, 5]]) m.prisma(1.1, 10, (v > 40 ? y4 : y3) + 14, (v > 40 ? y4 : y3) + 17 + h, u, -v, GRIS).prisma(1.5, 10, (v > 40 ? y4 : y3) + 16.6 + h, (v > 40 ? y4 : y3) + 17.4 + h, u, -v, TUBO)
    // Edificio naranja del reactor: cinco niveles de vanos oscuros y torre escalonada al nororiente
    const y5 = s(62, 257), R = rect(53, 200, 72, 306), red = (n: number) => (L: number) => rango(5).flatMap(k => fila(n, 1, L - 1, 3.6, y5 + 1.2 + k * 3.9, 2.3))
    nave(q, R, { y0: y5, y1: y5 + 19.8, color: NARANJA, techo: '#93493b', pretil: 0.8 }, { 0: red(4), 1: red(21), 3: red(21) }, '#3a3532')
    for (const k of rango(6)) q.lienzo('liso', lados(R)[1]).bloque(-0.1, 106, y5 + 0.4 + k * 3.9, y5 + 0.75 + k * 3.9, 0, 0.35, '#d9ab8c')
    nave(q, rect(50, 306, 72, 322), { y0: y5, y1: y5 + 27, color: NARANJA, techo: '#93493b' }, { 0: L => rango(1).flatMap(() => fila(4, 1, L - 1, 2.6, y5 + 22, 2.4)), 1: L => rango(6).flatMap(k => fila(3, 1, L - 1, 3, y5 + 1.2 + k * 4.2, 2.4)), 2: L => rango(6).flatMap(k => fila(4, 1, L - 1, 3, y5 + 1.2 + k * 4.2, 2.4)), 3: L => rango(6).flatMap(k => fila(3, 1, L - 1, 3, y5 + 1.2 + k * 4.2, 2.4)) }, '#3a3532')
    nave(q, rect(54, 308.5, 66, 319.5), { y0: y5 + 26, y1: y5 + 35.4, color: '#c0866a', techo: '#93493b' }, { 0: L => [y5 + 29, y5 + 32].flatMap(y => fila(3, 0.8, L - 0.8, 2.2, y, 1.8)), 1: L => [y5 + 29, y5 + 32].flatMap(y => fila(3, 0.8, L - 0.8, 2.2, y, 1.8)), 2: L => [y5 + 29, y5 + 32].flatMap(y => fila(3, 0.8, L - 0.8, 2.2, y, 1.8)), 3: L => [y5 + 29, y5 + 32].flatMap(y => fila(3, 0.8, L - 0.8, 2.2, y, 1.8)) }, '#3a3532')
    m.prisma(0.9, 10, y5 + 35, y5 + 43, 60, -314, '#d6d2ca')
    // Estructura de proceso y silos junto al reactor
    const jaula = (u0: number, v0: number, u1: number, v1: number, y: number, h: number, piso: number, color: string) => {
      const nu = Math.max(1, Math.round((u1 - u0) / 7)), nv = Math.max(1, Math.round((v1 - v0) / 7))
      for (const i of rango(nu + 1)) for (const j of rango(nv + 1)) if (i === 0 || j === 0 || i === nu || j === nv) m.caja(0.45, 0.45, y - 3, y + h, u0 + (u1 - u0) * i / nu, -v0 - (v1 - v0) * j / nv, color)
      for (let k = piso; k <= h; k += piso) m.caja(u1 - u0 + 0.6, v1 - v0 + 0.6, y + k - 0.3, y + k, (u0 + u1) / 2, -(v0 + v1) / 2, '#9a9c9b')
    }
    jaula(38, 202, 52, 238, y5, 12, 4, '#7b8085'); jaula(38, 276, 50, 318, y5, 16, 5.3, '#7b8085')
    for (const [u, v, r, h] of [[44, 210, 3, 15], [45, 222, 3.4, 17], [44, 232, 2.6, 14], [44, 286, 3.2, 20], [44, 298, 2.6, 23], [44, 310, 3, 18]]) m.prisma(r, 14, y5, y5 + h, u, -v, '#c9c6be').add(new THREE.ConeGeometry(r, 1.4, 14), '#b4b1a9', u, y5 + h + 0.7, -v)
    for (const [u, v, r, h, k] of [[58, 190, 5.6, 22, '#ece9e1'], [45, 188, 4.8, 19, '#c9b7a4'], [50, 176, 4, 16, '#e3e0d8']] as [number, number, number, number, string][]) m.prisma(r, 22, y5 - 3, y5 + h, u, -v, k).add(new THREE.ConeGeometry(r + 0.1, 1.7, 22), '#d6d3ca', u, y5 + h + 0.85, -v)
    // Calderas azules con chimeneas y ductos
    const y6 = s(-18, 326)
    nave(q, rect(-37, 306, 0, 346), { y0: y6, y1: y6 + 22, color: '#5c6f8c', clase: 'muro', techo: '#a19b90' }, { 0: L => [4, 10, 16].flatMap(y => fila(6, 1, L - 1, 4, y6 + y, 2.4)), 1: L => [4, 10, 16].flatMap(y => fila(6, 1, L - 1, 4, y6 + y, 2.4)) }, '#33393f')
    nave(q, rect(-35, 309, -12, 343), { y0: y6 + 21, y1: y6 + 35.5, color: '#66789a', clase: 'muro', techo: '#aaa498' }, { 0: L => fila(4, 1, L - 1, 4, y6 + 28, 3), 1: L => fila(6, 1, L - 1, 4, y6 + 28, 3) }, '#33393f')
    jaula(0, 306, 16, 340, y6, 20, 5, '#6d7378')
    const chim = (x: number, n: number, h: number, r: number) => { const [cx, cn] = [x + 7900, n + 6000], u = cx * Math.cos(-33.5 * RAD) + cn * Math.sin(-33.5 * RAD), v = -cx * Math.sin(-33.5 * RAD) + cn * Math.cos(-33.5 * RAD), y = t.suelo(x, n); m.prisma(r, 14, y - 2, y + h, u, -v, '#b9b7b1', r * 0.72); for (const k of [0.8, 0.9]) m.prisma(r * 0.82, 14, y + h * k, y + h * k + 1.6, u, -v, '#a9503f', r * 0.8); return [u, v, y + h] as P3 }
    const altas = [chim(-7719, -5711, 52, 2.2), chim(-7740, -5691, 48, 2), chim(-7762, -5680, 40, 1.6)]
    // Bandas transportadoras y ductos
    viga(m, [95, 330, y5 + 3], [62, 318, y5 + 25], 2.6, 2.4, '#8b8f90'); viga(m, [52, 296, y5 + 14], [10, 318, y6 + 17], 2, 2, '#8b8f90')
    for (const k of [0, 1.6]) viga(m, [-128, 164 + k, y4 + 7], [40, 192 + k, y5 + 7], 0.7, 0.7, '#a7aaab')
    for (const i of rango(9)) m.caja(0.4, 2.6, y4 - 3, y4 + 6.6, -124 + i * 19.5, -165.4 - i * 3.25, '#83888b')
    // Vapor: bocanadas que se abren y se van con el viento
    const pluma = ([u, v, y]: P3, r: number, n: number) => { for (const i of rango(n)) { const k = i / n, R = r * (1 + k * 7); m.add(copa(R, R * 0.95, i * 1.7 + u), ['#e6e3de', '#dedbd6', '#ebe8e4'][i % 3], u - k * k * r * 26 + Math.sin(i * 2.1) * R * 0.3, y + r * 0.8 + k ** 1.5 * r * 50, -v + Math.cos(i * 1.7) * R * 0.3) } }
    pluma(altas[0], 2.6, 14); pluma(altas[1], 2, 11); pluma([45, 188, y5 + 20], 2.1, 12); pluma([-75, -20, y3 + 19], 0.9, 6); pluma([20, -30, y3 + 18.5], 0.9, 6)
  }, 0)
}

// ── Coca-Cola FEMSA ───────────────────────────────────────────────

function coca(t: Taller) {
  const T = -5.6, m = t.liso, TABIQUE = '#b27767', CASTILLO = '#96978f', LAMINA = '#dfe0dd', TEJA_L = '#96503f', PALIDO = '#c7aaa0'
  const c = PLANTA, cc = lados(c)
  t.losa('liso', c, T, LAMINA)
  // Tabique entre castillos y cadenas de concreto, con ventana alta y portones crema
  cc.forEach((l, i) => {
    const k = t.lienzo('cantera', l), g = t.lienzo('muro', l), L = k.largo, n = Math.max(1, Math.round(L / 6)), d = L / n, y0 = Math.min(t.suelo(...l[0]), t.suelo(...l[1])) - 3, calle = l[1][0] > l[0][0] && L > 60 && Math.min(l[0][1], l[1][1]) < -1780
    const lisos = t.lienzo('liso', l)
    k.bloque(0, L, y0, T + 0.9, -0.4, 0, TABIQUE)
    g.bloque(0, L, T + 0.6, T + 0.95, -0.42, 0.14, CASTILLO).bloque(0, L, T - 2.2, T - 1.8, 0, 0.12, CASTILLO)
    for (const j of rango(n + 1)) g.bloque(Math.max(0, j * d - 0.22), Math.min(L, j * d + 0.22), y0, T + 0.9, 0, 0.15, CASTILLO)
    for (const j of rango(n)) {
      const a = (j + 0.5) * d, y = t.suelo(...entre(...l, (j + 0.5) / n))
      if (d < 3.5) continue
      if (!calle && n > 3 && (j + i) % 4 === 1) { lisos.bloque(a - 2.4, a + 2.4, y, Math.min(T - 2.4, y + 6), 0, 0.1, '#ddd8c8'); g.bloque(a - 2.5, a + 2.5, Math.min(T - 2.4, y + 6), Math.min(T - 2.2, y + 6.25), 0, 0.14, CASTILLO) }
      else if (!calle || j % 2) t.lienzo('vidrio', l).bloque(a - 2.1, a + 2.1, y + 2.4, y + 3.5, 0, 0.06, '#39434a')
    }
  })
  // Cubierta de lámina: paños rojos, deslavados y blancos, con sus canalones
  const pano4 = (p: Punto[], color: string, n: number, raya: string, h = 0.5) => {
    tronco(m, p.map((x): P3 => [...x, T - 0.05]), p.map((x): P3 => [...x, T + h]), color)
    for (const i of rango(n)) viga(m, [...entre(p[0], p[1], (i + 0.5) / n), T + h + 0.05], [...entre(p[3], p[2], (i + 0.5) / n), T + h + 0.05], 0.7, 0.2, raya)
  }
  pano4([[-2531, -1707], [-2502, -1714], [-2512, -1731], [-2534, -1723]], TEJA_L, 5, LAMINA)
  pano4([[-2541, -1740], [-2506, -1756], [-2524, -1787], [-2556, -1774]], TEJA_L, 7, '#ad6a58')
  pano4([[-2588, -1740], [-2563, -1752], [-2572, -1769], [-2594, -1758]], TEJA_L, 7, LAMINA)
  pano4([[-2566, -1791], [-2528, -1807], [-2533, -1817], [-2568, -1797]], TEJA_L, 8, '#ad6a58')
  pano4([[-2488, -1807], [-2460, -1822], [-2470, -1843], [-2496, -1829]], TEJA_L, 6, LAMINA)
  pano4([[-2476, -1772], [-2450, -1783], [-2456, -1812], [-2483, -1801]], TEJA_L, 7, LAMINA)
  pano4([[-2484, -1745], [-2473, -1749], [-2478, -1766], [-2488, -1762]], TEJA_L, 3, LAMINA)
  pano4([[-2424, -1772], [-2409, -1778], [-2416, -1796], [-2429, -1790]], TEJA_L, 4, LAMINA)
  pano4([[-2668, -1716], [-2566, -1773], [-2573, -1789], [-2676, -1731]], PALIDO, 26, LAMINA)
  pano4([[-2538, -1726], [-2490, -1744], [-2496, -1759], [-2544, -1739]], PALIDO, 10, LAMINA)
  pano4([[-2470, -1752], [-2428, -1768], [-2433, -1787], [-2476, -1769]], PALIDO, 9, LAMINA)
  pano4([[-2446, -1790], [-2418, -1799], [-2429, -1822], [-2451, -1816]], PALIDO, 6, LAMINA)
  // Nave blanca alta del norte y ventilas
  const alta: Punto[] = [[-2627, -1702], [-2598, -1716], [-2579.5, -1676], [-2606, -1664.5]]
  cuerpo(t, alta, { y0: T, y1: T + 2.4, color: LAMINA, clase: 'muro', pretil: 0 }); aguas4(m, [alta[1], alta[2], alta[3], alta[0]], T + 2.4, 1.2, '#eceeed', LAMINA, 9, '#d5d8d7')
  for (const [x, y] of [[-2500, -1722], [-2488, -1728], [-2476, -1734], [-2470, -1726], [-2530, -1812], [-2515, -1806], [-2508, -1818], [-2495, -1812], [-2620, -1745], [-2636, -1735], [-2604, -1730]]) m.prisma(0.7, 8, T, T + 1.7, x, -y, '#c5c8c8').add(new THREE.ConeGeometry(1.1, 0.7, 8), '#b5b9ba', x, T + 2, -y)
  for (const [x, y, w, d] of [[-2462, -1741, 9, 5], [-2470, -1787, 7, 7], [-2446, -1748, 6, 4]]) m.caja(w, d, T, T + 2.2, x, -y, '#b9bdbd', 0.4)
  // Patio de maniobras: torre de enfriamiento sobre estructura amarilla, tráileres rojos y pasos pintados
  const px = -2570, pn = -1697, py = t.suelo(px, pn)
  t.aparte(px, pn, 340, q => {
    const l = q.liso, AM = '#e2a52a'
    l.caja(8.6, 5.6, -1, 0.6, 0, 0, AM)
    for (const x of [-3.6, 3.6]) for (const z of [-2.2, 2.2]) l.caja(0.7, 0.7, 0, 4.6, x, z, '#80868a').caja(0.76, 0.76, 0.6, 2.2, x, z, AM)
    l.caja(9.6, 7, 4.6, 4.9, 0, 0, '#7b8084').caja(6.4, 3.8, 4.9, 6.2, 0, 0, '#33383b').caja(6.8, 4.2, 6.2, 9, 0, 0, '#c9ced0').caja(5, 3, 9, 9.6, 0, 0, '#b2b8ba')
    for (const h of [5.5, 6]) { for (const z of [-3.4, 3.4]) l.caja(9.6, 0.09, h - 0.05, h + 0.04, 0, z, AM); for (const x of [-4.7, 4.7]) l.caja(0.09, 6.8, h - 0.05, h + 0.04, x, 0, AM) }
    for (const x of [-4.7, -2.4, 0, 2.4, 4.7]) for (const z of [-3.4, 3.4]) l.caja(0.09, 0.09, 4.9, 6, x, z, AM)
    l.prisma(0.35, 8, 0, 6.5, -5.4, 1, '#c9cccd')
  }, py)
  for (const [x, y, g] of [[-2541, -1684, 8], [-2527, -1685.5, 8], [-2540, -1692.5, -2]]) { const z = t.suelo(x, y), a = g * RAD, C = Math.cos(a), N = -Math.sin(a); m.caja(12.6, 2.5, z + 1.1, z + 4.1, x, -y, '#803a36', a).caja(12.7, 2.56, z + 1.1, z + 1.35, x, -y, '#a8453c', a).caja(3, 1.9, z + 0.4, z + 1.1, x - C * 4, -y + N * 4 * -1, '#2b2b2c', a).caja(3, 1.9, z + 0.4, z + 1.1, x + C * 4, -y + N * 4, '#2b2b2c', a) }
  const paso = (p: Punto, q: Punto, n: number) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Punto = [-(q[1] - p[1]) / L * 0.9, (q[0] - p[0]) / L * 0.9]; for (const i of rango(n)) { const a = entre(p, q, i / n), b = entre(p, q, (i + 1) / n); manto(t, [[a[0] - u[0], a[1] - u[1]], [b[0] - u[0], b[1] - u[1]], [b[0] + u[0], b[1] + u[1]], [a[0] + u[0], a[1] + u[1]]], i % 2 ? '#3b3c3d' : '#e2a52a', 0.17) } }
  manto(t, [[-2596, -1717], [-2577, -1676], [-2553, -1684], [-2550, -1703]], '#a3a29d', 0.09, [], 10)
  paso([-2592, -1714], [-2553, -1702], 14); paso([-2556, -1700], [-2561, -1684], 7)
}
const PLANTA: Punto[] = [[-2683.6, -1708.3], [-2693.8, -1728.4], [-2474.3, -1850.5], [-2458.7, -1815.1], [-2428.6, -1829.4], [-2395.9, -1755.4], [-2392.9, -1757], [-2384.2, -1738.1], [-2455.2, -1708.9], [-2463.5, -1726.6], [-2525, -1698.8], [-2526.7, -1701.3], [-2535.6, -1697.1], [-2548, -1699], [-2552.7, -1709], [-2594.9, -1719.1], [-2599.1, -1716.9], [-2579.4, -1675.3], [-2608.4, -1663], [-2628.1, -1704], [-2654.8, -1692], [-2667, -1717.3]]

export const OBRAS: Obra[] = [
  { id: 'plaza-toros', centro: RUEDO, haz: toros },
  { id: 'hospital-mujer', centro: [3960, -1100], haz: mujer },
  { id: 'imss-hgz83', centro: [1700, -2240], haz: hgz83 },
  { id: 'imss-hgz83-oriente', centro: [1842, -2228], haz: anexo83 },
  { id: 'casa-michoacan', centro: [-1080, -2662], haz: casaMichoacan },
  { id: 'enes-unam', centro: ENES, haz: enes },
  { id: 'hospital-civil', centro: [965, -350], haz: civil },
  { id: 'tecmilenio', centro: [2980, -5105], haz: tecmilenio },
  { id: 'unla', centro: [-4570, -420], haz: unla },
  { id: 'tecnologico-morelia', centro: [534, 2145], haz: itm },
  { id: 'issste', centro: [-1280, -65], haz: issste },
  { id: 'imss-umf80', centro: [-1150, 135], haz: umf80 },
  { id: 'odontologia', centro: [1500, -630], haz: odontologia },
  { id: 'papelera', centro: PAPELERA, haz: papelera },
  { id: 'coca-cola', centro: [-2540, -1750], haz: coca },
]
