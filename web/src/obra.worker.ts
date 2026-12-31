/** Levanta la geometría de un bloque fuera del hilo principal. */
import { Color, Euler, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three'
import { PISO, TIENDAS, TONOS, VANO } from './colores'
import { calles } from './calles'
import { altura, azar, esquina, LADO, metros, type Bloque, type Construido, type Lote, type Malla } from './datos'

class Obra {
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []
  tri(a: number[], b: number[], c: number[], n: number[], k: Color, uv = [0, 0, 0, 0, 0, 0], clase = 255) {
    this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
    for (let i = 0; i < 3; i++) {
      this.nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0)
      this.col.push(k.r * 255, k.g * 255, k.b * 255, clase)
    }
    this.uv.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5])
  }
  muro(p: Vector2, q: Vector2, y0: number, y1: number, k: Color, u0 = 0, u1 = 0, v0 = 0, v1 = 0) {
    const l = p.distanceTo(q) || 1, n = [(q.y - p.y) / l, 0, (q.x - p.x) / l]
    const a = [p.x, y0, -p.y], b = [q.x, y0, -q.y], c = [q.x, y1, -q.y], d = [p.x, y1, -p.y]
    // Oclusión suave en la base del paño. Se interpola con los colores ya
    // existentes en el bloque, sin otra pasada de pantalla.
    const color0 = this.col.length
    this.tri(a, b, c, n, k, [u0, v0, u1, v0, u1, v1])
    this.tri(a, c, d, n, k, [u0, v0, u1, v1, u0, v1])
    const sombra = 1 - .36 * Math.min(1, (y1 - y0) / 2.5)
    for (const i of [0, 4, 12]) for (let j = 0; j < 3; j++) this.col[color0 + i + j] *= sombra
  }
  /** `clase` le dice al material de qué es la azotea; las UV van en metros sobre el lado más largo. */
  tapa(contorno: Vector2[], patios: Vector2[][], y: number, k: Color, clase = 255) {
    const todos = [contorno, ...patios].flat()
    let ux = 1, uy = 0, mayor = 0
    contorno.forEach((p, i) => {
      const q = contorno[(i + 1) % contorno.length], l = p.distanceTo(q)
      if (l > mayor) { mayor = l; ux = (q.x - p.x) / l; uy = (q.y - p.y) / l }
    })
    const o = contorno[0], uv = (i: number) => [(todos[i].x - o.x) * ux + (todos[i].y - o.y) * uy, (todos[i].y - o.y) * ux - (todos[i].x - o.x) * uy]
    for (const t of ShapeUtils.triangulateShape(contorno, patios)) {
      const [a, b, c] = t.map(i => [todos[i].x, y, -todos[i].y])
      this.tri(a, b, c, [0, 1, 0], k, t.flatMap(uv), clase)
    }
  }
  lote(): Lote {
    return { pos: new Float32Array(this.pos), nor: new Int8Array(this.nor), col: new Uint8Array(this.col), uv: new Float32Array(this.uv) }
  }
}

const puntos = (ring: number[]) => {
  const m = metros(ring)
  return Array.from({ length: m.length / 2 }, (_, i) => new Vector2(m[i * 2], m[i * 2 + 1]))
}

const CANTERA = new Color('#e2c9ba'), SOMBRA = new Color('#8d766b'), HIERRO = new Color('#4a4340'), CUARTO = new Color('#d5cabc')
const LONAS = ['#a8433a', '#2f6b5a', '#c9a24a', '#3d5f8c', '#8a3f55', '#d8d0c4'].map(c => new Color(c))
const LAMINA = 120, AZOTEA = 200, METAL = new Color('#b9bcbc'), PANEL = new Color('#26344c'), GAS = new Color('#e4e2dc'), TABIQUE = new Color('#a5603f'), BLOCK = new Color('#9a968e')
let portales: number[][] = [], ladoCampo = 1024

const m0 = (p: Vector2, q: Vector2) => p.distanceTo(q)
const distancia = (x: number, y: number, a: number, b: number, c: number, d: number) => {
  const l = (c - a) ** 2 + (d - b) ** 2, t = Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / (l || 1)))
  return Math.hypot(x - a - t * (c - a), y - b - t * (d - b))
}
const dentro = (r: Vector2[], x: number, y: number) => {
  let si = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i].y > y !== r[j].y > y && x < (r[j].x - r[i].x) * (y - r[i].y) / (r[j].y - r[i].y) + r[i].x) si = !si
  return si
}

