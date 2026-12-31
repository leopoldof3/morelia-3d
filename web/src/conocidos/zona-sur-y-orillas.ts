import * as THREE from 'three'
import { azar } from '../datos'
import { Modelo } from '../modelo'
import { palma } from '../oriente'
import { lados, Lienzo, type Punto } from '../palacios'
import { labrada, Talla } from '../talla'
import type { Obra, Taller } from './taller'

/** El sur de la ciudad y sus orillas: hotel, corporativo, templo de pueblo, hospitales, y tres casas del centro. */
type P3 = [x: number, norte: number, alto: number]
type Lado = [Punto, Punto]
const RAD = Math.PI / 180
const veces = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }
const rect = (x0: number, y0: number, x1: number, y1: number): Punto[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
const mezcla = (a: number, b: number, u: number) => a + (b - a) * u
/** Caja por sus seis caras, en ejes propios de `aparte`. */
const caja = (m: Modelo, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string) => m.caja(x1 - x0, z1 - z0, y0, y1, (x0 + x1) / 2, (z0 + z1) / 2, color)
/** Los cuatro costados de una caja, en ejes propios: frente (+z), derecha (+x), fondo e izquierda. */
const costados = (x0: number, x1: number, z0: number, z1: number) => lados(rect(x0, -z1, x1, -z0))

/** Caras planas dadas por sus esquinas; miran hacia afuera de `dentro` o, sin él, hacia arriba. */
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
/** Barra recta entre dos puntos. */
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1])
  const g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Tubo entre dos puntos. */
function tubo(m: Modelo, a: P3, b: P3, r0: number, r1: number, color: string, n = 6) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1]), d = q.clone().sub(p)
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Piso, pasto o agua que sigue el terreno. */
function manto(t: Taller, contorno: Punto[], color: string, sube = 0.12, tope = 11) {
  const cc = lados(contorno).map(l => l[0]), sale: P3[][] = []
  const parte = (a: Punto, b: Punto, c: Punto) => {
    const l = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, r]) => ({ d: Math.hypot(p[0] - q[0], p[1] - q[1]), p, q, r })).sort((u, v) => v.d - u.d)[0]
    if (l.d < tope) return void sale.push([a, b, c].map(p => [...p, t.suelo(...p) + sube] as P3))
    const m: Punto = [(l.p[0] + l.q[0]) / 2, (l.p[1] + l.q[1]) / 2]
    parte(l.p, m, l.r); parte(m, l.q, l.r)
  }
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(cc.map(p => new THREE.Vector2(...p)), [])) parte(cc[a], cc[b], cc[c])
  caras(t.liso, color, null, ...sale)
}
/** Muro con vanos calados: [eje, ancho, piso, alto]. */
function pared(l: Lienzo, a0: number, a1: number, y0: number, y1: number, color: string, vanos: number[][], grueso = 0.4, f = 0) {
  const s = new THREE.Shape(([[a0, y0], [a1, y0], [a1, y1], [a0, y1]] as Punto[]).map(q => new THREE.Vector2(...q)))
  for (const [a, w, y, h] of vanos) s.holes.push(new THREE.Path([[a - w / 2, y], [a - w / 2, y + h], [a + w / 2, y + h], [a + w / 2, y]].map(q => new THREE.Vector2(q[0], q[1]))))
  l.pon(new THREE.ExtrudeGeometry(s, { depth: grueso, bevelEnabled: false }), color, 0, 0, f - grueso)
}
/** Trazos de cada letra sobre una cuadrícula de 4 por 6. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], C: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0]], D: [[0, 0, 0, 6], [0, 6, 2.6, 6], [2.6, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 2.6, 0], [2.6, 0, 0, 0]], E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]],
  G: [[4, 6, 0, 6], [0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 3], [4, 3, 2.2, 3]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[2, 0, 2, 6]], L: [[0, 6, 0, 0], [0, 0, 4, 0]], M: [[0, 0, 0, 6], [0, 6, 2, 2.6], [2, 2.6, 4, 6], [4, 6, 4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]],
  O: [[0, 1, 0, 5], [0, 5, 1.2, 6], [1.2, 6, 2.8, 6], [2.8, 6, 4, 5], [4, 5, 4, 1], [4, 1, 2.8, 0], [2.8, 0, 1.2, 0], [1.2, 0, 0, 1]], P: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]],
  S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]], V: [[0, 6, 2, 0], [2, 0, 4, 6]], '.': [[0, 0, 0.6, 0]],
}
/** Renglón de letras sueltas centrado en `a`. */
function letrero(l: Lienzo, texto: string, a: number, y: number, h: number, f: number, color: string) {
  const u = h / 6, paso = u * 5.6, L = paso * texto.length - u * 1.6
  ;[...texto].forEach((c, i) => LETRAS[c]?.forEach(([x0, y0, x1, y1]) => l.pon(new THREE.BoxGeometry((Math.hypot(x1 - x0, y1 - y0) + 0.9) * u, u, 0.09).rotateZ(Math.atan2(y1 - y0, x1 - x0)), color, a + i * paso - L / 2 + (x0 + x1) / 2 * u, y + (y0 + y1) / 2 * u, f)))
}
const cipres = (m: Modelo, x: number, y: number, z: number, h: number, r = 0.42, color = '#33472f') => m.add(new THREE.SphereGeometry(1, 6, 5).scale(r, h / 2, r), color, x, y + h / 2, z)
/** Barandal de vidrio con pasamanos. */
const vidriera = (t: Taller, l: Lado, a0: number, a1: number, y: number, f: number, h = 1) => { t.lienzo('liso', l).bloque(a0, a1, y, y + h, f - 0.03, f + 0.03, '#9dbdb4').bloque(a0, a1, y + h, y + h + 0.05, f - 0.04, f + 0.04, '#d8dcda') }

// ── Hotel Gamma Beló ──────────────────────────────────────────────

function gamma(t: Taller) {
  const ROJO = '#7b4146', LOSA = '#f0f0ee', W = 18.18, D = 16.1
  manto(t, [[3020.8, -1909.5], [3013.5, -1909.5], [2993.5, -1881.5], [3004, -1873.2], [3015.6, -1862.5], [3023, -1862.5]], '#8d857d', 0.07, 7)
  t.aparte(3023.25, -1888.85, 273.3, t => {
    const m = t.liso, P = 3.9, C = 4.3, R = 14, S = 16.4, A = 19.7
    // Planta baja metida bajo la losa: paneles claros a la izquierda, vestíbulo oscuro y terraza a la derecha
    caja(m, -W, W, -3, P, -D, -3, '#e9e9e5')
    caja(m, -21.4, -2.6, -3, P, -12, -0.7, '#dfe5e2')
    for (let x = -14; x <= -2.6; x += 1.9) caja(m, x - 0.05, x + 0.05, 0.3, P, -0.7, -0.64, '#8f9a98')
    caja(m, -21.4, -2.6, 0, 0.3, -0.7, -0.62, LOSA); caja(m, -20.9, -19.2, 0.3, 3.7, -0.7, -0.6, '#b3242c')
    caja(m, -18.9, -14.4, 0.4, 3.5, -0.7, -0.62, '#6f6a80')
    caja(t.vidrio, -2.6, W - 1.2, 0.1, P, -3, -2.9, '#2f3a3d'); caja(m, 1.6, 2.4, 0, P, -2.6, -1.8, '#d9d7d1'); caja(m, 9, 9.8, 0, P, -2.6, -1.8, '#d9d7d1')
    caja(m, -2.6, W, -0.6, 0.16, -3, 2.6, '#6b4a38')
    caja(m, -21.9, W + 0.3, P, C, -D, 1.1, LOSA)
    // Caja de lámina acanalada, con tres hileras de ventanas chicas
    caja(m, -W, W, C, R, -D, 0, ROJO)
    const cols = [[-15.7, -12.4, -9.1], [3.9, 6.7, 10.1, 13.6, 16.8]], filas = [C + 1.15, C + 4.15, C + 7.05], hueco = (y: number, c: number[]) => filas.some(f => y > f - 0.12 && y < f + 0.92) ? c : []
    for (const [i, l] of costados(-W, W, -D, 0).entries()) {
      const c = t.lienzo('liso', l), L = c.largo, ejes = i === 0 ? cols.flat().map(x => x + W) : i === 2 ? Array.from({ length: 9 }, (_, k) => 3 + k * 3.8) : []
      for (let y = C + 0.12; y < R - 0.1; y += 0.4) {
        let a = 0
        for (const e of [...hueco(y, ejes), L + 1]) { const b = Math.min(L, e - 0.95); if (b > a) c.bloque(a, b, y, y + 0.17, 0, 0.07, '#683338'); a = e + 0.95 }
      }
      for (const e of ejes) for (const f of filas) { c.bloque(e - 0.95, e + 0.95, f - 0.07, f + 0.85, 0, 0.1, '#c9b79a'); t.lienzo('vidrio', l).bloque(e - 0.87, e + 0.87, f, f + 0.78, 0, 0.13, '#8fa39d') }
      for (const e of i === 0 ? [6.6, 11.3, 24.1, 29, 32.2] : [4, 8, 12]) c.bloque(e - 0.03, e + 0.03, C, R, 0, 0.09, '#562a2e')
    }
    // Volumen de vidrio claro que sobresale y toma los tres pisos
    caja(m, -7.5, 2.55, C - 0.1, R + 0.1, 0, 0.85, '#cfdad5')
    for (let x = -7.5; x < 2.5; x += 2.51) caja(t.vidrio, x + 0.04, x + 2.47, C, R + 0.05, 0.85, 0.95, '#c3d2cc')
    for (const y of [C + 0.5, C + 3.2, C + 6.4, R - 0.35]) { caja(m, -7.4, 2.45, y - 0.07, y + 0.07, 0.95, 1.05, '#f3f6f4'); for (let x = -7.1; x < 2.4; x += 0.62) caja(m, x - 0.05, x + 0.05, y - 0.22, y + 0.22, 0.95, 1.08, '#eef2f0') }
    for (const [x, y] of [[-6.4, C + 1.5], [-1.4, C + 1.3], [-6.2, C + 4.6], [-2, C + 7.7]]) caja(m, x, x + 3, y, y + 0.55, 0.95, 0.99, '#7d8f8c')
    // Entrepiso retraído, dos losas con alero y ático de vidrio
    caja(m, -W + 1.2, W - 1.2, R, S, -D + 1.2, -1.3, '#ecebe7')
    caja(t.vidrio, -W + 1.5, -10.4, R + 0.5, S - 0.2, -1.3, -1.22, '#a9bdb8')
    for (let x = -8.4; x < W - 2.6; x += 3.45) caja(t.vidrio, x, x + 2.9, R + 0.9, S - 0.25, -1.3, -1.2, '#54636a')
    const losa = (y: number, e: number) => { caja(m, -W - 1.5, W + 0.7, y, y + 0.42, -D - 0.5, e, LOSA); caja(m, -W - 0.9, W + 0.3, y - 0.22, y, -D, e - 0.6, '#dcdcd8') }
    losa(S, 0.9)
    caja(t.vidrio, -W + 1.4, W - 1, S + 0.4, A, -D + 1, -1.1, '#7f979a')
    for (let x = -W + 1.4; x <= W - 1; x += 1.68) caja(m, x - 0.05, x + 0.05, S + 0.4, A, -1.1, -1, '#dfe4e2')
    for (const y of [[R, S], [S + 0.4, A]]) for (const x of [-W + 0.6, W - 0.5]) m.prisma(0.2, 8, y[0], y[1], x, -0.5, '#f4f4f2')
    losa(A, 0.7)
    caja(m, -W, W, A + 0.42, A + 0.5, -D + 0.6, -0.4, '#d6d6d1'); caja(m, 6, 12, A + 0.42, A + 2.2, -11, -6, '#dcdbd6')
    // Anuncio: solo sus dos paños de color
    caja(m, -13.8, -9.2, A + 0.7, A + 4.5, -1.6, -1.3, '#2fb5a4'); caja(m, -9.2, -2.2, A + 1.5, A + 4.5, -1.6, -1.3, '#f3f4f2'); caja(m, -9.2, -2.2, A + 0.7, A + 1.5, -1.6, -1.28, '#2fb5a4')
    for (const x of [-13, -8, -3]) { caja(m, x - 0.1, x + 0.1, A + 0.4, A + 4.2, -1.85, -1.65, '#6d7071'); viga(m, [x, 1.7, A + 3.8], [x, 4.2, A + 0.45], 0.1, 0.1, '#6d7071') }
    // Terraza con sombrillas, macetones y bolardos
    for (const [x, z] of [[5.6, 1.2], [9.8, 1.4], [14.4, 1.2]]) { m.prisma(0.05, 5, 0.1, 2.7, x, z, '#d8d8d4'); m.add(new THREE.ConeGeometry(1.95, 0.6, 4).rotateY(Math.PI / 4), '#ece9df', x, 2.75, z); m.prisma(0.5, 8, 0.7, 0.78, x, z, '#c9cfcb'); for (const s of [-0.9, 0.9]) caja(m, x + s - 0.22, x + s + 0.22, 0.15, 0.9, z - 0.22, z + 0.22, '#3a3a3a') }
    for (const x of [1.2, 2.3, 3.4]) { caja(m, x - 0.35, x + 0.35, 0.1, 0.75, 1.5, 2.2, '#4a4644'); m.add(new THREE.IcosahedronGeometry(0.62, 1), '#5f7d45', x, 1.25, 1.85) }
    for (const x of [-9, 0, 9]) m.prisma(0.13, 7, -0.3, 3.1, x, 7.5, '#7e8184')
  })
  for (const [x, n, h] of [[3012.5, -1903.5, 5.6], [3006.5, -1894.5, 6.2], [3009.5, -1868.8, 5], [3015, -1865.5, 5.8]]) palma(t.liso, x, t.suelo(x, n), -n, h)
}

// ── Corporativo Cinépolis ─────────────────────────────────────────

