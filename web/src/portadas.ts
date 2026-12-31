import * as THREE from 'three'
import { CANTERA, CLARA, HIERRO, HUECO, Modelo, OSCURA } from './modelo'
import { azotea, lados, Lienzo, recta, type Punto } from './palacios'
import { aEscala, campanario, facetas, perillon, planta } from './torres'
import { labrada, santo, Talla, venera } from './talla'

/** Portadas de los templos del centro, en metros desde el punto de cada modelo. La composición sigue fotos publicadas. */
const PALIDA = '#e6d9ca', VIDRIO = '#2c3138'
type Vec = [number, number]
const curva = (p: Vec[]) => new THREE.Shape(p.map(q => new THREE.Vector2(...q)))
const losa = (s: THREE.Shape, fondo: number) => new THREE.ExtrudeGeometry(s, { depth: fondo, bevelEnabled: false, curveSegments: 8 })

/** Óculo con marco moldurado. */
function oculo(l: Lienzo, a: number, y: number, rx: number, ry: number, f = 0) {
  l.pon(new THREE.CircleGeometry(1, 24).scale(rx, ry, 1), VIDRIO, a, y, f + 0.03)
  for (const [k, g] of [[1.12, 0.12], [1.34, 0.09]]) l.pon(new THREE.TorusGeometry(1, g / rx, 6, 26).scale(rx * k, ry * k, 1), CLARA, a, y, f + 0.05)
}
/** Ventana con marco, reja o vidriera y cornisa. */
function ventana(l: Lienzo, a: number, w: number, y0: number, y1: number, f = 0) {
  l.bloque(a - w / 2, a + w / 2, y0, y1, f, f + 0.03, VIDRIO)
  for (const s of [-1, 1]) l.bloque(a + s * (w / 2 + 0.16) - 0.16, a + s * (w / 2 + 0.16) + 0.16, y0 - 0.2, y1 + 0.32, f, f + 0.26, CLARA)
  l.bloque(a - w / 2, a + w / 2, y1, y1 + 0.32, f, f + 0.26, CLARA).moldura(a - w / 2 - 0.5, a + w / 2 + 0.5, y0 - 0.15, 0.3, 0.42, f)
  for (let i = 1; i < 6; i++) l.bloque(a - w / 2 + w * i / 6 - 0.02, a - w / 2 + w * i / 6 + 0.02, y0, y1, f + 0.05, f + 0.09, HIERRO)
  for (let i = 1; i < 5; i++) l.bloque(a - w / 2, a + w / 2, y0 + (y1 - y0) * i / 5 - 0.02, y0 + (y1 - y0) * i / 5 + 0.02, f + 0.05, f + 0.09, HIERRO)
}
/** Relieve grande en piedra pálida dentro de su marco. */
function cuadro(l: Lienzo, capa: Talla, a: number, w: number, y0: number, y1: number, f = 0) {
  l.labra(capa, a - w / 2, a + w / 2, y0, y1, f + 0.12, PALIDA).bloque(a - w / 2, a + w / 2, y0, y1, f, f + 0.1, CANTERA)
  for (const s of [-1, 1]) l.bloque(a + s * w / 2 - 0.12, a + s * w / 2 + 0.12, y0 - 0.12, y1 + 0.12, f, f + 0.24, CLARA)
  l.bloque(a - w / 2, a + w / 2, y1 - 0.1, y1 + 0.12, f, f + 0.24, CLARA).bloque(a - w / 2, a + w / 2, y0 - 0.12, y0 + 0.1, f, f + 0.24, CLARA)
}
/** Entablamento que resalta sobre cada apoyo, con friso labrado entre ellos. */
function entablamento(l: Lienzo, a0: number, a1: number, y: number, apoyos: number[], ancho: number, vuelo = 0.5, alto = 0.9) {
  l.bloque(a0, a1, y - alto, y - 0.34, 0, 0.16, CANTERA).friso(a0 + 0.05, a1 - 0.05, y - alto + 0.06, y - 0.38, 0.18, CLARA).moldura(a0 - 0.12, a1 + 0.12, y, 0.38, vuelo)
  for (const a of apoyos) l.bloque(a - ancho / 2, a + ancho / 2, y - alto, y - 0.34, 0, vuelo * 0.86, CLARA).labra(Talla.escudo, a - ancho * 0.42, a + ancho * 0.42, y - alto + 0.05, y - 0.38, vuelo * 0.86 + 0.015).moldura(a - ancho / 2 - 0.08, a + ancho / 2 + 0.08, y, 0.38, vuelo * 1.6)
}

