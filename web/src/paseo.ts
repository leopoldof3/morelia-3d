import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { alturaPlana, azar, type Malla } from './datos'
import { formaArbol } from './materiales'
import { conTextura } from './textura'
import { CANTERA, CLARA, HUECO, Modelo, OSCURA } from './modelo'

/** Lo que paseo.py calcula para la Calzada de San Diego, en metros locales. */
export type DatosPaseo = {
  /** Canto del asiento de cada banca corrida. El respaldo queda a la izquierda de la marcha. */
  bancas: [x0: number, y0: number, x1: number, y1: number][]
  fresnos: [x: number, y: number, alto: number][]
  bolardos: [number, number][]; estela: [number, number]
  luces: [x0: number, y0: number, x1: number, y1: number][]
}

const PISO = 0.2 // las losas quedan a esta altura sobre el relieve
const PIEDRAS = ['#b9a598', '#ab998d', '#c4afa1', '#a08f83', '#b59f8f', '#ad9787']
type Perfil = [v: number, h: number][]

/** Suma de noche la luz cálida de las esferas, teñida por el color de cada cosa. */
function alumbra(mat: THREE.Material, noche: { value: number }, fuerza: string, antes?: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  mat.onBeforeCompile = s => {
    antes?.(s)
    s.uniforms.nochePaseo = noche
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float nochePaseo;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .6, .28) * nochePaseo * ${fuerza};`)
  }
  mat.customProgramCacheKey = () => 'paseo' + fuerza + !!antes
  return mat
}

/** Banca corrida de cantera: murete, losas del asiento y respaldo rematado en media caña, pieza por pieza. */
function banca(suelo: (x: number, y: number) => number, [x0, y0, x1, y1]: number[], r: () => number, movil: boolean) {
  const largo = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / largo, uy = (y1 - y0) / largo
  const pos: number[] = [], nor: number[] = [], col: number[] = [], color = new THREE.Color()
  const base = (u: number) => suelo(x0 + ux * u - uy * 0.5, y0 + uy * u + ux * 0.5) + PISO
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
  const tri = (p: number[][], n: number[][]) => {
    A.fromArray(p[0]); B.fromArray(p[1]).sub(A); C.fromArray(p[2]).sub(A)
    // El material es de dos caras: el orden de los vértices debe concordar con la normal
    const orden = B.cross(C).dot(A.fromArray(n[0])) < 0 ? [0, 2, 1] : [0, 1, 2]
    for (const k of orden) { pos.push(...p[k]); nor.push(...n[k]); col.push(color.r, color.g, color.b) }
  }
  /** Extruye un perfil convexo entre dos distancias. `eje` da el centro de una cara curva. */
  const pieza = (perfil: Perfil, u0: number, u1: number, tapas: boolean, eje?: [number, number]) => {
    const z0 = base(u0), z1 = base(u1)
    const en = (u: number, z: number, [v, h]: number[]) => [x0 + ux * u - uy * v, z + h, -(y0 + uy * u + ux * v)]
    const hacia = (v: number, h: number) => { const l = Math.hypot(v, h) || 1; return [-uy * v / l, h / l, -ux * v / l] }
    for (let i = 0; i + 1 < perfil.length; i++) {
      const a = perfil[i], b = perfil[i + 1], plana = hacia(-(b[1] - a[1]), b[0] - a[0])
      const na = eje ? hacia(a[0] - eje[0], a[1] - eje[1]) : plana, nb = eje ? hacia(b[0] - eje[0], b[1] - eje[1]) : plana
      const p = [en(u0, z0, a), en(u1, z1, a), en(u1, z1, b), en(u0, z0, b)]
      tri([p[0], p[1], p[2]], [na, na, nb]); tri([p[0], p[2], p[3]], [na, nb, nb])
    }
    if (tapas) for (const [u, z, s] of [[u0, z0, -1], [u1, z1, 1]]) for (let i = 1; i + 1 < perfil.length; i++) {
      const n = [ux * s, 0, -uy * s]
      tri([en(u, z, perfil[0]), en(u, z, perfil[i]), en(u, z, perfil[i + 1])], [n, n, n])
    }
  }
  const tinte = (claro: number) => color.set(PIEDRAS[Math.floor(r() * PIEDRAS.length)]).multiplyScalar(claro * (0.84 + r() * 0.3))
  /** Reparte piezas de largo parecido y deja una junta abierta entre ellas. */
  const hilada = (desde: number, hasta: number, medida: number, junta: number, claro: number, hace: (a: number, b: number) => void) => {
    for (let u = desde; u < hasta - 0.05;) {
      let v = u + medida * (0.85 + r() * 0.3)
      if (hasta - v < medida * 0.5) v = hasta
      tinte(claro)
      hace(u + junta, v - junta)
      u = v
    }
  }
  const cana = (radio: number, v: number, h: number): Perfil => Array.from({ length: movil ? 6 : 9 }, (_, i, l = movil ? 5 : 8) => [v - Math.cos(i / l * Math.PI) * radio, h + Math.sin(i / l * Math.PI) * radio * 0.92])
  hilada(0, largo, 1.7, 0, 0.8, (a, b) => pieza([[0.05, -0.4], [0.05, 0.34]], a, b, false))
  hilada(0, largo, 1.15, 0.01, 1.04, (a, b) => pieza([[0.05, 0.33], [0, 0.34], [0, 0.44], [0.025, 0.465], [0.56, 0.465]], a, b, false))
  hilada(0, largo, 1.3, 0, 0.88, (a, b) => { pieza([[0.53, 0.44], [0.53, 0.68]], a, b, false); pieza([[0.93, 0.68], [0.93, -0.4]], a, b, false) })
  hilada(0.5, largo - 0.5, 0.64, 0.02, 0.98, (a, b) => pieza(cana(0.235, 0.73, 0.66), a, b, !movil, [0.73, 0.66]))
  // Remate de cada extremo: un dado más ancho, también con media caña
  for (const u of [0, largo - 0.5]) {
    tinte(1)
    pieza([[0.45, -0.4], [0.45, 0.7], [1.0, 0.7], [1.0, -0.4]], u, u + 0.5, true)
    pieza(cana(0.3, 0.725, 0.7), u - 0.03, u + 0.53, true, [0.725, 0.7])
    tinte(0.95)
    pieza([[0.05, -0.4], [0.05, 0.36], [0.5, 0.36]], u + 0.01, u + 0.49, true)
  }
  const g = new THREE.BufferGeometry()
  for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3))
  return g
}

/** Tronco encalado que se abre en brazos, de un metro de alto como la copa. */
function formaTronco(movil: boolean) {
  const piezas: THREE.BufferGeometry[] = [], lados = movil ? 5 : 8
  const palo = (r0: number, r1: number, a: THREE.Vector3, b: THREE.Vector3, color: string) => {
    const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), lados, 1, true).toNonIndexed(), c = new THREE.Color(color).toArray()
    g.deleteAttribute('uv')
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3))
    piezas.push(g)
  }
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  palo(0.032, 0.0205, v(0, -0.03, 0), v(0.004, 0.115, 0), '#dcd6ca')
  palo(0.0205, 0.018, v(0.004, 0.115, 0), v(0.012, 0.21, 0.002), '#7d6f62')
  for (const [x, y, z] of [[0.13, 0.56, 0.06], [-0.14, 0.58, -0.05], [-0.03, 0.55, 0.14], [0.05, 0.6, -0.13]]) {
    const horqueta = v(0.011, 0.17 + Math.abs(z) * 0.35, 0.002), codo = v(x * 0.3, 0.35, z * 0.34), brazo = v(x * 0.62 + z * 0.12, 0.46, z * 0.6 - x * 0.1)
    palo(0.0135, 0.0105, horqueta, codo, '#786a5e')
    palo(0.0105, 0.008, codo, brazo, '#716257')
    palo(0.008, 0.005, brazo, v(x, y, z), '#6a5c51')
  }
  return mergeGeometries(piezas)
}

/** Calzada de San Diego: bancas corridas, arbolado, esferas de luz, bolardos y la estela del jardín. */
export class Paseo {
  grupo = new THREE.Group()
  private brillo = { value: 0 }
  private esfera = new THREE.MeshStandardMaterial({ color: '#7f3e2d', emissive: '#ff9a3d', emissiveIntensity: 0, side: THREE.DoubleSide })
  private halo: THREE.PointsMaterial

  constructor(relieve: Malla, d: DatosPaseo, piedra: THREE.Material, follaje: THREE.Material, movil: boolean) {
    // De cerca se ve el tejido calado de cada esfera
    this.esfera.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBola;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBola = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBola;').replace('#include <color_fragment>', `#include <color_fragment>
        vec3 b = normalize(vBola) * 3.1, tira = abs(fract(vec3(b.x + b.y, b.y + b.z, b.z - b.x)) - .5);
        if (min(tira.x, min(tira.y, tira.z)) > .1 && fwidth(b.x) + fwidth(b.y) < .35) discard;`)
    }
    const r = azar(1732), suelo = (x: number, y: number) => alturaPlana(relieve, x, y)
    // Las piezas ya vienen labradas en la malla: al material solo le tocan poros, manchas y luz
    const cantera = alumbra(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), this.brillo, '.7', s => {
      conTextura(s)
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        // Desarrollo de la sección: a lo largo del eje, y de canto a canto sumando fondo y altura
        vec2 lamina = vec2(dot(vMetro.xz, vec2(.9073, .4205)), dot(vMetro.xz, vec2(-.4205, .9073)) + vMetro.y);
        float veta = moteado(lamina * 1.6), mancha = texture2D(granoUrbano, lamina / 9.).b;
        diffuseColor.rgb *= 1. + 1.5 * veta;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.66, .7, .58), smoothstep(.5, .85, mancha));`)
    })
    for (const b of d.bancas) {
      const m = new THREE.Mesh(banca(suelo, b, r, movil), cantera)
      m.castShadow = m.receiveShadow = true
      this.grupo.add(m)
    }
    this.arboles(d, suelo, follaje, movil, r)
    this.luces(d, suelo, r)
    this.piezas(d, suelo, piedra)
    this.halo = (this.grupo.getObjectByName('halo') as THREE.Points).material as THREE.PointsMaterial
  }

  noche(v: number) {
    this.brillo.value = v
    this.esfera.emissiveIntensity = v * 1.7
    this.halo.opacity = v * 0.75
    this.halo.visible = v > 0.2
  }

  private arboles(d: DatosPaseo, suelo: (x: number, y: number) => number, follaje: THREE.Material, movil: boolean, r: () => number) {
    const n = d.fresnos.length, tronco = new THREE.InstancedMesh(formaTronco(movil), alumbra(new THREE.MeshStandardMaterial({ vertexColors: true }), this.brillo, '.34'), n)
    const copa = new THREE.InstancedMesh(formaArbol(movil, true), alumbra(follaje.clone(), this.brillo, '.3', s => follaje.onBeforeCompile(s, null as never)), n)
    const o = new THREE.Object3D(), c = new THREE.Color()
    d.fresnos.forEach(([x, y, h], i) => {
      const w = h * (0.92 + r() * 0.2)
      o.position.set(x, suelo(x, y) + 0.15, -y)
      o.rotation.y = r() * 6.28
      o.scale.set(w, h, w)
      o.updateMatrix()
      tronco.setMatrixAt(i, o.matrix); copa.setMatrixAt(i, o.matrix)
      copa.setColorAt(i, c.setHSL(0.235 + r() * 0.07, 0.36 + r() * 0.14, 0.17 + r() * 0.08))
    })
    for (const m of [tronco, copa]) {
      m.castShadow = m.receiveShadow = true
      m.computeBoundingSphere()
      this.grupo.add(m)
    }
  }

  /** Cables de copa a copa con esferas tejidas colgando a distintas alturas. */
  private luces(d: DatosPaseo, suelo: (x: number, y: number) => number, r: () => number) {
    const hilos: number[] = [], focos: number[] = []
    for (const [x0, y0, x1, y1] of d.luces) {
      const zc = suelo((x0 + x1) / 2, (y0 + y1) / 2) + 7.2, en = (t: number) => [x0 + (x1 - x0) * t, zc - 1.1 * 4 * t * (1 - t) * 0.7, -(y0 + (y1 - y0) * t)]
      for (let k = 0; k < 8; k++) hilos.push(...en(k / 8), ...en((k + 1) / 8))
      for (const t of [0.22, 0.42, 0.6, 0.78]) {
        const [x, y, z] = en(t + (r() - 0.5) * 0.12), y1 = y - 0.4 - r() * 1.7
        hilos.push(x, y, z, x, y1, z)
        focos.push(x, y1, z)
      }
    }
    const linea = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(hilos, 3))
    const esferas = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.17, 1), this.esfera, focos.length / 3), m = new THREE.Matrix4()
    for (let i = 0; i < esferas.count; i++) esferas.setMatrixAt(i, m.makeTranslation(focos[i * 3], focos[i * 3 + 1], focos[i * 3 + 2]))
    esferas.computeBoundingSphere()
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!, brillo = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [k, a] of [[0, 0.9], [0.18, 0.4], [0.5, 0.09], [1, 0]]) brillo.addColorStop(k, `rgba(255,255,255,${a})`)
    g.fillStyle = brillo
    g.fillRect(0, 0, 64, 64)
    const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(focos, 3)),
      new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), color: '#ffb866', size: 1.9, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    halo.name = 'halo'
    this.grupo.add(new THREE.LineSegments(linea, new THREE.LineBasicMaterial({ color: '#3a3632', transparent: true, opacity: 0.55 })), esferas, halo)
  }

  private piezas(d: DatosPaseo, suelo: (x: number, y: number) => number, piedra: THREE.Material) {
    const m = new Modelo()
    for (const [x, y] of d.bolardos) {
      const z = suelo(x, y) + PISO
      m.prisma(0.21, 14, z - 0.2, z + 0.52, x, -y, '#b39f92').prisma(0.235, 14, z + 0.44, z + 0.54, x, -y, '#c2aea0').cupula(0.21, z + 0.54, 0.2, x, -y, '#b39f92', 14)
    }
    // Estela a Isaac Arriaga, mapeada en OSM; la forma se interpretó de una foto
    const [x, y] = d.estela, z = suelo(x, y) + 0.15, [a0, b0, a1, b1] = d.bancas[0], giro = Math.atan2(b1 - b0, a1 - a0), c = Math.cos(giro), s = Math.sin(giro)
    const pon = (w: number, f: number, y0: number, y1: number, k: number, color: string) => m.caja(f, w, z + y0, z + y1, x + c * k, -(y + s * k), color, giro)
    pon(2.6, 2.2, -0.4, 0.22, 0, OSCURA); pon(1.9, 1.5, 0.22, 0.6, 0, CANTERA); pon(1.35, 0.8, 0.6, 3.7, 0, CLARA)
    pon(1.6, 1.05, 3.7, 3.92, 0, CANTERA); pon(1.2, 0.7, 3.92, 4.15, 0, CLARA)
    pon(0.8, 0.06, 2.45, 3.3, -0.41, HUECO); pon(0.9, 0.05, 1.1, 1.65, -0.41, HUECO)
    this.grupo.add(m.malla(piedra, 0, 0, 0))
  }
}
