"""A street of a city that never sleeps, after the rain, and the tree of light that grows in it."""

import itertools

import bpy
import houses
import numpy as np
import shacks
import stalls
from houses import HALF, Town
from scene import camera, field, lamp, linear, matter, start
from shapes import (
    asphalt,
    blocks,
    concrete,
    glazing,
    many,
    mist,
    paint,
    plain,
    shining,
    spin,
    wires,
)
from shacks import bend
from stalls import CREAM, FOAM, IRIS, LOVE, ROSE

BLACK = (0, 0, 0)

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


def pavement(scene):
    """The ground of the lane."""
    field(
        scene,
        "road",
        np.linspace(-90, 90, 2),
        np.linspace(-30, 900, 2),
        lambda x, y: x * 0,
        asphalt(),
    )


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
            (r * np.cos(w) + 9) % 18 - 9,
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
    # its threads run on over the ground, as roots do
    for color, much in (("#a98cff", 1.1), ("#ff6f9c", 1.2)):
        roots = []
        for _ in range(26):
            w, long, bow = roll.uniform(0, 2 * np.pi), roll.uniform(1.2, 5.5), roll.normal(0, 0.5)
            t = np.linspace(0, 1, 16)
            turn, r = w + bow * t + 0.12 * np.sin(t * 9 + w), 0.9 + long * t
            up = 0.03 + 0.5 * np.exp(-t * long * 1.6)
            roots.append([tuple(root + p) for p in np.stack([r * np.cos(turn), r * np.sin(turn), up - root[2]], 1)])
        wires(scene, roots, 0.012, plain("root", color, much))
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


def poles(town, spots):
    """Poles that lean, with their transformers, and the cables that go from one to the next."""
    roll = town.roll
    for x, y in spots:
        with town.placed((x, y, 0), roll.normal(0, 0.2), roll.normal(0, 0.05)):
            town.pipe([(0, 0, 0), (0, 0, 10.6)], 0.15, "duct")
            for z, wide in ((9.9, 2.4), (9.0, 1.9), (7.4, 1.3)):
                town.add("rust", (0, 0, z), (wide, 0.11, 0.11), turn=spin(lean=roll.normal(0, 0.05)))
                for q in (-0.45, -0.2, 0.2, 0.45):
                    town.shape("paint", "pot", (q * wide, 0, z + 0.05), (0.05, 0.05, 0.16), linear("#d8d2dc", 0.5))
            town.shape("tin", "pot", (0.42, -0.05, 7.75), (0.27, 0.27, 0.85))
    for (x, y), (to_x, to_y) in itertools.pairwise(spots):
        for z, wide, count in ((10.0, 2.4, 4), (9.1, 1.9, 4), (7.5, 1.3, 3), (6.7, 0.5, 5)):
            for q in np.linspace(-0.45, 0.45, count):
                sag = roll.uniform(0.35, 1.4)
                town.pipe(
                    [
                        (x + q * wide + (to_x - x) * t, y + (to_y - y) * t, z - sag * 4 * t * (1 - t))
                        for t in np.linspace(0, 1, 18)
                    ],
                    0.02,
                    "cable",
                )


