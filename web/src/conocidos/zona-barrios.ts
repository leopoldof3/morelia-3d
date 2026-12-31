import * as THREE from 'three'
import { BRONCE, HIERRO, type Modelo } from '../modelo'
import { Lienzo, type Punto } from '../palacios'
import { labrada, santo, Talla } from '../talla'
import { cuerpo, dosAguas, type Clase, type Obra, type Taller } from './taller'

/** Templos de los barrios: La Inmaculada, Lourdes, Mater Dolorosa, San Juan, Señor de la Columna, Santa María de Guido y El Zacatito. Proporciones leídas de fotos publicadas sobre la huella de los datos. */
const RAD = Math.PI / 180, NEGRO = '#352d2a', MADERA = '#7a4a30'
type V = [number, number]
type P3 = [number, number, number]
const rango = (n: number) => Array.from({ length: n }, (_, i) => i)
const v2 = (p: V[]) => p.map(q => new THREE.Vector2(...q))
const saca = (s: THREE.Shape, d: number, curvas = 8) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: curvas })
const forma = (p: V[]) => new THREE.Shape(v2(p))

// ---------- piezas comunes ----------

/** Hoja curva de nu por nv cuadros; P da [x, y, z]. Con u hacia la derecha y v hacia arriba mira al espectador.
 * Va en facetas: el grano del aplanado se estira si la normal gira dentro de una cara. `suave` es para techos. */
