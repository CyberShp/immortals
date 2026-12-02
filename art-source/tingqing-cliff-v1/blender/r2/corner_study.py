"""Render a cutaway and an exploded assembly of R2's actual southeast wing.

blender -b --python-exit-code 1 -P corner_study.py -- --scene out/tingqing-cliff-r2.blend
The source file remains untouched. The studio contains only temporary mesh copies.
"""
from collections import Counter
from pathlib import Path
import argparse
import json
import sys

import bmesh
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--scene', type=Path, default=ROOT/'out'/'tingqing-cliff-r2.blend')
parser.add_argument('--work', type=Path, default=ROOT/'render'/'wing')
parser.add_argument('--draft', action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
args.work.mkdir(parents=True, exist_ok=True)
# Local coordinates refer to the south-west corner of the building at floor level.
# The two vertical cutting planes expose the build-up. The horizontal plane
# leaves the southeast corner's column head visible below its timber assembly.
X_MIN, Y_MAX, Z_MIN = 15.30, 1.65, 3.63
SHIFT = Vector((17.12, .35, 4.7))
BANDS = ('foot', 'primary', 'rafters', 'boards', 'tiles', 'crest')
LIFT = {'foot':0., 'primary':.85, 'rafters':1.80,
        'boards':2.75, 'tiles':3.65, 'crest':4.44}

def band_for(obj):
    key, title, group = obj['part_id'], obj.name, obj['group']
    if any(s in key for s in ('_swept_hip','_hip_fillet','_corner_finial')):
        return 'crest'
    if group == '檩与角梁':
        return 'primary'
    if '_roof_board' in key or '望板' in title:
        return 'boards'
    if group == '檐椽与翼角扇椽' or 'eave_fascia' in key:
        return 'rafters'
    if '_roof_bed' in key or group == '瓦作':
        return 'tiles'

    if key.startswith(('timber_', 'south_link', 'south_fang', 'south_column')) or group == '梁下雀替':
        return 'foot'
    return None


def cut_to_block(bm, normal, point):
    n = Vector(normal)
    values = [(v.co - point).dot(n) for v in bm.verts]
    if not values or max(values) < .00001:
        return False
    if min(values) < -.00001:
        cut = bmesh.ops.bisect_plane(
            bm, geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
            plane_no=n, plane_co=point, clear_inner=True, dist=.000001,
        )
        cut_edges = [e for e in cut['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
        if cut_edges:
            bmesh.ops.holes_fill(bm,edges=cut_edges,sides=0)
    return bool(bm.faces)

def select_parts():
    # Load only the revised hall collection. Local mesh transforms are available
    # from matrix_basis even in a non-active scene, and the source is unparented.
    with bpy.data.libraries.load(str(args.scene.resolve()), link=False) as (src, dest):
        names = [n for n in src.collections if n.startswith('问衡堂 R2｜南檐')]
        if len(names) != 1:
            raise ValueError(f'Expected one R2 south facade, found {names}')
        dest.collections = names
    coll=dest.collections[0]
    source = list(coll.all_objects)
    seed = next(o for o in source if o.get('south_r2'))
    origin = seed.location - Vector(seed['hall_local_xyz'])
    limits = [(Vector((1,0,0)),Vector((X_MIN,0,0)) - SHIFT),
              (Vector((0,-1,0)),Vector((0,Y_MAX,0)) - SHIFT),
              (Vector((0,0,1)),Vector((0,0,Z_MIN)) - SHIFT)]
    objects, skipped, bounds = [], set(), {}
    for original in source:
        if original.type != 'MESH' or not original.get('south_r2'):
            continue
        frame = original.matrix_basis.copy()
        frame.translation -= origin
        data = original.data
        if data not in bounds:
            coord=[v.co for v in data.vertices]
            limits_local = [(min(v[i] for v in coord),max(v[i] for v in coord)) for i in range(3)]
            bounds[data] = [Vector((x,y,z)) for x in limits_local[0] for y in limits_local[1] for z in limits_local[2]]
        corners = [frame@p for p in bounds[data]]
        if max(p.x for p in corners) <= X_MIN or min(p.y for p in corners) >= Y_MAX or max(p.z for p in corners) <= Z_MIN:
            continue
        band = band_for(original)
        if not band:
            skipped.add(original['part_id'] + ' / ' + original.name.split(' · ')[0])
            continue
        frame.translation -= SHIFT
        bm=bmesh.new()
        try:
            bm.from_mesh(data)
            bm.transform(frame)
            if not all(cut_to_block(bm,n,p) for n,p in limits):
                continue
            mesh=bpy.data.meshes.new(original.name + ' · 剖切')
            bm.to_mesh(mesh)
        finally:
            bm.free()
        mesh.materials.append(mats[band])
        ob=bpy.data.objects.new(original.name,mesh)
        studio.collection.objects.link(ob)
        ob['band']=band
        ob['part_id']=original['part_id']
        ob['source_name']=original.name
        objects.append(ob)
    return objects, sorted(skipped)

def camera_fit(objects, direction, width, height, margin):
    focused = [o for o in objects if not o.hide_render]
    if not focused:
        raise ValueError('Camera has no visible geometry')
    rd = Vector(direction).normalized()
    rotation = (-rd).to_track_quat('-Z','Y')
    axes = (rotation @ Vector((1,0,0)), rotation @ Vector((0,1,0)), rd)
    corners = [o.location + Vector(co) for o in focused for co in o.bound_box]
    extremes = [(min(v.dot(a) for v in corners),max(v.dot(a) for v in corners)) for a in axes]
    target=sum((axis*(lo+hi)*.5 for axis,(lo,hi) in zip(axes,extremes)),Vector())
    camera.location=target+rd*36
    camera.rotation_euler=rotation.to_euler()
    aspect=width/height
    span_x,span_y=[hi-lo for lo,hi in extremes[:2]]
    camera.data.ortho_scale=margin*max(span_x*max(1,1/aspect),span_y*max(1,aspect))

def render(name, wh, direction, include, exploded=False):
    for ob in objects:
        ob.location.z = LIFT[ob['band']] if exploded else 0.
        ob.hide_render=not include(ob)
    w,h=wh
    if args.draft:
        w,h=w//2,h//2
    studio.render.resolution_x=w
    studio.render.resolution_y=h
    bpy.context.view_layer.update()
    camera_fit(objects,direction,w,h,1.08)
    bpy.context.view_layer.update()
    studio.render.filepath=str(args.work/(name+'.png'))
    bpy.ops.render.render(write_still=True,scene=studio.name)
    targets={}
    if exploded:
        for band in BANDS:
            select=[o for o in objects if o['band']==band]
            # Sample projected face centers on real pieces, near the visible
            # outer edge of each layer, so that leaders fall on real geometry.
            pts=[]
            for ob in select:
                for face in list(ob.data.polygons)[::max(1,len(ob.data.polygons)//15)]:
                    q=world_to_camera_view(studio,camera,ob.location+face.center)
                    pts.append((round(q.x*w,2),round((1-q.y)*h,2)))
            mean_y=sorted(p[1] for p in pts)[len(pts)//2]
            near=[p for p in pts if abs(p[1]-mean_y)<h*.045]
            targets[band]=max(near or pts,key=lambda p:p[0])
    return targets

bpy.ops.wm.read_factory_settings(use_empty=True)
studio=bpy.context.scene
studio.name='营造剖释'
studio.world=bpy.data.worlds.new('中性工作室')
studio.world.use_nodes=True
bg=studio.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.76,.80,.86,1)
bg.inputs['Strength'].default_value=.33
studio.render.engine='CYCLES'
studio.cycles.samples=14 if args.draft else 36
studio.cycles.use_denoising=False
studio.cycles.max_bounces=4
studio.cycles.diffuse_bounces=2
studio.render.film_transparent=True
studio.render.image_settings.file_format='PNG'
studio.render.image_settings.color_mode='RGBA'
studio.render.resolution_percentage=100
studio.view_settings.view_transform='AgX'
studio.view_settings.look='AgX - Medium High Contrast'
mats={}
for band,v in zip(BANDS,(.60,.66,.70,.72,.73,.66)):
    mat=bpy.data.materials.new('工作白模 · '+band)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(v,v*.98,v*.935,1)
    shader.inputs['Roughness'].default_value=.80
    mats[band]=mat
for name,location,power,size in [('侧窗',(-5,-5,9),1600,6.),('轮廓光',(4,4,7),1000,5.)]:
    light=bpy.data.lights.new(name,'AREA');light.energy=power;light.shape='DISK';light.size=size
    obj=bpy.data.objects.new(name,light);studio.collection.objects.link(obj)
    obj.location=location;obj.rotation_euler=(-Vector(location)).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('正交剖面');cam.type='ORTHO';cam.clip_end=100
camera=bpy.data.objects.new('构件摄影机',cam);studio.collection.objects.link(camera);studio.camera=camera
objects,ignored=select_parts()
counts=Counter(o['band'] for o in objects)
print('Partial by layer',counts,'ignored',ignored,flush=True)
if min(counts[b] for b in BANDS) <= 0:
    raise ValueError('Missing layer of new wing: '+str(counts))
render('wing-built',(1150,680),(2.7,-12,4.8),lambda o:True)
render('wing-frame',(865,590),(7.7,-12.5,8.7),lambda o:o['band'] in ('foot','primary','rafters'))
crest=[o for o in objects if o['band']=='crest']
# A single specimen at the visible ridge end, located furthest to the southeast.
def terminal_rank(o):
    cx=sum(v.co.x for v in o.data.vertices)/len(o.data.vertices)
    cy=sum(v.co.y for v in o.data.vertices)/len(o.data.vertices)
    return (('戗首' in o.name or '角吻' in o.name or '翘首' in o.name or '脊尖' in o.name),cx-cy)
terminal=max(crest,key=terminal_rank)
render('wing-terminal',(610,430),(-6.3,-7.8,2.7),lambda o:o==terminal)
points=render('wing-stacked',(1040,1460),(8.,-12.,4.1),lambda o:True,True)
report=dict(members=len(objects),bands=dict(counts),part_types=len(set(o['part_id'] for o in objects)),
            terminal=terminal['source_name'],targets=points,ignored=ignored,
            clip_local_m=dict(x_min=X_MIN,y_max=Y_MAX,z_min=Z_MIN),
            visible_source_objects=[o['source_name'] for o in objects])
(args.work/'wing-data.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print('WING COMPLETE',report['bands'],report['terminal'],flush=True)
