import * as THREE from 'three'
import { Uso } from '../cristal'
import { azar } from '../datos'
import type { Modelo } from '../modelo'
import { lados, type Punto } from '../palacios'
import { cuerpo, type Obra, type Taller } from './taller'

const rad = THREE.MathUtils.degToRad
type P3 = [x: number, y: number, z: number]
/** Caras sueltas con color propio que salen en una sola pieza: gradas, cascarones y techos alabeados. */
class Caras {
  private pos: number[] = []; private col: number[] = []; private tonos = new Map<string, number[]>()
  cuad(a: P3, b: P3, c: P3, d: P3, color: string) {
    let k = this.tonos.get(color)
    if (!k) this.tonos.set(color, k = new THREE.Color(color).toArray())
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    for (let i = 0; i < 6; i++) this.col.push(...k)
    return this
  }
  pon(m: Modelo) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    m.piezas.push(g)
  }
}
const forma = (p: Punto[]) => new THREE.Shape(p.map(q => new THREE.Vector2(...q)))
/** Barra entre dos puntos, en ejes de la escena. */
function barra(m: Modelo, a: P3, b: P3, r: number, color: string, n = 5, r1 = r) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q)
  const g = new THREE.CylinderGeometry(r1, r, l, n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).divideScalar(l)))
  m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}

/**
 * Estadio Venustiano Carranza, en ejes propios: x a lo largo de la cancha hacia el suroeste y z hacia el portón, al noroeste.
 * Planta medida en la foto aérea de la SCOP de 2026, ajustada al contorno de OSM.
 */
function carranza(t: Taller) {
  const m = t.muro, GRADA = '#a39c8e', SOMBRA = '#7f786c', CLARO = '#b5aea1', FONDO = '#6b665d', AMARILLO = '#dba93a', GRIS = '#4a4d52', TUBO = '#c3c7c9'
  const N = 144, FILAS = 12, en = (g: number, f: number, y: number): P3 => [Math.cos(rad(g)) * (90 + 17.5 * f), y, Math.sin(rad(g)) * (60.5 + 20.5 * f)]
  const alto = (f: number) => 1.3 + 7.3 * f ** 1.1, hueco = (g: number) => g > 308.5 && g < 322
  const BOCAS = [16, 47, 73, 107, 128, 163, 196, 232, 344], c = new Caras()
  // Pasto, pista y bardas interiores
  const pasto = new THREE.Shape(); pasto.absellipse(0, 0, 90, 60.5, 0, Math.PI * 2, false, 0)
  m.add(new THREE.ShapeGeometry(pasto, 40).rotateX(-Math.PI / 2), '#7d9d4b', 0, 0.14, 0)
  const ovalo = (r: number) => { const s = new THREE.Shape(); s.absarc(40, 0, r, -Math.PI / 2, Math.PI / 2, false); s.absarc(-41, 0, r, Math.PI / 2, Math.PI * 1.5, false); return s }
  const pista = ovalo(48.6), PISTA = '#8a4f44'
  pista.holes.push(ovalo(35.4))
  m.add(new THREE.ShapeGeometry(pista, 24).rotateX(-Math.PI / 2), PISTA, 0, 0.24, 0).caja(37, 9.8, 0, 0.23, 58.5, -43.7, PISTA)
  const media = forma([[-60, 8.5], [-54, 8.5], [-54, -9], [-60, -9], ...Array.from({ length: 21 }, (_, i) => { const a = 1.01 - i / 20 * 2.02; return [-41 - Math.cos(a) * 35.6, -Math.sin(a) * 35.6] as Punto })])
  m.add(new THREE.ShapeGeometry(media).rotateX(-Math.PI / 2), '#7d463c', 0, 0.2, 0)
  for (let k = 0; k <= 8; k++) {
    const r = 35.5 + k * 1.63, l = new Caras(), borde = Array.from({ length: 66 }, (_, i) => { const a = -Math.PI / 2 + (i % 33) / 32 * Math.PI, s = i < 33 ? 1 : -1; return [s * Math.cos(a), s * Math.sin(a), i < 33 ? 40 : -41] })
    borde.forEach(([x, z, o], i) => { const [u, w, q] = borde[(i + 1) % 66]; l.cuad([o + x * r, 0.29, z * r], [o + x * (r + 0.13), 0.29, z * (r + 0.13)], [q + u * (r + 0.13), 0.29, w * (r + 0.13)], [q + u * r, 0.29, w * r], '#ece5dc') })
    l.pon(m)
  }
  for (let i = 0; i < 12; i++) if (i % 2) m.caja(8.6, 61, 0.1, 0.18, -47.3 + i * 8.6, 0, '#718f42')
  const linea = (w: number, d: number, x: number, z: number) => m.caja(w, d, 0.1, 0.23, x, z, '#eef0ea')
  linea(0.2, 61, 0, 0)
  for (const s of [-1, 1]) {
    linea(103, 0.2, 0, s * 30.5); linea(0.2, 61, s * 51.5, 0); linea(0.2, 39, s * 35.5, 0); linea(0.2, 18, s * 46.2, 0)
    for (const k of [-1, 1]) { linea(16, 0.2, s * 43.5, k * 19.5); linea(5.3, 0.2, s * 48.8, k * 9); m.caja(0.12, 0.12, 0, 2.5, s * 51.6, k * 3.7, '#ffffff') }
    m.caja(0.12, 7.5, 2.4, 2.52, s * 51.6, 0, '#ffffff')
  }
  m.add(new THREE.RingGeometry(8.9, 9.1, 40).rotateX(-Math.PI / 2), '#eef0ea', 0, 0.23, 0)
  // Tribuna baja al frente de la techada: explanada, foso y tarimas
  m.caja(29, 7.5, 0, 0.2, -2, -56.2, '#c79a72').caja(3, 12, 0, 0.26, -2, -54, '#a8695a')
  // Graderío: huellas y peraltes por fila, revés escalonado y pretil
  for (let i = 0; i < N; i++) {
    const g = i * 2.5, h = g + 2.5, puerta = i === 35 || i === 36, boca = BOCAS.some(b => b >= g && b < h)
    if (hueco((g + h) / 2)) continue
    for (let s = 0; s < FILAS; s++) {
      const f0 = s / FILAS, f1 = (s + 1) / FILAS, y0 = s ? alto(f0) : -0.5, y1 = alto(f1)
      if (puerta && y1 < 5 || boca && s > 5 && s < 9) continue
      const blanca = s > 1 && s < 7 && (i > 36 && i < 43 || i > 31 && i < 35)
      c.cuad(en(g, f0, y0), en(h, f0, y0), en(h, f0, y1), en(g, f0, y1), SOMBRA).cuad(en(g, f0, y1), en(h, f0, y1), en(h, f1, y1), en(g, f1, y1), blanca ? '#dcdfdf' : s === 5 ? CLARO : GRADA)
    }
    for (let s = 2; s < FILAS; s += 2) {
      const f0 = s / FILAS, f1 = (s + 2) / FILAS, y0 = alto(f0) - 1, y1 = alto(f1) - 1
      if (puerta && y1 < 4 || boca && s > 5 && s < 9) continue
      c.cuad(en(g, f1, y0), en(h, f1, y0), en(h, f1, y1), en(g, f1, y1), SOMBRA).cuad(en(g, f0, y0), en(h, f0, y0), en(h, f1, y0), en(g, f1, y0), FONDO)
    }
    if (!puerta) c.cuad(en(g, 0.3, -2), en(h, 0.3, -2), en(h, 0.3, 2.6), en(g, 0.3, 2.6), '#565b5c')
    c.cuad(en(g, 1.006, 7.5), en(h, 1.006, 7.5), en(h, 1.006, 9.5), en(g, 1.006, 9.5), CLARO).cuad(en(g, 0.985, 9.5), en(h, 0.985, 9.5), en(h, 1.006, 9.5), en(g, 1.006, 9.5), '#c4bdb0').cuad(en(g, 0.985, 8.4), en(h, 0.985, 8.4), en(h, 0.985, 9.5), en(g, 0.985, 9.5), CLARO)
    c.cuad(en(g, 0.985, 7.5), en(h, 0.985, 7.5), en(h, 1.006, 7.5), en(g, 1.006, 7.5), FONDO)
    // Viga corrida a media altura
    c.cuad(en(g, 0.79, 3.3), en(h, 0.79, 3.3), en(h, 0.79, 3.9), en(g, 0.79, 3.9), CLARO)
    // Pasamanos del pasillo bajo
    if (!puerta) for (const y of [1.85, 2.4]) c.cuad(en(g, 0.004, y), en(h, 0.004, y), en(h, 0.004, y + 0.07), en(g, 0.004, y + 0.07), TUBO)
  }
  for (const g of [307.5, 322.5]) for (let s = 0; s < FILAS; s++) { const f0 = s / FILAS, f1 = (s + 1) / FILAS; c.cuad(en(g, f0, -1), en(g, f1, -1), en(g, f1, alto(f1)), en(g, f0, alto(f1)), CLARO) }
  c.pon(m)
  // Marcos: pata inclinada, trabe bajo la grada y punta que asoma sobre el pretil
  const marco = forma([[-4.6, -2], [-3.2, -2], [-4.5, 3.5], [0.15, 7.1], [0.15, 9.9], [-0.7, 9.9], [-0.9, 7.4], [-6, 5.1], [-12.5, 2.6], [-12.5, 1.5], [-6.7, 3.1]])
  for (let k = 0; k < 72; k++) {
    const g = 92.5 + k * 5, a = rad(g), q = Math.min(k, 71 - k)
    if (hueco((g + 360) % 360)) continue
    const [x, , z] = en(g, 1, 0), nx = Math.cos(a) / 107.5, nz = Math.sin(a) / 81
    m.add(new THREE.ExtrudeGeometry(marco, { depth: 0.75, bevelEnabled: false }).translate(0, 0, -0.375), q % 2 ? AMARILLO : GRIS, x, 0, z, Math.atan2(-nz, nx))
    m.caja(0.16, 0.16, 0, 2.4, ...[en(g, 0.004, 0)].map(p => [p[0], p[2]])[0] as [number, number], TUBO)
    // Asta sobre la punta de cada marco
    m.prisma(0.09, 4, 9.8, 15, x - nx * 28, z - nz * 28, '#d5d8d9', 0.05)
  }
  // Escaleras dobles por fuera de cada boca
  const rampa = forma([[1.4, 4.7], [1.4, 4.2], [9, -0.7], [9.7, -0.7], [9.7, -0.2]]), riel = forma([[1.4, 5.7], [9.7, 0.9], [9.7, 0.98], [1.4, 5.78]]), puntal = forma([[-0.35, 4.3], [0.35, 4.3], [1.9, -1], [1.3, -1]])
  for (const b of BOCAS) {
    const g = Math.floor(b / 2.5) * 2.5 + 1.25, a = rad(g), giro = Math.atan2(Math.cos(a) / 107.5, Math.sin(a) / 81), [x, , z] = en(g, 1, 0), ux = Math.cos(giro), uz = -Math.sin(giro), nx = Math.sin(giro), nz = Math.cos(giro)
    const pieza = (s: THREE.Shape, f: number, d: number, color: string, espejo: number, corre = 0) => m.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).scale(espejo, 1, 1), color, x + nx * f + ux * corre, 0, z + nz * f + uz * corre, giro)
    m.caja(3.2, 7.5, 4.25, 4.7, x - nx * 2.4, z - nz * 2.4, CLARO, giro)
    for (const e of [-1, 1]) {
      pieza(rampa, -0.6, 1.9, CLARO, e)
      for (const f of [-0.6, 1.24]) pieza(riel, f, 0.06, TUBO, e)
      pieza(puntal, 0.2, 0.4, CLARO, e, e * 0.2)
      for (const d of [3.4, 5.6, 7.8]) m.caja(0.07, 0.07, 4.7 - (d - 1.4) * 0.6, 5.7 - (d - 1.4) * 0.58, x + nx * 1.27 + ux * e * d, z + nz * 1.27 + uz * e * d, TUBO)
    }
    m.caja(2.9, 0.06, 5.6, 5.68, x + nx * 1.27, z + nz * 1.27, TUBO, giro)
  }
  // Techo de la tribuna: nueve cascarones enteros y medio en cada punta, más altos hacia la cancha
  const r = new Caras(), CASCO = '#b8b2a5', eje = (x: number, d: number): P3 => { const p = x / 52, a = p * 0.2, z = -65.5 + 7.5 * p * p; return [x * (1 + d * 0.0025) + Math.sin(a) * d, 0, z - Math.cos(a) * d] }
  const punta = (x: number, u: number, d: number): P3 => { const p = eje(x, d), w = Math.sin(u * Math.PI); return [p[0], 12.2 + (17.5 - d) * 0.15 + (1.3 + (17.5 - d) * 0.055) * w ** 0.8, p[2]] }
  for (let j = 0; j < 80; j++) {
    const a = -53 + j * 1.325, b = a + 1.325, u = (j + 4) % 8 / 8, v = u + 1 / 8
    for (const [d0, d1] of [[0, 8], [8, 17.5]]) r.cuad(punta(a, u, d0), punta(b, v, d0), punta(b, v, d1), punta(a, u, d1), CASCO)
    for (const d of [0, 17.5]) { const p = punta(a, u, d), q = punta(b, v, d); r.cuad([p[0], p[1] - 0.4, p[2]], [q[0], q[1] - 0.4, q[2]], q, p, '#c6c0b4') }
  }
  // Las puntas se cortan en la clave: queda a la vista un cartabón que engorda hacia la cancha
  for (const x of [-53, 53]) { const [a, b, c, d] = [punta(x, 0, 0), punta(x, 0, 17.5), punta(x, 0.5, 17.5), punta(x, 0.5, 0)]; r.cuad(a, b, c, d, '#a59e90') }
  r.pon(m)
  for (let s = 0; s < 10; s++) {
    const x = -47.7 + s * 10.6, p = eje(x, 12)
    m.caja(0.6, 1.5, 4, 12.8, p[0], p[2], CLARO, -(p[0] / 52) * 0.2)
    // Tubos claros que corren por el valle entre cascarón y cascarón
    for (const e of [-0.75, 0.75]) { const [a, b] = [punta(x + e, 0, 0.3), punta(x + e, 0, 17.2)]; barra(m, [a[0], a[1] + 1.05, a[2]], [b[0], b[1] + 0.9, b[2]], 0.12, '#dfe5e8', 4) }
  }
  // Portón, puente, aros olímpicos y pebetero
  m.caja(9.4, 3.2, 4.2, 4.9, 0, 66.2, '#80523f').caja(9.2, 0.07, 5.9, 5.98, 0, 64.7, TUBO)
  for (const e of [-1, 1]) m.caja(0.4, 18, -1, 5, e * 4.7, 71, CLARO).caja(4.3, 0.12, 0, 3.4, e * 2.25, 63.6, '#b9bdc6').caja(1, 0.8, 9.5, 10.5, e * 2.4, 80.6, '#efefec')
  m.caja(5.6, 1.2, 8.6, 10.1, 0, 78.4, '#efefec').prisma(1.7, 14, 10.1, 11, 0, 78, '#f4f4f1', 2)
  ;([['#c2412f', -3.1, 13.2], ['#1f7d57', -1.55, 11.8], ['#25272b', 0, 13.2], ['#e2a52b', 1.55, 11.8], ['#5aa7dc', 3.1, 13.2]] as const).forEach(([k, x, y], i) => m.add(new THREE.TorusGeometry(1.3, 0.19, 6, 22), k, x, y, 80.6 + (i % 2) * 0.12))
  // Letras del organismo sobre la grada, legibles desde la cancha
  const LETRAS: Record<string, number[][]> = { C: [[0, 0, 1, 5], [1, 0, 2, 1], [1, 4, 2, 1]], E: [[0, 0, 1, 5], [1, 0, 2, 1], [1, 2, 1.6, 1], [1, 4, 2, 1]], U: [[0, 0, 1, 5], [2, 0, 1, 5], [1, 0, 1, 1]], F: [[0, 0, 1, 5], [1, 2, 1.6, 1], [1, 4, 2, 1]], I: [[1, 0, 1, 5]], D: [[0, 0, 1, 5], [1, 0, 1.2, 1], [1, 4, 1.2, 1], [2, 0.8, 1, 3.4]] }
  ;[...'CECUFID'].forEach((k, i) => { for (const [x, y, w, h] of LETRAS[k]) m.caja(w * 0.42, 0.3, 6.6 + y * 0.32, 6.6 + (y + h) * 0.32, 5.9 - i * 1.75 - (x + w / 2) * 0.42, 73.4, '#b4b8ba') })
  // Explanada de colores frente al portón
  const suelo = (p: Punto[], k: string, y: number) => m.add(new THREE.ShapeGeometry(forma(p.map(([x, z]) => [x, -z]))).rotateX(-Math.PI / 2), k, 0, y, 0)
  suelo([[-14, 83], [14, 83], [30, 106], [-4, 112]], '#cbb39a', 0.1)
  suelo([[-5, 82], [5, 82], [17, 100], [5, 110], [-2, 96]], '#dba445', 0.15)
  suelo([[8, 84], [24, 88], [31, 104], [18, 98]], '#c3c8cc', 0.15)
}

