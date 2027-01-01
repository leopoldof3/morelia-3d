import { conTextura } from './textura'
import * as THREE from 'three'
import { azar, type Malla, altura } from './datos'
import { Cristales, materialVidrio, Uso } from './cristal'
import { Modelo } from './modelo'
import type { Arbol } from './arboles'
import { palma } from './oriente'
import { yergue } from './esculturas'
import { lados, Lienzo, type Punto, type Suelo } from './palacios'

/** Volumen de una plaza: alto, anillos y, por lado, 0 oculto, 1 entre azoteas o 2 fachada. Sale de pipeline/plazas.py. */
export type Sitios = Record<string, [alto: number, anillos: number[][], lados: string][]>
/** Patios y banquetas de las plazas: x, y y tipo (0 árbol en jardinera, 1 sombrilla, 2 palmera). */
export type Jardines = [x: number, y: number, tipo: number][]
const VIDRIO = '#7d99a6', OSCURO = '#4f6772', BLANCO = '#efece5', CONCRETO = '#cdc8be', GRIS = '#a9adad'

/** Obra moderna en dos mallas: muros y vidrio. */
class Moderna {
  muro = new Modelo(); vidrio: Cristales
  rotulos: THREE.Mesh[] = []
  constructor(suelo: Suelo) { this.vidrio = new Cristales(suelo) }
  frente([p, q]: [Punto, Punto], alto = 0) { return { m: new Lienzo(this.muro, p, q, alto), v: new Lienzo(this.vidrio, p, q, alto) } }
  losa(anillos: Punto[][], y: number, color: string, vidrio = false) {
    const s = new THREE.Shape(anillos[0].map(p => new THREE.Vector2(...p)))
    s.holes.push(...anillos.slice(1).map(r => new THREE.Path(r.map(p => new THREE.Vector2(...p)))))
    ;(vidrio ? this.vidrio : this.muro).add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), color, 0, y, 0)
  }
}
const pares = (r: number[]) => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]] as Punto)
const dentro = (r: Punto[], x: number, y: number) => {
  let si = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) si = !si
  return si
}

type Cuerpo = { alto: number; anillos: Punto[][]; marcas: string[][] }
/** Abre los contornos de una plaza y corta las puntas de menos de 25°: un muro que se va adelgazando hasta cerrar en aguja no tiene azotea y su pretil se cruza con el del otro lado. */
function sanea(piezas: Sitios[string]): Cuerpo[] {
  const cuerpos = piezas.map(([alto, crudos, marcas]) => { let k = 0; const anillos = crudos.map(pares); return { alto, anillos, marcas: anillos.map(a => [...marcas.slice(k, k += a.length)]) } })
  for (const cuerpo of cuerpos) cuerpo.anillos.forEach((a, n) => {
    for (let i = 0; i < a.length; i++) {
      const T = a[i], A = a[(i + a.length - 1) % a.length], B = a[(i + 1) % a.length], [la, lb] = [A, B].map(p => Math.hypot(p[0] - T[0], p[1] - T[1]))
      const cos = ((A[0] - T[0]) * (B[0] - T[0]) + (A[1] - T[1]) * (B[1] - T[1])) / (la * lb || 1)
      if (cos < .906) continue
      // La punta se recorta por el lado largo hasta donde acaba el corto
      const [L, l, corto] = la > lb ? [A, la, lb] : [B, lb, la], t = corto * cos / l, P: Punto = [T[0] + (L[0] - T[0]) * t, T[1] + (L[1] - T[1]) * t]
      a[i] = P
      // El vecino más bajo no dibujaba ese muro: ahí vuelve a quedar a la vista
      for (const o of cuerpos) o.anillos.forEach((b, m) => {
        for (let j = 0; j < b.length; j++) {
          const U = b[j], V = b[(j + 1) % b.length], L = Math.hypot(V[0] - U[0], V[1] - U[1]) || 1
          const [[s0, f0], [s1, f1]] = [T, P].map(p => [((p[0] - U[0]) * (V[0] - U[0]) + (p[1] - U[1]) * (V[1] - U[1])) / L, ((p[0] - U[0]) * (V[1] - U[1]) - (p[1] - U[1]) * (V[0] - U[0])) / L])
          if (o === cuerpo || o.marcas[m][j] !== '0' || Math.max(Math.abs(f0), Math.abs(f1)) > .15 || Math.min(s0, s1) < -.15 || Math.max(s0, s1) > L + .15) continue
          const cortes = [0, ...[s0, s1].sort((x, y) => x - y).filter(s => s > .2 && s < L - .2)], medio = (s0 + s1) / 2
          b.splice(j, 1, ...cortes.map(s => [U[0] + (V[0] - U[0]) * s / L, U[1] + (V[1] - U[1]) * s / L] as Punto))
          o.marcas[m].splice(j, 1, ...cortes.map((s, k) => medio > s && medio < (cortes[k + 1] ?? L) ? '2' : '0'))
          j += cortes.length - 1
        }
      })
    }
  })
  return cuerpos
}

/** Cuánto se alarga cada punta de un lado por metro que sale del paño, para que empalme a inglete con el de junto. */
type Ingletes = [number, number]
const inglete = (a: Punto, b: Punto, c: Punto) => {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]]
  // En las puntas muy agudas se corta antes, o el pretil acabaría en aguja
  return THREE.MathUtils.clamp(Math.tan(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / 2), -1.5, 1.5)
}
/** Bloque a todo lo largo de un lado, con sus puntas a inglete. */
function corrido(m: Lienzo, [t0, t1]: Ingletes, y0: number, y1: number, f0: number, f1: number, color: string) {
  const L = m.largo, g = new THREE.BoxGeometry(L, y1 - y0, f1 - f0).toNonIndexed(), p = g.attributes.position, f = (f0 + f1) / 2
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setX(i, x + (x < 0 ? -t0 : t1) * (p.getZ(i) + f)) }
  g.computeVertexNormals()
  return m.pon(g, color, L / 2, (y0 + y1) / 2, f)
}

