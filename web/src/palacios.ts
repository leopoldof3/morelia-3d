import * as THREE from 'three'
import { CANTERA, CLARA, farola, HIERRO, MADERA, Modelo, OSCURA, torre } from './modelo'
import type { Figura } from './santos'
import { labrada, Talla } from './talla'
import { Claro, vano } from './vanos'
import { yergue } from './esculturas'
import { campanario, cruzForja, linterna, ochavo, perillon, planta } from './torres'

export type Punto = [este: number, norte: number]
export type Suelo = (x: number, y: number) => number
const VERDE = '#57703a', CAL = '#efe9df', AGUA = '#64807d', LOSA = '#c9b3a4'

/** Quita la tapa trasera de una pieza extruida que va pegada al muro. */
function sinTras(g: THREE.ExtrudeGeometry) {
  const p = g.attributes.position, u = g.attributes.uv, pos: number[] = [], uv: number[] = []
  for (let i = 0; i < p.count; i += 3) if (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2) > 1e-4) for (const j of [i, i + 1, i + 2]) { pos.push(p.getX(j), p.getY(j), p.getZ(j)); uv.push(u.getX(j), u.getY(j)) }
  const b = new THREE.BufferGeometry()
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).computeVertexNormals()
  return b
}

/** Un muro recto visto de frente: `a` corre de izquierda a derecha y `f` sale hacia quien mira. */
export class Lienzo {
  largo: number; giro: number
  constructor(public m: Modelo, private p: Punto, q: Punto, public alto: number) {
    this.largo = Math.hypot(q[0] - p[0], q[1] - p[1])
    this.giro = Math.atan2(q[1] - p[1], q[0] - p[0])
  }
  en(a: number, f: number): [number, number] {
    const c = Math.cos(this.giro), s = Math.sin(this.giro)
    return [this.p[0] + c * a + s * f, -(this.p[1] + s * a - c * f)]
  }
  pon(g: THREE.BufferGeometry, color: string, a: number, y: number, f: number) {
    const [x, z] = this.en(a, f)
    this.m.add(g, color, x, y, z, this.giro)
    return this
  }
  /** Santo de pie en y, de frente a quien mira el muro. */
  santo(alto: number, quien: Figura | number, color: string, a: number, y: number, f: number) {
    const [x, z] = this.en(a, f)
    this.m.santo(alto, quien, color, x, y, z, this.giro)
    return this
  }
  /** Bloque entre dos medidas de cada eje. */
  bloque(a0: number, a1: number, y0: number, y1: number, f0: number, f1: number, color: string) {
    const g = new THREE.BoxGeometry(a1 - a0, y1 - y0, f1 - f0)
    // Lo que arranca del paño no lleva la cara de atrás: nadie la ve
    if (f0 === 0) g.setIndex([...g.index!.array].slice(0, 30))
    return this.pon(g, color, (a0 + a1) / 2, (y0 + y1) / 2, (f0 + f1) / 2)
  }
  cornisa(y: number, alto = 0.45, vuelo = 0.45, color = CLARA) {
    return this.moldura(-vuelo, this.largo + vuelo, y, alto * 1.7, vuelo, 0, color)
  }
  /** Moldura corrida con perfil de gola y corona. `y` es el canto de arriba. */
  moldura(a0: number, a1: number, y: number, alto: number, vuelo: number, f = 0, color = CLARA) {
    const s = new THREE.Shape(([[0, 0], [0.22, 0], [0.24, 0.16], [0.36, 0.2], [0.42, 0.34], [0.6, 0.48], [0.64, 0.56], [0.92, 0.6], [0.92, 0.84], [1, 0.88], [1, 1], [0, 1]]).map(([v, h]) => new THREE.Vector2(v * vuelo, h * alto)))
    return this.pon(new THREE.ExtrudeGeometry(s, { depth: a1 - a0, bevelEnabled: false }).rotateY(-Math.PI / 2), color, a1, y - alto, f)
  }
  /** Paño labrado sobre el muro. */
  labra(capa: Talla, a0: number, a1: number, y0: number, y1: number, f = 0.02, color = CLARA, u = 1, v = 1) {
    return this.pon(labrada(new THREE.PlaneGeometry(a1 - a0, y1 - y0), capa, u, v), color, (a0 + a1) / 2, (y0 + y1) / 2, f)
  }
  friso(a0: number, a1: number, y0: number, y1: number, f = 0.02, color = CLARA) {
    return this.labra(Talla.friso, a0, a1, y0, y1, f, color, Math.max(1, Math.round((a1 - a0) / (y1 - y0) / 1.3)))
  }
  /** Columna exenta con basa, estrías y capitel de hojas. */
  columna(a: number, y0: number, y1: number, r: number, f: number, color = CLARA) {
    const cil = (ra: number, rb: number, d: number, y: number, n = 14) => this.pon(new THREE.CylinderGeometry(ra, rb, d, n), color, a, y + d / 2, f)
    this.bloque(a - r * 1.5, a + r * 1.5, y0, y0 + r * 1.3, f - r * 1.5, f + r * 1.5, color)
    cil(r * 1.35, r * 1.42, r * 0.35, y0 + r * 1.3); cil(r * 1.12, r * 1.3, r * 0.3, y0 + r * 1.65)
    const s0 = y0 + r * 1.95, s1 = y1 - r * 2.4, tercio = s0 + (s1 - s0) * 0.33
    this.pon(labrada(new THREE.CylinderGeometry(r, r, tercio - s0, 16, 1, true), Talla.hojas, 4, Math.max(1, Math.round((tercio - s0) / r / 1.6))), color, a, (s0 + tercio) / 2, f)
    cil(r * 1.12, r * 1.12, r * 0.22, tercio - r * 0.11)
    this.pon(labrada(new THREE.CylinderGeometry(r * 0.84, r * 0.97, s1 - tercio, 16, 1, true), Talla.estrias, 14, 1), color, a, (tercio + s1) / 2, f)
    cil(r * 1.02, r * 1.02, r * 0.2, s1)
    this.pon(labrada(new THREE.CylinderGeometry(r * 1.4, r * 0.88, r * 1.7, 16, 1, true), Talla.capitel, 4, 1), color, a, s1 + r * 1.05, f)
    return this.bloque(a - r * 1.5, a + r * 1.5, y1 - r * 0.55, y1, f - r * 1.5, f + r * 1.5, color)
  }
  /** Contorno de medio punto con las UV de 0 a 1. */
  private punto(w: number, h: number) {
    const r = w / 2, s = new THREE.Shape()
    s.moveTo(-r, 0).lineTo(-r, h - r).absarc(0, h - r, r, Math.PI, 0, true).lineTo(r, 0).closePath()
    const g = new THREE.ShapeGeometry(s, 14), uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h)
    return g
  }
  private rosca(r0: number, r1: number, fondo: number) {
    const s = new THREE.Shape()
    s.absarc(0, 0, r1, 0, Math.PI, false).absarc(0, 0, r0, Math.PI, 0, true)
    return new THREE.ExtrudeGeometry(s, { depth: fondo, bevelEnabled: false, curveSegments: 14 })
  }
  /** Nicho con venera, ménsula y un santo. */
  nicho(a: number, y: number, w: number, h: number, quien: Figura | number, f = 0, color = CLARA) {
    this.pon(this.punto(w, h), '#6d5b52', a, y, f + 0.02)
    this.pon(labrada(this.punto(w, w * 0.56), Talla.concha), CANTERA, a, y + h - w * 0.56, f + 0.035)
    for (const s of [-1, 1]) this.bloque(a + s * (w / 2 + 0.07) - 0.07, a + s * (w / 2 + 0.07) + 0.07, y, y + h - w / 2, f, f + 0.24, color)
    this.pon(this.rosca(w / 2, w / 2 + 0.15, 0.24), color, a, y + h - w / 2, f)
    this.moldura(a - w / 2 - 0.25, a + w / 2 + 0.25, y, 0.24, 0.42, f, color)
    this.pon(labrada(new THREE.CylinderGeometry(w * 0.4, w * 0.1, w * 0.5, 10, 1, false, -Math.PI / 2, Math.PI), Talla.hojas, 2, 1), color, a, y - 0.24 - w * 0.25, f)
    return this.santo(Math.min(h * 0.86, w * 2.4), quien, '#d9cdc0', a, y, f + 0.24)
  }
  /** Puerta o ventana con fondo: `y` es el umbral y `f` el paño del muro. */
  claro(clase: Claro, a: number, y: number, w: number, h: number, f = 0.03, color = MADERA) {
    const punto = clase === Claro.medioPunto || clase === Claro.porton || clase === Claro.vitralPunto || clase === Claro.rombos || clase === Claro.pasoPunto
    const g = punto ? this.punto(w, h) : clase === Claro.oculo ? new THREE.CircleGeometry(1, 24).scale(w / 2, h / 2, 1).translate(0, h / 2, 0) : new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)
    return this.pon(vano(g, clase, w, h), color, a, y, f)
  }
  /** El mismo vano entre dos medidas de cada eje, como `bloque`; lo que pase del máximo se reparte en varios. */
  hueco(a0: number, a1: number, y0: number, y1: number, f: number, color = MADERA, clase = Claro.ventana) {
    const n = Math.ceil((a1 - a0) / 5.1), w = (a1 - a0) / n
    for (let i = 0; i < n; i++) this.claro(clase, a0 + (i + 0.5) * w, y0, w, y1 - y0, f, color)
    return this
  }
  /** Portón de madera con arco, jambas tableradas, archivolta labrada y clave. */
  porton(a: number, y: number, w: number, h: number, f = 0, color = CLARA, clase = Claro.porton) {
    const r = w / 2, j = Math.min(0.55, w * 0.2)
    this.claro(clase, a, y, w, h, f + 0.03)
    for (const s of [-1, 1]) {
      const c = a + s * (r + j / 2)
      this.bloque(c - j / 2, c + j / 2, y, y + h - r, f, f + 0.32, color).labra(Talla.tablero, c - j * 0.42, c + j * 0.42, y + 0.45, y + h - r - 0.25, f + 0.335, color)
      this.bloque(c - j / 2 - 0.05, c + j / 2 + 0.05, y, y + 0.4, f, f + 0.4, color).moldura(c - j / 2 - 0.06, c + j / 2 + 0.06, y + h - r + 0.05, 0.28, 0.42, f, color)
    }
    this.pon(this.rosca(r, r + j * 0.55, 0.22), color, a, y + h - r + 0.05, f).pon(this.rosca(r + j * 0.5, r + j, 0.36), color, a, y + h - r + 0.05, f)
    // Enjutas con follaje a los lados del arco
    const e = r + j, s = new THREE.Shape()
    s.moveTo(-e, 0).absarc(0, 0, e, Math.PI, 0, true).lineTo(e, e + 0.1).lineTo(-e, e + 0.1).closePath()
    this.pon(labrada(new THREE.ShapeGeometry(s, 14), Talla.hojas, 0.62, 0.62), color, a, y + h - r + 0.05, f + 0.06)
    this.pon(labrada(new THREE.BoxGeometry(j * 0.95, j * 1.5, 0.3), Talla.escudo), color, a, y + h + j * 0.55, f + 0.36)
    return this
  }
  reja(a0: number, a1: number, y0: number, y1: number, f: number, paso = 0.22) {
    this.bloque(a0, a1, y1 - 0.06, y1, f - 0.03, f + 0.03, HIERRO).bloque(a0, a1, y0 + 0.06, y0 + 0.1, f - 0.02, f + 0.02, HIERRO)
    const n = Math.max(1, Math.round((a1 - a0) / paso))
    for (let i = 0; i <= n; i++) {
      // Barrotes redondos sin tapas: las cubren el pasamanos y el piso. Uno sí y otro no llevan nudo
      const a = a0 + (a1 - a0) * i / n
      this.pon(new THREE.CylinderGeometry(0.015, 0.015, y1 - y0, 5, 1, true), HIERRO, a, (y0 + y1) / 2, f)
      if (i % 2 && n < 60) this.pon(new THREE.OctahedronGeometry(0.036).scale(1, 1.5, 1), HIERRO, a, y0 + (y1 - y0) * (y1 - y0 > 1.4 ? 0.5 : 0.56), f)
    }
    if (y1 - y0 > 1.4) for (const t of [0.33, 0.67]) this.bloque(a0, a1, y0 + (y1 - y0) * t - 0.02, y0 + (y1 - y0) * t + 0.02, f - 0.022, f + 0.022, HIERRO)
    return this
  }
  balcon(a: number, w: number, y: number, vuelo = 0.75) {
    this.moldura(a - w / 2, a + w / 2, y, 0.34, vuelo)
    // Perillas de bronce en las esquinas
    if (vuelo > 0.5) for (const s of [-1, 1]) this.pon(new THREE.SphereGeometry(0.055, 7, 5), '#7d6a3e', a + s * (w / 2 - 0.05), y + 1.06, vuelo - 0.05)
    this.reja(a - w / 2 + 0.04, a + w / 2 - 0.04, y, y + 1, vuelo - 0.05)
    for (const s of [-1, 1]) for (const f of [0.15, 0.4]) this.bloque(a + s * (w / 2 - 0.05) - 0.015, a + s * (w / 2 - 0.05) + 0.015, y, y + 1, f, f + 0.03, HIERRO)
    for (const s of [-1, 1]) this.bloque(a + s * (w / 2 - 0.05) - 0.03, a + s * (w / 2 - 0.05) + 0.03, y + 0.94, y + 1, 0, vuelo, HIERRO)
    return this
  }
  /** Vano adintelado con jambas, carpintería y remate. */
  vano(a: number, w: number, y0: number, y1: number, op: { marco?: string; ceja?: 'recta' | 'fronton'; hoja?: string; reja?: boolean; puerta?: boolean } = {}) {
    const k = op.marco ?? CLARA, j = Math.min(0.42, w * 0.24)
    this.claro(op.puerta ? Claro.puerta : Claro.ventana, a, y0, w, y1 - y0, 0.03, op.hoja)
    if (!op.puerta) this.moldura(a - w / 2 - j - 0.1, a + w / 2 + j + 0.1, y0, 0.18, 0.26, 0, k)
    for (const s of [-1, 1]) this.bloque(a + s * (w + j) / 2 - j / 2, a + s * (w + j) / 2 + j / 2, y0, y1 + j, 0, 0.16, k)
    this.bloque(a - w / 2, a + w / 2, y1, y1 + j, 0, 0.16, k)
    const c = y1 + j, ancho = w / 2 + j + 0.22
    if (op.ceja) this.moldura(a - ancho, a + ancho, c + 0.32, 0.28, 0.4, 0, k)
    if (op.ceja === 'fronton') {
      const s = new THREE.Shape([new THREE.Vector2(-ancho, 0), new THREE.Vector2(ancho, 0), new THREE.Vector2(0, ancho * 0.42)])
      this.pon(new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }), k, a, c + 0.32, 0)
    }
    if (op.reja) this.reja(a - w / 2, a + w / 2, y0 + 0.1, y1 - 0.1, 0.14, 0.17)
    return this
  }
  pilastra(a: number, y0: number, y1: number, w: number, color = CLARA, vuelo = 0.22) {
    if (w > 0.28 && y1 - y0 > 1.6) this.labra(Talla.tablero, a - w * 0.43, a + w * 0.43, y0 + 0.36, y1 - 0.46, vuelo + 0.012, color)
    return this.bloque(a - w / 2, a + w / 2, y0, y1, 0, vuelo, color).bloque(a - w / 2 - 0.08, a + w / 2 + 0.08, y1 - 0.4, y1, 0, vuelo + 0.1, color).bloque(a - w / 2 - 0.06, a + w / 2 + 0.06, y0, y0 + 0.3, 0, vuelo + 0.08, color)
  }
  /** Remate de jarrón sobre el pretil. */
  jarron(a: number, y: number, h: number, f = -0.3) {
    this.bloque(a - h * 0.16, a + h * 0.16, y, y + h * 0.3, f - h * 0.16, f + h * 0.16, CANTERA)
    this.pon(new THREE.CylinderGeometry(h * 0.1, h * 0.19, h * 0.26, 7), CLARA, a, y + h * 0.43, f).pon(new THREE.CylinderGeometry(h * 0.2, h * 0.08, h * 0.12, 7), CLARA, a, y + h * 0.62, f)
    return this.pon(new THREE.ConeGeometry(h * 0.11, h * 0.34, 7), CLARA, a, y + h * 0.83, f)
  }
  gargola(a: number, y: number) { return this.pon(new THREE.CylinderGeometry(0.1, 0.13, 1.1, 6).rotateX(Math.PI / 2 + 0.12), OSCURA, a, y, 0.5) }
  arbotante(a: number, y: number) {
    this.bloque(a - 0.03, a + 0.03, y, y + 0.06, 0, 0.8, HIERRO)
    return this.pon(farola(new THREE.CylinderGeometry(0.17, 0.1, 0.42, 6)), '#f3dfb2', a, y - 0.32, 0.75).pon(new THREE.ConeGeometry(0.22, 0.16, 6), HIERRO, a, y - 0.03, 0.75)
  }

  /** Arcos sobre columnas o pilares entre a0 y a1. Devuelve la medida de cada tramo. */
  arcos(a0: number, a1: number, n: number, y0: number, y1: number, op: { imposta: number; apoyo: number; pilar?: boolean; grueso?: number; color?: string; piedra?: string }) {
    const w = (a1 - a0) / n, g = op.grueso ?? 0.5, r = w / 2 - op.apoyo * (op.pilar ? 1 : 0.72), k = op.color ?? CANTERA, piedra = op.piedra ?? CLARA
    const forma = new THREE.Shape()
    forma.moveTo(0, op.imposta - y0)
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * w
      forma.lineTo(c - r, op.imposta - y0).absarc(c, op.imposta - y0, r, Math.PI, 0, true)
    }
    forma.lineTo(a1 - a0, op.imposta - y0).lineTo(a1 - a0, y1 - y0).lineTo(0, y1 - y0).closePath()
    this.pon(new THREE.ExtrudeGeometry(forma, { depth: g, bevelEnabled: false, curveSegments: 7 }), k, a0, y0, -g)
    for (let i = 0; i < n; i++) {
      // Rosca del arco
      const c = a0 + (i + 0.5) * w, aro = new THREE.Shape()
      aro.absarc(0, 0, r + 0.26, 0, Math.PI, false).absarc(0, 0, r, Math.PI, 0, true)
      this.pon(sinTras(new THREE.ExtrudeGeometry(aro, { depth: 0.08, bevelEnabled: false, curveSegments: 7 })), piedra, c, op.imposta, 0)
    }
    for (let i = 0; i <= n; i++) {
      const a = a0 + i * w, e = op.apoyo, h = op.imposta - y0
      if (op.pilar) this.bloque(a - e, a + e, y0, op.imposta, -g - 0.05, 0.05, piedra).bloque(a - e * 0.35, a + e * 0.35, op.imposta, y1, 0, 0.14, piedra)
      else this.pon(new THREE.CylinderGeometry(e * 0.62, e * 0.76, h, 10), piedra, a, y0 + h / 2, -g / 2)
      this.bloque(a - e * 1.25, a + e * 1.25, op.imposta - 0.3, op.imposta, -g - 0.1, 0.12, piedra).bloque(a - e * 1.2, a + e * 1.2, y0, y0 + 0.28, -g - 0.1, 0.12, piedra)
    }
    return w
  }
}

