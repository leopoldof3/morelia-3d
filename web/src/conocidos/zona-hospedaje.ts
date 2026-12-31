import * as THREE from 'three'
import { azar } from '../datos'
import type { Modelo } from '../modelo'
import { palma } from '../oriente'
import { lados, type Lienzo, type Punto } from '../palacios'
import { santo } from '../talla'
import { type Clase, type Obra, type Taller } from './taller'

/** Hoteles y un restaurante. Los letreros van como paneles lisos: aquí no hay logotipos.
 * Casi todo se arma en ejes propios (`aparte`): el frente mira a +z y `planta` da el contorno. */
type Lado = [Punto, Punto]
type P3 = [x: number, y: number, z: number]
const TEJA = '#a98069', AGUA = '#6a9fa6', VERDE = '#697f56', HIERRO = '#33302e', TEJADO = '#c9c5bc'
const rango = (n: number) => Array.from({ length: n }, (_, i) => i)
const reparte = (a0: number, a1: number, n: number) => rango(n).map(i => a0 + (a1 - a0) * (i + 0.5) / n)

// ── Piezas comunes ────────────────────────────────────────────────

/** Rectángulo en ejes propios. Sus lados salen en orden: frente, derecha, fondo, izquierda. */
const planta = (x0: number, x1: number, z0: number, z1: number): Punto[] => [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]
/** Contorno en ejes propios a partir de pares x, z. */
const enZ = (...p: [number, number][]): Punto[] => p.map(([x, z]) => [x, -z])
/** Lado de un contorno cuyo punto medio queda más cerca de uno dado. */
const cual = (c: Punto[], [x, y]: Punto) => { const d = lados(c).map(([p, q]) => Math.hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - y)); return d.indexOf(Math.min(...d)) }

/** `doble`: también se ve por detrás. */
function caras(m: Modelo, color: string, pos: number[], doble = false) {
  if (doble) for (let i = 0, n = pos.length; i < n; i += 9) pos.push(...pos.slice(i, i + 3), ...pos.slice(i + 6, i + 9), ...pos.slice(i + 3, i + 6))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return m.add(g, color)
}
/** Rectángulos planos de un mismo color sobre un lado, en una sola pieza. */
function planos(l: Lienzo, color: string, f: number, r: [a0: number, a1: number, y0: number, y1: number][]) {
  const pos: number[] = []
  for (const [a, b, c, d] of r) pos.push(a, c, 0, b, c, 0, b, d, 0, a, c, 0, b, d, 0, a, d, 0)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return r.length ? l.pon(g, color, 0, 0, f) : l
}
/** Silueta de frente, [a, altura], con espesor de f0 a f1. */
const silueta = (l: Lienzo, p: [number, number][], f0: number, f1: number, color: string) =>
  l.pon(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: f1 - f0, bevelEnabled: false, curveSegments: 6 }), color, 0, 0, f0)
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b)
  const g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}

/** Quita la cara de atrás de un muro extruido: detrás del vidrio nadie la ve. */
function sinTras(g: THREE.BufferGeometry) {
  const p = g.attributes.position, pos: number[] = []
  for (let i = 0; i < p.count; i += 3) if (Math.max(p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)) > 1e-4) for (const j of [i, i + 1, i + 2]) pos.push(p.getX(j), p.getY(j), p.getZ(j))
  const b = new THREE.BufferGeometry()
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  b.computeVertexNormals()
  return b
}
/** Vano calado en un muro. `arco` es la flecha; `v` el vidrio, o '' si queda abierto. */
type Hueco = { a: number; w: number; y: number; h: number; arco?: number; v?: string; hojas?: [number, number]; marco?: string; cortina?: string }
type Muro = { k?: Clase; a0?: number; a1?: number; f?: number; g?: number; v?: string; marco?: string }
/** Muro con vanos de verdad: el vidrio y la cancelería quedan remetidos. */
function pano(t: Taller, lado: Lado, y0: number, y1: number, color: string, hs: Hueco[] = [], o: Muro = {}) {
  const m = t.lienzo(o.k ?? 'liso', lado), a0 = o.a0 ?? 0, a1 = o.a1 ?? m.largo, f = o.f ?? 0, g = o.g ?? 0.35
  if (!hs.length) return m.bloque(a0, a1, y0, y1, f - g, f, color)
  const s = new THREE.Shape([[a0, y0], [a1, y0], [a1, y1], [a0, y1]].map(q => new THREE.Vector2(...q as Punto))), vidrios = new Map<string, [number, number, number, number][]>()
  for (const h of hs) {
    const r = h.w / 2, p = new THREE.Path().moveTo(h.a - r, h.y).lineTo(h.a - r, h.y + h.h - (h.arco ?? 0)) as THREE.Path
    if (h.arco) p.absellipse(h.a, h.y + h.h - h.arco, r, h.arco, Math.PI, 0, true)
    else p.lineTo(h.a + r, h.y + h.h)
    p.lineTo(h.a + r, h.y).closePath()
    s.holes.push(p)
    const v = h.v ?? o.v ?? '#4c5a62'
    if (!v) continue
    vidrios.set(v, [...vidrios.get(v) ?? [], [h.a - r, h.a + r, h.y, h.y + h.h]])
    const c = h.marco ?? o.marco, e = 0.07, [nx, ny] = h.hojas ?? [2, 1], x0 = h.a - r, x1 = h.a + r, b = h.y, d = h.y + h.h
    if (c) planos(t.lienzo('liso', lado), c, f - 0.15, [[x0, x0 + e, b, d], [x1 - e, x1, b, d], [x0, x1, b, b + e], [x0, x1, d - e, d],
      ...rango(nx - 1).map(i => { const a = x0 + h.w * (i + 1) / nx; return [a - e / 2, a + e / 2, b, d] as [number, number, number, number] }),
      ...rango(ny - 1).map(i => { const y = b + h.h * (i + 1) / ny; return [x0, x1, y - e / 2, y + e / 2] as [number, number, number, number] })])
    if (h.cortina) planos(t.lienzo('liso', lado), h.cortina, f - 0.18, [[x0, x1, b + h.h * 0.5, d]])
  }
  const e = new THREE.ExtrudeGeometry(s, { depth: g, bevelEnabled: false, curveSegments: 6 })
  m.pon(hs.every(h => (h.v ?? o.v) !== '') ? sinTras(e) : e, color, 0, 0, f - g)
  for (const [v, r] of vidrios) planos(t.lienzo('vidrio', lado), v, f - 0.21, r)
  return m
}
/** Volumen de muros calados: `h(i, largo)` da los vanos de cada lado; null deja el lado sin muro. */
function volumen(t: Taller, c: Punto[], y0: number, y1: number, color: string, h: (i: number, largo: number, l: Lado) => Hueco[] | null = () => [], o: Muro & { techo?: string; pretil?: number; corona?: string } = {}) {
  const p = o.pretil ?? 0.6
  lados(c).forEach((l, i) => {
    const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), hs = h(i, L, l)
    if (!hs) return
    pano(t, l, y0, y1 + p, color, hs, o)
    if (o.corona) t.lienzo('liso', l).bloque(-0.08, L + 0.08, y1 + p, y1 + p + 0.16, -0.45, 0.08, o.corona)
  })
  if (o.techo !== '') t.losa('liso', c, y1, o.techo ?? TEJADO)
}

