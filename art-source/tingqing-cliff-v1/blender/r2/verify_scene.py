"""Independent Blender inspection of the south facade assembled into the R1 scene.

blender -b hall/out/tingqing-cliff-r2.blend -t 2 --python-exit-code 2 \
    -P hall/verify_scene.py -- --repo ./review-latest --out hall/out/scene-qa.json

Alternatively pass --baseline to a checkout's art-source/tingqing-cliff-v1/blender.
"""
import argparse
import collections
import hashlib
import importlib.util
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ORIGIN = np.array((0.6,24.65,15.0))
AXES = (.38,3.14,7.06,10.44,14.36,17.12)
UP,DOWN = (0,0,1),(0,0,-1)
WALK_FILES = ('model/check_walk.py','model/route_geometry.py','inputs/navigation/world.json')
REPO_PREFIX='art-source/tingqing-cliff-v1/blender'


def baseline_files(args,tmp):
    if args.baseline:
        root=args.baseline
        if not all((root/filename).is_file() for filename in WALK_FILES):
            raise RuntimeError('Incomplete R1 Blender source root: '+str(root))
    else:
        root=tmp
        for f in WALK_FILES:
            src=subprocess.run(['git','-C',str(args.repo),'show',f'{args.ref}:{REPO_PREFIX}/{f}'],capture_output=True,check=True).stdout
            (root/f).parent.mkdir(parents=True,exist_ok=True)
            (root/f).write_bytes(src)
    return root


def old_suite(root,output):
    worldpath=root/WALK_FILES[-1];source=root/WALK_FILES[0]
    spec=importlib.util.spec_from_file_location('walkcheck_r1_baseline',source)
    module=importlib.util.module_from_spec(spec)
    sys.path.insert(0,str(source.parent));spec.loader.exec_module(module)
    before=sys.argv[:];sys.argv=['blender','--','--world',str(worldpath),'--out',str(output)]
    try:
        module.main()
    except SystemExit as e:
        if not output.exists():
            raise RuntimeError('R1 route suite did not produce diagnostics') from e
    finally:
        sys.argv=before
    return json.loads(output.read_text()),module,json.loads(worldpath.read_bytes()),hashlib.sha256(source.read_bytes()).hexdigest()


def rr(v):
    return None if v is None else round(float(v),5)


class Part:
    def __init__(self,obj,coords,faces,datakey,fingerprint):
        self.name=obj.name; self.pid=obj.get('part_id',obj.name);self.family=obj.get('group');self.is_new=bool(obj.get('south_r2'))
        self.cut_boundaries=None
        if '_hip_cut_' in self.pid:
            edges=np.concatenate((faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]))
            incidence=np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)[1]
            self.cut_boundaries=int(np.count_nonzero(incidence==1))
        self.coords=coords;self.lo=coords.min(axis=0);self.hi=coords.max(axis=0);self.mid=(self.lo+self.hi)/2
        self.datakey=datakey;self.fingerprint=fingerprint
        self.profile_edges=None
        if (self.pid=='round_rafter' or 'rafter' in self.pid) and hasattr(obj.data,'edges'):
            self.profile_edges=np.empty(len(obj.data.edges)*2,dtype=np.int32)
            obj.data.edges.foreach_get('vertices',self.profile_edges);self.profile_edges=self.profile_edges.reshape(-1,2)
        self.mesh_name=obj.data.name;self.transform=tuple(np.asarray(obj.matrix_world).round(5).ravel())
        self.bvh=BVHTree.FromPolygons(coords.tolist(),faces.tolist(),all_triangles=True)


