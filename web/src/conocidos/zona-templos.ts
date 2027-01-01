import * as THREE from 'three'
import { BRONCE, HIERRO, Modelo } from '../modelo'
import { fuenteOctagonal, lados, Lienzo, nivel, piso, type Punto } from '../palacios'
import { forja } from '../portadas'
import { labrada, Talla, venera } from '../talla'
import { Claro, vano } from '../vanos'
import { cuerpo, tapia, type Cuerpo, type Obra, type Taller } from './taller'

/** Templos del centro: El Carmen y su ex convento, La Cruz, Capuchinas, La Merced y Cristo Rey. Proporciones leídas de fotos publicadas sobre la huella de OSM. */
const MURO = '#cdb5a3', SILLAR = '#d3b7a4', MARCO = '#dfc9b9', SOMBRA = '#b69c8b', ROJO = '#9a5f52', OSCURO = '#3a302c', CAL = '#eeebe4', MADERA = '#5e3d2a', TECHO = '#b58974', AZOTEA_ROJA = '#a8463f'
type Vec = [number, number]
const v2 = (p: Vec[]) => p.map(q => new THREE.Vector2(...q))
const saca = (s: THREE.Shape, d: number, curvas = 8) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: curvas })
/** Reja de barrotes de tres caras: de lejos es igual a la del taller y pesa la mitad. */
function reja(l: Lienzo, a0: number, a1: number, y0: number, y1: number, f: number, paso: number) {
  l.bloque(a0, a1, y1 - 0.06, y1, f - 0.03, f + 0.03, HIERRO).bloque(a0, a1, y0 + 0.06, y0 + 0.1, f - 0.02, f + 0.02, HIERRO)
  const n = Math.max(1, Math.round((a1 - a0) / paso))
  for (let i = 0; i <= n; i++) l.pon(new THREE.CylinderGeometry(0.022, 0.022, y1 - y0, 3, 1, true), HIERRO, a0 + (a1 - a0) * i / n, (y0 + y1) / 2, f)
}
/** Como `cuerpo`, pero deja sin muro los claustros: ese lado lo cierran sus propios arcos. */
function casco(t: Taller, contorno: Punto[], c: Cuerpo & { techo: string }, claustros: Punto[][], sin: number[] = []) {
  const k = c.clase ?? 'liso', p = c.pretil ?? 0.8
  lados(contorno).forEach((q, i) => {
    if (sin.includes(i)) return
    const m = t.lienzo(k, q)
    m.bloque(0, m.largo, c.y0 - 3, c.y1 + p, -0.4, 0, c.color)
    if (c.corona) m.bloque(-0.1, m.largo + 0.1, c.y1 + p, c.y1 + p + 0.18, -0.5, 0.1, c.corona)
  })
  for (const a of c.patios ?? []) tapia(t, k, a, c.y0 - 0.5, c.y1 + p, c.color)
  for (const a of claustros) tapia(t, k, a, c.y1 - 0.1, c.y1 + p, c.color, 0.35)
  t.losa('cantera', contorno, c.y1, c.techo, [...c.patios ?? [], ...claustros])
}
const GALERIA = 3
/** Piso de un claustro: por encima del terreno y su pasto también bajo las galerías, que salen del anillo. */
const bajoClaustro = (t: Taller, a: Punto[]) => {
  const c = [0, 1].map(k => a.reduce((s, p) => s + p[k], 0) / a.length)
  return Math.max(...a.map(([x, n]) => t.suelo(x + Math.sign(x - c[0]) * GALERIA, n + Math.sign(n - c[1]) * GALERIA))) + 0.35
}
/** Patio de arcos sencillo, para claustros que solo se ven desde arriba. `n`: arcos por lado de cada par de lados. */
function claustro(t: Taller, anillo: Punto[], y: number, alto: number, entre: number, n: [number, number], arriba: 'arcos' | 'ventanas') {
  const F = GALERIA
  piso(t.cantera, anillo, y)
  lados(anillo, true).forEach((q, i) => {
    const l = t.lienzo('cantera', q), m = t.lienzo('liso', q), L = l.largo, k = n[i % 2], w = L / k, v = w - 0.9
    const nivel = (y0: number, y1: number) => {
      const h = Math.min(y1 - y0 - 0.55, 2.6 + v / 2), s = new THREE.Shape(v2([[0, 0], [L, 0], [L, y1 - y0], [0, y1 - y0]]))
      for (let j = 0; j < k; j++) { const c = (j + 0.5) * w; s.holes.push(new THREE.Path().moveTo(c - v / 2, 0.02).lineTo(c - v / 2, h - v / 2).absarc(c, h - v / 2, v / 2, Math.PI, 0, true).lineTo(c + v / 2, 0.02).closePath() as THREE.Path) }
      l.pon(saca(s, 0.5, 5), SILLAR, 0, y0, -0.5)
      m.bloque(-F, L + F, y0, y1 - 0.12, -F - 0.3, -F, CAL)
      for (let j = 1; j < k; j += 2) l.claro(Claro.puerta, (j + 0.5) * w, y0, 1.3, 2.7, -F + 0.05, MADERA)
    }
    nivel(y, entre); l.bloque(-F, L + F, y - 1.5, y + 0.1, -F, 0.08, SOMBRA).bloque(-F, L + F, entre - 0.25, entre, -F, -0.5, SOMBRA).cornisa(entre + 0.05, 0.3, 0.25, MARCO)
    if (arriba === 'arcos') { nivel(entre + 0.05, alto); reja(l, 0, L, entre + 0.1, entre + 1, -0.2, 0.5); l.bloque(-F, L + F, alto - 0.25, alto, -F, -0.5, SOMBRA) }
    else { l.bloque(0, L, entre, alto, -0.5, 0, SILLAR); for (let j = 0; j < k; j++) ventanita(l, (j + 0.5) * w, entre + 1.3, 1.2, 1.8) }
    l.cornisa(alto, 0.35, 0.4, MARCO)
  })
}

// ---------- piezas comunes ----------

/** Medio punto con la base al centro; `e` lo ensancha. */
const medioPunto = (w: number, h: number, e = 0) => new THREE.Shape().moveTo(-w / 2 - e, 0).lineTo(-w / 2 - e, h - w / 2).absarc(0, h - w / 2, w / 2 + e, Math.PI, 0, true).lineTo(w / 2 + e, 0).closePath() as THREE.Shape
/** Vano de medio punto con jambas y rosca. */
function arco(l: Lienzo, a: number, y: number, w: number, h: number, o: { f?: number; color?: string; marco?: string; ancho?: number; vuelo?: number; puerta?: boolean; paso?: boolean } = {}) {
  const f = o.f ?? 0, e = o.ancho ?? 0.3, r = w / 2, s = new THREE.Shape()
  // Sin color es un hueco: ancho y a pie de calle da a un zaguán; arriba lleva vidriera
  if (o.puerta || o.paso || !o.color) l.claro(o.puerta ? Claro.porton : o.paso ?? w > 1.95 ? Claro.pasoPunto : Claro.medioPunto, a, y, w, h, f + 0.04, o.color ?? MADERA)
  else l.pon(new THREE.ShapeGeometry(medioPunto(w, h), 10), o.color, a, y, f + 0.04)
  if (!e) return
  s.moveTo(-r - e, 0).lineTo(-r - e, h - r).absarc(0, h - r, r + e, Math.PI, 0, true).lineTo(r + e, 0).lineTo(r, 0).lineTo(r, h - r).absarc(0, h - r, r, 0, Math.PI, false).lineTo(-r, 0).closePath()
  l.pon(saca(s, o.vuelo ?? 0.14, 8), o.marco ?? MARCO, a, y, f)
}
/** Ventana chica de convento: hueco, marco de cantera, repisón y guardapolvo. */
function ventanita(l: Lienzo, a: number, y: number, w: number, h: number, o: { balcon?: boolean; f?: number; barrotes?: boolean } = {}) {
  const f = o.f ?? 0
  l.claro(Claro.ventana, a, y, w, h, f + 0.03, MADERA)
  for (const s of [-1, 1]) l.bloque(a + s * (w / 2 + 0.13) - 0.13, a + s * (w / 2 + 0.13) + 0.13, y, y + h, f, f + 0.12, MARCO)
  l.bloque(a - w / 2 - 0.26, a + w / 2 + 0.26, y + h, y + h + 0.26, f, f + 0.14, MARCO).bloque(a - w / 2 - 0.4, a + w / 2 + 0.4, y - 0.2, y, f, f + 0.24, MARCO).bloque(a - w / 2 - 0.4, a + w / 2 + 0.4, y + h + 0.42, y + h + 0.56, f, f + 0.3, MARCO)
  if (o.barrotes) for (let i = 1; i < 4; i++) l.bloque(a - w / 2 + w * i / 4 - 0.02, a - w / 2 + w * i / 4 + 0.02, y, y + h, f + 0.05, f + 0.09, HIERRO)
  if (o.balcon) l.balcon(a, w + 0.8, y, 0.5)
}
function oculo(l: Lienzo, a: number, y: number, r: number, marco = MARCO, color = '', ry = r) {
  if (color) l.pon(new THREE.CircleGeometry(1, 14).scale(r, ry, 1), color, a, y, 0.04); else l.claro(Claro.oculo, a, y - ry, r * 2, ry * 2, 0.04)
  l.pon(new THREE.TorusGeometry(1, 0.17 / r, 4, 14).scale(r + 0.12, ry + 0.12, 1), marco, a, y, 0.03)
}
/** Muro con huecos de verdad: contorno y arcos [centro, ancho, base, alto] desde el punto (a, y). Por dentro va en sombra. */
function calado(l: Lienzo, a: number, y: number, contorno: Vec[], huecos: [number, number, number, number][], grueso: number, color: string, f = 0) {
  const s = new THREE.Shape(v2(contorno))
  for (const [c, w, b, h] of huecos) s.holes.push(new THREE.Path().moveTo(c - w / 2, b).lineTo(c - w / 2, b + h - w / 2).absarc(c, b + h - w / 2, w / 2, Math.PI, 0, true).lineTo(c + w / 2, b).closePath() as THREE.Path)
  const dentro = new THREE.ShapeGeometry(s, 6).scale(1, 1, -1)
  dentro.index!.array.reverse()
  l.pon(saca(s, grueso, 6), color, a, y, f - grueso).pon(dentro, '#6d574c', a, y, f - grueso - 0.05)
}
/** Lado de un cuadrado o de un octágono: el muro que mira hacia `giro` a la distancia `r` del eje. */
function cara(m: Modelo, x: number, z: number, giro: number, r: number, largo: number, alto = 0) {
  const s = Math.sin(giro), c = Math.cos(giro), px = x + s * r, pz = z + c * r
  return new Lienzo(m, [px - c * largo / 2, -(pz + s * largo / 2)], [px + c * largo / 2, -(pz - s * largo / 2)], alto)
}
const torno = (p: Vec[], n = 6) => new THREE.LatheGeometry(v2(p), n)
/** Remate de copa con su dado. */
function perillon(m: Modelo, x: number, z: number, y: number, h: number, color = MARCO) {
  m.caja(h * 0.36, h * 0.36, y, y + h * 0.2, x, z, color)
  m.add(torno([[h * 0.1, h * 0.2], [h * 0.09, h * 0.3], [h * 0.24, h * 0.46], [h * 0.22, h * 0.56], [h * 0.09, h * 0.62], [h * 0.12, h * 0.74], [h * 0.05, h * 0.9], [0, h]]), color, x, y, z)
}
/** Pináculo piramidal sobre dado. */
function obelisco(m: Modelo, x: number, z: number, y: number, h: number, color = MARCO, giro = 0) {
  m.caja(h * 0.3, h * 0.3, y, y + h * 0.26, x, z, color, giro).caja(h * 0.38, h * 0.38, y + h * 0.26, y + h * 0.33, x, z, color, giro)
  m.add(new THREE.CylinderGeometry(h * 0.045, h * 0.17, h * 0.6, 4), color, x, y + h * 0.63, z, Math.PI / 4 + giro).add(new THREE.SphereGeometry(h * 0.07, 5, 3), color, x, y + h * 0.95, z)
}
function campana(m: Modelo, x: number, z: number, y: number, h: number) {
  m.add(torno([[h * 0.52, 0], [h * 0.42, h * 0.16], [h * 0.32, h * 0.5], [h * 0.28, h * 0.84], [0, h]], 10), BRONCE, x, y, z)
}
/** Cruz de forja, con veleta o doble travesaño si se pide. */
function cruz(m: Modelo, x: number, z: number, y: number, h: number, op: { doble?: boolean; piedra?: string; giro?: number } = {}) {
  const c = op.piedra ?? HIERRO, g = op.piedra ? h * 0.15 : 0.09, q = op.giro ?? 0
  m.caja(g, g, y, y + h, x, z, c, q).caja(h * 0.56, g, y + h * 0.62, y + h * 0.62 + g, x, z, c, q)
  if (op.doble) m.caja(h * 0.36, g, y + h * 0.8, y + h * 0.8 + g, x, z, c, q)
}
/** Media naranja, redonda u ochavada, con los colores de `tinta(i, j)`. */
function media(m: Modelo, x: number, z: number, y: number, r: number, alto: number, colores: string[], o: { nu?: number; nv?: number; ochavo?: number; tinta?: (i: number, j: number) => number; fin?: number } = {}) {
  const nu = o.nu ?? 32, nv = o.nv ?? 8, k = o.ochavo ?? 0, fin = o.fin ?? 1, pos: number[][] = colores.map(() => []), nor: number[][] = colores.map(() => [])
  const P = (i: number, j: number) => {
    const q = i / nu * Math.PI * 2, d = ((q + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8, e = 1 + k * (Math.cos(Math.PI / 8) / Math.cos(d) - 1), h = j / nv * Math.PI / 2 * fin
    return [Math.sin(q) * Math.cos(h) * r * e, Math.sin(h) * alto, Math.cos(q) * Math.cos(h) * r * e]
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const c = o.tinta?.(i, j) ?? 0
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const p = P(i + a, j + b), n = new THREE.Vector3(p[0] / r / r, p[1] / alto / alto, p[2] / r / r).normalize()
      pos[c].push(...p); nor[c].push(n.x, n.y, n.z)
    }
  }
  colores.forEach((color, c) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos[c], 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor[c], 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos[c].length / 3 * 2), 2))
    m.add(g, color, x, y, z)
  })
}
/** Nervios de una media naranja, sobre las ocho aristas. */
function nervios(m: Modelo, x: number, z: number, y: number, r: number, alto: number, color: string, g = 0.13, n = 8) {
  for (let i = 0; i < n; i++) m.add(new THREE.TorusGeometry(r, g, 4, 9, Math.PI / 2 * 0.97).scale(1, alto / r, 1), color, x, y, z, (i + 0.5) / n * Math.PI * 2)
}
type Linterna = { r: number; alto: number; color?: string; cupula: string; cruz?: number; hueco?: string }
/** Linternilla de ocho lados con arquitos, cupulín y cruz. Devuelve la punta. */
function linterna(m: Modelo, x: number, z: number, y: number, o: Linterna, doble = false) {
  const c = o.color ?? MARCO, h = o.alto, L = o.r * 0.828
  m.prisma(o.r * 1.3, 8, y - 0.3, y + 0.18, x, z, c).prisma(o.r * 1.08, 8, y + 0.18, y + h, x, z, c).prisma(o.r * 1.36, 8, y + h, y + h + 0.2, x, z, c)
  for (let i = 0; i < 8; i++) arco(cara(m, x, z, i * Math.PI / 4, o.r, L), L / 2, y + 0.32, L * 0.52, h * 0.72, { color: o.hueco, ancho: 0 })
  media(m, x, z, y + h + 0.2, o.r * 1.1, o.r * 0.95, [o.cupula], { nu: 16, nv: 4 })
  m.add(new THREE.SphereGeometry(o.r * 0.2, 6, 5), c, x, y + h + 0.25 + o.r * 0.95, z)
  if (o.cruz) cruz(m, x, z, y + h + 0.25 + o.r, o.cruz, { doble })
}
/** Tambor de ocho lados. `r` es la apotema; `vano` dibuja en cada cara. */
function tambor(m: Modelo, x: number, z: number, r: number, y0: number, y1: number, color: string, vano: (l: Lienzo, i: number, largo: number) => void, marco = MARCO) {
  const L = r * 0.8284, R = r / Math.cos(Math.PI / 8)
  m.prisma(R, 8, y0, y1, x, z, color).prisma(R + 0.32, 8, y1 - 0.12, y1 + 0.22, x, z, marco).prisma(R + 0.14, 8, y1 - 0.4, y1 - 0.12, x, z, marco)
  for (let i = 0; i < 8; i++) {
    const l = cara(m, x, z, i * Math.PI / 4, r, L)
    for (const a of [0.17, L - 0.17]) l.bloque(a - 0.17, a + 0.17, y0, y1 - 0.4, 0, 0.1, marco)
    vano(l, i, L)
  }
}
/** Barda de arcos invertidos: entre pico y pico la barda cuelga hasta `valle`. */
function ondas(t: Taller, p: Punto, q: Punto, n: number, y0: number, valle: number, pico: number, o: { grueso?: number; remate?: number; reja?: number; hondo?: number } = {}) {
  const l = t.lienzo('tosco', [p, q]), c = t.lienzo('cantera', [p, q]), w = l.largo / n, g = o.grueso ?? 0.5, e = 0.28, s = new THREE.Shape()
  s.moveTo(0, -(o.hondo ?? 2))
  s.lineTo(0, pico - y0)
  for (let i = 0; i < n; i++) s.lineTo(i * w + e, pico - y0).absellipse((i + 0.5) * w, pico - y0, w / 2 - e, pico - valle, Math.PI, 0, false, 0).lineTo((i + 1) * w, pico - y0)
  s.lineTo(l.largo, -(o.hondo ?? 2)).closePath()
  l.pon(saca(s, g, 5), MURO, 0, y0, -g)
  for (let i = 0; i <= n; i++) { const [x, z] = c.en(i * w, -g / 2); obelisco(t.cantera, x, z, pico, o.remate ?? 1.1, MARCO, l.giro) }
  if (o.reja) reja(c, 0, l.largo, valle - 0.1, o.reja, -g / 2, 0.3)
}
/** Piso que sigue el terreno sobre un cuadrilátero (esquinas en orden). */
function firme(t: Taller, [a, b, c, d]: [Punto, Punto, Punto, Punto], color: string, sube = 0.12, paso = 4) {
  const nu = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / paso), nv = Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / paso), pos: number[] = []
  const P = (i: number, j: number) => { const u = i / nu, v = j / nv, k = [0, 1].map(e => (a[e] * (1 - u) + b[e] * u) * (1 - v) + (d[e] * (1 - u) + c[e] * u) * v); return [k[0], t.suelo(k[0], k[1]) + sube, -k[1]] }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) pos.push(...P(i + x, j + y))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  t.cantera.add(g, color)
}
/** Escalones que rodean una esquina o corren ante un muro. */
const gradas = (m: Modelo, x: number, z: number, w: number, d: number, n: number, y: number, alto = 0.17, huella = 0.34) => { for (let i = 0; i < n; i++) m.caja(w + (n - i) * huella * 2, d + (n - i) * huella * 2, y - 3, y + (i + 1) * alto, x, z, i % 2 ? '#c8ad9b' : '#cdb3a1') }
/** Media caña que cae de un muro a su pilar, como los arbotantes. `giro`: hacia dónde cae. */
function arbotante(t: Taller, x: number, z: number, giro: number, y0: number, alto: number, luz: number, pilar: number, ancho = 1.1) {
  const s = new THREE.Shape(), g = 0.85, imposta = alto - luz - g
  s.moveTo(0, alto).absarc(0, alto - luz - g, luz + g, Math.PI / 2, 0, true).lineTo(luz, imposta).absarc(0, imposta, luz, 0, Math.PI / 2, false).closePath()
  const l = cara(t.cantera, x, z, giro - Math.PI / 2, ancho / 2, 1)
  l.pon(saca(s, ancho, 10), SILLAR, 0.5, y0, -ancho)
  const px = x + Math.sin(giro) * (luz + pilar / 2), pz = z + Math.cos(giro) * (luz + pilar / 2)
  t.cantera.caja(pilar, pilar, y0 - 3, y0 + imposta, px, pz, SILLAR, giro).caja(pilar + 0.3, pilar + 0.3, y0 + imposta - 0.25, y0 + imposta, px, pz, MARCO, giro).caja(pilar + 0.45, pilar + 0.45, y0 - 3, y0 + imposta * 0.5, px, pz, SILLAR, giro)
}

