// Lo dibujado en la ciudad, para las revisiones: casas de cada bloque y el piso de las calles del centro y las avenidas. Se usa desde web/.
import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
export const lee = f => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
export const { calles } = await v.ssrLoadModule('/src/calles.ts'), datos = await v.ssrLoadModule('/src/datos.ts'), { Trafico } = await v.ssrLoadModule('/src/trafico.ts')
await v.close()
const { esquina, metros } = datos

export const bloques = new Map(lee('indice.json').bloques.map(k => {
  const b = lee(`bloques/${k}.json`), [ox, oy] = esquina(k)
  const poli = anillos => { const a = anillos.map(metros), x = a[0].filter((_, i) => i % 2 === 0), y = a[0].filter((_, i) => i % 2); return { a, caja: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] } }
  return [k, { b, ox, oy, casas: b.e.map(e => poli(e[4])), verdes: b.a.filter(([t]) => ['parque', 'agua', 'cancha', 'bosque'].includes(t)).map(([, a]) => poli(a)) }]
}))
export const dentro = ({ a, caja }, x, y) => {
  if (x < caja[0] || y < caja[1] || x > caja[2] || y > caja[3]) return false
  let d = false
  for (const l of a) for (let i = 0, p = l.length - 2; i < l.length; p = i, i += 2) if (l[i + 1] > y !== l[p + 1] > y && x < l[i] + (y - l[i + 1]) / (l[p + 1] - l[i + 1]) * (l[p] - l[i])) d = !d
  return d
}
// Calles dibujadas del centro y las avenidas: triángulos con su capa, en celdas de 10 m
const pisos = new Map()
/** Altura de cada capa sobre el suelo: las de menos de 10 cm son arroyo. */
export const SUBE = [0.05, 0.2, 0.2, 0.19, 0.21, 0.065, 0.065, 0.21, 0.06, 0.2, 0.2, 0.19]
function abrePiso(buf, [ox, oy], e) {
  const bin = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), [nT] = new Uint32Array(bin, 0, 1), trozos = new Uint32Array(bin, 8, nT * 2)
  let ti = 0, tv = 0
  for (let k = 0; k < nT; k++) { tv += trozos[k * 2]; ti += trozos[k * 2 + 1] }
  const base = 8 + nT * 8, ind = new Uint32Array(bin, base, ti), ver = new Uint16Array(bin, base + ti * 4, tv * 3)
  let i0 = 0, v0 = 0
  for (let k = 0; k < nT; k++) {
    for (let i = i0; i < i0 + trozos[k * 2 + 1]; i += 3) {
      const t = [0, 1, 2].flatMap(j => { const q = (v0 + ind[i + j]) * 3; return [ver[q] / e + ox, ver[q + 1] / e + oy] }), capa = ver[(v0 + ind[i]) * 3 + 2]
      for (let a = Math.floor(Math.min(t[0], t[2], t[4]) / 10); a <= Math.max(t[0], t[2], t[4]) / 10; a++) for (let b = Math.floor(Math.min(t[1], t[3], t[5]) / 10); b <= Math.max(t[1], t[3], t[5]) / 10; b++) {
        const c = a * 1e5 + b
        pisos.has(c) ? pisos.get(c).push([capa, t]) : pisos.set(c, [[capa, t]])
      }
    }
    i0 += trozos[k * 2 + 1]; v0 += trozos[k * 2]
  }
}
abrePiso(gunzipSync(readFileSync('public/data/centro.bin')), lee('centro.json').origen, lee('centro.json').escala)
for (const k of bloques.keys()) if (existsSync(`public/data/vias/${k}.bin`)) abrePiso(gunzipSync(readFileSync(`public/data/vias/${k}.bin`)), esquina(k), lee('avenidas.json').escala)
/** Capa que se ve en un punto de esas calles, o -1. */
export const capaEn = (x, y) => {
  let mejor = -1
  for (const [capa, t] of pisos.get(Math.floor(x / 10) * 1e5 + Math.floor(y / 10)) ?? []) {
    const l = (a, b) => (t[b] - t[a]) * (y - t[a + 1]) - (t[b + 1] - t[a + 1]) * (x - t[a]), p = l(0, 2), q = l(2, 4), r = l(4, 0)
    if ((p >= 0 && q >= 0 && r >= 0 || p <= 0 && q <= 0 && r <= 0) && (mejor < 0 || SUBE[capa] > SUBE[mejor])) mejor = capa
  }
  return mejor
}