function sabana(m: Modelo, color: string, nu: number, nv: number, P: (u: number, v: number) => P3, suave = false) {
  const pos: number[] = [], idx: number[] = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...P(i / nu, j / nv))
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = b + nu, d = c + 1; idx.push(a, b, d, a, d, c) }
  let g: THREE.BufferGeometry = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.setIndex(idx)
  if (!suave) g = g.toNonIndexed()
  g.computeVertexNormals()
  return m.add(g, color)
}
/** Barra recta entre dos puntos [x, y, z]. */
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)), arriba = Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) < 0.01 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)
  return m.add(g.applyMatrix4(new THREE.Matrix4().lookAt(p, q, arriba)), color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Prisma de contorno cualquiera [x, z] en ejes propios. */
function bloque(m: Modelo, contorno: V[], y0: number, y1: number, color: string) {
  return m.add(saca(forma(contorno.map(([x, z]) => [x, -z])), y1 - y0).rotateX(-Math.PI / 2), color, 0, y0, 0)
}
/** Piso que sigue el terreno sobre un cuadrilátero de esquinas en orden. */
function firme(t: Taller, [a, b, c, d]: Punto[], color: string, sube = 0.12, k: Clase = 'cantera') {
  const L = (p: Punto, q: Punto) => Math.hypot(p[0] - q[0], p[1] - q[1])
  sabana(t[k], color, Math.ceil(L(a, b) / 4), Math.ceil(L(b, c) / 4), (u, v) => { const [x, n] = [0, 1].map(e => (a[e] * (1 - u) + b[e] * u) * (1 - v) + (d[e] * (1 - u) + c[e] * u) * v); return [x, t.suelo(x, n) + sube, -n] })
}
const medioPunto = (w: number, h: number, e = 0) => new THREE.Shape().moveTo(-w / 2 - e, 0).lineTo(-w / 2 - e, h - w / 2).absarc(0, h - w / 2, w / 2 + e, Math.PI, 0, true).lineTo(w / 2 + e, 0).closePath() as THREE.Shape
/** Vano de medio punto con jambas y rosca. */
function arco(l: Lienzo, a: number, y: number, w: number, h: number, marco: string, o: { f?: number; color?: string; ancho?: number; vuelo?: number; puerta?: boolean } = {}) {
  const f = o.f ?? 0, e = o.ancho ?? 0.3, r = w / 2, s = new THREE.Shape()
  if (o.puerta) {
    const g = new THREE.ShapeGeometry(medioPunto(w, h), 10), uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h)
    l.pon(labrada(g, Talla.puerta), o.color ?? MADERA, a, y, f + 0.04)
  } else l.pon(new THREE.ShapeGeometry(medioPunto(w, h), 10), o.color ?? NEGRO, a, y, f + 0.04)
  if (!e) return
  s.moveTo(-r - e, 0).lineTo(-r - e, h - r).absarc(0, h - r, r + e, Math.PI, 0, true).lineTo(r + e, 0).lineTo(r, 0).lineTo(r, h - r).absarc(0, h - r, r, 0, Math.PI, false).lineTo(-r, 0).closePath()
  l.pon(saca(s, o.vuelo ?? 0.14, 10), marco, a, y, f)
}
/** Ventana recta con marco y repisón. */
function ventana(l: Lienzo, a: number, y: number, w: number, h: number, marco: string, o: { ancho?: number; color?: string; rejas?: number; f?: number } = {}) {
  const e = o.ancho ?? 0.22, f = o.f ?? 0
  l.bloque(a - w / 2, a + w / 2, y, y + h, f, f + 0.04, o.color ?? NEGRO)
  if (e) { for (const s of [-1, 1]) l.bloque(a + s * (w + e) / 2 - e / 2, a + s * (w + e) / 2 + e / 2, y, y + h, f, f + 0.14, marco); l.bloque(a - w / 2 - e, a + w / 2 + e, y + h, y + h + e, f, f + 0.16, marco).bloque(a - w / 2 - e - 0.08, a + w / 2 + e + 0.08, y - 0.2, y, f, f + 0.24, marco) }
  for (let i = 1; i <= (o.rejas ?? 0); i++) { const x = a - w / 2 + w * i / (o.rejas! + 1); l.bloque(x - 0.02, x + 0.02, y, y + h, f + 0.06, f + 0.1, HIERRO) }
}
/** Vitral redondo con aro de cantera. */
function oculo(t: Taller, l: Lienzo, v: Lienzo, a: number, y: number, r: number, aro: number, marco: string, color: string) {
  const s = new THREE.Shape().absarc(0, 0, r + aro, 0, Math.PI * 2, false) as THREE.Shape
  s.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true) as THREE.Path)
  l.pon(saca(s, 0.16, 16), marco, a, y, 0)
  v.pon(new THREE.CircleGeometry(r, 24), color, a, y, 0.05)
  for (const i of rango(6)) l.pon(new THREE.BoxGeometry(r * 2, 0.035, 0.03).rotateZ(i * Math.PI / 6), '#3a4a63', a, y, 0.08)
  l.pon(new THREE.CircleGeometry(r * 0.17, 10), '#33456b', a, y, 0.105).pon(new THREE.TorusGeometry(r * 0.6, 0.03, 3, 20), '#3a4a63', a, y, 0.08)
}
/** Remate torneado de copa con su dado. */
function perilla(m: Modelo, x: number, z: number, y: number, h: number, color: string) {
  m.caja(h * 0.36, h * 0.36, y, y + h * 0.2, x, z, color)
  m.add(new THREE.LatheGeometry(v2([[h * 0.1, h * 0.2], [h * 0.09, h * 0.3], [h * 0.22, h * 0.46], [h * 0.2, h * 0.58], [h * 0.08, h * 0.64], [h * 0.12, h * 0.76], [0, h]]), 6), color, x, y, z)
}
function cruz(m: Modelo, x: number, z: number, y: number, h: number, o: { piedra?: string; doble?: boolean; ancho?: number } = {}) {
  const c = o.piedra ?? HIERRO, g = o.ancho ?? (o.piedra ? h * 0.15 : 0.09)
  m.caja(g, g, y, y + h, x, z, c).caja(h * 0.58, g, y + h * 0.6, y + h * 0.6 + g, x, z, c)
  if (o.doble) m.caja(h * 0.36, g, y + h * 0.8, y + h * 0.8 + g, x, z, c)
}
function campana(m: Modelo, x: number, z: number, y: number, h: number) {
  m.add(new THREE.LatheGeometry(v2([[h * 0.52, 0], [h * 0.42, h * 0.16], [h * 0.32, h * 0.5], [h * 0.28, h * 0.84], [0, h]]), 10), BRONCE, x, y, z)
}
/** Un lado de prisma: el paño que mira hacia `giro` a la distancia `r` del eje. */
function cara(m: Modelo, x: number, z: number, giro: number, r: number, largo: number) {
  const s = Math.sin(giro), c = Math.cos(giro), px = x + s * r, pz = z + c * r
  return new Lienzo(m, [px - c * largo / 2, -(pz + s * largo / 2)], [px + c * largo / 2, -(pz - s * largo / 2)], 0)
}
/** Paño de campanario con el arco abierto de lado a lado. */
function panoArco(l: Lienzo, y: number, w: number, h: number, vano: number, base: number, alto: number, grueso: number, color: string, dentro: string) {
  const s = forma([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]), r = vano / 2, hueco = () => new THREE.Path().moveTo(-r, base).lineTo(-r, base + alto - r).absarc(0, base + alto - r, r, Math.PI, 0, true).lineTo(r, base).closePath() as THREE.Path
  s.holes.push(hueco())
  l.pon(saca(s, grueso, 8), color, l.largo / 2, y, -grueso)
  // Rosca e intradós de otro color, apenas por dentro del hueco
  const q = new THREE.Shape().moveTo(-r, base).lineTo(-r, base + alto - r).absarc(0, base + alto - r, r, Math.PI, 0, true).lineTo(r, base).lineTo(r - 0.06, base).lineTo(r - 0.06, base + alto - r).absarc(0, base + alto - r, r - 0.06, 0, Math.PI, false).lineTo(-r + 0.06, base).closePath() as THREE.Shape
  l.pon(saca(q, grueso + 0.02, 8), dentro, l.largo / 2, y, -grueso)
}
type Cuerpo = { w: number; alto: number; basa: number; vano: number; arco: number; color: string; marco: string; dentro?: string; reja?: boolean }
/** Cuerpo de campanas de planta cuadrada: basamento, un arco por cara, pilastras en las esquinas y cornisa. Devuelve la altura de arriba. */
function campanario(m: Modelo, x: number, z: number, y: number, o: Cuerpo) {
  const { w, basa } = o, y1 = y + o.alto, h = o.alto - basa - 0.45, g = w * 0.15
  m.caja(w + 0.2, w + 0.2, y, y + basa - 0.18, x, z, o.color).caja(w + 0.42, w + 0.42, y + basa - 0.18, y + basa, x, z, o.marco)
  for (const i of rango(4)) {
    const l = cara(m, x, z, i * Math.PI / 2, w / 2, w), im = y + basa + o.arco - o.vano / 2
    panoArco(l, y + basa, i % 2 ? w - g * 2 : w, h, o.vano, 0.02, o.arco, g, o.color, o.dentro ?? o.marco)
    for (const s of [-1, 1]) { const a = w / 2 + s * (w / 2 - (w - o.vano) * 0.17); l.bloque(a - (w - o.vano) * 0.17, a + (w - o.vano) * 0.17, y + basa, y1 - 0.45, 0, 0.12, o.marco).bloque(w / 2 + s * w / 2 - (s > 0 ? (w - o.vano) / 2 : 0.05), w / 2 + s * w / 2 + (s > 0 ? 0.05 : (w - o.vano) / 2), im - 0.16, im + 0.04, 0, 0.2, o.marco) }
    if (o.reja) l.bloque(w / 2 - o.vano / 2, w / 2 + o.vano / 2, y + basa + 0.85, y + basa + 0.92, -0.2, -0.14, HIERRO).bloque(w / 2 - o.vano / 2, w / 2 + o.vano / 2, y + basa + 0.45, y + basa + 0.5, -0.2, -0.14, HIERRO)
  }
  m.caja(w + 0.3, w + 0.3, y1 - 0.45, y1 - 0.25, x, z, o.marco).caja(w + 0.7, w + 0.7, y1 - 0.25, y1, x, z, o.marco)
  campana(m, x, z, y + basa + o.arco * 0.42, o.vano * 0.62)
  viga(m, [x - w / 2 + 0.1, y + basa + o.arco * 0.42 + o.vano * 0.64, z], [x + w / 2 - 0.1, y + basa + o.arco * 0.42 + o.vano * 0.64, z], 0.14, 0.14, '#5b4334')
  return y1
}
/** Cúpula con nervios. */
function media(m: Modelo, x: number, z: number, y: number, r: number, alto: number, color: string, nervio?: string, lados = 32) {
  m.add(new THREE.SphereGeometry(r, lados, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, alto / r, 1), color, x, y, z)
  if (nervio) for (const i of rango(8)) m.add(new THREE.TorusGeometry(r, 0.12, 4, 9, Math.PI / 2 * 0.97).scale(1, alto / r, 1), nervio, x, y, z, (i + 0.5) * Math.PI / 4)
}
function linterna(m: Modelo, x: number, z: number, y: number, r: number, h: number, color: string, tapa: string, alta: number) {
  m.prisma(r * 1.25, 8, y - 0.3, y + 0.16, x, z, color).prisma(r * 1.06, 8, y + 0.16, y + h, x, z, color).prisma(r * 1.35, 8, y + h, y + h + 0.16, x, z, color)
  for (const i of rango(8)) { const L = r * 0.828; arco(cara(m, x, z, i * Math.PI / 4, r, L), L / 2, y + 0.28, L * 0.5, h * 0.68, color, { ancho: 0 }) }
  m.cupula(r * 1.12, y + h + 0.16, r * 0.95, x, z, tapa, 16)
  cruz(m, x, z, y + h + 0.1 + r * 0.95, alta)
}
/** Portada de un cuerpo: puerta de arco entre pilastras, entablamento y cornisa. `f` es el paño. Devuelve la altura de la cornisa. */
function portada(l: Lienzo, a: number, y: number, o: { w: number; h: number; ancho: number; alto: number; marco: string; hoja?: string; pilastra?: number; enjutas?: boolean; vuelo?: number }) {
  const { w, h, ancho, alto, marco } = o, p = o.pilastra ?? 0.55, v = o.vuelo ?? 0.2
  // Tablero del que salen las pilastras, con el arco recortado
  const c = new THREE.Shape().moveTo(-ancho / 2, 0).lineTo(-w / 2, 0).lineTo(-w / 2, h - w / 2).absarc(0, h - w / 2, w / 2, Math.PI, 0, true).lineTo(w / 2, 0).lineTo(ancho / 2, 0).lineTo(ancho / 2, alto - 0.9).lineTo(-ancho / 2, alto - 0.9).closePath() as THREE.Shape
  l.pon(saca(c, v, 10), marco, a, y, 0)
  arco(l, a, y, w, h, marco, { ancho: 0.26, vuelo: v + 0.12, puerta: true, color: o.hoja })
  for (const q of [-1, 1]) {
    l.pilastra(a + q * (ancho / 2 - p / 2 - 0.05), y, y + alto - 0.9, p, marco, v + 0.16)
    if (o.enjutas) l.pon(labrada(new THREE.CircleGeometry(0.3, 10), Talla.hojas), marco, a + q * (w / 2 + 0.05), y + h - 0.1, v + 0.03)
  }
  l.pon(labrada(new THREE.BoxGeometry(0.34, 0.6, 0.2), Talla.hojas), marco, a, y + h + 0.1, v + 0.16)
  l.bloque(a - ancho / 2 - 0.05, a + ancho / 2 + 0.05, y + alto - 0.9, y + alto - 0.3, 0, v + 0.14, marco)
  l.moldura(a - ancho / 2 - 0.35, a + ancho / 2 + 0.35, y + alto, 0.42, 0.5, v, marco)
  return y + alto
}
/** Escalones rectos frente a un muro, bajando hacia +z. */
const gradas = (m: Modelo, x: number, z: number, w: number, n: number, y: number, color: string, huella = 0.3, alto = 0.16) => { for (const i of rango(n)) m.caja(w + (n - 1 - i) * 0.24, (n - i) * huella, y - 1.5, y + (i + 1) * alto, x, z + (n - i) * huella / 2, color) }
/** Copa de ramilletes: bolas de luz pareja y, encima, hojas sueltas que rompen el contorno. Cada bola es [x, y, z, radio, alto, tono]. */
function follaje(t: Taller, bolas: number[][], tonos: string[], hojas: number, largo: number, x: number, y: number, z: number) {
  const azar = (n: number) => { const v = Math.sin(n * 127.1 + x * 3.7) * 43758.5453; return v - Math.floor(v) }
  tonos.forEach((color, k) => {
    const pos: number[] = [], nor: number[] = []
    bolas.forEach(([bx, by, bz, r, h, tono], b) => {
      if (tono === k) {
        const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position
        for (let i = 0; i < p.count; i++) {
          const [a, c, e] = [p.getX(i), p.getY(i), p.getZ(i)], f = 1 + 0.13 * Math.sin(a * 5 + c * 4 + b) * Math.cos(e * 5 - c * 3)
          pos.push(bx + a * f * r, by + c * f * h, bz + e * f * r); nor.push(a, c, e)
        }
      }
      // Las hojas llevan otro verde que su bola, para que se lean
      if ((tono + 1) % tonos.length === k) for (let i = 0; i < hojas; i++) {
        const u = b * 91 + i * 7, a = azar(u) * 6.283, c = azar(u + 1) * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - c * c)), n = [Math.cos(a) * q, c, Math.sin(a) * q], v = azar(u + 2) * 6.283, L = largo * (0.7 + azar(u + 3) * 0.7)
        const T = [-Math.sin(a) * Math.cos(v) - n[0] * c * Math.sin(v), q * Math.sin(v), Math.cos(a) * Math.cos(v) - n[2] * c * Math.sin(v)], C = [bx + n[0] * r * 0.97, by + n[1] * h * 0.97, bz + n[2] * r * 0.97]
        const P = (d: number, e: number, lado: number) => [0, 1, 2].map(m => C[m] + n[m] * d + T[m] * e + (n[(m + 1) % 3] * T[(m + 2) % 3] - n[(m + 2) % 3] * T[(m + 1) % 3]) * lado)
        pos.push(...P(L * 0.04, -L * 0.4, L * 0.4), ...P(L * 0.04, -L * 0.4, -L * 0.4), ...P(L * 0.2, L * 0.7, 0)); for (let m = 0; m < 3; m++) nor.push(...n)
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
    t.liso.add(g, color, x, y, z)
  })
}
function arbol(t: Taller, x: number, n: number, h: number, r: number) { t.arbol(x, n, h, r / h / 0.37) }
function cipres(t: Taller, x: number, n: number, h: number, r: number) {
  const b = t.suelo(x, n)
  t.liso.prisma(0.22, 6, b - 0.5, b + 1.4, x, -n, '#6f5b46')
  follaje(t, [[0.3, 0.92, 0.24], [0.42, 1, 0.3], [0.58, 0.88, 0.28], [0.74, 0.64, 0.22], [0.87, 0.38, 0.14]].map(([y, k, a], i) => [Math.sin(i * 4) * 0.08, h * y, Math.cos(i * 4) * 0.08, r * k, h * a, i % 2]), ['#4b5b42', '#55654a'], 110, r * 0.19, x, b, -n)
}

// ---------- La Inmaculada ----------

/** Planta de abanico: el vértice queda atrás y el frente es un arco de radio R. Ángulos desde el eje, hacia la derecha del espectador. */
function inmaculada(t: Taller) {
  const R = 33.8, OCRE = '#dfc083', BLANCO = '#f2eee4', LOSA = '#ded8cb', CANTO = '#94795f', EXTREMO = 39.5 * RAD, MURO = 37 * RAD, PISO = 3.8, ALERO = 7.1
  // Explanada pavimentada hasta la banqueta, con el árbol junto a la escalinata
  firme(t, [[1939.8, -232], [1993.5, -236.4], [1993.5, -224.2], [1941.2, -215]], '#a39c91', 0.1, 'muro')
  firme(t, [[1941.2, -215], [1962, -218.6], [1960, -193], [1943, -193]], '#a39c91', 0.1, 'muro')
  arbol(t, 1960.5, -223.5, 6.6, 2.5)
  t.aparte(1955.9, -211.2, 216.5, s => {
    const P = (a: number, r: number, y: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r - R]
    const sube = (a: number, r: number) => {
      const u = Math.max(0, (Math.abs(a) / EXTREMO - 0.085) / 0.915), f = 0.15 * (1 - u) ** 14 + 0.72 * (1 - u) ** 2.6 + 0.13 * (1 - u), g = 0.12 + 0.88 * Math.min(1, Math.max(0, r - 5) / 28) ** 0.6
      return 13.2 + 7.7 * f * g
    }
    const arcoDe = (r: number, a0: number, a1: number, n: number): V[] => rango(n + 1).map(i => { const p = P(a0 + (a1 - a0) * i / n, r, 0); return [p[0], p[2]] })
    // Zócalo ocre de la cenaduría, con sus dos alas hacia la calle y la escalinata entre ellas
    const esc = 5.6, frente = 3.7
    bloque(s.liso, [...arcoDe(33.2, -EXTREMO, EXTREMO, 14), ...arcoDe(6, EXTREMO, -EXTREMO, 4)].map(([x, z]) => [x, z > -3.4 && Math.abs(x) < esc + 0.1 ? -3.4 : z]), -3, PISO - 0.02, OCRE)
    for (const q of [-1, 1]) {
      const ala: V[] = [[q * esc, -3.4], [q * esc, frente], [q * (esc + 1), frente], ...rango(5).map(i => { const u = i / 4; return [q * (esc + 1 + (19.9 - esc) * u), frente - 11 * u ** 1.25] as V }), [q * 20, -9]]
      bloque(s.liso, ala, -3, PISO, OCRE)
      const canto = [[q * esc, -3.4], ...ala.slice(1, 9)] as V[]
      canto.slice(1).forEach((b, i) => { const a = canto[i]; viga(s.liso, [a[0], PISO + 0.5, a[1]], [b[0], PISO + 0.5, b[1]], 0.28, 1.04, OCRE); viga(s.liso, [a[0], PISO + 1.06, a[1]], [b[0], PISO + 1.06, b[1]], 0.36, 0.1, '#e9d5a6') })
      // Cortinas de los locales
      for (const i of [3, 5, 6]) { const [a, b] = [ala[i], ala[i + 1]], l = q > 0 ? s.lienzo('muro', [[a[0], -a[1]], [b[0], -b[1]]]) : s.lienzo('muro', [[b[0], -b[1]], [a[0], -a[1]]]); l.bloque(l.largo / 2 - 1.35, l.largo / 2 + 1.35, 0.05, 2.7, 0, 0.06, '#cfc4ad'); for (const k of rango(8)) l.bloque(l.largo / 2 - 1.3, l.largo / 2 + 1.3, 0.3 + k * 0.3, 0.33 + k * 0.3, 0.06, 0.09, '#a99f8a') }
      viga(s.muro, [q * 1.9, 1, frente + 0.1], [q * 1.9, PISO + 0.9, -3.2], 0.07, 0.07, '#caa24b')
      for (const i of rango(5)) viga(s.muro, [q * 1.9, i * PISO / 4, frente - i * 1.75], [q * 1.9, 0.95 + i * PISO / 4, frente - i * 1.75], 0.06, 0.06, '#caa24b')
    }
    for (const i of rango(22)) s.muro.caja(esc * 2, 0.34 + (i ? 0 : 0.3), i ? i * PISO / 22 - 0.4 : -2, (i + 1) * PISO / 22, 0, frente - 0.17 - i * 7.1 / 22, i % 2 ? '#a79e93' : '#b3aa9e')
    s.muro.caja(esc * 2, 3, PISO - 0.6, PISO, 0, -4.9, '#b3aa9e')
    // Planta alta remetida: cancel oscuro, puertas de madera y arco luminoso del acceso
    const cerca = (r: number, a0: number, a1: number, y0: number, y1: number, color: string, k: Clase, n = 12) => sabana(s[k], color, n, 1, (u, v) => P(a0 + (a1 - a0) * u, r, y0 + (y1 - y0) * v))
    cerca(28.4, -MURO, MURO, PISO - 0.1, ALERO, '#39434c', 'vidrio', 16)
    for (const a of [-9, -4.6, 0, 4.6, 9]) cerca(28.5, (a - 1.9) * RAD, (a + 1.9) * RAD, PISO, PISO + 2.7, a ? '#8a4433' : '#a56a45', 'liso', 2)
    for (const i of rango(13)) { const a = -MURO + i * MURO / 6, p = P(a, 28.7, 0); s.muro.caja(0.35, 0.35, PISO, ALERO, p[0], p[2], '#d9d2c4', a) }
    // Cuerpo blanco volado: costados, frente curvo y plafón
    for (const q of [-1, 1]) sabana(s.liso, BLANCO, 10, 3, (u, v) => { const r = q > 0 ? 32.7 - u * 26.7 : 6 + u * 26.7, y0 = PISO - 0.1; return P(q * MURO, r, y0 + (sube(q * MURO, r) - y0) * v) })
    sabana(s.liso, BLANCO, 4, 1, (u, v) => P(MURO - u * MURO * 2, 6, v ? 14.4 : -2))
    sabana(s.liso, BLANCO, 56, 1, (u, v) => { const a = MURO * (u * 2 - 1); return P(a, 32.7, v ? sube(a, 34) - 0.1 + Math.max(0, 1 - (a / (0.09 * EXTREMO)) ** 2) : ALERO) })
    sabana(s.liso, '#cfc9bd', 24, 1, (u, v) => P(MURO * (u * 2 - 1), 28.3 + (1 - v) * 4.4, ALERO))
    // Cubierta de carpa: losa de arriba, canto y plafón del alero
    const borde = (a: number) => 34.3 + 1.1 * (Math.abs(a) / EXTREMO) ** 3
    sabana(s.muro, LOSA, 56, 9, (u, v) => { const a = EXTREMO * (u * 2 - 1), r = borde(a) + (5.2 - borde(a)) * v; return P(a, r, sube(a, r) + 0.34) }, true)
    sabana(s.muro, CANTO, 56, 1, (u, v) => { const a = EXTREMO * (u * 2 - 1); return P(a, borde(a), sube(a, borde(a)) - 0.02 + v * 0.36) })
    sabana(s.muro, BLANCO, 56, 1, (u, v) => { const a = EXTREMO * (u * 2 - 1); return P(a, 32.4 + (borde(a) - 32.4) * v, sube(a, 32.4 + (borde(a) - 32.4) * v) - 0.02) })
    for (const q of [-1, 1]) {
      sabana(s.muro, CANTO, 9, 1, (u, v) => { const r = q > 0 ? 35.4 - u * 30.2 : 5.2 + u * 30.2; return P(q * EXTREMO, r, sube(EXTREMO, r) - 0.02 + v * 0.36) })
      sabana(s.muro, BLANCO, 9, 1, (u, v) => { const r = 5.2 + u * 30.2, a = q > 0 ? EXTREMO - (EXTREMO - MURO) * v : -MURO - (EXTREMO - MURO) * v; return P(a, r, sube(EXTREMO, r) - 0.02) })
      // Aletas que escapan a los lados del pico
      const a = q * 0.088 * EXTREMO, y = sube(a, 34)
      s.muro.add(saca(forma([[0.2, -0.5], [1.9, 0.62], [1.6, 0.8], [-6, 0.4], [-6, -0.3]]), 0.3).rotateY(-Math.PI / 2 + a), BLANCO, ...P(a, 32.9, y + 0.1))
    }
    const pico = sube(0, 34), w = 0.088 * EXTREMO * 33
    s.liso.add(saca(new THREE.Shape().moveTo(-w, -0.5).lineTo(-w, 0.2).quadraticCurveTo(0, 1.6, w, 0.2).lineTo(w, -0.5).closePath() as THREE.Shape, 5, 10), BLANCO, 0, pico, -6.25)
    // Cruz de madera
    const zc = -R + 32.7 + 0.12
    s.liso.caja(0.26, 0.2, pico - 4.7, pico - 0.1, 0, zc, '#a8805f').caja(2.7, 0.2, pico - 1.85, pico - 1.58, 0, zc, '#a8805f')
    // Vitral: cielo azul, suelo rojizo y personajes a los lados del medallón
    const V0 = 10.5, AV = 28.5 * RAD, techo = (a: number) => { const u = Math.abs(a) / AV; return V0 + 1.35 + 3.75 * (0.5 + 0.5 * Math.cos(Math.PI * Math.max(0, u - 0.1) / 0.9)) ** 0.9 }
    const TINTAS = ['#33498a', '#26366c', '#4460a2', '#6f8dc0', '#99503c', '#c4814c', '#efe8da', '#b34d40', '#d6b062'], cuadros: number[][] = TINTAS.map(() => []), nu = 84, nv = 13
    const figuras: [number, number, number][] = [[-22, 1.5, 6], [-18.5, 1.9, 8], [-15, 2.1, 7], [-11.5, 2.2, 8], [-8, 2.1, 6], [8.5, 2, 6], [11, 1.7, 3], [15, 3, 7], [17, 2.6, 7], [20.5, 1.9, 6], [23.5, 1.4, 8]]
    for (const i of rango(nu)) for (const j of rango(nv)) {
      const a0 = -AV + i * AV * 2 / nu, a1 = a0 + AV * 2 / nu, am = (a0 + a1) / 2, y = (a: number, k: number) => V0 + (techo(a) - V0) * k / nv, h = y(am, j + 0.5) - V0, g = am / RAD
      let c = [0, 1, 0, 2, 1, 0, 3, 0, 2][(i * 7 + j * 5 + (i * j) % 4) % 9]
      if (Math.abs(((Math.atan2(h - 2.6, g * 0.57) / Math.PI * 12) % 2 + 2) % 2 - 1) < 0.12) c = 3
      if (h < 0.55 + 0.25 * Math.sin(i * 1.3)) c = (i + j) % 3 ? 4 : 5
      for (const [f, alto, tinta] of figuras) { const d = Math.abs(g - f), ancho = h < alto * 0.75 ? 0.85 : 0.42; if (h > 0.25 && h < alto && d < ancho) c = h > alto * 0.78 ? 6 : tinta }
      for (const [a, k] of [[a0, j], [a1, j], [a1, j + 1], [a0, j], [a1, j + 1], [a0, j + 1]]) cuadros[c].push(...P(a, 32.8, y(a, k)))
    }
    cuadros.forEach((pos, c) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals()
      // En muro y no en vidrio: así de noche conserva sus colores
      s.muro.add(g, TINTAS[c])
    })
    for (const i of rango(21)) { const a = -AV + i * AV / 10, p = P(a, 32.86, 0); s.muro.caja(0.09, 0.1, V0 - 0.05, techo(a) + 0.05, p[0], p[2], '#2c2f38', a) }
    for (const k of [0, 1.35, 2.7, 4.05]) { const m = Math.max(...rango(200).map(i => i * AV / 199).filter(a => techo(a) > V0 + k + 0.02)); for (const i of rango(12)) { const a = -m + i * m / 6, b = a + m / 6; viga(s.muro, P(a, 32.86, V0 + k), P(b, 32.86, V0 + k), 0.1, 0.08, '#2c2f38') } }
    const f = s.lienzo('muro', [[-3, R - 32.96], [3, R - 32.96]]), yo = V0 + 2.55
    f.pon(new THREE.CircleGeometry(1.8, 32), '#a9c6e2', 3, yo, 0.06).pon(new THREE.TorusGeometry(1.8, 0.1, 4, 32), '#d08a3f', 3, yo, 0.08)
    for (const i of rango(18)) f.pon(new THREE.BoxGeometry(0.05, 1.75, 0.02).translate(0, 0.9, 0).rotateZ(i * Math.PI / 9), i % 2 ? '#e6eef4' : '#e2c88e', 3, yo, 0.08)
    f.pon(new THREE.ShapeGeometry(forma([[-0.55, -1.35], [0.55, -1.35], [0.42, -0.1], [0.62, 0.35], [0.2, 0.62], [-0.2, 0.62], [-0.62, 0.35], [-0.42, -0.1]])), '#f1ece0', 3, yo, 0.12).pon(new THREE.CircleGeometry(0.27, 14), '#c99a72', 3, yo + 0.85, 0.13).pon(new THREE.ShapeGeometry(forma([[0.12, -1.3], [0.55, -1.3], [0.42, -0.1], [0.6, 0.32], [0.24, 0.58]])), '#4d7fc0', 3, yo, 0.135)
    // Campanario: dos marcos de celosía en arco, uno tras otro, con dos campanas
    const HX = 15.9, HZ = -19.5, OC = '#8f7343', TOPE = 27.5
    for (const dz of [-1.35, 1.35]) for (const [ancho, alto] of [[5, TOPE], [3.5, 18.2]] as V[]) {
      const cuerdas = ancho > 4 ? [ancho / 2, ancho / 2 - 0.75] : [ancho / 2 - 0.05], imp = alto - ancho / 2
      for (const r of cuerdas) {
        if (ancho > 4) for (const q of [-1, 1]) viga(s.muro, [HX + q * r, -1, HZ + dz], [HX + q * r, imp, HZ + dz], 0.2, 0.2, OC)
        s.muro.add(new THREE.TorusGeometry(r, 0.12, 4, 14, Math.PI), OC, HX, imp, HZ + dz)
      }
      if (ancho > 4) {
        for (const q of [-1, 1]) for (const i of rango(17)) { const y = 0.6 + i * (imp - 0.6) / 17, z = y + (imp - 0.6) / 17, [a, b] = i % 2 ? [ancho / 2, ancho / 2 - 0.75] : [ancho / 2 - 0.75, ancho / 2]; viga(s.muro, [HX + q * a, y, HZ + dz], [HX + q * b, z, HZ + dz], 0.09, 0.09, OC) }
        for (const i of rango(12)) { const a = (i + 0.5) * Math.PI / 12, b = a + (i % 2 ? 0.13 : -0.13); viga(s.muro, [HX + Math.cos(a) * 1.75, imp + Math.sin(a) * 1.75, HZ + dz], [HX + Math.cos(b) * 2.5, imp + Math.sin(b) * 2.5, HZ + dz], 0.08, 0.08, OC) }
      } else viga(s.muro, [HX - 1.8, 13.5, HZ + dz], [HX + 1.8, 13.5, HZ + dz], 0.16, 0.2, OC)
    }
    for (const q of [-1, 1]) for (const i of rango(9)) { const y = 5 + i * 2.2; viga(s.muro, [HX + q * 2.5, y, HZ - 1.35], [HX + q * 2.5, y + 2.2, HZ + 1.35], 0.09, 0.09, OC); viga(s.muro, [HX + q * 2.5, y + 2.2, HZ - 1.35], [HX + q * 2.5, y, HZ + 1.35], 0.09, 0.09, OC); viga(s.muro, [HX + q * 2.5, y, HZ - 1.35], [HX + q * 2.5, y, HZ + 1.35], 0.1, 0.1, OC) }
    for (const i of rango(9)) { const a = (i + 0.5) * Math.PI / 9; viga(s.muro, [HX + Math.cos(a) * 2.5, TOPE - 2.5 + Math.sin(a) * 2.5, HZ - 1.35], [HX + Math.cos(a) * 2.5, TOPE - 2.5 + Math.sin(a) * 2.5, HZ + 1.35], 0.1, 0.1, OC) }
    for (const y of [TOPE - 3.2, 15.6]) { viga(s.muro, [HX - 1.7, y + 1.1, HZ], [HX + 1.7, y + 1.1, HZ], 0.14, 0.14, OC); campana(s.cantera, HX, HZ, y, 1.05) }
  }, Math.min(t.suelo(1953, -215), t.suelo(1962, -218), t.suelo(1948, -207)))
}