/** Marco local de un muro: a sobre la fachada, f hacia la calle. */
class Muro {
  largo: number
  constructor(private o: Obra, private p: Vector2, private q: Vector2) { this.largo = p.distanceTo(q) || 1 }
  private en(a: number, y: number, f: number) {
    const ux = (this.q.x - this.p.x) / this.largo, uy = (this.q.y - this.p.y) / this.largo
    return [this.p.x + ux * a + uy * f, y, -(this.p.y + uy * a - ux * f)]
  }
  cara(e: number[][], k: Color, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const [a, b, c, d] = e.map(v => this.en(v[0], v[1], v[2]))
    const n = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize().toArray()
    this.o.tri(a, b, c, n, k, [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]])
    this.o.tri(a, c, d, n, k, [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]])
  }
  /** Saliente con frente, tapa, fondo y costados. */
  saliente(a0: number, a1: number, y0: number, y1: number, f: number, k: Color, costados = true) {
    this.cara([[a0, y0, f], [a1, y0, f], [a1, y1, f], [a0, y1, f]], k)
    this.cara([[a0, y1, f], [a1, y1, f], [a1, y1, 0], [a0, y1, 0]], k)
    this.cara([[a0, y0, 0], [a1, y0, 0], [a1, y0, f], [a0, y0, f]], k)
    if (!costados) return
    this.cara([[a0, y0, 0], [a0, y0, f], [a0, y1, f], [a0, y1, 0]], k)
    this.cara([[a1, y0, f], [a1, y0, 0], [a1, y1, 0], [a1, y1, f]], k)
  }
}

/** Frente orientado a la avenida. Cancelería, marquesina y vitrinas iluminadas. */
function comercio(liso: Obra, baja: Obra, p: Vector2, q: Vector2, piso: number, techo: number, semilla: number) {
  const m = new Muro(liso, p, q), n = Math.max(1, Math.round(m.largo / 4.6))
  const paso = m.largo / n, tono = LONAS[semilla % LONAS.length]
  const marco = new Color('#47484a'), frente = new Color('#efe8de')
  const viga = techo - .16
  m.saliente(0, m.largo, viga - .32, viga, .92, tono)
  m.saliente(0, m.largo, viga, techo, .98, frente)
  for (let j = 0; j < n; j++) {
    const a = j * paso, b = a + paso
    const fila = ((semilla >> 3) + j) % TIENDAS.length
    const opciones = TIENDAS[fila], col = opciones[(j + semilla) % opciones.length]
    baja.muro(p.clone().lerp(q, j/n), p.clone().lerp(q, (j+1)/n), piso, techo, frente, (col + .08)/8, (col + .92)/8, .755 - fila / 4, .994 - fila / 4)
    m.saliente(a, a + .16, piso, viga - .32, .23, marco)
    m.saliente(a + paso * .48, a + paso * .5, piso, viga - .32, .09, marco, false)
    m.saliente(a + .16, b, piso + .15, piso + .28, .19, frente, false)
  }
  m.saliente(m.largo - .16, m.largo, piso, viga - .32, .23, marco)
}

