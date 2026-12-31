import * as THREE from 'three'
import { AREA, altura, type Relieve } from './datos'

/** Valles y cerros alrededor de la ciudad, solo como horizonte. */
export function horizonte(r: Relieve, mapa: THREE.Texture) {
  const m = r.lejos, size = (m.cols - 1) * m.step
  const geo = new THREE.PlaneGeometry(size, size, m.cols - 1, m.rows - 1).rotateX(-Math.PI / 2)
  const p = geo.attributes.position, uv = geo.attributes.uv, colors = new Float32Array(p.count * 4)
  const llano = new THREE.Color('#a3a07b'), monte = new THREE.Color('#66744f'), color = new THREE.Color()
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = -p.getZ(k), z = altura(m, x, y)
    const dentro = Math.min(x - AREA.west, AREA.east - x, y - AREA.south, AREA.north - y)
    // Los nudos de la orilla empatan con el suelo de la ciudad y los de adentro se hunden
    p.setY(k, dentro > 0 ? z - 200 : dentro === 0 ? altura(r.cerca, x, y) - 1 : z)
    color.lerpColors(llano, monte, THREE.MathUtils.smoothstep(z, 20, 260)).toArray(colors, k * 4)
    // Cerca de la orilla sigue la imagen satelital en espejo; el alfa la cambia poco a poco por el color del monte
    colors[k * 4 + 3] = THREE.MathUtils.smoothstep(-dentro, 500, 9000)
    uv.setXY(k, (x - AREA.west) / (AREA.east - AREA.west), (y - AREA.south) / (AREA.north - AREA.south))
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  geo.computeVertexNormals()
  const m2 = new THREE.MeshStandardMaterial({ map: mapa, vertexColors: true })
  m2.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor = vec4(mix(diffuseColor.rgb, vColor.rgb, vColor.a * .85), 1.);') }
  return new THREE.Mesh(geo, m2)
}
