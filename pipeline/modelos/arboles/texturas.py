"""Junta lo horneado en arreglos KTX2 con sus propios mipmaps, que conservan cuánto cubre el follaje para que de lejos no se desvanezca.
python texturas.py racimos TRABAJO CORTEZA SALIDA   después de racimos.py; también deja TRABAJO/capa_*.png para hornea.py
python texturas.py lejos TRABAJO SALIDA             después de hornea.py
«luz»: tono (0.5 es el promedio, al cuadrado; la corteza de lejos va sin azul) y recorte. «nor»: inclinación en x y en y."""
import os, subprocess, sys
import cv2, numpy as np
MODO, T, *RESTO = sys.argv[1:]; SALIDA = RESTO[-1]; CORTE, TOKTX = .4, os.path.expanduser('~/herramientas-3d/bin/toktx')
CAPAS = ['fresno', 'laurel', 'ralo', 'flor', 'cipres', 'palma', 'tupido', 'corteza']
ESPECIES = ['fresno', 'laurel', 'alto', 'jacaranda', 'cipres', 'palma', 'podado', 'seto']
lee = lambda f: (lambda a: a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255))(cv2.imread(f, cv2.IMREAD_UNCHANGED))
mitad = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, -1).mean((1, 3))
def baja(rgb, a, lado):
    """Reduce por áreas, pesando el color por su recorte."""
    x = np.dstack([rgb * a[..., None], a])
    while x.shape[0] > lado: x = mitad(x)
    return x[..., :3] / np.maximum(x[..., 3:], 1e-4), x[..., 3]
def rellena(rgb, a):
    """Extiende el color hacia lo transparente, para que la orilla no jale negro."""
    piso = [np.dstack([rgb * a[..., None], a])]
    while piso[-1].shape[0] > 1: piso.append(mitad(piso[-1]))
    f = piso[-1][..., :3] / max(piso[-1][0, 0, 3], 1e-4)
    for p in piso[-2::-1]: f = f.repeat(2, 0).repeat(2, 1); k = np.clip(p[..., 3:] * 3, 0, 1); f = f * (1 - k) + k * p[..., :3] / np.maximum(p[..., 3:], 1e-4)
    return f
def cubre(a, meta):
    """Escala el recorte hasta que la parte visible sea la misma que en el nivel grande."""
    if meta < .004 or meta > .996: return a
    lo, hi = .2, 8.
    for _ in range(18): k = (lo + hi) / 2; lo, hi = (k, hi) if (np.clip(a * k, 0, 1) > CORTE).mean() < meta else (lo, k)
    return np.clip(a * (lo + hi) / 2, 0, 1)
def niveles(rgb, a, cuadros, minimo):
    """Mipmaps: el recorte se ajusta en cada cuadro de la hoja."""
    sal = []; base = [[(a[y::1][:a.shape[0] // cuadros, x:x + a.shape[1] // cuadros] > CORTE).mean() for x in range(0, a.shape[1], a.shape[1] // cuadros)] for y in range(0, a.shape[0], a.shape[0] // cuadros)]
    x = np.dstack([rgb * a[..., None], a])
    while True:
        c, k = x[..., :3] / np.maximum(x[..., 3:], 1e-4), x[..., 3].copy(); w = k.shape[0] // cuadros
        if sal:
            for j in range(cuadros):
                for i in range(cuadros): s = np.s_[j * w:(j + 1) * w, i * w:(i + 1) * w]; k[s] = cubre(k[s], base[j][i])
        sal.append((rellena(c, x[..., 3]), k))
        if w <= minimo: return sal
        x = mitad(x)
def ktx(nombre, capas, calidad):
    fs = []
    for i, ns in enumerate(capas):
        for j, img in enumerate(ns): f = f'{T}/{nombre}-{i}-{j}.png'; cv2.imwrite(f, (np.clip(img, 0, 1) * 255).round().astype(np.uint8)); fs.append(f)
    sal = f'{SALIDA}/{nombre}.ktx2'; subprocess.run([TOKTX, '--t2', '--encode', 'etc1s', '--clevel', '3', '--qlevel', str(calidad), '--assign_oetf', 'linear', '--target_type', 'RGBA', '--layers', str(len(capas)), '--levels', str(len(capas[0])), '--mipmap', sal, *fs], check=True); print(sal, os.path.getsize(sal) // 1024, 'KB'); [os.remove(f) for f in fs]
gris = lambda v, a: np.dstack([v, v, v, a])
def arreglos(nombre, capas, lado, lado_nor, cuadros, q, qn):
    """capas: (tono, normal BGR, recorte). El verde y el azul de la normal van como en web/src/arboles.ts: x en color, y en alfa."""
    for sufijo, d in (('', 1), ('-chico', 2)):
        L, N = [], []
        for v, n, a in capas:
            L.append([np.dstack([c, k]) for c, k in niveles(*baja(v, a, lado // d), cuadros, 4)])
            N.append([gris(c[..., 2], c[..., 1]) for c, _ in niveles(*baja(n, a, lado_nor // d), cuadros, 4)])
        ktx(nombre + sufijo, L, q); ktx(f'{nombre}-nor{sufijo}', N, qn)

if MODO == 'racimos':
    capas = []
    for n in CAPAS:
        if n == 'corteza':
            d, m = lee(RESTO[0] + '_diff.jpg'), lee(RESTO[0] + '_nor.jpg'); v = (d ** 2.2) @ [.07, .71, .22]; a = np.ones_like(v)
        else:
            d, m = lee(f'{T}/racimo_{n}_luz.png'), lee(f'{T}/racimo_{n}_nor.png'); a = d[..., 3]; v = d[..., 1]; m = m[..., :3]
            # El tupido no deja huecos: debajo hay más hojas, a la sombra
            if n == 'tupido': v = v * a + .3 * (v * a).sum() / a.sum() * (1 - a); m = m * a[..., None] + np.array([1, .5, .5]) * (1 - a[..., None]); a = np.ones_like(a)
        v = .5 * np.sqrt(np.clip(v / ((v * a).sum() / a.sum()), 0, 4)); capas.append((np.dstack([v] * 3).astype(np.float32), m.astype(np.float32), a.astype(np.float32)))
        cv, ca = baja(np.dstack([v] * 3), a, 512); cv2.imwrite(f'{T}/capa_{n}.png', (np.dstack([rellena(cv, ca), ca]).clip(0, 1) * 255).astype(np.uint8))
        print(n, 'cubre', round(float((ca > CORTE).mean()), 2))
    arreglos('racimos', capas, 512, 256, 1, 150, 110)
else:
    capas = []
    for n in ESPECIES: d, m = lee(f'{T}/lejos_{n}_luz.png'), lee(f'{T}/lejos_{n}_nor.png'); capas.append((d[..., :3], m[..., :3], d[..., 3]))
    arreglos('lejos', capas, 1024, 512, 8, 110, 80)