/** Fresnos y eucaliptos del parque que rodea al estadio, puestos sobre la misma foto aérea y en sus mismos ejes. */
function arboleda(t: Taller) {
  const r = azar(61), giro = rad(312.1)
  ;([[133.7, -14.1], [135.3, 5.2], [123.4, 19.1], [126.8, -24.5], [121.9, 55.7], [108.5, 66.5], [89.8, 80.8], [76.8, 89.5], [58.4, 91.2], [42.8, -100.0], [60.5, -98.7], [12.2, -105.3], [26.0, -95.3], [75.5, -83.5], [-89.1, -83.8], [-106.5, -76.0], [-41.4, -108.0], [-62.6, -92.0], [-150.8, -35.3], [-136.2, -40.5], [-121.5, -24.0], [-149.1, -17.0], [-133.5, -9.3], [-122.7, 15.4], [-131.6, 26.2], [-116.0, 33.9], [-174.3, 41.1], [-105.1, 46.9], [-77.6, 71.9], [-71.2, 88.9], [-156.1, 35.7], [-166.0, -15.9]] as Punto[]).forEach(([x, z]) => {
    // De ejes propios a metros locales, para apoyar cada tronco en su suelo
    const e = 2540 - x * Math.cos(giro) + z * Math.sin(giro), n = -233.7 + x * Math.sin(giro) + z * Math.cos(giro), h = 8 + r() * 6
    t.arbol(e, n, h)
  })
}

const dentro = (r: Punto[], x: number, y: number) => r.reduce((si, [a, b], i) => { const [c, d] = r[(i + r.length - 1) % r.length]; return b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a ? !si : si }, false)
/** Equipos de aire repartidos en una azotea, lejos de las orillas y de lo que se encima. */
function equipos(m: Modelo, azotea: Punto[], y: number, paso: number, semilla: number, libre: (x: number, n: number) => boolean = () => true) {
  const r = azar(semilla), xs = azotea.map(p => p[0]), ns = azotea.map(p => p[1])
  for (let x = Math.min(...xs) + 3; x < Math.max(...xs); x += paso) for (let n = Math.min(...ns) + 3; n < Math.max(...ns); n += paso) {
    const u = x + r() * paso * 0.4, v = n + r() * paso * 0.4, k = r(), g = k > 0.5 ? 0.5 : 0.5 + Math.PI / 2
    if (k < 0.4 || !libre(u, v) || ![[-3, -3], [3, -3], [3, 3], [-3, 3]].every(d => dentro(azotea, u + d[0], v + d[1]))) continue
    m.caja(3, 1.9, y - 0.3, y + 1.5, u, -v, k > 0.7 ? '#d9d7d0' : '#a5aaab', g).caja(2.2, 1.3, y + 1.5, y + 1.65, u, -v, '#5d6263', g)
    if (k > 0.8) m.caja(3.4, 0.5, y - 0.3, y + 0.55, u, -v + 1.9, '#c3c6c6', g)
  }
}
/** Autos sencillos en fila sobre un estacionamiento de azotea. */
function autos(m: Modelo, desde: Punto, hasta: Punto, y: number, giro: number, r: () => number, lleno = 0.6) {
  const L = Math.hypot(hasta[0] - desde[0], hasta[1] - desde[1]), n = Math.floor(L / 2.7)
  for (let i = 0; i < n; i++) if (r() < lleno) {
    const u = (i + 0.5) / n, x = desde[0] + (hasta[0] - desde[0]) * u, z = -(desde[1] + (hasta[1] - desde[1]) * u)
    m.caja(1.6, 3.5, y, y + 0.25, x, z, '#1c1e20', giro).caja(1.75, 4.2, y + 0.25, y + 0.95, x, z, ['#e8e8e6', '#e8e8e6', '#b9bdc0', '#33363a', '#8f2f2b', '#5b6b7c'][Math.floor(r() * 6)], giro).caja(1.55, 2.2, y + 0.95, y + 1.45, x, z, '#3c454b', giro)
  }
}

/**
 * Espacio Las Américas. Contorno de OSM y alturas de Open Buildings; los cuerpos de adentro se midieron
 * sobre las fotos de dron del propio centro comercial.
 */
