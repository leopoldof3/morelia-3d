import * as THREE from 'three'
import { Modelo } from './modelo'
import { conTextura } from './textura'
import { INTERIOR } from './vanos'

/** Qué hay detrás de un vidrio. En oficinas y cuartos, el nivel que toca el suelo es un vestíbulo; en las tiendas, solo ese nivel vende. */
export const enum Uso { oficina, cuarto, tienda, vestibulo }

type Cara = { u0: number; u1: number; y0: number; y1: number; en?: Cara }
const raiz = (c: Cara): Cara => c.en ? raiz(c.en) : c
/** Piezas de vidrio. Cada paño vertical se reparte en pisos y módulos que le caben justos, y el material pone en cada uno su cancel,
 * su persiana y el cuarto de atrás. En `talla` van el módulo y el piso de cada vértice y, en un número, sus medidas; -1 es vidrio sin cuarto. */
export class Cristales extends Modelo {
  uso = Uso.oficina
  /** Barandales y pantallas: mientras esté puesto, lo que se agrega no lleva cuarto. */
  solo = false
  private base = NaN
  private piso = 0
  private modulo = 0
  constructor(private suelo: (x: number, norte: number) => number = () => 0) { super() }
  /** Dónde empieza el primer piso alto, cuánto mide cada uno y cada cuánto hay un apoyo, para que cuartos y cancelería coincidan con losas y pilastras. Sin datos se calculan por paño. */
  niveles(y0 = NaN, piso = 0, modulo = 0) { this.base = y0; this.piso = piso; this.modulo = modulo; return this }
  override add(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, giro = 0): this {
    if (g instanceof THREE.BoxGeometry && this.piso) {
      // La planta baja y los pisos altos se miden aparte
      const { width: w, height: h, depth: d } = g.parameters, corte = this.base - (y - h / 2)
      if (corte > 1.2 && h - corte > 1.2) return this.add(new THREE.BoxGeometry(w, corte, d), color, x, this.base - corte / 2, z, giro).add(new THREE.BoxGeometry(w, h - corte, d), color, x, this.base + (h - corte) / 2, z, giro)
    }
    g = g.index ? g.toNonIndexed() : g
    const t = this.reparte(g, x, y, z)
    super.add(g, color, x, y, z, giro)
    this.piezas[this.piezas.length - 1].setAttribute('talla', new THREE.BufferAttribute(t, 3))
    return this
  }
  private reparte(g: THREE.BufferGeometry, x: number, y: number, z: number) {
    const p = g.attributes.position, n = p.count, t = new Float32Array(n * 3).fill(-1), esquinas = new Map<string, Cara>(), de: (Cara | null)[] = []
    if (this.solo) return t
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), N = new THREE.Vector3(), normales: THREE.Vector3[] = []
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
      N.copy(b).sub(a).cross(c.clone().sub(a))
      const l = N.length()
      if (l < 1e-6 || Math.abs(N.y) > l * 0.35) { de.push(null); normales.push(N); continue }
      N.y = 0; N.normalize()
      const k = [N.x * 40, N.z * 40, N.dot(a) * 10].map(Math.round).join(), e: Cara = { u0: 1e9, u1: -1e9, y0: 1e9, y1: -1e9 }
      for (const v of [a, b, c]) {
        // Los triángulos del mismo plano que comparten esquina son un solo paño
        const q = k + '/' + [v.x, v.y, v.z].map(m => Math.round(m * 100)).join(), o = esquinas.get(q), otra = o && raiz(o)
        if (otra && otra !== e) { e.u0 = Math.min(e.u0, otra.u0); e.u1 = Math.max(e.u1, otra.u1); e.y0 = Math.min(e.y0, otra.y0); e.y1 = Math.max(e.y1, otra.y1); otra.en = e }
        esquinas.set(q, e)
        const u = v.x * N.z - v.z * N.x; e.u0 = Math.min(e.u0, u); e.u1 = Math.max(e.u1, u); e.y0 = Math.min(e.y0, v.y + y); e.y1 = Math.max(e.y1, v.y + y)
      }
      de.push(e); normales.push(N.clone())
    }
    const piso = this.suelo(x, -z), suerte = Math.sin(Math.round(x * 2) * 12.9 + Math.round(z * 2) * 78.2 + Math.round(y) * 37.7) * 43758.5, azar = Math.floor((suerte - Math.floor(suerte)) * 16)
    for (let i = 0; i < n; i += 3) {
      const k = de[i / 3]
      if (!k) continue
      const e = raiz(k), N = normales[i / 3], toca = e.y0 < piso + 1.2 && e.y1 > piso + 1.8, y0 = toca ? Math.max(e.y0, piso) : e.y0, W = e.u1 - e.u0, H = e.y1 - y0
      if (W < 0.4 || H < 0.4) continue
      // Un paño de varios pisos sigue las losas si se conocen
      const fijo = this.piso && e.y0 > this.base - 1.2 && H > this.piso * 1.3, varios = fijo || H > (toca ? 5.9 : 4.6), pisos = fijo || !varios ? 1 : Math.round(H / (this.uso === Uso.cuarto ? 3 : 3.6)), alto = fijo ? this.piso : H / pisos
      const ideal = toca && !varios ? (this.uso === Uso.tienda ? 2 : 1.6) : !varios && H < 2.7 ? 0.95 : this.uso === Uso.cuarto ? 1.25 : 1.45, tramos = this.modulo && W > this.modulo * 0.9 ? Math.round(W / this.modulo) : 1, modulos = tramos * Math.max(1, Math.round(W / tramos / ideal)), ancho = W / modulos
      const clave = this.uso + 4 * +varios + 8 * +toca + 16 * (azar + 16 * (Math.min(255, Math.round(ancho * 50)) + 256 * Math.min(255, Math.round(alto * 25))))
      for (let j = i; j < i + 3; j++) t.set([(p.getX(j) * N.z - p.getZ(j) * N.x - e.u0) / ancho, (p.getY(j) + y - (fijo ? this.base : y0)) / alto, clave], j * 3)
    }
    return t
  }
}

