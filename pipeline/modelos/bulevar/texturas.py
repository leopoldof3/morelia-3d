"""Texturas que se repiten:  python texturas.py <carpeta>
piedra (cantera porosa), concreto (martelinado), espejo (teselas) y taller (franjas de hierro, madera, acero, pintura...)."""
import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bandas import FRANJAS, LARGO

sal = sys.argv[-1]; T = 1024; R = np.random.default_rng(1541)
fy, fx = np.meshgrid(np.fft.fftfreq(T) * T, np.fft.fftfreq(T) * T, indexing='ij')


def ruido(lo, hi, pend=1., ax=1., ay=1.):
    """Ruido periódico entre las frecuencias lo y hi (ciclos por textura), media 0 y desviación 1"""
    f = np.hypot(fx * ax, fy * ay); g = np.where(f > 0, np.maximum(f, 1e-6) ** -pend, 0) * np.exp(-(f / hi) ** 2) * (1 - np.exp(-(f / lo) ** 2))
    x = np.fft.ifft2(np.fft.fft2(R.standard_normal((T, T))) * g).real; return (x - x.mean()) / x.std()


def paso(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def poros(n, r0, r1, aplana=.6):
    """Hoyos redondeados que también se repiten; profundidad 0..1"""
    h = np.zeros((T, T))
    for _ in range(n):
        r = r0 + (r1 - r0) * R.random() ** 3; k = int(r * 1.8) + 2; cx, cy = R.random(2) * T; a = R.random() * 3.14; e = 1 - R.random() * aplana
        y, x = np.mgrid[-k:k + 1, -k:k + 1]; u = (x * np.cos(a) + y * np.sin(a)) / r; v = (y * np.cos(a) - x * np.sin(a)) / (r * e)
        i = (y + int(cy)) % T, (x + int(cx)) % T; h[i] = np.maximum(h[i], np.clip(1.25 - np.hypot(u, v), 0, 1))
    return h


def normal(h, metros, prof):
    """h en unidades de prof (metros)"""
    e = metros / T; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * prof / (2 * e); dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * prof / (2 * e)
    n = np.stack([-dx, -dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)


def guarda(n, color, rug, metal, nor, ao=None):
    f = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)); f(color).save(f'{sal}/{n}_color.png')
    f(np.stack([np.ones((T, T)) if ao is None else ao, rug * np.ones((T, T)), metal * np.ones((T, T))], -1)).save(f'{sal}/{n}_orm.png'); f(nor * .5 + .5).save(f'{sal}/{n}_normal.png')


mezcla = lambda a, b, t: a + (np.asarray(b) - a) * np.asarray(t)[..., None]
liso = lambda c: np.ones((T, T, 3)) * np.asarray(c)

