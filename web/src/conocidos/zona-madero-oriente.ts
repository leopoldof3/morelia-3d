import * as THREE from 'three'
import { azar } from '../datos'
import { CLARA, HIERRO, HUECO, OSCURA } from '../modelo'
import { lados, Lienzo, patio, type Punto } from '../palacios'
import { labrada, Talla, venera } from '../talla'
import type { Clase, Obra, Taller } from './taller'

/** Madero oriente y su entorno: Palacio Federal, Congreso, portería de San Francisco, las dos casas de Morelos, una casa neocolonial y la fuente de Villalongín. */
type Lado = [Punto, Punto]
type Hueco = { a: number; y: number; w: number; h: number; /** flecha del arco: 0 recto, w / 2 medio punto */ f?: number }
const MIEL = '#b9803c', NOGAL = '#5b3524', VIDRIO = '#5d6c74'
const v2 = (p: Punto[]) => p.map(q => new THREE.Vector2(...q)), forma = (p: Punto[]) => new THREE.Shape(v2(p))
const saca = (s: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 })
/** Como `saca`, sin la tapa trasera: para lo que va pegado al muro. */
function relieve(s: THREE.Shape, depth: number) {
  const g = saca(s, depth), p = g.attributes.position, u = g.attributes.uv, pos: number[] = [], uv: number[] = []
  for (let i = 0; i < p.count; i += 3) if (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) > 1e-4) for (const j of [i, i + 1, i + 2]) { pos.push(p.getX(j), p.getY(j), p.getZ(j)); uv.push(u.getX(j), u.getY(j)) }
  const b = new THREE.BufferGeometry()
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  b.computeVertexNormals()
  return b
}
/** Torno de aristas vivas, para que el sillar no se estire en los quiebres. */
const vivo = (p: Punto[], n: number) => { const g = torno(p, n).toNonIndexed(); g.computeVertexNormals(); return g }
const torno = (p: Punto[], n = 10) => new THREE.LatheGeometry(v2(p), n)
const rango = (n: number) => Array.from({ length: n }, (_, i) => i)

// ---------- piezas comunes ----------

