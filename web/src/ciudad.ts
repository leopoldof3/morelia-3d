import { conTextura } from './textura'
import * as THREE from 'three'
import { PISO, Planta, TONOS, uso, VANO } from './colores'
import { altura, AREA, cargarBin, esquina, LADO, metros, type Bloque, type Construido, type Indice, type Lote, type Malla } from './datos'
import { arboleda, type Arbol } from './arboles'
import { estorba } from './esculturas'
import { formaPoste, formaTinaco, lente, type materiales } from './materiales'

type Cercano = { grupo: THREE.Group; suelo: THREE.MeshStandardMaterial; campo: THREE.DataTexture }

/** Planta de baldío según su talla, de 0.5 a 1.6: matas secas y bajas, y unos cuantos huizaches abiertos desde el suelo. */
function matorral(x: number, y: number, z: number, talla: number): Arbol {
  const s = talla * 37 % 1, t = talla * 91 % 1, huizache = talla > 1.38
  return {
    x, y: y - (huizache ? .25 : .08), z, alto: huizache ? 1.7 + s * 1.3 : talla * .85, ancho: huizache ? 1.15 + t * .35 : 1.1 + t * .7, especie: huizache ? 'fresno' : 'seto', cal: 0,
    color: new THREE.Color().setHSL(.15 + s * .07, .2 + t * .14, .17 + s * .09),
  }
}

/** Todos los edificios como cajas, y con detalle completo en los bloques cercanos al punto que se mira. */
export class Ciudad {
  grupo = new THREE.Group()
  private suelos = new Map<string, THREE.Mesh>()
  private lejos = new Map<string, THREE.InstancedMesh>()
  private cerca = new Map<string, Cercano>()
  private pendientes = new Map<string, AbortController | null>()
  private queridos = new Set<string>()
  private obra = new Worker(new URL('./obra.worker.ts', import.meta.url), { type: 'module' })
  private datos = new Map<string, Bloque>()
  private tinaco = formaTinaco()
  private tinacoClaro = formaTinaco('#cfc9bc')
  /** Los bloques comparten esta forma: al llegar el poste de Blender cambia en todos. */
  readonly poste = formaPoste()
  /** Autos junto a la banqueta de cada bloque cercano: x, y, giro y semilla. */
  readonly autos = new Map<string, Float32Array>()
  /** Lo que hace falta para andar por cada bloque cercano: calles como ancho y eje en metros, pasos a desnivel y postes. */
  readonly trazas = new Map<string, { calles: [ancho: number, eje: number[]][]; zanjas: number[][][]; postes: [x: number, y: number, r: number][] }>()
  /** Imagen satelital de toda la zona. */
  readonly mapa: THREE.Texture
  private sueloLejano: THREE.MeshStandardMaterial
  private alumbrado = { emissive: new THREE.Color('#ffa850'), emissiveIntensity: 0, emissiveMap: new THREE.Texture() }
  private fallos = new Map<string, number>()

  constructor(private relieve: Malla, private indice: Indice, private foto: HTMLImageElement, private mat: ReturnType<typeof materiales>,
    private op: { hojas: THREE.Material; movil: boolean; px: number; radio: number; anisotropy: number; portales: number[][]; cambio: () => void }) {
    const map = this.mapa = new THREE.Texture(foto)
    // Fuera de la zona el horizonte la repite en espejo
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = op.anisotropy
    map.needsUpdate = true
    this.sueloLejano = new THREE.MeshStandardMaterial({ map, ...this.alumbrado })
    this.obra.postMessage({ relieve, portales: op.portales, campo: op.movil ? 512 : 1024 })
    this.obra.onmessage = ({ data }: MessageEvent<Construido>) => this.recibe(data)
    const n = LADO / relieve.step
    for (const clave of indice.bloques) {
      const [x, y] = esquina(clave)
      const g = new THREE.PlaneGeometry(LADO, LADO, n, n).rotateX(-Math.PI / 2).translate(x + LADO / 2, 0, -y - LADO / 2)
      const p = g.attributes.position, uv = g.attributes.uv, uvLocal = uv.clone()
      const normales = g.attributes.normal, v = new THREE.Vector3(), d = relieve.step
      for (let k = 0; k < p.count; k++) {
        const px = p.getX(k), py = -p.getZ(k)
        p.setY(k, altura(relieve, px, py))
        // Normal sacada del relieve, así no se marca la unión entre bloques
        v.set(altura(relieve, px - d, py) - altura(relieve, px + d, py), 2 * d, altura(relieve, px, py + d) - altura(relieve, px, py - d)).normalize()
        normales.setXYZ(k, v.x, v.y, v.z)
        uv.setXY(k, (px - AREA.west) / (AREA.east - AREA.west), (py - AREA.south) / (AREA.north - AREA.south))
      }
      g.setAttribute('uv1', uvLocal)
      g.computeBoundingSphere()
      const m = new THREE.Mesh(g, this.sueloLejano)
      m.receiveShadow = true; m.userData.suelo = true
      this.suelos.set(clave, m)
      this.grupo.add(m)
    }
  }

