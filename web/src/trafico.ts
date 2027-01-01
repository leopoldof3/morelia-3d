import type { DatosPaseo } from './paseo'
import type { Bulto } from './vehiculos'

/** Autos y peatones sobre una red de calles. Solo números: el dibujo vive en centro.ts. */
export type DatosCentro = {
  origen: [number, number]; escala: number
  /** semaforo: 0 cruce por turnos, 1 con semáforo, 2 paso libre (incorporaciones) */
  nodos: [x: number, y: number, semaforo: number][]
  calles: [a: number, b: number, medio: number, ida: number[], vuelta: number[], corte: [number, number], acera: [number, number], linea: number[], altura?: number[]][]
  portales: number[][]; puntos: number[]; pasos: number[]
  faroles: number[][]; estacionados: number[][]; bancas: number[][]; mesas: number[][]; semaforos: number[][]
  fuentes: number[][]; estatuas: number[][]; paradas: number[][]; kiosco?: [number, number]
  /** Red local en metros absolutos sobre el suelo de los centros comerciales. */
  patios?: { puntos: number[]; pasos: number[] }
  luminarias?: number[][]; celdas?: number[]
  /** Por dónde se camina, medido sobre lo dibujado por revisar-gente.mjs. Por cada lado de cada calle (2i el derecho, 2i + 1 el izquierdo), sus tramos: primero
   * el perfil [s en dm, desde y hasta qué distancia de la guarnición, en cm]… y luego los escalones, donde la banqueta se corta: [s0, s1 junto a la guarnición, s0, s1 junto al muro]… en dm */
  aceras?: number[][][]
  /** Por cada punta de calle (2i la inicial, 2i + 1 la final), un bit por cada cuarto de banqueta: los cinco primeros, si se dobla la esquina de su izquierda
   * sin pisar el arroyo; los otros cinco, si se cruza la calle sin topar con un muro */
  doblan?: number[]
  paseo?: DatosPaseo
}
/** Línea medida: puntos y distancia acumulada. */
export type Linea = { p: Float32Array; d: Float32Array; largo: number }
/** `h` es la altura sobre el suelo: puentes arriba, pasos a desnivel abajo. */
export type Pose = { x: number; y: number; ux: number; uy: number; h: number }

export function medir(p: Float32Array): Linea {
  const n = p.length / 2, d = new Float32Array(n)
  for (let i = 1; i < n; i++) d[i] = d[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1])
  return { p, d, largo: d[n - 1] }
}
export function en(l: Linea, s: number, o: Pose) {
  const n = l.d.length
  let i = 1
  while (i < n - 1 && l.d[i] < s) i++
  const a = i * 2 - 2, tramo = l.d[i] - l.d[i - 1] || 1, t = (s - l.d[i - 1]) / tramo
  const dx = l.p[a + 2] - l.p[a], dy = l.p[a + 3] - l.p[a + 1], h = Math.hypot(dx, dy) || 1
  o.x = l.p[a] + dx * t; o.y = l.p[a + 1] + dy * t; o.ux = dx / h; o.uy = dy / h
  return o
}
/** Recorta una línea y la mueve hacia su derecha. */
function paralela(l: Linea, desde: number, hasta: number, derecha: number): Linea {
  const marcas = [desde, ...Array.from(l.d).filter(d => d > desde + 0.4 && d < hasta - 0.4), hasta], p = new Float32Array(marcas.length * 2)
  const a = {} as Pose, b = {} as Pose
  marcas.forEach((m, i) => {
    en(l, Math.max(desde, m - 0.3), a); en(l, Math.min(hasta, m + 0.3), b)
    const ux = a.ux + b.ux, uy = a.uy + b.uy, h = Math.hypot(ux, uy) || 1
    // En los quiebres se compensa para conservar el ancho
    const k = derecha / Math.max(0.5, h / 2)
    en(l, m, a)
    p[i * 2] = a.x + uy / h * k; p[i * 2 + 1] = a.y - ux / h * k
  })
  return medir(p)
}
const curva = (a: Pose, b: Pose): Linea => {
  const f = Math.hypot(b.x - a.x, b.y - a.y) * 0.38, p = new Float32Array(20)
  for (let i = 0; i < 10; i++) {
    const t = i / 9, r = 1 - t, c0 = r * r * r, c1 = 3 * r * r * t, c2 = 3 * r * t * t, c3 = t * t * t
    p[i * 2] = c0 * a.x + c1 * (a.x + a.ux * f) + c2 * (b.x - b.ux * f) + c3 * b.x
    p[i * 2 + 1] = c0 * a.y + c1 * (a.y + a.uy * f) + c2 * (b.y - b.uy * f) + c3 * b.y
  }
  return medir(p)
}