/** Faldón de teja: ondas a lo largo de la pendiente. a→b es el alero, `s` lo que sube, ca y cb el corte de las limas. */
function faldon(m: Modelo, a: P3, b: P3, s: P3, color: string, canto: string, ca = 0, cb = 0, paso = 0.55) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), S = new THREE.Vector3(...s), u = B.clone().sub(A), L = u.length()
  u.divideScalar(L)
  const n = u.clone().cross(S).normalize(), N = Math.max(2, Math.round(L / paso) * 2), pos: number[] = []
  if (n.y < 0) n.negate()
  const en = (i: number) => {
    const d = i / N * L, k = Math.min(1, ca ? d / ca : 1, cb ? (L - d) / cb : 1), p = A.clone().addScaledVector(u, d).addScaledVector(n, i % 2 ? 0.07 : -0.02)
    return [p, p.clone().addScaledVector(S, k)]
  }
  for (let i = 0; i < N; i++) { const [p, P] = en(i), [q, Q] = en(i + 1); for (const v of [p, q, Q, p, Q, P]) pos.push(v.x, v.y, v.z) }
  caras(m, color, pos)
  // Tabla de abajo con su canto
  const arriba = [A, B, B.clone().addScaledVector(u, -cb).add(S), A.clone().addScaledVector(u, ca).add(S)], abajo = arriba.map(p => p.clone().addScaledVector(n, -0.15)), q: number[] = []
  const pon = (...v: THREE.Vector3[]) => { for (const w of v) q.push(w.x, w.y, w.z) }
  pon(abajo[0], abajo[1], abajo[2], abajo[0], abajo[2], abajo[3])
  for (const i of [0, 1, 3]) { const j = (i + 1) % 4; pon(arriba[i], arriba[j], abajo[j], arriba[i], abajo[j], abajo[i]) }
  caras(m, canto, q, true)
}
type Techo = { tipo: 1 | 2 | 4; /** lado del alero bajo: frente, derecha, fondo o izquierda */ lado?: number; vuelo?: number; color?: string; canto?: string; muro?: string; vigas?: number; lima?: string }
/** Tejado sobre un rectángulo [x0, x1, z0, z1] en ejes propios: a una, dos o cuatro aguas. */
function techo(t: Taller, [x0, x1, z0, z1]: [number, number, number, number], y: number, sube: number, o: Techo) {
  const L = lados(planta(x0, x1, z0, z1)), i0 = o.lado ?? 0, v = o.vuelo ?? 0.6, K = o.color ?? TEJA, canto = o.canto ?? '#3a2a20', lima = o.lima ?? K, m = t.liso
  const largo = (i: number) => i % 2 ? z1 - z0 : x1 - x0, run = o.tipo === 1 ? largo(i0 + 1) : o.tipo === 2 ? largo(i0 + 1) / 2 : Math.min(x1 - x0, z1 - z0) / 2, p = sube / run
  const P = (l: Lienzo, a: number, f: number, h: number): P3 => { const [x, z] = l.en(a, f); return [x, h, z] }
  for (const i of o.tipo === 1 ? [i0] : o.tipo === 2 ? [i0, (i0 + 2) % 4] : [0, 1, 2, 3]) {
    const l = t.lienzo('liso', L[i]), a = P(l, -v, v, y - v * p), b = P(l, l.largo + v, v, y - v * p), c = P(l, -v, -run, y + sube), k = o.tipo === 4 ? run + v : 0
    faldon(m, a, b, [c[0] - a[0], c[1] - a[1], c[2] - a[2]], K, canto, k, k)
    if (o.tipo === 4) viga(m, a, P(l, run, -run, y + sube), 0.24, 0.24, lima)
    if (o.vigas) for (const q of reparte(0, l.largo, Math.round(l.largo / o.vigas))) l.pon(new THREE.CylinderGeometry(0.075, 0.075, v + 0.2, 5, 1, true).rotateX(Math.PI / 2 + Math.atan(p)), canto, q, y - 0.27 - (v - 0.1) * p / 2, (v - 0.1) / 2)
  }
  const l = t.lienzo('liso', L[i0]), W = l.largo
  if (o.tipo === 2) viga(m, P(l, -v, -run, y + sube + 0.03), P(l, W + v, -run, y + sube + 0.03), 0.3, 0.2, lima)
  if (o.tipo === 4 && W > run * 2 + 0.1) viga(m, P(l, run, -run, y + sube + 0.03), P(l, W - run, -run, y + sube + 0.03), 0.3, 0.2, lima)
  if (o.tipo === 4 && largo(i0 + 1) > run * 2 + 0.1) viga(m, P(l, run, -run, y + sube + 0.03), P(l, run, -largo(i0 + 1) + run, y + sube + 0.03), 0.3, 0.2, lima)
  if (!o.muro || o.tipo === 4) return
  // Hastiales, un dedo abajo de la teja
  for (const s of [1, 3]) {
    const h = t.lienzo('liso', L[(i0 + s) % 4]), D = h.largo, e = 0.06
    silueta(h, o.tipo === 2 ? [[0, y - e], [D, y - e], [D / 2, y + sube - e]] : s === 1 ? [[0, y - e], [D, y - e], [D, y + sube - e]] : [[0, y - e], [D, y - e], [0, y + sube - e]], -0.3, 0, o.muro)
  }
  if (o.tipo === 1) { const h = t.lienzo('liso', L[(i0 + 2) % 4]); h.bloque(0, h.largo, y - 0.06, y + sube - 0.06, -0.3, 0, o.muro) }
}
/** Barandal de barrotes planos: ligero y se lee igual. */
function baranda(l: Lienzo, a0: number, a1: number, y: number, f: number, color = HIERRO, alto = 1, paso = 0.16) {
  const n = Math.max(1, Math.round((a1 - a0) / paso))
  l.bloque(a0, a1, y + alto - 0.05, y + alto, f - 0.03, f + 0.03, color)
  return planos(l, color, f, rango(n + 1).map(i => { const a = a0 + (a1 - a0) * i / n; return [a - 0.014, a + 0.014, y, y + alto] }))
}
/** Balaustrada de cantera entre dos medidas. */
function balaustres(l: Lienzo, a0: number, a1: number, y: number, f: number, color: string, alto = 0.95) {
  l.bloque(a0, a1, y, y + 0.12, f - 0.14, f + 0.14, color).bloque(a0, a1, y + alto - 0.14, y + alto, f - 0.16, f + 0.16, color)
  for (const a of reparte(a0, a1, Math.max(2, Math.round((a1 - a0) / 0.42)))) l.pon(new THREE.CylinderGeometry(0.06, 0.09, alto - 0.26, 5, 1, true), color, a, y + alto / 2, f)
}
function cipres(t: Taller, x: number, n: number, h: number, y = t.suelo(x, n)) {
  const g = new THREE.LatheGeometry([[0.3, 0], [0.6, 0.08], [0.66, 0.22], [0.7, 0.36], [0.62, 0.52], [0.54, 0.68], [0.38, 0.84], [0.03, 1]].map(([r, q]) => new THREE.Vector2(r * h / 9, q * h)), 8), p = g.attributes.position
  for (const i of rango(p.count)) { const k = 1 + 0.13 * Math.sin(p.getY(i) * 4.1 + p.getX(i) * 9 + p.getZ(i) * 6 + x); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) }
  g.computeVertexNormals()
  t.liso.add(g, ['#5d7350', '#667b55', '#55694a'][Math.abs(Math.round(x + n)) % 3], x, y - 0.05, -n)
}
/** Mata redonda para setos, macizos y enredaderas. */
function mata(m: Modelo, x: number, y: number, z: number, r: number, h: number, color = VERDE) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position
  for (const i of rango(p.count)) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 5 + x + p.getY(i) * 4) * Math.cos(p.getZ(i) * 5 + z); p.setXYZ(i, p.getX(i) * k * r, p.getY(i) * k * h, p.getZ(i) * k * r) }
  // Normales redondas para que no se le vean las facetas
  const v = new THREE.Vector3()
  for (const i of rango(p.count)) { v.fromBufferAttribute(p, i).normalize(); g.attributes.normal.setXYZ(i, v.x, v.y, v.z) }
  m.add(g, color, x, y, z)
}
/** Alberca con su borde: el agua queda un poco hundida respecto al canto. */
function alberca(m: Modelo, forma: THREE.Shape, y: number, borde: string, x = 0, z = 0, giro = 0, agua = AGUA) {
  const p = forma.getPoints(10), c = new THREE.Vector2()
  for (const q of p) c.add(q)
  c.divideScalar(p.length)
  const anillo = new THREE.Shape(p.map(q => q.clone().sub(c).multiplyScalar(1 + 0.45 / q.distanceTo(c)).add(c)))
  anillo.holes.push(new THREE.Path(p))
  m.add(new THREE.ExtrudeGeometry(anillo, { depth: 0.16, bevelEnabled: false }).rotateX(-Math.PI / 2), borde, x, y, z, giro)
  m.add(new THREE.ShapeGeometry(new THREE.Shape(p)).rotateX(-Math.PI / 2), agua, x, y + 0.07, z, giro)
}
/** Plataforma a nivel con su muro de contención hasta debajo del terreno. */
function terraza(t: Taller, c: Punto[], y: number, hondo: number, color: string, muro: string, k: Clase = 'liso') {
  for (const l of lados(c)) { const m = t.lienzo(k, l); m.bloque(0, m.largo, y - hondo, y, -0.35, 0, muro) }
  t.losa('liso', c, y + 0.03, color)
}
/** Andador que sigue el terreno. */
function andador(t: Taller, ruta: Punto[], ancho: number, color: string) {
  const pos: number[] = []
  for (const j of rango(ruta.length - 1)) {
    const [p, q] = [ruta[j], ruta[j + 1]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(L / 4), nx = -(q[1] - p[1]) / L * ancho / 2, ny = (q[0] - p[0]) / L * ancho / 2
    const en = (i: number, s: number) => { const x = p[0] + (q[0] - p[0]) * i / n + nx * s, y = p[1] + (q[1] - p[1]) * i / n + ny * s; return [x, t.suelo(x, y) + 0.14 + j * 0.03, -y] }
    for (const i of rango(n)) pos.push(...en(i, 1), ...en(i, -1), ...en(i + 1, -1), ...en(i, 1), ...en(i + 1, -1), ...en(i + 1, 1))
  }
  caras(t.liso, color, pos)
}

// ── One Morelia Acueducto ─────────────────────────────────────────

function one(t: Taller) {
  const GRIS = '#b2b1b3', AZUL = '#4279a6', piso = 3.2, H = piso * 7, W = 32.55 / 2, D = 15.7 / 2
  t.aparte(3519.75, -696.4, 273, q => {
    const paso = W * 2 / 10, V = '#3a4148', banda = [3 * paso, 7 * paso]
    const vanos = (de: number, a: number, desde = 0): Hueco[] => rango(7 - desde).flatMap(j => rango(10).filter(i => i >= de && i < a).map(i => ({ a: (i + 0.5) * paso, w: 1.2, y: (j + desde) * piso + 0.95, h: 1.4, v: V, marco: '#f4f4f2', hojas: [1, 1] as [number, number], cortina: '#e9e9e6' })))
    const L = lados(planta(-W, W, -D, D))
    pano(q, L[0], -3, H + 0.6, GRIS, [...vanos(0, 3), ...vanos(7, 10)])
    pano(q, L[2], -3, H + 0.6, GRIS, vanos(0, 10))
    for (const i of [1, 3]) pano(q, L[i], -3, H + 0.6, GRIS, rango(6).map(j => ({ a: D, w: 1.2, y: (j + 1) * piso + 0.95, h: 1.4, v: V, marco: '#f4f4f2', hojas: [1, 1] })))
    q.losa('liso', planta(-W, W, -D, D), H, '#c4c3c0')
    for (const l of L) { const m = q.lienzo('liso', l); for (const j of rango(7)) m.bloque(0, m.largo, (j + 1) * piso - 0.03, (j + 1) * piso + 0.03, 0, 0.035, '#7f7e81'); m.bloque(-0.05, m.largo + 0.05, H + 0.6, H + 0.75, -0.4, 0.05, '#aeadaf') }
    // Banda azul con su copete; abajo, el vestíbulo
    const f = q.lienzo('liso', L[0]), [b0, b1] = banda
    pano(q, L[0], piso, H + 2.6, AZUL, vanos(3, 7, 1), { a0: b0, a1: b1, f: 0.3, g: 0.5 })
    f.bloque(b0, b1, H - 0.05, H + 2.6, -4.6, -0.2, AZUL)
    for (const i of rango(5)) f.bloque(b0 + i * paso - 0.03, b0 + i * paso + 0.03, piso, H + 2.6, 0.3, 0.33, '#356488')
    f.bloque(b0 + 2.6, b1 - 2.6, H + 1.05, H + 1.95, 0.3, 0.4, '#f3f5f7')
    q.lienzo('vidrio', L[0]).bloque(b0 + 0.3, b1 - 0.3, 0.1, piso - 0.35, -0.1, 0.12, '#465560')
    for (const a of [b0 + 0.15, b1 - 0.15]) f.bloque(a - 0.15, a + 0.15, -3, piso, 0, 0.3, AZUL)
    f.bloque(b0 - 0.3, b1 + 0.3, piso - 0.35, piso, 0, 1.7, '#e8e9ea')
    // Azotea: cubo de elevadores y equipos
    q.liso.caja(6, 4.6, H - 0.1, H + 2.3, 1, -3.6, '#a9a8a9')
    for (const x of [-12, -8.5, 8, 11.5]) q.liso.caja(2.2, 1.5, H - 0.05, H + 1.2, x, -1, '#b9bdbe')
  }, t.suelo(3513, -697) + 0.1)
}

// ── Comfort Inn ───────────────────────────────────────────────────

function comfort(t: Taller) {
  const B = '#eef0f3', TURQ = '#79bab9', piso = 3.2, y1 = 4.1, H = y1 + piso * 3, X = 20.65, F = 10.7, izq = -16.7, fondo = -6.7
  t.aparte(-3476.3, -2408.3, 271, q => {
    const c = planta(izq, X, fondo, F), L = lados(c), f = q.lienzo('liso', L[0])
    const chica = (a: number, j: number): Hueco => ({ a, w: 1.1, y: y1 + j * piso + 1, h: 1.3, v: TURQ, hojas: [1, 1], marco: '#dfe5e6' })
    const grande = (a: number, j: number): Hueco => ({ a, w: 4, y: y1 + j * piso + 0.7, h: 2, v: TURQ, hojas: [3, 1], marco: '#dfe5e6' })
    pano(q, L[0], 3.1, H + 0.5, B, rango(3).flatMap(j => [...[2, 4.6, 7.2, 9.8].map(x => chica(x, j)), ...[16.7, 22.5, 28.3, 34.1].map(x => grande(x, j))]))
    for (const i of [1, 3]) pano(q, L[i], -3, H + 0.5, B, rango(3).map(j => chica(F - fondo - 8.7, j)))
    pano(q, L[2], -3, H + 0.5, B, rango(3).flatMap(j => reparte(1, X - izq - 1, 11).map(a => chica(a, j))))
    q.losa('liso', c, H, '#d5d6d6').losa('liso', planta(izq, X, F - 2, F), 3.14, '#dfe1e3')
    for (const l of L) { const m = q.lienzo('liso', l); m.bloque(-0.05, m.largo + 0.05, H + 0.5, H + 0.62, -0.45, 0.05, '#dde0e3'); m.bloque(0, m.largo, y1 + piso - 0.05, y1 + piso + 0.05, 0, 0.035, '#b4b8bc') }
    // Viga ranurada, ventanal remetido y jardinera
    for (const y of [3.35, 3.6, 3.85]) f.bloque(0, f.largo, y - 0.04, y + 0.04, 0, 0.035, '#a9adb1')
    q.lienzo('vidrio', L[0]).bloque(0.3, f.largo - 0.3, 0.1, 3.15, -2, -1.8, '#9ccac8')
    planos(f, '#f3f5f6', -1.76, rango(17).map(i => { const a = 0.4 + i * (f.largo - 0.8) / 16; return [a - 0.06, a + 0.06, 0.1, 3.12] }))
    f.bloque(0, f.largo, -3, 0.1, -2.2, -0.02, '#c9c9c6')
    for (const a of [6, 11.6, 21.8, 27.4, 33]) f.bloque(a - 0.16, a + 0.16, 0, 3.12, -0.6, -0.28, B)
    for (const [a0, a1] of [[0.3, 11.2], [22.2, f.largo - 0.3]]) { f.bloque(a0, a1, -1, 0.6, -1.15, -0.15, B).bloque(a0 + 0.12, a1 - 0.12, 0.55, 0.95, -1.03, -0.27, VERDE) }
    // Entrada al centro: puertas oscuras y marquesina en declive con tensores
    const e = 16.7
    q.lienzo('vidrio', L[0]).bloque(e - 2.4, e + 2.4, 0.1, 2.75, -1.79, -1.7, '#28343a')
    const [x0, x1] = [izq + e - 4.5, izq + e + 4.5], z0 = F - 1.6, z1 = F + 3.5, h = (z: number) => 3 + (z - z0) * 0.27, m = q.liso
    const p = (x: number, z: number, dy = 0): P3 => [x, h(z) + dy, z]
    for (const x of [x0, x0 + 3, x0 + 6, x1]) viga(m, p(x, F - 0.1), p(x, z1), 0.22, 0.34, '#f6f7f8')
    for (const i of rango(6)) { const z = F + 0.1 + i * (z1 - F - 0.1) / 5; viga(m, p(x0, z, i === 5 ? 0 : 0.02), p(x1, z, i === 5 ? 0 : 0.02), i === 5 ? 0.24 : 0.12, i === 5 ? 0.42 : 0.18, '#f6f7f8') }
    caras(m, '#e6e0cb', [p(x0, F, 0.2), p(x1, F, 0.2), p(x1, z1, 0.2), p(x0, F, 0.2), p(x1, z1, 0.2), p(x0, z1, 0.2)].flat(), true)
    for (const x of [x0, x0 + 3, x0 + 6, x1]) viga(m, p(x, z1 - 0.5, 0.15), [x, y1 + piso + 0.35, F], 0.05, 0.05, '#c9cdd0')
    // Torre del letrero, separada del cuerpo
    q.tosco.caja(3, 2.1, -3, 12, -19.15, F - 1.05, '#cdbfa0'); q.liso.caja(3.2, 2.3, 12, 12.18, -19.15, F - 1.05, '#ded3ba').caja(1, 0.1, 4.4, 11, -19.15, F + 0.05, '#4d6fa0')
    // Servicio bajo en el fondo
    volumen(q, planta(-X, X, -F, fondo - 0.02), -3, 2.6, '#e2e4e6', () => [], { pretil: 0.4 })
    volumen(q, planta(-X, izq - 0.02, fondo, F - 4), -3, 2.6, '#e2e4e6', () => [], { pretil: 0.4 })
    for (const x of [-10, -3, 9]) m.caja(2.4, 1.6, H - 0.05, H + 1.2, x, 1.5, '#bfc4c6')
    m.caja(5, 4.4, H - 0.05, H + 2.2, 14, -2.4, '#e6e8ea')
  }, t.suelo(-3486, -2408) + 0.05)
}

// ── Holiday Inn Morelia ───────────────────────────────────────────

const ALA_HI: Punto[] = [[3774.7, -1714.6], [3681.1, -1733], [3685.1, -1753.2], [3778.7, -1734.7]]
function holidayInn(t: Taller) {
  const B = '#f1f1ee', OSC = '#2e3638', GRIS = '#6f7a7c', TERRA = '#a87d6a'
  t.aparte(3717.5, -1661.5, 348, q => {
    // Vestíbulo: muro alto y ciego de borde inclinado, con la planta baja remetida
    const F = lados(planta(0, 19.6, -31.4, 0)), f = q.lienzo('liso', F[0]), der = q.lienzo('liso', F[1]), izq = q.lienzo('liso', F[3])
    silueta(f, [[0, 3.7], [19.6, 3.7], [19.6, 12], [0, 9.8]], -31.4, 0, B)
    const y = (x: number) => 9.83 + x * 2.2 / 19.6
    caras(q.liso, '#cfcfca', [[0.4, -0.4], [19.2, -0.4], [19.2, -31], [0.4, -0.4], [19.2, -31], [0.4, -31]].flatMap(([x, z]) => [x, y(x), z]))
    f.bloque(0, 0.5, -3, 3.8, -31.4, 0, B); der.bloque(12, 31.4, -3, 3.8, -0.4, 0, B); izq.bloque(0, 31.4, -3, 3.8, -0.4, -0.02, B)
    q.lienzo('muro', F[2]).bloque(0, 19.6, -3, 3.8, -0.4, 0, B)
    q.lienzo('vidrio', F[0]).bloque(0.5, 18, 0.1, 3.75, -2, -1.8, OSC); q.lienzo('vidrio', F[1]).bloque(1.8, 12, 0.1, 3.75, -1.8, -1.6, OSC)
    f.bloque(0, 19.6, -3, 0.1, -12, -0.05, '#c4bdb3').bloque(18.9, 19.5, 0, 3.75, -1.1, -0.5, B)
    f.bloque(1, 14.5, -1, 0.55, -1.3, -0.2, '#8d8b86'); for (const a of reparte(1.4, 14.2, 9)) mata(q.liso, a, 0.75, -0.75, 0.75, 0.55, a % 2 > 1 ? VERDE : '#6f8c4d')
    f.bloque(10.2, 17.8, 8.6, 9.7, 0, 0.12, '#4f7f5e')
    // La banda sube en diagonal y se vuelve techo del pórtico
    silueta(f, [[-0.3, 3.2], [19.6, 4], [37.5, 4.75], [37.5, 5.85], [19.6, 5.1], [-0.3, 4.2]], -0.1, 0.55, '#fafaf8')
    silueta(f, [[19.65, 4.06], [37.4, 4.8], [37.4, 5.55], [19.65, 4.8]], -12, -0.1, '#e9e9e5')
    f.bloque(32.6, 35.6, -3, 4.75, -6.4, -5.3, B)
    // Cuerpo ancho del fondo
    const c = enZ([19.6, -12], [49.3, -12], [55, -16.8], [53, -31.2], [49.2, -27.5], [29.9, -47.4], [23.6, -41.3], [20.9, -44.1], [15.9, -39.3], [15.9, -33.8], [10.8, -33.8], [10.8, -31.4], [19.6, -31.4]), frente = cual(c, [34, 12]), alla = cual(c, [39.5, 37.4])
    volumen(q, c, -3, 7, B, (i, L) => i === frente || i === alla
      ? reparte(0.6, L - 0.6, Math.round(L / 4)).flatMap(a => [{ a, w: 3.3, y: 0.1, h: 3, v: OSC, marco: '#e3e4e2', hojas: [2, 1] as [number, number] }, ...i === alla ? [{ a, w: 2.6, y: 4.5, h: 1.3, v: GRIS }] : []])
      : L < 5 ? [] : reparte(0.5, L - 0.5, Math.round(L / 4.4)).map(a => ({ a, w: 2.6, y: 4.5, h: 1.3, v: GRIS })), { pretil: 0.7, corona: '#dcdcd7' })
    for (const [x, z] of [[27, -19], [36, -18], [40, -26], [28, -33]]) q.liso.caja(2.8, 1.9, 6.95, 8.3, x, z, '#b9bdbe')
    // Patio de autos de adoquín, guarnición amarilla, astas, palmeras y tótem
    terraza(q, enZ([19.9, -11.8], [19.9, -1], [39, -1], [48.4, -11.8]), 0.05, 1.5, '#a39f99', '#cbb671')
    for (const [i, x] of [41.5, 43, 44.5].entries()) q.liso.prisma(0.06, 6, -0.4, 9 + (i === 1 ? 1 : 0), x, -4.8, '#d9dcdc', 0.04)
    for (const [x, z, h] of [[40.5, -2.2, 8], [46, -5.6, 9], [50.5, -9, 7.6]]) { palma(q.liso, x, -0.2, z, h); q.liso.prisma(0.38, 7, -0.5, 1.9, x, z, '#f1f1ee', 0.36) }
    q.liso.caja(2.6, 0.5, -1, 1.5, 53.5, -11, B).caja(2.6, 0.56, 0.9, 1.3, 53.5, -11, '#4f7f5e')
  }, t.suelo(3707, -1664) + 0.1)
  // Ala de cuartos: machones, antepechos salientes y ventanas hundidas
  const b = t.suelo(3731, -1734) + 0.15, piso = 3
  t.losa('liso', ALA_HI, b + 9, '#d3d2cd')
  lados(ALA_HI).forEach(l => {
    const m = t.lienzo('liso', l), larga = m.largo > 40, n = larga ? 20 : 3, w = m.largo / n, ejes = larga ? reparte(0, m.largo, n) : [m.largo / 2]
    pano(t, l, b - 3, b + 9.5, B, ejes.flatMap(a => rango(3).map(j => ({ a, w: larga ? 3.5 : 1.6, y: b + j * piso + 1.1, h: 1.3, v: GRIS, marco: '#dfe1df', hojas: [3, 1] as [number, number] }))))
    if (larga) for (const a of ejes) for (const j of rango(3)) m.bloque(a - 1.85, a + 1.85, b + j * piso + 0.15, b + j * piso + 1.02, 0, 0.16, '#fafaf7')
    if (larga) for (const i of rango(n + 1)) { const a = Math.min(m.largo - 0.3, Math.max(0.3, i * w)); m.bloque(a - 0.3, a + 0.3, b - 3, b + 9, 0, 0.32, '#f7f7f4') }
    m.bloque(-0.38, m.largo + 0.38, b + 9, b + 9.22, 0, 0.38, TERRA).bloque(-0.05, m.largo + 0.05, b + 9.5, b + 9.62, -0.4, 0.05, '#dcdcd7')
  })
  for (const [x, n] of [[3705, -1737], [3732, -1732], [3758, -1727]]) t.liso.caja(4.4, 3.4, b + 8.95, b + 11, x, -n, '#e8e8e4', 0.194)
  // Alberca entre los dos cuerpos; las jardineras rodean los árboles que ya estaban
  t.aparte(3724.5, -1709, 348.9, q => {
    terraza(q, planta(-11, 11, -8.4, 7), 0.15, 1.6, '#d3b3a8', '#8d8b86', 'tosco')
    const s = new THREE.Shape(([[-7, 0], [-6.6, 2.4], [-4.4, 3.4], [-1.6, 2.6], [1.4, 2], [4.2, 2.9], [6.6, 1.6], [6.9, -0.8], [4.8, -2.5], [1.6, -1.7], [-1.2, -2.1], [-4.6, -3]] as Punto[]).map(p => new THREE.Vector2(...p)))
    alberca(q.liso, new THREE.Shape(new THREE.SplineCurve([...s.getPoints(), s.getPoints()[0]]).getPoints(40).slice(0, -1)), 0.18, '#ece6dc', 0, 2.2)
    lados(planta(-10.8, 10.8, -8.2, 6.8)).forEach((l, i) => { const m = q.lienzo('liso', l); if (i) baranda(m, 0, m.largo, 0.18, 0, '#f4f4f1', 1, 0.4) })
    for (const [x, z] of [[-1.7, -4.2], [-5.85, -7]]) { q.tosco.caja(2.4, 2, 0, 0.75, x, z, '#9a9892'); for (const d of [-0.8, 0.8]) mata(q.liso, x + d, 0.95, z + 0.4, 0.45, 0.6, '#98a26d') }
    q.tosco.caja(5, 1.3, 0, 0.8, 6.8, -6.9, '#9a9892'); for (const d of [-1.7, -0.6, 0.6, 1.7]) mata(q.liso, 6.8 + d, 1.05, -6.9, 0.55, 0.75, '#98a26d')
    for (const x of [2.6, 4.6, 6.6]) q.liso.caja(0.7, 1.9, 0.18, 0.5, x, -3.4, '#f4f4f1')
  }, Math.max(t.suelo(3714, -1704), t.suelo(3735, -1706)) + 0.1)
}

// ── Holiday Inn Express ───────────────────────────────────────────

const HIE: Punto[] = [[4002.5, -1742.3], [4016.3, -1771.6], [4014.7, -1783.6], [4096.2, -1767], [4078.3, -1709.5], [4062.2, -1714.7], [4050.6, -1720.6], [4047.1, -1719.8], [4047.5, -1718], [4036.4, -1715.6], [4035.8, -1718.5], [4008.8, -1712.8]]
const HIE_PATIOS: Punto[][] = [[[4014.1, -1752.8], [4018.5, -1732.9], [4042.8, -1738.2], [4038.4, -1758.1]], [[4070.8, -1754.6], [4068.6, -1764.7], [4055.9, -1762], [4060.3, -1742], [4068.5, -1743.8]]]
function express(t: Taller) {
  const B = '#f0ede6', ROJO = '#a3604f', PORTICO = '#99584a', PIEDRA = '#c9a08c', CAFE = '#a98468', NARANJA = '#b38767', b = t.suelo(4045, -1716) + 0.15, H = b + 6.4
  lados(HIE).forEach(l => {
    const m = t.lienzo('liso', l), L = m.largo, alNorte = Math.cos(m.giro) < -0.7, n = Math.max(1, Math.round(L / 4.8)), ejes = reparte(0, L, n), w = L / n
    pano(t, l, b - 3.5, H + 0.6, B, L < 3.4 ? [] : ejes.flatMap(a => [{ a, w: 1.7, y: b + 0.9, h: 1.5, marco: '#5b463a' }, { a, w: 1.3, y: b + 4, h: 1.9, arco: 0.65, marco: '#5b463a' }]))
    if (L > 3.4) for (const a of ejes) m.bloque(a - 0.95, a + 0.95, b + 3.8, b + 3.95, 0, 0.12, CAFE)
    // Tramos rojos alternados hacia la calle, con esquinas de piedra
    if (alNorte && L > 8) for (const i of rango(n)) if (i % 3 === 1) {
      pano(t, l, b - 3.5, H + 1.1, ROJO, [{ a: ejes[i], w: 1.9, y: b + 0.7, h: 1.9, marco: '#5b463a' }, { a: ejes[i], w: 1.5, y: b + 3.9, h: 2.1, arco: 0.75, marco: '#5b463a' }], { a0: i * w, a1: i * w + w, f: 0.25, g: 0.5 })
      for (const j of rango(9)) for (const s of [0, 1]) { const e = j % 2 ? 0.42 : 0.7, a = i * w + s * w; m.bloque(s ? a - e : a - 0.02, s ? a + 0.02 : a + e, b + 0.1 + j * 0.8, b + 0.72 + j * 0.8, 0.25, 0.31, PIEDRA) }
    }
    m.bloque(-0.06, L + 0.06, H + 0.6, H + 0.75, -0.42, 0.06, '#d9cfc0')
    if (alNorte && L > 8) for (const a of reparte(0.8, L - 0.8, Math.round(L / 1.5))) mata(t.liso, m.en(a, 0.75)[0], b + 0.1, m.en(a, 0.75)[1], 0.85, 0.75, '#66824b')
  })
  // Patios de dos pisos: arcos abajo, balcones arriba y franja de teja
  for (const r of HIE_PATIOS) {
    const y = Math.max(...r.map(p => t.suelo(...p))) + 0.4
    t.losa('liso', r, y, '#cdb9a2')
    for (const l of lados(r, true)) {
      const m = t.lienzo('liso', l), L = m.largo, ejes = reparte(0.4, L - 0.4, Math.max(1, Math.round(L / 5)))
      pano(t, l, b - 2, H + 0.4, B, ejes.flatMap(a => [{ a, w: Math.min(3, L / ejes.length - 1.2), y: y + 0.05, h: 2.75, arco: 1.3, v: '#2f2724' }, { a, w: 1.3, y: b + 3.4, h: 2.15, v: '#3d3835', marco: '#5b463a' }]))
      for (const a of ejes) {
        m.bloque(a - 0.95, a + 0.95, b + 5.55, b + 5.85, 0, 0.12, CAFE).bloque(a - 1.05, a + 1.05, b + 3.22, b + 3.4, 0, 0.62, CAFE)
        for (const s of [-0.75, 0.75]) m.bloque(a + s - 0.1, a + s + 0.1, b + 2.92, b + 3.22, 0, 0.4, CAFE)
        baranda(m, a - 1.02, a + 1.02, b + 3.4, 0.57, HIERRO, 0.95, 0.17)
      }
      const [x, z] = m.en(0, 0.65), [u, v] = m.en(L, 0.65), [c, d] = m.en(0, -0.35)
      faldon(t.liso, [x, H + 0.1, z], [u, H + 0.1, v], [c - x, 0.55, d - z], NARANJA, '#6b4a35')
    }
  }
  t.losa('liso', HIE, H, '#cfc4b4', HIE_PATIOS)
  for (const [x, n] of [[4009, -1722], [4011, -1738], [4024, -1766], [4040, -1770], [4048, -1735], [4049, -1752], [4078, -1748], [4083, -1762], [4070, -1722]]) t.liso.caja(2.4, 1.7, H - 0.05, H + 1.15, x, -n, '#b9bdbe', 0.21)
  const p0 = Math.max(...HIE_PATIOS[0].map(p => t.suelo(...p))) + 0.43
  alberca(t.liso, new THREE.Shape(([[4033, -1755], [4019, -1752], [4022, -1740], [4029, -1741], [4028, -1747], [4034, -1749]] as Punto[]).map(p => new THREE.Vector2(...p))), p0, '#e8dccb')
  for (const [x, n] of [[4036, -1741], [4037.5, -1746]]) palma(t.liso, x, p0, -n, 5.5)
  t.arbol(4063.5, -1752, 5.5, 0.9, p0)
  // Cúpulas rojas con linternilla blanca
  for (const [x, n, r] of [[4057, -1728, 2.9], [4028, -1724.5, 2.5], [4077, -1733, 2.5]]) {
    t.liso.prisma(r * 1.08, 8, H - 0.1, H + 1.1, x, -n, B).prisma(r * 1.16, 8, H + 1, H + 1.2, x, -n, CAFE).cupula(r, H + 1.2, r * 0.72, x, -n, '#96594d', 16)
      .prisma(0.42, 8, H + 1.1 + r * 0.7, H + 2 + r * 0.7, x, -n, '#f4f1ea').cupula(0.5, H + 2 + r * 0.7, 0.4, x, -n, '#96594d', 8)
  }
  // Pórtico de entrada, en el brazo norte
  t.aparte(4055, -1712, 345, q => {
    const [x0, x1, z0, z1] = [-6.1, 2, -6, 14.3], L = lados(planta(x0, x1, z0, z1)), y = 4.7
    L.forEach((l, i) => {
      if (i === 2) return
      const D = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), n = i ? 3 : 1, m = q.lienzo('liso', l), hs = i ? reparte(i === 1 ? 0 : 5.6, i === 1 ? D - 5.6 : D, n) : [D / 2]
      pano(q, l, -3, y, PORTICO, hs.map(a => ({ a, w: i ? 3.5 : 5.6, y: -2.9, h: 2.9 + (i ? 3.9 : 4.2), arco: i ? 1.75 : 2.3, v: '' })), { g: 0.8 })
      // Piedras incrustadas en las esquinas de cada pilar
      for (const a of i ? [0, 4.9, 9.8, 14.7].map(s => i === 1 ? s : D - s) : [0, D]) for (const j of rango(5)) { const e = j % 2 ? 0.35 : 0.55; m.bloque(Math.max(-0.03, a - e), Math.min(D + 0.03, a + e), 0.1 + j * 0.62, 0.55 + j * 0.62, 0, 0.07, PIEDRA) }
    })
    q.losa('liso', planta(x0, x1, z0, z1), 0.02, '#a99c8f')
    techo(q, [x0, x1, z0, z1], y, 2.1, { tipo: 2, lado: 1, vuelo: 0.8, color: NARANJA, canto: '#efe9df', muro: PORTICO })
    for (const z of reparte(z0 + 5.5, z1, 6)) q.liso.caja(x1 - x0 - 1.4, 0.22, y - 0.45, y - 0.15, (x0 + x1) / 2, z, '#4a3427')
    // Torreta con techito y el sitio del letrero
    const cx = (x0 + x1) / 2, T: [number, number, number, number] = [cx - 1.9, cx + 1.9, z1 - 3.2, z1 - 0.9]
    for (const l of lados(planta(...T))) { const m = q.lienzo('liso', l); m.bloque(0, m.largo, 5, 8.2, -0.4, 0, PORTICO); for (const j of rango(5)) for (const s of [0, 1]) { const e = j % 2 ? 0.3 : 0.5; m.bloque(s ? m.largo - e : 0, s ? m.largo : e, 5.6 + j * 0.52, 5.98 + j * 0.52, 0, 0.06, PIEDRA) } }
    techo(q, T, 8.2, 0.85, { tipo: 2, lado: 1, vuelo: 0.4, color: NARANJA, canto: '#efe9df', muro: PORTICO })
    q.liso.caja(2.6, 0.1, 6.5, 7.6, cx, z1 - 0.86, '#f4f3ee')
  }, b)
  // Tótem liso, asta y ciprés junto al acceso
  const s = t.suelo(4044, -1714)
  t.liso.caja(1.6, 0.5, s - 0.6, s + 7, 4044, 1713.8, '#f2f4f6', 0.26).caja(1.64, 0.56, s + 4.2, s + 6.6, 4044, 1713.8, '#44699a', 0.26).prisma(0.07, 6, s - 0.4, s + 9.5, 4047, 1713.6, '#d9dcdc', 0.04)
  cipres(t, 4049, -1717, 9)
}

