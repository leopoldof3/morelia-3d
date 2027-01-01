import * as THREE from 'three'
import { Uso } from '../cristal'
import { lados, type Lienzo, type Punto } from '../palacios'
import { Claro } from '../vanos'
import { cuerpo, type Clase, type Obra, type Taller } from './taller'

/** Hotel, iglesia y agencias del cruce de Avenida Acueducto y el Libramiento. Los letreros van como placas lisas: aquí no hay logotipos. */
type Lado = [Punto, Punto]
const BLANCO = '#fafbfc', CONCRETO = '#b9b6af', FIERRO = '#3a3c3f'
const rango = (n: number) => Array.from({ length: n }, (_, i) => i)
const reparte = (a0: number, a1: number, n: number) => rango(n + 1).map(i => a0 + (a1 - a0) * i / n)

// ── Piezas comunes ────────────────────────────────────────────────

/** Punto de la ciudad a `a` metros sobre un lado y `f` hacia afuera. */
const en = (l: Lienzo, a: number, f: number): Punto => { const [x, z] = l.en(a, f); return [x, -z] }
/** Planta dibujada en los ejes de un frente. */
const planta = (l: Lienzo, ...p: Punto[]) => p.map(q => en(l, ...q))
const rect = (l: Lienzo, a0: number, a1: number, f0: number, f1: number) => planta(l, [a0, f1], [a1, f1], [a1, f0], [a0, f0])
const encoge = (c: Punto[], k: number): Punto[] => { const x = c.reduce((s, p) => s + p[0], 0) / c.length, y = c.reduce((s, p) => s + p[1], 0) / c.length; return c.map(p => [x + (p[0] - x) * k, y + (p[1] - y) * k]) }

/** Silueta dibujada de frente, [a, altura], con espesor de f0 a f1. */
function silueta(l: Lienzo, p: Punto[], f0: number, f1: number, color: string) {
  return l.pon(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: f1 - f0, bevelEnabled: false }), color, 0, 0, f0)
}
/** Perfil dibujado de costado, [hacia afuera, altura], corrido de a0 a a1. */
function perfil(l: Lienzo, p: Punto[], a0: number, a1: number, color: string) {
  return l.pon(new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: a1 - a0, bevelEnabled: false }).rotateY(-Math.PI / 2), color, a1, 0, 0)
}
/** Marco de cuatro barras de ancho `w` por fuera del claro; `giro` lo ladea. */
function marco(l: Lienzo, a: number, y: number, ancho: number, alto: number, w: number, vuelo: number, color: string, giro = 0) {
  const W = ancho / 2 + w / 2, H = alto / 2 + w / 2
  for (const [x, h, bw, bh] of [[0, H, ancho + w * 2, w], [0, -H, ancho + w * 2, w], [W, 0, w, alto], [-W, 0, w, alto]]) l.pon(new THREE.BoxGeometry(bw, bh, vuelo).translate(x, h, 0).rotateZ(giro), color, a, y, vuelo / 2)
}
/** Cancel corrido: vidrio y montantes. */
function cancel(t: Taller, lado: Lado, a0: number, a1: number, y0: number, y1: number, o: { f?: number; paso?: number; vidrio?: string; marco?: string; travesano?: number } = {}) {
  const f = o.f ?? -0.25, k = o.marco ?? '#2c2f32', m = t.lienzo('muro', lado), n = Math.max(1, Math.round((a1 - a0) / (o.paso ?? 1.8)))
  t.lienzo('vidrio', lado).bloque(a0, a1, y0, y1, f - 0.2, f, o.vidrio ?? '#5f7884')
  for (const a of reparte(a0 + 0.04, a1 - 0.04, n)) m.bloque(a - 0.04, a + 0.04, y0, y1, f, f + 0.08, k)
  if (o.travesano) m.bloque(a0, a1, y0 + o.travesano - 0.04, y0 + o.travesano + 0.04, f, f + 0.07, k)
}
/** Escalones que bajan hacia afuera desde el piso `y`. */
function escalones(l: Lienzo, a0: number, a1: number, y: number, n: number, f: number, color: string, peralte = 0.17, huella = 0.35) {
  for (let i = 1; i <= n; i++) l.bloque(a0, a1, y - n * peralte - 1.2, y - i * peralte, f, f + i * huella, color)
}
/** Barra recta entre dos puntos en los ejes de un frente: [a, altura, afuera]. */
function barra(l: Lienzo, p: [number, number, number], q: [number, number, number], r: number, color: string) {
  const A = new THREE.Vector3(...p), B = new THREE.Vector3(...q), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6, 1, true)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()))
  return l.pon(g, color, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2)
}
/** Barandal ligero sobre un lado. */
function barandal(l: Lienzo, a0: number, a1: number, y: number, f: number, color = FIERRO, h = 1) {
  for (const s of [h, h * 0.55]) l.bloque(a0, a1, y + s - 0.05, y + s, f - 0.025, f + 0.025, color)
  for (const a of reparte(a0 + 0.03, a1 - 0.03, Math.max(1, Math.round((a1 - a0) / 1.5)))) l.bloque(a - 0.03, a + 0.03, y, y + h, f - 0.03, f + 0.03, color)
}
/** Pasamanos inclinado junto a una escalera que baja hacia afuera. */
function pasamanos(l: Lienzo, a: number, f0: number, y0: number, f1: number, y1: number) {
  barra(l, [a, y0 + 0.95, f0], [a, y1 + 0.95, f1], 0.035, FIERRO)
  for (const [f, y] of [[f0, y0], [(f0 + f1) / 2, (y0 + y1) / 2], [f1, y1]]) l.bloque(a - 0.03, a + 0.03, y - 0.3, y + 0.95, f - 0.03, f + 0.03, FIERRO)
}
/** Terreno como se dibuja: dos triángulos por celda de 50 m, no la interpolación suave de `suelo`. */
function pie(t: Taller, [x, y]: Punto) {
  const x0 = Math.floor(x / 50) * 50, y0 = Math.floor(y / 50) * 50, a = (x - x0) / 50, b = (y - y0) / 50, so = t.suelo(x0, y0), ne = t.suelo(x0 + 50, y0 + 50)
  const otro = a >= b ? t.suelo(x0 + 50, y0) : t.suelo(x0, y0 + 50)
  return so + (otro - so) * Math.max(a, b) + (ne - otro) * Math.min(a, b)
}
/** Piso que sigue el terreno, en los ejes de un frente. */
function piso(t: Taller, l: Lienzo, a0: number, a1: number, f0: number, f1: number, color: string, alza = 0.14, paso = 3) {
  const n = Math.max(1, Math.ceil((a1 - a0) / paso)), m = Math.max(1, Math.ceil((f1 - f0) / paso)), pos: number[] = []
  const q = (i: number, j: number) => { const p = en(l, a0 + (a1 - a0) * i / n, f0 + (f1 - f0) * j / m); return [p[0], pie(t, p) + alza, -p[1]] }
  for (const i of rango(n)) for (const j of rango(m)) for (const [u, v] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) pos.push(...q(i + u, j + v))
  t.muro.add(malla(pos), color)
}
function malla(pos: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  g.computeVertexNormals()
  return g
}
/** Volumen cuya cubierta sigue la altura que da `alto`. */
function inclinado(t: Taller, k: Clase, contorno: Punto[], y0: number, alto: (p: Punto) => number, color: string, techo: string) {
  const pos: number[] = [], cara = (...q: [Punto, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) pos.push(q[i][0][0], q[i][1], -q[i][0][1]) }
  for (const [p, q] of lados(contorno)) cara([p, y0], [q, y0], [q, alto(q)], [p, alto(p)])
  t[k].add(malla(pos), color)
  const g = new THREE.ShapeGeometry(new THREE.Shape(contorno.map(p => new THREE.Vector2(...p)))), v = g.attributes.position
  for (const i of rango(v.count)) { const p: Punto = [v.getX(i), v.getY(i)]; v.setXYZ(i, p[0], alto(p) - 0.15, -p[1]) }
  g.computeVertexNormals()
  t.muro.add(g, techo)
}

