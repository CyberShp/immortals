"""Measure the saved R3 game camera, rendered character sightlines and foot support.

blender -b R3.blend -t 3 --python-exit-code 3 -P iso/verify.py -- --out camera-check.json
"""
import argparse
import collections
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

DIR_TOWARD_CAMERA=np.array((1.,-1.,.761));DIR_TOWARD_CAMERA/=np.linalg.norm(DIR_TOWARD_CAMERA)
KEYS=('head','chest','shoulder.L','shoulder.R');SOLES=('sole.L','sole.R');NORTH=(0.,0.,-1.)
FRAMES=(1,110,111,210);TYPES={'MESH','CURVE','FONT','SURFACE','META'}


def rv(v,n=5): return [round(float(i),n) for i in v]


def transform_coords(coords,m): return coords @ m[:3,:3].T+m[:3,3]


class MeshStore:
    def __init__(self): self.store={}
    def get(self,obj,dg,fresh=False):
        # Static linked mesh instances share a BVH in mesh-local space. Avatar
        # modifiers and shape keys, if present, read actual deformed geometry.
        orig=obj.original;key=('obj',orig.as_pointer()) if obj.type!='MESH' or obj.modifiers else ('mesh',obj.data.as_pointer())
        if key in self.store and not fresh:return self.store[key]
        convert=obj.type!='MESH' or bool(obj.modifiers) or bool(getattr(obj.data,'shape_keys',None))
        ev=obj.evaluated_get(dg) if convert else obj
        data=ev.to_mesh() if convert else obj.data
        try:
            if not data or not len(data.polygons):return None
            coords=np.empty(len(data.vertices)*3,dtype=np.float32);data.vertices.foreach_get('co',coords);coords=coords.reshape(-1,3)
            data.calc_loop_triangles();faces=np.empty(len(data.loop_triangles)*3,dtype=np.int32);data.loop_triangles.foreach_get('vertices',faces)
            tree=BVHTree.FromPolygons(coords.tolist(),faces.reshape(-1,3).tolist(),all_triangles=True)
            result=(tree,coords.astype(np.float64));
            if not fresh:self.store[key]=result
            return result
        finally:
            if convert and data:ev.to_mesh_clear()


class Item:
    def __init__(self,obj,dg,cache,avatar=False):
        self.ob=obj;self.name=obj.name;self.cache=cache;self.avatar=avatar;self.geom=None;self.floor=bool(obj.get('walk_surface'))
        self.animate_mesh=bool(obj.modifiers or getattr(obj.data,'shape_keys',None)) and avatar
        self.sync(dg)
    def sync(self,dg):
        ev=self.ob.evaluated_get(dg)
        # Hidden renderable objects in other view layers sometimes retain
        # unevaluated matrix_world values. The world transform of an unparented,
        # unconstrained static mesh is precisely its authored matrix_basis.
        world=ev.matrix_world if self.avatar or self.ob.parent or self.ob.constraints or self.ob.animation_data else self.ob.matrix_basis
        self.mat=np.array(world);self.inv=np.array(world.inverted_safe());self.draw=not ev.hide_render and ev.visible_camera
        transformed=transform_coords(np.array(ev.bound_box),self.mat)
        self.lo,self.hi=transformed.min(axis=0),transformed.max(axis=0)
        if self.avatar:
            self.geom=self.cache.get(self.ob,dg,self.animate_mesh)
            if self.geom:
                self.verts=transform_coords(self.geom[1],self.mat);self.lo,self.hi=self.verts.min(axis=0),self.verts.max(axis=0)
    def hit(self,at,dir,length,dg):
        if self.geom is None:self.geom=self.cache.get(self.ob,dg)
        if self.geom is None:return None
        start=self.inv[:3,:3]@at+self.inv[:3,3]; raw=self.inv[:3,:3]@dir;factor=np.linalg.norm(raw)
        if factor<1e-12:return None
        point,normal,index,d=self.geom[0].ray_cast(start,raw/factor,length*factor)
        if point is None:return None
        return d/factor,self.inv[:3,:3].T@np.array(normal),self


