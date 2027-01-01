import * as THREE from 'three'
import { Uso } from '../cristal'
import { farola, HIERRO } from '../modelo'
import { lados, type Lienzo, type Punto } from '../palacios'
import { labrada, Talla } from '../talla'
import { Claro } from '../vanos'
import { tapia, zocalo, type Clase, type Obra, type Taller } from './taller'

/** Frentes de la Plaza de Armas: Virrey de Mendoza, Portal Matamoros, Hotel Alameda, Portal Hidalgo y Portal Galeana. Casa por casa, según fotos. */
type Lado = [Punto, Punto]
const VERDE = '#2f6a54', VINO = '#83404c', BOTELLA = '#1e423d', CAL = '#eee7d8', ROJO = '#a5756a', BLANCA = '#d3cfc6', GRIS = '#aaa49b'
const V2 = THREE.Vector2
const mapa = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }

type Arcos = { n: number; imposta: number; muro: string; piedra: string; /** radio de la columna */ col?: number; /** medio ancho del pilar cuadrado, si no hay columna */ pilar?: number; /** alto entre medio ancho del arco: 1 es medio punto */ plano?: number; grueso?: number; basa?: number }
/** Arcos entre a0 y a1 sobre columnas toscanas o pilares, con arquivolta doble. */
function arqueria(c: Lienzo, a0: number, a1: number, y0: number, y1: number, o: Arcos) {
  const w = (a1 - a0) / o.n, e = o.col ?? 0.34, r = w / 2 - (o.pilar ?? e * 0.85), ry = r * (o.plano ?? 1), g = o.grueso ?? 0.65, h = o.imposta - y0, s = new THREE.Shape()
  s.moveTo(0, h)
  mapa(o.n, i => { s.lineTo((i + 0.5) * w - r, h); s.absellipse((i + 0.5) * w, h, r, ry, Math.PI, 0, true, 0) })
  s.lineTo(a1 - a0, h).lineTo(a1 - a0, y1 - y0).lineTo(0, y1 - y0).closePath()
  c.pon(new THREE.ExtrudeGeometry(s, { depth: g, bevelEnabled: false, curveSegments: 7 }), o.muro, a0, y0, -g)
  mapa(o.n, i => {
    for (const [d0, d1, f] of [[0, 0.17, 0.05], [0.17, 0.36, 0.11]]) {
      const aro = new THREE.Shape()
      aro.absellipse(0, 0, r + d1, ry + d1, 0, Math.PI, false, 0).absellipse(0, 0, r + d0, ry + d0, Math.PI, 0, true, 0)
      c.pon(new THREE.ExtrudeGeometry(aro, { depth: f, bevelEnabled: false, curveSegments: 7 }), o.piedra, a0 + (i + 0.5) * w, o.imposta, 0)
    }
  })
  for (let i = 0; i <= o.n; i++) {
    const a = a0 + i * w, f = -g / 2, m = o.imposta
    if (o.pilar) { c.bloque(a - o.pilar, a + o.pilar, y0 - 3, m, -g, 0, o.muro).bloque(a - o.pilar - 0.08, a + o.pilar + 0.08, m - 0.3, m, -g - 0.05, 0.1, o.piedra); continue }
    const b = o.basa ?? 0.55, cil = (ra: number, rb: number, p: number, q: number) => c.pon(new THREE.CylinderGeometry(ra, rb, q - p, 12, 1, true), o.piedra, a, (p + q) / 2, f)
    c.bloque(a - e * 1.3, a + e * 1.3, y0 - 2, y0 + b, f - e * 1.3, f + e * 1.3, o.piedra)
    cil(e, e * 1.25, y0 + b, y0 + b + 0.16); cil(e * 0.82, e, y0 + b + 0.16, m - 0.42); cil(e * 1.2, e * 0.86, m - 0.34, m - 0.18); cil(e * 0.98, e * 0.98, m - 0.42, m - 0.34)
    c.bloque(a - e * 1.32, a + e * 1.32, m - 0.18, m, Math.min(f - e * 1.32, -g - 0.02), Math.max(f + e * 1.32, 0.12), o.piedra)
  }
  return { w, r, ry }
}

/** Toldo de cúpula: media bóveda de lona con faldón, a la medida del arco. */
function domo(t: Taller, lado: Lado, a: number, y: number, r: number, ry: number, color: string, vuelo = 1, falda = 0.4, f = 0.08) {
  const l = t.lienzo('liso', lado), claro = '#' + new THREE.Color(color).multiplyScalar(1.12).getHexString()
  // Cada gajo alterna de tono para que se lean las costillas
  mapa(8, i => l.pon(new THREE.SphereGeometry(1, 1, 5, i * Math.PI / 8, Math.PI / 8, 0, Math.PI / 2).scale(r, ry, vuelo), i % 2 ? color : claro, a, y, f))
  l.pon(new THREE.CylinderGeometry(1, 1, falda, 12, 1, true, -Math.PI / 2, Math.PI).scale(r, 1, vuelo), color, a, y - falda / 2, f)
}
/** Toldo recto de lona sobre una ventana; `y` es su canto de arriba. */
function lona(t: Taller, lado: Lado, a: number, w: number, y: number, color: string, vuelo = 0.75, alto = 0.75) {
  const s = new THREE.Shape([[0, 0], [vuelo, 0], [vuelo, 0.24], [0, alto]].map(p => new V2(...p as [number, number])))
  t.lienzo('liso', lado).pon(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(-Math.PI / 2), color, a + w / 2, y - alto, 0.05)
}

/** Balcón de losa con barandal de celosía entre a0 y a1. */
function balcon(c: Lienzo, a0: number, a1: number, y: number, piedra: string, o: { vuelo?: number; mensulas?: boolean; flores?: boolean } = {}) {
  const v = o.vuelo ?? 0.7, h = 1, n = Math.max(2, Math.round((a1 - a0) / 0.54)), p = (a1 - a0) / n, b = 0.028
  c.bloque(a0 - 0.08, a1 + 0.08, y - 0.16, y, 0, v + 0.06, piedra).bloque(a0 + 0.05, a1 - 0.05, y - 0.32, y - 0.16, 0, v * 0.75, piedra)
  if (o.mensulas) { const k = Math.max(1, Math.round((a1 - a0) / 1.9)); for (let i = 0; i <= k; i++) { const a = a0 + 0.3 + (a1 - a0 - 0.6) * i / k; c.bloque(a - 0.16, a + 0.16, y - 0.75, y - 0.32, 0, v * 0.62, piedra) } }
  c.bloque(a0, a1, y + h - 0.06, y + h, v - 0.05, v + 0.01, HIERRO).bloque(a0, a1, y + 0.08, y + 0.12, v - 0.04, v, HIERRO)
  const largo = Math.hypot(p, h - 0.15), g = Math.atan2(p, h - 0.15)
  mapa(n, i => { for (const s of [-1, 1]) c.pon(new THREE.BoxGeometry(b, largo, b).rotateZ(s * g), HIERRO, a0 + (i + 0.5) * p, y + h / 2 + 0.02, v - 0.02) })
  for (const a of [a0, a1]) {
    c.bloque(a - 0.03, a + 0.03, y, y + h, v - 0.05, v + 0.01, HIERRO).bloque(a - 0.025, a + 0.025, y + h - 0.05, y + h, 0, v, HIERRO)
    for (const s of [-1, 1]) c.pon(new THREE.BoxGeometry(b, Math.hypot(v, h - 0.15), b).rotateX(s * Math.atan2(v, h - 0.15)), HIERRO, a, y + h / 2 + 0.02, v / 2)
  }
  // Las macetas cuelgan de un aro por dentro del barandal
  if (o.flores) for (let a = a0 + 0.6; a < a1; a += 2.1) c.pon(new THREE.TorusGeometry(0.16, 0.014, 4, 10).rotateX(Math.PI / 2), HIERRO, a, y + h - 0.03, v - 0.2).pon(new THREE.CylinderGeometry(0.16, 0.11, 0.26, 7), '#b5623c', a, y + h - 0.1, v - 0.2).pon(new THREE.IcosahedronGeometry(0.2, 0), '#5d7a3c', a, y + h + 0.17, v - 0.2)
}

type Remate = 'recta' | 'triangular' | 'curvo' | 'volutas' | 'barroco'
type Ventana = { piedra: string; jamba?: number; remate?: Remate; hoja?: string; /** altura entre el dintel y la cornisa del remate */ friso?: number; lona?: string }
/** Puerta-ventana de cantería: carpintería, jambas y remate. */
function ventana(t: Taller, lado: Lado, a: number, w: number, y0: number, y1: number, o: Ventana) {
  const c = t.lienzo('cantera', lado), j = o.jamba ?? 0.26, h = o.hoja ?? '#6b4632', p = o.piedra
  c.claro(Claro.ventana, a, y0, w, y1 - y0, 0.03, h)
  for (const s of [-1, 1]) c.bloque(a + s * (w + j) / 2 - j / 2, a + s * (w + j) / 2 + j / 2, y0, y1 + j, 0, 0.15, p)
  c.bloque(a - w / 2, a + w / 2, y1, y1 + j, 0, 0.15, p)
  const y = y1 + j + (o.friso ?? 0), e = w / 2 + j + 0.24
  if (o.friso) c.bloque(a - w / 2 - j, a + w / 2 + j, y1 + j, y, 0, 0.07, p)
  if (o.remate) c.moldura(a - e, a + e, y + 0.26, 0.26, 0.38, 0, p)
  const pon = (g: THREE.BufferGeometry, x = a, k = y + 0.26, f = 0) => c.pon(g, p, x, k, f)
  if (o.remate === 'triangular' || o.remate === 'curvo') {
    const forma = (x: number, q: number) => { const s = new THREE.Shape(); s.moveTo(-x, 0); if (o.remate === 'curvo') s.quadraticCurveTo(0, q * 2, x, 0); else s.lineTo(0, q).lineTo(x, 0); return s.closePath() }
    pon(new THREE.ExtrudeGeometry(forma(e, e * 0.5), { depth: 0.34, bevelEnabled: false, curveSegments: 8 }))
    c.pon(labrada(new THREE.ShapeGeometry(forma(e * 0.72, e * 0.32), 8), Talla.hojas, 0.7, 0.7), p, a, y + 0.32, 0.36)
  }
  if (o.remate === 'volutas') { c.labra(Talla.friso, a - e * 0.8, a + e * 0.8, y + 0.26, y + 0.56, 0.12, p, 3); pon(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10).rotateX(Math.PI / 2), a, y + 0.56, 0.12) }
  if (o.remate === 'barroco') {
    // Copete tallado con roleos, medallón y bolas, casi tan alto como media ventana
    const s = new THREE.Shape()
    s.moveTo(-e, 0).lineTo(-e, 0.35).quadraticCurveTo(-e * 1.05, 1, -e * 0.55, 1).quadraticCurveTo(-e * 0.5, 1.75, 0, 1.85).quadraticCurveTo(e * 0.5, 1.75, e * 0.55, 1).quadraticCurveTo(e * 1.05, 1, e, 0.35).lineTo(e, 0).closePath()
    pon(new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false, curveSegments: 4 }))
    c.labra(Talla.escudo, a - 0.5, a + 0.5, y + 0.4, y + 1.75, 0.31, p).labra(Talla.hojas, a - e * 0.98, a - 0.5, y + 0.34, y + 1.15, 0.31, p).labra(Talla.hojas, a + 0.5, a + e * 0.98, y + 0.34, y + 1.15, 0.31, p)
    for (const s of [-1, 0, 1]) pon(new THREE.SphereGeometry(0.19, 6, 3), a + s * e * 0.8, y + (s ? 1.3 : 2.2), 0.16)
  }
  if (o.lona) lona(t, lado, a, w + 0.12, y1 + 0.12, o.lona)
}

