// Mide la planta de cada edificio con modelo propio y la guarda en pipeline/huellas.json, para que ajusta.py les abra lugar.
// También sus muros a la altura de una persona, en pipeline/muros.json, para que revisar-gente.mjs no mande a nadie a través de ellos.
// Uso, desde web/ y con `npm run dev` corriendo: node herramientas/huellas.mjs [http://localhost:5173/]. Repetirlo si cambia un modelo.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const PASO = 0.5, FINO = 0.25
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] }), p = await b.newPage({ viewport: { width: 600, height: 400 } })
p.on('pageerror', e => console.error(String(e)))
await p.goto(`${process.argv[2] ?? 'http://localhost:5173/'}?limpio`)
await p.waitForSelector('body.listo', { state: 'attached', timeout: 60000 })
const [plantas, muros] = await p.evaluate(async ([PASO, FINO]) => {
  const { Taller, CLASES } = await import('/src/conocidos/taller.ts'), { conocidos, suelo, ciudad, vivero } = window.morelia, salida = [], paredes = []
  /** Celdas de medio metro que techa un modelo, por filas: y, x inicial y cuántas siguen. */
  const mide = (id, mallas) => {
    const filas = new Map(), pared = new Map()
    for (const [pos, M] of mallas) for (let i = 0; i < pos.count; i += 3) {
      const t = [0, 1, 2].map(j => {
        const x = pos.getX(i + j), y = pos.getY(i + j), z = pos.getZ(i + j)
        return M ? [M[0] * x + M[4] * y + M[8] * z + M[12], -(M[2] * x + M[6] * y + M[10] * z + M[14]), M[1] * x + M[5] * y + M[9] * z + M[13]] : [x, -z, y]
      }), piso = suelo(t[0][0], t[0][1]), alto = Math.max(...t.map(v => v[2])) - piso, bajo = Math.min(...t.map(v => v[2])) - piso
      const gira = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])
      // Por dónde corta la pared a la rodilla y al pecho: lo que queda más arriba se pasa por debajo
      for (const h of [0.5, 1.2]) {
        const c = []
        for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], u = a[2] - piso - h, v = b[2] - piso - h; if (u > 0 !== v > 0) c.push([a[0] + (b[0] - a[0]) * u / (u - v), a[1] + (b[1] - a[1]) * u / (u - v)]) }
        if (c.length < 2) continue
        const [[x0, y0], [x1, y1]] = c, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / FINO * 2) || 1
        for (let k = 0; k <= n; k++) { const f = Math.floor((y0 + (y1 - y0) * k / n) / FINO); let fila = pared.get(f); if (!fila) pared.set(f, fila = new Set()); fila.add(Math.floor((x0 + (x1 - x0) * k / n) / FINO)) }
      }
      // Ni pisos, ni muros (no tienen planta), ni el humo de la papelera
      if (alto < 1.8 || Math.abs(gira) < 0.1 || id === 'papelera' && bajo > 60) continue
      for (let f = Math.ceil(Math.min(...t.map(v => v[1])) / PASO - 0.5); (f + 0.5) * PASO <= Math.max(...t.map(v => v[1])); f++) {
        const y = (f + 0.5) * PASO, xs = []
        for (let j = 0; j < 3; j++) { const a = t[j], c = t[(j + 1) % 3]; if (a[1] > y !== c[1] > y) xs.push(a[0] + (y - a[1]) / (c[1] - a[1]) * (c[0] - a[0])) }
        if (xs.length < 2) continue
        let fila = filas.get(f); if (!fila) filas.set(f, fila = new Set())
        for (let c = Math.ceil(Math.min(...xs) / PASO - 0.5); (c + 0.5) * PASO <= Math.max(...xs); c++) fila.add(c)
      }
    }
    for (const [donde, celdas] of [[salida, filas], [paredes, pared]]) {
      const tiras = []
      for (const [f, fila] of celdas) { const c = [...fila].sort((a, b) => a - b); for (let i = 0, j; i < c.length; i = j) { for (j = i + 1; c[j] === c[j - 1] + 1;) j++; tiras.push(f, c[i], j - i) } }
      if (tiras.length) donde.push([id, tiras])
    }
  }
  for (const { obra } of conocidos.estados) {
    const t = new Taller((x, y) => suelo(x, y))
    obra.haz(t)
    mide(obra.id, CLASES.flatMap(k => t[k].piezas).filter(g => g.attributes?.position).map(g => [g.attributes.position]))
  }
  let escena = ciudad.grupo
  while (escena.parent) escena = escena.parent
  escena.updateMatrixWorld(true)
  // Templos, palacios, plazas y torres de monumentos.ts: el grupo que lleva los materiales de cantera
  const ajenos = new Set([ciudad.grupo, conocidos.grupo, vivero.grupo, window.centro?.grupo, window.avenidas?.grupo, window.estacionados?.grupo]), mallas = []
  for (const h of escena.children) if (!ajenos.has(h)) h.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || !o.geometry.attributes.talla && !o.geometry.attributes.color) return
    if ((o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere)).radius < 3000) mallas.push([(o.geometry.index ? o.geometry.toNonIndexed() : o.geometry).attributes.position, o.matrixWorld.elements])
  })
  mide('monumentos', mallas)
  return [salida, paredes]
}, [PASO, FINO])
await b.close()
writeFileSync('../pipeline/huellas.json', JSON.stringify({ paso: PASO, plantas: Object.fromEntries(plantas) }))
// De los muros solo sirve lo que queda junto a una banqueta o un andador, en cuadros de 2 m
const cerca = new Set(), marca = (x, y) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) cerca.add((Math.floor(x / 2) + i) * 1e5 + Math.floor(y / 2) + j) }
for (const zona of ['centro', 'avenidas']) {
  const d = JSON.parse(readFileSync(`public/data/${zona}.json`)), puntos = d.puntos.map(v => v / 10)
  const linea = (x0, y0, x1, y1, lados) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / l, uy = (y1 - y0) / l; for (let s = 0; s <= l; s++) for (const f of lados) marca(x0 + ux * s + uy * f, y0 + uy * s - ux * f) }
  for (let k = 2; k < puntos.length; k++) puntos[k] += puntos[k - 2]
  for (let k = 0; k < d.pasos.length; k += 2) { const a = d.pasos[k] * 2, b = d.pasos[k + 1] * 2; linea(puntos[a], puntos[a + 1], puntos[b], puntos[b + 1], [0]) }
  for (const [, , medio, , , , , l] of d.calles) for (let k = 2, x = l[0], y = l[1]; k < l.length; k += 2) { linea(x / 10, y / 10, (x + l[k]) / 10, (y + l[k + 1]) / 10, [-4, -2, 0, 2, 4].map(f => f + Math.sign(f) * medio)); x += l[k]; y += l[k + 1] }
}
const junto = muros.map(([id, t]) => {
  const o = []
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < t[i + 2]; k++) if (cerca.has(Math.floor((t[i + 1] + k) * FINO / 2) * 1e5 + Math.floor(t[i] * FINO / 2))) { const n = o.length; if (n && o[n - 3] === t[i] && o[n - 2] + o[n - 1] === t[i + 1] + k) o[n - 1]++; else o.push(t[i], t[i + 1] + k, 1) }
  return [id, o]
}).filter(([, o]) => o.length)
writeFileSync('../pipeline/muros.json', JSON.stringify({ paso: FINO, muros: Object.fromEntries(junto) }))
console.log(plantas.length, 'plantas,', Math.round(plantas.reduce((s, [, t]) => s + t.filter((_, i) => i % 3 === 2).reduce((a, n) => a + n, 0), 0) * PASO * PASO / 1e4), 'hectáreas')
