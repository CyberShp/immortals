"""Film three contiguous walking excerpts from the saved Blender model.

blender -b tingqing-cliff-r2.blend -t 3 -P walk_shot.py -- --output walk-to-hall.mp4
Pass --scout for a frame sheet render only. No changes are saved to the input blend.
"""
import argparse
import hashlib
import json
import math
import os
import shutil
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def cli():
    p=argparse.ArgumentParser()
    p.add_argument('--output',type=Path,default=Path(__file__).resolve().parent/'out'/'walk-to-hall.mp4')
    p.add_argument('--cache',type=Path)
    p.add_argument('--scout',action='store_true')
    p.add_argument('--engine',choices=['workbench','eevee'],default='workbench')
    p.add_argument('--width',type=int,default=960)
    p.add_argument('--cores',type=int,default=3)
    p.add_argument('--frames',type=int,nargs=2,metavar=('FIRST','LAST'),
                   help='Render just a frame range for a background worker; skip encoding.')
    return p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])


def ease(t):
    q=max(0.,min(1.,t))
    return q*q*(3.-2.*q)


def between(a,b,t):
    return a*(1.-t)+b*t


def route_floor(scene):
    vertices=[];polygons=[]
    deps=bpy.context.evaluated_depsgraph_get()
    for obj in scene.objects:
        if obj.type!='MESH' or obj.hide_render or not obj.get('walk_surface'):
            continue
        ev=obj.evaluated_get(deps); data=ev.to_mesh()
        off=len(vertices)
        vertices.extend(ev.matrix_world@v.co for v in data.vertices)
        polygons.extend(tuple(off+i for i in f.vertices) for f in data.polygons)
        ev.to_mesh_clear()
    if not polygons:
        raise ValueError('The scene is missing its walkable surfaces.')
    return BVHTree.FromPolygons(vertices,polygons)


def walking_poses(scene,support):
    # These ranges are in the stored 24 fps A-walk animation. They refer to the
    # landing, upper bend and forecourt, respectively. At every output frame we
    # use the original horizontal trajectory and re-sample the real tread mesh.
    markers = {m.name:m.frame for m in scene.timeline_markers}
    fork = scene['frame_fork_left']
    end = next(f for n,f in markers.items() if n.startswith('A') and '进入' in n)
    if end-fork<100:
        raise ValueError('Expected the authored fork-to-council trajectory.')
    settings=[('fork',fork-30,fork+52,54),('stair',end-256,end-174,34),
              ('eaves',end-101,end-47,62)]
    walker=next(o for o in scene.objects if o.get('view_id')=='walk-left')
    view_forward=Vector((0,0,-1));records=[]
    for shot,first,last,num in settings:
        for i in range(num):
            t=i/(num-1)
            # Decelerate the final camera move to a standstill while the gaze rises.
            travel=1-(1-t)**1.72 if shot=='eaves' else t
            source=between(first,last,travel)
            st=int(source)
            scene.frame_set(st,subframe=source-st)
            ref=walker.matrix_world.translation.copy()
            direction=walker.matrix_world.to_quaternion()@view_forward
            impact=support.ray_cast((ref.x,ref.y,ref.z+.1),(0,0,-1),4.)
            foot,normal=impact[:2]
            while foot is not None and normal.z<.5:
                foot,normal,_,_=support.ray_cast((ref.x,ref.y,foot.z-.0003),(0,0,-1),2.2)
            if foot is None or abs(ref.z-foot.z-1.6)>.40:
                raise RuntimeError(f'No valid tread at original frame {source:.2f}.')
            eye=Vector((ref.x,ref.y,foot.z+1.60))
            if shot=='fork':
                # Initially see the deck itself, then turn to follow the rising left arm.
                bridge=Vector((44.,-4.8,eye.z+.42))-eye
                path=Vector((direction.x,direction.y,max(.035,direction.z+.035)))
                gaze=bridge.normalized().slerp(path.normalized(),ease((t-.18)/.64))
                lens=22.
            elif shot=='stair':
                gaze=Vector((10.0,25.0,18.36))-eye
                lens=24.
            else:
                # Look first at the true portal, then at the right inner column's
                # bracket cluster and the underside of its rising eave.
                target=Vector((9.47,24.76,17.45)).lerp(
                    Vector((12.10,24.83,19.67)),ease((t-.24)/.73))
                gaze=target-eye
                lens=between(24.,25.4,ease(t))
            q=gaze.to_track_quat('-Z','Y')
            records.append(dict(shot=shot,source=round(source,4),eye=list(eye),
                                foot=foot.z,q=list(q),lens=lens))
    return records