function americas(t: Taller) {
  const m = t.muro, B = 8.5, r = azar(5), HUESO = '#e4e0da', BLANCO = '#f0eee9', PANEL = '#dcdadb', TERRA = '#7f4a40', CREMA = '#e0d8ca', OSCURO = '#3f535d'
  const alza = (x: number, n: number, y: number): P3 => [x, B + y, -n]
  const SEARS: Punto[] = [[3484, -1353], [3477.1, -1377.2], [3476.3, -1390.3], [3479, -1409], [3487, -1421.5], [3499, -1432], [3572, -1386], [3549, -1338.5]]
  const LIVER: Punto[] = [[3501.9, -1511.7], [3495.7, -1515], [3497.2, -1533.5], [3503.1, -1554.7], [3518.2, -1574.8], [3541, -1590.2], [3596, -1551], [3551, -1483]]
  const SURESTE: Punto[] = [[3541, -1590.2], [3579, -1598], [3608, -1598], [3624, -1597.8], [3640, -1590], [3636, -1583], [3611, -1578.4], [3595, -1551.5]]
  const ZIGZAG: Punto[] = [[3499, -1432], [3498.9, -1438.9], [3491.9, -1442.7], [3497.9, -1452.6], [3489.3, -1457.4], [3500.3, -1474.3], [3490.9, -1479.2], [3498, -1491], [3492.1, -1494.6], [3502, -1511.7], [3551, -1483], [3524, -1416.5]]
  const FONDO: Punto[] = [[3572, -1386], [3584, -1400], [3593.1, -1411], [3642, -1535.7], [3640, -1556], [3622, -1519], [3593, -1474], [3549, -1400.5]]
  const SUR: Punto[] = [[3640, -1590], [3661.9, -1611.1], [3732.3, -1621.9], [3734.3, -1619], [3756.9, -1618.2], [3768.9, -1614.2], [3780.6, -1607], [3789.9, -1568.4], [3781.2, -1531.5], [3722.5, -1552.2], [3645.2, -1543.8], [3642, -1535.7], [3640, -1556]]
  // Sears y cine: caja de paneles blancos en bandas, con la proa del noroeste volada sobre columnas
  cuerpo(t, SEARS, { y0: B, y1: B + 24, color: PANEL, clase: 'muro', techo: CREMA, pretil: 1.4 }, lados(SEARS).flatMap(([p, q], i) => p === SEARS[0] || q === SEARS[0] ? [i] : []))
  for (const l of lados(SEARS)) {
    const f = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = f.largo, sale = l[0] === SEARS[0], llega = l[1] === SEARS[0]
    if (sale || llega) {
      const vano = Math.min(L, 21), [a0, a1] = sale ? [0, vano] : [L - vano, L], [c0, c1] = sale ? [vano, L] : [0, L - vano]
      f.bloque(c0, c1, B - 3, B + 25.4, -0.4, 0, PANEL).bloque(a0, a1, B + 16.6, B + 25.4, -0.4, 0, PANEL).bloque(a0, a1, B + 5.6, B + 11, -0.4, 0, PANEL)
      f.bloque(a0, a1, B + 5.2, B + 5.6, -9, 0, '#c9c6c4').bloque(a0, a1, B + 10.8, B + 11, -2, 0, PANEL)
      v.bloque(a0, a1, B - 1, B + 5.4, -9, -8.8, OSCURO).bloque(a0, a1, B + 11, B + 16.6, -1.8, -1.6, '#5f757c')
      for (let k = 1; k < 6; k++) f.bloque(a0 + (a1 - a0) * k / 6 - 0.08, a0 + (a1 - a0) * k / 6 + 0.08, B + 11, B + 16.6, -1.6, -1.45, BLANCO)
      for (const k of [0.18, 0.62]) f.pon(new THREE.CylinderGeometry(0.75, 0.75, 7, 12), BLANCO, sale ? a0 + vano * k : a1 - vano * k, B + 2, -1.6)
    }
    if (l[0][0] < 3499.5 || l[1][0] < 3499.5 || sale || llega) for (let y = B + 7.2; y < B + 24.5; y += 1.6) if (!(sale || llega) || y < B + 10 || y > B + 17) f.bloque(0, L, y, y + 0.1, 0, 0.05, '#b5b3b4')
  }
  // El muro curvo sigue de largo como una hoja sobre el patio de máquinas
  const hoja = t.lienzo('muro', [[3479, -1409], [3487, -1421.5]]); hoja.bloque(0, hoja.largo, B + 25.4, B + 26.6, -0.35, 0, PANEL)
  const hoja2 = t.lienzo('muro', [[3487, -1421.5], [3499, -1432]]); hoja2.bloque(0, hoja2.largo + 0.4, B + 25.4, B + 27.4, -0.35, 0, PANEL).bloque(3, 10, B + 0.2, B + 9, 0, 0.12, '#8d979b')
  for (let k = 0; k < 7; k++) hoja2.bloque(3, 10, B + 0.8 + k * 1.2, B + 1 + k * 1.2, 0.12, 0.22, PANEL)
  // Lámina de la azotea: hileras y lomo central
  const giroS = Math.atan2(46, 73), cs = Math.cos(giroS), ss = Math.sin(giroS)
  for (let k = 0; k < 17; k++) {
    const d = -36 + k * 4.6, cx = 3524 - ss * d, cn = -1386 + cs * d
    let a = -60, b = 60
    while (a < b && !dentro(SEARS, cx + cs * a, cn + ss * a)) a += 1.5
    while (b > a && !dentro(SEARS, cx + cs * b, cn + ss * b)) b -= 1.5
    if (b - a > 8) m.caja(b - a - 3, 0.28, B + 24, B + 24.13, cx + cs * (a + b) / 2, -(cn + ss * (a + b) / 2), k % 4 === 1 ? '#a4675a' : '#b9ada0', giroS)
  }
  m.caja(34, 21, B + 24, B + 25.3, 3541, 1383, CREMA, giroS).caja(34.4, 0.4, B + 24, B + 26, 3541 - ss * 10.6, 1383 - cs * 10.6 * -1, BLANCO, giroS)
  m.caja(17, 14, B + 24.05, B + 24.2, 3503, 1418, '#8d8c88', giroS)
  equipos(m, SEARS, B + 24.1, 11, 31)
  // Cuerpo en zigzag hacia Enrique Ramírez
  cuerpo(t, ZIGZAG, { y0: B, y1: B + 17, color: HUESO, clase: 'muro', techo: TERRA, pretil: 1.1 })
  cuerpo(t, [[3516, -1426], [3503, -1434], [3517.5, -1457], [3533, -1448]], { y0: B + 17, y1: B + 21.6, color: BLANCO, clase: 'muro', techo: TERRA, pretil: 0.5 })
  cuerpo(t, [[3515, -1480], [3494.5, -1493.5], [3503, -1508], [3526, -1494.5]], { y0: B + 17, y1: B + 20, color: BLANCO, clase: 'muro', techo: '#d5d3cd', pretil: 0.3 })
  for (let k = 0; k < 4; k++) m.caja(2.2, 2.2, B + 17, B + 19.2, 3503 + k * 3, 1470 - k * 1.8, '#b6bbbd', 0.5)
  for (const l of lados(ZIGZAG)) if (l[0][0] < 3502.5 && l[1][0] < 3502.5) {
    const f = t.lienzo('muro', l)
    if (f.largo > 14) f.bloque(1.5, f.largo - 1, B - 0.5, B + 0.9, 0.3, 2, '#7d8a45').bloque(1.4, f.largo - 0.9, B - 0.5, B + 0.55, 0.2, 2.15, '#cfc9bf')
  }
  // Tienda curva de la esquina, con su torre de damero
  cuerpo(t, LIVER, { y0: B, y1: B + 22.6, color: '#ddd8d1', clase: 'muro', techo: BLANCO, pretil: 2.4 })
  equipos(m, LIVER, B + 22.65, 8.5, 77)
  for (const [x, n, w, d, h] of [[3541, -1535, 24, 9, 3.2], [3530, -1552, 16, 7, 2.6], [3565, -1538, 14, 11, 2.8], [3538, -1515, 10, 14, 3.6]]) m.caja(w, d, B + 22.6, B + 22.6 + h, x, -n, h === 2.8 ? '#e2d9c3' : BLANCO, 0.6)
  const DAM: [Punto, Punto] = [[3503.2, -1554.6], [3517.6, -1574.6]], d = t.lienzo('muro', DAM), dv = t.lienzo('vidrio', DAM), DL = d.largo, LADRILLO = '#84402f', CUADRO = '#96583f'
  d.bloque(0, DL, B + 5.6, B + 29.6, -1.5, 0.9, LADRILLO).bloque(0.3, DL - 0.3, B + 4.9, B + 5.6, -1.2, 2.6, '#4a4443')
  dv.bloque(1, DL - 1, B - 1, B + 4.9, 0.2, 0.4, OSCURO)
  for (let k = 0; k <= 7; k++) d.bloque(1 + k * (DL - 2) / 7 - 0.12, 1 + k * (DL - 2) / 7 + 0.12, B, B + 4.9, 0.4, 0.6, BLANCO)
  // Cuadros claros de la foto: columna, fila desde arriba y cuántos seguidos
  for (const [i, j, n] of [[7, 0, 2], [8, 1, 2], [3, 1, 2], [2, 2, 1], [4, 2, 2], [6, 3, 2], [5, 4, 1], [7, 4, 2], [2, 5, 2], [1, 6, 1], [3, 6, 2], [7, 6, 2], [6, 7, 1], [8, 7, 2], [1, 8, 2], [0, 9, 1], [2, 9, 2], [6, 9, 2], [5, 10, 1], [7, 10, 2], [3, 11, 2], [2, 12, 1], [4, 12, 2], [7, 12, 2], [6, 13, 1], [8, 13, 1], [3, 14, 2], [2, 15, 1], [4, 15, 2]])
    d.bloque(i * DL / 10, (i + n) * DL / 10, B + 29.6 - (j + 1) * 1.5, B + 29.6 - j * 1.5, 0.9, 0.95, CUADRO)
  // El mismo ladrillo sigue hacia el norte, asomado por detrás del muro curvo
  const zaga = t.lienzo('muro', [[3502, -1536.5], [3503.9, -1554.7]]), ZL = zaga.largo
  zaga.bloque(0, ZL, B + 22.6, B + 29.6, -1.5, 0, LADRILLO)
  for (const [a, y, n] of [[1, 4.4, 2], [2, 2.9, 2], [4, 5.4, 1], [5, 3.9, 2]]) zaga.bloque(a * ZL / 7.5, (a + n) * ZL / 7.5, B + 22.6 + y, B + 24.1 + y, 0, 0.05, CUADRO)
  for (let k = 0; k < 3; k++) d.bloque(2 - k, DL - 2 + k, B - 1, B + 0.75 - k * 0.25, 0.9, 5.4 - (2 - k) * 1.1, '#b5aea6')
  for (const e of [-9, DL + 0.5]) d.bloque(e, e + 8.5, B - 1, B + 1.1, 2, 2.5, '#a4553f').bloque(e, e + 8.5, B + 0.6, B + 1.3, 0.7, 2, '#7f8f3f')
  // Aparador bajo a la derecha de la puerta y salida de autos a la izquierda
  const VL: [Punto, Punto] = [[3519.5, -1575.8], [3541, -1590.2]], ap = t.lienzo('vidrio', VL); ap.bloque(1, ap.largo, B + 0.4, B + 4.4, 0, 0.1, '#7f9a97'); t.lienzo('muro', VL).bloque(0.8, ap.largo, B + 4.4, B + 4.8, 0, 0.5, BLANCO)
  t.lienzo('muro', [[3495.7, -1515], [3497.2, -1533.5]]).bloque(2.5, 13, B - 0.5, B + 4.6, 0, 0.08, '#4a4f53')
  // Azotea terracota del sureste con su patio de máquinas y muro bajo hacia Camelinas
  cuerpo(t, SURESTE, { y0: B, y1: B + 17.4, color: BLANCO, clase: 'muro', techo: TERRA, pretil: 1.4 })
  const alto = t.lienzo('muro', [[3541, -1590.2], [3579, -1598]]); alto.bloque(0, alto.largo, B + 18.8, B + 25, -0.4, 0, '#ddd8d1')
  m.caja(30, 9, B + 17.45, B + 17.6, 3563, 1588, '#a9a7a3', -0.2)
  for (let k = 0; k < 8; k++) m.caja(2, 2, B + 17.5, B + 19.6, 3553 + k * 3.4, 1586.5 + k * 0.7 + (k % 2) * 3, '#b9bec0')
  for (const [p, q] of [[[3579, -1598], [3608, -1598]], [[3608, -1598], [3624, -1597.8]]] as [Punto, Punto][]) {
    const f = t.lienzo('muro', [p, q]), v = t.lienzo('vidrio', [p, q]), n = Math.round(f.largo / 5)
    v.bloque(0.4, f.largo - 0.4, B, B + 4.6, 0, 0.1, OSCURO)
    f.bloque(0, f.largo, B + 4.6, B + 5, 0, 1.6, TERRA)
    for (let k = 0; k <= n; k++) f.bloque(k * f.largo / n - 0.25, k * f.largo / n + 0.25, B, B + 4.6, 0, 0.35, BLANCO)
    for (let k = 0; k < n; k++) f.bloque((k + 0.5) * f.largo / n - 0.3, (k + 0.5) * f.largo / n + 0.3, B + 9, B + 10.6, 0, 0.06, '#6e7a80')
  }
  // Respaldo entre el paseo y el estacionamiento
  cuerpo(t, FONDO, { y0: B, y1: B + 15.6, color: BLANCO, clase: 'muro', techo: TERRA, pretil: 0.9 })
  cuerpo(t, [[3602, -1441], [3589, -1446], [3600, -1468], [3614, -1470]], { y0: B + 15.6, y1: B + 18.4, color: BLANCO, clase: 'muro', techo: '#b7bca4', pretil: 0.5 })
  equipos(m, FONDO, B + 15.65, 6.5, 12, (x, n) => !(x > 3586 && x < 3616 && n < -1438 && n > -1472))
  // Cubiertas terracota colgadas del paseo: tres tramos escalonados y la del ala sur
  const colgada = (O0: Punto, E0: Punto, O1: Punto, E1: Punto, y0: number, y1: number, s0: number, s1: number, piso: number) => {
    const c = new Caras(), v = new Caras(), NV = 14, NU = 8, P = (u: number, w: number): P3 => { const f = (2 * w - 1) ** 2 * (s0 + (s1 - s0) * u), x0 = O0[0] + (E0[0] - O0[0]) * w, n0 = O0[1] + (E0[1] - O0[1]) * w, x1 = O1[0] + (E1[0] - O1[0]) * w, n1 = O1[1] + (E1[1] - O1[1]) * w; return alza(x0 + (x1 - x0) * u, n0 + (n1 - n0) * u, y0 + (y1 - y0) * u + f) }
    const baja = (p: P3, y: number): P3 => [p[0], y, p[2]], cae = (p: P3, h: number): P3 => [p[0], p[1] - h, p[2]]
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) c.cuad(P(i / NU, j / NV), P((i + 1) / NU, j / NV), P((i + 1) / NU, (j + 1) / NV), P(i / NU, (j + 1) / NV), TERRA)
    // Testeros vidriados bajo un canto blanco, y costados blancos
    for (const u of [0, 1]) for (let j = 0; j < NV; j++) { const a = P(u, j / NV), b = P(u, (j + 1) / NV); c.cuad(cae(a, 0.7), cae(b, 0.7), b, a, BLANCO); v.cuad(baja(a, B + piso), baja(b, B + piso), cae(b, 0.7), cae(a, 0.7), '#5d7178') }
    for (const w of [0, 1]) for (let i = 0; i < NU; i++) { const a = P(i / NU, w), b = P((i + 1) / NU, w); c.cuad(baja(a, B + piso), baja(b, B + piso), b, a, BLANCO) }
    c.pon(m); v.pon(t.vidrio)
  }
  colgada([3524.4, -1416.7], [3549.4, -1400.9], [3552, -1484.2], [3593, -1474], 20, 21, 0.4, 2.2, 15.4)
  colgada([3552.4, -1484.8], [3593.4, -1474.6], [3578, -1523.5], [3610, -1500.5], 23.2, 21.8, 2.6, 2.2, 15.4)
  colgada([3578.4, -1524.1], [3610.4, -1501.1], [3610, -1578], [3640, -1556], 20.6, 17.6, 2.4, 1.8, 15)
  colgada([3636, -1586.5], [3643.5, -1557], [3727, -1593], [3734, -1562], 17.2, 13.8, 2.4, 2.6, 12.8)
  cuerpo(t, [[3611, -1578.4], [3636, -1583], [3636.5, -1586.5], [3644, -1557], [3640, -1556]], { y0: B + 12, y1: B + 16, color: BLANCO, clase: 'muro', techo: TERRA, pretil: 0.2 })
  // Linternilla elíptica con tapa blanca ladeada
  const E = [3629, -1571], elipse = (a: number, k: number, y: number, sube = 0): P3 => { const u = Math.cos(a) * 14 * k, w = Math.sin(a) * 10.5 * k; return alza(E[0] + u * 0.8 + w * 0.6, E[1] - u * 0.6 + w * 0.8, y + sube * w / 10.5) }, lin = new Caras(), lv = new Caras()
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20, b = a + Math.PI / 20
    lv.cuad(elipse(a, 0.92, 15), elipse(b, 0.92, 15), elipse(b, 0.92, 21, 1.6), elipse(a, 0.92, 21, 1.6), '#8fa3a6')
    lin.cuad(elipse(a, 1, 20.9, 1.7), elipse(b, 1, 20.9, 1.7), elipse(b, 1, 21.8, 1.7), elipse(a, 1, 21.8, 1.7), BLANCO).cuad(elipse(a, 1, 21.8, 1.7), elipse(b, 1, 21.8, 1.7), elipse(b, 0, 22.3, 0), elipse(a, 0, 22.3, 0), '#e9e6de').cuad(elipse(a, 1, 20.9, 1.7), elipse(b, 1, 20.9, 1.7), elipse(b, 0.9, 20.9, 1.7), elipse(a, 0.9, 20.9, 1.7), BLANCO)
    if (i % 2 === 0) barra(m, elipse(a, 0.94, 15), elipse(a, 0.94, 21, 1.6), 0.14, BLANCO, 4)
    for (const y of [16.8, 18.8]) lin.cuad(elipse(a, 0.935, y), elipse(b, 0.935, y), elipse(b, 0.935, y + 0.2), elipse(a, 0.935, y + 0.2), BLANCO)
  }
  lin.pon(m); lv.pon(t.vidrio)
  // Ala sur: locales tras columnas, terraza volada y velas
  cuerpo(t, SUR, { y0: B, y1: B + 12.6, color: BLANCO, clase: 'muro', techo: TERRA, pretil: 0.7 })
  const franja: Punto[] = [[3664, -1610], [3732, -1620.6], [3727.4, -1594.4], [3650, -1589]]; t.losa('muro', franja, B + 12.75, '#d9d8d3')
  equipos(m, franja, B + 12.8, 5.5, 8)
  for (let k = 0; k < 5; k++) m.caja(1.9, 11, B + 12.7, B + 13.5, 3752 + k * 4.2, 1575 + k * 1.1, '#4d5257', -0.25)
  equipos(m, [[3738, -1534], [3780, -1533], [3788, -1568], [3776, -1606], [3738, -1615]], B + 12.7, 9, 4, (x, n) => !(x > 3746 && x < 3776 && n < -1566 && n > -1588))
  const frente: Punto[] = [[3640, -1590], [3661.9, -1611.1], [3732.3, -1621.9], [3734.3, -1619], [3756.9, -1618.2], [3768.9, -1614.2], [3780.6, -1607]]
  for (let i = 1; i < frente.length; i++) {
    const l: [Punto, Punto] = [frente[i - 1], frente[i]], f = t.lienzo('muro', l), v = t.lienzo('vidrio', l), n = Math.max(1, Math.round(f.largo / 6))
    if (f.largo < 5) continue
    v.bloque(0.3, f.largo - 0.3, B, B + 6.4, 0, 0.12, OSCURO).bloque(0.6, f.largo - 0.6, B + 8.4, B + 11.2, 0, 0.1, '#51666f')
    f.bloque(0, f.largo, B + 6.4, B + 7.2, 0, 0.3, '#cdbda6')
    for (let k = 0; k < n; k++) f.bloque((k + 0.5) * f.largo / n - 1.7, (k + 0.5) * f.largo / n + 1.7, B + 4.4, B + 6.2, 0.1, 0.25, ['#d8c39c', '#e8e4dc', '#c9b08a'][k % 3])
  }
  const TERRAZA: Punto[] = [[3640.4, -1590.6], [3641, -1598], [3645.5, -1606.4], [3653.5, -1612.6], [3663, -1615.4], [3700, -1621], [3733, -1626], [3732.8, -1622.2], [3661.9, -1611.4]], orilla = TERRAZA.slice(0, 7)
  t.losa('muro', TERRAZA, B + 8.1, '#cfc9bf').losa('muro', TERRAZA, B + 7, '#e8d9b8')
  for (let i = 1; i < orilla.length; i++) {
    const l: [Punto, Punto] = [orilla[i - 1], orilla[i]], f = t.lienzo('muro', l), n = Math.max(1, Math.round(f.largo / 7.5))
    f.bloque(-0.05, f.largo + 0.05, B + 7, B + 8.25, -0.3, 0.15, '#eae6de')
    t.lienzo('vidrio', l).bloque(0, f.largo, B + 8.25, B + 9.25, -0.2, -0.14, '#7d99a6')
    f.bloque(0, f.largo, B + 9.25, B + 9.35, -0.22, -0.12, '#8d8f90')
    for (let k = i > 1 && i < 5 ? 1 : 0; k <= n; k++) f.pon(new THREE.CylinderGeometry(0.42, 0.42, 8.5, 12), '#efe9dc', k * f.largo / n, B + 2.9, -1.2)
    if (i > 4) for (let k = 0; k < n; k++) f.pon(new THREE.ConeGeometry(1.5, 0.6, 4), '#55453d', (k + 0.5) * f.largo / n, B + 10.9, -2).bloque((k + 0.5) * f.largo / n - 0.04, (k + 0.5) * f.largo / n + 0.04, B + 8.1, B + 10.8, -2.04, -1.96, '#d8d8d4')
  }
  // Cinco paños tensados: la punta de cada unión sube al mástil que se inclina hacia la avenida
  const VA: [Punto, Punto] = [[3664, -1610], [3732, -1620.4]], vl = t.lienzo('muro', VA), L = vl.largo, NM = 5, vela = new Caras()
  const V = (s: number, u: number): P3 => { const c = 1 - Math.sin(Math.PI * ((s * NM) % 1)), [x, z] = vl.en(s * L, -13 + u * (17.5 + c * 4)); return [x, B + 14.6 + (c ** 2.2 * 6.6 + 0.9) * u ** 1.5 + c ** 2.2 * 0.9 * (1 - u), z] }
  for (let i = 0; i < NM * 10; i++) for (let j = 0; j < 8; j++) { const a = i / 50, b = (i + 1) / 50 - (i % 10 === 9 ? 1e-6 : 0); vela.cuad(V(a, j / 8), V(a, (j + 1) / 8), V(b, (j + 1) / 8), V(b, j / 8), '#f7f5ef') }
  vela.pon(m)
  for (let i = 0; i <= NM; i++) {
    const s = i * L / NM, [px, pz] = vl.en(s, 0.6), [qx, qz] = vl.en(s, 8.9), [bx, bz] = vl.en(s, 5.6)
    barra(m, [px, B + 9.5, pz], [qx, B + 22.6, qz], 0.26, BLANCO, 7, 0.16); barra(m, [px, B + 10, pz], [bx, B + 10.6, bz], 0.13, BLANCO); barra(m, [bx, B + 10.6, bz], [qx, B + 22.2, qz], 0.05, '#c9cccc', 4)
    const [rx, rz] = vl.en(s, -13); m.prisma(0.16, 6, B + 12.6, B + 15.6, rx, rz, BLANCO)
  }
  t.lienzo('vidrio', VA).bloque(0, L, B + 12.6, B + 14.6, -13.1, -12.9, '#46607a'); vl.bloque(0, L, B + 14.5, B + 14.9, -13.3, -12.7, BLANCO)

  // Estacionamiento de azotea verde, con la rampa abierta en medio
  const VERDE = '#87946a', BLANQ = '#e6e4df', fosa: Punto[] = [[3617, -1443], [3648, -1440], [3681, -1527], [3650, -1530]]
  const PK: Punto[] = [[3549, -1338.5], [3556.4, -1337.8], [3569.9, -1352], [3634.6, -1325.6], [3674.5, -1426.7], [3656, -1432.6], [3696.6, -1539.4], [3725.4, -1543.2], [3803.1, -1512.7], [3806.3, -1521], [3805.5, -1585.9], [3806.6, -1606.4], [3780.6, -1607], [3789.9, -1568.4], [3781.2, -1531.5], [3722.5, -1552.2], [3645.2, -1543.8], [3593.1, -1411], [3584, -1400], [3572, -1386]]
  const PB: Punto[] = [[3806.3, -1521], [3835.5, -1509.4], [3860.2, -1576.2], [3830.4, -1587], [3825.3, -1577.2], [3805.8, -1577.8]]
  const plancha = (contorno: Punto[], y: number, patios: Punto[][] = []) => {
    t.losa('muro', contorno, B + y, VERDE, patios)
    for (const l of [...lados(contorno), ...patios.flatMap(p => lados(p, true))]) {
      const f = t.lienzo('muro', l), Lf = f.largo, n = Math.max(1, Math.round(Lf / 9))
      const junto = [l[0], l[1]].every(p => dentro([[3540, -1384], [3572, -1384.5], [3600, -1410], [3650, -1545], [3722, -1553.5], [3784, -1533], [3793, -1568], [3782, -1609], [3640, -1600]], p[0], p[1]))
      f.bloque(0, Lf, B + y - 1.2, B + y + 1.05, -0.3, 0, BLANQ)
      if (junto) continue
      t.lienzo('muro', l).bloque(0, Lf, B - 3, B + y - 1.2, -4, -3.6, '#5b5d5c')
      for (let p = 0; p < y - 2; p += 3.2) f.bloque(0, Lf, B + p - (p ? 0.35 : 3), B + p + 1.05, -0.3, 0, BLANQ).bloque(0, Lf, B + p + 1.4, B + p + 1.5, -0.2, -0.1, '#b9bbb9')
      for (let k = 0; k <= n; k++) f.bloque(k * Lf / n - 0.3, k * Lf / n + 0.3, B - 3, B + y, -0.7, -0.05, '#d2d0ca')
      if (Lf > 40) for (const k of [0.35, 0.8]) f.bloque(k * Lf, k * Lf + 6, B + 3.2, B + y - 0.4, 0, 0.18, '#a4513f')
    }
  }
  plancha(PK, 11.8, [fosa]); plancha(PB, 8)
  t.losa('muro', fosa, B + 7.2, '#a29c90')
  const raya = (a: Punto, b: Punto, y: number, w = 0.16, k = '#e9e6d6') => m.caja(Math.hypot(b[0] - a[0], b[1] - a[1]), w, B + y, B + y + 0.05, (a[0] + b[0]) / 2, -(a[1] + b[1]) / 2, k, Math.atan2(b[1] - a[1], b[0] - a[0]))
  // Ejes del lote norte: `s` a lo largo hacia el sureste y `w` a lo ancho
  const N0 = (s: number, w: number): Punto => [3634.6 + 0.367 * s - 0.93 * w, -1325.6 - 0.93 * s - 0.367 * w], giroN = Math.atan2(-0.93, 0.367)
  for (const w of [3, 19, 37, 55]) {
    const largo = w > 50 ? 62 : 88
    raya(N0(6, w), N0(largo, w), 11.85, 0.5, '#efe9dc')
    for (let s = 8; s < largo - 2; s += 2.8) { const lado = w === 3 ? [5] : [-5, 5]; for (const e of lado) raya(N0(s, w), N0(s, w + e), 11.84, 0.12, '#dcd8a8') }
    for (const e of w === 3 ? [2.6] : [-2.7, 2.7]) autos(m, N0(8, w + e), N0(largo - 3, w + e), B + 11.85, giroN, r, w > 30 ? 0.22 : 0.5)
  }
  const [ax, an] = N0(34, 46)
  m.add(new THREE.RingGeometry(6.6, 7.1, 36).rotateX(-Math.PI / 2), '#f2f0e8', ax, B + 11.93, -an).add(new THREE.RingGeometry(3.4, 3.9, 3).rotateX(-Math.PI / 2), '#f2f0e8', ax, B + 11.93, -an, 0.5)
  const O0 = (s: number): Punto => [3652 + 0.355 * s, -1441 - 0.935 * s]
  for (let s = 0; s < 88; s += 2.8) raya(O0(s), [O0(s)[0] + 4.7, O0(s)[1] + 1.8], 11.84, 0.12, '#dcd8a8')
  autos(m, [3654.6, -1442], [3685, -1522], B + 11.85, giroN, r, 0.4)
  for (const [x, n] of [[3658, -1428], [3700, -1546], [3611, -1440], [3796, -1530]]) for (const e of [-1.6, 1.6]) m.prisma(0.6, 8, B + 11.8, B + 12.5, x + e, -n, '#6b3f34', 0.75).add(new THREE.IcosahedronGeometry(0.95, 1), '#5e7d3c', x + e, B + 13.3, -n)
  for (const [x, n] of [[3622, -1350], [3640, -1392], [3600, -1375], [3668, -1460], [3684, -1510], [3745, -1541]]) m.prisma(0.1, 6, B + 11.8, B + 18.5, x, -n, '#d9dad8').caja(1.6, 0.35, B + 18.4, B + 18.55, x, -n, '#c9cbca')
  t.aparte(3655, -1549.5, 40, u => { u.muro.caja(16, 11, -1, 4.6, 0, 0, BLANCO).caja(17.5, 12.5, 4.6, 5, 0, 0, '#f3f1ec') }, B + 11.8)

  // Tótem doble de la esquina, sin marcas
  t.aparte(3526, -1597.5, 215, u => {
    u.muro.prisma(0.45, 10, -1, 21, 0, 0, '#2e4f9e').caja(6.2, 1.1, 5, 13.4, 0, 0, '#2c4c9c').caja(5.2, 1.2, 6, 11.4, 0, 0, '#dfe4ee').caja(6.4, 0.9, 15.4, 20.6, 0, 0, '#23263f')
    for (let k = 0; k < 6; k++) u.muro.caja(4.9, 1.26, 6.3 + k * 0.84, 6.9 + k * 0.84, 0, 0, '#3b5cab')
  })
}