// ---------- Lourdes ----------

function lourdes(t: Taller) {
  const CREMA = '#efe0ba', C = '#bfa294', W = 11.6, H = 10.5, b = t.suelo(1083.5, 43.8)
  t.aparte(1084.25, 43.36, 289.6, s => {
    const l = s.lienzo('cantera', [[-W / 2, 0], [W / 2, 0]]), m = s.lienzo('liso', [[-W / 2, 0], [W / 2, 0]]), v = s.lienzo('vidrio', [[-W / 2, 0], [W / 2, 0]]), a = W / 2
    // Imafronte con hombros, rampas y copete recto
    const perfil: V[] = [[-W / 2, H], [-3.15, H], [-1.6, 12.9], [-0.95, 12.9], [-0.95, 14.1], [0.95, 14.1], [0.95, 12.9], [1.6, 12.9], [3.15, H], [W / 2, H]]
    m.pon(saca(forma([[-W / 2 - 0.18, -3], [W / 2 + 0.18, -3], ...[...perfil].reverse()]), 1.1), CREMA, a, 0, -1.1)
    perfil.slice(1).forEach((q, i) => { const p = perfil[i]; viga(s.cantera, [p[0] - (p[1] === q[1] ? 0.12 : 0), p[1] + 0.08, -0.5], [q[0] + (p[1] === q[1] ? 0.12 : 0), q[1] + 0.08, -0.5], 1.5, 0.2, '#8f7f74') })
    s.cantera.add(new THREE.SphereGeometry(0.36, 12, 8), C, 0, 14.5, -0.5); cruz(s.cantera, 0, -0.5, 14.75, 1.7, { piedra: C, ancho: 0.18 })
    portada(l, a, 0.12, { w: 2.65, h: 5.3, ancho: 4.7, alto: 7, marco: C, hoja: '#5d3b2f', pilastra: 0.62, vuelo: 0.14 })
    l.bloque(a - 2.5, a + 2.5, -1.5, 0.12, 0, 0.55, '#a08f84')
    // Remates de balaustre
    for (const q of [-1, 1]) l.pon(saca(new THREE.Shape(new THREE.SplineCurve(v2([[0.34, 0], [0.34, 0.5], [0.16, 0.62], [0.36, 0.95], [0.13, 1.35], [0.32, 1.75], [0.12, 2.15], [0.16, 2.5], [0, 2.75]])).getPoints(26).concat(new THREE.SplineCurve(v2([[0, 2.75], [-0.16, 2.5], [-0.12, 2.15], [-0.32, 1.75], [-0.13, 1.35], [-0.36, 0.95], [-0.16, 0.62], [-0.34, 0.5], [-0.34, 0]])).getPoints(26).slice(1))), 0.2), C, a + q * 1.9, 7.12, 0)
    oculo(s, l, v, a, 9.65, 0.78, 0.24, C, '#5b7fc4')
    for (const [x, w] of [[1.7, 1.15], [9.5, 1.2]]) l.bloque(x - w / 2, x + w / 2, 1.6, 2.6, 0, 0.08, '#8d7d68').bloque(x - w / 2 + 0.08, x + w / 2 - 0.08, 1.68, 2.52, 0.08, 0.1, '#e8e4da')
    // Torrecitas con cupulín de azulejo ajedrezado
    for (const q of [-1, 1]) {
      const x = q * 4.72, z = -1.1
      s.liso.caja(2.1, 2.2, -3, H, x, z, CREMA); s.cantera.caja(2.5, 2.6, H - 0.02, H + 0.22, x, z, '#8f7f74')
      const y = campanario(s.cantera, x, z, H + 0.2, { w: 1.75, alto: 3.3, basa: 0.35, vano: 0.88, arco: 2.1, color: C, marco: '#c9afa1' })
      const nu = 16, nv = 5, claro: number[] = [], azul: number[] = []
      for (const j of rango(nv)) for (const i of rango(nu)) for (const [d, e] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const g = (i + d) / nu * Math.PI * 2, h = (j + e) / nv * Math.PI / 2; ((i + j) % 2 ? azul : claro).push(Math.sin(g) * Math.cos(h) * 0.78, Math.sin(h) * 0.75, Math.cos(g) * Math.cos(h) * 0.78) }
      for (const [pos, k] of [[claro, '#eef0f0'], [azul, '#5a78b5']] as [number[], string][]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); s.cantera.add(g, k, x, y, z) }
      perilla(s.cantera, x, z, y + 0.68, 0.85, C)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) perilla(s.cantera, x + sx * 0.85, z + sz * 0.85, y, 0.62, C)
    }
    // Nave con bóveda baja, contrafuertes y lunetos
    const L = 28, n = 9.8
    s.liso.caja(n, L - 1, -3, 8.6, 0, -L / 2 - 0.5, CREMA); s.cantera.caja(n + 0.3, L - 0.9, 8.6, 8.85, 0, -L / 2 - 0.5, C)
    const sec: V[] = rango(13).map(i => { const u = i / 12 * 2 - 1; return [-u * 4.4, 1.7 * Math.sqrt(1 - u * u)] })
    s.cantera.add(saca(forma(sec), L - 2), '#b98a77', 0, 8.8, -L)
    for (const q of [-1, 1]) for (const i of rango(4)) { const z = -3.6 - i * 6.6; s.liso.caja(0.8, 1, -3, 7.8, q * (n / 2 + 0.35), z, CREMA); s.cantera.caja(0.95, 1.15, 7.8, 7.98, q * (n / 2 + 0.35), z, C); if (i < 3) ventana(cara(s.cantera, 0, z - 3.3, q * Math.PI / 2, n / 2, 3), 1.5, 5.6, 1.1, 1.5, C) }
    // Anexo bajo a la izquierda, con su puerta de cantera
    s.liso.caja(8, 13, -3, 5.3, -W / 2 - 4, -7, CREMA); s.cantera.caja(8.1, 13.2, 5.3, 5.45, -W / 2 - 4, -7, C).caja(7.4, 12.4, 5.44, 5.5, -W / 2 - 4, -7, '#b98a77')
    const z = s.lienzo('cantera', [[-W / 2 - 8, 0.5], [-W / 2, 0.5]])
    z.vano(4.6, 1.2, 0.1, 2.9, { puerta: true, marco: C }); ventana(z, 1.7, 1.2, 1.1, 1.6, C, { rejas: 4 })
  }, b)
  firme(t, [[1080.6, 38.6], [1082.6, 38], [1089.2, 56.6], [1087.2, 57.3]], '#b5a599', 0.15)
  // Jardín arbolado en el resto del predio, con barda baja a la calle del norte y al oriente
  const prado: Punto[] = [[1110.5, 28], [1141.3, 12.7], [1156.5, 48.2], [1106, 52.7]]
  firme(t, [[1109, 30], [1140.8, 13.4], [1155.9, 47.6], [1102, 52.6]], '#83985f', 0.14, 'liso')
  firme(t, [[1091, 44.5], [1109, 38.5], [1103, 52.4], [1093.5, 55.7]], '#83985f', 0.13, 'liso')
  for (const [p, q] of [[prado[0], prado[1]], [prado[1], prado[2]], [prado[2], prado[3]], [prado[3], [1096.5, 55]]] as [Punto, Punto][]) {
    const l = t.lienzo('liso', [p, q]), c = t.lienzo('cantera', [p, q]), k = Math.ceil(l.largo / 6)
    for (const i of rango(k)) { const a = i * l.largo / k, w = l.largo / k, [x, z] = l.en(a + w / 2, 0), y = t.suelo(x, -z); l.bloque(a, a + w, y - 1.5, y + 2.1, -0.25, 0, CREMA); c.bloque(a, a + w, y + 2.1, y + 2.25, -0.33, 0.08, C) }
  }
  for (const [x, n, h, r] of [[1116, 45, 10.5, 4], [1125, 49, 10, 3.8], [1136, 46, 11, 4.4], [1147, 43, 10, 3.9], [1118, 31.5, 9.8, 3.7], [1127, 23, 10.5, 4], [1138, 20, 11, 4.2], [1143, 31, 10.8, 4.2], [1106, 46, 8.6, 3]]) arbol(t, x, n, h, r)
}