type Carril = { l: Linea; alReves: boolean; autos: Auto[]; calle: number; sale: number; llega: number; eje: number; puesto: number; sigue: Carril[]; cx: number; cy: number }
export type Auto = { carril: Carril; s: number; v: number; vmax: number; largo: number; tipo: number; color: number; curva: Linea | null; lento: boolean; va: Carril | null; rodado: number }
/** Extremo de calle visto desde un nodo. `o` es 1 si la calle sale de él. */
type Punta = { calle: number; o: number; ang: number; eje: number }
/** Tramo de banqueta por el que se puede caminar. */
type Tramo = { perfil: number[]; escalones: number[]; inicio: number; fin: number }
type Persona = {
  modo: 0 | 1 | 2 // banqueta, esquina o cruce, plaza
  tramo: Tramo | null
  /** A cuánto va de la guarnición, y a cuánto estará al acabar de cruzar. */ fuera: number; fuera1: number
  /** Cuánto se puede hacer a la izquierda y a la derecha sin bajarse ni topar con el muro. */ izq: number; der: number
  calle: number; lado: number; s: number; sentido: number
  ax: number; ay: number; bx: number; by: number; largo: number; esquina: number; nodo: number; cruza: number; a: number; b: number
  /** Cuánto se acerca al cruce mientras atraviesa, para ir sobre las rayas. */ raya: number
  /** Lado al que va a cruzar en cuanto acabe de doblar la esquina, o 0. */ luego: number
  v: number; lateral: number; fase: number; anda: number; x: number; y: number; rumbo: number; semilla: number; mujer: boolean; alto: number; color: number; altura: number; pausa: number
}

/** Sedán, compacto, pickup, combi, camión, moto, SUV, van, taxi y vocho, y qué parte del tráfico le toca a cada uno. */
const LARGOS = [4.3, 3.7, 5.1, 4.9, 9.6, 1.9, 4.4, 4.9, 4.3, 4], PARTES = [.19, .17, .09, .14, .03, .07, .14, .04, .11, .02]
export class Trafico {
  autos: Auto[] = []; gente: Persona[] = []
  reloj = 0
  /** Quien anda por la calle a pie o en auto, en círculos: el tráfico se detiene antes de tocarlo. `h` es su altura sobre el suelo y `corre`, si va en auto y en movimiento. */
  intruso: { x: number; y: number; h: number; cuerpo: Bulto[]; corre: boolean } | null = null
  private centros: Linea[] = []; private carriles: Carril[] = []; private puntas: Punta[][]; private cruzando: Int16Array
  private puntos: Float32Array; private vecinos: number[][]
  private aceras: Tramo[][]
  /** `cercaCalle` lleva lados de calle, como `aceras`. */
  private cercaCarril: Carril[] = []; private cercaCalle: number[] = []; private pesoCalle: number[] = []; private cercaPunto: number[] = []
  private fx = 1e9; private fy = 0; private p = {} as Pose; private q = {} as Pose

