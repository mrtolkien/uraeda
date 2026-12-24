"""A street of a city that never sleeps, after the rain, and the tree of light that grows in it."""

import os

import bpy
import numpy as np

from scene import camera, field, lamp, linear, matter, start

BLACK = (0, 0, 0)
PALE, ROSE, LOVE = "#eafcff", "#ff8fb0", "#ff4f7d"
IRIS, FOAM, SUN = "#a87dff", "#7fd0ff", "#ffb85c"
# The rooms behind the windows, and the fronts of the shops
WARM, COLD = ["#ffb48a", "#ffcf9a", "#ff9a8a"], ["#c4a7ff", "#ffb0c8", "#9ccfe8"]
SHOPS = [ROSE, IRIS, FOAM, SUN, LOVE, "#ff6a4a"]
NAMES = ["寿司", "修理", "義体", "電子部品", "麺", "中古", "酒", "質", "喫茶", "記憶"]
# From the middle of the road to the walls, in metres
HALF = 11
# Side, distance, foot, size, words, colour, and whether it is a box of light or a tube
SIGNS = [
    (-1, 17, 8.4, 2.3, "裏枝", ROSE, "tube"),
    (-1, 27.5, 15, 2.2, "夢幻", IRIS, "box"),
    (-1, 41, 7, 1.8, "喫茶", FOAM, "tube"),
    (-1, 84, 10, 3.0, "桜", LOVE, "box"),
    (-1, 104, 22, 4.2, "未来", FOAM, "tube"),
    (1, 18.5, 10.6, 2.0, "分岐点", FOAM, "tube"),
    (1, 27, 5.6, 1.5, "花", LOVE, "tube"),
    (1, 47, 5.4, 1.7, "承認", IRIS, "tube"),
    (1, 58, 8, 2.0, "酒場", SUN, "box"),
]


def blocks(scene, name, boxes, material):
    """Boxes in one mesh. Each is (middle, size, colour), and the colour is light when above 1."""
    many = len(boxes)
    if not many:
        return None
    middle = np.array([b[0] for b in boxes], dtype=np.float64)[:, None]
    size = np.array([b[1] for b in boxes], dtype=np.float64)[:, None]
    tint = np.array([b[2] for b in boxes], dtype=np.float32)
    corner = np.array(
        [
            (x, y, z)
            for z in (-0.5, 0.5)
            for x, y in ((-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5))
        ]
    )
    side = np.array(
        [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]
    )
    points = (middle + corner[None] * size).reshape(-1, 3)
    faces = (side[None] + 8 * np.arange(many)[:, None, None]).reshape(-1)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.loops.add(len(faces))
    mesh.loops.foreach_set("vertex_index", faces.astype(np.int32))
    mesh.polygons.add(many * 6)
    mesh.polygons.foreach_set("loop_start", np.arange(0, many * 24, 4, dtype=np.int32))
    mesh.update()
    layer = mesh.attributes.new("tint", "FLOAT_COLOR", "FACE")
    whole = np.concatenate([tint, np.ones((many, 1), np.float32)], 1)
    layer.data.foreach_set("color", np.repeat(whole, 6, 0).ravel())
    mesh.materials.append(material)
    one = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(one)
    return one


def many(scene, name, shape, spots, material):
    """One small shape at many places: each spot is (middle, size, turn, colour)."""
    points, faces = shape
    points = np.asarray(points, float)
    count, corners = len(spots), len(faces[0])
    at = np.array([p[0] for p in spots], float)[:, None]
    size = np.array([np.broadcast_to(p[1], 3) for p in spots], float)[:, None]
    a, b, c = np.array([p[2] for p in spots], float).T
    ca, sa, cb, sb, cc, sc = (
        np.cos(a),
        np.sin(a),
        np.cos(b),
        np.sin(b),
        np.cos(c),
        np.sin(c),
    )
    turn = np.stack(
        [
            np.stack([cb * cc, sa * sb * cc - ca * sc, ca * sb * cc + sa * sc], -1),
            np.stack([cb * sc, sa * sb * sc + ca * cc, ca * sb * sc - sa * cc], -1),
            np.stack([-sb, sa * cb, ca * cb], -1),
        ],
        1,
    )
    whole = np.einsum("nij,nkj->nki", turn, points[None] * size) + at
    index = (
        np.array(faces)[None] + len(points) * np.arange(count)[:, None, None]
    ).reshape(-1)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(count * len(points))
    mesh.vertices.foreach_set("co", whole.astype(np.float32).ravel())
    mesh.loops.add(len(index))
    mesh.loops.foreach_set("vertex_index", index.astype(np.int32))
    mesh.polygons.add(count * len(faces))
    mesh.polygons.foreach_set(
        "loop_start", np.arange(0, len(index), corners, dtype=np.int32)
    )
    mesh.polygons.foreach_set("use_smooth", np.ones(count * len(faces), dtype=bool))
    mesh.update()
    layer = mesh.attributes.new("tint", "FLOAT_COLOR", "FACE")
    tint = np.concatenate(
        [np.array([p[3] for p in spots], np.float32), np.ones((count, 1), np.float32)],
        1,
    )
    layer.data.foreach_set("color", np.repeat(tint, len(faces), 0).ravel())
    mesh.materials.append(material)
    one = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(one)
    return one


