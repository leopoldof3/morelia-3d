import * as THREE from 'three'
import { leeModelo, primeraVista } from './recursos'
import { conTextura } from './textura'

/** Las figuras de santos.glb: apóstol con libro, San José con su vara, obispo, monja con flores, ángel y San Francisco. */
export const FIGURAS = ['libro', 'vara', 'obispo', 'monja', 'angel', 'fraile'] as const
export type Figura = typeof FIGURAS[number]
type Santo = { figura: number; lugar: THREE.Matrix4; color: THREE.Color; x: number; y: number; z: number; alto: number }

/** Pieza de tres puntos, pies, coronilla y frente, que viaja con el modelo por giros y escalas hasta que `Nichos` la lee. */
export function marca(alto: number, quien: Figura | number, color: string) {
  const g = new THREE.BufferGeometry(), c = new THREE.Color(color), n = typeof quien === 'number' ? Math.abs(Math.round(quien)) % FIGURAS.length : FIGURAS.indexOf(quien)
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, alto, 0, 0, 0, 0.1], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute([c, c, c].flatMap(k => k.toArray()), 3))
  g.userData.santo = n
  return g
}

const vivos = new Set<Nichos>()
/** Los santos de un edificio. Cuelga de su malla fina, así aparecen y se van con ella; los dibuja `Santos`. */
export class Nichos extends THREE.Object3D {
  santos: Santo[]
  puesta = false
  constructor(marcas: THREE.BufferGeometry[], x: number, y: number, z: number) {
    super()
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0)
    this.santos = marcas.map(g => {
      const p = g.attributes.position, k = g.attributes.color
      a.fromBufferAttribute(p, 0); b.fromBufferAttribute(p, 1).sub(a); c.fromBufferAttribute(p, 2).sub(a); a.add(new THREE.Vector3(x, y, z))
      const alto = b.length()
      return { figura: g.userData.santo as number, alto, x: a.x, y: a.y, z: a.z, color: new THREE.Color(k.getX(0), k.getY(0), k.getZ(0)), lugar: new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromAxisAngle(arriba, Math.atan2(c.x, c.z)), new THREE.Vector3(alto, alto, alto)) }
    })
    vivos.add(this)
  }
}

/** Dibuja por instancias a todos los santos: el completo de cerca y el ligero de lejos. */
export class Santos {
  grupo = new THREE.Group()
  readonly material = new THREE.MeshStandardMaterial({ emissive: '#ffc489', emissiveIntensity: 0 })
  private mallas: THREE.InstancedMesh[] = []
  private antes = ''
  private cerca: number
  constructor(movil: boolean, cambio: () => void) {
    this.cerca = movil ? 16 : 34
    primeraVista.then(() => leeModelo('./modelos/santos.glb')).then(e => { this.arma(e); cambio() }).catch(e => console.error('Sin santos', e))
  }
  private arma(escena: THREE.Object3D) {
    const pieza = (n: string) => { let m: THREE.Mesh | undefined; escena.getObjectByName(n)?.traverse(o => { if (o instanceof THREE.Mesh) m ??= o }); return m! }
    const m = this.material, de = pieza('libro').material as THREE.MeshStandardMaterial
    m.normalMap = de.normalMap; m.aoMap = de.aoMap; m.normalScale.copy(de.normalScale)
    m.onBeforeCompile = s => {
      conTextura(s)
      s.vertexShader = s.vertexShader.replace('modelMatrix * vec4(position, 1.)', 'modelMatrix * instanceMatrix * vec4(position, 1.)').replace('mat3(modelMatrix) * normal', 'mat3(modelMatrix) * mat3(instanceMatrix) * normal')
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef USE_AOMAP
          float hueco = texture2D(aoMap, vAoMapUv).r;
        #else
          float hueco = 1.;
        #endif
        // La piedra se proyecta por los dos lados y se funde, para que no se corra en rayas
        Real poro = real(4., vMetro.zy, 1.1), frente = real(4., vMetro.xy, 1.1);
        float haciaZ = smoothstep(.35, .65, vCara.z * vCara.z / max(.001, vCara.x * vCara.x + vCara.z * vCara.z));
        poro.tono = mix(poro.tono, frente.tono, haciaZ); poro.grano = mix(poro.grano, frente.grano, haciaZ);
        // Mismo tono que les da la cantera de los muros; el bronce se queda como viene
        float piedra = smoothstep(.16, .34, diffuseColor.r) * step(diffuseColor.b, diffuseColor.r);
        vec3 patina = mix(diffuseColor.rgb * vec3(.95, .93, .92), dot(diffuseColor.rgb, vec3(.4, .4, .2)) * vec3(.7, .67, .62), .12) * vec3(1.05, 1., .96);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(patina, dot(patina, vec3(.3, .55, .15)) * vec3(1.13, .99, .84), .34) * 1.2 * mix(vec3(1.), poro.tono, .6), piedra);
        diffuseColor.rgb *= mix(vec3(.34, .3, .27), vec3(1.), smoothstep(.08, .8, hueco)) * (.86 + .16 * hueco);
        // Polvo y hollín en lo que mira al cielo
        diffuseColor.rgb *= 1. - .22 * smoothstep(.35, .95, normalize(vCara).y);
        rugosidad = mix(.45, .93, piedra); metalico = (1. - piedra) * .5; grano = poro.grano * .22;`)
        .replace('#include <emissivemap_fragment>', `
        vec3 haciaMundo = inverseTransformDirection(normal, viewMatrix);
        totalEmissiveRadiance *= diffuseColor.rgb * .8 * (.45 + .55 * abs(haciaMundo.z)) * (1. - .45 * haciaMundo.y) * (.35 + .65 * hueco);`)
    }
    // En el GLB cada persona mide 1 de alto; la mitra, el báculo y la vara rebasan
    for (const n of FIGURAS) for (const cual of [n, n + '_lejos']) {
      const g = pieza(cual).geometry
      const i = new THREE.InstancedMesh(g, m, 160)
      i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true
      i.setColorAt(0, new THREE.Color())
      this.mallas.push(i); this.grupo.add(i)
    }
    this.antes = ''
  }
  /** Reparte los que están a la vista entre el modelo completo y el ligero. */
  mira(ojo: THREE.Vector3) {
    const listas: Santo[][] = this.mallas.map(() => [])
    let ahora = ''
    for (const n of vivos) {
      let ver = true, p: THREE.Object3D = n
      while (p.parent) { p = p.parent; ver &&= p.visible }
      if (!(p instanceof THREE.Scene)) { if (n.puesta) vivos.delete(n); continue }
      n.puesta = true
      ahora += n.id
      if (!ver) { ahora += '-'; continue }
      for (const s of n.santos) {
        const l = Math.hypot(s.x - ojo.x, s.y - ojo.y, s.z - ojo.z) > this.cerca * Math.max(0.7, s.alto / 1.8) ? 1 : 0
        ahora += l; listas[s.figura * 2 + l]?.push(s)
      }
    }
    if (ahora === this.antes || !this.mallas.length) return
    this.antes = ahora
    this.mallas.forEach((m, i) => {
      const l = listas[i].slice(0, m.instanceMatrix.count)
      l.forEach((s, j) => { m.setMatrixAt(j, s.lugar); m.setColorAt(j, s.color) })
      m.count = l.length; m.visible = l.length > 0
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true
    })
  }
}
