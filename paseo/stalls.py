"""What stands at the level of the street: food stalls, their signs, machines, and the people."""

import bpy
import numpy as np
from houses import HALF
from scene import lamp, linear, matter
from shapes import cloth, solid, spin, turned

PALE, ROSE, LOVE = "#eafcff", "#ff8fb0", "#ff4f7d"
IRIS, FOAM, SUN = "#a87dff", "#7fd0ff", "#ffb85c"
CREAM, RED, NAVY = "#ffe9d2", "#c8201c", "#1d2f63"
COATS = ["#15121d", "#231a2b", "#1a2029", "#2b1719", "#29220f"]
SHAPES = {
    "pot": turned([(0, 1), (0.9, 1), (1, 0.98), (1, 0), (0, 0)], 24),
    "bottle": turned(
        [(0, 0), (0.5, 0), (0.5, 0.6), (0.2, 0.78), (0.18, 1), (0, 1)], 10
    ),
    "bulb": turned([(0, -1), (0.6, -0.8), (1, 0), (0.6, 0.8), (0, 1)], 12),
    "paper": turned(
        [
            (0.5, -1.08),
            (0.55, -1.0),
            *[
                ((1 - abs(z) ** 5 * 0.4) * (1 + 0.03 * np.cos(z * 11 * np.pi)), z)
                for z in np.linspace(-0.97, 0.97, 45)
            ],
            (0.55, 1.0),
            (0.5, 1.08),
        ],
        28,
    ),
}
# What is sold, the ground of its sign, and the ink on it
FOOD = [
    ("ラーメン", "#ffe6cf", RED),
    ("餃子", RED, CREAM),
    ("焼鳥", "#ffd9a0", "#2a0f0c"),
    ("おでん", NAVY, CREAM),
    ("うどん", "#f3ead9", "#1c1a2e"),
    ("カレー", "#ffc24a", "#5a0f0c"),
    ("居酒屋", RED, CREAM),
    ("酒", "#e9e2ff", "#1c1633"),
    ("寿司", "#dff0ff", "#12306b"),
    ("たこ焼き", RED, "#ffe9a8"),
    ("牛丼", "#ff9a3c", "#2a0f0c"),
    ("喫茶", "#2b1a3f", "#ffc4d8"),
    ("定食", "#f3ead9", "#7a1410"),
    ("天ぷら", "#ffd9a0", "#7a1410"),
    ("カラオケ", "#3a1648", "#ff8fd0"),
    ("薬", "#d9ffe6", "#0d5c3a"),
]


# Where a stall is: its place, how it turns, its name, and the colour of its curtains
STALLS = [
    ((-6.9, 9.6, 0), 0.62, "ラーメン", "#b3150f"),
    ((7.9, 10.6, 0), -0.6, "おでん", NAVY),
    ((-7.4, 21.5, 0.18), 0.5, "焼鳥", "#7a1f12"),
    ((7.6, 22.5, 0.18), -0.5, "たこ焼き", "#b3150f"),
    ((-7.4, 34, 0.18), 0.45, "うどん", NAVY),
    ((7.6, 36, 0.18), -0.45, "餃子", "#b3150f"),
    ((-7.4, 49, 0.18), 0.4, "寿司", NAVY),
    ((7.6, 52, 0.18), -0.4, "カレー", "#8a4a0c"),
    ((-7.4, 68, 0.18), 0.4, "酒", "#4a1f5c"),
    ((7.6, 72, 0.18), -0.4, "定食", "#7a1f12"),
]


def board(town, at, words, size, ground, ink, down=True, light=0.62, deep=0.24):
    """A box of light with words painted on it, in a frame of iron. It faces the reader."""
    many = len(words)
    long, short = many * size + size * 0.35, size * 1.32
    wide, tall = (short, long) if down else (long, short)
    x, y, z = at
    town.add("rust", (x, y + deep / 2, z), (wide + 0.09, deep, tall + 0.09))
    town.add("board", (x, y - 0.012, z), (wide, 0.02, tall), linear(ground, light))
    town.write(
        words,
        (x, y - 0.03, z),
        size,
        ink,
        0.95 if ink in (CREAM, "#ffc4d8", "#ff8fd0", "#ffe9a8") else 0,
        down,
    )