def local_geometry():
    dg=bpy.context.evaluated_depsgraph_get();parts=[]; cache={}
    for inst in dg.object_instances:
        ob=inst.object
        if ob.type not in ('MESH','CURVE','FONT','SURFACE') or ob.hide_render:
            continue
        m=np.asarray(inst.matrix_world,dtype=float); trans=m[:3,3]-ORIGIN
        bbox=np.asarray(ob.bound_box) @ m[:3,:3].T+trans
        lo,hi=bbox.min(axis=0),bbox.max(axis=0)
        if not ob.get('south_r2') and not ('问衡堂（议事厅）' in ob.name or '鎏金题字' in ob.name or ('问衡堂' in ob.name and '南门' in ob.name)):
            continue
        if hi[0]<-3 or lo[0]>21 or hi[1]<-5 or lo[1]>12 or hi[2]<-.7 or lo[2]>13:
            continue
        key=ob.data.as_pointer()
        if key not in cache:
            mesh=ob.to_mesh()
            try:
                if mesh is None or not len(mesh.polygons):continue
                mesh.calc_loop_triangles()
                coords=np.empty(len(mesh.vertices)*3,dtype=np.float32);mesh.vertices.foreach_get('co',coords)
                tris=np.empty(len(mesh.loop_triangles)*3,dtype=np.int32);mesh.loop_triangles.foreach_get('vertices',tris)
                coords=coords.reshape(-1,3);tris=tris.reshape(-1,3)
                digest=hashlib.sha256(coords.round(5).tobytes()+tris.tobytes()).hexdigest()
                cache[key]=(coords,tris,digest)
            finally:
                ob.to_mesh_clear()
        coords,tris,digest=cache[key];parts.append(Part(ob,coords@m[:3,:3].T+trans,tris,key,digest))
    return parts


def vertical(parts,x,y,zmin,zmax,down=False):
    origin=(x,y,zmax if down else zmin);direction=DOWN if down else UP;nearest=None
    for p in parts:
        if x<p.lo[0]-.0001 or x>p.hi[0]+.0001 or y<p.lo[1]-.0001 or y>p.hi[1]+.0001 or p.lo[2]>zmax or p.hi[2]<zmin:continue
        hit,n,idx,dist=p.bvh.ray_cast(origin,direction,zmax-zmin)
        if hit is not None and (nearest is None or dist<nearest[0]):nearest=(dist,hit,p)
    return nearest


def lateral(parts,origin,direction):
    x,y,z=origin;nearest=None
    for p in parts:
        if (direction[0] and (y<p.lo[1]-.0001 or y>p.hi[1]+.0001)) or (direction[1] and (x<p.lo[0]-.0001 or x>p.hi[0]+.0001)) or z<p.lo[2]-.001 or z>p.hi[2]+.001:continue
        hit,_,_,dist=p.bvh.ray_cast(origin,direction,5.)
        if hit is not None and (nearest is None or dist<nearest[0]): nearest=(dist,hit,p)
    return nearest


def r2_roster(parts):
    new=[p for p in parts if p.is_new];pieces=collections.defaultdict(list);dupes=collections.defaultdict(list)
    for p in new:
        pieces[p.pid].append(p);dupes[p.fingerprint,p.transform].append(p.name)
    duplicate_sets=[ns for ns in dupes.values() if len(ns)>1]
    multiple={k:sorted({p.mesh_name for p in ps}) for k,ps in pieces.items() if len({p.datakey for p in ps})>1}
    families={'fan_rafters':('_fan_rafters_',),'upper_rafters':('south_upper_rafters_',),
              'roof_boards':('_roof_boards_',),'individually_cut_tiles':('_hip_cut_pan_','_hip_cut_cover_')}
    atomic={};bad_pivots=[]
    for label,terms in families.items():
        members=[p for p in new if any(t in p.pid for t in terms)]
        for p in members:
            m=np.array(p.transform).reshape(4,4)[:3,3]-ORIGIN
            # A midpoint inside its part's bounds is suitable for replacing,
            # rotating or moving a single wing plank, tile or rafter.
            if np.any(m<p.lo-.025) or np.any(m>p.hi+.025):bad_pivots.append(p.pid)
        atomic[label]=len(members)
    cut=[p for p in new if p.cut_boundaries is not None]
    open_cuts=[{'part_id':p.pid,'open_edges':p.cut_boundaries} for p in cut if p.cut_boundaries]
    return {'pass':bool(new) and not duplicate_sets and not multiple and all(atomic.values()) and not bad_pivots and not open_cuts,
            'independent_cut_tile_meshes_checked':len(cut),'cut_tiles_with_open_edges':open_cuts,
            'individually_selectable_objects':atomic,'individual_pivots_outside_piece_bounds':bad_pivots,'new_instances':len(new),'new_part_ids':len(pieces),
            'new_mesh_datablocks':len({p.datakey for p in new}),'exact_duplicate_mesh_placements':duplicate_sets,
            'same_part_id_with_different_meshes':multiple,'repeated_part_ids':sum(len(ps)>1 for ps in pieces.values()),
            'count_by_part_id':{k:len(ps) for k,ps in sorted(pieces.items())}}


