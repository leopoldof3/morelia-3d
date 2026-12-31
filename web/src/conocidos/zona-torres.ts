import * as THREE from 'three'
import { azar } from '../datos'
import type { Modelo } from '../modelo'
import { lados, type Punto } from '../palacios'
import { cuerpo, dosAguas, type Obra, type Taller } from './taller'

type P3 = [x: number, norte: number, alto: number]
type Lado = [Punto, Punto]
const CONCRETO = '#aaa69e', OSCURO = '#2b3036', BLANCO = '#f1f1ee', PISO = '#b7b2a8'

// ── Geometría suelta ──────────────────────────────────────────────

/** Caras planas convexas por sus esquinas; miran hacia afuera del punto `dentro`. */
function caras(m: Modelo, color: string, dentro: P3, ...polis: P3[][]) {
  const pos: number[] = [], V = (q: P3) => new THREE.Vector3(q[0], q[2], -q[1])
  for (const p of polis) for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[0], p[i], p[i + 1]].map(V), bien = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().sub(V(dentro))) > 0
    for (const q of bien ? [a, b, c] : [a, c, b]) pos.push(q.x, q.y, q.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  return m.add(g, color)
}
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1])
  const g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
const lerp = (a: Punto, b: Punto, s: number): Punto => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]
/** Contorno de x0 a x1 y de n0 a n1 (norte), en ejes propios. */
const caja = (x0: number, x1: number, n0: number, n1: number): Punto[] => [[x0, n0], [x1, n0], [x1, n1], [x0, n1]]
/** Piso firme que asoma apenas sobre el punto más alto del terreno. */
function firme(t: Taller, contorno: Punto[], color = PISO) {
  const y = Math.max(...contorno.map(p => t.suelo(...p))) + 0.12
  for (const l of lados(contorno)) { const m = t.lienzo('liso', l); m.bloque(0, m.largo, y - 4, y, -0.4, 0, color) }
  t.losa('liso', contorno, y, color)
  return y
}

type Cortina = { y0: number; piso: number; pisos: number; vidrio: string; /** antepecho por piso */ banda: string; alto?: number; canto?: string; vuelo?: number; a0?: number; a1?: number }
/** Muro cortina: un paño de vidrio con su antepecho de otro tono y el canto de la losa en cada piso. */
function cortina(t: Taller, lado: Lado, c: Cortina) {
  const v = t.lienzo('vidrio', lado), m = t.lienzo('muro', lado), a0 = c.a0 ?? 0, a1 = c.a1 ?? v.largo, h = c.alto ?? 1.1, H = c.y0 + c.piso * c.pisos
  v.bloque(a0, a1, c.y0, H, -0.4, 0, c.vidrio)
  for (let i = 0; i <= c.pisos; i++) {
    const y = c.y0 + i * c.piso
    if (i < c.pisos) v.bloque(a0, a1, y, y + h, 0, 0.05, c.banda)
    if (c.canto) m.bloque(a0 - 0.03, a1 + 0.03, y - 0.14, y + 0.14, 0, c.vuelo ?? 0.14, c.canto)
  }
  return H
}

/** Copa irregular: una esfera con bultos. */
function copa(r: number, h: number, semilla: number, fina = 1) {
  const g = new THREE.IcosahedronGeometry(1, fina), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], f = 1 + 0.16 * Math.sin(x * 5 + y * 4 + semilla) * Math.cos(z * 5 - y * 3 + semilla); p.setXYZ(i, x * f, y * f, z * f) }
  g.computeVertexNormals()
  return g.scale(r, h, r)
}
/** Pino de ramas abiertas, por pisos cada vez más chicos. */
function pino(t: Taller, x: number, n: number, y: number, alto: number) {
  const K = ['#75905a', '#688350', '#829c64'], s = x * 3.7 + n
  t.liso.prisma(0.2, 6, y - 0.5, y + alto * 0.94, x, -n, '#7a6552', 0.05)
  for (let i = 0; i < 30; i++) {
    const u = i / 29, r = alto * (0.24 - 0.2 * u) * (0.8 + 0.35 * Math.sin(i * 5.3 + s)), a = i * 2.4 + s
    t.liso.add(copa(r * 0.62, alto * (0.042 - 0.012 * u), s + i, 0), K[i % 3], x + Math.cos(a) * r * 0.62, y + alto * (0.22 + 0.76 * u), -n + Math.sin(a) * r * 0.62)
  }
}
/** Ciprés delgado. */
function cipres(t: Taller, x: number, n: number, y: number, alto: number) {
  t.liso.prisma(0.14, 5, y - 0.5, y + alto * 0.2, x, -n, '#6b5646').add(copa(alto * 0.11, alto * 0.47, x), '#4a6342', x, y + alto * 0.54, -n)
}
/** Encino o fresno de copa redonda. */
function encino(t: Taller, x: number, n: number, y: number, alto: number) { t.arbol(x, n, alto, 1, y) }

// ── Belco Tower ───────────────────────────────────────────────────

/** Hexágono alargado: el frente curvo mira al suroeste y la espalda de concreto al noreste.
 * La planta sale de cruzar dos fotos de dron con las torres de Altozano y el Hotel One como referencia. */
function belco(t: Taller) {
  const PB = 6, P = 4.1, N = 21, H = PB + P * N, V = '#6fb0b8', B = '#a3d0d3', CANTO = '#c9c2b8'
  const A: Punto = [-18.9, 0], Q: Punto = [-18.9, -6.8], R: Punto = [-9.8, -15.6], S: Punto = [9.8, -15.6], C: Punto = [18.9, -6.8], D: Punto = [18.9, 0], K: Punto = [0, -25.1]
  const arriba = { y0: PB, piso: P, pisos: N, vidrio: V, banda: B, canto: CANTO }
  for (const l of [[A, Q], [Q, R], [R, S], [S, C], [C, D]] as Lado[]) cortina(t, l, arriba)
  // Los pisos bajos llenan la esquina de la avenida y se recogen en un plano inclinado
  const y7 = PB + P * 6, y3 = PB + P * 2, dentro: P3 = [0, -8, 10]
  caras(t.vidrio, '#8cc3c8', dentro, [[...R, y7], [...S, y7], [...K, y3]])
  caras(t.vidrio, V, dentro, [[...R, PB], [...K, PB], [...K, y3], [...R, y7]], [[...S, PB], [...K, PB], [...K, y3], [...S, y7]])
  for (const [q, r, izq] of [[Q, R, false], [C, S, true]] as const) {
    const corto = Math.hypot(r[0] - q[0], r[1] - q[1]), largo = Math.hypot(K[0] - r[0], K[1] - r[1]), l: Lado = izq ? [K, q] : [q, K], v = t.lienzo('vidrio', l), m = t.lienzo('muro', l), L = corto + largo
    v.bloque(0, L, -3, PB - 1.2, -0.4, -0.1, '#4f7f88')
    m.bloque(0, L, PB - 1.2, PB, -0.4, 0.2, CONCRETO)
    for (let i = 0; i <= 6; i++) {
      const y = PB + i * P, sale = (h: number) => corto + largo * Math.min(1, Math.max(0, (y7 - h) / (y7 - y3))), e = sale(y), g = sale(y + 1.1)
      const tramo = (a: number): [number, number] => izq ? [L - a, L - corto] : [corto, a]
      if (g > corto + 0.3) v.bloque(...tramo(g), y, y + 1.1, 0, 0.05, B)
      if (e > corto + 0.3) m.bloque(...tramo(e), y - 0.14, y + 0.14, 0, 0.14, CANTO)
    }
    for (let i = 0; i <= 5; i++) m.bloque(L * i / 5 - 0.35, L * i / 5 + 0.35, -3, PB, -0.5, 0.12, CONCRETO)
  }
  for (const l of [[A, Q], [C, D]] as Lado[]) { const v = t.lienzo('vidrio', l), m = t.lienzo('muro', l); v.bloque(0, v.largo, -3, PB, -0.4, -0.1, '#4f7f88'); m.bloque(0, v.largo, PB - 1.2, PB, -0.3, 0.1, CONCRETO) }
  // Espalda: losas y columnas a la vista, y el núcleo ciego partido por una ranura
  const m = t.lienzo('muro', [D, A]), v = t.lienzo('vidrio', [D, A]), L = m.largo
  v.bloque(0, L, -3, H, -2.2, -1.2, '#4c6468')
  for (let i = 0; i <= N; i++) { const y = PB + i * P; m.bloque(0, L, y - 0.75, y + 0.25, -1.6, 0, i % 2 ? CONCRETO : '#b2aea6') }
  for (const [a, w] of [[0.4, 0.8], [6.5, 0.8], [8.7, 0.3], [11.2, 0.3], [13.7, 0.6], [25.9, 0.6], [28.8, 0.3], [31.8, 0.8], [L - 0.4, 0.8]]) m.bloque(a - w / 2, a + w / 2, -3, H, -1.5, -0.06, '#a09c95')
  // En los dos extremos cada claro lleva antepecho de vidrio
  for (const [a0, a1] of [[0.8, 6.1], [32.2, L - 0.8]]) for (let i = 0; i < N; i++) v.bloque(a0, a1, PB + i * P + 0.25, PB + i * P + 1.35, -0.5, -0.35, '#86b4ba')
  m.bloque(13.7, 19.3, -3, H + 0.9, -4, 0.35, '#b0aca4').bloque(20.2, 25.8, -3, H + 3.8, -4, 0.35, '#b6b2aa')
  v.bloque(19.3, 20.2, -3, H, -1, -0.1, '#5f7c82')
  for (let i = 0; i <= N; i++) m.bloque(19.3, 20.2, PB + i * P - 0.9, PB + i * P + 0.9, -0.5, 0.22, CONCRETO)
  // Azotea
  const planta = [A, Q, R, S, C, D]
  t.losa('muro', planta, H + 0.02, '#b9b3a6')
  for (const l of lados(planta)) { const q = t.lienzo('muro', l); q.bloque(0, q.largo, H - 0.2, H + 0.9, -0.45, 0.16, '#b5afa5') }
  t.muro.caja(11.6, 7, H, H + 3.8, -7.1, 3.6, '#a8a299').caja(5.6, 4, H, H + 3.6, 5.6, 9, CONCRETO)
  // El claro del piso alto, y la escalera a un costado
  t.vidrio.caja(4.6, 0.3, H + 0.7, H + 3, -9.9, 0.02, '#4c6468')
  for (let i = 0; i < 9; i++) t.muro.caja(0.42, 1.2, H + i * 0.41, H + i * 0.41 + 0.16, -13.4 - (8 - i) * 0.4, 4.4, '#5b6064')
  // Armadura de fierro al frente, bajo el helipuerto
  for (const y of [H + 1, H + 2.1]) t.muro.caja(15, 0.16, y, y + 0.16, 0, 15.3, '#c4c1ba')
  for (let i = 0; i < 10; i++) viga(t.muro, [-7.5 + i * 1.5, -15.3, i % 2 ? H + 2.1 : H + 1.1], [-6 + i * 1.5, -15.3, i % 2 ? H + 1.1 : H + 2.1], 0.1, 0.1, '#c4c1ba')
  // Helipuerto sobre su cono de puntales, con el aro de seguridad más ancho que el disco
  const hz = 7.8, hy = H + 5.1
  t.muro.prisma(8.1, 32, hy, hy + 0.7, 0, hz, '#e9e7e0').prisma(7.8, 32, hy + 0.7, hy + 0.76, 0, hz, '#f4f2ec').prisma(3.4, 12, H, hy, 0, hz, '#8b8780', 6.4)
  t.muro.add(new THREE.TorusGeometry(9.8, 0.16, 6, 40).rotateX(Math.PI / 2), '#6b7074', 0, hy + 0.9, hz)
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, s = Math.sin(a), c = Math.cos(a)
    viga(t.muro, [s * 8, -hz - c * 8, hy + 0.35], [s * 9.8, -hz - c * 9.8, hy + 0.9], 0.14, 0.14, '#6b7074')
    if (i % 2) viga(t.muro, [s * 3.6, -hz - c * 3.6, H], [s * 7.4, -hz - c * 7.4, hy], 0.45, 0.45, '#c4c1ba')
  }
}