/**
 * Estacionamiento de Escala Morelia: tres niveles abiertos, azotea verde y rampa curva color crema hacia el lote.
 * El contorno es el de OSM hasta donde empieza la plaza; los niveles salen de la foto aérea y del ráster de alturas.
 */
function escala(t: Taller) {
  const m = t.muro, r = azar(83), B = 9.6, NIVEL = [B + 3, B + 5.85, B + 8.7], D = NIVEL[2], CREMA = '#cfc0a0', TERRA = '#8f5a38', LOSA = '#b9b2a2', TUBO = '#7f8c95', SOMBRA = '#26282a', VERDE = '#9dae98'
  const planta: Punto[] = [[4139.8, -1683.7], [4168, -1756.2], [4251, -1740.9], [4234.6, -1698], [4234.6, -1679], [4232.3, -1667.4]], X = 4187, N = -1675.4
  t.losa('liso', planta, D, VERDE)
  lados(planta).forEach(l => {
    const f = t.lienzo('muro', l), L = f.largo, norte = Math.abs((l[0][1] + l[1][1]) / 2 + 1675.5) < 1 && L > 60, junto = (l[0][0] + l[1][0]) / 2 > 4231, u0 = norte ? Math.abs(l[0][0] - X) / 0.985 : -99
    if (junto) { f.bloque(0, L, B - 3, D + 1.1, -0.3, 0, '#d9d7d0'); return }
    const libre = (a: number) => Math.abs(a - u0) > 8
    f.bloque(1.5, L - 1.5, B - 3, D - 0.5, -7.4, -7, SOMBRA)
    const n = Math.round(L / 7.8), w = L / n
    for (const y of NIVEL) f.bloque(0, L, y - 0.5, y - 0.04, -7, 0, LOSA)
    for (let i = 0; i <= n; i++) f.bloque(Math.max(0, i * w - 0.22), Math.min(L, i * w + 0.22), B - 3, D - 0.5, -0.75, -0.3, '#87919a')
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * w
      if (!libre(c)) continue
      // Barandales: tubo de lámina en los niveles y reja en la azotea
      NIVEL.forEach((y, k) => {
        if (k < 2) f.bloque(i * w + 1.3, (i + 1) * w - 0.2, y + 0.02, y + 1.05, 0.02, 0.5, TUBO).bloque(i * w - 0.2, i * w + 1.3, y + 0.85, y + 0.95, 0.02, 0.1, '#9aa5ab')
        else {
          f.bloque(i * w, (i + 1) * w, y - 0.04, y + 0.75, 0.03, 0.12, '#93a0a6').bloque(i * w, (i + 1) * w, y + 0.98, y + 1.06, 0.02, 0.12, '#a9b3b7')
          for (let q = 0; q < 4; q++) f.bloque(i * w + q * w / 4, i * w + q * w / 4 + 0.07, y + 0.75, y + 0.98, 0.04, 0.1, '#a9b3b7')
        }
      })
      const portal = norte && Math.abs(Math.abs(c - u0) - 19.5) < w / 2
      if (portal) {
        f.bloque(c - 4.6, c - 3.3, B - 3, B + 4.6, -1, 0.9, TERRA).bloque(c + 3.3, c + 4.6, B - 3, B + 4.6, -1, 0.9, TERRA).bloque(c - 3.3, c + 3.3, B + 3.1, B + 4.6, -1, 0.9, TERRA)
        f.pon(new THREE.CylinderGeometry(0.55, 0.55, 5.4, 10).rotateZ(Math.PI / 2), '#c3c9cd', c, B + 3.9, 0.75)
      } else {
        f.bloque(i * w + 0.25, (i + 1) * w - 0.25, B - 3, B + 0.65, -0.5, 0, TERRA)
        // Autos asomados en cada nivel, de frente al barandal
        for (const y of [B, NIVEL[0], NIVEL[1]]) for (const d of [-2.4, 0, 2.4]) if (r() < 0.55) {
          const color = ['#d8d8d6', '#aeb2b5', '#2f3336', '#8a2c28'][Math.floor(r() * 4)]
          f.bloque(c + d - 0.9, c + d + 0.9, y + 0.3, y + 1, -5, -0.9, color).bloque(c + d - 0.8, c + d + 0.8, y + 1, y + 1.5, -4.1, -1.9, '#3b434a')
        }
      }
    }
    if (!norte) f.bloque(0, L, D, D + 1.15, -0.55, -0.25, '#dcdad2')
  })
  // Rampa: medio cilindro con dos rendijas corridas y caseta curva sobre la azotea
  t.aparte(X, N, -10, u => {
    const l = u.liso, arco = (R: number, y0: number, y1: number, color: string, a0 = -Math.PI / 2, a1 = Math.PI / 2, x = 0, z = 0) => l.add(new THREE.CylinderGeometry(R, R, y1 - y0, Math.max(10, Math.round(R * 3 * (a1 - a0) / Math.PI)), 1, true, a0, a1 - a0), color, x, (y0 + y1) / 2, z)
    const canto = (R: number, r1: number, y: number, color: string) => l.add(new THREE.RingGeometry(r1, R, 34, 1, Math.PI, Math.PI).rotateX(-Math.PI / 2), color, 0, y, 0)
    const R = 11, H = D - B
    for (const [y0, y1] of [[-3, 3.7], [5, 6.7], [8, 9.8]]) { arco(R, y0, y1, CREMA); arco(R - 0.3, Math.max(0, y0), y1, '#b9ab8d'); canto(R, R - 0.3, y1, '#ddd0b4'); if (y0 > 0) canto(R, R - 1.6, y0, '#8d846f') }
    arco(R - 1.5, 0, 8.4, SOMBRA)
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (i / 8 - 0.5) * 0.97; l.caja(0.4, 0.4, 3.6, 8.1, Math.sin(a) * (R - 0.45), Math.cos(a) * (R - 0.45), '#d6d3ca', a) }
    l.add(new THREE.CircleGeometry(R - 0.3, 34, 0, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI), '#b4b1a4', 0, H + 0.05, 0)
    const c = 1.2, z = -1.2, q = 5.9
    arco(q, H, H + 2.3, CREMA, -Math.PI / 2, Math.PI * 0.32, c, z); arco(q - 0.25, H + 2.3, H + 3.2, '#4c565a', -Math.PI / 2, Math.PI * 0.32, c, z); arco(q, H + 3.2, H + 5.4, CREMA, -Math.PI / 2, Math.PI * 0.32, c, z)
    l.add(new THREE.CircleGeometry(q, 24, 0, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI), '#d8cfba', c, H + 5.1, z)
    l.caja(3.4, 7.4, H, H + 5.9, c + 5.2, z + 1.2, CREMA)
    u.vidrio.caja(0.2, 1.8, H + 0.1, H + 3.6, c + 7, z + 3, '#7fa39c').caja(2, 0.2, H + 0.1, H + 4.2, c + 5, z + 5, '#7fa39c')
    l.caja(2 * q - 1, 0.3, H, H + 5.3, c, z, '#c6b898')
  })
  // Cajones, círculo pintado y luminarias de la azotea
  const P = (a: number, f: number): Punto => [X + 0.985 * a + 0.173 * f, N + 0.173 * a - 0.985 * f]
  const giro = 0.174
  for (const [f, lleno] of [[13, 0.8], [18.4, 0.85], [30, 0.3], [35.4, 0.2]]) autos(m, P(-34, f), P(36, f), D, giro, r, lleno)
  const [cx, cn] = P(-14, 52)
  for (const R of [7.2, 0]) if (R) m.add(new THREE.RingGeometry(R - 0.35, R, 36).rotateX(-Math.PI / 2), '#d5dfd3', cx, D + 0.05, -cn)
  for (const [a, f] of [[-30, 24], [0, 24], [30, 24], [-16, 42], [14, 42], [44, 42]]) { const [x, n] = P(a, f); m.prisma(0.09, 6, D, D + 6, x, -n, '#c9cdce').caja(1.6, 0.35, D + 5.9, D + 6.05, x, -n, '#d9dcdc', giro).prisma(0.3, 8, D, D + 0.7, x, -n, '#3f6a55') }
}

