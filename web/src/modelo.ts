import * as THREE from 'three'
import type { Arbol } from './arboles'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { marca, Nichos, type Figura } from './santos'
import { labrada, Talla } from './talla'
import { clave, Claro, vano } from './vanos'

export const CANTERA = '#d8b3a1', CLARA = '#e8cfc0', OSCURA = '#bb9482', HUECO = '#4a3a36', TEJA = '#b98a77', BRONCE = '#4d4a40', HIERRO = '#4b4542', MADERA = '#6b4632'

/** Normales de 8 bits y colores de 16: la mitad de memoria, sin diferencia a la vista. */
function compacta(g: THREE.BufferGeometry) {
  const { normal, color } = g.attributes, n = normal.count, nor = new Int8Array(n * 4), col = new Uint16Array(n * 4)
  for (let i = 0; i < n; i++) {
    nor.set([Math.round(normal.getX(i) * 127), Math.round(normal.getY(i) * 127), Math.round(normal.getZ(i) * 127)], i * 4)
    col.set([Math.min(1, color.getX(i)) * 65535, Math.min(1, color.getY(i)) * 65535, Math.min(1, color.getZ(i)) * 65535, 65535], i * 4)
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true))
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true))
  return g
}

/** Vidrio de farol: en la cantera se prende de noche. */
export const farola = <G extends THREE.BufferGeometry>(g: G) => { g.userData.luz = true; return g }

