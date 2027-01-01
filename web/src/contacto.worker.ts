/** Cuánto cielo se ve desde cada punto alrededor de un edificio, por cuadrante: oriente, norte, poniente y sur. */
export type PideCielo = { id: number; pos: Float32Array; tope: number }
export type DaCielo = { id: number; datos: Uint8Array; n: [number, number, number]; min: [number, number, number]; paso: number }

const ELEVACIONES = [[8, 0.2], [30, 0.45], [60, 0.35]], ACIMUTES = [-30, 0, 30], MARGEN = 2

function mide(pos: Float32Array, tope: number): Omit<DaCielo, 'id'> {
  const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]
  for (let i = 0; i < pos.length; i++) { const e = i % 3; if (pos[i] < min[e]) min[e] = pos[i]; if (pos[i] > max[e]) max[e] = pos[i] }
  const largo = max.map((v, e) => v - min[e])
  let paso = 0.45, n: number[]
  while ((n = largo.map(l => Math.ceil(l / paso) + MARGEN * 2))[0] * n[1] * n[2] > tope) paso *= 1.04
  const [nx, ny, nz] = n, total = nx * ny * nz, saltos = [1, nx, nx * ny], lleno = new Uint8Array(total)
  const o = min.map(v => v - MARGEN * paso)
  for (let t = 0; t < pos.length; t += 9) {
    const a = [0, 1, 2].map(e => (pos[t + e] - o[e]) / paso), u = [0, 1, 2].map(e => (pos[t + 3 + e] - pos[t + e]) / paso), v = [0, 1, 2].map(e => (pos[t + 6 + e] - pos[t + e]) / paso)
    const w = Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]), k = Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v), w) * 1.7))
    for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) {
      const p = i / k, q = j / k
      lleno[Math.floor(a[0] + u[0] * p + v[0] * q) + nx * (Math.floor(a[1] + u[1] * p + v[1] * q) + ny * Math.floor(a[2] + u[2] * p + v[2] * q))] = 1
    }
  }
  const suma = [0, 1, 2, 3].map(() => new Float32Array(total)), luz = new Float32Array(total)
  for (let c = 0; c < 4; c++) for (const [elevacion, peso] of ELEVACIONES) for (const giro of ACIMUTES) {
    const g = (c * 90 + giro) * Math.PI / 180, h = elevacion * Math.PI / 180
    const d = [Math.cos(g) * Math.cos(h), Math.sin(h), -Math.sin(g) * Math.cos(h)]
    // La luz avanza una capa a la vez por el eje que más camina; en los otros dos se interpola
    const e = [0, 1, 2].reduce((m, i) => Math.abs(d[i]) > Math.abs(d[m]) ? i : m, 0), [f, k] = [0, 1, 2].filter(i => i !== e)
    const s = Math.sign(d[e]), df = d[f] / Math.abs(d[e]), dk = d[k] / Math.abs(d[e]), jf = Math.floor(df), jk = Math.floor(dk), rf = df - jf, rk = dk - jk
    const [se, sf, sk] = [saltos[e], saltos[f], saltos[k]], nf = n[f], nk = n[k], acumula = suma[c], w = peso / ACIMUTES.length
    for (let paso = 0; paso < n[e]; paso++) {
      const i = s > 0 ? n[e] - 1 - paso : paso, borde = paso === 0
      for (let b = 0; b < nk; b++) for (let a = 0; a < nf; a++) {
        const aqui = i * se + a * sf + b * sk
        if (lleno[aqui]) { luz[aqui] = 0; continue }
        let v = 1
        const a0 = a + jf, b0 = b + jk
        if (!borde && a0 >= 0 && b0 >= 0 && a0 + 1 < nf && b0 + 1 < nk) {
          const q = (i + s) * se + a0 * sf + b0 * sk
          v = (luz[q] * (1 - rf) + luz[q + sf] * rf) * (1 - rk) + (luz[q + sk] * (1 - rf) + luz[q + sk + sf] * rf) * rk
        }
        luz[aqui] = v
        acumula[aqui] += v * w
      }
    }
  }
  // Lo macizo toma el valor del vecino más abierto, para que el muro no se manche con su propio interior
  const datos = new Uint8Array(total * 4)
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) for (let c = 0; c < 4; c++) {
    const l = suma[c]
    let v = l[i]
    if (lleno[i]) {
      if (x) v = Math.max(v, l[i - 1])
      if (x < nx - 1) v = Math.max(v, l[i + 1])
      if (y) v = Math.max(v, l[i - nx])
      if (y < ny - 1) v = Math.max(v, l[i + nx])
      if (z) v = Math.max(v, l[i - nx * ny])
      if (z < nz - 1) v = Math.max(v, l[i + nx * ny])
    }
    datos[i * 4 + c] = Math.min(255, v * 255)
  }
  return { datos, n: [nx, ny, nz], min: o as [number, number, number], paso }
}

addEventListener('message', ({ data: { id, pos, tope } }: MessageEvent<PideCielo>) => {
  const r = mide(pos, tope)
  ;(postMessage as (m: DaCielo, t: Transferable[]) => void)({ id, ...r }, [r.datos.buffer])
})