class Index:
    def __init__(self,items): self.items=items;self.reindex()
    def reindex(self):
        self.lo=np.asarray([i.lo for i in self.items]);self.hi=np.asarray([i.hi for i in self.items]);self.draw=np.asarray([i.draw for i in self.items]);self.floor=np.asarray([i.floor for i in self.items]);
    def ray(self,at,dir,length,dg,only_floor=False,all_visibility=False):
        if not self.items:return None
        at=np.asarray(at,dtype=float);dir=np.asarray(dir,dtype=float);near=np.zeros(len(self.items));far=np.full(len(self.items),float(length));
        good=self.floor.copy() if only_floor else np.ones(len(self.items),dtype=bool)
        if not all_visibility:good&=self.draw
        for i in range(3):
            if abs(dir[i])<1e-9:
                good&=(self.lo[:,i]-.00001<=at[i])&(at[i]<=self.hi[:,i]+.00001)
            else:
                a=(self.lo[:,i]-at[i])/dir[i];b=(self.hi[:,i]-at[i])/dir[i]
                near=np.maximum(near,np.minimum(a,b));far=np.minimum(far,np.maximum(a,b))
        ids=np.flatnonzero(good & (far+.00003>=near));best=None
        if not len(ids):return None
        for ix in ids[np.argsort(near[ids])]:
            if near[ix]>length+.00005:break
            res=self.items[ix].hit(at,dir,length+.00005,dg)
            if res and res[0]<=length+.00001:
                best=res;length=res[0]
        return best


def renderable_collections(scene):
    # An object can be linked in multiple collections. It is renderable when
    # any path through this view layer is enabled for rendering.
    enabled=set()
    def visit(node):
        if node.exclude or node.collection.hide_render:return
        enabled.add(node.collection.as_pointer())
        for child in node.children:visit(child)
    visit(scene.view_layers[0].layer_collection)
    return enabled


def frame_camera(scene,obj,dg):
    cam=obj.evaluated_get(dg); d=cam.data; direction=np.asarray(cam.matrix_world.to_quaternion()@Vector((0,0,1))); direction/=np.linalg.norm(direction)
    r=scene.render; proj=np.array(cam.calc_matrix_camera(dg,x=r.resolution_x,y=r.resolution_y,scale_x=r.pixel_aspect_x,scale_y=r.pixel_aspect_y))
    view=np.array(cam.matrix_world.inverted());return cam,direction,view,proj


def strict_one(objs,label):
    if len(objs)!=1:raise ValueError(f'{label}: expected one, found {len(objs)}')
    return objs[0]


def keyframe_range(points):
    if not points:return []
    vals=sorted(set(points));ranges=[];a=b=vals[0]
    for i in vals[1:]:
        if i==b+1:b=i
        else:ranges.append([a,b]);a=b=i
    return ranges+[[a,b]]


def effective_camera(scene,frame):
    # A camera-bound marker overrides scene.camera for the following frames.
    marks=[m for m in scene.timeline_markers if m.camera and m.frame<=frame]
    return max(marks,key=lambda m:m.frame).camera if marks else scene.camera


