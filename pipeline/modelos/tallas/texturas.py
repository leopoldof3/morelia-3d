"""Junta los relieves de relieves.py en web/public/pbr/tallas*.ktx2:  python texturas.py <carpeta> <salida>
Dos arreglos con una capa por talla, porque ETC1S solo guarda bien dos canales sueltos: tallas trae la inclinación (RGB = x, A = y) y tallas-luz, a la mitad de tamaño, la altura (RGB) y la luz de los huecos (A).
El primer renglón es v = 0. Con --vista deja una hoja iluminada en <carpeta>/vista.png."""
import os, subprocess, sys
import cv2, numpy as np
T, SAL = sys.argv[1:3]; RDO = os.environ.get('RDO', '2'); TOKTX = os.path.expanduser(os.environ.get('HERRAMIENTAS', '~/herramientas-3d') + '/bin/toktx')
# En el orden de Talla en web/src/talla.ts, con ancho y alto del lienzo
CAPAS = [('hojas', 1, 1), ('friso', 1.3, 1), ('tablero', 1, 6), ('estrias', 1, 6), ('cristo', 3.1, 5.2), ('adoracion', 2.6, 2.85), ('escudo', 1, 1.2), ('puerta', 1, 2.13), ('concha', 1.6, 1), ('reyes', 2.6, 2.85), ('capitel', 1.2, 1)]
mitad = lambda a: a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2, -1).mean((1, 3))
A, B, V = [], [], []
for n, w, h in CAPAS:
    d = np.load(f'{T}/capa_{n}.npz'); x, y = d['nx'], d['nz']; z = np.sqrt(np.clip(1 - x * x - y * y, .03, 1)); k = min(w, h)
    # El visor supone la pieza cuadrada en UV: la inclinación del lado largo se guarda agrandada
    p = np.dstack([x * w / k, y * h / k, z]); p /= np.linalg.norm(p, axis=2, keepdims=True); al, ao = d['alto'], cv2.bilateralFilter(np.clip(d['ao'], 0, 1).astype(np.float32), 0, .16, 2.2)
    # Las portadas viven a la sombra, donde la normal casi no se nota: el hueco lleva cargada la mano y algo de la luz que baja del cielo. La puerta y las molduras, menos
    ao = np.clip(ao ** (1.15 if n in ('hojas', 'friso', 'capitel') else 1.5) * (.9 + .45 * y), 0, 1) if n not in ('puerta', 'tablero', 'estrias') else ao ** .8
    # El grano del barro y del muestreo pesa el doble y a un metro no se ve; altura y sombra van más suaves porque nadie lee su filo
    p = cv2.bilateralFilter(p.astype(np.float32), 0, float(os.environ.get('BC', .22)), float(os.environ.get('BS', 1.6))); al, ao = (cv2.GaussianBlur(c.astype(np.float32), (0, 0), 1.6) for c in (al, ao))
    A.append(np.dstack([p[..., :1] * .5 + .5, p[..., 1:2] * .5 + .5])); B.append(np.dstack([al, ao]))
    g = np.dstack([x, y, z]); s = np.array([-.55, .6, .58]); luz = np.clip((g @ s) / np.linalg.norm(s), 0, 1); v = (.25 + .85 * luz) * (.3 + .7 * np.clip((ao - .12) / .66, 0, 1)) * (.8 + .34 * al); V.append(cv2.resize(v[::-1], (int(560 * min(1, w / h)), int(560 * min(1, h / w))), interpolation=cv2.INTER_AREA))
if '--vista' in sys.argv:
    f = lambda L: np.hstack([np.pad(v, ((0, 560 - v.shape[0]), (0, 10))) for v in L]); a, b = f(V[:6]), f(V[6:]); W = max(a.shape[1], b.shape[1]); cv2.imwrite(f'{T}/vista.png', np.vstack([np.pad(q, ((0, 0), (0, W - q.shape[1]))) for q in (a, b)]).clip(0, 1) * 235)
TAM = [('', A, 1024, 'Q', 110), ('-luz', B, 512, 'QL', 90), ('-chico', A, 512, 'QC', 80), ('-luz-chico', B, 256, 'QLC', 70)]
for suf, capas, lado, var, q in TAM:
    fs, niveles = [], int(np.log2(lado)) + 1
    for i, m in enumerate(capas):
        while m.shape[0] > lado: m = mitad(m)
        for j in range(niveles): f = f'{T}/t{suf}-{i}-{j}.png'; cv2.imwrite(f, (np.clip(np.dstack([m[..., 0]] * 3 + [m[..., 1]]), 0, 1) * 255).round().astype(np.uint8)); fs.append(f); m = mitad(m) if m.shape[0] > 1 else m
    out = f'{SAL}/tallas{suf}.ktx2'; subprocess.run([TOKTX, '--t2', '--encode', 'etc1s', '--clevel', '3', '--qlevel', os.environ.get(var, str(q)), '--endpoint_rdo_threshold', RDO, '--selector_rdo_threshold', RDO, '--assign_oetf', 'linear', '--target_type', 'RGBA', '--layers', str(len(capas)), '--levels', str(niveles), '--mipmap', out, *fs], check=True); print(out, os.path.getsize(out) // 1024, 'KB'); [os.remove(f) for f in fs]
