import { conTextura } from './textura'
import { cieloAbierto, Cielos } from './contacto'
import { Santos } from './santos'
import { tallas } from './talla'
import { Claro, conVanos } from './vanos'
import * as THREE from 'three'
import { altura, type Malla } from './datos'
import { materialMuro, modernos, type DatosPlazas } from './modernos'
import { alPie, CANTERA, CLARA, cupulaMayor, HIERRO, Modelo, type Fino, OSCURA, torre } from './modelo'
import { acueducto, arriateTarascas, cuartel, palma, plazaMorelos, santuario } from './oriente'
import { arbusto, azulejo, balaustrada, campanario as cuerpoCampanas, cruzForja, planta, damero, escalinata, linterna, nervios, ochavo, otraPiedra, perillon, tambor } from './torres'
import { azotea, lados, Lienzo, PALACIOS, recta, type Punto, type Suelo } from './palacios'
import { conventoSanAgustin, forja, portadaCatedral, portadaCrucero, portadaMonjas, portadaRosas, portadaSanAgustin, portadaSanFrancisco, portadaSanJose } from './portadas'

/** Relojes sobre los basamentos y campanas suspendidas dentro del primer cuerpo. */
function campanario(m: Modelo, x: number, z: number) {
  // Los balcones y las molduras siguen las ocho caras del segundo cuerpo.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, s = Math.sin(a), c = Math.cos(a)
    const panel = (t: number, d: number, y: number, w: number, alto: number, color: string) =>
      m.caja(w, .29, y, y + alto, x + s*d + c*t, z + c*d - s*t, color, a)
    panel(0, 5.1, 43, 4.1, .34, OSCURA)
    panel(0, 5.23, 43.34, 4.2, .22, CLARA)
    panel(0, 5.15, 44.49, 2.55, .18, CLARA)
    for (let j = -3; j <= 3; j++) panel(j * .34, 5.14, 43.52, .13, 1, CANTERA)
    for (const lado of [-1, 1]) {
      panel(lado * 1.57, 5.02, 44, .36, 9.85, OSCURA)
      for (const y of [44.85, 50.86, 53.73]) panel(lado * 1.57, 5.12, y, .7, .3, CLARA)
    }
    m.add(new THREE.TorusGeometry(.55,.14,5,12), OSCURA, x + s * 5.12, 53.94, z + c * 5.12, a)
    m.add(new THREE.TorusGeometry(1.24,.13,5,14,Math.PI), CLARA, x + s * 5.09, 51.12, z + c * 5.09, a)
  }
  const metal = '#383431'
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a)
    const pieza = (g: THREE.BufferGeometry, t: number, h: number, d: number, color: string) =>
      m.add(g, color, x + s * d + c * t, h, z + c * d - s * t, a)
    const marco = (t: number, h: number, w: number, alto: number, d: number, color: string) =>
      pieza(new THREE.BoxGeometry(w, alto, .32), t, h, d, color)
    for (const lado of [-1, 1]) {
      marco(lado * 3.8, 28, 2.6, 2.8, 5.98, OSCURA)
      marco(lado * 3.8, 28, 2.1, 2.35, 6.06, CANTERA)
      for (const t of [2.5, 4.65]) {
        marco(lado * t, 35.7, .52, 10.6, 5.66, CLARA)
        for (const h of [31.3, 37.7, 40.4]) marco(lado * t, h, .84, .44, 5.83, CANTERA)
      }
      marco(lado * 3.58, 35.4, 1.34, 4.4, 5.39, '#8f7365')
      m.santo(2.75, i * 2 + (lado > 0 ? 1 : 0), CLARA, x + s * 5.86 + c * lado * 3.58, 34.02, z + c * 5.86 - s * lado * 3.58, a)
      marco(lado * 3.58, 33.85, 1.5, .35, 5.98, CLARA)
    }
    pieza(new THREE.CylinderGeometry(1.55, 1.55, .32, 32).rotateX(Math.PI/2), 0, 28, 6.22, OSCURA)
    pieza(new THREE.CircleGeometry(1.29, 32), 0, 28, 6.4, '#dfe3e6')
    // Rayos de cantera alrededor de la carátula
    for (let k = 0; k < 16; k++) { const b = k * Math.PI / 8, r = k % 2 ? 0.55 : 0.85; pieza(new THREE.ConeGeometry(.2, r, 3, 1, true).translate(0, r / 2, 0).rotateZ(-b), Math.sin(b) * 1.52, 28 + Math.cos(b) * 1.52, 6.2, CLARA) }
    pieza(new THREE.TorusGeometry(1.37, .09, 5, 32), 0, 28, 6.42, OSCURA)
    for (let k = 0; k < 12; k++) {
      const b = k * Math.PI / 6
      pieza(new THREE.BoxGeometry(.09, k % 3 ? .25 : .37, .06).rotateZ(-b), Math.sin(b) * 1.05, 28 + Math.cos(b) * 1.05, 6.45, '#2b2f36')
    }
    m.reloj(1.29, x + s * 6.47, 28, z + c * 6.47, a)
    marco(0, 37.25, 4.4, .28, 4.97, metal)
    const perfil = [[.08, 0], [1.08, 0], [1.06, .17], [.81, .38], [.61, 1.53], [.54, 1.72], [.18, 1.9], [.16, 2.5]]
    pieza(new THREE.LatheGeometry(perfil.map(([r,y]) => new THREE.Vector2(r,y)), 12), 0, 34.65, 4.95, '#56432b')
    pieza(new THREE.SphereGeometry(.19, 8, 6), 0, 34.53, 4.95, metal)
    marco(0, 32.7, 4.3, .16, 5.85, OSCURA)
    for (let j = -5; j <= 5; j++) marco(j * .38, 32.02, .12, 1.23, 5.8, CLARA)
    for (const [h, d, w] of [[25.15,6.7,13.7],[29.32,6.18,12.6],[40.83,5.93,12.2],[55.1,5.24,10.8]]) {
      marco(0, h, w, .28, d, OSCURA)
      marco(0, h + .24, w + .35, .2, d + .16, CLARA)
    }
  }
}

