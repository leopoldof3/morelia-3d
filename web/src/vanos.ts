import type * as THREE from 'three'

/** Puertas y ventanas con fondo. La pieza es un paño plano; el material de cantera calcula por pixel el derrame del muro,
 * la carpintería, el vidrio y el cuarto de atrás, así que cada vano cuesta dos triángulos y se ve hondo desde cualquier lado. */
export const enum Claro {
  ventana, medioPunto, oculo, puerta, porton, vitral, vitralPunto, rombos,
  /** Ventana de aluminio en obra moderna, con el derrame aplanado. */ cancel,
  /** Local abierto a la calle. */ local, /** Local con escaparate. */ aparador,
  /** Claro sin hojas que da a un corredor o zaguán. */ paso, pasoPunto,
}

/** Marca un paño con el eje en x = 0 y el umbral en y = 0. Máximo 5.1 m de ancho y 10.2 de alto. Su color es el de la madera. */
export function vano<G extends THREE.BufferGeometry>(g: G, clase: Claro, w: number, h: number) {
  g.userData.vano = [clase, w, h]
  return g
}
/** Clase, medidas y azar en un solo número, que viaja negativo en la tercera componente de `talla`. */
export function clave([clase, w, h]: [Claro, number, number], x: number, y: number, z: number) {
  const suerte = Math.sin(Math.round(x * 2) * 12.9 + Math.round(z * 2) * 78.2 + Math.round(y) * 37.7) * 43758.5, azar = Math.floor((suerte - Math.floor(suerte)) * 16), mide = (v: number, k: number) => Math.min(255, Math.max(1, Math.round(v * k)))
  return -(3 + clase + 16 * (azar + 16 * (mide(w, 50) + 256 * Math.min(254, mide(h, 25)))))
}

/** Qué se ve en un local según lo que vende. */
export const enum Giro { abarrotes, botica, lavadoras, espejos, libros, cocina, carne, herramienta, pan, fruta, zapatos, barro, flores, pantallas, ropa, telas, botes, tortilla, guitarras }

/** Mercancía de los locales y lo que refleja un vidrio apagado. Lo comparten las fachadas comunes, los vanos de cantera y los muros de vidrio.
 * Son dibujos sobre la pared del fondo, sin texturas; se funden a un tono parejo a lo lejos. Usa `hashPiedra` de textura.ts. */