/** Catedral: tres calles y tres cuerpos con pilastras tableradas; en piedra pálida, la Transfiguración y dos escenas de la Adoración. */
export function portadaCatedral(m: Modelo) {
  const l = new Lienzo(m, [9.7, 23.4], [-9.7, 23.4], 22), c = 9.7, C1 = 8, L2 = 13.9, L3 = 17.6, C2 = 15.2, C3 = 21.2
  // Calles laterales
  for (const s of [-1, 1]) {
    const a = c + s * 7.05, dentro = c + s * 4.75, fuera = c + s * 9.5
    l.porton(a, 0.35, 2.1, 4.5).bloque(a - 1.4, a + 1.4, 0, 0.35, 0, 0.9, OSCURA)
    const ap = [a - 1.95, a + 1.95]
    for (const p of ap) l.pilastra(p, 0, C1 - 0.9, 0.62, CLARA, 0.34).pilastra(p, C1, L2 - 0.9, 0.56, CLARA, 0.3).pilastra(p, L2, L3 - 0.8, 0.5, CLARA, 0.28)
    entablamento(l, Math.min(dentro, fuera), Math.max(dentro, fuera), C1, ap, 0.74)
    entablamento(l, Math.min(dentro, fuera), Math.max(dentro, fuera), L2, ap, 0.68)
    entablamento(l, Math.min(dentro, fuera), Math.max(dentro, fuera), L3, ap, 0.62, 0.42, 0.76)
    l.friso(a - 1.3, a + 1.3, 6.25, 6.95, 0.05)
    cuadro(l, Talla.adoracion, a, 2.5, C1 + 0.3, C1 + 3.05)
    oculo(l, a, C1 + 4.12, 0.62, 0.56)
    cuadro(l, Talla.escudo, a, 1.7, L2 + 0.35, L2 + 2.6)
    // Remate mixtilíneo
    l.pon(losa(curva([[-2.5, 0], [2.5, 0], [2.4, 0.5], [1.7, 0.7], [1.25, 1.5], [0.7, 1.75], [0, 2.3], [-0.7, 1.75], [-1.25, 1.5], [-1.7, 0.7], [-2.4, 0.5]]), 1), CANTERA, a, L3, -0.8)
    l.labra(Talla.concha, a - 0.75, a + 0.75, L3 + 0.3, L3 + 1.5, 0.22).jarron(a, L3 + 2.2, 1.9, -0.3)
    for (const q of ap) l.jarron(q, L3, 1.7, 0.1)
  }
  // Calle central
  l.bloque(c - 4.6, c + 4.6, 0, C3, -0.2, 0.42, CANTERA)
  const F = 0.42, en = new Lienzo(m, [9.7, 23.4 + F], [-9.7, 23.4 + F], 22)
  en.porton(c, 0.4, 3, 6.4).bloque(c - 2.2, c + 2.2, 0, 0.4, 0, 1.1, OSCURA)
  const dobles = [-4.2, -3.6, -2.0, 2.0, 3.6, 4.2].map(d => c + d), altos = [-4.2, -3.6, -1.95, 1.95, 3.6, 4.2].map(d => c + d)
  for (const p of dobles) en.pilastra(p, 0, C1 - 0.9, 0.5, CLARA, p > c - 3 && p < c + 3 ? 0.5 : 0.36)
  for (const p of altos) en.pilastra(p, C1, C2 - 0.9, 0.48, CLARA, 0.36).pilastra(p, C2, C3 - 0.9, 0.46, CLARA, 0.32)
  entablamento(en, c - 4.6, c + 4.6, C1, dobles, 0.58, 0.55)
  entablamento(en, c - 4.6, c + 4.6, C2, altos, 0.56, 0.55)
  entablamento(en, c - 4.6, c + 4.6, C3, altos, 0.54, 0.55)
  for (const s of [-1, 1]) {
    const a = c + s * 2.8, k = s > 0 ? 4 : 1
    en.nicho(a, 1.5, 0.78, 2.15, k).labra(Talla.escudo, a - 0.4, a + 0.4, 4.35, 5.5, 0.03).labra(Talla.hojas, a - 0.4, a + 0.4, 5.75, 6.8, 0.03)
    en.nicho(a, C1 + 1.5, 0.8, 2.2, k + 1).labra(Talla.hojas, a - 0.42, a + 0.42, C1 + 4.4, C1 + 6, 0.03, CLARA, 1, 2)
    en.nicho(a, C2 + 1.4, 0.8, 2.1, k + 2).labra(Talla.escudo, a - 0.4, a + 0.4, C2 + 4, C2 + 4.95, 0.03)
  }
  cuadro(en, Talla.cristo, c, 3.1, C1 + 0.45, C1 + 5.9, 0.06)
  oculo(en, c, C2 + 1.75, 0.95, 1.15, 0.05)
  cuadro(en, Talla.escudo, c, 2.3, C2 + 3.25, C2 + 5, 0.04)
  // Coronamiento: tres lóbulos y la imagen más alta
  en.pon(losa(curva([[-4.6, 0], [4.6, 0], [4.6, 0.6], [3.7, 0.75], [3.4, 1.6], [2.4, 1.85], [2, 1.2], [1.6, 1.9], [1.3, 3.1], [0.8, 3.7], [0, 3.95], [-0.8, 3.7], [-1.3, 3.1], [-1.6, 1.9], [-2, 1.2], [-2.4, 1.85], [-3.4, 1.6], [-3.7, 0.75], [-4.6, 0.6]]), 1.2), CANTERA, c, C3, -1)
  en.nicho(c, C3 + 0.75, 1, 2.1, 9, 0.2)
  for (const s of [-1, 1]) { en.labra(Talla.concha, c + s * 2.9 - 0.55, c + s * 2.9 + 0.55, C3 + 0.4, C3 + 1.4, 0.23); for (const d of [4.25, 3, 1.9]) en.jarron(c + s * d, C3 + (d > 4 ? 0.6 : d > 2.5 ? 1.75 : 1.4), d > 4 ? 2.4 : 1.7, -0.3) }
  en.jarron(c, C3 + 3.9, 2.2, -0.4)
}
/** Portada lateral del crucero: `s` es 1 al oriente y -1 al poniente. Tres cuerpos, óculo y remate mixtilíneo con copas. */
export function portadaCrucero(m: Modelo, s: number) {
  const l = new Lienzo(m, [s * 15.25, s > 0 ? -23.3 : -9.9], [s * 15.25, s > 0 ? -9.9 : -23.3], 21), L = l.largo, c = L / 2, C1 = 8, C2 = 15, C3 = 21
  // Machones de esquina, más salidos que la portada
  for (const a of [0.75, L - 0.75]) {
    l.bloque(a - 0.85, a + 0.85, -2, C3 + 0.4, -0.6, 0.75, CANTERA).moldura(a - 1.1, a + 1.1, C3 + 0.9, 0.55, 1, 0).moldura(a - 1, a + 1, C2, 0.4, 1.05, 0)
    const [x, z] = l.en(a, 0)
    perillon(m, x, z, C3 + 0.9, 3)
  }
  l.bloque(1.6, L - 1.6, -2, C3, 0, 0.12, CANTERA)
  l.porton(c, 0.4, 2.5, 5.4, 0.12).bloque(c - 2, c + 2, -1, 0.4, 0, 1.3, OSCURA)
  const ap = [-4.1, -3.1, -2.1, 2.1, 3.1, 4.1].map(d => c + d)
  for (const a of ap) l.pilastra(a, 0, C1 - 0.9, 0.55, CLARA, 0.4).pilastra(a, C1, C2 - 0.9, 0.5, CLARA, 0.36).pilastra(a, C2, C3 - 0.9, 0.46, CLARA, 0.32)
  for (const y of [C1, C2, C3]) entablamento(l, 1.6, L - 1.6, y, ap, 0.6, 0.5)
  cuadro(l, Talla.cristo, c, 2.4, C1 + 0.5, C1 + 5.6, 0.12)
  oculo(l, c, C2 + 1.5, 1.05, 0.72, 0.12)
  cuadro(l, Talla.escudo, c, 1.9, C2 + 2.9, C2 + 4.7, 0.12)
  l.pon(losa(curva([[-4.6, 0], [4.6, 0], [4.6, 0.7], [3.6, 0.8], [3.3, 1.5], [2.1, 1.6], [1.8, 2.7], [1.1, 3], [0.7, 3.6], [-0.7, 3.6], [-1.1, 3], [-1.8, 2.7], [-2.1, 1.6], [-3.3, 1.5], [-3.6, 0.8], [-4.6, 0.7]]), 1), CANTERA, c, C3, -0.7)
  cuadro(l, Talla.escudo, c, 2.2, C3 + 0.45, C3 + 2.5, 0.31)
  for (const [d, y, h] of [[-4.1, 0.7, 1.6], [4.1, 0.7, 1.6], [-2.7, 1.5, 1.5], [2.7, 1.5, 1.5], [0, 3.6, 2]]) { const [x, z] = l.en(c + d, -0.2); perillon(m, x, z, C3 + y, h) }
}

