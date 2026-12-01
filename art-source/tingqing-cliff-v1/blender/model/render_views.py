"""Render stills directly from the saved scene without modifying it."""
import argparse
import sys
from pathlib import Path
import bpy
p=argparse.ArgumentParser()
p.add_argument('--out',type=Path,required=True)
p.add_argument('--views',nargs='+',required=True)
p.add_argument('--preview',action='store_true')
p.add_argument('--samples',type=int,default=10)
args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
args.out.mkdir(exist_ok=True,parents=True)
s=bpy.context.scene
for marker in list(s.timeline_markers):
    s.timeline_markers.remove(marker)
s.cycles.samples=args.samples;s.cycles.use_denoising=False
s.cycles.use_adaptive_sampling=False
s.render.image_settings.file_format='PNG'
s.render.resolution_percentage=100
for key in args.views:
    s.camera=next(o for o in s.objects if o.get('view_id')==key)
    size={'overview':(1680,1080),'heart':(1600,1000),'heart_alt':(1600,1000),'top':(1440,1440),'fork':(1440,900),'junction':(1200,750),'climb':(1200,750),'bridge':(1200,750),'gate':(1200,750),'maple':(1200,750),'interior':(1200,750)}[key]
    s.render.resolution_x,s.render.resolution_y=size
    if args.preview:s.render.resolution_percentage=36
    s.render.filepath=str((args.out/(key+'.png')).resolve())
    bpy.ops.render.render(write_still=True)
    print('RENDERED',key,flush=True)