/** Balaustrada sobre la cornisa: pedestales, balaustres torneados y, si se pide, un jarrón en cada pedestal de `jarrones`. */
function balaustrada(c: Lienzo, a0: number, a1: number, y: number, pedestales: number[], piedra: string, o: { h?: number; jarrones?: number[]; f?: number } = {}) {
  const h = o.h ?? 1.05, f = o.f ?? -0.3, d = 0.17
  c.bloque(a0, a1, y, y + 0.2, f - d - 0.04, f + d + 0.04, piedra).bloque(a0, a1, y + h - 0.17, y + h, f - d - 0.06, f + d + 0.06, piedra)
  const cortes = [a0, ...pedestales, a1]
  for (let i = 1; i < cortes.length; i++) {
    const p = cortes[i - 1], q = cortes[i], n = Math.max(0, Math.round((q - p) / 0.46))
    for (let k = 1; k < n; k++) c.pon(new THREE.CylinderGeometry(0.07, 0.12, h - 0.37, 6, 1, true), piedra, p + (q - p) * k / n, y + 0.2 + (h - 0.37) / 2, f)
  }
  for (const a of pedestales) c.bloque(a - 0.32, a + 0.32, y, y + h + 0.06, f - d - 0.1, f + d + 0.1, piedra)
  for (const a of o.jarrones ?? []) jarron(c, a, y + h + 0.06, piedra, f)
}
function jarron(c: Lienzo, a: number, y: number, piedra: string, f = -0.3, k = 1) {
  c.bloque(a - 0.18 * k, a + 0.18 * k, y, y + 0.22 * k, f - 0.18 * k, f + 0.18 * k, piedra)
  c.pon(new THREE.CylinderGeometry(0.27 * k, 0.1 * k, 0.42 * k, 8), piedra, a, y + 0.43 * k, f).pon(new THREE.CylinderGeometry(0.1 * k, 0.24 * k, 0.24 * k, 8), piedra, a, y + 0.76 * k, f).pon(new THREE.SphereGeometry(0.17 * k, 7, 5), piedra, a, y + 1 * k, f)
}
const dentellones = (c: Lienzo, a0: number, a1: number, y: number, piedra: string, paso = 0.42) => { for (let a = a0 + paso / 2; a < a1; a += paso) c.bloque(a - 0.09, a + 0.09, y - 0.2, y, 0, 0.17, piedra) }
/** Pilastra estriada con capitel de hojas. */
function estriada(c: Lienzo, a: number, w: number, y0: number, y1: number, piedra: string) {
  c.bloque(a - w / 2 - 0.08, a + w / 2 + 0.08, y0, y0 + 0.85, 0, 0.26, piedra).bloque(a - w / 2, a + w / 2, y0 + 0.85, y1 - 0.7, 0, 0.17, piedra)
  c.labra(Talla.estrias, a - w / 2, a + w / 2, y0 + 0.95, y1 - 0.72, 0.18, piedra, 5, 1)
  c.bloque(a - w / 2 - 0.05, a + w / 2 + 0.05, y1 - 0.7, y1, 0, 0.24, piedra).labra(Talla.hojas, a - w / 2 - 0.04, a + w / 2 + 0.04, y1 - 0.68, y1 - 0.12, 0.25, piedra, 1, 1)
}

type Portal = { y0: number; y1: number; /** pilares de colindancia al empezar y al terminar */ p0: number; p1: number; d?: number; arcos: Arcos; toldo?: string; vuelo?: number; fondo?: string; vigas?: boolean; puertas?: 'tienda' | 'madera'; sillares?: boolean }
/** Portal de una casa: arcos entre dos pilares de colindancia, piso, techo de viguería y muro del fondo con sus puertas. */
function portal(t: Taller, lado: Lado, o: Portal) {
  const c = t.lienzo('cantera', lado), L = c.largo, d = o.d ?? 4.2, { y0, y1 } = o, k = o.arcos, g = k.grueso ?? 0.65
  const m = arqueria(c, o.p0, L - o.p1, y0, y1, k)
  for (const [a, b] of [[0, o.p0], [L - o.p1, L]]) if (b - a > 0.05) {
    c.bloque(a, b, y0 - 3, y1, -g, 0.06, k.muro).bloque(a, b, y0 - 3, y0 + 0.7, -g - 0.05, 0.12, k.piedra)
    if (o.sillares) for (let y = y0 + 0.7; y < y1 - 0.4; y += 0.52) c.bloque(a + 0.02, b - 0.02, y + 0.03, y + 0.5, 0.06, 0.13, k.piedra)
  }
  c.bloque(0, L, y0 - 2, y0 + 0.05, -d, 0.12, '#bfae9f')
  t.lienzo('liso', lado).bloque(0.05, L - 0.05, y0, y1, -d - 0.3, -d, o.fondo ?? CAL).bloque(0, L, y1 - 0.2, y1 - 0.02, -d, -g, o.vigas ? '#7a5b43' : '#d9cdbd')
  // En la colindancia el fondo cambia de pintura: la junta queda tras un machón
  for (const a of [0, L - 0.32]) c.bloque(a, a + 0.32, y0, y1 - 0.2, -d, -d + 0.12, k.piedra)
  if (o.vigas) for (let a = 0.4; a < L; a += 0.75) c.bloque(a - 0.09, a + 0.09, y1 - 0.42, y1 - 0.2, -d, -g, '#4c3527')
  mapa(k.n, i => {
    const a = o.p0 + (i + 0.5) * m.w
    if (o.puertas === 'tienda' && i % 3 !== 1) {
      c.claro(i % 2 ? Claro.local : Claro.aparador, a, y0 + 0.05, 2.2, 2.85, -d + 0.05)
      c.bloque(a - 1.25, a + 1.25, y0 + 2.9, y0 + 3.15, -d, -d + 0.14, k.piedra)
    } else c.claro(Claro.puerta, a, y0 + 0.05, 1.5, 2.75, -d + 0.05, '#7d5231').bloque(a - 1.02, a + 1.02, y0 + 2.8, y0 + 3.12, -d, -d + 0.12, k.piedra).bloque(a - 1.02, a - 0.75, y0, y0 + 2.8, -d, -d + 0.12, k.piedra).bloque(a + 0.75, a + 1.02, y0, y0 + 2.8, -d, -d + 0.12, k.piedra)
    if (o.vigas) c.pon(farola(new THREE.CylinderGeometry(0.17, 0.11, 0.42, 6)), '#f3dfb2', a, k.imposta + 0.2, -d / 2).bloque(a - 0.015, a + 0.015, k.imposta + 0.4, y1 - 0.2, -d / 2 - 0.015, -d / 2 + 0.015, HIERRO)
    if (o.toldo) domo(t, lado, a, k.imposta + 0.02, m.r - 0.02, m.ry - 0.04, o.toldo, o.vuelo ?? 1)
  })
  return { ...m, eje: (i: number) => o.p0 + (i + 0.5) * m.w, union: (i: number) => o.p0 + i * m.w }
}

type Casa = { y0: number; /** piso alto, donde acaba el portal */ y1: number; H: number; d?: number; muro?: string; clase?: Clase; techo?: string; pretil?: number; patios?: Punto[][]; /** lados que se arman aparte */ sin?: number[] }
/** Cuerpo de una casa con portal en el primer lado del contorno: colindancias, fondo, patios y azotea. Deja abierto el paso del corredor. */
function casa(t: Taller, contorno: Punto[], o: Casa) {
  const ls = lados(contorno), n = ls.length, k = o.clase ?? 'liso', d = o.d ?? 4.2, p = o.pretil ?? 0.5, K = o.muro ?? '#c3b1a0'
  ls.forEach((l, i) => {
    if (!i || o.sin?.includes(i)) return
    const m = t.lienzo(k, l), a = i === 1 ? d + 0.05 : 0, b = i === n - 1 ? m.largo - d - 0.05 : m.largo
    // El canto queda detrás del paño del frente, para que no parpadeen
    if (i === 1 || i === n - 1) m.bloque(i === 1 ? 0.08 : 0, m.largo - (i === 1 ? 0 : 0.08), o.y1, o.H + p, -0.4, 0, K).bloque(Math.max(a, i === 1 ? 0.08 : 0), Math.min(b, m.largo - (i === 1 ? 0 : 0.08)), o.y0 - 3, o.y1, -0.4, 0, K)
    else m.bloque(0, m.largo, o.y0 - 3, o.H + p, -0.4, 0, K)
  })
  for (const r of o.patios ?? []) tapia(t, 'liso', r, o.y0 - 1, o.H + p, CAL)
  for (const r of o.patios ?? []) for (const l of lados(r, true)) {
    const m = t.lienzo('liso', l), q = Math.max(1, Math.round(m.largo / 3.4))
    mapa(q, i => mapa(o.H > o.y1 + 3 ? 2 : 1, j => { const y = j ? o.y1 + 0.5 : o.y0 + 0.2; m.claro(Claro.puerta, (i + 0.5) * m.largo / q, y, 1.1, 2.4, 0.04, '#5b4334') }))
  }
  for (const r of o.patios ?? []) t.losa('cantera', r, o.y0 + 0.1, '#bfae9f')
  t.losa('liso', contorno, o.H, o.techo ?? ROJO, o.patios)
}
/** Trastos de azotea: cubo de escalera, tinaco y domo de luz. */
function trastos(t: Taller, x: number, n: number, y: number, color = '#d9d0c4', domo = [-4.2, 2]) {
  t.liso.caja(3.4, 2.8, y - 0.2, y + 2.4, x, -n, color).caja(3.7, 3.1, y + 2.4, y + 2.55, x, -n, GRIS)
  t.muro.prisma(0.62, 12, y, y + 1.4, x + 3.4, -n + 1.2, '#2b2b2b', 0.55)
  t.vidrio.caja(2.2, 3.4, y - 0.1, y + 0.7, x + domo[0], -n - domo[1], '#8fa3a8')
}
const nivel = (t: Taller, l: Lado) => Math.max(t.suelo(...l[0]), t.suelo(...l[1])) + 0.1
const muroAlto = (c: Lienzo, y0: number, y1: number, color: string, a0 = 0, a1 = c.largo) => c.bloque(a0, a1, y0, y1, -0.5, 0, color)

/** Frente de calle sin portal: sillares y filas de vanos iguales por piso. */
function costado(t: Taller, l: Lado, a0: number, a1: number, y0: number, y1: number, H: number, n: number, o: { muro: string; piedra: string; clase?: Clase; hoja?: string; balcones?: boolean; pretil?: number }) {
  const c = t.lienzo('cantera', l), w = (a1 - a0) / n
  t.lienzo(o.clase ?? 'cantera', l).bloque(a0, a1, y0 - 3, H, -0.5, 0, o.muro)
  zocalo(c, a0, a1, y0 - 3, y0 + 0.8, 0, 0.1, o.piedra, Array.from({ length: Math.ceil(n / 2) }, (_, i) => [a0 + (i * 2 + 0.5) * w, 1.35]))
  c.moldura(a0, a1, y1, 0.3, 0.2, 0, o.piedra).moldura(a0, a1, H, 0.5, 0.42, 0, o.piedra).bloque(a0, a1, H, H + (o.pretil ?? 0.8), -0.4, 0.02, o.piedra)
  mapa(n, i => {
    const a = a0 + (i + 0.5) * w
    if (i % 2) ventana(t, l, a, 1.15, y0 + 1.2, y0 + 3.2, { piedra: o.piedra, hoja: o.hoja, remate: 'recta' })
    // La calle baja y el piso no: la puerta crece hasta la banqueta
    else { const [x, z] = c.en(a, 0.4); c.vano(a, 1.35, Math.min(y0, t.suelo(x, -z) + 0.1), y0 + 3.1, { marco: o.piedra, puerta: true }) }
    ventana(t, l, a, 1.15, y1 + 0.05, y1 + 2.9, { piedra: o.piedra, hoja: o.hoja, remate: 'recta', friso: 0.3 })
    if (o.balcones ?? true) balcon(c, a - 1.05, a + 1.05, y1 + 0.05, o.piedra, { vuelo: 0.6 })
  })
}

