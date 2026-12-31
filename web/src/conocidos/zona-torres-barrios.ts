import * as THREE from 'three'
import { HIERRO, type Modelo } from '../modelo'
import { lados, type Lienzo, type Punto } from '../palacios'
import { Talla } from '../talla'
import { boveda, dosAguas, type Clase, type Obra, type Taller } from './taller'

type Lado = [Punto, Punto]
type P3 = [x: number, norte: number, alto: number]
/** Los verdes pintados salen muy vivos con la luz del visor: se bajan hacia el gris. */
const hoja = (k: string) => '#' + new THREE.Color(k).lerp(new THREE.Color('#8f8f7c'), 0.45).getHexString()
const VERDE = hoja('#6d8a4a'), SETO = hoja('#4e7038')

// ── Piezas comunes ────────────────────────────────────────────────

const veces = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i) }
const rect = (x0: number, x1: number, n0: number, n1: number): Punto[] => [[x0, n0], [x1, n0], [x1, n1], [x0, n1]]
/** Frente, derecha, fondo e izquierda de un rectángulo, vistos desde fuera. El frente es el lado sur. */
const cuatro = (x0: number, x1: number, n0: number, n1: number) => lados(rect(x0, x1, n0, n1))
/** Caja por sus límites, con el norte positivo hacia el fondo. */
const cubo = (m: Modelo, x0: number, x1: number, n0: number, n1: number, y0: number, y1: number, color: string) => m.caja(x1 - x0, n1 - n0, y0, y1, (x0 + x1) / 2, -(n0 + n1) / 2, color)
const figura = (p: number[][]) => new THREE.Shape(p.map(q => new THREE.Vector2(q[0], q[1])))
const saca = (s: THREE.Shape, d: number, curvas = 10) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: curvas })
const arcoDe = (w: number, h: number) => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0).lineTo(-r, h - r).absarc(0, h - r, r, Math.PI, 0, true).lineTo(r, 0).closePath(); return s }
const huecoDe = (x: number, y: number, w: number, h: number) => { const s = new THREE.Path(), r = w / 2; s.moveTo(x - r, y).lineTo(x - r, y + h - r).absarc(x, y + h - r, r, Math.PI, 0, true).lineTo(x + r, y).closePath(); return s }
const aro = (r0: number, r1: number, a0 = 0, a1 = Math.PI) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false).absarc(0, 0, r0, a1, a0, true); return s }
function viga(m: Modelo, a: P3, b: P3, ancho: number, peralte: number, color: string) {
  const p = new THREE.Vector3(a[0], a[2], -a[1]), q = new THREE.Vector3(b[0], b[2], -b[1])
  const g = new THREE.BoxGeometry(ancho, peralte, p.distanceTo(q)).applyMatrix4(new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)))
  return m.add(g, color, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2)
}
/** Losa de contorno libre, con canto. */
const placa = (m: Modelo, c: Punto[], y0: number, y1: number, color: string) => m.add(saca(figura(c), y1 - y0).rotateX(-Math.PI / 2), color, 0, y0, 0)
/** Piso que sigue el terreno, en ejes de la ciudad. */
function manto(t: Taller, c: Punto[], color: string, sube = 0.14, paso = 9) {
  const g = new THREE.ShapeGeometry(figura(c)).toNonIndexed(), p = g.attributes.position, pos: number[] = []
  const corta = (a: Punto, b: Punto, d: Punto, hondo: number) => {
    const l = [[a, b], [b, d], [d, a]].map(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1])), i = l.indexOf(Math.max(...l))
    if (hondo > 8 || l[i] < paso) { for (const q of [a, b, d]) pos.push(q[0], t.suelo(...q) + sube, -q[1]); return }
    const [p, q, r] = i === 0 ? [a, b, d] : i === 1 ? [b, d, a] : [d, a, b], e: Punto = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    corta(p, e, r, hondo + 1); corta(e, q, r, hondo + 1)
  }
  for (let i = 0; i < p.count; i += 3) corta(...[0, 1, 2].map(j => [p.getX(i + j), p.getY(i + j)]) as [Punto, Punto, Punto], 0)
  const o = new THREE.BufferGeometry()
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)).computeVertexNormals()
  t.liso.add(o, color)
}
/** Barda por tramos que sigue el terreno, en ejes de la ciudad. */
function barda(t: Taller, k: Clase, p: Punto[], alto: number, color: string, grueso = 0.25) {
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)), en = (s: number): Punto => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]
    veces(n, j => { const q = en(j / n), r = en((j + 1) / n), y = Math.max(t.suelo(...q), t.suelo(...r)), l = t.lienzo(k, [q, r]); l.bloque(0, l.largo, y - 2.5, y + alto, -grueso, 0, color) })
  }
}

type Hueco = { /** de dónde a dónde, a lo largo del lado */ a: [number, number]; /** antepecho y cabezal sobre el piso */ v?: [number, number]; hondo?: number; vidrio?: string; desde?: number; hasta?: number }
type Pano = { y0: number; piso: number; n: number; color: string; vanos: Hueco[]; k?: Clase; a0?: number; a1?: number; baja?: number; sube?: number; vidrio?: string }
/** Fachada por pisos: el muro se arma alrededor de los vanos, con el vidrio metido. Un vano `hondo` es una terraza. */
function pano(t: Taller, l: Lado, o: Pano) {
  const m = t.lienzo(o.k ?? 'liso', l), v = t.lienzo('vidrio', l), a0 = o.a0 ?? 0, a1 = o.a1 ?? m.largo, H = o.y0 + o.piso * o.n, y0 = o.y0 - (o.baja ?? 0), y1 = H + (o.sube ?? 0), g = 0.35
  let x = a0, d = g
  for (const w of [...o.vanos].sort((p, q) => p.a[0] - q.a[0])) {
    const h = w.hondo ?? 0.18, [b, c] = w.v ?? [0.9, 2.4], f = Math.max(g, h), i0 = w.desde ?? 0, i1 = w.hasta ?? o.n
    if (w.a[0] > x + 0.01) m.bloque(x, w.a[0], y0, y1, -Math.max(d, f), 0, o.color)
    v.bloque(w.a[0], w.a[1], o.y0 + i0 * o.piso, o.y0 + i1 * o.piso, -h - 0.12, -h, w.vidrio ?? o.vidrio ?? '#5f7884')
    for (let i = i0; i <= i1; i++) {
      const y = o.y0 + i * o.piso, lo = i === i0 ? (i0 ? y : y0) : y - o.piso + c, hi = i === i1 ? (i1 === o.n ? y1 : y) : y + b
      if (hi > lo + 0.01) m.bloque(w.a[0], w.a[1], lo, hi, -f, 0, o.color)
    }
    if (i0) m.bloque(w.a[0], w.a[1], y0, o.y0 + i0 * o.piso, -f, 0, o.color)
    if (i1 < o.n) m.bloque(w.a[0], w.a[1], o.y0 + i1 * o.piso, y1, -f, 0, o.color)
    x = w.a[1]; d = f
  }
  if (a1 > x + 0.01) m.bloque(x, a1, y0, y1, -d, 0, o.color)
}
const espejo = (L: number, v: Hueco[]) => v.map(h => ({ ...h, a: [L - h.a[1], L - h.a[0]] as [number, number] }))
/** Barandal de tubo con sus vueltas a los lados. */
function baranda(l: Lienzo, a0: number, a1: number, y: number, f: number, color: string, barras = [0.35, 0.65, 0.98], f0 = 0) {
  for (const h of barras) { l.bloque(a0, a1, y + h - 0.025, y + h + 0.025, f - 0.05, f, color); if (f > f0 + 0.2) for (const a of [a0, a1 - 0.05]) l.bloque(a, a + 0.05, y + h - 0.025, y + h + 0.025, f0, f - 0.05, color) }
  const n = Math.max(1, Math.round((a1 - a0) / 1.5))
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0 - 0.05) * i / n; l.bloque(a, a + 0.05, y, y + 0.98, f - 0.055, f - 0.005, color) }
}

/** Copa irregular: una esfera con bultos. */
function copa(r: number, h: number, s: number, fina = 1) {
  const g = new THREE.IcosahedronGeometry(1, fina), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], f = 1 + 0.16 * Math.sin(x * 5 + y * 4 + s) * Math.cos(z * 5 - y * 3 + s); p.setXYZ(i, x * f, y * f, z * f) }
  g.computeVertexNormals()
  return g.scale(r, h, r)
}
function cipres(t: Taller, x: number, n: number, y: number, alto: number) {
  t.liso.prisma(0.14, 5, y - 0.6, y + alto * 0.2, x, -n, '#6b5646').add(copa(alto * 0.07, alto * 0.47, x + n, 2), hoja('#46603f'), x, y + alto * 0.54, -n)
}
function arbol(t: Taller, x: number, n: number, y: number, alto: number) { t.arbol(x, n, alto, 0.9, y) }

// ── Templo de María Auxiliadora ───────────────────────────────────

