#!/usr/bin/env python3
"""Renglones para construye.sh: estatua tono pieza archivo cerca lejos silueta; el renglón con = cierra la estatua"""
import sys, types
class Nada:
    def __getattr__(s, _): return lambda *a: s
    def __matmul__(s, _): return s
sys.modules['mathutils'] = types.SimpleNamespace(Matrix=Nada()); sys.dont_write_bytecode = True
from estatuas import ESTATUAS, SILUETA
for e, d in ESTATUAS.items():
    if sys.argv[1:2] in ([], ['']) or e in sys.argv[1].split(','):
        for p, (arch, n1, n2, *_) in d['piezas'].items(): print(e, d['tono'], p, arch, n1, n2, SILUETA.get(p, '-'))
        print(e, d['tono'], '=')