/* ---------- Hotel Virrey de Mendoza ---------- */
const VIRREY: Punto[] = [[-193.5, 27.9], [-192.9, 53.1], [-242.7, 54.1], [-243.3, 28.9]]
function virrey(t: Taller) {
  const [E, N] = lados(VIRREY), y0 = nivel(t, E), y1 = y0 + 5.9, y2 = y1 + 5, H = y2 + 5.1, K = '#efe0c6', R = '#d3ab9c', PB = '#d5b8aa', c = t.lienzo('cantera', E), L = c.largo
  const p = portal(t, E, { y0, y1, p0: 1.55, p1: 1.55, arcos: { n: 7, imposta: y0 + 3.2, col: 0.36, muro: PB, piedra: '#cfb0a2' }, toldo: VINO, vuelo: 1.05, fondo: '#d8cf9c', puertas: 'tienda' })
  const u2 = p.union(2), u5 = p.union(5), V = { piedra: R, hoja: '#2f3236', lona: VINO }
  // Primer piso macizo; en el segundo, el hueco de la logia queda abierto
  muroAlto(c, y1, y2, K); muroAlto(c, y2, H, K, 0, u2); muroAlto(c, y2, H, K, u5); muroAlto(c, y2, y2 + 1.25, K, u2, u5)
  const g = arqueria(c, u2 + 0.35, u5 - 0.35, y2 + 1.25, H, { n: 3, imposta: y2 + 3.05, col: 0.24, basa: 0.12, muro: K, piedra: R, grueso: 0.5 })
  c.bloque(u2, u2 + 0.35, y2 + 1.2, H, -0.5, 0, K).bloque(u5 - 0.35, u5, y2 + 1.2, H, -0.5, 0, K)
  t.lienzo('liso', E).bloque(u2, u5, y2, H - 0.3, -4.4, -4.1, '#a4583f').bloque(u2 - 0.2, u2, y2, H - 0.3, -4.2, -0.5, '#a4583f').bloque(u5, u5 + 0.2, y2, H - 0.3, -4.2, -0.5, '#a4583f').bloque(u2, u5, y2 + 0.9, y2 + 1.1, -4.2, -0.5, '#8d6a52').bloque(u2, u5, H - 0.5, H - 0.3, -4.2, -0.5, '#6b4a36')
  t.lienzo('vidrio', E).bloque(u2 + 0.4, u5 - 0.4, y2 + 1.25, y2 + 1.75, -0.3, -0.26, '#7d95a0')
  mapa(3, i => domo(t, E, u2 + 0.35 + (i + 0.5) * g.w, y2 + 3.05, g.r - 0.02, g.ry - 0.03, VINO, 0.6, 0.12))
  // Molduras de piso y cornisa
  for (const l of [E, N]) { const m = t.lienzo('cantera', l); m.moldura(-0.18, m.largo + 0.18, y1 + 0.02, 0.34, 0.3, 0, R).moldura(-0.14, m.largo + 0.14, y2 + 0.1, 0.32, 0.26, 0, R).moldura(-0.5, m.largo + 0.5, H + 0.1, 0.55, 0.55, 0, R).bloque(-0.35, m.largo + 0.35, H + 0.1, H + 0.32, -0.6, 0.38, '#b99a8b') }
  c.moldura(u2 + 0.3, u5 - 0.3, y2 + 1.3, 0.2, 0.16, 0, R)
  const ejes = [0.78, ...[1, 2, 3, 4, 5, 6].map(p.union), L - 0.78]
  const pilar = (m: Lienzo, a: number, w: number, desde: number, hasta: number) => m.pilastra(a, desde, hasta, w, R, 0.15)
  for (const a of [ejes[0], ejes[7]]) for (const [q, z] of [[y1, y2 - 0.25], [y2 + 0.1, H - 0.45]]) for (const s of [-0.36, 0.36]) pilar(c, a + s, 0.68, q, z)
  for (const i of [1, 2, 3, 4, 5, 6]) {
    pilar(c, ejes[i], 0.62, y1, y2 - 0.25)
    if (i === 2 || i === 5) pilar(c, ejes[i], 0.62, y2 + 0.1, H - 0.45)
    if (i === 1 || i === 6) c.pon(new THREE.ConeGeometry(0.34, 0.8, 4).rotateY(Math.PI / 4).scale(1, 1, 0.35), R, ejes[i], y2 + 0.5, 0.08)
  }
  mapa(7, i => {
    const a = p.eje(i)
    ventana(t, E, a, 1.2, y1 + 0.02, y1 + 2.75, { ...V, friso: 0.5, remate: 'recta' })
    if (i < 2 || i > 4) alto(E, a)
  })
  function alto(l: Lado, a: number) {
    const m = t.lienzo('cantera', l)
    ventana(t, l, a, 0.95, y2 + 1.55, y2 + 2.85, { ...V, jamba: 0.24, friso: 0.42, remate: 'recta' })
    m.pon(new THREE.CylinderGeometry(0.52, 0.52, 0.13, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(0), R, a, y2 + 1.5, 0.05).bloque(a - 0.75, a + 0.75, y2 + 1.4, y2 + 1.55, 0, 0.17, R)
  }
  balcon(c, p.eje(0) - 1.05, p.eje(1) + 1.05, y1, R, { flores: true }); balcon(c, p.eje(2) - 1.05, p.eje(4) + 1.05, y1, R, { flores: true }); balcon(c, p.eje(5) - 1.05, L + 0.68, y1, R, { flores: true })
  for (const a of ejes.slice(1, 7)) c.gargola(a, H - 0.75)
  // Pináculos sobre los ejes y peinetón con roleos en la esquina
  const pinaculo = (m: Lienzo, a: number) => {
    m.bloque(a - 0.42, a + 0.42, H + 0.3, H + 0.62, -0.72, 0.12, R).bloque(a - 0.28, a + 0.28, H + 0.62, H + 1.05, -0.58, -0.02, R)
    m.pon(new THREE.CylinderGeometry(0.2, 0.42, 0.55, 4).rotateY(Math.PI / 4), R, a, H + 1.32, -0.3).pon(new THREE.CylinderGeometry(0.06, 0.3, 0.55, 4).rotateY(Math.PI / 4), R, a, H + 1.85, -0.3)
  }
  for (const a of ejes.slice(0, 7)) pinaculo(c, a)
  const n = t.lienzo('cantera', N), Ln = n.largo
  const peineton = (m: Lienzo, a: number, s: number, k = 1) => {
    const f = new THREE.Shape()
    f.moveTo(0, 0).lineTo(0, 1.9 * k).quadraticCurveTo(s * 0.5 * k, 0.75 * k, s * 1.5 * k, 0.62 * k).quadraticCurveTo(s * 2.1 * k, 0.6 * k, s * 2.2 * k, 0).closePath()
    m.pon(new THREE.ExtrudeGeometry(f, { depth: 0.5, bevelEnabled: false, curveSegments: 6 }), R, a, H + 0.3, -0.62)
    m.pon(new THREE.TorusGeometry(0.34 * k, 0.1 * k, 5, 12), R, a + s * 1.35 * k, H + 0.3 + 0.5 * k, -0.1).pon(new THREE.CylinderGeometry(0.14 * k, 0.14 * k, 0.2, 8).rotateX(Math.PI / 2), R, a + s * 1.35 * k, H + 0.3 + 0.5 * k, -0.08)
  }
  const [ex, ez] = c.en(L - 0.85, -0.75)
  t.cantera.caja(1.75, 1.75, H + 0.3, H + 2.5, ex, ez, R).caja(1.3, 1.95, H + 0.9, H + 2.1, ex, ez, '#c39a8b').caja(1.95, 1.3, H + 0.9, H + 2.1, ex, ez, '#c39a8b').caja(2.3, 2.3, H + 2.5, H + 2.78, ex, ez, R).cupula(0.85, H + 2.78, 0.95, ex, ez, R, 12).prisma(0.09, 6, H + 3.6, H + 5.4, ex, ez, '#d9d9d6').caja(0.9, 0.12, H + 4.6, H + 4.72, ex, ez, '#d9d9d6')
  peineton(c, L - 1.7, -1); peineton(n, 1.7, 1)
  // Costado de Madero: planta baja casi ciega y dos filas de ventanas con toldo
  muroAlto(n, y1, H, K); n.bloque(4.25, Ln, y0 - 3, y1, -0.5, 0, PB)
  const puertas = [8.4, 13, 22, 27.5, 33, 46.5]
  zocalo(n, 4.35, Ln, y0 - 3, y0 + 0.9, 0, 0.12, '#b79788', puertas.map(a => [a, 1.25]))
  arqueria(n, 1.55, 4.2, y0, y1, { n: 1, imposta: y0 + 3.2, pilar: 0.12, muro: PB, piedra: '#cfb0a2' })
  for (const s of [-0.36, 0.36]) for (const [q, z] of [[y1, y2 - 0.25], [y2 + 0.1, H - 0.45]]) pilar(n, 0.78 + s, 0.68, q, z), pilar(n, Ln - 0.78 + s, 0.68, q, z)
  n.bloque(0, 1.55, y0 - 3, y1, -0.65, 0.07, PB)
  const q = (Ln - 7.6) / 10
  balcon(n, -0.68, 4.6, y1, R, { flores: true })
  mapa(11, i => {
    const a = i ? 5.6 + (i - 0.5) * q : 3.1
    ventana(t, N, a, 1.15, y1 + 0.02, y1 + 2.7, { ...V, friso: 0.5, remate: 'recta' })
    alto(N, a)
    if (i) { balcon(n, a - 0.9, a + 0.9, y1, R, { vuelo: 0.35 }); pilar(n, 5.6 + (i - 1) * q, 0.5, y1, y2 - 0.25); if (i % 2) n.gargola(a + q / 2, H - 0.75) }
  })
  for (const a of [15, 27, 38]) pinaculo(n, a)
  peineton(n, Ln - 1.2, -1, 0.7); n.bloque(Ln - 1.4, Ln - 0.1, H + 0.3, H + 2, -0.8, 0, R).moldura(Ln - 1.6, Ln, H + 2.2, 0.3, 0.2, 0, R)
  for (const a of puertas) n.vano(a, 1.25, y0, y0 + 2.9, { marco: R, puerta: true, hoja: '#5a3a28' })
  // Acceso del hotel, con marquesina de lona
  ventana(t, N, 40, 2.4, y0, y0 + 3.2, { piedra: R, hoja: '#3c2b22', remate: 'recta' })
  t.lienzo('liso', N).bloque(37.4, 42.6, y0 + 3.5, y0 + 3.85, 0, 2.3, VINO).bloque(37.4, 42.6, y0 + 3.15, y0 + 3.5, 2.22, 2.3, VINO)
  for (const a of [5.2, 18, 30.5]) n.arbotante(a, y0 + 3.7)
  for (const a of ejes.slice(0, 1)) c.arbotante(a, y0 + 3.9)
  c.arbotante(L - 0.78, y0 + 3.9)
  casa(t, VIRREY, { y0, y1, H, muro: '#dccdb8', techo: ROJO, sin: [1] })
  t.vidrio.caja(12, 8, H, H + 1.6, -217, -41, '#8ea6ab'); t.muro.caja(12.4, 8.4, H - 0.2, H + 0.4, -217, -41, '#c9c2b6')
  trastos(t, -234, 38, H); trastos(t, -205, 36, H)
}

/* ---------- Portal Matamoros ---------- */
const TEATRO: Punto[] = [[-193.9, 6.3], [-193.5, 27.9], [-251.7, 29.1], [-252.2, 7.5]]
function teatro(t: Taller) {
  const [E] = lados(TEATRO), y0 = nivel(t, E), y1 = y0 + 6.15, C = y1 + 6.1, A = C + 1.9, K = '#c4bab4', P = '#d3c8c0', c = t.lienzo('cantera', E), L = c.largo, M = 11.4
  portal(t, E, { y0, y1, p0: 0.95, p1: 0.12, d: 4.6, arcos: { n: 7, imposta: y0 + 3.45, col: 0.36, muro: K, piedra: P }, vigas: true, puertas: 'madera', fondo: '#d9cbb4' })
  // Segunda arcada, sobre la escalinata que sube al vestíbulo
  const atras = (a: number): Punto => { const [x, z] = c.en(a, -3.75); return [x, -z] }, fondo = t.lienzo('cantera', [atras(0), atras(L)])
  arqueria(fondo, M - 4.6, M + 4.6, y0 + 0.9, y1 - 0.45, { n: 3, imposta: y0 + 3.7, col: 0.24, muro: K, piedra: P, grueso: 0.4 })
  mapa(5, i => c.bloque(M - 4.6 + i * 0.02, M + 4.6 - i * 0.02, y0, y0 + 0.18 * (i + 1), -4.6, -2.2 - i * 0.36, '#a99c93'))
  muroAlto(c, y1, C, K); c.bloque(0, L, C, A, -0.6, -0.12, K)
  c.moldura(-0.05, L, y1 + 0.02, 0.28, 0.24, 0, P).moldura(-0.7, L, C + 0.1, 0.62, 0.7, 0, P).moldura(0, L, C - 1.05, 0.24, 0.16, 0, P).bloque(0, L, C - 1.05, C - 0.5, 0, 0.05, P)
  dentellones(c, 0, L, C - 0.5, P, 0.34)
  // Ático con remate curvo al centro
  const s = new THREE.Shape()
  s.moveTo(-3.3, 0).lineTo(-3.3, 0.22).quadraticCurveTo(-2.5, 0.2, -2, 0.62).quadraticCurveTo(-1.1, 1.25, 0, 1.25).quadraticCurveTo(1.1, 1.25, 2, 0.62).quadraticCurveTo(2.5, 0.2, 3.3, 0.22).lineTo(3.3, 0).closePath()
  c.pon(new THREE.ExtrudeGeometry(s, { depth: 0.48, bevelEnabled: false }), K, M, A, -0.6)
  const borde = new THREE.CatmullRomCurve3([[-3.4, 0.25], [-2.6, 0.32], [-2, 0.68], [-1.1, 1.16], [0, 1.3], [1.1, 1.16], [2, 0.68], [2.6, 0.32], [3.4, 0.25]].map(([x, y]) => new THREE.Vector3(x, y, 0)))
  c.pon(new THREE.TubeGeometry(borde, 18, 0.13, 5), P, M, A, -0.2)
  for (const [a, b] of [[0, M - 3.3], [M + 3.3, L]]) c.moldura(a, b, A + 0.18, 0.24, 0.22, -0.12, P)
  for (const a of [0.6, 5.9, M - 3.4, M + 3.4, 17]) c.bloque(a - 0.22, a + 0.22, C, A, -0.12, -0.04, P)
  c.pilastra(0.62, y1, C - 1, 1.05, P, 0.24); c.bloque(0.02, 1.25, C - 1.05, C + 0.05, 0, 0.5, P)
  c.pilastra(M, y1, C - 1.05, 0.62, P, 0.14)
  const v = { piedra: P, hoja: '#3b2f2a', lona: VINO, friso: 0.55, remate: 'recta' as Remate }
  for (const a of [4.3, M - 1.75, M + 1.75, 18.5]) ventana(t, E, a, 1.2, y1 + 0.02, y1 + 2.7, v)
  balcon(c, 2.9, 5.7, y1, P); balcon(c, M - 3.4, M + 3.4, y1, P); balcon(c, 17.1, 19.9, y1, P)
  // Pendones azules, lisos
  for (const a of [7, 15.8]) t.lienzo('liso', E).bloque(a - 0.95, a + 0.95, y1 + 0.35, C - 0.55, 0.16, 0.2, '#4a5a94').bloque(a - 0.95, a + 0.95, y1 + 0.35, y1 + 2, 0.2, 0.22, '#6c8dba')
  casa(t, TEATRO, { y0, y1, H: C, d: 4.6, muro: '#b5a89d', techo: GRIS, pretil: 0.7 })
  // Caja del escenario al fondo
  t.liso.caja(9.5, 21.2, C - 0.5, C + 2.6, -247, -18.2, '#c4b8ac').caja(9.9, 21.6, C + 2.6, C + 2.85, -247, -18.2, GRIS)
  t.muro.caja(5, 3, C, C + 1.5, -226, -20, '#b9bcbc').caja(4, 3, C, C + 1.3, -233, -13, '#b9bcbc')
}

const BAJO: Punto[] = [[-194.2, -7.5], [-193.9, 6.3], [-262.2, 7.7], [-262.5, -6.1]]
/** Tramo de un solo piso: cuatro arcos, pretil ciego, viguería y faroles. */
function portalBajo(t: Taller) {
  const [E] = lados(BAJO), y0 = nivel(t, E), H = y0 + 6.3, K = '#cdb3a6', P = '#d6bfb2', c = t.lienzo('cantera', E)
  portal(t, E, { y0, y1: H, p0: 0.05, p1: 0.05, d: 5, arcos: { n: 4, imposta: y0 + 3.3, col: 0.36, muro: K, piedra: P }, vigas: true, puertas: 'madera', fondo: '#e6e8d8' })
  c.moldura(0, c.largo, H + 0.1, 0.42, 0.34, 0, P).bloque(0, c.largo, H + 0.1, H + 0.24, -0.55, 0.3, P)
  casa(t, BAJO, { y0, y1: H, H: H + 0.03, d: 5, techo: ROJO, patios: [[[-232, 3], [-232, -3.5], [-222, -3.7], [-222, 2.8]]], pretil: 0.3 })
  trastos(t, -210, 0, H)
}

const CUATRO: Punto[] = [[-194.5, -23.2], [-194.2, -7.5], [-210, -7.2], [-210.3, -22.9]]
/** Casa de cuatro arcos y cuatro balcones, con el costado norte desnudo. */
function cuatroBalcones(t: Taller) {
  const [E] = lados(CUATRO), y0 = nivel(t, E), y1 = y0 + 5.75, H = y1 + 5.4, K = '#d3bda6', P = '#d9c4b2', c = t.lienzo('cantera', E), L = c.largo
  const p = portal(t, E, { y0, y1, p0: 1.45, p1: 0.3, d: 5, arcos: { n: 4, imposta: y0 + 3.45, col: 0.35, muro: '#d2b9aa', piedra: P }, vigas: true, puertas: 'tienda' })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.24, 0.2, 0, P).moldura(0, L, H - 0.75, 0.24, 0.16, 0, P).moldura(-0.1, L + 0.3, H + 0.3, 0.45, 0.42, 0, P).bloque(0, L, H - 0.1, H + 0.3, -0.5, 0, K)
  mapa(4, i => { ventana(t, E, p.eje(i), 1.05, y1 + 0.02, y1 + 2.6, { piedra: P, hoja: '#3d4a4c', friso: 0.75, remate: 'recta' }); balcon(c, p.eje(i) - 1.1, p.eje(i) + 1.1, y1, P) })
  casa(t, CUATRO, { y0, y1, H, d: 5, muro: '#a99f92', clase: 'tosco', techo: ROJO, pretil: 0.3 })
  // Crujías bajas hacia el fondo
  const F: Punto[] = [[-210.3, -22.9], [-210, -7.2], [-262.5, -6.1], [-262.8, -21.8]]
  casa(t, F, { y0, y1, H: y1 + 1, d: 0, techo: ROJO, patios: [[[-238, -10], [-238, -18.5], [-226, -18.7], [-226, -10.2]]] })
  trastos(t, -218, -15, y1 + 1); trastos(t, -200, -13, H)
}