/** Contorno de un vano centrado, de la base izquierda a la derecha; `e` lo ensancha. */
function contorno({ w, h, f = 0 }: Hueco, e = 0): Punto[] {
  const r = w / 2
  if (!f) return [[-r - e, 0], [-r - e, h + e], [r + e, h + e], [r + e, 0]]
  const R = (r * r + f * f) / (2 * f), abre = Math.asin(Math.min(1, r / R)), n = f > r * 0.7 ? 9 : 4, y = h - R
  return [[-r - e, 0], ...rango(n + 1).map(i => { const g = -abre + 2 * abre * i / n; return [Math.sin(g) * (R + e), y + Math.cos(g) * (R + e)] as Punto }), [r + e, 0]]
}
/** Canto del hueco, de la profundidad 0 a -g. */
function derrame(p: Punto[], g: number, abierto = false) {
  const pos: number[] = []
  p.forEach(([x, y], i) => { if (abierto && i === p.length - 1) return; const [u, v] = p[(i + 1) % p.length]; pos.push(x, y, 0, u, v, 0, u, v, -g, x, y, 0, u, v, -g, x, y, -g) })
  const b = new THREE.BufferGeometry()
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  b.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  b.computeVertexNormals()
  return b
}
/** Muro con sus huecos de verdad; detrás de ellos va un fondo en sombra. */
function muro(t: Taller, k: Clase, lado: Lado, y0: number, y1: number, huecos: Hueco[], color: string, o: { hondo?: number; derrames?: string; a0?: number; a1?: number; sinFondo?: boolean } = {}) {
  const l = t.lienzo(k, lado), c = t.lienzo('cantera', lado), a0 = o.a0 ?? 0, a1 = o.a1 ?? l.largo, g = o.hondo ?? 0.35, s = forma([[a0, 0], [a1, 0], [a1, y1 - y0], [a0, y1 - y0]])
  for (const h of huecos) {
    s.holes.push(new THREE.Path(v2(contorno(h).map(([x, y]) => [x + h.a, y + h.y - y0]))))
    c.pon(derrame(contorno(h), g), o.derrames ?? CLARA, h.a, h.y, 0)
  }
  l.pon(new THREE.ShapeGeometry(s), color, 0, y0, 0)
  if (huecos.length && !o.sinFondo) c.pon(new THREE.PlaneGeometry(a1 - a0, y1 - y0), HUECO, (a0 + a1) / 2, (y0 + y1) / 2, -g - 0.05)
}
/** Bloque pegado al muro: sin la cara de atrás, que nadie ve. */
function placa(l: Lienzo, a0: number, a1: number, y0: number, y1: number, f0: number, f1: number, color: string) {
  const g = new THREE.BoxGeometry(a1 - a0, y1 - y0, f1 - f0)
  g.setIndex([...g.index!.array].slice(0, 30))
  l.pon(g, color, (a0 + a1) / 2, (y0 + y1) / 2, (f0 + f1) / 2)
}
/** Cornisa corta de vano, con perfil sencillo. `y` es el canto de arriba. */
function repisa(l: Lienzo, a0: number, a1: number, y: number, alto: number, vuelo: number, color: string) {
  l.pon(saca(forma([[0, 0], [vuelo * 0.4, alto * 0.15], [vuelo * 0.55, alto * 0.5], [vuelo, alto * 0.6], [vuelo, alto], [0, alto]]), a1 - a0).rotateY(-Math.PI / 2), color, a1, y - alto, 0)
}
/** Marco de una pieza alrededor del hueco. */
function marco(l: Lienzo, h: Hueco, ancho: number, vuelo: number, color: string, f = 0) {
  const s = forma([...contorno(h, ancho), ...contorno(h).reverse()])
  l.pon(relieve(s, vuelo), color, h.a, h.y, f)
}
/** Puerta o ventana de madera con vidrios, metida en el muro. `solido` es la parte de abajo sin vidrio. */
function hojas(t: Taller, lado: Lado, h: Hueco, o: { madera?: string; hondo?: number; solido?: number; travesanos?: number[]; vidrio?: string; ciega?: boolean } = {}) {
  const l = t.lienzo('cantera', lado), f = -(o.hondo ?? 0.3), m = o.madera ?? MIEL, g = 0.12, y1 = h.y + h.h - (h.f ?? 0), r = h.w / 2, s = new THREE.ShapeGeometry(forma(contorno(h)))
  if (o.ciega) {
    const uv = s.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / h.w + 0.5, uv.getY(i) / h.h)
    l.pon(labrada(s, Talla.puerta), m, h.a, h.y, f)
    return
  }
  t.lienzo('vidrio', lado).pon(s, o.vidrio ?? VIDRIO, h.a, h.y, f)
  if (o.solido) placa(l, h.a - r, h.a + r, h.y, h.y + h.h * o.solido, f, f + 0.05, m)
  for (const q of [-1, 1]) placa(l, h.a + q * (r - g / 2) - g / 2, h.a + q * (r - g / 2) + g / 2, h.y, y1, f, f + 0.08, m)
  placa(l, h.a - g * 0.7, h.a + g * 0.7, h.y, h.y + h.h - 0.03, f, f + 0.09, m)
  for (const q of o.travesanos ?? [0.74]) placa(l, h.a - r, h.a + r, h.y + h.h * q, h.y + h.h * q + g, f, f + 0.08, m)
}
/** Herrería en una sola pieza de caras planas: barrotes, dos largueros y, si se pide, rombos entre ellos. */
function herreria(w: number, h: number, paso: number, rombos = false) {
  const pos: number[] = [], n = Math.max(2, Math.round(w / paso)), p = w / n, e = 0.02
  const raya = (x0: number, y0: number, x1: number, y1: number, g = e) => {
    const L = Math.hypot(x1 - x0, y1 - y0), u = -(y1 - y0) / L * g, v = (x1 - x0) / L * g
    pos.push(x0 - u, y0 - v, 0, x1 - u, y1 - v, 0, x1 + u, y1 + v, 0, x0 - u, y0 - v, 0, x1 + u, y1 + v, 0, x0 + u, y0 + v, 0)
  }
  raya(-w / 2, h - 0.03, w / 2, h - 0.03, 0.035); raya(-w / 2, 0.05, w / 2, 0.05, 0.025)
  for (let i = 0; i <= n; i++) raya(-w / 2 + i * p, 0, -w / 2 + i * p, h)
  if (rombos) for (let i = 0; i < n; i++) for (const [y0, y1] of [[0.06, 0.5], [0.5, 0.94]]) {
    const x = -w / 2 + (i + 0.5) * p, a = h * y0, b = h * y1, c = (a + b) / 2
    raya(x, a, x + p / 2, c); raya(x + p / 2, c, x, b); raya(x, b, x - p / 2, c); raya(x - p / 2, c, x, a)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  return g
}
/** Balcón de losa de cantera y herrería por los tres lados. */
function balcon(l: Lienzo, a: number, w: number, y: number, o: { vuelo?: number; piedra?: string; rombos?: boolean; paso?: number; alto?: number; losa?: number } = {}) {
  const v = o.vuelo ?? 0.7, k = o.piedra ?? CLARA, h = o.alto ?? 1, g = o.losa ?? 0.2, paso = o.paso ?? 0.2
  l.bloque(a - w / 2, a + w / 2, y - g, y, 0, v, k).bloque(a - w / 2 + 0.12, a + w / 2 - 0.12, y - g - 0.16, y - g, 0, v * 0.7, k)
  l.pon(herreria(w - 0.08, h, paso, o.rombos), HIERRO, a, y, v - 0.05)
  for (const s of [-1, 1]) l.pon(herreria(v - 0.05, h, paso, o.rombos).rotateY(Math.PI / 2), HIERRO, a + s * (w / 2 - 0.04), y, v / 2 - 0.02)
}
/** Farol de ménsula, de forja y vidrio. */
function farol(l: Lienzo, a: number, y: number) {
  l.pon(new THREE.TorusGeometry(0.42, 0.03, 4, 8, Math.PI).rotateY(Math.PI / 2), HIERRO, a, y, 0.45).bloque(a - 0.03, a + 0.03, y - 0.7, y + 0.1, 0, 0.05, HIERRO)
  l.pon(new THREE.CylinderGeometry(0.2, 0.12, 0.45, 6), '#efe3c4', a, y - 0.38, 0.87).pon(new THREE.ConeGeometry(0.25, 0.22, 6), HIERRO, a, y - 0.06, 0.87).pon(new THREE.CylinderGeometry(0.13, 0.05, 0.1, 6), HIERRO, a, y - 0.65, 0.87)
}
/** Toldo tendido sobre un vano, con su faldón. */
function toldo(t: Taller, lado: Lado, a: number, w: number, y: number, cae: number, vuelo: number, color: string, f = 0.12) {
  const l = t.lienzo('liso', lado), L = Math.hypot(cae, vuelo)
  l.pon(new THREE.BoxGeometry(w, 0.03, L).rotateX(Math.atan2(cae, vuelo)), color, a, y - cae / 2, f + vuelo / 2)
  l.bloque(a - w / 2, a + w / 2, y - cae - 0.2, y - cae, f + vuelo - 0.015, f + vuelo + 0.015, color)
}
/** Escurre el agua de la azotea: canal de cantera y tubo. */
const canon = (l: Lienzo, a: number, y: number, color = OSCURA, largo = 1) => l.pon(new THREE.CylinderGeometry(0.07, 0.15, largo, 6).rotateX(Math.PI / 2 - 0.08), color, a, y, largo / 2)
/** Frontón triangular con su moldura y el tímpano hundido. */
function fronton(l: Lienzo, a: number, w: number, y: number, alto: number, vuelo: number, color: string, f = 0) {
  const r = w / 2, g = Math.min(0.32, alto * 0.3), s = forma([[-r, 0], [r, 0], [0, alto]])
  s.holes.push(new THREE.Path(v2([[-r + g * 2.4, g], [0, alto - g * 1.2], [r - g * 2.4, g]])))
  l.pon(saca(s, vuelo), color, a, y, f).pon(new THREE.ShapeGeometry(forma([[-r + 0.1, 0], [r - 0.1, 0], [0, alto - 0.05]])), color, a, y, f + vuelo * 0.35)
}
/** Remate de copa sobre dado. */
function copa(l: Lienzo, a: number, y: number, h: number, f: number, color = CLARA) {
  l.bloque(a - h * 0.2, a + h * 0.2, y, y + h * 0.12, f - h * 0.2, f + h * 0.2, color)
  l.pon(torno([[h * 0.12, h * 0.1], [h * 0.08, h * 0.3], [h * 0.3, h * 0.55], [h * 0.32, h * 0.74], [h * 0.2, h * 0.8], [h * 0.24, h * 0.9], [0, h]], 9), color, a, y, f)
}
/** Muro ciego de lados que no dan a la calle, con su pretil. */
function ciego(t: Taller, k: Clase, lado: Lado, y0: number, y1: number, color: string, pretil = 0.7) {
  const l = t.lienzo(k, lado)
  l.bloque(0, l.largo, y0 - 3, y1 + pretil, -0.4, 0, color)
}
/** Interior de un patio visto desde arriba: muros, vanos oscuros y piso. */
function patioLiso(t: Taller, anillo: Punto[], y0: number, y1: number, color: string, pisos: number[], paso = 3.2, piso = '#b9aa9c') {
  for (const l of lados(anillo, true)) {
    const m = t.lienzo('liso', l), c = t.lienzo('cantera', l), n = Math.max(1, Math.round(m.largo / paso))
    m.bloque(0, m.largo, y0 - 1, y1, -0.4, 0, color)
    for (const y of pisos) { for (const i of rango(n)) c.bloque((i + 0.5) * m.largo / n - 0.55, (i + 0.5) * m.largo / n + 0.55, y, y + 2.5, 0, 0.05, HUECO); if (y > y0 + 1) c.bloque(0, m.largo, y - 0.25, y, 0, 0.5, CLARA) }
  }
  t.losa('cantera', anillo, y0, piso)
}

// ---------- Palacio Federal ----------

const FEDERAL: Punto[] = [[442.5, 141.7], [441, 76.9], [445.4, 76.8], [445.3, 71.1], [450.7, 71], [450.8, 56.9], [515, 55.6], [515.9, 102.2], [483, 102.8], [483, 101.7], [463.6, 102.2], [464.3, 129.6], [467, 129.6], [467.3, 142.7], [460.1, 142.9], [460.1, 141.3]]
const PATIOS_FEDERAL: Punto[][] = [[[451.3, 73.5], [451.5, 85.5], [474, 85], [473.8, 73.1]], [[487.4, 66.2], [487.6, 79.4], [505.1, 79.1], [504.9, 65.9]], [[487.6, 89.5], [487.7, 94.9], [508.8, 94.5], [508.7, 89.1]], [[452.4, 123.2], [452.7, 137], [459.2, 136.9], [458.9, 123.1]], [[451.5, 98.5], [451.6, 110.2], [458.8, 110.2], [458.8, 98.5]]]
const PIEDRA = '#d3c6b7', LABRADA = '#e2d7c9', SOMBRA = '#b9ac9d'
/** Copete de dos ondas con concha, sobre ménsulas: el sello de las ventanas del Palacio Federal. */
function ondas(l: Lienzo, a: number, w: number, y: number, alto: number, color: string) {
  const r = w / 2, n = 10, onda = (x: number) => { const u = Math.abs(x) / r; return alto * (0.3 + 0.62 * Math.pow(Math.max(0, 1 - u * u), 0.75) - 0.3 * Math.exp(-((u / 0.16) ** 2))) }
  const arriba = rango(n + 1).map(i => { const x = r - w * i / n; return [x, onda(x)] as Punto })
  l.pon(relieve(forma([[-r, 0], [r, 0], ...arriba]), 0.16), color, a, y, 0)
  // La moldura vuela más que el tímpano
  l.pon(relieve(forma([...arriba, ...[...arriba].reverse().map(([x, q]) => [x * 0.96, Math.max(0, q - alto * 0.2)] as Punto)]), 0.42), color, a, y, 0)
  l.pon(venera(r * 0.3), color, a, y + alto * 0.62, 0.45)
  l.labra(Talla.concha, a - r * 0.55, a + r * 0.55, y + 0.02, y + alto * 0.5, 0.175, color, 2)
}
function federal(t: Taller) {
  const [sur, este] = [5, 6].map(i => lados(FEDERAL)[i]), b = 5, E = b + 6.2, H = b + 12.2, Z = b + 1.5
  // De poniente a oriente: ventana, puerta, ventana, ocho ventanas, ventana, puerta, ventana
  const reparto = (tramos: string, L: number) => {
    const m: Record<string, number> = { v: 5.7, p: 6.4, j: 3.55 }, total = [...tramos].reduce((s, q) => s + m[q], 0), k = (L - 2.4) / total
    let x = 1.2
    return [...tramos].map((q, i) => { const w = m[q] * k, r = { q, a: x + w / 2, x0: x, x1: x + w, i }; x += w; return r })
  }
  for (const [lado, tramos] of [[sur, 'vpvjjjjjjjjvpv'], [este, 'vjjjpjjjv']] as [Lado, string][]) {
    const l = t.lienzo('cantera', lado), L = l.largo, r = reparto(tramos, L)
    const abajo = r.map(({ q, a }): Hueco => q === 'p' ? { a, y: Math.min(b + 0.5, t.suelo(...puntoDe(lado, a)) + 0.12), w: 2.1, h: 4.6, f: 0.25 } : { a, y: Z + 0.15, w: 1.2, h: 2.9, f: 0.16 })
    const arriba = r.map(({ q, a }): Hueco => ({ a, y: E + 0.12, w: q === 'p' ? 1.55 : 1.2, h: q === 'p' ? 3.75 : 3, f: q === 'p' ? 0.6 : 0.2 }))
    muro(t, 'cantera', lado, b - 3, H, [...abajo, ...arriba], PIEDRA, { derrames: LABRADA })
    // Zócalo cortado en las puertas
    const cortes = [0, ...r.filter(q => q.q === 'p').flatMap(q => [q.a - 1.45, q.a + 1.45]), L]
    for (let i = 0; i < cortes.length; i += 2) l.bloque(cortes[i], cortes[i + 1], b - 3, Z - 0.18, 0, 0.24, SOMBRA).moldura(cortes[i], cortes[i + 1], Z, 0.2, 0.32, 0, LABRADA)
    l.moldura(-0.2, L + 0.2, E, 0.55, 0.42, 0, LABRADA).bloque(0, L, E - 1.05, E - 0.95, 0, 0.1, LABRADA)
    l.friso(0, L, H - 1.25, H - 0.75, 0.06, LABRADA).bloque(0, L, H - 1.42, H - 1.27, 0, 0.14, LABRADA).bloque(0, L, H - 0.72, H - 0.55, 0, 0.2, SOMBRA).cornisa(H + 0.12, 0.38, 0.7, LABRADA)
    for (const h of abajo) {
      const puerta = h.w > 2
      marco(l, h, puerta ? 0.42 : 0.2, 0.16, LABRADA)
      if (puerta) { hojas(t, lado, h, { madera: '#6a3524', solido: 0.72, travesanos: [0.72, 0.86] }); l.pon(labrada(new THREE.BoxGeometry(0.4, 0.7, 0.3), Talla.hojas), LABRADA, h.a, h.y + h.h + 0.35, 0.15); farol(l, h.a - 1.9, b + 4.2); farol(l, h.a + 1.9, b + 4.2); continue }
      hojas(t, lado, h, { solido: 0.28, travesanos: [0.76] })
      for (const s of [-1, 1]) l.labra(Talla.hojas, h.a + s * 0.95 - 0.12, h.a + s * 0.95 + 0.12, h.y, h.y + 3.3, 0.05, LABRADA, 0.5, 6)
      const y = h.y + 3.35
      l.labra(Talla.friso, h.a - 0.85, h.a + 0.85, y - 0.25, y + 0.1, 0.17, LABRADA, 4)
      repisa(l, h.a - 1.2, h.a + 1.2, y + 0.35, 0.24, 0.36, LABRADA)
      l.pon(new THREE.ShapeGeometry(forma([[-1.1, 0], [1.1, 0], [0.5, 0.2], [0, 0.48], [-0.5, 0.2]])), LABRADA, h.a, y + 0.35, 0.2).pon(venera(0.27), LABRADA, h.a, y + 0.38, 0.24)
      repisa(l, h.a - 1.15, h.a + 1.15, h.y, 0.2, 0.36, LABRADA)
    }
    for (const h of arriba) {
      const puerta = h.w > 1.5, w = puerta ? 3.2 : 2.5, y = h.y + h.h
      marco(l, h, 0.24, 0.2, LABRADA)
      hojas(t, lado, h, { solido: 0.2, travesanos: [puerta ? 0.66 : 0.74] })
      balcon(l, h.a, puerta ? 3.9 : 2.3, E + 0.1, { vuelo: puerta ? 0.95 : 0.72, piedra: LABRADA, rombos: true, paso: 0.35 })
      for (const s of [-1, 1]) { const c = h.a + s * (h.w / 2 + 0.42); l.labra(Talla.hojas, c - 0.13, c + 0.13, h.y, y - 0.1, 0.05, LABRADA, 0.5, 6).pon(labrada(new THREE.BoxGeometry(0.3, 0.75, 0.34), Talla.hojas, 0.5, 1), LABRADA, c, y + 0.2, 0.17) }
      l.labra(Talla.friso, h.a - h.w / 2 - 0.25, h.a + h.w / 2 + 0.25, y + 0.26, y + 0.56, 0.12, LABRADA, 4)
      ondas(l, h.a, w, y + 0.58, puerta ? 1.05 : 0.88, LABRADA)
    }
    // Pilastras estriadas: sencillas entre ventanas y dobles en los extremos y junto a las puertas
    const pila = (a: number, w = 0.56) => {
      placa(l, a - w / 2 - 0.08, a + w / 2 + 0.08, b - 3, Z - 0.1, 0.2, 0.46, SOMBRA)
      for (const [y0, y1, dado] of [[Z, E - 1.05, 0.3], [E, H - 1.42, 1.15]]) {
        placa(l, a - w / 2 - 0.09, a + w / 2 + 0.09, y0, y0 + dado, 0, 0.42, LABRADA); placa(l, a - w / 2, a + w / 2, y0 + dado, y1 - 0.6, 0, 0.3, LABRADA)
        l.labra(Talla.estrias, a - w * 0.45, a + w * 0.45, y0 + dado + 0.05, y1 - 0.65, 0.315, LABRADA, 5)
        l.pon(labrada(new THREE.BoxGeometry(w + 0.12, 0.55, 0.42), Talla.hojas, 0.8, 0.8), LABRADA, a, y1 - 0.32, 0.21)
      }
      l.labra(Talla.escudo, a - 0.3, a + 0.3, H - 1.25, H - 0.75, 0.1, LABRADA)
    }
    r.forEach((q, i) => {
      const doble = i === 0 || q.q !== 'j' || r[i - 1].q !== 'j'
      if (doble) { pila(q.x0 + 0.35); if (i) pila(q.x0 - 0.42) } else pila(q.x0)
    })
    pila(r[r.length - 1].x1 - 0.35)
    for (const q of r) if (q.q === 'p') fronton(l, q.a, q.x1 - q.x0 + 0.9, H + 0.1, 1.75, 0.75, LABRADA, -0.1)
    if (lado === sur) rematePalacio(t, l, L / 2, H + 0.1)
    else { farol(l, 1.4, b + 4.4); farol(l, 14, b + 4) }
  }
  // Esquina ochavada con una pilastra por cara; las cornisas la doblan y encima van el casquete y la copa
  const [ex, ey] = FEDERAL[6], ox = ex - 0.55, oz = -(ey + 0.55)
  const ochavo = (r: number, y0: number, y1: number, color: string) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 8).rotateY(Math.PI / 8).toNonIndexed(); g.computeVertexNormals(); t.cantera.add(g, color, ox, (y0 + y1) / 2, oz) }
  ochavo(1.16, b - 3, Z - 0.18, SOMBRA); ochavo(1.24, Z - 0.18, Z, LABRADA)
  ochavo(0.95, Z, E - 1.05, PIEDRA); ochavo(1.06, E - 1.05, E - 0.4, LABRADA); ochavo(1.34, E - 0.4, E + 0.02, LABRADA)
  ochavo(0.95, E + 0.02, H - 1.42, PIEDRA); ochavo(1.1, H - 1.42, H - 0.3, LABRADA); ochavo(1.62, H - 0.3, H + 0.14, LABRADA)
  for (const [y0, y1, dado] of [[Z, E - 1.05, 0.3], [E + 0.02, H - 1.42, 1.15]]) for (const q of [0, Math.PI / 4, Math.PI / 2]) {
    const pieza = (g: THREE.BufferGeometry, y: number, d: number) => t.cantera.add(g, LABRADA, ox + Math.sin(q) * d, y, oz + Math.cos(q) * d, q)
    pieza(new THREE.BoxGeometry(0.62, dado, 0.3), y0 + dado / 2, 0.88); pieza(new THREE.BoxGeometry(0.46, y1 - y0 - dado - 0.55, 0.2), (y0 + dado + y1 - 0.55) / 2, 0.88)
    pieza(labrada(new THREE.PlaneGeometry(0.4, y1 - y0 - dado - 0.65), Talla.estrias, 4, 1), (y0 + dado + y1 - 0.55) / 2, 0.995); pieza(labrada(new THREE.BoxGeometry(0.56, 0.55, 0.34), Talla.hojas, 0.8, 0.8), y1 - 0.28, 0.9)
  }
  const cx = ex - 1.35, cz = -(ey + 1.35)
  t.cantera.cupula(1.85, H + 0.1, 1.35, cx, cz, PIEDRA, 18).caja(1, 1, H + 1.1, H + 2.25, cx, cz, LABRADA).caja(1.25, 1.25, H + 2.25, H + 2.42, cx, cz, SOMBRA)
  t.cantera.add(torno([[0.2, 0], [0.16, 0.18], [0.5, 0.5], [0.5, 0.64], [0, 0.72]]), LABRADA, cx, H + 2.42, cz)
  // Escalón del poniente: el pedazo que asoma delante de Las Monjas, con su puerta sobre la escalinata del templo y su balcón
  const oeste = lados(FEDERAL)[4], o = t.lienzo('cantera', oeste), O = o.largo, O0 = O - 4.6, eje = O - 2.25, umbral = Math.max(b + 0.9, t.suelo(449.5, 58.8) + 0.75)
  const puerta: Hueco = { a: eje, y: umbral, w: 1.45, h: 3.3, f: 0.2 }, alta: Hueco = { a: eje, y: E + 0.12, w: 1.2, h: 3, f: 0.2 }
  t.lienzo('cantera', oeste).bloque(0, O0, b - 3, H + 0.2, -0.4, 0, SOMBRA)
  muro(t, 'cantera', oeste, b - 3, H, [puerta, alta], PIEDRA, { derrames: LABRADA, a0: O0 })
  marco(o, puerta, 0.3, 0.16, LABRADA); hojas(t, oeste, puerta, { madera: '#6a3524', ciega: true }); repisa(o, eje - 1.3, eje + 1.3, umbral + 4, 0.24, 0.36, LABRADA)
  o.pon(new THREE.ShapeGeometry(forma([[-1.1, 0], [1.1, 0], [0.5, 0.2], [0, 0.48], [-0.5, 0.2]])), LABRADA, eje, umbral + 4, 0.2)
  marco(o, alta, 0.24, 0.2, LABRADA); hojas(t, oeste, alta, { solido: 0.2, travesanos: [0.74] }); balcon(o, eje, 2.3, E + 0.1, { vuelo: 0.72, piedra: LABRADA, rombos: true, paso: 0.35 }); ondas(o, eje, 2.5, E + 3.7, 0.88, LABRADA)
  o.moldura(O0, O + 0.2, E, 0.55, 0.42, 0, LABRADA).friso(O0, O, H - 1.25, H - 0.75, 0.06, LABRADA).bloque(O0, O, H - 1.42, H - 1.27, 0, 0.14, LABRADA).bloque(O0, O, H - 0.72, H - 0.55, 0, 0.2, SOMBRA).moldura(O0, O + 0.7, H + 0.12, 0.65, 0.7, 0, LABRADA)
  for (const [y0, y1] of [[b - 3, E - 1.05], [E, H - 1.42]]) { placa(o, O - 0.62, O - 0.06, y0, y1 - 0.55, 0, 0.3, LABRADA); o.labra(Talla.estrias, O - 0.59, O - 0.09, Math.max(y0, Z) + 0.4, y1 - 0.6, 0.315, LABRADA, 5).pon(labrada(new THREE.BoxGeometry(0.68, 0.55, 0.42), Talla.hojas, 0.8, 0.8), LABRADA, O - 0.34, y1 - 0.28, 0.21) }
  // Resto del conjunto: el antiguo convento, sobrio
  lados(FEDERAL).forEach((l, i) => { if (i < 4 || i > 6) ciego(t, 'cantera', l, b, H - 0.3, SOMBRA, 0.5) })
  t.losa('cantera', FEDERAL, H - 0.25, '#a86a58', PATIOS_FEDERAL)
  PATIOS_FEDERAL.forEach((p, i) => i === 2 ? (patioLiso(t, p, b + 7, H - 0.2, PIEDRA, [b + 8]), 0) : patioLiso(t, p, b + 0.4, H - 0.2, PIEDRA, [b + 0.5, E + 0.2]))
}
/** Punto de la ciudad sobre un lado, a la distancia `a` de su arranque. */
function puntoDe([p, q]: Lado, a: number): Punto { const k = a / Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k] }
/** Cartela entre roleos, medallón y mástil de celosía. */
function rematePalacio(t: Taller, l: Lienzo, a: number, y: number) {
  l.pon(saca(forma([[-3.2, 0], [3.2, 0], [3.15, 0.55], [2.5, 1.15], [2.45, 1.75], [1.5, 1.85], [0.85, 2.35], [0.8, 3], [0.4, 3.35], [-0.4, 3.35], [-0.8, 3], [-0.85, 2.35], [-1.5, 1.85], [-2.45, 1.75], [-2.5, 1.15], [-3.15, 0.55]]), 0.9), PIEDRA, a, y, -0.55)
  l.moldura(a - 2.6, a + 2.6, y + 1.72, 0.26, 0.35, 0.35, LABRADA).bloque(a - 1.6, a + 1.6, y + 0.55, y + 1.1, 0.35, 0.4, MIEL).bloque(a - 1.75, a + 1.75, y + 0.42, y + 0.52, 0.35, 0.48, LABRADA).bloque(a - 1.75, a + 1.75, y + 1.13, y + 1.23, 0.35, 0.48, LABRADA)
  l.pon(new THREE.TorusGeometry(0.58, 0.12, 6, 18), LABRADA, a, y + 2.72, 0.38).labra(Talla.concha, a - 0.48, a + 0.48, y + 2.24, y + 3.2, 0.37, LABRADA)
  for (const s of [-1, 1]) l.labra(Talla.hojas, a + s * 2.75 - 0.4, a + s * 2.75 + 0.4, y + 0.1, y + 0.9, 0.36, LABRADA, 0.5, 0.5).labra(Talla.escudo, a + s * 2.05 - 0.25, a + s * 2.05 + 0.25, y + 0.45, y + 1.25, 0.36, LABRADA)
  l.pon(venera(0.34), LABRADA, a, y + 3.3, 0.2)
  const r = 0.3, alto = 12, tramo = 0.8, B = '#5c5f63'
  for (const [x, f] of [[-r, 0], [r, 0], [0, r * 1.7]]) l.pon(new THREE.BoxGeometry(0.06, alto, 0.06), B, a + x, y + alto / 2 - 0.4, f - 5)
  for (const i of rango(alto / tramo)) l.pon(new THREE.BoxGeometry(0.035, 1, 0.035).rotateZ(i % 2 ? 0.64 : -0.64), B, a, y - 0.4 + (i + 0.5) * tramo, -5).pon(new THREE.BoxGeometry(0.035, 0.95, 0.035).rotateZ(i % 2 ? -0.33 : 0.33).rotateY(1), B, a + 0.15, y - 0.4 + (i + 0.5) * tramo, -4.75)
}