function cinepolis(t: Taller) {
  const ACERO = '#4a4f52', CONCRETO = '#97918a', VIDRIO = '#8ba3a8', y = 154.3, HA = 9.9, r = azar(11)
  // Barra de abajo: el frente propio es su testero sur
  t.aparte(7670.05, 1370.5, 170.5, t => {
    const W = 14.72, L = 82.9, m = t.muro
    caja(m, -W + 0.6, W - 0.6, -7, 0, -L + 0.5, -0.5, '#8f8b85')
    caja(m, -W + 0.9, W - 0.9, 4.45, 4.95, -L + 1, -1, '#d8d9d6')
    // Testeros de losas de concreto con ranuras angostas de piso a techo
    const ranuras = [2.1, 3.15, 4.3, 5.9, 7.05, 8.75, 9.9, 11.05, 12.8, 14.6, 15.75, 17.55, 18.8, 20, 21.9, 24.4, 26.3]
    for (const l of [costados(-W, W, -L, 0)[0], costados(-W, W, -L, 0)[2]]) {
      const c = t.lienzo('muro', l)
      pared(c, 0, 2 * W, -7, HA, CONCRETO, ranuras.map(a => [a, 0.44, 0.9, 7.9]), 0.9)
      t.lienzo('vidrio', l).bloque(1, 2 * W - 1, 0.6, 9, -0.75, -0.62, '#56666d')
      for (const a of ranuras) c.bloque(a - 0.22, a + 0.22, 4.1, 5.4, -0.62, -0.5, '#7f949b')
      for (const h of [1.6, 3.2, 4.8, 6.4, 8]) { let a = 0; for (const e of [...ranuras, 2 * W + 0.22]) { c.bloque(a, e - 0.22, h, h + 0.035, 0, 0.015, '#7b756f'); a = e + 0.22 } }
    }
    // Costados largos: muro cortina de dos pisos, con canto claro en la losa y en el techo
    for (const s of [-1, 1]) {
      const l = costados(-W, W, -L, 0)[s > 0 ? 1 : 3], c = t.lienzo('muro', l), v = t.lienzo('vidrio', l)
      v.bloque(1, L - 1, 0.35, 9.15, -0.9, -0.6, VIDRIO)
      c.bloque(1, L - 1, -7, 0.35, -0.9, -0.35, '#a29d95').bloque(0.9, L - 0.9, 4.5, 4.85, -0.6, -0.3, '#dfe1de').bloque(0.9, L - 0.9, 9.1, 9.35, -0.6, -0.2, '#dfe1de')
      for (let a = 1; a <= L - 1; a += 2.02) c.bloque(a - 0.05, a + 0.05, 0.35, 9.1, -0.6, -0.42, '#c9cecd').bloque(a + 0.5, a + 0.6, 0.35, 9.1, -0.6, -0.36, '#5d6669')
      c.bloque(0.4, L - 0.4, 9.35, 9.6, -1, 0.75, '#b9b7b1')
    }
    // Azotea verde, con pretil y matas
    caja(m, -W, W, 9.6, HA, -L, 0, '#a7a39c'); caja(t.liso, -W + 0.8, W - 0.8, HA - 0.1, HA + 0.06, -L + 1, -1, '#74874c')
    veces(46, i => { const z = i % 2 ? -3 - r() * 22 : -L + 3 + r() * 22, k = 0.4 + r() * 0.7; t.liso.add(new THREE.IcosahedronGeometry(k, 0), ['#5d7440', '#7f8f4c', '#4f6638'][i % 3], (r() * 2 - 1) * (W - 2), HA + k * 0.6, z) })
    // Vestíbulo: una caja de vidrio que asoma bajo el cruce, al oriente, con su espejo de agua
    caja(t.vidrio, W - 1, W + 5, 0.2, 9.2, -50, -31, '#a9bfc0'); caja(m, W - 1, W + 5, 9.2, 9.35, -50.2, -30.8, '#5d6365')
    for (let z = -50; z <= -31; z += 2.1) caja(m, W + 5, W + 5.35, 0.2, 9.2, z - 0.03, z + 0.03, '#d5e0df')
    caja(m, W - 0.4, W + 12, -3, 0.12, -56, -24, '#a8a49c'); caja(m, W + 5.6, W + 11, 0.1, 0.2, -55, -34, '#4f6f7c')
    // Terraza del norte, con su muro bajo de concreto
    caja(m, W - 0.4, W + 9, -4, 0.1, -L + 9, -56, '#a8a49c'); caja(m, W + 9, W + 9.4, -4, 1.2, -L + 9, -34, '#aba69d'); caja(m, W - 0.4, W + 9.4, -4, 1.2, -L + 8.6, -L + 9, '#aba69d')
    for (let z = -L + 12; z < -35; z += 4) caja(m, W + 9.4, W + 9.44, -1, 1.2, z - 0.04, z + 0.04, '#8b867e')
  }, y)
  // Barra de arriba, girada, que vuela por los dos extremos
  t.aparte(7661.35, 1412.35, 189.7, t => {
    const L = 41.45, W = 13.55, B = 10.9, C = 19.7, M = (B + C) / 2, m = t.muro, n = 9, p = (2 * L - 0.8) / n
    caja(t.vidrio, -L + 0.5, L - 0.5, B + 0.1, C - 0.3, -W + 0.9, W - 0.9, VIDRIO)
    // Sofito en forma de casco, claro abajo y con filo de acero
    const b0 = B - 1.5, a = [L, W], e = [L - 3.4, W - 2.6], q = (s: number, u: number, k: number[], h: number): P3 => [s * k[0], u * k[1], h]
    caras(m, '#6d6862', [0, 0, B], [q(-1, -1, e, b0), q(1, -1, e, b0), q(1, 1, e, b0), q(-1, 1, e, b0)], ...[[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]].map(([u, v]) => [q(u[0], u[1], a, B), q(v[0], v[1], a, B), q(v[0], v[1], e, b0), q(u[0], u[1], e, b0)]))
    for (const s of [-1, 1]) for (let x = -L + 7; x < L - 5; x += 5) for (const z of [-6, 0, 6]) if (s * x > 16) m.prisma(0.16, 6, b0 - 0.05, b0 + 0.02, x, z, '#f5dd9e')
    caja(m, -L, L, B, B + 0.55, -W, W, ACERO)
    for (const s of [-1, 1]) {
      const z = s * W, P = (x: number, h: number): P3 => [x, -z + s * 0.25, h], x = (i: number) => (-L + 0.4 + i * p) * s
      caja(m, -L, L, C - 0.55, C, z - 0.35, z + 0.35, ACERO); caja(m, -L, L, B + 0.1, B + 0.65, z - 0.35, z + 0.35, ACERO)
      caja(m, -L + 0.3, L - 0.3, M - 0.12, M + 0.12, Math.min(z, z - s * 0.8), Math.max(z, z - s * 0.8), '#d9dcda')
      veces(n + 1, i => caja(m, x(i) - 0.22, x(i) + 0.22, B, C, z - 0.3, z + 0.3, ACERO))
      veces(n, i => viga(m, P(x(i), i % 2 === (s > 0 ? 1 : 0) ? B + 0.5 : C - 0.4), P(x(i + 1), i % 2 === (s > 0 ? 1 : 0) ? C - 0.4 : B + 0.5), 0.34, 0.4, ACERO))
      for (let k = -L + 1.4; k < L - 1; k += 1.52) caja(m, k - 0.035, k + 0.035, B + 0.6, C - 0.5, Math.min(z - s * 0.9, z - s * 0.72), Math.max(z - s * 0.9, z - s * 0.72), '#b9c2c2')
      // Testeros de vidrio en dos alturas, sin armadura
      const X = s * L
      caja(t.vidrio, X - 0.45, X + 0.45, B + 0.6, C - 0.2, -W + 0.3, W - 0.3, '#93adb3'); caja(m, X - 0.55, X + 0.55, M - 0.14, M + 0.14, -W + 0.2, W - 0.2, '#e2e5e3')
      for (let k = -W + 0.3; k <= W; k += 1.48) caja(m, X - 0.52, X + 0.52, B + 0.4, C - 0.1, k - 0.04, k + 0.04, '#dfe4e3')
    }
    caja(m, -L - 0.2, L + 0.2, C, C + 0.18, -W - 0.45, W + 0.45, '#c9c8c3'); caja(m, -L + 1, L - 1, C + 0.18, C + 0.3, -W + 0.8, W - 0.8, '#8d8780')
    caja(m, -18, 17, C + 0.18, C + 0.75, -W + 0.4, W - 0.2, '#cfcec9')
    // Helipuerto, cuartos de máquinas y manga de viento
    m.prisma(9.6, 32, C + 0.75, C + 1.15, -3, 0, '#8f8b84').prisma(8.2, 32, C + 1.1, C + 1.2, -3, 0, '#e6e3da').prisma(7.7, 32, C + 1.1, C + 1.24, -3, 0, '#77736d')
    for (const [x0, x1, z0, z1] of [[-5, -4.3, -3, 3], [-1.7, -1, -3, 3], [-4.3, -1.7, -0.35, 0.35]]) caja(m, x0, x1, C + 1.2, C + 1.29, z0, z1, '#efece3')
    caja(m, 20, 28, C + 0.3, C + 2, -5, 4, '#a19c95'); m.prisma(0.06, 5, C, C + 5, L - 1.6, W - 1, '#d9d9d6').add(new THREE.ConeGeometry(0.35, 1.6, 7, 1, true).rotateZ(-1.9), '#d8542a', L - 0.8, C + 4.6, W - 1)
  }, y)
  const pinta = (q: Punto[], c: string) => manto(t, q, c, 0.09, 8)
  pinta([[7688, 1391], [7693.5, 1376.5], [7687.8, 1367.5], [7687, 1353], [7657, 1355.4], [7657, 1351], [7691, 1348.5], [7691.5, 1366], [7698, 1376.5], [7692.5, 1393]], '#b9b3aa')
  for (const [x, n, h] of [[7663, 1361, 4.2], [7682, 1361, 3], [7694, 1386, 2.6], [7640, 1372, 3.4], [7700, 1372, 3]]) t.arbol(x, n, h)
}

// ── Auditorio Municipal ───────────────────────────────────────────

function auditorio(t: Taller) {
  const ROJO = '#a03a35', MURO = '#dfdcd5', y = Math.min(t.suelo(49, -1042), t.suelo(10, -1042))
  t.aparte(49.05, -1041.8, 91.4, t => {
    const W = 25.9, D = 39.7, A = 9, F = 4.3, n = 9, N = 24, r = azar(5)
    const alto = (u: number) => A + F * (1 - (2 * u - 1) ** 2)
    // Bóveda de lámina a lo largo, con tiras translúcidas atravesadas
    const s = new THREE.Shape(), pts = Array.from({ length: N + 1 }, (_, i) => new THREE.Vector2(i / N * (D + 1.05) - 0.9, alto(i / N)))
    s.setFromPoints([...pts, ...pts.map(q => new THREE.Vector2(q.x, q.y - 0.28)).reverse()])
    const boveda = (x0: number, x1: number, sube: number, c: string) => t.muro.add(new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2), c, x0, sube, 0)
    boveda(-W - 0.2, W + 0.2, 0, '#c3c5c2')
    veces(9, i => boveda(-W + 2.4 + i * 5.75, -W + 3.3 + i * 5.75, 0.05, '#e6ebe8'))
    for (let x = -W + 1; x < W; x += 1.92) for (let i = 0; i < N; i += 1) if (i % 2 === 0) { const a = pts[i], b = pts[i + 2]; viga(t.muro, [x, a.x, a.y + 0.03], [x, b.x, b.y + 0.03], 0.09, 0.08, '#a9acaa') }
    for (const [i, l] of costados(-W, W, -D, 0).entries()) {
      const c = t.lienzo('liso', l), v = t.lienzo('vidrio', l), L = c.largo, largo = i % 2 === 0, k = largo ? n : 7, w = L / k
      c.bloque(0, L, -3, A, -0.45, 0, MURO)
      if (!largo) { const g = new THREE.Shape(pts.map(q => new THREE.Vector2(Math.max(0, Math.min(D, q.x)), q.y - 0.2)).concat([new THREE.Vector2(D, A - 1), new THREE.Vector2(0, A - 1)])); c.pon(new THREE.ExtrudeGeometry(g, { depth: 0.45, bevelEnabled: false }), '#aaa9a4', 0, 0, -0.45) }
      // Marquesina de canto rojo sobre los locales
      c.bloque(0, L, 3.5, 3.78, 0, i === 2 ? 0.5 : 1.5, '#d2cfc8').bloque(0, L, 3.46, 3.82, i === 2 ? 0.5 : 1.5, i === 2 ? 0.56 : 1.58, ROJO)
      veces(k, j => {
        const a = j * w
        if (i !== 2) {
          if (largo ? j !== 4 : j % 2) { c.bloque(a + 0.4, a + w - 0.4, 0.05, 3.1, 0, 0.06, j % 3 === 1 ? '#8b9296' : '#b4b8b9').bloque(a + 0.4, a + w - 0.4, 0.05, 1, 0.06, 0.09, '#2f3f5c'); for (let h = 1.2; h < 3; h += 0.3) c.bloque(a + 0.4, a + w - 0.4, h, h + 0.05, 0.06, 0.08, '#8f9496') }
          else if (largo) { c.bloque(a + 0.4, a + w - 0.4, 0.05, 2.6, 0, 0.05, '#4a4441').bloque(a + 0.3, a + w - 0.3, 2.45, 3.4, 0, 0.1, '#f2efec').bloque(a + 0.3, a + w - 0.3, 4, 5, 0.1, 0.32, '#d3283a') }
          else for (const q of [1.4, 3.6]) c.bloque(a + q - 0.65, a + q + 0.65, 1.1, 2.6, 0, 0.12, '#6b4334').bloque(a + q - 0.42, a + q + 0.42, 1.3, 2.4, 0, 0.14, '#2f2a29')
        }
        // Persianas y paños crema alternados
        c.bloque(a + 0.2, a + w - 0.2, 3.9, 5.05, 0, 0.05, '#d6cfb6')
        const q = (w - 0.7) / 5
        for (const e of [0, 2, 4]) { c.bloque(a + 0.35 + e * q, a + 0.35 + (e + 1) * q, 3.95, 5, 0.05, 0.08, '#4b4e4c'); for (let h = 4.05; h < 5; h += 0.24) c.bloque(a + 0.35 + e * q, a + 0.35 + (e + 1) * q, h, h + 0.09, 0.08, 0.16, '#85887f') }
        if (j % 3 !== 2) c.bloque(a + 0.1, a + w - 0.1, 5.12, 5.4, 0, 0.55, '#a9aaa8')
        // Franja alta de ventanas
        c.bloque(a + 0.3, a + w - 0.3, 7.05, 8.35, 0, 0.05, '#8d9a8e'); const h = 4
        veces(h, e => v.bloque(a + 0.38 + e * (w - 0.7) / h, a + 0.3 + (e + 1) * (w - 0.7) / h, 7.13, 8.27, 0.02, 0.09, r() > 0.75 ? '#38403f' : '#a3b3a4'))
      })
      for (let j = 0; j <= k; j++) { const a = Math.min(L - 0.22, Math.max(0.22, j * w)); c.bloque(a - 0.22, a + 0.22, 3.82, 5.6, 0, 0.3, ROJO).bloque(a - 0.2, a + 0.2, 5.6, largo ? A : alto(a / L) - 0.4, 0, 0.26, largo ? '#e9e6df' : '#c9b48f').bloque(a - 0.2, a + 0.2, -1, 3.5, 0, 0.12, MURO) }
      if (largo) c.bloque(-0.3, L + 0.3, 8.5, 8.98, 0, i ? 0.1 : 0.75, '#595d5e')
      if (i === 0) { letrero(c, 'AUDITORIO', w * 2.5, 5.7, 0.62, 0.06, '#33363a'); letrero(c, 'MUNICIPAL', w * 3.5, 5.7, 0.62, 0.06, '#33363a') }
    }
    // Lonas del mercado, colgadas bajo la marquesina para dejar libre la calle
    const f = t.lienzo('liso', costados(-W, W, -D, 0)[0])
    for (const [a, w, k] of [[3.2, 5, '#4d7a68'], [38, 6, '#d9d6de'], [44, 6, '#cfe070'], [49, 4.4, '#3b6fb0']] as const) f.pon(new THREE.BoxGeometry(w, 0.05, 1.7).rotateX(0.26), k, a, 3.05, 1.2)
  }, y)
}