/** Portal: arcos al frente y, atrás, un pasillo techado con locales. */
function arcada(liso: Obra, baja: Obra, p: Vector2, q: Vector2, y0: number, alto: number, k: Color) {
  const m = new Muro(liso, p, q), local = new Muro(baja, p, q), n = Math.max(1, Math.round(m.largo / 4)), w = m.largo / n
  const pilar = Math.min(0.42, w * 0.13), r = w / 2 - pilar, arranque = Math.min(alto - r - 0.5, 3.1), G = 0.55, F = -Math.min(3.8, m.largo * 0.8), y1 = y0 + alto
  for (let i = 0; i < n; i++) {
    const a0 = i * w, c = a0 + w / 2
    for (const [x0, x1] of [[a0, a0 + pilar], [a0 + w - pilar, a0 + w]]) m.cara([[x0, y0 - 1, 0], [x1, y0 - 1, 0], [x1, y1, 0], [x0, y1, 0]], k)
    m.cara([[a0 + pilar, y0 - 1, 0], [a0 + pilar, y0 - 1, -G], [a0 + pilar, y0 + arranque, -G], [a0 + pilar, y0 + arranque, 0]], CANTERA)
    m.cara([[a0 + w - pilar, y0 - 1, -G], [a0 + w - pilar, y0 - 1, 0], [a0 + w - pilar, y0 + arranque, 0], [a0 + w - pilar, y0 + arranque, -G]], CANTERA)
    m.saliente(a0 - 0.02, a0 + pilar + 0.05, y0 + arranque - 0.18, y0 + arranque, 0.07, CANTERA)
    m.saliente(a0 + w - pilar - 0.05, a0 + w + 0.02, y0 + arranque - 0.18, y0 + arranque, 0.07, CANTERA)
    for (let s = 0; s < 8; s++) {
      const [t0, t1] = [s, s + 1].map(v => Math.PI * (1 - v / 8)), [xa, xb] = [t0, t1].map(t => c + r * Math.cos(t)), [ya, yb] = [t0, t1].map(t => y0 + arranque + r * Math.sin(t))
      m.cara([[xa, ya, 0], [xb, yb, 0], [xb, y1, 0], [xa, y1, 0]], k)
      m.cara([[xa, ya, -G], [xb, yb, -G], [xb, yb, 0], [xa, ya, 0]], CANTERA)
    }
    const col = [0, 1, 2, 5][i % 4] / 8
    local.cara([[a0, y0, F], [a0 + w, y0, F], [a0 + w, y1, F], [a0, y1, F]], k, [col, 0.005, col + 1 / 8, 0.005, col + 1 / 8, 0.245, col, 0.245])
  }
  m.cara([[0, y1, 0], [m.largo, y1, 0], [m.largo, y1, F], [0, y1, F]], SOMBRA)
  m.cara([[0, y0 + 0.22, 0], [m.largo, y0 + 0.22, 0], [m.largo, y0 + 0.22, F], [0, y0 + 0.22, F]], CANTERA)
}