// ---------- Congreso del Estado ----------

const CONGRESO: Punto[] = [[161.8, 63.3], [196, 62.8], [196.5, 99.9], [165.6, 100.3], [165.1, 69.2], [161.8, 69.2]]
const PATIO_CONGRESO: Punto[] = [[175, 72.9], [175.2, 86.9], [186.5, 86.8], [186.3, 72.7]]
/** Palacio del Poder Legislativo: porfiriano de franjas crema y cantera, con tres ventanales entre columnas. */
function congreso(t: Taller) {
  const K = '#ecdcc4', P = '#b3a08d', C = '#c0ad99', VERDE = '#1f5a4a', b = 4.85, Z = b + 1.25, E = b + 5.3, H = b + 10
  const [sur, este] = lados(CONGRESO), ejes = [2.6, 6.75, 9.9, 13.6, 17.1, 20.6, 24.3, 27.45, 31.6]
  /** Franjas de cantera entre a0 y a1 que se interrumpen en los vanos. */
  const franjas = (l: Lienzo, a0: number, a1: number, y0: number, y1: number, paso: number, salta: [number, number, number][]) => {
    for (let y = y0; y < y1 - 0.1; y += paso) {
      let x = a0
      for (const [c, r, hasta] of salta) if (y < hasta) { if (c - r > x + 0.05) l.bloque(x, c - r, y, y + paso * 0.5, 0, 0.07, P); x = c + r }
      if (a1 > x + 0.05) l.bloque(x, a1, y, y + paso * 0.5, 0, 0.07, P)
    }
  }
  const cierre = (l: Lienzo, a0: number, a1: number) => {
    l.moldura(a0, a1, E, 0.45, 0.4, 0, C).bloque(a0, a1, H - 0.75, H - 0.6, 0, 0.1, C).bloque(a0, a1, H - 0.6, H - 0.35, 0, 0.05, P).moldura(a0, a1, H, 0.42, 0.55, 0, C)
  }
  const barandal = (l: Lienzo, a0: number, a1: number) => {
    const n = Math.round((a1 - a0) / 0.34)
    l.bloque(a0, a1, H, H + 0.18, -0.4, 0, C).bloque(a0, a1, H + 0.85, H + 1, -0.4, 0.04, C)
    for (const i of rango(n)) l.pon(new THREE.CylinderGeometry(0.07, 0.1, 0.67, 5), C, a0 + (i + 0.5) * (a1 - a0) / n, H + 0.515, -0.2)
  }
  const jarron = (l: Lienzo, a: number, f = -0.2) => { l.bloque(a - 0.3, a + 0.3, H, H + 1.12, f - 0.3, f + 0.3, C); copa(l, a, H + 1.12, 0.8, f, C) }
  const ventana = (lado: Lado, a: number, op: { copete: 'fronton' | 'curvo' | ''; toldo?: boolean }) => {
    const l = t.lienzo('cantera', lado), h: Hueco = { a, y: E + 0.12, w: 1.2, h: 2.75 }
    marco(l, h, 0.3, 0.14, C); hojas(t, lado, h, { madera: NOGAL, solido: 0.25, travesanos: [0.72] })
    if (op.copete) {
      l.bloque(a - 0.95, a + 0.95, h.y + 3.05, h.y + 3.3, 0, 0.12, P).moldura(a - 1.2, a + 1.2, h.y + 3.5, 0.2, 0.36, 0, C)
      if (op.copete === 'fronton') fronton(l, a, 2.4, h.y + 3.5, 0.62, 0.32, C)
      else l.pon(saca(forma([[-1.1, 0], [1.1, 0], [0.75, 0.2], [0.35, 0.28], [0, 0.55], [-0.35, 0.28], [-0.75, 0.2]]), 0.22), C, a, h.y + 3.5, 0)
    }
    if (op.toldo) toldo(t, lado, a, 1.75, h.y + 2.95, 1.25, 1.05, VERDE)
    return h
  }
  // Frente a Madero: 1 + 2 + 3 + 2 + 1
  const l = t.lienzo('cantera', sur), L = l.largo, ancho = (i: number) => i === 0 || i === 8
  const bajos = ejes.map((a, i): Hueco => ({ a, y: i === 4 || !(i > 2 && i < 6) ? t.suelo(...puntoDe(sur, a)) + 0.12 : Z + 0.1, w: ancho(i) ? 1.5 : i === 4 ? 1.75 : 1.3, h: 0, f: i === 4 ? 0.87 : ancho(i) ? 0.75 : 0.65 })).map(h => ({ ...h, h: b + 4.35 - h.y }))
  const arcos = [3, 4, 5].map((i): Hueco => ({ a: ejes[i], y: E + 0.12, w: 1.75, h: 3.65, f: 0.87 }))
  const altos = ejes.flatMap((a, i) => i > 2 && i < 6 ? [] : [{ a, y: E + 0.12, w: 1.2, h: 2.75 } as Hueco])
  muro(t, 'liso', sur, b - 3, H, [...bajos, ...altos, ...arcos], K, { derrames: C })
  bajos.forEach((h, i) => { marco(l, h, 0.24, 0.12, C); hojas(t, sur, h, { madera: i === 4 ? '#5b4326' : '#8a5c2c', solido: i === 4 ? 0.75 : 0.4, travesanos: [0.72] }); if (ancho(i)) for (const s of [-0.45, 0, 0.45]) l.pon(new THREE.BoxGeometry(0.3, 0.7, 0.2).rotateZ(-s * 0.9), C, h.a + s * 1.35, b + 4.72 - Math.abs(s) * 0.45, 0.06) })
  // Zócalo cortado en las puertas
  let x = 0
  bajos.forEach((h, i) => { if (h.y < Z) { l.bloque(x, h.a - h.w / 2 - 0.24, b - 3, Z, 0, 0.18, P); x = h.a + h.w / 2 + 0.24 } else if (i === 8) return })
  l.bloque(x, L, b - 3, Z, 0, 0.18, P)
  const tramos: [number, number][] = [[0, 4.9], [11.75, 22.45], [L - 4.9, L]]
  const salto = (h: Hueco): [number, number, number] => [h.a, h.w / 2 + 0.24, h.y + h.h + 0.1]
  franjas(l, ...tramos[0], Z + 0.2, E - 0.5, 0.6, [salto(bajos[0])]); franjas(l, ...tramos[2], Z + 0.2, E - 0.5, 0.6, [salto(bajos[8])])
  franjas(l, ...tramos[1], Z + 0.2, E - 0.7, 0.6, bajos.slice(3, 6).map(salto))
  for (const [a0, a1, i] of [[0, 4.9, 0], [L - 4.9, L, 8]]) franjas(l, a0, a1, E + 0.15, H - 0.8, 0.46, [[ejes[i], 1.05, E + 4]])
  for (const a of [5.2, 11.4, 22.8, L - 5.2]) for (const s of [0]) franjas(l, a - 0.3 + s, a + 0.3, Z, H - 0.8, 0.5, [])
  // Paños de dos: impostas y pilastritas
  for (const [p, q] of [[1, 2], [6, 7]]) for (const a of [ejes[p] - 1.35, (ejes[p] + ejes[q]) / 2, ejes[q] + 1.35]) l.bloque(a - 0.28, a + 0.28, Z, b + 3.62, 0, 0.14, P).bloque(a - 0.38, a + 0.38, b + 3.62, b + 3.8, 0, 0.22, C)
  cierre(l, -0.2, L + 0.2)
  ejes.forEach((a, i) => { if (i < 3 || i > 5) { ventana(sur, a, { copete: ancho(i) ? 'fronton' : 'curvo', toldo: true }); if (ancho(i)) balcon(l, a, 2.7, E + 0.1, { piedra: C, rombos: true, paso: 0.25 }) } })
  for (const p of [1, 6]) balcon(l, (ejes[p] + ejes[p + 1]) / 2, 5.6, E + 0.1, { piedra: C, rombos: true, paso: 0.25 })
  // Cuerpo central: cuatro columnas sobre pedestales con ménsula y los tres ventanales
  const cols = [ejes[3] - 1.75, (ejes[3] + ejes[4]) / 2, (ejes[4] + ejes[5]) / 2, ejes[5] + 1.75]
  arcos.forEach(h => { marco(l, h, 0.26, 0.16, C); hojas(t, sur, h, { madera: NOGAL, solido: 0.2, travesanos: [0.72] }); toldo(t, sur, h.a, 2.2, h.y + 3.5, 1.7, 1.15, VERDE, 0.2); l.pon(herreria(2.55, 1, 0.25, true), HIERRO, h.a, E + 0.1, 0.62) })
  l.bloque(cols[0] - 0.45, cols[3] + 0.45, E - 0.12, E + 0.08, 0, 0.85, C)
  for (const a of cols) {
    l.pon(labrada(new THREE.BoxGeometry(0.5, 0.75, 0.6), Talla.hojas, 0.7, 0.7), C, a, E - 0.5, 0.3)
    l.bloque(a - 0.42, a + 0.42, E + 0.08, E + 1.15, 0, 0.8, C).columna(a, E + 1.15, H - 0.85, 0.24, 0.42, C).bloque(a - 0.4, a + 0.4, H - 0.85, H - 0.35, 0, 0.72, C).moldura(a - 0.5, a + 0.5, H, 0.42, 0.95, 0, C)
    jarron(l, a, 0.2)
  }
  for (const [p, q] of [[0.3, 4.9], [5.2, cols[0] - 0.4], [cols[0] + 0.3, cols[1] - 0.3], [cols[1] + 0.3, 17.1 - 1.3], [17.1 + 1.3, cols[2] - 0.3], [cols[2] + 0.3, cols[3] - 0.3], [cols[3] + 0.4, L - 5.2], [L - 4.9, L - 0.3]]) if (q - p > 0.4) barandal(l, p, q)
  for (const a of [0.3, 5.05, L - 5.05, L - 0.3]) jarron(l, a)
  // Escudo entre roleos y asta
  l.pon(saca(forma([[-1.9, 0], [1.9, 0], [1.75, 0.6], [1.2, 0.9], [0.95, 1.7], [0.45, 2.15], [-0.45, 2.15], [-0.95, 1.7], [-1.2, 0.9], [-1.75, 0.6]]), 0.45), C, 17.1, H, -0.35).labra(Talla.escudo, 17.1 - 0.85, 17.1 + 0.85, H + 0.25, H + 1.95, 0.115, P)
  l.pon(new THREE.CylinderGeometry(0.04, 0.07, 8.5, 6), HIERRO, 17.1, H + 4.2, -1.2)
  farol(l, 4.55, b + 4.4); farol(l, L - 4.55, b + 4.4)
  // Calle Pino Suárez: un eje de franjas y siete en aplanado liso
  const e = t.lienzo('cantera', este), M = e.largo, le = rango(7).map(i => 5.2 + (i + 0.55) * (M - 5.6) / 7), y7 = (a: number) => t.suelo(...puntoDe(este, a)) + 0.12
  const pisoBajo: Hueco[] = [{ a: 2.5, y: y7(2.5), w: 1.5, h: b + 4.35 - y7(2.5), f: 0.75 }, ...le.map(a => ({ a, y: y7(a), w: 1.35, h: b + 3.75 - y7(a), f: 0.28 }))]
  muro(t, 'liso', este, b - 3, H, [...pisoBajo, ...[2.5, ...le].map(a => ({ a, y: E + 0.12, w: 1.2, h: 2.75 }))], K, { derrames: C })
  pisoBajo.forEach((h, i) => { marco(e, h, 0.26, i ? 0.07 : 0.12, C); hojas(t, este, h, { madera: '#8a5c2c', solido: 0.4, travesanos: [0.72] }) })
  e.bloque(0, 1.4, b - 3, Z, 0, 0.18, P).bloque(3.6, 4.9, b - 3, Z, 0, 0.18, P)
  franjas(e, 0, 4.9, Z + 0.2, E - 0.5, 0.6, [salto(pisoBajo[0])]); franjas(e, 0, 4.9, E + 0.15, H - 0.8, 0.46, [[2.5, 1.05, E + 4]])
  ventana(este, 2.5, { copete: 'fronton' }); balcon(e, 2.5, 2.7, E + 0.1, { piedra: C, rombos: true, paso: 0.25 })
  for (const a of le) { ventana(este, a, { copete: '' }); balcon(e, a, 2, E + 0.1, { piedra: C, rombos: true, paso: 0.25, vuelo: 0.55 }) }
  cierre(e, -0.2, M); farol(e, 0.8, b + 4.4); barandal(e, 0.6, 4.6); jarron(e, 4.95)
  t.lienzo('liso', este).bloque(5.3, M, H, H + 0.6, -0.35, 0, K)
  lados(CONGRESO).slice(2).forEach(q => ciego(t, 'liso', q, b, H, K, 0.6))
  t.losa('cantera', CONGRESO, H - 0.05, '#a34f40', [PATIO_CONGRESO])
  patioLiso(t, PATIO_CONGRESO, b + 7.2, H, K, [])
  t.losa('muro', PATIO_CONGRESO, b + 8.2, '#c3cccf')
}

