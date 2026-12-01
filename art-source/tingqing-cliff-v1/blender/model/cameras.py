"""Real camera views, source-aligned route projections and a playable walking sequence."""
import bisect
import json
import math
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from route_geometry import nearest_height

cam_col=group("镜头 · 总览与步行 | Cameras")
vpoints={}
def camera(tag, title, position, target, lens=35, ortho=None):
    data=bpy.data.cameras.new(title)
    obj=bpy.data.objects.new(title,data); cam_col.objects.link(obj)
    obj.location=position; obj.rotation_euler=(Vector(target)-Vector(position)).to_track_quat('-Z','Y').to_euler()
    data.lens=lens;data.clip_start=.04;data.clip_end=1300;data.display_size=.45
    if ortho:data.type='ORTHO';data.ortho_scale=ortho
    obj["view_id"]=tag
    vpoints[tag]=obj
    return obj

hero=camera("overview","总览 · 听磬崖",(27,-182,111),(16,-6,9),lens=36)
camera("heart","庭心 · 枫庭与堂崖",(36,-68,46),(20,9.9,11.2),lens=35)
camera("heart_alt","庭心 · 山门上望",(-19,-55,32),(17,9,12.5),lens=30)
top=camera("top","正投影 · 北上路网",(25,-2,188),(25,-2,0),ortho=137)
top.rotation_euler=(0,0,0)
camera("fork","入竹桥头 · 同坪分途",(18.5,-8.0,16.2),(34.6,.8,8.3),lens=23)
camera("junction","桥头 · 行人视线",(22.8,-3.72,9.71),(34.5,-1.0,9.85),lens=20)
camera("climb","问衡南阶 · 沿弯阶入堂",(16.25,16.00,15.35),(9.35,27.5,18.2),lens=22)
camera("bridge","入竹桥 · 望修竹院",(31,-3.7,9.72),(64,-9.3,10.5),lens=29)
camera("gate","玉磬山门 · 初见",(-6.6,-77.8,2.2),(-3.0,-54.0,4.6),lens=25)
camera("maple","丹枫前庭 · 仰见问衡",(-7.1,-13.13,10.0),(6.0,-1.6,14.1),lens=20)
camera("interior","问衡堂 · 九席",(9.35,25.36,16.61),(9.35,31.4,16.28),lens=19)

all_paths={p['id']:p for p in WORLD['paths']}
guest=WORLD['councilApproaches']['guest']['pathIds']
split=guest.index(WORLD['eastFork']['arms']['north']['edge'])
approach=guest[:split]; north=guest[split:]; east=WORLD['eastFork']['voyages']['east']['pathIds']

def track_points(ids):
    pts=[]
    for pid in ids:
        path=all_paths[pid]
        uv=path['points']
        if pts and tuple(uv[-1])==pts[-1][:2]:uv=list(reversed(uv))
        for u,v in uv:
            z=nearest_height(path,u,v,stepped=False)[1]
            if not pts or (u,v)!=pts[-1][:2]:pts.append((u,v,z))
    return pts

a_path=track_points(approach)
n_path=track_points(north)
e_path=track_points(east)
def animate_walk(ident, name, pts, frame0):
    xyz=[Vector((*xy(u,v),z+1.62)) for u,v,z in pts]
    lengths=[0.]
    for a,b in zip(xyz,xyz[1:]):lengths.append(lengths[-1]+(b-a).length)
    def at(dist):
        dist=min(max(0.,dist),lengths[-1]);i=min(len(xyz)-2,max(0,bisect.bisect_right(lengths,dist)-1))
        return xyz[i].lerp(xyz[i+1],(dist-lengths[i])/(lengths[i+1]-lengths[i]))
    obj=camera(ident,name,xyz[0],xyz[1],lens=24)
    obj.rotation_mode='QUATERNION'
    # 2.05 m/s and 24 fps. Centre the head over each footstep without a stair-height bob.
    n=math.ceil(lengths[-1]/.36)
    last_rot=None
    for j in range(n+1):
        dist=lengths[-1]*j/n
        p=at(dist)
        delta=at(dist+1.85)-at(dist-.8)
        delta.z=delta.z*.62 - .042*max(.01,math.hypot(delta.x,delta.y))
        rot=delta.to_track_quat('-Z','Y')
        if last_rot and last_rot.dot(rot)<0:rot.negate()
        last_rot=rot.copy()
        f=frame0+round(dist/2.05*24)
        obj.location=p;obj.rotation_quaternion=rot
        obj.keyframe_insert(data_path='location',frame=f,group="步行 · 位置")
        obj.keyframe_insert(data_path='rotation_quaternion',frame=f,group="步行 · 朝向")
    for fc in obj.animation_data.action.fcurves:
        for key in fc.keyframe_points:key.interpolation='LINEAR'
    return obj, f

def mark(f,label,cam=None):
    m=scene.timeline_markers.new(label,frame=f)
    if cam:m.camera=cam

def frame_at_path(points, index, start):
    run=[Vector((*xy(u,v),z)) for u,v,z in points]
    return start+round(sum((b-a).length for a,b in zip(run[:index],run[1:index+1]))/2.05*24)

walk1=[(1950,2907,.045)]+a_path+n_path[1:]+[(2235,1007,15.02)]
c1,end1=animate_walk("walk-left","步行 A · 山门经桥头左转入堂",walk1,33)
walk2=e_path
c2,end2=animate_walk("walk-straight","步行 B · 从同一石坪直行入竹院",walk2,end1+42)
mark(1,"听磬崖 · 全景",hero);mark(33,"A · 玉磬山门出发",c1)
idx_fork=next(i for i,p in enumerate(walk1) if p[:2]==(2620,1588))
idx_maple=next(i for i,p in enumerate(walk1) if p[:2]==(1960,1772))
mark(frame_at_path(walk1,idx_maple,33),"A · 丹枫前庭")
mark(frame_at_path(walk1,idx_fork,33),"A · 同坪左转")
mark(end1,"A · 进入问衡堂")
mark(end1+42,"B · 同坪直行过桥",c2)
mark(end2,"B · 抵达修竹院")
scene.frame_end=end2+24
scene.render.fps=24
scene.frame_set(1)
scene.camera=hero
scene['frame_fork_left']=frame_at_path(walk1,idx_fork,33)
scene['frame_fork_straight']=end1+42

def write_projections(output):
    scene.render.resolution_x=1440;scene.render.resolution_y=1440
    bpy.context.view_layer.update()
    def pixel(u,v,z):
        p=world_to_camera_view(scene,top,Vector((*xy(u,v),z)))
        return [round(p.x*1440,2),round((1-p.y)*1440,2)]
    points={name:pixel(*pt) for name,pt in {
        "gate":(1950,2840,2),"maple":(2150,1620,9),"fork":(2620,1588,8.05),
        "council":(2235,950,20),"bamboo":(3420,1570,8),"north":(2140,545,24)}.items()}
    routes={name:[pixel(*p) for p in pts] for name,pts in [
        ('approach',a_path),('left',n_path+[(2235,1007,15.02)]),('straight',e_path)]}
    output.write_text(json.dumps({'top':{'size':[1440,1440],'points':points,'routes':routes}},ensure_ascii=False))
