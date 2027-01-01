import * as THREE from 'three'
import { CANTERA, CLARA, HIERRO, Modelo } from './modelo'
import { Claro, vano } from './vanos'
import { azotea, lados, Lienzo, recta, type Punto } from './palacios'

/** Partes de campanarios, cúpulas y pretiles de los templos del centro. En ejes del modelo: +x este, +z sur. */
const BRONCE = '#5c6a5f'
const perfil = (p: number[][]) => p.map(q => new THREE.Vector2(q[0], q[1]))

export const planta = (x: number, z: number, w: number, d = w): Punto[] => [[x - w / 2, -z - d / 2], [x + w / 2, -z - d / 2], [x + w / 2, -z + d / 2], [x - w / 2, -z + d / 2]]
/** Ochavo con los paños de frente a los ejes. `ap` es la distancia del centro al paño. */
export const ochavo = (x: number, z: number, ap: number, n = 8): Punto[] => Array.from({ length: n }, (_, i) => {
  const a = (i + 0.5) * Math.PI * 2 / n - Math.PI / 2, R = ap / Math.cos(Math.PI / n)
  return [x + Math.cos(a) * R, -z + Math.sin(a) * R]
})

/** Cambia una superficie curva por caras planas, para que los sillares no se estiren en rayas. */
export function facetas(g: THREE.BufferGeometry) {
  const p = g.index ? g.toNonIndexed() : g
  p.computeVertexNormals()
  return p
}

/** Arma piezas aparte y las agranda parejo alrededor de un punto del piso. */
export function aEscala(m: Modelo, k: number, x: number, z: number, haz: (m: Modelo) => void) {
  const n = new Modelo()
  haz(n)
  const a = new THREE.Matrix4().makeScale(k, k, k).setPosition(x - x * k, 0, z - z * k)
  for (const g of n.piezas) m.piezas.push(g.applyMatrix4(a))
  for (const r of n.relojes) m.relojes.push(r.premultiply(a))
}

/** Remate de copa: pedestal, panza, cuello y aguja. */
export function perillon(m: Modelo, x: number, z: number, y: number, h: number, color = CLARA) {
  m.caja(h * 0.3, h * 0.3, y, y + h * 0.26, x, z, color)
  return m.add(new THREE.LatheGeometry(perfil([[0.09, 0.26], [0.07, 0.34], [0.17, 0.46], [0.19, 0.56], [0.09, 0.68], [0.12, 0.74], [0.05, 0.86], [0, 1]].map(([r, t]) => [r * h, t * h])), 6), color, x, y, z)
}
/** Balaustre torneado de panza baja. */
export const balaustre = (h: number, r: number) => new THREE.LatheGeometry(perfil([[0.75, 0], [0.55, 0.12], [1, 0.34], [0.5, 0.72], [0.8, 1]].map(([a, t]) => [a * r, t * h])), 6)
export function campana(m: Modelo, x: number, y: number, z: number, r: number) {
  // Labio, medio pie, faja, hombro y asas; el badajo asoma y el yugo de madera la cuelga
  m.add(new THREE.LatheGeometry(perfil([[0.86, 0.06], [1, 0], [0.97, 0.12], [0.82, 0.32], [0.7, 0.62], [0.67, 0.68], [0.69, 0.74], [0.61, 1.2], [0.57, 1.4], [0.4, 1.56], [0.14, 1.62], [0.12, 1.95]].map(([a, b]) => [a * r, b * r])), 16), BRONCE, x, y - 2 * r, z)
  m.varilla(r * 0.05, y - 2.12 * r, y - 1.2 * r, x, z).add(new THREE.SphereGeometry(r * 0.15, 7, 5), HIERRO, x, y - 2.06 * r, z)
  return m.add(new THREE.CylinderGeometry(r * 0.2, r * 0.3, r * 0.5, 7), '#5a4030', x, y + r * 0.08, z)
}
/** Cruz de hierro calada, con remates y aro. */
export function cruzForja(m: Modelo, x: number, z: number, y0: number, y1: number, giro = 0) {
  const h = y1 - y0, g = Math.max(0.07, h * 0.03), yc = y0 + h * 0.64, c = Math.cos(giro), s = Math.sin(giro)
  m.caja(g, g, y0, y1, x, z, HIERRO).caja(h * 0.52, g, yc - g / 2, yc + g / 2, x, z, HIERRO, giro)
  m.add(new THREE.TorusGeometry(h * 0.13, g * 0.4, 4, 14), HIERRO, x, yc, z, giro)
  for (const [t, y] of [[-0.26, yc], [0.26, yc], [0, y1]]) m.add(new THREE.OctahedronGeometry(g * 1.5), HIERRO, x + t * h * c, y, z - t * h * s)
}