/** Paño liso de una tienda grande, según fotos: color, si lleva aparador abajo y cuánto sube sobre la azotea. */
type Pano = { color: string; bajo?: boolean; sube?: number; damero?: string }
type Estilo = { paneles: string[]; zocalo: string; corona: string; techo: string; techos?: Record<number, string>; omite?: number[]; entre?: string; vidrio: number; modulo: number; arcos?: boolean; pano?: (x: number, y: number, alto: number) => Pano | undefined }
function panoLiso(m: Lienzo, v: Lienzo, p: Pano, L: number, t: Ingletes, y0: number, piso: number, y1: number, r: () => number) {
  const top = y1 + (p.sube ?? 0), bajo = p.bajo ? piso + 4.6 : y0
  if (p.bajo) {
    v.bloque(0, L, y0, bajo, -0.4, -0.2, OSCURO)
    for (let a = 0; a <= L; a += 6) m.bloque(a - 0.35, a + 0.35, y0, bajo, -0.4, 0.05, '#cfc8bd')
  }
  // La corona ya forra el último tramo: encimados, sus caras de atrás parpadean
  corrido(m, t, bajo, y1 - 1.1, -0.4, 0.05, p.color)
  if (p.sube) corrido(m, t, y1, top, -0.4, 0.05, p.color)
  if (p.sube) m.bloque(0, L, y1 - 1, top, -1.4, -0.4, p.color)
  const n = Math.max(1, Math.round(L / 2.6)), w = L / n
  if (p.damero) {
    for (let y = bajo; y < top - 0.8; y += 1.3) for (let k = 0; k < n; k++) if (r() < 0.32) m.bloque(k * w, (k + 1) * w, y, y + 1.25, 0.05, 0.09, p.damero)
  } else for (let y = bajo + 3.2; y < top - 1; y += 3.2) corrido(m, t, y, y + 0.09, 0.05, 0.08, '#9d968b')
}
/** Local de Altozano: pilastras de piedra ocre con basa oscura, toldo y ventanas de arco en la planta alta. */
function localConArco(m: Lienzo, v: Lienzo, x0: number, x1: number, y0: number, piso: number, y1: number, j: number, e: Estilo, ultimo: boolean) {
  const alto = Math.min(y1 - 1, piso + 10), c = (x0 + x1) / 2, PIEDRA = '#c79b6e', NEGRA = '#4b4642', arriba = alto - piso > 7.5 && j % 2 === 0
  const pega = (l: Lienzo, a0: number, a1: number, h0: number, h1: number, f0: number, f1: number, color: string) => {
    // Sin la cara de atrás, y sin la de abajo si toca el piso: nunca se ven
    const g = new THREE.BoxGeometry(a1 - a0, h1 - h0, f1 - f0), caras = [...g.index!.array]
    g.setIndex([...caras.slice(0, 18), ...h0 > y0 ? caras.slice(18, 24) : [], ...caras.slice(24, 30)])
    l.pon(g, color, (a0 + a1) / 2, (h0 + h1) / 2, (f0 + f1) / 2)
  }
  pega(m, x0, x1, piso + 4.4, y1 - 1, -0.4, 0, arriba ? PIEDRA : e.paneles[j % e.paneles.length])
  pega(v, x0 + 0.6, x1 - 0.6, y0, piso + 4.4, -0.4, -0.1, OSCURO)
  pega(m, x0 + 0.8, x1 - 0.8, piso + 3.1, piso + 3.4, 0, 1.3, ['#6f2f2a', '#2f4a4c', '#8a7a5c'][j % 3]); pega(m, x0, x1, piso + 4.3, piso + 4.75, 0, 0.25, e.corona)
  // Cada pilastra se comparte con el local de junto
  for (const a of ultimo ? [x0, x1] : [x0]) { pega(m, a - 0.7, a + 0.7, y0, alto - 0.7, -0.1, 0.5, PIEDRA); pega(m, a - 0.8, a + 0.8, y0, piso + 1.3, -0.1, 0.6, NEGRA); pega(m, a - 0.8, a + 0.8, alto - 0.8, alto, -0.1, 0.62, NEGRA) }
  if (arriba) {
    const s = new THREE.Shape(), r = Math.min(2.1, (x1 - x0) / 2 - 1.2)
    s.moveTo(-r, 0).lineTo(-r, 1.4).absarc(0, 1.4, r, Math.PI, 0, true).lineTo(r, 0).closePath()
    v.pon(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 5 }), OSCURO, c, piso + 5.2, 0)
    m.pon(new THREE.TorusGeometry(r + 0.15, 0.2, 3, 9, Math.PI), '#d8c4a4', c, piso + 6.6, 0.12)
  }
}
type P3 = [x: number, alto: number, norte: number]
/** Lona tensada entre cuatro puntas, con las orillas metidas como en una vela. */
function lona(o: Moderna, a: P3, b: P3, c: P3, d: P3, mete = 0.14, color = '#f8f6f0') {
  const N = 8, pos: number[] = [], P = (u: number, v: number) => {
    const w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], k = [0, 1, 2].map(i => w[0] * a[i] + w[1] * b[i] + w[2] * c[i] + w[3] * d[i]), m = [0, 1, 2].map(i => (a[i] + b[i] + c[i] + d[i]) / 4)
    // Más hacia el centro a media orilla y nada en las puntas
    const f = mete * Math.max(4 * u * (1 - u) * Math.abs(2 * v - 1), 4 * v * (1 - v) * Math.abs(2 * u - 1))
    return [k[0] + (m[0] - k[0]) * f * 1.4, k[1], -(k[2] + (m[2] - k[2]) * f * 1.4)]
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const [p, q, r, s] = [P(i / N, j / N), P((i + 1) / N, j / N), P((i + 1) / N, (j + 1) / N), P(i / N, (j + 1) / N)]
    pos.push(...p, ...q, ...r, ...p, ...r, ...s)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  o.muro.add(g, color)
}
function mastil(o: Moderna, a: P3, b: P3, r = 0.18) {
  const p = new THREE.Vector3(a[0], a[1], -a[2]), q = new THREE.Vector3(b[0], b[1], -b[2]), l = p.distanceTo(q), g = new THREE.CylinderGeometry(r * 0.7, r, l, 7)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()))
  o.muro.add(g, '#e9dfc9', (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Tiendas de Altozano que arma conocidos/zona-plazas.ts: ahí no va jardín. */
const TIENDAS: Punto[][] = [[[2986, -3130], [3051, -3090], [3054, -3168], [3003, -3184]], [[3184, -3069], [3242, -3063], [3249, -3082], [3249, -3131], [3214, -3149], [3185, -3149]]]
/** Velas blancas de Altozano sobre los andadores y la plaza central. */
function velasAltozano(o: Moderna, suelo: Suelo) {
  const fila = (x0: number, n0: number, x1: number, n1: number, ancho: number, cuantas: number, alto: number) => {
    const L = Math.hypot(x1 - x0, n1 - n0), ux = (x1 - x0) / L, un = (n1 - n0) / L, paso = L / cuantas
    for (let i = 0; i < cuantas; i++) {
      const P = (s: number, f: number, h: number): P3 => { const x = x0 + ux * s - un * f, n = n0 + un * s + ux * f; return [x, suelo(x, n) + h, n] }
      const s0 = i * paso + 0.8, s1 = (i + 1) * paso - 0.8, k = i % 2 ? 1 : -1
      const [a, b, c, d] = [P(s0, -ancho / 2, k > 0 ? alto + 5 : alto), P(s1, -ancho / 2, alto), P(s1, ancho / 2, k > 0 ? alto : alto + 5), P(s0, ancho / 2, alto + 1)]
      lona(o, a, b, c, d)
      const punta = k > 0 ? a : c, pie = P(k > 0 ? s0 - 1.2 : s1 + 1.2, k * -(ancho / 2 + 1.4), 0)
      mastil(o, pie, [punta[0], punta[1] + 1, punta[2]])
    }
  }
  fila(3112, -3048, 3180, -3050, 17, 4, 13)
  fila(3246, -3050, 3292, -3052, 17, 3, 13)
  fila(3062, -3066, 3058, -3146, 15, 5, 13)
  fila(2992, -3096, 3052, -3064, 15, 4, 13)
  fila(3174, -3068, 3176, -3129, 13, 4, 13)
  // Paraguas de cuatro brazos sobre la glorieta de acceso
  for (const [x, n] of [[3060, -3024], [2975, -3122]]) {
    const b = suelo(x, n), R = 7
    for (let i = 0; i < 4; i++) {
      const [p, q] = [i, i + 1].map(k => [x + Math.cos(k * Math.PI / 2) * R, n + Math.sin(k * Math.PI / 2) * R]), mx = x + (p[0] + q[0] - 2 * x) * 0.16, mn = n + (p[1] + q[1] - 2 * n) * 0.16
      lona(o, [mx, b + 8, mn], [p[0], b + 12.4, p[1]], [x + (p[0] + q[0] - 2 * x) * 0.72, b + 11, n + (p[1] + q[1] - 2 * n) * 0.72], [q[0], b + 12.4, q[1]], 0.05)
      mastil(o, [x, b - 0.5, n], [mx, b + 8.2, mn], 0.24)
    }
  }
}
/** Letras recortadas sobre el paramento, sin logotipos ni imágenes externas. */
function letrero(o: Moderna, lado: [Punto, Punto], texto: string, altura: number, ancho: number, frente: number) {
  const lienzo = document.createElement('canvas')
  lienzo.width = 1024
  lienzo.height = 128
  const ctx = lienzo.getContext('2d')!
  ctx.font = '600 86px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff6e5'
  ctx.fillText(texto, 512, 68, 990)
  const map = new THREE.CanvasTexture(lienzo)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  const { m } = o.frente(lado), [x, z] = m.en(m.largo / 2, frente)
  const letras = new THREE.Mesh(new THREE.PlaneGeometry(ancho, ancho / 8), mat)
  letras.position.set(x, altura, z)
  letras.rotation.y = m.giro
  o.rotulos.push(letras)
}

/** Frente del cine y sus dos alas de aparadores hacia las velarias. */
function paseoAltozano(o: Moderna, suelo: Suelo, islas: number[][]) {
  const b = suelo(3175, -3040)
  const centro: [Punto, Punto] = [[3164.9, -3031.7], [3183.1, -3031]]
  const { m, v } = o.frente(centro)
  v.bloque(0, m.largo, b - 1, b + 30, 0, .3, '#526877')
  for (let i = 0; i <= 6; i++) {
    const x = m.largo * i / 6
    m.bloque(x - .14, x + .14, b, b + 30, .3, .7, '#d3c4aa')
  }
  m.bloque(-1, m.largo + 1, b + 29.8, b + 30.6, 0, 2, '#f3e9d9')
  m.bloque(-1, m.largo + 1, b + 5.6, b + 6.3, 0, 8.2, '#594936')
  for (const lado of [[[3119, -3039.5], [3164.9, -3039.5]], [[3183.3, -3038.8], [3226, -3038.3]]] as [Punto, Punto][]) {
    const { m, v } = o.frente(lado), w = m.largo
    v.bloque(0, w, b - .5, b + 11, .08, .4, '#425662')
    for (let i = 0; i <= 7; i++) {
      const x = w * i / 7
      m.bloque(x - .4, x + .4, b - .5, b + 11, .4, 1.25, '#d2bd9e')
      m.bloque(x - .25, x + .25, b + 11, b + 32, .1, .62, '#963d37')
    }
    for (const h of [5.2, 11]) m.bloque(0, w, b + h, b + h + .44, 0, 2.7, '#e1d3be')
    o.vidrio.solo = true; v.bloque(0, w, b + 5.64, b + 6.8, 2.52, 2.6, VIDRIO); o.vidrio.solo = false
    m.bloque(0, w, b + 6.8, b + 6.91, 2.45, 2.65, GRIS)
    if (lado[0][0] > 3180) letrero(o, lado, 'PASEO ALTOZANO', b + 24, 34, .75)
  }
  // Los árboles sustituyen cajones completos, sin ocupar las calles del lote.
  for (const [x, n, a] of islas) {
    const y = suelo(x, n), z = -n
    o.muro.caja(4.35, 2.18, y - .35, y + .21, x, z, '#e4ad49', a)
      .caja(4.01, 1.86, y + .21, y + .28, x, z, '#7b8849', a)
    o.muro.plantas.push({ x, y: y + .2, z, alto: 5.6 + Math.abs(x * 7 + n * 3) % 10 / 4, especie: 'laurel', color: new THREE.Color().setHSL(0.24, 0.36, 0.23) })
  }
}

/** Seto podado en redondo, de costados casi rectos. */
const seto = () => new THREE.LatheGeometry([[0.6, 0], [1.28, 0.35], [1.26, 1.35], [0, 1.84]].map(p => new THREE.Vector2(...p as [number, number])), 7)
/** Esquina curva azul del cine, marquesina del súper y los anuncios altos de Plaza Morelia. */
function detallesPlazaMorelia(o: Moderna, suelo: Suelo, puntos: number[][]) {
  const m = o.muro, AZUL = '#26439a', b = suelo(4303, -1662), D: [number, number] = [0.934, 0.356], F: [number, number] = [-0.356, 0.934]
  const P = (a: number, f: number): Punto => [4303 + D[0] * a + F[0] * f, -1656 + D[1] * a + F[1] * f]
  const arco = Array.from({ length: 13 }, (_, i) => { const a = 17 - i * 34 / 12; return P(a, 7.5 * (1 - (a / 17) ** 2)) })
  const planta: Punto[] = [...arco, P(-17, -9), P(17, -9)]
  lados(planta).forEach((l, i) => {
    const { m: f, v } = o.frente(l), puerta = i > 3 && i < 8
    if (puerta) v.bloque(0, f.largo, b - 1, b + 5, -1.2, -1, OSCURO)
    f.bloque(-0.05, f.largo + 0.05, puerta ? b + 5 : b - 2, b + 13.5, -0.5, 0, AZUL)
    for (const y of [3.2, 6.4, 9.6]) if (!puerta || y > 5) f.bloque(0, f.largo, b + y, b + y + 0.08, 0, 0.03, '#1b3277')
    // Letrero sin marca: franja blanca con remate amarillo
    if (i > 4 && i < 9) f.bloque(0, f.largo, b + 8.6, b + 10.2, 0.02, 0.14, '#f4f4f2')
    if (i === 9) f.bloque(0, f.largo * 0.7, b + 8.2, b + 10.7, 0.02, 0.14, '#f3c22b')
  })
  o.losa([planta], b + 13, '#b9bcc0')
  // A la izquierda del cine: banda gris arriba y celosía de barras cruzadas sobre muro blanco
  const f = new Lienzo(m, [4364, -1636.4], [4320.5, -1653.2], 0), L = f.largo, r = azar(28)
  f.bloque(0, L, b - 1, b + 9.4, 0.1, 0.5, '#e9e9e6').bloque(-0.4, L, b + 8.7, b + 13, 0.1, 1.5, '#4c5157')
  for (let i = 0; i < 58; i++) {
    const a = (i + r()) * L / 58, y = b + 4.3 + r() * 2.6, g = (r() - 0.5) * 2.6, s = Math.sin(g), alcance = Math.min(9, 2 * Math.min((b + 8.7 - y), (y - b - 1.4)) / Math.max(0.2, Math.abs(s)), 2 * Math.min(a, L - a) / Math.cos(g))
    f.pon(new THREE.BoxGeometry(alcance, 0.24, 0.12).rotateZ(g), i % 3 ? '#565d68' : '#2f4590', a, y, 0.56 + i % 4 * 0.05)
  }
  f.bloque(L * 0.45, L * 0.98, b + 3.4, b + 4.4, 0.5, 3.4, '#5a6067').bloque(L * 0.45, L * 0.98, b - 1, b + 3.4, 0.5, 0.75, '#5d6d76')
  // A la derecha: frente rojo bajo y muro blanco más alto detrás
  const q = new Lienzo(m, [4287, -1662.6], [4259.5, -1673.2], 0)
  q.bloque(0, q.largo, b + 3.6, b + 8.2, 0.1, 0.7, '#a81f2a').bloque(0, q.largo, b + 8.4, b + 11.6, -2, -1.4, '#e9e9e6').bloque(q.largo - 8, q.largo, b + 3.4, b + 8.4, 0.1, 0.9, '#54635a')
  // Cubo rojo del ala norte, junto al Palacio del Arte
  const cubo: Punto[] = [[4416.3, -1467.6], [4430.6, -1461.8], [4436, -1475.2], [4421.4, -1481]], k = suelo(4425, -1470)
  for (const l of lados(cubo)) { const w = new Lienzo(m, ...l, 0); w.bloque(0, w.largo, k - 2, k + 13, -0.4, 0.5, '#a91f2a') }
  o.losa([cubo], k + 12.4, '#a8a9a8')
  // Marquesina del supermercado
  const { m: s, v } = o.frente([[4374, -1562], [4362, -1530]])
  const z = suelo(4366, -1546)
  s.bloque(2, s.largo - 2, z + 5, z + 11.5, -0.5, 2.4, '#f3efe6').bloque(4, s.largo - 4, z + 7, z + 9.8, 2.4, 2.55, '#e0672a').bloque(2, s.largo - 2, z + 4.6, z + 5, -0.5, 4.5, '#7d8286')
  v.bloque(4, s.largo - 4, z, z + 4.6, 0.1, 0.3, OSCURO)
  for (const [x, n, alto, k, fondo, poste] of [[4247, -1558, 21, '#2460a6', '#f2f3f3', '#eceeee'], [4183, -1626, 17, '#e3b81c', '#2f55a3', '#2f55a3'], [4212, -1597, 14, '#b23429', '#f2f3f3', '#b23429'], [4322, -1488, 19, '#23262b', '#3d74c0', '#e6e8e8']] as const) {
    const y = suelo(x, n), g = 0.6
    for (const d of poste === '#eceeee' ? [-1.7, 1.7] : poste === '#e6e8e8' ? [-1.5, 1.5] : [0]) m.prisma(d ? 0.34 : 0.42, 8, y - 1, y + alto - 3, x + Math.cos(g) * d, -n + Math.sin(g) * d, poste)
    m.caja(6.4, 0.7, y + alto - 4.4, y + alto, x, -n, k, -g).caja(3.2, 0.8, y + alto - 3.4, y + alto - 1.4, x, -n, fondo, -g).caja(3.4, 0.5, y + alto - 9, y + alto - 5, x, -n, fondo, -g)
  }
  // Setos redondeados de tronco blanco sobre camellones amarillos
  for (const [x, n, giro] of puntos) {
    const y = suelo(x, n)
    m.caja(4.6, 1.5, y - 0.3, y + 0.22, x, -n, '#e3b62c', giro)
    for (const d of [-1.2, 1.2]) { const X = x + Math.cos(giro) * d, Z = -n - Math.sin(giro) * d; m.prisma(0.12, 3, y, y + 2, X, Z, '#efece4').add(seto(), d > 0 ? '#4f7434' : '#46692e', X, y + 1.8, Z) }
  }
}
/** Fachadas, azoteas y equipos de una plaza a partir de sus volúmenes reales. */
function plaza(o: Moderna, piezas: Sitios[string], e: Estilo, suelo: Suelo, semilla: number) {
  const r = azar(semilla)
  for (const [i, { alto, anillos, marcas: todas }] of sanea(piezas).entries()) {
    // Bajo el estacionamiento de Escala no hay locales: lo arma conocidos/zona-plazas.ts
    if (e.omite?.includes(i)) continue
    const zs = anillos[0].map(p => suelo(...p)), base = zs.reduce((s, v) => s + v, 0) / zs.length, y1 = base + alto
    for (const [q, a] of anillos.entries()) for (let i = 0, N = a.length; i < N; i++) {
      const marcas = todas[q], l: [Punto, Punto] = [a[i], a[(i + 1) % N]], marca = marcas[i], antes = (i + N - 1) % N, luego = (i + 1) % N
      if (marca === '0') continue
      const t: Ingletes = [marcas[antes] === '0' ? 0 : inglete(a[antes], ...l), marcas[luego] === '0' ? 0 : inglete(...l, a[(i + 2) % N])]
      const { m, v } = o.frente(l), L = m.largo, piso = Math.min(suelo(...l[0]), suelo(...l[1])), y0 = marca === '2' ? piso - 1.5 : Math.min(piso, base) + 1
      if (marca === '1' || L < 5) {
        // La misma corona en todos los lados, para que no haga escalón en las esquinas
        corrido(m, t, y0, y1 - 1.1, -0.4, 0, e.pano?.((l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2, alto)?.color ?? e.entre ?? e.paneles[0])
        corrido(m, t, y1 - 1.1, y1, -0.4, 0.3, e.corona)
        continue
      }
      const [mx, my] = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2], pb = Math.min(4.4, alto - 1.2)
      corrido(m, t, y1 - 1.1, y1, -0.4, 0.3, e.corona)
      const liso = e.pano?.(mx, my, alto)
      if (liso) {
        panoLiso(m, v, liso, L, t, y0, piso, y1, r)
        continue
      }
      corrido(m, t, y0, piso + 0.35, -0.4, 0.12, e.zocalo)
      const n = Math.max(1, Math.round(L / e.modulo)), w = L / n, entrada = L > 34 ? Math.floor(n / 2) : -1
      for (let j = 0; j < n; j++) {
        const x0 = j * w, x1 = x0 + w, azarado = r()
        if (j === entrada) {
          // Acceso: vestíbulo de vidrio con marco y marquesina
          const h = Math.min(alto - 1.5, 11)
          v.bloque(x0, x1, y0, y1 - 1.1, -0.4, 0, OSCURO)
          m.bloque(x0 - 0.5, x0 + 0.5, y0, piso + h, 0, 1.6, e.corona).bloque(x1 - 0.5, x1 + 0.5, y0, piso + h, 0, 1.6, e.corona).bloque(x0 - 0.5, x1 + 0.5, piso + h - 1, piso + h, 0, 1.6, e.corona)
          m.bloque(x0 - 1.5, x1 + 1.5, piso + 4.1, piso + 4.45, 0, 4.2, e.zocalo)
          for (const a of [x0 - 1, x1 + 1]) m.bloque(a - 0.14, a + 0.14, piso - 1, piso + 4.1, 3.6, 3.88, GRIS)
          continue
        }
        if (e.arcos) {
          localConArco(m, v, x0, x1, y0, piso, y1, j, e, j === n - 1 || j + 1 === entrada)
          continue
        }
        // Planta baja con aparadores y, arriba, paneles o muro cortina
        v.bloque(x0 + 0.4, x1 - 0.4, piso + 0.35, piso + pb, -0.4, -0.12, OSCURO)
        m.bloque(x0, x0 + 0.4, y0, piso + pb, -0.4, 0.06, e.paneles[1]).bloque(x1 - 0.4, x1, y0, piso + pb, -0.4, 0.06, e.paneles[1])
        if (azarado > 0.35) m.bloque(x0 + 0.3, x1 - 0.3, piso + pb - 0.9, piso + pb - 0.65, 0, 1.3, e.zocalo)
        if (alto - pb < 1.6) { m.bloque(x0, x1, piso + pb, y1 - 1, -0.4, 0.05, e.paneles[0]); continue }
        if (azarado < e.vidrio) {
          v.bloque(x0, x1, piso + pb, y1 - 1, -0.4, -0.05, VIDRIO)
          m.bloque(x0, x1, piso + pb, piso + pb + 0.5, -0.3, 0.15, e.corona)
        } else {
          const c = e.paneles[Math.floor(r() * e.paneles.length)], sale = r() < 0.4 ? 0.35 : 0.05
          m.bloque(x0, x1, piso + pb, y1 - 1, -0.4, sale, c)
          for (let y = piso + pb + 2.4; y < y1 - 1.4; y += 2.4) m.bloque(x0 + 0.05, x1 - 0.05, y, y + 0.07, sale, sale + 0.03, e.zocalo)
        }
      }
    }
    // Azotea con pretil bajo, domos de luz y equipos de aire
    o.losa(anillos, y1 - 0.9, e.techos?.[i] ?? e.techo)
    const xs = anillos[0].map(p => p[0]), ys = anillos[0].map(p => p[1])
    for (let x = Math.min(...xs) + 6; x < Math.max(...xs); x += 13) for (let y = Math.min(...ys) + 6; y < Math.max(...ys); y += 13) {
      const suerte = r()
      if (suerte > 0.32 || ![-4, 4].every(a => [-3, 3].every(c => dentro(anillos[0], x + a, y + c) && !anillos.slice(1).some(h => dentro(h, x + a, y + c))))) continue
      if (suerte < 0.12) { o.vidrio.caja(7, 3, y1 - 0.9, y1 - 0.2, x, -y, VIDRIO); o.muro.caja(7.4, 3.4, y1 - 0.9, y1 - 0.5, x, -y, BLANCO) }
      else {
        const g = Math.floor(suerte * 40) % 2 * Math.PI / 2
        o.muro.caja(3.2, 2, y1 - 0.8, y1 + 0.9, x, -y, GRIS, g).caja(2.2, 1.4, y1 + 0.9, y1 + 1.05, x, -y, '#5d6263', g)
        if (suerte > 0.24) o.muro.caja(9, 0.6, y1 - 0.7, y1 - 0.2, x, -y + 2.2, '#c9cccb')
      }
    }
  }
}

type Torre = { planta: Punto[]; alto: number; piso: number; losa: string; vidrio: string; aletas?: number; base?: string; pb?: number; techo?: string; antepecho?: number }
/** Torre de pisos: vidrio corrido entre losas, con aletas opcionales y cuarto de máquinas. */
function torrePisos(o: Moderna, t: Torre, suelo: Suelo) {
  const base = Math.min(...t.planta.map(p => suelo(...p))), y1 = base + t.alto, n = Math.round((t.alto - (t.pb ?? 5)) / t.piso), arranque = y1 - n * t.piso
  for (const l of lados(t.planta)) {
    const { m, v } = o.frente(l), L = m.largo
    o.vidrio.niveles(arranque, t.piso, t.aletas && L / Math.max(1, Math.round(L / t.aletas)))
    v.bloque(0, L, base - 2, y1, -0.4, 0, t.vidrio)
    o.vidrio.niveles()
    for (let i = 0; i <= n; i++) { const y = arranque + i * t.piso; const g = t.antepecho ?? 0.45; m.bloque(-0.05, L + 0.05, y - g, y + (i === n ? 1.1 : g), -0.2, t.antepecho && t.antepecho < 0.2 ? 0.08 : 0.4, t.losa) }
    if (t.aletas) for (let k = 0, c = Math.max(1, Math.round(L / t.aletas)); k <= c; k++) m.bloque(k * L / c - 0.16, k * L / c + 0.16, base - 2, y1 + 0.6, 0, 0.55, t.base ?? t.losa)
  }
  o.losa([t.planta], y1, t.techo ?? '#b9b6af')
  if (t.techo) for (const l of lados(t.planta)) { const { m } = o.frente(l); m.bloque(-0.5, m.largo + 0.5, y1 + 1, y1 + 1.7, -2, 0.9, t.techo) }
  const c = t.planta.reduce((s, p) => [s[0] + p[0] / t.planta.length, s[1] + p[1] / t.planta.length], [0, 0])
  o.muro.caja(7, 6, y1, y1 + 3.2, c[0], -c[1], CONCRETO).caja(2, 2, y1 + 3.2, y1 + 4.6, c[0] + 1.5, -c[1], GRIS)
}

/** Esquina de Ventura Puente con García de León. El ráster de 2 m distingue
 * una planta alta de unos 20 × 23 m y un volumen bajo hacia el sur. */
function esquinaVentura(o: Moderna, suelo: Suelo) {
  const planta: Punto[] = [[1329, -1335], [1349, -1339], [1353, -1316], [1333, -1312]]
  torrePisos(o, { planta, alto: 43, piso: 3.45, losa: '#d7c6b3', vidrio: '#536776', antepecho: .55, aletas: 5, base: '#a39788' }, suelo)
  const b = suelo(1339, -1333)
  const locales: Punto[] = [[1323, -1365], [1351, -1370], [1356, -1341], [1328, -1336]]
  o.losa([locales], b + 6, '#b9b2a7')
  for (const l of lados(locales)) {
    const { m, v } = o.frente(l), w = m.largo
    v.bloque(0, w, b - 1, b + 4, -.34, 0, OSCURO)
    m.bloque(0, w, b + 4, b + 6.45, -.6, .1, '#ba9577').cornisa(b + 6.48, .24, .22, BLANCO)
    m.bloque(0, w, b + 3.8, b + 4.12, -.12, 1.34, '#644d43')
    for (let i = 0; i <= 6; i++) m.bloque(w * i / 6 - .22, w * i / 6 + .22, b - .8, b + 4, -.1, .28, CONCRETO)
  }
  const { m } = o.frente([planta[3], planta[0]])
  m.bloque(4, 16, b + 4.22, b + 4.58, -.14, 3.25, BLANCO)
  for (const a of [5, 15]) m.bloque(a - .2, a + .2, b - .6, b + 4.25, 2.7, 3.1, GRIS)
}

const circulo = (x: number, y: number, r: number, n: number, giro = 0): Punto[] => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2 + giro) * r, y + Math.sin(i / n * Math.PI * 2 + giro) * r])

