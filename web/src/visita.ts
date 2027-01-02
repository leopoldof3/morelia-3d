// Lo que se nota al visitar la ciudad con un celular: cambiar de app y regresar, y tocar Atrás con algo abierto.
// Es la versión de esta ciudad de un archivo que propuse para México 3D: https://github.com/CoyStan/mexico-3d/pull/50

/** Milisegundos que se espera a que los gráficos regresen solos. */
const PACIENCIA = 4000
/** Si el celular los quita otra vez antes de cinco minutos no le alcanza la memoria, y abrir la ciudad sin preguntar sería no acabar nunca. */
const SEGUIDO = 5 * 60_000
const CLAVE = 'visita'
type Nota<V> = { cuando?: number; vista?: V }

/** Lo anotado en esta pestaña. Algunos navegadores no dejan guardar nada. */
function lee<V>(): Nota<V> {
  try { return JSON.parse(sessionStorage.getItem(CLAVE) ?? '{}') } catch { return {} }
}
function anota<V>(n: Nota<V>) {
  try { sessionStorage.setItem(CLAVE, JSON.stringify(n)); return true } catch { return false }
}

/** Con poca memoria, el celular le quita los gráficos a la página al cambiar de app. Casi siempre los regresa: entonces `rehaz` repone lo que no
 * vuelve solo. Si no regresan, la página se abre de nuevo en la vista que da `guarda`. */
export function cuidaGraficos<V>(lienzo: HTMLCanvasElement, guarda: () => V, rehaz: () => void) {
  let perdidos = false, reloj = 0
  const abre = () => {
    const seguido = Date.now() - (lee().cuando ?? 0) < SEGUIDO
    if (anota({ cuando: Date.now(), vista: guarda() }) && !seguido) location.reload()
    else pregunta()
  }
  const revisa = () => {
    clearTimeout(reloj)
    // Mientras nadie la ve no hay prisa, y el celular podría quitárselos otra vez
    if (perdidos && !document.hidden) reloj = window.setTimeout(abre, PACIENCIA)
  }
  lienzo.addEventListener('webglcontextlost', () => { perdidos = true; revisa() })
  lienzo.addEventListener('webglcontextrestored', () => { perdidos = false; revisa(); rehaz() })
  document.addEventListener('visibilitychange', revisa)
}
/** La vista que se guardó antes de abrir la página de nuevo. Sirve una sola vez. */
export function vistaGuardada<V>() {
  const { cuando, vista } = lee<V>()
  if (vista) anota({ cuando })
  return vista
}

/** La portada vuelve con un botón, por si abrir la ciudad sin preguntar ya no sirvió. */
function pregunta() {
  const boton = document.createElement('button')
  boton.textContent = 'Abrir de nuevo'
  boton.onclick = () => location.reload()
  document.querySelector('#carga')!.replaceChildren('El celular pausó la ciudad para liberar memoria.', boton)
  document.body.classList.remove('listo')
}

/** Lo que está abierto, de abajo hacia arriba, y cuántos pasos lleva agregados al historial. */
const abiertas: (() => void)[] = []
let pasos = 0
/** A cuántos pasos se va a quedar mientras se quitan los que sobran, y si falta acomodarlos. */
let destino: number | undefined, pendiente = false
/** Si el cambio de dirección que sigue es por cerrar algo. */
let cerrando = false
function avisa() {
  cerrando = true
  setTimeout(() => { cerrando = false }, 100)
}

/** Agrega o quita los pasos que hagan falta. Lo que cambia en un mismo instante se cuenta junto. */
function acomoda() {
  pendiente = false
  if (destino !== undefined) return
  for (; pasos < abiertas.length; pasos++) {
    // Cada paso lleva anotado cuántas cosas quedan abiertas al volver a él. Se anota antes de dejarlo, porque la ciudad borra la nota al cambiar la dirección
    history.replaceState({ abiertas: pasos }, '')
    history.pushState({}, '')
  }
  if (pasos === abiertas.length) return
  destino = abiertas.length
  history.go(destino - pasos)
}
addEventListener('popstate', e => {
  if (destino !== undefined) {
    avisa()
    pasos = destino
    destino = undefined
    // Mientras tanto se pudo abrir otra cosa
    return acomoda()
  }
  // Un paso sin nota no es de aquí: la dirección cambió por un enlace
  const quedan = e.state?.abiertas ?? abiertas.length
  if (abiertas.length <= quedan) return
  avisa()
  pasos = quedan
  for (const cierra of abiertas.splice(quedan).reverse()) cierra()
})
// El paso anterior puede traer la dirección de otro lugar, y la cámara volaría hasta allá. Se oye desde que llega este archivo, antes que el mapa
addEventListener('hashchange', e => {
  if (!cerrando) return
  e.stopImmediatePropagation()
  // Si la nota se borró, la ciudad ya puso otra dirección al cerrarla
  if (history.state) history.replaceState(history.state, '', e.oldURL)
})

/** Hace que Atrás cierre `cosa`, que se muestra y se esconde con su atributo `hidden` u `open`. `cierra` hace lo mismo que su botón. */
export function cierraConAtras(cosa: HTMLElement & { open?: boolean }, cierra: () => void) {
  new MutationObserver(() => {
    const abierta = cosa.open ?? !cosa.hidden, lugar = abiertas.indexOf(cierra)
    if (abierta === (lugar >= 0)) return
    if (abierta) abiertas.push(cierra)
    else abiertas.splice(lugar, 1)
    if (!pendiente) queueMicrotask(acomoda)
    pendiente = true
  }).observe(cosa, { attributes: true, attributeFilter: ['hidden', 'open'] })
}