/** Lados de un contorno, siempre con el frente hacia afuera (o hacia el patio si `dentro`). */
export function lados(anillo: Punto[], dentro = false): [Punto, Punto][] {
  const area = anillo.reduce((s, p, i) => { const q = anillo[(i + 1) % anillo.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0)
  const r = area > 0 !== dentro ? anillo : [...anillo].reverse()
  return r.map((p, i) => [p, r[(i + 1) % r.length]])
}
export const recta = (m: Modelo, [p, q]: [Punto, Punto], alto: number) => new Lienzo(m, p, q, alto)

export function azotea(m: Modelo, contorno: Punto[], patios: Punto[][], y: number, color = '#c09078') {
  const s = new THREE.Shape(contorno.map(p => new THREE.Vector2(...p)))
  s.holes.push(...patios.map(r => new THREE.Path(r.map(p => new THREE.Vector2(...p)))))
  m.add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), color, 0, y, 0)
}

type Galeria = { n: [number, number]; piso: number; alto: number; dos: boolean; pilar?: boolean; muro: string; ventanas?: boolean; fondo?: number; imposta?: number }
/** Patio con corredores. `n` son los arcos de los lados largo y corto, en el orden del contorno. */
export function patio(m: Modelo, anillo: Punto[], y0: number, g: Galeria) {
  const fondo = g.fondo ?? 3.2
  lados(anillo, true).forEach((l, i) => {
    const t = recta(m, l, g.alto), n = g.n[i % 2], w = t.largo / n, apoyo = g.pilar ? 0.42 : 0.3, r = w / 2 - apoyo
    const plano = (y: number, sube: number) => {
      t.bloque(-fondo, t.largo + fondo, y, sube, -fondo - 0.3, -fondo, g.muro)
      for (let k = 0; k < n; k++) if (k % 2 === 1 || n < 4) t.claro(Claro.puerta, (k + 0.5) * w, y, 1.3, 2.7, -fondo + 0.04).bloque((k + 0.5) * w - 0.85, (k + 0.5) * w + 0.85, y + 2.7, y + 2.95, -fondo, -fondo + 0.1, CLARA)
    }
    const entre = y0 + g.piso, tope = g.dos || g.ventanas ? entre : g.alto
    t.arcos(0, t.largo, n, y0, tope, { imposta: Math.min(tope - r - 0.55, y0 + (g.imposta ?? 3)), apoyo, pilar: g.pilar })
    t.bloque(-fondo, t.largo + fondo, y0 - 1.5, y0 + 0.12, -fondo, 0.1, LOSA)
    plano(y0, tope)
    t.bloque(-fondo, t.largo + fondo, tope - 0.3, tope, -fondo, -0.5, OSCURA).cornisa(tope + 0.05, 0.3, 0.25)
    if (g.dos) {
      const arriba = g.alto - 0.35
      t.arcos(0, t.largo, n, entre, arriba, { imposta: Math.min(arriba - r - 0.35, entre + 2.5), apoyo: apoyo * 0.85 })
      plano(entre, arriba - 0.4)
      t.reja(0, t.largo, entre, entre + 0.95, -0.2, 0.3).bloque(-fondo, t.largo + fondo, arriba - 0.7, arriba - 0.4, -fondo, -0.5, OSCURA).cornisa(g.alto, 0.35, 0.35)
    } else if (g.ventanas) {
      // Nivel alto de sillar con una ventana por arco, medio disco labrado debajo y pilastras en los ejes
      t.bloque(0, t.largo, entre, g.alto, -0.5, 0, CANTERA).bloque(-fondo, t.largo + fondo, y0, y0 + 1.15, -fondo, -fondo + 0.03, '#8f5347')
      for (let k = 0; k < n; k++) {
        const c = (k + 0.5) * w, v0 = entre + 1.9, v1 = v0 + 2.1
        t.claro(Claro.ventana, c, v0, 1.3, v1 - v0).moldura(c - 1.15, c + 1.15, v1 + 0.62, 0.24, 0.32)
        for (const q of [-1, 1]) t.bloque(c + q * 0.82 - 0.17, c + q * 0.82 + 0.17, v0 - 0.1, v1 + 0.3, 0, 0.15, CLARA)
        t.bloque(c - 0.65, c + 0.65, v1, v1 + 0.3, 0, 0.15, CLARA).bloque(c - 1.05, c + 1.05, v0 - 0.22, v0, 0, 0.22, CLARA)
        t.pon(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), CLARA, c, v0 - 0.22, 0.05).bloque(c - 0.05, c + 0.05, v0 - 0.8, v0 - 0.22, 0.09, 0.14, OSCURA)
      }
      for (let k = 0; k <= n; k++) {
        if (k && k < n) t.pilastra(k * w, entre + 0.05, g.alto - 0.75, 0.46, CLARA, 0.14)
        if (k && k < n) t.gargola(k * w, g.alto - 0.35)
      }
      t.bloque(0, t.largo, g.alto - 0.75, g.alto - 0.6, 0, 0.12, CLARA).cornisa(g.alto, 0.35, 0.4)
    }
  })
}
export const piso = (m: Modelo, anillo: Punto[], y: number, color = LOSA) => azotea(m, anillo, [], y, color)
export const centroDe = (a: Punto[]): Punto => [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length]
/** El piso del patio queda por encima del punto más alto del terreno. */
export const nivel = (a: Punto[], suelo: Suelo) => Math.max(...a.map(p => suelo(...p)), suelo(...centroDe(a))) + 0.16