def tubes(town, at, words, size, color, down=True, much=2.6):
    """Words of neon on a dark sheet."""
    many = len(words)
    long, short = many * size + size * 0.3, size * 1.25
    wide, tall = (short, long) if down else (long, short)
    x, y, z = at
    town.add("dark", (x, y + 0.06, z), (wide, 0.08, tall))
    town.write(words, (x, y - 0.03, z), size, color, much, down)
    for edge in (-1, 1):
        town.add(
            "sign", (x + edge * wide * 0.5, y, z), (0.03, 0.03, tall), linear(color, 5)
        )
        town.add(
            "sign", (x, y, z + edge * tall * 0.5), (wide, 0.03, 0.03), linear(color, 5)
        )


def body(scene, frame, at, coat, head=None, seated=False, turn=0.0):
    """Someone in the light of a stall. With no `head`, they wear a hood.

    The parts melt into one, so that a coat falls over them.
    """
    roll, parts = frame.roll, []
    hip = 0.62 if seated else 0.92
    bow = roll.uniform(0.1, 0.3) if seated else 0.08

    def part(shape, place, size, tilt=(0, 0, 0), material=coat):
        parts.append(solid(scene, shape, place, material, size, tilt))

    part("uv_sphere", (0, 0, hip + 0.04), (0.23, 0.2, 0.17))
    part("cylinder", (0, bow * 0.25, hip + 0.27), (0.2, 0.145, 0.27), (-bow, 0, 0))
    part("uv_sphere", (0, bow * 0.5, hip + 0.5), (0.235, 0.15, 0.13))
    top = np.array([0, 0.06 + bow * 0.75, hip + 0.76])
    if not head:
        part("uv_sphere", top + [0, -0.02, 0], (0.128, 0.15, 0.155))
        part("cylinder", top + [0, -0.05, -0.15], (0.115, 0.1, 0.1))
        part("uv_sphere", top + [0, -0.11, -0.12], (0.11, 0.07, 0.08))
    for side in (-1, 1):
        out = roll.uniform(0.24, 0.3)
        part(
            "cylinder",
            (side * 0.245, bow * 0.5 + 0.07, hip + 0.37),
            (0.075, 0.08, 0.17),
            (-0.55, side * -0.25, 0),
        )
        part(
            "cylinder",
            (side * out, bow * 0.5 + 0.29, hip + 0.29),
            (0.06, 0.06, 0.16),
            (-1.35, 0, side * 0.3),
        )
        if seated:
            part(
                "cylinder",
                (side * 0.12, 0.2, 0.64),
                (0.1, 0.1, 0.24),
                (np.pi / 2, 0, 0),
            )
            part("cylinder", (side * 0.13, 0.4, 0.36), (0.07, 0.075, 0.3))
        else:
            part("cylinder", (side * 0.1, 0, 0.45), (0.095, 0.11, 0.46))
    if seated:
        # the coat hangs over the stool
        part("cylinder", (0, -0.07, hip - 0.1), (0.24, 0.17, 0.16))
    bpy.ops.object.select_all(action="DESELECT")
    for one in parts:
        one.select_set(True)
    whole = parts[0]
    bpy.context.view_layer.objects.active = whole
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    melt = whole.modifiers.new("melt", "REMESH")
    melt.mode, melt.voxel_size, melt.use_smooth_shade = "VOXEL", 0.016, True
    soft = whole.modifiers.new("soft", "SMOOTH")
    soft.factor, soft.iterations = 0.5, 7
    folds = bpy.data.textures.get("folds") or bpy.data.textures.new("folds", "CLOUDS")
    folds.noise_scale = 0.13
    cloth_ = whole.modifiers.new("folds", "DISPLACE")
    cloth_.texture, cloth_.strength, cloth_.texture_coords = folds, 0.02, "GLOBAL"
    whole.location, whole.rotation_euler = frame.world(at), (0, 0, frame.yaw + turn)
    if head:
        near = lambda p: tuple(frame.world(np.array(at) + spin(turn) @ np.array(p)))
        solid(
            scene, "cylinder", near(top - [0, 0.02, 0.14]), head, (0.055, 0.055, 0.08)
        )
        solid(scene, "uv_sphere", near(top), head, (0.098, 0.115, 0.135))