  constructor(private d: DatosCentro, private radio: number, nAutos: number, nGente: number, private r: () => number, rapidez = 1) {
    this.puntas = d.nodos.map(() => [])
    this.cruzando = new Int16Array(d.calles.length * 2)
    this.aceras = (d.aceras ?? []).map(l => l.flatMap((perfil, k) => k % 2 ? [] : [{ perfil, escalones: l[k + 1], inicio: perfil[0] / 10, fin: perfil[perfil.length - 3] / 10 }]))
    d.calles.forEach(([a, b, medio, ida, vuelta, corte, , linea], i) => {
      const p = new Float32Array(linea.length)
      let x = 0, y = 0
      for (let k = 0; k < linea.length; k += 2) { p[k] = (x += linea[k]) / 10; p[k + 1] = (y += linea[k + 1]) / 10 }
      const c = medir(p)
      this.centros.push(c)
      en(c, Math.min(6, c.largo / 2), this.p); en(c, Math.max(c.largo - 6, c.largo / 2), this.q)
      this.puntas[a].push({ calle: i, o: 1, ang: Math.atan2(this.p.y - c.p[1], this.p.x - c.p[0]), eje: medio })
      this.puntas[b].push({ calle: i, o: -1, ang: Math.atan2(this.q.y - y / 10, this.q.x - x / 10), eje: medio })
      const agrega = (l: Linea, sale: number, llega: number, puesto: number, alReves: boolean) => {
        en(l, l.largo / 2, this.p)
        this.carriles.push({ l, alReves, autos: [], calle: i, sale, llega, eje: 0, puesto, sigue: [], cx: this.p.x, cy: this.p.y })
      }
      ida.forEach((o, k) => agrega(paralela(c, corte[0], c.largo - corte[1], o), a, b, k, false))
      if (vuelta.length) {
        const alReves = new Float32Array(p.length)
        for (let k = 0; k < p.length; k += 2) { alReves[k] = p[p.length - 2 - k]; alReves[k + 1] = p[p.length - 1 - k] }
        vuelta.forEach((o, k) => agrega(paralela(medir(alReves), corte[1], c.largo - corte[0], o), b, a, k, true))
      }
    })
    // Dos fases por cruce: la calle más ancha y sus paralelas, y las que la atraviesan
    for (const ps of this.puntas) {
      const base = ps.reduce((m, p) => p.eje > m.eje ? p : m, ps[0])?.ang ?? 0
      ps.sort((a, b) => a.ang - b.ang).forEach(p => { p.eje = Math.abs(Math.cos(p.ang - base)) > 0.7 ? 0 : 1 })
    }
    const salen = d.nodos.map(() => [] as Carril[])
    for (const c of this.carriles) salen[c.sale].push(c)
    const mios = new Map<number, number>()
    for (const c of this.carriles) { const k = c.calle * 2 + (c.alReves ? 1 : 0); mios.set(k, (mios.get(k) ?? 0) + 1) }
    for (const c of this.carriles) {
      c.eje = this.puntas[c.llega].find(p => p.calle === c.calle)!.eje
      en(c.l, c.l.largo, this.p)
      const giro = (o: Carril) => { en(o.l, 0, this.q); return this.p.ux * this.q.ux + this.p.uy * this.q.uy }
      const vuelta = (o: Carril) => this.p.ux * this.q.uy - this.p.uy * this.q.ux
      const otras = salen[c.llega].filter(o => o.calle !== c.calle && giro(o) > -0.75)
      // Derecho en el mismo carril; vueltas desde el carril de ese lado
      c.sigue = otras.filter(o => {
        const g = giro(o), v = vuelta(o), hermanos = otras.filter(k => k.calle === o.calle).length
        if (g > 0.7) return o.puesto === Math.min(c.puesto, hermanos - 1)
        return v < 0 ? c.puesto === mios.get(c.calle * 2 + (c.alReves ? 1 : 0))! - 1 && o.puesto === hermanos - 1 : c.puesto === 0 && o.puesto === 0
      }).flatMap(o => giro(o) > 0.7 ? [o, o, o] : [o])
      if (!c.sigue.length) c.sigue = otras.length ? otras : salen[c.llega].filter(o => o.calle === c.calle)
    }
    this.puntos = new Float32Array(d.puntos.length + (d.patios?.puntos.length ?? 0))
    let x = 0, y = 0
    for (let k = 0; k < d.puntos.length; k += 2) { this.puntos[k] = (x += d.puntos[k]) / 10; this.puntos[k + 1] = (y += d.puntos[k + 1]) / 10 }
    this.vecinos = Array.from({ length: this.puntos.length / 2 }, () => [])
    const conecta = (pasos: number[], inicio: number) => {
      for (let k = 0; k < pasos.length; k += 2) {
        const a = inicio + pasos[k], b = inicio + pasos[k + 1]
        this.vecinos[a].push(b)
        this.vecinos[b].push(a)
      }
    }
    conecta(d.pasos, 0)
    if (d.patios) {
      this.puntos.set(d.patios.puntos, d.puntos.length)
      conecta(d.patios.pasos, d.puntos.length / 2)
    }

    for (let i = 0; i < nAutos; i++) {
      let t = r(), tipo = 0
      while (tipo < PARTES.length - 1 && t >= PARTES[tipo]) t -= PARTES[tipo++]
      this.autos.push({ carril: this.carriles[0], s: -1, v: 0, vmax: (7 + r() * 4) * rapidez, largo: LARGOS[tipo], tipo, color: r(), curva: null, lento: false, va: null, rodado: 0 })
    }
    for (let i = 0; i < nGente; i++) {
      const nino = r() < 0.1, mujer = r() < 0.5
      this.gente.push({
        modo: 0, tramo: null, fuera: 0, fuera1: 0, izq: 9, der: 9, calle: 0, lado: 1, s: 0, sentido: 1, ax: 0, ay: 0, bx: 0, by: 0, largo: 0, esquina: 0, nodo: 0, cruza: -1, a: 0, b: 0, raya: 0, luego: 0, v: 0.95 + r() * 0.55, lateral: r(), fase: r() * 6, anda: 0,
        x: 0, y: 0, rumbo: 0, semilla: r(), mujer, alto: (nino ? 0.72 : mujer ? 0.96 : 1.02) + r() * 0.08, color: r(), altura: 0, pausa: 0,
      })
    }
  }

