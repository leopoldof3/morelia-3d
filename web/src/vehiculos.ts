import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { leeModelo } from './recursos'

/** Mismo orden que LARGOS en trafico.ts. */
export const TIPOS = ['sedan', 'compacto', 'pickup', 'combi', 'camion', 'moto', 'suv', 'van', 'taxi', 'vocho'] as const
export type Tipo = typeof TIPOS[number]
/** Largo y ancho con espejos fuera, en metros. */
export const MEDIDAS: Record<Tipo, [number, number]> = { sedan: [4.3, 1.72], compacto: [3.7, 1.66], pickup: [5.1, 1.84], combi: [4.9, 1.82], camion: [9.6, 2.4], moto: [1.9, .5], suv: [4.4, 1.82], van: [4.9, 1.82], taxi: [4.3, 1.72], vocho: [4, 1.5] }

/** Cada vehículo sale de Blender en tres niveles. De cerca, los vidrios y las micas van aparte porque se dibujan translúcidos. */
type Modelo = { lejos: THREE.BufferGeometry; medio: THREE.BufferGeometry; cerca: THREE.BufferGeometry; claro: THREE.BufferGeometry | null }
const MODELOS = new Map<Tipo, Modelo>()

const enum C { fijo, tinte, ropa, piel, pantalon, pelo, casco }
/** Acabados del modelo: color, rugosidad, metal, barniz, luz (1 blanca, 2 roja, -1 dentro de la cabina) y de dónde toma el color. */
const ACABADOS: Record<string, [color: string, rugosidad: number, metal: number, barniz: number, luz: number, clase: C]> = {
  tinte: ['#ffffff', .5, 0, 1, 0, C.tinte], placa: ['#f1efe9', .5, 0, 1, 0, C.fijo], cinta: ['#6e1f2b', .5, 0, 1, 0, C.fijo], cinta2: ['#e3b021', .5, 0, 1, 0, C.fijo],
  vidrio: ['#171c1f', .05, .35, 0, 0, C.fijo], mica: ['#1a1d1f', .05, 0, 0, 0, C.fijo], llanta: ['#242324', .88, 0, 0, 0, C.fijo], rin: ['#b4b8ba', .34, .8, 0, 0, C.fijo], disco: ['#67696b', .5, .7, 0, 0, C.fijo],
  metal: ['#c3c7ca', .2, .9, 0, 0, C.fijo], fondo: ['#d3d7da', .16, .92, 0, 0, C.fijo], plastico: ['#232427', .58, 0, 0, 0, C.fijo], faro: ['#f4f1e4', .12, 0, 0, 1, C.fijo], calavera: ['#a81d18', .1, 0, 0, 2, C.fijo], direccional: ['#d8741c', .2, 0, 0, 0, C.fijo],
  interior: ['#151517', .9, 0, 0, -1, C.fijo], forro: ['#a39e94', .9, 0, 0, -1, C.fijo], asiento: ['#3b3a3d', .85, 0, 0, -1, C.fijo],
  ropa: ['#ffffff', .88, 0, 0, 0, C.ropa], piel: ['#ffffff', .62, 0, 0, 0, C.piel], pantalon: ['#ffffff', .9, 0, 0, 0, C.pantalon], pelo: ['#ffffff', .7, 0, 0, 0, C.pelo], casco: ['#ffffff', .3, 0, 1, 0, C.casco],
}
const NOMBRES = Object.keys(ACABADOS), CLARO = new Set(['vidrio', 'mica'])

/** Colores que el visor pone: la lámpara pasa de 1 para que prenda de noche. */
const COLOR: Record<string, THREE.Color> = { lampara: new THREE.Color(1.4, 1.4, 1.4) }

/** Une las piezas de un nodo con el color de cada acabado. */
export function une(nodo: THREE.Object3D) {
  const piezas: THREE.BufferGeometry[] = []
  nodo.updateWorldMatrix(true, true)
  nodo.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    const mat = o.material as THREE.MeshStandardMaterial, k = (COLOR[mat.name] ?? mat.color).toArray(), g = suelta(o)
    const color = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < color.length; i += 3) color.set(k, i)
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    piezas.push(g)
  })
  return mergeGeometries(piezas)
}
/** Posición y normal en decimales: el archivo trae enteros comprimidos, que no se pueden unir. */
function suelta(o: THREE.Mesh) {
  const g = new THREE.BufferGeometry()
  for (const n of ['position', 'normal']) {
    const a = o.geometry.attributes[n], v = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) { v[i * 3] = a.getX(i); v[i * 3 + 1] = a.getY(i); v[i * 3 + 2] = a.getZ(i) }
    g.setAttribute(n, new THREE.BufferAttribute(v, 3))
  }
  g.setIndex(o.geometry.index)
  return g.applyMatrix4(o.matrixWorld)
}

