import * as THREE from 'three'
import { Centro, superficie } from './centro'
import { Bulevar, type DatosBulevar } from './bulevar'
import { alturaPlana, azar, cargarBin, esquina, LADO, type Malla } from './datos'
import { arboleda, follaje, type Arbol } from './arboles'
import { Modelo } from './modelo'
import { materialMuro } from './modernos'
import type { DatosCentro } from './trafico'

/** Puente, rampa o paso a desnivel. Cada estación: x y y en decímetros, altura sobre el suelo en cm y rumbo en milésimas de radián. */
type Elevado = [medio: number, rojo: number, estaciones: number[], derecha: string, izquierda: string, cubierta: string, pilas: number[], rayas: number[], bloque: string]
export type DatosAvenidas = DatosCentro & DatosBulevar & {
  bloques: string[]; elevados: Elevado[]; peatonales: Peatonal[]; arboles: number[][]; palmas: number[][]; arbustos: number[][]; jardines: number[][]
  anuncios: number[][]; senales: number[][]; gasolineras: number[][]
}
type V = [number, number, number]
const lineal = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace)
const ASFALTO = lineal(0.128, 0.124, 0.122), LOSA = lineal(0.47, 0.465, 0.44), CONCRETO = new THREE.Color('#cbc7be'), MURO = new THREE.Color('#bcb6aa'), TRABE = new THREE.Color('#e4e2dc'), AMARILLO = new THREE.Color('#e3ae24'), BLANCO = new THREE.Color('#f1efe8'), CLARO = new THREE.Color('#d6d2c6'), MENTA = new THREE.Color('#a9c9a4'), ROJA = new THREE.Color('#a8505a'), VERDE = new THREE.Color('#4f8a68'), OSCURO = new THREE.Color('#6d6a64'), TURQUESA = new THREE.Color('#2a8fa0'), MORADA = new THREE.Color('#5b3f8c')

/** Caras sueltas con color propio. */
class Caras {
  pos: number[] = []; col: number[] = []
  cara(a: V, b: V, c: V, d: V, k: THREE.Color) {
    this.pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    for (let i = 0; i < 6; i++) this.col.push(k.r, k.g, k.b)
  }
  geometria() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeVertexNormals()
    return g
  }
}

