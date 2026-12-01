"""Verify the two approach walks against evaluated Blender geometry (metres).

blender -b stage.blend --python-exit-code 1 -P check_walk.py -- \
    --world ../navigation/world.json --out walk-check.json
"""
import argparse
import hashlib
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from route_geometry import nearest_height

SPACING = 0.10
BODY_RADIUS = 0.32
BODY_HEIGHT = 1.75
MAX_STEP = 0.22
FOOTPRINT_RELIEF = 0.34
DESIGN_TOL = 0.21
FORWARD = (0, 0, 1)
DOWN = (0, 0, -1)
RINGS = [(0., 0.)] + [
    (r * math.cos(i * math.tau / count), r * math.sin(i * math.tau / count))
    for r, count in [(0.16, 4), (0.28, 8), (BODY_RADIUS, 8)] for i in range(count)
]


def xy(u, v):
    return (u - 2048) * .05, (1536 - v) * .05


def source_xy(x, y):
    return [round(x / .05 + 2048, 2), round(1536 - y / .05, 2)]


def itinerary(world):
    paths = {p['id']: p for p in world['paths']}
    guest = world['councilApproaches']['guest']
    fork = world['eastFork']
    prefix = guest['pathIds'][:guest['pathIds'].index(fork['arms']['north']['edge'])]
    north = guest['pathIds'][len(prefix):]
    south_door = guest['points'][-1]
    paths['inside-council'] = {'id': 'inside-council', 'points': [south_door, [south_door[0], south_door[1] - 36]]}
    return paths, {
        'gate-maple-shared-fork': prefix,
        'left-council-interior': north + ['inside-council'],
        'straight-bamboo-court': fork['voyages']['east']['pathIds'],
    }


def route_samples(paths, ids):
    distance = 0.
    previous_uv = None
    samples = []
    for pid in ids:
        path = paths[pid]
        points = path['points']
        if previous_uv is not None and previous_uv != points[0]:
            if previous_uv == points[-1]:
                points = list(reversed(points))
            else:
                raise ValueError(f'Disconnected source segments around {pid}')
        for a, b in zip(points, points[1:]):
            length = math.dist(a, b) * .05
            steps = math.ceil(length / SPACING)
            for j in range(0 if not samples else 1, steps+1):
                t = j / steps
                u = a[0] * (1-t) + b[0]*t
                v = a[1] * (1-t) + b[1]*t
                z = 15.015 if pid == 'inside-council' else nearest_height(path, u, v)[1]
                x, y = xy(u, v)
                samples.append((distance + t*length, x, y, z, pid))
            distance += length
        previous_uv = points[-1]
    return samples


def intersect_box(a, b):
    return a[0] <= b[2] and a[2] >= b[0] and a[1] <= b[3] and a[3] >= b[1]


