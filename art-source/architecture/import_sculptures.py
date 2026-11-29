"""Fit UV-textured exterior sculptures to the surveyed modular map.

The full-resolution albedo, ORM and tangent-space normal images remain embedded
in both the game and the individual glTF downloads. Workbench cutaways use the
original, furnished architectural assemblies.
"""
from collections import Counter
from copy import deepcopy
import ctypes
import ctypes.util
from dataclasses import dataclass
from functools import lru_cache
from io import BytesIO
import json
from pathlib import Path
import struct
from tempfile import NamedTemporaryFile

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, JpegImagePlugin

HERE = Path(__file__).resolve().parent
DTYPES = {5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
COMPONENTS = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
MESHOPT = ('EXT_meshopt_compression','KHR_meshopt_compression')


@dataclass(frozen=True)
class Fit:
    asset: str
    # Width/depth are measured in the local architectural axes before map yaw.
    dimensions: tuple
    source_yaw: float = 0
    # A campus has several separate originals; a single structure reuses its root.
    originals: tuple = ()


FITS = {
    'palace': Fit('m_palace',(6.90,4.60,6.82),-90,('m_palace_terrace','m_hall_stair','m_hall_body','m_hall_roof','m_annex','m_porch')),
    'court-lantern': Fit('m_spirit_lamp',(.2079,.7063,.2062)),
    'court-gate': Fit('m_dorm_gatehouse',(1.90,1.55,1.08),-90),
    'mountain-gate': Fit('m_mountain_gate',(4.625,2.342,1.857),-90),
    'watchtower': Fit('m_watchtower',(.827,2.690,.927),-90),
    'alchemy-house': Fit('outer-alchemy-house',(2.539,1.851,2.512),-90),
    'furnace': Fit('outer-furnace',(1.271,1.445,1.557)),
    'quarry-face': Fit('m_ore_seam',(3.033,1.369,2.377),-90),
    'quarry-derrick': Fit('m_quarry_shed',(1.228,1.528,.701),-90),
    'herbs': Fit('m_herb_flower_bed',(1.29,.54,.66),-90),
    'courtside-pine': Fit('planted-pine',(1.14,.83,.75),-90),
    'mixed-herbs': Fit('nursery-flowering-clump',(.52,.65,.42)),
    'garden-border': Fit('planted-border',(1.55,.31,.36),53.179),
    'slender-cypress': Fit('planted-cypress',(.60,1.40,.53),51.828),
    'rock-ferns': Fit('planted-ferns',(.83,.40,.53),-90),
}


REFERENCES = {
    'palace':'palace-orthos.png','court-gate':'court-gate-views.png','rail':'rail-views.png','mountain-gate':'gate-orthos.png','watchtower':'watchtower-orthos.png',
    'residence-long':'residence-orthos.png','residence-short':'residence-orthos.png','herbs':'herbs-orthos.png',
    'courtside-pine':'courtside-pine-views.png','rock-ferns':'rock-ferns-views.png',
    'court-lantern':'court-lantern-views.png','mixed-herbs':'mixed-herbs-views.png','garden-border':'garden-border-views.png','slender-cypress':'slender-cypress-views.png',
    'quarry-face':'quarry-face-views.png','quarry-derrick':'quarry-derrick-views.png',
    'furnace':'east-furnace-views.png','alchemy-house':'east-danfang-views.png',
}

RESIDENCES = {
    'residence-long': [Fit('m_dorm_west_long',(2.42,1.69,1.23),-90),
                       Fit('m_dorm_east_long',(3.27,1.81,1.39),-90),
                       Fit('m_dorm_east_south',(2.40,1.69,1.46),-90)],
    'residence-short': [Fit('m_dorm_west_south',(2.06,1.66,1.63),-90),
                        Fit('m_dorm_back',(1.94,1.72,1.54),-90)],
}

def read_glb(path):
    data = path.read_bytes()
    if data[:4]!=b'glTF' or struct.unpack_from('<I',data,4)[0]!=2:
        raise ValueError('Expected glTF 2.0: '+str(path))
    jsize=struct.unpack_from('<I',data,12)[0]
    j=json.loads(data[20:20+jsize])
    bsize,kind=struct.unpack_from('<I4s',data,20+jsize)
    if kind!=b'BIN\0':
        raise ValueError('Missing binary chunk in '+str(path))
    return j, data[28+jsize:28+jsize+bsize]


def write_glb(path,j,binary):
    j['buffers']=[{'byteLength':len(binary)}]
    compact=json.dumps(j,ensure_ascii=False,separators=(',',':')).encode()
    compact+=b' '*(-len(compact)%4)
    binary=bytearray(binary);binary.extend(b'\0'*(-len(binary)%4))
    with NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(struct.pack('<4sII',b'glTF',2,28+len(compact)+len(binary)))
        f.write(struct.pack('<I4s',len(compact),b'JSON'));f.write(compact)
        f.write(struct.pack('<I4s',len(binary),b'BIN\0'));f.write(binary)
        temp=Path(f.name)
    temp.chmod(0o644)
    temp.replace(path)


@lru_cache(None)
def decoder():
    bundled=Path('/Applications/Blender.app/Contents/Resources/lib/libmeshoptimizer.dylib')
    path=str(bundled) if bundled.exists() else ctypes.util.find_library('meshoptimizer')
    if not path:
        raise RuntimeError('This compressed GLB requires the meshoptimizer library included with Blender.')
    lib=ctypes.CDLL(path)
    for name in ('VertexBuffer','IndexBuffer','IndexSequence'):
        func=getattr(lib,'meshopt_decode'+name)
        func.argtypes=[ctypes.c_void_p,ctypes.c_size_t,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t]
        func.restype=ctypes.c_int
    return lib


ROOF_SCULPTURES={'palace','court-gate','mountain-gate','residence-long','residence-short','alchemy-house'}


def smooth(lo,hi,v):
    f=np.clip((v-lo)/(hi-lo),0.,1.)
    return f*f*(3-2*f)


def tone_blue_tiles(data,height_map=None):
    """Match the reference's slate-blue glaze, preserving brass, timber and highlights.

    Process rows in bands; 4K sources are embedded at their original resolution.
    The palace needs a stronger correction than the already neutral gate and pharmacy.
    """
    original=Image.open(BytesIO(data))
    image=np.array(original.convert('RGB'))
    for start in range(0,image.shape[0],192):
        band=image[start:start+192]
        hsv=cv2.cvtColor(band.astype(np.float32)/255.,cv2.COLOR_RGB2HSV)
        h,s,v=np.moveaxis(hsv,-1,0)
        weight=(smooth(190,202,h)*(1-smooth(231,247,h))*smooth(.36,.58,s)*
                smooth(.105,.28,v)*(1-smooth(.66,.88,v)))
        if height_map is not None:
            y=height_map[start:start+192].astype(np.float32)/255.
            # The high roof receives diffuse skylight; the matching blue glaze
            # on the lower eaves is already close to the original painting.
            v*=1-.19*smooth(.67,.83,y)*weight
            # Weathered timber in the body has warm, legible pierced carving.
            # Balance its middle range; leave gilt ridges and lamp red intact.
            warm=(smooth(9,19,h)*(1-smooth(30,40,h))*smooth(.21,.42,s)*(1-smooth(.78,.95,s))*
                  smooth(.10,.22,v)*(1-smooth(.50,.73,v))*smooth(.13,.26,y)*(1-smooth(.69,.81,y)))
            v+=.112*warm
            s*=1-.088*warm
        # Correct the bright, heavily saturated blue midtone without clipping the
        # pale kiln glints or lifting painted shadows to a uniform grey.
        s*=1-.35*weight
        v*=1-.265*weight
        corrected=cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB)
        image[start:start+192]=np.clip(np.rint(corrected*255),0,255).astype(np.uint8)
    result=BytesIO()
    if original.format=='JPEG':
        Image.fromarray(image).save(result,'JPEG',quality=94,subsampling=JpegImagePlugin.get_sampling(original))
    else:
        Image.fromarray(image).save(result,original.format or 'PNG')
    return result.getvalue()