def door_measurements(parts):
    new=[p for p in parts if p.is_new];errors=[];sections=[];overhead=[];floor=[]
    jambs=[p for p in new if p.pid=='door_jamb']; headers=[p for p in new if p.pid=='door_header']
    if len(jambs)!=2 or len(headers)!=1:
        errors.append({'jamb_header_count':[len(jambs),len(headers)]})
    yc=np.mean([p.mid[1] for p in jambs]) if jambs else .11
    for y in (yc-.035,yc,yc+.035):
        for z in (.38,1.02,1.72,2.65):
            a=lateral(parts,(8.75,y,z),(-1,0,0));b=lateral(parts,(8.75,y,z),(1,0,0));width=a[0]+b[0] if a and b else None
            sections.append({'y_z_m':[rr(y),z],'width_m':rr(width),'hit':[a[2].pid if a else None,b[2].pid if b else None]})
            if width is None or abs(width-2.4)>.016 or a[2].pid!='door_jamb' or b[2].pid!='door_jamb':errors.append({'south_jamb_at_y_z_m':[rr(y),z,rr(width)]})
        for x in (7.70,8.0,8.75,9.5,9.8):
            f=vertical(parts,x,y,-.30,.20,down=True);h=vertical(parts,x,y,.22,5.0)
            height=h[1].z-f[1].z if h and f else None
            overhead.append({'xy_m':[x,rr(y)],'reference_floor_z_m':rr(f[1].z) if f else None,'underside_z_m':rr(h[1].z) if h else None,'actual_headroom_m':rr(height),'hit':h[2].pid if h else None})
            if not h or not f or abs(h[1].z-3.195)>.008 or height<3.149 or h[2].pid!='door_header':errors.append({'south_header_or_floor':[x,rr(y),rr(height)]})
    # Check the original east opening independently; the new facade must not
    # obstruct a resident arriving via the side porch.
    es=[]
    for x in (17.46,17.50,17.54):
        for z in (.40,1.1,1.70):
            a=lateral(parts,(x,4.90,z),(0,1,0)); b=lateral(parts,(x,4.90,z),(0,-1,0));w=a[0]+b[0] if a and b else None
            es.append({'x_z_m':[x,z],'width_m':rr(w),'hit':[a[2].pid if a else None,b[2].pid if b else None]})
            if w is None or abs(w-1.60)>.03:errors.append({'east_opening':[x,z,rr(w)]})
    porch=[]
    for a,b in zip(AXES,AXES[1:]):
        # Probe the porch above the physical front edging of all five bays,
        # including the two wings far outside the main navigation centreline.
        for fraction in (.25,.5,.75):
            x=a+(b-a)*fraction;y=-.28
            f=vertical(parts,x,y,-.38,.20,down=True);h=vertical(parts,x,y,.22,10.)
            d=h[1].z-f[1].z if f and h else None
            porch.append({'xy_m':[rr(x),y],'actual_clearance_m':rr(d),'overhead':h[2].pid if h else None})
            if d is None or d<1.75:errors.append({'porch_ground_or_headroom':[rr(x),y,rr(d)]})
    return {'pass':not errors,'errors':errors,'south_cross_sections':sections,'south_underside_and_floor':overhead,'east_cross_sections':es,'five_bay_front_porch_clearances':porch}