// ── Hospital Victoria ─────────────────────────────────────────────

/** Bloque de paneles grises con las esquinas facetadas; al sur y al oriente, vidrio de hojas de varios tonos.
 * En ejes propios el sur es el frente: x de −8.5 a 8.5 y norte de 0 a 52. */
function victoria(t: Taller) {
  const PB = 5.2, P = 3.85, N = 14, Y = PB + P * N, H = Y + 3.2, F = 52, W = 8.5, r = azar(2800), GRIS = '#8e9294', CLARO = '#a9aeb0', SOMBRA = '#73787a'
  const c: P3 = [0, 25, 20], hojas = ['#b7cfc2', '#c9cdb6', '#a3bcb1', '#9db5ac', '#c5d3cc', '#5f7a7c']
  const frente = (l: Lado, a0: number, largo: number, orilla = (_: number) => largo) => {
    const v = t.lienzo('vidrio', l), m = t.lienzo('muro', l)
    for (let i = 0; i < N; i++) {
      const y = PB + i * P, a1 = orilla(y + P)
      for (let a = a0; a < a1 - 0.4;) {
        const w = Math.min(a1 - a, 1.6 * (2 + Math.floor(r() * 4))), k = hojas[Math.floor(r() * hojas.length)]
        v.bloque(a, a + w, y + 0.35, y + P - 0.25, 0, 0.06, k)
        a += w
      }
      m.bloque(a0, a1, y - 0.16, y + 0.22, 0, 0.2, '#dfe5e0')
    }
    // Vestíbulo de dos alturas
    m.bloque(a0, orilla(PB), PB - 0.6, PB, 0, 0.5, '#d9dcda')
  }
  // La arista del noreste se inclina: arriba el vidrio acaba nueve metros antes que abajo
  const n9 = F - 9, corte = (y: number) => y < H - 15 ? F - 9 * (y + 3) / (H - 12) : n9
  // Los paneles grises entran en diagonal sobre el vidrio: abajo la fachada llega entera a la esquina, arriba se recorta
  const surO: Punto = [-W, 0], surE: Punto = [W, 0], norE: Punto = [W, F], norO: Punto = [-W, F]
  t.lienzo('vidrio', [surO, surE]).bloque(0, W * 2, -3, H - 1.2, -0.4, 0, '#8fa9a0')
  frente([surO, surE], 0, W * 2)
  caras(t.vidrio, '#8fa9a0', c, [[W, 0, -3], [W, F, -3], [W, n9, H - 15], [W, 0, H - 15]], [[W, 0, H - 15], [W, n9, H - 15], [W, n9, H - 8], [W, 0, H - 8]])
  caras(t.vidrio, '#a7c0b6', c, [[W, 0, H - 8], [W, n9, H - 8], [W, n9, H - 1.3], [W, 0, H - 1.3]])
  frente([surE, norE], 0, F, corte)
  t.lienzo('muro', [surE, norE]).bloque(0, 27, H - 4.45, H - 4.05, 0, 0.2, '#dfe5e0')
  // Remate gris del oriente: triángulo largo que baja hacia el norte
  const E = W + 0.32
  caras(t.muro, CLARO, c, [[E, F - 26, H], [E, n9, H], [E, n9, H - 15]])
  caras(t.muro, CLARO, [E - 0.1, F - 26, H - 20], [[W - 0.2, F - 26, H], [E, F - 26, H], [E, n9, H - 15], [W - 0.2, n9, H - 15]])
  // Esquina noreste en facetas
  const PT: P3 = [E, n9, H], M: P3 = [E, n9, H - 15], NT: P3 = [0, F + 0.3, H], NB: P3 = [0, F + 0.3, -3], BB: P3 = [E, F, -3]
  caras(t.muro, SOMBRA, c, [PT, NT, M])
  caras(t.muro, GRIS, c, [NT, NB, BB], [NT, BB, M])
  caras(t.muro, GRIS, c, [M, BB, [E, n9 + 3, -3]])
  // Ranuras sueltas de luz a lo largo de la arista
  for (const [s, h, y] of [[0.32, 5, 46], [0.42, 3.4, 40], [0.3, 4.6, 34], [0.22, 3, 28], [0.34, 3.6, 22], [0.2, 2.6, 17]]) {
    const x = E * (1 - s) - 0.3, n = n9 + (F - n9) * (0.35 + s * 0.9)
    t.vidrio.caja(0.3, 1.2, y, y + h, x + 0.9, -n, '#c9d6d6', -0.8)
  }
  // Norte y poniente: paneles, con la esquina suroeste recortada arriba
  caras(t.muro, GRIS, c, [[0, F + 0.3, -3], [0, F + 0.3, H], [-W, F, H], [-W, F, -3]])
  const SM: P3 = [-W - 0.3, 0, H - 9], ST: P3 = [-W + 4.2, -0.35, H + 1.6], WT: P3 = [-W - 0.3, 17, H]
  caras(t.muro, CLARO, c, [ST, SM, WT])
  caras(t.muro, GRIS, c, [[-W - 0.3, 0, -3], SM, WT, [-W - 0.3, F, H], [-W - 0.3, F, -3]])
  caras(t.muro, CLARO, c, [[-W - 0.3, -0.35, H - 9], ST, [-W - 0.3, -0.35, H - 1.3]])
  for (let i = 0; i < 9; i++) t.vidrio.caja(0.3, 0.45, 12 + i * 4.3, 15 + i * 4.3, -W - 0.22, -(17 + i * 1.9 + (i % 2) * 2.2), '#5f696d')
  // Azotea: terraza con alberca roja al sur, celdas solares y equipo
  const quiebre: Punto = [W, n9], punta: Punto = [0, F]
  t.losa('muro', [surO, surE, quiebre, punta, norO], Y + 0.02, '#b9b8b2')
  const baran = t.lienzo('vidrio', [surO, surE])
  baran.bloque(4.4, W * 2, H - 1.2, H + 0.5, -0.3, -0.2, '#bcd3d0')
  t.muro.caja(7.6, 8.6, Y, Y + 1.1, -1.7, -7, '#b5202c').caja(5.8, 6.8, Y + 1.1, Y + 1.16, -1.7, -7, '#7c1a26')
  t.muro.caja(4.6, 15, Y + 2.7, Y + 3.1, 5.5, -9, '#ecebe6').caja(0.25, 14.6, Y, Y + 2.7, 3.4, -9, '#d9d8d3').caja(10.6, 15, Y, Y + 3.3, 1.6, -26, '#d7d6d0')
  t.vidrio.caja(10, 14.4, Y + 3.3, Y + 3.5, 1.6, -26, '#27313c').caja(8, 5, Y + 1.4, Y + 1.7, 2.4, -38, '#3c5478')
  t.muro.caja(6, 5, Y, Y + 2.6, -3.5, -44, '#c4c3bd')
  for (const l of [[surE, quiebre], [quiebre, punta], [punta, norO], [norO, surO]] as Lado[]) { const q = t.lienzo('muro', l); q.bloque(0, q.largo, Y - 0.4, H - 1.25, -0.5, -0.42, '#aeb1b0') }
}

// ── Santuario del Santo Niño de la Salud ──────────────────────────