def tone_tower_stone(data):
    original=Image.open(BytesIO(data))
    image=np.array(original.convert('RGB'))
    for start in range(0,image.shape[0],192):
        orig=image[start:start+192].astype(np.float32)/255
        hsv=cv2.cvtColor(orig,cv2.COLOR_RGB2HSV)
        h,s,v=np.moveaxis(hsv,-1,0)
        # The blue-grey shaft occupies midvalues; leave dark peepholes and
        # saturated gilding alone, bringing exposed stone into warm skylight.
        neutral=1-smooth(.22,.47,s)
        cold=smooth(155,188,h)*(1-smooth(250,285,h))
        w=(neutral+(1-neutral)*cold*.80)*smooth(.09,.27,v)*(1-smooth(.72,.96,v))
        target=.45+.63*v
        gray=np.sum(orig*np.float32([.24,.60,.16]),axis=2)
        painted=target[:,:,None]*np.float32([1.055,1.012,.970])+.19*(orig-gray[:,:,None])
        image[start:start+192]=np.clip(np.rint(255*(orig*(1-w[:,:,None])+painted*w[:,:,None])),0,255).astype(np.uint8)
    out=BytesIO()
    if original.format=='JPEG':
        Image.fromarray(image).save(out,'JPEG',quality=94,subsampling=JpegImagePlugin.get_sampling(original))
    else:
        Image.fromarray(image).save(out,original.format or 'PNG')
    return out.getvalue()