export const SURTIDO = /* glsl */`
  vec3 tinteCosa(float a) { return a < .15 ? vec3(.36, .1, .08) : a < .3 ? vec3(.1, .2, .17) : a < .45 ? vec3(.48, .35, .17) : a < .58 ? vec3(.11, .16, .28) : a < .8 ? vec3(.6, .57, .5) : a < .9 ? vec3(.27, .13, .17) : vec3(.08); }
  vec3 tinteVivo(float a) { return a < .18 ? vec3(.58, .05, .04) : a < .34 ? vec3(.7, .42, .04) : a < .5 ? vec3(.05, .17, .42) : a < .64 ? vec3(.08, .3, .1) : a < .82 ? vec3(.7, .67, .6) : a < .92 ? vec3(.66, .22, .05) : vec3(.5, .12, .28); }
  /** Cuánto cubre un rectángulo o un óvalo, con la orilla de un pixel. */
  float cuadro(vec2 d, vec2 medio, float px) { vec2 e = clamp((medio - abs(d)) / px + .5, 0., 1.); return e.x * e.y; }
  float ovalo(vec2 d, vec2 r, float px) { return clamp((1. - length(d / r)) * min(r.x, r.y) / px + .5, 0., 1.); }
  /** Azulejo blanco hasta \`alto\`, con una cenefa de color. */
  vec3 azulejo(vec2 m, float alto, vec3 arriba, vec3 tinta, float px) {
    vec2 j = abs(fract(m / .2) - .5);
    vec3 k = vec3(.66, .67, .64) * (1. - .3 * (1. - smoothstep(.01, .05, px)) * smoothstep(.455, .48, max(j.x, j.y)));
    return m.y > alto + .1 ? arriba : mix(k, tinta, step(alto - .02, m.y));
  }
  /** Pared surtida: \`m\` en metros desde el piso. */
  vec3 surtido(int f, vec2 m, vec3 pared, float semilla, float px) {
    m.x += semilla * 7. + 40.;
    float az = fract(semilla * 37.7); vec3 k = pared, tinta = tinteVivo(az);
    if (f == ${Giro.lavadoras}) {
      vec2 g = m / vec2(.74, .94), c = (fract(g) - .5) * vec2(.74, .94);
      if (m.y < 1.88) {
        k = mix(vec3(.16), vec3(.7, .71, .72), cuadro(c, vec2(.345, .45), px)); k = mix(k, vec3(.36, .37, .39), ovalo(c + vec2(0., .06), vec2(.25), px));
        k = mix(k, mix(vec3(.04, .06, .08), tinteVivo(hashPiedra(floor(g) + semilla * 9.)) * .5, smoothstep(.02, -.1, c.y + .08)), ovalo(c + vec2(0., .06), vec2(.18), px)); k = mix(k, vec3(.08, .1, .13), cuadro(c - vec2(.1, .36), vec2(.17, .04), px));
      } else k = mix(k, tinta, step(abs(m.y - 2.15), .07));
    } else if (f == ${Giro.espejos}) {
      vec2 c = vec2((fract(m.x / 1.2) - .5) * 1.2, m.y);
      k = mix(k, vec3(.85, .82, .74), cuadro(c - vec2(0., 1.55), vec2(.42, .52), px));
      k = mix(k, mix(vec3(.16, .19, .2), vec3(.42, .45, .46), smoothstep(-.5, .6, c.x + c.y - 1.5)), cuadro(c - vec2(0., 1.55), vec2(.35, .45), px));
      k = mix(k, vec3(.5, .42, .33), cuadro(c - vec2(0., .9), vec2(.52, .035), px)); k = mix(k, tinta, cuadro(c - vec2(.3, .99), vec2(.05, .07), px) + cuadro(c - vec2(.4, .97), vec2(.03, .05), px));
      k = mix(k, vec3(.045), max(cuadro(c - vec2(-.05, .75), vec2(.23, .2), px), max(cuadro(c - vec2(-.05, .46), vec2(.29, .07), px), cuadro(c - vec2(-.05, .2), vec2(.04, .2), px))));
    } else if (f == ${Giro.cocina} || f == ${Giro.tortilla} || f == ${Giro.carne}) {
      k = azulejo(m, f == ${Giro.carne} ? 2.3 : 1.6, mix(pared, tinta, .5), tinta, px);
      if (f == ${Giro.carne}) {
        // Canales y piezas colgadas de un riel
        float i = floor(m.x / .36), h = hashPiedra(vec2(i, semilla * 51.)), l = .2 + .17 * h; vec2 c = vec2((fract(m.x / .36) - .5) * .36, m.y - 1.86 + l);
        vec3 pieza = mix(vec3(.42, .05, .04), vec3(.62, .33, .26), smoothstep(-.02, .08, c.x * (h > .6 ? 1. : -1.) + .03 * sin(c.y * 17.)));
        k = mix(k, pieza * (.75 + .25 * step(0., c.x)), step(.28, h) * ovalo(c, vec2(.06 + .07 * h, l), px)); k = mix(k, vec3(.25), cuadro(vec2(0., m.y - 1.9), vec2(1., .02), px));
      } else if (f == ${Giro.cocina}) {
        vec2 c = vec2((fract(m.x / 1.5) - .5) * 1.5, m.y - 2.13); float fila = floor(c.y / .1);
        k = mix(k, az < .5 ? vec3(.03, .035, .035) : tinta * .45, cuadro(c, vec2(.64, .3), px));
        k = mix(k, vec3(.78, .74, .62), .85 * cuadro(vec2(c.x + .2, (fract(c.y / .1) - .5) * .1), vec2(.14 + .2 * hashPiedra(vec2(fila, semilla * 9.)), .02), px) * step(abs(c.y), .25));
        k = mix(k, vec3(.8, .55, .1), cuadro(vec2(c.x - .47, (fract(c.y / .1) - .5) * .1), vec2(.07, .022), px) * step(abs(c.y), .25));
        // Parrilla y ollas
        float q = (fract(m.x / .5) - .5) * .5, h = hashPiedra(vec2(floor(m.x / .5), semilla * 23.));
        k = mix(k, vec3(.4, .41, .42) * (1. - .7 * cuadro(vec2(q, m.y - .55), vec2(.19, .17), px)), step(m.y, .88));
        k = mix(k, h < .6 ? vec3(.3, .31, .32) : vec3(.05, .09, .2), step(.25, h) * cuadro(vec2(q, m.y - 1.), vec2(.09 + .09 * h, .06 + .1 * h), px));
      } else {
        // Máquina tortilladora con su banda
        vec2 c = vec2((fract(m.x / 2.6) - .5) * 2.6, m.y);
        k = mix(k, vec3(.42, .43, .44), max(cuadro(c - vec2(-.35, 1.), vec2(.55, .62), px), cuadro(c - vec2(.5, .92), vec2(.7, .12), px)));
        k = mix(k, vec3(.1), max(cuadro(c - vec2(-.35, .6), vec2(.42, .2), px), cuadro(c - vec2(.9, .4), vec2(.04, .4), px)));
        k = mix(k, tinta, cuadro(c - vec2(-.35, 1.42), vec2(.5, .07), px)); k = mix(k, vec3(.2), ovalo(c - vec2(-.35, 1.1), vec2(.16), px));
        k = mix(k, vec3(.72, .6, .38), cuadro(vec2(fract(c.x / .2) * .2 - .1, c.y - 1.06), vec2(.08, .025), px) * step(.05, c.x) * step(c.x, 1.2));
      }
    } else if (f == ${Giro.herramienta} || f == ${Giro.guitarras}) {
      if (f == ${Giro.guitarras}) {
        vec2 g = vec2(m.x / .46, (m.y - .5) / 1.05), c = (fract(g) - .5) * vec2(.46, 1.05); float h = hashPiedra(floor(g) + semilla * 33.);
        vec3 tabla = h < .3 ? vec3(.5, .26, .09) : h < .55 ? vec3(.26, .09, .04) : h < .8 ? vec3(.62, .42, .2) : vec3(.06, .04, .035);
        if (m.y > .5 && m.y < 2.6 && h > .1) { k = mix(k, vec3(.1, .05, .03), cuadro(c - vec2(0., .16), vec2(.028, .3), px)); k = mix(k, tabla, max(ovalo(c + vec2(0., .26), vec2(.17, .16), px), ovalo(c + vec2(0., .08), vec2(.13, .13), px))); k = mix(k, vec3(.03), ovalo(c + vec2(0., .13), vec2(.045), px)); }
      } else if (m.y < .84) {
        vec2 g = m / vec2(.42, .21), c = (fract(g) - .5) * vec2(.42, .21);
        k = mix(vec3(.05), mix(tinta * .6, vec3(.3, .3, .29), step(.3, hashPiedra(floor(g)))), cuadro(c, vec2(.2, .095), px)); k = mix(k, vec3(.65, .62, .5), cuadro(c, vec2(.07, .03), px));
      } else if (m.y < 2.45) {
        // Tablero con discos, bandas, llaves y empaques colgados
        vec2 g = vec2(m.x / .34, (m.y - .84) / .4), c = (fract(g) - .5) * vec2(.34, .4); float h = hashPiedra(floor(g) + semilla * 61.), t = fract(h * 13.);
        k = mix(vec3(.5, .42, .3), vec3(.36, .39, .41), step(.5, az));
        float aro = ovalo(c, vec2(.15), px) - ovalo(c, vec2(.06), px), banda = ovalo(c, vec2(.09, .18), px) - ovalo(c, vec2(.06, .15), px);
        if (h < .28) k = mix(k, mix(vec3(.07), vec3(.3, .31, .33), step(.5, t)), aro);
        else if (h < .48) k = mix(k, vec3(.025), banda);
        else if (h < .7) { k = mix(k, t < .4 ? tinta : vec3(.1), cuadro(c + vec2(0., .07), vec2(.028, .11), px)); k = mix(k, vec3(.2, .21, .22), cuadro(c - vec2(.01, .09), vec2(.09, .04), px)); }
        else if (h < .92) { k = mix(k, tinteVivo(t), cuadro(c, vec2(.11, .15), px)); k = mix(k, vec3(.7), cuadro(c - vec2(0., .1), vec2(.11, .04), px)); }
      }
    } else if (f == ${Giro.fruta}) {
      if (m.y < 1.56) {
        // Huacales escalonados y copeteados
        vec2 g = m / vec2(.58, .52), c = vec2(fract(g.x) - .5, fract(g.y) * .52); float h = hashPiedra(floor(g) + semilla * 43.), cima = .2 + .24 * (1. - pow(abs(c.x) * 2., 4.));
        vec3 fruta = h < .17 ? vec3(.55, .05, .025) : h < .32 ? vec3(.72, .27, .02) : h < .47 ? vec3(.17, .33, .04) : h < .6 ? vec3(.74, .53, .07) : h < .71 ? vec3(.05, .1, .03) : h < .82 ? vec3(.34, .07, .17) : h < .91 ? vec3(.44, .31, .17) : vec3(.5, .3, .1);
        vec2 b = m / .095; b.x += .5 * mod(floor(b.y), 2.); float bola = length(fract(b) - .5);
        k = mix(vec3(.07, .06, .05), fruta * mix(1., 1.35 - 1.5 * bola * bola * 1.6, 1. - smoothstep(.03, .08, px)) * (.85 + .3 * hashPiedra(floor(b))), step(c.y, cima));
        if (c.y < .2) k = vec3(.46, .32, .17) * mix(.25, 1., max(step(abs(c.y - .05), .035), step(abs(c.y - .145), .04))) * (abs(c.x) > .44 ? .7 : 1.);
      } else {
        // Cartulinas con el precio
        vec2 g = vec2(m.x / .62, 0.), c = vec2((fract(g.x) - .5) * .62, m.y - 1.95); float h = hashPiedra(vec2(floor(g.x), semilla * 19.));
        k = mix(k, h < .4 ? vec3(.8, .75, .08) : h < .7 ? vec3(.8, .2, .35) : vec3(.3, .7, .15), step(.3, h * 1.3) * cuadro(c, vec2(.17, .12), px)); k = mix(k, vec3(.05), step(.3, h * 1.3) * max(cuadro(c - vec2(0., .04), vec2(.12, .018), px), cuadro(c + vec2(0., .04), vec2(.07, .03), px)));
      }
    } else if (f == ${Giro.flores}) {
      if (m.y < 1.75) {
        float y = mod(m.y, .85); vec2 b = m / .13, i = floor(b), c = (fract(b) - .5 - .3 * vec2(hashPiedra(i) - .5, hashPiedra(i + 9.) - .5)) * .13; float cubeta = floor(m.x / .38), h = hashPiedra(vec2(cubeta, floor(m.y / .85) + semilla * 29.));
        k = vec3(.05, .13, .035) * (.5 + hashPiedra(floor(m / .05)));
        k = mix(k, h < .3 ? vec3(.62, .04, .06) : h < .5 ? vec3(.75, .7, .62) : h < .7 ? vec3(.78, .5, .04) : h < .88 ? vec3(.68, .2, .36) : vec3(.3, .12, .45), step(.34, y) * ovalo(c, vec2(.05), px));
        if (y < .3) k = mix(vec3(.04, .05, .03), fract(h * 7.) < .5 ? vec3(.04, .05, .05) : vec3(.35, .37, .38), cuadro(vec2((fract(m.x / .38) - .5) * .38, y - .14), vec2(.15 + .05 * y, .15), px));
      }
    } else if (f == ${Giro.pantallas}) {
      vec2 c = vec2((fract(m.x / .95) - .5) * .95, m.y); float h = hashPiedra(vec2(floor(m.x / .95), semilla * 27.));
      k = mix(k, h < .5 ? vec3(.7, .68, .6) : tinta, cuadro(c - vec2(0., 1.85), vec2(.3, .22), px)); k = mix(k, vec3(.15, .17, .2), cuadro(c - vec2(0., 1.85), vec2(.22, .03), px));
      if (h < .3) { k = mix(k, vec3(.6, .61, .6), cuadro(c - vec2(0., .55), vec2(.36, .55), px)); k = mix(k, vec3(.1), max(cuadro(c - vec2(0., 1.02), vec2(.36, .06), px), cuadro(c - vec2(0., .5), vec2(.28, .02), px))); }
      else {
        k = mix(k, vec3(.02), cuadro(c - vec2(0., 1.06), vec2(.28, .19), px)); k = mix(k, h < .65 ? vec3(.12, .3, .6) : vec3(.5, .56, .6), cuadro(c - vec2(0., 1.07), vec2(.25, .155), px));
        k = mix(k, vec3(.42, .3, .2), step(abs(m.y - .74), .03)); k = mix(k, vec3(.05, .05, .06), cuadro(c - vec2(0., .36), vec2(.22, .34), px));
      }
    } else if (f == ${Giro.ropa}) {
      // Ganchos en dos alturas
      float piso = m.y > 1.35 ? 1.35 : .1, x = m.x / .13, y = m.y - piso, l = .6 + .5 * hashPiedra(vec2(floor(x / 4.), piso + semilla * 13.));
      vec3 tela = mix(tinteVivo(hashPiedra(vec2(floor(x / 2.), piso * 9. + semilla * 61.))), tinteCosa(az), .35) * (.55 + .9 * abs(fract(x) - .5));
      if (m.y < 2.5) { k *= .7; k = mix(k, tela, step(1.08 - l, y) * step(y, 1.05 - .1 * abs(fract(x) - .5))); k = mix(k, vec3(.55), step(abs(y - 1.09), .018)); }
    } else if (f == ${Giro.telas}) {
      // Rollos de tela parados, en dos tramos
      vec2 g = m / vec2(.17, .95), c = vec2(fract(g.x) - .5, fract(g.y) * .95); float h = hashPiedra(floor(g) + semilla * 71.);
      if (m.y < 2.4) { k = mix(vec3(.1, .07, .05), mix(tinteVivo(fract(h * 7.)), tinteCosa(h), .25) * (1.15 - 2.2 * c.x * c.x) * (.85 + .3 * step(.5, fract(c.y * (h < .4 ? 9. : .5)))), step(c.y, .7 + .18 * h) * step(abs(c.x), .46)); k = mix(k, vec3(.4, .3, .2), step(.91, c.y)); }
    } else if (m.y < 2.16) {
      // Anaqueles: cada giro trae su claro, su repisa y la forma de sus piezas
      bool clara = f == ${Giro.botica} || f == ${Giro.zapatos} || f == ${Giro.libros} && az < .5;
      float H = f == ${Giro.barro} ? .5 : f == ${Giro.botica} || f == ${Giro.libros} ? .33 : f == ${Giro.pan} || f == ${Giro.zapatos} ? .35 : .42, W = f == ${Giro.libros} ? .07 : f == ${Giro.pan} ? .18 : f == ${Giro.zapatos} ? .33 : f == ${Giro.barro} ? .36 : f == ${Giro.botes} ? .25 : f == ${Giro.botica} ? .17 : .11 + .12 * az;
      vec2 g = m / vec2(W, H), i = floor(g), c = vec2((fract(g.x) - .5) * W, fract(g.y) * H); float h = hashPiedra(i + semilla * 53.), grupo = hashPiedra(vec2(floor(i.x / 4.), i.y + semilla * 91.));
      vec3 tabla = clara ? vec3(.66, .65, .62) : f == ${Giro.pan} || f == ${Giro.barro} ? vec3(.4, .25, .13) : vec3(.42, .38, .33);
      k = tabla * (clara ? .62 : .24);
      if (f == ${Giro.botica}) { vec3 t = tinteVivo(grupo); k = mix(k, mix(vec3(.72), t, step(.55, h) * .6), cuadro(c - vec2(0., .1), vec2(.07, .07 + .05 * grupo), px)); k = mix(k, t, cuadro(c - vec2(0., .09), vec2(.07, .022), px)); }
      else if (f == ${Giro.libros}) k = mix(k, mix(tinteVivo(hashPiedra(vec2(floor(i.x / 3.), i.y + semilla * 17.))), tinteCosa(h), .35), step(c.y, .17 + .1 * h) * step(abs(c.x), .031) * step(.1, grupo));
      else if (f == ${Giro.pan}) { k = mix(k, grupo < .35 ? vec3(.6, .32, .09) : grupo < .6 ? vec3(.4, .17, .05) : grupo < .8 ? vec3(.74, .55, .3) : vec3(.66, .34, .3), ovalo(c - vec2(0., .12), vec2(.083, .06), px)); k = mix(k, vec3(.5, .33, .18), step(c.y, .07)); }
      else if (f == ${Giro.zapatos}) {
        vec3 t = grupo < .35 ? vec3(.035) : grupo < .6 ? vec3(.2, .09, .04) : grupo < .8 ? tinteVivo(h) : vec3(.7);
        if (i.y < 1.) k = mix(vec3(.1), mix(tinteCosa(grupo), vec3(.5), .3), cuadro(vec2(c.x, fract(c.y / .115) * .115 - .057), vec2(.155, .052), px));
        else k = mix(k, t, max(max(ovalo(c - vec2(.035, .06), vec2(.11, .05), px), cuadro(c - vec2(-.06, .085), vec2(.045, .065), px)) * step(.035, c.y), cuadro(c - vec2(0., .035), vec2(.12, .014), px)));
      } else if (f == ${Giro.barro}) {
        vec3 t = h < .35 ? vec3(.4, .15, .07) : h < .55 ? vec3(.05, .2, .1) : h < .7 ? vec3(.5, .22, .09) : h < .85 ? vec3(.06, .11, .3) : vec3(.62, .57, .47); float gordo = .07 + .08 * grupo;
        k = mix(k, t, max(ovalo(c - vec2(0., .15), vec2(gordo, .13), px), cuadro(c - vec2(0., .25), vec2(gordo * .45, .09), px))); k = mix(k, mix(t, vec3(.7, .6, .4), .5), ovalo(c - vec2(0., .15), vec2(gordo, .13), px) * step(abs(c.y - .16), .018));
      } else if (f == ${Giro.botes}) { float cubre = cuadro(c - vec2(0., .13), vec2(.1, .13), px); k = mix(k, vec3(.5, .51, .52) * (1.1 - 30. * c.x * c.x), cubre); k = mix(k, tinteVivo(grupo), cubre * step(abs(c.y - .12), .075)); }
      else {
        // Abarrotes: cajas y botellas por marca inventada; un refrigerador en algunos tramos
        float alto = .17 + .18 * grupo, cuello = grupo < .5 ? .5 * max(0., abs(c.x) / W - .16) : 0.;
        vec3 t = mix(tinteVivo(hashPiedra(vec2(floor(i.x / 4.) + 5., i.y * 3. + semilla * 9.))), tinteCosa(grupo), .3);
        k = mix(k, t * (.75 + .5 * step(.4 * alto, c.y) * step(c.y, .8 * alto)), step(c.y, alto - cuello) * step(abs(c.x), W * .44));
        float x = m.x / 1.3; if (hashPiedra(vec2(floor(x), semilla * 5.)) < .34) {
          vec2 r = vec2((fract(x) - .5) * 1.3, m.y); k = mix(k * 1.4 + vec3(.1, .13, .15), vec3(.62), step(.52, abs(r.x))); if (r.y > 1.85) k = tinta; if (r.y < .16 || abs(r.x) > .6) k = vec3(.1); H = 9.;
        }
      }
      k = mix(k, tabla, step(H - .03, c.y));
    } else if (f == ${Giro.abarrotes} || f == ${Giro.botica} || f == ${Giro.botes}) k = mix(k, tinta * .8, step(abs(m.y - 2.3), .1));
    // De lejos se junta todo
    return mix(k, mix(pared, tinta, .2) * .6, smoothstep(.07, .22, px));
  }
  /** Mostrador: \`m.x\` desde su centro y \`m.y\` desde el piso. En w va cuánto tapa. */
  vec4 mostrador(int f, vec2 m, float largo, float semilla, float px) {
    float az = fract(semilla * 23.3), cabe = step(abs(m.x), largo); vec3 tinta = tinteVivo(fract(semilla * 31.1)), k;
    if (f == ${Giro.fruta} || f == ${Giro.flores}) return vec4(surtido(f, m, vec3(.3), semilla + .37, px), cabe * step(m.y, .98));
    if (m.y > 1.) {
      // Caja, frascos o básculas encima
      vec2 c = vec2((fract(m.x / .5) - .5) * .5, m.y - 1.); float h = hashPiedra(vec2(floor(m.x / .5), semilla * 47.)), alto = .05 + .09 * h * h;
      return vec4(h < .65 ? vec3(.07) : mix(tinteVivo(fract(h * 9.)), vec3(.4), .3), step(.4, h) * cabe * cuadro(c - vec2(0., alto), vec2(.05 + .08 * fract(h * 5.), alto), px));
    }
    if (f == ${Giro.cocina} || f == ${Giro.tortilla}) {
      // De azulejo, con bancos al frente
      k = azulejo(m, .72, vec3(.62, .62, .6), tinta, px); vec2 c = vec2((fract(m.x / .62) - .5) * .62, m.y);
      if (f == ${Giro.cocina}) k = mix(k, az < .5 ? vec3(.32, .05, .04) : vec3(.05), max(cuadro(c - vec2(0., .62), vec2(.16, .035), px), max(cuadro(c - vec2(0., .3), vec2(.022, .3), px), cuadro(c - vec2(0., .03), vec2(.13, .02), px))));
    } else if (f == ${Giro.carne} || f == ${Giro.pan} || f == ${Giro.botica} || f == ${Giro.espejos} || f == ${Giro.abarrotes} && az < .5) {
      // Vitrina alumbrada
      vec2 c = vec2((fract(m.x / .28) - .5) * .28, fract((m.y - .36) / .27) * .27); float h = hashPiedra(vec2(floor(m.x / .28), floor((m.y - .36) / .27) + semilla * 37.));
      vec3 cosa = f == ${Giro.carne} ? mix(vec3(.45, .05, .04), vec3(.64, .34, .28), step(.6, h)) : f == ${Giro.pan} ? mix(vec3(.62, .34, .1), vec3(.7, .42, .38), step(.7, h)) : mix(tinteVivo(h), tinteCosa(fract(h * 7.)), .45);
      k = m.y < .36 ? mix(tinta, vec3(.25), .35) * .7 : mix(vec3(.5, .52, .51), cosa, f == ${Giro.carne} || f == ${Giro.pan} ? ovalo(c - vec2(0., .075), vec2(.125, .055), px) : cuadro(c - vec2(0., .05 + .05 * h), vec2(.06 + .06 * fract(h * 3.), .025 + .05 * h), px)); k = mix(k, vec3(.35), step(c.y, .025) * step(.36, m.y));
    } else {
      // Tableros de madera o lámina pintada
      vec2 c = vec2((fract(m.x / .7) - .5) * .7, m.y - .5); vec3 base = az < .45 ? vec3(.34, .2, .1) : az < .7 ? vec3(.55, .53, .48) : mix(tinta, vec3(.3), .35);
      k = base * (.7 + .3 * cuadro(c, vec2(.3, .33), px)); k = mix(k, base * .5, cuadro(c, vec2(.3, .33), px) - cuadro(c, vec2(.275, .305), px));
    }
    return vec4(mix(m.y > .94 ? vec3(.55, .52, .46) : k, vec3(.05), step(m.y, .07)), cabe);
  }
  /** Cortina metálica: color en xyz y, en w, la inclinación de su lámina. */
  vec4 cortina(vec2 q, float suerte, float px) {
    float f = fract(q.y / .1), cerca = 1. - smoothstep(.02, .07, px);
    vec3 k = suerte < .62 ? vec3(.43, .44, .44) : mix(tinteVivo(fract(suerte * 13.)), vec3(.4), .45);
    k *= (1. - .45 * cerca * smoothstep(.68, 1., f)) * (1. - .3 * (1. - smoothstep(0., .6, q.y)) * hashPiedra(floor(q * vec2(5., 2.))));
    // Zoclo con jaladera y, a los lados, las guías
    k = mix(k, k * .45, clamp((.02 - abs(q.y - .16)) / px + .5, 0., 1.)); k = mix(k, vec3(.12), cuadro(q - vec2(0., .1), vec2(.13, .025), px));
    return vec4(k, cos(f * 6.2832) * .5 * cerca);
  }
  /** Reflejo de noche en un vidrio, por su rayo en el marco de la ventana: arriba el cielo y abajo la acera de enfrente, alumbrada y con alguna ventana prendida. */
  vec3 reflejoNoche(vec3 rayo, float azotea, float semilla) {
    vec2 r = rayo.xy / max(rayo.z, .1), v = vec2(r.x * 2.6 + semilla * 90., r.y * 3.2 + .3), c = abs(fract(v) - .5);
    vec3 acera = vec3(.3, .19, .11) * mix(1., .35, smoothstep(-.3, 1.2, r.y)) + vec3(.75, .5, .24) * step(.72, hashPiedra(floor(v))) * step(c.x, .2) * step(c.y, .27);
    return mix(acera, vec3(.075, .085, .16), smoothstep(azotea - .04, azotea + .05, rayo.y)) * (.13 + .87 * pow(1. - clamp(rayo.z, 0., 1.), 5.));
  }
`

