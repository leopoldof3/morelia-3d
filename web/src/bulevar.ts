import * as THREE from 'three'
import { arboleda } from './arboles'
import { materialCalle } from './centro'
import { alturaPlana, azar, type Malla } from './datos'
import { leeModelo } from './recursos'

export type DatosBulevar = {
  /** Nodo de bulevar.glb, lugar en metros y giro en grados: 0 mira al sur y 90 al oriente. */
  esculturas: [nodo: string, x: number, y: number, giro: number][]
  juegos: number[][]; setos: number[][]
  agora: { centro: [number, number]; radio: number; giro: number }
}
type P = [x: number, y: number]
type V = [number, number, number]
/** Distancia a la que el modelo ligero releva al completo, y a la que ya no se dibuja. */
const CERCA = 110, FIN = 1400, FIN_MUEBLE = 420
const MUEBLES = new Set(['mesa', 'banca', 'bolardito', 'bolardo', 'cadena_larga', 'pedestal', 'busto'])
/** Fuerza de la luz que baña las piezas de noche. */
const REFLECTOR = 0.75
const GUARNICION = 4, CONCRETO = 12, CANTERA = 13
/** Glorieta del obelisco: el murete con bolardos deja libres la entrada del cruce y la llegada del andador. */
const OBELISCO: P = [3283, -1591], ANCLA: P = [3312, -1586.8]
const MURETE: [desde: number, hasta: number][] = [[-61, 172], [214, 265]]
/** Alto de cada grada del ágora y cuánto avanza hacia el centro. */
const GRADA = 0.42, AVANCE = 1.2, GRADAS = 3
const conLuzPropia: THREE.Material['onBeforeCompile'] = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;') }
const grados = (g: number) => g * Math.PI / 180

/** Obra de piedra y concreto que comparte material con el pavimento. */
class Obra {
  private pos: number[] = []; private nor: number[] = []; private capa: number[] = []
  private tri(k: number, n: V, ...v: V[]) { for (const p of v) { this.pos.push(...p); this.nor.push(...n); this.capa.push(k) } }
  /** Cara plana de cuatro esquinas; la normal sale de ellas y mira hacia `hacia`. */
  cara(k: number, a: V, b: V, c: V, d: V, hacia: V) {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]), new THREE.Vector3(d[0] - b[0], d[1] - b[1], d[2] - b[2])).normalize()
    if (n.dot(new THREE.Vector3(...hacia)) < 0) { n.negate(); [b, d] = [d, b] }
    const m: V = Math.abs(n.y) > 0.6 ? [0, 1, 0] : [n.x, n.y, n.z]
    this.tri(k, m, a, b, c); this.tri(k, m, a, c, d)
  }
  /** Franja horizontal entre dos líneas de igual número de puntos. */
  banda(k: number, a: V[], b: V[]) { for (let i = 0; i < a.length - 1; i++) this.cara(k, a[i], a[i + 1], b[i + 1], b[i], [0, 1, 0]) }
  /** Paño vertical entre dos líneas; `dentro` es el punto al que da la espalda, o al que mira si `alReves`. */
  pano(k: number, a: V[], b: V[], [cx, cy]: P, alReves = false) {
    for (let i = 0; i < a.length - 1; i++) {
      const s = alReves ? -1 : 1, mx = (a[i][0] + a[i + 1][0]) / 2, mz = (a[i][2] + a[i + 1][2]) / 2
      this.cara(k, a[i], a[i + 1], b[i + 1], b[i], [(mx - cx) * s, 0, (mz + cy) * s])
    }
  }
  /** Bloque recto de `a` a `b`, con su fondo hacia la derecha del recorrido. */
  bloque(k: number, a: P, b: P, fondo: number, y0: number, y1: number) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l * fondo, ny = -(b[0] - a[0]) / l * fondo
    const q: P[] = [a, b, [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny], a], c: P = [(a[0] + b[0] + nx) / 2, (a[1] + b[1] + ny) / 2]
    const en = (y: number) => q.map(([x, z]): V => [x, y, -z])
    this.pano(k, en(y0), en(y1), c)
    const t = en(y1)
    this.cara(k, t[0], t[1], t[2], t[3], [0, 1, 0])
  }
  /** Tapa de un contorno convexo. */
  tapa(k: number, c: V[]) { for (let i = 1; i < c.length - 2; i++) this.cara(k, c[0], c[i], c[i + 1], c[i + 1], [0, 1, 0]) }
  malla(m: THREE.Material) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('capa', new THREE.Float32BufferAttribute(this.capa, 1))
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    return o
  }
}

