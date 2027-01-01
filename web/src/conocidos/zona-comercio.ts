import * as THREE from 'three'
import { Uso } from '../cristal'
import { azar } from '../datos'
import { farola } from '../modelo'
import { lados, type Lienzo, type Punto } from '../palacios'
import { Claro } from '../vanos'
import { cuerpo, type Clase, type Obra, type Taller } from './taller'

/** Mercados, plazas y tiendas grandes. Los letreros de marca van como placas lisas de su color: aquí no hay logotipos. */
type Lado = [Punto, Punto]
const RAD = Math.PI / 180, BLANCO = '#eeeeea', CRISTAL = '#5f7884', LAMINA = '#c4c6c8'
const rango = (n: number) => Array.from({ length: n }, (_, i) => i)

// ── Piezas comunes ────────────────────────────────────────────────

/** Punto de la ciudad a `a` metros sobre un lado y `f` hacia afuera. */
const en = (l: Lienzo, a: number, f: number): Punto => { const [x, z] = l.en(a, f); return [x, -z] }
/** Perfil dibujado de costado, [hacia afuera, altura], corrido de a0 a a1. */
function perfil(l: Lienzo, p: [number, number][], a0: number, a1: number, color: string) {
  return l.pon(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: a1 - a0, bevelEnabled: false }).rotateY(-Math.PI / 2), color, a1, 0, 0)
}
/** Silueta dibujada de frente, [a, altura], con espesor de f0 a f1. */
function silueta(l: Lienzo, p: [number, number][], f0: number, f1: number, color: string) {
  return l.pon(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: f1 - f0, bevelEnabled: false }), color, 0, 0, f0)
}
/** Cascarón de cañón con el eje hacia afuera: `r` es medio claro y `sube` la flecha. */
function cascaron(l: Lienzo, a: number, y: number, r: number, sube: number, f0: number, f1: number, color: string, grueso = 0.25, n = 14) {
  const c = (e: number) => rango(n + 1).map(i => { const u = Math.PI * (1 - i / n); return [a + Math.cos(u) * (r - e), y + Math.sin(u) * (sube - e)] as [number, number] })
  return silueta(l, [...c(0), ...c(grueso).reverse()], f0, f1, color)
}
/** Media luna de vidrio o de muro que cierra un cascarón. */
function luneta(l: Lienzo, a: number, y: number, r: number, sube: number, f: number, color: string, n = 14) {
  return l.pon(new THREE.ShapeGeometry(new THREE.Shape(rango(n + 1).map(i => { const u = Math.PI * i / n; return new THREE.Vector2(Math.cos(u) * r, Math.sin(u) * sube) }))), color, a, y, f)
}
/** Lámina acanalada: un paño con costillas verticales. */
function acanalada(l: Lienzo, a0: number, a1: number, y0: number, y1: number, f0: number, f1: number, color: string, costilla: string, paso = 1.3) {
  l.bloque(a0, a1, y0, y1, f0, f1, color)
  const n = Math.max(1, Math.round((a1 - a0) / paso)), w = (a1 - a0) / n
  for (const i of rango(n)) { const g = new THREE.PlaneGeometry(w * 0.32, y1 - y0); l.pon(g, costilla, a0 + (i + 0.5) * w, (y0 + y1) / 2, f1 + 0.03) }
  return l
}
/** Volumen que no llega al suelo, con techo y plafón. */
function volado(t: Taller, k: Clase, contorno: Punto[], y0: number, y1: number, color: string, techo = LAMINA) {
  for (const l of lados(contorno)) { const m = t.lienzo(k, l); m.bloque(0, m.largo, y0, y1 + 0.7, -0.35, 0, color) }
  t.losa(k, contorno, y1, techo); t.losa(k, contorno, y0 + 0.02, '#8f9294')
}
/** Equipos de aire en la azotea. */
function equipos(l: Lienzo, y: number, ...en: [number, number][]) {
  for (const [a, f] of en) l.bloque(a - 1.7, a + 1.7, y - 0.05, y + 1.5, f - 1.2, f + 1.2, '#b4b9ba').bloque(a - 0.7, a + 0.7, y + 1.5, y + 1.75, f - 0.7, f + 0.7, '#7f8688')
}
/** Hileras de tragaluces y juntas de una cubierta de lámina. */
function cubierta(l: Lienzo, y: number, a0: number, a1: number, f0: number, f1: number, n: number, claro = '#eef3f3') {
  const w = (a1 - a0) / n
  for (const i of rango(n)) l.bloque(a0 + (i + 0.44) * w, a0 + (i + 0.56) * w, y - 0.1, y + 0.05, f0, f1, claro)
}
const pilares = (l: Lienzo, en: number[], w: number, y0: number, y1: number, f0: number, f1: number, color: string) => { for (const a of en) l.bloque(a - w / 2, a + w / 2, y0, y1, f0, f1, color) }
function columnas(l: Lienzo, en: number[], r: number, y0: number, y1: number, f: number, color: string) {
  for (const a of en) l.pon(new THREE.CylinderGeometry(r, r, y1 - y0, 10, 1, true), color, a, (y0 + y1) / 2, f)
}
const reparte = (a0: number, a1: number, n: number) => rango(n + 1).map(i => a0 + (a1 - a0) * i / n)
/** Hoja o pétalo plano sobre un muro. */
function hoja(l: Lienzo, w: number, largo: number, c: string, a: number, y: number, giro: number, f: number, n = 12) {
  const p = rango(n + 1).map(i => { const u = i / n * Math.PI * 2; return new THREE.Vector2(Math.cos(u) * largo / 2, Math.sin(u) * w / 2 * (1 - 0.35 * Math.cos(u))) })
  l.pon(new THREE.ShapeGeometry(new THREE.Shape(p)).rotateZ(giro), c, a, y, f)
}
/** Piso que sigue el terreno entre dos orillas, p0-p1 y q0-q1. */
function calle(t: Taller, [p0, p1]: Lado, [q0, q1]: Lado, n: number, color: string) {
  const k = (a: Punto, b: Punto, s: number): Punto => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], pos: number[] = [], m = 2
  const pone = (...c: Punto[]) => { for (const q of c) pos.push(q[0], t.suelo(...q) + 0.14, -q[1]) }
  for (const i of rango(n)) for (const j of rango(m)) {
    const [a, b, c, d] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => k(k(p0, p1, u / n), k(q0, q1, u / n), v / m))
    pone(a, b, c, a, c, d)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  t.liso.add(g, color)
}
/** Camión de caja junto al andén; `giro` en radianes desde el oriente. */
function camion(t: Taller, [x, n]: Punto, giro: number, color: string) {
  const b = t.suelo(x, n) + 0.14, m = t.liso, e = (d: number): [number, number] => [x + Math.cos(giro) * d, -n - Math.sin(giro) * d]
  m.caja(6, 2.4, b + 0.9, b + 3.4, ...e(0), color, giro).caja(1.9, 2.2, b + 0.6, b + 2.6, ...e(4.1), '#eceeee', giro).caja(0.5, 2.05, b + 1.6, b + 2.45, ...e(4.85), '#39454c', giro).caja(8, 1, b + 0.55, b + 0.9, ...e(0.9), '#4a4c4e', giro)
  for (const d of [-1.9, 3.9]) m.caja(0.95, 2.3, b, b + 0.95, ...e(d), '#2f3133', giro)
}
/** Copa podada en bloque sobre su tronco. */
const arbolito = (t: Taller, [x, n]: Punto, h: number, b = t.suelo(x, n)) => void t.arbol(x, n, h, 1, b)
/** Tramos rectos de un muro curvo, de izquierda a derecha para quien lo mira de fuera; acimut desde el norte. */
function tramos([x, y]: Punto, r: number, a0: number, a1: number, n: number): Lado[] {
  const p = rango(n + 1).map(i => { const a = (a1 + (a0 - a1) * i / n) * RAD; return [x + Math.sin(a) * r, y + Math.cos(a) * r] as Punto })
  return p.slice(1).map((q, i) => [p[i], q])
}

/** Trazos de cada letra sobre una cuadrícula de 4 por 6. Solo para los nombres de los mercados públicos. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], B: [[0, 0, 0, 6], [0, 6, 3.4, 6], [3.4, 6, 3.4, 3.2], [0, 3.1, 3.8, 3.1], [3.9, 3, 3.9, 0], [3.9, 0, 0, 0]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]],
  D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]], E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0], [0, 0, 4, 0]],
  M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 1, 0, 5], [0, 5, 1.2, 6], [1.2, 6, 2.8, 6], [2.8, 6, 4, 5], [4, 5, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 1.2, 0], [1.2, 0, 0, 1]],
  P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]], S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]],
  U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]], V: [[0, 6, 2, 0], [2, 0, 4, 6]],
}
/** Letras de barras sobre el muro; `a` es el centro del renglón y `ancha` la proporción de la letra. */
function rotulo(l: Lienzo, texto: string, a: number, y: number, h: number, f: number, color: string, ancha = 0.8, trazo = 0.75) {
  const v = h / 6, u = v * ancha, paso = u * 5.8, L = paso * texto.length - u * 1.8, g = v * trazo
  ;[...texto].forEach((c, i) => LETRAS[c]?.forEach(([x0, y0, x1, y1]) => {
    const dx = (x1 - x0) * u, dy = (y1 - y0) * v
    l.pon(new THREE.BoxGeometry(Math.hypot(dx, dy) + g, g, 0.08).rotateZ(Math.atan2(dy, dx)), color, a + i * paso - L / 2 + (x0 + x1) / 2 * u, y + (y0 + y1) / 2 * v, f)
  }))
}

// ── Mercado de San Juan ───────────────────────────────────────────

