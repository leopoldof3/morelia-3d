import * as THREE from 'three'
import { leeModelo, leeTextura } from './recursos'
import { CALCA } from './vehiculos'

/** Quiénes hay en gente.glb. Cada quien trae tres niveles, su esqueleto y el mismo clip: un ciclo de paso, de pie y sentado. */
const PERSONAS = ['joven', 'mayor', 'senora', 'muchacha', 'senor', 'abuela', 'nino', 'estudiante'] as const
type Persona = typeof PERSONAS[number]
export type Postura = 'hombre' | 'mujer' | 'sentado' | 'sentada'
/** Cuadros del clip, igual que en pipeline/modelos/gente/anima.py. */
const PASO = 32, PIE = 4, SENTADA = 3, CUADROS = PASO + (PIE + SENTADA) * 2
/** Hasta dónde alcanzan el nivel de cerca, el medio y la mancha de contacto, en metros. */
const CERCA = 22, MEDIO = 68, MANCHA = 120
/** A esta distancia de alguien se piden las telas, que solo usan los dos primeros niveles. */
const TELAS = 220
/** Metros que avanza cada radián de la fase de trafico.ts, por estatura. */
const AVANCE = 1 / 4.1

type Modelo = { niveles: THREE.BufferGeometry[]; zancada: number }
let modelos: Modelo[] = [], huesos: THREE.DataTexture, pinta: THREE.MeshStandardMaterial

/** Lee las personas y pasa su clip a una textura: un renglón por cuadro, tres texeles por hueso. */
export async function abreGente(cambio: () => void) {
  avisa = cambio
  const escena = await leeModelo('./modelos/gente.glb'), mallas = PERSONAS.map(p => ['', '_medio', '_lejos'].map(n => pieza(escena, p + n)))
  escena.updateMatrixWorld(true)
  const ancho = mallas[0][0].skeleton.bones.length, datos = new Float32Array(ancho * 3 * CUADROS * PERSONAS.length * 4), m = new THREE.Matrix4()
  // Las posiciones vienen comprimidas y los huesos traen la escala: aquí se separan
  const medida = mallas.map(l => l.map(({ skeleton: s }) => new THREE.Matrix4().multiplyMatrices(s.bones[0].matrixWorld, s.boneInverses[0])))
  const lista = mallas.map((l, i) => ({
    zancada: l[0].skeleton.bones[0].parent!.userData.zancada as number,
    niveles: l.map((malla, k) => {
      const g = new THREE.BufferGeometry().setIndex(malla.geometry.index), { position, normal, uv, color, skinIndex, skinWeight } = malla.geometry.attributes, p = new Float32Array(position.count * 3), v = new THREE.Vector3()
      for (let j = 0; j < position.count; j++) v.fromBufferAttribute(position, j).applyMatrix4(medida[i][k]).toArray(p, j * 3)
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('normal', normal).setAttribute('clase', color).setAttribute('hueso', skinIndex).setAttribute('peso', skinWeight)
      return uv ? g.setAttribute('uv', uv) : g
    }),
  }))
  const mezcla = new THREE.AnimationMixer(escena), accion = mezcla.clipAction(escena.animations[0]).setLoop(THREE.LoopOnce, 1)
  accion.clampWhenFinished = true
  accion.play()
  for (let f = 0; f < CUADROS; f++) {
    mezcla.setTime(f / 30)
    escena.updateMatrixWorld(true)
    mallas.forEach(([{ skeleton: s }], i) => {
      const quita = medida[i][0].clone().invert()
      s.bones.forEach((b, h) => {
        const e = m.multiplyMatrices(b.matrixWorld, s.boneInverses[h]).multiply(quita).elements, o = ((i * CUADROS + f) * ancho + h) * 12
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) datos[o + r * 4 + c] = e[c * 4 + r]
      })
    })
  }
  huesos = new THREE.DataTexture(datos, ancho * 3, CUADROS * PERSONAS.length, THREE.RGBAFormat, THREE.FloatType)
  huesos.needsUpdate = true
  pinta = mallas[0][0].material as THREE.MeshStandardMaterial
  modelos = lista
}
let pedidas = false, avisa = () => {}
/** El GLB trae un pixel en lugar de cada tela (pipeline/modelos/gente/aparta.py); aquí llegan las buenas, colocadas igual. */
function pideTelas() {
  if (pedidas) return
  pedidas = true
  Promise.all((['map', 'normalMap'] as const).map(async k => {
    const t = await leeTextura(`./modelos/gente-${k === 'map' ? 'color' : 'normal'}.ktx2`), de = pinta[k]!
    t.colorSpace = de.colorSpace; t.wrapS = de.wrapS; t.wrapT = de.wrapT; t.offset.copy(de.offset); t.repeat.copy(de.repeat); t.rotation = de.rotation; t.channel = de.channel
    t.anisotropy = 4; t.needsUpdate = true
    pinta[k] = t
    for (const m of vestidos) { m[k] = t; m.needsUpdate = true }
  })).then(avisa).catch(e => console.error('Sin telas', e))
}
const vestidos: THREE.MeshStandardMaterial[] = []
function pieza(escena: THREE.Object3D, nombre: string) {
  let m: THREE.SkinnedMesh | undefined
  escena.getObjectByName(nombre)?.traverse(o => { if (o instanceof THREE.SkinnedMesh) m ??= o })
  if (!m) throw new Error(`Falta ${nombre} en gente.glb`)
  return m
}