class Source:
    def __init__(self,path):
        self.j,self.binary=read_glb(path)
        self._views={}
        self.roof_views=set()
        self.warm_tower=path.stem=='watchtower'
        self.grade_palace=path.stem=='palace'
        if path.stem in ROOF_SCULPTURES or self.warm_tower:
            for mat in self.j['materials']:
                texture=mat['pbrMetallicRoughness'].get('baseColorTexture')
                if texture is not None:
                    image=self.j['textures'][texture['index']]['source']
                    self.roof_views.add(self.j['images'][image]['bufferView'])

    def view(self,i):
        if i not in self._views:
            self._views[i]=self._read_view(i)
        return self._views[i]

    def _read_view(self,i):
        v=self.j['bufferViews'][i]
        ext=next((v.get('extensions',{}).get(k) for k in MESHOPT if k in v.get('extensions',{})),None)
        if ext is None:
            offset=v.get('byteOffset',0)
            data=self.binary[offset:offset+v['byteLength']]
            if i in self.roof_views:
                if self.warm_tower:return tone_tower_stone(data)
                height=self.palace_height(i,Image.open(BytesIO(data)).size) if self.grade_palace else None
                return tone_blue_tiles(data,height)
            return data
        a=ext.get('byteOffset',0);buf=self.binary[a:a+ext['byteLength']]
        n,stride=ext['count'],ext['byteStride']
        out=ctypes.create_string_buffer(n*stride)
        fn={'ATTRIBUTES':'VertexBuffer','TRIANGLES':'IndexBuffer','INDICES':'IndexSequence'}[ext['mode']]
        lib=decoder()
        if getattr(lib,'meshopt_decode'+fn)(out,n,stride,buf,len(buf)):
            raise ValueError('Invalid meshopt block '+str(i))
        filt=ext.get('filter','NONE')
        if filt!='NONE':
            name={'EXPONENTIAL':'Exp','OCTAHEDRAL':'Oct','QUATERNION':'Quat','COLOR':'Color'}[filt]
            func=getattr(lib,'meshopt_decodeFilter'+name)
            func.argtypes=[ctypes.c_void_p,ctypes.c_size_t,ctypes.c_size_t]
            func.restype=None;func(out,n,stride)
        return out.raw

    def palace_height(self,image_view,size):
        # Rasterise original world heights into UV space to distinguish glazes
        # on different roof tiers even when Tripo packs them in the same atlas.
        parts=list(self.primitives()); all_y=np.concatenate([p['pos'][:,1] for p in parts])
        bottom,top=all_y.min(),all_y.max()
        hmap=np.zeros((size[1],size[0]),np.uint8)
        for p in parts:
            mat=self.j['materials'][p['material']]['pbrMetallicRoughness']
            tex=mat.get('baseColorTexture')
            if tex is None:continue
            image=self.j['textures'][tex['index']]['source']
            if self.j['images'][image]['bufferView']!=image_view:continue
            triangles=np.round(p['uv'][p['faces']]*np.asarray(size)-.5).astype(np.int32)
            y=(p['pos'][p['faces'],1].mean(1)-bottom)/(top-bottom)
            for uv,height in zip(triangles,np.round(y*255).astype(int)):
                cv2.fillConvexPoly(hmap,uv,int(height))
        return cv2.GaussianBlur(cv2.dilate(hmap,np.ones((3,3),np.uint8)),(3,3),.62)

    def accessor(self,i):
        a=self.j['accessors'][i];v=self.j['bufferViews'][a['bufferView']]
        dtype=np.dtype(DTYPES[a['componentType']]);dims=COMPONENTS[a['type']]
        arr=np.ndarray((a['count'],dims),dtype=dtype,buffer=self.view(a['bufferView']),
                       offset=a.get('byteOffset',0),strides=(v.get('byteStride',dims*dtype.itemsize),dtype.itemsize))
        if a.get('normalized'):
            arr=np.maximum(arr.astype(np.float32)/np.iinfo(dtype).max,-1)
        return arr

    def primitives(self):
        def descend(i,parent):
            node=self.j['nodes'][i]
            m=parent@local_matrix(node)
            for child in node.get('children',[]):
                yield from descend(child,m)
            if 'mesh' not in node:
                return
            for p in self.j['meshes'][node['mesh']]['primitives']:
                if p.get('mode',4)!=4:
                    raise ValueError('Sculpture contains a non-triangular primitive')
                attrs=p['attributes']
                pos=self.accessor(attrs['POSITION']).astype(float)
                pos=np.einsum('ij,nj->ni',m[:3,:3],pos)+m[:3,3]
                nor=np.einsum('ij,nj->ni',np.linalg.inv(m[:3,:3]).T,self.accessor(attrs['NORMAL']))
                norm=np.linalg.norm(nor,axis=1);nor/=np.maximum(norm[:,None],1e-10)
                indices=(self.accessor(p['indices'])[:,0] if 'indices' in p else np.arange(len(pos))).reshape(-1,3).copy()
                if np.linalg.det(m[:3,:3])<0:
                    indices=indices[:,::-1].copy()
                uv=(self.accessor(attrs['TEXCOORD_0']).astype('<f4') if 'TEXCOORD_0' in attrs else np.zeros((len(pos),2),'<f4'))
                color=self.accessor(attrs['COLOR_0']).astype('<f4') if 'COLOR_0' in attrs else None
                yield {'pos':pos,'nor':nor,'uv':uv,'faces':indices,'material':p['material'],'color':color}
        for i in self.j['scenes'][self.j.get('scene',0)]['nodes']:
            yield from descend(i,np.eye(4))


def local_matrix(node):
    if 'matrix' in node:
        return np.asarray(node['matrix']).reshape(4,4).T
    x,y,z,w=node.get('rotation',[0,0,0,1])
    mat=np.eye(4)
    mat[:3,:3]=np.array([[1-2*y*y-2*z*z,2*x*y-2*z*w,2*x*z+2*y*w],
                         [2*x*y+2*z*w,1-2*x*x-2*z*z,2*y*z-2*x*w],
                         [2*x*z-2*y*w,2*y*z+2*x*w,1-2*x*x-2*y*y]])@np.diag(node.get('scale',[1,1,1]))
    mat[:3,3]=node.get('translation',[0,0,0])
    return mat