// ── Acceso del Zoológico ──────────────────────────────────────────

function zoologico(t: Taller) {
  const B = '#efede8', y = t.suelo(-321.5, -2047) + 0.05
  manto(t, [[-321.4, -2068], [-321.4, -2017], [-331.6, -2017], [-331.6, -2068]], '#a5a09a', 0.08, 6)
  t.aparte(-321.4, -2047, 270, t => {
    const m = t.liso, reja = (a: number, b: number, h: number, z: number) => { for (let x = a; x <= b; x += 0.2) caja(m, x - 0.028, x + 0.028, 0.1, h, z - 0.03, z + 0.03, '#26292a'); for (const k of [0.25, h * 0.5, h - 0.15]) caja(m, a, b, k, k + 0.07, z - 0.04, z + 0.04, '#26292a') }
    // Taquillas bajo un faldón grueso, a la izquierda
    caja(m, -12, -3.6, -2, 3.3, -3.6, -0.5, B); caja(m, -12, -3.4, 2.5, 3.75, -3.7, 0.85, B); caja(m, -4.4, -3.6, -2, 2.5, -0.5, 0.3, B)
    for (const x of [-10.4, -8.4, -5.7]) { caja(m, x - 0.52, x + 0.52, 0.95, 2.1, -0.5, -0.46, '#d9d6cf'); caja(t.vidrio, x - 0.45, x + 0.45, 1.02, 2.03, -0.5, -0.43, '#2c3335'); caja(m, x - 0.25, x + 0.3, 1.25, 1.8, -0.43, -0.41, '#f0eee8') }
    // Tres contrafuertes que se adelgazan hacia arriba
    for (const x of [-3.2, 0.35, 3.9]) {
      const alto = x < 0.4 && x > 0 ? 4.9 : 5.7
      caras(m, B, [x, -1.4, 2], ...[[[-0.32, -0.95], [0.32, -0.95]], [[0.32, -0.95], [0.32, 1]], [[0.32, 1], [-0.32, 1]], [[-0.32, 1], [-0.32, -0.95]]].map(([p, q]): P3[] => { const V = (u: number[], h: number, k: number): P3 => [x + u[0] * k, u[1] * (h ? (u[1] < 0 ? 0.35 : 0.6) : 1), h || -1]; return [V(p, 0, 1), V(q, 0, 1), V(q, alto, 0.9), V(p, alto, 0.9)] }))
      caja(m, x - 0.3, x + 0.3, alto - 0.02, alto, -0.6, 0.33, B)
      m.prisma(0.07, 6, alto - 0.5, alto + 4.6, x, -0.5, '#9a6a48'); caja(m, x - 0.8, x - 0.3, alto - 1.5, alto - 0.9, -0.3, 0.4, B)
    }
    reja(-2.9, 0.05, 3.3, -0.35); reja(0.65, 3.6, 3.3, -0.35)
    for (const x of [1.45, 2.85]) for (let h = 0.3; h < 3; h += 0.24) caja(m, x - 0.6, x + 0.6, h, h + 0.05, -0.02, 0.02, '#26292a')
    for (const x of [-1.4, 2.15]) caja(m, x - 0.06, x + 0.06, 0, 3.3, -0.42, -0.28, '#26292a')
    // Cadena de marcos cuadrados que vuelan sobre los portones
    for (const [i, x] of [-2.05, -0.35, 1.35, 3.05].entries()) {
      const z = 1.75 - (i % 2) * 0.25, a = x - 0.86, b = x + 0.86, h = 3.45 + (i % 2) * 0.12
      caja(m, a, b, h, h + 0.16, -1.6, z, B); caja(m, a, b, h + 1.12, h + 1.28, -1.6, z, B)
      for (const e of [a, b - 0.15]) caja(m, e, e + 0.15, h + 0.16, h + 1.12, -1.6, z, B)
      caja(m, a, b, h + 0.16, h + 1.12, -1.6, -1.5, '#d5d2cb')
    }
    caja(m, -3.2, 3.9, 4.4, 4.7, -6, -1.6, '#5b4538'); caras(m, '#6b5142', null, [[-4, 0.9, 4.7], [4.7, 0.9, 4.7], [4.7, 4, 6], [-4, 4, 6]], [[-4, 7, 4.7], [4.7, 7, 4.7], [4.7, 4, 6], [-4, 4, 6]])
    for (const x of [-3, 0.35, 3.7]) for (const z of [-3.4, -6]) m.prisma(0.14, 6, -1, 4.4, x, z, '#6b5142')
    // Muro liso, tienda de dos mostradores con faldón, y su pretil verde olivo
    caja(m, 4.2, 6.4, -2, 3.3, -0.4, -0.05, B); caja(m, 6.4, 15.4, -2, 3.2, -4.2, -0.35, B); caja(m, 6.2, 15.6, 2.5, 3.75, -4.3, 0.75, B)
    caja(m, 4.9, 15.4, 3.6, 5, -9, -4.3, '#a3ab62'); caja(m, 4.9, 15.4, -2, 3.6, -9, -4.3, '#a3ab62'); caja(m, 4.8, 15.5, 5, 5.08, -9.1, -4.2, '#c9c6bd')
    for (const [x, c] of [[8.9, '#5b4a42'], [12.9, '#74787a']] as const) { caja(m, x - 1.4, x + 1.4, 0.95, 2.45, -0.35, -0.3, c); caja(m, x - 1.55, x + 1.55, 0.85, 0.95, -0.35, 0.15, '#3f6257') }
    for (let h = 1.05; h < 2.4; h += 0.15) caja(m, 11.6, 14.2, h, h + 0.03, -0.3, -0.27, '#4c5052')
    // Barda blanca al norte con su portón de teja, y barda morada al sur
    caja(m, -30, -12, -2, 2.9, -0.4, -0.1, B); caja(m, 15.6, 21, -2, 2.6, -0.4, -0.1, '#84566f')
    const G = '#a3ab62'
    caja(m, -30.4, -30, -2, 2.7, 0, 1.6, G); caja(m, -30.4, -30, -2, 2.7, 8.6, 10, G); caja(m, -31, -29.6, 2.7, 3.15, -0.3, 10, G); caja(m, -31.4, -29.2, 3.15, 3.32, -0.5, 10.2, '#a5553f')
    for (let z = 1.7; z < 8.6; z += 0.22) if (z < 4.6 || z > 6) caja(m, -30.23, -30.17, 0.1, 2.5, z - 0.025, z + 0.025, '#26292a')
    // Cubos de concreto por asiento, con sus arriates
    const r = azar(9)
    for (const [x, z] of [[-10, 3.4], [-6.4, 4.6], [-2.8, 3.2], [1, 4.2], [4.6, 3.3], [8.4, 4.4], [12, 3.4], [-13.5, 4.8], [-17, 3.4], [-21, 4.6], [15.5, 4.6], [-8, 7.6], [-3, 7.8], [3, 7.6], [9, 7.8], [-15, 7.8]]) {
      caja(m, x + 0.5, x + 2, 0.06, 0.16, z - 0.5, z + 0.5, '#7b8a4d'); m.add(new THREE.IcosahedronGeometry(0.3, 0).scale(1.2, 0.8, 1), r() > 0.35 ? '#566b40' : '#8f4a58', x + 1.2, 0.32, z)
      for (const [dx, dz] of [[0, 0], [2.5, 0.4 - r() * 0.8]]) caja(m, x + dx - 0.36, x + dx + 0.36, -0.2, 0.66, z + dz - 0.36, z + dz + 0.36, r() > 0.4 ? '#96938b' : '#85827b')
    }
  }, y)
  for (const [x, n, h] of [[-315.5, -2055, 13], [-313.5, -2041, 15], [-316.5, -2031, 12], [-314, -2020, 13], [-328.6, -2022.5, 9.5]]) t.arbol(x, n, h)
}

// ── Hospital General Regional núm. 1 del IMSS, en Charo ───────────