// ── Hotel Horizon ─────────────────────────────────────────────────

function horizon(t: Taller) {
  const B = '#efeeea', ROJA = '#a66c5c', ALERO = '#4b5150', ACERO = '#4a4f50', y0 = t.suelo(4409, -1083) + 0.1
  t.aparte(4402, -1081.9, 194, q => {
    const m = q.liso, r = 1
    // Terraza elevada con pérgola de acero, a la izquierda del acceso
    terraza(q, planta(0.2, 8.2, -8, -0.1), 0.95, 4, '#b9a68f', B)
    const J = q.lienzo('liso', lados(planta(0.2, 8.2, -1.1, -0.05))[0])
    J.bloque(0, 8, -2, 1.35, -1, 0.02, B)
    for (const a of reparte(0.3, 7.7, 16)) J.pon(new THREE.ConeGeometry(0.13, 0.85, 4), a % 1 > 0.5 ? '#6f8a4a' : '#8a9c56', a, 1.72, -0.5 + 0.2 * Math.sin(a * 9))
    q.lienzo('liso', lados(planta(0.3, 8.6, -8.4, -8))[0]).bloque(0, 8.3, 0.9, 4, -0.3, 0, '#8c6b52')
    planos(q.lienzo('liso', lados(planta(0.3, 8.6, -8.4, -8))[0]), '#b18d6d', 0.04, rango(21).map(i => [0.15 + i * 0.39, 0.4 + i * 0.39, 1, 3.9]))
    const alto = (z: number) => 4.75 + z * 0.09
    for (const x of [1, 4.4, 7.8]) {
      m.caja(0.2, 0.2, 0.9, 2.9, x, -2.2, ACERO)
      for (const d of [-1.5, 1.5]) viga(m, [x, 2.8, -2.2], [x, alto(-2.2 + d) - 0.1, -2.2 + d], 0.14, 0.16, ACERO)
      viga(m, [x, alto(-0.2), -0.2], [x, alto(-8), -8], 0.16, 0.26, ACERO)
    }
    for (const i of rango(20)) { const z = -0.3 - i * 0.4; viga(m, [0.3, alto(z) + 0.17, z], [8.7, alto(z) + 0.17, z], 0.09, 0.12, ACERO) }
    // Escalones
    for (const i of rango(5)) m.caja(1.9, 2.4 - i * 0.45, -2, 0.19 * (i + 1), 9.2, -1.45 - i * 0.225, '#d8d5cd')
    // Muro del letrero, espejo de agua y marquesina de rejilla
    m.caja(5.2, 0.35, -2, 2, 12.9, -3.2, B).caja(3.4, 0.08, 1.05, 1.5, 12.9, -2.98, '#a9adae').caja(5.2, 2.5, -2, 0.42, 12.9, -1.5, '#26282a')
    m.caja(4.9, 2.2, 0.42, 0.45, 12.9, -1.5, '#3b4247')
    for (const [x0, x1, z0, z1] of [[10.2, 15.5, -2.55, -2.4], [10.2, 15.5, -7.1, -6.95], [10.2, 10.35, -7.1, -2.4], [15.35, 15.5, -7.1, -2.4]]) m.caja(x1 - x0, z1 - z0, 3.1, 3.4, (x0 + x1) / 2, (z0 + z1) / 2, '#8c9192')
    for (const i of rango(12)) m.caja(5.2, 0.08, 3.18, 3.3, 12.85, -2.75 - i * 0.37, '#8c9192')
    for (const x of [10.5, 15.2]) m.caja(0.14, 0.14, -1, 3.1, x, -2.9, '#8c9192')
    // Vestíbulo y prisma blanco de borde inclinado
    const V = planta(0.3, 19.3, -11.9, -8.4)
    volumen(q, V, -3, 4.2, B, (i, L) => i === 0 ? [{ a: 9.2, w: 2.8, y: 1, h: 2.5, v: '#3a4a50', marco: ACERO }] : i === 1 ? [{ a: L / 2, w: 2, y: 1.4, h: 1.6 }] : [], { corona: ALERO })
    const f = q.lienzo('liso', [[0, 0], [20, 0]])
    silueta(f, [[10.6, -2], [15.4, -2], [15.4, 10], [10.6, 8.8]], -11.6, -7.35, B)
    f.bloque(11.3, 14.7, 7.1, 8.1, -7.35, -7.24, '#8f9496')
    // Alas de cuartos de dos pisos
    const ala = (c: [number, number, number, number], balcones: number, otro: number, sube: number, eje: number) => {
      const e = r + 5.9, L = lados(planta(...c))
      L.forEach((l, i) => {
        const w = q.lienzo('liso', l), n = Math.max(1, Math.round(w.largo / 4)), ejes = reparte(0, w.largo, n)
        pano(q, l, -3, e, B, i === balcones ? ejes.flatMap(a => [0, 2.9].map(d => ({ a, w: 2.6, y: r + 0.1 + d, h: 2.25, v: '#51626a', marco: '#d9dcda' })))
          : i === otro || i === 0 && balcones ? (i ? ejes : [w.largo * 0.55, w.largo * 0.82]).flatMap(a => [0, 2.9].map(d => ({ a, w: 1.3, y: r + 1.1 + d, h: 1.1, v: '#51626a', marco: '#d9dcda' }))) : [])
        if (i !== balcones) return
        for (const a of ejes) {
          w.bloque(a - 1.6, a + 1.6, r + 2.72, r + 2.95, 0, 0.98, B)
          for (const h of [0.35, 0.65, 0.95]) { w.bloque(a - 1.6, a + 1.6, r + 2.9 + h, r + 2.97 + h, 0.88, 0.95, '#fafaf8'); for (const s of [-1.57, 1.57]) w.bloque(a + s - 0.03, a + s + 0.03, r + 2.9 + h, r + 2.97 + h, 0, 0.92, '#fafaf8') }
          for (const s of [-1.57, 0, 1.57]) w.bloque(a + s - 0.03, a + s + 0.03, r + 2.95, r + 3.9, 0.85, 0.89, '#fafaf8')
        }
      })
      techo(q, c, e, sube, { tipo: 2, lado: eje, vuelo: 0.75, color: ROJA, canto: ALERO, muro: B })
    }
    ala([15.6, 23.3, -36.4, -12], 1, 3, 1.55, 1)
    ala([2.8, 8.6, -37.2, -12], 1, 3, 1.25, 1)
    ala([8.65, 15.55, -37.1, -31], 0, 2, 1.15, 0)
    // Terraza interior de barro con la alberca chica
    q.losa('liso', planta(8.6, 15.6, -31, -11.9), r + 0.05, '#a67c69')
    alberca(m, new THREE.Shape().absellipse(0, 0, 1.6, 3.4, 0, Math.PI * 2) as THREE.Shape, r + 0.07, '#ece7dd', 12.6, -21)
    for (const z of [-15, -28]) mata(m, 14.6, r + 0.5, z, 0.6, 0.7)
  }, y0)
}

