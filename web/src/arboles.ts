import * as THREE from 'three'
import { azar } from './datos'
import { dentroDelBosque } from './materiales'
import { leeModelo, leeTextura } from './recursos'

/** En el orden de `ESPECIES` en pipeline/modelos/arboles/especies.py: es también la capa de la hoja de lejos. */
export const ESPECIES = ['fresno', 'laurel', 'alto', 'jacaranda', 'cipres', 'palma', 'podado', 'seto'] as const
export type Especie = typeof ESPECIES[number]
const SETO = ESPECIES.indexOf('seto')
/** Pie en coordenadas de la escena, alto en metros y ancho como proporción del alto. Sin especie se elige una según el lugar. */
export type Arbol = { x: number; y: number; z: number; alto: number; ancho?: number; giro?: number; color: THREE.Color; especie?: Especie; /** metros de tronco encalado */ cal?: number; /** cuánto lo alumbran las farolas, de 0 a 0.9 */ brillo?: number }

/** Números por árbol: pie y alto; ancho, giro y especie con su brillo; color y cal; cuánto se ve, que solo baja de 1 si tapa la cámara. */
const DATOS = 12, VE = 11
/** Cuántos metros delante de la cámara se aparta lo que estorba. */
const DESPEJE = 9
const COLOR_JACARANDA = new THREE.Color('#9a86c4')
const enBulevar = (x: number, z: number) => x > 1320 && x < 3280 && z > 1230 && z < 1650

function elige({ x, z, color }: Arbol, r: () => number): Especie {
  // Las lilas vienen marcadas por su color
  if (color.b > color.g) return 'jacaranda'
  const k = r()
  if (enBulevar(x, z)) return k < .56 ? 'fresno' : k < .82 ? 'laurel' : 'alto'
  if (dentroDelBosque(x, z)) return k < .46 ? 'fresno' : k < .86 ? 'alto' : 'laurel'
  return k < .42 ? 'fresno' : k < .82 ? 'laurel' : k < .97 ? 'alto' : 'cipres'
}

/** Acerca los verdes al olivo; las flores se quedan igual. */
function natural(c: THREE.Color) {
  if (c.b > c.g) return c
  const { h, s, l } = c.getHSL({ h: 0, s: 0, l: 0 })
  return new THREE.Color().setHSL(.215 + (h - .235) * .5, s * .95, l)
}

/** Un grupo de árboles. No dibuja nada: el vivero lee sus datos mientras cuelgue de la escena. */
class Siembra extends THREE.Object3D {
  readonly datos: Float32Array
  readonly n: number
  readonly esfera = new THREE.Sphere()
  /** Ya estuvo en la escena: si después sale, se olvida. */
  puesta = false
  constructor(arboles: Arbol[]) {
    super()
    this.n = arboles.length
    this.datos = new Float32Array(this.n * DATOS)
    const caja = new THREE.Box3(), p = new THREE.Vector3()
    arboles.forEach((a, i) => {
      const { x, y, z, ancho = 1, brillo = .1 } = a, color = natural(a.color), r = azar(Math.round(Math.abs(x * 13.7 + z * 7.3) * 10) + 1), especie = a.especie ?? elige(a, r)
      const alto = a.alto * (a.especie || especie !== 'alto' ? 1 : 1.12), cal = a.cal ?? (especie !== 'cipres' && (dentroDelBosque(x, z) || enBulevar(x, z) && r() < .8) ? 1.05 + r() * .4 : 0)
      this.datos.set([x, y, z, alto, alto * ancho, a.giro ?? r() * 6.283, ESPECIES.indexOf(especie) + Math.min(.9, brillo), color.r, color.g, color.b, cal, 1], i * DATOS)
      caja.expandByPoint(p.set(x, y, z)).expandByPoint(p.set(x, y + alto, z))
    })
    caja.getBoundingSphere(this.esfera).radius += 8
  }
}

