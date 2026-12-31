import * as THREE from 'three'
import { HIERRO } from '../modelo'
import { lados, type Lienzo, nivel, piso, type Punto } from '../palacios'
import { labrada, Talla } from '../talla'
import type { Clase, Obra, Taller } from './taller'

/** Lado sur de la Plaza de Armas y plaza Melchor Ocampo: Palacio de Justicia, Museo Regional, Palacio Municipal, portales Allende y Aldama, Los Juaninos y sus vecinos. */
type Lado = [Punto, Punto]
type XY = [number, number]
const V2 = THREE.Vector2
const ROJO = '#8f6a5f', MADERA = '#6e4030', NEGRO = '#33302e', CAL = '#f3f0ea'
const veces = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }
const forma = (p: XY[]) => new THREE.Shape(p.map(q => new V2(...q)))
const saca = (s: THREE.Shape, depth: number, curveSegments = 7) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments })
const disco = (r: number, d: number, n = 10) => new THREE.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2)

/** Vano real en el muro: `a` es el eje, `y` el piso del vano y `arco` la flecha (la mitad del ancho da medio punto). */
type Hueco = { a: number; w: number; y: number; h: number; arco?: number; /** ménsula de los arcos mixtilíneos */ hombro?: number }
/** Contorno del vano desde su base izquierda hasta la derecha, ensanchado `e`. */
function perfil(v: Hueco, e = 0, n = 8): XY[] {
  const o = v.hombro ?? 0, r = v.w / 2 - o, s = Math.min(v.arco ?? 0, r), x = r + e
  if (!s) return [[-x, 0], [-x, v.h + e], [x, v.h + e], [x, 0]]
  const R = (r * r + s * s) / (2 * s), cy = v.h - R, q = R + e, y0 = cy + Math.sqrt(Math.max(0, q * q - x * x)), t0 = Math.atan2(y0 - cy, -x), t1 = Math.atan2(y0 - cy, x)
  const arco = Array.from({ length: n + 1 }, (_, i): XY => { const t = t0 + (t1 - t0) * i / n; return [Math.cos(t) * q, cy + Math.sin(t) * q] })
  const pie: XY[] = o ? [[-x - o, 0], [-x - o, y0 - 0.75], [-x - o * 0.75, y0 - 0.5], [-x - o * 0.2, y0 - 0.32], [-x, y0 - 0.3]] : [[-x, 0]]
  return [...pie, ...arco, ...pie.map(([u, w]): XY => [-u, w]).reverse()]
}
/** Muro con sus vanos calados. */
function pared(l: Lienzo, a0: number, a1: number, y0: number, y1: number, color: string, huecos: Hueco[], f = 0, grueso = 0.5) {
  const s = forma([[a0, y0], [a1, y0], [a1, y1], [a0, y1]])
  for (const v of huecos) s.holes.push(new THREE.Path(perfil(v).map(([x, y]) => new V2(v.a + x, v.y + y))))
  l.pon(saca(s, grueso), color, 0, 0, f - grueso)
}
/** Marco que rodea el vano, abierto abajo. */
function marco(l: Lienzo, v: Hueco, j: number, color: string, f = 0, sale = 0.12, desde = 0) {
  l.pon(saca(forma([...perfil(v, j + desde), ...perfil(v, desde).reverse()]), sale), color, v.a, v.y, f)
}
type Hoja = { madera?: string; cristal?: string; f?: number; /** alto del tablero de madera de abajo */ tablero?: number; travesanos?: number[] }
/** Cristal y carpintería metidos en el vano. */
function ventana(t: Taller, lado: Lado, v: Hueco, o: Hoja = {}) {
  const c = t.lienzo('liso', lado), f = (o.f ?? 0) - 0.3, h = o.madera ?? MADERA, y1 = v.y + v.h, r = v.w / 2
  t.lienzo('vidrio', lado).bloque(v.a - r, v.a + r, v.y, y1, f - 0.06, f, o.cristal ?? '#49575f')
  for (const x of [-r + 0.05, 0, r - 0.05]) c.bloque(v.a + x - 0.05, v.a + x + 0.05, v.y, y1, f, f + 0.08, h)
  for (const k of o.travesanos ?? [0.3, 0.72]) c.bloque(v.a - r, v.a + r, v.y + v.h * k - 0.05, v.y + v.h * k + 0.05, f, f + 0.07, h)
  if (o.tablero) c.bloque(v.a - r, v.a + r, v.y, v.y + o.tablero, f, f + 0.06, h)
}
/** Puerta de madera entablerada; `lisa` la vuelve cortina metálica. */
function puerta(t: Taller, lado: Lado, v: Hueco, color = '#7a4a2c', lisa = false, f = 0) {
  const c = t.lienzo('cantera', lado), l = t.lienzo('liso', lado), r = v.w / 2
  l.bloque(v.a - r, v.a + r, v.y - 0.3, v.y + v.h, f - 0.38, f - 0.32, color)
  if (lisa) for (let y = v.y + 0.3; y < v.y + v.h - 0.1; y += 0.42) l.pon(new THREE.PlaneGeometry(v.w, 0.05), NEGRO, v.a, y, f - 0.29)
  else c.labra(Talla.puerta, v.a - r, v.a + r, v.y, v.y + v.h, f - 0.3, color)
}
/** Barrote de tres caras sin tapas: de lejos se ve igual y cuesta la mitad. */
const barrote = (l: Lienzo, a: number, y0: number, y1: number, f: number) => l.pon(new THREE.CylinderGeometry(0.019, 0.019, y1 - y0, 3, 1, true), HIERRO, a, (y0 + y1) / 2, f)
function barandal(l: Lienzo, a0: number, a1: number, y0: number, y1: number, f: number, paso: number) {
  const n = Math.max(1, Math.round((a1 - a0) / paso))
  veces(n + 1, i => barrote(l, a0 + (a1 - a0) * i / n, y0, y1, f))
  return l.bloque(a0, a1, y1 - 0.06, y1, f - 0.03, f + 0.03, HIERRO).bloque(a0, a1, y0 + 0.06, y0 + 0.1, f - 0.02, f + 0.02, HIERRO)
}
/** Losa con barandal de hierro; `mensula` agrega el cuerpo moldurado de abajo. */
function balcon(c: Lienzo, a0: number, a1: number, y: number, piedra: string, vuelo = 0.75, lateral: [boolean, boolean] = [true, true], paso = 0.24) {
  c.bloque(a0, a1, y - 0.14, y, 0, vuelo, piedra).bloque(a0 + (lateral[0] ? 0.12 : 0), a1 - (lateral[1] ? 0.12 : 0), y - 0.3, y - 0.14, 0, vuelo * 0.82, piedra).bloque(a0 + (lateral[0] ? 0.3 : 0), a1 - (lateral[1] ? 0.3 : 0), y - 0.5, y - 0.3, 0, vuelo * 0.55, piedra)
  barandal(c, a0 + 0.04, a1 - 0.04, y, y + 1, vuelo - 0.06, paso).bloque(a0, a1, y + 0.5, y + 0.54, vuelo - 0.08, vuelo - 0.04, HIERRO)
  ;[a0 + 0.05, a1 - 0.05].forEach((a, i) => {
    if (!lateral[i]) return
    c.bloque(a - 0.03, a + 0.03, y + 0.94, y + 1, 0, vuelo - 0.03, HIERRO)
    for (let f = 0.16; f < vuelo - 0.1; f += Math.max(0.26, paso * 1.2)) barrote(c, a, y, y + 1, f)
  })
}
/** Balcón que da vuelta a la esquina: `s` termina en ella y `n` empieza ahí. */
function balconEsquina(s: Lienzo, w0: number, n: Lienzo, w1: number, y: number, piedra: string, vuelo = 0.95) {
  balcon(s, s.largo - w0, s.largo + vuelo, y, piedra, vuelo, [true, false])
  balcon(n, -vuelo + 0.06, w1, y - 0.004, piedra, vuelo, [false, true])
}
/** Canal largo de piedra con caño. */
const gargola = (l: Lienzo, a: number, y: number, color: string, largo = 1.5) => l.bloque(a - 0.14, a + 0.14, y - 0.14, y + 0.14, 0, 0.45, color).pon(new THREE.CylinderGeometry(0.07, 0.1, largo, 6).rotateX(Math.PI / 2 + 0.1), color, a, y, largo / 2 + 0.3)
/** Copa de piedra torneada sobre su dado. */
function copa(l: Lienzo, a: number, y: number, h: number, color: string, f = -0.25) {
  l.bloque(a - h * 0.15, a + h * 0.15, y, y + h * 0.14, f - h * 0.15, f + h * 0.15, color)
  l.pon(new THREE.LatheGeometry(([[0.1, 0.14], [0.06, 0.24], [0.17, 0.4], [0.2, 0.55], [0.14, 0.7], [0.17, 0.74], [0.07, 0.86], [0.03, 1]] as XY[]).map(p => new V2(p[0] * h, p[1] * h)), 7), color, a, y, f)
}
/** Balaustres entre dos puntos, con su pasamanos. */
function balaustres(l: Lienzo, a0: number, a1: number, y: number, h: number, color: string, f = -0.22, paso = 0.34) {
  const n = Math.max(1, Math.round((a1 - a0) / paso)), w = (a1 - a0) / n
  l.bloque(a0, a1, y + h - 0.17, y + h, f - 0.18, f + 0.18, color).bloque(a0, a1, y, y + 0.12, f - 0.17, f + 0.17, color)
  veces(n, i => l.pon(new THREE.LatheGeometry([[0.07, 0], [0.11, 0.32], [0.05, 1]].map(p => new V2(p[0], p[1] * (h - 0.29))), 5), color, a0 + (i + 0.5) * w, y + 0.12, f))
}
/** Pilastra almohadillada, hilada por hilada. */
function sillares(l: Lienzo, a0: number, a1: number, y0: number, y1: number, paso: number, color: string, f = 0, sale = 0.1) {
  const n = Math.round((y1 - y0) / paso), h = (y1 - y0) / n
  veces(n, i => l.bloque(a0, a1, y0 + i * h + 0.05, y0 + (i + 1) * h, f, f + sale, color))
}
/** Anillo de medio punto. */
const aro = (l: Lienzo, a: number, y: number, r0: number, r1: number, sale: number, color: string, f = 0) => l.pon(saca(new THREE.Shape().absarc(0, 0, r1, 0, Math.PI, false).absarc(0, 0, r0, Math.PI, 0, true) as THREE.Shape, sale, 6), color, a, y, f)
const farol = (l: Lienzo, a: number, y: number) => {
  l.bloque(a - 0.025, a + 0.025, y + 0.32, y + 0.37, 0, 0.8, HIERRO).bloque(a - 0.02, a + 0.02, y - 0.2, y + 0.35, 0.02, 0.06, HIERRO)
  l.pon(new THREE.CylinderGeometry(0.2, 0.11, 0.5, 6), '#e9d9b0', a, y - 0.05, 0.75).pon(new THREE.ConeGeometry(0.24, 0.2, 6), HIERRO, a, y + 0.3, 0.75)
}

/** Muros sin fachada, pretil hacia los patios y azotea. `sin` son los lados que ya llevan la suya. */
function volumen(t: Taller, contorno: Punto[], o: { y0: number; y1: number; color: string; clase?: Clase; techo?: string; pretil?: number; patios?: Punto[][]; corona?: string }, sin: number[] = []) {
  const k = o.clase ?? 'cantera', y2 = o.y1 + (o.pretil ?? 0.8)
  lados(contorno).forEach((l, i) => {
    if (sin.includes(i)) return
    const m = t.lienzo(k, l as Lado)
    m.bloque(0, m.largo, o.y0 - 3, y2, -0.4, 0, o.color).bloque(0, m.largo, y2, y2 + 0.14, -0.46, 0.04, o.corona ?? o.color)
  })
  for (const r of o.patios ?? []) for (const l of lados(r, true)) { const m = t.lienzo(k, l as Lado); m.bloque(-0.35, m.largo + 0.35, o.y1 - 0.3, y2, -0.35, 0, o.color) }
  t.losa('liso', contorno, o.y1, o.techo ?? ROJO, o.patios)
}

type Portico = { a0: number; a1: number; y0: number; y1: number; fondo: number; muro: string; vanos?: Hueco[]; reja?: boolean; vigas?: string; marco?: string }
/** Interior de un portal: piso, techo con vigas y el muro del fondo con sus puertas. */
function portico(t: Taller, lado: Lado, o: Portico) {
  const c = t.lienzo('cantera', lado), l = t.lienzo('liso', lado), d = o.fondo
  c.bloque(o.a0, o.a1, o.y0 - 2, o.y0 + 0.08, -d, -0.02, '#b9a89c')
  l.bloque(o.a0, o.a1, o.y1 - 0.15, o.y1, -d, -0.5, '#f1ece2').bloque(o.a0, o.a1, o.y0, o.y1, -d - 0.3, -d, o.muro)
  const n = Math.round((o.a1 - o.a0) / 1.9)
  veces(n, i => l.bloque(o.a0 + (i + 0.5) * (o.a1 - o.a0) / n - 0.11, o.a0 + (i + 0.5) * (o.a1 - o.a0) / n + 0.11, o.y1 - 0.42, o.y1 - 0.15, -d, -0.5, o.vigas ?? '#4a3226'))
  for (const v of o.vanos ?? []) {
    c.bloque(v.a - v.w / 2, v.a + v.w / 2, v.y, v.y + v.h, -d, -d + 0.04, '#3d302b')
    marco(c, v, 0.26, o.marco ?? '#c4ad9a', -d, 0.12)
    if (o.reja) barandal(c, v.a - v.w / 2, v.a + v.w / 2, v.y, v.y + v.h - (v.arco ?? 0) * 0.5, -d + 0.09, 0.5)
  }
}