const PINTURA = ['#eceeee', '#26282b', '#b9bdc0', '#8f2f2b', '#eceeee', '#5b6b7c', '#6a6d70']
/** Un auto con la trompa hacia afuera del frente, o hacia adentro con `s` = -1. */
function auto(l: Lienzo, a: number, y: number, f: number, color: string, s = 1, ladeo = 0) {
  const corre = (p: Punto[], w: number) => new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2 * s + ladeo)
  l.pon(corre([[-2.1, 0.3], [2.1, 0.3], [2.15, 0.7], [1.1, 0.95], [-2.1, 0.98]], 1.76), color, a, y, f)
  l.pon(corre([[-1.95, 0.96], [1.15, 0.93], [0.4, 1.42], [-1.5, 1.42]], 1.56), '#2f383e', a, y, f)
  l.pon(corre([[-1.5, 1.42], [0.4, 1.42], [0.3, 1.47], [-1.4, 1.47]], 1.5), color, a, y, f)
  for (const e of [-1.3, 1.3]) l.pon(corre([[e - 0.32, 0], [e + 0.32, 0], [e + 0.32, 0.6], [e - 0.32, 0.6]], 1.8), '#1c1e20', a, y, f)
}
/** Fila de autos; sin `y` se apoyan en el terreno. */
function fila(t: Taller, l: Lienzo, a0: number, a1: number, n: number, f: number, o: { y?: number; s?: number; ladeo?: number; colores?: string[]; salta?: number } = {}) {
  const c = o.colores ?? PINTURA
  for (const i of rango(n)) if (!o.salta || (i * 7 + Math.round(-f)) % o.salta) { const a = a0 + (a1 - a0) * (i + 0.5) / n; auto(l, a, o.y ?? pie(t, en(l, a, f)) + 0.16, f, c[(i * 5 + (i >> 1) + Math.round(Math.abs(f))) % c.length], o.s, o.ladeo) }
}
/** Mata de hojas en punta, en maceta si lleva color. */
function mata(l: Lienzo, a: number, y: number, f: number, h: number, color: string, maceta?: string) {
  if (maceta) { l.pon(new THREE.CylinderGeometry(0.34, 0.25, 0.55, 8), maceta, a, y + 0.27, f); y += 0.5 }
  for (const i of rango(9)) l.pon(new THREE.ConeGeometry(0.07, h, 3).translate(0, h / 2, 0).rotateX(i ? 0.35 + (i % 3) * 0.25 : 0).rotateY(i * 2.4), color, a, y, f)
}
/** Equipos de aire en la azotea. */
function equipos(l: Lienzo, y: number, ...donde: Punto[]) {
  for (const [a, f] of donde) l.bloque(a - 1.5, a + 1.5, y - 0.05, y + 1.4, f - 1.1, f + 1.1, '#b4b9ba').bloque(a - 0.6, a + 0.6, y + 1.4, y + 1.6, f - 0.6, f + 0.6, '#7f8688')
}

// ── Turotel ───────────────────────────────────────────────────────

const PANEL = '#b1bac4', JUNTA = '#8a949e'
/** Muro de paneles con remate en diagonal. `cima` va de izquierda a derecha y baja hasta el piso en los extremos inclinados. */
function vela(l: Lienzo, cima: Punto[], y: number, y0: number) {
  const L = l.largo, borde = cima.map(([a, h]) => [a, y + h] as Punto)
  silueta(l, [[0, y0], [L, y0], ...[...borde].reverse()], -0.35, 0, PANEL)
  const alto = (a: number) => { for (let i = 1; i < borde.length; i++) if (a <= borde[i][0]) { const [p, q] = [borde[i - 1], borde[i]]; return p[1] + (q[1] - p[1]) * (a - p[0]) / Math.max(0.01, q[0] - p[0]) } return y }
  const n = Math.round(L / 2.5), w = L / n
  for (let i = 1; i < n; i++) l.bloque(i * w - 0.025, i * w + 0.025, y0, alto(i * w), 0, 0.03, JUNTA)
  for (let h = 1.5; h < 7; h += 1.5) for (const i of rango(n * 2)) if (Math.min(alto(i * w / 2 + 0.02), alto((i + 1) * w / 2 - 0.02)) > y + h) l.bloque(i * w / 2, (i + 1) * w / 2, y + h - 0.025, y + h + 0.025, 0, 0.03, JUNTA)
}
function torcida(t: Taller, lado: Lado, a: number, y: number, w: number, h: number, giro: number) {
  t.lienzo('vidrio', lado).pon(new THREE.BoxGeometry(w, h, 0.06).rotateZ(giro), '#2f4a5e', a, y, 0.05)
  marco(t.lienzo('muro', lado), a, y, w, h, 0.24, 0.28, '#85888b', giro)
}