/** Punto a la distancia `u` de una línea quebrada, con su rumbo. */
function andar(linea: Punto[], u: number): [x: number, n: number, dx: number, dn: number] {
  for (let i = 0; ; i++) {
    const [a, b] = [linea[i], linea[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (u > L && i < linea.length - 2) { u -= L; continue }
    const dx = (b[0] - a[0]) / L, dn = (b[1] - a[1]) / L
    return [a[0] + dx * u, a[1] + dn * u, dx, dn]
  }
}
const largo = (l: Punto[]) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0)
/** Punto de una línea quebrada más cercano a otro. */
function cerca(linea: Punto[], x: number, n: number): Punto {
  let mejor: Punto = linea[0], d = Infinity
  for (let i = 1; i < linea.length; i++) {
    const [a, b] = [linea[i - 1], linea[i]], vx = b[0] - a[0], vn = b[1] - a[1], u = THREE.MathUtils.clamp(((x - a[0]) * vx + (n - a[1]) * vn) / (vx * vx + vn * vn), 0, 1), q: Punto = [a[0] + vx * u, a[1] + vn * u], e = Math.hypot(q[0] - x, q[1] - n)
    if (e < d) { d = e; mejor = q }
  }
  return mejor
}

/**
 * Terminal de Autobuses de Morelia. Tres salas alrededor del estacionamiento con la cubierta volada sobre armaduras
 * blancas, muros sueltos de cantera y cristal, y detrás el andén curvo con techo en diente de sierra.
 * Contornos de OSM y alturas del ráster; el vuelo de 9 m es estimado sobre fotos de 2009 a 2024.
 */
function terminal(t: Taller) {
  const m = t.muro, r = azar(36), TECHO = '#b9bfc2', CANTO = '#c3c8ca', CRISTAL = '#8fb0ab', PIEDRA = '#a8917e', BARRA = '#eef0ef', VUELO = 9
  const sala = (planta: Punto[], alto: number, frente: number) => {
    const ls = lados(planta), n = ls.length, [p, q] = ls[frente], b = t.suelo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), H = b + alto
    t.losa('muro', planta, H - 0.05, TECHO).losa('muro', planta, H - 1.6, '#aeb4b6')
    ls.forEach((l, i) => {
      if (i === frente) return
      const f = t.lienzo('muro', l), v = t.lienzo('vidrio', l), a0 = i === (frente + 1) % n ? VUELO + 0.3 : 0, a1 = f.largo - (i === (frente + n - 1) % n ? VUELO + 0.3 : 0)
      f.bloque(0, f.largo, H - 1.7, H + 0.15, -0.5, 0.25, CANTO)
      if (a1 - a0 < 1) return
      f.bloque(a0, a1, b - 3, b + 4.2, -0.5, 0, PIEDRA)
      v.bloque(a0, a1, b + 4.2, H - 1.6, -0.5, -0.2, CRISTAL)
      for (let k = 0, c = Math.max(1, Math.round((a1 - a0) / 7)); k <= c; k++) f.bloque(a0 + (a1 - a0 - 0.2) * k / c, a0 + (a1 - a0 - 0.2) * k / c + 0.2, b + 4.2, H - 1.6, -0.3, -0.1, '#d5d9d8')
    })
    const f = t.lienzo('muro', [p, q]), v = t.lienzo('vidrio', [p, q]), L = f.largo
    // Canto redondeado de lámina
    f.pon(new THREE.CylinderGeometry(0.95, 0.95, L + 0.5, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2 * 0), CANTO, L / 2, H - 0.8, 0)
    f.bloque(-0.25, L + 0.25, H - 1.74, H + 0.14, -1.2, 0, CANTO)
    for (let k = 1; k < 4; k++) f.bloque(-0.2, L + 0.2, H + 0.02, H + 0.1, -k * 5 - 0.1, -k * 5 + 0.1, '#a3a9ab')
    // Armadura tridimensional a la vista
    const nl = Math.round(L / 3.9), w = L / nl, d = VUELO / 3.4, arriba = H - 1.65, abajo = H - 3.45
    const P = (a: number, y: number, g: number): P3 => { const [x, z] = f.en(a, g); return [x, y, z] }
    for (let k = 0; k < 3; k++) {
      const g = -0.9 - (k + 0.5) * d
      f.bloque(w / 2, L - w / 2, abajo - 0.07, abajo + 0.07, g - 0.07, g + 0.07, BARRA)
      for (let i = 0; i < nl; i++) {
        const a = (i + 0.5) * w
        for (const [sa, sg] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) barra(m, P(a, abajo, g), P(a + sa * w / 2, arriba, g + sg * d / 2), 0.055, BARRA, 3)
        if (k < 2 && i % 2) barra(m, P(a, abajo, g), P(a, abajo, g - d), 0.055, BARRA, 3)
      }
    }
    // Cristal hasta la cubierta y tramos de cantera por delante, con huecos en los accesos
    v.bloque(0, L, b - 1, H - 1.6, -VUELO - 0.5, -VUELO - 0.3, CRISTAL)
    for (let k = 0; k <= nl; k++) f.bloque(k * w - 0.07, k * w + 0.07, b - 0.5, H - 1.6, -VUELO - 0.3, -VUELO - 0.12, '#cfd6d4')
    for (const y of [b + 2.9, b + 5.2]) f.bloque(0, L, y, y + 0.12, -VUELO - 0.3, -VUELO - 0.1, '#cfd6d4')
    const tramos = Math.round(L / 16), s = L / tramos
    for (let k = 0; k < tramos; k++) {
      f.bloque(k * s + 2.4, (k + 1) * s - 2.4, b - 3, b + 3.9, -VUELO + 1.2, -VUELO + 1.7, PIEDRA)
      for (const y of [1.3, 2.6]) f.bloque(k * s + 2.4, (k + 1) * s - 2.4, b + y, b + y + 0.05, -VUELO + 1.7, -VUELO + 1.73, '#8f7b6a')
      f.bloque(k * s + 3, (k + 1) * s - 3, b - 1, b + 0.5, -VUELO + 1.7, -VUELO + 2.8, '#8f8f88').bloque(k * s + 3.2, (k + 1) * s - 3.2, b + 0.5, b + 0.95, -VUELO + 1.9, -VUELO + 2.6, '#5d7a45')
    }
    for (let k = 1; k < tramos; k++) v.bloque(k * s - 1.8, k * s + 1.8, b, b + 2.8, -VUELO - 0.28, -VUELO - 0.05, '#3f5254')
    // Faroles negros de dos globos en la orilla de la banqueta
    for (let a = 8; a < L; a += 20) {
      const [x, z] = f.en(a, 3.4), y = t.suelo(x, -z)
      m.prisma(0.09, 6, y - 0.5, y + 5.6, x, z, '#23262a').caja(1.7, 0.09, y + 5.2, y + 5.3, x, z, '#23262a', f.giro)
      for (const c of [-0.75, 0.75]) { const [gx, gz] = f.en(a + c, 3.4); m.prisma(0.05, 3, y + 5.2, y + 5.6, gx, gz, '#23262a').add(new THREE.SphereGeometry(0.3, 6, 4), '#d9b95a', gx, y + 5.85, gz) }
    }
  }
  const indice = (planta: Punto[], x: number, n: number) => lados(planta).reduce((k, [p, q], i, todos) => { const e = ([a, c]: [Punto, Punto]) => Math.hypot((a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - n); return e([p, q]) < e(todos[k]) ? i : k }, 0)
  const SUR: Punto[] = [[-3610.4, 1897.2], [-3622.6, 1878.2], [-3629.7, 1882.6], [-3638.6, 1868.4], [-3571.2, 1824], [-3547.9, 1855.9]]
  const ESTE: Punto[] = [[-3493.7, 1831.8], [-3463, 1823], [-3440.4, 1897.6], [-3447.4, 1900], [-3446.1, 1904.3], [-3470, 1911.3]]
  const NORTE: Punto[] = [[-3500.7, 1979.1], [-3540.1, 2006.5], [-3551.8, 1990.2], [-3512.2, 1962.7]]
  sala(SUR, 9.6, indice(SUR, -3579, 1876)); sala(ESTE, 10.2, indice(ESTE, -3482, 1871)); sala(NORTE, 8.6, indice(NORTE, -3532, 1976))
  // Cuerpo bajo detrás de la sala norte
  const ATRAS: Punto[] = [[-3499, 1981.5], [-3537.8, 2008.6], [-3533.1, 2016.5], [-3488.6, 1985.3], [-3494.6, 1977]]
  cuerpo(t, ATRAS, { y0: t.base(ATRAS), y1: t.base(ATRAS) + 6.4, color: PIEDRA, clase: 'muro', techo: TECHO, pretil: 0.4 })

  const ALA: Punto[] = [[-3623.2, 1879.4], [-3611.6, 1897.2], [-3620.6, 1902.6], [-3631.4, 1885.6]]
  cuerpo(t, ALA, { y0: t.base(ALA), y1: t.base(ALA) + 3.9, color: PIEDRA, clase: 'muro', techo: TECHO, pretil: 0.3 })
  // Adoquín gris del patio de maniobras y de las banquetas de acceso, pegado al terreno
  const piso = new Caras(), tela = (linea: Punto[], f0: number, f1: number) => {
    const T = largo(linea), n = Math.ceil(T / 8), q = Math.ceil((f1 - f0) / 4), V = (i: number, j: number): P3 => { const [x, y, dx, dn] = andar(linea, Math.min(T - 0.01, i * T / n)), f = f0 + (f1 - f0) * j / q, X = x + dn * f, N = y - dx * f; return [X, t.suelo(X, N) + 0.09, -N] }
    for (let i = 0; i < n; i++) for (let j = 0; j < q; j++) piso.cuad(V(i, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), (i + j) % 2 ? '#8d8b86' : '#918f8a')
  }

  // Andén curvo: techo en diente de sierra, armadura en el borde, columnas pareadas y salas al fondo
  const fuera: Punto[] = [[-3678.2, 1875.8], [-3517.5, 1772.4], [-3511, 1771.2], [-3504.7, 1771.3], [-3496, 1772.3], [-3488.5, 1773.9], [-3481.5, 1777], [-3474.7, 1781.2], [-3448.7, 1817.6], [-3423.2, 1897.1], [-3433.8, 1951.1], [-3456.1, 1968.1]]
  const dentroL: Punto[] = [[-3670.4, 1887.5], [-3639.1, 1867.7], [-3571.6, 1823.4], [-3513.6, 1787], [-3502.3, 1785.9], [-3491.5, 1787.7], [-3483.7, 1792.4], [-3462, 1822.5], [-3439.4, 1897.7], [-3447, 1942.7], [-3464.7, 1956.1]]
  tela([...fuera], -9, 15.5)
  for (const [planta, i] of [[SUR, indice(SUR, -3579, 1876)], [ESTE, indice(ESTE, -3482, 1871)], [NORTE, indice(NORTE, -3532, 1976)]] as [Punto[], number][]) tela(lados(planta)[i], -8, 6.5)
  piso.pon(m)
  const total = largo(fuera), nd = Math.round(total / 11.5), k = new Caras()
  const corte = (u: number) => { const [x, n] = andar(fuera, u), q = cerca(dentroL, x, n); return { x, n, qx: q[0], qn: q[1] } }
  for (let i = 0; i < nd; i++) {
    const a = corte(i * total / nd), c = corte((i + 1) * total / nd), b = (t.suelo(a.x, a.n) + t.suelo(c.x, c.n)) / 2, lo = b + 7.1, hi = b + 8.7
    const V = (e: typeof a, u: number, y: number): P3 => [e.x + (e.qx - e.x) * u, y, -(e.n + (e.qn - e.n) * u)]
    k.cuad(V(a, 0, lo), V(c, 0, hi), V(c, 1, hi), V(a, 1, lo), TECHO).cuad(V(a, 1, lo - 0.35), V(c, 1, hi - 0.35), V(c, 0, hi - 0.35), V(a, 0, lo - 0.35), '#a9afb1')
    k.cuad(V(a, 0, lo - 0.35), V(c, 0, hi - 0.35), V(c, 0, hi + 0.1), V(a, 0, lo + 0.1), '#dfe3e3').cuad(V(c, 1, hi - 0.35), V(a, 1, lo - 0.35), V(a, 1, lo), V(c, 1, hi), '#dfe3e3')
    k.cuad(V(c, 0, lo - 0.4), V(c, 1, lo - 0.4), V(c, 1, hi), V(c, 0, hi), '#e6e9e8')
    // Armadura del borde
    const mz = (u: number, y: number): P3 => { const p = V(a, 0.03, lo), q = V(c, 0.03, hi); return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u + y, p[2] + (q[2] - p[2]) * u] }
    barra(m, mz(0, -1.8), mz(1, -1.8), 0.09, BARRA, 4)
    for (let j = 0; j < 5; j++) { barra(m, mz(j / 5, -1.8), mz((j + 0.5) / 5, -0.3), 0.06, BARRA, 3); barra(m, mz((j + 0.5) / 5, -0.3), mz((j + 1) / 5, -1.8), 0.06, BARRA, 3) }
    const col = V(a, 0.3, 0), dx = (c.x - a.x) / 11.5, dz = -(c.n - a.n) / 11.5
    for (const s of [-0.55, 0.55]) m.prisma(0.32, 5, b + 1.2, lo - 0.3, col[0] + dx * s, col[2] + dz * s, '#dcdedb').prisma(0.35, 5, b - 2, b + 1.3, col[0] + dx * s, col[2] + dz * s, '#6d767b')
    // Muro del fondo con puertas de andén y tableros oscuros
    const S1 = V(a, 0.62, 0), S2 = V(c, 0.62, 0), f = t.lienzo('muro', [[S1[0], -S1[2]], [S2[0], -S2[2]]]), v = t.lienzo('vidrio', [[S1[0], -S1[2]], [S2[0], -S2[2]]]), L = f.largo
    f.bloque(0, L, b - 3, b + 3.2, -0.3, 0, PIEDRA).bloque(0, L, b + 4.1, lo - 0.3, -0.3, 0, '#d9d7cf').bloque(0, L, b + 3.2, b + 4.1, -0.2, 0.35, '#e4e6e4')
    for (const e of [0.27, 0.73]) { v.bloque(L * e - 1.4, L * e + 1.4, b, b + 2.7, 0, 0.06, '#40565a'); f.bloque(L * e - 0.4, L * e + 0.4, b + 3.25, b + 4.05, 0.35, 0.4, '#26292c') }
    // Autobuses acomodados de frente al andén
    const [ux, un] = [(a.x - a.qx), (a.n - a.qn)], lu = Math.hypot(ux, un), giro = Math.atan2(ux / lu, -un / lu)
    for (const e of [0.2, 0.5, 0.8]) if (r() < 0.35) {
      const x = a.x + (c.x - a.x) * e + ux / lu * 5.4, n = a.n + (c.n - a.n) * e + un / lu * 5.4, y = t.suelo(x, n), [c1, c2] = [['#e6e6e2', '#7c2f35'], ['#27407e', '#dfe3e6'], ['#d9c3a4', '#a8432f'], ['#e6e6e2', '#3a7a52']][Math.floor(r() * 4)]
      m.caja(2.55, 12, y + 0.45, y + 1.5, x, -n, c1, giro).caja(2.57, 12.02, y + 1.5, y + 1.75, x, -n, c2, giro).caja(2.5, 11.9, y + 1.75, y + 2.95, x, -n, '#2c3338', giro).caja(2.55, 12, y + 2.95, y + 3.5, x, -n, c1, giro).caja(2.4, 9, y, y + 0.45, x, -n, '#1e2022', giro)
    }
  }
  k.pon(m)

  // Pasos cubiertos blancos entre las salas
  for (const paso of [[[-3548, 1859.5], [-3525, 1845], [-3507, 1834.5], [-3496.5, 1830.5]], [[-3514, 1959], [-3497, 1950], [-3482, 1937], [-3474, 1924], [-3471.5, 1913.5]], [[-3606, 2012], [-3582, 1993.5], [-3556, 1995]], [[-3634, 1917], [-3612.5, 1902]]] as Punto[][]) {
    const T = largo(paso), n = Math.round(T / 5.4)
    for (let i = 0; i < n; i++) {
      const [x, y, dx, dn] = andar(paso, (i + 0.5) * T / n), g = Math.atan2(dn, dx), s = t.suelo(x, y)
      m.caja(T / n - 0.15, 4, s + 3, s + 3.35, x, -y, '#e9ebea', g)
      for (const e of [-1.7, 1.7]) m.caja(0.2, 0.2, s - 1, s + 3, x + dn * e, -y + dx * e, '#e6e8e7', g)
    }
  }
  // Laureles podados en tronco de pirámide entre las filas de cajones
  const calles: [Punto, Punto][] = [[[-3528.7, 1930], [-3547.8, 1901.9]], [[-3546.1, 1942], [-3564.7, 1913.1]], [[-3557.6, 1950.5], [-3577.4, 1921.4]], [[-3571.7, 1960.4], [-3591.8, 1930.9]], [[-3585.7, 1970.3], [-3606.1, 1940.2]], [[-3600, 1980.4], [-3620.7, 1949.9]]]
  for (let i = 1; i < calles.length; i++) for (let j = 0; j < 5; j++) {
    const u = (j + 0.6) / 5.2, [p, q] = [0, 1].map(e => (calles[i][e][0] + calles[i - 1][e][0]) / 2), [pn, qn] = [0, 1].map(e => (calles[i][e][1] + calles[i - 1][e][1]) / 2), x = p + (q - p) * u, n = pn + (qn - pn) * u, y = t.suelo(x, n)
    m.caja(1.5, 1.5, y - 0.4, y + 0.2, x, -n, '#c9a13a', 0.6).prisma(0.12, 3, y, y + 1.5, x, -n, '#e9e6dd').add(new THREE.CylinderGeometry(1.35, 0.85, 2, 7, 1, true), r() > 0.5 ? '#3f5e2c' : '#486a31', x, y + 2.4, -n).add(new THREE.SphereGeometry(1.35, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1), '#4d7035', x, y + 3.38, -n)
  }
  // Tótem oscuro con el nombre en letras de barra
  const [tx, tn] = [-3511, 1926.5]
  t.aparte(tx, tn, 305, u => {
    u.muro.prisma(0.2, 8, -1, 8.2, 0, 0, '#2a2d30').caja(6.4, 0.7, 7.4, 9, 0, 0, '#25282b')
    // Trazos de cada letra: x0, y0, x1, y1 en una cuadrícula de 2 por 2
    const LETRAS: Record<string, number[][]> = { T: [[0, 2, 2, 2], [1, 0, 1, 2]], E: [[0, 0, 0, 2], [0, 2, 2, 2], [0, 1, 1.6, 1], [0, 0, 2, 0]], R: [[0, 0, 0, 2], [0, 2, 2, 2], [2, 1, 2, 2], [0, 1, 2, 1], [0.8, 1, 2, 0]], M: [[0, 0, 0, 2], [2, 0, 2, 2], [0, 2, 1, 1], [1, 1, 2, 2]], I: [[1, 0, 1, 2]], N: [[0, 0, 0, 2], [2, 0, 2, 2], [0, 2, 2, 0]], A: [[0, 0, 0, 2], [2, 0, 2, 2], [0, 2, 2, 2], [0, 1, 2, 1]], L: [[0, 0, 0, 2], [0, 0, 2, 0]] }
    for (const s of [1, -1]) [...'TERMINAL'].forEach((ch, i) => LETRAS[ch].forEach(([x0, y0, x1, y1]) => {
      const e = 0.24, X = -2.75 + i * 0.72, P = (x: number, y: number): P3 => [s * (X + x * e), 7.9 + y * 0.32, s * 0.38]
      barra(u.muro, P(x0, y0), P(x1, y1), 0.05, '#eceeed', 3)
    }))
  })
}

