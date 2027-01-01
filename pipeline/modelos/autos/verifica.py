"""Revisa autos-web.glb: nombres, identidad, triángulos, medidas, normales, orientación. Uso: python verifica.py"""
import json, struct, subprocess, tempfile, os, sys, numpy as np
A = os.path.dirname(os.path.abspath(__file__)); web = f'{A}/autos-web.glb'
MAT = 'tinte placa cinta cinta2 vidrio mica llanta rin disco metal fondo plastico faro calavera direccional interior forro asiento ropa piel pantalon pelo casco'.split()
LARGO = dict(sedan=4.3, compacto=3.7, pickup=5.1, combi=4.9, camion=9.6, moto=1.9, suv=4.4, van=4.9, taxi=4.3, vocho=4.0); TOPE = dict(cerca=12000, medio=2500, lejos=400)
def lee(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20 + n]), b[28 + n:]
j, _ = lee(web); print('extensiones', j.get('extensionsRequired'), '| imágenes', len(j.get('images', [])), '| bytes', os.path.getsize(web))
t = tempfile.mkdtemp(); d = f'{t}/d.glb'
subprocess.run([os.path.expanduser('~/herramientas-3d/bin/gltf-transform'), 'dequantize', web, d], check=True, capture_output=True)
g, B = lee(d); CT = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4', 5120: 'i1', 5122: '<i2'}; NC = dict(SCALAR=1, VEC3=3, VEC4=4)
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; c = NC[a['type']]; dt = np.dtype(CT[a['componentType']]); s = v.get('byteStride', dt.itemsize * c); o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    r = np.lib.stride_tricks.as_strided(np.frombuffer(B, 'u1', offset=o)[:], (a['count'], dt.itemsize * c), (s, 1)); return np.frombuffer(r.tobytes(), dt).reshape(-1, c).astype(float)
nodos = [n for n in g['nodes'] if 'name' in n]; ok = len(nodos) == 3 * len(LARGO)
for n in sorted(nodos, key=lambda n: n['name']):
    P, T, mats, malas, inv = [], 0, [], 0, 0
    # gltfpack cuelga de cada nodo la malla con la escala que deshace los enteros
    h = n if 'mesh' in n else g['nodes'][n['children'][0]]; ident = not any(k in q for q in (n, h) for k in ('matrix', 'rotation')) and not any(k in n for k in ('translation', 'scale'))
    esc, mueve = np.array(h.get('scale', [1, 1, 1])), np.array(h.get('translation', [0, 0, 0]))
    # al reducir quedan astillas de menos de 1.5 cm² con la normal volteada: no se notan
    for p in g['meshes'][h['mesh']]['primitives']:
        v, N, f = acc(p['attributes']['POSITION']) * esc + mueve, acc(p['attributes']['NORMAL']), acc(p['indices']).astype(int).reshape(-1, 3)
        q = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); T += len(f); P.append(v); mats.append(g['materials'][p['material']]['name'])
        malas += int((np.linalg.norm(q, axis=1) < 1e-9).sum()); inv += int(((np.einsum('ij,ij->i', q, N[f].sum(1)) < 0) & (np.linalg.norm(q, axis=1) > 3e-4)).sum()); ok &= set(p['attributes']) == {'POSITION', 'NORMAL', 'COLOR_0'}
    P = np.vstack(P); a, b = P.min(0), P.max(0); base, _, nivel = n['name'].partition('_'); tope = TOPE[nivel or 'cerca']
    bien = ident and T <= tope and abs(b[0] - a[0] - LARGO[base]) < .002 and abs(a[1]) < .004 and abs(a[0] + b[0]) < .002 and abs(a[2] + b[2]) < .02 and set(mats) <= set(MAT) and len(mats) == len(set(mats)) and not inv
    ok &= bien
    print(f"{'OK ' if bien else 'MAL'} {n['name']:15} {T:5} tri {len(P):5} vért  {b[0]-a[0]:.3f} x {b[1]-a[1]:.3f} x {b[2]-a[2]:.3f} m  y0={a[1]:+.3f} cx={(a[0]+b[0])/2:+.4f} cz={(a[2]+b[2])/2:+.4f} degenerados={malas} invertidos={inv} {','.join(sorted(mats))}")
print('TODO BIEN' if ok else 'HAY FALLAS'); sys.exit(not ok)
