"""blender -b -P alta.py -- <carpeta> <figura> [...]   -> <carpeta>/alta_<figura>.blend"""
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gente import *
sal, *que = sys.argv[sys.argv.index('--') + 1:]
for n in que:
    t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); a = funde(*GENTE[n](), .0032 if n in SANTOS else .0045); a.name = a.data.name = 'alta_' + n; c = coords(a.data)
    print('ALTA', n, len(a.data.polygons), c.min(0).round(3), c.max(0).round(3), round(time.time() - t, 1), flush=True); bpy.data.libraries.write(f'{sal}/alta_{n}.blend', {a}, compress=True)
