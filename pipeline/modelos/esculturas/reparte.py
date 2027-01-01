"""Parte en dos lo que arma monta.py:  python reparte.py esculturas.glb  -> ciudad.glb y grandes.glb junto a él.
Las Tarascas y el Morelos a caballo pesan casi la mitad y solo se ven desde el oriente del centro: van aparte para pedirlas al acercarse."""
import copy
import json
import struct
import sys
from pathlib import Path

GRANDES = {"tarascas", "morelos"}
ruta = Path(sys.argv[1])
b = ruta.read_bytes()
largo = struct.unpack("<I", b[12:16])[0]
j, resto = json.loads(b[20:20 + largo]), b[20 + largo:]
for salida, van in (("grandes", True), ("ciudad", False)):
    k = copy.deepcopy(j)
    k["scenes"][0]["nodes"] = [n for n in j["scenes"][0]["nodes"] if (j["nodes"][n]["name"].removesuffix("_lejos") in GRANDES) == van]
    # De lo que cuelga de esas piezas: nodos, mallas, materiales, texturas e imágenes. Los datos sueltos los descarta gltfpack
    nodos, falta = [], list(k["scenes"][0]["nodes"])
    while falta:
        nodos.append(n := falta.pop(0))
        falta += j["nodes"][n].get("children", [])
    deja = lambda clase, usados: (k.__setitem__(clase, [k[clase][i] for i in usados]), {v: i for i, v in enumerate(usados)})[1]
    en = deja("nodes", sorted(nodos))
    k["scenes"][0]["nodes"] = [en[n] for n in k["scenes"][0]["nodes"]]
    for n in k["nodes"]:
        if "children" in n:
            n["children"] = [en[c] for c in n["children"]]
    en = deja("meshes", sorted({n["mesh"] for n in k["nodes"] if "mesh" in n}))
    for n in k["nodes"]:
        if "mesh" in n:
            n["mesh"] = en[n["mesh"]]
    caras = [c for m in k["meshes"] for c in m["primitives"]]
    en = deja("materials", sorted({c["material"] for c in caras}))
    for c in caras:
        c["material"] = en[c["material"]]
    usos = [v for m in k["materials"] for d in (m, m.get("pbrMetallicRoughness", {})) for q, v in d.items() if q.endswith("Texture")]
    en = deja("textures", sorted({u["index"] for u in usos}))
    for u in usos:
        u["index"] = en[u["index"]]
    en = deja("images", sorted({t["source"] for t in k["textures"]}))
    for t in k["textures"]:
        t["source"] = en[t["source"]]
    texto = json.dumps(k, separators=(",", ":")).encode()
    texto += b" " * (-len(texto) % 4)
    ruta.with_name(salida + ".glb").write_bytes(struct.pack("<4sII", b"glTF", 2, 20 + len(texto) + len(resto)) + struct.pack("<I4s", len(texto), b"JSON") + texto + resto)