class Geometry:
    """One BVH for the visible corridor, one for tagged supporting surfaces."""
    def __init__(self, paths, routes):
        corridor_boxes = []
        for pid in sorted({p for ids in routes.values() for p in ids}):
            points = [xy(*point) for point in paths[pid]['points']]
            for a,b in zip(points, points[1:]):
                corridor_boxes.append((min(a[0],b[0])-1, min(a[1],b[1])-1,
                                       max(a[0],b[0])+1, max(a[1],b[1])+1))
        for a,b,_,_ in section_specs(paths).values():
            x,y=xy((a[0]+b[0])/2,(a[1]+b[1])/2)
            corridor_boxes.append((x-4,y-4,x+4,y+4))
        verts, polygons, floors, owners, floor_owners = [], [], [], [], []
        self.names = []
        evaluated = bpy.context.evaluated_depsgraph_get()
        for item in evaluated.object_instances:
            obj = item.object
            if obj.type not in {'MESH','CURVE','FONT','SURFACE','META'} or obj.hide_render or obj.get('qa_ignore') or obj.get('collision_disabled'):
                continue
            mat = np.asarray(item.matrix_world, dtype=np.float64)
            bound = np.asarray(obj.bound_box) @ mat[:3,:3].T + mat[:3,3]
            lo, hi = bound.min(axis=0), bound.max(axis=0)
            cand = [b for b in corridor_boxes if intersect_box((lo[0],lo[1],hi[0],hi[1]), b)]
            if not cand:
                continue
            mesh = obj.to_mesh()
            if mesh is None:
                continue
            try:
                mesh.calc_loop_triangles()
                if not len(mesh.loop_triangles):
                    continue
                coords = np.empty(len(mesh.vertices)*3, dtype=np.float32)
                mesh.vertices.foreach_get('co', coords)
                coords = coords.reshape(-1,3) @ mat[:3,:3].T + mat[:3,3]
                tris = np.empty(len(mesh.loop_triangles)*3, dtype=np.int32)
                mesh.loop_triangles.foreach_get('vertices', tris)
                tris = tris.reshape(-1,3)
                if len(tris) > 40:
                    corners = coords[tris]
                    low, high = corners.min(axis=1), corners.max(axis=1)
                    keep = np.zeros(len(tris), dtype=bool)
                    for x0, y0, x1, y1 in cand:
                        keep |= (low[:,0] <= x1) & (low[:,1] <= y1) & (high[:,0] >= x0) & (high[:,1] >= y0)
                    tris = tris[keep]
                if not len(tris):
                    continue
                used, idx = np.unique(tris.ravel(),return_inverse=True)
                idx = (idx.reshape(-1,3) + len(verts)).tolist()
                verts.extend(coords[used].tolist())
                owner = len(self.names)
                self.names.append(obj.name)
                polygons.extend(idx)
                owners.extend([owner]*len(idx))
                if obj.get('walk_surface'):
                    floors.extend(idx)
                    floor_owners.extend([owner]*len(idx))
            finally:
                obj.to_mesh_clear()
        if not floors:
            raise RuntimeError('No walk_surface meshes in the model corridor')
        self.bvh = BVHTree.FromPolygons(verts, polygons, all_triangles=True)
        self.floor_bvh = BVHTree.FromPolygons(verts, floors, all_triangles=True)
        self.verts = verts
        self.triangles = polygons
        self.owners = owners
        self.floor_owners = floor_owners
        self.floor_triangles = len(floors)

    def support(self,x,y,hint):
        top = hint + FOOTPRINT_RELIEF + .05
        hit,normal,index,_ = self.floor_bvh.ray_cast((x,y,top), DOWN, 1.5)
        if hit is None:
            return None
        original_height = hit.z
        # Trace through tiny coincident bevels at paving intersections until the
        # joint's flat bearing course is reached; a real steep face cannot use an
        # arbitrary lower platform, because the whole search is limited to 4 cm.
        for _ in range(8):
            if abs(normal.z) >= .70:
                break
            remaining = .04 - (original_height - hit.z)
            if remaining <= 0:
                return None
            hit, normal, index, _ = self.floor_bvh.ray_cast((x,y,hit.z-.0001), DOWN, remaining)
            if hit is None:
                return None
        else:
            return None
        return original_height, self.names[self.floor_owners[index]]

    def headroom(self,x,y,feet):
        hit,_,index,_ = self.bvh.ray_cast((x,y,feet+MAX_STEP+.001),FORWARD,1000.)
        if hit is not None:
            return hit.z-feet, self.names[self.owners[index]]
        return None

    def swept_blockers(self,x0,y0,z0,x1,y1,z1):
        if abs(z1-z0) > .04 and abs(z1-z0) <= MAX_STEP+.002:
            # A stair walker can lift before transferring weight across the lip.
            # Sweep the body upright through the vertical lift / horizontal
            # advance (reverse for descent). Low-headroom hazards are still hit.
            high = max(z0,z1)
            low_x,low_y = (x0,y0) if z0 < z1 else (x1,y1)
            vertical = self.sweep_prism(low_x,low_y,min(z0,z1),low_x,low_y,high)
            horizontal = self.sweep_prism(x0,y0,high,x1,y1,high)
            return sorted(set(vertical) | set(horizontal))
        return self.sweep_prism(x0,y0,z0,x1,y1,z1)

    def sweep_prism(self,x0,y0,z0,x1,y1,z1):
        # A segment of the walk sweeps an upright cylinder. Expand height over both
        # measured treads, then intersect the XY capsule with clipped triangles.
        # The low 22 cm can cross a single legal riser. Sole support is checked apart.
        bottom = min(z0,z1)+MAX_STEP+.005
        top = max(z0,z1)+BODY_HEIGHT
        centre = ((x0+x1)/2,(y0+y1)/2,(bottom+top)/2)
        bound = math.hypot((top-bottom)/2, math.hypot(x1-x0,y1-y0)/2 + BODY_RADIUS)+.001
        found = set()
        for _,_,i,_ in self.bvh.find_nearest_range(centre,bound):
            owner = self.owners[i]
            if owner in found:
                continue
            tri = [self.verts[j] for j in self.triangles[i]]
            if max(v[2] for v in tri) <= bottom or min(v[2] for v in tri) >= top:
                continue
            poly = height_clip(height_clip(tri,bottom,1),top,-1)
            if poly and capsule_hits(poly,(x0,y0),(x1,y1),BODY_RADIUS):
                found.add(owner)
        if found and abs(z1-z0) > .013 and (x0!=x1 or y0!=y1):
            # A coarse, constant-low envelope at a step would reach the *next*
            # tread after the actor has already risen. Bound the linearly rising
            # motion with smaller swept prisms only where that bound intersects.
            mid = ((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
            return sorted(set(self.sweep_prism(x0,y0,z0,*mid)) |
                          set(self.sweep_prism(*mid,x1,y1,z1)))
        return [self.names[i] for i in sorted(found)]


def height_clip(poly,z,sign):
    if not poly:
        return []
    out = []
    a = poly[-1]
    for b in poly:
        a_side,b_side = (a[2]-z)*sign >= 0, (b[2]-z)*sign >= 0
        if a_side != b_side:
            t = (z-a[2])/(b[2]-a[2])
            out.append((a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),z))
        if b_side:
            out.append(b)
        a = b
    return out


def cross(a,b,p):
    return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])