// ---------- Mater Dolorosa ----------

function mater(t: Taller) {
  const BLANCO = '#e8e5de', OCRE = '#cdab7f', LOSETA = ['#a98784', '#9c7a79', '#b39289', '#94757a', '#a58073'], CREMA = '#d8c3a9', W = 23, L = 47.8, H = 16
  t.aparte(-1221.8, 30.75, 171.8, s => {
    // Caja de la nave: frente de losetas moradas y cafés, costados de piedra crema
    s.muro.caja(W - 0.1, L - 0.1, -3, H, 0, -L / 2 - 0.05, '#a58683')
    for (const q of [-1, 1]) { const l = cara(s.tosco, 0, -L / 2, q * Math.PI / 2, W / 2 - 0.1, L); l.bloque(0, L, -3, H, 0, 0.12, CREMA) }
    cara(s.tosco, 0, -L / 2, Math.PI, L / 2 - 0.1, W).bloque(0, W, -3, H, 0, 0.12, CREMA)
    s.muro.caja(W + 0.5, L + 0.5, H, H + 0.4, 0, -L / 2, '#cfc6b8').caja(W - 0.6, L - 0.6, H + 0.38, H + 0.46, 0, -L / 2, '#b9afa4')
    const f = s.lienzo('muro', [[-W / 2, 0], [W / 2, 0]]), g = s.lienzo('vidrio', [[-W / 2, 0], [W / 2, 0]]), c = W / 2
    const paso = 0.96, filas = Math.round(H / paso)
    for (const i of rango(filas)) for (const j of rango(24)) {
      const k = (i * 7 + j * 11 + (i * j) % 5) % 9, a = j * W / 24
      if (k < 5 && Math.abs(a + 0.48 - c) > 2.9) f.pon(new THREE.PlaneGeometry(W / 24 - 0.05, H / filas - 0.05), LOSETA[k], a + W / 48, (i + 0.5) * H / filas, 0.03)
    }
    // Ventanas de dos por tres paños junto a la torre y pórtico blanco
    for (const q of [-1, 1]) {
      const a = c + q * 4.1
      g.bloque(a - 0.95, a + 0.95, 5.4, 13.7, 0.04, 0.08, '#41525c')
      f.bloque(a - 1.1, a - 0.95, 5.3, 13.85, 0, 0.3, BLANCO).bloque(a + 0.95, a + 1.1, 5.3, 13.85, 0, 0.3, BLANCO).bloque(a - 1.1, a + 1.1, 13.7, 13.9, 0, 0.32, BLANCO).bloque(a - 1.35, a + 1.35, 5, 5.4, 0, 0.4, BLANCO).bloque(a - 0.06, a + 0.06, 5.4, 13.7, 0.08, 0.2, BLANCO)
      for (const y of [8.15, 10.95]) f.bloque(a - 0.95, a + 0.95, y - 0.07, y + 0.07, 0.08, 0.2, BLANCO)
      f.bloque(a - 1.6, a + 1.6, 0.1, 3.2, 0.03, 0.08, '#4e3b34').bloque(a - 1.75 + (q > 0 ? 3.2 : 0), a - 1.45 + (q > 0 ? 3.2 : 0), -1, 3.6, 0, 0.7, BLANCO)
      for (const k of rango(5)) f.bloque(a - 1.55 + k * 0.64, a - 1.5 + k * 0.64, 0.1, 3.2, 0.08, 0.12, '#35281f')
      f.bloque(Math.min(c + q * 2.9, c + q * 5.9), Math.max(c + q * 2.9, c + q * 5.9), 3.2, 3.75, 0, 0.75, BLANCO)
      f.bloque(c + q * 7.6 - 0.35, c + q * 7.6 + 0.35, 14.3, 14.9, 0.03, 0.12, '#dccfc0')
    }
    // Costados: ventanas altas y angostas, un vitral grande sobre la puerta lateral
    for (const q of [-1, 1]) {
      const l = cara(s.muro, 0, -L / 2, q * Math.PI / 2, W / 2 + 0.03, L), v = cara(s.vidrio, 0, -L / 2, q * Math.PI / 2, W / 2 + 0.03, L), X = (a: number) => q > 0 ? a : L - a
      for (const [a, w, y0, y1, m] of [[5, 1.3, 7.2, 13.2, 1], [10.5, 1.3, 7.2, 13.2, 1], [16, 1.3, 7.2, 13.2, 1], [25, 7.2, 7, 13.2, 6], [34, 1.3, 7.2, 13.2, 1], [39.5, 1.3, 7.2, 13.2, 1], [44.5, 1.3, 7.2, 13.2, 1]]) {
        const x = X(a)
        v.bloque(x - w / 2, x + w / 2, y0, y1, 0, 0.05, '#48606e')
        for (const e of [-1, 1]) l.bloque(x + e * (w / 2 + 0.09) - 0.09, x + e * (w / 2 + 0.09) + 0.09, y0 - 0.15, y1 + 0.15, 0, 0.22, '#d9cfc0')
        l.bloque(x - w / 2 - 0.18, x + w / 2 + 0.18, y1, y1 + 0.18, 0, 0.24, '#d9cfc0').bloque(x - w / 2 - 0.25, x + w / 2 + 0.25, y0 - 0.2, y0, 0, 0.3, '#d9cfc0')
        for (const i of rango(m - 1)) l.bloque(x - w / 2 + (i + 1) * w / m - 0.05, x - w / 2 + (i + 1) * w / m + 0.05, y0, y1, 0.04, 0.12, '#d9cfc0')
        for (const i of [1, 2, 3]) l.bloque(x - w / 2, x + w / 2, y0 + (y1 - y0) * i / 4 - 0.05, y0 + (y1 - y0) * i / 4 + 0.05, 0.04, 0.12, '#d9cfc0')
      }
      const x = X(25); l.bloque(x - 2.2, x + 2.2, 0, 4.2, 0, 0.08, '#5d4032').bloque(x - 3, x + 3, 4.2, 4.6, 0, 0.9, BLANCO).bloque(x - 0.04, x + 0.04, 0, 4.2, 0.08, 0.12, '#33241c')
    }
    // Torre: retícula de concreto blanco; las calles de afuera van rellenas de piedra y las dos de adentro, abiertas
    const T = 6, zt = 2.35, y0 = 6.2, y1 = 28.4, n = 9, tope = 31.9, h = (y1 - y0) / n
    s.muro.caja(T - 1.4, T - 1.4, 4, y1 + 0.2, 0, zt, '#463d38')
    for (const i of rango(4)) {
      const l = cara(s.muro, 0, zt, i * Math.PI / 2, T / 2, T), k = cara(s.tosco, 0, zt, i * Math.PI / 2, T / 2, T), v = cara(s.vidrio, 0, zt, i * Math.PI / 2, T / 2, T), abajo = i === 2 ? H + 0.4 : y0
      for (const [a, b] of [[0.6, 1.62], [4.38, 5.4]]) k.bloque(a, b, abajo, y1, -0.42, -0.2, OCRE)
      for (const a of [1.72, 3, 4.28]) l.bloque(a - 0.13, a + 0.13, abajo, tope - 0.1, -0.5, -0.02, BLANCO)
      for (const j of rango(n + 1)) { const y = y0 + j * h; if (y < abajo) continue; l.bloque(0.5, T - 0.5, y - 0.13, y + 0.13, -0.5, 0.02, BLANCO) }
      // Rejillas claras a media altura en unos tramos y cancel oscuro en los de abajo
      for (const j of rango(n)) { const y = y0 + j * h; if (y < abajo - 0.1) continue; for (const [a, b] of [[1.85, 2.87], [3.13, 4.15]]) { if (j < 3) v.bloque(a, b, y + 0.13, y + h - 0.13, -0.4, -0.32, '#37454b'); else if (j % 2) l.bloque(a, b, y + 0.13, y + h * 0.5, -0.36, -0.3, '#a8b4bb') } }
      // Celosía fina de la última fila
      for (const j of rango(5)) { const y = y1 + j * (tope - y1) / 4.2; l.bloque(0.5, T - 0.5, y - 0.09, y + 0.09, -0.4, 0, BLANCO) }
      for (const j of rango(7)) { const a = 0.45 + (j + 0.5) * (T - 0.9) / 7; l.bloque(a - 0.07, a + 0.07, y1, tope - 0.1, -0.35, -0.04, BLANCO) }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      s.muro.caja(0.62, 0.62, sz < 0 ? H : -3, tope + 0.6, sx * (T / 2 - 0.29), zt + sz * (T / 2 - 0.29), BLANCO)
      s.muro.add(new THREE.CylinderGeometry(0.1, 0.42, 0.8, 4).rotateY(Math.PI / 4), BLANCO, sx * (T / 2 - 0.29), tope + 1, zt + sz * (T / 2 - 0.29))
      // Contrafuertes hasta poco más de la mitad
      s.muro.caja(0.5, 0.75, sz < 0 ? H - 1 : -3, 20.6, sx * (T / 2 + 0.22), zt + sz * (T / 2 - 0.36), BLANCO)
    }
    for (const sx of [-1, 1]) s.muro.caja(0.75, 0.5, -3, 20.6, sx * (T / 2 - 0.36), zt + T / 2 + 0.22, BLANCO)
    // Portada al pie de la torre: marco blanco, hueco remetido y panel de piedra negra
    const p = s.lienzo('muro', [[-T / 2, -(zt + T / 2)], [T / 2, -(zt + T / 2)]])
    p.bloque(0.5, T - 0.5, 3.3, 4, -4, 0.35, BLANCO).bloque(0.7, T - 0.7, 4, 5.9, -0.35, -0.05, '#4b4a4c').bloque(0.4, T - 0.4, 5.85, y0 + 0.1, -0.5, 0.1, BLANCO)
    for (const i of rango(9)) p.pon(labrada(new THREE.PlaneGeometry(0.46, 1.4), Talla.hojas), '#6a686a', 1 + i * 0.5, 4.95, -0.01)
    p.bloque(0.7, T - 0.7, 0, 3.3, -3.2, -3.1, '#3b2c26'); for (const a of [2, 3, 4]) p.bloque(a - 0.04, a + 0.04, 0, 3.3, -3.1, -3.02, '#6d5342')
    p.bloque(-1.2, T + 1.2, -1.5, 0.16, 0, 0.9, '#b9b0a5').bloque(0.4, T - 0.4, -1.5, 0.3, -3.2, 0.3, '#c5bcb0')
    // Corona de costillas y cruz
    s.muro.caja(T - 0.5, T - 0.5, tope - 0.15, tope + 0.12, 0, zt, BLANCO).prisma(1.15, 12, tope, tope + 4.2, 0, zt, '#8f8a84', 0.75)
    for (const i of rango(12)) { const a = (i + 0.5) * Math.PI / 6, q = (r: number, y: number): P3 => [Math.sin(a) * r, y, zt + Math.cos(a) * r]; viga(s.muro, q(2.35, tope), q(2.05, tope + 2.4), 0.3, 0.42, BLANCO); viga(s.muro, q(2.07, tope + 2.3), q(1.1, tope + 4.5), 0.28, 0.4, BLANCO) }
    for (const [r, y] of [[2.1, 2.2], [1.6, 3.4]]) s.muro.add(new THREE.TorusGeometry(r, 0.12, 4, 12).rotateX(Math.PI / 2), BLANCO, 0, tope + y, zt)
    s.muro.prisma(1.3, 12, tope + 4.4, tope + 4.75, 0, zt, BLANCO)
    cruz(s.muro, 0, zt, tope + 4.7, 3.7, { piedra: '#9a9690', ancho: 0.24 })
  }, t.suelo(-1221, 25))
}

