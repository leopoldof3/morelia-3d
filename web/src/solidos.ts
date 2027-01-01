import * as THREE from 'three'

/** Celdas del índice de cada malla y, adentro, las de la zona que rodea a quien anda. */
const CELDA = 12, FINA = 2, LADO = CELDA * 3 / FINA
/** Triángulos que se revisan de una vez antes de mirar el reloj. */
const TANDA = 4000

type Indice = { geometria: THREE.BufferGeometry; celdas: Map<number, number[]>; van: number; listo: boolean }
const clave = (i: number, j: number) => i * 1e5 + j

/** Los muros, pisos y escalones que de verdad se dibujan alrededor de un punto, para no atravesarlos. Coordenadas de mapa: x al este, y al norte, z hacia arriba. */
export class Solidos {
  private indices = new WeakMap<THREE.Mesh, Indice>()
  private mallas: THREE.Mesh[] = []
  private visto = 0; private ox = 1e9; private oy = 0; private oz = 0; private alto = 0; private sucio = true
  /** Nueve números por triángulo. */
  private tri = new Float32Array(9 * 8192); private n = 0
  private rejilla: number[][] = Array.from({ length: LADO * LADO }, () => [])
  constructor(private raices: () => THREE.Object3D[]) {}

  /** Falta conocer alguna malla de alrededor. */
  get faltan() { return this.mallas.some(m => !this.indices.get(m)?.listo) }

  /** Suelta las mallas, para que los bloques que se descargan no se queden en memoria. */
  olvida() { this.mallas = []; this.visto = 0; this.sucio = true }

  /** Junta lo que hay alrededor. Las mallas nuevas se recorren una sola vez, a ratos de `ms`. `alto` es hasta dónde mirar hacia arriba. */
  mira(x: number, y: number, z: number, ms = 3, alto = 9) {
    const ahora = performance.now(), i = Math.floor(x / CELDA), j = Math.floor(y / CELDA), movio = i !== this.ox || j !== this.oy
    if (movio || ahora - this.visto > 500) { this.visto = ahora; this.busca(x, y) }
    for (const m of this.mallas) {
      let d = this.indices.get(m)
      if (!d || d.geometria !== m.geometry) this.indices.set(m, d = { geometria: m.geometry, celdas: new Map(), van: 0, listo: false })
      while (!d.listo) {
        this.recorre(m, d)
        if (d.listo) this.sucio = true
        if (performance.now() - ahora > ms) break
      }
      if (performance.now() - ahora > ms) break
    }
    if (movio || this.sucio || Math.abs(z - this.oz) > 2 || alto !== this.alto) { this.ox = i; this.oy = j; this.oz = z; this.alto = alto; this.junta() }
  }