/** Letras de molde de cinco por siete para la inscripción que el edificio lleva en el friso. Cada renglón es un número de cinco bits. */
const MOLDE: Record<string, number[]> = {
  P: [30, 17, 17, 30, 16, 16, 16], A: [14, 17, 17, 31, 17, 17, 17], L: [16, 16, 16, 16, 16, 16, 31], C: [15, 16, 16, 16, 16, 16, 15], I: [4, 4, 4, 4, 4, 4, 4], O: [14, 17, 17, 17, 17, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31], J: [1, 1, 1, 1, 1, 17, 14], U: [17, 17, 17, 17, 17, 17, 14], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
}
function letrero(l: Lienzo, texto: string, a: number, y: number, h: number, color: string, f: number) {
  const u = h / 7, w = u * 6.6, x0 = a - texto.length * w / 2
  ;[...texto].forEach((k, i) => {
    const m = MOLDE[k]
    if (m) for (let c = 0; c < 5; c++) for (let r = 0; r < 7;) {
      let n = 0
      while (r + n < 7 && m[r + n] >> (4 - c) & 1) n++
      if (n) l.pon(new THREE.PlaneGeometry(u, n * u), color, x0 + i * w + (c + 0.5) * u, y + (7 - r - n / 2) * u, f + 0.04)
      r += n || 1
    }
  })
}

/** Arcos de medio punto o rebajados sobre columnas, abiertos hasta el suelo. */
function arqueria(t: Taller, lado: Lado, o: { a0: number; a1: number; n: number; y0: number; y1: number; imposta: number; muro: string; clase?: Clase; piedra: string; col?: number; ry?: number; dovela?: number; grueso?: number; /** sin arquivolta ni molduras, para lo que casi no se ve */ sobria?: boolean; curva?: number; /** anillo cerrado: la columna de la esquina la pone el lado siguiente */ anillo?: boolean }) {
  const l = t.lienzo(o.clase ?? 'cantera', lado), c = t.lienzo('cantera', lado), w = (o.a1 - o.a0) / o.n, e = o.col ?? 0.3, r = w / 2 - e * 0.85, ry = o.ry ?? r, g = o.grueso ?? 0.6, d = o.dovela ?? 0.38, s = new THREE.Shape()
  s.moveTo(o.a0, o.imposta)
  veces(o.n, i => s.lineTo(o.a0 + (i + 0.5) * w - r, o.imposta).absellipse(o.a0 + (i + 0.5) * w, o.imposta, r, ry, Math.PI, 0, true, 0))
  s.lineTo(o.a1, o.imposta).lineTo(o.a1, o.y1).lineTo(o.a0, o.y1).closePath()
  l.pon(saca(s, g, o.curva), o.muro, 0, 0, -g)
  if (!o.sobria) veces(o.n, i => {
    const aro = new THREE.Shape()
    aro.absellipse(0, 0, Math.min(r + d, w / 2 - 0.01), ry + d, 0, Math.PI, false, 0).absellipse(0, 0, r, ry, Math.PI, 0, true, 0)
    c.pon(saca(aro, 0.08, o.curva), o.piedra, o.a0 + (i + 0.5) * w, o.imposta, 0)
  })
  veces(o.anillo ? o.n : o.n + 1, i => {
    const a = o.a0 + i * w, f = -g / 2, h = o.imposta
    c.bloque(a - e * 1.3, a + e * 1.3, o.y0 - 2, o.y0 + 0.45, f - e * 1.3, f + e * 1.3, o.piedra)
    c.pon(new THREE.CylinderGeometry(e * 0.84, e, h - o.y0 - 0.75, 8, 1, true), o.piedra, a, (h + o.y0 + 0.15) / 2, f)
    if (!o.sobria) c.pon(new THREE.CylinderGeometry(e * 1.25, e * 0.86, 0.16, 8), o.piedra, a, h - 0.24, f)
    c.bloque(a - e * 1.35, a + e * 1.35, h - 0.17, h, -g - 0.03, 0.1, o.piedra)
  })
  return w
}

type Claustro = { y1: number; piso: number; n: [number, number]; muro: string; piedra: string; fondo?: number }
/** Patio de dos pisos con corredores de arcos. `n` son los arcos de los lados pares y nones del contorno. */
function claustro(t: Taller, anillo: Punto[], o: Claustro) {
  const y0 = nivel(anillo, t.suelo), d = o.fondo ?? 3, E = y0 + o.piso
  piso(t.cantera, anillo, y0, '#b9a89c')
  lados(anillo, true).forEach((q, i) => {
    const lado = q as Lado, c = t.lienzo('cantera', lado), l = t.lienzo('liso', lado), L = c.largo, n = o.n[i % 2], w = L / n, r = w / 2 - 0.25
    if (o.piso) arqueria(t, lado, { a0: 0, a1: L, n, y0, y1: E, imposta: Math.min(E - r - 0.6, y0 + 2.9), muro: o.piedra, piedra: o.piedra, sobria: true, curva: 4, anillo: true })
    arqueria(t, lado, { a0: 0, a1: L, n, y0: E, y1: o.y1, imposta: Math.min(o.y1 - r - 0.9, E + 3.3), muro: o.piedra, piedra: o.piedra, col: 0.25, dovela: 0.24, grueso: 0.5, curva: 4, anillo: true })
    for (const y of o.piso ? [y0, E] : [E]) {
      l.bloque(-d, L + d, y, y === E ? o.y1 - 0.1 : E - 0.2, -d - 0.25, -d, o.muro)
      for (let k = 0; k < n; k++) if (k % 2 || n < 4) l.bloque((k + 0.5) * w - 0.6, (k + 0.5) * w + 0.6, y, y + 2.7, -d, -d + 0.05, MADERA)
    }
    c.bloque(-d, L + d, y0 - 1.5, y0 + 0.06, -d, 0.08, '#b9a89c').moldura(0, L, o.y1 + 0.1, 0.35, 0.3, 0, o.piedra)
    if (o.piso) barandal(c.bloque(-d, L + d, E - 0.2, E + 0.06, -d, -0.1, '#b9a89c').moldura(0, L, E + 0.05, 0.3, 0.2, 0, o.piedra), 0, L, E + 0.05, E + 0.95, -0.12, 0.8)
  })
}

// ---------------------------------------------------------------- Palacio de Justicia
const JUSTICIA: Punto[] = [[-162.1, -58.7], [-192.6, -58.4], [-193.5, -94.8], [-156.6, -95.5], [-156.4, -85.8], [-162.9, -85.7]]
const PATIO_JUSTICIA: Punto[] = [[-171.6, -83.6], [-181.8, -83.4], [-181.5, -70.5], [-171.4, -70.7]]
const K = '#d3b5a2', M = '#dcc3b1', S = '#a98c7c', ORO = '#f0c850'

/** Pareja de medias columnas almohadilladas de los pabellones, con capitel. */
function apilastrado(l: Lienzo, a: number, y0: number, y1: number, f: number) {
  sillares(l, a - 0.52, a + 0.52, y0, y1 - 0.65, 0.52, K, f, 0.16)
  l.bloque(a - 0.5, a + 0.5, y1 - 0.65, y1 - 0.15, f, f + 0.2, M).labra(Talla.hojas, a - 0.48, a + 0.48, y1 - 0.62, y1 - 0.18, f + 0.215, M, 2).bloque(a - 0.62, a + 0.62, y1 - 0.15, y1, f, f + 0.3, M)
}
/** Frontón curvo con talla sobre la ventana rectangular de los pabellones. */
function copete(l: Lienzo, a: number, y: number, w: number, f: number) {
  const s = new THREE.Shape(), r = w / 2
  s.moveTo(-r, 0).lineTo(-r, 0.2).lineTo(-r * 0.55, 0.2).quadraticCurveTo(-r * 0.4, 0.62, 0, 0.62).quadraticCurveTo(r * 0.4, 0.62, r * 0.55, 0.2).lineTo(r, 0.2).lineTo(r, 0).closePath()
  l.pon(saca(s, 0.42), M, a, y, f).bloque(a - r * 0.8, a + r * 0.8, y - 0.36, y, f, f + 0.12, K)
  for (const s of [-1, 1]) l.pon(new THREE.TorusGeometry(0.2, 0.075, 4, 7), M, a + s * r * 0.62, y + 0.42, f + 0.2).pon(new THREE.SphereGeometry(0.17, 7, 5).scale(1.6, 0.8, 0.8), M, a + s * r * 0.33, y + 0.8, f + 0.2)
  l.pon(new THREE.SphereGeometry(0.3, 8, 6).scale(1, 1.25, 0.6), M, a, y + 1, f + 0.2).pon(new THREE.ConeGeometry(0.16, 0.3, 6), M, a, y + 1.45, f + 0.2)
  l.labra(Talla.friso, a - r * 0.5, a + r * 0.5, y + 0.05, y + 0.45, f + 0.435, M, 2)
}
/** Ventana de medio punto con las tres arquivoltas y la clave que se repiten en el palacio y su anexo. */
function ventanal(t: Taller, lado: Lado, a: number, y: number, w: number, h: number, colores: [string, string], tablero = 0.95) {
  const l = t.lienzo('cantera', lado), v = { a, w, y, h, arco: w / 2 }, i = y + h - w / 2, [k, m] = colores, r = w / 2
  ventana(t, lado, v, { tablero, travesanos: [0.68], madera: '#7a4a35' })
  l.labra(Talla.tablero, a - r + 0.06, a + r - 0.06, y + 0.06, y + tablero, -0.22, '#5a3a2c')
  marco(l, v, 0.16, m, 0, 0.1)
  aro(l, a, i, r + 0.19, r + 0.45, 0.16, m); aro(l, a, i, r + 0.5, r + 0.76, 0.22, m)
  // Dovelas de la arquivolta exterior
  veces(3, q => { const g = Math.PI * (q + 1) / 4, R = r + 0.63; l.pon(new THREE.BoxGeometry(0.27, 0.3, 0.05).rotateZ(g), k, a + Math.cos(g) * R, i + Math.sin(g) * R, 0.23) })
  l.pon(labrada(new THREE.BoxGeometry(0.42, 0.7, 0.34), Talla.hojas), m, a, i + r + 0.62, 0.2).bloque(a - 0.3, a + 0.3, i + r + 0.95, i + r + 1.07, 0, 0.42, m)
}