// ---------- San Juan Bautista ----------

function sanJuan(t: Taller) {
  const M = '#bda697', C = '#c9afa0', ROJO = '#a55a4c', CAL = '#ebe0d2', b = t.suelo(862, 288), H = 8.4
  t.aparte(863.25, 287.95, 270.7, s => {
    const W = 7.7, l = s.lienzo('cantera', [[-W / 2, 0], [W / 2, 0]]), m = s.tosco, a = W / 2
    // Nave, crucero y ábside de mampostería con pretil recto
    for (const [w, x, z0, z1] of [[W, 0, -0.6, -17.3], [14.5, 0.25, -17.3, -25.4], [7.8, 0.1, -25.4, -34.7]]) { m.caja(w, z0 - z1, -3, H, x, (z0 + z1) / 2, M); s.cantera.caja(w + 0.3, z0 - z1 + 0.1, H, H + 0.25, x, (z0 + z1) / 2, C).caja(w - 0.7, z0 - z1 - 0.5, H + 0.24, H + 0.3, x, (z0 + z1) / 2, '#a8695a') }
    for (const z of [-4.5, -9, -13.5]) s.cantera.add(new THREE.SphereGeometry(2.5, 18, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.3, 0.8), '#a8695a', 0, H + 0.28, z)
    // Hastial de pendiente fuerte
    s.tosco.add(saca(forma([[-W / 2, -3], [W / 2, -3], [W / 2, H], [0.55, H + 3.75], [-0.55, H + 3.75], [-W / 2, H]]), 0.9), M, 0, 0, -0.9)
    for (const q of [-1, 1]) viga(s.cantera, [q * (W / 2), H + 0.12, -0.45], [q * 0.5, H + 3.9, -0.45], 1.15, 0.24, C)
    s.cantera.caja(1.3, 1.15, H + 3.74, H + 3.98, 0, -0.45, C)
    // Cruz de dos brazos y nicho en relieve
    l.bloque(a - 0.08, a + 0.08, H + 1.35, H + 2.75, 0, 0.1, C).bloque(a - 0.34, a + 0.34, H + 2.05, H + 2.2, 0, 0.1, C).bloque(a - 0.24, a + 0.24, H + 2.42, H + 2.55, 0, 0.1, C)
    l.nicho(a, H - 0.55, 0.75, 1.5, 3, 0, C)
    l.bloque(0, W, -3, 0.9, 0, 0.14, '#a8937f')
    portada(l, a, 0.1, { w: 2.1, h: 3.9, ancho: 3.8, alto: 5.2, marco: C })
    arco(l, a, 5.9, 1.05, 1.7, C, { ancho: 0.24, color: '#4d5a66' })
    perilla(s.cantera, -W / 2 + 0.45, -0.45, H + 0.25, 1.7, C); s.cantera.caja(0.95, 0.95, H, H + 0.8, -W / 2 + 0.45, -0.45, C)
    // Contrafuertes encalados junto al crucero y ventana de la nave
    for (const z of [-14.8, -16.8]) { s.liso.caja(0.9, 0.9, -3, 7.2, -W / 2 - 0.45, z, CAL); s.liso.add(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 12).rotateZ(Math.PI / 2), CAL, -W / 2 - 0.45, 7.2, z) }
    ventana(cara(s.cantera, 0, -9, -Math.PI / 2, W / 2, 4), 2, 4.6, 1.1, 1.9, C)
    for (const z of [-7, -12]) ventana(cara(s.cantera, 0, z, Math.PI / 2, W / 2, 4), 2, 5.4, 1, 1.7, C)
    // Tambor encalado con fajas, cúpula roja y linternilla
    const x = 0.35, z = -21.35, r = 4.2, y1 = H + 2.9, Lc = r * 0.8284, R = r / Math.cos(Math.PI / 8)
    s.liso.prisma(R, 8, H, y1, x, z, CAL); s.cantera.prisma(R + 0.28, 8, y1 - 0.1, y1 + 0.18, x, z, C)
    for (const i of rango(8)) {
      const p = cara(s.liso, x, z, i * Math.PI / 4, r, Lc), q = cara(s.cantera, x, z, i * Math.PI / 4, r, Lc)
      for (const e of [0.14, Lc - 0.14]) p.bloque(e - 0.14, e + 0.14, H, y1 - 0.1, 0, 0.1, '#e3d3c3')
      if (i % 2) for (const e of [1.05, Lc - 1.05]) p.bloque(e - 0.16, e + 0.16, H + 0.3, y1 - 0.5, 0, 0.12, '#e3d3c3')
      else ventana(q, Lc / 2, H + 0.95, 0.85, 1.35, CAL, { ancho: 0.12 })
    }
    media(s.liso, x, z, y1 + 0.16, 3.85, 3.3, ROJO)
    linterna(s.liso, x, z, y1 + 3.4, 0.55, 1.15, CAL, ROJO, 1.3)
    // Torre al sur de la fachada
    const w = 4, tx = W / 2 + w / 2 + 0.05, tz = -w / 2
    m.caja(w + 0.3, w + 0.3, -3, H, tx, tz - 0.05, M); s.cantera.caja(w + 0.7, w + 0.7, H, H + 0.25, tx, tz, C)
    const T = cara(s.cantera, tx, tz - 0.05, 0, w / 2 + 0.15, w); ventana(T, w / 2, 3.2, 0.6, 0.9, C); ventana(T, w / 2, 6.3, 0.6, 0.9, C)
    let y = campanario(s.cantera, tx, tz, H + 0.25, { w: 3.7, alto: 3.9, basa: 0.5, vano: 1.45, arco: 2.6, color: M, marco: C })
    y = campanario(s.cantera, tx, tz, y, { w: 3.3, alto: 4.2, basa: 0.55, vano: 1.4, arco: 2.75, color: M, marco: C, reja: true })
    s.cantera.caja(3, 3, y, y + 0.8, tx, tz, C)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.cantera.pinaculo(tx + sx * 1.4, tz + sz * 1.4, y + 0.75, 1.25, C)
    media(s.liso, tx, tz, y + 0.75, 1.15, 1.5, ROJO, undefined, 18); perilla(s.cantera, tx, tz, y + 2.15, 0.5, C); cruz(s.cantera, tx, tz, y + 2.5, 1.9)
  }, b)
  for (const [x, n, h] of [[859.8, 279.6, 14], [855.8, 278.9, 11.5]]) cipres(t, x, n, h, 0.9)
}

