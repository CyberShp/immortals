"""Map placement refinements for supplied-map.png; preserves mesh/texture masters.

Run after sculpture import, or directly on an existing map. Stored base scales
make the pass repeatable and allow further tuning without cumulative scaling.
"""
from pathlib import Path
from copy import deepcopy
from math import sin, cos
from import_sculptures import read_glb, write_glb


def finish(path):
    doc, blob = read_glb(Path(path))
    changed = 0
    for index in doc['scenes'][doc.get('scene', 0)]['nodes']:
        node = doc['nodes'][index]
        meta = node.get('extras', {})
        asset = meta.get('asset', node.get('name', ''))
        factor = None
        # Feet stay at the surveyed coordinates. Restrict footprint changes to
        # planted pockets, keeping doors and the central circulation clear.
        if asset == 'm_spirit_lamp':
            factor = (1.10, 1.40, 1.10)
        elif asset == 'planted-pine':
            factor = (1.08, 1.22, 1.08)
        elif asset == 'planted-cypress':
            factor = (1.04, 1.16, 1.04)
        elif asset == 'planted-ferns':
            factor = (1.06, 1.16, 1.06)
        elif asset.startswith('court-disc-fence-') or asset == 'court-disc-newel':
            factor = (1, 1.20, 1)
        elif asset == 'court-disc-entry':
            factor = (1.22, 1, 1.20)
        elif asset == 'nursery-flowering-clump':
            factor = (1.02, 1.18, 1.02)
        elif asset in ('m_herb_bed', 'm_herb_flower_bed'):
            factor = (1, 1, 1)
        elif asset == 'm_drying_shed':
            factor = (1, 1, 1)
        if factor is None:
            continue
        if 'matrix' in node:
            raise ValueError('Finish expects TRS placement: ' + asset)
        base = meta.setdefault('conceptBaseScale', node.get('scale', [1, 1, 1])[:])
        node['extras'] = meta
        node['scale'] = [round(a*b, 8) for a, b in zip(base, factor)]
        changed += 1
    # Isolate stone/soil palette changes from shared palace and island meshes.
    mesh_cache = {m.get('name'): i for i, m in enumerate(doc['meshes'])}
    material_cache = {m.get('name'): i for i, m in enumerate(doc['materials'])}
    def tone(index, label, factor):
        node = doc['nodes'][index]
        if 'mesh' in node:
            original = node.setdefault('extras', {}).setdefault('conceptOriginalMesh', node['mesh'])
            key = 'concept-' + label + '-' + str(original)
            if key not in mesh_cache:
                clone = deepcopy(doc['meshes'][original]); clone['name'] = key
                mesh_cache[key] = len(doc['meshes']); doc['meshes'].append(clone)
            clone = doc['meshes'][mesh_cache[key]]
            source = doc['meshes'][original]
            for prim, old in zip(clone['primitives'], source['primitives']):
                if 'material' not in old: continue
                mi = old['material']; mk = 'concept-' + label + '-' + str(mi)
                if mk not in material_cache:
                    material_cache[mk] = len(doc['materials'])
                    doc['materials'].append(deepcopy(doc['materials'][mi]))
                mat = doc['materials'][material_cache[mk]]; mat['name'] = mk
                base = doc['materials'][mi]['pbrMetallicRoughness'].get('baseColorFactor', [1,1,1,1])
                mat['pbrMetallicRoughness']['baseColorFactor'] = [base[k]*factor[k] for k in range(3)] + [base[3]]
                prim['material'] = material_cache[mk]
            node['mesh'] = mesh_cache[key]
        for child in node.get('children', []): tone(child, label, factor)
    roots = doc['scenes'][doc.get('scene', 0)]['nodes']
    for index in roots:
        asset = doc['nodes'][index].get('extras', {}).get('asset', '')
        if asset.startswith('court-disc-') or asset == 'court-ceremonial-walk':
            tone(index, 'aged-stone', (.69, .73, .77))
        elif asset.startswith('court-nursery-earth-'):
            tone(index, 'garden-earth', (.66, .65, .61))
    # Three alternate beds carry small companion clumps inside the existing bed
    # footprints. Share the original mesh and textures, with no new walkway props.
    template = next(doc['nodes'][i] for i in roots
                    if doc['nodes'][i].get('extras', {}).get('asset') == 'nursery-flowering-clump')
    beds = [doc['nodes'][i] for i in roots if doc['nodes'][i].get('extras', {}).get('asset')
            in ('m_herb_bed', 'm_herb_flower_bed')]
    wanted = {'concept-herb-companion-' + str(j) for j in range(len(beds)) if j % 2 == 0}
    roots[:] = [i for i in roots if not doc['nodes'][i].get('name', '').startswith('concept-herb-companion-')
                or doc['nodes'][i]['name'] in wanted]
    by_name = {doc['nodes'][i].get('name'): i for i in roots}
    for j, bed in enumerate(beds):
        if j % 2: continue
        name = 'concept-herb-companion-' + str(j)
        q = bed.get('rotation', [0,0,0,1]); x,y,z = bed['translation']
        offset = -.27 if j % 2 else .27
        node = deepcopy(template)
        node.update(name=name, translation=[x+offset*(1-2*q[1]*q[1]), .155, z-offset*2*q[1]*q[3]],
                    rotation=[0,sin(j*.73),0,cos(j*.73)], scale=[.72,.82+(j%3)*.08,.72])
        node['extras'] = dict(asset=name, label='药畦伴生花草', conceptDetail=True)
        if name in by_name: doc['nodes'][by_name[name]] = node
        else:
            roots.append(len(doc['nodes'])); doc['nodes'].append(node)
    write_glb(Path(path), doc, blob)
    print('Concept placement finish:', changed, 'roots')


if __name__ == '__main__':
    finish(Path(__file__).resolve().parents[2] / 'public/assets/architecture/map.glb')
