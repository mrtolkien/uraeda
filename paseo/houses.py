"""Old houses that grew floor by floor: nothing in them is straight, and pipes and cables cover them."""

import itertools

import numpy as np
from scene import linear
from shapes import Gather, spin, turned

# From the middle of the road to the walls, in metres
HALF = 11
# The rooms behind the windows
WARM, COLD = ["#ffb48a", "#ffcf9a", "#ff9a8a"], ["#c4a7ff", "#ffb0c8", "#9ccfe8"]
WALLS = ["plaster", "brick", "tile", "tin"]
RAGS = ["#8f4a5e", "#5b6f9c", "#b8a9c9", "#c9b8a0", "#3f5c62", "#a3553f", "#d8d2dc"]
SHAPES = {
    "fan": turned(
        [
            (0, 1),
            (0.2, 1),
            (0.21, 0.2),
            *[
                (r + d, h)
                for r in (0.33, 0.48, 0.63, 0.78)
                for d, h in ((0, 0.2), (0.01, 1.4), (0.05, 1.4), (0.06, 0.2))
            ],
            (0.92, 0.2),
            (0.93, 2),
            (1, 2),
            (1, 0),
        ],
        24,
    ),
    "tank": turned([(0, 1.12), (0.5, 1.08), (1, 0.96), (1, 0), (0, 0)], 20),
    "dish": turned([(0, 0), (0.5, 0.08), (0.85, 0.25), (1, 0.4), (0.97, 0.42)], 18),
}