/** Trazos de las letras del letrero, en una cuadrícula de 4 por 6. */
const LETRAS: Record<string, number[][]> = {
  A: [[0, 0, 2, 6], [2, 6, 4, 0], [0.8, 2, 3.2, 2]], D: [[0, 0, 0, 6], [0, 6, 4, 4.4], [4, 4.4, 4, 1.6], [4, 1.6, 0, 0]], E: [[0, 0, 0, 6], [0, 6, 4, 6], [0, 3, 3.2, 3], [0, 0, 4, 0]], I: [[2, 0, 2, 6]],
  L: [[0, 6, 0, 0], [0, 0, 4, 0]], N: [[0, 0, 0, 6], [0, 6, 4, 0], [4, 0, 4, 6]], O: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 0], [4, 0, 0, 0]], R: [[0, 0, 0, 6], [0, 6, 4, 6], [4, 6, 4, 3], [4, 3, 0, 3], [1.8, 3, 4, 0]],
  S: [[4, 6, 0, 6], [0, 6, 0, 3], [0, 3, 4, 3], [4, 3, 4, 0], [4, 0, 0, 0]], T: [[0, 6, 4, 6], [2, 0, 2, 6]], U: [[0, 6, 0, 0], [0, 0, 4, 0], [4, 0, 4, 6]], Ñ: [[0, 0, 0, 5], [0, 5, 4, 0], [4, 0, 4, 5], [1, 6.4, 3, 6.4]],
}
function santoNino(t: Taller) {
  const M = '#f6dcbd', RUST = '#e0cba6', MARCO = '#f8e4cd', y = 0.6, X0 = -12.2, XT = 6.3, alto = 11.7, pico = 13.6, xp = X0 + 18.5 * 0.62
  const perfil = [[X0, 0], [XT, 0], [XT, pico - 0.25], [xp, pico], [X0, alto]].map(p => new THREE.Vector2(p[0], p[1] - 0))
  const c = t.cantera, F = 47
  // Nave con el mismo perfil del frente
  c.add(new THREE.ExtrudeGeometry(new THREE.Shape([[X0 + 0.1, -4], [XT, -4], [XT, pico - 0.9], [xp, pico - 0.7], [X0 + 0.1, alto - 0.7]].map(p => new THREE.Vector2(p[0], p[1]))), { depth: F - 4.4, bevelEnabled: false }), '#ecd3b6', 0, y, -F - 0.6)
  // El pórtico entra cuatro metros bajo el coro
  c.add(new THREE.ExtrudeGeometry(new THREE.Shape([[X0 + 0.1, -4], [-6.6, -4], [-6.6, 3.4], [5.4, 3.4], [5.4, -4], [XT, -4], [XT, pico - 0.9], [xp, pico - 0.7], [X0 + 0.1, alto - 0.7]].map(p => new THREE.Vector2(p[0], p[1]))), { depth: 4.38, bevelEnabled: false }), '#ecd3b6', 0, y, -4.99)
  c.caja(12, 4.4, -2, y, -0.6, -2.7, '#cbb8a6')
  t.liso.add(new THREE.ExtrudeGeometry(new THREE.Shape([[X0 - 0.2, alto - 0.7], [xp, pico - 0.7], [XT, pico - 0.9], [XT, pico - 0.6], [xp, pico - 0.4], [X0 - 0.2, alto - 0.4]].map(p => new THREE.Vector2(p[0], p[1]))), { depth: F - 0.6, bevelEnabled: false }), '#b9b2a8', 0, y, -F - 0.3)
  for (let i = 0; i < 6; i++) for (const s of [0, 1]) t.lienzo('cantera', s ? [[XT, 4], [XT, F]] : [[X0 + 0.1, F], [X0 + 0.1, 4]]).vano(4 + i * 6.6, 1.5, y + 4.5, y + 8.5, { marco: MARCO })
  // Frente calado: tres arcos con mampostería al fondo y el pórtico abajo
  const s = new THREE.Shape(perfil), ejes: [number, number][] = [[-4.95, 11], [-0.7, 11.8], [3.5, 11.1]], w = 1.8
  for (const [x, h] of ejes) { const p = new THREE.Path(); p.moveTo(x - w, 3.7).lineTo(x - w, h - w).absarc(x, h - w, w, Math.PI, 0, true).lineTo(x + w, 3.7).closePath(); s.holes.push(p) }
  s.holes.push(new THREE.Path([[-6.6, 0], [-6.6, 3.1], [5.4, 3.1], [5.4, 0]].map(p => new THREE.Vector2(p[0], p[1]))))
  c.add(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false, curveSegments: 12 }), M, 0, y, -0.6)
  t.tosco.caja(12.6, 0.3, y + 3.5, y + 12, -0.7, -0.5, RUST)
  c.caja(12, 3.9, y + 3.12, y + 3.38, -0.6, -2.6, '#a89584').caja(12, 0.3, y, y + 3.1, -0.6, -4.7, '#8d786a')
  for (const x of [-2.9, 1.1]) c.caja(0.7, 0.7, y - 1, y + 3.1, x, -0.3, '#ddd0c6')
  for (const x of [-4.7, -0.9, 3.2]) c.caja(2.6, 0.12, y, y + 2.7, x, -4.45, '#4a3126')
  for (const [x, h] of ejes) for (let i = 0; i < 9; i++) {
    const q = y + 4.2 + i * 0.78
    if (q > y + h - 1) break
    for (const dx of i % 2 ? [-1.15, 0.05, 1.2] : [-0.6, 0.65]) i % 3 === 1 ? c.caja(0.2, 0.16, q, q + 0.62, x + dx, -0.32, '#3d322e') : c.caja(0.62, 0.16, q, q + 0.2, x + dx, -0.32, '#3d322e')
  }
  // Junta que baja por los apoyos entre arco y arco
  for (const x of [-2.82, 1.4]) c.caja(0.1, 0.06, y + 3.4, y + 9.4, x, 0.02, '#b89f8b')
  // Letrero que sigue la línea del techo
  const texto = 'SANTUARIO DEL SANTO NIÑO DE LA SALUD', e = 0.076, paso = 0.33
  ;[...texto].forEach((k, i) => {
    const x = -6.1 + i * paso, b = y + (x < xp ? alto + (pico - alto) * (x - X0) / (xp - X0) : pico - 0.25 * (x - xp) / (XT - xp)) - 1.05
    for (const [x0, y0, x1, y1] of LETRAS[k] ?? []) viga(c, [x + x0 * e * 0.8, -0.07, b + y0 * e], [x + x1 * e * 0.8, -0.07, b + y1 * e], 0.08, 0.06, '#8e2b2b')
  })
  // Cruz de piedra con medio halo
  c.caja(0.34, 0.34, y + pico - 0.2, y + pico + 2.5, xp, -0.3, '#a8978b').caja(1.2, 0.34, y + pico + 1.5, y + pico + 1.85, xp, -0.3, '#a8978b')
  c.add(new THREE.TorusGeometry(1.5, 0.05, 5, 18, Math.PI), '#5b4f4a', xp, y + pico + 1.6, -0.3)
  // Torre: marco liso, paño hundido con ranuras, y una sola campana
  const tx = 9.25, T = 22, a = 5.9 / 2
  for (const q of [-1, 1]) c.caja(1.2, 5.2, -4, y + T, tx + q * (a - 0.6), -2.2, M)
  t.tosco.caja(3.6, 4.6, -4, y + 17.2, tx, -2.2, RUST)
  c.caja(3.6, 5.1, -4, y + 1.1, tx, -2.2, M)
  const h = new THREE.Shape([[-1.75, 17.2], [1.75, 17.2], [1.75, T], [-1.75, T]].map(p => new THREE.Vector2(p[0], p[1]))), hueco = new THREE.Path()
  hueco.moveTo(-1.45, 17.4).lineTo(-1.45, 19.8).absarc(0, 19.8, 1.45, Math.PI, 0, true).lineTo(1.45, 17.4).closePath()
  h.holes.push(hueco)
  c.add(new THREE.ExtrudeGeometry(h, { depth: 5.1, bevelEnabled: false, curveSegments: 10 }), M, tx, y, -4.75)
  dosAguas(c, 5.9, 5.2, y + T, 0.45, tx, -2.2, '#a8978b', 0.15)
  c.add(new THREE.CylinderGeometry(0.28, 0.72, 1.1, 12), '#4d4a40', tx, y + 19, -1.2).caja(2.9, 0.16, y + 19.6, y + 19.8, tx, -1.2, '#4b4542')
  for (let i = 0; i < 12; i++) for (const q of [-0.62, 0.62]) { const z = y + 2.2 + i * 1.25; i % 2 ? c.caja(0.2, 0.12, z, z + 0.75, tx + q, 0.13, '#3d322e') : c.caja(0.72, 0.12, z, z + 0.24, tx + q, 0.13, '#3d322e') }
  // Marquesina de herrería sobre la entrada
  for (const x of [-7, -2.6]) c.caja(0.45, 0.45, -1, y + 2.9, x, 3.2, '#ddd0c6')
  c.caja(5, 3.4, y + 2.9, y + 3.15, -4.8, 1.7, '#cfc4a8').add(new THREE.TorusGeometry(2.3, 0.06, 5, 16, Math.PI), '#3b3a38', -4.8, y + 3.1, 3.3)
  for (let i = 1; i < 6; i++) { const q = i / 6 * Math.PI; viga(c, [-4.8, -3.3, y + 3.1], [-4.8 + Math.cos(q) * 2.3, -3.3, y + 3.1 + Math.sin(q) * 2.3], 0.05, 0.05, '#3b3a38') }
  // Atrio: escalones, barda baja, postes y reja
  for (let i = 0; i < 5; i++) c.caja(9.4, 0.6 * (5 - i) + 5, -2, y - i * 0.16, -4.6, (0.6 * (5 - i) + 5) / 2, i % 2 ? '#bfaea2' : '#c8b8ac')
  t.liso.caja(27, 9.2, -2, 0.1, 0.6, 5, '#b9aca1')
  for (const [x0, x1] of [[-12.6, -9.4], [0.2, 31]]) {
    t.tosco.caja(x1 - x0, 0.45, -2, 0.95, (x0 + x1) / 2, 9.3, RUST)
    const l = t.lienzo('cantera', [[x0, -9.3], [x1, -9.3]]), n = Math.max(1, Math.round((x1 - x0) / 3.6))
    l.reja(0, l.largo, 0.95, 2.5, 0, 0.24)
    for (let i = 0; i <= n; i++) l.bloque(l.largo * i / n - 0.28, l.largo * i / n + 0.28, -2, 2.7, -0.28, 0.28, '#cdbbae').bloque(l.largo * i / n - 0.36, l.largo * i / n + 0.36, 2.7, 2.88, -0.36, 0.36, MARCO)
  }
  // Sacristía baja al poniente
  cuerpo(t, caja(-22.6, X0, 5.5, 27), { y0: 0, y1: 5.2, color: '#ded6cc', techo: '#b9b2a8' })
  for (const [x, z, k] of [[-14.6, 6.6, 9.5], [-13.2, 3.8, 11], [27.4, -6, 8.6], [29.2, -5, 9.4]]) cipres(t, x, -z, 0, k)
  // Casa parroquial blanca, retirada detrás de la torre
  const casa = caja(7.6, 20.5, 17, 25.5)
  cuerpo(t, casa, { y0: 0, y1: 5.4, color: '#efeeea', techo: '#c9c4ba', pretil: 0.5 })
  cuerpo(t, caja(15.6, 20.4, 17.2, 25.3), { y0: 5.4, y1: 7.6, color: '#efeeea', techo: '#c9c4ba', pretil: 0.4 })
  const cf = t.lienzo('liso', [casa[0], casa[1]]), cv = t.lienzo('vidrio', [casa[0], casa[1]])
  for (const a of [5.6, 10.4]) { cf.bloque(a - 0.85, a + 0.85, 1.1, 2.9, 0, 0.08, '#d8d4cb'); cv.bloque(a - 0.7, a + 0.7, 1.25, 2.75, 0, 0.12, '#46535a') }
  cf.bloque(7.5, 8.5, -0.5, 2.4, 0, 0.1, '#5a4233')
  // Jardineras con arbustos a los lados de la escalinata
  for (const [x, r, k] of [[-11.8, 0.8, 0], [-10.6, 1, 1], [1.2, 0.9, 1], [2.6, 0.75, 0], [4, 0.95, 2], [5.6, 0.7, 0]]) t.liso.add(copa(r, r * 0.9, x), ['#55703f', '#64804a', '#8c4a40'][k], x, 1, 8.1)
}