function sanJuan(t: Taller) {
  const b = 8.3, m = t.liso, AZUL = '#4c5b86', VERDE = '#4a7560', TEJA = '#9c6f60', FRUTA = ['#d79a58', '#b9665a', '#8fa066', '#d9c27a', '#a8b57c', '#c98663']
  // Los bloques bajos del norte, con pasillos más hundidos entre ellos
  cuerpo(t, [[888, 368], [887.4, 331], [949, 330], [949, 366.9]], { y0: b, y1: b + 5.2, color: BLANCO, pretil: 0.8, techo: '#c9c4ba' })
  for (const [x0, y0, x1, y1] of [[892, 333, 941, 345.6], [892, 352.6, 941, 365]]) m.caja(x1 - x0, y1 - y0, b + 5, b + 6.6, (x0 + x1) / 2, -(y0 + y1) / 2, '#d6cfc4', 0.017)
  cuerpo(t, [[949, 383.6], [949, 330], [986.4, 329.2], [987.3, 384.4]], { y0: 7, y1: b + 6.6, color: '#e3e0da', techo: '#c9c4ba' })
  for (const x of [968, 976, 983]) m.caja(3.6, 30, b + 6.5, b + 7.7, x, -347, TEJA, 0.017)
  m.caja(13, 13, b + 6.5, b + 7.7, 958, -375, '#b8a294', 0.017).caja(18, 17, b + 6.5, b + 8.2, 976, -375, '#d6cfc4', 0.017)
  // Tres naves de lámina a dos aguas, corridas de oriente a poniente
  for (const [p, q, fondo, alero, sube, muro, techo] of [
    [[873, 297.6], [985.7, 296.2], 24, 6.4, 1.8, BLANCO, TEJA], [[888, 321.8], [985.9, 320.4], 9, 6.2, 1.5, BLANCO, '#b9bdbe'], [[898.4, 282.6], [985.6, 280.2], 14.6, 8.8, 1.6, '#dcd6cc', '#b9bdbe'],
  ] as [Punto, Punto, number, number, number, string, string][]) {
    const l = t.lienzo('liso', [p, q]), L = l.largo, y = b + alero
    l.bloque(0, L, 2.4, y, -fondo, 0, muro)
    perfil(l, [[0, y - 0.1], [-fondo / 2, y + sube - 0.1], [-fondo, y - 0.1]], 0, L, muro)
    perfil(l, [[0.5, y - 0.1], [0.5, y + 0.12], [-fondo / 2, y + sube + 0.2], [-fondo - 0.5, y + 0.12], [-fondo - 0.5, y - 0.1], [-fondo / 2, y + sube]], -0.4, L + 0.4, techo)
  }
  cuerpo(t, [[864, 301.5], [864, 295.8], [898.3, 295.2], [898.4, 301]], { y0: b, y1: b + 4.6, color: '#d8cfc4' })
  // Muro del norte: ciego, con gárgolas, guardapolvo azul, letras negras y un mural
  const n = t.lienzo('liso', [[949, 366.9], [888, 368]]), L = n.largo
  n.bloque(0, L, 4.6, b + 1.55, 0, 0.09, AZUL)
  for (const a of reparte(0, L, 7)) n.bloque(Math.max(0, a - 0.06), Math.min(L, a + 0.06), b + 1.55, b + 6, 0, 0.05, '#d3d3cf')
  for (const a of reparte(1.2, L - 1.2, 21)) n.bloque(a - 0.14, a + 0.14, b + 5.3, b + 5.6, 0, 0.6, '#f0f0ec')
  rotulo(n, 'MERCADO MUNICIPAL', 9, b + 4, 0.8, 0.12, '#26262a', 0.62); rotulo(n, 'REVOLUCION', 9.4, b + 2.7, 0.8, 0.12, '#26262a', 0.62)
  n.bloque(35.6, 39.6, b + 1.7, b + 5.9, 0, 0.07, '#f0a3c0')
  // Hojas, flor, sandía y plátano sobre el rosa
  for (const [a, y, w, g, c, u] of [[36.4, 5, 0.45, 1.5, '#c2568a', 0.9], [37.4, 5.2, 0.4, 1.3, '#6f9b6a', 2], [38.8, 5, 0.45, 1.4, '#c2568a', 2.4], [38.9, 3.7, 0.4, 1.4, '#6f9b6a', 1], [36.3, 3.8, 0.4, 1.2, '#8a6aa8', 1.5], [37.6, 2.4, 0.6, 1.8, '#dcbf62', 0.5], [38.8, 2.6, 0.45, 1.3, '#6f9b6a', 1.9]] as [number, number, number, number, string, number][]) hoja(n, w, g, c, a, b + y, u, 0.1)
  for (const i of rango(7)) hoja(n, 0.28, 0.8, '#b86aa6', 37.8 + Math.cos(i * 0.9) * 0.5, b + 4.1 + Math.sin(i * 0.9) * 0.5, i * 0.9, 0.12, 8)
  n.pon(new THREE.CircleGeometry(0.75, 14, Math.PI, Math.PI), '#5f8f5c', 36.5, b + 2.75, 0.12).pon(new THREE.CircleGeometry(0.6, 14, Math.PI, Math.PI), '#c4606a', 36.5, b + 2.75, 0.14)
  for (const a of [4, 24, 46]) n.bloque(a - 0.05, a + 0.05, b + 4.3, b + 4.4, 0, 0.9, '#22252a').bloque(a - 0.2, a + 0.2, b + 3.7, b + 4.3, 0.65, 1.05, '#22252a')
  // Rampa techada azul al oriente del muro
  const r = t.lienzo('liso', [[987.3, 388], [955, 388.2]])
  silueta(r, [[0, 3.4], [32, 3.4], [32, b + 4.4], [6, b + 1.6], [0, b + 1.6]], -4, -0.3, '#5478a8')
  silueta(r, [[5.6, b + 1.55], [32.3, b + 4.4], [32.3, b + 4.75], [5.6, b + 1.9]], -4.2, 0, '#e9e4d2')
  // Acceso poniente: los tres cascarones de la foto, dos con vidrio y uno cerrado, cada uno sobre su marquesina curva
  const O: Lado = [[888, 368], [887.4, 331]], w = t.lienzo('liso', O), v = t.lienzo('vidrio', O)
  for (const i of rango(3)) {
    const a = 17.6 + i * 7, y = b + 5.2, H = 3.35
    cascaron(w, a, y, H, H, -13, 1.6, '#f3f3f0', 0.3)
    if (i < 2) {
      luneta(v, a, y, 3.05, 3.05, 0.5, '#4d5c62')
      for (const u of [-1.5, 0, 1.5]) w.bloque(a + u - 0.05, a + u + 0.05, y, y + Math.sqrt(9 - u * u), 0.5, 0.6, '#33373a')
      for (const h of [0.45, 0.85]) w.bloque(a - 2.95, a + 2.95, y + h, y + h + 0.1, 1.2, 1.3, '#f3f3f0')
    } else luneta(w, a, y, 3.05, 3.05, 0.5, '#e2e2de')
    luneta(w, a, y, 3.05, 3.05, -12.7, '#e2e2de')
    w.bloque(a - 3.4, a + 3.4, y - 0.35, y, 0, 1.6, '#f3f3f0')
    v.bloque(a - 2.7, a + 2.7, b - 0.5, b + 3.5, 0, 0.08, '#4a565a')
    cascaron(w, a, b + 3.55, 3.2, 1.05, 0, 2.6, '#d9d3bd', 0.12, 8)
  }
  pilares(w, reparte(14.1, 35.1, 3), 0.55, b - 3, b + 5.2, 0, 1.5, '#f3f3f0')
  // Plazuela de piedra entre los puestos y el estacionamiento
  calle(t, [[875.4, 368.4], [875, 331]], [[888, 368.4], [887.4, 331]], 4, '#a5a29b'); calle(t, [[868.6, 331], [868.4, 297.6]], [[888, 331], [888, 297.6]], 3, '#a5a29b')
  // Puestos verdes: una tira baja y el bloque de dos niveles junto a la calle
  const puestos = (p: Punto, q: Punto, fondo: number, niveles: number, techo: string) => {
    const l = t.lienzo('liso', [p, q]), G = l.largo, y = Math.max(t.suelo(...p), t.suelo(...q)), c = Math.round(G / 3.4), h = niveles * 2.9
    l.bloque(0, G, y - 2, y + h, -fondo, 0, VERDE)
    for (const i of rango(c)) {
      const a = (i + 0.5) * G / c, abierto = i % 4 !== 3
      if (abierto) l.claro(Claro.local, a, y + 0.9, 2.7, 1.7, 0.05); else l.bloque(a - 1.35, a + 1.35, y + 0.9, y + 2.6, 0, 0.05, '#5b8a72')
      if (abierto) l.bloque(a - 1.35, a + 1.35, y + 0.45, y + 1.25, 0, 0.9, FRUTA[(i * 5 + niveles) % 6])
    }
    perfil(l, [[0, y + 2.75], [2.1, y + 2.35], [2.1, y + 2.45], [0, y + 2.87]], 0, G, '#5d9478')
    perfil(l, [[1.4, y + h], [1.4, y + h + 0.14], [-fondo / 2, y + h + 1.3], [-fondo - 1, y + h + 0.14], [-fondo - 1, y + h], [-fondo / 2, y + h + 1.14]], -0.8, G + 0.8, techo)
    perfil(l, [[0, y + h - 0.05], [-fondo / 2, y + h + 1.1], [-fondo, y + h - 0.05]], 0, G, VERDE)
  }
  puestos([882, 366.6], [881.8, 355.6], 6, 1, '#9aa09e'); puestos([881.5, 339.6], [881.4, 331.4], 6, 1, '#a97a68'); puestos([853.8, 329.2], [853.3, 302], 14.6, 2, '#a97a68')
  const s = t.lienzo('liso', [[868.4, 329], [854.2, 329.3]]), y = t.suelo(854, 329)
  for (const a of [2.6, 7, 11.4]) s.bloque(a - 1.8, a + 1.8, y + 0.4, y + 1.2, 0, 0.9, FRUTA[Math.round(a) % 6]).hueco(a - 1.8, a + 1.8, y + 1.2, y + 2.5, 0.05, '#5b4232', Claro.local)
  perfil(s, [[0, y + 2.75], [2, y + 2.35], [2, y + 2.45], [0, y + 2.87]], 0, s.largo, '#5d9478')
}

// ── La Huerta: cine, plaza y ferretería ───────────────────────────

function cine(t: Taller) {
  const b = -25.2, CREMA = '#ecd5ac', C: Punto = [-2772, -2425], R = 24.4, T = b + 11
  cuerpo(t, [[-2844.4, -2391.8], [-2838.7, -2428.7], [-2803.8, -2423.5], [-2800.5, -2442.2], [-2789.2, -2440.6], [-2770, -2436], [-2749.8, -2434.6], [-2738.4, -2432.5], [-2741.5, -2413.9], [-2729, -2411.8], [-2734.4, -2374.4]], { y0: b, y1: b + 9.6, color: CREMA, clase: 'liso', techo: '#c9c6bf', corona: '#f3ecdd' })
  // La caja de salas asoma detrás del tambor
  const s = t.lienzo('liso', [[-2801, -2425], [-2749.5, -2417.3]])
  s.bloque(0, s.largo, b + 9, b + 13.2, -30, 0, CREMA).bloque(-0.2, s.largo + 0.2, b + 13.2, b + 13.45, -30.2, 0.2, '#f3ecdd')
  equipos(s, b + 13.4, [10, -8], [24, -8], [38, -8], [10, -22], [38, -22])
  // Tambor de paneles translúcidos en cinco hiladas; el acceso ocupa la hilada baja
  const p = tramos(C, R, 113, 229, 28), h = 2.2, PANEL = ['#d8e8d2', '#dfeed9', '#d0e2ca', '#e5f1df'], JUNTA = '#9fb098'
  p.forEach((l, i) => {
    const v = t.lienzo('liso', l), k = t.lienzo('liso', l), w = v.largo, puerta = i > 5 && i < 12
    for (const j of rango(5)) if (!puerta || j) v.bloque(0, w, b + j * h - (j ? 0 : 2.5), b + (j + 1) * h, -0.3, 0, PANEL[(i * 3 + j * 5 + (i * j >> 2)) % 4])
    k.bloque(-0.05, 0.05, puerta && i > 6 ? b + h : b - 1, T, 0, 0.12, JUNTA)
    for (const j of [1, 2, 3, 4]) if (!puerta || j > 1) k.bloque(0, w, b + j * h - 0.035, b + j * h + 0.035, 0, 0.06, JUNTA)
    k.bloque(0, w, T, T + 0.25, -0.3, 0.1, '#cdd6cb').bloque(0, w, b - 2.5, b + 0.15, 0, 0.35, '#b9b4aa')
  })
  t.losa('muro', p.map(l => l[0]).concat([p[27][1]]), T - 0.2, '#c9c6bf')
  const e = t.lienzo('muro', [p[6][0], p[11][1]]), v = t.lienzo('vidrio', [p[6][0], p[11][1]]), E = e.largo
  v.bloque(0.3, E - 0.3, b - 1, b + h, -2, -1.6, '#4f6772')
  for (const a of [0.15, E - 0.15]) e.bloque(a - 0.2, a + 0.2, b - 1, b + h, -1.8, 1.1, '#f0f0ee')
  e.bloque(-0.05, E + 0.05, b + h - 0.02, b + h + 0.3, -1.8, 1.1, '#f0f0ee')
  for (const a of reparte(1.6, E - 1.6, 5)) e.bloque(a - 0.05, a + 0.05, b, b + h, -1.6, -1.5, '#f0f0ee')
  // Persianas oscuras del costado oriente y placa blanca donde va el letrero
  const o = t.lienzo('liso', [[-2751.5, -2434.4], [-2738.4, -2432.4]]), O = o.largo
  o.bloque(0, O, b - 2, b + 13, -9, 0.06, CREMA)
  for (const j of rango(4)) {
    const y = b + 0.9 + j * 3
    o.bloque(0.4, O - 0.2, y, y + 1.9, 0, 0.12, '#4b443d')
    for (const q of rango(5)) o.bloque(0.4, O - 0.2, y + q * 0.4, y + q * 0.4 + 0.12, 0, 0.3, '#2e2b2a')
  }
  o.bloque(1.5, O - 0.6, b + 9.6, b + 11.4, 0.3, 0.5, '#fbfbf8')
  // Anexo bajo al poniente
  cuerpo(t, [[-2828.5, -2427.2], [-2827.5, -2440.4], [-2801.4, -2442.2], [-2804.2, -2423.8]], { y0: b, y1: b + 4.6, color: '#efdcba', techo: '#c9c6bf' })
  const x = t.lienzo('vidrio', [[-2827.5, -2440.4], [-2801.4, -2442.2]]), X = t.lienzo('muro', [[-2827.5, -2440.4], [-2801.4, -2442.2]])
  x.bloque(1, X.largo - 1, b - 0.6, b + 2.8, 0, 0.05, CRISTAL); X.bloque(0, X.largo, b + 2.9, b + 3.5, 0, 1.2, '#7c6a58'); pilares(X, reparte(0.5, X.largo - 0.5, 5), 0.5, b - 1, b + 2.9, 0, 0.3, '#efdcba')
  equipos(o, b + 9.6, [-52, -20], [-60, -32], [-78, -30], [-10, -40])
  for (const l of tramos(C, 29.5, 140, 212, 10)) { const g = t.lienzo('liso', l), y = t.suelo(...l[0]); g.bloque(0, g.largo, y - 0.6, y + 0.2, -0.3, 0, '#b9635b') }
}