def turned(profile, sides=14):
    """A shape turned on a lathe, from its (reach, height) points."""
    w = np.arange(sides) / sides * 2 * np.pi
    points = [(r * np.cos(a), r * np.sin(a), z) for r, z in profile for a in w]
    faces = [
        (
            k * sides + i,
            k * sides + (i + 1) % sides,
            (k + 1) * sides + (i + 1) % sides,
            (k + 1) * sides + i,
        )
        for k in range(len(profile) - 1)
        for i in range(sides)
    ]
    return points, faces


PETAL = (
    [
        (0, -1, 0),
        (0.62, -0.25, 0.12),
        (0.5, 0.7, 0.2),
        (0, 0.95, 0.08),
        (-0.5, 0.7, 0.2),
        (-0.62, -0.25, 0.12),
    ],
    [(0, 1, 2, 3, 4, 5)],
)
JARS = (
    turned([(0, 0), (0.5, 0), (0.5, 0.62), (0.2, 0.76), (0.18, 0.98), (0, 1)], 10),
    turned(
        [(0, 0), (0.46, 0), (0.5, 0.1), (0.5, 0.8), (0.42, 0.86), (0.42, 1), (0, 1)], 10
    ),
    turned(
        [
            (0, 0),
            (0.3, 0.02),
            (0.55, 0.35),
            (0.5, 0.65),
            (0.25, 0.85),
            (0.3, 1),
            (0, 1),
        ],
        10,
    ),
)


def shining(name, sampled=True, grain=0.0):
    """A material that gives the light of the attribute `tint`."""
    one = bpy.data.materials.new(name)
    one.use_nodes = True
    tree = one.node_tree
    tree.nodes.clear()
    tint = tree.nodes.new("ShaderNodeAttribute")
    tint.attribute_name = "tint"
    light = tree.nodes.new("ShaderNodeEmission")
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(tint.outputs["Color"], light.inputs["Color"])
    tree.links.new(light.outputs[0], out.inputs["Surface"])
    if grain:
        place = tree.nodes.new("ShaderNodeNewGeometry")
        rough = tree.nodes.new("ShaderNodeTexNoise")
        rough.inputs["Scale"].default_value = grain
        span = tree.nodes.new("ShaderNodeMapRange")
        span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = (
            0.35,
            0.68,
        )
        span.inputs["To Min"].default_value, span.inputs["To Max"].default_value = (
            0.12,
            1.5,
        )
        tree.links.new(place.outputs["Position"], rough.inputs["Vector"])
        tree.links.new(rough.outputs[0], span.inputs["Value"])
        tree.links.new(span.outputs[0], light.inputs["Strength"])
    if not sampled:
        one.cycles.emission_sampling = "NONE"
    return one


def plain(name, color, much):
    """A light of one colour."""
    one = bpy.data.materials.new(name)
    one.use_nodes = True
    tree = one.node_tree
    tree.nodes.clear()
    light = tree.nodes.new("ShaderNodeEmission")
    light.inputs["Color"].default_value = (*linear(color), 1)
    light.inputs["Strength"].default_value = much
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(light.outputs[0], out.inputs["Surface"])
    return one


def concrete(name, color, rough=0.55):
    """A wall with stains that run down, seams between its panels, and a wet shine."""
    one = matter(name, color, rough, 0.0)
    tree = one.node_tree
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    tall = tree.nodes.new("ShaderNodeMapping")
    tall.inputs["Scale"].default_value = (0.9, 0.9, 0.09)
    stain = tree.nodes.new("ShaderNodeTexNoise")
    stain.inputs["Scale"].default_value, stain.inputs["Detail"].default_value = 1.3, 9
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = (
        0.32,
        0.72,
    )
    ramp.color_ramp.elements[0].color = (*linear(color, 0.25), 1)
    ramp.color_ramp.elements[1].color = (*linear(color, 1.5), 1)
    fine = tree.nodes.new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value, fine.inputs["Detail"].default_value = 3, 8
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = (
        0.35,
        0.05,
    )
    tree.links.new(place.outputs["Position"], tall.inputs["Vector"])
    tree.links.new(tall.outputs[0], stain.inputs["Vector"])
    tree.links.new(stain.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], solid.inputs["Base Color"])
    tree.links.new(place.outputs["Position"], fine.inputs["Vector"])
    tree.links.new(fine.outputs[0], bump.inputs["Height"])
    tree.links.new(bump.outputs[0], solid.inputs["Normal"])
    return one


def asphalt():
    """A road after the rain: still water in the hollows, and rough stone between them."""
    one = matter("asphalt", "#0b0d10", 0.3, 0.0, Specular_IOR_Level=0.9)
    tree = one.node_tree
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    pool = tree.nodes.new("ShaderNodeTexNoise")
    pool.inputs["Scale"].default_value, pool.inputs["Detail"].default_value = 0.28, 5
    span = tree.nodes.new("ShaderNodeMapRange")
    span.interpolation_type = "SMOOTHSTEP"
    span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = (
        0.44,
        0.6,
    )
    span.inputs["To Min"].default_value, span.inputs["To Max"].default_value = (
        0.025,
        0.24,
    )
    grain = tree.nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value, grain.inputs["Detail"].default_value = 14, 6
    much = tree.nodes.new("ShaderNodeMath")
    much.operation, much.inputs[1].default_value = "MULTIPLY", 1.7
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = 0.02
    tree.links.new(place.outputs["Position"], pool.inputs["Vector"])
    tree.links.new(place.outputs["Position"], grain.inputs["Vector"])
    tree.links.new(pool.outputs[0], span.inputs["Value"])
    tree.links.new(span.outputs[0], solid.inputs["Roughness"])
    tree.links.new(span.outputs[0], much.inputs[0])
    tree.links.new(much.outputs[0], bump.inputs["Strength"])
    tree.links.new(grain.outputs[0], bump.inputs["Height"])
    tree.links.new(bump.outputs[0], solid.inputs["Normal"])
    return one