// ---------- Señor de la Columna ----------

function columna(t: Taller) {
  const M = '#b9978a', C = '#c4a092', ROSA = '#c59486', ROJO = '#87453d', OCRE = '#c39570', H = 9.5, W = 13.8, L = 23, b = t.suelo(661, -69)
  t.aparte(663.05, -69.05, 277, s => {
    const l = s.lienzo('cantera', [[-W / 2, 0], [W / 2, 0]]), cx = -2.1, a = W / 2 + cx, N0 = -6.5, N1 = 2.4, ap = 12.6
    // Nave: costados aplanados en ocre con guardapolvo rojo
    s.liso.caja(N1 - N0 - 0.4, L - 0.6, -3, H, (N0 + N1) / 2, -L / 2 - 0.3, OCRE); s.liso.caja(N1 - N0 - 0.3, L - 0.55, -3, 3, (N0 + N1) / 2, -L / 2 - 0.3, ROJO)
    dosAguas(s.cantera, N1 - N0 - 0.2, L - 1.6, H, 2.3, (N0 + N1) / 2, -L / 2 - 0.5, '#b07f6d', 0.15)
    for (const q of [N0 + 0.1, N1 - 0.1]) s.cantera.caja(0.5, L - 0.6, H - 0.25, H + 0.05, q, -L / 2 - 0.3, '#a98f80')
    arco(cara(s.cantera, (N0 + N1) / 2, -4.6, -Math.PI / 2, (N1 - N0) / 2 - 0.15, 4), 2, 0.1, 1.9, 3.4, C, { color: M, ancho: 0.4 })
    for (const z of [-9.5, -15.5]) ventana(cara(s.cantera, (N0 + N1) / 2, z, -Math.PI / 2, (N1 - N0) / 2 - 0.15, 4), 2, 5.4, 1, 1.7, C)
    // Hastial de mampostería, con un escalón curvo antes de la punta
    const medio: V[] = [[N1 + 0.1, H + 0.6], [cx + 1.05, ap - 0.85], [cx + 0.9, ap - 0.4], [cx + 0.4, ap], [cx - 0.4, ap], [cx - 0.9, ap - 0.4], [cx - 1.05, ap - 0.85], [N0, H - 0.35]]
    s.tosco.add(saca(forma([[N0, -3], [N1 + 0.1, -3], ...medio]), 1), M, 0, 0, -1)
    medio.slice(1).forEach((q, i) => { const p = medio[i]; viga(s.cantera, [p[0], p[1] + 0.06, -0.42], [q[0], q[1] + 0.06, -0.42], 1.35, 0.26, '#b59889') })
    s.cantera.caja(0.5, 0.5, ap, ap + 0.35, cx, -0.42, C); cruz(s.cantera, cx, -0.42, ap + 0.35, 1.15, { piedra: C })
    // Portada y ventana del coro con su cornisita
    const y = portada(l, a, 0.18, { w: 2.5, h: 4.4, ancho: 4.4, alto: 6.1, marco: C, hoja: '#8d6d4d', enjutas: true })
    l.bloque(a - 1.8, a + 1.8, -1.5, 0.18, 0, 0.6, '#b3988a')
    arco(l, a, y + 0.35, 1.05, 1.9, C, { ancho: 0.32, color: '#4a3c3a', vuelo: 0.18 })
    l.bloque(a - 0.03, a + 0.03, y + 0.35, y + 2.2, 0.05, 0.09, '#7b4034')
    for (const q of [-1, 1]) l.pilastra(a + q * 1.15, y, y + 2.55, 0.42, C, 0.16)
    l.bloque(a - 1.4, a + 1.4, y + 2.55, y + 2.85, 0, 0.2, C).moldura(a - 1.65, a + 1.65, y + 3.2, 0.34, 0.45, 0, C)
    // Tableros de avisos a los lados de la puerta
    for (const q of [-1, 1]) l.pon(saca(forma([[-0.4, 0], [0.4, 0], [0.4, 1.3], [0, 1.65], [-0.4, 1.3]]), 0.12), '#3f322d', a + q * 2.85, 1.3, 0)
    // Contrafuerte esquinero inclinado
    s.tosco.add(saca(forma([[0, -3], [1.15, -3], [0.95, 0], [0.3, 8.2], [0, 8.7]]), 2.3).rotateY(-Math.PI / 2), M, N0 + 1.55, 0, -0.05)
    s.tosco.add(saca(forma([[-0.65, -3], [0.2, -3], [0.2, 8.9], [-0.2, 8.4], [-0.6, 0]]), 2.6), M, N0 - 0.05, 0, -2.5)
    // Torre al sur: cubo con ventanitas, zócalo saliente, dos cuerpos y cupulín
    const w = 4.45, tx = W / 2 - w / 2, tz = -w / 2 + 0.12, k = cara(s.cantera, tx, tz, 0, w / 2, w)
    s.tosco.caja(w, w, -3, 9.9, tx, tz, M); s.cantera.caja(w + 0.35, w + 0.35, 9.9, 10.15, tx, tz, C).caja(w + 0.7, w + 0.7, 10.15, 10.4, tx, tz, C)
    s.tosco.caja(w + 0.5, w + 0.5, -3, 1.55, tx, tz, M); s.cantera.caja(w + 0.6, w + 0.6, 1.55, 1.72, tx, tz, C)
    ventana(k, w / 2 + 0.25, 3.3, 0.62, 0.85, C); ventana(k, w / 2 + 0.25, 7.2, 0.62, 0.95, C)
    let q = campanario(s.cantera, tx, tz, 10.4, { w: 3.9, alto: 5.5, basa: 1.3, vano: 1.35, arco: 3, color: ROSA, marco: '#cca294', dentro: '#a3574e' })
    q = campanario(s.cantera, tx, tz, q, { w: 3.45, alto: 4.7, basa: 0.95, vano: 1.35, arco: 2.75, color: ROSA, marco: '#cca294', dentro: '#a3574e' })
    s.cantera.caja(3.35, 3.35, q, q + 0.85, tx, tz, ROSA).caja(3.5, 3.5, q + 0.85, q + 0.97, tx, tz, '#cca294')
    media(s.cantera, tx, tz, q + 0.9, 1.35, 1.2, '#8f6a5e', undefined, 18)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) perilla(s.cantera, tx + sx * 1.5, tz + sz * 1.5, q + 0.97, 0.7, C)
    cruz(s.cantera, tx, tz, q + 2.05, 1.7)
    // Cuerpo bajo que cierra detrás de la torre
    s.liso.caja(w - 0.3, L - w, -3, 6.2, tx, -w - (L - w) / 2 + 0.2, OCRE); s.cantera.caja(w - 0.1, L - w, 6.2, 6.4, tx, -w - (L - w) / 2 + 0.2, '#b98a77')
  }, b)
  // Anexo rojo al sur, con su puerta de arco, y costado rojo de la casa de enfrente
  const r = t.lienzo('liso', [[663.75, -75.95], [665.2, -80.4]]), c = t.lienzo('cantera', [[663.75, -75.95], [665.2, -80.4]])
  r.bloque(0, r.largo, b - 3, b + 6.1, -0.4, 0, ROJO); c.bloque(0, r.largo, b + 6.1, b + 6.35, -0.55, 0.15, '#a98f80')
  arco(c, 2.4, b + 0.1, 2.3, 3.2, C, { puerta: true, color: '#8a5a3a', ancho: 0.5, vuelo: 0.12 })
  const p = t.lienzo('liso', [[664.9, -80.35], [645.05, -79.75]]), h = t.lienzo('cantera', [[664.9, -80.35], [645.05, -79.75]])
  p.bloque(0, p.largo, b - 3, b + 7.3, -0.35, 0, ROJO); h.bloque(0, p.largo, b + 7.3, b + 7.55, -0.5, 0.2, '#a98f80')
  for (const i of rango(4)) { const a = 3 + i * 4.6; ventana(h, a, b + 0.9, 1.35, 2.2, C, { rejas: 6 }); ventana(h, a, b + 4.4, 1.2, 1.8, C, { rejas: 4 }) }
}