const PIEDRA = '#dfbfae', SILLAR = '#ecd4c5', GRIS_PIEDRA = '#d6b9a7'
/** Ventana de sillar con reja, en la mampostería del colegio. */
function ventanaColegio(l: Lienzo, a: number, y: number, w: number, h: number, reja = true) {
  l.bloque(a - w / 2 - 0.3, a + w / 2 + 0.3, y - 0.3, y + h + 0.35, 0, 0.1, SILLAR).bloque(a - w / 2, a + w / 2, y, y + h, 0.1, 0.13, '#4b4f52')
  for (const q of [0.36, 0.7]) l.bloque(a - w / 2, a + w / 2, y + h * q - 0.03, y + h * q + 0.03, 0.13, 0.17, '#6b6c6a')
  l.bloque(a - 0.03, a + 0.03, y, y + h, 0.13, 0.17, '#6b6c6a')
  if (reja) for (let i = 0; i <= 6; i++) l.bloque(a - w / 2 + w * i / 6 - 0.015, a - w / 2 + w * i / 6 + 0.015, y, y + Math.min(1.1, h), 0.2, 0.23, HIERRO)
}
const COLEGIO_O: Punto[] = [[1305.6, 447.6], [1344.3, 442.4], [1346, 456.2], [1295.7, 462.8], [1280.2, 409.4], [1317.6, 404.7], [1318.9, 414.5], [1301.5, 416.8]]
const COLEGIO_P: Punto[] = [[1219.4, 420], [1261.5, 414.8], [1267.2, 459.9], [1234, 464], [1233, 456.1], [1224.1, 457.2]]
function colegioSalesiano(t: Taller) {
  const y = t.suelo(1270.3, 412.2)
  // Los dos cuerpos del colegio, de mampostería y dos pisos, con esquinas de sillar almohadillado
  const cuerpoDe = (c: Punto[], H: number, frente: number, patios = false) => lados(c).forEach((l, i) => {
    const m = t.lienzo('tosco', l), s = t.lienzo('cantera', l), L = m.largo
    m.bloque(0, L, y - 7, H + 0.5, -0.5, 0, PIEDRA)
    s.cornisa(H + 0.2, 0.3, 0.35, GRIS_PIEDRA).bloque(0, L, H + 0.2, H + 0.75, -0.4, 0.1, GRIS_PIEDRA)
    if (L < 6 || (patios && i !== frente && L < 9)) return
    const n = Math.max(1, Math.round((L - 2) / 4.9)), w = (L - 2) / n
    if (i === frente) s.moldura(0, L, y + 4.5, 0.3, 0.22, 0, GRIS_PIEDRA)
    veces(n, j => { ventanaColegio(s, 1 + w * (j + 0.5), y + 5.2, 1.4, 2.5, i === frente); ventanaColegio(s, 1 + w * (j + 0.5), y + 0.9, 1.4, 2.5, i === frente) })
    if (i === frente) for (const a of [0, L]) veces(11, j => { const e = j % 2 ? 0.55 : 0.85; s.bloque(a ? L - e : 0, a ? L : e, y - 0.6 + j * 0.82, y + 0.14 + j * 0.82, 0, 0.14, SILLAR) })
  })
  cuerpoDe(COLEGIO_O, y + 8.7, lados(COLEGIO_O).findIndex(l => l[0][0] === 1280.2 && l[1][0] === 1317.6), true)
  cuerpoDe(COLEGIO_P, y + 9.4, lados(COLEGIO_P).findIndex(l => l[0][0] === 1219.4 && l[1][0] === 1261.5))
  t.losa('liso', COLEGIO_O, y + 8.75, '#a8705c').losa('liso', COLEGIO_P, y + 9.45, '#a8705c')
}
function mariaAuxiliadora(t: Taller) {
  const c = t.cantera, W = 5.25, l = t.lienzo('cantera', [[-W, 0], [W, 0]]), A = (x: number) => x + W, K = '#ebcfbf', M = '#f3dccd'
  // Nave, ábside y los cuerpos bajos entre la nave y el colegio
  c.caja(9.6, 42, -4, 8.6, 0, -22, '#dabfae')
  dosAguas(t.liso, 9.6, 42.5, 8.6, 2.5, 0, -22, '#8f7a6e', 0.35)
  c.add(new THREE.CylinderGeometry(4, 4, 11.6, 16, 1, false, Math.PI / 2, Math.PI), '#dabfae', 0, 1.8, -43)
  t.liso.add(new THREE.SphereGeometry(4.15, 16, 6, 0, Math.PI, 0, Math.PI / 2).scale(1, 0.6, 1).rotateY(Math.PI), '#8f7a6e', 0, 7.6, -43)
  veces(6, i => { for (const s of [-1, 1]) { t.tosco.caja(0.8, 0.9, -4, 7.4, s * 5.1, -5 - i * 7, GRIS_PIEDRA); if (i < 5) c.vano(1, 2, s * 4.8, 5.6, -8.5 - i * 7, s * Math.PI / 2) } })
  t.tosco.caja(8.6, 12, -5, 5.8, 9.4, -7.2, PIEDRA).caja(4.2, 32, -5, 3.9, 7, -29, PIEDRA)
  t.liso.caja(8.2, 11.6, 5.8, 5.95, 9.4, -7.2, '#a8705c').caja(3.8, 31.6, 3.9, 4.05, 7, -29, '#a8705c')
  // Frente: piñón al centro y los hombros con sus calles angostas
  const f = figura([[-W, -4], [W, -4], [W, 12.1], [2.75, 12.1], [2.75, 11.7], [0, 15], [-2.75, 11.7], [-2.75, 12.1], [-W, 12.1]])
  f.holes.push(huecoDe(0, 0, 4.2, 5.8))
  c.add(saca(f, 0.95, 16), K, 0, 0, -0.95)
  // Portal: arquivoltas que se meten, tímpano y puerta con herrajes dorados
  l.pon(saca(aro(1.75, 2.3), 0.12, 16), M, A(0), 3.7, 0).pon(saca(aro(1.62, 2.1), 0.3, 16), K, A(0), 3.7, -0.36).pon(saca(aro(1.2, 1.7), 0.3, 16), M, A(0), 3.7, -0.62).pon(new THREE.TorusGeometry(1.62, 0.09, 6, 18, Math.PI), M, A(0), 3.7, -0.1)
  l.bloque(A(-2.1), A(2.1), 3.55, 5.5, -0.94, -0.7, K).pon(new THREE.CircleGeometry(0.34, 12), M, A(0), 4.35, -0.68)
  veces(17, i => { const a = Math.PI * (i + 0.5) / 17; l.pon(new THREE.IcosahedronGeometry(0.11, 0), M, A(Math.cos(a) * 1.45), 3.7 + Math.sin(a) * 1.45, -0.3) })
  for (const s of [-1, 1]) {
    l.bloque(A(s * 1.6) - 0.5, A(s * 1.6) + 0.5, 0, 3.6, -0.94, -0.62, K).bloque(A(s * 1.62) - 0.5, A(s * 1.62) + 0.5, 3.45, 3.72, -0.9, 0.06, M)
    for (const [x, g] of [[1.3, -0.4], [1.78, -0.16]]) l.pon(new THREE.CylinderGeometry(0.13, 0.13, 3.1, 10), M, A(s * x), 1.9, g).pon(new THREE.CylinderGeometry(0.24, 0.14, 0.3, 8), M, A(s * x), 3.4, g).bloque(A(s * x) - 0.2, A(s * x) + 0.2, 0, 0.4, g - 0.2, g + 0.2, M)
  }
  l.bloque(A(-1.1), A(1.1), 0.05, 3.55, -0.75, -0.66, '#8a3b2a').bloque(A(-0.02), A(0.02), 0.05, 3.55, -0.66, -0.62, '#5a2419')
  for (const s of [-1, 1]) for (const h of [0.5, 1.05, 1.6, 2.15, 2.7, 3.2]) l.bloque(A(s * 0.62) - 0.4, A(s * 0.62) + 0.4, h - 0.04, h + 0.04, -0.66, -0.63, '#c9a54a').pon(new THREE.CircleGeometry(0.13, 4), '#c9a54a', A(s * 0.62), h, -0.62)
  // Banda labrada de rombos, sobre fondo más oscuro
  l.bloque(A(-2.75), A(2.75), 6.4, 7.25, 0, 0.02, '#b8998a')
  l.moldura(A(-2.75), A(2.75), 6.35, 0.2, 0.2, 0, M).moldura(A(-2.75), A(2.75), 7.3, 0.2, 0.2, 0, M)
  veces(8, i => { const a = A(-2.75 + 5.5 * (i + 0.5) / 8); l.pon(new THREE.TorusGeometry(0.33, 0.05, 4, 4), M, a, 6.73, 0.04).pon(new THREE.TorusGeometry(0.15, 0.05, 4, 8), M, a, 6.73, 0.05).bloque(a + 0.32, a + 0.37, 6.35, 7.12, 0, 0.08, M) })
  // Rosetón de doce lóbulos dentro de un círculo mayor
  l.pon(new THREE.TorusGeometry(1.75, 0.07, 6, 36), M, A(0), 9, 0.02).pon(saca(aro(0.95, 1.2, 0, Math.PI * 1.999), 0.18, 20), M, A(0), 9, 0).pon(new THREE.CircleGeometry(0.96, 28), '#3a302c', A(0), 9, 0.03)
  veces(12, i => { const a = i * Math.PI / 6, r = 0.62; l.pon(new THREE.BoxGeometry(0.36, 0.06, 0.08).rotateZ(a), M, A(Math.cos(a) * 0.52), 9 + Math.sin(a) * 0.52, 0.08).pon(new THREE.TorusGeometry(0.17, 0.035, 4, 8, Math.PI).rotateZ(a + Math.PI / 12 - Math.PI / 2), M, A(Math.cos(a + Math.PI / 12) * (r + 0.09)), 9 + Math.sin(a + Math.PI / 12) * (r + 0.09), 0.08) })
  l.pon(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 16).rotateX(Math.PI / 2), M, A(0), 9, 0.07)
  // Cornisa de arquillos y piñón con follaje, relieve y cruz
  l.moldura(A(-2.75), A(2.75), 11.95, 0.32, 0.42, 0, M)
  veces(14, i => l.bloque(A(-2.6 + i * 0.4) - 0.09, A(-2.6 + i * 0.4) + 0.09, 11.35, 11.63, 0, 0.2, M))
  for (const s of [-1, 1]) {
    const ang = Math.atan2(3.3, 2.75)
    l.pon(new THREE.BoxGeometry(4.5, 0.3, 0.5).rotateZ(-s * ang), M, A(s * 1.45), 13.45, 0.1)
    veces(9, i => { const q = (i + 0.7) / 9.4; l.pon(new THREE.IcosahedronGeometry(0.17, 0), M, A(s * 2.85 * (1 - q)), 11.95 + 3.3 * q + 0.2, 0.05) })
  }
  l.pon(new THREE.ShapeGeometry(figura([[-2.15, 0], [2.15, 0], [0, 2.55]])), '#bd9e8e', A(0), 12.05, 0.04)
  l.labra(Talla.adoracion, A(-1.25), A(1.25), 12.05, 13.75, 0.06, M).pon(new THREE.CylinderGeometry(0.16, 0.24, 0.5, 6), M, A(0), 15.2, -0.2)
  c.caja(0.2, 0.2, 15.3, 16.8, 0, 0.2, M).caja(0.95, 0.2, 16.1, 16.32, 0, 0.2, M)
  for (const x of [-0.42, 0.42]) c.caja(0.14, 0.24, 16.02, 16.4, x, 0.2, M)
  // Contrafuertes en pares con gablete y pináculo, y la calle angosta entre cada par
  for (const x of [-4.8, -3.1, 3.1, 4.8]) {
    l.bloque(A(x) - 0.52, A(x) + 0.52, -3, 1, 0, 0.95, M).bloque(A(x) - 0.45, A(x) + 0.45, 1, 8.5, 0, 0.78, K).bloque(A(x) - 0.36, A(x) + 0.36, 8.5, 12.5, 0, 0.45, K).bloque(A(x) - 0.48, A(x) + 0.48, 3.5, 3.72, 0, 0.86, M)
    l.pon(saca(figura([[-0.58, 0], [0.58, 0], [0, 1.05]]), 0.9), M, A(x), 8.4, 0).pon(new THREE.ShapeGeometry(figura([[-0.36, 0.12], [0.36, 0.12], [0, 0.78]])), '#a98a7b', A(x), 8.4, 0.93)
    l.bloque(A(x) - 0.42, A(x) + 0.42, 12.35, 12.6, -0.55, 0.52, M).pon(saca(figura([[-0.4, 0], [0.4, 0], [0, 0.5]]), 0.9), M, A(x), 12.6, -0.4).pon(new THREE.ConeGeometry(0.34, 1.75, 4).rotateY(Math.PI / 4), M, A(x), 13.45, 0.05).pon(new THREE.IcosahedronGeometry(0.11, 0), M, A(x), 14.35, 0.05)
  }
  for (const x of [-3.95, 3.95]) {
    l.pon(saca(figura([[-0.52, 0], [0.52, 0], [0, 1.35]]), 0.5), M, A(x), 12.1, -0.2).pon(new THREE.CircleGeometry(0.2, 4), '#6d5b52', A(x), 12.55, 0.32).pon(new THREE.ConeGeometry(0.12, 0.5, 6), M, A(x), 13.65, 0.05)
    l.bloque(A(x) - 0.4, A(x) + 0.4, 11.75, 11.95, 0, 0.25, M).pon(new THREE.TorusGeometry(0.27, 0.05, 5, 12), M, A(x), 9.2, 0.03).pon(new THREE.TorusGeometry(0.34, 0.06, 4, 4), M, A(x), 6.75, 0.03)
    veces(3, i => l.bloque(A(x) - 0.33 + i * 0.27, A(x) - 0.2 + i * 0.27, 11.45, 11.75, 0, 0.16, M))
  }
  for (const s of [-1, 1]) {
    l.bloque(A(s * 3.1) - 0.02, A(s * 3.1) + 0.02, 5.1, 5.5, 0.78, 1.25, HIERRO).pon(new THREE.CylinderGeometry(0.2, 0.12, 0.55, 6), '#4d4a40', A(s * 3.1), 4.95, 1.2).pon(new THREE.ConeGeometry(0.26, 0.3, 6), HIERRO, A(s * 3.1), 5.36, 1.2)
  }
  // Muro de campanas
  const q = t.lienzo('tosco', [[W, 0], [9.75, 0]]), s = t.lienzo('cantera', [[W, 0], [9.75, 0]]), e = figura([[0, -5], [4.5, -5], [4.5, 11.1], [0, 11.1]])
  for (const a of [1.45, 2.95]) e.holes.push(huecoDe(a, 7.4, 1, 2.5))
  q.pon(saca(e, 0.9), PIEDRA, 0, 0, -0.9)
  s.bloque(-0.02, 4.55, 11, 11.3, -0.95, 0.12, GRIS_PIEDRA).moldura(0, 4.5, 7.3, 0.25, 0.25, 0, M).moldura(0, 4.5, 6.15, 0.35, 0.28, 0, GRIS_PIEDRA)
  for (const a of [1.45, 2.95]) {
    s.pon(saca(aro(0.5, 0.72), 0.14), M, a, 9.4, 0)
    for (const d of [-0.61, 0.61]) s.bloque(a + d - 0.11, a + d + 0.11, 7.4, 9.4, 0, 0.14, M).bloque(a + d - 0.17, a + d + 0.17, 9.2, 9.42, 0, 0.2, M)
    s.pon(new THREE.CylinderGeometry(0.14, 0.36, 0.6, 10), '#4d4a40', a, 8.9, -0.45).bloque(a - 0.5, a + 0.5, 9.25, 9.33, -0.5, -0.4, HIERRO)
  }
  s.bloque(1.05, 3.4, 1.5, 4.9, 0, 0.1, SILLAR)
  for (const a of [1.72, 2.73]) { s.pon(new THREE.ShapeGeometry(arcoDe(0.82, 2.7), 8), '#3a3533', a, 1.8, 0.12); veces(4, i => s.bloque(a - 0.31 + i * 0.2, a - 0.28 + i * 0.2, 1.8, 4.2, 0.13, 0.16, HIERRO)); for (const h of [2.6, 3.4]) s.bloque(a - 0.4, a + 0.4, h, h + 0.04, 0.13, 0.17, HIERRO) }
  // Anexo del poniente
  const p = t.lienzo('tosco', [[-8, -0.6], [-W, -0.6]]), r = t.lienzo('cantera', [[-8, -0.6], [-W, -0.6]])
  t.tosco.caja(3.4, 9, -4, 7.3, -6.9, -5.1, PIEDRA)
  p.bloque(0, 0.01, 0, 0.1, 0, 0.01, PIEDRA)
  r.bloque(0, 2.75, 7.2, 7.45, -0.1, 0.18, GRIS_PIEDRA).bloque(0, 2.75, 5.8, 6, 0, 0.16, GRIS_PIEDRA).bloque(0.65, 2.15, 0, 3, 0, 0.14, SILLAR).bloque(0.85, 1.95, 0, 2.75, 0.14, 0.17, '#5e5348').pon(new THREE.ShapeGeometry(arcoDe(0.9, 1), 8), '#3a3533', 1.4, 3.7, 0.05).pon(saca(aro(0.45, 0.62), 0.1), SILLAR, 1.4, 4.25, 0)
  // Atrio con bardita de sillares y reja; la calle baja hacia el oriente
  const n = -4.3
  cubo(c, -W, 11.4, n, 0, -4, 0.02, '#bfb0a4')
  for (const [x0, x1] of [[-6.2, 0.2], [2.9, 11.6]]) { const b = t.lienzo('cantera', [[x0, n], [x1, n]]); b.bloque(0, x1 - x0, -4, 0.55, -0.35, 0.05, '#d9c6ba').reja(0.1, x1 - x0 - 0.1, 0.55, 1.4, -0.15, 0.17) }
  { const b = t.lienzo('cantera', [[11.6, n], [11.6, 0]]); b.bloque(0, 4.3, -4, 0.55, -0.35, 0, '#d9c6ba').reja(0.1, 4.2, 0.55, 1.4, -0.15, 0.17) }
  // Árboles podados en cubo y la casuarina
  for (const [x, y] of [[6.6, -0.7], [16.5, -1.5], [25, -2.2]]) t.liso.prisma(0.16, 6, y - 0.6, y + 2.4, x, 5.9, '#7a6552', 0.11).add(new THREE.BoxGeometry(4.6, 1.7, 2.2, 5, 2, 3), hoja('#5f8040'), x, y + 3.1, 5.9)
  arbol(t, -10.5, -1.4, 0.8, 9)
}

// ── Parroquia de Fátima ───────────────────────────────────────────

