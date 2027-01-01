import { conTextura } from './textura'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { conHuecos, conHuecosLejos, rotulos } from './fachadas'

/** Barrotes de balcón con fondo transparente. */
function herreria() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 64, 6); g.fillRect(0, 56, 64, 5)
  for (let k = 0; k < 4; k++) { g.fillRect(k * 16 + 6, 0, 4, 64); g.beginPath(); g.arc(k * 16 + 8, 34, 6, 0, 7); g.fill() }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** Cuánto se alejó la cámara al aplanar la vista; los materiales que miden distancia la dividen entre esto. */
export const lente = { value: 1 }
/** Orillas del Bosque Cuauhtémoc, que tiene tierra seca, pasto ralo y troncos encalados: normal hacia adentro (x, z) y distancia. */
const ORILLAS = [[0.1702, -0.9854, 434.7], [-0.9807, -0.1955, 1512.6], [-0.6954, 0.7186, 752.3], [0.9853, 0.1711, -1138]]
export const dentroDelBosque = (x: number, z: number) => ORILLAS.every(([a, b, c]) => a * x + b * z + c > 0)
/** GLSL: metros hacia adentro del bosque. */
export const BOSQUE = `float bosque(vec2 p) { return ${ORILLAS.map(([a, b, c]) => `dot(p, vec2(${a.toFixed(4)}, ${b.toFixed(4)})) + ${c.toFixed(1)}`).reduce((s, d) => `min(${s}, ${d})`)}; }`