// ---------- El Carmen ----------

/** Ejes propios del templo: origen en el costado sur del crucero, +z hacia la plaza. */
const CARMEN: [number, number, number] = [67.5, 391.4, 182.45]
function carmen(t: Taller) {
  const Y = -3.9
  t.aparte(...CARMEN, t => {
    const c = t.cantera, k = t.tosco, N = 13, C = 14.2
    // Nave, crucero y presbiterio
    k.caja(29.4, 9.1, -3, N, -14.7, -5.2, MURO)
    k.caja(9.4, 17.8, -3, C, 0.7, -4.4, MURO).caja(14.6, 9.7, -3, C, 12.3, -5, MURO)
    c.caja(28.6, 8.4, N, N + 0.06, -14.7, -5.2, AZOTEA_ROJA).caja(8.7, 17.1, C, C + 0.06, 0.7, -4.4, AZOTEA_ROJA).caja(14, 9, C, C + 0.06, 12.3, -5, AZOTEA_ROJA)
    // Costado a la plaza: tres arcos ciegos encalados
    const s: [Punto, Punto] = [[-23.4, -0.05], [-4, -0.05]], l = t.lienzo('cantera', s), q = t.lienzo('tosco', s), L = l.largo, w = L / 3
    q.bloque(0, L, 9.7, N, -0.65, 0, MURO)
    l.arcos(0, L, 3, -2, 9.7, { imposta: 6.7, apoyo: 0.68, pilar: true, grueso: 0.62, color: SILLAR, piedra: MARCO })
    t.lienzo('liso', s).bloque(0, L, -2, 9.7, -0.7, -0.6, CAL)
    l.bloque(0, L, 9.85, 10.1, 0, 0.12, MARCO).bloque(0, L, -2, 0.5, -0.62, -0.5, SOMBRA)
    for (const [i, a] of [4.9, 9.6, 14.3].entries()) { perillon(c, -23.4 + a, -0.35, N, 1.5); if (i) l.gargola(a - 2.2, 11.4) }
    // Portada lateral dentro del arco de en medio
    const a = w * 1.5, f = -0.6
    l.bloque(a - 1.35, a + 1.35, 0, 4.3, f, f + 0.12, SILLAR).bloque(a - 1, a + 1, 0, 3.4, f + 0.12, f + 0.16, MADERA).labra(Talla.puerta, a - 1, a + 1, 0, 3.4, f + 0.18, MADERA)
    for (const e of [-1, 1]) {
      l.bloque(a + e * 1.62 - 0.23, a + e * 1.62 + 0.23, 0, 4.35, f, f + 0.32, MARCO).labra(Talla.estrias, a + e * 1.62 - 0.19, a + e * 1.62 + 0.19, 1, 4, f + 0.33, MARCO, 0.4).bloque(a + e * 1.62 - 0.32, a + e * 1.62 + 0.32, 0, 0.9, f, f + 0.42, MARCO).bloque(a + e * 1.62 - 0.3, a + e * 1.62 + 0.3, 4.1, 4.35, f, f + 0.4, MARCO)
      obelisco(c, -23.4 + a + e * 1.5, -0.25, 5.25, 1.7)
      l.pon(new THREE.BoxGeometry(1.1, 0.22, 0.5).rotateZ(-e * 0.42), MARCO, a + e * 1.3, 5.45, f + 0.3)
    }
    l.moldura(a - 2.15, a + 2.15, 5.2, 0.6, 0.55, f, MARCO).labra(Talla.escudo, a - 0.4, a + 0.4, 3.5, 4.5, f + 0.2, MARCO)
    l.bloque(a - 0.75, a + 0.75, 5.2, 7.5, f, f + 0.35, SILLAR).nicho(a, 5.55, 0.62, 1.55, 5, f + 0.35, MARCO).moldura(a - 1, a + 1, 7.75, 0.3, 0.4, f + 0.2, MARCO)
    l.pon(saca(new THREE.Shape(v2([[-1, 0], [1, 0], [0, 0.85]])), 0.4), MARCO, a, 7.75, f)
    cruz(c, -23.4 + a, 0.3 - 0.6, 8.55, 0.7, { piedra: MARCO })
    // Crucero: ventana alta al poniente, pretiles con copas
    for (const [x, z, giro] of [[-4, -2.4, -Math.PI / 2], [5.4, 2, Math.PI / 2]] as const) { const m = cara(c, x, z, giro, 0, 2); ventanita(m, 1, 10.8, 1.5, 1.7) }
    for (const [x, z] of [[-3.6, 4.1], [0.7, 4.1], [5, 4.1], [12.4, -0.5], [19.2, -0.5], [19.2, -4.8], [19.2, -9.4], [-3.6, -12.8], [5, -12.8]]) perillon(c, x, z, C, 1.6)
    // Presbiterio: dos tramos con óculo y ventana al sur
    const sur = t.lienzo('cantera', [[5.4, 0.13], [19.6, 0.13]])
    for (const a of [4.2, 10]) { oculo(sur, a, 10.3, 0.95, SILLAR); sur.bloque(a - 0.95, a + 0.95, 6, 8.6, 0, 0.05, SOMBRA); ventanita(sur, a, 6.2, 1.2, 2.1, { f: 0.05 }) }
    for (const a of [1.2, 7, 12.6]) sur.gargola(a, 12.9)
    for (const [x, z] of [[9.6, 0.6], [5.9, 0.6]]) k.caja(1.2, 1.3, -3, 7, x, z, MURO)
    // Cúpula de azulejo
    tambor(c, 0.7, -5, 4.55, C, 18, '#cf9f8d', (l, _, L) => { l.bloque(L / 2 - 0.72, L / 2 + 0.72, C + 0.75, 17.2, 0, 0.07, SOMBRA); ventanita(l, L / 2, C + 1.05, 1.05, 1.95) }, '#dbb3a2')
    for (let i = 0; i < 8; i++) { const q = (i + 0.5) * Math.PI / 4; perillon(c, 0.7 + Math.sin(q) * 5.6, -5 + Math.cos(q) * 5.6, C, 1.3) }
    media(t.liso, 0.7, -5, 18.2, 4.75, 3.9, ['#eceff0', '#bccad6'], { nu: 64, nv: 15, ochavo: 0.7, tinta: (i, j) => (i + j) % 2, fin: 0.93 })
    nervios(c, 0.7, -5, 18.2, 4.78, 3.9, '#d9c0b0', 0.12)
    linterna(c, 0.7, -5, 22, { r: 0.8, alto: 1.5, color: '#d8ab99', cupula: '#cfd6db', cruz: 2.1 })
    torreCarmen(t)
    camarin(t)
  }, Y)
  // Atrio y sus bardas
  firme(t, [[9, 357], [63, 356.6], [63, 391.6], [9, 400.5]], '#c3aea0', 0.2, 2.6)
  firme(t, [[73, 356.4], [104, 355.4], [111, 402.4], [73, 404]], '#c3aea0')
  const g = 50.7, y = t.suelo(g, 356.6)
  ondas(t, [35.6, 356.7], [g - 2.6, 356.7], 4, y, y + 0.95, y + 2, { reja: y + 3, remate: 1.3 })
  for (const [a, b, d] of [[22.2, 35.6, 0.7], [8.8, 22.2, 1.3]]) ondas(t, [a, 356.8], [b, 356.7], 4, y - d, y - d + 0.95, y - d + 2, { reja: y - d + 3, remate: 1.3 })
  ondas(t, [g + 2.6, 356.7], [58.6, 356.6], 2, y, y + 0.95, y + 2, { reja: y + 3, remate: 1.3 })
  ondas(t, [75.4, 356.2], [104, 355.4], 9, t.suelo(88, 356), t.suelo(88, 356) + 0.95, t.suelo(88, 356) + 1.9, { reja: t.suelo(88, 356) + 2.8 })
  // Portón: dos pilares con copa, faroles y hoja de forja
  for (const e of [-1, 1]) {
    const x = g + e * 2.1
    t.cantera.caja(1.1, 1, y - 2, y + 4.7, x, -356.7, SILLAR).caja(1.4, 1.3, y - 2, y + 0.8, x, -356.7, SILLAR).caja(1.5, 1.4, y + 4.7, y + 5.05, x, -356.7, MARCO)
    t.cantera.caja(0.7, 0.12, y + 1.1, y + 4.3, x, -356.16, MARCO)
    perillon(t.cantera, x, -356.7, y + 5.05, 1.5)
    new Lienzo(t.cantera, [x - 1, 356.2], [x + 1, 356.2], 0).arbotante(1, y + 4)
  }
  const h = new Lienzo(t.cantera, [g - 1.55, 356.7], [g + 1.55, 356.7], 0)
  h.reja(0, 1.5, y + 0.1, y + 4.1, 0, 0.17).reja(1.6, 3.1, y + 0.1, y + 4.1, 0, 0.17).pon(new THREE.TorusGeometry(0.75, 0.05, 5, 16, Math.PI), HIERRO, 1.55, y + 4.1, 0).pon(new THREE.TorusGeometry(0.4, 0.04, 5, 14), HIERRO, 1.55, y + 4.45, 0)
}
/** Torre de un cuerpo con dos arcos desiguales y, en lugar de cúpula, espadaña de dos niveles al frente. */
function torreCarmen(t: Taller) {
  const c = t.cantera, k = t.tosco, w = 6.2, x = -26.4, z = 1.9, A = 14, B = 18.6
  k.caja(w, w, -3, A, x, z, MURO)
  c.caja(w + 0.7, w + 0.7, A - 0.12, A + 0.2, x, z, MARCO).caja(w + 0.35, w + 0.35, A - 0.35, A - 0.12, x, z, MARCO)
  for (let i = 0; i < 4; i++) {
    const l = cara(c, x, z, i * Math.PI / 2, w / 2 - 0.1, w - 0.2), a = (w - 0.2) / 2
    calado(l, a, A + 0.2, [[-a, 0], [a, 0], [a, B - A - 0.2], [-a, B - A - 0.2]], [[-0.95, 0.85, 1.35, 2.1], [1, 1.05, 0.7, 2.85]], 0.8, SILLAR)
    for (const [d, r, b, h] of [[-0.95, 0.85, 1.35, 2.1], [1, 1.05, 0.7, 2.85]]) arcoAbierto(l, a + d, A + 0.2 + b, r, h)
    l.bloque(0, a * 2, A + 1.1, A + 1.28, 0, 0.1, MARCO).bloque(0, 0.35, A + 0.2, B, 0, 0.08, MARCO).bloque(a * 2 - 0.35, a * 2, A + 0.2, B, 0, 0.08, MARCO)
    campana(c, x + Math.sin(i * Math.PI / 2) * 2.3 + Math.cos(i * Math.PI / 2), z + Math.cos(i * Math.PI / 2) * 2.3 - Math.sin(i * Math.PI / 2), A + 1.5, 1.05)
  }
  c.caja(w + 0.7, w + 0.7, B, B + 0.3, x, z, MARCO).caja(w + 0.3, w + 0.3, B - 0.25, B, x, z, MARCO).caja(w, w, B + 0.3, B + 0.75, x, z, SILLAR).caja(w - 0.6, w - 0.6, B + 0.5, B + 0.8, x, z, AZOTEA_ROJA)
  for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) perillon(c, x + a * 2.75, z + b * 2.75, B + 0.75, 1.5)
  // Espadaña
  const y = B + 0.75, l = new Lienzo(c, [x, -(z + 2.6)], [x + 1, -(z + 2.6)], 0)
  const s: Vec[] = [[-2.5, 0], [2.5, 0], [2.1, 0.3], [1.85, 0.8], [1.85, 2.75], [-1.85, 2.75], [-1.85, 0.8], [-2.1, 0.3]]
  calado(l, 0, y, s, [[0, 1, 0.45, 1.75]], 1.5, SILLAR); arcoAbierto(l, 0, y + 0.45, 1, 1.75)
  c.caja(4.3, 2.1, y + 2.75, y + 3.05, x, z + 1.85, MARCO)
  calado(l, 0, y + 3.05, [[-1.2, 0], [1.2, 0], [1.2, 2.3], [-1.2, 2.3]], [[0, 0.8, 0.5, 1.4]], 1.3, SILLAR, -0.1); arcoAbierto(l, 0, y + 3.55, 0.8, 1.4, -0.1)
  c.caja(2.8, 1.7, y + 5.35, y + 5.6, x, z + 1.85, MARCO)
  l.pon(saca(new THREE.Shape().absellipse(0, 0, 1, 0.8, 0, Math.PI, false, 0) as THREE.Shape, 1.1), SILLAR, 0, y + 5.6, -1.3)
  for (const e of [-1, 1]) { perillon(c, x + e * 1.65, z + 1.85, y + 3.05, 1.6); perillon(c, x + e * 1.15, z + 1.85, y + 5.6, 0.7) }
  perillon(c, x, z + 1.85, y + 6.35, 0.75); cruz(c, x, z + 1.85, y + 7, 1.7)
  // Estribos y arbotantes que forman el pórtico suelto del atrio
  for (const e of [-1, 1]) { k.caja(1.5, 1.2, -3, 3.6, x + e * 2.5, z + 3.6, MURO); arbotante(t, x + e * 2.45, z + 3.1, 0, 0, 10.2, 2.7, 1.25) }
  arbotante(t, x + 3.1, z + 2.45, Math.PI / 2, 0, 10.2, 2.7, 1.25)
  arbotante(t, x - 3.1, z + 2.45, -Math.PI / 2, 0, 10.2, 2.7, 1.25)
}
/** Rosca de un arco que deja pasar la luz. */
function arcoAbierto(l: Lienzo, a: number, y: number, w: number, h: number, f = 0, color = MARCO) {
  const r = w / 2, e = 0.2, s = new THREE.Shape()
  s.absarc(0, 0, r + e, 0, Math.PI, false).absarc(0, 0, r, Math.PI, 0, true)
  l.pon(saca(s, 0.1, 6), color, a, y + h - r, f)
}
/** Camarín de cúpula de cantera junto al presbiterio, sobre un pórtico con escalinata. */
function camarin(t: Taller) {
  const c = t.cantera, k = t.tosco, x = 23.5, z = -8.7, w = 7.8, d = 8.8, H = 9.6
  gradas(c, x + 0.6, z + 0.6, w, d, 5, 0.75)
  k.caja(w, d, -3, H, x, z, MURO); c.caja(w - 0.7, d - 0.7, H, H + 0.08, x, z, AZOTEA_ROJA)
  const s = t.lienzo('cantera', [[x - w / 2, -(z + d / 2)], [x + w / 2, -(z + d / 2)]]), e = t.lienzo('cantera', [[x + w / 2, -(z + d / 2)], [x + w / 2, -(z - d / 2)]])
  arco(s, 2.7, 1.6, 3, 3.3, { ancho: 0.45, vuelo: 0.12, marco: SILLAR }); arco(e, 3.9, 1.6, 3, 3.3, { ancho: 0.45, vuelo: 0.12, marco: SILLAR })
  arco(s, 4.2, 5.7, 1.5, 2.6, { ancho: 0.35, marco: SILLAR }); ventanita(e, 3.4, 5.6, 1.4, 2.4)
  k.caja(1.7, 1.7, -3, 4.3, x + w / 2, z + d / 2, MURO).caja(1.1, 1.1, 4.3, 5, x + w / 2 - 0.2, z + d / 2 - 0.2, MURO).caja(0.9, 1.1, -3, 5.4, x + w / 2 + 0.4, z - 1.6, MURO)
  s.bloque(0, w, H - 0.1, H + 0.12, -0.4, 0.1, MARCO); e.bloque(0, d, H - 0.1, H + 0.12, -0.4, 0.1, MARCO)
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1]]) obelisco(c, x + a * (w / 2 - 0.5), z + b * (d / 2 - 0.5), H, 1.6)
  tambor(c, x, z, 3.5, H, H + 1.9, SILLAR, (l, _, L) => oculo(l, L / 2, H + 0.95, 0.5))
  media(c, x, z, H + 2.1, 3.7, 2.9, ['#c08f7b'], { nu: 32, nv: 8, ochavo: 0.9, fin: 0.93 })
  linterna(c, x, z, H + 4.85, { r: 0.62, alto: 1.25, cupula: '#c08f7b', cruz: 1.5 })
}
/** Capilla al sur: dos cúpulas rojas detrás de una barda de arcos invertidos. */
function capilla(t: Taller) {
  const Y = -2.6, atrio = t.suelo(62.3, 380.4) - Y
  t.aparte(CARMEN[0], CARMEN[1], CARMEN[2], t => {
    const c = t.cantera, k = t.tosco, r = t.liso, x = 1, z = 19.6
    k.caja(9.6, 30.9, -3, 4.7, x + 0.1, 19.7, MURO).caja(14.6, 7.8, -3, 5, x, z, MURO)
    c.caja(9, 30, 4.7, 4.78, x + 0.1, 19.8, AZOTEA_ROJA)
    // Brazos con bóveda roja y testero curvo
    for (const e of [-1, 1]) {
      const s = new THREE.Shape().moveTo(-3.9, 0).absellipse(0, 0, 3.9, 1.9, Math.PI, 0, true, 0).closePath() as THREE.Shape
      const l = cara(k, x, z, e * Math.PI / 2, 7.3, 7.8)
      l.pon(saca(s, 0.7, 12), MURO, 3.9, 5, -0.65)
      r.add(saca(new THREE.Shape().moveTo(-3.5, 0).absellipse(0, 0, 3.5, 1.55, Math.PI, 0, true, 0).closePath() as THREE.Shape, 6.6, 12), ROJO, e > 0 ? x : x - 6.6, 5, z, Math.PI / 2)
      ventanita(cara(c, x, z, e * Math.PI / 2, 7.35, 7.8), 3.9, 3.4, 0.9, 1.3)
      if (e < 0) ventanita(cara(c, x, z, -Math.PI / 2, 7.35, 7.8), 3.9, 0.9, 1.3, 1.6)
      for (const b of [-1, 1]) { k.caja(0.9, 0.9, -3, 5.4, x + e * 7.1, z + b * 4.1, MURO); obelisco(c, x + e * 7.1, z + b * 4.1, 5.4, 1.3) }
    }
    r.add(saca(new THREE.Shape().moveTo(-4.1, 0).absellipse(0, 0, 4.1, 1.5, Math.PI, 0, true, 0).closePath() as THREE.Shape, 11.4, 12), ROJO, x, 4.7, 4.5)
    // Costado al atrio: puerta y ventana
    const po = cara(c, x + 0.1, 10, -Math.PI / 2, 4.8, 10)
    po.vano(6.2, 1.5, atrio + 0.1, atrio + 3, { marco: MARCO, puerta: true, hoja: MADERA }); ventanita(po, 6.2, 3.4, 1.2, 1); po.pilastra(3, atrio, 4.4, 0.5, SILLAR)
    // Cúpula mayor de la capilla: anillo de cantera, faldón blanco, cuatro lucarnas y cuatro nichos ciegos
    const R = 4.55, y = 7.1
    c.prisma(R + 0.75, 8, 4.7, y, x, z, SILLAR).prisma(R + 1.1, 8, y - 0.1, y + 0.18, x, z, MARCO).prisma(R + 0.95, 8, y - 0.75, y - 0.55, x, z, MARCO)
    r.prisma(R + 0.78, 8, y + 0.18, y + 1.15, x, z, CAL)
    media(r, x, z, y + 0.25, R + 0.18, 4.15, [ROJO], { nu: 40, nv: 10, fin: 0.94 })
    for (let i = 0; i < 8; i++) {
      const q = i * Math.PI / 4, l = cara(r, x, z, q, R + 0.5, 3), p = cara(c, x, z, q, R + 0.5, 3)
      if (i % 2 === 0) {
        r.caja(2.5, 2.7, y + 0.18, y + 2.25, x + Math.sin(q) * (R - 0.85), z + Math.cos(q) * (R - 0.85), CAL, q)
        l.pon(saca(new THREE.Shape().moveTo(-1.25, 0).absellipse(0, 0, 1.25, 0.75, Math.PI, 0, true, 0).closePath() as THREE.Shape, 2.6), CAL, 1.5, y + 2.25, -2.6)
        for (const e of [-1, 1]) p.bloque(1.5 + e * 1 - 0.16, 1.5 + e * 1 + 0.16, y + 0.18, y + 2.1, 0, 0.14, MARCO)
        arco(p, 1.5, y + 0.4, 1.3, 2.25, { ancho: 0.2, f: 0.02 })
        const s = new THREE.Shape().moveTo(-1.55, -0.1).quadraticCurveTo(-0.9, 0.95, 0, 1.15).quadraticCurveTo(0.9, 0.95, 1.55, -0.1).lineTo(1.3, -0.1).quadraticCurveTo(0.8, 0.68, 0, 0.85).quadraticCurveTo(-0.8, 0.68, -1.3, -0.1).closePath() as THREE.Shape
        p.pon(saca(s, 0.55), MARCO, 1.5, y + 2.2, -0.3)
        obelisco(c, x + Math.sin(q) * (R + 0.45), z + Math.cos(q) * (R + 0.45), y + 3.2, 0.8, MARCO, q)
      } else {
        // Faldón blanco que sube en pico con su nicho ciego
        l.pon(saca(new THREE.Shape(v2([[-1.9, 0], [1.9, 0], [0.75, 1.1], [0, 1.5], [-0.75, 1.1]])), 1.4), CAL, 1.5, y + 1.1, -1.25)
        p.bloque(0.95, 2.05, y + 1.1, y + 2, 0, 0.22, SILLAR).bloque(1.2, 1.8, y + 1.25, y + 1.85, 0.22, 0.25, SOMBRA)
        p.pon(saca(new THREE.Shape(v2([[-0.75, 0], [0.75, 0], [0.1, 1.15], [-0.1, 1.15]])), 0.35), MARCO, 1.5, y + 2, -0.05)
      }
    }
    linterna(c, x, z, y + 4.25, { r: 0.95, alto: 1.5, color: '#c79080', cupula: ROJO, cruz: 1.8 })
    for (let i = 0; i < 8; i++) { const q = (i + 0.5) * Math.PI / 4; perillon(c, x + Math.sin(q) * 1.2, z + Math.cos(q) * 1.2, y + 5.95, 0.45) }
    // Cúpula baja del sur, con dos ojos de buey
    const S = 30.2
    c.prisma(4.1, 8, 4.7, 4.95, x, S, MARCO)
    media(r, x, S, 4.75, 3.95, 2.75, [ROJO], { nu: 36, nv: 8 })
    for (const q of [Math.PI / 4, -Math.PI / 4]) r.add(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 12).rotateX(Math.PI / 2), ROJO, x + Math.sin(q) * 3.4, 5.4, S + Math.cos(q) * 3.4, q).add(new THREE.CircleGeometry(0.38, 12), OSCURO, x + Math.sin(q) * 4.02, 5.4, S + Math.cos(q) * 4.02, q)
    c.prisma(0.85, 8, 7.35, 7.65, x, S, MARCO); perillon(c, x, S, 7.6, 1.7)
    // Barda del perímetro: ventana, óculo y ventana hacia la plaza
    const V = 3.8, P = 5, B = 35.4
    for (const e of [-1, 1]) c.caja(3.4, 11.6, 3.05, 3.12, x + e * 6.3, 29.6, AZOTEA_ROJA)
    const D: [Punto, Punto][] = [[[-6.9, -B], [8.9, -B]], [[8.9, -B], [8.9, -23.6]], [[-6.9, -23.6], [-6.9, -B]]]
    D.forEach(([p, q], i) => ondas(t, p, q, i ? 5 : 7, 0, V, P, { grueso: 0.7, remate: 1.25, hondo: 3 }))
    const l = t.lienzo('cantera', D[0])
    for (const a of [3, 13]) { l.bloque(a - 0.75, a + 0.75, 1.15, 2.65, 0, 0.1, SILLAR); ventanita(l, a, 1.4, 0.95, 1, { f: 0.1, barrotes: true }) }
    oculo(l, 8.6, 2, 0.62, SILLAR); l.bloque(7.1, 7.24, -1, 3.3, 0, 0.12, SOMBRA)
  }, Y)
}