/** Cúpula de azulejo: cada losa toma un color de la lista según su columna y su hilada. */
export function azulejo(m: Modelo, r: number, y: number, alto: number, x: number, z: number, colores: string[], cual: (i: number, j: number) => number, cols: number, filas: number) {
  const pos = colores.map(() => [] as number[]), nor = colores.map(() => [] as number[])
  const p = (i: number, j: number) => { const a = i / cols * Math.PI * 2, t = j / filas * Math.PI / 2; return [Math.sin(a) * Math.cos(t) * r, Math.sin(t) * alto, Math.cos(a) * Math.cos(t) * r] }
  for (let j = 0; j < filas; j++) for (let i = 0; i < cols; i++) {
    const k = cual(i, j), A = p(i, j), B = p(i + 1, j), C = p(i + 1, j + 1), D = p(i, j + 1)
    for (const v of j === filas - 1 ? [A, B, C] : [A, B, C, A, C, D]) {
      const n = new THREE.Vector3(v[0] / r / r, v[1] / alto / alto, v[2] / r / r).normalize()
      pos[k].push(...v); nor[k].push(n.x, n.y, n.z)
    }
  }
  colores.forEach((color, k) => {
    if (!pos[k].length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos[k], 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor[k], 3))
    m.add(g, color, x, y, z)
  })
}
export const damero = (i: number, j: number) => (i + j) % 2
/** Nervios de cantera sobre las aristas del ochavo. */
export function nervios(m: Modelo, r: number, y: number, alto: number, x: number, z: number, color = CLARA, grueso = 0.16, n = 8) {
  for (let i = 0; i < n; i++) {
    const g = new THREE.TorusGeometry(r, grueso, 4, 10, Math.PI / 2)
    m.add(g.scale(1, alto / r, 1), color, x, y, z, (i + 0.5) * Math.PI * 2 / n)
  }
}