const GRANDE: Punto[] = [[-195.1, -50.6], [-194.5, -23.2], [-243.9, -22.2], [-244.4, -49.6]]
/** Casona de siete arcos y siete balcones, cartela al centro y terraza con lona en la azotea. */
function casona(t: Taller) {
  const ls = lados(GRANDE), E = ls[0], S = ls[3], y0 = nivel(t, E), y1 = y0 + 5.8, H = y1 + 6.1, K = '#ccb4a2', P = '#d8c3b3', c = t.lienzo('cantera', E), L = c.largo
  const p = portal(t, E, { y0, y1, p0: 1.1, p1: 0.75, d: 5, arcos: { n: 7, imposta: y0 + 3.5, col: 0.37, muro: K, piedra: P }, vigas: true, puertas: 'tienda' })
  muroAlto(c, y1, H, K)
  for (const l of [E, S]) { const m = t.lienzo('cantera', l); m.moldura(-0.1, m.largo + 0.1, y1 + 0.02, 0.28, 0.24, 0, P).bloque(-0.08, m.largo + 0.08, H - 1.15, H - 0.9, 0, 0.1, P).moldura(-0.6, m.largo + 0.6, H + 0.3, 0.7, 0.62, 0, P).bloque(-0.3, m.largo + 0.3, H + 0.3, H + 0.65, -0.55, 0.3, P) }
  for (let i = 0; i <= 7; i++) c.pilastra(i === 0 ? 0.6 : i === 7 ? L - 0.4 : p.union(i), y1, H - 1.15, i % 7 ? 0.42 : 0.7, P, 0.12)
  mapa(7, i => ventana(t, E, p.eje(i), 1.15, y1 + 0.02, y1 + 2.95, { piedra: P, hoja: '#96562f', friso: 0.35, remate: i === 3 ? 'volutas' : 'recta' }))
  c.labra(Talla.escudo, p.eje(3) - 0.6, p.eje(3) + 0.6, y1 + 3.95, y1 + 5, 0.16, P)
  for (const i of [0, 1, 5, 6]) balcon(c, p.eje(i) - 1.1, p.eje(i) + 1.1, y1, P)
  balcon(c, p.eje(2) - 1.1, p.eje(4) + 1.1, y1, P)
  // Costado de Abasolo con la salida del portal
  const s = t.lienzo('cantera', S), Ls = s.largo
  costado(t, S, 0, Ls - 5.05, y0, y1, H, 11, { muro: K, piedra: P, pretil: 0 })
  arqueria(s, Ls - 5, Ls - 0.7, y0, y1, { n: 1, imposta: y0 + 3.5, pilar: 0.35, muro: K, piedra: P }); s.bloque(Ls - 0.75, Ls, y0 - 3, y1, -0.65, 0.05, K)
  muroAlto(s, y1, H, K, Ls - 5.05); ventana(t, S, Ls - 2.7, 1.15, y1 + 0.02, y1 + 2.9, { piedra: P, friso: 0.35, remate: 'recta' }); balcon(s, Ls - 3.8, Ls - 1.6, y1, P)
  casa(t, GRANDE, { y0, y1, H, d: 5, techo: ROJO, sin: [3], patios: [[[-222, -29], [-222, -39], [-211, -39.2], [-211, -29.2]], [[-239, -29], [-239, -39], [-231, -39.2], [-231, -29.2]]] })
  // Terraza de la azotea bajo una lona blanca, visible en la foto aérea
  const x = -200.6
  t.liso.caja(6.2, 23, H + 2.9, H + 3.05, x, 37, '#f3f3f0').caja(6.4, 0.15, H + 2.6, H + 3.05, x, 25.5, '#e6e6e2').caja(0.15, 23, H + 2.6, H + 3.05, x + 3.1, 37, '#e6e6e2')
  mapa(5, i => { for (const s of [-2.9, 2.9]) t.muro.caja(0.14, 0.14, H, H + 2.9, x + s, 26 + i * 5.5, '#6b6b69') })
  t.vidrio.caja(0.06, 22.6, H, H + 1.1, x + 2.95, 37, '#93a7ad')
  trastos(t, -226, -44.5, H)
}