/** Palacio del Arte: ruedo de ladrillo con ventanas redondas, cubierta blanca de gajos y la bailarina de bronce. */
function palacioArte(o: Moderna, suelo: Suelo) {
  const [x, n] = [4376, -1451.3], z = -n, b = suelo(x, n), m = o.muro, L = '#8c5b48'
  m.prisma(31, 48, b - 3, b + 10.2, x, z, L).prisma(31.5, 48, b - 3, b + 0.8, x, z, '#7a4a3a').prisma(31.6, 48, b + 10.2, b + 11, x, z, '#ab7660')
  m.cupula(30.6, b + 11, 7.2, x, z, '#e9ebea', 48)
  for (let i = 0; i < 24; i++) {
    const g = new THREE.TorusGeometry(30.7, 0.16, 4, 10, Math.PI / 2)
    g.scale(1, 7.25 / 30.7, 1)
    m.add(g, '#c3c9ca', x, b + 11, z, i * Math.PI / 12)
  }
  m.prisma(3, 16, b + 17.8, b + 19, x, z, '#dfe2e1')
  const pared = circulo(x, n, 31, 24, Math.PI / 24)
  lados(pared).forEach((l, i) => {
    const { m: f, v } = o.frente(l), c = f.largo / 2
    f.bloque(-0.45, 0.45, b - 2, b + 10.2, -0.2, 0.55, '#8a5541')
    // El acceso mira al estacionamiento, al poniente
    if (i > 9 && i < 13) {
      v.bloque(0.6, f.largo - 0.6, b - 1, b + 6.4, 0.3, 0.6, OSCURO)
      f.bloque(0, f.largo, b + 6.4, b + 8.6, 0, 1.6, L).bloque(0.3, f.largo - 0.3, b + 6.8, b + 8.2, 1.6, 1.7, '#e8eef0')
    } else for (const a of [c - 1.9, c + 1.9]) {
      f.pon(new THREE.CylinderGeometry(0.98, 0.98, 0.5, 18).rotateX(Math.PI / 2), '#7a4a3a', a, b + 6.6, 0.12)
      v.pon(new THREE.CylinderGeometry(0.78, 0.78, 0.56, 18).rotateX(Math.PI / 2), OSCURO, a, b + 6.6, 0.12)
    }
  })
  const [sx, sn] = [4340, -1439.8], s = suelo(sx, sn)
  m.caja(3.6, 3.6, s - 1, s + 2.3, sx, -sn, '#cf8579').caja(3.8, 3.8, s + 2.3, s + 2.5, sx, -sn, '#b87064')
  yergue('bailarina', sx, sn, s + 2.5, 252, 2.05)
}

