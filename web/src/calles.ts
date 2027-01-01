/** Calles de colonia de un bloque: mapa de distancias para el suelo y lo que hay en la banqueta. Corre en el worker. */
import { alturaPlana, azar, ISLAS, LADO, metros, type Bloque, type Calles, type Malla } from './datos'

/** Lado del centro histórico, que trae su propia capa. */
const CENTRO = [-1250, -750, 1700, 750]
/** El mapa guarda distancias entre -8 y 8 m. */
const ALCANCE = 8

/** Rellena por renglones un polígono con huecos. */
function rellena(anillos: number[][], n: number, pon: (k: number) => void) {
  const s = n / LADO, lineas = anillos.map(a => metros(a).map(v => v * s - 0.5))
  let y0 = Infinity, y1 = -Infinity
  for (const l of lineas) for (let i = 1; i < l.length; i += 2) { y0 = Math.min(y0, l[i]); y1 = Math.max(y1, l[i]) }
  for (let j = Math.max(0, Math.ceil(y0)); j <= Math.min(n - 1, Math.floor(y1)); j++) {
    const cortes: number[] = []
    for (const l of lineas) for (let i = 0, p = l.length - 2; i < l.length; p = i, i += 2)
      if (l[i + 1] > j !== l[p + 1] > j) cortes.push(l[i] + (j - l[i + 1]) / (l[p + 1] - l[i + 1]) * (l[p] - l[i]))
    cortes.sort((a, b) => a - b)
    for (let q = 0; q + 1 < cortes.length; q += 2)
      for (let i = Math.max(0, Math.ceil(cortes[q])); i <= Math.min(n - 1, Math.floor(cortes[q + 1])); i++) pon(j * n + i)
  }
}