  /** Mantiene la población alrededor del punto que se mira. */
  enfoca(x: number, y: number) {
    if (Math.hypot(x - this.fx, y - this.fy) < 50) return
    const primera = this.fx > 1e8
    this.fx = x; this.fy = y
    const lejos = (a: number, b: number, k = 1) => Math.hypot(a - x, b - y) > this.radio * k
    this.cercaCarril = this.carriles.filter(c => c.l.largo > 14 && !lejos(c.cx, c.cy))
    this.cercaCalle = []; this.pesoCalle = []
    this.cercaPunto = []
    let suma = 0
    this.centros.forEach((c, i) => {
      en(c, c.largo / 2, this.p)
      if (lejos(this.p.x, this.p.y, 0.8) || c.largo < 12) return
      // Más gente hacia la Catedral y en la avenida principal, según los metros de cada banqueta
      const peso = (0.2 + Math.exp(-Math.hypot(this.p.x, this.p.y) / 420)) * (this.d.calles[i][2] > 4.5 ? 2 : 1) * Math.exp(-Math.hypot(this.p.x - x, this.p.y - y) / (this.radio * 0.6))
      for (const lado of [i * 2, i * 2 + 1]) {
        const metros = (this.aceras[lado] ?? []).reduce((m, t) => m + t.fin - t.inicio, 0)
        if (!metros) continue
        suma += metros * peso
        this.cercaCalle.push(lado); this.pesoCalle.push(suma)
      }
    })
    for (let i = 0; i < this.vecinos.length; i++) if (this.vecinos[i].length && !lejos(this.puntos[i * 2], this.puntos[i * 2 + 1], 0.75)) this.cercaPunto.push(i)
    for (const a of this.autos) if (primera || lejos(a.carril.cx, a.carril.cy, 1.25)) this.siembraAuto(a)
    for (const g of this.gente) if (primera || lejos(g.x, g.y, 0.95)) this.siembraPersona(g)
  }
  private saca(a: Auto) {
    const i = a.carril.autos.indexOf(a)
    if (i >= 0) a.carril.autos.splice(i, 1)
  }
  private siembraAuto(a: Auto) {
    this.saca(a)
    a.curva = a.va = null
    a.s = -1e3
    for (let k = 0; k < 14 && this.cercaCarril.length; k++) {
      const c = this.cercaCarril[Math.floor(this.r() * this.cercaCarril.length)], s = a.largo + this.r() * (c.l.largo - a.largo - 1)
      if (a.tipo === 4 && this.d.calles[c.calle][2] < 4) continue
      if (s < a.largo || c.autos.some(o => Math.abs(o.s - s) < o.largo + a.largo + 1)) continue
      a.carril = c; a.s = s; a.v = 4
      c.autos.push(a)
      c.autos.sort((m, n) => n.s - m.s)
      return
    }
  }
  private suelta(g: Persona) {
    if (g.cruza >= 0) this.cruzando[g.cruza]--
    g.cruza = -1; g.luego = 0
  }
  private siembraPersona(g: Persona) {
    this.suelta(g)
    const plaza = Math.min(0.42, this.cercaPunto.length / 700)
    if (this.r() < plaza) {
      g.modo = 2; g.tramo = null; g.izq = g.der = 9
      g.a = this.cercaPunto[Math.floor(this.r() * this.cercaPunto.length)]
      g.b = this.vecinos[g.a][Math.floor(this.r() * this.vecinos[g.a].length)]
      g.s = this.r() * 4
      this.tramoPlaza(g)
    } else if (this.cercaCalle.length) {
      const t = this.r() * this.pesoCalle[this.pesoCalle.length - 1]
      let lo = 0, hi = this.pesoCalle.length - 1
      while (lo < hi) { const m = lo + hi >> 1; if (this.pesoCalle[m] < t) lo = m + 1; else hi = m }
      const i = this.cercaCalle[lo]
      g.modo = 0; g.calle = i >> 1
      g.lado = i & 1 ? -1 : 1
      g.sentido = this.r() < 0.5 ? 1 : -1
      const ts = this.aceras[i]
      let s = this.r() * ts.reduce((m, t) => m + t.fin - t.inicio, 0), k = 0
      while (k < ts.length - 1 && s > ts[k].fin - ts[k].inicio) { s -= ts[k].fin - ts[k].inicio; k++ }
      g.tramo = ts[k]
      g.s = g.tramo.inicio + s
    } else { g.modo = 0; g.tramo = null; g.pausa = 0 }
    this.mueve(g, 0.001)
  }
  private tramoPlaza(g: Persona) {
    const p = this.puntos
    g.ax = p[g.a * 2]; g.ay = p[g.a * 2 + 1]; g.bx = p[g.b * 2]; g.by = p[g.b * 2 + 1]
    g.largo = Math.hypot(g.bx - g.ax, g.by - g.ay)
  }

  /** Verde de un eje. `falta` son los segundos que le quedan. */
  verde(nodo: number, eje: number) {
    const n = this.d.nodos[nodo], D = n[2] ? 20 : 8, t = (this.reloj + nodo * 7.3) % (2 * D) - eje * D
    return { pasa: t >= 0 && t < D - 2.5, dura: D, falta: t < 0 ? 0 : D - t, ambar: t >= D - 2.5 && t < D - 1 }
  }

