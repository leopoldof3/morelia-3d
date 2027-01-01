import * as THREE from 'three'
import { leeTextura } from './recursos'

/** Relieves labrados que el material de cantera aplica sobre las piezas marcadas con `labrada`. Los esculpe pipeline/modelos/tallas/relieves.py. */
export const enum Talla { hojas, friso, tablero, estrias, cristo, adoracion, escudo, puerta, concha, reyes, capitel }
const TALLAS = 11

/** Marca una pieza: usa sus UV, repetidas `u` por `v` veces, para leer el relieve. */
export function labrada<G extends THREE.BufferGeometry>(g: G, capa: Talla, u = 1, v = 1) {
  g.userData.talla = [capa, u, v]
  return g
}

/** Uniformes del relieve: `tallas` trae la inclinación (r, a) y `tallasLuz` la altura (r) con la luz de los huecos (a). Mientras llegan, piedra lisa. */
export function tallas(movil: boolean, cambio: () => void) {
  const pide = (nombre: string, r: number, a: number) => {
    const lisa = new THREE.DataArrayTexture(Uint8Array.from({ length: TALLAS * 4 }, (_, i) => i % 4 === 3 ? a : r), 1, 1, TALLAS), u: { value: THREE.Texture } = { value: lisa }
    lisa.needsUpdate = true
    leeTextura(`./pbr/${nombre}${movil ? '-chico' : ''}.ktx2`).then(t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      t.needsUpdate = true
      u.value = t
      cambio()
    }).catch(e => console.error('Sin relieves', e))
    return u
  }
  return { tallas: pide('tallas', 128, 128), tallasLuz: pide('tallas-luz', 100, 255) }
}

/** Media venera para tímpanos y lunetos de radio `r`. */
export function venera(r: number) {
  const g = new THREE.CircleGeometry(r, 22, 0, Math.PI), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2 - 1)
  return labrada(g, Talla.concha)
}