def oriented(raw,angle,dimensions=None):
    # Bake the calibrated basis into positions AND normals. UV seam topology is untouched.
    yaw=np.radians(angle)
    r=np.array([[np.cos(yaw),0,np.sin(yaw)],[0,1,0],[-np.sin(yaw),0,np.cos(yaw)]])
    combined=np.concatenate([np.einsum('ij,nj->ni',r,p['pos']) for p in raw])
    lo,hi=combined.min(0),combined.max(0)
    scale=np.asarray(dimensions)/(hi-lo) if dimensions is not None else np.ones(3)
    anchor=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])
    out=[]
    for p in raw:
        pos=(np.einsum('ij,nj->ni',r,p['pos'])-anchor)*scale
        nor=np.einsum('ij,nj->ni',r,p['nor'])/scale
        nor/=np.maximum(np.linalg.norm(nor,axis=1)[:,None],1e-12)
        out.append({**p,'pos':pos.astype('<f4'),'nor':nor.astype('<f4')})
    return out


def fitted(raw,fit):
    pieces=oriented(raw,fit.source_yaw,fit.dimensions)
    if fit.asset=='m_mountain_gate':
        # Preserve the surveyed one-cell through-route between the two inner
        # columns. Displace their carved bases together with the connected beams.
        for p in pieces:
            x=p['pos'][:,0].copy()
            a=np.abs(x);ramp=np.clip(a/.36,0,1);end=np.clip((1.80-a)/.48,0,1)
            delta=.20*ramp*end
            deriv=1+.20*(np.where(a<.36,1/.36,0)*end-ramp*np.where((a>1.32)&(a<1.80),1/.48,0))
            p['pos'][:,0]+=np.sign(x)*delta
            p['nor'][:,0]/=deriv
            p['nor']/=np.maximum(np.linalg.norm(p['nor'],axis=1)[:,None],1e-12)
    elif fit.asset=='m_ore_seam':
        # The original quarry apron meets ground at the miner's standing point;
        # taper just this lip to grade so the feet remain on the rock surface.
        for p in pieces:
            x,y,z=p['pos'].T
            radius=np.sqrt(((x-.556)/.54)**2+((z-.742)/.66)**2)
            recess=(1-smooth(.32,1,radius))*(1-smooth(.26,.47,y))
            y[:]=np.maximum(0.,y-.221*recess)
    elif fit.asset=='m_quarry_shed':
        # Match the measured lean of the upper winch in the foreground.
        for p in pieces:
            p['pos'][:,0]+=.079*p['pos'][:,1]
            p['nor'][:,1]-=.079*p['nor'][:,0]
            p['nor']/=np.maximum(np.linalg.norm(p['nor'],axis=1)[:,None],1e-12)
    return pieces


def buffer_view(j,b,data,target=None):
    b.extend(b'\0'*(-len(b)%4));offset=len(b);b.extend(data)
    v={'buffer':0,'byteOffset':offset,'byteLength':len(data)}
    if target is not None:v['target']=target
    views=j.setdefault('bufferViews',[]);views.append(v)
    return len(views)-1


def store_accessor(j,b,arr,kind,target):
    arr=np.ascontiguousarray(arr)
    view=buffer_view(j,b,arr.tobytes(),target)
    if arr.dtype.kind=='f':ctype=5126
    elif arr.dtype.itemsize==2:ctype=5123
    else:ctype=5125
    acc={'bufferView':view,'componentType':ctype,'count':len(arr),'type':kind}
    if kind=='VEC3':
        acc.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
    accs=j.setdefault('accessors',[]);accs.append(acc)
    return len(accs)-1


def add_model(j,b,source,prims,key,material_offsets=None):
    # Material/texture indices are local to a GLB. Rebase them while copying the
    # original image byte streams; even the normal and metallic channels survive.
    if material_offsets is not None and source in material_offsets:
        om=material_offsets[source]
    else:
        sj=source.j
        imgs=j.setdefault('images',[]);textures=j.setdefault('textures',[])
        samplers=j.setdefault('samplers',[]);mats=j.setdefault('materials',[])
        oi,ot,os,om=map(len,(imgs,textures,samplers,mats))
        for img in sj['images']:
            if 'bufferView' not in img:
                raise ValueError('Sculpture must embed its image for offline use')
            imgs.append({**img,'bufferView':buffer_view(j,b,source.view(img['bufferView']))})
        samplers.extend(deepcopy(sj.get('samplers',[])))
        for tex in sj['textures']:
            cp=deepcopy(tex);cp['source']+=oi
            if 'sampler' in cp:cp['sampler']+=os
            textures.append(cp)
        for raw in sj['materials']:
            m=deepcopy(raw)
            for owner in [m,m.get('pbrMetallicRoughness',{})]:
                for field,tex in owner.items():
                    if field.endswith('Texture') and isinstance(tex,dict):
                        tex['index']+=ot
            mats.append(m)
        if material_offsets is not None:
            material_offsets[source]=om
    gltf_primitives=[]
    for p in prims:
        attrs={k:store_accessor(j,b,p[src],kind,34962) for k,src,kind in [
            ('POSITION','pos','VEC3'),('NORMAL','nor','VEC3'),('TEXCOORD_0','uv','VEC2')]}
        if p['color'] is not None:
            attrs['COLOR_0']=store_accessor(j,b,p['color'],'VEC'+str(p['color'].shape[1]),34962)
        flat=p['faces'].reshape(-1).astype('<u2' if len(p['pos'])<=65535 else '<u4')
        gltf_primitives.append({'attributes':attrs,'indices':store_accessor(j,b,flat,'SCALAR',34963),
                                'material':om+p['material'],'mode':4})
    meshes=j.setdefault('meshes',[]);meshes.append({'name':key,'primitives':gltf_primitives})
    return len(meshes)-1