type Suelo = (x: number, y: number) => number
function elevado(o: Caras, m: Modelo, [medio, rojo, est, der, izq, cubre, pilas, rayas]: Elevado, suelo: Suelo) {
  const n = est.length / 4, viga = rojo === 1 ? TRABE : CONCRETO, piso = rojo === 1 ? LOSA : ASFALTO
  const E = Array.from({ length: n }, (_, i) => ({ x: est[i * 4] / 10, y: est[i * 4 + 1] / 10, h: est[i * 4 + 2] / 100, a: est[i * 4 + 3] / 1000 }))
  /** Punto de la estación i a `f` metros a la derecha del eje. La orilla sigue el suelo hasta que la rampa despega. */
  const en = (i: number, f: number, sube: number, desdeSuelo = false): V => {
    const e = E[i], x = e.x + Math.sin(e.a) * f, y = e.y - Math.cos(e.a) * f, t = Math.min(1, Math.abs(e.h) / 1.5)
    const base = desdeSuelo ? suelo(x, y) : suelo(x, y) * (1 - t) + suelo(e.x, e.y) * t + e.h
    return [x, base + sube, -y]
  }
  const mezcla = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  let largo = 0
  for (let i = 0; i < n - 1; i++) {
    const j = i + 1, L = Math.hypot(E[j].x - E[i].x, E[j].y - E[i].y) || 0.01, R = medio, alto = Math.max(E[i].h, E[j].h), hondo = Math.min(E[i].h, E[j].h) < -0.02
    o.cara(en(i, R, 0.06), en(j, R, 0.06), en(j, -R, 0.06), en(i, -R, 0.06), piso)
    const raya = (f0: number, f1: number, k: THREE.Color) => o.cara(en(i, f1, 0.085), en(j, f1, 0.085), en(j, f0, 0.085), en(i, f0, 0.085), k)
    raya(-R + 0.28, -R + 0.42, AMARILLO); raya(R - 0.42, R - 0.28, BLANCO)
    for (const f of rayas) for (let d = Math.floor(largo / 9) * 9; d < largo + L; d += 9) {
      if (d + 3.2 <= largo) continue
      const t0 = Math.max(0, (d - largo) / L), t1 = Math.min(1, (d + 3.2 - largo) / L), P = (t: number, w: number) => mezcla(en(i, f + w, 0.085), en(j, f + w, 0.085), t)
      o.cara(P(t0, 0.08), P(t1, 0.08), P(t1, -0.08), P(t0, -0.08), BLANCO)
    }
    if (pilas.includes(i) && L > .3) {
      const junta = (f: number) => mezcla(en(i, f, .078), en(j, f, .078), .16 / L)
      o.cara(en(i, R, .078), junta(R), junta(-R), en(i, -R, .078), OSCURO)
    }
    largo += L
    const techada = cubre[i] === '1' && cubre[j] === '1'
    for (const [s, libres] of [[1, der], [-1, izq]] as const) {
      const abierto = libres[i] === '1' && libres[j] === '1', f = s * R, g = s * (R + 0.4)
      const cara = (a: V, b: V, c: V, d: V, k: THREE.Color) => s > 0 ? o.cara(a, b, c, d, k) : o.cara(b, a, d, c, k)
      if (hondo) {
        if (!abierto) continue
        // Muro de contención desde el fondo hasta la calle, con su parapeto
        cara(en(j, f, 0), en(i, f, 0), en(i, f, 0.1, true), en(j, f, 0.1, true), MURO)
        if (techada) continue
        cara(en(j, f, 0.1, true), en(i, f, 0.1, true), en(i, f, 0.95, true), en(j, f, 0.95, true), CONCRETO)
        cara(en(i, g, 0, true), en(j, g, 0, true), en(j, g, 0.95, true), en(i, g, 0.95, true), CONCRETO)
        cara(en(i, f, 0.95, true), en(i, g, 0.95, true), en(j, g, 0.95, true), en(j, f, 0.95, true), AMARILLO)
        continue
      }
      if (abierto && alto > 0.35) {
        // Barrera de concreto con zócalo inclinado y reflejantes.
        const pie = f - s * .18
        cara(en(j, pie, .06), en(i, pie, .06), en(i, f, .42), en(j, f, .42), MURO)
        cara(en(j, f, .42), en(i, f, .42), en(i, f, .9), en(j, f, .9), CONCRETO)
        if (L > 3) {
          const [x, y, z] = en(i, s * (R + .16), .9)
          m.caja(.24, .18, y, y + .13, x, z, s > 0 ? '#ede9d6' : '#f49823', E[i].a)
        }
        cara(en(i, f, 0.9), en(i, g, 0.9), en(j, g, 0.9), en(j, f, 0.9), AMARILLO)
      }
      // Arriba es trabe; cerca del suelo, muro de la rampa
      const lleno = Math.min(E[i].h, E[j].h) < 3.4, t = abierto && alto > 0.35 ? 0.9 : 0.06
      if (lleno) cara(en(i, g, -0.6, true), en(j, g, -0.6, true), en(j, g, t), en(i, g, t), rojo === 1 ? CONCRETO : MURO)
      else {
        const k = rojo > 1 ? (rojo === 2 ? [ROJA, VERDE] : [TURQUESA, MORADA])[pilas.filter(p => p <= i).length % 2] : viga
        // Patines salientes y alma remetida de la trabe.
        const alma = g - s * .16
        cara(en(i, g, -1.15), en(j, g, -1.15), en(j, g, -.94), en(i, g, -.94), k)
        cara(en(i, g, -.94), en(j, g, -.94), en(j, alma, -.82), en(i, alma, -.82), k)
        cara(en(i, alma, -.82), en(j, alma, -.82), en(j, alma, -.26), en(i, alma, -.26), k)
        cara(en(i, alma, -.26), en(j, alma, -.26), en(j, g, -.18), en(i, g, -.18), OSCURO)
        cara(en(i, g, -.18), en(j, g, -.18), en(j, g, 0), en(i, g, 0), k)
        cara(en(i, g, 0), en(j, g, 0), en(j, g, t), en(i, g, t), viga)
      }
      if (!abierto) cara(en(i, f, 0.06), en(i, g, 0.06), en(j, g, 0.06), en(j, f, 0.06), piso)
    }
    if (!hondo && Math.min(E[i].h, E[j].h) >= 3.4) o.cara(en(i, -R - 0.4, -1.15), en(j, -R - 0.4, -1.15), en(j, R + 0.4, -1.15), en(i, R + 0.4, -1.15), OSCURO)
    if (hondo && techada) o.cara(en(i, -R, -0.75, true), en(j, -R, -0.75, true), en(j, R, -0.75, true), en(i, R, -0.75, true), OSCURO)
    // Boca del paso: canto de la losa y parapeto de la calle de arriba
    if (hondo && (cubre[i] === '1') !== (cubre[j] === '1')) {
      const k = cubre[i] === '1' ? i : j
      // Los túneles largos tienen boca de arco
      let tapados = 0
      for (let q = k; cubre[q] === '1'; q += cubre[i] === '1' ? -1 : 1) tapados++
      if (tapados > 5) {
        const arco = (t: number) => E[k].h + 2.4 + Math.sin(t * Math.PI) ** 0.75 * (Math.abs(E[k].h) - 3.5), w = R - 0.3
        const punto = (t: number, h: number): V => { const p = en(k, -Math.cos(t * Math.PI) * w, 0, true); return [p[0], p[1] + h, p[2]] }
        for (let q = 0; q < 14; q++) {
          const a = q / 14, b = (q + 1) / 14
          o.cara(punto(a, arco(a)), punto(b, arco(b)), punto(b, 0), punto(a, 0), CLARO)
          o.cara(punto(a, arco(a)), punto(b, arco(b)), punto(b, Math.min(0, arco(b) + 0.35)), punto(a, Math.min(0, arco(a) + 0.35)), MENTA)
        }
        for (const s of [-1, 1]) o.cara(en(k, s * w, 0), en(k, s * R, 0), en(k, s * R, 0, true), en(k, s * w, 0, true), CLARO)
      }
      o.cara(en(k, -R, -0.75, true), en(k, R, -0.75, true), en(k, R, 0.95, true), en(k, -R, 0.95, true), CONCRETO)
      o.cara(en(k, -R, 0.75, true), en(k, R, 0.75, true), en(k, R, 1.05, true), en(k, -R, 1.05, true), AMARILLO)
    }
    // Donde la rampa llega a su punto más alto y sigue sobre pilas, estribo
    if (!hondo && (E[i].h < 3.4) !== (E[j].h < 3.4)) { const k = E[i].h < 3.4 ? j : i; o.cara(en(k, -R - 0.4, -0.6, true), en(k, R + 0.4, -0.6, true), en(k, R + 0.4, -1), en(k, -R - 0.4, -1), CONCRETO) }
  }
  for (const i of pilas) {
    const e = E[i], b = suelo(e.x, e.y), y = b + e.h - 1.1, z = -e.y, giro = e.a - Math.PI / 2
    m.caja(3.7, 2.7, b - .6, b + .38, e.x, z, '#aca99f', giro)
    for (const lado of [-1, 1]) {
      const d = lado * Math.min(medio * .52, rojo === 1 ? 1.3 : 3.5)
      m.caja(.88, 1.4, y - .12, y + .15, e.x + Math.cos(giro) * d, z - Math.sin(giro) * d, '#45464b', giro)
    }
    if (rojo === 1) {
      const c = b + (y - b) * 0.45, W = 2.1
      m.caja(3.2, 1.8, b - 1, c, e.x, z, '#c9c5bc', giro)
      for (const s of [-1, 1]) m.add(new THREE.BoxGeometry(0.75, y - c, 1).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, s * 0.28, 0, 0, 0)).translate(s * 1.05, 0, 0), '#7a1f2b', e.x, (c + y) / 2, z, giro)
      m.caja(W * 2, 1.1, y - 0.55, y, e.x, z, '#7a1f2b', giro)
    } else {
      const w = Math.min(medio * 1.7, 9)
      m.caja(2.6, 1.7, b - 1, y - 0.9, e.x, z, '#c4bfb4', giro).caja(w, 1.9, y - 1, y, e.x, z, '#cfcbc1', giro)
    }
  }
}

