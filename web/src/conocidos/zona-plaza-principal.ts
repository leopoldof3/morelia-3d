import * as THREE from 'three'
import { CANTERA, CLARA, OSCURA } from '../modelo'
import type { Punto } from '../palacios'
import type { Obra, Taller } from './taller'

/** Mobiliario de la Plaza de Armas según fotos a pie: bancas corridas y pilastras de cantera, y cerca baja de aros negros. */
const JARDIN: Punto[] = [[-172, 35], [-114, 34], [-114, -44], [-172, -43]], HIERRO = '#23272a'

function pilastra(t: Taller, x: number, y: number) {
  const s = t.suelo(x, y), m = t.cantera
  m.caja(0.95, 0.95, s - 0.5, s + 0.55, x, -y, OSCURA).caja(0.72, 0.72, s + 0.55, s + 2.9, x, -y, CANTERA).caja(0.98, 0.98, s + 2.9, s + 3.12, x, -y, CLARA)
  m.add(new THREE.CylinderGeometry(0.16, 0.34, 0.3, 8), CLARA, x, s + 3.26, -y).add(new THREE.SphereGeometry(0.26, 8, 6), CLARA, x, s + 3.62, -y)
}

function banca(t: Taller, x: number, y: number, a: number, largo: number, fuera: number) {
  const s = t.suelo(x, y), pieza = (l: number, f: number, y0: number, y1: number, d: number, color: string) => {
    const g = new THREE.BoxGeometry(l, y1 - y0, f)
    t.cantera.add(g, color, x + Math.sin(a) * d * fuera, s + (y0 + y1) / 2, -(y - Math.cos(a) * d * fuera), a)
  }
  pieza(largo, 0.5, 0.36, 0.48, 0.1, CLARA)
  pieza(largo - 0.3, 0.32, -0.3, 0.36, 0.08, CANTERA)
  pieza(largo, 0.16, 0.48, 1.02, -0.2, CANTERA)
}