// ── San Miguelito ─────────────────────────────────────────────────

function sanMiguelito(t: Taller) {
  const OCRE = '#b8996b', TABIQUE = '#a88567', BARRO = '#926a59', PIEDRA = '#8a7a6c', TRONCO = '#6b6248', VIGA = '#5a4a35', NEGRO = '#2e2620', C = '#b88f80'
  const tejado = { color: BARRO, canto: VIGA, lima: '#82604f', vuelo: 0.6, vigas: 0.95 }
  t.aparte(1180.3, -2377.8, 357, q => {
    const m = q.liso, y = 0.45
    const muros = (c: [number, number, number, number], alto: number, color: string, h: (i: number, L: number) => Hueco[]) => lados(planta(...c)).forEach((l, i) => {
      const w = q.lienzo('liso', l)
      pano(q, l, -3, alto, color, h(i, w.largo), { marco: NEGRO })
      q.lienzo('tosco', l).bloque(-0.05, w.largo + 0.05, -3, y + 0.55, 0, 0.09, PIEDRA)
    })
    const ventana = (a: number, w = 1.5): Hueco => ({ a, w, y: y + 1, h: 1.5, v: '#4a4a48', hojas: [3, 3] })
    // Cuerpo del frente: media crujía es el pórtico de entrada
    muros([-10, 11.2, -17.8, -13.6], 3.5, OCRE, (i, L) => i === 0 ? [{ a: 13.3, w: 1.9, y, h: 2.4, v: '#57422f', hojas: [2, 3] }, { a: 11, w: 1.8, y: y + 0.6, h: 1.8, v: '#56636a', hojas: [1, 1] }, { a: 17.4, w: 4, y: y + 0.6, h: 1.8, v: '#56636a', hojas: [2, 1] }] : i === 2 ? [] : [ventana(L / 2, 1.2)])
    lados(planta(-10, 0, -13.7, -11.1)).forEach((l, i) => i < 2 || i === 3 ? pano(q, l, -3, 3.5, TABIQUE, i ? [] : [ventana(2.6), ventana(7.2)], { marco: NEGRO }) : 0)
    q.losa('liso', planta(0, 11.2, -13.6, -11.1), y, '#a5735a')
    techo(q, [-10, 11.2, -17.8, -11.1], 3.5, 1.25, { tipo: 2, muro: OCRE, ...tejado })
    q.lienzo('tosco', [[0, 11.1], [11.2, 11.1]]).bloque(0, 11.2, -3, y - 0.02, -0.4, 0, PIEDRA)
    // Columna gruesa de tronco sobre base de barro, pilares de tabique y tres escalones
    m.prisma(0.5, 10, y, y + 0.7, 3.4, -11.6, '#98705c', 0.36).prisma(0.27, 9, y + 0.7, 3.35, 3.4, -11.6, TRONCO, 0.23)
    for (const x of [0.35, 7.4, 10.85]) m.caja(0.62, 0.62, -1, 3.35, x, -11.5, '#9c7560').caja(0.74, 0.74, 3, 3.18, x, -11.5, '#866251')
    m.caja(11.2, 0.24, 3.18, 3.42, 5.6, -11.5, VIGA)
    for (const i of rango(3)) m.caja(3.2, 1.15 - i * 0.36, -2, y - 0.3 + i * 0.15, 5.4, -10.53 - i * 0.18, '#4a4542')
    // Arcángeles de cantera con farol, sobre pedestal
    for (const [x, s] of [[2.2, 3], [8.6, 5]]) {
      q.cantera.caja(0.95, 0.95, -2, 0.75, x, -10.5, C).caja(1.1, 1.1, 0.75, 0.88, x, -10.5, C)
      for (const g of santo(1.75, s)) q.cantera.add(g, C, x, 0.88, -10.5)
      for (const k of [-1, 1]) q.cantera.add(new THREE.ShapeGeometry(new THREE.Shape([[0.08, 0.9], [0.62, 1.75], [0.72, 1.2], [0.5, 0.55], [0.1, 0.5]].map(p => new THREE.Vector2(p[0] * k, p[1])))), C, x, 0.88, -10.68)
      m.prisma(0.1, 6, 1.5, 1.8, x + 0.42, -10.2, '#e8cf94').add(new THREE.ConeGeometry(0.15, 0.14, 6), NEGRO, x + 0.42, 1.87, -10.2)
    }
    // Cuerpo alto del centro, con la torrecilla sobre el tejado
    muros([-10, 11.2, -24.1, -17.8], 4.7, TABIQUE, (i, L) => i === 1 || i === 3 ? [ventana(L / 2, 1.8)] : i === 2 ? [ventana(18.8)] : [])
    techo(q, [-10, 11.2, -24.1, -17.8], 4.7, 1.2, { tipo: 2, muro: TABIQUE, ...tejado })
    m.caja(1.3, 1.3, 4.8, 7, 6.6, -20.2, OCRE)
    for (const l of lados(planta(5.95, 7.25, -20.85, -19.55))) planos(q.lienzo('liso', l), NEGRO, 0.04, [[0.4, 0.9, 6, 6.6]])
    techo(q, [5.95, 7.25, -20.85, -19.55], 7, 0.5, { tipo: 4, color: BARRO, canto: VIGA, vuelo: 0.3 })
    // Ala del poniente, a cuatro aguas, y crujía de atrás
    muros([11.2, 22.2, -29.4, -19], 4.1, OCRE, (i, L) => i === 3 ? [] : reparte(0.6, L - 0.6, 3).map(a => ({ ...ventana(a, 1.7), y: y + 1.5 })))
    techo(q, [11.2, 22.2, -29.4, -19], 4.1, 1.7, { tipo: 4, ...tejado })
    muros([-5.7, 11.15, -29.3, -24.1], 3.5, OCRE, (i, L) => i === 2 ? reparte(0.6, L - 0.6, 4).map(a => ({ ...ventana(a, 1.2), y: y + 1.6 })) : [])
    techo(q, [-5.7, 11.15, -29.3, -24.1], 3.5, 0.95, { tipo: 1, lado: 2, muro: OCRE, ...tejado, vuelo: 0.5 })
    // Terraza abierta bajo su propio techo, con pretil de piedra y mosaico
    terraza(q, planta(-10, 0, -11.1, 0), y, 3.5, '#a5735a', PIEDRA, 'tosco')
    const r = azar(850), COL = ['#3f7f8c', '#d8a53c', '#b5452f', '#e9e2d0', '#4f7a4a']
    lados(planta(-10, 0, -11.1, 0)).forEach((l, i) => {
      if (i === 2) return
      const w = q.lienzo('liso', l), a1 = i === 1 ? 8.6 : w.largo, a0 = 0
      q.lienzo('tosco', l).bloque(a0, a1, y, y + 0.55, -0.35, 0, PIEDRA)
      w.bloque(a0, a1, y + 0.55, y + 0.95, -0.35, 0, TABIQUE).bloque(a0, a1, y + 0.95, y + 1.04, -0.4, 0.05, '#98705c')
      const celdas = rango(Math.floor((a1 - a0) / 0.24)).flatMap(j => [0, 1].map(k => ({ c: Math.floor(r() * 5), q: [a0 + 0.03 + j * 0.24, a0 + 0.24 + j * 0.24, y + 0.58 + k * 0.18, y + 0.74 + k * 0.18] as [number, number, number, number] })))
      COL.forEach((c, k) => planos(w, c, 0.035, celdas.filter(e => e.c === k).map(e => e.q)))
    })
    for (const [x, z] of [[-9.6, -0.4], [-5, -0.4], [-0.4, -0.4], [-9.6, -5.6], [-0.4, -5.6], [-9.6, -10.6], [-0.4, -10.6]]) m.prisma(0.2, 8, y, 3.3, x, z, TRONCO, 0.16)
    for (const z of [-0.4, -10.6]) m.caja(10, 0.24, 3.12, 3.36, -5, z, VIGA)
    for (const x of [-9.6, -0.4]) m.caja(0.24, 10.4, 3.1, 3.34, x, -5.5, VIGA)
    techo(q, [-10, 0, -11.05, 0], 3.4, 1.9, { tipo: 4, ...tejado })
    m.prisma(1.15, 12, y, y + 0.95, -8, -8.9, TABIQUE).cupula(1.1, y + 0.95, 0.95, -8, -8.9, '#4f8a93', 12).prisma(0.17, 7, y + 1.6, 3.6, -8, -9.5, '#98705c').caja(0.6, 0.12, y + 1, y + 1.5, -8, -7.82, NEGRO)
    for (const [x, z] of [[-3, -2.6], [-6.8, -2.8], [-3, -6.4], [-6.4, -5.8]]) { m.caja(1.1, 1.1, y + 0.7, y + 0.77, x, z, '#8a5a38').prisma(0.08, 5, y, y + 0.7, x, z, NEGRO); for (const s of [-0.85, 0.85]) m.caja(0.45, 0.45, y, y + 0.48, x + s, z, '#955f52') }
    // Anuncio guinda, liso, asomando atrás a la izquierda
    for (const x of [-4.6, -1.9]) m.caja(0.16, 0.16, 3, 8.6, x, -27.6, NEGRO)
    m.caja(3.8, 0.22, 6.6, 8.6, -3.25, -27.6, '#603642')
  }, t.suelo(1175, -2388.9))
}