/** El Domo, junto al estadio: cubierta de vidrio oscuro con nervios sobre un anillo blanco. */
function domo(o: Moderna, suelo: Suelo) {
  const [x, n] = [-4229, 1499], z = -n, b = suelo(x, n), R = 21.8
  o.muro.prisma(R + 0.6, 40, b - 3, b + 5, x, z, '#eeebe4').prisma(R + 1, 40, b + 5, b + 5.5, x, z, '#d8d5cd')
  o.vidrio.cupula(R, b + 5.5, 9.6, x, z, '#2f4b55', 40)
  for (let i = 0; i < 20; i++) {
    const g = new THREE.TorusGeometry(R + 0.05, 0.14, 4, 10, Math.PI / 2)
    g.scale(1, 9.65 / (R + 0.05), 1)
    o.muro.add(g, '#9fb0b4', x, b + 5.5, z, i * Math.PI / 10)
  }
  o.muro.prisma(2.2, 16, b + 15, b + 15.8, x, z, '#3b5058').caja(12, 9, b - 2, b + 4.4, x + 17, z + 17, '#eeebe4', -0.78)
  for (let i = 0; i < 20; i++) if (i % 4) { const a = i * Math.PI / 10; o.vidrio.caja(3.4, 0.4, b + 1.4, b + 3.4, x + Math.sin(a) * (R + 0.5), z + Math.cos(a) * (R + 0.5), OSCURO, a) }
}