def main():
    ap=argparse.ArgumentParser();ap.add_argument('--out',type=Path,required=True);args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    sc=bpy.context.scene; saved_frame=sc.frame_current; sc.frame_set(sc.frame_start);dg=bpy.context.evaluated_depsgraph_get();src=Path(bpy.data.filepath)
    root=strict_one([o for o in sc.objects if o.get('game_actor_root')],'game_actor_root')
    camob=strict_one([o for o in sc.objects if o.get('game_camera')],'game_camera')
    activecols=renderable_collections(sc);cache=MeshStore(); anchors={o.get('actor_anchor'):o for o in sc.objects if o.get('actor_anchor')}
    for key in KEYS+SOLES:
        if key not in anchors:raise ValueError('Missing actual rig anchor: '+key)
    actor_objects=[o for o in sc.objects if o.type=='MESH' and o.get('game_actor')]
    if not actor_objects:raise ValueError('No game_actor meshes')
    parts=Index([Item(o,dg,cache,True) for o in actor_objects]); scenery=[]
    for o in sc.objects:
        if o.type not in TYPES or o.get('game_actor') or not any(c.as_pointer() in activecols for c in o.users_collection):continue
        # Keep objects animated from hidden to visible. Always-hidden helpers
        # cannot affect this rendered view; the terrain's walk meshes remain.
        if o.hide_render and not o.animation_data and not o.get('walk_surface'):continue
        scenery.append(Item(o,dg,cache))
    world=Index(scenery);index_by_name={p.name:i for i,p in enumerate(scenery)};dynamic=[(i,p) for i,p in enumerate(scenery) if p.ob.animation_data or p.ob.parent or p.ob.constraints]
    hide_anim={p.name for _,p in dynamic if p.ob.animation_data and p.ob.animation_data.action and any(c.data_path=='hide_render' for c in p.ob.animation_data.action.fcurves)}
    pose_anim={i for i,p in dynamic if p.ob.parent or p.ob.constraints or (p.ob.animation_data and p.ob.animation_data.action and any(c.data_path in ('location','rotation_euler','rotation_quaternion','scale') for c in p.ob.animation_data.action.fcurves))}
    roll_max=0.; angle_series=[];scale_series=[]; mask_frames=collections.defaultdict(list)
    records=[];problems=collections.defaultdict(list);first={};cut_samples=collections.defaultdict(list);blocker_frames=collections.defaultdict(list); refs={}
    min_edge=1.;min_height=1.;max_height=0.;min_view_height=math.inf;max_root_delta=0.;max_stance_gap=0.;max_direction=0.;min_depth=math.inf
    probes_total=0;self_misses=collections.Counter();vis_counts=collections.Counter(); floor_names=collections.Counter(); foot_floor_min=math.inf;foot_floor_max=-math.inf
    def bad(label,f,detail):
        problems[label].append(f)
        if label not in first:first[label]={'frame':f,'detail':detail}
    screen=bpy.context.window.screen
    entry=[]
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        sp=area.spaces.active; used=sp.camera if sp.use_local_camera else sc.camera
        entry.append({'projection_mode':sp.region_3d.view_perspective,'camera':None if used is None else used.name})
    if saved_frame!=1 or not entry or any(v['projection_mode']!='CAMERA' or v['camera']!=camob.name for v in entry):
        bad('saved workspace does not open on gameplay camera at fork',1,{'frame':saved_frame,'views':entry})
    libraries=[]
    for lib in bpy.data.libraries:
        path=Path(bpy.path.abspath(lib.filepath)); libraries.append({'relative_path':lib.filepath,'resolved':path.is_file(),'sha256':None if not path.is_file() else hashlib.sha256(path.read_bytes()).hexdigest()})
        if not path.is_file() or not lib.filepath.startswith('//'):bad('unresolved or absolute scene dependency',1,lib.filepath)
    if sc.frame_start!=1 or sc.frame_end!=210 or abs(sc.render.fps/sc.render.fps_base-15)>.001:
        bad('game timeline',sc.frame_start,[sc.frame_start,sc.frame_end,sc.render.fps/sc.render.fps_base])
    print('ISO checked scene',src.name,'renderable candidates',len(world.items),'animated candidates',len(dynamic),'actor meshes',len(parts.items),flush=True)
    for f in range(sc.frame_start,sc.frame_end+1):
        sc.frame_set(f);dg=bpy.context.evaluated_depsgraph_get()
        for i,p in dynamic:
            o=p.ob.evaluated_get(dg);world.draw[i]=not o.hide_render and o.visible_camera
            # Only refresh moving surroundings. Visibility-only actions cover
            # roofs / tree parts, but do not affect their cached geometry.
            if p.name in hide_anim and o.hide_render:
                mask_frames[p.name].append(f)
            if p.name in hide_anim and bool(o.hide_viewport)!=bool(o.hide_render):
                bad('gameplay cutaway differs in viewport and render',f,p.name)
            if i in pose_anim:
                p.sync(dg);world.lo[i]=p.lo;world.hi[i]=p.hi
        for i in parts.items:i.sync(dg)
        parts.reindex(); realcam=effective_camera(sc,f)
        if realcam!=camob:bad('unexpected active camera',f,realcam.name if realcam else None)
        cam,dc,view,proj=frame_camera(sc,realcam or camob,dg); cpos=np.asarray(cam.matrix_world.translation); c_rot=np.asarray(cam.matrix_world.to_quaternion())
        root_eval=root.evaluated_get(dg);rm=np.array(root_eval.matrix_world);rpos=rm[:3,3].copy();floor_ref=None
        if cam.data.type!='ORTHO':bad('perspective instead of orthographic',f,cam.data.type)
        if abs(cam.data.ortho_scale-22)>.002:bad('orthographic scale',f,float(cam.data.ortho_scale))
        err=math.degrees(math.acos(np.clip(np.dot(dc,DIR_TOWARD_CAMERA),-1,1)));max_direction=max(err,max_direction)
        angle_series.append(math.degrees(math.asin(dc[2])));scale_series.append(float(cam.data.ortho_scale))
        roll_deg=abs(math.degrees(math.asin(float(np.clip((cam.matrix_world.to_quaternion()@Vector((1,0,0))).z,-1,1)))))
        roll_max=max(roll_max,roll_deg)
        if roll_deg>.15:bad('camera roll',f,rr(roll_deg))
        if err>.16:bad('camera direction differs from v4',f,rv(dc))
        cam_height=cpos[2]-rpos[2];min_view_height=min(min_view_height,cam_height)
        if cam_height<=2.2:bad('camera near character head',f,round(cam_height,3))
        if f in FRAMES:refs[f]={'root':rm.copy(),'cam_position':cpos.copy(),'cam_rotation':c_rot.copy(),'ortho':float(cam.data.ortho_scale)}
        visible_verts=[i.verts for i in parts.items if i.draw and i.geom]
        if not visible_verts:bad('character hidden in render',f,True);continue
        allv=np.concatenate(visible_verts);coords=transform_coords(allv,view);depth=-coords[:,2];min_depth=min(min_depth,min(depth));clip=np.c_[coords,np.ones(len(coords))]@proj.T;uv=.5+.5*clip[:,:2]/clip[:,3,None]
        u0,v0=uv.min(axis=0);u1,v1=uv.max(axis=0);margin=min(u0,v0,1-u1,1-v1);h=v1-v0;min_edge=min(min_edge,margin);min_height=min(min_height,h);max_height=max(max_height,h)
        if margin<.015 or min(depth)<=cam.data.clip_start or max(depth)>=cam.data.clip_end:bad('character cut off',f,rv((u0,v0,u1,v1)))
        if h<.055:bad('character projected below 5.5 percent height',f,round(h,4))
        # A screen ray in an orthographic camera is parallel for every pixel.
        # Begin at the first visible actor surface along the anchor's screen
        # ray; then test the segment from that surface to the near clip plane.
        curr={};hidden_on_ray=set()
        for key in KEYS:
            point=np.asarray(anchors[key].evaluated_get(dg).matrix_world.translation); ray_start=point+dc*2.5
            actual=parts.ray(ray_start,-dc,5.,dg);probes_total+=1
            if not actual:
                self_misses[key]+=1;bad('anchor sightline misses actual character mesh',f,key);curr[key]='miss';continue
            on_skin=ray_start-dc*actual[0]; dist=np.dot(cpos-on_skin,dc)-cam.data.clip_start
            obstacle=world.ray(on_skin+dc*.002,dc,max(0,dist-.002),dg)
            if obstacle:
                blocked=obstacle[2].name;bad('scenery occludes '+key,f,blocked);blocker_frames[blocked].append(f);curr[key]=blocked
            else:
                vis_counts[key]+=1;curr[key]=None
            # Compare to the nominal (all static geometry shown) ray only
            # where render visibility is animated; this records cutaway proof.
            if dynamic:
                allhit=world.ray(on_skin+dc*.002,dc,max(0,dist-.002),dg,all_visibility=True)
                if allhit and allhit[2].name in hide_anim and not world.draw[index_by_name[allhit[2].name]]:hidden_on_ray.add(allhit[2].name)
        for name in hidden_on_ray:cut_samples[name].append(f)
        feet={}; stance=[]
        for key in ('root',)+SOLES:
            pt=rpos if key=='root' else np.asarray(anchors[key].evaluated_get(dg).matrix_world.translation)
            support=world.ray(pt+np.array((0,0,.42)),NORTH,1.30,dg,only_floor=True)
            if not support:bad('missing walk support / '+key,f,rv(pt));continue
            ground_z=pt[2]+.42-support[0];d=pt[2]-ground_z;feet[key]=d;floor_names[support[2].name]+=1
            if key=='root':floor_ref=ground_z;max_root_delta=max(max_root_delta,abs(d))
            else:stance.append(d);foot_floor_min=min(foot_floor_min,d);foot_floor_max=max(foot_floor_max,d)
        if abs(feet.get('root',0))>.05:bad('root to floor',f,{k:round(v,3) for k,v in feet.items()})
        if stance:
            nearest=min(abs(v) for v in stance);max_stance_gap=max(max_stance_gap,nearest)
            if nearest>.06 or min(stance)<-.04:bad('foot contact',f,{k:round(v,3) for k,v in feet.items()})
        records.append({'frame':f,'root_xyz_m':rv(rpos,4),'camera_xyz_m':rv(cpos,4),'actor_screen_xyxy':rv((u0,v0,u1,v1),4),
            'floor_at_root_m':None if floor_ref is None else round(floor_ref,4),'foot_anchor_offsets_m':{k:round(v,4) for k,v in feet.items()},
            'body_sightline_blockers':curr,'occluders_hidden_on_character_rays':sorted(hidden_on_ray)})
    if any(i not in refs for i in FRAMES):raise RuntimeError('Missing branch endpoint frames')
    a,b=refs[1],refs[111];dist=np.linalg.norm(a['root'][:3,3]-b['root'][:3,3]);cam_shift=np.linalg.norm(a['cam_position']-b['cam_position']);face=np.max(np.abs(a['root'][:3,:3]-b['root'][:3,:3]));pose_rot=min(np.linalg.norm(a['cam_rotation']-b['cam_rotation']),np.linalg.norm(a['cam_rotation']+b['cam_rotation']))
    fork=np.array((28.6,-2.6));door=np.array((9.35,24.65));bamboo=np.array((68.6,-1.70));bamboo_end=refs[210]['root'][:3,3];hall_end=refs[110]['root'][:3,3]
    if dist>.002 or cam_shift>.002 or face>.0002 or pose_rot>.0002 or np.linalg.norm(a['root'][:2,3]-fork)>.08:bad('branches do not share fork and starting pose',111,[rr(dist),rr(cam_shift),rr(face)])
    if hall_end[1]-door[1]<.50 or abs(hall_end[0]-door[0])>1.20:bad('left route does not enter hall',110,rv(hall_end))
    if np.linalg.norm(bamboo_end[:2]-bamboo)>.60:bad('straight route does not enter bamboo courtyard',210,rv(bamboo_end))
    report={'pass':not problems,'blend':src.name,'blend_sha256':hashlib.sha256(src.read_bytes()).hexdigest(),
            'saved_workspace':{'screen':screen.name,'frame':saved_frame,'viewports':entry},'external_blend_dependencies':libraries,
            'tested_frame_interval':[sc.frame_start,sc.frame_end],'fps':sc.render.fps/sc.render.fps_base,
            'camera':{'object':camob.name,'projection':'ORTHO','scale_target_m':22,'direction_towards_camera':rv(DIR_TOWARD_CAMERA,7),
                      'elevation_degrees':round(math.degrees(math.asin(DIR_TOWARD_CAMERA[2])),4),'maximum_direction_error_degrees':round(max_direction,5),
                      'observed_elevation_range_deg':rv((min(angle_series),max(angle_series)),5),'actual_ortho_scale_range_m':rv((min(scale_series),max(scale_series))),
                      'maximum_screen_roll_degrees':rr(roll_max),'minimum_camera_height_above_root_m':round(min_view_height,4),'minimum_view_depth_m':round(min_depth,4)},
            'screen_fit':{'min_margin_fraction':rr(min_edge),'actor_height_range_fraction':[rr(min_height),rr(max_height)]},
            'actual_mesh_sightlines':{'anchor_keys':list(KEYS),'tested':probes_total,'visible_counts':dict(vis_counts),'actual_actor_surface_misses':dict(self_misses),
                'method':'Orthographic rays through evaluated rig head, chest and left/right shoulder anchors. Trace from nearest real character surface towards near clipping plane against render-visible scene BVHs.',
                'blockers':{s:keyframe_range(fr) for s,fr in blocker_frames.items()},'masked_foreground_on_character_rays':{s:keyframe_range(fr) for s,fr in cut_samples.items()},
                'evaluated_hide_render_frame_ranges':{s:keyframe_range(fr) for s,fr in mask_frames.items()}},
            'floor':{'method':'Downward rays through evaluated root and left/right sole anchors to marked walk meshes. During a stride at least one foot must remain near support.',
                'root_valid_range_m':[-.05,.05],'stance_max_distance_m':.06,'minimum_allowed_sole_offset_m':-.04,
                'max_root_floor_offset_m':rr(max_root_delta),'max_nearest_sole_offset_m':rr(max_stance_gap),'signed_sole_height_range_m':[rr(foot_floor_min),rr(foot_floor_max)],'floor_hits_by_object':dict(floor_names)},
            'branches':{'fork_source_uv':[2620,1588],'expected_fork_xy_m':rv(fork),'first_root_xyz_m':rv(a['root'][:3,3]),'second_root_xyz_m':rv(b['root'][:3,3]),
                'root_position_difference_m':rr(dist),'root_basis_difference':rr(face),'camera_position_difference_m':rr(cam_shift),'camera_quaternion_difference':rr(pose_rot),
                'hall_end_xyz_m':rv(hall_end),'hall_threshold_passed_m':rr(hall_end[1]-door[1]),'bamboo_end_xyz_m':rv(bamboo_end),'bamboo_node_distance_m':rr(np.linalg.norm(bamboo_end[:2]-bamboo))},
            'issue_frame_ranges':{label:keyframe_range(fs) for label,fs in problems.items()},'first_failure_per_issue':first,'frames':records}
    args.out.parent.mkdir(parents=True,exist_ok=True);args.out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('CAMERA PASS' if report['pass'] else 'CAMERA FAIL',*list(problems),src.name,flush=True)
    if problems:raise RuntimeError('Camera checks failed; see structured report')


def rr(v):return round(float(v),6)

if __name__=='__main__':main()
