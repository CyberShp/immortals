"""Install the modular south front and corner roofs into the R1 walkable scene."""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys
import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import finishes
import fixtures
import eave_infill
import retire_south
import south_frame
import south_roof

TYPE_MATERIAL = {
    'timber_foot': 'stone', 'timber_plinth': 'stone',
    'timber_column': 'column', 'south_column_through': 'column',
    'timber_ludou': 'bracket', 'timber_cross_gong': 'bracket',
    'timber_sheng': 'bracket', 'timber_saddle': 'timber',
    'door_jamb': 'door', 'door_header': 'door', 'door_pin': 'metal',
    'pan_tile':'tile', 'barrel_tile':'tile_edge', 'drip_pan':'tile', 'round_tile_end':'tile_edge',
}
ALIASES = {'wood':'timber','bronze':'metal','ridge':'metal','clay':'tile','tile_cap':'tile_edge'}

class Hall:
    def __init__(self, scene_collection, origin, library):
        self.origin = origin
        self.groups = {}
        self.sources = {}
        self.titles = {}
        self.counts = Counter()
        self.collection = bpy.data.collections.new('问衡堂 R2｜南檐五开间与东西翼角')
        scene_collection.children.link(self.collection)
        with bpy.data.libraries.load(str(library), link=False) as (available, selected):
            selected.meshes = [n for n in available.meshes if ' | ' in n]
        for mesh in selected.meshes:
            title, key = mesh.name.rsplit(' | ', 1)
            if key in self.sources:
                raise ValueError('Duplicate library module '+key)
            self.sources[key] = mesh
            self.titles[key] = title
            mat = TYPE_MATERIAL.get(key, 'timber')
            self.finish(mesh, key, mat)
        if len(self.sources) != 23:
            raise ValueError('Expected 23 bay masters; got '+str(sorted(self.sources)))

    def finish(self, mesh, key, mat):
        mat = TYPE_MATERIAL.get(key,ALIASES.get(mat,mat))
        if mat not in finishes.PALETTE:
            raise ValueError(f'No material defined for {key}: {mat}')
        axis = 'X'
        if mat in finishes.WOOD:
            span = [max(v.co[i] for v in mesh.vertices) - min(v.co[i] for v in mesh.vertices) for i in range(3)]
            axis = 'XYZ'[span.index(max(span))]
        mesh.materials.clear()
        mesh.materials.append(finishes.build_finish(mat,axis))
        mesh['module_id']=key

    def mesh(self, part_id, display_name, verts, faces, material):
        if part_id in self.sources:
            raise ValueError('Duplicate part '+part_id)
        mesh = bpy.data.meshes.new(display_name)
        mesh.from_pydata(verts,[],faces)
        if mesh.validate(verbose=False):
            raise ValueError('Invalid source geometry '+part_id)
        mesh.update()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        self.sources[part_id] = mesh
        self.titles[part_id] = display_name
        self.finish(mesh, part_id, material)
        return mesh

    def put(self, part_id, loc, rot=(0,0,0), scale=(1,1,1), group='木构'):
        if group not in self.groups:
            coll=bpy.data.collections.new(group if ' · ' in group else '南檐 · '+group)
            self.collection.children.link(coll)
            self.groups[group] = coll
        self.counts[part_id] += 1
        ob = bpy.data.objects.new(f'{self.titles[part_id]} · {self.counts[part_id]:03d}', self.sources[part_id])
        self.groups[group].objects.link(ob)
        ob.location = self.origin + Vector(loc)
        ob.rotation_euler = tuple(rot)
        ob.scale = tuple(scale)
        ob['system'] = 'architecture'
        ob['south_r2'] = True
        ob['part_id'] = part_id
        ob['group'] = group
        ob['hall_local_xyz'] = tuple(loc)
        return ob

def add_review_views(scene):
    cameras = bpy.data.collections.new('问衡堂 R2｜观察机位')
    scene.collection.children.link(cameras)
    shots = (
        ('南立面与翼角', (29.5,6.3,22.7), (9.4,28.6,19.0), 36.),
        ('东南檐角仰视', (22.1,19.7,16.8), (17.55,24.6,19.7), 34.),
    )
    for title, location, target, lens in shots:
        data = bpy.data.cameras.new(title)
        data.lens = lens
        data.display_size = .35
        camera = bpy.data.objects.new('R2 · '+title, data)
        cameras.objects.link(camera)
        camera.location = location
        orient = (Vector(target)-Vector(location)).to_track_quat('-Z','Y')
        camera.rotation_euler = orient.to_euler()
    # Leave the route cameras and timeline markers in place. Opening the model
    # shows the updated hall in the regular, editable Layout viewport.
    _, here, aim, lens = shots[0]
    q = (Vector(aim)-Vector(here)).to_track_quat('-Z','Y')
    screen = bpy.context.screen
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_location = aim
            view.region_3d.view_distance = (Vector(aim)-Vector(here)).length
            view.region_3d.view_rotation = q
            view.region_3d.view_perspective = 'PERSP'
            view.lens = lens
            view.overlay.show_overlays = False
            if view.shading.type == 'SOLID':
                view.shading.color_type = 'MATERIAL'
                view.shading.show_shadows = True

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--r1',type=Path,default=ROOT.parent/'tingqing-cliff-walkable.blend')
    ap.add_argument('--bay',type=Path,default=ROOT.parent.parent/'design/wenheng-eave-bay/out/wenheng-eave-bay.blend')
    ap.add_argument('--output',type=Path,default=ROOT/'out/tingqing-cliff-r2.blend')
    options = ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    if not options.r1.is_file() or not options.bay.is_file():
        ap.error('Missing R1 scene or bay master file. Provide --r1 and --bay.')
    bpy.ops.wm.open_mainfile(filepath=str(options.r1.resolve()))
    scene = bpy.context.scene
    original, = [c for c in bpy.data.collections if c.name.startswith('问衡堂（议事厅）｜')]
    floor, = [o for o in original.objects if o.name.endswith('室内承重地坪')]
    origin = floor.matrix_world.translation.copy() - Vector((8.75,4.9,0))
    retirement = retire_south.retire(original)
    hall = Hall(original, origin, options.bay.resolve())
    south_frame.build(hall)
    fixtures.build(hall)
    south_roof.build(hall)
    bpy.context.view_layer.update()
    eave_infill.build(hall)
    add_review_views(scene)
    bpy.context.view_layer.update()
    for key,mesh in hall.sources.items():
        if mesh.users==0:
            bpy.data.meshes.remove(mesh)
    scene['wenheng_r2_components'] = sum(hall.counts.values())
    scene['wenheng_r2_part_types'] = len(hall.counts)
    scene['wenheng_r2_world_origin'] = tuple(origin)
    path=options.output.resolve()
    path.parent.mkdir(exist_ok=True,parents=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    inventory = dict(instances=sum(hall.counts.values()), types=len(hall.counts),
        local_origin=list(origin),
        groups={group:len(coll.objects) for group,coll in hall.groups.items()},
        parts={key:{'name':hall.titles[key],'count':count} for key,count in sorted(hall.counts.items())},
        retired=retirement)
    path.with_name('inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('R2 COMPLETE',inventory['instances'],inventory['types'],path,flush=True)

if __name__=='__main__':
    main()