// ── Torre Vista Hermosa ───────────────────────────────────────────

/** En ejes propios el frente es la cara oriente: 35 m de largo por 14.5 de fondo. */
function vistaHermosa(t: Taller) {
  const CAFE = '#7d6a50', CAFE2 = '#6b5a45', NEGRO = '#1d2026', CREMA = '#ece7d8', MOSTAZA = '#c4941f', W = 17.5, F = 14.5, Y0 = 5.4, P = 3.27, N = 20, Y = Y0 + P * N, HE = Y + 8, HO = HE + 4.4
  const m = t.muro, v = t.vidrio
  // Testeros cafés, ciegos, más altos hacia el poniente
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0, -4], [F, -4], [F, HO], [0, HE]].map(p => new THREE.Vector2(...p as Punto))), { depth: 1, bevelEnabled: false })
    m.add(g.rotateY(Math.PI / 2), CAFE, s > 0 ? W - 1 : -W, 0, 0)
    const n = t.lienzo('muro', s > 0 ? [[W, 0], [W, F]] : [[-W, F], [-W, 0]])
    n.bloque(s > 0 ? F * 0.66 : F * 0.34, (s > 0 ? F * 0.66 : F * 0.34) + 0.16, -3, HE - 0.4, 0, 0.05, '#4e4230')
    for (let y = 2; y < HE - 1; y += P) n.bloque(0, F, y, y + 0.1, 0, 0.04, CAFE2)
  }
  // Cubierta inclinada con el mismo revestimiento
  caras(m, CAFE2, [0, F / 2, 20], [[-W - 0.05, -0.1, HE + 0.05], [W + 0.05, -0.1, HE + 0.05], [W + 0.05, F + 0.1, HO + 0.05], [-W - 0.05, F + 0.1, HO + 0.05]])
  m.caja(W * 2, 0.9, HE - 1.1, HE, 0, -0.45, CAFE).caja(W * 2, 0.9, HO - 1.1, HO, 0, -F + 0.45, CAFE)
  m.caja(12, 4, HE + 1.2, HE + 2.6, 1, -5, CAFE2).prisma(0.09, 6, HO - 1, HO + 6, 3, -8, '#8a8a86')
  // Dos pisos de persiana negra en las dos caras largas
  for (const l of [[[-W + 1, 0.8], [W - 1, 0.8]], [[W - 1, F - 0.8], [-W + 1, F - 0.8]]] as Lado[]) {
    const n = t.lienzo('muro', l), q = t.lienzo('vidrio', l), alto = l[0][1] > 5 ? HO - 1 : HE - 1
    q.bloque(0, n.largo, Y0 - 5, alto, -0.5, -0.3, '#3a4147')
    for (let i = 0; i <= 44; i++) n.bloque(i / 44 * n.largo - 0.09, i / 44 * n.largo + 0.09, Y + 0.4, alto, -0.3, 0.15, NEGRO)
    n.bloque(0, n.largo, Y, Y + 0.5, -0.3, 0.5, NEGRO)
  }
  // Cara oriente en cinco franjas: balcón, negro, mostaza, negro, balcón
  const l = t.lienzo('muro', [[-W, 0], [W, 0]]), f = t.lienzo('vidrio', [[-W, 0], [W, 0]])
  for (const [a0, a1] of [[8.2, 13.6], [22.2, 28.2]]) {
    l.bloque(a0, a1, -3, Y, -2.4, -1.5, NEGRO)
    for (const a of [a0 + 0.1, a1 - 0.1]) l.bloque(a - 0.2, a + 0.2, -3, Y + 7, -1.6, -0.1, NEGRO)
    for (let i = 0; i < N; i++) { const y = Y0 + i * P; l.bloque(a0 + 0.3, a1 - 0.3, y - 0.12, y + 0.16, -1.5, -0.5, '#33373d').bloque(a0 + 0.3, a1 - 0.3, y + 1, y + 1.08, -0.6, -0.5, '#4a4f55'); viga(m, [a0 + 0.4 - W, 0.5, y + 0.2], [a1 - 0.4 - W, 0.5, y + P - 0.2], 0.12, 0.2, '#33373d') }
  }
  for (let i = 0; i < N; i++) {
    const y = Y0 + i * P, par = i % 2
    for (const [a0, a1, k] of [[1, 8, 0], [28.4, 34, 1]]) {
      f.bloque(a0, a1, y + 0.2, y + P - 0.1, -1.4, -1.1, '#50626a')
      // El pretil se quiebra: sale de un lado en un piso y del otro en el siguiente
      const izq = (par + k) % 2 ? 1.5 : 0.45, der = (par + k) % 2 ? 0.45 : 1.5
      const s = new THREE.Shape([[a0, 0.95], [a1, 0.95], [a1, -der], [a0 + (a1 - a0) * 0.45, -Math.max(izq, der) * 0.8], [a0, -izq]].map(p => new THREE.Vector2(...p as Punto)))
      m.add(new THREE.ExtrudeGeometry(s, { depth: 1.25, bevelEnabled: false }).rotateX(-Math.PI / 2), CREMA, -W, y - 0.2, 0)
    }
    // Centro: ventana, panel mostaza y losa de balcón
    f.bloque(13.8, 19, y + 0.2, y + P, -0.9, -0.5, '#7d97a0')
    l.bloque(18.6, 22, y + 0.2, y + P, -0.9, -0.2, par ? MOSTAZA : '#b5861a').bloque(13.8, 14.6, y + 0.2, y + P, -0.9, -0.3, MOSTAZA)
    l.bloque(13.8, 22, y - 0.3, y + 0.62, -1, i % 3 === 1 ? 0.95 : 0.55, CREMA)
  }
  // Cara poniente, vista sólo de lejos: franjas claras con tres oscuras
  const o = t.lienzo('muro', [[W, F], [-W, F]]), og = t.lienzo('vidrio', [[W, F], [-W, F]])
  for (const [a0, a1] of [[1, 6.4], [10, 15], [20, 25], [28.6, 34]]) for (let i = 0; i < N; i++) { const y = Y0 + i * P; o.bloque(a0, a1, y - 0.2, y + 0.95, -0.9, 0.1, CREMA); og.bloque(a0, a1, y + 0.95, y + P - 0.2, -0.9, -0.4, '#7d97a0') }
  for (const [a0, a1] of [[6.4, 10], [15, 20], [25, 28.6]]) o.bloque(a0, a1, -3, Y, -0.9, -0.3, NEGRO)
  // Base: losa blanca plegada en voladizo y podio
  m.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-W - 7, 0], [W + 1.5, 1.2], [W + 1.5, 2.1], [-W - 7, 1.3]].map(p => new THREE.Vector2(...p as Punto))), { depth: 5.5, bevelEnabled: false }), BLANCO, 0, 2.4, 0.3)
  m.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-W - 9, -4], [-W, -4], [-W, 1.6], [-W - 9, 0.4]].map(p => new THREE.Vector2(...p as Punto))), { depth: 15, bevelEnabled: false }), '#e6e4dc', 0, 0, -13)
  v.caja(8.6, 14, 1.6, 2.5, -W - 4.4, -5.6, '#4f6772')
  m.caja(10, 17, 2.5, 3.1, -W - 4.6, -5.4, BLANCO)
  t.lienzo('vidrio', [[-W, 0], [W, 0]]).bloque(1, 34, -2, 4.6, -1.2, -0.8, '#5b7078')
  t.liso.caja(W * 2 + 2, 3, -4, 0.4, 0, 1.4, '#22463c')
}
/** Plataforma de cocheras con techos solares, al oriente de la torre y pegada a la loma. */
function cocherasVista(t: Taller) {
  const c: Punto[] = [[5475, -1057], [5502.5, -1053], [5497.5, -1009], [5469.6, -1013.2]], y = t.suelo(5490, -1030) + 1.6, k = (u: number, v: number) => lerp(lerp(c[0], c[1], u), lerp(c[3], c[2], u), v)
  for (const l of lados(c)) { const m = t.lienzo('liso', l); m.bloque(0, m.largo, y - 11, y, -0.5, 0, '#22463c').bloque(-0.1, m.largo + 0.1, y, y + 0.9, -0.5, 0.12, BLANCO) }
  t.losa('muro', c, y + 0.03, '#8f8e8a')
  // Muro blanco que baja en diagonal hacia el acceso
  const [p, q] = [k(-0.1, -0.05), k(1, -0.05)], b = t.suelo(...p)
  caras(t.muro, BLANCO, [5488, -1030, y], [[...p, b - 3], [...q, y - 5], [...q, y + 1.4], [...p, b + 3.4]])
  for (let i = 0; i < 4; i++) {
    const u0 = 0.06 + i * 0.245, esq = [k(u0, 0.05), k(u0 + 0.17, 0.05), k(u0 + 0.17, 0.95), k(u0, 0.95)]
    caras(t.vidrio, '#3c5478', [5488, -1030, y - 50], [[...esq[0], y + 2.7], [...esq[1], y + 3.5], [...esq[2], y + 3.5], [...esq[3], y + 2.7]])
    for (const [a, h] of [[esq[0], 2.7], [esq[1], 3.5], [esq[2], 3.5], [esq[3], 2.7]] as const) t.muro.prisma(0.12, 6, y, y + h, a[0], -a[1], '#dcdad4')
    for (const [a, d, h] of [[esq[0], esq[3], 2.62], [esq[1], esq[2], 3.42]] as const) viga(t.muro, [...a, y + h], [...d, y + h], 0.2, 0.16, '#dcdad4')
    for (let j = 0; j < 9; j++) if ((j * 7 + i * 5) % 4) {
      const a = lerp(lerp(esq[0], esq[3], (j + 0.5) / 9), lerp(esq[1], esq[2], (j + 0.5) / 9), 0.5), col = ['#d9d9d6', '#3b4148', '#8c2f2b', '#7f868c'][(j + i * 3) % 4], g = -9 * Math.PI / 180
      t.liso.caja(3.5, 1.6, y, y + 0.35, a[0], -a[1], '#1c1e20', -g).caja(4.2, 1.75, y + 0.35, y + 0.95, a[0], -a[1], col, -g).caja(2.2, 1.5, y + 0.95, y + 1.45, a[0], -a[1], '#2f363c', -g)
    }
  }
  // Muro de acceso de piedra clara, junto a la glorieta
  const w: Lado = [[5466, -1078], [5492, -1071]], m = t.lienzo('cantera', w), s = Math.max(t.suelo(...w[0]), t.suelo(...w[1]))
  m.bloque(0, m.largo, s - 4, s + 3, -0.6, 0, '#cbb896').bloque(-0.2, m.largo + 0.2, s + 3, s + 3.3, -0.8, 0.2, '#d8c8aa')
}

