"""What the wallpapers share: noise, colours, a camera, lights, and materials for Blender."""

import os

import bpy
import numpy as np
from mathutils import Vector

# The pixels of a 5K screen, and a little more height
WIDE, TALL = 5120, 3200
# A part of the size, to look at a change in seconds: PART=30
PART = int(os.environ.get("PART", "100"))

# How much the grain of the film moves a colour
GRAIN = 0.015


def noise(x, y, seed):
    """Smooth noise from -1 to 1: gradients on a grid, eased between its points."""
    roll = np.random.default_rng(seed)
    turn = roll.random((256, 256)) * 2 * np.pi
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0

    def at(dx, dy):
        a = turn[(x0 + dx) % 256, (y0 + dy) % 256]
        return np.cos(a) * (fx - dx) + np.sin(a) * (fy - dy)

    ease = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
    u, v = ease(fx), ease(fy)
    low = at(0, 0) * (1 - u) + at(1, 0) * u
    high = at(0, 1) * (1 - u) + at(1, 1) * u
    return (low * (1 - v) + high * v) * 1.5


def layers(x, y, seed, many=5, ridge=False):
    total, high, size = 0, 1.0, 1.0
    for step in range(many):
        part = noise(x * size, y * size, seed + step)
        total = total + high * ((1 - np.abs(part)) ** 2 if ridge else part)
        high, size = high * 0.5, size * 2.03
    return total


def linear(color, much=1.0):
    parts = [int(color[at : at + 2], 16) / 255 for at in (1, 3, 5)]
    return [
        much * (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
        for c in parts
    ]


def start(sky, samples=160):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    chosen = bpy.context.preferences.addons["cycles"].preferences
    chosen.compute_device_type = "METAL"
    chosen.get_devices()
    for device in chosen.devices:
        device.use = device.type == "METAL"
    scene.cycles.device = "GPU"
    scene.cycles.samples = samples if PART == 100 else 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = WIDE, TALL
    scene.render.resolution_percentage = PART
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs["Color"].default_value = (*linear(sky[0]), 1)
    back.inputs["Strength"].default_value = sky[1]
    scene.world = world
    return scene


def camera(scene, at, to, lens, focus=None, stop=2.8):
    data = bpy.data.cameras.new("camera")
    data.lens = lens
    data.clip_end = 5000
    if focus:
        data.dof.use_dof = True
        data.dof.focus_distance = focus
        data.dof.aperture_fstop = stop
    one = bpy.data.objects.new("camera", data)
    one.location = at
    one.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(one)
    scene.camera = one


def lamp(scene, at, to, color, power, size, kind="AREA"):
    data = bpy.data.lights.new("lamp", kind)
    data.color = linear(color)
    data.energy = power
    if kind == "AREA":
        data.shape = "RECTANGLE"
        data.size, data.size_y = size
    else:
        data.angle = size
    one = bpy.data.objects.new("lamp", data)
    one.location = at
    one.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(one)


def matter(name, color, rough, metal=0.0, **more):
    one = bpy.data.materials.new(name)
    one.use_nodes = True
    node = next(n for n in one.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = (*linear(color), 1)
    node.inputs["Roughness"].default_value = rough
    node.inputs["Metallic"].default_value = metal
    for key, value in more.items():
        node.inputs[key.replace("_", " ")].default_value = value
    return one


def field(scene, name, xs, ys, height, material):
    """A ground whose height is an array over the points of xs and ys."""
    gx, gy = np.meshgrid(xs, ys)
    many_y, many_x = gx.shape
    points = np.stack([gx, gy, height(gx, gy)], axis=-1).reshape(-1, 3)
    index = np.arange(many_x * many_y).reshape(many_y, many_x)
    faces = np.stack(
        [index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], axis=-1
    ).reshape(-1, 4)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 4, dtype=np.int32))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    mesh.update()
    mesh.materials.append(material)
    one = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(one)
    return one


def picture(points):
    tall, wide = points.shape[:2]
    image = bpy.data.images.new("picture", wide, tall)
    whole = np.concatenate([points[..., :3], np.ones((tall, wide, 1))], -1)[::-1]
    image.pixels.foreach_set(whole.astype(np.float32).ravel())
    return image


def film(path):
    """What a lens in wet air and a fast film do to light: it spreads, turns red at its edge, and has grain."""
    image = bpy.data.images.load(path)
    wide, tall = image.size
    points = np.empty(wide * tall * 4, dtype=np.float32)
    image.pixels.foreach_get(points)
    points = points.reshape(tall, wide, 4)
    colors = points[..., :3]
    fy, fx = np.fft.fftfreq(tall)[:, None], np.fft.rfftfreq(wide)[None]
    far = fx**2 + fy**2

    def spread(what, *ways):
        """Blurs of several reaches, in parts of the height, each with its own strength."""
        way = sum(much * np.exp(-2 * (np.pi * reach * tall) ** 2 * far) for reach, much in ways)
        parts = [np.fft.irfft2(np.fft.rfft2(what[..., c]) * way, (tall, wide)) for c in range(3)]
        return np.stack(parts, -1).astype(np.float32)

    over = lambda under, light: 1 - (1 - under) * (1 - np.clip(light, 0, 1))
    bright = np.clip(colors - 0.4, 0, 1) * 1.7
    # the air: all that is lit gives a veil, near it and far from it
    veiled = colors * 0.9 + spread(colors, (0.03, 0.1))
    veiled = over(veiled, spread(bright, (0.005, 0.24), (0.022, 0.34), (0.08, 0.5), (0.2, 0.35)))
    # the film: light that passes through it comes back from behind, red
    hot = np.clip(colors.max(-1, keepdims=True) - 0.62, 0, 1) * np.array([1.0, 0.24, 0.12])
    veiled = over(veiled, spread(hot, (0.0045, 1.1), (0.012, 0.6)))
    # the grain: fine clumps of silver, as wide as two pixels of a 5K screen, most of it in the middle tones
    roll, size = np.random.default_rng(3), 1.8 / 3200
    clumps = np.exp(-2 * (np.pi * size * 0.42 * tall) ** 2 * far) * (1 - 0.8 * np.exp(-far * (tall * size * 6) ** 2))

    def grain():
        one = np.fft.irfft2(np.fft.rfft2(roll.normal(0, 1, (tall, wide))) * clumps, (tall, wide))
        return one / one.std()

    light = veiled @ np.array([0.2126, 0.7152, 0.0722])
    much = GRAIN * (0.45 + 1.4 * np.sqrt(np.clip(light, 0, 1)) * (1 - 0.6 * light))
    same = grain()
    for c in range(3):
        veiled[..., c] += much * (0.85 * same + 0.4 * grain())
    y, x = np.meshgrid(np.linspace(-1, 1, tall), np.linspace(-1, 1, wide), indexing="ij")
    veiled *= (1 - 0.16 * np.clip(np.hypot(x, y) - 0.55, 0, 1))[..., None]
    points[..., :3] = np.clip(veiled, 0, 1)
    image.pixels.foreach_set(points.ravel())
    image.save()
