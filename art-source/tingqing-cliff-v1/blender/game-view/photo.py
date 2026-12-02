"""Render an ortho gameplay still and a photographic board from the saved R3 animation.

Blender mode: blender -b scene.blend -P photo.py -- --hero N --stairs N --bridge N
              --fourth N --fourth-kind hall --player "rig root" [--expect-sha DIGEST]
Layout mode:  python photo.py --compose

Camera transforms, framing, action curves, collection visibility and materials come
directly from the loaded game scene. Only output settings are changed in memory.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
WORK = ROOT / 'work' / 'game-photos'
OUT = ROOT / 'out'
WORK.mkdir(parents=True,exist_ok=True)
OUT.mkdir(exist_ok=True)


def render():
    import bpy
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Vector

    ap=argparse.ArgumentParser()
    ap.add_argument('--hero',required=True,type=int)
    ap.add_argument('--stairs',required=True,type=int)
    ap.add_argument('--bridge',required=True,type=int)
    ap.add_argument('--fourth',type=int)
    ap.add_argument('--fourth-kind',choices=['hall','court'],default='hall')
    ap.add_argument('--player')
    ap.add_argument('--scene')
    ap.add_argument('--expect-sha')
    ap.add_argument('--draft',action='store_true')
    ap.add_argument('--only',nargs='*')
    args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    scene=bpy.data.scenes[args.scene] if args.scene else bpy.context.scene
    bpy.context.window.scene=scene
    if args.player:
        player=scene.objects[args.player]
    else:
        tagged=[ob for ob in scene.objects if ob.get('game_actor_root')]
        if len(tagged)!=1:raise ValueError(f'Expected one game_actor_root, got {len(tagged)}')
        player=tagged[0]
    crown=next(o for o in player.children_recursive if o.get('actor_anchor')=='crown')
    source_sha=hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
    if args.expect_sha and not source_sha.startswith(args.expect_sha):
        raise ValueError(f'Scene SHA mismatch: {source_sha}')

    scenes=[('fork',args.hero),('stairs',args.stairs),('bridge',args.bridge)]
    if args.fourth is not None:
        scenes.append((args.fourth_kind,args.fourth))
    if len({frame for _,frame in scenes})!=len(scenes):
        raise ValueError('Select a different animation frame for each route location.')
    prefix='draft' if args.draft else 'final'
    manifest=WORK/f'{prefix}-shots.json'
    aspect=(scene.render.resolution_x*scene.render.pixel_aspect_x/
            (scene.render.resolution_y*scene.render.pixel_aspect_y))
    scene.render.engine='CYCLES'
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='8'
    scene.render.film_transparent=False
    scene.render.use_persistent_data=True
    scene.cycles.use_denoising=False  # This Blender build lacks OIDN. The plate uses matched BM3D.
    scene.cycles.max_bounces=4
    scene.cycles.diffuse_bounces=2
    scene.cycles.use_adaptive_sampling=True
    scene.cycles.adaptive_threshold=.045
    scene.cycles.adaptive_min_samples=12 if not args.draft else 0
    scene.cycles.glossy_bounces=2
    logs={}
    if manifest.exists():
        old=json.loads(manifest.read_text('utf8'))
        if old.get('scene_hash')==source_sha:
            logs=old.get('frames',{})
    branch_reference={}
    for field in ('game_fork_left_frame','game_fork_straight_frame'):
        if field not in scene: continue
        f=int(scene[field]);scene.frame_set(f)
        bpy.context.view_layer.update()
        g=bpy.context.evaluated_depsgraph_get()
        branch_reference[field]={'frame':f,'foot':[float(v) for v in player.evaluated_get(g).matrix_world.translation]}
    if len(branch_reference)==2:
        feet=[v['foot'] for v in branch_reference.values()]
        if math.dist(*feet)>.015:raise ValueError('The two branches start at different stones.')
    shot_camera=None
    for tag,frame in scenes:
        if args.only and tag not in args.only:continue
        if not scene.frame_start<=frame<=scene.frame_end:
            raise ValueError(f'Frame {frame} outside {scene.frame_start}..{scene.frame_end}')
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        graph=bpy.context.evaluated_depsgraph_get()
        cam=scene.camera.evaluated_get(graph)
        if not scene.camera.get('game_camera') or cam.data.type!='ORTHO':
            raise ValueError(f'{tag}: expected saved ortho camera, got {cam.name!r} ({cam.data.type})')
        direction=cam.matrix_world.to_quaternion()@Vector((0,0,-1))
        if not -.98<direction.z<-.15:
            raise ValueError(f'{tag}: saved camera is not oblique to the map.')
        if shot_camera is not None and shot_camera!=cam.name:
            raise ValueError(f'Saved camera changed from {shot_camera} to {cam.name}')
        shot_camera=cam.name
        rx=(864 if args.draft else (1792 if tag=='fork' else 1344))
        # Sample on square pixels, keeping the original image's display aspect.
        ry=round(rx/aspect)
        scene.render.resolution_x,scene.render.resolution_y=rx,ry
        scene.render.pixel_aspect_x=scene.render.pixel_aspect_y=1.0
        scene.cycles.samples=7 if args.draft else (56 if tag=='fork' else 48)
        foot=player.evaluated_get(graph).matrix_world.translation.copy()
        def uv(p):
            v=world_to_camera_view(scene,cam,p)
            return [round(v.x,7),round(1-v.y,7)]
        projected={'foot':uv(foot),'head':uv(crown.evaluated_get(graph).matrix_world.translation)}
        if not all(.018<val<.982 for coord in projected.values() for val in coord):
            raise ValueError(f'{tag}: the player is outside the frame, {projected}')
        png=WORK/f'{prefix}-{tag}.png'
        log={
            'frame':frame,
            'camera':cam.name,
            'ortho_scale':float(cam.data.ortho_scale),
            'camera_world':[[round(val,6) for val in row] for row in cam.matrix_world],
            'player_root':player.name,
            'player_world':[round(n,5) for n in foot],
            'projected':projected,'resolution':[rx,ry],
            'file':png.name, 'camera_heading':round(math.degrees(math.atan2(direction.x,direction.y)),3),
            'player_height_px':round(abs(projected['foot'][1]-projected['head'][1])*ry,1),
            'samples':scene.cycles.samples}
        print('CAPTURE',tag,json.dumps(log,ensure_ascii=False),flush=True)
        scene.render.filepath=str(png)
        bpy.ops.render.render(write_still=True,scene=scene.name)
        logs[tag]=log
        doc={'scene_hash':source_sha,'scene':scene.name,'original_aspect':aspect,'branch_starts':branch_reference,
             'selection':dict(scenes),'frames':logs}
        manifest.write_text(json.dumps(doc,ensure_ascii=False,indent=2),'utf8')


def clean_negative(source,target,sigma):
    if target.is_file() and target.stat().st_mtime_ns>=source.stat().st_mtime_ns:
        return
    settings=f'sigma={sigma}:block=8:bstep=3:group=8:range=7:planes=7'
    chain=f'format=yuv444p,split[a][b];[a]bm3d={settings}[guide];[b][guide]bm3d={settings}:estim=final:ref=1,format=rgb24'
    tmp=target.with_name(target.stem+'.pending'+target.suffix)
    subprocess.run(['ffmpeg','-y','-loglevel','error','-filter_complex_threads','4',
                    '-i',str(source),'-filter_complex',chain,'-threads','2',str(tmp)],check=True)
    tmp.replace(target)


def publish_main():
    from PIL import Image
    m=json.loads((WORK/'final-shots.json').read_text('utf8'))
    f=m['frames']['fork']
    if f['frame']!=m['selection']['fork']:raise ValueError('Primary frame does not match the selection.')
    cleaned=WORK/'final-fork-clean.png'
    clean_negative(WORK/f['file'],cleaned,11)
    with Image.open(cleaned) as im:
        im.convert('RGB').save(OUT/'fork-game-view.jpg',quality=96,optimize=True,subsampling=0)


def compose(draft=False):
    from PIL import Image,ImageDraw,ImageFont
    prefix='draft' if draft else 'final'
    doc=json.loads((WORK/f'{prefix}-shots.json').read_text('utf8'))
    selection=doc['selection'];frames=doc['frames']
    for tag,frame in selection.items():
        if frames.get(tag,{}).get('frame')!=frame:
            raise ValueError(f'Photo for {tag!r} does not match saved selection {frame}.')
    if len({frames[tag]['camera'] for tag in selection})!=1:
        raise ValueError('Photographs must use the same saved game camera')
    reference=frames['fork']
    for tag in selection:
        frame=frames[tag]
        rot_delta=max(abs(frame['camera_world'][i][j]-reference['camera_world'][i][j]) for i in range(3) for j in range(3))
        if abs(frame['ortho_scale']-reference['ortho_scale'])>.001 or rot_delta>.00005:
            raise ValueError('Frame-to-frame angle or zoom changed.')
    photos={}
    for tag in selection:
        source=WORK/frames[tag]['file']
        out=WORK/f'{prefix}-{tag}-clean.png'
        if not draft:
            clean_negative(source,out,11 if tag=='fork' else 12)
        with Image.open(source if draft else out) as im:
            photos[tag]=im.convert('RGB')

    # The primary still is the actual game camera frame, with no editorial overlay.
    if not draft:
        photos['fork'].save(OUT/'fork-game-view.jpg',quality=96,optimize=True,subsampling=0)
    page_w=2200
    margin=58;gutter=24
    cellw=(page_w-2*margin-gutter)//2
    cellh=round(cellw/doc['original_aspect'])
    four=len(selection)==4
    first=194
    second=first+cellh+96
    height=second+cellh+103 if four else first+cellh+96
    paper='#f5f1e7';ink='#263931';muted='#536458';red='#a65c3f'
    serif=Path('/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc')
    textfont=Path('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc')
    bold=Path('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc')
    fonts={}
    def text(draw,at,value,size,fill=ink,face=textfont,anchor='lt'):
        key=(str(face),size)
        if key not in fonts:fonts[key]=ImageFont.truetype(str(face),size,index=2)
        draw.text(at,value,font=fonts[key],fill=fill,anchor=anchor)

    if not four:
        # Three equal frames occupy a single horizontal strip.
        cellw=round((page_w-2*margin-2*gutter)/3)
        cellh=round(cellw/doc['original_aspect'])
        height=first+cellh+113
    sheet=Image.new('RGB',(page_w,height),paper);d=ImageDraw.Draw(sheet)
    d.rectangle((margin,26,margin+35,32),fill=red)
    text(d,(margin+49,18),'听磬崖  /  问衡山庭',21,muted,bold)
    text(d,(page_w-margin,19),'入竹桥西端  /  游戏镜头',22,muted,anchor='rt')
    text(d,(margin,58),'石坪上的两条路',56,ink,serif)
    text(d,(page_w-margin,89),'左转登问衡堂弯阶，直行过入竹桥。',25,muted,anchor='rt')
    d.line((margin,145,page_w-margin,145),fill='#8e9e8f',width=2)
    labels={'fork':('同一块石坪','枫庭来路、登堂弯阶和入竹桥在脚下相接。'),
            'stairs':('左支 · 登阶','沿堂侧弯阶向问衡堂南门上行。'),
            'bridge':('直行 · 过桥','横过石面木梁桥，朝修竹院行进。'),
            'hall':('左支 · 进堂','角色跨过南门门槛后，在切层视图中可见。'),
            'court':('进入竹院','越过东桥台，进入修竹院。')}
    if four:
        tags=['fork','stairs','bridge',('hall' if 'hall' in selection else 'court')]
    else: tags=['fork','stairs','bridge']
    def arrow(x,y,scale):
        # Small, open V just above the projected crown. Native housing, floor
        # markings and access points remain unobstructed.
        half=9*scale;dy=7*scale
        pts=[(x-half,y-dy),(x,y),(x+half,y-dy)]
        d.line(pts,fill='#364238',width=max(4,round(5*scale)),joint='curve')
        d.line(pts,fill='#fff2c2',width=max(2,round(2.5*scale)),joint='curve')
    for i,tag in enumerate(tags):
        col=i%2 if four else i;row=i//2 if four else 0
        x=margin+col*(cellw+gutter);y=(first,second)[row]
        title,caption=labels[tag]
        cell=photos[tag].resize((cellw,cellh),Image.Resampling.LANCZOS)
        sheet.paste(cell,(x,y))
        qx,qy=frames[tag]['projected']['head']
        arrow(x+cellw*qx,y+cellh*qy-5,cellw/960)
        text(d,(x,y-35),title,26,ink,bold)
        text(d,(x+cellw,y-30),f"第 {frames[tag]['frame']} 帧",20,muted,anchor='rt')
        text(d,(x,y+cellh+13),caption,23,muted)
    d.line((margin,height-48,page_w-margin,height-48),fill='#a7b2a5',width=1)
    text(d,(margin,height-34),'浅色短标指向行客。',18,muted)
    target=(WORK/'draft-paths.jpg') if draft else (OUT/'fork-paths.jpg')
    sheet.save(target,quality=95,optimize=True,subsampling=0)


if __name__=='__main__':
    if '--main-only' in sys.argv:
        publish_main()
    elif '--compose' in sys.argv:
        compose('--draft' in sys.argv)
    else:
        render()
