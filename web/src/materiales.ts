import { conTextura } from './textura'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TIENDAS } from './colores'
import { azar } from './datos'

/** Cuatro por cuatro vanos: ventana con marco, balcón y algunas luces de noche. */
function texturas(anisotropy: number) {
  const n = 4, s = 128, r = azar(1828)
  const [dia, noche, cristales] = [0, 1, 2].map(() => {
    const c = document.createElement('canvas')
    c.width = c.height = n * s
    return c
  })
  const g = dia.getContext('2d')!, e = noche.getContext('2d')!, v = cristales.getContext('2d')!
  v.fillStyle = '#000'
  v.fillRect(0, 0, n * s, n * s)
  v.fillStyle = '#fff'
  g.fillStyle = '#fff'
  g.fillRect(0, 0, n * s, n * s)
  e.fillStyle = '#000'
  e.fillRect(0, 0, n * s, n * s)
  const rect = (color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(x, y, w, h) }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * s, y = j * s
    rect('#e9ddd2', x, y, s, 7)
    rect('#c9b3a4', x, y + 7, s, 3)
    if (j === 2 || j === 3) {
      // Bandas más horizontales de las construcciones recientes. La
      // mitad superior del atlas queda reservada para ventanas verticales.
      const abierto = j === 3, w = abierto ? 108 : 78, a = x + (s - w) / 2
      rect('#c4b9b0', a - 3, y + 29, w + 6, 70)
      rect('#404348', a, y + 32, w, 63)
      const cristal = g.createLinearGradient(0, y + 32, 0, y + 95)
      cristal.addColorStop(0, '#4a5861')
      cristal.addColorStop(.21, ['#90acbb', '#adb9bc', '#8a9895', '#8499a5'][i])
      cristal.addColorStop(.6, '#526373')
      cristal.addColorStop(1, '#343c43')
      const n = abierto ? 3 : 2
      for (let k = 0; k < n; k++) {
        const b = a + 2 + k * w / n
        g.fillStyle = cristal
        g.fillRect(b, y + 35, w / n - 4, 57)
        v.fillRect(b, y + 35, w / n - 4, 57)
        if ((k + i) % 3 === 0) rect('#d0c5b5', b, y + 35, w / n - 4, i === 0 ? 35 : 13)
        if ((i + j) % 3 === 0 || i === 3 && k < 2) {
          e.fillStyle = i === 3 ? '#ffe4b0' : '#efb572'
          e.fillRect(b, y + 35, w / n - 4, 57)
        }
      }
      rect('#eeeeea', a - 4, y + 97, w + 8, 4)
      rect('#887b71', a - 4, y + 101, w + 8, 2)
      continue
    }
    rect('#f7efe6', x + 38, y + 30, 52, 88)
    rect('#92766a', x + 41, y + 33, 46, 85)
    const cristal = g.createLinearGradient(x, y + 37, x + 24, y + 115)
    cristal.addColorStop(0, '#393a40')
    cristal.addColorStop(.25, ['#94a9b4', '#7b8d92', '#98908b', '#727274'][(i + j * 3) % 4])
    cristal.addColorStop(.68, '#594d47')
    cristal.addColorStop(1, '#352e2b')
    g.fillStyle = cristal
    g.fillRect(x + 45, y + 37, 38, 78)
    v.fillRect(x + 45, y + 37, 18, 25); v.fillRect(x + 66, y + 37, 17, 25)
    v.fillRect(x + 45, y + 65, 18, 50); v.fillRect(x + 66, y + 65, 17, 50)
    if ((i + j * 2) % 3 === 0) {
      rect('#b4a295', x + 45, y + 38, 7, 76)
      rect('#b4a295', x + 77, y + 38, 6, 76)
    }
    rect('#ad9483', x + 34, y + 25, 60, 4)
    rect('#fff3e0', x + 33, y + 22, 62, 4)
    rect('#7d6a60', x + 63, y + 37, 3, 78)
    rect('#7d6a60', x + 45, y + 62, 38, 3)
    rect('#cbb5a6', x + 32, y + 116, 64, 5)
    if (r() < 0.36) {
      const brillo = e.createLinearGradient(0, y + 37, 0, y + 115)
      brillo.addColorStop(0, ['#ffc46b', '#ffb050', '#ffe0a8'][Math.floor(r() * 3)])
      brillo.addColorStop(1, '#8a5426')
      e.fillStyle = brillo
      e.fillRect(x + 45, y + 37, 17, 78)
      e.fillRect(x + 66, y + 37, 17, 78)
    }
  }
  return [dia, noche, cristales].map(c => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = anisotropy
    return t
  })
}

