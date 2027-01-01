import * as THREE from 'three'
import { azar } from './datos'
import { leeTextura } from './recursos'

/** Una sola textura periódica para la ciudad. Canales de grano, poros y manchas,
 * con mipmaps para que las superficies finas no centelleen al mover la cámara. */
function creaTextura() {
  const n = 256, r = azar(1828), datos = new Uint8Array(n * n * 4)
  for (const [canal, paso] of [1, 4, 16, 64].entries()) {
    const lado = n / paso, malla = Float32Array.from({ length: lado * lado }, r)
    const muestra = (x: number, y: number) => malla[(y % lado) * lado + x % lado]
    const suave = (t: number) => t * t * (3 - 2 * t)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.floor(i / paso), y = Math.floor(j / paso), u = suave(i / paso - x), v = suave(j / paso - y)
      const a = muestra(x, y) * (1 - u) + muestra(x + 1, y) * u
      const b = muestra(x, y + 1) * (1 - u) + muestra(x + 1, y + 1) * u
      datos[(j * n + i) * 4 + canal] = 255 * (a * (1 - v) + b * v)
    }
  }
  const t = new THREE.DataTexture(datos, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

const grano = creaTextura()

/** Texturas de materiales reales, CC0 de Poly Haven, en metros. `pipeline/materiales/preparar.py` las arma.
 * Detalle: RGB es el color entre su promedio (0.5 es neutro) y A la rugosidad. Normal: R es x y A es y. */
export const CAPA = { asfalto: 0, concreto: 1, tierra: 2, pasto: 3, cantera: 4, aplanado: 5, cemento: 6, seco: 7 } as const
function neutra(datos: number[]) {
  const t = new THREE.DataArrayTexture(new Uint8Array(datos), 1, 1, 1)
  t.needsUpdate = true
  return t
}
// Mientras llegan, un pixel liso
const detalle: { value: THREE.Texture } = { value: neutra([128, 128, 128, 217]) }, normales: { value: THREE.Texture } = { value: neutra([128, 128, 128, 128]) }
export async function cargaMateriales(chico: boolean, anisotropy: number) {
  const [d, n] = await Promise.all(['detalle', 'normal'].map(k => leeTextura(`./pbr/${k}${chico ? '-chico' : ''}.ktx2`)))
  for (const t of [d, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy; t.needsUpdate = true }
  detalle.value = d; normales.value = n
}

/** Proyección métrica continua entre bloques, sin guardar UV en cada edificio.
 * El material deja en `rugosidad`, `metalico` y `grano` (inclinación en el plano) lo que leyó de `real()`. */
export function conTextura(s: THREE.WebGLProgramParametersWithUniforms) {
  s.uniforms.granoUrbano = { value: grano }
  s.uniforms.texDetalle = detalle
  s.uniforms.texNormal = normales
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMetro, vCara;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vMetro = (modelMatrix * vec4(position, 1.)).xyz;
      vCara = mat3(modelMatrix) * normal;`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    uniform sampler2D granoUrbano;
    uniform mediump sampler2DArray texDetalle, texNormal;
    varying vec3 vMetro, vCara;
    float rugosidad = .92, metalico = 0.;
    vec2 grano = vec2(0.);
    vec2 planoMetrico() {
      if (abs(vCara.y) > .75) return vMetro.xz;
      vec2 eje = normalize(vec2(-vCara.z, vCara.x)), gira = fwidth(eje);
      // En lo redondo el eje cambiaría a cada pixel y la piedra se correría en rayas: ahí va por gajos
      if (gira.x + gira.y > 2e-5) { float gajo = (floor(atan(eje.y, eje.x) * 2.546479) + .5) * .3926991; eje = vec2(cos(gajo), sin(gajo)); }
      return vec2(dot(vMetro.xz, eje), vMetro.y);
    }
    float moteado(vec2 p) {
      vec4 fino = texture2D(granoUrbano, p * .15) - .5;
      vec4 grueso = texture2D(granoUrbano, p.yx * .037) - .5;
      return dot(fino, vec4(.34,.2,.13,.09)) + dot(grueso, vec4(.06,.09,.12,.18));
    }
    float hashPiedra(vec2 p) {
      vec3 a = fract(p.xyx * vec3(.1031,.103,.0973));
      a += dot(a, a.yzx + 33.33);
      return fract((a.x + a.y) * a.z);
    }
    struct Real { vec3 tono; float rugosidad; vec2 grano; };
    /** Lee una capa que mide \`lado\` metros. Una segunda lectura girada, por manchones, disimula la repetición. */
    Real real(float capa, vec2 p, float lado) {
      vec2 u = p / lado, v = mat2(.8, .6, -.6, .8) * p / (lado * 1.37) + .37;
      float m = smoothstep(.4, .6, texture2D(granoUrbano, p / 71.).b);
      vec4 k = mix(texture(texDetalle, vec3(u, capa)), texture(texDetalle, vec3(v, capa)), m);
      // La imagen baja al crecer v, y el verde de la normal apunta hacia arriba de la imagen
      vec2 n = (texture(texNormal, vec3(u, capa)).ra * 2. - 1.) * vec2(1., -1.), w = (texture(texNormal, vec3(v, capa)).ra * 2. - 1.) * vec2(1., -1.);
      return Real(4. * k.rgb * k.rgb, k.a, mix(n, mat2(.8, -.6, .6, .8) * w, m));
    }
    /** El asfalto trae grietas: solo se dejan ver en algunos manchones. */
    vec3 agrietado(Real r, vec2 p) { return mix(max(r.tono, vec3(.8)), r.tono, smoothstep(.56, .7, texture2D(granoUrbano, p / 83. + .2).b)); }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rugosidad, .04, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalico;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 haciaFuera = normalize(vCara);
        bool echado = abs(haciaFuera.y) > .75;
        vec3 ejeU = echado ? vec3(1., 0., 0.) : normalize(vec3(-haciaFuera.z, 0., haciaFuera.x)), ejeV = echado ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
        normal = normalize(normal + mat3(viewMatrix) * (ejeU * grano.x + ejeV * grano.y));
      }`)
}
