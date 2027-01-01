import * as THREE from 'three'
import { CANTERA, CLARA, cupulaMayor, Modelo, torre } from '../modelo'
import { Cristales, Uso } from '../cristal'
import { Claro } from '../vanos'
import type { Especie } from '../arboles'
import { azotea, lados, Lienzo, type Punto, type Suelo } from '../palacios'

/** Materiales del taller. cantera: sillares; tosco: mampostería; liso: aplanado pintado; muro: concreto y paneles; vidrio: cancelería. */
export type Clase = 'cantera' | 'tosco' | 'liso' | 'muro' | 'vidrio'
export const CLASES: Clase[] = ['cantera', 'tosco', 'liso', 'muro', 'vidrio']
/** Un edificio con modelo propio. `centro` en metros de la ciudad: decide el orden de armado y cuándo se ve el detalle fino. */
export type Obra = { id: string; centro: Punto; haz: (t: Taller) => void; /** qué se ve detrás de sus vidrios; sin dato, oficinas */ uso?: Uso }

export type Planta = { x: number; y: number; z: number; alto: number; ancho: number; lila: boolean; especie?: Especie }
/** Muros pintados o de panel. Sus puertas, ventanas y faroles los dibuja el material de cantera, que es el que sabe de eso. */
class Pintado extends Modelo {
  constructor(private cantera: Modelo) { super() }
  override add(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, giro = 0): this {
    if (!g.userData.vano && !g.userData.luz) return super.add(g, color, x, y, z, giro)
    this.cantera.add(g, color, x, y, z, giro)
    return this
  }
}
/** Donde se arma un edificio: un modelo por material. Las alturas son absolutas; `t.suelo(x, norte)` da la del terreno. */
export class Taller {
  cantera = new Modelo(); tosco = new Modelo(); liso = new Pintado(this.cantera); muro = new Pintado(this.cantera); vidrio: Cristales
  /** Árboles con el follaje de la ciudad, con z hacia el sur. */
  readonly arboles: Planta[] = []
  constructor(readonly suelo: Suelo) { this.vidrio = new Cristales(suelo) }
  /** Un árbol como los de la ciudad. `ancho` 1 es la copa normal. */
  arbol(x: number, norte: number, alto: number, ancho = 1, y = this.suelo(x, norte), jacaranda = false, especie?: Especie) { this.arboles.push({ x, y: y - 0.1, z: -norte, alto, ancho, lila: jacaranda, especie }); return this }
  /** Ciprés o pino cerrado, con su radio en metros. */
  cipres(x: number, norte: number, alto: number, radio = alto * 0.12, y = this.suelo(x, norte)) { return this.arbol(x, norte, alto, radio / alto / 0.14, y, false, 'cipres') }
  /** Ficus o laurel recortado en bloque. */
  podado(x: number, norte: number, alto: number, radio: number, y = this.suelo(x, norte)) { return this.arbol(x, norte, alto, radio / alto / 0.45, y, false, 'podado') }
  palma(x: number, norte: number, alto: number, y = this.suelo(x, norte)) { return this.arbol(x, norte, alto * 1.25, Math.min(1, 6 / alto), y, false, 'palma') }
  /** Un muro visto de frente, de p a q con el exterior a la derecha del recorrido (ver `lados`). */
  lienzo(k: Clase, [p, q]: [Punto, Punto], alto = 0) { return new Lienzo(this[k], p, q, alto) }
  losa(k: Clase, contorno: Punto[], y: number, color: string, patios: Punto[][] = []) { azotea(this[k], contorno, patios, y, color); return this }
  /** El terreno más bajo bajo un contorno: de ahí arrancan los muros. */
  base(contorno: Punto[]) { return Math.min(...contorno.map(p => this.suelo(...p))) }
  /** Arma en ejes propios y lo coloca girado: dentro, el frente mira a +z (norte = −z) y el suelo está en y = 0. `rumbo` es hacia dónde mira el frente, en grados desde el norte. */
  aparte(x: number, norte: number, rumbo: number, haz: (t: Taller) => void, y = this.suelo(x, norte)) {
    const t = new Taller(() => 0), giro = Math.PI - rumbo * Math.PI / 180
    t.vidrio.uso = this.vidrio.uso
    haz(t)
    for (const k of CLASES) for (const g of t[k].piezas) this[k].piezas.push(g.rotateY(giro).translate(x, y, -norte))
    const c = Math.cos(giro), s = Math.sin(giro)
    for (const p of t.arboles) this.arboles.push({ ...p, x: x + p.x * c + p.z * s, y: y + p.y, z: p.z * c - p.x * s - norte })
    return this
  }
}