/** Planta baja: ocho vanos por fila. Dos filas de casa de colonia y dos del centro. */
function plantaBaja(anisotropy: number) {
  const W = 128, H = 256, r = azar(1541)
  const lienzos = [0, 1, 2].map(() => {
    const c = document.createElement('canvas')
    c.width = W * 8; c.height = H * 4
    return c
  })
  const g = lienzos[0].getContext('2d')!, e = lienzos[1].getContext('2d')!, v = lienzos[2].getContext('2d')!
  v.fillStyle = '#000'; v.fillRect(0, 0, W * 8, H * 4); v.fillStyle = '#fff'
  g.fillStyle = '#fff'; g.fillRect(0, 0, W * 8, H * 4)
  e.fillStyle = '#000'; e.fillRect(0, 0, W * 8, H * 4)
  for (let f = 0; f < 4; f++) for (let c = 0; c < 8; c++) {
    const X = c * W, Y = f * H, centro = f > 1, azarDe = <T>(l: T[]) => l[Math.floor(r() * l.length)]
    const rect = (k: string, x: number, y: number, w: number, h: number) => { g.fillStyle = k; g.fillRect(X + x, Y + y, w, h) }
    const luz = (k: string, x: number, y: number, w: number, h: number) => { e.fillStyle = k; e.fillRect(X + x, Y + y, w, h) }
    // Guardapolvo y remate del piso
    rect(centro ? '#c69a8b' : '#d9d0c8', 0, 214, W, 42)
    rect('#b79e92', 0, 212, W, 2)
    if (centro) { rect('#eadccf', 0, 0, W, 9); rect('#c9b3a4', 0, 9, W, 3) }
    const marco = (x: number, y: number, w: number) => { if (centro) { rect('#f4e6db', x - 9, y - 11, w + 18, 256 - y + 11); rect('#cdb6a7', x - 2, y - 2, w + 4, 2) } }
    if (TIENDAS[f].includes(c)) {
      marco(16, 74, 96)
      rect('#3a3330', 16, 74, 96, 182)
      const fondo = azarDe(['#a34a3c', '#2f6b5a', '#d3a845', '#3b5f91', '#f1ebe0', '#7c3f56'])
      rect(fondo, 14, 50, 100, 20)
      g.fillStyle = fondo === '#f1ebe0' ? '#503729' : '#fff4de'
      g.font = 'bold 12px sans-serif'
      g.textAlign = 'center'
      g.fillText((centro ? ['CAFÉ','LIBROS','PAN','FLORES','HELADOS','ARTE','ÓPTICA','DULCES'] : ['ABARROTES','FARMACIA','LAVANDERÍA','ESTÉTICA','TALLER','PAPELERÍA','TORTILLERÍA','CARNICERÍA'])[(c + 3 * f) % 8], X + 64, Y + 65, 90)
      if (r() < 0.3) {
        // Cortina metálica cerrada
        for (let k = 0; k < 22; k++) rect(k % 2 ? '#9a9a98' : '#b7b6b2', 16, 74 + k * 8.3, 96, 8.3)
      } else {
        rect('#6d6a66', 20, 80, 52, 132)
        v.fillRect(X + 20, Y + 80, 52, 132); v.fillRect(X + 78, Y + 80, 30, 176)
        rect('#8d8780', 20, 80, 52, 40)
        for (let k = 0; k < 12; k++) rect(azarDe(['#c8584a', '#e0b74f', '#5e8f7c', '#d9d2c6', '#5676a5', '#c98aa0']), 23 + (k % 4) * 12, 128 + Math.floor(k / 4) * 27, 9, 20)
        rect('#54504c', 78, 80, 30, 176)
        for (let k = 0; k < 3; k++) rect('#372f28', 20, 149 + k * 27, 52, 4)
        rect('#d6c4a0', 81, 148, 2, 22)
        rect('#90a6af', 78, 80, 30, 39)
        luz('#edb470', 20, 80, 52, 132)
        for (let k = 0; k < 3; k++) luz('#442d1e', 20, 149 + k * 27, 52, 4)
        luz('#d99a55', 78, 80, 30, 176)
      }
    } else if ((centro && (f === 2 ? c === 0 || c === 6 : c === 3)) || (!centro && (c === 0 || c === 5))) {
      // Portón: de madera en el centro, de herrería en las colonias
      const x = centro ? 26 : 10, w = centro ? 76 : 108, y = centro ? 52 : 84, k = centro ? azarDe(['#6b4531', '#5c3b2b', '#75503a']) : azarDe(['#8b8f8d', '#5f6b66', '#7a4a3c', '#e2ded6'])
      marco(x, y, w)
      rect(k, x, y, w, 256 - y)
      g.globalAlpha = 0.35
      rect('#1d1310', x + w / 2 - 1, y, 2, 256 - y)
      for (let a = 0; a < 2; a++) for (let b = 0; b < 4; b++) {
        const px = x + 6 + a * w / 2, py = y + 8 + b * (240 - y) / 4, pw = w / 2 - 12, ph = (240 - y) / 4 - 9
        rect('#1d1310', px, py, pw, 2); rect('#1d1310', px, py, 2, ph); rect('#fff1e0', px, py + ph, pw, 2)
      }
      g.globalAlpha = 1
    } else if (!centro && (c === 1 || c === 4)) {
      const k = azarDe(['#6e4c3a', '#d8d2c8', '#56645f'])
      rect('#e9e2d8', 40, 90, 48, 166)
      rect(k, 45, 96, 38, 160)
      rect('#4a4644', 51, 104, 11, 60); rect('#4a4644', 66, 104, 11, 60)
    } else {
      // Ventana con reja
      const y = centro ? 66 : 104, h = centro ? 132 : 78, x = centro ? 38 : 30, w = centro ? 52 : 68
      rect(centro ? '#f4e6db' : '#eee7dd', x - 8, y - 9, w + 16, h + 18)
      rect('#5b4a44', x, y, w, h)
      rect('#857468', x + w / 2 - 1, y, 3, h)
      rect('#8f9a9c', x + 3, y + 3, w / 2 - 6, h * 0.4)
      for (let k = 0; k <= w; k += 7) { rect('#2f2a28', x + k, y, 1.6, h); v.fillRect(X + x + k + 1.6, Y + y, Math.min(5.4, w - k), h) }
      for (const k of [0.08, 0.5, 0.92]) rect('#2f2a28', x, y + h * k, w, 2)
      rect('#cbb5a6', x - 10, y + h + 9, w + 20, 5)
      if (r() < 0.4) {
        luz('#d98f45', x, y, w, h)
        luz('#ffc47a', x + 4, y + h * 0.1, w - 8, h * 0.5)
        for (let k = 0; k <= w; k += 7) luz('#000', x + k, y, 1.6, h)
      }
    }
  }
  return lienzos.map(c => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.anisotropy = anisotropy
    return t
  })
}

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
/** GLSL: metros hacia adentro del Bosque Cuauhtémoc, que tiene tierra seca, pasto ralo y troncos encalados. */
export const BOSQUE = 'float bosque(vec2 p) { return min(min(min(dot(p, vec2(0.1702, -0.9854)) + 434.7, dot(p, vec2(-0.9807, -0.1955)) + 1512.6), dot(p, vec2(-0.6954, 0.7186)) + 752.3), dot(p, vec2(0.9853, 0.1711)) + -1138.0); }'

