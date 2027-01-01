"""Baja de Poly Haven (CC0) los árboles de donde salen los ramitos y la corteza.  python fuentes.py CARPETA"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
F = sys.argv[1]
abre = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=100).read()
def trae(a):
    u, p = a
    if os.path.exists(p): return
    os.makedirs(os.path.dirname(p), exist_ok=True); open(p + '.x', 'wb').write(abre(u)); os.rename(p + '.x', p)
t = []
for i in ('tree_small_02', 'island_tree_02', 'jacaranda_tree'):
    f = json.loads(abre('https://api.polyhaven.com/files/' + i))['blend']['2k']['blend']; t.append((f['url'], f'{F}/{i}/{i}.blend'))
    for k, v in f.get('include', {}).items(): assert '..' not in k and not k.startswith('/'); t.append((v['url'], f'{F}/{i}/{k}'))
d = json.loads(abre('https://api.polyhaven.com/files/bark_brown_02'))
t += [(d[k]['1k']['jpg']['url'], f'{F}/corteza_{s}.jpg') for k, s in (('Diffuse', 'diff'), ('nor_gl', 'nor'))]
with ThreadPoolExecutor(6) as e: list(e.map(trae, t))
