import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

let ktx2: KTX2Loader, gltf: GLTFLoader
/** Prepara los lectores de texturas KTX2 y de modelos GLB comprimidos. */
export function abreRecursos(renderer: THREE.WebGLRenderer) {
  ktx2 = new KTX2Loader().setTranscoderPath('./basis/').detectSupport(renderer)
  gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder)
}
export const leeTextura = (ruta: string) => ktx2.loadAsync(ruta)
export const leeModelo = (ruta: string) => gltf.loadAsync(ruta).then(g => g.scene)