def steam(scene, town, at, wide, tall, much=0.5):
    """Steam over a pot: a sheet that faces the reader, with soft and torn edges."""
    bpy.ops.mesh.primitive_plane_add(
        size=1, location=town.world(at), rotation=(np.pi / 2, 0, 0)
    )
    one = bpy.context.object
    one.scale = (wide, tall, 1)
    material = bpy.data.materials.get("steam")
    if not material:
        material = bpy.data.materials.new("steam")
        material.use_nodes = True
        tree = material.node_tree
        tree.nodes.clear()
        new, link = tree.nodes.new, tree.links.new
        place, middle = new("ShaderNodeTexCoord"), new("ShaderNodeMapping")
        middle.inputs["Location"].default_value = (-1, -1, 0)
        middle.inputs["Scale"].default_value = (2, 2, 0)
        ball, noise = new("ShaderNodeTexGradient"), new("ShaderNodeTexNoise")
        ball.gradient_type = "SPHERICAL"
        noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = (
            1.1,
            6,
        )
        noise.inputs["Distortion"].default_value = 1.2
        span, by = new("ShaderNodeMapRange"), new("ShaderNodeMath")
        span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = (
            0.4,
            0.75,
        )
        by.operation = "MULTIPLY"
        soft = new("ShaderNodeMath")
        soft.operation, soft.inputs[1].default_value = "MULTIPLY", much
        clear, thin, mix = (
            new("ShaderNodeBsdfTransparent"),
            new("ShaderNodeEmission"),
            new("ShaderNodeMixShader"),
        )
        thin.inputs["Color"].default_value = (*linear("#ffc9b0"), 1)
        thin.inputs["Strength"].default_value = 0.55
        out = new("ShaderNodeOutputMaterial")
        link(place.outputs["Generated"], middle.inputs["Vector"])
        link(middle.outputs[0], ball.inputs["Vector"])
        world = new("ShaderNodeNewGeometry")
        link(world.outputs["Position"], noise.inputs["Vector"])
        link(noise.outputs[0], span.inputs["Value"])
        link(ball.outputs[1], by.inputs[0])
        link(span.outputs[0], by.inputs[1])
        link(by.outputs[0], soft.inputs[0])
        link(soft.outputs[0], mix.inputs[0])
        link(clear.outputs[0], mix.inputs[1])
        link(thin.outputs[0], mix.inputs[2])
        link(mix.outputs[0], out.inputs["Surface"])
        material.cycles.emission_sampling = "NONE"
    one.data.materials.append(material)


def crates(town, x, y, z=0.0):
    """Beer crates and boxes, one on the other, never quite straight."""
    roll = town.roll
    for step in range(int(roll.integers(2, 5))):
        color = roll.choice(["#d9a21c", "#b3271e", "#2b4a9c", "#8a6a4a"])
        turn = spin(roll.normal(0, 0.12))
        up = z + step * 0.33
        town.add(
            "paint", (x, y, up + 0.15), (0.46, 0.36, 0.28), linear(color, 0.8), turn
        )
        for hole in (-0.13, 0, 0.13):
            town.add("dark", (x + hole, y, up + 0.2), (0.09, 0.375, 0.08), turn=turn)