/** Siembra árboles en el vivero dueño de `hojas`. Lo que devuelve se cuelga donde deban vivir. */
export function arboleda(hojas: THREE.Material, arboles: Arbol[]): THREE.Object3D {
  const s = new Siembra(arboles)
  ;(hojas.userData.vivero as Vivero).siembras.add(s)
  return s
}

/** Troncos a menos de `radio` de un punto, con su grueso: para que la gente los rodee. `firma` cambia cuando llegan o se van árboles. */
export const troncos = { firma: () => vivero?.siembras.size ?? 0, cerca: (x: number, z: number, radio: number) => vivero?.troncos(x, z, radio) ?? [] }
let vivero: Vivero | null = null

/** Color de un árbol común o, con `lila`, de una jacaranda en flor. */
export const follaje = (r: () => number, lila = false) => lila ? COLOR_JACARANDA.clone() : new THREE.Color().setHSL(.205 + r() * .1, .28 + r() * .17, .18 + r() * .125)

const VERTICE = /* glsl */`
  attribute vec4 pie, tinte; attribute vec3 forma; attribute float ve;
  uniform vec3 ojo, sol; uniform vec4 limites; uniform vec2 esferas[8]; uniform vec3 copas[8]; uniform float viento;
  varying vec3 vTinte, vCopa; flat varying vec3 vSol; flat varying vec4 vRasgo; varying vec2 vFunde;
  vec3 gira(vec3 v, float s) { float c = cos(forma.y); s *= sin(forma.y); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }
  vec3 escala, centro;
  void planta() {
    int e = int(forma.z);
    escala = vec3(forma.x, pie.w, forma.x); centro = pie.xyz + vec3(0., esferas[e].x * pie.w, 0.);
    vTinte = tinte.rgb; vRasgo = vec4(tinte.a, fract(forma.z), pie.w, float(e));
    // El sol en el espacio donde la copa es una esfera de radio 1
    vSol = gira(sol, -1.) / escala / copas[e].yzy;
    float lejania = distance(centro, ojo) * 10. / max(pie.w, 5.);
    // Un nivel termina de aparecer antes de que el otro empiece a irse: nunca se ve a través
    vFunde = 1. - smoothstep(limites.xz, limites.yw, vec2(lejania));
  }`
/** La sombra de cada árbol es un cuadro que mira al sol: sus propias hojas se consultan desde ese plano y no se manchan. */
const SOMBRA = /* glsl */`
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    worldPosition.xyz += sol * max(0., pie.w * .06 - dot(worldPosition.xyz - centro, sol));
  #endif
  #include <shadowmap_vertex>`
const TROZO = /* glsl */`
  uniform float calle; uniform vec3 copas[8];
  varying vec3 vTinte, vCopa; flat varying vec3 vSol; flat varying vec4 vRasgo; varying vec2 vFunde;
  float tono, cielo, esHoja; vec2 inclina;
  float trama(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  /** Cuánto sol atraviesa la copa hasta un punto, en el espacio donde es una esfera. */
  float rayo(vec3 p) {
    float a = dot(vSol, vSol), b = dot(p, vSol), c = dot(p, p) - 1., d = b * b - a * c;
    if (d <= 0.) return 1.;
    float q = sqrt(d), t = (q - b) / a, s = max(0., (-q - b) / a);
    return max(.1, exp(-2.6 * max(0., t - s)));
  }
  void pinta(inout vec4 k, float altura) {
    if (esHoja > .5) {
      // Las hojas claras tiran a amarillo y las de adentro a azul verdoso; las flores casi no cambian
      float flor = step(vTinte.g, vTinte.b);
      k.rgb = vTinte * mix(.42 + .62 * tono, .75 + .35 * tono, flor) * mix(mix(vec3(.86, .97, 1.1), vec3(1.16, 1.06, .74), smoothstep(.3, 1.7, tono)), vec3(1.), flor);
    } else {
      k.rgb = vec3(.225, .185, .15) * (.3 + .7 * tono);
      k.rgb = mix(k.rgb, vec3(.72, .7, .64) * (.72 + .28 * tono), step(altura + (tono - 1.) * .09, vRasgo.x));
    }
  }`
