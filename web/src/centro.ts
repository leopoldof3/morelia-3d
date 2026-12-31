import { conTextura } from './textura'
import * as THREE from 'three'
import { alturaPlana, AREA, azar, type Malla } from './datos'
import { materialFigura, Tropa, type Forma } from './figuras'
import { BOSQUE } from './materiales'
import { Trafico, type Auto, type DatosCentro, type Pose } from './trafico'

const paleta = (...c: string[]) => c.map(v => new THREE.Color(v))
const PINTURA = paleta('#f2f2f0', '#f2f2f0', '#c9ccce', '#8d9397', '#2b2d30', '#2b2d30', '#a8241f', '#24406e', '#5f2430', '#c8b79a', '#3f5c55', '#d9d6cc')
const RUTAS = paleta('#c4302b', '#e88a1f', '#2f62b0', '#3a8f4b', '#e8c22c', '#7a4a2c', '#8f8f8f', '#d86a94', '#7b2a42')
const ROPA = paleta('#f4f1ea', '#d9d5cc', '#2f3b52', '#a33a35', '#3f6f63', '#d2a23f', '#6a87ab', '#29282b', '#b7627b', '#8a5f42', '#7fa07a', '#e2c9b0')
const LONA = paleta('#a8433a', '#f0e9da', '#2f6b5a', '#c9a24a', '#3d5f8c')
const NADA = new THREE.Color('#fff')
const TIPOS: Forma[] = ['sedan', 'compacto', 'pickup', 'combi', 'camion', 'moto']

type Pieza = { forma: Forma; x: number; y: number; giro: number; color: THREE.Color; semilla: number; esc: number; alto: number }

