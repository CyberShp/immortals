"""Author the two forks in the game's orthographic coordinate system."""
import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import actor
import cutaway

# src/render/architecture.ts uses glTF (X,Y,Z). In Blender (+X east,+Y north,+Z up)
# the orthographic ray toward the camera has this direction.
RAY = Vector((1.,-1.,.7610)).normalized()
WIDTH=22.
FPS=15
SECTIONS=[
    (1,48,'left','同坪左转 · 问衡堂',1245,1342),
    (49,76,'left','左支 · 登上弯阶',1455,1511),
    (77,110,'left','左支 · 推进入堂剖视',1656,1723),
    (111,152,'straight','同坪直行 · 修竹院',1765,1850),
    (153,184,'straight','直支 · 入竹桥上',1900,1960),
    (185,210,'straight','直支 · 抵达修竹院',2219,2269),
]

def floor_mesh(scene):
    verts=[]; faces=[]
    for ob in scene.objects:
        if ob.type!='MESH' or not ob.get('walk_surface') or ob.hide_render:
            continue
        start=len(verts); mesh=ob.data
        verts.extend(ob.matrix_world@v.co for v in mesh.vertices)
        faces.extend([start+i for i in poly.vertices] for poly in mesh.polygons)
    return BVHTree.FromPolygons(verts,faces)

def snap(floor,p):
    h,normal,_,_=floor.ray_cast((p.x,p.y,p.z+.08),(0,0,-1),4.)
    while h is not None and normal.z<.45:
        h,normal,_,_=floor.ray_cast((p.x,p.y,h.z-.0003),(0,0,-1),2.2)
    if h is None or abs(p.z-h.z-1.60)>.42:
        raise ValueError(f'Tread does not match at {p}, hit {h}, normal {normal}')
    return Vector((p.x,p.y,h.z))

def sample(scene, floor=None):
    floor=floor if floor is not None else floor_mesh(scene)
    tracks={}
    for kind in ('left','straight'):
        reference=next(o for o in scene.objects if o.get('view_id')=='walk-'+kind)
        cs={c.array_index:c for c in reference.animation_data.action.fcurves if c.data_path=='location'}
        tracks[kind]=lambda f,cs=cs:Vector(tuple(cs[i].evaluate(f) for i in range(3)))
    common=snap(floor,tracks['straight'](1765))
    frames=[]
    for a,b,kind,name,s0,s1 in SECTIONS:
        start_branch=a in (1,111)
        # Both alternatives start at the exact same stone medallion facing
        # the bridge; an in-place turn makes the left decision legible.
        hold=8 if start_branch else 0
        for f in range(a,b+1):
            u=max(0,(f-a-hold)/(b-a-hold))
            ref=s0+(s1-s0)*u
            p=common.copy() if start_branch and u==0 else snap(floor,tracks[kind](ref))
            tangent=tracks[kind](ref+.3)-tracks[kind](ref-.3)
            if tangent.xy.length<.00001: tangent=tracks[kind](ref)-tracks[kind](ref-2)
            yaw=math.atan2(-tangent.x,tangent.y)
            if start_branch and f<=a+hold:
                s=(f-a)/hold
                begin=-math.pi/2
                yaw=begin+math.atan2(math.sin(yaw-begin),math.cos(yaw-begin))*(s*s*(3-2*s))
            frames.append(dict(frame=f,loc=tuple(p),yaw=yaw,shot=name,branch=kind,cut=f==a))
    return frames

def interpolate_linear(objects):
    for ob in objects:
        anim=ob.animation_data
        if anim and anim.action:
            for c in anim.action.fcurves:
                if c.data_path.startswith('hide_'):
                    continue
                for key in c.keyframe_points:
                    key.interpolation='LINEAR'