/** Pasa el vértice por sus huesos y lo lleva a su lugar. De cerca mezcla dos cuadros del paso; de lejos toma el más próximo. */
const POSTURA = `
  attribute vec4 lugar, dato, hueso, peso;
  uniform highp sampler2D huesos;
  void suma(inout vec4 a, inout vec4 b, inout vec4 c, float fila, float k) {
    if (k < .004) return;
    for (int i = 0; i < PESOS; i++) {
      float w = peso[i] * k;
      if (w <= 0.) continue;
      ivec2 p = ivec2(int(hueso[i] + .5) * 3, int(fila + .5));
      a += w * texelFetch(huesos, p, 0); b += w * texelFetch(huesos, p + ivec2(1, 0), 0); c += w * texelFetch(huesos, p + ivec2(2, 0), 0);
    }
  }
  mat4 postura() {
    vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
    float quieta = floor(dato.z), base = floor(quieta / ${CUADROS}.) * ${CUADROS}., f = dato.x * ${PASO}., anda = dato.y;
    #if PESOS > 2
      float f0 = floor(f), t = f - f0;
      suma(a, b, c, base + mod(f0, ${PASO}.), anda * (1. - t)); suma(a, b, c, base + mod(f0 + 1., ${PASO}.), anda * t);
    #else
      suma(a, b, c, base + mod(floor(f + .5), ${PASO}.), anda);
    #endif
    float m = fract(dato.z);
    suma(a, b, c, quieta, (1. - anda) * (1. - m)); suma(a, b, c, quieta + 1., (1. - anda) * m);
    float s = sin(lugar.w), o = cos(lugar.w), e = dato.w / dot(peso, step(vec4(.5, 1.5, 2.5, 3.5), vec4(PESOS)));
    // El modelo mira a +z; en el visor el rumbo cero es +x
    mat4 g = mat4(-s * e, 0., -o * e, 0., 0., e, 0., 0., o * e, 0., -s * e, 0., lugar.xyz, 1.);
    return g * transpose(mat4(a, b, c, vec4(0., 0., 0., 1.)));
  }`