// ---------- Casa de la Cultura ----------

const CONVENTO: Punto[] = [[30, 400.2], [38.4, 399.7], [38.5, 402.4], [63.8, 401.4], [63.9, 404.8], [73.3, 404.5], [112, 402.6], [128.2, 458.5], [32.4, 463.5]]
const ALA: Punto[] = [[7.7, 401.3], [30, 400.2], [30.4, 410.9], [7.8, 411.8]]
const EXPLANADA: Punto[] = [[73.5, 412.8], [106, 411], [118.1, 451.1], [77, 453.3]]
const CLAUSTROS: Punto[][] = [[[44.8, 410.9], [64.7, 409.6], [65.9, 427], [46, 428.4]], [[49, 441.7], [66.6, 440.5], [67.5, 452.8], [49.8, 453.9]]]
function cultura(t: Taller) {
  const T = 6.9, P = nivel(EXPLANADA, t.suelo), E = P + 4.4
  casco(t, CONVENTO, { y0: -11, y1: T, color: MURO, clase: 'tosco', patios: [EXPLANADA], pretil: 0.7, techo: AZOTEA_ROJA }, CLAUSTROS)
  cuerpo(t, ALA, { y0: -9, y1: 4.6, color: MURO, clase: 'tosco', pretil: 0.7, techo: AZOTEA_ROJA })
  // Los cuatro muros del patio, cada uno con los vanos que se ven en las fotos
  const [s, o, n, e] = [0, 3, 2, 1].map(i => {
    const p: [Punto, Punto] = [EXPLANADA[i], EXPLANADA[(i + 1) % 4]]
    return lados(EXPLANADA, true).find(l => l.every(q => p.includes(q)))!
  }).map(l => t.lienzo('cantera', l))
  const g = (l: Lienzo, a: number) => { const [x, z] = l.en(a, 0.4); return t.suelo(x, -z) + 0.1 }
  const alta = (l: Lienzo, vs: number[], altas: number[] = [], balcon: number[] = []) => {
    for (const a of vs) ventanita(l, a, E + 1.1, 0.95, 1.15)
    for (const a of altas) ventanita(l, a, E + 0.45, 1.05, 2)
    for (const a of balcon) ventanita(l, a, E + 0.3, 1.2, 2.2, { balcon: true })
    l.bloque(0, l.largo, E, E + 0.2, 0, 0.14, MARCO).bloque(0, l.largo, T + 0.7, T + 0.85, -0.35, 0.12, MARCO)
    for (let a = 2.2; a < l.largo - 1; a += 3.6) l.gargola(a, T + 0.1)
  }
  alta(s, [9, 17.3, 25, 29.4], [5.4, 21.4]); for (const a of [12.6, 19, 28.6]) ventanita(s, a, g(s, a) + 0.9, 1.1, 1.5, { barrotes: true })
  arco(s, 7.2, g(s, 7.2), 2.7, 3.7, { ancho: 0.45, marco: SILLAR })
  // Poniente: once ejes arriba con puerta en el quinto; abajo ventana, tres puertas, paso de arco y óculo, entre dos estribos
  alta(o, [1.5, 5.2, 8.9, 12.7, 20.1, 23.8, 27.5, 31.3, 35, 38.7], [], [17.1]); ventanita(o, 5.5, g(o, 5.5) + 0.7, 0.95, 1.4, { barrotes: true })
  for (const a of [12, 20.4, 27.4]) ventanita(o, a, g(o, a) + 0.2, 1.3, 2.1, { barrotes: true })
  arco(o, 31.6, g(o, 31.6), 3.3, 3.6, { ancho: 0.4, marco: SILLAR }); oculo(o, 38.4, g(o, 38.4) + 2.1, 0.5, SILLAR)
  for (const a of [8.4, 23.4]) t.tosco.caja(1, 1.1, P - 4, E, ...o.en(a, 0.4), MURO, o.giro)
  alta(n, [3, 7.4, 11.8, 16.2, 20.6, 25.4, 30, 34.4, 38.6]); for (const a of [14.4, 20.4]) ventanita(n, a, g(n, a), 1.3, 2.3)
  arco(n, 9, g(n, 9), 2.3, 3.2, { ancho: 0.4, marco: SILLAR }); arco(n, 28, g(n, 28), 5, 4, { ancho: 0.45, marco: SILLAR }); arco(n, 34.6, g(n, 34.6), 2.4, 3.3, { ancho: 0.4, marco: SILLAR })
  alta(e, [3.4, 7.8, 12.2, 16.6, 21, 25.4, 29.8, 34.2, 38.4]); arco(e, 11.6, g(e, 11.6), 3.4, 3.8, { ancho: 0.45, marco: SILLAR }); arco(e, 16, g(e, 16), 1.7, 2.8, { ancho: 0.35, marco: SILLAR })
  for (const a of [20.4, 24.8, 29.2]) arco(e, a, g(e, a), 3.2, 3.7, { ancho: 0.45, marco: SILLAR })
  for (const l of [s, o, n, e]) for (const a of [4, 14.6, 23, 30]) l.arbotante(a, g(l, a) + 3.9)
  // Claustros interiores
  CLAUSTROS.forEach((a, i) => { const y = bajoClaustro(t, a); claustro(t, a, y, T - 0.1, y + 5, i ? [5, 3] : [5, 4], 'ventanas') })
  fuenteOctagonal(t.cantera, [55.4, 419], bajoClaustro(t, CLAUSTROS[0]), 1.8, 1)
  // Fachadas exteriores, sobrias
  lados(CONVENTO).forEach(p => {
    const l = t.lienzo('cantera', p), [mx, my] = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]
    if (l.largo < 20 || (my < 404 && mx < 70)) return
    const sur = my < 405, w = 4.6, k = Math.floor((l.largo - 3) / w), g = (l.largo - (k - 1) * w) / 2, b = Math.max(t.suelo(...p[0]), t.suelo(...p[1]))
    l.bloque(0, l.largo, T + 0.7, T + 0.85, -0.4, 0.12, MARCO).bloque(0, l.largo, E, E + 0.2, 0, 0.12, MARCO)
    for (let i = 0; i < k; i++) {
      const a = g + i * w
      // Lo que tapan el templo y el camarín no lleva vanos
      if (sur && a < 24.5) continue
      ventanita(l, a, E + 1.1, 0.95, 1.15)
      if (i % 2) l.gargola(a + w / 2, T + 0.1)
      if (!sur && i % 3 === 1) ventanita(l, a, Math.max(b + 1.2, E - 3.4), 1, 1.3, { barrotes: true })
    }
    if (sur) { const b = t.suelo(97, 402); arco(l, 24.6, b, 2.5, 3.4, { ancho: 0.45, marco: SILLAR }); ventanita(l, 31, b + 1, 1, 1.4, { barrotes: true }) }
  })
  const w = t.lienzo('cantera', lados(ALA).find(([p, q]) => p[0] < 10 && q[0] < 10)!), b = t.suelo(8, 406)
  w.bloque(0, w.largo, b + 5.8, b + 6.05, 0, 0.16, MARCO).cornisa(5.3, 0.3, 0.35, MARCO); arco(w, w.largo / 2, b, 2.8, 4.4, { ancho: 0.5, vuelo: 0.2, puerta: true })
  for (const d of [-3.4, 0, 3.4]) ventanita(w, w.largo / 2 + d, b + 7.4, 1.2, 2.2, { balcon: !d })
  for (const d of [-3.6, 3.6]) ventanita(w, w.largo / 2 + d, b + 1.7, 1.1, 1.7, { barrotes: true })
}

