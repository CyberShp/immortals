"""Render selected portions of the saved scene's two animated cameras at eye level.

blender -b -t 3 scene.blend -P walk_clip.py -- /tmp/tingqing-frames 3
After these frames are rendered they can be denoised and assembled at 12 fps.
"""
import bpy
import hashlib
import json
import os
import sys
from pathlib import Path
from time import monotonic

folder, threads = sys.argv[sys.argv.index("--")+1:][:2]
folder = Path(folder)
folder.mkdir(parents=True,exist_ok=True)
threads = int(threads)
scene = bpy.context.scene
markers = scene.timeline_markers
fork_a = scene["frame_fork_left"]
fork_b = scene["frame_fork_straight"]
end_a = next(m.frame for m in markers if m.name.startswith("A") and "进入" in m.name)
end_b = next(m.frame for m in markers if m.name.startswith("B") and "抵达" in m.name)
shots = [
    ("01", "同一石坪，从枫庭走近", "左转上弯阶", fork_a-44, fork_a+115, 50),
    ("02", "接堂前圆台，经南门入室", "左转上弯阶", end_a-100, end_a, 33),
    ("03", "回到同一石坪，直行踏上入竹桥", "直行过桥", fork_b, fork_b+160, 48),
    ("04", "接东桥台，沿迎客石道入院", "直行过桥", end_b-113, end_b, 37),
]
manifest=[]
for shot,caption,branch,start,stop,count in shots:
    for i in range(count):
        source = round(start+(stop-start)*i/(count-1))
        manifest.append(dict(source=source, shot=shot, caption=caption, branch=branch))
ident=hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
manifest_file=folder/"frames.json"
meta=dict(scene_sha256=ident,fps=12,frames=manifest)
if manifest_file.exists():
    old=json.loads(manifest_file.read_text())
    if old!=meta:
        raise RuntimeError("Frame cache belongs to another scene or edit.")
manifest_file.write_text(json.dumps(meta,ensure_ascii=False),encoding="utf8")
scene.render.engine="CYCLES"
scene.cycles.samples=3
scene.cycles.use_adaptive_sampling=True
scene.cycles.use_denoising=False
scene.cycles.max_bounces=3
scene.cycles.diffuse_bounces=1
scene.cycles.glossy_bounces=1
scene.cycles.transmission_bounces=1
scene.cycles.transparent_max_bounces=3
scene.render.threads_mode="FIXED"
scene.render.threads=threads
scene.render.use_persistent_data=True
scene.render.resolution_x=656
scene.render.resolution_y=369
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGB"
scene.render.image_settings.color_depth="8"
scene.render.image_settings.compression=15
thread_file=folder/"threads.txt"
slice_file=folder/"range.txt"
first,last=1,len(manifest)
if slice_file.exists():
    first,last=map(int,slice_file.read_text().split())
start_time=monotonic()
print("CLIP BEGIN",ident,len(manifest),flush=True)
for index,entry in enumerate(manifest,1):
    if not first<=index<=last:continue
    dest=folder/(f"raw-{index:04d}.png")
    if dest.exists():continue
    if thread_file.exists():
        scene.render.threads=max(1,min(12,int(thread_file.read_text())))
    scene.frame_set(entry["source"])
    scene.render.filepath=str(dest.with_name("current-"+str(os.getpid())+".png"))
    bpy.ops.render.render(write_still=True)
    Path(scene.render.filepath).replace(dest)
    print("CLIP FRAME",index,entry["source"],round(monotonic()-start_time,1),flush=True)