function justicia(t: Taller) {
  const [norte, oeste] = lados(JUSTICIA) as Lado[], l = t.lienzo('cantera', norte), o = t.lienzo('cantera', oeste), b = t.suelo(-177, -57.5) + 0.12
  const E = b + 6, H = b + 12.9, T = H + 1.15, P = 5.95, L = l.largo, C = L / 2, bahia = (L - 2 * P) / 5, d = 4.4
  const ejes = [0, 1, 2, 3, 4].map(i => P + (i + 0.5) * bahia)
  // Cuerpo central: cinco arcos mixtilíneos y cinco ventanales
  const arcos = ejes.map((a): Hueco => ({ a, w: bahia - 0.85, y: b, h: 5, arco: 0.95, hombro: 0.26 })), altas = ejes.map((a): Hueco => ({ a, w: 1.56, y: E + 0.2, h: 4.12, arco: 0.78 }))
  pared(l, P - 0.1, L - P + 0.1, b - 3, H, K, [...arcos, ...altas])
  for (const v of arcos) marco(l, v, 0.13, M, 0, 0.06)
  ejes.forEach((a, i) => ventanal(t, norte, a, E + 0.2, 1.56, 4.12, [K, M]))
  for (let i = 0; i <= 5; i++) {
    const a = P + i * bahia, medio = i > 0 && i < 5
    if (!medio) continue
    l.bloque(a - 0.34, a + 0.34, b - 2, b + 0.75, 0, 0.26, S).bloque(a - 0.27, a + 0.27, b + 0.75, b + 3.7, 0, 0.16, K).labra(Talla.tablero, a - 0.23, a + 0.23, b + 0.9, b + 3.3, 0.175, M)
    l.bloque(a - 0.36, a + 0.36, b + 3.6, b + 3.95, 0, 0.26, M).bloque(a - 0.22, a + 0.22, b + 3.95, E - 0.75, 0, 0.12, M)
    // Medallón sobre cada pilar, roseta entre arquivoltas y tablero entre ventanas
    l.pon(labrada(new THREE.CylinderGeometry(0.42, 0.34, 0.34, 9).scale(1, 1, 1.25).rotateX(Math.PI / 2), Talla.hojas), M, a, E - 0.35, 0.17).pon(new THREE.SphereGeometry(0.22, 8, 5).scale(1, 1.3, 0.6), S, a, E - 0.35, 0.34)
    l.pon(disco(0.24, 0.12), M, a, E + 5.25, 0.06).pon(disco(0.13, 0.18, 7), S, a, E + 5.25, 0.09)
    l.bloque(a - 0.42, a + 0.42, E + 1.05, E + 2.75, 0, 0.09, M).bloque(a - 0.34, a + 0.34, E + 1.15, E + 2.65, 0.09, 0.11, K)
  }
  // Pabellones de los extremos, algo salidos
  for (const s of [0, 1]) {
    const x0 = s ? L - P : 0, x1 = s ? L : P, a = (x0 + x1) / 2, f = 0.38, arco: Hueco = { a, w: 3.15, y: b, h: 4.8, arco: 0.85, hombro: 0.16 }, v: Hueco = { a, w: 1.8, y: E + 1, h: 2.75 }
    pared(l, x0, x1, b - 3, H, K, [arco, v], f, 0.9)
    marco(l, arco, 0.62, M, f, 0.07)
    veces(7, i => { const x = (i - 3) * 0.5; l.bloque(a + x - 0.015, a + x + 0.015, b + 4.85 - Math.abs(i - 3) * 0.12, b + 5.4, f + 0.07, f + 0.085, S) })
    for (const x of [x0 + 0.62, x1 - 0.62]) {
      sillares(l, x - 0.6, x + 0.6, b + 0.7, E - 1.55, 0.55, K, f, 0.13)
      l.bloque(x - 0.72, x + 0.72, b - 2, b + 0.7, f, f + 0.26, S).bloque(x - 0.66, x + 0.66, E - 1.55, E - 0.95, f, f + 0.22, M)
      for (const q of [-0.32, 0.32]) l.pon(disco(0.13, 0.1, 7), S, x + q, E - 1.25, f + 0.24)
      l.pon(disco(0.52, 0.34), M, x, E - 0.32, f + 0.24).pon(disco(0.3, 0.42), S, x, E - 0.32, f + 0.24).pon(disco(0.17, 0.5, 7), M, x, E - 0.32, f + 0.24)
      apilastrado(l, x, E + 0.1, H - 1.3, f)
    }
    ventana(t, norte, v, { f, travesanos: [0.66], madera: '#7a4a35' })
    marco(l, v, 0.24, M, f, 0.12)
    balaustres(l, a - 1, a + 1, E + 0.22, 0.78, M, f + 0.12, 0.26)
    copete(l, a, E + 4.2, 3, f)
    farol(l, s ? x1 - 0.62 : x0 + 0.62, b + 3.5)
  }
  // Molduras corridas, quebradas en los pabellones
  const corre = (y: number, alto: number, sale: number, k = M) => { l.moldura(P, L - P, y, alto, sale, 0, k); for (const x of [0, L - P]) l.moldura(x - (x ? 0.12 : 0.3), x + P + (x ? 0.3 : 0.12), y + 0.004, alto, sale, 0.38, k) }
  corre(E + 0.08, 0.42, 0.42); corre(H - 1.24, 0.26, 0.18); corre(H + 0.12, 0.75, 0.85)
  letrero(t.lienzo('liso', norte), 'PALACIO DE JUSTICIA', C, H - 1.14, 0.46, ORO, 0.02)
  // Balaustrada con copas pareadas sobre los pabellones
  const dado = (a: number, w: number, f = 0) => l.bloque(a - w / 2, a + w / 2, H + 0.1, T + 0.08, f - 0.5, f + 0.06, K).bloque(a - w / 2 - 0.08, a + w / 2 + 0.08, T + 0.08, T + 0.2, f - 0.56, f + 0.14, M)
  for (const s of [-1, 1]) {
    for (const x of [15.1, 9.85]) { dado(C + s * (x - 0.35), 1.45, 0.3); for (const q of [-0.38, 0.38]) copa(l, C + s * (x - 0.35) + q, T + 0.2, 1.75, M, 0.1) }
    dado(C + s * 5.55, 0.95); copa(l, C + s * 5.55, T + 0.2, 1.75, M, -0.2)
    const [p, q] = [C + s * 6.05, C + s * 8.75].sort((x, y) => x - y)
    balaustres(l, p, q, H + 0.1, 1.05, M)
    const [u, v] = [C + s * 10.2, C + s * 14.05].sort((x, y) => x - y)
    l.bloque(u, v, H + 0.1, T, -0.2, 0.3, K).bloque(u, v, T, T + 0.12, -0.26, 0.38, M)
  }
  // Remate central: medallón entre roleos bajo un frontón de medio punto
  l.bloque(C - 5.1, C + 5.1, H + 0.1, H + 0.75, -0.7, 0.02, K).bloque(C - 3.9, C + 3.9, H + 0.75, H + 1.2, -0.7, 0, K)
  const r = new THREE.Shape()
  r.moveTo(-3.1, 0).quadraticCurveTo(-2.1, 0.15, -1.95, 1).lineTo(-1.9, 2.1).lineTo(1.9, 2.1).lineTo(1.95, 1).quadraticCurveTo(2.1, 0.15, 3.1, 0).closePath()
  l.pon(saca(r, 0.8), K, C, H + 1.2, -0.72)
  l.pon(saca(new THREE.Shape().moveTo(1.9, 0).absarc(0, 0, 1.9, 0, Math.PI, false).closePath() as THREE.Shape, 0.8, 16), K, C, H + 3.3, -0.72)
  aro(l, C, H + 3.3, 1.72, 2.12, 1.1, M, -0.8)
  for (const s of [-1, 1]) {
    l.bloque(C + s * 2.05 - 0.42, C + s * 2.05 + 0.42, H + 3.05, H + 3.4, -0.85, 0.35, M).bloque(C + s * 2 - 0.3, C + s * 2 + 0.3, H + 2.75, H + 3.05, -0.75, 0.2, M)
    l.pon(new THREE.ConeGeometry(0.2, 0.55, 6), M, C + s * 2.25, H + 3.65, 0)
    l.pon(disco(0.4, 0.95), M, C + s * 2.2, H + 1.72, -0.28).pon(disco(0.2, 1.05, 10), S, C + s * 2.2, H + 1.72, -0.28).pon(disco(0.44, 0.9), M, C + s * 4.75, H + 1.05, -0.3).pon(disco(0.22, 1, 10), S, C + s * 4.75, H + 1.05, -0.3)
  }
  l.pon(disco(1.3, 0.16, 18), M, C, H + 2.95, 0.12).pon(disco(1.12, 0.2, 18), S, C, H + 2.95, 0.12).labra(Talla.escudo, C - 0.72, C + 0.72, H + 2.15, H + 3.75, 0.24, M)
  l.pon(new THREE.SphereGeometry(0.34, 8, 6).scale(1, 1.4, 0.7), M, C, H + 5.75, -0.2).pon(new THREE.CylinderGeometry(0.05, 0.08, 7.5, 6), HIERRO, C, H + 8.5, -1.1)
  // Portal
  const fondo: Hueco[] = ejes.map((a, i) => i === 2 ? { a, w: 2.2, y: b, h: 3.6, arco: 0.8 } : { a, w: 1.25, y: b + 0.85, h: 2.7, arco: 0.35 })
  portico(t, norte, { a0: 0.4, a1: L - 0.4, y0: b, y1: E - 0.5, fondo: d, muro: '#dcc6b4', vanos: [...fondo, ...[P / 2, L - P / 2].map((a): Hueco => ({ a, w: 1.4, y: b + 0.85, h: 2.7, arco: 0.35 }))], reja: true })

  // Costado de Abasolo: esquina, ventanas y portada con medias columnas
  const W = o.largo, c = 21.2, lat = [8.3, 12, 15.8, 26.5, 30.1, 33.6]
  const bajas = [...lat.map((a): Hueco => ({ a, w: 1.25, y: b + 1.2, h: 2.5, arco: 0.2 })), { a: c, w: 2.1, y: b, h: 3.7, arco: 0.35 }]
  const arribas = [...lat.map((a): Hueco => ({ a, w: 1.25, y: E + 0.55, h: 3.2, arco: 0.2 })), { a: c, w: 1.3, y: E + 0.35, h: 3.5, arco: 0.65 }]
  const cruza: Hueco = { a: 2.95, w: 2.9, y: b, h: 4.4, arco: 0.8, hombro: 0.14 }, vista: Hueco = { a: 2.95, w: 1.5, y: E + 1, h: 2.75 }
  pared(o, 0, W, b - 3, H, K, [...bajas, ...arribas, cruza, vista])
  marco(o, cruza, 0.55, M, 0, 0.07)
  ventana(t, oeste, vista, { travesanos: [0.66], madera: '#7a4a35' }); marco(o, vista, 0.24, M); balaustres(o, 2, 3.9, E + 0.22, 0.78, M, 0.14, 0.36); copete(o, 2.95, E + 4.2, 2.6, 0)
  for (const x of [0.6, 5.35, W - 0.6]) { sillares(o, x - 0.55, x + 0.55, b + 0.7, E - 0.8, 0.55, K, 0, 0.12); o.bloque(x - 0.66, x + 0.66, b - 3, b + 0.7, 0, 0.24, S); apilastrado(o, x, E + 0.1, H - 1.3, 0) }
  o.bloque(5.9, W - 1.2, b - 3, b + 0.8, 0, 0.14, S).bloque(c - 1.05, c + 1.05, b - 3, b, 0.14, 0.3, S)
  for (const v of bajas.slice(0, -1)) { ventana(t, oeste, v); marco(o, v, 0.24, M); barandal(o, v.a - 0.6, v.a + 0.6, v.y, v.y + 2.45, -0.05, 0.6) }
  for (const v of arribas) { ventana(t, oeste, v, { madera: '#8a6a48' }); marco(o, v, 0.24, M); o.moldura(v.a - 1.05, v.a + 1.05, v.y + v.h + 0.65, 0.26, 0.35, 0, M); balcon(o, v.a - (v.a === c ? 1.7 : 1.15), v.a + (v.a === c ? 1.7 : 1.15), v.y - 0.02, M, v.a === c ? 0.95 : 0.6, [true, true], v.a === c ? 0.24 : 0.4) }
  puerta(t, oeste, bajas[bajas.length - 1]); marco(o, bajas[bajas.length - 1], 0.3, M)
  for (const s of [-1, 1]) {
    o.bloque(c + s * 2.75 - 0.5, c + s * 2.75 + 0.5, b - 3, b + 1.5, 0, 0.42, S)
    o.pon(labrada(new THREE.CylinderGeometry(0.4, 0.44, H - b - 4.2, 12, 1, true, -Math.PI / 2, Math.PI), Talla.estrias, 9, 1), M, c + s * 2.75, (H + b - 1.2) / 2, 0.02)
    o.bloque(c + s * 2.75 - 0.52, c + s * 2.75 + 0.52, H - 2.7, H - 2, 0, 0.6, M).labra(Talla.hojas, c + s * 2.75 - 0.5, c + s * 2.75 + 0.5, H - 2.65, H - 2.15, 0.615, M, 2).bloque(c + s * 2.75 - 0.6, c + s * 2.75 + 0.6, H - 2, T + 0.1, 0, 0.45, K)
    o.pon(new THREE.SphereGeometry(0.32, 9, 7), M, c + s * 2.75, T + 0.6, 0.1)
    farol(o, c + s * 1.75, b + 3.3)
  }
  o.labra(Talla.escudo, c - 0.5, c + 0.5, b + 4.2, b + 5.1, 0.03, M)
  o.moldura(0, W, E + 0.08, 0.35, 0.3, 0, M).moldura(0, W, H - 1.24, 0.26, 0.18, 0, M).moldura(-0.8, W, H + 0.12, 0.7, 0.75, 0, M)
  balaustres(o, 1.6, c - 3.4, H + 0.1, 1.05, M, -0.22, 0.8); balaustres(o, c + 3.4, W - 1.3, H + 0.1, 1.05, M, -0.22, 0.8)
  for (const a of [0.8, W - 0.7]) o.bloque(a - 0.7, a + 0.7, H + 0.1, T + 0.12, -0.5, 0.06, K)
  copa(o, W - 0.7, T + 0.12, 1.6, M)
  o.bloque(c - 3.4, c + 3.4, H + 0.1, T, -0.5, 0, K).bloque(c - 1.5, c + 1.5, T, T + 0.7, -0.45, 0, K).pon(disco(0.95, 0.4, 16).scale(0.85, 1.1, 1), M, c, T + 1.1, -0.1).pon(disco(0.7, 0.5, 14).scale(0.85, 1.1, 1), S, c, T + 1.1, -0.1)
  for (const s of [-1, 1]) o.pon(disco(0.36, 0.4), M, c + s * 1.4, T + 0.36, -0.1)

  // El resto del cuerpo, con el patio de arcos
  volumen(t, JUSTICIA, { y0: b, y1: H - 0.1, color: K, patios: [PATIO_JUSTICIA] }, [0, 1])
  claustro(t, PATIO_JUSTICIA, { y1: H - 0.1, piso: 5.6, n: [3, 3], muro: '#e9d9c4', piedra: M })
}

/** Anexo de cantera gris: tres arcos y tres ventanales, con el mismo lenguaje del palacio. */
const ANEXO: Punto[] = [[-147.2, -58.9], [-162.1, -58.7], [-162.9, -85.7], [-156.4, -85.8], [-156.6, -95.5], [-148, -95.6]]
function anexo(t: Taller) {
  const norte = lados(ANEXO)[0] as Lado, l = t.lienzo('cantera', norte), b = t.suelo(-155, -57.5) + 0.1, E = b + 6, H = b + 12.7, T = H + 1.05, L = l.largo, G = '#bdb3a9', C = '#cfc6bc', D = '#988d84'
  const w = (L - 1.3) / 3, ejes = [0, 1, 2].map(i => 0.65 + (i + 0.5) * w), arcos = ejes.map((a): Hueco => ({ a, w: w - 1.3, y: b, h: 4.9, arco: (w - 1.3) / 2 })), altas = ejes.map((a): Hueco => ({ a, w: 1.6, y: E + 0.2, h: 4.4, arco: 0.8 }))
  pared(l, 0, L, b - 3, H, G, [...arcos, ...altas])
  for (const v of arcos) { marco(l, v, 0.24, C, 0, 0.1); marco(l, v, 0.24, G, 0, 0.05, 0.24) }
  for (const a of ejes) { ventanal(t, norte, a, E + 0.2, 1.6, 4.4, [G, C], 0.5); balcon(l, a - 1.05, a + 1.05, E + 0.16, C, 0.45); for (const s of [-1, 1]) l.pon(new THREE.CylinderGeometry(0.12, 0.14, 3.25, 8), C, a + s * 1.12, E + 2.02, 0.14).bloque(a + s * 1.12 - 0.2, a + s * 1.12 + 0.2, E + 3.64, E + 3.84, 0, 0.36, C) }
  for (let i = 0; i <= 3; i++) {
    const a = Math.min(L - 0.4, Math.max(0.4, 0.65 + i * w))
    l.bloque(a - 0.4, a + 0.4, b - 3, b + 0.7, 0, 0.2, D).bloque(a - 0.33, a + 0.33, b + 0.7, E - 0.5, 0, 0.12, C)
    if (i % 3 === 0) l.pilastra(a, E + 0.1, H - 1.2, 0.6, C, 0.16)
    else l.pon(disco(0.22, 0.12), C, a, E + 4.6, 0.06).bloque(a - 0.35, a + 0.35, E + 1, E + 2.6, 0, 0.08, C)
  }
  l.moldura(0, L, E + 0.06, 0.4, 0.36, 0, C).moldura(0, L, H - 0.95, 0.28, 0.18, 0, C).moldura(0, L, H + 0.1, 0.7, 0.75, 0, C)
  const dados = [0.75, 4.4, L - 4.4]
  for (const a of dados) { const q = a < 1 ? 0.7 : 0.42; l.bloque(a - q, a + q, H + 0.08, T + 0.1, -0.5, 0.05, G).bloque(a - q - 0.07, a + q + 0.07, T + 0.1, T + 0.2, -0.55, 0.12, C) }
  for (const a of [0.42, 1.08, 4.4, L - 4.4]) copa(l, a, T + 0.2, 1.7, C)
  balaustres(l, 1.45, 3.98, H + 0.08, 1, C); balaustres(l, L - 3.98, L, H + 0.08, 1, C)
  l.bloque(4.82, L - 4.82, H + 0.08, T, -0.45, 0, G).pon(saca(new THREE.Shape().moveTo(1.1, 0).absarc(0, 0, 1.1, 0, Math.PI, false).closePath() as THREE.Shape, 0.4), G, L / 2, T, -0.42)
  aro(l, L / 2, T, 0.95, 1.2, 0.5, C, -0.46)
  portico(t, norte, { a0: 0.3, a1: L, y0: b, y1: E - 0.5, fondo: 4.4, muro: '#e6dccd', vanos: ejes.map((a, i) => ({ a, w: i === 1 ? 2 : 1.4, y: b, h: 3.2 })) })
  volumen(t, ANEXO, { y0: b, y1: H - 0.1, color: G }, [0])
}