def point_seg2(p,a,b):
    dx,dy = b[0]-a[0],b[1]-a[1]
    den = dx*dx+dy*dy
    t = min(1., max(0., ((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)) if den else 0.
    return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2


def capsule_hits(poly,a,b,r):
    r2 = r*r
    signs = []
    c = poly[-1]
    for d in poly:
        ac,bc = cross(c,d,a), cross(c,d,b)
        if ac*bc < 0 and cross(a,b,c)*cross(a,b,d) < 0:
            return True
        if min(point_seg2(a,c,d),point_seg2(b,c,d),point_seg2(c,a,b),point_seg2(d,a,b)) <= r2:
            return True
        signs.append(ac)
        c = d
    # A lies strictly within the projected convex polygon. Strictness avoids
    # classifying an infinitely distant collinear degenerate face as containing A.
    return min(signs) >= -1e-10 and max(signs) > 1e-10 or max(signs) <= 1e-10 and min(signs) < -1e-10


def run_route(geometry,samples):
    counts = Counter()
    first = {}
    support_names = set()
    min_clear = None
    max_step = max_relief = max_error = 0.
    previous = None
    trace = []
    def fail(reason,obj=''):
        key = reason + (' / '+obj if obj else '')
        counts[key] += 1
        if key not in first:
            first[key] = {'s_m':round(s,3),'source_uv':source_xy(x,y),'segment':pid,'floor_hint_m':round(zref,3)}
    for i,(s,x,y,zref,pid) in enumerate(samples):
        centre = geometry.support(x,y,zref)
        if not centre:
            fail('missing_centre_support')
            previous = None
            continue
        floor,name = centre
        support_names.add(name)
        err = abs(floor-zref)
        max_error = max(max_error,err)
        if err > DESIGN_TOL:
            fail('floor_outside_expected_profile',name)
        for dx,dy in RINGS:
            support = geometry.support(x+dx,y+dy,zref) if dx or dy else centre
            if support is None:
                fail('unsupported_footprint')
                continue
            relief = abs(floor-support[0])
            max_relief = max(max_relief,relief)
            if relief > FOOTPRINT_RELIEF+.001:
                fail('drop_or_ledge_under_footprint',support[1])
            ceiling = geometry.headroom(x+dx,y+dy,support[0])
            if ceiling and (min_clear is None or ceiling[0] < min_clear['m']):
                min_clear = {'m':ceiling[0], 'object':ceiling[1], 'source_uv':source_xy(x+dx,y+dy)}
            if ceiling and ceiling[0] < BODY_HEIGHT-.002:
                fail('insufficient_headroom',ceiling[1])
        start = previous or (x,y,floor)
        dz = abs(floor - start[2])
        max_step = max(max_step,dz)
        if dz > MAX_STEP+.002:
            fail('excessive_step_between_centres',name)
        for name in geometry.swept_blockers(*start,x,y,floor):
            fail('body_intersection',name)
        if i%10==0 or i==len(samples)-1:
            trace.append([round(s,2),*source_xy(x,y),round(floor,3)])
        previous = (x,y,floor)
    if min_clear:
        min_clear['m'] = round(min_clear['m'],4)
    return {'pass':not counts,'distance_xy_m':round(samples[-1][0],3), 'stations':len(samples),
            'source_uv_from':source_xy(*samples[0][1:3]), 'source_uv_to':source_xy(*samples[-1][1:3]),
            'max_adjacent_floor_change_m':round(max_step,4), 'max_footprint_relief_m':round(max_relief,4),
            'max_centre_design_error_m':round(max_error,4), 'minimum_overhead':min_clear,
            'first_failure_by_kind_and_object':first,'failure_counts':dict(counts),
            'centre_floor_objects':sorted(support_names),'trace_s_m_u_v_measured_z_m':trace}


def section_specs(paths):
    bridge=paths['east-inlet-span']; stair=paths['east-rise-council-front']
    gate=paths['inside-council']['points'][0]
    return {
        'bridge_midspan':(*bridge['points'][2:4],bridge,3.1),
        'council_bent_stair':(*stair['points'][4:6],stair,2.3),
        'council_south_door':((gate[0],gate[1]+1),(gate[0],gate[1]-1),None,1.8),
    }


def measure_sections(paths,geometry):
    results={}; increment=.025
    for key,(a,b,path,limit) in section_specs(paths).items():
        u,v=(a[0]+b[0])/2,(a[1]+b[1])/2
        x,y=xy(u,v); dx,dy=b[0]-a[0],a[1]-b[1]; l=math.hypot(dx,dy)
        nx,ny=-dy/l,dx/l
        hint=nearest_height(path,u,v)[1] if path else 15.03
        def stand(px,py):
            centre=geometry.support(px,py,hint)
            if not centre:
                return None,'unsupported_sole'
            feet=centre[0]
            for sx,sy in RINGS:
                sole=geometry.support(px+sx,py+sy,hint)
                if not sole or abs(sole[0]-feet)>FOOTPRINT_RELIEF+.001:
                    return None,'unsupported_sole'
            return feet,None
        origin,reason=stand(x,y)
        if origin is not None:
            blocked=geometry.swept_blockers(x,y,origin,x,y,origin)
            reason=blocked[0] if blocked else None
        sides=[]
        for sign in (1,-1):
            px,py,pz=x,y,origin;travel=0.;first_barrier=reason
            if not first_barrier:
                for k in range(1,int(limit/increment)+1):
                    d=k*increment;qx,qy=x+sign*nx*d,y+sign*ny*d
                    qz,first_barrier=stand(qx,qy)
                    if first_barrier:
                        break
                    barriers=geometry.swept_blockers(px,py,pz,qx,qy,qz)
                    if barriers:
                        first_barrier=barriers[0]
                        break
                    travel=d;px,py,pz=qx,qy,qz
            sides.append({'centre_travel_m':round(travel,3),'first_limit':first_barrier or 'probe_range_limit'})
        band=sum(item['centre_travel_m'] for item in sides)
        results[key]={'pass':not reason,'source_uv':[u,v],'offset_step_m':increment,'tested_body_diameter_m':BODY_RADIUS*2,
            'reachable_center_band_m':round(band,3),'demonstrated_occupied_span_m':round(band+2*BODY_RADIUS,3) if not reason else 0.,
            'left_right_limits':sides}
    return results


def verify_fork(world,geometry):
    voyages = world['eastFork']['voyages']
    base = xy(*voyages['west']['points'][0]); probes = []
    for arm in ['west','north','east']:
        first_end = xy(*voyages[arm]['points'][1]); length = math.dist(base,first_end)
        dx,dy = (first_end[0]-base[0])/length,(first_end[1]-base[1])/length
        for distance in (0.,.25,.5,.75,1.):
            x,y = base[0]+distance*dx,base[1]+distance*dy
            support = geometry.support(x,y,8.045)
            probes.append({'arm':arm,'distance_from_common_point_m':distance,'source_uv':source_xy(x,y),
                           'z_m':None if not support else round(support[0],4), 'object':None if not support else support[1]})
    levels = [p['z_m'] for p in probes if p['z_m'] is not None]
    spread = max(levels)-min(levels) if levels else None
    west=xy(*voyages['west']['points'][1])
    incoming=math.atan2(base[1]-west[1],base[0]-west[0]); headings={}
    for arm in ('north','east'):
        next_point=xy(*voyages[arm]['points'][1]); angle=math.atan2(next_point[1]-base[1],next_point[0]-base[0])
        headings[arm]=round((math.degrees(angle-incoming)+180)%360-180,3)
    return {'pass':len(levels)==len(probes) and spread <= .025 and 65 <= headings['north'] <= 115 and abs(headings['east']) < 10,
            'source_turn_degrees_from_maple_arrival_positive_left':headings,
            'max_level_difference_m':None if spread is None else round(spread,4),'probes':probes}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--world',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    raw=args.world.read_bytes(); world=json.loads(raw)
    paths,routes=itinerary(world)
    geometry=Geometry(paths,routes)
    walks={key:run_route(geometry,route_samples(paths,ids)) for key,ids in routes.items()}
    fork=verify_fork(world,geometry)
    sections=measure_sections(paths,geometry)
    scene_path=Path(bpy.data.filepath) if bpy.data.filepath else None
    blend_hash=None
    if scene_path is not None:
        with scene_path.open('rb') as stream:
            blend_hash=hashlib.file_digest(stream,'sha256').hexdigest()
    report={'pass':all(r['pass'] for r in walks.values()) and fork['pass'] and all(s['pass'] for s in sections.values()),
            'scene':scene_path.name if scene_path else None, 'blend_sha256':blend_hash, 'source_world_sha256':hashlib.sha256(raw).hexdigest(),
            'scope':'Shared gate-to-fork approach plus both outgoing branches. Council walk continues 1.80 m past its south threshold.',
            'test':{'max_center_spacing_m':SPACING,'body_radius_m':BODY_RADIUS,'standing_height_m':BODY_HEIGHT,'allowed_single_step_m':MAX_STEP,
                    'support_probe_radii_m':[0.,.16,.28,.32],'sole_probes_per_station':len(RINGS),'footprint_max_relief_m':FOOTPRINT_RELIEF,
                    'single_step_test':'Neighbouring centre supports measured independently of footprint relief.',
                    'body_test':'Continuous swept cylinder against height-clipped evaluated triangles above the single-step envelope. Legal risers use an upright lift followed by horizontal advance, reversed for descent.',
                    'headroom_test':'Upward ray at each sole probe, starting above a single legal step. Null minimum means open sky throughout.',
                    'obstacle_geometry':'All render-visible evaluated mesh/curve/surface/text objects in the corridor except explicit qa_ignore or collision_disabled.',
                    'indexed_instances':len(geometry.names),'indexed_triangles':len(geometry.triangles),'indexed_floor_triangles':geometry.floor_triangles},
            'shared_fork_horizontal_stone_landing':fork,'measured_cross_sections':sections,'legs':walks,
            'itineraries':{'gate_to_council':['gate-maple-shared-fork','left-council-interior'], 'gate_to_bamboo':['gate-maple-shared-fork','straight-bamboo-court']}}
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('WALK PASS' if report['pass'] else 'WALK FAIL',args.out)
    for key,result in walks.items():
        print(key,result['stations'],'stations;',result['failure_counts'])
    if not report['pass']:
        raise SystemExit(2)


if __name__ == '__main__':
    main()