export function fuenteOctagonal(m: Modelo, [x, n]: Punto, y: number, r: number, tazas: number) {
  const z = -n
  m.add(new THREE.CylinderGeometry(r * 1.14, r * 1.18, 0.25, 8), LOSA, x, y + 0.12, z, Math.PI / 8)
  m.add(new THREE.CylinderGeometry(r, r * 0.94, 0.9, 8, 1, true), CLARA, x, y + 0.65, z, Math.PI / 8).add(new THREE.RingGeometry(r * 0.88, r * 1.02, 8).rotateX(-Math.PI / 2), CLARA, x, y + 1.11, z, Math.PI / 8)
  m.add(new THREE.CircleGeometry(r * 0.92, 8).rotateX(-Math.PI / 2), AGUA, x, y + 0.92, z, Math.PI / 8)
  let h = y + 0.6
  for (let i = 0; i < tazas; i++) {
    const t = r * (0.36 - i * 0.13)
    m.prisma(0.34 - i * 0.08, 8, h, h + 1.5, x, z, CLARA, 0.24 - i * 0.05).add(new THREE.CylinderGeometry(t, t * 0.35, 0.3, 12), CANTERA, x, h + 1.6, z)
    h += 1.6
  }
  m.add(new THREE.SphereGeometry(0.24, 8, 6), CLARA, x, h + 0.35, z)
}
export function setos(m: Modelo, a: Punto[], y: number, margen: number, claro: number) {
  const [cx, cy] = centroDe(a), w = Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]), d = Math.hypot(a[2][0] - a[1][0], a[2][1] - a[1][1])
  const [ex, ey] = Math.abs(a[1][0] - a[0][0]) > Math.abs(a[1][1] - a[0][1]) ? [w, d] : [d, w]
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const x0 = claro, x1 = ex / 2 - margen, y0 = claro, y1 = ey / 2 - margen, mx = cx + sx * (x0 + x1) / 2, my = cy + sy * (y0 + y1) / 2, lx = x1 - x0, ly = y1 - y0
    m.caja(lx, ly, y, y + 0.08, mx, -my, '#7d9a4e')
    for (const s of [-1, 1]) m.caja(lx, 0.55, y, y + 0.75, mx, -(my + s * (ly / 2 - 0.28)), VERDE).caja(0.55, ly, y, y + 0.75, mx + s * (lx / 2 - 0.28), -my, VERDE)
  }
}