// ---------------------------------------------------------------- Museo Regional Michoacano
const REGIONAL: Punto[] = [[-231, -95.6], [-220.4, -95.9], [-220.3, -88.9], [-213.5, -89], [-213.7, -96], [-202, -96.1], [-201.4, -60.1], [-230.3, -59.6]]
const PATIO_REGIONAL: Punto[] = [[-211, -69.6], [-211.2, -78.5], [-220.8, -78.3], [-220.7, -69.5]]
/** Guardapolvo: losa de piedra muy salida, en tres hiladas. `m` es lo que remete cada hilada; 'x' deja ese extremo a inglete con el otro lado de la esquina. */
function guardapolvo(l: Lienzo, a0: number, a1: number, y: number, color: string, vuelo = 1, m: [number | 'x', number | 'x'] = [0.18, 0.18]) {
  ;[[0.45, -0.3, -0.16], [0.75, -0.16, 0], [1, 0, 0.13]].forEach(([k, u, v], i) => {
    const e = (q: number | 'x') => q === 'x' ? vuelo * (1 - k) : q * (2 - i)
    l.bloque(a0 + e(m[0]), a1 - e(m[1]), y + u, y + v, 0, vuelo * k, color)
  })
}
/** Marco doble de cantera con orejas. */
function molduras(l: Lienzo, v: Hueco, color: string, j = 0.22) { marco(l, v, j, color, 0, 0.1); marco(l, v, j * 0.8, color, 0, 0.17, j) }

function regional(t: Taller) {
  const ls = lados(REGIONAL) as Lado[], oriente = ls[5], norte = ls[6], s = t.lienzo('cantera', oriente), l = t.lienzo('cantera', norte), b = t.suelo(-205, -58.5) + 0.08, E = b + 5.1, H = b + 9.5, T = H + 0.95, L = l.largo, W = s.largo
  const K = '#cdae98', M = '#d9bfab', S = '#a88b7a', ejes = [3.2, 8.7, 14.2, 19.7, 25.2]
  const porton: Hueco = { a: 14.2, w: 2.3, y: b, h: 3.95 }, arco: Hueco = { a: 5.95, w: 1.1, y: b + 0.75, h: 2.3, arco: 0.18 }, puertas = [3.2, 8.7, 19.7, 25.2].map((a): Hueco => ({ a, w: 1.3, y: b, h: 3 })), altas = ejes.map((a): Hueco => ({ a, w: 1.25, y: E + 0.1, h: 2.75 }))
  pared(l, 0, L, b - 3, H, K, [porton, arco, ...puertas, ...altas])
  l.bloque(1.5, L, b - 3, b + 0.45, 0, 0.1, S)
  for (const v of puertas) {
    ventana(t, norte, v, { tablero: 1.5, travesanos: [0.72], madera: '#74452b' }); molduras(l, v, M)
    // Tablero almohadillado tallado sobre la puerta
    l.bloque(v.a - 1.25, v.a + 1.25, b + 3.42, b + 3.56, 0, 0.3, M).bloque(v.a - 1.1, v.a + 1.1, b + 3.56, b + 4.4, 0, 0.12, M).labra(Talla.tablero, v.a - 1.02, v.a - 0.72, b + 3.6, b + 4.36, 0.13, M).labra(Talla.hojas, v.a - 0.66, v.a + 0.66, b + 3.6, b + 4.36, 0.13, K, 1.5, 0.8).labra(Talla.tablero, v.a + 0.72, v.a + 1.02, b + 3.6, b + 4.36, 0.13, M).bloque(v.a - 1.25, v.a + 1.25, b + 4.4, b + 4.52, 0, 0.28, M)
    for (const q of [-1, 1]) l.bloque(v.a + q * 0.9 - 0.3, v.a + q * 0.9 + 0.3, b - 3, b + 0.6, 0, 0.26, S)
  }
  ventana(t, norte, arco, { travesanos: [0.25, 0.5, 0.75], madera: '#74452b' }); molduras(l, arco, M); l.moldura(5.95 - 0.95, 5.95 + 0.95, b + 0.72, 0.25, 0.22, 0, M)
  puerta(t, norte, porton, '#5b3622'); marco(l, porton, 0.3, M, 0, 0.14); marco(l, porton, 0.26, M, 0, 0.24, 0.3); marco(l, porton, 0.2, K, 0, 0.32, 0.56)
  for (const q of [-1, 1]) l.bloque(14.2 + q * 1.55 - 0.45, 14.2 + q * 1.55 + 0.45, b - 3, b + 0.7, 0, 0.42, S)
  l.labra(Talla.escudo, 13.8, 14.6, b + 4.05, b + 4.6, 0.33, M)
  for (const v of altas) {
    ventana(t, norte, v, { madera: '#74452b', travesanos: [0.36, 0.72] }); molduras(l, v, M, 0.17)
    l.labra(Talla.hojas, v.a - 0.45, v.a + 0.45, E + 3.05, E + 3.42, 0.19, M, 1, 0.5)
    if (v.a > 5) { balcon(l, v.a - 1.55, v.a + 1.55, E + 0.08, M, 0.85); guardapolvo(l, v.a - 1.65, v.a + 1.65, E + 3.5, S) }
  }
  // Costado de Abasolo, más cerrado
  const abajo = [4, 10.2, 15.8, 21.4, 27, 32.6].map((d, i): Hueco => ({ a: W - d, w: i ? 1.1 : 1.45, y: b + (i ? 1.3 : 0.75), h: i ? 1.4 : 2.5 })), arriba = [4.2, 10.2, 15.8, 21.4, 27, 32.6].map((d): Hueco => ({ a: W - d, w: 1.2, y: E + 0.1, h: 2.7 }))
  pared(s, 0, W, b - 3, H, K, [...abajo, ...arriba])
  s.bloque(0, W - 1.5, b - 3, b + 0.45, 0, 0.1, S)
  abajo.forEach((v, i) => { ventana(t, oriente, v, { madera: '#74452b', travesanos: [0.33, 0.66] }); molduras(s, v, M, 0.16); if (!i) s.bloque(v.a - 1.25, v.a + 1.25, b + 3.7, b + 3.82, 0, 0.26, M).bloque(v.a - 1.1, v.a + 1.1, b + 3.82, b + 4.5, 0, 0.1, M).labra(Talla.hojas, v.a - 0.8, v.a + 0.8, b + 3.87, b + 4.45, 0.11, K, 2, 0.8) })
  arriba.forEach((v, i) => { ventana(t, oriente, v, { madera: '#74452b', travesanos: [0.36, 0.72] }); molduras(s, v, M, 0.16); if (i) { balcon(s, v.a - 1.2, v.a + 1.2, E + 0.08, M, 0.6, [true, true], 0.32); guardapolvo(s, v.a - 1.25, v.a + 1.25, E + 3.5, S, 0.6) } })
  s.pon(new THREE.TorusGeometry(0.42, 0.12, 5, 14).scale(0.8, 1.1, 1), M, W - 8, b + 3.8, 0.06).pon(new THREE.CircleGeometry(0.4, 14).scale(0.8, 1.1, 1), NEGRO, W - 8, b + 3.8, 0.03)
  // Esquina: pilastra estriada, balcón y guardapolvo en escuadra
  balconEsquina(s, 5.9, l, 4.9, E + 0.08, M)
  guardapolvo(s, W - 6, W + 1.1, E + 3.5, S, 1.1, [0.18, 'x']); guardapolvo(l, -1.1, 5.1, E + 3.504, S, 1.1, ['x', 0.18])
  for (const [c, a0, a1] of [[l, 0, 1.25], [s, W - 1.25, W]] as [Lienzo, number, number][]) {
    const fin = a0 === 0 ? [a0 - 0.32, a1 + 0.2] : [a0 - 0.2, a1 + 0.3]
    c.bloque(fin[0], fin[1], b - 3, b + 1.35, 0, 0.3, S).bloque(fin[0] * 1, fin[1], b + 1.35, b + 1.5, 0, 0.36, M).bloque(a0 === 0 ? -0.2 : a0, a0 === 0 ? a1 : W + 0.19, b + 1.5, E - 0.55, 0, 0.2, K).labra(Talla.estrias, a0 + 0.12, a1 - 0.12, b + 1.7, E - 0.95, 0.215, M, 3, 1)
    c.bloque(a0 === 0 ? 0 : a0 + 0.35, a0 === 0 ? a1 - 0.35 : a1, E + 0.6, E + 3.2, 0, 0.1, M)
  }
  // Cintillo, cornisa, pretil y gárgolas
  for (const [c, w] of [[l, L], [s, W]] as [Lienzo, number][]) {
    c.bloque(0, w, E - 0.12, E + 0.08, 0, 0.1, M).moldura(c === l ? -0.4 : 0, c === l ? w : w + 0.396, H + 0.1, 0.4, 0.4, 0, M).bloque(0, w, H + 0.1, T, -0.45, 0, K).bloque(0, w, T, T + 0.13, -0.5, 0.1, M)
    const n = Math.round(w / 2.75); veces(n, i => gargola(c, (i + 0.5) * w / n, H - 0.28, S, 1.7))
  }
  copa(l, 0.45, T + 0.1, 2.1, M, -0.45); copa(l, L - 0.5, T + 0.1, 2.1, M, -0.3)
  // Peinetón
  const p = new THREE.Shape(), c = 14.2
  p.moveTo(-3.2, 0).quadraticCurveTo(-2.3, 0.1, -2.1, 0.75).lineTo(-1.95, 0.75).lineTo(-1.95, 2.35).lineTo(-1.35, 2.35).quadraticCurveTo(-1.2, 2.95, 0, 3).quadraticCurveTo(1.2, 2.95, 1.35, 2.35).lineTo(1.95, 2.35).lineTo(1.95, 0.75).lineTo(2.1, 0.75).quadraticCurveTo(2.3, 0.1, 3.2, 0).closePath()
  l.pon(saca(p, 0.65), K, c, T + 0.1, -0.55).labra(Talla.escudo, c - 0.85, c + 0.85, T + 0.35, T + 2.75, 0.115, M)
  for (const q of [-1, 1]) l.bloque(c + q * 1.55 - 0.3, c + q * 1.55 + 0.3, T + 0.15, T + 2.2, 0.1, 0.28, M).labra(Talla.hojas, c + q * 1.55 - 0.27, c + q * 1.55 + 0.27, T + 0.25, T + 2.1, 0.29, M, 0.6, 2).bloque(c + q * 1.6 - 0.45, c + q * 1.6 + 0.45, T + 2.2, T + 2.5, -0.6, 0.35, M).pon(new THREE.SphereGeometry(0.22, 7, 5), M, c + q * 1.6, T + 2.7, -0.1).pon(disco(0.42, 0.6), M, c + q * 2.7, T + 0.5, -0.24)
  for (const a of [8.6, 17.3]) farol(l, a === 8.6 ? 7.3 : a, b + 3.35)
  farol(s, W - 1.7, b + 3.35)
  volumen(t, REGIONAL, { y0: t.base(REGIONAL), y1: H - 0.1, color: K, patios: [PATIO_REGIONAL] }, [5, 6])
  claustro(t, PATIO_REGIONAL, { y1: H - 0.1, piso: 4.7, n: [3, 3], muro: '#e2bd52', piedra: M, fondo: 2.8 })
}