/** Estrella de dieciséis puntas; r alterna entre la punta y el entrante. */
const estrella = (r: number, s: number) => Array.from({ length: 32 }, (_, i) => { const a = i * Math.PI / 16 + Math.PI / 2, q = i % 2 ? s : r; return [Math.cos(a) * q, Math.sin(a) * q] })
function fatima(t: Taller) {
  const c = t.cantera, W = 7.4, L = 43.4, K = '#e0c295', M = '#b99a6e', l = t.lienzo('cantera', [[-W, 0], [W, 0]]), A = (x: number) => x + W, Y = 9, H = 12.2, pico = 14.2
  // Frente en piñón tendido y la nave detrás, con bóveda rebajada
  const f = figura([[-W, -4], [W, -4], [W, H], [0, pico], [-W, H]])
  for (const x of [-4.2, 0, 4.2]) f.holes.push(new THREE.Path([[x - 1.2, 0], [x - 1.2, 3.7], [x + 1.2, 3.7], [x + 1.2, 0]].map(p => new THREE.Vector2(p[0], p[1]))))
  t.tosco.add(saca(f, 0.8), K, 0, 0, -0.8)
  cubo(t.tosco, -W, W, 0.8, L, -4, 11.4, '#cdb18c')
  boveda(t.liso, 2 * W - 0.6, 2.4, 11.2, -L, -0.8, '#a08c78', { parabola: true, tapas: '#cdb18c' })
  for (const s of [0, 1]) {
    const lado: Lado = s ? [[W, 0.8], [W, L]] : [[-W, L], [-W, 0.8]], m = t.lienzo('liso', lado), v = t.lienzo('vidrio', lado)
    m.bloque(0, m.largo, 11.1, 11.5, -0.1, 0.35, M)
    veces(6, i => m.bloque(1 + i * 8.1 - 0.4, 1 + i * 8.1 + 0.4, -4, 11.2, 0, 0.4, '#9a5a42'))
    veces(5, i => { const a = 5.05 + i * 8.1; m.bloque(a - 0.95, a + 0.95, 5.6, 9.6, 0, 0.08, '#4b4542'); v.bloque(a - 0.8, a + 0.8, 5.75, 9.45, 0.08, 0.12, '#d9b23c') })
  }
  // Tres puertas
  for (const x of [-4.2, 0, 4.2]) {
    l.bloque(A(x) - 1.55, A(x) + 1.55, 3.7, 4.1, 0, 0.18, M).bloque(A(x) - 1.2, A(x) + 1.2, 0, 3.7, -0.7, -0.6, '#3d4f49').bloque(A(x) - 0.03, A(x) + 0.03, 0, 3.7, -0.6, -0.56, '#26332f')
    for (const h of [1.2, 2.5]) l.bloque(A(x) - 1.15, A(x) + 1.15, h, h + 0.08, -0.6, -0.56, '#26332f')
  }
  l.bloque(0, 2 * W, -4, 0.5, 0, 0.1, M)
  // Estrella: marco de piedra, paños blancos y crema, y la retícula oscura
  const R = 3.45, r = 2.68, e = estrella(R, r), p = (g: THREE.BufferGeometry, k: string, z: number) => t.liso.add(g, k, 0, Y, z)
  p(new THREE.ShapeGeometry(figura(e)), '#4a4035', 0.03)
  const marco = figura(estrella(R + 0.44, r + 0.28)); marco.holes.push(new THREE.Path(e.map(q => new THREE.Vector2(q[0], q[1]))))
  c.add(saca(marco, 0.4), M, 0, Y, 0)
  p(new THREE.RingGeometry(1.6, 2.62, 48), '#e3c79c', 0.05)
  p(new THREE.CircleGeometry(1.62, 32), '#f3f1ec', 0.06)
  veces(16, i => {
    const a = i * Math.PI / 8 + Math.PI / 2, tan = 0.3, g = figura([[1.55, -tan], [R - 0.12, 0], [1.55, tan]])
    p(new THREE.ShapeGeometry(g).rotateZ(a), '#f3f1ec', 0.075)
    const linea = (x0: number, y0: number, x1: number, y1: number) => p(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), 0.085, 0.05).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0).rotateZ(a), '#4a4035', 0.1)
    linea(1.55, tan, R - 0.05, 0); linea(1.55, -tan, R - 0.05, 0); linea(0.36, 0.07, 1.55, tan)
  })
  for (const q of [0.36, 0.72, 1.12, 1.6, 2.1, 2.6]) p(new THREE.TorusGeometry(q, 0.045, 4, 32), '#4a4035', 0.11)
  // Moldura de cuerda torcida por el piñón y las orillas
  const cuerda = (x0: number, y0: number, x1: number, y1: number) => { const d = Math.hypot(x1 - x0, y1 - y0), n = Math.round(d / 0.3), a = Math.atan2(y1 - y0, x1 - x0); veces(n, i => { const s = (i + 0.5) / n; c.add(new THREE.CylinderGeometry(0.13, 0.13, 0.46, 6).rotateZ(a - 0.6), i % 2 ? M : '#a5875c', x0 + (x1 - x0) * s, y0 + (y1 - y0) * s, 0.12) }) }
  for (const s of [-1, 1]) { cuerda(s * (W - 0.15), H - 0.1, 0, pico - 0.1); cuerda(s * (W - 0.15), H - 0.1, s * (W - 0.15), 0.6); c.add(new THREE.CylinderGeometry(0.32, 0.32, 0.4, 10).rotateX(Math.PI / 2), M, s * (W - 0.15), H - 0.05, 0.15) }
  c.add(new THREE.CylinderGeometry(0.3, 0.3, 0.4, 10).rotateX(Math.PI / 2), M, 0, pico - 0.05, 0.15)
  // Torres-lámina: salen hacia la calle, con el vano de la campana y una cruz delgada de hierro
  for (const s of [-1, 1]) {
    const g = figura([[-1, -4], [3.2, -4], [3.2, 18], [-1, 18]]), x = s * (W + 0.8)
    g.holes.push(huecoDe(1.1, 13.4, 2.3, 3.6))
    t.tosco.add(saca(g, 1.6).rotateY(-Math.PI / 2), K, x + 0.8, 0, 0)
    c.add(new THREE.CylinderGeometry(0.2, 0.55, 0.95, 12), '#3b3a36', x, 15.6, 1.1).caja(0.14, 2.3, 16.2, 16.34, x, 1.1, '#2e2b28')
    veces(6, i => t.liso.caja(0.05, 0.05, 13.4, 14.7, x + 0.55, 0.15 + i * 0.38, '#e8e4da').caja(0.05, 0.05, 13.4, 14.7, x - 0.55, 0.15 + i * 0.38, '#e8e4da'))
    t.liso.caja(0.13, 0.13, 17.8, 21.2, x, 2.6, '#2a2827').caja(1.5, 0.13, 20.3, 20.43, x, 2.6, '#2a2827')
  }
  // Atrio
  cubo(c, -W - 1.6, W + 1.6, -10.5, 0, -3, 0.08, '#bdb0a2')
  veces(2, i => cubo(c, -W - 1.6, W + 1.6, -10.9 - i * 0.35, -10.5 - i * 0.35, -3, 0.08 - 0.16 * (i + 1), '#b0a295'))
  for (const [x, n, h] of [[-7.4, -6.5, 7.5], [7.6, -7.5, 6]]) { arbol(t, x, n, 0.1, h); cubo(c, x - 1.1, x + 1.1, n - 1.1, n + 1.1, 0, 0.45, M) }
}

// ── Torres de Altozano ────────────────────────────────────────────

/** Una torre blanca: frente curvo de terrazas corridas y, detrás de un hueco, un segundo cuerpo un piso más bajo. */
function torreAltozano(t: Taller, N: number, penthouse: boolean) {
  const B = '#ffffff', V = '#c3dcd6', PB = 4.1, P = 3.1, H = PB + P * N, W = 10, F = -10.5, BAR = '#fbfbf9', H2 = H - P
  const frente = cuatro(-W, W, F, 0.4), atras = cuatro(-W + 0.5, W - 0.5, 3.6, 10.5)
  const l = t.lienzo('liso', frente[0]), v = t.lienzo('vidrio', frente[0])
  const orillas: Hueco[] = penthouse ? [[0.5, 3.3], [16.7, 19.5]].map(a => ({ a: a as [number, number], v: [1.1, 2.3], desde: N - 4, hondo: 0.06, vidrio: '#74cbc4' })) : []
  pano(t, frente[0], { y0: PB, piso: P, n: N, color: B, vidrio: V, sube: 1, vanos: [{ a: [4, 16], v: [0, 2.7], hondo: 1.1 }, ...orillas] })
  // Planta baja de cristal verde con la entrada al centro
  pano(t, frente[0], { y0: 0, piso: PB, n: 1, color: B, vidrio: '#66b5a0', baja: 4, vanos: [{ a: [2.6, 17.4], v: [0.3, 3.3], hondo: 0.3 }] })
  v.bloque(9.2, 11, 0.2, 3, -0.29, -0.2, '#2f3b3a')
  for (const a of [4.2, 8.9, 11.3, 15.8]) l.bloque(a - 0.12, a + 0.12, 0.2, 3.3, -0.4, -0.12, B)
  // Losas curvas de las terrazas, su barandal de tubo y el divisor
  const cuerda = 12.4, flecha = 1.5, borde = (s: number) => 0.55 + flecha * (1 - (2 * s - 1) ** 2), puntos = Array.from({ length: 11 }, (_, i) => [i / 10 * cuerda, borde(i / 10)])
  const losa = figura([[0, 0], ...puntos, [cuerda, 0]])
  const riel = figura([...puntos, ...puntos.map(([a, f]) => [a, f - 0.06]).reverse()])
  // La figura se dibuja en planta: largo por vuelo
  const tiende = (s: THREE.Shape, y: number, alto: number) => l.pon(saca(s, alto).rotateX(Math.PI / 2), BAR, 3.8, y + alto, 0)
  for (let i = 0; i <= N; i++) {
    const y = PB + i * P
    tiende(losa, y - 0.42, 0.42)
    if (i === N) continue
    for (const h of [0.35, 0.65, 0.95]) tiende(riel, y + h, 0.05)
    veces(7, j => { const s = (j + 0.05) / 6.1; l.bloque(3.8 + s * cuerda - 0.03, 3.8 + s * cuerda + 0.03, y, y + 1, borde(s) - 0.07, borde(s) - 0.01, BAR) })
  }
  l.bloque(9.9, 10.1, PB, H, -1.1, borde(0.5) - 0.12, B)
  // Costados: ventanas y balconcitos sueltos en los dos cuerpos, y persianas en el hueco
  for (const i of [1, 3]) {
    const e = (L: number, h: Hueco[]) => i === 1 ? h : espejo(L, h), A = frente[i], C = atras[i], La = 10.9, Lc = 6.9
    const va: Hueco[] = [{ a: [1, 3.4], v: [0.05, 2.4] }, { a: [5.4, 8], v: [0.85, 2.45] }], vc: Hueco[] = [{ a: [0.8, 3], v: [0.85, 2.45] }, { a: [4.2, 6.4], v: [0.05, 2.4] }]
    pano(t, A, { y0: PB, piso: P, n: N, color: B, vidrio: V, sube: 1, vanos: e(La, va) })
    pano(t, C, { y0: PB, piso: P, n: N - 1, color: B, vidrio: V, sube: 1, vanos: e(Lc, vc) })
    pano(t, A, { y0: 0, piso: PB, n: 1, color: B, vidrio: '#66b5a0', baja: 4, vanos: e(La, [{ a: [1, 3.4], v: [0.3, 3.3] }, { a: [5.2, 8], v: [0.3, 3.3] }]) })
    pano(t, C, { y0: 0, piso: PB, n: 1, color: B, vidrio: '#66b5a0', baja: 4, vanos: e(Lc, [{ a: [0.8, 3], v: [0.9, 3.3] }, { a: [4.2, 6.4], v: [0.9, 3.3] }]) })
    for (const [lado, h, L, n] of [[A, va[0], La, N], [C, vc[1], Lc, N - 1]] as const) {
      const [a0, a1] = e(L, [h])[0].a, m = t.lienzo('liso', lado)
      veces(n, j => { const y = PB + j * P; m.bloque(a0 - 0.2, a1 + 0.2, y - 0.28, y, 0, 1.15, BAR); baranda(m, a0 - 0.15, a1 + 0.15, y, 1.1, BAR) })
    }
    const s = i === 1 ? 1 : -1, h = t.lienzo('liso', s > 0 ? [[W - 3.4, 0.4], [W - 3.4, 3.6]] : [[-W + 3.4, 3.6], [-W + 3.4, 0.4]])
    h.bloque(0, 3.2, -4, H2 + 1, -0.3, 0, '#e4e1da')
    veces(N, j => h.bloque(0.7, 2.5, PB + j * P + 0.9, PB + j * P + 1.9, 0, 0.05, '#b9bbb8'))
  }
  // Caras que dan al hueco, y el fondo
  t.lienzo('liso', frente[2]).bloque(0, 20, -4, H + 1, -0.35, 0, B)
  t.lienzo('liso', atras[0]).bloque(0, 19, -4, H2 + 1, -0.35, 0, B)
  pano(t, atras[2], { y0: PB, piso: P, n: N - 1, color: B, vidrio: V, sube: 1, vanos: [[1.4, 3.8], [5.4, 8], [11, 13.6], [15.2, 17.6]].map(a => ({ a: a as [number, number], v: [0.85, 2.45] })) })
  t.lienzo('liso', atras[2]).bloque(0, 19, -4, PB, -0.35, 0, B)
  t.losa('liso', rect(-W, W, F, 0.4), H + 0.1, '#dad6ce').losa('liso', rect(-W + 0.5, W - 0.5, 0.4, 10.5), H2 + 0.1, '#dad6ce')
  cubo(t.liso, -3.6, 3.6, -3.4, 0.3, H, H + 2.6, B)
}
/** El predio: casa club de teja junto a la alberca, setos, cipreses y la caseta. En ejes de la ciudad. */
function clubAltozano(t: Taller) {
  t.aparte(3207, -5048, 225, c => {
    const B = '#f4f1ea', T = '#b8623f'
    cubo(c.liso, -14, 14, -8, 5, -2.5, 0.05, '#cfc6b6')
    for (const x of [-9.6, -5.2, -0.8]) for (const n of [-3.4, 3]) cubo(c.liso, x - 0.25, x + 0.25, n - 0.25, n + 0.25, 0, 2.8, B)
    c.vidrio.caja(8.4, 0.12, 0.1, 2.7, -5.2, -2.6, '#2f8c6f')
    c.aparte(-5.2, -0.2, 270, q => dosAguas(q.liso, 7.6, 9.6, 0, 1.5, 0, 0, T, 0.5), 2.8)
    cubo(c.liso, -0.5, 5.2, -4, 3.2, -1, 4.6, B)
    cubo(c.liso, 2.3, 2.7, -4.6, -4, -1, 5.6, B)
    cubo(c.liso, 5.2, 9, -2.4, 2.6, -1, 2.9, B)
    c.aparte(7.2, 0.1, 180, q => dosAguas(q.liso, 4.4, 5, 0, 1.5, 0, 0, T, 0.5), 2.9)
    c.lienzo('vidrio', [[0, -4], [5, -4]]).bloque(0.5, 4.6, 2.2, 2.7, 0, 0.04, '#3f4a4a')
    // Alberca ovalada con su andador
    const oval = (rx: number, rz: number) => { const s = new THREE.Shape(); s.absellipse(0, 0, rx, rz, 0, Math.PI * 2); return s }
    c.liso.add(saca(oval(9.6, 5.4), 1.2, 28).rotateX(-Math.PI / 2), '#dccbb6', -2, -1.2, 14.5).add(new THREE.ShapeGeometry(oval(8.5, 4.4), 28).rotateX(-Math.PI / 2), '#2f7fc0', -2, 0.04, 14.5)
    c.liso.add(saca(oval(3.4, 2), 1.2, 18).rotateX(-Math.PI / 2), '#dccbb6', -4.5, -1.16, 8.6).add(new THREE.ShapeGeometry(oval(2.8, 1.5), 18).rotateX(-Math.PI / 2), '#58b3cc', -4.5, 0.08, 8.6)
    for (const [x, n] of [[-12.6, -2], [-11.8, 1], [12, -1]]) cipres(c, x, n, 0, 8)
  })
  // Césped alrededor de la alberca, en los mismos ejes de la casa club
  const R = Math.SQRT1_2
  manto(t, ([[-10, 5.2], [-11.8, 14], [-6, 20.5], [14, 20], [14, 5.2]] as Punto[]).map(([x, z]) => [3207 + R * x - R * z, -5048 - R * x - R * z]), VERDE, 0.16, 5)
  // Setos y árboles al pie de las torres
  for (const [x, y] of [[3209, -5013], [3168, -4997], [3129, -4971]]) t.aparte(x, y, 225, c => {
    for (const s of [-1, 1]) { cubo(c.liso, s * 7 - 2.6, s * 7 + 2.6, -13.6, -12.4, -1.5, 0.8, SETO); cubo(c.liso, s * 13.5 - 0.5, s * 13.5 + 0.5, -8, 6, -1.5, 0.75, SETO) }
    cubo(c.liso, -3.4, 3.4, -13.4, -10.5, -1.5, 0.12, '#a9a49a')
  })
  for (const [x, y, h] of [[3185, -5026, 9], [3189, -5023, 8.5], [3145, -5000, 9], [3150, -5003, 8], [3112, -4990, 8.5], [3190, -4985, 7]]) cipres(t, x, y, t.suelo(x, y), h)
  for (const [x, y, h] of [[3226, -5036, 8], [3147, -4975, 7], [3188, -4999, 6.5]]) arbol(t, x, y, t.suelo(x, y), h)
}

