import * as THREE from 'three'
import { PATRON } from './colores'
import { Giro, SURTIDO } from './vanos'

/** Fachadas comunes de toda la ciudad. El muro es un solo paño y el material calcula por pixel, a partir de la semilla del edificio,
 * qué lleva cada vano: ventana, puerta, portón, balcón o local, con su derrame, su vidrio y el cuarto de atrás. No hay dos casas iguales
 * y no cuesta triángulos. De lejos solo queda cuánto tapa cada hueco, y las cajas lejanas usan la misma cuenta. */
const LETREROS = [
  ['ABARROTES', 'FARMACIA', 'LAVANDERÍA', 'ESTÉTICA', 'PAPELERÍA', 'TORTILLERÍA', 'CARNICERÍA', 'FERRETERÍA', 'PANADERÍA', 'FRUTAS Y VERDURAS', 'REFACCIONES', 'TACOS Y TORTAS', 'COPIAS · INTERNET', 'ZAPATERÍA', 'TLAPALERÍA', 'VETERINARIA'],
  ['CAFÉ', 'LIBROS', 'TÉ Y ESPECIAS', 'FLORES', 'HELADOS', 'ARTESANÍAS', 'ÓPTICA', 'DULCES TÍPICOS', 'JOYERÍA', 'RESTAURANTE', 'BOUTIQUE', 'MERCERÍA', 'CHOCOLATE', 'MÚSICA', 'ANTIGÜEDADES', 'TELAS'],
]
/** Lo que hay adentro de cada uno, en el mismo orden. */
const VENDEN = [
  [Giro.abarrotes, Giro.botica, Giro.lavadoras, Giro.espejos, Giro.libros, Giro.tortilla, Giro.carne, Giro.herramienta, Giro.pan, Giro.fruta, Giro.herramienta, Giro.cocina, Giro.pantallas, Giro.zapatos, Giro.botes, Giro.botica],
  [Giro.cocina, Giro.libros, Giro.botes, Giro.flores, Giro.cocina, Giro.barro, Giro.espejos, Giro.pan, Giro.botica, Giro.cocina, Giro.ropa, Giro.telas, Giro.pan, Giro.guitarras, Giro.barro, Giro.telas],
]
/** Letras blancas sobre negro: dos columnas de 16 letreros. Solo se usa un canal. */
export function rotulos(anisotropy: number) {
  const c = document.createElement('canvas'), W = 512, H = 64
  c.width = W * 2; c.height = H * 16
  const g = c.getContext('2d')!
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const letra = [['900', 'Arial Black, Arial, sans-serif'], ['bold', 'Arial Narrow, Arial, sans-serif'], ['italic bold', 'Georgia, serif'], ['bold', 'Verdana, sans-serif'], ['normal', 'Impact, sans-serif'], ['bold', 'Georgia, serif'], ['normal', 'Palatino, Georgia, serif']]
  LETREROS.forEach((l, i) => l.forEach((t, j) => {
    const [peso, familia] = letra[i ? 5 + j % 2 : (j * 3) % 5]
    g.font = `${peso} ${i ? 34 : 42}px ${familia}`
    if (i) g.letterSpacing = '5px'
    g.fillText(t, (i + .5) * W, (j + .53) * H, W - 50)
  }))
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = anisotropy
  return t
}