/** Rejas del atrio: arco de forja con roleos entre pilares. */
export function forja(m: Modelo, x: number, y: number, z: number, r: number) {
  for (const [k, g] of [[0.97, 0.06], [0.74, 0.04], [0.5, 0.04], [0.27, 0.04]]) m.add(new THREE.TorusGeometry(r * k, g, 5, 26, Math.PI), HIERRO, x, y, z)
  for (const [k, n, t] of [[0.86, 13, 0.1], [0.62, 10, 0.105], [0.385, 6, 0.105]]) for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n
    m.add(new THREE.TorusGeometry(r * t, 0.028, 4, 10), HIERRO, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z)
    m.add(new THREE.TorusGeometry(r * t * 0.45, 0.024, 4, 7), HIERRO, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z)
  }
}

/** Las Monjas, con el muro remetido entre la torre y el Palacio Federal: dos portadas gemelas entre contrafuertes, con columnas pareadas, ventana y piñón ochavado con nicho. */
export function portadaMonjas(m: Modelo) {
  const l = new Lienzo(m, [2.6, 3.8], [49.3, 2.7], 13.9), H = 13.9
  l.bloque(0, l.largo, -3, H, -0.9, 0, CANTERA).cornisa(H, 0.3, 0.4).bloque(0, l.largo, -3, 0.9, 0, 0.18, OSCURA)
  // Contrafuertes que rebasan el pretil, con su gárgola
  for (const a of [4.9, 10, 18.6, 27.2, 38, 46]) {
    l.bloque(a - 0.75, a + 0.75, -3, H + 0.35, 0, 1.4, CANTERA).moldura(a - 0.85, a + 0.85, H + 0.6, 0.35, 1.6)
    l.pon(new THREE.CylinderGeometry(0.13, 0.17, 1.5, 6).rotateX(Math.PI / 2 + 0.1), OSCURA, a, H - 0.6, 2)
  }
  for (const a of [2.5, 7.4, 32.5]) { ventana(l, a, 1.7, 8.4, 11); if (a < 10) ventana(l, a, 1.4, 2.4, 4.1) }
  for (const [k, a] of [14.3, 22.9].entries()) {
    const f = 0.35
    l.bloque(a - 3.4, a + 3.4, -2, H, 0, f, CANTERA)
    l.porton(a, 0.25, 2.5, 5.2, f)
    l.labra(Talla.hojas, a - 1.75, a + 1.75, 5.75, 6.35, f + 0.03, CLARA, 5, 0.9)
    for (const s of [-1, 1]) {
      l.bloque(a + s * 2.55 - 0.85, a + s * 2.55 + 0.85, -2, 1.3, 0, f + 0.95, CLARA)
      for (const d of [2.15, 2.95]) {
        l.labra(Talla.tablero, a + s * d - 0.32, a + s * d + 0.32, 0.12, 1.2, f + 0.965).columna(a + s * d, 1.3, 6.35, 0.25, f + 0.55)
        l.columna(a + s * (d - 0.1), 8.3, 11.9, 0.2, f + 0.45, PALIDA)
      }
      l.labra(Talla.hojas, a + s * 1.45 - 0.24, a + s * 1.45 + 0.24, 8.6, 11.6, f + 0.03, CLARA, 1, 5)
      l.pon(labrada(new THREE.CylinderGeometry(0.55, 0.55, 0.14, 20).rotateX(Math.PI / 2), Talla.concha), CLARA, a + s * 2.1, 13.35, f + 0.12)
    }
    entablamento(l, a - 3.4, a + 3.4, 7.45, [a - 2.55, a + 2.55], 1.6, 0.85, 1.1)
    l.moldura(a - 3.3, a + 3.3, 8.3, 0.3, 0.7, f).labra(Talla.friso, a - 1.6, a + 1.6, 7.5, 7.98, f + 0.04, CLARA, 4)
    ventana(l, a, 1.7, 8.95, 11.1, f + 0.04)
    entablamento(l, a - 3.3, a + 3.3, 12.6, [a - 2.45, a + 2.45], 1.5, 0.75, 0.8)
    l.pon(losa(curva([[-3.3, 0], [3.3, 0], [3.3, 0.9], [1.7, 3.2], [-1.7, 3.2], [-3.3, 0.9]]), 1.1), CANTERA, a, 12.6, f - 1.1)
    l.moldura(a - 1.85, a + 1.85, 16.05, 0.32, 0.5, f)
    for (const s of [-1, 1]) l.pon(new THREE.BoxGeometry(2.85, 0.26, 1.5).rotateZ(-s * 0.963), CLARA, a + s * 2.55, 14.7, f - 0.4)
    l.nicho(a, 13, 0.85, 1.8, 11 + k, f).bloque(a - 0.05, a + 0.05, 15.05, 15.72, f, f + 0.12, PALIDA).bloque(a - 0.22, a + 0.22, 15.4, 15.5, f, f + 0.12, PALIDA)
  }
  azotea(m, lados([[2.5, 3.6], [49.3, 2.5], [49.5, 12.9], [15.1, 13.2], [15.2, 19.4], [-0.5, 19.6], [-0.5, 2]]).map(p => p[0]), [], H - 0.5, '#bf8d78')
  for (const p of lados([[-0.5, 2], [49.3, 2.5], [49.5, 12.9], [15.1, 13.2], [15.2, 19.4], [-0.5, 19.6]] as Punto[]).slice(1)) { const t = recta(m, p, H); t.bloque(0, t.largo, -3, H, -0.6, 0, CANTERA).cornisa(H, 0.3, 0.35) }
}