const FUNCIONES = INTERIOR + /* glsl */`
  varying highp vec2 vModulo; flat varying highp float vCristal;
  struct Cristal { vec3 color, normal, luz, f0; float rugosidad, espejo, visto; bool vidrio; };
  Cristal leeCristal(vec3 tinte, vec3 T, vec3 N, float px) {
    Cristal v = Cristal(tinte * .22, vec3(0., 0., 1.), vec3(0.), .05 + .42 * tinte, .07, 1., 1., true);
    float clave = vCristal, perfil = hashPiedra(tinte.xz * 97. + tinte.y * 31.);
    vec3 aluminio = perfil < .35 ? vec3(.03) : perfil < .8 ? vec3(.36, .37, .37) : vec3(.13, .09, .06);
    if (clave < 0.) {
      // Domos, barandales y cantos: solo el vidrio y sus juntas
      vec2 m = abs(N.y) > .35 ? vMetro.xz / 2. : vec2(dot(vMetro, T) / 1.5, .5), e = (.5 - abs(fract(m) - .5)) * 2., ancho = max(fwidth(m) * 2., vec2(1e-4));
      float junta = max(1. - smoothstep(.03, .03 + ancho.x, e.x), 1. - smoothstep(.03, .03 + ancho.y, e.y)) * (1. - smoothstep(.2, .7, max(ancho.x, ancho.y)));
      v.color = mix(tinte * (.24 + .1 * hashPiedra(floor(m))), aluminio, junta); v.rugosidad = mix(.07, .4, junta); v.f0 = mix(v.f0, vec3(.04), junta);
      v.luz = tinte * .5 * smoothstep(.75, .95, abs(N.y)); v.vidrio = false;
      return v;
    }
    int uso = int(mod(clave, 4.)); clave = floor(clave / 4.);
    bool varios = mod(clave, 2.) > .5; clave = floor(clave / 2.);
    bool bajo = mod(clave, 2.) > .5 && vModulo.y < 1.; clave = floor(clave / 2.);
    float semilla = mod(clave, 16.) / 16.; clave = floor(clave / 16.);
    vec2 lado = vec2(mod(clave, 256.) / 50., floor(clave / 256.) / 25.), celda = floor(vModulo), p = fract(vModulo) * lado;
    uso = bajo ? (uso == 2 ? 2 : 3) : uso == 2 ? 0 : uso;
    vec3 V = vMetro - cameraPosition;
    float entra = max(-dot(V, N), .001);
    vec2 s = vec2(dot(V, T), V.y) / entra;
    s /= max(1., length(s) / 9.);
    // Claro de este módulo: la faja opaca tapa la losa y el plafón; abajo hay puertas y un travesaño
    float faja = varios ? min(.62, lado.y * .2) : 0., medio = .028, y0 = bajo ? .07 : medio, y1 = lado.y - faja - medio;
    bool puerta = bajo && lado.y > 2.3 && mod(celda.x + floor(semilla * 4.), uso == 2 ? 4. : 5.) == 1., opaco = false;
    if (puerta && p.y < 2.4) { medio = .06; y0 = .11; }
    if (bajo && lado.y > 2.95) { if (p.y > 2.4) y0 = 2.43; else y1 = 2.37; }
    if (faja > 0. && p.y > lado.y - faja) { opaco = true; y0 = lado.y - faja + .028; y1 = lado.y - .028; }
    vec2 c0 = vec2(medio, y0), c1 = vec2(lado.x - medio, y1), e = min(p - c0, c1 - p);
    float tenue = min(1., .07 / px), cubre = clamp(.5 - min(e.x, e.y) / px, 0., 1.) * tenue, lateral = 0.;
    // El vidrio va detrás del perfil: de lado se ve el canto
    vec2 q = p + s * .075, d = min(q - c0, c1 - q);
    if (cubre < .5) { lateral = clamp(.5 - min(d.x, d.y) / px, 0., 1.) * tenue; cubre = max(cubre, lateral); }
    if (puerta) cubre = max(cubre, clamp((.014 - abs(p.x - lado.x + .17)) / px + .5, 0., 1.) * step(abs(p.y - 1.1), .3) * min(1., .028 / px));
    float claro = max(tinte.r, max(tinte.g, tinte.b)) + .001, lejos = smoothstep(.3, .8, px);
    vec3 deja = mix(vec3(1.), tinte / claro, .65) * clamp(.5 + 1.4 * claro, .5, .9), adentro = vec3(.07), luz = vec3(0.);
    if (!opaco) {
      float juntos = max(1., floor((uso == 0 ? 5.6 : uso == 1 ? 3.7 : 9.) / lado.x + .5)), corre = floor(hashPiedra(vec2(celda.y + 1.7, semilla * 57.)) * juntos), cuarto = floor((vModulo.x + corre) / juntos);
      float suerte = hashPiedra(vec2(cuarto + 3.1, celda.y * 1.7 + semilla * 43.)), modulo = hashPiedra(celda + semilla * 29.), planta = hashPiedra(vec2(celda.y + 8.3, semilla * 71.));
      // De noche hay pisos casi llenos y otros con un solo cuarto prendido
      float prende = step(uso == 0 ? mix(.45, .92, planta) : uso == 1 ? .6 : uso == 2 ? .1 : .2, fract(suerte * 17.7)) * (.55 + .7 * fract(suerte * 41.));
      if (uso == 3) prende = max(prende, .3);
      if (lejos < 1.) {
        float piso = varios || lado.y > 2.1 ? 0. : -.9;
        vec2 dentro = vec2((vModulo.x + corre - cuarto * juntos) * lado.x + s.x * .075, q.y);
        miraCuarto(uso, dentro, s, vec4(0., juntos * lado.x, piso, varios ? lado.y - faja + .04 : lado.y + .35), uso == 0 ? 5.5 : uso == 1 ? 4.2 : 7.5, suerte, px, adentro, luz);
        float alto = y1 - y0, nitido = 1. - smoothstep(.01, .045, px);
        if (uso == 0) {
          // Persianas: en unos cuartos todas a la misma altura, en otros cada quien la suya
          float cae = fract(suerte * 7.7); cae = cae < .3 ? 0. : cae < .6 ? cae - .1 : modulo * .95;
          float tapa = clamp((q.y - y1 + alto * cae) / px + .5, 0., 1.), lama = mix(.8, .5 + .5 * smoothstep(0., .6, abs(fract(q.y / .05) - .5) * 2.), nitido);
          adentro = mix(adentro, vec3(.5, .49, .45) * lama, tapa); luz = mix(luz, luz * .25 + vec3(.26, .22, .16) * lama, tapa);
        } else if (uso == 1) {
          // Cortinas corridas a los lados y visillo en algunas
          float orilla = abs(dentro.x / (juntos * lado.x) - .5) * 2., abre = .25 + .95 * fract(suerte * 11.3), tapa = clamp((orilla - abre) * juntos * lado.x * .5 / px + .5, 0., 1.);
          float pliegue = mix(.74, .68 + .32 * sin(dentro.x * 55. + 2. * sin(q.y * 1.1)), nitido);
          vec3 tela = mix(vec3(.6, .57, .5), vec3(.4, .34, .28), step(.7, fract(suerte * 23.)));
          tapa = max(tapa, .6 * step(.75, fract(suerte * 31.)));
          adentro = mix(adentro, tela * pliegue, tapa); luz = mix(luz, tela * vec3(.85, .6, .36) * pliegue, tapa);
        }
      }
      luz = mix(luz, vec3(.34, .29, .2), lejos) * prende * mix(vec3(1.), deja, .6);
      adentro = mix(adentro, vec3(.15), lejos) * deja + .022;
    } else adentro = tinte * .3 + .008;
    vec2 tiembla = (vec2(hashPiedra(celda + 5.1), hashPiedra(celda + 11.9)) - .5) * (opaco ? .01 : .022);
    vec2 canto = e.x < e.y ? vec2(sign(p.x - lado.x * .5), 0.) : vec2(0., sign(p.y - (y0 + y1) * .5));
    v.vidrio = cubre < .5;
    v.normal = normalize(vec3(v.vidrio ? tiembla : lateral > .5 ? -canto * 1.5 : vec2(0.), 1.));
    v.color = mix(adentro, aluminio * (lateral > 0. ? .6 : 1.), cubre);
    v.luz = luz * (1. - .9 * cubre);
    v.rugosidad = mix(.06, .42, cubre); v.f0 = mix(v.f0, vec3(.05), cubre);
    // Abajo se refleja la ciudad, más oscura que el cielo; mientras más alto el piso, más cielo
    vec3 rayo = reflect(normalize(vec3(s, -1.)), v.normal);
    float azotea = .2 - .03 * (celda.y + (bajo ? 0. : 1.)) + .06 * sin(rayo.x / max(rayo.z, .1) * 8. + semilla * 20.);
    v.espejo = mix(mix(.55, 1., smoothstep(azotea - .03, azotea + .04, rayo.y)), .8, cubre);
    // De noche, lo que refleja y lo poco que se alcanza a ver del cuarto apagado
    v.luz += v.vidrio ? adentro * .1 + reflejoNoche(rayo, azotea, semilla) : aluminio * .05;
    return v;
  }
`

