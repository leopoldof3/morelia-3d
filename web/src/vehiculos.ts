import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { leeModelo } from './recursos'

/** Vehículos modelados en Blender: el completo para verlo de cerca y el ligero para el resto. */
export const VEHICULOS = new Map<string, { cerca: THREE.BufferGeometry; lejos: THREE.BufferGeometry }>()

/** Parte que toca a cada acabado del modelo; los números son los de `P` en figuras.ts. Lo demás conserva su color. */
const PARTE: Record<string, number> = { tinte: 11, vidrio: 7, metal: 8, llanta: 9, plastico: 10, faro: 5, calavera: 6, piel: 3, pantalon: 2, placa: 12 }

/** Colores que el visor pone: la lámpara pasa de 1 para que prenda de noche. */
const COLOR: Record<string, THREE.Color> = { lampara: new THREE.Color(1.4, 1.4, 1.4), ropa: new THREE.Color('#3c4a5c') }

/** Une las piezas de un nodo con el color y la parte de cada acabado. */
export function une(nodo: THREE.Object3D) {
  const piezas: THREE.BufferGeometry[] = []
  nodo.updateWorldMatrix(true, true)
  nodo.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    const mat = o.material as THREE.MeshStandardMaterial, k = (COLOR[mat.name] ?? mat.color).toArray(), g = new THREE.BufferGeometry()
    // El archivo trae enteros comprimidos: se pasan a decimales para poder unirlos
    for (const n of ['position', 'normal']) {
      const a = o.geometry.attributes[n], v = new Float32Array(a.count * 3)
      for (let i = 0; i < a.count; i++) v.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3)
      g.setAttribute(n, new THREE.BufferAttribute(v, 3))
    }
    g.applyMatrix4(o.matrixWorld)
    const n = g.attributes.position.count, color = new Float32Array(n * 3), rasgo = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { color.set(k, i * 3); rasgo[i * 3] = PARTE[mat.name] ?? 0 }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    g.setAttribute('rasgo', new THREE.BufferAttribute(rasgo, 3))
    g.setIndex(o.geometry.index)
    piezas.push(g)
  })
  return mergeGeometries(piezas)
}

export async function abreVehiculos() {
  const escena = await leeModelo('./modelos/autos.glb')
  for (const forma of ['sedan', 'compacto', 'pickup', 'combi', 'camion', 'moto']) {
    const cerca = escena.getObjectByName(forma), lejos = escena.getObjectByName(`${forma}_lejos`)
    if (cerca && lejos) VEHICULOS.set(forma, { cerca: une(cerca), lejos: une(lejos) })
  }
}