/** Junta un nivel en una malla: `rasgo` lleva acabado, oclusión, eje y pasajero; `eje`, el centro de la rueda a la que pertenece cada punto. */
function arma(nodo: THREE.Object3D, aparta: boolean): [THREE.BufferGeometry, THREE.BufferGeometry | null] {
  const solidas: THREE.BufferGeometry[] = [], claras: THREE.BufferGeometry[] = []
  nodo.updateWorldMatrix(true, true)
  nodo.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    const nombre = (o.material as THREE.Material).name, parte = NOMBRES.indexOf(nombre), g = suelta(o), dato = o.geometry.attributes.color, n = g.attributes.position.count
    if (parte < 0) console.warn('Acabado desconocido en autos.glb', nombre)
    const rasgo = new Uint8Array(n * 4), nor = new Int8Array(n * 4), an = g.attributes.normal
    for (let i = 0; i < n; i++) {
      rasgo[i * 4] = Math.max(0, parte); rasgo[i * 4 + 1] = Math.round(dato.getX(i) * 255); rasgo[i * 4 + 2] = Math.round(dato.getY(i) * 2); rasgo[i * 4 + 3] = Math.round(dato.getZ(i) * 255)
      nor[i * 4] = an.getX(i) * 127; nor[i * 4 + 1] = an.getY(i) * 127; nor[i * 4 + 2] = an.getZ(i) * 127
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
    g.setAttribute('rasgo', new THREE.BufferAttribute(rasgo, 4))
    ;(aparta && CLARO.has(nombre) ? claras : solidas).push(g)
  })
  const g = mergeGeometries(solidas), p = g.attributes.position, r = g.attributes.rasgo, caja = new Map<number, THREE.Box3>(), v = new THREE.Vector3(), eje = new Float32Array(p.count * 3)
  const clave = (i: number) => r.getZ(i) * 3 + Math.sign(Math.round(p.getZ(i) * 4))
  const ruedas: [number, THREE.Vector3][] = []
  for (let i = 0; i < p.count; i++) if (r.getZ(i)) { const k = clave(i); if (!caja.has(k)) caja.set(k, new THREE.Box3()); caja.get(k)!.expandByPoint(v.fromBufferAttribute(p, i)) }
  for (const [k, c] of caja) ruedas.push([k, c.getCenter(new THREE.Vector3())])
  const centro = new Map(ruedas)
  for (let i = 0; i < p.count; i++) if (r.getZ(i)) { const c = centro.get(clave(i))!; eje[i * 3] = c.x; eje[i * 3 + 1] = c.y; eje[i * 3 + 2] = Math.abs(c.z) < .3 ? 0 : c.z }
  g.setAttribute('eje', new THREE.BufferAttribute(eje, 3))
  return [g, claras.length ? mergeGeometries(claras) : null]
}

export async function abreVehiculos() {
  const escena = await leeModelo('./modelos/autos.glb')
  for (const t of TIPOS) {
    const [c, m, l] = [t, `${t}_medio`, `${t}_lejos`].map(n => escena.getObjectByName(n))
    if (!c || !m || !l) { console.warn('Falta en autos.glb', t); continue }
    const [cerca, claro] = arma(c, true)
    MODELOS.set(t, { lejos: arma(l, false)[0], medio: arma(m, false)[0], cerca, claro })
  }
}

