"""Shapes and materials for a scene: many boxes in one mesh, words, cables, and wet walls."""

import os
from contextlib import contextmanager

import bpy
import numpy as np
from mathutils import Matrix
from scene import linear, matter

BLACK = (0, 0, 0)


def blocks(scene, name, boxes, material):
    """Boxes in one mesh. Each is (middle, size, colour, turn): the turn is a matrix, or nothing."""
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
    turn = np.array([np.eye(3) if len(b) < 4 or b[3] is None else b[3] for b in boxes])
    points = middle + np.einsum("nij,nkj->nki", turn, corner[None] * size)
    points = points.reshape(-1, 3)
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


def spin(yaw=0.0, lean=0.0, nod=0.0):
    """A turn: around the height, then around the way of y, then around the way of x."""
    a, b, c = nod, lean, yaw
    rx = [[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]
    ry = [[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]]
    rz = [[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]]
    return np.array(rz) @ np.array(ry) @ np.array(rx)


class Gather:
    """What a scene is made of, gathered by its material and drawn at once.

    `placed` opens a place of its own: what is added in it has its own origin, and its own turn.
    """

    def __init__(self, scene, seed):
        self.scene, self.font = scene, gothic()
        self.roll = np.random.default_rng(seed)
        self.boxes, self.round, self.pipes, self.inks = {}, {}, {}, {}
        self.at, self.turn, self.yaw = np.zeros(3), np.eye(3), 0.0

    @contextmanager
    def placed(self, at, yaw=0.0, lean=0.0, nod=0.0, around=False):
        """A place at `at`. With `around`, its origin stays, and it only turns around that point."""
        old = self.at, self.turn, self.yaw
        turn = spin(yaw, lean, nod)
        at = np.array(at, float)
        middle = at - turn @ at if around else at
        self.at, self.turn = self.at + self.turn @ middle, self.turn @ turn
        self.yaw += yaw
        yield
        self.at, self.turn, self.yaw = old

    def world(self, point):
        return self.at + self.turn @ np.array(point, float)

    def add(self, kind, middle, size, tint=BLACK, turn=None):
        whole = self.turn if turn is None else self.turn @ turn
        self.boxes.setdefault(kind, []).append((self.world(middle), size, tint, whole))

    def shape(self, kind, name, middle, size, tint=BLACK, turn=(0, 0, 0)):
        a, b, c = turn
        one = (self.world(middle), size, (a, b, c + self.yaw), tint)
        self.round.setdefault((kind, name), []).append(one)

    def pipe(self, points, thick, kind="pipe"):
        self.pipes.setdefault((kind, thick), []).append([self.world(p) for p in points])

    def ink(self, color, much):
        """Lit letters, or painted ones when `much` is nothing."""
        key = (color, much)
        if key not in self.inks:
            self.inks[key] = (
                plain("ink", color, much) if much else matter("ink", color, 0.7)
            )
        return self.inks[key]

    def write(self, words, at, size, color, much, down=False, turn=0.0):
        """Words that face the reader. Written down, the long vowel stands as it does in print."""
        for step, sign in enumerate(words):
            if sign == " ":
                continue
            far = (len(words) - 1) / 2 - step
            place = [0, 0, far * size] if down else [-far * size, 0, 0]
            place = spin(turn) @ place
            one = letters(
                self.scene,
                sign,
                self.world(np.array(at) + place),
                self.yaw + turn,
                size * 1.3,
                self.ink(color, much),
                0,
                self.font,
            )
            one.data.extrude = 0.004
            stands = np.pi / 2 if down and sign in "ー〜" else 0
            whole = self.turn @ spin(turn) @ spin(lean=stands) @ spin(nod=np.pi / 2)
            one.rotation_euler = Matrix(whole).to_euler()

    def draw(self, materials, shapes):
        for kind, boxes in self.boxes.items():
            blocks(self.scene, kind, boxes, materials[kind])
        for (kind, name), spots in self.round.items():
            many(self.scene, name, shapes[name], spots, materials[kind])
        for (kind, thick), lines in self.pipes.items():
            wires(self.scene, lines, thick, materials[kind])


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


def shining(name, sampled=True, grain=0.0, low=0.12, high=1.5):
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
        span.inputs["To Min"].default_value = low
        span.inputs["To Max"].default_value = high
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


def concrete(name, color, rough=0.55, rust="#4a2114", much=0.5, ribs=0.0):
    """An old wall: stains that run down, patches where it peeled, rust, and a wet shine.

    With `ribs`, a sheet of iron whose waves stand that close to each other.
    """
    one = matter(name, color, rough, 0.0)
    tree = one.node_tree
    new, link = tree.nodes.new, tree.links.new
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    place = new("ShaderNodeNewGeometry").outputs["Position"]

    def rough_noise(scale, stretch, detail, low, high):
        tall, noise = new("ShaderNodeMapping"), new("ShaderNodeTexNoise")
        tall.inputs["Scale"].default_value = stretch
        noise.inputs["Scale"].default_value = scale
        noise.inputs["Detail"].default_value = detail
        span = new("ShaderNodeMapRange")
        span.inputs["From Min"].default_value = low
        span.inputs["From Max"].default_value = high
        link(place, tall.inputs["Vector"])
        link(tall.outputs[0], noise.inputs["Vector"])
        link(noise.outputs[0], span.inputs["Value"])
        return span.outputs[0]

    def mixed(part, first, other):
        mix = new("ShaderNodeMix")
        mix.data_type = "RGBA"
        link(part, mix.inputs["Factor"])
        for name_, value in (("A", first), ("B", other)):
            to = next(i for i in mix.inputs if i.name == name_ and i.type == "RGBA")
            if isinstance(value, tuple):
                to.default_value = value
            else:
                link(value, to)
        return next(o for o in mix.outputs if o.type == "RGBA")

    stain = rough_noise(1.1, (1, 1, 0.08), 9, 0.36, 0.66)
    base = mixed(stain, (*linear(color, 0.16), 1), (*linear(color, 1.5), 1))
    peel = rough_noise(0.55, (1, 1, 0.8), 12, 0.565, 0.585)
    base = mixed(peel, base, (*linear(color, 2.6), 1))
    run = rough_noise(2.1, (1, 1, 0.12), 6, 0.6, 0.6 + 0.2 / max(much, 0.05))
    base = mixed(run, base, (*linear(rust, 1.0), 1))
    link(base, solid.inputs["Base Color"])
    fine = rough_noise(4, (1, 1, 1), 10, 0.0, 1.0)
    bump = new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.6
    bump.inputs["Distance"].default_value = 0.06
    link(fine, bump.inputs["Height"])
    if ribs:
        parts, add = new("ShaderNodeSeparateXYZ"), new("ShaderNodeMath")
        by, wave = new("ShaderNodeMath"), new("ShaderNodeMath")
        by.operation, by.inputs[1].default_value = "MULTIPLY", 2 * np.pi / ribs
        wave.operation = "SINE"
        link(place, parts.inputs[0])
        link(parts.outputs["X"], add.inputs[0])
        link(parts.outputs["Y"], add.inputs[1])
        link(add.outputs[0], by.inputs[0])
        link(by.outputs[0], wave.inputs[0])
        over = new("ShaderNodeBump")
        over.inputs["Distance"].default_value = ribs * 0.35
        link(wave.outputs[0], over.inputs["Height"])
        link(bump.outputs[0], over.inputs["Normal"])
        bump = over
    link(bump.outputs[0], solid.inputs["Normal"])
    return one


def paint(name, rough=0.5):
    """What has a colour of its own, from the attribute `tint`, under dirt."""
    one = matter(name, "#ffffff", rough)
    tree = one.node_tree
    solid = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    tint, dirt = (
        tree.nodes.new("ShaderNodeAttribute"),
        tree.nodes.new("ShaderNodeTexNoise"),
    )
    tint.attribute_name = "tint"
    dirt.inputs["Scale"].default_value, dirt.inputs["Detail"].default_value = 3.5, 8
    place, span = (
        tree.nodes.new("ShaderNodeNewGeometry"),
        tree.nodes.new("ShaderNodeMapRange"),
    )
    span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = (
        0.35,
        0.6,
    )
    span.inputs["To Min"].default_value = 0.3
    much = tree.nodes.new("ShaderNodeVectorMath")
    much.operation = "SCALE"
    tree.links.new(place.outputs["Position"], dirt.inputs["Vector"])
    tree.links.new(dirt.outputs[0], span.inputs["Value"])
    tree.links.new(tint.outputs["Color"], much.inputs[0])
    tree.links.new(span.outputs[0], much.inputs["Scale"])
    tree.links.new(much.outputs[0], solid.inputs["Base Color"])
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