/** Interior falso que comparten los vanos y los muros de vidrio: a dónde llega la vista dentro de una caja y qué hay ahí.
 * Usos: 0 oficina, 1 habitación, 2 tienda, 3 vestíbulo, 4 corredor de cantera. `q` es el punto del vidrio, `s` lo que se corre la vista por metro
 * hacia adentro y `caja` los costados, el piso y el techo. */
export const INTERIOR = SURTIDO + /* glsl */`
  const int VENDEN[10] = int[10](${[Giro.libros, Giro.barro, Giro.ropa, Giro.pan, Giro.telas, Giro.botica, Giro.cocina, Giro.zapatos, Giro.abarrotes, Giro.espejos].join()});
  void miraCuarto(int uso, vec2 q, vec2 s, vec4 caja, float fondo, float semilla, float px, out vec3 color, out vec3 luz) {
    vec2 w = vec2(abs(s.x) < .001 ? .001 : s.x, abs(s.y) < .001 ? .001 : s.y);
    vec2 t = vec2(((w.x > 0. ? caja.y : caja.x) - q.x) / w.x, ((w.y > 0. ? caja.w : caja.z) - q.y) / w.y);
    float z = max(0., min(fondo, min(t.x, t.y))), a = fract(semilla * 7.31), b = fract(semilla * 13.7), c = fract(semilla * 29.3), pf = px * (1. + .15 * z), nitido = 1. - smoothstep(.04, .2, pf), tubo = 0.;
    int cara = z >= fondo ? 0 : t.x < t.y ? 1 : w.y > 0. ? 2 : 3;
    int vende = VENDEN[int(fract(semilla * 41.3) * 10.)];
    vec2 mide = caja.yw - caja.xz;
    vec3 f = vec3(q + s * z - caja.xz, z), alb, pared = uso == 1 ? mix(vec3(.6, .53, .43), vec3(.47, .52, .5), step(.6, a)) : uso == 4 ? mix(vec3(.6, .47, .38), vec3(.66, .6, .5), step(.5, a)) : vec3(.62, .61, .58);
    if (cara == 3) {
      // Alfombra, duela, mosaico o barro
      vec2 g = abs(fract(f.xz / (uso == 4 ? .3 : .6) + .5) - .5);
      alb = (uso == 0 ? mix(vec3(.16, .18, .21), vec3(.3, .27, .23), step(.6, b)) : uso == 1 ? vec3(.3, .19, .11) : uso == 4 ? vec3(.4, .24, .17) : vec3(.5, .48, .44)) * (1. - .25 * nitido * (1. - smoothstep(0., .03, min(g.x, g.y))));
    } else if (cara == 2) {
      if (uso == 4) alb = mix(vec3(.5, .44, .36), vec3(.2, .13, .08), step(.62, fract(f.x / .7)) * nitido + .38 * (1. - nitido));
      else if (uso == 1) { alb = vec3(.62); tubo = step(length(f.xz - vec2(mide.x * .5, 1.8)), .16); }
      else {
        // Plafón de 61 cm con luminarias empotradas; las tiendas llevan rieles
        vec2 g = f.xz / .61, o = abs(fract(g + .5) - .5), m = mod(floor(g), vec2(uso == 3 ? 5. : 4., 3.));
        alb = vec3(.62) * (1. - .3 * nitido * (1. - smoothstep(.01, .04, min(o.x, o.y))));
        tubo = uso == 2 ? step(abs(fract(f.x / 2.1) - .5), .03) : m.y == 1. && m.x < 2. ? 1. : 0.;
      }
    } else {
      vec2 m = vec2(cara == 0 ? f.x : f.z, f.y);
      alb = pared;
      if (uso == 2) {
        alb = surtido(vende, m, mix(vec3(.64, .62, .57), tinteVivo(c), .15), semilla + float(cara) * .31, pf);
      } else if (cara == 0) {
        float p = abs(m.x - mide.x * (.25 + .5 * b)), puerta = step(p, .48) * step(m.y, 2.1);
        if (uso == 0) alb = mix(mix(pared, a < .33 ? vec3(.2, .29, .36) : a < .6 ? vec3(.4, .27, .17) : pared, .7), vec3(.22, .15, .1), puerta);
        else if (uso == 1) alb *= 1. - .6 * step(p, .5) * step(abs(m.y - 1.65), .33);
        else if (uso == 3) { float e = abs(fract(m.x / 2.4) - .5) * 2.4; alb = mix(mix(vec3(.42, .3, .2), vec3(.55, .53, .5), step(.5, a)) * (1. - .2 * nitido * step(1.17, e)), vec3(.3, .31, .32) * (1. - .7 * step(e, .012 + pf)), step(e, .55) * step(m.y, 2.15)); }
        else { float e = abs(fract(m.x / 3.1 + b) - .5) * 3.1; alb = mix(alb * (.9 + .1 * step(.03, fract(m.y / .46))), vec3(.17, .1, .06) * (1. - .5 * step(e, .015 + pf)), step(e, .62) * step(m.y, 2.5)); if (e > .62 && e < .8 && m.y < 2.68 || e < .8 && m.y > 2.5 && m.y < 2.68) alb = vec3(.55, .43, .35); }
      } else if (uso == 0) alb = mix(alb, vec3(.34, .36, .37), step(m.y, 1.05) * step(1., m.x) * step(.5, c));
    }
    // Un mueble corta la vista antes que el fondo: escritorios con pantallas, cama, mostrador
    float zm = uso == 1 ? 1.6 : 1.2 + 1.6 * c; vec2 m = q + s * zm - caja.xz;
    if (uso == 2) {
      vec4 mesa = zm < z && m.y > 0. ? mostrador(vende, m - vec2(mide.x * .5, 0.), mide.x * .3, semilla, pf) : vec4(0.);
      if (mesa.w > .5) { z = zm; tubo = 0.; f = vec3(m, zm); alb = mesa.rgb; }
    } else if (uso != 4 && zm < z && m.y > 0.) {
      float e = m.x / (uso == 0 ? 1.5 : 2.3) + a, k = hashPiedra(vec2(floor(e), semilla * 77.)), x = fract(e) - .5, alto = uso == 0 ? (abs(x) < .17 ? 1.15 : .74) : uso == 1 ? .62 : 1.;
      if (m.y < alto && k > .3 && abs(x) < .42 && m.x > 0. && m.x < mide.x) {
        z = zm; tubo = 0.; f = vec3(m, zm);
        alb = uso == 0 ? (m.y > .8 ? vec3(.03) : m.y > .7 ? vec3(.5, .45, .38) : vec3(.1, .1, .11)) : uso == 1 ? mix(vec3(.24, .15, .1), vec3(.6, .58, .55), step(.3, m.y)) : m.y > .93 ? vec3(.5, .47, .42) : vec3(.3, .2, .13);
      }
    }
    vec3 tono = uso == 1 ? vec3(1.25, .9, .55) : uso == 4 ? vec3(1.3, .86, .46) : uso == 2 ? (a < .6 ? vec3(1.15, 1.02, .82) : vec3(.95, 1.05, 1.12)) : c < .55 ? vec3(.98, 1.05, 1.05) : vec3(1.2, 1., .74);
    vec2 cerca = vec2(mide.y - f.y, f.z - 1.9);
    luz = alb * tono * (.3 + 1.1 / (1. + .35 * dot(cerca, cerca))) + tubo * tono * 2.;
    // De día las tiendas, los vestíbulos y media oficina también tienen la luz prendida
    color = alb * .46 / (1. + .16 * z * z) + (uso == 1 || uso == 4 || uso == 0 && b < .5 ? vec3(0.) : alb * (uso == 2 ? .28 : .16) + tubo * .8);
  }
`