/** Glorieta de acceso, de rayos de piedra en dos tonos, y la ladera arbolada de atrás. */
function glorietaVista(t: Taller) {
  const [x, n, R, k] = [5542.3, -1079.6, 10.2, 40], pos: number[][] = [[], []]
  const q = (i: number, r: number) => { const a = i / k * Math.PI * 2, p: Punto = [x + Math.cos(a) * r, n + Math.sin(a) * r]; return [p[0], t.suelo(...p) + 0.16, -p[1]] }
  for (let i = 0; i < k; i++) for (const [r0, r1] of [[1.6, 5.8], [5.8, R]]) { const [a, b, c, d] = [q(i, r0), q(i, r1), q(i + 1, r1), q(i + 1, r0)]; pos[i % 2].push(...a, ...b, ...c, ...a, ...c, ...d) }
  pos.forEach((v, i) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals()
    t.liso.add(g, i ? '#a77f63' : '#d9c39a')
  })
  for (let i = 0; i < 24; i++) { const [a, b] = [q(i * k / 24, R + 0.15), q((i + 1) * k / 24, R + 0.15)]; viga(t.cantera, [a[0], -a[2], a[1]], [b[0], -b[2], b[1]], 0.3, 0.5, '#d8cfc0') }
  encino(t, x, n, t.suelo(x, n), 6)
  for (const [a, b, h] of [[5512, -1016, 8], [5519, -1024, 9.5], [5513, -1033, 7.5], [5522, -1038, 10], [5514, -1048, 8], [5527, -1050, 9], [5519, -1058, 7.5], [5509, -1003, 9], [5521, -1008, 8], [5531, -1016, 9.5], [5534, -1030, 8.5], [5530, -1000, 8], [5503, -1068, 5.5], [5483, -1077, 6]]) encino(t, a, b, t.suelo(a, b), h)
}

// ── Fiesta Inn Altozano ───────────────────────────────────────────

/** El frente mira al noroeste: nueve ventanas, la franja naranja y dos ventanas más en cada uno de ocho pisos. */
function fiestaInn(t: Taller) {
  const TOPO = '#8a8078', TOPO2 = '#726a63', W = 33, F = 20, PB = 5.2, P = 3.2, N = 8, H = PB + P * N + 1.2, VERDE = '#8fb0a4', CLARO = '#e8dcc4', NARANJA = '#d16c42'
  const planta = caja(-W, W, 0, F)
  cuerpo(t, planta, { y0: 0, y1: H - 0.8, color: TOPO, clase: 'liso', techo: '#b9b6af' })
  const ventana = (l: Lado, a: number, y: number) => { t.lienzo('muro', l).bloque(a - 0.88, a + 0.88, y + 0.82, y + 2.72, 0, 0.07, CLARO); t.lienzo('vidrio', l).bloque(a - 0.72, a + 0.72, y + 0.95, y + 2.6, 0, 0.12, VERDE) }
  const [frente, poniente, atras, oriente] = [[[-W, 0], [W, 0]], [[W, 0], [W, F]], [[W, F], [-W, F]], [[-W, F], [-W, 0]]] as Lado[]
  const ejes = [...Array.from({ length: 9 }, (_, i) => 2.9 + i * 5.05), 54.6, 61.6]
  for (let i = 0; i < N; i++) {
    const y = PB + i * P
    for (const a of ejes) ventana(frente, a, y)
    for (let k = 0; k < 12; k++) ventana(atras, 3 + k * 5.45, y)
  }
  for (const l of [frente, poniente, atras, oriente]) { const m = t.lienzo('liso', l); for (let i = 0; i <= N; i++) m.bloque(0, m.largo, PB + i * P - 0.05, PB + i * P + 0.05, 0, 0.03, TOPO2) }
  // Franja naranja con marco blanco, de toda la altura, y la caja de instalaciones encima
  const f = t.lienzo('liso', frente), a = 49, n = t.lienzo('vidrio', frente)
  f.bloque(a - 1.05, a + 1.05, PB, H - 1.4, 0, 0.12, BLANCO)
  n.bloque(a - 0.85, a + 0.85, PB + 0.1, H - 1.6, 0.05, 0.2, NARANJA)
  for (let i = 1; i <= N; i++) f.bloque(a - 1, a + 1, PB + i * P - 0.14, PB + i * P + 0.1, 0.1, 0.26, BLANCO)
  t.liso.caja(9, 7, H - 1, H + 1.7, a - W + 3.4, -3.5, TOPO).caja(6, 5, H - 1, H + 1.2, -14, -10, '#a59a8e')
  // Testero poniente: una sola franja vertical de vidrio
  t.lienzo('muro', poniente).bloque(11.4, 13.8, 8, H - 2, 0, 0.08, CLARO); t.lienzo('vidrio', poniente).bloque(11.6, 13.6, 8.2, H - 2.2, 0, 0.14, '#7fa79c')
  for (let i = 1; i < N; i++) t.lienzo('muro', poniente).bloque(11.4, 13.8, PB + i * P + 0.3, PB + i * P + 0.5, 0.1, 0.2, CLARO)
  // Planta baja vidriada bajo la marquesina corrida
  const v = t.lienzo('vidrio', [[-W, -3.6], [W, -3.6]]), g = t.lienzo('liso', [[-W, -3.6], [W, -3.6]])
  v.bloque(0.4, W * 2, -2, 3.2, -0.3, 0, '#8fb3ab')
  for (let k = 0; k <= 22; k++) g.bloque(0.3 + k * 2.98, 0.48 + k * 2.98, 0, 3.2, 0, 0.1, BLANCO)
  t.liso.caja(W * 2 + 3, 6, 3.2, 5, -1.2, 2.4, TOPO).caja(W * 2 + 2.6, 5.6, 5, 5.12, -1.2, 2.4, '#a19a92').caja(W * 2 + 3.2, 0.3, 4.95, 5.25, -1.2, 5.4, '#7a4a38')
  // Pórtico para autos
  t.muro.caja(17, 8.5, 3.6, 4.05, 1, 9, '#8f8a84')
  for (const x of [-6.6, 8.6]) for (const z of [6.2, 12.6]) t.muro.caja(0.55, 0.55, -1, 3.6, x, z, '#a9a49d')
  t.cantera.caja(6.5, 0.5, 0, 2.3, 17, 8, '#cdbfa8')
  // Ala baja al poniente: techo topo grueso, terraza cubierta, vidrio naranja y muro largo de piedra volcánica
  t.liso.caja(15.4, 17, 7, 9.2, W + 7.6, -5.6, TOPO)
  t.liso.caja(0.6, 15, -2, 7, W + 0.4, -6, '#efe6d6').caja(0.9, 0.9, -1, 7, W + 5.6, 1.6, '#efe6d6')
  t.vidrio.caja(8.2, 11.4, 3.6, 7, W + 10.6, -5.8, NARANJA)
  for (let k = 0; k <= 4; k++) t.liso.caja(0.14, 0.14, 3.6, 7, W + 6.6 + k * 2, 0.02, BLANCO)
  t.liso.caja(15, 15, -2, 3.6, W + 7.7, -6.4, '#a89c90')
  t.tosco.caja(20, 0.7, -2, 5, W + 5, 6.2, '#4d4744').caja(0.7, 9.5, -2, 5, W + 14.8, 1.8, '#4d4744')
  t.liso.caja(19, 5, -2, 3.4, W + 5.2, 3.5, '#8a8178')
  // Agaves
  for (let k = 0; k < 9; k++) { const x = W - 3 + k * 2.1, z = 7.6 + (k % 3) * 0.5; for (let j = 0; j < 7; j++) { const q = j * 0.9 + k; viga(t.liso, [x, -z, 0], [x + Math.cos(q) * 0.75, -z + Math.sin(q) * 0.75, 1 + (j % 2) * 0.3], 0.13, 0.05, '#66774f') } }
}

