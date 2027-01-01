import * as THREE from 'three'
import { alturaPlana, cargar, esquina, LADO, type Malla } from './datos'
import { materialFigura, Tropa } from './figuras'
import { BRILLO, bulto, type Bulto, Flota, TIPOS, type Tipo } from './vehiculos'

const BLANCA = new THREE.Color('#e9e6da'), AMARILLA = new THREE.Color('#efb647')
/** De cada veinte cajones, cuántos tocan a cada tipo. */
const REPARTO = ([['sedan', 6], ['compacto', 5], ['suv', 5], ['pickup', 2], ['van', 1], ['vocho', 1]] as [Tipo, number][]).flatMap(([t, n]) => Array<number>(n).fill(TIPOS.indexOf(t)))
const PINTURA = ['#f2f2ef', '#f2f2ef', '#d8dadb', '#b9bdc0', '#8d9296', '#3a3d41', '#1f2124', '#1f2124', '#9c2a26', '#b23a30', '#2c4a78', '#3f6c8f', '#5e4a3a', '#c7b492'].map(c => new THREE.Color(c))

/** Autos y rayas de los estacionamientos. Solo existen alrededor del punto que se mira. */
export class Estacionados {
  grupo = new THREE.Group()
  private flota: Flota
  private rayas: THREE.InstancedMesh
  private donde = new THREE.Vector2(1e9, 0)
  private firma = ''
  private luminarias: Tropa; private charcos: THREE.InstancedMesh
  private inicio = new Map<string, [number, number]>()
  /** Cajones que se dibujarían sobre otro. */
  private sobra: Uint8Array; private celdas = new Map<number, [x: number, y: number, ux: number, uy: number][]>()
  constructor(private relieve: Malla, private datos: DataView, indice: Record<string, number>, private radio: number, private tope: number, noche: { value: number }, private calles: ReadonlyMap<string, Float32Array>) {
    let i = 0
    for (const [k, n] of Object.entries(indice)) { this.inicio.set(k, [i, n]); i += n }
    this.sobra = this.encimados()
    const m = materialFigura(noche)
    const cabe = (n: number) => Math.ceil(tope * n)
    this.flota = new Flota(noche, { sedan: cabe(.4), compacto: cabe(.35), suv: cabe(.35), pickup: cabe(.16), van: cabe(.1), vocho: cabe(.1) }, true, tope < 1000 ? [14, 60] : [36, 120])
    const raya = new THREE.BufferGeometry(), v: number[] = []
    for (const s of [-1.3, 1.3]) v.push(-2.4, 0, s - 0.05, -2.4, 0, s + 0.05, 2.4, 0, s + 0.05, -2.4, 0, s - 0.05, 2.4, 0, s + 0.05, 2.4, 0, s - 0.05)
    raya.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    raya.computeVertexNormals()
    this.rayas = new THREE.InstancedMesh(raya, new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), datos.byteLength / 6)
    this.rayas.frustumCulled = false
    this.rayas.receiveShadow = true
    this.luminarias = new Tropa('luminaria', m, 160, true)
    const c = document.createElement('canvas'), g = c.getContext('2d')!, brillo = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    c.width = c.height = 64
    brillo.addColorStop(0, 'rgba(255,255,255,.8)'); brillo.addColorStop(.5, 'rgba(255,255,255,.28)'); brillo.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = brillo; g.fillRect(0, 0, 64, 64)
    this.charcos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#ffc488', opacity: .34, ...BRILLO, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 160)
    this.charcos.frustumCulled = false
    this.charcos.renderOrder = .5
    this.grupo.add(this.rayas, this.charcos, this.luminarias.grupo, this.flota.grupo)
  }
  private cajon(at: number, ox: number, oy: number) { const g = this.datos.getUint8(at + 4) / 256 * Math.PI * 2; return [ox + this.datos.getUint16(at, true) / 10, oy + this.datos.getUint16(at + 2, true) / 10, Math.cos(g), Math.sin(g)] as [number, number, number, number] }
  private vecinos(x: number, y: number) { const r = []; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) r.push(...this.celdas.get(Math.floor(x / 6 + i) * 1e5 + Math.floor(y / 6 + j)) ?? []); return r }
  /** Recorre los cajones de la ciudad y deja el primero de los que se enciman. */
  private encimados() {
    const sobra = new Uint8Array(this.datos.byteLength / 6)
    for (const [k, [i0, n]] of this.inicio) {
      const [ox, oy] = esquina(k)
      for (let i = i0; i < i0 + n; i++) {
        const a = this.cajon(i * 6, ox, oy), [x, y, ux, uy] = a
        if (this.vecinos(x, y).some(([X, Y, vx, vy]) => {
          const dx = X - x, dy = Y - y, c = Math.abs(ux * vx + uy * vy), s = Math.abs(ux * vy - uy * vx), libra = s > .3 ? .05 : .4
          // Rectángulos de 5 x 2.6 m: se enciman si ninguno de sus cuatro ejes los separa
          const l = 2.5 + 2.5 * c + 1.3 * s - libra, w = 1.3 + 2.5 * s + 1.3 * c - libra
          return Math.abs(dx * ux + dy * uy) < l && Math.abs(dy * ux - dx * uy) < w && Math.abs(dx * vx + dy * vy) < l && Math.abs(dy * vx - dx * vy) < w
        })) { sobra[i] = 1; continue }
        const q = Math.floor(x / 6) * 1e5 + Math.floor(y / 6), l = this.celdas.get(q)
        l ? l.push(a) : this.celdas.set(q, [a])
      }
    }
    return sobra
  }
  mira(ojo: THREE.Vector3, camara: THREE.Camera) { this.flota.mira(ojo, camara) }
  noche(v: number) { this.charcos.visible = v > .3 }
  /** Con qué se topa quien anda por aquí: autos y postes, en círculos de x, y y radio. */
  puestos: Bulto[] = []
  /** Rellena la zona visible. Regresa verdadero si cambió. */
  enfoca(x: number, y: number) {
    const firma = [...this.calles.keys()].join()
    if (firma === this.firma && this.donde.distanceTo(new THREE.Vector2(x, y)) < this.radio * 0.2) return false
    this.firma = firma
    this.donde.set(x, y)
    const cerca: [d: number, x: number, y: number, giro: number, semilla: number, raya: boolean][] = [], R = this.radio
    for (const [k, [i0, n]] of this.inicio) {
      const [ox, oy] = esquina(k)
      if (ox > x + R || ox + LADO < x - R || oy > y + R || oy + LADO < y - R) continue
      for (let i = i0; i < i0 + n; i++) {
        const at = i * 6, px = ox + this.datos.getUint16(at, true) / 10, py = oy + this.datos.getUint16(at + 2, true) / 10, d = (px - x) ** 2 + (py - y) ** 2
        if (d < R * R && !this.sobra[i]) cerca.push([d, px, py, this.datos.getUint8(at + 4) / 256 * Math.PI * 2, this.datos.getUint8(at + 5), true])
      }
    }
    for (const l of this.calles.values()) for (let i = 0; i < l.length; i += 4) {
      const d = (l[i] - x) ** 2 + (l[i + 1] - y) ** 2
      if (d < R * R * .5) cerca.push([d, l[i], l[i + 1], l[i + 2], l[i + 3], false])
    }
    // Conservar las rayas de todo el lote. Dar preferencia a los vehículos
    // cercanos sin dejar media explanada vacía en una pantalla pequeña.
    const prioridad = ([d, , , , semilla]: typeof cerca[number]) =>
      semilla ? (d + 3600) * (.035 + (semilla * 157 % 257) / 257) : Infinity
    if (cerca.length > this.tope) cerca.sort((a, b) => prioridad(a) - prioridad(b))
    this.flota.limpia()
    this.puestos = []
    this.luminarias.limpia()
    const m = new THREE.Matrix4()
    let rayas = 0, charcos = 0
    cerca.forEach(([, px, py, r, s, raya], i) => {
      const z = alturaPlana(this.relieve, px, py), e = 2, c = Math.cos(r), sn = Math.sin(r)
      // Sigue la pendiente en ambos ejes para que las rayas no se hundan en el asfalto.
      const pendiente = (x: number, y: number) => (alturaPlana(this.relieve, px + x * e, py + y * e) - alturaPlana(this.relieve, px - x * e, py - y * e)) / (2 * e)
      const largo = pendiente(c, sn), ancho = pendiente(sn, -c), cabeceo = Math.atan(largo)
      if (raya) {
        // Un poste cada tantos cajones, en la esquina del cajón
        if ((Math.round(px * 10) * 7 + Math.round(py * 10) * 13) % 23 === 0 && charcos < 160) {
          const lx = px + c * 2.55 + sn * 1.3, ly = py + sn * 2.55 - c * 1.3, lz = alturaPlana(this.relieve, lx, ly)
          // Solo donde no cae dentro del cajón de otra fila
          if (!this.vecinos(lx, ly).some(([x, y, ux, uy]) => Math.abs((lx - x) * ux + (ly - y) * uy) < 2.4 && Math.abs((ly - y) * ux - (lx - x) * uy) < 1.15)) {
            this.luminarias.pon(lx, lz, -ly, r, 0, 1, BLANCA)
            this.puestos.push([lx, ly, .28])
            const sube = (a: number, b: number) => (alturaPlana(this.relieve, lx + a, ly + b) - alturaPlana(this.relieve, lx - a, ly - b)) / 20 * 34
            this.charcos.setMatrixAt(charcos++, new THREE.Matrix4().set(34, 0, 0, lx, sube(10, 0), 1, sube(0, -10), lz + .1, 0, 0, 34, -ly, 0, 0, 0, 1))
          }
        }
        this.rayas.setMatrixAt(rayas, m.set(
        c, 0, sn, px,
        largo, 1, ancho, z + 0.035,
        -sn, 0, c, -py,
        0, 0, 0, 1,
      ))
        this.rayas.setColorAt(rayas++, px > 2800 && px < 3400 && py < -3140 && py > -3380 ? AMARILLA : BLANCA)
      }
      if (s && i < this.tope && this.flota.pon(REPARTO[s % 20], px, z + 0.03, -py, r, cabeceo, Math.atan(ancho), PINTURA[(s * 5 + (s >> 4)) % PINTURA.length], s / 255)) this.puestos.push(...bulto(REPARTO[s % 20], px, py, r))
    })
    this.rayas.count = rayas
    this.rayas.visible = rayas > 0
    this.charcos.count = charcos
    this.charcos.instanceMatrix.needsUpdate = true
    this.luminarias.sube()
    this.rayas.instanceMatrix.needsUpdate = true
    if (this.rayas.instanceColor) this.rayas.instanceColor.needsUpdate = true
    this.flota.sube()
    return true
  }
}

export async function abreEstacionados(relieve: Malla, movil: boolean, noche: { value: number }, calles: ReadonlyMap<string, Float32Array>) {
  const [datos, indice] = await Promise.all([cargar('cajones.bin').then(r => r.arrayBuffer()), cargar('cajones.json').then(r => r.json() as Promise<Record<string, number>>)])
  return new Estacionados(relieve, new DataView(datos), indice, movil ? 360 : 520, movil ? 420 : 2300, noche, calles)
}