type Vano = { ancho: number; alto: number; /** altura del antepecho sobre el piso */ desde?: number; forma?: 'recto' | 'arco' | 'puerta' | 'local'; ceja?: 'recta' | 'fronton'; balcon?: boolean; reja?: boolean; hoja?: string }
export type Nivel = { alto: number; n: number; vano: Vano; /** vanos distintos por posición, contando desde la izquierda */ otros?: Record<number, Vano | null> }
export type Fachada = {
  y0: number; niveles: Nivel[]; muro: string; clase?: Clase; marco?: string; zocalo?: string; altoZocalo?: number
  /** ancho de las pilastras entre vanos */ pilastras?: number; cornisa?: number; remate?: 'liso' | 'almenas' | 'jarrones' | 'balaustrada'; margen?: number
}
/** Fachada de calle por niveles: vanos con marco de cantera, zócalo, cornisas y remate. Devuelve la altura del último nivel y los ejes de los vanos. */
export function fachada(t: Taller, lado: [Punto, Punto], f: Fachada) {
  const k = f.clase ?? 'liso', l = t.lienzo(k, lado), c = t.lienzo('cantera', lado), marco = f.marco ?? CLARA, H = f.y0 + f.niveles.reduce((s, n) => s + n.alto, 0), L = l.largo, g = f.margen ?? 0.6
  l.bloque(0, L, f.y0 - 3, H, -0.5, 0, f.muro)
  c.bloque(0, L, f.y0 - 3, f.y0 + (f.altoZocalo ?? 0.9), 0, 0.12, f.zocalo ?? CANTERA)
  const ejes: number[][] = []
  let y = f.y0
  f.niveles.forEach((nv, i) => {
    const w = (L - g * 2) / nv.n, fila: number[] = []
    for (let j = 0; j < nv.n; j++) {
      const a = g + (j + 0.5) * w, v = nv.otros && j in nv.otros ? nv.otros[j] : nv.vano
      fila.push(a)
      if (v) vanoDe(t, lado, a, y, v, marco)
    }
    if (f.pilastras) for (let j = 0; j <= nv.n; j++) c.pilastra(Math.min(L - f.pilastras / 2, Math.max(f.pilastras / 2, g + j * w)), y + (i ? 0.1 : 0.9), y + nv.alto - 0.35, f.pilastras, marco)
    ejes.push(fila)
    y += nv.alto
    if (i < f.niveles.length - 1) c.cornisa(y, 0.22, 0.25, marco)
  })
  c.cornisa(H, f.cornisa ?? 0.35, 0.4, marco)
  l.bloque(0, L, H, H + 0.8, -0.35, 0, f.muro)
  if (f.remate === 'almenas') for (let a = 0.6; a < L - 0.3; a += 1.6) c.bloque(a - 0.35, a + 0.35, H + 0.8, H + 1.4, -0.35, 0, marco)
  if (f.remate === 'jarrones') for (const a of ejes[ejes.length - 1]) c.jarron(a, H + 0.8, 1.4, -0.18)
  if (f.remate === 'balaustrada') { c.bloque(0, L, H + 1.55, H + 1.75, -0.35, 0.05, marco); for (let a = 0.25; a < L; a += 0.45) c.bloque(a - 0.09, a + 0.09, H + 0.8, H + 1.55, -0.25, -0.08, marco) }
  return { alto: H + 0.8, ejes }
}
/** Un vano sobre un lado, con y en el piso de su nivel. */
export function vanoDe(t: Taller, lado: [Punto, Punto], a: number, y: number, v: Vano, marco = CLARA) {
  const c = t.lienzo('cantera', lado), y0 = y + (v.desde ?? 0), y1 = y0 + v.alto
  if (v.forma === 'arco') { const [x, z] = c.en(a, 0.02); t.cantera.vano(v.ancho, v.alto, x, y0, z, c.giro, true, Claro.medioPunto, v.hoja) }
  else if (v.forma === 'local') {
    const uso = t.vidrio.uso
    t.vidrio.uso = Uso.tienda
    t.lienzo('vidrio', lado).bloque(a - v.ancho / 2, a + v.ancho / 2, y0, y1, -0.1, 0.04, '#4f6772')
    t.vidrio.uso = uso
    c.bloque(a - v.ancho / 2 - 0.15, a + v.ancho / 2 + 0.15, y1, y1 + 0.3, 0, 0.14, marco)
  } else c.vano(a, v.ancho, y0, y1, { marco, ceja: v.ceja, reja: v.reja, hoja: v.hoja, puerta: v.forma === 'puerta' })
  if (v.balcon) c.balcon(a, v.ancho + 1, y0)
}