const GOBIERNO: Punto[] = [[1.9, 67.3], [46.8, 66.5], [48.4, 155.6], [3.5, 156.4]]
const PATIOS_GOBIERNO: Punto[][] = [[[14.4, 77.3], [14.9, 98.9], [36.7, 98.4], [36.3, 76.8]], [[15.5, 130.9], [37.4, 130.6], [37.1, 115.5], [15.3, 115.9]], [[37.7, 149.6], [37.6, 143.1], [15.7, 143.4], [15.9, 150]]]
/** Perillón ancho de los pretiles: panza abierta sobre cuello delgado, dado y aguja. */
function copa(m: Modelo, x: number, z: number, y: number, h: number) {
  m.caja(h * 0.34, h * 0.34, y, y + h * 0.13, x, z, CANTERA)
  m.add(new THREE.LatheGeometry([[0.1, 0.13], [0.075, 0.2], [0.09, 0.26], [0.27, 0.38], [0.29, 0.43], [0.15, 0.48], [0.11, 0.68], [0.05, 0.72], [0.11, 0.8], [0.1, 0.84], [0.035, 0.89], [0.05, 0.94], [0, 1]].map(([r, t]) => new THREE.Vector2(r * h, t * h)), 8), CANTERA, x, y, z, Math.PI / 8)
}
/** Torreón de esquina: cuatro arcos, corona de volutas que vuelan en las diagonales, remate y veleta. Mide 5.2 m sin la veleta. */
function torreon(m: Modelo, x: number, z: number, y: number, giro: number) {
  m.caja(2.5, 2.5, y, y + 0.25, x, z, CLARA, giro)
  for (let q = 0; q < 4; q++) {
    const a = giro + q * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), d = a + Math.PI / 4
    m.arcada(1.95, y + 0.25, y + 2.45, 0.34, 1, x + s * 0.975, z + c * 0.975, a, CANTERA, 0.62, 0, 0.86)
    m.caja(0.62, 0.62, y + 0.25, y + 0.6, x + Math.sin(d) * 1.3, z + Math.cos(d) * 1.3, CANTERA, a)
    m.labra(Talla.hojas, 1.3, 1.15, x + s * 0.72, y + 2.75, z + c * 0.72, a, 1, 1, CLARA)
    // Voluta gruesa en la esquina, enrollada hacia afuera
    const v = new THREE.Shape().moveTo(0, 0).lineTo(1.2, 0).absarc(1.42, 0.62, 0.62, -Math.PI / 2 - 0.36, Math.PI * 0.62, false).quadraticCurveTo(0.75, 1.1, 0.4, 1.9).lineTo(0, 1.9).closePath() as THREE.Shape
    m.add(new THREE.ExtrudeGeometry(v, { depth: 0.44, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.22), CANTERA, x, y + 2.65, z, d)
    const k = Math.cos(d), t = -Math.sin(d)
    m.add(new THREE.CylinderGeometry(0.22, 0.22, 0.58, 10).rotateX(Math.PI / 2), CLARA, x + k * 1.35, y + 3.5, z + t * 1.35, d)
    m.add(new THREE.TorusGeometry(0.46, 0.05, 4, 14).scale(1, 1, 5), CLARA, x + k * 1.42, y + 3.27, z + t * 1.42, d)
  }
  m.caja(2.35, 2.35, y + 2.45, y + 2.65, x, z, CLARA, giro).caja(1.4, 1.4, y + 2.65, y + 3.95, x, z, CANTERA, giro)
  m.add(new THREE.LatheGeometry([[0.82, 0], [0.6, 0.16], [0.36, 0.42], [0.2, 0.8], [0.3, 0.86], [0.3, 0.98], [0.13, 1.06], [0.36, 1.2], [0.36, 1.27], [0.14, 1.4], [0.09, 1.62], [0.15, 1.68], [0, 1.85]].map(([r, t]) => new THREE.Vector2(r, t * 0.9)), 8), CLARA, x, y + 3.92, z, giro + Math.PI / 8)
  // Veleta de hierro
  m.caja(0.05, 0.05, y + 5.4, y + 7, x, z, HIERRO).caja(0.95, 0.04, y + 6.2, y + 6.25, x, z, HIERRO, giro + 0.5).caja(0.04, 0.6, y + 5.95, y + 6, x, z, HIERRO, giro + 0.5)
  m.add(new THREE.ConeGeometry(0.13, 0.3, 4).rotateZ(-Math.PI / 2), HIERRO, x + Math.cos(giro + 0.5) * 0.5, y + 6.22, z - Math.sin(giro + 0.5) * 0.5, giro + 0.5).caja(0.34, 0.03, y + 6.55, y + 6.8, x, z, HIERRO, giro + 0.5)
}
/** Toldo de lona blanca, en declive y con faldón. */
function toldo(t: Lienzo, a: number, w: number, y: number, vuelo: number) {
  const LONA = '#fbfaff', s = new THREE.Shape([[0.05, 0], [vuelo, -1.05], [vuelo, -1.15], [0.05, -1.15]].map(p => new THREE.Vector2(...p as Punto)))
  t.pon(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), LONA, a, y, 0)
  for (let i = 0, n = Math.round(w / 0.36); i < n; i++) t.bloque(a - w / 2 + i * w / n + 0.02, a - w / 2 + (i + 1) * w / n - 0.02, y - 1.38, y - 1.15, vuelo - 0.05, vuelo, i % 2 ? '#ecebf2' : LONA)
}
/** Bandera de México ondeando hacia el poniente; `y` es el canto de arriba. */
function bandera(t: Lienzo, a: number, y: number, f: number) {
  const w = 3.4, h = 1.95
  ;['#1f6b45', '#ececf0', '#b3262e'].forEach((color, k) => {
    const g = new THREE.PlaneGeometry(w / 3, h, 5, 1), p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) + w * (k + 0.5) / 3; p.setXYZ(i, -u, p.getY(i) - u * 0.12, Math.sin(u * 2.4) * 0.05 * u) }
    g.computeVertexNormals()
    g.userData.lisa = true
    t.pon(g, color, a - 0.08, y - h / 2, f)
  })
}
/** Palacio de Gobierno, antes Seminario Tridentino: siete vanos hacia Madero, pilastras pareadas, torreones y frontón mixtilíneo. */
function gobierno(suelo: Suelo) {
  const m = new Modelo(), b = suelo(24, 64), H = b + 11.6, E = b + 5.9
  const l = lados(GOBIERNO)
  l.forEach((par, i) => {
    const t = recta(m, par, H), frente = i === 0, calle = i === 0 || i === 3
    t.bloque(0, t.largo, b - 4, H, -0.6, 0, CANTERA)
    if (!calle) return
    const n = frente ? 7 : 13, w = (t.largo - 2.4) / n
    // El zócalo se abre donde va la puerta
    for (const [u, v] of frente ? [[-0.15, t.largo / 2 - 1.67], [t.largo / 2 + 1.67, t.largo + 0.15]] : [[-0.15, t.largo + 0.15]]) t.bloque(u, v, b - 4, b + 1, 0, 0.3, OSCURA)
    t.cornisa(E, 0.32, 0.32).cornisa(H, 0.5, 0.55)
    for (let k = 0; k <= n; k++) for (const s of k === 0 ? [0.6] : k === n ? [-0.6] : [-0.62, 0.62]) {
      const a = 1.2 + k * w + s
      t.pilastra(a, b + 1, E - 0.5, 0.62).pilastra(a, E, H - 0.8, 0.56)
      if (k && k < n) copa(m, ...t.en(a, -0.3), H, 1.75)
    }
    // Un perillón a cada lado de los torreones
    for (const a of frente ? [3.6, t.largo - 3.6] : [t.largo - 3.6]) copa(m, ...t.en(a, -0.3), H, 1.75)
    for (let k = 1; k < n; k++) t.pon(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 6).rotateX(Math.PI / 2 - 0.12), OSCURA, 1.2 + k * w, H - 0.32, 0.95)
    for (let k = 0; k < n; k++) {
      const a = 1.2 + (k + 0.5) * w, centro = frente && k === 3
      if (centro) {
        t.vano(a, 2.5, b, b + 4.3, { puerta: true, ceja: 'recta' })
        // Paño claro que sube hasta el frontón, con su puerta-ventana, medio arco y dos coronas de hojas
        const CREMA = '#f1dcc4', par1 = [0, t.largo].map(q => { const [x, z] = t.en(q, 0.1); return [x, -z] as Punto }) as [Punto, Punto], u = recta(m, par1, H)
        t.bloque(a - 2.7, a + 2.7, E, H, 0, 0.1, CREMA).bloque(a - 2.55, a + 2.55, H - 0.85, H, 0, 0.6, CREMA).balcon(a, 5, E + 0.05, 1.15)
        u.vano(a, 1.5, E + 0.1, E + 3, { ceja: 'recta' }).pon(new THREE.TorusGeometry(0.75, 0.12, 5, 14, Math.PI), CLARA, a, E + 3.95, 0.04)
        for (const x of [-1.55, 1.55]) u.pon(new THREE.TorusGeometry(0.42, 0.11, 5, 14), CLARA, a + x, E + 4.3, 0.04)
        toldo(t, a, 4.6, E + 3.75, 1.5)
        // Frontón mixtilíneo con escudo, remates y asta
        const perfil = (k: number, y: number, s: THREE.Shape | THREE.Path = new THREE.Shape()) => s.moveTo(-2.9 * k, y).quadraticCurveTo(-2 * k, 0.3, -1.8 * k, 1.35 * k).lineTo(-1.42 * k, 1.45 * k).lineTo(-1.42 * k, 2.1).absarc(0, 2.1, 1.42 * k, Math.PI, 0, true).lineTo(1.42 * k, 1.45 * k).lineTo(1.8 * k, 1.35 * k).quadraticCurveTo(2 * k, 0.3, 2.9 * k, y).closePath()
        const marco = perfil(1, 0) as THREE.Shape
        t.pon(new THREE.ExtrudeGeometry(perfil(0.86, 0) as THREE.Shape, { depth: 1, bevelEnabled: false, curveSegments: 6 }), CREMA, a, H, -0.5)
        marco.holes.push(perfil(0.85, 0.02, new THREE.Path()) as THREE.Path)
        t.pon(new THREE.ExtrudeGeometry(marco, { depth: 1.32, bevelEnabled: false, curveSegments: 6 }), CANTERA, a, H, -0.56)
        t.pon(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 16).rotateX(Math.PI / 2), CLARA, a, H + 1.55, 0.56).labra(Talla.escudo, a - 0.55, a + 0.55, H + 1, H + 2.1, 0.65)
        for (const x of [-2.75, 2.75]) copa(m, ...t.en(a + x, -0.3), H, 1.5)
        for (const x of [-1.62, 1.62]) copa(m, ...t.en(a + x, 0.1), H + 1.35, 1)
        t.bloque(a - 0.42, a + 0.42, H + 3.4, H + 4.1, -0.3, 0.5, CANTERA).bloque(a - 0.55, a + 0.55, H + 4.1, H + 4.25, -0.42, 0.62, CLARA)
        copa(m, ...t.en(a, 0.1), H + 4.25, 1.8)
        t.pon(new THREE.CylinderGeometry(0.06, 0.09, 9, 6), HIERRO, a - 1.3, H + 4.5, -0.9)
        bandera(t, a - 1.3, H + 8.9, -0.9)
      } else {
        t.vano(a, 1.35, b + 1.9, b + 4.1, { ceja: 'recta' }).balcon(a, 2, b + 1.75, 0.35)
        t.vano(a, 1.35, E + 0.15, E + 2.9, { ceja: 'recta' }).balcon(a, 2.7, E + 0.1)
        if (frente) toldo(t, a, 2.5, E + 3.55, 1.25)
      }
      if (k % 2 === 0) t.gargola(a, H - 0.15)
    }
    if (frente) for (const a of [t.largo / 2 - 2.6, t.largo / 2 + 2.6]) t.arbotante(a, b + 3.6)
  })
  // Torreones abiertos en las esquinas del frente
  const f = recta(m, l[0], H)
  for (const a of [1.35, f.largo - 1.35]) torreon(m, ...f.en(a, -1.35), H, f.giro)
  azotea(m, GOBIERNO, PATIOS_GOBIERNO, H - 0.8)
  PATIOS_GOBIERNO.forEach((p, i) => {
    const y = nivel(p, suelo)
    piso(m, p, y)
    const largo = (k: number) => Math.hypot(p[(k + 1) % 4][0] - p[k][0], p[(k + 1) % 4][1] - p[k][1]), r = lados(p, true)[0], primero = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1])
    const n = (v: number) => Math.max(2, Math.round(v / 3.1)), otro = Math.abs(primero - largo(0)) < 0.6 ? largo(1) : largo(0)
    patio(m, p, y, { n: [n(primero), n(otro)], piso: 5.2, alto: H - 0.4, dos: true, muro: i ? CAL : CANTERA, fondo: i === 2 ? 2 : 3.2 })
  })
  return [m]
}