const VERTICE = `
  attribute vec4 rasgo, dato; attribute vec3 eje, tinte;
  uniform vec4 pinta[${NOMBRES.length}], trato[${NOMBRES.length}];
  varying vec3 vPinta, vLocal, vRueda; varying vec4 vTrato; varying vec2 vOcl;
  vec3 elige(vec3 a, vec3 b, vec3 c, vec3 d, float t) { return t < .25 ? a : t < .5 ? b : t < .75 ? c : d; }
  // La rueda gira sobre su eje según lo andado y la delantera vira sobre el suyo vertical
  void rueda(inout vec3 p) {
    float a = -dato.x / eje.y, s = sin(a), c = cos(a); p.xy = mat2(c, s, -s, c) * p.xy;
    if (eje.x > 0. && eje.z != 0.) { s = sin(dato.y); c = cos(dato.y); p.xz = mat2(c, -s, s, c) * p.xz; }
  }`

/** Pintura de todos los vehículos. De cerca lleva barniz, hojuela, polvo y dibujo de llanta; de lejos, solo color y brillo. */
function materialAuto(noche: { value: number }, nivel: 'cerca' | 'lejos' | 'claro') {
  const cerca = nivel === 'cerca', claro = nivel === 'claro'
  const m = cerca ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .04 }) : new THREE.MeshStandardMaterial(claro ? { transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } : {})
  const k = new THREE.Color(), pinta = NOMBRES.map(n => { const [c, r] = ACABADOS[n]; k.set(c); return new THREE.Vector4(k.r, k.g, k.b, r) }), trato = NOMBRES.map(n => new THREE.Vector4(...ACABADOS[n].slice(2) as [number, number, number, number]))
  m.customProgramCacheKey = () => `auto-${nivel}`
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { noche, pinta: { value: pinta }, trato: { value: trato } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERTICE)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        int parte = int(rasgo.x + .5); vec4 tr = trato[parte]; float clase = tr.w, s1 = fract(dato.z * 7.13), s2 = fract(dato.z * 13.7 + .3), s3 = fract(dato.z * 29.3);
        bool gira = rasgo.z > .5;
        if (gira) rueda(objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLocal = position; vRueda = gira ? vec3(position.xy - eje.xy, eje.y) : vec3(0.);
        if (gira) { transformed -= eje; rueda(transformed); transformed += eje; }
        // Estacionado no lleva a nadie
        if (clase > 1.5 && dato.w < .5) transformed = vec3(0.);
        vPinta = pinta[parte].rgb;
        if (clase > .5 && clase < 1.5) vPinta = tinte;
        else if (clase > 1.5 && clase < 2.5) vPinta = elige(vec3(.62, .6, .56), vec3(.05, .09, .17), vec3(.28, .05, .05), vec3(.2, .27, .3), fract(s1 + rasgo.w / 255.));
        else if (clase > 2.5 && clase < 3.5) vPinta = elige(vec3(.46, .25, .15), vec3(.36, .18, .1), vec3(.56, .33, .21), vec3(.27, .13, .07), fract(s2 + rasgo.w / 255.));
        else if (clase > 3.5 && clase < 4.5) vPinta = elige(vec3(.03, .05, .11), vec3(.035, .033, .035), vec3(.22, .16, .1), vec3(.12, .15, .2), s3);
        else if (clase > 4.5 && clase < 5.5) vPinta = mix(vec3(.012, .009, .008), vec3(.05, .025, .013), fract(s3 + rasgo.w / 255.));
        else if (clase > 5.5) vPinta = elige(vec3(.02), vec3(.7), vec3(.4, .03, .03), tinte, s2);
        float luz = tr.z > .5 && dato.w < .5 ? tr.z + 2. : tr.z; // 3 y 4: micas apagadas
        // De noche, combis y camiones van con la cabina encendida y todo lo de adentro se ve: -2
        if (dato.w > 1.5 && (tr.z < -.5 || clase > 1.5 || parte == ${NOMBRES.indexOf('vidrio')})) luz = -2.;
        // Dos de cada tres pinturas de color llevan hojuela metálica
        float hojuela = clase > .5 && clase < 1.5 && s2 > .33 ? 1. : 0.;
        vTrato = vec4(pinta[parte].w, hojuela > .5 ? .5 : tr.x, tr.y, luz); vOcl = vec2(rasgo.y / 255., dato.z);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float noche; varying vec3 vPinta, vLocal, vRueda; varying vec4 vTrato; varying vec2 vOcl;
      float azar(vec3 p) { p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float nube(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(azar(i.xyx), azar((i + vec2(1, 0)).xyx), f.x), mix(azar((i + vec2(0, 1)).xyx), azar((i + 1.).xyx), f.x), f.y); }`)
      .replace('#include <color_fragment>', `
        vec3 pinta_ = vPinta; float rug = vTrato.x, met = vTrato.y, barniz = vTrato.z, luz = vTrato.w, prisma = 1.;
        ${claro ? '' : `float baja = (1. - smoothstep(.1, .75, vLocal.y)) * step(-.5, luz) * step(luz, .5);
        float polvo = baja * (.12 + .5 * vOcl.y)${cerca ? ' * (.35 + 1.3 * nube(vec2(vLocal.x * 3.1 + vOcl.y * 40., vLocal.y * 7. + vLocal.z)))' : ''};
        if (vRueda.z > 0.) polvo *= .5;
        pinta_ = mix(pinta_, vec3(.27, .225, .17), min(.6, polvo)); barniz *= 1. - .8 * polvo; rug = mix(rug, .85, polvo); met *= 1. - polvo;
        ${cerca ? `
        // Dibujo de la llanta: costillas cruzadas en el piso y aros en la cara
        if (vRueda.z > 0. && rug > .7 && barniz < .01) {
          float d = length(vRueda.xy) / vRueda.z, a = atan(vRueda.y, vRueda.x);
          float piso = smoothstep(.965, .985, d), aspa = smoothstep(.25, .4, abs(fract(a * 11.5 + abs(vLocal.z) * 9.) - .5));
          pinta_ *= mix(.86 + .14 * smoothstep(.2, .3, abs(fract(d * 22.) - .5)), .45 + .55 * aspa, piso);
        }` : `if (barniz > .5) { rug = met > .3 ? .24 : .13; met *= .5; }`}
        if (luz > 1.5 && luz < 2.5 || luz > 3.5) { // prismas de la calavera
          vec2 q = abs(fract(vLocal.yz * ${cerca ? '42.' : '9.'}) - .5); prisma = q.x + q.y; pinta_ *= .5 + 1.1 * prisma;
        }`}
        diffuseColor.rgb = pinta_;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rug;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met;')
      .replace('#include <emissivemap_fragment>', claro ? '' : `
        totalEmissiveRadiance += (luz > .5 && luz < 2.5 ? noche * (luz < 1.5 ? (vLocal.y > 1.6 ? vec3(.8, .5, .2) : vec3(2.4, 2.25, 1.9)) : vec3(.95, .012, .01) * (.35 + .65 * prisma)) : luz < -1.5 ? noche * vec3(1., .9, .68) * (met > .1 ? vec3(.2) : diffuseColor.rgb * 1.5 + .07) : vec3(0.)) + diffuseColor.rgb * vec3(1., .62, .3) * noche * .14 * vOcl.x;`)
      // El entorno solo trae cielo y suelo: al ras del horizonte se oscurece como si hubiera casas enfrente
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 rebote = (vec4(reflect(-geometryViewDir, ${cerca ? 'geometryClearcoatNormal' : 'geometryNormal'}), 0.) * viewMatrix).xyz;
        float calle = .1 + .17 * azar(vec3(floor(atan(rebote.z, rebote.x) * 2.6 + vOcl.y * 6.), 3., 1.));
        calle = mix(1., mix(.36, 1., smoothstep(calle, calle + .07, rebote.y)), smoothstep(-.08, .0, rebote.y));
        radiance *= mix(calle, 1., smoothstep(.1, .6, rug));${cerca ? ' clearcoatRadiance *= calle;' : ''}`)
      .replace('#include <aomap_fragment>', `
        float ocl = vOcl.x, dentro = luz < -.5 ? .5 : 1.;
        reflectedLight.indirectDiffuse *= ocl; reflectedLight.indirectSpecular *= mix(ocl, 1., .25); reflectedLight.directDiffuse *= mix(ocl, 1., .55) * dentro; reflectedLight.directSpecular *= mix(ocl, 1., .3) * dentro;${cerca ? ' clearcoatSpecularIndirect *= mix(ocl, 1., .25);' : ''}`)
    if (cerca) s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float pasoL = length(fwidth(vLocal)) * 420.;
        if (met > .3 && barniz > .3) {
          vec3 q = floor(vLocal * 420.); float ve = 1. - smoothstep(.2, .9, pasoL);
          normal = normalize(normal + .3 * ve * (vec3(azar(q), azar(q + 17.), azar(q + 31.)) - .5));
        }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= barniz;')
    // Vidrio: refleja entero y tapa poco; de canto tapa más. Cada auto trae su polarizado
    if (claro) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float canto = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 4.), tapa = luz < -1.5 ? .22 : met > .1 ? mix(.3, .68, vOcl.y * vOcl.y) : .06;
      gl_FragColor = vec4(outgoingLight, mix(tapa, .92, canto));`)
  }
  return m
}