/** Fachada con paneles metálicos de anchos irregulares y juntas escalonadas. */
function paneles(l: Lienzo, a0: number, a1: number, y0: number, y1: number, semilla: number) {
  const r = azar(semilla), T = ['#afb8c1', '#b7bfc7', '#a9b2bc', '#bcc4cb']
  l.bloque(a0, a1, y0, y1, -0.3, 0, '#77818b')
  for (let a = a0, w = 0; a < a1 - 0.5; a += w) {
    w = Math.min(a1 - a, [1.3, 2.1, 3.1, 2.5][Math.floor(r() * 4)])
    const s = r() < 0.55 ? 0.28 : 0, y = y0 + (y1 - y0) * (0.35 + r() * 0.35), c = T[Math.floor(r() * 4)]
    l.bloque(a + 0.06, a + w - 0.06, y0 + 0.1, y, 0, 0.12, c).bloque(a + 0.06, a + w - 0.06 - s, y, y1, 0, 0.12, c)
  }
}

function escala(t: Taller) {
  // Todo el frente, de sur a norte: 53 m de la nave intermedia y 150 m de la plaza
  const F: Lado = [[-2913.7, -2663.1], [-2862, -2464.8]], l = t.lienzo('muro', F), v = t.lienzo('vidrio', F), L = l.largo, CARBON = '#59626d', Y = -20.9, T = -14.2, M = 53, W = 104.6
  const piso = (a: number) => t.suelo(...en(l, a, 0))
  cuerpo(t, [en(l, 0, -5), en(l, L, -5), en(l, L, -W - 1.8), en(l, 0, -W)], { y0: -26.8, y1: T - 0.6, color: '#d5d8da', clase: 'muro', techo: '#b9bdc0', pretil: 0.5 })
  l.bloque(M, L - 0.04, Y, T, -4.98, -0.3, '#c3c8cc')
  paneles(l, M, 141, Y + 1.2, T - 0.5, 31); paneles(l, 159, L, Y + 1.2, T - 0.5, 7)
  l.bloque(M, L, Y, Y + 1.2, -0.3, 0.2, CARBON)
  // Canto acanalado del techo
  acanalada(l, M - 0.05, L + 0.3, T - 0.5, T + 0.25, -5.5, 0.25, '#c9ced2', '#8f979e', 1)
  // Portal saliente de marco carbón y paño topo
  l.bloque(141, 144.2, -27, T + 0.4, -5, 1.6, CARBON).bloque(155.8, 159, -27, T + 0.4, -5, 1.6, CARBON).bloque(144.2, 155.8, T - 1.4, T + 0.4, -5, 1.6, CARBON).bloque(144.2, 155.8, Y - 0.1, Y + 1.5, -5, 1.6, CARBON)
  l.bloque(144.2, 155.8, Y + 1.5, T - 1.4, -5, 0.7, '#a3978d')
  for (const a of [147.1, 150, 152.9]) l.bloque(a - 0.03, a + 0.03, Y + 1.5, T - 1.4, 0.7, 0.74, '#8b8077')
  l.bloque(147, 153, Y + 2.7, Y + 3.9, 0.7, 0.95, '#b13a4b')
  v.bloque(144.6, 155.4, piso(150) + 0.2, piso(150) + 3.2, -5, -4.88, CRISTAL); l.bloque(144.2, 155.8, piso(150) + 3.2, piso(150) + 3.9, -5, -4.8, '#4a525c')
  // Placas lisas donde van el nombre de la plaza
  l.bloque(189, 199.5, Y + 3.2, Y + 4.1, 0.12, 0.4, '#f7f7f5').bloque(189, 197, Y + 2, Y + 2.8, 0.12, 0.4, '#f7f7f5').bloque(183.4, 187, Y + 1.9, Y + 4.4, 0.12, 0.45, '#3b4148')
  // Planta baja remetida: pilares blancos, locales y muros
  l.bloque(M, L, -27, -24.45 - 0.9, -5, 0.4, '#b5b3ae')
  for (const a of reparte(M + 0.5, 140, 9).concat(reparte(160, L - 0.6, 5))) l.bloque(a - 0.45, a + 0.45, -27.2, Y, -0.9, 0, '#f4f4f2')
  const locales = reparte(M + 1, 140, 12).concat(reparte(160, L - 1, 6))
  locales.slice(1).forEach((q, i) => {
    const p = locales[i], y = piso((p + q) / 2) + 0.5
    if (q - p < 5 || q - p > 15 || i % 5 === 4) return
    v.bloque(p + 0.5, q - 0.6, y, y + 2.9, -5, -4.9, CRISTAL)
    l.bloque(p + 0.4, q - 0.5, y + 2.9, Math.min(Y - 0.1, y + 3.7), -5, -4.85, i === 17 ? '#1b3a6b' : ['#4a525c', '#d9dcde', '#6d4a48', '#d9dcde'][i % 4])
  })
  // Nave intermedia: sin foto, se continúa sobria
  l.bloque(0.05, M - 0.2, -27, T - 1.2, -4.98, 0, '#c9ced2').bloque(0, M - 0.2, -27, piso(20) + 1.2, 0, 0.12, '#8b929a').bloque(0, M - 0.2, T - 2.6, T - 1.2, 0, 0.18, CARBON)
  for (const a of reparte(0.4, M - 0.6, 7)) l.bloque(a - 0.35, a + 0.35, -27, T - 2.6, 0, 0.3, '#b3bac1')
  v.bloque(23, 38, piso(30), piso(30) + 3.4, 0, 0.35, CRISTAL); l.bloque(22, 39, piso(30) + 3.4, piso(30) + 4.3, 0, 2.6, CARBON)
  cubierta(l, T - 0.6, 6, L - 6, -W + 8, -12, 14)
  equipos(l, T - 0.6, [30, -22], [70, -20], [84, -20], [118, -22], [150, -18], [176, -22], [190, -48], [104, -66], [60, -60])
}

function ferreteria(t: Taller) {
  const F: Lado = [[-2924.7, -2706.2], [-2913.7, -2663.1]], BEIGE = '#ccc5a9', BLOCK = '#c8b28f', NARANJA = '#e08a5e', b = -23.6, T = b + 9.4
  const c: Punto[] = [[-2913.7, -2663.1], [-3015.1, -2638], [-3033.7, -2714.2], [-2999.9, -2722.8], [-2996.8, -2710.6], [-2980.5, -2714.7], [-2975, -2693.5], [-2924.7, -2706.2]]
  cuerpo(t, c, { y0: b - 1, y1: T, color: BEIGE, clase: 'muro', techo: '#c8c8c0' })
  // Zócalo de block y lámina acanalada en los costados que se ven
  for (const l0 of lados(c)) {
    const s = t.lienzo('liso', l0), alto = Math.max(t.suelo(...l0[0]), t.suelo(...l0[1]))
    if (l0[0][0] < -3000 && l0[1][0] < -3000 || s.largo > 90) continue
    s.bloque(0, s.largo, b - 4, alto + 3.6, 0, 0.12, BLOCK)
    for (const y of [1.2, 2.4]) s.bloque(0, s.largo, alto + y, alto + y + 0.05, 0, 0.16, '#b39c78')
    const n = Math.round(s.largo / 1.2)
    for (const i of rango(n)) s.pon(new THREE.PlaneGeometry(0.36, T + 0.7 - alto - 3.7), '#b5ad90', (i + 0.5) * s.largo / n, (T + 0.7 + alto + 3.7) / 2, 0.03)
  }
  const l = t.lienzo('liso', F), v = t.lienzo('vidrio', F), L = l.largo
  // Parapeto escalonado, más alto donde va el letrero
  acanalada(l, 9, L - 7, b + 6, T + 3, -0.8, 0.2, '#d3ccb1', '#b9b194', 1.2)
  l.bloque(8.9, L - 6.9, T + 3, T + 3.2, -0.9, 0.3, '#efece0').bloque(12, 25, T + 0.6, T + 1.9, 0.2, 0.42, NARANJA)
  // Marquesina naranja continua sobre postes blancos
  l.bloque(0, L, b + 4.2, b + 4.5, 0.1, 6.4, '#e6e4dc').bloque(-0.2, L + 0.2, b + 4, b + 5.8, 6.4, 6.65, NARANJA)
  for (const a of [-0.2, L]) l.bloque(a, a + 0.2, b + 4, b + 5.8, 0.1, 6.4, NARANJA)
  pilares(l, reparte(0.6, L - 0.6, 6), 0.4, b - 2, b + 4.2, 5.7, 6.1, '#f6f6f3')
  for (const a of reparte(0.6, L - 0.6, 6)) l.bloque(a - 0.1, a + 0.1, b + 3.8, b + 4.2, 0.2, 5.8, '#f6f6f3')
  // Torre de acceso de lámina rojo naranja, con la manta lisa
  acanalada(l, 26, 37, b + 3.9, b + 9, 0.2, 7.2, '#d1735a', '#bd6249', 0.7)
  l.bloque(28.4, 34.6, b + 4.9, b + 8.2, 7.2, 7.34, '#a6bf7a'); columnas(l, [26.6, 36.4], 0.42, b - 2, b + 3.9, 6.6, '#dcdad2')
  v.bloque(27, 36, b - 0.5, b + 3.2, 0, 0.2, CRISTAL)
  l.bloque(4, 9, b - 0.5, b + 3.4, 0, 0.16, '#4d5052').bloque(12, 20, b, b + 2, 0.12, 0.8, '#c98a52')
  cubierta(l, T, 3, L - 3, -96, -8, 5)
  equipos(l, T, [8, -14], [30, -16], [18, -48], [32, -70])
}

// ── Costco y Soriana de La Huerta ─────────────────────────────────

function costco(t: Taller) {
  const b = 15, T = 25.2, CREMA = '#ecdcbc', COSTILLA = '#d3c09a', CONCRETO = '#c9ccc7', BLOCK = '#cfc1a5'
  const c: Punto[] = [[-1974.3, -3413.4], [-2028.8, -3473.4], [-1947, -3548.9], [-1878.4, -3473.2], [-1911, -3443.5], [-1902.3, -3432.7], [-1926, -3411]]
  cuerpo(t, c, { y0: 9, y1: T, color: CREMA, clase: 'liso', techo: '#c8c8c4', corona: '#efece4' })
  // Concreto abajo, lámina acanalada crema arriba
  lados(c).forEach(q => {
    const s = t.lienzo('liso', q), alto = Math.max(b, t.suelo(...q[0]), t.suelo(...q[1])) + 4.4, n = Math.round(s.largo / 1.5), w = s.largo / n
    s.bloque(0, s.largo, 7, alto, 0, 0.14, BLOCK).bloque(0, s.largo, alto, alto + 0.25, 0, 0.2, CONCRETO)
    for (const i of rango(n)) s.pon(new THREE.PlaneGeometry(w * 0.3, T + 0.75 - alto - 0.3), COSTILLA, (i + 0.5) * w, (T + 1.05 + alto) / 2, 0.04)
    if (s.largo > 40) for (const a of reparte(0.5, s.largo - 0.5, Math.round(s.largo / 9))) s.bloque(a - 0.3, a + 0.3, 7, alto, 0, 0.26, CONCRETO)
  })
  // Pórtico de la ochava: la lámina vuela sobre columnas gruesas
  const u: Punto[] = [[-1978, -3410], [-1974.3, -3413.6], [-1926, -3411.2], [-1944.1, -3394.4], [-1962, -3393.7]]
  volado(t, 'liso', u, b + 4.4, T + 0.9, CREMA, '#c8c8c4')
  lados(u).forEach((q, i) => {
    const s = t.lienzo('liso', q); if (s.largo < 6 || s.largo > 40) return
    const n = Math.round(s.largo / 1.1), w = s.largo / n
    for (const k of rango(n)) s.pon(new THREE.PlaneGeometry(w * 0.32, T - b - 3.5), COSTILLA, (k + 0.5) * w, (T + b + 6.1) / 2, 0.04)
    s.bloque(-0.1, s.largo + 0.1, b + 4, b + 5, -0.5, 0.15, CONCRETO).bloque(-0.1, s.largo + 0.1, T + 1.6, T + 1.8, -0.4, 0.12, '#efece4')
    columnas(s, i ? reparte(0.9, s.largo - 0.9, s.largo > 20 ? 3 : 2) : [1], 0.55, b - 2, b + 4.1, -0.9, CONCRETO)
  })
  const o = t.lienzo('liso', [[-1944.1, -3394.4], [-1962, -3393.7]]), O = o.largo, k = t.lienzo('liso', [[-1926, -3411], [-1974.3, -3413.4]]), v = t.lienzo('vidrio', [[-1926, -3411], [-1974.3, -3413.4]])
  o.bloque(2.4, O - 2.4, b + 7.6, b + 9.8, 0.05, 0.3, '#b9414a')
  for (const y of [5.75, 6.3, 6.85]) o.bloque(5.6, O - 2.4, b + y, b + y + 0.38, 0.05, 0.25, '#5b78a6')
  v.bloque(18, 29, b - 0.4, b + 3.2, 0.1, 0.34, CRISTAL); k.bloque(17.6, 29.4, b + 3.2, b + 4, 0.1, 0.5, '#b5454c')
  for (const a of reparte(-1, O + 1, 9)) o.bloque(a - 0.11, a + 0.11, b - 1.5, b + 1, 1.4, 1.62, '#b8464b')
  t.losa('liso', u, b + 0.12, '#b7b3ab')
  const f = t.lienzo('liso', [[-1947, -3548.9], [-1878.4, -3473.2]])
  cubierta(f, T, 10, f.largo - 8, -96, -14, 8)
  equipos(f, T, [20, -20], [44, -24], [70, -20], [84, -40], [30, -60], [58, -70])
}