def machine(town, at, yaw, color):
    """A vending machine: rows of drinks behind a lit window."""
    roll = town.roll
    with town.placed(at, yaw):
        town.add("paint", (0, 0.4, 0.95), (1.05, 0.72, 1.9), linear(color, 0.75))
        town.add("sign", (0, 0.03, 1.28), (0.92, 0.03, 1.02), linear("#e6f0ff", 0.55))
        for row in range(3):
            z = 0.88 + row * 0.34
            town.add("metal", (0, -0.01, z - 0.04), (0.92, 0.08, 0.02))
            for cell in range(8):
                tone = roll.choice(
                    ["#d8281c", "#f2b01e", "#2f6fd0", "#2f9e5a", "#f0ece4", "#5a2f1e"]
                )
                town.shape(
                    "paint",
                    "bottle",
                    (-0.39 + cell * 0.112, -0.02, z - 0.03),
                    (0.085, 0.085, 0.22),
                    linear(tone, 1.0),
                )
                town.add(
                    "sign",
                    (-0.39 + cell * 0.112, -0.035, z - 0.055),
                    (0.05, 0.01, 0.02),
                    linear("#ff6a4a", 1.6),
                )
        town.add("dark", (0, 0.03, 0.34), (0.7, 0.04, 0.22))
        town.add("sign", (0, 0.03, 1.84), (0.92, 0.03, 0.07), linear(FOAM, 2.2))


