import * as THREE from 'three'

/** Luz de Morelia a cualquier hora, con el sol del 21 de junio: el día del año en que también alumbra las fachadas que miran al norte. */
const LATITUD = 19.7024, DECLINACION = 23.44, MEDIODIA = 12.776
const rad = THREE.MathUtils.degToRad, deg = THREE.MathUtils.radToDeg
export const PREDETERMINADAS = { dia: 9.25, tarde: 18.33, noche: 21.5 }

/** Rumbo y elevación del sol en grados. `t` va en horas del reloj de Morelia (UTC−6). */
export function posicionSol(t: number): [number, number] {
  const h = rad((t - MEDIODIA) * 15), f = rad(LATITUD), d = rad(DECLINACION)
  const el = Math.asin(Math.sin(f) * Math.sin(d) + Math.cos(f) * Math.cos(d) * Math.cos(h))
  return [(deg(Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(d) * Math.cos(f))) + 540) % 360, deg(el)]
}

const COLORES = ['luz', 'cielo', 'tierra', 'alto', 'bajo', 'velo', 'nube', 'brillo'] as const
const NUMEROS = ['fuerza', 'ambiente', 'ventanas', 'cantera', 'resplandor', 'estrellas', 'nublado', 'farolas'] as const
export type Ambiente = Record<typeof COLORES[number], THREE.Color> & Record<typeof NUMEROS[number], number> & { sol: THREE.Vector3; luzDe: THREE.Vector3; clase: 'dia' | 'tarde' | 'noche' }
type Paleta = Record<typeof COLORES[number], string> & Record<typeof NUMEROS[number], number>
// Una paleta por elevación del sol; entre una y otra se mezcla
const PALETAS: [number, Paleta][] = [
  [-13, { luz: '#8fa9e0', fuerza: 0.75, cielo: '#4a5b8c', tierra: '#3b3038', ambiente: 0.75, alto: '#0b1330', bajo: '#33375a', velo: '#23294a', nube: '#2c3353', brillo: '#7f93c4', resplandor: 0.35, ventanas: 0.85, cantera: 0.62, estrellas: 1, nublado: 0.5, farolas: 1 }],
  [-6.5, { luz: '#8fa9e0', fuerza: 0.4, cielo: '#6273ac', tierra: '#4d3f49', ambiente: 0.9, alto: '#1d2f66', bajo: '#a5768c', velo: '#5b567c', nube: '#5b5379', brillo: '#c08a90', resplandor: 0.4, ventanas: 0.8, cantera: 0.5, estrellas: 0.35, nublado: 0.6, farolas: 1 }],
  [-3, { luz: '#c98f8c', fuerza: 0.02, cielo: '#8b8ebd', tierra: '#6d555a', ambiente: 1.05, alto: '#304a86', bajo: '#e2937c', velo: '#93799a', nube: '#a87a8c', brillo: '#ff9a6a', resplandor: 0.65, ventanas: 0.68, cantera: 0.34, estrellas: 0.08, nublado: 0.75, farolas: 0.9 }],
  [2, { luz: '#ff8d4f', fuerza: 1.5, cielo: '#ab9fc6', tierra: '#84645d', ambiente: 1.14, alto: '#466299', bajo: '#ffb07e', velo: '#cf9f94', nube: '#efa07f', brillo: '#ff9a5a', resplandor: 0.85, ventanas: 0.45, cantera: 0.14, estrellas: 0, nublado: 0.85, farolas: 0.35 }],
  [14, { luz: '#ffb071', fuerza: 3.4, cielo: '#c3b9d6', tierra: '#9c7566', ambiente: 1.25, alto: '#5f7fb4', bajo: '#ffc794', velo: '#e6bfa2', nube: '#f2b99a', brillo: '#ffb071', resplandor: 0.8, ventanas: 0.2, cantera: 0.03, estrellas: 0, nublado: 0.85, farolas: 0 }],
  [34, { luz: '#fff0d6', fuerza: 3.05, cielo: '#d4e7ff', tierra: '#cbb3a0', ambiente: 1.36, alto: '#3e86ce', bajo: '#e2ecf0', velo: '#cedce6', nube: '#ffffff', brillo: '#fff0d6', resplandor: 0.8, ventanas: 0, cantera: 0, estrellas: 0, nublado: 0.85, farolas: 0 }],
]
const LISTAS = PALETAS.map(([el, p]) => ({ el, p, c: COLORES.map(k => new THREE.Color(p[k])) }))
const hacia = (az: number, el: number) => new THREE.Vector3(Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), -Math.cos(rad(az)) * Math.cos(rad(el)))
const LUNA = hacia(130, 42)

export function ambiente(t: number): Ambiente {
  const [az, el] = posicionSol(t)
  let i = 0
  while (i < LISTAS.length - 2 && el > LISTAS[i + 1].el) i++
  const a = LISTAS[i], b = LISTAS[i + 1], q = THREE.MathUtils.clamp((el - a.el) / (b.el - a.el), 0, 1), v = {} as Ambiente
  COLORES.forEach((k, n) => { v[k] = a.c[n].clone().lerp(b.c[n], q) })
  for (const k of NUMEROS) v[k] = a.p[k] + (b.p[k] - a.p[k]) * q
  v.sol = el > -7 ? hacia(az, el) : LUNA
  // La luna toma el relevo cuando el sol ya no alumbra; una luz rasante daría sombras sin fin
  v.luzDe = el > -3 ? hacia(az, Math.max(el, 4)) : LUNA
  v.clase = el < -3 ? 'noche' : el < 22 ? 'tarde' : 'dia'
  return v
}

/** Horas desde «17:30», «dia», «tarde» o «noche». */
export function leeHora(s: string | null) {
  if (s && s in PREDETERMINADAS) return PREDETERMINADAS[s as keyof typeof PREDETERMINADAS]
  const m = s?.match(/^(\d{1,2}):(\d{2})$/)
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] + +m[2] / 60 : null
}
export function diceHora(t: number) {
  const m = Math.round(t * 60) % 1440, h = Math.floor(m / 60)
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`
}