function jardines(o: Moderna, puntos: Jardines, suelo: Suelo) {
  const m = o.muro, VERDES = ['#6f8f4c', '#7f9c58', '#648347'], LONAS = ['#efe6d6', '#c96f4e', '#d9b36a']
  puntos.forEach(([x, y, tipo], i) => {
    const b = suelo(x, y), z = -y
    if (tipo === 1) {
      m.prisma(0.05, 5, b, b + 2.6, x, z, '#6b6d6e').add(new THREE.ConeGeometry(1.7, 0.7, 8), LONAS[i % 3], x, b + 2.75, z).prisma(0.5, 10, b + 0.7, b + 0.76, x, z, '#d8cbb8')
      for (const s of [-0.95, 0.95]) m.caja(0.45, 0.45, b, b + 0.5, x + s, z, '#5c4a3d')
    } else if (tipo === 2) palma(m, x, b, z, 6 + i % 4)
    else {
      const h = 3.2 + i % 3 * 0.6
      m.caja(2.4, 2.4, b - 0.5, b + 0.55, x, z, '#d9cdbb', i).caja(2, 2, b + 0.55, b + 0.8, x, z, VERDES[2], i)
      m.plantas.push({ x, y: b + 0.7, z, alto: h + 1.4, especie: i % 3 ? 'laurel' : 'podado', color: new THREE.Color().setHSL(0.225 + i % 3 * 0.015, 0.36, 0.24) })
    }
  })
}

