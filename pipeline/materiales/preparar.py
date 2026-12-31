"""Baja a data/raw/materiales 8 texturas CC0 de Poly Haven y las junta en dos arreglos KTX2: detalle (RGB = color / color medio, A = rugosidad) y normal (RGB = x, A = y).
Deja el resultado en web/public/pbr. Necesita `ktx` de KTX-Software 4.4 en el PATH o en la variable KTX.
Uso, desde la raíz: uv run --with opencv-python-headless --with numpy python pipeline/materiales/preparar.py"""
import json, os, shutil, subprocess, urllib.request, cv2, numpy as np
from concurrent.futures import ThreadPoolExecutor
RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
SALIDA, KTX = os.path.join(RAIZ, "web/public/pbr"), os.environ.get("KTX") or shutil.which("ktx") or os.path.expanduser("~/herramientas-3d/bin/ktx")
os.makedirs(os.path.join(RAIZ, "data/raw/materiales/src"), exist_ok=True); os.makedirs(SALIDA, exist_ok=True)
os.chdir(os.path.join(RAIZ, "data/raw/materiales"))
# En el orden de CAPA en web/src/textura.ts
CAPAS = ["asphalt_02", "concrete_floor_worn_001", "dry_ground_rocks", "leafy_grass", "sandstone_cracks", "white_plaster_02", "grey_plaster_02", "withered_grass"]
def pide(u, d):
    if not os.path.exists(d): open(d, "wb").write(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read())
def baja(n):
    pide(f"https://api.polyhaven.com/files/{n}", f"src/{n}.json"); d = json.load(open(f"src/{n}.json"))
    for k, s in (("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")): pide(d[k]["1k"]["jpg"]["url"], f"src/{n}_{s}.jpg")
    return n
with ThreadPoolExecutor(8) as e: list(e.map(baja, CAPAS))
for L in (1024, 512):
    A, B = [], []
    for i, n in enumerate(CAPAS):
        c, m, r = (cv2.resize(cv2.imread(f"src/{n}_{s}.jpg"), (L, L), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 for s in ("diff", "nor", "rough"))
        lin = c ** 2.2; g = np.pad(lin, ((L // 2,) * 2, (L // 2,) * 2, (0, 0)), "wrap")
        # Se quita la mancha grande, que es lo que delata la repetición
        bajo = cv2.GaussianBlur(cv2.resize(g, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA), (0, 0), L / 8 / 9); bajo = cv2.resize(bajo, (2 * L, 2 * L))[L // 2:-(L // 2), L // 2:-(L // 2)]
        razon = lin / np.maximum(bajo, .004); razon /= razon.mean((0, 1)); det = .5 * np.sqrt(np.clip(razon, 0, 4))
        A.append(np.dstack([det, r[..., 1]])); B.append(np.dstack([m[..., 2]] * 3 + [m[..., 1]]))
        if L == 1024: print(i, n, "rugosidad", round(float(r[..., 1].mean()), 2), "contraste", round(float(razon.std()), 2), "inclinacion", round(float(np.abs(m[..., 1:] - .5).mean()), 3))
    for nombre, capas in (("detalle", A), ("normal", B)):
        fs = []
        for i, x in enumerate(capas): f = f"src/{nombre}{L}-{i}.png"; cv2.imwrite(f, (np.clip(x, 0, 1) * 255).round().astype(np.uint8)); fs.append(f)
        out = os.path.join(SALIDA, f"{nombre}{'-chico' if L == 512 else ''}.ktx2")
        subprocess.run([KTX, "create", "--format", "R8G8B8A8_UNORM", "--assign-tf", "linear", "--layers", str(len(fs)), "--generate-mipmap", "--encode", "basis-lz", "--clevel", "2", "--qlevel", "160", *fs, out], check=True); print(out, os.path.getsize(out) // 1024, "KB")