function turotel(t: Taller) {
  const NO: Punto = [4551.7, -794.7], SO: Punto = [4554.5, -809.8], BEIGE = '#e2d9ce', SOMBRA = '#b9aea6', VERDE = '#2f4a3a', VID = '#2f4a5e'
  const frente: Lado = [NO, SO], F = t.lienzo('liso', frente), v = t.lienzo('vidrio', frente), m = t.lienzo('muro', frente), L = F.largo
  const PB = 43.1, P0 = 5, P = 3.3, H = PB + P0 + P * 5, TOPE = H + 1.3, FONDO = 18
  const torre = planta(F, [0, 0], [L, 0], [L, -FONDO], [1.3, -FONDO], [1.3, -13.6], [0, -13.6]), b = t.base(torre) - 3, S = lados(torre)
  // Torre: costados completos y frente sobre el pórtico
  S.forEach((s, i) => {
    const l = t.lienzo('liso', s)
    l.bloque(0, l.largo, i ? b : PB + 4.2, TOPE, -0.4, 0, BEIGE)
    for (const k of rango(6)) l.bloque(0, l.largo, PB + P0 + P * k - 0.035, PB + P0 + P * k + 0.035, 0, 0.03, SOMBRA)
    l.bloque(-0.05, l.largo + 0.05, TOPE, TOPE + 0.1, -0.45, 0.05, SOMBRA)
  })
  t.losa('liso', torre, H, '#c9c0b5')
  // Pórtico de cuatro claros con el lobby remetido
  F.bloque(0, L, b, PB, -2.6, 0, '#c4bab0').bloque(0.4, L - 0.4, PB + 4.2, PB + 4.4, -2.6, -0.4, '#e6dccf')
  for (const a of reparte(0.5, L - 0.5, 4)) F.bloque(a - 0.5, a + 0.5, b, PB + 4.2, -1, 0, BEIGE)
  cancel(t, frente, 0.4, L - 0.4, PB, PB + 4.2, { f: -2, paso: 1.45, vidrio: '#4d5a5c', marco: '#24272a', travesano: 2.7 })
  for (const i of rango(10)) m.bloque(0.75 + i * 1.42, 1.65 + i * 1.42, PB + 2.95, PB + 3.95, -2, -1.96, '#f2d27a')
  for (const a of [L * 0.44, L * 0.56]) v.bloque(a - 0.8, a + 0.8, PB, PB + 2.5, -2, -1.9, '#c9a765')
  for (const a of reparte(2.4, L - 2.4, 3)) m.bloque(a - 0.2, a + 0.2, PB + 4.14, PB + 4.2, -1.6, -1.2, '#fff0c4')
  // Veinte ventanas casi cuadradas
  for (const i of rango(4)) for (const k of rango(5)) {
    const a = L / 2 + (i - 1.5) * 3.75, y = PB + P0 + P * k + 1.85
    v.bloque(a - 0.75, a + 0.75, y - 0.75, y + 0.75, 0, 0.05, VID)
    marco(F, a, y, 1.5, 1.5, 0.25, 0.25, BEIGE)
    m.bloque(a - 0.025, a + 0.025, y - 0.75, y + 0.75, 0.05, 0.09, '#1f2c36').bloque(a - 0.45, a + 0.45, y - 1.42, y - 1.17, 0, 0.08, '#8d8881')
    for (const j of rango(3)) m.bloque(a - 0.42, a + 0.42, y - 1.39 + j * 0.08, y - 1.36 + j * 0.08, 0.08, 0.11, '#5f5b56')
  }
  // Costado sur casi ciego, y pocas ventanas al oriente
  const sur = t.lienzo('vidrio', S[1]), ori = t.lienzo('vidrio', S[2])
  for (const k of [2, 3, 4]) sur.bloque(14.2, 15, PB + P0 + P * k + 1.3, PB + P0 + P * k + 2.2, 0, 0.05, VID)
  for (const k of rango(5)) for (const a of [3.2, 6.9, 10.6]) { ori.bloque(a - 0.6, a + 0.6, PB + P0 + P * k + 1.2, PB + P0 + P * k + 2.4, 0, 0.05, VID); marco(t.lienzo('liso', S[2]), a, PB + P0 + P * k + 1.8, 1.2, 1.2, 0.12, 0.1, SOMBRA) }
  // Letrero, igual en el frente y en el costado sur
  m.bloque(0.5, 5, TOPE - 1.6, TOPE - 0.85, 0.06, 0.2, VERDE)
  t.lienzo('muro', S[1]).bloque(0.6, 5.1, TOPE - 1.6, TOPE - 0.85, 0.06, 0.2, VERDE)
  // Cubo de escalera y barandal en la azotea
  cuerpo(t, rect(F, 1.9, 6.4, -17.4, -12.6), { y0: H + 2, y1: TOPE + 1.5, color: '#cfc5ba', pretil: 0.2, techo: '#c9c0b5' })
  barandal(F, 6.6, L - 0.3, TOPE + 0.05, -12.8, '#8f9294', 0.9)
  const norte = t.lienzo('muro', S[5]); barandal(norte, 0.2, norte.largo - 0.2, TOPE + 0.05, -0.2, '#8f9294', 0.9)
  equipos(F, H, [10.5, -9], [10.5, -5.5]); F.pon(new THREE.CylinderGeometry(0.75, 0.75, 1.7, 12), '#2e3134', 8.6, H + 0.85, -15.4)

  // Cuerpo bajo del sur: velas de panel y la terraza con alberca encima
  const bajo: Punto[] = [SO, [4557.5, -821.5], [4576, -820], [4583.7, -814], [4572.2, -806.5]], TZ = PB + 5, dentro = encoge(bajo, 0.965), lb = lados(bajo)
  for (const [i, s] of lados(dentro).entries()) if (i < 4) { const l = t.lienzo('liso', s); l.bloque(0, l.largo, b, TZ + (i < 2 ? 0 : 1), -0.3, 0, PANEL) }
  t.losa('liso', dentro, TZ, '#a9684c')
  vela(t.lienzo('liso', lb[0]), [[0, 5.6], [7.4, 7], [t.lienzo('liso', lb[0]).largo, 5.5]], PB, b)
  vela(t.lienzo('liso', lb[1]), [[0, 5.5], [6.2, 6.8], [12.6, 5.5], [t.lienzo('liso', lb[1]).largo, 6.6]], PB, b)
  t.lienzo('muro', lb[0]).hueco(0.8, 3, PB + 1.5, PB + 3.7, 0.05, '#85888b', Claro.cancel); marco(t.lienzo('muro', lb[0]), 1.9, PB + 2.6, 2.2, 2.2, 0.2, 0.22, '#85888b')
  ;[[4.6, 2.7, 0.09], [6.4, 2.35, -0.07], [8.2, 2.8, 0.06], [10, 2.4, -0.1]].forEach(([a, h, g]) => torcida(t, lb[0], a, PB + h, 1, 1.05, g))
  ;[[5, 2.6, -0.07], [9, 2.4, 0.08], [13, 2.7, -0.06]].forEach(([a, h, g]) => torcida(t, lb[1], a, PB + h, 1, 1.05, g))
  // Alberca poligonal de unos 10 x 5 m
  const vaso = planta(F, [20, -3.4], [23.6, -2.6], [25.4, -5], [24.8, -12.4], [21.4, -13.4], [19.8, -9])
  t.losa('muro', encoge(vaso, 1.13), TZ + 0.05, '#e4dccf').losa('muro', vaso, TZ + 0.1, '#1e5fc0')
  for (const f of [-5.2, -7.4, -9.6]) F.bloque(17.28, 17.82, TZ, TZ + 0.25, f - 0.85, f - 0.7, '#b9b6af').bloque(17.28, 17.82, TZ, TZ + 0.25, f + 0.7, f + 0.85, '#b9b6af').bloque(17.2, 17.9, TZ + 0.25, TZ + 0.4, f - 0.95, f + 0.95, '#f1efea').bloque(17.2, 17.9, TZ + 0.4, TZ + 0.75, f - 0.95, f - 0.8, '#f1efea')
  // Pérgola de cuatro postes
  for (const a of [21, 25]) for (const f of [-15.2, -19]) m.bloque(a - 0.12, a + 0.12, TZ, TZ + 2.7, f - 0.12, f + 0.12, FIERRO)
  for (const a of [21, 25]) m.bloque(a - 0.1, a + 0.1, TZ + 2.7, TZ + 2.95, -19.5, -14.7, FIERRO)
  for (const f of reparte(-19.3, -14.9, 11)) m.bloque(20.5, 25.5, TZ + 2.95, TZ + 3.07, f - 0.05, f + 0.05, FIERRO)
  // Gimnasio acristalado, pegado a la torre
  const gim = rect(F, L + 0.1, L + 3.8, -17.6, -11.8)
  lados(gim).forEach((s, i) => { if (i !== 3) cancel(t, s, 0, t.lienzo('muro', s).largo, TZ, TZ + 2.8, { f: 0, paso: 1.2, vidrio: '#6f8d97', marco: FIERRO }) })
  m.bloque(L + 0.05, L + 4.1, TZ + 2.8, TZ + 3.05, -17.9, -11.5, '#d8d4cc')
  for (const [a, f] of [[L + 1, -1.4], [L + 3, -1.5], [26.2, -15], [26.4, -10.5], [19.2, -19.6], [22.6, -22]]) mata(m, a, TZ, f, 1.2, '#6f8a54', '#3f4144')

  // Cuerpo bajo del norte: triangular, con el remate en V y la cubierta curva detrás
  const norteBajo: Punto[] = [[4554, -781], NO, [4569.4, -791.4]], nl: Lado = [norteBajo[0], NO], N = t.lienzo('muro', nl)
  cuerpo(t, encoge(norteBajo, 0.94), { y0: 43, y1: PB + 4.2, color: PANEL, clase: 'muro', pretil: 0.1, techo: '#aeb4b6' })
  vela(t.lienzo('liso', nl), [[0, -1], [1.3, 6.9], [7.4, 4.9], [N.largo, 6.4]], PB, b)
  ;[[3, 3, -0.08], [5.4, 2.4, 0.07], [7.9, 2.8, -0.06], [10.4, 2.4, 0.09]].forEach(([a, h, g]) => torcida(t, nl, a, PB + h, 1, 1.05, g))
  const arco = (r: number, h: number) => rango(15).map(i => { const u = Math.PI * (1 - i / 14); return [9.3 + Math.cos(u) * r, PB + 4.1 + Math.sin(u) * h] as Punto })
  silueta(N, [...arco(3.7, 2.7), ...arco(3.4, 2.4).reverse()], -7, -1.2, '#7f9a88')
  N.pon(new THREE.ShapeGeometry(new THREE.Shape(arco(3.5, 2.5).map(q => new THREE.Vector2(...q)))), '#5d7470', 0, 0, -1.6)

  // Escalinata baja con su bloque verdoso, jardinera, árboles y adoquín
  piso(t, F, -13.6, L + 11.6, 0.1, 5.6, '#8a6a5e')
  escalones(F, 4.6, 11.4, PB, 4, 0, '#c9c1b6', 0.17, 0.4)
  F.bloque(7.2, 8.5, PB - 1.6, PB + 0.55, 0.7, 2.3, '#7f9a88')
  F.bloque(0.3, 4.2, PB - 1.8, PB + 0.1, 0.05, 1.6, '#a59c92').bloque(0.45, 4.05, PB + 0.1, PB + 0.16, 0.2, 1.45, '#6b5a45')
  for (const i of rango(9)) mata(m, 0.8 + i * 0.37, PB + 0.1, 0.55 + (i % 3) * 0.28, 1.1, i % 2 ? '#8f9a58' : '#a3a765')
  for (const a of [2.4, L - 2]) { F.bloque(a - 0.8, a + 0.8, PB - 1.8, t.suelo(...en(F, a, 3.6)) + 0.35, 2.8, 4.4, '#a59c92'); t.arbol(...en(F, a, 3.6), 8.5, 0.95) }
  for (const [a0, n] of [[-13.2, 5], [16.4, 4]]) for (const i of rango(n + 1)) piso(t, F, a0 + i * 2.6 - 0.06, a0 + i * 2.6 + 0.06, 0.6, 5.4, '#eeeeea', 0.18)
  fila(t, F, -13.2, -0.2, 5, 3.1, { salta: 3, s: -1 }); fila(t, F, 16.4, 26.8, 4, 3.1, { salta: 3, s: -1 })
}

