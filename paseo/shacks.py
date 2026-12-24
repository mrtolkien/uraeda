"""The low town at the foot of the towers: huts of scrap that nobody drew, patched, and never straight."""

import numpy as np
from houses import RAGS
from scene import lamp, linear
from shapes import spin

SHEETS = ["tin", "teal", "ochre", "tin", "wood"]
FRONT = ("y", 0, -1)


def bend(y):
    """How far the lane has gone to the left, and how it is turned there."""
    far = np.clip(y - 16, 0, 90)
    return -0.0042 * far**2 - max(y - 106, 0) * 0.756, float(np.arctan(0.0084 * far))


def patches(town, face, wide, tall, many):
    """Sheets nailed over the holes, one on the other."""
    roll = town.roll
    for step in range(many):
        w, h = roll.uniform(0.4, 1.7), roll.uniform(0.5, 1.6)
        lean = roll.normal(0, 0.05)
        town.put(
            roll.choice([*SHEETS, "rust"]),
            face,
            roll.uniform(-0.46, 0.46) * wide,
            roll.uniform(0.1, 0.95) * tall,
            0.02 + step * 0.012,
            (w, h, 0.03),
            turn=spin(lean=lean) if face[0] == "y" else spin(nod=lean),
        )


def eaves(town, wide, out, up, slope, kind=None):
    """A roof edge of loose sheets: each has its own length and slope."""
    roll, x = town.roll, -wide / 2
    while x < wide / 2:
        w, long = roll.uniform(0.6, 1.3), out * roll.uniform(0.8, 1.2)
        town.add(
            kind or roll.choice(["tin", "teal", "ochre", "rust"]),
            (x + w / 2, -long / 2 + 0.3, up + roll.normal(0, 0.035)),
            (w * 1.12, long + 0.6, 0.03),
            turn=spin(roll.normal(0, 0.03), roll.normal(0, 0.03), slope + roll.normal(0, 0.05)),
        )
        x += w


def awning(town, wide, out, up, color):
    """A cloth on two poles that lean, with a torn edge."""
    roll = town.roll
    slope = roll.uniform(0.1, 0.24)
    if roll.random() < 0.5:
        eaves(town, wide, out, up, slope)
    else:
        town.add("cloth", (0, -out / 2, up), (wide, out, 0.02), linear(color, 0.6), spin(nod=slope))
    low, x = up - np.sin(slope) * out / 2, -wide / 2
    while x < wide / 2:
        w, h = roll.uniform(0.18, 0.5), roll.uniform(0.12, 0.42)
        town.add("cloth", (x + w / 2, -out, low - h / 2), (w * 0.96, 0.015, h), linear(color, 0.7))
        x += w
    for side in (-1, 1):
        x = side * wide * roll.uniform(0.4, 0.48)
        town.pipe([(x + roll.normal(0, 0.12), -out - 0.1, 0), (x, -out + 0.1, low + 0.1)], 0.04, "rust")


def shack(town, wide, levels, light=None):
    """A few rooms on each other. Its front looks along -y, and `light` comes out of its door."""
    roll, z = town.roll, 0.0
    for level in range(levels):
        w, h = wide * roll.uniform(0.72, 1.08), roll.uniform(2.3, 3.0)
        deep = roll.uniform(3.4, 5)
        spot = (roll.normal(0, 0.3), roll.uniform(-0.5, 0.6) if level else 0, z)
        turns = roll.normal(0, [0.07, 0.022, 0.018])
        with town.placed(spot, *turns):
            town.add(roll.choice(SHEETS), (0, deep / 2, h / 2), (w, deep, h + 0.15))
            patches(town, FRONT, w, h, int(roll.integers(3, 8)))
            for side in (-1, 1):
                with town.placed((side * w / 2, deep / 2, 0), side * np.pi / 2):
                    patches(town, FRONT, deep, h, 4)
                    if level and roll.random() < 0.6:
                        town.pane(FRONT, roll.uniform(-1, 1), h * 0.55, 0.9, 0.8, roll.random() < 0.4, 0.8, 0.12)
                town.add("wood", (side * w / 2, -0.04, h / 2), (0.13, 0.13, h + 0.3), turn=spin(lean=roll.normal(0, 0.02)))
            town.add("wood", (0, -0.1, h), (w + 0.5, 0.12, 0.14), turn=spin(lean=roll.normal(0, 0.015)))
            if level == 0:
                door = roll.uniform(-0.22, 0.22) * w
                town.add("dark", (door, -0.1, 1.05), (1.25, 0.14, 2.1))
                if light:
                    town.add("room", (door, -0.18, 1.05), (1.1, 0.02, 2.0), linear(light, 0.5))
                    town.add("cloth", (door - 0.25, -0.22, 1.5), (0.55, 0.02, 1.1), linear(roll.choice(RAGS), 0.5))
                    lamp(town.scene, town.world((door, -0.5, 1.7)), town.world((door, -3, 0)), light, 40, (1.1, 1.4))
                    town.scene.collection.objects[-1].visible_camera = False
                awning(town, w * roll.uniform(0.7, 1.05), roll.uniform(1.3, 2.3), 2.5, roll.choice(RAGS))
            else:
                a, tall = roll.uniform(-0.25, 0.25) * w, roll.uniform(0.7, 1.15)
                town.pane(FRONT, a, h * 0.55, roll.uniform(0.8, 1.7), tall, roll.random() < 0.5, 0.8, 0.12)
                kind = roll.random()
                if kind < 0.35:
                    town.balcony(FRONT, a, h * 0.5, w * 0.8, h)
                elif kind < 0.6:
                    town.cooler(FRONT, -a, h * 0.35)
                else:
                    eaves(town, w * 0.6, 0.8, h * 0.95, 0.3)
        z += h
    eaves(town, wide * 1.15, 1.0, z + 0.05, 0.12)
    town.add("tin", (0, 2.3, z + 0.12), (wide * 1.1, 4.4, 0.05), turn=spin(lean=roll.normal(0, 0.05)))
    if roll.random() < 0.6:
        town.shape("rust", "tank", (roll.uniform(-1, 1), 1.6, z + 0.2), (0.7, 0.7, 1.3))
    for _ in range(3):
        x, tall = roll.uniform(-0.45, 0.45) * wide, roll.uniform(1, 4)
        town.pipe([(x, 0.6, z - 1), (x + roll.normal(0, 0.15), 0.6, z + tall)], 0.03, "rust")
    for _ in range(2):
        x = roll.uniform(-0.45, 0.45) * wide
        town.pipe([(x, -0.35, 0), (x + 0.1, -0.35, z * 0.4), (x - 0.5, -0.3, z * 0.45), (x - 0.5, -0.3, z + 0.6)], 0.07, "duct")