export type Cuerpo = { y0: number; y1: number; color: string; clase?: Clase; patios?: Punto[][]; techo?: string; pretil?: number; corona?: string }
/** Zócalo cortado en las puertas (centro y ancho de cada una): corrido, les taparía el pie. */
export function zocalo(l: Lienzo, a0: number, a1: number, y0: number, y1: number, f0: number, f1: number, color: string, puertas: [number, number][]) {
  let a = a0
  for (const [c, w] of [...puertas].sort((p, q) => p[0] - q[0])) { if (c - w / 2 > a + 0.02) l.bloque(a, c - w / 2, y0, y1, f0, f1, color); a = Math.max(a, c + w / 2) }
  if (a1 > a + 0.02) l.bloque(a, a1, y0, y1, f0, f1, color)
}
/** Muros de un patio, con el grueso hacia fuera; en las esquinas salientes cada muro tapa el cuadrito que deja con el siguiente. */
export function tapia(t: Taller, k: Clase, anillo: Punto[], y0: number, y1: number, color: string, g = 0.3) {
  const ls = lados(anillo, true)
  ls.forEach(([p, q], i) => {
    const m = t.lienzo(k, [p, q]), r = ls[(i + 1) % ls.length][1], sale = (q[0] - p[0]) * (r[1] - q[1]) < (q[1] - p[1]) * (r[0] - q[0])
    m.bloque(0, m.largo + (sale ? g : 0), y0, y1, -g, 0, color)
  })
}
/** Volumen liso con pretil y azotea. Los lados que lleven fachada se quitan con `sin` (índices de `lados(contorno)`). */
export function cuerpo(t: Taller, contorno: Punto[], c: Cuerpo, sin: number[] = []) {
  const k = c.clase ?? 'liso', p = c.pretil ?? 0.8
  lados(contorno).forEach((l, i) => {
    if (sin.includes(i)) return
    const m = t.lienzo(k, l)
    m.bloque(0, m.largo, c.y0 - 3, c.y1 + p, -0.4, 0, c.color)
    if (c.corona) m.bloque(-0.1, m.largo + 0.1, c.y1 + p, c.y1 + p + 0.18, -0.5, 0.1, c.corona)
  })
  for (const r of c.patios ?? []) tapia(t, k, r, c.y0 - 0.5, c.y1 + p, c.color)
  return t.losa(k === 'cantera' || k === 'tosco' ? 'cantera' : k === 'vidrio' ? 'muro' : k, contorno, c.y1, c.techo ?? '#c09078', c.patios)
}

