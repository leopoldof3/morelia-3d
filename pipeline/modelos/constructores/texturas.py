"""Etapa 5: ~/herramientas-3d/venvs/cad/bin/python texturas.py <carpeta>
Compone color, normales y oclusión-rugosidad-metal del bronce; genera cantera y placa."""
import sys, json
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

sal = sys.argv[1]; PARTES = ['tameme', 'cantero', 'fraile', 'alarife', 'piedras']


def lin(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return c.astype(np.float32)


def guarda(n, x, cal=None): cv2.imwrite(f'{sal}/{n}.png', (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1] if x.ndim == 3 else (np.clip(x, 0, 1) * 255).astype(np.uint8))


FACTOR = {}


def guarda_color(n, C, usa=None):
    """El color va aclarado y casi gris, y el tono viaja en baseColorFactor: ETC1S guarda 5 bits por
    canal y sobre un bronce oscuro eso se ve como parches verdes y rojos."""
    L = np.clip(C, 0, 1); L = np.where(L <= .04045, L / 12.92, ((L + .055) / 1.055) ** 2.4); v = L[usa] if usa is not None else L.reshape(-1, 3)
    m = v.mean(0); f = np.minimum(m * (np.percentile(v, 99.5, axis=0) / m).max(), 1); L = np.clip(L / f, 0, 1); FACTOR[n] = f.tolist()
    guarda(n + '_color', np.where(L <= .0031308, L * 12.92, 1.055 * L ** (1 / 2.4) - .055))


ESCALA = .4        # escala de normal del material (normalTexture.scale)


def guarda_normal(n, N):
    """Relieve exagerado que el material vuelve a su escala: con 5 bits por canal, los escalones
    de ETC1S quedan 2.5 veces más finos y no se ven los cuadros sobre el metal."""
    v = N * 2 - 1; v[..., :2] /= ESCALA; v /= np.linalg.norm(v, axis=2, keepdims=True); guarda(n + '_normal', v * .5 + .5)


def ruido(n, celda, sem, m=None):
    """Ruido de valor que se repite sin costura."""
    r = np.random.default_rng(sem); g = r.random((celda, celda)).astype(np.float32); g = np.pad(g, 2, mode='wrap'); k = n // celda
    g = cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC); return g[2 * k:2 * k + n, 2 * k:2 * k + n]