const MEDIDAS = /* glsl */`
  flat varying highp vec4 vTrama;
  float azarF(vec3 p) { p = fract(p * vec3(.7548777, .5698403, .3819661)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  const int PATRON[32] = int[32](${PATRON.flatMap(f => [...f].map(c => 'VDPT'.indexOf(c))).join()});
  // Lo que hay en el vano que se está viendo. Clases: -1 muro ciego, 0 ventana, 1 puerta, 2 portón, 3 local, 4 escaparate, 5 balcón, 6 letrero
  int clase, tipo; bool centro, bajo;
  vec2 lado, celda, p, px, pasoX, pasoY; float seed, casa, pieza;
  vec4 claro; // centro en x, medio ancho, base y tope
  /** Ubica el pixel y devuelve cuánto lo cubre el hueco. */
  float buscaClaro(vec2 uv) {
    lado = vTrama.xy / 25.; seed = vTrama.z;
    int u = int(vTrama.w + .5), planta = (u >> 3) & 7, fila = u >> 6;
    tipo = u & 7; centro = tipo == 1;
    if (planta != 0 && planta < 4) uv.y = clamp(uv.y, 0., .9999);
    if (planta == 4) { uv.y = max(uv.y, 0.); planta = uv.y < 1. ? 1 : 0; }
    bajo = planta > 0;
    celda = floor(uv); p = (fract(uv) - vec2(.5, 0.)) * lado;
    casa = azarF(vec3(seed, float(tipo), 7.)); pieza = azarF(vec3(celda + 1.7, seed));
    // La forma se decide por columna, para que las ventanas caigan a plomo
    float columna = azarF(vec3(celda.x, seed, 3.));
    clase = planta == 1 ? PATRON[fila * 8 + int(mod(celda.x, 8.))] : planta == 2 ? 4 : planta == 3 ? 6 : centro ? 5 : 0;
    float ancho, base = 0., tope;
    if (clase == 0) {
      if (centro) { ancho = .58; base = .5; tope = 3.1; }
      else if (tipo == 2) { ancho = lado.x * .41; base = 1.; tope = min(lado.y - .75, 3.3); }
      else if (tipo == 4) { ancho = min(.7 + casa * .8, lado.x * .4); base = casa > .55 ? .25 : .85; tope = 2.4; }
      else { ancho = tipo == 0 ? .65 + casa * .35 : .55 + casa * .25; base = .95; tope = 2.2; }
      if (!bajo && !centro && tipo != 2) {
        if (columna < .16) { ancho = .32; base = 1.55; tope = 2.15; }
        else if (tipo == 3 && columna > .9) clase = -1;
      }
    } else if (clase == 1) { ancho = .5; tope = 2.2; }
    else if (clase == 2) { ancho = centro ? 1.15 : min(1.45, lado.x * .44); tope = centro ? 3.2 : 2.35 + .25 * casa; }
    else if (clase == 3) { ancho = min(centro ? 1.25 : 1.9, lado.x * .5 - .35); tope = centro ? 2.85 : 2.5; }
    else if (clase == 4) { ancho = lado.x * .5 - .02; base = .25; tope = lado.y - .48; }
    else if (clase == 5) { ancho = .56; base = lado.y * .06; tope = lado.y * .82; }
    else { ancho = lado.x * .5; tope = lado.y; }
    claro = vec4(0., ancho, base, min(tope, lado.y - .2));
    if (clase < 0) return 0.;
    vec2 e = vec2(ancho - abs(p.x), min(p.y - base, claro.w - p.y)), mide = vec2(2. * ancho, claro.w - base);
    vec2 c = clamp(e / px + .5, 0., 1.) * min(vec2(1.), mide / px);
    c = mix(c, mide / lado, smoothstep(.5, 1.4, px / lado));
    return c.x * c.y;
  }
  /** Lo prendido de noche; «emissive» crece al oscurecer, y con él los locales que ya apagaron. */
  float prendido() { float noche = smoothstep(.45, .85, emissive.r); return step(fract(pieza * 7.3 + .1), clase == 4 ? mix(.8, .66, noche) : clase == 3 ? mix(.62, .5, noche) : clase == 1 || clase == 2 ? 0. : tipo == 2 ? .2 : .42); }
  /** Cortina abajo: tres de cada diez locales todo el día y, de noche, casi todos los que apagaron. */
  bool echada() { return clase == 3 && fract(pieza * 3.7) < .3 || (clase == 3 || clase == 4) && emissive.r > .4 + .3 * fract(pieza * 67.) && prendido() < .5 && fract(pieza * 59.) < .93; }
  /** Si adentro hay luz, de qué color. */
  vec3 lampara() {
    if (echada()) return vec3(0.);
    float a = azarF(vec3(celda.yx + 5.3, seed + 11.));
    vec3 tono = clase == 3 || clase == 4 ? (a < .4 ? vec3(.95, .68, .38) : a < .75 ? vec3(.84, .76, .6) : vec3(.66, .75, .76)) : a < .72 ? vec3(.95, .56, .24) : a < .92 ? vec3(.86, .67, .4) : vec3(.56, .65, .68);
    return tono * prendido();
  }
  vec3 tinteDe(float a) { return a < .22 ? vec3(.5, .07, .05) : a < .4 ? vec3(.04, .2, .14) : a < .56 ? vec3(.62, .38, .05) : a < .72 ? vec3(.05, .13, .33) : a < .86 ? vec3(.72, .68, .6) : vec3(.3, .06, .13); }
  /** Giro del local; el paso impar hace que dos vecinos nunca se repitan. */
  float giro() { return mod(seed * 7. + celda.x * (1. + 2. * mod(seed, 8.)) + floor(celda.x / 8.) * 3., 16.); }
  /** Color promedio de un hueco visto desde lejos. */
  vec3 huecoLejano() {
    if (clase == 1 || clase == 2) return centro ? vec3(.16, .085, .05) : mix(vec3(.2, .21, .2), vec3(.5, .48, .44), step(.7, casa));
    if (echada()) return vec3(.36);
    if (clase == 3) return vec3(.1, .09, .08);
    return mix(vec3(.05, .058, .062), vec3(.34, .32, .28), (clase == 0 || clase == 5 ? .75 : .2) * fract(pieza * 5.1));
  }
  /** Luz de un hueco visto de lejos: más clara arriba, con su marco y su parteluz mientras quepan en el pixel; apagado, lo que refleja. */
  vec3 luzLejana(float px1) {
    if (clase == 1 || clase == 2 || echada()) return vec3(0.);
    vec2 e = vec2(claro.y - abs(p.x), min(p.y - claro.z, claro.w - p.y)); float y = (p.y - claro.z) / max(claro.w - claro.z, .1);
    float marco = max(max(clamp((.07 - min(e.x, e.y)) / px1 + .5, 0., 1.), clamp((.04 - abs(p.x)) / px1 + .5, 0., 1.)) * min(1., .1 / px1), clase > 2 && clase < 5 ? .55 * step(y, .38) : 0.);
    return lampara() * (.24 + .26 * clamp(y, 0., 1.)) * (1. - .8 * marco) + vec3(.016, .016, .022) * (.6 + .8 * y) * (1. - .7 * marco);
  }
`

