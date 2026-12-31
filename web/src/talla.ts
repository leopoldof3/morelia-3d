import * as THREE from 'three'
import { azar } from './datos'

/** Relieves labrados que el material de cantera aplica sobre las piezas marcadas con `labrada`. */
export const enum Talla { hojas, friso, tablero, estrias, cristo, adoracion, escudo, puerta, concha }
const CAPAS = 9

/** Marca una pieza: usa sus UV, repetidas `u` por `v` veces, para leer el relieve. */
export function labrada<G extends THREE.BufferGeometry>(g: G, capa: Talla, u = 1, v = 1) {
  g.userData.talla = [capa, u, v]
  return g
}

/** Un lienzo de alturas: cada trazo y cada bulto tiene canto redondo, y los encimados conservan lo más alto. */
class Alturas {
  g: CanvasRenderingContext2D
  constructor(public n: number, fondo: number) {
    const c = document.createElement('canvas')
    c.width = c.height = n
    this.g = c.getContext('2d', { willReadFrequently: true })!
    this.g.setTransform(n, 0, 0, -n, 0, n)
    this.g.fillStyle = this.gris(fondo)
    this.g.fillRect(0, 0, 1, 1)
    this.g.lineCap = this.g.lineJoin = 'round'
  }
  private gris(v: number) { const k = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${k},${k},${k})` }
  bulto(x: number, y: number, rx: number, ry: number, giro = 0, alto = 0.9, base = 0.3) {
    const g = this.g
    g.globalCompositeOperation = 'lighten'
    for (let k = 1; k <= 9; k++) {
      const s = k / 9, w = Math.sqrt(1 - (s * 0.98) ** 2)
      g.fillStyle = this.gris(base + (alto - base) * s)
      g.beginPath(); g.ellipse(x, y, rx * w, ry * w, giro, 0, 7); g.fill()
    }
  }
  cordon(p: number[][], ancho: number, alto = 0.85, base = 0.3) {
    const g = this.g
    g.globalCompositeOperation = 'lighten'
    for (let k = 1; k <= 8; k++) {
      const s = k / 8
      g.strokeStyle = this.gris(base + (alto - base) * s)
      g.lineWidth = ancho * Math.sqrt(1 - (s * 0.98) ** 2)
      g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke()
    }
  }
  /** Plano recortado a una altura fija, por encima o por debajo de lo que haya. */
  plano(hace: (g: CanvasRenderingContext2D) => void, v: number) {
    this.g.globalCompositeOperation = 'source-over'
    this.g.fillStyle = this.gris(v)
    this.g.beginPath(); hace(this.g); this.g.fill()
  }
  marco(x: number, y: number, w: number, h: number, ancho: number, alto = 0.85) {
    this.cordon([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], ancho, alto)
  }
  /** Roleo de acanto: un tallo en espiral con hojas por fuera y una flor al centro. */
  roleo(x: number, y: number, r: number, dir: number, a0: number, alto = 0.9) {
    const p: number[][] = [], n = 34
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = a0 + dir * t * 8.6, q = r * (1 - t * 0.74)
      p.push([x + Math.cos(a) * q, y + Math.sin(a) * q])
      if (i % 3 === 0 && t < 0.72) for (const [d, l] of [[0, 1], [0.35, 0.72], [-0.35, 0.72]]) {
        const b = a + dir * (0.55 + d), e = r * 0.2 * l
        this.bulto(p[i][0] + Math.cos(b) * e, p[i][1] + Math.sin(b) * e, e, e * 0.42, b, alto * (0.82 + 0.1 * l))
      }
    }
    this.cordon(p, r * 0.17, alto)
    for (let i = 0; i < 6; i++) this.bulto(x + Math.cos(i * 1.047) * r * 0.13, y + Math.sin(i * 1.047) * r * 0.13, r * 0.12, r * 0.075, i * 1.047, alto)
    this.bulto(x, y, r * 0.07, r * 0.07, 0, 1, 0.5)
  }
  /** Repite el dibujo en los bordes para que la pieza embone consigo misma. */
  embona(hace: () => void, ejes: number[][]) {
    for (const [i, j] of [[0, 0], ...ejes]) { this.g.save(); this.g.translate(i, j); hace(); this.g.restore() }
  }
  /** Persona con túnica de pliegues. `brazos` son los ángulos de cada uno desde la vertical. */
  persona(x: number, y: number, h: number, op: { brazos?: [number, number]; hinca?: boolean; aura?: boolean; mira?: number } = {}) {
    const m = op.mira ?? 0, alto = op.hinca ? 0.7 : 1, H = h * alto
    if (op.aura) {
      for (let i = 0; i < 22; i++) { const a = i * 0.2856, l = i % 2 ? 0.2 : 0.27; this.cordon([[x + Math.cos(a) * h * 0.1, y + H * 0.88 + Math.sin(a) * h * 0.1], [x + Math.cos(a) * h * l, y + H * 0.88 + Math.sin(a) * h * l]], h * 0.018, 0.55) }
      this.bulto(x, y + H * 0.88, h * 0.12, h * 0.12, 0, 0.5)
    }
    const abre = op.hinca ? 0.26 : 0.15
    this.bulto(x - m * h * (op.hinca ? 0.1 : 0), y + H * 0.3, h * abre, H * 0.34, 0, 0.72)
    for (let i = -3; i <= 3; i++) this.cordon([[x + i * h * 0.026, y + H * 0.7], [x + i * h * 0.035 - m * h * 0.03, y + H * 0.36], [x + i * h * abre * 0.3 - m * h * (op.hinca ? 0.14 : 0), y + H * 0.02]], h * 0.036, 0.8 + (i & 1) * 0.12, 0.5)
    this.bulto(x, y + H * 0.64, h * 0.1, H * 0.16, 0, 0.88)
    for (const [k, a] of (op.brazos ?? [-0.5, 0.5]).entries()) {
      const s = k ? 1 : -1, x0 = x + s * h * 0.075, y0 = y + H * 0.75, x1 = x0 + Math.sin(a) * h * 0.15, y1 = y0 - Math.cos(a) * h * 0.15, b = a * 1.35
      this.cordon([[x0, y0], [x1, y1], [x1 + Math.sin(b) * h * 0.13, y1 - Math.cos(b) * h * 0.13]], h * 0.06, 0.95, 0.5)
      this.bulto(x1 + Math.sin(b) * h * 0.15, y1 - Math.cos(b) * h * 0.15, h * 0.026, h * 0.026, 0, 1, 0.6)
    }
    this.bulto(x + m * h * 0.02, y + H * 0.89, h * 0.056, h * 0.072, 0, 1, 0.55)
    this.cordon([[x - h * 0.05, y + H * 0.84], [x - h * 0.05, y + H * 0.92], [x, y + H * 0.965], [x + h * 0.05, y + H * 0.92], [x + h * 0.05, y + H * 0.84]], h * 0.028, 0.85, 0.5)
  }
  nube(x: number, y: number, r: number, azar: () => number) {
    for (let i = 0; i < 9; i++) this.bulto(x + (i - 4) * r * 0.42 + (azar() - 0.5) * r * 0.2, y + (azar() - 0.5) * r * 0.5, r * (0.26 + azar() * 0.14), r * (0.22 + azar() * 0.1), 0, 0.68)
  }
}

const DIBUJOS: ((n: number, r: () => number) => Alturas)[] = [
  // Hojas: cuatro roleos que se repiten en las dos direcciones
  n => {
    const d = new Alturas(n, 0.16), lados = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]
    d.embona(() => {
      d.roleo(0.25, 0.27, 0.19, 1, 1.4); d.roleo(0.75, 0.27, 0.19, -1, 1.74)
      d.roleo(0.25, 0.77, 0.19, -1, -1.4); d.roleo(0.75, 0.77, 0.19, 1, -1.74)
      for (const y of [0.02, 0.52]) for (let i = 0; i < 7; i++) { const a = Math.PI / 2 + (i - 3) * 0.42; d.bulto(0.5 + Math.cos(a) * 0.075, y + Math.sin(a) * 0.075, 0.068, 0.022, a, 0.9) }
      for (const x of [0, 0.5]) for (const y of [0.27, 0.77]) for (let i = 0; i < 6; i++) d.bulto(x + Math.cos(i * 1.047) * 0.036, y + Math.sin(i * 1.047) * 0.036, 0.034, 0.02, i * 1.047, 0.85)
    }, lados)
    return d
  },
  // Friso: tallo ondulado con roleos alternos entre dos hilos de perlas
  n => {
    const d = new Alturas(n, 0.18)
    d.embona(() => {
      d.g.save(); d.roleo(0.25, 0.5, 0.23, 1, -2.4); d.roleo(0.75, 0.5, 0.23, -1, 2.4); d.g.restore()
      d.cordon(Array.from({ length: 21 }, (_, i) => [i / 20, 0.5 + 0.27 * Math.sin(i / 20 * Math.PI * 2 + 0.4)]), 0.04, 0.75)
      for (const x of [0, 0.5]) for (let i = 0; i < 5; i++) { const s = x ? 1 : -1, a = s * Math.PI / 2 + (i - 2) * 0.4; d.bulto(x + Math.cos(a) * 0.09, 0.5 - s * 0.2 + Math.sin(a) * 0.09, 0.085, 0.028, a) }
    }, [[-1, 0], [1, 0]])
    d.embona(() => { for (const y of [0.045, 0.955]) for (let i = 0; i < 12; i++) d.bulto((i + 0.5) / 12, y, 0.034, 0.03, 0, 0.9) }, [])
    d.cordon([[-0.1, 0.11], [1.1, 0.11]], 0.025, 0.7); d.cordon([[-0.1, 0.89], [1.1, 0.89]], 0.025, 0.7)
    return d
  },
  // Tablero: el paño rehundido de las pilastras de Morelia, con guardamalleta arriba
  n => {
    const d = new Alturas(n, 0.72)
    d.plano(g => g.rect(0.14, 0.035, 0.72, 0.93), 0.3)
    d.marco(0.14, 0.035, 0.72, 0.93, 0.03, 0.85)
    d.plano(g => { g.moveTo(0.3, 0.09); g.lineTo(0.7, 0.09); g.lineTo(0.7, 0.66); g.quadraticCurveTo(0.7, 0.7, 0.5, 0.72); g.quadraticCurveTo(0.3, 0.7, 0.3, 0.66); g.closePath() }, 0.56)
    d.plano(g => { g.moveTo(0.22, 0.93); g.lineTo(0.78, 0.93); g.lineTo(0.78, 0.84); g.lineTo(0.66, 0.815); g.lineTo(0.62, 0.785); g.lineTo(0.5, 0.755); g.lineTo(0.38, 0.785); g.lineTo(0.34, 0.815); g.lineTo(0.22, 0.84); g.closePath() }, 0.7)
    for (const s of [-1, 1]) d.bulto(0.5 + s * 0.13, 0.875, 0.1, 0.016, s * 0.5, 0.95, 0.7)
    d.bulto(0.5, 0.87, 0.07, 0.028, 0, 1, 0.7); d.bulto(0.5, 0.738, 0.04, 0.014, 0, 0.9)
    return d
  },
  // Estrías de media caña
  n => {
    const d = new Alturas(n, 0.8)
    for (let k = 0; k < 24; k++) d.plano(g => g.rect(0.12 + k / 24 * 0.38, 0, 0.76 - k / 12 * 0.38, 1), 0.8 - 0.62 * Math.sin((k + 1) / 24 * Math.PI / 2))
    return d
  },
  // La Transfiguración: Cristo con los brazos abiertos sobre el monte, la paloma, el Padre y los apóstoles
  (n, r) => {
    const d = new Alturas(n, 0.18)
    for (let i = 0; i < 40; i++) { const a = i * 0.157, l = i % 2 ? 0.3 : 0.4; d.cordon([[0.5, 0.58], [0.5 + Math.cos(a) * l, 0.58 + Math.sin(a) * l]], 0.012, 0.4, 0.2) }
    d.nube(0.5, 0.79, 0.17, r); d.nube(0.2, 0.66, 0.12, r); d.nube(0.8, 0.66, 0.12, r); d.nube(0.5, 0.33, 0.24, r)
    d.persona(0.5, 0.79, 0.2, { brazos: [-1.9, 1.9], aura: true })
    d.bulto(0.5, 0.755, 0.018, 0.034, 0, 1); for (const s of [-1, 1]) d.bulto(0.5 + s * 0.045, 0.768, 0.045, 0.014, s * 0.35, 0.95)
    d.persona(0.19, 0.5, 0.3, { brazos: [-0.4, 0.9], mira: 1 }); d.persona(0.81, 0.5, 0.3, { brazos: [-0.9, 0.4], mira: -1 })
    d.persona(0.5, 0.36, 0.38, { brazos: [-1.75, 1.75], aura: true })
    d.persona(0.2, 0.06, 0.34, { hinca: true, brazos: [-0.6, 2.1], mira: 1 }); d.persona(0.8, 0.06, 0.34, { hinca: true, brazos: [-2.1, 0.6], mira: -1 }); d.persona(0.5, 0.04, 0.32, { hinca: true, brazos: [-2.3, 1.2] })
    d.marco(0.025, 0.02, 0.95, 0.96, 0.04)
    return d
  },
  // La Adoración: la Virgen con el Niño y quienes llegan a verlo
  (n, r) => {
    const d = new Alturas(n, 0.18)
    d.cordon([[0.12, 0.05], [0.12, 0.72], [0.5, 0.9], [0.88, 0.72], [0.88, 0.05]], 0.035, 0.55)
    d.nube(0.5, 0.86, 0.18, r)
    for (let i = 0; i < 10; i++) { const a = i * 0.628; d.cordon([[0.62, 0.78], [0.62 + Math.cos(a) * 0.07, 0.78 + Math.sin(a) * 0.07]], 0.014, 0.8) }
    d.persona(0.24, 0.32, 0.4, { brazos: [-0.3, 0.8] }); d.persona(0.8, 0.34, 0.4, { brazos: [-1, 0.3] }); d.persona(0.55, 0.4, 0.34)
    d.persona(0.36, 0.1, 0.48, { brazos: [-0.5, 1.0], aura: true, mira: 1 }); d.persona(0.52, 0.2, 0.17, { aura: true, brazos: [-1.6, 1.6] })
    d.persona(0.72, 0.07, 0.42, { hinca: true, brazos: [-1.5, 0.2], mira: -1 })
    d.marco(0.025, 0.02, 0.95, 0.96, 0.04)
    return d
  },
  // Cartela ovalada con roleos y corona
  n => {
    const d = new Alturas(n, 0.18)
    for (const s of [-1, 1]) { d.roleo(0.5 + s * 0.3, 0.24, 0.15, s, s > 0 ? 2.2 : 0.9); d.roleo(0.5 + s * 0.3, 0.7, 0.14, -s, s > 0 ? -2.2 : -0.9); for (let i = 0; i < 4; i++) d.bulto(0.5 + s * 0.34, 0.4 + i * 0.05, 0.07, 0.02, s * (0.5 - i * 0.3), 0.8) }
    d.bulto(0.5, 0.45, 0.24, 0.32, 0, 0.7); d.bulto(0.5, 0.45, 0.18, 0.25, 0, 0.85, 0.6)
    d.cordon(Array.from({ length: 33 }, (_, i) => [0.5 + Math.cos(i * 0.19635) * 0.23, 0.45 + Math.sin(i * 0.19635) * 0.31]), 0.045, 1, 0.5)
    d.persona(0.5, 0.24, 0.42, { brazos: [-0.8, 0.8] })
    for (let i = 0; i < 5; i++) d.bulto(0.5 + (i - 2) * 0.075, 0.87 - Math.abs(i - 2) * 0.012, 0.03, 0.06, (2 - i) * 0.2, 0.95)
    d.cordon([[0.32, 0.8], [0.68, 0.8]], 0.04, 0.9)
    return d
  },
  // Portón de dos hojas con cuarterones y clavos
  n => {
    const d = new Alturas(n, 0.55)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) {
      const x = 0.03 + i * 0.238 + (i > 1 ? 0.012 : 0), y = 0.02 + j * 0.14, w = 0.208, h = 0.118
      d.plano(g => g.rect(x, y, w, h), 0.22)
      for (let k = 0; k < 8; k++) d.plano(g => g.rect(x + 0.016 + k * 0.007, y + 0.012 + k * 0.004, w - 0.032 - k * 0.014, h - 0.024 - k * 0.008), 0.3 + k * 0.055)
      if ((i + j) % 2) d.bulto(x + w / 2, y + h / 2, 0.036, 0.024, 0, 0.95, 0.66)
    }
    for (const x of [0.012, 0.256, 0.744, 0.988]) for (let j = 0; j <= 7; j++) d.bulto(x, 0.008 + j * 0.14, 0.009, 0.0065, 0, 0.95, 0.5)
    d.plano(g => g.rect(0.494, 0, 0.012, 1), 0.02)
    for (const s of [-1, 1]) { d.cordon(Array.from({ length: 17 }, (_, i) => [0.5 + s * 0.055 + Math.cos(i * 0.3927) * 0.022, 0.42 + Math.sin(i * 0.3927) * 0.015]), 0.009, 1, 0.6) }
    return d
  },
  // Venera: gajos que se abren desde abajo
  n => {
    const d = new Alturas(n, 0.18)
    for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10, c = Math.cos(a), s = Math.sin(a); d.cordon([[0.5 + c * 0.07, 0.05 + s * 0.12], [0.5 + c * 0.42, 0.05 + s * 0.84]], 0.13, 0.82, 0.25); d.bulto(0.5 + c * 0.42, 0.05 + s * 0.84, 0.06, 0.06, 0, 0.95) }
    d.bulto(0.5, 0.07, 0.1, 0.09, 0, 1)
    return d
  },
]

/** Un arreglo de texturas: normal en rojo y verde, altura en azul y luz de los huecos en alfa. */
export function tallas(movil: boolean) {
  const n = movil ? 256 : 512, datos = new Uint8Array(n * n * 4 * CAPAS), r = azar(1744)
  for (let c = 0; c < CAPAS; c++) {
    const px = DIBUJOS[c](n, r).g.getImageData(0, 0, n, n).data, suma = new Float32Array(n * n)
    const h = new Float32Array(n * n), en = (i: number, j: number) => ((j + n) % n) * n + (i + n) % n
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = px[((n - 1 - j) * n + i) * 4] / 255
    const borra = (f: Float32Array, radio: number) => {
      const t = new Float32Array(n * n), k = 1 / (radio * 2 + 1)
      for (const [fila, a, b] of [[true, f, t], [false, t, f]] as [boolean, Float32Array, Float32Array][]) for (let l = 0; l < n; l++) {
        let s = 0
        const q = (p: number) => fila ? en(p, l) : en(l, p)
        for (let p = -radio; p <= radio; p++) s += a[q(p)]
        for (let p = 0; p < n; p++) { b[q(p)] = s * k; s += a[q(p + radio + 1)] - a[q(p - radio)] }
      }
    }
    borra(h, n > 256 ? 2 : 1)
    suma.set(h)
    borra(suma, Math.round(n / 40)); borra(suma, Math.round(n / 40))
    const fuerza = n * 0.055
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, dx = (h[en(i - 1, j)] - h[en(i + 1, j)]) * fuerza, dy = (h[en(i, j - 1)] - h[en(i, j + 1)]) * fuerza, l = 1 / Math.hypot(dx, dy, 1), o = (c * n * n + k) * 4
      datos[o] = (dx * l * 0.5 + 0.5) * 255; datos[o + 1] = (dy * l * 0.5 + 0.5) * 255; datos[o + 2] = h[k] * 255
      datos[o + 3] = Math.max(0, Math.min(1, 0.72 + (h[k] - suma[k]) * 1.7)) * 255
    }
  }
  const t = new THREE.DataArrayTexture(datos, n, n, CAPAS)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** Santo de bulto redondo, de pie: túnica con pliegues hondos, manto cruzado, brazos y atributo. Mira hacia +z. */
export function santo(alto: number, semilla: number): THREE.BufferGeometry[] {
  const r = azar(semilla * 97 + 5), lados = 18, pos: number[] = [], idx: number[] = []
  const perfil = [[0, 0.165], [0.04, 0.17], [0.14, 0.15], [0.28, 0.138], [0.42, 0.132], [0.54, 0.122], [0.62, 0.118], [0.7, 0.128], [0.77, 0.126], [0.815, 0.092], [0.84, 0.046], [0.87, 0.04]]
  const f0 = r() * 6, cadera = (r() < 0.5 ? -1 : 1) * 0.018, pliegues = 5 + Math.floor(r() * 3)
  perfil.forEach(([y, q]) => {
    for (let i = 0; i <= lados; i++) {
      const a = i / lados * Math.PI * 2, baja = Math.max(0, 1 - y / 0.72)
      // Pliegues verticales abajo y el manto en diagonal a media figura
      const d = 1 + baja * (0.13 * Math.sin(a * pliegues + f0) + 0.06 * Math.sin(a * (pliegues * 2 + 1) + f0 * 2)) + 0.1 * Math.exp(-(((y - 0.46 - 0.12 * Math.sin(a + f0)) / 0.045) ** 2))
      pos.push(Math.sin(a) * q * d + cadera * Math.sin(y * 4), y, Math.cos(a) * q * d * 0.78 + 0.012 * Math.sin(y * 5))
    }
  })
  for (let j = 0; j + 1 < perfil.length; j++) for (let i = 0; i < lados; i++) { const a = j * (lados + 1) + i, b = a + lados + 1; idx.push(a, a + 1, b + 1, a, b + 1, b) }
  const cuerpo = new THREE.BufferGeometry()
  cuerpo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  cuerpo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2))
  cuerpo.setIndex(idx)
  cuerpo.computeVertexNormals()
  const X = cadera * Math.sin(3.4), palo = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 7).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), partes: THREE.BufferGeometry[] = [cuerpo]
  partes.push(new THREE.SphereGeometry(0.052, 10, 8).scale(0.88, 1.2, 1).translate(X, 0.925, 0.022), new THREE.SphereGeometry(0.058, 10, 7, 0, 6.3, 0, 1.75).scale(1, 1.12, 1).translate(X, 0.932, 0.008))
  if (r() < 0.7) partes.push(new THREE.ConeGeometry(0.036, 0.085, 7).rotateX(Math.PI).translate(X, 0.875, 0.05))
  const lado = r() < 0.5 ? -1 : 1
  for (const s of [-1, 1]) {
    const hombro = v(s * 0.115 + X, 0.775, 0.005), sube = s === lado, codo = v(s * 0.155 + X, 0.6, 0.03), mano = sube ? v(s * 0.06 + X, 0.68, 0.135) : v(s * 0.1 + X, 0.55, 0.14)
    partes.push(palo(hombro, codo, 0.042, 0.038), palo(codo, mano, 0.04, 0.026), new THREE.SphereGeometry(0.024, 7, 5).translate(mano.x, mano.y, mano.z))
  }
  // Un libro o un báculo
  if (r() < 0.55) partes.push(new THREE.BoxGeometry(0.085, 0.11, 0.03).rotateZ(0.25 * lado).translate(-lado * 0.1 + X, 0.61, 0.145))
  else partes.push(palo(v(-lado * 0.13 + X, 0, 0.13), v(-lado * 0.1 + X, 0.98, 0.13), 0.009, 0.009))
  return partes.map(g => g.scale(alto, alto, alto))
}

/** Media venera para tímpanos y lunetos de radio `r`. */
export function venera(r: number) {
  const g = new THREE.CircleGeometry(r, 22, 0, Math.PI), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2 - 1)
  return labrada(g, Talla.concha)
}
