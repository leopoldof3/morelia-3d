// Comprueba en tamaño de celular la carga, el movimiento, el reposo, el tráfico y la interacción.
// Uso: node herramientas/comprobar.mjs URL [inicio] [avenidas] [buscador] [controles] [andar] [visita]. Sin partes corre todas, cada una en su página y a la vez.
import { chromium } from 'playwright-core'
const [url, ...elegidas] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })

async function abre() {
  const contexto = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  const page = await contexto.newPage(), errores = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errores.push(String(e)))
  page.on('console', m => m.type() === 'error' && errores.push(m.text()))
  await page.goto(url)
  await page.waitForSelector('body.listo', { state: 'attached' })
  await page.waitForFunction(() => morelia.ciudad.lejos.size && morelia.ciudad.faltan === 0 && window.centro && !morelia.conocidos.faltan)
  await page.waitForTimeout(800)
  // Mediana de siete cuadros: el que renueva las sombras cuesta el doble y sale de vez en cuando
  const dibujo = async () => {
    await page.waitForFunction(() => !morelia.conocidos.faltan)
    const vistos = []
    for (let i = 0; i < 7; i++) {
      await page.evaluate(() => morelia.controls.dispatchEvent({ type: 'change' }))
      await page.waitForTimeout(150)
      vistos.push(await page.evaluate(() => ({ dibujos: morelia.info.render.calls, triangulos: morelia.info.render.triangles })))
    }
    return vistos.sort((a, b) => a.dibujos - b.dibujos)[3]
  }
  const cuadros = () => page.evaluate(() => morelia.info.render.frame)
  const enTresSegundos = async () => { const a = await cuadros(); await page.waitForTimeout(3000); return await cuadros() - a }
  // La cámara llegó cuando deja de moverse y ya no faltan bloques
  const llega = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => {
    const p = morelia.camera.position.toArray().join(), quieta = p === window.ultima
    window.ultima = p
    return quieta && !morelia.ciudad.faltan
  }, null, { polling: 400 }) }
  // Dos minutos de tráfico simulado: nadie se encima, casi todos avanzan y la gente no camina por el arroyo
  const simula = zona => page.evaluate(zona => {
    const t = (zona === 'centro' ? centro : avenidas.vida).trafico, inicio = t.gente.map(g => [g.x, g.y]), avance = new Map(t.autos.map(a => [a, 0]))
    let encimados = 0, arroyo = 0, muestras = 0, ms = performance.now()
    for (let k = 0; k < 3600; k++) {
      t.paso(1 / 30)
      for (const a of t.autos) avance.set(a, avance.get(a) + a.v / 30)
      if (k % 60) continue
      for (const c of t.carriles) for (let i = 1; i < c.autos.length; i++) if (c.autos[i].s >= 0 && c.autos[i - 1].s - c.autos[i - 1].largo < c.autos[i].s - 0.1) encimados++
      for (const g of t.gente) { muestras++; if (!Number.isFinite(g.x + g.y)) arroyo += 1e6; if (g.modo === 0 && t.d.calles[g.calle][6][g.lado > 0 ? 0 : 1] < 0.7) arroyo++ }
    }
    ms = (performance.now() - ms) / 3600
    const m = [...avance.values()].sort((a, b) => a - b)
    return { autos: m.length, encimados, metrosMediana: Math.round(m[m.length >> 1]), atorados: m.filter(v => v < 20).length, arroyo: arroyo / muestras, caminaron: t.gente.filter((g, i) => Math.hypot(g.x - inicio[i][0], g.y - inicio[i][1]) > 15).length / t.gente.length, msPorPaso: +ms.toFixed(3) }
  }, zona)
  return { page, errores, dibujo, enTresSegundos, simula, llega, elige: async nombre => { if (await page.locator('#lugares').isHidden()) await page.locator('#abre-lugares').tap(); await page.locator('#lista button', { hasText: nombre }).first().tap() } }
}
const circulan = t => t.autos > 0 && t.encimados === 0 && t.atorados < t.autos * 0.1 && t.arroyo < 0.02

