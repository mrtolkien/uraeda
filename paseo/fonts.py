# The fonts of the themes' titles, cut to Latin letters and put in the plugin as text: it may load
# no file of its own. Each keeps its authors' notice, and its licence is in `fonts/`.
# Run: nix shell --impure --expr '(builtins.getFlake "nixpkgs").legacyPackages.${builtins.currentSystem}.python3.withPackages (p: [ p.fonttools p.brotli ])' -c python3 -I fonts.py <folder of the five fonts> client/fonts.ts
import base64
import io
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

FONTS = [
    # The licence of Monaspace keeps its name for the font as its authors made it.
    (
        "slab",
        "MonaspaceXenon-Var.woff2",
        {"wght": 700, "wdth": 100, "slnt": 0},
        ("Monaspace Xenon", "Uraeda Slab"),
    ),
    ("neon", "Oxanium.ttf", {"wght": 700}, None),
    ("chamfer", "ChakraPetch-Bold.ttf", None, None),
    ("print", "Bricolage.ttf", {"wght": 800, "wdth": 88, "opsz": 24}, None),
    ("press", "ZillaSlab-SemiBold.ttf", None, None),
]
LETTERS = [
    *range(0x20, 0x7F),
    *range(0xA0, 0x180),
    0x2013,
    0x2014,
    0x2018,
    0x2019,
    0x201C,
    0x201D,
    0x2022,
    0x2026,
    0x2192,
    0x20AC,
]
folder, out = sys.argv[1:]
lines = [
    "/** The fonts of the themes' titles, as WOFF2. `fonts.py` makes them, and `fonts/` holds their licences. */",
    "export const FONTS = {",
]
for name, file, axes, renamed in FONTS:
    font = TTFont(f"{folder}/{file}")
    if axes:
        have = {axis.axisTag for axis in font["fvar"].axes}
        font = instancer.instantiateVariableFont(
            font, {tag: value for tag, value in axes.items() if tag in have}
        )
    options = subset.Options()
    options.layout_features = ["kern", "mark", "mkmk", "ccmp", "locl"]
    options.name_IDs, options.hinting = [0, 1, 2, 4, 6, 7, 13, 14], False
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=LETTERS)
    cutter.subset(font)
    if renamed:
        for record in font["name"].names:
            if record.nameID in (1, 4, 6, 16):
                plain, new = renamed
                words = (
                    record.toUnicode()
                    .replace(plain, new)
                    .replace(plain.replace(" ", ""), new.replace(" ", ""))
                )
                record.string = words
    font.flavor = "woff2"
    data = io.BytesIO()
    font.save(data)
    lines.append(f'  {name}:\n    "{base64.b64encode(data.getvalue()).decode()}",')
    print(name, len(data.getvalue()))
lines.append("};")
with open(out, "w") as file:
    file.write("\n".join(lines) + "\n")
