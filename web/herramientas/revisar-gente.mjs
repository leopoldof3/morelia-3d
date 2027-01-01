// Mide sobre lo dibujado por dónde puede caminar la gente: entre la guarnición y los muros, sin pisar el arroyo.
// Uso, desde web/: node herramientas/revisar-gente.mjs [--lista] [--corrige]
// Con --corrige escribe `aceras` y `doblan` en centro.json y avenidas.json, quita los pasos entre andadores que cruzan muros o carriles y los autos
// estacionados frente a una entrada o una parada, y sube a la banqueta los postes y bancas que quedaron en el arroyo y acomoda las paradas de camión. Sin esos campos no hay gente en las banquetas: correrlo al final, después de revisar-autos.mjs.
import { readFileSync, writeFileSync } from 'node:fs'
import { bloques, capaEn, dentro, lee, SUBE, Trafico } from './piso.mjs'
const lista = process.argv.includes('--lista'), corrige = process.argv.includes('--corrige')
// PASO a lo largo y FINO a lo ancho, en metros. Un cuerpo necesita CUERPO de cada lado
const PASO = .5, FINO = .1, LEJOS = 4.4, CUERPO = .3, BOCA = 14, LIBRE = 0, ARROYO = 1, MURO = 2, NADA = 3

// ---------- muros: casas de los bloques y modelos propios ----------
const casas = new Map(), muros = new Set()
for (const { ox, oy, casas: l } of bloques.values()) for (const c of l) {
  const a = c.a.map(r => r.map((v, i) => v + (i % 2 ? oy : ox))), caja = [c.caja[0] + ox, c.caja[1] + oy, c.caja[2] + ox, c.caja[3] + oy]
  for (let u = Math.floor(caja[0] / 20); u <= caja[2] / 20; u++) for (let v = Math.floor(caja[1] / 20); v <= caja[3] / 20; v++) { const k = u * 1e5 + v; casas.get(k)?.push({ a, caja }) ?? casas.set(k, [{ a, caja }]) }
}
const M = JSON.parse(readFileSync('../pipeline/muros.json', 'utf8'))
for (const t of Object.values(M.muros)) for (let i = 0; i < t.length; i += 3) for (let k = 0; k < t[i + 2]; k++) muros.add((t[i + 1] + k) * 1e5 + t[i])
/** Un rectángulo girado, en celdas de muro. */
const bloque = (x, y, a, largo, ancho) => { const c = Math.cos(a), s = Math.sin(a), p = M.paso / 2; for (let u = -largo / 2; u <= largo / 2; u += p) for (let v = -ancho / 2; v <= ancho / 2; v += p) muros.add(Math.floor((x + c * u - s * v) / M.paso) * 1e5 + Math.floor((y + s * u + c * v) / M.paso)) }
{
  // Lo que arma avenidas.ts: columna y parte baja de la escalera de cada puente peatonal, y pilas, rampas y zanjas de los pasos a desnivel
  const { peatonales, elevados } = lee('avenidas.json')
  for (const { eje, pilas, bajadas } of peatonales) {
    const giro = Math.atan2(eje[3] - eje[1], eje[2] - eje[0])
    for (let k = 0; k < pilas.length; k += 2) bloque(pilas[k] / 10, pilas[k + 1] / 10, giro, 1.2, 1.2)
    for (const tramos of bajadas) tramos.forEach(([clase, X0, Y0, X1, Y1, t0, t1, ancho], i) => {
      // Bajo el tramo se pasa mientras queden 2.2 m libres
      const [x0, y0, x1, y1] = [X0, Y0, X1, Y1].map(v => v / 10), a = Math.atan2(y1 - y0, x1 - x0), d = Math.hypot(x1 - x0, y1 - y0), libra = t => t / 100 * 6.3 - .4 - 2.2
      if (!clase) return bloque((x0 + x1) / 2, (y0 + y1) / 2, a, i ? .9 : 1.2, i ? .9 : 1.2)
      if (libra(t1) > 0) return
      const s = libra(t0) <= 0 ? 0 : libra(t0) / (libra(t0) - libra(t1))
      bloque(x0 + (x1 - x0) * (1 + s) / 2, y0 + (y1 - y0) * (1 + s) / 2, a, d * (1 - s), ancho / 100)
      for (let n = Math.ceil(d / 9), k = 1; clase === 2 && k < n; k++) bloque(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, a, .85, .85)
    })
  }
  for (const [medio, , est, , , , pilas] of elevados) for (let i = 0; i < est.length / 4; i++) {
    const [x, y, h, a] = [est[i * 4] / 10, est[i * 4 + 1] / 10, est[i * 4 + 2] / 100, est[i * 4 + 3] / 1000], k = Math.min(i + 1, est.length / 4 - 1) * 4, X = est[k] / 10, Y = est[k + 1] / 10, H = est[k + 2] / 100
    if (pilas.includes(i)) bloque(x, y, a - Math.PI / 2, 3.7, 2.7)
    if (k / 4 > i && Math.min(h, H) < 3.4 && Math.max(Math.abs(h), Math.abs(H)) > .35) for (const s of [-1, 1]) bloque((x + X) / 2 + Math.sin(a) * s * (medio + .2), (y + Y) / 2 - Math.cos(a) * s * (medio + .2), Math.atan2(Y - y, X - x), Math.hypot(X - x, Y - y), .4)
  }
}
// Bardas de las casas: los costados y el frente, que en una cochera abierta no existe
for (const { b, ox, oy } of bloques.values()) for (const [x0, y0, x1, y1, f, tipo] of b.b ?? []) {
  const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L * f, ny = (x1 - x0) / L * f
  const raya = (a, b, c, d) => bloque(ox + (a + c) / 20, oy + (b + d) / 20, Math.atan2(d - b, c - a), Math.hypot(c - a, d - b) / 10, .1)
  raya(x0, y0, x0 + nx, y0 + ny); raya(x1, y1, x1 + nx, y1 + ny)
  if (tipo !== 4) raya(x0, y0, x1, y1)
}
const muro = (x, y) => muros.has(Math.floor(x / M.paso) * 1e5 + Math.floor(y / M.paso)) || !!casas.get(Math.floor(x / 20) * 1e5 + Math.floor(y / 20))?.some(c => dentro(c, x, y))
const piso = (x, y) => { const c = capaEn(x, y); return c < 0 ? NADA : SUBE[c] < .1 || c === 4 ? ARROYO : LIBRE }

