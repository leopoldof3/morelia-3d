export type Malla = { cols: number; rows: number; west: number; south: number; step: number; z: number[] }
export type Relieve = { base: number; cerca: Malla; lejos: Malla }
/** Bloque de 1 km. Coordenadas en decímetros desde su esquina suroeste, cada línea en diferencias. */
export type Bloque = {
  /** tipo: 0 colonia media, 1 centro histórico, 2 nave o edificio de gran planta, 3 colonia popular, 4 residencial reciente.
   * fachadas: una marca por lado. 0 ciego, 1 con vanos, 2 frente de avenida, x tapado por el vecino. */
  e: [alto: number, tipo: number, semilla: number, fachadas: string, anillos: number[][]][]
  p: [alto: number, desde: number, techo: number, forma: string, color: string, anillo: number[]][]
  /** clase: 0 calle, 1 peatonal, 2 agua, 3 vía de tren, 4 terracería */
  c: [clase: number, ancho: number, linea: number[]][]
  a: [tipo: 'parque' | 'plaza' | 'cancha' | 'agua' | 'bosque' | 'asfalto' | 'andador' | 'zanja', anillos: number[][]][]
  t: number[]
  /** bardas al paño de la banqueta: de x0,y0 a x1,y1 vistas desde la casa, el fondo del frente, tipo y semilla de la casa */
  b?: [x0: number, y0: number, x1: number, y1: number, fondo: number, tipo: number, semilla: number][]
  /** contornos de lo que tiene modelo propio */
  m?: number[][]
  /** firme de las calles locales: 0 asfalto, 1 concreto, 2 adoquín */
  f?: number
  /** avenidas y ejes con capa propia que cruzan el bloque */
  v?: [ancho: number, linea: number[]][]
  /** casas de los bloques de junto que se meten en este */
  o?: [alto: number, anillo: number[]][]
}
/** Lo que el worker arma para las calles de colonia. `campo`: distancia al asfalto, a la calle con banqueta, luz de poste y terreno suelto. */
export type Calles = { lado: number; campo: Uint8Array<ArrayBuffer>; postes: Float32Array; cables: Float32Array; autos: Float32Array; arboles: Float32Array; matas: Float32Array; pintura: Float32Array; tono: Float32Array }
export type Indice = { bloques: string[]; /** edificios por bloque */ casas: Record<string, number>; lejos: Record<string, number>; avenidas: string[] }
export type Lote = { pos: Float32Array; nor: Int8Array; col: Uint8Array; uv: Float32Array; /** ancho y alto de vano, semilla y uso; vacío donde no hay vanos */ tra: Uint8Array }
export type Parte = { fachada: Lote; liso: Lote; reja: Lote; /** silvestres y podados */ bosque: { matriz: Float32Array; color: Float32Array }[] }
export type Construido = { clave: string; partes: Parte[]; tinacos: Float32Array; tinacosClaros: Float32Array; calles: Calles }

export const AREA = { west: -11000, south: -9000, east: 11000, north: 8000 }
export const LADO = 1000
/** Camellones con obra propia que el arroyo rodea: x, y y medio ancho de cada punto del eje, en metros. Sin ellos, las calles de ancho fijo de OSM los pisan. */
export const ISLAS: [x: number, y: number, medio: number][][] = [
  // Avenida Acueducto de oriente a poniente: monumento a Los Constructores, caja de agua y arcos hasta la calle que los cruza
  [[2509, -630.7, 1.7], [2499, -628.7, 2.7], [2492, -627.3, 3.5], [2474, -623.5, 3.7], [2460.5, -620.4, 3.5], [2453, -618.2, 2.1], [1895.6, -507.7, 2.1], [1745, -478, 2.1]],
]
export const esquina = (clave: string) => {
  const [i, j] = clave.split('_').map(Number)
  return [AREA.west + i * LADO, AREA.south + j * LADO]
}

/** Interpola la elevación en metros sobre el origen. */
export function altura(m: Malla, x: number, y: number) {
  const u = Math.min(Math.max((x - m.west) / m.step, 0), m.cols - 1.001)
  const v = Math.min(Math.max((y - m.south) / m.step, 0), m.rows - 1.001)
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
  const at = (c: number, r: number) => m.z[r * m.cols + c]
  return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 10
}

/** Elevación sobre los dos triángulos de cada celda, igual que la malla dibujada. */
export function alturaPlana(m: Malla, x: number, y: number) {
  const u = Math.min(Math.max((x - m.west) / m.step, 0), m.cols - 1.001), v = Math.min(Math.max((y - m.south) / m.step, 0), m.rows - 1.001)
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * m.cols + i
  const so = m.z[k], ne = m.z[k + m.cols + 1]
  return (a >= b ? so + (m.z[k + 1] - so) * a + (ne - m.z[k + 1]) * b : so + (m.z[k + m.cols] - so) * b + (ne - m.z[k + m.cols]) * a) / 10
}

/** El archivo guarda cada fila en diferencias. */
export function abreMalla(m: Malla) {
  for (let r = 0; r < m.rows; r++) for (let c = 1; c < m.cols; c++) m.z[r * m.cols + c] += m.z[r * m.cols + c - 1]
}

/** Deshace las diferencias y pasa a metros. */
export function metros(d: number[]) {
  const o = new Array<number>(d.length)
  let x = 0, y = 0
  for (let i = 0; i < d.length; i += 2) {
    o[i] = (x += d[i]) / 10
    o[i + 1] = (y += d[i + 1]) / 10
  }
  return o
}

export async function cargar(archivo: string) {
  const r = await fetch(`./data/${archivo}`)
  if (!r.ok) throw new Error(`${archivo}: ${r.status}`)
  return r
}

/** Los `.bin` van en gzip, que GitHub Pages no comprime por su cuenta. */
export const cargarBin = async (archivo: string) => new Response((await cargar(archivo)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()

/** Azar repetible para que la ciudad se vea igual en cada visita. */
export function azar(semilla: number) {
  let s = semilla
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