const TEJA = [new Color('#8f5f4a'), new Color('#9a705a'), new Color('#7d5445')]
/** Tejado a cuatro aguas sobre una casa de planta casi rectangular. Devuelve si cupo. */
function tejado(o: Obra, ext: Vector2[], y: number) {
  if (ext.length !== 4) return false
  const l = ext.map((p, i) => p.distanceTo(ext[(i + 1) % 4])), area = Math.abs(ShapeUtils.area(ext))
  if (Math.min(...l) < 5 || Math.max(...l) > 22 || area < 0.93 * (l[0] + l[2]) * (l[1] + l[3]) / 4) return false
  // La cumbrera va a lo largo del lado mayor
  const p = l[0] >= l[1] ? ext : [ext[1], ext[2], ext[3], ext[0]], c = p.reduce((s, v) => s.add(v), new Vector2()).multiplyScalar(0.25)
  const w = Math.min(...l) / 2, b = p.map(v => v.clone().add(v.clone().sub(c).setLength(0.75))), L = Math.max(...l), t = Math.max(0.12, 1 - 2 * w / L)
  const m0 = p[3].clone().add(p[0]).multiplyScalar(0.5).sub(c).multiplyScalar(t).add(c), m1 = p[1].clone().add(p[2]).multiplyScalar(0.5).sub(c).multiplyScalar(t).add(c)
  const alto = y + w * 0.5, V = (v: Vector2, h: number) => [v.x, h, -v.y], k = TEJA[Math.round(area) % 3]
  const cara = (...q: number[][]) => {
    const n = new Vector3(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]).cross(new Vector3(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2])).normalize()
    for (let i = 2; i < q.length; i++) o.tri(q[0], q[i - 1], q[i], n.toArray(), k)
  }
  cara(V(b[0], y), V(b[1], y), V(m1, alto), V(m0, alto)); cara(V(b[2], y), V(b[3], y), V(m0, alto), V(m1, alto))
  cara(V(b[1], y), V(b[2], y), V(m1, alto)); cara(V(b[3], y), V(b[0], y), V(m0, alto))
  return true
}
const PORTONES = ['#3a3331', '#5f6b66', '#e2ded6', '#6e4a34', '#4b3a34'].map(c => new Color(c)), PASTO = new Color('#7f9a55'), PIEDRA = new Color('#b9b3a8')
/** Frente de una casa remetida: barda con portón, reja o cochera abierta, y los costados del patio. */
function barda(liso: Obra, reja: Obra, [x0, y0, x1, y1, f, tipo, semilla]: NonNullable<Bloque['b']>[number], suelo: (x: number, y: number) => number) {
  const p = new Vector2(x0 / 10, y0 / 10), q = new Vector2(x1 / 10, y1 / 10), L = p.distanceTo(q), n = new Vector2((q.y - p.y) / L, -(q.x - p.x) / L), fondo = f / 10
  const pisos = [p, q].map(v => suelo(v.x, v.y)), b = Math.max(...pisos) + 0.08, bajo = Math.min(...pisos) - 0.5, tono = TONOS[tipo][semilla].muro
  const a = p.clone().addScaledVector(n, -fondo), c = q.clone().addScaledVector(n, -fondo), en = (t: number) => p.clone().lerp(q, t / L)
  if (tipo === 4) {
    // Cochera abierta: pasto de un lado, huellas de concreto del otro y bardas bajas
    const m = L * (semilla & 1 ? 0.42 : 0.55), y = Math.max(...pisos, suelo(a.x, a.y), suelo(c.x, c.y)) + 0.07
    const lado = semilla & 2 ? [0, m] : [L - m, L], otro = semilla & 2 ? [m, L] : [0, L - m]
    for (const [[s, e], k] of [[lado, PASTO], [otro, PIEDRA]] as const) { const u = en(s), v = en(e); liso.tapa([u, v, v.clone().addScaledVector(n, -fondo), u.clone().addScaledVector(n, -fondo)], [], y, k) }
    liso.muro(a, p, bajo, b + 0.9, tono); liso.muro(q, c, bajo, b + 0.9, tono)
    return
  }
  const h = 2.5 + (semilla % 7) * 0.1, clase = semilla % 20, ancho = Math.min(L - 1.6, 2.9 + (semilla % 5) * 0.35)
  liso.muro(a, p, bajo, b + h, tono); liso.muro(q, c, bajo, b + h, tono)
  if (L < 4.6) { liso.muro(p, q, bajo, b + h, PORTONES[semilla % 5]); return }
  const s = semilla & 4 ? 0.35 : L - 0.35 - ancho, e = s + ancho, puerta = semilla & 4 ? [e + 0.35, e + 1.3] : [s - 1.3, s - 0.35]
  const m = new Muro(liso, p, q)
  if (clase >= 9 && clase < 14) {
    // Reja de barrotes sobre un murete
    liso.muro(p, q, bajo, b + 0.55, tono)
    const r = new Muro(reja, p, q)
    r.cara([[0, b + 0.55, 0], [L, b + 0.55, 0], [L, b + h - 0.2, 0], [0, b + h - 0.2, 0]], HIERRO, [0, 0, L * 1.6, 0, L * 1.6, 1, 0, 1])
    for (const x of [0, s, e, L]) m.saliente(Math.max(0, x - 0.14), Math.min(L, x + 0.14), b, b + h, 0.14, tono)
    return
  }
  const tramos = [[0, Math.min(s, puerta[0])], [Math.min(e, puerta[1]), Math.max(s, puerta[0])], [Math.max(e, puerta[1]), L]]
  for (const [i, j] of tramos) if (j - i > 0.05) liso.muro(en(i), en(j), bajo, b + h, tono)
  const k = PORTONES[clase >= 14 && clase < 17 ? 3 : semilla % 3]
  for (const [i, j] of [[s, e], puerta]) {
    liso.muro(en(i), en(j), bajo, b + h - 0.35, k)
    liso.muro(en(i), en(j), b + h - 0.35, b + h, tono)
    for (let x = i + 0.5; x < j - 0.2; x += 0.62) m.cara([[x, b, 0.02], [x + 0.05, b, 0.02], [x + 0.05, b + h - 0.4, 0.02], [x, b + h - 0.4, 0.02]], HIERRO)
  }
  if (clase >= 17 && fondo > 3) {
    // Cochera techada
    const u = en(s), v = en(e), t = [u, v, v.clone().addScaledVector(n, -fondo), u.clone().addScaledVector(n, -fondo)]
    liso.tapa(t, [], b + h + 0.12, TONOS[tipo][semilla].techo, AZOTEA)
    m.saliente(s, e, b + h - 0.1, b + h + 0.13, 0.12, tono)
  }
}