  /** Enciende las calles. La textura se pide hasta la primera noche. */
  luces(fuerza: number) {
    const t = this.alumbrado.emissiveMap
    if (fuerza && !t.image) {
      const img = new Image()
      img.onload = () => {
        t.colorSpace = THREE.SRGBColorSpace
        t.needsUpdate = true
        this.op.cambio()
      }
      img.src = './data/luces.webp'
      t.image = img
    }
    for (const m of [this.sueloLejano, ...[...this.cerca.values()].map(c => c.suelo)]) m.emissiveIntensity = fuerza
  }

  /** Agrega las cajas de toda la ciudad. */
  async cargaLejos() {
    const b = new Uint8Array(await cargarBin('lejos.bin')), total = b.length / 12, caja = new THREE.BoxGeometry().translate(0, 0.5, 0)
    // La cara inferior nunca se ve
    const indice = Array.from(caja.index!.array)
    caja.setIndex([...indice.slice(0, 18), ...indice.slice(24)])
    const o = new THREE.Object3D()
    // Doce columnas de un byte (`guarda_cajas` en pipeline/zona.py); los números de dos bytes ocupan dos
    const par = (c: number, i: number) => b[c * total + i] | b[(c + 1) * total + i] << 8
    let i = 0
    // El orden del archivo es por clave numérica: columna * 100 + fila
    const claves = Object.entries(this.indice.lejos).map(([k, n]) => ({ k, n, orden: Number(k.split('_')[0]) * 100 + Number(k.split('_')[1]) })).sort((a, b) => a.orden - b.orden)
    for (const { k, n } of claves) {
      const [ox, oy] = esquina(k), g = caja.clone(), techo = new Float32Array(n * 3), trama = new Float32Array(n * 4)
      const mesh = new THREE.InstancedMesh(g, this.mat.caja, n)
      mesh.position.set(ox, 0, -oy)
      for (let q = 0; q < n; q++, i++) {
        const x = par(0, i) / 2 + AREA.west, y = par(2, i) / 2 + AREA.south
        const h = b[8 * total + i] / 2, tipo = b[10 * total + i], semilla = b[11 * total + i], tono = TONOS[tipo][semilla]
        o.position.set(x - ox, altura(this.relieve, x, y) - 1, oy - y)
        o.rotation.y = b[9 * total + i] / 256 * Math.PI
        o.scale.set(par(4, i) / 10, h + 1, par(6, i) / 10)
        o.updateMatrix()
        mesh.setMatrixAt(q, o.matrix)
        mesh.setColorAt(q, tono.muro)
        tono.techo.toArray(techo, q * 3)
        trama.set([VANO[tipo], PISO[tipo], semilla, uso(tipo, Planta.caja, tipo === 1 ? 2 + (semilla >> 4 & 1) : 1)], q * 4)
      }
      g.setAttribute('techo', new THREE.InstancedBufferAttribute(techo, 3))
      g.setAttribute('trama', new THREE.InstancedBufferAttribute(trama, 4))
      mesh.castShadow = mesh.receiveShadow = true
      mesh.visible = !this.cerca.has(k)
      mesh.computeBoundingSphere()
      this.lejos.set(k, mesh)
      this.grupo.add(mesh)
    }
    this.op.cambio()
  }

  private distancia(clave: string, x: number, y: number) {
    const [a, b] = esquina(clave)
    return Math.hypot(Math.max(a - x, 0, x - a - LADO), Math.max(b - y, 0, y - b - LADO))
  }