/** Balaustrada y arcos de forja del atrio. */
function atrio(m: Modelo) {
  const z = -33
  for (const [x, r] of [[-16.2,2.2],[0,3.25],[16.2,2.2]]) {
    const h = x ? 5.4 : 6.6
    for (const s of [-1,1]) {
      const px = x + s * (r + .64)
      m.caja(1.24,1.3,-.3,h,px,z).caja(1.58,1.6,.1,1.3,px,z,OSCURA)
      m.caja(1.8,1.8,h-.44,h,px,z,CLARA).pinaculo(px,z,h,1.36)
    }
    forja(m, x, h - .36, z, r)
    for (let i=-6; i<=6; i++) { const dx = i * r / 7; m.varilla(.026, .2, h - .9, x + dx, z).add(new THREE.OctahedronGeometry(.06).scale(1, 1.6, 1), HIERRO, x + dx, 1.35, z) }
    m.caja(r*2,.08,h-.97,h-.88,x,z,HIERRO)
    m.add(new THREE.TorusGeometry(.46,.08,5,14),HIERRO,x,h+r-.06,z)
  }
  for (const [a,b] of [[-31,-19.5],[-12.9,-4.4],[4.4,12.9],[19.5,31]]) {
    m.caja(b-a,.42,-.3,.82,(a+b)/2,z)
    for (const y of [1.22,3.89,4.1]) m.caja(b-a,.09,y,y+.09,(a+b)/2,z,HIERRO)
    for (let x=a; x<b; x+=.29) m.varilla(.025,.8,4.37,x,z).add(new THREE.ConeGeometry(.045,.2,4,1,true), HIERRO, x, 4.46, z)
  }
}

/**
 * Catedral. Medidas de Manuel González Galván (Anales del IIE, UNAM): torres de 66.80 m con cruz,
 * cúpula de 40 m con cruz y 77.10 m de largo. La planta y los niveles intermedios siguen OSM.
 */
function catedral() {
  const m = new Modelo()
  // Naves laterales, nave mayor, crucero y sacristías. El norte es -z.
  m.caja(30, 77.1, -2, 14.6, 0, 15.6).caja(30.8, 77.6, 14.6, 15.2, 0, 15.6, CLARA)
  m.caja(13.5, 77, 14, 20.4, 0, 15.6).caja(14.2, 77.4, 20.4, 21, 0, 15.6, CLARA)
  m.caja(30.5, 13.5, 14, 20.4, 0, 16.6).caja(31, 14, 20.4, 21, 0, 16.6, CLARA)
  m.caja(54, 19.4, -2, 11, 0, 0).caja(54.6, 20, 11, 11.6, 0, 0, CLARA)
  m.caja(42, 23, -2, 10.5, -4, 43).caja(42.6, 23.6, 10.5, 11, -4, 43, CLARA)
  // Azoteas de almagre con franjas claras; el pretil queda alrededor
  const ROJO = '#9c4b3f', FRANJA = '#b9a79c', AZULEJO = ['#5679b3', '#e8ebee']
  for (const [w, d, y, x, z] of [[29.4, 76.4, 15.2, 0, 15.6], [12.8, 76, 21, 0, 15.6], [29.6, 12.6, 21, 0, 16.6], [53.2, 18.6, 11.6, 0, 0], [41.2, 22.2, 11, -4, 43], [26.6, 27.2, 13, -56, 39.6], [17.1, 20.6, 13, -33.4, 43.4]]) m.caja(w, d, y - 0.5, y + 0.06, x, z, ROJO)
  const franja = (w: number, d: number, y: number, x: number, z: number) => m.caja(w, d, y, y + 0.11, x, z, FRANJA)
  for (const [z, d] of [[-0.3, 19.6], [38.6, 30]]) franja(0.5, d, 21, 0, z)
  for (const z of [-3.5, 3, 29.9, 36.4, 42.9, 49.4]) franja(12.4, 0.5, 21.02, 0, z)
  for (const s of [-1, 1]) {
    for (const [z, d] of [[-0.3, 19.6], [38.6, 30]]) franja(0.45, d, 15.2, s * 11, z)
    franja(8, 0.45, 21, s * 10.8, 16.6)
  }
  // Arbotantes de lomo rojo entre tramo y tramo, y un óculo ovalado en cada uno
  const curvo = (sube: number) => new THREE.Shape().moveTo(0, 19.4 + sube).quadraticCurveTo(3.4, 18.9 + sube, 7.9, 15.9 + sube) as THREE.Shape
  for (const s of [-1, 1]) {
    const giro = s > 0 ? 0 : Math.PI
    for (const z of [-3.5, 3, 29.9, 36.4, 42.9, 49.4]) {
      const pon = (g: THREE.ExtrudeGeometry, ancho: number, color: string) => m.add(g.translate(0, 0, -ancho / 2), color, s * 6.75, 0, z, giro)
      pon(new THREE.ExtrudeGeometry(curvo(0).lineTo(7.9, 14.6).lineTo(6.6, 14.6).quadraticCurveTo(4.2, 17.2, 0, 17.6).closePath() as THREE.Shape, { depth: 1.3, bevelEnabled: false, curveSegments: 7 }), 1.3, CANTERA)
      pon(new THREE.ExtrudeGeometry(curvo(0.08).lineTo(7.9, 15.7).quadraticCurveTo(3.4, 18.7, 0, 19.2).closePath() as THREE.Shape, { depth: 0.7, bevelEnabled: false, curveSegments: 7 }), 0.7, ROJO)
      m.caja(1.5, 1.5, -1, 16.3, s * 15.1, z, CLARA)
      perillon(m, s * 15.1, z, 16.3, 2.3)
    }
    for (const z of [-6.8, -0.25, 6.4, 26.6, 33.15, 39.65, 46.15, 51.8]) {
      const pared = new Lienzo(m, [s * 6.75, -z - s * 2], [s * 6.75, -z + s * 2], 21)
      pared.claro(Claro.oculo, 2, 17.15, 2.5, 1.7, 0.04)
      for (const [k, g] of [[1.1, 0.13], [1.34, 0.12]]) pared.pon(new THREE.TorusGeometry(1, g, 4, 20).scale(1.25 * k, 0.85 * k, 1), k > 1.2 ? CLARA : OSCURA, 2, 18, 0.06)
      const nave = new Lienzo(m, [s * 15, -z - s * 2], [s * 15, -z + s * 2], 14)
      nave.vano(2, 1.1, 12, 13.5)
    }
    // Pretiles calados con copas en las dos azoteas
    for (const [z0, z1] of [[-9.9, 9.7], [23.6, 53.8]]) for (const [x, y] of [[6.95, 21], [15.2, 15.2]]) balaustrada(m, [s * x, -z0], [s * x, -z1], y, 5, y > 16 ? 1.7 : 1.4)
    balaustrada(m, [s * 7.6, -54], [s * 15, -54], 15.2, 3.7, 1.4)
    portadaCrucero(m, s)
    for (const z of [9.9, 23.3]) balaustrada(m, [s * 7.4, -z], [s * 14, -z], 21, 6.6, 1.5)
  }
  balaustrada(m, [-6.6, -54], [6.6, -54], 21, 4.4, 1.7)
  // Cúpula de damero azul y blanco con nervios de cantera, y dos iguales en chico sobre las sacristías
  m.caja(13.3, 13.3, 20.5, 22, 0, 16.6)
  tambor(m, ochavo(0, 16.6, 6.3), { y0: 22, y1: 27.4, vano: 'recto', luz: 1.9, alto: 3, perillon: 2.5, vuelo: 0.5 })
  azulejo(m, 5.7, 27.4, 6.2, 0, 16.6, AZULEJO, damero, 104, 20)
  nervios(m, 5.76, 27.4, 6.2, 0, 16.6, CANTERA, 0.24)
  linterna(m, 0, 16.6, 1.6, { y0: 33.2, y1: 36, alto: 1.3, cruz: 40, color: AZULEJO })
  for (const s of [-1, 1]) {
    tambor(m, ochavo(s * 23.5, -5.5, 2.7), { y0: 11.4, y1: 14, vano: 'recto', luz: 0.8, alto: 1.3, perillon: 1 })
    azulejo(m, 2.4, 14, 2.5, s * 23.5, -5.5, AZULEJO, damero, 56, 11)
    nervios(m, 2.44, 14, 2.5, s * 23.5, -5.5, CANTERA, 0.11)
    linterna(m, s * 23.5, -5.5, 0.72, { y0: 16.3, y1: 17.6, alto: 0.5, cruz: 19.5, color: AZULEJO[0], perillon: 0.4 })
  }

  for (const s of [-1, 1]) {
    torre(m, s * 16.2, -16.7, [
      { w: 13.2, y0: -2, y1: 15.8 }, { w: 12.9, y0: 15.8, y1: 26 }, { w: 12, y0: 26, y1: 30 },
      { w: 11, y0: 30, y1: 42, vanos: 1 }, { w: 10, y0: 42, y1: 56, vanos: 1, octagono: true },
      { w: 8, y0: 56, y1: 59, octagono: true, vanos: 1 },
    ], { cupula: 62, linterna: 64, cruz: 66.8, color: '#967864' })
    campanario(m, s * 16.2, -16.7)
    for (const y of [7.4, 19.5]) m.vano(.65, 1.48, s * 16.2, y, -23.35, Math.PI, false)
    m.vano(1.7, 3.6, s * 22.66, 18, -16.7, s * Math.PI / 2, false)
  }
  const f = -23.4
  m.caja(19.4, 4, -2, 17.6, 0, f + 2).caja(9.2, 4, 17.6, 21.2, 0, f + 2)
  portadaCatedral(m)
  m.cruz(26.8, 29.6, 0, f + 0.6)
  // Reja del atrio
  const reja = (x0: number, z0: number, x1: number, z1: number) => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 6), a = Math.atan2(-(z1 - z0), x1 - x0)
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n
      m.caja(0.9, 0.9, -1, 3.2, x, z).pinaculo(x, z, 3.2, 1.3)
    }
    m.caja(l, 0.35, -1, 0.7, (x0 + x1) / 2, (z0 + z1) / 2, CANTERA, a)
    m.caja(l, 0.06, 2.6, 2.75, (x0 + x1) / 2, (z0 + z1) / 2, HIERRO, a)
    for (let i = 1; i < l / 0.9; i++) m.caja(0.06, 0.06, 0.7, 3, x0 + (x1 - x0) * i * 0.9 / l, z0 + (z1 - z0) * i * 0.9 / l, HIERRO)
  }
  atrio(m)
  reja(-31, -33, -31, -10); reja(31, -33, 31, -10)
  // Ala poniente y cúpula de OSM, partes 612642656 y 612018886.
  m.caja(27.4, 28, -1, 12.6, -56, 39.6).caja(18, 21.5, -1, 12.6, -33.4, 43.4)
  m.caja(28, 28.6, 12.6, 13, -56, 39.6, CLARA).caja(18.5, 22, 12.6, 13, -33.4, 43.4, CLARA)
  // Cúpula roja del anexo, con costillas claras y tambor bajo
  tambor(m, ochavo(-47.4, 30.75, 4), { y0: 13, y1: 15.2, vano: 'arco', luz: 0.9, alto: 1.2 })
  m.cupula(3.7, 15.2, 2.7, -47.4, 30.75, '#a04a40')
  nervios(m, 3.72, 15.2, 2.7, -47.4, 30.75, '#cdb4a6', 0.13, 16)
  m.prisma(0.7, 8, 17.7, 18.5, -47.4, 30.75, '#a04a40')
  perillon(m, -47.4, 30.75, 18.5, 1.3)
  for (let i = 0; i < 6; i++) {
    m.vano(1.38, 2.7, -67 + 4.36 * i, 7.5, 25.5, Math.PI, false)
    m.vano(1.38, 2.7, -69.8, 7.5, 28 + 4.5 * i, -Math.PI / 2, false)
  }
  return m
}