/** San José: calle central de pilastras apretadas, ventana de arco, relieve y reloj en el remate. */
export function portadaSanJose(m: Modelo) {
  const H = 18, K = 1.26, nave: Punto[] = [[-5, 6.1], [-4.6, -8.2], [20.9, -6.7], [21.2, -12.1], [35.6, -11.3], [35.3, -5.9], [43.4, -5.4], [42.6, 9], [34.6, 8.5], [34.3, 13.7], [19.7, 12.9], [20.1, 7.6]]
  for (const p of lados(nave)) { const t = recta(m, p, H); t.bloque(0, t.largo, -4, H, -0.6, 0, CANTERA).cornisa(H, 0.35, 0.4); if (t.largo > 12) for (let a = 4; a < t.largo - 2; a += 6) ventana(t, a, 1.6, 11.6, 14.6) }
  azotea(m, nave, [], H - 0.5, '#bf8d78')
  // Se ve desde el poniente: la izquierda es el norte
  new Lienzo(m, [-5.35, 6.5], [-5.35, -8.1], 17).bloque(0, 14.6, -4, 16.4 * K, -1.2, 0, CANTERA)
  aEscala(m, K, -5.35, 0.8, m => {
  const l = new Lienzo(m, [-5.35, 6.5], [-5.35, -8.1], 17), c = l.largo / 2, r = 5.3
  l.bloque(c - r, c + r, -1, 16.4, 0, 0.3, CANTERA)
  l.porton(c, 0.3, 2.8, 5.6, 0.3).bloque(c - 2.4, c + 2.4, 0, 0.3, 0, 1.4, OSCURA)
  const ap = [-4.8, -3.7, -2.6, 2.6, 3.7, 4.8].map(d => c + d)
  for (const a of ap) l.pilastra(a, 0, 6.5, 0.62, CLARA, 0.62).pilastra(a, 7.4, 11.1, 0.56, CLARA, 0.58).pilastra(a, 12, 15.5, 0.5, CLARA, 0.54)
  entablamento(l, c - r, c + r, 7.4, ap, 0.74, 0.8); entablamento(l, c - r, c + r, 12, ap, 0.68, 0.75); entablamento(l, c - r, c + r, 16.4, ap, 0.62, 0.75)
  for (const s of [-1, 1]) for (const d of [3.15, 4.25]) for (const [y0, y1] of [[1.6, 5.6], [8.3, 10.5], [12.7, 14.9]]) l.labra(Talla.tablero, c + s * d - 0.2, c + s * d + 0.2, y0, y1, 0.32)
  // Ventana de medio punto con peana de roleos
  l.pon(new THREE.CircleGeometry(1.05, 20, 0, Math.PI), VIDRIO, c, 9.9, 0.34).bloque(c - 1.05, c + 1.05, 8.2, 9.9, 0.3, 0.34, VIDRIO)
  l.pon(new THREE.TorusGeometry(1.24, 0.2, 6, 18, Math.PI), CLARA, c, 9.9, 0.42)
  for (const s of [-1, 1]) l.bloque(c + s * 1.24 - 0.2, c + s * 1.24 + 0.2, 8.1, 9.9, 0.3, 0.58, CLARA)
  for (let i = -3; i <= 3; i++) l.bloque(c + i * 0.3 - 0.018, c + i * 0.3 + 0.018, 8.2, 9.9 + Math.sqrt(1.1 - (i * 0.3) ** 2), 0.36, 0.4, HIERRO)
  l.labra(Talla.friso, c - 1.9, c + 1.9, 7.5, 8.05, 0.5, CLARA, 4)
  cuadro(l, Talla.adoracion, c, 2.6, 12.45, 15.3, 0.3)
  // Remate con reloj
  l.pon(losa(curva([[-3.4, 0], [3.4, 0], [3.2, 0.7], [2, 1.1], [1.75, 2.6], [1.1, 3.6], [0, 3.95], [-1.1, 3.6], [-1.75, 2.6], [-2, 1.1], [-3.2, 0.7]]), 1.1), CANTERA, c, 16.4, -0.8)
  l.pon(new THREE.CylinderGeometry(1.05, 1.05, 0.2, 28).rotateX(Math.PI / 2), OSCURA, c, 18.4, 0.36).pon(new THREE.CylinderGeometry(0.88, 0.88, 0.22, 28).rotateX(Math.PI / 2), '#f4efe2', c, 18.4, 0.4)
  for (let i = 0; i < 12; i++) l.pon(new THREE.BoxGeometry(0.05, 0.14, 0.03).translate(0, 0.72, 0).rotateZ(i * Math.PI / 6), HUECO, c, 18.4, 0.52)
  l.bloque(c - 0.03, c + 0.03, 18.4, 19, 0.52, 0.55, HUECO).bloque(c, c + 0.42, 18.37, 18.43, 0.52, 0.55, HUECO)
  for (const d of [-4.9, -3.5, 3.5, 4.9]) l.jarron(c + d, 16.4, 1.8, 0)
  l.jarron(c, 20.3, 1.6, -0.2)
  })
}