def prune_nodes(doc):
    """Prune static nodes that cannot be seen in either camera mode."""
    old=doc['nodes']
    keep=[]
    def visit(i,visible=3):
        node=old[i];meta=node.get('extras',{})
        visible&=1 if meta.get('cutaway') else 3
        visible&=2 if meta.get('interiorOnly') else 3
        if not visible:
            return None
        ix=len(keep);out={k:v for k,v in node.items() if k!='children'};keep.append(out)
        if 'children' in node:
            kids=[k for child in node['children'] if (k:=visit(child,visible)) is not None]
            if kids:out['children']=kids
        return ix
    for scene in doc['scenes']:
        scene['nodes']=[k for target in scene['nodes'] if (k:=visit(target)) is not None]
    doc['nodes']=keep


def reconcile_usage(doc,catalog,gallery):
    """Record actual reachable occurrences in both game views, including substitutions."""
    usage=[Counter(),Counter()]
    def visit(i,visible=3):
        node=doc['nodes'][i];meta=node.get('extras',{})
        visible&=1 if meta.get('cutaway') else 3
        visible&=2 if meta.get('interiorOnly') else 3
        key=meta.get('asset',node['name'])
        for mode in range(2):
            if visible&(1<<mode):
                usage[mode][key]+=1
        for child in node.get('children',[]):
            visit(child,visible)
    roots=doc['scenes'][doc.get('scene',0)]['nodes']
    live=[]
    for i in roots:
        visit(i)
        n=doc['nodes'][i];m=n.get('extras',{})
        live.append({'asset':m.get('asset',n['name']),'xyz':n.get('translation',[0,0,0]),
                     'quaternion':n.get('rotation',[0,0,0,1]),'scale':n.get('scale',[1,1,1]),
                     'view':'interior' if m.get('interiorOnly') else ('exterior' if m.get('cutaway') else 'both')})
    catalog['runtimePlacements']=live
    for key,record in catalog['assets'].items():
        outside,inside=(counts[key] for counts in usage)
        original=record['mapInstances']
        record.update(exteriorInstances=outside,cutawayInstances=inside,mapInstances=max(outside,inside))
        if original!=record['mapInstances']:
            gallery=gallery.replace(f'{key} · 地图 {original} 件',f'{key} · 地图 {record["mapInstances"]} 件')
    return gallery


def empty_scene():
    return {'asset':{'version':'2.0','generator':'Xianfu PBR sculpture import'},'scene':0,
            'scenes':[{'nodes':[0]}],'nodes':[{}],'buffers':[]}

# Direct triangle rasterisation gives the construction drawings the exact UVs
# and blocked front/back surfaces of their downloadable counterpart.
try:
    from numba import njit
except ImportError:
    def njit(fn):
        return fn


@njit
def paint_triangles(canvas,zbuf,screen,faces,uv,normals,tex,factor,vertex_colors):
    h,w=canvas.shape[:2]
    for face in faces:
        a,b,c=face
        x0,y0,z0=screen[a];x1,y1,z1=screen[b];x2,y2,z2=screen[c]
        denom=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
        if abs(denom)<1e-9:
            continue
        left=max(0,int(np.floor(min(x0,x1,x2))));right=min(w-1,int(np.ceil(max(x0,x1,x2))))
        top=max(0,int(np.floor(min(y0,y1,y2))));bottom=min(h-1,int(np.ceil(max(y0,y1,y2))))
        for y in range(top,bottom+1):
            for x in range(left,right+1):
                aa=((y1-y2)*(x+.5-x2)+(x2-x1)*(y+.5-y2))/denom
                bb=((y2-y0)*(x+.5-x2)+(x0-x2)*(y+.5-y2))/denom
                cc=1-aa-bb
                if min(aa,bb,cc)<-1e-8:
                    continue
                depth=aa*z0+bb*z1+cc*z2
                if depth<=zbuf[y,x]:
                    continue
                zbuf[y,x]=depth
                u=(uv[a,0]*aa+uv[b,0]*bb+uv[c,0]*cc)%1
                v=(uv[a,1]*aa+uv[b,1]*bb+uv[c,1]*cc)%1
                xx=u*tex.shape[1]-.5; yy=v*tex.shape[0]-.5
                ix=int(np.floor(xx));iy=int(np.floor(yy));fx=xx-ix;fy=yy-iy
                nx=normals[a,0]*aa+normals[b,0]*bb+normals[c,0]*cc
                ny=normals[a,1]*aa+normals[b,1]*bb+normals[c,1]*cc
                nz=normals[a,2]*aa+normals[b,2]*bb+normals[c,2]*cc
                sun=max(0.,(-.38*nx+.84*ny+.38*nz)/max(1e-8,np.sqrt(nx*nx+ny*ny+nz*nz)))
                light=.83+.19*sun
                for k in range(3):
                    color=((tex[iy%tex.shape[0],ix%tex.shape[1],k]*(1-fx)+tex[iy%tex.shape[0],(ix+1)%tex.shape[1],k]*fx)*(1-fy)+
                           (tex[(iy+1)%tex.shape[0],ix%tex.shape[1],k]*(1-fx)+tex[(iy+1)%tex.shape[0],(ix+1)%tex.shape[1],k]*fx)*fy)
                    vf=vertex_colors[a,k]*aa+vertex_colors[b,k]*bb+vertex_colors[c,k]*cc if len(vertex_colors) else 1.
                    canvas[y,x,k]=min(255,max(0,color*light*(factor[k]*vf)**(1/2.2)))