// ── Mansión Solís ─────────────────────────────────────────────────

/** Galerías de arcos rebajados: muro calado al frente, corredor y puertas al fondo. */
function galerias(t: Taller, l: Lado, y0: number, piso: number, pisos: number, n: number, fondo: number) {
  const m = t.lienzo('liso', l), L = m.largo, w = L / n, H = y0 + piso * pisos
  pano(t, l, y0 - 2, H + 0.3, '#f3efe6', reparte(0, L, n).flatMap(a => rango(pisos).map(j => ({ a, w: w - 0.55, y: y0 + j * piso + 0.05, h: piso - 0.65, arco: 0.7, v: '' }))), { g: 0.4 })
  m.bloque(0, L, y0 - 2, H, -fondo - 0.3, -fondo, '#e6d6ba')
  for (const j of rango(pisos)) {
    const y = y0 + j * piso
    m.bloque(0, L, y - 0.2, y, -fondo, -0.38, '#cbbba4').bloque(0, L, y - 0.12, y + 0.04, 0, 0.1, '#8f7d74')
    planos(m, '#4a3a30', -fondo + 0.04, reparte(0, L, n).map(a => [a - 0.6, a + 0.6, y, y + 2.4]))
    if (j) baranda(m, 0.1, L - 0.1, y, -0.2, HIERRO, 1, 0.2)
  }
  m.bloque(0, L, H - 0.2, H, -fondo, -0.38, '#cbbba4')
}
function solis(t: Taller) {
  const K = '#ead9bd', C = '#8f7d74', V = '#3d4a55', AZUL = '#34465a', piso = 3.72, H = piso * 5
  t.aparte(1811, -512, 12, q => {
    const m = q.liso, corre = (l: Lienzo, y: number, a0 = 0, a1 = l.largo) => l.bloque(a0 - 0.12, a1 + 0.12, y - 0.3, y, 0, 0.28, C).bloque(a0 - 0.05, a1 + 0.05, y - 0.5, y - 0.3, 0, 0.14, C)
    const comun = (y1: number, cada = 4.6) => (_: number, L: number): Hueco[] => L < 4 ? [] : reparte(0.4, L - 0.4, Math.round(L / cada)).flatMap(a => rango(Math.floor((y1 + 0.1) / piso)).map(j => ({ a, w: 1.5, y: j * piso + 1.1, h: 1.7, v: V, marco: '#f1ece2', hojas: [2, 2] as [number, number] })))
    // Cuerpo ochavado de tres pisos, a la izquierda
    const p3 = 4.2, A = enZ([0, -12.2], [0, -2.4], [2.4, 0], [7.8, 0], [10.2, -2.4], [10.2, -12.2]), T = p3 * 3
    lados(A).forEach(l => {
      const w = q.lienzo('liso', l), L = w.largo, n = L > 8 ? 2 : 1
      if (l[0][1] > 12 && l[1][1] > 12) return
      const an = L > 8 ? 3.4 : L - 1.1, ejes = reparte(0, L, n)
      pano(q, l, -3, T + 0.1, K, ejes.flatMap(a => rango(3).map(j => ({ a, w: an, y: j * p3 + 0.75, h: 2.75, v: V, marco: '#f6f4ee', hojas: [an > 3 ? 6 : 3, 4] as [number, number] }))))
      for (const j of rango(3)) {
        corre(w, (j + 1) * p3)
        for (const a of ejes) { w.bloque(a - an / 2 - 0.25, a + an / 2 + 0.25, j * p3 + 3.5, j * p3 + 3.68, 0, 0.16, C).bloque(a - an / 2 - 0.2, a + an / 2 + 0.2, j * p3 + 0.02, j * p3 + 0.2, 0, 0.4, C); balaustres(w, a - an / 2 - 0.1, a + an / 2 + 0.1, j * p3 + 0.2, 0.22, C, 0.85) }
      }
      balaustres(w, 0.1, L - 0.1, T + 0.1, -0.2, C, 1)
    })
    q.losa('liso', A, T, '#b39a88')
    const inc = (z: number) => T + 3.2 - z * 0.06
    for (const x of [1, 3.7, 6.5, 9.2]) { m.caja(0.24, 0.24, T, inc(-2.4), x, -2.4, '#efe6d3'); viga(m, [x, inc(-1.6), -1.6], [x, inc(-12), -12], 0.2, 0.3, '#efe6d3') }
    caras(m, '#77604f', [[0.6, -1.7], [9.6, -1.7], [9.6, -12], [0.6, -1.7], [9.6, -12], [0.6, -12]].flatMap(([x, z]) => [x, inc(z) + 0.2, z]))
    for (const i of rango(9)) { const z = -1.9 - i * 1.2; viga(m, [0.6, inc(z) + 0.26, z], [9.6, inc(z) + 0.26, z], 0.1, 0.1, '#efe6d3') }
    // Bloque de cinco niveles; el muro del centro va casi liso
    const M = enZ([-0.4, -12.2], [10.2, -12.2], [10.2, -11.2], [19, -11.2], [19, -15], [25.1, -15], [20.8, -32], [20.8, -33.5], [-0.75, -33.5]), centro = cual(M, [14.6, 11.2]), delante = cual(M, [5, 12.2])
    volumen(q, M, -3, H, K, (i, L) => i === centro ? [{ a: L - 2.4, w: 1.2, y: 1.6, h: 7, arco: 0.6, v: '#2a2f3c', marco: '#4b4038', hojas: [2, 7] }]
      : i === delante ? [3, 7.6].map(a => ({ a, w: 1.8, y: 16, h: 1.9, v: V, marco: '#f1ece2' })) : comun(H)(i, L), { pretil: 0.9, corona: C, techo: '#cdbfa8' })
    for (const l of lados(M)) if (Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) > 4) { const w = q.lienzo('liso', l); corre(w, H + 0.1); if (w.largo > 10) w.bloque(0, w.largo, piso * 3 - 0.12, piso * 3 + 0.12, 0, 0.12, C) }
    const c = q.lienzo('liso', lados(M)[centro]), a = c.largo - 2.4
    for (const s of [-0.8, 0.8]) c.bloque(a + s - 0.2, a + s + 0.2, 1.4, 8, 0, 0.18, C)
    c.pon(new THREE.RingGeometry(0.6, 1, 12, 1, 0, Math.PI), C, a, 8, 0.19).bloque(a - 1.1, a + 1.1, 1.2, 1.42, 0, 0.3, C)
    corre(c, 9.6, 0, c.largo); c.bloque(0.9, 5.3, 10.5, 11.2, 0, 0.1, '#5b4a40')
    // Cuerpo de la derecha: hueco cuadrado con balcón y franja de vidrio; remata como torre
    const R = enZ([19, -7.8], [27, -7.8], [25.1, -15], [19, -15]), fr = cual(R, [23, 7.8]), X = 21.2
    volumen(q, R, -3, X - 0.7, K, (i, L) => i === fr ? [{ a: 3, w: 4.4, y: 7, h: 4, v: '#48404a' }, { a: 3, w: 2.6, y: 0, h: 3.4, arco: 1.1, v: '#3a2f29', marco: '#2b2624', hojas: [2, 3] }, { a: 7.1, w: 1, y: 0.8, h: 19, v: AZUL }] : i === (fr + 1) % 4 ? comun(H)(i, L) : [], { pretil: 0.7, corona: C, techo: '#cdbfa8' })
    const d = q.lienzo('liso', lados(R)[fr])
    for (const [a0, a1, y0, y1] of [[0.3, 0.85, 6.5, 11.5], [5.15, 5.7, 6.5, 11.5], [0.3, 5.7, 11, 11.6]]) d.bloque(a0, a1, y0, y1, 0, 0.24, C)
    d.bloque(0.1, 5.9, 6.4, 6.7, 0, 0.75, C); balaustres(d, 0.2, 5.8, 6.7, 0.55, C, 1)
    for (const i of rango(7)) { const g = Math.PI * i / 6; d.pon(new THREE.PlaneGeometry(2.1, 0.08).translate(1.05, 0, 0).rotateZ(g), '#e7dfd0', 3, 8.6, -0.16) }
    for (const r of [1.1, 2.05]) d.pon(new THREE.RingGeometry(r - 0.08, r, 18, 1, 0, Math.PI), '#e7dfd0', 3, 8.6, -0.155)
    corre(d, X)
    // Cúpula de gajos azul gris sobre tambor con óculos dorados
    const [cx, cz] = [11.2, -20.5], y = H + 2.5
    m.prisma(3.5, 16, H - 0.1, y, cx, cz, '#4a566a', 3.3).prisma(3.6, 16, y - 0.2, y, cx, cz, C).cupula(3, y, 2.9, cx, cz, '#5d6a80', 16)
    for (const i of rango(8)) { const g = i * Math.PI / 4; m.add(new THREE.TorusGeometry(3, 0.09, 4, 8, Math.PI / 2).scale(1, 2.9 / 3, 1), '#7d8aa0', cx, y, cz, g); m.add(new THREE.TorusGeometry(0.6, 0.1, 5, 12), '#bda26a', cx + Math.sin(g) * 3.4, H + 1.35, cz + Math.cos(g) * 3.4, g); m.add(new THREE.CircleGeometry(0.55, 12), '#232b3a', cx + Math.sin(g) * 3.45, H + 1.35, cz + Math.cos(g) * 3.45, g) }
    m.prisma(0.35, 8, y + 2.8, y + 3.3, cx, cz, C).prisma(0.05, 5, y + 3.3, y + 5.6, cx, cz, HIERRO, 0.02)
    // Patio: tres pisos de galerías al norte y al sur, tres arcos altos al fondo
    const N = enZ([-0.75, -33.5], [20.8, -33.5], [20.8, -45.16], [11, -44.3], [0.2, -43.4]), G3 = 3.72 * 3, galN = cual(N, [15.9, 44.7])
    volumen(q, N, -3, G3, K, (i, L, l) => i === galN || l[0][1] < 34 && l[1][1] < 34 ? null : L > 11.5 && l[0][0] > 15 ? [] : comun(G3)(i, L), { pretil: 0.8, corona: C, techo: '#b39a88' })
    const O = enZ([0.2, -43.4], [11, -44.3], [9.7, -55.2], [0.3, -54.4]), alto = cual(O, [10.35, 49.7])
    volumen(q, O, -3, G3, K, (i, L) => i === alto ? null : comun(G3)(i, L), { pretil: 0.8, corona: C, techo: '#cdbfa8' })
    galerias(q, lados(N)[galN], 0.1, 3.72, 3, 3, 2.4)
    const arcos = lados(O)[alto], ar = q.lienzo('liso', arcos)
    pano(q, arcos, -2, G3 + 0.8, '#efece4', reparte(0.4, ar.largo - 0.4, 3).map(s => ({ a: s, w: 2.5, y: 0.1, h: 8, arco: 1.25, v: '#3a3532' })), { g: 0.5 })
    for (const s of reparte(0.4, ar.largo - 0.4, 3)) { ar.pon(new THREE.RingGeometry(1.25, 1.6, 14, 1, 0, Math.PI), '#2c2a2b', s, 6.85, 0.04); for (const k of [-1.42, 1.42]) ar.bloque(s + k - 0.16, s + k + 0.16, 0.1, 6.85, 0, 0.12, '#2c2a2b') }
    ar.bloque(0, ar.largo, 9, 9.35, 0, 0.2, '#2c2a2b')
    const S = enZ([0.3, -54.4], [9.7, -55.2], [30, -60.6], [28.8, -71.4], [-0.8, -66.3]), galS = cual(S, [19.8, 57.9])
    volumen(q, S, -3, H, K, (i, L) => i === galS ? null : comun(H)(i, L), { pretil: 0.9, corona: C, techo: '#cdbfa8' })
    galerias(q, lados(S)[galS], 0.1, 3.72, 3, 6, 2.2)
    const gs = lados(S)[galS]
    pano(q, gs, G3 + 0.4, H + 0.9, K, reparte(0.4, 20.6, 5).flatMap(s => [3, 4].map(j => ({ a: s, w: 1.7, y: j * piso + 1.1, h: 1.7, v: V, marco: '#f1ece2' }))))
    for (const l of lados(S)) corre(q.lienzo('liso', l), H + 0.1)
    // Torre forrada de follaje, con huecos cuadrados
    const E = planta(20.85, 28.1, -45.2, -35.7)
    volumen(q, E, -3, 16, '#526b51', (i, L) => reparte(0.8, L - 0.8, 2).flatMap(s => rango(4).map(j => ({ a: s, w: 1.6, y: 1.6 + j * 3.6, h: 1.6, v: V, marco: '#e9e2d2' }))), { pretil: 0.7, techo: '#cdbfa8' })
    const az = azar(77)
    lados(E).forEach(l => { const w = q.lienzo('liso', l); for (const i of rango(13)) { const s = 0.5 + az() * (w.largo - 1), h = 0.6 + Math.floor(az() * 5) * 3.6 + az() * 0.7, [x, z] = w.en(s, 0.05); mata(m, x, h, z, 1, 0.75, i % 3 ? '#56714f' : '#658058') } })
    // La alberca en forma de guitarra
    q.losa('liso', enZ([11, -44.3], [28.1, -45.8], [30, -60.6], [9.7, -55.2]), 0.12, '#d9cbb4')
    const g = new THREE.Shape().moveTo(-0.9, 0.45).bezierCurveTo(-1.6, 1.9, -3, 1.5, -3.5, 1.35).bezierCurveTo(-4.6, 2.6, -7.2, 2.3, -7.2, 0).bezierCurveTo(-7.2, -2.3, -4.6, -2.6, -3.5, -1.35).bezierCurveTo(-3, -1.5, -1.6, -1.9, -0.9, -0.45).lineTo(3.6, -0.45).lineTo(3.8, -0.8).lineTo(5.6, -0.65).lineTo(5.6, 0.65).lineTo(3.8, 0.8).lineTo(3.6, 0.45).closePath() as THREE.Shape
    alberca(m, new THREE.Shape(g.getPoints(8).map(p => p.multiplyScalar(0.72))), 0.15, '#f0e8d8', 14.7, -50.6, 1.45)
    for (const [x, z] of [[12.2, -46], [11.4, -54.2], [17.4, -46.2], [17.6, -55.8]]) cipres(q, x, -z, 8, 0.1)
    // Reja del acceso entre los dos cuerpos
    const j = q.lienzo('liso', [[10.3, 7.4], [18.9, 7.4]]), pc = 4.6
    j.bloque(0, 2.9, -2, 0.7, -0.2, 0.05, K).bloque(6.3, j.largo, -2, 0.7, -0.2, 0.05, K)
    baranda(j, 0, 2.9, 0.7, -0.08, HIERRO, 1.8, 0.15); baranda(j, 6.3, j.largo, 0.7, -0.08, HIERRO, 1.8, 0.15); baranda(j, 3.1, 6.1, 0, -0.08, HIERRO, 2.6, 0.13)
    for (const s of [2.95, 6.25]) j.bloque(s - 0.12, s + 0.12, -2, 2.8, -0.2, 0.05, HIERRO)
    for (const r of [1.6, 1.1, 0.6]) j.pon(new THREE.TorusGeometry(r, 0.05, 4, 14, Math.PI), HIERRO, pc, 2.7, -0.08)
    q.losa('liso', enZ([10.3, -7.4], [18.9, -7.4], [18.9, -11.2], [10.3, -11.2]), 0.08, '#c9bba6')
    for (const s of [0.9, 7.9]) { j.pon(new THREE.CylinderGeometry(0.55, 0.36, 0.9, 10), '#e9e0cf', s, 0.5, -1.2); mata(m, ...((e): P3 => [e[0], 1.25, e[1]])(j.en(s, -1.2)), 0.55, 0.6) }
  }, t.suelo(1800, -516) + 0.15)
}