def profile_points(geometry,walk,world,parts):
    # The R1 legs use true support and body collision. Independently query the
    # new facade/retained hall triangles over the occupied volume of every
    # approach sample close to the hall, without qa_ignore or navigation tags.
    paths,routes=walk.itinerary(world);rows=[];errors=[]; srcs=collections.Counter();headroom=None
    for s,x,y,h,pid in walk.route_samples(paths,routes['left-council-interior']):
        lx=x-ORIGIN[0];ly=y-ORIGIN[1]
        if lx<-.6 or lx>18.1 or ly<-4.5 or ly>3.:continue
        centre=geometry.support(x,y,h)
        if not centre:errors.append({'missing_support_on_approach':rr(s)});continue
        feet=centre[0]-ORIGIN[2]
        samples=[]
        for dx,dy in walk.RINGS:
            hit=vertical(parts,lx+dx,ly+dy,feet+.222,feet+15)
            if not hit:continue
            d=hit[1].z-feet;name=hit[2].pid;srcs['r2' if hit[2].is_new else 'retained_R1']+=1
            if headroom is None or d<headroom['m']:headroom={'m':rr(d),'location_m':[rr(lx+dx),rr(ly+dy)],'object':name}
            if d<1.748:errors.append({'clearance_m':rr(d),'xy_m':[rr(lx+dx),rr(ly+dy)],'object':name})
            samples.append(d)
        rows.append({'s_m':rr(s),'local_xy_m':[rr(lx),rr(ly)],'min_architectural_headroom_m':rr(min(samples)) if samples else None})
    if headroom is None or headroom['m']<3.149:
        errors.append({'actual_approach_headroom_below_original_3_15m':headroom})
    return {'pass':bool(rows) and not errors,'errors':errors[:20],'stations':len(rows),'probes_per_station':len(walk.RINGS),
            'lowest_overhead':headroom,'hits_on_geometry':dict(srcs),'trace':rows}


def contacts(top,lower):
    xmin,ymin=np.maximum(top.lo[:2],lower.lo[:2]);xmax,ymax=np.minimum(top.hi[:2],lower.hi[:2])
    if xmin>xmax-1e-5 or ymin>ymax-1e-5:return []
    vals=[]
    for a in (.1,.25,.5,.75,.9):
        for b in (.1,.25,.5,.75,.9):
            x=xmin+(xmax-xmin)*a;y=ymin+(ymax-ymin)*b
            t=vertical([top],x,y,top.lo[2]-.02,top.hi[2]+.02);l=vertical([lower],x,y,lower.lo[2]-.02,lower.hi[2]+.02,True)
            if t and l:vals.append((t[1].z-l[1].z,x,y))
    return vals


def timber_joints(parts):
    new=[p for p in parts if p.is_new];errors=[];axes=[];interfaces=[]
    shafts=[p for p in new if 'column' in p.pid and p.lo[2]<1 and p.hi[2]>3.8]
    for x in AXES:
        matches=[p for p in shafts if abs(p.mid[0]-x)<.03 and abs(p.mid[1]-.35)<.03]
        if len(matches)!=1:errors.append({'expected_one_south_shaft_at':x,'observed':len(matches)});continue
        col=matches[0];left=lateral([col],(x-1,.35,2.),(1,0,0));right=lateral([col],(x+1,.35,2.),(-1,0,0));gx=(left[1].x+right[1].x)/2 if left and right else None
        axes.append({'x_m':rr(gx),'y_m':rr(col.mid[1]),'top_z_m':rr(col.hi[2]),'part':col.pid})
        if gx is None or abs(gx-x)>.012 or abs(col.hi[2]-4.10)>.012:errors.append({'shaft_axis_or_top_error':x})
    rules={'timber_plinth':['timber_foot'],'timber_ludou':[p.pid for p in shafts],'timber_cross_gong':['timber_ludou'],
           'timber_huagong':['timber_cross_gong','timber_ludou'],'timber_sheng':['timber_huagong','timber_cross_gong','timber_tuofeng'],
           'timber_tuofeng':['timber_huagong'],'timber_outer_gong':['timber_sheng'],'timber_saddle':['timber_outer_gong']}
    for col in shafts:rules[col.pid]=['timber_plinth']
    for top in new:
        ids=rules.get(top.pid)
        if not ids:continue
        gaps=[]
        for low in new:
            if low.pid not in ids or low.hi[2]<top.lo[2]-.15 or low.lo[2]>top.hi[2]:continue
            gaps.extend((abs(g),g,low.pid,x,y) for g,x,y in contacts(top,low))
        if not gaps:errors.append({'no_potential_support':top.name});continue
        _,gap,low,x,y=min(gaps)
        interfaces.append({'upper':top.pid,'lower':low,'gap_m':rr(gap),'xy_m':[rr(x),rr(y)]})
        if not (-.10<=gap<=.018):errors.append({'unsupported_timber':top.name,'gap_m':rr(gap)})
    return {'pass':not errors,'errors':errors,'south_axes':axes,'bearing_count':len(interfaces),'bearing_interfaces':interfaces}


