"""Saca las telas de un GLB ya comprimido, para que el visor las pida hasta que alguien esté cerca:  python aparta.py gente.glb
Cada imagen KTX2 pasa tal cual a <modelo>-<nombre>.ktx2 y en el GLB queda un pixel de su color promedio, con la misma colocación de la textura."""
import base64
import json
import re
import struct
import sys
import zlib
from pathlib import Path

PROMEDIO = {"color": (180, 180, 180), "normal": (128, 128, 255)}


def pixel(rgb):
    trozo = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    png = b"\x89PNG\r\n\x1a\n" + trozo(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) + trozo(b"IDAT", zlib.compress(bytes([0, *rgb]))) + trozo(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(png).decode()


ruta = Path(sys.argv[1])
b = ruta.read_bytes()
largo = struct.unpack("<I", b[12:16])[0]
j, binario = json.loads(b[20:20 + largo]), b[28 + largo:]
vistas = j["bufferViews"]
fuera = {}
for im in j["images"]:
    if "bufferView" not in im:
        sys.exit("Las telas ya están aparte")
    v, clase = im.pop("bufferView"), re.sub(r".*_", "", im["name"])
    fuera[v] = ruta.with_name(f"{ruta.stem}-{clase}.ktx2")
    fuera[v].write_bytes(binario[vistas[v].get("byteOffset", 0):][:vistas[v]["byteLength"]])
    del im["mimeType"]
    im["uri"] = pixel(PROMEDIO[clase])
for t in j["textures"]:
    t["source"] = t.pop("extensions")["KHR_texture_basisu"]["source"]
for k in ("extensionsUsed", "extensionsRequired"):
    j[k] = [e for e in j[k] if e != "KHR_texture_basisu"]

# Lo que queda se recorre y se renumera
nuevo, orden = bytearray(), {}
quedan = []
for i, v in enumerate(vistas):
    if i in fuera:
        continue
    orden[i] = len(quedan)
    quedan.append(v)
    c = v.get("extensions", {}).get("EXT_meshopt_compression", v)
    if c.get("buffer", 0):
        continue
    o = c.get("byteOffset", 0)
    nuevo += bytes(-len(nuevo) % 16)
    c["byteOffset"] = len(nuevo)
    nuevo += binario[o:o + c["byteLength"]]
j["bufferViews"] = quedan
for a in j["accessors"]:
    if "bufferView" in a:
        a["bufferView"] = orden[a["bufferView"]]
nuevo += bytes(-len(nuevo) % 4)
j["buffers"][0]["byteLength"] = len(nuevo)
texto = json.dumps(j, separators=(",", ":")).encode()
texto += b" " * (-len(texto) % 4)
ruta.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(texto) + len(nuevo)) + struct.pack("<I4s", len(texto), b"JSON") + texto + struct.pack("<I4s", len(nuevo), b"BIN\0") + nuevo)
print(ruta.name, ruta.stat().st_size, *(f"{f.name} {f.stat().st_size}" for f in fuera.values()))
