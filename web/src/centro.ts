import { conTextura } from './textura'
import * as THREE from 'three'
import { troncos } from './arboles'
import { alturaPlana, AREA, azar, type Malla } from './datos'
import { materialFigura, Tropa, type Forma } from './figuras'
import { Gente, type Postura } from './gente'
import { BOSQUE } from './materiales'
import { BRILLO, bulto, type Bulto, Flota, TIPOS, type Tipo } from './vehiculos'
import { Trafico, type Auto, type DatosCentro, type Pose } from './trafico'

const paleta = (...c: string[]) => c.map(v => new THREE.Color(v))
const PINTURA = paleta('#f2f2f0', '#f2f2f0', '#c9ccce', '#8d9397', '#2b2d30', '#2b2d30', '#a8241f', '#24406e', '#5f2430', '#c8b79a', '#3f5c55', '#d9d6cc')
const RUTAS = paleta('#c4302b', '#e88a1f', '#2f62b0', '#3a8f4b', '#e8c22c', '#7a4a2c', '#8f8f8f', '#d86a94', '#7b2a42')
const ROPA = paleta('#f4f1ea', '#d9d5cc', '#2f3b52', '#a33a35', '#3f6f63', '#d2a23f', '#6a87ab', '#29282b', '#b7627b', '#8a5f42', '#7fa07a', '#e2c9b0')
const LONA = paleta('#a8433a', '#f0e9da', '#2f6b5a', '#c9a24a', '#3d5f8c')
const NADA = new THREE.Color('#fff')
/** Junto a la banqueta, de cada cien. */
const PARADOS: [Tipo, number][] = [['sedan', 27], ['compacto', 26], ['suv', 20], ['pickup', 11], ['vocho', 4], ['taxi', 3], ['van', 4], ['moto', 5]]

/** Reja cerrada del atrio de la Catedral, como la dibuja monumentos.ts: su línea y los pilares de las tres puertas. */
const REJA = [[-31, 10], [-31, 33], [31, 33], [31, 10]], PILARES = [-19.04, -13.36, -3.89, 3.89, 13.36, 19.04]
/** Lo que rodea cada forma a pie, en metros. Los faroles sobre un puente no cuentan. */
const GRUESO: Partial<Record<Forma, number>> = { farol: .2, luminaria: .28, semaforo: .14, banca: .6, mesa: 1.15, carrito: .8, globos: .3 }
/** Espacio que pide quien camina, y desde cuántos metros antes se empieza a hacer a un lado. */
const HOLGURA = .32, ANTES = 2.4

type Pieza = { x: number; y: number; giro: number; color: THREE.Color; semilla: number; esc: number; alto: number }