  private busca(x: number, y: number) {
    const v = new THREE.Vector3(), lista: [d: number, m: THREE.Mesh][] = []
    const ve = (o: THREE.Object3D) => {
      if (!o.visible) return
      const m = o as THREE.Mesh
      if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !(m.geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry && !m.userData.suelo && !Array.isArray(m.material) && m.material.depthWrite) {
        const e = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!), d = Math.hypot(v.copy(e.center).applyMatrix4(m.matrixWorld).x - x, v.z + y) - e.radius * m.matrixWorld.getMaxScaleOnAxis()
        if (d < CELDA * 2) lista.push([d, m])
      }
      for (const h of o.children) ve(h)
    }
    for (const r of this.raices()) ve(r)
    const nuevas = lista.sort((a, b) => a[0] - b[0]).map(l => l[1])
    if (nuevas.length !== this.mallas.length || nuevas.some(m => !this.mallas.includes(m))) this.sucio = true
    this.mallas = nuevas
  }

  /** Lleva un triángulo al mapa. */
  private lee(m: THREE.Mesh, t: number, o: Float32Array, en: number) {
    const g = m.geometry, p = g.attributes.position, ix = g.index, e = m.matrixWorld.elements
    for (let k = 0; k < 3; k++) {
      const q = ix ? ix.getX(t * 3 + k) : t * 3 + k, x = p.getX(q), y = p.getY(q), z = p.getZ(q)
      o[en + k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]
      o[en + k * 3 + 1] = -(e[2] * x + e[6] * y + e[10] * z + e[14])
      o[en + k * 3 + 2] = e[1] * x + e[5] * y + e[9] * z + e[13]
    }
  }
  private uno = new Float32Array(9)
  private recorre(m: THREE.Mesh, d: Indice) {
    const g = m.geometry, total = Math.floor((g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3), fin = Math.min(total, d.van + TANDA), a = this.uno
    for (; d.van < fin; d.van++) {
      this.lee(m, d.van, a, 0)
      const i1 = Math.floor(Math.max(a[0], a[3], a[6]) / CELDA), j1 = Math.floor(Math.max(a[1], a[4], a[7]) / CELDA)
      for (let i = Math.floor(Math.min(a[0], a[3], a[6]) / CELDA); i <= i1; i++) for (let j = Math.floor(Math.min(a[1], a[4], a[7]) / CELDA); j <= j1; j++) {
        const k = clave(i, j), l = d.celdas.get(k)
        l ? l.push(d.van) : d.celdas.set(k, [d.van])
      }
    }
    d.listo = d.van >= total
  }

  private junta() {
    this.sucio = false
    this.n = 0
    for (const l of this.rejilla) l.length = 0
    const x0 = (this.ox - 1) * CELDA, y0 = (this.oy - 1) * CELDA, abajo = this.oz - 5, arriba = this.oz + this.alto
    for (const m of this.mallas) {
      const d = this.indices.get(m), puestos = new Set<number>()
      if (!d) continue
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of d.celdas.get(clave(this.ox + i, this.oy + j)) ?? []) {
        if (puestos.has(t)) continue
        puestos.add(t)
        const o = this.n * 9
        if (o + 9 > this.tri.length) { const mas = new Float32Array(this.tri.length * 2); mas.set(this.tri); this.tri = mas }
        const a = this.tri
        this.lee(m, t, a, o)
        if (Math.min(a[o + 2], a[o + 5], a[o + 8]) > arriba || Math.max(a[o + 2], a[o + 5], a[o + 8]) < abajo) continue
        const u1 = Math.min(LADO - 1, Math.floor((Math.max(a[o], a[o + 3], a[o + 6]) - x0) / FINA)), v1 = Math.min(LADO - 1, Math.floor((Math.max(a[o + 1], a[o + 4], a[o + 7]) - y0) / FINA))
        for (let u = Math.max(0, Math.floor((Math.min(a[o], a[o + 3], a[o + 6]) - x0) / FINA)); u <= u1; u++) for (let v = Math.max(0, Math.floor((Math.min(a[o + 1], a[o + 4], a[o + 7]) - y0) / FINA)); v <= v1; v++) this.rejilla[u * LADO + v].push(o)
        this.n++
      }
    }
  }
  private celda(x: number, y: number) {
    const u = Math.floor((x - (this.ox - 1) * CELDA) / FINA), v = Math.floor((y - (this.oy - 1) * CELDA) / FINA)
    return u >= 0 && v >= 0 && u < LADO && v < LADO ? this.rejilla[u * LADO + v] : NADA
  }
  /** Altura de un triángulo bajo un punto, o nada si no lo cubre o es un muro. */
  private sobre(o: number, x: number, y: number) {
    const a = this.tri, ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2], c = ux * vy - uy * vx
    if (!c) return NaN
    const px = x - a[o], py = y - a[o + 1], s = (px * vy - py * vx) / c, t = (ux * py - uy * px) / c
    if (s < 0 || t < 0 || s + t > 1) return NaN
    return this.llano(o) ? a[o + 2] + uz * s + vz * t : NaN
  }
  /** Se puede estar de pie encima: se inclina menos de 50 grados. */
  private llano(o: number) {
    const a = this.tri, ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2], c = Math.abs(ux * vy - uy * vx)
    return c > .64 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, c)
  }
  /** El piso más alto que no pase de `tope`, o -Infinity. */
  piso(x: number, y: number, tope: number) {
    let mejor = -Infinity
    for (const o of this.celda(x, y)) { const z = this.sobre(o, x, y); if (z <= tope && z > mejor) mejor = z }
    return mejor
  }
  /** Hay algo encima, hasta donde alcanzó `mira`. */
  techado(x: number, y: number, z: number) { return this.celda(x, y).some(o => this.sobre(o, x, y) > z) }

  /** Saca un círculo de los muros que corta a cada altura. Devuelve cuánto lo movió. */
  aparta(x: number, y: number, r: number, alturas: number[], o: [number, number]) {
    const a = this.tri, x0 = x, y0 = y
    for (let vez = 0; vez < 4; vez++) {
      let hondo = .001, mx = 0, my = 0
      for (let u = Math.floor((x - r) / FINA); u <= Math.floor((x + r) / FINA); u++) for (let v = Math.floor((y - r) / FINA); v <= Math.floor((y + r) / FINA); v++) for (const t of this.celda((u + .5) * FINA, (v + .5) * FINA)) for (const h of alturas) {
        // Por dónde corta el triángulo a esa altura. Una calle en subida también la cruza, pero sobre ella se anda
        if (this.llano(t)) continue
        let n = 0, ax = 0, ay = 0, bx = 0, by = 0
        for (let k = 0; k < 9; k += 3) {
          const p = t + k, q = t + (k + 3) % 9, zp = a[p + 2] - h, zq = a[q + 2] - h
          if (zp > 0 === zq > 0) continue
          const s = zp / (zp - zq), cx = a[p] + (a[q] - a[p]) * s, cy = a[p + 1] + (a[q + 1] - a[p + 1]) * s
          if (n++) { bx = cx; by = cy } else { ax = cx; ay = cy }
        }
        if (n < 2) continue
        const ex = bx - ax, ey = by - ay, l = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1))), dx = x - ax - ex * l, dy = y - ay - ey * l, d = Math.hypot(dx, dy)
        if (r - d <= hondo) continue
        hondo = r - d
        if (d > 1e-4) { mx = dx / d * hondo; my = dy / d * hondo } else { const e = Math.hypot(ex, ey) || 1; mx = -ey / e * hondo; my = ex / e * hondo }
      }
      if (!mx && !my) break
      x += mx; y += my
    }
    o[0] = x - x0; o[1] = y - y0
    return o
  }

  /** Hasta dónde llega un rayo antes de topar. La dirección va normalizada. */
  rayo(x: number, y: number, z: number, dx: number, dy: number, dz: number, largo: number) {
    const a = this.tri, vistos = new Set<number[]>()
    let menor = largo
    for (let s = 0; s <= largo + .5; s += .5) for (const [i, j] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) vistos.add(this.celda(x + dx * s + i, y + dy * s + j))
    for (const l of vistos) for (const o of l) {
      const ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2]
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz
      if (Math.abs(det) < 1e-9) continue
      const tx = x - a[o], ty = y - a[o + 1], tz = z - a[o + 2], s = (tx * px + ty * py + tz * pz) / det
      if (s < 0 || s > 1) continue
      const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, t = (dx * qx + dy * qy + dz * qz) / det
      if (t < 0 || s + t > 1) continue
      const d = (vx * qx + vy * qy + vz * qz) / det
      if (d > 0 && d < menor) menor = d
    }
    return menor
  }
}
const NADA: number[] = []