  /** Decide qué bloques llevan detalle alrededor de un punto. */
  mira(x: number, y: number, distanciaCamara: number) {
    const radio = distanciaCamara > 2600 ? -1 : this.op.radio
    const orden = this.indice.bloques.map(k => ({ k, d: this.distancia(k, x, y) })).filter(b => b.d <= radio).sort((a, b) => a.d - b.d)
    this.queridos = new Set(orden.map(b => b.k))
    for (const [k, c] of this.cerca) if (!this.queridos.has(k) && (radio < 0 || this.distancia(k, x, y) > radio + 350)) this.quita(k, c)
    for (const [k, c] of this.pendientes) if (!this.queridos.has(k)) c?.abort()
    for (const { k } of orden) {
      if (this.pendientes.size >= 4) break
      if (!this.cerca.has(k) && !this.pendientes.has(k) && (this.fallos.get(k) ?? 0) < 3) this.pide(k)
    }
    this.punto = [x, y, distanciaCamara]
  }
  private punto: [number, number, number] = [0, 0, 0]

  /** Cada bloque lejano dibuja solo sus edificios más grandes: el archivo los trae de mayor a menor. */
  aligera(camara: THREE.Vector3) {
    for (const m of this.lejos.values()) {
      const e = m.boundingSphere!, d = Math.hypot(camara.x - m.position.x - e.center.x, camara.y - e.center.y, camara.z - m.position.z - e.center.z)
      const parte = this.op.movil ? (d < 1600 ? 0.75 : d < 3500 ? 0.34 : d < 6000 ? 0.2 : 0.1) : d < 2600 ? 1 : d < 4500 ? 0.8 : d < 7000 ? 0.6 : 0.4
      m.count = Math.ceil(m.instanceMatrix.count * parte)
      m.castShadow = d < (this.op.movil ? 1200 : 3600)
    }
  }

  /** Bloques que ya tienen detalle. */
  get cercanos() { return this.cerca as ReadonlyMap<string, unknown> }

  /** Bloques queridos que todavía no aparecen. */
  get faltan() { return [...this.queridos].filter(k => !this.cerca.has(k)).length }

  private async pide(k: string) {
    const c = new AbortController()
    this.pendientes.set(k, c)
    try {
      const r = await fetch(`./data/bloques/${k}.json`, { signal: c.signal })
      if (!r.ok) throw new Error(`${k}: ${r.status}`)
      const bloque = await r.json() as Bloque
      this.pendientes.set(k, null)
      this.datos.set(k, bloque)
      this.obra.postMessage({ clave: k, bloque })
    } catch (e) {
      this.pendientes.delete(k)
      if (!c.signal.aborted) {
        console.warn('No se pudo cargar el bloque', e)
        this.fallos.set(k, (this.fallos.get(k) ?? 0) + 1)
      }
      this.mira(...this.punto)
    }
  }

