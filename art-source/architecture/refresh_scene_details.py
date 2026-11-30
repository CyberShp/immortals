"""Rebuild the concept-aligned herb garden and cultivation terrace details.

Works on the existing published map without decoding compressed sculpture
masters. The full art build uses the same source and replacement procedure.
"""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from build import Design, Gltf, HERE, PUBLIC, write_sheet
from import_sculptures import read_glb, write_glb
from glb_patch import merge_static
import garden_detail
import platform_detail

PREFIXES = ('garden-detail-', 'platform-detail-')


def refresh(path=None, export=True):
    path = Path(path or PUBLIC/'map.glb')
    model = Design()
    garden_detail.design(model)
    platform_detail.design(model)
    doc, binary = read_glb(path)
    if any(doc.get(k) for k in ('skins','animations')):
        raise ValueError('Static architectural maps only')
    # Replace the old unbroken walking slabs with individually jointed stones.
    # The original drum, lantern pedestals and landscaping remain in place.
    for node in doc['nodes']:
        if node.get('name') == 'court-ceremonial-walk':
            node['children'] = [i for i in node.get('children', [])
                                if doc['nodes'][i].get('name') not in
                                ('court-round-coping', 'court-round-coping-damp')]
    with TemporaryDirectory() as tmp:
        generated = Path(tmp)/'details.glb'
        Gltf(model, {}).write(generated, model.places)
        new, buf = read_glb(generated)
    doc, packed = merge_static(doc, binary, new, buf,
                               lambda n:n.get('name','').startswith(PREFIXES))
    write_glb(path, doc, packed)
    if export:
        catalog = json.loads((HERE/'catalog.json').read_text())
        from collections import Counter
        usage = Counter()
        def count(key):
            usage[key] += 1
            for child in model.assets[key].get('children', []): count(child[0])
        for key, *_ in model.places: count(key)
        for key in model.assets:
            Gltf(model, {}).write(HERE/'models'/(key+'.glb'), [(key,(0,0,0),(0,0,0),{})])
            write_sheet(model, key, HERE/'drawings')
            catalog['assets'][key] = dict(label=model.assets[key]['label'],kind=model.assets[key].get('shape','assembly'),
                mapInstances=usage[key],exteriorInstances=usage[key],cutawayInstances=usage[key],
                drawing='drawings/'+key+'.webp',model='models/'+key+'.glb',
                components=[c[0] for c in model.assets[key].get('children',[])])
        catalog['placements'] = [p for p in catalog.get('placements', [])
                                 if not p.get('asset','').startswith(PREFIXES)]
        catalog['placements'].extend(dict(asset=k,xyz=xyz,rotation=rot,**options)
                                     for k,xyz,rot,options in model.places)
        (HERE/'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=1)+'\n')
    print('Garden/terrace details:', len(model.places), 'roots,',len(packed),'binary bytes')


if __name__ == '__main__':
    refresh()
