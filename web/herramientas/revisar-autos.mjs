// Busca en toda la ciudad autos estacionados sobre pasto, casas, camellones o encima de otro, y carriles que pisan lo construido.
// Uso, desde web/: node herramientas/revisar-autos.mjs [--lista] [--corrige]
// Con --corrige quita de centro.json, avenidas.json y cajones.bin los autos encimados. Correrlo después de esos pasos del pipeline.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createServer } from 'vite'
const lee = f => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
const { calles } = await v.ssrLoadModule('/src/calles.ts'), { abreMalla, esquina, ISLAS, LADO, metros } = await v.ssrLoadModule('/src/datos.ts')
const { Trafico } = await v.ssrLoadModule('/src/trafico.ts')
await v.close()

const relieve = lee('relieve.json'), lista = process.argv.includes('--lista')
abreMalla(relieve.cerca)
const bloques = new Map(lee('indice.json').bloques.map(k => {
  const b = lee(`bloques/${k}.json`), [ox, oy] = esquina(k)
  const poli = anillos => { const a = anillos.map(metros), x = a[0].filter((_, i) => i % 2 === 0), y = a[0].filter((_, i) => i % 2); return { a, caja: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] } }
  return [k, { b, ox, oy, casas: b.e.map(e => poli(e[4])), verdes: b.a.filter(([t]) => ['parque', 'agua', 'cancha', 'bosque'].includes(t)).map(([, a]) => poli(a)) }]
}))
const dentro = ({ a, caja }, x, y) => {
  if (x < caja[0] || y < caja[1] || x > caja[2] || y > caja[3]) return false
  let d = false
  for (const l of a) for (let i = 0, p = l.length - 2; i < l.length; p = i, i += 2) if (l[i + 1] > y !== l[p + 1] > y && x < l[i] + (y - l[i + 1]) / (l[p + 1] - l[i + 1]) * (l[p] - l[i])) d = !d
  return d
}
const enIsla = (x, y, margen) => ISLAS.some(eje => eje.some(([x1, y1, m1], i) => {
  if (!i) return false
  const [x0, y0, m0] = eje[i - 1], dx = x1 - x0, dy = y1 - y0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) < m0 + (m1 - m0) * t - margen
}))
/** Qué pisa un punto: casa, verde, camellón o nada. */
const pisa = (x, y) => {
  if (enIsla(x, y, 0.3)) return 'camellon'
  const o = bloques.get(`${Math.floor((x + 11000) / LADO)}_${Math.floor((y + 9000) / LADO)}`)
  if (!o) return ''
  const u = x - o.ox, w = y - o.oy
  return o.casas.some(p => dentro(p, u, w)) ? 'casa' : o.verdes.some(p => dentro(p, u, w)) ? 'verde' : ''
}
// Calles dibujadas del centro y las avenidas: triángulos con su capa, en celdas de 10 m
const pisos = new Map(), SUBE = [0.05, 0.2, 0.2, 0.19, 0.21, 0.065, 0.065, 0.21, 0.06, 0.2, 0.2, 0.19]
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
const capaEn = (x, y) => {
  let mejor = -1
  for (const [capa, t] of pisos.get(Math.floor(x / 10) * 1e5 + Math.floor(y / 10)) ?? []) {
    const l = (a, b) => (t[b] - t[a]) * (y - t[a + 1]) - (t[b + 1] - t[a + 1]) * (x - t[a]), p = l(0, 2), q = l(2, 4), r = l(4, 0)
    if ((p >= 0 && q >= 0 && r >= 0 || p <= 0 && q <= 0 && r <= 0) && (mejor < 0 || SUBE[capa] > SUBE[mejor])) mejor = capa
  }
  return mejor
}
/** Como `pisa`, pero en las calles con capa propia manda lo que se ve: solo el pasto y el camellón son verdes. */
const pisaVia = (x, y) => {
  const p = pisa(x, y), c = capaEn(x, y)
  return p === 'casa' || p === 'camellon' ? p : c === 3 ? 'verde' : c < 0 ? p : ''
}
const cuenta = {}, casos = []
const apunta = (capa, que, x, y) => { const k = `${capa}: ${que}`; cuenta[k] = (cuenta[k] ?? 0) + 1; casos.push([k, Math.round(x * 10) / 10, Math.round(y * 10) / 10]) }
const autos = [], sobran = { centro: new Set(), avenidas: new Set(), cajon: new Set() }
function auto(capa, x, y, giro, id = 0, largo = 4.2, ancho = 1.6) {
  const mira = capa === 'colonia' || capa === 'celular' || capa === 'cajon' ? pisa : pisaVia
  const c = Math.cos(giro), s = Math.sin(giro)
  let peor = ''
  for (const [a, b] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) peor ||= mira(x + c * a * largo / 2 - s * b * ancho / 2, y + s * a * largo / 2 + c * b * ancho / 2)
  if (peor) { apunta(capa, `sobre ${peor}`, x, y); sobran[capa]?.add(id) }
  autos.push([capa, x, y, giro, id])
}

