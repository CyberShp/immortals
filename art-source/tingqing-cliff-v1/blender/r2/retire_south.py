"""Remove the original R1 components covered by the new south facade.

R1's merged meshes use coordinates measured from the middle of the hall.
The ridge runs east–west at y=0. The south posts sit at y=-4.55.
"""
import re

import bmesh
import bpy

# These objects each group matching pieces from all sixteen column stations.
POST_PARTS = {
    '覆盆方趺', '石鼓础', '收分木柱', '柱箍', '柱头',
    '斗拱栌斗', '横拱与出跳', '斗耳',
}
LONGITUDINAL_BEAMS = {'额枋', '阑额彩枋', '额枋勒线'}
ROOF_HALVES = {
    '筒瓦屋面', '仰檐', '檐椽封板', '檐口压边', '瓦垄',
    '圆瓦当', '瓦行收口', '戗脊', '飞檐戗首',
}
PORTAL = {'南门抱框', '南门门簪枋'}
POST_DIVIDE = -3.45  # Clear strip between the south posts and the next row.


def _label(obj):
    # Different materials can produce two batched objects with identical names.
    return re.sub(r'\.\d{3}$', '', obj.name.split(' · ')[-1])


def _remove_row(mesh, split_y):
    """Drop disconnected southern members without modifying any remaining face."""
    bm = bmesh.new()
    try:
        bm.from_mesh(mesh)
        remove = [vertex for vertex in bm.verts if vertex.co.y < split_y]
        if not remove or len(remove) == len(bm.verts):
            raise ValueError(f'{mesh.name}: could not separate southern members')
        # Crossing the split would indicate an incompatible baseline mesh.
        if any((edge.verts[0].co.y < split_y) != (edge.verts[1].co.y < split_y)
               for edge in bm.edges):
            raise ValueError(f'{mesh.name}: connected timber crosses row divider')
        bmesh.ops.delete(bm, geom=remove, context='VERTS')
        bm.to_mesh(mesh)
    finally:
        bm.free()
    mesh.update()


def _discard_south_ridge_ends(bm):
    # On the south flank, the round first ring of each barrel extends a few
    # millimetres over the ridge axis. Clip by whole connected barrel first,
    # or ordinary plane clipping would leave its little tip under the ridge.
    unseen = set(bm.verts)
    remove = []
    while unseen:
        first = unseen.pop()
        island = [first]
        for vertex in island:
            for edge in vertex.link_edges:
                neighbour = edge.other_vert(vertex)
                if neighbour in unseen:
                    unseen.remove(neighbour)
                    island.append(neighbour)
        ys = [v.co.y for v in island]
        if -0.12 < max(ys) < 0.12 and min(ys) < -5.5:
            remove.extend(island)
    if remove:
        bmesh.ops.delete(bm, geom=remove, context='VERTS')


def _trim_roof(mesh, barrel_rolls=False):
    """Keep the north slope and north half of each hip, bisecting side trim."""
    bm = bmesh.new()
    try:
        bm.from_mesh(mesh)
        if barrel_rolls:
            _discard_south_ridge_ends(bm)
        bmesh.ops.bisect_plane(
            bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
            dist=1e-6, plane_co=(0, 0, 0), plane_no=(0, 1, 0), clear_inner=True,
        )
        # The original north and south flanks were separate skins, including
        # coincident edges under the ridge. Remove old southern boundary wires.
        loose = [edge for edge in bm.edges if not edge.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='EDGES')
        isolated = [vertex for vertex in bm.verts if not vertex.link_edges]
        if isolated:
            bmesh.ops.delete(bm, geom=isolated, context='VERTS')
        if any(v.co.y < -2e-6 for v in bm.verts) or not bm.faces:
            raise ValueError(f'{mesh.name}: incomplete roof trim')
        bm.to_mesh(mesh)
    finally:
        bm.free()
    mesh.update()


def _narrow_door_piers(mesh):
    """Keep the jamb pier infill touching each new 160-mm-wide stile."""
    moved = 0
    for vertex in mesh.vertices:
        if abs(abs(vertex.co.x) - 1.20) < .0001:
            vertex.co.x = -1.36 if vertex.co.x < 0 else 1.36
            moved += 1
    if moved != 8:
        raise ValueError(f'{mesh.name}: unexpected door pier geometry')
    mesh.update()


def retire(collection):
    """Edit the old hall collection in place, returning the change inventory."""
    report = {}
    for obj in list(collection.objects):
        if obj.type != 'MESH' or not obj.name.startswith('问衡堂（议事厅） · '):
            continue
        label = _label(obj)
        mesh = obj.data
        before = len(mesh.polygons)
        name = obj.name
        if label in PORTAL:
            bpy.data.objects.remove(obj, do_unlink=True)
            if mesh.users == 0:
                bpy.data.meshes.remove(mesh)
            report[name] = {'before_faces': before, 'after_faces': 0}
            continue
        if label in POST_PARTS or label in LONGITUDINAL_BEAMS:
            _remove_row(mesh, POST_DIVIDE)
        elif ' · 歇山顶 · ' in name and label in ROOF_HALVES:
            _trim_roof(mesh, barrel_rolls=label == '瓦垄')
        elif label == '正门外门垛':
            _narrow_door_piers(mesh)
        else:
            continue
        report[name] = {'before_faces': before, 'after_faces': len(mesh.polygons)}
    return report