/* ---------- Hotel Alameda ---------- */
function alameda(t: Taller) {
  const y0 = nivel(t, [[-210.1, 69.8], [-196.4, 78.6]]), PB = 4.3, piso = 2.95, H = y0 + PB + piso * 5, K = '#d0b3a1', A = '#e6dccd', J = '#c79f83', m = (l: Lado) => t.lienzo('muro', l), sill = (l: Lado) => t.lienzo('cantera', l)
  // La curva cóncava une los dos testeros: ocho franjas
  const a: Punto = [-210.9, 77.8], b: Punto = [-202.2, 79.2], cx = -206.15, cy = 76.6, curva: Punto[] = []
  const r0 = Math.hypot(a[0] - cx, a[1] - cy), g0 = Math.atan2(a[1] - cy, a[0] - cx), g1 = Math.atan2(b[1] - cy, b[0] - cx), r1 = Math.hypot(b[0] - cx, b[1] - cy)
  for (let i = 0; i <= 8; i++) { const g = g0 + (g1 - g0) * i / 8, r = r0 + (r1 - r0) * i / 8; curva.push([cx + Math.cos(g) * r, cy + Math.sin(g) * r]) }
  const planta: Punto[] = [[-222, 70], [-210.1, 69.8], [-210, 75.2], [-210.9, 75.2], ...curva, [-202.2, 78.6], [-196.4, 78.6], [-196.2, 89.2], [-221.6, 89.6]]
  t.losa('muro', planta, H - 0.05, '#bdb5aa')
  const alas = (l: Lado, n: number) => {
    const s = sill(l), v = t.lienzo('vidrio', l), q = m(l), w = (s.largo - 0.5) / n
    s.bloque(0, s.largo, y0 - 3, H + 0.5, -0.4, -0.12, K)
    // Planta baja casi ciega: tableros de cantera y, encima, la celosía alta
    mapa(n, i => { const x0 = 0.25 + i * w + 0.2, x1 = x0 + w - 0.4; s.bloque(x0, x1, y0 - 1, y0 + 2.5, -0.12, -0.05, J); v.bloque(x0, x1, y0 + 2.9, y0 + 5.5, -0.12, -0.06, '#3d4144'); q.bloque(x0, x1, y0 + 2.75, y0 + 2.9, -0.1, 0.08, A).bloque(x0, x1, y0 + 5.5, y0 + 5.62, -0.1, 0.08, A); mapa(3, j => q.bloque(x0, x1, y0 + 3.45 + j * 0.62, y0 + 3.5 + j * 0.62, -0.06, -0.02, '#7d7a74')) })
    mapa(4, k => {
      const y = y0 + PB + (k + 1) * piso
      s.bloque(0.2, s.largo - 0.2, y + 0.05, y + 1.35, -0.12, -0.05, J)
      mapa(n, i => { const x0 = 0.25 + i * w + 0.2, x1 = x0 + w - 0.4; v.bloque(x0, x1, y + 1.45, y + 2.6, -0.12, -0.05, '#6f8794'); q.bloque(x0, x1, y + 1.36, y + 1.46, -0.1, 0.1, A).bloque(x0, x1, y + 2.58, y + 2.68, -0.1, 0.06, A).bloque((x0 + x1) / 2 - 0.03, (x0 + x1) / 2 + 0.03, y + 1.46, y + 2.58, -0.05, 0, '#f4f1ea') })
    })
    for (let i = 0; i <= n; i++) q.bloque(0.25 + i * w - 0.11, 0.25 + i * w + 0.11, y0 - 2, H + 0.1, -0.12, 0.34, A)
    s.bloque(0, s.largo, H + 0.1, H + 0.55, -0.4, 0.05, K)
  }
  alas([planta[0], planta[1]], 7)
  alas([[-196.4, 78.6], [-196.2, 89.2]], 7)
  // Testeros ciegos de sillar grande
  const testero = (l: Lado) => { const s = sill(l); s.bloque(0, s.largo, y0 - 3, H + 0.7, -0.4, 0, K); m(l).bloque(-0.05, s.largo + 0.05, H + 0.7, H + 0.85, -0.45, 0.05, '#a58b7b'); return s }
  const o = testero([[-210.1, 69.8], [-210, 75.2]]), e = testero([[-202.2, 78.6], [-196.4, 78.6]]), L = '#dccab6'
  // Poniente: portada colonial reutilizada, con nicho; el letrero no se dibuja
  o.vano(2.7, 1.7, y0, y0 + 3, { marco: L, puerta: true }).pilastra(1.1, y0, y0 + 3.9, 0.5, L, 0.3).pilastra(4.3, y0, y0 + 3.9, 0.5, L, 0.3).moldura(0.6, 4.8, y0 + 4.35, 0.45, 0.5, 0, L).friso(0.9, 4.5, y0 + 3.45, y0 + 3.9, 0.17, L)
  o.nicho(2.7, y0 + 4.8, 0.85, 1.7, 5, 0.05, L); for (const s of [-1, 1]) o.labra(Talla.hojas, 2.7 + s * 1.15 - 0.6, 2.7 + s * 1.15 + 0.6, y0 + 4.4, y0 + 5.6, 0.12, L).bloque(2.7 + s * 1.9 - 0.12, 2.7 + s * 1.9 + 0.12, y0 + 4.35, y0 + 5.3, 0.05, 0.3, L)
  // Oriente: escudo suelto y tablero de rosetas sobre el acceso
  e.labra(Talla.escudo, 2.4, 3.5, y0 + 9.2, y0 + 10.9, 0.1, '#a88d7b').bloque(2.35, 3.55, y0 + 9.1, y0 + 9.2, 0, 0.16, '#a88d7b')
  e.bloque(0.7, 5.1, y0, y0 + 6.6, 0, 0.1, L).moldura(0.5, 5.3, y0 + 4.5, 0.32, 0.36, 0.1, L).moldura(0.5, 5.3, y0 + 6.9, 0.36, 0.42, 0.1, L)
  mapa(9, i => e.pon(new THREE.TorusGeometry(0.2, 0.07, 5, 10), '#c4ae98', 1.6 + (i % 3) * 1.3, y0 + 4.95 + Math.floor(i / 3) * 0.6, 0.12))
  for (const x of [0.85, 4.95]) { e.bloque(x - 0.2, x + 0.2, y0 + 6.9, y0 + 7.5, 0.1, 0.45, L); e.pon(new THREE.CylinderGeometry(0.03, 0.2, 1.1, 6), L, x, y0 + 8.05, 0.28) }
  e.friso(0.8, 5, y0 + 3.7, y0 + 4.15, 0.12, L)
  t.lienzo('vidrio', [[-202.2, 78.6], [-196.4, 78.6]]).bloque(1.5, 4.3, y0, y0 + 3.3, 0.02, 0.13, '#3f4a4e')
  // Franja remetida de una ventana junto al testero poniente
  const z: Lado = [[-210.9, 75.2], [-210.9, 77.8]]
  sill(z).bloque(0, 2.6, y0 - 3, H + 0.3, -0.4, 0, K)
  mapa(5, k => { t.lienzo('vidrio', z).bloque(0.8, 1.9, y0 + PB + k * piso + 0.9, y0 + PB + k * piso + 2.6, 0, 0.05, '#6f8794'); m(z).bloque(0.7, 2, y0 + PB + k * piso + 0.78, y0 + PB + k * piso + 0.9, 0, 0.14, A) })
  sill([[-202.2, 79.2], [-202.2, 78.6]]).bloque(0, 0.6, y0 - 3, H + 0.3, -0.4, 0, K)
  // Curva: cuatro pisos de ventana baja y antepecho, y arriba la terraza con jardineras
  for (let i = 0; i < 8; i++) {
    const l: Lado = [curva[i], curva[i + 1]], s = sill(l), v = t.lienzo('vidrio', l), q = m(l), w = s.largo
    v.bloque(0, w, y0 - 1, y0 + 3.4, -0.3, -0.1, '#566267'); q.bloque(0, w, y0 + 3.4, y0 + PB, -0.4, 0.05, A)
    mapa(4, k => {
      const y = y0 + PB + k * piso
      s.bloque(0, w, y, y + 1.4, -0.4, 0, J); v.bloque(0, w, y + 1.4, y + 2.5, -0.3, -0.12, '#6f8794'); s.bloque(0, w, y + 2.5, y + piso, -0.4, 0, J)
      q.bloque(0, w, y + 1.38, y + 1.48, -0.2, 0.08, A).bloque(0, w, y + 2.44, y + 2.52, -0.2, 0.04, '#f4f1ea').bloque(w / 2 - 0.03, w / 2 + 0.03, y + 1.4, y + 2.5, -0.12, -0.04, '#f4f1ea')
    })
    const y = y0 + PB + 4 * piso
    // Banda de cuadritos, jardinera y ventanal del último piso
    s.bloque(0, w, y, y + 1.25, -0.4, 0, K); mapa(2, k => q.bloque(w * (k + 0.5) / 2 - 0.13, w * (k + 0.5) / 2 + 0.13, y + 0.3, y + 0.56, 0, 0.06, '#8d6c57'))
    q.bloque(0, w, y + 1.1, y + 1.3, 0, 0.3, '#b26a44'); for (const x of [0.25, 0.6, 0.95]) q.pon(new THREE.IcosahedronGeometry(0.21, 0), x > 0.5 ? '#7a8f42' : '#c9772f', x * w * 0.95, y + 1.45, 0.15)
    v.bloque(0, w, y + 1.25, H - 0.35, -1.7, -1.55, '#4d5b62'); s.bloque(0, w, H - 0.35, H + 0.35, -0.4, 0.02, K)
  }
  curva.forEach((p, i) => { const g = g0 + (g1 - g0) * i / 8; t.muro.caja(0.24, 0.55, y0 - 1, H + 0.6, p[0] - Math.cos(g) * 0.2, -(p[1] - Math.sin(g) * 0.2), A, g + Math.PI / 2) })
  // Espalda y colindancias
  for (const l of [[[-196.2, 89.2], [-221.6, 89.6]], [[-221.6, 89.6], [-222, 70]]] as Lado[]) t.lienzo('liso', l).bloque(0, t.lienzo('liso', l).largo, y0 - 3, H + 0.5, -0.4, 0, '#c9b3a2')
  t.muro.caja(6, 4, H, H + 2.6, -212, -86.4, '#cbbfb2')
  for (const [x, h] of [[-213.8, 5], [-212, 6.5], [-210.2, 4.6]]) t.muro.prisma(0.07, 5, H + 2, H + 2 + h, x, -86.4, '#e4e4e0').caja(0.5, 0.18, H + h - 0.6, H + h + 0.8, x, -86.4, '#efefec')
  // Terraza a la calle: piso, barandal, jardineras y sombrillas verdes
  const T: Punto[] = [[-209, 71.4], [-197.4, 71.4], [-197.4, 76.6], [-209, 76.6]], f = t.suelo(-203, 73)
  t.losa('cantera', T, f + 0.28, '#c3ab98')
  lados(T).forEach((l, i) => { if (i === 2) return; const s = t.lienzo('cantera', l); s.bloque(0, s.largo, f - 1, f + 0.28, -0.2, 0, '#b39a88').reja(0.1, s.largo - 0.1, f + 0.28, f + 1.25, -0.12, 0.5); if (i < 2) { s.bloque(0, s.largo, f - 1, f + 0.4, 0, 0.7, '#8b7768'); for (let x = 0.4; x < s.largo; x += 0.62) t.lienzo('muro', l).pon(new THREE.IcosahedronGeometry(0.36, 0), x % 1.24 < 0.62 ? '#6f8f3a' : '#87a244', x, f + 0.55, 0.36) } })
  for (const [x, n] of [[-206.8, 73.2], [-203.4, 74.4], [-200, 73.2], [-206.2, 75.6]]) {
    t.muro.prisma(0.04, 5, f + 0.28, f + 2.9, x, -n, '#5a4632').add(new THREE.ConeGeometry(1.45, 0.6, 8), '#3d7a60', x, f + 2.75, -n).prisma(0.42, 8, f + 0.98, f + 1.04, x, -n, '#3f3a36')
    for (const s of [-1, 1]) t.muro.caja(0.42, 0.42, f + 0.28, f + 0.76, x + s * 0.8, -n, '#3f3a36')
  }
}

