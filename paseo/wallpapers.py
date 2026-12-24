"""Makes the wallpaper of each theme, in Blender, without a window.

    blender -b --factory-startup -P wallpapers.py -- <folder> [theme ...]
    blender -b --factory-startup -P wallpapers.py -- <folder> --pack

The first writes a PNG for each theme in the folder. The second puts them in the plugin, which may
load no file of its own: `server/walls.ts` holds the pictures, and `client/blurs.ts` a small blurred
copy of each, which is the glass of the panes, with the colours at its ends.
"""

import base64
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(HERE)
sys.dont_write_bytecode = True

from scene import (
    PART,
    TALL,
    WIDE,
    camera,
    field,
    film,
    lamp,
    layers,
    linear,
    matter,
    noise,
    picture,
    start,
)
from street import sakura


def around(scene, axis, stops, strength=1.0, stars=0.0):
    """A sky whose colour changes along x, y, or z, from -1 to 1."""
    tree = scene.world.node_tree
    back = next(n for n in tree.nodes if n.type == "BACKGROUND")
    place = tree.nodes.new("ShaderNodeTexCoord")
    parts = tree.nodes.new("ShaderNodeSeparateXYZ")
    span = tree.nodes.new("ShaderNodeMapRange")
    span.inputs["From Min"].default_value = -1
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    points = ramp.color_ramp.elements
    while len(points) < len(stops):
        points.new(0.5)
    for point, (at, color, much) in zip(points, stops):
        point.position, point.color = at, (*linear(color, much), 1)
    tree.links.new(place.outputs["Generated"], parts.inputs[0])
    tree.links.new(parts.outputs["XYZ".index(axis)], span.inputs["Value"])
    tree.links.new(span.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs["Color"], back.inputs["Color"])
    back.inputs["Strength"].default_value = strength
    if stars:
        cells = tree.nodes.new("ShaderNodeTexVoronoi")
        cells.inputs["Scale"].default_value = 170
        near = tree.nodes.new("ShaderNodeMapRange")
        near.inputs["From Min"].default_value, near.inputs["From Max"].default_value = (
            0.075,
            0.0,
        )
        kind = tree.nodes.new("ShaderNodeSeparateColor")
        few = tree.nodes.new("ShaderNodeMath")
        few.operation, few.inputs[1].default_value = "POWER", 7
        light = tree.nodes.new("ShaderNodeMath")
        light.operation = "MULTIPLY"
        much = tree.nodes.new("ShaderNodeMath")
        much.operation, much.inputs[1].default_value = "MULTIPLY", stars
        both = tree.nodes.new("ShaderNodeMixRGB")
        both.blend_type, both.inputs["Fac"].default_value = "ADD", 1
        tree.links.new(place.outputs["Generated"], cells.inputs["Vector"])
        tree.links.new(cells.outputs["Distance"], near.inputs["Value"])
        tree.links.new(cells.outputs["Color"], kind.inputs[0])
        tree.links.new(kind.outputs[0], few.inputs[0])
        tree.links.new(near.outputs[0], light.inputs[0])
        tree.links.new(few.outputs[0], light.inputs[1])
        tree.links.new(light.outputs[0], much.inputs[0])
        tree.links.new(ramp.outputs["Color"], both.inputs["Color1"])
        tree.links.new(much.outputs[0], both.inputs["Color2"])
        tree.links.new(both.outputs[0], back.inputs["Color"])


def misty(material, color, much, foot, top, least):
    """Mist lies at the foot of a mountain, and thins towards its top."""
    tree = material.node_tree
    out = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    parts = tree.nodes.new("ShaderNodeSeparateXYZ")
    span = tree.nodes.new("ShaderNodeMapRange")
    span.interpolation_type = "SMOOTHSTEP"
    span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = (
        foot,
        top,
    )
    span.inputs["To Min"].default_value, span.inputs["To Max"].default_value = (
        1.0,
        least,
    )
    air = tree.nodes.new("ShaderNodeEmission")
    air.inputs["Color"].default_value = (*linear(color), 1)
    air.inputs["Strength"].default_value = much
    mix = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(place.outputs["Position"], parts.inputs[0])
    tree.links.new(parts.outputs["Z"], span.inputs["Value"])
    tree.links.new(span.outputs[0], mix.inputs[0])
    tree.links.new(solid.outputs[0], mix.inputs[1])
    tree.links.new(air.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs["Surface"])
    return material