function material(noche: { value: number }, nivel: number) {
  const m = new THREE.MeshStandardMaterial({ side: nivel < 2 ? THREE.DoubleSide : THREE.FrontSide })
  if (nivel < 2) { m.map = pinta.map; m.normalMap = pinta.normalMap; m.normalScale.copy(pinta.normalScale); vestidos.push(m) }
  m.defines = { ...m.defines, PESOS: nivel ? 2 : 4 }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { noche, huesos: { value: huesos } })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${POSTURA}
      attribute vec4 telas, otros, farol, clase;
      varying vec3 vTinte, vReposo; varying vec2 vTela; varying vec4 vFarol;
      vec3 abre(float color) { int c = int(color + .5); vec3 k = pow(vec3(c >> 16 & 255, c >> 8 & 255, c & 255) / 255., vec3(2.2)); return k; }`)
      .replace('#include <beginnormal_vertex>', 'mat4 cuerpo = postura();\nvec3 objectNormal = normalize(mat3(cuerpo) * normal);')
      .replace('#include <begin_vertex>', `vec3 transformed = (cuerpo * vec4(position, 1.)).xyz;
        int k = int(clase.r * 255. / 16. + .5);
        // 0 fijo, 1 arriba, 2 abajo, 3 piel, 4 pelo, 5 calzado, 6 lo que carga, 7 sombrero
        vTinte = k == 0 ? vec3(1.) : abre(k < 5 ? telas[k - 1] : otros[k - 5]) * clase.g;
        if (k < 3) vTinte = mix(vec3(dot(vTinte, vec3(.25, .65, .1))), vTinte, .75);
        vTela = vec2(k == 1 ? otros.w : 0., k == 3 ? .58 : k == 4 ? .55 : k == 5 ? .6 : k == 0 ? .35 : .92);
        vReposo = position; vFarol = vec4(mat3(viewMatrix) * farol.xyz, farol.w);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float noche;\nvarying vec3 vTinte, vReposo; varying vec2 vTela; varying vec4 vFarol;')
      .replace('#include <map_fragment>', `diffuseColor.rgb = vTinte;
        #ifdef USE_MAP
          diffuseColor.rgb *= texture2D(map, vMapUv).rgb * 1.5;
          // Rayas, cuadros y rayita, sobre la prenda en reposo
          if (vTela.x > .5) {
            vec2 q = vTela.x < 1.5 ? vec2(0., vReposo.y / .062) : vTela.x < 2.5 ? vec2(vReposo.x, vReposo.y) / .07 : vec2(vReposo.x / .021, 0.);
            vec2 w = fwidth(q) + .02, l = smoothstep(.25 - w, .25 + w, abs(fract(q) - .5)) * (1. - smoothstep(.3, 1., w));
            float claro = dot(vTinte, vec3(.3, .6, .1));
            diffuseColor.rgb *= mix(vec3(1.), claro > .3 ? vec3(.42, .46, .58) : vec3(2.4) + .25 / (claro + .1), vTela.x < 2.5 ? (l.x + l.y) * .5 : l.x * .45);
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vTela.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // La claridad de la calle y, encima, el farol más cercano, que alumbra de su lado igual que al piso
        totalEmissiveRadiance += (diffuseColor.rgb * .58 + .03) * vec3(1., .68, .4) * noche * (.75 + .25 * vReposo.y / 1.7);
        totalEmissiveRadiance += (diffuseColor.rgb + .03) * vec3(1., .66, .36) * noche * vFarol.w * (.3 + .9 * max(0., dot(normal, vFarol.xyz)));`)
  }
  return m
}
function materialSombra() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  m.defines = { ...m.defines, PESOS: 2 }
  m.onBeforeCompile = s => {
    s.uniforms.huesos = { value: huesos }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${POSTURA}`).replace('#include <begin_vertex>', 'vec3 transformed = (postura() * vec4(position, 1.)).xyz;')
  }
  return m
}
const materialMancha = () => new THREE.ShaderMaterial({
  ...CALCA, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  vertexShader: 'attribute vec4 mancha;\nvarying vec2 v; varying float f;\nvoid main() { v = position.xz * 2.; f = mancha.w; gl_Position = projectionMatrix * viewMatrix * vec4(mancha.xyz + position * vec3(.95, 1., .95), 1.); }',
  fragmentShader: 'varying vec2 v; varying float f;\nvoid main() { float r = 1. - min(1., dot(v, v)); gl_FragColor = vec4(0., 0., 0., r * r * f); }',
})

const tonos = (...l: string[]) => l.map(c => parseInt(c, 16))
const PIEL = tonos('cb9a74', 'c08b63', 'c08b63', 'b67f58', 'b67f58', 'ab744f', 'ab744f', '9f6a47', '905c3d', '7e5036')
const PELO = tonos('17110e', '1d1512', '17110e', '2a1c14', '3a2619', '120e0d'), CANAS = tonos('77726d', '918c86', '55504c', 'a39e97', '45403c')
const MEZCLILLA = tonos('3c5274', '2b3a55', '56709a', '22293a', '6f86a6', '2a2c33', '444a52'), VESTIR = tonos('2c2d33', '3b3a3c', '5a4a3b', '7a6a54', '93836b', '33405a', '4b4f46', '1f2024')
const FALDA = tonos('7b2f3c', '2f4a63', '3a3436', '8c5a4a', '4b6250', '6d4a73', '2b2c38', '9a7d5c', '35566a'), ESCOLAR = tonos('2b3350', '5b2030', '4a4f57', '2f4a3c')
const TENIS = tonos('e8e6e1', '2a2a2d', '8e9298', '9c3a33', '39424f', 'd9d3c8', '2a2a2d'), ZAPATO = tonos('1d1917', '3b2519', '5c3a24', '2a211c'), MOCHILA = tonos('2c4f7c', 'b2344a', '3a3a42', '4c7a58', '7c4a86', 'd0782c')
const REBOZO = tonos('27384f', '5b2b3b', '474045', '7d5b44', '35554e', '8a7f78'), PALMA = tonos('e6d3a4', 'd8c290', 'efe6d2', '8a6a48', 'c9b184')
/** Número entre 0 y 1 que no cambia para la misma persona. */
const suerte = (semilla: number, n: number) => { const v = Math.sin(semilla * 917.3 + n * 78.233) * 43758.5453; return v - Math.floor(v) }

function quien(postura: Postura, esc: number, s: number): Persona {
  const mujer = postura === 'mujer' || postura === 'sentada', t = suerte(s, 1)
  if (esc < .85) return mujer ? 'estudiante' : 'nino'
  return mujer ? t < .42 ? 'muchacha' : t < .8 ? 'senora' : 'abuela' : t < .44 ? 'joven' : t < .8 ? 'senor' : 'mayor'
}

/** Cada instancia son 20 números: lugar y rumbo; fase, paso, cuadro de reposo y talla; colores de arriba, abajo, piel y pelo; calzado, carga, sombrero y estampado; hacia dónde queda la luz de los faroles y cuánta llega. */
const DATOS = ['lugar', 'dato', 'telas', 'otros', 'farol'], U = 20
type Lote = { malla: THREE.Mesh<THREE.InstancedBufferGeometry>; datos: THREE.InstancedInterleavedBuffer; cabe: number; n: number }

/** La gente de una zona, por instancias. Primero va la que no se mueve, que además echa sombra de sol; la que anda se reescribe en cada cuadro. */
export class Gente {
  readonly grupo = new THREE.Group()
  private datos: Float32Array; /** cuadro, ritmo y desfase del balanceo */ private vaiven: Float32Array; private de: Uint8Array
  private n = 0; private fijas = 0; private reloj = 0
  private lotes: Lote[][]; private sombras: Lote[]; private manchas: THREE.Mesh<THREE.InstancedBufferGeometry>
  private ojo = new THREE.Vector3(1e9); private rumbo = new THREE.Quaternion(); private q = new THREE.Quaternion(); private lente = 0; private cono = new THREE.Frustum()

  constructor(noche: { value: number }, private tope: number) {
    this.datos = new Float32Array(tope * U); this.vaiven = new Float32Array(tope * 3); this.de = new Uint8Array(tope)
    const mat = modelos.length ? [0, 1, 2].map(k => material(noche, k)) : [], sombra = modelos.length ? materialSombra() : undefined
    const lote = (de: THREE.BufferGeometry, m: THREE.Material, cabe: number): Lote => {
      const g = new THREE.InstancedBufferGeometry().setIndex(de.index) as THREE.InstancedBufferGeometry, datos = new THREE.InstancedInterleavedBuffer(new Float32Array(cabe * U), U).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer
      for (const [k, a] of Object.entries(de.attributes)) g.setAttribute(k, a)
      DATOS.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(datos, 4, i * 4)))
      const malla = new THREE.Mesh(g, m)
      malla.frustumCulled = false; malla.visible = false; malla.receiveShadow = true; malla.renderOrder = 1
      this.grupo.add(malla)
      return { malla, datos, cabe, n: 0 }
    }
    this.lotes = modelos.map(({ niveles }) => niveles.map((g, k) => lote(g, mat[k], k ? tope : Math.min(tope, 60))))
    // Estas solo existen en el pase de sombra
    this.sombras = modelos.map(({ niveles }) => {
      const l = lote(niveles[1], mat[2], tope), g = l.malla.geometry
      g.instanceCount = 0
      l.malla.castShadow = true; l.malla.customDepthMaterial = sombra
      l.malla.onBeforeShadow = () => { g.instanceCount = l.n }
      l.malla.onAfterShadow = () => { g.instanceCount = 0 }
      return l
    })
    const plano = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry().setIndex(plano.index).setAttribute('position', plano.attributes.position) as THREE.InstancedBufferGeometry
    g.setAttribute('mancha', new THREE.InstancedBufferAttribute(new Float32Array(tope * 4), 4).setUsage(THREE.DynamicDrawUsage))
    this.manchas = new THREE.Mesh(g, materialMancha())
    this.manchas.frustumCulled = false; this.manchas.renderOrder = .4; this.manchas.visible = false
    this.grupo.add(this.manchas)
  }

  /** Faroles encendidos alrededor, por celdas de 12 m. Van antes de poner a la gente. */
  private focos = new Map<number, number[][]>()
  alumbran(lista: [x: number, y: number, z: number, radio: number][]) {
    this.focos.clear()
    for (const f of lista) for (let i = Math.floor((f[0] - f[3]) / 12); i <= (f[0] + f[3]) / 12; i++) for (let j = Math.floor((f[2] - f[3]) / 12); j <= (f[2] + f[3]) / 12; j++) { const k = i * 1e5 + j, l = this.focos.get(k); l ? l.push(f) : this.focos.set(k, [f]) }
  }
  private farol(x: number, y: number, z: number) {
    let a = 0, b = 0, c = 0, w = 0
    for (const [u, v, n, r] of this.focos.get(Math.floor(x / 12) * 1e5 + Math.floor(z / 12)) ?? []) {
      const d = Math.hypot(u - x, n - z), l = Math.max(0, 1 - d / r), k = l * l * (3 - 2 * l), h = v - y - 1, e = Math.hypot(d, h)
      a += k * (u - x) / e; b += k * h / e; c += k * (n - z) / e; w += k
    }
    const e = Math.hypot(a, b, c) || 1
    return [a / e, b / e, c / e, Math.min(w, 1.2)]
  }
  /** Quita a los que andan, o a todos. */
  limpia(todos = false) { if (todos) this.fijas = 0; this.n = this.fijas }
  /** Lo puesto hasta aquí se queda en su lugar. */
  fija() {
    this.fijas = this.n
    for (const l of this.sombras) l.n = 0
    for (let i = 0; i < this.n; i++) this.copia(i, this.sombras[this.de[i]])
    for (const l of this.sombras) this.manda(l)
  }
  /** `fase` y `anda` son los de trafico.ts; `esc` es la estatura con que se calculó esa fase. */
  pon(postura: Postura, x: number, y: number, z: number, giro: number, esc: number, color: THREE.Color, semilla: number, fase = 0, anda = 0) {
    if (this.n >= this.tope || !modelos.length) return
    const i = this.n++, s = semilla, p = quien(postura, esc, s), q = PERSONAS.indexOf(p), sentado = postura === 'sentado' || postura === 'sentada'
    const talla = esc < .85 ? .9 + .2 * suerte(s, 2) : .955 + .09 * suerte(s, 2), va = fase * AVANCE * esc / (modelos[q].zancada * talla), pose = Math.floor(suerte(s, 3) * (sentado ? SENTADA : PIE)) * 2 + (sentado ? PIE * 2 : 0)
    const de = (l: number[], n: number) => l[Math.floor(suerte(s, n) * l.length)], dibujo = suerte(s, 5), escolar = p === 'estudiante', vestir = p === 'mayor' || p === 'senor', falda = p === 'senora' || p === 'abuela', cano = p === 'mayor' || p === 'abuela' || (p === 'senor' || p === 'senora') && suerte(s, 12) < .25
    this.de[i] = q
    this.datos.set([
      x, y, z, giro,
      va - Math.floor(va), anda * anda * (3 - 2 * anda), 0, talla,
      escolar ? 0xeeeeea : color.getHex(), de(escolar ? ESCOLAR : falda ? FALDA : vestir ? VESTIR : MEZCLILLA, 6), de(PIEL, 7), de(cano ? CANAS : PELO, 8),
      de(vestir || falda || escolar ? ZAPATO : TENIS, 9), de(escolar ? MOCHILA : p === 'abuela' ? REBOZO : ZAPATO, 10), de(PALMA, 11), vestir ? dibujo < .3 ? 2 : dibujo < .5 ? 3 : 0 : !escolar && p !== 'abuela' && dibujo < .22 ? 1 : 0,
      ...this.farol(x, y, z),
    ], i * U)
    this.vaiven.set([q * CUADROS + PASO + pose + .5, .7 + .5 * suerte(s, 4), s * 40], i * 3)
    this.mece(i)
  }
  /** Avanza el balanceo de los que están quietos. */
  paso(dt: number) { this.reloj += dt; for (let i = 0; i < this.fijas; i++) this.mece(i) }
  private mece(i: number) { const v = this.vaiven, k = i * 3; this.datos[i * U + 6] = v[k] - .49 * Math.cos(this.reloj * v[k + 1] + v[k + 2]) }
  mira(ojo: THREE.Vector3, camara: THREE.Camera) {
    camara.updateMatrixWorld()
    const p = camara.projectionMatrix.elements[0], gira = Math.abs(this.rumbo.dot(this.q.setFromRotationMatrix(camara.matrixWorld)))
    if (gira > .99966 && Math.abs(p / this.lente - 1) < .02 && this.ojo.distanceToSquared(ojo) < 1) return
    this.ojo.copy(ojo); this.rumbo.copy(this.q); this.lente = p
    this.cono.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse))
    this.sube()
  }
  private copia(i: number, l: Lote) {
    const a = l.datos.array, j = l.n++ * U, k = i * U
    for (let q = 0; q < U; q++) a[j + q] = this.datos[k + q]
  }
  private manda({ malla, datos, n }: Lote) {
    malla.visible = n > 0
    if (!n) return
    datos.clearUpdateRanges(); datos.addUpdateRange(0, n * U); datos.needsUpdate = true
  }
  /** Reparte a cada quien en su nivel, sin los que quedan fuera de cuadro. */
  sube() {
    if (!this.lotes.length) return
    const { x, y, z } = this.ojo, planos = this.cono.planes, D = this.datos, mancha = this.manchas.geometry.attributes.mancha as THREE.InstancedBufferAttribute, t = mancha.array as Float32Array
    let manchas = 0
    for (const p of this.lotes) for (const l of p) l.n = 0
    for (let i = 0; i < this.n; i++) {
      const k = i * U, a = D[k], b = D[k + 1] + .8, c = D[k + 2], d = Math.hypot(a - x, b - y, c - z)
      if (d < TELAS) pideTelas()
      // El margen cubre lo que la cámara puede moverse antes del siguiente reparto
      let ve = true
      for (let q = 0; q < 4 && ve; q++) { const { normal: n, constant } = planos[q]; ve = n.x * a + n.y * b + n.z * c + constant > -2.2 - d * .06 }
      if (!ve) continue
      const l = this.lotes[this.de[i]]
      this.copia(i, d < CERCA && l[0].n < l[0].cabe ? l[0] : d < MEDIO ? l[1] : l[2])
      if (d > MANCHA) continue
      const j = manchas++ * 4
      t[j] = a; t[j + 1] = D[k + 1] + .015; t[j + 2] = c; t[j + 3] = (i < this.fijas ? .35 : .62) * Math.min(1, (MANCHA - d) / 30)
    }
    for (const p of this.lotes) for (const l of p) { l.malla.geometry.instanceCount = l.n; this.manda(l) }
    this.manchas.geometry.instanceCount = manchas; this.manchas.visible = manchas > 0
    mancha.clearUpdateRanges(); mancha.addUpdateRange(0, manchas * 4); mancha.needsUpdate = true
  }
}