/** Puente peatonal: eje del pasillo y columnas en decímetros, y por cada punta los tramos por los que se baja.
 * clase: 0 descanso, 1 escalera, 2 rampa. Las alturas van de 100 en el pasillo a 0 en el suelo; el ancho, en cm. */
type Tramo = [clase: number, x0: number, y0: number, x1: number, y1: number, t0: number, t1: number, ancho: number]
type Peatonal = { eje: number[]; pilas: number[]; bajadas: Tramo[][] }
const FIERRO = '#7b8b86', PISO = '#d9d4c8', FRANJA = '#b9b3a6'
function peatonal(m: Modelo, { eje, pilas, bajadas }: Peatonal, suelo: Suelo) {
  const [ax, ay, bx, by] = eje.map(v => v / 10), L = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), ux = Math.cos(a), uy = Math.sin(a)
  let Y = -Infinity
  for (let k = 0; k <= 10; k++) Y = Math.max(Y, suelo(ax + (bx - ax) * k / 10, ay + (by - ay) * k / 10) + 6.3)
  /** Barra entre dos puntos, `lado` metros a la izquierda de quien va del primero al segundo; el alto se mide desde la línea. */
  const barra = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, lado: number, ancho: number, abajo: number, arriba: number, color: string, mas = 0) => {
    const d = Math.hypot(x1 - x0, y1 - y0), r = Math.atan2(y1 - y0, x1 - x0), k = Math.atan2(z1 - z0, d), h = (arriba - abajo) * Math.cos(k)
    m.add(new THREE.BoxGeometry(Math.hypot(d, z1 - z0) + mas, h, ancho).rotateZ(k), color, (x0 + x1) / 2 - Math.sin(r) * lado, (z0 + z1) / 2 + (abajo + arriba) / 2, -(y0 + y1) / 2 - Math.cos(r) * lado, r)
  }
  const barandal = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, lado = 0) => {
    const d = Math.hypot(x1 - x0, y1 - y0), r = Math.atan2(y1 - y0, x1 - x0), n = Math.max(1, Math.round(d / 1.5))
    for (const h of [.42, .76]) barra(x0, y0, z0, x1, y1, z1, lado, .04, h, h + .06, FIERRO)
    barra(x0, y0, z0, x1, y1, z1, lado, .07, 1.06, 1.13, FIERRO, .06)
    for (let k = 0; k <= n; k++) { const t = k / n, z = z0 + (z1 - z0) * t; m.caja(.05, .05, z - .1, z + 1.08, x0 + (x1 - x0) * t - Math.sin(r) * lado, -(y0 + (y1 - y0) * t) - Math.cos(r) * lado, FIERRO, r) }
  }
  const columna = (x: number, y: number, z: number, w: number, giro: number) => m.caja(w, w, suelo(x, y) - .8, z, x, -y, PISO, giro).caja(w + .5, w + .5, suelo(x, y) - .8, suelo(x, y) + .26, x, -y, FRANJA, giro)
  // Pasillo: losa, dos trabes, barandal y aros
  // La losa llega al centro de cada descanso, medio centímetro arriba, para que no quede hueco donde el puente llega sesgado
  barra(ax, ay, Y, bx, by, Y, 0, 2.4, -.3, .005, PISO)
  /** Dónde empieza el barandal del pasillo en su costado `lado`, medido desde el centro del descanso: al salir de él y de la boca de la escalera. */
  const sale = (punta: number, lado: number) => {
    const [, p, q, e, f] = bajadas[punta][0], g = Math.atan2(f - q, e - p) - a - (punta ? Math.PI : 0), c = Math.cos(g), s = Math.sin(g), l = punta ? -lado : lado
    const hasta = (v: number, o: number, m: number) => Math.abs(v) < 1e-3 ? 9 : (m - Math.sign(v) * o) / Math.abs(v)
    const frente = hasta(c, l * s, 1.2), costado = hasta(-s, l * c, 1.2)
    return c > 0 && frente < costado ? Math.min(3, Math.max(frente, hasta(-s, l * c, 1.1))) : Math.min(frente, costado)
  }
  for (const s of [-1, 1]) {
    const d0 = sale(0, s * 1.16), d1 = sale(1, s * 1.16)
    barra(ax, ay, Y, bx, by, Y, s * .9, .28, -.95, -.3, FIERRO, -1.2)
    barandal(ax + ux * d0, ay + uy * d0, Y, bx - ux * d1, by - uy * d1, Y, s * 1.16)
  }
  const x0 = ax + ux * 1.2, y0 = ay + uy * 1.2, x1 = bx - ux * 1.2, y1 = by - uy * 1.2
  for (let n = Math.round((L - 2.4) / 3), k = 0; k <= n; k++) m.add(new THREE.TorusGeometry(1.18, .045, 4, 8, Math.PI).scale(1, 2.1, 1).rotateY(Math.PI / 2), FIERRO, x0 + (x1 - x0) * k / n, Y, -(y0 + (y1 - y0) * k / n), a)
  for (let k = 0; k < pilas.length; k += 2) { const x = pilas[k] / 10, y = pilas[k + 1] / 10; columna(x, y, Y - 1.2, .7, a); m.caja(.7, 2.3, Y - 1.25, Y - .9, x, -y, PISO, a) }
  for (const [punta, tramos] of bajadas.entries()) {
    const pie = tramos[tramos.length - 1], H = Y - suelo(pie[3] / 10, pie[4] / 10) - .12, doble = tramos[2][7] > 250
    tramos.forEach(([clase, ...v], i) => {
      const [x0, y0, x1, y1] = v.map(k => k / 10), z0 = Y - H * (1 - v[4] / 100), z1 = Y - H * (1 - v[5] / 100), w = v[6] / 100, d = Math.hypot(x1 - x0, y1 - y0), r = Math.atan2(y1 - y0, x1 - x0), c = Math.cos(r), s = Math.sin(r), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
      if (clase === 0) {
        m.caja(d, w, z0 - .22, z0, cx, -cy, PISO, r)
        columna(cx, cy, z0 - .22, i ? .4 : .7, r)
        // Barandal en los costados que no dan a otro tramo. El pasillo llega a veces sesgado: su ancho queda libre donde caiga
        const lados: [number, number, number, number, number, number][] = [[x0, y0, x1, y1, w / 2, 1], [x0, y0, x1, y1, -w / 2, 1]], cruza = (x: number, y: number) => [x + s * w / 2, y - c * w / 2, x - s * w / 2, y + c * w / 2] as const
        if (!i) lados.push([...cruza(x0, y0), 0, 1]); else if (doble) lados.push([...cruza(x1, y1), 0, 1])
        for (const [p, q, e, f, l] of lados) {
          const g = Math.atan2(f - q, e - p), lado = l - Math.sign(l) * .04, k = punta ? -1 : 1, N = 24
          const en = (t: number) => [p + (e - p) * t, q + (f - q) * t] as const
          const libre = (t: number) => { const [x, y] = en(t), dx = x - Math.sin(g) * lado - cx, dy = y + Math.cos(g) * lado - cy; return !i && (dx * ux + dy * uy) * k > .1 && Math.abs(dy * ux - dx * uy) < 1.12 }
          for (let n = 0, de = 0; n <= N; n++) {
            if (n < N && !libre((n + .5) / N)) continue
            if (n - de > 2) { const [x0, y0] = en(de / N), [x1, y1] = en(n / N); barandal(x0, y0, z0, x1, y1, z0, lado) }
            de = n + 1
          }
        }
        return
      }
      if (clase === 1) for (let n = Math.round(d / .3), k = 0; k < n; k++) {
        const z = z0 + (z1 - z0) * (k + 1) / n, t = (k + .5) / n
        m.caja(d / n + .02, w - .1, z - .2, z, x0 + (x1 - x0) * t, -(y0 + (y1 - y0) * t), PISO, r)
      }
      else {
        barra(x0, y0, z0, x1, y1, z1, 0, w - .1, -.2, 0, PISO)
        for (let n = Math.ceil(d / 9), k = 1; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n, z = z0 + (z1 - z0) * k / n - .2; if (z - suelo(x, y) > .7) columna(x, y, z, .35, r) }
      }
      for (const l of [-1, 1]) { barra(x0, y0, z0, x1, y1, z1, l * (w / 2 - .04), .08, -.42, .06, FIERRO); barandal(x0, y0, z0, x1, y1, z1, l * (w / 2 - .05)) }
    })
  }
}