  ejeDe(nodo: number, calle: number) { return this.puntas[nodo].find(p => p.calle === calle)!.eje }

  paso(dt: number) {
    this.reloj += dt
    for (const c of this.carriles) for (let i = 0; i < c.autos.length; i++) {
      const a = c.autos[i], delante = c.autos[i - 1], fin = c.l.largo
      let libre = 1e3, cruza = true
      if (delante) libre = delante.s - delante.largo - a.s - 1.4
      else {
        a.va ??= c.sigue.length ? c.sigue[Math.floor(this.r() * c.sigue.length)] : null
        if (a.va && !this.puede(c, a.va)) { libre = fin - a.s - 0.4; cruza = false }
      }
      if (this.intruso) libre = Math.min(libre, this.hasta(a))
      const tope = (a.s < 0 && a.lento) || (a.va && a.va.calle !== c.calle && fin - a.s < 6 && this.dobla(c, a.va)) ? 4.6 : a.vmax
      const quiere = Math.min(tope, Math.sqrt(Math.max(0, libre) * 4.4))
      a.v = quiere > a.v ? Math.min(quiere, a.v + 2 * dt) : Math.max(quiere, a.v - 7 * dt)
      const avance = Math.min(a.v * dt, Math.max(0, libre))
      a.s += avance; a.rodado = (a.rodado + avance) % 1e3
      if (!delante && a.s >= fin - 0.05) {
        if (!a.va) { this.siembraAuto(a); i--; continue }
        if (!cruza) continue
        const va = a.va
        c.autos.shift()
        a.curva = curva(en(c.l, fin, this.p), en(va.l, 0, this.q))
        a.lento = this.dobla(c, va)
        a.s = a.s - fin - a.curva.largo
        a.carril = va; a.va = null
        va.autos.push(a)
        i--
      }
    }
    for (const g of this.gente) this.mueve(g, dt)
    // De vez en cuando alguien que ya se alejó vuelve cerca, sin saltos a la vista
    for (let k = 0; k < 3; k++) {
      const a = this.autos[Math.floor(this.r() * this.autos.length)]
      if (a && (a.s < -900 || Math.hypot(a.carril.cx - this.fx, a.carril.cy - this.fy) > this.radio * 1.2)) this.siembraAuto(a)
      const g = this.gente[Math.floor(this.r() * this.gente.length)]
      if (g && Math.hypot(g.x - this.fx, g.y - this.fy) > this.radio * 0.95) this.siembraPersona(g)
    }
  }
  /** Metros libres entre la punta de un auto y quien anda por la calle. */
  private hasta(a: Auto) {
    const { x, y, h: alto, cuerpo } = this.intruso!, c = a.carril
    if (a.s < -900 || Math.hypot(c.cx - x, c.cy - y) > c.l.largo / 2 + 45) return 1e3
    const { x: px, y: py, ux, uy, h } = this.pose(a, 0, this.p)
    let libre = 1e3
    if (Math.abs(h - alto) < 3 && Math.hypot(px - x, py - y) < 30) for (const [u, v, r] of cuerpo) {
      const f = (u - px) * ux + (v - py) * uy, l = Math.abs((v - py) * ux - (u - px) * uy)
      if (f > -1 && l < r + 1.15) libre = Math.min(libre, Math.max(0, f - r - 1.3))
    }
    return libre
  }
  /** Un auto en marcha está por pasarle enfrente. */
  private espera(g: Persona) {
    const i = this.intruso
    if (!i?.corre || Math.hypot(i.x - g.x, i.y - g.y) > 7) return false
    const ux = Math.cos(g.rumbo), uy = Math.sin(g.rumbo)
    return i.cuerpo.some(([x, y, r]) => { const dx = x - g.x, dy = y - g.y; return dx * ux + dy * uy > 0 && Math.hypot(dx, dy) < r + 1.6 })
  }
  /** Lugares de los carriles alrededor de un punto: x, y, rumbo y altura sobre el suelo. */
  lugares(x: number, y: number, radio: number) {
    const o: [number, number, number, number][] = []
    for (const c of this.carriles) if (Math.hypot(c.cx - x, c.cy - y) < radio + c.l.largo / 2) for (let s = 4; s < c.l.largo - 3; s += 6) {
      const p = en(c.l, s, this.p)
      if (Math.hypot(p.x - x, p.y - y) < radio) o.push([p.x, p.y, Math.atan2(p.uy, p.ux), this.altura(c, s)])
    }
    return o
  }
  private dobla(c: Carril, o: Carril) {
    en(c.l, c.l.largo, this.p); en(o.l, 0, this.q)
    return this.p.ux * this.q.ux + this.p.uy * this.q.uy < 0.8
  }
  private puede(c: Carril, va: Carril) {
    const ultimo = va.autos[va.autos.length - 1]
    if (ultimo && ultimo.s - ultimo.largo < 1.5) return false
    if (this.puntas[c.llega].length < 3) return true
    if (this.cruzando[va.calle * 2 + (this.d.calles[va.calle][0] === va.sale ? 0 : 1)] > 0) return false
    // Y a quien cruza su propia calle, aunque ya tenga el verde
    const tipo = this.d.nodos[c.llega][2]
    if (this.cruzando[c.calle * 2 + (c.alReves ? 0 : 1)]) return false
    if (tipo === 2) return true
    return c.l.largo < 10 || this.verde(c.llega, c.eje).pasa
  }