/** Portal de arcos con su corredor: fondo, losa del techo y piso. Arriba sigue el edificio, que se arma desde y1. */
export function portal(t: Taller, lado: [Punto, Punto], o: { y0: number; y1: number; n: number; fondo?: number; apoyo?: number; pilar?: boolean; muro?: string; color?: string; puertas?: boolean }) {
  const c = t.lienzo('cantera', lado), L = c.largo, w = L / o.n, e = o.apoyo ?? 0.34, r = w / 2 - e * (o.pilar ? 1 : 0.72), d = o.fondo ?? 4, l = t.lienzo('liso', lado)
  c.arcos(0, L, o.n, o.y0, o.y1, { imposta: Math.max(o.y0 + 1.6, Math.min(o.y1 - r - 0.5, o.y0 + 3.4)), apoyo: e, pilar: o.pilar, color: o.color })
  c.bloque(0, L, o.y0 - 2, o.y0 + 0.1, -d, 0.1, '#c9b3a4').bloque(0, L, o.y1 - 0.25, o.y1, -d, -0.5, '#bb9482')
  l.bloque(0, L, o.y0, o.y1, -d - 0.3, -d, o.muro ?? '#efe3d3')
  if (o.puertas ?? true) for (let i = 0; i < o.n; i++) c.claro(i % 3 === 1 ? Claro.ventana : Claro.puerta, (i + 0.5) * w, o.y0, 1.6, 2.9, -d + 0.05)
  return w
}

export type Reticula = { y0: number; piso: number; pisos: number; /** ancho de cada módulo */ modulo: number; muro: string; vidrio?: string; /** fracción del módulo y del piso que ocupa el vidrio */ claro?: [number, number]; aletas?: string; losas?: string; clase?: Clase }
/** Fachada moderna: una retícula de ventanas metidas en el muro, con aletas o losas al frente si las hay. */
export function reticula(t: Taller, lado: [Punto, Punto], r: Reticula) {
  const m = t.lienzo(r.clase ?? 'muro', lado), v = t.lienzo('vidrio', lado), L = m.largo, n = Math.max(1, Math.round(L / r.modulo)), w = L / n, [cx, cy] = r.claro ?? [0.7, 0.55], H = r.y0 + r.piso * r.pisos
  t.vidrio.niveles(r.y0, r.piso, w)
  v.bloque(0, L, r.y0 - 2, H, -0.5, -0.22, r.vidrio ?? '#5f7884')
  t.vidrio.niveles()
  for (let i = 0; i <= n; i++) { const e = w * (1 - cx) / 2; m.bloque(Math.max(0, i * w - e), Math.min(L, i * w + e), r.y0 - 3, H, -0.4, 0, r.muro) }
  for (let i = 0; i <= r.pisos; i++) { const e = r.piso * (1 - cy) / 2, y = r.y0 + i * r.piso; m.bloque(0, L, y - (i ? e : 2), i === r.pisos ? H + 0.8 : y + e, -0.4, 0.02, r.muro); if (r.losas) m.bloque(-0.1, L + 0.1, y - 0.14, y + 0.14, 0, 0.6, r.losas) }
  if (r.aletas) for (let i = 0; i <= n; i++) m.bloque(i * w - 0.12, i * w + 0.12, r.y0 - 2, H + 0.4, 0, 0.6, r.aletas)
  return H
}