def hazed(material, color, reach, much=1.0):
    """The further a point is, the more it takes the colour of the air."""
    tree = material.node_tree
    out = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    seen = tree.nodes.new("ShaderNodeCameraData")
    power = tree.nodes.new("ShaderNodeMath")
    power.operation, power.inputs[1].default_value = "DIVIDE", -reach
    clear = tree.nodes.new("ShaderNodeMath")
    clear.operation = "EXPONENT"
    air = tree.nodes.new("ShaderNodeEmission")
    air.inputs["Color"].default_value = (*linear(color), 1)
    air.inputs["Strength"].default_value = much
    mix = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(seen.outputs["View Distance"], power.inputs[0])
    tree.links.new(power.outputs[0], clear.inputs[0])
    tree.links.new(clear.outputs[0], mix.inputs[0])
    tree.links.new(air.outputs[0], mix.inputs[1])
    tree.links.new(solid.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs["Surface"])
    return material


def grainy(material):
    """Sand up close: ripples that the wind draws, that fork and fade, and the grain between them."""
    tree = material.node_tree
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    turn = tree.nodes.new("ShaderNodeMapping")
    turn.inputs["Rotation"].default_value = (0, 0, 1.1)
    ripple = tree.nodes.new("ShaderNodeTexWave")
    for name, value in (
        ("Scale", 0.85),
        ("Distortion", 5),
        ("Detail", 3),
        ("Detail Scale", 0.35),
    ):
        ripple.inputs[name].default_value = value
    grain = tree.nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value, grain.inputs["Detail"].default_value = 26, 6
    where = tree.nodes.new("ShaderNodeTexNoise")
    where.inputs["Scale"].default_value, where.inputs["Detail"].default_value = 0.11, 3
    span = tree.nodes.new("ShaderNodeMapRange")
    span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = (
        0.38,
        0.62,
    )
    span.inputs["To Min"].default_value, span.inputs["To Max"].default_value = (
        0.12,
        0.75,
    )
    waves, fine = tree.nodes.new("ShaderNodeBump"), tree.nodes.new("ShaderNodeBump")
    waves.inputs["Distance"].default_value = 0.09
    fine.inputs["Strength"].default_value, fine.inputs["Distance"].default_value = (
        0.5,
        0.02,
    )
    tree.links.new(place.outputs["Position"], turn.inputs["Vector"])
    tree.links.new(turn.outputs[0], ripple.inputs["Vector"])
    for one in (grain, where):
        tree.links.new(place.outputs["Position"], one.inputs["Vector"])
    tree.links.new(where.outputs[0], span.inputs["Value"])
    tree.links.new(span.outputs[0], waves.inputs["Strength"])
    tree.links.new(ripple.outputs["Fac"], waves.inputs["Height"])
    tree.links.new(grain.outputs[0], fine.inputs["Height"])
    tree.links.new(waves.outputs[0], fine.inputs["Normal"])
    tree.links.new(fine.outputs[0], solid.inputs["Normal"])
    return material


def neon():
    """Folds of black liquid metal: one side of the room is pink, the other is cyan."""
    scene = start(("#05050c", 0.4))
    around(
        scene,
        "X",
        [
            (0.0, "#12041a", 1),
            (0.12, "#c01f86", 0.35),
            (0.165, "#ff3fb8", 1.9),
            (0.2, "#6a1a98", 0.35),
            (0.3, "#0a0716", 1),
            (0.5, "#030308", 1),
            (0.64, "#06102a", 1),
            (0.76, "#1556c8", 0.7),
            (0.84, "#30e0ff", 2.8),
            (0.92, "#0f8fe0", 0.7),
            (1.0, "#04101c", 1),
        ],
    )

    def high(x, y):
        wx = x + 3.2 * noise(x * 0.11, y * 0.11, 3)
        wy = y + 3.2 * noise(x * 0.11 + 9, y * 0.11, 4)
        fold = np.sin((wx * 0.75 + wy * 0.5) * 1.35 + 4 * noise(wx * 0.1, wy * 0.1, 5))
        return 0.8 * fold + 1.1 * noise(wx * 0.16, wy * 0.16, 6)

    field(
        scene,
        "liquid",
        np.linspace(-16, 16, 3800),
        np.linspace(-9, 17, 3000),
        high,
        matter("liquid", "#b4b4c6", 0.11, 1.0),
    )
    camera(scene, (0, -9, 12), (0, 1.6, 0), 38)
    scene.view_settings.exposure = 0.0
    return scene


