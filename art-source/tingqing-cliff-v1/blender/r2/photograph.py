"""Render fixed exterior and 1.60 m walking views in either revision of the mountain court.

blender -b original.blend -P photograph.py -- --revision R1 --quality draft
blender -b revised.blend -P photograph.py -- --revision R2 --quality final
"""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT=Path(__file__).resolve().parent
RENDER=ROOT/'render'
RENDER.mkdir(parents=True,exist_ok=True)
arg=argparse.ArgumentParser()
arg.add_argument('--revision',choices=['R1','R2'],required=True)
arg.add_argument('--quality',choices=['draft','final'],default='final')
arg.add_argument('--shots',nargs='*')
arg.add_argument('--expect-sha',default='')
opt=arg.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
scene=next(s for s in bpy.data.scenes if '问衡山庭' in s.name)
bpy.context.window.scene=scene
# Timeline cameras are deliberately preserved in the saved Blender project. Free
# only this in-memory copy for study photographs taken from fixed positions.
for m in scene.timeline_markers:
    if m.camera:
        m.camera=None
scene.frame_set(1)
cam=bpy.data.cameras.new('核对摄影'); camera=bpy.data.objects.new('核对摄影',cam)
scene.collection.objects.link(camera);scene.camera=camera
cam.clip_start=.035;cam.clip_end=500.;cam.sensor_width=36
camera.rotation_mode='QUATERNION'
scene.render.engine='CYCLES'
scene.cycles.use_denoising=False
scene.cycles.samples=5 if opt.quality=='draft' else 28
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=2
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.resolution_percentage=100
scene.render.film_transparent=False
scene.render.use_persistent_data=True

# Coordinates are metres. A walking camera's Z is resolved against that route's
# actual mesh treads. The bridge and the two hall approaches never use the raw
# terrain below the steps to set camera eye height.
shots={
    'exterior':((29.5,6.3,22.7),(9.4,28.6,19.0),36,False),
    'facade':((18.2,11.1,19.4),(9.35,26.8,18.45),29,False),
    'fork':((26.1,-2.54,8),(27.3,6.95,11.10),24,True),
    'fork-landing':((28.59,-2.60,8),(24.36,7.90,12.65),24,True),
    'climb':((17.92,13.2,12.9),(11,25,18.35),27,True),
    'arrive':((12.35,17.64,14.05),(9.7,24.5,18.33),21,True),
    'under':((9.35,20.7,14.39),(13.9,24.85,19.35),25,True),
    'fork-both':((24.2,-2.76,8),(35.5,2.25,10.01),19,True),
    'fork-alt':((24.1,-2.85,8),(35.5,.8,10.13),21,True),
    'far-up':((26.1,-2.61,8),(21.7,7.6,11.75),22,True),
    'junction':((26.1,-2.61,8),(36.3,2.1,9.76),17.5,True),
    'wing':((24.0,19.0,17.1),(17.8,24.35,20.8),32,False),
    'wing-upper':((23.8,19.8,21.35),(17.6,24.2,20.35),41,False),
    'corner':((24.7,16.6,19.4),(17.6,24.8,19.25),40,False),
}
resolution={'draft':(620,375),'final':(1320,800)}[opt.quality]
base_exposure=scene.view_settings.exposure
# A broad reflection card lifts only the shaded underside in the corner study.
# Both revisions use exactly the same transform, area power and exposure.
bounce_data=bpy.data.lights.new('檐下摄影 · 柔光反射','AREA')
bounce_data.energy=550.;bounce_data.shape='DISK';bounce_data.size=7.0;bounce_data.color=(1.,.956,.895)
bounce=bpy.data.objects.new(bounce_data.name,bounce_data);scene.collection.objects.link(bounce)
bounce.location=(21.2,17.9,17.2)
bounce.rotation_euler=(Vector((17.6,24.2,20.0))-bounce.location).to_track_quat('-Z','Y').to_euler()
bounce.hide_render=True

def foot_level(x,y,seed_z):
    dep=bpy.context.evaluated_depsgraph_get()
    # The top face of the tread can hide a tagged support object by a few mm.
    org=Vector((x,y,seed_z+1.2))
    hit=scene.ray_cast(dep,org,(0,0,-1),distance=3.4)
    if not hit[0]:
        raise RuntimeError(f'Missing walk surface at {x}, {y}, {seed_z}')
    if abs(seed_z-hit[1].z)>1.1:
        raise RuntimeError(f'Suspect walk surface at {x}, {y}: {hit[1]}, {hit[4].name}')
    return hit[1].z,hit[4].name

bpy.context.view_layer.update()
source_sha=hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
if opt.expect_sha and not source_sha.startswith(opt.expect_sha):
    raise RuntimeError(f'Revision mismatch: expected {opt.expect_sha} but opened {source_sha}')
