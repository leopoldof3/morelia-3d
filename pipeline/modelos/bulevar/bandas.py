"""Franjas de la textura «taller»: se repite a lo largo (U, 2 m) y reparte los acabados a lo ancho (V, metros desde abajo)."""
LARGO = 2.0
FRANJAS = {'hierro': (0, .72), 'madera': (.72, 1.20), 'cepillado': (1.20, 1.46), 'pintura': (1.46, 1.80), 'cuerda': (1.80, 1.88), 'placa': (1.88, 2.0)}
MARGEN = .012


def franja(n):
    """v0, v1 en 0..1 con margen para que las reducciones no mezclen acabados"""
    a, b = FRANJAS[n]; return (a + MARGEN) / LARGO, (b - MARGEN) / LARGO
