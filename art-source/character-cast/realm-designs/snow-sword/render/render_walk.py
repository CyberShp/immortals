"""Blender background renderer. Use pack_atlas.py after rendering a walk."""
import argparse
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector


def parse_options():
    parser = argparse.ArgumentParser()
    parser.add_argument("model", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--yaw", type=float, default=0, help="Degrees to rotate the imported model to face -Y.")
    parser.add_argument("--back", action="store_true", help="Reverse view to show the back, still walking towards screen right.")
    parser.add_argument("--inspect", action="store_true", help="Render four stills from the four sides.")
    parser.add_argument("--samples", type=int, default=12)
    parser.add_argument("--frames", type=int, default=8)
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1:])


def camera_and_lights():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -.48
    scene.world = bpy.data.worlds.new("Soft ambient")
    scene.world.use_nodes = True
    ambient = scene.world.node_tree.nodes.get("Background")
    ambient.inputs[0].default_value = (0.83, 0.87, 1, 1)
    ambient.inputs[1].default_value = .22
    eye = Vector((-3.8, 6.0 if args.back else -6.0, 3.5)).normalized()
    bpy.ops.object.camera_add()
    camera = bpy.context.object
    camera.rotation_euler = (-eye).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 2.20
    screen_up = camera.rotation_euler.to_matrix() @ Vector((0, 1, 0))
    camera.location = eye * 8 + screen_up * (92 / 256 * camera.data.ortho_scale)
    scene.camera = camera
    for loc, energy, size, tint in [
        ((-3, -4, 5), 300, 4, (1, .91, .83)),
        ((3, -2, 3), 150, 3, (.79, .88, 1)),
        ((1, 3, 4), 230, 3, (.83, .88, 1))
    ]:
        bpy.ops.object.light_add(type='AREA', location=loc)
        light = bpy.context.object
        light.data.energy, light.data.shape, light.data.size, light.data.color = energy, 'DISK', size, tint
        light.rotation_euler = (Vector((0, 0, 1)) - light.location).to_track_quat('-Z', 'Y').to_euler()


def read_vertices(mesh):
    points = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", points)
    return points.reshape((-1, 3))


def load_meshes():
    bpy.ops.import_scene.gltf(filepath=str(args.model.resolve()))
    initial = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    result = []
    # Bake the authored rest appearance, including hierarchy transforms and skin modifiers.
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in initial:
        evaluated = obj.evaluated_get(graph)
        mesh = bpy.data.meshes.new_from_object(evaluated, depsgraph=graph)
        mesh.transform(Matrix.Rotation(math.radians(args.yaw), 4, 'Z') @ evaluated.matrix_world)
        result.append(mesh)
    for obj in list(bpy.context.scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    points = np.vstack([read_vertices(mesh) for mesh in result])
    low, high = points.min(axis=0), points.max(axis=0)
    if high[2] <= low[2]:
        raise ValueError("Character mesh has zero height")
    # Centre about the median of the ankles rather than an asymmetrically carried accessory.
    ankle = points[points[:, 2] < low[2] + (high[2] - low[2]) * .085]
    foot_center = (np.quantile(ankle[:,:2], .015, axis=0) + np.quantile(ankle[:,:2], .985, axis=0)) / 2
    anchor = np.array([*foot_center, low[2]])
    factor = 1.8 / (high[2] - low[2])
    models = []
    for mesh in result:
        p = ((read_vertices(mesh) - anchor) * factor).astype(np.float32)
        mesh.vertices.foreach_set("co", p.ravel())
        mesh.update()
        bpy.context.collection.objects.link(bpy.data.objects.new(mesh.name, mesh))
        models.append((mesh, p))
    return models


def smooth(a, b, value):
    t = np.clip((value - a) / (b - a), 0, 1)
    return t*t*(3 - 2*t)


def walk(points, phase):
    x, y, z = points.T
    side = 2 * smooth(-.065, .065, x) - 1
    height = z / 1.8
    hip = 1 - smooth(.44, .56, height)
    # Follow the A-pose sleeve from the shoulder down to the wrist, avoiding the skirt.
    shoulder_z = 1.45
    shoulder_x = .175
    hanging = np.maximum(0, shoulder_z - z)
    arm_axis = shoulder_x + .40 * hanging
    arm = smooth(arm_axis - .115, arm_axis-.018, np.abs(x)) * smooth(.40, .47, height) * (1 - smooth(.76,.84,height))
    tilt = math.radians(13) * np.sign(x) * arm
    stride = math.cos(phase) * side
    swing = np.maximum(0, math.sin(phase)*side)
    out = points.copy()
    dx = x - np.sign(x) * shoulder_x
    dz = z - shoulder_z
    out[:, 0] += (np.cos(tilt)-1) * dx + np.sin(tilt) * dz
    out[:, 2] += -np.sin(tilt) * dx + (np.cos(tilt)-1) * dz
    # The continuous weights also bend long skirts where the mesh bridges the two legs.
    out[:, 1] += hip * ((.93-z) * .29 * stride + .15 * swing * (1 - smooth(.04,.48,height)))
    out[:, 1] -= arm * np.maximum(0, 1.46-z) * .31 * stride
    out[:, 2] += hip * (1 - smooth(.10, .48, height)) * .082 * swing
    out[:, 2] += .028 * math.sin(phase)**2 * smooth(.05,.45,height)
    out[:, 0] += .019 * math.sin(phase) * smooth(.05,.5,height)
    return out


args = parse_options()
args.out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
models = load_meshes()
camera_and_lights()
frames = 4 if args.inspect else args.frames
for frame in range(frames):
    phase = 2*math.pi*frame/frames
    for mesh, points in models:
        if args.inspect:
            rotation = np.asarray(Matrix.Rotation(phase, 3, 'Z'), dtype=np.float32)
            coords = points @ rotation.T
        else:
            coords = walk(points, phase)
        mesh.vertices.foreach_set("co", np.ascontiguousarray(coords, dtype=np.float32).ravel())
        mesh.update()
    bpy.context.scene.render.filepath = str((args.out / f"{frame:02}.png").resolve())
    bpy.ops.render.render(write_still=True)
(args.out / "render.json").write_text(json.dumps(dict(model=str(args.model), yaw=args.yaw, frame_count=frames,
    view="back" if args.back else "front", anchor_px=[128,220], tile_px=256, inspect=args.inspect, samples=args.samples,
    deformation="continuous hip, ankle and shoulder weights", meshes=len(models)), indent=2))
