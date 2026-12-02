"""Camera occlusion cuts for the game-view review on the Blender timeline.

Call apply(scene, shots, direction) before keyframing the review mesh's camera.
It uses the saved scene's evaluated geometry and the game's fixed orthographic
look direction. No source geometry is discarded. Original batched R1 windows
are separated by their connected islands only where one actually blocks sight.
"""
from collections import defaultdict
import json
from mathutils import Vector
import bmesh
import bpy

MAX_DISTANCE = 48.
# Heights and widths on the review character. Centre, shoulders, robe and head.
BODY = ((0,.22),(-.20,.83),(.20,.83),(-.20,1.31),(.20,1.31),(0,1.62),(0,1.77))
# The camera cuts last for a few frames beyond a ray crossing, so adjacent
# slats and physically adjacent tiles do not blink at individual hairline seams.
PAD_FRAMES = 3


def _row(obj):
    """Return the root source part for the original R1 hall."""
    return obj.name.startswith('问衡堂（议事厅） · ') and not obj.get('iso_near_window')


def _foreground_islands(obj, hit_faces=None):
    """Extract connected windows in the east bay, or specific hit bamboo islands.

    R1 leaf blades, bamboo culms and joints occur in two large meshed batches.
    Ray casts supply polygon indices on those original batches; splitting keeps
    every unaffected bamboo stalk and leaf visible throughout the same shot.
    """
    mesh = obj.data
    near_verts = set()
    if hit_faces is not None:
        for index in hit_faces:
            near_verts.update(mesh.polygons[index].vertices)
    bm = bmesh.new()
    islands, n_selected = 0, 0
    try:
        bm.from_mesh(mesh)
        bm.verts.ensure_lookup_table()
        seen = set()
        take = set()
        for v in bm.verts:
            if v in seen:
                continue
            island = [v]
            seen.add(v)
            for a in island:
                for edge in a.link_edges:
                    b=edge.other_vert(a)
                    if b not in seen:
                        seen.add(b)
                        island.append(b)
            islands+=1
            ids=set(a.index for a in island)
            if hit_faces is None:
                centre = sum((a.co for a in island),Vector())/len(island)
                # The R1 coordinate origin is at the hall centre. At the south
                # wall the first bay east of the door ends at x=5.61 metres.
                select = .90 <= centre.x <= 5.66 and abs(centre.y+4.90) <= .33
            else:
                select = not ids.isdisjoint(near_verts)
            if select:
                n_selected+=1
                take.update(ids)
        if not take or len(take)==len(mesh.vertices):
            return None
    finally:
        bm.free()

    def subset(near):
        part = mesh.copy()
        bm = bmesh.new()
        try:
            bm.from_mesh(part);bm.verts.ensure_lookup_table()
            dead = [v for v in bm.verts if (v.index in take) != near]
            bmesh.ops.delete(bm,geom=dead,context='VERTS')
            bm.to_mesh(part)
        finally:
            bm.free()
        part.update()
        return part

    near = obj.copy()
    near.data = subset(True)
    title=obj.name.split(' · ',1)[-1]
    if hit_faces is None:
        near.name = '进堂剖视 · ' + title + ' · 东邻'
        near['iso_near_window']=True
    else:
        near.name = '入竹院近景 · ' + title
        near['iso_near_bamboo']=True
    near['iso_selected_islands']=n_selected
    near['iso_original_islands']=islands
    near['iso_source_object']=obj.name
    for coll in obj.users_collection:
        coll.objects.link(near)
    old = obj.data
    obj.data = subset(False)
    if old.users == 0 and not old.library:
        bpy.data.meshes.remove(old)
    return near


def _groups(obj, group_cache):
    if obj.name in group_cache:
        return group_cache[obj.name]
    tag = obj.get('group','')
    if '南门 · 抱框与横披' == tag:
        # Only the east jamb itself lies in front of the walker. Keep the
        # projecting door studs and lintel until a ray reaches those as well.
        key='exact/'+obj.name
    elif obj.get('iso_near_window'):
        key='central-east/window'
    elif obj.get('iso_near_bamboo'):
        key='bamboo/east-entrance'
    else:
        key='exact/'+obj.name
    group_cache[obj.name]=key
    return key


def _interactive(obj):
    while obj is not None:
        if (obj.get('game_actor') or obj.get('game_actor_root') or obj.get('iso_actor')
                or obj.get('view_id')=='game-actor'):
            return True
        obj=obj.parent
    return False


def _base_visible(obj):
    return obj.type=='MESH' and not obj.hide_render and not _interactive(obj)


def _cast(scene, deps, point, toward, mask, bamboo_faces=None):
    """Return the actual rendered blockers; respect original hidden geometry.

    Cast continues past the first surface so further blockers behind a window,
    dense branches or tiles are handled during the same local cut. Hidden or
    non-geometry scene elements are never added to the animation.
    """
    pos=point.copy()
    stop=pos+toward*MAX_DISTANCE
    found=set()
    for _ in range(128):
        distance=(stop-pos).dot(toward)
        if distance<=.02:
            break
        hit,at,_,face,obj,_=scene.ray_cast(deps,pos,toward,distance=distance)
        if not hit:
            break
        if obj.name in mask:
            found.add(obj.name)
            if bamboo_faces is not None and obj.name.startswith('入桥东侧掩映竹 · '):
                bamboo_faces[obj.name].add(face)
        pos=at+toward*.00012
    else:
        raise ValueError(f'Occlusion ray through excessive layers at {tuple(point)}')
    return found