# ---- cantera: 2 m, grano fino, vetas de color y poros oscuros
gr, ma, nu = ruido(60, 400, .3), ruido(3, 30, 1.2), ruido(1, 8, 1.4); po = np.maximum(poros(2400, 1.2, 4), poros(110, 3, 9)); cin = ruido(20, 220, .6, .25, 1.3)
h = -po * 1.6 + gr * .16 + ma * .25 + cin * .12
c = liso((.80, .705, .655)) * (1 + .045 * gr + .05 * ma + .05 * nu)[..., None]; c = mezcla(c, (.70, .60, .53), paso(.2, 2.0, ma) * .6); c = mezcla(c, (.84, .79, .75), paso(.5, 2.2, nu) * .5); c = mezcla(c, (.40, .33, .29), paso(.1, .9, po) * .62)
guarda('piedra', c, np.clip(.86 + .04 * gr, .7, 1), 0, normal(h, 2, .0032), 1 - .5 * paso(.2, 1, po))
# ---- concreto martelinado: 2 m, picado a golpe, casi blanco para teñirlo
go, gr, nu, ma = ruido(50, 130, .2), ruido(150, 480, .2), ruido(1, 7, 1.4), ruido(6, 40, 1.); po = poros(1300, 1.2, 4)
h = go * .5 + gr * .22 - po * .7 + ma * .2; c = liso((.80, .79, .765)) * (1 + .035 * go + .05 * gr + .05 * nu + .03 * ma)[..., None]; c = mezcla(c, (.45, .43, .40), paso(.2, .9, po) * .55)
guarda('concreto', c, np.clip(.88 + .03 * gr, .7, 1), 0, normal(h, 2, .0017), 1 - .35 * paso(.2, 1, po))
# ---- espejo: 1.6 m, 32 teselas de 5 cm sobre negro; cada una con su inclinación
N = 32; q = T // N; yy, xx = np.mgrid[0:T, 0:T]; ix, iy = xx // q, yy // q; u, v = (xx % q + .5) / q, (yy % q + .5) / q
sor = lambda *s: R.random((N, N, *s))
su = np.real(np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * np.exp(-(np.hypot(*np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N))) / .12) ** 2))); su /= su.std()
falta = (sor() < .05 + .16 * np.clip(su - .3, 0, 1.5)); jx, jy, gi = sor() * .06 - .03, sor() * .10 - .05, sor() * .10 - .05
a, b = u - .5 - jx[iy, ix], v - .5 - jy[iy, ix]; g = gi[iy, ix]; a, b = a + b * g, b - a * g
d = np.maximum(np.abs(a) - .455, np.abs(b) - .47); hay = (1 - paso(-.02, .02, d)) * ~falta[iy, ix]
tono = np.array([(.93, .84, .84), (.80, .84, .93), (.95, .86, .76), (.86, .82, .94), (.80, .92, .90), (.92, .92, .93), (.96, .78, .74)])[R.integers(0, 7, (N, N))]; tono = (.45 * .95 + .55 * tono) * (.86 + .14 * sor())[..., None]
c = mezcla(liso((.022, .022, .026)), tono[iy, ix] * (1 - .10 * paso(-.10, 0, d) + .06 * (b * 2))[..., None], hay)
tx, ty = (sor() - .5) * .40, (sor() - .40) * .46; n = np.stack([tx[iy, ix] * hay, ty[iy, ix] * hay, np.ones((T, T))], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
guarda('espejo', c, .62 + hay * (.06 + .09 * sor()[iy, ix] - .62), hay, n, .35 + .65 * hay)
# ---- taller: 2 x 2 m en franjas
c = liso((.8, .8, .8)); rug = np.full((T, T), .5); met = np.zeros((T, T)); h = np.zeros((T, T)); zona = {}; alto = 1 - (np.arange(T) + .5) / T
for k, (a, b) in FRANJAS.items(): zona[k] = np.repeat(((alto * LARGO >= a) & (alto * LARGO < b))[:, None], T, 1)
def pon(k, col, r, m, al):
    z = zona[k]; c[z] = col[z]; rug[z] = (r * np.ones((T, T)))[z]; met[z] = m; h[z] = al[z]
gr, ma, nu = ruido(50, 380, .5), ruido(8, 60, .9), ruido(2, 12, 1.2); po = poros(1100, 2, 9, .7); cos = paso(.6, 1.6, ma + .5 * nu)      # hierro: capas de pintura sobre picadura y costra
x = liso((.50, .50, .515)) * (1 + .10 * gr + .10 * ma)[..., None]; x = mezcla(x, (.52, .36, .27), paso(1.0, 2.3, nu + .6 * ma) * .55); x = mezcla(x, (.72, .72, .73), paso(1.2, 2.6, gr + .5 * ma) * .4)
pon('hierro', x, np.clip(.50 + .07 * gr + .12 * cos, .3, .85), 0, (gr * .20 + ma * .5 + cos * .6 - po * 1.1) * .0016)
ve = ruido(3, 260, .9, 16., 1.); fi = ruido(20, 420, .4, 12., 1.)      # madera: veta a lo largo
x = liso((.80, .72, .62)) * (1 + .10 * ve + .07 * fi)[..., None]; x = mezcla(x, (.46, .37, .30), paso(.9, 2.2, ve) * .6); pon('madera', x, np.clip(.68 + .05 * fi, .5, .9), 0, (ve * .35 + fi * .3) * .0009)
ce = ruido(20, 480, .3, 20., 1.); pon('cepillado', liso((.80, .79, .77)) * (1 + .018 * ce + .03 * nu)[..., None], np.clip(.34 + .02 * ce + .03 * nu, .2, .6), 1, ce * .000012)
pi, su = ruido(30, 200, .6), ruido(2, 14, 1.3); pon('pintura', liso((.93, .93, .925)) * (1 - .02 * np.abs(pi) - .05 * paso(.5, 2.2, su))[..., None], np.clip(.42 + .03 * pi + .05 * su, .3, .7), 0, pi * .00012)
v = (alto[:, None] * LARGO - FRANJAS['cuerda'][0]) / (FRANJAS['cuerda'][1] - FRANJAS['cuerda'][0]); t = np.sin((np.arange(T)[None] / T * 48 + v * 3) * 2 * np.pi)
pon('cuerda', liso((.55, .55, .56)) * (.72 + .28 * t)[..., None], .85, 0, t * .0011)
pon('placa', liso((.62, .60, .56)) * (1 + .04 * ce + .07 * nu)[..., None], np.clip(.42 + .05 * nu + .03 * ce, .25, .7), 1, ce * .00001)
guarda('taller', c, rug, met, normal(h, LARGO, 1))
print('TEXTURAS', sal)