def fractal(n, celda, sem, oct=4): return sum(ruido(n, min(n // 2, celda * 2 ** i), sem + i) * .5 ** i for i in range(oct)) / sum(.5 ** i for i in range(oct))


# ---------------------------------------------------------------- bronce
T = None; UV = np.load(f'{sal}/uv.npz')
for p in PARTES:
    z = np.load(f'{sal}/horno_{p}.npz')
    for pre in ('baja_', 'lejos_'):
        no, ao, da = (z[pre + t].astype(np.float32) for t in ('NORMAL', 'AO', 'EMIT'))
        if T is None: T = no.shape[0]; N, A, D, M = np.zeros((T, T, 3), np.float32), np.zeros((T, T), np.float32), np.zeros((T, T, 3), np.float32), np.zeros((T, T), bool); R = np.zeros((T, T), np.float32)
        m = np.zeros((T, T), np.uint8); t = UV[pre + p].copy(); t[..., 1] = 1 - t[..., 1]
        for q in np.round((t * T - .5) * 256).astype(np.int32): cv2.fillConvexPoly(m, q, 1, lineType=cv2.LINE_8, shift=8)
        m = m > 0; fallo = m & (np.abs(no[..., :3]).sum(2) < .05); print(p, pre, 'cubre', round(m.mean(), 3), 'fallos', int(fallo.sum()))
        m &= ~fallo; R[m] = p == 'piedras'; N[m], A[m], D[m], M[m] = no[m][:, :3], ao[m][:, 0], da[m][:, :3], True
# rellena hueco y derrame con el texel vecino más próximo
dist, lab = cv2.distanceTransformWithLabels((~M).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.nonzero(M); idx = np.zeros(lab.max() + 1, int); idx[lab[ys, xs]] = np.arange(len(ys)); q = idx[lab]; f = lambda x: x[ys[q], xs[q]]
N, A, D, R = f(N), f(A), f(D), f(R)
# normales que el rayo tomó de otra superficie: se aplanan
v = N * 2 - 1; malo = np.clip((.45 - v[..., 2]) / .35, 0, 1)[..., None]; v = v * (1 - malo) + np.array([0, 0, 1], np.float32) * malo; v /= np.linalg.norm(v, axis=2, keepdims=True); N = v * .5 + .5
# más allá del derrame, color liso: no se ve y comprime mejor
lejos = np.clip((dist - 7) / 4, 0, 1); N = N * (1 - lejos[..., None]) + np.array([.5, .5, 1], np.float32) * lejos[..., None]; cur, tinte, alto = D[..., 0], D[..., 1], D[..., 2]
A = cv2.GaussianBlur(A, (0, 0), 1.1)
# el grano fino de las normales ETC1S lo vuelve cuadros: se quita respetando pliegues y cantos, y pasa al color
V = N.copy()
for _ in range(3): V = cv2.bilateralFilter(V, 11, .14, 3.5)
k = np.clip(cv2.GaussianBlur(R, (0, 0), 1) - np.clip((cur - .70) / .1, 0, 1), 0, 1)[..., None]; V = V * (1 - k) + cv2.GaussianBlur(V, (0, 0), 3.2) * k
grano = ((N - V)[..., 0] - (N - V)[..., 1]) * (1 - lejos); N = V
n1, n2, n3 = fractal(T, 8, 1, 5), fractal(T, 64, 9, 4), fractal(T, 256, 20, 2)
s = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
canto = s(.60, .92, cur + (n2 - .5) * .22); hondo = s(.44, .16, cur + (n2 - .5) * .15); sombra = 1 - s(.15, .75, A)
base = lin('#5a4636'); C = base[None, None] * (.80 + .42 * n1[..., None]) + (n2[..., None] - .5) * .05
C = C * (1 - .30 * s(.5, .75, n1)[..., None]) + lin('#6d6656') * (.30 * s(.5, .75, n1)[..., None])      # velos de pátina más gris
mezcla = lambda C, c, k: C * (1 - k[..., None]) + lin(c) * k[..., None]
C = mezcla(C, '#2b241d', np.clip(hondo * .75 + sombra * .55, 0, .88))          # suciedad en lo hundido
C = mezcla(C, '#5f6a58', .30 * hondo * s(.45, .62, n1) * (1 - sombra * .5))    # verdín apenas
C = mezcla(C, '#a88560', canto * .72)                                          # metal vivo en cantos
C = mezcla(C, '#8b8072', .35 * s(.46, .60, n2) * (1 - s(.02, .12, alto)))      # polvo abajo
C = mezcla(C, '#17120e', tinte * .85)
suelo = R * s(.16, .10, alto); C = mezcla(C, '#75695a', suelo * (.45 + .35 * n1) * (1 - .5 * hondo)); C = mezcla(C, '#4a3f36', .45 * (R - suelo))     # peñasco terroso, bloques mates
C *= np.clip(.97 + .06 * n3 + (1.0 - .55 * suelo) * grano, .7, 1.35)[..., None]
metal = np.clip(.62 + .33 * canto - .40 * hondo - .22 * sombra - .15 * s(.5, .75, n1) - .34 * suelo - .16 * (R - suelo), 0, 1)
rug = np.clip(.53 + .26 * (n1 - .5) + .20 * suelo + .12 * (R - suelo), .28, .95)      # sólo variación amplia: ETC1S no aguanta que rugosidad y metal vayan al revés
C = C * (1 - lejos[..., None]) + base * lejos[..., None]; A, rug, metal = (x * (1 - lejos) + y * lejos for x, y in ((A, .9), (rug, .55), (metal, .6)))
guarda_color('bronce', C, M); guarda_normal('bronce', N)
guarda('bronce_orm', cv2.resize(np.stack([np.clip(A * 1.05, 0, 1), rug, metal], 2), (T // 2, T // 2), interpolation=cv2.INTER_AREA))


def normal_de(h, k):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], 2); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


# ---------------------------------------------------------------- cantera
n = 512


def espectro(sem, p, fmin=1, fmax=200):
    """Ruido de espectro 1/f^p, repetible, normalizado a media 0 y desviación 1."""
    r = np.random.default_rng(sem); k = np.hypot(np.fft.fftfreq(n)[:, None] * n, np.fft.fftfreq(n)[None] * n); w = np.where((k >= fmin) & (k <= fmax), np.maximum(k, 1.) ** -p, 0)
    x = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) * w).real; return ((x - x.mean()) / x.std()).astype(np.float32)


a, b, c = espectro(40, 1.6, 1, 40), espectro(50, 1.0, 6, 120), espectro(60, .4, 30, 200); poro = s(1.7, 2.6, espectro(70, .5, 14, 60)); golpe = s(1.0, 2.2, espectro(77, .9, 8, 30))
h = .10 * a + .10 * b + .05 * c - .42 * poro - .14 * golpe
C = lin('#a98a7d')[None, None] * (1 + .10 * a[..., None] + .07 * b[..., None] + .035 * c[..., None]); C = mezcla(C, '#857a73', .55 * s(-.2, 1.6, espectro(81, 1.8, 1, 20))); C = mezcla(C, '#5f534c', .55 * poro + .16 * golpe)
guarda_color('cantera', C); guarda_normal('cantera', normal_de(h, 1.6)); guarda('cantera_orm', np.stack([1 - .4 * poro - .12 * golpe, np.clip(.88 + .03 * b + .05 * poro, 0, 1), np.zeros_like(a)], 2))

# ---------------------------------------------------------------- placa: tres hojas con letra realzada
W, H = 1024, 456; k = 4; im = Image.new('L', (W * k, H * k), 0); d = ImageDraw.Draw(im)
try: F = lambda t: ImageFont.truetype('/System/Library/Fonts/Supplemental/Georgia Bold.ttf', int(t * k))
except OSError: F = lambda t: ImageFont.load_default(int(t * k))
TEXTO = ['A LOS CONSTRUCTORES DE LA CIUDAD', '', 'LOS HABITANTES DE LA CIUDAD DE MORELIA', 'ERIGEN, LLENOS DE GRATITUD Y ORGULLO,', 'ESTE MONUMENTO DEDICADO A', 'LA MEMORIA DE LOS CONSTRUCTORES DE', 'GUAYANGAREO-VALLADOLID-MORELIA,', 'MONUMENTAL Y HERMOSA URBE,', 'URDIMBRE DE PIEDRA Y CULTURA', 'QUE HEMOS HEREDADO,', 'Y A LA QUE SU MÁS PRECLARO HIJO,', 'JOSÉ MA. MORELOS, LA LLAMARA', '"EL JARDÍN DE LA NUEVA ESPAÑA"']
y = 24
for i, t in enumerate(TEXTO):
    if t: d.text((W * k / 2, y * k), t, font=F(23 if i == 0 else 19.5), fill=255, anchor='mt')
    y += 34 if i == 0 else (6 if not t else 33)
r = np.random.default_rng(2)        # listas laterales: en las fotos no se leen, van como renglones sin letra
for x0 in (26, 794):
    y = 30
    while y < H - 24:
        x = x0; fin = x0 + r.uniform(140, 204)
        if r.random() < .10: y += 13; continue
        while x < fin:
            w = r.uniform(9, 34); d.rectangle([x * k, y * k, min(x + w, fin) * k, (y + 5.5) * k], fill=170); x += w + 5
        y += 12.5
let = np.asarray(im.resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
X = np.tile(np.arange(W), (H, 1)); junta = np.exp(-((X - 250) / 5.) ** 2) + np.exp(-((X - 774) / 5.) ** 2); na = cv2.resize(fractal(1024, 8, 90, 6), (W, H)); nb = cv2.resize(fractal(1024, 128, 95, 3), (W, H))
hp = cv2.GaussianBlur(let, (0, 0), .9) * 1.3 - junta * 1.5 + na * .5
C = lin('#3a3733')[None, None] * (.75 + .5 * na[..., None]); C = mezcla(C, '#b39a6c', np.clip(let * (.62 + .5 * nb), 0, .95)); C = mezcla(C, '#8f8c84', .55 * np.clip(junta, 0, 1) * s(.4, .55, nb) + .25 * s(.60, .72, na))
C = mezcla(C, '#1f1d1b', .5 * np.clip(cv2.GaussianBlur(let, (0, 0), 3) - let, 0, 1))
guarda_color('placa', C); guarda_normal('placa', normal_de(hp, 1.5)); guarda('placa_orm', np.stack([np.ones_like(let), np.clip(.50 - .14 * let + .25 * (na - .5) + .2 * junta, .25, .95), np.clip(.65 + .3 * let - .6 * junta, 0, 1)], 2))
FACTOR['escala'] = ESCALA; json.dump(FACTOR, open(f'{sal}/factor.json', 'w')); print(FACTOR)