// ---------- Santa María de Guido ----------

function guido(t: Taller) {
  const M = '#c6a69b', C = '#d2b3a8', TORRE = '#cdb18d', AZUL = '#bcd8e0', H = 10.6, W = 10.1, b = t.suelo(274, -3277)
  t.aparte(275.7, -3276.25, 268.9, s => {
    const l = s.lienzo('cantera', [[-W / 2, 0], [W / 2, 0]]), a = W / 2
    // Imafronte de sillar, con cornisa y remate rebajado
    s.cantera.caja(W, 1.4, -3, H, 0, -0.7, M)
    s.tosco.caja(W - 0.5, 20.5, -3, 9.4, 0, -11.6, M); s.cantera.caja(W - 0.2, 20.4, 9.4, 9.65, 0, -11.6, '#b9786a').caja(W - 1.2, 20, 9.64, 9.7, 0, -11.6, '#b98a77')
    l.cornisa(H + 0.35, 0.42, 0.6, C).bloque(0, W, H - 0.75, H - 0.55, 0, 0.12, C)
    s.cantera.caja(W + 0.2, 1.5, H, H + 0.35, 0, -0.75, C)
    const curva = (r: number, alto: number) => rango(15).map(i => { const u = 1 - i / 7; return [u * r, alto * Math.sqrt(1 - (u * 0.94) ** 2) - alto * 0.34] as V })
    l.pon(saca(forma([[-3.1, 0], [3.1, 0], ...curva(3.1, 1.7)]), 0.9), M, a, H + 0.33, -0.95)
    const c0 = curva(3.3, 1.85), c1 = curva(2.85, 1.5)
    l.pon(saca(forma([...c0, ...c1.reverse()]), 1.3), C, a, H + 0.33, -1)
    // Primer cuerpo: puerta de arco con tímpano de madera y monograma azul
    const y = portada(l, a, 0.12, { w: 2.5, h: 4.7, ancho: 4.7, alto: 6.15, marco: C, hoja: '#a8583a', pilastra: 0.7 })
    l.bloque(a - 1.22, a + 1.22, 0.12, 3.35, 0.06, 0.1, '#2e2320').bloque(a - 1.25, a + 1.25, 3.33, 3.48, 0.06, 0.16, '#c99a4a')
    l.pon(new THREE.TorusGeometry(0.62, 0.05, 4, 6), '#3f78a8', a, 4.1, 0.14)
    for (const [x0, y0, x1, y1] of [[-0.3, -0.32, -0.3, 0.3], [0.3, -0.32, 0.3, 0.3], [-0.3, 0.3, 0, -0.05], [0.3, 0.3, 0, -0.05]]) l.pon(new THREE.BoxGeometry(0.07, Math.hypot(x1 - x0, y1 - y0) + 0.05, 0.05).rotateZ(Math.atan2(x0 - x1, y1 - y0)), '#3f78a8', a + (x0 + x1) / 2, 4.1 + (y0 + y1) / 2, 0.14)
    // Segundo cuerpo: vitral de arco entre pilastras y un nicho a cada lado
    const v = s.lienzo('vidrio', [[-W / 2, 0], [W / 2, 0]])
    arco(l, a, y + 0.3, 1.45, 2.75, C, { ancho: 0.3, color: '#35466f', vuelo: 0.2 })
    v.pon(new THREE.ShapeGeometry(medioPunto(1.4, 2.7), 10), '#3f5c96', a, y + 0.32, 0.06)
    for (const [w, x, z] of [[0.5, -0.25, 0.9], [0.45, 0.28, 0.85], [0.7, 0, 1.75]]) v.pon(new THREE.CircleGeometry(w / 2, 10).scale(1, 1.5, 1), ['#b9a7c9', '#a7bfe0', '#e3dbc0'][Math.round(z) % 3], a + x, y + 0.3 + z, 0.09)
    for (const q of [-1, 1]) {
      l.pilastra(a + q * 1.35, y, H - 0.75, 0.42, C, 0.24).pilastra(a + q * 2.05, y, H - 0.75, 0.4, C, 0.12)
      const x = a + q * 3.35
      l.pon(new THREE.ShapeGeometry(medioPunto(0.95, 2.1), 10), '#a98d82', x, y + 0.45, 0.03)
      arco(l, x, y + 0.45, 0.95, 2.1, C, { ancho: 0.12, color: '#b0958a', vuelo: 0.08 })
      l.moldura(x - 0.75, x + 0.75, y + 0.45, 0.3, 0.42, 0, C).pon(new THREE.CylinderGeometry(0.45, 0.1, 0.35, 10, 1, false, -Math.PI / 2, Math.PI), C, x, y - 0.02, 0)
      // Faroles de forja
      const [fx, fz] = [q * 3.6, 0.95]
      viga(s.cantera, [fx, 5.3, 0], [fx, 5.3, fz], 0.05, 0.05, HIERRO); s.cantera.prisma(0.2, 6, 4.5, 5.05, fx, fz, '#d9d3c0', 0.24).prisma(0.3, 6, 5.05, 5.3, fx, fz, HIERRO, 0.05)
    }
    // Torre inconclusa al norte: cubo liso y un cuerpo ochavado, sin cupulín
    const w = 4.5, tx = -W / 2 - w / 2 + 0.5, tz = -w / 2 - 0.15
    s.tosco.caja(w, w, -3, 9.1, tx, tz, M)
    s.tosco.caja(w - 0.8, w - 0.8, 9.1, 11.2, tx + 0.4, tz - 0.2, M); s.cantera.caja(w - 0.55, w - 0.55, 11.2, 11.4, tx + 0.4, tz - 0.2, C).caja(w - 0.2, w - 0.2, 11.4, 11.65, tx + 0.4, tz - 0.2, C)
    ventana(cara(s.cantera, tx, tz, 0, w / 2, w), w / 2 - 0.3, 3, 0.85, 1.2, C, { rejas: 3 })
    const ox = tx + 0.4, oz = tz - 0.2, r = 1.8, Lo = r * 0.8284
    for (const i of rango(8)) { const p = cara(s.cantera, ox, oz, i * Math.PI / 4, r, Lo); if (i % 2) p.bloque(-0.02, Lo + 0.02, 11.65, 15, -0.3, 0, TORRE); else { panoArco(p, 11.65, Lo + 0.04, 3.35, 0.9, 0.55, 2, 0.35, TORRE, '#c9a985') } }
    s.cantera.prisma((r + 0.12) / Math.cos(Math.PI / 8), 8, 15, 15.18, ox, oz, C).prisma((r + 0.35) / Math.cos(Math.PI / 8), 8, 15.18, 15.4, ox, oz, C)
    for (const q of [0, 1]) campana(s.cantera, ox + q * (r - 0.4), oz + (1 - q) * (r - 0.4), 12.75, 0.75)
    // Crucero con la cúpula azul pálido y sacristía baja al sur
    const z = -26, m = s.tosco
    m.caja(10.4, 9, -3, 9.4, 0.1, -26, M); s.cantera.caja(10.7, 8.78, 9.4, 9.65, 0.1, -26.21, C).caja(9.9, 8.4, 9.64, 9.7, 0.1, -26, '#b98a77')
    m.caja(6, 6, -3, 6.4, 8.2, -24.6, M); s.cantera.caja(6.2, 6.2, 6.4, 6.6, 8.2, -24.6, C).caja(5.6, 5.6, 6.58, 6.66, 8.2, -24.6, '#b98a77')
    ventana(cara(s.cantera, 8.2, -24.6, 0, 3, 6), 3, 2.6, 1.1, 1.6, C)
    const rt = 3.5, R = rt / Math.cos(Math.PI / 8), L = rt * 0.8284
    s.cantera.prisma(R, 8, 9.6, 12, 0, z, M).prisma(R + 0.3, 8, 12, 12.25, 0, z, C)
    for (const i of rango(8)) { arco(cara(s.cantera, 0, z, i * Math.PI / 4, rt, L), L / 2, 10.1, 0.8, 1.45, C, { ancho: 0.18 }); const g = (i + 0.5) * Math.PI / 4; if (i % 2) perilla(s.cantera, Math.sin(g) * (R + 0.75), z + Math.cos(g) * (R + 0.75), 11.6, 1.7, C); if (i % 2) s.cantera.caja(0.8, 0.8, 9.6, 11.6, Math.sin(g) * (R + 0.75), z + Math.cos(g) * (R + 0.75), M, g) }
    media(s.cantera, 0, z, 12.2, 3.35, 3.1, AZUL, '#cdb9ab')
    linterna(s.cantera, 0, z, 15.2, 0.62, 1.35, C, '#8fc3cc', 1.35)
    for (const q of [-7, -13, -19]) ventana(cara(s.cantera, 0, q, Math.PI / 2, W / 2 - 0.25, 4), 2, 6.6, 0.95, 1.5, C)
    // Barandal de cantera calada sobre el portal
    for (const i of rango(4)) s.cantera.caja(0.12, 0.45, 9.65, 10.1, W / 2 - 0.45, -9 - i * 0.6, C)
  }, b)
  // Portal de cinco arcos al sur, con el muro crema de marcos naranja
  const lado: [Punto, Punto] = [[271.9, -3281.3], [272.75, -3299.6]], c = t.lienzo('cantera', lado), L = c.largo, y1 = b + 5.5, F = 3.3, n = 5
  c.arcos(0.9, L - 0.25, n, b, y1, { imposta: b + 2.45, apoyo: 0.36, color: M, piedra: C })
  c.bloque(-0.1, 0.95, b - 3, y1, -0.75, 0.12, M).bloque(-0.2, 1.05, b + 2.2, b + 2.42, -0.8, 0.22, C).bloque(L - 0.4, L, b - 3, y1, -0.6, 0.1, M)
  c.bloque(-0.1, L, b - 2.5, b + 0.1, -F, 0.15, '#c6b0a1').bloque(0, L, y1 - 0.3, y1 - 0.05, -F, -0.5, '#bb9482').bloque(-0.15, L + 0.05, y1, y1 + 0.28, -0.65, 0.16, C)
  const f = t.lienzo('liso', lado)
  f.bloque(0, L, b - 3, y1, -F - 0.3, -F, '#e9e2d2').bloque(0, L, b, b + 1.25, -F, -F + 0.03, '#d9a56b').bloque(0, L, b + 1.25, b + 1.4, -F, -F + 0.05, '#e08b3e')
  for (const i of rango(n)) {
    const a = 0.9 + (i + 0.5) * (L - 1.15) / n, puerta = i % 2 === 1, [w, y0, h] = puerta ? [1.3, 0.1, 2.7] : [1.7, 1.55, 1.2]
    f.bloque(a - w / 2 - 0.42, a + w / 2 + 0.42, b + (puerta ? 0 : y0 - 0.42), b + y0 + h + 0.42, -F, -F + 0.07, '#e08b3e').bloque(a - w / 2 - 0.27, a + w / 2 + 0.27, b + (puerta ? 0 : y0 - 0.27), b + y0 + h + 0.27, -F, -F + 0.1, '#c6a295')
    f.bloque(a - w / 2, a + w / 2, b + y0, b + y0 + h, -F, -F + 0.13, puerta ? '#5b3529' : NEGRO)
  }
  c.gargola(L * 0.38, y1 - 0.75)
  const casa: Punto[] = [[275.2, -3281.35], [276.05, -3299.7], [285.5, -3301.3], [285.2, -3293.5], [289.55, -3293.4], [290.7, -3284.6], [290.7, -3281.7]]
  cuerpo(t, casa, { y0: b, y1: b + 5, color: '#e6d8c6', pretil: 0.5, techo: '#b98a77' }, [0])
  t.losa('cantera', [[271.9, -3281.3], [272.75, -3299.6], [276.1, -3299.65], [275.25, -3281.3]], y1 - 0.02, '#b98a77')
  // Atrio de laja con un paño de adoquín rojizo
  firme(t, [[267.2, -3299.5], [272.6, -3299.5], [272, -3281], [267.2, -3281]], '#cbb9a6', 0.13); firme(t, [[267.2, -3281], [275.6, -3281], [276, -3267], [267.2, -3267]], '#cbb9a6', 0.13)
  firme(t, [[268, -3280], [273.2, -3280], [273.6, -3269.5], [268, -3269.5]], '#c78f80', 0.17)
}