const FUNCIONES = INTERIOR + /* glsl */`
  int claroTipo; vec2 claroLado; float claroAzar; bool claroArco;
  struct Vano { vec3 color, normal, luz; float rugosidad, metal, visto, espejo, sol, f0; bool vidrio; };
  /** Metros que faltan para la orilla del vano; negativo afuera. */
  float dentroClaro(vec2 p) {
    vec2 r = claroLado * .5;
    if (claroTipo == 2) return (1. - length((p - vec2(0., r.y)) / r)) * min(r.x, r.y);
    float techo = claroLado.y - r.x;
    if (claroArco && p.y > techo) return r.x - length(p - vec2(0., techo));
    return min(r.x - abs(p.x), min(p.y, claroArco ? 99. : claroLado.y - p.y));
  }
  /** Suma un palo a k: x es cuánto cubre el pixel, yz el bisel de sus cantos. */
  void palo(inout vec3 k, float d, float medio, float px, vec2 eje) {
    float c = clamp((medio - abs(d)) / px + .5, 0., 1.) * min(1., 2. * medio / px);
    if (c > k.x) k = vec3(c, eje * sign(d) * smoothstep(.4 * medio, medio, abs(d)) * .7);
  }
  /** Tablero resaltado dentro de una celda: bisel en xy y hondura de la ranura en z. */
  vec3 tablero(vec2 c, vec2 medio, float px) {
    vec2 e = medio - abs(c);
    float d = min(e.x, e.y);
    vec2 eje = e.x < e.y ? vec2(sign(c.x), 0.) : vec2(0., sign(c.y));
    float nitido = 1. - smoothstep(.02, .09, px);
    return vec3(eje * (smoothstep(.055, .07, d) - smoothstep(.12, .15, d)) * .55, (smoothstep(.04, .058, d) - smoothstep(.058, .085, d))) * nitido;
  }
  Vano leeVano(vec3 madera, vec3 tonoPiedra, vec3 T, vec3 N, float px, vec2 gx, vec2 gy) {
    float clave = vVano;
    claroTipo = int(mod(clave, 16.)); clave = floor(clave / 16.);
    claroAzar = mod(clave, 16.) / 16.; clave = floor(clave / 16.);
    claroLado = vec2(mod(clave, 256.) / 50., floor(clave / 256.) / 25.);
    claroArco = claroTipo == 1 || claroTipo == 4 || claroTipo == 6 || claroTipo == 7 || claroTipo == 12;
    bool moderno = claroTipo == 8;
    // Madera vieja: menos roja que el color pedido
    if (!moderno) madera = mix(madera, dot(madera, vec3(.35, .5, .15)) * vec3(1.32, 1., .74), .5);
    bool vitral = claroTipo == 2 || claroTipo == 5 || claroTipo == 6;
    float hondo = moderno ? .16 : claroTipo == 0 ? .3 : claroTipo == 3 ? .4 : vitral ? .5 : .42;
    vec2 p = vTalla.xy, r = claroLado * .5;
    // Lo que se corre la vista por cada metro hacia adentro
    vec3 V = vMetro - cameraPosition;
    float entra = max(-dot(V, N), .001);
    vec2 s = vec2(dot(V, T), V.y) / entra;
    s /= max(1., length(s) / 9.);
    vec3 sol = vec3(0., 0., -1.);
    #if NUM_DIR_LIGHTS > 0
      vec3 haciaSol = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
      sol = vec3(dot(haciaSol, T), haciaSol.y, dot(haciaSol, N));
    #endif
    Vano v = Vano(vec3(0.), vec3(0., 0., 1.), vec3(0.), .9, 0., 1., 0., 1., .04, false);
    vec2 q = p + s * hondo;
    float z = hondo, orilla = dentroClaro(q);
    vec3 derrame = vec3(.6, .5, .42) * tonoPiedra;
    if (orilla <= 0.) {
      // El derrame: se busca dónde topa la vista con el canto del muro
      float a = 0., b = 1.;
      for (int i = 0; i < 9; i++) { float m = (a + b) * .5; if (dentroClaro(p + s * hondo * m) > 0.) a = m; else b = m; }
      z = hondo * a; q = p + s * z;
      const float e = .01;
      v.normal = vec3(normalize(vec2(dentroClaro(q + vec2(e, 0.)) - dentroClaro(q - vec2(e, 0.)), dentroClaro(q + vec2(0., e)) - dentroClaro(q - vec2(0., e))) + 1e-5), 0.);
      float fila = q.y / .46, junta = smoothstep(0., .02 + px / .46, abs(fract(fila + .5) - .5));
      v.color = moderno ? vec3(.66, .64, .6) : derrame * (.8 + .2 * junta) * (.9 + .2 * hashPiedra(vec2(floor(fila), claroAzar)));
      // El umbral y el alféizar están gastados; el dintel, a la sombra
      v.visto = mix(.95, .42, a) * (.72 + .28 * v.normal.y);
      v.luz = vec3(.55 * (1. - .6 * a));
    } else {
      float sombra = smoothstep(0., hondo * 1.3, orilla) * mix(1., .75, q.y / claroLado.y);
      v.visto = .4 + .45 * sombra;
      vec2 uv = gx * 3., uw = gy * 3.;
      float fibra = textureGrad(granoUrbano, q.yx * vec2(.11, 3.1) + claroAzar, uv.yx * vec2(.037, 1.), uw.yx * vec2(.037, 1.)).g;
      vec3 palos = vec3(0.);
      bool cerrada = false;
      vec2 celda = vec2(0.), tinte = vec2(0.);
      if (claroTipo == 3 || claroTipo == 4 || claroTipo == 7) {
        // Puerta labrada en Blender: normal, altura y hueco salen de la capa 7
        vec2 u = q / claroLado + vec2(.5, 0.), g0 = gx / claroLado, g1 = gy / claroLado;
        vec2 n = textureGrad(tallas, vec3(u, 7.), g0, g1).ra * 2. - 1., k = textureGrad(tallasLuz, vec3(u, 7.), g0, g1).ra;
        if (claroTipo == 7 && q.y < claroLado.y - r.x * 1.1) {
          // Tableros lisos con rombos claros embutidos, dos por hilada
          float h = (claroLado.y - r.x * 1.1) / 4.;
          vec2 c = vec2(abs(q.x) - r.x * .5, mod(q.y, h) - h * .5) / vec2(r.x * .42, h * .42);
          float d = abs(c.x) + abs(c.y), e = px / (h * .42);
          float claro = (1. - smoothstep(1. - e, 1. + e, d)) * smoothstep(.66 - e, .66 + e, d) + 1. - smoothstep(.36 - e, .36 + e, d);
          vec3 t = tablero(c * vec2(r.x, h) * .42, vec2(r.x, h) * .5, px);
          madera = mix(madera, vec3(.62, .55, .44), claro);
          n = t.xy * vec2(sign(q.x), 1.); k = vec2(.6, .8 - .5 * t.z);
        }
        // Lluvia y manos gastan el barniz abajo
        float gasto = (1. - smoothstep(.1, 1.7, q.y)) * (.35 + .65 * fibra);
        madera = madera * .85 + vec3(.04, .023, .013); v.visto = mix(v.visto, 1., .4);
        vec3 c = madera * (.8 + .9 * fibra) * mix(vec3(.24, .22, .21), vec3(1.), smoothstep(.12, .78, k.y)) * (.72 + .45 * k.x);
        v.color = mix(c, vec3(dot(c, vec3(.4, .45, .15))) * vec3(1.45, 1.28, 1.08), gasto * .5) * (1. - .75 * (1. - smoothstep(.004, .012 + px, abs(q.x))));
        v.color *= .55 + .45 * smoothstep(0., .07, orilla);
        v.normal = normalize(vec3(n * 1.1, sqrt(max(.04, 1. - dot(n, n)))));
        v.rugosidad = .5 + .3 * gasto; v.luz = vec3(.5);
      } else if (claroTipo > 7) {
        bool paso = claroTipo > 10, abierto = paso || claroTipo == 9;
        float alto = claroLado.y, suerte = hashPiedra(vec2(claroAzar * 16. + 1.3, claroLado.x * 7.)), corre = (suerte - .5) * 1.6, medio = r.x + (paso ? 1.5 : 1.);
        // «emissive» crece al oscurecer: a esa hora el local que apagó baja la cortina
        float cierra = emissive.r, prende = step(mix(.15, .35, smoothstep(.3, .6, cierra)), fract(suerte * 17.3));
        bool echada = !moderno && !paso && prende < .5 && cierra > .25 + .3 * suerte;
        vec3 adentro, luz;
        int uso = paso ? 4 : moderno ? (claroAzar < .5 ? 0 : 1) : 2;
        miraCuarto(uso, q, s, vec4(corre - medio, corre + medio, alto > 2.1 ? 0. : -.9, alto + (moderno ? .35 : .5)), paso ? 3.4 : moderno ? 4.2 : 6.5, suerte, px, adentro, luz);
        if (paso) adentro *= 1.35;
        luz *= moderno ? step(.55, fract(suerte * 17.3)) : max(prende, paso ? .4 : 0.);
        if (moderno) {
          // Persiana bajada a medias o cortina
          float cae = q.y - alto * (1. - .75 * step(.35, fract(suerte * 7.9)) * fract(suerte * 23.7)), tapa = clamp(cae / px + .5, 0., 1.);
          float lama = mix(.8, .55 + .45 * smoothstep(0., .6, abs(fract(q.y / .05) - .5) * 2.), 1. - smoothstep(.01, .04, px));
          adentro = mix(adentro, vec3(.5, .49, .45) * lama, tapa); luz = mix(luz, luz * .3 + vec3(.2, .17, .12) * lama * step(.01, luz.g), tapa);
        }
        if (!abierto) {
          float hojas = max(moderno ? 1. : 2., floor(claroLado.x / (moderno ? .85 : 1.3) + .5)), w = claroLado.x / hojas, x = mod(q.x + r.x, w) - w * .5;
          palo(palos, orilla, moderno ? .035 : .05, px, vec2(0.));
          palo(palos, w * .5 - abs(x), moderno ? .02 : .028, px, vec2(-sign(x), 0.));
          if (alto > 2.7) palo(palos, q.y - 2.25, .03, px, vec2(0., 1.));
          if (!moderno) palo(palos, q.y - .1, .1, px, vec2(0., 1.));
        }
        float cubre = palos.x;
        vec3 marco = moderno ? madera : vec3(.05, .042, .036);
        v.vidrio = cubre < .5;
        v.normal = normalize(vec3(cubre < .5 ? vec2(0.) : palos.yz, 1.));
        v.color = mix(adentro, marco, cubre); v.luz = mix(luz, .25 * marco, cubre);
        v.rugosidad = abierto ? .95 : mix(.06, .45, cubre); v.f0 = abierto ? .0 : mix(.1, .04, cubre);
        vec3 rayo = reflect(normalize(vec3(s, -1.)), v.normal);
        v.espejo = abierto ? .001 : mix(mix(.5, 1., smoothstep(.18, .26, rayo.y)) * (.45 + .55 * sombra), v.visto * v.visto, cubre);
        // Apagado, el vidrio deja ver lo que alcanza la luz de la calle y refleja la acera de enfrente
        if (v.vidrio) v.luz += adentro * .22 + (abierto ? vec3(0.) : reflejoNoche(rayo, .22, suerte) * sombra);
        if (echada) {
          vec4 k = cortina(q, fract(suerte * 29.), px);
          v.color = k.rgb; v.luz = k.rgb * .75; v.normal = normalize(vec3(0., k.w, 1.)); v.rugosidad = .45; v.f0 = .12; v.vidrio = false; v.espejo = v.visto * v.visto;
        }
      } else {
        float alto = claroLado.y, techo = claroArco ? alto - r.x : alto, i = 0., j = 0.;
        vec3 plomo = vec3(0.);
        if (vitral) {
          // Emplomado: cenefa angosta y rombos chicos, con varillas de hierro que lo sostienen
          vec2 c = q - vec2(0., r.y);
          palo(plomo, orilla - .19, .009, px, vec2(0.));
          if (claroTipo == 2) {
            vec2 u = c / r; float l = length(u), a = atan(u.x, u.y) / 6.28318 * 12., m = min(r.x, r.y);
            palo(plomo, (fract(a) - .5 - .5 * sign(fract(a) - .5)) * 6.28318 / 12. * l * m, l > .34 ? .009 : 0., px, vec2(0.));
            palo(plomo, (l - .34) * m, .011, px, vec2(0.));
            palo(palos, c.x, .014, px, vec2(1., 0.)); palo(palos, c.y, .014, px, vec2(0., 1.));
            celda = vec2(floor(a), l > .34 ? 1. : 0.);
          } else {
            vec2 u = vec2(q.x / .24 + q.y / .34, q.x / .24 - q.y / .34), f = abs(fract(u + .5) - .5);
            if (orilla > .19) palo(plomo, min(f.x, f.y) * .196, .007, px, vec2(0.));
            celda = floor(u);
            for (int k = 1; k < 4; k++) palo(palos, q.y - alto * float(k) / 4., .014, px, vec2(0., 1.));
            palo(palos, q.x, .014, px, vec2(1., 0.));
          }
          if (orilla < .19) { celda = vec2(floor(claroTipo == 2 ? atan(c.x, c.y) * 5. : (abs(q.x) > r.x - .19 ? q.y : q.x) / .3), 40.); }
          palo(palos, orilla, .05, px, vec2(0.));
        } else {
          // Dos hojas con bastidor, travesaños, tablero bajo en las altas y montante arriba
          float zoclo = alto > 2.3 ? .62 : 0., montante = !claroArco && alto > 2.3 ? techo - .52 : techo, x = abs(q.x);
          cerrada = claroAzar < .1;
          float filas = max(2., floor((montante - zoclo) / .5 + .5)), paso = (montante - zoclo) / filas, col = r.x > .85 ? 2. : 1., ancho = r.x / col;
          palo(palos, orilla, .075, px, vec2(0.));
          if (q.y < montante || cerrada) palo(palos, q.x, .055, px, vec2(1., 0.));
          if (q.y < montante) {
            i = clamp(floor(x / ancho), 0., col - 1.); j = clamp(floor((q.y - zoclo) / paso), -1., filas - 1.);
            if (col > 1.) palo(palos, x - ancho, .02, px, vec2(sign(q.x), 0.));
            if (q.y > zoclo + paso * .5) palo(palos, (fract((q.y - zoclo) / paso + .5) - .5) * paso, .016, px, vec2(0., 1.));
          } else { i = 7.; j = floor(q.x / ancho); if (!claroArco) palo(palos, (fract(q.x / ancho + .5) - .5) * ancho, .018, px, vec2(1., 0.)); }
          palo(palos, q.y - montante, .05, px, vec2(0., 1.));
          if (zoclo > 0.) palo(palos, q.y - zoclo, .05, px, vec2(0., 1.));
          if (claroArco && q.y > techo) {
            vec2 c = q - vec2(0., techo); float a = atan(c.x, c.y) / .7854, l = length(c);
            palo(palos, (fract(a + .5) - .5) * .7854 * l, l > r.x * .38 ? .016 : 0., px, vec2(1., 0.));
            palo(palos, l - r.x * .38, .022, px, normalize(c + 1e-4));
            i = floor(a + .5) + 9.;
          }
          celda = vec2(i * sign(q.x), j);
          if (q.y < zoclo || (cerrada && q.y < montante)) {
            // Tableros macizos: los de abajo siempre, y toda la hoja donde los postigos están cerrados
            float h0 = q.y < zoclo ? 0. : zoclo, h1 = q.y < zoclo ? zoclo : montante, n = q.y < zoclo ? 1. : max(1., floor((h1 - h0) / .8 + .5)), h = (h1 - h0) / n;
            vec3 t = tablero(vec2(x - r.x * .5, mod(q.y - h0, h) - h * .5), vec2(r.x * .5, h * .5), px);
            if (palos.x < .5) palos = vec3(1., t.x * sign(q.x), t.y);
            v.visto *= 1. - .5 * t.z;
          }
        }
        // Vidrio: refleja el cielo y deja ver un poco del cuarto
        vec2 tiembla = vec2(hashPiedra(celda + claroAzar * 31.), hashPiedra(celda + 7.7 + claroAzar * 13.)) - .5;
        vec3 adentro;
        float luzDentro = step(vitral ? (claroLado.x > 1.4 ? 0. : .35) : .64, hashPiedra(vec2(claroAzar * 16. + 2.3, floor(claroLado.x * 7.))));
        if (vitral) {
          float k = hashPiedra(celda + 3.1);
          vec3 t = mix(vec3(.34, .36, .3), vec3(.42, .36, .22), hashPiedra(celda + 9.4));
          t = k > .94 ? vec3(.16, .24, .4) : k > .85 ? vec3(.5, .3, .1) : t * (.75 + .5 * k);
          if (celda.y == 40.) t = mod(celda.x, 2.) > .5 ? vec3(.36, .07, .04) : vec3(.08, .17, .34);
          adentro = t * .3;
          v.luz = t * mix(1., .5, length((q - vec2(0., r.y)) / claroLado)) * 1.5 * luzDentro;
          tiembla *= .09;
        } else {
          vec3 cuarto = vec3(r.x + 1.3, alto + .7, 3.6);
          float piso = alto > 2.3 ? 0. : -.9;
          vec2 tope = vec2((sign(s.x) * cuarto.x - q.x) / (abs(s.x) < .001 ? s.x < 0. ? -.001 : .001 : s.x), ((s.y > 0. ? cuarto.y : piso) - q.y) / (abs(s.y) < .001 ? s.y > 0. ? .001 : -.001 : s.y));
          float t = min(cuarto.z, min(tope.x, tope.y));
          vec3 f = vec3(q + s * t, t);
          vec3 pared = mix(vec3(.52, .44, .33), vec3(.4, .45, .42), step(.5, claroAzar));
          vec3 alb = t == tope.y ? (s.y > 0. ? pared * .7 * (.55 + .45 * step(.25, fract(f.z * 1.7))) : vec3(.2, .11, .07)) : pared;
          // Al fondo, una puerta oscura o un cuadro
          if (t == cuarto.z) alb *= mix(1., .3, step(abs(f.x - (claroAzar - .5) * 2.), .5) * step(f.y, 2.1 + piso) * step(claroAzar < .5 ? -9. : piso + 1.2, f.y));
          adentro = alb * .42 / (1. + .45 * t * t);
          // De noche, una lámpara colgada a medio cuarto
          vec3 foco = f - vec3((claroAzar - .5) * 1.4, alto * .86, 1.7);
          v.luz = alb * vec3(1.25, 1.05, .85) * luzDentro * (.3 + 2.4 / (1. + 1.6 * dot(foco, foco)));
          // Cortinas de manta recogidas a los lados
          float abre = r.x * (.2 + .7 * fract(claroAzar * 5.3)) * (1. + .25 * q.y / alto), tela = claroAzar > .3 ? clamp((abs(q.x) - abre) / max(px, .01) + .5, 0., 1.) : 0.;
          float pliegue = .7 + .3 * sin(q.x * 75. + 2. * sin(q.y * 1.3)) * (1. - smoothstep(.01, .05, px));
          adentro = mix(adentro, vec3(.62, .58, .5) * pliegue, tela);
          v.luz = mix(v.luz, vec3(.55, .42, .27) * pliegue * luzDentro * (.6 + .5 * q.y / alto), tela);
          tiembla *= .03;
        }
        // La carpintería tapa el sol y ensucia las orillas del vidrio
        float cubre = max(palos.x, plomo.x);
        vec3 marco = plomo.x > palos.x ? vec3(.05) : vitral ? vec3(.045, .04, .038) : madera * (.9 + .9 * fibra);
        v.vidrio = cubre < .5;
        v.normal = normalize(vec3(cubre < .5 ? tiembla : palos.yz, 1.));
        v.color = mix(adentro, marco, cubre);
        v.luz = mix(v.luz, vec3(.45) * marco, cubre);
        v.rugosidad = mix(vitral ? .16 : .06, .6, cubre);
        v.f0 = mix(vitral ? .1 : .17, .04, cubre);
        // Lo que refleja un vidrio de calle es cielo arriba y la acera de enfrente abajo
        vec3 rayo = reflect(normalize(vec3(s, -1.)), v.normal);
        float azotea = .2 + .07 * sin(rayo.x / max(rayo.z, .1) * 9. + claroAzar * 20.);
        v.espejo = mix(mix(.5, 1., smoothstep(azotea - .02, azotea + .04, rayo.y)) * (.45 + .55 * sombra), v.visto * v.visto, cubre);
        if (v.vidrio) v.luz += adentro * .3 + reflejoNoche(rayo, azotea, claroAzar) * (.35 + .65 * sombra);
      }
      if (claroTipo == 3 || claroTipo == 4 || claroTipo == 7) v.luz *= v.color;
    }
    if (orilla <= 0.) v.luz *= v.color;
    if (!v.vidrio && v.espejo == 0.) v.espejo = v.visto * v.visto;
    v.sol = sol.z > .01 ? smoothstep(-.012, .012, dentroClaro(q + sol.xy / sol.z * z)) : 0.;
    return v;
  }
`