// ── Torre Vivalto ─────────────────────────────────────────────────

function vivalto(t: Taller) {
  const B = '#d8ccbb', C2 = '#cbbfae', V = '#8fa3a6', PB = 5.4, P = 3.05, F = -6, piso = (n: number) => PB + P * n
  // Cuatro tramos, cada uno más bajo hacia el oriente. El fondo es cóncavo, con un ala en cada punta
  const tramos: { c: Punto[]; n: number }[] = [
    { c: [[-24, F], [-3, F], [-3, 6.5], [-8, 10.5], [-24, 10.5]], n: 19 },
    { c: [[-3, F], [6, F], [6, 5.5], [-3, 6.5]], n: 18 },
    { c: [[6, F], [19, F], [19, 9.5], [11, 9.5], [6, 5.5]], n: 17 },
    { c: [[19, F], [24.5, F], [24.5, 6], [19, 9.5]], n: 15 },
  ]
  tramos.forEach(({ c, n }, k) => {
    const H = piso(n)
    lados(c).forEach((l, i) => {
      const m = t.lienzo('muro', l), L = m.largo, junta = Math.abs(l[0][0] - l[1][0]) < 0.01 && Math.abs(l[0][0]) < 20, y0 = { y0: PB, piso: P, n, color: B, vidrio: V, k: 'muro' as Clase, sube: 1.1 }
      if (i === 0) {
        const vanos: Hueco[] = [[{ a: [0.6, 5.9], v: [1.15, 2.75], hondo: 0.05 }, { a: [6.1, 20.4], v: [0, 2.6], hondo: 0.9 }], [{ a: [0.9, 4.2], v: [0.95, 2.45] }, { a: [5.4, 7.8], v: [0.95, 2.45] }], [{ a: [0.2, 1.7], v: [0.95, 2.45], hondo: 0.5, vidrio: '#4d5a5e' }, { a: [2, 12.7], v: [0, 2.6], hondo: 0.9 }], [{ a: [1.2, 3.4], v: [0.95, 2.45] }]][k] as Hueco[]
        pano(t, l, { ...y0, vanos })
      } else if (junta) m.bloque(0, L, H - P * 3, H + 1.1, -0.35, 0, B)
      else if (k === 0 && i === 4) pano(t, l, { ...y0, color: C2, vanos: [{ a: [L - 2.4, L - 1.3], v: [0.8, 2.4], hondo: 0.7, vidrio: '#4a5458' }] })
      else {
        const q = Math.max(1, Math.round(L / 4)), w = L / q
        pano(t, l, { ...y0, color: k === 0 && i === 3 ? '#c2bbb0' : B, vanos: Array.from({ length: q }, (_, j) => ({ a: [w * (j + 0.5) - (j % 2 ? 0.45 : 1.15), w * (j + 0.5) + (j % 2 ? 0.45 : 1.15)] as [number, number], v: [0.95, 2.35] as [number, number] })) })
      }
      // Vestíbulo de doble altura, de cristal metido entre columnas
      if (!junta) {
        const v = t.lienzo('vidrio', l), testero = k === 0 && (i === 4 || i === 3) || k === 3 && i === 1
        if (testero) m.bloque(0, L, -4, PB, -0.35, 0, k ? B : '#c2bbb0')
        else { v.bloque(0, L, 0, PB, -0.9, -0.7, '#9fb4b5'); m.bloque(0, L, -4, 0.15, -0.6, 0, C2).bloque(0, L, PB - 0.7, PB, -0.8, 0, B); const q = Math.max(1, Math.round(L / 6)); for (let j = 0; j <= q; j++) m.bloque(Math.max(0, L * j / q - 0.35), Math.min(L, L * j / q + 0.35), 0, PB, -0.8, -0.05, B) }
      }
    })
    t.losa('muro', c, H + 0.1, '#bdb2a2')
  })
  cubo(t.muro, -16, -7, 0, 7, piso(19), piso(19) + 3.4, B); cubo(t.muro, 9, 15, 0, 6, piso(17), piso(17) + 2.8, B)
  // Balcones de antepecho macizo: el corrido de la izquierda y la pila de la derecha
  const f = t.lienzo('muro', [[-24, F], [24.5, F]]), g = t.lienzo('vidrio', [[-24, F], [24.5, F]])
  veces(19, i => {
    const y = piso(i)
    f.bloque(0.4, 20.6, y - 0.3, y + 1.15, 1.35, 1.6, B).bloque(0.4, 20.6, y - 0.3, y, 0, 1.35, '#c9beae').bloque(0.4, 0.65, y, y + 1.15, 0, 1.35, B).bloque(20.35, 20.6, y, y + 1.15, 0, 1.35, B)
    // El primer tramo está cerrado con cristal al paño del antepecho
    g.bloque(0.5, 5.9, y + 1.15, y + P - 0.3, 1.38, 1.5, '#7e9296')
    f.bloque(13.4, 13.8, y, y + P - 0.3, -0.8, 0.9, '#b89f88')
    if (i > 16) return
    f.bloque(31.9, 42.8, y - 0.3, y + 1.1, 1.55, 1.8, B).bloque(31.9, 42.8, y - 0.3, y, 0, 1.55, '#c9beae').bloque(31.9, 32.15, y, y + 1.1, 0, 1.55, B).bloque(42.55, 42.8, y, y + 1.1, 0, 1.55, B)
    g.bloque(37.4, 42.6, y + 1.1, y + P - 0.3, 1.58, 1.7, '#7e9296')
  })
  // Terraza corrida del primer piso, con lamas por debajo
  f.bloque(-0.3, 48.7, PB - 1.5, PB + 0.2, 2.2, 2.6, B).bloque(-0.3, 48.7, PB - 0.3, PB - 0.05, 0, 2.2, '#c9beae')
  g.bloque(20.8, 48.5, PB + 0.2, PB + 0.75, 2.45, 2.5, '#b7cfd0')
  veces(40, i => f.bloque(0.6 + i * 1.2, 0.72 + i * 1.2, PB - 1.1, PB - 0.3, 0.1, 2.2, '#a39b8e'))
}
function predioVivalto(t: Taller) {
  const PIEDRA_V = '#a39482', HIEDRA = '#87584c', frente = -15.5
  // Plataforma con muros de contención de piedra; la escalera y la cochera la cortan al frente
  const c: Punto[] = [[-33, frente], [32, frente], [32, 13.5], [-33, 13.5]]
  lados(c).forEach((l, i) => {
    const m = t.lienzo('tosco', l), L = m.largo
    if (i) return void m.bloque(0, L, -8, 0.9, -0.6, 0, PIEDRA_V)
    m.bloque(0, 33.6, -8, 1.7, -0.7, 0, PIEDRA_V).bloque(39.4, L, -8, 1.1, -0.7, 0.6, PIEDRA_V)
    const p = t.lienzo('liso', l), ramas = (a0: number, a1: number, y1: number, f0: number) => { let a = a0; for (let j = 0; a < a1; j++) { const w = 1.1 + (j * 7 % 5) * 0.35, h = 0.35 * (j * 5 % 4); p.pon(copa(w * 0.8, 1.5 + h * 0.5, j), j % 3 ? HIEDRA : j % 2 ? '#7a6350' : '#94655a', a + w / 2, y1 - 1.6 - h, f0 - 0.3); a += w } }
    ramas(1, 28.5, -0.2, 0.1); ramas(40.5, 52.5, 1, 0.7); ramas(56, 60.5, 1, 0.7)
    p.bloque(29.3, 33, -5, -0.4, 0.02, 0.1, '#7a4c33'); veces(5, j => p.bloque(29.3, 33, -0.5 - j * 0.85, -0.44 - j * 0.85, 0.1, 0.13, '#5f3925'))
    veces(6, j => p.bloque(53.1, 55.6, -2.4 + j * 0.4, -2.2 + j * 0.4, 0.61, 0.7, '#8d8478'))
    p.bloque(61, 64.6, -5, -1, 0.61, 0.66, '#2f2d2b')
    veces(16, j => m.bloque(33.6, 39.4, -8, -j * 0.28 - 0.14, -0.6 - (15 - j) * 0.33 + 1.9, -0.27 - (15 - j) * 0.33 + 1.9, '#cdbfa9'))
    veces(15, j => p.pon(copa(0.9, 0.7, j), hoja('#4f6b3a'), 1.5 + j * 2.1, 1.9, -1.4))
  })
  t.losa('liso', c, 0, '#c4bcae')
  for (const [x0, x1, n0, n1] of [[-32, -25.6, frente + 1, 12.8], [-24, -3, 11.4, 12.9], [-24, 5, frente + 1, frente + 5.4]]) cubo(t.liso, x0, x1, n0, n1, -0.5, 0.1, VERDE)
  arbol(t, -29, 6, 0, 7); arbol(t, 28.5, 4, 0, 6)
}

// ── Torres Krea ───────────────────────────────────────────────────

/** Basamento negro, siete pisos blancos y corona topo. El frente mira al poniente: dos cuerpos con un hueco hondo entre ellos. */
function krea(t: Taller) {
  const N = '#2b2c2f', B = '#efefec', T = '#a0948a', V = '#77868c', NE = '#1f2022', PB = 5, P = 3.3, Y1 = PB + 2 * P, Y2 = Y1 + 7 * P, H = Y2 + P + 1.1, F = -11, G = 10.5
  type Tramo = { l: Lado; vanos: Hueco[]; a0?: number; a1?: number }
  const alza = ({ l, vanos }: Tramo, desde = 0, topo = Y2) => {
    if (!desde) pano(t, l, { y0: 0, piso: PB, n: 1, color: N, vidrio: '#58686e', baja: 6, vanos: vanos.filter(v => v.a[1] - v.a[0] > 2).map(v => ({ a: v.a, v: [0.2, 3.3], hondo: 0.4 })) })
    if (desde < Y1) pano(t, l, { y0: PB, piso: P, n: 2, color: N, vidrio: V, vanos: vanos.map(v => v.vidrio ? { ...v, v: [0.5, 2.7] as [number, number] } : v) })
    pano(t, l, { y0: Y1, piso: P, n: 7, color: B, vidrio: V, vanos })
    pano(t, l, { y0: topo, piso: P, n: 1, color: T, vidrio: V, sube: 1.1, vanos })
    // Corona topo que baja un poco sobre el último piso blanco
    const m = t.lienzo('liso', l); let x = 0
    for (const v of [...vanos].sort((p, q) => p.a[0] - q.a[0])) { m.bloque(x, v.a[0], topo - 0.75, topo, 0, 0.07, T); x = v.a[1] }
    m.bloque(x, m.largo, topo - 0.75, topo, 0, 0.07, T)
    // Terrazas: losa delgada negra, plafón y barandal de cristal
    const g = t.lienzo('vidrio', l)
    for (const v of vanos) if ((v.hondo ?? 0) > 1) veces(10, i => {
      const y = PB + i * P, sale = i > 2 && i < 9 ? 0.75 : 0
      if (sale) m.bloque(v.a[0] - 0.35, v.a[1] + 0.35, y - 0.2, y, -0.2, sale, NE)
      m.bloque(v.a[0], v.a[1], y + P - 0.62, y + P - 0.4, -1.1, -0.1, NE)
      g.bloque(v.a[0] - (sale ? 0.3 : 0), v.a[1] + (sale ? 0.3 : 0), y, y + 1, sale - 0.08, sale - 0.03, '#687579')
      if (sale) for (const a of [v.a[0] - 0.3, v.a[1] + 0.25]) g.bloque(a, a + 0.05, y, y + 1, 0, sale - 0.08, '#687579')
    })
    // Entrepaños negros: las ventanas del costado se leen como una sola cinta
    for (const v of vanos) if (v.vidrio) veces(8, i => m.bloque(v.a[0], v.a[1], Y1 + i * P - 0.5, Y1 + i * P + 0.55, 0, 0.06, NE))
  }
  const terraza = (a0: number, a1: number): Hueco => ({ a: [a0, a1], v: [0, 2.7], hondo: 1.2 }), chica = (a: number): Hueco => ({ a: [a, a + 1.4], v: [0.95, 2.35], hondo: 0.1 })
  const costado: Hueco[] = [terraza(3.2, 6.3), terraza(6.8, 9.4), chica(10.9), { a: [15.6, 18.9], v: [0.55, 2.8], hondo: 0.2, vidrio: '#6f8087' }]
  const [frenteN, , fondoN, norte] = cuatro(-14, -6.8, F, G), [frenteS, sur] = cuatro(5.5, 14, F, G)
  alza({ l: norte, vanos: costado }); alza({ l: sur, vanos: espejo(21.5, costado) })
  alza({ l: frenteN, vanos: [terraza(1, 6.3)] }); alza({ l: frenteS, vanos: [terraza(2.4, 7.6)] })
  // Cuerpo central: muro blanco remetido, con la caja topo que vuela sobre él en los cinco pisos altos
  alza({ l: [[-6.8, F + 2], [1.2, F + 2]], vanos: [chica(1), terraza(4, 7.4)] })
  const caja: Lado = [[-6.8, F + 0.7], [1.6, F + 0.7]], yc = Y1 + 3 * P, k = t.lienzo('liso', caja)
  pano(t, caja, { y0: yc, piso: P, n: 5, color: T, vidrio: V, sube: 1.1, vanos: [{ a: [0.2, 4.6], v: [0.75, 2.75], hondo: 0.6 }, { a: [4.9, 7.8], v: [0.55, 2.8], hondo: 0.12 }] })
  k.bloque(0, 8.4, yc - 0.35, yc, -1.4, 0, T); cubo(t.liso, 1.25, 1.6, F + 0.7, F + 2.3, yc - 0.35, H, T)
  // El hueco hondo y los muros que lo cierran
  const liso = (l: Lado) => { const m = t.lienzo('liso', l); m.bloque(0, m.largo, -6, Y1, -0.35, 0, N).bloque(0, m.largo, Y1, Y2 - 0.75, -0.35, 0, B).bloque(0, m.largo, Y2 - 0.75, H, -0.35, 0, T) }
  liso([[1.2, F + 2.06], [1.2, -4]]); liso([[5.5, -4], [5.5, F + 0.06]]); alza({ l: [[1.2, -4], [5.5, -4]], vanos: [chica(1.4)] })
  cubo(t.liso, -6.8, 5.5, F + 0.6, -4, PB - 0.4, PB + P - 0.5, N); t.lienzo('vidrio', [[-6.8, F + 0.6], [5.5, F + 0.6]]).bloque(0.3, 12, PB + 0.4, PB + 2.2, 0, 0.05, '#5a696e'); cubo(t.liso, -6.8, 5.5, F + 0.62, F + 1.4, -6, PB - 0.4, N)
  // Oriente, sin foto: la misma solución que el frente, sin el hueco
  alza({ l: [[14, G], [-6.8, G]], vanos: [terraza(1.6, 6.4), chica(8), chica(11.5), chica(15)] }); alza({ l: fondoN, vanos: [terraza(1.6, 6)] })
  t.losa('liso', [[-14, F], [-6.8, F], [-6.8, F + 0.7], [1.6, F + 0.7], [1.6, -4], [5.5, -4], [5.5, F], [14, F], [14, G], [-14, G]], H - 1, '#8d857c')
  cubo(t.liso, -4, 4, -1, 5, H - 1, H + 2, T)
}
function terrazaKrea(t: Taller) {
  // Explanada entre las torres y franja de jardín hacia la avenida
  manto(t, [[1478.5, -3480.5], [1515.5, -3484.5], [1514, -3514], [1506.5, -3556], [1478.5, -3556], [1481.5, -3531], [1483.5, -3514], [1478.5, -3513]], '#bdb7ac', 0.16)
  // Terraza con alberca al sur de la segunda torre
  t.aparte(1492, -3568, 278, c => {
    cubo(c.liso, -11, 14, -7.5, 8.5, -5, 0.1, '#c8c2b8')
    cubo(c.liso, -4, 13.5, -5.5, 1.2, -1, 0.2, '#b9835a')
    cubo(c.liso, -3, 12.5, -4.4, 0.2, -1, 0.3, '#a8a49c'); cubo(c.liso, -2.4, 11.9, -3.8, -0.4, -1, 0.34, '#1f5fb0')
    cubo(c.liso, -10.6, -7, -6, 7.8, -3, 3.2, '#f0eee9'); cubo(c.liso, -11, -4.6, -6.4, 8.2, 3.2, 3.5, '#2b2c2f')
    cubo(c.liso, -7, 13.6, 7.5, 7.8, -3, 3, '#f0eee9'); cubo(c.liso, -7, 13.8, 3.9, 8.1, 3, 3.25, '#2b2c2f')
    for (const x of [-1, 5, 11]) cubo(c.liso, x - 0.1, x + 0.1, 4.1, 4.3, 0, 3, '#2b2c2f')
    cubo(c.liso, -11, 14, -7.6, -7.2, -5, 2.4, SETO); cubo(c.liso, 13.6, 14, -7.5, 8.5, -5, 2.4, '#efeeea')
  }, t.suelo(1492, -3568) + 0.6)
}