// ---------------------------------------------------------------- Palacio Municipal, hoy MACAAM
const MUNICIPAL: Punto[] = [[-331, -56.5], [-332.3, -118.8], [-298.7, -119.5], [-297.4, -57.2]]
const OCTAGONO: Punto[] = [[-311.3, -69.1], [-315.9, -69], [-319.2, -72.1], [-319.3, -76.3], [-316, -79.5], [-311.4, -79.6], [-308.2, -76.6], [-308.1, -72.2]]
const PATIO_MUNICIPAL: Punto[] = [[-309.1, -110.6], [-326, -110.3], [-325.7, -94.6], [-308.8, -94.9]]
function municipal(t: Taller) {
  const ls = lados(MUNICIPAL) as Lado[], s = t.lienzo('cantera', ls[2]), l = t.lienzo('cantera', ls[3]), b = t.suelo(-300, -56) + 0.1, E = b + 5.7, H = b + 10.7, L = l.largo, W = s.largo
  const K = '#c99f91', M = '#bd9384', S = '#a98375', c = 16.6
  const ventanas = (ejes: number[]) => ejes.map((a): Hueco => ({ a, w: 1.2, y: b + 1.65, h: 2.35, arco: 0.2 })), balcones = (ejes: number[]) => ejes.map((a): Hueco => ({ a, w: 1.25, y: E + 0.1, h: 2.6, arco: 0.16 }))
  const bajasN = ventanas([5.5, 12.4, 22, 26.6, 31]), altasN = balcones([5.1, 10.7, c, 22.6, 28.2]), porton: Hueco = { a: c, w: 2.4, y: b, h: 4.1, arco: 0.35 }
  const bajasE = ventanas([4.7, 10.8, 15, 20, 24.6, 29.6, 35, 40.5, 46, 51.5, 57].map(d => W - d)), altasE = balcones([8.4, 14.4, 20.4, 32.4, 38.4, 44.4, 50.4, 56.4].map(d => W - d))
  pared(l, 0, L, b - 3, H, K, [...bajasN, ...altasN, porton])
  pared(s, 0, W, t.base(MUNICIPAL) - 3, H, K, [...bajasE, ...altasE])
  for (const [q, li, bajas, altas] of [[l, 3, bajasN, altasN], [s, 2, bajasE, altasE]] as [Lienzo, number, Hueco[], Hueco[]][]) {
    for (const v of bajas) {
      ventana(t, ls[li], v, { madera: '#7d5a40', travesanos: [0.32, 0.55, 0.78], tablero: 0.7 }); marco(q, v, 0.17, M, 0, 0.09); marco(q, v, 0.15, M, 0, 0.17, 0.17)
      for (const x of [-0.3, 0.3]) t.lienzo('liso', ls[li]).bloque(v.a + x - 0.03, v.a + x + 0.03, v.y, v.y + v.h, -0.26, -0.2, '#7d5a40')
      q.moldura(v.a - 0.98, v.a + 0.98, v.y, 0.3, 0.24, 0, M)
    }
    for (const v of altas) {
      const ancho = v.a === c && q === l ? 1.85 : 1.35, esquina = q === l && v.a < 6
      ventana(t, ls[li], v, { madera: '#5e4232' }); molduras(q, v, M, 0.15)
      if (!esquina) { q.moldura(v.a - 1.12, v.a + 1.12, E + 3.55, 0.36, 0.34, 0, M); balcon(q, v.a - ancho, v.a + ancho, E + 0.08, M, ancho > 1.5 ? 1.05 : 0.8, [true, true], q === s ? 0.4 : 0.26) }
    }
  }
  puerta(t, ls[3], porton, '#6b432c'); marco(l, porton, 0.3, M, 0, 0.12); marco(l, porton, 0.26, K, 0, 0.2, 0.3); marco(l, porton, 0.2, M, 0, 0.28, 0.56)
  for (const x of [-2.1, 2.1]) farol(l, c + x, b + 3.6)
  l.bloque(c - 1.6, c + 1.6, E - 0.75, E - 0.42, 0, 0.6, M)
  // Zócalo y esquina: haz de molduras, balcón y cornisa en escuadra
  l.bloque(1.5, c - 1.95, b - 3, b + 1.3, 0, 0.1, S).bloque(c + 1.95, L, b - 3, b + 1.3, 0, 0.1, S); s.bloque(0, W - 1.5, t.base(MUNICIPAL) - 3, b + 1.3, 0, 0.1, S)
  const [x, z] = l.en(0.02, -0.02)
  for (const [y0, y1] of [[b + 1.4, E - 0.55], [E + 0.1, H - 0.2]]) {
    t.cantera.prisma(0.2, 8, y0, y1, x, z, M)
    l.bloque(0.06, 0.62, y0, y1, 0, 0.13, M); s.bloque(W - 0.62, W - 0.06, y0, y1, 0, 0.13, M)
  }
  for (const [q, a0, a1] of [[l, -0.42, 1.5], [s, W - 1.5, W + 0.4]] as [Lienzo, number, number][]) q.bloque(a0, a1, b - 3, b + 1.3, 0, 0.42, S).bloque(a0, a1, b + 1.3, b + 1.44, 0, 0.34, M)
  l.bloque(0.3, 1.1, b + 1.44, H - 0.3, 0, 0.09, M); s.bloque(W - 1.1, W - 0.3, b + 1.44, H - 0.3, 0, 0.09, M)
  balconEsquina(s, 5.6, l, 7.9, E + 0.08, M, 1.05)
  s.moldura(W - 5.2, W + 0.5, E + 3.55, 0.42, 0.45, 0, M); l.moldura(-0.5, 7, E + 3.554, 0.42, 0.45, 0, M)
  farol(l, 1.9, b + 3.5); farol(s, W - 19, b + 3.5)
  // Remate liso con gárgolas largas
  for (const [q, w] of [[l, L], [s, W]] as [Lienzo, number][]) {
    q.bloque(0, w, H, H + 0.22, -0.55, 0.12, M)
    const n = Math.round(w / 4); veces(n, i => { const a = (i + 0.5) * w / n; if (q === s || Math.abs(a - c) > 1.6) gargola(q, a, H - 0.42, S, 1.9) })
  }
  // Espadaña de roleos con el asta
  const e = new THREE.Shape()
  e.moveTo(-3.1, 0).quadraticCurveTo(-1.9, 0.1, -1.75, 0.95).lineTo(-1.5, 0.95).lineTo(-1.45, 1.35).quadraticCurveTo(-1.05, 1.5, -1, 2.3).lineTo(-0.85, 2.9).lineTo(-0.7, 3.4).lineTo(0.7, 3.4).lineTo(0.85, 2.9).lineTo(1, 2.3).quadraticCurveTo(1.05, 1.5, 1.45, 1.35).lineTo(1.5, 0.95).lineTo(1.75, 0.95).quadraticCurveTo(1.9, 0.1, 3.1, 0).closePath()
  l.pon(saca(e, 0.75), K, c, H + 0.2, -0.6).bloque(c - 1.75, c + 1.75, H + 1.15, H + 1.35, -0.68, 0.26, M).bloque(c - 1.05, c + 1.05, H + 3, H + 3.2, -0.68, 0.26, M).pon(new THREE.CylinderGeometry(0.62, 0.62, 0.75, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), K, c, H + 3.55, -0.23)
  l.labra(Talla.escudo, c - 0.6, c + 0.6, H + 1.45, H + 2.85, 0.165, M)
  for (const q of [-1, 1]) l.pon(disco(0.34, 0.85), M, c + q * 2.05, H + 0.75, -0.22).pon(disco(0.26, 0.85), M, c + q * 1.2, H + 1.65, -0.22)
  l.pon(new THREE.CylinderGeometry(0.05, 0.07, 7, 6), HIERRO, c, H + 6, -0.9)
  volumen(t, MUNICIPAL, { y0: t.base(MUNICIPAL), y1: H - 0.7, pretil: 0.7, color: K, patios: [OCTAGONO, PATIO_MUNICIPAL] }, [2, 3])
  claustro(t, OCTAGONO, { y1: H - 0.7, piso: 5, n: [1, 1], muro: '#d8bda6', piedra: '#d3b096', fondo: 2.6 })
  // Segundo patio: muros de mampostería y un corredor de columnas al poniente
  const y = nivel(PATIO_MUNICIPAL, t.suelo)
  piso(t.cantera, PATIO_MUNICIPAL, y, '#b9a89c')
  ;(lados(PATIO_MUNICIPAL, true) as Lado[]).forEach((q, i) => {
    const m = t.lienzo('tosco', q), w = m.largo, v = [0.2, 0.5, 0.8].map((k): Hueco => ({ a: w * k, w: 1.3, y, h: 2.6 }))
    pared(m, 0, w, y - 2, H - 0.7, '#c9a590', v); for (const h of v) { puerta(t, q, h, MADERA, true); marco(t.lienzo('cantera', q), h, 0.2, M) }
    if (i % 2) return
    const n = t.lienzo('liso', q)
    veces(4, k => n.pon(new THREE.CylinderGeometry(0.19, 0.24, 3.4, 8), '#d9c3b0', 0.4 + k * (w - 0.8) / 3, y + 1.7, 3))
    n.bloque(0, w, y + 3.4, y + 3.65, 0, 3.3, '#f1ece2').bloque(0, w, y + 3.65, y + 3.8, 0, 3.5, ROJO)
  })
}

// ---------------------------------------------------------------- Portal Allende: casa blanca con jardín en la azotea
const BLANCA: Punto[] = [[-105.7, -96.4], [-105, -59.4], [-147.2, -58.9], [-148, -95.6]]
const PATIO_BLANCA: Punto[] = [[-115.3, -87.5], [-124, -87.3], [-123.8, -76.4], [-115.1, -76.6]]
function casaBlanca(t: Taller) {
  const [oriente, norte] = lados(BLANCA) as Lado[], l = t.lienzo('liso', norte), c = t.lienzo('cantera', norte), s = t.lienzo('liso', oriente), e = t.lienzo('cantera', oriente), b = t.suelo(-120, -57.5) + 0.1, E = b + 4.85, H = b + 9.3, L = l.largo, W = s.largo
  const S = '#a18471', D = '#8d7262', V = '#7d5a34'
  const vano = (a: number): Hueco => ({ a, w: 1.15, y: E + 0.12, h: 2.35 }), altas = [2.3, 10.2, 18.4, 25.2, 31, 34.6, 39.4].map(vano)
  arqueria(t, norte, { a0: 1.5, a1: L - 0.45, n: 12, y0: b, y1: E, imposta: b + 2.45, muro: CAL, clase: 'liso', piedra: S, col: 0.3, dovela: 0.44 })
  c.bloque(-0.02, 1.5, b - 3, E - 0.35, -0.6, 0.06, S); l.bloque(0, 1.5, E - 0.35, E, -0.5, 0, CAL).bloque(L - 0.45, L, b - 3, E, -0.6, 0, CAL)
  pared(l, 0, L, E, H, CAL, altas)
  const ventanaDe = (lado: Lado, q: Lienzo, v: Hueco) => { ventana(t, lado, v, { madera: V, travesanos: [0.35, 0.68] }); marco(q, v, 0.26, D, 0, 0.09); q.bloque(v.a - 1, v.a + 1, v.y + v.h + 0.55, v.y + v.h + 0.67, 0, 0.3, D).bloque(v.a - 0.88, v.a + 0.88, v.y + v.h + 0.45, v.y + v.h + 0.55, 0, 0.18, D) }
  for (const v of altas) ventanaDe(norte, c, v)
  for (const [a0, a1] of [[8.9, 11.5], [17.1, 19.7], [23.9, 26.5], [29.6, 36], [38.1, 40.7]]) balcon(c, a0, a1, E + 0.1, D, 0.7)
  c.bloque(30, 35.6, E + 3.03, E + 3.15, 0, 0.36, D)
  // Costado de la plaza Benito Juárez: el arco de salida del portal y luego puertas
  const cierre: Hueco = { a: W - 3.35, w: 2.9, y: b, h: 3.75, arco: 1.3 }, lat = [3, 9.2, 14.6, 20.2, 25.8, 31.4].map(d => vano(W - d)), puertas = [8.4, 11.4, 14.8, 20.2, 23, 25.8, 31.4, 34.4].map((d): Hueco => ({ a: W - d, w: 1.2, y: b, h: 2.75 }))
  pared(s, 0, W, b - 3, H - 0.55, CAL, [cierre, ...lat, ...puertas]); s.bloque(W - 7.4, W, H - 0.55, H, -0.5, 0, CAL)
  marco(e, cierre, 0.5, S, 0, 0.08); e.bloque(W - 1.6, W + 0.05, b - 3, E - 0.35, -0.5, 0.06, S).bloque(W - 5.4, W - 4.8, b - 3, b + 2.4, 0, 0.06, S)
  for (const v of lat) ventanaDe(oriente, e, v)
  for (const v of puertas) { puerta(t, oriente, v, '#8a5f3a'); marco(e, v, 0.24, D, 0, 0.09) }
  for (const v of lat.slice(1)) balcon(e, v.a - 1.2, v.a + 1.2, E + 0.1, D, 0.65, [true, true], 0.32)
  balconEsquina(e, 4.6, c, 4, E + 0.1, D, 0.9)
  farol(c, 1, b + 3.1); farol(e, W - 6.4, b + 3.1)
  c.bloque(0, L, H, H + 0.16, -0.6, 0.16, D); e.bloque(W - 7.4, W + 0.15, H + 0.004, H + 0.16, -0.6, 0.16, D).bloque(0, W - 7.4, H - 0.55, H - 0.39, -0.6, 0.16, D)
  veces(9, i => gargola(c, (i + 0.5) * L / 9, H - 0.4, D, 0.9)); veces(5, i => gargola(e, 3 + i * 6.2, H - 0.9, D, 0.9))
  const puertaPB = [3.3, 7, 14.2, 17.8, 25, 28.6, 35.8, 39.4].map((a): Hueco => ({ a, w: 1.6, y: b, h: 2.8 }))
  portico(t, norte, { a0: 0.4, a1: L - 0.2, y0: b, y1: E - 0.05, fondo: 4.6, muro: '#f3eee4', vanos: puertaPB, marco: S })
  volumen(t, BLANCA, { y0: b, y1: H - 0.6, color: CAL, clase: 'liso', techo: '#c9c2b8', patios: [PATIO_BLANCA], pretil: 0.55 }, [0, 1])
  claustro(t, PATIO_BLANCA, { y1: H - 0.6, piso: 4.6, n: [3, 3], muro: CAL, piedra: S, fondo: 2.4 })
  // Jardín de la azotea: seto en todo el borde, pasto, andadores, terraza y pérgola
  const R = H - 0.6, verdes = ['#5b6a3c', '#677643', '#516036', '#74804e'], azar = (i: number) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v) }
  let k = 0
  const seto = (q: Lienzo, a0: number, a1: number, f: number, y: number) => {
    q.bloque(a0, a1, y, y + 0.55, f - 0.5, f + 0.45, verdes[0])
    for (let a = a0 + 0.3; a < a1 - 0.2; a += 0.62) q.pon(new THREE.IcosahedronGeometry(0.6, 0).scale(1.15 + azar(++k) * 0.3, 0.62 + azar(k + 9) * 0.35, 0.95).rotateY(k * 1.7), verdes[k % 4], a, y + 0.55 + azar(k + 3) * 0.16, f + (azar(k + 7) - 0.5) * 0.3)
  }
  seto(l, 0.3, L - 0.3, -0.55, H + 0.1); seto(s, W - 7.4, W - 0.9, -0.55, H + 0.1); seto(s, 10, W - 7.6, -0.55, H - 0.45)
  const suelo = (x0: number, y0: number, x1: number, y1: number, alto: number, color: string) => t.liso.caja(x1 - x0, y1 - y0, R, R + alto, (x0 + x1) / 2, -(y0 + y1) / 2, color)
  suelo(-146.4, -74, -107, -60.6, 0.1, '#838c5c'); suelo(-135, -72, -122, -65.5, 0.16, '#a27a68'); suelo(-121, -73.6, -110, -71.8, 0.18, '#ddd6c8'); suelo(-116.5, -71.8, -114.5, -62.4, 0.18, '#ddd6c8'); suelo(-114, -67.5, -109, -64, 0.2, '#e4ddd0')
  suelo(-147, -95, -126, -89, 0.35, '#e7e3dc'); suelo(-146, -82, -139, -76, 2.6, '#f0ece4')
  for (const x of [-113.6, -109.4]) for (const n of [-80, -75.6]) t.liso.caja(0.18, 0.18, R, R + 2.6, x, -n, '#6b5645')
  t.liso.caja(5.2, 5.4, R + 2.6, R + 2.75, -111.5, 77.8, '#575d49')
  for (const [x, n, r] of [[-143.5, -62.5, 2], [-140.4, -62.2, 1.7], [-144.6, -66.4, 1.8], [-137.2, -63, 1.2], [-108.6, -72.5, 1.6], [-108.8, -84, 1.5], [-128, -63.4, 0.9], [-118.8, -64.4, 1.1], [-138, -73, 1.3]]) {
    t.liso.prisma(0.12, 5, R, R + r, x, -n, '#6d5a48')
    veces(5, i => t.liso.add(new THREE.IcosahedronGeometry(r * (0.55 + azar(++k) * 0.2), 1).scale(1, 0.85, 1), verdes[k % 4], x + (azar(k + 1) - 0.5) * r * 1.1, R + r * (0.95 + azar(k + 2) * 0.55), -n + (azar(k + 4) - 0.5) * r * 1.1))
  }
}