// ---------- La Cruz ----------

function cruzMadero(t: Taller) {
  const Y = t.suelo(281, 39), ROSA = '#ccaa99'
  firme(t, [[271.4, 34], [281, 34], [281, 45.2], [271.4, 45.4]], '#c3aea0')
  t.aparte(281, 39.6, 270, t => {
    const c = t.cantera, k = t.tosco, A = 6.2, B = 10.5
    // Naves laterales bajas, nave central alta a dos aguas y estribos con pináculo
    k.caja(11.5, 34.6, -3, A, 0, -17.6, MURO); k.caja(8.8, 34.4, A, B, 0, -17.6, MURO)
    c.caja(11.5, 34.6, A, A + 0.18, 0, -17.6, MARCO).caja(9, 34.6, B - 0.1, B + 0.15, 0, -17.6, MARCO)
    c.add(saca(new THREE.Shape(v2([[-4.4, 0], [4.4, 0], [0, 1.5]])), 33.4), '#b4a39c', 0, B + 0.14, -34.4)
    for (const s of [-1, 1]) for (const z of [-6.2, -13.7, -20.7, -27.2]) {
      if (s > 0 && z > -7) continue
      k.caja(1.25, 1.3, A, 8.9, s * 5.05, z, MURO); c.caja(1.55, 1.6, 8.9, 9.2, s * 5.05, z, MARCO); obelisco(c, s * 5.05, z, 9.2, 2.5)
      const l = cara(c, s * 0.02, z - 3.4, s * Math.PI / 2, 4.4, 2); ventanita(l, 1, 7.4, 1.1, 1.7)
    }
    const m = cara(c, 0, -17.6, -Math.PI / 2, 5.75, 34.6)
    m.bloque(0, 34.6, 0, 0.8, 0, 0.12, SOMBRA); for (const a of [6, 15, 24]) { m.gargola(a, A - 0.4); m.arbotante(a + 3, 3.7) }
    // Fachada: cuerpo bajo dórico con puerta y cuatro nichos
    const l = t.lienzo('cantera', [[-5.9, 0], [5.9, 0]]), a = 5.9
    l.bloque(0, 11.8, -3, A - 0.5, -0.3, 0.25, SILLAR).bloque(-0.1, 11.9, -3, 1.3, 0, 0.42, SILLAR).bloque(-0.12, 11.92, 1.25, 1.4, 0, 0.5, MARCO)
    for (const d of [-5.5, -3.65, -1.85, 1.85, 3.65, 5.5]) l.bloque(a + d - 0.27, a + d + 0.27, 1.4, 4.75, 0.25, 0.42, MARCO).bloque(a + d - 0.36, a + d + 0.36, 4.55, 4.8, 0.25, 0.5, MARCO).bloque(a + d - 0.42, a + d + 0.42, -3, 1.3, 0.4, 0.6, MARCO)
    for (const d of [-4.58, -2.75, 2.75, 4.58]) { arco(l, a + d, 1.6, 0.95, 2.3, { f: 0.25, color: SOMBRA, ancho: 0.16, vuelo: 0.1 }) }
    l.bloque(a - 1.25, a + 1.25, -1, 1.5, 0.2, 0.62, OSCURO)
    arco(l, a, 0, 2.3, 4.3, { f: 0.6, puerta: true, color: '#7d3b2c', ancho: 0.32, vuelo: 0.2 }); l.bloque(a - 0.2, a + 0.2, 4.2, 4.9, 0.6, 0.95, MARCO)
    l.bloque(0, 11.8, 4.8, 5.5, 0, 0.36, SILLAR).moldura(-0.25, 12.05, A + 0.05, 0.6, 0.95, 0.1, MARCO)
    for (let i = 0; i < 26; i++) l.bloque(0.2 + i * 0.45, 0.4 + i * 0.45, 5.4, 5.62, 0.3, 0.62, MARCO)
    // Cuerpo alto jónico, ventana, nichos con venera y volutas
    l.bloque(a - 4.55, a + 4.55, A, B, -0.3, 0.12, SILLAR).bloque(a - 4.7, a + 4.7, A, 7.25, 0, 0.28, SILLAR).bloque(a - 4.8, a + 4.8, 7.2, 7.35, 0, 0.34, MARCO)
    for (const d of [-4.25, -2.25, 2.25, 4.25]) l.bloque(a + d - 0.25, a + d + 0.25, 7.35, 9.6, 0.12, 0.3, MARCO).bloque(a + d - 0.34, a + d + 0.34, 9.35, 9.65, 0.12, 0.4, MARCO).bloque(a + d - 0.36, a + d + 0.36, 6.3, 7.2, 0.2, 0.4, MARCO)
    for (const d of [-3.25, 3.25]) { arco(l, a + d, 7.4, 1.1, 2, { f: 0.12, color: SOMBRA, ancho: 0.14, vuelo: 0.1 }); l.pon(venera(0.52), MARCO, a + d, 8.85, 0.2) }
    ventanita(l, a, 7.05, 1.9, 2.5, { f: 0.2, barrotes: true })
    l.bloque(a - 4.55, a + 4.55, 9.65, 10.2, 0, 0.24, SILLAR).moldura(a - 4.75, a + 4.75, B + 0.1, 0.42, 0.6, 0.05, MARCO)
    for (const s of [-1, 1]) l.pon(saca(new THREE.Shape().moveTo(0, 0).lineTo(s * 1.3, 0).lineTo(s * 1.3, 0.45).quadraticCurveTo(s * 0.2, 0.5, 0, 3.1).closePath() as THREE.Shape, 0.6), SILLAR, a + s * 4.5, A, -0.45)
    // Frontón con medallón, pináculos y la cruz de piedra
    const F = B + 0.1
    l.pon(saca(new THREE.Shape(v2([[-4.7, 0], [4.7, 0], [0, 2]])), 0.7), SILLAR, a, F, -0.55)
    for (const s of [-1, 1]) l.pon(new THREE.BoxGeometry(5.2, 0.28, 0.95).rotateZ(-s * 0.4024), MARCO, a + s * 2.4, F + 1.12, 0.05)
    l.pon(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 18).rotateX(Math.PI / 2), MARCO, a, F + 0.85, 0.2).pon(new THREE.CylinderGeometry(0.45, 0.45, 0.18, 18).rotateX(Math.PI / 2), SOMBRA, a, F + 0.85, 0.2)
    for (const [d, y] of [[-4.5, 0.1], [-2.5, 0.95], [2.5, 0.95], [4.5, 0.1]]) obelisco(c, d, 0.2, F + y, 1.75)
    c.caja(0.7, 0.7, F + 1.9, F + 2.4, 0, 0.1, MARCO); cruz(c, 0, 0.1, F + 2.4, 2.1, { piedra: MARCO })
    // Torre de dos cuerpos iguales al sur, con cupulín y linternilla rojos
    const x = 9, z = -3.3, w = 5.3
    c.caja(w, w, -3, 10, x, z, ROSA)
    const cuerpos: [number, number][] = [[10, 13.9], [13.9, 17.5]]
    c.caja(w + 0.7, w + 0.7, 9.9, 10.2, x, z, MARCO)
    for (const [y0, y1] of cuerpos) {
      for (let i = 0; i < 4; i++) {
        const p = cara(c, x, z, i * Math.PI / 2, w / 2, w), l = p, h = y1 - y0
        calado(l, w / 2, y0, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], [[-1.05, 1, 0.65, 2.35], [1.05, 1, 0.65, 2.35]], 0.7, ROSA)
        for (const d of [-1.05, 1.05]) arcoAbierto(p, w / 2 + d, y0 + 0.65, 1, 2.35)
        p.bloque(0, w, y0 + 0.4, y0 + 0.58, 0, 0.12, MARCO)
      }
      c.caja(w + 0.85, w + 0.85, y1 - 0.35, y1, x, z, MARCO).caja(w + 0.35, w + 0.35, y1 - 0.55, y1 - 0.35, x, z, MARCO)
    }
    campana(c, x + 1, z + 1.4, 11.3, 1); campana(c, x - 1, z + 1.4, 15, 1)
    c.caja(w - 0.3, w - 0.3, 17.5, 18.2, x, z, ROSA); media(t.liso, x, z, 18.1, 2.15, 1.75, [ROJO], { nu: 24, nv: 6 })
    linterna(c, x, z, 19.7, { r: 0.85, alto: 1.5, color: ROSA, cupula: ROJO, cruz: 1.6 }, true)
    // Reja del atrio y portón con arco de roleos
    const P = 9.4, r = (x0: number, z0: number, x1: number, z1: number) => { const l = t.lienzo('cantera', [[x0, -z0], [x1, -z1]]); l.bloque(0, l.largo, -2, 0.75, -0.4, 0, SILLAR).bloque(0, l.largo, 0.75, 0.9, -0.46, 0.06, MARCO).bloque(0, l.largo, 3.1, 3.16, -0.23, -0.17, HIERRO); reja(l, 0, l.largo, 0.9, 3.9, -0.2, 0.2) }
    r(-5.6, 0.4, -5.6, P); r(-5.6, P, 0.8, P); r(4.7, P, 5.6, P)
    for (const x of [1.3, 4.3]) c.caja(1, 1, -2, 4.6, x, P - 0.2, SILLAR).caja(1.25, 1.25, -2, 1, x, P - 0.2, SILLAR).caja(1.35, 1.35, 4.6, 4.95, x, P - 0.2, MARCO)
    forja(c, 2.8, 4.95, P - 0.2, 1.5); t.lienzo('cantera', [[1.8, 0.2 - P], [3.8, 0.2 - P]]).reja(0, 2, 0.1, 4.6, 0, 0.18).bloque(0, 2, 4.55, 4.65, -0.05, 0.05, HIERRO)
  }, Y)
}