def stall(town, at, yaw, words, color, ink, wide=3.3, guests=2, over=None, papers=0):
    """A food stall: a counter under a roof of iron, curtains with its name, and warm light."""
    scene, roll, deep = town.scene, town.roll, 1.8
    skin = matter("skin", "#a8674a", 0.6)
    with town.placed(at, yaw):
        # the counter
        town.add("wood", (0, 0.35, 0.47), (wide, 0.5, 0.94))
        for plank in np.linspace(-0.47, 0.47, 12):
            town.add("dark", (plank * wide, 0.095, 0.47), (0.02, 0.012, 0.92))
        town.add("wood", (0, 0.2, 0.98), (wide + 0.2, 0.75, 0.06))
        town.add("wood", (0, 0.5, 1.2), (wide, 0.26, 0.05))
        # what holds the roof, which hangs a little
        for x in (-wide / 2, wide / 2):
            for y in (0.02, deep):
                town.add(
                    "wood",
                    (x, y, 1.25),
                    (0.09, 0.09, 2.5),
                    turn=spin(lean=roll.normal(0, 0.012)),
                )
        lean = roll.normal(0, 0.02)
        town.add(
            "tin",
            (0, deep / 2 - 0.25, 2.74),
            (wide + 0.8, deep + 1.3, 0.05),
            turn=spin(nod=0.16, lean=lean),
        )
        town.add(
            "cloth",
            (0, -0.72, 2.46),
            (wide + 0.8, 0.02, 0.24),
            linear(color, 0.8),
            turn=spin(lean=lean),
        )
        # the back, in the light: shelves, bottles, and the prices on strips of paper
        town.add("wood", (0, deep, 1.35), (wide, 0.06, 2.4))
        for x in (-wide / 2, wide / 2):
            town.add("wood", (x, deep * 0.75, 1.3), (0.05, deep * 0.5, 2.3))
        for z in (1.55, 1.95):
            town.add("wood", (0, deep - 0.15, z), (wide * 0.94, 0.24, 0.035))
            x = -wide * 0.45
            while x < wide * 0.45:
                w, h = roll.uniform(0.07, 0.13), roll.uniform(0.17, 0.32)
                tone = roll.choice(
                    ["#7a4a1e", "#2f5c3a", "#d9d2c4", "#8a1f1a", "#caa24a", "#f0ece4"]
                )
                town.shape(
                    "paint",
                    "bottle",
                    (x, deep - 0.16, z + 0.02),
                    (w, w, h),
                    linear(tone, 0.9),
                )
                x += w * roll.uniform(1.1, 2)
        for x in np.arange(-0.44, 0.45, 0.11):
            town.add(
                "paint",
                (x * wide, deep - 0.05, 2.3),
                (0.13, 0.01, 0.34),
                linear(CREAM, 0.9),
                spin(lean=roll.normal(0, 0.05)),
            )
            for z in (2.39, 2.31, 2.23):
                town.add("dark", (x * wide, deep - 0.06, z), (0.055, 0.006, 0.045))
        # pots, bowls, and steam
        for x in (-0.62, 0.1):
            town.shape("steel", "pot", (x, 0.95, 0.95), (0.24, 0.24, 0.36))
            steam(scene, town, (x, 0.75, 1.95), 1.1, 1.7)
        town.add("metal", (0, 1.0, 0.86), (wide * 0.9, 0.6, 0.12))
        for x in np.linspace(-0.4, 0.4, 5):
            town.shape(
                "paint",
                "pot",
                (x * wide + roll.uniform(-0.1, 0.1), 0.12, 1.01),
                (0.095, 0.095, 0.085),
                linear(roll.choice(["#b3271e", "#e8e0d4", "#23366b"]), 0.9),
            )
        # the curtains, each with one letter
        many = {1: 3, 2: 4}.get(len(words), len(words))
        part = wide * 0.94 / many
        town.add("wood", (0, -0.3, 2.33), (wide, 0.03, 0.03))
        for step in range(many):
            x = (step - (many - 1) / 2) * part
            sign = step - (many - len(words)) // 2
            with town.placed(
                (x, -0.31, 2.33), 0, roll.normal(0, 0.012), roll.normal(0.05, 0.05)
            ):
                town.add(
                    "noren",
                    (0, 0, -0.3),
                    (part * 0.965, 0.012, 0.6),
                    linear(color, 1.0),
                )
                if 0 <= sign < len(words):
                    size = min(part * 0.72, 0.5)
                    town.write(words[sign], (0, -0.012, -0.3), size, ink, 0.95)
        # light: bulbs on their wire, and what they give
        for x in np.linspace(-0.33, 0.33, 3):
            town.shape(
                "sign",
                "bulb",
                (x * wide, 0.35, 2.22),
                (0.05, 0.05, 0.07),
                linear("#ffcf90", 14),
            )
            town.pipe([(x * wide, 0.35, 2.28), (x * wide, 0.35, 2.7)], 0.008, "cable")
        lamp(
            scene,
            town.world((0, 0.7, 2.55)),
            town.world((0, 0.65, 0)),
            "#ffa860",
            130,
            (wide * 0.8, 0.9),
        )
        scene.collection.objects[-1].rotation_euler[2] = town.yaw
        scene.collection.objects[-1].visible_camera = False
        lamp(
            scene,
            town.world((0, -1.0, 1.75)),
            town.world((0, -3.4, 0)),
            "#ff9a5c",
            45,
            (wide * 0.8, 0.5),
        )
        scene.collection.objects[-1].visible_camera = False
        # the cook, the guests, and their stools
        body(
            scene,
            town,
            (0.55, 1.35, -0.3),
            matter("shirt", "#b9b2b8", 0.8),
            skin,
            turn=np.pi + 0.3,
        )
        town.add("paint", (0.55, 1.25, 1.47), (0.23, 0.27, 0.05), linear(CREAM, 0.9))
        seats = np.linspace(-0.36, 0.36, 4)
        taken = roll.permutation(4)[:guests]
        for step, x in enumerate(seats):
            town.shape(
                "paint",
                "pot",
                (x * wide, -0.42, 0.52),
                (0.17, 0.17, 0.07),
                linear("#a3221c", 0.8),
            )
            town.pipe([(x * wide, -0.42, 0.02), (x * wide, -0.42, 0.54)], 0.03, "rust")
            if step in taken:
                body(
                    scene,
                    town,
                    (x * wide, -0.42, 0),
                    matter("guest", roll.choice(COATS), 0.75),
                    None,
                    True,
                    roll.normal(0, 0.15),
                )
        # what stands beside it
        crates(town, -wide / 2 - 0.45, 0.5)
        town.shape(
            "paint",
            "pot",
            (wide / 2 + 0.3, 1.0, 0),
            (0.17, 0.17, 1.1),
            linear("#7d8288", 0.6),
        )
        if over:
            board(
                town,
                (0, -0.55, 3.05),
                over,
                0.42,
                "#ffe6cf",
                RED,
                down=False,
                light=0.7,
            )
            for x in (-0.6, 0.6):
                town.pipe([(x, -0.4, 2.6), (x, -0.4, 3.3)], 0.025, "rust")
        for step in range(papers):
            x = (-1 if step % 2 == 0 else 1) * (wide / 2 + 0.2)
            town.shape("paper", "paper", (x, -0.62, 1.93), (0.2, 0.2, 0.36))
            town.pipe([(x, -0.62, 2.3), (x, -0.62, 2.55)], 0.01, "cable")
            town.write("ラーメン", (x, -0.835, 1.93), 0.15, "#1a0606", 0, True)


