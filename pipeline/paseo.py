"""Calzada de San Diego (Fray Antonio de San Miguel): andador entre bancas corridas, arbolado y luces.

Todo se mide sobre su eje de OSM (way 610322523): `s` metros desde el arco del acueducto hacia el
Santuario y `t` metros hacia la calle del norte. El reparto en seis bancas por lado está documentado;
la posición de los pasos y las medidas de la sección se estimaron con fotos.
"""
import math
import random

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ORIGEN, FIN = (1067.0, 36.0), (1464.0, -148.0)
LARGO = math.dist(ORIGEN, FIN)
U = ((FIN[0] - ORIGEN[0]) / LARGO, (FIN[1] - ORIGEN[1]) / LARGO)
N = (-U[1], U[0])
ANDADOR, PARQUE, REMATE, CALLE = 610322523, 550817448, 184131532, "Calle Fray Antonio de San Miguel"
SUR, NORTE = -4.1, 2.7  # cantos del asiento que dan al andador
FONDO = 0.95  # asiento y respaldo
PASOS = [80, 160, 239, 296, 353]  # a la altura de las calles que llegan
INICIO, TERMINO, PASO = 7, 431, 2.8
CASAS = 88  # desde aquí hay fachadas al sur; antes, el jardín junto al acueducto
ESTELA = (45.9, -8.6)

mundo = lambda s, t: (ORIGEN[0] + U[0] * s + N[0] * t, ORIGEN[1] + U[1] * s + N[1] * t)


def local(p):
    dx, dy = p[0] - ORIGEN[0], p[1] - ORIGEN[1]
    return dx * U[0] + dy * U[1], dx * N[0] + dy * N[1]


def banda(s0, s1, t0, t1):
    return Polygon([mundo(s0, t0), mundo(s1, t0), mundo(s1, t1), mundo(s0, t1)])


def calle_norte(ids, ps):
    """La calle vecina, apartada del andador para que pase por el arco de junto."""
    sal_i, sal_p = [], []
    for i, p in zip(ids, ps):
        s, _ = local(p)
        if 0 < s < 20:
            for k, q in enumerate([(1, 7.8), (15, 6.2), (50, 6.8), (110, 7.4)]):
                sal_i.append(i if k == 0 else -k)
                sal_p.append(mundo(*q))
        else:
            sal_i.append(i)
            sal_p.append(p)
    return sal_i, sal_p


ancho = banda(5, LARGO, SUR - FONDO - 0.3, NORTE + FONDO + 0.35)  # donde no entra la calle
tramos = list(zip([INICIO] + [p + PASO / 2 for p in PASOS], [p - PASO / 2 for p in PASOS] + [TERMINO]))
huellas = unary_union([banda(a, b, *t) for a, b in tramos for t in ((NORTE, NORTE + FONDO), (SUR - FONDO, SUR))])


def superficies(calzada, macizo, parque, remate):
    """Losas del andador, empedrado de las franjas arboladas, acera de las casas y jardín."""
    fuera = lambda g: g.difference(calzada.buffer(0.22))
    losas = fuera(unary_union([banda(-1, LARGO, SUR - FONDO, NORTE + FONDO), remate, banda(6, 32, -12, SUR - FONDO).intersection(parque)]))
    empedrado = fuera(unary_union([banda(8, LARGO - 2, NORTE + FONDO, 7.5), banda(CASAS, LARGO - 2, -9.2, SUR - FONDO)])).difference(losas)
    acera = fuera(unary_union([banda(CASAS, LARGO, -12.6, -9.2), banda(LARGO - 2, LARGO + 14, -17, 7.5)])).difference(macizo).difference(unary_union([losas, empedrado]))
    jardin = fuera(parque.intersection(banda(-20, CASAS, -40, SUR - FONDO))).difference(losas)
    return losas, empedrado, acera, jardin


zona = banda(-3, LARGO + 2, -12.6, 7.5)


def arbolado(calzada, semilla=1732):
    """Hilera de árboles detrás de cada banca, con otra más rala junto a las casas."""
    r, arboles = random.Random(semilla), []
    for t, desde, cada in ((NORTE + FONDO + 0.6, 20, 6.4), (SUR - FONDO - 0.9, 22, 6.4), (SUR - FONDO - 3.1, CASAS + 6, 15)):
        s = desde
        while s < TERMINO + 2:
            p = mundo(s, t + r.uniform(-0.12, 0.3) * (-1 if t < 0 else 0.4))
            if all(abs(s - g) > 2.3 for g in PASOS) and calzada.distance(Point(p)) > 0.2 and math.dist((s, t), ESTELA) > 4 and all(math.dist(p, a[:2]) > 3.4 for a in arboles):
                arboles.append([round(p[0], 1), round(p[1], 1), round(r.uniform(9.5, 13.5), 1)])
            s += cada * r.uniform(0.82, 1.2)
    return arboles


def faroles(arboles):
    """Alternados, detrás del respaldo y mirando al andador."""
    sal = []
    for k, s in enumerate(range(16, int(TERMINO), 13)):
        lado = 1 if k % 2 else -1
        t = NORTE + FONDO + 0.35 if lado > 0 else SUR - FONDO - 0.45
        libre = [d for d in (0, 1.5, -1.5, 2.6, -2.6) if all(math.dist(mundo(s + d, t), a[:2]) > 1.4 for a in arboles) and all(abs(s + d - g) > 1.8 for g in PASOS)]
        if libre:
            p = mundo(s + libre[0], t)
            sal.append([round(p[0], 1), round(p[1], 1), round(math.atan2(-N[1] * lado, -N[0] * lado), 2)])
    return sal


def datos(arboles):
    p2 = lambda s, t: [round(v, 2) for v in mundo(s, t)]
    return dict(
        # Cada banca va de un punto a otro por el canto del asiento; el respaldo queda a la izquierda de la marcha
        bancas=[[*p2(a, NORTE), *p2(b, NORTE)] for a, b in tramos] + [[*p2(b, SUR), *p2(a, SUR)] for a, b in tramos],
        fresnos=arboles, estela=p2(*ESTELA),
        bolardos=[p2(3.2, t) for t in (-1.3, 0.5, 2.3)] + [p2(TERMINO + 3, t) for t in (-3.6, -1.7, 0.3, 2.2)],
        luces=[[*p2(s, NORTE + FONDO + 0.6), *p2(s + 1.5, SUR - FONDO - 0.9)] for s in range(24, int(TERMINO), 8)])