// ---------- El Santo Niño del Zacatito ----------

function zacatito(t: Taller) {
  const M = '#c2ab9b', C = '#c9ada0', NARANJA = '#c68d6e', VERDE = '#72806a', H = 9.2, W = 9.2, b = t.suelo(-663, -136)
  const capilla: Punto[] = [[-667.8, -135.5], [-658.6, -135.97], [-654.2, -118.1], [-663.4, -117.6]]
  cuerpo(t, capilla, { y0: b, y1: b + 8.6, color: M, clase: 'tosco', pretil: 0.35, corona: C, techo: '#b98a77' }, [0])
  t.aparte(-663.2, -135.74, 182.9, s => {
    const l = s.lienzo('cantera', [[-W / 2, 0], [W / 2, 0]]), m = s.lienzo('liso', [[-W / 2, 0], [W / 2, 0]]), a = W / 2, z0 = 0.8
    s.tosco.caja(W, 0.8, -3, H, 0, -0.4, M)
    const y = portada(l, a, z0, { w: 2.1, h: 4.05, ancho: 4.1, alto: 5.15, marco: C, hoja: '#5b463b', pilastra: 0.6, enjutas: true })
    // Abanico de reja en el medio punto
    for (const i of rango(9)) l.pon(new THREE.BoxGeometry(0.04, 0.96, 0.03).translate(0, 0.5, 0).rotateZ((i - 4) * Math.PI / 9.5), '#a8998c', a, z0 + 3, 0.09)
    l.bloque(a - 1.05, a + 1.05, z0 + 2.93, z0 + 3.06, 0.05, 0.14, '#4a3830')
    // Paño naranja con el vitral, entre pilastras de cantera
    m.bloque(a - 1.45, a + 1.45, y, H - 0.75, 0, 0.09, NARANJA).bloque(0, W, H - 0.75, H - 0.3, 0, 0.07, NARANJA)
    for (const q of [-1, 1]) { l.bloque(a + q * 1.72 - 0.3, a + q * 1.72 + 0.3, y, y + 0.75, 0, 0.36, C); m.bloque(a + q * 1.72 - 0.24, a + q * 1.72 + 0.24, y + 0.75, H - 1.15, 0, 0.24, NARANJA); l.bloque(a + q * 1.72 - 0.32, a + q * 1.72 + 0.32, H - 1.15, H - 0.3, 0, 0.36, C).bloque(a + q * 1.72 - 0.4, a + q * 1.72 + 0.4, H - 0.95, H - 0.8, 0, 0.44, C) }
    const e = new Lienzo(s.cantera, [-W / 2, -0.09], [W / 2, -0.09], 0), u = new Lienzo(s.vidrio, [-W / 2, -0.09], [W / 2, -0.09], 0)
    oculo(s, e, u, a, y + 1.35, 0.68, 0.32, C, '#3f6fb5')
    e.pon(new THREE.ShapeGeometry(forma([[-0.16, -0.42], [0.16, -0.42], [0.1, 0.05], [0.42, 0.12], [0.42, 0.2], [0.08, 0.24], [-0.08, 0.24], [-0.42, 0.2], [-0.42, 0.12], [-0.1, 0.05]])), '#eef2f4', a, y + 1.35, 0.12).pon(new THREE.CircleGeometry(0.1, 8), '#eef2f4', a, y + 1.7, 0.12)
    // Cornisa recta, copete curvo con medallón y cruz de cantera
    l.moldura(-0.35, W + 0.35, H + 0.12, 0.5, 0.5, 0, '#a89a90'); s.cantera.caja(W + 0.4, 0.9, H, H + 0.12, 0, -0.4, '#a89a90')
    const copete = new THREE.Shape().moveTo(-1.45, 0).lineTo(-1.3, 0.35).quadraticCurveTo(-0.75, 0.4, -0.68, 0.95).absarc(0, 0.95, 0.68, Math.PI, 0, true).quadraticCurveTo(0.75, 0.4, 1.3, 0.35).lineTo(1.45, 0).closePath() as THREE.Shape
    l.pon(saca(copete, 0.6, 10), '#a89a90', a, H + 0.12, -0.55).pon(new THREE.CircleGeometry(0.42, 18).scale(1.15, 0.9, 1), '#e8e2d8', a, H + 1, 0.08).pon(new THREE.TorusGeometry(0.42, 0.06, 4, 18).scale(1.15, 0.9, 1), C, a, H + 1, 0.08)
    cruz(s.cantera, 0, -0.25, H + 1.72, 1.3, { piedra: '#a9826f' })
    // Escalones con barandal amarillo, farol y pilarcito esquinero
    gradas(s.cantera, 0, 0, 3.1, 5, 0, '#a5988e', 0.3, z0 / 5)
    for (const q of [-1, 1]) { viga(s.liso, [q * 1.75, z0 + 0.95, 0.25], [q * 1.75, 0.95, 1.75], 0.07, 0.07, '#dba53a'); viga(s.liso, [q * 1.75, 0, 1.75], [q * 1.75, 0.98, 1.75], 0.07, 0.07, '#dba53a') }
    viga(s.cantera, [-3.6, 4.3, 0], [-3.6, 4.3, 0.6], 0.05, 0.05, HIERRO); s.cantera.prisma(0.17, 6, 3.6, 4.1, -3.6, 0.6, '#e2dcc8', 0.21).prisma(0.26, 6, 4.1, 4.32, -3.6, 0.6, HIERRO, 0.05)
    // Anexo verde: paño ciego, puerta de cantera, terraza y techo azul translúcido
    const X = W / 2, D = 12.9, n = s.lienzo('liso', [[X, 0], [X + D, 0]]), p = s.lienzo('cantera', [[X, 0], [X + D, 0]]), T = 5.3
    n.bloque(0, D, -3, T, -0.4, 0, VERDE); p.vano(7.9, 1.5, 0.1, 3.1, { marco: C, puerta: true, hoja: '#4a352c' }); ventana(p, 11, 1.1, 1.2, 1.7, C, { rejas: 4 })
    p.arbotante(4.1, T - 0.6)
    p.bloque(0, D, T, T + 0.08, -0.4, 0.1, '#4d5f40').bloque(0, D, T + 1, T + 1.06, -0.2, -0.14, '#46573e')
    for (const i of rango(43)) p.bloque(i * 0.3 + 0.05, i * 0.3 + 0.08, T, T + 1, -0.19, -0.16, '#46573e')
    for (const i of rango(4)) { const x = X + 0.4 + i * 4; viga(s.muro, [x, T, -0.5], [x, 7.9 - i * 0.05, -0.5], 0.12, 0.12, '#5a5f55'); const xf = i ? x : X + 1.7; viga(s.muro, [xf, T, -6.2], [xf, 8.9, -6.2], 0.12, 0.12, '#5a5f55'); viga(s.muro, [x, 7.95, 0.2], [xf, 9, -6.6], 0.1, 0.14, '#5a5f55') }
    for (const i of rango(5)) viga(s.muro, [X + 0.25 + i * 0.29, 8.05 + i * 0.22, -0.2 - i * 1.4], [X + 12.6, 8.05 + i * 0.22, -0.2 - i * 1.4], 0.07, 0.07, '#5a5f55')
    sabana(s.muro, '#5b8fa9', 1, 1, (q, k) => [X + 0.15 + k * 1.4 + q * (12.55 - k * 1.4), 8.1 + k * 1.05, 0.3 - k * 6.9]); sabana(s.muro, '#52849d', 1, 1, (q, k) => [X + 12.7 - q * (12.55 - k * 1.4), 8.07 + k * 1.05, 0.3 - k * 6.9])
    for (const x of [-3.3, -1.1, 1.1, 3.3]) s.liso.prisma(0.11, 8, -0.5, 0.75, x, 2.05, '#e0ab35')
    // Fuente ochavada con el Santo Niño de bronce sobre su taza
    const fx = -5.1, fz = 1.6, r = 1.3
    s.cantera.prisma(r + 0.25, 8, -1, 0.16, fx, fz, '#a99c92').prisma(r, 8, 0.16, 0.98, fx, fz, '#bdb0a6').prisma(r + 0.12, 8, 0.98, 1.14, fx, fz, '#c9bdb3').prisma(r - 0.2, 8, 1.14, 1.16, fx, fz, '#6f8c92')
    for (const i of rango(8)) cara(s.cantera, fx, fz, i * Math.PI / 4, r * Math.cos(Math.PI / 8), 0.95).labra(Talla.tablero, 0.08, 0.87, 0.24, 0.9, 0.03, '#c6b9af')
    s.cantera.add(new THREE.LatheGeometry(v2([[0.26, 1.1], [0.2, 1.5], [0.16, 2.1], [0.3, 2.3], [0.85, 2.85], [0.88, 3], [0, 2.95]]), 10), '#b7aaa0', fx, 0, fz)
    for (const g of santo(1.25, 5)) s.cantera.add(g, '#4e6a5e', fx, 3, fz)
  }, b)
  cuerpo(t, [[-658.6, -135.97], [-645.8, -136.6], [-646, -129.1], [-656.7, -126.55]], { y0: b, y1: b + 5, color: VERDE, pretil: 0.3, techo: '#a9968a' }, [0])
}

export const OBRAS: Obra[] = [
  { id: 'inmaculada', centro: [1962, -201], haz: inmaculada },
  { id: 'lourdes', centro: [1097, 40], haz: lourdes },
  { id: 'mater-dolorosa', centro: [-1225, 52], haz: mater },
  { id: 'san-juan-bautista', centro: [880, 287.5], haz: sanJuan },
  { id: 'senor-columna', centro: [674, -68], haz: columna },
  { id: 'santa-maria-guido', centro: [286, -3278], haz: guido },
  { id: 'zacatito', centro: [-660, -128], haz: zacatito },
]