export function materiales(anisotropy: number) {
  const [map, emissiveMap, cristales] = texturas(anisotropy)
  const base = { map, emissiveMap, emissive: '#fff', emissiveIntensity: 0 }
  const fachada = new THREE.MeshStandardMaterial({ ...base, vertexColors: true, side: THREE.DoubleSide })
  const liso = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const [mapa, luces, vitrinas] = plantaBaja(anisotropy)
  const baja = new THREE.MeshStandardMaterial({ map: mapa, emissiveMap: luces, emissive: '#fff', emissiveIntensity: 0, vertexColors: true, side: THREE.DoubleSide })
  const reja = new THREE.MeshStandardMaterial({ map: herreria(), alphaTest: 0.35, vertexColors: true, side: THREE.DoubleSide })
  const tinaco = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 })
  const mata = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })
  const pintura = new THREE.MeshStandardMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  // Cajas lejanas: la escala de cada instancia decide cuántas ventanas caben en cada cara.
  const caja = new THREE.MeshStandardMaterial(base)
  caja.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 techo;\nattribute vec2 trama;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        float ladoX = length(instanceMatrix[0].xyz), alto = length(instanceMatrix[1].xyz), ladoZ = length(instanceMatrix[2].xyz);
        vec2 cara = normal.y > .5 ? vec2(.01, .1) : uv * vec2(floor((abs(normal.x) > .5 ? ladoZ : ladoX) / trama.x), max(1., floor((alto - .3) / trama.y + .5))) / 4.;
        vMapUv = vEmissiveMapUv = cara;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        if (normal.y > .5) vColor.rgb = techo;
        else vColor.rgb *= mix(.58, 1., position.y);`)
  }
  // Luz cálida de la calle sobre los muros, más fuerte en la planta baja
  const calle = { value: 0 }
  for (const [m, k] of [[baja, '.2'], [fachada, '.075'], [liso, '.05 * step(haciaArriba, .5)']] as const) m.customProgramCacheKey = () => 'calle' + k, m.onBeforeCompile = s => {
    conTextura(s)
    s.uniforms.calle = calle
    s.uniforms.cristales = { value: m === baja ? vitrinas : cristales }
    if (m === liso) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTecho;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTecho = uv;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTecho;')
    }
    if (m === fachada) {
      // En el worker la fila de la ventana se codifica en la parte entera de v.
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        vec2 ventana = vec2(vMapUv.x, (floor(vMapUv.y / 64.) + .006 + .988 * fract(vMapUv.y)) * .25);
        vec2 dxVentana = dFdx(vMapUv) * vec2(1., .25);
        vec2 dyVentana = dFdy(vMapUv) * vec2(1., .25);
        diffuseColor *= textureGrad(map, ventana, dxVentana, dyVentana);`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= textureGrad(emissiveMap, ventana, dxVentana, dyVentana).rgb;')
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float calle; uniform sampler2D cristales;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 metro = planoMetrico();
        float moteadoMuro = moteado(metro);
        diffuseColor.rgb *= 1. + moteadoMuro * .6;
        bool techado = ${m === liso} && vCara.y > .85;
        Real aplanado = real(techado ? 6. : 5., metro, techado ? 2.4 : 1.7);
        ${m === liso ? 'float lisa = 1.;' : `// Solo el muro es de aplanado; ventanas y puertas se quedan como están
        vec3 dibujo = ${m === fachada ? 'textureGrad(map, ventana, dxVentana, dyVentana).rgb' : 'texture2D(map, vMapUv).rgb'};
        float lisa = smoothstep(.72, .95, min(dibujo.r, min(dibujo.g, dibujo.b)));
        float cristal = ${m === fachada ? 'textureGrad(cristales, ventana, dxVentana, dyVentana).r' : 'texture2D(cristales, vMapUv).r'};`}
        diffuseColor.rgb *= mix(vec3(1.), aplanado.tono, .9 * lisa);
        rugosidad = mix(.7, .3 + .68 * aplanado.rugosidad, lisa);
        grano = aplanado.grano * lisa * (techado ? 1. : 1.5);
        ${m === liso ? '' : `// Cada hoja de vidrio queda un poco girada y refleja otro pedazo de cielo
        vec2 hojaV = floor(${m === fachada ? 'vec2(vMapUv.x * 8., vMapUv.y * 4.)' : 'vMapUv * vec2(16., 4.)'}) + floor(metro / 9.);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${m === fachada ? 'dibujo * .35 + vec3(.17, .2, .22)' : 'dibujo * .75 + vec3(.05, .06, .065)'}, cristal);
        metalico = ${m === fachada ? '.62' : '.3'} * cristal;
        rugosidad = mix(rugosidad, .09, cristal);
        grano = mix(grano, (vec2(hashPiedra(hojaV), hashPiedra(hojaV + 5.)) - .5) * .07, cristal);`}
        ${m === liso ? `
        if (vCara.y > .85 && vColor.a < .9) {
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
        }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float haciaArriba = inverseTransformDirection(normal, viewMatrix).y;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .6, .3) * calle * ${k};`)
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
  const arbol = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .78 })
  // Follaje: manchas de hojas y orilla calada, que se simplifican a lo lejos
  arbol.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 racimo; varying vec3 vHoja, vRacimo; varying float vCopa, vCal;\n' + BOSQUE)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRacimo = racimo; vHoja = position * length(instanceMatrix[1].xyz) + instanceMatrix[3].xyz * .37; vCopa = step(.5, color.g);\nvCal = bosque((modelMatrix * instanceMatrix[3]).xz) > 0. ? position.y * length(instanceMatrix[1].xyz) : 9.;')
    // Los racimos se ven por los dos lados con la misma normal
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vRacimo.z > .5) normal *= faceDirection;')
      .replace('#include <common>', `#include <common>
      varying vec3 vHoja, vRacimo; varying float vCopa, vCal;
      float az3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float r3(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
        return mix(mix(mix(az3(i), az3(i + vec3(1, 0, 0)), f.x), mix(az3(i + vec3(0, 1, 0)), az3(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(az3(i + vec3(0, 0, 1)), az3(i + vec3(1, 0, 1)), f.x), mix(az3(i + vec3(0, 1, 1)), az3(i + 1.), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // El tinte de la copa (lila en las jacarandas) no llega al tronco
        if (vCopa < .5) diffuseColor.rgb = vCal < 1.2 ? vec3(.74, .72, .66) : dot(diffuseColor.rgb, vec3(.3, .6, .1)) * vec3(2., 1.5, 1.1);
        if (vCopa > .99) {
          float cerca = 1. - smoothstep(.12, .7, fwidth(vHoja.x) + fwidth(vHoja.y) + fwidth(vHoja.z));
          float grupo = r3(vHoja * 1.35);
          float hoja = r3(vHoja * 6.7) * .52 + grupo * .48;
          if (vRacimo.z > .5) {
            // Racimo de hojas: el contorno lo recorta el ruido
            vec2 q = vRacimo.xy * 2. - 1.;
            if (length(q) + (mix(.5, r3(vHoja * 9.), cerca) - .5) * 1.5 > .82) discard;
          }
          float orilla = vRacimo.z > .5 ? 1. : abs(dot(normalize(vNormal), normalize(vViewPosition)));
          if (cerca > .02 && orilla < (.1 + .42 * (1. - grupo)) * r3(vHoja * 8.) * cerca) discard;
          // La copa que tapa la cámara se vuelve transparente por puntos
          if (az3(vec3(floor(gl_FragCoord.xy), 1.)) > (vViewPosition.z - 3.) / 8.) discard;
          hoja = smoothstep(.22, .78, hoja);
          diffuseColor.rgb *= vRacimo.z > .5 ? 1.08 : .84;
          diffuseColor.rgb *= mix(1., (.34 + 1.2 * hoja) * (.84 + .32 * r3(vHoja * 17.)), cerca);
        }`)
  }
  return { calle, fachada, liso, baja, reja, tinaco, caja, arbol, mata, pintura, poste, cable }
}