/* ---------- Portal Hidalgo ---------- */
const ESQUINA: Punto[] = [[-188.6, 70.5], [-174.2, 70.3], [-173.6, 103.6], [-175.8, 103.7], [-175.8, 107.4], [-177, 107.5], [-176.9, 110.8], [-187.9, 111]]
/** Esquina de Guillermo Prieto. Sin foto propia: sigue el tipo sobrio de su vecina. */
function esquinaPrieto(t: Taller) {
  const ls = lados(ESQUINA), S = ls[0], O = ls[7], y0 = nivel(t, S), y1 = y0 + 5.7, H = y1 + 5.6, K = '#d9c4b6', P = '#e2d1c4', c = t.lienzo('cantera', S), L = c.largo
  const p = portal(t, S, { y0, y1, p0: 1.2, p1: 0.6, arcos: { n: 4, imposta: y0 + 3.4, col: 0.36, muro: K, piedra: P }, puertas: 'tienda', vigas: true })
  muroAlto(c, y1, H, K)
  c.moldura(-0.1, L, y1 + 0.02, 0.28, 0.22, 0, P).moldura(-0.4, L, H + 0.05, 0.5, 0.42, 0, P).bloque(0, L, H, H + 0.8, -0.45, 0, K).moldura(-0.1, L, H + 0.95, 0.2, 0.14, 0, P)
  mapa(4, i => { ventana(t, S, p.eje(i), 1.15, y1 + 0.02, y1 + 2.8, { piedra: P, friso: 0.4, remate: 'recta' }); balcon(c, p.eje(i) - 1.1, p.eje(i) + 1.1, y1, P) })
  const o = t.lienzo('cantera', O), Lo = o.largo
  costado(t, O, 0, Lo - 4.25, y0, y1, H, 7, { muro: K, piedra: P })
  arqueria(o, Lo - 4.2, Lo - 0.8, y0, y1, { n: 1, imposta: y0 + 3.4, pilar: 0.35, muro: K, piedra: P }); o.bloque(Lo - 0.85, Lo, y0 - 3, y1, -0.65, 0.05, K)
  muroAlto(o, y1, H, K, Lo - 4.25); o.moldura(Lo - 4.25, Lo + 0.4, H + 0.05, 0.5, 0.42, 0, P).bloque(Lo - 4.25, Lo, H, H + 0.8, -0.45, 0, K).moldura(Lo - 4.25, Lo + 0.1, y1 + 0.02, 0.28, 0.22, 0, P)
  ventana(t, O, Lo - 2.8, 1.15, y1 + 0.02, y1 + 2.8, { piedra: P, friso: 0.4, remate: 'recta' }); balcon(o, Lo - 3.9, Lo - 1.7, y1, P)
  casa(t, ESQUINA, { y0, y1, H, techo: ROJO, sin: [7], patios: [[[-185, 82], [-178, 81.9], [-177.8, 92], [-184.8, 92.1]]] })
  trastos(t, -181, 99, H)
}

const ALTA: Punto[] = [[-174.2, 70.3], [-159, 70], [-158.4, 103.4], [-159.2, 103.4], [-159.2, 106.7], [-160.3, 106.7], [-160.1, 116], [-167.3, 116.1], [-167.4, 113], [-176.8, 113.1], [-177, 107.5], [-175.8, 107.4], [-175.8, 103.7], [-173.6, 103.6]]
/** Casa de toldos oscuros al poniente del Holiday Inn: sillar liso, doble moldura y pretil ciego. */
function casaAlta(t: Taller) {
  const S = lados(ALTA)[0], y0 = nivel(t, S), y1 = y0 + 5.6, H = y1 + 6.1, K = '#dbbfaa', P = '#e0c6b5', c = t.lienzo('cantera', S), L = c.largo
  const p = portal(t, S, { y0, y1, p0: 0.5, p1: 0.75, arcos: { n: 4, imposta: y0 + 3.2, col: 0.36, plano: 0.9, muro: K, piedra: P }, toldo: '#233f38', puertas: 'tienda' })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.3, 0.24, 0, P).moldura(0, L, H - 0.75, 0.24, 0.16, 0, P).moldura(0, L, H + 0.05, 0.34, 0.3, 0, P).bloque(0, L, H, H + 0.55, -0.45, 0, K).bloque(0, L, H + 0.55, H + 0.7, -0.5, 0.12, P)
  mapa(4, i => ventana(t, S, p.eje(i), 1.2, y1 + 0.02, y1 + 2.7, { piedra: P, hoja: '#4c3a30', friso: 0.7, remate: 'recta', lona: '#233f38' }))
  balcon(c, p.eje(0) - 1.2, p.eje(3) + 1.2, y1, P)
  casa(t, ALTA, { y0, y1, H, techo: BLANCA })
  trastos(t, -166, 84, H); trastos(t, -166.6, 98, H)
}

const EXPRESS: Punto[] = [[-159, 70], [-146.8, 69.9], [-146.1, 115.7], [-160.1, 116], [-160.3, 106.7], [-159.2, 106.7], [-159.2, 103.4], [-158.4, 103.4]]
function express(t: Taller) {
  const S = lados(EXPRESS)[0], y0 = nivel(t, S), y1 = y0 + 5.5, H = y1 + 5.3, K = '#cbaf9e', P = '#d2b8a8', c = t.lienzo('cantera', S), L = c.largo
  const p = portal(t, S, { y0, y1, p0: 0.35, p1: 0.45, arcos: { n: 4, imposta: y0 + 3.15, col: 0.34, muro: K, piedra: P }, toldo: VERDE, puertas: 'tienda' })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.24, 0.2, 0, P).moldura(0, L, H - 0.55, 0.26, 0.2, 0, P).bloque(0, L, H - 0.1, H + 0.6, -0.45, 0, K).bloque(0, L, H + 0.6, H + 0.72, -0.5, 0.08, '#8f8a84')
  for (let i = 0; i <= 4; i++) c.pilastra(Math.min(L - 0.22, Math.max(0.22, p.union(i))), y1 + 0.02, H - 0.8, 0.42, P, 0.1)
  mapa(4, i => ventana(t, S, p.eje(i), 1.15, y1 + 0.02, y1 + 2.6, { piedra: P, hoja: '#e8e6e0', lona: VERDE }))
  balcon(c, p.eje(0) - 1.15, p.eje(3) + 1.15, y1, P)
  casa(t, EXPRESS, { y0, y1, H, techo: GRIS })
  // Terraza: cubo de escalera inclinado, barandal y sombrillas cerradas
  const s = new THREE.Shape([[0, 0], [7, 0], [7, 1.2], [0, 3.4]].map(q => new V2(...q as [number, number])))
  t.liso.add(new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false }), '#cfcac1', -154, H, -79)
  c.reja(0.4, L - 0.4, H, H + 1.5, -2.2, 0.9)
  for (const a of [2.5, 6, 10]) t.lienzo('liso', S).pon(new THREE.ConeGeometry(0.2, 1.5, 7), '#3a3f5c', a, H + 1.9, -3.2).bloque(a - 0.03, a + 0.03, H, H + 1.4, -3.23, -3.17, '#5a4632')
}

const CASINO: Punto[] = [[-146.8, 69.9], [-125.3, 69.5], [-124.9, 92.3], [-146.4, 92.7]]
function casino(t: Taller) {
  const S = lados(CASINO)[0], y0 = nivel(t, S), y1 = y0 + 5.2, H = y1 + 6.1, K = '#d3bdae', P = '#dbc8ba', c = t.lienzo('cantera', S), L = c.largo
  const p = portal(t, S, { y0, y1, p0: 0.75, p1: 0.4, arcos: { n: 6, imposta: y0 + 2.95, col: 0.35, muro: K, piedra: P }, toldo: VERDE, puertas: 'tienda' })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.28, 0.24, 0, P).bloque(0, L, H - 1.35, H - 1.2, 0, 0.08, P).moldura(0, L, H + 0.02, 0.6, 0.55, 0, P)
  dentellones(c, 0, L, H - 0.58, P)
  for (const a of [0.45, L - 0.45]) c.pilastra(a, y1 + 0.02, H - 1.35, 0.7, P, 0.14)
  mapa(6, i => { ventana(t, S, p.eje(i), 1.15, y1 + 0.02, y1 + 3, { piedra: P, hoja: '#d8cfc2', friso: 0.35, remate: 'triangular' }); balcon(c, p.eje(i) - 1.15, p.eje(i) + 1.15, y1, P) })
  const q = [0.4, ...[1, 2, 3, 4, 5].map(p.union), L - 0.35]
  balaustrada(c, 0, L, H + 0.02, q, P, { h: 1.15 })
  // Piñas de cantera gastada sobre los pedestales
  for (const a of q) c.pon(new THREE.CylinderGeometry(0.2, 0.32, 0.45, 7), P, a, H + 1.45, -0.3).pon(new THREE.IcosahedronGeometry(0.3, 0), P, a, H + 1.85, -0.3)
  casa(t, CASINO, { y0, y1, H, techo: '#b9b2a8', patios: [[[-141, 80], [-131, 79.8], [-130.8, 88.4], [-140.8, 88.6]]] })
  // Terraza con cubierta metálica curva y su toldo hacia el oriente
  const b = new THREE.Shape()
  b.moveTo(-3.6, 0).lineTo(-3.6, 1.7).quadraticCurveTo(0, 3.6, 3.6, 1.7).lineTo(3.6, 0).closePath()
  t.muro.add(new THREE.ExtrudeGeometry(b, { depth: 3.6, bevelEnabled: false, curveSegments: 8 }), '#b4b7b6', -137.6, H, -79)
  t.liso.caja(8.6, 4.4, H + 2.5, H + 2.62, -129.8, -76, '#e6e4de'); for (const x of [-133.6, -129.8, -126]) t.muro.caja(0.1, 0.1, H, H + 2.5, x, -73.9, '#8b8d8c')
  t.vidrio.caja(8.4, 0.06, H, H + 1.2, -129.8, -73.8, '#93a7ad')
}