// ---------- Capuchinas y Registro Civil ----------

/** Columna sencilla de torre o portada alta: fuste, basa y capitel. */
function fuste(m: Modelo, x: number, z: number, y0: number, y1: number, r: number, color = MARCO) {
  m.caja(r * 2.6, r * 2.6, y0, y0 + r * 1.2, x, z, color).caja(r * 2.8, r * 2.8, y1 - r, y1, x, z, color)
  m.add(new THREE.CylinderGeometry(r * 0.9, r, y1 - y0 - r * 2, 8, 1, true), color, x, (y0 + y1) / 2, z).add(new THREE.CylinderGeometry(r * 1.4, r * 0.9, r * 1.6, 8, 1, true), color, x, y1 - r * 1.8, z)
}
/** Balaustres entre dos puntos de un lienzo. */
function balaustres(l: Lienzo, a0: number, a1: number, y: number, h: number, f: number, n: number, color = MARCO) {
  l.bloque(a0, a1, y, y + h * 0.14, f - 0.12, f + 0.12, color).bloque(a0, a1, y + h * 0.86, y + h, f - 0.14, f + 0.14, color)
  for (let i = 0; i < n; i++) l.pon(new THREE.CylinderGeometry(0.06, 0.12, h * 0.72, 6), color, a0 + (i + 0.5) * (a1 - a0) / n, y + h / 2, f)
}
function capuchinas(t: Taller) {
  const Y = -11.35, GRIS = '#c9b4a8', LABRADA = '#b8917c'
  t.aparte(345, -460.9, 0, t => {
    const c = t.cantera, H = 12.6
    // Nave, crucero y ábside: dentro, el poniente queda a +x
    c.caja(10.6, 23.4, -3, H, 0, -11.75, MURO).caja(18.2, 10.3, -3, H, 0.05, -28.55, MURO).caja(10.5, 3.9, -3, H - 0.6, 0, -35.6, MURO)
    c.caja(10, 23, H, H + 0.06, 0, -11.75, TECHO).caja(17.6, 9.7, H, H + 0.06, 0.05, -28.55, TECHO)
    for (const [x, z, g, l] of [[5.3, -15, Math.PI / 2, 17], [9.15, -28.55, Math.PI / 2, 10.3], [7.2, -23.4, 0, 3.8]] as const) cara(c, x, z, g, 0, l).cornisa(H + 0.1, 0.28, 0.35, MARCO)
    // Fachada lisa de sillar con piñón mixtilíneo
    const l = t.lienzo('cantera', [[-5.2, 0], [3.75, 0]]), a = 4.75
    l.bloque(0, 8.95, -3, H, -0.6, 0.12, GRIS).bloque(0, 8.95, -3, 1, 0.12, 0.24, SOMBRA).cornisa(H + 0.05, 0.2, 0.25, MARCO)
    const pin = new THREE.Shape().moveTo(-4.1, 0).quadraticCurveTo(-3, 0.1, -2.65, 1.5).quadraticCurveTo(-2.3, 2.95, -1.1, 3.1).lineTo(-1, 3.35).lineTo(-0.55, 3.35).lineTo(-0.5, 3.6).lineTo(0.5, 3.6).lineTo(0.55, 3.35).lineTo(1, 3.35).lineTo(1.1, 3.1).quadraticCurveTo(2.3, 2.95, 2.65, 1.5).quadraticCurveTo(3, 0.1, 4.1, 0).closePath() as THREE.Shape
    l.pon(saca(pin, 0.9), GRIS, a, H, -0.75)
    l.pon(labrada(new THREE.ShapeGeometry(new THREE.Shape().moveTo(-2.5, -1.4).lineTo(-2.35, 1.4).quadraticCurveTo(-2, 2.6, -1, 2.8).lineTo(1, 2.8).quadraticCurveTo(2, 2.6, 2.35, 1.4).lineTo(2.5, -1.4).closePath() as THREE.Shape, 8), Talla.hojas, 0.42, 0.42), MARCO, a, H, 0.17)
    // Cordón del piñón
    for (const [x0, y0, x1, y1] of [[-3.4, 0.25, -2.7, 1.5], [-2.7, 1.5, -2, 2.75], [-2, 2.75, -0.9, 3.25], [-0.9, 3.35, 0.9, 3.65], [3.4, 0.25, 2.7, 1.5], [2.7, 1.5, 2, 2.75], [2, 2.75, 0.9, 3.25]]) {
      const q = Math.atan2(y1 - y0, x1 - x0)
      if (y1 > 3.5) l.bloque(a - 0.75, a + 0.75, H + 3.55, H + 3.75, -0.85, 0.3, MARCO)
      else l.pon(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + 0.12, 0.2, 1.1).rotateZ(q), MARCO, a + (x0 + x1) / 2, H + (y0 + y1) / 2, -0.28)
    }
    cruz(c, a - 5.2, -0.3, H + 3.75, 1.8)
    // Portada: puerta, columnas pareadas, repisón, ventana con San Francisco y frontón roto
    const f = 0.12
    arco(l, a, 0, 2.5, 4.4, { f: f + 0.25, puerta: true, ancho: 0.38, vuelo: 0.2 }); l.bloque(a - 1.75, a + 1.75, 0, 5.2, f, f + 0.25, GRIS).bloque(a - 1.25, a + 1.25, -0.5, 1, f + 0.24, f + 0.27, MADERA)
    for (const s of [-1, 1]) {
      l.bloque(a + s * 2.2 - 0.6, a + s * 2.2 + 0.6, -3, 1.1, 0, f + 0.75, MARCO).bloque(a + s * 1.72 - 0.75, a + s * 1.72 + 0.75, 6.2, 7.45, 0, f + 0.55, LABRADA).labra(Talla.escudo, a + s * 2.1 - 0.35, a + s * 2.1 + 0.35, 6.4, 7.3, f + 0.57, MARCO)
      for (const d of [1.95, 2.5]) l.columna(a + s * d, 1.1, 5.2, 0.2, f + 0.42, MARCO)
      for (const d of [1.2, 2]) l.columna(a + s * d, 7.6, 10.2, 0.17, f + 0.34, d > 1.5 ? MARCO : '#cf9f8d')
      l.pon(new THREE.BoxGeometry(1.7, 0.34, 0.85).rotateZ(-s * 0.62), MARCO, a + s * 1.65, 11.75, f + 0.3)
    }
    l.bloque(a - 2.7, a + 2.7, 5.2, 5.7, f, f + 0.62, LABRADA).moldura(a - 2.95, a + 2.95, 6.2, 0.5, 1.05, f, MARCO)
    l.moldura(a - 2.6, a + 2.6, 7.62, 0.28, 0.85, f, MARCO).labra(Talla.tablero, a - 0.95, a + 0.95, 6.3, 7.3, f + 0.03, MARCO)
    l.pon(new THREE.CylinderGeometry(0.62, 0.12, 0.9, 10), LABRADA, a, 7.05, f + 0.3)
    arco(l, a, 7.62, 1.25, 2.4, { f: f + 0.02, ancho: 0.2 }); l.santo(1.7, 'fraile', '#ddd3c8', a, 7.62, f + 0.5)
    l.bloque(a - 2.35, a + 2.35, 10.2, 10.6, f, f + 0.55, LABRADA).moldura(a - 2.6, a + 2.6, 10.95, 0.36, 0.85, f, MARCO)
    l.bloque(a - 0.7, a + 0.7, 10.95, 12.9, f, f + 0.3, LABRADA).nicho(a, 11.25, 0.55, 1.3, 11, f + 0.3, MARCO).moldura(a - 0.9, a + 0.9, 13.15, 0.28, 0.5, f, MARCO)
    for (const d of [-3.6, 3.3]) l.arbotante(a + d, 4.6)
    torreCapuchinas(t)
    // Costado poniente: portada lateral tapiada con frontón curvo, ventanas y crucero
    const p = t.lienzo('cantera', [[5.32, 6.2], [5.32, 23.4]])
    for (const s of [-1, 1]) p.bloque(2.2 + s * 1.5 - 0.3, 2.2 + s * 1.5 + 0.3, 0, 5.4, 0, 0.3, MARCO).bloque(2.2 + s * 1.2 - 0.18, 2.2 + s * 1.2 + 0.18, 6.4, 11, 0, 0.22, MARCO)
    arco(p, 2.2, 0, 1.9, 3.9, { color: MURO, ancho: 0.3 }); p.moldura(0.2, 4.2, 5.9, 0.5, 0.5, 0, MARCO); ventanita(p, 2.2, 7.1, 1.3, 2.6); p.moldura(0.6, 3.8, 11.2, 0.35, 0.45, 0, MARCO)
    p.pon(saca(new THREE.Shape().moveTo(-1.5, 0).lineTo(-1.5, 1.1).absarc(0, 1.1, 1.5, Math.PI, 0, true).lineTo(1.5, 0).closePath() as THREE.Shape, 0.8), GRIS, 2.2, 11.8, -0.6)
    p.pon(saca(new THREE.Shape().absarc(0, 0, 1.7, 0, Math.PI, false).absarc(0, 0, 1.4, Math.PI, 0, true) as THREE.Shape, 1), MARCO, 2.2, 12.9, -0.65).nicho(2.2, 12, 0.7, 1.6, 4, 0.2, MARCO)
    for (const a of [8.8, 14.6]) ventanita(p, a, 7.4, 1.2, 2.4)
    for (const a of [5.4, 11.8]) { p.bloque(a - 0.6, a + 0.6, -3, H - 1.4, 0, 0.8, MURO).moldura(a - 0.7, a + 0.7, H - 1.3, 0.3, 0.95, 0, MARCO); p.gargola(a + 1.6, H - 0.6) }
    const q = cara(c, 0.05, -28.55, Math.PI / 2, 9.1, 10.3); ventanita(q, 5.1, 7.4, 1.2, 2.4)
    // Cúpula roja baja con linterna blanca
    tambor(c, 0, -28.55, 4.7, H, H + 0.9, MURO, () => {})
    media(t.liso, 0, -28.55, H + 1.1, 4.85, 3, [ROJO], { nu: 36, nv: 8, fin: 0.94 })
    linterna(t.liso, 0, -28.55, H + 4, { r: 0.85, alto: 1.7, color: '#b9715c', cupula: ROJO, cruz: 1.6 })
    for (let i = 0; i < 8; i++) { const g = (i + 0.5) * Math.PI / 4; perillon(c, Math.sin(g) * 5.1, -28.55 + Math.cos(g) * 5.1, H + 1.1, 1.2, i % 2 ? '#e6ded5' : MARCO) }
  }, Y)
}
/** Tres cuerpos de cantera rojiza sobre un cubo de sillar: dos cuadrados con balaustradas y uno ochavado con casquete gallonado. */
function torreCapuchinas(t: Taller) {
  const c = t.cantera, x = 6.55, w = 5.6, z = 0.35 - w / 2, H = 12.6, K = '#b18c7b', M = '#c4a190'
  c.caja(w, w, -3, 7.7, x, z, '#cbb1a6').caja(w - 0.4, w - 0.4, 7.7, H, x, z, '#d2bcb0').caja(w + 0.7, w + 0.7, 7.7, 8, x, z, MARCO).caja(w + 0.3, w + 0.3, 7.45, 7.7, x, z, SOMBRA)
  c.caja(w - 0.1, w - 0.1, 11.4, 11.6, x, z, MARCO).caja(w + 0.2, w + 0.2, H - 0.4, H - 0.15, x, z, MARCO).caja(w + 0.6, w + 0.6, H - 0.15, H + 0.12, x, z, MARCO)
  for (const g of [0, Math.PI / 2]) { const l = cara(c, x, z, g, w / 2, w); l.hueco(2.9, 3.7, 4.1, 5.2, 0.05, MADERA, Claro.ventana).bloque(2.75, 3.85, 5.2, 5.4, 0, 0.12, MARCO).hueco(2.9, 3.6, 9.4, 10.4, -0.15, MADERA, Claro.ventana).bloque(2.75, 3.75, 10.4, 10.6, -0.2, -0.06, MARCO) }
  // [ancho, base, alto del zócalo, arranque de la cornisa, cima]
  const cuerpos: [number, number, number, number, number][] = [[4.7, H + 0.1, 1.9, 6.4, 8.3], [3.7, H + 8.4, 0.8, 4.2, 5.4]]
  cuerpos.forEach(([w, y, zo, co, al], n) => {
    c.caja(w + 0.5, w + 0.5, y, y + 0.3, x, z, M).caja(w + 0.15, w + 0.15, y + 0.3, y + zo, x, z, K).caja(w + 0.6, w + 0.6, y + zo - 0.18, y + zo, x, z, M)
    const v = n ? 0.95 : 1.15, d = w * 0.21, hv = co - zo - 0.5
    for (let i = 0; i < 4; i++) {
      const l = cara(c, x, z, i * Math.PI / 2, w / 2, w), a = w / 2
      calado(l, a, y + zo, [[-a, 0], [a, 0], [a, co - zo], [-a, co - zo]], [[-d, v, 0.12, hv], [d, v, 0.12, hv]], 0.7, K)
      for (const e of [-d, d]) {
        arcoAbierto(l, a + e, y + zo + 0.12, v, hv, 0, M)
        balaustres(l, a + e - v / 2 - (n ? 0.2 : 0), a + e + v / 2 + (n ? 0.2 : 0), y + zo, 0.95, n ? 0.42 : 0.12, 4, M)
        if (!n) l.labra(Talla.concha, a + e - 0.55, a + e + 0.55, y + 0.45, y + zo - 0.3, 0.1, M).labra(Talla.friso, a + e - 0.8, a + e + 0.8, y + co + 0.6, y + co + 1.1, 0.12, M, 2)
      }
      if (n) l.bloque(0.1, w - 0.1, y + zo - 0.16, y + zo, 0, 0.6, M)
      for (const e of [-1, 0, 1]) {
        const q = e * (w / 2 - 0.22), [px, pz] = l.en(a + q, 0.2)
        fuste(c, px, pz, y + zo, y + co, n ? 0.17 : 0.2, M)
        l.bloque(a + q - 0.36, a + q + 0.36, y + 0.3, y + zo, 0, 0.42, M)
        // Entablamento quebrado que resalta en cada apoyo
        l.bloque(a + q - 0.42, a + q + 0.42, y + co, y + co + 0.45, 0, 0.5, M).bloque(a + q - 0.5, a + q + 0.5, y + co + 0.45, y + co + 0.65, 0, 0.68, M).bloque(a + q - 0.36, a + q + 0.36, y + co + 0.65, y + al - 0.45, 0, 0.42, K).bloque(a + q - 0.55, a + q + 0.55, y + al - 0.25, y + al, 0, 0.75, M)
      }
    }
    c.caja(w, w, y + co, y + al, x, z, K).caja(w + 0.8, w + 0.8, y + co + 0.45, y + co + 0.62, x, z, M).caja(w + 0.9, w + 0.9, y + al - 0.45, y + al - 0.25, x, z, M)
    for (const [e, g] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) perillon(c, x + e * (w / 2 + 0.05), z + g * (w / 2 + 0.05), y + al, n ? 1 : 1.2, M)
    campana(c, x + d, z + w / 2 - 1, y + zo + 1.2, n ? 0.8 : 1.1)
  })
  const y = H + 13.8, r = 1.45, L = r * 0.8284
  c.prisma(r * 1.2, 8, y, y + 0.35, x, z, M).prisma(0.4, 6, y, y + 3.6, x, z, K)
  for (let i = 0; i < 8; i++) {
    const l = cara(c, x, z, i * Math.PI / 4, r, L), q = (i + 0.5) * Math.PI / 4
    calado(l, L / 2, y + 0.35, [[-L / 2, 0], [L / 2, 0], [L / 2, 3.1], [-L / 2, 3.1]], [[0, 0.66, 0.3, 2.1]], 0.35, K)
    fuste(c, x + Math.sin(q) * 1.6, z + Math.cos(q) * 1.6, y + 0.35, y + 3.4, 0.11, M)
  }
  c.prisma(1.85, 8, y + 3.4, y + 3.65, x, z, M).prisma(1.65, 8, y + 3.65, y + 3.95, x, z, K).prisma(1.9, 8, y + 3.95, y + 4.15, x, z, M)
  media(c, x, z, y + 4.15, 1.6, 1.75, ['#c7ad9d'], { nu: 24, nv: 6 }); nervios(c, x, z, y + 4.15, 1.6, 1.75, '#b3937f', 0.1)
  perillon(c, x, z, y + 5.75, 0.7); cruz(c, x, z, y + 6.4, 1.6)
}
/** Al fondo de la plazoleta: anexo de un piso con su portón y casa de mampostería de dos. */
function casasPlazoleta(t: Taller) {
  const Y = -11.95, bajo: Punto[] = [[339.7, -484.1], [339.7, -479.5], [322.5, -479.45], [322.5, -491.1], [335.8, -491.1], [335.8, -484.1]], alto: Punto[] = [[322.5, -479.45], [309.1, -479.4], [309, -507], [320.7, -507], [320.8, -491.1], [322.5, -491.1]]
  cuerpo(t, bajo, { y0: Y, y1: Y + 4.6, color: MURO, clase: 'tosco', pretil: 0.5, techo: TECHO, corona: MARCO }); cuerpo(t, alto, { y0: Y, y1: Y + 8.6, color: MURO, clase: 'tosco', pretil: 0.7, techo: TECHO, corona: MARCO })
  const m = t.lienzo('cantera', [[339.7, -479.45], [309.1, -479.4]]), y = Y + 0.3, pie = t.suelo(329.3, -478.9) + 0.1
  ventanita(m, 2.4, y + 1.2, 0.6, 1.9); ventanita(m, 6.4, y + 1.8, 0.7, 0.6); m.vano(10.4, 1.1, pie, pie + 2.9, { marco: MARCO, puerta: true, ceja: 'recta' })
  // Portón de arco rebajado bajo un pretil que se levanta
  m.bloque(13.5, 16.7, y - 1, y + 3.5, 0, 0.14, SILLAR).bloque(13.9, 16.3, y - 1, y + 3, 0.14, 0.18, MADERA).labra(Talla.tablero, 13.9, 16.3, y, y + 3, 0.2, MADERA, 5, 4)
  m.pon(saca(new THREE.Shape().moveTo(-1.8, 0).quadraticCurveTo(-1.5, 0.75, -0.9, 0.7).quadraticCurveTo(0, 1.1, 0.9, 0.7).quadraticCurveTo(1.5, 0.75, 1.8, 0).closePath() as THREE.Shape, 0.4), SILLAR, 15.1, Y + 5.2, -0.3)
  m.bloque(17.3, m.largo, Y + 5, Y + 5.2, 0, 0.14, MARCO)
  for (const a of [21.4, 27]) { ventanita(m, a, Y + 5.5, 1.2, 2.1, { balcon: a < 22 }); ventanita(m, a, y + 1.2, 1, 1.3, { barrotes: true }) }
  for (const a of [4.4, 8.4, 12.2]) m.gargola(a, Y + 4.5)
  const o = t.lienzo('cantera', lados(alto).find(([p, q]) => p[0] < 309.5 && q[0] < 309.5)!)
  o.bloque(0, o.largo, Y + 5, Y + 5.2, 0, 0.14, MARCO); for (const a of [3.4, 8.6, 13.8, 19, 24.2]) { ventanita(o, a, Y + 5.7, 1.1, 1.9); ventanita(o, a, y + 1.2, 1.1, 1.8, { barrotes: true }) }
}
const REGISTRO: Punto[] = [[350.3, -484.3], [354.1, -484.3], [354.1, -494.6], [350.3, -494.6], [350.3, -498.4], [339.8, -498.4], [339.8, -494.6], [334, -494.6], [334, -506.8], [345.2, -506.8], [345.2, -516.3], [388.6, -516.2], [388.5, -460.8], [350.3, -460.9]]
/** Registro Civil: muro blanco con toda la trama en cantera. Siete ejes en cinco paños: 1, 2, puerta, 2, 1. */
function registro(t: Taller) {
  const Y = -11.35, H = Y + 12.6, E = Y + 6.5, GRIS = '#cdbfb4', BLANCO = '#efefec', hueco: Punto[] = [[362.2, -506.8], [378.9, -506.8], [379, -472.1], [362.2, -472]]
  const ls = lados(REGISTRO), i = ls.findIndex(([p, q]) => p[1] > -461 && q[1] > -461), par = ls[i]
  casco(t, REGISTRO, { y0: Y, y1: H - 0.4, color: BLANCO, techo: TECHO, pretil: 1.2 }, [hueco], [i])
  claustro(t, hueco, bajoClaustro(t, hueco), H - 0.5, E, [4, 8], 'arcos')
  const l = t.lienzo('cantera', par), m = t.lienzo('liso', par), L = l.largo
  m.bloque(0, L, Y - 3, H + 1.2, -0.5, 0, BLANCO)
  l.bloque(0, L, Y - 3, Y + 1.15, 0, 0.24, GRIS).bloque(0, L, Y + 3.9, Y + 4.1, 0, 0.1, GRIS).bloque(0, L, E - 0.3, E, 0, 0.28, GRIS).bloque(0, L, E - 0.75, E - 0.6, 0, 0.14, GRIS).bloque(0, L, H - 3.3, H - 3.15, 0, 0.1, GRIS)
  l.bloque(0, L, H - 1, H - 0.55, 0, 0.18, GRIS).moldura(-0.2, L + 0.2, H, 0.5, 0.7, 0, GRIS).bloque(0, L, H + 1.1, H + 1.3, -0.55, 0.08, GRIS)
  for (let a = 0.3; a < L; a += 0.6) l.bloque(a, a + 0.3, H - 0.62, H - 0.42, 0, 0.42, GRIS)
  const cortes = [0, 5.7, 14.9, 23.4, 32.6, L]
  for (const a of cortes) { const q = Math.min(L - 0.45, Math.max(0.45, a)); l.bloque(q - 0.42, q + 0.42, Y + 1.15, H - 1, 0, 0.2, GRIS).bloque(q - 0.55, q + 0.55, Y - 3, Y + 1.15, 0, 0.36, GRIS).bloque(q - 0.5, q + 0.5, H, H + 1.3, -0.4, 0.12, GRIS) }
  const eje = (a: number, solo: boolean, bajo = true) => {
    // Abajo, arco entre ménsulas; arriba, medio punto con cabeza en la clave o arco rebajado con cornisa
    if (bajo) arco(l, a, Y + 1.3, 1.35, 3.1, { ancho: 0.3, marco: GRIS, paso: false })
    if (bajo) for (const s of [-1, 1]) l.bloque(a + s * 0.95 - 0.2, a + s * 0.95 + 0.2, Y + 3.4, Y + 4.2, 0, 0.3, GRIS)
    arco(l, a, E + 0.1, 1.3, solo ? 3.5 : 3.1, { ancho: 0.3, marco: GRIS, paso: false })
    l.bloque(a - 0.04, a + 0.04, E + 0.1, E + 2.6, 0.04, 0.09, '#8a6a52').bloque(a - 0.62, a + 0.62, E + 2.35, E + 2.45, 0.04, 0.09, '#8a6a52')
    if (solo) l.labra(Talla.escudo, a - 0.35, a + 0.35, E + 3.3, E + 4.2, 0.36, GRIS).bloque(a - 0.35, a + 0.35, E + 3.3, E + 4.2, 0, 0.34, GRIS).balcon(a, 2, E + 0.05, 0.6)
    else l.moldura(a - 1.1, a + 1.1, E + 3.75, 0.28, 0.4, 0, GRIS)
  }
  for (const s of [-1, 1]) { eje(L / 2 + s * 16.3, true); for (const d of [7.2, 10.8]) eje(L / 2 + s * d, false); l.balcon(L / 2 + s * 9, 6.2, E + 0.05, 0.6) }
  const a = L / 2, f = H
  eje(a, true, false)
  l.bloque(a - 1.25, a + 1.25, Y, Y + 4.3, 0.3, 0.36, MADERA).labra(Talla.puerta, a - 1.25, a + 1.25, Y, Y + 4.3, 0.37, MADERA).bloque(a - 1.6, a + 1.6, Y + 4.3, Y + 4.75, 0, 0.42, GRIS)
  for (const s of [-1, 1]) l.bloque(a + s * 1.45 - 0.2, a + s * 1.45 + 0.2, Y, Y + 4.3, 0, 0.4, GRIS)
  l.pon(saca(new THREE.Shape().moveTo(-3.6, 0).lineTo(-3.6, 1.3).quadraticCurveTo(-2.3, 1.4, -2, 2.3).quadraticCurveTo(-1.7, 3.5, 0, 3.6).quadraticCurveTo(1.7, 3.5, 2, 2.3).quadraticCurveTo(2.3, 1.4, 3.6, 1.3).lineTo(3.6, 0).closePath() as THREE.Shape, 0.7), GRIS, a, f, -0.5)
  l.pon(new THREE.TorusGeometry(0.85, 0.16, 6, 22), GRIS, a, f + 2, 0.24).pon(new THREE.CircleGeometry(0.8, 20), BLANCO, a, f + 2, 0.24)
  for (const d of [-9.5, 9.5]) l.arbotante(a + d, Y + 4.3)
}