def standing(town, x, y, words, ground, ink, z=0.0, turn=0.0):
    """A lit sign on the ground, before a door."""
    with town.placed((x, y, z), turn):
        size = min(0.44, 1.35 / len(words))
        board(
            town,
            (0, 0, 0.22 + (len(words) + 0.35) * size / 2),
            words,
            size,
            ground,
            ink,
            light=0.75,
            deep=0.2,
        )
        town.add("dark", (0, 0.1, 0.09), (0.6, 0.45, 0.16))
        town.pipe([(0.1, 0.2, 0.1), (0.4, 0.5, 0.02), (0.9, 1.3, 0.02)], 0.012, "cable")


def fronts(town, side, near, far):
    """The ground floor: open counters, shutters, machines, and a sign on each front."""
    roll, a = town.roll, near
    x = side * (HALF - 0.05)
    face = ("x", x, -side)
    up = 0.18
    while a < far - 1.6:
        wide = min(roll.uniform(2.6, 4.8), far - a)
        m = a + wide / 2
        name, ground, ink = FOOD[int(roll.integers(len(FOOD)))]
        kind = roll.choice(
            ["open", "shut", "machines", "door"], p=[0.42, 0.2, 0.18, 0.2]
        )
        town.put(
            "wood" if kind == "open" else "tile", face, m, 2.2, -0.1, (wide, 4.4, 0.2)
        )
        if kind == "open":
            town.put(
                "room",
                face,
                m,
                1.55,
                0.03,
                (wide * 0.88, 2.1, 0.04),
                linear("#ff9a58", 0.42),
            )
            for shelf in (1.5, 1.95, 2.35):
                town.put("wood", face, m, shelf, 0.12, (wide * 0.8, 0.04, 0.2))
                b = m - wide * 0.38
                while b < m + wide * 0.38 and near < 60:
                    w, h = roll.uniform(0.08, 0.16), roll.uniform(0.16, 0.34)
                    tone = roll.choice(
                        ["#7a4a1e", "#2f5c3a", "#d9d2c4", "#8a1f1a", "#caa24a"]
                    )
                    town.shape(
                        "paint",
                        "bottle",
                        (x - side * 0.13, b, shelf + 0.02),
                        (w, w, h),
                        linear(tone, 0.8),
                    )
                    b += w * roll.uniform(1.1, 2.2)
            town.put("wood", face, m, up + 0.5, 0.8, (wide * 0.86, 1.0, 0.5))
            tone = roll.choice([RED, NAVY, "#4a2a6b", "#7a1f3a"])
            for q in np.linspace(-0.36, 0.36, 4):
                town.put(
                    "noren",
                    face,
                    m + q * wide,
                    2.25,
                    1.05,
                    (wide * 0.225, 0.62, 0.012),
                    linear(tone, 1.0),
                    spin(lean=roll.normal(0, 0.05)),
                )
            for q in (-0.25, 0.25):
                town.shape(
                    "sign",
                    "bulb",
                    (x - side * 0.8, m + q * wide, 2.55),
                    (0.06, 0.06, 0.08),
                    linear("#ffcf90", 11),
                )
            if near < 60:
                town.add("dark", (x - side * 1.2, m, up + 0.5), (0.3, 0.3, 0.06))
        elif kind == "shut":
            town.put("shutter", face, m, 1.6, 0.05, (wide * 0.86, 2.9, 0.08))
            for _ in range(3):
                crates(town, x - side * 0.6, m + roll.uniform(-0.4, 0.4) * wide, up)
        elif kind == "machines":
            for q in np.arange(-0.5 * wide + 0.65, 0.5 * wide - 0.4, 1.15):
                machine(
                    town,
                    (x - side * 0.95, m + q, up),
                    -side * np.pi / 2,
                    roll.choice(["#d9d6dc", "#b3201c", "#1f4fa8", "#d9d6dc"]),
                )
        else:
            town.put(
                "room",
                face,
                m,
                1.4,
                0.03,
                (1.1, 2.3, 0.04),
                linear(roll.choice([ROSE, FOAM, IRIS, SUN]), 0.45),
            )
            town.put("dark", face, m, 1.4, 0.07, (0.05, 2.3, 0.05))
            town.put(
                "sign",
                face,
                m,
                2.7,
                0.12,
                (1.3, 0.04, 0.05),
                linear(roll.choice([ROSE, FOAM, IRIS]), 6),
            )
        # an awning of iron or cloth, that has seen many summers
        out = roll.uniform(1.2, 2.0)
        town.put(
            roll.choice(["tin", "cloth"]),
            face,
            m,
            3.0,
            out / 2,
            (wide * 0.98, 0.05, out),
            linear(roll.choice(["#7a2a2a", "#2a4a6b", "#5b4a72"]), 0.7),
            town.slope(face, roll.uniform(0.16, 0.34)),
        )
        # the sign that stands out of the wall, towards who comes
        size = roll.uniform(0.42, 0.66)
        if len(name) > 3:
            size *= 0.8
        at = (
            x - side * (roll.uniform(0.3, 0.9) + size * 0.66),
            a + 0.35,
            3.3 + len(name) * size / 2 + abs(roll.normal(0, 1.1)),
        )
        if roll.random() < 0.72:
            board(town, at, name, size, ground, ink)
        else:
            tubes(town, at, name, size, roll.choice([ROSE, LOVE, FOAM, SUN]))
        for q in (-0.3, 0.3):
            town.add(
                "rust",
                ((x + at[0]) / 2, a + 0.42, at[2] + q * len(name) * size),
                (abs(x - at[0]), 0.05, 0.05),
            )
        free = all(p[0] * side < 0 or abs(p[1] + 0.8 - a) > 2.8 for p, *_ in STALLS)
        if roll.random() < 0.6 and free:
            name, ground, ink = FOOD[int(roll.integers(len(FOOD)))]
            standing(
                town,
                x - side * roll.uniform(1.6, 2.3),
                a + 0.2,
                name,
                ground,
                ink,
                up,
                roll.normal(0, 0.1),
            )
        a += wide


