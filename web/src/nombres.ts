import * as THREE from 'three'

export type DatosNombres = { nombres: [nombre: string, rango: 0 | 1][]; puntos: [nombre: number, x: number, y: number, giro: number, /** metros sobre el terreno, en puentes */ alto?: number][] }
/** Desde qué distancia de cámara se empiezan a leer las avenidas y las calles que solo conectan colonias, en metros. */
const APARECE = [560, 300], PLENO = [400, 210], CUPO = 12, SONDAS = 36, CELDA = 500
/** Caja en la pantalla: centro, ancho y alto. */
export type Caja = [x: number, y: number, ancho: number, alto: number]
export const encima = (a: Caja, b: Caja, aire = 6) => Math.abs(a[0] - b[0]) < (a[2] + b[2]) / 2 + aire && Math.abs(a[1] - b[1]) < (a[3] + b[3]) / 2 + aire

type Punto = DatosNombres['puntos'][number]
/** Pregunta a la tarjeta gráfica si un punto de la calle quedó a la vista. La respuesta llega después del cuadro. */
type Sonda = { malla: THREE.Points; consulta: WebGLQuery | null; de: Punto | null; espera: boolean; /** cuadro de la última pregunta */ cuadro: number }

/** Nombres de avenidas, escritos a lo largo de la calle. Solo se ven de cerca, así la ciudad queda limpia desde arriba,
 * y se callan cuando un edificio tapa la calle. */