// ---------- Museo del Artesano ----------

const PORTERIA: Punto[] = [[402.8, -77.8], [362.2, -77.2], [361.5, -112], [402.2, -112.9]]
const CLAUSTRO: Punto[] = [[383.1, -84.4], [399.1, -84.7], [398.9, -93.6], [382.95, -93.3]]
/** Portería de San Francisco: cinco arcos hondos, ventanitas conopiales y un tramo ciego con balcón al sur. */
function porteria(t: Taller) {
  const K = '#b8ab9c', M = '#c6baab', S = '#9a8d80', b = 0.35, E = b + 6.1, H = b + 10, l0 = lados(PORTERIA), oeste = l0.find(([p, q]) => p[0] < 364 && q[0] < 364)!, l = t.lienzo('cantera', oeste), L = l.largo, F = 5.2
  const x0 = 0.6, paso = 5.2, arcos = rango(5).map((i): Hueco => ({ a: x0 + (i + 0.5) * paso, y: b, w: 3.75, h: 5.15, f: 1.875 }))
  const ventanas = arcos.map((h): Hueco => ({ a: h.a, y: b + 7.3, w: 0.72, h: 0.95, f: 0.3 })), aB = x0 + 5 * paso + 1.9, puerta: Hueco = { a: aB, y: E + 0.55, w: 1.35, h: 2.5 }
  // El tramo de los arcos queda abierto: su fondo es el del portal
  const fin = x0 + 5 * paso
  muro(t, 'cantera', oeste, b, E, arcos, K, { hondo: 1.1, derrames: M, a1: fin, sinFondo: true })
  muro(t, 'cantera', oeste, E, H, [...ventanas, puerta], K, { derrames: M })
  l.bloque(fin, L, b - 3, E, -0.5, 0, K).bloque(0, fin, b - 3, b, -F, 0, S)
  // Tapa la rendija que queda contra el templo
  l.bloque(-0.45, 0.01, b - 3, H + 0.7, -1, -0.04, K)
  // Portal: piso, muro del fondo, bóveda por tramos y puerta del convento
  l.pon(new THREE.PlaneGeometry(fin, F).rotateX(-Math.PI / 2), '#a4968a', fin / 2, b + 0.42, -F / 2).bloque(0, fin, b, b + 0.42, -0.95, -0.9, S)
  l.bloque(0, fin, b - 1, E, -F - 0.4, -F, '#94877a').bloque(-0.05, 0.35, b, E, -F, -0.2, K).bloque(fin - 0.35, fin, b, E, -F, -0.2, K)
  for (const h of arcos) {
    l.pon(derrame(contorno({ ...h, w: 4.6, h: 5.75, f: 2.1 }).slice(1, -1), F - 1.1, true), '#8f8276', h.a, b, -1.1)
    l.bloque(h.a + paso / 2 - 0.3, h.a + paso / 2 + 0.3, b, E, -F, -F + 0.5, M)
  }
  l.pon(new THREE.PlaneGeometry(fin, F).rotateX(Math.PI / 2), '#8d8074', fin / 2, E - 0.2, -F / 2)
  const entrada: Hueco = { a: arcos[0].a, y: b + 0.42, w: 2.2, h: 3.7, f: 1.1 }
  l.pon(new THREE.ShapeGeometry(forma(contorno(entrada))), HUECO, entrada.a, entrada.y, -F + 0.03); marco(l, entrada, 0.32, 0.15, M, -F)
  l.vano(arcos[2].a, 1.3, b + 1.5, b + 3.3, { marco: M, reja: true }); l.bloque(arcos[3].a - 0.7, arcos[3].a + 0.7, b + 0.42, b + 3.1, -F, -F + 0.05, NOGAL)
  for (const h of arcos) marco(l, { ...h, y: b }, 0.42, 0.1, M)
  // Pilastras que suben del piso a la moldura, con su pináculo
  for (const i of rango(6)) {
    const a = x0 + i * paso
    l.bloque(a - 0.55, a + 0.55, b - 3, b + 1.1, 0, 0.62, S).bloque(a - 0.4, a + 0.4, b + 1.1, E - 0.45, 0, 0.42, M).bloque(a - 0.5, a + 0.5, E - 0.45, E + 0.1, 0, 0.62, M).bloque(a - 0.72, a + 0.72, b + 3.05, b + 3.28, 0, 0.3, M)
    l.pon(new THREE.CylinderGeometry(0.05, 0.4, 0.85, 4).rotateY(Math.PI / 4), S, a, E + 0.52, 0.32)
  }
  l.moldura(0, L, E, 0.34, 0.36, 0, M).moldura(0, L, H, 0.4, 0.45, 0, M).bloque(0, L, H, H + 0.75, -0.5, 0, K)
  for (const h of ventanas) {
    marco(l, h, 0.14, 0.08, M); hojas(t, oeste, h, { madera: NOGAL, travesanos: [0.5] })
    repisa(l, h.a - 0.85, h.a + 0.85, h.y - 0.05, 0.22, 0.3, M); repisa(l, h.a - 0.9, h.a + 0.9, h.y + 1.75, 0.2, 0.32, M)
  }
  for (const i of rango(7)) canon(l, 2.2 + i * 4.4, H - 0.62, S, 0.8)
  hojas(t, oeste, puerta, { madera: NOGAL, solido: 0.3, travesanos: [0.7] }); marco(l, puerta, 0.18, 0.1, M)
  balcon(l, aB, 2.8, E + 0.5, { piedra: M, vuelo: 0.85, paso: 0.17 })
  // Costado a la calle y colindancias
  l0.forEach(q => {
    if (q === oeste) return
    const c = t.lienzo('tosco', q), sur = q[0][1] < -100 && q[1][1] < -100
    ciego(t, 'tosco', q, b, H, '#bdae9e', 0.7)
    if (sur) { const m = t.lienzo('cantera', q); m.moldura(0, m.largo, H, 0.35, 0.35, 0, M); for (const i of rango(7)) m.vano(3 + i * 5.7, 1, b + 7.1, b + 8.6, { marco: M, hoja: NOGAL, reja: true }); for (const a of [3, 14.4, 25.8]) m.vano(a, 1.1, b + 1.9, b + 3.7, { marco: M, reja: true }); m.vano(20, 2.2, b - 0.4, b + 3.6, { marco: M, puerta: true }); for (const a of [0.4, m.largo - 0.4]) m.bloque(a - 0.4, a + 0.4, b - 3, H, 0, 0.08, M) } else c.bloque(0, 0.01, b, b + 0.01, 0, 0.01, S)
  })
  t.losa('cantera', PORTERIA, H, '#ab7565', [CLAUSTRO])
  // Segundo nivel retirado, de piedra irregular
  const alto: Punto[] = [[367.2, -77.7], [378, -77.9], [378, -103.9], [367, -103.7]]
  for (const q of lados(alto)) {
    const m = t.lienzo('tosco', q), c = t.lienzo('cantera', q)
    m.bloque(0, m.largo, H - 0.2, b + 12.6, -0.35, 0, '#bdae9e'); c.bloque(0, m.largo, b + 12.6, b + 12.8, -0.4, 0.08, M)
    if (m.largo > 20 && q[0][0] < 370) for (const a of [4, 11, 18]) c.vano(a, 1.3, b + 11.2, b + 12, { marco: M })
  }
  patio(t.cantera, CLAUSTRO, b + 0.45, { n: lados(CLAUSTRO, true).slice(0, 2).map(([p, q]) => Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3.9)) as [number, number], piso: 4.7, alto: H, dos: true, pilar: true, muro: '#cdb9a8', fondo: 2.4 })
  t.losa('cantera', CLAUSTRO, b + 0.45, '#b39f90')
}