// ── Villa Montaña ─────────────────────────────────────────────────

const OXIDO = '#91564b', CREMA = '#d2bd9a', ROSADA = '#b39a8a', LADRILLO = '#987060', MADERA = '#3a2a20'
function chimenea(t: Taller, x: number, z: number, y0: number, y1: number, w = 0.75) {
  const m = t.liso
  m.caja(w, w, y0, y1 - 0.5, x, z, LADRILLO).caja(w + 0.18, w + 0.18, y1 - 0.6, y1 - 0.48, x, z, '#855f50').caja(w + 0.22, w + 0.22, y1 - 0.12, y1, x, z, '#855f50').caja(w * 0.55, w * 0.55, y1 - 0.5, y1 - 0.1, x, z, '#3b2c26')
  for (const s of [-1, 1]) for (const r of [-1, 1]) m.caja(0.15, 0.15, y1 - 0.5, y1 - 0.1, x + s * w * 0.42, z + r * w * 0.42, LADRILLO)
}
type Casita = {
  x: number; n: number; w: number; d: number; rumbo: number; alto: number; color: string; techo: 0 | 1 | 2 | 4; lado?: number; sube?: number
  chimeneas?: [number, number, number][]; /** piso sobre el punto más alto del terreno */ dy?: number; /** lados sin vanos */ ciegos?: number[]; mas?: (q: Taller, hondo: number) => void; frente?: Hueco[]
}
/** Una casita sobre su plataforma: zócalo de piedra hasta el terreno, vanos de madera oscura y teja. */
function casita(t: Taller, c: Casita) {
  const g = (90 - c.rumbo) * Math.PI / 180, esquinas = [-1, 1].flatMap(a => [-1, 1].map(b => t.suelo(c.x + Math.cos(g) * c.d / 2 * a - Math.sin(g) * c.w / 2 * b, c.n + Math.sin(g) * c.d / 2 * a + Math.cos(g) * c.w / 2 * b)))
  const y = Math.max(...esquinas) + (c.dy ?? -0.45), hondo = y - Math.min(...esquinas) + 1.5, r: [number, number, number, number] = [-c.w / 2, c.w / 2, -c.d / 2, c.d / 2]
  t.aparte(c.x, c.n, c.rumbo, q => {
    const dos = c.alto > 5
    lados(planta(...r)).forEach((l, i) => {
      const w = q.lienzo('liso', l), L = w.largo, n = Math.max(1, Math.round(L / 4.2)), ejes = reparte(0.3, L - 0.3, n)
      const hs: Hueco[] = c.ciegos?.includes(i) ? [] : i === 0 && c.frente ? c.frente : ejes.flatMap((a, j) => {
        const puerta = i === 0 && j === n >> 1
        return [puerta ? { a, w: 1.3, y: 0.1, h: 2.3, arco: 0.35, v: '#5a3d2a', marco: MADERA } : { a, w: 1.4, y: 1, h: 1.35, marco: MADERA, hojas: [2, 2] as [number, number] }, ...dos ? [{ a, w: 1.2, y: 3.9, h: 1.4, marco: MADERA, hojas: [2, 2] as [number, number] }] : []]
      })
      pano(q, l, -hondo, c.alto + (c.techo ? 0 : 0.9), c.color, hs)
      q.lienzo('tosco', l).bloque(-0.06, L + 0.06, -hondo, i ? 0.55 : 0.08, 0, 0.1, ROSADA)
      // Puertas con marco de ladrillo y ventanas con repisa
      for (const h of hs) if (h.y < 0.3 && h.w < 2) { for (const s of [-1, 1]) w.bloque(h.a + s * (h.w / 2 + 0.14) - 0.14, h.a + s * (h.w / 2 + 0.14) + 0.14, 0.05, h.y + h.h + 0.25, 0, 0.09, LADRILLO); w.bloque(h.a - h.w / 2, h.a + h.w / 2, h.y + h.h, h.y + h.h + 0.25, 0, 0.09, LADRILLO) } else if (h.w < 2) w.bloque(h.a - h.w / 2 - 0.12, h.a + h.w / 2 + 0.12, h.y - 0.12, h.y, 0, 0.12, LADRILLO)
      if (!c.techo) { w.bloque(-0.03, L + 0.03, c.alto + 0.9, c.alto + 1, -0.4, 0.05, LADRILLO); baranda(w, 0.1, L - 0.1, c.alto + 1, -0.18, HIERRO, 0.35, 0.3) }
    })
    if (c.techo) techo(q, r, c.alto, c.sube ?? 1.3, { tipo: c.techo, lado: c.lado, muro: c.color, vigas: 1.6 })
    else { q.losa('liso', planta(...r), c.alto, '#a67c69'); for (const s of [-1, 1]) { q.liso.prisma(0.28, 8, c.alto, c.alto + 0.6, s * (c.w / 2 - 1), c.d / 2 - 1, '#98705c', 0.4); mata(q.liso, s * (c.w / 2 - 1), c.alto + 1, c.d / 2 - 1, 0.55, 0.6) } }
    for (const [x, z, h] of c.chimeneas ?? []) chimenea(q, x, z, 0, h)
    c.mas?.(q, hondo)
  }, y)
}
function villa(t: Taller) {
  // Casitas sobre Patzimba, escalonadas con la calle
  const P = { rumbo: 271, d: 8.2, x: -346.7 }
  casita(t, { ...P, n: -2436, w: 9.6, x: -345.6, alto: 5.9, color: CREMA, techo: 2, sube: 1.2, chimeneas: [[3, -2.4, 8.8]] })
  casita(t, { ...P, n: -2447.2, w: 11, alto: 3.5, color: OXIDO, techo: 1, lado: 2, sube: 0.6, chimeneas: [[-4.4, 2.6, 7.4]], ciegos: [1, 3],
    frente: [{ a: 8.6, w: 1.3, y: 0.1, h: 2.2, v: '#5a3d2a', marco: MADERA }, { a: 5.5, w: 1.1, y: 1, h: 1.7, arco: 0.55, v: '#69403a' }],
    mas: q => {
      // Remate mixtilíneo y arco de ladrillo del nicho
      const f = q.lienzo('liso', lados(planta(-5.5, 5.5, -4.1, 4.1))[0]), s = new THREE.Shape().moveTo(0, 3.4).lineTo(11, 3.4).lineTo(11, 4.4).lineTo(9.6, 4.4).quadraticCurveTo(9, 4.4, 8.8, 5).quadraticCurveTo(7.6, 5, 7.2, 5.6).quadraticCurveTo(5.5, 6.7, 3.8, 5.6).quadraticCurveTo(3.4, 5, 2.2, 5).quadraticCurveTo(2, 4.4, 1.4, 4.4).lineTo(0, 4.4).closePath() as THREE.Shape
      f.pon(new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false, curveSegments: 5 }), OXIDO, 0, 0, -0.36)
      f.pon(new THREE.RingGeometry(0.55, 0.8, 12, 1, 0, Math.PI), LADRILLO, 5.5, 2.15, 0.04).bloque(4.7, 6.3, 0.85, 1, 0, 0.2, LADRILLO)
    } })
  casita(t, { ...P, n: -2460, w: 12, alto: 5.8, color: OXIDO, techo: 2, chimeneas: [[-3.5, -2, 8.9], [4, 1.8, 8.5]] })
  casita(t, { ...P, n: -2476.5, w: 13, d: 14, x: -344, alto: 5.6, color: CREMA, techo: 0, chimeneas: [[4.6, -5, 8.4]] })
  casita(t, { ...P, n: -2491, w: 13.6, d: 21.5, x: -340.4, alto: 5.4, color: OXIDO, techo: 2, lado: 1, sube: 1.9, chimeneas: [[-3, 5, 9], [3.4, -6, 8.6]] })
  casita(t, { ...P, n: -2503.8, w: 9.6, x: -347, alto: 3.4, color: CREMA, techo: 2, chimeneas: [[0, -2.2, 6.4]] })
  casita(t, { ...P, n: -2514.8, w: 11.4, x: -347.2, alto: 5.6, color: OXIDO, techo: 4, sube: 1.5, chimeneas: [[3.6, 0, 8.7]] })
  // Pabellón de dos niveles con la planta alta abierta
  casita(t, { x: -333, n: -2450, w: 13, d: 15, rumbo: 0, alto: 3, color: ROSADA, techo: 0, dy: -0.9, ciegos: [2], chimeneas: [[-5, -5, 9]], mas: (q, hondo) => {
    const L = lados(planta(-6.5, 6.5, -7.5, 7.5))
    for (const l of L) { const w = q.lienzo('tosco', l); w.bloque(0, 1.1, -hondo, 3, 0, 0.14, ROSADA).bloque(w.largo - 1.1, w.largo, -hondo, 3, 0, 0.14, ROSADA) }
    for (const x of [-6, -2, 2, 6]) for (const z of [-7, -2.3, 2.3, 7]) if (Math.abs(x) > 5 || Math.abs(z) > 5) q.liso.prisma(0.2, 8, 3, 6.4, x, z, '#c9a88f', 0.17).caja(0.5, 0.5, 6.2, 6.45, x, z, MADERA)
    volumen(q, planta(-5.2, 1.5, -6.6, 0), 3, 6.3, OXIDO, (i, W) => i > 1 ? [] : [{ a: W / 2, w: 2.4, y: 3.1, h: 2.3, marco: MADERA }], { pretil: 0, techo: '' })
    techo(q, [-6.5, 6.5, -7.5, 7.5], 6.4, 2.3, { tipo: 4, vigas: 1.2 })
    for (const i of rango(9)) mata(q.liso, 6.3 - (i % 3) * 0.7, i * 0.75 - 0.6, 7.6 - (i % 2) * 0.1, 0.8, 0.7, i % 2 ? '#5f7d48' : '#4f6e3e')
  } })
  casita(t, { x: -319.5, n: -2445.8, w: 15, d: 8, rumbo: 91, alto: 3.3, color: OXIDO, techo: 2, chimeneas: [[-4, -2.6, 6], [5, 2, 5.6]] })
  // Comedor con ventanales de herrería y terraza hacia la vista del centro
  casita(t, { x: -321.2, n: -2489, w: 14.6, d: 13, rumbo: 0, alto: 4, color: OXIDO, techo: 2, sube: 1.7, dy: -1.3, ciegos: [2, 3], chimeneas: [[-5.5, -3, 7.8]],
    frente: reparte(0.6, 14, 4).map(a => ({ a, w: 2.7, y: 0.1, h: 3, v: '#5a666a', marco: '#26221f', hojas: [3, 3] as [number, number] })), mas: (q, hondo) => {
      const T = planta(-7.3, 7.3, 6.5, 14), L = lados(T)
      terraza(q, T, 0.02, hondo + 1.2, '#a67c69', OXIDO)
      for (const x of [-7, -3.5, 0, 3.5, 7]) q.cantera.prisma(0.22, 10, 0, 3.3, x, 8.6, ROSADA, 0.19).caja(0.6, 0.6, 3.2, 3.4, x, 8.6, ROSADA).caja(0.6, 0.6, 0, 0.25, x, 8.6, ROSADA)
      techo(q, [-7.3, 7.3, 6.5, 8.9], 3.4, 0.7, { tipo: 1, lado: 0, vuelo: 0.4, vigas: 1.3 })
      L.forEach((l, i) => { if (i === 2) return; const w = q.lienzo('liso', l); w.bloque(0, w.largo, 0, 0.8, -0.3, 0.02, OXIDO).bloque(-0.04, w.largo + 0.04, 0.8, 0.88, -0.36, 0.06, LADRILLO) })
      for (const [x, z] of [[-5, 11.6], [-1.7, 12], [1.7, 11.5], [5, 12]]) { q.liso.prisma(0.6, 10, 0.72, 0.78, x, z, '#5b7a62').prisma(0.07, 5, 0, 0.72, x, z, HIERRO); for (const s of [-1, 1]) q.liso.caja(0.45, 0.45, 0, 0.46, x + s * 0.95, z, '#5b7a62').caja(0.06, 0.45, 0.46, 0.95, x + s * 1.15, z, '#5b7a62') }
    } })
  casita(t, { x: -304.6, n: -2481, w: 10.4, d: 8.4, rumbo: 355, alto: 5.7, color: CREMA, techo: 0, dy: -0.6, chimeneas: [[4, -3, 8.6]] })
  // Casitas del lado de Inchátiro
  const I = { rumbo: 88, x: -276.4, d: 6.9 }
  casita(t, { ...I, n: -2444.4, w: 9.8, alto: 3.6, color: OXIDO, techo: 2, chimeneas: [[3, -1.8, 6.4]] })
  casita(t, { ...I, n: -2455.4, w: 9.8, alto: 5.5, color: CREMA, techo: 2, chimeneas: [[-3, 1.6, 8.4]] })
  casita(t, { ...I, n: -2469.4, w: 12, x: -275.2, d: 5.8, alto: 5.5, color: OXIDO, techo: 1, lado: 0, sube: 1.1, chimeneas: [[4.4, -1.6, 8.4]] })
  casita(t, { ...I, n: -2482, w: 10.4, x: -275.4, d: 7, alto: 3.5, color: CREMA, techo: 2, chimeneas: [[-3.4, -1.6, 6.3]] })
  // Portal de la calle, andadores y patio de la fuente
  t.aparte(-350.4, -2468, 271, q => {
    for (const s of [-1.35, 1.35]) q.tosco.caja(0.6, 0.6, -1.5, 2.9, s, 0, ROSADA)
    pano(q, [[-1.65, 0], [1.65, 0]], 2.2, 3.7, OXIDO, [], { g: 0.4 })
    techo(q, [-1.7, 1.7, -0.6, 0.2], 3.7, 0.4, { tipo: 2, vuelo: 0.3, muro: OXIDO })
  })
  const F: Punto = [-296, -2462.5], EMP = '#a8978a', yf = Math.max(...[[-6, 0], [6, 0], [0, 6], [0, -6]].map(([a, b]) => t.suelo(F[0] + a, F[1] + b))) - 0.3
  andador(t, [[-351, -2468], [-336, -2467.4], [-318, -2465], [-302, -2462.8]], 2.4, EMP)
  andador(t, [[-296, -2468], [-295, -2478], [-297, -2492], [-300, -2499.5]], 2.2, EMP)
  andador(t, [[-290, -2463], [-280.5, -2463.8]], 2.2, EMP)
  andador(t, [[-312, -2464], [-311.5, -2452], [-311, -2438]], 2, EMP)
  const disco = (r: number): Punto[] => rango(20).map(i => [F[0] + Math.cos(i * Math.PI / 10) * r, F[1] + Math.sin(i * Math.PI / 10) * r])
  terraza(t, disco(6.4), yf, 4, EMP, ROSADA, 'tosco')
  t.cantera.prisma(2.2, 20, yf, yf + 0.55, F[0], -F[1], ROSADA).prisma(0.4, 8, yf + 0.5, yf + 1.3, F[0], -F[1], ROSADA, 0.3).prisma(0.35, 12, yf + 1.2, yf + 1.45, F[0], -F[1], ROSADA, 0.85)
  t.liso.add(new THREE.CircleGeometry(1.9, 20).rotateX(-Math.PI / 2), '#64807d', F[0], yf + 0.59, -F[1])
  for (const g of santo(1.5, 4)) t.cantera.add(g, ROSADA, F[0], yf + 1.45, -F[1])
  for (const [i, [x, n]] of disco(3.3).entries()) if (i % 5) mata(t.liso, x, yf + 0.25, -n, 0.62, 0.5, '#55733f')
  // Cruz de cantera labrada
  const [cx, cn] = [-287.5, -2471.5], yc = t.suelo(cx, cn)
  t.cantera.caja(1.5, 1.5, yc - 0.6, yc + 0.6, cx, -cn, ROSADA).caja(0.9, 0.9, yc + 0.6, yc + 1.1, cx, -cn, ROSADA).prisma(0.26, 8, yc + 1.1, yc + 4.3, cx, -cn, ROSADA, 0.2).caja(1.7, 0.36, yc + 3.3, yc + 3.65, cx, -cn, ROSADA)
  // Alberca con escalones de medio punto y piso ajedrezado, en el jardín del sur
  t.aparte(-303, -2510, 356, q => {
    terraza(q, planta(-12, 12, -7, 7), 0, 4, '#a67c69', ROSADA, 'tosco')
    const l = q.lienzo('liso', [[0, 0], [1, 0]]), pos: number[] = []
    for (const i of rango(24)) for (const j of rango(14)) if ((i + j) % 2) { const x = -12 + i, z = -7 + j; if (x < -9.6 || x > 8.4 || z < -5.5 || z > 4.4) pos.push(x, 0.07, z, x + 1, 0.07, z, x + 1, 0.07, z + 1, x, 0.07, z, x + 1, 0.07, z + 1, x, 0.07, z + 1) }
    caras(q.liso, '#9a958e', pos, true)
    alberca(q.liso, new THREE.Shape().moveTo(-8, -4).lineTo(8, -4).lineTo(8, 4).lineTo(-8, 4).lineTo(-8, 2).absarc(-8, 0, 2, Math.PI / 2, Math.PI * 1.5, false).closePath() as THREE.Shape, 0.09, '#d8cdbf')
    for (const r of [1.5, 1]) q.liso.add(new THREE.CircleGeometry(r, 10, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), '#8fc3c6', -8, 0.2 + (1.5 - r) * 0.08, 0)
    l.bloque(-12, 12, 0, 1.4, 6.6, 7, ROSADA)
    for (const x of [-6, -2, 2, 6]) q.liso.caja(0.7, 1.9, 0.05, 0.4, x, -5.7, '#efe6d6')
  }, Math.max(...planta(-12, 12, -7, 7).map(([x, n]) => t.suelo(-303 + x, -2510 + n))) + 0.25)
  // Jardín: pocos árboles, los que más se recuerdan
  for (const [x, n, h] of [[-327, -2461.5, 11], [-323.5, -2461, 12.5], [-289, -2456, 12], [-285.5, -2478, 11], [-316, -2500, 12], [-319.5, -2501, 10.5], [-288, -2497, 11.5]]) cipres(t, x, n, h)
  for (const [x, n, h] of [[-307, -2470, 9], [-288, -2448, 9.5], [-327, -2511, 10], [-283, -2512, 9]]) t.arbol(x, n, h, 1, undefined, true)
  for (const [x, n, h] of [[-301, -2446, 8], [-334, -2508, 9], [-283, -2494, 8.5], [-318, -2516, 8]]) t.arbol(x, n, h)
  // Agaves junto al andador
  for (const [x, n] of [[-309, -2461], [-300.5, -2473], [-292, -2474], [-292.5, -2487], [-305, -2459.5]]) { const y = t.suelo(x, n); for (const i of rango(8)) t.liso.add(new THREE.ConeGeometry(0.11, 1.05, 3, 1, true).translate(0, 0.5, 0).rotateZ(-0.35 - (i % 3) * 0.3), '#8fa58c', x, y, -n, i * 2.4) }
}

export const OBRAS: Obra[] = [
  { id: 'villa-montana', centro: [-313, -2478], haz: villa },
  { id: 'mansion-solis', centro: [1799, -530], haz: solis },
  { id: 'holiday-inn-morelia', centro: [3697, -1690], haz: holidayInn },
  { id: 'holiday-inn-express-morelia', centro: [4045, -1728], haz: express },
  { id: 'one-morelia-acueducto', centro: [3519.7, -696.4], haz: one },
  { id: 'hotel-horizon', centro: [4417, -1067], haz: horizon },
  { id: 'comfort-inn-morelia', centro: [-3476, -2408], haz: comfort },
  { id: 'san-miguelito', centro: [1176.8, -2393], haz: sanMiguelito },
]