/** Damero de San José: azulejo verde y ocre. */
const VERDE_OCRE = ['#4a5a30', '#cda04a']
/** San José: gemelas de tres cuerpos al poniente, sobre una plataforma con escalinata. Planta de OSM; las alturas salen de fotos y del ráster, que da 20 m de nave. */
function sanJose() {
  const m = new Modelo(), P = 2.05, B = 22
  for (const [x, z] of [[0, -11.5], [1.4, 13.2]]) {
    m.caja(11, 11, -P, B - 0.6, x, z)
    for (const [y, h, v] of [[1.1, 0.35, 0.3], [9.6, 0.4, 0.35], [B, 1, 0.7]]) for (const [p, q] of planta(x, z, 11).map((p, i, c) => [p, c[(i + 1) % 4]])) new Lienzo(m, p, q, B).moldura(-v, 11 + v, y, h, v)
    const f = new Lienzo(m, [x - 5.5, -z + 5.5], [x - 5.5, -z - 5.5], B)
    for (const y of [4.6, 12.8]) f.vano(5.5, 0.9, y, y + 1.4, { reja: true })
    // Tres cuerpos con dos arcos por cara, pilastras pareadas y cornisas quebradas
    for (const [w, y0, y1] of [[8.9, B, 29.4], [8.3, 29.4, 36], [7.7, 36, 42]]) {
      const h = y1 - y0
      cuerpoCampanas(m, planta(x, z, w), { y0, y1, vanos: 2, luz: w * 0.17, piso: h * 0.24, clave: h * 0.74, columnas: 'pareadas', baranda: 'piedra', vuelo: 0.5, campanas: y0 === B ? 1 : 0 })
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [a, b] of [[3.6, 2.5], [2.5, 3.6]]) perillon(m, x + sx * a, z + sz * b, 42, 1.7)
    // Cuello curvo, cupulín de azulejo y cruz calada
    m.add(new THREE.LatheGeometry([[3.3, 0], [3.3, 0.35], [2.7, 0.6], [2.1, 1.3], [1.75, 2.3], [1.65, 3.1], [2.05, 3.3], [2.05, 3.6], [1.6, 3.75]].map(([r, y]) => new THREE.Vector2(r, y)), 20), CANTERA, x, 42, z)
    azulejo(m, 1.62, 45.7, 1.5, x, z, VERDE_OCRE, damero, 28, 6)
    cruzForja(m, x, z, 47.1, 50.2, Math.PI / 2)
  }
  portadaSanJose(m)
  // Cúpula en damero con nervios y linternilla igual
  const [x, z] = [28, -1.5]
  tambor(m, ochavo(x, z, 6.4), { y0: 17.6, y1: 21.6, vano: 'recto', luz: 1.7, alto: 2.2, perillon: 1.5 })
  azulejo(m, 6, 21.6, 6, x, z, VERDE_OCRE, damero, 88, 20)
  nervios(m, 6.02, 21.6, 6, x, z, '#b89a78', 0.13)
  linterna(m, x, z, 1.7, { y0: 27.3, y1: 29.8, alto: 1.5, cruz: 34, color: VERDE_OCRE, giro: Math.PI / 2 })
  for (const g of m.piezas) g.translate(0, P, 0)
  for (const r of m.relojes) r.premultiply(new THREE.Matrix4().makeTranslation(0, P, 0))
  // Plataforma y escalinata corrida al jardín
  m.caja(16, 36.6, -2, P, 1.4, 0.9, '#bdaa9c')
  escalinata(new Lienzo(m, [-6.5, 17.4], [-6.5, -19.2], 0), 0, 36.6, { baja: 0, sube: P, n: 13, f: 0.35 })
  return m
}