// ── Másvida, Campus Cumbres ───────────────────────────────────────

function masvida(t: Taller) {
  const frente: Lado = [[4567.7, -617.8], [4576.6, -651.6]], M = t.lienzo('liso', frente), m = t.lienzo('muro', frente), L = M.largo
  const Y = 52.4, GRIS = '#7e858f', MARINO = '#25324a', TOLDO = '#2e3a36', TECHO = '#d9dcdc', H = Y + 13.2
  // Auditorio: caja alta al frente, cuerpo más alto al norte y cubierta más baja hacia el cerro
  const caja = (a0: number, a1: number, f0: number, f1: number, y1: number, pretil = 0.7) => { const c = rect(M, a0, a1, f0, f1); cuerpo(t, c, { y0: t.base(c), y1, color: BLANCO, pretil, techo: TECHO, corona: '#dfe1e4' }) }
  caja(0, L, -38.5, 0, H); caja(1.8, L, -54.4, -38, H - 1.2); caja(-22.2, 1, -46.2, -9.3, H + 1.7)
  equipos(M, H, [8, -14], [13, -14], [26, -26], [26, -20]); equipos(M, H + 1.7, [-15, -20], [-15, -30], [-6, -36])
  // Aleta de la esquina norte, con la arista redondeada
  M.bloque(0.6, 2.5, Y - 4, H + 2.2, -4, 0.7, BLANCO).bloque(-0.05, 0.6, Y - 4, H + 2.2, -4, 0.1, BLANCO)
  M.pon(new THREE.CylinderGeometry(0.65, 0.65, H + 6.2 - Y, 16), BLANCO, 0.6, (H + Y - 1.8) / 2, 0.05)
  // Panel de persiana, 16 x 10 m, con visera; el letrero encima, liso
  const a0 = 7, a1 = 23, y0 = Y + 0.5, y1 = Y + 10.5
  m.bloque(a0, a1, y0, y1, 0, 0.08, '#6a717b')
  for (const i of rango(66)) m.bloque(a0, a1, y0 + 0.04 + i * 0.151, y0 + 0.12 + i * 0.151, 0.08, 0.2, GRIS)
  for (const a of reparte(a0, a1, 4)) m.bloque(a - 0.05, a + 0.05, y0, y1, 0.08, 0.23, '#6a717b')
  m.bloque(a0 - 0.3, a1 + 0.3, y1, y1 + 0.18, 0, 1.1, '#e3e5e8')
  m.bloque(9.7, 20.3, Y + 11.25, Y + 12.75, 0.1, 0.25, MARINO)
  // Entrada acristalada bajo el toldo verde, con mesas
  cancel(t, frente, 13.5, 21.5, Y, Y + 2.8, { f: 0.45, paso: 1.15, vidrio: '#7c979d', marco: FIERRO, travesano: 2.2 })
  m.bloque(13.3, 21.7, Y + 2.8, Y + 2.95, 0.1, 0.62, FIERRO)
  perfil(m, [[0.25, Y + 3.7], [3.5, Y + 2.95], [3.5, Y + 2.7], [3.42, Y + 2.7], [3.42, Y + 2.9], [0.25, Y + 3.6]], 8, 22, TOLDO)
  for (const a of [8.2, 12.7, 17.3, 21.8]) m.bloque(a - 0.05, a + 0.05, Y, Y + 2.9, 3.3, 3.4, FIERRO)
  for (const a of [8.9, 10.7, 12.5]) {
    m.pon(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10), '#e9e6df', a, Y + 0.75, 1.9).bloque(a - 0.04, a + 0.04, Y, Y + 0.73, 1.86, 1.94, FIERRO)
    for (const s of [-1, 1]) m.bloque(a - 0.2, a + 0.2, Y + 0.42, Y + 0.47, 1.9 + s * 0.75 - 0.2, 1.9 + s * 0.75 + 0.2, '#4a5450').bloque(a - 0.2, a + 0.2, Y + 0.47, Y + 0.9, 1.9 + s * 0.95 - 0.02, 1.9 + s * 0.95 + 0.02, '#4a5450')
  }
  // Atrio y escalinata a todo lo ancho, con pasamanos
  M.bloque(0, L, Y - 4, Y, 0, 4, CONCRETO)
  escalones(M, 0, L, Y, 6, 4, '#c6c3bc')
  for (const a of reparte(0.4, L - 0.4, 5)) pasamanos(m, a, 4, Y, 6.1, Y - 1.02)
  // Escalera que sube al norte, pegada al muro remetido, y su puerta
  const [r0, r1, D] = [-9.3, -7.1, Y + 3]
  for (const i of rango(18)) M.bloque(-4.6 - i * 0.42, -4.18 - i * 0.42, Y - 3, Y + (i + 1) * 3 / 18, r0, r1, '#c6c3bc')
  M.bloque(-15.2, -11.7, Y - 3, D, r0, r1, '#c6c3bc').bloque(-14.8, -12.6, D, D + 2.5, r0, r0 + 0.08, FIERRO)
  barra(m, [-4.2, Y + 1.1, r1 - 0.08], [-11.7, D + 1, r1 - 0.08], 0.04, FIERRO); barandal(m, -15.2, -11.7, D, r1 - 0.08)
  for (const i of rango(6)) m.bloque(-4.63 - i * 1.4, -4.57 - i * 1.4, Y + i * 0.55, Y + i * 0.55 + 1.2, r1 - 0.11, r1 - 0.05, FIERRO)
  // Árboles redondos ante el muro
  for (const a of [25, 28.4, 31.8]) { M.bloque(a - 0.8, a + 0.8, Y, Y + 0.4, 1.1, 2.7, '#a3a09a'); t.arbol(...en(M, a, 1.9), 5.6, 1, Y + 0.3) }
  for (const a of [-20.5, -17, -13.5, -10, -6.5, -3]) t.arbol(...en(M, a, -4.6), 5.4, 1)

  // Oficinas: cuatro niveles con tres bandas de vidrio que doblan la esquina
  const of: Lado = [[4564, -566.4], [4568.7, -586.9]], O = t.lienzo('liso', of), o = t.lienzo('muro', of), B = 52.2, P = 3.65, T = B + P * 4, VID = '#a9c9cf', R = 19.6
  const bajo = planta(O, [0, 0], [21, 0], [21, -20], [14.8, -20], [14.8, -17.1], [0, -17.1]), alto = planta(O, [0, 0], [R, 0], [R, -20], [14.8, -20], [14.8, -17.1], [0, -17.1])
  cuerpo(t, bajo, { y0: t.base(bajo), y1: B + P - 0.05, color: BLANCO, pretil: 0.05, techo: '#cfd1d1' })
  const sa = lados(alto), [w0, w1] = [sa[0], sa[1]], q0 = t.lienzo('liso', w0), q1 = t.lienzo('liso', w1)
  sa.forEach((s, i) => { if (i > 1 && i < 5) { const l = t.lienzo('liso', s); l.bloque(0, l.largo, B, T + 0.4, -0.4, 0, BLANCO) } })
  { const l = t.lienzo('liso', sa[5]); l.bloque(0, l.largo, B, T + 0.4, -0.4, 0, BLANCO) }
  q0.bloque(0, 3, B, T + 0.4, -0.4, 0, BLANCO); q1.bloque(13, q1.largo, B, T + 0.4, -0.4, 0, BLANCO)
  t.lienzo('vidrio', w0).bloque(1, 2, B + P * 3 + 1.3, B + P * 3 + 2.3, 0, 0.05, '#6f8d97'); marco(q0, 1.5, B + P * 3 + 1.8, 1, 1, 0.08, 0.1, '#dfe1e4')
  for (const k of [1, 2, 3]) {
    const y = B + P * k
    cancel(t, w0, 3, R, y, y + P, { f: -0.15, paso: 1.2, vidrio: VID, marco: '#e8ecee' }); cancel(t, w1, 0, 13, y, y + P, { f: -0.15, paso: 1.2, vidrio: VID, marco: '#e8ecee' })
  }
  for (const k of [2, 3, 4]) { const y = B + P * k, h = k === 4 ? 0.45 : 0.22; q0.bloque(3, R + 0.5, y - 0.28, y + h, -0.4, 0.5, BLANCO); q1.bloque(0, 13, y - 0.28, y + h, -0.4, 0.5, BLANCO) }
  O.bloque(3, 21, B + P - 0.3, B + P + 0.2, 0, 0.5, BLANCO)
  t.losa('liso', alto, T, TECHO)
  // Balcón corrido al sur y barandal de la azotea
  const sb = t.lienzo('muro', lados(bajo)[1]); barandal(sb, 0.1, 16, B + P, -0.1); barandal(t.lienzo('muro', [en(O, 19.7, -0.1), en(O, 20.95, -0.1)]), 0, 1.25, B + P + 0.15, 0)
  sa.forEach((s, i) => { if (i < 2 || i === 5) { const l = t.lienzo('muro', s); barandal(l, 0.1, l.largo - 0.1, T + 0.42, -0.2, '#8f9294', 0.9) } })
  cuerpo(t, rect(O, 4, 9, -16, -11), { y0: T + 2.9, y1: T + 2.8, color: BLANCO, pretil: 0.2, techo: TECHO }); equipos(O, T, [14.5, -7])
  // Aulas detrás, sobre el terreno que sube
  const aulas = planta(O, [0, -17.1], [11.5, -17.1], [11.5, -21.8], [25.4, -21.8], [25.4, -45.6], [11.5, -45.6], [11.5, -29], [0, -29])
  cuerpo(t, aulas, { y0: t.base(aulas), y1: T + 0.7, color: '#eceef0', pretil: 0.6, techo: TECHO, corona: '#dfe1e4' }); equipos(O, T + 0.7, [18, -33], [18, -38])
  // Planta baja acristalada, y la losa colgada de un mástil sobre el pabellón de entrada
  cancel(t, of, 4.5, 18, B, B + 2.9, { f: 0.06, paso: 1.5, vidrio: '#7c979d', marco: '#dfe3e5' })
  O.bloque(3.5, 18.5, B - 4, B, 0, 9.4, CONCRETO)
  escalones(O, 6.5, 15.5, B, 5, 9.4, '#c6c3bc'); for (const a of [6.7, 11, 15.3]) pasamanos(o, a, 9.4, B, 11.15, B - 0.85)
  const LY = B + 4.7, tope: [number, number, number] = [15.3, B + 10.6, 7.6]
  O.bloque(5, 17, LY, LY + 0.32, 1.2, 9.2, BLANCO); o.pon(new THREE.CylinderGeometry(0.13, 0.2, 10.6, 10), '#fafbfc', 15.3, B + 5.3, 7.6)
  for (const [a, f] of [[5.4, 1.6], [16.6, 1.6], [5.4, 8.8], [16.6, 8.8], [8.4, 1.6], [13.6, 1.6]]) barra(o, tope, [a, LY + 0.32, f], 0.035, '#e8eaec')
  const pab = rect(O, 7.5, 14.5, 1.6, 6.6), pf = lados(pab)[0]
  cuerpo(t, pab, { y0: B, y1: B + 3.1, color: BLANCO, pretil: 0.25, techo: TECHO })
  cancel(t, pf, 0.8, 6.2, B, B + 2.4, { f: 0.06, paso: 1.08, vidrio: '#7c979d', marco: '#dfe3e5' })
  ;['#d8493f', '#e8a93a', '#58a35c', '#3f86c4', '#8c5aa8'].forEach((c, i) => t.lienzo('muro', pf).bloque(1.75 + i * 0.72, 2.35 + i * 0.72, B + 2.62, B + 3.12, 0.02, 0.1, c))
}

