"""Texturas del bronce:  python patina.py <estatua> <tono: verde|oscuro|pardo> <carpeta>   -> bronce_<estatua>_{color,normal,orm}.png y factor_<estatua>.json
Color casi gris con el tono en baseColorFactor y relieve exagerado con escala .4: así ETC1S no deja cuadros sobre el metal (ver ../constructores/texturas.py)."""
import sys, json
import numpy as np, cv2
que, tono, sal = sys.argv[1:4]; ESCALA = .4
lin = lambda h: (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255).astype(np.float32)
s = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
LADO = {'color': 896, 'normal': 1536, 'orm': 768}      # lo que se publica; se hornea al doble
def guarda(n, x): x = cv2.resize(x.astype(np.float32), (LADO[n],) * 2, interpolation=cv2.INTER_AREA) if LADO[n] < x.shape[0] else x; cv2.imwrite(f'{sal}/bronce_{que}_{n}.png', (np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1])
def ruido(n, celda, sem): g = np.pad(np.random.default_rng(sem).random((celda, celda)).astype(np.float32), 2, mode='wrap'); k = n // celda; return cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)[2 * k:2 * k + n, 2 * k:2 * k + n]
def fractal(n, celda, sem, oct=4): return sum(ruido(n, min(n // 2, celda * 2 ** i), sem + i) * .5 ** i for i in range(oct)) / sum(.5 ** i for i in range(oct))

z = np.load(f'{sal}/horno_{que}.npz'); N, A, D = (z[t].astype(np.float32)[..., :3] for t in ('NORMAL', 'AO', 'EMIT')); A = A[..., 0]; T = N.shape[0]; m = np.zeros((T, T), np.uint8)
for k in z.files:
    if k.startswith('uv_'):
        t = z[k].copy(); t[..., 1] = 1 - t[..., 1]
        for q in np.round((t * T - .5) * 256).astype(np.int32): cv2.fillConvexPoly(m, q, 1, lineType=cv2.LINE_8, shift=8)
M = (m > 0) & (np.abs(N).sum(2) > .05); print(que, 'cubre', round(M.mean(), 3), 'fallos', int(((m > 0) & ~M).sum()))
dist, lab = cv2.distanceTransformWithLabels((~M).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(M); idx = np.zeros(lab.max() + 1, int); idx[lab[ys, xs]] = np.arange(len(ys)); q = idx[lab]; f = lambda x: x[ys[q], xs[q]]; N, A, D = f(N), f(A), f(D)
v = N * 2 - 1; malo = np.clip((.45 - v[..., 2]) / .35, 0, 1)[..., None]; v = v * (1 - malo) + np.array([0, 0, 1], np.float32) * malo; v /= np.linalg.norm(v, axis=2, keepdims=True); N = v * .5 + .5      # normales que el rayo tomó de otra superficie
lejos = np.clip((dist - 7) / 4, 0, 1); N = N * (1 - lejos[..., None]) + np.array([.5, .5, 1], np.float32) * lejos[..., None]; cur, arriba, alto = D[..., 0], D[..., 1], D[..., 2]; A = cv2.GaussianBlur(A, (0, 0), 1.1); G = N.copy()
for _ in range(2): G = cv2.bilateralFilter(G, 9, .14, 3.)
grano = ((N - G)[..., 0] - (N - G)[..., 1]) * (1 - lejos); N = G
n1, n2, n3 = fractal(T, 8, 1, 5), fractal(T, 64, 9, 4), fractal(T, 256, 20, 2); canto = s(.60, .92, cur + (n2 - .5) * .22); hondo = s(.44, .16, cur + (n2 - .5) * .15); sombra = 1 - s(.15, .75, A)
base, gris, sucio, verdin, vivo = {'verde': ('#4b5049', '#5d6963', '#23261f', '#6a8274', '#8f9488'), 'oscuro': ('#3b3632', '#4b4a46', '#191715', '#56645a', '#7d746a'), 'pardo': ('#564e46', '#676560', '#26221e', '#66756a', '#9a9082')}[tono]
mezcla = lambda C, c, k: C * (1 - k[..., None]) + lin(c) * k[..., None]
C = lin(base)[None, None] * (.80 + .42 * n1[..., None]) + (n2[..., None] - .5) * .04; C = mezcla(C, gris, .45 * s(.46, .7, n1)); C = mezcla(C, sucio, np.clip(hondo * .72 + sombra * .5, 0, .86)); C = mezcla(C, verdin, (.42 if tono == 'verde' else .2) * s(.5, .66, n1 * .6 + n2 * .4) * (.45 + .55 * hondo) * (1 - sombra * .5))
C = mezcla(C, verdin, (.30 if tono == 'verde' else .12) * s(.75, .98, arriba) * s(.4, .6, n2)); C = mezcla(C, vivo, canto * (.55 if tono == 'verde' else .5)); C *= np.clip(.97 + .06 * n3 + 1.0 * grano, .7, 1.35)[..., None]
metal = np.clip(.60 + .32 * canto - .36 * hondo - .20 * sombra - .15 * s(.5, .7, n1), 0, 1); rug = np.clip(.47 + .24 * (n1 - .5) + .06 * hondo - .05 * canto, .28, .9); C = C * (1 - lejos[..., None]) + lin(base) * lejos[..., None]; A, rug, metal = (x * (1 - lejos) + y * lejos for x, y in ((A, .9), (rug, .5), (metal, .6)))
C = C * {'verde': 1.55, 'oscuro': 1.15, 'pardo': 1.45}[tono]; metal = metal * .86; L = np.clip(C, 0, 1); L = np.where(L <= .04045, L / 12.92, ((L + .055) / 1.055) ** 2.4); w = L[M]; me = w.mean(0); F = np.minimum(me * (np.percentile(w, 99.5, axis=0) / me).max(), 1); L = np.clip(L / F, 0, 1); guarda('color', np.where(L <= .0031308, L * 12.92, 1.055 * L ** (1 / 2.4) - .055))
v = N * 2 - 1; v[..., :2] /= ESCALA; v /= np.linalg.norm(v, axis=2, keepdims=True); guarda('normal', v * .5 + .5); guarda('orm', np.stack([np.clip(A * 1.05, 0, 1), rug, metal], 2))
json.dump(dict(factor=F.tolist(), escala=ESCALA), open(f'{sal}/factor_{que}.json', 'w')); print('PATINA', que, F)