/** Añade los vanos al material de cantera, después de sus propios cambios. */
export function conVanos(s: THREE.WebGLProgramParametersWithUniforms) {
  s.vertexShader = s.vertexShader.replace('varying vec3 vTalla;', 'varying vec3 vTalla; flat varying highp float vVano;').replace('vTalla = talla;', 'vTalla = talla; vVano = -talla.z - 3.;')
  s.fragmentShader = s.fragmentShader.replace('varying vec3 vTalla;', 'varying vec3 vTalla; flat varying highp float vVano;')
    .replace('void main() {', FUNCIONES + 'void main() {')
    .replace('#include <roughnessmap_fragment>', '')
    .replace('float roughnessFactor =', `
      bool esVano = vVano > -.5;
      Vano hueco_ = Vano(vec3(0.), vec3(0.), vec3(0.), 0., 0., 0., 0., 1., .04, false);
      vec2 vanoX = dFdx(vTalla.xy), vanoY = dFdy(vTalla.xy);
      vec3 caraVano = normalize(vCara), ejeVano = vec3(caraVano.z, 0., -caraVano.x);
      if (esVano) {
        hueco_ = leeVano(vColor.rgb, mix(vec3(1.), poro.tono, .7), ejeVano, caraVano, max(length(vanoX), length(vanoY)), vanoX, vanoY);
        diffuseColor.rgb = hueco_.color; rugosidad = hueco_.rugosidad; metalico = hueco_.metal; grano = vec2(0.);
        visto = mix(visto, 1., .35) * hueco_.visto;
      }
      float roughnessFactor =`)
    .replace('#include <clearcoat_normal_fragment_begin>', 'if (esVano) normal = normalize(mat3(viewMatrix) * (ejeVano * hueco_.normal.x + vec3(0., hueco_.normal.y, 0.) + caraVano * hueco_.normal.z));')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (esVano) material.specularColor = material.specularColorBlended = vec3(hueco_.f0);')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (esVano) { reflectedLight.directDiffuse *= hueco_.sol * (hueco_.vidrio ? .15 : 1.); reflectedLight.directSpecular *= hueco_.sol; }')
    .replace('reflectedLight.indirectSpecular *= visto * visto;', 'reflectedLight.indirectSpecular *= esVano ? hueco_.espejo : visto * visto;')
    .replace('totalEmissiveRadiance *= diffuseColor.rgb * alcance', 'if (esVano) totalEmissiveRadiance *= hueco_.luz * (hueco_.vidrio ? 1. : alcance); else totalEmissiveRadiance *= diffuseColor.rgb * alcance')
}