// ---------- La Merced ----------

/** Estípite exento: pedestal, pirámide invertida, cubo y capitel. */
function estipite(m: Modelo, x: number, z: number, y0: number, y1: number, w: number, color = MARCO) {
  const h = y1 - y0
  m.caja(w * 1.5, w * 1.5, y0, y0 + h * 0.24, x, z, color).caja(w * 1.7, w * 1.7, y0 + h * 0.24, y0 + h * 0.28, x, z, color)
  m.add(new THREE.CylinderGeometry(w * 0.8, w * 0.42, h * 0.36, 4), color, x, y0 + h * 0.46, z, Math.PI / 4).caja(w * 1.35, w * 1.35, y0 + h * 0.64, y0 + h * 0.67, x, z, color)
  m.caja(w, w, y0 + h * 0.67, y0 + h * 0.8, x, z, color).add(new THREE.CylinderGeometry(w * 0.72, w * 0.5, h * 0.12, 4), color, x, y0 + h * 0.86, z, Math.PI / 4).caja(w * 1.5, w * 1.5, y0 + h * 0.92, y1, x, z, color)
}
const MERCED: Punto[] = [[-522, 25.1], [-522.3, 5.4], [-481, 4.7], [-480.4, 39.4], [-514.8, 39.4], [-515, 25]]
function merced(t: Taller) {
  const Y = -2.3, AMARILLO = '#cabf8c', VERDE = '#8a9a68', TERRACOTA = '#ab7260'
  // El frente mira al oriente: +x es el norte, hacia Madero
  t.aparte(-485.8, 44.3, 90.9, t => {
    const c = t.cantera, k = t.tosco, H = 14
    k.caja(9.8, 35.6, -3, H, 0, -17.9, MURO); c.caja(9.1, 35, H, H + 0.06, 0, -17.9, '#a8968a')
    for (const s of [-1, 1]) c.caja(0.6, 35.8, H, H + 0.3, s * 4.75, -17.9, MARCO)
    // Fachada de sillar con sus tres tiempos: puerta, ventana de coro y nicho bajo cornisa levantada
    const l = t.lienzo('cantera', [[-4.9, 0], [4.9, 0]]), a = 4.5
    l.bloque(0, 9.8, -3, H - 1.2, -0.5, 0.15, SILLAR).bloque(0, 1.9, H - 1.2, H + 0.6, -0.5, 0.15, SILLAR).bloque(1.9, 9.8, H - 1.2, H + 0.3, -0.5, 0.15, SILLAR).bloque(-0.1, 9.8, 0, 0.9, 0.1, 0.3, SOMBRA)
    l.moldura(0, 2.2, H - 0.9, 0.3, 0.35, 0.15, MARCO)
    arco(l, a, 0, 2.4, 4.4, { f: 0.2, puerta: true, ancho: 0.35, vuelo: 0.15 })
    for (const s of [-1, 1]) {
      for (const d of [1.95, 2.85]) estipite(c, a - 4.9 + s * d, 0.85, 0, 5.1, 0.55)
      l.bloque(a + s * 2.4 - 1, a + s * 2.4 + 1, 5.1, 5.6, 0.1, 1.3, SILLAR).moldura(a + s * 2.4 - 1.15, a + s * 2.4 + 1.15, 6.05, 0.45, 1.65, 0.1, MARCO)
      estipite(c, a - 4.9 + s * 1.2, 0.45, 6.9, 10.4, 0.42); l.labra(Talla.hojas, a + s * 1.75 - 0.25, a + s * 1.75 + 0.25, 7.1, 10, 0.18, MARCO, 1, 4)
    }
    l.moldura(a - 1.5, a + 1.5, 6, 0.4, 0.9, 0.1, MARCO).bloque(a - 1.8, a + 1.8, 6.6, 6.9, 0.1, 0.75, MARCO).pon(new THREE.CylinderGeometry(0.5, 0.15, 0.6, 8), MARCO, a, 6.35, 0.5)
    l.hueco(a - 0.62, a + 0.62, 7.1, 9.7, 0.19, MADERA, Claro.ventana).bloque(a - 0.8, a + 0.8, 9.7, 9.95, 0.1, 0.3, MARCO); for (const d of [-0.3, 0, 0.3]) l.bloque(a + d - 0.02, a + d + 0.02, 7.1, 9.7, 0.22, 0.26, HIERRO)
    l.moldura(a - 1.75, a + 1.75, 10.85, 0.42, 0.95, 0.1, MARCO)
    l.nicho(a, 11.7, 0.85, 1.9, 6, 0.15, MARCO)
    for (const s of [-1, 1]) l.bloque(a + s * 0.8 - 0.15, a + s * 0.8 + 0.15, 11.6, 13.9, 0.15, 0.4, MARCO)
    l.pon(saca(new THREE.Shape().moveTo(-1.9, 0).absarc(0, 0, 1.9, Math.PI, 0, true).closePath() as THREE.Shape, 0.6), SILLAR, a, H - 0.3, -0.45)
    l.pon(saca(new THREE.Shape().absarc(0, 0, 2.05, 0, Math.PI, false).absarc(0, 0, 1.7, Math.PI, 0, true) as THREE.Shape, 1.1), MARCO, a, H - 0.3, -0.4).pon(new THREE.CircleGeometry(1.7, 20, 0, Math.PI), SILLAR, a, H - 0.3, 0.17)
    l.labra(Talla.hojas, a - 0.6, a + 0.6, H - 0.2, H + 1.1, 0.19, MARCO)
    for (const s of [-1, 1]) l.moldura(a + s * 2.55 - 0.55, a + s * 2.55 + 0.55, H - 0.1, 0.35, 0.7, 0.1, MARCO)
    perillon(c, -0.4, -0.1, H + 1.7, 1.3); perillon(c, -4.4, -0.2, H + 0.6, 1.3)
    torreMerced(t)
    // Costado a Madero: estribos, gárgolas, dos ventanas y portada lateral
    const m = t.lienzo('cantera', [[4.92, 6.7], [4.92, 35.6]])
    m.bloque(0, 28.9, 0, 0.8, 0, 0.12, SOMBRA)
    for (const b of [2, 9.4]) ventanita(m, b, 9.3, 1.35, 2, { barrotes: true })
    for (const b of [0.6, 14.8, 27.6]) { k.caja(1.7, 1.3, -3, b < 1 ? 7.6 : 9.8, 5.7, -6.7 - b, MURO); c.add(new THREE.BoxGeometry(2, 0.2, 1.5).rotateZ(-0.5), MARCO, 5.7, b < 1 ? 7.9 : 10.1, -6.7 - b) }
    for (const b of [5.6, 12.4, 18, 24]) m.gargola(b, 12.6)
    const e = 10.2
    arco(m, e, 0, 2.1, 3.9, { f: 0.1, puerta: true, ancho: 0.3, vuelo: 0.2 }); m.bloque(e - 1.8, e + 1.8, 0, 4.3, 0, 0.1, SILLAR)
    for (const s of [-1, 1]) { m.bloque(e + s * 1.65 - 0.28, e + s * 1.65 + 0.28, 0, 4.3, 0.1, 0.36, MARCO).labra(Talla.estrias, e + s * 1.65 - 0.24, e + s * 1.65 + 0.24, 0.5, 3.9, 0.37, MARCO, 0.5).pon(new THREE.BoxGeometry(2.1, 0.26, 0.6).rotateZ(-s * 0.5), MARCO, e + s * 1.35, 5.55, 0.25); obelisco(c, 5.2, -6.7 - e - s * 1.75, 5.6, 1.5) }
    m.bloque(e - 2, e + 2, 4.3, 4.75, 0, 0.35, SILLAR).moldura(e - 2.4, e + 2.4, 5.1, 0.36, 0.6, 0, MARCO).pon(saca(new THREE.Shape(v2([[-2.2, 0], [2.2, 0], [0, 1.2]])), 0.25), SILLAR, e, 5.1, 0)
    m.labra(Talla.escudo, e - 0.55, e + 0.55, 5.3, 6.6, 0.4, MARCO).bloque(e - 0.55, e + 0.55, 5.3, 6.6, 0, 0.38, MARCO); obelisco(c, 5.15, -6.7 - e, 6.6, 1.6)
    for (const s of [-1, 1]) m.arbotante(e + s * 3, 4)
    // Cúpula de azulejo en zigzag con buhardas de roleos
    const z = -26.4, R = 4.5
    tambor(c, 0, z, R, H, H + 1.5, '#e3d9cd', () => {})
    media(t.liso, 0, z, H + 1.7, R + 0.25, 3.9, [AMARILLO, VERDE], { nu: 64, nv: 14, ochavo: 0.8, tinta: (i, j) => (j + (i % 4 < 2 ? i % 4 : 4 - i % 4)) % 3 ? 0 : 1, fin: 0.94 })
    nervios(t.liso, 0, z, H + 1.7, R + 0.28, 3.9, TERRACOTA, 0.13)
    for (let i = 0; i < 8; i++) {
      const g = i * Math.PI / 4, q = g + Math.PI / 8, b = cara(c, 0, z, g, R + 0.12, 3)
      t.liso.caja(1.9, 1.6, H + 0.9, H + 2.5, Math.sin(g) * (R - 0.7), z + Math.cos(g) * (R - 0.7), '#e3d9cd', g)
      arco(b, 1.5, H + 0.75, 1.2, 1.75, { ancho: 0.24, vuelo: 0.2 })
      const s = new THREE.Shape().moveTo(-1.35, 0).quadraticCurveTo(-1.3, 0.5, -0.8, 0.45).quadraticCurveTo(-0.65, 1.1, 0, 1.2).quadraticCurveTo(0.65, 1.1, 0.8, 0.45).quadraticCurveTo(1.3, 0.5, 1.35, 0).closePath() as THREE.Shape
      b.pon(saca(s, 0.4), MARCO, 1.5, H + 2.45, -0.2); perillon(c, Math.sin(g) * R, z + Math.cos(g) * R, H + 3.6, 0.9)
      c.caja(0.7, 0.7, H, H + 2.2, Math.sin(q) * (R + 0.45), z + Math.cos(q) * (R + 0.45), TERRACOTA, q); perillon(c, Math.sin(q) * (R + 0.45), z + Math.cos(q) * (R + 0.45), H + 2.2, 1)
    }
    linterna(c, 0, z, H + 5.5, { r: 0.95, alto: 1.5, color: '#cf9f86', cupula: AMARILLO, cruz: 1.7 })
  }, Y)
  // Convento: cuerpo sobrio alrededor de un patio
  const P: Punto[] = [[-513, 20.5], [-496, 20.2], [-495.7, 34], [-512.8, 34.3]], T = Y + 9.6
  casco(t, MERCED, { y0: Y - 1, y1: T, color: MURO, clase: 'tosco', pretil: 0.7, techo: '#a8968a', corona: MARCO }, [P])
  claustro(t, P, bajoClaustro(t, P), T - 0.1, bajoClaustro(t, P) + 5, [5, 4], 'ventanas')
  const l = t.lienzo('cantera', lados(MERCED).find(([p, q]) => p[0] > -482 && q[0] > -482)!)
  // Seis ejes desiguales, contados del sur en el alzado medido; la puerta cae en el cuarto
  l.bloque(0, l.largo, Y + 4.75, Y + 4.95, 0, 0.12, MARCO).bloque(11, 12.7, Y - 1, T + 0.7, 0, 0.1, MURO)
  ;[3.2, 8.8, 15, 20.2, 24.8, 29.2].forEach((a, i) => {
    for (const y of i === 3 ? [Y + 5.2] : [Y + 0.2, Y + 5.2]) { ventanita(l, a, y, 1.3, 3); reja(l, a - 0.65, a + 0.65, y, y + 0.95, 0.12, 0.16) }
  })
  l.bloque(19.4, 21, Y - 1, Y + 3.4, 0, 0.05, MADERA).labra(Talla.puerta, 19.4, 21, Y, Y + 3.4, 0.07, MADERA).bloque(19.05, 21.35, Y + 3.4, Y + 3.8, 0, 0.2, MARCO).moldura(18.9, 21.5, Y + 4.1, 0.25, 0.35, 0, MARCO)
  for (const a of [19.2, 21.2]) l.bloque(a - 0.2, a + 0.2, Y - 1, Y + 3.4, 0, 0.18, MARCO)
  l.hueco(33, 34.5, Y, Y + 3.2, 0.05, MADERA, Claro.puerta)
  for (const a of [6, 17.6, 27, 32]) l.gargola(a, T - 0.1)
  // Atrio angosto, cerrado con reja entre pilares claros de obelisco y bola
  firme(t, [[-521, 49.2], [-481.4, 49], [-481.4, 57.4], [-521, 57.8]], '#c3aea0'); firme(t, [[-486, 39.4], [-480.9, 39.4], [-481.4, 49.2], [-486, 49.2]], '#c3aea0')
  const cerca = (p: Punto, q: Punto, n: number, desde = 1) => {
    const l = t.lienzo('cantera', [p, q]), w = l.largo / n
    for (let i = 0; i <= n; i++) {
      const [x, z] = l.en(i * w, 0), y = t.suelo(x, -z)
      if (i >= desde) t.cantera.caja(0.8, 0.8, y - 2, y + 2.7, x, z, '#e3d3c5', l.giro).caja(1.05, 1.05, y + 2.7, y + 2.95, x, z, '#e3d3c5', l.giro).caja(0.95, 0.95, y - 2, y + 0.6, x, z, '#e3d3c5', l.giro)
      if (i >= desde) obelisco(t.cantera, x, z, y + 2.95, 1.2, '#e3d3c5', l.giro)
      if (i < n) { const s = t.suelo(...[l.en((i + 0.5) * w, 0)].map(v => [v[0], -v[1]] as Punto)[0]); l.bloque(i * w + 0.4, (i + 1) * w - 0.4, s - 2, s + 0.45, -0.2, 0.2, SILLAR); reja(l, i * w + 0.45, (i + 1) * w - 0.45, s + 0.45, s + 2.6, 0, 0.27) }
    }
  }
  cerca([-480.8, 39.6], [-481.1, 53.8], 3, 0); cerca([-481.1, 53.8], [-485, 57.6], 1); cerca([-485, 57.6], [-521.5, 58], 8)
}
/** Torre única al norte de la fachada: cubo en dos tramos y dos campanarios de un arco por cara. */
function torreMerced(t: Taller) {
  // Medidas del alzado: cubo de 14.8 m, campanarios hasta 19.8 y 25.4, cruz a 30
  const c = t.cantera, x = 6.7, z = -1.7, w = 4.7
  t.tosco.caja(w, w, -3, 9.4, x, z, MURO); c.caja(w - 0.16, w - 0.16, 9.4, 14, x, z, SILLAR)
  c.caja(w + 0.45, w + 0.45, 9.25, 9.5, x, z, MARCO).caja(w + 0.5, w + 0.5, 13.95, 14.2, x, z, MARCO).caja(w + 0.2, w + 0.2, 13.75, 13.95, x, z, MARCO).caja(w - 0.35, w - 0.35, 14.2, 15, x, z, SILLAR)
  for (const g of [0, Math.PI / 2, -Math.PI / 2]) { const l = cara(c, x, z, g, w / 2, w); for (const y of [7.5, 11.2]) { const f = y > 9 ? -0.08 : 0; l.hueco(w / 2 - 0.27, w / 2 + 0.27, y, y + 0.6, f + 0.04, MADERA, Claro.ventana) } }
  arco(cara(c, x, z, 0, w / 2, w), w / 2, 2.5, 1.2, 1.8, { ancho: 0.28 })
  const cuerpos: [number, number, number, number, number][] = [[4.2, 15, 19.8, 1.35, 3.3], [3.7, 20.8, 25.4, 1.15, 2.8]]
  cuerpos.forEach(([w, y0, y1, v, h], n) => {
    c.caja(w + 0.5, w + 0.5, y0 - 0.2, y0, x, z, MARCO)
    for (let i = 0; i < 4; i++) {
      const l = cara(c, x, z, i * Math.PI / 2, w / 2, w), a = w / 2, al = y1 - y0 - 0.8
      calado(l, a, y0, [[-a, 0], [a, 0], [a, al], [-a, al]], [[0, v, 0.3, h]], 0.6, SILLAR); arcoAbierto(l, a, y0 + 0.3, v, h)
      for (const e of [-1, 1]) for (const d of [v / 2 + 0.36, w / 2 - 0.24]) l.bloque(a + e * d - 0.16, a + e * d + 0.16, y0, y1 - 0.8, 0, 0.15, MARCO).bloque(a + e * d - 0.21, a + e * d + 0.21, y1 - 1.05, y1 - 0.84, 0, 0.24, MARCO)
      reja(l, a - v / 2, a + v / 2, y0 + 0.3, y0 + 1.2, -0.1, 0.22)
    }
    campana(c, x, z + w / 2 - 0.9, y0 + 1.6, n ? 0.75 : 0.95); campana(c, x + w / 2 - 0.9, z, y0 + 1.6, n ? 0.75 : 0.95)
    c.caja(w, w, y1 - 0.8, y1 - 0.28, x, z, SILLAR).caja(w + 0.75, w + 0.75, y1 - 0.28, y1, x, z, MARCO).caja(w + 0.4, w + 0.4, y1 - 0.46, y1 - 0.28, x, z, MARCO)
    if (!n) c.caja(w - 0.4, w - 0.4, y1, 20.6, x, z, SILLAR)
    for (const [e, g] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) perillon(c, x + e * (w / 2 + 0.03), z + g * (w / 2 + 0.03), y1, n ? 1.2 : 0.85, MARCO)
  })
  c.prisma(1.75, 8, 25.4, 25.75, x, z, MARCO); media(c, x, z, 25.75, 1.6, 1.3, ['#c4a592'], { nu: 24, nv: 6, ochavo: 0.8 }); nervios(c, x, z, 25.75, 1.62, 1.3, MARCO, 0.08)
  linterna(c, x, z, 27, { r: 0.5, alto: 1.1, cupula: '#c4a592', cruz: 1.3 })
}