/** Sombra de los estacionados, sin conductor ni pasajeros. */
function sombraSola() {
  const m = new THREE.MeshDepthMaterial(), ocupa = NOMBRES.map(n => ACABADOS[n][5])
  m.onBeforeCompile = s => {
    s.uniforms.ocupa = { value: ocupa }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 rasgo; uniform float ocupa[${NOMBRES.length}];`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (ocupa[int(rasgo.x + .5)] > 1.5) transformed = vec3(0.);')
  }
  return m
}

/** Mancha de contacto: se estira a lo que mide cada vehículo. */
function materialMancha() {
  const W = 64, H = 32, d = new Uint8Array(W * H * 4), s = (t: number, a: number) => { const k = THREE.MathUtils.smoothstep(Math.abs(t), a, 1); return 1 - k }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[(y * W + x) * 4 + 3] = 255 * s((x + .5) / W * 2 - 1, .68) * s((y + .5) / H * 2 - 1, .48)
  const t = new THREE.DataTexture(d, W, H)
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return new THREE.MeshBasicMaterial({ map: t, color: '#000', opacity: .85, ...CALCA, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })
}

/** Lo que se pinta en el piso va con lo opaco, después del suelo (orden 0) y antes de vehículos, gente y postes (orden 1): así nunca queda encima de ellos. */
export const CALCA = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false } as const
/** Lo que estorba a quien anda: x, y, radio y, en los vehículos, alto. */
export type Bulto = [x: number, y: number, r: number, alto?: number]
/** Un vehículo como círculos en fila, para chocar con él. */
export function bulto(tipo: number, x: number, y: number, giro: number) {
  const [l, a] = MEDIDAS[TIPOS[tipo]], r = Math.max(.35, a / 2), n = Math.max(2, Math.ceil(l / a) + 1), c = Math.cos(giro), s = Math.sin(giro)
  return Array.from({ length: n }, (_, i): Bulto => { const k = (i / (n - 1) - .5) * (l - r * 2); return [x + c * k, y + s * k, r, tipo === CAMION ? 3.1 : tipo === COMBI || tipo === VAN ? 2.2 : 1.6] })
}
export const BRILLO = { ...CALCA, blendDst: THREE.OneFactor } as const

type Capa = { mallas: THREE.InstancedMesh[]; matriz: Float32Array; dato: Float32Array; tinte: Float32Array; tope: number; n: number }
type Lote = { n: number; tope: number; matriz: Float32Array; dato: Float32Array; tinte: Float32Array; capas: [lejos: Capa, medio: Capa, cerca: Capa]; largo: number; ancho: number }
const MANCHAS = 160, VAN = TIPOS.indexOf('van'), COMBI = TIPOS.indexOf('combi'), CAMION = TIPOS.indexOf('camion'), BLANCO = new THREE.Color('#f0f0ec')

/** Vehículos de una zona. Se escriben con `pon` y se reparten en tres niveles según la cámara; los que no se ven solo cuentan para la sombra. */
export class Flota {
  readonly grupo = new THREE.Group()
  private lotes: (Lote | null)[]
  private manchas: THREE.InstancedMesh; private tiznes: Float32Array
  private ojo = new THREE.Vector3(1e9); private rumbo = new THREE.Quaternion(); private q = new THREE.Quaternion(); private lente = 0; private cono = new THREE.Frustum()
  /** `tope` de cada tipo; los que falten no se dibujan. `fija`: estacionados, que además echan sombra de sol. */
  constructor(noche: { value: number }, topes: Partial<Record<Tipo, number>>, fija: boolean, private relevo: [cerca: number, medio: number]) {
    const cerca = materialAuto(noche, 'cerca'), lejos = materialAuto(noche, 'lejos'), claro = materialAuto(noche, 'claro'), sombra = fija ? sombraSola() : undefined, uso = fija ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage
    const capa = (gs: [THREE.BufferGeometry | null, THREE.Material][], tope: number): Capa => {
      const matriz = new THREE.InstancedBufferAttribute(new Float32Array(tope * 16), 16).setUsage(uso), dato = new THREE.InstancedBufferAttribute(new Float32Array(tope * 4), 4).setUsage(uso), tinte = new THREE.InstancedBufferAttribute(new Float32Array(tope * 3), 3).setUsage(uso)
      const mallas = gs.flatMap(([de, mat]) => {
        if (!de) return []
        // Otra geometría con los mismos puntos: solo cambia lo de cada instancia
        const g = new THREE.BufferGeometry().setIndex(de.index)
        for (const [k, a] of Object.entries(de.attributes)) g.setAttribute(k, a)
        g.setAttribute('dato', dato); g.setAttribute('tinte', tinte)
        const malla = new THREE.InstancedMesh(g, mat, 0)
        malla.instanceMatrix = matriz; malla.frustumCulled = false; malla.visible = false
        malla.receiveShadow = true; malla.castShadow = fija && mat !== claro; if (sombra) malla.customDepthMaterial = sombra; malla.renderOrder = mat === claro ? 3 : 1
        this.grupo.add(malla)
        return [malla]
      })
      return { mallas, matriz: matriz.array as Float32Array, dato: dato.array as Float32Array, tinte: tinte.array as Float32Array, tope, n: 0 }
    }
    let total = 0
    this.lotes = TIPOS.map(t => {
      const m = MODELOS.get(t), tope = topes[t] ?? 0
      if (!m || !tope) return null
      total += tope
      const capas: Lote['capas'] = [capa([[m.lejos, lejos]], tope), capa([[m.medio, lejos]], Math.min(tope, 600)), capa([[m.cerca, cerca], [m.claro, claro]], Math.min(tope, 90))]
      const l: Lote = { n: 0, tope, matriz: new Float32Array(tope * 16), dato: new Float32Array(tope * 4), tinte: new Float32Array(tope * 3), capas, largo: MEDIDAS[t][0], ancho: MEDIDAS[t][1] }
      // Fuera de cuadro siguen echando sombra: van al final de la malla ligera y solo se cuentan en ese pase
      const [malla] = capas[0].mallas
      malla.onBeforeShadow = () => { malla.count = capas[0].n }
      malla.onAfterShadow = () => { malla.count = malla.userData.vistos }
      return l
    })
    this.manchas = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), materialMancha(), Math.min(total, 1200) || 1)
    this.manchas.count = 0; this.manchas.frustumCulled = false; this.manchas.renderOrder = .4
    this.manchas.instanceMatrix.setUsage(uso)
    this.tiznes = this.manchas.instanceMatrix.array as Float32Array
    this.grupo.add(this.manchas)
  }
  limpia() { for (const l of this.lotes) if (l) l.n = 0 }
  /** `cabeceo` y `ladeo` siguen la pendiente a lo largo y hacia la derecha; `rodado` son los metros andados y `viraje` el ángulo de las delanteras. */
  /* Devuelve si hubo modelo y lugar para ponerlo. */
  pon(tipo: number, x: number, y: number, z: number, giro: number, cabeceo: number, ladeo: number, color: THREE.Color, semilla: number, andando = false, rodado = 0, viraje = 0) {
    const l = this.lotes[tipo]
    if (!l || l.n >= l.tope) return false
    if (tipo === VAN && semilla < .8) color = BLANCO
    const i = l.n++, k = i * 16, m = l.matriz, c = Math.cos(giro), s = Math.sin(giro), a = Math.cos(cabeceo), b = Math.sin(cabeceo), e = Math.cos(ladeo), f = Math.sin(ladeo)
    const ax = c * a, ay = b, az = -s * a, cx = s * e, cy = f, cz = c * e
    m[k] = ax; m[k + 1] = ay; m[k + 2] = az
    m[k + 4] = cy * az - cz * ay; m[k + 5] = cz * ax - cx * az; m[k + 6] = cx * ay - cy * ax
    m[k + 8] = cx; m[k + 9] = cy; m[k + 10] = cz
    m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1
    l.dato[i * 4] = rodado; l.dato[i * 4 + 1] = viraje; l.dato[i * 4 + 2] = semilla; l.dato[i * 4 + 3] = !andando ? 0 : tipo === COMBI || tipo === CAMION ? 2 : 1
    l.tinte[i * 3] = color.r; l.tinte[i * 3 + 1] = color.g; l.tinte[i * 3 + 2] = color.b
    return true
  }
  /** Vuelve a repartir cuando la cámara avanza, gira o cambia de lente, aunque el movimiento esté detenido. */
  mira(ojo: THREE.Vector3, camara: THREE.Camera) {
    camara.updateMatrixWorld()
    const p = camara.projectionMatrix.elements[0], gira = Math.abs(this.rumbo.dot(this.q.setFromRotationMatrix(camara.matrixWorld)))
    if (gira > .99966 && Math.abs(p / this.lente - 1) < .02 && this.ojo.distanceToSquared(ojo) < 2.25) return
    this.ojo.copy(ojo); this.rumbo.copy(this.q); this.lente = p
    this.cono.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse))
    this.sube()
  }
  sube() {
    const { x, y, z } = this.ojo, planos = this.cono.planes, [r2, r1] = this.relevo.map(r => r * r), t = this.tiznes, cabe = t.length / 16
    let manchas = 0
    for (const l of this.lotes) {
      if (!l) continue
      const m = l.matriz, [lejos, , cerca] = l.capas, fuera: number[] = [], copia = (i: number, c: Capa) => {
        const j = c.n++, k = i * 16
        for (let q = 0; q < 16; q++) c.matriz[j * 16 + q] = m[k + q]
        for (let q = 0; q < 4; q++) c.dato[j * 4 + q] = l.dato[i * 4 + q]
        for (let q = 0; q < 3; q++) c.tinte[j * 3 + q] = l.tinte[i * 3 + q]
      }
      for (const c of l.capas) c.n = 0
      for (let i = 0; i < l.n; i++) {
        const k = i * 16, a = m[k + 12], b = m[k + 13], c = m[k + 14], d = (a - x) ** 2 + (b - y) ** 2 + (c - z) ** 2
        // El margen cubre lo que la cámara puede moverse antes del siguiente reparto
        let margen = l.largo * .6 + 2 + Math.sqrt(d) * .06, ve = true
        for (let q = 0; q < 4 && ve; q++) { const { normal: n, constant } = planos[q]; ve = n.x * a + n.y * b + n.z * c + constant > -margen }
        if (!ve) { fuera.push(i); continue }
        const capa = d < r2 && cerca.n < cerca.tope ? cerca : d < r1 && l.capas[1].n < l.capas[1].tope ? l.capas[1] : lejos
        copia(i, capa)
        if (d > MANCHAS * MANCHAS || manchas >= cabe) continue
        const j = manchas++ * 16, orla = Math.min(.9, l.ancho * .6), sx = l.largo + orla, sz = l.ancho + orla
        for (let q = 0; q < 4; q++) { t[j + q] = m[k + q] * sx; t[j + 4 + q] = m[k + 4 + q]; t[j + 8 + q] = m[k + 8 + q] * sz; t[j + 12 + q] = m[k + 12 + q] + (q < 3 ? m[k + 4 + q] * .02 : 0) }
      }
      const vistos = lejos.n
      for (const i of fuera) copia(i, lejos)
      for (const c of l.capas) this.manda(c, c === lejos ? vistos : c.n)
    }
    this.manchas.count = manchas
    this.manchas.visible = manchas > 0
    this.manchas.instanceMatrix.clearUpdateRanges()
    this.manchas.instanceMatrix.addUpdateRange(0, manchas * 16)
    this.manchas.instanceMatrix.needsUpdate = true
  }
  private manda(c: Capa, vistos: number) {
    for (const malla of c.mallas) { malla.count = malla.userData.vistos = vistos; malla.visible = c.n > 0 }
    if (!c.n) return
    const [{ instanceMatrix, geometry: { attributes: at } }] = c.mallas
    for (const a of [instanceMatrix, at.dato, at.tinte] as THREE.InstancedBufferAttribute[]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, c.n * a.itemSize)
      a.needsUpdate = true
    }
  }
}