const DETALLE = SURTIDO + /* glsl */`
  uniform sampler2D rotulos;
  const int VENDEN[32] = int[32](${VENDEN.flat().join()});
  /** Lee el grano con el paso del muro, que es continuo; las derivadas dentro de una rama no están definidas. */
  vec4 veta(vec2 uv, vec2 escala) { return textureGrad(granoUrbano, uv, pasoX * escala, pasoY * escala); }
  struct Hueco { vec3 color, normal, luz; float rugosidad, visto, espejo, sol, f0; bool vidrio; };
  float raya(float d, float medio, float px) { return clamp((medio - abs(d)) / px + .5, 0., 1.) * min(1., 2. * medio / px); }
  /** Bisel de un tablero de medidas 2 * medio centrado en c: inclinación en xy y ranura en z. */
  vec3 panel(vec2 c, vec2 medio, float px) {
    vec2 e = medio - abs(c); float d = min(e.x, e.y);
    vec2 eje = e.x < e.y ? vec2(sign(c.x), 0.) : vec2(0., sign(c.y));
    return vec3(eje * (smoothstep(.03, .04, d) - smoothstep(.07, .09, d)) * .5, smoothstep(.02, .034, d) - smoothstep(.034, .055, d)) * (1. - smoothstep(.015, .06, px));
  }
  /** Caja del cuarto: a dónde llega la vista. Devuelve el punto y, en w, la cara: 0 fondo, 1 costado, 2 techo, 3 piso. */
  vec4 cuarto(vec2 q, vec2 s, vec4 caja, float fondo) {
    vec2 w = vec2(abs(s.x) < .001 ? .001 : s.x, abs(s.y) < .001 ? .001 : s.y);
    vec2 t = vec2(((w.x > 0. ? caja.y : caja.x) - q.x) / w.x, ((w.y > 0. ? caja.w : caja.z) - q.y) / w.y);
    float m = min(fondo, min(t.x, t.y));
    return vec4(q + s * m, m, m == fondo ? 0. : m == t.x ? 1. : w.y > 0. ? 2. : 3.);
  }
  Hueco leeHueco(vec3 T, vec3 N, float px1, vec3 muro) {
    Hueco h = Hueco(vec3(0.), vec3(0., 0., 1.), vec3(0.), .8, 1., 0., 1., .04, false);
    float hondo = clase == 5 || centro && clase != 3 ? .32 : clase == 4 ? .05 : clase == 3 ? .2 : clase == 2 ? .1 : tipo == 4 ? .16 : .12;
    vec3 V = vMetro - cameraPosition; float entra = max(-dot(V, N), .001);
    vec2 s = vec2(dot(V, T), V.y) / entra; s /= max(1., length(s) / 9.);
    vec3 sol = vec3(0., 0., -1.);
    #if NUM_DIR_LIGHTS > 0
      vec3 haciaSol = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
      sol = vec3(dot(haciaSol, T), haciaSol.y, dot(haciaSol, N));
    #endif
    float ancho = claro.y, base = claro.z, tope = claro.w, alto = tope - base;
    vec4 caras = cuarto(p, s, vec4(-ancho, ancho, base, tope), hondo);
    vec2 q = caras.xy; float z = caras.z, orilla = min(ancho - abs(q.x), min(q.y - base, tope - q.y));
    h.sol = sol.z > .01 ? smoothstep(-.01, .01, min(ancho - abs(q.x + sol.x / sol.z * z), tope - q.y - sol.y / sol.z * z)) : 0.;
    float fibra = textureGrad(granoUrbano, q.yx * vec2(.13, 2.7) + casa, pasoX.yx * vec2(.13, 2.7), pasoY.yx * vec2(.13, 2.7)).g;
    bool maciza = clase == 1 || clase == 2;
    vec3 luz = lampara();
    if (caras.w > 0.) {
      h.color = muro * .92; h.normal = vec3(caras.w == 1. ? vec2(-sign(s.x), 0.) : vec2(0., -sign(s.y)), 0.);
      h.visto = (caras.w == 2. ? .5 : .85) * (1. - .45 * z / hondo); h.luz = luz * h.color * .25;
      return h;
    }
    float sombra = smoothstep(0., hondo * 1.5, min(ancho - abs(q.x), tope - q.y));
    h.visto = .5 + .5 * sombra;
    float tonoP = azarF(vec3(seed, celda.x, 21.));
    if (maciza && centro) {
      // Portón de tablones con tableros, y postigo en una hoja
      vec3 madera = mix(vec3(.15, .07, .035), vec3(.24, .13, .07), casa);
      float n = 4., a = tope / n; vec3 t = panel(vec2(abs(q.x) - ancho * .5, mod(q.y, a) - a * .5), vec2(ancho * .5, a * .5), px1);
      h.color = madera * (.6 + .9 * fibra) * (1. - .6 * t.z) * (1. - .8 * raya(q.x, .008, px1));
      h.color = mix(h.color, vec3(dot(h.color, vec3(.33))) * vec3(1.3, 1.15, 1.), .6 * (1. - smoothstep(0., .9, q.y)) * fibra);
      h.normal = normalize(vec3(t.x * sign(q.x), t.y, 1.)); h.rugosidad = .6;
    } else if (maciza) {
      // Herrería: lámina tableada, acanalada o de duelas, pintada y con óxido abajo
      vec3 pinta = tonoP < .3 ? vec3(.042, .042, .047) : tonoP < .5 ? vec3(.7, .68, .63) : tonoP < .66 ? vec3(.16, .07, .035) : tonoP < .8 ? vec3(.12, .15, .16) : tonoP < .9 ? vec3(.07, .14, .1) : vec3(.22, .03, .025);
      float hojas = clase == 2 ? 2. : 1., hoja = 2. * ancho / hojas, x = mod(q.x + ancho, hoja) - hoja * .5, estilo = fract(tonoP * 9.7);
      vec3 t;
      if (estilo < .45) { float n = clase == 2 ? 3. : 4., a = tope / n; t = panel(vec2(abs(x) - hoja * .25, mod(q.y, a) - a * .5), vec2(hoja * .25, a * .5), px1); t.x *= sign(x); }
      else { float c = (estilo < .75 ? q.y : x) / .14, f = fract(c) - .5; t = vec3(0., 0., smoothstep(.4, .5, abs(f))) * (1. - smoothstep(.02, .07, px1)); if (estilo < .75) t.y = sign(f) * t.z * .5; else t.x = sign(f) * t.z * .5; }
      float marco = max(raya(hoja * .5 - abs(x), .035, px1), raya(tope - q.y, .04, px1));
      h.color = pinta * (.85 + .3 * fibra) * (1. - .55 * t.z) * (1. - .7 * raya(hoja * .5 - abs(x), .006, px1));
      h.color = mix(h.color, vec3(.2, .085, .035), smoothstep(.55, 1., veta(q * vec2(1.9, .7) + tonoP, vec2(1.9, .7)).g * .75 + .45 * (1. - smoothstep(0., .45, q.y))) * .6 * fract(tonoP * 31.));
      // Chapa, y en unas un tragaluz arriba
      h.color = mix(h.color, vec3(.5, .48, .42), raya(q.y - 1.02, .07, px1) * raya(x - (clase == 1 ? ancho - .12 : .1 - hoja * .5), .018, px1));
      h.normal = normalize(vec3(t.xy, 1.)); h.rugosidad = .45;
      if (fract(tonoP * 23.) < .45 && q.y > tope - .42 && q.y < tope - .07 && marco < .5) {
        float b = raya(mod(q.x, .1) - .05, .007, px1);
        h.color = mix(vec3(.05, .055, .055), h.color, b); h.vidrio = b < .5; h.rugosidad = mix(.15, .45, b); h.f0 = mix(.12, .04, b); h.espejo = .6 * sombra;
      }
    } else if (echada()) {
      vec4 k = cortina(q - vec2(0., base), tonoP, px1);
      h.color = k.rgb * (.82 + .25 * fibra); h.normal = normalize(vec3(0., k.w, 1.)); h.rugosidad = .42; h.f0 = .16;
    } else if (clase == 3 || clase == 4) {
      // Local con fondo: lo que anuncia su letrero en las paredes y el mostrador, con lámparas de tubo
      int vende = VENDEN[int(giro()) + (centro ? 16 : 0)];
      float medio = lado.x * .5 - .08, piso = clase == 4 ? .1 : 0., techo = max(tope + .15, 2.9);
      vec4 c = cuarto(q, s, vec4(-medio, medio, piso, techo), 4.6);
      vec3 pared = mix(vec3(.64, .62, .57), tinteVivo(fract(pieza * 17.)), .22), alb;
      float pf = px1 * (1. + c.z * .15), tubo = 0.;
      if (c.w == 3.) alb = vec3(.4, .36, .31) * (1. - .25 * step(.97, max(fract(c.x / .4), fract(c.z / .4)))) ;
      else if (c.w == 2.) { alb = vec3(.55); tubo = step(abs(abs(c.x) - medio * .45), .07) * step(.25, fract(c.z / 1.6)); }
      else alb = surtido(vende, vec2(c.w == 0. ? c.x : c.z + 9., c.y - piso), pared, fract(pieza * 91.), pf);
      // El mostrador corta la vista antes
      float zm = 1.5 + 1.3 * fract(pieza * 29.); vec2 m = q + s * zm;
      if (zm < c.z) {
        vec4 mesa = mostrador(vende, vec2(m.x - (fract(pieza * 53.) - .5) * medio, m.y - piso), medio * (.35 + .35 * fract(pieza * 41.)), fract(pieza * 61.), pf);
        if (mesa.w > .5 && m.y > piso) { c.z = zm; c.xy = m; tubo = 0.; alb = mesa.rgb; }
      }
      float cae = 1. / (1. + .07 * c.z * c.z);
      h.color = alb * .85 * cae; h.luz = alb * luz * (.4 + .5 * (1. - smoothstep(0., 3., length(vec2(techo - c.y, c.z - 2.))))) + tubo * luz * 2.2;
      // De día los locales también tienen la luz prendida
      vec3 prendida = (alb * .1 + tubo * .6) * step(.01, luz.x);
      bool abierto = clase == 3 && (!centro || fract(pieza * 83.) < .5);
      h.color += prendida; h.sol = 0.;
      if (!abierto) {
        float hojas = clase == 4 ? 2. : 3., w = 2. * ancho / hojas, x = mod(q.x + ancho, w) - w * .5, puerta = step(abs(floor((q.x + ancho) / w) - (clase == 4 ? 0. : 1.)), .5);
        float marco = max(max(raya(w * .5 - abs(x), .03, px1), raya(tope - q.y, .05, px1)), max(raya(q.y - 2.15, .025, px1), raya(q.y - base - .03, mix(.05, .09, puerta), px1)));
        marco = max(marco, puerta * raya(x - w * .36, .012, px1) * step(abs(q.y - 1.1), .28));
        vec3 alu = casa < .5 ? vec3(.05) : casa < .8 ? vec3(.5) : vec3(.12, .06, .03);
        h.vidrio = marco < .5; h.color = mix(h.color, alu, marco); h.luz *= 1. - .8 * marco; h.rugosidad = mix(.05, .4, marco); h.f0 = mix(.1, .04, marco);
      } else {
        // Rollo de la cortina arriba
        float rollo = step(tope - .2, q.y); h.color = mix(h.color, vec3(.3) * (.7 + .3 * sin(q.y * 60.)), rollo); h.luz *= 1. - .7 * rollo; h.visto = 1.;
      }
    } else {
      // Ventana: cancel corredizo en las colonias, dos hojas de madera en el centro
      bool madera = centro || clase == 5;
      float tabla = madera && alto > 2.2 ? .55 : 0., hojas = madera ? 2. : ancho > 1.05 ? 3. : ancho < .4 ? 1. : 2., w = 2. * ancho / hojas, i = floor((q.x + ancho) / w), x = mod(q.x + ancho, w) - w * .5;
      float grueso = madera ? .05 : .028, marco = max(raya(orilla, grueso, px1), raya(w * .5 - abs(x), grueso * .9, px1)), y = q.y - base;
      if (madera) {
        float paso = (alto - tabla) / 4.;
        marco = max(marco, max(y > tabla ? raya((fract((y - tabla) / paso + .5) - .5) * paso, .016, px1) : 0., raya(y - tabla, .045, px1)));
      } else if (tipo == 2) marco = max(marco, raya(q.y - tope + .5, .025, px1));
      vec3 fierro = madera ? mix(vec3(.13, .065, .035), vec3(.3, .28, .23), step(.72, casa)) * (.7 + .6 * fibra) : casa < .4 ? vec3(.62, .62, .6) : casa < .75 ? vec3(.035) : vec3(.32, .31, .29);
      bool cerrada = madera && fract(pieza * 19.) < .22;
      if (madera && (y < tabla || cerrada)) {
        float a = y < tabla ? tabla : (alto - tabla) / 3.; vec3 t = panel(vec2(x, mod(y < tabla ? y : y - tabla, a) - a * .5), vec2(w * .5, a * .5), px1);
        h.color = fierro * (1. - .6 * t.z); h.normal = normalize(vec3(t.xy, 1.)); h.rugosidad = .6;
      } else {
        float medio = ancho + 1.1;
        vec4 c = cuarto(q, s, vec4(-medio, medio, centro ? 0. : 0., max(tope + .35, lado.y - .25)), 3.4);
        vec3 pared = mix(vec3(.6, .54, .44), pieza < .5 ? vec3(.42, .5, .5) : vec3(.6, .42, .33), fract(pieza * 11.));
        vec3 alb = c.w == 2. ? vec3(.6) : c.w == 3. ? vec3(.24, .15, .1) : pared;
        // Un ropero, un cuadro o la puerta del fondo
        if (c.w == 0.) alb *= mix(1., .35, step(abs(c.x - (fract(pieza * 13.) - .5) * 2.4), .45) * step(c.y, 2.05) * step(pieza < .5 ? -1. : 1.25, c.y));
        h.color = alb * .36 / (1. + .5 * c.z * c.z);
        vec3 foco = c.xyz - vec3((fract(pieza * 31.) - .5) * 1.6, 2.35, 1.7);
        h.luz = alb * luz * (.3 + 1.7 / (1. + 1.5 * dot(foco, foco)));
        // Cortina corrida a medias, persiana o nada
        float que = fract(pieza * 37.), cerca = 1. - smoothstep(.01, .045, px1);
        vec3 tela = vec3(.66, .63, .56) * mix(vec3(1.), que < .3 ? vec3(1., .88, .7) : que < .45 ? vec3(.72, .84, .95) : vec3(1.), .7);
        float tapa_;
        if (que > .84 || tipo == 2) {
          tapa_ = step(tope - alto * (.25 + .75 * fract(pieza * 43.)), q.y); tela = vec3(.62, .61, .57) * (1. - .35 * cerca * smoothstep(.6, 1., fract(q.y / .045)));
        } else {
          float abre = ancho * (que < .4 ? .05 : que < .62 ? .55 : 1.3), lejos_ = abs(q.x + (fract(pieza * 47.) - .5) * ancho * .5);
          tapa_ = clamp((lejos_ - abre) / px1 + .5, 0., 1.); tela *= .74 + .26 * mix(.3, sin(q.x * 62. + 1.7 * sin(q.y * 1.4 + pieza * 9.)), cerca);
        }
        h.color = mix(h.color, tela * .62, tapa_); h.luz = mix(h.luz, tela * luz * (.28 + .32 * y / alto), tapa_);
        vec2 tiembla = vec2(azarF(vec3(celda, i + seed)), azarF(vec3(celda.yx, i + 3. + seed))) - .5;
        h.vidrio = marco < .5; h.normal = normalize(vec3(marco < .5 ? tiembla * .035 : vec2(0.), 1.));
        h.color = mix(h.color, fierro, marco); h.luz *= 1. - .85 * marco; h.rugosidad = mix(.06, .5, marco); h.f0 = mix(.13, .04, marco);
        // El baño lleva vidrio esmerilado
        if (ancho < .4) { h.color = mix(vec3(.3, .33, .32), fierro, marco); h.luz = luz * .5 * (1. - marco); h.rugosidad = .35; }
      }
      // Protección de herrería, al paño del muro
      float conReja = centro ? (bajo ? 1. : 0.) : tipo == 4 || tipo == 2 ? 0. : step(casa * .6 + (bajo ? 0. : .35), .55);
      if (conReja > .5) {
        float b = max(raya(mod(p.x + ancho, .12) - .06, .008, px1), max(raya(p.y - base - alto * .07, .012, px1), max(raya(p.y - base - alto * .5, .012, px1), raya(p.y - tope + alto * .07, .012, px1))));
        if (b > .5) { h.vidrio = false; h.normal = vec3(0., 0., 1.); h.rugosidad = .5; h.f0 = .04; h.sol = 1.; h.visto = 1.; }
        h.color = mix(h.color, centro || fract(casa * 5.) < .7 ? vec3(.03, .027, .025) : vec3(.6, .59, .56), b); h.luz *= 1. - b;
      }
    }
    if (h.vidrio) {
      // Arriba se refleja el cielo; abajo, la acera de enfrente
      vec3 rayo = reflect(normalize(vec3(s, -1.)), h.normal);
      float azotea = .2 + .07 * sin(rayo.x / max(rayo.z, .1) * 9. + pieza * 20.);
      h.espejo = max(h.espejo, mix(.45, 1., smoothstep(azotea - .03, azotea + .05, rayo.y)) * (.45 + .55 * sombra));
      // De noche: el cuarto apagado a la luz del farol, y la acera de enfrente en el vidrio
      h.luz += reflejoNoche(rayo, azotea, pieza) * (.35 + .65 * sombra);
    } else h.espejo = h.visto * h.visto;
    return h;
  }
  /** Lo pintado o labrado sobre el muro: jambas, guardapolvo, letrero y escurrimientos. */
  vec3 vistesMuro(vec3 muro, vec2 metro, float px1, out float pintado, out vec3 luz) {
    pintado = 0.; luz = vec3(0.);
    vec3 k = muro; float ancho = claro.y, base = claro.z, tope = claro.w;
    if (bajo) {
      float alto = centro ? .95 : .7 + .3 * casa, hay = centro ? step(casa, .75) : step(fract(casa * 7.), .38) * step(float(clase), 3.5);
      vec3 zocalo = centro ? mix(vec3(.3, .1, .07), muro * vec3(.62, .5, .45), step(.3, casa)) : muro * mix(vec3(.5), vec3(.6, .4, .33), fract(casa * 3.));
      k = mix(k, zocalo, hay * clamp((alto - p.y) / px.y + .5, 0., 1.));
      // Salpicadura de lluvia y polvo de la banqueta
      k = mix(k, vec3(.3, .255, .2), .5 * (1. - smoothstep(0., .45, p.y)) * (.4 + veta(metro * .6, vec2(.6)).b));
    }
    if (clase >= 0 && clase != 4) {
      float j = centro ? (clase == 2 ? .26 : .19) : fract(casa * 11.) < .4 && clase != 3 ? .11 : 0.;
      if (j > 0.) {
        vec2 e = vec2(abs(p.x) - ancho, max(p.y - tope, base - p.y)); float d = max(e.x, bajo && base == 0. ? p.y - tope : e.y);
        float c = clamp((j - d) / px1 + .5, 0., 1.) * min(1., j / px1);
        vec3 piedra = centro ? vec3(.62, .46, .37) * (.85 + .3 * azarF(vec3(floor(vec2(p.x * 1.3, p.y / .5)), seed))) * (1. - .3 * raya((fract(p.y / .5) - .5) * .5, .008, px1)) : fract(casa * 17.) < .4 ? muro * vec3(.62, .55, .5) : vec3(.72, .7, .66);
        k = mix(k, piedra, c); pintado = max(pintado, c * .5);
      }
      // Alféizar y lo que escurre de él
      if (base > .3) {
        float dentro_ = (1. - smoothstep(ancho + .1, ancho + .14, abs(p.x))), baja_ = base - p.y;
        k = mix(k, muro * 1.06, dentro_ * raya(baja_ - .03, .03, px1)); k *= 1. - .5 * dentro_ * raya(baja_ - .075, .014, px1);
        k *= 1. - .3 * fract(pieza * 3.3) * dentro_ * step(.07, baja_) * (1. - smoothstep(.1, .3 + pieza, baja_)) * smoothstep(.4, .9, veta(metro * vec2(.31, .03), vec2(.31, .03)).g);
      }
    }
    if (clase == 3 || clase == 6) {
      // Letrero pintado en las colonias; en el centro, letras sueltas sobre la cantera
      bool tabla = !centro && clase == 3;
      vec2 medio = clase == 6 ? vec2(min(lado.x * .5, 1.5), lado.y * .5) : vec2(min(ancho + .1, 1.7), centro ? .17 : .27), c = vec2(p.x, p.y - (clase == 6 ? lado.y * .5 : centro ? tope + .42 : min(tope + .36, lado.y - .3)));
      float cual = giro(), tono = azarF(vec3(seed, celda.x, 31.));
      vec2 uv = c / medio * .5 + .5; uv.x = (uv.x - .5) * max(1., medio.x / medio.y / 8.) + .5;
      float e = min(medio.x - abs(c.x), medio.y - abs(c.y)), cubre = clamp(e / px1 + .5, 0., 1.);
      vec2 en = vec2((clamp(uv.x, 0., 1.) + (centro ? 1. : 0.)) * .5, 1. - (cual + 1. - clamp(uv.y, .02, .98)) / 16.);
      vec2 dx = pasoX / medio * .5 * vec2(.5, 1. / 16.), dy = pasoY / medio * .5 * vec2(.5, 1. / 16.);
      float letra = textureGrad(rotulos, en, dx, dy).r * cubre;
      vec3 fondo = tinteDe(tono), tinta = fondo.g > .3 ? (tono > .8 ? vec3(.25, .03, .03) : vec3(.05, .05, .12)) : vec3(.85, .8, .68);
      if (tabla) { k = mix(k, fondo, cubre * .94); pintado = max(pintado, cubre); } else tinta = clase == 6 && muro.g < .35 ? vec3(.85, .82, .75) : vec3(.05, .04, .035);
      k = mix(k, tinta, letra); luz = (tabla ? mix(fondo, tinta, letra) * cubre * .5 * step(.55, tono) : vec3(0.));
    }
    return k;
  }
`