log={}
for id,(position,target,focal,on_foot) in shots.items():
    if opt.shots and id not in opt.shots:continue
    is_corner=id=='wing'
    bounce.hide_render=not is_corner
    scene.view_settings.exposure=base_exposure+(.18 if is_corner else 0.)
    scene.cycles.samples=6 if opt.quality=='draft' else (72 if is_corner else 48 if id=='exterior' else 40)
    x,y,z=position
    if on_foot:
        z,hit=foot_level(x,y,z)
        log[id]={'foot_z':z,'surface':hit,'eye_h':1.60}
        z+=1.60
    else:
        log[id]={}
    camera.location=(x,y,z);camera.rotation_quaternion=(Vector(target)-camera.location).to_track_quat('-Z','Y')
    cam.lens=focal;scene.camera=camera;bpy.context.view_layer.update()
    scene.render.resolution_x,scene.render.resolution_y=resolution
    scene.render.filepath=str(RENDER/f'{opt.revision}-{opt.quality}-{id}.png')
    log[id].update(source_sha256=source_sha, position=[x,y,z],look_at=target,lens_mm=focal,samples=scene.cycles.samples,exposure=scene.view_settings.exposure,fill_w=550 if is_corner else 0)
    if id=='wing' and opt.revision=='R2':
        finial=next(o for o in scene.objects if o.get('part_id')=='east_corner_finial')
        uv=[world_to_camera_view(scene,camera,finial.matrix_world@v.co) for v in finial.data.vertices]
        y0=min(p.y for p in uv);y1=max(p.y for p in uv)
        x0=min(p.x for p in uv);x1=max(p.x for p in uv)
        if min(x0,y0,1-x1,1-y1)<.045:
            raise ValueError(f'Corner finial cropped: {x0, x1, y0, y1}')
        log[id]['corner_finial_screen_bounds']=[float(q) for q in (x0,y0,x1,y1)]
    if id=='junction':
        # Target real walk surfaces so the montage callouts survive changes in render size.
        log[id]['route_targets']={}
        for key,pt in [('turn',(29.12,.27,8.57)),('bridge',(43.5,-6.9,8.18))]:
            uv=world_to_camera_view(scene,camera,Vector(pt))
            log[id]['route_targets'][key]=[round(uv.x,6),round(1-uv.y,6)]
    print('SHOT:',id,log[id],flush=True)
    bpy.ops.render.render(write_still=True,scene=scene.name)
def study_south_frame():
    import bmesh
    import re
    bounce.hide_render=True
    scene.view_settings.exposure=base_exposure
    scene.cycles.samples=8 if opt.quality=='draft' else 42
    # Preserve six actual southern column stations from R1's batched meshes.
    # The row division is in the empty strip before the next row, so no beam
    # or bracket is cut across its length. All edits are render-copy only.
    legacy_post={'覆盆方趺','石鼓础','收分木柱','柱箍','柱头','斗拱栌斗','横拱与出跳','斗耳','额枋','阑额彩枋','额枋勒线'}
    legacy_door={'南门抱框','南门门簪枋'}
    new_groups={'南檐 · 檐柱','南檐 · 柱头铺作','南檐 · 梁枋','南檐 · 石础','南门 · 抱框与横披','梁下雀替'}
    assembly=[]
    for ob in list(scene.objects):
        if ob.type in {'LIGHT','CAMERA'}:continue
        selected=False
        if opt.revision=='R1' and ob.type=='MESH' and ob.name.startswith('问衡堂（议事厅） · '):
            label=re.sub(r'\.\d{3}$','',ob.name.split(' · ')[-1])
            if label in legacy_post:
                bm=bmesh.new()
                bm.from_mesh(ob.data)
                remove=[v for v in bm.verts if v.co.y >= -3.45]
                if any((e.verts[0].co.y< -3.45)!=(e.verts[1].co.y< -3.45) for e in bm.edges):
                    raise ValueError(f'Unexpected legacy beam at row boundary: {ob.name}')
                bmesh.ops.delete(bm,geom=remove,context='VERTS')
                selected=bool(bm.faces)
                bm.to_mesh(ob.data)
                bm.free()
                ob.data.update()
            elif label in legacy_door:
                selected=True
        elif opt.revision=='R2' and ob.get('south_r2') and ob.get('group') in new_groups:
            selected=True
        ob.hide_render=not selected
        if selected:assembly.append(ob)
    if len(assembly)<10:raise ValueError('Southern frame selection contains too few parts')
    clay=bpy.data.materials.new('模型摄影 · 浅石膏')
    clay.use_nodes=True
    bs=clay.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(.62,.62,.57,1)
    bs.inputs['Roughness'].default_value=.84
    # A single material override covers linked parts without changing shared masters.
    scene.view_layers[0].material_override=clay
    cam.type='ORTHO';cam.ortho_scale=20.05
    eye=Vector((20.4,-17,27.7));target=Vector((9.35,25.05,17.65))
    camera.location=eye;camera.rotation_quaternion=(target-eye).to_track_quat('-Z','Y')
    scene.render.film_transparent=True;scene.render.image_settings.color_mode='RGBA'
    scene.render.resolution_x,scene.render.resolution_y=(1500,540) if opt.quality=='final' else (670,240)
    scene.render.filepath=str(RENDER/f'{opt.revision}-{opt.quality}-frame.png')
    bpy.context.view_layer.update()
    bpy.ops.render.render(write_still=True,scene=scene.name)
    log['frame']={'source_sha256':source_sha,'selected_objects':len(assembly),'only':'south posts, brackets, longitudinal beams and portal','position':list(eye),'look_at':list(target),'ortho_scale':cam.ortho_scale}
if not opt.shots or 'frame' in opt.shots:study_south_frame()
data_file=RENDER/f'{opt.revision}-{opt.quality}-cameras.json'
if data_file.exists():
    previous=json.loads(data_file.read_text());previous.update(log);log=previous
data_file.write_text(json.dumps(log,ensure_ascii=False,indent=2))