const resumen = {}, casos = [], suma = (k, n = 1) => { resumen[k] = (resumen[k] ?? 0) + n }, apunta = (k, x, y) => { suma(k); casos.push([k, Math.round(x), Math.round(y)]) }
const r1 = v => Math.round(v * 10), P = {}

function zona(nombre) {
  const d = lee(`${nombre}.json`), t = new Trafico(d, 1, 0, 0, Math.random), carriles = new Set(), bocas = []
  for (const { l, calle } of t.carriles) if (!d.calles[calle][8]?.some(h => Math.abs(h) > .5)) for (let q = 2; q < l.p.length; q += 2) {
    const x0 = l.p[q - 2], y0 = l.p[q - 1], dx = l.p[q] - x0, dy = l.p[q + 1] - y0, n = Math.ceil(Math.hypot(dx, dy)) || 1
    for (let k = 0; k <= n; k++) for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) carriles.add((Math.floor(x0 + dx * k / n) + i) * 1e5 + Math.floor(y0 + dy * k / n) + j)
  }
  const carril = (x, y) => carriles.has(Math.floor(x) * 1e5 + Math.floor(y)), N = Math.round(LEJOS / FINO) + 1

  /** Tramos de un lado de una calle. */
  const lado = (i, l) => {
    const c = d.calles[i], ancho = c[6][l > 0 ? 0 : 1], medio = c[2], desde = c[5][0], hasta = t.centros[i].largo - c[5][1]
    if (ancho < .7 || hasta - desde < 2) return []
    const n = Math.ceil((hasta - desde) / PASO), S = Array.from({ length: n + 1 }, (_, j) => desde + (hasta - desde) * j / n), en = (s, f) => t.orilla(i, l, s, medio + f, P)
    // Qué hay en cada punto de la banqueta. Los muros se engordan lo que mide un cuerpo
    const q = S.map(s => Array.from({ length: N }, (_, o) => { const { x, y } = en(s, o * FINO); return muro(x, y) ? MURO : piso(x, y) })), g = Math.round(CUERPO / FINO)
    const e = q.map((f, j) => f.map((v, o) => { for (let k = -g; k <= g; k++) if (f[o + k] === MURO) return MURO; return q[j - 1]?.[o] === MURO || q[j + 1]?.[o] === MURO ? MURO : v }))
    // Donde una calle o una entrada corta la banqueta de lado a lado se sigue derecho, salvo que por ahí pasen autos
    const ve = Math.round(Math.min(ancho, 3.2) / FINO), libre = f => { let k = 0; for (let o = 1; o <= ve; o++) { k = f[o] === LIBRE ? k + 1 : 0; if (k >= 5) return true } return false }
    const corta = e.map(f => !libre(f) && f.slice(3, ve + 1).filter(v => v === ARROYO).length > (ve - 2) * .5), abre = []
    for (let a = 0, b; a <= n; a = b + 1) {
      b = a
      if (!corta[a]) continue
      while (corta[b + 1]) b++
      const largo = S[b] - S[a], m = S[a + b >> 1]
      if (!a || b === n || largo > BOCA) { if (largo > BOCA) { const { x, y } = en(m, 1); apunta(`${nombre}: arroyo de más de ${BOCA} m`, x, y) } continue }
      let pasan = false
      for (let j = a; j <= b && !pasan; j++) for (const f of [.5, 1.5, 2.5]) { const { x, y } = en(S[j], Math.min(f, ve * FINO)); if (e[j][Math.round(f / FINO)] === ARROYO && carril(x, y)) pasan = true }
      if (pasan) { const { x, y } = en(m, 1); apunta(`${nombre}: lo cruzan autos`, x, y); continue }
      suma(`${nombre}: bocas y entradas`)
      bocas.push([i, l, S[a], S[b]])
      abre.push([a, b])
    }
    // También sus esquinas redondeadas, menos hacia otra entrada cercana: ahí queda una isla de banqueta que hay que pisar
    abre.forEach(([a, b], k) => {
      const de = a - (abre[k - 1]?.[1] ?? -99) > 24 ? a - 8 : a, hasta = (abre[k + 1]?.[0] ?? n + 99) - b > 24 ? b + 8 : b
      for (let j = Math.max(0, de); j <= Math.min(n, hasta); j++) for (let o = 0; o < N; o++) if (e[j][o] === ARROYO) e[j][o] = LIBRE
    })
    // Franja libre de cada punto: la que mejor sigue a la anterior
    const franjas = []
    let antes = null
    for (let j = 0; j <= n; j++) {
      const op = []
      for (let o = 1, a = -1; o <= N; o++) { const v = o < N && e[j][o] === LIBRE; if (v && a < 0) a = o; if (!v && a >= 0) { if (o - a >= 6) op.push([a * FINO, (o - 1) * FINO]); a = -1 } }
      const toca = o => antes ? Math.min(o[1], antes[1]) - Math.max(o[0], antes[0]) : 1
      const f = op.filter(o => o[0] <= 3.6 && toca(o) >= .4).sort((a, b) => antes ? toca(b) - toca(a) : a[0] - b[0])[0] ?? null
      antes = f
      if (!f) { franjas.push(null); const o = op.find(o => o[0] <= 3.6); if (o) { antes = o; franjas[j] = o.slice(); franjas[j].nuevo = true } continue }
      franjas.push(f)
    }
    const tramos = []
    for (let a = 0, b; a <= n; a = b + 1) {
      b = a
      if (!franjas[a]) continue
      while (franjas[b + 1] && !franjas[b + 1].nuevo) b++
      // Con holgura junto a la guarnición y sin separarse de la calle; los cambios de ancho se toman de a poco
      const F = franjas.slice(a, b + 1).map(([lo, hi]) => { hi = Math.min(hi, Math.max(Math.min(ancho, 3.2) - .3, lo + 1)); const w = hi - lo; return [lo + Math.min(.35, w * .4), hi - Math.min(.05, w * .1)] })
      const k = .4 * (hasta - desde) / n
      for (let j = 1; j < F.length; j++) { F[j][0] = Math.max(F[j][0], F[j - 1][0] - k); F[j][1] = Math.min(F[j][1], F[j - 1][1] + k) }
      for (let j = F.length - 2; j >= 0; j--) { F[j][0] = Math.max(F[j][0], F[j + 1][0] - k); F[j][1] = Math.min(F[j][1], F[j + 1][1] + k) }
      for (let u = 0, v; u < F.length; u = v + 1) {
        v = u
        if (F[u][0] > F[u][1]) continue
        while (F[v + 1] && F[v + 1][0] <= F[v + 1][1]) v++
        const s0 = S[a + u], s1 = S[a + v], largo = s1 - s0, punta = s0 - desde < 25 || hasta - s1 < 25
        if (largo < (punta ? 4 : 25)) { suma(`${nombre}: metros sueltos sin gente`, Math.round(largo)); continue }
        // Perfil con los puntos que hacen falta para no desviarse más de 5 cm
        const marcas = [u, v], parte = (a, b) => {
          let peor = .05, m = -1
          for (let j = a + 1; j < b; j++) for (const c of [0, 1]) { const e = Math.abs(F[j][c] - F[a][c] - (F[b][c] - F[a][c]) * (j - a) / (b - a)); if (e > peor) { peor = e; m = j } }
          if (m > 0) { marcas.push(m); parte(a, m); parte(m, b) }
        }
        parte(u, v)
        const perfil = marcas.sort((a, b) => a - b).flatMap(j => [r1(S[a + j]), Math.round(F[j][0] * 100), Math.round(F[j][1] * 100)])
        // Dónde se baja el escalón, por la orilla y junto al muro. Entre los dos se interpola
        const tr = { perfil }, bajos = [0, .5, 1].flatMap(lat => {
          const l = []
          for (let s = s0; s <= s1; s += .1) { const [lo, hi] = t.franja(tr, s), { x, y } = en(s, lo + (hi - lo) * lat); if (piso(x, y) !== ARROYO) continue; const u = l.at(-1); u && s - u[2] < .6 ? u[2] = s : l.push([lat, s, s]) }
          return l
        }).sort((a, b) => a[1] - b[1]), escalones = []
        for (let a = 0, b; a < bajos.length; a = b) {
          let fin = bajos[a][2]
          for (b = a + 1; b < bajos.length && bajos[b][1] < fin + .6; b++) fin = Math.max(fin, bajos[b][2])
          const de = lat => { const l = bajos.slice(a, b).filter(q => q[0] === lat); return l.length && [Math.min(...l.map(q => q[1])), Math.max(...l.map(q => q[2]))] }, m = (bajos[a][1] + fin) / 2, nada = [m + .3, m - .3]
          let orilla = de(0), muro = de(1)
          const medio = de(.5)
          // Si solo un costado toca el arroyo, que a media banqueta quede como se midió
          if (medio && !orilla) orilla = [2 * medio[0] - (muro || nada)[0], 2 * medio[1] - (muro || nada)[1]]
          if (medio && !muro) muro = [2 * medio[0] - orilla[0], 2 * medio[1] - orilla[1]]
          escalones.push(...[...orilla || nada, ...muro || nada].map(r1))
        }
        tramos.push(perfil, escalones)
        suma(`${nombre}: metros de banqueta`, Math.round(largo))
      }
    }
    return tramos
  }
  const aceras = d.calles.flatMap((_, i) => [lado(i, 1), lado(i, -1)])

  // ---------- esquinas y cruces ----------
  /** Qué esquinas se doblan y qué calles se cruzan, y quita los pedazos de banqueta sin salida. Al quitar uno puede quedar encerrado el de junto: se repite. */
  const enlaces = () => {
    const u = new Trafico({ ...d, aceras }, 1, 0, 0, Math.random), doblan = new Array(d.calles.length * 2).fill(0), cuenta = {}, va = k => { cuenta[k] = (cuenta[k] ?? 0) + 1 / 5 }
    const pie = (calle, o, l, lat) => { const p = u.punta(calle, o, l); if (!p) return null; const [lo, hi] = u.franja(p.t, p.s), { x, y } = u.orilla(calle, l, p.s, d.calles[calle][2] + lo + (hi - lo) * lat, P); return [x, y] }
    u.puntas.forEach(ps => ps.forEach((a, k) => {
      // Al otro lado de la calle, por las rayas. Cada bit vale para todo su cuarto de banqueta
      const cuartos = q => [Math.max(0, q / 4 - .125), q / 4, Math.min(1, q / 4 + .125)]
      if (u.cruce(a.calle, a.o)) for (let q = 0; q < 5; q++) {
        let bien = true
        for (const lat of cuartos(q)) {
          const A = pie(a.calle, a.o, a.o, lat), B = pie(a.calle, a.o, -a.o, lat), dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, n = Math.ceil(L / .1), raya = u.raya(a.calle, a.o, ...A, ...B, lat)
          for (let j = 0; j <= n && bien; j++) { const t = j / n, f = raya * Math.min(1, t * 6, (1 - t) * 6) / L, X = A[0] + dx * t + dy * f, Y = A[1] + dy * t - dx * f; bien = ![0, -.2, .2].some(g => muro(X - dx / L * g, Y - dy / L * g) || muro(X - dy / L * g, Y + dx / L * g)) }
        }
        if (bien) doblan[a.calle * 2 + (a.o > 0 ? 0 : 1)] |= 32 << q
        va(`${nombre}: cruces ${bien ? 'libres' : 'contra un muro'}`)
      }
      const b = ps[(k + 1) % ps.length]
      for (let q = 0; q < 5; q++) {
        let bien = true
        for (const lat of cuartos(q)) {
          const A = pie(a.calle, a.o, -a.o, lat), B = pie(b.calle, b.o, b.o, lat)
          if (!A || !B) return
          const [x, y] = A, dx = B[0] - x, dy = B[1] - y, L = Math.hypot(dx, dy) || 1, n = Math.ceil(L / .1)
          for (let j = 0; j <= n && bien; j++) { const X = x + dx * j / n, Y = y + dy * j / n; bien = piso(X, Y) === LIBRE && ![0, -.2, .2].some(f => muro(X - dy / L * f, Y + dx / L * f)) }
        }
        if (bien) doblan[a.calle * 2 + (a.o > 0 ? 0 : 1)] |= 1 << q
        va(`${nombre}: esquinas ${bien ? 'que se doblan' : 'cerradas'}`)
      }
    }))

    // Un pedazo corto sin salida por ninguna punta tendría a alguien dando vueltas en el mismo lugar
    const sale = (i, l, o) => {
      const ps = u.puntas[d.calles[i][o > 0 ? 0 : 1]], k = ps.findIndex(p => p.calle === i && p.o === o), e = l === -o ? ps[k] : ps[(k - 1 + ps.length) % ps.length], bits = p => doblan[p.calle * 2 + (p.o > 0 ? 0 : 1)]
      // Por la mayor parte de su ancho: si no, quien va por el otro lado se queda encerrado
      const abiertos = v => [0, 1, 2, 3, 4].reduce((m, q) => m + (v >> q & 1), 0)
      return abiertos(bits(ps[k]) >> 5 | bits(e)) >= 4
    }
    let quitados = 0
    aceras.forEach((ts, k) => {
      const i = k >> 1, l = k & 1 ? -1 : 1, quedan = []
      for (let j = 0; j < ts.length; j += 2) {
        const p = ts[j], a = p[0] / 10, b = p.at(-3) / 10, c = d.calles[i][5], fin = t.centros[i].largo - c[1]
        if (b - a > 40 || !j && a - c[0] < 25 && sale(i, l, 1) || j === ts.length - 2 && fin - b < 25 && sale(i, l, -1)) quedan.push(p, ts[j + 1])
        else quitados++
      }
      aceras[k] = quedan
    })
    if (quitados) { suma(`${nombre}: pedazos sin salida`, quitados); return enlaces() }
    for (const k in cuenta) suma(k, cuenta[k])
    return { u, doblan }
  }
  const { u, doblan } = enlaces()

  // ---------- andadores ----------
  const malos = new Set()
  for (let k = 0; k < d.pasos.length; k += 2) {
    const a = d.pasos[k] * 2, b = d.pasos[k + 1] * 2, x = u.puntos[a], y = u.puntos[a + 1], dx = u.puntos[b] - x, dy = u.puntos[b + 1] - y, n = Math.ceil(Math.hypot(dx, dy) / .2) || 1
    let arroyo = 0, pared = 0
    for (let j = 0; j <= n; j++) { const X = x + dx * j / n, Y = y + dy * j / n; if (piso(X, Y) === ARROYO && capaEn(X, Y) !== 4) arroyo++; if (muro(X, Y)) pared++ }
    if (arroyo > 2 || pared) { malos.add(k); apunta(`${nombre}: andador que ${pared ? 'atraviesa un muro' : 'cruza el arroyo'}`, x, y) }
  }
  // ---------- autos estacionados frente a una entrada ----------
  const tapan = new Set()
  for (const [i, l, s0, s1] of bocas) {
    const m = (s0 + s1) / 2, { x, y, ux, uy } = { ...u.orilla(i, l, m, d.calles[i][2], P) }, mitad = (s1 - s0) / 2
    d.estacionados.forEach(([X, Y], k) => { const a = (X - x) * ux + (Y - y) * uy, f = (X - x) * uy * l - (Y - y) * ux * l; if (Math.abs(a) < mitad + 1.5 && f < .5 && f > -3) tapan.add(k) })
  }

  // ---------- mobiliario en el arroyo o dentro de un muro: a la banqueta más cercana ----------
  const cabe = (x, y, r) => { for (let k = 0; k < 9; k++) { const X = x + (k ? Math.cos(k * Math.PI / 4) * r : 0), Y = y + (k ? Math.sin(k * Math.PI / 4) * r : 0); if (piso(X, Y) !== LIBRE || muro(X, Y)) return false } return true }
  for (const [que, r] of [['luminarias', .2], ['semaforos', .2], ['faroles', .2], ['bancas', .4]]) for (const o of d[que] ?? []) {
    const [x, y] = o
    // Las luminarias con altura van sobre un puente
    if (que === 'luminarias' && o[3] || piso(x, y) !== ARROYO && !muro(x, y)) continue
    let sitio = null
    for (let m = .2; m <= 8 && !sitio; m += .2) for (let k = 0; k < 32 && !sitio; k++) { const a = k * Math.PI / 16, X = x + Math.cos(a) * m, Y = y + Math.sin(a) * m; if (cabe(X, Y, r)) sitio = [X, Y] }
    apunta(`${nombre}: ${que} ${sitio ? 'que se mueven a la banqueta' : 'sin lugar'}`, x, y)
    if (!sitio && que === 'luminarias') o.sobra = true
    if (sitio) { o[0] = r1(sitio[0]) / 10; o[1] = r1(sitio[1]) / 10 }
  }
  // ---------- paradas de camión: en la banqueta más cercana donde caben, de frente al arroyo ----------
  const postes = [d.faroles, d.luminarias, d.arboles, d.palmas, d.semaforos, d.anuncios].flatMap(l => l ?? [])
  d.paradas = (d.paradas ?? []).flatMap(o => {
    if (o.length > 2) return [o] // ya está acomodada
    const [x, y] = o
    let mejor = null, cerca = 45
    d.calles.forEach((c, i) => {
      if (Math.hypot(c[7][0] / 10 - x, c[7][1] / 10 - y) > t.centros[i].largo + 60) return
      for (const l of [1, -1]) if (c[6][l > 0 ? 0 : 1] >= 1.8) for (let s = c[5][0] + 5; s < t.centros[i].largo - c[5][1] - 5; s += 1) {
        const q = { ...t.orilla(i, l, s, c[2] + 1.15, P) }, lejos = Math.hypot(q.x - x, q.y - y)
        if (lejos >= cerca) continue
        // Techo de 3.8 x 1.6 m, y medio metro de arroyo a la vista enfrente
        let bien = piso(q.x - q.uy * l * 1.7, q.y + q.ux * l * 1.7) === ARROYO
        for (let a = -2; a <= 2 && bien; a += .5) for (const f of [-.8, 0, .8]) { const X = q.x + q.ux * a + q.uy * l * f, Y = q.y + q.uy * a - q.ux * l * f; if (piso(X, Y) !== LIBRE || muro(X, Y)) { bien = false; break } }
        if (bien && !postes.some(p => Math.hypot(p[0] - q.x, p[1] - q.y) < 2.6)) { cerca = lejos; mejor = [r1(q.x) / 10, r1(q.y) / 10, Math.round(Math.atan2(q.ux * l, -q.uy * l) * 100) / 100] }
      }
    })
    apunta(`${nombre}: paradas ${mejor ? 'acomodadas' : 'sin lugar'}`, x, y)
    return mejor ? [mejor] : []
  })
  for (const [x, y, a] of d.paradas) d.estacionados.forEach(([X, Y], k) => { const f = (X - x) * Math.cos(a) + (Y - y) * Math.sin(a), s = (Y - y) * Math.cos(a) - (X - x) * Math.sin(a); if (f > 0 && f < 4.5 && Math.abs(s) < 6) tapan.add(k) })
  if (d.luminarias) d.luminarias = d.luminarias.filter(o => !o.sobra)
  suma(`${nombre}: autos frente a una entrada o una parada`, tapan.size)
  if (corrige) {
    Object.assign(d, { aceras, doblan, pasos: d.pasos.filter((_, k) => !malos.has(k - k % 2)), estacionados: d.estacionados.filter((_, k) => !tapan.has(k)) })
    delete d.bocas
    writeFileSync(`public/data/${nombre}.json`, JSON.stringify(d))
  }
}
for (const z of ['centro', 'avenidas']) zona(z)
for (const k in resumen) resumen[k] = Math.round(resumen[k])
console.log(resumen)
if (lista) for (const c of casos) console.log(...c)