/** San Francisco: muro liso, arco con medallones, ventana de marco labrado. */
export function portadaSanFrancisco(m: Modelo) {
  const H = 18.5, K = 1.27, t = new Lienzo(m, [-5.7, -4.4], [-5.95, -19.3], H)
  t.bloque(0, t.largo, -3, H, -1, 0, CANTERA).cornisa(H, 0.4, 0.5).moldura(0, t.largo, 6.6 * K, 0.5, 0.55)
  aEscala(m, K, -5.83, 12.3, m => {
  const l = new Lienzo(m, [-5.7, -4.4], [-5.95, -19.3], 14.4), c = 7.9
  l.bloque(c - 3.1, c + 3.1, -2, 6.2, 0, 0.26, CLARA).porton(c, 0.2, 2.5, 4.5, 0.26)
  // Tableros claros en rombo sobre la madera oscura
  l.bloque(c - 1.24, c + 1.24, 0.2, 3.4, 0.2, 0.31, '#4a3022')
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) for (const [e, color] of [[0.36, '#cfc6b4'], [0.25, '#4a3022'], [0.13, '#cfc6b4']] as const) l.pon(new THREE.CircleGeometry(e, 4).scale(1, 0.9, 1), color, c + s * 0.62, 0.65 + j * 0.78, 0.33 + (0.4 - e) * 0.05)
  for (const s of [-1, 1]) {
    l.pilastra(c + s * 2.65, 0, 6.2, 0.6, CLARA, 0.6)
    l.pon(labrada(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20).rotateX(Math.PI / 2), Talla.concha), CLARA, c + s * 1.85, 5.2, 0.34)
    l.jarron(c + s * 2.65, 6.6, 1.5, 0.3).labra(Talla.concha, c + s * 5 - 0.6, c + s * 5 + 0.6, 6.75, 7.55, 0.04)
    // Marco de la ventana
    l.pilastra(c + s * 1.45, 7.7, 11, 0.42, CLARA, 0.3)
  }
  ventana(l, c, 1.7, 8, 10.6)
  l.friso(c - 1.7, c + 1.7, 10.95, 11.4, 0.2).moldura(c - 1.95, c + 1.95, 11.75, 0.35, 0.5)
  l.pon(venera(1.3), CLARA, c, 11.75, 0.14).pon(new THREE.TorusGeometry(1.35, 0.13, 6, 20, Math.PI), CLARA, c, 11.75, 0.14)
  })
}