// ── Sol de Michoacán ──────────────────────────────────────────────

function sol(t: Taller) {
  const GRAFITO = '#74787f', LINEA = '#565a60', AZUL = '#33455a', ROJO = '#c8202f', MADERA = '#c89a5b', Y = 47.2, H = Y + 7.9
  // Ala norte: vidrio corrido bajo una franja de panel y cinco pilones
  const ala: Punto[] = [[4543.37, -699.48], [4551.1, -726.9], [4557, -731.3], [4558, -735.2], [4563.4, -739.1], [4577.6, -720.1], [4548.16, -698.13]], la = lados(ala), f = la[0], A = t.lienzo('muro', f), L = A.largo, b = t.base(ala) - 3
  cuerpo(t, ala, { y0: b + 3, y1: H, color: GRAFITO, clase: 'muro', techo: '#a9acae', corona: LINEA }, [0])
  A.bloque(0, L, Y + 5, H + 0.8, -0.4, 0, GRAFITO).bloque(-0.1, L + 0.1, H + 0.8, H + 0.98, -0.5, 0.1, LINEA).bloque(0, L, b, Y, -0.9, 0, AZUL).bloque(0, L, Y + 5, Y + 5.1, -0.9, -0.4, '#d8dadb')
  cancel(t, f, 0, L, Y, Y + 5, { f: -0.6, paso: 1.7, vidrio: '#566c77', travesano: 3.2 })
  const pilones = rango(5).map(i => 1.5 + i * 6.35)
  pilones.forEach((a, i) => A.bloque(a - 0.9, a + 0.9, b, H + 0.4, -0.3, 0.75, [ROJO, '#f0f1f2', ROJO, '#1f3a8a', '#f0f1f2'][i]))
  for (const i of rango(4)) A.bloque(pilones[i] + 2.35, pilones[i] + 4, Y + 6.3, Y + 6.6, 0.04, 0.12, '#f0f1f2')
  // Volumen esquinado del extremo sur, con su ventanilla
  t.lienzo('vidrio', la[1]).bloque(3, 4.6, Y + 1.4, Y + 2.8, 0, 0.06, '#2f3b43'); marco(t.lienzo('muro', la[1]), 3.8, Y + 2.1, 1.6, 1.4, 0.12, 0.14, '#2b2d30')
  // Muro bajo del extremo norte
  cuerpo(t, [[4542.5, -696.4], [4543.37, -699.48], [4548.16, -698.13], [4544.9, -695.7]], { y0: 47, y1: Y + 4.4, color: AZUL, clase: 'muro', pretil: 0.2, techo: '#80868b' })
  // Plataforma de exhibición con su fila de autos
  A.bloque(0.5, L, b, Y, 0, 5, '#9a9d9f').bloque(0.5, L, b, Y - 0.06, 5, 5.06, AZUL).bloque(0.5, L, Y - 0.06, Y + 0.12, 4.86, 5.12, AZUL)
  fila(t, A, 1, 11.8, 4, 2.7, { y: Y, colores: ['#eceeee', ROJO, '#26282b', '#b9bdc0'] }); fila(t, A, 15.8, L - 0.3, 5, 2.7, { y: Y, colores: ['#26282b', '#eceeee', ROJO, '#6a6d70'] })
  escalones(A, 12.2, 15.4, Y, 6, 5.1, '#b3b5b6')
  piso(t, A, 8, L + 1.5, 7.3, 12, '#8f9294')
  for (const i of rango(8)) { const a = 9 + i * 2.7; piso(t, A, a - 0.06, a + 0.06, 7.4, 12, '#eeeeea', 0.18); if (i < 7) { const q = pie(t, en(A, a + 1.35, 7.7)); A.bloque(a + 0.5, a + 2.2, q, q + 0.3, 7.6, 7.8, '#e0b93a') } }

  // Nave sur: boca de servicio al fondo del ángulo, franja de madera y vitrina
  const nave: Punto[] = [[4543.2, -769.2], [4580.9, -724.6], [4616, -754], [4597, -781], [4572.7, -793.9]], ln = lados(nave), nf = ln[3], N = t.lienzo('muro', nf), K = N.largo, F0 = 45.2, HN = F0 + 10.9, bn = t.base(nave) - 3, S0 = 23.9, S1 = 37.9, SY = 46
  cuerpo(t, nave, { y0: bn + 3, y1: HN, color: GRAFITO, clase: 'muro', pretil: 1.1, techo: '#9b9da0', corona: LINEA }, [3])
  cuerpo(t, [[4563.4, -739.1], [4565.6, -742.7], [4580.9, -724.6], [4577.6, -720.1]], { y0: 45, y1: H - 0.4, color: AZUL, clase: 'muro', techo: '#80868b' })
  N.bloque(0, S0, bn, HN + 1.1, -0.4, 0, AZUL).bloque(S0, S1, SY + 4.5, HN + 1.1, -0.4, 0, AZUL).bloque(S1, K, bn, HN + 1.1, -0.4, 0, GRAFITO).bloque(-0.1, K + 0.1, HN + 1.1, HN + 1.28, -0.5, 0.1, LINEA)
  // Hueco techado de 14 m con cortina clara
  N.bloque(S0, S1, bn, SY, -5, 0, '#a7a9aa').bloque(S0, S1, SY, SY + 4.5, -5.2, -5, '#d9dbdc').bloque(S0, S1, SY + 4.5, SY + 4.7, -5, -0.4, '#c9cbcc').bloque(S0 - 0.2, S0, SY, SY + 4.5, -5, -0.4, AZUL).bloque(S1, S1 + 0.2, SY, SY + 4.5, -5, -0.4, AZUL)
  for (const i of rango(14)) N.bloque(S0 + 0.3, S1 - 0.3, SY + 0.3 * i + 0.1, SY + 0.3 * i + 0.14, -5, -4.96, '#b9bcbe')
  for (const a of [27.4, 30.9, 34.4]) { t.lienzo('vidrio', nf).bloque(a - 0.55, a + 0.55, SY + 5.6, SY + 9.4, 0, 0.06, '#4d606b'); marco(N, a, SY + 7.5, 1.1, 3.8, 0.1, 0.14, '#0f151c') }
  auto(N, 34, SY, -2.4, '#eceeee')
  // Franja de madera y vitrina de 8 x 5 m con marco grueso
  N.bloque(39.6, 42.6, F0 - 1, HN + 1.1, 0.02, 0.22, MADERA)
  for (const a of reparte(39.6, 42.6, 6).slice(1, -1)) N.bloque(a - 0.02, a + 0.02, F0 - 1, HN + 1.1, 0.22, 0.25, '#a67c44')
  cancel(t, nf, 45.6, 53.6, F0 + 0.9, F0 + 5.9, { f: 0.1, paso: 2, vidrio: '#5d7683', travesano: 3.4 }); marco(N, 49.6, F0 + 3.4, 8, 5, 0.55, 0.6, MADERA)
  // Azotea de estacionamiento
  for (const [q, s] of [[-5, -1], [-16, 1], [-21.4, -1], [-32.5, 1]]) {
    fila(t, N, 5, 53, 18, q, { y: HN + 0.04, s, salta: 3 })
    for (const a of reparte(5, 53, 18)) N.bloque(a - 0.05, a + 0.05, HN - 0.05, HN + 0.04, q - 2.5, q + 2.5, '#e6e7e7')
  }
}