// Las mismas superficies se reutilizan al descargar y volver a visitar cada bloque.
const guarnicion = new THREE.MeshStandardMaterial({ color: '#cdbfb2', side: THREE.DoubleSide })
export function materialCalle(noche: { value: number }) {
  const mat = new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  mat.onBeforeCompile = s => {
    s.uniforms.noche = noche
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float capa;\nvarying float vCapa, vCanto;\nvarying vec2 vSuelo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCapa = capa; vCanto = abs(normal.y); vSuelo = abs(normal.y) > .5 ? position.xz : vec2(dot(position.xz, vec2(-normal.z, normal.x)), position.y);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float noche; varying float vCapa, vCanto; varying vec2 vSuelo;
      // Losas a hueso: tono propio y junta que se borra a lo lejos
      float losa(vec2 p, vec2 t, float junta, vec2 paso) {
        vec2 q = p / t; q.x += .5 * mod(floor(q.y), 2.);
        vec2 w = paso / t, f = fract(q), j = junta / t;
        float cerca = 1. - smoothstep(.15, .6, max(w.x, w.y));
        vec2 l = smoothstep(j, j + w + .01, f) * smoothstep(j, j + w + .01, 1. - f);
        return mix(1., (.85 + .3 * hashPiedra(floor(q))) * mix(.68, 1., l.x * l.y), cerca);
      }
      float losa(vec2 p, vec2 t, float junta) { return losa(p, t, junta, fwidth(p)); }
      ${BOSQUE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float veta = moteado(vSuelo);
      vec4 desgaste = texture2D(granoUrbano, vSuelo / 45.);
      vec3 k;
      if (vCapa < .5) {
        k = vec3(.116, .119, .124) * ( .93 + .16 * desgaste.a + .29 * veta);
        k *= 1. - .065 * smoothstep(.58, .62, desgaste.b + desgaste.g * .17);
      } else if (vCapa < 1.5) k = vec3(.47, .407, .36) * losa(vSuelo, vec2(1.1, .75), .012);
      else if (vCapa < 2.5) {
        vec2 plaza = mat2(.997, -.077, .077, .997) * vSuelo;
        vec2 orla = abs(fract(plaza / 5.4) - .5);
        float borde = 1. - smoothstep(.012, .024 + fwidth(plaza.x) * .1, min(orla.x, orla.y));
        k = mix(vec3(.50,.395,.34), vec3(.36,.265,.22), borde) * losa(plaza, vec2(.9, .6), .009);
      } else if (vCapa < 3.5) {
        k = mix(vec3(.067,.138,.038), vec3(.21,.256,.07), desgaste.b);
        k = mix(k, mix(vec3(.33,.245,.15), vec3(.235,.205,.09), desgaste.g), smoothstep(-1., 4., bosque(vSuelo)) * smoothstep(.75, .45, desgaste.b * .6 + desgaste.a * .4) * .9);
        k *= .8 + .35 * desgaste.a + veta;
      } else if (vCapa < 4.5) k = vec3(.58, .53, .47);
      else if (vCapa < 7.5) {
        k = vCapa < 5.5 ? vec3(.74,.72,.67) : vec3(.83,.49,.045);
        k *= 1. - .53 * smoothstep(.12,.37,veta + desgaste.g * .13);
      } else if (vCapa < 8.5) k = vec3(.038,.245,.17) * (.86 + .26 * desgaste.g);
      else if (vCapa < 9.5) k = vec3(.48,.30,.19) * losa(vSuelo, vec2(.48, .24), .006);
      else if (vCapa < 10.5) {
        // Calzada de San Diego: losas gastadas en hiladas que cruzan el andador
        vec2 q = mat2(.4205, .9073, -.9073, .4205) * vSuelo;
        vec2 paso = fwidth(q); // antes de recorrer cada hilada, para que la junta no se rompa
        float hilera = floor(q.y / .5);
        q.x = q.x * (.75 + .6 * hashPiedra(vec2(hilera, 3.))) + 5. * hashPiedra(vec2(hilera, 9.)) - .46 * mod(hilera, 2.);
        k = mix(vec3(.53,.40,.315), vec3(.40,.325,.27), desgaste.b) * mix(1., losa(q, vec2(.92, .5), .013, paso), .8);
        k *= 1. - .3 * smoothstep(.12, .36, veta + desgaste.g * .1);
      } else if (vCapa > 12.5) {
        // Cantera rosa de las glorietas del bulevar
        k = mix(vec3(.52,.365,.315), vec3(.41,.285,.25), desgaste.b) * losa(vSuelo, vec2(1.05, .62), .012);
        k *= 1. - .25 * smoothstep(.12, .36, veta + desgaste.g * .1);
      } else if (vCapa > 11.5) {
        // Concreto permeable del parque lineal, en tableros con junta cortada
        k = mix(vec3(.415,.395,.355), vec3(.335,.315,.28), desgaste.b) * mix(1., losa(mat2(.985, .174, -.174, .985) * vSuelo, vec2(2.4, 1.9), .012), .6);
        k *= 1. - .22 * smoothstep(.1, .34, veta + desgaste.g * .12);
      } else {
        // Empedrado de bola con tierra entre las piedras
        vec2 q = vSuelo / .24, c0 = floor(q); float d1 = 9., tono = 0.;
        for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
          vec2 v = c0 + vec2(i, j), c = v + .2 + .6 * vec2(hashPiedra(v), hashPiedra(v + 7.7));
          float d = length(q - c); if (d < d1) { d1 = d; tono = hashPiedra(v + 3.1); }
        }
        float cerca = 1. - smoothstep(.25, .9, max(fwidth(q.x), fwidth(q.y)));
        k = mix(vec3(.2,.165,.13), mix(vec3(.17,.125,.085), vec3(.3,.265,.235) * (.7 + .5 * tono), smoothstep(.62, .42, d1)), cerca);
        k = mix(k, vec3(.15,.15,.07), .45 * smoothstep(.55, .75, desgaste.b));
      }
      k *= 1. + .64 * veta;
      // Arroyo, losas de banqueta y plaza, prado, guarnición, pintura sobre asfalto y cantera gastada
      float capa = vCapa < .5 || vCapa > 4.5 && vCapa < 8.5 ? 0. : vCapa < 1.5 || vCapa > 3.5 && vCapa < 4.5 ? 1. : vCapa > 2.5 && vCapa < 3.5 ? 3. : vCapa > 12.5 ? 6. : vCapa > 11.5 ? 1. : vCapa > 10.5 ? 2. : 6.;
      Real r = real(capa, vSuelo, 2.6);
      k *= mix(vec3(1.), capa < .5 ? agrietado(r, vSuelo) : r.tono, .85);
      rugosidad = capa < .5 ? .55 + .45 * r.rugosidad : capa > 1.5 && capa < 5. ? .97 : .4 + .6 * r.rugosidad;
      grano = r.grano * (capa < .5 ? .55 : capa < 1.5 ? 1.6 : .9);
      diffuseColor.rgb = k;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .3) * noche * (.45 + .55 * vCanto) * (vCapa > 9.5 && vCapa < 11.5 ? .62 : vCapa > 11.5 ? .34 : .22);')
    conTextura(s)
  }
  return mat
}

