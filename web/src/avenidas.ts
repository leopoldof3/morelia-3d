import * as THREE from 'three'
import { Centro, superficie } from './centro'
import { alturaPlana, azar, cargar, esquina, LADO, type Malla } from './datos'
import { formaArbol } from './materiales'
import { Modelo } from './modelo'
import { materialMuro } from './modernos'
import { palma } from './oriente'
import type { DatosCentro } from './trafico'

/** Puente, rampa o paso a desnivel. Cada estación: x y y en decímetros, altura sobre el suelo en cm y rumbo en milésimas de radián. */
type Elevado = [medio: number, rojo: number, estaciones: number[], derecha: string, izquierda: string, cubierta: string, pilas: number[], rayas: number[], bloque: string]
export type DatosAvenidas = DatosCentro & {
  bloques: string[]; elevados: Elevado[]; peatonales: number[][]; arboles: number[][]; palmas: number[][]; arbustos: number[][]; jardines: number[][]
  anuncios: number[][]; senales: number[][]; gasolineras: number[][]; juegos: number[][]; surtidores: number[][]; esculturas: [number, number, string][]; arco: [number, number, number]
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

/** Paso peatonal elevado, con aros sobre el barandal y escalera en cada punta. */
function peatonal(m: Modelo, puntos: number[], suelo: Suelo) {
  const P = Array.from({ length: puntos.length / 2 }, (_, i) => [puntos[i * 2] / 10, puntos[i * 2 + 1] / 10]), Y = Math.max(...P.map(p => suelo(p[0], p[1]))) + 6.3, K = '#7b8b86', B = '#d9d4c8'
  P.slice(1).forEach((q, i) => {
    const p = P[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]), cx = (p[0] + q[0]) / 2, cz = -(p[1] + q[1]) / 2, nx = Math.sin(a), nz = Math.cos(a)
    m.caja(L + 1, 2.4, Y - 0.35, Y, cx, cz, B, a).caja(L + 1, 0.3, Y - 0.95, Y - 0.35, cx + nx * 0.9, cz + nz * 0.9, K, a).caja(L + 1, 0.3, Y - 0.95, Y - 0.35, cx - nx * 0.9, cz - nz * 0.9, K, a)
    for (const s of [-1, 1]) for (const h of [0.55, 1.1]) m.caja(L + 1, 0.06, Y + h, Y + h + 0.06, cx + nx * s * 1.15, cz + nz * s * 1.15, K, a)
    for (let d = 0; d <= L; d += 3) m.add(new THREE.TorusGeometry(1.18, 0.045, 4, 8, Math.PI).scale(1, 2.1, 1).rotateY(Math.PI / 2), K, p[0] + Math.cos(a) * d, Y, -(p[1] + Math.sin(a) * d), a)
  })
  for (const [p, q] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {
    // La escalera baja de lado, a lo largo de la calle
    const a = Math.atan2(p[1] - q[1], p[0] - q[0]), ux = -Math.sin(a), uy = Math.cos(a), H = Y - suelo(p[0], p[1]), L = H * 1.7
    m.caja(1.1, 1.1, Y - H - 1, Y - 0.3, p[0], -p[1], B, a)
    const inclinacion = Math.atan2(H, L), largo = Math.hypot(H, L)
    for (const lado of [-1, 1]) {
      const x = p[0] + ux * (1.2 + L / 2) + Math.cos(a) * lado
      const z = -p[1] - uy * (1.2 + L / 2) - Math.sin(a) * lado
      for (const h of [.94, -.38]) {
        m.add(new THREE.BoxGeometry(.09, h > 0 ? .08 : .35, largo + .4).rotateX(-inclinacion), K, x, Y - H / 2 + h, z, a)
      }
    }
    for (let k = 0; k < 18; k++) {
      const t = (k + 0.5) / 18, x = p[0] + ux * (1.2 + t * L), y = p[1] + uy * (1.2 + t * L)
      m.caja(2, L / 17, Y - (k + 1) * H / 18 - 0.25, Y - (k + 1) * H / 18, x, -y, B, a)
      if (k % 3 === 0) for (const s of [-1, 1]) m.caja(0.06, 0.06, Y - (k + 1) * H / 18, Y - (k + 1) * H / 18 + 1.1, x + Math.cos(a) * s, -(y + Math.sin(a) * s), K, a)
    }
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
function juego(m: Modelo, [x, y, tipo, a]: number[], suelo: Suelo) {
  const b = suelo(x, y), z = -y, vara = (p: THREE.Vector3, q: THREE.Vector3, r: number, k: string) => {
    const g = new THREE.CylinderGeometry(r, r, p.distanceTo(q), 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()))
    m.add(g, k, x + (p.x + q.x) / 2, b + (p.y + q.y) / 2, z + (p.z + q.z) / 2)
  }
  const V = (a: number, h: number, r: number) => new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r)
  if (tipo === 0) {
    // Domo trepador amarillo con nodos
    const A = Array.from({ length: 6 }, (_, i) => V(i * Math.PI / 3, 0, 2.5)), B = Array.from({ length: 6 }, (_, i) => V(i * Math.PI / 3 + 0.52, 1.7, 2.7)), C = Array.from({ length: 6 }, (_, i) => V(i * Math.PI / 3, 3.1, 1.6)), T = new THREE.Vector3(0, 3.8, 0), K = '#e8a11c'
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      for (const [p, q] of [[A[i], B[i]], [A[j], B[i]], [B[i], B[j]], [B[i], C[i]], [B[i], C[j]], [C[i], C[j]], [C[i], T]]) vara(p, q, 0.06, K)
      m.add(new THREE.SphereGeometry(0.16, 7, 5), K, x + B[i].x, b + B[i].y, z + B[i].z).add(new THREE.SphereGeometry(0.14, 7, 5), K, x + C[i].x, b + C[i].y, z + C[i].z)
      vara(A[i].clone().multiplyScalar(0.95).setY(0.8), A[j].clone().multiplyScalar(0.95).setY(0.8), 0.02, '#2d2f30'); vara(B[i], new THREE.Vector3(0, 1.6, 0), 0.02, '#2d2f30')
    }
  } else if (tipo === 1) {
    // Serpentina roja con red
    const K = '#c5202c', p = (t: number, s: number) => { const u = (t - 0.5) * 7; return new THREE.Vector3(Math.cos(a) * u + Math.sin(a) * s, 1.3 + Math.sin(t * Math.PI * 3) * 1.2, -Math.sin(a) * u + Math.cos(a) * s) }
    for (let i = 0; i < 24; i++) {
      for (const s of [-0.9, 0.9]) vara(p(i / 24, s), p((i + 1) / 24, s), 0.07, K)
      if (i % 2) vara(p(i / 24, -0.9), p(i / 24, 0.9), 0.02, '#2d2f30')
    }
  } else {
    // Mástil rojo con red cónica
    vara(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 5, 0), 0.09, '#c5202c')
    m.add(new THREE.TorusGeometry(2, 0.07, 5, 18).rotateX(Math.PI / 2), '#c5202c', x, b + 0.5, z).add(new THREE.TorusGeometry(1.1, 0.04, 4, 14).rotateX(Math.PI / 2), '#2d2f30', x, b + 2.4, z)
    for (let i = 0; i < 9; i++) vara(V(i * 0.698, 0.5, 2), new THREE.Vector3(0, 4.7, 0), 0.02, '#2d2f30')
  }
}
/** La eme de espejos del parque lineal: dos arcos que se empequeñecen. */
function eme(m: Modelo, [x, y, a]: number[], suelo: Suelo) {
  const b = suelo(x, y) + 0.15, giro = a - Math.PI / 2, s = new THREE.Shape(), r = azar(77)
  s.moveTo(-4.4, 0).lineTo(-3.6, 5.2).lineTo(-2, 5).quadraticCurveTo(0.2, 5, 0.9, 3.8).quadraticCurveTo(2.2, 4.8, 3.4, 3.2).lineTo(3.6, 0).lineTo(2.7, 0).lineTo(2.6, 2.6).absarc(1.9, 2.6, 0.7, 0, Math.PI, false).lineTo(1.2, 0).lineTo(0.2, 0).lineTo(0.1, 2.8).absarc(-0.9, 2.8, 1, 0, Math.PI, false).lineTo(-1.9, 0).closePath()
  m.add(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.5), '#2b2932', x, b, -y, giro)
  // Teselas: solo donde hay muro
  const muro = s.getPoints(8).map(p => [p.x, p.y]), hay = (u: number, h: number) => { let si = false; for (let i = 0, j = muro.length - 1; i < muro.length; j = i++) if (muro[i][1] > h !== muro[j][1] > h && u < (muro[j][0] - muro[i][0]) * (h - muro[i][1]) / (muro[j][1] - muro[i][1]) + muro[i][0]) si = !si; return si }
  for (let u = -4.3; u < 3.6; u += 0.27) for (let h = 0.14; h < 5.1; h += 0.27) if (r() < 0.86 && hay(u - 0.1, h - 0.1) && hay(u + 0.1, h + 0.1)) for (const k of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.22, 0.22).rotateY(k < 0 ? Math.PI : 0).translate(u, h, k * 0.52)
    m.add(g, ['#b7a9c9', '#93a9c4', '#c9a79b', '#d8d2dc', '#8b86a8'][Math.floor(r() * 5)], x, b, -y, giro)
  }
}
/** Esculturas mapeadas en OSM. La posición y el nombre son reales; la figura es una interpretación sencilla. */
function escultura(m: Modelo, [x, y, nombre]: [number, number, string], suelo: Suelo) {
  const b = suelo(x, y) + 0.15, z = -y, K = '#5a5f66'
  m.caja(1.8, 1.8, b - 0.4, b + 0.6, x, z, '#cfc7ba')
  const t = b + 0.6
  if (/perro/i.test(nombre)) {
    m.caja(1.6, 0.6, t + 0.8, t + 1.4, x, z, K).caja(0.55, 0.5, t + 1.3, t + 2, x + 0.95, z, K).caja(0.4, 0.3, t + 1.4, t + 1.65, x + 1.35, z, K).caja(0.12, 0.12, t + 1.3, t + 2, x - 0.85, z, K)
    for (const u of [-0.65, 0.65]) for (const v of [-0.2, 0.2]) m.caja(0.17, 0.17, t, t + 0.85, x + u, z + v, K)
  } else if (/buho|búho/i.test(nombre)) {
    m.add(new THREE.SphereGeometry(0.75, 10, 8).scale(1, 1.5, 0.85), '#8a6b47', x, t + 1.1, z).add(new THREE.SphereGeometry(0.62, 10, 8), '#9b7a52', x, t + 2.3, z)
    for (const s of [-1, 1]) for (const k of [-1, 1]) m.add(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10).rotateX(Math.PI / 2), '#f3dc8a', x + s * 0.24, t + 2.4, z + k * 0.58).add(new THREE.ConeGeometry(0.14, 0.4, 5), '#8a6b47', x + s * 0.38, t + 2.95, z)
  } else if (/mariposa/i.test(nombre)) {
    m.prisma(0.08, 6, t, t + 2.4, x, z, K)
    for (const s of [-1, 1]) m.add(new THREE.CylinderGeometry(0.95, 0.95, 0.07, 12).rotateX(Math.PI / 2).scale(0.8, 1.1, 1).rotateY(s * 0.45), '#e38a24', x + s * 0.8, t + 2.3, z).add(new THREE.CylinderGeometry(0.6, 0.6, 0.07, 12).rotateX(Math.PI / 2).rotateY(s * 0.45), '#2d2a2a', x + s * 0.6, t + 1.2, z)
  } else {
    m.add(new THREE.TorusGeometry(1.1, 0.2, 7, 20), '#c5202c', x, t + 1.3, z).add(new THREE.TorusGeometry(0.75, 0.16, 7, 18).rotateY(1.2), '#c5202c', x + 0.2, t + 2.4, z)
  }
}
/** Glorieta con fuente de surtidores altos. */
function surtidor(m: Modelo, [x, y]: number[], suelo: Suelo) {
  const b = suelo(x, y), z = -y
  m.prisma(6.6, 30, b - 0.4, b + 0.75, x, z, '#c9b7a6').prisma(6.1, 30, b + 0.75, b + 0.78, x, z, '#79b9c6')
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI / 7, R = i % 2 ? 4.6 : 2.6, h = i % 2 ? 2.8 : 5.2
    m.add(new THREE.ConeGeometry(0.34, h, 6, 1, true), '#e8f3f6', x + Math.cos(a) * R, b + 0.7 + h / 2, z + Math.sin(a) * R).add(new THREE.ConeGeometry(0.5, h * 0.35, 6, 1, true).rotateX(Math.PI), '#dcecf1', x + Math.cos(a) * R, b + 0.7 + h * 0.86, z + Math.sin(a) * R)
  }
}