export class Nombres {
  readonly grupo = new THREE.Group()
  private sondas: Sonda[] = []
  private aLaVista = new Map<Punto, boolean>()
  private cerca: Punto[] = []
  private reloj = 0
  private cuadro = 0
  private sinSonda = false
  private ultimo: [THREE.Camera, number, Caja[]] | null = null
  private capa = document.querySelector<HTMLElement>('#nombres')!
  private celdas = new Map<string, Punto[]>()
  private letreros: HTMLSpanElement[] = []
  private anchos = new Map<number, number>()
  private puesto: (number | null)[] = []
  private a = new THREE.Vector3()
  private b = new THREE.Vector3()
  constructor(private d: DatosNombres, private suelo: (x: number, y: number) => number, private gl: WebGL2RenderingContext, private pide: () => void) {
    for (const p of d.puntos) {
      const k = `${Math.floor(p[1] / CELDA)}_${Math.floor(p[2] / CELDA)}`
      this.celdas.get(k)?.push(p) ?? this.celdas.set(k, [p])
    }
    const pluma = document.createElement('canvas').getContext('2d')!
    pluma.font = getComputedStyle(this.capa).font
    d.nombres.forEach(([n], i) => this.anchos.set(i, pluma.measureText(n).width + n.length * 0.4))
    for (let i = 0; i < CUPO; i++) this.capa.append(this.letreros[i] = document.createElement('span'))
    // Tres puntos a lo largo de la calle: un árbol o un camión no basta para callar el nombre
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-9, 0, 0, 0, 0, 0, 9, 0, 0], 3))
    const m = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, colorWrite: false, depthWrite: false, transparent: true, fog: false })
    for (let i = 0; i < SONDAS; i++) {
      const malla = new THREE.Points(g, m), s: Sonda = { malla, consulta: null, de: null, espera: false, cuadro: 0 }
      malla.frustumCulled = malla.visible = false
      malla.renderOrder = 1000
      // Si la respuesta anterior no ha llegado, este cuadro no pregunta otra vez
      let abierta = false
      malla.onBeforeRender = () => { if (s.espera || !(s.consulta ??= gl.createQuery())) return; gl.beginQuery(gl.ANY_SAMPLES_PASSED, s.consulta); abierta = true; s.cuadro = this.cuadro }
      malla.onAfterRender = () => { if (!abierta) return; gl.endQuery(gl.ANY_SAMPLES_PASSED); abierta = false; s.espera = true }
      this.sondas.push(s)
      this.grupo.add(malla)
    }
  }

  /** Elige los puntos cercanos y pone ahí las sondas. Va antes de dibujar. */
  prepara(camera: THREE.Camera, o: THREE.Vector3, distancia: number) {
    this.cerca = []
    this.cuadro++
    this.grupo.visible = distancia < APARECE[0]
    if (!this.grupo.visible) return
    const alcance = 60 + Math.hypot(camera.position.x - o.x, camera.position.z - o.z) + distancia * 0.75
    const radio = Math.min(700, 160 + distancia * 1.3), hallados: { p: Punto; d: number }[] = []
    for (let i = Math.floor((o.x - radio) / CELDA); i <= Math.floor((o.x + radio) / CELDA); i++) for (let j = Math.floor((-o.z - radio) / CELDA); j <= Math.floor((-o.z + radio) / CELDA); j++) {
      for (const p of this.celdas.get(`${i}_${j}`) ?? []) {
        const d = Math.hypot(p[1] - o.x, p[2] + o.z), rango = this.d.nombres[p[0]][1]
        // Al fondo de la vista la calle ya se ve muy delgada para llevar nombre
        if (d < radio && distancia < APARECE[rango] && Math.hypot(camera.position.x - p[1], camera.position.z + p[2]) < alcance) hallados.push({ p, d: d + rango * 120 })
      }
    }
    this.cerca = hallados.sort((a, b) => a.d - b.d).slice(0, SONDAS).map(h => h.p)
    const siguen = new Set(this.cerca), libres = this.sondas.filter(s => !s.de || !siguen.has(s.de))
    for (const s of this.sondas) if (s.de) siguen.delete(s.de)
    // Se pregunta por la orilla del arroyo que da a la cámara: si un muro la tapa, el nombre caería sobre una azotea
    const situa = (s: Sonda, p: Punto) => {
      const lado = this.d.nombres[p[0]][1] ? 3 : 5, dx = camera.position.x - p[1], dy = -camera.position.z - p[2], l = Math.max(lado, Math.hypot(dx, dy))
      const x = p[1] + dx / l * lado, y = p[2] + dy / l * lado
      s.malla.position.set(x, this.suelo(x, y) + (p[4] ?? 0) + 1.2, -y)
      s.malla.rotation.y = p[3] * Math.PI / 180
      s.malla.visible = true
    }
    for (const s of this.sondas) if (s.de && !libres.includes(s)) situa(s, s.de)
    for (const s of libres) {
      // Una sonda con pregunta pendiente se reasigna hasta que llegue su respuesta
      if (s.espera) { s.malla.visible = false; continue }
      if (s.de) this.aLaVista.delete(s.de)
      const [p] = siguen
      s.de = p ?? null
      s.malla.visible = !!p
      if (!p) continue
      siguen.delete(p)
      situa(s, p)
    }
    this.sinSonda = siguen.size > 0
  }
  /** Las preguntas de antes de perder los gráficos ya no sirven. */
  olvida() { for (const s of this.sondas) { s.consulta = null; s.espera = false } }
  /** Recoge las respuestas y, si algo cambió, acomoda otra vez los letreros sin volver a dibujar la ciudad. */
  private recoge = () => {
    this.reloj = 0
    if (this.gl.isContextLost()) { for (const s of this.sondas) s.espera = false; return }
    let cambio = false, faltan = false
    for (const s of this.sondas) {
      if (!s.espera) continue
      if (!this.gl.getQueryParameter(s.consulta!, this.gl.QUERY_RESULT_AVAILABLE)) { faltan = true; continue }
      s.espera = false
      const ve = !!this.gl.getQueryParameter(s.consulta!, this.gl.QUERY_RESULT)
      if (s.de && this.aLaVista.get(s.de) !== ve) { this.aLaVista.set(s.de, ve); cambio = true }
    }
    if (cambio && this.ultimo) this.escribe(...this.ultimo)
    if (faltan) this.reloj = window.setTimeout(this.recoge, 40)
    // Si la vista cambió mientras llegaban las respuestas, un cuadro más las pone al día
    else if (this.grupo.visible && (this.sinSonda || this.sondas.some(s => s.malla.visible && s.cuadro !== this.cuadro))) this.pide()
  }

  /** Acomoda los letreros que caben sin tocar las etiquetas ya puestas. Va después de dibujar. */
  coloca(camera: THREE.Camera, distancia: number, ocupado: Caja[]) {
    this.capa.hidden = !this.grupo.visible
    if (!this.grupo.visible) return
    this.ultimo = [camera, distancia, ocupado]
    this.escribe(camera, distancia, ocupado)
    this.reloj ||= window.setTimeout(this.recoge, 30)
  }
  private escribe(camera: THREE.Camera, distancia: number, ocupado: Caja[]) {
    const w = innerWidth, h = innerHeight
    const cajas = [...ocupado], veces = new Map<number, number>()
    let n = 0
    for (const p of this.cerca) {
      if (n === CUPO) break
      if (!this.aLaVista.get(p)) continue
      const [k, x, y, giro, alto = 0] = p
      if ((veces.get(k) ?? 0) > 1) continue
      const z = this.suelo(x, y) + alto + 1.5, r = giro * Math.PI / 180, a = this.a.set(x, z, -y).project(camera)
      if (a.z > 1) continue
      const sx = (a.x + 1) / 2 * w, sy = (1 - a.y) / 2 * h
      const b = this.b.set(x + Math.cos(r) * 4, z, -y - Math.sin(r) * 4).project(camera)
      let g = Math.atan2(-(b.y - a.y) * h, (b.x - a.x) * w)
      // Nunca de cabeza
      if (g > Math.PI / 2) g -= Math.PI; else if (g <= -Math.PI / 2) g += Math.PI
      const largo = this.anchos.get(k)!, caja: Caja = [sx, sy, Math.abs(Math.cos(g)) * largo + Math.abs(Math.sin(g)) * 14, Math.abs(Math.sin(g)) * largo + Math.abs(Math.cos(g)) * 14]
      if (sx - caja[2] / 2 < 4 || sx + caja[2] / 2 > w - 4 || sy - caja[3] / 2 < 4 || sy + caja[3] / 2 > h - 4 || cajas.some(c => encima(c, caja, 8))) continue
      cajas.push(caja)
      veces.set(k, (veces.get(k) ?? 0) + 1)
      const s = this.letreros[n], rango = this.d.nombres[k][1]
      if (this.puesto[n] !== k) { s.textContent = this.d.nombres[k][0]; this.puesto[n] = k }
      s.style.opacity = THREE.MathUtils.clamp((APARECE[rango] - distancia) / (APARECE[rango] - PLENO[rango]), 0, 1).toFixed(2)
      s.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) rotate(${g.toFixed(3)}rad)`
      s.hidden = false
      n++
    }
    for (; n < CUPO; n++) this.letreros[n].hidden = true
  }
}