/** Malla de calles que hacen centro.py y avenidas.py: arroyo, banqueta, plaza, prado, guarnición y pintura. */
export function superficie(bin: ArrayBuffer, [ox, oy]: [number, number], e: number, suelo: (x: number, y: number) => number, mat: THREE.MeshStandardMaterial) {
  const grupo = new THREE.Group()
  const [nT, nB] = new Uint32Array(bin, 0, 2), trozos = new Uint32Array(bin, 8, nT * 2)
  let ti = 0, tv = 0
  for (let k = 0; k < nT; k++) { tv += trozos[k * 2]; ti += trozos[k * 2 + 1] }
  const base = 8 + nT * 8, indices = new Uint32Array(bin, base, ti), vert = new Uint16Array(bin, base + ti * 4, tv * 3), borde = new Uint16Array(bin, base + ti * 4 + tv * 6, nB * 4)
  const SUBE = [0.05, 0.2, 0.2, 0.19, 0.21, 0.065, 0.065, 0.21, 0.06, 0.2, 0.2, 0.19, 0.2, 0.2]
  let i0 = 0, v0 = 0
  for (let k = 0; k < nT; k++) {
    const nv = trozos[k * 2], ni = trozos[k * 2 + 1], pos = new Float32Array(nv * 3), capa = new Float32Array(nv), nor = new Int8Array(nv * 4)
    for (let i = 0; i < nv; i++) {
      const x = vert[(v0 + i) * 3] / e + ox, y = vert[(v0 + i) * 3 + 1] / e + oy, c = vert[(v0 + i) * 3 + 2]
      pos[i * 3] = x; pos[i * 3 + 1] = suelo(x, y) + SUBE[c]; pos[i * 3 + 2] = -y
      capa[i] = c; nor[i * 4 + 1] = 127
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
    g.setAttribute('capa', new THREE.BufferAttribute(capa, 1))
    g.setIndex(new THREE.BufferAttribute(indices.slice(i0, i0 + ni), 1))
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = true
    grupo.add(m)
    i0 += ni; v0 += nv
  }
  // Cara vertical de la guarnición
  const pos = new Float32Array(nB * 18)
  for (let i = 0; i < nB; i++) {
    const [a, b, c, d] = [0, 1, 2, 3].map(k => borde[i * 4 + k] / e), za = suelo(a + ox, b + oy), zb = suelo(c + ox, d + oy)
    const A = [a + ox, za + 0.03, -b - oy], B = [c + ox, zb + 0.03, -d - oy], C = [c + ox, zb + 0.21, -d - oy], D = [a + ox, za + 0.21, -b - oy]
    pos.set([...A, ...B, ...C, ...A, ...C, ...D], i * 18)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.computeVertexNormals()
  grupo.add(new THREE.Mesh(g, guarnicion))
  return grupo
}

/** Mancha de luz que se desvanece hacia la orilla. */
export function disco() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!, d = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  d.addColorStop(0, '#ffff'); d.addColorStop(0.45, '#fff9'); d.addColorStop(1, '#fff0')
  g.fillStyle = d
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/** Mobiliario, autos y gente de una zona. El centro trae además sus calles en `bin`; las avenidas las dibuja avenidas.ts. */
export class Centro {
  grupo = new THREE.Group()
  noche = { value: 0 }
  readonly pavimento = materialCalle(this.noche)
  private material = materialFigura(this.noche)
  private fijas = new Map<Forma, { piezas: Pieza[]; tropa: Tropa }>()
  private autos: Flota; private gente: Gente; private quieta: (Pieza & { postura: Postura; /** de pie en la plaza, sin banca ni puesto */ suelto: boolean })[] = []
  private parados: [tipo: number, x: number, y: number, giro: number, color: THREE.Color, semilla: number][] = []; private quietos: Flota
  private haces: THREE.InstancedMesh; private charcos: THREE.InstancedMesh; private focos: THREE.InstancedMesh
  private trafico: Trafico
  private fx = 1e9; private fy = 0
  private radio: number
  private celdas: Set<number>
  /** Troncos, postes y muebles alrededor del punto mirado, en celdas de 4 m. */
  private estorbos = new Map<number, [x: number, y: number, r: number][]>(); private firma = ''

  constructor(private relieve: Malla, private d: DatosCentro, bin: ArrayBuffer | null, op: { movil: boolean; rapidez?: number; gente?: number }) {
    this.celdas = new Set(d.celdas)
    this.radio = op.movil ? 260 : 460
    const nAutos = op.movil ? 90 : 260, nGente = (op.movil ? 260 : 900) * (op.gente ?? 1), r = azar(1828)
    // Los recorridos de las plazas que cruzaban la reja se quitan
    const p = d.puntos.slice(), cruza = (a: number, b: number) => REJA.some(([x1, y1], i) => {
      if (!i) return false
      const [x0, y0] = REJA[i - 1], lado = (x: number, y: number, u: number, v: number, s: number, t: number) => (u - x) * (t - y) - (v - y) * (s - x), A = [p[a * 2] / 10, p[a * 2 + 1] / 10] as const, B = [p[b * 2] / 10, p[b * 2 + 1] / 10] as const
      return lado(x0, y0, x1, y1, ...A) * lado(x0, y0, x1, y1, ...B) < 0 && lado(...A, ...B, x0, y0) * lado(...A, ...B, x1, y1) < 0
    })
    for (let k = 2; k < p.length; k++) p[k] += p[k - 2]
    if (bin) d = this.d = { ...d, pasos: d.pasos.flatMap((a, i) => i % 2 || cruza(a, d.pasos[i + 1]) ? [] : [a, d.pasos[i + 1]]) }
    this.trafico = new Trafico(d, this.radio * 1.25, nAutos, nGente, r, op.rapidez)
    if (bin) this.grupo.add(superficie(bin, d.origen, d.escala, (x, y) => this.suelo(x, y), this.pavimento))
    const relevo: [number, number] = op.movil ? [14, 60] : [36, 120]
    this.autos = new Flota(this.noche, Object.fromEntries(TIPOS.map((t, i) => [t, this.trafico.autos.filter(a => a.tipo === i).length])), false, relevo)
    this.mobiliario(r)
    this.gente = new Gente(this.noche, nGente + Math.min(700, this.quieta.length))
    this.quietos = new Flota(this.noche, Object.fromEntries(TIPOS.map((t, i) => [t, Math.min(900, this.parados.filter(p => p[0] === i).length)])), true, relevo)
    const plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), luz = disco()
    const capa = (color: string, opacity: number, n: number) => {
      const m = new THREE.InstancedMesh(plano, new THREE.MeshBasicMaterial({ map: luz, color, opacity, ...BRILLO, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n)
      m.frustumCulled = false
      m.renderOrder = .5
      this.grupo.add(m)
      return m
    }
    this.haces = capa('#ffe2ad', 0.55, nAutos)
    this.charcos = capa('#ffad55', 0.5, 900)
    this.focos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial(), d.semaforos.length * 3 || 1)
    this.focos.frustumCulled = false
    d.semaforos.forEach(([x, y, a], i) => {
      const z = this.suelo(x, y) + 0.2, c = Math.cos(a), s = Math.sin(a)
      for (let k = 0; k < 3; k++) this.focos.setMatrixAt(i * 3 + k, new THREE.Matrix4().makeTranslation(x - c * 0.16, z + 3.6 - k * 0.3, -(y - s * 0.16)))
    })
    this.grupo.add(this.focos, this.autos.grupo, this.quietos.grupo, this.gente.grupo, ...[...this.fijas.values()].map(f => f.tropa.grupo))
  }

  private suelo(x: number, y: number) { return alturaPlana(this.relieve, x, y) }

  /** Zona donde hay algo que animar o dibujar. */
  dentro(x: number, y: number, margen = 0) {
    if (this.celdas.size) {
      const m = Math.ceil(margen / 200), i = Math.floor((x - AREA.west) / 200), j = Math.floor((y - AREA.south) / 200)
      for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) if (this.celdas.has((i + a) * 100 + j + b)) return true
      return false
    }
    const [ox, oy] = this.d.origen
    return x > ox - margen && x < 1700 + margen && y > oy - margen && y < 750 + margen
  }

  /** Vuelve a anotar qué estorba el paso. Los árboles llegan con cada bloque, así que se revisa en cada cuadro si cambió algo. */
  private anota() {
    const firma = `${troncos.firma()} ${this.fx} ${this.fy}`, R = this.radio * 1.3
    if (firma === this.firma || this.fx > 1e8) return false
    this.firma = firma
    this.estorbos.clear()
    const pon = (x: number, y: number, r: number) => {
      const a = r + HOLGURA + 1
      for (let i = Math.floor((x - a) / 4); i <= (x + a) / 4; i++) for (let j = Math.floor((y - a) / 4); j <= (y + a) / 4; j++) { const k = i * 1e5 + j, l = this.estorbos.get(k); l ? l.push([x, y, r]) : this.estorbos.set(k, [[x, y, r]]) }
    }
    for (const [x, z, r] of troncos.cerca(this.fx, -this.fy, R)) pon(x, -z, r)
    for (const [forma, { piezas }] of this.fijas) { const r = GRUESO[forma]; if (r) for (const p of piezas) if (p.alto < .31 && Math.hypot(p.x - this.fx, p.y - this.fy) < R) pon(p.x, p.y, r) }
    for (const [x, y] of this.d.estatuas) pon(x, y, 1.5)
    // La banca y los postes de una parada, a lo largo de su respaldo
    for (const [x, y, a] of this.d.paradas) for (const s of [-1.6, -.8, 0, .8, 1.6]) pon(x - Math.cos(a) * .45 - Math.sin(a) * s, y - Math.sin(a) * .45 + Math.cos(a) * s, .3)
    if (Math.hypot(this.fx, this.fy - 33) < R) {
      REJA.forEach(([x1, y1], i) => { if (i) { const [x0, y0] = REJA[i - 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / .5); for (let k = 0; k <= n; k++) pon(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, .4) } })
      for (const x of PILARES) pon(x, 33, 1)
    }
    return true
  }
  private choca(x: number, y: number, margen: number) { return !!this.estorbos.get(Math.floor(x / 4) * 1e5 + Math.floor(y / 4))?.some(([a, b, r]) => Math.hypot(a - x, b - y) < r + margen) }
  /** Cuántos metros a la izquierda de su camino va alguien para rodear lo que tiene cerca. Depende solo del lugar, así no hay que recordarlo. */
  private rodea(x: number, y: number, ux: number, uy: number, cabeIzq: number, cabeDer: number) {
    let izq = 0, der = 0
    const vistos = new Set<unknown>(), junto: Bulto[][] = [-ANTES, 0, ANTES].map(a => this.estorbos.get(Math.floor((x + ux * a) / 4) * 1e5 + Math.floor((y + uy * a) / 4)) ?? [])
    if (this.trafico.intruso) junto.push(this.trafico.intruso.cuerpo)
    for (const l of junto) for (const o of l) {
      if (vistos.has(o)) continue
      vistos.add(o)
      const dx = o[0] - x, dy = o[1] - y, l = dy * ux - dx * uy, R = o[2] + HOLGURA, largo = R + ANTES - .5
      if (Math.abs(l) >= R) continue
      const k = 1 - THREE.MathUtils.smoothstep(Math.abs(dx * ux + dy * uy), R * .6, largo), a = Math.abs(l)
      // Por el lado más corto, salvo que ahí no quepa y por el otro sí
      let porDer = l > 0
      if (R - a > (porDer ? cabeDer : cabeIzq) && R + a <= (porDer ? cabeIzq : cabeDer)) porDer = !porDer
      const m = (porDer === l > 0 ? R - a : R + a) * k
      if (porDer) der = Math.max(der, m); else izq = Math.max(izq, m)
    }
    return Math.min(cabeIzq, Math.max(-cabeDer, izq - der))
  }

  private mobiliario(r: () => number) {
    const d = this.d, de = <T>(l: T[]) => l[Math.floor(r() * l.length)]
    const pon = (forma: Forma, x: number, y: number, giro = 0, color = NADA, esc = 1, alto = 0.2) => {
      if (!this.fijas.has(forma)) this.fijas.set(forma, { piezas: [], tropa: null as never })
      this.fijas.get(forma)!.piezas.push({ x, y, giro, color, semilla: r(), esc, alto })
    }
    const persona = (postura: Postura, x: number, y: number, giro: number, esc = 1, suelto = false) => this.quieta.push({ postura, suelto, x, y, giro, color: de(ROPA), semilla: r(), esc, alto: 0.2 })
    // Los datos traen faroles y bancas pegados a los pedestales
    const junto = (x: number, y: number, r: number) => d.estatuas.some(([u, v]) => Math.hypot(x - u, y - v) < r)
    for (const [x, y, a] of d.faroles) if (!junto(x, y, 2.3)) pon('farol', x, y, a)
    for (const [x, y, a, h] of d.luminarias ?? []) pon('luminaria', x, y, a, NADA, 1, h ? h + 0.3 : 0.1)
    for (const [x, y, a] of d.bancas) {
      if (d.fuentes.some(([u, v]) => Math.hypot(x - u, y - v) < 3.6) || junto(x, y, 2.6)) continue
      pon('banca', x, y, a)
      for (const s of [-0.45, 0.4]) if (r() < 0.3) persona(r() < 0.5 ? 'sentado' : 'sentada', x - Math.sin(a) * s, y + Math.cos(a) * s, a)
    }
    // Gente en las bancas corridas de la Calzada de San Diego, sola o en grupos
    for (const [x0, y0, x1, y1] of d.paseo?.bancas ?? []) {
      const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l, a = Math.atan2(-ux, uy)
      for (let s = 1.5 + r() * 4; s < l - 1.5; s += 3 + r() * 13) for (let n = 1 + Math.floor(r() * 2.7); n > 0 && s < l - 1; n--, s += 0.62 + r() * 0.2)
        persona(r() < 0.5 ? 'sentado' : 'sentada', x0 + ux * s - uy * 0.33, y0 + uy * s + ux * 0.33, a + (r() - 0.5) * 0.3)
    }
    for (const [x, y, a] of d.mesas) {
      pon('mesa', x, y, a, de(LONA))
      for (const s of [-1, 1]) if (r() < 0.7) persona(r() < 0.5 ? 'sentado' : 'sentada', x + Math.cos(a) * s * 0.85, y + Math.sin(a) * s * 0.85, a + (s > 0 ? Math.PI : 0))
    }
    for (const [x, y, a] of d.semaforos) pon('semaforo', x, y, a)
    for (const [x, y, a] of d.paradas) pon('parada', x, y, a)
    if (d.kiosco) pon('kiosco', ...d.kiosco)
    for (const [x, y, a] of d.estacionados) {
      let t = r() * 100, i = 0
      while (i < PARADOS.length - 1 && t >= PARADOS[i][1]) t -= PARADOS[i++][1]
      const giro = a + (r() - 0.5) * 0.05, color = de(PINTURA)
      this.parados.push([TIPOS.indexOf(PARADOS[i][0]), x, y, giro, color, r()])
    }
    // Corrillos, vendedores y globeros en plazas
    const p = d.puntos, puntos: number[][] = []
    let px = 0, py = 0
    for (let k = 0; k < p.length; k += 2) puntos.push([(px += p[k]) / 10, (py += p[k + 1]) / 10])
    for (const [x, y] of puntos) {
      const t = r(), cerca = Math.hypot(x, y) < 520
      if (t < (cerca ? 0.07 : d.celdas ? 0.16 : 0.03)) {
        const n = 2 + Math.floor(r() * 3), a0 = r() * 6, ancho = 0.58 + n * 0.07
        for (let k = 0; k < n; k++) {
          const a = a0 + k / n * Math.PI * 2
          persona(r() < 0.5 ? 'hombre' : 'mujer', x + Math.cos(a) * ancho, y + Math.sin(a) * ancho, a + Math.PI, 0.96 + r() * 0.1, true)
        }
      } else if (t < (cerca ? 0.088 : 0.036)) {
        const a = r() * 6.28
        pon('carrito', x, y, a, de(LONA))
        persona('hombre', x - Math.sin(a) * 0.9, y + Math.cos(a) * 0.9, a - Math.PI / 2)
      } else if (t < (cerca ? 0.096 : 0.038)) {
        pon('globos', x, y); persona('hombre', x, y, 0)
      }
    }
    for (const [forma, f] of this.fijas) f.tropa = new Tropa(forma, this.material, Math.min(f.piezas.length, 900), true)
  }

  /** Escoge lo fijo alrededor del punto mirado. Devuelve si cambió, para renovar sombras. */
  enfoca(x: number, y: number) {
    const lejos = Math.hypot(x - this.fx, y - this.fy) >= 60
    if (lejos) { this.fx = x; this.fy = y }
    if (!this.anota() && !lejos) return false
    return this.coloca(x, y)
  }
  private coloca(x: number, y: number) {
    const alcance: Partial<Record<Forma, number>> = { farol: 1.3, luminaria: 2, kiosco: 9, semaforo: 1.5 }
    const m = new THREE.Matrix4(), focos: [number, number, number, number][] = []
    let charcos = 0
    for (const [forma, { piezas, tropa }] of this.fijas) {
      const tope = this.radio * (alcance[forma] ?? 1)
      tropa.limpia()
      for (const p of piezas) {
        if (Math.abs(p.x - x) > tope || Math.abs(p.y - y) > tope || Math.hypot(p.x - x, p.y - y) > tope) continue
        const z = this.suelo(p.x, p.y) + p.alto
        tropa.pon(p.x, z, -p.y, p.giro, 0, p.esc, p.color)
        if ((forma === 'farol' || forma === 'luminaria') && charcos < 900) {
          // Acostado sobre la pendiente, o la ladera se come medio círculo
          const w = forma === 'farol' ? 11 : 24, e = w / 3, puente = p.alto > 0.31, sube = (a: number, b: number) => puente ? 0 : (this.suelo(p.x + a, p.y + b) - this.suelo(p.x - a, p.y - b)) / (2 * e) * w
          focos.push([p.x, z + (forma === 'farol' ? 3.5 : 8), -p.y, w * .62])
          this.charcos.setMatrixAt(charcos++, m.set(w, 0, 0, p.x, sube(e, 0), 1, sube(0, -e), z + (puente ? 0.6 : 0.05), 0, 0, w, -p.y, 0, 0, 0, 1))
        }
      }
      tropa.sube()
    }
    this.gente.alumbran(focos)
    this.gente.limpia(true)
    for (const p of this.quieta) if (Math.hypot(p.x - x, p.y - y) < this.radio && !(p.suelto && this.choca(p.x, p.y, .15))) this.gente.pon(p.postura, p.x, this.suelo(p.x, p.y) + p.alto, -p.y, p.giro, p.esc, p.color, p.semilla)
    this.gente.fija()
    this.quietos.limpia()
    for (const [tipo, px, py, giro, color, semilla] of this.parados) if (Math.hypot(px - x, py - y) < this.radio) {
      const c = Math.cos(giro), s = Math.sin(giro), sube = (ux: number, uy: number) => Math.atan((this.suelo(px + ux, py + uy) - this.suelo(px - ux, py - uy)) / 2)
      this.quietos.pon(tipo, px, this.suelo(px, py) + 0.05, -py, giro, sube(c, s), sube(s, -c), color, semilla)
    }
    this.quietos.sube()
    this.charcos.count = charcos
    this.charcos.instanceMatrix.needsUpdate = true
    this.trafico.enfoca(x, y)
    this.dibuja()
    return true
  }

  /** Acerca o aleja el detalle de vehículos y gente según la cámara. */
  mira(ojo: THREE.Vector3, camara: THREE.Camera) { this.autos.mira(ojo, camara); this.quietos.mira(ojo, camara); this.gente.mira(ojo, camara) }

  paso(dt: number) {
    this.trafico.paso(Math.min(dt, 0.1))
    this.gente.paso(Math.min(dt, 0.1))
    this.dibuja()
  }

  private a = {} as Pose; private b = {} as Pose; private m = new THREE.Matrix4()
  private dibuja() {
    const t = this.trafico, m = this.m
    let haces = 0
    this.autos.limpia()
    this.gente.limpia()
    for (const a of t.autos) {
      if (a.s < -900) continue
      const [x, y, giro, cab, z, viraje] = this.asiento(a), esp = a.tipo > 2 && a.tipo < 5, color = esp ? RUTAS[Math.floor(a.color * RUTAS.length)] : PINTURA[Math.floor(a.color * PINTURA.length)]
      const s = Math.sin(giro) * .8, c = Math.cos(giro) * .8, lado = Math.atan((this.suelo(x + s, y - c) - this.suelo(x - s, y + c)) / 1.6)
      if (!this.autos.pon(a.tipo, x, z, -y, giro, cab, lado, color, a.color, true, a.rodado, viraje)) continue
      const f = a.largo / 2 + 4.5
      // El haz se acuesta sobre el suelo que alumbra; en un puente, sigue al auto
      const ux = Math.cos(giro), uy = Math.sin(giro), hx = x + ux * f, hy = y + uy * f, alto = this.suelo(hx, hy), enSuelo = Math.abs(z - this.suelo(x, y)) < 0.4
      const sube = (a: number, b: number) => (this.suelo(hx + a * 2, hy + b * 2) - this.suelo(hx - a * 2, hy - b * 2)) / 4
      m.set(ux * 10, 0, uy * 4.4, hx, (enSuelo ? sube(ux, uy) : Math.tan(cab)) * 10, 1, (enSuelo ? sube(uy, -ux) : 0) * 4.4, enSuelo ? alto + 0.11 : z + 0.06 + Math.tan(cab) * f, -uy * 10, 0, ux * 4.4, -hy, 0, 0, 0, 1)
      this.haces.setMatrixAt(haces++, m)
    }
    for (const g of t.gente) {
      const ux = Math.cos(g.rumbo), uy = Math.sin(g.rumbo), lado = this.rodea(g.x, g.y, ux, uy, g.izq, g.der), x = g.x - uy * lado, y = g.y + ux * lado
      // Se encara hacia donde va a dar el siguiente paso
      const vira = g.anda > .5 ? Math.atan((this.rodea(g.x + ux * .25, g.y + uy * .25, ux, uy, g.izq, g.der) - lado) * 4) : 0
      this.gente.pon(g.mujer ? 'mujer' : 'hombre', x, this.suelo(x, y) + g.altura, -y, g.rumbo + vira, g.alto, ROPA[Math.floor(g.color * ROPA.length)], g.semilla, g.fase, g.anda)
    }
    this.autos.sube()
    this.gente.sube()
    this.haces.count = haces
    this.haces.instanceMatrix.needsUpdate = true
    const APAGADO = [0x3a0f0d, 0x3a2c0a, 0x0b2c16], LUZ = [0xff2a1c, 0xffb01c, 0x25e070], c = new THREE.Color()
    this.d.semaforos.forEach(([, , , calle, extremo], i) => {
      const nodo = this.d.calles[calle][extremo ? 1 : 0], v = t.verde(nodo, t.ejeDe(nodo, calle)), on = v.pasa ? 2 : v.ambar ? 1 : 0
      for (let k = 0; k < 3; k++) this.focos.setColorAt(i * 3 + k, c.set(k === on ? LUZ[k] : APAGADO[k]))
    })
    if (this.focos.instanceColor) this.focos.instanceColor.needsUpdate = true
  }
  alumbra(v: number) { this.noche.value = v; this.haces.visible = this.charcos.visible = v > 0.3 }
  private asiento(a: Auto): [x: number, y: number, giro: number, cabeceo: number, z: number, viraje: number] {
    const p = this.trafico.pose(a, a.largo * 0.15, this.a), q = this.trafico.pose(a, a.largo * 0.85, this.b)
    const zp = this.suelo(p.x, p.y) + p.h, zq = this.suelo(q.x, q.y) + q.h, l = Math.hypot(p.x - q.x, p.y - q.y) || 1
    const giro = Math.atan2(p.y - q.y, p.x - q.x), ux = (p.x - q.x) / l, uy = (p.y - q.y) / l
    return [(p.x + q.x) / 2, (p.y + q.y) / 2, giro, Math.atan2(zp - zq, l), (zp + zq) / 2 + 0.05, Math.max(-.6, Math.min(.6, Math.asin(ux * p.uy - uy * p.ux) * 1.6))]
  }
  /** Quien anda a pie o en auto entre ellos. */
  set intruso(v: Trafico['intruso']) { this.trafico.intruso = v }
  lugares(x: number, y: number, radio: number) { return this.trafico.lugares(x, y, radio) }
  /** Con qué se topa quien anda por aquí, en círculos de x, y y radio. Lo quieto: postes, bancas, troncos y autos estacionados. */
  quieto(x: number, y: number, radio: number) {
    const o = new Set<Bulto>(), cerca = (a: number, b: number) => Math.hypot(a - x, b - y) < radio
    for (let i = Math.floor((x - radio) / 4); i <= (x + radio) / 4; i++) for (let j = Math.floor((y - radio) / 4); j <= (y + radio) / 4; j++) for (const e of this.estorbos.get(i * 1e5 + j) ?? []) o.add(e)
    for (const [tipo, a, b, giro] of this.parados) if (cerca(a, b)) for (const c of bulto(tipo, a, b, giro)) o.add(c)
    const k = this.d.kiosco
    if (k && cerca(...k)) o.add([...k, 4.9])
    return [...o]
  }
  /** Lo que se mueve a esa altura: autos y, si se pide, gente. */
  enMarcha(x: number, y: number, z: number, radio: number, gente: boolean) {
    const o: Bulto[] = []
    for (const a of this.trafico.autos) if (a.s > -900 && Math.hypot(a.carril.cx - x, a.carril.cy - y) < a.carril.l.largo + radio) { const [u, v, giro, , h] = this.asiento(a); if (Math.hypot(u - x, v - y) < radio && Math.abs(h - z) < 2.5) o.push(...bulto(a.tipo, u, v, giro)) }
    if (gente) for (const g of this.trafico.gente) if (Math.hypot(g.x - x, g.y - y) < radio && Math.abs(this.suelo(g.x, g.y) - z) < 2) o.push([g.x, g.y, .25])
    return o
  }
  get cuentas() { return { autos: this.trafico.autos.filter(a => a.s > -900), gente: this.trafico.gente } }
}