def ember():
    """Dunes in the last light: one face of each is lit, the other is in the shade."""
    scene = start(("#e08a5c", 0.28))
    around(
        scene,
        "Z",
        [
            (0.0, "#3a1712", 1),
            (0.5, "#ff9450", 0.9),
            (0.54, "#d2583f", 0.7),
            (0.62, "#6e2a33", 0.6),
            (0.8, "#2a1420", 0.7),
        ],
        0.7,
    )

    def high(x, y):
        bend = 9 * noise(x * 0.022, y * 0.03, 11) + 3 * noise(x * 0.07, y * 0.06, 16)
        wave = ((x * 0.55 + y + bend * 1.6) * 0.036) % 1
        dune = np.where(wave < 0.7, wave / 0.7, (1 - wave) / 0.3)
        dune = dune * dune * (3 - 2 * dune)
        big = dune * (7 + 4 * noise(x * 0.018, y * 0.02, 13))
        ripple = 0.011 * np.sin((x * 0.5 + y) * 5 + 5 * noise(x * 0.12, y * 0.12, 14))
        return big + ripple

    field(
        scene,
        "sand",
        np.linspace(-130, 130, 2400),
        np.linspace(-6, 260, 2600),
        high,
        hazed(grainy(matter("sand", "#c4683c", 0.9)), "#e0784a", 170, 0.7),
    )
    camera(scene, (0, -10, 17), (6, 50, 4.5), 34)
    lamp(scene, (80, 62, 27), (0, 30, 0), "#ffc48a", 12, 0.02, "SUN")
    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=62, location=(430, 1500, -8), segments=96, ring_count=48
    )
    glow = matter("sun", "#000000", 1, Specular_IOR_Level=0)
    node = next(n for n in glow.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Emission Color"].default_value = (*linear("#ff9d3c"), 1)
    node.inputs["Emission Strength"].default_value = 3.2
    bpy.context.object.data.materials.append(glow)
    scene.view_settings.exposure = -0.45
    return scene


def mocha():
    """Mountains one behind the other in a blue mist, under the first stars."""
    scene = start(("#2a2350", 0.55))
    around(
        scene,
        "Z",
        [
            (0.0, "#1a1830", 1),
            (0.5, "#8f86d6", 0.62),
            (0.56, "#5a559c", 0.55),
            (0.68, "#25244a", 0.8),
            (0.9, "#0f0f1f", 1),
        ],
        1.0,
        9.0,
    )
    for index, (far, foot, tall, air, much, least) in enumerate(
        [
            (26, -10, 20, "#4a467c", 0.35, 0.05),
            (60, -8, 27, "#6660a6", 0.45, 0.25),
            (105, -7, 36, "#7f78c4", 0.5, 0.45),
            (165, -4, 45, "#9a8fd8", 0.55, 0.62),
            (240, 0, 52, "#b09fe4", 0.55, 0.78),
        ]
    ):

        def high(x, y, far=far, foot=foot, tall=tall, index=index):
            across = np.exp(-(((y - far) / (10 + far * 0.1)) ** 2))
            broad = 0.5 + 0.5 * noise(x * 1.5 / tall, y * 0.7 / tall, 40 + index)
            fine = layers(x * 1.6 / tall, y * 1.6 / tall, 31 + index * 7, 9, True) / 1.9
            return foot + tall * across * (0.62 * broad + 0.38 * fine)

        rock = misty(
            matter("rock", "#4a466e", 0.95),
            air,
            much,
            foot + tall * 0.12,
            foot + tall * 0.72,
            least,
        )
        wide = 40 + far * 1.1
        field(
            scene,
            f"rock{index}",
            np.linspace(-wide, wide, 4200),
            np.linspace(far - 16 - far * 0.14, far + 16 + far * 0.14, 900),
            high,
            rock,
        )
    camera(scene, (0, -22, 13), (0, 90, 21), 34)
    lamp(scene, (-70, 40, 50), (0, 60, 0), "#e6ccff", 3.2, 0.05, "SUN")
    scene.view_settings.exposure = -0.35
    return scene


def latte():
    """Sheets of paper cut in waves, one over the other, in the morning."""
    scene = start(("#f4f0ff", 0.9))
    tones = [
        "#f7f5fc",
        "#e6dcfa",
        "#cfd9fb",
        "#d9c6f7",
        "#b9cdfa",
        "#f3dce6",
        "#c9b2f4",
        "#a9c0f8",
    ]
    for index, tone in enumerate(tones):
        xs = np.linspace(-9, 9, 5000)
        edge = (
            3.7
            - index * 1.02
            + 0.85 * np.sin(xs * (0.42 + 0.05 * index) + index * 1.9)
            + 0.3 * np.sin(xs * 1.1 + index * 2.7)
        )
        depth = index * 0.34
        many = len(xs)
        top = np.stack([xs, edge, np.full(many, depth)], -1)
        foot = np.stack([xs, np.full(many, -9.0), np.full(many, depth)], -1)
        mesh = bpy.data.meshes.new("paper")
        faces = [(i, i + 1, many + i + 1, many + i) for i in range(many - 1)]
        mesh.from_pydata([*map(tuple, top), *map(tuple, foot)], [], faces)
        mesh.materials.append(matter("paper", tone, 0.9))
        one = bpy.data.objects.new("paper", mesh)
        thick = one.modifiers.new("thick", "SOLIDIFY")
        thick.thickness = 0.05
        scene.collection.objects.link(one)
    field(
        scene,
        "wall",
        np.linspace(-14, 14, 2),
        np.linspace(-14, 14, 2),
        lambda x, y: x * 0 - 0.35,
        matter("wall", "#f3f1fb", 0.95),
    )
    camera(scene, (0, 0, 15), (0, 0, 0), 50)
    lamp(scene, (-7, 8, 9), (0, 0, 0), "#fff1e2", 900, (3, 3))
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.15
    return scene


def glowing(path, at, reach, color, much):
    """The light around the sun, in the air: `at` is in parts of the picture, from its top left."""
    image = bpy.data.images.load(path)
    wide, tall = image.size
    points = np.empty(wide * tall * 4, dtype=np.float32)
    image.pixels.foreach_get(points)
    points = points.reshape(tall, wide, 4)
    x, y = np.meshgrid(np.arange(wide) / wide, 1 - np.arange(tall) / tall)
    far = np.hypot((x - at[0]) * wide / tall, y - at[1]) / reach
    light = (much * np.exp(-3 * far))[..., None] * np.array(
        [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    )
    points[..., :3] = 1 - (1 - points[..., :3]) * (1 - np.clip(light, 0, 1))
    image.pixels.foreach_set(points.ravel())
    image.save()


def webp(image, path, quality):
    """The bytes of a picture as WebP, in base 64."""
    scene = bpy.context.scene
    scene.view_settings.view_transform, scene.view_settings.look = "Standard", "None"
    scene.view_settings.exposure = 0
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = quality
    image.save_render(path, scene=scene)
    with open(path, "rb") as file:
        return base64.b64encode(file.read()).decode()


def smooth(points, reach):
    """A Gaussian blur: the picture is mirrored at its edges."""
    far = int(3 * reach)
    steps = np.arange(-far, far + 1)
    weights = np.exp(-(steps**2) / (2 * reach**2))
    for axis in (0, 1):
        edges = [(0, 0)] * 3
        edges[axis] = (far, far)
        wide = np.pad(points, edges, mode="symmetric")
        points = sum(
            weight * np.take(wide, np.arange(points.shape[axis]) + at, axis)
            for at, weight in enumerate(weights / weights.sum())
        )
    return points


def calm(points, dark):
    """More colour and less contrast: thin glass is then enough for words to be read on it."""
    grey = (points @ [0.2126, 0.7152, 0.0722])[..., None]
    points = np.clip(grey + (points - grey) * 1.35, 0, 1)
    if dark:
        return points / (1 + 0.9 * points.max(-1, keepdims=True))
    far = 1 - points
    return 1 - far / (1 + 0.7 * far.max(-1, keepdims=True))


def ends(points):
    """The colours of a picture that are the furthest from the others: the darkest, the reddest, ..."""
    flat = points.reshape(-1, 3)
    ways = [flat @ [0.2126, 0.7152, 0.0722], *flat.T]
    found = [flat[pick(way)] for way in ways for pick in (np.argmin, np.argmax)]
    return sorted(
        {
            "#" + "".join(f"{round(float(part) * 255):02x}" for part in one)
            for one in found
        }
    )


def pack(folder):
    walls, blurs = [], []
    for name in ("mocha", "latte", "sakura", "neon", "ember", "riso"):
        image = bpy.data.images.load(f"{folder}/{name}.png")
        image.scale(WIDE, TALL)
        walls.append(
            f'  {name}:\n    "{webp(image, f"{folder}/{name}.webp", 82 if name in ("riso", "sakura") else 90)}",'
        )
        image.scale(160, 100)
        points = np.empty(160 * 100 * 4, dtype=np.float32)
        image.pixels.foreach_get(points)
        points = np.clip(smooth(points.reshape(100, 160, 4)[::-1, :, :3], 4), 0, 1)
        points = calm(points, name not in ("latte", "riso"))
        # Without loss: the blocks of a lossy picture show as steps once it fills a window.
        data = webp(picture(points), f"{folder}/{name}-blur.webp", 100)
        spots = ", ".join(f'"{one}"' for one in ends(points))
        blurs.append(f'  {name}: {{\n    spots: [{spots}],\n    data: "{data}",\n  }},')
    with open(f"{HERE}/server/walls.ts", "w") as file:
        file.write(
            "/** The wallpaper of each theme, as WebP. `wallpapers.py` makes them. */\nexport const WALLS = {\n"
        )
        file.write("\n".join(walls) + "\n};\n")
    with open(f"{HERE}/client/blurs.ts", "w") as file:
        file.write(
            "/**\n * A small blurred copy of each wallpaper, as WebP, and the colours at its ends.\n"
            " * `wallpapers.py` makes them.\n */\nexport const BLURS = {\n"
        )
        file.write("\n".join(blurs) + "\n};\n")


def riso(path):
    """Two inks on paper, each in dots of its own angle: they make a third one where they meet."""
    wide, tall = WIDE * PART // 100, TALL * PART // 100
    x, y = np.meshgrid(np.arange(wide) / tall, np.arange(tall) / tall)

    def disc(cx, cy, r):
        return np.hypot(x - cx, y - cy) < r

    pink = np.where(
        disc(1.06, 0.47, 0.36), 0.95 - 1.0 * np.clip((y - 0.2) / 0.62, 0, 1), 0
    )
    ring = np.hypot(x - 0.2, y - 0.98)
    pink = np.maximum(
        pink, np.where((ring < 0.62) & ((ring * 16) % 1 < 0.5), 0.8 - ring * 0.6, 0)
    )
    blue = np.where(
        disc(0.74, 0.7, 0.33), 0.12 + 0.95 * np.clip((y - 0.38) / 0.62, 0, 1), 0
    )
    wave = 0.86 + 0.035 * np.sin(x * 7 + 1) + 0.012 * np.sin(x * 17)
    blue = np.where(y > wave, 0.35 + 5 * (y - wave), blue)
    blue = np.where(
        (np.hypot(x - 1.5, y - 0.06) < 0.27),
        0.5 - 0.9 * np.hypot(x - 1.5, y - 0.06),
        blue,
    )

    def ink(much, angle, cell=0.0085):
        turn = np.radians(angle)
        u, v = (
            (x * np.cos(turn) + y * np.sin(turn)) / cell,
            (y * np.cos(turn) - x * np.sin(turn)) / cell,
        )
        far = np.hypot(u % 1 - 0.5, v % 1 - 0.5)
        r = np.sqrt(np.clip(much, 0, 1) / np.pi) * 1.22
        soft = 1 / (cell * tall)
        return np.where(much > 0.01, np.clip((r - far) / soft + 0.5, 0, 1), 0)[
            ..., None
        ]

    paper = np.array([233, 236, 232]) / 255
    page = np.ones((tall, wide, 1)) * paper
    for much, angle, color in ((pink, 15, (255, 72, 176)), (blue, 75, (56, 78, 222))):
        cover = ink(much, angle) * 0.94
        page = page * (1 - cover + cover * np.array(color) / 255)
    image = picture(page)
    image.filepath_raw, image.file_format = path, "PNG"
    image.save()


THEMES = {
    "neon": neon,
    "ember": ember,
    "mocha": mocha,
    "latte": latte,
    "sakura": sakura,
}
folder, *names = sys.argv[sys.argv.index("--") + 1 :]
if names == ["--pack"]:
    pack(folder)
    sys.exit()
for name in names or [*THEMES, "riso"]:
    if name == "riso":
        riso(f"{folder}/riso.png")
        continue
    scene = THEMES[name]()
    scene.render.filepath = f"{folder}/{name}.png"
    bpy.ops.render.render(write_still=True)
    if name == "ember":
        glowing(scene.render.filepath, (0.674, 0.23), 0.55, "#ff8a3a", 0.75)
    if name == "sakura":
        film(scene.render.filepath)
