// Toma capturas del sitio compilado y mide el primer cuadro.
// Uso: node herramientas/capturas.mjs URL CARPETA ANCHOxALTO nombre=ruta...
import { chromium } from 'playwright-core'
const [url, dir, size, ...tomas] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] })
await Promise.all(tomas.map(async t => {
  const i = t.indexOf('='), nombre = t.slice(0, i), ruta = t.slice(i + 1)
  const movil = width < 700
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: movil ? 2 : 1, hasTouch: movil, isMobile: movil })
  const errores = []
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errores.push(m.text().slice(0, 300)))
  page.on('pageerror', e => errores.push(String(e)))
  const t0 = Date.now()
  await page.goto(url + ruta)
  await page.waitForSelector('body.listo', { state: 'attached', timeout: 20000 }).catch(e => errores.push(e.message))
  const ms = Date.now() - t0
  await page.waitForFunction(() => window.morelia.ciudad.faltan === 0 && window.morelia.ciudad.lejos.size && !window.morelia.conocidos.faltan, null, { timeout: 12000 }).catch(e => errores.push('bloques: ' + e.message.split('\n')[0]))
  await page.waitForTimeout(500)
  const info = await page.evaluate(() => window.morelia && { calls: morelia.info.render.calls, tris: morelia.info.render.triangles })
  await page.screenshot({ path: `${dir}/${nombre}.png` })
  console.log(nombre, ms + ' ms', info, errores)
}))
await browser.close()