// ---------------------------------------------------------------- Portal Aldama
type Portal = { norte: number; costado?: { i: number; /** el costado termina en la esquina del portal */ fin?: boolean }; arcos: number; pisos: 1 | 2; alto: number; K: string; M: string; vanos: number; remate?: 'copas' | 'liso' | 'balaustres'; ceja?: 'fronton' | 'recta'; patios?: Punto[][]; corrido?: boolean }
/** Casa de portal: arcos sobre columnas y, si hay planta alta, un balcón por vano. */
function casaPortal(t: Taller, contorno: Punto[], o: Portal) {
  const ls = lados(contorno) as Lado[], n = ls[o.norte], l = t.lienzo('cantera', n), L = l.largo, { K, M } = o, S = '#a48b7d', b = t.suelo(...n[0]) + 0.12, E = b + 5, H = b + o.alto, T = H + 0.85
  const w = (L - 0.9) / o.arcos
  arqueria(t, n, { a0: 0.45, a1: L - 0.45, n: o.arcos, y0: b, y1: E, imposta: b + 4.55 - w / 2 + 0.26, muro: K, piedra: M, col: 0.31, dovela: 0.3 })
  // Pilar de colindancia
  for (const a of [0, L - 0.45]) l.bloque(a, a + 0.45, b - 3, E, -0.6, 0.05, K)
  portico(t, n, { a0: 0.1, a1: L - 0.1, y0: b, y1: E - 0.05, fondo: 4.4, muro: '#eadfce', vanos: Array.from({ length: o.arcos }, (_, i): Hueco => ({ a: 0.45 + (i + 0.5) * w, w: i % 3 === 1 ? 2 : 1.45, y: b, h: 2.9 })) })
  l.moldura(0, L, E + 0.1, 0.36, 0.3, 0, M)
  const frente = (q: Lienzo, lado: Lado, ejes: number[]) => {
    const vs = ejes.map((a): Hueco => ({ a, w: 1.25, y: E + 0.15, h: 2.75 }))
    for (const v of vs) {
      ventana(t, lado, v); molduras(q, v, M, 0.16)
      q.moldura(v.a - 1.1, v.a + 1.1, E + 3.55, 0.28, 0.34, 0, M)
      if (o.ceja === 'fronton') q.pon(saca(forma([[-1.05, 0], [1.05, 0], [0, 0.5]]), 0.26), M, v.a, E + 3.55, 0)
      if (!o.corrido || q !== l) balcon(q, v.a - 1.25, v.a + 1.25, E + 0.12, M, 0.7, [true, true], 0.34)
    }
    return vs
  }
  if (o.pisos === 2) {
    const p = L / o.vanos
    pared(l, 0, L, E, H, K, frente(l, n, Array.from({ length: o.vanos }, (_, i) => (i + 0.5) * p)))
    if (o.corrido) balcon(l, 0.5, L - 0.5, E + 0.12, M, 0.75)
    for (const a of [0.35, L - 0.35]) l.bloque(a - 0.3, a + 0.3, E + 0.1, H - 0.4, 0, 0.12, M)
  } else l.bloque(0, L, E, H, -0.5, 0, K)
  if (o.costado) {
    const lado = ls[o.costado.i], q = t.lienzo('cantera', lado), W = q.largo, en = (d: number) => o.costado!.fin ? W - d : d, cierre: Hueco = { a: en(2.7), w: 2.9, y: b, h: 4.3, arco: 1.3 }, m = Math.round((W - 7) / 4.6)
    const ejes = Array.from({ length: m }, (_, i) => en(7.6 + i * (W - 10) / (m - 0.4))), bajas = ejes.map((a, i): Hueco => i % 3 === 1 ? { a, w: 1.6, y: b, h: 3.1 } : { a, w: 1.2, y: b + 1, h: 2.2 })
    pared(q, 0, W, t.base(contorno) - 3, H, K, [cierre, ...bajas, ...(o.pisos === 2 ? frente(q, lado, [en(2.7), ...ejes]) : [])])
    marco(q, cierre, 0.3, M, 0, 0.08)
    for (const v of bajas) { if (v.y === b) puerta(t, lado, v); else ventana(t, lado, v); marco(q, v, 0.24, M) }
    q.moldura(0, W, E + 0.1, 0.36, 0.3, 0, M).moldura(0, W, H + 0.1, 0.5, 0.45, 0, M).bloque(0, W, H + 0.1, T, -0.45, 0, K).bloque(0, W, T, T + 0.13, -0.5, 0.08, M).bloque(0, W, t.base(contorno) - 3, b + 0.6, 0, 0.08, S)
    veces(Math.round(W / 5), i => gargola(q, 2.4 + i * 5, H - 0.35, S, 1.2))
  }
  l.moldura(0, L, H + 0.1, 0.5, 0.5, 0, M)
  if (o.remate === 'balaustres') { l.bloque(0, 0.7, H + 0.1, T + 0.1, -0.45, 0.04, K).bloque(L - 0.7, L, H + 0.1, T + 0.1, -0.45, 0.04, K); balaustres(l, 0.7, L - 0.7, H + 0.1, 0.95, M, -0.2, 0.55) } else l.bloque(0, L, H + 0.1, T, -0.45, 0, K).bloque(0, L, T, T + 0.13, -0.5, 0.08, M)
  if (o.remate !== 'liso') for (const a of [0.4, L / 3, L * 2 / 3, L - 0.4]) copa(l, a, T + 0.12, 1.35, M)
  else veces(Math.round(L / 3.5), i => gargola(l, 1.7 + i * 3.5, H - 0.35, S, 1.2))
  volumen(t, contorno, { y0: t.base(contorno), y1: H - 0.05, color: K, pretil: 0.8, patios: o.patios }, [o.norte, ...(o.costado ? [o.costado.i] : [])])
  for (const p of o.patios ?? []) claustro(t, p, { y1: H - 0.05, piso: o.pisos === 2 ? 4.7 : 0, n: [3, 3], muro: '#e8d9c2', piedra: M, fondo: 2.2 })
}
const ALDAMA1: Punto[] = [[-92, -59.5], [-92.9, -106], [-77.5, -106.3], [-77.4, -99.7], [-75, -99.7], [-74.7, -79.9], [-81.8, -79.8], [-81.5, -59.6]]
const ALDAMA2: Punto[] = [[-57.8, -59.9], [-81.5, -59.6], [-81.8, -79.8], [-74.7, -79.9], [-75, -99.7], [-77.4, -99.7], [-77.6, -115.7], [-61.6, -115.9], [-61.4, -101.1], [-58.4, -101.2]]
const ALDAMA3: Punto[] = [[-33.6, -125.1], [-33.4, -114.3], [-26.3, -114.4], [-25.4, -60.5], [-57.8, -59.9], [-58.4, -101.2], [-61.4, -101.1], [-61.8, -124.8]]
const ALDAMA4: Punto[] = [[-25.4, -60.5], [-26.2, -111.8], [-14, -112.1], [-14.1, -114.5], [-10.1, -114.5], [-9.1, -60.6]]