function construir(clave: string, b: Bloque, relieve: Malla): Construido {
  const [ox, oy] = esquina(clave), suelo = (x: number, y: number) => altura(relieve, ox + x, oy + y)
  // Cada cuarto del bloque va aparte: solo se dibuja lo que entra en la vista
  const partes = [0, 1, 2, 3].map(() => ({ fachada: new Obra(), liso: new Obra(), baja: new Obra(), reja: new Obra() }))
  const cuarto = (x: number, y: number) => +(x > LADO / 2) + 2 * +(y > LADO / 2)
  const tinacos: number[] = [], tinacosClaros: number[] = [], suerte = azar(ox * 3 + oy)
  for (const [alto, tipo, semilla, marcas, anillos] of b.e) {
    const rings = anillos.map(puntos), ext = rings[0], h = alto / 10
    const { fachada, liso, baja, reja } = partes[cuarto(ext[0].x, ext[0].y)]
    const zs = ext.map(p => suelo(p.x, p.y))
    // La azotea se mide desde el suelo medio y el muro baja hasta el punto más hondo
    const y1 = zs.reduce((s, v) => s + v, 0) / zs.length + h, y0 = Math.min(...zs) - 0.6
    const niveles = Math.max(1, Math.round((h - 0.3) / PISO[tipo])), tono = TONOS[tipo][semilla]
    const casa = tipo !== 1 && tipo !== 2, popular = tipo === 3
    // Los costados que asoman sobre el vecino casi nunca se aplanan en las colonias populares
    const ciego = popular && semilla % 20 < 13 ? (semilla % 20 < 9 ? TABIQUE : BLOCK) : tono.muro
    const u = (semilla & 3) / 4
    const filaVano = tipo === 1 ? 2 + (semilla & 1) : tipo === 2 || marcas.includes('2') || tipo === 4 || semilla % 10 ? (semilla >> 2) & 1 : 2
    // Cada banda de 64 pisos codifica una fila distinta del atlas.
    const v = filaVano * 64
    const enorme = tipo === 2 && niveles < 6 && Math.abs(ext.reduce((s, p, i) => s + p.x * ext[(i + 1) % ext.length].y - p.y * ext[(i + 1) % ext.length].x, 0)) > 7000
    let k = 0
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length], vanos = Math.floor(p.distanceTo(q) / VANO[tipo])
      const marca = marcas[k++]
      if (marca === 'x') continue
      if (tipo !== 1 && marca !== '0' && vanos >= 2 && h > 3.2) {
        const borde = new Muro(liso, p, q)
        borde.saliente(0, borde.largo, y1 - .2, y1 + .02, .18, semilla % 3 ? tono.muro : CUARTO, false)
        if (casa && niveles > 1 && semilla % 3 === 1) {
          const nivel = y1 - (h - 3.3) / (niveles - 1)
          borde.saliente(0, borde.largo, nivel - .14, nivel + .06, .43, tono.muro)
        }
      }
      if (marca === '2' && h >= 3) {
        const piso = suelo((p.x + q.x) / 2, (p.y + q.y) / 2) + .14
        const techo = Math.min(piso + 4.4, y1)
        liso.muro(p, q, y0, piso, tono.muro)
        comercio(liso, baja, p, q, piso, techo, semilla)
        if (y1 - techo > 2) fachada.muro(p, q, techo, y1, tono.muro, u, u + Math.max(1, vanos) / 4, v, v + Math.max(1, niveles - 1))
        else if (techo < y1) liso.muro(p, q, techo, y1, tono.muro)
      }
      else if (marca === '0' || !vanos || h <= 2.6) liso.muro(p, q, y0, y1, marca === '0' ? ciego : tono.muro)
      else {
        // La planta baja arranca en la banqueta y lleva puertas y locales
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, piso = suelo(mx, my) + 0.1, sube = Math.min(y1, niveles === 1 ? y1 : piso + PISO[tipo] + 0.3)
        // En las colonias solo hay local en una de cada cuatro esquinas; lo demás es portón, puerta y ventana
        const previa = marcas[k - 2], esquinera = i > 0 && previa === '1' && ring[i - 1].distanceTo(p) > 5 && m0(p, q) > 5
        const tienda = !casa || esquinera && (semilla >> 3) % 4 === 0
        const fila = tipo === 1 ? 2 + (semilla >> 4 & 1) : casa && !tienda ? 1 : semilla >> 4 & 1
        const col = casa && !tienda ? [4, 5, 7, 5][(semilla >> 1) + i & 3] : (semilla + i * 3) % 8, m = new Muro(liso, p, q)
        const portal = tipo === 1 && h > 5 && m.largo > 5 && portales.some(([a, b, c, d]) => {
          const giro = Math.abs((q.x - p.x) * (d - b) - (q.y - p.y) * (c - a)) / (m.largo * (Math.hypot(c - a, d - b) || 1))
          return giro < 0.35 && distancia(mx + ox, my + oy, a, b, c, d) < 6.5
        })
        if (portal) arcada(liso, baja, p, q, piso, sube - piso, tono.muro)
        else {
          if (piso > y0) liso.muro(p, q, y0, piso, tono.muro)
          baja.muro(p, q, piso, sube, tono.muro, col / 8, (col + vanos) / 8, 0.75 - fila / 4 + 0.004, 1 - fila / 4 - 0.004)
        }
        // Las naves muy grandes y una de cada tres de las demás dejan ciego el muro de arriba
        if (niveles > 1 && y1 > sube && tipo === 2 && (enorme || semilla % 3 === 0)) liso.muro(p, q, sube, y1, tono.muro)
        else if (niveles > 1 && y1 > sube) fachada.muro(p, q, sube, y1, tono.muro, u, u + vanos / 4, v, v + niveles - 1)
        if (tipo === 1) {
          const paso = m.largo / vanos, rejas = new Muro(reja, p, q), planta = (y1 - sube) / Math.max(1, niveles - 1)
          m.saliente(-0.1, m.largo + 0.1, y1 - 0.32, y1 + 0.04, 0.32, CANTERA)
          m.saliente(0, m.largo, sube - .18, sube, .22, CANTERA)
          for (let a = 0; a < vanos; a++) {
            const c = (a + 0.5) * paso
            for (let e = 0; e < niveles - 1; e++) {
              const by = sube + e * planta + planta * 0.06, f = 0.5, w = 0.85, H = 0.95
              const dintel = by + planta * .76
              m.saliente(c - w, c + w, dintel, dintel + .18, .24, CANTERA, false)
              m.saliente(c - w, c + w, by - 0.14, by, f, CANTERA)
              rejas.cara([[c - w, by, f], [c + w, by, f], [c + w, by + H, f], [c - w, by + H, f]], HIERRO, [0, 0, 3, 0, 3, 1, 0, 1])
              rejas.cara([[c - w, by, 0], [c - w, by, f], [c - w, by + H, f], [c - w, by + H, 0]], HIERRO)
              rejas.cara([[c + w, by, f], [c + w, by, 0], [c + w, by + H, 0], [c + w, by + H, f]], HIERRO)
            }
            if (!portal && TIENDAS[fila].includes((col + a) % 8) && suerte() < 0.4) {
              const w = paso * 0.42, y = piso + 2.95, lona = LONAS[Math.floor(suerte() * LONAS.length)]
              m.cara([[c - w, y - 0.55, 1.15], [c + w, y - 0.55, 1.15], [c + w, y, 0.03], [c - w, y, 0.03]], lona)
              m.cara([[c - w, y - 0.78, 1.15], [c + w, y - 0.78, 1.15], [c + w, y - 0.55, 1.15], [c - w, y - 0.55, 1.15]], lona)
            }
          }
        }
      }
    }
    const azotea = y1 - Math.min(0.7, h / 6)
    if (casa && !popular && rings.length === 1 && semilla % 11 === 0 && tejado(liso, ext, y1)) continue
    liso.tapa(ext, rings.slice(1), azotea, tono.techo, tipo === 2 && niveles < 4 ? LAMINA : AZOTEA)
    // Azoteas con tinaco y, a veces, el cuarto de la escalera
    const cabe = (x: number, y: number) => dentro(ext, x, y) && !rings.slice(1).some(r => dentro(r, x, y))
    const mueble = (x: number, y: number, l: number, w: number, a: number, alto: number, k: Color) => {
      const c = Math.cos(a), s = Math.sin(a), p = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([e, f]) => new Vector2(x + (e * c - f * s) / 2, y + (e * s + f * c) / 2))
      if (!p.every(v => cabe(v.x, v.y))) return
      p.forEach((v, i) => liso.muro(v, p[(i + 1) % 4], azotea, azotea + alto, k))
      liso.tapa(p, [], azotea + alto, k)
    }
    const [e0, e1] = ext, giro = Math.atan2(e1.y - e0.y, e1.x - e0.x)
    if (tipo === 2) {
      // Equipos de aire y ductos en las cubiertas grandes
      const xs = ext.map(p => p.x), ys = ext.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0
      for (let i = 0, n = Math.min(7, Math.floor(dx * dy / 420)); i < n; i++) mueble(x0 + suerte() * dx, y0 + suerte() * dy, 1.6 + suerte() * 1.6, 1.3 + suerte(), giro, 0.9 + suerte() * 0.6, METAL)
      continue
    }
    const cx = ext.reduce((s, p) => s + p.x, 0) / ext.length + (suerte() - 0.5) * 4, cy = ext.reduce((s, p) => s + p.y, 0) / ext.length + (suerte() - 0.5) * 4
    // Calentador solar o tanque de gas
    if (casa) {
      const x = cx + Math.cos(giro) * 2.6, y = cy + Math.sin(giro) * 2.6, que = suerte()
      if (que < 0.24) { mueble(x, y, 1.9, 1.5, giro, 0.5, PANEL); mueble(x - Math.sin(giro) * 0.95, y + Math.cos(giro) * 0.95, 1.9, 0.4, giro, 1.1, METAL) }
      else if (que < 0.6) mueble(x, y, 1.5, 0.65, giro, 0.85, GAS)
    }
    const pila = (x: number, y: number, n: number) => { (semilla % 20 < 9 ? tinacosClaros : tinacos).push(x, y, -n) }
    const lado = 1.4 + suerte() * 0.5, esquinas = [[-lado, -lado], [lado, -lado], [lado, lado], [-lado, lado]].map(([a, b]) => new Vector2(cx + a, cy + b))
    if (suerte() < 0.3 && [-1, 1].every(a => [-1, 1].every(b => cabe(cx + a * (lado + 0.4), cy + b * (lado + 0.4))))) {
      esquinas.forEach((p, i) => liso.muro(p, esquinas[(i + 1) % 4], azotea, azotea + 2.3, CUARTO))
      liso.tapa(esquinas, [], azotea + 2.3, tono.techo, AZOTEA)
      pila(cx, azotea + 2.3, cy)
    } else if (suerte() < (tipo === 4 ? 0.35 : 0.8)) {
      // Cerca de una orilla, y dos en una de cada cuatro casas
      const v = ext[semilla % ext.length], x = cx + (v.x - cx) * 0.5, y = cy + (v.y - cy) * 0.5, bien = (x: number, y: number) => cabe(x - 0.7, y - 0.7) && cabe(x + 0.7, y + 0.7) && cabe(x - 0.7, y + 0.7) && cabe(x + 0.7, y - 0.7)
      if (bien(x, y)) {
        pila(x, azotea, y)
        const x2 = x + Math.cos(giro) * 1.3, y2 = y + Math.sin(giro) * 1.3
        if (semilla % 4 === 0 && bien(x2, y2)) pila(x2, azotea, y2)
      }
    }
  }

  for (const v of b.b ?? []) {
    const { liso, reja } = partes[cuarto(v[0], v[1])]
    barda(liso, reja, v, suelo)
  }

  const cubierta = new Color(), color = new Color(), pared = new Color('#dabaa9')
  for (const [alto, desde, techo, forma, tono, ring] of b.p) {
    const pts = puntos(ring), cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
    const { liso } = partes[cuarto(cx, cy)]
    const base = suelo(cx, cy), y1 = base + alto / 10, y0 = base + desde / 10 - (desde ? 0 : 1), alero = Math.max(y0, y1 - techo / 10)
    cubierta.set('#bf9482')
    if (/^#[0-9a-f]{6}$/i.test(tono)) cubierta.lerp(color.set(tono), 0.35)
    pts.forEach((p, i) => liso.muro(p, pts[(i + 1) % pts.length], y0, alero, pared))
    if (!techo || forma === 'flat') {
      liso.tapa(pts, [], y1, cubierta)
      continue
    }
    const curva = forma === 'dome' || forma === 'round', pasos = curva ? 5 : 1
    const h = curva ? Math.max(y1 - alero, 0.35 * Math.hypot(pts[0].x - cx, pts[0].y - cy)) : y1 - alero
    const anillo = (f: number) => pts.map(p => [cx + (p.x - cx) * f, cy + (p.y - cy) * f])
    for (let s = 0; s < pasos; s++) {
      const t0 = s / pasos * Math.PI / 2, t1 = (s + 1) / pasos * Math.PI / 2
      const f0 = curva ? Math.cos(t0) : 1, f1 = curva ? Math.cos(t1) : 0
      const h0 = alero + h * (curva ? Math.sin(t0) : 0), h1 = alero + h * (curva ? Math.sin(t1) : 1)
      const a = anillo(f0), d = anillo(f1)
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length, mx = (a[i][0] + a[j][0]) / 2 - cx, my = (a[i][1] + a[j][1]) / 2 - cy, l = Math.hypot(mx, my) || 1
        const n = new Vector3(mx / l * (h1 - h0 + 0.01), (f0 - f1) * l / (f0 || 1), -my / l * (h1 - h0 + 0.01)).normalize().toArray()
        const A = [a[i][0], h0, -a[i][1]], B = [a[j][0], h0, -a[j][1]], C = [d[j][0], h1, -d[j][1]], D = [d[i][0], h1, -d[i][1]]
        liso.tri(A, B, C, n, cubierta)
        liso.tri(A, C, D, n, cubierta)
      }
    }
  }

  const via = calles(b, ox, oy, relieve, ladoCampo), arbolado = [...b.t.map(v => v / 10), ...via.arboles]
  const n = arbolado.length / 3, vivero = () => partes.map(() => ({ matriz: [] as number[], color: [] as number[] })), bosque = vivero(), podados = vivero(), r = azar(ox * 7 + oy)
  const m = new Matrix4(), q = new Quaternion(), e = new Euler(), pos = new Vector3(), esc = new Vector3()
  for (let i = 0; i < n; i++) {
    const x = arbolado[i * 3], y = arbolado[i * 3 + 1], h = Math.abs(arbolado[i * 3 + 2]), podado = arbolado[i * 3 + 2] < 0, suyos = (podado ? podados : bosque)[cuarto(x, y)]
    m.compose(pos.set(x, suelo(x, y) - 0.1, -y), q.setFromEuler(e.set(0, podado ? 0 : r() * 6.3, 0)), esc.set(h * (0.85 + r() * 0.3), h, h * (0.85 + r() * 0.3))).toArray(suyos.matriz, suyos.matriz.length)
    // Unas cuantas jacarandas, el resto en verdes
    if (podado) color.setHSL(0.235 + r() * 0.03, 0.46, 0.13 + r() * 0.05)
    else if (r() < 0.03) color.set('#9a86c4')
    else color.setHSL(0.205 + r() * 0.115, 0.28 + r() * 0.17, 0.18 + r() * 0.125)
    color.toArray(suyos.color, suyos.color.length)
  }
  return { clave, partes: partes.map((o, i) => ({
    fachada: o.fachada.lote(), liso: o.liso.lote(), baja: o.baja.lote(), reja: o.reja.lote(),
    bosque: [bosque[i], podados[i]].map(v => ({ matriz: new Float32Array(v.matriz), color: new Float32Array(v.color) })),
  })), tinacos: new Float32Array(tinacos), tinacosClaros: new Float32Array(tinacosClaros), calles: via }
}

let relieve: Malla
self.onmessage = ({ data }: MessageEvent<{ relieve: Malla; portales: number[][]; campo: number } | { clave: string; bloque: Bloque }>) => {
  if ('relieve' in data) {
    relieve = data.relieve
    portales = data.portales
    ladoCampo = data.campo
    return
  }
  const c = construir(data.clave, data.bloque, relieve)
  const buffers = c.partes.flatMap(o => [...[o.fachada, o.liso, o.baja, o.reja].flatMap(l => [l.pos, l.nor, l.col, l.uv]), ...o.bosque.flatMap(v => [v.matriz, v.color])]).concat(Object.values(c.calles).filter(v => typeof v === 'object') as never, c.tinacos as never, c.tinacosClaros as never).map(a => a.buffer as ArrayBuffer)
  self.postMessage(c, { transfer: buffers })
}