/** Portal gigante de una Mega: marco de color, muro cortina remetido y planta baja con pilares. */
type Portal = { a0: number; a1: number; y0: number; alto: number; pata: number; viga: number; color: string; f: number }
function portalMega(t: Taller, F: Lado, p: Portal) {
  const l = t.lienzo('muro', F), { a0, a1, y0, alto, pata, viga, f } = p, T = y0 + alto
  for (const [a, s] of [[a0, 1], [a1, -1]]) silueta(l, [[a - s * 0.5, y0 - 3], [a + s * pata * 1.05, y0 - 3], [a + s * pata, T - viga + 0.02], [a, T - viga + 0.02]], -3, f, p.color)
  l.bloque(a0, a1, T - viga, T, -3, f, p.color)
  // Placa verde de canto blanco y otra blanca: el tamaño del letrero, sin letras
  const c = (a0 + a1) / 2, w = (a1 - a0) * 0.29, y = T - viga * 0.78
  silueta(l, [[c - w * 1.35, y], [c + w * 0.55, y], [c + w * 0.62, T - viga * 0.2], [c - w * 1.25, T - viga * 0.2]], f, f + 0.35, '#f4f6f2')
  silueta(l, [[c - w * 1.31, y + 0.15], [c + w * 0.52, y + 0.15], [c + w * 0.58, T - viga * 0.2 - 0.15], [c - w * 1.21, T - viga * 0.2 - 0.15]], f + 0.35, f + 0.55, '#4f8f68')
  l.bloque(c + w * 0.85, c + w * 1.3, y, y + 0.7, f, f + 0.25, '#f4f6f2').pon(new THREE.CylinderGeometry(viga * 0.17, viga * 0.17, 0.25, 14).rotateX(Math.PI / 2), '#b9cf3c', c + w * 1.07, y + viga * 0.36, f + 0.12)
  return l
}

function sorianaHuerta(t: Taller) {
  const F: Lado = [[-2007.5, -3348.4], [-2084.7, -3279.4]], b = 14.7, T = 26.4, MURO = '#d9d5d6', TRABE = '#818c92', ROJO = '#a8444e'
  const l = t.lienzo('muro', F), v = t.lienzo('vidrio', F), L = l.largo
  const c: Punto[] = [en(l, 0, 0), en(l, L, 0), [-2101.6, -3283.6], [-2131.9, -3317.7], [-2145, -3305], [-2167.9, -3321.1], [-2157.8, -3334.8], [-2085.9, -3402.4], [-2068.4, -3416.8]]
  cuerpo(t, c, { y0: 9, y1: T - 1, color: MURO, clase: 'muro', techo: LAMINA, corona: '#eceaea' })
  // Franja alta detrás del portal
  l.bloque(46, L - 0.5, T - 1.2, T + 3.4, -26, -4, '#d3cfd1').bloque(45.8, L - 0.3, T + 3.4, T + 3.65, -26.2, -3.8, '#eceaea')
  const P = { a0: 61, a1: 97, y0: b, alto: 16, pata: 3.4, viga: 5.2, color: ROJO, f: 2.2 }
  portalMega(t, F, P)
  // Frontis gris: muro cortina de 16 módulos en tres hiladas y cinco claros abajo
  const a0 = P.a0 + 3.5, a1 = P.a1 - 3.5, w = (a1 - a0) / 16
  l.bloque(a0, a1, b - 3, b + 10.9, 0, 0.35, '#c9c6c8')
  v.bloque(a0 + 0.8, a1 - 0.8, b + 5.2, b + 10, 0.35, 0.5, '#6d8590')
  for (const i of rango(17)) l.bloque(a0 + 0.8 + i * (w - 0.1) - 0.05, a0 + 0.8 + i * (w - 0.1) + 0.05, b + 5.2, b + 10, 0.5, 0.62, '#e3e6e7')
  for (const y of [6.8, 8.4]) l.bloque(a0 + 0.8, a1 - 0.8, b + y - 0.05, b + y + 0.05, 0.5, 0.6, '#e3e6e7')
  l.bloque(a0, a1, b + 4, b + 5, 0.35, 1.6, TRABE)
  v.bloque(a0 + 0.5, a1 - 0.5, b - 1, b + 3.6, 0.35, 0.5, '#4f6470')
  pilares(l, reparte(a0 + 0.6, a1 - 0.6, 5), 0.9, b - 2, b + 4, 0.4, 1.5, TRABE)
  for (const a of [a0 + 2.8, a1 - 2.8]) l.bloque(a - 2, a + 2, b + 4.55, b + 5.3, 1.6, 1.78, '#e8773a').bloque(a - 2, a + 2, b + 4.25, b + 4.55, 1.6, 1.78, '#3f8f57')
  // Costados ciegos con juntas y banda gris abajo
  for (const [p, q] of [[0, P.a0 - 0.6], [P.a1 + 0.6, L]]) {
    l.bloque(p, q, b - 3, b + 1.1, 0, 0.12, TRABE)
    for (const a of reparte(p, q, Math.max(1, Math.round((q - p) / 7.5)))) l.bloque(Math.max(p, a - 0.06), Math.min(q, a + 0.06), b + 1.1, T - 0.3, 0, 0.05, '#bdb8ba')
    l.bloque(p, q, T - 2.4, T - 2, 0, 0.08, '#c3bec0')
  }
  cubierta(l, T - 1, 6, L - 6, -86, -30, 8)
  equipos(l, T - 1, [12, -14], [28, -14], [40, -20], [20, -46], [74, -50], [50, -70]); equipos(l, T + 3.4, [60, -14], [80, -16])
}

// ── Mega de Chapultepec ───────────────────────────────────────────

function sorianaChapultepec(t: Taller) {
  const F: Lado = [[3288.9, -1441.2], [3300.7, -1376.3]], l = t.lienzo('muro', F), v = t.lienzo('vidrio', F), b = 2.9, T = b + 9, NARANJA = '#e8895a', CELESTE = '#9dbcd8', CLARO = '#e4e9ee'
  cuerpo(t, [[3145, -1426.6], [3141.9, -1446.5], [3288.9, -1441.2], [3300.7, -1376.3], [3140, -1376.3], [3132.6, -1425]], { y0: 0, y1: T, color: '#cdd1db', clase: 'muro', techo: LAMINA })
  const alto: Punto[] = [[3298.6, -1376.4], [3298.7, -1370.5], [3292.6, -1367.7], [3266.7, -1364], [3188.3, -1354.8], [3163, -1348.6], [3143.8, -1348.6], [3139.7, -1376.4]]
  cuerpo(t, alto, { y0: 0, y1: b + 12.6, color: '#d3d6de', clase: 'muro', techo: LAMINA, corona: '#eef0f2' })
  const s = t.lienzo('muro', [[3298.7, -1370.5], [3163, -1348.6]])
  s.bloque(3, s.largo - 2, b + 8.4, b + 9.6, 0.1, 0.5, CELESTE)
  // Muro de franjas celeste y blanco con dos torres trapezoidales
  const p0 = 39.6
  for (const j of rango(5)) for (const i of rango(5)) {
    const y = b + 0.6 + j * 1.8
    l.bloque(i * p0 / 5 + 0.03, (i + 1) * p0 / 5 - 0.03, y, y + 1.76, 0, 0.1, (j + (i > 1 ? 1 : 0)) % 2 ? CELESTE : CLARO)
  }
  l.bloque(0, p0, b - 3, b + 0.6, 0, 0.16, '#8fa0b4').bloque(0, p0, T, T + 0.95, 0, 0.14, CLARO)
  for (const [a, w, h] of [[8.5, 6.4, 10.8], [30.5, 5.2, 11.8]]) {
    silueta(l, [[a - w, b - 3], [a + w, b - 3], [a + w * 0.82, b + h], [a - w * 0.82, b + h]], -4, 1.3, '#93b4d3')
    l.bloque(a - w * 0.84, a + w * 0.84, b + h, b + h + 0.2, -4.1, 1.4, CLARO)
  }
  l.bloque(27, 34, b + 3, b + 10.2, 1.3, 1.45, '#e59ac0').bloque(27, 34, b + 3, b + 5.6, 1.45, 1.52, '#d7d04a').bloque(28.4, 32.6, b + 6, b + 8.4, 1.45, 1.52, '#7a4b8d')
  // Portal naranja, con el muro cortina metido y la entrada al estacionamiento
  portalMega(t, F, { a0: 40, a1: 65.4, y0: b, alto: 15.6, pata: 3.7, viga: 5.2, color: NARANJA, f: 2.6 })
  l.bloque(43.6, 61.8, b - 3, b + 10.5, 0, 0.3, '#aeb8bc'); v.bloque(44, 61.4, b + 7, b + 10.2, 0.3, 0.45, '#70868f').bloque(44, 61.4, b + 2.9, b + 3.9, 0.3, 0.45, '#70868f')
  for (const [i, c] of ['#d9843c', '#5b9a55', '#c4553c', '#e0a34a', '#6fae62'].entries()) l.bloque(44 + i * 3.48, 47.4 + i * 3.48, b + 4, b + 6.9, 0.3, 0.44, c)
  for (const a of reparte(44, 61.4, 8)) l.bloque(a - 0.05, a + 0.05, b + 2.9, b + 10.2, 0.45, 0.55, '#dfe4e6')
  l.bloque(44, 61.4, b - 1, b + 2.8, 0.3, 0.4, '#2e3338').bloque(54.5, 61, b + 2.7, b + 3.2, 0.4, 0.7, '#f0c22f').bloque(54.4, 54.9, b - 1, b + 2.7, 0.4, 0.7, '#f0c22f').bloque(60.6, 61.1, b - 1, b + 2.7, 0.4, 0.7, '#f0c22f')
  s.bloque(0.5, 6, b - 2, b + 13.9, -3, 0.35, NARANJA)
  const r = t.lienzo('muro', [[3141.9, -1446.5], [3288.9, -1441.2]])
  cubierta(r, T, 10, 140, -58, -8, 11); equipos(r, T, [30, -12], [60, -14], [96, -12], [126, -20], [80, -46]); equipos(s, b + 12.6, [30, -9], [62, -10], [100, -12])
  // Tira de locales al sur del estacionamiento, con machones de concreto inclinados
  for (const [p, q, n, d0, d1] of [[[3345, -1420.2], [3298, -1416.8], 7, 17, 19], [[3388, -1427.6], [3345.2, -1420.2], 6, 9, 16.6]] as [Punto, Punto, number, number, number][]) {
    const m = t.lienzo('muro', [p, q]), g = t.lienzo('vidrio', [p, q]), G = m.largo, y = Math.max(t.suelo(...p), t.suelo(...q)) + 0.1, e = reparte(0.6, G - 0.6, n)
    cuerpo(t, [p, q, en(m, G, -d1), en(m, 0, -d0)], { y0: y - 0.5, y1: y + 4.4, color: '#e2e4e4', clase: 'muro', techo: LAMINA, pretil: 0.5 }); m.bloque(-0.1, G + 0.1, y + 3, y + 4.96, 0, 0.9, BLANCO)
    e.slice(1).forEach((a1, i) => { g.bloque(e[i] + 0.6, a1 - 0.6, y - 0.3, y + 2.7, 0, 0.06, '#4c5c64'); m.bloque(e[i] + 0.7, a1 - 0.7, y + 3.3, y + 4.3, 0.9, 1, ['#4a525c', '#eceeee', '#8f3f46', '#eceeee', '#5a6a55'][i % 5]) })
    for (const a of e) perfil(m, [[2.6, y - 3], [3.7, y - 3], [1.7, y + 5.6], [0.8, y + 5.6]], a - 0.45, a + 0.45, '#b1b3b2')
  }
}

// ── Mega de Manuel Muñiz ──────────────────────────────────────────

