"""Render the saved R3 orthographic gameplay cameras and actor without retiming them.

Examples:
  blender -b game.blend -t 3 -P film.py -- --cache /tmp/game-film --samples 2 --guides
  python film.py develop --cache /tmp/game-film --oidn /path/to/oidnDenoise --workers 2
  python film.py encode --cache /tmp/game-film --output out/fork-gameplay.mp4

Each independent render worker may take a disjoint inclusive frame range and use the
same cache. Workbench renders need no external denoiser. Cycles renders can use the
Open Image Denoise command-line program and a second Python with Pillow and NumPy.
"""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor

DEFAULT_OUT = Path(__file__).resolve().parent/'out'/'fork-gameplay.mp4'


def atomic_json(path,data):
    tmp=path.with_name(path.name+'.'+str(os.getpid())+'.part')
    tmp.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
    tmp.replace(path)


def args_render():
    p=argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,required=True)
    p.add_argument('--expect-sha')
    p.add_argument('--frames',type=int,nargs=2,metavar=('FIRST','LAST'))
    p.add_argument('--also',type=int,nargs=2,action='append',default=[],metavar=('FIRST','LAST'),
                   help='Render another disjoint frame block in the same Blender process.')
    p.add_argument('--scout',type=int,nargs='+',help='Render just these authored frames.')
    p.add_argument('--style',choices=('cycles','workbench'),default='cycles')
    p.add_argument('--samples',type=int,default=2)
    p.add_argument('--width',type=int,default=960)
    p.add_argument('--cores',type=int,default=3)
    p.add_argument('--guides',action='store_true',help='Save linear diffuse albedo and normal guides for OIDN.')
    return p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])


def validate_projection(scene, actor, frames):
    # Read the actual evaluated camera/actor, including animation and marker cuts.
    # The action and view transform are never substituted by a second camera rig.
    import bpy
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Vector
    positions=[];first_rotation=None
    for f in frames:
        scene.frame_set(f)
        graph=bpy.context.evaluated_depsgraph_get()
        saved=scene.camera
        if saved is None or not saved.get('game_camera'):
            raise ValueError(f'Frame {f} is not bound to the saved gameplay camera.')
        cam=saved.evaluated_get(graph)
        if cam.data.type!='ORTHO':
            raise ValueError(f'Perspective camera at frame {f}.')
        q=cam.matrix_world.to_quaternion()
        forward=q@Vector((0.,0.,-1.))
        if not -.98<forward.z<-.12:
            raise ValueError(f'Non-oblique gameplay camera at frame {f}.')
        if first_rotation is None:first_rotation=q.copy()
        if abs(first_rotation.dot(q))<math.cos(math.radians(.20)/2):
            raise ValueError(f'Gameplay camera rotates at frame {f}.')
        foot=actor.evaluated_get(graph).matrix_world.translation.copy()
        mid=world_to_camera_view(scene,cam,foot+Vector((0.,0.,.86)))
        top=world_to_camera_view(scene,cam,foot+Vector((0.,0.,1.68)))
        base=world_to_camera_view(scene,cam,foot)
        if not (0<=mid.x<=1 and 0<=mid.y<=1 and mid.z>0):
            raise ValueError(f'Actor outside gameplay camera at frame {f}.')
        positions.append({'frame':f,'camera':saved.name,
            'root_xyz_m':[round(n,4) for n in foot],
            'screen_xy':[round(mid.x,5),round(mid.y,5)],
            'standing_height_px':round(abs(top.y-base.y)*scene.render.resolution_y,1)})
    return positions


def static_workbench_batches(scene):
    """Batch only genuinely static geometry in the unsaved Workbench process."""
    import bpy
    def dynamic(obj):
        ancestor=obj
        while ancestor:
            if ancestor.animation_data or ancestor.constraints or ancestor.get('game_actor_root'):
                return True
            ancestor=ancestor.parent
        data=obj.data
        return bool(data.animation_data or data.shape_keys or obj.modifiers)
    safe=[ob for ob in scene.objects if ob.type=='MESH' and ob.get('south_r2')
          and not ob.hide_render and not ob.hide_viewport and not dynamic(ob)]
    if not safe:return
    merged=bpy.data.objects.new('静态檐构渲染缓存',bpy.data.meshes.new('静态檐构渲染缓存'))
    scene.collection.objects.link(merged)
    with bpy.context.temp_override(active_object=merged,object=merged,selected_objects=[merged]+safe,
                                   selected_editable_objects=[merged]+safe):
        bpy.ops.object.join()
    bpy.context.view_layer.update()


