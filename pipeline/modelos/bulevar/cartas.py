"""Reparto del atlas «pintado» (2048): cada carta es una proyección plana en metros, igual para las dos mitades simétricas.
carta -> (x, y de la esquina inferior izquierda en px, u0, v0, ancho, alto en m)"""
T, PXM = 2048, 282.
CARTAS = {'mariposa_frente': (6, 6, 0, 0, 2.26, 3.10), 'mariposa_atras': (650, 6, 0, 0, 2.26, 3.10), 'buho_frente': (1294, 6, 0, 0, 1.33, 3.10), 'buho_atras': (1676, 6, 0, 0, 1.31, 3.10),
          'xolo_lado': (6, 892, -1.56, 0, 3.20, 2.82), 'buho_lado': (918, 892, -1.0, 0, 2.05, 3.10), 'xolo_lomo': (1506, 892, 0, -1.56, .64, 3.20), 'xolo_pecho': (1694, 892, 0, 0, .64, 2.82), 'mariposa_canto': (1882, 892, -.75, 0, .56, 3.1)}


def a_px(c, u, v):
    """metros de la carta -> px del atlas, desde abajo"""
    x, y, u0, v0, w, h = CARTAS[c]; return x + (min(max(u, u0), u0 + w) - u0) * PXM, y + (min(max(v, v0), v0 + h) - v0) * PXM