def scarf_sections(parts):
    links=[p for p in parts if p.is_new and p.pid.startswith('south_link_')];seams=[];errors=[]
    for x in (3.59,7.51,10.89,14.81):
        observations=[]
        for delta in (-.06,0,.06):
            y=.35;col=[]
            for p in links:
                bot=vertical([p],x+delta,y,4.,5.);top=vertical([p],x+delta,y,4.,5.,True)
                if bot and top:col.append((bot[1].z,top[1].z,p.pid))
            col.sort()
            if len(col)!=2:
                errors.append({'scarf_x_m':x,'dx_m':delta,'halves':len(col)});continue
            gap=col[1][0]-col[0][1]
            observations.append({'dx_m':delta,'gap_m':rr(gap),'parts':[col[0][2],col[1][2]],'total_depth_m':rr(col[1][1]-col[0][0])})
            if abs(gap)>.003 or abs((col[1][1]-col[0][0])-.155)>.006:errors.append({'scarf_joint_gap_or_missing_depth':[x,delta,rr(gap)]})
        seams.append({'x_m':x,'measurements':observations})
    return {'pass':not errors,'errors':errors,'five_link_segments':len(links),'four_scarf_joint_sections':seams}


def roof_contacts(parts):
    new=[p for p in parts if p.is_new];purlins=[p for p in new if p.pid=='eave_purlin'];seats=[p for p in new if p.pid=='timber_saddle'];rafters=sorted([p for p in new if p.pid=='round_rafter'],key=lambda p:p.mid[0]);
    errors=[];bearings=[];raf=[]
    for seat in seats:
        hits=[]
        for beam in purlins:
            if abs(beam.mid[1]-seat.mid[1])>.20:continue
            gaps=contacts(beam,seat)
            if not gaps:continue
            g,x,y=min(gaps,key=lambda hit:abs(hit[0]));hits.append({'gap_m':rr(g),'xy_m':[rr(x),rr(y)]})
        bearings.append({'seat_xy_m':[rr(x) for x in seat.mid[:2]],'purlin_contacts':hits})
        if not hits or any(not(-.05<=h['gap_m']<=.015) for h in hits):errors.append({'seat_to_purlin_bearing':bearings[-1]})
    if len(seats)!=12 or len(purlins)!=10:errors.append({'required_twelve_seats_ten_purlin_lengths':[len(seats),len(purlins)]})
    # Verify central and outer rafter-to-purlin bearings independently from
    # the lower bracket joints. Report outer rafters that follow a raised wing.
    pads={p.pid:p for p in new if p.pid.startswith('south_rafter_seat_')}
    for i,r in enumerate(rafters,1):
        for end,y in [('front',-.25),('rear',.95)]:
            matching=[b for b in purlins if abs(y-b.mid[1])<.05]
            pad=pads.get(f'south_rafter_seat_{end}_{i:02d}')
            if pad:
                high=contacts(r,pad);low=[sample for beam in matching for sample in contacts(pad,beam)]
                if not high or not low:
                    errors.append({'missing_double_bearing_of_lifted_rafter':pad.pid});continue
                g,x,yy=min(high,key=lambda h:abs(h[0]));base_gap=min(low,key=lambda h:abs(h[0]))[0]
                raf.append({'rafter_x_m':rr(r.mid[0]),'purlin_y_m':y,'seat':pad.pid,'upper_gap_m':rr(g),'lower_gap_m':rr(base_gap),'xy_m':[rr(x),rr(yy)]})
                if not(-.05<=g<=.015 and -.05<=base_gap<=.015):errors.append({'pad_contact_error':raf[-1]})
            else:
                probes=[sample for beam in matching for sample in contacts(r,beam)]
                if not probes:errors.append({'rafter_missing_purlin_below':[r.name,y]});continue
                g,x,yy=min(probes,key=lambda h:abs(h[0]));raf.append({'rafter_x_m':rr(r.mid[0]),'purlin_y_m':y,'seat':'direct','gap_m':rr(g),'xy_m':[rr(x),rr(yy)]})
                if not(-.065<=g<=.020):errors.append({'rafter_purlin_bearing':raf[-1]})
    return {'pass':not errors,'errors':errors,'seat_count':len(seats),'purlin_count':len(purlins),'rafter_count':len(rafters),
            'seat_to_purlin':bearings,'rafter_samples':raf}


