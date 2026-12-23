# A glow with grain, white with only its alpha drawn, so the app tints it with any status colour.
# Run: python3 glow.py client/glow-image.ts
import base64, math, random, struct, sys, zlib
W, H, CX, CY = 480, 84, 30, 36
random.seed(7)
rows = bytearray()
for y in range(H):
    rows.append(0)
    for x in range(W):
        dx, dy = x - CX, y - CY
        wide = math.exp(-((dx / 210) ** 2) - ((dy / 30) ** 2))
        core = math.exp(-((dx / 46) ** 2) - ((dy / 25) ** 2))
        a = 0.30 * wide + 0.40 * core
        edge = max(0.0, min(1.0, (W - x) / 140)) * max(0.0, min(1.0, min(y, H - 1 - y) / 12))
        a *= edge * (1 + random.gauss(0, 0.34))
        level = max(0, min(255, int(a * 255)))
        rows += bytes((255, level // 10 * 10))
def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 4, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")
open(sys.argv[1], "w").write('/** A soft light with grain, 480 by 84, white on nothing, so a tint colours it. `glow.py` draws it. */\nexport const GLOW =\n  "data:image/png;base64,' + base64.b64encode(png).decode() + '";\n')
print(len(png))