  private acera(calle: number, lado: number) { return this.aceras[calle * 2 + (lado > 0 ? 0 : 1)] ?? [] }
  /** Dónde se acaba la banqueta en la punta `o` de una calle, o nada si es lejos de la esquina. */
  private punta(calle: number, o: number, lado: number) {
    const ts = this.acera(calle, lado), c = this.d.calles[calle][5], t = ts[o > 0 ? 0 : ts.length - 1]
    if (!t) return null
    return o > 0 ? t.inicio - c[0] < 25 ? { t, s: t.inicio } : null : this.centros[calle].largo - c[1] - t.fin < 25 ? { t, s: t.fin } : null
  }
  /** Solo hay cruce donde la calle se corta antes de la esquina, y solo se cruza hacia donde hay banqueta. Con esto marca revisar-gente.mjs los cruces de `doblan`. */
  cruce(calle: number, o: number) {
    const c = this.d.calles[calle][5], s = o > 0 ? c[0] : this.centros[calle].largo - c[1]
    return c[o > 0 ? 0 : 1] > 0 && [1, -1].every(l => { const q = this.punta(calle, o, l); return q !== null && Math.abs(q.s - s) < 4 })
  }
  /** A cuánto de la guarnición se puede caminar, desde y hasta, en un punto de un tramo. */
  private franja({ perfil: p }: Tramo, s: number): [number, number] {
    let a = 0, b = p.length / 3 - 1
    s *= 10
    while (b - a > 1) { const m = a + b >> 1; if (p[m * 3] <= s) a = m; else b = m }
    const t = Math.min(1, Math.max(0, (s - p[a * 3]) / (p[b * 3] - p[a * 3] || 1))), v = (k: number) => (p[a * 3 + k] + (p[b * 3 + k] - p[a * 3 + k]) * t) / 100
    return [v(1), v(2)]
  }
  /** Altura de la banqueta bajo los pies: baja al arroyo donde la corta una bocacalle o una entrada. */
  private piso({ escalones: e }: Tramo, s: number, lateral: number) {
    let hondo = 0
    s *= 10
    for (let k = 0; k < e.length; k += 4) {
      const a = e[k] + (e[k + 2] - e[k]) * lateral, b = e[k + 1] + (e[k + 3] - e[k + 1]) * lateral
      hondo = Math.max(hondo, Math.min(1, (s - a) / 3 + 1, (b - s) / 3 + 1))
    }
    return .2 - .15 * hondo
  }

