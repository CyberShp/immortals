"""Draft all front / right / plan sheets, then loft the approved sections into glTF."""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
import json
import math
import struct

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from profiles import specification, transform

HERE=Path(__file__).resolve().parent
PUBLIC=HERE.parents[1]/'public/assets/architecture'


class Design:
    def __init__(self):
        self.assets={}
        self.places=[]

    def define(self, key, label, **recipe):
        if key in self.assets:
            raise ValueError('Duplicate asset '+key)
        self.assets[key]=dict(label=label, **recipe)
        return key

    def part(self,key,label,shape,size,material,**options):
        return self.define(key,label,shape=shape,size=size,material=material,options=options)

    def group(self,key,label,children):
        return self.define(key,label,children=list(children))

    def sheet(self,key,label,children):
        return self.define(key,label,children=list(children),assembly=True)

    def cutaway(self,*keys):
        for key in keys:
            self.assets[key]["cutaway"]=True

    def place(self,key,u,v,y=0,yaw=0,**options):
        self.places.append((key,(u,y,v),(0,yaw,0),options))

    @lru_cache(None)
    def panels(self,key):
        rec=self.assets[key]
        return specification(rec['shape'],rec['size'],rec['material'],rec['options'])

    @lru_cache(None)
    def drawing(self,key):
        """2D drafting input: ordinate corners of each panel, padded to quadrilaterals."""
        rec=self.assets[key]
        if 'children' in rec:
            faces=[]; inks=[]
            for child in rec['children']:
                ref,offset,angles,scale=unpack(child)
                corners,colors=self.drawing(ref)
                matrix=transform(offset,angles,scale)
                faces.append(corners@matrix[:3,:3].T+matrix[:3,3])
                inks.append(colors)
            return np.concatenate(faces),np.concatenate(inks)
        faces=[]; inks=[]
        for poly,color in self.panels(key):
            if len(poly)<3:
                continue
            for patch in ([poly] if len(poly)<=4 else
                          [[poly[0],poly[i],poly[i+1]] for i in range(1,len(poly)-1)]):
                faces.append(patch if len(patch)==4 else [*patch,patch[-1]])
                inks.append(color)
        return np.asarray(faces,np.float32),np.asarray(inks,np.uint8)


def unpack(child):
    if len(child) not in (4,7,10):
        raise ValueError('Expected four, seven or ten entries in '+str(child))
    return child[0],tuple(child[1:4]),tuple(child[4:7] or (0,0,0)),tuple(child[7:10] or (1,1,1))


def angle_quaternion(angles):
    x,y,z=np.radians(angles)/2
    sx,sy,sz=math.sin(x),math.sin(y),math.sin(z)
    cx,cy,cz=math.cos(x),math.cos(y),math.cos(z)
    return [sx*cy*cz-cx*sy*sz,cx*sy*cz+sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz]


@lru_cache(None)
def painting_image(name):
    from inlays import texture
    return np.asarray(texture(name).convert('RGB'))


def drawing_inlays(design,key,matrix=None):
    matrix=np.eye(4) if matrix is None else matrix
    rec=design.assets[key]
    if 'painting' in rec:
        yield rec,matrix
    for child in rec.get('children',[]):
        ref,offset,angle,scale=unpack(child)
        yield from drawing_inlays(design,ref,matrix@transform(offset,angle,scale))