def plates(source,prims,views,cell=(412,350),common_scale=None):
    positions=np.concatenate([p['pos'] for p in prims])
    lo,hi=positions.min(0),positions.max(0);middle=(lo+hi)/2
    dims=hi-lo
    scale=common_scale or min((cell[0]-22)/max(dims[0],dims[2]),(cell[1]-24)/max(dims[1],dims[2]))
    textures={}
    plates=[]
    for axis in views:
        ux,uy,uz=axis
        basis=np.array([ux,uy,uz])
        w,h=cell
        canvas=np.full((h,w,3),(247,246,240),np.uint8)
        canvas[:,6::24]=(230,233,222);canvas[6::24,:]=(230,233,222)
        zbuf=np.full((h,w),-np.inf)
        for p in prims:
            mat=source.j['materials'][p['material']]['pbrMetallicRoughness']
            if 'baseColorTexture' in mat:
                ix=source.j['textures'][mat['baseColorTexture']['index']]['source']
                if ix not in textures:
                    img=source.j['images'][ix]
                    textures[ix]=np.array(Image.open(BytesIO(source.view(img['bufferView']))).convert('RGB'))
            else:
                ix=-1
                if ix not in textures:
                    textures[ix]=np.full((1,1,3),255,np.uint8)
            screen=np.einsum('ij,nj->ni',basis,p['pos']-middle)
            screen[:,0]=screen[:,0]*scale+w/2
            screen[:,1]=screen[:,1]*scale+h/2
            colors=p['color'] if p['color'] is not None else np.empty((0,3),np.float32)
            paint_triangles(canvas,zbuf,screen,p['faces'].astype('<i4'),p['uv'],p['nor'],textures[ix],
                            np.asarray(mat.get('baseColorFactor',[1.,1.,1.,1.])),colors)
        plates.append(Image.fromarray(canvas))
    return plates,dims


FRONT=((1,0,0),(0,-1,0),(0,0,1))
RIGHT=((0,0,-1),(0,-1,0),(1,0,0))
TOP=((1,0,0),(0,0,1),(0,1,0))
BACK=((-1,0,0),(0,-1,0),(0,0,-1))
LEFT=((0,0,1),(0,-1,0),(-1,0,0))


def write_plate(source,prims,key,label,path):
    from build import font
    images,d=plates(source,prims,[FRONT,RIGHT,TOP])
    sheet=Image.new('RGB',(1296,534),'#f5f3eb');draw=ImageDraw.Draw(sheet)
    draw.text((26,11),label,font=font(30),fill='#213f42')
    draw.text((28,56),key,font=font(15),fill='#5b6f70')
    draw.text((989,28),'仙府营造  /  建筑正投影',font=font(20),fill='#405959')
    for i,(im,n) in enumerate(zip(images,['正立面   /   FRONT','右立面   /   RIGHT','俯视图   /   PLAN'])):
        x=16+i*426;sheet.paste(im,(x,102));draw.text((x+6,463),n,font=font(16),fill='#395556')
    draw.text((23,503),'宽 %.3f    高 %.3f    深 %.3f     ·     单位：地图格'%tuple(d),font=font(14),fill='#536868')
    sheet.save(path,'WEBP',quality=94,method=4)


def proof(path,destination):
    source=Source(path);prims=oriented(list(source.primitives()),0)
    images,_=plates(source,prims,[FRONT,RIGHT,BACK,LEFT,TOP],cell=(310,270))
    sheet=Image.new('RGB',(310*len(images),302),'#f5f3eb');dr=ImageDraw.Draw(sheet)
    for i,(im,name) in enumerate(zip(images,['+Z','+X','-Z','-X','TOP'])):
        sheet.paste(im,(i*310,28));dr.text((i*310+10,4),name,fill='#263744')
    sheet.save(destination)


def clip_section(attrs,faces,lower,upper):
    """Split crossing triangles at the two joint planes, including UV seams."""
    tris=attrs[faces];x=tris[:,:,0];lo=x.min(1);hi=x.max(1)
    inside=(lo>=lower)&(hi<=upper)
    crossing=(~inside)&(hi>lower)&(lo<upper)
    clipped=[]
    for triangle in tris[crossing]:
        poly=list(triangle)
        for bound,direction in [(lower,1),(upper,-1)]:
            if not np.isfinite(bound) or not poly:continue
            result=[];prev=poly[-1]
            for cur in poly:
                pc=direction*(prev[0]-bound);cc=direction*(cur[0]-bound)
                if (pc<0)!=(cc<0):
                    point=prev+(cur-prev)*(pc/(pc-cc));point[0]=bound
                    result.append(point)
                if cc>=0:result.append(cur)
                prev=cur
            poly=result
        for i in range(1,len(poly)-1):
            clipped.append((poly[0],poly[i],poly[i+1]))
    keep=tris[inside]
    if clipped:keep=np.concatenate((keep,np.asarray(clipped,dtype=attrs.dtype)))
    if not len(keep):return None
    columns,indices=np.unique(np.round(keep.reshape(-1,attrs.shape[1]),7),axis=0,return_inverse=True)
    return columns,indices.reshape(-1,3)