/** Bóveda corrida o nave parabólica, en los ejes propios de `aparte`: a lo largo de z desde z0 a z1, centrada en x. */
export function boveda(m: Modelo, ancho: number, alto: number, y: number, z0: number, z1: number, color: string, op: { x?: number; parabola?: boolean; grueso?: number; tapas?: string } = {}) {
  const s = new THREE.Shape(), g = op.grueso ?? 0.35, n = 20, curva = (e: number) => Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n * 2 - 1, a = Math.PI * (1 - i / n)
    return op.parabola ? new THREE.Vector2(u * (ancho / 2 - e), (1 - u * u) * (alto - e)) : new THREE.Vector2(Math.cos(a) * (ancho / 2 - e), Math.sin(a) * (alto - e))
  })
  s.setFromPoints([...curva(0), ...curva(g).reverse()])
  m.add(new THREE.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }), color, op.x ?? 0, y, z0)
  if (op.tapas) for (const z of [z0 + 0.3, z1 - 0.3]) m.add(new THREE.ShapeGeometry(new THREE.Shape(curva(g))), op.tapas, op.x ?? 0, y, z)
  return m
}
/** Techo a dos aguas sobre un rectángulo centrado, con la cumbrera a lo largo de z y los hastiales cerrados. */
export function dosAguas(m: Modelo, ancho: number, largo: number, y: number, sube: number, x: number, z: number, color: string, vuelo = 0.5) {
  const w = ancho / 2 + vuelo, s = new THREE.Shape([new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, sube)])
  return m.add(new THREE.ExtrudeGeometry(s, { depth: largo + vuelo * 2, bevelEnabled: false }), color, x, y, z - largo / 2 - vuelo)
}
/** Techo a cuatro aguas sobre un rectángulo centrado. */
export function cuatroAguas(m: Modelo, ancho: number, largo: number, y: number, sube: number, x: number, z: number, color: string, vuelo = 0.5) {
  const w = ancho / 2 + vuelo, l = largo / 2 + vuelo, c = Math.min(w, l), a = w - c, b = l - c
  const P = [[-w, 0, -l], [w, 0, -l], [w, 0, l], [-w, 0, l], [-a, sube, -b], [a, sube, -b], [a, sube, b], [-a, sube, b]], pos: number[] = []
  for (const q of [[0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) for (const i of [q[0], q[1], q[2], q[0], q[2], q[3]]) pos.push(...P[i])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  return m.add(g, color, x, y, z)
}

export type Templo = {
  ancho: number; largo: number; alto: number; muro?: string; clase?: Clase; piedra?: string; techo?: string
  /** torres al frente: x es el eje, w el ancho; alturas de cada cuerpo desde el suelo */
  torres?: { x: number; w: number; cubo: number; cuerpos: { alto: number; w?: number; vanos?: number; octagono?: boolean }[]; remate?: number; color?: string; z?: number }[]
  /** cúpula: z negativo es hacia el fondo */ cupula?: { z: number; r: number; tambor: number; alto: number; color: string; gajos?: string; x?: number }
  crucero?: { z: number; ancho: number; fondo: number }
  puerta?: { ancho: number; alto: number }; coro?: { ancho: number; alto: number; y: number; oculo?: boolean }
  /** perfil del remate, en metros desde el eje */ remate?: Punto[]; nichos?: boolean; contrafuertes?: number
}
/** Templo en ejes propios (`aparte`): el frente en z = 0 mirando a +z y la nave hacia −z. */
export function templo(t: Taller, o: Templo) {
  const k = o.clase ?? 'cantera', m = t[k], p = o.piedra ?? CLARA, K = o.muro ?? CANTERA, H = o.alto, c = t.cantera, W = o.ancho, lz = new Lienzo(c, [-W / 2, 0], [W / 2, 0], H), frente = new Lienzo(m, [-W / 2, 0], [W / 2, 0], H)
  m.caja(W, o.largo, -3, H, 0, -o.largo / 2, K)
  c.caja(W + 0.5, o.largo + 0.4, H, H + 0.35, 0, -o.largo / 2, p).caja(W - 0.8, o.largo - 0.8, H + 0.3, H + 0.45, 0, -o.largo / 2, o.techo ?? '#b98a77')
  if (o.crucero) { const q = o.crucero; m.caja(q.ancho, q.fondo, -3, H, 0, q.z, K); c.caja(q.ancho + 0.5, q.fondo + 0.4, H, H + 0.35, 0, q.z, p).caja(q.ancho - 0.8, q.fondo - 0.8, H + 0.3, H + 0.45, 0, q.z, o.techo ?? '#b98a77') }
  const n = o.contrafuertes ?? Math.max(2, Math.round(o.largo / 8))
  for (const s of [-1, 1]) for (let i = 1; i < n; i++) {
    const z = -o.largo * i / n
    m.caja(1.1, 1.2, -3, H - 1.2, s * (W / 2 + 0.5), z, K); c.pinaculo(s * (W / 2 + 0.5), z, H - 1.2, 1.7, p)
    if (!o.crucero || Math.abs(z + o.largo / n / 2 - o.crucero.z) > o.crucero.fondo / 2) c.vano(1.2, 2.2, s * (W / 2), H * 0.62, z + o.largo / n / 2, s * Math.PI / 2)
  }
  const d = o.puerta ?? { ancho: 2.6, alto: 4.8 }, co = o.coro ?? { ancho: 1.7, alto: 2.6, y: H * 0.6 }, a = W / 2, y1 = d.alto + 1.5
  lz.bloque(0, W, -3, 0.9, 0, 0.16, '#bb9482')
  lz.porton(a, 0, d.ancho, d.alto)
  for (const s of [-1, 1]) { lz.pilastra(a + s * (d.ancho / 2 + 1.35), 0, y1, 0.6, p, 0.4).pilastra(a + s * (co.ancho / 2 + 1), y1 + 0.4, H - 0.5, 0.5, p, 0.3); if (o.nichos && W > d.ancho + 7) lz.nicho(a + s * (d.ancho / 2 + 2.6), 1.6, 0.85, 2.2, s + 3) }
  lz.moldura(a - d.ancho / 2 - 1.9, a + d.ancho / 2 + 1.9, y1 + 0.4, 0.5, 0.65, 0, p).cornisa(H, 0.35, 0.4, p)
  if (co.oculo) lz.claro(Claro.oculo, a, co.y + (co.alto - co.ancho) / 2, co.ancho, co.ancho).pon(new THREE.TorusGeometry(co.ancho / 2 + 0.12, 0.14, 6, 26), p, a, co.y + co.alto / 2, 0.05)
  else lz.vano(a, co.ancho, co.y, co.y + co.alto, { marco: p, ceja: 'recta' })
  const r = o.remate ?? [[-W / 2, 0], [W / 2, 0], [W * 0.3, 0.7], [W * 0.2, 1.9], [0, 2.8], [-W * 0.2, 1.9], [-W * 0.3, 0.7]]
  frente.pon(new THREE.ExtrudeGeometry(new THREE.Shape(r.map(q => new THREE.Vector2(...q))), { depth: 0.8, bevelEnabled: false }), K, a, H, -0.8)
  const pico = Math.max(...r.map(q => q[1]))
  c.cruz(H + pico, H + pico + 1.8, 0, -0.4)
  for (const q of o.torres ?? []) {
    let y = q.cubo
    const cuerpos = [{ w: q.w, y0: -3, y1: q.cubo }, ...q.cuerpos.map(v => ({ w: v.w ?? q.w * 0.88, y0: y, y1: (y += v.alto), vanos: v.vanos ?? 1, octagono: v.octagono }))], w = cuerpos[cuerpos.length - 1].w, h = q.remate ?? w * 0.45
    torre(c, q.x, q.z ?? -q.w / 2, cuerpos, { cupula: y + h, linterna: y + h + w * 0.16, cruz: y + h + w * 0.16 + 1.8, color: q.color })
  }
  if (o.cupula) { const q = o.cupula; cupulaMayor(c, q.x ?? 0, q.z, q.r, H, q.tambor, q.alto, q.alto + q.r * 0.4, q.alto + q.r * 0.4 + 1.8, q.color, q.gajos ?? p) }
}