const NICOLAS: Punto[] = [[-283.6, 71.5], [-241, 70.5], [-239, 161.2], [-281.5, 162.2]]
const PATIOS_NICOLAS: Punto[][] = [[[-271, 82.3], [-249.5, 81.8], [-249, 102.6], [-270.5, 103.1]], [[-271.1, 120], [-248.6, 119.5], [-248.3, 134.4], [-270.8, 134.9]], [[-269.3, 146], [-248.6, 145.5], [-248.4, 154.3], [-269.1, 154.8]]]
/** Colegio de San Nicolás: mampostería con cantería, nueve vanos con frontón, remate curvo al centro. */
function sanNicolas(suelo: Suelo) {
  const m = new Modelo(), tosco = new Modelo(), b = suelo(-262, 68), H = b + 11, E = b + 5.5, K = '#cfb48f', PIEDRA = '#cabda3', ZOCALO = '#a89778'
  lados(NICOLAS).forEach((par, i) => {
    const t = recta(m, par, H), frente = i === 0, calle = i === 0 || i === 3
    recta(tosco, par, H).bloque(0, t.largo, b - 4, H, -0.6, 0, PIEDRA)
    if (!calle) return
    const n = frente ? 9 : 17, w = (t.largo - 1.6) / n
    for (const [u, v] of frente ? [[-0.12, t.largo / 2 - 1.42], [t.largo / 2 + 1.42, t.largo + 0.12]] : [[-0.12, t.largo + 0.12]]) t.bloque(u, v, b - 4, b + 0.95, 0, 0.25, ZOCALO).bloque(u, v, b + 0.95, b + 1.15, 0, 0.32, K)
    t.cornisa(E, 0.35, 0.35, K)
    t.bloque(0, t.largo, H - 1.5, H - 1.05, 0, 0.12, K).cornisa(H - 0.6, 0.4, 0.55, K).bloque(0, t.largo, H - 0.6, H, -0.5, 0.05, K)
    for (let k = 0; k <= n; k++) {
      const a = k === 0 ? 0.45 : k === n ? t.largo - 0.45 : 0.8 + k * w
      t.pilastra(a, b + 1.15, E - 0.6, 0.62, K).pilastra(a, E, H - 1.5, 0.56, K)
      for (const d of [-0.14, 0, 0.14]) t.bloque(a + d - 0.02, a + d + 0.02, E + 0.4, H - 2, 0.22, 0.25, ZOCALO)
    }
    for (let k = 0; k < n; k++) {
      const a = 0.8 + (k + 0.5) * w, centro = frente && k === 4
      if (centro) t.vano(a, 2, b, b + 4, { marco: K, puerta: true, hoja: '#2f2522' }).vano(a, 1.4, E + 0.1, E + 2.9, { marco: K, ceja: 'fronton' }).balcon(a, w * 2 + 2.7, E + 0.05, 0.95)
      else {
        t.vano(a, 1.55, b + 1.25, b + 4.1, { marco: K, reja: true, ceja: 'recta' }).vano(a, 1.4, E + 0.1, E + 2.9, { marco: K, ceja: 'fronton' })
        // El balcón del centro es corrido y abarca tres vanos
        if (!frente || Math.abs(k - 4) > 1) t.balcon(a, 2.7, E + 0.05, 0.7)
      }
    }
    if (frente) {
      // Remate escalonado: frontón trunco de mampostería, roleos, cuerpo labrado y remate con figura
      const a = t.largo / 2, pieza = (p: number[][], f0: number, f1: number, y: number, color: string, en: Lienzo = t) => en.pon(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(v => new THREE.Vector2(v[0], v[1]))), { depth: f1 - f0, bevelEnabled: false }), color, a, y, f0)
      pieza([[-3.5, 0], [3.5, 0], [1.7, 1.75], [-1.7, 1.75]], -0.45, 0.05, H, PIEDRA, recta(tosco, par, H))
      for (const q of [-1, 1]) {
        pieza([[q * 3.8, 0], [q * 1.75, 1.95], [q * 1.75, 1.65], [q * 3.35, 0]], -0.5, 0.32, H, K)
        for (const [x, y, r] of [[2.75, 1.35, 0.34], [1.95, 2.25, 0.46], [1.35, 3.6, 0.3]]) t.pon(new THREE.CylinderGeometry(r, r, 0.55, 12).rotateX(Math.PI / 2), K, a + q * x, H + y, -0.12).pon(new THREE.TorusGeometry(r * 0.6, 0.06, 5, 12), CLARA, a + q * x, H + y, 0.17)
      }
      t.moldura(a - 1.9, a + 1.9, H + 1.98, 0.3, 0.42, 0, K).bloque(a - 1.35, a + 1.35, H + 1.98, H + 3.4, -0.55, 0.2, K).labra(Talla.escudo, a - 1, a + 1, H + 2.1, H + 3.35, 0.23, K)
      t.moldura(a - 1.5, a + 1.5, H + 3.65, 0.28, 0.35, 0.05, K)
      const [rx, rz] = t.en(a, -0.15)
      m.prisma(1.05, 4, H + 3.65, H + 4.7, rx, rz, K, 0.5).caja(0.85, 0.85, H + 4.7, H + 4.85, rx, rz, K, t.giro)
      m.add(new THREE.LatheGeometry([[0.2, 0], [0.42, 0.25], [0.44, 0.55], [0.22, 0.75], [0.3, 0.85], [0.3, 1.3], [0.2, 1.4], [0, 1.42]].map(([r, y]) => new THREE.Vector2(r, y)), 10), K, rx, H + 4.85, rz)
      t.pon(new THREE.CylinderGeometry(0.05, 0.08, 8, 6), HIERRO, a + 1, H + 4, -1)
      for (const x of [-w, w]) t.arbotante(a + x * 0.5, b + 3.9)
    }
  })
  azotea(m, NICOLAS, PATIOS_NICOLAS, H - 0.9, '#b98a78')
  PATIOS_NICOLAS.forEach((p, i) => {
    const y = nivel(p, suelo)
    piso(m, p, y, i ? '#b3a497' : LOSA)
    const n = i === 0 ? 7 : i === 1 ? 5 : 3
    patio(m, p, y, { n: i === 0 ? [7, 7] : corto(p) ? [n, 7] : [7, n], piso: 4.9, alto: H - 0.5, dos: true, muro: CAL, fondo: 2.8 })
    if (i) return
    // Jardín con el monumento a Hidalgo al centro
    setos(m, p, y, 2.2, 2.6)
    const [x, z] = [centroDe(p)[0], -centroDe(p)[1]]
    for (const [w, y0, y1] of [[3.6, 0, 0.35], [2.9, 0.35, 0.7], [2.1, 0.7, 1.8], [1.5, 1.8, 3.6], [1.8, 3.6, 3.85]]) m.caja(w, w, y + y0, y + y1, x, z, CLARA)
    yergue('hidalgo', x, -z, y + 3.85, 0, 1.3)
  })
  return [m, tosco]
}
/** Verdadero si el primer lado del recorrido interior es el corto. */
function corto(p: Punto[]) {
  const d = lados(p, true).slice(0, 2).map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]))
  return d[0] < d[1]
}

