"""A street of a city that never sleeps, after the rain, and the tree of light that grows in it."""

import itertools

import bpy
import houses
import numpy as np
import stalls
from houses import HALF, Town
from scene import camera, field, lamp, linear, matter, start
from shapes import (
    asphalt,
    blocks,
    cloth,
    concrete,
    glazing,
    many,
    mist,
    paint,
    plain,
    shining,
    solid,
    wires,
)
from stalls import CREAM, FOAM, IRIS, LOVE, PALE, RED, ROSE, SUN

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


def poles(town):
    """Poles of concrete with their transformers, and the cables that go from one to the next."""
    roll = town.roll
    for side, first in ((-1, 27), (1, 19)):
        x, spots = side * (HALF - 2.7), list(np.arange(first, 190, 24))
        if side > 0:
            spots.insert(0, first - 30)
        for y in [y for y in spots if y > 0]:
            with town.placed((x, y, 0), roll.normal(0, 0.1), roll.normal(0, 0.018)):
                town.pipe([(0, 0, 0), (0, 0, 10.6)], 0.16, "duct")
                for z, wide in ((9.9, 2.4), (9.0, 1.9), (7.4, 1.3)):
                    town.add("rust", (0, 0, z), (wide, 0.11, 0.11))
                    for q in (-0.45, -0.2, 0.2, 0.45):
                        town.shape(
                            "paint",
                            "pot",
                            (q * wide, 0, z + 0.05),
                            (0.05, 0.05, 0.16),
                            linear("#d8d2dc", 0.7),
                        )
                for q in (-0.42, 0.42):
                    town.shape("tin", "pot", (q, -0.05, 7.75), (0.27, 0.27, 0.85))
                town.add(
                    "paint", (0, -0.2, 2.1), (0.32, 0.04, 0.9), linear("#d9a21c", 0.6)
                )
        for one, other in itertools.pairwise(spots):
            for z, wide, count in (
                (10.0, 2.4, 4),
                (9.1, 1.9, 4),
                (7.5, 1.3, 3),
                (6.7, 0.5, 5),
            ):
                for q in np.linspace(-0.45, 0.45, count):
                    sag = roll.uniform(0.35, 1.0)
                    town.pipe(
                        [
                            (
                                x + q * wide,
                                one + (other - one) * t,
                                z - sag * 4 * t * (1 - t),
                            )
                            for t in np.linspace(0, 1, 18)
                        ],
                        0.02,
                        "cable",
                    )
            for _ in range(7):
                y, z = roll.uniform(other - 3, other + 12), roll.uniform(4.8, 13)
                town.pipe(
                    [
                        (
                            x + (side * HALF - x) * t,
                            other + (y - other) * t,
                            9 + (z - 9) * t - 1.2 * t * (1 - t),
                        )
                        for t in np.linspace(0, 1, 9)
                    ],
                    0.016,
                    "cable",
                )


def sakura():
    """A tree of light in blossom over a wet street, between old houses and stalls that sell food.

    The panel of the New workspace view covers the middle of the picture: the blossoms open over it,
    the trunk passes behind it, and the ring and what the road reflects are under it. The stalls are
    at its sides, at the level of who walks by.
    """
    scene = start(("#1d1740", 0.9), 500)
    scene.cycles.max_bounces, scene.cycles.volume_bounces = 6, 1
    scene.cycles.sample_clamp_indirect = 6
    town = Town(scene, 5)
    roll = town.roll
    for side in (-1, 1):
        y = -14.0
        while y < 400:
            wide = roll.uniform(9, 20)
            top = roll.uniform(26, 78) + min(y, 200) * 0.25
            town.house(side, y, y + wide, top)
            if y < 170:
                stalls.fronts(town, side, max(y, 2) + 0.2, y + wide - 0.2)
            y += wide + roll.choice([0, 0, 0, 1.6])
    pavement(scene, town)
    poles(town)
    # what the signs of the city throw on the walls
    for step, (side, y, z, color, power) in enumerate(
        (
            (-1, 4, 9, FOAM, 1500),
            (-1, 22, 17, ROSE, 2600),
            (-1, 46, 14, IRIS, 3200),
            (-1, 84, 18, FOAM, 5200),
            (1, 3, 11, LOVE, 1500),
            (1, 20, 15, IRIS, 2600),
            (1, 42, 12, FOAM, 3000),
            (1, 78, 18, ROSE, 5200),
        )
    ):
        lamp(
            scene,
            (side * 1.5, y - 5, z - 4),
            (side * 11, y + 5, z + 3),
            color,
            power,
            (7, 5),
        )
        one = scene.collection.objects[-1]
        one.visible_camera = one.visible_glossy = one.visible_volume_scatter = False
    # the sign of the house
    stalls.tubes(town, (-8.6, 17, 11.3), "裏枝", 2.6, "#ff6f9c", much=1.7)
    for z in (9.4, 13.2):
        town.add("rust", (-10.4, 17.3, z), (1.6, 0.14, 0.14))
    for at, words, size, color in (
        ((8.9, 27, 10.4), "カラオケ", 1.15, FOAM),
        ((-9.2, 58, 14.5), "ホテル", 1.9, IRIS),
        ((9.4, 60, 15.5), "サウナ", 1.7, LOVE),
    ):
        stalls.tubes(town, at, words, size, color)
    big = {"ラーメン": (3.5, 3, "中華そば", 1), "おでん": (3.2, 2, "酒と肴", 0)}
    for at, yaw, words, color in stalls.STALLS:
        stalls.stall(town, at, yaw, words, color, CREAM, *big.get(words, (3.0, 2)))
    stalls.standing(town, -4.6, 9.4, "営業中", "#ffe6cf", RED, 0, 0.15)
    blossom(scene, (4.1, 31, 0.1), 23.5, 1.08)
    crowd(scene, town, 22, 15, 70, [ROSE, PALE, SUN])
    coat = matter("coat", "#0b0a10", 0.8)
    walker(
        scene, -3.0, 14.6, coat, cloth("#ff6a5a"), plain("stick", "#ffd9c0", 26), 0.07
    )
    walker(
        scene, -2.1, 15.0, coat, cloth("#b9a4ff"), plain("stick", "#d9c6ff", 26), -0.05
    )
    rain(scene, town, 1000, 40)
    glow = shining("signs")
    town.draw(
        {
            "plaster": concrete("plaster", "#3b3548"),
            "brick": concrete("brick", "#43282a", much=0.7),
            "tile": concrete("tile", "#28394a", 0.35),
            "tin": concrete("tin", "#4a4650", 0.42, "#7a3218", 0.9, 0.16),
            "metal": concrete("metal", "#24262e", 0.35, much=0.7),
            "rust": concrete("rust", "#3a2620", 0.5, "#6b2e16", 1.0),
            "duct": concrete("duct", "#4d4a58", 0.4, much=0.8),
            "shutter": concrete("shutter", "#4b4856", 0.45, much=0.7),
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
            "board": shining("boards", True, 0.9, 0.7, 1.12),
            "sign": glow,
            "paper": stalls.paper(),
        },
        {**houses.SHAPES, **stalls.SHAPES},
    )
    mist(scene, (-300, -40, -1), (300, 900, 420), "#c0b0ff", 0.0052)
    camera(scene, (-0.6, -6.5, 4.4), (-0.6, 60, 12.6), 23)
    return scene