// ---------- Casa Museo de Morelos ----------

const SITIO: Punto[] = [[88.9, -286.6], [124.4, -287.1], [124.7, -260.9], [89.2, -260.5]]
/** Casa Museo de Morelos: piedra irregular entre cadenas de sillar, balcones sencillos y la galería de tres claros. */
function casaMuseo(t: Taller) {
  const K = '#c9b09a', M = '#d3bfab', S = '#b39a89', b = -7.7, E = b + 5.2, H = b + 10, corte = 24.2, l0 = lados(SITIO), sur = l0[0], oeste = l0[3], ROJO = '#8f4234'
  const o = t.lienzo('cantera', oeste), s = t.lienzo('cantera', sur), L = o.largo, N = s.largo, piso = (q: Lado, a: number) => t.suelo(...puntoDe(q, a)) + 0.1
  // Poniente: `a` corre de norte a sur; el eje 1 queda en la esquina
  const eje = [L - 4.7, L - 9.9, L - 14.6, L - 18, L - 23]
  const bajos: Hueco[] = [{ a: eje[0], y: piso(oeste, eje[0]), w: 1.8, h: 3.2 }, { a: eje[1], y: piso(oeste, eje[1]), w: 2.1, h: 4 }, ...eje.slice(2).map(a => ({ a, y: b + 1.7, w: 1.05, h: 1.9 }))]
  const altos = [eje[0], eje[2], eje[3], eje[4]].map((a): Hueco => ({ a, y: E + 0.1, w: 1.15, h: 2.65, f: 0.16 }))
  muro(t, 'tosco', oeste, b - 3, H, [...bajos, ...altos], K, { derrames: M })
  bajos.forEach((h, i) => { marco(o, h, i > 1 ? 0.28 : 0.42, 0.12, M); hojas(t, oeste, h, { madera: '#3d2519', ciega: i < 2, travesanos: [0.5] }); o.moldura(h.a - h.w / 2 - 0.6, h.a + h.w / 2 + 0.6, h.y + h.h + (i > 1 ? 0.55 : 0.75), 0.24, 0.34, 0, M); if (i > 1) { o.moldura(h.a - 0.95, h.a + 0.95, h.y, 0.22, 0.28, 0, M).pon(new THREE.ShapeGeometry(forma([[-0.7, 0], [0.7, 0], [0.55, -0.25], [0.2, -0.32], [0, -0.55], [-0.2, -0.32], [-0.55, -0.25]].reverse() as Punto[])), M, h.a, h.y - 0.2, 0.06); o.pon(herreria(1, 1.85, 0.16), HIERRO, h.a, h.y, 0.02) } })
  altos.forEach(h => { marco(o, h, 0.26, 0.1, M); hojas(t, oeste, h, { madera: '#4a2a20', ciega: true }); o.moldura(h.a - 1, h.a + 1, h.y + 3.3, 0.22, 0.34, 0, M).bloque(h.a - 0.7, h.a + 0.7, h.y + 3, h.y + 3.12, 0, 0.12, M) })
  balcon(o, eje[0], 3.1, E + 0.08, { piedra: S, vuelo: 0.95, paso: 0.17, losa: 0.3 }); balcon(o, (eje[2] + eje[3]) / 2, 6, E + 0.08, { piedra: S, vuelo: 0.95, paso: 0.17, losa: 0.3 }); balcon(o, eje[4], 2.7, E + 0.08, { piedra: S, vuelo: 0.95, paso: 0.17, losa: 0.3 })
  o.nicho(L - 2.45, E + 1.35, 0.62, 1.45, 41, 0, M).moldura(L - 3.05, L - 1.85, E + 3.1, 0.18, 0.28, 0, M)
  // Cadenas: esquina, pilastras de los lados del portón y tramos altos
  for (const [a, w] of [[L - 0.75, 1.5], [L - 7.8, 0.9], [L - 12, 0.9], [L - 20.6, 0.7], [0.4, 0.8]]) o.bloque(a - w / 2, a + w / 2, b - 3, H - 0.3, 0, 0.13, M)
  o.bloque(L - 1.56, L + 0.02, b - 3, b + 2.3, 0.1, 0.2, S).bloque(L - 13, L - 12.55, b + 2.2, b + 2.7, 0, 0.05, '#e7ddcf').bloque(L - 13.4, L - 12.55, b + 2.9, b + 3.8, 0, 0.06, '#e7ddcf')
  o.moldura(0, L, E, 0.32, 0.28, 0, M).moldura(-0.3, L + 0.35, H, 0.45, 0.5, 0, S)
  for (const a of [1.2, 4.6, 7.7, 10.9, 14, 17.6, 21.7]) canon(o, a, H - 0.12, '#c9b7a6', 1.5)
  farol(o, 6.8, b + 4.3)
  // Costado sur: ventanita, galería de tres claros y ventana
  const p1 = 7.8, p2 = 16.6
  const claros: Hueco = { a: (p1 + p2) / 2, y: E + 0.75, w: p2 - p1 - 1.1, h: 3.1 }
  const hs: Hueco[] = [{ a: 4.3, y: E + 1.15, w: 0.75, h: 1.15 }, { a: 11.6, y: b + 1.75, w: 1.05, h: 1.9 }, { a: 20.4, y: b + 1.75, w: 0.95, h: 1.8 }, { a: 20.4, y: E + 0.9, w: 0.95, h: 1.9 }]
  muro(t, 'tosco', sur, b - 3, H, [...hs, claros], K, { derrames: M, a1: corte })
  hs.forEach((h, i) => { marco(s, h, 0.26, 0.1, M); hojas(t, sur, h, { madera: '#3d2519', travesanos: [0.5] }); s.moldura(h.a - h.w / 2 - 0.5, h.a + h.w / 2 + 0.5, h.y + h.h + 0.5, 0.22, 0.32, 0, S); if (i < 3) s.moldura(h.a - h.w / 2 - 0.42, h.a + h.w / 2 + 0.42, h.y, 0.2, 0.26, 0, M).pon(new THREE.ShapeGeometry(forma([[-0.55, 0], [0, -0.55], [0.55, 0]])), M, h.a, h.y - 0.2, 0.05); if (i === 1 || i === 2) s.pon(herreria(h.w, h.h, 0.16), HIERRO, h.a, h.y, 0.02) })
  t.lienzo('vidrio', sur).bloque(claros.a - claros.w / 2, claros.a + claros.w / 2, claros.y, claros.y + claros.h, -0.32, -0.28, '#8fb0c6')
  const tercio = claros.w / 3, onda: Punto[] = [[-claros.w / 2, 0.75], [-claros.w / 2, 0]]
  for (const i of rango(3)) { const c = -claros.w / 2 + i * tercio; onda.push([c + 0.28, 0], [c + 0.36, 0.16], [c + 0.55, 0.28], [c + 0.85, 0.33], [c + tercio - 0.85, 0.33], [c + tercio - 0.55, 0.28], [c + tercio - 0.36, 0.16], [c + tercio - 0.28, 0]) }
  s.pon(saca(forma([...onda, [claros.w / 2, 0], [claros.w / 2, 0.75]]), 0.34), ROJO, claros.a, claros.y + claros.h - 0.72, -0.2)
  for (const k of [-0.5, 0.5]) s.pon(torno([[0.2, 0], [0.2, 0.12], [0.14, 0.18], [0.16, 0.9], [0.12, 2.1], [0.2, 2.2], [0.2, 2.38]], 9), M, claros.a + k * tercio, claros.y, -0.05)
  s.moldura(claros.a - claros.w / 2 - 0.2, claros.a + claros.w / 2 + 0.2, claros.y, 0.3, 0.22, 0, M)
  for (const [a, w] of [[0.75, 1.5], [p1, 0.7], [p2, 0.7], [corte - 0.4, 0.8]]) s.bloque(a - w / 2, a + w / 2, b - 3, H - 0.3, 0, 0.13, M)
  s.bloque(-0.12, 1.56, b - 3, b + 2.3, 0.1, 0.2, S).moldura(0, p1 + 0.35, E, 0.32, 0.28, 0, M).moldura(p2 - 0.35, corte, E, 0.32, 0.28, 0, M).moldura(-0.35, corte + 0.3, H, 0.45, 0.5, 0, S)
  for (const a of [5.2, 10.2, 13, 19.4]) canon(s, a, H - 0.12, '#c9b7a6', 1.5)
  farol(s, 0.5, b + 4.4)
  // Cruz de cantera en la esquina
  const [cx, cn] = SITIO[0]
  t.cantera.caja(0.16, 0.16, H, H + 1, cx + 0.3, -(cn + 0.3), S).caja(0.62, 0.16, H + 0.58, H + 0.74, cx + 0.3, -(cn + 0.3), S)
  // Tramo oriente, más bajo
  const [q0, q1] = [puntoDe(sur, corte), puntoDe(l0[2], N - corte)], bajo = b + 7.2
  const crujia: Punto[] = [q0, SITIO[1], SITIO[2], q1], cuerpo: Punto[] = [SITIO[0], q0, q1, SITIO[3]]
  lados(crujia).slice(0, 3).forEach(q => ciego(t, 'tosco', q, b, bajo, K, 0.6))
  const cola = t.lienzo('cantera', lados(crujia)[0])
  cola.moldura(0, cola.largo, bajo + 0.6, 0.3, 0.3, 0, S); for (const a of [3.4, 8]) cola.vano(a, 1.05, b + 1.9, b + 3.7, { marco: M, hoja: '#3d2519', reja: true, ceja: 'recta' })
  ciego(t, 'tosco', lados(cuerpo)[1], b, H - 0.2, K, 0.2); ciego(t, 'tosco', lados(cuerpo)[2], b, H - 0.2, K, 0.2)
  // Casa baja que sigue al norte, de un piso y con la misma mampostería
  const vecina: Punto[] = [[89.25, -260.45], [114.8, -260.65], [115.1, -255.9], [115.1, -253.85], [99.65, -252.98], [98.72, -253.98], [91.35, -253.78]], lv = lados(vecina), tope = b + 6.6
  t.losa('cantera', vecina, tope, '#a9756a')
  lv.forEach((q, i) => { if (i && i < 6) ciego(t, 'tosco', q, b, tope, K, 0.55) })
  const v = t.lienzo('cantera', lv[6]), hv = [1.9, 5.1].map((a, i): Hueco => i ? { a, y: b + 1.6, w: 1.05, h: 2 } : { a, y: piso(lv[6], a), w: 1.5, h: 3 })
  muro(t, 'tosco', lv[6], b - 3, tope + 0.55, hv, K, { derrames: M })
  hv.forEach((h, i) => { marco(v, h, 0.26, 0.1, M); hojas(t, lv[6], h, { madera: '#3d2519', ciega: !i, travesanos: [0.5] }); v.moldura(h.a - h.w / 2 - 0.5, h.a + h.w / 2 + 0.5, h.y + h.h + 0.55, 0.22, 0.3, 0, M) })
  v.moldura(-0.1, v.largo, tope + 0.55, 0.35, 0.35, 0, S)
  const claustro: Punto[] = [[95.9, -278], [107.1, -278.1], [107.2, -266.4], [96, -266.3]]
  t.losa('cantera', cuerpo, H, '#a9604e', [claustro]).losa('cantera', crujia, bajo, '#b58a78')
  patio(t.cantera, claustro, b + 0.6, { n: [3, 3], piso: 4.6, alto: H, dos: true, muro: '#e6c88f', fondo: 2.2 })
  t.losa('cantera', claustro, b + 0.6, '#b5a190')
}