/** Piezas en metros, eje local: +x este, +y arriba, +z sur. */
export class Modelo {
  piezas: THREE.BufferGeometry[] = []
  /** Árboles y palmas que acompañan al modelo, en coordenadas de la ciudad. Los dibuja el vivero. */
  plantas: Arbol[] = []
  /** Carátulas que llevan manecillas: lugar, giro y radio. Las mueve `monumentos` con la hora del visor. */
  relojes: THREE.Matrix4[] = []
  add(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, giro = 0) {
    const talla = g.userData.talla as [number, number, number] | undefined, lisa = g.userData.luz ? -2.4 : g.userData.lisa ? -2 : -1, claro = g.userData.vano as [Claro, number, number] | undefined
    g = g.index ? g.toNonIndexed() : g
    // Relieve labrado: repetición de las UV y número de capa; -1 es piedra sin labrar, -2 no es piedra, -2.4 alumbra de noche y de -3 para abajo es un vano con sus metros
    const uv = g.attributes.uv, t = new Float32Array(g.attributes.position.count * 3), k = claro && clave(claro, x, y, z)
    if (k) for (let i = 0, p = g.attributes.position; i < p.count; i++) t.set([p.getX(i), p.getY(i), k], i * 3)
    else for (let i = 0; i < t.length; i += 3) if (talla) { t[i] = uv.getX(i / 3) * talla[1]; t[i + 1] = uv.getY(i / 3) * talla[2]; t[i + 2] = talla[0] } else t[i + 2] = lisa
    g.setAttribute('talla', new THREE.BufferAttribute(t, 3))
    g.deleteAttribute('uv')
    g.userData = { labrada: !!talla, vano: !!claro }
    g.rotateY(giro)
    g.translate(x, y, z)
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(a, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
    this.piezas.push(g)
    return this
  }
  /** Un santo de cantera de pie en y, que mira hacia `giro`. `quien` es una figura o un número que la elige. */
  santo(alto: number, quien: Figura | number, color: string, x: number, y: number, z: number, giro = 0) {
    this.piezas.push(marca(alto, quien, color).rotateY(giro).translate(x, y, z))
    return this
  }
  reloj(r: number, x: number, y: number, z: number, giro = 0) {
    this.relojes.push(new THREE.Matrix4().makeRotationY(giro).setPosition(x, y, z).scale(new THREE.Vector3(r, r, r)))
    return this
  }
  caja(w: number, d: number, y0: number, y1: number, x = 0, z = 0, color = CANTERA, giro = 0) {
    return this.add(new THREE.BoxGeometry(w, y1 - y0, d), color, x, (y0 + y1) / 2, z, giro)
  }
  prisma(r: number, lados: number, y0: number, y1: number, x = 0, z = 0, color = CANTERA, r1 = r) {
    return this.add(new THREE.CylinderGeometry(r1, r, y1 - y0, lados), color, x, (y0 + y1) / 2, z, lados === 8 ? Math.PI / 8 : lados === 4 ? Math.PI / 4 : 0)
  }
  /** Paño labrado de frente a `giro`, con su base en y. */
  labra(capa: Talla, w: number, h: number, x: number, y: number, z: number, giro = 0, u = 1, v = 1, color = CLARA) {
    return this.add(labrada(new THREE.PlaneGeometry(w, h), capa, u, v), color, x, y + h / 2, z, giro)
  }
  cupula(r: number, y: number, alto: number, x = 0, z = 0, color = CANTERA, lados = 24) {
    const g = new THREE.SphereGeometry(r, lados, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    g.scale(1, alto / r, 1)
    return this.add(g, color, x, y, z)
  }
  pinaculo(x: number, z: number, y: number, h: number, color = CLARA) {
    return this.caja(h * 0.28, h * 0.28, y, y + h * 0.35, x, z, color).prisma(h * 0.16, 6, y + h * 0.35, y + h, x, z, color, 0.03)
  }
  cruz(y0: number, y1: number, x = 0, z = 0, giro = 0) {
    const h = y1 - y0, g = Math.max(0.16, h * 0.07)
    return this.caja(g, g, y0, y1, x, z, HIERRO).caja(h * 0.5, g, y0 + h * 0.62, y0 + h * 0.62 + g, x, z, HIERRO, giro)
  }
  /** Muro centrado en x, z con vanos de medio punto. El giro lo orienta alrededor del eje vertical. */
  arcada(w: number, y0: number, y1: number, grueso: number, vanos: number, x: number, z: number, giro: number, color = CANTERA, luz = 0.5, base = 0.12, clave = 0.84) {
    const h = y1 - y0, s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(p => new THREE.Vector2(...p as [number, number])))
    const paso = w * 0.86 / vanos, r = paso * luz / 2
    for (let i = 0; i < vanos; i++) {
      const cx = (i - (vanos - 1) / 2) * paso, imposta = h * clave - r
      const p = new THREE.Path()
      p.moveTo(cx - r, h * base).lineTo(cx - r, imposta)
      p.absarc(cx, imposta, r, Math.PI, 0, true)
      p.lineTo(cx + r, h * base).closePath()
      s.holes.push(p)
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: grueso, bevelEnabled: false, curveSegments: 8 })
    g.translate(0, 0, -grueso)
    return this.add(g, color, x, y0, z, giro)
  }
  /** Varilla redonda de pie, sin tapas. */
  varilla(r: number, y0: number, y1: number, x: number, z: number, color = HIERRO, lados = 6) {
    return this.add(new THREE.CylinderGeometry(r, r, y1 - y0, lados, 1, true), color, x, (y0 + y1) / 2, z)
  }
  /** Puerta o ventana con su marco sobre un paño. */
  vano(w: number, h: number, x: number, y: number, z: number, giro = 0, arco = true, clase = !arco ? Claro.ventana : w > 2.4 ? Claro.porton : Claro.vitralPunto, madera = MADERA) {
    const forma = (e: number) => {
      const s = new THREE.Shape(), a = w / 2 + e, top = h - (arco ? w / 2 : 0)
      s.moveTo(-a, 0).lineTo(-a, top)
      if (arco) s.absarc(0, top, a, Math.PI, 0, true)
      else s.lineTo(-a, top + e).lineTo(a, top + e)
      s.lineTo(a, 0)
      return s
    }
    const n = [Math.sin(giro), Math.cos(giro)]
    // Marco hueco con repisa: el paño queda metido y el derrame sigue hacia adentro
    const aro = forma(Math.min(0.35, w * 0.3)), claro = forma(0)
    aro.holes.push(new THREE.Path(claro.getPoints(9)))
    this.add(new THREE.ExtrudeGeometry(aro, { depth: 0.2, bevelEnabled: false, curveSegments: 9 }), CLARA, x, y, z, giro)
    if (h < 3.2) this.caja(w + 1, 0.34, y - 0.2, y, x + n[0] * 0.17, z + n[1] * 0.17, CLARA, giro)
    return this.add(vano(new THREE.ShapeGeometry(claro, 9), clase, w, h), madera, x + n[0] * 0.04, y, z + n[1] * 0.04, giro)
  }
  malla(material: THREE.Material, x: number, y: number, norte: number) {
    // Solo la cantera lee la talla
    for (const g of this.piezas) {
      if (!material.userData.talla) {
        g.deleteAttribute('talla')
        // Sin ese material el vano queda como hueco oscuro
        if (g.userData.vano) { const c = new THREE.Color(HUECO), k = g.attributes.color; for (let i = 0; i < k.count; i++) k.setXYZ(i, c.r, c.g, c.b) }
      }
      else if (!g.attributes.talla) g.setAttribute('talla', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(-1), 3))
    }
    const m = new THREE.Mesh(compacta(mergeGeometries(this.piezas)), material)
    m.position.set(x, y, -norte)
    m.castShadow = m.receiveShadow = true
    return m
  }
  /** Dos mallas: la forma grande y las piezas chicas, que de lejos se esconden sin que se note. */
  capas(material: THREE.Material, x: number, y: number, norte: number, cual: 'las dos' | 'gruesa' | 'fina' = 'las dos') {
    const gruesa = new Modelo(), fina = new Modelo(), s = new THREE.Vector3(), santos = this.piezas.filter(g => 'santo' in g.userData)
    for (const g of this.piezas) {
      if ('santo' in g.userData) continue
      g.computeBoundingBox()
      const [, b, c] = g.boundingBox!.getSize(s).toArray().sort((p, q) => p - q)
      ;(c > 2.6 && b > 0.9 ? gruesa : fina).piezas.push(g)
    }
    const mallas = [gruesa, fina].map((m, i) => m.piezas.length && cual !== (i ? 'gruesa' : 'fina') ? m.malla(material, x, y, norte) : null)
    if (santos.length) mallas[1]?.add(new Nichos(santos, x, y, -norte))
    return mallas
  }
}
/** Anota a qué altura está el suelo bajo cada punto: de noche los reflectores de la cantera alumbran desde ahí. */
export function alPie(m: THREE.Mesh, suelo: (x: number, y: number) => number) {
  const p = m.geometry.attributes.position, a = new Float32Array(p.count)
  for (let i = 0; i < a.length; i++) a[i] = suelo(m.position.x + p.getX(i), -m.position.z - p.getZ(i))
  m.geometry.setAttribute('pie', new THREE.BufferAttribute(a, 1))
  return m
}
/** Lo que solo se dibuja de cerca, con el punto de la ciudad donde está. */
export type Fino = { x: number; y: number; m: THREE.Object3D }