class Town(Gather):
    def put(self, kind, face, across, up, out, size, tint=(0, 0, 0), turn=None):
        """A box on a wall: `across` and `up` along it, `out` of it, towards the street."""
        axis, at, way = face
        a, u, o = size
        if axis == "x":
            self.add(kind, (at + way * out, across, up), (o, a, u), tint, turn)
        else:
            self.add(kind, (across, at + way * out, up), (a, o, u), tint, turn)

    def spot(self, face, across, up, out):
        axis, at, way = face
        return (
            (at + way * out, across, up)
            if axis == "x"
            else (across, at + way * out, up)
        )

    def slope(self, face, much):
        """The turn of a sheet that falls away from its wall."""
        axis, _, way = face
        return spin(lean=much * way) if axis == "x" else spin(nod=-much * way)

    def lit(self, warm):
        color = self.roll.choice(WARM if self.roll.random() < warm else COLD)
        return linear(color, 0.8 * float(np.exp(self.roll.normal(0.0, 0.75))))

    def pane(self, face, a, z, wide, tall, on, warm, out=0.03):
        """A window in its frame: a curtain hangs across a part of it, or a board covers it."""
        roll = self.roll
        tint = self.lit(warm) if on else linear("#141c2a", 0.12)
        self.put("window", face, a, z, out, (wide, tall, 0.06), tint)
        for edge in (-1, 1):
            self.put(
                "dark", face, a + edge * wide / 2, z, out + 0.05, (0.07, tall, 0.1)
            )
            self.put(
                "dark",
                face,
                a,
                z + edge * tall / 2,
                out + 0.05,
                (wide + 0.1, 0.07, 0.12),
            )
        self.put(
            "dark",
            face,
            a + roll.uniform(-0.15, 0.15) * wide,
            z,
            out + 0.045,
            (0.05, tall, 0.05),
        )
        if on and roll.random() < 0.55:
            part = roll.uniform(0.2, 0.6) * wide
            edge = roll.choice([-1, 1])
            self.put(
                "paint",
                face,
                a + edge * (wide - part) / 2,
                z,
                out + 0.036,
                (part, tall, 0.012),
                linear(roll.choice(RAGS), 0.5),
            )

    def cooler(self, face, a, z, near=True):
        """The outside part of an air conditioner, on its bracket, and the pipe that drips."""
        roll = self.roll
        tone = linear(
            roll.choice(["#b9b4b0", "#9a9aa4", "#8d8278"]), roll.uniform(0.25, 0.7)
        )
        tilt = spin(*roll.normal(0, 0.03, 3))
        self.put("paint", face, a, z, 0.33, (0.92, 0.66, 0.4), tone, tilt)
        self.put("rust", face, a, z - 0.37, 0.3, (0.98, 0.05, 0.6))
        if near:
            axis, _, way = face
            turn = (0, way * np.pi / 2, 0) if axis == "x" else (np.pi / 2, 0, 0)
            self.shape(
                "metal",
                "fan",
                self.spot(face, a - 0.14, z, 0.53),
                (0.27, 0.27, 0.02),
                turn=turn,
            )
        self.pipe(
            [
                self.spot(face, a + 0.4, z - q, 0.12 + 0.05 * np.sin(q * 3))
                for q in np.linspace(0.2, roll.uniform(1.4, 4), 7)
            ],
            0.022,
        )

    def cage(self, face, a, z, wide, tall):
        """Bars around a window, with what does not fit in the room."""
        roll, deep = self.roll, self.roll.uniform(0.5, 0.95)
        low = z - tall / 2 - 0.1
        self.put("rust", face, a, low, deep / 2, (wide, 0.05, deep))
        self.put(
            "tin",
            face,
            a,
            z + tall / 2 + 0.2,
            deep / 2,
            (wide + 0.3, 0.04, deep + 0.3),
            turn=self.slope(face, 0.2),
        )
        for up in (0.33, 0.66, 1):
            self.put("rust", face, a, low + up * tall, deep, (wide, 0.035, 0.035))
        for bar in np.linspace(-0.5, 0.5, max(int(wide / 0.22), 4)):
            self.put(
                "rust", face, a + bar * wide, low + tall / 2, deep, (0.025, tall, 0.025)
            )
        for _ in range(int(roll.integers(2, 6))):
            size = roll.uniform(0.15, 0.5, 3)
            self.put(
                "paint",
                face,
                a + roll.uniform(-0.38, 0.38) * wide,
                low + size[1] / 2,
                deep * 0.5,
                size * [1, 1, 0.7],
                linear(roll.choice(RAGS), roll.uniform(0.2, 0.8)),
            )

    def balcony(self, face, a, z, wide, rise):
        roll, low = self.roll, z - rise * 0.45
        deep = roll.uniform(0.8, 1.25)
        self.put("plaster", face, a, low, deep / 2, (wide, 0.14, deep))
        if roll.random() < 0.4:
            self.put(
                roll.choice(["tin", "tile"]),
                face,
                a,
                low + 0.5,
                deep,
                (wide, 1.0, 0.06),
            )
        else:
            self.put("rust", face, a, low + 1.0, deep, (wide, 0.06, 0.06))
            for bar in np.linspace(-0.48, 0.48, int(wide / 0.18)):
                self.put(
                    "rust", face, a + bar * wide, low + 0.5, deep, (0.028, 1.0, 0.028)
                )
        if roll.random() < 0.6:
            self.put("dark", face, a, low + 1.95, deep * 0.8, (wide, 0.03, 0.03))
            at = a - wide * 0.45
            while at < a + wide * 0.35:
                w, h = roll.uniform(0.3, 0.7), roll.uniform(0.45, 1.05)
                tilt = spin(*roll.normal(0, 0.07, 3))
                self.put(
                    "cloth",
                    face,
                    at + w / 2,
                    low + 1.93 - h / 2,
                    deep * 0.8,
                    (w, h, 0.015),
                    linear(roll.choice(RAGS), 0.8),
                    tilt,
                )
                at += w + roll.uniform(0.04, 0.3)

    def room(self, face, a, z, wide, rise, warm):
        """A room that somebody added: a box of iron sheets on two struts."""
        roll, deep = self.roll, self.roll.uniform(0.9, 1.8)
        axis, at, way = face
        tilt = spin(yaw=roll.normal(0, 0.03), lean=roll.normal(0, 0.025))
        self.put(
            roll.choice(["tin", "brick", "tile"]),
            face,
            a,
            z,
            deep / 2,
            (wide, rise * 0.9, deep),
            turn=tilt,
        )
        self.put(
            "tin",
            face,
            a,
            z + rise * 0.5,
            deep / 2 + 0.1,
            (wide + 0.4, 0.05, deep + 0.5),
            turn=self.slope(face, 0.13),
        )
        front = (axis, at + way * deep, way)
        self.pane(
            front, a, z + 0.1, wide * 0.6, rise * 0.4, roll.random() < 0.6, warm, 0.05
        )
        for edge in (-0.42, 0.42):
            self.pipe(
                [
                    self.spot(face, a + edge * wide, z - rise * 0.45, deep * 0.9),
                    self.spot(face, a + edge * wide, z - rise * 0.45 - deep * 0.8, 0),
                ],
                0.035,
                "rust",
            )

    def floors(self, face, start, end, foot, top, near):
        """One wall: rooms of every width, and what people hung on it."""
        roll = self.roll
        rise = roll.uniform(2.6, 3.2)
        rows = max(int((top - foot) / rise), 1)
        rise = (top - foot) / rows
        edges = [start]
        while edges[-1] < end - 1.6:
            edges.append(min(edges[-1] + roll.uniform(1.6, 3.6), end))
        for row in range(rows):
            z = foot + (row + 0.5) * rise
            busy, warm = (
                roll.choice([0.14, 0.42, 0.7], p=[0.34, 0.44, 0.22]),
                roll.choice([0.85, 0.3]),
            )
            if roll.random() < 0.5:
                self.put(
                    "metal",
                    face,
                    (start + end) / 2,
                    z - rise / 2,
                    0.12,
                    (end - start, 0.16, 0.34),
                )
            for one, other in itertools.pairwise(edges):
                wide, a = other - one, (one + other) / 2
                kind = roll.choice(
                    ["pane", "cage", "balcony", "room", "blank", "board"],
                    p=[0.38, 0.17, 0.19, 0.08, 0.12, 0.06],
                )
                if kind == "room" and wide > 1.9:
                    self.room(face, a, z, wide * 0.92, rise, warm)
                    continue
                w = wide * roll.uniform(0.45, 0.78)
                tall = rise * roll.uniform(0.34, 0.56)
                at, up = (
                    a + roll.uniform(-0.1, 0.1) * wide,
                    z + roll.uniform(-0.08, 0.16),
                )
                if kind == "board":
                    self.pane(face, at, up, w, tall, False, warm)
                    for _ in range(3):
                        self.put(
                            "wood",
                            face,
                            at,
                            up + roll.uniform(-0.4, 0.4) * tall,
                            0.12,
                            (w * 1.15, 0.2, 0.04),
                            turn=spin(nod=roll.normal(0, 0.16))
                            if face[0] == "x"
                            else spin(lean=roll.normal(0, 0.16)),
                        )
                elif kind != "blank":
                    self.pane(face, at, up, w, tall, roll.random() < busy, warm)
                if kind == "cage" and near:
                    self.cage(face, at, up, w * 1.15, tall)
                if kind == "balcony":
                    self.balcony(face, a, z, wide * 0.96, rise)
                if kind in ("pane", "blank", "board"):
                    if roll.random() < 0.55:
                        self.cooler(
                            face,
                            a + roll.uniform(-0.25, 0.25) * wide,
                            z - rise * 0.34,
                            near,
                        )
                    elif roll.random() < 0.35:
                        self.put(
                            "tin",
                            face,
                            at,
                            up + tall / 2 + 0.25,
                            0.42,
                            (w * 1.25, 0.04, 0.95),
                            turn=self.slope(face, 0.35),
                        )
                if kind == "blank" and roll.random() < 0.5:
                    self.put(
                        "tin",
                        face,
                        a,
                        z,
                        0.06,
                        (wide * 0.9, rise * 0.8, 0.08),
                        turn=spin(yaw=0.02),
                    )

    def plumbing(self, face, start, end, foot, top):
        """Pipes that go round what was there before them, and bundles of cable that hang."""
        roll = self.roll
        for _ in range(int((end - start) / 1.9)):
            a, z, out = roll.uniform(start, end), foot, roll.uniform(0.12, 0.4)
            thick = float(
                roll.choice([0.035, 0.06, 0.11, 0.2], p=[0.35, 0.35, 0.2, 0.1])
            )
            line = [self.spot(face, a, z, out + thick)]
            while z < top:
                z = min(z + roll.uniform(1.5, 7), top)
                line.append(self.spot(face, a, z, out + thick))
                if roll.random() < 0.6 and z < top:
                    a = float(np.clip(a + roll.uniform(-1.6, 1.6), start, end))
                    line.append(self.spot(face, a, z, out + thick))
            self.pipe(line, thick, "pipe" if thick < 0.1 else "duct")
        for _ in range(int((top - foot) / 2.2)):
            z = roll.uniform(foot, top)
            for _ in range(int(roll.integers(2, 6))):
                posts = np.arange(start, end, roll.uniform(3, 6))
                line = []
                for one, other in itertools.pairwise(posts):
                    sag = roll.uniform(0.1, 0.75)
                    for q in np.linspace(0, 1, 7)[:-1]:
                        line.append(
                            self.spot(
                                face,
                                one + (other - one) * q,
                                z - sag * 4 * q * (1 - q),
                                0.5,
                            )
                        )
                if len(line) > 1:
                    self.pipe(line, 0.016, "cable")

    def house(self, side, near, far, top):
        """Parts of a few floors, one on the other, each with its own wall, place, and lean."""
        roll = self.roll
        middle = (near + far) / 2
        self.add(
            "plaster", (side * (HALF + 15), middle, top / 2), (24, far - near, top)
        )
        z, depth = 4.4, HALF + roll.uniform(-0.3, 0.8)
        close = self.world((0, near, 0))[1] < 70
        while z < top - 4:
            high = min(z + roll.uniform(5.5, 15), top)
            # what is left would be too low for a part of its own
            high = top if top - high < 4 else high
            start, end = near + roll.uniform(0, 1.6), far - roll.uniform(0, 1.6)
            x, wall = side * depth, roll.choice(WALLS, p=[0.38, 0.26, 0.22, 0.14])
            with self.placed(
                (x, middle, z),
                roll.normal(0, 0.022),
                roll.normal(0, 0.009),
                roll.normal(0, 0.006),
                around=True,
            ):
                self.add(
                    wall,
                    (x + side * 7, (start + end) / 2, (z + high) / 2),
                    (14, end - start, high - z),
                )
                self.add(
                    "metal",
                    (x + side * 6.9, (start + end) / 2, z),
                    (14.4, end - start + 0.4, 0.3),
                )
                street = ("x", x, -side)
                self.floors(street, start + 0.2, end - 0.2, z, high, close)
                self.plumbing(street, start, end, z, high)
                inner, outer = sorted((x + side * 0.2, x + side * 9))
                self.floors(("y", start, -1), inner, outer, z, high, close)
                self.plumbing(("y", start, -1), inner, outer, z, high)
            z = high
            depth = float(
                np.clip(depth + roll.uniform(-1.5, 1.5), HALF - 1.0, HALF + 2.4)
            )
        for _ in range(6):
            a, out, size = (
                roll.uniform(near + 1, far - 1),
                depth + roll.uniform(1, 7),
                roll.uniform(1.2, 3.4),
            )
            if roll.random() < 0.35:
                self.shape("rust", "tank", (side * out, a, top + 1.2), (1.1, 1.1, 1.9))
            else:
                self.add(
                    roll.choice(["tin", "brick"]),
                    (side * out, a, top + size / 2),
                    (size, size * 1.3, size),
                    turn=spin(roll.normal(0, 0.2)),
                )
        for _ in range(5):
            tall = roll.uniform(3, 14)
            self.add(
                "dark",
                (
                    side * (depth + roll.uniform(0.4, 5)),
                    roll.uniform(near, far),
                    top + tall / 2,
                ),
                (0.09, 0.09, tall),
                turn=spin(lean=roll.normal(0, 0.03)),
            )
        for _ in range(3):
            self.shape(
                "paint",
                "dish",
                (side * (depth - 0.5), roll.uniform(near, far), roll.uniform(9, top)),
                (0.42, 0.42, 0.42),
                linear("#8d8890", 0.35),
                (-1.2, 0, roll.uniform(-1, 1)),
            )
