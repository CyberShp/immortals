"""Publish an editable R2 entry with untouched background meshes linked from the R1 scene."""
import argparse
from pathlib import Path
import sys
import bpy

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--r1',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    source=args.r1.absolute()
    output=args.output.absolute()
    # The whole original council hall stays local because several of its
    # old merged meshes were cut in place during the R2 roof installation.
    hall=next(c for c in bpy.data.collections if c.name.startswith('问衡堂（议事厅）｜'))
    protect={o.data for o in hall.all_objects if o.type=='MESH'}
    unchanged={o.data.name:o.data for o in bpy.data.objects if o.type=='MESH' and o.data not in protect}
    with bpy.data.libraries.load(str(source),link=True) as (old,new):
        names=sorted(set(unchanged)&set(old.meshes))
        new.meshes=list(names)
    for name,mesh in zip(names,new.meshes):
        original=unchanged[name]
        if len(original.vertices)!=len(mesh.vertices) or len(original.polygons)!=len(mesh.polygons):
            raise RuntimeError('Unexpected R1 mesh revision: '+name)
        original.user_remap(mesh)
        if original.users==0:
            bpy.data.meshes.remove(original)
    output.parent.mkdir(exist_ok=True,parents=True)
    library=new.meshes[0].library
    import os
    library.filepath='//'+Path(os.path.relpath(source,output.parent)).as_posix()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(output),compress=True,relative_remap=False)
    print(f'Published {len(names)} original linked mesh datablocks, local R2 hall, {library.filepath}',flush=True)

if __name__=='__main__':
    main()
