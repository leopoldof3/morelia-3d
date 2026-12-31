"""Dónde va cada cosa. Coordenadas Blender: X = +x del visor (oriente), Y = -z del visor (norte)."""
import math
from mathutils import Matrix, Vector
E = 1.42                    # 1.69 m del cuerpo base -> bronces de 2.4 m
LOSA, PISO = .09, .22       # canto de la losa y piso del peñasco
# x, y, rumbo (grados que gira a su izquierda desde el poniente)
SITIO = {'tameme': (-.78, .50, 4), 'cantero': (.06, -.30, 2), 'fraile': (1.42, -.42, -22), 'alarife': (1.30, .72, 14)}
PENA = ((.52, .02), (1.98, 1.42))
ALTO1, ALTO2 = .98, .52


def matriz(n):
    x, y, g = SITIO[n]
    return Matrix.Translation((x, y, PISO - .004)) @ Matrix.Rotation(math.radians(-90 + g), 4, 'Z') @ Matrix.Scale(E, 4)


# el cincel (en espacio del cantero) marca el centro del bloque
_p = matriz('cantero') @ Vector((.330, -.270, 1.027))
BLOQUE = (_p.x - .10, _p.y - .12)
PLACA = (-2.18, 0, 1.46, .74)      # x, y, ancho (y), fondo (x)
