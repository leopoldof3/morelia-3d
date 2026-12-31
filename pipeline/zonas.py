"""Carácter de cada parte de la ciudad, según fotos de calle: decide frente de los lotes, colores, azoteas, bardas y piso.

0 colonia media o alta, 3 colonia popular, 4 residencial reciente. (1 es el centro y 2 las naves, que salen de otros datos.)
"""
from shapely.geometry import Point, Polygon
from shapely.prepared import prep

MEDIA, POPULAR, NUEVA = 0, 3, 4
NUEVAS = [prep(Polygon(p)) for p in (
    [(2300, -2750), (4300, -2650), (5200, -3600), (5000, -6800), (1900, -6800), (1700, -4100)],  # Altozano y sus cotos
    [(5600, -1900), (6800, -1700), (7600, -150), (11000, -150), (11000, 3600), (7600, 3600), (7300, 1400), (5700, -600)],  # Tres Marías
)]
MEDIAS = [prep(Polygon(p)) for p in (
    # De Ventura Puente y Chapultepec a Las Américas, Camelinas y Santa María
    [(-1500, -520), (1700, -700), (2600, -900), (3600, -300), (5400, -200), (5600, -2000), (4300, -2650), (2300, -2750), (1700, -4100), (-900, -4100), (-1700, -2600)],
    [(-2900, -200), (-900, -200), (-900, 620), (-2900, 620)],  # poniente inmediato al centro
    [(900, 420), (2500, 420), (2500, -500), (1000, -400)],  # oriente del Bosque
)]


def zona(x, y):
    p = Point(x, y)
    return NUEVA if any(z.contains(p) for z in NUEVAS) else MEDIA if any(z.contains(p) for z in MEDIAS) else POPULAR


FRENTE = {MEDIA: (7.5, 10.5), POPULAR: (6.2, 8.4), NUEVA: (9, 13)}


def firme(x, y):
    """Piso de las calles de colonia por bloque de 1 km: 0 asfalto, 1 concreto, 2 adoquín. En las fotos cambia incluso de cuadra a cuadra."""
    if -1300 < x < 3600 and -2700 < y < 900:
        return 0  # centro, Ventura Puente, Cuauhtémoc, Chapultepec y Camelinas
    if 3600 <= x < 6000 and -2700 < y < 300 or -900 < x < 1700 and -4200 < y <= -2700:
        return 2  # Lomas de las Américas y Santa María
    return 1


# Ciudad Universitaria: en las fotos casi todas las facultades son blancas
CAMPUS = (-1700, -1740, -780, -1290)
# Semillas de web/src/colores.ts que dan muro claro y azotea neutra en el tipo 0; se recalculan si cambian esas paletas
CLARAS = [0, 15, 17, 19, 23, 25, 26, 28, 29, 30, 32, 33, 35, 40, 41, 42, 43, 46, 50, 52, 53, 58, 61, 64, 66, 68, 72, 75, 77, 79, 80, 86, 89, 93, 96, 100, 101, 103, 109, 126, 133, 147, 148, 152, 153, 157, 158, 160, 161, 174, 178, 181, 186, 188, 190, 191, 193, 196, 201, 203, 206, 207, 212, 214, 215, 217, 218, 224, 225, 226, 229, 233, 235, 240, 243, 244, 251, 255]

# Conjunto de casas iguales junto al distribuidor de la salida a Pátzcuaro, todo terracota en las aéreas
TERRACOTA = (-2760, -2880, -2670, -2785)
BARRO = [24, 87, 135, 164, 166, 176, 209, 210, 219, 246]


def fijas(x, y):
    """Semillas de color para los conjuntos que las fotos muestran parejos; vacío donde manda el azar."""
    for (x0, y0, x1, y1), semillas in ((CAMPUS, CLARAS), (TERRACOTA, BARRO)):
        if x0 < x < x1 and y0 < y < y1:
            return semillas
    return ()