type Campanas = {
  y0: number; y1: number; /** vanos por cara y su luz */ vanos: number; luz: number
  /** alto del antepecho y de la clave sobre y0 */ piso: number; clave: number
  recto?: boolean; grueso?: number; columnas?: 'pilastra' | 'fuste' | 'pareadas'; vuelo?: number; baranda?: 'piedra' | 'hierro'; campanas?: number
  color?: string; claro?: string; /** paños que llevan nicho con santo en vez de vano */ nichos?: (lado: number) => boolean
}
/** Cuerpo de campanario hueco sobre cualquier contorno: vanos abiertos, apoyos, antepecho y cornisa quebrada. */
export function campanario(m: Modelo, contorno: Punto[], o: Campanas) {
  const color = o.color ?? CANTERA, claro = o.claro ?? CLARA, g = o.grueso ?? 0.7, vuelo = o.vuelo ?? 0.45, h = o.y1 - o.y0, K = Math.min(0.7, h * 0.11), tan = Math.tan(Math.PI / contorno.length)
  azotea(m, contorno, [], o.y0 + 0.04, '#8d7467'); azotea(m, contorno, [], o.y1 - 0.02, '#8d7467')
  for (const [q, par] of lados(contorno).entries()) {
    const l = recta(m, par, o.y1), L = l.largo, paso = (L - (contorno.length > 4 ? 0 : g * 0.9)) / o.vanos, r = o.luz / 2
    const ciego = o.nichos?.(q), ejes = Array.from({ length: o.vanos }, (_, i) => L / 2 + (i - (o.vanos - 1) / 2) * Math.min(paso, o.luz * 1.75))
    const s = new THREE.Shape(perfil([[0, 0], [L, 0], [L, h], [0, h]]))
    if (!ciego) for (const c of ejes) {
      const p = new THREE.Path().moveTo(c - r, o.piso) as THREE.Path
      if (o.recto) p.lineTo(c - r, o.clave).lineTo(c + r, o.clave)
      else p.lineTo(c - r, o.clave - r).absarc(c, o.clave - r, r, Math.PI, 0, true)
      s.holes.push(p.lineTo(c + r, o.piso).closePath() as THREE.Path)
    }
    l.pon(new THREE.ExtrudeGeometry(s, { depth: g, bevelEnabled: false, curveSegments: 6 }), color, 0, o.y0, -g)
    // Por dentro queda en penumbra, para que los vanos se lean de lejos
    l.pon(new THREE.ShapeGeometry(s, 6), '#4d3d36', 0, o.y0, -g - 0.02)
    // Apoyos: en las orillas y entre los vanos
    const ap = [0.34, ...ejes.slice(1).map((c, i) => (c + ejes[i]) / 2), L - 0.34], w = Math.min(0.46, L * 0.09)
    const pies = o.columnas === 'pareadas' ? ap.flatMap((a, i) => i === 0 ? [a, a + w * 1.7] : i === ap.length - 1 ? [a - w * 1.7, a] : [a - w * 0.85, a + w * 0.85]) : ap
    const Y0 = o.y0 + Math.max(0.25, o.piso - 0.35), Y1 = o.y1 - K
    for (const a of pies) {
      if (o.columnas === 'fuste') {
        l.pon(new THREE.CylinderGeometry(w * 0.4, w * 0.46, Y1 - Y0 - 0.5, 8), claro, a, (Y0 + Y1) / 2, 0.18)
        l.bloque(a - w * 0.55, a + w * 0.55, Y1 - 0.3, Y1, 0, 0.18 + w * 0.55, claro).bloque(a - w * 0.55, a + w * 0.55, Y0, Y0 + 0.3, 0, 0.18 + w * 0.55, claro)
      } else l.bloque(a - w / 2, a + w / 2, Y0, Y1, 0, 0.17, claro).bloque(a - w * 0.62, a + w * 0.62, Y1 - 0.32, Y1, 0, 0.25, claro)
      l.bloque(a - w * 0.7, a + w * 0.7, o.y0, Y0, 0, 0.24, color)
    }
    // La cornisa resalta una vez sobre cada apoyo o par de apoyos
    const doble = o.columnas === 'pareadas' ? 2 : 1
    for (let i = 0; i < pies.length; i += doble) l.moldura(pies[i] - w * 0.8, pies[i + doble - 1] + w * 0.8, o.y1 + 0.03, K, vuelo * 1.3, 0, claro)
    l.moldura(-vuelo * tan, L + vuelo * tan, o.y1, K, vuelo, 0, claro).bloque(0, L, Y0 - 0.2, Y0, 0, 0.2, claro)
    if (ciego) { l.nicho(L / 2, o.y0 + o.piso, Math.min(1.05, L * 0.42), Math.min(o.clave - o.piso, 2.7), q + 40, 0, claro); continue }
    for (const [i, c] of ejes.entries()) {
      if (!o.recto) {
        const aro = new THREE.Shape()
        aro.absarc(0, 0, r + 0.2, 0, Math.PI, false).absarc(0, 0, r, Math.PI, 0, true)
        l.pon(new THREE.ExtrudeGeometry(aro, { depth: 0.09, bevelEnabled: false, curveSegments: 6 }), claro, c, o.y0 + o.clave - r, 0)
      } else l.bloque(c - r - 0.15, c + r + 0.15, o.y0 + o.clave, o.y0 + o.clave + 0.2, 0, 0.12, claro)
      const y = o.y0 + o.piso
      if (o.baranda === 'hierro') l.reja(c - r, c + r, y, y + 0.9, -0.1, 0.2)
      if (o.baranda === 'piedra') {
        l.bloque(c - r, c + r, y + 0.72, y + 0.88, -0.3, 0.04, claro)
        for (let k = 0, n = Math.max(3, Math.round(o.luz / 0.34)); k < n; k++) l.pon(balaustre(0.72, 0.1), claro, c - r + (k + 0.5) * o.luz / n, y, -0.14)
      }
      if (o.campanas && (o.vanos === 1 || (q + i) % 2 < o.campanas)) {
        const [bx, bz] = l.en(c, -g - 0.35), alto = o.y0 + o.clave - (o.recto ? 0.1 : r * 0.7)
        campana(m, bx, alto, bz, r * 0.62)
        l.bloque(c - r - 0.2, c + r + 0.2, alto, alto + 0.16, -g - 0.43, -g - 0.27, '#4a3a30')
      }
    }
  }
}