const CLAVIJERO: Punto[] = [[-306.2, 107], [-306.2, 111.7], [-290.9, 111.6], [-289.6, 244.8], [-335.3, 245.2], [-335.8, 203.2], [-304.5, 202.9], [-304.8, 173.2], [-352.3, 173.7], [-353, 107.2]]
const PATIO_CLAVIJERO: Punto[] = [[-306.2, 127.1], [-339.9, 127.4], [-339.7, 159.5], [-306, 159.3]]
/** Palacio Clavijero, antes colegio jesuita: larga fachada a El Nigromante, torre de esquina y patio de siete arcos por lado. Alturas por gente en foto. */
function clavijero(suelo: Suelo) {
  const m = new Modelo(), b = suelo(-289, 143), H = b + 13.6, E = b + 7
  lados(CLAVIJERO).forEach((par, i) => {
    const t = recta(m, par, H)
    // Los muros de servicio, al poniente y en el patio de atrás, van encalados
    const servicio = par.every(p => p[0] < -330) || par.every(p => p[1] > 173 && p[1] < 204 && p[0] < -300)
    t.bloque(0, t.largo, b - 5, H, -0.6, 0, servicio ? '#e3e6e4' : CANTERA).cornisa(H, servicio ? 0.2 : 0.4, servicio ? 0.15 : 0.4)
    const visible = i === 2 || i === 1 || i === 3
    if (!visible) return
    t.bloque(-0.1, t.largo + 0.1, b - 5, b + 1.3, 0, 0.14, OSCURA).cornisa(E, 0.26, 0.26)
    const portal = i === 2 ? 143.3 - 111.6 : -99, paso = 4.7
    // Los vanos se reparten desde la portada hacia ambos extremos
    const ejes: number[] = []
    if (i === 2) {
      for (let a = portal + 5.2; a < t.largo - 2; a += paso) ejes.push(a)
      for (let a = portal - 5.2; a > 5.5; a -= paso) ejes.push(a)
    } else for (let k = 0, n = Math.floor(t.largo / paso); k < n; k++) ejes.push((k + 0.5) * t.largo / n)
    for (const a of ejes) {
      t.vano(a, 1.35, b + 2.5, b + 4.9, { marco: CANTERA, reja: true })
      t.vano(a, 1.3, E + 1.35, E + 3.3, { ceja: 'recta', hoja: '#d9d4c8' })
      // Repisa con roleos bajo la ventana
      t.bloque(a - 1.2, a + 1.2, E + 1.1, E + 1.33, 0, 0.34, CLARA).pon(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), CLARA, a, E + 1.1, 0.07)
      t.jarron(a + paso / 2, H, 1.5).gargola(a, H - 0.1)
    }
    if (i !== 2) return
    t.vano(portal, 2.7, b, b + 5.6, { puerta: true, ceja: 'recta', hoja: '#3a2b25' })
    for (const s of [-1, 1]) t.pilastra(portal + s * 2.3, b, E - 0.3, 0.6, CLARA, 0.35).pilastra(portal + s * 1.7, E, H, 0.5, CLARA, 0.3).arbotante(portal + s * 3.4, b + 3.7).jarron(portal + s * 1.9, H, 1.9)
    t.bloque(portal - 2.8, portal + 2.8, E - 0.5, E + 0.05, 0, 0.7, CLARA).vano(portal, 1.4, E + 1, E + 3.4, { ceja: 'recta' })
    const s = new THREE.Shape()
    s.moveTo(-1.9, 0).quadraticCurveTo(-1.3, 0.5, -1.3, 1.6).quadraticCurveTo(-0.9, 2.5, 0, 2.6).quadraticCurveTo(0.9, 2.5, 1.3, 1.6).quadraticCurveTo(1.3, 0.5, 1.9, 0).closePath()
    t.pon(new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false, curveSegments: 5 }), CLARA, portal, H, -0.3).pon(new THREE.CylinderGeometry(0.6, 0.6, 0.16, 12).rotateX(Math.PI / 2), OSCURA, portal, H + 1.35, 0.34)
    t.pon(new THREE.CylinderGeometry(0.05, 0.07, 6, 6), HIERRO, portal, H + 4.6, -0.8)
  })
  torre(m, -293.6, -114.4, [{ w: 4.4, y0: H - 1, y1: H + 0.4 }, { w: 3.7, y0: H + 0.4, y1: H + 4, vanos: 1 }, { w: 2.9, y0: H + 4, y1: H + 6.8, vanos: 1 }], { cupula: H + 8, linterna: H + 8.6, cruz: H + 9.8 })
  azotea(m, CLAVIJERO, [PATIO_CLAVIJERO], H - 0.8)
  const y = nivel(PATIO_CLAVIJERO, suelo), c = centroDe(PATIO_CLAVIJERO)
  piso(m, PATIO_CLAVIJERO, y)
  // Trazos de cantera roja del pavimento
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + Math.PI / 8, s = new THREE.Shape([[4.6, 0], [13.5, -2.6], [13.5, 2.6]].map(p => new THREE.Vector2(...p as Punto)))
    m.add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), '#b57f6c', c[0], y + 0.03, -c[1], a)
  }
  patio(m, PATIO_CLAVIJERO, y, { n: [7, 7], piso: 6.7, alto: H - 0.3, dos: false, ventanas: true, pilar: true, muro: '#ebeaee', fondo: 4, imposta: 3.7 })
  fuenteOctagonal(m, c, y, 3.6, 2)
  return [m]
}

const ALMAGRE = '#bf5540', CREMA = '#ebe6dc'
/** Ventana con dintel rebajado y marco de cantera; `y1` es la clave. */
function rebajada(l: Lienzo, a: number, w: number, y0: number, y1: number) {
  const r = w / 2, f = (e: number) => new THREE.Shape().moveTo(-r - e, -e * 0.6).lineTo(-r - e, y1 - y0 - 0.06 + e * 0.9).quadraticCurveTo(0, y1 - y0 + 0.06 + e * 1.1, r + e, y1 - y0 - 0.06 + e * 0.9).lineTo(r + e, -e * 0.6).closePath() as THREE.Shape
  l.pon(new THREE.ExtrudeGeometry(f(0.3), { depth: 0.1, bevelEnabled: false }), CLARA, a, y0, 0).pon(vano(new THREE.ShapeGeometry(f(0)), Claro.vitral, w, y1 - y0), MADERA, a, y0, 0.11)
  for (let i = 1; i < 5; i++) l.bloque(a - r + w * i / 5 - 0.02, a - r + w * i / 5 + 0.02, y0, y1 - 0.2, 0.14, 0.17, HIERRO)
  for (let i = 1; i < 6; i++) l.bloque(a - r, a + r, y0 + (y1 - y0) * i / 6 - 0.02, y0 + (y1 - y0) * i / 6 + 0.02, 0.14, 0.17, HIERRO)
}
/** Contrafuerte de tres retallos con declive arriba. */
function contrafuerte(l: Lienzo, a: number, w: number, y: number, alto: number) {
  const c = [[0, 4.2, 2], [4.2, 9.4, 1.55], [9.4, alto, 1.15]]
  for (const [y0, y1, f] of c) l.bloque(a - w / 2, a + w / 2, y0 ? y + y0 : y - 4, y + y1, 0, f, CANTERA).moldura(a - w / 2 - 0.12, a + w / 2 + 0.12, y + y1 + 0.02, 0.26, f + 0.14, 0, CLARA)
  l.pon(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [1.1, 0], [0, 0.7]].map(p => new THREE.Vector2(...p as Punto))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), CANTERA, a, y + alto + 0.02, 0)
}