/** García de León, Ventura Puente, Enrique Ramírez y el Periférico: superficies por bloque, puentes, plantas y tráfico. */
export class Avenidas {
  grupo = new THREE.Group()
  vida: Centro
  private hechos = new Map<string, THREE.Group | null>()
  private bloques: Set<string>
  private muro = materialMuro(2.4)
  private rotulo = rotulo()
  private planta = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
  private jardin: THREE.BufferGeometry
  private arbol: THREE.BufferGeometry; private palma: THREE.BufferGeometry; private mata: THREE.BufferGeometry
  constructor(private relieve: Malla, private d: DatosAvenidas, private hojas: THREE.Material, movil: boolean, private cambio: () => void) {
    this.bloques = new Set(d.bloques)
    this.vida = new Centro(relieve, d, null, { movil, rapidez: 1.45, gente: 0.45 })
    this.arbol = formaArbol(movil)
    const p = new Modelo(), q = new Modelo()
    palma(p, 0, 0, 0, 8)
    this.palma = p.malla(this.planta, 0, 0, 0).geometry
    // Bugambilia
    q.add(new THREE.IcosahedronGeometry(0.9, 1).scale(1.1, 0.8, 1), '#5f7f42', 0, 0.55, 0)
    for (let i = 0; i < 18; i++) q.add(new THREE.IcosahedronGeometry(.19 + .06 * Math.sin(i), 0), ['#c22d74', '#d84a8a', '#a8235f'][i % 3], Math.cos(i * 2.4) * (.87 - (i % 4) * .16), .7 + (i % 4) * .19, Math.sin(i * 2.4) * (.8 - (i % 4) * .15))
    this.mata = q.malla(this.planta, 0, 0, 0).geometry
    const jardin = new Modelo()
    jardin.add(new THREE.IcosahedronGeometry(.64, 0).scale(1.15, .76, 1), '#537339', 0, .34, 0)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, radio = .23 + (i % 3) * .12
      jardin.add(new THREE.OctahedronGeometry(.14), i % 2 ? '#dd8053' : '#cf4775', Math.cos(a) * radio, .8 - radio * .3, Math.sin(a) * radio)
    }
    this.jardin = jardin.malla(this.planta, 0, 0, 0).geometry
    this.grupo.add(this.vida.grupo)
  }
  private suelo: Suelo = (x, y) => alturaPlana(this.relieve, x, y)

  noche(v: number) { this.vida.noche.value = v; this.muro.emissiveIntensity = v * 0.16 }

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
      cargar(`vias/${k}.bin`).then(r => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b => {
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
    for (const p of d.peatonales) if (aqui([p[0] / 10, p[1] / 10])) peatonal(m, p, s)
    d.anuncios.filter(aqui).forEach(a => anuncio(m, a, s))
    d.senales.filter(aqui).forEach(a => senal(m, a, s, g, this.rotulo))
    d.gasolineras.forEach((a, i) => aqui(a) && gasolinera(m, a, s, i))
    d.juegos.filter(aqui).forEach(a => juego(m, a, s))
    d.esculturas.filter(aqui).forEach(a => escultura(m, a, s))
    d.surtidores.filter(aqui).forEach(a => surtidor(m, a, s))
    if (aqui(d.arco)) eme(m, d.arco, s)
    if (caras.pos.length) m.piezas.push(caras.geometria())
    if (m.piezas.length) g.add(m.malla(this.muro, 0, 0, 0))
    const r = azar(ox * 3 + oy), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
    const siembra = (lista: number[][], forma: THREE.BufferGeometry, material: THREE.Material, esc: (h: number) => number, tinte?: () => THREE.Color) => {
      const de = lista.filter(aqui)
      if (!de.length) return
      const t = new THREE.InstancedMesh(forma, material, de.length)
      de.forEach(([x, y, h], i) => {
        const e = esc(h)
        t.setMatrixAt(i, M.compose(new THREE.Vector3(x, s(x, y) + 0.1, -y), Q.setFromAxisAngle(Y, r() * 6.3), new THREE.Vector3(e * (0.85 + r() * 0.3), e, e * (0.85 + r() * 0.3))))
        if (tinte) t.setColorAt(i, tinte())
      })
      t.castShadow = t.receiveShadow = true
      t.computeBoundingSphere()
      g.add(t)
    }
    siembra(d.arboles, this.arbol, this.hojas, h => h, () => r() < 0.05 ? c.set('#9a86c4') : c.setHSL(0.215 + r() * 0.08, 0.36 + r() * 0.14, 0.2 + r() * 0.1))
    siembra(d.palmas, this.palma, this.planta, h => h / 8)
    siembra(d.arbustos, this.mata, this.planta, h => h / 6)
    siembra(d.jardines, this.jardin, this.planta, h => .84 + h * .055)
  }
}
