# The halo of a dot, with grain, white with only its alpha drawn, so the app tints it with any
# status colour. 18 px wide at four times its size: a dot of 8 px, and 5 px of light around it.
# Run: python3 glow.py client/glow-image.ts
import base64, math, random, struct, sys, zlib
SIDE, SCALE, DOT, REACH = 18, 4, 4, 5
random.seed(7)
W = SIDE * SCALE
rows = bytearray()
for y in range(W):
    rows.append(0)
    for x in range(W):
        far = math.hypot(x + 0.5 - W / 2, y + 0.5 - W / 2) / SCALE - DOT
        light = max(0.0, 1 - max(0.0, far) / REACH) ** 1.7
        a = 0.8 * light * (1 + random.gauss(0, 0.28))
        rows += bytes((255, max(0, min(255, int(a * 255)))))
def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W, W, 8, 4, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")
open(sys.argv[1], "w").write('/** The halo of a dot, with grain, white on nothing, so a tint colours it. `glow.py` draws it. */\nexport const HALO = { width: %d, height: %d };\nexport const GLOW =\n  "data:image/png;base64,' % (SIDE, SIDE) + base64.b64encode(png).decode() + '";\n')
print(len(png))