/**
 * Estadio Morelos, en ejes propios: x al oriente de la cancha y z al sur. Contorno de OSM y del ráster de alturas;
 * tribunas techadas medidas sobre la aérea de 2006 y fotos del interior, colores de butacas y muros de 2017 a 2026.
 */
function morelos(t: Taller) {
  const m = t.muro, v = t.vidrio, r = azar(89), c = new Caras(), cristal = new Caras(), N = 104
  const BLANCO = '#eeece6', GRADA = '#a8a49b', ROJO = '#c23a3c', AMARILLO = '#e3b735', GUINDA = '#86323e', TUBO = '#c9ccca', SOMBRA = '#3d3e42'
  const P = (g: number, f: number, y: number): P3 => {
    const e = 2 / (3.8 - f), C = Math.cos(g), S = Math.sin(g)
    return [Math.sign(C) * Math.abs(C) ** e * (47 + 41 * f), y, -Math.sign(S) * Math.abs(S) ** e * (60 + 40 * f)]
  }
  const ang = (i: number) => i / N * Math.PI * 2, giroEn = (g: number) => { const [x0, , z0] = P(g - 0.01, 1, 0), [x1, , z1] = P(g + 0.01, 1, 0); return Math.atan2(z0 - z1, x1 - x0) + Math.PI }
  const techada = (g: number) => { const [x, , z] = P(g, 1, 0), n = x > 0 ? -z : z; return Math.abs(x) > 40 && n > -65 && n < 60 }
  // Pasto, líneas y porterías
  const pasto = new THREE.Shape(Array.from({ length: 64 }, (_, i) => { const [x, , z] = P(i * Math.PI / 32, 0, 0); return new THREE.Vector2(x, -z) }))
  m.add(new THREE.ShapeGeometry(pasto).rotateX(-Math.PI / 2), '#7f9f50', 0, 0.08, 0)
  for (let i = 0; i < 12; i += 2) m.caja(71, 9, 0.02, 0.13, 0, -49.5 + i * 9, '#8fae5d')
  const linea = (w: number, d: number, x: number, z: number) => m.caja(w, d, 0.05, 0.18, x, z, '#f4f5ef')
  linea(68, 0.2, 0, 0)
  for (const s of [-1, 1]) {
    linea(68, 0.2, 0, s * 52); linea(0.2, 104, s * 34, 0); linea(40.3, 0.2, 0, s * 35.5); linea(18.3, 0.2, 0, s * 46.5)
    for (const k of [-1, 1]) { linea(0.2, 16.5, k * 20.15, s * 43.75); linea(0.2, 5.5, k * 9.15, s * 49.25); m.caja(0.14, 0.14, 0, 2.5, k * 3.7, s * 52.1, '#ffffff') }
    m.caja(7.5, 0.14, 2.4, 2.54, 0, s * 52.1, '#ffffff')
  }
  m.add(new THREE.RingGeometry(9, 9.25, 40).rotateX(-Math.PI / 2), '#f4f5ef', 0, 0.18, 0)
  // Graderío corrido: nivel bajo amarillo con bloques rojos, pasillo amarillo y nivel alto rojo
  const BAJAS = 6, ALTAS = 8
  for (let i = 0; i < N; i++) {
    const a = ang(i), b = ang(i + 1), pasillo = i % 8 === 4
    const cuad = (f0: number, y0: number, f1: number, y1: number, k: string) => c.cuad(P(a, f0, y0), P(a, f1, y1), P(b, f1, y1), P(b, f0, y0), k)
    cuad(0, -1, 0, 1.25, BLANCO)
    for (let s = 0; s < BAJAS; s++) {
      const f0 = s / BAJAS * 0.44, f1 = (s + 1) / BAJAS * 0.44, y = 1.25 + s * 0.52, roja = Math.sin(i * 1.7) + Math.sin(i * 0.55 + s) > 0.95
      cuad(f0, y, f0, y + 0.52, GRADA); cuad(f0, y + 0.52, f1, y + 0.52, pasillo ? GRADA : roja ? ROJO : AMARILLO)
    }
    cuad(0.44, 4.37, 0.5, 4.37, GRADA); cuad(0.5, 4.37, 0.5, 5.7, '#dcae2c')
    for (let s = 0; s < ALTAS; s++) {
      const f0 = 0.5 + s * 0.05, f1 = f0 + 0.05, y = 5.7 + s * 0.46
      cuad(f0, y, f0, y + 0.46, GRADA); cuad(f0, y + 0.46, f1, y + 0.46, pasillo ? GRADA : ROJO)
      // Butacas amarillas salteadas
      if (!pasillo) for (let q = 0; q < 2; q++) if (r() < 0.5) {
        const u = a + (b - a) * (0.1 + r() * 0.7), w = u + (b - a) * 0.17
        c.cuad(P(u, f0 + 0.012, y + 0.52), P(u, f1 - 0.01, y + 0.75), P(w, f1 - 0.01, y + 0.75), P(w, f0 + 0.012, y + 0.52), '#eac84f')
      }
    }
    cuad(0.9, 9.4, 0.98, 9.4, GRADA)
    // Andador de concreto alrededor
    cuad(1, 0.09, 1.2, 0.09, '#b8b4ab')
    if (techada((a + b) / 2)) continue
    // Barda alta de las cabeceras con marcos claros
    cuad(1, 13, 1, -3, '#cfcbc2'); cuad(0.98, 9.4, 0.98, 12.1, '#93a0a8'); cuad(0.955, 12.1, 0.955, 13, BLANCO); cuad(0.98, 12.1, 0.955, 12.1, BLANCO); cuad(0.955, 13, 1, 13, BLANCO); cuad(1.004, 8.3, 1.004, 7.6, BLANCO)
    const giro = giroEn(a), [x, , z] = P(a, 0.965, 0), [u, , w] = P(a, 1.012, 0)
    m.caja(0.6, 1, 9.4, 12.6, x, z, BLANCO, giro)
    if (i % 2) m.caja(0.7, 1.1, -3, 13, u, w, BLANCO, giro)
  }
  // Bocas del pasillo intermedio, con su capelo rojo
  for (const g of [-0.42, 0, 0.42, 1.25, 1.9, Math.PI - 0.42, Math.PI, Math.PI + 0.42, 4.4, 5.05]) {
    const giro = giroEn(g), [x, , z] = P(g, 0.55, 0)
    m.caja(3.4, 4.2, 4.4, 7.3, x, z, SOMBRA, giro).caja(4.2, 5, 7.3, 7.9, x, z, '#c8322f', giro)
  }

  // Tribunas techadas: la misma sección girada media vuelta
  const R = 165, A = 0.392, NS = 20
  for (const lado of [1, -1]) {
    const S = (a: number, s: number, y: number): P3 => [lado * (-76 + (R - s) * Math.cos(a)), y, lado * (2.5 - (R - s) * Math.sin(a))]
    const barre = (perfil: Punto[], color: string, k = c) => {
      for (let i = 0; i < NS; i++) { const a = -A + i * A / 10, b = a + A / 10; for (let j = 1; j < perfil.length; j++) { const [p, q] = [perfil[j - 1], perfil[j]]; k.cuad(S(a, ...p), S(a, ...q), S(b, ...q), S(b, ...p), color) } }
    }
    const corte = (p: Punto[], a: number, grueso: number, color: string) => { const [x, , z] = S(a, 0, 0); m.add(new THREE.ExtrudeGeometry(forma(p.map(([s, y]) => [-s, y])), { depth: grueso, bevelEnabled: false }).translate(0, 0, -grueso / 2), color, x, 0, z, a + (lado < 0 ? Math.PI : 0)) }
    // Cubierta: paños blancos, faja guinda hacia afuera y plafón oscuro
    barre([[32, 28.8], [32, 29.7], [5.5, 32.7]], '#f3f2ee'); barre([[5.5, 32.9], [-1, 28.6]], GUINDA); barre([[5.5, 31.7], [32, 28.8]], '#6a5f55')
    // Bandas del exterior
    barre([[-1, 28.6], [-1, 23.8], [0, 23.8]], BLANCO); barre([[-0.6, 23.6], [-0.6, 18.9], [0.4, 18.9]], '#e0b02a'); barre([[0, 19], [0, 11.6]], GUINDA)
    barre([[0, 11.6], [3, 11.6]], '#8d877d'); barre([[3, 11.6], [3, 8]], SOMBRA); barre([[3, 8], [0, 8], [0, -3]], '#d6d2c9')
    // Platea volada sobre el nivel alto
    barre([[12, 10.6], [21.4, 11.2]], '#87817a'); barre([[21.4, 11.2], [21.4, 13], [20.8, 13], [20.8, 12.4]], BLANCO)
    for (let k = 0; k < 6; k++) { barre([[20.8 - k * 1.9, 12.4 + k * 0.8], [20.8 - k * 1.9, 13.2 + k * 0.8]], GRADA); barre([[20.8 - k * 1.9, 13.2 + k * 0.8], [18.9 - k * 1.9, 13.2 + k * 0.8]], k % 6 === 5 ? GRADA : '#c79f4e') }
    barre([[9.4, 17.2], [9.4, 19.4]], SOMBRA)
    // Dos pisos de palcos con antepecho blanco
    barre([[9.4, 19.4], [15.4, 19.2], [15.4, 20.6], [14.9, 20.6], [14.9, 19.9], [10, 19.9]], BLANCO); barre([[11.6, 19.9], [11.6, 22.8]], '#33424d', cristal)
    barre([[9.4, 22.9], [14.6, 22.7], [14.6, 24.1], [14.1, 24.1], [14.1, 23.4]], BLANCO)
    for (let k = 0; k < 3; k++) { barre([[14.1 - k * 1.7, 23.4 + k * 0.9], [14.1 - k * 1.7, 24.3 + k * 0.9]], GRADA); barre([[14.1 - k * 1.7, 24.3 + k * 0.9], [12.4 - k * 1.7, 24.3 + k * 0.9]], k % 2 ? '#c79f4e' : '#9c4a3c') }
    barre([[9, 26.1], [9, 31.2]], '#2f3a43', cristal)
    for (let i = 0; i <= NS; i++) {
      const a = -A + i * A / 10
      // Trabes del plafón y divisiones de palcos
      c.cuad(S(a, 31.6, 28.3), S(a, 5.5, 30.8), S(a, 5.5, 31.7), S(a, 31.6, 28.85), '#7d5236').cuad(S(a, 15, 19.9), S(a, 11.6, 19.9), S(a, 11.6, 22.8), S(a, 14.4, 22.8), BLANCO)
      if (i % 2) { const [x, , z] = S(a, -0.1, 0); m.caja(0.5, 4.4, -1, 3.4, x, z, SOMBRA, a); continue }
      // Marcos: costilla inclinada por fuera y trabe por encima de la cubierta
      const punta = i === 0 || i === NS
      corte([[-0.4, -3], [-1.8, -3], [-1.5, 21], [-2.3, 28.9], [-1.5, 29.8], [5.4, 34.1], [32.2, 31], [32.2, 29.4], [5.6, 32.5], [-0.7, 28.3], [-0.5, 12]], a, 0.75, '#f5f4f0')
      if (punta) {
        corte([[-0.9, -3], [9, -3], [9, 10.6], [21.6, 11], [21.6, 15.6], [16, 15.9], [15.8, 21], [14.8, 24.4], [9.2, 27.6], [9, 31.6], [5.5, 32.6], [-0.9, 28.4]], a, 0.6, BLANCO)
        const [x, , z] = S(a - Math.sign(a) * 0.017, 19.2, 0); m.caja(4.6, 4.4, 12.6, 16.2, x, z, BLANCO, a); const [u, , w] = S(a - Math.sign(a) * 0.017, 21.55, 0); v.caja(0.12, 3.6, 14, 15.4, u, w, '#3c4b55', a)
      }
    }
    // Luminarias en tira sobre el borde interior
    for (let i = 0; i < 36; i++) { const a = (i - 17.5) / 17.5 * A * 0.76, [x, , z] = S(a, 31.2, 0); m.caja(0.12, 0.12, 29.6, 31.2, x, z, TUBO, a).caja(0.5, 1.5, 31, 31.9, x, z, '#8f9494', a); const [u, , w] = S(a, 31.5, 0); v.caja(0.1, 1.4, 31.05, 31.85, u, w, '#fffdf2', a) }
    // Escaleras de ida y vuelta por fuera
    for (const k of lado > 0 ? [-1, 1, 3, 5] : [-7, 6]) {
      const a = k * A / 10, [x, , z] = S(a, -5.4, 0), giro = a + Math.PI / 2 + (lado < 0 ? Math.PI : 0), COLOR = lado > 0 ? ['#7f3a5c', '#93424c'][(k + 1) / 2 % 2] : '#93424c'
      m.caja(0.5, 6.6, -2, 21.8, x, z, '#d8d3ca', giro).caja(5.6, 7.4, 21.6, 22.1, x, z, COLOR, giro)
      for (let q = 0; q < 14; q++) {
        const s = q % 2 ? 1 : -1, tramo = forma([[-2.4, 0], [2.4, 1.5], [2.4, 2.6], [-2.4, 1.1]])
        const [u, , w] = S(a, q % 2 ? -8.6 : -5.6, 0)
        m.add(new THREE.ExtrudeGeometry(tramo, { depth: 2.6, bevelEnabled: false }).scale(s, 1, 1), COLOR, u, q * 1.5, w, giro)
      }
    }
  }
  c.pon(m); cristal.pon(v)
  // Marcador de la cabecera sur, sobre su armadura
  t.aparte(-34, -101.5, 8, u => {
    u.muro.caja(9, 0.8, 14, 24, 0, 0, '#23262a').caja(7, 0.6, 14.5, 20.5, -8.4, 0, '#d9dcdc').caja(7, 0.6, 14.5, 20.5, 8.4, 0, '#d9dcdc')
    for (const x of [-10, -5, 0, 5, 10]) u.muro.caja(0.35, 0.35, 0, x ? 20 : 24, x, -1.2, '#9ba0a2').caja(0.3, 3, 11, 11.3, x, -0.4, '#9ba0a2')
  }, 0)
}