def hidden_rafters(parts):
    roofs=[p for p in parts if p.is_new and p.pid.endswith('_roof_bed')]
    poles=[p for p in parts if p.is_new and p.family=='檐椽与翼角扇椽']
    total=0;covered=0;raised=0;largest=None;offending=collections.Counter();outside=0;sampled_edges=0;raised_edges=0;edge_max=None
    def exposure(pole,x,y,z):
        deck=vertical(roofs,x,y,4.30,10.,True)
        if not deck:return None,None
        return z-deck[1].z,deck[2].pid
    for pole in poles:
        for x,y,z in pole.coords:
            total+=1;delta,bed=exposure(pole,x,y,z)
            if delta is None:outside+=1;continue
            covered+=1
            if delta>.020:raised+=1;offending[pole.pid]+=1
            if largest is None or delta>largest['protrusion_m']:
                largest={'protrusion_m':rr(delta),'xyz_m':[rr(x),rr(y),rr(z)],'rafter':pole.pid,'object':pole.name,'roof_bed':bed}
        if pole.profile_edges is None:continue
        segments=pole.coords[pole.profile_edges];lengths=np.linalg.norm(segments[:,1]-segments[:,0],axis=1)
        for j in np.flatnonzero(lengths>.15):
            a,b=segments[j];n=math.ceil(lengths[j]/.12)
            for k in range(1,n):
                x,y,z=a+(b-a)*(k/n);d,bed=exposure(pole,x,y,z);sampled_edges+=1
                if d is None:continue
                if d>.020:raised_edges+=1
                if edge_max is None or d>edge_max['protrusion_m']:
                    edge_max={'protrusion_m':rr(d),'xyz_m':[rr(x),rr(y),rr(z)],'object':pole.name,'roof_bed':bed}
    return {'pass':covered>0 and raised==0 and raised_edges==0,'tested_rafter_objects':len(poles),'total_rafter_vertices':total,
            'beneath_roof_plan':covered,'outside_roof_plan':outside,'vertex_exposures_over_20mm':raised,'max_difference':largest,
            'intermediate_rafter_edge_probes':sampled_edges,'edge_probe_exposures_over_20mm':raised_edges,'maximum_edge_difference':edge_max,
            'failures_by_part':dict(offending)}