// ── Hospital Ángeles ──────────────────────────────────────────────

/** Barra alta de 63.5 m: el frente largo mira al sureste y el testero ciego al suroeste. */
function hospitalBarra(t: Taller) {
  const B = '#fbfcfd', S = '#e2e4e8', W = 31.75, F = 26, P = 4.15, N = 8, H = P * N + 2.8
  cuerpo(t, caja(-W, W, 0, F), { y0: 0, y1: H - 0.8, color: B, clase: 'liso', techo: '#d9dadb' }, [0])
  const f = t.lienzo('liso', [[-W, 0], [W, 0]]), v = t.lienzo('vidrio', [[-W, 0], [W, 0]]), L = W * 2, x0 = 3.4, w = (L - x0 - 0.8) / 4
  f.bloque(0, L, -3, H, -1.9, -1.05, S)
  // Retícula honda: machones y losas al frente, cada casilla con su ventana larga
  f.bloque(0, x0, -3, H, -1.1, 0, B)
  for (let k = 1; k <= 4; k++) f.bloque(x0 + k * w - 0.75, x0 + k * w + (k === 4 ? 0.8 : 0.55), -3, H, -1.1, 0, B)
  for (let i = 0; i <= N; i++) { const y = i * P; f.bloque(x0, L, i ? y - 0.5 : -3, i === N ? H : y + 0.62, -1.1, i ? -0.03 : 0.02, B) }
  for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) {
    const a = x0 + k * w + 2.1, y = i * P
    v.bloque(a, a + w - 5, y + 1.55, y + 2.85, -1.05, -0.98, '#a9bcc4')
    f.bloque(a - 0.15, a + w - 4.85, y + 1.4, y + 1.55, -1.05, -0.8, '#c3c6cc')
  }
  // Caja negra que sobresale en la tercera crujía, con un árbol adentro
  const a0 = x0 + 2 * w + 0.2, a1 = x0 + 3 * w - 0.6, y0 = 4 * P + 0.3, y1 = 7 * P - 0.2, n = '#2c2b30'
  f.bloque(a0, a1, y0, y1, -0.95, 0.06, '#4a4038')
  for (const [b0, b1, h0, h1] of [[a0, a1, y0, y0 + 0.4], [a0, a1, y1 - 0.4, y1], [a0, a0 + 0.4, y0, y1], [a1 - 0.4, a1, y0, y1]]) f.bloque(b0, b1, h0, h1, 0.06, 2.6, n)
  const ax = (a0 + a1) / 2 - W
  t.liso.prisma(0.12, 5, y0 + 0.4, y0 + 4, ax, 1.3, '#6b5646')
  for (const [dx, dy, r] of [[0, 5.4, 1.7], [-1.2, 4.4, 1.2], [1.3, 4.7, 1.3]]) t.liso.add(copa(r, r, dy).scale(1, 1, 0.62), '#6f8f52', ax + dx, y0 + dy, 1.4)
  // Espalda, sin foto: la misma ventana larga, sobria y al ras, encima del volumen bajo
  const dz = t.lienzo('liso', [[W, F], [-W, F]]), dv = t.lienzo('vidrio', [[W, F], [-W, F]])
  for (let k = 0; k < 6; k++) for (let i = 4; i < N; i++) { const a = 2.6 + k * 10.1, y = i * P; dv.bloque(a, a + 7.6, y + 1.5, y + 2.9, 0, 0.06, '#8fa3ad'); dz.bloque(a - 0.2, a + 7.8, y + 1.3, y + 1.5, 0, 0.2, S) }
  // Testero ciego con ranuras escalonadas
  const e = t.lienzo('liso', [[-W, F], [-W, 0]])
  for (const [a, b, c] of [[14.6, 5.2, 13.8], [16.9, 14.4, 18.6], [16, 26.6, 32.4], [21.4, 18.8, 27.6]]) e.bloque(a - 0.17, a + 0.17, b, c, 0, 0.05, '#6a6f78')
  for (let i = 1; i < 5; i++) e.bloque(0, e.largo, i * 7, i * 7 + 0.05, 0, 0.03, S)
  for (const [x, z] of [[-14, -9], [6, -14], [20, -8]]) t.muro.caja(7, 5, H - 0.8, H + 1.6, x, z, '#e4e5e7')
  // Jardineras de basalto y pinos sobre la banqueta
  t.tosco.caja(12, 1, -2, 1.3, -W + 8, 5.2, '#6f6a66').caja(26, 0.8, -2, 1, 14, 5.6, '#6f6a66')
  t.liso.caja(26, 1.4, 0.6, 1.9, 14, 4.4, '#54693f')
  for (let i = 0; i < 7; i++) { const x = -14 + i * 7; pino(t, x, -7 - (i % 2) * 0.8, 0, 11 + (i * 5 % 4)) }
}
function hospitalBajo(t: Taller) {
  const base = t.base([[2716.5, -3890.6], [2844, -3838]]), B = '#eef0f3'
  // Bloque del norte, casi tan alto como la barra según el satélite
  const norte: Punto[] = [[2796, -3841.5], [2806, -3841.8], [2825.4, -3820.9], [2822.5, -3817.2], [2793.2, -3822.5]]
  for (const l of lados(norte)) { const v = t.lienzo('vidrio', l), L = v.largo; if (L > 12) for (let i = 1; i < 7; i++) v.bloque(2.2, L - 2.2, base + i * 4.15 + 1.5, base + i * 4.15 + 2.9, 0, 0.06, '#8fa3ad') }
  cuerpo(t, norte, { y0: base, y1: base + 31, color: '#e6e8eb', techo: '#d3d4d5' })
  const alaO: Punto[] = [[2716.5, -3890.6], [2706.9, -3837.9], [2749.5, -3830.2], [2757.5, -3883.3]], alaE: Punto[] = [[2757.4, -3882.6], [2749.5, -3830.2], [2793.1, -3822.4], [2796, -3841.5], [2806, -3841.9], [2784, -3866.8], [2782, -3872.5], [2772, -3880.5], [2759.8, -3887.4]]
  const bandas = ['#4f7296', '#2f4a66', '#7a6a5c', '#8fa9bd', '#5b7f9f']
  const [yo, ye] = [base + 16.5, base + 12.6]
  for (const [c, y1] of [[alaO, yo], [alaE, ye]] as const) {
    t.losa('liso', c, y1, '#d9dadb')
    lados(c).forEach((l, i) => {
      const m = t.lienzo('liso', l), v = t.lienzo('vidrio', l), L = m.largo, r = azar(90 + i)
      m.bloque(0, L, base - 3, y1 + 0.8, -0.5, 0, B)
      if (L < 6) { v.bloque(0, L, base + 4.4, y1 - 1.6, 0, 0.12, bandas[1]); return }
      // Tiras horizontales de vidrio en azules, gris y café
      for (let k = 0, y = base + 4.6; y < y1 - 1.7; k++, y += 1.1) for (let a = 0.5; a < L - 0.6;) { const w = Math.min(L - 0.5 - a, 3 + r() * 6); v.bloque(a, a + w, y, y + 1.05, 0, 0.1, bandas[Math.floor(r() * 5)]); a += w }
      m.bloque(-0.4, L + 0.4, y1 - 0.6, y1 + 0.9, 0, 0.7, BLANCO)
      v.bloque(1, L - 1, base, base + 3.6, 0, 0.08, '#3d5262')
    })
  }
  // Marquesina de la entrada, oscura, sobre columnas de piedra
  const mar: Punto[] = [[2761, -3897], [2796, -3891], [2783.8, -3868.6], [2771, -3879], [2759.8, -3886.6]], y = base + 5.6
  t.losa('muro', mar, y + 1.3, '#7b7f86')
  for (const l of lados(mar)) { const m = t.lienzo('muro', l); m.bloque(0, m.largo, y, y + 1.4, -0.5, 0, '#50545c') }
  t.muro.add(new THREE.ShapeGeometry(new THREE.Shape(mar.map(p => new THREE.Vector2(...p)))).rotateX(Math.PI / 2).scale(1, 1, -1), '#8d9096', 0, y, 0)
  for (const [x, n] of [[2765, -3893.5], [2778, -3891.5], [2791, -3888.6]]) t.tosco.caja(1.5, 1.5, base - 2, y, x, -n, '#8a8079', 0.17)
}

