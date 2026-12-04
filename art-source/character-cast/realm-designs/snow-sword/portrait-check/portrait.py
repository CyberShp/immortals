import argparse
import math
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument('model', type=Path)
parser.add_argument('out', type=Path)
parser.add_argument('--yaw', type=float, default=0)
parser.add_argument('--size', type=int, default=680)
parser.add_argument('--samples', type=int, default=20)
parser.add_argument('--target', nargs=3, type=float)
parser.add_argument('--height', type=float)
parser.add_argument('--full', action='store_true')
parser.add_argument('--albedo-check',action='store_true')
parser.add_argument('--transform',default='AgX')
parser.add_argument('--exposure',type=float,default=-.55)
parser.add_argument('--world',type=float,default=.16)
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.model))
scene = bpy.context.scene
graph = bpy.context.evaluated_depsgraph_get()
all_points = []
head_points = []
for obj in scene.objects:
    if obj.type != 'MESH':
        continue
    ev = obj.evaluated_get(graph)
    mesh = ev.to_mesh()
    co = np.empty(len(mesh.vertices)*3, dtype=np.float32)
    mesh.vertices.foreach_get('co',co)
    mat = np.array(ev.matrix_world)
    points = co.reshape(-1,3) @ mat[:3,:3].T + mat[:3,3]
    all_points.append(points)
    if obj.name.startswith("SharedHead"):
        head_points.append(points)
    print('part',obj.name, points.min(axis=0),points.max(axis=0))
    ev.to_mesh_clear()
points = np.concatenate(all_points)
low,high = points.min(axis=0),points.max(axis=0)
height = args.height or high[2]-low[2]
top_points=np.concatenate(head_points) if head_points else points
head = top_points[top_points[:,2] > high[2] - .095*height]
x,y = np.median(head[:,:2],axis=0)
target = Vector(args.target or (x,y,high[2]-.155*height))
print('portrait framing',list(target),height, flush=True)

angle = math.radians(args.yaw)
front = Vector((math.sin(angle), -math.cos(angle), 0 if args.full else .025)).normalized()
right = Vector((math.cos(angle), math.sin(angle), 0))
up = Vector((0,0,1))
bpy.ops.object.camera_add(location=target+front*(3*height))
camera = bpy.context.object
camera.rotation_euler = (-front).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO'
camera.data.ortho_scale=(1.085 if args.full else .352)*height
camera.data.clip_start=.001
camera.data.clip_end=height*15
scene.camera=camera
for dx,fy,uz,power,radius,tint in [
    (-.78,1.12,.82,110,1.1,(1,.92,.83)),
    (.80,.68,.22,33,1.0,(.80,.89,1)),
    (.45,-.72,.68,105,.72,(.87,.92,1))
]:
    light_target = target + (up*.27*height if args.full else up*0)
    pos=light_target+(right*dx+front*fy+up*uz)*height
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj=bpy.context.object
    obj.rotation_euler=(light_target-pos).to_track_quat('-Z','Y').to_euler()
    obj.data.energy=power*height*height
    obj.data.color=tint
    obj.data.shape='DISK'
    obj.data.size=radius*height
if args.albedo_check:
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        principled = next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not principled or not principled.inputs['Base Color'].links:
            continue
        output = next(n for n in mat.node_tree.nodes if n.type=='OUTPUT_MATERIAL')
        emission=mat.node_tree.nodes.new('ShaderNodeEmission')
        mat.node_tree.links.new(principled.inputs['Base Color'].links[0].from_socket,emission.inputs[0])
        mat.node_tree.links.new(emission.outputs[0],output.inputs['Surface'])
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.85,.88,.93,1)
bg.inputs[1].default_value=args.world
scene.render.engine='CYCLES'
scene.cycles.samples=args.samples
scene.cycles.use_denoising=True
scene.render.resolution_x=round(args.size*(.62 if args.full else .80))
scene.render.resolution_y=args.size
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.view_settings.view_transform=args.transform
if args.transform=='AgX':
    scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=args.exposure
scene.render.image_settings.color_mode='RGBA'
scene.render.filepath=str(args.out)
bpy.ops.render.render(write_still=True)