// ---------------------------------------------------------------- Hotel Los Juaninos
const JUANINOS: Punto[] = [[96.2, 48], [95, -12.5], [129.9, -13.2], [131, 47.3]]
function juaninos(t: Taller) {
  const ls = lados(JUANINOS) as Lado[], b = t.suelo(94, 40) + 0.05, E = b + 5.6, H = b + 11.1
  const C = '#efe5cf', K = '#d6bfae', M = '#c8ae9c', S = '#ac9281', HOJA = '#6f3d25'
  const frente = (lado: Lado, tramos: ('arco' | 'fronton' | 'centro')[], alza: number) => {
    const c = t.lienzo('cantera', lado), l = t.lienzo('liso', lado), L = c.largo, n = tramos.length, w = (L - 1) / n, y0 = b + alza, sube = b + 3.45, bajas: Hueco[] = [], altas: Hueco[] = []
    tramos.forEach((q, i) => {
      const a = 0.5 + (i + 0.5) * w
      if (q === 'centro') bajas.push({ a, w: 2.5, y: y0, h: 4.2 - alza })
      else veces(3, k => bajas.push(k === 1 ? { a, w: 1.3, y: y0, h: 3 - alza } : { a: a + (k - 1) * 1.85, w: 1.35, y: y0 + 0.55, h: 2.45 - alza }))
      altas.push(q === 'fronton' ? { a, w: 1.45, y: E + 0.12, h: 3.05 } : { a, w: 1.5, y: E + 0.12, h: 3.45, arco: 0.75 })
    })
    pared(l, 0, L, E - 0.3, H, C, altas)
    tramos.forEach((q, i) => {
      const x0 = 0.5 + i * w, a = x0 + w / 2, v = altas[i], sec = q === 'centro' ? E - 0.3 : sube
      pared(c, i ? x0 : 0, i === n - 1 ? L : x0 + w, b - 4, sec, K, bajas.filter(h => Math.abs(h.a - a) < w / 2), q === 'centro' ? 0.12 : 0.06, 0.6)
      if (q !== 'centro') l.bloque(x0, x0 + w, sube, E - 0.3, -0.4, 0, C)
      // Planta alta: ventana, balcón y molduras del paño
      ventana(t, lado, v, { madera: HOJA, travesanos: [0.3, 0.7] })
      balcon(c, a - 1.45, a + 1.45, E + 0.1, M, 0.62, [true, true], 0.2)
      const recuadro = (p0: number, p1: number, r0: number, r1: number, g = 0.07) => { for (const y of [r0, r1]) l.bloque(p0, p1, y - g, y + g, 0, 0.045, M); for (const p of [p0, p1]) l.bloque(p - g, p + g, r0 - g, r1 + g, 0, 0.044, M) }
      if (q === 'fronton') {
        marco(c, v, 0.3, M, 0, 0.13)
        c.moldura(a - 1.35, a + 1.35, E + 3.95, 0.32, 0.4, 0, M).bloque(a - 1.05, a + 1.05, E + 3.45, E + 3.65, 0, 0.16, M)
        for (const s of [-1, 1]) { c.bloque(a + s * 1.2 - 0.13, a + s * 1.2 + 0.13, E + 2.75, E + 3.65, 0, 0.28, M).pon(new THREE.CylinderGeometry(0.3, 0.3, 0.3, 10, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), M, a + s * 1.12, E + 3.95, 0.2).pon(new THREE.ConeGeometry(0.1, 0.25, 6), M, a + s * 1.12, E + 4.3, 0.2); recuadro(a + s * 1.62, a + s * (w / 2 - 0.72), E + 0.85, E + 4.35) }
      } else {
        marco(c, v, 0.42, M, 0, 0.13)
        for (const s of [-1, 1]) {
          const x = a + s * 1.98
          c.bloque(Math.min(a + s * 1.17, a + s * (w / 2 - 0.5)), Math.max(a + s * 1.17, a + s * (w / 2 - 0.5)), E + 2.72, E + 2.9, 0, 0.1, M)
          recuadro(x - 0.52, x + 0.52, E + 0.95, E + 2.25, 0.09)
          if (q === 'centro') l.bloque(x - 0.36, x + 0.36, E + 1.12, E + 2.08, 0, 0.03, '#8d7163')
          c.pon(new THREE.TorusGeometry(0.36, 0.1, 5, 14), M, x, E + 3.85, 0.08).pon(disco(0.32, 0.06), S, x, E + 3.85, 0.04).pon(new THREE.SphereGeometry(0.17, 8, 6), M, x, E + 3.85, 0.1).pon(new THREE.ConeGeometry(0.16, 0.45, 6).rotateX(Math.PI), M, x, E + 3.3, 0.06)
        }
      }
      // Planta baja
      for (const h of bajas.filter(h => Math.abs(h.a - a) < w / 2)) {
        if (q === 'centro') {
          puerta(t, lado, h, '#a5673a'); c.bloque(h.a - 0.7, h.a + 0.7, y0, y0 + 2.7, -0.3, -0.27, '#2c2320')
          for (let k = -4; k <= 4; k++) c.pon(new THREE.BoxGeometry(0.04, 1.15, 0.03).rotateZ(-k * 0.13), S, h.a + k * 0.42, b + 4.78, 0.14)
          for (let y = b + 0.9; y < b + 4.2; y += 0.55) for (const s of [-1, 1]) c.bloque(h.a + (s < 0 ? -w / 2 + 0.5 : 1.3), h.a + (s < 0 ? -1.3 : w / 2 - 0.5), y, y + 0.05, 0.12, 0.135, S)
          for (const s of [-1, 1]) farol(c, h.a + s * 1.75, b + 3.2)
        } else ventana(t, lado, h, { madera: '#5b3a28', travesanos: h.y === y0 ? [0.78] : [0.8], cristal: '#5b6a70', tablero: h.y === y0 ? 0.7 : 0 })
      }
      if (q !== 'centro') c.moldura(x0 + 0.4, x0 + w - 0.4, sube + 0.02, 0.2, 0.12, 0, M)
      if (q !== 'centro' && i % 2) farol(l, a + 1.9, b + 4.4)
    })
    // Pilastras: almohadilladas abajo, lisas arriba y talladas junto al eje
    for (let i = 0; i <= n; i++) {
      const a = Math.min(L - 0.5, Math.max(0.5, 0.5 + i * w)), talla = tramos[i] === 'centro' || tramos[i - 1] === 'centro'
      c.bloque(a - 0.62, a + 0.62, b - 4, b + 0.9, 0, 0.24, S); sillares(c, a - 0.52, a + 0.52, b + 0.9, E - 0.75, 0.62, K, 0, 0.18)
      c.bloque(a - 0.5, a + 0.5, E - 0.3, H - 0.9, 0, 0.14, K)
      if (talla) c.labra(Talla.hojas, a - 0.4, a + 0.4, E + 0.5, H - 1.3, 0.155, M, 0.7, 3)
    }
    c.bloque(0, L, E - 0.75, E - 0.3, 0, 0.16, K).moldura(0, L, E + 0.02, 0.32, 0.34, 0, M).bloque(0, L, H - 0.95, H - 0.4, 0, 0.18, K).moldura(-0.3, L + 0.3, H + 0.05, 0.6, 0.7, 0, M).bloque(0, L, H + 0.05, H + 0.35, -0.5, 0.1, S)
    if (tramos.length > 4) farol(l, 1.6, b + 4.4)
  }
  frente(ls[0], ['arco', 'fronton', 'fronton', 'fronton', 'centro', 'fronton', 'fronton', 'fronton', 'arco'], 0)
  frente(ls[3], ['arco', 'fronton', 'arco', 'fronton', 'arco'], 0.75)
  volumen(t, JUANINOS, { y0: b, y1: H - 0.1, color: C, clase: 'liso', pretil: 0.4 }, [0, 3])
  // Terraza acristalada con toldo blanco a lo largo de los dos frentes
  const terraza = (lado: Lado, a0: number, a1: number) => {
    const l = t.lienzo('liso', lado), v = t.lienzo('vidrio', lado), m = Math.round((a1 - a0) / 3.4), p = (a1 - a0) / m
    v.bloque(a0, a1, H - 0.1, H + 2.15, -6.4, -1.5, '#4b5558')
    for (let i = 0; i <= m; i++) l.bloque(a0 + i * p - 0.07, a0 + i * p + 0.07, H - 0.1, H + 2.3, -1.52, -1.38, '#e9e9e6')
    l.bloque(a0, a1, H + 0.92, H + 0.98, -0.62, -0.56, '#d8dcdc').bloque(a0 - 0.2, a1 + 0.2, H + 2.15, H + 2.4, -6.6, -1.2, '#3f3d3b')
    // El toldo cae hacia la calle, paño por paño
    veces(m, i => l.pon(new THREE.BoxGeometry(p - 0.1, 0.07, 3.1).rotateX(0.24), i % 2 ? '#f4f3ef' : '#ebe9e4', a0 + (i + 0.5) * p, H + 2.62, -1.7))
    l.bloque(a0, a1, H + 2.95, H + 3.05, -6.6, -3.1, '#f4f3ef')
  }
  terraza(ls[0], 1.2, 34.5); terraza(ls[3], 0.8, 26.4)
  // Azotea: patio techado con domos grises, tragaluces y cuartos blancos
  const caja = (x0: number, y0: number, x1: number, y1: number, h0: number, h1: number, k: string) => t.liso.caja(x1 - x0, y1 - y0, H + h0, H + h1, (x0 + x1) / 2, -(y0 + y1) / 2, k)
  caja(106, -8, 126, 9, -0.1, 1.5, '#e6e4de'); veces(8, i => caja(106.6 + i * 2.4, -7.6, 108.6 + i * 2.4, 8.6, 1.5, 1.72, i % 2 ? '#8a9095' : '#9aa0a4'))
  caja(105, -8, 106, 9.4, -0.1, 2.3, '#f0eee8'); veces(8, i => caja(104.94, -7 + i * 2.05, 105, -6.1 + i * 2.05, 0.9, 1.6, '#49575f'))
  caja(108, 14, 122, 22, -0.1, 2.2, '#efece5'); caja(112, 26, 126, 33, -0.1, 1.2, '#c4beb4'); caja(124, 14, 129, 20, -0.1, 2.6, '#e2ded6')
}

// ---------------------------------------------------------------- Casona blanca de Morelos Sur
const CASONA: Punto[] = [[95, -12.5], [94.3, -47], [122.8, -47.6], [122.9, -13]], CASONA_FONDO: Punto[] = [[122.9, -13], [123, -37], [138.9, -37.1], [139.3, -23.6], [132.4, -23.6], [132.6, -13.2]]
function casona(t: Taller) {
  const lado = (lados(CASONA) as Lado[])[0], l = t.lienzo('liso', lado), c = t.lienzo('cantera', lado), L = l.largo, b = t.suelo(94, -28) + 0.1, E = b + 5.6, H = b + 11.9, G = '#b7afa6', D = '#8f8880', x = L / 2, R = '#5c5650'
  // Los cinco ejes se repiten arriba y abajo: par de ventanas, tres ventanales y par de ventanas
  const lat = [5.5, L - 5.3], pares = lat.flatMap(a => [a - 1.05, a + 1.05]).map((a): Hueco => ({ a, w: 1.6, y: E + 1, h: 3.35 })), arcos = [-5.25, 0, 5.25].map((d): Hueco => ({ a: x + d, w: 3.3, y: E + 0.65, h: 4.1, arco: 0.95 }))
  const bajas = [{ a: lat[0], w: 2.6 }, { a: x - 5.25, w: 2.3 }, { a: x + 5.25, w: 2.3 }, { a: lat[1], w: 1.9 }].map((v): Hueco => ({ ...v, y: b, h: 3.6, arco: v.w * 0.3 })), puertaC: Hueco = { a: x, w: 3.3, y: b, h: 4.5, arco: 1.1 }
  pared(l, 0, L, b - 3, H, CAL, [...pares, ...arcos, ...bajas, puertaC])
  for (const v of pares) ventana(t, lado, v, { madera: R })
  for (const a of lat) {
    // Marco común de cada par
    for (const d of [-2.12, 0, 2.12]) c.bloque(a + d - (d ? 0.24 : 0.23), a + d + (d ? 0.24 : 0.23), E + 0.85, E + 4.6, 0, d ? 0.13 : 0.1, G)
    c.bloque(a - 2.36, a + 2.36, E + 4.36, E + 4.62, 0, 0.14, G).moldura(a - 2.55, a + 2.55, E + 4.95, 0.3, 0.34, 0, G).moldura(a - 2.5, a + 2.5, E + 0.96, 0.3, 0.28, 0, G)
  }
  // Paño central de cantera gris con sus tres ventanales
  pared(c, x - 8.4, x + 8.4, E + 0.3, H - 0.55, G, arcos, 0.1, 0.3)
  for (const v of arcos) {
    ventana(t, lado, v, { madera: R, travesanos: [0.7] }); marco(c, v, 0.3, '#cbc4bb', 0.1, 0.12); c.moldura(v.a - 2, v.a + 2, v.y, 0.3, 0.36, 0.1, '#cbc4bb')
    for (const d of [-0.82, 0.82]) l.bloque(v.a + d - 0.05, v.a + d + 0.05, v.y, v.y + v.h - 0.3, -0.3, -0.21, R)
  }
  for (const a of [x - 8.15, x - 2.62, x + 2.62, x + 8.15]) c.bloque(a - 0.27, a + 0.27, E + 0.3, H - 0.55, 0.1, 0.24, '#cbc4bb')
  for (const v of [...bajas, puertaC]) { ventana(t, lado, v, { madera: '#4c4541', travesanos: [0.72], cristal: '#3f474b', tablero: v === puertaC ? 0 : 0.6 }); marco(c, v, v === puertaC ? 0.42 : 0.28, G, 0, 0.14) }
  // Toldo de concha sobre la primera puerta
  l.pon(new THREE.SphereGeometry(1.65, 12, 5, 0, Math.PI, 0, Math.PI / 2).scale(1, 0.75, 0.8), '#8c6a62', lat[0], b + 2.75, 0.16)
  const huecosPB = [...bajas, puertaC].sort((p, q) => p.a - q.a)
  ;[0, ...huecosPB.map(v => v.a + v.w / 2)].forEach((a, i) => c.bloque(a, huecosPB[i] ? huecosPB[i].a - huecosPB[i].w / 2 : L, b - 3, b + 0.7, 0, 0.1, D))
  c.bloque(0, L, b - 3, b, 0, 0.1, D).moldura(0, L, E + 0.15, 0.34, 0.28, 0, '#e4dfd7').moldura(-0.2, L + 0.2, H + 0.05, 0.6, 0.6, 0, '#e4dfd7'); l.bloque(0, L, H + 0.05, H + 0.7, -0.45, 0, CAL)
  for (const a of [0.4, L - 0.4]) c.bloque(a - 0.4, a + 0.4, b + 0.7, H - 0.5, 0, 0.12, '#dcd6cd')
  volumen(t, CASONA, { y0: b, y1: H - 0.1, color: '#eeebe4', clase: 'liso', techo: '#b9b2aa' }, [0])
  volumen(t, CASONA_FONDO, { y0: b, y1: b + 8.2, color: '#e9e3d9', clase: 'liso' })
  // Terraza: armadura metálica blanca, barandal y cubierta salmón; al norte, el cuarto de servicio
  l.bloque(0.4, 7.5, H - 0.1, H + 2.7, -20, -12.4, '#ebe8e2')
  const a0 = 1.6, a1 = 30.4, n = 6, p = (a1 - a0) / n
  for (let i = 0; i <= n; i++) { const a = a0 + i * p; for (const f of [-1, -6, -11]) l.bloque(a - 0.09, a + 0.09, H, H + 3.75, f - 0.09, f + 0.09, '#f1f0ec'); l.bloque(a - 0.07, a + 0.07, H + 3.1, H + 3.25, -11, -1, '#f1f0ec') }
  for (const y of [1.05, 3.05, 3.7]) l.bloque(a0, a1, H + y, H + y + 0.12, -1.09, -0.95, '#f1f0ec')
  veces(n * 2, i => l.pon(new THREE.BoxGeometry(0.07, 0.9, 0.07).rotateZ(i % 2 ? 0.95 : -0.95), '#f1f0ec', a0 + (i + 0.5) * p / 2, H + 3.4, -1.02))
  l.pon(new THREE.BoxGeometry(a1 - a0 + 0.6, 0.14, 11.4).rotateX(-0.045), '#bb9385', (a0 + a1) / 2, H + 4.05, -6.2)
  l.bloque(a0, a1 - p, H - 0.1, H + 3, -11.2, -11, '#4a4441')
}