/** El sol se filtra por la copa y atraviesa las hojas que quedan a contraluz. */
const LUZ = THREE.ShaderChunk.lights_fragment_begin.replace(/(DirectionalLight directionalLight;[\s\S]*?)(RE_Direct\([^;]*;)/, `$1directLight.color *= rayo(vCopa_);
    $2
    if (esHoja > .5) {
      float contra = max(0., dot(-geometryViewDir, directLight.direction));
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.25, 1.2, .55) * RECIPROCAL_PI * (.38 * max(0., .35 - dot(geometryNormal, directLight.direction)) + .55 * contra * contra * contra * contra);
    }`)
const NOCHE = /* glsl */`#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .36) * calle * vRasgo.y * (.4 + .6 * cielo);`
const CIELO = /* glsl */`
  reflectedLight.indirectDiffuse *= .3 + .7 * cielo; reflectedLight.indirectSpecular *= .55 * cielo; reflectedLight.directSpecular *= .6;`
/** Orilla de las hojas: la cobertura del suavizado reparte el borde. */
const RECORTE = /* glsl */`
  diffuseColor.a = clamp((diffuseColor.a - .4) / max(fwidth(diffuseColor.a), .02) + .5, 0., 1.);
  if (diffuseColor.a < .02) discard;`
/** Las tres vistas horneadas más cercanas a la dirección de quien mira, y dónde cae el punto en cada una. */
const VISTAS = /* glsl */`
  flat varying ivec4 vCuadros; flat varying vec3 vPeso; varying vec4 vEn01; varying vec2 vEn2;
  vec3 direccion(vec2 c) { vec2 p = c / 7. * 2. - 1.; vec3 v = vec3(p.x + p.y, 0., p.x - p.y) * .5; v.y = 1. - abs(v.x) - abs(v.z); return normalize(v); }
  vec3 derecha(vec3 v) { return v.y > .9999 ? vec3(1., 0., 0.) : normalize(vec3(v.z, 0., -v.x)); }
  vec2 cae(vec3 o, vec3 d, vec2 c, float r) { vec3 v = direccion(c), x = derecha(v); o -= d * dot(o, v) / max(dot(d, v), .2); return vec2(dot(o, x), dot(o, cross(v, x))) / r * .5 + .5; }
  vec3 retrato(vec3 mira, vec2 esquina, float r, out vec3 d, out vec3 x, out vec3 y) {
    d = normalize(gira(mira, -1.) / escala); x = derecha(d); y = cross(d, x);
    vec3 o = (x * esquina.x + y * esquina.y) * r, h = d; h.y = max(h.y, 0.); h /= abs(h.x) + h.y + abs(h.z);
    vec2 g = (vec2(h.x + h.z, h.x - h.z) + 1.) * 3.5, a = min(floor(g), 6.), f = g - a, m = f.x > f.y ? vec2(1., 0.) : vec2(0., 1.);
    // Manda la vista más cercana: mezclarlas por igual borra las hojas
    vPeso = vec3(1. - max(f.x, f.y), abs(f.x - f.y), min(f.x, f.y)); vPeso *= vPeso * vPeso; vPeso /= vPeso.x + vPeso.y + vPeso.z; vCuadros = ivec4(a, m);
    vEn01 = vec4(cae(o, d, a, r), cae(o, d, a + m, r)); vEn2 = cae(o, d, a + 1., r);
    return o;
  }`
const LEE_VISTAS = /* glsl */`
  flat varying ivec4 vCuadros; flat varying vec3 vPeso; varying vec4 vEn01; varying vec2 vEn2;
  uniform mediump sampler2DArray texLejos, texLejosNor;
  vec3 hoja(vec2 en, ivec2 c) { vec2 p = (vec2(c) + clamp(en, .01, .99)) / 8.; return vec3(p.x, 1. - p.y, vRasgo.w); }`

type Lista = { malla: THREE.Mesh<THREE.InstancedBufferGeometry>; datos: THREE.InstancedInterleavedBuffer; n: number }

/** Todos los árboles de la ciudad. De cerca llevan ramas y racimos de hojas; a media distancia, menos racimos;
 * de lejos, un cuadro con el árbol retratado desde la dirección de la cámara. Reparte los niveles cada vez que la cámara se mueve. */
export class Vivero {
  readonly grupo = new THREE.Group()
  readonly hojas: THREE.MeshStandardMaterial
  readonly siembras = new Set<Siembra>()
  private racimos: THREE.MeshStandardMaterial; private lejos: THREE.MeshStandardMaterial
  private cerca: Lista[] = []; private media: Lista[] = []; private retratos: Lista | null = null; private sombras: Lista | null = null
  private esferas = ESPECIES.map(() => new THREE.Vector2()); private copas = ESPECIES.map(() => new THREE.Vector3(1, 1, 1))
  private vacia = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 0]), 1, 1, 1)
  private u
  private vista = new THREE.Matrix4(); private antes = new THREE.Matrix4(); private alcance = 0
  constructor(movil: boolean, calle: { value: number }) {
    vivero = this
    this.vacia.needsUpdate = true
    // Distancias donde se cruzan los niveles, para un árbol de 10 m
    const limites = movil ? new THREE.Vector4(17, 20, 62, 70) : new THREE.Vector4(38, 44, 126, 140)
    const t = () => ({ value: this.vacia as THREE.Texture })
    this.u = { calle, ojo: { value: new THREE.Vector3() }, sol: { value: new THREE.Vector3(0, 1, 0) }, viento: { value: 0 }, limites: { value: limites }, esferas: { value: this.esferas }, copas: { value: this.copas }, texRacimos: t(), texRacimosNor: t(), texLejos: t(), texLejosNor: t() }
    const material = (clave: string, compila: (s: THREE.WebGLProgramParametersWithUniforms) => void) => {
      const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .74, alphaToCoverage: true })
      m.customProgramCacheKey = () => 'arbol-' + clave
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, this.u)
        s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', SOMBRA)
        s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', NOCHE).replace('#include <aomap_fragment>', CIELO)
        compila(s)
      }
      return m
    }
    const conRamas = (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERTICE}
        attribute vec4 color; varying vec4 vMata; varying vec2 vEn; flat varying float vCapa;`)
        .replace('#include <beginnormal_vertex>', 'planta(); vec3 objectNormal = gira(normal / escala, 1.);')
        .replace('#include <begin_vertex>', `
          vec3 transformed = pie.xyz + gira(position * escala, 1.);
          transformed.xz += color.g * position.y * pie.w * .0035 * sin(viento * vec2(1.7, 1.3) + pie.xz * .31 + position.zx * 9.);
          vEn = vec2(uv.x, 1. - uv.y); vCapa = floor(color.b * 255. + .5); vMata = vec4(color.rg, position.y * pie.w, ve);
          vec3 copa = copas[int(vRasgo.w)]; vCopa = (position - vec3(0., copa.x, 0.)) / copa.yzy;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${TROZO}
        #define vCopa_ vCopa
        varying vec4 vMata; varying vec2 vEn; flat varying float vCapa; uniform mediump sampler2DArray texRacimos, texRacimosNor;`)
        .replace('#include <map_fragment>', `
          vec4 racimo = texture(texRacimos, vec3(vEn, vCapa));
          float puntos = trama(gl_FragCoord.xy);
          #ifdef CERCA
            if (puntos > vFunde.x * 2.) discard;
          #else
            if (puntos <= vFunde.x * 2. - 1. || puntos > vFunde.y * 2.) discard;
          #endif
          vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec2 ux = dFdx(vEn), uy = dFdy(vEn);
          diffuseColor.a = racimo.a;
          // La tarjeta vista de canto se borra
          if (vCapa < 5.5) diffuseColor.a *= smoothstep(.08, .36, abs(dot(normalize(cross(dx, dy)), normalize(vViewPosition))));
          ${RECORTE}
          // Todas las hojas cubren las mismas muestras del pixel: el árbol que estorba se aclara parejo y sin trama
          diffuseColor.a *= vMata.w;
          tono = 4. * racimo.r * racimo.r; cielo = vMata.x; esHoja = vMata.y;
          pinta(diffuseColor, vMata.z);`)
        .replace('#include <normal_fragment_maps>', `
          normal = normalize(vNormal);
          {
            inclina = (texture(texRacimosNor, vec3(vEn, vCapa)).ra * 2. - 1.) * (esHoja > .5 ? .62 : .8);
            vec3 T = dy * ux.y - dx * uy.y, B = dy * ux.x - dx * uy.x; float s = sign(ux.x * uy.y - ux.y * uy.x);
            normal = normalize(normal + (normalize(T + 1e-9) * inclina.x + normalize(B + 1e-9) * inclina.y) * s);
          }`)
        .replace('#include <lights_fragment_begin>', LUZ)
    }
    this.hojas = material('cerca', conRamas); this.racimos = material('media', conRamas)
    this.hojas.defines = { STANDARD: '', CERCA: '' }
    this.hojas.userData.vivero = this
    this.lejos = material('lejos', s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${VERTICE}${VISTAS}
        flat varying mat3 vMarco; flat varying vec3 vHacia; varying vec3 vPlano;`)
        .replace('#include <beginnormal_vertex>', 'planta(); vec3 objectNormal = vec3(0., 1., 0.);')
        .replace('#include <begin_vertex>', `
          vec3 d, ejeX, ejeY, copa = copas[int(vRasgo.w)]; vec2 esfera = esferas[int(vRasgo.w)];
          vec3 o = retrato(cameraPosition - centro, position.xy, esfera.y, d, ejeX, ejeY), transformed = centro + gira(o * escala, 1.);
          vMarco = mat3(viewMatrix) * mat3(gira(ejeX / escala, 1.), gira(ejeY / escala, 1.), gira(d / escala, 1.)) * pie.w;
          vPlano = o + vec3(0., esfera.x, 0.); vHacia = d; vCopa = (vPlano - vec3(0., copa.x, 0.)) / copa.yzy;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${TROZO}${LEE_VISTAS}
        flat varying mat3 vMarco; flat varying vec3 vHacia; varying vec3 vPlano; vec3 vCopa_; uniform mediump sampler2DArray texRacimos;`)
        .replace('#include <map_fragment>', `
          if (trama(gl_FragCoord.xy) <= vFunde.y * 2. - 1.) discard;
          vec3 h0 = hoja(vEn01.xy, vCuadros.xy), h1 = hoja(vEn01.zw, vCuadros.xy + vCuadros.zw), h2 = hoja(vEn2, vCuadros.xy + 1);
          vec4 k0 = texture(texLejos, h0, -.8), k1 = texture(texLejos, h1, -.8), k2 = texture(texLejos, h2, -.8); vec3 peso = vec3(k0.a, k1.a, k2.a) * vPeso;
          diffuseColor.a = peso.x + peso.y + peso.z;
          // El retrato es chico: el grano de las hojas sale de la carpeta tupida, que se empareja sola con la distancia
          float grano = texture(texRacimos, vec3(vEn01.xy * 1.6 + vTinte.rg * 31., 6.), -1.).r * 2. - 1.;
          // El tronco viene sin azul
          vec2 r = (k0.rb * peso.x + k1.rb * peso.y + k2.rb * peso.z) / max(diffuseColor.a, .001);
          if (r.y > r.x * .5) diffuseColor.a += 4. * grano * diffuseColor.a * (1. - diffuseColor.a);
          ${RECORTE}
          inclina = (texture(texLejosNor, h0).ra * vPeso.x + texture(texLejosNor, h1).ra * vPeso.y + texture(texLejosNor, h2).ra * vPeso.z) * 2. - 1.;
          // Los tonos vienen promediados: se les devuelve el contraste entre ramos
          tono = 4. * r.x * r.x; esHoja = step(r.x * .5, r.y); cielo = min(tono, 1.); if (esHoja > .5) tono = clamp(.95 + (tono - .72) * 1.25 + grano * 1.6, .1, 2.);
          // Altura del tronco: la del punto del eje que queda detrás
          vec3 copa = copas[int(vRasgo.w)]; float plano = length(vHacia.xz), altura = vPlano.y + vHacia.y * dot(vPlano.xz, -vHacia.xz) / max(plano * plano, .02);
          pinta(diffuseColor, max(altura, 0.) * vRasgo.z);
          // Punto de la copa que se ve, para saber cuánto sol le llega
          vec3 e = vHacia / copa.yzy; float a = dot(e, e), b = dot(vCopa, e), c = dot(vCopa, vCopa) - 1., q = b * b - a * c;
          vCopa_ = vCopa + e * ((q > 0. ? sqrt(q) : 0.) - b) / a * .92;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(vMarco * vec3(inclina, sqrt(max(.04, 1. - dot(inclina, inclina)))));')
        .replace('#include <lights_fragment_begin>', LUZ)
    })
    const pideTextura = (k: string) => leeTextura(`./pbr/${k}${movil ? '-chico' : ''}.ktx2`)
    this.listo = Promise.all([leeModelo('./modelos/arboles.glb'), ...['racimos', 'racimos-nor', 'lejos', 'lejos-nor'].map(pideTextura)]).then(([escena, ...tex]) => {
      ;(['texRacimos', 'texRacimosNor', 'texLejos', 'texLejosNor'] as const).forEach((k, i) => {
        const x = this.u[k].value = tex[i] as THREE.Texture
        if (i < 2) x.wrapS = x.wrapT = THREE.RepeatWrapping
        x.anisotropy = i < 2 ? 4 : 1
        x.needsUpdate = true
      })
      this.arma(escena as THREE.Group)
    })
  }
  /** Se cumple cuando los modelos y sus texturas ya están en la escena. */
  readonly listo: Promise<void>

  private arma(escena: THREE.Group) {
    const lista = (g: THREE.BufferGeometry, material: THREE.Material) => {
      const forma = new THREE.InstancedBufferGeometry(), datos = new THREE.InstancedInterleavedBuffer(new Float32Array(64 * DATOS), DATOS)
      forma.index = g.index
      Object.assign(forma.attributes, g.attributes)
      const malla = new THREE.Mesh(forma, material)
      malla.frustumCulled = false; malla.receiveShadow = true; malla.matrixAutoUpdate = false
      this.grupo.add(malla)
      const l: Lista = { malla, datos, n: 0 }
      this.liga(l)
      return l
    }
    ESPECIES.forEach((k, i) => {
      const de = (n: string) => (escena.getObjectByName(n) as THREE.Mesh)
      const { copa, esfera } = de(k).userData as { copa: [number, number, number]; esfera: [number, number] }
      this.copas[i].set(...copa); this.esferas[i].set(...esfera)
      this.cerca.push(lista(de(k).geometry, this.hojas)); this.media.push(lista(de(k + '_media').geometry, this.racimos))
    })
    const cuadro = new THREE.PlaneGeometry(2, 2)
    this.retratos = lista(cuadro, this.lejos)
    const s = this.sombras = lista(cuadro, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false })), d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
    d.onBeforeCompile = p => {
      Object.assign(p.uniforms, this.u)
      p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>${VERTICE}${VISTAS}`)
        .replace('#include <begin_vertex>', 'planta(); vec3 d, x, y, transformed = centro + gira(retrato(sol, position.xy, esferas[int(vRasgo.w)].y, d, x, y) * escala, 1.);')
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nflat varying vec4 vRasgo;${LEE_VISTAS}`)
        .replace('#include <map_fragment>', `
          bool a = vPeso.x >= max(vPeso.y, vPeso.z), b = vPeso.y > vPeso.z;
          if (texture(texLejos, a ? hoja(vEn01.xy, vCuadros.xy) : b ? hoja(vEn01.zw, vCuadros.xy + vCuadros.zw) : hoja(vEn2, vCuadros.xy + 1)).a < .4) discard;`)
    }
    // Solo existe para el mapa de sombras
    s.malla.customDepthMaterial = d; s.malla.castShadow = true; s.malla.receiveShadow = false
    s.malla.onBeforeShadow = () => { s.malla.geometry.instanceCount = s.n }
    s.malla.onBeforeRender = () => { s.malla.geometry.instanceCount = 0 }
    this.antes.identity()
  }
  private liga(l: Lista) {
    l.datos.setUsage(THREE.DynamicDrawUsage)
    const g = l.malla.geometry
    ;([['pie', 4, 0], ['forma', 3, 4], ['tinte', 4, 7], ['ve', 1, VE]] as const).forEach(([k, n, en]) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(l.datos, n, en)))
  }
  private pon(l: Lista, de: Float32Array, i: number, ve = 1) {
    let a = l.datos.array as Float32Array
    if ((l.n + 1) * DATOS > a.length) {
      const nuevo = new Float32Array(a.length * 2)
      nuevo.set(a)
      l.malla.geometry.dispose()
      l.datos = new THREE.InstancedInterleavedBuffer(nuevo, DATOS)
      this.liga(l)
      a = nuevo
    }
    for (let k = 0, en = l.n++ * DATOS, s = i * DATOS; k < DATOS; k++) a[en + k] = k === VE ? ve : de[s + k]
  }
  private sube(l: Lista) {
    l.malla.visible = l.n > 0
    l.malla.geometry.instanceCount = l.n
    l.datos.clearUpdateRanges()
    l.datos.addUpdateRange(0, l.n * DATOS)
    l.datos.needsUpdate = true
  }
  /** Siembras que cuelgan de la escena y se ven. Las que salieron de ella se olvidan. */
  private vivas() {
    return [...this.siembras].filter(s => {
      let ver = s.visible, p: THREE.Object3D = s
      while (p.parent) { p = p.parent; ver &&= p.visible }
      if (p instanceof THREE.Scene) { s.puesta = true; return ver }
      if (s.puesta) this.siembras.delete(s)
      return false
    })
  }

  troncos(x: number, z: number, radio: number) {
    const r: [x: number, z: number, grueso: number][] = []
    for (const s of this.vivas()) {
      if (Math.hypot(s.esfera.center.x - x, s.esfera.center.z - z) > s.esfera.radius + radio) continue
      for (let i = 0; i < s.n; i++) {
        const [a, , c, alto] = s.datos.subarray(i * DATOS, i * DATOS + 4)
        if (Math.hypot(a - x, c - z) < radio) r.push([a, c, Math.floor(s.datos[i * DATOS + 6]) === SETO ? s.datos[i * DATOS + 4] * this.copas[SETO].y : .08 + alto * .028])
      }
    }
    return r
  }
  /** Cuánto se ve un árbol: el que envuelve la cámara o se le atraviesa enfrente desaparece entero, con un tramo corto de transición. */
  private estorba(ojo: THREE.Vector3, mira: THREE.Vector3, v: Float32Array, o: number, copa: THREE.Vector3) {
    const alto = v[o + 3], rh = v[o + 4] * copa.y, rv = alto * copa.z, x = (ojo.x - v[o]) / rh, y = (ojo.y - v[o + 1] - alto * copa.x) / rv, z = (ojo.z - v[o + 2]) / rh
    const a = mira.x / rh, b = mira.y / rv, c = mira.z / rh
    // Lo bajo no estorba la vista: solo se aparta si la cámara lo toca
    const t = alto < 2.6 ? 0 : THREE.MathUtils.clamp(-(x * a + y * b + z * c) / (a * a + b * b + c * c), 0, DESPEJE)
    // En cuartos, que son las muestras de cada pixel: un valor intermedio lo repartiría en puntos
    return Math.round(THREE.MathUtils.smoothstep((Math.hypot(x + a * t, y + b * t, z + c * t) - 1) * (rh + rv) / 2 - t * .12, 1, 1.25) * 4) / 4
  }

  /** Reparte los árboles que ve la cámara. `ojo` es la posición aparente, que en plano queda más cerca que la real. */
  mira(camara: THREE.PerspectiveCamera, ojo: THREE.Vector3, cambio: boolean) {
    // Mientras carga, solo anota qué siembras ya están en la escena, para olvidar las que salgan
    if (!this.retratos) { this.vivas(); return }
    camara.updateMatrixWorld()
    this.vista.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse)
    if (!cambio && this.vista.equals(this.antes) && this.alcance === this.siembras.size) return
    this.antes.copy(this.vista)
    this.u.ojo.value.copy(ojo)
    const cono = new THREE.Frustum().setFromProjectionMatrix(this.vista), planos = cono.planes, { x: a, y: b, z: c, w: d } = this.u.limites.value, cercanos: [number, Float32Array, number, number][] = [], frente = camara.getWorldDirection(new THREE.Vector3())
    for (const l of [...this.cerca, ...this.media, this.retratos]) l.n = 0
    for (const s of this.vivas()) {
      if (!cono.intersectsSphere(s.esfera)) continue
      const v = s.datos
      siguiente: for (let i = 0; i < s.n; i++) {
        const o = i * DATOS, x = v[o], alto = v[o + 3], e = Math.floor(v[o + 6]), y = v[o + 1] + alto * this.esferas[e].x, z = v[o + 2], r = Math.max(alto, v[o + 4]) * this.esferas[e].y
        for (const p of planos) if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) continue siguiente
        const l = Math.hypot(x - ojo.x, y - ojo.y, z - ojo.z) * 10 / Math.max(alto, 5)
        const ve = Math.abs(x - ojo.x) + Math.abs(z - ojo.z) < 34 ? this.estorba(ojo, frente, v, o, this.copas[e]) : 1
        if (!ve) continue
        if (l < b) cercanos.push([l, v, i, ve])
        if (l > a && l < d) this.pon(this.media[e], v, i, ve)
        if (l > c) this.pon(this.retratos, v, i)
      }
    }
    // De cerca a lejos, para no pintar lo que otra copa ya tapa
    cercanos.sort((p, q) => p[0] - q[0])
    for (const [, v, i, ve] of cercanos) this.pon(this.cerca[Math.floor(v[i * DATOS + 6])], v, i, ve)
    for (const l of [...this.cerca, ...this.media, this.retratos]) this.sube(l)
    this.alcance = this.siembras.size
  }
  /** Junta los que dan sombra dentro del cuadro de luz, de media anchura `medida`. */
  sombrea(sol: THREE.Vector3, centro: THREE.Vector3, medida: number) {
    this.u.sol.value.copy(sol)
    const l = this.sombras
    if (!l) return
    const u = new THREE.Vector3(sol.z, 0, -sol.x).normalize(), w = new THREE.Vector3().crossVectors(sol, u), p = new THREE.Vector3(), dentro = (r: number) => Math.abs(p.dot(u)) < medida + r && Math.abs(p.dot(w)) < medida + r
    l.n = 0
    for (const s of this.vivas()) {
      p.copy(s.esfera.center).sub(centro)
      if (!dentro(s.esfera.radius)) continue
      for (let i = 0; i < s.n; i++) { p.fromArray(s.datos, i * DATOS).sub(centro); if (dentro(s.datos[i * DATOS + 3])) this.pon(l, s.datos, i) }
    }
    this.sube(l)
  }
  /** Mece las hojas. Solo se llama cuando algo más ya obliga a dibujar. */
  sopla(segundos: number) { this.u.viento.value = (this.u.viento.value + segundos) % 628.3185 }
}