function plaza(t: Taller) {
  JARDIN.forEach((p, i) => {
    const q = JARDIN[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, a = Math.atan2(uy, ux)
    const en = (s: number, f = 0): Punto => [p[0] + ux * s - uy * f, p[1] + uy * s + ux * f]
    // Las entradas quedan en las esquinas y a media cuadra
    const paso = 3.4
    for (const s of [paso, L / 2 - paso, L / 2 + paso, L - paso]) pilastra(t, ...en(s, 0.3))
    for (const [s0, s1] of [[paso, L / 2 - paso], [L / 2 + paso, L - paso]]) {
      const n = Math.floor((s1 - s0 - 1) / 6.2), w = (s1 - s0 - 1) / n
      for (let k = 0; k < n; k++) banca(t, ...en(s0 + 0.5 + w * (k + 0.5), 0.3), a, w - 1.1, 1)
      for (let s = s0 + 0.6; s < s1 - 0.6; s += 0.62) {
        const [x, y] = en(s, -0.35), z = t.suelo(x, y)
        t.muro.add(new THREE.TorusGeometry(0.29, 0.016, 3, 7, Math.PI), HIERRO, x, z + 0.28, -y, a)
        t.muro.add(new THREE.BoxGeometry(0.03, 0.62, 0.03), HIERRO, x - ux * 0.31, z + 0.1, -(y - uy * 0.31))
      }
    }
  })
}

/** Monumento a Melchor Ocampo: losa vertical de mármol blanco con la estatua al norte y el texto labrado al sur, dentro de una pileta con surtidores. */
function ocampo(t: Taller) {
  const [x, y] = [64.3, -40.2], [a, f] = [6.4, 4.2], MARMOL = '#f6f4ee', AGUA = '#40585a', BRONCE = '#46443a'
  const s = Math.max(...[-a, a].flatMap(u => [-f, f].map(v => t.suelo(x + u, y + v))))
  for (const l of [-1, 1]) {
    t.cantera.caja(a * 2 + 0.5, 0.5, s - 1, s + 0.5, x, -(y + l * f), CANTERA)
    t.cantera.caja(0.5, f * 2 + 0.5, s - 1, s + 0.5, x + l * a, -y, CANTERA)
  }
  t.liso.caja(a * 2 - 0.4, f * 2 - 0.4, s - 0.8, s + 0.34, x, -y, AGUA)
  t.liso.caja(4.8, 0.42, s, s + 6.4, x, -y, MARMOL)
  // El texto se sugiere con renglones hundidos: de lejos se lee como en la foto
  for (let k = 0; k < 17; k++) {
    for (let u = -1.9, j = k * 5; u < 1.75; j++) {
      const w = Math.min(0.12 + (j * 7 % 6) * 0.075, 1.95 - u)
      t.liso.caja(w, 0.02, s + 5.75 - k * 0.27, s + 5.85 - k * 0.27, x + u + w / 2, -(y - 0.215), '#8d8c84')
      u += w + 0.09
    }
  }
  const n = y + 0.62, m = t.muro, z = s + 2.15
  t.liso.caja(2.1, 0.75, s, s + 1.95, x, -n, '#2f3533').caja(1.75, 0.8, s + 1.95, z, x, -n, '#b99a63')
  for (const l of [-1, 1]) {
    m.add(new THREE.CylinderGeometry(0.15, 0.12, 1.15, 8), BRONCE, x + l * 0.17, z + 0.58, -n)
    m.add(new THREE.CylinderGeometry(0.09, 0.08, 0.95, 7).rotateZ(l * 0.16), BRONCE, x + l * 0.46, z + 1.62, -n)
  }
  m.add(new THREE.CylinderGeometry(0.33, 0.27, 1.1, 10), BRONCE, x, z + 1.66, -n).add(new THREE.CylinderGeometry(0.3, 0.38, 0.95, 10, 1, true, Math.PI / 2, Math.PI), BRONCE, x, z + 0.85, -n, Math.PI / 2)
  m.add(new THREE.SphereGeometry(0.21, 10, 8).scale(0.88, 1.12, 1), BRONCE, x, z + 2.52, -n).add(new THREE.CylinderGeometry(0.1, 0.13, 0.25, 8), BRONCE, x, z + 2.27, -n).caja(0.34, 0.12, z + 0.85, z + 1.1, x - 0.5, -(n + 0.16), BRONCE)
  // Cada surtidor: un chorro fino que se abre en gotas
  for (let k = 0; k < 9; k++) for (const l of [-1, 1]) {
    const cx = x - a + 1.2 + k * (a - 1.2) / 4, cz = -(y + l * (f - 1)), h = 1.5 + (k * 5 % 4) * 0.18
    t.liso.add(new THREE.CylinderGeometry(0.02, 0.045, h, 4, 1, true), '#f4fafb', cx, s + 0.34 + h / 2, cz)
    for (let g = 0; g < 9; g++) {
      const q = g * 2.4, d = 0.05 + g * 0.028
      t.liso.add(new THREE.TetrahedronGeometry(0.075 - g * 0.004), '#f4fafb', cx + Math.cos(q) * d, s + 0.38 + h - g * g * 0.014, cz + Math.sin(q) * d, q)
    }
  }
  // Jardineras cuadradas con seto bajo
  for (const jx of [54, 74]) for (const jy of [-24, -12, 0]) {
    const h = t.suelo(jx, jy)
    t.cantera.caja(4.4, 4.4, h - 0.4, h + 0.42, jx, -jy, CANTERA)
    t.liso.caja(3.8, 3.8, h, h + 0.95, jx, -jy, '#3f5a2a').caja(3, 3, h, h + 1, jx, -jy, '#6f8a45')
  }
}

export const OBRAS: Obra[] = [
  { id: 'plaza-de-armas', centro: [-143, -4], haz: plaza },
  { id: 'plaza-ocampo', centro: [64, -25], haz: ocampo },
]