const LILA = '#c2b2b3'
/** Muro de cantera con ventanas angostas de piso a techo, repartidas sin orden y por niveles. */
function ranurado(t: Taller, l: Lado, y0: number, y1: number, pisos: number, r: () => number, denso = 0.62, color = LILA) {
  const c = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = c.largo, h = (y1 - y0) / pisos
  c.bloque(0, L, y0 - 9, y1 + 0.9, -0.5, 0, color)
  if (L < 5) return
  for (let i = 0; i < pisos; i++) for (let a = 1.4 + r(); a < L - 1.6; a += 1.9 + r() * 1.6) if (r() < denso) {
    const w = r() < 0.75 ? 0.62 : 1.3, y = y0 + i * h + 0.9
    v.bloque(a, a + w, y, y + h - 1.5, 0, 0.05, '#394959'); c.bloque(a - 0.1, a, y - 0.1, y + h - 1.4, 0, 0.12, '#a18a88')
  }
  for (let i = 1; i < pisos; i++) c.bloque(0, L, y0 + i * h - 0.05, y0 + i * h + 0.05, 0, 0.03, '#9c8583')
}
/** Azotea verde mar en paños separados por juntas claras. */
function azoteaMar(t: Taller, p: Punto[], y: number, eje: Punto, paso = 9) {
  t.losa('muro', p, y, '#7fa294')
  const largo = Math.hypot(...eje), [ux, uy] = eje.map(v => v / largo), s = p.map(q => q[0] * ux + q[1] * uy), a = Math.min(...s), b = Math.max(...s)
  // Cada junta se corta con el contorno
  for (let k = a + paso / 2; k < b; k += paso) {
    const x: number[] = []
    lados(p).forEach(([q, w]) => { const d0 = q[0] * ux + q[1] * uy - k, d1 = w[0] * ux + w[1] * uy - k; if (d0 > 0 !== d1 > 0) { const u = d0 / (d0 - d1); x.push(-(q[0] + (w[0] - q[0]) * u) * uy + (q[1] + (w[1] - q[1]) * u) * ux) } })
    x.sort((m, n) => m - n)
    for (let i = 0; i + 1 < x.length; i += 2) viga(t.muro, [ux * k - uy * x[i], uy * k + ux * x[i], y + 0.1], [ux * k - uy * x[i + 1], uy * k + ux * x[i + 1], y + 0.1], 0.5, 0.3, '#cfd3cd')
  }
}
function imss(t: Taller) {
  const m = t.muro, r = azar(23), S = 30.9, u: Punto = [0.985, 0.17], CLARO = '#d9dcda'
  const ala = (p: Punto[], piso: number, alto: number, pisos: number, sin: number[] = [], denso = 0.62, eje = u) => {
    lados(p).forEach((l, i) => { if (!sin.includes(i)) ranurado(t, l, piso, alto, pisos, r, denso); t.lienzo('muro', l).bloque(-0.1, Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) + 0.1, alto + 0.9, alto + 1.1, -0.6, 0.15, '#cbbcb8') })
    azoteaMar(t, p, alto, eje)
  }
  // Cuerpo central, brazo nororiente, brazo poniente y ala sur
  const centro: Punto[] = [[10383.6, 2390.9], [10400, 2393.6], [10395.4, 2419.6], [10430.6, 2425.8], [10425.2, 2456.6], [10406.8, 2474.3], [10370, 2470.4]]
  ala(centro, S + 1, S + 21, 5, [4])
  ala([[10379.3, 2494.5], [10406.8, 2474.3], [10429.8, 2506.1], [10401.1, 2525.6]], 28.5, S + 12.4, 3, [], 0.66, [0.585, 0.811])
  ala([[10338.9, 2465], [10370, 2470.4], [10379.3, 2494.5], [10348.3, 2517.2], [10340, 2511], [10331.1, 2509]], 27.5, S + 13, 4)
  ala([[10416.9, 2394], [10470.5, 2402.4], [10467, 2425], [10430.6, 2425.8], [10411.8, 2422.4]], S + 4, S + 17, 3)
  // Urgencias: vidrio en cuatro bandas cruzado por tiras de cantera de distinto alto
  const urg: Punto[] = [[10430.6, 2425.8], [10474.6, 2427.6], [10468.2, 2463.6], [10430.8, 2457.1], [10425.2, 2456.6]], T = S + 17.4, h = 4.2
  lados(urg).forEach((l, i) => {
    if (i !== 1 && i !== 2) return
    const c = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = c.largo
    c.bloque(0, L, S - 8, S, -0.6, 0, '#a7908d')
    v.bloque(0, L, S, T, -0.6, -0.1, '#4d6673')
    for (let k = 0; k < 4; k++) c.bloque(0, L, S + k * h + 2.7, S + (k + 1) * h + 0.35, -0.12, 0.02, '#d2e2dc')
    for (let a = 0.8; a < L; a += 1.55) c.bloque(a - 0.03, a + 0.03, S, T, 0.02, 0.05, '#93a9a8')
    // En el frente las tiras siguen la foto, medidas desde la esquina de la entrada; el costado repite el ritmo
    if (i === 2) for (const [a0, a1, y0, y1] of [[36, 34.8, 4.55, 15.3], [32.6, 32, 0, 12.95], [29.1, 28, 8.75, 15.3], [28, 26.9, 0, 6.9], [25.9, 25.3, 0, 4.55], [24.1, 23.5, 8.75, 17.3], [23, 21.9, 0, 15.3], [19.6, 17.8, 8.75, 17.3], [16.5, 15.4, 4.55, 12.95], [13.5, 12.9, 0, 4.55], [13, 11.8, 12.95, 17.3], [9.8, 9.1, 0, 4.55], [8.1, 6.9, 4.55, 17.3], [5.7, 5.1, 0, 15.3], [4.2, 3.5, 0, 4.55], [3.3, 2.1, 0, 15.3], [0.5, 0, 0, 12.95]]) c.bloque(L - a0, L - a1, S + y0, S + y1, 0, 0.42, LILA)
    let a = 0.5
    while (i === 1 && a < L - 0.6) { const w = 0.7 + r() * 0.95, y0 = S + [0, 0, h * 1.05, h * 2, h * 3][Math.floor(r() * 5)], y1 = Math.min(T - 0.2, y0 + h * (1.4 + r() * 2.6)); c.bloque(a, a + w, y0, y1, 0, 0.42, LILA); a += w + 1.3 + r() * 2.6 }
    c.bloque(-0.4, L + 0.6, T, T + 0.55, -0.8, 1.1, '#c0a9a5')
    if (i === 2) c.bloque(L - 22.4, L - 16.4, S + 2.75, S + 2.95, 0.42, 2.6, '#55595b')
    else c.bloque(8, 13, S + 6.6, S + 10.8, 0, 1.4, LILA)
  })
  azoteaMar(t, urg, T + 0.3, u)
  // Entrada: muro curvo de cantera con ranuras, vidrio detrás y la gran cornisa en ángulo
  const ent = centro.length, e0: Punto = centro[4], e1: Punto = centro[5]
  if (ent) {
    const c = t.lienzo('muro', [e0, e1]), v = t.lienzo('vidrio', [e0, e1]), L = c.largo
    v.bloque(0, L, S, S + 19.5, -0.8, -0.3, '#58717c')
    for (let a = 0; a < L; a += 1.7) c.bloque(a - 0.05, a + 0.05, S + 14, S + 19.5, -0.3, -0.12, '#a9bfbb')
    c.bloque(0, L, S - 6, S, -0.8, 0, LILA).bloque(0, L, S + 18, S + 19.7, -0.3, 0, '#b7cbc5')
    const n = 14, P = (i: number): Punto => { const w = i / n, b = Math.sin(w * Math.PI) * 3.2 + 1.2, [x, z] = c.en(1.2 + w * (L - 4.6), b); return [x, -z] }
    veces(n, i => {
      const g = t.lienzo('muro', [P(i), P(i + 1)]), hueco = i === 3 || i === 9, alto = S + 11.2 + i * 0.32
      if (hueco) { t.lienzo('vidrio', [P(i), P(i + 1)]).bloque(0, g.largo, S, alto - 1.4, -0.4, -0.25, '#3c4f5b'); g.bloque(0, g.largo, alto - 1.4, alto, -0.5, 0, LILA).bloque(0, g.largo, S + 5, S + 6, -0.25, -0.1, '#b7cbc5') }
      else g.bloque(-0.05, g.largo + 0.05, S - 5, alto, -0.5, 0, LILA)
    })
    // Pilones altos del lado norte y viga de acero naranja
    for (const [a, w, f, alto] of [[L - 3.3, 2.6, 2.6, 19.4], [L - 0.2, 2.2, 4.4, 17.2]]) c.bloque(a, a + w, S - 5, S + alto, -1, f, '#ab9390').bloque(a + w * 0.42, a + w * 0.58, S + 1, S + alto - 1.5, f, f + 0.04, '#394959')
    for (let a = 1; a < L - 4; a += 2.2) c.bloque(a, a + 0.18, S + 15.2, S + 17.2, 0.1, 0.3, '#b5613c'); c.bloque(0.5, L - 3.5, S + 17.2, S + 17.5, 0, 0.4, '#b5613c').bloque(0.5, L - 3.5, S + 15, S + 15.2, 0, 0.4, '#b5613c')
    const [ax, az] = c.en(-7, 5.5), [bx, bz] = c.en(L + 4, 4.5), q: Punto[] = [[ax, -az], [bx, -bz], [10388, 2466], [10404, 2447]]
    t.losa('muro', q, S + 24.2, '#eceeec')
    lados(q).forEach(l => t.lienzo('muro', l).bloque(0, Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), S + 22.4, S + 24.3, -0.5, 0, '#c9b4b0'))
    t.losa('muro', q, S + 22.45, '#b9a6a2')
  }
  // Cuartos altos, cubiertas blancas y helipuerto sobre el cuerpo central
  const caja2 = (x: number, n: number, w: number, d: number, y0: number, y1: number, g: number, muro: string, techo: string) => m.caja(w, d, y0, y1, x, -n, muro, g).caja(w + 0.3, d + 0.3, y1, y1 + 0.3, x, -n, techo, g)
  const G = 9.6 * RAD
  caja2(10412, 2437, 13, 10, S + 21, S + 26.5, G, '#a8918e', '#7fa294'); caja2(10386, 2446, 11, 9, S + 21, S + 25.5, G, '#a8918e', '#7fa294'); caja2(10452, 2440, 17, 11, T, T + 4.4, G, '#a8918e', '#7fa294')
  caja2(10440, 2411, 14, 10, S + 17, S + 21, G, '#a8918e', '#7fa294')
  caja2(10404, 2508, 24, 7, S + 12.4, S + 15.4, 54 * RAD, '#dfe2e0', '#eef0ee'); caja2(10352, 2488, 20, 8, S + 13, S + 16, G, '#e4e6e4', '#eef0ee'); caja2(10408, 2493, 8, 6, S + 12.4, S + 13.2, 54 * RAD, '#e4e6e4', '#eef0ee')
  const [hx, hn] = [10391.5, 2405]
  m.prisma(12.6, 36, S + 24, S + 24.7, hx, -hn, CLARO).prisma(11.6, 36, S + 24.6, S + 24.8, hx, -hn, '#eceae4').prisma(10.9, 36, S + 24.6, S + 24.85, hx, -hn, '#d3d2cc')
  for (const [a, b, c, d] of [[-2.3, -1.5, -3.2, 3.2], [1.5, 2.3, -3.2, 3.2], [-1.5, 1.5, -0.4, 0.4]]) caja(m, hx + a, hx + b, S + 24.8, S + 24.92, -hn + c, -hn + d, '#b5493f')
  veces(8, i => m.prisma(0.35, 6, S + 20.8, S + 24.1, hx + Math.sin(i * Math.PI / 4) * 8, -hn + Math.cos(i * Math.PI / 4) * 8, '#c9ccca'))
  // Celosía blanca de acero en el encuentro de los brazos norte
  const k = t.lienzo('muro', [[10381.8, 2492.6], [10350.5, 2515.6]])
  for (let a = 1; a < 25; a += 3) { k.bloque(a - 0.09, a + 0.09, 26, S + 13.6, 1.8, 1.98, '#e6e8e6'); for (let y = 29; y < S + 13; y += 3) { k.bloque(a, a + 3, y - 0.07, y + 0.07, 1.8, 1.95, '#e6e8e6'); k.pon(new THREE.BoxGeometry(4.2, 0.1, 0.1).rotateZ(a % 2 ? 0.78 : -0.78), '#e6e8e6', a + 1.5, y + 1.5, 1.88) } }
  // Paso acristalado y torre suelta del oriente
  const paso: Punto[] = [[10469.5, 2424], [10487.5, 2409.6], [10491.5, 2414.5], [10473.8, 2429]]
  lados(paso).forEach(l => { const c = t.lienzo('muro', l), L = c.largo; c.bloque(0, L, S - 1, S + 4.2, -0.4, 0, LILA).bloque(0, L, S + 7.4, S + 8, -0.4, 0.2, CLARO); t.lienzo('vidrio', l).bloque(0, L, S + 4.2, S + 7.4, -0.35, -0.1, '#8fa9a6') })
  t.losa('muro', paso, S + 8, '#c5d3cd')
  ala([[10487.3, 2405.3], [10493, 2401.5], [10499.4, 2409.8], [10491.8, 2415.4]], S + 4, S + 15, 2, [], 0.5)
  // Cuerpos bajos: azotea blanca al frente de Urgencias, auditorio y anexo de equipos
  const bajo = (p: Punto[], y1: number, techo: string, ventanas: boolean) => { lados(p).forEach(l => { const c = t.lienzo('muro', l), L = c.largo; c.bloque(0, L, 24, y1, -0.5, 0, LILA).bloque(-0.1, L + 0.1, y1, y1 + 0.25, -0.6, 0.12, '#d5cfcb'); if (ventanas) for (let a = 2; a < L - 4; a += 5) t.lienzo('vidrio', l).bloque(a, a + 3.6, y1 - 3, y1 - 1.4, 0, 0.05, '#33434f') }); t.losa('muro', p, y1 + 0.1, techo) }
  bajo([[10475.5, 2444.2], [10487.7, 2446.3], [10484.3, 2465.9], [10472.2, 2463.8]], S + 4.6, '#e2e3e0', true)
  bajo([[10436.3, 2526.5], [10430.3, 2517.4], [10456.3, 2500.3], [10462.5, 2509.2]], S + 3.2, '#7fa294', false)
  const anexo: Punto[] = [[10401.6, 2526.2], [10430.2, 2506.8], [10436.4, 2515.4], [10407.6, 2535]]
  bajo(anexo, S + 2, '#c4aaa6', false)
  veces(9, i => { const [x, n] = [10408.5 + i * 2.7, 2527.5 - i * 1.83]; m.caja(1.7, 1.2, S + 2.1, S + 3.3, x, -n, '#dfe1df', 54 * RAD).prisma(0.4, 7, S + 3.3, S + 3.36, x, -n, '#3b3f40') })
  manto(t, [[10407, 2475], [10425.5, 2457], [10468, 2464.5], [10472, 2471], [10458, 2486], [10450, 2500], [10431, 2506]], '#a5a39d', 0.1, 6)
  // Plaza redonda con vacío al centro, sobre el paso de vehículos, y la rampa recta que llega a ella
  const [px, pn] = [10433, 2478], R = 12.4, disco = new THREE.Shape(), g = S + 0.35
  disco.absarc(0, 0, R, 0, Math.PI * 2, false); disco.holes.push(new THREE.Path().absarc(0, 0, 3.7, 0, Math.PI * 2, true) as THREE.Path)
  m.add(new THREE.ExtrudeGeometry(disco, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2), '#cfccc6', px, g - 0.9, -pn)
  m.add(new THREE.CylinderGeometry(R - 0.4, R - 0.4, 4, 40, 1, true), '#a7908d', px, g - 2.8, -pn).add(new THREE.CircleGeometry(3.8, 20).rotateX(-Math.PI / 2), '#4b4e4d', px, g - 0.75, -pn)
  for (const q of [3.8, R - 0.3]) for (const y of [0.55, 1]) m.add(new THREE.TorusGeometry(q, 0.03, 4, 40).rotateX(Math.PI / 2), '#dfe1df', px, g + y, -pn)
  veces(30, i => { const a = i * 12 * RAD; m.prisma(0.035, 4, g, g + 1, px + Math.sin(a) * (R - 0.3), -pn + Math.cos(a) * (R - 0.3), '#dfe1df') })
  veces(10, i => { const a = i * 36 * RAD; m.prisma(0.035, 4, g, g + 1, px + Math.sin(a) * 3.8, -pn + Math.cos(a) * 3.8, '#dfe1df') })
  // El paso inferior: una boca oscura bajo la losa, hacia la glorieta
  m.add(new THREE.CylinderGeometry(R - 0.34, R - 0.34, 3, 10, 1, true, 1.9, 0.66), '#33363a', px, g - 2.4, -pn)
  // Cuña de concreto junto a la rampa
  const cuna: Punto[] = [[10466, 2481.4], [10503, 2479.9], [10486, 2499]]
  lados(cuna).forEach(l => { const c = t.lienzo('muro', l); c.bloque(0, c.largo, 24, S + 0.15, -0.4, 0, '#a49f99').bloque(0, c.largo, S + 0.15, S + 0.95, -0.04, 0, '#c9ccca') })
  t.losa('muro', cuna, S - 0.1, '#d3d1cb')
  const f0: Punto = [10443.5, 2481.6], f1: Punto = [10506, 2479], b0: Punto = [10443.5, 2473.8], b1: Punto = [10506, 2471.2], z1 = t.suelo(10506, 2475) + 0.15, V = (p: Punto, z: number): P3 => [p[0], p[1], z], eje: P3 = [10475, 2476.5, 26]
  caras(m, '#d8d5ce', null, [V(b0, g), V(b1, z1), V(f1, z1), V(f0, g)])
  caras(m, '#a9a49d', eje, [V(b0, g), V(b1, z1), V(b1, 25), V(b0, 25)], [V(f0, g), V(f1, z1), V(f1, 25), V(f0, 25)])
  for (const [p, q] of [[f0, f1], [b0, b1]] as const) { viga(m, V(p, g + 1), V(q, z1 + 1), 0.06, 0.06, '#dfe1df'); viga(m, V(p, g + 0.5), V(q, z1 + 0.5), 0.04, 0.04, '#dfe1df'); veces(22, i => { const w = i / 21, x = mezcla(p[0], q[0], w), n = mezcla(p[1], q[1], w), z = mezcla(g, z1, w); m.prisma(0.035, 4, z, z + 1, x, -n, '#dfe1df') }) }
}

// ── Hospital General Dr. Miguel Silva ─────────────────────────────