/** Tambor de paños planos con ventana u óculo, apoyos en las aristas, cornisa y remates. */
export function tambor(m: Modelo, contorno: Punto[], o: { y0: number; y1: number; vano: 'recto' | 'arco' | 'oculo'; luz: number; alto?: number; color?: string; claro?: string; vuelo?: number; perillon?: number; apoyo?: 'pilastra' | 'fuste' }) {
  const color = o.color ?? CANTERA, claro = o.claro ?? CLARA, vuelo = o.vuelo ?? 0.35, tan = Math.tan(Math.PI / contorno.length), h = o.y1 - o.y0
  azotea(m, contorno, [], o.y1 - 0.03, '#a08a7b')
  for (const par of lados(contorno)) {
    const l = recta(m, par, o.y1), L = l.largo, c = L / 2, r = o.luz / 2, H = o.alto ?? h * 0.6, y = o.y0 + (h - 0.4 - H) / 2
    l.bloque(0, L, o.y0, o.y1, -0.5, 0, color)
    l.moldura(-vuelo * tan, L + vuelo * tan, o.y1, Math.min(0.5, h * 0.14), vuelo, 0, claro).bloque(0, L, o.y0, o.y0 + 0.28, 0, 0.14, claro)
    if (o.vano === 'oculo') l.claro(Claro.oculo, c, y + H / 2 - r, r * 2, r * 2).pon(new THREE.TorusGeometry(r * 1.08, r * 0.14, 5, 20), claro, c, y + H / 2, 0.05)
    else if (o.vano === 'recto') {
      l.claro(Claro.vitral, c, y, r * 2, H)
      for (const s of [-1, 1]) l.bloque(c + s * (r + 0.12) - 0.12, c + s * (r + 0.12) + 0.12, y - 0.1, y + H + 0.24, 0, 0.14, claro)
      l.bloque(c - r, c + r, y + H, y + H + 0.24, 0, 0.14, claro).bloque(c - r - 0.24, c + r + 0.24, y - 0.22, y - 0.06, 0, 0.2, claro)
    } else {
      const f = (e: number) => new THREE.Shape().moveTo(-r - e, 0).lineTo(-r - e, H - r).absarc(0, H - r, r + e, Math.PI, 0, true).lineTo(r + e, 0) as THREE.Shape
      l.pon(new THREE.ExtrudeGeometry(f(r * 0.3), { depth: 0.08, bevelEnabled: false, curveSegments: 6 }), claro, c, y, 0).pon(vano(new THREE.ShapeGeometry(f(0), 6), Claro.vitralPunto, r * 2, H), HIERRO, c, y, 0.1)
    }
    const [x, z] = l.en(0, 0), [cx, cz] = l.en(0.02, 0.05)
    if (o.apoyo === 'fuste') m.prisma(L * 0.055, 8, o.y0 + 0.3, o.y1 - 0.3, cx, cz, claro)
    else for (const a of [L * 0.07, L * 0.93]) l.bloque(a - L * 0.05, a + L * 0.05, o.y0 + 0.3, o.y1 - 0.2, 0, 0.12, claro)
    if (o.perillon) perillon(m, x, z, o.y1, o.perillon, claro)
  }
}