def rail_components(source):
    raw=list(source.primitives())
    xyz=np.concatenate([p['pos'] for p in raw])
    bounds=np.ptp(xyz,axis=0)
    angle=-90 if bounds[2]>bounds[0] else 0
    base=oriented(raw,angle,(1,.52,.19))
    points=np.concatenate([p['pos'] for p in base])
    # Post centres, rather than the outside tips of the carved caps, are the
    # survey endpoints shared by neighbouring spans.
    high=points[points[:,1]>.43]
    left=high[high[:,0]<-.22,0];right=high[high[:,0]>.22,0]
    if not len(left) or not len(right):
        raise ValueError('Rail source does not have a separate raised post at each end')
    l=(np.min(left)+np.max(left))/2;r=(np.min(right)+np.max(right))/2
    span=r-l;mid=(r+l)/2
    pillar_radius=max(.040,min(.125,((np.ptp(left)+np.ptp(right))/4)/span))
    cutoff=.5-pillar_radius
    pieces={'one-ended':[],'panel':[],'post':[]}
    for p in base:
        vertices=p['pos'].copy();vertices[:,0]=(vertices[:,0]-mid)/span
        normals=p['nor'].copy();normals[:,0]*=span
        normals/=np.maximum(np.linalg.norm(normals,axis=1)[:,None],1e-12)
        attrs=np.column_stack([vertices,normals,p['uv']]+([p['color']] if p['color'] is not None else []))
        for key,limits in [('one-ended',(-np.inf,cutoff)),('panel',(-cutoff,cutoff)),('post',(-np.inf,-cutoff))]:
            geometry=clip_section(attrs,p['faces'],*limits)
            if geometry is None:continue
            columns,indices=geometry
            columns[:,3:6]/=np.maximum(np.linalg.norm(columns[:,3:6],axis=1)[:,None],1e-12)
            if key=='post':columns[:,0]+=.5
            pieces[key].append({**p,'pos':columns[:,:3],'nor':columns[:,3:6],'uv':columns[:,6:8],
                                'color':columns[:,8:] if p['color'] is not None else None,'faces':indices})
    if not all(pieces.values()):
        raise ValueError('Railing must have two end posts and a separately reusable panel')
    return pieces


def rail_usage(key):
    if key=='m_stone_rail':
        return 'one-ended',1
    if key=='outer-rail-post':
        return 'post',1
    if key.startswith('outer-stone-bay-'):
        return 'panel',int(key.rsplit('-',1)[1])/1000
    return None


def replace_rails(j,b,source,pieces):
    meshes={};material_offsets={};replaced=set()
    for node in j['nodes']:
        key=node.get('name','');use=rail_usage(key)
        if use is None:continue
        assembly,width=use
        if assembly not in meshes:
            meshes[assembly]=add_model(j,b,source,pieces[assembly],'carved-rail-'+assembly,material_offsets)
        node.pop('children',None);node['mesh']=meshes[assembly]
        node.setdefault('extras',{})['sculpture']='rail'
        if abs(width-1)>.0001:
            scale=node.get('scale',[1.,1.,1.]).copy();scale[0]*=width;node['scale']=scale
        replaced.add(key)
    return replaced


def import_rails(root,catalog,scene,binary):
    path=root/'sculptures/rail.glb'
    if not path.exists():return False
    source=Source(path);pieces=rail_components(source)
    if not replace_rails(scene,binary,source,pieces):raise ValueError('Map has no compatible stone rail')
    # Some perimeters are gallery assemblies several levels above a single
    # carved bay. Process only assets whose source graph can contain this kit.
    @lru_cache(None)
    def uses(key):
        return rail_usage(key) is not None or any(uses(ch) for ch in catalog['assets'][key]['components'])
    for key,record in catalog['assets'].items():
        if not uses(key):continue
        path=root/'models'/(key+'.glb')
        j,b=read_glb(path);b=bytearray(b)
        if not replace_rails(j,b,source,pieces):continue
        prune_nodes(j);write_glb(path,j,b)
        compound=Source(path)
        write_plate(compound,list(compound.primitives()),key,record['label'],root/'drawings'/(key+'.webp'))
        if rail_usage(key):
            record.update(sculpture='sculptures/rail.glb',externalMesh=True)
            ref='references/'+REFERENCES['rail']
            if (root/ref).exists():record['conceptDrawing']=ref
    print('Imported carved stone rail / separate end posts and fitted panels',flush=True)
    return True

def update_compound(root,catalog,key,replacements):
    """Update the playable compound and its export from the same submodels."""
    path=root/'models'/(key+'.glb')
    j,b=read_glb(path);b=bytearray(b)
    shared_meshes={}
    for fit,source,prims in replacements:
        targets=[n for n in j['nodes'] if n.get('name')==fit.asset]
        if not targets:
            continue
        kind=(source,fit.source_yaw)
        if kind not in shared_meshes:
            shared_meshes[kind]=(add_model(j,b,source,prims,fit.asset),fit.dimensions)
        mesh,first_size=shared_meshes[kind]
        ratio=np.asarray(fit.dimensions)/np.asarray(first_size)
        for n in targets:
            n.pop('children',None)
            n['mesh']=mesh
            if np.any(np.abs(ratio-1)>1e-7):
                n['scale']=(np.asarray(n.get('scale',[1,1,1]))*ratio).tolist()
    prune_nodes(j)
    write_glb(path,j,b)
    # Keep HUD, drawings and independent model exports consistent across zoom levels.
    compound=Source(path)
    draw=list(compound.primitives())
    write_plate(compound,draw,key,catalog['assets'][key]['label'],root/'drawings'/(key+'.webp'))