/**
 * Paseo Altozano: las dos tiendas del sur y el pabellón del oriente que faltan en OSM (ráster de alturas y plano del
 * conjunto), las esquinas de piedra con arcos, la membrana arqueada y las marquesinas. El resto lo arma modernos.ts.
 */
function altozano(t: Taller) {
  const m = t.muro, B = t.suelo(3120, -3160), OSCURA = '#5b6266', PIEDRA = '#c39a62', NEGRA = '#48403b', CREMA = '#e6dbc4', GRIS = '#a7a29a', PANEL = '#ece8e0', VIDRIO = '#6f8b90', BLANCO = '#f3f1ea'
  /** Paño de piedra con hiladas negras en los machones y arcos de doble altura. */
  const conArcos = (l: [Punto, Punto], a0: number, a1: number, alto: number, n: number, grueso = 0.7) => {
    const f = t.lienzo('muro', l), v = t.lienzo('vidrio', l), w = (a1 - a0) / n, r = Math.min(3.6, w / 2 - 1.5), imposta = B + alto - 2.6 - r
    f.bloque(a0, a1, B - 3, B + alto, 0, grueso, PIEDRA).bloque(a0 - 0.2, a1 + 0.2, B + alto, B + alto + 0.5, -0.4, grueso + 0.25, '#efe4cd')
    for (let i = 0; i <= n; i++) {
      const c = a0 + i * w, medio = w / 2 - r - 0.35, [p, q] = [i ? c - medio : c, i < n ? c + medio : c]
      f.bloque(i ? p - 0.35 : p, i < n ? q + 0.35 : q, B - 1, B + 0.9, grueso, grueso + 0.12, NEGRA)
      for (let y = 3.4; y < imposta - B; y += 2.5) f.bloque(p, q, B + y, B + y + 0.6, grueso, grueso + 0.1, NEGRA)
    }
    for (let i = 0; i < n; i++) {
      const c = a0 + (i + 0.5) * w, s = new THREE.Shape()
      s.moveTo(-r, 0).lineTo(-r, imposta - B).absarc(0, imposta - B, r, Math.PI, 0, true).lineTo(r, 0).closePath()
      v.pon(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: 9 }), VIDRIO, c, B, grueso + 0.02)
      f.pon(new THREE.TorusGeometry(r + 0.15, 0.24, 4, 16, Math.PI), NEGRA, c, imposta, grueso + 0.1)
      for (const e of [-1, 1]) f.bloque(c + e * (r + 0.15) - 0.2, c + e * (r + 0.15) + 0.2, B + 4.4, imposta, grueso, grueso + 0.28, NEGRA)
      f.bloque(c - r, c + r, B + 4.2, B + 5.5, grueso, grueso + 0.32, '#e9e2d2').bloque(c - r, c + r, B + 5.5, B + 6.4, grueso + 0.2, grueso + 0.28, '#3e4448').bloque(c - 0.09, c + 0.09, B, imposta + r, grueso, grueso + 0.24, '#d8d2c4')
    }
  }
  const lado = (r: Punto[], x: number, n: number) => lados(r).reduce((k, l) => { const e = ([p, q]: [Punto, Punto]) => Math.hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - n); return e(l) < e(k) ? l : k })
  // Tienda de paneles claros con cintas grises
  const A: Punto[] = [[2989, -3130], [3010, -3115], [3030, -3102], [3051, -3093], [3051.5, -3162], [3047, -3168], [3031, -3173.6], [3004.5, -3180.5], [2989, -3140]], HA = 16
  cuerpo(t, A, { y0: B, y1: B + HA - 1, color: PANEL, clase: 'muro', techo: OSCURA, pretil: 1 })
  for (const l of lados(A)) {
    const f = t.lienzo('muro', l), L = f.largo, sur = (l[0][1] + l[1][1]) / 2 < -3150, n = Math.max(1, Math.round(L / 9))
    f.bloque(-0.1, L + 0.1, B + HA - 1.3, B + HA + 0.15, 0, 0.3, GRIS).bloque(0, L, B + 7.6, B + 8.6, 0, 0.22, GRIS).bloque(0, L, B - 3, B + 0.8, 0, 0.2, '#8d8880')
    for (let i = 0; i <= n; i++) f.bloque(Math.max(0, i * L / n - 0.45), Math.min(L, i * L / n + 0.45), B - 1, B + HA - 1.3, 0, 0.3, i % 2 ? '#c9c4ba' : GRIS)
    if (sur && L > 12) for (let i = 0; i < n; i++) if (i % 2 === 0) t.lienzo('vidrio', l).bloque(i * L / n + 1, (i + 1) * L / n - 1, B, B + 4.4, 0, 0.1, VIDRIO)
  }
  // Torreta de la esquina y cuartos de la azotea
  for (const l of [lado(A, 2997, -3160), lado(A, 3018, -3177)]) {
    const f = t.lienzo('muro', l), [a0, a1] = Math.hypot(l[0][0] - 3004.5, l[0][1] + 3180.5) < 1 ? [0, 9] : [f.largo - 9, f.largo]
    f.bloque(a0, a1, B + 4.8, B + HA + 1.8, 0, 0.75, PANEL).bloque(a0, a0 + 1.2, B - 3, B + HA + 1.8, 0, 0.95, '#cfc2ad').bloque(a1 - 1.2, a1, B - 3, B + HA + 1.8, 0, 0.95, '#cfc2ad').bloque(a0, a1, B + 8, B + 9, 0.75, 0.9, GRIS).bloque(a0, a1, B + HA + 0.8, B + HA + 1.8, 0.75, 0.95, '#cfc2ad')
  }
  m.caja(11, 6, B + HA - 1, B + HA + 3, 3005, 3126, BLANCO, 0.6).caja(9, 3, B + HA - 1, B + HA + 1.6, 3020, 3114, '#dfe0dc', 0.6)
  for (const [x, n] of [[3018, -3140], [3034, -3128], [3040, -3150], [3022, -3160]]) t.vidrio.caja(4, 2.4, B + HA - 0.9, B + HA - 0.3, x, -n, '#a9c2cc', 0.3)
  equipos(m, A, B + HA - 1, 14, 41, (x, n) => n < -3128 && x > 3008)
  // Pabellones del oriente
  const S: Punto[] = [[3187.5, -3108], [3240, -3106], [3246, -3120], [3246, -3130], [3234, -3140], [3214, -3146], [3197, -3146.5], [3188.5, -3138]], N: Punto[] = [[3186, -3071], [3240, -3066], [3247, -3082], [3240, -3097], [3187, -3098]]
  cuerpo(t, S, { y0: B, y1: B + 14.2, color: CREMA, clase: 'muro', techo: OSCURA, pretil: 1 }); equipos(m, S, B + 14.2, 9, 17)
  cuerpo(t, N, { y0: B, y1: B + 12, color: CREMA, clase: 'muro', techo: OSCURA, pretil: 0.9 }); equipos(m, N, B + 12, 10, 23)
  const po = lado(S, 3188, -3123), su = lado(S, 3205, -3146.2), es = lado(S, 3192.7, -3142.2)
  conArcos(po, 0.3, t.lienzo('muro', po).largo - 0.3, 16.4, 3); conArcos(es, 0.2, t.lienzo('muro', es).largo - 0.2, 16.4, 1); conArcos(su, 0.2, t.lienzo('muro', su).largo - 0.2, 16.4, 2)
  for (const l of [lado(S, 3224, -3143), lado(S, 3240, -3135)]) {
    // Balcones corridos entre machones de piedra con hiladas negras
    const f = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = f.largo, n = Math.round(L / 5)
    v.bloque(0, L, B, B + 13.6, 0, 0.1, VIDRIO)
    for (const y of [4.4, 9.2, 13.8]) f.bloque(0, L, B + y, B + y + 0.6, 0, 1.5, '#e9dfc9')
    for (const y of [5, 9.8]) f.bloque(0, L, B + y + 0.9, B + y + 1, 1.36, 1.46, NEGRA)
    for (let i = 0; i <= n; i++) { f.bloque(i * L / n - 0.6, i * L / n + 0.6, B - 3, B + 14.6, 0, 1.1, PIEDRA); for (let y = 2; y < 13; y += 2.6) f.bloque(i * L / n - 0.65, i * L / n + 0.65, B + y, B + y + 0.6, 1.1, 1.18, NEGRA) }
  }
  for (const c of [S, N]) for (const l of lados(c)) if (l !== po && (l[0][1] + l[1][1]) / 2 > -3125) {
    const f = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = f.largo, n = Math.max(1, Math.round(L / 7))
    if (L < 6) continue
    for (let i = 0; i < n; i++) { v.bloque(i * L / n + 0.7, (i + 1) * L / n - 0.7, B, B + 3.8, 0, 0.1, '#4f6772'); f.bloque(i * L / n - 0.6, i * L / n + 0.6, B - 1, B + 11.6, 0, 0.35, PIEDRA).bloque(i * L / n + 0.8, (i + 1) * L / n - 0.8, B + 3.9, B + 4.3, 0, 1.2, ['#6f2f2a', '#2f4a4c', '#8a7a5c'][i % 3]) }
  }
  // Esquina del cuerpo central: piedra con dos arcos por lado; sigue el ventanal corrido y un paño alto al oriente
  conArcos([[3067.45, -3125], [3067.5, -3157]], 2, 32, 17.4, 2); conArcos([[3067.5, -3157], [3095.2, -3157.1]], 0, 27.7, 17.4, 2)
  m.caja(27, 30, B + 14.6, B + 17.2, 3081.2, 3141.6, PIEDRA).caja(26.4, 29.4, B + 17.2, B + 17.3, 3081.2, 3141.6, OSCURA)
  const SUR: [Punto, Punto] = [[3095.3, -3148.5], [3163.5, -3147.5]], f = t.lienzo('muro', SUR), v = t.lienzo('vidrio', SUR), L = f.largo
  v.bloque(0.5, L - 17, B + 6.6, B + 11, 0.05, 0.2, '#465860'); f.bloque(0, L - 17, B + 5.9, B + 6.6, 0, 0.9, BLANCO).bloque(0, L - 17, B + 11, B + 11.7, 0, 0.9, BLANCO)
  for (let i = 0; i < 17; i++) f.bloque(0.5 + i * 3.1, 0.7 + i * 3.1, B + 6.6, B + 11, 0.2, 0.4, '#d9d3c6')
  for (let i = 0; i < 6; i++) { v.bloque(2 + i * 8.4, 8.6 + i * 8.4, B, B + 4.2, 0.05, 0.15, VIDRIO); f.bloque(2 + i * 8.4, 8.6 + i * 8.4, B + 4.3, B + 5.3, 0.05, 0.35, i % 3 === 1 ? '#9a3a30' : '#d8cdb6') }
  f.bloque(L - 17, L, B - 3, B + 16.8, 0, 1, CREMA).bloque(L - 17.2, L + 0.2, B + 16.8, B + 17.3, -0.5, 1.2, BLANCO)
  for (const a of [L - 13.4, L - 6.6]) { v.bloque(a - 1.7, a + 1.7, B + 6, B + 14.6, 1, 1.1, VIDRIO); f.bloque(a - 0.08, a + 0.08, B + 6, B + 14.6, 1.1, 1.2, BLANCO).bloque(a - 1.7, a + 1.7, B + 10, B + 10.4, 1.1, 1.2, BLANCO) }
  v.bloque(L - 15, L - 2, B, B + 4.4, 1, 1.1, VIDRIO); f.bloque(L - 15.6, L - 1.4, B + 4.5, B + 5.2, 1, 2.2, '#9a3a30')
  // Local de piedra con un solo arco, junto al bloque crema del poniente
  const TAIL: [Punto, Punto] = [[2968.8, -3192.3], [2989.1, -3187.1]]; conArcos(TAIL, 8.5, t.lienzo('muro', TAIL).largo, 16.2, 1)
  t.lienzo('vidrio', TAIL).bloque(2, 6.6, B + 6.4, B + 11, 0.06, 0.12, '#46545a').bloque(2, 6.6, B, B + 4, 0.06, 0.12, VIDRIO)

  // Membrana arqueada de la plaza oriente, con sus costillas
  const c = new Caras(), M = (u: number, w: number): P3 => { const q = Math.abs(Math.sin(u * Math.PI * 4)); return [3184 + 57 * u, B + 13.5 + 8.6 * Math.sin(Math.PI * u) ** 0.75 + 1.1 * q * Math.sin(Math.PI * w) - 2.2 * (2 * w - 1) ** 2, 3040.5 + 25 * w + (w < 0.5 ? 1 : -1) * 1.8 * q * Math.abs(2 * w - 1)] }
  for (let i = 0; i < 32; i++) for (let j = 0; j < 8; j++) c.cuad(M(i / 32, j / 8), M(i / 32, (j + 1) / 8), M((i + 1) / 32, (j + 1) / 8), M((i + 1) / 32, j / 8), '#f8f6f0')
  for (let i = 0; i <= 4; i++) for (let j = 0; j < 8; j++) { const a = M(i / 4, j / 8), b = M(i / 4, (j + 1) / 8); a[1] += 0.12; b[1] += 0.12; barra(m, a, b, 0.2, '#e9dfc9', 5) }
  for (let i = 0; i <= 4; i++) for (const w of [0, 1]) { const p = M(i / 4, w); barra(m, [p[0], B - 0.5, p[2] + (w ? 2 : -0.2)], [p[0], p[1] + 2.4, p[2] - (w ? 1 : 0)], 0.28, '#e9dfc9', 7, 0.18) }
  // Marquesina blanca sobre columnas en V, entre el cuerpo central y el pabellón
  const T = (x: number, n: number): P3 => [x, B + 12.6 + (n + 3143) * -0.06 + (x - 3176) * 0.05, -n]
  c.cuad(T(3165.5, -3131), T(3165.5, -3156), T(3186.8, -3156), T(3186.8, -3131), BLANCO)
  c.pon(m)
  for (const [p, q] of [[[3165.5, -3131], [3165.5, -3156]], [[3165.5, -3156], [3186.8, -3156]], [[3186.8, -3156], [3186.8, -3131]], [[3165.5, -3131], [3186.8, -3131]], [[3172.6, -3131], [3172.6, -3156]], [[3179.7, -3131], [3179.7, -3156]]] as [Punto, Punto][]) { const a = T(...p), b = T(...q); a[1] -= 0.3; b[1] -= 0.3; barra(m, a, b, 0.28, BLANCO, 6) }
  for (const x of [3169.5, 3182.8]) for (const n of [-3135, -3143.5, -3152]) for (const [dx, dn] of [[-3.4, -3], [3.4, -3], [3.4, 3], [-3.4, 3]]) { const p = T(x + dx, n + dn); p[1] -= 0.3; barra(m, [x, B - 0.5, -n], p, 0.2, BLANCO, 6) }
  // Vela chica del paso entre las dos tiendas del poniente
  const vela = new Caras(), Q = [[2985, -3172, 10.5], [2999, -3185, 8], [3000, -3166, 11], [2987, -3158, 8.4]], V = (u: number, w: number): P3 => { const k = [(1 - u) * (1 - w), u * (1 - w), u * w, (1 - u) * w], g = (i: number) => k.reduce((s, z, j) => s + z * Q[j][i], 0), x = g(0), n = g(1), h = 0.5 * Math.max(4 * u * (1 - u) * Math.abs(2 * w - 1), 4 * w * (1 - w) * Math.abs(2 * u - 1)); return [x + (2992.7 - x) * h * 0.4, B + g(2), -(n + (-3170 - n) * h * 0.4)] }
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) vela.cuad(V(i / 7, j / 7), V((i + 1) / 7, j / 7), V((i + 1) / 7, (j + 1) / 7), V(i / 7, (j + 1) / 7), '#f8f6f0')
  vela.pon(m)
  for (const [x, n, h] of Q) barra(m, [x + (x - 2992.7) * 0.12, B - 0.5, -(n + (n + 3170) * 0.12)], [x, B + h + 0.8, -n], 0.2, '#e9dfc9', 6, 0.13)
}

export const OBRAS: Obra[] = [
  { id: 'estadio-venustiano-carranza', centro: [2540, -234], uso: Uso.vestibulo, haz: t => t.aparte(2540, -233.7, 312.1, carranza) },
  { id: 'arboles-venustiano-carranza', centro: [2540, -234], haz: arboleda },
  { id: 'espacio-las-americas', centro: [3610, -1480], uso: Uso.tienda, haz: americas },
  { id: 'estacionamiento-escala-morelia', centro: [4190, -1700], haz: escala },
  { id: 'terminal-de-autobuses', centro: [-3545, 1890], uso: Uso.vestibulo, haz: terminal },
  { id: 'estadio-morelos', centro: [-4317.5, 1815], uso: Uso.vestibulo, haz: t => t.aparte(-4317.5, 1815, 185.9, morelos) },
  { id: 'paseo-altozano-sur', centro: [3125, -3130], uso: Uso.tienda, haz: altozano },
]