def _runs(values):
    items=sorted(set(values))
    if not items:
        return []
    start=last=items[0]; spans=[]
    for item in items[1:]:
        if item>last+1:
            spans.append((start,last));start=item
        last=item
    return spans+[(start,last)]


def apply(scene, shots, direction):
    """Attach reviewed local cuts to both display flags and return a JSON audit."""
    if not shots:
        return {'shots':0,'groups':{},'objects':{},'max_ray_m':MAX_DISTANCE}
    toward=Vector(direction).normalized()
    right=Vector((-toward.y,toward.x,0)).normalized()
    view=bpy.context.view_layer
    view.update()
    dep=bpy.context.evaluated_depsgraph_get()
    mask={o.name for o in scene.objects if _base_visible(o)}
    initial_frame=scene.frame_current
    anchors={o.get('actor_anchor'):o for o in scene.objects if o.get('actor_anchor') in ('head','chest','shoulder.L','shoulder.R')}
    sample_points=[]
    for row in shots:
        p=Vector(row['loc'])
        points=[p+right*offset+Vector((0,0,height)) for offset,height in BODY]
        if anchors:
            scene.frame_set(row['frame'])
            evaluated=bpy.context.evaluated_depsgraph_get()
            for anchor in anchors.values():
                real=anchor.evaluated_get(evaluated).matrix_world.translation.copy()
                points.extend((real,real-right*.035,real+right*.035))
        sample_points.append(points)
    scene.frame_set(initial_frame)
    dep=bpy.context.evaluated_depsgraph_get()
    hits_by_index=[]
    touched_r1=set()
    bamboo_faces=defaultdict(set)
    for points in sample_points:
        hits=set()
        for point in points:
            hits.update(_cast(scene,dep,point,toward,mask,bamboo_faces))
        hits_by_index.append(hits)
        touched_r1.update(n for n in hits if _row(scene.objects[n]))

    # Source R1 groups all walls' windows in shared meshes. Keep their untouched
    # islands visible. Only separate R1 objects whose actual geometry was hit.
    mapping={}
    editable_scene=all(not scene.objects[n].library for n in touched_r1)
    if not editable_scene:
        raise ValueError('The review must be built on the standalone editable R2, not the linked proxy')
    islands_report={}
    for name in sorted(touched_r1 | set(bamboo_faces)):
        obj=scene.objects[name]
        if name in bamboo_faces or any(k in name for k in ('正门外门垛','窗格','透光窗','格扇','窗下','边梃')):
            near=_foreground_islands(obj,bamboo_faces.get(name))
            if near:
                mapping[name]=near.name
                islands_report[name]=dict(selected=near['iso_selected_islands'],total=near['iso_original_islands'])
    if mapping:
        # Only those rows whose hit data could have changed need another test.
        view.update()
        dep=bpy.context.evaluated_depsgraph_get()
        mask.update(mapping.values())
        for i,hits in enumerate(hits_by_index):
            if not hits.intersection(mapping):
                continue
            actual=set()
            for point in sample_points[i]:
                actual.update(_cast(scene,dep,point,toward,mask))
            hits_by_index[i]=actual

    group_cache={}; by_group=defaultdict(set); body_hits=defaultdict(set)
    for i,hits in enumerate(hits_by_index):
        for name in hits:
            key=_groups(scene.objects[name],group_cache)
            by_group[key].add(name)
            body_hits[key].add(i)
    # The thin strips and pier within this one bay disappear as one cohesive cut.
    for name in mapping.values():
        key=_groups(scene.objects[name],group_cache)
        if key in by_group:
            by_group[key].add(name)
    objects_summary={}
    in_frame=lambda i:int(shots[i]['frame'])
    for key,ids in body_hits.items():
        ext=set()
        for ix in ids:
            for j in range(max(0,ix-PAD_FRAMES),min(len(shots),ix+PAD_FRAMES+1)):
                if shots[j]['shot']==shots[ix]['shot']:
                    ext.add(j)
        spans=[(in_frame(a),in_frame(b)) for a,b in _runs(ext)]
        for name in by_group[key]:
            obj=scene.objects[name]
            if not obj or obj.library:
                raise ValueError(f'Cannot animate occlusion data on {name}')
            # Insert visible frames at both sides of each interval. Integer/bool
            # interpolation means a state changes exactly at its documented frame.
            values={in_frame(0)-1:False, in_frame(len(shots)-1)+1:False}
            for a,b in spans:
                values[a-1]=False
                values[a]=True
                values[b+1]=False
            for f,state in sorted(values.items()):
                for prop in ('hide_render','hide_viewport'):
                    setattr(obj,prop,state)
                    obj.keyframe_insert(data_path=prop,frame=f,group='2.5D 遮挡显隐')
            obj['iso_cutaway_source']='角色七点与动画头胸肩向正交相机投射'
            objects_summary[name]=spans
    scene.frame_set(scene.frame_current)
    result={'shots':len(shots),'max_ray_m':MAX_DISTANCE,'body_samples':list(BODY),'animated_anchors':sorted(anchors),'anchor_clearance_each_side_m':.035,
            'direction_to_camera':list(toward),'pad_frames':PAD_FRAMES,
            'local_splits':mapping,'split_islands':islands_report,
            'groups':{k:sorted(v) for k,v in by_group.items()},
            'objects':objects_summary,
            'intersected_occluders_by_frame':{str(in_frame(i)):sorted(hits) for i,hits in enumerate(hits_by_index) if hits}}
    scene['game_cutaway_audit']=json.dumps(result,ensure_ascii=False)
    return result