/** Ejes propios: `a` corre a lo largo de la barra desde su punta norponiente y `q` sale hacia el surponiente. */
const civilP = (a: number, q: number): Punto => [9083.5 + 0.7246 * a - 0.6892 * q, 3268.1 - 0.6892 * a - 0.7246 * q]
function hospitalCivil(t: Taller) {
  const B = '#f4f4f3', OXIDO = '#8a5449', GUINDA = '#8e2340', VERDE = '#456875', caja3 = (a0: number, a1: number, q0: number, q1: number) => [civilP(a0, q1), civilP(a1, q1), civilP(a1, q0), civilP(a0, q0)]
  const F = -25.7, T = F + 19.4
  /** Volumen blanco con pretil. Los costados salen en orden: surponiente, suroriente, nororiente y norponiente. */
  const vol = (a0: number, a1: number, q0: number, q1: number, y1: number, techo: string, patios: Punto[][] = []) => {
    const p = caja3(a0, a1, q0, q1), l = lados(p), y0 = t.base(p)
    for (const s of l) { const c = t.lienzo('liso', s), L = c.largo; c.bloque(0, L, y0 - 3, y1 + 0.9, -0.45, 0, B).bloque(-0.05, L + 0.05, y1 + 0.9, y1 + 1, -0.5, 0.06, '#dcdcda') }
    for (const h of patios) for (const s of lados(h, true)) { const c = t.lienzo('liso', s); c.bloque(0, c.largo, y0, y1 + 0.9, -0.4, 0, B); for (let y = F + 1; y < y1 - 2; y += 4.8) t.lienzo('vidrio', s).bloque(0.8, c.largo - 0.8, y, y + 2, 0, 0.05, VERDE) }
    t.losa('liso', p, y1, techo, patios)
    return l
  }
  const cinta = (l: Lado, a0: number, a1: number, y0: number, y1: number, k = VERDE) => {
    const c = t.lienzo('liso', l); t.lienzo('vidrio', l).bloque(a0, a1, y0, y1, 0, 0.05, k)
    c.bloque(a0 - 0.12, a1 + 0.12, y1, y1 + 0.14, 0, 0.16, '#dededc').bloque(a0 - 0.12, a1 + 0.12, y0 - 0.14, y0, 0, 0.16, '#dededc')
    for (let a = a0 + 1.6; a < a1 - 0.5; a += 1.6) c.bloque(a - 0.04, a + 0.04, y0, y1, 0.05, 0.1, '#cfd3d2')
  }
  const cuadro = (l: Lado, a: number, y: number, w: number, h: number) => { t.lienzo('vidrio', l).bloque(a - w / 2, a + w / 2, y, y + h, 0, 0.05, VERDE); const c = t.lienzo('liso', l); c.bloque(a - w / 2 - 0.12, a - w / 2, y, y + h, 0, 0.2, '#d8d8d6').bloque(a - w / 2 - 0.12, a + w / 2 + 0.12, y + h, y + h + 0.12, 0, 0.2, '#d8d8d6').bloque(a - w / 2, a + w / 2, y + h * 0.36, y + h * 0.36 + 0.07, 0.05, 0.1, '#dfe2e1') }
  // Barra principal de cuatro niveles: 5 y 8 ventanas por fila, con una junta de vidrio de por medio
  const Q0 = -42, barra = vol(0, 128.5, Q0, 0, T, '#e4e4e1', [caja3(62, 76, -30, -17)]), ne = barra[2], s = 7.85, H = 4.85
  for (const l of [barra[2], barra[0]]) {
    const c = t.lienzo('liso', l), v = t.lienzo('vidrio', l), esNe = l === ne, X = (k: number) => esNe ? k * s : 128.5 - k * s
    for (const k of [0.85, 1.85, 2.85, 3.85, 4.85, 8.4, 9.4, 10.4, 11.4, 12.4, 13.4, 14.4, 15.4]) for (const n of [2, 3]) if (esNe || k > 6) cuadro(l, X(k), F + n * H + (n === 2 ? 1.2 : 1.1), esNe ? 2.9 : 1.2, n === 2 ? 2.4 : 2.7)
    // Hacia el corredor las ventanas van dentro de nichos altos
    if (!esNe) for (const k of [8.4, 9.4, 10.4, 11.4, 12.4, 13.4, 14.4, 15.4]) for (const s of [-1, 1]) c.bloque(X(k) + s * 0.95 - 0.12, X(k) + s * 0.95 + 0.12, F + 2 * H + 0.6, T - 0.7, 0, 0.45, B)
    const j0 = Math.min(X(6.1), X(7.1)), j1 = Math.max(X(6.1), X(7.1))
    v.bloque(j0, j1, F, T + 0.4, 0.02, 0.12, '#6f8a92'); for (const y of [F + 4, F + 8.8, F + 13.6, T]) c.bloque(j0, j1, y - 0.9, y, 0.12, 0.2, '#dfe5e4')
    c.bloque(j0 - 0.3, j0, F - 2, T + 1.1, 0, 0.35, B).bloque(j1, j1 + 0.3, F - 2, T + 1.1, 0, 0.35, B)
  }
  const ln = t.lienzo('liso', ne)
  cinta(ne, 11.6 * s, 15.6 * s, F + H + 0.9, F + H + 2.5); cinta(ne, 11.6 * s, 15.6 * s, F + 1.1, F + 2.7)
  // Acceso acristalado al pie de la punta suroriente
  ln.bloque(3.2, 11, F - 4, F + 5, 0, 0.12, '#d0d2d0').bloque(3, 11.2, F + 5, F + 5.5, 0, 0.8, B); t.lienzo('vidrio', ne).bloque(3.6, 10.6, F - 1.5, F + 4.8, 0.12, 0.2, '#5d8a84')
  // Hacia el corredor: planta baja de vidrio y una cinta corrida
  const so = barra[0]
  cinta(so, 17, 69, F + 0.3, F + 3.6, '#58727a'); cinta(so, 5, 14, F + 1.4, F + 2.9); cinta(so, 9, 69, F + H + 0.8, F + H + 2.4)
  for (const l of [barra[1], barra[3]]) { cinta(l, 5, 37, F + H * 3 + 1, F + H * 3 + 2.6); cinta(l, 5, 37, F + H * 2 + 1, F + H * 2 + 2.6) }
  // Volúmenes bajos y escalonados del nororiente, con cintas largas y azoteas rojo óxido
  const v1 = vol(84, 109.5, -81.2, Q0, F + 9.6, OXIDO), k1 = t.lienzo('vidrio', v1[2])
  cinta(v1[2], 4, 24, F + 6.6, F + 8.1); k1.bloque(4, 24, F + 1, F + 3.7, 0, 0.05, '#26323a'); cinta(v1[2], 2, 7.5, F - 2.2, F - 1.6); cinta(v1[2], 11, 19, F - 2.2, F - 1.6)
  t.lienzo('liso', v1[2]).bloque(0, 25.5, F - 0.1, F + 0.1, 0, 0.3, '#dcdcda'); cinta(v1[1], 4, 24, F + 6.6, F + 8.2)
  const v2 = vol(46, 84, -60, Q0, F + 10.2, OXIDO); cuadro(v2[2], 15, F + 6.4, 2, 2); cuadro(v2[2], 15, F + 3.4, 2, 1.2)
  const v3 = vol(66, 84, -87.9, -60, F + 2.6, OXIDO); t.lienzo('vidrio', v3[2]).bloque(0.5, 5, F - 4.6, F - 1, 0, 0.06, '#2a3338')
  const v4 = vol(23.5, 66, -70.8, Q0, F + 3, OXIDO); t.lienzo('vidrio', v4[2]).bloque(9, 40, F - 2.6, F + 0.2, 0, 0.06, '#1f2a30')
  const v5 = vol(109.5, 121, -70, Q0, F + 4.6, OXIDO); cinta(v5[1], 14, 26, F + 0.4, F + 2.6)
  t.lienzo('liso', v5[2]).bloque(1.5, 10, F - 3, F + 2.4, 0, 0.1, '#c9c6bf'); veces(5, i => t.lienzo('liso', v5[2]).pon(new THREE.BoxGeometry(0.5, 5.6, 0.5).rotateZ(-0.35), B, 2.4 + i * 1.7, F - 0.3, 0.4))
  for (const [a, q] of [[90, -50], [97, -55], [104, -72], [55, -52], [70, -72], [76, -80], [40, -60], [30, -55]]) { const p = civilP(a, q); t.liso.caja(3, 2, a > 84 ? F + 9.6 : a > 64 && q < -60 ? F + 2.6 : a > 46 ? F + 10.2 : F + 3, (a > 84 ? F + 9.6 : a > 64 && q < -60 ? F + 2.6 : a > 46 ? F + 10.2 : F + 3) + 1.5, p[0], -p[1], '#c3c7c6', 0.76) }
  // Bloque surponiente: ranuras verticales y cinta alta hacia el corredor
  const S = F + 15.6, b1 = vol(23, 86, 15, 44.4, S, '#dcdcd8'), b2 = vol(52, 105.8, 44.4, 58.6, S, '#dcdcd8'); vol(86, 105.8, 38.9, 44.4, S, '#dcdcd8')
  const co = t.lienzo('liso', b1[2]); cinta(b1[2], 18, 61, S - 3.4, S - 1.9)
  for (let a = 18; a < 61; a += 3.1) { t.lienzo('vidrio', b1[2]).bloque(a, a + 0.6, F + 1.5, F + 9.5, 0, 0.05, '#4a5f68'); co.bloque(a + 0.6, a + 0.95, F + 1.3, F + 9.8, 0, 0.45, B) }
  for (const y of [F + 3, F + 7.6, F + 12.2]) { cinta(b2[0], 5, 48, y, y + 1.5); cinta(b1[3], 4, 25, y, y + 1.5) }
  vol(70.4, 86, 0, 15, F + 10, '#dcdcd8'); vol(86, 115.2, 0, 8.3, F + 14, '#dcdcd8')
  // Entrada: muro ciego con ranuras y dintel blanco con el nombre, sobre vidrio verde remetido
  const g = t.suelo(...civilP(106, 24)), cara = t.lienzo('liso', [civilP(105.8, 58.6), civilP(105.8, 38.9)])
  const gp = Math.max(...[39, 49, 58].map(q => t.suelo(...civilP(107, q))))
  manto(t, [civilP(105.9, 58), civilP(124, 58), civilP(130, 34), civilP(130, 1), civilP(115.4, 1), civilP(115.4, 8.4), civilP(105.9, 20)], '#b9ada2', 0.09, 7)
  cara.bloque(0, 19.7, g - 3, gp + 1.1, 0, 0.1, GUINDA)
  for (let i = 0; i < 7; i++) cara.bloque(0.4, 3.6, gp + 3.4 + i * 1.6, gp + 4.3 + i * 1.6, 0, 0.05, '#8f9896').bloque(0.4, 3.6, gp + 4.3 + i * 1.6, gp + 4.4 + i * 1.6, 0, 0.14, '#d8d8d6')
  const d: Lado = [civilP(107.5, 38.9), civilP(107.5, 8.3)], D = t.lienzo('liso', d), W = D.largo
  D.bloque(0, W, g + 5.2, g + 11.2, -3.2, 0, B).bloque(0, W, g + 5, g + 5.2, -3.2, 0, '#cfd2d0')
  D.bloque(0, 0.8, g - 2, g + 5.2, -3, -0.2, B).bloque(W - 0.8, W, g - 2, g + 5.2, -3, -0.2, B)
  t.lienzo('vidrio', d).bloque(0.8, W - 9, g, g + 5, -9.4, -9.2, '#4f8a76'); D.bloque(W - 9, W, g - 2, g + 5, -9.4, -9.1, B)
  letrero(D, 'HOSPITAL GENERAL', W * 0.56, g + 8.9, 1.25, 0.06, '#8391a8'); letrero(D, 'DR. MIGUEL SILVA', W * 0.56, g + 7, 1.25, 0.06, '#8391a8')
  for (const [a0, a1] of [[1.5, 12], [16, W - 2]]) { D.bloque(a0, a1, g - 1, g + 0.5, 1.6, 1.9, GUINDA); for (let a = a0; a < a1; a += 0.42) D.bloque(a, a + 0.17, g + 0.5, g + 3.4, 1.7, 1.85, '#fbfbfa') }
  t.losa('liso', [civilP(86, 38.9), civilP(116, 38.9), civilP(116, 8.3), civilP(86, 8.3)], g + 0.06, '#c4b3a8')
  const [jx, jn] = civilP(113, 44), jy = t.suelo(jx, jn); t.liso.prisma(3.2, 18, jy - 1.5, jy + 0.75, jx, -jn, '#a59f97').prisma(2.8, 18, jy + 0.7, jy + 0.85, jx, -jn, '#6f7f4a'); t.arbol(jx, jn, 5, 1, jy + 0.8)
  // Corredor entre los dos cuerpos: andadores de concreto y arriates
  manto(t, [civilP(2, 14.6), civilP(70, 14.6), civilP(70, 0.6), civilP(2, 0.6)], '#aaa7a1', 0.1, 6)
  for (const [q0, q1] of [[1.2, 4.4], [6.8, 8.6], [11, 14]]) manto(t, [civilP(16, q1), civilP(66, q1), civilP(66, q0), civilP(16, q0)], '#6e6a45', 0.16, 6)
}

// ── Rectoría de la UTM y su cilindro pintado ──────────────────────