// ---------- Casa Natal de Morelos ----------

const NATAL: Punto[] = [[-35.1, -162.3], [-35.3, -169.8], [-37.9, -169.8], [-38.3, -191.6], [-22.6, -191.9], [-22.6, -195.9], [-31.3, -195.8], [-31.5, -204.4], [-11.3, -205.1], [-10.2, -162.7]]
const PATIO_NATAL: Punto[] = [[-20.6, -172.6], [-20.7, -179.6], [-25.7, -179.5], [-25.6, -172.5]]
/** Casa Natal de Morelos: un piso alto de piedra careada con un frontón sobre cada vano y la esquina almohadillada. */
function casaNatal(t: Taller) {
  const K = '#c2b19b', M = '#cdb8a0', S = '#b5a28d', b = -3.05, l0 = lados(NATAL), norte = l0.find(([p, q]) => p[1] > -163 && q[1] > -163)!, este = l0.find(([p, q]) => p[0] > -12 && q[0] > -9.9 - 0.5)!, H = b + 6.9
  for (const [lado, desde, ejes] of [[norte, 1, [2.35, 4.95, 9.3, 13.6, 17.7, 21.6]], [este, -1, [2.35, 5, 7.65, 13, 19.5, 26.5, 34]]] as [Lado, number, number[]][]) {
    const l = t.lienzo('cantera', lado), L = l.largo, juntas = lado === norte ? 2 : 3, a = (d: number) => desde > 0 ? d : L - d
    // La calle baja hacia el sur: puertas y zócalo siguen el terreno
    const vanos = ejes.map((d, i): Hueco & { alta: boolean; porton: boolean } => {
      const s = t.suelo(...puntoDe(lado, a(d))), alta = i < juntas, porton = lado === norte && i === 3, y = alta || porton ? s + 0.15 : Math.min(b, s) + 1.25
      return { a: a(d), y, w: alta ? 1.45 : porton ? 1.35 : 1.05, h: Math.min(b, s + 0.6) + 3.55 - y, f: 0.14, alta, porton }
    })
    muro(t, 'tosco', lado, b - 5.5, H - 0.9, vanos, K, { derrames: M })
    for (const h of vanos) {
      const w = h.w / 2 + 0.42, y = h.y + h.h
      marco(l, h, 0.3, 0.14, M)
      hojas(t, lado, h, { madera: h.porton ? '#4a2c1c' : '#8a4f2b', ciega: h.porton, solido: h.alta ? 0.24 : 0, travesanos: h.alta ? [0.48, 0.74] : [0.33, 0.66] })
      // Ménsulas, cornisa quebrada y frontón
      for (const s of [-1, 1]) { l.bloque(h.a + s * w - 0.13, h.a + s * w + 0.13, y - 0.35, y + 0.42, 0, 0.3, M); if (h.alta) l.bloque(h.a + s * w - 0.16, h.a + s * w + 0.16, h.y - 1.5, y - 0.35, 0, 0.12, M) }
      l.bloque(h.a - w - 0.1, h.a + w + 0.1, y + 0.14, y + 0.42, 0, 0.1, M).moldura(h.a - w - 0.22, h.a + w + 0.22, y + 0.66, 0.24, 0.5, 0, M)
      fronton(l, h.a, w * 2 + 0.5, y + 0.66, 0.72, 0.46, M)
      if (!h.alta && !h.porton) l.moldura(h.a - w, h.a + w, h.y, 0.22, 0.3, 0, M)
    }
    // Zócalo por tramos, interrumpido en las puertas
    let x = 0
    for (const h of [...vanos].sort((p, q) => p.a - q.a)) if (h.alta || h.porton) { if (h.a - h.w / 2 - 0.3 > x) zoclo(x, h.a - h.w / 2 - 0.3); x = h.a + h.w / 2 + 0.3 }
    zoclo(x, L)
    function zoclo(p: number, q: number) { const n = Math.max(1, Math.round((q - p) / 5)); for (const i of rango(n)) { const a0 = p + (q - p) * i / n, a1 = p + (q - p) * (i + 1) / n, y = Math.max(t.suelo(...puntoDe(lado, a0)), t.suelo(...puntoDe(lado, a1))); l.bloque(a0, a1, b - 5.5, y + 0.95, 0, 0.1, S) } }
    // Esquina almohadillada
    const c0 = desde > 0 ? 0 : L - 0.95
    l.bloque(c0, c0 + 0.95, b - 5.5, H - 0.9, 0, 0.1, M)
    for (const i of rango(7)) l.bloque(c0 - (desde > 0 ? 0.16 : 0), c0 + 0.95 + (desde > 0 ? 0 : 0.16), b + 0.95 + i * 0.72, b + 0.95 + i * 0.72 + 0.64, 0.1, 0.17, M)
    l.bloque(desde > 0 ? L - 0.7 : 0, desde > 0 ? L : 0.7, b - 5.5, H - 0.9, 0, 0.1, M)
    // Cornisa ancha de dos molduras y pretil
    l.bloque(0, L, H - 0.9, H, -0.4, 0.06, M).moldura(-0.2, L + 0.2, H - 0.72, 0.24, 0.26, 0, M).moldura(-0.45, L + 0.45, H + 0.3, 0.5, 0.6, 0, S).bloque(0, L, H + 0.3, H + 0.6, -0.4, 0.3, S)
    farol(l, a(0.75), b + 5); if (lado === este) farol(l, a(16.2), b + 3.9); else l.bloque(a(11.4) - 0.35, a(11.4) + 0.35, b + 2, b + 3.2, 0, 0.05, '#4a4a42')
  }
  l0.forEach(q => { if (q !== norte && q !== este) ciego(t, 'tosco', q, b - 2, H, K, 0.4) })
  t.losa('cantera', NATAL, H + 0.1, '#9c4f3b', [PATIO_NATAL])
  const y = Math.max(...PATIO_NATAL.map(p => t.suelo(...p))) + 0.2
  patio(t.cantera, PATIO_NATAL, y, { n: [2, 2], piso: 5, alto: H, dos: false, muro: K, fondo: 2.2 })
  t.losa('cantera', PATIO_NATAL, y, '#a99c8e')
  const [ax, az] = t.lienzo('cantera', norte).en(1.2, -1.2)
  t.cantera.add(new THREE.CylinderGeometry(0.05, 0.08, 6.5, 6), '#3f4a63', ax, H + 3.2, az)
}

// ---------- Casa neocolonial de Madero oriente ----------

