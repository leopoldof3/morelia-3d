import { Color } from 'three'
import { azar } from './datos'

/** Tipos de edificio: 0 colonia media o alta, 1 centro, 2 nave, 3 colonia popular, 4 residencial reciente.
 * Los pesos salen de contar fachadas y azoteas en unas 275 fotos de anuncios y seis aéreas. Son proporciones a ojo. */
/** El sol y la revelación del visor avivan los colores que ya venían asoleados en la foto. */
const gastado = (c: Color) => { const g = 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; return c.lerp(new Color(g, g, g), 0.4).multiplyScalar(g > 0.5 ? 1 : 1 + 0.55 * (1 - g * 2) ** 3) }
type Peso = [peso: number, ...colores: string[]]
const paleta = (...p: Peso[]) => p.map(([peso, ...c]) => ({ peso, c: c.map(v => gastado(new Color(v))) }))
const MUROS = [
  paleta([58, '#ece8e0', '#f0eeea', '#ded3bf', '#e8e0d2'], [15, '#9b9b9f', '#77777b', '#c9c8c6'], [10, '#de9b68', '#d9a441', '#e3c17c'], [7, '#b96247', '#97371a'], [6, '#8a4a34'], [4, '#d99a90', '#7faec0']),
  paleta([42, '#dfc0b0', '#d8b5a4', '#e4cabb', '#d8b49f', '#dcbca8', '#cfa391'], [28, '#ece7dd', '#e8e4dc', '#efe9df'], [20, '#e2c77f', '#d9b45c', '#e6cf9a'], [8, '#b3a594']),
  paleta([1, '#d9d6cf', '#cfcdc8', '#dcd3c6', '#c8ccd0', '#e4e2dc']),
  paleta([37, '#e8e4dc', '#ded3bf', '#e9dcc0'], [31, '#5b8fbe', '#c9606c', '#b8629a', '#7fbf9f', '#d9a441', '#a9532f', '#8a78ad', '#e0b26a'], [20, '#a5603f', '#8a4a34', '#b0714f'], [12, '#8f8b84', '#a8a39a']),
  paleta([60, '#f0eeea', '#e6e3dc', '#f3f1ec'], [27, '#9b9b9f', '#5a5149', '#4a4b4f', '#b9b4ab'], [13, '#6e4a34', '#93a07a', '#a98c6c']),
]
const ROJO = ['#b9524a', '#c4655c', '#a8453d', '#bb7b74'], CLARO = ['#dcdedd', '#cfd0cd', '#e2e1dc'], LOSA = ['#aaa59d', '#98958c', '#8c8981', '#b7b1a8']
const TECHOS = [
  paleta([45, ...ROJO], [27, ...CLARO], [22, ...LOSA], [6, '#b5654a']),
  paleta([52, '#bb8b87', '#b0736a', '#b97f6d', '#a9604f'], [14, '#cfc6b9', '#dcd8cf'], [34, '#a89f94', '#bdb3a6', '#b9a898']),
  paleta([1, '#c9cccb', '#b9bfc1', '#d6d7d4', '#aab4ba', '#c7c0b4']),
  paleta([26, ...ROJO], [15, ...CLARO], [59, ...LOSA]),
  paleta([60, '#d9d8d4', '#e2e1dc', '#cfcdc7'], [25, ...LOSA], [15, ...ROJO]),
]
/** Mismo color en la versión cercana y la lejana de cada edificio. */
export const TONOS = MUROS.map((muros, t) => Array.from({ length: 256 }, (_, s) => {
  const r = azar(s * 3 + t + 9), elige = (p: ReturnType<typeof paleta>) => {
    let q = r() * p.reduce((n, g) => n + g.peso, 0)
    const g = p.find(g => (q -= g.peso) < 0) ?? p[0]
    return g.c[Math.floor(r() * g.c.length)]
  }
  return { muro: elige(muros).clone().multiplyScalar(0.93 + r() * 0.1), techo: elige(TECHOS[t]) }
}))
export const PISO = [3, 4.6, 4.2, 3, 3]
export const VANO = [3.3, 3.7, 4.3, 3.3, 3.6]
/** Qué lleva cada vano de planta baja, de ocho en ocho: Ventana, puerta (D), Portón o Tienda. Dos filas de colonia y dos del centro. */
export const PATRON = ['PDTVDPTV', 'PDVTDPVV', 'PVTVVTPV', 'TTVPVTVV']
export const TIENDAS = PATRON.map(f => [...f].flatMap((c, i) => c === 'T' ? [i] : []))
/** Dónde cae un paño de fachada; la caja es el edificio entero visto de lejos. */
export const enum Planta { alta, baja, comercio, rotulo, caja }
/** Cuarta componente de `trama`; las otras son ancho y alto del vano (en 1/25 de metro) y la semilla. */
export const uso = (tipo: number, planta: Planta, fila = 0) => tipo + 8 * planta + 64 * fila