const totales = {}
const suma = (k, n) => totales[k] = (totales[k] ?? 0) + n
// El celular arma las calles con la mitad de resolución, así que sus autos caen en otros lugares
for (const [capa, n] of [['colonia', 1024], ['celular', 512]]) for (const { b, ox, oy } of bloques.values()) {
  const c = calles(b, ox, oy, relieve.cerca, n)
  for (let i = 0; i < c.autos.length; i += 4) auto(capa, c.autos[i], c.autos[i + 1], c.autos[i + 2])
  suma(capa, c.autos.length / 4)
}
const cajones = readFileSync('public/data/cajones.bin')
let i = 0
for (const [k, n] of Object.entries(lee('cajones.json'))) {
  const [ox, oy] = esquina(k)
  for (const fin = i + n; i < fin; i++) if (cajones[i * 6 + 5]) { auto('cajon', ox + cajones.readUInt16LE(i * 6) / 10, oy + cajones.readUInt16LE(i * 6 + 2) / 10, cajones[i * 6 + 4] / 256 * Math.PI * 2, i); suma('cajon', 1) }
}
for (const zona of ['centro', 'avenidas']) {
  const d = lee(`${zona}.json`)
  d.estacionados.forEach(([x, y, a], id) => auto(zona, x, y, a, id))
  suma(zona, d.estacionados.length)
  // Los carriles del tráfico, cada 3 m, con el ancho de un auto
  const t = new Trafico(d, 1, 0, 0, Math.random)
  for (const { l, calle } of t.carriles) {
    if (d.calles[calle][8]?.some(h => Math.abs(h) > 0.5)) continue
    for (let q = 2; q < l.p.length; q += 2) {
      const x0 = l.p[q - 2], y0 = l.p[q - 1], dx = l.p[q] - x0, dy = l.p[q + 1] - y0, L = Math.hypot(dx, dy)
      for (let s = 0; s < L; s += 3) {
        const x = x0 + dx * s / L, y = y0 + dy * s / L, p = pisaVia(x - dy / L * .8, y + dx / L * .8) || pisaVia(x + dy / L * .8, y - dx / L * .8)
        suma(`carril ${zona}`, 1)
        if (p) apunta(`carril ${zona}`, `sobre ${p}`, x, y)
      }
    }
  }
}
// Autos encimados: rectángulos de 4 x 1.5 m que no se pueden separar por ninguno de sus ejes
const encima = ([, x, y, g], [, X, Y, G]) => [g, g + Math.PI / 2, G, G + Math.PI / 2].every(e => {
  const alcanza = a => 2 * Math.abs(Math.cos(e - a)) + 0.75 * Math.abs(Math.sin(e - a))
  return Math.abs((X - x) * Math.cos(e) + (Y - y) * Math.sin(e)) < alcanza(g) + alcanza(G) - 0.05
})
const celdas = new Map(), clave = (x, y) => Math.floor(x / 5) * 1e5 + Math.floor(y / 5)
for (const a of autos) { const k = clave(a[1], a[2]); celdas.has(k) ? celdas.get(k).push(a) : celdas.set(k, [a]) }
const fuera = a => sobran[a[0]]?.has(a[4])
for (const a of autos) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of celdas.get(clave(a[1] + i * 5, a[2] + j * 5)) ?? []) {
  if (o === a || o[1] < a[1] || (o[1] === a[1] && o[2] <= a[2]) || !encima(a, o)) continue
  // Los de computadora y los de celular nunca se ven juntos
  if (a[0] !== o[0] && [a[0], o[0]].every(c => c === 'colonia' || c === 'celular')) continue
  apunta([a[0], o[0]].sort().join('+'), 'encimados', a[1], a[2])
  if (fuera(a) || fuera(o)) continue
  const quita = sobran[o[0]] ? o : a
  sobran[quita[0]]?.add(quita[4])
}
console.log('Revisados', totales)
console.log('Encontrados', cuenta)
if (lista) for (const c of casos) console.log(...c)
if (process.argv.includes('--corrige')) {
  for (const zona of ['centro', 'avenidas']) if (sobran[zona].size) {
    const d = lee(`${zona}.json`)
    d.estacionados = d.estacionados.filter((_, i) => !sobran[zona].has(i))
    writeFileSync(`public/data/${zona}.json`, JSON.stringify(d))
  }
  for (const i of sobran.cajon) cajones[i * 6 + 5] = 0
  if (sobran.cajon.size) writeFileSync('public/data/cajones.bin', cajones)
  console.log('Quitados', Object.fromEntries(Object.entries(sobran).map(([k, s]) => [k, s.size])))
}
process.exitCode = casos.some(([k]) => !k.startsWith('carril')) ? 1 : 0
