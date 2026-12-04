"""Transfer one textured head between two real GLBs. Distances are Blender metres."""
import argparse
import json
import struct
import math
import sys
from pathlib import Path

import bmesh
from mathutils.bvhtree import BVHTree
import bpy
import numpy as np
from mathutils import Matrix, Vector


def options():
    cli = argparse.ArgumentParser()
    cli.add_argument("base", type=Path)
    cli.add_argument("snow", type=Path)
    cli.add_argument("output", type=Path)
    return cli.parse_args(sys.argv[sys.argv.index("--") + 1:])


def read_vertices(mesh):
    points = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", points)
    return points.reshape((-1, 3))


def load_model(path, yaw, label):
    previous = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    imported = set(bpy.context.scene.objects) - previous
    graph = bpy.context.evaluated_depsgraph_get()
    meshes = []
    for obj in sorted(imported, key=lambda o: o.name):
        if obj.type != 'MESH':
            continue
        evaluated = obj.evaluated_get(graph)
        mesh = bpy.data.meshes.new_from_object(evaluated, depsgraph=graph)
        mesh.transform(Matrix.Rotation(math.radians(yaw), 4, 'Z') @ evaluated.matrix_world)
        meshes.append(mesh)
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    pts = np.vstack([read_vertices(mesh) for mesh in meshes])
    low, high = pts.min(axis=0), pts.max(axis=0)
    foot = pts[pts[:, 2] < low[2] + (high[2] - low[2]) * .085]
    origin = Vector((*np.median(foot[:, :2], axis=0), low[2]))
    normalize = Matrix.Scale(1.8 / float(high[2] - low[2]), 4) @ Matrix.Translation(-origin)
    objects = []
    for i, mesh in enumerate(meshes):
        mesh.transform(normalize)
        mesh.update()
        obj = bpy.data.objects.new(f"{label}.{i:02}", mesh)
        bpy.context.collection.objects.link(obj)
        objects.append(obj)
    return objects


def export(objects, destination):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(filepath=str(destination.resolve()), export_format="GLB",
                              use_selection=True, export_animations=False, export_extras=True,
                              export_yup=True, export_image_format="AUTO", export_vertex_color="ACTIVE", export_all_vertex_colors=True)


# Landmarks measured in aligned, 1.8-m models using front and side orthographic portraits.
# The snow body's eyes and nose tip are aligned to the same coordinates as the base.
CENTER_X = .077
CENTER_Z = 1.645
RADIUS_X = .056
RADIUS_Z = .071
SHIFT = Vector((.102, .024, .019))

def radial(x, z):
    return math.hypot((x - CENTER_X) / RADIUS_X, (z - CENTER_Z) / RADIUS_Z)

def easing(t):
    t = min(1, max(0, t))
    return t*t*(3-2*t)

def front_depth(tree, x, z):
    point, _, _, _ = tree.ray_cast((x,-.6,z), (0,1,0), 1.2)
    return point.y if point is not None else None

def tree_for(mesh):
    return BVHTree.FromPolygons([v.co.copy() for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])

def copy_face(donor, target):
    original = donor.data
    snow_mesh = target.data
    base_tree = tree_for(original)
    snow_tree = tree_for(snow_mesh)
    # Recess the original central face behind the shared mesh, preserving the original hair,
    # ears and collar. Keep the periphery in place so the two surfaces meet tangentially.
    for v in snow_mesh.vertices:
        x,y,z = v.co
        r = radial(x,z)
        if r >= .98 or y > .015:
            continue
        previous = front_depth(snow_tree,x,z)
        new = front_depth(base_tree,x,z)
        if previous is None or new is None or y > previous+.009 or abs(new-previous)>.027:
            continue
        blend = 1 - easing((r-.64)/.33)
        v.co.y += blend*(max(0,new-previous)+.002)
    snow_mesh.update()
    bm = bmesh.new()
    bm.from_mesh(original)
    excluded = []
    for face in bm.faces:
        x,y,z = face.calc_center_median()
        if radial(x,z) > 1.15 or y>.01:
            excluded.append(face)
            continue
        depth = front_depth(base_tree,x,z)
        if depth is None or y>depth+.01:
            excluded.append(face)
    bmesh.ops.delete(bm,geom=excluded,context="FACES")
    # Clip to an oval rather than leaving a jagged row of silhouette triangles.
    for i in range(32):
        angle=2*math.pi*i/32
        cx,cz=math.cos(angle),math.sin(angle)
        bmesh.ops.bisect_plane(bm,geom=[*bm.verts,*bm.edges,*bm.faces],dist=.000001,
            plane_co=(CENTER_X+RADIUS_X*cx,0,CENTER_Z+RADIUS_Z*cz),
            plane_no=(cx/RADIUS_X,0,cz/RADIUS_Z),clear_outer=True)
    for v in bm.verts:
        x,y,z=v.co
        r=radial(x,z)
        if r <= .62:
            continue
        dest=front_depth(snow_tree,x,z)
        if dest is not None:
            v.co.y += max(-.022,min(.022,dest-.0008-y))*easing((r-.62)/.36)
    mesh=original.copy()
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    colour=mesh.color_attributes.new(name="FaceFade",type='FLOAT_COLOR',domain='POINT')
    for vert,attr in zip(mesh.vertices,colour.data):
        r=radial(vert.co.x,vert.co.z)
        attr.color=(1,1,1,1-easing((r-.68)/.31))
    mesh.color_attributes.active_color=colour
    material=mesh.materials[0].copy()
    mesh.materials[0]=material
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    vertex=nodes.new('ShaderNodeVertexColor')
    vertex.layer_name="FaceFade"
    links.new(vertex.outputs['Alpha'],shader.inputs['Alpha'])
    material.surface_render_method='BLENDED'
    shared=bpy.data.objects.new("SharedFace.BaseGeometryAndUV",mesh)
    shared["source_face"]="base.glb"
    bpy.context.collection.objects.link(shared)
    return shared

args=options()
args.output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
base=load_model(args.base,-90,"Base")
snow=load_model(args.snow,-90,"Snow")
if len(base)!=1 or len(snow)!=1:
    raise ValueError("Landmarks expect the two supplied single-mesh Tripo assets")
snow[0].data.transform(Matrix.Translation(SHIFT))
face=copy_face(base[0],snow[0])
export(base,args.output/"base-shared.glb")
export([*snow,face],args.output/"snow-shared.glb")
# Blender writes a white COLOR_0 when only the material Alpha socket is driven.
# glTF consumes COLOR_0 for opacity, so promote the actual feather mask.
result=args.output/"snow-shared.glb"
data=result.read_bytes()
json_len=struct.unpack_from("<I",data,12)[0]
doc=json.loads(data[20:20+json_len])
for node in doc["nodes"]:
    if node["name"]=="SharedFace.BaseGeometryAndUV":
        for prim in doc["meshes"][node["mesh"]]["primitives"]:
            attr=prim["attributes"]
            if "COLOR_1" in attr:
                attr["COLOR_0"]=attr.pop("COLOR_1")
packed=json.dumps(doc,separators=(",",":")).encode()
packed+=b" "*(-len(packed)%4)
binary=data[20+json_len:]
result.write_bytes(struct.pack("<4sII",b"glTF",2,20+len(packed)+len(binary))
                   +struct.pack("<I4s",len(packed),b"JSON")+packed+binary)
print(f"SHARED base face geometry and UV, transferred vertices={len(face.data.vertices)}")
