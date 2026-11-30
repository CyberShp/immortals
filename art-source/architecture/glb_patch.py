"""Merge untextured static detail geometry, retaining existing textured assets.

Compact all referenced data, including palette-edit originals. No mesh decoding,
image recompression or changes to retained node transforms are performed.
"""
import re


def merge_static(doc, binary, new, buf, remove):
    if any(new.get(k) for k in ('skins', 'animations', 'textures', 'images')):
        raise ValueError('Detail patch must be static and untextured')
    offsets={k:len(doc.get(k,[])) for k in ['nodes','meshes','materials','accessors','bufferViews']}
    data=bytearray(binary); data.extend(b'\0'*(-len(data)%4)); start=len(data);data.extend(buf)
    for view in new['bufferViews']: view['byteOffset']=view.get('byteOffset',0)+start
    for accessor in new['accessors']: accessor['bufferView']+=offsets['bufferViews']
    for mesh in new['meshes']:
        for p in mesh['primitives']:
            p['attributes']={k:v+offsets['accessors'] for k,v in p['attributes'].items()}
            if 'indices' in p:p['indices']+=offsets['accessors']
            if 'material' in p:p['material']+=offsets['materials']
    for node in new['nodes']:
        if 'mesh' in node:node['mesh']+=offsets['meshes']
        if 'children' in node:node['children']=[i+offsets['nodes'] for i in node['children']]
    scene=doc['scenes'][doc.get('scene',0)]
    scene['nodes']=[i for i in scene['nodes'] if not remove(doc['nodes'][i])]
    scene['nodes'] += [i+offsets['nodes'] for i in new['scenes'][0]['nodes']]
    for k in offsets:doc.setdefault(k,[]).extend(new[k])
    # Compact graph and every geometry reference. Texture references stay unchanged.
    used=set()
    def visit(i):
        if i in used:return
        used.add(i)
        for child in doc['nodes'][i].get('children',[]):visit(child)
    for sc in doc['scenes']:
        for i in sc['nodes']:visit(i)
    def keep(key,indices):
        order=sorted(indices); remap={old:i for i,old in enumerate(order)}
        doc[key]=[doc[key][i] for i in order]
        if key in ('meshes','materials'):
            for item in doc[key]:
                match=re.fullmatch(r'(concept-(?:aged-stone|garden-earth)-)(\d+)',item.get('name',''))
                if match and int(match[2]) in remap:
                    item['name']=match[1]+str(remap[int(match[2])])
        return remap
    remap=keep('nodes',used)
    for sc in doc['scenes']:sc['nodes']=[remap[i] for i in sc['nodes']]
    for node in doc['nodes']:
        if 'children' in node:node['children']=[remap[i] for i in node['children']]
    original_meshes={n['extras']['conceptOriginalMesh'] for n in doc['nodes'] if 'conceptOriginalMesh' in n.get('extras',{})}
    remap=keep('meshes',{n['mesh'] for n in doc['nodes'] if 'mesh' in n} | original_meshes)
    for n in doc['nodes']:
        if 'mesh' in n:n['mesh']=remap[n['mesh']]
        if 'conceptOriginalMesh' in n.get('extras',{}):
            n['extras']['conceptOriginalMesh']=remap[n['extras']['conceptOriginalMesh']]
    prims=[p for m in doc['meshes'] for p in m['primitives']]
    remap=keep('materials',{p['material'] for p in prims if 'material' in p})
    for p in prims:
        if 'material' in p:p['material']=remap[p['material']]
    indices=set()
    for p in prims:
        indices.update(p['attributes'].values())
        if 'indices' in p:indices.add(p['indices'])
        for target in p.get('targets',[]):indices.update(target.values())
    remap=keep('accessors',indices)
    for p in prims:
        p['attributes']={k:remap[v] for k,v in p['attributes'].items()}
        if 'indices' in p:p['indices']=remap[p['indices']]
        for target in p.get('targets',[]):
            for k in target:target[k]=remap[target[k]]
    views={a['bufferView'] for a in doc['accessors'] if 'bufferView' in a}
    for a in doc['accessors']:
        for spec in a.get('sparse',{}).values():
            if isinstance(spec,dict) and 'bufferView' in spec:views.add(spec['bufferView'])
    views.update(i['bufferView'] for i in doc.get('images',[]) if 'bufferView' in i)
    remap=keep('bufferViews',views)
    for a in doc['accessors']:
        if 'bufferView' in a:a['bufferView']=remap[a['bufferView']]
        for spec in a.get('sparse',{}).values():
            if isinstance(spec,dict) and 'bufferView' in spec:spec['bufferView']=remap[spec['bufferView']]
    for i in doc.get('images',[]):
        if 'bufferView' in i:i['bufferView']=remap[i['bufferView']]
    packed=bytearray()
    for view in doc['bufferViews']:
        packed.extend(b'\0'*(-len(packed)%4)); offset=view.get('byteOffset',0)
        view['byteOffset']=len(packed);packed.extend(data[offset:offset+view['byteLength']])
    return doc, packed