def generate(input_path, output):
    bpy.ops.wm.open_mainfile(filepath=str(input_path.absolute()))
    scene=bpy.context.scene
    support=floor_mesh(scene)
    poses=sample(scene,support)
    query=actor.floor_sampler(support)
    for m in list(scene.timeline_markers):
        scene.timeline_markers.remove(m)
    for ob in list(scene.objects):
        if ob.type=='CAMERA':
            bpy.data.objects.remove(ob,do_unlink=True)
    scene.frame_start=1;scene.frame_end=210;scene.frame_set(1)
    scene.render.fps=FPS;scene.render.fps_base=1
    scene.render.resolution_x=1280;scene.render.resolution_y=720;scene.render.resolution_percentage=100
    scene.render.pixel_aspect_x=1.;scene.render.pixel_aspect_y=1.
    data=bpy.data.cameras.new('游戏 · 固定斜俯视');data.type='ORTHO';data.ortho_scale=WIDTH;data.clip_end=240;data.clip_start=.1;data.display_size=.6
    cam=bpy.data.objects.new('玩家视角 · 正交跟随',data)
    scene.collection.objects.link(cam);scene.camera=cam
    cam['game_camera']=True
    cam.rotation_euler=(-RAY).to_track_quat('-Z','Y').to_euler()
    root=actor.build(scene);root['game_actor_root']=True
    phase=0.;old=None;target=None;last_yaw=None
    alpha=1-math.exp(-1/FPS/.18)
    for row in poses:
        f=row['frame'];p=Vector(row['loc']);yaw=row['yaw']
        if row['cut']:
            scene.timeline_markers.new(row['shot'],frame=f)
            phase=0.;old=p;target=None;last_yaw=None
        if last_yaw is not None:
            yaw=last_yaw+math.atan2(math.sin(yaw-last_yaw),math.cos(yaw-last_yaw))
        root.location=p;root.rotation_euler=(0,0,yaw)
        root.keyframe_insert(data_path='location',frame=f);root.keyframe_insert(data_path='rotation_euler',frame=f)
        d=(p-old).xy.length;phase+=d*math.tau/actor.STRIDE_LENGTH
        actor.pose(root,f,phase,min(1.,d*FPS/1.4),floor_sampler=query)
        aim=p+Vector((0.,0.,.77))
        target=aim if target is None else target.lerp(aim,alpha)
        cam.location=target+RAY*48
        cam.keyframe_insert(data_path='location',frame=f)
        last_yaw=yaw;old=p
    interpolate_linear([cam,root,*root.children_recursive])
    # The southern window fill was calibrated for the enclosed perspective
    # interior. The cutaway now lets daylight reach this corner as well.
    for lamp in scene.objects:
        if lamp.type == 'LIGHT' and '南窗漫射' in lamp.name and '问衡堂' in lamp.name:
            if lamp.data.library:
                lamp.data = lamp.data.copy()
            lamp.data.energy = 190.
    scene.frame_set(1)
    cutaway.apply(scene,poses,RAY)
    scene['game_camera_azimuth_from_south_deg']=45.
    scene['game_camera_elevation_deg']=math.degrees(math.asin(RAY.z))
    scene['game_camera_follow_ms']=180
    scene['game_fork_left_frame']=1;scene['game_fork_straight_frame']=111
    scene['game_section_frames']=json.dumps([{k:r[k] for k in ('frame','shot','branch')} for r in poses if r['cut']],ensure_ascii=False)
    scene['preview_mode']='2.5D 正交 · 第三人称 · 听磬崖分路预览'
    # Replace inherited perspective walk workspaces and display the single
    # gameplay camera in every 3D area, including reopened secondary layouts.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                s=area.spaces.active
                s.camera=cam
                s.region_3d.view_perspective='CAMERA';s.region_3d.view_camera_zoom=0.
                s.overlay.show_overlays=False
                s.shading.type='SOLID';s.shading.color_type='MATERIAL';s.shading.show_shadows=True
                s.shading.light='STUDIO';s.shading.show_cavity=True
                s.shading.cavity_type='WORLD';s.shading.cavity_valley_factor=1.0
    # Old source properties refer to the long R1 route timeline.
    for label in ('frame_fork_left','frame_fork_straight'):
        if label in scene: del scene[label]
    scene.sync_mode='FRAME_DROP';scene.frame_set(1);bpy.context.view_layer.update()
    bpy.context.preferences.filepaths.save_version=0
    output.parent.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output.absolute()),compress=True)
    print('GAME FRAMES',len(poses),str(output),flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--input',type=Path,default=ROOT.parent/'r2/out/tingqing-cliff-r2-linked.blend')
    ap.add_argument('--output',type=Path,default=ROOT/'out/fork-gameplay.blend')
    o=ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    generate(o.input,o.output)