def tank(town, at, reach, tall):
    """An old tank that people moved into: plates, hoops, and holes cut for windows."""
    roll = town.roll
    with town.placed(at, 0, 0.012):
        town.shape("plates", "pot", (0, 0, 0), (reach, reach, tall))
        for z in np.arange(1.5, tall, 2.6):
            town.shape("rust", "pot", (0, 0, z), (reach + 0.09, reach + 0.09, 0.16))
        for _ in range(17):
            turn, z = roll.uniform(-1.5, 0.9), roll.uniform(4, tall - 1.5)
            with town.placed((0, 0, 0), turn - 0.3):
                face = ("y", -reach, -1)
                if roll.random() < 0.6:
                    town.pane(face, 0, z, roll.uniform(0.6, 1.3), roll.uniform(0.6, 1.1), roll.random() < 0.45, 0.8, 0.08)
                else:
                    town.put(roll.choice(SHEETS), face, 0, z, 0.04, (1.6, roll.uniform(1, 2), 0.05), turn=spin(lean=roll.normal(0, 0.06)))
        for turn in (-0.9, -0.75, 0.35):
            with town.placed((0, 0, 0), turn):
                town.pipe([(0, -reach - 0.2, 0), (0, -reach - 0.2, tall + 1)], 0.09, "duct")


def painted(town, at, words, size, ground, ink, lean=0.0, down=True, light="#ffc48a", power=46):
    """A sign that somebody painted on planks, hung by hand, with one bulb over it."""
    roll, many = town.roll, len(words)
    long, short = (many + 0.45) * size, size * 1.4
    wide, tall = (short, long) if down else (long, short)
    with town.placed(at, roll.normal(0, 0.08), lean):
        parts = 3 if down else 2
        for step in range(parts):
            x = (step - (parts - 1) / 2) * wide / parts
            town.add("paint", (x, 0, roll.normal(0, 0.05)), (wide / parts * 0.97, 0.05, tall * roll.uniform(0.96, 1.05)), linear(ground, 0.8))
        for z in (-0.36, 0.36):
            town.add("wood", (0, 0.06, z * tall), (wide * 1.2, 0.06, 0.09), turn=spin(lean=roll.normal(0, 0.03)))
        town.write(words, (0, -0.04, 0), size, ink, 0, down)
        town.pipe([(0, 0, tall / 2), (0.1, -0.35, tall / 2 + 0.35), (0.1, -0.6, tall / 2 + 0.2)], 0.015, "cable")
        town.shape("sign", "bulb", (0.1, -0.6, tall / 2 + 0.12), (0.05, 0.05, 0.07), linear(light, 16))
        lamp(town.scene, town.world((0.1, -2.2, tall * 0.1)), town.world((0, 0, -tall * 0.1)), light, power * tall, (0.6, 0.6))
        town.scene.collection.objects[-1].visible_camera = False


def scrap(town, x, y, much=6):
    """Drums, sheets, and tyres that lie where they fell."""
    roll, spots = town.roll, []
    for _ in range(much):
        p = np.array([x, y]) + roll.normal(0, [0.9, 1.3])
        if any(np.linalg.norm(p - one) < 1.0 for one in spots):
            continue
        spots.append(p)
        kind = roll.random()
        if kind < 0.45:
            tone = linear(roll.choice(["#5a3a2a", "#3f5c62", "#7a2a20", "#6a6460"]), 0.7)
            town.shape("paint", "drum", (*p, 0), (0.3, 0.3, 0.88), tone)
        elif kind < 0.75:
            town.add(roll.choice(["tin", "ochre", "wood"]), (*p, 0.45), (roll.uniform(0.6, 1.4), 0.03, 1.1), turn=spin(roll.normal(0, 0.5), roll.normal(0, 0.05), roll.uniform(-0.5, -0.25)))
        else:
            size = roll.uniform(0.3, 0.7, 3)
            town.add("wood", (*p, size[2] / 2), size, turn=spin(roll.uniform(0, 3)))
