"""Lista de nodos: nombre -> función que lo construye y ajustes de cierre (oclusión)."""
from comun import *
import piedra, metal
try: import papiro
except ImportError: papiro = None
NODOS = {'ancla': (metal.ancla, dict(angulo=50)), 'obelisco': (piedra.obelisco, dict(ao=.6, poda=True)), 'bolardo': (piedra.bolardo, dict(dist=.4)), 'cadena': (metal.cadena, dict(ao=0, angulo=80)), 'cadena_larga': (metal.cadena_larga, dict(ao=0, angulo=80)),
         'roja': (metal.roja, dict(dist=2, poda=True)), 'laminas': (piedra.laminas, dict(dist=2.5, angulo=40)), 'fuente': (piedra.fuente, dict(dist=.8, angulo=50, poda=True)), 'hexagonal': (metal.hexagonal, dict(dist=1.5, angulo=38, poda=True)), 'busto': (metal.columna, dict(dist=.5, angulo=40)), 'pedestal': (metal.pedestal, dict(poda=True)),
         'eme': (metal.eme, dict(dist=2, ao=.4)), 'domo': (metal.domo, dict(ao=0, angulo=70)), 'serpentina': (metal.serpentina, dict(ao=0, angulo=70)), 'mesa': (metal.mesa, dict(poda=True)), 'banca': (metal.banca, dict(poda=True)), 'bolardito': (metal.bolardito, dict(ao=.3, angulo=40))}
if papiro: NODOS.update({n: (getattr(papiro, n), dict(dist=2., angulo=1)) for n in ('mariposa', 'buho', 'xolo')})


def construye(n):
    out = []
    for L in (False, True):
        N = Nodo(n, L); f, k = NODOS[n]; f(N); out.append(N.cierra(**{**k, **({'ao': k.get('ao', .55) * .8, 'rayos': 16} if L else {})}))
    return out