  /** Punto a `f` metros del eje. En los quiebres de la calle va a inglete: con la pura normal de cada tramo, por dentro de la vuelta se pisaría el arroyo. */
  private orilla(calle: number, lado: number, s: number, f: number, o: Pose) {
    const { p, d } = this.centros[calle], n = d.length
    f *= lado
    let i = 1
    while (i < n - 1 && d[i] < s) i++
    const dir = (k: number) => { const x = p[k * 2] - p[k * 2 - 2], y = p[k * 2 + 1] - p[k * 2 - 1], h = Math.hypot(x, y) || 1; return [x / h, y / h] }
    const [ux, uy] = dir(i), t = (s - d[i - 1]) / (d[i] - d[i - 1] || 1)
    // Cuánto se recorre cada punta del tramo a lo largo de él
    const corre = ([vx, vy]: number[]) => (ux * vy - uy * vx) / Math.max(.4, 1 + ux * vx + uy * vy) * f
    const a = i > 1 ? corre(dir(i - 1)) : 0, b = i < n - 1 ? corre(dir(i + 1)) : 0, m = (d[i] - d[i - 1]) * t + a + (b - a) * t
    o.x = p[i * 2 - 2] + ux * m + uy * f; o.y = p[i * 2 - 1] + uy * m - ux * f; o.ux = ux; o.uy = uy
    return o
  }
  /** Va en línea recta a otro punto: dobla la esquina o cruza la calle `cruza`. */
  private enlaza(g: Persona, calle: number, o: number, lado: number, cruza: boolean) {
    const { t, s } = this.punta(calle, o, lado)!, [lo, hi] = this.franja(t, s)
    g.tramo = t; g.fuera1 = lo + (hi - lo) * g.lateral; g.izq = g.der = 9
    const p = this.orilla(calle, lado, s, this.d.calles[calle][2] + g.fuera1, this.q)
    g.modo = 1; g.ax = g.x; g.ay = g.y; g.bx = p.x; g.by = p.y; g.s = 0
    g.largo = Math.hypot(g.bx - g.ax, g.by - g.ay)
    g.calle = calle; g.lado = lado; g.sentido = o
    g.pausa = cruza ? -1 : 0
    if (!cruza) return
    g.raya = this.raya(calle, o, g.ax, g.ay, g.bx, g.by, g.lateral)
  }
  /** Las rayas están 1.3 m antes de donde empieza la banqueta. */
  private raya(calle: number, o: number, ax: number, ay: number, bx: number, by: number, lateral: number) {
    const c = this.d.calles[calle], [x, y] = this.d.nodos[c[o > 0 ? 0 : 1]]
    return ((by - ay) * (x - ax) - (bx - ax) * (y - ay) > 0 ? 1 : -1) * (Math.min(1.3, c[5][o > 0 ? 0 : 1]) + lateral - 0.5)
  }
  private esquina(g: Persona, nodo: number, venia: number, cruzo: boolean) {
    // La esquina k queda entre la punta k (su izquierda) y la k+1 (su derecha)
    const ps = this.puntas[nodo], n = ps.length, i = ps.findIndex(p => p.calle === g.calle && (cruzo ? p.o === g.sentido : p.o === -g.sentido))
    if (i < 0) return this.siembraPersona(g)
    const derecha = g.lado === ps[i].o, k = derecha ? (i - 1 + n) % n : i
    const pasa = (p: Punta, de: number) => (this.d.doblan?.[p.calle * 2 + (p.o > 0 ? 0 : 1)] ?? 0) >> de + Math.round(g.lateral * 4) & 1
    const izq = ps[k], der = ps[(k + 1) % n], ancho = (p: Punta, lado: number) => this.punta(p.calle, p.o, lado) !== null
    g.nodo = nodo; g.esquina = venia
    if (this.r() < 0.45 || n === 1) {
      const p = this.r() < 0.5 && !cruzo ? izq : cruzo ? (derecha ? izq : der) : der
      // Al otro lado de la misma calle
      const lado = p === izq ? p.o : -p.o
      if (pasa(p, 5)) {
        if (p === ps[i]) return this.enlaza(g, p.calle, p.o, lado, true)
        // La otra calle se cruza desde su propia banqueta: primero se dobla la esquina
        if (pasa(izq, 0)) { this.enlaza(g, p.calle, p.o, -lado, false); g.luego = lado; return }
      }
    }
    // Se dobla la esquina sin bajar de la banqueta; si no se puede, media vuelta, y quien acaba de cruzar sigue por esa calle
    const salidas = pasa(izq, 0) ? ([[izq, -izq.o], [der, der.o]] as [Punta, number][]).filter(([p, l]) => ancho(p, l)) : [], nuevas = salidas.filter(([p]) => p.calle !== venia)
    const de = nuevas.length ? nuevas : salidas
    if (!de.length) { if (cruzo) { g.modo = 0; g.s = g.sentido > 0 ? g.tramo!.inicio : g.tramo!.fin } else g.sentido *= -1; return }
    const [p, lado] = de[Math.floor(this.r() * de.length)]
    this.enlaza(g, p.calle, p.o, lado, false)
  }