/** Un árbol de un metro de alto que cada instancia escala. `copaAlta` da solo el follaje, para troncos con forma propia. */
type Bola = [r: number, x: number, y: number, z: number, detalle: number]
export function formaArbol(movil: boolean, copaAlta = false) {
  const pinta = (g: THREE.BufferGeometry, color: string, fuerza = 1) => {
    g = g.index ? g.toNonIndexed() : g
    g.deleteAttribute('uv')
    const k = new THREE.Color(color).multiplyScalar(fuerza).toArray()
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => k).flat(), 3))
    return g
  }
  // Copas irregulares, más oscuras por debajo
  const copa = (r: number, x: number, y: number, z: number, detalle: number) => {
    const g = new THREE.IcosahedronGeometry(r, detalle), p = g.attributes.position, c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / r, b = p.getY(i) / r, d = p.getZ(i) / r, bulto = 1 + 0.16 * Math.sin(a * 5 + x * 40) * Math.cos(d * 6 + z * 30) + 0.1 * Math.sin(b * 9 + a * 4)
      p.setXYZ(i, x + p.getX(i) * bulto, y + p.getY(i) * bulto * 0.85, z + p.getZ(i) * bulto)
      const tono = 0.54 + 0.50 * Math.max(0, Math.min(1, (p.getY(i) - 0.36) / 0.55))
      c.fill(tono, i * 3, i * 3 + 3)
    }
    g.deleteAttribute('uv')
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    // Normales suaves: las hojas las pone el material
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) - x, b = p.getY(i) - y, d = p.getZ(i) - z, l = Math.hypot(a, b, d)
      g.attributes.normal.setXYZ(i, a / l, b / l, d / l)
    }
    return g
  }
  const bolas: Bola[] = copaAlta ? [
    [.215, .01, .79, -.02, movil ? 0 : 1], [.19, .19, .63, .08, 0], [.19, -.19, .65, -.09, 0], [.18, -.09, .62, .19, 0], [.18, .08, .64, -.2, 0],
  ] : [
    [.235, .01, .735, -.02, movil ? 0 : 1], [.185, .18, .57, .08, 0], [.185, -.17, .59, -.12, 0], [.16, -.105, .54, .14, 0], [.155, .12, .61, -.18, 0],
  ]
  const conRacimo = (g: THREE.BufferGeometry, datos?: number[]) => {
    g.setAttribute('racimo', new THREE.Float32BufferAttribute(datos ?? new Array(g.attributes.position.count * 3).fill(0), 3))
    return g
  }
  // Racimos sobre la superficie de cada bola. La normal sigue la copa para que la luz sea suave.
  const pos: number[] = [], nor: number[] = [], col: number[] = [], rac: number[] = [], az = azar(77), n = movil ? 20 : 62
  for (let i = 0; i < n; i++) {
    const [r, x, y, z] = bolas[i % 7 < 3 ? 0 : 1 + i % 4], y1 = 1 - 1.55 * ((i * .618) % 1), a = i * 2.4, w = Math.sqrt(1 - y1 * y1)
    const d = new THREE.Vector3(Math.cos(a) * w, y1, Math.sin(a) * w), c = new THREE.Vector3(x + d.x * r, y + d.y * r * .88, z + d.z * r)
    const u = new THREE.Vector3(az() - .5, az() - .5, az() - .5).cross(d).normalize(), v = d.clone().multiplyScalar(.75).add(new THREE.Vector3().crossVectors(d, u)).normalize(), l = .075 + az() * .045
    const tono = .56 + .5 * Math.max(0, Math.min(1, (c.y - .36) / .55)) + (az() - .5) * .12
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(c.x + (u.x * s + v.x * t) * l, c.y + (u.y * s + v.y * t) * l, c.z + (u.z * s + v.z * t) * l)
      nor.push(d.x, d.y, d.z); col.push(tono, tono, tono); rac.push((s + 1) / 2, (t + 1) / 2, 1)
    }
  }
  const hojas = new THREE.BufferGeometry()
  for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]] as const) hojas.setAttribute(k, new THREE.Float32BufferAttribute(v, 3))
  if (copaAlta) return mergeGeometries([...bolas.map(b => conRacimo(copa(...b))), conRacimo(hojas, rac)])
  return mergeGeometries([
    conRacimo(pinta(new THREE.CylinderGeometry(0.02, 0.04, 0.5, 5, 1, true).translate(0, 0.25, 0), '#6b5444', 2.6)),
    ...[-1, 1].map(s => conRacimo(pinta(new THREE.CylinderGeometry(.009, .024, .30, 4, 1, true).rotateZ(s * .74).translate(-s * .095, .416, 0), '#684b36', 2.3))),
    ...bolas.map(b => conRacimo(copa(...b))),
    conRacimo(hojas, rac),
  ])
}