// ---------------------------------------------------------------- Mansión Real
const MANSION: Punto[] = [[197.1, 45.8], [164.6, 46.5], [163.9, 11.3], [196.4, 10.7]]
function mansion(t: Taller) {
  const ls = lados(MANSION) as Lado[], norte = ls[0], oriente = ls[3], l = t.lienzo('liso', norte), c = t.lienzo('cantera', norte), s = t.lienzo('cantera', oriente), b = t.suelo(190, 47) + 0.05, E = b + 5.1, H = b + 9.6, T = H + 0.95, L = l.largo, W = s.largo
  const A = '#a5aeac', K = '#d9bd9f', M = '#cdb49c', S = '#b39b86', V = '#3f6554'
  const ejes = Array.from({ length: 8 }, (_, i) => 3.7 + i * 3.7), altas = ejes.map((a): Hueco => ({ a, w: 1.25, y: E + 0.12, h: 2.85, arco: 0.26 })), bajas = ejes.map((a): Hueco => ({ a, w: 1.65, y: b, h: 3.15, arco: 0.24 }))
  pared(l, 0, L, b - 3, H, A, [...altas, ...bajas])
  c.bloque(1.3, L, b - 3, b + 0.95, -0.02, 0.05, S)
  altas.forEach((v, i) => {
    ventana(t, norte, v, { madera: '#4b3a30', travesanos: [0.3, 0.72] }); marco(c, v, 0.32, M, 0, 0.1)
    // Guardapolvo curvo
    const g = new THREE.Shape(); g.moveTo(-1.2, 0).lineTo(-1.2, 0.2).lineTo(-0.85, 0.2).quadraticCurveTo(0, 0.55, 0.85, 0.2).lineTo(1.2, 0.2).lineTo(1.2, 0).lineTo(0.85, 0).quadraticCurveTo(0, 0.33, -0.85, 0).closePath()
    c.bloque(v.a - 0.94, v.a + 0.94, E + 3, E + 3.5, 0, 0.075, M).pon(saca(g, 0.42), S, v.a, E + 3.4, 0)
    if (i) balcon(c, v.a - 1.3, v.a + 1.3, E + 0.1, S, 0.72, [true, true], 0.32)
  })
  bajas.forEach((v, i) => { if (i === 2) puerta(t, norte, v, '#5a3a28'); else puerta(t, norte, v, V, true); marco(c, v, 0.3, M, 0, 0.1); c.bloque(v.a - v.w / 2 - 0.3, v.a - v.w / 2, b - 3, b + 1, 0.04, 0.12, S).bloque(v.a + v.w / 2, v.a + v.w / 2 + 0.3, b - 3, b + 1, 0.04, 0.12, S).bloque(v.a - v.w / 2, v.a + v.w / 2, b - 3, b, 0.04, 0.14, S) })
  // Costado de cantera ocre
  const lat = Array.from({ length: 9 }, (_, i) => W - 3.5 - i * 3.65), arriba = lat.map((a): Hueco => ({ a, w: 1.3, y: E + 0.12, h: 2.9 })), abajo = lat.map((a): Hueco => ({ a, w: 1.75, y: b, h: 3.1, arco: 0.3 }))
  pared(s, 0, W, t.base(MANSION) - 3, H, K, [...arriba, ...abajo])
  arriba.forEach((v, i) => { ventana(t, oriente, v, { madera: '#4b3a30', travesanos: [0.3, 0.72] }); marco(s, v, 0.24, M, 0, 0.1); s.bloque(v.a - 0.95, v.a + 0.95, E + 3.25, E + 3.5, 0, 0.1, M).moldura(v.a - 1.1, v.a + 1.1, E + 3.75, 0.25, 0.32, 0, M); balcon(s, v.a - 1.25, v.a + 1.25, E + 0.1, S, 0.6, [true, true], i > 3 ? 0.5 : 0.34) })
  abajo.forEach(v => { puerta(t, oriente, v, V, true); molduras(s, v, M, 0.18) })
  s.moldura(0, W - 1.4, E + 0.02, 0.26, 0.2, 0, M)
  // Esquina de cantera a todo lo alto y balcón que arranca en ella
  for (const [q, a0, a1] of [[c, 0, 1.3], [s, W - 1.3, W]] as [Lienzo, number, number][]) {
    const u = q === c ? [-0.13, a1] : [a0, a1 + 0.12]
    q.bloque(u[0], u[1], b + 1.2, E - 0.2, 0, 0.13, K).bloque(u[0], u[1], E + 0.05, H - 0.2, 0, 0.13, K).bloque(q === c ? -0.3 : a0 - 0.15, q === c ? a1 + 0.15 : a1 + 0.29, b - 3, b + 1.2, 0, 0.3, S)
    q.moldura(q === c ? -0.45 : a0 - 0.2, q === c ? a1 + 0.3 : a1 + 0.44, E + (q === c ? 0.054 : 0.05), 0.35, 0.45, 0, S)
  }
  balcon(c, 2.1, 5, E + 0.1, S, 0.72); c.bloque(1.3, 2.1, E - 0.2, E + 0.09, 0, 0.45, S)
  for (const [q, w] of [[c, L], [s, W]] as [Lienzo, number][]) q.moldura(0, w, H + 0.05, 0.26, 0.24, 0, M)
  l.bloque(0, L, H, T, -0.45, 0, A); s.bloque(0, W, H, T, -0.45, 0, K)
  c.moldura(-0.3, L, T + 0.12, 0.3, 0.3, 0, M); s.moldura(0, W + 0.3, T + 0.124, 0.34, 0.34, 0, M)
  veces(8, i => c.pon(new THREE.CylinderGeometry(0.15, 0.17, 0.95, 8).rotateX(Math.PI / 2 + 0.1), S, 1.9 + i * 3.85, H + 0.32, 0.45))
  farol(c, 1.7, E - 0.75); farol(c, 18.5, E - 0.75)
  volumen(t, MANSION, { y0: b, y1: H - 0.1, color: '#d8c8b4', clase: 'liso', pretil: 1 }, [0, 3])
  // Cuartos de azotea y tinacos
  t.liso.caja(9, 5, H - 0.1, H + 2.3, 171, -18, '#e4d7c4').caja(5, 4, H - 0.1, H + 1.4, 186, -28, '#c9c1b6')
}

// ---------------------------------------------------------------- Casa porfiriana de la plaza Melchor Ocampo (Modatelas)
const PORFIRIANA: Punto[] = [[62.8, -64.5], [42.2, -64.2], [41.4, -108], [62, -108.3]], PORFIRIANA_FONDO: Punto[] = [[62, -108.3], [41.4, -108], [41, -125.8], [61.7, -126.1]]
function porfiriana(t: Taller) {
  const lado = (lados(PORFIRIANA) as Lado[])[0], l = t.lienzo('liso', lado), L = l.largo, x = L / 2, b = t.suelo(52, -63) + 0.1, E = b + 5.2, H = b + 9.7
  const K = '#e6dccd', M = '#ddd0bd', S = '#c9b9a4', W = '#5a3a30'
  const altas = [-7.7, -4.2, 4.2, 7.7].map((d): Hueco => ({ a: x + d, w: 1.25, y: E + 0.35, h: 2.55 })), centro: Hueco = { a: x, w: 2.2, y: E + 0.35, h: 2.55 }, locales = [-7.4, -3.7, 0, 3.7, 7.4].map((d): Hueco => ({ a: x + d, w: 2.8, y: b, h: 3.3 }))
  pared(l, 0, L, b - 3, H, K, [...altas, centro, ...locales])
  for (const y of [1.1, 2, 2.9, 3.8]) l.bloque(0, L, E + y, E + y + 0.035, 0, 0.012, S)
  for (const v of [...altas, centro]) {
    const g = v === centro, r = v.w / 2 + 0.55
    ventana(t, lado, v, { madera: W, travesanos: [0.74] }); marco(l, v, 0.27, M, 0, 0.13)
    l.moldura(v.a - r, v.a + r, v.y + v.h + 0.62, 0.3, 0.34, 0, M)
    // Frontón curvo con talla y un pináculo a cada lado
    const s = new THREE.Shape(); s.moveTo(-r * 0.75, 0).quadraticCurveTo(-r * 0.45, 0.12, -r * 0.35, 0.45).quadraticCurveTo(0, g ? 1.05 : 0.8, r * 0.35, 0.45).quadraticCurveTo(r * 0.45, 0.12, r * 0.75, 0).closePath()
    l.pon(saca(s, 0.24), M, v.a, v.y + v.h + 0.62, 0); for (const [d, q] of [[0, 0.17], [-0.32, 0.1], [0.32, 0.1]]) l.pon(disco(q, 0.1), K, v.a + d, v.y + v.h + (d ? 0.82 : 0.92), 0.26)
    for (const q of [-1, 1]) l.pon(new THREE.ConeGeometry(0.09, 0.42, 6), M, v.a + q * (r - 0.12), v.y + v.h + 0.84, 0.18)
    if (!g) balcon(l, v.a - 1.15, v.a + 1.15, E + 0.3, S, 0.55)
  }
  for (const d of [-0.38, 0.38]) l.bloque(x + d - 0.09, x + d + 0.09, centro.y, centro.y + 1.9, -0.3, -0.16, W)
  // Balcón central de piedra con balaustres y ménsulas
  l.bloque(x - 2, x + 2, E - 0.05, E + 0.3, 0, 1, M); balaustres(l, x - 1.75, x + 1.75, E + 0.3, 0.95, M, 0.82, 0.3)
  for (const q of [-1, 1]) { l.bloque(x + q * 1.85 - 0.17, x + q * 1.85 + 0.17, E + 0.3, E + 1.35, 0.62, 1, M).bloque(x + q * 1.85 - 0.12, x + q * 1.85 + 0.12, E + 0.3, E + 1.2, 0, 0.62, M).bloque(x + q * 1.5 - 0.2, x + q * 1.5 + 0.2, E - 0.65, E - 0.05, 0, 0.7, M) }
  // Marquesina oscura y vitrinas; la planta baja no se ve completa en las fotos
  l.bloque(0.3, L - 0.3, E - 0.72, E - 0.5, 0, 1.35, '#3c4540').bloque(0.3, L - 0.3, E - 0.98, E - 0.72, 1.2, 1.35, '#2f3733')
  for (const v of locales) { t.lienzo('vidrio', lado).bloque(v.a - 1.4, v.a + 1.4, v.y, v.y + v.h, -0.4, -0.32, '#5b6a70'); for (const d of [-1.36, 0, 1.36]) l.bloque(v.a + d - 0.05, v.a + d + 0.05, v.y, v.y + v.h, -0.32, -0.24, NEGRO); marco(l, v, 0.2, M, 0, 0.1) }
  for (const a of [0.35, L - 0.35]) l.bloque(a - 0.35, a + 0.35, b, H - 0.5, 0, 0.13, M)
  l.bloque(0, L, b - 3, b + 0.15, 0, 0.1, S).moldura(0, L, H - 0.65, 0.2, 0.14, 0, M).moldura(-0.2, L + 0.2, H + 0.05, 0.45, 0.6, 0, M)
  veces(Math.round(L / 0.55), i => l.bloque(0.2 + i * 0.55, 0.44 + i * 0.55, H - 0.52, H - 0.38, 0, 0.3, M))
  // Pretil de balaustres y copete curvo
  const dados = [0.4, x - 6, x - 2.5, x + 2.5, x + 6, L - 0.4]
  for (const a of dados) { l.bloque(a - 0.3, a + 0.3, H + 0.05, H + 1.12, -0.45, 0.03, K).bloque(a - 0.36, a + 0.36, H + 1.12, H + 1.24, -0.5, 0.09, M); copa(l, a, H + 1.24, 1.15, M, -0.2) }
  for (const [i, j] of [[0, 1], [1, 2], [3, 4], [4, 5]]) balaustres(l, dados[i] + 0.3, dados[j] - 0.3, H + 0.05, 1.05, M)
  const s = new THREE.Shape(); s.moveTo(-2.2, 0).lineTo(-2.2, 1.75).lineTo(-1.35, 1.75).quadraticCurveTo(-0.95, 1.85, -0.75, 2.5).quadraticCurveTo(-0.4, 3, 0, 3).quadraticCurveTo(0.4, 3, 0.75, 2.5).quadraticCurveTo(0.95, 1.85, 1.35, 1.75).lineTo(2.2, 1.75).lineTo(2.2, 0).closePath()
  l.pon(saca(s, 0.5), K, x, H + 0.05, -0.45).bloque(x - 2.3, x + 2.3, H + 1.68, H + 1.84, -0.5, 0.16, M); l.pon(disco(0.42, 0.14, 14), M, x, H + 2.35, 0.08).pon(disco(0.28, 0.2, 14), S, x, H + 2.35, 0.08)
  l.bloque(x - 1.7, x + 1.7, H + 0.45, H + 1.4, 0.05, 0.09, M).bloque(x - 0.35, x + 0.35, H + 3, H + 3.2, -0.4, 0.05, M)
  for (const q of [-1, 1]) copa(l, x + q * 1.95, H + 1.84, 1.15, M, -0.2)
  volumen(t, PORFIRIANA, { y0: b, y1: H - 0.1, color: '#dccfbb', clase: 'liso' }, [0])
  volumen(t, PORFIRIANA_FONDO, { y0: t.base(PORFIRIANA_FONDO), y1: b + 6.6, color: '#d5c6b1', clase: 'liso', techo: '#c9c5bd' })
}

const A = '#c9b3a3'
export const OBRAS: Obra[] = [
  { id: 'palacio-justicia', centro: [-177, -62], haz: justicia },
  { id: 'anexo-justicia', centro: [-155, -62], haz: anexo },
  { id: 'museo-regional', centro: [-216, -62], haz: regional },
  { id: 'palacio-municipal', centro: [-314, -60], haz: municipal },
  { id: 'casa-blanca-allende', centro: [-126, -62], haz: casaBlanca },
  { id: 'portal-aldama-poniente', centro: [-87, -62], haz: t => casaPortal(t, ALDAMA1, { norte: 7, costado: { i: 0 }, arcos: 3, pisos: 2, alto: 9.4, vanos: 3, K: A, M: '#d8c5b6', remate: 'liso', ceja: 'recta' }) },
  { id: 'portal-aldama-2', centro: [-70, -62], haz: t => casaPortal(t, ALDAMA2, { norte: 0, arcos: 6, pisos: 2, alto: 9.8, vanos: 6, K: '#cfb09c', M: '#dcc5b3', remate: 'copas', ceja: 'fronton' }) },
  { id: 'portal-aldama-3', centro: [-41, -62], haz: t => casaPortal(t, ALDAMA3, { norte: 3, arcos: 8, pisos: 2, alto: 10, vanos: 8, K: '#c6ada0', M: '#d8c6b8', remate: 'balaustres', ceja: 'recta', patios: [[[-48.8, -78.6], [-39.4, -78.7], [-39.6, -89.9], [-49, -89.7]]] }) },
  { id: 'portal-aldama-oriente', centro: [-17, -62], haz: t => casaPortal(t, ALDAMA4, { norte: 5, costado: { i: 4, fin: true }, arcos: 4, pisos: 1, alto: 6.2, vanos: 4, K: '#cdb5a2', M: '#d9c6b5', remate: 'liso', patios: [[[-23.9, -75.7], [-19.3, -75.7], [-19.4, -93.9], [-24, -93.8]]] }) },
  { id: 'juaninos', centro: [98, 18], haz: juaninos },
  { id: 'casona-morelos-sur', centro: [96, -30], haz: casona },
  { id: 'mansion-real', centro: [181, 44], haz: mansion },
  { id: 'casa-porfiriana-ocampo', centro: [52, -66], haz: porfiriana },
]