/** San Agustín: piñón a dos aguas con nicho, ventana coral de medio punto y portada de pilastras pareadas con medallones; al sur, la torrecilla. */
export function portadaSanAgustin(m: Modelo) {
  const H = 19, nave: Punto[] = [[-6, -19.9], [46.5, -20.4], [46.5, -5.3], [-5.8, -4.7]]
  for (const [i, p] of lados(nave).entries()) {
    const t = recta(m, p, H)
    t.bloque(0, t.largo, -4, H, -0.7, 0, CANTERA).cornisa(H - 0.9, 0.35, 0.4).bloque(0, t.largo, H - 0.9, H, -0.4, 0.02, CANTERA)
    if (t.largo < 20) continue
    for (let a = 4; a < t.largo; a += 5.4) t.jarron(a, H, 1.3, -0.2)
    if (i === 0) { for (let a = 7; a < t.largo - 3; a += 8) { ventana(t, a, 1.4, 14, 16.4); t.bloque(a + 3.1, a + 4.4, -4, 16.4, 0, 1.2, CANTERA) } continue }
    // Costado norte: contrafuertes de medio cilindro con su escalón y, entre los dos primeros, la portada lateral
    const L = t.largo, medio = (r: number, y0: number, y1: number, a: number) => t.pon(facetas(new THREE.CylinderGeometry(r, r * 1.04, y1 - y0, 10, 1, false, -Math.PI / 2, Math.PI)), CANTERA, a, (y0 + y1) / 2, 0)
    for (const a of [L - 15.2, L - 24.6, L - 31.4, L - 34.6, L - 42]) {
      medio(1.75, -4, 9.6, a); medio(1.45, 9.6, H - 2, a)
      t.pon(new THREE.CylinderGeometry(1.5, 1.86, 0.4, 14, 1, false, -Math.PI / 2, Math.PI), OSCURA, a, 9.75, 0).pon(new THREE.CylinderGeometry(0.5, 1.6, 0.6, 14, 1, false, -Math.PI / 2, Math.PI), OSCURA, a, H - 1.75, 0)
    }
    for (const a of [L - 28, L - 38.3]) { ventana(t, a, 1.7, 11.2, 14.6) }
    const c = L - 19.9
    t.porton(c, 0.1, 2.5, 4.4).moldura(c - 3, c + 3, 6.6, 0.5, 0.8)
    for (const s of [-1, 1]) t.pilastra(c + s * 2.35, 0, 6.1, 0.6, CLARA, 0.45).pon(new THREE.BoxGeometry(2.6, 0.2, 0.2).rotateZ(-s * 0.75), CLARA, c + s * 1.9, 7.6, 0.1)
    ventana(t, c, 1.5, 8.6, 11.4)
    t.moldura(c - 1.3, c + 1.3, 12.3, 0.4, 0.5).pon(new THREE.TorusGeometry(1.1, 0.14, 5, 14, Math.PI), CLARA, c, 12.3, 0.2)
  }
  azotea(m, nave, [], H - 0.6, '#a8604e')
  const l = new Lienzo(m, [-6.15, -4.8], [-6.35, -20], H), c = 6
  l.bloque(0, l.largo, -4, H - 2.2, -1, 0, CANTERA).bloque(0, l.largo, -4, 0.7, 0, 0.18, OSCURA)
  // Piñón: hombro bajo a los lados y vértice sobre el nicho
  l.pon(losa(curva([[0, 0], [9.9, 0], [9.9, 0.9], [c, 5.6], [1.3, 1.8], [0, 1.8]]), 1), CANTERA, 0, H - 2.2, -1)
  l.moldura(-0.1, 1.5, H - 0.3, 0.35, 0.4)
  for (const [s, x0, y0] of [[-1, 1.3, H - 0.4], [1, 9.9, H - 1.3]]) {
    const y1 = H + 3.4, d = Math.hypot(c - x0, y1 - y0)
    l.pon(new THREE.BoxGeometry(d, 0.34, 1.5).rotateZ(-s * Math.atan2(y1 - y0, Math.abs(c - x0))), CLARA, (x0 + c) / 2, (y0 + y1) / 2 + 0.1, -0.35)
  }
  l.jarron(c, H + 3.4, 1.2, -0.3)
  // Portada
  const E = 8.4
  l.bloque(c - 5.6, c + 5.6, -2, E - 1, 0, 0.22, CANTERA).porton(c, 0.15, 3.1, 6.3, 0.22)
  const ap = [-5.2, -2.75, 2.75, 5.2].map(d => c + d)
  for (const a of ap) l.pilastra(a, 0, E - 1, 0.7, CLARA, 0.6)
  entablamento(l, c - 5.6, c + 5.6, E, ap, 0.85, 0.7, 1)
  for (const s of [-1, 1]) { oculo(l, c + s * 3.98, 5.1, 0.45, 0.62, 0.22); l.jarron(c + s * 5.2, E, 1.8, 0.35).jarron(c + s * 2.75, E, 1, 0.35) }
  // Ventana coral de medio punto entre pilastrillas, con repisa y cornisa
  l.pon(new THREE.CircleGeometry(0.95, 18, 0, Math.PI), VIDRIO, c, 13.4, 0.04).bloque(c - 0.95, c + 0.95, 11, 13.4, 0, 0.04, VIDRIO)
  l.pon(new THREE.TorusGeometry(1.1, 0.16, 6, 18, Math.PI), CLARA, c, 13.4, 0.08).moldura(c - 2, c + 2, 11, 0.4, 0.55)
  for (const s of [-1, 1]) l.bloque(c + s * 1.1 - 0.16, c + s * 1.1 + 0.16, 11, 13.4, 0, 0.22, CLARA).pilastra(c + s * 1.65, 11, 15.4, 0.36, CLARA, 0.26).jarron(c + s * 1.65, 16, 0.9, 0.2)
  for (let i = -2; i <= 2; i++) l.bloque(c + i * 0.35 - 0.02, c + i * 0.35 + 0.02, 11, 13.4 + Math.sqrt(0.9 - (i * 0.35) ** 2), 0.05, 0.09, HIERRO)
  l.friso(c - 1.45, c + 1.45, 14.85, 15.35, 0.1).moldura(c - 2.2, c + 2.2, 16, 0.5, 0.65)
  l.nicho(c, 16.7, 1.15, 2.7, 21, 0.02).pon(venera(1.05), CLARA, c, 19.45, 0.06)
  // Torrecilla de un arco por cara, con crestería de pináculos
  const [x, z] = l.en(12.45, -2.72), w = 5.4
  m.caja(w, w, H - 3, 20.6, x, z)
  for (const [y, v] of [[17.2, 0.25], [20.6, 0.35]]) for (const p of lados(planta(x, z, w))) recta(m, p, y).moldura(-v, w + v, y, 0.35, v)
  l.bloque(9.7, l.largo, H - 2.2, 17.2, -1, 0, CANTERA)
  campanario(m, planta(x, z, 5), { y0: 20.6, y1: 25.6, vanos: 1, luz: 1.9, piso: 0.4, clave: 3.7, vuelo: 0.4, grueso: 0.8, campanas: 1 })
  for (const p of lados(planta(x, z, 5.1))) { const t = recta(m, p, 26); t.bloque(0, t.largo, 25.6, 26.2, -0.3, 0, CLARA); for (const a of [0.15, 1.75, 3.35]) t.jarron(a, 26.2, a < 1 ? 1.6 : 1.1, -0.15) }
  m.caja(1, 1, 25.6, 27, x, z)
  perillon(m, x, z, 27, 1.9)
}