def postprocess(scene_path,root):
    """Called after the modular build; a fresh map is expected on each rebuild."""
    root=Path(root);scene_path=Path(scene_path)
    # Each distinct floor plan gets its own dimensions and download. Long and
    # short residential buildings share textures only with their own typology.
    by_source={key:[fit] for key,fit in FITS.items()}
    by_source.update(RESIDENCES)
    sources=[(name,fit,root/'sculptures'/(name+'.glb')) for name,fits in by_source.items()
             if (root/'sculptures'/(name+'.glb')).is_file() for fit in fits]
    if not sources:
        return []
    j,b=read_glb(scene_path);b=bytearray(b)
    if j['asset'].get('extras',{}).get('sculptures'):
        raise ValueError('Start sculpture import from a freshly compiled modular map.')
    root_nodes=j['scenes'][j.get('scene',0)]['nodes']
    catalog_path=root/'catalog.json';catalog=json.loads(catalog_path.read_text())
    done=[];used_meshes={};loaded={};updates={}
    index_path=root/'index.html';gallery=index_path.read_text() if index_path.exists() else ''
    for name,fit,path in sources:
        prototypes=list(fit.originals) or [fit.asset]
        targets=[j['nodes'][i] for i in root_nodes if j['nodes'][i].get('name') in prototypes]
        if not targets:
            raise ValueError('No map placement for '+name)
        if name not in loaded:
            source=Source(path);loaded[name]=(source,list(source.primitives()))
        source,raw=loaded[name]
        prims=fitted(raw,fit)
        # Gallery download carries one visible exterior. The map keeps its
        # original separate interior roots and their depth ordering.
        sj=empty_scene();sb=bytearray()
        sj['nodes'][0]={'name':fit.asset,'mesh':add_model(sj,sb,source,prims,fit.asset)}
        write_glb(root/'models'/(fit.asset+'.glb'),sj,sb)
        record=catalog['assets'][fit.asset];label=record['label']
        write_plate(source,prims,fit.asset,label,root/'drawings'/(fit.asset+'.webp'))
        orient=(name,fit.source_yaw)
        if orient not in used_meshes:
            used_meshes[orient]=(add_model(j,b,source,prims,fit.asset+'-exterior'),fit.dimensions)
        mesh,base_dims=used_meshes[orient]
        ratio=np.asarray(fit.dimensions)/np.asarray(base_dims)
        # Unroofing is meaningful only for a room. A pot, herb bed or ceremonial
        # gateway remains the same object when a neighbouring house is opened.
        has_interior=name in ('palace','court-gate','alchemy-house','residence-long','residence-short')
        if not has_interior:
            # Smaller instances may live in another outdoor assembly, e.g. the
            # pond's corner lantern. Keep its transform and share the same mesh
            # and original materials as the independent full-size map roots.
            top_level=set(root_nodes)
            for idx,node in enumerate(j['nodes']):
                if idx in top_level or node.get('name')!=fit.asset:continue
                node.pop('children',None);node['mesh']=mesh
                node.setdefault('extras',{})['sculpture']=name
                if np.any(np.abs(ratio-1)>1e-7):
                    node['scale']=(np.asarray(node.get('scale',[1,1,1]))*ratio).tolist()
        for node in targets:
            node.setdefault('extras',{})['interiorOnly']=True
            if not has_interior:
                node['extras']['cutaway']=True  # removed by prune_nodes
        if name=='palace':
            # The origin of the projected palace is the centre of the courtyard
            # body; its terrace steps protrude at the southern edge.
            placements=[{'translation':[26.92,0,-3.87]}]
        else:
            placements=[{k:v for k,v in node.items() if k in ('matrix','translation','rotation','scale')} for node in targets]
        for place in placements:
            if np.any(np.abs(ratio-1)>1e-7):
                place['scale']=(np.asarray(place.get('scale',[1,1,1]))*ratio).tolist()
            ix=len(j['nodes']);root_nodes.append(ix)
            j['nodes'].append({**place,'name':fit.asset+'-exterior','mesh':mesh,
                               'extras':{'asset':fit.asset,'sculpture':name,'label':label,**({'cutaway':True} if has_interior else {})}})
        for parent,description in catalog['assets'].items():
            if fit.asset in description['components']:
                updates.setdefault(parent,[]).append((fit,source,prims))
        record.update(sculpture='sculptures/'+path.name,externalMesh=True,exteriorInstances=len(placements))
        reference='references/'+REFERENCES[name]
        if (root/reference).exists():
            record['conceptDrawing']=reference
            link=f'<a href="models/{fit.asset}.glb" download>GLB</a>'
            gallery=gallery.replace(link,link+f' · <a href="{reference}">建模原稿</a>')
        if name=='palace':
            gallery=gallery.replace(f'{fit.asset} · 地图 {record["mapInstances"]} 件',f'{fit.asset} · 地图 {len(placements)} 件')
            record['mapInstances']=len(placements)
        done.append(name)
        print('Imported',name,'vertices',sum(len(p['pos']) for p in prims),'triangles',sum(len(p['faces']) for p in prims),flush=True)
    for key,replacements in updates.items():
        update_compound(root,catalog,key,replacements)
    if import_rails(root,catalog,j,b):
        done.append('rail')
    j['asset'].setdefault('extras',{})['sculptures']=list(dict.fromkeys(done))
    prune_nodes(j)
    gallery=reconcile_usage(j,catalog,gallery)
    write_glb(scene_path,j,b)
    catalog_path.write_text(json.dumps(catalog,ensure_ascii=False,indent=1)+'\n')
    if gallery:
        index_path.write_text(gallery)
    return done


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--proof',type=Path)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    proof(args.proof,args.output)