type Cuerpo = { w: number; y0: number; y1: number; vanos?: number; octagono?: boolean }
const LADOS = [0, 1, 2, 3].map(i => i * Math.PI / 2)

export function torre(m: Modelo, x: number, z: number, cuerpos: Cuerpo[], remate: { cupula: number; linterna: number; cruz: number; color?: string }) {
  for (const { w, y0, y1, vanos = 0, octagono } of cuerpos) {
    const h = y1 - y0, cornisa = Math.min(0.8, h * 0.09), alto = y1 - cornisa
    if (!vanos) {
      m.caja(w, w, y0, alto, x, z)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.caja(w * 0.13, w * 0.13, y0, alto, x + sx * w * 0.45, z + sz * w * 0.45, CLARA)
    } else if (octagono) {
      const lado = w * 0.4142
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4
        m.arcada(lado * 1.02, y0, alto, w * 0.09, 1, x + Math.sin(a) * w / 2, z + Math.cos(a) * w / 2, a, CANTERA, 0.62)
        const b = a + Math.PI / 8, R = w / 2 / Math.cos(Math.PI / 8)
        m.prisma(0.24, 6, y0, alto, x + Math.sin(b) * R, z + Math.cos(b) * R, CLARA)
      }
      m.prisma(w * 0.2, 8, y0, alto, x, z, OSCURA)
    } else {
      for (const a of LADOS) m.arcada(w, y0, alto, w * 0.12, vanos, x + Math.sin(a) * w / 2, z + Math.cos(a) * w / 2, a, CANTERA, vanos > 1 ? 0.56 : 0.44)
      for (const a of LADOS) for (let i = 0; i <= vanos; i++) {
        const t = (i / vanos - 0.5) * w * 0.9, n = [Math.sin(a), Math.cos(a)]
        m.prisma(w * 0.032, 6, y0, alto, x + n[0] * (w / 2 + 0.1) + n[1] * t, z + n[1] * (w / 2 + 0.1) - n[0] * t, CLARA)
      }
      m.caja(w * 0.2, w * 0.2, y0, alto, x, z, OSCURA)
    }
    if (octagono) m.prisma(w * 0.6, 8, alto, y1, x, z, CLARA)
    else {
      m.caja(w * 1.07, w * 1.07, alto, y1, x, z, CLARA)
      const friso = Math.min(0.8, h * 0.08)
      for (const a of LADOS) m.labra(Talla.friso, w * 0.8, friso, x + Math.sin(a) * (w / 2 + 0.03), alto - friso, z + Math.cos(a) * (w / 2 + 0.03), a, Math.round(w * 0.8 / friso / 1.2), 1, CANTERA)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.pinaculo(x + sx * w * 0.47, z + sz * w * 0.47, y1, Math.min(2.6, w * 0.24))
    }
  }
  const { w, y1 } = cuerpos[cuerpos.length - 1], r = w * 0.42
  m.cupula(r, y1, remate.cupula - y1, x, z, remate.color ?? CANTERA, 16)
  m.prisma(r * 0.28, 8, remate.cupula - 0.3, remate.linterna - 0.5, x, z, CLARA)
  m.cupula(r * 0.34, remate.linterna - 0.5, 0.5, x, z, CANTERA, 12)
  m.cruz(remate.linterna, remate.cruz, x, z)
}

export function cupulaMayor(m: Modelo, x: number, z: number, r: number, y0: number, tambor: number, alto: number, linterna: number, cruz: number, color: string, gajos = CLARA) {
  m.prisma(r * 1.06, 8, y0, tambor, x, z)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, R = r * 1.06 * Math.cos(Math.PI / 8)
    m.vano(r * 0.28, (tambor - y0) * 0.68, x + Math.sin(a) * R, y0 + (tambor - y0) * 0.14, z + Math.cos(a) * R, a)
  }
  m.prisma(r * 1.14, 8, tambor - 0.5, tambor, x, z, CLARA)
  m.cupula(r, tambor, alto - tambor, x, z, color)
  for (let i = 0; i < 8; i++) {
    const g = new THREE.TorusGeometry(r, 0.14, 4, 10, Math.PI / 2)
    g.scale(1, (alto - tambor) / r, 1)
    m.add(g, gajos, x, tambor, z, i * Math.PI / 4 + Math.PI / 8)
  }
  m.prisma(r * 0.22, 8, alto - 0.3, linterna - r * 0.2, x, z, CLARA)
  m.cupula(r * 0.26, linterna - r * 0.2, r * 0.2, x, z, color, 12)
  m.cruz(linterna, cruz, x, z)
}