// ── Nissan Acueducto ──────────────────────────────────────────────

function nissan(t: Taller) {
  const GRIS = '#d5d8db', OSCURO = '#3d4044', Y = 44.2, H = Y + 7.7
  const sala: Punto[] = [[4600.8, -820.3], [4630, -844.5], [4650.1, -820.5], [4621.6, -797.4]], ls = lados(sala), b = t.base(sala) - 3
  cuerpo(t, sala, { y0: b + 3, y1: H, color: GRIS, clase: 'muro', techo: '#c9cccd', corona: '#b4b8bb' }, [0, 1])
  // Vidrio de piso a techo en los dos lados que dan al patio y a la avenida
  for (const i of [0, 1]) {
    const l = t.lienzo('muro', ls[i]), L = l.largo
    l.bloque(0, L, Y + 6, H + 0.8, -0.4, 0, GRIS).bloque(-0.1, L + 0.1, H + 0.8, H + 0.98, -0.5, 0.1, '#b4b8bb').bloque(0, L, b, Y, -1, 0, '#8f9294').bloque(0, L, Y + 5.9, Y + 6, -1, 0, '#eceeef')
   
    cancel(t, ls[i], 0, L, Y, Y + 5.9, { f: -0.7, paso: 2, vidrio: '#617a86', marco: '#54585c', travesano: 3 })
    for (const a of reparte(0.3, L - 0.3, 5)) l.bloque(a - 0.25, a + 0.25, b, Y + 6, -0.6, -0.1, '#c3c7ca')
  }
  // Pórtico oscuro de la entrada y letrero liso
  const F = t.lienzo('muro', ls[0]), v = t.lienzo('vidrio', ls[0])
  F.bloque(15.2, 16.2, b, H + 1.5, -0.3, 1.3, OSCURO).bloque(21.8, 22.8, b, H + 1.5, -0.3, 1.3, OSCURO).bloque(16.2, 21.8, Y + 4.4, H + 1.5, -0.3, 1.3, OSCURO)
  v.bloque(16.2, 21.8, Y, Y + 4.4, -0.5, -0.3, '#4c626d'); for (const a of [17.6, 19, 20.4]) F.bloque(a - 0.04, a + 0.04, Y, Y + 4.4, -0.3, -0.22, OSCURO)
  F.bloque(16.2, 21.8, b, Y, 0, 1.3, '#9a9d9f'); escalones(F, 16.2, 21.8, Y, 5, 1.3, '#b3b5b6')
  F.bloque(25.5, 33, Y + 6.8, Y + 7.6, 0.04, 0.16, OSCURO)
  equipos(F, H, [9, -10], [27, -20])
  // Taller con cortinas metálicas y lámina de poca pendiente
  const naveT: Punto[] = [[4621.6, -797.4], [4650.1, -820.5], [4659.6, -828.4], [4661.3, -826.4], [4669.8, -833.4], [4672.6, -830.1], [4682.8, -838.7], [4697.1, -821.9], [4641.6, -775.4]], T = 45.3
  const n: Punto = [Math.sin(40 * Math.PI / 180), Math.cos(40 * Math.PI / 180)], alto = (p: Punto) => T + 7 + ((p[0] - 4672) * n[0] + (p[1] + 834) * n[1]) * 0.055
  inclinado(t, 'liso', naveT, t.base(naveT) - 3, alto, '#eceeee', '#cdd1d3')
  lados(naveT).forEach(s => {
    const l = t.lienzo('muro', s), L = l.largo
    barra(l, [0, alto(s[0]) - 0.05, 0.05], [L, alto(s[1]) - 0.05, 0.05], 0.14, '#a4a9ac')
    if (L < 10 || L > 14 || s[0][0] > 4690) return
    const k = L > 12.8 ? 3 : 2, w = L / k
    for (const i of rango(k)) {
      const a = (i + 0.5) * w
      l.bloque(a - 1.65, a + 1.65, T - 2, T + 4.2, 0, 0.06, '#b7bcbf'); marco(l, a, T + 2.1, 3.3, 4.2, 0.12, 0.14, '#6a6e72')
      for (const j of rango(10)) l.bloque(a - 1.6, a + 1.6, T + 0.3 + j * 0.4, T + 0.34 + j * 0.4, 0.06, 0.1, '#989da0')
    }
  })
  // Autos al frente y, en cordón, junto a la sala que da al patio
  fila(t, F, 1, 14.5, 5, 4.4)
  fila(t, t.lienzo('muro', ls[1]), 3, 27, 4, 1.9, { ladeo: Math.PI / 2 })
}