export function materiales(anisotropy: number) {
  const letras = rotulos(anisotropy), base = { emissive: '#fff', emissiveIntensity: 0 }
  const fachada = new THREE.MeshStandardMaterial({ ...base, vertexColors: true, side: THREE.DoubleSide })
  const liso = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const reja = new THREE.MeshStandardMaterial({ map: herreria(), alphaTest: 0.35, vertexColors: true, side: THREE.DoubleSide })
  const tinaco = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 })
  const pintura = new THREE.MeshStandardMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  // Cajas lejanas: la escala de cada instancia decide cuántas ventanas caben en cada cara.
  const caja = new THREE.MeshStandardMaterial(base)
  caja.onBeforeCompile = conHuecosLejos
  // Luz cálida de la calle sobre los muros, más fuerte en la planta baja
  const calle = { value: 0 }
  fachada.onBeforeCompile = s => {
    conTextura(s)
    s.uniforms.calle = calle
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float calle;')
    conHuecos(s, letras)
  }
  liso.onBeforeCompile = s => {
    conTextura(s)
    s.uniforms.calle = calle
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTecho;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTecho = uv;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTecho; uniform float calle;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 metro = planoMetrico();
        bool techado = vCara.y > .85;
        diffuseColor.rgb *= 1. + moteado(metro) * (techado ? .6 : .32);
        Real aplanado = real(techado ? 6. : 5., metro, techado ? 2.4 : 1.7);
        diffuseColor.rgb *= mix(vec3(1.), aplanado.tono, .9);
        rugosidad = .3 + .68 * aplanado.rugosidad;
        grano = aplanado.grano * (techado ? 1. : 1.5);
        // Los toldos son de lona lisa
        if (vColor.a < .2) { diffuseColor.rgb = vColor.rgb * (.94 + .12 * texture2D(granoUrbano, metro * .6).b); rugosidad = .85; grano = vec2(0.); }
        if (vCara.y > .85 && vColor.a < .9 && vColor.a > .2) {
          // vTecho va en metros sobre el lado más largo del edificio
          vec2 paso = fwidth(vTecho);
          float cercano = 1. - smoothstep(.12, .5, max(paso.x, paso.y));
          vec4 lluvia = texture2D(granoUrbano, vTecho / 26. + hashPiedra(floor(vColor.rg * 90.)));
          if (vColor.a < .6) {
            // Lámina acanalada, traslapes y tragaluces
            float canal = sin(vTecho.x * 15.7), traslape = smoothstep(.05 + paso.y, 0., abs(fract(vTecho.y / 6.1) - .5) * 6.1);
            diffuseColor.rgb *= .93 + .16 * lluvia.b + cercano * (.13 * canal - .2 * traslape);
            vec2 hoja = floor(vTecho / vec2(1.06, 6.1));
            float claro = step(mod(hoja.x, 9.), .5) * step(.35, hashPiedra(hoja + 3.));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .79, .8), claro * .6);
          } else {
            // Rollos de impermeabilizante, escurrimientos y parches
            float rollo = smoothstep(.035 + paso.y, 0., abs(fract(vTecho.y / 1.02) - .5) * 1.02);
            diffuseColor.rgb *= .8 + .3 * lluvia.b + .12 * lluvia.g - cercano * .1 * rollo;
            // En las rojas las manchas se notan la mitad
            float roja = smoothstep(1.25, 1.7, diffuseColor.r / max(diffuseColor.b, .01));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .3, .27), (.34 - .19 * roja) * smoothstep(.56, .8, lluvia.a * .55 + lluvia.b * .5));
          }
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float haciaArriba = inverseTransformDirection(normal, viewMatrix).y;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .6, .3) * calle * (vColor.a < .2 ? .16 : .05 * step(haciaArriba, .5));`)
  }
  // Postes de concreto. La lámpara lleva un color mayor que 1 y prende de noche.
  const poste = new THREE.MeshStandardMaterial({ vertexColors: true })
  poste.onBeforeCompile = s => {
    s.uniforms.calle = calle
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float calle;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.r > 1.2 ? vec3(1.6, 1.15, .66) * calle : diffuseColor.rgb * vec3(1., .66, .36) * calle * .16;')
  }
  pintura.onBeforeCompile = s => {
    s.uniforms.calle = calle
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float calle;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .3) * calle * .4;')
  }
  // Un pixel de cable pesa mucho de lejos, así que se desvanece
  const cable = new THREE.LineBasicMaterial({ color: '#23262a', transparent: true, depthWrite: false })
  cable.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLejos;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvLejos = -mvPosition.z;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLejos;').replace('#include <opaque_fragment>', 'diffuseColor.a *= .8 * (1. - smoothstep(35., 230., vLejos));\nif (diffuseColor.a < .01) discard;\n#include <opaque_fragment>')
  }
  return { calle, fachada, liso, reja, tinaco, caja, pintura, poste, cable }
}

/** Tinaco de azotea sobre su base, negro o claro. */
export function formaTinaco(cuerpo = '#2c2b2c') {
  // Cuerpo, hombro redondo y tapa. Hay miles, así que lleva pocos lados
  const perfil = [[.54, .45], [.56, 1.34], [.3, 1.6], [0, 1.68]].map(([r, y]) => new THREE.Vector2(r, y))
  const g = mergeGeometries([new THREE.LatheGeometry(perfil, 8), new THREE.BoxGeometry(1.1, 0.45, 1.1).translate(0, 0.22, 0)])
  const n = g.attributes.position.count, base = n - 24, c = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) new THREE.Color(i < base ? cuerpo : '#c2b6a8').toArray(c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

/** Vértices con un color por pieza. */
function tenida(g: THREE.BufferGeometry, color: string, fuerza = 1) {
  g = g.index ? g.toNonIndexed() : g
  g.deleteAttribute('uv')
  const k = new THREE.Color(color).multiplyScalar(fuerza).toArray()
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => k).flat(), 3))
  return g
}

/** Poste de luz de concreto con cruceta, transformador chico y brazo hacia la calle (+x). */
export function formaPoste() {
  return mergeGeometries([
    tenida(new THREE.CylinderGeometry(0.085, 0.15, 7.7, 7).translate(0, 3.85, 0), '#b9b2a6'),
    tenida(new THREE.BoxGeometry(1.05, 0.09, 0.09).translate(0, 7.35, 0), '#8c8578'),
    tenida(new THREE.CylinderGeometry(0.025, 0.03, 1.7, 5).rotateZ(-1.32).translate(0.86, 6.5, 0), '#a7abad'),
    tenida(new THREE.BoxGeometry(0.6, 0.1, 0.22).translate(1.85, 6.72, 0), '#8f9496'),
    tenida(new THREE.BoxGeometry(0.44, 0.04, 0.16).translate(1.87, 6.65, 0), '#ffffff', 1.4),
  ])
}