/** San Francisco: portada plana, torre al norte con cúpula gallonada de azulejo y nave de OSM. La proporción de alturas sale de fotos de frente y del ráster (18 m de nave). */
function sanFrancisco() {
  const m = new Modelo(), B = 19, H = 18
  m.caja(9.5, 9.5, -3, B, 0, 0)
  const f = new Lienzo(m, [-4.75, 4.75], [-4.75, -4.75], B)
  for (const [y, h, v] of [[1.2, 0.3, 0.25], [9.2, 0.4, 0.3], [B, 0.9, 0.5]]) for (const [p, q] of planta(0, 0, 9.5).map((p, i, c) => [p, c[(i + 1) % 4]])) new Lienzo(m, p, q, B).moldura(-v, 9.5 + v, y, h, v)
  f.vano(5, 1, 13, 14.5).vano(5, 1.4, 2.4, 5.4, { reja: true })
  m.caja(8.1, 8.1, B, 20.3, 0, 0)
  cuerpoCampanas(m, planta(0, 0, 7.6), { y0: 20.3, y1: 26, vanos: 1, luz: 2, piso: 0.9, clave: 4.7, columnas: 'pareadas', campanas: 1, vuelo: 0.55, grueso: 1, baranda: 'hierro' })
  // Segundo cuerpo ochavado: vanos en los frentes y santos en las esquinas
  cuerpoCampanas(m, ochavo(0, 0, 3.35), { y0: 26, y1: 32.2, vanos: 1, luz: 1.45, piso: 1.1, clave: 4.7, columnas: 'fuste', vuelo: 0.6, grueso: 0.6, nichos: q => q % 2 === 0 })
  for (const [x, n] of ochavo(0, 0, 3.4)) perillon(m, x, -n, 32.2, 1.5)
  // Cúpula gallonada: azulejo blanco con motivo azul entre nervios de cantera
  m.prisma(2.95, 8, 32.2, 32.7, 0, 0)
  azulejo(m, 2.7, 32.7, 2.1, 0, 0, ['#d6e2df', '#5f97a5'], (i, j) => { const k = i % 8, d = Math.abs(k - 3.5); return j < 7 && (d < 1 ? j % 3 === 1 : d < 2 ? j % 3 !== 1 && j % 2 === 0 : j === 0 && k % 2 === 0) ? 1 : 0 }, 64, 10)
  nervios(m, 2.74, 32.7, 2.1, 0, 0, '#a99a88', 0.15)
  linterna(m, 0, 0, 0.62, { y0: 34.5, y1: 36.2, alto: 0.5, cruz: 39.2, color: CANTERA, giro: Math.PI / 2, perillon: 0.4 })
  portadaSanFrancisco(m)
  // Nave y ábside, con cúpula baja sobre el presbiterio
  const nave: Punto[] = [[-5.4, -4.8], [5.1, -5.1], [39.3, -5.9], [45.2, -10.4], [45, -17.8], [41.4, -20.3], [34.8, -20.2], [-5.8, -19.6]]
  for (const [i, p] of lados(nave).entries()) {
    const l = recta(m, p, H)
    l.bloque(0, l.largo, -3, H, -0.7, 0, CANTERA).cornisa(H, 0.35, 0.4)
    if (l.largo > 20) for (let a = 5; a < l.largo - 2; a += 7.6) { l.vano(a, 1.5, 12.2, 14.6); if (i) l.bloque(a + 3.1, a + 4.5, -3, 15.5, 0, 1.2, CANTERA).moldura(a + 3, a + 4.6, 15.8, 0.3, 1.35) }
  }
  azotea(m, nave, [], H - 0.5, '#a8604e')
  m.prisma(5.6, 8, H - 0.5, H + 0.7, 34, 12.4, CLARA)
  m.cupula(5.1, H + 0.7, 2.6, 34, 12.4, '#cbb894', 28)
  linterna(m, 34, 12.4, 0.9, { y0: H + 3, y1: H + 4.6, alto: 0.6, cruz: H + 6.6, color: '#cbb894' })
  otraPiedra(m, { [CANTERA]: '#cdbea8', [CLARA]: '#dccebb', [OSCURA]: '#aa9b88' })
  return m
}