// ── Condominio Vista Camelinas ────────────────────────────────────

type Azul = { muro: string; pilon: string }
/** Un bloque de siete pisos. El frente de jardín y el de calle son iguales: cuerpo gris al centro, balcones y pilones azules. */
function vistaCamelinas(t: Taller, { muro, pilon }: Azul) {
  const G = '#d3d5d5', P = 2.95, N = 7, H = P * N + 0.4, V = '#69a08f', M = '#a9aeb1', D = 9.2
  for (const lado of [0, 1]) {
    const q = (x: number, n: number): Punto => lado ? [-x, -n] : [x, n], a = (x: number) => x + 12.8
    // Muro azul detrás de los balcones
    const l: Lado = [q(-12.8, -D), q(12.8, -D)], m = t.lienzo('liso', l)
    pano(t, l, { y0: 0.4, piso: P, n: N, color: muro, vidrio: V, baja: 5, sube: 0.9, vanos: [-1, 1].flatMap(s => { const b = a(s * 7.9); return [{ a: [b - 2.3, b - 0.1], v: [0.05, 2.5] }, { a: [b + 0.5, b + 2.3], v: [0.05, 2.5] }] as Hueco[] }) })
    // Cuerpo central de placas grises, en tres planos que hacen la curva
    const K: Punto[] = [[-5.4, -D - 0.6], [-1.9, -D - 1.9], [1.9, -D - 1.9], [5.4, -D - 0.6]]
    veces(3, i => {
      const s: Lado = [q(...K[i]), q(...K[i + 1])], L = Math.hypot(K[i + 1][0] - K[i][0], K[i + 1][1] - K[i][1])
      pano(t, s, { y0: 0.4, piso: P, n: N, color: G, k: 'muro', vidrio: V, baja: 5, sube: 1.7, vanos: [{ a: i === 1 ? [0.55, L - 0.55] : i ? [0, L - 1.1] : [1.1, L], v: [1, 2.25] }] })
    })
    for (const s of [0, 1]) { const e: Lado = s ? [q(5.4, -D - 0.6), q(5.4, -D + 1)] : [q(-5.4, -D + 1), q(-5.4, -D - 0.6)]; t.lienzo('muro', e).bloque(0, 1.6, -5, H + 1.7, -0.35, 0, G) }
    placa(t.muro, [...K.map(p => q(...p)), q(5.4, -D + 1), q(-5.4, -D + 1)], H + 1.05, H + 1.25, G)
    for (const s of [-1, 1]) {
      // Pilón azul de toda la altura y losas de balcón que se abren hacia él
      const c = a(s * 11.6); m.bloque(c - 1.2, c + 1.2, -5, H + 0.95, 0, 1.75, pilon)
      const x0 = a(s * 5.4), x1 = a(s * 10.4), [b0, b1] = [Math.min(x0, x1), Math.max(x0, x1)]
      for (let i = 0; i <= N; i++) {
        const y = 0.4 + i * P, w = b1 - b0, arco = [0, 0.3, 0.6, 0.85, 1].map(u => { const k = s > 0 ? 1 - u : u; return [k * w, 0.9 + 0.75 * Math.sin((s > 0 ? 1 - k : k) * Math.PI / 2)] }).sort((p, r) => p[0] - r[0])
        m.pon(saca(figura([[0, 0], ...arco, [w, 0]]), 0.24).rotateX(Math.PI / 2), i === N ? pilon : muro, b0, y, 0)
        if (i < N) baranda(m, b0 + 0.05, b1 - 0.05, y, 1.15, M, [0.3, 0.5, 0.7, 1])
      }
    }
  }
  // Costados: testero gris saliente con balcones angostos en las esquinas
  for (const s of [-1, 1]) {
    const lateral: Lado = s > 0 ? [[12.8, -D], [12.8, D]] : [[-12.8, D], [-12.8, -D]], x = s * 12.8, X = s * 15
    t.lienzo('liso', lateral).bloque(0, 2 * D, -5, H + 0.9, -0.35, 0, muro)
    const m = t.muro; cubo(m, Math.min(x, X), Math.max(x, X), -4.7, 4.7, -5, H + 0.5, '#c4c7c8')
    for (const e of [-1, 1]) for (let i = 0; i <= N; i++) {
      const y = 0.4 + i * P, z0 = e * 4.7, z1 = e * 7.6
      cubo(t.liso, Math.min(x, X), Math.max(x, X), Math.min(z0, z1), Math.max(z0, z1), y - 0.22, y, i === N ? pilon : muro)
      if (i === N) continue
      const p: Punto[] = [[x, z1], [X, z1], [X, z0]]
      for (let j = 1; j < 3; j++) for (const h of [0.4, 0.7, 1]) viga(t.liso, [...p[j - 1], y + h], [...p[j], y + h], 0.05, 0.05, M)
      t.vidrio.caja(0.06, 2, y + 0.05, y + 2.4, x + s * 0.03, -(z0 + z1) / 2, V)
    }
  }
  // Azotea de barro, con el cubo blanco de la escalera y sus muretes rojos
  t.losa('liso', [[-12.8, -D], [12.8, -D], [12.8, D], [-12.8, D]], H + 0.3, '#a8705c')
  cubo(t.liso, -3.2, 3.2, -3, 3, H + 0.3, H + 6, '#f1f0ec'); cubo(t.liso, -1.6, 1.6, 3, 5, H + 0.3, H + 3, '#f1f0ec')
  for (const [x0, x1, n0, n1] of [[-11, -4, 3.4, 3.7], [4, 11, -3.7, -3.4], [-7.6, -7.3, -7, 3.4], [7.3, 7.6, -3.4, 7]]) cubo(t.liso, x0, x1, n0, n1, H + 0.3, H + 1.9, '#a07468')
  for (const s of [-1, 1]) { cubo(t.liso, s * 9.5 - 1.8, s * 9.5 + 1.8, s * 4 - 1.6, s * 4 + 1.6, H + 2.6, H + 2.75, '#e8d9b8'); for (const x of [-1.7, 1.7]) for (const n of [-1.5, 1.5]) cubo(t.liso, s * 9.5 + x - 0.06, s * 9.5 + x + 0.06, s * 4 + n - 0.06, s * 4 + n + 0.06, H + 0.3, H + 2.6, '#f1f0ec') }
}
const BLOQUES_VISTA: [number, number, Azul][] = [[850.7, -2183.9, { muro: '#86b1dc', pilon: '#7aaee0' }], [850.4, -2218.7, { muro: '#6ba0d6', pilon: '#5f9bd8' }], [849.2, -2253.4, { muro: '#5b70ae', pilon: '#5f80c6' }]]
function jardinVista(t: Taller) {
  // Andador de piedra, espejo de agua, hilera de cipreses y barda hacia el parque
  manto(t, [[859, -2271], [872.2, -2271], [873.2, -2167], [860.4, -2167]], '#c9c4ba', 0.2)
  manto(t, [[867.2, -2270], [868.5, -2270], [869.3, -2167], [868, -2167]], '#8a8b8a', 0.24)
  for (const y0 of [-2268, -2233.5, -2199]) for (const [a, b] of [[0.5, 9], [19.5, 28]]) { const x = 863.4 + (y0 + 2268) * 0.012, y = t.suelo(x, y0 + (a + b) / 2); cubo(t.liso, x - 0.75, x + 0.75, y0 + a, y0 + b, y - 1.5, y + 0.55, '#c3beb4'); veces(6, i => t.liso.add(copa(0.75, 0.6, i + a), hoja(i % 3 ? '#5f7d3c' : '#b0a83c'), x, y + 0.75, -(y0 + a + 0.7 + i * (b - a - 1.4) / 5))) }
  const y = t.suelo(870, -2236), agua: Punto[] = Array.from({ length: 13 }, (_, i) => [871.4 - 3.6 * Math.sin(i / 12 * Math.PI), -2249 + 26 * i / 12])
  placa(t.liso, agua.map(([a, b]) => [a - (a < 871 ? 0.4 : 0), b]), y - 1.5, y + 0.45, '#c3beb4')
  placa(t.liso, agua, y, y + 0.48, '#4fae9c')
  barda(t, 'muro', [[873.4, -2272], [874.4, -2166]], 1.9, '#b6b7b4', 0.3)
  veces(17, i => cipres(t, 873 + i * 0.055, -2268 + i * 6.1, t.suelo(873, -2268 + i * 6.1), 9.5 + (i * 7 % 5) * 0.9))
}

// ── Torre Bach ────────────────────────────────────────────────────

function bach(t: Taller) {
  const B = '#f4f4f1', P = 3.2, N = 8, y0 = 1.2, H = y0 + P * N, T = H + P, F = -6.8, G = 9.6, X0 = -10, X1 = 11, L = 21
  const [frente, der, fondo, izq] = cuatro(X0, X1, F, G), l = t.lienzo('liso', frente), v = t.lienzo('vidrio', frente)
  const ala: Hueco[] = [{ a: [0.7, 2.6], v: [0.7, 2.3] }, { a: [3.6, 5.9], v: [0.05, 2.3] }]
  pano(t, frente, { y0, piso: P, n: N, color: B, vidrio: '#4f9d8f', baja: 9, vanos: [...ala, ...espejo(L, ala)] })
  // Bahía convexa de cristal verde en toda la altura
  const R = 5.6, w = 3.75, a0 = Math.asin(w / R), cz = Math.sqrt(R * R - w * w), curva = (r: number) => { const s = new THREE.Shape(); s.absarc(0, -cz, r, Math.PI / 2 - a0, Math.PI / 2 + a0, false); s.closePath(); return s }
  // Con los ejes del lienzo, la figura en planta va de a y f
  const tiende = (s: THREE.Shape, y: number, h: number, m: 'vidrio' | 'liso', k: string) => (m === 'liso' ? l : v).pon(saca(s, h, 12).rotateX(Math.PI / 2), k, 10.5, y + h, 0)
  tiende(curva(R), y0 - 6, T + 0.7 - y0 + 6, 'vidrio', '#5fae9c')
  for (let i = 0; i <= N + 1; i++) tiende(curva(R + 0.07), y0 + i * P - 0.5, 0.9, 'vidrio', i % 2 ? '#8cc9bb' : '#74bcac')
  tiende(curva(R + 0.14), T + 0.7, 0.25, 'liso', '#dfe3e1')
  // Balcones de losa curva en las alas
  for (const s of [0, 1]) veces(N, i => {
    const y = y0 + i * P, b0 = s ? L - 6.6 : 0.3, w = 6.3, p = Array.from({ length: 7 }, (_, j) => [w * j / 6, 0.45 + 0.75 * Math.sin((s ? 1 - j / 6 : j / 6) * Math.PI * 0.62)])
    l.pon(saca(figura([[0, 0], ...p, [w, 0]]), 0.24).rotateX(Math.PI / 2), B, b0, y, 0)
    baranda(l, b0 + 0.1, b0 + w - 0.1, y, 0.75, '#9aa0a2', [0.45, 0.72, 1])
  })
  // Costados y fondo: ventanas sueltas (el sur no se ve en las fotos)
  for (const q of [der, izq]) pano(t, q, { y0, piso: P, n: N, color: B, vidrio: '#4f9d8f', baja: 9, vanos: [{ a: [2.2, 3.8], v: [0.9, 2.2] }, { a: [7.4, 9], v: [0.9, 2.2] }, { a: [12.4, 14], v: [0.9, 2.2] }] })
  pano(t, fondo, { y0, piso: P, n: N, color: B, vidrio: '#4f9d8f', baja: 9, vanos: [[1.4, 4], [6, 8.4], [12.6, 15], [17, 19.6]].map(a => ({ a: a as [number, number], v: [0.7, 2.3] })) })
  // Último nivel: marco abierto alrededor de la terraza con alberca y salón de cristal
  t.losa('liso', rect(X0, X1, F, G), H, '#d9d9d6')
  for (const q of [frente, der, fondo, izq]) {
    const m = t.lienzo('liso', q), g = t.lienzo('vidrio', q), e = m.largo, n = Math.round(e / 6)
    m.bloque(0, e, H, H + 0.7, -0.35, 0, B).bloque(0, e, T - 0.5, T + 0.6, -0.95, 0, B); g.bloque(0.3, e - 0.3, H + 0.7, H + 1.35, -0.2, -0.15, '#6fc1b4')
    for (let i = 0; i <= n; i++) m.bloque(Math.max(0, e * i / n - 0.45), Math.min(e, e * i / n + 0.45), H, T, -0.95, 0, B)
  }
  cubo(t.vidrio, X0 + 2, X1 - 2, 3, G - 1, H, T - 0.4, '#5c7f7c'); cubo(t.liso, X0 + 1.6, X1 - 1.6, 2.6, G - 0.6, T - 0.4, T + 0.3, B)
  cubo(t.liso, 3.6, 9, -4.6, -1.4, H, H + 0.9, '#c9ccca'); cubo(t.liso, 4, 8.6, -4.2, -1.8, H, H + 0.94, '#3f8f9d')
  // Cochera sobre la calle, con cuatro portones, y encima el cobertizo de cuatro medios cañones
  const z = -22.4, y = -2.5, c = t.lienzo('liso', [[X0, z], [X1, z]]), D = '#55585b'
  cubo(t.liso, X0, X1, z + 0.4, F - 1.8, -7, 1, '#e9e8e4')
  c.bloque(0, 3.6, -7, 1.3, -0.4, 0.05, B).bloque(0.7, 2.9, y, y + 2.7, 0.05, 0.1, '#dcdcd8').bloque(3.6, L, y + 2.7, 1.3, -0.4, 0.1, D).bloque(3.6, L, -7, y + 0.05, -0.4, 0, D)
  veces(5, i => c.bloque(3.6 + i * 4.25, 4 + i * 4.25, y, y + 2.7, -0.4, 0.1, D))
  veces(4, i => { const a = 4 + i * 4.25; c.bloque(a, a + 3.85, y, y + 2.7, -0.4, -0.12, '#eeeeea'); for (const h of [0.65, 1.3, 1.95]) c.bloque(a, a + 3.85, y + h - 0.02, y + h + 0.02, -0.12, -0.09, '#c4c4bf') })
  c.pon(new THREE.CylinderGeometry(0.5, 0.5, L - 3.4, 10, 1, false).rotateZ(Math.PI / 2), '#b9bcbb', (L + 3.4) / 2, 1.05, 0.4)
  const paso = L / 4
  veces(4, i => {
    const x = X0 + paso * (i + 0.5), n0 = z + 1.2, n1 = F - 2.6, techo = 3.6
    boveda(t.vidrio, paso - 0.1, 1.7, techo, -n1, -n0, '#a9b3b1', { x, grueso: 0.08 })
    for (let j = 0; j < 4; j++) {
      const n = n0 + (n1 - n0) * j / 3, r = paso / 2 - 0.05
      t.liso.add(new THREE.TorusGeometry(r, 0.07, 4, 12, Math.PI).scale(1, 1.7 / r, 1), '#fbfbf8', x, techo + 0.05, -n).add(new THREE.TorusGeometry(r - 0.35, 0.05, 4, 10, Math.PI).scale(1, 1.35 / (r - 0.35), 1), '#fbfbf8', x, techo + 0.02, -n)
      cubo(t.liso, x - r, x + r, n - 0.05, n + 0.05, techo - 0.12, techo, '#fbfbf8')
      veces(5, k => { const a = Math.PI * (k + 0.5) / 5, b = Math.PI * (k + 1) / 5.5; viga(t.liso, [x + Math.cos(a) * r, n, techo + Math.sin(a) * 1.7], [x + Math.cos(b) * (r - 0.35), n, techo + Math.sin(b) * 1.35], 0.05, 0.05, '#fbfbf8') })
      if (!i) for (let k = 0; k < 5; k++) t.liso.caja(0.16, 0.16, 0.6, techo, X0 + 0.1 + (L - 0.2) * k / 4, -n, '#fbfbf8')
    }
  })
}