// ── Centro Capital Tres Marías ────────────────────────────────────

type Capital = { quiebre: Punto; esquinas: number; bandas: number[]; /** lazo: piso, y de qué lado cierra */ lazo: { piso: number; en: number; derecha: boolean }; pisos: number; remateDerecha: boolean }
/** Torre de oficinas de 43 × 17 m: vidrio gris azulado en dos alas y cintas blancas plegadas que sobresalen. */
function capital(t: Taller, o: Capital) {
  const W = 21.5, P = 3.9, H = o.pisos * P, V = '#4f6673', B = '#76868f', G = '#c9ced1', z = o.esquinas, q = o.quiebre
  const I: Punto = [-W, -z], M: Punto = [q[0], -q[1]], D: Punto = [W, -z], DA: Punto = [W, 8], IA: Punto = [-W, 8]
  const paños = [[I, M], [M, D], [D, DA], [DA, IA], [IA, I]] as Lado[]
  for (const l of paños) {
    cortina(t, l, { y0: 0, piso: P, pisos: o.pisos, vidrio: V, banda: B, alto: 1.15 })
    t.lienzo('vidrio', l).bloque(0, t.lienzo('vidrio', l).largo, -4, 0, -0.4, 0, V)
    const m = t.lienzo('muro', l), n = Math.round(m.largo / 1.55)
    for (let i = 1; i < n; i++) m.bloque(i * m.largo / n - 0.03, i * m.largo / n + 0.03, 0, H, 0, 0.09, G)
  }
  t.losa('muro', [I, M, D, DA, IA], H + 0.05, '#c4c4c0')
  const La = Math.hypot(M[0] - I[0], M[1] - I[1]), Lb = Math.hypot(D[0] - M[0], D[1] - M[1]), T = La + Lb, VU = 1.5, conv = q[1] > z ? 0.2 : -0.25
  /** Cinta blanca del metro a0 al a1 del frente desarrollado; si toca una esquina, dobla por el costado. */
  const cinta = (y0: number, y1: number, a0: number, a1: number) => {
    const m = t.lienzo('muro', paños[0]), d = t.lienzo('muro', paños[1])
    if (a0 < La) m.bloque(a0 || -VU, Math.min(a1, La + conv), y0, y1, -0.2, VU, BLANCO)
    if (a1 > La) d.bloque(Math.max(a0 - La, -conv), a1 >= T ? Lb + VU : a1 - La, y0, y1, -0.2, VU, BLANCO)
    if (a0 <= 0) t.lienzo('muro', paños[4]).bloque(0, 8 + z + 0.1, y0, y1, -0.2, VU, BLANCO)
    if (a1 >= T) t.lienzo('muro', paños[2]).bloque(-0.1, 8 + z, y0, y1, -0.2, VU, BLANCO)
  }
  const cierre = (a: number, y0: number, y1: number) => { const l = a < La ? paños[0] : paños[1], b = a < La ? a : a - La; t.lienzo('muro', l).bloque(b - 0.75, b + 0.75, y0, y1, -0.2, VU - 0.02, BLANCO) }
  // Marco del último piso, cerrado en un extremo
  cinta(H - P - 0.75, H - P + 0.65, 0, T); cinta(H - 0.35, H + 1.35, 0, T)
  cierre(o.remateDerecha ? T - 0.8 : 0.8, H - P, H)
  // Lazo a media altura
  const l0 = o.lazo.piso * P, a = o.lazo.en * T, [a0, a1] = o.lazo.derecha ? [0, a] : [a, T]
  cinta(l0 - 0.7, l0 + 0.6, a0, a1); cinta(l0 + P - 0.4, l0 + P + 0.9, a0, a1); cierre(o.lazo.derecha ? a - 0.75 : a + 0.75, l0, l0 + P)
  for (const p of o.bandas) cinta(p * P - 0.7, p * P + 0.65, 0, T)
  // Espalda: núcleo de concreto de piso a remate y un cuerpo de vidrio que sobresale a cada lado
  const at = t.lienzo('muro', paños[3]), av = t.lienzo('vidrio', paños[3])
  at.bloque(17, 27, -5, H + 1.6, -0.5, 0.7, '#a9aaa7')
  for (const [a0, a1, p0, p1] of [[1, 16.9, Math.round(o.pisos * 0.35), o.pisos - 3], [27.1, 42, Math.round(o.pisos * 0.55), o.pisos - 1]]) {
    av.bloque(a0, a1, p0 * P, p1 * P, 0, 1.4, V)
    for (let i = p0; i < p1; i++) av.bloque(a0, a1, i * P, i * P + 1.15, 1.4, 1.45, B)
    for (let a = a0 + 0.8; a < a1; a += 1.55) at.bloque(a - 0.03, a + 0.03, p0 * P, p1 * P, 1.4, 1.5, G)
    at.bloque(a0 - 0.1, a1 + 0.1, p0 * P - 0.25, p0 * P, 0, 1.5, '#8f9596')
  }
  t.muro.caja(12, 7, H, H + 3.4, 2, -1, '#b4b6b6').caja(5, 4, H, H + 2.2, -12, 0, '#a9acad')
}
/** Base de la torre II: podio vidriado con terraza y el portal de madera. */
function baseCapital(t: Taller, y: number) {
  const c = caja(-24, 19, -15, -6)
  for (const l of lados(c)) { const v = t.lienzo('vidrio', l), m = t.lienzo('muro', l); v.bloque(0, v.largo, -4, y, -0.4, 0, '#5c7480'); m.bloque(-0.1, v.largo + 0.1, y - 0.3, y + 0.35, -0.3, 0.25, BLANCO).bloque(0, v.largo, y + 1.35, y + 1.45, -0.1, 0, BLANCO); for (let i = 0; i <= v.largo / 1.7; i++) m.bloque(i * 1.7 - 0.04, i * 1.7 + 0.04, y + 0.3, y + 1.4, -0.09, -0.01, BLANCO) }
  t.losa('muro', c, y + 0.1, '#bdbab2')
  const M = '#a8602f', p = t.lienzo('liso', [[-24, -15], [19, -15]])
  for (const a of [14.4, 24]) p.bloque(a, a + 1.2, -2, 6.8, -0.2, 1.8, M)
  p.bloque(14.4, 25.2, 6.8, 8.1, -0.2, 1.8, M)
  t.lienzo('vidrio', [[-24, -15], [19, -15]]).bloque(15.6, 24, -1, 6.8, 0.05, 0.15, '#33454f')
}
/** Estacionamiento de losas abiertas en la ladera. */
function losasAutos(t: Taller, c: Punto[], y0: number, y1: number) {
  for (const l of lados(c)) {
    const m = t.lienzo('muro', l), L = m.largo
    m.bloque(0, L, y0 - 6, y1 - 0.4, -3, -2.2, '#3b3d3f')
    for (let y = y1; y > y0 - 2; y -= 3.2) m.bloque(0, L, y - 0.35, y + 0.95, -0.5, 0, '#b3afa7')
    for (let i = 0; i <= Math.round(L / 7.5); i++) { const a = Math.min(L - 0.3, Math.max(0.3, i * L / Math.round(L / 7.5))); m.bloque(a - 0.3, a + 0.3, y0 - 6, y1, -0.6, -0.05, '#a19d95') }
  }
  t.losa('muro', c, y1 + 0.02, '#9b9a96')
}

// ── Torres de Altozano ────────────────────────────────────────────

/** Muros crema con ventanas chicas en pares; al centro de cada mariposa, una franja gris remetida. */
function altozano(t: Taller, c: Punto[]) {
  const y0 = t.base(c), P = 3.05, N = 15, PB = 4, H = PB + P * N, CREMA = '#f0e3c6', GRIS = '#c9c9c4', V = '#5d6b70'
  cuerpo(t, c, { y0, y1: y0 + H, color: CREMA, clase: 'liso', techo: '#a9a8a2', pretil: 1, corona: '#e6d8b8' })
  const L = lados(c)
  L.forEach((l, i) => {
    const m = t.lienzo('liso', l), v = t.lienzo('vidrio', l), W = m.largo
    // Los dos lados que se juntan en el rincón llevan la franja gris de su lado
    const sig = L[(i + 1) % L.length], ant = L[(i + L.length - 1) % L.length], hondo = (p: Lado, q: Lado) => (p[1][0] - p[0][0]) * (q[1][1] - q[0][1]) - (p[1][1] - p[0][1]) * (q[1][0] - q[0][0]) < -20
    const der = hondo(l, sig), izq = hondo(ant, l), g = Math.min(4.6, W * 0.4), a0 = izq ? g : 0, a1 = der ? W - g : W
    for (const [ok, b0, b1] of [[izq, 0, g], [der, W - g, W]] as const) if (ok) {
      m.bloque(b0, b1, y0 - 2, y0 + H + 1.6, 0, 0.12, GRIS)
      const e = izq && b0 === 0 ? b1 - 1.3 : b0 + 1.3
      for (let k = 0; k < N; k++) v.bloque(e - 0.85, e + 0.85, y0 + PB + k * P + 0.5, y0 + PB + k * P + 2.45, 0.1, 0.2, V)
    }
    const w = a1 - a0
    if (w < 3) return
    const ejes = w < 6 ? [a0 + w / 2] : w < 13 ? [a0 + w * 0.27, a0 + w * 0.76] : [a0 + w * 0.16, a0 + w * 0.5, a0 + w * 0.84]
    for (let k = 0; k < N; k++) for (const [j, a] of ejes.entries()) {
      const y = y0 + PB + k * P, orilla = j === ejes.length - 1 && w > 6
      // En la orilla de cada ala, ventana ancha; en el resto, pares angostos
      if (orilla) v.bloque(a - 1.15, a + 1.15, y + 0.85, y + 2.4, 0, 0.08, k === N - 1 ? OSCURO : '#6d7b80')
      else for (const s of [-0.62, 0.62]) v.bloque(a + s - 0.42, a + s + 0.42, y + 0.95, y + 2.35, 0, 0.08, V)
    }
    m.bloque(0, W, y0 + PB - 0.2, y0 + PB + 0.12, 0, 0.1, '#dccdac')
    v.bloque(a0 + 0.6, a1 - 0.6, y0, y0 + 2.8, 0, 0.08, '#5b696e')
  })
  const [x, n] = [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length]
  t.liso.caja(6, 5, y0 + H, y0 + H + 3.6, x, -n - 4, '#eadcb8').caja(2.4, 2, y0 + H + 3.6, y0 + H + 4.8, x, -n - 4, GRIS)
}