/** Arbusto redondo de un metro, con hojas sueltas en la orilla. */
export function formaSeto(movil: boolean) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], rac: number[] = [], r = azar(31), n = movil ? 26 : 90
  const g = new THREE.IcosahedronGeometry(.44, movil ? 1 : 2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .1 * Math.sin(x * 11 + 2) * Math.cos(z * 13) + .06 * Math.sin(y * 17)
    pos.push(x * k, .42 + y * k * .92, z * k); nor.push(x / .44, y / .44, z / .44); rac.push(0, 0, 0)
    const t = .56 + .5 * Math.max(0, Math.min(1, y + .5)); col.push(t, t, t)
  }
  for (let i = 0; i < n; i++) {
    const h = 1 - 1.7 * ((i + .5) / n), a = i * 2.4, w = Math.sqrt(1 - h * h), d = new THREE.Vector3(Math.cos(a) * w, h, Math.sin(a) * w)
    const u = new THREE.Vector3(r() - .5, r() - .5, r() - .5).cross(d).normalize(), v = d.clone().multiplyScalar(.8).add(new THREE.Vector3().crossVectors(d, u)).normalize(), l = .085 + r() * .06, t = .6 + .48 * Math.max(0, Math.min(1, h * .6 + .5)) + (r() - .5) * .14
    for (const [s, q] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(d.x * .45 + (u.x * s + v.x * q) * l, .42 + d.y * .42 + (u.y * s + v.y * q) * l, d.z * .45 + (u.z * s + v.z * q) * l)
      nor.push(d.x, d.y, d.z); col.push(t, t, t); rac.push((s + 1) / 2, (q + 1) / 2, 1)
    }
  }
  const s = new THREE.BufferGeometry()
  for (const [k, v] of [['position', pos], ['normal', nor], ['color', col], ['racimo', rac]] as const) s.setAttribute(k, new THREE.Float32BufferAttribute(v, 3))
  return s
}