/** Parque lineal de García de León: esculturas modeladas en Blender, ágora hundida, foro y las glorietas del ancla y el obelisco. */
export class Bulevar {
  grupo = new THREE.Group()
  private noche = { value: 0 }
  private piezas: { cerca: THREE.Object3D; lejos: THREE.Object3D | null; x: number; y: number; fin: number }[] = []
  private pinturas = new Set<THREE.MeshStandardMaterial>()
  private pedido = false
  constructor(private relieve: Malla, private d: DatosBulevar, hojas: THREE.Material, private cambio: () => void) {
    const o = new Obra()
    this.agora(o); this.glorieta(o); this.foro(o)
    const piso = materialCalle(this.noche)
    piso.side = THREE.DoubleSide
    this.grupo.add(o.malla(piso))
    // Duranta dorada alrededor del ancla y del obelisco
    const r = azar(1981)
    const matas = [...d.setos.map(([x, y]) => [x, y, 0.15]), ...[[2226, -1378.4, 1.1], [2235.7, -1380, 0.5]].flatMap(([x, y, a]) => Array.from({ length: a > 1 ? 7 : 3 }, (_, i, l = a > 1 ? 7 : 3) => [x + Math.cos(i * 6.283 / l) * a, y + Math.sin(i * 6.283 / l) * a, 0.55]))]
    this.grupo.add(arboleda(hojas, matas.map(([x, y, sube]) => {
      const e = 0.9 + r() * 0.35, alto = e * (0.8 + r() * 0.25), [px, py, pz] = this.en(x, y, sube)
      return { x: px, y: py, z: pz, alto, ancho: e / alto, giro: r() * 6.3, color: new THREE.Color().setHSL(0.17 + r() * 0.035, 0.62 + r() * 0.15, 0.3 + r() * 0.08), especie: 'seto' }
    })))
  }
  private en(x: number, y: number, sube: number): V { return [x, alturaPlana(this.relieve, x, y) + sube, -y] }