def setup_guides(scene,folder):
    """Store per-pixel material/geometry guides as lossless, untonemapped RGB."""
    scene.view_layers[0].cycles.denoising_store_passes=True
    scene.use_nodes=True
    tree=scene.node_tree
    source=next((n for n in tree.nodes if n.type=='R_LAYERS'),None)
    if source is None:source=tree.nodes.new('CompositorNodeRLayers')
    out=tree.nodes.new('CompositorNodeOutputFile')
    out.base_path=str(folder/'guides')
    out.format.file_format='PNG';out.format.color_mode='RGB';out.format.color_depth='8'
    out.format.color_management='OVERRIDE'
    out.format.view_settings.view_transform='Raw'
    out.format.view_settings.look='None'
    out.format.compression=8
    out.file_slots[0].path='albedo-'
    out.file_slots.new('normal-')
    tree.links.new(source.outputs['Denoising Albedo'],out.inputs[0])
    # PNG represents normals in [0,1]. Decode them back to [-1,1] before OIDN.
    mul=tree.nodes.new('CompositorNodeMixRGB');mul.blend_type='MULTIPLY'
    mul.inputs[0].default_value=1.;mul.inputs[2].default_value=(.5,.5,.5,1)
    add=tree.nodes.new('CompositorNodeMixRGB');add.blend_type='ADD'
    add.inputs[0].default_value=1.;add.inputs[2].default_value=(.5,.5,.5,1)
    tree.links.new(source.outputs['Denoising Normal'],mul.inputs[1])
    tree.links.new(mul.outputs[0],add.inputs[1])
    tree.links.new(add.outputs[0],out.inputs[1])


def render():
    import bpy
    o=args_render();cache=o.cache.resolve();cache.mkdir(parents=True,exist_ok=True)
    raw=cache/'raw';raw.mkdir(exist_ok=True)
    s=bpy.context.scene
    actual_hash=hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
    if o.expect_sha and actual_hash!=o.expect_sha:
        raise ValueError('Loaded a different scene revision than the requested SHA-256.')
    roots=[a for a in s.objects if a.get('game_actor_root')]
    if len(roots)!=1:raise ValueError(f'Expected one saved player root; found {len(roots)}.')
    if s.render.fps/s.render.fps_base!=15.:raise ValueError('Expected the authored 15 fps timeline.')
    start,end=s.frame_start,s.frame_end
    beg,fin=o.frames or (start,end)
    spans=[(beg,fin)]+[tuple(span) for span in o.also]
    if any(not start<=a<=b<=end for a,b in spans):raise ValueError('Invalid authored frame range.')
    if any(a<=prior_end for (_,prior_end),(a,_) in zip(spans,spans[1:])):
        raise ValueError('Additional frame blocks must be ordered and disjoint.')
    checked=sorted(set(o.scout or [f for a,b in spans for f in
        [a,b]+list(range(a,b+1,10))+[m.frame for m in s.timeline_markers if a<=m.frame<=b]]))
    s.render.resolution_x=o.width;s.render.resolution_y=round(o.width*9/16)
    s.render.resolution_percentage=100
    log=validate_projection(s,roots[0],checked)
    markers=[dict(frame=m.frame,name=m.name) for m in sorted(s.timeline_markers,key=lambda m:m.frame)
             if start<=m.frame<=end]
    filetype='PNG' if o.style=='cycles' else 'JPEG'
    meta={'sha256':actual_hash,'first':start,'last':end,'fps':15,'width':o.width,
          'height':s.render.resolution_y,'style':o.style,'samples':o.samples if o.style=='cycles' else 0,
          'guides':bool(o.guides and o.style=='cycles'),'extension':'png' if filetype=='PNG' else 'jpg',
          'markers':markers,'player':roots[0].name}
    path=cache/'timeline.json'
    if path.exists() and json.loads(path.read_text('utf-8'))!=meta:
        raise ValueError('Cache belongs to a different scene or render setting.')
    atomic_json(path,meta);atomic_json(cache/f'projection-{beg}-{fin}.json',log)
    print('FILM VALID',actual_hash,beg,fin,[(a['frame'],a['name']) for a in markers],flush=True)
    s.render.threads_mode='FIXED';s.render.threads=o.cores
    s.render.use_persistent_data=True;s.render.film_transparent=False
    if o.style=='cycles':
        s.render.engine='CYCLES';s.cycles.samples=o.samples
        s.cycles.use_denoising=False;s.cycles.use_adaptive_sampling=False
        s.cycles.max_bounces=3;s.cycles.diffuse_bounces=1;s.cycles.glossy_bounces=1
        s.cycles.transmission_bounces=2;s.cycles.transparent_max_bounces=3
        if o.guides:setup_guides(s,cache)
    else:
        static_workbench_batches(s)
        s.render.engine='BLENDER_WORKBENCH'
        s.view_settings.view_transform='Standard';s.view_settings.look='None'
        s.display.render_aa='FXAA';sh=s.display.shading
        sh.light='STUDIO';sh.studio_light='paint.sl';sh.color_type='MATERIAL'
        sh.show_shadows=True;sh.shadow_intensity=.24
        sh.show_cavity=True;sh.cavity_type='WORLD';sh.cavity_valley_factor=.66;sh.cavity_ridge_factor=.58
        sh.show_specular_highlight=True;sh.background_type='WORLD';s.world.color=(.53,.64,.66)
    s.render.image_settings.file_format=filetype;s.render.image_settings.color_mode='RGB'
    s.render.image_settings.color_depth='8';s.render.image_settings.compression=8
    s.render.image_settings.quality=95;s.render.use_overwrite=False;s.render.use_placeholder=False
    if o.scout:
        for f in o.scout:
            s.frame_set(f);s.render.filepath=str(raw/f'frame-{f:04}.{meta["extension"]}')
            bpy.ops.render.render(write_still=True,scene=s.name)
    else:
        s.render.filepath=str(raw/'frame-')
        for a,b in spans:
            s.frame_start=a;s.frame_end=b
            bpy.ops.render.render(animation=True,scene=s.name)