/** Vidrio de obra moderna: cancelería, reflejo del cielo y, detrás de cada módulo, un cuarto que de noche a veces está prendido. El color de la pieza es el tinte del vidrio. */
export function materialVidrio() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0 })
  m.userData.talla = true
  m.customProgramCacheKey = () => 'vidrio'
  m.onBeforeCompile = s => {
    conTextura(s)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 talla; varying highp vec2 vModulo; flat varying highp float vCristal;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvModulo = talla.xy; vCristal = talla.z;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', FUNCIONES + 'void main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 caraV = normalize(vCara) * (dot(vCara, vMetro - cameraPosition) > 0. ? -1. : 1.);
      vec3 ejeV_ = abs(caraV.y) > .95 ? vec3(1., 0., 0.) : normalize(vec3(vCara.z, 0., -vCara.x));
      Cristal lamina = leeCristal(diffuseColor.rgb, ejeV_, caraV, max(length(dFdx(vMetro)), length(dFdy(vMetro))));
      diffuseColor.rgb = lamina.color; rugosidad = lamina.rugosidad;`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'normal = normalize(mat3(viewMatrix) * (ejeV_ * lamina.normal.x + vec3(0., lamina.normal.y, 0.) + caraV * lamina.normal.z));')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = material.specularColorBlended = lamina.f0;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (lamina.vidrio) reflectedLight.directDiffuse *= .15;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= lamina.espejo;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= lamina.luz;')
  }
  return m
}