def noren(name):
    """A curtain with a light behind it."""
    one = cloth("#ffffff")
    one.name = name
    tree = one.node_tree
    tint = tree.nodes.new("ShaderNodeAttribute")
    tint.attribute_name = "tint"
    thin = next(n for n in tree.nodes if n.type == "BSDF_TRANSLUCENT")
    both, flat = (
        tree.nodes.new("ShaderNodeAddShader"),
        tree.nodes.new("ShaderNodeEmission"),
    )
    flat.inputs["Strength"].default_value = 0.16
    tree.links.new(tint.outputs["Color"], thin.inputs["Color"])
    tree.links.new(tint.outputs["Color"], flat.inputs["Color"])
    next(n for n in tree.nodes if n.type == "MIX_SHADER").inputs[0].default_value = 0.04
    out = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    old = out.inputs["Surface"].links[0].from_socket
    tree.links.new(old, both.inputs[0])
    tree.links.new(flat.outputs[0], both.inputs[1])
    tree.links.new(both.outputs[0], out.inputs["Surface"])
    one.cycles.emission_sampling = "NONE"
    return one


def paper():
    """The paper of a lantern, brighter where its lamp is."""
    one = bpy.data.materials.new("paper")
    one.use_nodes = True
    tree = one.node_tree
    tree.nodes.clear()
    edge, ramp = (
        tree.nodes.new("ShaderNodeLayerWeight"),
        tree.nodes.new("ShaderNodeValToRGB"),
    )
    light, out = (
        tree.nodes.new("ShaderNodeEmission"),
        tree.nodes.new("ShaderNodeOutputMaterial"),
    )
    points = ramp.color_ramp.elements
    points[0].position, points[0].color = 0.0, (*linear("#ff5a36", 1.0), 1)
    points[1].position, points[1].color = 1.0, (*linear("#8a0c0c", 0.35), 1)
    tree.links.new(edge.outputs["Facing"], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], light.inputs["Color"])
    tree.links.new(light.outputs[0], out.inputs["Surface"])
    return one