function utm(t: Taller) {
  const p: Punto[] = [[2932.7, 2616.4], [2974.5, 2613.7], [2977.2, 2655.1], [2935.4, 2657.8]], patio: Punto[] = [[2945.9, 2629], [2963.6, 2627.9], [2964.6, 2641.9], [2946.9, 2643]], y = Math.max(...p.map(q => t.suelo(...q))) + 0.1, B = '#eceae6', A = 4.1, H = 5.7
  const cen: Punto = [2954.95, 2635.75], mete = (q: Punto, k: number): Punto => { const d = [q[0] - cen[0], q[1] - cen[1]]; return [cen[0] + d[0] * k, cen[1] + d[1] * k] }
  // Planta metida, con cintas de ventana, bajo una banda blanca volada
  lados(p.map(q => mete(q, 0.935))).forEach((l, i) => {
    const c = t.lienzo('liso', l), v = t.lienzo('vidrio', l), L = c.largo
    c.bloque(0, L, y - 3, y + A, -0.4, 0, B)
    if (i === 0) { v.bloque(1.5, L * 0.36, y + 1.1, y + A - 0.3, 0, 0.05, '#41515a').bloque(L * 0.64, L - 1.5, y + 1.1, y + A - 0.3, 0, 0.05, '#41515a').bloque(L * 0.38, L * 0.62, y, y + A - 0.3, 0, 0.06, '#38464e'); for (let k = 0; k < 5; k++) c.bloque(L * (0.38 + k * 0.06) - 0.2, L * (0.38 + k * 0.06) + 0.2, y, y + A, 0, 1.2, B) }
    else for (const [a, b] of [[0.8, L * 0.46], [L * 0.58, L - 0.8]]) { v.bloque(a, b, y + 2.3, y + A - 0.25, 0, 0.05, '#41515a'); for (let x = a + 1.4; x < b; x += 1.4) c.bloque(x - 0.05, x + 0.05, y + 2.3, y + A - 0.25, 0.05, 0.1, '#d6d6d2') }
  })
  t.losa('liso', p, y + A, '#dcdad5', [patio])
  lados(p).forEach(l => { const c = t.lienzo('liso', l), L = c.largo; c.bloque(0, L, y + A, y + H, -0.4, 0, B).bloque(0, L, y + H, y + H + 0.08, -0.4, 0.04, '#c96f5c'); for (let a = 5; a < L; a += 10.5) c.bloque(a - 0.35, a + 0.35, y + H - 1.1, y + H - 0.4, 0, 0.35, '#f8f8f6') })
  t.losa('liso', p, y + H - 0.45, '#a4746a', [patio])
  lados(patio, true).forEach((l, i) => {
    const c = t.lienzo('liso', l), L = c.largo
    c.bloque(0, L, y + 2.9, y + H, -0.35, 0, B).bloque(0, L, y - 1, y + 2.9, -2.6, -2.3, '#e3e0da').bloque(0, L, y + 2.85, y + 2.95, -2.6, 0, '#d6d3cd').bloque(0, L, y + H, y + H + 0.08, -0.35, 0.04, '#c96f5c')
    for (let a = 1.6; a < L - 1; a += 2.8) t.lienzo('vidrio', l).bloque(a, a + 1.7, y + 0.05, y + 2.4, -2.3, -2.25, '#38464e')
    for (let a = 0; a <= L + 0.1; a += L / 4) if (i % 2 === 0 || (a > 1 && a < L - 1)) c.bloque(a - 0.14, a + 0.14, y, y + 2.9, -0.3, 0, B)
  })
  t.losa('liso', [...patio].map(q => mete(q, 1.35)), y + 0.05, '#a9a39c'); t.losa('liso', patio.map(q => mete(q, 0.55)), y + 0.1, '#8d8983'); t.losa('liso', rect(2955.5, 2630.5, 2960.5, 2634.5), y + 0.18, '#61773f')
  for (const [x, n] of [[2957, 2632], [2959.4, 2633.2]]) t.liso.add(new THREE.IcosahedronGeometry(0.9, 1), '#55723c', x, y + 0.9, -n)
  t.liso.caja(2.8, 2.6, y + H - 0.5, y + H + 1.4, 2940.6, -2634, '#efeeea').caja(2.2, 2, y + H + 1.38, y + H + 1.43, 2940.6, -2634, '#6f6b66').caja(1.5, 1, y + H - 0.45, y + H + 0.2, 2940.2, -2637.5, '#c4553f').caja(1.2, 1, y + H - 0.45, y + H + 0.1, 2950, -2652, '#e2dfda')
  // Explanada del sur con sus palmas chicas
  manto(t, [[2938, 2614.6], [2937.6, 2606], [2975.6, 2603.4], [2976.1, 2612.2]], '#b5aa9d', 0.08, 7)
  for (const [x, n, h] of [[2941, 2604.2, 2.4], [2947, 2603.8, 2], [2953, 2603.4, 2.6], [2960, 2603, 2.2], [2967, 2602.4, 2.5], [2934.5, 2610, 2.3], [2973.5, 2602, 2]]) palma(t.liso, x, t.suelo(x, n), -n, h)
  // Cilindro: del azul del pie al blanco de las nubes
  const [cx, cn] = [2970.2, 2680], z = t.suelo(cx, cn), R = 2.35, HC = 21, N = 28, M = 42, P2 = Math.PI * 2
  const tono = (i: number, h: number) => { const a = i / N * P2, ruido = Math.sin(a * 2 + h * 0.9) * Math.cos(a * 3 - h * 1.7) + 0.6 * Math.sin(a * 5 + h * 2.6 + Math.sin(a * 4)); return Math.max(0, Math.min(1, (h - 5) / 13 + ruido * 0.32 * Math.min(1, h / 6))) }
  const g = new THREE.CylinderGeometry(R, R, HC, N, M, true).toNonIndexed(), q = g.attributes.position, azul = new THREE.Color('#5a93cf'), cielo = new THREE.Color('#6fa5d8'), nube = new THREE.Color('#e9ecee')
  const matiz = Array.from({ length: q.count }, (_, k) => { const h = q.getY(k) + HC / 2, a = Math.atan2(q.getX(k), q.getZ(k)); return cielo.clone().lerp(nube, tono(a / P2 * N, h)).lerp(azul, Math.max(0, 0.6 - h / 9)) })
  t.liso.add(g, '#ffffff', cx, z + HC / 2, -cn)
  const color = t.liso.piezas[t.liso.piezas.length - 1].attributes.color; matiz.forEach((c, k) => color.setXYZ(k, c.r, c.g, c.b))
  t.liso.prisma(R - 0.02, 28, z - 2, z + 0.02, cx, -cn, '#5a93cf').prisma(R, 28, z + HC, z + HC + 0.12, cx, -cn, '#8f8780')
}

// ── Capilla abierta de Tres Marías ────────────────────────────────

function capilla(t: Taller) {
  const y = 95.9, R = 7.6
  // Talud de pasto desde la plataforma hasta el terreno
  const e = [Math.sin(49.3 * RAD), Math.cos(49.3 * RAD)], P = (l: number, k: number, z: number): P3 => { const p: Punto = [8766.2 + e[0] * l + e[1] * k, 786.9 + e[1] * l - e[0] * k]; return [...p, z < 0 ? t.suelo(...p) + 0.06 : z] }
  const orla: number[][] = [], n = 12
  veces(n, i => orla.push([mezcla(-0.6, 33, i / n), R + 0.7])); veces(5, i => orla.push([33, mezcla(R + 0.7, -R - 0.7, i / 5)])); veces(n, i => orla.push([mezcla(33, -0.6, i / n), -R - 0.7])); orla.push([-0.6, -R - 0.7])
  veces(orla.length - 1, i => {
    const f = ([l, k]: number[]): P3 => { const esq = l > 32 && Math.abs(k) > R ? 0.6 : 1; return P(l + (l > 32 ? 5.5 * esq : l < 0 ? -1.5 : 0), k + (k > R ? 6 * esq : k < -R ? -0.9 : 0), -1) }, [a, b] = [orla[i], orla[i + 1]], pa = f(a), pb = f(b)
    if ((pa[2] + pb[2]) / 2 < y - 0.3) caras(t.liso, '#80905a', null, [P(a[0], a[1], y - 0.04), P(b[0], b[1], y - 0.04), pb, pa])
  })
  // `z` corre de la entrada (surponiente) al altar: el frente propio mira a la entrada
  t.aparte(8766.2, 786.9, 229.3, t => {
    const L = 30.5, m = t.liso, BL = '#f6f5f1'
    caja(t.tosco, -R - 0.8, R + 0.8, -9, 0, -L - 2.5, 0.6, '#9a8876'); caja(m, -R - 0.7, R + 0.7, 0, 0.08, -L - 2.4, 0.5, '#b8aea2')
    // Membrana: cumbrera con tres picos que crecen hacia el altar y orillas onduladas entre anclas
    const picos: Punto[] = [[0, 3.4], [6.2, 7.2], [10, 5.9], [14.4, 9.6], [18.6, 7.9], [24, 12.6], [27.4, 12], [31, 11.4]]
    const cresta = (s: number) => { const i = Math.max(0, Math.min(6, picos.findIndex(p => p[0] >= s) - 1)), [a, b] = [picos[i], picos[i + 1]], u = Math.max(0, (s - a[0]) / (b[0] - a[0])), sube = b[1] > a[1]; return i === 6 || i === 5 ? mezcla(a[1], b[1], u) : sube ? mezcla(a[1], b[1], u ** 1.55) : mezcla(b[1], a[1], (1 - u) ** 1.55) }
    const anclas = [0, 7, 15.5, 23.5, 31]
    const orilla = (s: number) => { const i = Math.max(0, Math.min(3, anclas.findIndex(a => a >= s) - 1)), u = (s - anclas[i]) / (anclas[i + 1] - anclas[i]), c = Math.sin(u * Math.PI); return [mezcla([2.6, 2.3, 2.7, 3, 0][i], [2.6, 2.3, 2.7, 3, 0][i + 1], i === 3 ? u ** 2 : u) + c * (i === 3 ? 1.6 : 1.3), R - c * 1.5] }
    const NS = 62, NV = 20, malla = (d: number) => {
      const pos: number[] = [], idx: number[] = []
      for (let i = 0; i <= NS; i++) for (let j = 0; j <= NV; j++) {
        const s = i / NS * 31, v = j / NV * 2 - 1, [e, w] = orilla(s), k = THREE.MathUtils.smoothstep(s, 24.5, 31), c = cresta(s), a = Math.abs(v)
        const f = mezcla((1 - a) ** 1.75, 1 - a ** 2.1, k)
        pos.push(v * w, e + (c - e) * f - d, -s - k * (1 - a * a) * 1.2)
      }
      const F = NV + 1
      for (let i = 0; i < NS; i++) for (let j = 0; j < NV; j++) { const p = i * F + j, q = [p, p + 1, p + F + 1, p, p + F + 1, p + F]; idx.push(...(d ? q : q)) }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
      if (d) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]
      g.setIndex(idx); g.computeVertexNormals()
      return g
    }
    m.add(malla(0), BL).add(malla(0.05), '#dedcd5')
    for (const s of [-1, 1]) {
      // Mástiles inclinados con crucetas y sus tirantes
      for (const [i, [z, h, zi, o]] of [[1, 12.5, 0, 0.6], [11.5, 14, 14.4, 1], [28, 17.5, 24, 1.2]].entries()) {
        const x = s * (R + (s < 0 ? 1.25 : 2.2)), pie: P3 = [x, z, -4], punta: P3 = [x + s * o, z - 1.4, h], en = (u: number): P3 => [mezcla(pie[0], punta[0], u), mezcla(pie[1], punta[1], u), mezcla(pie[2], punta[2], u)]
        tubo(m, pie, punta, 0.17, 0.11, '#f0f0ee', 8)
        for (const u of [0.45, 0.72]) { const c = en(u); viga(m, [c[0], c[1] - 0.7, c[2]], [c[0], c[1] + 0.7, c[2]], 0.1, 0.1, '#e4e4e2') }
        const pico: P3 = [0, [6.2, 14.4, 24][i], [7.2, 9.6, 12.6][i]]
        tubo(m, punta, pico, 0.025, 0.025, '#b9bcbc', 3); void zi
        for (const dz of [-2.4, 2.4]) tubo(m, punta, [s * (R + 8), z + dz, -6], 0.022, 0.022, '#b9bcbc', 3)
        tubo(m, punta, [s * R, anclas[i + 1], 2.4], 0.02, 0.02, '#b9bcbc', 3)
      }
      for (const [z, h] of [[7, 2.3], [15.5, 2.7], [23.5, 3]]) { tubo(m, [s * (R + 0.9), z + 0.3, -1], [s * R, z, h + 0.1], 0.09, 0.07, '#f0f0ee'); tubo(m, [s * (R - 0.4), z - 1.2, 0], [s * R, z, h], 0.05, 0.05, '#e4e4e2', 5) }
      for (const z of [29.5, 31.5, 33.3]) tubo(m, [s * (R + 1 + (z - 29) * 0.3), z + 0.6, -3], [s * (R - 0.5), 30.6, 2.6 + (33 - z) * 0.3], 0.06, 0.06, '#f0f0ee', 5)
      // Seto de cipreses
      veces(28, i => { const z = 2.4 + i * 0.98; if (Math.abs(z - 13) > 0.8 || s < 0) cipres(m, s * (R + 0.35), 0, -z, 2.5 + (i * 7 % 5) * 0.12, 0.54, i % 3 ? '#3b5233' : '#47603a') })
      for (const x of [2.7, 3.7, 4.7, 5.7, 6.7]) cipres(m, s * x, 0, -0.2, 2.2, 0.44, '#3b5233')
    }
    // Altar de piedra oscura bajo la abertura, gradas y bancas
    caja(m, -4, 4, 0.08, 0.3, -29.8, -24.6, '#a89d91'); caja(m, -3.6, 3.6, 0.3, 0.5, -29.6, -25.4, '#b0a599')
    caja(t.tosco, -1.9, 1.9, 0.5, 5, -29.2, -28.8, '#4d4a46'); caja(m, -1.2, 1.2, 0.5, 1.4, -27.4, -26.5, '#8d8478'); caja(m, 2.3, 3, 0.5, 1.6, -27.3, -26.6, '#8d8478')
    for (let z = -4; z > -23; z -= 1.5) for (const x of [-3.6, 3.6]) caja(m, x - 2.5, x + 2.5, 0.4, 0.5, z - 0.22, z + 0.22, '#6b4c37')
    // Cruz y escalinata de la entrada
    caja(m, -5.6, -5.3, 0, 5, 2.6, 2.9, '#3a332e'); caja(m, -6.9, -4, 3.5, 3.8, 2.6, 2.9, '#3a332e')
  }, y)
}

// ── Torre Palmas, en Calle Querenda ───────────────────────────────