// ---------- Cristo Rey ----------

function cristoRey(t: Taller) {
  const Y = -8.95, PALIDA = '#e8dfd9', K = '#cfb29f', M = '#e2cdbd', TERRA = '#b0604a'
  t.aparte(-475.4, -238, 271.9, t => {
    const c = t.cantera, k = t.tosco, l = t.lienzo('cantera', [[-13.9, 0], [13.9, 0]]), O = 13.9
    // Cuerpo: naves laterales y una central más alta que desde la calle no asoma
    k.caja(24.6, 32, -3, 13, 0, -17, PALIDA).caja(24, 31.4, 13, 13.06, 0, -17, '#b8afa4').caja(25, 32.4, 12.6, 12.8, 0, -17, M)
    k.caja(13, 18, 13, 16.6, 0, -23.6, PALIDA)
    t.liso.add(saca(new THREE.Shape().moveTo(-6.8, 0).absellipse(0, 0, 6.8, 1.9, Math.PI, 0, true, 0).closePath() as THREE.Shape, 18.4, 14), '#b8afa4', 0, 16.6, -32.8)
    for (const s of [-1, 1]) for (const z of [-11.5, -17, -22.5, -28]) {
      const a = cara(c, 0, z, s * Math.PI / 2, 6.5, 3), b = cara(c, 0, z, s * Math.PI / 2, 12.3, 3)
      if (z < -15) ventanita(a, 1.5, 13.9, 1.3, 1.8); arco(b, 1.5, 6.2, 1.5, 3.4, { ancho: 0.3, marco: M }); c.caja(0.9, 1, -3, 12, s * 12.7, z - 2.75, PALIDA)
    }
    // Torres truncas de mampostería, con tres ventanas chicas
    for (const s of [-1, 1]) {
      c.caja(4.7, 5.4, -3, 14.2, s * 11.55, -2.4, PALIDA); c.caja(5.1, 5.8, 14.2, 14.5, s * 11.55, -2.4, M).caja(4.9, 5.6, 13.75, 13.9, s * 11.55, -2.4, M).caja(4.2, 4.9, 14.5, 14.56, s * 11.55, -2.4, '#b8afa4')
      for (const y of [2.9, 6.9, 10.9]) l.hueco(O + s * 11.6 - 0.3, O + s * 11.6 + 0.3, y, y + 0.9, 0.34, MADERA, Claro.ventana).bloque(O + s * 11.6 - 0.42, O + s * 11.6 + 0.42, y + 0.9, y + 1.08, 0.3, 0.4, M)
      // Contrafuertes altos con remate
      c.caja(1.65, 3, -3, 14.4, s * 5.25, -0.2, PALIDA); c.caja(2.1, 3.4, 14.4, 14.8, s * 5.25, -0.2, M).caja(1.85, 3.2, 14.1, 14.4, s * 5.25, -0.2, M).caja(1.1, 1.1, 14.8, 15.4, s * 5.25, 0.5, M); perillon(c, s * 5.25, 0.5, 15.3, 1.9, M)
      // Franjas rojas a los lados de cada portada
      for (const d of [4.35, 6.2, 9.1]) t.lienzo('liso', [[-13.9, 0], [13.9, 0]]).bloque(O + s * d - 0.2, O + s * d + 0.2, -3, d < 5 ? 13.5 : 13, -0.4, 0.04, TERRA)
      lateral(c, l, O + s * 7.65, K, M)
    }
    // El arranque de la torre sur quedó más alto
    c.caja(1.1, 3.4, 14.5, 15.7, 9.9, -2.4, PALIDA)
    // Portada central: tres cuerpos y remate
    const w = 4.15, cuerpos: [number, number][] = [[0, 6.6], [6.6, 13.3]]
    l.bloque(O - w, O + w, -3, 13.3, -0.6, 0.25, K)
    for (const [y0, y1] of cuerpos) {
      for (const d of [-3.8, -1.95, 1.95, 3.8]) l.bloque(O + d - 0.27, O + d + 0.27, y0 + 1.2, y1 - 0.9, 0.25, 0.46, M).bloque(O + d - 0.36, O + d + 0.36, y0, y0 + 1.2, 0.25, 0.58, M).bloque(O + d - 0.36, O + d + 0.36, y1 - 1.15, y1 - 0.9, 0.25, 0.58, M)
      l.bloque(O - w, O + w, y1 - 0.9, y1 - 0.4, 0.2, 0.42, M).moldura(O - w - 0.2, O + w + 0.2, y1, 0.42, 0.75, 0.2, M)
      for (const s of [-1, 1]) {
        const a = O + s * 2.88, y = y0 ? 9 : 1.6
        arco(l, a, y, 0.95, y0 ? 2.3 : 2.7, { f: 0.25, color: SOMBRA, ancho: 0.16, vuelo: 0.12, marco: M }); l.pon(venera(0.46), M, a, y + (y0 ? 1.82 : 2.22), 0.32).moldura(a - 0.7, a + 0.7, y, 0.25, 0.4, 0.25, M).labra(Talla.escudo, a - 0.55, a + 0.55, y0 ? 7.8 : 4.75, y0 ? 8.6 : 5.6, 0.28, M)
      }
    }
    arco(l, O, 0, 3, 4.7, { f: 0.27, paso: true, ancho: 0.4, vuelo: 0.2, marco: M }); for (let i = 1; i < 9; i++) l.bloque(O - 1.5 + i / 3 - 0.02, O - 1.5 + i / 3 + 0.02, 0, 3.6, 0.32, 0.36, HIERRO)
    l.bloque(O - 1.5, O + 1.5, 3.2, 3.28, 0.32, 0.38, HIERRO).labra(Talla.friso, O - 1.6, O + 1.6, 5.75, 6.15, 0.43, M, 4)
    l.bloque(O - w, O + w, 6.6, 8.3, 0.2, 0.3, K).bloque(O - w, O + w, 8.2, 8.35, 0.2, 0.42, M); ventanita(l, O, 8.8, 1.35, 2.6, { f: 0.27, barrotes: true })
    // Tercer cuerpo: el vano central deja ver el cielo
    const h = 4.9, s = new THREE.Shape(v2([[-3.85, 0], [3.85, 0], [3.85, h], [-3.85, h]]))
    s.holes.push(new THREE.Path(v2([[-0.6, 1.5], [0.6, 1.5], [0.6, 3.5], [-0.6, 3.5]])))
    l.pon(saca(s, 0.9), K, O, 13.3, -0.65).bloque(O - 0.85, O - 0.6, 14.65, 17, 0.2, 0.36, M).bloque(O + 0.6, O + 0.85, 14.65, 17, 0.2, 0.36, M).bloque(O - 0.85, O + 0.85, 16.8, 17.05, 0.2, 0.38, M).bloque(O - 0.95, O + 0.95, 14.6, 14.8, 0.2, 0.42, M)
    for (const d of [-3.5, -1.7, 1.7, 3.5]) l.bloque(O + d - 0.22, O + d + 0.22, 14.3, 17.3, 0.25, 0.42, M).bloque(O + d - 0.3, O + d + 0.3, 13.3, 14.3, 0.25, 0.52, M)
    for (const d of [-2.6, 2.6]) { arco(l, O + d, 14.6, 0.8, 1.8, { f: 0.25, color: SOMBRA, ancho: 0.13, vuelo: 0.1, marco: M }); l.pon(venera(0.39), M, O + d, 16, 0.31) }
    c.caja(8.3, 1.7, 17.75, 18.2, 0, 0.1, M).caja(8, 1.3, 17.5, 17.75, 0, 0.1, M)
    // Remate curvo con óculo radiante y corona
    const r = new THREE.Shape().moveTo(-3.6, 0).lineTo(3.6, 0).lineTo(3.5, 0.35).quadraticCurveTo(2.15, 0.7, 2, 3.2).lineTo(-2, 3.2).quadraticCurveTo(-2.15, 0.7, -3.5, 0.35).closePath() as THREE.Shape
    r.holes.push(new THREE.Path().absarc(0, 1.75, 0.55, 0, Math.PI * 2, true) as THREE.Path)
    l.pon(saca(r, 0.8, 12), K, O, 18.2, -0.5).pon(new THREE.TorusGeometry(0.65, 0.1, 5, 20), M, O, 19.95, 0.32)
    for (let i = 0; i < 16; i++) { const q = i / 16 * Math.PI * 2, u = i % 2 ? 1.15 : 1.3; l.pon(new THREE.BoxGeometry(u - 0.8, 0.09, 0.08).rotateZ(q), M, O + Math.cos(q) * (u + 0.8) / 2, 19.95 + Math.sin(q) * (u + 0.8) / 2, 0.34) }
    c.caja(4.5, 1.4, 21.4, 21.75, 0, 0, M)
    l.pon(saca(new THREE.Shape().absellipse(0, 0, 1.15, 1.25, 0, Math.PI, false, 0) as THREE.Shape, 0.7), K, O, 21.75, -0.4).labra(Talla.concha, O - 0.7, O + 0.7, 21.8, 22.8, 0.32, M)
    for (const e of [-1, 1]) { perillon(c, e * 3.55, 0.1, 18.2, 1.6, M); perillon(c, e * 1.85, 0, 21.75, 1, M) }
    c.add(new THREE.SphereGeometry(0.28, 8, 6), M, 0, 23.15, -0.05)
    // Atrio alto: muro de contención rojo con tres ventanitas, barandal y escalera al sur
    c.caja(27.8, 2.8, -4, 0, 0, 1.7, '#c3aea0').caja(23.3, 2.9, -4, 0, -2.25, 4.55, '#c3aea0')
    const R = '#a83c32', F = 6.02, m = t.liso, p = new Lienzo(m, [-13.9, -F], [13.9, -F], 0), q = t.lienzo('cantera', [[-13.9, -F], [13.9, -F]]), X = 23.3, n = 14, h1 = 3.7 / n
    p.bloque(0, X, -4, -0.16, 0, 0.12, R); m.caja(0.12, 5.7, -4, -0.16, -13.96, 3.2, R)
    p.pon(saca(new THREE.Shape(v2([[0, 0], [3.7, -2.8], [3.7, -4], [0, -4]])), 0.12), R, X, -0.16, 0)
    q.bloque(-0.12, X, -0.16, 0.02, -0.3, 0.2, M); c.caja(0.4, 5.6, -0.16, 0.02, -13.9, 3.1, M)
    for (const a of [10, 15.7, 21.8]) q.bloque(a - 0.5, a + 0.5, -1.45, -0.45, 0.12, 0.2, M).hueco(a - 0.25, a + 0.25, -1.2, -0.7, 0.23, MADERA, Claro.ventana)
    for (let i = 0; i < n; i++) c.caja(h1, 2.85, -4, -0.2 * (i + 1), 9.4 + (i + 0.5) * h1, 4.55, i % 2 ? '#c8ad9b' : SILLAR)
    reja(q, 0, X, 0.02, 1.05, 0, 0.24); reja(cara(c, -13.9, 3.2, -Math.PI / 2, 0, 5.6), 0, 5.6, 0.02, 1.05, 0, 0.24); reja(q, X, 27.8, 0.02, 1.05, -2.95, 0.24)
    // Barandal que baja con la escalera
    q.pon(new THREE.BoxGeometry(4.65, 0.06, 0.06).rotateZ(-0.6483), HIERRO, X + 1.85, -0.35, 0)
    for (let i = 0; i <= n; i++) q.bloque(X + i * h1 - 0.02, X + i * h1 + 0.02, -0.2 * i - 0.2, -0.2 * i + 1.04, -0.02, 0.02, HIERRO)
  }, Y)
  t.aparte(-475.4, -238, 271.9, anexo, -10.55)
  firme(t, [[-481.9, -251.8], [-475.2, -252], [-474.2, -213.4], [-480.6, -221]], '#c3aea0')
}
/** Portadas laterales de Cristo Rey: puerta, ventana, relieve y remate con frontoncito. */
function lateral(c: Modelo, l: Lienzo, a: number, K: string, M: string) {
  const w = 1.35
  l.bloque(a - w, a + w, -3, 13, -0.6, 0.15, K)
  for (const [y0, y1] of [[0, 4.5], [4.5, 9.5], [9.5, 13.2]]) {
    for (const s of [-1, 1]) l.bloque(a + s * 1.15 - 0.18, a + s * 1.15 + 0.18, y0 + (y0 ? 0.9 : 0), y1 - 0.5, 0.15, 0.32, M).bloque(a + s * 1.15 - 0.25, a + s * 1.15 + 0.25, y1 - 0.75, y1 - 0.5, 0.15, 0.42, M)
    l.bloque(a - w, a + w, y1 - 0.5, y1 - 0.3, 0.1, 0.3, M).moldura(a - w - 0.12, a + w + 0.12, y1, 0.3, 0.55, 0.1, M)
    if (y0) l.bloque(a - w, a + w, y0 + 0.75, y0 + 0.9, 0.1, 0.28, M)
  }
  arco(l, a, 0, 1.7, 3.3, { f: 0.17, paso: true, ancho: 0.22, vuelo: 0.14, marco: M }); ventanita(l, a, 6.2, 0.95, 1.8, { f: 0.16, barrotes: true })
  l.labra(Talla.cristo, a - 0.42, a + 0.42, 10.7, 12.3, 0.2, M).bloque(a - 0.6, a - 0.42, 10.55, 12.45, 0.15, 0.3, M).bloque(a + 0.42, a + 0.6, 10.55, 12.45, 0.15, 0.3, M).bloque(a - 0.6, a + 0.6, 12.3, 12.48, 0.15, 0.32, M).bloque(a - 0.6, a + 0.6, 10.5, 10.68, 0.15, 0.32, M)
  l.pon(saca(new THREE.Shape(v2([[-0.95, 0], [0.95, 0], [0.7, 0.55], [0.3, 0.95], [-0.3, 0.95], [-0.7, 0.55]])), 0.5), K, a, 13.2, -0.35)
  const [x, z] = l.en(a, -0.05); perillon(c, x, z, 14.1, 0.9, M)
  for (const s of [-1, 1]) { const [x, z] = l.en(a + s * 1.2, 0); perillon(c, x, z, 13.2, 1, M) }
}
/** Anexo color salmón al norte, con la portada de 1763 de la capilla demolida. */
function anexo(t: Taller) {
  const c = t.cantera, SALMON = '#cd9780', H = 8.4
  t.liso.caja(9.2, 11, -3, H, -18.5, -6.2, SALMON); c.caja(9.5, 11.3, H, H + 0.25, -18.5, -6.2, SOMBRA).caja(8.6, 10.4, H + 0.25, H + 0.3, -18.5, -6.2, TECHO)
  const l = t.lienzo('cantera', [[-23.1, 0.68], [-13.9, 0.68]]), a = 5
  arco(l, a, 0, 2.6, 4.5, { color: '#8c7a58', ancho: 0.42, vuelo: 0.22 })
  for (let i = 1; i < 10; i++) l.bloque(a - 1.3 + i * 0.26 - 0.02, a - 1.3 + i * 0.26 + 0.02, 0, 4.1, 0.1, 0.14, HIERRO)
  for (const y of [1.4, 2.9]) l.bloque(a - 1.3, a + 1.3, y, y + 0.06, 0.1, 0.15, HIERRO)
  for (const s of [-1, 1]) {
    l.bloque(a + s * 2.05 - 0.33, a + s * 2.05 + 0.33, 0, 5, 0, 0.3, MARCO).labra(Talla.tablero, a + s * 2.05 - 0.26, a + s * 2.05 + 0.26, 0.7, 2.9, 0.31, MARCO).labra(Talla.tablero, a + s * 2.05 - 0.26, a + s * 2.05 + 0.26, 3.3, 4.7, 0.31, MARCO).bloque(a + s * 2.05 - 0.42, a + s * 2.05 + 0.42, 2.95, 3.2, 0, 0.42, MARCO)
    l.santo(1, s > 0 ? 'fraile' : 'libro', MARCO, a + s * 2.05, 5.85, 0.3)
  }
  l.bloque(a - 2.4, a + 2.4, 5, 5.4, 0, 0.3, SILLAR).moldura(a - 2.75, a + 2.75, 5.85, 0.45, 0.6, 0, MARCO)
  // Ventana mixtilínea dentro de su marco cuadrado
  l.bloque(a - 1.05, a + 1.05, 6, 8, 0, 0.12, MARCO)
  l.pon(vano(new THREE.ShapeGeometry(new THREE.Shape(v2([[-0.45, 0], [0.45, 0], [0.45, 0.2], [0.65, 0.2], [0.65, 0.95], [0.45, 1.1], [0.3, 1.35], [-0.3, 1.35], [-0.45, 1.1], [-0.65, 0.95], [-0.65, 0.2], [-0.45, 0.2]]))), Claro.vitral, 1.3, 1.35), MADERA, a, 6.25, 0.15)
}

export const OBRAS: Obra[] = [
  { id: 'templo-carmen', centro: [62, 388], haz: carmen },
  { id: 'capilla-carmen', centro: [67, 371], haz: capilla },
  { id: 'casa-cultura', centro: [72, 434], haz: cultura },
  { id: 'templo-cruz', centro: [297, 38], haz: cruzMadero },
  { id: 'capuchinas', centro: [356, -482], haz: capuchinas },
  { id: 'registro-civil', centro: [369, -489], haz: registro },
  { id: 'plazoleta-capuchinas', centro: [322, -490], haz: casasPlazoleta },
  { id: 'templo-merced', centro: [-500, 38], haz: merced },
  { id: 'cristo-rey', centro: [-462, -238], haz: cristoRey },
]