function sorianaMuniz(t: Taller) {
  const F: Lado = [[-712, -640.6], [-608, -642.3]], b = -19.8, T = b + 7.6, BL = '#e9ebee', l = t.lienzo('liso', F), L = l.largo, n = 21
  const c: Punto[] = [en(l, 0, -4.4), en(l, L, -4.4), [-603.3, -553.3], [-666.5, -537.2], [-667.4, -542.5], [-677.2, -540.8], [-677, -539.2], [-689.5, -536.6], [-701, -543.6], [-701.2, -547.7], [-709.2, -548.2]]
  cuerpo(t, c, { y0: b, y1: T, color: BL, techo: '#c8c8c4' })
  // Pretil ciego corrido sobre el portal de pilares cuadrados
  l.bloque(0, L, b + 3.7, T + 1, -4.5, 0, BL).bloque(0, L, T + 1, T + 1.15, -0.5, 0.08, '#dadde0')
  l.bloque(0, L, b - 3, b + 0.12, -4.4, 0.3, '#b9b6b0').bloque(0, L, b - 3, b + 0.16, 0.3, 0.55, '#e2bb3c')
  l.bloque(0, L, b, b + 3.7, -4.4, -4.36, '#a4a9ae').bloque(0, L, b + 0.12, b + 0.15, -4.4, -0.1, '#8d8f90')
  const e = reparte(0.5, L - 0.5, n)
  pilares(l, e, 0.95, b, b + 3.7, -0.95, -0.02, '#eff1f3')
  t.lienzo('vidrio', F).bloque(76, 92, b + 0.1, b + 3.1, -4.36, -4.28, CRISTAL)
  for (const i of rango(n)) if (i % 4 === 1 && i < 15) l.bloque(e[i] + 1.2, e[i + 1] - 1.2, b + 0.1, b + 2.6, -4.36, -4.3, '#5b6066')
  for (const a of e) t.cipres(...en(l, a, 1.15), 4.1 + Math.abs(Math.sin(a * 7)) * 1.1, 0.58)
  // Placas lisas donde van los letreros
  silueta(l, [[76.4, b + 4.1], [88.2, b + 4.1], [88.7, b + 7.6], [76.9, b + 7.6]], 0, 0.3, '#fbfcfb'); silueta(l, [[76.8, b + 4.3], [87.9, b + 4.3], [88.3, b + 7.4], [77.2, b + 7.4]], 0.3, 0.55, '#4f8463')
  l.bloque(90.2, 94.2, b + 4.1, b + 4.9, 0, 0.3, '#c0333d').pon(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 14).rotateX(Math.PI / 2), '#b9cf3c', 92.2, b + 6.4, 0.15)
  l.bloque(3, 10, b + 4.4, b + 6.8, 0, 0.18, '#5f8f70')
  l.bloque(L - 19, L - 0.6, T - 0.2, b + 10, -86, -7, '#e0e2e4').bloque(L - 19.2, L - 0.4, b + 10, b + 10.2, -86.2, -6.8, '#f3f4f5')
  cubierta(l, T, 4, L - 22, -92, -10, 7)
  // Estacionamiento: asfalto entre las vialidades del predio y cajones a los dos lados de cada isla
  calle(t, [[-628, -644.7], [-711, -643.4]], [[-628, -685], [-709, -690]], 8, '#6f7173'); calle(t, [[-585, -646.4], [-628, -644.7]], [[-588, -659.5], [-628, -685]], 4, '#6f7173')
  const pasillos = [-705.6, -690, -675.5, -660.5, -644.5, -628, -614]
  pasillos.slice(1).forEach((x, i) => { for (const e of [pasillos[i] + 4.6, x - 4.6]) for (const k of rango(12)) { const y = -654 - k * 2.5; if (y > -679 + Math.max(0, e + 628) * 0.58) t.liso.caja(4.8, 0.12, t.suelo(e, y) + 0.1, t.suelo(e, y) + 0.19, e, -y, '#e6e4dc') } })
  equipos(l, T, [16, -16], [40, -18], [66, -16], [30, -50], [60, -60]); equipos(l, b + 10.2, [L - 10, -24], [L - 10, -50])
}

// ── Plaza Fiesta Camelinas y Servis ───────────────────────────────

function plazaFiesta(t: Taller) {
  const BL = '#f2f2ee', b = -10.3, MADERA = ['#997d72', '#8e7267', '#a3877b', '#937768']
  // Nave de la plaza, con el pasillo de locales al frente
  const F: Lado = [[1261, -2238.4], [1355, -2252.2]], l = t.lienzo('liso', F), v = t.lienzo('vidrio', F), L = l.largo, fondo = 6
  cuerpo(t, [en(l, 0, -fondo), en(l, L, -fondo), [1360.4, -2214.8], [1267, -2201.4]], { y0: b, y1: b + 8.4, color: BL, techo: '#d8d8d4' })
  l.bloque(46, L - 0.4, b + 8, b + 11, -35, -fondo - 1.2, '#ecece8').bloque(45.8, L - 0.2, b + 11, b + 11.2, -35.2, -fondo - 1, '#ffffff')
  l.bloque(0, L, b - 3, b + 0.3, -fondo, 0.4, '#c3bfb7')
  // Bovedillas de cañón sobre columnas redondas; al centro del acceso, el volumen color madera
  const A0 = 54, A1 = 73
  for (const [p, q, n] of [[0, A0, 8], [A1, L, 3]]) {
    const e = reparte(p, q, n), w = (q - p) / n
    for (const i of rango(n)) {
      const a = (e[i] + e[i + 1]) / 2
      cascaron(l, a, b + 4.1, w / 2, 1.5, -fondo, 1.4, '#ffffff', 0.22, 10)
      v.bloque(e[i] + 0.3, e[i + 1] - 0.3, b + 0.3, b + 3.1, -fondo, -fondo + 0.08, CRISTAL)
      l.bloque(e[i] + 0.3, e[i + 1] - 0.3, b + 3.1, b + 4, -fondo, -fondo + 0.14, ['#8a3b3f', '#e4e4df', '#36506e', '#e4e4df', '#4d4f52'][i % 5])
    }
    columnas(l, e.map((a, i) => i ? i === n ? a - 0.35 : a : a + 0.35), 0.3, b, b + 4.2, 0.7, '#ffffff'); columnas(l, e.slice(1, -1), 0.3, b, b + 4.2, -fondo + 0.5, '#ffffff')
    l.bloque(p, q, b + 4, b + 4.25, 0.45, 0.95, '#ffffff')
  }
  l.bloque(A0, A1, b + 4, b + 12, -fondo - 6, 1.9, MADERA[0])
  for (const j of rango(16)) l.bloque(A0 - 0.02, A1 + 0.02, b + 4 + j * 0.5, b + 4.46 + j * 0.5, 1.9, 1.96, MADERA[(j * 3 + (j >> 2)) % 4])
  l.bloque(60, 67.4, b + 7.6, b + 8.4, 1.96, 2.1, '#f7f5f0').bloque(61.4, 66, b + 8.8, b + 9.4, 1.96, 2.1, '#f7f5f0')
  v.bloque(A0 + 0.4, A1 - 0.4, b, b + 4, -2, -1.85, '#566a72'); pilares(l, reparte(A0 + 0.5, A1 - 0.5, 4), 0.7, b - 2, b + 4, -0.2, 1.7, '#84695f')
  // Remetido en diagonal y bloque poniente de dos niveles
  const s: Punto[] = [[1177.6, -2188.6], [1168.9, -2248.6], [1224.6, -2257.7], [1241.6, -2244.7], [1262, -2237.6], [1267.6, -2201.8]]
  cuerpo(t, s, { y0: b - 0.4, y1: b + 6.6, color: BL, techo: '#d8d8d4', corona: '#ffffff' })
  const d = t.lienzo('liso', [[1224.6, -2257.7], [1241.6, -2244.7]]), dv = t.lienzo('vidrio', [[1224.6, -2257.7], [1241.6, -2244.7]])
  dv.bloque(1, d.largo - 1, b, b + 3, 0, 0.06, CRISTAL); d.bloque(0, d.largo, b + 3.2, b + 3.7, 0, 1.6, '#ffffff')
  const d2 = t.lienzo('liso', [[1241.6, -2244.7], [1262, -2237.6]]), d3 = t.lienzo('vidrio', [[1241.6, -2244.7], [1262, -2237.6]])
  d3.bloque(0.5, d2.largo - 1, b, b + 3, 0, 0.06, CRISTAL); d2.bloque(0, d2.largo, b + 3.2, b + 3.7, 0, 1.6, '#ffffff')
  const w = t.lienzo('liso', [[1168.9, -2248.6], [1224.6, -2257.7]]), g = t.lienzo('vidrio', [[1168.9, -2248.6], [1224.6, -2257.7]]), W = w.largo
  w.bloque(4, W - 0.8, b + 6.4, b + 9.6, -34, -3, '#ecece8').bloque(4, 17, b + 7.9, b + 9.4, -3, -2.8, '#dcc06a').bloque(17.2, W - 4, b + 7.7, b + 10, -3, -2.7, '#b9645f').bloque(8, 14.6, b + 6.8, b + 7.4, -3, -2.85, '#3c3c3e')
  w.bloque(0, W, b + 3.2, b + 3.75, 0, 0.7, '#ffffff').bloque(0, W, b - 3, b + 0.25, 0, 2.4, '#b0746a')
  w.bloque(4, 15.4, b + 0.2, b + 2.9, 0, 0.08, '#5c5856'); for (const j of rango(6)) w.bloque(4, 15.4, b + 0.5 + j * 0.42, b + 0.56 + j * 0.42, 0, 0.13, '#46423f')
  g.bloque(17, W - 1.2, b + 0.2, b + 3, 0, 0.07, CRISTAL); columnas(w, reparte(16.2, W - 0.6, 5), 0.34, b, b + 3.3, 0.5, '#ffffff')
  w.bloque(17.6, 26, b + 4.4, b + 6.2, 0, 0.3, '#ffffff'); g.bloque(17.9, 25.7, b + 4.7, b + 5.9, 0.3, 0.34, '#3d4a50'); for (const a of [19.85, 21.8, 23.75]) w.bloque(a - 0.06, a + 0.06, b + 4.7, b + 5.9, 0.34, 0.4, '#ffffff')
  equipos(w, b + 6.6, [40, -44], [52, -20]); equipos(w, b + 9.6, [14, -12], [30, -14], [44, -24]); equipos(l, b + 8.4, [10, -20], [26, -22], [40, -16]); equipos(l, b + 11.2, [56, -20], [80, -18], [70, -30])
  cubierta(l, b + 8.4, 2, 44, -32, -10, 5)
  // Tienda del oriente: muro blanco largo y locales en nivel elevado hacia el estacionamiento
  const c: Punto[] = [[1469.2, -2279], [1475.9, -2230.9], [1360.6, -2214.6], [1349.2, -2297], [1419.5, -2292], [1421.2, -2279.2], [1450.1, -2283.2], [1451.1, -2276.1]], T = b + 11.8
  cuerpo(t, c, { y0: b, y1: T, color: BL, techo: '#d8d8d4', corona: '#ffffff' })
  const o = t.lienzo('liso', [[1355.2, -2253.4], [1349.2, -2297]]), ov = t.lienzo('vidrio', [[1355.2, -2253.4], [1349.2, -2297]]), O = o.largo, q = b + 2.4
  o.bloque(0, O, b - 2, q, 0, 2.6, '#d4d2cc').bloque(0, O, q + 3.2, q + 4, 0, 2.9, '#ffffff').bloque(0, O, q + 0.95, q + 1.02, 2.48, 2.55, '#d9d9d6')
  ov.bloque(0.4, O - 0.4, q, q + 3, 0, 0.08, CRISTAL); columnas(o, reparte(0.4, O - 0.4, 8), 0.22, q, q + 3.2, 2.3, '#ffffff')
  for (const i of rango(24)) o.bloque(0.3 + i * O / 24, 0.36 + i * O / 24, q, q + 1, 2.48, 2.54, '#d9d9d6')
  for (const p of [[[1349.2, -2297], [1419.5, -2292]], [[1421.2, -2279.2], [1450.1, -2283.2]]] as Lado[]) {
    const k = t.lienzo('liso', p), G = k.largo
    k.bloque(0, G, b - 3, b + 2, 0, 0.12, '#c8c6c0').bloque(0, G, T - 2, T - 1.6, 0, 0.12, '#dcdcd7')
    for (const a of reparte(0, G, Math.round(G / 9))) k.bloque(Math.max(0, a - 0.35), Math.min(G, a + 0.35), b - 3, T - 2, 0, 0.2, '#fafaf7')
  }
  const k = t.lienzo('liso', [[1349.2, -2297], [1419.5, -2292]]); cubierta(k, T, 8, 66, -66, -8, 6); equipos(k, T, [12, -10], [34, -12], [60, -12], [84, -30], [30, -58])
  for (const [i, [x, n]] of [...rango(2).map(i => en(w, 14 + i * 24, 6)), ...[8, 26, 44, 82].map(a => en(l, a, 8.6))].entries()) t.palma(x, n, 7 + i % 3)
}