function anuncio(m: Modelo, [x, y, a, s]: number[], suelo: Suelo) {
  const b = suelo(x, y), z = -y, C = [['#c5302b', '#f4efe4'], ['#1f5fa8', '#f2c230'], ['#f3efe6', '#3c8f5a'], ['#5b3a86', '#f2efe8'], ['#e58a2a', '#23262b'], ['#24303c', '#5cc3cf']][s % 6], h = 11 + s % 4
  m.prisma(0.42, 8, b - 1, b + h, x, z, '#8e9396').caja(0.7, 9.6, b + h - 0.4, b + h + 4.2, x, z, '#54595c', a)
  const dx = Math.cos(a) * 0.4, dz = -Math.sin(a) * 0.4, ux = Math.sin(a), uz = Math.cos(a)
  for (const k of [-1, 1]) {
    m.caja(0.06, 9.4, b + h - 0.3, b + h + 4.1, x + dx * k, z + dz * k, C[0], a)
    m.caja(0.08, 3 + s % 3, b + h + 0.5, b + h + 3.4, x + dx * k * 1.06 + ux * 2.2, z + dz * k * 1.06 + uz * 2.2, C[1], a).caja(0.08, 3.4, b + h + 2.4, b + h + 3, x + dx * k * 1.06 - ux * 2.2, z + dz * k * 1.06 - uz * 2.2, C[1], a)
  }
}
/** Señal en bandera. El nombre del anillo evita inventar destinos o salidas. */
function rotulo() {
  const canvas = document.createElement('canvas')
  canvas.width = 512; canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#146344'; ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = ctx.fillStyle = '#f8f6e9'
  ctx.lineWidth = 6
  ctx.beginPath(); ctx.roundRect(9, 9, 494, 238, 16); ctx.stroke()
  ctx.font = 'bold 60px sans-serif'; ctx.textAlign = 'center'
  ctx.fillText('PERIFÉRICO', 256, 92, 448)
  ctx.font = 'bold 36px sans-serif'
  ctx.fillText('PASEO DE LA REPÚBLICA', 256, 145, 450)
  ctx.lineWidth = 13
  for (const x of [150, 362]) {
    ctx.beginPath()
    ctx.moveTo(x, 222); ctx.lineTo(x, 174)
    ctx.moveTo(x - 22, 199); ctx.lineTo(x, 174); ctx.lineTo(x + 22, 199); ctx.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .24 })
}
function senal(m: Modelo, [x, y, a]: number[], suelo: Suelo, grupo: THREE.Group, material: THREE.Material) {
  const b = suelo(x, y), z = -y, ix = -Math.sin(a), iz = -Math.cos(a)
  m.prisma(.17, 8, b - .5, b + 7.6, x, z, '#a7acad').caja(.16, 5.6, b + 7, b + 7.2, x + ix * 2.8, z + iz * 2.8, '#a7acad', a)
  const cx = x + ix * 3.4, cz = z + iz * 3.4
  m.caja(.1, 4.6, b + 5.4, b + 7.5, cx - Math.cos(a) * .16, cz + Math.sin(a) * .16, '#888f8c', a)
  const placa = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.1), material)
  placa.rotation.y = a - Math.PI / 2
  placa.position.set(cx - Math.cos(a) * .225, b + 6.45, cz + Math.sin(a) * .225)
  grupo.add(placa)
}
function gasolinera(m: Modelo, [x, y, a]: number[], suelo: Suelo, i: number) {
  const b = suelo(x, y), P = (u: number, v: number): [number, number] => [x + Math.cos(a) * u - Math.sin(a) * v, -(y + Math.sin(a) * u + Math.cos(a) * v)], K = ['#1f7d4c', '#c5302b', '#e0a51f'][i % 3]
  m.caja(20, 13, b - 1, b + 0.12, ...P(0, 0), '#b9b5ac', a).caja(16, 9.5, b + 5, b + 5.8, ...P(0, 0), '#f3f2ee', a).caja(16.2, 9.7, b + 5.2, b + 5.6, ...P(0, 0), K, a).caja(15.4, 9, b + 4.96, b + 5, ...P(0, 0), '#ffffff', a)
  for (const u of [-5, 5]) {
    m.caja(4.4, 1.2, b, b + 0.3, ...P(u, 0), '#d9d5cb', a).caja(0.5, 0.5, b, b + 5, ...P(u, 0), '#e9e8e4', a)
    for (const d of [-1.3, 1.3]) m.caja(0.9, 0.6, b + 0.3, b + 2.1, ...P(u + d, 0), '#f1f0ec', a).caja(0.95, 0.65, b + 1.5, b + 1.9, ...P(u + d, 0), K, a)
  }
  m.caja(0.3, 1.8, b, b + 7.5, ...P(9.5, -5.4), '#f1f0ec', a).caja(0.36, 1.9, b + 5.6, b + 7.4, ...P(9.5, -5.4), K, a)
}