/** Laurel o ficus podado en caja. Mide 1 de alto. */
export function formaPodado() {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, tono = new Float32Array(p.count * 3), v = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const caja = (a: number) => Math.sign(a) * Math.abs(a) ** 0.42
    n.copy(v); v.set(caja(v.x), caja(v.y), caja(v.z))
    tono.fill(0.62 + 0.42 * Math.max(0, Math.min(1, v.y * 0.6 + 0.5)), i * 3, i * 3 + 3)
    n.set(n.x ** 3, n.y ** 3, n.z ** 3).normalize()
    g.attributes.normal.setXYZ(i, n.x, n.y, n.z)
    p.setXYZ(i, v.x * 0.42, 0.74 + v.y * 0.26, v.z * 0.42)
  }
  g.deleteAttribute('uv')
  g.setAttribute('color', new THREE.BufferAttribute(tono, 3))
  // El tinte verde de cada árbol multiplica todo: el tronco lo compensa para salir gris
  const tronco = new THREE.CylinderGeometry(0.03, 0.04, 0.54, 6, 1, true).translate(0, 0.27, 0).toNonIndexed(), k = new Float32Array(tronco.attributes.position.count * 3)
  for (let i = 0; i < k.length; i += 3) k.set([2.2, 1.05, 2.6], i)
  tronco.deleteAttribute('uv')
  tronco.setAttribute('color', new THREE.BufferAttribute(k, 3))
  const todo = mergeGeometries([g, tronco])
  todo.setAttribute('racimo', new THREE.BufferAttribute(new Float32Array(todo.attributes.position.count * 3), 3))
  return todo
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

/** Mata baja de baldío, de un metro de alto. */
export function formaMata() {
  const bola = (r: number, x: number, y: number, z: number, color: string) => {
    const g = tenida(new THREE.IcosahedronGeometry(r, 0).scale(1, 0.8, 1).translate(x, y, z), color)
    g.computeVertexNormals()
    return g
  }
  return mergeGeometries([bola(0.5, 0, 0.36, 0, '#7d8450'), bola(0.36, 0.42, 0.24, 0.18, '#8f8d5a'), bola(0.32, -0.3, 0.22, -0.32, '#6c7846')])
}