def pfm_write(path,image):
    import numpy as np
    height,width=image.shape[:2]
    with path.open('wb') as stream:
        stream.write(f'PF\n{width} {height}\n-1.0\n'.encode())
        np.flipud(image).astype('<f4').tofile(stream)


def pfm_read(path):
    import numpy as np
    with path.open('rb') as stream:
        if stream.readline().strip()!=b'PF':raise ValueError('Invalid denoised image.')
        w,h=map(int,stream.readline().split());scale=float(stream.readline())
        return np.flipud(np.fromfile(stream,'<f4' if scale<0 else '>f4').reshape(h,w,3))


def develop(o):
    import numpy as np
    from PIL import Image
    cache=o.cache.resolve()
    meta=json.loads((cache/'timeline.json').read_text('utf8'))
    if meta['style']!='cycles':return
    prepared=cache/'developed';prepared.mkdir(exist_ok=True)
    oidn=o.oidn or shutil.which('oidnDenoise')
    if not oidn:raise SystemExit('Set --oidn to the Open Image Denoise command-line executable.')
    first,last=o.frames or (meta['first'],meta['last'])
    def wait_image(p):
        while not p.is_file() and o.watch:time.sleep(.2)
        if not p.is_file():raise FileNotFoundError(p)
        for attempt in range(12):
            try:
                with Image.open(p) as im:return np.asarray(im.convert('RGB'),dtype=np.float32)/255.
            except OSError:
                if attempt==11:raise
                time.sleep(.2)
    def one(n):
        dest=prepared/f'frame-{n:04}.jpg'
        if dest.exists():return
        inp=wait_image(cache/'raw'/f'frame-{n:04}.png')
        with tempfile.TemporaryDirectory() as work:
            folder=Path(work);ip,op=folder/'input.pfm',folder/'out.pfm';pfm_write(ip,inp)
            cmd=[str(oidn),'--ldr',str(ip),'--srgb','--device','cpu','--threads',str(o.threads),'--maxmem','1500']
            if meta['guides']:
                a=wait_image(cache/'guides'/f'albedo-{n:04}.png')
                nrm=wait_image(cache/'guides'/f'normal-{n:04}.png')*2.-1.
                ap,npth=folder/'albedo.pfm',folder/'normal.pfm'
                pfm_write(ap,a);pfm_write(npth,nrm);cmd+=['--alb',str(ap),'--nrm',str(npth)]
            subprocess.run(cmd+['-o',str(op)],stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,check=True)
            linear=pfm_read(op)
            # A small source-grain blend keeps hair, hems and thin rail silhouettes legible.
            mix=np.clip(linear*.97+inp*.03,0,1)
            image=Image.fromarray((mix*255.+.5).astype('uint8'))
            tmp=dest.with_name(dest.stem+f'.{os.getpid()}.part.jpg')
            image.save(tmp,quality=95,subsampling=0);tmp.replace(dest)
        if n%15==0:print('DEVELOPED',n,flush=True)
    pending=set(range(first,last+1))
    def ready(n):
        if not (cache/'raw'/f'frame-{n:04}.png').is_file():
            return False
        if not meta['guides']:
            return True
        return all((cache/'guides'/f'{p}-{n:04}.png').is_file() for p in ('albedo','normal'))
    with ThreadPoolExecutor(max_workers=o.workers) as pool:
        while pending:
            # Rendering workers produce separate contiguous ranges. Consume any
            # finished frame immediately, even when earlier frame numbers are busy.
            batch=sorted(n for n in pending if not o.watch or ready(n))
            if batch:
                list(pool.map(one,batch))
                pending.difference_update(batch)
            else:
                time.sleep(.25)