const NEO: Punto[] = [[205.4, 46.2], [204.6, 9.3], [239.2, 8.6], [239.8, 45.6]]
/** Edificio neocolonial: aplanado rosa, pretil de arcos invertidos y portada churrigueresca con tablero de azulejo. */
function neocolonial(t: Taller) {
  const K = '#c39a8c', C = '#a5a09a', S = '#96735f', b = 4.6, E = b + 5, H = b + 9.4, onda = 1.25, l0 = lados(NEO), norte = l0.find(([p, q]) => p[1] > 40 && q[1] > 40)!, oeste = l0.find(([p, q]) => p[0] < 210 && q[0] < 210)!
  const l = t.lienzo('cantera', norte), u = t.lienzo('liso', norte), L = l.largo, w = (L - 4) / 9, P0 = 5 * w, P1 = P0 + 4, c = (P0 + P1) / 2
  /** Ondas cóncavas entre almenas chatas; en cada una baja una punta de lanza de cantera. */
  const pretil = (k: Lienzo, m: Lienzo, a0: number, n: number, paso: number) => {
    const s: Punto[] = [[0, 0], [n * paso, 0]]
    for (const i of rango(n).reverse()) for (const j of rango(9)) { const v = 1 - j / 8; s.push([(i + v) * paso, 0.12 + onda * Math.pow(Math.abs(2 * v - 1), 2)]) }
    k.pon(saca(forma(s), 0.4), K, a0, H, -0.4)
    for (const i of rango(n + 1)) {
      const a = a0 + i * paso
      m.pon(saca(forma([[-0.34, 1.62], [-0.34, 0.1], [0, -0.75], [0.34, 0.1], [0.34, 1.62], [0, 1.9]].reverse() as Punto[]), 0.56), C, a, H, -0.46)
    }
    for (const i of rango(n)) m.pon(herreria(paso - 0.7, 1.25, 0.24), HIERRO, a0 + (i + 0.5) * paso, H + 0.45, -0.6)
  }
  const ejes = [1.72, 7.1, 12.3, c + 4.1, c + 8.4, c + 12.8], altos = ejes.map((a): Hueco => ({ a, y: E + 0.12, w: 1.35, h: 2.6 }))
  const piso = (a: number) => t.suelo(...puntoDe(norte, a)) + 0.08
  const locales = [[2.3, 2.1], [6.7, 2.7], [12, 2.7], [c, 2.3], [c + 4.6, 3.1], [c + 8.7, 3.2], [c + 12.8, 3.6]].map(([a, an], i): Hueco => ({ a, y: piso(a), w: an, h: (i === 3 ? b + 4.15 : b + 3.35) - piso(a) }))
  const balconPortada: Hueco = { a: c, y: E + 0.12, w: 1.5, h: 2.7, f: 0.7 }
  muro(t, 'liso', norte, b - 3, H, [...altos, ...locales, balconPortada], K, { derrames: C, hondo: 0.45 })
  altos.forEach(h => { marco(l, h, 0.48, 0.09, C); hojas(t, norte, h, { madera: '#5a3b2a', hondo: 0.35, solido: 0.25, travesanos: [0.45, 0.65, 0.83] }); balcon(l, h.a, 2.15, E + 0.1, { piedra: C, paso: 0.2, rombos: true, vuelo: 0.6 }) })
  // Locales: cortina a medio subir o aparador en sombra; sin rótulos inventados
  locales.forEach((h, i) => {
    if (i === 3) { marco(l, h, 0.28, 0.1, C); hojas(t, norte, h, { madera: '#3f2a20', ciega: true, hondo: 0.4 }); l.bloque(c - 0.95, c + 0.95, h.y + h.h + 0.3, h.y + h.h + 0.62, 0, 0.06, '#3a332f'); return }
    t.lienzo('vidrio', norte).bloque(h.a - h.w / 2, h.a + h.w / 2, h.y, h.y + h.h, -0.42, -0.4, '#5a6468')
    l.bloque(h.a - h.w / 2, h.a + h.w / 2, h.y + h.h - 0.4, h.y + h.h, -0.38, -0.2, '#8f8c88')
    if (i > 3) t.lienzo('liso', norte).bloque(h.a - h.w / 2, h.a + h.w / 2, h.y + h.h + 0.08, h.y + h.h + 0.7, 0, 0.14, ['#7d2430', '#8f2f3a', '#e6e6e2'][i - 4])
    if (i === 2) toldo(t, norte, h.a, h.w + 0.3, h.y + h.h + 0.1, 0.7, 1.1, '#b8403a'); if (i === 1) t.lienzo('liso', norte).bloque(h.a - 1.4, h.a + 1.4, h.y + h.h + 0.08, h.y + h.h + 0.6, 0, 0.12, '#4c4a3c')
  })
  let x = 0
  for (const h of locales) { l.bloque(x, h.a - h.w / 2 - (h.a === c ? 0.28 : 0), b - 3, b + 1.5, 0, 0.05, S); x = h.a + h.w / 2 + (h.a === c ? 0.28 : 0) }
  l.bloque(x, L, b - 3, b + 1.5, 0, 0.05, S)
  l.moldura(0, L, E, 0.3, 0.3, 0, C); farol(l, c - 2.6, b + 4.2); farol(l, L - 0.6, b + 4.4)
  pretil(u, l, 0, 5, w); pretil(u, l, P1, 4, w)
  // Portada: columnas salomónicas pareadas, azulejo, frontón roto y segundo cuerpo con nicho
  const salomonica = (a: number, y0: number, y1: number, r: number, f: number) => {
    const n = 18, p = rango(n + 1).map((i): Punto => [r * (1 + 0.2 * Math.sin(i / n * Math.PI * 9)), i / n * (y1 - y0 - r * 4)])
    l.bloque(a - r * 1.4, a + r * 1.4, y0, y0 + r * 1.6, f - r * 1.4, f + r * 1.4, C).pon(torno(p, 8), C, a, y0 + r * 1.6, f).pon(labrada(new THREE.CylinderGeometry(r * 1.45, r * 0.95, r * 1.7, 8), Talla.hojas, 3, 1), C, a, y1 - r * 1.6, f).bloque(a - r * 1.5, a + r * 1.5, y1 - r * 0.75, y1, f - r * 1.5, f + r * 1.5, C)
  }
  const Y1 = E + 3.9, Y2 = E + 5.75, Y3 = b + 12.9
  l.pon(saca(forma([[-2.05, 0], [2.05, 0], [2.05, Y1 - E + 0.5], [1.7, Y2 - E], [1.45, Y2 - E + 0.1], [1.45, Y3 - E], [1.05, Y3 - E + 0.35], [0.95, Y3 - E + 0.8], [0.45, Y3 - E + 0.95], [0.4, Y3 - E + 1.35], [-0.4, Y3 - E + 1.35], [-0.45, Y3 - E + 0.95], [-0.95, Y3 - E + 0.8], [-1.05, Y3 - E + 0.35], [-1.45, Y3 - E], [-1.45, Y2 - E + 0.1], [-1.7, Y2 - E], [-2.05, Y1 - E + 0.5]]), 0.7), C, c, E, -0.75)
  marco(l, balconPortada, 0.3, 0.3, C); hojas(t, norte, balconPortada, { madera: '#4a3024', hondo: 0.2 })
  for (const s of [-1, 1]) {
    for (const d of [1.25, 1.75]) salomonica(c + s * d, E + 0.15, Y1 - 0.15, 0.19, 0.35)
    salomonica(c + s * 1.08, Y2 + 0.2, Y3 - 0.2, 0.17, 0.25)
    l.pon(torno([[0.34, 0], [0.2, 0.35], [0.3, 0.7], [0.12, 1.1], [0, 1.5]], 8), C, c + s * 1.75, Y1 + 0.35, 0.25).labra(Talla.hojas, c + s * 1.75 - 0.3, c + s * 1.75 + 0.3, Y1 + 0.35, Y2 - 0.1, 0.02, C, 0.5, 1)
    l.pon(saca(forma([[0, 0], [1.05, 0], [0.95, 0.35], [0.55, 0.62], [0.15, 0.6], [0.3, 0.35]].map(([p, q]) => [-s * (p - 1.1), q] as Punto)), 0.5), C, c, Y2 - 0.35, 0)
  }
  l.moldura(c - 2.2, c + 2.2, Y1 + 0.3, 0.42, 0.72, 0, C).labra(Talla.friso, c - 1.2, c + 1.2, Y1 - 0.4, Y1 - 0.1, 0.31, C, 4)
  // Azulejo azul y blanco: tablero en damero con un ramo al centro
  const z = t.lienzo('muro', norte)
  z.pon(saca(forma([[-1, 0], [1, 0], [0.95, 1.15], [0.5, 1.5], [0, 1.75], [-0.5, 1.5], [-0.95, 1.15]]), 0.1), '#7fb0cf', c, Y1 + 0.35, 0)
  for (const i of rango(7)) for (const j of rango(6)) if ((i + j) % 2 && Math.abs(i - 3) * 0.27 + Math.max(0, j - 3) * 0.32 < 0.92) z.pon(new THREE.CircleGeometry(0.1, 5), '#eef3f4', c + (i - 3) * 0.27, Y1 + 0.52 + j * 0.24, 0.12)
  l.moldura(c - 1.6, c + 1.6, Y2 + 0.18, 0.26, 0.5, 0, C).moldura(c - 1.6, c + 1.6, Y3, 0.26, 0.55, 0, C)
  l.pon(new THREE.ShapeGeometry(forma(contorno({ a: 0, y: 0, w: 0.8, h: 1.3, f: 0.4 }))), '#7fa3b5', c, Y2 + 0.45, 0.02); marco(l, { a: c, y: Y2 + 0.45, w: 0.8, h: 1.3, f: 0.4 }, 0.16, 0.2, C)
  l.labra(Talla.escudo, c - 0.4, c + 0.4, Y3 + 0.1, Y3 + 0.9, -0.02, C)
  balcon(l, c, 4.3, E + 0.1, { piedra: C, rombos: true, vuelo: 1.05, paso: 0.24, losa: 0.3 })
  // Costado poniente: mismo pretil y vanos sobrios
  const o = t.lienzo('cantera', oeste), M = o.largo, n = 7, ys = (a: number) => t.suelo(...puntoDe(oeste, a)) + 0.08
  const arriba = rango(n).map((i): Hueco => ({ a: (i + 0.5) * M / n, y: E + 0.12, w: 1.3, h: 2.6 })), abajo = arriba.map((h, i): Hueco => i % 2 ? { a: h.a, y: ys(h.a), w: 2.4, h: b + 3.2 - ys(h.a) } : { a: h.a, y: b + 1.1, w: 1.2, h: 2.1 })
  muro(t, 'liso', oeste, b - 3, H, [...arriba, ...abajo], K, { derrames: C, hondo: 0.45 })
  arriba.forEach(h => { marco(o, h, 0.44, 0.09, C); hojas(t, oeste, h, { madera: '#5a3b2a', travesanos: [0.45, 0.72] }); balcon(o, h.a, 2.1, E + 0.1, { piedra: C, paso: 0.24, vuelo: 0.55 }) })
  abajo.forEach((h, i) => { if (i % 2) hojas(t, oeste, h, { madera: '#4a3024', ciega: true }); else { marco(o, h, 0.2, 0.08, C); hojas(t, oeste, h, { madera: '#5a3b2a' }); o.pon(herreria(1.2, 2.1, 0.17), HIERRO, h.a, h.y, 0.02) } })
  o.moldura(0, M, E, 0.3, 0.3, 0, C); pretil(t.lienzo('liso', oeste), o, 0, 11, M / 11)
  l0.forEach(q => { if (q !== norte && q !== oeste) ciego(t, 'liso', q, b, H, K, 0.8) })
  t.losa('cantera', NEO, H, '#a9685a')
}

// ---------- Fuente de Villalongín ----------