def check_clearance(scene,poses):
    # The complete scene is checked, including non-tagged figures and architecture.
    deps=bpy.context.evaluated_depsgraph_get()
    dirs=[(math.cos(i*math.tau/8),math.sin(i*math.tau/8),0.) for i in range(8)]
    for rec in poses:
        x,y,z=rec['eye'];floor=rec['foot']
        for h in (.88,1.55):
            for direction in dirs:
                hit=scene.ray_cast(deps,(x,y,floor+h),direction,distance=.24)
                if hit[0]:
                    raise RuntimeError(f"Walk body obstructed at {rec['source']} by {hit[4].name}")
        ceiling=scene.ray_cast(deps,(x,y,floor+.35),(0,0,1),distance=1.43)
        if ceiling[0]:
            raise RuntimeError(f"Low overhead clearance at {rec['source']}: {ceiling[4].name}")


def batch_static_front(scene):
    # Workbench only uses the assigned surface materials here. Batch static
    # R2 instances in this unsaved render process so software OpenGL handles
    # the same transformed faces in fewer draw calls. All original meshes
    # and the editable library remain untouched in the saved project.
    objs=[o for o in scene.objects if o.type=='MESH' and o.get('south_r2')
          and not o.hide_render and not o.modifiers]
    if not objs:
        return
    target=bpy.data.objects.new('南檐临时渲染网格',bpy.data.meshes.new('南檐渲染实例'))
    scene.collection.objects.link(target)
    with bpy.context.temp_override(active_object=target,object=target,
            selected_objects=[target]+objs,selected_editable_objects=[target]+objs):
        bpy.ops.object.join()
    bpy.context.view_layer.update()


def light_settings(scene,args):
    scene.view_settings.view_transform='Standard'
    scene.view_settings.look='None'
    if args.engine=='eevee':
        scene.render.engine='BLENDER_EEVEE_NEXT'
        scene.eevee.taa_render_samples=3
        scene.view_settings.view_transform='AgX'
        scene.view_settings.look='AgX - Medium High Contrast'
    else:
        scene.render.engine='BLENDER_WORKBENCH'
        sh=scene.display.shading;sh.light='STUDIO';sh.studio_light='paint.sl'
        sh.color_type='MATERIAL';sh.show_shadows=True;sh.shadow_intensity=.25
        sh.show_cavity=True;sh.cavity_type='WORLD';sh.cavity_ridge_factor=.58;sh.cavity_valley_factor=.66
        sh.show_specular_highlight=True;sh.background_type='WORLD'
        scene.world.color=(.53,.64,.66);scene.display.render_aa='FXAA'
    scene.render.film_transparent=False
    scene.render.resolution_x=args.width;scene.render.resolution_y=round(args.width*9/16)
    scene.render.resolution_percentage=100;scene.render.threads_mode='FIXED'
    scene.render.threads=args.cores;scene.render.use_persistent_data=True
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.quality=94


def add_camera(scene,poses):
    for marker in scene.timeline_markers:
        marker.camera=None
    data=bpy.data.cameras.new('路网实走纪实');ob=bpy.data.objects.new(data.name,data)
    scene.collection.objects.link(ob);ob.rotation_mode='QUATERNION'
    data.clip_start=.12;data.clip_end=200.;data.sensor_width=36
    for i,p in enumerate(poses,1):
        ob.location=p['eye'];ob.rotation_quaternion=p['q'];data.lens=p['lens']
        ob.keyframe_insert(data_path='location',frame=i)
        ob.keyframe_insert(data_path='rotation_quaternion',frame=i)
        data.keyframe_insert(data_path='lens',frame=i)
    scene.camera=ob;scene.frame_start=1;scene.frame_end=len(poses);scene.render.fps=15