function servis(t: Taller) {
  // `s` corre de poniente a oriente por el costado sur; el hastial mira al poniente
  const S: Lado = [[1243.9, -2198], [1442.3, -2226.3]], s = t.lienzo('liso', S), A = 14, B = 37.4, b = -11, AL = b + 6.2, C = b + 9.6, TE = '#c4c6c4'
  const W: Lado = [en(s, A, -B), en(s, A, 0)], h = t.lienzo('liso', W), g = t.lienzo('vidrio', W), m = B / 2
  const nave = (a0: number, a1: number, alero: number, cumbre: number, muro: string) => {
    const f = t.lienzo('liso', [en(s, a0, -B), en(s, a0, 0)])
    silueta(f, [[0, b - 3], [B, b - 3], [B, alero], [m, cumbre], [0, alero]], a0 - a1, 0, muro)
    silueta(f, [[-0.7, alero - 0.12], [m, cumbre + 0.02], [B + 0.7, alero - 0.12], [B + 0.7, alero + 0.18], [m, cumbre + 0.32], [-0.7, alero + 0.18]], a0 - a1 - 0.5, 0.9, TE)
    const z = Math.atan2(cumbre - alero, m)
    for (const i of rango(Math.floor((a1 - a0) / 9))) for (const k of [-1, 1]) f.pon(new THREE.BoxGeometry(m * 0.62, 0.1, 1.3).rotateZ(-k * z), '#eef3f1', m + k * m * 0.5, (alero + cumbre) / 2 + 0.24, -6 - i * 9)
  }
  nave(A, 101, AL, C, '#ddd9e2'); nave(131, 199.6, b + 7.4, C + 0.8, '#e4e2de')
  // Tramo bajo con patio entre las dos naves
  const P: Punto[] = [en(s, 108, -11), en(s, 124, -11), en(s, 124, -27), en(s, 108, -27)]
  cuerpo(t, [en(s, 101, 0), en(s, 131, 0), en(s, 131, -B), en(s, 101, -B)], { y0: b, y1: b + 4.4, color: '#e4e2de', techo: '#cfcdc6', patios: [P] })
  t.losa('liso', P, -10.4, '#9b958a')
  // Mural tropical: fondo azul y magenta con hojas, flores y picos
  h.bloque(0, B, b - 2, b + 3.9, 0, 0.05, '#2a2f7a')
  silueta(h, [[0.2, b + 3.9], [B - 0.2, b + 3.9], [B - 0.2, AL - 0.15], [m, C - 0.12], [0.2, AL - 0.15]], 0, 0.05, '#2f3590')
  const T = ['#e0408f', '#f07ab8', '#d9343f', '#c3d13a', '#7a4fb0', '#f08a3a', '#2b8f9c', '#d770b6', '#f2c33d', '#e0408f', '#4fa35a', '#ef5f86'], r = azar(1772)
  const cabe = (a: number, y: number, e: number) => a > e && a < B - e && y > b + 0.2 + e && y + e < AL - 0.1 + (C - AL) * (1 - Math.abs(a - m) / m)
  // Cada hoja sube 2 cm sobre las que tapa, para que no parpadeen
  const puestas: number[][] = []
  for (const i of rango(420)) {
    const l = i < 160 ? 2.5 + r() * 1.6 : 1.2 + r() * 1.2, a = r() * B, y = b + r() * (C - b)
    if (!cabe(a, y, l * 0.42) || Math.abs(a - m) < 6.4 && y < b + 4.2 || puestas.length > 175) continue
    const nivel = Math.max(0, ...puestas.filter(q => Math.hypot(q[0] - a, q[1] - y) < (q[2] + l) * 0.45).map(q => q[3] + 1))
    puestas.push([a, y, l, nivel])
    hoja(h, l * (0.34 + r() * 0.2), l, T[Math.floor(r() * T.length)], a, y, r() * 6.28, 0.08 + nivel * 0.02)
  }
  // Dos cabezas de ave rosa: la del norte junto a su óculo y la del sur, mayor, pegada al arco
  const Z = 0.1 + 0.02 * Math.max(...puestas.map(q => q[3]))
  for (const [a, y, e, k] of [[m - 7.2, b + 6.1, 1.25, -1], [m + 5.2, b + 6.9, 1.75, 1]]) {
    h.pon(new THREE.CircleGeometry(e, 18), '#d770b6', a, y, Z).pon(new THREE.CircleGeometry(e * 0.24, 12), '#ffffff', a - 0.1, y + e * 0.2, Z + 0.05).pon(new THREE.CircleGeometry(e * 0.13, 10), '#1d2150', a - 0.1, y + e * 0.2, Z + 0.08)
    hoja(h, e * 0.8, e * 1.6, '#cddb3e', a - e * 0.75, y - e * 0.7, k * 0.6, Z + 0.03)
  }
  // Ventana en arco, óculos de aro rosa, acceso ancho y placa donde va el nombre
  luneta(h, m, b + 7.1, 1.75, 1.75, Z + 0.1, '#e58ab8'); h.bloque(m - 1.75, m + 1.75, b + 5.4, b + 7.1, 0, Z + 0.1, '#e58ab8')
  luneta(g, m, b + 7.1, 1.4, 1.4, Z + 0.14, '#3a474c'); g.bloque(m - 1.4, m + 1.4, b + 5.7, b + 7.1, Z + 0.05, Z + 0.14, '#3a474c')
  for (const [a, y] of [[m - 8.9, 5.3], [m + 10, 6.2]]) h.pon(new THREE.CircleGeometry(0.62, 18), '#e0408f', a, b + y, Z + 0.1).pon(new THREE.CircleGeometry(0.46, 18), '#2b3238', a, b + y, Z + 0.13)
  h.bloque(m - 3.4, m + 3.4, b + 4.35, b + 4.65, 0.05, Z + 0.1, '#e8dcd6').bloque(m - 2.6, m + 2.6, b + 4.85, b + 5.15, 0.05, Z + 0.1, '#e8dcd6')
  h.hueco(m - 6, m + 6, b, b + 3.8, 0.27, '#2c2a30', Claro.aparador); h.bloque(m - 6.3, m + 6.3, b + 3.8, b + 4.05, 0, 0.5, '#f4f4f2')
  for (const a of [m - 6.15, m - 2, m + 2, m + 6.15]) h.bloque(a - 0.2, a + 0.2, b - 1, b + 3.8, 0.1, 0.5, '#f4f4f2')
  // Anexos bajos, blanco y lila, con pórticos de losa plana
  for (const [a0, a1, c] of [[0, 10.5, '#f4f4f2'], [B - 10, B, '#b79bd0']] as [number, number, string][]) {
    h.bloque(a0, a1, b - 2, b + 3.4, 0.1, 9.4, c).bloque(a0 - 0.1, a1 + 0.1, b + 3.4, b + 3.7, 0, 12, '#ffffff')
    g.bloque(a0 + 1.2, a1 - 1.2, b, b + 2.5, 9.4, 9.46, CRISTAL); pilares(h, [a0 + 0.4, a1 - 0.4], 0.4, b - 2, b + 3.4, 11, 11.5, '#ffffff')
  }
}

// ── Mercado Nicolás Bravo ─────────────────────────────────────────

/** Ventana de marco de cantera con hoja oscura y herrería, más ligera que `vanoDe`. */
function ventana(t: Taller, q: Lado, a: number, y: number, w: number, h: number, marco: string, hoja: string) {
  const c = t.lienzo('cantera', q), l = t.lienzo('liso', q)
  c.bloque(a - w / 2 - 0.27, a + w / 2 + 0.27, y - 0.24, y + h + 0.27, 0, 0.1, marco)
  l.claro(Claro.ventana, a, y, w, h, 0.13, hoja)
}

function nicolasBravo(t: Taller) {
  const c: Punto[] = [[-698.2, -183.8], [-764, -181.7], [-765, -218.4], [-699.3, -220.2]], b = -14.2, P1 = b + 4.1, T = b + 7.9, CREMA = '#e8e0cf', CANTERA = '#a08e88', TERRACOTA = '#a5705f', NEGRO = '#2b2726', fondo = 3.6
  const E: Lado = [c[3], c[0]], N: Lado = [c[0], c[1]], O: Lado = [c[1], c[2]], S: Lado = [c[2], c[3]]
  const e = t.lienzo('liso', E), k = t.lienzo('cantera', E), L = e.largo, n = 9, m = 1.5, w = (L - m * 2) / n
  // Frente: portal de nueve claros con ocho columnas terracota y el piso alto volado encima
  e.bloque(0, L, P1, T, -fondo - 0.4, 0, CREMA).bloque(m, L - m, b + 0.1, P1, -fondo - 0.4, -fondo, '#efdfae').bloque(m, L - m, b + 0.1, b + 1.1, -fondo, -fondo + 0.05, TERRACOTA)
  k.bloque(0, L, b - 5, b + 0.1, -fondo - 0.4, 0.12, '#8f857f')
  for (const i of rango(n)) {
    const a = m + (i + 0.5) * w
    ventana(t, E, a, P1 + 1.35, 1.1, 1.75, CANTERA, '#5b4232')
    k.bloque(a - 1.05, a + 1.05, b + 0.1, b + 3.05, -fondo + 0.05, -fondo + 0.17, CANTERA); e.hueco(a - 0.75, a + 0.75, b + 0.1, b + 2.75, -fondo + 0.22, '#5b4232', Claro.puerta)
    if (i) { const x = m + i * w; e.bloque(x - 0.32, x + 0.32, b + 0.1, P1 - 0.45, -0.72, -0.08, TERRACOTA).bloque(x - 0.44, x + 0.44, b + 0.1, b + 0.7, -0.84, 0.02, '#95604f').bloque(x - 0.75, x + 0.75, P1 - 0.45, P1, -0.76, -0.04, TERRACOTA) }
  }
  rotulo(e, 'MERCADO', m + w * 1.6, P1 + 0.32, 0.56, 0.06, '#241f1e', 0.75, 0.55); rotulo(e, 'NICOLAS BRAVO', m + w * 6.2, P1 + 0.32, 0.7, 0.06, '#241f1e', 0.75, 0.55)
  const farol = (l: Lienzo, a: number, y: number) => l.bloque(a - 0.03, a + 0.03, y, y + 0.06, 0, 0.72, NEGRO).pon(farola(new THREE.CylinderGeometry(0.19, 0.11, 0.42, 6)), '#d9cfa6', a, y - 0.4, 0.68).pon(new THREE.CylinderGeometry(0.03, 0.24, 0.24, 6), NEGRO, a, y - 0.07, 0.68).pon(new THREE.CylinderGeometry(0.12, 0.05, 0.1, 6), NEGRO, a, y - 0.65, 0.68)
  for (const a of [m + w * 3.1, m + w * 4, L - 0.9]) farol(e, a, P1 + 1)
  // Costados y fondo: puertas abajo y ventanas arriba, sobre un andén con barandal
  for (const [q, ejes, anden] of [[N, 13, 1.35], [O, 9, 0], [S, 13, 1.35]] as [Lado, number, number][]) {
    const l = t.lienzo('liso', q), z = t.lienzo('cantera', q), G = l.largo, u = (G - 3) / ejes
    l.bloque(0, G, b - 6, T, -0.5, 0, CREMA).bloque(0, G, b, b + 0.95, 0, 0.05, TERRACOTA)
    for (const i of rango(ejes)) {
      const a = 1.5 + (i + 0.5) * u
      z.bloque(a - 0.95, a + 0.95, b + 0.1, b + 3.05, 0, 0.12, CANTERA); l.hueco(a - 0.65, a + 0.65, b + 0.1, b + 2.75, 0.16, '#5b4232', Claro.puerta)
      ventana(t, q, a, P1 + 1.35, 1, 1.75, CANTERA, '#5b4232')
    }
    for (const a of [G * 0.25, G * 0.75]) farol(l, a, P1 + 0.6)
    if (!anden) continue
    l.bloque(0, G, b - 6, b - 0.1, 0, anden, '#a07465').bloque(0, G, b - 0.1, b + 0.1, 0, anden + 0.05, '#a7776a').reja(0, G, b + 0.1, b + 1.1, anden - 0.08, 1.1)
  }
  // Pilastras de cantera en las esquinas y cornisa pesada
  for (const q of [E, N, O, S]) {
    const z = t.lienzo('cantera', q)
    for (const a of [0.55, z.largo - 0.55]) { z.bloque(a - 0.7, a + 0.7, b - 5, T - 0.4, 0, 0.26, CANTERA).bloque(a - 0.85, a + 0.85, T - 0.8, T - 0.45, 0, 0.42, CANTERA) }
    z.cornisa(T + 0.35, 0.5, 0.6, CANTERA); z.bloque(0, z.largo, T, T + 0.75, -0.5, 0, '#9a8a83')
  }
  t.losa('liso', c, T + 0.07, '#c7a596')
  // Bóveda de lámina a lo largo, con franjas translúcidas
  const f0 = -61.5, f1 = -7.6, r = 13.4, x = L / 2, y = T + 0.9
  e.bloque(x - r, x + r, T, y, f0, f1, CREMA)
  cascaron(e, x, y, r + 0.5, 3.5, f0 - 0.4, f1 + 0.4, '#bfc3c4', 0.22, 18)
  for (const f of [f0 + 0.1, f1 - 0.1]) luneta(e, x, y, r, 3.25, f, CREMA, 18)
  for (const i of rango(9)) { const f = f0 + 3.4 + i * 5.9; cascaron(e, x, y + 0.02, r + 0.53, 3.54, f - 0.55, f + 0.55, '#eaf1f2', 0.1, 18) }
}