def pick_font():
    cand=[Path('/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'),
          Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'/'msyh.ttc',
          Path('/System/Library/Fonts/PingFang.ttc')]
    if shutil.which('fc-match'):
        cand.append(Path(subprocess.check_output(['fc-match','-f','%{file}','Noto Serif CJK SC'],text=True)))
    found=next((p for p in cand if p.is_file()),None)
    if not found:raise FileNotFoundError('A CJK font is required for the two route captions.')
    return str(found).replace('\\','/').replace(':','\\:').replace("'","\\'")


def encode(o):
    cache=o.cache.resolve();meta=json.loads((cache/'timeline.json').read_text('utf8'))
    first,last=meta['first'],meta['last']
    folder=cache/('developed' if meta['style']=='cycles' else 'raw')
    for f in range(first,last+1):
        if not (folder/f'frame-{f:04}.jpg').is_file():raise FileNotFoundError(f'Missing finished frame {f}')
    if not first<=o.split<=last:raise ValueError('Invalid branch cut.')
    # A compact lower third leaves the player and the architectural silhouettes unobscured.
    filterchain=[];ft=pick_font();cut=o.split-first
    for mode,begin,end,label,wd,tint in [
        ('left',0,cut-1,'石坪左转　·　上阶入问衡堂',322,'0xd8a76a'),
        ('reset',cut,min(cut+21,last-first),'回到同一石坪　·　直行',290,'0x98cdb3'),
        ('east',cut+22,last-first,'石坪直行　·　过桥入修竹院',322,'0x98cdb3')]:
        if end<begin:continue
        condition=f"enable='between(n,{begin},{end})'"
        filterchain.append(f"drawbox=x=18:y=ih-58:w={wd}:h=39:color=0x162822@0.82:t=fill:{condition}")
        filterchain.append(f"drawbox=x=18:y=ih-52:w=3:h=27:color={tint}@.98:t=fill:{condition}")
        filterchain.append(f"drawtext=fontfile='{ft}':text='{label}':fontsize=21:fontcolor=0xf7f0dc:x=31:y=h-50:{condition}")
    filterchain+=['scale=in_range=pc:out_range=tv','format=yuv420p']
    target=o.output.resolve();target.parent.mkdir(exist_ok=True,parents=True)
    tmp=target.with_name(target.stem+'.encoding.mp4')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate',str(meta['fps']),
        '-start_number',str(first),'-i',str(folder/'frame-%04d.jpg'),'-frames:v',str(last-first+1),
        '-vf',','.join(filterchain),'-filter_threads','1','-c:v','libx264','-crf','17',
        '-preset','fast','-threads','3','-movflags','+faststart',str(tmp)],check=True)
    tmp.replace(target)


def command():
    if sys.argv[1:2] in (['develop'],['encode']):
        mode=sys.argv[1];p=argparse.ArgumentParser()
        p.add_argument('--cache',type=Path,required=True)
        if mode=='develop':
            p.add_argument('--oidn');p.add_argument('--threads',type=int,default=1)
            p.add_argument('--workers',type=int,default=1);p.add_argument('--watch',action='store_true')
            p.add_argument('--frames',type=int,nargs=2)
            develop(p.parse_args(sys.argv[2:]))
        else:
            p.add_argument('--output',type=Path,default=DEFAULT_OUT);p.add_argument('--split',type=int,default=111)
            encode(p.parse_args(sys.argv[2:]))
    else:render()


if __name__=='__main__':
    command()
