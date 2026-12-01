"""Shared Blender construction primitives for the Tingqing Cliff scene."""
import math
import bpy
from mathutils import Vector


def xy(u, v):
    return (float(u) - 2048.) * .05, (1536. - float(v)) * .05


def group(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def linear_rgb(col):
    if isinstance(col, str):
        raw = col.lstrip('#')
        if len(raw) == 3:
            raw = ''.join(c+c for c in raw)
        vals = [int(raw[i:i+2], 16)/255 for i in (0, 2, 4)]
        return tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in vals)
    return tuple(col[:3])


def mat(name, color, rough=.8, metal=0, texture=0):
    cached = bpy.data.materials.get(name)
    if cached:
        return cached
    m = bpy.data.materials.new(name)
    c = linear_rgb(color)
    m.diffuse_color = (*c, 1)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*c, 1)
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if texture:
        # Local metre coordinates give stone and timber a consistent grain at any mesh size.
        tex = nodes.new('ShaderNodeTexCoord')
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 2.6
        noise.inputs['Detail'].default_value = 3.
        links.new(tex.outputs['Object'], noise.inputs['Vector'])
        ramp = nodes.new('ShaderNodeValToRGB')
        amount = min(.33, float(texture)*.32)
        for element, factor in zip(ramp.color_ramp.elements, (1-amount, 1+amount)):
            element.color = (*[min(1, v*factor) for v in c], 1)
        links.new(noise.outputs['Fac'], ramp.inputs[0])
        links.new(ramp.outputs[0], shader.inputs['Base Color'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = min(.25, float(texture)*.3)
        bump.inputs['Distance'].default_value = .06
        links.new(noise.outputs['Fac'], bump.inputs['Height'])
        links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return m


def mesh(name, verts, faces, material, collection=None, walk=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    materials = material if isinstance(material, (tuple,list)) else (material,)
    for m in materials:
        if m is not None:
            data.materials.append(m)
    obj = bpy.data.objects.new(name, data)
    target = collection if collection is not None else bpy.context.scene.collection
    if isinstance(target, str):
        target = group(target)
    target.objects.link(obj)
    if walk:
        obj['walk_surface'] = True
    return obj


def box(name, center, size, material, collection=None, walk=False):
    x,y,z = center
    a,b,c = [v*.5 for v in size]
    verts = [(x+i*a,y+j*b,z+k*c) for k in (-1,1) for j in (-1,1) for i in (-1,1)]
    faces = [(0,2,3,1),(4,5,7,6),(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6)]
    return mesh(name, verts, faces, material, collection, walk)


def beam(name, a, b, r, material, collection=None, sides=8, r2=None):
    a,b = Vector(a),Vector(b)
    d = (b-a).normalized()
    tx = d.cross(Vector((0,1,0)) if abs(d.y)<.94 else Vector((1,0,0))).normalized()
    ty = d.cross(tx)
    sides = max(3, int(sides))
    verts = [tuple(p+rr*(math.cos(i*math.tau/sides)*tx+math.sin(i*math.tau/sides)*ty))
             for p,rr in ((a,r),(b,r if r2 is None else r2)) for i in range(sides)]
    faces = [tuple(reversed(range(sides))),tuple(range(sides,sides*2))]
    faces.extend((i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides))
    return mesh(name, verts, faces, material, collection)