// ── Kia Mil Cumbres ───────────────────────────────────────────────

function kia(t: Taller) {
  const PANO = '#e6e7e8', CLARO = '#f1f2f2', ROJO = '#b3162b', Y = 42.7, P0 = 5, P = 5.4, H = Y + P0 + P * 2
  const c: Punto[] = [[4711.6, -837.2], [4694.1, -859.3], [4703.3, -866.7], [4736, -880.8], [4740.2, -876.3], [4750.3, -884.2], [4760.2, -874.9]], s = lados(c), b = t.base(c) - 3
  cuerpo(t, c, { y0: b + 3, y1: H, color: PANO, clase: 'muro', pretil: 1.2, techo: '#c3c6c7', corona: '#c2c5c8' }, [1, 2, 4])
  // Frente quebrado sobre la lateral: vidrio abajo y dos niveles de panel con ventana corrida
  for (const i of [1, 2]) {
    const l = t.lienzo('muro', s[i]), L = l.largo, a0 = i === 1 ? 2.6 : 0
    l.bloque(0, L, Y + P0 - 0.5, H + 1.2, -0.4, 0, PANO).bloque(0, L, b, Y, -0.8, 0, '#85888b').bloque(-0.1, L + 0.1, H + 1.2, H + 1.38, -0.5, 0.1, '#c2c5c8')
    cancel(t, s[i], 0, L, Y, Y + P0 - 0.5, { f: -0.45, paso: 1.9, vidrio: '#5b727d', travesano: 3 })
    for (const a of reparte(0.3, L - 0.3, Math.round(L / 6))) l.bloque(a - 0.3, a + 0.3, b, Y + P0 - 0.5, -0.5, -0.06, CLARO)
   
    l.bloque(0, L, Y + P0 + P - 0.35, Y + P0 + P + 0.35, 0, 0.12, CLARO).bloque(0, L, Y + P0 - 0.5, Y + P0 - 0.1, 0, 0.12, CLARO)
    for (const k of [0, 1]) { const y = Y + P0 + P * k + 1.7; cancel(t, s[i], a0 + 1, L - 1.2, y, y + 2, { f: 0.1, paso: 1.5, vidrio: '#6b838e', marco: '#8b9094' }) }
  }
  // Franja roja en la esquina poniente y letrero liso
  t.lienzo('muro', s[1]).bloque(-0.12, 2.4, b, H + 1.9, -0.6, 0.35, ROJO)
  t.lienzo('muro', s[2]).bloque(4, 9, H - 0.15, H + 0.75, 0.05, 0.18, ROJO)
  // Los otros lados, sobrios
  for (const i of [0, 5, 6]) { const l = t.lienzo('muro', s[i]), L = l.largo; if (L > 20) for (const k of [0, 1]) for (const a of reparte(4, L - 4, Math.round(L / 7))) t.lienzo('vidrio', s[i]).bloque(a - 0.9, a + 0.9, Y + P0 + P * k + 2, Y + P0 + P * k + 3.4, 0, 0.06, '#6b838e') }
  // Acceso a servicio: paso alto con estructura oscura, lámina y lámparas colgantes
  const A = t.lienzo('muro', s[4]), L = A.largo, V = Y + 7, D = -6.5, YS = Y + 0.8
  A.bloque(0, L, V, H + 1.2, -0.4, 0, PANO).bloque(-0.1, L + 0.1, H + 1.2, H + 1.38, -0.5, 0.1, '#c2c5c8').bloque(0, 1.9, b, V, -0.4, 0, ROJO).bloque(L - 0.6, L, b, V, -0.4, 0, PANO)
  perfil(A, [[0, YS], [2.8, Y - 0.1], [2.8, Y - 2], [0, Y - 2]], 1.9, L - 0.6, '#a7a8a6')
  A.bloque(1.9, L - 0.6, b, YS, D, 0, '#a7a8a6').bloque(1.9, L - 0.6, Y, V, D - 0.2, D, CLARO).bloque(1.9, L - 0.6, Y + 3.3, Y + 4.1, D, D + 0.06, ROJO).bloque(1.7, 1.9, Y, V, D, -0.4, CLARO).bloque(L - 0.6, L - 0.4, Y, V, D, -0.4, CLARO).bloque(1.9, L - 0.6, V, V + 0.2, D, -0.4, '#8b9094')
  for (const f of [-0.2, -2.3, -4.4]) A.bloque(1.9, L - 0.6, V - 0.45, V - 0.2, f - 0.1, f + 0.1, FIERRO)
  for (const a of [2.1, 6.9, L - 0.8]) A.bloque(a - 0.13, a + 0.13, Y, V, -0.3, -0.04, FIERRO)
  for (const a of reparte(2.4, L - 1, 14)) A.bloque(a - 0.05, a + 0.05, V - 0.2, V, D, -0.4, '#6d7275')
  for (const a of [4.5, 9.3]) for (const f of [-1.6, -3.6]) A.bloque(a - 0.02, a + 0.02, V - 1.1, V - 0.4, f - 0.02, f + 0.02, FIERRO).pon(new THREE.CylinderGeometry(0.12, 0.32, 0.3, 10), '#fff0c4', a, V - 1.25, f)
  A.bloque(4, 7.6, YS, YS + 2.3, D, D + 0.08, '#c9cccd')
  // Tótem bajo rojo y blanco, y equipos en la azotea
  A.bloque(0.2, 1.2, b, Y + 2.9, 2, 2.3, CLARO).bloque(0.16, 1.24, Y + 1.9, Y + 2.95, 1.96, 2.34, ROJO)
  const R = t.lienzo('muro', s[2]); equipos(R, H, [12, -10], [18, -10], [24, -9])
  cuerpo(t, rect(R, 3, 8.5, -17, -11.5), { y0: H + 3, y1: H + 2.6, color: PANO, clase: 'muro', pretil: 0.2, techo: '#c3c6c7' })
}

// ── Toyota ────────────────────────────────────────────────────────