def mist(scene, low, high, color, thick, forward=0.45):
    """Air that catches the light, in a box."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    one = bpy.context.object
    one.location = [(a + b) / 2 for a, b in zip(low, high)]
    one.scale = [b - a for a, b in zip(low, high)]
    material = bpy.data.materials.new("mist")
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes.clear()
    air = tree.nodes.new("ShaderNodeVolumeScatter")
    air.inputs["Color"].default_value = (*linear(color), 1)
    air.inputs["Density"].default_value = thick
    air.inputs["Anisotropy"].default_value = forward
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(air.outputs[0], out.inputs["Volume"])
    one.data.materials.append(material)


def gothic():
    """A bold Japanese font that comes with macOS. Only the picture shows its letters."""
    folder = "/System/Library/Fonts"
    name = next(one for one in sorted(os.listdir(folder)) if one.endswith("W6.ttc"))
    return bpy.data.fonts.load(f"{folder}/{name}")


def letters(scene, words, at, turn, size, material, tube=0.0, font=None):
    """Words as solid letters, or as the glass tubes of a neon sign along their edges."""
    data = bpy.data.curves.new("letters", "FONT")
    data.body, data.size, data.font = words, size, font
    data.align_x, data.align_y = "CENTER", "CENTER"
    data.space_line = 0.82
    if tube:
        data.fill_mode, data.bevel_depth, data.bevel_resolution = "NONE", tube, 2
    else:
        data.extrude = size * 0.03
    data.materials.append(material)
    one = bpy.data.objects.new("letters", data)
    one.location, one.rotation_euler = at, (np.pi / 2, 0, turn)
    scene.collection.objects.link(one)
    return one


def wires(scene, lines, thick, material):
    """Cables, pipes, or trails of light, each a list of points."""
    data = bpy.data.curves.new("wires", "CURVE")
    data.dimensions, data.bevel_depth, data.bevel_resolution = "3D", thick, 2
    for line in lines:
        path = data.splines.new("POLY")
        path.points.add(len(line) - 1)
        path.points.foreach_set(
            "co", np.array([(*p, 1) for p in line], np.float32).ravel()
        )
    data.materials.append(material)
    scene.collection.objects.link(bpy.data.objects.new("wires", data))


def solid(scene, shape, at, material, size=(1, 1, 1), turn=(0, 0, 0), **more):
    getattr(bpy.ops.mesh, f"primitive_{shape}_add")(location=at, rotation=turn, **more)
    one = bpy.context.object
    one.scale = size
    one.data.materials.append(material)
    if shape != "cube":
        bpy.ops.object.shade_smooth()
    return one


def cloth(color):
    """The skin of an umbrella, that lets light through."""
    one = bpy.data.materials.new("cloth")
    one.use_nodes = True
    tree = one.node_tree
    tree.nodes.clear()
    thin = tree.nodes.new("ShaderNodeBsdfTranslucent")
    thin.inputs["Color"].default_value = (*linear(color, 0.8), 1)
    wet = tree.nodes.new("ShaderNodeBsdfGlossy")
    wet.inputs["Roughness"].default_value = 0.2
    mix = tree.nodes.new("ShaderNodeMixShader")
    mix.inputs[0].default_value = 0.22
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    tree.links.new(thin.outputs[0], mix.inputs[1])
    tree.links.new(wet.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs["Surface"])
    return one


def glazing(name):
    """A lit window: brighter near its lamp, with blinds, and the shade of what stands in the room."""
    one = shining(name, False)
    tree = one.node_tree
    light = next(n for n in tree.nodes if n.type == "EMISSION")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    parts = tree.nodes.new("ShaderNodeSeparateXYZ")
    blind = tree.nodes.new("ShaderNodeMath")
    blind.operation, blind.inputs[1].default_value = "MULTIPLY", 34
    wave = tree.nodes.new("ShaderNodeMath")
    wave.operation = "SINE"
    slat = tree.nodes.new("ShaderNodeMapRange")
    slat.inputs["From Min"].default_value = -1
    slat.inputs["To Min"].default_value, slat.inputs["To Max"].default_value = 0.45, 1.0
    room = tree.nodes.new("ShaderNodeTexNoise")
    room.inputs["Scale"].default_value, room.inputs["Detail"].default_value = 0.8, 1
    soft = tree.nodes.new("ShaderNodeMapRange")
    soft.inputs["From Min"].default_value, soft.inputs["From Max"].default_value = (
        0.3,
        0.7,
    )
    soft.inputs["To Min"].default_value, soft.inputs["To Max"].default_value = (
        0.25,
        1.15,
    )
    both = tree.nodes.new("ShaderNodeMath")
    both.operation = "MULTIPLY"
    tree.links.new(place.outputs["Position"], parts.inputs[0])
    tree.links.new(parts.outputs["Z"], blind.inputs[0])
    tree.links.new(blind.outputs[0], wave.inputs[0])
    tree.links.new(wave.outputs[0], slat.inputs["Value"])
    tree.links.new(place.outputs["Position"], room.inputs["Vector"])
    tree.links.new(room.outputs[0], soft.inputs["Value"])
    tree.links.new(slat.outputs[0], both.inputs[0])
    tree.links.new(soft.outputs[0], both.inputs[1])
    tree.links.new(both.outputs[0], light.inputs["Strength"])
    return one


class Street:
    """The street: its boxes, gathered by what they are made of and drawn at once."""

    def __init__(self, scene):
        self.scene, self.font = scene, gothic()
        self.roll = np.random.default_rng(5)
        self.wall, self.dark, self.metal, self.window, self.sign = [], [], [], [], []
        self.jars = [[], [], []]

    def put(self, kind, face, across, up, out, size, tint=(0, 0, 0)):
        """A box on a wall: `across` and `up` along it, `out` of it, towards the street."""
        axis, at, way = face
        a, u, o = size
        if axis == "x":
            kind.append(((at + way * out, across, up), (o, a, u), tint))
        else:
            kind.append(((across, at + way * out, up), (a, o, u), tint))

    def lit(self, floor_warm):
        color = self.roll.choice(WARM if self.roll.random() < floor_warm else COLD)
        return linear(color, 0.9 * float(np.exp(self.roll.normal(0.0, 0.7))))

    def facade(self, face, start_, end, foot, top, kind):
        """The floors of one wall: bands of glass, flats with balconies, or ribs."""
        roll, wide = self.roll, end - start_
        rise = {"glass": 3.6, "flats": 3.1, "ribs": 4.2}[kind]
        step = {"glass": 1.5, "flats": 2.7, "ribs": 2.0}[kind]
        many = max(int(wide / step), 1)
        step = wide / many
        for floor in range(int((top - foot) / rise)):
            z = foot + (floor + 0.5) * rise
            busy = roll.choice([0.06, 0.3, 0.62], p=[0.42, 0.4, 0.18])
            warm = roll.choice([0.85, 0.25])
            self.put(
                self.metal,
                face,
                (start_ + end) / 2,
                z - rise / 2,
                0.16,
                (wide, 0.22, 0.5),
            )
            for cell in range(many):
                a = start_ + (cell + 0.5) * step
                on = roll.random() < busy
                tint = self.lit(warm) if on else linear("#12202a", 0.12)
                tall = rise * (0.62 if kind != "flats" else 0.5)
                self.put(self.window, face, a, z, 0.03, (step * 0.8, tall, 0.06), tint)
                self.put(self.dark, face, a + step / 2, z, 0.12, (0.14, rise, 0.3))
                if on and roll.random() < 0.6:
                    self.put(
                        self.dark,
                        face,
                        a + roll.uniform(-0.2, 0.2) * step,
                        z,
                        0.075,
                        (0.06, tall, 0.04),
                    )
                if kind == "flats":
                    self.balcony(face, a, z, step)
                if kind == "ribs" and cell % 3 == 0:
                    self.put(self.wall, face, a - step / 2, z, 0.35, (0.5, rise, 0.7))

    def balcony(self, face, a, z, step):
        roll = self.roll
        if roll.random() < 0.45:
            self.put(self.metal, face, a, z - 1.2, 0.55, (step * 0.9, 0.1, 1.1))
            self.put(self.metal, face, a, z - 0.25, 1.08, (step * 0.9, 0.06, 0.06))
            for bar in np.linspace(-0.42, 0.42, 9):
                self.put(
                    self.metal, face, a + bar * step, z - 0.7, 1.08, (0.035, 0.9, 0.035)
                )
        if roll.random() < 0.35:
            self.put(
                self.wall, face, a + 0.2 * step, z - 0.95, 0.45, (0.95, 0.75, 0.45)
            )
            self.put(
                self.dark, face, a + 0.13 * step, z - 0.95, 0.68, (0.55, 0.55, 0.02)
            )

    def tower(self, side, near, far, depth, top, kind, foot=5.2):
        """A building with its foot on the pavement: `side` is -1 on the left and 1 on the right."""
        x = side * depth
        thick = 26
        middle = ((x + side * thick / 2), (near + far) / 2, top / 2)
        self.wall.append((middle, (thick, far - near, top), BLACK))
        self.facade(("x", x, -side), near + 0.4, far - 0.4, foot, top, kind)
        inner, outer = sorted((x + side * 0.4, x + side * thick))
        self.facade(("y", near, -1), inner, outer, foot, top, kind)
        roll = self.roll
        for _ in range(7):
            a, size = roll.uniform(near + 2, far - 2), roll.uniform(1, 4)
            self.wall.append(
                (
                    (x + side * roll.uniform(2, 9), a, top + size / 2),
                    (roll.uniform(1, 4), 2, size),
                    BLACK,
                )
            )
        for _ in range(3):
            tall = roll.uniform(6, 20)
            self.dark.append(
                (
                    (
                        x + side * roll.uniform(1, 6),
                        roll.uniform(near, far),
                        top + tall / 2,
                    ),
                    (0.14, 0.14, tall),
                    BLACK,
                )
            )
        for _ in range(int((far - near) / 3)):
            a = roll.uniform(near, far)
            self.put(self.dark, ("x", x, -side), a, top / 2, 0.6, (0.22, top, 0.22))

    def shops(self, side, near, far, depth):
        roll, a = self.roll, near
        face, x0 = ("x", side * depth, -side), side * depth
        colors = SHOPS
        while a < far - 2:
            wide = min(roll.uniform(3, 6), far - a)
            m, color = a + wide / 2, roll.choice(colors)
            kind = roll.choice(["jars", "door", "shut"], p=[0.55, 0.27, 0.18])
            if kind != "shut":
                self.put(
                    self.sign,
                    face,
                    m,
                    1.75,
                    0.04,
                    (wide * 0.86, 2.7, 0.06),
                    linear(color, 0.16 if kind == "jars" else 0.2),
                )
                self.put(
                    self.sign,
                    face,
                    m,
                    3.02,
                    0.2,
                    (wide * 0.8, 0.05, 0.16),
                    linear(color, 13),
                )
            if kind == "jars" and near < 95:
                for shelf in (0.45, 1.05, 1.65, 2.25):
                    self.put(self.dark, face, m, shelf, 0.2, (wide * 0.84, 0.045, 0.32))
                    self.put(
                        self.sign,
                        face,
                        m,
                        shelf - 0.035,
                        0.34,
                        (wide * 0.82, 0.015, 0.015),
                        linear(color, 3.2),
                    )
                    y = m - 0.41 * wide
                    while y < m + 0.39 * wide:
                        w, h = roll.uniform(0.09, 0.22), roll.uniform(0.2, 0.44)
                        tone = roll.choice(
                            [*colors, "#ffd9c0", "#1a1626", "#1a1626", "#1a1626"]
                        )
                        self.jars[int(roll.integers(3))].append(
                            (
                                (x0 - side * 0.22, y + w / 2, shelf + 0.03),
                                (w, w, h),
                                (0, 0, 0),
                                linear(tone, float(roll.uniform(0.1, 1.1))),
                            )
                        )
                        y += w * roll.uniform(1.05, 1.7)
            if kind == "door":
                for part in np.linspace(-0.33, 0.33, 4):
                    self.put(
                        self.sign,
                        face,
                        m + part * wide,
                        2.35,
                        0.32,
                        (wide * 0.205, 1.15, 0.03),
                        linear(roll.choice(["#d8281c", LOVE, IRIS]), 0.1),
                    )
                for part in (-0.2, 0.2):
                    self.put(
                        self.dark, face, m + part * wide, 0.8, 0.12, (0.05, 1.6, 0.05)
                    )
            if kind == "shut":
                for slat in np.arange(0.3, 3.1, 0.15):
                    self.put(self.metal, face, m, slat, 0.1, (wide * 0.86, 0.12, 0.12))
            for bar in np.linspace(-0.43, 0.43, 4):
                self.put(self.dark, face, m + bar * wide, 1.7, 0.4, (0.06, 2.9, 0.06))
            self.put(self.metal, face, m, 3.35, 0.95, (wide * 0.95, 0.12, 1.9))
            self.put(self.dark, face, m, 4.15, 0.5, (wide * 0.86, 1.0, 0.3))
            for z in (3.68, 4.62):
                self.put(
                    self.sign,
                    face,
                    m,
                    z,
                    0.68,
                    (wide * 0.86, 0.045, 0.045),
                    linear(color, 8),
                )
            if near < 100:
                words = roll.choice(NAMES)
                one = letters(
                    self.scene,
                    words,
                    (side * (depth - 0.68), m, 4.15),
                    -side * np.pi / 2,
                    0.72,
                    plain("name", color, 4.5),
                    0,
                    self.font,
                )
                one.data.extrude = 0
            a += wide

    def draw(self):
        for name, boxes, material in (
            ("wall", self.wall, concrete("wall", "#322c42")),
            ("dark", self.dark, matter("dark", "#0a0c0f", 0.45, 0.4)),
            ("metal", self.metal, concrete("metal", "#1c2226", 0.35)),
            ("window", self.window, glazing("windows")),
            ("sign", self.sign, shining("signs")),
        ):
            blocks(self.scene, name, boxes, material)
        glass = shining("jars", False)
        light = next(n for n in glass.node_tree.nodes if n.type == "EMISSION")
        edge, span = (
            glass.node_tree.nodes.new("ShaderNodeLayerWeight"),
            glass.node_tree.nodes.new("ShaderNodeMapRange"),
        )
        span.inputs["To Min"].default_value, span.inputs["To Max"].default_value = (
            1.5,
            0.1,
        )
        glass.node_tree.links.new(edge.outputs["Facing"], span.inputs["Value"])
        glass.node_tree.links.new(span.outputs[0], light.inputs["Strength"])
        for shape, spots in zip(JARS, self.jars):
            if spots:
                many(self.scene, "jars", shape, spots, glass)


def hanging(scene, town, plan):
    """The signs that stand out of the walls, over the street."""
    for side, y, foot, size, words, color, kind in plan:
        many = len(words)
        tall, wide = many * size * 0.95 + size * 0.5, size * 1.35
        x, z = side * (HALF - 0.4 - wide / 2), foot + tall / 2
        stacked, back = "\n".join(words), (0, 0, 0)
        town.dark.append(((x, y, z), (wide, 0.5, tall), back))
        for up in (0.2, 0.8):
            town.metal.append(
                ((x + side * wide / 2, y, foot + tall * up), (1.6, 0.16, 0.16), back)
            )
        at = (x, y - 0.36, z)
        if kind == "box":
            town.sign.append(
                ((x, y - 0.27, z), (wide * 0.93, 0.06, tall * 0.97), linear(color, 1.7))
            )
            letters(
                scene,
                stacked,
                at,
                0,
                size * 0.92,
                matter("ink", "#060608", 0.6),
                0,
                town.font,
            )
        else:
            letters(
                scene,
                stacked,
                at,
                0,
                size * 0.9,
                plain("tube", color, 7),
                size * 0.02,
                town.font,
            )
            letters(
                scene,
                stacked,
                (x, y - 0.3, z),
                0,
                size * 0.9,
                plain("core", color, 1.3),
                0,
                town.font,
            )
            for edge in (-1, 1):
                town.sign.append(
                    (
                        (x + edge * wide * 0.47, y - 0.29, z),
                        (0.07, 0.07, tall * 0.96),
                        linear(color, 8),
                    )
                )


def walker(scene, x, y, coat, skin, glow, lean=0.0, foot=0.0):
    """Someone in a long coat, under an umbrella whose stick is a tube of light."""
    z = foot
    for side in (-1, 1):
        solid(
            scene,
            "cylinder",
            (x + side * 0.11, y + side * 0.14, z + 0.36),
            coat,
            (0.065, 0.08, 0.36),
        )
    solid(
        scene,
        "cone",
        (x, y, z + 0.88),
        coat,
        (1, 0.72, 1),
        radius1=0.35,
        radius2=0.17,
        depth=1.15,
        vertices=24,
    )
    solid(scene, "uv_sphere", (x, y, z + 1.4), coat, (0.215, 0.14, 0.13))
    solid(scene, "uv_sphere", (x, y, z + 1.62), coat, (0.1, 0.12, 0.14))
    solid(
        scene,
        "cylinder",
        (x + 0.27, y - 0.05, z + 1.15),
        coat,
        (0.065, 0.075, 0.3),
        (0.35, 0.1, 0),
    )
    solid(
        scene,
        "cylinder",
        (x + 0.2 + lean * 0.4, y - 0.1, z + 1.7),
        glow,
        (0.017, 0.017, 0.45),
        (0, lean, 0),
    )
    solid(
        scene,
        "cone",
        (x + 0.2 + lean, y - 0.1, z + 2.1),
        skin,
        (1, 1, 1),
        (0, lean, 0.2),
        radius1=0.72,
        radius2=0.03,
        depth=0.27,
        vertices=8,
        end_fill_type="NOTHING",
    )


def crowd(scene, town, many, near, far, glows):
    roll = town.roll
    coat = matter("coat", "#0b0c10", 0.8)
    skins = [cloth(c) for c in ("#c9d4d8", "#20262c", "#20262c", glows[0])]
    tubes = [plain("stick", c, 30) for c in glows]
    for _ in range(many):
        y = roll.uniform(near, far)
        side = roll.choice([-1, 1])
        x = side * (HALF - roll.uniform(1.0, 2.6))
        walker(
            scene,
            x,
            y,
            coat,
            skins[int(roll.integers(4))],
            tubes[int(roll.integers(len(tubes)))],
            roll.uniform(-0.12, 0.12),
            0.18,
        )


def rain(scene, town, many, reach):
    roll = town.roll
    one = bpy.data.materials.new("rain")
    one.use_nodes = True
    tree = one.node_tree
    tree.nodes.clear()
    clear, light = (
        tree.nodes.new("ShaderNodeBsdfTransparent"),
        tree.nodes.new("ShaderNodeEmission"),
    )
    light.inputs["Color"].default_value = (*linear("#d8d0ff"), 1)
    light.inputs["Strength"].default_value = 0.5
    mix, out = (
        tree.nodes.new("ShaderNodeMixShader"),
        tree.nodes.new("ShaderNodeOutputMaterial"),
    )
    mix.inputs[0].default_value = 0.2
    tree.links.new(clear.outputs[0], mix.inputs[1])
    tree.links.new(light.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], out.inputs["Surface"])
    one.cycles.emission_sampling = "NONE"
    drops = []
    for _ in range(many):
        y = roll.uniform(1.5, reach)
        drops.append(
            (
                (roll.uniform(-HALF, HALF), y, roll.uniform(0, 26)),
                (0.006 + y * 0.0003, 0.006, roll.uniform(0.35, 0.9)),
                BLACK,
            )
        )
    blocks(scene, "rain", drops, one)


def pavement(scene, town):
    """The road, its kerbs, and the cables over it."""
    roll = town.roll
    field(
        scene,
        "road",
        np.linspace(-HALF - 2, HALF + 2, 2),
        np.linspace(-30, 900, 2),
        lambda x, y: x * 0,
        asphalt(),
    )
    curb = HALF - 3.2
    sides = [
        ((side * (curb + 2.5), 300, 0.09), (5, 700, 0.18), BLACK) for side in (-1, 1)
    ]
    blocks(scene, "walk", sides, concrete("walk", "#1a1e22", 0.22))
    cables = []
    for _ in range(22):
        y, z, sag = roll.uniform(44, 170), roll.uniform(6.5, 34), roll.uniform(0.6, 3.2)
        slant = roll.uniform(-5, 5)
        cables.append(
            [
                (a * HALF, y + a * slant, z - sag * (1 - a * a))
                for a in np.linspace(-1, 1, 24)
            ]
        )
    wires(scene, cables, 0.03, matter("cable", "#050607", 0.5))


def blossom(scene, at, tall, spread):
    """A tree of light in blossom. Each of its branches is a thread that starts at the root, so the trunk is all of them."""
    roll, tips = np.random.default_rng(4), []
    root = np.array(at, float)

    def grow(path, way, long, left):
        p, path = path[-1], list(path)
        for _ in range(5):
            way = way + roll.normal(0, 0.12, 3) * [1, 0.7, 0.8]
            way = way / np.linalg.norm(way)
            p = p + way * long / 5
            path.append(p)
        if left == 0:
            tips.append(np.array(path))
            return
        for part in range(3 if left > 3 else 2):
            turn = (
                way * 0.8
                + roll.normal(0, 0.55, 3) * [1.35 * spread, 0.8, 0.45]
                + [0, 0, 0.2 if left > 2 else 0.02]
            )
            grow(
                path,
                turn / np.linalg.norm(turn),
                long * roll.uniform(0.68, 0.86),
                left - 1,
            )

    # the trunk leans one way, then the other
    t = np.linspace(0, 1, 14)
    trunk = [
        root
        + np.array(
            [1.5 * np.sin(q * 4.4) * q**0.6, 0.5 * np.sin(q * 3), tall * 0.44 * q]
        )
        for q in t
    ]
    for way, long in (
        ((-0.95, 0.1, 0.62), 0.2),
        ((0.9, -0.1, 0.66), 0.2),
        ((-0.25, 0.2, 1.0), 0.19),
        ((0.35, 0.0, 1.0), 0.19),
    ):
        way = np.array(way) * [spread, 1, 1]
        grow(trunk, way / np.linalg.norm(way), tall * long, 5)
    steps = len(tips[0])
    thin = np.concatenate(
        [np.linspace(1.0, 0.62, 14), 0.62 * (1 - np.linspace(0, 1, steps - 14)) ** 1.5]
    )
    for part, (color, much, wide) in enumerate(
        (("#a98cff", 0.75, 0.0105), (FOAM, 0.42, 0.008), ("#ff6f9c", 0.85, 0.0085))
    ):
        lines = []
        for path in tips[part::3]:
            w, q = roll.uniform(0, 2 * np.pi), roll.uniform(0.5, 1)
            turn = w + np.linspace(0, 5.5, steps)
            flare = 1 + 2.4 * np.exp(-np.arange(steps) / 1.6)
            off = (
                np.stack([np.cos(turn), np.sin(turn), np.zeros(steps)], 1)
                * (0.5 * q * thin * flare)[:, None]
            )
            lines.append([tuple(p) for p in rounded(path + off)])
        wires(scene, lines, wide, plain("thread", color, much))
    petals, tones = [], ["#ff6f9f", "#ff9dbd", "#ff3f78", "#ffc4d4", "#e58cff"]
    for path in tips:
        for back in range(1, 5):
            for _ in range(17):
                p = path[-back] + roll.normal(0, 0.36, 3)
                petals.append(
                    (
                        p,
                        roll.uniform(0.045, 0.12),
                        roll.uniform(0, 6.28, 3),
                        linear(
                            tones[int(roll.integers(5))],
                            float(np.exp(roll.normal(-0.35, 0.75))),
                        ),
                    )
                )
    for _ in range(1500):
        p = root + [roll.normal(0, 7), roll.normal(-6, 9), roll.uniform(0.2, tall)]
        petals.append(
            (
                p,
                roll.uniform(0.03, 0.075),
                roll.uniform(0, 6.28, 3),
                linear(
                    tones[int(roll.integers(5))], float(np.exp(roll.normal(-0.2, 0.7)))
                ),
            )
        )
    for _ in range(2600):
        r = abs(roll.normal(0, 9))
        w = roll.uniform(0, 6.28)
        p = root + [
            np.clip(r * np.cos(w), -9, 9),
            r * np.sin(w) * 1.7 - 4,
            0.012 - root[2],
        ]
        petals.append(
            (
                p,
                roll.uniform(0.035, 0.08),
                (roll.normal(0, 0.12), roll.normal(0, 0.12), roll.uniform(0, 6.28)),
                linear(tones[int(roll.integers(5))], float(roll.uniform(0.1, 0.5))),
            )
        )
    glow = shining("petals", False)
    many(scene, "petals", PETAL, petals, glow)
    for r, thick, much in ((2.5, 0.035, 9), (3.3, 0.02, 6)):
        solid(
            scene,
            "torus",
            (root[0], root[1], 0.05),
            plain("ring", "#d9c6ff", much),
            major_radius=r,
            minor_radius=thick,
            major_segments=200,
        )
    lamp(
        scene,
        (root[0], root[1], tall * 0.72),
        (root[0], root[1] - 4, 0),
        "#ff7fb0",
        1900,
        (12, 8),
    )
    scene.collection.objects[-1].visible_camera = False


def rounded(points, times=2):
    """A line with its corners cut, again and again."""
    points = np.asarray(points)
    for _ in range(times):
        near = 0.75 * points[:-1] + 0.25 * points[1:]
        far = 0.25 * points[:-1] + 0.75 * points[1:]
        middle = np.stack([near, far], 1).reshape(-1, 3)
        points = np.concatenate([points[:1], middle, points[-1:]])
    return points


def lanterns(scene, town, strings, rows):
    """Paper lanterns: red, with a warm light in their middle and ribs around them."""
    bulge = np.linspace(-1, 1, 25)
    shape = turned(
        [
            (
                np.sqrt(1 - (0.86 * z) ** 2) * (1 + 0.035 * np.cos(z * 12 * np.pi)),
                z * 1.12,
            )
            for z in bulge
        ],
        28,
    )
    paper = bpy.data.materials.new("paper")
    paper.use_nodes = True
    tree = paper.node_tree
    tree.nodes.clear()
    ramp, light, out = (
        tree.nodes.new("ShaderNodeValToRGB"),
        tree.nodes.new("ShaderNodeEmission"),
        tree.nodes.new("ShaderNodeOutputMaterial"),
    )
    edge = tree.nodes.new("ShaderNodeLayerWeight")
    points = ramp.color_ramp.elements
    points[0].position, points[0].color = 0.0, (*linear("#ff4218", 1.25), 1)
    points[1].position, points[1].color = 1.0, (*linear("#86060e", 0.3), 1)
    middle = points.new(0.42)
    middle.color = (*linear("#ff0c0a", 0.85), 1)
    light.inputs["Strength"].default_value = 1.25
    tree.links.new(edge.outputs["Facing"], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], light.inputs["Color"])
    tree.links.new(light.outputs[0], out.inputs["Surface"])
    band, spots, caps, lines = matter("band", "#0a0608", 0.5), [], [], []
    for (x0, y0, z0), (x1, y1, z1), sag, count, size in strings:
        t = np.linspace(0, 1, 40)
        line = [
            (
                x0 + (x1 - x0) * q,
                y0 + (y1 - y0) * q,
                z0 + (z1 - z0) * q - sag * 4 * q * (1 - q),
            )
            for q in t
        ]
        lines.append(line)
        for q in (np.arange(count) + 0.5) / count:
            i = int(q * 39)
            spots.append((np.array(line[i]) - [0, 0, size * 1.45], size))
    for x, y, z, size in rows:
        spots.append((np.array([x, y, z]), size))
        lines.append([(x, y, z + size), (x, y, z + size + 0.5)])
    roll = town.roll
    many(
        scene,
        "lanterns",
        shape,
        [
            (p, s, (roll.normal(0, 0.05), roll.normal(0, 0.05), 0), (1, 1, 1))
            for p, s in spots
        ],
        paper,
    )
    for p, s in spots:
        for up in (-1, 1):
            caps.append(
                (
                    p + [0, 0, up * s * 1.13],
                    (s * 0.52, s * 0.52, s * 0.1),
                    (0, 0, 0),
                    BLACK,
                )
            )
        caps.append(
            (p - [0, 0, s * 1.55], (s * 0.05, s * 0.05, s * 0.42), (0, 0, 0), BLACK)
        )
    many(scene, "caps", turned([(0, -1), (1, -1), (1, 1), (0, 1)], 20), caps, band)
    wires(scene, lines, 0.013, band)


def sakura():
    """A tree of light in blossom over a wet street, with warm lanterns.

    The panel of the New workspace view covers the middle of the picture: the blossoms open over it,
    the trunk passes behind it, and the ring and what the road reflects are under it.
    """
    scene = start(("#171230", 0.42), 500)
    scene.cycles.max_bounces, scene.cycles.volume_bounces = 6, 1
    scene.cycles.sample_clamp_indirect = 6
    town = Street(scene)
    roll = town.roll
    for side in (-1, 1):
        y = -14.0
        while y < 420:
            wide = roll.uniform(13, 27)
            depth = HALF + roll.choice([0, 0, 1.2, 2.6])
            top = roll.uniform(34, 95) + min(y, 200) * 0.25
            town.tower(
                side,
                y,
                y + wide,
                depth,
                top,
                roll.choice(["glass", "flats", "flats", "ribs"]),
            )
            if y < 200:
                town.shops(side, y + 0.3, y + wide - 0.3, depth)
            y += wide + roll.choice([0, 0, 2.5])
    pavement(scene, town)
    hanging(scene, town, SIGNS)
    blossom(scene, (4.1, 31, 0.1), 23.5, 1.08)
    strings = [
        ((-11, 20, 10.6), (11, 21.5, 9.6), 1.5, 11, 0.34),
        ((-11, 36, 12.0), (11, 35, 11.0), 1.6, 11, 0.36),
        ((-11, 46, 13.0), (11, 50, 15.0), 1.8, 11, 0.38),
        ((-11, 72, 15.0), (11, 70, 14.0), 1.8, 11, 0.4),
        ((-11, 100, 17), (11, 104, 17), 1.8, 11, 0.42),
    ]
    rows = [
        (side * 8.95, y, 2.72, 0.27) for side in (-1, 1) for y in np.arange(9, 96, 2.9)
    ]
    lanterns(scene, town, strings, rows)
    crowd(scene, town, 30, 13, 70, [ROSE, PALE, SUN])
    coat = matter("coat", "#0b0a10", 0.8)
    walker(
        scene, -4.6, 13.5, coat, cloth("#ff6a5a"), plain("stick", "#ffd9c0", 26), 0.07
    )
    walker(
        scene, -3.7, 13.9, coat, cloth("#b9a4ff"), plain("stick", "#d9c6ff", 26), -0.05
    )
    rain(scene, town, 1000, 40)
    town.draw()
    mist(scene, (-300, -40, -1), (300, 900, 420), "#c0b0ff", 0.0052)
    camera(scene, (-0.6, -6.5, 4.4), (-0.6, 60, 12.6), 23)
    return scene