function palmas(t: Taller) {
  const [x0, y0, x1, y1] = [2289, -2544.5, 2322.5, -2520.4], G = 14.2, P = 3.1, GRIS = '#b1b2b3', TOPO = '#aaa195', NEGRO = '#3b3d40', BL = '#e4e3e0', ROJO = '#cf6a66', B = G + 15.4, C = G + 17.9, T = G + 21.7
  const ls = lados(rect(x0, y0, x1, y1)), dentro = rect(x0 + 1.9, y0 + 1.9, x1 - 1.9, y1 - 1.9)
  for (const l of lados(dentro)) t.lienzo('liso', l).bloque(0, Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), 4, T - 0.1, -0.3, 0, '#857b70')
  // Terraza metida en la fachada: piso, techo, mochetas, cancel y barandal de vidrio
  const terraza = (l: Lado, a0: number, a1: number, y: number, h: number, f = 0) => {
    const c = t.lienzo('liso', l)
    const placa = (k: 'liso' | 'vidrio', w: number, h: number, a: number, y: number, g: number, color: string, gira = 0, tumba = 0) => t.lienzo(k, l).pon(new THREE.PlaneGeometry(w, h).rotateX(tumba).rotateY(gira), color, a, y, g), W = a1 - a0, hondo = 1.55 + f
    c.bloque(a0 - 0.1, a1 + 0.1, y - 0.2, y, -1.9, f - 0.35, '#b9b4ac')
    placa('liso', W, hondo, (a0 + a1) / 2, y + h, (f - 2.25) / 2, '#cfcac2', 0, Math.PI / 2); placa('liso', hondo, h, a0, y + h / 2, (f - 2.25) / 2, TOPO, Math.PI / 2); placa('liso', hondo, h, a1, y + h / 2, (f - 2.25) / 2, TOPO, -Math.PI / 2)
    const v1 = Math.min(a1 - 0.3, a0 + 3.4); placa('vidrio', v1 - a0 - 0.35, h - 0.35, (v1 + a0 + 0.35) / 2, y + h / 2 - 0.175, -1.85, '#46555c')
    placa('liso', W - 0.04, 1, (a0 + a1) / 2, y + 0.5, f - 0.08, '#9dbdb4'); c.bloque(a0, a1, y + 1, y + 1.05, f - 0.12, f - 0.04, '#d8dcda')
  }
  const ventana = (l: Lado, a: number, w: number, y: number, h: number, f = 0) => { const c = t.lienzo('liso', l); t.lienzo('vidrio', l).pon(new THREE.PlaneGeometry(w, h), '#3a464d', a, y + h / 2, f + 0.05); c.pon(new THREE.PlaneGeometry(0.06, h), '#23282b', a, y + h / 2, f + 0.09).bloque(a - w / 2, a + w / 2, y - 0.08, y, f, f + 0.1, '#8d8f90') }
  const liso = (l: Lado, a0: number, a1: number, y: number, h: number, k: string, vanos: number[][] = [], f = 0) => pared(t.lienzo('liso', l), a0, a1, y, h, k, vanos, 0.35, f)
  // Frentes de Querenda y del fondo: dos paños grises y, en medio, dos columnas de terrazas
  for (const l of [ls[0], ls[2]]) {
    const L = 33.5, m0 = 0.32 * L, m1 = 0.7 * L, col = [[0.352 * L, 0.496 * L], [0.532 * L, 0.678 * L]], v: number[][] = []
    const abajo = l === ls[0] ? G - 4 : 4
    liso(l, 0, m0, abajo, B, GRIS); liso(l, m1, L, abajo, B, GRIS, [[0.955 * L, 1.7, G + P + 0.05, 2.5]]); terraza(l, 0.955 * L - 0.85, 0.955 * L + 0.85, G + P + 0.05, 2.5)
    liso(l, 0, m0, B, C, NEGRO); liso(l, m1, L, B, C, NEGRO)
    veces(5, i => col.forEach(([a, b]) => { const y = G + (i + 1) * P; v.push([(a + b) / 2, b - a, y, 2.55]); terraza(l, a, b, y, 2.55, -0.25) }))
    col.forEach(([a, b]) => { v.push([(a + b) / 2, b - a, G + 0.05, 2.5]); terraza(l, a, b, G + 0.05, 2.5, -0.25) })
    liso(l, m0, m1, abajo, C, '#a79c8f', v, -0.25)
    t.lienzo('liso', l).bloque(0.5 * L, 0.528 * L, G, C, -0.25, 0.02, BL)
    // Último piso, volado y corrido
    const u = [[0.115 * L, 1.7], ...col.map(([a, b]) => [(a + b) / 2, b - a])], y = G + 6 * P
    liso(l, -0.15, L + 0.15, C, T + 0.9, TOPO, u.map(([a, w]) => [a, w, y, 2.5]), 0.15); for (const [a, w] of u) terraza(l, a - w / 2, a + w / 2, y, 2.5, 0.15)
    for (const [a, w] of [[0.82, 1.1], [0.9, 0.9], [0.965, 1.4]]) ventana(l, a * L, w, y + 0.7, 1.7, 0.15)
    veces(6, i => { const y = G + i * P + (i ? 0.95 : 0.2), h = i ? 1.45 : 2.1; ventana(l, 0.185 * L, i ? 1 : 1.9, y, h); ventana(l, 0.278 * L, i ? 1.15 : 1, i ? y : G + 0.9, i ? h : 1.4); ventana(l, 0.755 * L, i ? 0.6 : 1.7, y, h); if (i) ventana(l, 0.86 * L, 0.6, y, h) })
  }
  // Costado poniente: dos bloques con marco blanco, separados por un hueco a todo lo alto
  const w = ls[3], L = 24.1, u = (k: number) => L * (1 - k), c = t.lienzo('liso', w), arriba = [[0.028, 0.234], [0.28, 0.41], [0.44, 0.55], [0.63, 0.77], [0.85, 0.98]], yT = G + 6 * P
  const bloque = (a0: number, a1: number, ter: [number, number], ven: number, marco: 'izq' | 'der') => {
    const v = veces5(i => [(ter[0] + ter[1]) / 2, ter[1] - ter[0], G + i * P + 0.05, 2.5])
    liso(w, Math.max(0.36, a0), Math.min(L - 0.36, a1), 4, B, '#a89d90', v); veces(5, i => { terraza(w, ter[0], ter[1], G + i * P + 0.05, 2.5); ventana(w, ven, marco === 'der' ? 1.5 : 0.7, G + i * P + 0.95, 1.4) })
    c.bloque(a0, a1, B - 0.55, B + 0.1, 0, 0.3, BL).bloque(a0, a0 + 0.5, 4, B, 0, 0.3, BL); if (marco === 'der') c.bloque(a0, a0 + 0.35, 4, B, -1.9, -0.04, TOPO); else c.bloque(a1 - 0.35, a1, 4, B, -1.9, -0.04, TOPO)
    if (marco === 'der') c.bloque(a1 - 0.7, a1, 4, B, 0, 0.3, BL)
    c.bloque(Math.max(0.4, a0), Math.min(L - 0.4, a1), B - 0.1, B + 0.08, -1.9, -0.04, '#b9b4ac'); vidriera(t, w, a0 + 0.1, a1 - 0.1, B + 0.1, 0.05, 0.9)
  }
  bloque(u(0.42), L, [u(0.385), u(0.26)], u(0.146), 'der'); bloque(0, u(0.61), [u(0.735), u(0.625)], u(0.85), 'izq')
  // Penúltimo piso, oscuro y remetido
  c.bloque(1.9, L - 1.9, B, C, -1.9, -1.7, NEGRO); for (const k of [0.1, 0.24, 0.36, 0.7, 0.86]) ventana(w, u(k), 1.5, B + 0.3, 2, -1.7)
  liso(w, 0.2, L - 0.2, C, T + 0.9, TOPO, arriba.map(([a, b]) => [u((a + b) / 2), (b - a) * L, yT, 2.5]), 0.15); for (const [a, b] of arriba) terraza(w, u(b), u(a), yT, 2.5, 0.15)
  c.bloque(0.4, L - 0.4, C - 0.12, C - 0.02, -1.9, 0.1, TOPO)
  // Costado oriente, el que da a los vecinos: paño gris con ventanas
  const e = ls[1]
  liso(e, 0.36, L - 0.36, 4, B, GRIS); liso(e, 0.36, L - 0.36, B, C, NEGRO); liso(e, 0.2, L - 0.2, C, T + 0.9, TOPO, [], 0.15)
  veces(7, i => { for (const k of [0.12, 0.3, 0.5, 0.7, 0.88]) ventana(e, k * L, k === 0.5 ? 1.8 : 1, G + i * P + 0.95, 1.45, i === 6 ? 0.15 : 0) })
  // Azotea roja: pretil, cubo del elevador, tinacos y paneles solares
  const m = t.liso, techo = T + 0.02
  t.losa('liso', rect(x0, y0, x1, y1), T, ROJO)
  m.caja(4.6, 4, T, T + 3, 2297.5, 2530.7, TOPO).caja(4.2, 3.6, T + 2.96, T + 3.02, 2297.5, 2530.7, ROJO).caja(9, 4.4, T, T + 1.3, 2311, 2524.3, TOPO).caja(8.4, 3.8, T + 1.26, T + 1.32, 2311, 2524.3, ROJO)
  t.vidrio.caja(1.3, 0.06, T + 0.4, T + 1.7, 2297.9, 2532.75, '#2f3437')
  veces(9, i => m.prisma(0.5, 7, techo, T + 1.1, 2302.2 + i * 1.25, 2531.3 + (i % 2) * 0.5, '#eceae6').prisma(0.5, 7, T + 1.1, T + 1.35, 2302.2 + i * 1.25, 2531.3 + (i % 2) * 0.5, '#eceae6', 0.15))
  for (const [z, a, n] of [[2535.3, 2295.5, 18], [2537.4, 2295.5, 18], [2539.5, 2297.5, 17], [2541.6, 2297.5, 17]]) veces(n, i => t.liso.add(new THREE.PlaneGeometry(1.08, 2).rotateX(0.16 - Math.PI / 2), '#4b5361', a + i * 1.14, T + 0.75, z))
  for (const z of [2535.3, 2537.4, 2539.5, 2541.6]) m.caja(20, 0.06, T, T + 0.55, 2306, z + 0.7, '#9da1a3')
  // Jardín del frente, barda baja, cipreses y la arboleda del poniente
  manto(t, [[2289, -2547.2], [2322.5, -2547.2], [2322.5, -2544.6], [2289, -2544.6]], '#6f8c4e', 0.1, 6)
  for (const [x, n, h] of [[2293, -2546, 9], [2309, -2546.1, 4.2], [2314.5, -2546.1, 4.4], [2321, -2546, 10]]) h > 8 ? cipres(m, x, t.suelo(x, n) - 0.3, -n, h, 0.9, '#3d5a38') : t.arbol(x, n, h)
  for (const [x, n, h] of [[2283.6, -2541.5, 10.5], [2277, -2538, 12], [2283.6, -2532, 11.5], [2276.6, -2529, 11.5], [2270.5, -2534, 11]]) t.arbol(x, n, h)
}
function veces5<T>(f: (i: number) => T) { return [0, 1, 2, 3, 4].map(f) }

// ── Casa de esquina en Aquiles Serdán 444 ─────────────────────────

function casaEsquina(t: Taller) {
  const D = '#dbb39c', PIEDRA = '#9c877b', MADERA = '#b0752f', y = 6.4, H = 6.6, techo = y + 5.55, ROJO = '#bd7a72'
  const p: Punto[] = [[527.3, 113.4], [535.7, 113.4], [535.7, 118.7], [543.5, 118.7], [543.5, 113.4], [548.5, 113.4], [548.5, 148.7], [527.3, 148.7]], patio = rect(535.9, 128.3, 541.2, 138.8)
  const norte: Lado = [[548.5, 148.7], [527.3, 148.7]], pon: Lado = [[527.3, 148.7], [527.3, 113.4]]
  lados(p).forEach(l => {
    const calle = Math.abs(l[0][1] - 148.7) < 0.1 || (Math.abs(l[0][0] - 527.3) < 0.1 && Math.abs(l[1][0] - 527.3) < 0.1), c = t.lienzo('liso', l)
    c.bloque(0, c.largo, y - 3, y + (calle ? 5.75 : 6.15), -0.6, 0, calle ? D : '#e9e6df')
  })
  // Copete curvo con follaje sobre cada vano
  const copete = (l: Lado, a: number, y0: number, w: number) => {
    const c = t.lienzo('cantera', l), s = new THREE.Shape(), W = w / 2 + 0.42
    s.moveTo(-W, 0).lineTo(-W, 0.16).bezierCurveTo(-W * 0.86, 0.5, -W * 0.5, 0.3, -W * 0.36, 0.58).bezierCurveTo(-W * 0.2, 0.86, W * 0.2, 0.86, W * 0.36, 0.58).bezierCurveTo(W * 0.5, 0.3, W * 0.86, 0.5, W, 0.16).lineTo(W, 0).closePath()
    c.pon(new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false, curveSegments: 6 }), PIEDRA, a, y0, 0)
    const f = new THREE.Shape(s.getPoints(6).map(q => new THREE.Vector2(q.x * 0.86, q.y * 0.8 + 0.03)))
    c.pon(labrada(new THREE.ShapeGeometry(f), Talla.hojas, 0.9, 0.9), '#ab968a', a, y0, 0.385).moldura(a - W - 0.08, a + W + 0.08, y0 + 0.05, 0.2, 0.48, 0, PIEDRA)
    c.labra(Talla.friso, a - w / 2 - 0.1, a + w / 2 + 0.1, y0 - 0.42, y0 - 0.13, 0.19, PIEDRA, 2)
  }
  const vano = (l: Lado, a: number, puerta: boolean, w = 1.25) => {
    const c = t.lienzo('cantera', l), s = t.lienzo('liso', l), y0 = y + (puerta ? 0 : 0.92), y1 = y + 3.75, W = w / 2
    if (puerta) { c.bloque(a - W, a + W, y0, y1 - 0.75, 0, 0.05, MADERA).labra(Talla.puerta, a - W, a + W, y0, y1 - 0.8, 0.065, '#a96d2c').bloque(a - W, a + W, y1 - 0.75, y1, 0, 0.03, '#33302e').bloque(a - W, a + W, y1 - 0.8, y1 - 0.68, 0.03, 0.09, MADERA) }
    else {
      s.bloque(a - W, a + W, y0, y1, 0, 0.03, '#d3cbbd').bloque(a - W + 0.1, a + W - 0.1, y1 - 0.72, y1 - 0.08, 0.03, 0.045, '#4c4640')
      for (const k of [-W + 0.06, 0, W - 0.06]) s.bloque(a + k - 0.06, a + k + 0.06, y0, y1, 0.03, 0.09, MADERA)
      for (const h of [y0 + 0.06, y0 + 0.75, y1 - 0.78, y1 - 0.05]) s.bloque(a - W, a + W, h - 0.05, h + 0.05, 0.03, 0.08, MADERA)
      c.reja(a - W - 0.12, a + W + 0.12, y0, y0 + 1, 0.34, 0.13); for (const k of [-1, 1]) c.bloque(a + k * (W + 0.12) - 0.02, a + k * (W + 0.12) + 0.02, y0 + 0.95, y0 + 1, 0, 0.34, '#2b2a2a')
      c.moldura(a - W - 0.35, a + W + 0.35, y0, 0.2, 0.42, 0, PIEDRA)
    }
    for (const k of [-1, 1]) { const q = a + k * (W + 0.14); c.bloque(q - 0.14, q + 0.14, y0, y1 + 0.38, 0, 0.17, PIEDRA).bloque(q - 0.17, q + 0.17, y1 + 0.1, y1 + 0.38, 0, 0.26, '#ab968a') }
    c.bloque(a - W, a + W, y1, y1 + 0.38, 0, 0.17, PIEDRA)
    copete(l, a, y1 + 0.38, w)
  }
  for (const [i, l] of [norte, pon].entries()) {
    const c = t.lienzo('cantera', l), L = c.largo
    c.bloque(0, L, y - 3, y + 0.8, 0, 0.12, '#93806f').moldura(0, L, y + 0.92, 0.14, 0.2, 0, PIEDRA)
    c.moldura(0, L, y + 5.05, 0.14, 0.14, 0, PIEDRA).bloque(0, L, y + 5.55, y + 6.1, -0.6, 0.08, PIEDRA).cornisa(y + H, 0.3, 0.45, PIEDRA)
    // Doble pilastra de la esquina, con capitel de hojas
    const e = i ? 0.45 : L - 0.45
    c.bloque(e - 0.5, e + 0.5, y - 3, y + 1, 0, 0.36, '#93806f').bloque(e - 0.42, e + 0.42, y + 1, y + 4.95, 0, 0.26, PIEDRA).bloque(e - 0.18, e + 0.18, y + 1.3, y + 4.7, 0.26, 0.3, '#ab968a')
    c.bloque(e - 0.5, e + 0.5, y + 4.95, y + 5.5, 0, 0.34, PIEDRA).labra(Talla.hojas, e - 0.5, e + 0.5, y + 4.95, y + 5.5, 0.355, '#ab968a', 1.6, 1).bloque(e - 0.55, e + 0.55, y + 5.5, y + 6.15, 0, 0.3, PIEDRA)
  }
  ;[2.4, 6, 9.7, 13.5, 17.1].forEach((a, i) => vano(norte, a, i === 2))
  ;[7.6, 12.6, 17.4, 22, 26.4].forEach(a => vano(pon, a, false)); vano(pon, 31.6, true, 2)
  // Azotea roja con sus lomos de viga, y patio con corredor
  t.losa('liso', p, techo, ROJO, [patio])
  for (const l of lados(patio, true)) {
    // Columnas delgadas de fierro sobre pedestal, cielo de vigas, faldón blanco y muro naranja con cenefa de azulejo
    const c = t.lienzo('cantera', l), m = t.lienzo('liso', l), L = c.largo, n = L > 8 ? 4 : 1
    veces(n, i => { const [x, z] = c.en(i * L / n, -0.2); t.cantera.prisma(0.34, 4, y, y + 0.95, x, z, '#c9a58c').prisma(0.4, 4, y + 0.95, y + 1.05, x, z, '#c9a58c'); t.liso.prisma(0.085, 6, y + 1.05, y + 4.5, x, z, '#262627') })
    m.bloque(0, L, y + 4.6, techo + 0.35, -0.4, 0, '#e6e3de').bloque(-0.4, L + 0.4, techo + 0.35, techo + 0.43, -0.5, 0.05, ROJO).bloque(-2.2, L + 2.2, y + 4.5, y + 4.58, -2.4, -0.4, '#7a4030')
    m.bloque(-2.2, L + 2.2, y, y + 4.6, -2.6, -2.4, '#d98d68').bloque(-2.2, L + 2.2, y + 1.25, y + 1.42, -2.4, -2.37, '#47569a')
    for (const a of L > 8 ? [1.4, 5.2, 9] : [L / 2]) c.bloque(a - 0.85, a + 0.85, y, y + 2.95, -2.4, -2.3, '#b59b8a').bloque(a - 0.6, a + 0.6, y, y + 2.65, -2.3, -2.27, '#3d2c24')
    c.bloque(-0.4, L + 0.4, y, y + 0.32, -0.45, 0, '#c4a58f')
  }
  t.losa('liso', rect(533.3, 125.7, 543.8, 141.4), y + 0.3, '#8c4a3c', [patio]); t.losa('liso', patio, y + 0.17, '#bf9a7c')
  veces(6, i => { t.liso.caja(1.8, 0.35, techo, techo + 0.22, 529.6 + i * 3.1, -144.3 + (i % 2) * 0.2, '#b06c65'); t.liso.caja(0.35, 1.8, techo, techo + 0.22, 531.6, -122.5 - i * 3.3, '#b06c65') })
  t.liso.caja(2.2, 1.6, techo, techo + 1, 545, -137, '#d9d4cb').prisma(0.6, 9, techo, techo + 1.4, 533, -117.5, '#e8e6e0').caja(1.2, 0.9, techo, techo + 0.8, 530.5, -118, '#c8c6c0')
  // Farol de la esquina y farolas de la calle
  const c = t.lienzo('cantera', pon), f = 1.5
  t.liso.prisma(0.05, 6, y - 1, y + 4.4, 526.7, -147.6, '#4a4a48')
  viga(t.liso, [526.7, 147.6, y + 4.2], [525.5, 147.6, y + 4.35], 0.05, 0.05, '#262524')
  t.liso.add(new THREE.CylinderGeometry(0.24, 0.13, 0.5, 6), '#f3dfb2', 525.5, y + 3.75, -147.6).add(new THREE.ConeGeometry(0.31, 0.3, 6), '#262524', 525.5, y + 4.15, -147.6)
  c.arbotante(27.9 + f * 0, y + 4.1); t.lienzo('cantera', norte).arbotante(0.8, y + 4.1)
}

