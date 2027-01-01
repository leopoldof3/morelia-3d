import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { alturaPlana, azar, type Malla } from './datos'
import { leeModelo, primeraVista } from './recursos'

/** Las dos grandes, en esculturas-grandes.glb: nodo (lleva su `nodo_lejos`), lugar en metros, giro en grados (0 mira al sur y 90 al oriente) y altura sobre el terreno.
 *  Para agregar una: su modelo en pipeline/modelos/esculturas (ver estatuas.py) y su renglón aquí. */
const LUGARES: [nodo: string, x: number, y: number, giro: number, sube: number][] = [
  ['tarascas', 1034, 50, 23, 0.2],
  ['morelos', 1459, -273, 180, 0.32],
]
/** Bronces de plazas y jardines sobre su pedestal: figura, lugar, giro, escala, y pedestal con la suya. Los lugares y nombres son de OpenStreetMap; hacia dónde
 *  miran casi nunca consta. Sin foto publicada: Juárez, Flora, el fraile de la calzada, los bustos y el Hidalgo del poniente llevan la figura que mejor les queda. */
const JARDIN: [nodo: string, x: number, y: number, giro: number, escala: number, pedestal: string, base: number][] = [
  ['vasco', -205.9, 250, 270, 1.25, 'pedestal', 1], ['cervantes', -262, 250.4, 90, 1.25, 'pedestal', 1],
  ['ocampo', -83.9, -46.3, 180, 1.45, 'pedestal', 1], ['mendoza', 137.4, 420.2, 0, 1.4, 'pedestal', 1.1], ['hidalgo', -1144.6, 67.3, 0, 1.4, 'pedestal', 1.05],
  ['cuauhtemoc', 1274, -417.1, 180, 1.5, 'pedestal_alto', 1], ['ninfa', 1182.4, -403.1, 180, 1.1, 'pedestal', 0.85], ['fraile', 1496.5, -126.5, 0, 1.4, 'pedestal', 1],
  ['busto', -354.9, 98, 0, 1.15, 'pedestal', 0.62], ['busto', -298, 104.6, 0, 1.15, 'pedestal', 0.62], ['busto', -51.4, -199.9, 270, 1.2, 'pedestal', 0.62],
  ['busto', -331, 274.4, 315, 0.9, 'pedestal', 0.5], ['busto', -331, 279.4, 225, 0.9, 'pedestal', 0.5], ['busto', -327.6, 279.4, 135, 0.9, 'pedestal', 0.5], ['busto', -327.6, 274.4, 45, 0.9, 'pedestal', 0.5],
]
const CORONA: Record<string, number> = { pedestal: 2.2, pedestal_alto: 5.3 }
/** La del Jardín de las Rosas es ancha y de una taza (un poco menos que la real, para librar los árboles); las demás llevan la de dos. */
const ROSAS = [-237, 250]
/** Lugares de OpenStreetMap redondeados que caían contra un muro: el patio de Guadalupe y el jardín del poniente. La que queda bajo techo no se pone. */
const MUDA: Record<string, [number, number] | null> = { '1573,-154': null, '1544,-186': [1541.2, -187], '-1178,0': [-1179.8, 0.3] }
type Puesta = { nodo: string; x: number; y: number; alto: number; giro: number; escala: number }
const puestas = new Map<string, Puesta>()
/** Pone una pieza de esculturas.glb donde ya hay en qué pararla: `alto` son metros absolutos. Un edificio que se rearma no la duplica. */
export function yergue(nodo: string, x: number, y: number, alto: number, giro: number, escala = 1) { puestas.set([nodo, x.toFixed(1), y.toFixed(1)].join(), { nodo, x, y, alto, giro, escala }) }
/** Metros que cada fuente o pedestal necesita libres de troncos, a escala 1. */
const DESPEJE: Record<string, number> = { fuente: 4.9, fuente_chica: 3.5, pedestal: 2.7, pedestal_alto: 3.3 }
/** Verdadero si ahí un árbol saldría del agua o taparía una estatua. */
export function estorba(x: number, y: number) {
  for (const p of puestas.values()) if (Math.hypot(x - p.x, y - p.y) < (DESPEJE[p.nodo] ?? 0) * p.escala) return true
  return false
}
/** Punto de los ejes propios de `Taller.aparte`, en la ciudad. El giro de su frente es 180 − rumbo. */
export function desde(x: number, norte: number, rumbo: number, lx: number, lz: number): [number, number] {
  const g = Math.PI - rumbo * Math.PI / 180
  return [x + lx * Math.cos(g) + lz * Math.sin(g), norte - lz * Math.cos(g) + lx * Math.sin(g)]
}
/** Metros a los que el modelo ligero releva al completo, a los que deja de dibujarse y a los que se pide el archivo. */
const CERCA = 95, CERCA_MOVIL = 55, FIN = 2600, PIDE = 1100, FIN_SUELTA = 900, FIN_AGUA = 260
/** Fuerza de los reflectores que las bañan de noche desde el piso. */
const REFLECTOR = 0.8, EN_BRONCE: Record<string, number> = { bronce_tarascas: 1.35, bronce_morelos: 2.5, bronce_proceres: 0.95, bronce_damas: 0.95 }
const LUZ = new THREE.Color(1, 0.74, 0.45)
const fuerza = (m: THREE.Material, noche: number) => noche * REFLECTOR * (EN_BRONCE[m.name] ?? 1)
const grados = (g: number) => g * Math.PI / 180
/** La luz de noche respeta el color por vértice y sube desde el piso, así el bulto se sigue leyendo. */
const conLuzPropia: THREE.Material['onBeforeCompile'] = s => {
  s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `
    vec3 alMundo = inverseTransformDirection(normal, viewMatrix);
    totalEmissiveRadiance *= diffuseColor.rgb * max(.06, .62 - .5 * alMundo.y + .22 * alMundo.x + .14 * alMundo.z);`)
}