// ── Las Tijeras ───────────────────────────────────────────────────

/** Dos piernas de vigas de caja que se cruzan; cada una acaba en un rombo hueco. */
function tijeras(t: Taller) {
  const K = '#3d6b82', y = 0.45, m = t.liso, A: Punto[] = [[1, 0.17], [1, 1.9], [-0.22, 3.4], [-0.2, 8.25]], B: Punto[] = [[1.16, 0.17], [-0.3, 0.17], [-1.45, 0.95], [-0.25, 5.1], [0.55, 8.2]]
  const pierna = (p: Punto[], f: number, k: string) => { for (let i = 1; i < p.length; i++) { const [u, v] = [p[i - 1], p[i]], d = Math.hypot(v[0] - u[0], v[1] - u[1]), e = 0.1 / d; viga(m, [u[0] - (v[0] - u[0]) * e, f, y + u[1] - (v[1] - u[1]) * e], [v[0] + (v[0] - u[0]) * e, f, y + v[1] + (v[1] - u[1]) * e], 0.34, 0.34, k) } }
  pierna(A, -0.18, K); pierna(B, 0.18, '#355f75')
  for (const [x, f, s, k] of [[-0.2, -0.18, -1, K], [0.55, 0.18, 1, '#355f75']] as const) {
    const cuello: P3 = [x, f, y + 8.2], fuera: P3 = [x + s * 0.36, f, y + 8.95], dentro: P3 = [x - s * 0.08, f, y + 8.95], punta: P3 = [x + s * 0.05, f, y + 9.95]
    for (const [p, q] of [[cuello, fuera], [fuera, punta], [cuello, dentro], [dentro, punta]]) viga(m, p, q, 0.3, 0.13, k)
  }
  for (const x of [-0.3, 0.15, 0.6, 1.05]) for (const s of [-1, 1]) viga(m, [x, s * 0.12, y + 0.05], [x + s * 0.12, s * 0.3, -0.4], 0.07, 0.07, '#1e1e20')
  cubo(m, -0.6, 1.35, -0.5, 0.5, -1.2, 0.12, '#b3ada2')
}
/** El camellón entre las dos calzadas de Fray Sebastián de Aparicio, con guarnición, jacarandas y poste. */
function camellonTijeras(t: Taller) {
  const c: Punto[] = [[3164.8, 461.1], [3168.4, 461.3], [3183.6, 468.3], [3196.5, 474.4], [3195.8, 475], [3178, 468.2], [3164.4, 462.9]]
  barda(t, 'liso', [...c, c[0]], 0.22, '#d9c069', 0.22); manto(t, c, '#a59b7c', 0.17, 5)
  for (const [x, y, h] of [[3177.8, 466.9, 7.5], [3183.3, 469.2, 7], [3189, 471.7, 6.5]]) arbol(t, x, y, t.suelo(x, y), h)
  t.liso.prisma(0.16, 7, t.suelo(3166, 462) - 1, t.suelo(3166, 462) + 8.5, 3166, -462.1, '#a09c94', 0.1)
}

// ── Antigua capilla de Santiaguito ────────────────────────────────

/** Medidas de la planta acotada de la tesis: la puerta en el origen y el atrio al sur y al oriente. */
function santiaguito(t: Taller) {
  const ROSA = '#deb0ab', S = '#d6ae9e', M = '#c99f8e', H = 5.7, W = 3.9, L = 18.3, TECHO = '#9c8b7e', humedo = '#b59d8c', BLANCO = '#efeee8'
  const [frente, este, norte, oeste] = cuatro(-W, W, 0, L)
  // Los costados arrancan detrás de la portada, que da vuelta en la esquina
  for (const [l, a0, a1] of [[este, 0.65, L], [oeste, 0, L - 0.65]] as const) { t.lienzo('liso', l).bloque(a0, a1, -2, H + 0.4, -0.7, 0, ROSA); t.lienzo('tosco', l).bloque(a0, a1, -2, 0.75, 0, 0.05, humedo) }
  t.lienzo('tosco', norte).bloque(0, 2 * W, -2, 0.75, 0, 0.05, humedo)
  t.lienzo('liso', norte).bloque(0, 2 * W, -2, H + 0.4, -0.7, 0, ROSA)
  const c = t.lienzo('cantera', frente), a = W
  // Frente de sillares: arco entre pilastras chicas, y un par mayor con entablamento
  const f = figura([[0, -2], [2 * W, -2], [2 * W, H + 0.5], [0, H + 0.5]]); f.holes.push(huecoDe(a, 0.5, 1.9, 3.2))
  c.pon(saca(f, 0.7), S, 0, 0, -0.7)
  c.pon(new THREE.ShapeGeometry(arcoDe(1.9, 3.2), 12), '#4a2a22', a, 0.5, -0.35).bloque(a - 0.03, a + 0.03, 0.5, 3.6, -0.35, -0.3, '#2c1813')
  for (const s of [-1, 1]) {
    for (const h of [0.8, 1.6, 2.4]) c.bloque(a + s * 0.5 - 0.33, a + s * 0.5 + 0.33, h, h + 0.6, -0.35, -0.3, '#5c372c')
    c.bloque(a + s * 1.15 - 0.17, a + s * 1.15 + 0.17, 0.5, 2.7, 0, 0.14, M).bloque(a + s * 1.15 - 0.22, a + s * 1.15 + 0.22, 2.55, 2.78, 0, 0.2, M)
    c.pilastra(a + s * 1.75, 0.3, 4.2, 0.42, M, 0.22)
    c.pon(new THREE.ConeGeometry(0.17, 0.7, 6), M, a + s * 1.75, 5.25, 0.2)
  }
  c.pon(saca(aro(0.95, 1.24), 0.14), M, a, 2.75, 0).bloque(a - 0.15, a + 0.15, 3.65, 4.1, 0, 0.24, M)
  c.bloque(a - 2.1, a + 2.1, 4.2, 4.42, 0, 0.26, M).bloque(a - 2.05, a + 2.05, 4.42, 4.7, 0, 0.2, S).moldura(a - 2.2, a + 2.2, 4.98, 0.28, 0.5, 0, M)
  c.bloque(0, 2 * W, H + 0.4, H + 0.6, -0.75, 0.08, M)
  t.cantera.caja(0.3, 0.3, H + 0.5, H + 0.9, 0, 0.35, M).caja(0.2, 0.2, H + 0.9, H + 2.5, 0, 0.35, M).caja(0.95, 0.2, H + 1.75, H + 1.97, 0, 0.35, M)
  // Ménsula de fierro forjado que quedó de un farol
  c.pon(new THREE.TorusGeometry(0.34, 0.03, 5, 12, Math.PI).rotateZ(-Math.PI / 2).rotateY(-Math.PI / 2), HIERRO, 2 * W - 1, 4.2, 0.02).pon(new THREE.TorusGeometry(0.16, 0.025, 5, 10, Math.PI * 1.4).rotateY(-Math.PI / 2), HIERRO, 2 * W - 1, 4.62, 0.2).pon(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 5), HIERRO, 2 * W - 1, 4.2, 0.03)
  veces(3, i => cubo(t.cantera, -1.6 - i * 0.2, 1.6 + i * 0.2, -0.9 - i * 0.36, 0, -1.5, 0.48 - i * 0.16, '#c9b5a5'))
  t.losa('liso', rect(-W, W, 0, L), H + 0.1, TECHO)
  // Ventanas y contrafuertes
  for (const s of [-1, 1]) {
    const l: Lado = s > 0 ? este : oeste, m = t.lienzo('cantera', l), e = (n: number) => s > 0 ? n : L - n
    for (const n of [4.6, 9.2]) { m.bloque(e(n) - 0.75, e(n) + 0.75, 2.35, 4.55, 0, 0.1, M).bloque(e(n) - 0.48, e(n) + 0.48, 2.6, 4.3, 0.1, 0.13, '#3a3533'); for (const d of [-0.24, 0, 0.24]) m.bloque(e(n) + d - 0.02, e(n) + d + 0.02, 2.6, 4.3, 0.13, 0.16, '#5d5a55'); for (const h of [3.2, 3.75]) m.bloque(e(n) - 0.48, e(n) + 0.48, h, h + 0.04, 0.13, 0.16, '#5d5a55') }
    for (const n of s > 0 ? [6.35, 12.4, 17.6] : [6.35]) { cubo(t.liso, Math.min(s * W, s * (W + 0.95)), Math.max(s * W, s * (W + 0.95)), n - 0.45, n + 0.45, -2, n > 17 ? 4.4 : 5, ROSA); cubo(t.cantera, Math.min(s * W, s * (W + 1)), Math.max(s * W, s * (W + 1)), n - 0.5, n + 0.5, n > 17 ? 4.4 : 5, n > 17 ? 4.55 : 5.15, M) }
  }
  // Campana entre dos fustes, sobre el contrafuerte del norte
  for (const n of [17.2, 18]) t.cantera.prisma(0.13, 8, 4.5, 6.4, W + 0.5, -n, M)
  t.cantera.caja(0.35, 1.2, 6.4, 6.6, W + 0.5, -17.6, M).add(new THREE.CylinderGeometry(0.1, 0.28, 0.45, 10), '#4d4a40', W + 0.5, 5.95, -17.6)
  // Sacristía y dispensario
  const anexo = (x0: number, x1: number, n0: number, n1: number, h: number, k: string) => { cubo(t.liso, x0, x1, n0, n1, -2, h, k); t.losa('liso', rect(x0 + 0.2, x1 - 0.2, n0 + 0.2, n1 - 0.2), h + 0.03, TECHO) }
  anexo(-11.9, -W, 12.1, L, 4.6, ROSA); anexo(-11.2, -6.3, -0.3, 12.1, 3.1, BLANCO)
  const d = t.lienzo('liso', [[-6.3, -0.3], [-6.3, 12.1]])
  for (const n of [2, 5.6, 9.4]) d.bloque(n - 0.45, n + 0.45, 0, 2.1, 0, 0.05, '#6b5a4c').bloque(n + 0.8, n + 1.9, 1, 2.1, 0, 0.04, '#4b5052')
  t.lienzo('liso', [[-11.2, -0.3], [-6.3, -0.3]]).bloque(1.4, 3.4, 1, 2.1, 0, 0.05, '#4b5052')
  // Atrio: baldosa, baños al noreste, barda de arcos invertidos y los pilares del acceso
  const E: Punto[] = [[-12.2, 0], [-12.4, -8.9], [14.3, -11.9], [16.7, 18]]
  placa(t.cantera, [...E, [W, 18], [W, 0]], -1.6, 0.1, '#bfae9f')
  anexo(10, 16.1, 15.4, 18, 2.4, ROSA)
  const ondas = (p: Punto, q: Punto, n: number) => {
    const l = t.lienzo('cantera', [p, q]), w = l.largo / n
    l.bloque(0, l.largo, -2.2, 0.75, -0.3, 0, S)
    veces(n, i => {
      const g = new THREE.Shape(); g.moveTo(0, 0).lineTo(w, 0).lineTo(w, 1.05); for (let j = 1; j < 10; j++) g.lineTo(w * (1 - j / 10), 0.2 + 0.85 * (1 - 2 * j / 10) ** 2); g.lineTo(0, 1.05).closePath()
      l.pon(saca(g, 0.26), S, i * w, 0.75, -0.28).bloque(i * w - 0.24, i * w + 0.24, -2.2, 1.95, -0.42, 0.1, M)
    })
  }
  ondas([14.3, -11.9], [16.7, 18], 10); ondas([1.4, -10.45], [14.3, -11.9], 4)
  { const l = t.lienzo('tosco', [[-12.4, -8.9], [-3.4, -9.9]]), o = t.lienzo('tosco', [[-12.2, 0], [-12.4, -8.9]]); l.bloque(0, l.largo, -2.2, 1.5, -0.4, 0, '#b8a595'); o.bloque(0, o.largo, -2, 1.7, -0.4, 0, '#b8a595') }
  for (const [x, n, h] of [[-3.2, -9.9, 4.3], [0.8, -10.35, 3.4]]) { cubo(t.cantera, x - 0.42, x + 0.42, n - 0.42, n + 0.42, -2.2, h, S); cubo(t.cantera, x - 0.55, x + 0.55, n - 0.55, n + 0.55, h > 4 ? h : 2.9, h > 4 ? h + 0.25 : 3.1, M) }
  t.cantera.prisma(0.35, 4, 4.55, 5.2, -3.2, 9.9, M, 0.04)
  t.lienzo('cantera', [[-2.8, -10], [0.4, -10.3]]).reja(0, 3.2, 0, 2.3, -0.1, 0.16)
  veces(4, i => cubo(t.cantera, -2.6, 0.3, -11.7 + i * 0.36, -10.2, -2.4, -1 + i * 0.25, '#b3a294'))
  for (const [x, n, h] of [[-6.8, -3.1, 8.5], [-4.9, -7.4, 5], [13.4, 2.6, 5.5], [12.7, -2, 6], [12.3, -9.2, 5.5]]) arbol(t, x, n, 0.1, h)
}