  /** Explanada hexagonal hundida con gradas que sirven de banca. El hueco del suelo lo abre pipeline/avenidas.py con el mismo contorno. */
  private agora(o: Obra) {
    const { centro: [cx, cy], radio, giro } = this.d.agora, C: P = [cx, cy], z0 = alturaPlana(this.relieve, cx, cy) + 0.2
    const hex = (r: number): P[] => Array.from({ length: 7 }, (_, i) => [cx + r * Math.cos(grados(giro + 60 * i)), cy + r * Math.sin(grados(giro + 60 * i))])
    const suelto = (r: number, sube: number) => hex(r).map(([x, y]) => this.en(x, y, sube)), plano = (r: number, y: number) => hex(r).map(([x, z]): V => [x, y, -z])
    // Brocal que remata el pavimento
    const fuera = suelto(radio + 0.85, 0.25), dentro = suelto(radio, 0.25)
    o.pano(GUARNICION, suelto(radio + 0.85, 0.1), fuera, C); o.banda(GUARNICION, fuera, dentro)
    let borde = dentro
    for (let i = 0; i < GRADAS; i++) {
      const y = z0 - GRADA * (i + 1), r = radio - AVANCE * i, pie = plano(r, y)
      o.pano(CONCRETO, pie, borde, C, true)
      if (i === GRADAS - 1) { o.tapa(CONCRETO, pie); break }
      // La nariz clara marca cada grada
      const nariz = plano(r - AVANCE + 0.34, y), canto = plano(r - AVANCE, y)
      o.banda(CONCRETO, pie, nariz); o.banda(GUARNICION, nariz, canto)
      borde = canto
    }
    // Escaleras hacia la entrada y hacia las láminas: un peldaño intermedio en cada grada
    for (const lado of [1, 2]) for (let i = 0; i < GRADAS; i++) {
      const h = hex(radio - AVANCE * i), a = h[lado], b = h[lado + 1], t = (u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = 1.7 / l
      const y = z0 - GRADA * (i + 1)
      o.bloque(GUARNICION, t(0.5 + w), t(0.5 - w), 0.5, y - 0.02, y + GRADA / 2)
    }
    // Muretes en abanico de la entrada
    for (const [a, b] of [[[1802, -1274.8], [1803.6, -1279.4]], [[1813.6, -1280.4], [1817.2, -1277.6]]] as [P, P][]) {
      const y = alturaPlana(this.relieve, a[0], a[1])
      o.bloque(GUARNICION, a, b, 0.35, y - 0.2, y + 0.72)
    }
  }

  private glorieta(o: Obra) {
    const arco = ([cx, cy]: P, r: number, a: number, b: number, sube: number) => { const n = Math.ceil((b - a) / 5); return Array.from({ length: n + 1 }, (_, i) => { const g = grados(a + (b - a) * i / n); return this.en(cx + r * Math.cos(g), cy + r * Math.sin(g), sube) }) }
    for (const [a, b] of MURETE) {
      const [f0, f1, d1, d0] = [[8.98, 0.1], [8.98, 0.6], [8.5, 0.6], [8.5, 0.1]].map(([r, y]) => arco(OBELISCO, r, a, b, y))
      o.pano(CANTERA, f0, f1, OBELISCO); o.pano(CANTERA, d0, d1, OBELISCO, true); o.banda(GUARNICION, f1, d1)
      for (const i of [0, f0.length - 1]) o.cara(CANTERA, f0[i], f1[i], d1[i], d0[i], i ? [Math.cos(grados(b + 90)), 0, -Math.sin(grados(b + 90))] : [Math.cos(grados(a - 90)), 0, -Math.sin(grados(a - 90))])
    }
    // Plataforma redonda del ancla
    const pie = arco(ANCLA, 3.3, 0, 360, 0.1), alto = arco(ANCLA, 3.3, 0, 360, 0.46)
    o.pano(CANTERA, pie, alto, ANCLA); o.tapa(CANTERA, alto)
    // Jardineras de la explanada
    for (const [x, y, r] of [[2226, -1378.4, 1.9], [2235.7, -1380, 1.1]]) {
      const c: P = [x, y], e = arco(c, r, 0, 360, 0.7), d = arco(c, r - 0.3, 0, 360, 0.7)
      o.pano(CONCRETO, arco(c, r, 0, 360, 0.1), e, c); o.banda(GUARNICION, e, d); o.pano(CONCRETO, arco(c, r - 0.3, 0, 360, 0.5), d, c, true); o.tapa(3, arco(c, r - 0.3, 0, 360, 0.58))
    }
  }

  /** Foro al aire libre: tres gradas largas que miran a la explanada. */
  private foro(o: Obra) {
    const a: P = [1985, -1320.4], b: P = [2004.5, -1323.2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l
    const y = Math.min(alturaPlana(this.relieve, ...a), alturaPlana(this.relieve, ...b))
    for (let i = 0; i < 3; i++) {
      const s = i * 0.95, t = 1 - i * 0.06, q = (p: P): P => [p[0] + nx * s, p[1] + ny * s]
      o.bloque(i % 2 ? CONCRETO : GUARNICION, q(a), q([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), 0.95, y - 0.6, y + 0.26 + (3 - i) * 0.4)
    }
  }

  private coloca(escena: THREE.Object3D) {
    const pon = (nodo: string, x: number, y: number, giro: number, sube = 0.2, ancho = 1) => {
      const base = [nodo, nodo + '_lejos'].map(n => {
        const o = escena.getObjectByName(n)
        if (!o) return null
        const g = new THREE.Group(), c = o.clone()
        c.position.set(0, 0, 0)
        g.add(c); g.position.set(...this.en(x, y, sube)); g.rotation.y = giro; g.scale.x = ancho
        g.traverse(p => {
          if (!(p instanceof THREE.Mesh)) return
          p.castShadow = p.receiveShadow = true
          const m = p.material as THREE.MeshStandardMaterial
          if (this.pinturas.has(m)) return
          // La luz de noche respeta el color por vértice; el espejo y el hierro casi no la devuelven
          m.emissive.setRGB(1, 0.76, 0.48).multiplyScalar(1 - m.metalness * 0.7); m.emissiveIntensity = this.noche.value * REFLECTOR
          m.onBeforeCompile = conLuzPropia
          this.pinturas.add(m)
        })
        g.visible = false
        this.grupo.add(g)
        return g
      })
      if (base[0]) this.piezas.push({ cerca: base[0], lejos: base[1], x, y, fin: MUEBLES.has(nodo) ? FIN_MUEBLE : FIN })
      else console.warn('Falta en bulevar.glb', nodo)
    }
    for (const [nodo, x, y, giro] of this.d.esculturas) pon(nodo, x, y, grados(giro), nodo === 'ancla' ? 0.46 : 0.2)
    for (const [x, y, tipo, a] of this.d.juegos) pon(tipo ? 'serpentina' : 'domo', x, y, a)
    // Agua quieta y turbia de la fuente de la Plaza Centenaria
    const f = this.d.esculturas.find(e => e[0] === 'fuente')
    if (f) {
      const agua = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2c3a30', roughness: 0.08 }))
      agua.position.set(...this.en(f[1], f[2], 0.8)); agua.rotation.y = grados(f[3]); agua.receiveShadow = true
      this.grupo.add(agua)
    }
    // Bolardos con cadena sobre el murete del obelisco
    for (const [a, b] of MURETE) {
      const n = Math.round((b - a) / 21), en = (i: number): P => { const g = grados(a + 2 + (b - a - 4) * i / n); return [OBELISCO[0] + 8.74 * Math.cos(g), OBELISCO[1] + 8.74 * Math.sin(g)] }
      for (let i = 0; i <= n; i++) {
        const [x, y] = en(i)
        pon('bolardo', x, y, Math.atan2(x - OBELISCO[0], -(y - OBELISCO[1])), 0.6)
        if (i === n) continue
        const [u, v] = en(i + 1), l = Math.hypot(u - x, v - y)
        pon('cadena_larga', (x + u) / 2, (y + v) / 2, Math.atan2(v - y, u - x), 0.6, (l - 0.42) / 2.7)
      }
    }
  }

  /** Pide los modelos al acercarse y cambia entre el completo y el ligero. */
  mira(camara: THREE.Vector3) {
    const x = camara.x, y = -camara.z, d = Math.hypot(x - Math.min(Math.max(x, 1340), 3320), y + 1430, camara.y - 80)
    this.grupo.visible = d < FIN + 200
    if (!this.pedido && d < 1200) {
      this.pedido = true
      leeModelo('./modelos/bulevar.glb').then(e => { this.coloca(e); this.mira(camara); this.cambio() }).catch(e => console.error('Sin las esculturas del bulevar', e))
    }
    for (const p of this.piezas) {
      const l = Math.hypot(x - p.x, y - p.y, camara.y - p.cerca.position.y)
      p.cerca.visible = l < p.fin && (l < CERCA || !p.lejos)
      if (p.lejos) p.lejos.visible = l < p.fin && l >= CERCA
    }
  }
  alumbra(v: number) {
    this.noche.value = v
    for (const m of this.pinturas) m.emissiveIntensity = v * REFLECTOR
  }
}
