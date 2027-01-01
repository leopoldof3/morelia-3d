import * as THREE from 'three'
import type { DaCielo, PideCielo } from './contacto.worker'
import type { Modelo } from './modelo'

/** Volumen de cielo visible de un edificio. Mientras se calcula, todo está al descubierto. */
export type Cielo = { texCielo: { value: THREE.Data3DTexture }; cieloMin: { value: THREE.Vector3 }; cieloLado: { value: THREE.Vector3 }; cieloPaso: { value: number } }
function textura(datos: Uint8Array<ArrayBuffer>, n: [number, number, number]) {
  const t = new THREE.Data3DTexture(datos, ...n)
  t.format = THREE.RGBAFormat
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
const abierto = textura(new Uint8Array(4).fill(255), [1, 1, 1])
export const cieloAbierto = (): Cielo => ({ texCielo: { value: abierto }, cieloMin: { value: new THREE.Vector3() }, cieloLado: { value: new THREE.Vector3(1, 1, 1) }, cieloPaso: { value: 0 } })

/** Calcula en otro hilo la sombra de contacto de los edificios que se le den. */
export class Cielos {
  private obrero = new Worker(new URL('./contacto.worker.ts', import.meta.url), { type: 'module' })
  private pedidos: Cielo[] = []
  private faltan = 0
  constructor(private tope: number, listo: () => void) {
    this.obrero.onmessage = ({ data }: MessageEvent<DaCielo>) => {
      const c = this.pedidos[data.id], [x, y, z] = data.n
      c.texCielo.value = textura(data.datos as Uint8Array<ArrayBuffer>, data.n)
      c.cieloMin.value.set(...data.min)
      c.cieloLado.value.set(x, y, z).multiplyScalar(data.paso)
      c.cieloPaso.value = data.paso
      if (!--this.faltan) this.obrero.terminate()
      listo()
    }
    this.obrero.onerror = e => console.error('Sin sombra de cielo', e.message)
  }
  /** Piezas del modelo, con su origen en la ciudad. Varillas, faroles, herrería y huecos no tapan cielo. */
  de(modelos: Modelo[], x = 0, y = 0, norte = 0, detalle = 1) {
    const cielo = cieloAbierto(), s = new THREE.Vector3(), partes: THREE.BufferGeometry[] = []
    for (const m of modelos) for (const g of m.piezas) {
      g.computeBoundingBox()
      const [, b, c] = g.boundingBox!.getSize(s).toArray().sort((p, q) => p - q), k = g.attributes.color
      if (b > 0.28 && c > 0.9 && Math.max(k.getX(0), k.getY(0), k.getZ(0)) > 0.09) partes.push(g)
    }
    const pos = new Float32Array(partes.reduce((n, g) => n + g.attributes.position.count * 3, 0))
    let i = 0
    for (const g of partes) { pos.set(g.attributes.position.array, i); i += g.attributes.position.count * 3 }
    for (i = 0; i < pos.length; i += 3) { pos[i] += x; pos[i + 1] += y; pos[i + 2] -= norte }
    this.faltan++
    this.obrero.postMessage({ id: this.pedidos.push(cielo) - 1, pos, tope: this.tope * detalle } satisfies PideCielo, [pos.buffer])
    return cielo
  }
}