const PARTES = {
  async inicio({ page, dibujo, enTresSegundos, simula, elige, llega }) {
    const inicio = { ...await dibujo(), bytes: await page.evaluate(() => performance.getEntriesByType('resource').reduce((s, r) => s + r.encodedBodySize, 0)) }
    const animado = await enTresSegundos()
    await page.locator('#vida').tap()
    await page.waitForTimeout(300)
    const reposo = await enTresSegundos(), vida = await simula('centro')
    const antes = await page.evaluate(() => morelia.camera.position.toArray())
    await elige('Las Tarascas')
    await llega()
    const r = await page.evaluate(() => ({
      ficha: document.querySelector('#ficha h2').textContent, hash: location.hash, camara: morelia.camera.position.toArray(),
      pixeles: document.querySelector('#vista').width / innerWidth, desborde: document.documentElement.scrollWidth > innerWidth,
    }))
    const tarascas = await dibujo()
    return [{ inicio, animado, reposo, vida, tarascas, ...r }, reposo === 0 && animado > 20 && animado <= 100 && inicio.dibujos < 300 && tarascas.dibujos < 300
      && circulan(vida) && vida.caminaron > 0.6 && r.ficha === 'Las Tarascas' && r.hash === '#tarascas' && r.camara[0] !== antes[0] && !r.desborde && r.pixeles <= 2]
  },
  async avenidas({ page, dibujo, simula, elige, llega }) {
    await elige('García de León')
    await page.waitForFunction(() => window.avenidas)
    await llega()
    const bulevar = { ...await dibujo(), ...await simula('avenidas') }
    // Ventura Puente debe conservar la sección y los carriles al cambiar de capa
    await elige('Calzada Ventura Puente')
    await page.waitForFunction(() => location.hash === '#ventura-puente' && Math.abs(morelia.controls.target.x - 1318) < 1)
    await llega()
    const empalme = await page.evaluate(() => {
      const tramo = ({ d }) => {
        const n = d.nodos.findIndex(([x, y]) => x > 1400 && x < 1415 && y === -750)
        const calle = d.calles.find(([a, b]) => a === n || b === n)
        return calle && [d.nodos[n].slice(0, 2), ...calle.slice(2, 5)]
      }
      const a = tramo(centro), b = tramo(avenidas.vida)
      return !!a && JSON.stringify(a) === JSON.stringify(b)
    })
    const ventura = { ...await dibujo(), ficha: await page.locator('#ficha h2').textContent(), ...await simula('avenidas') }
    // En la salida a Charo el Periférico va hundido: desde arriba se ve asfalto oscuro y no el terreno
    await elige('salida a Charo')
    await page.waitForFunction(() => location.hash === '#salida-charo')
    await llega()
    await page.evaluate(() => {
      const { camera, controls, suelo } = morelia, x = 2670, y = 948.5, z = suelo(x, y)
      controls.target.set(x, z, -y); camera.position.set(x, z + 60, -y + 1)
      controls.dispatchEvent({ type: 'change' })
    })
    await llega()
    const foto = (await page.screenshot({ clip: { x: 170, y: 397, width: 50, height: 50 } })).toString('base64')
    const zanja = await page.evaluate(async foto => {
      const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + foto)).blob()), g = new OffscreenCanvas(b.width, b.height).getContext('2d')
      g.drawImage(b, 0, 0)
      const d = g.getImageData(0, 0, b.width, b.height).data, tono = []
      for (let i = 0; i < d.length; i += 4) tono.push((d[i] + d[i + 1] + d[i + 2]) / 3)
      return Math.round(tono.sort((a, b) => a - b)[tono.length >> 1])
    }, foto)
    return [{ bulevar, empalme, zanja, ventura }, zanja < 115 && [bulevar, ventura].every(v => v.dibujos < 300 && circulan(v)) && empalme && ventura.ficha === 'Calzada Ventura Puente']
  },
  async buscador({ page, dibujo, enTresSegundos, llega }) {
    await page.locator('#buscador input').fill('calzada la huerta')
    await page.locator('#hallazgos [role=option]').first().tap()
    await llega()
    const busqueda = await page.evaluate(() => ({ titulo: document.querySelector('#ficha h2').textContent, x: Math.round(morelia.controls.target.x), y: -Math.round(morelia.controls.target.z), faltan: morelia.ciudad.faltan, cargados: morelia.ciudad.cerca.size }))
    // Autos de banqueta: dentro del mapa, sin encimarse entre sí
    const banqueta = await page.evaluate(() => {
      let autos = 0, encimados = 0
      for (const l of morelia.ciudad.autos.values()) for (let i = 0; i < l.length; i += 4) {
        autos++
        for (let j = i + 4; j < l.length; j += 4) if (Math.hypot(l[i] - l[j], l[i + 1] - l[j + 1]) < 1.9) encimados++
      }
      return { autos, encimados }
    })
    await page.locator('#toda').tap()
    await llega()
    const toda = { ...await dibujo(), cargados: await page.evaluate(() => morelia.ciudad.cerca.size) }
    await page.locator('#vida').tap()
    await page.waitForTimeout(300)
    const reposoLejos = await enTresSegundos()
    await page.locator('#hora').fill('1290')
    const noche = await page.evaluate(() => document.documentElement.dataset.hora)
    return [{ busqueda, banqueta, toda, reposoLejos, noche }, busqueda.faltan === 0 && busqueda.cargados > 0 && /huerta/i.test(busqueda.titulo)
      && banqueta.autos > 0 && banqueta.encimados === 0 && toda.cargados === 0 && reposoLejos === 0 && noche === 'noche']
  },
  async controles({ page, enTresSegundos, llega }) {
    await page.locator('#vida').tap()
    const mira = () => page.evaluate(() => { const { o, d, rumbo, cenit } = morelia.camara.pose; return { x: Math.round(o.x), y: Math.round(-o.z), d: Math.round(d), rumbo: Math.abs(rumbo * 180 / Math.PI), cenit: cenit * 180 / Math.PI, fov: morelia.camera.fov } })
    const inicio = await mira()
    await page.locator('#norte').tap(); await llega()
    const norte = await mira()
    await page.locator('#plano').tap(); await llega()
    const plano = { ...await mira(), reposo: await enTresSegundos() }
    await page.locator('#acerca').tap(); await llega()
    const cerca = await mira()
    await page.locator('#relieve').tap(); await llega()
    const relieve = await mira()
    // El sol sale por el oriente y cada hora trae su luz
    const horas = []
    for (const m of [390, 720, 1110, 1140, 1320]) {
      await page.locator('#hora').fill(String(m))
      horas.push(await page.evaluate(() => [document.querySelector('#dice-hora').textContent, document.documentElement.dataset.hora]))
    }
    await page.locator('#corre-dia').tap(); await page.waitForTimeout(2500); await page.locator('#corre-dia').tap()
    const corrio = await page.evaluate(() => +document.querySelector('#hora').value) - 1320
    await page.locator('#hora').fill('555')
    await page.locator('#abre-rutas').tap()
    const rutas = await page.locator('#rutas button').count()
    await page.locator('#rutas button').first().tap()
    const lee = () => page.evaluate(() => ({ donde: document.querySelector('#donde').textContent, parada: document.querySelector('#parada').textContent, avance: +document.querySelector('#avance').value, x: morelia.controls.target.x }))
    const sale = await lee()
    await page.locator('#rapidez').tap(); await page.locator('#rapidez').tap()
    await page.waitForFunction(() => +document.querySelector('#avance').value > 60, null, { timeout: 20000 })
    const camina = await lee()
    await page.locator('#siguiente').tap(); await page.locator('#pausa').tap(); await llega()
    const salto = { ...await lee(), reposo: await enTresSegundos() }
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await page.locator('#salir').tap()
    const fuera = await page.evaluate(() => document.querySelector('#reproductor').hidden && !recorridos.activa && !location.hash)
    const mismo = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 3
    return [{ inicio, norte, plano, cerca, relieve, horas, corrio, rutas, sale, camina, salto, desborde, fuera }, Math.abs(norte.rumbo - 180) < 0.5 && mismo(inicio, norte)
      && plano.cenit < 0.5 && plano.fov < 8 && mismo(plano, norte) && plano.reposo === 0 && cerca.d < plano.d * 0.7 && relieve.cenit > 40 && relieve.fov === 42
      && horas.map(h => h[1]).join() === 'tarde,dia,tarde,tarde,noche' && corrio > 20 && rutas === 5 && sale.donde === 'Parada 1 de 10' && camina.avance > 60 && salto.donde.startsWith('Parada') && salto.reposo === 0 && !desborde && fuera]
  },
  // A pie y en auto: entra, avanza con las teclas y con la palanca, no atraviesa casas, y al salir devuelve la cámara
  async andar({ page, enTresSegundos, llega }) {
    await page.locator('#vida').tap()
    const anda = () => page.waitForFunction(() => morelia.andar.fase === 'anda')
    const lugar = () => page.evaluate(() => [morelia.andar.x, morelia.andar.y])
    const metros = async mueve => { const a = await lugar(); await mueve(); const b = await lugar(); return Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 10) / 10 }
    await page.locator('#a-pie').tap(); await anda(); await llega()
    const pie = { titulo: await page.locator('#como').textContent(), reposo: await enTresSegundos(), metros: await metros(async () => { await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); await page.keyboard.up('KeyW') }) }
    await page.locator('#sube').tap(); await anda()
    const { x, y, width, height } = await page.locator('#palanca').boundingBox(), dedo = await page.context().newCDPSession(page), a = { x: x + width / 2, y: y + height / 2 }
    const toca = (type, touchPoints) => dedo.send('Input.dispatchTouchEvent', { type, touchPoints })
    const auto = { titulo: await page.locator('#como').textContent(), metros: await metros(async () => { await toca('touchStart', [a]); await toca('touchMove', [{ x: a.x, y: a.y - 50 }]); await page.waitForTimeout(2500); await toca('touchEnd', []) }) }
    // Medio minuto de manejo a ciegas, con su propio reloj: el centro del auto nunca queda dentro de una casa
    const casas = await page.evaluate(() => {
      const a = morelia.andar; let t = performance.now(), dentro = 0
      const techo = (x, y) => { const p = [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]; return p.every(([u, v]) => morelia.solidos.techado(x + u, y + v, a.z + 3)) && morelia.solidos.piso(x, y, a.z + .6) < -1e3 }
      for (let k = 0; k < 1800; k++) {
        if (k % 90 === 0) { a.teclas.clear(); a.teclas.add(k % 450 ? 'KeyW' : 'KeyS'); if (k % 270) a.teclas.add(k % 180 ? 'KeyA' : 'KeyD') }
        a.paso(t += 16.7)
        if (!(k % 30) && techo(a.x, a.y)) dentro++
      }
      a.teclas.clear()
      return dentro
    })
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    await page.locator('#deja').tap(); await llega()
    const fuera = { libre: await page.evaluate(() => !morelia.andar.activo && morelia.controls.enabled && morelia.camera.fov === 42 && document.querySelector('#calle').hidden), reposo: await enTresSegundos() }
    // Elegir un lugar mientras se anda también saca del modo
    await page.locator('#en-auto').tap(); await anda()
    await page.evaluate(() => { location.hash = '#tarascas' }); await llega()
    const enlace = await page.evaluate(() => !morelia.andar.activo && document.querySelector('#ficha h2').textContent)
    return [{ pie, auto, casas, desborde, fuera, enlace }, pie.titulo === 'Caminando' && pie.reposo === 0 && pie.metros > 1.5 && auto.titulo === 'Manejando' && auto.metros > 3 && !casas && !desborde
      && fuera.libre && fuera.reposo === 0 && enlace === 'Las Tarascas']
  },
  // Si el celular quita los gráficos un momento, todo vuelve igual. Atrás cierra lo abierto sin mover la cámara, y con nada abierto sale
  async visita({ page, elige, llega }) {
    await page.locator('#vida').tap()
    const foto = async () => (await page.screenshot()).toString('base64')
    const mira = () => page.evaluate(() => ({ abierto: ['ficha', 'rutas', 'lugares', 'reproductor', 'calle'].filter(k => !document.querySelector('#' + k).hidden).join(), camara: morelia.camera.position.toArray().map(Math.round).join() }))
    const atras = async () => {
      const antes = await mira()
      await page.goBack(); await page.waitForTimeout(300)
      const ahora = page.url() === 'about:blank' ? {} : await mira()
      return [antes.abierto, ahora.abierto === '' && ahora.camara === antes.camara]
    }
    // Junto al estadio casi todo es suelo pintado, que no vuelve solo
    await elige('Estadio Morelos'); await llega(); await page.waitForTimeout(1500)
    const antes = await foto()
    await page.evaluate(() => { const g = document.querySelector('#vista').getContext('webgl2').getExtension('WEBGL_lose_context'); g.loseContext(); setTimeout(() => g.restoreContext(), 500) })
    await page.waitForTimeout(1500); await llega(); await page.waitForTimeout(1500)
    const cambio = await page.evaluate(async fotos => {
      const [a, b] = await Promise.all(fotos.map(async f => {
        const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + f)).blob()), g = new OffscreenCanvas(390, 844).getContext('2d')
        g.drawImage(i, 0, 0, 390, 844)
        return g.getImageData(0, 0, 390, 844).data
      }))
      let n = 0
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++
      return n / (a.length / 4)
    }, [antes, await foto()])
    const cierra = [await atras()]
    for (const k of ['rutas', 'lugares']) { await page.locator('#abre-' + k).tap(); cierra.push(await atras()) }
    await page.locator('#abre-rutas').tap(); await page.locator('#rutas button').first().tap(); await page.locator('#pausa').tap(); await llega(); cierra.push(await atras())
    // Cerrar con su botón no deja un paso de más
    await elige('Las Tarascas'); await page.locator('#cerrar').tap(); await page.waitForTimeout(300)
    await page.goBack()
    return [{ cambio, cierra, sale: page.url() }, cambio < 0.01 && cierra.map(c => c[0]).join() === 'ficha,rutas,lugares,reproductor' && cierra.every(c => c[1]) && page.url() === 'about:blank']
  },
}
const resultados = await Promise.all((elegidas.length ? elegidas : Object.keys(PARTES)).map(async nombre => {
  try {
    const p = await abre(), [datos, bien] = await PARTES[nombre](p)
    return { nombre, bien: bien && !p.errores.length, errores: p.errores, ...datos }
  } catch (e) { return { nombre, bien: false, errores: [String(e)] } }
}))
await browser.close()
const bien = resultados.every(r => r.bien)
console.log(bien ? 'BIEN' : 'FALLA')
for (const r of resultados) console.log(JSON.stringify(r))
process.exit(bien ? 0 : 1)