def roof_continuity(parts):
    new=[p for p in parts if p.is_new and p.hi[2]>4.7]
    old=[p for p in parts if not p.is_new and '歇山顶' in p.name]
    old_skin=[p for p in old if any(k in p.name for k in ('筒瓦屋面','仰檐','檐椽封板','檐口压边','瓦垄','圆瓦当','瓦行收口','戗脊','飞檐戗首'))]
    old_all=[p for p in parts if not p.is_new];holes=[];errors=[];rows=[]
    roof_beds=[p for p in new if p.pid.endswith('_roof_bed')]
    old_shells=[p for p in old if '筒瓦屋面' in p.name]
    lower_bound=4.5;upper_bound=11.0
    def highest(pp,x,y):return vertical(pp,x,y,lower_bound,upper_bound,True)
    # Paired samples straddle the source center/ridge line under the retained
    # ridge and across both lower side planes. Compare actual covering skins,
    # not a coincident central ridge ornament that can mask missing substrate.
    for x in np.linspace(-.70,18.20,55):
        sy=4.9; off=.045; a=highest(new,x,sy-off);b=highest(old_skin,x,sy+off)
        if not a or not b:
            holes.append({'line':'R1/R2 cut','xy_m':[rr(x),sy],'south':bool(a),'north':bool(b)});continue
        dz=abs(a[1].z-b[1].z)
        rows.append({'section':'north-cut','xy_m':[rr(x),sy],'z_above_each_side_m':[rr(a[1].z),rr(b[1].z)],'top_change_m':rr(dz),'parts':[a[2].pid,b[2].pid]})
    # Locate the actual bent hip axes from the fine cap fillets on the saved
    # model. Their horizontal curvature and gable springing make a line from
    # the outer eave directly to the centre of the main ridge inaccurate.
    diagonals=[]
    for label in ('west','east'):
        item=next((p for p in new if p.pid==label+'_hip_fillet'),None)
        if not item:
            errors.append({'missing_hip_fillet':label});continue
        vs=item.coords[np.argsort(item.coords[:,1])]
        stations=np.split(vs,np.where(np.diff(vs[:,1])>.032)[0]+1)
        pts=np.asarray([v.mean(axis=0) for v in stations])
        if len(pts)<7:
            errors.append({'unresolved_hip_axis':label,'section_bands':len(pts)});continue
        for y in np.linspace(pts[1,1],pts[-2,1],18):
            i=max(0,min(len(pts)-2,np.searchsorted(pts[:,1],y)-1));di=pts[i+1,:2]-pts[i,:2]
            x=np.interp(y,pts[:,1],pts[:,0]);c=np.array((x,y));perp=np.array((-di[1],di[0]))/np.linalg.norm(di)
            diagonals.append((c,perp));hits=[]
            for off in (-.12,0,.12):
                q=c+perp*off;hit=highest(new,*q)
                if not hit:holes.append({'line':label+'-hip','xy_m':[rr(m) for m in q]})
                else:hits.append(hit)
            if len(hits)==3:
                rows.append({'section':label+'-hip','xy_m':[rr(m) for m in c],
                    'z_above_each_side_m':[rr(h[1].z) for h in hits],'top_change_m':rr(abs(hits[0][1].z-hits[2][1].z)),
                    'parts':[h[2].pid for h in hits]})
    # Clear out old visible south roof skins and original south-portal jambs.
    remnants=[p.name for p in old_skin if p.lo[1]<4.90-.002]
    stale_posts=[p.name for p in old_all if any(p.name.endswith(' · '+tag) for tag in ('收分木柱','覆盆方趺','石鼓础','南门抱框','南门门簪枋')) and p.lo[1]<1.20]
    if remnants or stale_posts:errors.append({'retained_duplicate_old_south_halves':remnants,'stale_original_column_or_jamb':stale_posts})
    if holes:errors.append({'sample_rays_without_cover':len(holes),'first':holes[:15]})
    if not new or not old_skin:errors.append('No roof skin in one half')
    large=[r for r in rows if r['top_change_m']>(.29 if r['section']=='north-cut' else .42)]
    if large:errors.append({'height_jump_between_neighbouring_upper_surfaces':large[:8]})
    transverse_count=0; interior_misses=[]; backing_misses=[]; unflashed=[]
    finished_skin=[p for p in new if p.pid in ('pan_tile','barrel_tile','drip_pan','round_tile_end') or any(t in p.pid for t in ('_hip_cut_','_swept_hip','_roof_bed'))]
    # At each location on the cut, check the strip *between* the paired rays
    # as well: the two opposite faces can both exist despite a thin gap.
    for x in np.linspace(-.70,18.20,55):
        for y in np.linspace(4.855,4.945,19):
            transverse_count+=1
            if not highest(finished_skin+old_skin,x,y):interior_misses.append([rr(x),rr(y)])
            if not highest(roof_beds+old_shells,x,y):backing_misses.append([rr(x),rr(y)])
    for c,perp in diagonals:
        for off in np.linspace(-.12,.12,25):
            q=c+perp*off;transverse_count+=1
            if not highest(finished_skin,*q):interior_misses.append([rr(m) for m in q])
            if not highest(roof_beds,*q):backing_misses.append([rr(m) for m in q])
    capped=[]
    for x,y in backing_misses:
        cap=highest(finished_skin+old_skin,x,y)
        if cap:
            capped.append({'xy_m':[rr(x),rr(y)],'cover':cap[2].pid})
        else:unflashed.append([rr(x),rr(y)])
    if unflashed:errors.append({'uncapped_substrate_gap_or_edge':unflashed[:15]})
    if interior_misses:errors.append({'uncovered_points_within_seam_cross_sections':len(interior_misses),'first':interior_misses[:10]})
    by_section={}
    for name in ('north-cut','west-hip','east-hip'):
        vals=[r['top_change_m'] for r in rows if r['section']==name]
        by_section[name]={'complete_cross_sections':len(vals),'max_top_surface_change_m':rr(max(vals)) if vals else None}
    return {'pass':not errors,'errors':errors,'method':'Downward rays on both sides of the R1/R2 seam and three rays across each hip. Upper-surface differences include tile ridges and cappings.',
            'old_south_roof_remnants':remnants,'stale_original_column_or_jamb':stale_posts,'sections':by_section,'missing_points':holes,'samples':rows,
            'dense_seam_probes':transverse_count,'uncovered_seam_points':interior_misses,'covered_joints_or_eave_overhangs_without_continuous_substrate':capped,'uncapped_substrate_points':unflashed}


