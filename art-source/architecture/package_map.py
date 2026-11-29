"""Publish independently cacheable glTF textures for the game. Gallery GLBs stay portable."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from PIL import Image
from import_sculptures import read_glb,write_glb


def publish(scene,destination=None):
    doc,binary=read_glb(scene)
    folder=(destination or scene.parent)/'textures'
    folder.mkdir(exist_ok=True)
    if not any('bufferView' in image for image in doc.get('images',[])):
        return
    # A repeated rail bay occupies a few dozen screen pixels at the map camera.
    # Keep the full master for palace roofs and residence joinery even at close zoom.
    material_sizes={}
    for mesh in doc['meshes']:
        name=mesh.get('name','')
        if any(k in name for k in ('rail','balustrade','baluster','planted-ferns','spirit_lamp')):
            size=1024
        elif any(k in name for k in ('planted-pine','planted-cypress','planted-border','flowering-clump','herb_flower','furnace','quarry','ore_seam','watchtower','dorm_gatehouse')):
            size=2048
        else:
            size=4096
        for part in mesh['primitives']:
            if 'material' in part:
                m=part['material']
                material_sizes[m]=max(material_sizes.get(m,0),size)
    image_limits={}
    for m,material in enumerate(doc['materials']):
        pbr=material.get('pbrMetallicRoughness',{})
        size=material_sizes.get(m,4096)
        for info,role,max_size in [(pbr.get('baseColorTexture'),'color',size),
                                   (material.get('normalTexture'),'normal',min(2048,size)),
                                   (pbr.get('metallicRoughnessTexture'),'surface',min(1024,size))]:
            if info:
                index=doc['textures'][info['index']]['source']
                if max_size>=image_limits.get(index,('',0))[1]:
                    image_limits[index]=(role,max_size)
    ranges=set()
    for i,image in enumerate(doc.get('images',[])):
        if 'bufferView' not in image:
            continue
        view_index=image.pop('bufferView')
        ranges.add(view_index)
        view=doc['bufferViews'][view_index]
        start=view.get('byteOffset',0)
        payload=binary[start:start+view['byteLength']]
        role,limit=image_limits.get(i,('color',4096))
        picture=Image.open(BytesIO(payload))
        suffix='jpg' if picture.format=='JPEG' else 'png'
        if max(picture.size)>limit:
            picture.thumbnail((limit,limit),Image.Resampling.LANCZOS)
            out=BytesIO()
            if role=='normal':
                picture.save(out,'PNG',compress_level=6)
                suffix='png'
            else:
                picture.convert('RGB').save(out,'JPEG',quality=94 if role=='color' else 92,subsampling=0)
                suffix='jpg'
            payload=out.getvalue()
        filename=role+'-'+sha256(payload).hexdigest()[:18]+'.'+suffix
        image['uri']='textures/'+filename
        image.pop('mimeType',None)
        target=folder/filename
        if not target.exists():
            target.write_bytes(payload)
    # Drop image buffer views and pack the geometry views, preserving accessor
    # indices and alignment. Only the game copy ever references external images.
    contents=bytearray()
    mapping={}
    geometry=[]
    for i,v in enumerate(doc['bufferViews']):
        if i in ranges:
            continue
        start=v.get('byteOffset',0)
        contents.extend(b'\0'*(-len(contents)%4))
        mapping[i]=len(geometry)
        geometry.append({**v,'byteOffset':len(contents)})
        contents.extend(binary[start:start+v['byteLength']])
    for a in doc['accessors']:
        if 'bufferView' in a:
            a['bufferView']=mapping[a['bufferView']]
        for key in ('indices','values'):
            sparse=a.get('sparse',{}).get(key)
            if sparse:
                sparse['bufferView']=mapping[sparse['bufferView']]
    doc['bufferViews']=geometry
    write_glb(scene,doc,contents)
    print('Published geometry',round(scene.stat().st_size/1e6,2),'MB and',len(ranges),'material images',flush=True)