/** Ex templo de la Compañía de Jesús, hoy biblioteca: torres de cuerpo cuadrado y ochavado, cúpula roja en el crucero y otra con óculos detrás de la nave. */
function compania(suelo: Suelo) {
  const m = new Modelo(), tosco = new Modelo(), b = suelo(-304, 97), N = b + 13.4, B = b + 14.6, MURO = '#cdb5a0'
  const nave: Punto[] = [[-343.8, 88], [-332.5, 87.9], [-332.4, 91.8], [-306.5, 91.8], [-306.4, 103], [-331.9, 103], [-331.9, 107], [-343.8, 107.1], [-343.8, 102.7], [-350, 102.8], [-350.1, 92.7], [-343.7, 92.7]]
  lados(nave).forEach(par => {
    const t = recta(m, par, N)
    recta(tosco, par, N).bloque(0, t.largo, b - 4, N, -0.6, 0, MURO)
    t.cornisa(N, 0.25, 0.3)
    for (const a of [0.4, t.largo - 0.4]) t.bloque(a - 0.4, a + 0.4, b - 4, N - 0.4, 0, 0.05, CANTERA)
  })
  azotea(m, nave, [], N - 0.4, '#a5584a')
  // Costado sur: contrafuertes, ventanas de dintel rebajado y la portada lateral entre dos de ellos
  const sur = recta(m, [[-332.4, 91.8], [-313.1, 91.8]], N), D = 11.3, frente = recta(m, [[-343.8, 88], [-332.5, 87.9]], N)
  for (const [a, w] of [[7.2, 1.8], [15.4, 1.6]]) contrafuerte(sur, a, w, b, 12.4)
  contrafuerte(frente, 10.4, 1.8, b, 12.4)
  rebajada(frente, 4.9, 1.6, b + 9, b + 11.5)
  for (const a of [3, D]) rebajada(sur, a, 1.6, b + 8.6, b + 11.2)
  for (const a of [2.2, 5.6, 14]) sur.gargola(a, N - 0.7)
  sur.porton(D, b, 2.6, 4.2, 0, CLARA).bloque(D - 2.9, D + 2.9, b + 4.95, b + 5.5, 0, 0.35, CLARA).moldura(D - 3.1, D + 3.1, b + 5.85, 0.4, 0.75)
  for (const s of [-1, 1]) {
    for (const d of [2.05, 2.65]) sur.pilastra(D + s * d, b, b + 5, 0.44, CLARA, 0.3)
    // Roleos que bajan del tablero a la cornisa
    sur.pon(new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(s * 1.45, 0).lineTo(s * 2.7, 0).quadraticCurveTo(s * 1.75, 0.3, s * 1.45, 1.6).closePath() as THREE.Shape, { depth: 0.2, bevelEnabled: false }), CLARA, D, b + 5.87, 0)
    perillon(m, ...sur.en(D + s * 2.6, 0.35), b + 5.85, 1.2)
  }
  sur.bloque(D - 1.45, D + 1.45, b + 5.87, b + 7.7, 0, 0.16, CLARA).labra(Talla.tablero, D - 1.2, D + 1.2, b + 6.1, b + 7.5, 0.18, CLARA).moldura(D - 1.6, D + 1.6, b + 7.95, 0.26, 0.4)

  // Torres: base de mampostería con esquinas de sillar, cuerpo de dos arcos por cara, ochavo y pirámide roja
  for (const n of [90, 105]) {
    const x = -309.8, base = planta(x, -n, 6.6)
    for (const par of lados(base)) {
      const t = recta(m, par, B)
      recta(tosco, par, B).bloque(0, t.largo, b - 4, B, -0.6, 0, MURO)
      for (const a of [0.45, t.largo - 0.45]) t.bloque(a - 0.45, a + 0.45, b - 4, B - 0.4, 0, 0.05, CANTERA)
      for (const y of [3.4, 9.2]) t.moldura(-0.25, t.largo + 0.25, b + y, 0.3, 0.27)
      t.moldura(-0.45, t.largo + 0.45, B, 0.5, 0.48)
    }
    azotea(m, base, [], B - 0.03, '#8d7467')
    campanario(m, planta(x, -n, 5.7), { y0: B, y1: B + 5.9, vanos: 2, luz: 1.2, piso: 1.4, clave: 4.9, columnas: 'pilastra', vuelo: 0.4, grueso: 0.7, campanas: 1 })
    campanario(m, ochavo(x, -n, 2.5), { y0: B + 5.9, y1: B + 9.9, vanos: 1, luz: 0.95, piso: 0.75, clave: 3, columnas: 'pilastra', vuelo: 0.5, grueso: 0.5 })
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) m.pinaculo(x + sx * 2.6, -n + sz * 2.6, B + 5.9, 1.4)
    for (const [px, pn] of ochavo(x, -n, 2.55)) m.pinaculo(px, -pn, B + 9.9, 0.95)
    m.prisma(2.55, 8, B + 9.9, B + 12.1, x, -n, ALMAGRE, 0.3).add(new THREE.SphereGeometry(0.34, 10, 7), '#3c3a3a', x, B + 12.3, -n)
    cruzForja(m, x, -n, B + 12.5, B + 14.2)
  }

  // Fachada hacia el jardín de El Nigromante
  const f = recta(m, [[-306.4, 93.3], [-306.4, 101.7]], N), c = f.largo / 2
  f.bloque(0, f.largo, b - 4, N, -0.8, 0.05, CANTERA)
  f.porton(c, b + 0.1, 2.7, 5, 0.05).bloque(c - 2.2, c + 2.2, b - 1, b + 0.1, 0, 1.2, OSCURA)
  for (const s of [-1, 1]) for (const d of [2.35, 3.25]) f.pilastra(c + s * d, b, b + 5.7, 0.62, CLARA, 0.42).pilastra(c + s * d, b + 7.9, b + 12.1, 0.5, CLARA, 0.36)
  f.bloque(c - 3.8, c + 3.8, b + 5.7, b + 6.3, 0, 0.45, CLARA).moldura(c - 3.95, c + 3.95, b + 6.7, 0.42, 0.85)
  // Antepecho de tableros entre los dos cuerpos
  f.bloque(c - 3.7, c + 3.7, b + 6.7, b + 7.6, 0, 0.3, CANTERA).moldura(c - 3.8, c + 3.8, b + 7.9, 0.3, 0.55)
  for (let k = -4; k <= 4; k++) f.bloque(c + k * 0.78 - 0.27, c + k * 0.78 + 0.27, b + 6.85, b + 7.45, 0.3, 0.36, CLARA)
  const [wx, wz] = f.en(c, 0.08)
  m.vano(1.5, 2.9, wx, b + 8.1, wz, f.giro)
  for (const s of [-1, 1]) f.columna(c + s * 1.35, b + 7.9, b + 11.2, 0.17, 0.3)
  f.bloque(c - 3.6, c + 3.6, b + 12.1, b + 12.6, 0, 0.4, CLARA).friso(c - 3.5, c + 3.5, b + 12.14, b + 12.56, 0.42).moldura(c - 3.8, c + 3.8, b + 13, 0.42, 0.75)
  // Frontón triangular labrado, con roleos en las puntas y un dado arriba
  const tri = (k: number, y: number) => new THREE.Shape([[-3.5 * k, y], [3.5 * k, y], [0.55 * k, 3.9 * k + y], [-0.55 * k, 3.9 * k + y]].map(p => new THREE.Vector2(...p as Punto)))
  f.pon(new THREE.ExtrudeGeometry(tri(1, 0), { depth: 0.75, bevelEnabled: false }), CANTERA, c, b + 13, -0.45)
  for (const s of [-1, 1]) {
    f.pon(new THREE.ExtrudeGeometry(new THREE.Shape([[s * 3.65, 0], [s * 0.6, 4.05], [s * 0.45, 3.7], [s * 3.1, 0]].map(p => new THREE.Vector2(...p as Punto))), { depth: 0.95, bevelEnabled: false }), CLARA, c, b + 13, -0.5)
    f.labra(Talla.hojas, c + (s > 0 ? 0.75 : -2.2), c + (s > 0 ? 2.2 : -0.75), b + 13.15, b + 14.5, 0.33)
  }
  f.pon(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 18).rotateX(Math.PI / 2), CLARA, c, b + 14.3, 0.36).labra(Talla.escudo, c - 0.42, c + 0.42, b + 13.9, b + 14.7, 0.44).labra(Talla.concha, c - 0.6, c + 0.6, b + 15.1, b + 15.9, 0.33)
  f.bloque(c - 0.6, c + 0.6, b + 16.9, b + 17.3, -0.5, 0.4, CLARA).bloque(c - 0.35, c + 0.35, b + 17.3, b + 17.7, -0.35, 0.25, CANTERA)

  // Cúpula del crucero: tambor bajo encalado con lunetos rojos, casquete liso y linternilla alta
  const [x, z] = [-338.1, -97.6], T = b + 16.2, tambor = ochavo(x, z, 5.2)
  for (const par of lados(tambor)) {
    const t = recta(m, par, T), l = t.largo
    t.bloque(0, l, N - 0.5, T, -0.5, 0, CREMA).moldura(-0.15, l + 0.15, T, 0.28, 0.3)
    t.pon(new THREE.ExtrudeGeometry(new THREE.Shape().moveTo(-1.35, 0).lineTo(1.35, 0).lineTo(0.95, 0.85).quadraticCurveTo(0, 1.35, -0.95, 0.85).closePath() as THREE.Shape, { depth: 0.05, bevelEnabled: false }), ALMAGRE, l / 2, N + 0.65, 0)
    const [px, pz] = t.en(0.1, -0.1)
    m.pinaculo(px, pz, T, 1.2)
  }
  m.prisma(5.5, 8, T, T + 0.8, x, z, CREMA, 4.2).cupula(4.1, T + 0.75, 2.7, x, z, ALMAGRE, 32)
  linterna(m, x, z, 1.25, { y0: T + 3.1, y1: T + 6.2, alto: 1, cruz: T + 8.8, color: ALMAGRE, perillon: 0.5 })

  // Segunda cúpula, entre la nave y el patio del Clavijero: caja blanca, ocho buhardas con óculo y casquete rojo
  const [u, w] = [-322, -114], A = b + 16.4, BLANCO = '#e7eae8', caja = planta(u, w, 12.4, 11.6)
  for (const par of lados(caja)) {
    const t = recta(m, par, A)
    t.bloque(0, t.largo, b + 12, A, -0.5, 0, BLANCO).moldura(-0.3, t.largo + 0.3, A, 0.35, 0.32)
    t.pon(new THREE.CircleGeometry(1, 20, 0, Math.PI).scale(3, 1.7, 1), '#9c4438', t.largo / 2, b + 13.3, 0.04)
  }
  azotea(m, caja, [], A - 0.03, '#b59a8a')
  m.prisma(4.9, 8, A, A + 0.7, u, w, BLANCO).cupula(4.5, A + 0.7, 3.9, u, w, ALMAGRE, 32)
  for (const par of lados(ochavo(u, w, 4.75))) {
    const t = recta(m, par, A), k = t.largo / 2, r = 1.42
    const arco = new THREE.Shape().moveTo(-r, 0).lineTo(-r, 1.2).absarc(0, 1.2, r, Math.PI, 0, true).lineTo(r, 0).closePath() as THREE.Shape
    t.pon(new THREE.ExtrudeGeometry(arco, { depth: 1.7, bevelEnabled: false, curveSegments: 8 }), BLANCO, k, A, -1.7)
    const rosca = new THREE.Shape().absarc(0, 0, r + 0.22, 0, Math.PI, false).absarc(0, 0, r - 0.06, Math.PI, 0, true) as THREE.Shape
    t.pon(new THREE.ExtrudeGeometry(rosca, { depth: 1.95, bevelEnabled: false, curveSegments: 8 }), CANTERA, k, A + 1.2, -1.7)
    t.claro(Claro.oculo, k, A + 0.37, 1.96, 1.96, 0.04).pon(new THREE.TorusGeometry(1.04, 0.11, 5, 20), CLARA, k, A + 1.35, 0.05)
    for (const s of [-1, 1]) {
      const [cx, cz] = t.en(k + s * 1.72, 0.05)
      m.prisma(0.17, 8, A, A + 2, cx, cz, CLARA)
      perillon(m, cx, cz, A + 2, 1.15)
    }
  }
  linterna(m, u, w, 1.4, { y0: A + 4.2, y1: A + 7, alto: 1, cruz: A + 9.6, color: ALMAGRE, perillon: 0.55 })

  // Jardín al sur: setos recortados, franjas de flor roja y monumento de obelisco, con el paso a la portada
  const paso = -332.4 + D, prado = (x0: number, x1: number, n0: number, n1: number, flor: [number, number, number, number]) => {
    const y = suelo((x0 + x1) / 2, (n0 + n1) / 2) + 0.28, cx = (x0 + x1) / 2, cn = (n0 + n1) / 2, SETO = '#47672f'
    m.caja(x1 - x0, n1 - n0, y - 0.6, y + 0.12, cx, -cn, '#6f9a45')
    for (const n of [n0, n1]) m.caja(x1 - x0 + 0.8, 0.8, y - 0.6, y + 0.62, cx, -n, SETO)
    for (const e of [x0, x1]) m.caja(0.8, n1 - n0, y - 0.6, y + 0.62, e, -cn, SETO)
    for (const n of [n0, cn, n1]) { const e = Math.abs(x0 - paso) < Math.abs(x1 - paso) ? x0 : x1; m.caja(1.3, 1.3, y - 0.6, y + 1.15, e, -n, '#4f7234') }
    const [f0, f1, g0, g1] = flor
    m.caja(f1 - f0, g1 - g0, y, y + 0.22, (f0 + f1) / 2, -(g0 + g1) / 2, '#5c7a38')
    for (let i = 0; i < (f1 - f0) * 3; i++) m.add(new THREE.IcosahedronGeometry(0.2 + (i % 3) * 0.04, 0), ['#cf3b33', '#e0563c', '#c22f3c', '#e98a6a'][i % 4], f0 + (i + 0.5) / 3, y + 0.32, -(g0 + ((i * 0.618) % 1) * (g1 - g0)))
    return y
  }
  const y = prado(-337, paso - 2.2, 79.5, 86.2, [-335.8, -326, 80.4, 81.6])
  prado(paso + 2.2, -306, 79.5, 85.6, [-315.5, -307, 80.4, 81.6])
  // Obelisco sobre basamento con roleos
  const [ox, oz] = [-333, -83.9]
  for (const [w0, y0, y1, k] of [[2.6, -0.5, 0.5, OSCURA], [2.1, 0.5, 1.5, CANTERA], [1.5, 1.5, 2.3, CANTERA], [1.7, 2.3, 2.5, CLARA]] as [number, number, number, string][]) m.caja(w0, w0, y + y0, y + y1, ox, oz, k)
  for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 12).rotateX(Math.PI / 2), CLARA, ox + s * 1.05, y + 1.75, oz)
  m.prisma(0.62, 4, y + 2.5, y + 7.6, ox, oz, '#d9cbb6', 0.42).prisma(0.42, 4, y + 7.6, y + 8.1, ox, oz, '#d9cbb6', 0.03)
  return [m, tosco]
}