def draw_painted_surfaces(cell,design,key,common,mid,points,depth,view):
    sw,sh=cell.shape[1],cell.shape[0]
    a,b,normal,signx,signy=view
    for rec,matrix in drawing_inlays(design,key):
        w,h,d=rec['size']
        axis=rec.get('paintAxis','top')
        if axis=='wrap':
            faces=[]
            for direction in ([0,0,1],[0,0,-1],[1,0,0],[-1,0,0]):
                nx,_,nz=direction
                half=np.array((nz*w/2,0,-nx*d/2))
                centre=np.array((0,0,0))
                quad=np.array([centre-half+[0,h,0],centre+half+[0,h,0],centre+half,centre-half])
                faces.append((quad,direction))
            faces=[max(faces,key=lambda q:(matrix[:3,:3]@q[1])[normal])]
        elif axis=='front':
            faces=[([[-w/2,h,z],[w/2,h,z],[w/2,0,z],[-w/2,0,z]],[0,0,sign])
                   for z,sign in [(d/2,1),(-d/2,-1)]]
        else:
            faces=[([[-w/2,h,-d/2],[w/2,h,-d/2],[w/2,h,d/2],[-w/2,h,d/2]],[0,1,0])]
        for quad,outward in faces:
            if (matrix[:3,:3]@outward)[normal]<.02:
                continue
            xyz=np.asarray(quad)@matrix[:3,:3].T+matrix[:3,3]
            dest=np.float32(np.c_[(xyz[:,a]-mid[a])*common*signx+sw/2,
                                 (xyz[:,b]-mid[b])*common*signy+sh/2])
            img=painting_image(rec['painting'])
            ih,iw=img.shape[:2]
            H=cv2.getPerspectiveTransform(np.float32([(0,0),(iw-1,0),(iw-1,ih-1),(0,ih-1)]),dest)
            mask=np.full((ih,iw),255,np.uint8)
            if axis=='wrap':
                profile=rec['options']['profile']
                contour=[(.5-r,1-y) for r,y in profile]+[(.5+r,1-y) for r,y in reversed(profile)]
                mask[:]=0
                cv2.fillPoly(mask,[np.int32(np.array(contour)*[iw-1,ih-1])],255)
            elif rec['shape']=='prism' and axis=='top':
                contour=np.array(rec['options'].get('points',[(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]))
                mask[:]=0
                cv2.fillPoly(mask,[np.int32((contour+.5)*[iw-1,ih-1])],255)
            elif rec['shape']=='cylinder':
                mask[:]=0
                cv2.ellipse(mask,(iw//2,ih//2),(iw//2,ih//2),0,0,360,255,-1)
            mask=cv2.warpPerspective(mask,H,(sw,sh))
            for i in np.flatnonzero(depth>xyz[:,normal].max()+.002):
                cv2.fillConvexPoly(mask,points[i],0)
            painted=cv2.warpPerspective(img,H,(sw,sh))
            cell[mask>125]=painted[mask>125]


def write_sheet(design,key,folder):
    rec=design.assets[key]
    corners,colors=design.drawing(key)
    lo,hi=corners.min(axis=(0,1)),corners.max(axis=(0,1))
    dims=hi-lo
    width,height=1296,534
    sheet=Image.new('RGB',(width,height),'#f5f3eb')
    draw=ImageDraw.Draw(sheet)
    def text_at(x,y,string,size,fill):
        draw.text((x,y),string,font=font(size),fill=fill)
    text_at(26,11,rec['label'],30,'#213f42')
    text_at(28,56,key,15,'#5b6f70')
    text_at(width-307,28,'仙府营造  /  建筑正投影',20,'#405959')
    common=min(392/max(dims[0],dims[2],.001),316/max(dims[1],dims[2],.001))
    mid=(lo+hi)/2
    for j,(name,a,b,normal,signx,signy) in enumerate([
            ('正立面',0,1,2,1,-1),('右立面',2,1,0,-1,-1),('俯视图',0,2,1,1,1)]):
        sw,sh=412,350
        cell=np.full((sh,sw,3),(247,246,240),np.uint8)
        for x in range(6,sw,24):
            cell[:,x]=(230,233,222)
        for y in range(6,sh,24):
            cell[y,:]=(230,233,222)
        xx=(corners[:,:,a]-mid[a])*signx*common+sw/2
        yy=(corners[:,:,b]-mid[b])*signy*common+sh/2
        points=np.stack((xx,yy),axis=2).round().astype(np.int32)
        depth=corners[:,:,normal].mean(axis=1)
        normals=np.cross(corners[:,1]-corners[:,0],corners[:,2]-corners[:,0])
        lengths=np.maximum(np.linalg.norm(normals,axis=1),1e-9)
        normals=normals/lengths[:,None]
        light=np.clip(.87+.15*normals[:,1]-.08*normals[:,0]+.055*normals[:,2],.66,1.07)
        inks=np.clip(colors*light[:,None],0,255).astype(np.uint8)
        # Fixed orthographic plates are painted from their 2D section ordinates.
        keep=np.where(normals[:,normal]>.001)[0]
        for i in keep[np.argsort(depth[keep],kind='stable')]:
            cv2.fillConvexPoly(cell,points[i],inks[i].tolist(),lineType=cv2.LINE_AA)
        draw_painted_surfaces(cell,design,key,common,mid,points,depth,(a,b,normal,signx,signy))
        x=16+426*j
        sheet.paste(Image.fromarray(cell),(x,102))
        text_at(x+6,463,name+'   /   '+['FRONT','RIGHT','PLAN'][j],16,'#395556')
    text_at(23,503,'宽 %.3f    高 %.3f    深 %.3f     ·     单位：地图格'%(dims[0],dims[1],dims[2]),14,'#536868')
    sheet.save(folder/(key+'.webp'),'WEBP',quality=85,method=4)


@lru_cache(None)
def font(size):
    for path in ['/System/Library/Fonts/STHeiti Light.ttc','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','DejaVuSans.ttf']:
        try:
            return ImageFont.truetype(path,size)
        except OSError:
            continue
    return ImageFont.load_default()


def mesh_parts(panels):
    """Triangulate the section surfaces, emitting flat normals and indexed material batches."""
    batches=defaultdict(lambda: [[],[],[],{}])
    for poly,color in panels:
        if len(poly)<3:
            continue
        verts,normals,indices,seen=batches[color]
        a=np.array(poly[0])
        for i in range(1,len(poly)-1):
            b,c=np.array(poly[i]),np.array(poly[i+1])
            n=np.cross(b-a,c-a)
            l=np.linalg.norm(n)
            if l<1e-10:
                continue
            normal=tuple(round(float(x),6) for x in n/l)
            for point in (poly[0],poly[i],poly[i+1]):
                sig=(tuple(point),normal)
                idx=seen.get(sig)
                if idx is None:
                    idx=len(verts)
                    seen[sig]=idx
                    verts.append(point)
                    normals.append(normal)
                indices.append(idx)
    return {k:(np.asarray(v[0],'<f4'),np.asarray(v[1],'<f4'),np.asarray(v[2],'<u4'))
            for k,v in batches.items() if v[2]}


def finish_for(key,rec):
    material=rec['material']
    name=rec['label']
    if rec['shape'] in ('hiproof','roof') or '琉璃瓦' in name:
        return 'tile'
    if material in ('wood','redwood','darkwood') or any(c in name for c in ['木','梁','檩','檐枋','明窗','棂','床','门扇','松干','欞','榫','案足','卷棚','漆','斗栱','斗拱','栱','鼓架','竹篱']):
        return 'wood'
    if material in ('gold','bronze') or any(c in name for c in ['金','铜','贴花','铜铃','兽首','蟠','盘纹']):
        return 'metal'
    if material=='leaf' or any(c in name for c in ['药叶','松针','草','苔','荷叶','花瓣']):
        return 'foliage'
    if rec['shape']=='sections' or any(c in name for c in ['矿石','岩','露头','矿脉']):
        return 'rock'
    if material=='plaster' or '粉墙' in name or '墙心' in name:
        return 'plaster'
    if material in ('stone','lightstone','darkstone') or any(c in name for c in ['石','砖','台基','踏跺','望柱','岩','石阶','麻石','月台']):
        return 'stone'
    return 'plain'


class Gltf:
    def __init__(self,design,shared):
        self.design=design
        self.shared=shared
        self.data=bytearray()
        self.meshes={}
        self.materials={}
        self.paintings={}
        self.doc={'asset':{'version':'2.0','generator':'Xianfu architectural section loft'},
                  'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],
                  'accessors':[],'bufferViews':[],'buffers':[]}

    def accessor(self,array,kind,target,limits=False):
        data=self.data
        data.extend(b'\0'*(-len(data)%4))
        start=len(data)
        data.extend(array.tobytes())
        view={'buffer':0,'byteOffset':start,'byteLength':len(data)-start,'target':target}
        ix=len(self.doc['bufferViews'])
        self.doc['bufferViews'].append(view)
        acc={'bufferView':ix,'componentType':{'f':5126,'u':5123 if array.itemsize==2 else 5125}[array.dtype.kind],
             'count':len(array),'type':kind}
        if limits:
            acc.update(min=array.min(axis=0).tolist(),max=array.max(axis=0).tolist())
        ix=len(self.doc['accessors']); self.doc['accessors'].append(acc)
        return ix

    def material(self,color):
        if color not in self.materials:
            idx=len(self.doc['materials'])
            self.materials[color]=idx
            def linear(channel):
                v=channel/255
                return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
            self.doc['materials'].append({'name':'#%02x%02x%02x'%color,
                'pbrMetallicRoughness':{'baseColorFactor':[*map(linear,color),1.0],'metallicFactor':0,'roughnessFactor':.83},
                'doubleSided':False})
        return self.materials[color]

    def painted_material(self,name):
        if name not in self.paintings:
            from inlays import encoded
            image=encoded(name)
            self.data.extend(b'\0'*(-len(self.data)%4))
            start=len(self.data);self.data.extend(image)
            bi=len(self.doc['bufferViews'])
            self.doc['bufferViews'].append({'buffer':0,'byteOffset':start,'byteLength':len(image)})
            images=self.doc.setdefault('images',[])
            textures=self.doc.setdefault('textures',[])
            ti=len(textures)
            textures.append({'source':len(images)})
            images.append({'name':name,'bufferView':bi,'mimeType':'image/jpeg'})
            self.paintings[name]=len(self.doc['materials'])
            self.doc['materials'].append({'name':name,'pbrMetallicRoughness':{
                'baseColorFactor':[1,1,1,1],'metallicFactor':.16 if name=='array-inlay' else 0,
                'roughnessFactor':{'imperial-cloudstone':.75,'courtyard-lime':.94}.get(name,.48),
                'baseColorTexture':{'index':ti}}})
        return self.paintings[name]

    def mesh(self,key):
        if key not in self.meshes:
            if key not in self.shared:
                self.shared[key]=mesh_parts(self.design.panels(key))
            prim=[]
            for color,(verts,normals,indices) in self.shared[key].items():
                if len(verts)<65536:
                    indices=indices.astype('<u2')
                attributes={'POSITION':self.accessor(verts,'VEC3',34962,True),'NORMAL':self.accessor(normals,'VEC3',34962)}
                rec=self.design.assets[key]
                finish=self.material(color)
                if 'painting' in rec:
                    if rec.get('paintAxis')=='wrap':
                        # Duplicate the wrap seam per triangle. All normal and position
                        # attributes remain on their original flat-shaded faces.
                        corners=indices.astype(int).reshape(-1,3)
                        phased=(np.arctan2(verts[:,2],verts[:,0])/(2*np.pi)+.5)[corners]
                        is_seam=np.ptp(phased,axis=1)>.5
                        phased[is_seam]+=np.where(phased[is_seam]<.5,1,0)
                        verts,normals=verts[corners].reshape(-1,3),normals[corners].reshape(-1,3)
                        indices=np.arange(len(verts),dtype='<u2' if len(verts)<65536 else '<u4')
                        attributes={'POSITION':self.accessor(verts,'VEC3',34962,True),
                                    'NORMAL':self.accessor(normals,'VEC3',34962)}
                        uv=np.column_stack((phased.ravel(),1-verts[:,1]/rec['size'][1]))
                    elif rec.get('paintAxis')=='front':
                        uv=np.column_stack((verts[:,0]/rec['size'][0]+.5,1-verts[:,1]/rec['size'][1]))
                    else:
                        uv=verts[:,[0,2]]/np.float32([rec['size'][0],rec['size'][2]])+.5
                    attributes['TEXCOORD_0']=self.accessor(uv.astype('<f4'),'VEC2',34962)
                    finish=self.painted_material(rec['painting'])
                prim.append({'attributes':attributes,'indices':self.accessor(indices,'SCALAR',34963),'material':finish,'mode':4})
            if not prim:
                raise ValueError('Empty model '+key)
            self.meshes[key]=len(self.doc['meshes'])
            self.doc['meshes'].append({'name':key,'extras':{'finish':finish_for(key,self.design.assets[key])},'primitives':prim})
        return self.meshes[key]

    def node(self,key,offset,angles,scale=(1,1,1),extras=None):
        asset=self.design.assets[key]
        node={'name':key}
        if any(offset):
            node['translation']=offset
        if any(angles):
            node['rotation']=angle_quaternion(angles)
        if tuple(scale)!=(1,1,1):
            node['scale']=scale
        if extras is not None:
            node['extras']={'asset':key,'label':asset['label'],**extras}
        if asset.get('cutaway'):
            node.setdefault('extras',{})['cutaway']=True
        idx=len(self.doc['nodes'])
        self.doc['nodes'].append(node)
        if 'children' in asset:
            node['children']=[self.node(*unpack(ch)) for ch in asset['children']]
        else:
            node['mesh']=self.mesh(key)
        return idx

    def write(self,path,placements):
        for key,offset,angles,extras in placements:
            self.doc['scenes'][0]['nodes'].append(self.node(key,offset,angles,extras=extras))
        self.doc['buffers']=[{'byteLength':len(self.data)}]
        compact=json.dumps(self.doc,ensure_ascii=False,separators=(',',':')).encode()
        compact+=b' '*(-len(compact)%4)
        self.data.extend(b'\0'*(-len(self.data)%4))
        with path.open('wb') as f:
            f.write(struct.pack('<4sII',b'glTF',2,28+len(compact)+len(self.data)))
            f.write(struct.pack('<I4s',len(compact),b'JSON')); f.write(compact)
            f.write(struct.pack('<I4s',len(self.data),b'BIN\0')); f.write(self.data)


def build(design,name,scene_path=None):
    scene_path=scene_path or PUBLIC/(name+'.glb')
    root=HERE
    drawings=root/'drawings'
    models=root/'models'
    for folder in [drawings,models,PUBLIC]:
        folder.mkdir(parents=True,exist_ok=True)
    # Phase 1 finishes every signed orthographic drawing before any solid is written.
    for key in design.assets:
        write_sheet(design,key,drawings)
    print('Orthographic sheets written:',len(design.assets),flush=True)
    shared={}
    for key in design.assets:
        Gltf(design,shared).write(models/(key+'.glb'),[(key,(0,0,0),(0,0,0),{})])
    glb=Gltf(design,shared)
    glb.write(scene_path,design.places)
    usage=Counter()
    def count(key):
        usage[key]+=1
        for child in design.assets[key].get('children',[]):
            count(child[0])
    for key,*_ in design.places:
        count(key)
    manifest={'placements':[{'asset':k,'xyz':xyz,'rotation':rot,**extra} for k,xyz,rot,extra in design.places],
              'assets':{k:{'label':a['label'],'kind':a.get('shape','assembly'),'mapInstances':usage[k],
                           'drawing':'drawings/'+k+'.webp','model':'models/'+k+'.glb',
                           'components':[ch[0] for ch in a.get('children',[])]}
                        for k,a in design.assets.items()}}
    (root/'catalog.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=1)+'\n')
    from gallery import write_gallery
    write_gallery(root,design,usage)
    print('Map roots',len(design.places),'nodes',len(glb.doc['nodes']),'meshes',len(glb.doc['meshes']),'size',round(scene_path.stat().st_size/1e6,2),'MB')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('zones',nargs='*',default=['terrain','main','satellites','court_details','landscaping','inlays'])
    p.add_argument('--name',default='map')
    args=p.parse_args()
    import importlib
    model=Design()
    for zone in args.zones:
        importlib.import_module(zone).design(model)
    if args.name=='map':
        from tempfile import TemporaryDirectory
        from import_sculptures import FITS,RESIDENCES,postprocess
        from package_map import publish
        required=set(FITS)|set(RESIDENCES)|{'rail'}
        missing=[name for name in sorted(required) if not (HERE/'sculptures'/(name+'.glb')).is_file()]
        if missing:
            raise FileNotFoundError('Missing exterior master meshes: '+', '.join(missing))
        # Keep the normal game entry on a complete map throughout the rebuild.
        with TemporaryDirectory(prefix='.model-build-',dir=HERE) as staging:
            scene=Path(staging)/'map.glb'
            build(model,args.name,scene)
            done=set(postprocess(scene,HERE))
            if required!=done:
                raise ValueError('Incomplete map exteriors: '+', '.join(sorted(required-done)))
            from scene_finish import finish
            from refresh_scene_details import refresh
            finish(scene)
            refresh(scene)
            publish(scene,PUBLIC)
            scene.replace(PUBLIC/'map.glb')
    else:
        build(model,args.name)