const TRAMA = 'attribute vec4 trama; flat varying highp vec4 vTrama;'
/** Muros con vanos de los edificios cercanos. Va después de `conTextura`. */
export function conHuecos(s: THREE.WebGLProgramParametersWithUniforms, letras: THREE.Texture) {
  s.uniforms.rotulos = { value: letras }
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TRAMA}\nvarying highp vec2 vVano;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrama = trama; vVano = uv;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying highp vec2 vVano;')
    .replace('void main() {', MEDIDAS + DETALLE + 'void main() {')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 metro = planoMetrico(), ladoV = vTrama.xy / 25.;
      pasoX = dFdx(vVano) * ladoV; pasoY = dFdy(vVano) * ladoV;
      px = max(abs(pasoX) + abs(pasoY), vec2(1e-4));
      float px1 = max(px.x, px.y), cubre = buscaClaro(vVano), pintado = 0.;
      vec3 letreroLuz = vec3(0.);
      vec3 caraMuro = normalize(vCara), ejeMuro = vec3(caraMuro.z, 0., -caraMuro.x);
      diffuseColor.rgb *= 1. + moteado(metro) * .32;
      Real aplanado = real(5., metro, 1.7);
      vec3 muro = diffuseColor.rgb;
      if (px1 < .2) muro = vistesMuro(muro, metro, px1, pintado, letreroLuz);
      muro *= mix(vec3(1.), aplanado.tono, .65 - .3 * pintado);
      rugosidad = .3 + .68 * aplanado.rugosidad; grano = aplanado.grano * (1.5 - pintado);
      Hueco hueco = Hueco(vec3(0.), vec3(0., 0., 1.), letreroLuz, 1., 1., 1., 1., .04, false);
      bool esHueco = false;
      if (cubre > .002 && clase != 6) {
        float cerca = 1. - smoothstep(.07, .11, px1);
        vec3 lejano = huecoLejano();
        Hueco h = Hueco(lejano, vec3(0., 0., 1.), luzLejana(px1), .12, 1., .7, 1., clase == 1 || clase == 2 ? .04 : .13, clase != 1 && clase != 2 && !echada());
        if (cerca > 0.) { Hueco d = leeHueco(ejeMuro, caraMuro, px1, diffuseColor.rgb); d.color = mix(h.color, d.color, cerca); d.luz = mix(h.luz, d.luz, cerca); d.espejo = mix(h.espejo, d.espejo, cerca); h = d; }
        muro = mix(muro, h.color, cubre); hueco.luz = mix(letreroLuz, h.luz, cubre);
        esHueco = cubre > .5;
        // Lejos el reflejo se reparte según lo que tape el hueco
        float peso = esHueco ? 1. : 0.;
        rugosidad = mix(rugosidad, h.rugosidad, peso); grano *= 1. - peso;
        if (esHueco) { vec3 luz = hueco.luz; hueco = h; hueco.luz = luz; }
      }
      diffuseColor.rgb = muro;`)
    .replace('#include <clearcoat_normal_fragment_begin>', 'if (esHueco) normal = normalize(mat3(viewMatrix) * (ejeMuro * hueco.normal.x + vec3(0., hueco.normal.y, 0.) + caraMuro * hueco.normal.z));')
    .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= hueco.luz;
      totalEmissiveRadiance += (hueco.vidrio ? .5 : 1.) * diffuseColor.rgb * hueco.visto * vec3(1., .6, .3) * calle * (bajo ? mix(.24, .13, clamp(p.y / lado.y, 0., 1.)) : .045 + .075 * exp(-.7 * (celda.y + p.y / lado.y)));`)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nif (esHueco) material.specularColor = material.specularColorBlended = vec3(hueco.f0);')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (esHueco) {
        reflectedLight.directDiffuse *= hueco.sol * (hueco.vidrio ? .25 : 1.); reflectedLight.directSpecular *= hueco.sol;
        reflectedLight.indirectDiffuse *= hueco.visto; reflectedLight.indirectSpecular *= hueco.espejo;
      }`)
}

/** Cajas lejanas: las mismas ventanas, sin fondo. `trama` trae por instancia el ancho y el alto de vano, la semilla y el tipo. */
export function conHuecosLejos(s: THREE.WebGLProgramParametersWithUniforms) {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TRAMA}\nattribute vec3 techo; varying highp vec2 vVano;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float largo = length(abs(normal.x) > .5 ? instanceMatrix[2].xyz : instanceMatrix[0].xyz), alto = length(instanceMatrix[1].xyz) - 1.;
      // El piso de la caja está un metro bajo tierra
      float vanos = normal.y > .5 ? 0. : floor(largo / trama.x), pisos = max(1., floor((alto - .3) / trama.y + .5));
      vVano = vec2(uv.x * vanos + (abs(normal.x) > .5 ? 8. : 0.) + (normal.x + normal.z > 0. ? 16. : 0.) + 5., (position.y * (alto + 1.) - 1.) / alto * pisos);
      vTrama = vec4(vec2(largo / max(vanos, 1.), alto / pisos) * 25., trama.z, vanos > 0. ? trama.w : 255.);`)
    .replace('#include <color_vertex>', `#include <color_vertex>
      if (normal.y > .5) vColor.rgb = techo;
      else vColor.rgb *= mix(.58, 1., position.y);`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying highp vec2 vVano;')
    .replace('void main() {', MEDIDAS + 'void main() {')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 luzHueco = vec3(0.); float cristal = 0.;
      if (vTrama.w < 254.) {
        px = max(fwidth(vVano) * vTrama.xy / 25., vec2(1e-4));
        float cubre = buscaClaro(vVano);
        diffuseColor.rgb = mix(diffuseColor.rgb, huecoLejano(), cubre); luzHueco = luzLejana(max(px.x, px.y)) * cubre;
        cristal = clase == 1 || clase == 2 ? 0. : cubre;
      }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.95, .2, cristal);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= luzHueco;')
}