const LOGGIA: [Punto, Punto] = [[-256.6, 267.8], [-196.7, 270]]
const CLAUSTRO: Punto[] = [[-261.5, 285.2], [-245, 285.8], [-245.7, 305], [-262.2, 304.4]]
/** Conservatorio de las Rosas: muro de piedra con galería alta de arcos y claustro de un piso. */
function conservatorio(suelo: Suelo) {
  const m = new Modelo(), tosco = new Modelo(), b = suelo(-226, 266), E = b + 5.1, H = b + 9.6, PIEDRA = '#c7ab99'
  const cuerpo: Punto[] = [LOGGIA[0], LOGGIA[1], [-196.9, 276.3], [-256.8, 274.1]]
  const f = recta(m, LOGGIA, H), g = recta(tosco, LOGGIA, H)
  g.bloque(0, f.largo, b - 4, E, -0.7, 0, PIEDRA)
  lados(cuerpo).slice(1).forEach(l => recta(m, l, H).bloque(0, recta(m, l, H).largo, b - 4, H, -0.5, 0, CANTERA))
  f.cornisa(E + 0.1, 0.3, 0.35).cornisa(H, 0.4, 0.45)
  // Extremo poniente macizo y cuatro tandas de cinco arcos
  const x0 = 4.6, n = 4, tanda = (f.largo - x0 - 0.7) / n
  g.bloque(0, x0 - 0.3, E, H, -0.7, 0, PIEDRA)
  for (let k = 0; k < n; k++) {
    const a = x0 + k * tanda
    f.arcos(a + 0.35, a + tanda - 0.35, 5, E + 0.1, H - 0.3, { imposta: E + 2.5, apoyo: 0.24, grueso: 0.5 })
    f.bloque(a - 0.35, a + 0.35, E, H, -0.6, 0.12, CLARA).reja(a + 0.4, a + tanda - 0.4, E + 0.1, E + 1.05, -0.12, 0.26)
  }
  f.bloque(f.largo - 0.7, f.largo, E, H, -0.6, 0.12, CLARA)
  f.bloque(x0, f.largo, E - 0.2, E + 0.1, -4, 0, LOSA).bloque(x0, f.largo, E, H - 0.3, -4.2, -4, '#cf9d45').bloque(x0, f.largo, H - 0.6, H - 0.35, -4, -0.5, '#4b372b')
  for (let a = x0 + 5; a < f.largo - 3; a += 8) f.claro(Claro.puerta, a, E + 0.1, 1.4, 2.8, -3.94)
  for (const a of [8.5, 15, 35, 41, 47.5]) f.vano(a, 1, b + 2, b + 3.5, { reja: true })
  const [dx, dz] = f.en(20.5, 0)
  m.vano(1.7, 3.3, dx, b, dz, f.giro, true, Claro.porton)
  f.vano(27.5, 1.1, b, b + 2.2, { puerta: true }).vano(f.largo - 4.4, 2.6, b, b + 3.9, { puerta: true, ceja: 'recta', hoja: '#33251f' })
  for (const a of [17.5, 30, 44]) f.arbotante(a, b + 3.9)
  azotea(m, cuerpo, [], H - 0.3, '#b98a78')
  // Claustro
  const y = nivel(CLAUSTRO, suelo), alto = y + 5.4
  piso(m, CLAUSTRO, y)
  patio(m, CLAUSTRO, y, { n: [5, 6], piso: 5, alto, dos: false, pilar: true, muro: CAL, fondo: 2.8 })
  lados(CLAUSTRO, true).forEach(l => {
    const t = recta(m, l, alto)
    t.bloque(-3.1, t.largo + 3.1, alto - 0.35, alto - 0.05, -3.1, -0.45, '#b98a78').cornisa(alto + 0.3, 0.3, 0.3)
  })
  setos(m, CLAUSTRO, y, 1.4, 2.7)
  fuenteOctagonal(m, centroDe(CLAUSTRO), y, 1.9, 0)
  const [cx, cn] = centroDe(CLAUSTRO)
  yergue('danzantes', cx - 4.75, cn - 5.1, y + 0.9, 135, 1.15)
  m.caja(1.8, 1.5, y, y + 0.9, cx - 4.75, -cn + 5.1, CLARA)
  return [m, tosco]
}

export const PALACIOS = [gobierno, sanNicolas, clavijero, compania, conservatorio]