/** La piedra trae la placa casi negra: se aclara a bronce viejo para que no parezca un hueco. */
const conPlaca: THREE.Material['onBeforeCompile'] = (s, r) => {
  conLuzPropia(s, r)
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb = max(diffuseColor.rgb, vec3(.075, .052, .031));`)
}

/** Una pieza suelta del GLB, repetida por instancias: las mallas de cerca, las de lejos y el agua si es fuente. */
type Tropa = { cerca: Parte[]; lejos: Parte[]; agua: Parte[] }
type Parte = { malla: THREE.InstancedMesh; propia: THREE.Matrix4 }
type Pieza = { x: number; y: number; cerca: THREE.Object3D; lejos: THREE.Object3D | null; agua: THREE.Object3D | null; chorros: THREE.Object3D[] }

/** Las estatuas sueltas de la ciudad, modeladas en Blender. El archivo se pide la primera vez que alguien se acerca a una. */
export class Esculturas {
  grupo = new THREE.Group()
  private noche = 0
  private piezas: Pieza[] = []
  private materiales = new Set<THREE.MeshStandardMaterial>()
  private aguas: THREE.MeshStandardMaterial[] = []
  private pedidas = false; private grandes = false
  private relevo: number
  private tropas = new Map<string, Tropa | null>()
  private escena: THREE.Object3D | null = null
  private antes = ''
  constructor(private relieve: Malla, movil: boolean, fuentes: number[][], private cambio: () => void) {
    this.relevo = movil ? CERCA_MOVIL : CERCA
    const piso = (x: number, y: number) => alturaPlana(relieve, x, y) + 0.2      // el enlosado de las plazas va por encima del terreno
    for (const [nodo, x, y, giro, k, base, kb] of JARDIN) { const h = piso(x, y); yergue(base, x, y, h, giro, kb); yergue(nodo, x, y, h + CORONA[base] * kb, giro, k) }
    // Las Tarascas y la de la Casa Natal tienen su propio modelo
    for (const [x, y] of fuentes.map(f => MUDA[f.join()] === undefined ? f : MUDA[f.join()]).filter(f => !!f)) if (Math.hypot(x - 1034, y - 50) > 20 && Math.hypot(x + 164, y + 182) > 5) {
      const rosas = Math.hypot(x - ROSAS[0], y - ROSAS[1]) < 3
      // A la altura de su orilla más alta, para que el andén asome parejo en lo inclinado
      const alto = Math.max(...Array.from({ length: 8 }, (_, i) => piso(x + 3.2 * Math.cos(i * Math.PI / 4), y + 3.2 * Math.sin(i * Math.PI / 4))))
      yergue(rosas ? 'fuente' : 'fuente_chica', x, y, alto, 0, rosas ? 0.82 : 1)
    }
  }

  /** Prepara el material una sola vez: luz propia de noche. */
  private alista(m: THREE.MeshStandardMaterial) {
    if (this.materiales.has(m)) return
    m.emissive.copy(LUZ); m.emissiveIntensity = fuerza(m, this.noche); m.onBeforeCompile = m.name === 'piedra' ? conPlaca : conLuzPropia
    this.materiales.add(m)
  }

  private tropa(nodo: string) {
    let t = this.tropas.get(nodo)
    if (t !== undefined) return t
    const n = [...puestas.values()].filter(p => p.nodo === nodo).length + 8
    const hazla = (g: THREE.BufferGeometry, m: THREE.Material, sombra: boolean): THREE.InstancedMesh => {
      const i = new THREE.InstancedMesh(g, m, n)
      i.count = 0; i.visible = false; i.frustumCulled = false; i.castShadow = sombra; i.receiveShadow = true
      this.grupo.add(i)
      return i
    }
    const partes = (nombre: string) => {
      const de = this.escena!.getObjectByName(nombre), r: Parte[] = []
      de?.updateWorldMatrix(true, true)
      de?.traverse(o => { if (o instanceof THREE.Mesh) { this.alista(o.material as THREE.MeshStandardMaterial); r.push({ malla: hazla(o.geometry, o.material as THREE.Material, true), propia: o.matrixWorld.clone() }) } })
      return r
    }
    const cerca = partes(nodo)
    if (!cerca.length) { console.warn('Falta en esculturas.glb', nodo); this.tropas.set(nodo, null); return null }
    t = { cerca, lejos: partes(nodo + '_lejos'), agua: nodo.startsWith('fuente') ? aguaDeTazas(nodo).map(([g, velo]) => ({ malla: hazla(g, velo ? this.agua().velo : this.agua().quieta, false), propia: new THREE.Matrix4() })) : [] }
    this.tropas.set(nodo, t)
    return t
  }
  /** Reparte las piezas sueltas entre el modelo completo y el ligero; solo reescribe cuando alguna cambia de lado. */
  private reparte(ojo: THREE.Vector3) {
    const listas = new Map<Parte[], Puesta[]>()
    let ahora = ''
    for (const p of puestas.values()) {
      const d = Math.hypot(ojo.x - p.x, ojo.y - p.alto, ojo.z + p.y), t = d < FIN_SUELTA ? this.tropa(p.nodo) : null, cual = !t ? 0 : d < this.relevo ? 1 : 2
      ahora += cual + (t && d < FIN_AGUA ? 4 : 0)
      if (!t) continue
      for (const l of [cual === 1 || !t.lejos.length ? t.cerca : t.lejos, ...d < FIN_AGUA && t.agua.length ? [t.agua] : []]) listas.set(l, [...listas.get(l) ?? [], p])
    }
    if (ahora === this.antes) return
    this.antes = ahora
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), arriba = new THREE.Vector3(0, 1, 0)
    for (const t of this.tropas.values()) if (t) for (const l of [t.cerca, t.lejos, t.agua]) for (const { malla, propia } of l) {
      const ps = (listas.get(l) ?? []).slice(0, malla.instanceMatrix.count)
      ps.forEach((p, i) => malla.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.alto, -p.y), q.setFromAxisAngle(arriba, grados(p.giro)), new THREE.Vector3(p.escala, p.escala, p.escala)).multiply(propia)))
      malla.count = ps.length; malla.visible = ps.length > 0; malla.instanceMatrix.needsUpdate = true
    }
    this.cambio()
  }

  private coloca(escena: THREE.Object3D) {
    for (const [nodo, x, y, giro, sube] of LUGARES) {
      const [cerca, lejos] = [nodo, nodo + '_lejos'].map(n => {
        const de = escena.getObjectByName(n)
        if (!de) return null
        const g = new THREE.Group()
        g.add(de.clone()); g.position.set(x, alturaPlana(this.relieve, x, y) + sube, -y); g.rotation.y = grados(giro); g.visible = false
        g.traverse(o => {
          if (!(o instanceof THREE.Mesh)) return
          o.castShadow = o.receiveShadow = true
          this.alista(o.material as THREE.MeshStandardMaterial)
        })
        this.grupo.add(g)
        return g
      })
      if (!cerca) { console.warn('Falta en esculturas-grandes.glb', nodo); continue }
      const agua = nodo === 'tarascas' ? this.fuente(cerca.position) : null
      this.piezas.push({ x, y, cerca, lejos, agua, chorros: agua?.children.filter(o => o.userData.chorro) ?? [] })
    }
  }

  private aguaLista: ReturnType<Esculturas['hazAgua']> | null = null
  /** Materiales del agua, los mismos para todas las fuentes. */
  private agua() { return this.aguaLista ??= this.hazAgua() }
  private hazAgua() {
    const { espejo, cortina, penacho, espuma } = pintaAgua()
    const mat = (p: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial(p); m.emissive.copy(LUZ); m.emissiveIntensity = this.noche * (m.transparent ? 0.42 : 0.03); this.aguas.push(m); return m }
    // Lo translúcido no escribe profundidad: el orden va de atrás hacia adelante por sí solo
    const blanca = (map: THREE.Texture, opacity: number) => mat({ map, transparent: true, opacity, depthWrite: false, roughness: 0.6, side: THREE.DoubleSide })
    return { quieta: mat({ color: '#46564c', roughness: 0.09, metalness: 0.1, normalMap: espejo, normalScale: new THREE.Vector2(0.35, 0.35) }), velo: blanca(cortina, 0.5), blanca, penacho, espuma }
  }

  /** Agua de Las Tarascas: los dos espejos, la cortina que rebosa la taza de arriba y los cuatro chorros de espuma. */
  private fuente(lugar: THREE.Vector3) {
    const g = new THREE.Group(), r = azar(1984), { quieta, blanca, velo: cae, penacho, espuma } = this.agua()
    g.position.copy(lugar)
    for (const [dentro, fuera, alto] of [[4.9, 6.58, 0.96], [2.5, 4.64, 2.06]]) {
      const geo = new THREE.RingGeometry(dentro, fuera, 48).rotateX(-Math.PI / 2), p = geo.attributes.position, uv = geo.attributes.uv
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.7, p.getZ(i) / 1.7)
      const m = new THREE.Mesh(geo, quieta)
      m.position.y = alto; m.receiveShadow = true
      g.add(m)
    }
    const velo = new THREE.Mesh(new THREE.LatheGeometry([[5.42, 0.96], [5.38, 1.3], [5.31, 1.75], [5.265, 2.08], [5.2, 2.215], [4.7, 2.235]].map(([x, y]) => new THREE.Vector2(x, y)), 60), cae)
    g.add(velo)
    const chorro = blanca(penacho, 0.92), base = blanca(espuma, 0.85)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.95, x = Math.sin(a) * 3.62, z = Math.cos(a) * 3.62, alto = 3.1 + r() * 0.9
      const geo = new THREE.PlaneGeometry(2.1, alto).translate(0, alto / 2, 0), n = geo.attributes.normal, uv = geo.attributes.uv
      for (let k = 0; k < n.count; k++) { n.setXYZ(k, 0, 0.8, 0.6); uv.setX(k, (uv.getX(k) + i % 2) / 2) }      // dos dibujos distintos
      const c = new THREE.Mesh(geo, chorro)
      c.position.set(x, 2.02, z); c.userData.chorro = true
      const e = new THREE.Mesh(new THREE.CircleGeometry(1.05, 20).rotateX(-Math.PI / 2), base)
      e.position.set(x, 2.09, z); e.rotation.y = r() * 6
      g.add(c, e)
    }
    this.grupo.add(g)
    return g
  }

  /** En cada cuadro: relevo de detalle, chorros de cara a la cámara y, al primer acercamiento, la carga. */
  mira(ojo: THREE.Vector3) {
    const cerca = (x: number, y: number) => Math.hypot(ojo.x - x, ojo.y, ojo.z + y) < PIDE
    if (!this.grandes && LUGARES.some(([, x, y]) => cerca(x, y))) {
      this.grandes = true
      primeraVista.then(() => leeModelo('./modelos/esculturas-grandes.glb')).then(e => { this.coloca(e); this.cambio() }).catch(e => console.error('Sin Las Tarascas ni Morelos', e))
    }
    if (!this.pedidas && [...puestas.values()].some(p => cerca(p.x, p.y))) {
      this.pedidas = true
      primeraVista.then(() => leeModelo('./modelos/esculturas.glb')).then(e => { this.escena = e; this.cambio() }).catch(e => console.error('Sin esculturas', e))
    }
    if (this.escena) this.reparte(ojo)
    for (const p of this.piezas) {
      const d = Math.hypot(ojo.x - p.x, ojo.y - p.cerca.position.y, ojo.z + p.y), cerca = d < this.relevo || !p.lejos
      p.cerca.visible = cerca && d < FIN
      if (p.lejos) p.lejos.visible = !cerca && d < FIN
      if (!p.agua) continue
      p.agua.visible = d < 500
      for (const c of p.chorros) c.rotation.y = Math.atan2(ojo.x - p.x - c.position.x, ojo.z + p.y - c.position.z)
    }
  }
  alumbra(v: number) {
    this.noche = v
    for (const m of this.materiales) m.emissiveIntensity = fuerza(m, v)
    for (const m of this.aguas) m.emissiveIntensity = v * (m.transparent ? 0.42 : 0.03)
  }
}

/** Espejos y cortinas de las fuentes de tazas, con las medidas de cantera.py: [radio, alto] del estanque y de cada taza. */
function aguaDeTazas(nodo: string): [THREE.BufferGeometry, boolean][] {
  const [[R, H], ...tazas] = nodo === 'fuente' ? [[3.42, 0.5], [0.86, 1.92]] : [[2.02, 0.5], [0.98, 1.97], [0.5, 2.485]]
  const espejo = (r: number, y: number) => { const g = new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2).translate(0, y, 0), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 3.3, p.getZ(i) / 3.3); return g }
  const velo = tazas.map(([r, y], i) => { const abajo = i ? tazas[i - 1][1] : H, q = y + 0.055 * r; return new THREE.LatheGeometry([[r * 1.22 + 0.04, abajo], [r * 1.18, abajo + (q - abajo) * 0.45], [r * 1.11, abajo + (q - abajo) * 0.8], [r * 1.05, q], [r * 0.95, q + 0.006]].map(([a, b]) => new THREE.Vector2(a, b)), 36) })
  return [[mergeGeometries([espejo(R, H), ...tazas.map(([r, y]) => espejo(r * 0.93, y + 0.02 * r))]), false], [mergeGeometries(velo), true]]
}

/** Texturas del agua, dibujadas al vuelo. */
function pintaAgua() {
  const r = azar(77)
  const lienzo = (w: number, h: number, f: (c: CanvasRenderingContext2D) => void, repite = false) => {
    const e = document.createElement('canvas')
    e.width = w; e.height = h; f(e.getContext('2d')!)
    const t = new THREE.CanvasTexture(e)
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    if (repite) t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }
  const gota = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, a: number) => { c.fillStyle = `rgba(${236 + r() * 19 | 0},${243 + r() * 12 | 0},250,${a})`; c.beginPath(); c.ellipse(x, y, w, h, 0, 0, 7); c.fill() }
  // Dos chorros lado a lado: tallo denso que se abre y se deshace en gotas al caer
  const penacho = lienzo(512, 512, c => {
    for (let k = 0; k < 2; k++) for (let i = 0; i < 7000; i++) {
      const cae = i % 5 > 1, t = cae ? r() ** 0.8 : r() ** 1.25, lado = (r() + r() + r() - 1.5) / 1.5
      const ancho = cae ? 14 + 74 * (1 - t) ** 0.55 * t ** 0.25 : 7 + 16 * t
      gota(c, 128 + k * 256 + lado * ancho + Math.sin(t * 9 + k * 2) * 5 * t, 508 - t * (cae ? 455 : 492), 0.7 + r() * (cae ? 1.7 : 2.4), 1.2 + r() * (cae ? 4.5 : 7), cae ? 0.1 + 0.3 * r() : 0.12 + 0.26 * r())
    }
  })
  const espuma = lienzo(128, 128, c => { for (let i = 0; i < 1500; i++) { const a = r() * 6.283, d = 62 * r() ** 0.75; gota(c, 64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0.8 + r() * 2.2, 0.8 + r() * 1.6, 0.4 * (1 - d / 64)) } })
  // Hilos que escurren: juntos en la orilla, más ralos abajo
  const cortina = lienzo(1024, 128, c => { for (let i = 0; i < 620; i++) { const x = r() * 1024, y = r() * 40, l = 30 + r() * 90, a = 0.08 + 0.4 * r() ** 2, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(240,247,250,${a})`); g.addColorStop(1, 'rgba(240,247,250,0)'); c.fillStyle = g; c.fillRect(x, y, 0.8 + r() * 3, l) } }, true)
  cortina.repeat.x = 3
  const N = 128, d = new Uint8Array(N * N * 4), ondas = Array.from({ length: 16 }, () => [Math.round((r() - 0.5) * 18), Math.round((r() - 0.5) * 18), r() * 6.283])
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let u = 0, v = 0
    for (const [a, b, f] of ondas) { const s = Math.cos((a * x + b * y) / N * 6.283 + f) / ondas.length; u += a * s * 0.22; v += b * s * 0.22 }
    const l = Math.hypot(u, v, 1)
    d.set([(u / l * 0.5 + 0.5) * 255, (v / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], (y * N + x) * 4)
  }
  const espejo = new THREE.DataTexture(d, N, N)
  espejo.wrapS = espejo.wrapT = THREE.RepeatWrapping; espejo.magFilter = THREE.LinearFilter; espejo.minFilter = THREE.LinearMipmapLinearFilter; espejo.generateMipmaps = true; espejo.needsUpdate = true
  return { espejo, cortina, penacho, espuma }
}