// ── Poder Judicial Federal y Torre Financiera ─────────────────────

function poderJudicial(t: Taller) {
  const c: Punto[] = [[3443.2, -1631.5], [3437.8, -1677.4], [3482.7, -1682.5], [3488.1, -1636.6]], y = t.base(c), H = 18.5, MURO = '#d6d8dc'
  cuerpo(t, c, { y0: y, y1: y + H, color: MURO, clase: 'muro', techo: '#a5716f', pretil: 1.1, corona: '#e6e7ea' })
  for (const l of lados(c)) {
    const m = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = m.largo
    // Tres cintas corridas que no llegan a las esquinas
    for (const h of [6.3, 10.3, 14.3]) { v.bloque(L * 0.1, L * 0.9, y + h, y + h + 1.5, 0, 0.06, '#2b3140'); m.bloque(L * 0.1 - 0.2, L * 0.9 + 0.2, y + h - 0.25, y + h, 0, 0.3, '#e6e7ea').bloque(L * 0.1 - 0.2, L * 0.9 + 0.2, y + h + 1.5, y + h + 1.75, 0, 0.3, '#e6e7ea') }
    if (l[0][1] > -1640 && l[1][1] > -1640) {
      m.bloque(L * 0.375, L * 0.625, y - 1, y + 4.6, 0, 0.1, '#23262f').bloque(L * 0.36, L * 0.64, y + 4.6, y + 5.1, 0, 2.6, '#c3c6cc')
      for (const s of [0.375, 0.46, 0.54, 0.625]) m.bloque(L * s - 0.35, L * s + 0.35, y - 1, y + 4.6, 1.7, 2.4, MURO)
    } else v.bloque(L * 0.2, L * 0.8, y + 1, y + 2.6, 0, 0.06, '#2b3140')
  }
  // Volumen central retranqueado
  const k = (u: number, w: number) => lerp(lerp(c[0], c[3], u), lerp(c[1], c[2], u), w), a: Punto[] = [k(0.24, 0.2), k(0.24, 0.66), k(0.76, 0.66), k(0.76, 0.2)]
  cuerpo(t, a, { y0: y + H + 3, y1: y + H + 4.4, color: '#e2e2e4', clase: 'muro', techo: '#cfcfcd', pretil: 0.5 })
}
function torreFinanciera(t: Taller) {
  const c: Punto[] = [[3806.8, -1606.4], [3826.7, -1605.1], [3825.4, -1584.7], [3805.5, -1585.9]], y = t.base(c), PB = 6.4, P = 4.1, N = 10, H = PB + P * N, V = '#abd3bd', r = azar(3527)
  for (const l of lados(c)) {
    cortina(t, l, { y0: y + PB, piso: P, pisos: N, vidrio: V, banda: '#c6e6d2', alto: 1.2, canto: '#a3c4b2', vuelo: 0.1 })
    const m = t.lienzo('muro', l), v = t.lienzo('vidrio', l), L = m.largo
    for (let i = 0; i <= 13; i++) m.bloque(i * L / 13 - 0.05, i * L / 13 + 0.05, y + PB, y + H, 0, 0.24, '#a0bdae')
    // Hojas oscuras salteadas, más juntas en los pisos medios
    for (let i = 0; i < N; i++) for (let k = 0; k < 6; k++) if (r() < (i > 3 && i < 8 ? 0.4 : 0.12)) v.bloque(k * L / 6.5 + 0.8, k * L / 6.5 + 0.8 + L / 7, y + PB + i * P + 1.3, y + PB + i * P + 3.6, 0, 0.09, '#2f4a44')
    m.bloque(0, L, y + PB - 0.9, y + PB, -1, 0.12, '#b4cfc0')
    v.bloque(0, L, y + H, y + H + 1.9, -0.25, 0.05, '#c3e8ca')
    // Planta baja abierta sobre columnas blancas
    v.bloque(2.4, L - 2.4, y - 2, y + PB - 0.9, -2.8, -2.4, '#48605a')
    for (const a of [0.7, L / 3, L * 2 / 3, L - 0.7]) m.bloque(a - 0.6, a + 0.6, y - 2, y + PB - 0.9, -1.25, -0.05, BLANCO)
  }
  t.losa('muro', c, y + PB - 0.95, '#a9b5ae').losa('muro', c, y + H + 0.05, '#b9bdb6')
  t.muro.caja(7.5, 6, y + H, y + H + 3.6, 3815, 1597, '#e6e6e2').prisma(0.13, 6, y + H + 3.6, y + H + 16, 3817, 1598, '#c9c9c6', 0.05)
  // Volumen blanco bajo, pegado al costado
  const b: Punto[] = [[3827.4, -1608.6], [3834.2, -1608.1], [3833, -1590.8], [3826.2, -1591.2]]
  cuerpo(t, b, { y0: y, y1: y + 5.3, color: BLANCO, techo: '#d3d3ce', pretil: 0.7 })
  for (const l of lados(b)) { const v = t.lienzo('vidrio', l); v.bloque(0.8, v.largo - 0.8, y + 0.3, y + 3.1, 0, 0.07, '#3d5550').bloque(0.8, v.largo - 0.8, y + 4.2, y + 4.8, 0, 0.07, '#3d5550') }
}

export const OBRAS: Obra[] = [
  { id: 'belco-tower', centro: [3489, -733], haz: t => {
    const y = firme(t, [[3473.5, -746.6], [3519.5, -746.6], [3487.5, -713], [3480, -705.5], [3473.5, -712]])
    t.aparte(3494.2, -728, 225.4, belco, y)
  } },
  { id: 'hospital-victoria', centro: [3461, -716], haz: t => t.aparte(3461, -743, 177.8, victoria, t.suelo(3461, -743)) },
  { id: 'santo-nino-salud', centro: [3218, -690], haz: t => t.aparte(3218.1, -706.2, 186.4, santoNino, t.suelo(3218, -709)) },
  { id: 'torre-vista-hermosa', centro: [5463, -1036], haz: t => { t.aparte(5468.9, -1034.8, 81.1, vistaHermosa, t.base([[5452, -1020], [5471, -1052]])); cocherasVista(t); glorietaVista(t) } },
  { id: 'fiesta-inn-altozano', centro: [3005, -3050], haz: t => t.aparte(3000.5, -3041.5, 330.6, fiestaInn) },
  { id: 'hospital-angeles', centro: [2790, -3850], haz: t => { t.aparte(2823.1, -3861.7, 133, hospitalBarra, t.suelo(2823, -3862)); hospitalBajo(t) } },
  { id: 'centro-capital-2', centro: [7798, 49], haz: t => {
    const y = t.suelo(7801, 38)
    t.aparte(7798.5, 49, 145, q => { capital(q, { quiebre: [-3.4, 9.8], esquinas: 7, pisos: 16, bandas: [3, 6], lazo: { piso: 9, en: 0.82, derecha: true }, remateDerecha: true }); baseCapital(q, 7.6); losasAutos(q, caja(-22, 20, 14, 46), 6, 17) }, y)
    for (const [u, w, h] of [[0.05, 2, 9], [0.3, 0, 11], [0.62, 1, 8], [1.04, 3, 10], [1.2, 0, 8.5], [1.36, 2, 10.5]]) { const [px, pn] = lerp([7794, 20], [7836, 50], u); pino(t, px + w * 0.5, pn - w, t.suelo(px + w * 0.5, pn - w), h) }
  } },
  { id: 'centro-capital-1', centro: [7860, 88], haz: t => {
    const y = t.suelo(7862, 80)
    t.aparte(7859.7, 88, 154, q => { capital(q, { quiebre: [-1, 6], esquinas: 9.2, pisos: 10, bandas: [2], lazo: { piso: 5, en: 0.33, derecha: false }, remateDerecha: false }); losasAutos(q, caja(-28, 4, 13, 36), 4, 10.5) }, y)
  } },
  { id: 'torres-altozano', centro: [3222, -2925], haz: t => {
    altozano(t, [[3180, -2934.7], [3184.1, -2936.4], [3199.2, -2926.5], [3211.8, -2939.5], [3215.9, -2938.9], [3212.8, -2906.7], [3201.8, -2909.3], [3191.5, -2904.4]])
    altozano(t, [[3227.2, -2941.8], [3230.9, -2944.2], [3247.6, -2937.1], [3257.7, -2952.2], [3261.7, -2952.3], [3264.6, -2920.2], [3253.3, -2920.7], [3244.1, -2914.1]])
  } },
  { id: 'poder-judicial-federal', centro: [3463, -1657], haz: poderJudicial },
  { id: 'torre-financiera', centro: [3816, -1595], haz: torreFinanciera },
]
