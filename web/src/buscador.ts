import { cargar } from './datos'
import type { Lugar } from './lugares'

type Entrada = [nombre: string, x: number, y: number, lugar: 0 | 1 | 2]
const llano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Busca calles y lugares; los del menú van primero. El índice se descarga hasta que alguien usa el campo. */
export function conectaBuscador(propios: Lugar[], ir: (nombre: string, x: number, y: number) => void) {
  const campo = document.querySelector<HTMLInputElement>('#buscador input')!, lista = document.querySelector<HTMLUListElement>('#hallazgos')!
  let indice: Promise<{ e: Entrada; t: string }[]> | null = null, hallados: Entrada[] = [], activo = 0
  const abre = () => indice ??= cargar('buscar.json').then(r => r.json()).then((d: Entrada[]) => [...propios.map((l): Entrada => [l.nombre, l.x, l.y, 2]),
    ...d.filter(e => !e[3] || !propios.some(l => Math.hypot(l.x - e[1], l.y - e[2]) < 180 && llano(l.nombre) === llano(e[0])))].map(e => ({ e, t: llano(e[0]) })))
  const cierra = () => {
    lista.hidden = true
    campo.setAttribute('aria-expanded', 'false')
    campo.removeAttribute('aria-activedescendant')
  }
  const elige = (e?: Entrada) => {
    if (!e) return
    campo.value = e[0]
    cierra()
    campo.blur()
    ir(e[0], e[1], e[2])
  }
  const rumbo = ([, x, y]: Entrada) => Math.hypot(x, y) < 1200 ? 'centro' : [y > Math.abs(x) * 0.41 ? 'norte' : y < -Math.abs(x) * 0.41 ? 'sur' : '', x > Math.abs(y) * 0.41 ? 'oriente' : x < -Math.abs(y) * 0.41 ? 'poniente' : ''].filter(Boolean).join(' ')
  const marca = () => {
    lista.querySelectorAll('[role=option]').forEach((li, i) => li.setAttribute('aria-selected', String(i === activo)))
    if (hallados.length) campo.setAttribute('aria-activedescendant', `hallazgo-${activo}`)
    else campo.removeAttribute('aria-activedescendant')
    lista.children[activo]?.scrollIntoView({ block: 'nearest' })
  }
  const busca = async () => {
    const q = llano(campo.value.trim())
    if (q.length < 2) return cierra()
    let todo
    try { todo = await abre() } catch {
      indice = null
      lista.innerHTML = '<li class="nada">No se pudo abrir el buscador. Intenta de nuevo.</li>'
      lista.hidden = false
      return
    }
    if (q !== llano(campo.value.trim())) return
    const partes = q.split(/\s+/)
    hallados = todo.filter(({ t }) => partes.every(p => t.includes(p)))
      .map(({ e, t }) => ({ e, v: (t === q ? 0 : t.startsWith(q) ? 1 : t.includes(' ' + q) ? 2 : 3) - e[3] * 0.5 + Math.hypot(e[1], e[2]) / 40000 }))
      .sort((a, b) => a.v - b.v).slice(0, 8).map(h => h.e)
    activo = 0
    lista.replaceChildren(...hallados.map((e, i) => {
      const li = document.createElement('li')
      li.id = `hallazgo-${i}`
      li.role = 'option'
      li.textContent = `${e[0]}, ${rumbo(e)}`
      li.onpointerdown = ev => ev.preventDefault()
      li.onclick = () => elige(e)
      return li
    }))
    if (!hallados.length) lista.innerHTML = '<li class="nada">Sin resultados. Prueba con menos palabras.</li>'
    lista.hidden = false
    campo.setAttribute('aria-expanded', 'true')
    marca()
  }
  campo.onfocus = () => { abre().catch(() => { indice = null }); busca() }
  campo.oninput = busca
  campo.onblur = cierra
  campo.onkeydown = e => {
    if (e.key === 'Escape') cierra()
    else if (e.key === 'Enter') elige(hallados[activo])
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      activo = (activo + (e.key === 'ArrowDown' ? 1 : -1) + hallados.length) % Math.max(1, hallados.length)
      marca()
    }
  }
}