/** Ala del convento de San Agustín hacia la plaza: portal de cuatro arcos entre columnas adosadas y cuatro ventanitas arriba. */
export function conventoSanAgustin(m: Modelo) {
  const H = 13.2, cuerpo: Punto[] = [[-5.5, -20.3], [-6, -54.9], [2.4, -55], [2.6, -20.4]]
  for (const p of lados(cuerpo).slice(1)) { const t = recta(m, p, H); t.bloque(0, t.largo, -5, H, -0.6, 0, CANTERA).cornisa(H, 0.3, 0.3) }
  azotea(m, cuerpo, [], H - 0.5, '#a8604e')
  const l = new Lienzo(m, cuerpo[0], cuerpo[1], H), a0 = 1.6, a1 = 17.2, E = 6.2, w = (a1 - a0) / 4
  l.bloque(0, l.largo, -5, H, -0.7, 0, CANTERA).cornisa(H, 0.35, 0.4).moldura(a0 - 0.7, a1 + 0.7, E, 0.55, 0.7).bloque(a0 - 0.5, a1 + 0.5, 0, E - 0.4, 0, 0.18, CANTERA)
  for (let i = 0; i <= 4; i++) {
    const a = a0 + i * w
    l.bloque(a - 0.42, a + 0.42, -1, 0.9, 0, 0.85, CLARA).columna(a, 0.9, E - 0.5, 0.27, 0.5)
    if (i === 4) break
    const c = a + w / 2
    l.pon(new THREE.CircleGeometry(1.25, 18, 0, Math.PI), i % 3 ? HUECO : '#5a3426', c, 3.2, 0.2).bloque(c - 1.25, c + 1.25, 0, 3.2, 0.1, 0.2, i === 1 ? HUECO : '#5a3426')
    l.pon(new THREE.TorusGeometry(1.36, 0.14, 5, 18, Math.PI), CLARA, c, 3.2, 0.24)
    for (const s of [-1, 1]) l.bloque(c + s * 1.4 - 0.16, c + s * 1.4 + 0.16, 0, 3.2, 0.18, 0.34, CLARA).bloque(c + s * 1.4 - 0.24, c + s * 1.4 + 0.24, 3.05, 3.3, 0.18, 0.42, CLARA)
    for (let k = 1; k < 7; k++) l.pon(new THREE.BoxGeometry(0.05, 1.2, 0.04).translate(0, 0.62, 0).rotateZ(Math.PI / 2 - k * Math.PI / 7), HIERRO, c, 3.2, 0.23)
  }
  for (const a of [2.8, 9.2, 15.6, 22, 28.4]) {
    l.bloque(a - 0.42, a + 0.42, 9.3, 10.3, 0, 0.05, HUECO).moldura(a - 1, a + 1, 11.2, 0.3, 0.4).moldura(a - 0.6, a + 0.6, 9.3, 0.2, 0.25)
    for (const s of [-1, 1]) l.bloque(a + s * 0.52 - 0.1, a + s * 0.52 + 0.1, 9.3, 10.4, 0, 0.1, CLARA)
    l.bloque(a - 0.52, a + 0.52, 10.3, 10.5, 0, 0.1, CLARA)
  }
  for (let a = 6; a < l.largo; a += 6.2) l.jarron(a, H, 1.7, -0.3)
  l.vano(21, 1.5, 0, 2.7, { puerta: true }).vano(29, 1.2, 3, 4.8, { reja: true })
}

