"""Qué estatuas hay y con qué piezas de bronce se arman. Para agregar una:
  1. un archivo que modele sus piezas y las guarde con taller.guarda (alta_<pieza>.blend)
  2. su renglón aquí, y si lleva piedra, su función en cantera.py
  3. su fila [nodo, x, y, giro, sube] en LUGARES de web/src/esculturas.ts
Un lote (suelta=True) no se arma: cada pieza sale como su propio nodo y todas comparten atlas y material.
Cada pieza: archivo que la modela, triángulos de cerca y de lejos, peso en el atlas y las matrices donde va (más de una = se repite con la misma textura)."""
import math
from mathutils import Matrix as M

mover, gira, escala = (lambda x=0, y=0, z=0: M.Translation((x, y, z))), (lambda g, e='Z': M.Rotation(math.radians(g), 4, e)), (lambda k: M.Scale(k, 4))
E_TARASCA = 1.36             # del cuerpo base a la estatua
RADIO = 1.0                  # del centro de la fuente al eje de cada mujer
FONDO = 2.62                 # alto del fondo de la batea sobre el anillo de cantera
ANILLO = 3.42                # alto del anillo de cantera sobre el piso
PISO_CABALLO = 6.85          # donde pisa el caballo de Morelos
TABLERO = (2.27, 1.96)       # ancho y alto de los relieves de Morelos

UNO = [mover()]

ESTATUAS = {
    'tarascas': dict(tono='verde', piezas={
        'tarasca': ('tarascas.py', 7700, 440, 1.55, [mover(z=ANILLO - .012) @ gira(120 * i) @ mover(y=-RADIO) @ escala(E_TARASCA) for i in range(3)]),
        'batea': ('tarascas.py', 9600, 560, .8, [mover(z=ANILLO + FONDO)])}),
    'morelos': dict(tono='oscuro', piezas={
        'ecuestre': ('morelos.py', 15500, 950, 1., [mover(0, .30, PISO_CABALLO) @ escala(1.6)]),
        'libertad': ('alegorias.py', 6200, 330, .95, [mover(0, -2.03, 3.07) @ escala(1.5)]),
        'patria': ('alegorias.py', 5200, 330, .85, [mover(0, 2.03, 3.07) @ gira(180) @ escala(1.5)]),
        'cuautla': ('relieves.py', 2700, 2, 1.25, [gira(90) @ mover(0, -.935, 3.44)]),
        'apatzingan': ('relieves.py', 2300, 2, 1.25, [gira(-90) @ mover(0, -.935, 3.44)])}),
    'proceres': dict(tono='pardo', suelta=True, piezas={
        'ocampo': ('proceres.py', 7000, 460, 1., UNO), 'hidalgo': ('proceres.py', 8200, 520, 1., UNO), 'cardenas': ('proceres.py', 7000, 460, 1., UNO), 'mendoza': ('proceres.py', 7600, 500, .9, UNO),
        'vasco': ('proceres.py', 7800, 480, 1., UNO), 'cervantes': ('proceres.py', 8200, 520, 1., UNO), 'cuauhtemoc': ('proceres.py', 8200, 540, .9, UNO), 'fraile': ('proceres.py', 6600, 440, .9, UNO), 'busto': ('proceres.py', 3400, 260, 1.5, UNO), 'madre': ('damas.py', 6000, 420, .9, UNO)}),
    'damas': dict(tono='verde', suelta=True, piezas={
        'bailarina': ('damas.py', 11500, 780, 1., UNO), 'ninfa': ('damas.py', 9800, 640, 1., UNO), 'justicia': ('damas.py', 7600, 500, .9, UNO), 'danzantes': ('damas.py', 9200, 600, 1., UNO)}),
}
# cuánto voltea la cara cada repetición, para que no se vean calcadas: pieza -> (alto del cuello, giros)
VOLTEA = {'tarasca': (1.40, (0, 9, -8))}
SUELTAS = ('pedestal', 'pedestal_alto', 'fuente', 'fuente_chica')      # nodos que solo llevan piedra (cantera.py)
# piezas redondas y sueltas cuya versión lejana es una cáscara de revolución: radio x gajos (silueta.py)
SILUETA = {'batea': '1.6x26'}