function toyota(t: Taller) {
  const ROJO = '#c4161c', MURO = '#ededed', NEGRO = '#232527', Y = 37.3, H = Y + 7.2
  // Sala de ventas: vidrio y franja roja
  const sala: Punto[] = [[4359.7, -821.9], [4387, -823.8], [4388.2, -805.8], [4361, -803.8]], ls = lados(sala), b = t.base(sala) - 3
  cuerpo(t, sala, { y0: b + 3, y1: H, color: MURO, techo: '#cfd1d1' }, [0, 1, 3])
  for (const i of [0, 1, 3]) {
    const l = t.lienzo('muro', ls[i]), L = l.largo
    l.bloque(0, L, Y + 5.5, H + 0.8, -0.4, 0, ROJO).bloque(0, L, Y + 5.38, Y + 5.5, -0.9, 0.05, '#d3d6d8').bloque(0, L, b, Y, -0.9, 0, '#9a9d9f')
    cancel(t, ls[i], 0, L, Y, Y + 5.38, { f: -0.6, paso: 1.7, vidrio: '#647d88', marco: '#a3a8ab', travesano: 3 })
    for (const a of reparte(0.3, L - 0.3, i ? 3 : 5)) l.bloque(a - 0.2, a + 0.2, b, Y + 5.38, -0.5, -0.1, '#d3d6d8')
  }
  const F = t.lienzo('muro', ls[0])
  F.bloque(9.5, 17.8, Y + 6.3, Y + 7.2, 0.04, 0.14, '#f2f2f2'); t.lienzo('vidrio', ls[0]).bloque(12, 15.4, Y, Y + 2.7, -0.6, -0.42, '#465962'); F.bloque(11.8, 15.6, Y + 2.7, Y + 2.95, -0.6, -0.05, '#8b9094')
  equipos(F, H, [7, -9], [20, -9])
  // Taller de bloque blanco
  const naveT: Punto[] = [[4409.7, -805.6], [4410.3, -798], [4411.9, -798.2], [4413.9, -775.6], [4363.1, -771], [4360.4, -801.2]], T = 38, HT = T + 8.2
  cuerpo(t, naveT, { y0: t.base(naveT), y1: HT, color: MURO, techo: '#c6c9ca', corona: '#d6d8d8' })
  const S = t.lienzo('muro', lados(naveT).find(([p, q]) => q[0] === 4409.7 && p[0] === 4360.4)!), v = t.lienzo('vidrio', [[4360.4, -801.2], [4409.7, -805.6]]), L = S.largo, a = L - 10.8
  S.bloque(a - 5, a + 5, T - 2, T + 4, 0, 0.05, '#2f3336'); marco(S, a, T + 2, 10, 4, 0.2, 0.22, '#c9cccd'); S.bloque(a - 4.9, a + 4.9, T + 3.3, T + 3.9, 0.05, 0.14, '#6d7275')
  for (const i of rango(4)) { const x = a + (i - 1.5) * 2.6; v.bloque(x - 0.75, x + 0.75, T + 4.95, T + 6.35, 0, 0.05, '#33424a'); marco(S, x, T + 5.65, 1.5, 1.4, 0.1, 0.12, '#cfd1d1'); S.bloque(x - 0.025, x + 0.025, T + 4.95, T + 6.35, 0.05, 0.09, NEGRO) }
  S.bloque(a - 3.2, a + 3.2, T + 7, T + 8.1, 0.04, 0.16, NEGRO)
  equipos(S, HT, [14, -12], [30, -18]); for (const x of reparte(8, L - 8, 4)) S.bloque(x - 0.6, x + 0.6, HT - 0.05, HT + 0.12, -24, -5, '#eef3f3')
  // Patio oriente: velaria blanca y beige sobre postes rojos inclinados
  const E = t.lienzo('muro', ls[1]), g = t.suelo(4398, -813), W = 13.5, a0 = 5.6, a1 = 16.2, f0 = 2.4, f1 = f0 + W, n = 12
  piso(t, E, 4.6, 17.2, 0.2, 18, '#a7a8a6')
  for (const [x, c] of [[4.9, '#e0b93a'], [16.9, ROJO]] as const) piso(t, E, x - 0.12, x + 0.12, 0.4, 17.6, c, 0.18)
  const lona = (u: number, w: number, d: number) => { const x = a0 + (a1 - a0) * u, z = f0 + (f1 - f0) * w, p = en(E, x, z); return [p[0], g + 3.9 + 1.1 * ((2 * u - 1) * (2 * w - 1)) + 0.5 * (1 - (2 * u - 1) ** 2) + d, -p[1]] }
  for (const j of rango(n)) {
    const pos: number[] = []
    for (const i of rango(n)) for (const [d, q] of [[0, [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]], [-0.04, [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]]] as const) for (const [p, r] of q) pos.push(...lona((i + p) / n, (j + r) / n, d))
    t.liso.add(malla(pos), Math.floor(j / 2) % 2 ? '#d9c7a4' : '#f4f3ee')
  }
  for (const [u, w] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    const x = u ? a1 : a0, z = w ? f1 : f0, y = g + 3.9 + 1.1 * (2 * u - 1) * (2 * w - 1), dx = u ? 0.9 : -0.9, dz = w ? 0.9 : -0.9
    barra(E, [x + dx * 0.2, t.suelo(...en(E, x, z)) - 0.5, z + dz * 0.2], [x + dx, y + 0.5, z + dz], 0.13, ROJO); barra(E, [x + dx, y + 0.45, z + dz], [x, y, z], 0.03, FIERRO)
  }
  fila(t, E, 5.8, 16.2, 4, 5.4, { s: -1 }); fila(t, E, 5.8, 16.2, 4, 12.8)
}

// ── Mazda ─────────────────────────────────────────────────────────

function mazda(t: Taller) {
  const CARBON = '#63666a', LINEA = '#484b4f', NEGRO = '#323335', MADERA = '#6b4a35', Y = 42.3, H = Y + 9.6
  const c: Punto[] = [[4450.9, -705.3], [4430.9, -703.4], [4429.6, -716.8], [4417, -715.6], [4415.2, -734.5], [4417.9, -734.8], [4416.1, -753], [4445.9, -755.8]], s = lados(c), b = t.base(c) - 3
  const fr = s.findIndex(([p]) => p[0] === 4445.9), F = t.lienzo('muro', s[fr]), L = F.largo
  cuerpo(t, c, { y0: b + 3, y1: H, color: CARBON, clase: 'muro', techo: '#8d9092', corona: LINEA }, [fr])
  // Frente oriente: vidrio oscuro y franja de panel cuyo remate sube un poco hacia el norte
  silueta(F, [[0, Y + 6], [L, Y + 6], [L, H + 1.5], [0, H + 0.8]], -0.4, 0, CARBON)
  F.bloque(0, L, b, Y, -0.9, 0, '#55585b').bloque(0, L, Y + 5.88, Y + 6, -0.9, 0, LINEA)
  cancel(t, s[fr], 0, L, Y, Y + 5.88, { f: -0.6, paso: 1.7, vidrio: '#3a474e', marco: '#1a1b1c', travesano: 3 })
  // El vidrio dobla la esquina norte
  const nn = s[(fr + 1) % s.length]; cancel(t, nn, 0, 8, Y + 0.6, Y + 5.88, { f: 0.1, paso: 1.7, vidrio: '#3a474e', marco: '#1a1b1c', travesano: 2.4 })
  // Torre negra de la entrada, al sur del letrero
  F.bloque(22, 25, b, H + 2.5, -1.2, 0.9, NEGRO)
  F.bloque(29.5, 38, Y + 7.6, Y + 8.4, 0.05, 0.17, '#d3d6d8')
  // Marquesina volada con plafón de madera y luces
  F.bloque(30.3, 44, Y + 4.7, Y + 5.2, 0, 4.8, '#7b7e82').bloque(30.4, 43.9, Y + 4.62, Y + 4.7, 0.1, 4.7, MADERA)
  for (const a of reparte(31.5, 42.8, 5)) for (const f of [1.6, 3.8]) F.bloque(a - 0.14, a + 0.14, Y + 4.58, Y + 4.62, f - 0.14, f + 0.14, '#fff0c4')
  for (const a of [30.8, 35, 39.2, 43.4]) F.pon(new THREE.CylinderGeometry(0.11, 0.11, 8.7, 8, 1, true), '#8b9094', a, Y + 0.35, 4.4)
  fila(t, F, 31, 43.2, 4, 2.4, { colores: ['#8f1d22', '#eceeee', '#26282b'] })
  equipos(F, H, [10, -12], [16, -12], [34, -12], [40, -10])
  // Paso techado del poniente: la calle de servicio cruza por debajo
  const paso: Punto[] = [[4417, -715.6], [4408.1, -714.8], [4406.3, -733.7], [4415.2, -734.5]]
  for (const l of lados(paso)) { const m = t.lienzo('muro', l); m.bloque(0, m.largo, Y + 4.6, Y + 6, -0.3, 0, CARBON) }
  t.losa('muro', paso, Y + 5.7, '#8d9092')
  const W = t.lienzo('muro', lados(paso).find(([p]) => p[0] === 4408.1)!); W.bloque(0.3, W.largo - 0.3, Y + 4.55, Y + 4.65, -8.8, -0.3, '#a9acae')
  for (const a of reparte(0.4, W.largo - 0.4, 3)) W.bloque(a - 0.2, a + 0.2, b - 2, Y + 4.6, -0.5, -0.1, LINEA)
}

export const OBRAS: Obra[] = [
  { id: 'turotel', centro: [4563, -802], uso: Uso.cuarto, haz: turotel },
  { id: 'mas-vida-cumbres', centro: [4594, -612], haz: masvida },
  { id: 'sol-de-michoacan', centro: [4576, -752], haz: sol },
  { id: 'nissan-acueducto', centro: [4640, -815], uso: Uso.tienda, haz: nissan },
  { id: 'kia-mil-cumbres', centro: [4725, -862], uso: Uso.tienda, haz: kia },
  { id: 'toyota-morelia', centro: [4384, -797], uso: Uso.tienda, haz: toyota },
  { id: 'mazda-ravisa', centro: [4431, -730], uso: Uso.tienda, haz: mazda },
]