  private mueve(g: Persona, dt: number) {
    let avanza = this.intruso && this.espera(g) ? 0 : g.v * dt
    if (g.modo === 0) {
      const [a, b, medio] = this.d.calles[g.calle], tramo = g.tramo
      // Nadie cabe por aquí: espera lejos a que se mire otra zona
      if (!tramo) { g.x = 1e6; return }
      g.s += avanza * g.sentido
      const s = Math.min(tramo.fin, Math.max(tramo.inicio, g.s)), [lo, hi] = this.franja(tramo, s), calle = g.lado * g.sentido > 0
      g.fuera = lo + (hi - lo) * g.lateral
      this.orilla(g.calle, g.lado, s, medio + g.fuera, this.p)
      g.x = this.p.x; g.y = this.p.y; g.altura = this.piso(tramo, s, g.lateral)
      g.izq = (calle ? g.fuera - lo : hi - g.fuera) + .05; g.der = (calle ? hi - g.fuera : g.fuera - lo) + .05
      this.gira(g, this.p.ux * g.sentido, this.p.uy * g.sentido, dt)
      if (g.sentido > 0 ? g.s >= tramo.fin : g.s <= tramo.inicio) this.punta(g.calle, -g.sentido, g.lado)?.t === tramo ? this.esquina(g, g.sentido > 0 ? b : a, g.calle, false) : g.sentido *= -1
    } else if (g.modo === 1) {
      const cruza = g.pausa === -1 || g.cruza >= 0
      if (g.pausa === -1) {
        // Espera el alto de los autos y el tiempo suficiente para llegar; si el cruce no cabe en la fase, arranca con ella y los autos lo esperan
        const punta = this.puntas[g.nodo].find(p => p.calle === g.calle && p.o === g.sentido)!, k = g.calle * 2 + (g.sentido > 0 ? 0 : 1)
        const v = this.verde(g.nodo, 1 - punta.eje)
        if (this.puntas[g.nodo].length < 3 || (v.pasa && v.falta > Math.min(g.largo / g.v, v.dura * .7))) {
          g.pausa = 0; g.cruza = k
          this.cruzando[k]++
        } else avanza = 0
      }
      g.s += avanza
      const t = Math.min(1, g.s / (g.largo || 1))
      g.x = g.ax + (g.bx - g.ax) * t; g.y = g.ay + (g.by - g.ay) * t
      if (cruza) {
        const k = g.raya * Math.min(1, t * 6, (1 - t) * 6) / (g.largo || 1)
        g.x += (g.by - g.ay) * k; g.y -= (g.bx - g.ax) * k
      }
      g.altura = cruza ? .2 - .14 * Math.min(1, Math.max(0, Math.min(g.s - g.fuera, g.largo - g.fuera1 - g.s) / .3 + 1)) : .2
      this.gira(g, g.bx - g.ax, g.by - g.ay, dt)
      if (t >= 1) {
        const luego = g.luego
        this.suelta(g)
        g.fuera = g.fuera1
        if (luego) this.enlaza(g, g.calle, g.sentido, luego, true)
        else if (cruza) this.esquina(g, g.nodo, g.esquina, true)
        else {
          g.modo = 0
          g.s = g.sentido > 0 ? g.tramo!.inicio : g.tramo!.fin
        }
      }
    } else {
      if (g.pausa > 0) { g.pausa -= dt; avanza = 0 }
      g.s += avanza
      const t = Math.min(1, g.s / (g.largo || 1))
      g.x = g.ax + (g.bx - g.ax) * t; g.y = g.ay + (g.by - g.ay) * t
      g.altura = g.a * 2 >= this.d.puntos.length ? .02 : .2
      this.gira(g, g.bx - g.ax, g.by - g.ay, dt)
      if (t >= 1) {
        // Sigue más o menos derecho; a veces se detiene a mirar
        const antes = g.a, ux = g.bx - g.ax, uy = g.by - g.ay
        g.a = g.b
        let mejor = antes, valor = -9
        for (const v of this.vecinos[g.a]) {
          if (v === antes) continue
          const dx = this.puntos[v * 2] - g.bx, dy = this.puntos[v * 2 + 1] - g.by, k = (dx * ux + dy * uy) / (Math.hypot(dx, dy) * g.largo || 1) + this.r() * 0.9
          if (k > valor) { valor = k; mejor = v }
        }
        g.b = mejor; g.s = 0
        g.pausa = this.r() < 0.04 ? 3 + this.r() * 9 : 0
        this.tramoPlaza(g)
      }
    }
    const camina = avanza > 0
    g.anda += ((camina ? 1 : 0) - g.anda) * Math.min(1, dt * 6)
    g.fase += avanza * 4.1 / g.alto
  }
  private gira(g: Persona, ux: number, uy: number, dt: number) {
    let d = Math.atan2(uy, ux) - g.rumbo
    d = Math.atan2(Math.sin(d), Math.cos(d))
    g.rumbo += dt < 0.005 ? d : d * Math.min(1, dt * 7)
  }
  /** Altura de un carril sobre el suelo, en metros. */
  private altura(c: Carril, s: number) {
    const [, , , , , corte, , , h] = this.d.calles[c.calle]
    if (!h) return 0
    const d = c.alReves ? this.centros[c.calle].largo - corte[1] - s : corte[0] + s, u = Math.min(h.length - 1.001, Math.max(0, d / 10)), i = Math.floor(u)
    return (h[i] + (h[i + 1] - h[i]) * (u - i)) / 100
  }
  /** Posición del auto: promedia dos ejes para que gire y suba como un coche. */
  pose(a: Auto, atras: number, o: Pose) {
    const s = a.s - atras
    o.h = this.altura(a.carril, Math.max(0, s))
    if (a.curva && s < 0) return en(a.curva, a.curva.largo + s, o)
    if (s >= 0) a.curva &&= a.s - a.largo > 0 ? null : a.curva
    return en(a.carril.l, s, o)
  }
}