/** Cuerpo de anillos elípticos [y, radio x, radio z, centro x, centro z] con pliegues que se apagan hacia arriba. */
function anillos(p: number[][], n: number, pliegue = 0) {
  const pos: number[] = [], idx: number[] = []
  p.forEach(([y, rx, rz, cx, cz], j) => { for (const i of rango(n + 1)) { const a = i / n * Math.PI * 2, d = 1 + pliegue * (1 - j / p.length) * Math.sin(a * 7 + y * 1.2); pos.push(cx + Math.sin(a) * rx * d, y, cz + Math.cos(a) * rz * d) } })
  for (const j of rango(p.length - 1)) for (const i of rango(n)) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b + 1, a, b + 1, b) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals()
  return g
}
/** Ninfa de bronce, de 2 m: falda plegada, torso ladeado y las dos manos en un cántaro que vierte a su izquierda. */
function ninfa(): THREE.BufferGeometry[] {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const palo = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  const hi = v(0.2, 1.56, 0), hd = v(-0.19, 1.6, 0), ci = v(0.33, 1.32, 0.08), cd = v(-0.24, 1.32, 0.12), mi = v(0.36, 1.2, 0.26), md = v(0.18, 1.25, 0.32)
  return [
    anillos([[0, 0.27, 0.24, 0, 0], [0.12, 0.235, 0.2, 0, 0], [0.45, 0.2, 0.18, 0.02, 0.03], [0.62, 0.215, 0.195, 0.02, 0.05], [0.85, 0.215, 0.185, -0.03, 0.02], [1, 0.22, 0.18, -0.035, 0], [1.1, 0.18, 0.15, -0.03, 0]], 28, 0.16),
    anillos([[1.02, 0.17, 0.14, -0.03, 0], [1.16, 0.15, 0.125, -0.02, 0], [1.3, 0.17, 0.14, 0, 0.01], [1.42, 0.19, 0.155, 0, 0.02], [1.54, 0.195, 0.125, 0, 0], [1.62, 0.15, 0.09, 0, 0], [1.67, 0.07, 0.065, 0, 0], [1.74, 0.052, 0.055, 0.01, 0.01]], 14),
    new THREE.TorusGeometry(0.19, 0.06, 6, 16).rotateX(Math.PI / 2 - 0.12).rotateZ(0.16).scale(1.08, 1, 0.92).translate(-0.03, 1.07, 0),
    ...[-0.075, 0.075].map(x => new THREE.SphereGeometry(0.066, 8, 6).translate(x, 1.42, 0.105)),
    new THREE.SphereGeometry(0.095, 10, 8).scale(0.88, 1.2, 1).translate(0.03, 1.85, 0.03), new THREE.SphereGeometry(0.112, 10, 7, 0, 6.3, 0, 1.8).rotateX(-0.45).translate(0.02, 1.87, 0), new THREE.SphereGeometry(0.055, 7, 5).translate(-0.01, 1.87, -0.12),
    palo(hi, ci, 0.066, 0.052), palo(ci, mi, 0.052, 0.038), palo(hd, cd, 0.066, 0.052), palo(cd, md, 0.052, 0.038),
    torno([[0.05, 0], [0.12, 0.12], [0.13, 0.22], [0.06, 0.34], [0.09, 0.42]], 9).rotateZ(-1.9).translate(0.24, 1.26, 0.3),
  ]
}
/** Fuente de Villalongín: tazón de tableros, columna estriada, dos platos y la figura de bronce, entre arriates de flor. */
function villalongin(t: Taller) {
  const X = 1002, N = 91.8, R = 6.7, K = '#a58976', M = '#b39683', S = '#866453', BRONCE = '#4a4a45', c = t.cantera, z = -N, y = Math.max(...rango(12).map(i => t.suelo(X + Math.cos(i * Math.PI / 6) * R, N + Math.sin(i * Math.PI / 6) * R))) + 0.05
  /** Anillo que sigue el terreno, de radio r0 a r1 entre dos ángulos. */
  const manto = (k: Clase, r0: number, r1: number, g0: number, g1: number, sube: number, color: string, borde = 0) => {
    const n = Math.max(3, Math.round((g1 - g0) / 0.13)), m = Math.max(1, Math.round((r1 - r0) / 1.5)), pos: number[] = []
    const p = (i: number, j: number, h = sube): number[] => { const g = g0 + (g1 - g0) * i / n, r = r0 + (r1 - r0) * j / m, x = X + Math.cos(g) * r, q = N + Math.sin(g) * r; return [x, h ? Math.max(...[[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].map(([u, v]) => t.suelo(x + u, q + v))) + h : t.suelo(x, q) - 0.2, -q] }
    const cara = (a: number[], b: number[], d: number[], e: number[]) => pos.push(...a, ...b, ...d, ...a, ...d, ...e)
    for (const i of rango(n)) { for (const j of rango(m)) cara(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)); if (borde) { cara(p(i, m), p(i, m, 0), p(i + 1, m, 0), p(i + 1, m)); cara(p(i + 1, 0), p(i + 1, 0, 0), p(i, 0, 0), p(i, 0)) } }
    if (borde) for (const i of [0, n]) for (const j of rango(m)) cara(p(i, j), p(i, j, 0), p(i, j + 1, 0), p(i, j + 1))
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals()
    t[k].add(g, color)
  }
  manto('cantera', R - 0.3, 11.4, 0, Math.PI * 2, 0.1, '#bfa999', 1)
  // Tazón: grada, muro bajo de tableros y brocal
  c.add(vivo([[R + 0.75, -1.5], [R + 0.75, 0.16], [R + 0.3, 0.16], [R + 0.3, 0.3], [R, 0.3], [R, 0.42], [R - 0.1, 0.46], [R - 0.1, 0.92], [R + 0.08, 0.96], [R + 0.08, 1.12], [R - 0.5, 1.12], [R - 0.5, 0.3]], 40), K, X, y, z)
  for (const i of rango(28)) { const g = (i + 0.5) * Math.PI / 14; c.add(new THREE.BoxGeometry(1.05, 0.3, 0.05), M, X + Math.sin(g) * (R - 0.09), y + 0.69, z + Math.cos(g) * (R - 0.09), g) }
  t.liso.add(new THREE.CircleGeometry(R - 0.45, 40).rotateX(-Math.PI / 2), '#44605c', X, y + 0.86, z)
  // Pedestal de tambores, columna estriada, plato gallonado y plato menor
  c.add(torno([[0.98, 0], [0.98, 1.1], [0.86, 1.2], [0.86, 1.45], [0.66, 1.55], [0.74, 1.72], [0.56, 1.85]], 16), S, X, y, z)
  c.add(labrada(new THREE.CylinderGeometry(0.46, 0.54, 1.1, 18, 1, true), Talla.estrias, 16, 1), K, X, y + 2.4, z).add(torno([[0.46, 2.92], [0.62, 3], [0.62, 3.1], [0.5, 3.18]], 16), M, X, y, z)
  c.add(labrada(torno([[0.5, 3.15], [1, 3.25], [1.5, 3.5], [1.72, 3.72]], 28), Talla.estrias, 28, 1), S, X, y, z).add(vivo([[1.72, 3.7], [1.86, 3.76], [1.86, 3.9], [1.66, 3.9], [0.4, 3.62]], 28), K, X, y, z)
  c.add(torno([[0.5, 3.6], [0.44, 3.95], [0.62, 4.1]], 14), K, X, y, z).add(labrada(torno([[0.4, 4.06], [0.72, 4.2], [0.76, 4.42]], 18), Talla.hojas, 6, 0.6), S, X, y, z).add(torno([[0.76, 4.42], [0.6, 4.48], [0.42, 4.5], [0.42, 4.66], [0, 4.66]], 14), K, X, y, z)
  // Ninfa entre hojas de agave
  c.add(new THREE.CylinderGeometry(0.3, 0.38, 0.2, 9), BRONCE, X, y + 4.74, z)
  for (const g of ninfa()) c.add(g, BRONCE, X, y + 4.82, z, Math.PI)
  for (const i of rango(9)) { const g = Math.PI * 0.6 + i * 0.32 + Math.PI, h = 0.7 + (i * 5 % 4) * 0.14; c.add(new THREE.ConeGeometry(0.075, h, 4).scale(1, 1, 0.35).rotateX(0.24).translate(0, h / 2, 0.27), BRONCE, X, y + 4.78, z, g) }
  // Chorros: cintas finas que suben del borde y caen junto a la columna
  const hilo = (g: number, r0: number, r1: number, y0: number, alto: number, y1: number, e = 0.016) => {
    const pos: number[] = [], n = 13, q = (i: number): [number, number] => { const u = i / n; return [r0 + (r1 - r0) * u, y0 + (y1 - y0) * u + alto * 4 * u * (1 - u)] }
    for (const i of rango(n)) { const [a, h] = q(i), [b, k] = q(i + 1); for (const [ox, oy] of [[e, 0], [0, e]]) pos.push(-ox, h - oy, a, -ox, k - oy, b, ox, k + oy, b, -ox, h - oy, a, ox, k + oy, b, ox, h + oy, a) }
    const m = new THREE.BufferGeometry()
    m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); m.computeVertexNormals()
    t.liso.add(m, '#f2f7f8', X, y, z, g)
  }
  for (const i of rango(30)) hilo(i * Math.PI / 15 + 0.05, R - 0.75, 2.1 + (i % 3) * 0.4, 0.9, 3.5 + (i % 2) * 0.35, 0.9)
  for (const i of rango(10)) hilo(i * Math.PI / 5, 1.75, 2.5, 3.72, 0.12, 0.9, 0.014)
  hilo(-2.01, 0.7, 1.05, 5.95, 0.12, 3.9, 0.014)
  // Arriates en S sobre el pasto, por fuera del andador anular: orilla vino, centro amarillo y toques blancos
  const cajetes: [number, number][] = [[0.78, 1.2], [1.96, 2.3], [2.74, 3.46], [4, 4.46], [5, 5.46]], r = azar(1845)
  cajetes.forEach(([g0, g1], k) => {
    const n = Math.round((g1 - g0) * 16 / 0.24), m = 11, rojo = k % 2, tonos = rojo ? ['#8f2624', '#a93329', '#c9bfad', '#ddd5c7'] : ['#55182a', '#6f2138', '#a98718', '#c7a635'], pos: number[][] = tonos.map(() => [])
    // Mata cerrada que serpentea: una superficie erizada, con manchas de dos colores
    const malla = rango(n + 1).map(i => rango(m + 1).map(j => {
      const u = i / n, orilla = i === 0 || i === n || j === 0 || j === m, d = 16.1 + Math.sin(u * Math.PI * 2) * 0.55 + (j / m - 0.5) * 2.7 + (r() - 0.5) * 0.16, a = g0 + (g1 - g0) * u + (r() - 0.5) * 0.01, x = X + Math.cos(a) * d, q = N + Math.sin(a) * d
      return [x, t.suelo(x, q) + (orilla ? -0.05 : 0.2 + r() * 0.2), -q]
    }))
    for (const i of rango(n)) for (const j of rango(m)) {
      const [a, b, d, e] = [malla[i][j], malla[i][j + 1], malla[i + 1][j + 1], malla[i + 1][j]], claro = Math.sin(i / n * 14 + (j - 5) * 0.5) > 0.25
      for (const cara of [[a, b, d], [a, d, e]]) pos[(claro ? 2 : 0) + (r() < 0.5 ? 1 : 0)].push(...cara.flat())
    }
    pos.forEach((q, i) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.length / 3 * 2), 2)); g.computeVertexNormals()
      t.liso.add(g, tonos[i])
    })
  })
}

export const OBRAS: Obra[] = [
  { id: 'palacio-federal', centro: [483, 78], haz: federal },
  { id: 'congreso-estado', centro: [179, 80], haz: congreso },
  { id: 'museo-artesano', centro: [380, -95], haz: porteria },
  { id: 'casa-museo-morelos', centro: [106, -274], haz: casaMuseo },
  { id: 'casa-natal-morelos', centro: [-24, -184], haz: casaNatal },
  { id: 'casa-neocolonial-madero', centro: [222, 28], haz: neocolonial },
  { id: 'fuente-villalongin', centro: [1002, 91.8], haz: villalongin },
]
