import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { altura, azar, type Malla } from '../datos'
import { alPie, type Fino } from '../modelo'
import { arboleda, follaje } from '../arboles'
import { CLASES, Taller, type Clase, type Obra, type Planta } from './taller'

/** Cada archivo de zona exporta una lista `OBRAS`. */
const ZONAS = import.meta.glob<{ OBRAS: Obra[] }>('./zona-*.ts', { eager: true })

type Estado = { obra: Obra; x: number; y: number; lista: boolean; fina: THREE.Group | null }
const FORMA = 1800

/** Edificios reconocibles con modelo propio. Se arman de uno en uno, primero el más cercano, para no trabar la carga.
 * La forma grande se queda; el detalle fino se arma al acercarse y se suelta al alejarse. */
export class Conocidos {
  grupo = new THREE.Group()
  private estados: Estado[] = Object.values(ZONAS).flatMap(z => z.OBRAS).map(obra => ({ obra, x: obra.centro[0], y: obra.centro[1], lista: false, fina: null }))
  private vista = [0, 0, 0]
  private formas = new Map<string, THREE.Mesh>()
  private alcance: number
  constructor(private relieve: Malla, private materiales: Record<Clase, THREE.Material>, private finos: Fino[], private movil: boolean, private hoja: THREE.Material) {
    // En la pantalla de un celular el detalle fino se pierde antes, y su sombra no se nota
    this.alcance = movil ? 380 : 650
    if (movil) for (const f of finos) f.m.castShadow = false
  }
  private lejos(e: { x: number; y: number }) { return Math.max(this.vista[2], Math.hypot(e.x - this.vista[0], e.y - this.vista[1])) }
  /** Edificios que la vista actual todavía espera. */
  get faltan() { return this.estados.filter(e => e.lista ? !e.fina && this.lejos(e) < this.alcance : Math.hypot(e.x - this.vista[0], e.y - this.vista[1]) < FORMA + this.vista[2]).length }
  /** Arma lo pendiente más cercano. Devuelve si había algo. */
  sigue() {
    let e: Estado | undefined, menor = Infinity
    for (const c of this.estados) {
      const d = this.lejos(c)
      if (d < menor && (!c.lista || !c.fina && d < this.alcance)) { e = c; menor = d }
    }
    if (!e) return false
    const conFina = menor < this.alcance, t = new Taller((x, y) => altura(this.relieve, x, y)), fina = new THREE.Group()
    if (e.obra.uso !== undefined) t.vidrio.uso = e.obra.uso
    try { e.obra.haz(t) } catch (error) { console.error('No se pudo armar', e.obra.id, error) }
    for (const k of CLASES) {
      const [g, f] = t[k].capas(this.materiales[k], 0, 0, 0, e.lista ? 'fina' : conFina ? 'las dos' : 'gruesa')
      for (const m of [g, f]) if (m && (k === 'cantera' || k === 'tosco')) alPie(m, t.suelo)
      if (g) this.junta(k, e, g)
      if (f) { f.castShadow = !this.movil; fina.add(f) }
    }
    if (!e.lista && t.arboles.length) this.siembra(t.arboles)
    e.lista = true
    if (conFina) this.grupo.add(e.fina = fina)
    return true
  }
  private siembra(arboles: Planta[]) {
    this.grupo.add(arboleda(this.hoja, arboles.map(({ x, y, z, alto, ancho, lila, especie }) => {
      const r = azar(Math.round(Math.abs(x * 13 + z * 7)) + 1)
      return { x, y, z, alto, ancho: ancho * (0.9 + r() * 0.2), color: follaje(r, lila), especie }
    })))
  }
  /** Las formas grandes van en una sola malla por material y cuadro de 1 km: desde lejos son pocas llamadas de dibujo. */
  private junta(k: Clase, e: Estado, m: THREE.Mesh) {
    const clave = [k, Math.floor(e.x / 1000), Math.floor(e.y / 1000)].join(), previa = this.formas.get(clave)
    if (!previa) { this.formas.set(clave, m); this.grupo.add(m); return }
    const partes = [previa.geometry, m.geometry]
    previa.geometry = mergeGeometries(partes)
    for (const g of partes) g.dispose()
  }
  /** `d` es la distancia aparente de la cámara al punto que mira. Devuelve si algo cambió. */
  mira(x: number, y: number, d: number) {
    this.vista = [x, y, d]
    let cambio = false
    const muestra = (m: THREE.Object3D, ver: boolean) => { if (ver !== m.visible) { m.visible = ver; cambio = true } }
    for (const f of this.finos) muestra(f.m, this.lejos(f) < this.alcance)
    for (const e of this.estados) if (e.fina) {
      const l = this.lejos(e)
      muestra(e.fina, l < this.alcance)
      if (l < this.alcance * 2) continue
      this.grupo.remove(e.fina)
      for (const m of e.fina.children) (m as THREE.Mesh).geometry.dispose()
      e.fina = null
    }
    return cambio
  }
}