/** Las Rosas: dos portadas iguales con pilastras pareadas, relieve en piedra pálida y frontón curvo con santos. */
export function portadaRosas(m: Modelo) {
  const l = new Lienzo(m, [-22, -6.2], [22, -6.2], 12)
  l.cornisa(12.05, 0.35, 0.45).bloque(0, 44, -2, 0.8, 0, 0.16, OSCURA)
  for (const x of [-9.8, -5.2]) {
    const a = x + 22, k = x < -7 ? 31 : 34
    l.bloque(a - 2.2, a + 2.2, -2, 12, 0, 0.3, CANTERA).porton(a, 0.2, 1.9, 4.4, 0.3)
    const ap = [a - 1.85, a + 1.85]
    for (const p of ap) l.pilastra(p, 0, 5.3, 0.5, CLARA, 0.62).pilastra(p, 6.2, 9.9, 0.44, CLARA, 0.56)
    entablamento(l, a - 2.2, a + 2.2, 6.2, ap, 0.66, 0.75); entablamento(l, a - 2.2, a + 2.2, 10.8, ap, 0.6, 0.7)
    cuadro(l, k === 31 ? Talla.adoracion : Talla.cristo, a, 2.1, 6.75, 9.45, 0.3)
    l.pon(venera(1.9), CLARA, a, 10.85, 0.36).pon(new THREE.TorusGeometry(1.95, 0.16, 6, 24, Math.PI), CLARA, a, 10.85, 0.36)
    for (const [d, y, h] of [[-1.85, 11, 1.5], [1.85, 11, 1.5], [0, 11.1, 1.7]]) for (const g of santo(h, k + d)) l.pon(g, PALIDA, a + d, y, 0.55)
  }
  for (const a of [5, 23.5, 38]) ventana(l, a, 1.6, 6.8, 9.2)
}