/** Linternilla: tambor chico con arcos, cupulín, perilla y cruz. */
export function linterna(m: Modelo, x: number, z: number, r: number, o: { y0: number; y1: number; alto: number; cruz: number; color: string | string[]; giro?: number; piedra?: string; claro?: string; perillon?: number }) {
  const claro = o.claro ?? CLARA, rc = r * 0.86
  tambor(m, ochavo(x, z, r), { y0: o.y0, y1: o.y1, vano: 'arco', luz: r * 0.34, alto: (o.y1 - o.y0) * 0.52, vuelo: r * 0.16, color: o.piedra, claro, perillon: o.perillon ?? r * 0.5 })
  if (typeof o.color === 'string') m.cupula(rc, o.y1, o.alto, x, z, o.color, 16)
  else azulejo(m, rc, o.y1, o.alto, x, z, o.color, damero, 32, 6)
  m.add(new THREE.LatheGeometry(perfil([[0.26, -0.06], [0.2, 0.1], [0.1, 0.16], [0.17, 0.32], [0.1, 0.46], [0, 0.56]].map(([a, b]) => [a * r, b * r])), 8), claro, x, o.y1 + o.alto, z)
  cruzForja(m, x, z, o.y1 + o.alto + r * 0.4, o.cruz, o.giro)
}

/** Balaustrada de cantera con copas sobre dados cada `paso` metros. */
export function balaustrada(m: Modelo, p: Punto, q: Punto, y: number, paso = 5, copa = 1.5, alto = 0.95) {
  const l = new Lienzo(m, p, q, y), n = Math.max(1, Math.round(l.largo / paso)), w = l.largo / n
  l.bloque(0, l.largo, y, y + 0.14, -0.16, 0.16, CLARA).bloque(0, l.largo, y + alto - 0.16, y + alto, -0.17, 0.17, CLARA)
  for (let i = 0; i <= n; i++) {
    l.bloque(i * w - 0.28, i * w + 0.28, y, y + alto + 0.12, -0.28, 0.28, CLARA)
    const [x, z] = l.en(i * w, 0)
    perillon(m, x, z, y + alto + 0.12, copa)
    if (i < n) for (let k = 1, c = Math.round(w / 0.55); k < c; k++) l.pon(balaustre(alto - 0.3, 0.13), CLARA, i * w + w * k / c, y + 0.14, 0)
  }
}

/** Escalones a todo lo largo de un frente. `f` es donde arranca el descanso de arriba. */
export function escalinata(l: Lienzo, a0: number, a1: number, o: { baja: number; sube: number; n: number; f: number; huella?: number; color?: string }) {
  const p = (o.sube - o.baja) / o.n, h = o.huella ?? 0.33
  for (let i = 0; i < o.n; i++) l.bloque(a0, a1, o.baja - 1.2, o.sube - i * p, -0.4, o.f + i * h, i % 2 ? '#b3a093' : '#bdaa9c')
}
/** Arbusto redondo podado. */
export function arbusto(m: Modelo, x: number, y: number, z: number, r: number, color = '#4f7030') {
  m.add(new THREE.IcosahedronGeometry(r, 2).scale(1, 0.8, 1), color, x, y + r * 0.68, z)
}
/** Cambia los tonos de cantera de un modelo por los de otra piedra. */
export function otraPiedra(m: Modelo, tonos: Record<string, string>) {
  const pares = Object.entries(tonos).map(([a, b]) => [new THREE.Color(a), new THREE.Color(b)])
  for (const g of m.piezas) {
    const c = g.attributes.color, r = c.getX(0), v = c.getY(0), par = pares.find(([a]) => Math.abs(a.r - r) + Math.abs(a.g - v) < 0.002)
    if (par) for (let i = 0; i < c.count; i++) c.setXYZ(i, par[1].r, par[1].g, par[1].b)
  }
}