const MISION: Punto[] = [[-125.3, 69.5], [-104, 69.2], [-103.6, 91.9], [-103.2, 111.9], [-124.8, 112.3], [-124.9, 92.3]], TRAS: Punto[] = [[-124.9, 92.3], [-124.8, 112.3], [-146, 112.6], [-146.4, 92.7]]
function mision(t: Taller) {
  const ls = lados(MISION), S = ls[0], y0 = nivel(t, S), y1 = y0 + 5.2, H = y1 + 6.1, K = '#dbd0c5', P = '#e0d7cd', G = '#cf9674', F = 5.6, c = t.lienzo('cantera', S), L = c.largo
  // El costado se arma sobre un lado único, de la esquina hacia el norte
  const E: Lado = [MISION[1], MISION[3]], e = t.lienzo('cantera', E), Le = e.largo
  const p = portal(t, S, { y0, y1, p0: 0.5, p1: 1.7, arcos: { n: 6, imposta: y0 + 2.95, col: 0.35, muro: K, piedra: P }, toldo: '#38755f', puertas: 'tienda' })
  muroAlto(c, y1, H, K); muroAlto(e, y1, H, K, 0, F)
  arqueria(e, 1.5, F - 0.6, y0, y1, { n: 1, imposta: y0 + 3.1, pilar: 0.25, muro: K, piedra: P }); e.bloque(0, 1.5, y0 - 3, y1, -0.65, 0.06, K).bloque(F - 0.65, F, y0 - 3, y1, -4.2, 0.02, K)
  for (const [m, a, b] of [[c, 0, L + 0.1], [e, -0.1, F]] as [Lienzo, number, number][]) {
    m.moldura(a, b, y1 + 0.02, 0.32, 0.28, 0, P).friso(a, b, H - 1.35, H - 0.85, 0.06, P).bloque(a, b, H - 1.5, H - 1.37, 0, 0.14, P).moldura(a, b + (m === c ? 0.5 : 0.1), H + 0.02, 0.62, 0.6, 0, P)
    dentellones(m, a, b, H - 0.6, P)
  }
  for (const a of [L - 1.45, L - 0.55, 0.4]) estriada(c, a, 0.66, y1, H - 1.5, P)
  for (const a of [0.55, F - 0.5]) estriada(e, a, 0.66, y1, H - 1.5, P)
  mapa(6, i => { ventana(t, S, p.eje(i), 1.15, y1 + 0.02, y1 + 2.9, { piedra: P, hoja: '#a55f35', friso: 0.35, remate: i % 2 ? 'curvo' : 'triangular' }); balcon(c, p.eje(i) - 1.15, p.eje(i) + 1.15, y1, P) })
  ventana(t, E, 2.95, 1.15, y1 + 0.02, y1 + 2.9, { piedra: P, hoja: '#a55f35', friso: 0.35, remate: 'curvo' }); balcon(e, 1.75, 4.15, y1, P)
  const q = [0.35, ...[1, 2, 3, 4, 5].map(p.union), L - 1.7, L - 0.35]
  balaustrada(c, 0, L, H + 0.02, q, P, { h: 1.15, jarrones: q.slice(0, 6) })
  balaustrada(e, 0.1, F, H + 0.02, [1.6, F - 0.35], P, { h: 1.15, jarrones: [F - 0.35] })
  for (const [m, a, f] of [[c, L - 1.7, -0.3], [c, L - 0.95, -0.3], [c, L - 0.3, -0.3], [e, 1.3, -0.3]] as [Lienzo, number, number][]) jarron(m, a, H + 1.23, P, f, 1.2)
  t.losa('cantera', [[-125.2, 69.6], [-104.1, 69.3], [-104, 74.9], [-125.2, 75.2]], H - 0.1, '#b8a392')
  // Cuerpo naranja de tres pisos sobre Zaragoza
  const T = H + 2.5, l = t.lienzo('liso', E), pisos = [y0, y0 + 4.5, y0 + 9], naranja: Punto[] = [[-125.2, 75.1], [-103.9, 74.8], [-103.2, 111.9], [-124.8, 112.3]]
  l.bloque(F, Le, y0 - 3, T, -0.5, 0, G)
  e.moldura(F, Le, T - 0.15, 0.5, 0.42, 0, P); l.bloque(F, Le, T - 0.15, T + 0.75, -0.45, 0.05, '#c98f6e'); e.bloque(F - 0.1, F + 0.25, T - 1.2, T + 0.85, -0.5, 0.14, P)
  const cols: [number, number][] = [[2.5, 1], [6.1, 0], [10, 1], [13.6, 0], [17.4, 1], [21.8, 1], [24.8, 1], [28.2, 0], [32, 1], [34.6, 1]]
  for (const [a, b] of cols) for (const k of [1, 2]) {
    const y = pisos[k]
    if (b) { ventana(t, E, F + a, 1.05, y, y + 2.35, { piedra: P, hoja: '#7a4a30', friso: 0.55, remate: 'recta' }); balcon(e, F + a - (k === 1 ? 1.25 : 0.85), F + a + (k === 1 ? 1.25 : 0.85), y, P, { vuelo: 0.6 }) }
    else ventana(t, E, F + a, 0.9, y + 0.4, y + 2.4, { piedra: P, hoja: '#7a4a30', jamba: 0.2 })
  }
  for (const a of [1, 3.9, 10, 21.8, 24.8, 30, 33.6]) e.vano(F + a, 1.35, y0, y0 + 2.9, { marco: P, puerta: a > 4, hoja: '#4a2f22' })
  e.vano(F + 17.2, 2, y0, y0 + 3, { marco: P, puerta: true }); lona(t, E, F + 17.4, 2.8, y0 + 3.5, VERDE, 1.3, 0.8)
  for (const a of [F + 14.6, F + 23]) e.arbotante(a, y0 + 3.6)
  lados(naranja).forEach((r, i) => { if (i !== 1) t.lienzo('liso', r).bloque(0, t.lienzo('liso', r).largo, i ? y0 - 3 : H - 0.2, T + 0.75, -0.4, 0, G) })
  t.lienzo('cantera', lados(naranja)[0]).moldura(0, 21.3, T + 0.85, 0.3, 0.25, 0, P)
  const patio: Punto[] = [[-120, 90], [-110, 89.8], [-109.8, 98], [-119.8, 98.2]]
  t.losa('liso', naranja, T, ROJO, [patio]); tapia(t, 'liso', patio, y0, T + 0.6, CAL)
  t.losa('cantera', patio, y0 + 0.1, '#bfae9f')
  t.lienzo('liso', [[-125.3, 75.1], [-125.3, 69.5]]).bloque(0, 5.6, y1, H, -0.4, 0, '#c3b1a0')
  trastos(t, -112, 82, T); trastos(t, -116, 105, T)
  // Crujía de atrás, hacia el corazón de la manzana
  casa(t, TRAS, { y0, y1, H: y0 + 11.6, d: 0, techo: BLANCA })
  t.lienzo('liso', lados(TRAS)[0]).bloque(0, 20, y0 - 3, y0 + 12.1, -0.4, -0.02, '#c3b1a0')
  trastos(t, -134, 102, y0 + 11.6)
}

/* ---------- Portal Galeana ---------- */
const ZARAGOZA: Punto[] = [[-92.2, 69.7], [-73.4, 69.3], [-72.7, 107.7], [-91.4, 108]]
/** Esquina de Zaragoza: sillar rojizo, tres arcos muy altos sobre pilares y tejaroz oscuro. */
function esquinaZaragoza(t: Taller) {
  const [S, , , O] = lados(ZARAGOZA), y0 = nivel(t, S), y1 = y0 + 7.2, H = y1 + 6.6, K = '#ddbca8', P = '#e4c6b3', X = '#5d4a42', c = t.lienzo('cantera', S), L = c.largo, d = 5.4
  const A: Arcos = { n: 3, imposta: y0 + 4.4, pilar: 0.85, muro: K, piedra: P, grueso: 1 }
  const p = portal(t, S, { y0, y1, p0: 1.1, p1: 0.35, d, arcos: A, puertas: 'tienda', fondo: '#cbb09a' })
  muroAlto(c, y1, H, K)
  const o = t.lienzo('cantera', O), Lo = o.largo
  o.bloque(0, Lo - d - 0.05, y0 - 3, y1, -0.5, 0, K); muroAlto(o, y1, H, K)
  arqueria(o, Lo - d, Lo - 1, y0, y1, { ...A, n: 1, pilar: 0.4 }); o.bloque(Lo - 1.05, Lo, y0 - 3, y1, -1, 0, K)
  for (const [m, q] of [[c, 0], [o, 1]] as [Lienzo, number][]) {
    const a = q ? 0 : -0.1, b = m.largo + 0.1, z = q ? Lo - 9 : a
    m.moldura(a, b, y1 + 0.02, 0.4, 0.26, 0, P).moldura(z, b, H - 0.75, 0.32, 0.2, 0, P).moldura(z, b + 0.3, H + 0.15, 0.55, 0.6, 0, P).bloque(z, b + 0.4, H + 0.15, H + 0.3, -0.6, 0.72, X)
    // El alero baja un escalón después de la esquina
    if (q) m.moldura(a, z, H - 1.2, 0.3, 0.18, 0, P).moldura(a, z, H - 0.4, 0.5, 0.55, 0, P).bloque(a, z, H - 0.4, H - 0.25, -0.5, 0.66, X)
  }
  for (let i = 0; i <= 3; i++) {
    const a = i === 0 ? 0.55 : i === 3 ? L - 0.45 : p.union(i)
    c.pilastra(a, y0, y1 - 0.3, 0.8, K, 0.14).pilastra(a, y1 + 0.05, H - 0.95, 0.72, K, 0.14)
  }
  const V: Ventana = { piedra: P, hoja: '#8a4a30', jamba: 0.2, remate: 'recta', friso: 0.25 }
  mapa(3, i => { ventana(t, S, p.eje(i), 1.3, y1 + 0.05, y1 + 3.1, V); balcon(c, p.eje(i) - 1.15, p.eje(i) + 1.15, y1 + 0.02, P, { flores: true }) })
  ventana(t, O, Lo - 3.2, 1.2, y1 + 0.05, y1 + 3, V); balcon(o, Lo - 4.3, Lo - 2.1, y1 + 0.02, P, { flores: true })
  for (const a of [4, 10.5, 17, 23.5]) {
    ventana(t, O, a, 1.15, y1 + 0.05, y1 + 2.7, V); balcon(o, a - 1, a + 1, y1 + 0.02, P, { vuelo: 0.6, flores: true })
    ventana(t, O, a, 1, y0 + 4.1, y0 + 5.9, { ...V, remate: undefined }); balcon(o, a - 0.9, a + 0.9, y0 + 4.05, P, { vuelo: 0.55, flores: true })
    o.vano(a, 1.35, y0, y0 + 3, { marco: P, puerta: true, hoja: '#3f2a22' })
  }
  o.moldura(0, Lo - d, y0 + 4.05, 0.24, 0.14, 0, P); o.arbotante(Lo - 0.6, y0 + 4.9)
  casa(t, ZARAGOZA, { y0, y1, H, d, techo: ROJO, sin: [3], pretil: 0.1 })
  t.liso.caja(9, 7, H, H + 2.2, -81, -90, '#cbb6a6').caja(9.4, 7.4, H + 2.2, H + 2.4, -81, -90, ROJO)
  trastos(t, -84, 80, H)
}

const COPETES: Punto[] = [[-73.4, 69.3], [-50.2, 68.9], [-49.3, 114], [-72.5, 114.4]]
/** Casa de cinco balcones con copetes barrocos, seis toldos verdes y remate con figura. */
function copetes(t: Taller) {
  const S = lados(COPETES)[0], y0 = nivel(t, S), y1 = y0 + 5.5, H = y1 + 6.3, K = '#ddc6b5', P = '#e4d2c2', c = t.lienzo('cantera', S), L = c.largo, M = L / 2
  portal(t, S, { y0, y1, p0: 0.6, p1: 0.6, arcos: { n: 6, imposta: y0 + 3.15, col: 0.36, muro: K, piedra: P }, toldo: VERDE, puertas: 'tienda' })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.28, 0.24, 0, P).bloque(0, L, H - 0.95, H - 0.8, 0, 0.1, P).moldura(0, L, H + 0.02, 0.55, 0.5, 0, P)
  for (const a of [0.4, L - 0.4]) c.pilastra(a, y1 + 0.02, H - 0.95, 0.62, P, 0.14)
  for (const a of [M - 7.7, M - 2.6, M, M + 2.6, M + 7.7]) ventana(t, S, a, 1.1, y1 + 0.02, y1 + 2.65, { piedra: P, hoja: '#5b3d2c', remate: 'barroco', lona: VERDE })
  balcon(c, M - 9.1, M - 6.3, y1, P, { mensulas: true }); balcon(c, M - 4, M + 4, y1, P, { mensulas: true }); balcon(c, M + 6.3, M + 9.1, y1, P, { mensulas: true })
  const q = [0.35, M - 7.7, M - 4.4, M + 4.4, M + 7.7, L - 0.35]
  balaustrada(c, 0, M - 2, H + 0.02, q.slice(0, 3), P, { h: 0.95 }); balaustrada(c, M + 2, L, H + 0.02, q.slice(3), P, { h: 0.95 })
  // Remate central con roleos, nicho y figura
  const s = new THREE.Shape()
  s.moveTo(-2.1, 0).lineTo(-2.1, 0.95).quadraticCurveTo(-1.5, 0.95, -1.2, 1.6).quadraticCurveTo(-1, 2.6, 0, 2.7).quadraticCurveTo(1, 2.6, 1.2, 1.6).quadraticCurveTo(1.5, 0.95, 2.1, 0.95).lineTo(2.1, 0).closePath()
  c.pon(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false, curveSegments: 6 }), P, M, H + 0.02, -0.55)
  c.nicho(M, H + 0.55, 0.8, 1.6, 3, 0.05, P); for (const k of [-1, 1]) c.labra(Talla.hojas, M + k * 1.2 - 0.55, M + k * 1.2 + 0.55, H + 0.15, H + 1.1, 0.08, P); jarron(c, M, H + 2.7, P, -0.25, 0.9)
  casa(t, COPETES, { y0, y1, H, techo: BLANCA, patios: [[[-67, 84], [-57, 83.8], [-56.8, 97], [-66.8, 97.2]]] })
  t.liso.caja(16, 0.4, H, H + 2.2, -62, -75, '#cbb7a5'); trastos(t, -62, 104, H)
}