/** `arriba` es cuánta luz de noche reciben las caras que miran al cielo. */
export function materialMuro(arriba = 0.12, juntas = true) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffd9ad', emissiveIntensity: 0 })
  m.customProgramCacheKey = () => 'moderno' + arriba + juntas
  m.onBeforeCompile = s => {
    conTextura(s)
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 plano = planoMetrico();
      float rugoso = moteado(plano);
      diffuseColor.rgb *= 1. + rugoso * .8;
      bool hierba = diffuseColor.g > diffuseColor.r * 1.12 && diffuseColor.g > diffuseColor.b * 1.3;
      Real r = real(hierba ? 3. : 1., plano, hierba ? 1.8 : 2.6);
      diffuseColor.rgb *= mix(vec3(1.), r.tono, .85);
      rugosidad = hierba ? .97 : .4 + .6 * r.rugosidad;
      grano = r.grano * (hierba ? 1.2 : 1.7);
      // Juntas entre paneles de concreto, suavizadas a distancia.
      vec2 modulo = plano / vec2(3.6, 1.8);
      vec2 huella = fwidth(modulo);
      vec2 junta = smoothstep(vec2(0.), .009 + huella, abs(fract(modulo + .5) - .5));
      float visible = 1. - smoothstep(.06, .25, max(huella.x, huella.y));
      if (${juntas} && !hierba && abs(vCara.y) < .3) diffuseColor.rgb *= mix(1., .77 + .23 * junta.x * junta.y, visible);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb * mix(1., ${arriba.toFixed(2)}, smoothstep(.4, .92, normalize(vCara).y));`) }
  return m
}
export type DatosPlazas = { volumenes: Sitios; jardines: Record<string, Jardines> }
export function modernos(relieve: Malla, { volumenes: sitios, jardines: patios }: DatosPlazas) {
  const suelo: Suelo = (x, y) => altura(relieve, x, y), muro = materialMuro(), vidrio = materialVidrio(), group = new THREE.Group()
  const plantas: Arbol[] = []
  const obra = (haz: (o: Moderna) => void) => {
    const o = new Moderna(suelo)
    haz(o)
    plantas.push(...o.muro.plantas)
    o.rotulos.forEach(letras => group.add(letras))
    for (const [m, k] of [[o.muro, muro], [o.vidrio, vidrio]] as const) if (m.piezas.length) group.add(m.malla(k, 0, 0, 0))
  }
  const estilos: Record<string, Estilo> = {
    // Colores, tiendas y velas siguen fotos públicas de cada plaza; las medidas son las de los datos abiertos
    altozano: { paneles: ['#efe8da', '#e6dbc6', '#f3eee3'], zocalo: '#5b534c', corona: '#f6f2e9', techo: '#5b6266', techos: { 1: '#dcdbd4' }, vidrio: 0.3, modulo: 7.5, arcos: true,
      // Lisos: cine rojo con costado asalmonado, las tiendas crema de los extremos y los paños que viste conocidos/zona-plazas.ts
      pano: (x, y, alto) => alto > 30 ? { color: x < 3119 ? '#d3ab93' : '#a83e39' } : x > 3205 && y > -3012 ? { color: '#eeeeec' } : x < 2925 && y < -3140 ? { color: '#ece6da' }
        : x > 3260 && y < -3114 ? { color: '#e2cd9f' } : x > 3067 && x < 3164 && y < -3130 || x < 2989 && y < -3189 ? { color: '#e6dbc4' } : undefined },
    'plaza-morelia': { paneles: ['#565b62', '#ecebe7', '#4b5057', '#ecebe7'], zocalo: '#8a3a30', corona: '#c9cccf', techo: '#c9c9c4', techos: { 7: '#a5a8a8', 10: '#a5a8a8', 12: '#7f4a40', 13: '#dddcd6', 14: '#7f4a40', 16: '#7f4a40', 20: '#a9acab', 21: '#deded9', 22: '#deded9' }, omite: [0, 5], entre: '#bdbfbd', vidrio: 0.12, modulo: 9 },
  }
  Object.entries(sitios).forEach(([k, piezas], i) => estilos[k] && obra(o => {
    o.vidrio.uso = Uso.tienda
    plaza(o, piezas, estilos[k], suelo, 71 + i)
    jardines(o, (patios[k] ?? []).filter(([x, y]) => k !== 'altozano' || !TIENDAS.some(r => dentro(r, x, y))), suelo)
    if (k === 'altozano') { velasAltozano(o, suelo); paseoAltozano(o, suelo, patios.islas) }
    if (k === 'plaza-morelia') detallesPlazaMorelia(o, suelo, patios.topiarios ?? [])
  }))
  if (patios.americas) obra(o => jardines(o, patios.americas, suelo))
  obra(o => esquinaVentura(o, suelo))
  obra(o => palacioArte(o, suelo))
  obra(o => domo(o, suelo))
  return { group, muro, vidrio, plantas }
}