// ── Edificio Géminis (sin foto: volumen y altura de los datos) ────

function geminis(t: Taller) {
  const C = '#cfcbc4', V = '#5e7480', PB = 4.6, P = 3.12, N = 12
  const torre = (x0: number, x1: number, n0: number, n1: number, pisos: number, lisos: number[] = []) => {
    cuatro(x0, x1, n0, n1).forEach((l, i) => {
      const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1])
      if (lisos.includes(i)) return void t.lienzo('muro', l).bloque(0, L, -3, PB + P * pisos + 1, -0.35, 0, C)
      const q = Math.max(1, Math.round((L - 1.6) / 4.6)), w = (L - 1.6) / q
      pano(t, l, { y0: PB, piso: P, n: pisos, k: 'muro', color: C, vidrio: V, sube: 1, vanos: Array.from({ length: q }, (_, j) => ({ a: [0.8 + j * w + 0.35, 0.8 + (j + 1) * w - 0.35] as [number, number], v: [0.95, 2.45] as [number, number] })) })
      pano(t, l, { y0: 0, piso: PB, n: 1, k: 'muro', color: '#b9b5ae', vidrio: '#4f626b', baja: 3, vanos: [{ a: [0.8, L - 0.8], v: [0.3, 3.4], hondo: 0.5 }] })
    })
    t.losa('muro', rect(x0, x1, n0, n1), PB + P * pisos + 0.1, '#b5b1aa')
  }
  torre(-8.5, 6.5, -11, 10.5, N); torre(6.5, 14.8, -9.4, 9, N - 3, [3])
  cubo(t.muro, -4.5, 2.5, -3, 4, PB + P * N, PB + P * N + 3, '#c0bcb5')
  // Ala de tres pisos sobre el bulevar y basamento bajo hacia la calzada
  const ala = (x0: number, x1: number, n0: number, n1: number, n: number, piso: number, sin: number[]) => { cuatro(x0, x1, n0, n1).forEach((l, i) => { const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), q = Math.max(1, Math.round(L / 4.6)), w = L / q; pano(t, l, { y0: 0, piso, n, k: 'muro', color: '#c6c2ba', vidrio: V, baja: 3, sube: 0.7, vanos: sin.includes(i) ? [] : Array.from({ length: q }, (_, j) => ({ a: [j * w + 0.5, (j + 1) * w - 0.5] as [number, number], v: [0.9, 2.6] as [number, number] })) }) }); t.losa('muro', rect(x0, x1, n0, n1), piso * n + 0.1, '#b0aca5') }
  ala(-19, -8.5, -17.5, 14.5, 3, 3.4, [1]); ala(-8.5, 14.8, -17.5, -11, 1, 4.6, [2, 3]); ala(-8.5, 14.8, 10.5, 14.5, 1, 4.6, [0, 3])
}

// ── Torres Diamante (sin foto exterior: planta y altura de los datos) ──

const DIAMANTE: Punto[][] = [
  [[351.3, -1470.9], [355, -1443.2], [336.6, -1440.8], [336, -1445.3], [329.1, -1444.4], [326.7, -1462.8], [333.6, -1463.7], [333, -1468.5]],
  [[387.8, -1493.4], [369.5, -1491], [365.8, -1518.8], [384.1, -1521.2], [384.7, -1516.4], [391.6, -1517.3], [394.1, -1498.9], [387.2, -1498]],
  [[394, -1448.7], [375.7, -1446.3], [372, -1474.1], [390.3, -1476.5], [390.9, -1471.7], [397.8, -1472.6], [400.3, -1454.2], [393.4, -1453.3]],
]
function torreDiamante(t: Taller, c: Punto[]) {
  const B = '#d8d2c6', G = '#8a8f92', V = '#6f858c', y = Math.max(...c.map(p => t.suelo(...p))) + 0.2, PB = 3.4, P = 3, N = 9, H = y + PB + P * N
  for (const l of lados(c)) {
    const L = Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]), m = t.lienzo('liso', l)
    if (L < 8) { pano(t, l, { y0: y, piso: 0, n: 0, color: G, baja: 4, vanos: [] }); m.bloque(0, L, y - 4, H + 1, -0.35, 0, G); continue }
    const terraza = L > 25, vanos: Hueco[] = terraza
      ? [{ a: [1.6, 4], v: [0.9, 2.3] }, { a: [6, 8], v: [0.9, 2.3] }, { a: [L / 2 - 3.2, L / 2 + 3.2], v: [0, 2.55], hondo: 1.2 }, { a: [L - 8, L - 6], v: [0.9, 2.3] }, { a: [L - 4, L - 1.6], v: [0.9, 2.3] }]
      : [{ a: [2, 4.6], v: [0.9, 2.3] }, { a: [L / 2 - 1.2, L / 2 + 1.2], v: [0.9, 2.3] }, { a: [L - 4.6, L - 2], v: [0.9, 2.3] }]
    pano(t, l, { y0: y + PB, piso: P, n: N, color: B, vidrio: V, sube: 1, vanos }); pano(t, l, { y0: y, piso: PB, n: 1, color: G, vidrio: V, baja: 4, vanos: vanos.map(v => ({ a: v.a, v: [0.8, 2.5] })) })
    if (terraza) veces(N, i => baranda(m, L / 2 - 3.2, L / 2 + 3.2, y + PB + i * P, -0.05, '#9aa0a2', [0.4, 0.7, 1], 0))
  }
  t.losa('liso', c, H + 0.1, '#bfb6a8')
  // Azotea con pérgola y el cubo del elevador
  const x = c.reduce((s, p) => s + p[0], 0) / c.length, n = c.reduce((s, p) => s + p[1], 0) / c.length
  t.aparte(x, n, 187.6, q => {
    cubo(q.liso, -3.4, 3, -3, 3, 0, 3.4, B)
    for (const [a, b] of [[-9, -6], [-4.8, -6], [-9, -10], [-4.8, -10]]) cubo(q.liso, a - 0.1, a + 0.1, b - 0.1, b + 0.1, 0, 2.6, G)
    veces(7, i => cubo(q.liso, -9.3, -4.5, -10.1 + i * 0.68, -9.95 + i * 0.68, 2.6, 2.78, '#a98a66'))
  }, H + 0.1)
}
function jardinDiamante(t: Taller) {
  manto(t, [[324.8, -1482.2], [366, -1487.5], [361.5, -1521], [320.1, -1515.6]], VERDE)
  manto(t, [[356.5, -1445], [371, -1447], [366, -1486], [351.6, -1484]], '#a9a59c')
  manto(t, [[353, -1473], [370.5, -1475.5], [369.5, -1489.5], [351, -1487]], '#a9a59c', 0.17)
  manto(t, [[338, -1484.4], [340, -1484.7], [336, -1517.5], [334, -1517.2]], '#cfc6b6', 0.2)
  for (const [x, y, h] of [[328, -1489, 6], [346, -1492, 7], [327, -1505, 7.5], [345, -1510, 6.5], [355, -1500, 7], [357, -1513, 6]]) arbol(t, x, y, t.suelo(x, y), h)
  barda(t, 'liso', [[319, -1516.5], [362, -1522.3]], 2.4, '#d3cdc1'); barda(t, 'liso', [[324, -1481], [319, -1516.5]], 2.4, '#d3cdc1')
  // Juegos y caseta
  t.aparte(341.5, -1500, 187.6, c => { c.liso.caja(3, 3, -0.6, 0.18, 0, 0, '#c9a27a'); for (const x of [-1, 1]) for (const n of [-0.8, 0.8]) c.liso.caja(0.1, 0.1, 0, 2.2, x, n, '#c14b3a'); c.liso.caja(2.2, 0.1, 2.1, 2.2, 0, 0, '#c14b3a') })
  t.aparte(326.6, -1478.2, 277.6, c => { cubo(c.liso, -1.6, 1.6, -1.4, 1.6, -1, 2.7, '#d8d2c6'); cubo(c.liso, -2, 2, -1.9, 2, 2.7, 2.9, '#8a8f92'); c.lienzo('vidrio', [[-1.6, -1.4], [1.6, -1.4]]).bloque(0.4, 2.8, 1, 2.2, 0, 0.04, '#5f7884') })
}

// ── Torre de ladrillo de Carlos Chávez ────────────────────────────

function carlosChavez(t: Taller) {
  const K = '#c47a58', K2 = '#d38c66', NEGRO = '#2b2b2d', V = '#9fb2b4', PB = 3.8, P = 3.05, N = 9, H = PB + P * N, F = -9, BLANCO = '#e8e6e1'
  // Cuerpo principal: dos ventanas, la calle honda de balcones, dos ventanas
  const [frente, der, fondo] = cuatro(-9, 15, F, 11), L = 24, e = 12, w: [number, number][] = [[1.6, 4], [5.8, 8.2], [15.8, 18.2], [20, 22.4]]
  const ventana = (a: [number, number]): Hueco => ({ a, v: [0.85, 2.35] })
  pano(t, frente, { y0: PB, piso: P, n: 7, color: K, vidrio: V, vanos: [...w.map(ventana), { a: [e - 2.7, e + 2.7], v: [1.05, 2.75], hondo: 2.2, vidrio: '#4a5054' }] })
  pano(t, frente, { y0: PB + P * 7, piso: P, n: 2, color: K, vidrio: V, sube: 1, vanos: [...w.map(ventana), { a: [e - 1.1, e + 1.1], v: [1.1, 2.1] }] })
  const l = t.lienzo('liso', frente), v = t.lienzo('vidrio', frente)
  pano(t, frente, { y0: 0, piso: PB, n: 1, color: K, vidrio: '#5b6568', baja: 12, vanos: [{ a: [1.2, 5.2], v: [0.9, 2.8] }, { a: [18.8, 22.8], v: [0.9, 2.8] }, { a: [e - 3.2, e + 3.2], v: [0, 3.1], hondo: 2.4, vidrio: '#3f4547' }] })
  for (const a0 of [1.2, 18.8]) veces(17, i => l.bloque(a0 + 0.1 + i * 0.235, a0 + 0.14 + i * 0.235, 0.9, 2.8, -0.02, 0.03, BLANCO))
  // Dinteles a sardinel con clave, y manguetes claros
  for (const [a0, a1] of w) veces(N, i => { const y = PB + i * P; l.bloque(a0 - 0.2, a1 + 0.2, y + 2.35, y + 2.65, 0, 0.05, K2).bloque((a0 + a1) / 2 - 0.14, (a0 + a1) / 2 + 0.14, y + 2.35, y + 2.75, 0.05, 0.09, '#d98a5c').bloque(a0, a1, y + 1.2, y + 1.26, -0.16, -0.1, BLANCO); for (const a of [a0, a1 - 0.07, (a0 + a1) / 2 + 0.4]) l.bloque(a, a + 0.07, y + 0.85, y + (a > a0 && a < a1 - 0.1 ? 1.2 : 2.35), -0.16, -0.1, BLANCO) })
  // Primer balcón: macizo de ladrillo que vuela sobre la entrada
  l.bloque(e - 4.4, e + 4.4, PB - 0.25, PB + 1.1, 1.7, 2, K).bloque(e - 4.4, e - 4.1, PB - 0.25, PB + 1.1, 0, 1.7, K).bloque(e + 4.1, e + 4.4, PB - 0.25, PB + 1.1, 0, 1.7, K).bloque(e - 4.1, e + 4.1, PB - 0.2, PB, 0, 1.7, BLANCO).bloque(e - 4.4, e + 4.4, PB - 0.25, PB + 0.05, 2, 2.05, K2)
  baranda(l, e - 4.3, e + 4.3, PB + 0.35, 1.9, '#c9cbca', [0.98])
  // Tejaditos de barro sobre vigas negras en los balcones bajos
  veces(4, i => {
    const y = PB + (i + 1) * P - 0.35, vuelo = i ? 0.55 : 1.9, m = i ? 2.75 : 4
    l.bloque(e - m, e + m, y - 0.34, y - 0.08, Math.max(0, vuelo - 0.5), vuelo - 0.32, NEGRO).bloque(e - m - 0.2, e + m + 0.2, y - 0.08, y + 0.06, 0, vuelo, NEGRO).bloque(e - m, e + m, y - 0.12, y - 0.08, 0, vuelo - 0.5, BLANCO)
    l.pon(new THREE.BoxGeometry(2 * m + 0.6, 0.12, vuelo + 0.5).rotateX(0.32), '#a86a50', e, y + 0.24, vuelo / 2)
    const n = Math.round((2 * m + 0.5) / 0.34); veces(n, j => l.pon(new THREE.CylinderGeometry(0.1, 0.1, vuelo + 0.5, 5, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2 + 0.32), j % 2 ? '#b3775c' : '#9a6048', e - m - 0.2 + (j + 0.5) * (2 * m + 0.4) / n, y + 0.3, vuelo / 2))
  })
  veces(3, i => baranda(l, e - 2.6, e + 2.6, PB + (i + 1) * P + 0.1, -0.05, '#c9cbca', [1]))
  v.bloque(e - 1.1, e + 1.1, 0, 2.6, -2.35, -2.2, '#2f3b3d')
  // Costados y fondo
  const serie = (Lx: number) => { const q = Math.round(Lx / 5), s = Lx / q; return Array.from({ length: q }, (_, j) => ventana([s * (j + 0.5) - 1.1, s * (j + 0.5) + 1.1])) }
  pano(t, der, { y0: PB, piso: P, n: N, color: K, vidrio: V, baja: 12 + PB, sube: 1, vanos: serie(20) }); pano(t, fondo, { y0: PB, piso: P, n: N, color: K, vidrio: V, baja: 12 + PB, sube: 1, vanos: serie(L) })
  // Crujía de la izquierda, remetida, con alero oscuro en la azotea
  cuatro(-17.5, -9, -4.5, 9.5).forEach((q, i) => { if (i !== 1) pano(t, q, { y0: PB, piso: P, n: N - 1, color: K, vidrio: V, baja: 12 + PB, sube: 0.8, vanos: serie(i === 3 ? 14 : 8.5) }) })
  t.lienzo('liso', [[-9, 11], [-9, F]]).bloque(0, 20, PB + P * (N - 1) - 1, H + 1, -0.35, 0, K).bloque(15.5, 20, -12, H, -0.35, 0, K).bloque(0, 1.5, -12, H, -0.35, 0, K)
  cubo(t.liso, -18.6, -9, -5.8, 9.9, H - P + 2.6, H - P + 2.85, '#4a423c'); for (const x of [-17, -12]) for (const n of [-4, 8.6]) cubo(t.liso, x - 0.15, x + 0.15, n - 0.15, n + 0.15, H - P, H - P + 2.6, NEGRO)
  t.losa('liso', rect(-9, 15, F, 11), H + 0.1, '#a8705c').losa('liso', rect(-17.5, -9, -4.5, 9.5), H - P + 0.1, '#a8705c')
  cubo(t.liso, -1, 6, 0, 6, H, H + 3, K)
  // Faroles curvos de tubo gris
  for (const a of [e - 6.6, e + 6.6]) { const s = a < e ? -1 : 1; l.pon(new THREE.TorusGeometry(2.2, 0.06, 5, 10, Math.PI / 2).rotateY(-Math.PI / 2), '#7d858a', a, 2.7, 2.3).bloque(a - 0.05, a + 0.05, 2.6, 2.7, 0, 0.12, '#7d858a').bloque(a - 0.22 + s * 0.05, a + 0.22 + s * 0.05, 4.75, 4.98, 2, 2.6, '#6a7074') }
  cubo(t.liso, -9, 15, F - 4.5, F, -12, 0, '#b8b1a6')
}