/** Las Monjas (Santa Catarina): portadas gemelas hacia Madero, torre de dos cuerpos con pirámide y cúpula blanca. */
function monjas() {
  const m = new Modelo(), tx = 0.2, B = 10.5, S = 0.7
  m.caja(5, 5, -2, B, tx, 0)
  for (const [y, h, v] of [[1, 0.3, 0.2], [5.4, 0.35, 0.22], [B, 0.7, 0.45]]) for (const [p, q] of planta(tx, 0, 5).map((p, i, c) => [p, c[(i + 1) % 4]])) new Lienzo(m, p, q, B).moldura(-v, 5 + v, y, h, v)
  cuerpoCampanas(m, planta(tx, 0, 4.4), { y0: B, y1: 16.6, vanos: 2, luz: 1.05, piso: 1.7, clave: 4.7, columnas: 'fuste', baranda: 'hierro', campanas: 1, vuelo: 0.5, grueso: 0.5 })
  cuerpoCampanas(m, planta(tx, 0, 3.9), { y0: 16.6, y1: 21.8, vanos: 2, luz: 0.95, piso: 1.1, clave: 3.9, recto: true, columnas: 'fuste', vuelo: 0.5, grueso: 0.45 })
  // Pirámide escalonada con remates y figura
  for (const [w, y0, y1] of [[3.6, 21.8, 22.4], [2.9, 22.4, 23]]) m.caja(w, w, y0, y1, tx, 0)
  m.prisma(1.86, 4, 23, 26, tx, 0, CANTERA, 0.42).caja(0.7, 0.7, 26, 26.3, tx, 0, CLARA)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { perillon(m, tx + sx * 1.85, sz * 1.85, 21.8, 1.5); perillon(m, tx + sx * 1.2, sz * 1.2, 23, 1.3) }
  perillon(m, tx, 0, 26.3, 1.7)
  portadaMonjas(m)
  const [x, z] = [38.2, -8.1]
  tambor(m, ochavo(x, z, 4.7), { y0: 12.6, y1: 17.2, vano: 'recto', luz: 1.25, alto: 2.3, apoyo: 'fuste', perillon: 1.4, vuelo: 0.45 })
  m.cupula(4.35, 17.2, 3.8, x, z, '#e6e2dc', 32)
  nervios(m, 4.36, 17.2, 3.8, x, z, '#b59a8a', 0.13)
  linterna(m, x, z, 1.35, { y0: 20.8, y1: 23.6, alto: 0.8, cruz: 26, color: '#e6e2dc', perillon: 0.8 })
  // Todo el templo se levanta sobre la escalinata que corre frente a las portadas
  for (const g of m.piezas) g.translate(0, S, 0)
  const l = new Lienzo(m, [2.9, 3.8], [49.3, 2.7], 0)
  escalinata(l, 0, l.largo, { baja: -0.05, sube: S, n: 5, f: 4.1, huella: 0.36 })
  for (const [a, r] of [[1.2, 1.15], [4.4, 0.7], [20.4, 0.95], [32, 0.95]]) { const [px, pz] = l.en(a, 1.1); arbusto(m, px, S, pz, r) }
  return m
}

/** San Agustín: torre de tres cuerpos con cupulín rojo, piñón y ala del convento. Planta de OSM; alturas por foto de frente y ráster (20 m de nave). */
function sanAgustin() {
  const m = new Modelo(), B = 19.5, ROJO = '#b5503f'
  m.caja(9.6, 9.6, -4, B, 0, 0)
  const cinta = (w: number, y: number, h: number, v: number) => { for (const p of lados(planta(0, 0, w))) recta(m, p, y).moldura(-v, w + v, y, h, v) }
  cinta(9.6, 0.9, 0.3, 0.2); cinta(9.6, B, 0.7, 0.45)
  const f = new Lienzo(m, [-4.8, 4.8], [-4.8, -4.8], B)
  f.nicho(5, 10.6, 1.2, 2.6, 23).vano(5, 0.9, 5.4, 6.8, { reja: true })
  m.caja(8.7, 8.7, B, 22, 0, 0); cinta(8.7, 22, 0.45, 0.3)
  cuerpoCampanas(m, planta(0, 0, 8), { y0: 22, y1: 28.4, vanos: 2, luz: 1.35, piso: 0.7, clave: 4.7, columnas: 'pareadas', campanas: 1, vuelo: 0.6, grueso: 0.9 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { perillon(m, sx * 3.75, sz * 3.75, 28.4, 1.6); perillon(m, sx * 2.9, sz * 2.9, 34.2, 1.4) }
  cuerpoCampanas(m, planta(0, 0, 6.6), { y0: 28.4, y1: 34.2, vanos: 1, luz: 1.25, piso: 2, clave: 4, recto: true, columnas: 'pareadas', vuelo: 0.5, grueso: 0.8 })
  for (const p of lados(planta(0, 0, 6.6))) recta(m, p, 34).balcon(3.3, 2.7, 30.3, 0.8)
  tambor(m, ochavo(0, 0, 2.75), { y0: 34.2, y1: 38, vano: 'oculo', luz: 0.95, alto: 2, vuelo: 0.4 })
  m.cupula(2.55, 38, 2.2, 0, 0, ROJO, 24)
  linterna(m, 0, 0, 0.75, { y0: 40, y1: 41.7, alto: 0.6, cruz: 44.4, color: ROJO, giro: Math.PI / 2, perillon: 0.4 })
  portadaSanAgustin(m)
  conventoSanAgustin(m)
  cupulaMayor(m, 39, 12.9, 5.6, 15, 20.4, 25, 26.9, 28.7, '#4e7566')
  // Atrio alto: descanso y escalones hacia la plaza, que baja al sur
  const l = new Lienzo(m, [-5.2, 0], [-6, -46], 0)
  escalinata(l, 0, 46, { baja: -1.9, sube: 0.05, n: 11, f: 2.9, huella: 0.34 })
  // Reja del costado norte
  for (let x = 8; x <= 45; x += 6.1) m.caja(0.8, 0.8, -1.5, 2.1, x, -2.2).caja(1, 1, 2.1, 2.4, x, -2.2, CLARA).pinaculo(x, -2.2, 2.4, 1.3)
  m.caja(36.6, 0.4, -1.5, 0.5, 26.3, -2.2).caja(36.6, 0.05, 1.9, 1.96, 26.3, -2.2, HIERRO)
  for (let x = 8.6; x < 44.6; x += 0.45) m.caja(0.045, 0.045, 0.5, 2.15, x, -2.2, HIERRO)
  return m
}

/** Plaza de San Agustín: costados de piedra de un nivel, arcada al poniente con el arco mayor al centro, fuente, prados y árboles recortados. */
function plazaSanAgustin(suelo: Suelo) {
  const m = new Modelo(), H = suelo(-160, -166) + 5.6, PIEDRA = '#cdb3a2'
  const norte: Punto[] = [[-185.8, -169.7], [-133.6, -170.9], [-133.6, -163.1], [-194.9, -161.7], [-195.3, -181], [-186.1, -181.2]]
  const sur: Punto[] = [[-185.8, -184.9], [-195.1, -184.7], [-195.5, -204], [-133.2, -205.4], [-133, -197.5], [-186.1, -196.4]]
  for (const [k, c] of [norte, sur].entries()) {
    const T = k ? H - 0.7 : H
    for (const p of lados(c)) {
      const l = recta(m, p, T), plaza = l.largo > 50 && (k ? p[0][1] > -199 : p[0][1] < -168)
      l.bloque(0, l.largo, T - 9, T, -0.5, 0, PIEDRA).cornisa(T, 0.28, 0.3)
      if (l.largo < 8) continue
      const b = (a: number) => { const [x, z] = l.en(a, 0.5); return suelo(x, -z) }, n = Math.round(l.largo / 8.5)
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) * l.largo / n, y = b(a) + 0.1
        if (plaza ? i % 3 === 1 : i % 2) l.vano(a, 1.6, y, y + 2.9, { puerta: true, ceja: 'recta' })
        else l.vano(a, 0.85, y + 1.5, y + 3.3, { reja: true })
        if (plaza) l.jarron(a + 2, T, 1.1).arbotante(a + 2.6, y + 3)
      }
    }
    azotea(m, c, [], T - 0.45, '#a8604e')
  }
  // Arcada del poniente
  const l = new Lienzo(m, [-185.4, -196.5], [-185.2, -169.8], H), y = suelo(-185, -183), c = 13.4
  l.arcos(0.4, c - 2.6, 3, y - 0.3, y + 4.7, { imposta: y + 2.6, apoyo: 0.42, pilar: true, grueso: 0.7 })
  l.arcos(c + 2.6, 26.3, 3, y - 0.3, y + 4.7, { imposta: y + 2.6, apoyo: 0.42, pilar: true, grueso: 0.7 })
  l.arcos(c - 2.6, c + 2.6, 1, y - 0.3, y + 7, { imposta: y + 3.6, apoyo: 0.5, pilar: true, grueso: 0.9 })
  l.moldura(0, c - 2.6, y + 4.95, 0.35, 0.35).moldura(c + 2.6, 26.6, y + 4.95, 0.35, 0.35)
  const s = new THREE.Shape().moveTo(-3.1, 0).absarc(0, 0, 3.1, Math.PI, 0, true).lineTo(2.5, 0).absarc(0, 0, 2.5, 0, Math.PI, false) as THREE.Shape
  l.pon(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 14 }), CLARA, c, y + 6.4, -0.95).pon(new THREE.CircleGeometry(2.55, 20, 0, Math.PI), PIEDRA, c, y + 6.4, -0.4)
  // Fuente de una taza sobre pedestal alto
  const [fx, fn] = [-149, -184.5], b = suelo(fx, fn), z = -fn
  m.prisma(4.6, 8, b - 1, b + 0.35, fx, z, '#a8968a').prisma(4.1, 8, b, b + 0.75, fx, z, CLARA).add(new THREE.CircleGeometry(3.7, 8).rotateX(-Math.PI / 2), '#4f6660', fx, b + 0.78, z, Math.PI / 8)
  m.caja(1.7, 1.7, b, b + 1.5, fx, z).add(new THREE.LatheGeometry([[0.6, 1.5], [0.42, 1.9], [0.62, 2.6], [0.4, 3.2], [0.55, 3.5], [1.9, 4.1], [2, 4.35], [1.8, 4.35], [0.5, 4], [0.32, 4.6], [0.5, 5.2], [0.2, 5.6], [0.3, 6], [0, 6.5]].map(([r, h]) => new THREE.Vector2(r, h)), 16), CLARA, fx, b, z)
  for (const [x, n, w, d] of [[-140.5, -176, 7, 3.6], [-140.5, -191.5, 7, 3.6], [-159, -176, 9, 3.6], [-159, -191.5, 9, 3.6], [-172, -183.5, 8, 4]]) {
    const y = suelo(x, n)
    m.caja(w + 0.5, d + 0.5, y - 0.6, y + 0.4, x, -n, CLARA).caja(w, d, y, y + 0.46, x, -n, '#7d9a4e')
    for (const s of w > 7 ? [-1, 1] : [0]) m.plantas.push({ x: x + s * w * 0.3, y: y + 0.3, z: -n, alto: 4, especie: 'podado', color: new THREE.Color().setHSL(0.25, 0.38, 0.2) })
  }
  for (let x = -179; x < -136; x += 8.6) for (const n of [-172.2, -195.2]) { const y = suelo(x, n); m.caja(1.3, 1.3, y - 0.3, y + 1.3, x, -n, '#4f7030') }
  palma(m, -137.5, suelo(-137.5, -172.6), 172.6, 6.5)
  return m
}