/** Flores sueltas sobre una mata de un metro: discos de cinco pétalos que miran hacia fuera. El color lo pone cada instancia. */
function ramo() {
  const pos: number[] = [], color: number[] = [], c = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4, sube = 0.15 + 0.83 * ((i * 0.618) % 1), R = Math.sqrt(1 - sube * sube), r = 0.05 + (i % 4) * 0.009, tono = i % 3 ? 1 : 0.8
    c.set(Math.cos(a) * R, sube, Math.sin(a) * R)
    t.crossVectors(Y, c).normalize(); b.crossVectors(c, t)
    // Tres pétalos abiertos, como la bugambilia
    for (let k = 0; k < 3; k++) for (const [g, l, h] of [[0, 0, 0], [-0.62, 1, 0.3], [0.62, 1, 0.3]]) {
      const w = i + k * Math.PI * 2 / 3 + g
      pos.push(...c.toArray().map((v, j) => v * (0.55 + h * r) + (t.getComponent(j) * Math.cos(w) + b.getComponent(j) * Math.sin(w)) * l * r + (j === 1 ? 0.42 : 0)))
      color.push(tono, tono, tono)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  return g
}

/** García de León, Ventura Puente, Enrique Ramírez y el Periférico: superficies por bloque, puentes, plantas y tráfico. */
export class Avenidas {
  grupo = new THREE.Group()
  vida: Centro
  bulevar: Bulevar
  private hechos = new Map<string, THREE.Group | null>()
  private bloques: Set<string>
  private muro = materialMuro(2.4)
  private rotulo = rotulo()
  private planta = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
  private flores: THREE.BufferGeometry
  constructor(private relieve: Malla, private d: DatosAvenidas, private hojas: THREE.Material, movil: boolean, private cambio: () => void) {
    this.bloques = new Set(d.bloques)
    this.vida = new Centro(relieve, d, null, { movil, rapidez: 1.45, gente: 0.45 })
    this.flores = ramo()
    this.bulevar = new Bulevar(relieve, d, hojas, cambio)
    this.grupo.add(this.vida.grupo, this.bulevar.grupo)
  }
  private suelo: Suelo = (x, y) => alturaPlana(this.relieve, x, y)

  noche(v: number) { this.vida.alumbra(v); this.bulevar.alumbra(v); this.muro.emissiveIntensity = v * 0.16 }

  /** Dibuja los bloques que la ciudad ya tiene en detalle y suelta los demás. */
  sigue(cerca: ReadonlyMap<string, unknown>) {
    for (const [k, g] of this.hechos) if (!cerca.has(k) && g) {
      this.grupo.remove(g)
      g.traverse(o => {
        if (o instanceof THREE.InstancedMesh) o.dispose()
        else if (o instanceof THREE.Mesh) o.geometry.dispose()
      })
      this.hechos.delete(k)
    }
    for (const k of cerca.keys()) if (this.bloques.has(k) && !this.hechos.has(k)) {
      this.hechos.set(k, null)
      cargarBin(`vias/${k}.bin`).then(b => {
        const g = superficie(b, esquina(k) as [number, number], this.d.escala, this.suelo, this.vida.pavimento)
        this.obra(k, g)
        this.hechos.set(k, g)
        this.grupo.add(g)
        this.cambio()
      }).catch(e => console.warn('Sin la avenida del bloque', k, e))
    }
  }

  private obra(k: string, g: THREE.Group) {
    const [ox, oy] = esquina(k), aqui = (v: ArrayLike<number | string>) => +v[0] >= ox && +v[0] < ox + LADO && +v[1] >= oy && +v[1] < oy + LADO, d = this.d, s = this.suelo
    const caras = new Caras(), m = new Modelo()
    for (const e of d.elevados) if (e[8] === k) elevado(caras, m, e, s)
    for (const p of d.peatonales) if (aqui([p.eje[0] / 10, p.eje[1] / 10])) peatonal(m, p, s)
    d.anuncios.filter(aqui).forEach(a => anuncio(m, a, s))
    d.senales.filter(aqui).forEach(a => senal(m, a, s, g, this.rotulo))
    d.gasolineras.forEach((a, i) => aqui(a) && gasolinera(m, a, s, i))
    if (caras.pos.length) m.piezas.push(caras.geometria())
    if (m.piezas.length) g.add(m.malla(this.muro, 0, 0, 0))
    const r = azar(ox * 3 + oy), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
    const planta = (lista: number[][], mas: (alto: number) => Partial<Arbol>) => g.add(arboleda(this.hojas, lista.filter(aqui).map(([x, y, h]) => ({ x, y: s(x, y) + 0.1, z: -y, alto: h, ancho: 0.9 + r() * 0.25, color: follaje(r, r() < 0.05), brillo: 0.22, ...mas(h) }))))
    planta(d.arboles, () => ({}))
    planta(d.palmas, () => ({ especie: 'palma', color: c.clone().setHSL(0.2 + r() * 0.05, 0.36, 0.2 + r() * 0.05) }))
    // Bugambilias y arriates: la mata es del vivero y las flores van aparte
    const florea = (lista: number[][], talla: (h: number) => number, tono: (h: number) => string) => {
      const de = lista.filter(aqui)
      if (!de.length) return
      planta(de, h => ({ especie: 'seto', alto: talla(h), ancho: 1.05, color: new THREE.Color().setHSL(0.25 + r() * 0.05, 0.4 + r() * 0.12, 0.19 + r() * 0.06) }))
      const t = new THREE.InstancedMesh(this.flores, this.planta, de.length)
      de.forEach(([x, y, h], i) => {
        const e = talla(h)
        t.setMatrixAt(i, M.compose(new THREE.Vector3(x, s(x, y) + 0.1, -y), Q.setFromAxisAngle(Y, r() * 6.3), new THREE.Vector3(e, e, e)))
        t.setColorAt(i, c.set(tono(h)).offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.08))
      })
      t.receiveShadow = true
      t.computeBoundingSphere()
      g.add(t)
    }
    florea(d.arbustos, h => h / 4.4, () => '#c22d74')
    florea(d.jardines, h => 0.62 + h * 0.05, h => ['#c9446f', '#d9803f', '#e0c24a', '#c9446f'][h])
  }
}