// ── Casa de dos pisos en 1ro. de Mayo ─────────────────────────────

function casaBalcones(t: Taller) {
  const p: Punto[] = [[260.7, 526.1], [253, 526.3], [252.5, 509.9], [260.2, 509.6]], y = t.suelo(256.8, 527.5), MURO = '#edebe7', ROSA = '#b89a8c', H = 7.5, l: Lado = [p[0], p[1]], L = 7.7, NEGRO = '#262424'
  const c = t.lienzo('cantera', l), s = t.lienzo('liso', l), hueco = (a: number, w: number, y0: number, h: number, j: number, abajo: boolean) => {
    s.bloque(a - w / 2, a + w / 2, y + y0, y + y0 + h, 0, 0.03, '#39393b').bloque(a - w / 2 + 0.08, a + w / 2 - 0.08, y + y0 + (abajo ? 0.5 : 0.65), y + y0 + h - 0.1, 0.03, 0.04, '#a9a59c').bloque(a - 0.04, a + 0.04, y + y0, y + y0 + h, 0.04, 0.09, NEGRO)
    for (const k of [-1, 1]) c.bloque(a + k * (w + j) / 2 - j / 2, a + k * (w + j) / 2 + j / 2, y + y0 - (abajo ? j : 0), y + y0 + h + j, 0, 0.12, ROSA)
    c.bloque(a - w / 2, a + w / 2, y + y0 + h, y + y0 + h + j, 0, 0.12, ROSA); if (abajo) c.bloque(a - w / 2, a + w / 2, y + y0 - j, y + y0, 0, 0.12, ROSA)
    c.reja(a - w / 2, a + w / 2, y + y0, y + y0 + h, 0.07, 0.13)
    for (const k of [0.33, 0.62]) s.bloque(a - w / 2, a + w / 2, y + y0 + h * k, y + y0 + h * k + 0.05, 0.05, 0.09, NEGRO)
  }
  lados(p).forEach((q, i) => { const k = t.lienzo('liso', q), calle = Math.max(q[0][1], q[1][1]) > 526 && Math.min(q[0][1], q[1][1]) > 526; k.bloque(0, k.largo, y - 3, y + (calle ? H - 0.2 : H - 0.5), -0.35, 0, calle ? MURO : '#d9d5cc'); void i })
  c.cornisa(y + H, 0.16, 0.18, ROSA).bloque(0, L, y + H - 0.28, y + H, -0.4, 0, ROSA)
  // Zaguán con hojas de herrería
  const z = 1.95, w = 2.35, D = 2.95
  s.bloque(z - w / 2, z + w / 2, y, y + D, 0, 0.03, '#c5bfb2').bloque(z - w / 2, z + w / 2, y, y + 1.05, 0.03, 0.09, NEGRO).bloque(z + 0.08, z + 0.6, y, y + 2.35, 0.03, 0.05, '#4a4541')
  for (const h of [1.65, 2.35, D - 0.08]) s.bloque(z - w / 2, z + w / 2, y + h, y + h + 0.07, 0.05, 0.1, NEGRO)
  for (const a of [-w / 2 + 0.05, -0.42, 0.06, 0.62, w / 2 - 0.05]) s.bloque(z + a - 0.04, z + a + 0.04, y, y + D, 0.05, 0.12, NEGRO)
  c.reja(z - w / 2, z + w / 2, y + 1, y + D, 0.08, 0.14)
  for (const k of [-1, 1]) c.bloque(z + k * (w / 2 + 0.17) - 0.17, z + k * (w / 2 + 0.17) + 0.17, y - 1, y + D + 0.32, 0, 0.14, ROSA); c.bloque(z - w / 2, z + w / 2, y + D, y + D + 0.32, 0, 0.14, ROSA)
  hueco(4.95, 0.92, 1.25, 1.85, 0.27, true); hueco(6.6, 0.92, 1.25, 1.85, 0.27, true)
  for (const a of [1.72, 5.05, 6.85]) { hueco(a, 0.95, 4.08, 2.05, a > 6 ? 0.24 : 0.27, false); c.bloque(a - 0.76, a + 0.76, y + 6.52, y + 6.72, 0, 0.1, ROSA).moldura(a - 0.82, a + 0.82, y + 6.9, 0.18, 0.2, 0, ROSA) }
  // Balcones de losa curva con barandal y puntas de hierro en las orillas
  for (const [a0, a1] of [[0.3, 3.1], [4.15, 7.6]]) {
    const g = new THREE.Shape(([[0, 0.34], [0, 0], [0.32, 0.02], [0.58, 0.12], [0.74, 0.26], [0.78, 0.34]] as Punto[]).map(q => new THREE.Vector2(...q)))
    c.pon(new THREE.ExtrudeGeometry(g, { depth: a1 - a0, bevelEnabled: false }).rotateY(-Math.PI / 2), ROSA, a1, y + 3.72, 0)
    c.reja(a0 + 0.05, a1 - 0.05, y + 4.06, y + 5, 0.74, 0.14)
    for (const a of [a0 + 0.05, a1 - 0.05]) { s.bloque(a - 0.02, a + 0.02, y + 4.95, y + 5, 0, 0.74, NEGRO); for (const f of [0.15, 0.3, 0.45, 0.6]) s.bloque(a - 0.012, a + 0.012, y + 4.06, y + 4.95, f, f + 0.024, NEGRO) }
    const o = a0 < 1 ? a0 : a1, k = a0 < 1 ? -1 : 1
    veces(9, i => { const q = (i / 8 - 0.5) * 2, v = new THREE.CylinderGeometry(0.008, 0.012, 0.75, 3).translate(0, 0.37, 0).rotateX(q).rotateZ(-k * 0.12); s.pon(v, NEGRO, o, y + 5, 0.38) })
  }
  t.losa('liso', p, y + H - 0.9, '#b9887a')
  t.liso.caja(2.6, 2.4, y + H - 0.9, y + H + 1.3, 254.6, -513, '#dedad2').caja(2.8, 2.6, y + H + 1.3, y + H + 1.42, 254.6, -513, '#b5a79b').prisma(0.55, 9, y + H - 0.9, y + H + 0.5, 258.4, -512.6, '#35373a')
  for (const [x, n] of [[260.2, 525.6], [253.4, 525.8]]) t.liso.prisma(0.03, 5, y + H - 0.4, y + H + 0.9, x, -n, '#8c8f90')
}

// ── Casa del guardapolvo rojo, en Aquiles Serdán ──────────────────

function casaGuardapolvo(t: Taller) {
  const p: Punto[] = [[292.2, 136], [303, 135.9], [303.2, 150.2], [292.4, 150.4]], y = t.suelo(298, 151.5), H = 4.75, PIEDRA = '#9d8e83', CREMA = '#e6dcb8', l: Lado = [p[2], p[3]], c = t.lienzo('cantera', l), s = t.lienzo('liso', l), L = c.largo
  lados(p).forEach(q => { const k = t.lienzo('liso', q), calle = q[0][1] > 149 && q[1][1] > 149; k.bloque(0, k.largo, y - 3, y + (calle ? H - 0.2 : H - 0.35), -0.45, 0, calle ? '#eeebe4' : '#d8d2c8') })
  s.bloque(0, L, y - 1, y + 1, 0, 0.05, '#9c4637')
  c.bloque(0, L, y + H - 0.32, y + H - 0.1, -0.5, 0.08, PIEDRA).moldura(-0.05, L + 0.05, y + H, 0.2, 0.32, 0, PIEDRA)
  // Portón de tableros con marco ancho y repisa
  const a = 1.75, w = 2.2, D = 3.2, j = 0.42
  s.bloque(a - w / 2, a + w / 2, y, y + D, 0, 0.06, CREMA).bloque(a - 0.02, a + 0.02, y, y + D - 0.8, 0.06, 0.08, '#bdb288').bloque(a - w / 2, a + w / 2, y + D - 0.82, y + D - 0.74, 0.06, 0.13, '#cfc49c')
  for (const k of [-1, 1]) for (const [y0, y1] of [[0.15, 0.6], [0.72, 1.5], [1.62, 2.28]]) for (const m of [0.3, 0.8]) s.bloque(a + k * m - 0.2, a + k * m + 0.2, y + y0, y + y1, 0.06, 0.1, '#d6cba3')
  for (const k of [-1, 1]) s.bloque(a + k * 0.55 - 0.45, a + k * 0.55 + 0.45, y + D - 0.62, y + D - 0.14, 0.06, 0.1, '#d6cba3')
  for (const k of [-1, 1]) c.bloque(a + k * (w + j) / 2 - j / 2, a + k * (w + j) / 2 + j / 2, y - 1, y + D + j, 0, 0.13, PIEDRA)
  c.bloque(a - w / 2, a + w / 2, y + D, y + D + j, 0, 0.13, PIEDRA).moldura(a - w / 2 - j - 0.15, a + w / 2 + j + 0.15, y + D + 0.78, 0.18, 0.28, 0, PIEDRA)
  // Dos ventanas con contraventanas crema
  for (const v of [5.5, 8.05]) {
    s.bloque(v - 0.52, v + 0.52, y + 1.25, y + 3.25, 0, 0.05, CREMA)
    for (const k of [-0.26, 0.26]) for (const h of [1.35, 1.98, 2.61]) s.bloque(v + k - 0.18, v + k + 0.18, y + h, y + h + 0.54, 0.05, 0.065, h < 1.5 ? '#d6cba3' : '#f3efe2')
    for (const k of [-1, 1]) c.bloque(v + k * 0.66 - 0.14, v + k * 0.66 + 0.14, y + 1, y + 3.52, 0, 0.13, PIEDRA)
    c.bloque(v - 0.52, v + 0.52, y + 3.25, y + 3.52, 0, 0.13, PIEDRA).bloque(v - 0.52, v + 0.52, y + 1, y + 1.25, 0, 0.13, PIEDRA).moldura(v - 1, v + 1, y + 3.78, 0.17, 0.26, 0, PIEDRA)
  }
  t.losa('liso', p, y + H - 0.75, '#b98a77', [rect(295.5, 138.5, 299.8, 143.5)])
  for (const q of lados(rect(295.5, 138.5, 299.8, 143.5), true)) { const k = t.lienzo('liso', q); k.bloque(0, k.largo, y - 0.5, y + H - 0.45, -0.3, 0, '#e5ddd0').bloque(k.largo / 2 - 0.6, k.largo / 2 + 0.6, y + 0.1, y + 2.4, 0, 0.05, '#7a5a40') }
  t.losa('liso', rect(295.5, 138.5, 299.8, 143.5), y + 0.1, '#a79b90')
}

export const OBRAS: Obra[] = [
  { id: 'hotel-gamma-belo', centro: [3031, -1889], haz: gamma },
  { id: 'corporativo-cinepolis', centro: [7663, 1412], haz: cinepolis },
  { id: 'auditorio-municipal', centro: [29, -1041], haz: auditorio },
  { id: 'acceso-zoologico', centro: [-322, -2047], haz: zoologico },
  { id: 'hospital-imss-charo', centro: [10415, 2450], haz: imss },
  { id: 'hospital-general-miguel-silva', centro: [9125, 3235], haz: hospitalCivil },
  { id: 'rectoria-utm', centro: [2956, 2640], haz: utm },
  { id: 'capilla-tres-marias', centro: [8777, 797], haz: capilla },
  { id: 'torre-palmas', centro: [2306, -2535], haz: palmas },
  { id: 'casona-aquiles-serdan-444', centro: [538, 131], haz: casaEsquina },
  { id: 'casa-primero-de-mayo', centro: [257, 518], haz: casaBalcones },
  { id: 'casa-guardapolvo-rojo', centro: [298, 143], haz: casaGuardapolvo },
]