// ── Torre Ai ──────────────────────────────────────────────────────

function torreAi(t: Taller) {
  const B = '#f8f8f6', V = '#dfe3e2', F = -11.4, G = 13, X0 = -3.4, X1 = 3.8, XL = -6.3, T = 15.6, PB = 2.95, P = 2.95, l = t.lienzo('liso', [[X0, F], [X1, F]]), v = t.lienzo('vidrio', [[X0, F], [X1, F]]), L = X1 - X0
  // Aletas laterales, que hacen todo el costado; el del sur lleva la muesca de dos pisos
  cubo(t.liso, X1 - 0.22, X1, F, G, -2, T + 0.3, B)
  const sur = t.lienzo('liso', [[X0, 1], [X0, F]]), n0 = 4.4, n1 = 8.4
  sur.bloque(0, n0, -2, T + 0.3, -0.22, 0, B).bloque(n1, 12.4, -2, T + 0.3, -0.22, 0, B).bloque(n0, n1, -2, 8.7, -0.22, 0, B).bloque(n0, n1, 14.4, T + 0.3, -0.22, 0, B).bloque(n0, n1, 11.4, 11.75, -1.2, 0, B)
  t.lienzo('vidrio', [[X0 + 1.2, 1], [X0 + 1.2, F]]).bloque(n0, n1, 8.7, 14.4, -0.1, 0, '#c9d6d8')
  for (const a of [n0, n1]) cubo(t.liso, X0, X0 + 1.3, 1 - a - 0.05, 1 - a + 0.05, 8.7, 14.4, B)
  // Frente: planta baja de cristal y cinco bandas de celosía fina entre losas
  v.bloque(0.2, L - 0.2, 0, PB, -1.5, -1.4, '#fbfdfc'); l.bloque(0.2, L - 0.2, -2, 0.06, -1.5, 0.1, '#e9e8e4').bloque(0, L, 0, PB, -5, -4.9, B)
  veces(5, i => {
    const y = PB + i * P, h = i === 4 ? T + 0.3 - y : P
    if (i < 4) v.bloque(0.25, L - 0.25, y, y + h, -0.7, -0.6, V)
    l.bloque(0.2, L - 0.2, y - 0.14, y + 0.14, -0.9, 0.02, B)
    const n = 54; veces(n, j => { const a = 0.27 + (L - 0.54) * j / (n - 1); l.bloque(a - 0.022, a + 0.022, y + 0.14, y + h - (i === 4 ? 0 : 0.14), -0.12, -0.03, '#ffffff') })
  })
  l.bloque(0.2, L - 0.2, T + 0.18, T + 0.3, -0.12, 0.02, B)
  // Bloque trasero de todo el ancho del lote, con su propia celosía hacia el patio
  const atras = t.lienzo('liso', [[XL, 1], [X0, 1]]), a2 = t.lienzo('vidrio', [[XL, 1], [X0, 1]])
  cubo(t.liso, XL, XL + 0.22, 1, G, -2, T + 0.3, B); cubo(t.liso, XL, X1, G - 0.22, G, -2, T + 0.3, B)
  a2.bloque(0.2, 2.9, PB, T, -0.6, -0.5, V)
  for (let i = 0; i <= 5; i++) atras.bloque(0.2, 2.9, PB + i * 2.53 - 0.14, PB + i * 2.53 + 0.14, -0.6, 0.02, B)
  veces(20, j => atras.bloque(0.3 + j * 0.132, 0.34 + j * 0.132, PB, T, -0.12, -0.03, '#ffffff'))
  atras.bloque(0, 2.9, -2, PB, -0.3, 0, B)
  // Muro exento que se afila hacia el fondo, volumen bajo con jardinera y la rampa de la cochera
  t.liso.add(saca(figura([[F, -2], [1, -2], [1, 6.4], [F, 8.7]]), 0.2).rotateY(Math.PI / 2), B, XL, 0, 0)
  cubo(t.liso, XL + 0.2, X0, -7.6, -3.4, -0.2, 3.3, B); cubo(t.liso, XL + 0.45, X0 - 0.2, -7.4, -3.6, 3.3, 3.36, '#6b5a48')
  cubo(t.liso, XL + 0.2, X0, -7.62, -7.5, -2, -0.2, '#3a3a3a'); viga(t.liso, [(XL + X0 + 0.2) / 2, F, 0.05], [(XL + X0 + 0.2) / 2, -7.6, -0.8], X0 - XL - 0.2, 0.1, '#8d8b86')
  for (const [x, n] of [[-5.4, -6.4], [-4.3, -5]]) { t.liso.prisma(0.05, 5, 3.3, 4.8, x, -n, '#7a6552'); veces(3, i => t.liso.add(copa(0.42, 0.5, i + x), hoja('#8a9a58'), x + (i - 1) * 0.28, 4.8 + i * 0.32, -n + (i % 2) * 0.25)) }
  // Azotea y cubo de la escalera
  t.losa('liso', rect(X0, X1, F, 1), T - 1.1, '#ececea').losa('liso', rect(XL, X1, 1, G), T - 1.1, '#ececea'); cubo(t.liso, 1.2, X1, -2, 6, T - 1.1, 17.2, B)
}

// ── Fuente de las Ranas y las Tortugas ────────────────────────────

function ranas(t: Taller) {
  const Q = '#b09c86', Q2 = '#c2b09b', V = '#5c7a69', G = '#a5a093', c = t.cantera, torno = (p: number[][], n = 28) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), n)
  c.prisma(3.7, 28, -1.4, 0.1, 0.3, 0.2, '#a5978a')
  // Pila redonda con borde moldurado
  for (const [r0, r1, y0, y1] of [[1.7, 2.12, 0.1, 0.26], [1.7, 2.03, 0.26, 0.6], [1.66, 2.14, 0.6, 0.82], [1.7, 2.07, 0.82, 0.88]]) c.add(saca(aro(r0, r1, 0, Math.PI * 2), y1 - y0, 20).rotateX(-Math.PI / 2), Q, 0, y0, 0)
  t.liso.add(new THREE.CircleGeometry(1.7, 28).rotateX(-Math.PI / 2), '#5f7672', 0, 0.62, 0)
  // Dado de piedra y pedestal metálico con paneles y cornisa
  c.caja(0.98, 0.98, 0.1, 1.05, 0, 0, Q2)
  t.liso.prisma(0.62, 4, 1.05, 1.2, 0, 0, V).prisma(0.55, 4, 1.2, 1.35, 0, 0, V, 0.47).prisma(0.47, 4, 1.35, 2.05, 0, 0, V, 0.43).prisma(0.46, 4, 2.05, 2.25, 0, 0, V, 0.64)
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; t.liso.add(new THREE.BoxGeometry(0.36, 0.5, 0.03), '#6d8c7b', Math.sin(a) * 0.325, 1.7, Math.cos(a) * 0.325, a).add(new THREE.BoxGeometry(0.14, 0.36, 0.05), '#7d9b8a', Math.sin(a) * 0.33, 1.7, Math.cos(a) * 0.33, a) }
  // Taza plana con ranas, tortugas y hojas de loto en el borde
  t.liso.add(torno([[0.3, 2.22], [0.9, 2.25], [1.3, 2.36], [1.4, 2.5], [1.42, 2.6], [1.3, 2.6], [1.25, 2.5], [0, 2.45]]), V).add(new THREE.TorusGeometry(1.37, 0.06, 5, 28).rotateX(Math.PI / 2), G, 0, 2.62, 0)
  veces(26, i => {
    const a = i * Math.PI / 13, x = Math.cos(a) * 1.38, z = Math.sin(a) * 1.38, k = i % 3
    if (!k) t.liso.add(new THREE.CylinderGeometry(0.2, 0.16, 0.05, 8), '#8f948a', x, 2.7, z)
    else {
      t.liso.add(new THREE.SphereGeometry(k === 1 ? 0.13 : 0.15, 8, 5).scale(1, k === 1 ? 0.85 : 0.5, 1.2), G, x, 2.72, z, -a)
      t.liso.add(new THREE.IcosahedronGeometry(0.065, 0), '#b4afa2', Math.cos(a + 0.09) * 1.42, 2.76 + (k === 1 ? 0.06 : 0), Math.sin(a + 0.09) * 1.42)
    }
  })
  // Plantas que crecieron dentro
  for (const [x, z, h] of [[0.35, 0.2, 1.5], [-0.2, -0.3, 0.9]]) { t.liso.prisma(0.03, 5, 2.45, 2.45 + h, x, z, '#7a6a4c'); veces(11, i => { const a = i * 2.4; viga(t.liso, [x, -z, 2.45 + h], [x + Math.cos(a) * 0.34, -z + Math.sin(a) * 0.34, 2.45 + h + 0.3 - (i % 4) * 0.12], 0.05, 0.015, '#7f9a4c') }) }
  veces(9, i => { const a = i * 2.4, q = 0.12 + (i % 4) * 0.13; t.liso.add(copa(0.2, 0.17, i), hoja(i % 2 ? '#6f8f45' : '#5f7d3b'), -0.45 + Math.cos(a) * q, 2.66 + (i % 3) * 0.13, 0.35 + Math.sin(a) * q) })
  // Obelisco chico, bancas de hierro y farol
  t.aparte(-1.5, 8, 180, o => { o.cantera.caja(0.7, 0.7, -0.6, 0.45, 0, 0, Q).caja(0.52, 0.52, 0.45, 0.6, 0, 0, Q2).prisma(0.34, 4, 0.6, 1.65, 0, 0, Q, 0.29).caja(0.52, 0.52, 1.65, 1.8, 0, 0, Q2).prisma(0.27, 4, 1.8, 2.75, 0, 0, Q, 0.15) })
  for (const [x, n, r] of [[5.4, 6.2, 215], [6.6, 4, 235], [7.6, 1.6, 250]]) t.aparte(x, n, r, b => { b.liso.caja(1.5, 0.45, 0.42, 0.47, 0, 0, '#2f2d2b').caja(1.5, 0.05, 0.5, 0.95, 0, -0.22, '#2f2d2b'); for (const s of [-0.68, 0.68]) b.liso.caja(0.06, 0.45, -0.5, 0.65, s, 0, '#2f2d2b') })
  t.liso.prisma(0.2, 8, -0.5, 0.5, -5.2, -3, '#232322', 0.12).prisma(0.07, 6, 0.5, 5, -5.2, -3, '#232322').add(new THREE.CylinderGeometry(0.24, 0.14, 0.5, 6), '#efe3c2', -5.2, 5.25, -3).add(new THREE.ConeGeometry(0.3, 0.28, 6), '#232322', -5.2, 5.64, -3)
}

// ── Obras ─────────────────────────────────────────────────────────

const girada = (id: string, x: number, y: number, rumbo: number, haz: (t: Taller) => void, sube = 0): Obra => ({ id, centro: [x, y], haz: t => { t.aparte(x, y, rumbo, haz, t.suelo(x, y) + sube) } })
export const OBRAS: Obra[] = [
  { id: 'colegio-salesiano', centro: [1275, 432], haz: colegioSalesiano },
  girada('maria-auxiliadora', 1270.3, 412.2, 187.7, mariaAuxiliadora),
  girada('parroquia-fatima', 922.3, -767.2, 271.3, fatima, 0.15),
  girada('torres-altozano-1', 3209.4, -5013.2, 225, t => torreAltozano(t, 16, true), 0.3),
  girada('torres-altozano-2', 3167.6, -4997, 225, t => torreAltozano(t, 12, false), 0.3),
  girada('torres-altozano-3', 3129, -4971, 225, t => torreAltozano(t, 8, false), 0.3),
  { id: 'torres-altozano-club', centro: [3190, -5030], haz: clubAltozano },
  girada('torre-vivalto', 3011, -6155, 210.5, vivalto, 3.2),
  girada('torre-vivalto-predio', 3011, -6155, 210.5, predioVivalto, 3.2),
  girada('torres-krea-1', 1499.5, -3498, 278, krea, 0.4),
  girada('torres-krea-2', 1491.3, -3541, 278, krea, 0.4),
  { id: 'torres-krea-terraza', centro: [1492, -3568], haz: terrazaKrea },
  ...BLOQUES_VISTA.map(([x, y, azul], i) => girada(`vista-camelinas-${i + 1}`, x, y, 91, t => vistaCamelinas(t, azul), 0.2)),
  { id: 'vista-camelinas-jardin', centro: [868, -2219], haz: jardinVista },
  girada('torre-bach', 835.3, -2459.2, 9, bach),
  girada('las-tijeras', 3171.3, 464, 120, tijeras, 0.1),
  { id: 'las-tijeras-camellon', centro: [3180, 467], haz: camellonTijeras },
  girada('santiaguito', 317.5, 1449.9, 180, santiaguito, 0.4),
  girada('edificio-geminis', 1344, -1327, 283, geminis, 0.1),
  ...DIAMANTE.map((c, i): Obra => ({ id: `torre-diamante-${i + 1}`, centro: [c.reduce((s, p) => s + p[0], 0) / 8, c.reduce((s, p) => s + p[1], 0) / 8], haz: t => torreDiamante(t, c) })),
  { id: 'torres-diamante-jardin', centro: [350, -1495], haz: jardinDiamante },
  girada('torre-carlos-chavez', 426, -2702, 150, carlosChavez, 2.6),
  girada('torre-ai', 1927.6, -1054.5, 101.2, torreAi, 0.1),
  girada('fuente-ranas', 1408, -674, 180, ranas, 0.22),
]