// ── Macroplaza Estadio ────────────────────────────────────────────

function macroplaza(t: Taller) {
  const BL = '#eceeee', AZ = '#5f94a8', PILAR = '#c9c2b2', b = 0.2, COST = '#c9cfd2'
  /** Locales de un piso: pilares beige y marquesina volada de lámina con canto azul. */
  const locales = (q: Lado, vuelo = 3) => {
    const l = t.lienzo('liso', q), v = t.lienzo('vidrio', q), G = l.largo, n = Math.max(1, Math.round(G / 6)), y = Math.max(t.suelo(...q[0]), t.suelo(...q[1])), e = reparte(0.35, G - 0.35, n)
    v.bloque(0.4, G - 0.4, y, y + 2.9, 0, 0.06, CRISTAL)
    pilares(l, e, 0.7, y - 3, y + 4, 0, 0.45, PILAR)
    e.slice(1).forEach((a, i) => l.bloque(e[i] + 0.5, a - 0.5, y + 2.9, y + 3.8, 0, 0.2, ['#a5353b', '#e4e2da', '#3f6d8c', '#e4e2da', '#d9a93e'][i % 5]))
    perfil(l, [[0, y + 4.1], [vuelo, y + 4.7], [vuelo, y + 4.85], [0, y + 4.3]], 0, G, '#a9b0b4'); l.bloque(-0.1, G + 0.1, y + 4.6, y + 5.05, vuelo, vuelo + 0.12, AZ)
  }
  const lamina = (q: Lado, y0: number, y1: number, zoc = 1.2) => {
    const l = t.lienzo('liso', q), n = Math.round(l.largo / 1.7), w = l.largo / n
    l.bloque(0, l.largo, y0 - 4, y0 + zoc, 0, 0.1, PILAR)
    for (const i of rango(n)) l.pon(new THREE.PlaneGeometry(w * 0.3, y1 - y0 - zoc), COST, (i + 0.5) * w, (y1 + y0 + zoc) / 2, 0.03)
  }
  // Nave ancla al poniente
  const c: Punto[] = [[-3300.6, 2937.4], [-3324.6, 2816.1], [-3244, 2799.7], [-3227.6, 2881], [-3225.7, 2920.7]], T = b + 9.8
  cuerpo(t, c, { y0: b, y1: T, color: BL, techo: '#c8ccce', corona: '#f7f8f8' })
  lados(c).forEach(q => lamina(q, 3.4, T + 0.7))
  // Cine al norte: volumen de lámina blanca con placa roja lisa
  const d: Punto[] = [[-3217.6, 2960.6], [-3225.4, 2921], [-3224, 2912.6], [-3207, 2908.8], [-3151, 2902], [-3142.8, 2943.7]], U = b + 11
  cuerpo(t, d, { y0: b - 3, y1: U, color: BL, techo: '#c8ccce', corona: '#f7f8f8' })
  lados(d).forEach(q => lamina(q, Math.max(t.suelo(...q[0]), t.suelo(...q[1])), U + 0.7))
  // Cuerpo medio, más bajo, y su frente al estacionamiento
  const f: Punto[] = [[-3151.2, 2901.6], [-3207, 2908.4], [-3212, 2882.8], [-3186.8, 2877.4], [-3157, 2870.8]]
  cuerpo(t, f, { y0: b - 1.5, y1: b + 8, color: BL, techo: '#c8ccce' })
  const F: Lado = [[-3157, 2870.8], [-3142.8, 2943.7]], l = t.lienzo('liso', F), v = t.lienzo('vidrio', F), s = -2.2
  l.bloque(36, 66, s + 5.6, s + 9.6, 0.05, 0.5, '#f7f8f8')
  v.bloque(38, 64, s, s + 3.6, 0.1, 0.2, '#4c5a60'); l.bloque(37, 65, s + 3.7, s + 4.2, 0, 3.4, '#a9b0b4').bloque(37, 65, s + 3.6, s + 4.3, 3.4, 3.52, AZ); pilares(l, reparte(37.6, 64.4, 4), 0.6, s - 2, s + 3.7, 2.6, 3.2, PILAR)
  locales([[-3157, 2870.8], [-3151.2, 2900.4]]); locales([[-3186.8, 2877.4], [-3157, 2870.8]])
  // Tira de locales del oriente y patio entre las naves
  const g: Punto[] = [[-3205.9, 2791.9], [-3200, 2817.5], [-3194.7, 2820.5], [-3185.5, 2857], [-3189.9, 2861.6], [-3186.8, 2877], [-3212.2, 2882.4], [-3222, 2836], [-3231, 2834], [-3239, 2798.7]]
  cuerpo(t, g, { y0: b, y1: b + 6.4, color: BL, techo: '#c8ccce' })
  locales([[-3205.9, 2791.9], [-3200, 2817.5]]); locales([[-3194.7, 2820.5], [-3185.5, 2857]]); locales([[-3222, 2836], [-3212.2, 2882.4]].reverse() as Lado, 2.4)
  const patio: Punto[] = [[-3227.7, 2881], [-3237, 2834.6], [-3222, 2836.4], [-3212.2, 2882.6], [-3207.4, 2908.6], [-3224, 2912.4], [-3226.2, 2912.4]]
  t.losa('liso', patio, 2, '#a7a5a0')
  const q: Lado = [[-3224, 2912.6], [-3207, 2908.8]], h = t.lienzo('liso', q), hv = t.lienzo('vidrio', q), H = h.largo
  h.bloque(2.4, H - 2.4, 7.1, 9.9, 0.05, 0.3, '#b04b57').bloque(0, H, 5.1, 5.5, 0, 0.5, AZ).bloque(1.2, H - 1.2, 1.7, 3.4, 0.05, 0.16, '#9a9c9b'); hv.bloque(1.2, H - 1.2, 3.4, 4.9, 0.05, 0.1, '#39454c')
  for (const a of reparte(1.2, H - 1.2, 28)) h.bloque(a - 0.05, a + 0.05, 1.7, 3.5, 0.16, 0.24, '#7d8080')
  locales([[-3207, 2908.4], [-3212, 2882.8]], 2.2)
  const u: Lado = [[-3225.4, 2883.6], [-3222.4, 2911.6]]
  cuerpo(t, [u[0], u[1], [-3226, 2912.2], [-3227.9, 2883.6]], { y0: 1.7, y1: 6, color: PILAR, techo: '#c8ccce', pretil: 0.3 }); locales(u, 2.2)
  for (const p of [[-3216.5, 2894], [-3223, 2866]] as Punto[]) { t.liso.caja(2.4, 2.4, 1.8, 2.5, p[0], -p[1], '#5f7c46'); arbolito(t, p, 3.6, 2) }
  const r = t.lienzo('liso', [c[1], c[2]]); cubierta(r, T, 5, 76, -112, -8, 8); equipos(r, T, [16, -14], [44, -16], [66, -20], [30, -60], [58, -84])
  equipos(l, U, [44, -12], [60, -30], [50, -56]); equipos(l, b + 8, [12, -20], [20, -36])
  // Banco aislado en el estacionamiento
  const B: Punto[] = [[-3058.4, 2869.9], [-3077.1, 2873.7], [-3086.6, 2834], [-3069.3, 2830.2], [-3063.9, 2832.1]], y = -4.3
  cuerpo(t, B, { y0: y, y1: y + 5.9, color: '#f0f1f1', techo: '#d4d6d6' })
  const o = t.lienzo('liso', [B[1], B[2]]), ov = t.lienzo('vidrio', [B[1], B[2]]), nv = t.lienzo('vidrio', [B[0], B[1]]), no = t.lienzo('liso', [B[0], B[1]])
  ov.bloque(0.3, 25, y + 0.3, y + 3, 0, 0.07, '#39454c'); nv.bloque(13.4, 18.8, y + 0.3, y + 3, 0, 0.07, '#39454c').bloque(2, 3.4, y + 0.2, y + 2.6, 0, 0.07, '#39454c').bloque(7, 8.4, y + 0.2, y + 2.6, 0, 0.07, '#39454c')
  o.bloque(8, 14, y + 4, y + 5, 0, 0.2, '#28335a').bloque(29, 38, y + 3, y + 5, 0, 0.12, '#e6e7e2'); no.bloque(3.4, 8.4, y + 4, y + 5, 0, 0.2, '#28335a'); equipos(o, y + 5.9, [12, -9], [26, -9])
  // Cuerpo en L del sur: no salió en ninguna foto
  const z: Punto[] = [[-3259, 2798.4], [-3276.1, 2728.2], [-3254.2, 2722.8], [-3241.9, 2780.8], [-3211.6, 2773.9], [-3209.5, 2787.7]], Z = 13.2
  cuerpo(t, z, { y0: 1, y1: Z, color: BL, techo: '#c8ccce', corona: '#f7f8f8' })
  lados(z).forEach(q => lamina(q, Math.max(t.suelo(...q[0]), t.suelo(...q[1])), Z + 0.7, 3.6))
}

// ── Chedraui Centro ───────────────────────────────────────────────

