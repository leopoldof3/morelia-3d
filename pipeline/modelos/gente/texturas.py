#!/usr/bin/env python3
"""Etapa 3: texturas.py <carpeta>  -> gente_color.png y gente_normal.png, con lo horneado de las ocho personas.
El color multiplica al tinte de cada quien: va entre GANANCIA para que quepan las partes más claras que él, y ya trae la oclusión."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

ORDEN = ('joven', 'mayor', 'senora', 'muchacha', 'senor', 'abuela', 'nino', 'estudiante')
GANANCIA, T1, T2 = 1.5, 1024, 256
sal = sys.argv[1]; C = np.zeros((2 * T1 + T2, 4 * T1, 3), np.float32); N = np.zeros_like(C)


def rellena(x, hay):
    """Lo vacío toma el color del borde más cercano, para que las copias reducidas no se manchen"""
    i = distance_transform_edt(~hay, return_distances=False, return_indices=True); return x[i[0], i[1]]


for k, n in enumerate(ORDEN):
    h = np.load(f'{sal}/horno_{n}.npz')
    for q, t, (x, y) in (('baja', T1, (k % 4 * T1, k // 4 * T1)), ('medio', T2, (k * T2, 2 * T1))):
        c, a, m = (h[f'{q}_{j}'].astype(np.float32) for j in ('EMIT', 'AO', 'NORMAL')); hay = c[..., 3] > .5; ao = np.clip(a[..., :3], 0, 1) ** 1.15
        C[y:y + t, x:x + t] = rellena(np.clip(c[..., :3] * (.38 + .62 * ao) / GANANCIA, 0, 1), hay); v = m[..., :3] * 2 - 1; v[~hay] = (0, 0, 1); v /= np.linalg.norm(v, axis=2, keepdims=True).clip(1e-6); N[y:y + t, x:x + t] = rellena(v * .5 + .5, hay)
N[2 * T1:, 8 * T2:] = (.5, .5, 1)
s = np.where(C <= .0031308, C * 12.92, 1.055 * C.clip(1e-6) ** (1 / 2.4) - .055)
for a, x in (('color', s), ('normal', N)): Image.fromarray((x * 255 + .5).clip(0, 255).astype(np.uint8)).save(f'{sal}/gente_{a}.png')