// Las mismas superficies se reutilizan al descargar y volver a visitar cada bloque.
const guarnicion = new THREE.MeshStandardMaterial({ color: '#cdbfb2', side: THREE.DoubleSide })
export function materialCalle(noche: { value: number }) {
  const mat = new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  mat.onBeforeCompile = s => {
    s.uniforms.noche = noche
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float capa;\nvarying float vCapa;\nvarying vec2 vSuelo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCapa = capa; vSuelo = abs(normal.y) > .5 ? position.xz : vec2(dot(position.xz, vec2(-normal.z, normal.x)), position.y);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float noche; varying float vCapa; varying vec2 vSuelo;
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
      float capa = vCapa < .5 || vCapa > 4.5 && vCapa < 8.5 ? 0. : vCapa < 1.5 || vCapa > 3.5 && vCapa < 4.5 ? 1. : vCapa > 2.5 && vCapa < 3.5 ? 3. : vCapa > 10.5 ? 2. : 6.;
      Real r = real(capa, vSuelo, 2.6);
      k *= mix(vec3(1.), capa < .5 ? agrietado(r, vSuelo) : r.tono, .85);
      rugosidad = capa < .5 ? .55 + .45 * r.rugosidad : capa > 1.5 && capa < 5. ? .97 : .4 + .6 * r.rugosidad;
      grano = r.grano * (capa < .5 ? .55 : capa < 1.5 ? 1.6 : .9);
      diffuseColor.rgb = k;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .3) * noche * (vCapa > 9.5 ? .62 : .22);')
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
  const SUBE = [0.05, 0.2, 0.2, 0.19, 0.21, 0.065, 0.065, 0.21, 0.06, 0.2, 0.2, 0.19]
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

/** Mobiliario, autos y gente de una zona. El centro trae además sus calles en `bin`; las avenidas las dibuja avenidas.ts. */
export class Centro {
  grupo = new THREE.Group()
  noche = { value: 0 }
  readonly pavimento = materialCalle(this.noche)
  private material = materialFigura(this.noche)
  private fijas = new Map<Forma, { piezas: Pieza[]; tropa: Tropa }>()
  private autos: Tropa[]; private gente: Tropa[]
  private sombras: THREE.InstancedMesh; private haces: THREE.InstancedMesh; private charcos: THREE.InstancedMesh; private focos: THREE.InstancedMesh
  private trafico: Trafico
  private fx = 1e9; private fy = 0
  private radio: number
  private celdas: Set<number>

  constructor(private relieve: Malla, private d: DatosCentro, bin: ArrayBuffer | null, op: { movil: boolean; rapidez?: number; gente?: number }) {
    this.celdas = new Set(d.celdas)
    this.radio = op.movil ? 260 : 460
    const nAutos = op.movil ? 90 : 260, nGente = (op.movil ? 260 : 900) * (op.gente ?? 1), r = azar(1828)
    this.trafico = new Trafico(d, this.radio * 1.25, nAutos, nGente, r, op.rapidez)
    if (bin) this.grupo.add(superficie(bin, d.origen, d.escala, (x, y) => this.suelo(x, y), this.pavimento))
    this.autos = TIPOS.map(f => new Tropa(f, this.material, nAutos, false, op.movil ? 40 : 90))
    this.gente = (['hombre', 'mujer'] as Forma[]).map(f => new Tropa(f, this.material, nGente, false))
    this.mobiliario(r, op.movil)
    const disco = this.disco()
    const plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const capa = (color: string, opacity: number, suma: boolean, n: number, orden: number) => {
      const m = new THREE.InstancedMesh(plano, new THREE.MeshBasicMaterial({ map: disco, color, opacity, transparent: true, depthWrite: false, blending: suma ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n)
      m.frustumCulled = false
      m.renderOrder = orden
      this.grupo.add(m)
      return m
    }
    this.sombras = capa('#000', 0.5, false, nAutos + nGente, 1)
    this.haces = capa('#ffe2ad', 0.55, true, nAutos, 2)
    this.charcos = capa('#ffad55', 0.5, true, 900, 2)
    this.focos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial(), d.semaforos.length * 3 || 1)
    this.focos.frustumCulled = false
    d.semaforos.forEach(([x, y, a], i) => {
      const z = this.suelo(x, y) + 0.2, c = Math.cos(a), s = Math.sin(a)
      for (let k = 0; k < 3; k++) this.focos.setMatrixAt(i * 3 + k, new THREE.Matrix4().makeTranslation(x - c * 0.16, z + 3.6 - k * 0.3, -(y - s * 0.16)))
    })
    this.grupo.add(this.focos, ...[...this.autos, ...this.gente, ...[...this.fijas.values()].map(f => f.tropa)].map(t => t.grupo))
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

  private disco() {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!, d = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    d.addColorStop(0, '#ffff'); d.addColorStop(0.45, '#fff9'); d.addColorStop(1, '#fff0')
    g.fillStyle = d
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }

  private mobiliario(r: () => number, movil: boolean) {
    const d = this.d, de = <T>(l: T[]) => l[Math.floor(r() * l.length)]
    const pon = (forma: Forma, x: number, y: number, giro = 0, color = NADA, esc = 1, alto = 0.2) => {
      if (!this.fijas.has(forma)) this.fijas.set(forma, { piezas: [], tropa: null as never })
      this.fijas.get(forma)!.piezas.push({ forma, x, y, giro, color, semilla: r(), esc, alto })
    }
    for (const [x, y, a] of d.faroles) pon('farol', x, y, a)
    for (const [x, y, a, h] of d.luminarias ?? []) pon('luminaria', x, y, a, NADA, 1, h ? h + 0.3 : 0.1)
    for (const [x, y, a] of d.bancas) {
      if (d.fuentes.some(([u, v]) => Math.hypot(x - u, y - v) < 3.6)) continue
      pon('banca', x, y, a)
      for (const s of [-0.45, 0.4]) if (r() < 0.3) pon(r() < 0.5 ? 'sentado' : 'sentada', x - Math.sin(a) * s, y + Math.cos(a) * s, a, de(ROPA))
    }
    // Gente en las bancas corridas de la Calzada de San Diego, sola o en grupos
    for (const [x0, y0, x1, y1] of d.paseo?.bancas ?? []) {
      const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l, a = Math.atan2(-ux, uy)
      for (let s = 1.5 + r() * 4; s < l - 1.5; s += 3 + r() * 13) for (let n = 1 + Math.floor(r() * 2.7); n > 0 && s < l - 1; n--, s += 0.62 + r() * 0.2)
        pon(r() < 0.5 ? 'sentado' : 'sentada', x0 + ux * s - uy * 0.33, y0 + uy * s + ux * 0.33, a + (r() - 0.5) * 0.3, de(ROPA))
    }
    for (const [x, y, a] of d.mesas) {
      pon('mesa', x, y, a, de(LONA))
      for (const s of [-1, 1]) if (r() < 0.7) pon(r() < 0.5 ? 'sentado' : 'sentada', x + Math.cos(a) * s * 0.85, y + Math.sin(a) * s * 0.85, a + (s > 0 ? Math.PI : 0), de(ROPA))
    }
    for (const [x, y, a] of d.semaforos) pon('semaforo', x, y, a)
    for (const [x, y] of d.fuentes) if (Math.hypot(x - 1034, y - 50) > 20 && Math.hypot(x + 164, y + 182) > 5) pon('fuente', x, y)
    for (const [x, y] of d.estatuas) pon('estatua', x, y, r() * 6.28)
    for (const [x, y] of d.paradas) pon('parada', x, y)
    if (d.kiosco) pon('kiosco', ...d.kiosco)
    for (const [x, y, a] of d.estacionados) {
      const t = r(), forma = t < 0.42 ? 'sedan' : t < 0.78 ? 'compacto' : t < 0.94 ? 'pickup' : 'moto'
      pon(forma, x, y, a + (r() - 0.5) * 0.05, de(PINTURA), 1, 0.05)
    }
    // Corrillos, vendedores y globeros en plazas
    const p = d.puntos, puntos: number[][] = []
    let px = 0, py = 0
    for (let k = 0; k < p.length; k += 2) puntos.push([(px += p[k]) / 10, (py += p[k + 1]) / 10])
    for (const [x, y] of puntos) {
      const t = r(), cerca = Math.hypot(x, y) < 520
      if (t < (cerca ? 0.07 : d.celdas ? 0.16 : 0.03)) {
        const n = 2 + Math.floor(r() * 3), a0 = r() * 6
        for (let k = 0; k < n; k++) {
          const a = a0 + k / n * Math.PI * 2
          pon(r() < 0.5 ? 'hombre' : 'mujer', x + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, a + Math.PI, de(ROPA), 0.96 + r() * 0.1)
        }
      } else if (t < (cerca ? 0.088 : 0.036)) {
        const a = r() * 6.28
        pon('carrito', x, y, a, de(LONA))
        pon('hombre', x - Math.sin(a) * 0.9, y + Math.cos(a) * 0.9, a - Math.PI / 2, de(ROPA))
      } else if (t < (cerca ? 0.096 : 0.038)) {
        pon('globos', x, y); pon('hombre', x, y, 0, de(ROPA))
      }
    }
    for (const [forma, f] of this.fijas) f.tropa = new Tropa(forma, this.material, Math.min(f.piezas.length, 900), true, movil ? 40 : 90)
  }

  /** Escoge lo fijo alrededor del punto mirado. Devuelve si cambió, para renovar sombras. */
  enfoca(x: number, y: number) {
    if (Math.hypot(x - this.fx, y - this.fy) < 60) return false
    this.fx = x; this.fy = y
    const alcance: Partial<Record<Forma, number>> = { farol: 1.3, luminaria: 2, kiosco: 9, fuente: 3, estatua: 2.5, semaforo: 1.5 }
    const m = new THREE.Matrix4()
    let charcos = 0
    for (const [forma, { piezas, tropa }] of this.fijas) {
      const tope = this.radio * (alcance[forma] ?? 1)
      tropa.limpia()
      for (const p of piezas) {
        if (Math.abs(p.x - x) > tope || Math.abs(p.y - y) > tope || Math.hypot(p.x - x, p.y - y) > tope) continue
        const z = this.suelo(p.x, p.y) + p.alto
        tropa.pon(p.x, z, -p.y, p.giro, 0, p.esc, p.color, 0, 0, p.semilla)
        if ((forma === 'farol' || forma === 'luminaria') && charcos < 900) this.charcos.setMatrixAt(charcos++, m.makeScale(forma === 'farol' ? 11 : 24, 1, forma === 'farol' ? 11 : 24).setPosition(p.x, z + (forma === 'luminaria' && p.alto > 0.31 ? 0.6 : 0.05), -p.y))
      }
      tropa.sube()
    }
    this.charcos.count = charcos
    this.charcos.instanceMatrix.needsUpdate = true
    this.trafico.enfoca(x, y)
    this.dibuja()
    return true
  }

  /** Acerca o aleja el detalle de los vehículos según la cámara. */
  mira(ojo: THREE.Vector3) {
    for (const t of this.autos) t.mira(ojo)
    for (const { tropa } of this.fijas.values()) tropa.mira(ojo)
  }

  paso(dt: number) {
    this.trafico.paso(Math.min(dt, 0.1))
    this.dibuja()
  }

  private a = {} as Pose; private b = {} as Pose; private m = new THREE.Matrix4()
  private dibuja() {
    const t = this.trafico, m = this.m
    let sombras = 0, haces = 0
    const mancha = (malla: THREE.InstancedMesh, i: number, x: number, y: number, z: number, giro: number, largo: number, ancho: number, cabeceo = 0) => {
      const c = Math.cos(giro), s = Math.sin(giro)
      m.set(c * largo, 0, s * ancho, x, Math.sin(cabeceo) * largo, 1, 0, y, -s * largo, 0, c * ancho, z, 0, 0, 0, 1)
      malla.setMatrixAt(i, m)
    }
    for (const tropa of [...this.autos, ...this.gente]) tropa.limpia()
    for (const a of t.autos) {
      if (a.s < -900) continue
      const [x, y, giro, cab, z] = this.asiento(a), esp = a.tipo > 2 && a.tipo < 5, color = esp ? RUTAS[Math.floor(a.color * RUTAS.length)] : PINTURA[Math.floor(a.color * PINTURA.length)]
      this.autos[a.tipo].pon(x, z, -y, giro, cab, 1, color, 0, 0, a.color)
      mancha(this.sombras, sombras++, x, z + 0.03, -y, giro, a.largo * 1.3, a.tipo === 5 ? 1.1 : a.tipo === 4 ? 3.4 : 2.6, cab)
      const f = a.largo / 2 + 4.5
      mancha(this.haces, haces++, x + Math.cos(giro) * f, z + 0.06 + Math.sin(cab) * f, -y - Math.sin(giro) * f, giro, 10, 4.4, cab)
    }
    for (const g of t.gente) {
      const z = this.suelo(g.x, g.y) + g.altura
      this.gente[g.mujer ? 1 : 0].pon(g.x, z, -g.y, g.rumbo, 0, g.alto, ROPA[Math.floor(g.color * ROPA.length)], g.fase, g.anda, g.semilla)
      mancha(this.sombras, sombras++, g.x, z + 0.02, -g.y, 0, 0.9, 0.9)
    }
    for (const tropa of [...this.autos, ...this.gente]) tropa.sube()
    this.sombras.count = sombras; this.haces.count = haces
    this.sombras.instanceMatrix.needsUpdate = this.haces.instanceMatrix.needsUpdate = true
    this.haces.visible = this.charcos.visible = this.noche.value > 0.3
    const APAGADO = [0x3a0f0d, 0x3a2c0a, 0x0b2c16], LUZ = [0xff2a1c, 0xffb01c, 0x25e070], c = new THREE.Color()
    this.d.semaforos.forEach(([, , , calle, extremo], i) => {
      const nodo = this.d.calles[calle][extremo ? 1 : 0], v = t.verde(nodo, t.ejeDe(nodo, calle)), on = v.pasa ? 2 : v.ambar ? 1 : 0
      for (let k = 0; k < 3; k++) this.focos.setColorAt(i * 3 + k, c.set(k === on ? LUZ[k] : APAGADO[k]))
    })
    if (this.focos.instanceColor) this.focos.instanceColor.needsUpdate = true
  }
  private asiento(a: Auto): [number, number, number, number, number] {
    const p = this.trafico.pose(a, a.largo * 0.15, this.a), q = this.trafico.pose(a, a.largo * 0.85, this.b)
    const zp = this.suelo(p.x, p.y) + p.h, zq = this.suelo(q.x, q.y) + q.h, l = Math.hypot(p.x - q.x, p.y - q.y) || 1
    return [(p.x + q.x) / 2, (p.y + q.y) / 2, Math.atan2(p.y - q.y, p.x - q.x), Math.atan2(zp - zq, l), (zp + zq) / 2 + 0.06]
  }
  get cuentas() { return { autos: this.trafico.autos.filter(a => a.s > -900), gente: this.trafico.gente } }
}