const CANTERIA: Punto[] = [[-50.2, 68.9], [-38.8, 68.6], [-37.8, 118], [-54.9, 118.3], [-55, 114.1], [-49.3, 114]]
/** Vecina poniente de Cantera Diez: cantera con balaustrada, tres arcos y tres balcones. */
function vecina(t: Taller) {
  const S = lados(CANTERIA)[0], y0 = nivel(t, S), y1 = y0 + 5.5, H = y1 + 6.2, K = '#dccfc6', P = '#e2d7ce', c = t.lienzo('cantera', S), L = c.largo
  const p = portal(t, S, { y0, y1, p0: 0.45, p1: 0.45, arcos: { n: 3, imposta: y0 + 3.15, col: 0.36, muro: K, piedra: P }, toldo: BOTELLA, puertas: 'tienda', fondo: '#dfe0b8' })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.28, 0.24, 0, P).bloque(0, L, H - 1.1, H - 0.95, 0, 0.09, P).moldura(0, L, H + 0.02, 0.55, 0.5, 0, P)
  mapa(3, i => { ventana(t, S, p.eje(i), 1.2, y1 + 0.02, y1 + 3.1, { piedra: P, hoja: '#5b3d2c', friso: 0.6, remate: 'recta' }); balcon(c, p.eje(i) - 1.2, p.eje(i) + 1.2, y1, P) })
  for (const i of [0, 1, 2, 3]) c.pilastra(Math.min(L - 0.3, Math.max(0.3, p.union(i))), y1 + 0.02, H - 1.1, 0.46, P, 0.1)
  balaustrada(c, 0, L, H + 0.02, [0.35, p.union(1), p.union(2), L - 0.35], P)
  casa(t, CANTERIA, { y0, y1, H, techo: BLANCA })
  trastos(t, -43.6, 82, H); trastos(t, -43.6, 104, H)
}

const DIEZ: Punto[] = [[-38.8, 68.6], [-17.7, 68.2], [-16.7, 117.6], [-37.8, 118]]
function canteraDiez(t: Taller) {
  const S = lados(DIEZ)[0], y0 = nivel(t, S), y1 = y0 + 5.7, H = y1 + 6.6, K = '#dccfc8', P = '#e4d9d2', c = t.lienzo('cantera', S), L = c.largo, M = L / 2, HOJA = '#a7623c'
  portal(t, S, { y0, y1, p0: 1.5, p1: 1.5, arcos: { n: 5, imposta: y0 + 3.35, col: 0.35, plano: 0.8, muro: K, piedra: P }, toldo: BOTELLA, vuelo: 0.95, puertas: 'tienda', fondo: '#dfe0b8', sillares: true })
  muroAlto(c, y1, H, K)
  c.moldura(0, L, y1 + 0.02, 0.4, 0.34, 0, P).bloque(0, L, H - 1.15, H - 1, 0, 0.16, P).moldura(-0.05, L + 0.2, H + 0.02, 0.62, 0.66, 0, P)
  dentellones(c, 0, L, H - 0.6, P, 0.36)
  const ejes = [0.6, 1.5, 5.25, 8.8, L - 8.8, L - 5.25, L - 1.5, L - 0.6]
  for (const a of ejes) { estriada(c, a, 0.58, y1 + 0.02, H - 1.15, P); c.bloque(a - 0.4, a + 0.4, H - 1.15, H - 0.05, 0, 0.42, P) }
  for (const a of [3.4, 7.05, L - 7.05, L - 3.4]) ventana(t, S, a, 1.15, y1 + 0.05, y1 + 3.45, { piedra: P, hoja: HOJA, jamba: 0.34, friso: 0.6, remate: 'volutas' })
  // Serliana: arco al centro entre columnas y dos luces angostas
  const arco = (e: number) => { const s = new THREE.Shape(); s.moveTo(-0.62 - e, 0).lineTo(-0.62 - e, 3.85).absarc(0, 3.85, 0.62 + e, Math.PI, 0, true).lineTo(0.62 + e, 0).closePath(); return s }
  t.lienzo('vidrio', S).pon(new THREE.ExtrudeGeometry(arco(0), { depth: 0.05, bevelEnabled: false }), '#8a7f63', M, y1 + 0.05, 0.02)
  for (const s of [-1, 1]) { t.lienzo('vidrio', S).bloque(M + s * 1.22 - 0.17, M + s * 1.22 + 0.17, y1 + 0.6, y1 + 3.6, 0, 0.05, '#8a7f63'); c.columna(M + s * 0.86, y1 + 0.05, y1 + 3.85, 0.13, 0.2, P).pilastra(M + s * 1.55, y1 + 0.05, y1 + 3.85, 0.24, P, 0.2).bloque(M + s * 1.2 - 0.5, M + s * 1.2 + 0.5, y1 + 3.85, y1 + 4.1, 0, 0.32, P).bloque(M + s * 0.58 - 0.04, M + s * 0.58 + 0.04, y1, y1 + 3.85, 0.07, 0.13, HOJA) }
  c.bloque(M - 0.62, M + 0.62, y1 + 3.75, y1 + 3.87, 0.07, 0.13, HOJA)
  const aro = new THREE.Shape(); aro.absarc(0, 0, 0.98, 0, Math.PI, false).absarc(0, 0, 0.62, Math.PI, 0, true)
  c.pon(new THREE.ExtrudeGeometry(aro, { depth: 0.26, bevelEnabled: false, curveSegments: 10 }), P, M, y1 + 3.9, 0)
  for (const s of [-1, 1]) c.labra(Talla.hojas, M + s * 1.25 - 0.42, M + s * 1.25 + 0.42, y1 + 4.15, y1 + 5.2, 0.06, P)
  balcon(c, 1.95, 4.75, y1, P, { mensulas: true, flores: true }); balcon(c, 5.65, L - 5.65, y1, P, { mensulas: true, flores: true }); balcon(c, L - 4.75, L - 1.95, y1, P, { mensulas: true, flores: true })
  // Frontón con cartela ovalada y bloque de ático detrás
  const f = new THREE.Shape([[-2.55, 0], [2.55, 0], [0, 1.45]].map(q => new V2(...q as [number, number]))), g = new THREE.Shape([[-2, 0.12], [2, 0.12], [0, 1.2]].map(q => new V2(...q as [number, number])))
  f.holes.push(g); c.pon(new THREE.ExtrudeGeometry(f, { depth: 0.75, bevelEnabled: false }), P, M, H, -0.1).pon(new THREE.ShapeGeometry(g), K, M, H, 0.18)
  c.pon(labrada(new THREE.CylinderGeometry(0.72, 0.72, 0.2, 20).rotateX(Math.PI / 2).scale(1, 1.25, 1), Talla.escudo), P, M, H - 0.42, 0.78)
  for (const s of [-1, 1]) c.labra(Talla.hojas, M + s * 1.05 - 0.42, M + s * 1.05 + 0.42, H - 0.95, H + 0.3, 0.3, P)
  c.bloque(M - 2, M + 2, H, H + 1.75, -1, -0.15, P).bloque(M - 2.1, M + 2.1, H + 1.6, H + 1.78, -1.1, -0.05, P)
  balaustrada(c, 0.05, M - 2, H + 0.02, [0.7, 5.25], P); balaustrada(c, M + 2, L - 0.05, H + 0.02, [L - 5.25, L - 0.7], P)
  for (const a of [0.55, L - 0.55]) c.bloque(a - 0.5, a + 0.5, H + 0.02, H + 1.15, -0.55, -0.02, P)
  casa(t, DIEZ, { y0, y1, H, techo: BLANCA, patios: [[[-33, 88], [-22.6, 87.8], [-22.3, 101], [-32.7, 101.2]]] })
  // Terraza con sombrillas cafés
  for (const [a, b] of [[4, 3.4], [8.4, 4.4], [13, 3.4], [17.4, 4.4]]) t.lienzo('liso', S).pon(new THREE.ConeGeometry(1.45, 0.55, 8), '#8a6245', a, H + 2.45, -b).bloque(a - 0.03, a + 0.03, H, H + 2.3, -b - 0.03, -b + 0.03, '#5a4632')
  trastos(t, -27, 109, H)
}

const OCHO: Punto[] = [[-17.7, 68.2], [-8.1, 68], [-7.2, 117.4], [-16.7, 117.6]]
/** Remate oriente del portal: sillar liso, dos arcos y pretil ciego con gárgolas. */
function remateOriente(t: Taller) {
  const [S, E] = lados(OCHO), y0 = nivel(t, S), y1 = y0 + 5.6, H = y1 + 5.6, K = '#dbcbc1', P = '#e2d4cb', c = t.lienzo('cantera', S), L = c.largo
  const p = portal(t, S, { y0, y1, p0: 0.3, p1: 0.95, arcos: { n: 2, imposta: y0 + 3.1, col: 0.38, plano: 0.95, muro: K, piedra: P }, puertas: 'tienda', vigas: true, fondo: '#a8584a' })
  muroAlto(c, y1, H, K)
  for (const [m, a, b] of [[c, 0, L + 0.2], [t.lienzo('cantera', E), -0.2, 4.25]] as [Lienzo, number, number][]) m.moldura(a, b, y1 + 0.02, 0.28, 0.22, 0, P).moldura(a, b, H + 0.02, 0.4, 0.36, 0, P).bloque(a, b - 0.2, H, H + 0.8, -0.45, 0.02, P)
  mapa(2, i => { ventana(t, S, p.eje(i), 1.2, y1 + 0.02, y1 + 3, { piedra: P, friso: 0.5, remate: 'recta' }); balcon(c, p.eje(i) - 1.2, p.eje(i) + 1.2, y1, P); c.gargola(p.union(i) + 0.5, H - 0.55) })
  const e = t.lienzo('cantera', E)
  arqueria(e, 0.8, 4.2, y0, y1, { n: 1, imposta: y0 + 3.1, pilar: 0.35, muro: K, piedra: P }); e.bloque(0, 0.85, y0 - 3, y1, -0.65, 0.05, K); muroAlto(e, y1, H, K, 0, 4.25)
  ventana(t, E, 2.7, 1.2, y1 + 0.02, y1 + 3, { piedra: P, friso: 0.5, remate: 'recta' }); balcon(e, 1.5, 3.9, y1, P)
  costado(t, E, 4.25, e.largo, y0, y1, H, 11, { muro: K, piedra: P })
  casa(t, OCHO, { y0, y1, H, techo: ROJO, sin: [1] })
  trastos(t, -13, 88, H, undefined, [0, 4.6])
}

export const OBRAS: Obra[] = [
  { id: 'virrey-mendoza', centro: [-218, 41], uso: Uso.cuarto, haz: virrey },
  { id: 'teatro-matamoros', centro: [-222, 17.7], haz: teatro },
  { id: 'matamoros-bajo', centro: [-228, 0], uso: Uso.tienda, haz: portalBajo },
  { id: 'matamoros-cuatro', centro: [-205, -15], uso: Uso.tienda, haz: cuatroBalcones },
  { id: 'matamoros-casona', centro: [-219, -36], haz: casona },
  { id: 'hotel-alameda', centro: [-208, 80], uso: Uso.cuarto, haz: alameda },
  { id: 'hidalgo-prieto', centro: [-181, 85], uso: Uso.tienda, haz: esquinaPrieto },
  { id: 'hidalgo-toldos', centro: [-166, 85], uso: Uso.tienda, haz: casaAlta },
  { id: 'hidalgo-express', centro: [-153, 85], uso: Uso.cuarto, haz: express },
  { id: 'hotel-casino', centro: [-136, 80], uso: Uso.cuarto, haz: casino },
  { id: 'mision-catedral', centro: [-115, 85], uso: Uso.cuarto, haz: mision },
  { id: 'galeana-zaragoza', centro: [-82, 85], haz: esquinaZaragoza },
  { id: 'galeana-copetes', centro: [-61, 85], haz: copetes },
  { id: 'galeana-vecina', centro: [-45, 85], haz: vecina },
  { id: 'cantera-diez', centro: [-28, 85], uso: Uso.tienda, haz: canteraDiez },
  { id: 'galeana-oriente', centro: [-12, 85], haz: remateOriente },
]