export function calles(b: Bloque, ox: number, oy: number, relieve: Malla, n: number): Calles {
  const paso = LADO / n, r = azar(ox * 11 + oy * 5)
  const asfalto = new Float32Array(n * n).fill(ALCANCE), banqueta = asfalto.slice(), avenida = asfalto.slice(), luz = new Float32Array(n * n)
  /** Lo que tiene piso duro alrededor: casas, plazas comerciales y estacionamientos. */
  const duro = new Float32Array(n * n)
  const libre = new Uint8Array(n * n).fill(1), casa = new Uint8Array(n * n), explanada = new Uint8Array(n * n), lote = new Uint8Array(n * n), propio = new Uint8Array(n * n)
  /** Donde no cabe un auto: casas, jardines y modelos propios, siempre a un metro para que el celular acierte igual. */
  const N = 1024, ocupa = new Uint8Array(N * N)
  /** `medio` es el medio ancho, uno para toda la línea o uno por punto. */
  const traza = (l: number[], medio: number | number[], ...mapas: Float32Array[]) => {
    for (let q = 0; q + 3 < l.length; q += 2) {
      const [x0, y0, x1, y1] = [l[q], l[q + 1], l[q + 2], l[q + 3]], dx = x1 - x0, dy = y1 - y0, largo2 = dx * dx + dy * dy || 1
      const [m0, m1] = typeof medio === 'number' ? [medio, medio] : [medio[q / 2], medio[q / 2 + 1]], R = Math.max(m0, m1) + ALCANCE
      const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - R) / paso)), i1 = Math.min(n - 1, Math.ceil((Math.max(x0, x1) + R) / paso))
      const j0 = Math.max(0, Math.floor((Math.min(y0, y1) - R) / paso)), j1 = Math.min(n - 1, Math.ceil((Math.max(y0, y1) + R) / paso))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = (i + 0.5) * paso - x0, py = (j + 0.5) * paso - y0, t = Math.min(1, Math.max(0, (px * dx + py * dy) / largo2))
        const d = Math.sqrt((px - t * dx) ** 2 + (py - t * dy) ** 2) - m0 - (m1 - m0) * t, k = j * n + i
        for (const m of mapas) if (d < m[k]) m[k] = d
      }
    }
  }
  const vias = b.c.filter(c => c[0] === 0).map(([, ancho, pts]) => ({ ancho: ancho / 10, l: metros(pts) }))
  // Los accesos y pasillos de estacionamiento no llevan banqueta
  for (const v of vias) traza(v.l, v.ancho / 2, asfalto, ...(v.ancho >= 6 ? [banqueta] : []))
  for (const [ancho, pts] of b.v ?? []) traza(metros(pts), ancho / 20, avenida)
  // El arroyo se abre alrededor de los camellones con obra propia
  const isla = new Float32Array(n * n).fill(ALCANCE)
  for (const eje of ISLAS) traza(eje.flatMap(([x, y]) => [x - ox, y - oy]), eje.map(p => p[2]), isla)
  for (let k = 0; k < n * n; k++) if (isla[k] < ALCANCE) {
    for (const m of [asfalto, banqueta]) m[k] = Math.max(m[k], -isla[k])
    if (isla[k] < 0) duro[k] = 1
  }
  for (const [tipo, anillos] of b.a) if (tipo !== 'bosque' && tipo !== 'zanja') rellena(anillos, n, k => {
    libre[k] = 0
    if (tipo === 'andador' || tipo === 'asfalto') duro[k] = 1
    if (tipo === 'asfalto') lote[k] = 1
    // Luminarias bajas cada 20 m en las explanadas
    if (tipo === 'andador') {
      explanada[k] = 1
      const x = ((k % n + 0.5) * paso + ox) / 20, y = ((Math.floor(k / n) + 0.5) * paso + oy) / 20
      luz[k] = 0.1 + 0.34 * Math.max(0, 1 - 5.2 * ((x - Math.round(x)) ** 2 + (y - Math.round(y)) ** 2)) ** 2
    }
    else if (tipo === 'asfalto') luz[k] = Math.max(luz[k], 0.14)
  })
  for (const anillos of [...b.e.map(e => e[4]), ...(b.o ?? []).map(o => [o[1]]), ...(b.m ?? []).map(a => [a]), ...b.a.filter(([t]) => t === 'parque' || t === 'cancha' || t === 'agua' || t === 'bosque').map(a => a[1])]) rellena(anillos, N, k => { ocupa[k] = 1 })
  for (const anillos of [...b.e.map(e => e[4]), ...(b.o ?? []).map(o => [o[1]])]) rellena(anillos, n, k => { casa[k] = duro[k] = 1 })
  // Donde hay un modelo propio no van postes, autos ni plantas de colonia
  for (const anillo of b.m ?? []) rellena([anillo], n, k => { propio[k] = 1 })
  // El centro está alumbrado por sus propios faroles; aquí solo se evita que los huecos entre losas queden negros
  for (let k = 0; k < n * n; k++) {
    const x = (k % n + 0.5) * paso + ox, y = (Math.floor(k / n) + 0.5) * paso + oy, enCentro = x > CENTRO[0] && x < CENTRO[2] && y > CENTRO[1] && y < CENTRO[3]
    if (enCentro || asfalto[k] < 0.5) luz[k] = Math.max(luz[k], enCentro ? 0.2 : 0.1)
  }

  const lee = (m: Float32Array, x: number, y: number) => {
    const u = Math.min(n - 1.001, Math.max(0, x / paso - 0.5)), v = Math.min(n - 1.001, Math.max(0, y / paso - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, k = j * n + i
    return (m[k] * (1 - a) + m[k + 1] * a) * (1 - c) + (m[k + n] * (1 - a) + m[k + n + 1] * a) * c
  }
  // Entre dos pasillos de estacionamiento que casi se tocan no quedan rendijas de otro piso
  const rendijas: number[] = []
  for (let k = 0; k < n * n; k++) if (lote[k] && asfalto[k] > -0.5 && asfalto[k] < 0.75 && banqueta[k] > 3) {
    const x = (k % n + 0.5) * paso, y = (Math.floor(k / n) + 0.5) * paso
    if ([[1.5, 0], [0, 1.5], [1.06, 1.06], [1.06, -1.06]].some(([a, c]) => lee(asfalto, x - a, y - c) < 0 && lee(asfalto, x + a, y + c) < 0)) rendijas.push(k)
  }
  for (const k of rendijas) asfalto[k] = -0.5
  const celda = (x: number, y: number) => Math.min(n - 1, Math.max(0, Math.floor(y / paso))) * n + Math.min(n - 1, Math.max(0, Math.floor(x / paso)))
  const suelto = (x: number, y: number, e: number) => isla[celda(x, y)] > 0.8 && !propio[celda(x, y)] && !casa[celda(x, y)] && !casa[celda(x + e, y)] && !casa[celda(x - e, y)] && !casa[celda(x, y + e)] && !casa[celda(x, y - e)]
  /** Un auto cabe si ninguna parte suya pisa casa, jardín, modelo propio u otro auto. En la orilla no se sabe qué hay en el bloque vecino. */
  const cabe = (x: number, y: number, ux: number, uy: number) => {
    if (x < 3.2 || y < 3.2 || x > LADO - 3.2 || y > LADO - 3.2) return false
    for (let i = 0; i < autos.length; i += 4) if (Math.abs(autos[i] - ox - x) < 4.6 && Math.abs(autos[i + 1] - oy - y) < 4.6) {
      const dx = autos[i] - ox - x, dy = autos[i + 1] - oy - y
      if (Math.abs(dx * ux + dy * uy) < 4.4 && Math.abs(dy * ux - dx * uy) < 2) return false
    }
    return [-2.7, -1.8, -0.9, 0, 0.9, 1.8, 2.7].every(a => [-1.3, -0.45, 0.45, 1.3].every(f => {
      const i = Math.floor((x + ux * a - uy * f) / LADO * N), j = Math.floor((y + uy * a + ux * f) / LADO * N)
      return !ocupa[j * N + i]
    }))
  }
  const ajeno = (x: number, y: number) => x < 1 || y < 1 || x > LADO - 1 || y > LADO - 1 || lee(avenida, x, y) < 6
    || (x + ox > CENTRO[0] - 4 && x + ox < CENTRO[2] + 4 && y + oy > CENTRO[1] - 4 && y + oy < CENTRO[3] + 4)
  const alto = (x: number, y: number) => alturaPlana(relieve, x + ox, y + oy)

  const postes: number[] = [], cables: number[] = [], autos: number[] = [], arboles: number[] = [], matas: number[] = [], pintura: number[] = [], tono: number[] = []
  const alumbra = (x: number, y: number) => {
    const R = 17, i0 = Math.max(0, Math.floor((x - R) / paso)), i1 = Math.min(n - 1, Math.ceil((x + R) / paso))
    for (let j = Math.max(0, Math.floor((y - R) / paso)); j <= Math.min(n - 1, Math.ceil((y + R) / paso)); j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot((i + 0.5) * paso - x, (j + 0.5) * paso - y) / R
      if (d < 1) luz[j * n + i] = Math.min(1, luz[j * n + i] + 0.9 * (1 - d * d) ** 2)
    }
  }
  /** Casas como las levanta obra.worker.ts, con la altura de su azotea, por cuadros de 50 m. Un modelo propio no se cruza por alto que vaya el cable. */
  type Bulto = { lineas: number[][]; techo: number; x0: number; y0: number; x1: number; y1: number }
  const bultos: Bulto[][] = Array.from({ length: 400 }, () => []), cuadro = (v: number) => Math.min(19, Math.max(0, Math.floor(v / 50)))
  for (const [h, anillos] of [...b.e.map(e => [e[0] / 10, e[4]] as const), ...(b.o ?? []).map(o => [o[0] / 10, [o[1]]] as const), ...(b.m ?? []).map(a => [Infinity, [a]] as const)]) {
    const lineas = anillos.map(metros), l = lineas[0], o: Bulto = { lineas, techo: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }
    for (let i = 0; i < l.length; i += 2) {
      o.techo += alturaPlana(relieve, l[i] + ox, l[i + 1] + oy) / l.length * 2
      o.x0 = Math.min(o.x0, l[i]); o.x1 = Math.max(o.x1, l[i]); o.y0 = Math.min(o.y0, l[i + 1]); o.y1 = Math.max(o.y1, l[i + 1])
    }
    o.techo += h
    for (let j = cuadro(o.y0 - 1); j <= cuadro(o.y1 + 1); j++) for (let i = cuadro(o.x0 - 1); i <= cuadro(o.x1 + 1); i++) bultos[j * 20 + i].push(o)
  }
  /** Sin las casas que se meten del bloque de junto, cerca de la orilla no se sabe si el hilo libra: casi ninguna entra más de 11 m. */
  const orilla = b.o ? 0 : 11
  type Poste = { x: number; y: number; z: number; ux: number; uy: number; s: number }
  /** Hilos de poste a poste: qué tan al lado, a qué altura y cuánto cuelgan. */
  const HILOS = [[-0.45, 7.35], [0, 7.5], [0.45, 7.35], [0.1, 6.1]], cuelga = (g: number) => 2.16 * g * (1 - g)
  /** Los hilos libran casas: pasan lejos del muro, o por encima de la azotea con todo y tinaco. */
  const libra = (a: Poste, c: Poste) => {
    const dx = c.x - a.x, dy = c.y - a.y, aire = 0.45 + 0.3
    for (let k = 0, n = Math.ceil(Math.hypot(dx, dy)); k <= n; k++) {
      const t = k / n, x = a.x + dx * t, y = a.y + dy * t, baja = a.z + (c.z - a.z) * t + 6.1 - cuelga(t) - 1.4
      if (Math.min(x, y, LADO - x, LADO - y) < orilla) return false
      for (const { lineas, techo, x0, y0, x1, y1 } of bultos[cuadro(y) * 20 + cuadro(x)]) {
        if (techo < baja || x < x0 - aire || x > x1 + aire || y < y0 - aire || y > y1 + aire) continue
        let dentro = false
        for (const l of lineas) for (let i = 0, p = l.length - 2; i < l.length; p = i, i += 2) {
          const ex = l[p] - l[i], ey = l[p + 1] - l[i + 1], q = Math.min(1, Math.max(0, ((x - l[i]) * ex + (y - l[i + 1]) * ey) / (ex * ex + ey * ey || 1)))
          if (Math.hypot(x - l[i] - ex * q, y - l[i + 1] - ey * q) < aire) return false
          if (l[i + 1] > y !== l[p + 1] > y && x < l[i] + (y - l[i + 1]) / ey * ex) dentro = !dentro
        }
        if (dentro) return false
      }
    }
    return true
  }
  const raya = (x: number, y: number, ux: number, uy: number, largo: number, ancho: number, k: number[]) => {
    const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => {
      const X = x + ux * a * largo / 2 - uy * c * ancho / 2, Y = y + uy * a * largo / 2 + ux * c * ancho / 2
      return [X, alto(X, Y) + 0.03, -Y]
    })
    for (const i of [0, 1, 2, 0, 2, 3]) { pintura.push(...p[i]); tono.push(...k) }
  }
  for (const { ancho, l } of vias) {
    if (ancho < 6) continue
    let previo: Poste | null = null, s = 0, paradas: Poste[] = []
    const total = l.reduce((t, _, i) => i > 1 && i % 2 === 0 ? t + Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) : t, 0)
    /** En una bifurcación no se juntan los postes de las dos calles. */
    const solo = (x: number, y: number) => { for (let i = 0; i < postes.length; i += 4) if (Math.hypot(postes[i] - x, -postes[i + 2] - y) < 7) return false; return true }
    const lado = r() < 0.5 ? -1 : 1, conTope = ancho < 8 && total > 95 && r() < 0.4
    let parada = 0, poste = 9 + r() * 8, auto = 7, arbol = 5 + r() * 12, guion = 3, tope = conTope ? total * (0.4 + r() * 0.2) : Infinity
    /** Pone un poste y lo une con el anterior si el hilo pasa libre. */
    const planta = (p: Poste, antes: Poste | null) => {
      postes.push(p.x, p.z, -p.y, Math.atan2(p.uy, p.ux) - lado * Math.PI / 2)
      const f = -lado * (0.55 + 1)
      alumbra(p.x - p.uy * f, p.y + p.ux * f)
      if (antes && Math.hypot(antes.x - p.x, antes.y - p.y) < 58 && libra(antes, p)) for (const [f, h] of HILOS) for (let e = 0; e < 5; e++) for (const g of [e / 5, (e + 1) / 5]) {
        const x0 = antes.x - antes.uy * f, y0 = antes.y + antes.ux * f, x1 = p.x - p.uy * f, y1 = p.y + p.ux * f
        cables.push(x0 + (x1 - x0) * g, antes.z + (p.z - antes.z) * g + h - cuelga(g), -(y0 + (y1 - y0) * g))
      }
    }
    // Recorre la calle cada medio metro y coloca cada cosa cuando le toca
    for (let q = 0; q + 3 < l.length; q += 2) {
      const L = Math.hypot(l[q + 2] - l[q], l[q + 3] - l[q + 1])
      if (L < 0.01) continue
      const ux = (l[q + 2] - l[q]) / L, uy = (l[q + 3] - l[q + 1]) / L
      const en = (t: number, f: number) => [l[q] + ux * t - uy * f, l[q + 1] + uy * t + ux * f]
      // En un cruce la otra calle hace que la orilla quede dentro del asfalto
      const despejado = (t: number, margen: number) => [-margen, 0, margen].every(a => [-1, 1].every(c => {
        const [x, y] = en(t + a, c * (ancho / 2 - 0.2))
        return lee(asfalto, x, y) > -0.9
      }))
      // Un camellón es otra calzada a pocos metros: de ese lado no se estaciona nadie ni hay casas que alumbrar
      const camellon = (t: number, c: number) => (ancho >= 8 ? [3, 5, 7, 9, 11, 13] : [3, 5]).some(d => { const [x, y] = en(t, c * (ancho / 2 + d)); return lee(asfalto, x, y) < -1.2 })
      for (let t = 0; t < L; t += 0.5, s += 0.5) {
        if (s >= parada) {
          parada = s + 3
          const [x, y] = en(t, lado * (ancho / 2 + 0.55))
          if (!ajeno(x, y) && lee(asfalto, x, y) > 0.25 && suelto(x, y, 0.5) && solo(x, y)) paradas.push({ x, y, z: alto(x, y), ux, uy, s })
        }
        if (s >= poste) {
          const hasta = paradas.at(-1)
          poste = s + 3
          if (hasta && hasta.s > s - 3) {
            // Donde la calle da vuelta, el hilo directo cortaría una casa: se acerca el siguiente poste hasta que libre
            for (let vez = 0; previo && hasta.s - previo.s < 58 && vez < 4 && !libra(previo, hasta); vez++) {
              const antes: Poste = previo, medio = [...paradas].reverse().find(p => p.s > antes.s + 9 && p.s < hasta.s - 9 && !arboles.some((_, i) => i % 3 === 0 && Math.hypot(arboles[i] - p.x, arboles[i + 1] - p.y) < 2.5) && libra(antes, p))
              if (!medio) break
              planta(medio, antes)
              previo = medio
            }
            planta(hasta, previo)
            previo = hasta; paradas = []
            poste = s + 36 + r() * 6
          }
        }
        if (s >= auto) {
          auto = s + 5.7
          for (const c of [-1, 1]) if (r() < (c === lado ? 0.16 : 0.34)) {
            const [x, y] = en(t, c * (ancho / 2 - 1.05))
            if (!ajeno(x, y) && lee(asfalto, x, y) < -0.95 && !camellon(t, c) && despejado(t, 6) && cabe(x, y, ux, uy) && Math.abs(s - tope) > 5) autos.push(x + ox, y + oy, Math.atan2(uy, ux) + (c > 0 ? Math.PI : 0) + (r() - 0.5) * 0.05, 1 + Math.floor(r() * 254))
          }
        }
        if (s >= arbol) {
          arbol = s + 11 + r() * 15
          const c = r() < 0.5 ? -1 : 1, [x, y] = en(t, c * (ancho / 2 + 1.05))
          if (r() < 0.42 && !ajeno(x, y) && lee(asfalto, x, y) > 0.7 && suelto(x, y, 1.3) && !(previo && Math.hypot(previo.x - x, previo.y - y) < 4)) arboles.push(x, y, r() < 0.4 ? -2.7 - r() * 0.9 : 3 + r() * 2.6)
        }
        if (s >= guion) {
          guion = s + 7
          // Con camellón la calzada es de un solo sentido y tres carriles
          const lados = ancho >= 11 ? [-1, 1].filter(c => camellon(t, c)) : []
          for (const f of lados.length === 1 ? [-ancho / 6, ancho / 6] : [0]) {
            const [x, y] = en(t, f)
            if (ancho >= 8.5 && !ajeno(x, y) && despejado(t, 2)) raya(x, y, ux, uy, 2.6, 0.13, [0.72, 0.7, 0.64])
          }
        }
        if (s >= tope) {
          tope = Infinity
          const [x, y] = en(t, 0)
          if (!ajeno(x, y) && despejado(t, 5)) for (let k = 0, m = Math.round(ancho / 0.7); k < m; k++) {
            const [X, Y] = en(t, ((k + 0.5) / m - 0.5) * (ancho - 0.3))
            raya(X, Y, ux, uy, 1.5, ancho / m, k % 2 ? [0.72, 0.45, 0.05] : [0.05, 0.05, 0.05])
          }
        }
      }
    }
  }
  // Matorral en manchones donde no hay casas, calles ni áreas arregladas
  for (let g = 0; g < 80; g++) {
    const cx = r() * LADO, cy = r() * LADO, R = 6 + r() * 16
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d
      if (!ajeno(x, y) && libre[celda(x, y)] && lee(asfalto, x, y) > 4 && suelto(x, y, 1.6)) matas.push(x, alto(x, y), -y, 0.5 + r() * 1.1)
    }
  }

  // Junto a las casas el terreno es patio y no baldío: promedio de lo construido en unos 9 m a la redonda
  const patio = duro, R = Math.round(9 / paso)
  for (const [avance, salto] of [[1, n], [n, 1]]) {
    const linea = new Float32Array(n)
    for (let q = 0; q < n; q++) {
      let suma = 0
      for (let i = 0; i < n; i++) linea[i] = patio[q * salto + i * avance]
      for (let i = -R; i < n; i++) {
        if (i + R < n) suma += linea[i + R]
        if (i - R - 1 >= 0) suma -= linea[i - R - 1]
        if (i >= 0) patio[q * salto + i * avance] = suma / (2 * R + 1)
      }
    }
  }
  const campo = new Uint8Array(n * n * 4), codigo = (d: number) => Math.round(Math.min(1, Math.max(0, d / ALCANCE / 2 + 0.5)) * 255)
  for (let k = 0; k < n * n; k++) {
    campo[k * 4] = codigo(asfalto[k])
    campo[k * 4 + 1] = codigo(banqueta[k])
    campo[k * 4 + 2] = luz[k] * 255
    // 0 es un área arreglada, 20 una explanada; de 90 a la mitad es patio y hasta 1 es terreno suelto
    campo[k * 4 + 3] = explanada[k] ? 20 : libre[k] * (90 + 165 * Math.max(0, 1 - patio[k] * 7))
  }
  const f = (v: number[]) => new Float32Array(v)
  return { lado: n, campo, postes: f(postes), cables: f(cables), autos: f(autos), arboles: f(arboles), matas: f(matas), pintura: f(pintura), tono: f(tono) }
}