def sakura():
    """A tree of light in blossom, over the wet lane of a town of scrap.

    The panel of the New workspace view covers the middle of the picture: the blossoms open over it,
    and the trunk passes behind it. The two sides differ: low huts and the one warm stall on the left,
    and an old tank and tall houses on the right. The lane turns, so that no line leads to the middle.
    """
    scene = start(("#4a3268", 1.15), 360)
    scene.cycles.max_bounces, scene.cycles.volume_bounces = 6, 1
    scene.cycles.sample_clamp_indirect = 3
    town = Town(scene, 11)
    roll = town.roll

    def along(y, side, out=0.0):
        """A place at the edge of the lane, turned to it."""
        x, turn = bend(y)
        return (x + side * out, y, 0), turn

    # the huts: many and low on the left, and few on the right
    for side, y, out, wide, levels, light in (
        (-1, 1.0, 9.6, 5.0, 2, None),
        (-1, 14.6, 10.6, 5.6, 3, None),
        (-1, 20.4, 8.9, 4.4, 2, "#ff9a58"),
        (-1, 25.6, 10.2, 5.2, 4, None),
        (-1, 31.5, 8.6, 5.0, 2, None),
        (-1, 37.6, 9.8, 5.6, 3, "#ffb070"),
        (-1, 45, 8.8, 6.0, 3, None),
        (-1, 53, 9.6, 6.0, 4, None),
        (-1, 62, 9.0, 6.4, 3, None),
        (1, 4.6, 10.4, 5.4, 3, None),
        (1, 11.4, 12.2, 4.6, 1, "#8fb4ff"),
        (1, 30.0, 12.6, 5.6, 3, None),
        (1, 37.0, 11.2, 5.0, 2, "#ff9a58"),
        (1, 44.0, 12.4, 6.4, 4, None),
        (1, 53.0, 11.0, 6.0, 3, None),
        (-1, 72, 6.0, 6.0, 2, "#ffb070"),
        (-1, 82, 5.0, 7.0, 4, None),
        (1, 63, 9.0, 6.0, 3, None),
        (1, 71, 6.6, 6.4, 2, "#ff9a58"),
        (1, 80, 5.0, 7.0, 4, None),
        (1, 90, 2.0, 7.0, 3, "#ffb070"),
        (1, 99, -2.0, 8.0, 5, None),
    ):
        spot, turn = along(y, side, out)
        with town.placed(spot, turn - side * (np.pi / 2 - roll.uniform(0.02, 0.3))):
            shacks.shack(town, wide, levels, light)
    shacks.tank(town, (18.2, 20.5, 0), 5.6, 17)
    # the towers behind them: far and lower on the left, near and tall on the right
    for side, first, back, low, high in ((-1, 26, 8.5, 12, 26), (1, 25, 6.0, 19, 34)):
        y = first
        while y < 210:
            wide = roll.uniform(8, 17)
            (x, _, _), turn = along(y + wide / 2, side)
            top = roll.uniform(low, high) + y * (0.12 if side < 0 else 0.2)
            with town.placed((x + side * (back + roll.uniform(0, 3)), y + wide / 2, 0), turn):
                town.house(side, -wide / 2, wide / 2, top)
            y += wide + roll.choice([0, 0.8, 3, 6])
    pavement(scene)
    poles(town, [(bend(y)[0] + 8.6 + roll.normal(0, 0.6), y) for y in (-6, 16, 39, 58, 80)])
    # what the signs of the city throw on the walls
    for at, to, color, power, size in (
        ((-1, 2, 9), (-10, 12, 3), "#7f6cff", 500, (6, 4)),
        ((1, 14, 14), (13, 22, 8), LOVE, 1500, (6, 5)),
        ((-2, 26, 13), (-11, 34, 5), ROSE, 1300, (7, 5)),
        ((2, 40, 16), (12, 50, 14), IRIS, 2600, (8, 6)),
        ((-8, 60, 16), (-22, 72, 9), FOAM, 2600, (8, 6)),
        ((4, 0, 9), (-11, 13, 4.5), "#d9a08c", 3000, (8, 6)),
        ((0, 4, 10), (15, 17, 5), "#8f9fe0", 1300, (8, 6)),
    ):
        lamp(scene, at, to, color, power, size)
        one = scene.collection.objects[-1]
        one.visible_camera = one.visible_glossy = one.visible_volume_scatter = False
    # the glow of the city, in the air behind the bend
    for at, to, color, power, size in (
        ((-55, 150, 26), (-16, 50, 10), "#ff7f86", 105000, (60, 34)),
        ((24, 120, 60), (0, 20, 4), "#8f7cff", 13000, (40, 30)),
        ((-26, 6, 34), (2, 24, 0), "#9a88e0", 9000, (24, 24)),
    ):
        lamp(scene, at, to, color, power, size)
        one = scene.collection.objects[-1]
        one.visible_camera = one.visible_glossy = False
    # the sign of the house, the one neon of the lane: a tube of it is dying
    with town.placed((-9.0, 17.6, 9.4), 0.1, 0.045):
        stalls.tubes(town, (0, 0, 0), "裏枝", 1.75, "#ff6f9c", much=1.9)
        town.add("rust", (-1.7, 0.2, 1.2), (2.6, 0.12, 0.12))
        town.add("rust", (-1.7, 0.2, -1.0), (2.6, 0.12, 0.12))
    for at, words, size, ground, ink, lean, down in (
        ((-6.7, 22.6, 4.4), "薬", 1.0, "#d8c8a8", "#7a1410", -0.07, True),
        ((9.6, 14.6, 5.3), "部品", 0.95, "#c9b48c", "#1c1420", 0.06, True),
        ((-7.6, 33, 7.6), "古着", 1.15, "#b4c6ba", "#1a1016", 0.05, True),
        ((8.9, 32, 4.9), "修理", 1.1, "#e39a62", "#160d0a", -0.05, True),
    ):
        shacks.painted(town, at, words, size, ground, ink, lean, down)
    stalls.stall(town, (-6.9, 9.8, 0), 0.66, "ラーメン", "#8f1a12", CREAM, 3.1, 2, papers=1)
    blossom(scene, (4.1, 31, 0.1), 23.5, 1.08)
    for x, y, much in ((-9, 6.2, 5), (-6.6, 14.2, 7), (9.4, 8.2, 9), (11.4, 17, 8), (10.4, 26, 6), (-8.4, 28, 6), (8.6, 40, 6)):
        shacks.scrap(town, x, y, much)
    for x, y, turn in (
        (-3.3, 15.4, 0.2), (-2.4, 15.9, -0.5), (6.8, 18.5, 1.9), (0.6, 25.5, 2.7), (7.6, 25, 0.6),
        (-4.8, 27, 1.2), (-3.4, 36, 0.1), (0.9, 41, 2.9), (-7.2, 44, 0.4), (-5.8, 45, 1.0),
    ):
        stalls.body(scene, town, (x, y, 0), matter("coat", roll.choice(stalls.COATS), 0.8), turn=turn)
    rain(scene, town, 900, 40)
    town.draw(
        {
            "plaster": concrete("plaster", "#3b3548"),
            "brick": concrete("brick", "#43282a", much=0.7),
            "tile": concrete("tile", "#28394a", 0.35),
            "tin": concrete("tin", "#4a4650", 0.42, "#7a3218", 0.9, 0.16),
            "teal": concrete("teal", "#33545a", 0.5, "#6b2e16", 1.0, 0.16),
            "ochre": concrete("ochre", "#6a4a30", 0.55, "#5a2412", 1.0, 0.16),
            "plates": concrete("plates", "#4a3a3c", 0.45, "#7a3218", 1.0),
            "metal": concrete("metal", "#24262e", 0.35, much=0.7),
            "rust": concrete("rust", "#3a2620", 0.5, "#6b2e16", 1.0),
            "duct": concrete("duct", "#4d4a58", 0.4, much=0.8),
            "wood": concrete("wood", "#5a3820", 0.55, "#2a150c", 0.4),
            "steel": matter("steel", "#b9b4b8", 0.25, 1.0),
            "pipe": matter("pipe", "#2a2430", 0.5),
            "cable": matter("cable", "#050507", 0.55),
            "dark": matter("dark", "#0a0c0f", 0.45, 0.4),
            "paint": paint("paint"),
            "cloth": paint("cloth", 0.8),
            "noren": stalls.noren("noren"),
            "window": glazing("windows"),
            "room": shining("rooms", True, 1.6),
            "sign": shining("signs"),
            "paper": stalls.paper(),
        },
        {**houses.SHAPES, **stalls.SHAPES},
    )
    mist(scene, (-160, -40, -1), (160, 230, 130), "#c8b0f4", 0.0085)
    mist(scene, (-60, 12, -1), (60, 200, 3.2), "#c8b4ff", 0.02)
    # The tree is far for a lens this wide: only a very large opening blurs what is before and behind it.
    camera(scene, (-0.6, -6.5, 4.4), (-0.6, 60, 12.6), 23, 37.5, 0.115)
    return scene
