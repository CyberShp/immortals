"""Independent checks on the saved Wenheng southern bay; run with Blender 4.3.

blender -b bay/out/wenheng-eave-bay.blend -P bay/verify.py -- --out bay/qa.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

FAMILY_NAMES = ('石础', '柱', '梁枋', '斗拱', '檩', '椽椽板', '瓦', '门框')
DOOR_Y = .11


def compact_counts(parts):
    return dict(sorted(Counter(o['part_id'] for o in parts).items()))


def vec(v):
    return [round(float(x), 6) for x in v]


def midpoint(lo, hi):
    return (lo + hi) / 2


class MeshItem:
    def __init__(self, obj):
        self.obj = obj
        self.name = obj.name
        self.pid = obj['part_id']
        self.family = int(obj['family'])
        self.verts = [obj.matrix_world @ v.co for v in obj.data.vertices]
        if not self.verts or not obj.data.polygons:
            raise ValueError(f'Empty part mesh {obj.name}')
        self.low = Vector(tuple(min(v[i] for v in self.verts) for i in range(3)))
        self.high = Vector(tuple(max(v[i] for v in self.verts) for i in range(3)))
        self.center = midpoint(self.low, self.high)
        self.bvh = BVHTree.FromPolygons(self.verts, [list(f.vertices) for f in obj.data.polygons])


def ray(items, origin, direction, limit=8):
    best = None
    for item in items:
        hit, normal, _, distance = item.bvh.ray_cast(origin,direction,limit)
        if hit is not None and (best is None or distance < best[0]):
            best = (distance, hit, item)
    return best


def face_geometry(objects):
    matrix = bpy.context.view_layer
    matrix.update()
    return [MeshItem(obj) for obj in objects]


def unique_scene(prefix):
    choices = [s for s in bpy.data.scenes if s.name.startswith(prefix)]
    if len(choices) != 1:
        raise ValueError(f'Expected exactly one scene beginning with {prefix!r}, got {[s.name for s in choices]}')
    return choices[0]


def structure(scenes,matrices):
    errors = []
    buckets = [[o for o in scene.objects if o.type == 'MESH' and 'part_id' in o] for scene in scenes]
    assembled, exploded, library = buckets
    for scene,objs in zip(scenes,buckets):
        extras = [o.name for o in scene.objects if o.type == 'MESH' and 'part_id' not in o and not o.hide_render]
        if extras:
            errors.append({'untagged_visible_meshes': extras, 'scene':scene.name})
        if not objs:
            errors.append({'empty_scene':scene.name})
    ids = compact_counts(assembled)
    lib_counts = compact_counts(library)
    if Counter(ids.keys()) != Counter(lib_counts):
        errors.append({'library_missing_extra_or_duplicate_part_ids':lib_counts})
    if compact_counts(exploded) != ids:
        errors.append({'exploded_inventory_differs':compact_counts(exploded)})
    library_by_id = {o['part_id']:o for o in library}
    for obj in (*assembled,*exploded):
        key = obj['part_id']
        source = library_by_id.get(key)
        if source is None or obj.data != source.data:
            errors.append({'mesh_is_not_identical_to_library_datablock':obj.name, 'part_id':key})
        elif obj.get('family') != source.get('family'):
            errors.append({'family_mismatch':obj.name})
    mesh_part_map = defaultdict(set)
    for obj in library:
        if obj.asset_data is None or obj.get('assembly_uses') != ids.get(obj['part_id']):
            errors.append({'missing_asset_mark_or_wrong_usage':obj.name})
        mesh_part_map[obj.data.name].add(obj['part_id'])
    for mesh,part_types in mesh_part_map.items():
        if len(part_types)>1:
            errors.append({'library_mesh_shared_by_different_definitions':sorted(part_types),'mesh':mesh})
    keys = [{o.get('instance_key'):o for o in grp} for grp in [assembled,exploded]]
    if any(len(k)!=len(grp) or None in k for k,grp in zip(keys,[assembled,exploded])) or keys[0].keys()!=keys[1].keys():
        errors.append({'missing_or_duplicate_instance_keys': True})
    displaced=Counter(); extent={}
    for k in keys[0].keys() & keys[1].keys():
        a,b=keys[0][k],keys[1][k]
        if a['part_id'] != b['part_id'] or a.data != b.data:
            errors.append({'instance_key_points_to_different_part':k})
        # Exploding the assembly only translates its components. Original
        # rotations (e.g. tile pitch), dimensions and base locators are preserved.
        aw,bw=matrices[a.name],matrices[b.name]
        linear_error=max(abs(aw[i][j]-bw[i][j]) for i in range(3) for j in range(3))
        if linear_error>1e-4:
            errors.append({'exploded_rotation_or_scale_changed':k})
        loc=aw.translation
        if a.get('base_loc') is None or b.get('base_loc') is None or (loc-Vector(a['base_loc'])).length>1e-4 or (loc-Vector(b['base_loc'])).length>1e-4:
            errors.append({'bad_base_loc':k})
        delta=bw.translation-loc
        fam=int(a['family']); d=delta.length
        if d>.01:
            displaced[fam]+=1
        if fam not in extent:
            extent[fam]=[d,d]
        else:
            extent[fam]=[min(d,extent[fam][0]),max(d,extent[fam][1])]
    families={int(o.get('family',-1)) for o in assembled}
    if families!=set(range(8)):
        errors.append({'expected_family_ids_0_thru_7': sorted(families)})
    if len(displaced)<5:
        errors.append({'exploded_scene_missing_family_separation':dict(displaced)})
    return {'passed':not errors,'errors':errors,'scene_objects':dict(zip([s.name for s in scenes],map(len,buckets))),
            'unique_module_types':len(ids),'instances_in_assembly':len(assembled), 'identical_mesh_datablocks':len(mesh_part_map),
            'assembly_by_part':ids,'instances_by_family':{FAMILY_NAMES[i]:sum(o.get('family')==i for o in assembled) for i in range(8)},
            'exploded_movement_m_by_family':{FAMILY_NAMES[i]:vec(extent[i]) for i in extent}}, assembled


def measure_opening(items):
    errors=[];widths=[];heads=[]
    for y in (DOOR_Y-.035, DOOR_Y, DOOR_Y+.035):
        for z in (.35,1.15,1.75,2.55):
            origin=(0,y,z); l=ray(items,origin,(-1,0,0));r=ray(items,origin,(1,0,0))
            if not l or not r:
                errors.append({'missing_jamb_ray_hit':[y,z]});continue
            width=l[0]+r[0]
            widths.append({'y_m':round(y,3),'z_m':z,'width_m':round(width,5),'inner_x_m':vec((l[1].x,r[1].x)),'hits':[l[2].pid,r[2].pid]})
            if abs(width-2.40)>.012 or max(abs(l[1].x+1.20),abs(r[1].x-1.2))>.012 or l[2].pid!='door_jamb' or r[2].pid!='door_jamb':
                errors.append({'jamb_aperture_mismatch':[y,z]})
        for x in (-.9,0,.9):
            up=ray(items,(x,y,.03),(0,0,1));h=up[1].z if up else None
            heads.append({'x_m':x,'y_m':round(y,3),'header_underside_z_m':None if h is None else round(h,5),'hit':up[2].pid if up else None})
            if h is None or abs(h-3.15)>.015 or up[2].pid!='door_header':
                errors.append({'header_height_mismatch':[x,y,h]})
    return {'passed':not errors,'errors':errors,'reference_z_m':0.,'lateral_cross_sections':widths,'header_sections':heads}


def columns(items):
    shafts=sorted([item for item in items if item.pid=='timber_column'],key=lambda item:item.center.x)
    result=[]
    for shaft in shafts:
        # Mid-height ray cross-section is independent of mesh origin / object pivots.
        lo=ray([shaft],(-8.,0.,2.),(1,0,0),16.);hi=ray([shaft],(8.,0.,2.),(-1,0,0),16.)
        xmid=(lo[1].x+hi[1].x)/2 if lo and hi else None
        result.append({'axis_x_m':round(xmid,5) if xmid is not None else None,'aabb_center_y_m':round(shaft.center.y,5),
                       'top_z_m':round(shaft.high.z,5),'bottom_z_m':round(shaft.low.z,5),'part_id':shaft.pid})
    values=[entry['axis_x_m'] for entry in result]
    passed=len(shafts)==2 and all(x is not None and abs(x-expected)<=.008 for x,expected in zip(values,(-1.69,1.69)))
    return {'passed':passed,'shafts':result,'measured_axis_spacing_m':round(values[1]-values[0],5) if len(values)==2 and None not in values else None}


def bearing_samples(upper,lower):
    # Independently measure upper underside and lower top on a shared vertical
    # line. Sampling only the actual overlapping XY footprint avoids reporting
    # false contact where a curved, hollow or profiled piece has an empty corner.
    xmin=max(upper.low.x,lower.low.x);xmax=min(upper.high.x,lower.high.x)
    ymin=max(upper.low.y,lower.low.y);ymax=min(upper.high.y,lower.high.y)
    if xmin>=xmax or ymin>=ymax:
        return []
    contacts=[]
    for k in (.08,.25,.5,.75,.92):
        for j in (.08,.25,.5,.75,.92):
            x=xmin+(xmax-xmin)*k;y=ymin+(ymax-ymin)*j
            top=lower.bvh.ray_cast((x,y,lower.high.z+.05),(0,0,-1),lower.high.z-lower.low.z+.15)[0]
            underside=upper.bvh.ray_cast((x,y,upper.low.z-.05),(0,0,1),upper.high.z-upper.low.z+.15)[0]
            if top is not None and underside is not None:
                contacts.append((underside.z-top.z,x,y))
    return contacts


def contact_summary(upper,lower_items):
    candidates=[]
    for lower in lower_items:
        if lower.low.z > upper.high.z or upper.low.z - lower.high.z > .25:
            continue
        for gap,x,y in bearing_samples(upper,lower):
            candidates.append((gap,lower,x,y))
    if not candidates:
        return None
    near=min(candidates,key=lambda a:abs(a[0]))
    # A small negative separation is an interlocking joint. Do not count a
    # deep cross-through or a neighbour close in XY but on another storey.
    crossing=any(-.12<=gap<=.018 for gap,*_ in candidates)
    return {'supported':crossing,'nearest_interface_gap_m':round(near[0],5),
            'lower_part':near[1].pid,'at_xy_m':vec(near[2:4])}


def camera_framing(scenes):
    # Use the loaded scene's camera and evaluated world matrices, independently
    # of the construction script. Test actual vertices, not object origins.
    results={}
    for scene in scenes:
        bpy.context.window.scene=scene
        scene.view_layers[0].update()
        dg=bpy.context.evaluated_depsgraph_get()
        camera=scene.camera.evaluated_get(dg)
        r=scene.render
        projection=np.asarray(camera.calc_matrix_camera(dg,x=r.resolution_x,y=r.resolution_y,
                                scale_x=r.pixel_aspect_x,scale_y=r.pixel_aspect_y))
        view=np.asarray(camera.matrix_world.inverted()); local_vertices={}
        corners=[]; violations=[]; total=0
        for obj in scene.objects:
            if obj.type!='MESH' or 'part_id' not in obj or obj.hide_render:
                continue
            ob=obj.evaluated_get(dg); data=ob.data; key=data.as_pointer()
            if key not in local_vertices:
                coords=np.empty(len(data.vertices)*3,dtype=np.float32)
                data.vertices.foreach_get('co',coords)
                local_vertices[key]=np.c_[coords.reshape(-1,3),np.ones(len(data.vertices))]
            verts=local_vertices[key]; total+=len(verts)
            viewspace=verts @ (view @ np.asarray(ob.matrix_world)).T
            clipspace=viewspace @ projection.T
            ndc=clipspace[:,:3]/clipspace[:,3,None]
            uv=ndc[:,:2]*.5+.5; depth=-viewspace[:,2]
            left,right=uv[:,0].min(),uv[:,0].max();bottom,top=uv[:,1].min(),uv[:,1].max()
            near,far=depth.min(),depth.max()
            corners.append((left,right,bottom,top,near,far))
            if min(left,1-right,bottom,1-top)<-1e-6 or near<camera.data.clip_start or far>camera.data.clip_end:
                violations.append(ob.name)
        if not corners:
            results[scene.name]={'passed':False,'error':'no visible component vertices'};continue
        bounds=np.asarray(corners)
        margins=[bounds[:,0].min(),1-bounds[:,1].max(),bounds[:,2].min(),1-bounds[:,3].max()]
        keys=('left','right','bottom','top'); px=r.resolution_percentage/100
        results[scene.name]={'passed':not violations,'native_camera':camera.name,'tested_instances':len(corners),
           'tested_vertices_including_instances':total,'native_render_px':[round(r.resolution_x*px),round(r.resolution_y*px)],
           'minimum_frame_margin_percent':{k:round(m*100,3) for k,m in zip(keys,margins)},
           'margin_px':{k:round(m*dim*px,1) for k,m,dim in zip(keys,margins,(r.resolution_x,r.resolution_x,r.resolution_y,r.resolution_y))},
           'actual_depth_range_m':vec((bounds[:,4].min(),bounds[:,5].max())),
           'camera_clip_range_m':vec((camera.data.clip_start,camera.data.clip_end)),'parts_outside_camera':violations}
    return {'passed':all(result['passed'] for result in results.values()),'scenes':results}


def main():
    p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True)
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    src=Path(bpy.data.filepath)
    scenes=[unique_scene(prefix) for prefix in ('01','02','03')]
    # Set the active scene before evaluating matrices from each native scene.
    matrices={}
    for scene in scenes:
        bpy.context.window.scene=scene
        scene.view_layers[0].update()
        dg=bpy.context.evaluated_depsgraph_get()
        matrices.update({o.name:o.evaluated_get(dg).matrix_world.copy() for o in scene.objects})
    structural,assembled=structure(scenes,matrices)
    bpy.context.window.scene=scenes[0]
    items=face_geometry(assembled)
    results={'inventory_and_reuse':structural,'south_opening':measure_opening(items),'column_axes':columns(items),
             'bearing_and_roof':verify_contacts(items),'native_camera_framing':camera_framing(scenes)}
    report={'passed':all(s['passed'] for s in results.values()),'blend':src.name,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),
            'blender':bpy.app.version_string,'units':'metres','checks':results}
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print('BAY QA',report['passed'],str(args.out), [(k,v['passed']) for k,v in results.items()]);
    if not report['passed']:
        raise RuntimeError('Geometry checks failed; see output for details')


# Contact checks are kept independent from the scripts that produce the geometry.
def verify_contacts(items):
    errors=[]; readings=[]
    families={i:[item for item in items if item.family==i] for i in range(8)}
    columns=families[1]; stones=families[0]; brackets=families[3];purlins=families[4]
    for shaft in [item for item in columns if item.pid=='timber_column']:
        bearing=contact_summary(shaft,stones);readings.append({'upper':shaft.name,'role':'column_to_base','bearing':bearing})
        if not bearing or not bearing['supported']:
            errors.append('shaft is separated from stone base: '+shaft.name)
    for ludou in [item for item in brackets if item.pid=='timber_ludou']:
        bearing=contact_summary(ludou,columns+families[2]);readings.append({'upper':ludou.name,'role':'bracket_to_column','bearing':bearing})
        if not bearing or not bearing['supported']:
            errors.append('bracket block is separated from column/beam: '+ludou.name)
    supports_by_id={
        'timber_cross_gong': {'timber_ludou'}, 'timber_huagong': {'timber_ludou','timber_cross_gong'},
        'timber_sheng': {'timber_huagong','timber_cross_gong','timber_tuofeng'},
        'timber_tuofeng': {'timber_huagong'}, 'timber_outer_gong': {'timber_sheng'},
        'timber_saddle': {'timber_outer_gong'},'timber_link': {'timber_sheng'},'timber_plinth': {'timber_foot'}}
    for part in items:
        allowable=supports_by_id.get(part.pid)
        if not allowable:
            continue
        bearing=contact_summary(part,[other for other in items if other.pid in allowable]);
        readings.append({'upper':part.name,'role':'profiled_timber_or_stone_interface','bearing':bearing})
        if not bearing or not bearing['supported']:
            errors.append('separated bearing joint: '+part.name)
    for purlin in purlins:
        for side in (-1,1):
            support=contact_summary(purlin,[item for item in brackets if side*item.center.x>0]);readings.append({'upper':purlin.name,'side':side,'role':'purlin_to_bracket','bearing':support})
            if not support or not support['supported']:
                errors.append('purlin lacks supporting seat on '+str(side)+' side: '+purlin.name)
    seat_rows=[]
    rafters=[o for o in families[5] if o.pid=='round_rafter']
    for rafter in rafters:
        for purlin in purlins:
            support=contact_summary(rafter,[purlin]);seat_rows.append({'upper':rafter.obj.get('instance_key'),'lower':purlin.obj.get('instance_key'),'bearing':support})
            if not support or not support['supported']:
                errors.append('rafter does not reach purlin: '+rafter.name)
    # Each transverse board must rest on all rafters, including the two edges.
    boards=[o for o in families[5] if o.pid=='roof_sheathing']
    board_joints=[]
    for board in boards:
        passed_count=0
        for rafter in rafters:
            support=contact_summary(board,[rafter])
            if support and support['supported']:
                passed_count+=1
            else:
                errors.append('board does not reach rafter: '+board.name+' / '+rafter.name)
        board_joints.append({'upper':board.obj.get('instance_key'),'supported_rafter_count':passed_count})
    tiles=families[6];parts=Counter(t.pid for t in tiles)
    if len(purlins)<2 or not brackets or not tiles or len(parts)<3:
        errors.append('missing purlins, bracket set or roof component types')
    roof_cover={}
    if tiles:
        # Sample the interior of the cut roof rather than its scalloped lower
        # lip. A visually continuous roof must return a tile for each vertical
        # line across the bay, including lines between adjacent tile axes.
        xmin=min(o.low.x for o in tiles)+.20; xmax=max(o.high.x for o in tiles)-.20
        ymin=min(o.low.y for o in tiles)+.16; ymax=max(o.high.y for o in tiles)-.16
        roof_z=max(o.high.z for o in tiles)+.15; missed=[]; cover_hits=Counter()
        for i in range(65):
            x=xmin+(xmax-xmin)*i/64
            for j in range(25):
                y=ymin+(ymax-ymin)*j/24
                found=ray(tiles,(x,y,roof_z),(0,0,-1),2.5)
                if found:
                    cover_hits[found[2].pid]+=1
                else:
                    missed.append([round(x,4),round(y,4)])
        roof_cover={'sample_count':65*25,'holes':len(missed),'first_missing_xy_m':missed[:10],
                    'x_range_m':vec((xmin,xmax)),'y_range_m':vec((ymin,ymax)),'exposed_tile_type_hits':dict(cover_hits)}
        if missed:
            errors.append('Open holes in sample grid inside the tiled roof')
    if any(obj.obj.hide_render or not obj.obj.data.polygons for obj in tiles+brackets+purlins):
        errors.append('hidden or empty part in roof/bracket assembly')
    return {'passed':not errors,'errors':errors,'physical_bearing_results':readings,'tile_instance_counts':dict(sorted(parts.items())),'roof_cover':roof_cover,'rafter_to_purlin_checks':seat_rows,'board_to_rafters_checks':board_joints}


if __name__=='__main__':
    main()