def main():
    ap=argparse.ArgumentParser();ap.add_argument('--out',type=Path,required=True);ap.add_argument('--walk-out',type=Path)
    ap.add_argument('--baseline',type=Path);ap.add_argument('--repo',type=Path);ap.add_argument('--ref',default='HEAD');args=ap.parse_args(sys.argv[sys.argv.index('--')+1:])
    if not args.baseline and not args.repo:ap.error('pass --baseline or --repo')
    args.out.parent.mkdir(parents=True,exist_ok=True);wout=args.walk_out or args.out.with_name('walk-check.json')
    print('Running pinned R1 route checks...',flush=True)
    with tempfile.TemporaryDirectory(prefix='wenheng-r2-walk-') as tmp:
        root=baseline_files(args,Path(tmp));r1,walk,world,script_sha=old_suite(root,wout)
        paths,routes=walk.itinerary(world);geom=walk.Geometry(paths,routes)
        parts=local_geometry();print('Hall geometries',len(parts),'new',sum(p.is_new for p in parts),flush=True)
        results={'R1_route_suite':{'pass':r1['pass'],'report':wout.name,'check_walk_sha256':script_sha,
            'source_world_sha256':r1['source_world_sha256'],'body_height_m':r1['test']['standing_height_m'],'radius_m':r1['test']['body_radius_m'],
            'method':'Original suite tests tagged floor support and all eligible scene obstacle triangles with body sweeps and overhead rays.',
            'legs':{k:{key:s[key] for key in ('pass','stations','distance_xy_m','minimum_overhead','failure_counts')} for k,s in r1['legs'].items()},
            'cross_sections':r1['measured_cross_sections'],'fork':{key:r1['shared_fork_horizontal_stone_landing'][key] for key in ('pass','max_level_difference_m','source_turn_degrees_from_maple_arrival_positive_left')}},
            'entry_route_against_visible_architecture':profile_points(geom,walk,world,parts),'doors':door_measurements(parts),
            'repeatability_and_duplicates':r2_roster(parts),'column_grid_and_contacts':timber_joints(parts),'upper_link_scarfs':scarf_sections(parts),'roof_bearings':roof_contacts(parts),'wood_exposure_over_roof':hidden_rafters(parts),'roof_corners_and_retained_cut':roof_continuity(parts)}
    sha=hashlib.sha256(Path(bpy.data.filepath).read_bytes()).hexdigest()
    result={'pass':all(v['pass'] for v in results.values()),'scene':Path(bpy.data.filepath).name,'blend_sha256':sha,'units':'m','hall_southwest_origin_world_m':ORIGIN.tolist(),'checks':results}
    args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('R2 QA',result['pass'],[(k,v['pass']) for k,v in results.items()],args.out,flush=True)
    if not result['pass']:raise RuntimeError('R2 QA failed; see the per-check diagnostics')


if __name__=='__main__':main()