/** Santa Rosa de Lima (Las Rosas): portadas gemelas al sur y cúpula al oriente. Alturas estimadas por foto. */
function rosas() {
  const m = new Modelo()
  m.caja(44, 12.4, -2, 12, 0, 0).caja(44.6, 13, 12, 12.6, 0, 0, CLARA)
  for (const x of [-21.5, -13, -2, 5, 21.5]) m.caja(1.4, 1.4, -1, 13, x, 6.5, CLARA).pinaculo(x, 6.5, 13, 2.6)
  portadaRosas(m)
  cupulaMayor(m, 11.5, 0, 5.2, 12.4, 16, 20.6, 22.6, 24.4, '#dfe0da')
  return m
}

function piedra(tosca: boolean, relieves: ReturnType<typeof tallas>, cielo = cieloAbierto()) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, emissive: '#ffc489', emissiveIntensity: 0 })
  // Hiladas de sillares y variación de tono calculadas en el shader, sin descargar texturas.
  material.customProgramCacheKey = () => tosca ? 'tosca' : 'sillar'
  material.userData.talla = true
  material.onBeforeCompile = s => {
    conTextura(s)
    Object.assign(s.uniforms, relieves, cielo)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 talla; attribute float pie; varying vec3 vTalla; varying float vPie;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTalla = talla; vPie = pie;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPie;
      uniform mediump sampler2DArray tallas, tallasLuz; varying vec3 vTalla;
      uniform highp sampler3D texCielo; uniform vec3 cieloMin, cieloLado; uniform float cieloPaso;`)
      .replace('void main() {', `/** Parte del cielo que se ve hacia donde mira la cara. */
      float cieloVisto() {
        if (cieloPaso == 0.) return 1.;
        vec3 n = normalize(vCara) * (gl_FrontFacing ? 1. : -1.);
        vec4 v = texture(texCielo, (vMetro + n * cieloPaso * .7 - cieloMin) / cieloLado), w = max(vec4(n.x, -n.z, -n.x, n.z), 0.) + .3 * abs(n.y) + .04;
        return clamp(dot(v, w) / dot(w, vec4(1.)) * 1.12, .2, 1.);
      }
      void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      bool labrado = vTalla.z > -.5;
      float capaTalla = max(0., floor(vTalla.z + .5));
      vec4 relieveTalla = vec4(texture(tallas, vec3(vTalla.xy, capaTalla)).ra, texture(tallasLuz, vec3(vTalla.xy, capaTalla)).ra);
      vec2 plano = planoMetrico();
      float veta = moteado(plano);
      float visto = cieloVisto();
      // Hiladas de alto distinto y sillares de largo distinto, como los corta el cantero
      vec2 sillar = plano / 1.25;
      if (abs(vCara.y) < .75) {
        sillar.y = plano.y / .46 + .22 * sin(plano.y * 1.9) + .13 * sin(plano.y * 4.3);
        float fila = floor(sillar.y), azarFila = hashPiedra(vec2(fila, 3.7));
        sillar.x = plano.x / mix(.78, 1.16, azarFila) + .28 * sin(plano.x * 1.7 + fila * 2.4) + azarFila * 9. + .5 * mod(fila, 2.);
      }
      // Sin el salto de una hilada a otra, que ensuciaría las derivadas
      vec2 ancho = abs(vCara.y) < .75 ? vec2(length(vec2(dFdx(plano.x), dFdy(plano.x))) / .9, length(vec2(dFdx(plano.y), dFdy(plano.y))) / .46) : fwidth(sillar);
      float cerca = 1. - smoothstep(.14, .58, max(ancho.x, ancho.y));
      vec2 borde = abs(fract(sillar + .5) - .5);
      vec2 junta = smoothstep(vec2(0.), vec2(.013,.026) + ancho, borde);
      float tono = hashPiedra(floor(sillar)) - .5;
      float profundidad = junta.x * junta.y;
      if (labrado) cerca = 0.;
      Real poro = real(4., plano, 1.7);
      diffuseColor.rgb *= 1. + veta * .94;
      ${tosca ? `// Mampostería: piedras irregulares por celdas de Voronoi, con mortero claro entre ellas
      vec2 q = plano / vec2(.42, .3), celda = floor(q), id = celda;
      float d1 = 9., d2 = 9.;
      for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
        vec2 v = celda + vec2(i, j), c = v + .15 + .7 * vec2(hashPiedra(v), hashPiedra(v + 7.7));
        float d = length(q - c);
        if (d < d1) { d2 = d1; d1 = d; id = v; } else if (d < d2) d2 = d;
      }
      float nitido = 1. - smoothstep(.2, .8, max(fwidth(q.x), fwidth(q.y)));
      vec3 roca = diffuseColor.rgb * (.76 + .32 * hashPiedra(id + 3.1));
      diffuseColor.rgb = mix(diffuseColor.rgb * .86, mix(diffuseColor.rgb * 1.1, roca, smoothstep(.06, .16, d2 - d1)), nitido);
      diffuseColor.rgb *= mix(vec3(1.), poro.tono, .8);
      rugosidad = .97; grano = poro.grano * .9;` : `
      bool hierba = diffuseColor.g > diffuseColor.r * 1.1 && diffuseColor.g > diffuseColor.b * 1.3;
      float piedra = hierba ? 0. : smoothstep(.16,.34,diffuseColor.r) * step(diffuseColor.b, diffuseColor.r) * step(-1.5, vTalla.z);
      // Cada bloque sale de su veta: unos rosas, otros ocres y algunos grises
      float veta2 = hashPiedra(floor(sillar) + 5.3);
      vec3 color = (vec3(.95,.93,.91) + tono * vec3(.2,.23,.24)) * mix(vec3(1.05,.98,.94), vec3(.97,1.01,1.03), smoothstep(.25, .8, veta2));
      diffuseColor.rgb *= mix(vec3(1.), color * (.76 + .24 * profundidad), cerca * piedra);
      // Pátina: manchas grises, escurrimientos que bajan de las cornisas y zócalo oscurecido
      vec4 mugre = texture2D(granoUrbano, plano / 23.), chorro = texture2D(granoUrbano, vec2(plano.x / 5.5, plano.y / 70.));
      float pared = 1. - smoothstep(.5, .8, abs(vCara.y));
      float sucio = smoothstep(.42, .8, mugre.a * .6 + mugre.b * .4) * .5 + pared * smoothstep(.5, .85, chorro.b * .65 + chorro.g * .35) * .45;
      vec3 gris = vec3(dot(diffuseColor.rgb, vec3(.4, .4, .2))) * vec3(.86, .82, .76);
      diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.95, .93, .92), gris * .82, piedra * min(.62, sucio + .14));
      // En las fotos la cantera es más clara y beige que rosa
      float clara = dot(diffuseColor.rgb, vec3(.3, .55, .15));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, clara * vec3(1.13, .99, .84), .34) * 1.2, piedra);
      // Bronce, hierro y vidrio son lo oscuro; el pasto de los arriates lleva su propia capa
      Real mata = real(3., plano, 1.8);
      diffuseColor.rgb *= mix(vec3(1.), hierba ? mata.tono : poro.tono, hierba ? .85 : piedra * .8);
      rugosidad = mix(hierba ? .97 : .42, .62 + .36 * poro.rugosidad, piedra);
      metalico = hierba ? 0. : (1. - piedra) * .35;
      grano = (hierba ? mata.grano : poro.grano * piedra) * (labrado ? .25 : .6);
      // Ningún sillar queda a plomo con el de junto
      if (!hierba) grano += (vec2(veta2, hashPiedra(floor(sillar) + 11.9)) - .5) * .09 * cerca * piedra * step(abs(vCara.y), .75);
      // Donde no llega la lluvia se queda el hollín
      diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.74,.7,.67), vec3(1.), smoothstep(.1, .75, visto)), piedra * pared);
      if (labrado) {
        float hueco = relieveTalla.a, alto = relieveTalla.b;
        // El polvo se queda en los fondos y los cantos se lavan
        vec3 fondo = diffuseColor.rgb * mix(vec3(.3,.27,.25), vec3(1.), smoothstep(.12, .78, hueco));
        diffuseColor.rgb = fondo * (.8 + .34 * alto);
        if (vTalla.z > 6.5 && vTalla.z < 7.5) {
          // Madera: veta a lo largo, barniz gastado y sol en la parte baja
          float fibra = texture2D(granoUrbano, vec2(vMetro.x + vMetro.z, vMetro.y * .035) * vec2(3.1, 1.)).g, luz = texture2D(granoUrbano, plano / 3.).b;
          diffuseColor.rgb *= .62 + .62 * fibra;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.75, 1.6, 1.4), smoothstep(.45, .8, luz) * .7);
        }
      }
      `}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // Variación de la normal en los cantos, en espacio de vista.
      float relieve = ${tosca ? 'smoothstep(.06, .2, d2 - d1) * nitido' : 'profundidad * cerca * piedra'};
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 ejeX = cross(dy, normal), ejeY = cross(normal, dx);
      float det = dot(dx, ejeX);
      float altura = .009 * relieve + .0025 * veta;
      vec3 pendiente = dFdx(altura) * ejeX + dFdy(altura) * ejeY;
      normal = normalize(normal - sign(det) * pendiente / max(abs(det), .000001));
      if (labrado) {
        // Base tangente sacada de las UV del relieve
        vec2 s0 = dFdx(vTalla.xy), s1 = dFdy(vTalla.xy);
        vec3 a1 = cross(dy, normal), a0 = cross(normal, dx), T = a1 * s0.x + a0 * s1.x, B = a1 * s0.y + a0 * s1.y;
        float mayor = max(dot(T, T), dot(B, B)), k = mayor == 0. ? 0. : inversesqrt(mayor);
        vec3 n = relieveTalla.xyz * 2. - 1.; n.z = sqrt(max(.04, 1. - dot(n.xy, n.xy)));
        normal = normalize(T * k * n.x + B * k * n.y + normal * n.z);
      }`)
      .replace('#include <aomap_fragment>', `
      // La luz que rebota en la propia cantera entibia lo que el cielo no alcanza
      vec3 rebote = max(vec3(visto), ((visto * (2.04 * diffuseColor.rgb - .33) - 4.8 * diffuseColor.rgb + .64) * visto + 2.76 * diffuseColor.rgb + .69) * visto);
      reflectedLight.indirectDiffuse *= rebote * mix(vec3(1.28, 1.08, .88), vec3(1.), smoothstep(.2, .85, visto));
      reflectedLight.indirectSpecular *= visto * visto;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // Reflectores al pie del muro: un charco de luz cada siete metros que se abre y se pierde al subir
      vec3 haciaMundo = inverseTransformDirection(normal, viewMatrix);
      float sube = max(0., vMetro.y - (cieloPaso > 0. ? cieloMin.y : vPie)), charco = (fract(planoMetrico().x / 7.) - .5) * 7. / (1.1 + sube * .3);
      float alcance = mix(1.05, .5, smoothstep(0., 46., sube)) * (.62 + .75 * exp(-charco * charco) * (1. - smoothstep(6., 26., sube)));
      totalEmissiveRadiance *= diffuseColor.rgb * alcance * (.66 + .34 * abs(haciaMundo.z)) * (haciaMundo.y > .7 ? .2 : 1. - .45 * haciaMundo.y) * (.3 + .7 * visto);
      if (vTalla.z < -2.2 && vTalla.z > -2.6) totalEmissiveRadiance = emissive * 2.6;`)
    conVanos(s)
  }
  return material
}

/** Las manecillas de todos los relojes en una sola malla, dos por carátula. */
function manecillas(caras: THREE.Matrix4[]) {
  const malla = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.12, 1).translate(0, 0.44, 0), new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.6 }), caras.length * 2), a = new THREE.Matrix4()
  malla.frustumCulled = false
  /** `hora` en horas y fracción. */
  const pon = (hora: number) => {
    caras.forEach((c, i) => [[hora / 12, 0.53, 0.085], [hora, 0.75, 0.065]].forEach(([vuelta, largo, ancho], j) => malla.setMatrixAt(i * 2 + j, a.makeRotationZ(-vuelta * Math.PI * 2).scale(new THREE.Vector3(ancho, largo, 0.04 + j * 0.02)).premultiply(c))))
    malla.instanceMatrix.needsUpdate = true
  }
  pon(11)
  return { malla, pon }
}

export function monumentos(relieve: Malla, plazas: DatosPlazas, movil: boolean, cambio: (sombra?: boolean) => void) {
  const relieves = tallas(movil, cambio), santos = new Santos(movil, () => cambio(true)), material = piedra(false, relieves), tosco = piedra(true, relieves)
  const group = new THREE.Group(), materiales: THREE.MeshStandardMaterial[] = [material, tosco, santos.material]
  const finos: Fino[] = [], cielos = new Cielos(movil ? 180_000 : 1_200_000, cambio)
  /** Cantera con la sombra de contacto de su propio edificio. */
  const conCielo = (modelos: Modelo[], x = 0, y = 0, norte = 0, detalle = 1) => {
    const c = cielos.de(modelos, x, y, norte, detalle), par = [piedra(false, relieves, c), piedra(true, relieves, c)]
    materiales.push(...par)
    return par
  }
  const agrega = (m: Modelo, mat: THREE.Material, x = 0, y = 0, norte = 0) => {
    const [gruesa, fina] = m.capas(mat, x, y, norte)
    if (gruesa) group.add(gruesa)
    if (!fina) return
    group.add(fina)
    const c = fina.geometry.boundingSphere ?? (fina.geometry.computeBoundingSphere(), fina.geometry.boundingSphere!)
    finos.push({ x: x + c.center.x, y: norte - c.center.z, m: fina })
  }
  const caras: THREE.Matrix4[] = []
  const pon = (m: Modelo, x: number, norte: number, mat?: THREE.Material, detalle = 1) => {
    const y = altura(relieve, x, norte)
    caras.push(...m.relojes.map(r => r.premultiply(new THREE.Matrix4().makeTranslation(x, y, -norte))))
    agrega(m, mat ?? conCielo([m], x, y, norte, detalle)[0], x, y, norte)
  }
  pon(catedral(), 0, 0, undefined, 2.5)
  pon(sanJose(), 365.8, 329)
  pon(sanFrancisco(), 368, -57.6)
  pon(monjas(), 401.1, 58)
  pon(sanAgustin(), -121.5, -165.9)
  pon(rosas(), -283.7, 274.4)
  pon(arriateTarascas(), 1034, 50)
  const suelo = (x: number, y: number) => altura(relieve, x, y), nuevos = modernos(relieve, plazas)
  // Los palacios usan coordenadas de la ciudad, así siguen su huella real
  for (const hacer of PALACIOS) {
    const partes = hacer(suelo), par = conCielo(partes)
    partes.forEach((m, i) => agrega(m, par[i ? 1 : 0]))
  }
  const plantas = nuevos.plantas
  for (const hacer of [plazaSanAgustin, santuario, plazaMorelos, cuartel]) {
    const m = hacer(suelo)
    plantas.push(...m.plantas)
    agrega(m, conCielo([m])[0])
  }
  acueducto(relieve).forEach((m, i) => group.add(alPie(m.malla(i ? tosco : material, 0, 0, 0), suelo)))
  const relojes = manecillas(caras)
  group.add(nuevos.group, santos.grupo, relojes.malla)
  return { group, ponRelojes: relojes.pon, finos, plantas, santos, materiales, muro: nuevos.muro, liso: materialMuro(0.12, false), vidrio: nuevos.vidrio }
}