  private recibe(c: Construido) {
    const { clave } = c, bloque = this.datos.get(clave)!, [x, y] = esquina(clave)
    this.pendientes.delete(clave)
    this.datos.delete(clave)
    if (this.queridos.has(clave)) {
      const grupo = new THREE.Group()
      grupo.position.set(x, 0, -y)
      const malla = (l: Lote, m: THREE.Material) => {
        if (!l.pos.length) return
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(l.pos, 3))
        g.setAttribute('normal', new THREE.BufferAttribute(l.nor, 4, true))
        g.setAttribute('color', new THREE.BufferAttribute(l.col, 4, true))
        g.setAttribute('uv', new THREE.BufferAttribute(l.uv, 2))
        if (l.tra.length) g.setAttribute('trama', new THREE.BufferAttribute(l.tra, 4))
        const mesh = new THREE.Mesh(g, m)
        mesh.castShadow = mesh.receiveShadow = true
        grupo.add(mesh)
      }
      for (const { fachada, liso, reja, bosque } of c.partes) {
        malla(fachada, this.mat.fachada)
        malla(liso, this.mat.liso)
        malla(reja, this.mat.reja)
        bosque.forEach(({ matriz, color }, i) => {
          if (!matriz.length) return
          grupo.add(arboleda(this.op.hojas, Array.from({ length: matriz.length / 16 }, (_, k): Arbol => {
            const m = matriz.subarray(k * 16, k * 16 + 16), ancho = Math.hypot(m[0], m[2]) / m[5]
            return { x: m[12] + x, y: m[13], z: m[14] - y, alto: m[5], ancho, giro: Math.atan2(m[8], m[0]), color: new THREE.Color().fromArray(color, k * 3), especie: i ? 'podado' : undefined }
          }).filter(a => !estorba(a.x, -a.z))))
        })
      }
      for (const [forma, v] of [[this.tinaco, c.tinacos], [this.tinacoClaro, c.tinacosClaros]] as const) if (v.length) {
        const n = v.length / 3, t = new THREE.InstancedMesh(forma, this.mat.tinaco, n), m = new THREE.Matrix4()
        for (let i = 0; i < n; i++) t.setMatrixAt(i, m.makeTranslation(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]))
        t.castShadow = t.receiveShadow = true
        t.computeBoundingSphere()
        grupo.add(t)
      }
      const v = c.calles, instancias = (g: THREE.BufferGeometry, mat: THREE.Material, datos: Float32Array, sombra: boolean, pon: (o: THREE.Object3D, a: number) => void) => {
        if (!datos.length) return
        const t = new THREE.InstancedMesh(g, mat, datos.length / 4), o = new THREE.Object3D()
        for (let i = 0; i < t.count; i++) {
          o.position.set(datos[i * 4], datos[i * 4 + 1], datos[i * 4 + 2])
          pon(o, datos[i * 4 + 3])
          o.updateMatrix()
          t.setMatrixAt(i, o.matrix)
        }
        t.castShadow = sombra
        t.receiveShadow = true
        t.computeBoundingSphere()
        grupo.add(t)
      }
      instancias(this.poste, this.mat.poste, v.postes, true, (o, a) => { o.rotation.y = a })
      if (v.matas.length) grupo.add(arboleda(this.op.hojas, Array.from({ length: v.matas.length / 4 }, (_, i) => matorral(v.matas[i * 4] + x, v.matas[i * 4 + 1], v.matas[i * 4 + 2] - y, v.matas[i * 4 + 3]))))
      const trazos = (m: THREE.Object3D & { geometry: THREE.BufferGeometry }, pos: Float32Array) => {
        if (!pos.length) return
        m.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
        m.geometry.computeBoundingSphere()
        m.receiveShadow = true
        grupo.add(m)
      }
      trazos(new THREE.LineSegments(new THREE.BufferGeometry(), this.mat.cable), v.cables)
      const pintura = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.pintura)
      pintura.geometry.setAttribute('color', new THREE.BufferAttribute(v.tono, 3))
      pintura.geometry.setAttribute('normal', new THREE.BufferAttribute(v.pintura.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
      trazos(pintura, v.pintura)
      if (v.autos.length) this.autos.set(clave, v.autos)
      const lleva = (l: number[]) => metros(l).map((k, i) => k + (i % 2 ? y : x))
      this.trazas.set(clave, {
        calles: [...bloque.c.filter(c => c[0] === 0 && c[1] >= 45).map(([, a, l]): [number, number[]] => [a / 10, lleva(l)]), ...(bloque.v ?? []).map(([a, l]): [number, number[]] => [a / 10, lleva(l)])],
        zanjas: bloque.a.filter(a => a[0] === 'zanja').map(a => a[1].map(lleva)),
        postes: Array.from({ length: v.postes.length / 4 }, (_, i) => [v.postes[i * 4] + x, y - v.postes[i * 4 + 2], .17]),
      })
      const campo = new THREE.DataTexture(v.campo, v.lado, v.lado)
      campo.magFilter = THREE.LinearFilter
      campo.minFilter = THREE.LinearMipmapLinearFilter
      campo.generateMipmaps = true
      campo.anisotropy = this.op.anisotropy
      campo.needsUpdate = true
      const suelo = this.pinta(clave, bloque, campo)
      this.suelos.get(clave)!.material = suelo
      const caja = this.lejos.get(clave)
      if (caja) caja.visible = false
      this.grupo.add(grupo)
      this.cerca.set(clave, { grupo, suelo, campo })
      this.op.cambio()
    }
    this.mira(...this.punto)
  }

  private quita(k: string, c: Cercano) {
    this.grupo.remove(c.grupo)
    c.grupo.traverse(o => {
      if (o instanceof THREE.InstancedMesh) o.dispose()
      else if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose()
    })
    this.suelos.get(k)!.material = this.sueloLejano
    c.suelo.map!.dispose()
    c.suelo.dispose()
    c.campo.dispose()
    this.autos.delete(k)
    this.trazas.delete(k)
    this.cerca.delete(k)
    const caja = this.lejos.get(k)
    if (caja) caja.visible = true
  }

  /** Suelta los bloques cercanos para que se armen otra vez: su suelo pintado solo queda en la tarjeta gráfica, y se pierde con ella. */
  repinta() { for (const [k, c] of this.cerca) this.quita(k, c) }

  /** Cuánto pesa la imagen satelital en el bloque. En las orillas se promedia con los vecinos para que no se note el corte. */
  private velo(clave: string) {
    const n = 33, c = document.createElement('canvas'), [i, j] = clave.split('_').map(Number), casas = this.indice.casas
    const nudo = (u: number, v: number) => {
      const vecinos = (u ? [0, u] : [0]).flatMap(a => (v ? [0, v] : [0]).map(b => casas[`${i + a}_${j + b}`])).filter(k => k !== undefined)
      return Math.max(0.2, 0.75 - vecinos.reduce((s, k) => s + k, 0) / vecinos.length / 1100)
    }
    c.width = c.height = n
    const g = c.getContext('2d')!, img = g.createImageData(n, n), mezcla = THREE.MathUtils.lerp
    for (let f = 0; f < n; f++) for (let k = 0; k < n; k++) {
      const x = k / (n - 1) * 2 - 1, y = 1 - f / (n - 1) * 2, u = Math.sign(x), v = Math.sign(y), a = Math.abs(x), b = Math.abs(y)
      img.data[(f * n + k) * 4 + 3] = 255 * mezcla(mezcla(nudo(0, 0), nudo(u, 0), a), mezcla(nudo(0, v), nudo(u, v), a), b)
    }
    g.putImageData(img, 0, 0)
    return c
  }

  /** Pinta calles, plazas, parques y agua sobre la imagen satelital del bloque. */
  private pinta(clave: string, b: Bloque, campo: THREE.DataTexture) {
    const px = this.op.px, canvas = document.createElement('canvas'), [ox, oy] = esquina(clave)
    canvas.width = canvas.height = px
    const g = canvas.getContext('2d')!, { width: w, height: h } = this.foto
    const ex = w / (AREA.east - AREA.west), ey = h / (AREA.north - AREA.south)
    g.fillStyle = '#c9bba8'
    // Entre casas la imagen de 10 m solo mancha el piso; en el campo es la que manda
    g.imageSmoothingQuality = 'high'
    g.drawImage(this.velo(clave), 0.5, 0.5, 32, 32, 0, 0, px, px)
    g.globalCompositeOperation = 'source-in'
    g.drawImage(this.foto, (ox - AREA.west) * ex, (AREA.north - oy - LADO) * ey, LADO * ex, LADO * ey, 0, 0, px, px)
    g.globalCompositeOperation = 'destination-over'
    g.fillRect(0, 0, px, px)
    g.globalCompositeOperation = 'source-over'
    const s = px / LADO
    g.setTransform(s, 0, 0, -s, 0, px)
    g.lineCap = g.lineJoin = 'round'
    const traza = (pts: number[]) => {
      const p = metros(pts)
      g.moveTo(p[0], p[1])
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1])
    }
    const lineas = (clase: number, extra: number, color: string, minimo = 0) => {
      g.strokeStyle = color
      for (const [k, ancho, pts] of b.c) {
        if (k !== clase || ancho < minimo) continue
        g.lineWidth = ancho / 10 + extra
        g.beginPath()
        traza(pts)
        g.stroke()
      }
    }
    const AREAS = { parque: '#8fa565', bosque: '#7c9159', plaza: '#dcc3ae', cancha: '#9fb573', agua: '#5d7672', asfalto: '#767678', andador: '#d6c3af', zanja: '#000' }
    lineas(0, 4, '#c4bbae', 60)
    // El asfalto va primero para que jardines y canchas queden encima
    for (const [tipo, rings] of b.a.filter(a => a[0] !== 'zanja').sort((a, c) => Number(c[0] === 'asfalto') - Number(a[0] === 'asfalto'))) {
      g.fillStyle = AREAS[tipo]
      g.globalAlpha = tipo === 'bosque' ? 0.4 : 1
      g.beginPath()
      rings.forEach(r => { traza(r); g.closePath() })
      g.fill('evenodd')
    }
    g.globalAlpha = 1
    // Los ríos corren entre taludes, con agua verdosa
    lineas(2, 7, '#8f9163')
    lineas(2, 2.2, '#a59c88')
    lineas(2, 0, '#5a7a76')
    // En una presa o un lago el cauce no lleva taludes
    g.fillStyle = AREAS.agua
    g.beginPath()
    for (const [tipo, rings] of b.a) if (tipo === 'agua') rings.forEach(r => { traza(r); g.closePath() })
    g.fill('evenodd')
    lineas(4, 0, '#b9a88f')
    lineas(1, 0, '#dcc6b3')
    lineas(3, 0, '#7a6d66')
    lineas(0, 0, '#6c6a69')
    // Atrio de la Catedral y explanada de Las Tarascas
    g.fillStyle = '#d9bda8'
    g.fillRect(-32 - ox, -52 - oy, 64, 86)
    g.beginPath()
    g.arc(1034 - ox, 50 - oy, 12, 0, Math.PI * 2)
    g.fill()
    // Sombra de contacto. Dos bandas suaves al pie de los muros, también en patios.
    g.beginPath()
    for (const [, , , , anillos] of b.e) for (const anillo of anillos) {
      traza(anillo)
      g.closePath()
    }
    g.strokeStyle = 'rgba(63,44,36,.10)'
    g.lineWidth = 3.5; g.stroke()
    g.lineWidth = 1.7; g.stroke()
    // También bajo el arbolado al cambiar de nivel de detalle.
    g.fillStyle = 'rgba(43,50,30,.18)'
    for (let i = 0; i < b.t.length; i += 3) {
      const x = b.t[i] / 10, y = b.t[i + 1] / 10, r = Math.abs(b.t[i + 2]) / 35
      g.beginPath()
      g.arc(x, y, r, 0, 2 * Math.PI)
      g.fill()
    }
    // Los pasos a desnivel abren el suelo: ahí el lienzo queda transparente
    const zanjas = b.a.filter(a => a[0] === 'zanja')
    g.globalCompositeOperation = 'destination-out'
    g.fillStyle = '#000'
    for (const [, rings] of zanjas) {
      g.beginPath()
      rings.forEach(r => { traza(r); g.closePath() })
      g.fill('evenodd')
    }
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = this.op.anisotropy
    map.channel = 1
    // El lienzo ya no hace falta cuando la textura llega a la GPU
    map.onUpdate = () => { canvas.width = canvas.height = 0; map.onUpdate = null }
    const material = new THREE.MeshStandardMaterial({ map, alphaTest: zanjas.length ? 0.5 : 0, ...this.alumbrado, emissiveIntensity: this.sueloLejano.emissiveIntensity })
    material.onBeforeCompile = s => {
      conTextura(s)
      s.uniforms.campoCalle = { value: campo }
      s.uniforms.calle = this.mat.calle
      s.uniforms.firme = { value: b.f ?? 0 }
      s.uniforms.lente = lente
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lente, firme; uniform sampler2D campoCalle;\nuniform float calle;').replace('#include <color_fragment>', `#include <color_fragment>
        float tierra = moteado(vMetro.xz);
        float manchas = texture2D(granoUrbano, vMetro.zx / 108.).b;
        diffuseColor.rgb *= .78 + .26 * manchas + tierra;
        // Distancias en metros a la orilla del arroyo y a la de una calle con banqueta
        vec4 via = texture2D(campoCalle, vMapUv);
        float orilla = (via.r - .502) * 16., acera = (via.g - .502) * 16., fino = clamp(fwidth(orilla), .02, 3.);
        float pasto = texture2D(granoUrbano, vMetro.xz / 210.).b * .55 + texture2D(granoUrbano, vMetro.zx / 57.).g * .45;
        float baldio = smoothstep(.45, .95, via.a) * smoothstep(.44, .6, pasto) * smoothstep(1.9, 4.5, acera);
        float brizna = texture2D(granoUrbano, vMetro.xz * .42).r * .5 + texture2D(granoUrbano, vMetro.zx * .11).g * .5;
        diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.86, .84, .66), vec3(.5, .59, .3), smoothstep(.38, .66, brizna)), baldio * .72);
        // Los patios y frentes de las casas son de cemento gastado
        // Piso de las explanadas: losas de 1.25 m y cintas cada 10 m
        float plaza = smoothstep(.055, .07, via.a) * (1. - smoothstep(.088, .11, via.a));
        if (plaza > 0.) {
          vec2 q = vMetro.xz / 1.25, paso = fwidth(vMetro.xz), cinta = abs(fract(vMetro.xz / 10. + .5) - .5) * 10.;
          vec2 junta = smoothstep(vec2(.004), vec2(.014) + paso / 1.25, abs(fract(q + .5) - .5));
          float cerca = 1. - smoothstep(.1, .45, max(paso.x, paso.y));
          float banda = 1. - smoothstep(.3 - paso.x * .5, .32 + paso.x, min(cinta.x, cinta.y));
          vec3 piso = mix(vec3(.62, .51, .41), vec3(.40, .29, .21), banda) * (.84 + .3 * manchas + tierra);
          piso *= mix(1., (.9 + .2 * hashPiedra(floor(q))) * mix(.72, 1., junta.x * junta.y), cerca);
          diffuseColor.rgb = mix(diffuseColor.rgb, piso, plaza);
        }
        float patio = smoothstep(.14, .3, via.a) * (1. - smoothstep(.45, .9, via.a));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.37, .345, .31) * (.74 + .42 * manchas + tierra), patio * .72);
        float asfalto = 1. - smoothstep(-fino * .6, fino * .6, orilla);
        float banqueta = (1. - smoothstep(1.75 - fino * .6, 1.75 + fino * .6, acera)) * (1. - asfalto);
        float guarnicion = (1. - smoothstep(.2, .22 + fino, acera)) * banqueta;
        vec4 uso = texture2D(granoUrbano, vMetro.xz / 45.);
        vec3 losa = vec3(.40, .37, .33) * (.8 + .34 * uso.b + tierra * 1.1);
        losa = mix(losa, vec3(.56, .54, .5), guarnicion * .8) * (1. - .3 * banqueta * smoothstep(.12, 0., abs(acera - .24)) * step(fino, .3));
        vec3 pavimento = vec3(.138, .138, .14) * (.84 + .3 * uso.a + tierra * 1.5);
        if (firme > .5) {
          // Concreto en losas de 4 m con juntas, o adoquín café
          vec2 q = firme < 1.5 ? vMetro.xz / 4. : vMetro.xz / vec2(.22, .11), paso = fwidth(q);
          if (firme > 1.5) q.x += .5 * mod(floor(q.y), 2.);
          vec2 j = smoothstep(vec2(.0), vec2(firme < 1.5 ? .006 : .06) + paso, abs(fract(q + .5) - .5));
          float cerca = 1. - smoothstep(.1, .5, max(paso.x, paso.y));
          vec3 base = firme < 1.5 ? vec3(.33, .315, .285) : vec3(.215, .175, .16);
          pavimento = base * (.82 + .3 * uso.a + tierra * 1.3) * mix(1., (.93 + .14 * hashPiedra(floor(q))) * mix(.74, 1., j.x * j.y), cerca);
        }
        // Bacheo y cunetas: el arroyo de colonia no es parejo
        pavimento *= 1. - .2 * smoothstep(.6, .64, uso.b * .8 + texture2D(granoUrbano, vMetro.zx / 23.).g * .32);
        pavimento *= mix(.74, 1., smoothstep(0., .55, -orilla));
        float verde = smoothstep(.0, .05, diffuseColor.g - max(diffuseColor.r, diffuseColor.b * 1.2)) * smoothstep(1.4, 1.9, acera);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, losa, banqueta), pavimento, asfalto);
        // Una sola lectura: la capa que domina en cada punto
        bool duro = banqueta + plaza + patio * .9 > .5;
        float capa = asfalto > .5 ? (firme > .5 ? 1. : 0.) : duro ? 1. : verde > .5 ? 3. : brizna + baldio * .12 > .56 ? 7. : 2.;
        Real r = real(capa, vMetro.xz, 2.6);
        diffuseColor.rgb *= mix(vec3(1.), capa < .5 ? agrietado(r, vMetro.xz) : r.tono, duro ? .9 : .82);
        rugosidad = asfalto > .5 ? .55 + .45 * r.rugosidad : duro ? .45 + .55 * r.rugosidad : .97;
        grano = r.grano * (asfalto > .5 ? .55 : duro ? 1.6 : 1.);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Al acercarse, las luminarias del modelo relevan al mapa de luz de 5 m.
          totalEmissiveRadiance *= mix(.055, 1., smoothstep(250., 970., length(vViewPosition) / lente));
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .36) * calle * via.b * mix(1.9, 1.05, banqueta);`)
    }
    return material
  }
}