function chedraui(t: Taller) {
  // La calle baja 4 m a lo largo del frente: la tienda queda al nivel alto y el estacionamiento debajo.
  // La vialidad del predio entra al edificio en a = 8: ahí va el vano, con la marquesina y el letrero encima, como en la foto
  const F: Lado = [[136.8, 761.6], [201.1, 730.3]], l = t.lienzo('liso', F), v = t.lienzo('vidrio', F), L = l.largo, N = -22.2, T = -14.2, CREMA = '#e3d9c2', PILAR = '#d8cdb6', PIEDRA = '#7d766c', D = 6, G0 = 16, G1 = 42
  const c: Punto[] = [[226.5, 880.8], [201.4, 859.6], en(l, 0, -D), en(l, L, -D), [247.2, 801.6], [262.8, 819]]
  cuerpo(t, c, { y0: -28.6, y1: T, color: CREMA, techo: '#c4c4c0', corona: '#e8dfcc' })
  // Terraza sobre la entrada al estacionamiento: muros de piedra, armadura blanca y barandal
  l.bloque(0, L, N - 0.4, N, -D, 0.1, '#e9e8e2')
  l.bloque(0, 2.4, -32, N - 0.4, -D, -0.5, PIEDRA).bloque(14.8, L - 0.05, -32, N - 0.4, -D, -0.5, PIEDRA)
  l.bloque(2.4, 14.8, -32, N - 0.4, -D, -D + 0.1, '#25272a')
  for (const a of [2.9, 14.3, 21, 28, 35, 42]) l.bloque(a - 0.45, a + 0.45, -32, N - 0.4, -1.6, -0.3, '#ded8ca')
  l.bloque(3.3, 13.9, N - 2.6, N - 2.05, -1.5, -0.7, '#cfc9bb')
  // Armadura en W con montantes, sobre el frente
  const A = 43.2, n = 12, w = A / n
  l.bloque(0, A, N - 2.05, N - 1.8, -0.25, 0.1, '#ffffff')
  for (const i of rango(n)) for (const e of [0, 1]) l.pon(new THREE.BoxGeometry(Math.hypot(w / 2, 1.4), 0.2, 0.18).rotateZ(e ? -Math.atan2(1.4, w / 2) : Math.atan2(1.4, w / 2)), '#ffffff', (i + 0.25 + e / 2) * w, N - 1.1, -0.08)
  pilares(l, reparte(0.15, A - 0.15, n / 2), 0.26, N - 1.8, N - 0.4, -0.2, 0.06, '#f4f4f0')
  for (const h of [0.25, 0.47, 0.69, 1.02]) l.bloque(0, L, N + h, N + h + (h > 1 ? 0.12 : 0.04), -0.05, 0.05, '#ffffff')
  for (const a of reparte(0.1, L - 0.1, 12)) l.bloque(a - 0.05, a + 0.05, N, N + 1.05, -0.05, 0.03, '#ffffff')
  // Muro crema: acceso acristalado, marquesina inclinada de cuatro huecos ovalados y placa casi cuadrada del letrero
  v.bloque(3.4, 13.6, N, N + 2.4, -D, -D + 0.1, CRISTAL); l.bloque(8.6, 12, N + 0.3, N + 1.7, -D + 0.1, -D + 0.3, '#d9773f')
  for (const a of [1.6, G1 + 7, G1 + 15, L - 0.6]) l.bloque(a - 0.6, a + 0.6, N, T + 0.7, -D, -D + 0.35, PILAR)
  perfil(l, [[-D, N + 3.3], [-2.4, N + 3.75], [-2.4, N + 3.95], [-D, N + 3.55]], 2.4, 15.4, '#f2f2ee')
  l.bloque(3, 14.6, N + 2.4, N + 3.3, -D, -D + 1.2, '#dedcd4')
  for (const i of rango(4)) l.pon(new THREE.CapsuleGeometry(0.3, 1.3, 3, 10).rotateZ(Math.PI / 2), '#8b8576', 4.6 + i * 2.8, N + 2.86, -D + 1)
  for (const a of [2.8, 15]) l.pon(new THREE.BoxGeometry(0.05, 0.05, 3.9).rotateX(0.45), '#7a7c7d', a, N + 4.6, -D + 1.8)
  const S = 8.6, octavo = (r: number, q: number): [number, number][] => [[S - r + q, -r], [S + r - q, -r], [S + r, -r + q], [S + r, r - q], [S + r - q, r], [S - r + q, r], [S - r, r - q], [S - r, -r + q]].map(([a, y]) => [a, N + 6.05 + y])
  silueta(l, octavo(2.05, 0.55), -D, -D + 0.35, '#2f5597'); silueta(l, octavo(1.8, 0.45), -D + 0.35, -D + 0.43, '#f2f0ea')
  l.bloque(S - 1.78, S + 1.78, N + 4.75, N + 5.5, -D + 0.43, -D + 0.5, '#d3473a').bloque(S - 0.9, S + 0.9, N + 6.1, N + 7.4, -D + 0.43, -D + 0.5, '#e8733a').bloque(S - 1.5, S + 1.5, N + 5.65, N + 5.95, -D + 0.43, -D + 0.5, '#2f5597')
  // Bloque gris oscuro contiguo
  l.bloque(G0, G1, N - 0.1, T + 1.4, -D - 14, -D + 0.6, '#6c727b').bloque(G0 - 0.1, G1 + 0.1, T + 1.4, T + 1.6, -D - 14.1, -D + 0.7, '#7d838c')
  for (const y of [2.9, 5.8]) l.bloque(G0, G1, N + y, N + y + 0.05, -D + 0.6, -D + 0.65, '#565c65')
  l.bloque(G0 + 3.4, G0 + 10, N + 4.9, N + 6.7, -D + 0.6, -D + 0.75, '#a3a8ae'); v.bloque(G0 + 4, G1 - 4, N, N + 2.5, -D + 0.6, -D + 0.7, '#4d5f69')
  // Rampa corta del extremo oriente, donde la calle casi alcanza la terraza, y asfalto de la entrada
  const [rx, ry] = en(l, L + 8.5, -3), z = t.suelo(rx, ry) + 0.05
  silueta(l, [[L - 0.02, -27], [L + 8.5, -27], [L + 8.5, z], [L - 0.02, N]], -D, 0, '#c9c7c0')
  calle(t, [en(l, L, -5.8), en(l, 1, -5.8)], [en(l, L, 8), en(l, 4.5, 12)], 10, '#77787a')
  // Costado norponiente: estacionamiento abierto abajo, muro crema arriba
  const O = t.lienzo('liso', [[201.4, 859.6], en(l, 0, -D)]), Q = O.largo
  O.bloque(1, Q - 1, -29, N - 1.1, 0, 0.06, '#2d2f31').bloque(0, Q, N - 1.2, N - 0.3, 0, 0.4, '#ffffff').bloque(0, Q, -32, -27.3, 0, 0.5, '#8d8478')
  for (const a of reparte(0.5, Q - 0.5, 12)) O.bloque(a - 0.45, a + 0.45, -31, T + 0.7, 0, 0.35, '#d8cdb6')
  cubierta(O, T, 6, Q - 6, -58, -8, 10); equipos(O, T, [12, -14], [34, -18], [60, -14], [82, -20], [48, -44]); O.bloque(8, Q - 14, T - 0.1, T + 1, -34, -31, '#b9b9b4')
}

// ── Central de Abastos ────────────────────────────────────────────

const TINTAS = ['#76a870', '#d79a6a', '#5a6fa8', '#ece9e0', '#e4e0d6', '#bf7a6b', '#dcc27a', '#7fb0a0', '#ece9e0', '#b08a76', '#87a5c6', '#d8d3c6']
/** Una hilera de bodegas espalda con espalda. Esquinas: norponiente, surponiente, suroriente y nororiente. */
function hilera(t: Taller, [no, so, se, ne]: Punto[], semilla: number) {
  const r = azar(semilla)
  for (const [lado, otro] of [[[no, so], [ne, se]], [[se, ne], [so, no]]] as [Lado, Lado][]) {
    const l = t.lienzo('liso', lado), L = l.largo, n = Math.round(L / 8.4), w = L / n, o = t.lienzo('liso', otro)
    for (const i of rango(n)) {
      const a0 = i * w, a1 = a0 + w, a = a0 + w / 2, p = en(l, a, 0), q = en(o, a * o.largo / L, 0), d = Math.hypot(p[0] - q[0], p[1] - q[1]) / 2, y = t.suelo(...p), dos = r() < 0.55, h = dos ? 6.4 + r() * 1.4 : 4.6 + r() * 0.8, c = TINTAS[Math.floor(r() * 12)], tabique = dos && r() < 0.25
      const caja = (b0: number, b1: number, y0: number, y1: number, f0: number, f1: number, k: string) => l.bloque(b0, b1, y0, y1, f0, f1, k)
      caja(a0 + 0.02, a1 - 0.02, y - 2.5, y + h, -d, 0, ['#d9d5ca', '#cfcac0', '#c9c4bb', '#d3b8a8'][Math.floor(r() * 4)])
      caja(a0 + 0.06, a1 - 0.06, y - 1, y + h + 0.5, 0, 0.14, tabique ? '#b07a5e' : c)
      const abierta = r() < 0.3
      if (abierta) l.hueco(a - w * 0.37, a + w * 0.37, y, y + 3.1, 0.2, '#5b4232', Claro.local); else caja(a - w * 0.37, a + w * 0.37, y, y + 3.1, 0.14, 0.2, ['#c6cacb', '#b7bcbe', '#8fa3b5'][Math.floor(r() * 3)])
      if (abierta) caja(a - w * 0.3, a + w * 0.3, y, y + 1.1, 0.2, 1.3, ['#d99a3a', '#b98a58', '#8faa3f', '#c9543a'][Math.floor(r() * 4)])
      if (dos) { l.hueco(a - w * 0.3, a - w * 0.06, y + 4.4, y + 5.6, 0.2, '#b9bab6', Claro.cancel); if (r() < 0.6) l.hueco(a + w * 0.08, a + w * 0.32, y + 4.4, y + 5.6, 0.2, '#b9bab6', Claro.cancel) }
      else caja(a - w * 0.36, a + w * 0.36, y + 3.75, y + 4.5, 0.14, 0.3, TINTAS[Math.floor(r() * 12)])
      // Marquesina de lámina sobre el andén
      if (r() < 0.75) { perfil(l, [[0.1, y + 3.75], [3.2, y + 3.25], [3.2, y + 3.4], [0.1, y + 3.9]], a0 + 0.05, a1 - 0.05, r() < 0.7 ? '#a7abaa' : c); caja(a0 + 0.1, a0 + 0.22, y - 1, y + 3.3, 2.95, 3.07, '#5a4a3a') }
      // Azotea: paneles solares en algunas y tinacos en otras
      const s = r()
      if (s < 0.09) {
        l.pon(new THREE.BoxGeometry(w * 0.7, 0.1, d * 0.5).rotateX(0.2), '#2c3f5e', a, y + h + 0.9, -d * 0.45)
        for (const e of [-1, 1]) for (const k of [-1, 1]) caja(a + e * w * 0.3 - 0.04, a + e * w * 0.3 + 0.04, y + h - 0.1, y + h + 0.9 - k * d * 0.2 * Math.tan(0.2), d * (k * 0.2 - 0.45) - 0.04, d * (k * 0.2 - 0.45) + 0.04, '#8b9094')
      } else if (s < 0.4) l.pon(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 8), '#33353a', a + 1.5, y + h + 0.65, -d * 0.6)
    }
  }
}
const HILERAS: Punto[][] = [
  [[2177.5, 1690], [2204, 1526], [2244, 1520.5], [2217, 1694]], [[2246, 1683], [2269.5, 1515], [2313, 1510], [2284, 1687]], [[2317.5, 1668], [2347.5, 1497], [2377, 1500], [2353, 1670.5]],
  [[2382, 1658], [2407, 1493], [2435.5, 1492], [2416, 1666]], [[2425.5, 1661], [2443, 1489], [2459.5, 1485], [2443, 1665]], [[2456, 1656.5], [2481, 1481], [2494, 1482], [2473, 1658.5]], [[2488, 1658], [2507, 1477], [2528, 1479.2], [2507, 1660]],
  [[2518, 1651.5], [2553.5, 1466], [2582, 1470.5], [2545, 1655.5]], [[2578.5, 1653.5], [2615, 1466.5], [2647, 1469.5], [2609.5, 1659.5]], [[2640, 1653.5], [2677, 1469], [2702.5, 1474], [2668, 1658.5]],
]
const hileras = (d: number, h: number) => (t: Taller) => HILERAS.slice(d, h).forEach((q, i) => {
  hilera(t, q, 90 + d + i)
  // Calle de concreto y camiones hasta la hilera siguiente
  const s = HILERAS[d + i + 1], r = azar(300 + d + i)
  if (!s) return
  calle(t, [q[3], q[2]], [s[0], s[1]], 12, '#9d9b95')
  const l = t.lienzo('liso', [q[2], q[3]]), ancho = Math.hypot(s[0][0] - q[3][0], s[0][1] - q[3][1])
  for (const k of rango(4)) { const a = 14 + k * 38 + r() * 18, f = k % 2 ? 4.6 : ancho - 4.8; if (ancho > 9) camion(t, en(l, a, f), l.giro + (k % 2 ? 0 : Math.PI), ['#e9eaea', '#6f86a8', '#e9eaea', '#c9a35f', '#a8655c'][Math.floor(r() * 5)]) }
})

export const OBRAS: Obra[] = [
  { id: 'mercado-san-juan', centro: [920, 333], uso: Uso.tienda, haz: sanJuan },
  { id: 'cinepolis-la-huerta', centro: [-2787, -2412], uso: Uso.vestibulo, haz: cine },
  { id: 'escala-la-huerta', centro: [-2938, -2550], uso: Uso.tienda, haz: escala },
  { id: 'home-depot-la-huerta', centro: [-2973, -2680], uso: Uso.tienda, haz: ferreteria },
  { id: 'costco', centro: [-1953, -3471], uso: Uso.tienda, haz: costco },
  { id: 'plaza-fiesta-camelinas', centro: [1315, -2240], uso: Uso.tienda, haz: plazaFiesta },
  { id: 'servis-camelinas', centro: [1300, -2190], uso: Uso.tienda, haz: servis },
  { id: 'mercado-nicolas-bravo', centro: [-732, -201], uso: Uso.tienda, haz: nicolasBravo },
  { id: 'soriana-chapultepec', centro: [3240, -1398], uso: Uso.tienda, haz: sorianaChapultepec },
  { id: 'soriana-la-huerta', centro: [-2088, -3348], uso: Uso.tienda, haz: sorianaHuerta },
  { id: 'macroplaza-estadio', centro: [-3205, 2860], uso: Uso.tienda, haz: macroplaza },
  ...([[2230, 1605], [2315, 1590], [2425, 1575], [2500, 1570], [2585, 1565], [2660, 1565]] as Punto[]).map((centro, i): Obra => ({ id: 'abastos-' + (i + 1), centro, haz: hileras(...([[0, 1], [1, 3], [3, 5], [5, 7], [7, 9], [9, 10]] as [number, number][])[i]) })),
  { id: 'chedraui-centro', centro: [199, 805], uso: Uso.tienda, haz: chedraui },
  { id: 'soriana-manuel-muniz', centro: [-657, -589], uso: Uso.tienda, haz: sorianaMuniz },
]