def render_frames(scene,poses,folder,scout):
    prefix=folder/'walk'
    scene.render.filepath=str(prefix)
    if scout:
        for i in [1,18,35,54,55,73,88,89,105,125,150]:
            scene.frame_set(i);scene.render.filepath=str(folder/f'scout-{i:03d}.jpg')
            bpy.ops.render.render(write_still=True,scene=scene.name)
        return
    scene.render.use_overwrite=False;scene.render.use_placeholder=False
    bpy.ops.render.render(animation=True,scene=scene.name)


def encode(folder,out,poses):
    labels=[('fork','桥西石坪 · 左转入阶'),('stair','弯阶上段 · 登台望堂'),('eaves','堂前南阶 · 抬头看檐下')]
    filterchain=['scale=960:540:flags=lanczos']
    fonts=[Path('/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'),
           Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'/'msyh.ttc',
           Path('/System/Library/Fonts/PingFang.ttc')]
    if shutil.which('fc-match'):
        matched=subprocess.check_output(['fc-match','-f','%{file}','Noto Serif CJK SC'],text=True)
        fonts.append(Path(matched.strip()))
    font=next((p for p in fonts if p.is_file()),None)
    if font is None:
        raise FileNotFoundError('A CJK font is required to encode the walking captions.')
    font=str(font.resolve()).replace(chr(92),'/').replace(':',chr(92)+':').replace("'",chr(92)+"'")
    for i,(tag,label) in enumerate(labels):
        rows=[j for j,p in enumerate(poses) if p['shot']==tag]
        condition=f"enable='between(n,{rows[0]},{rows[-1]})'"
        width=[247,249,285][i]
        filterchain.append(f"drawbox=x=20:y=473:w={width}:h=46:color=0x172c2c@0.86:t=fill:{condition}")
        filterchain.append(f"drawbox=x=20:y=479:w=3:h=34:color=0xd1b082@0.96:t=fill:{condition}")
        filterchain.append(f"drawtext=fontfile='{font}':text='{label}':fontcolor=0xf6f0df:fontsize=23:x=35:y=481:{condition}")
    filterchain.append('format=yuv420p')
    out.parent.mkdir(exist_ok=True,parents=True)
    tmp=out.with_name(out.stem+'-encoding'+out.suffix)
    subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate','15','-start_number','1','-i',
        str(folder/'walk%04d.jpg'),'-vf',','.join(filterchain),'-filter_threads','1','-frames:v',str(len(poses)),
        '-c:v','libx264','-preset','fast','-crf','17','-threads','2','-movflags','+faststart',str(tmp)],check=True)
    tmp.replace(out)


def main():
    args=cli();out=args.output.resolve()
    scene=next(s for s in bpy.data.scenes if '问衡山庭' in s.name)
    bpy.context.window.scene=scene
    poses=walking_poses(scene,route_floor(scene))
    check_clearance(scene,poses)
    if args.engine=='workbench':
        batch_static_front(scene)
    light_settings(scene,args)
    add_camera(scene,poses)
    owner=tempfile.TemporaryDirectory() if args.cache is None else None
    folder=Path(owner.name if owner else args.cache).resolve();folder.mkdir(parents=True,exist_ok=True)
    source_hash=hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
    manifest={'source_sha256':source_hash,'engine':args.engine,'width':args.width,'fps':15,'camera_frames':poses}
    check=folder/'frames.json'
    if check.is_file() and json.loads(check.read_text())!=manifest:
        raise RuntimeError('This cache was created from a different scene or camera edit.')
    check.write_text(json.dumps(manifest,ensure_ascii=False),encoding='utf8')
    print('WALK VALID',len(poses),source_hash,flush=True)
    if args.frames:
        first,last=args.frames
        if not 1<=first<=last<=len(poses):
            raise ValueError('Frame range falls outside the walking clip.')
        scene.frame_start=first;scene.frame_end=last
    render_frames(scene,poses,folder,args.scout)
    if not args.scout and not args.frames:
        encode(folder,out,poses)

if __name__=='__main__':
    main()
