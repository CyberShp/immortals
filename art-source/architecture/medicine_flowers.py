"""Build the enclosed peony, salvia, chamomile and fern clump from its botanical plates."""
from io import BytesIO
from pathlib import Path
import json
import math
import random
import struct

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
REF = HERE / 'references'
OUT = HERE / 'sculptures' / 'mixed-herbs.glb'
RNG = random.Random(73021)
TAU = 2 * math.pi
UP = np.array([0., 1., 0.])
CELLS = ['leaf', 'sage', 'fern', 'lime', 'rose', 'blush', 'violet', 'ivory',
         'pollen', 'green-stem', 'red-stem', 'sepal', 'soil', 'moss', 'bud', 'ochre']
COLORS = [(85,99,54),(91,107,62),(111,127,54),(130,142,68),
          (156,72,69),(195,129,110),(120,88,144),(218,213,183),
          (212,162,62),(104,111,58),(120,89,53),(91,100,53),
          (103,87,56),(101,108,52),(168,94,78),(151,125,62)]


def unit(v):
    return v / max(np.linalg.norm(v), 1e-12)


def axis(angle):
    return np.array([math.cos(angle), 0., math.sin(angle)])


def uv(cell, u, v):
    i = CELLS.index(cell)
    return ((i % 4 + .04 + .92*u)/4, (i//4 + .04 + .92*v)/4)


def atlas():
    # Transfer high-frequency surface character from actual brushed leaves,
    # petals and earth on the supplied hero. Analytical venation follows the
    # longitudinal UV of each individual blade instead of the camera.
    source = np.asarray(Image.open(REF/'mixed-herbs-hero.png').convert('RGB')) / 255.
    plate = np.asarray(Image.open(REF/'mixed-herbs-views.png').convert('RGB')) / 255.
    n = 256
    y,x = np.mgrid[0:n,0:n].astype(float)/(n-1)
    center = x-.5
    albedo = np.zeros((4*n,4*n,3), np.uint8)
    normal = albedo.copy()
    packed = albedo.copy()
    noise = np.random.default_rng(422)
    tiles = [(252,205,300,239),(365,251,419,302),(463,356,535,408),
             (225,128,266,155),(310,30,361,62),(440,76,486,105),
             (544,81,580,118),(93,236,128,264),(320,35,353,60),
             (280,164,316,207),(327,101,359,145),(191,140,219,163),
             (232,455,289,474),(313,440,376,470),(331,33,381,59),(478,416,536,451)]
    for i, color in enumerate(COLORS):
        l,t,r,b = tiles[i]
        patch = cv2.resize(source[t:b,l:r], (n,n), interpolation=cv2.INTER_CUBIC)
        grain = (patch-cv2.GaussianBlur(patch,(0,0),3)).mean(2)*.20
        grain += cv2.resize(noise.normal(0,.024,(42,42)),(n,n),interpolation=cv2.INTER_CUBIC)
        grain += noise.normal(0,.017,(n,n))
        if i < 4 or i in (11,13):
            rib = np.exp(-abs(center)*83)
            # Secondary and tertiary veins split obliquely off the raised midrib.
            arc = y - .58*abs(center)**.78 + .07*center**2
            side = np.exp(-np.abs(np.sin(np.pi*(arc*9.2 + .25*np.sin(6*y))))*10)
            lace = np.exp(-abs(np.sin((arc*20+2.2*abs(center))*np.pi))*12)
            height = .066*rib + .026*side + .011*lace + .08*grain
            shade = .85 + .16*np.cos(center*np.pi) + .12*(1-y) + .20*rib + .12*side+.04*lace + grain
            rgb = np.array(color)*shade[:,:,None]
            rgb[:,:,0] += 9*(rib+side*.45)
            rough = .82
        elif i in (4,5,6,7,14):
            flutes = np.cos(53*center + 1.8*np.sin(4*y + 6*center))
            height = .028*flutes + .012*np.sin(90*center-5*y)+.07*grain
            shade = .73 + .34*(1-y)**.7 + .060*flutes + grain
            rgb = np.array(color)*shade[:,:,None]
            rgb += ((1-y)**3*.19)[:,:,None] * (np.array([235,195,168])-np.array(color))
            if i in (4,5,14): rgb[:,:,0] += 8*np.exp(-y*8)
            rough = .79
        elif i in (9,10):
            fibers=np.sin(79*x+1.3*np.sin(5*y))
            height=.018*fibers+.07*grain
            rgb=np.array(color)*(.96+.07*fibers+.14*(1-y)+grain)[:,:,None]
            rough=.84
        else:
            rock = cv2.resize(noise.normal(0,.12,(22,22)),(n,n),interpolation=cv2.INTER_CUBIC)
            extra = cv2.resize(plate[440:470,230:270].mean(2),(n,n))
            height=.08*grain+.025*rock
            rgb=np.array(color)*(.95+grain+rock*.47+.13*(extra-extra.mean()))[:,:,None]
            rough=.92
        dy,dx=np.gradient(height)
        v=np.dstack((-dx*15.,dy*15.,np.ones_like(x)))
        v/=np.linalg.norm(v,axis=2)[:,:,None]
        sy,sx=(i//4)*n,(i%4)*n
        albedo[sy:sy+n,sx:sx+n]=np.uint8(np.clip(rgb,0,255))
        normal[sy:sy+n,sx:sx+n]=np.uint8(np.clip((v*.5+.5)*255,0,255))
        packed[sy:sy+n,sx:sx+n,0]=255
        packed[sy:sy+n,sx:sx+n,1]=np.uint8(np.clip(rough*255+grain*24,0,255))
    return [Image.fromarray(a) for a in (albedo,normal,packed)]


class Mesh:
    def __init__(self, name):
        self.name=name
        self.pos=[];self.uv=[];self.faces=[];self.tint=[]
        self.organs=0

    def organ(self, vertices, coords, faces, shade):
        pts=np.asarray(vertices)
        f=np.asarray(faces,dtype=int)
        a,b,c=pts[f[:,0]],pts[f[:,1]],pts[f[:,2]]
        if np.sum(np.einsum('ij,ij->i',a,np.cross(b,c))) < 0:
            f=f[:,[0,2,1]]
        self.faces.extend((f+len(self.pos)).tolist())
        self.pos.extend(pts.tolist());self.uv.extend(coords)
        self.tint.extend([[shade,shade,shade]]*len(pts));self.organs+=1

    def spindle(self, start, rings, end, cell, shade, ucoords=None):
        # Each ring turns around the whole section. Shared closed poles and
        # end caps leave no open borders, even on the thinnest sepals.
        count=len(rings[0]); verts=[start]; uvs=[uv(cell,.5,1)]; faces=[]
        for i,ring in enumerate(rings):
            verts.extend(ring)
            uvs.extend(uv(cell,ucoords[j] if ucoords is not None else j/count,
                          1-(i+1)/(len(rings)+1)) for j in range(count))
        tip=len(verts);verts.append(end);uvs.append(uv(cell,.5,0))
        for j in range(count):
            k=(j+1)%count;faces.append([0,1+k,1+j])
            for i in range(len(rings)-1):
                a=1+i*count;faces.extend([[a+j,a+k,a+count+k],[a+j,a+count+k,a+count+j]])
            a=1+(len(rings)-1)*count;faces.append([a+j,a+k,tip])
        self.organ(verts,uvs,faces,shade)


def stem(mesh, points, radii, cell='green-stem', sides=5):
    rings=[]
    for i,p in enumerate(points):
        direction=unit(points[min(i+1,len(points)-1)]-points[max(0,i-1)])
        side=unit(np.cross(direction, np.array([1.,0.,0.]) if abs(direction[0])<.8 else UP))
        other=unit(np.cross(direction,side))
        rings.append([p+radii[i]*(side*math.cos(j*TAU/sides)+other*math.sin(j*TAU/sides)) for j in range(sides)])
    mesh.spindle(points[0]-.10*radii[0]*unit(points[1]-points[0]),rings,
                 points[-1]+.10*radii[-1]*unit(points[-1]-points[-2]),cell,RNG.uniform(.81,1.))


def ellipsoid(mesh,center,radii,cell,shade=.92,steps=4,sides=8,phase=0,rough=0):
    rings=[]
    for k in range(1,steps):
        lat=-math.pi/2+k*math.pi/steps
        rings.append([center+np.array([radii[0]*math.cos(lat)*math.cos(phase+j*TAU/sides),
                                             radii[1]*math.sin(lat),
                                             radii[2]*math.cos(lat)*math.sin(phase+j*TAU/sides)])*
                      (1+rough*math.sin(j*2.3+k*1.35)) for j in range(sides)])
    mesh.spindle(center-np.array([0,radii[1],0]),rings,center+np.array([0,radii[1],0]),cell,shade)


def blade(mesh, base, delta, width, cell='leaf', steps=6, lift=.18, teeth=.10, shade=None):
    f=unit(delta)
    side=unit(np.cross(UP,f) if abs(f[1])<.96 else np.cross(np.array([0.,0.,1.]),f))
    up=unit(np.cross(f,side))
    # A compound leaf is neither horizontal nor a billboard. Twisted margins
    # reveal both the upper face and its return fold from side elevations.
    roll=RNG.uniform(-.73,.73) if width>.011 else RNG.uniform(-.37,.37)
    side=side*math.cos(roll)+up*math.sin(roll);up=unit(np.cross(f,side))
    phase=RNG.uniform(0,TAU);length=np.linalg.norm(delta)
    narrow=width<.011
    if narrow:steps=max(3,steps-1)
    rings=[]
    for j in range(1,steps):
        t=j/steps
        mid=base+t*delta+up*math.sin(math.pi*t)*length*lift
        mid+=side*math.sin(math.pi*t)*length*.023*math.sin(phase)
        span=width*.5*(math.sin(math.pi*t)**.76)*(1.16-.30*t)
        left=span*(1+teeth*((-1)**j));right=span*(1-teeth*.72*((-1)**j))
        # Midrib, two illuminated upper facets, two margins and a convex underside.
        if narrow:
            rings.append([mid-side*left,mid+up*span*.22,mid+side*right,mid-up*span*.10])
        else:
            rings.append([mid-side*left,mid-side*.62*left+up*span*.115,
                          mid+up*span*.22,mid+side*.62*right+up*span*.105,
                          mid+side*right,mid-up*span*.095])
    coords=[0,.5,1,.49] if narrow else [0,.22,.5,.78,1,.49]
    mesh.spindle(base,rings,base+delta,cell,shade or RNG.uniform(.78,1.),coords)


def peony_leaf(mesh, origin, angle, length, cell, small=False):
    d=axis(angle)
    joint=origin+d*length*.28+UP*length*.14
    stem(mesh,[origin,joint],[.0012 if small else .00155,.00085],sides=4)
    fan=[(-.75,.62),(.73,.65),(0.,.90)]
    if not small:fan=[(-1.00,.54),(-.57,.78),(0,.95),(.57,.78),(1.00,.54)]
    for a,k in fan:
        q=axis(angle+a)
        blade(mesh,joint,q*length*k+UP*length*RNG.uniform(-.48,.22),length*k*.44,
              cell,steps=8 if not small else 6,lift=.20,teeth=.19)


def petal(mesh, base, facing, width, radius, rise, cell, phase, shade):
    side=unit(np.cross(UP,facing)); n=5; across=7
    verts=[];coords=[]
    for layer in (1,-1):
        for j in range(n):
            t=j/(n-1)
            # A narrow but finite insertion, a broad scalloped rim and layered cup.
            span=width*(.11+.89*(math.sin(t*math.pi*.63)**.87))
            for k in range(across):
                s=2*k/(across-1)-1
                wave=(.50+.50*math.cos(2.7*math.pi*s+phase))
                lip=t**4*(.035*math.cos(3*math.pi*s+phase)+.025*wave-.17*s*s)
                depth=radius*(t*.85+.24*t*t-.27*s*s*t)
                y=rise*(.65*t+.34*t*t+.19*s*s*t+lip)
                off=(.00035+.00038*math.sin(math.pi*t)) * layer
                verts.append(base+facing*(depth-.65*off)+side*(s*span)+UP*(y+off))
                coords.append(uv(cell,k/(across-1),.98-.96*t))
    rows=n*across;faces=[]
    for j in range(n-1):
        for k in range(across-1):
            a=j*across+k;b=a+1;c=b+across;d=a+across
            faces.extend([[a,b,c],[a,c,d],[a+rows,c+rows,b+rows],[a+rows,d+rows,c+rows]])
    edge=list(range(across))+[j*across+across-1 for j in range(1,n)]+list(range(rows-2,rows-across-1,-1))+[j*across for j in range(n-2,0,-1)]
    for a,b in zip(edge,edge[1:]+edge[:1]):faces.extend([[b,a,a+rows],[b,a+rows,b+rows]])
    mesh.organ(verts,coords,faces,shade)


def peony(mesh, head, size, pale=False):
    first=len(mesh.pos)
    ellipsoid(mesh,head-UP*size*.065,(size*.26,size*.24,size*.26),'sepal')
    for i in range(6):
        d=axis(i*TAU/6+.18)
        blade(mesh,head-UP*size*.12,d*size*.59+UP*size*.23,size*.26,'sepal',5)
    for row,(count,radius,width,rise) in enumerate([(11,.95,.37,.52),(10,.81,.33,.60),(8,.65,.28,.65),(7,.41,.19,.62)]):
        for i in range(count):
            angle=TAU*(i/count+row*.043)+RNG.uniform(-.035,.035)
            d=axis(angle)
            petal(mesh,head+d*size*(.12-.018*row)+UP*size*.036*row,d,
                  size*width*RNG.uniform(.91,1.1),size*radius,size*rise*RNG.uniform(.90,1.08),
                  'blush' if pale or (row>1 and i%4==0) else 'rose',angle,RNG.uniform(.84,1.))
    for i in range(22):
        t=(i+.5)/22;d=axis(i*2.39996)
        c=head+d*size*.29*math.sqrt(t)+UP*size*(.70-.16*t)+UP*RNG.uniform(0,.001)
        ellipsoid(mesh,c,(size*.039,size*.079,size*.04),'pollen',RNG.uniform(.84,1.),3,5,phase=i)
    # The flower is presented at three quarters in the original hero. Tilt
    # the whole calyx and bowl together, so the stamens remain inside its lips.
    tilt=.55 if not pale else .68
    az=.42 if not pale else -.67
    h=axis(az+math.pi/2);k=unit(np.cross(UP,h*.89+np.array([0.,0.,.11])))
    q=np.asarray(mesh.pos[first:])-head
    q=q*math.cos(tilt)+np.cross(k,q)*math.sin(tilt)+np.outer(np.einsum('ij,j->i',q,k),k)*(1-math.cos(tilt))
    mesh.pos[first:]=(q+head).tolist()


def grow_peonies(mesh):
    stems=[(-.066,.002,-.017,.565,.0033),(.048,-.028,.091,.465,.0028),
           (-.106,-.022,-.157,.376,.0022),(-.037,-.046,-.092,.503,.0024)]
    for i,(x,z,tx,h,rad) in enumerate(stems):
        foot=np.array([x,.012,z]);head=np.array([tx,h,z+(.026 if i%2==0 else -.009)])
        def point(t):return foot+(head-foot)*t+axis(i*1.7)*math.sin(t*math.pi)*.010
        stem(mesh,[point(t) for t in (0,.23,.51,.77,1.)],[rad,rad*.92,rad*.72,rad*.58,rad*.49],'red-stem',7)
        for j,t in enumerate((.23,.37,.50,.64,.76,.87)):
            a=i*1.24+j*2.39
            peony_leaf(mesh,point(t),a,(.111-.040*t)*RNG.uniform(.86,1.09),'leaf' if j%3 else 'sage', t>.72)
        if i<2:
            for k in range(3):
                peony_leaf(mesh,point(.91-.022*k),i+k*2.13,.055 if i==0 else .049,'sage',True)
            peony(mesh,head,.048 if i==0 else .0365,pale=i==1)
        else:
            ellipsoid(mesh,head,(.013,.019,.013),'bud',.96,5,9,phase=i)
            for k in range(5):
                d=axis(k*TAU/5)
                blade(mesh,head-UP*.014,d*.009+UP*.018,.011,'sepal',5,.14)
    for i in range(13):
        a=i*2.39996;foot=axis(a)*RNG.uniform(.024,.095)+UP*.016
        h=RNG.uniform(.16,.36);end=foot+axis(a)*RNG.uniform(.030,.094)+UP*h
        stem(mesh,[foot,foot*.59+end*.41,end],[.002,.0015,.0008],sides=5)
        for j,t in enumerate((.25,.46,.67,.88,1.)):
            peony_leaf(mesh,foot+(end-foot)*t,a+(j%2*2-1)*(.47+.2*j),RNG.uniform(.065,.105)*(1-.2*t),
                       ['leaf','sage','lime'][(i+j%2)%3],small=j%3!=0)
    # A continuous crown of arching basal leaves fills the lowest part of the
    # source silhouette. Taller shoots still emerge separately through it.
    for i in range(11):
        a=i*2.39996; origin=axis(a)*RNG.uniform(.042,.108)+UP*.012
        for j in range(5):
            bearing=a+j*TAU/5+RNG.uniform(-.27,.27)
            high=origin+axis(bearing)*.029+UP*RNG.uniform(.070,.148)
            stem(mesh,[origin,(origin+high)*.5,high],[.0012,.001,.00072],sides=4)
            blade(mesh,high,axis(bearing)*RNG.uniform(.051,.081)-UP*RNG.uniform(.026,.067),
                  RNG.uniform(.030,.046),'leaf' if (i+j)%3 else 'lime',7,.27,.24)


def salvia(mesh):
    for i,(x,z,h,lean) in enumerate([(.103,.004,.53,.048),(.112,-.048,.47,.072),(.134,.039,.37,.079),(.086,.045,.44,.057),(.115,-.072,.33,.064)]):
        foot=np.array([x,.015,z]);d=axis(-.58+i*.33)
        def line(t):return foot+UP*h*t+d*lean*(.33*t+.67*t*t)
        stem(mesh,[line(t) for t in (0,.30,.60,.84,1)],[.0023,.0019,.0014,.00085,.00042],'red-stem',5)
        for j,t in enumerate((.20,.33,.46,.59)):
            for flip in (-1,1):
                ray=axis(i*.62+j*.99+flip*math.pi*.5)
                blade(mesh,line(t),ray*.057*(1-.40*t)+UP*.02,.019,'sage',7,.14,.22)
        for j in range(7):
            t=.56+.053*j;center=line(t)
            for k in range(3 if j<5 else 2):
                angle=i*.9+j*1.31+k*TAU/3;ray=axis(angle);scale=(1.03-.065*j)*RNG.uniform(.86,1.06)
                throat=center+ray*.005*scale+UP*.003
                ellipsoid(mesh,throat,(.0039*scale,.0054*scale,.004*scale),'sepal',.84,3,5)
                # The calyx holds two closed, asymmetric lips characteristic of salvia.
                blade(mesh,throat,ray*.012*scale+UP*.008*scale,.0077*scale,'violet',5,.40)
                blade(mesh,throat,ray*.015*scale-UP*.0010,.0092*scale,'violet',5,.22)
        for j in range(3):
            ellipsoid(mesh,line(.913+.037*j),(.0029,.0055,.0032),'violet',.77+.07*j,4,6)


def chamomile(mesh):
    for i in range(13):
        a=i*2.39996
        foot=np.array([-.174+RNG.uniform(-.024,.018),.011,RNG.uniform(.008,.116)])
        h=RNG.uniform(.195,.325);end=foot+axis(a)*RNG.uniform(.024,.060)+UP*h
        stem(mesh,[foot,foot*.55+end*.45,end],[.0012,.0009,.00053],sides=4)
        for j in range(3):
            o=foot+(end-foot)*(.19+.18*j)
            for sign in (-1,1):blade(mesh,o,axis(a+j+sign)*.023+UP*.012,.0048,'lime',4)
        heads=[end]
        if i%2==0:
            start=foot+(end-foot)*.73;tip=start+axis(a+1.2)*.029+UP*.042
            stem(mesh,[start,tip],[.00067,.00042],sides=4);heads.append(tip)
        for tip in heads:
            radius=RNG.uniform(.011,.0145)
            for j in range(9):
                ray=axis(a+j*TAU/9)
                blade(mesh,tip+ray*radius*.15,ray*radius+UP*radius*RNG.uniform(-.21,.09),radius*.40,'ivory',4,.12)
            ellipsoid(mesh,tip+UP*.002,(radius*.29,radius*.26,radius*.29),'pollen',.98,3,8)


def ferns(mesh):
    for center,n in [((.120,.014,.081),5),((-.125,.012,.080),5),((.011,.012,.125),4),((.065,.011,-.101),4)]:
        root=np.array(center)
        for k in range(n):
            angle=k*TAU/n+RNG.uniform(-.29,.29);d=axis(angle);side=axis(angle+math.pi*.5)
            length=RNG.uniform(.075,.136);height=RNG.uniform(.063,.129)
            def spine(t):return root+d*length*t+UP*height*(1.8*t-t*t)
            stem(mesh,[spine(t) for t in (0,.38,.70,1.)],[.00125,.00085,.00049,.0002],sides=4)
            for j in range(1,8):
                t=.08+.105*j;span=length*.31*math.sin(math.pi*t)**.62
                for sign in (-1,1):
                    delta=(side*sign*.88+d*.48)*span+UP*span*.08
                    blade(mesh,spine(t),delta,span*.27,'fern' if k%3 else 'lime',4,.12,.12)
            blade(mesh,spine(.88),d*length*.19+UP*.006,.007,'fern',4)


def forest_floor(mesh):
    ellipsoid(mesh,np.array([0.,.008,0.]),(.196,.008,.13),'soil',.82,5,30,.22,.07)
    for i in range(29):
        a=i*2.39996;r=math.sqrt((i+.45)/29);c=np.array([.18*r*math.cos(a),.012,.123*r*math.sin(a)])
        ellipsoid(mesh,c,(RNG.uniform(.013,.031),RNG.uniform(.003,.008),RNG.uniform(.011,.024)),
                  'moss' if i%4 else 'soil',RNG.uniform(.72,.95),3,7,phase=a,rough=.15)
        for j in range(4):
            d=axis(a+j*TAU/4)
            blade(mesh,c+UP*.003,d*RNG.uniform(.014,.026)+UP*RNG.uniform(.003,.011),
                  RNG.uniform(.006,.012),'moss',4,.12)
    for k in range(8):
        a=k*2.39996;start=axis(a)*RNG.uniform(.012,.077)+UP*.013
        d=axis(a+.45); stem(mesh,[start,start+d*.031+UP*.001,start+d*.054-UP*.007],[.0024,.0014,.00045],'ochre',5)


def encoded(image, fmt):
    out=BytesIO()
    image.save(out,fmt,**({'quality':94,'subsampling':0} if fmt=='JPEG' else {}))
    return out.getvalue()


def write(meshes, images):
    materials=[{'name':'Botanical paint · matte leaves and petals','pbrMetallicRoughness':{
        'baseColorFactor':[1,1,1,1],'baseColorTexture':{'index':0},'metallicFactor':0,
        'roughnessFactor':1,'metallicRoughnessTexture':{'index':2}},'normalTexture':{'index':1,'scale':.52}}]
    g={'asset':{'version':'2.0','generator':'仙府 · mixed medicine botanical studies'},'scene':0,
       'scenes':[{'nodes':list(range(len(meshes)))}],'nodes':[],'meshes':[],'images':[],'textures':[],
       'materials':materials,'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}],
       'accessors':[],'bufferViews':[],'buffers':[]}
    blob=bytearray()
    def view(data, target=None):
        blob.extend(b'\0'*(-len(blob)%4));i=len(blob);blob.extend(data)
        v={'buffer':0,'byteOffset':i,'byteLength':len(data)}
        if target:v['target']=target
        g['bufferViews'].append(v);return len(g['bufferViews'])-1
    def accessor(data,kind,ctype,target):
        v=view(data.tobytes(),target)
        info={'bufferView':v,'componentType':ctype,'count':len(data),'type':kind}
        if kind=='VEC3':
            info.update(min=data.min(0).tolist(),max=data.max(0).tolist())
        g['accessors'].append(info);return len(g['accessors'])-1
    coords=np.concatenate([m.pos for m in meshes]);lo=coords.min(0);hi=coords.max(0)
    anchor=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2]);scale=np.array([.52,.65,.42])/(hi-lo)
    for i,m in enumerate(meshes):
        pos=((np.array(m.pos)-anchor)*scale).astype('<f4')
        faces=np.asarray(m.faces,dtype=int);a,b,c=pos[faces[:,0]],pos[faces[:,1]],pos[faces[:,2]]
        fn=np.cross(b-a,c-a);normal=np.zeros_like(pos,dtype=float)
        for j in range(3): np.add.at(normal,faces[:,j],fn)
        normal=(normal/np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-15)).astype('<f4')
        assert np.all(np.linalg.norm(fn,axis=1)>1e-13) and np.all(np.linalg.norm(normal,axis=1)>.99)
        # Every independently modeled organ is a two-manifold, including stem tips and petal rims.
        edges=np.sort(np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]),axis=1)
        assert np.all(np.unique(edges,axis=0,return_counts=True)[1]==2)
        attrs={'POSITION':accessor(pos,'VEC3',5126,34962),'NORMAL':accessor(normal,'VEC3',5126,34962),
               'TEXCOORD_0':accessor(np.asarray(m.uv,dtype='<f4'),'VEC2',5126,34962),
               'COLOR_0':accessor(np.asarray(m.tint,dtype='<f4'),'VEC3',5126,34962)}
        dtype='<u2' if len(pos)<=65535 else '<u4'
        ind=accessor(faces.reshape(-1).astype(dtype),'SCALAR',5123 if dtype=='<u2' else 5125,34963)
        g['meshes'].append({'name':m.name,'primitives':[{'attributes':attrs,'indices':ind,'material':0,'mode':4}]})
        g['nodes'].append({'name':m.name,'mesh':i,'extras':{'closedOrgans':m.organs}})
    for i,(image,fmt,key) in enumerate(zip(images,['JPEG','PNG','PNG'],['plant-pigments','venation-normal','matte-roughness'])):
        data=encoded(image,fmt)
        g['images'].append({'name':key,'mimeType':'image/jpeg' if fmt=='JPEG' else 'image/png','bufferView':view(data)})
        g['textures'].append({'sampler':0,'source':i})
    blob.extend(b'\0'*(-len(blob)%4));g['buffers'].append({'byteLength':len(blob)})
    j=json.dumps(g,ensure_ascii=False,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    total=12+8+len(j)+8+len(blob)
    out=struct.pack('<III',0x46546C67,2,total)+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(blob),0x004e4942)+blob
    temp=OUT.with_suffix('.tmp');temp.write_bytes(out);temp.replace(OUT)
    print(OUT, len(out), 'bytes,',sum(len(m.faces) for m in meshes),'triangles,',sum(m.organs for m in meshes),'closed organs')


if __name__=='__main__':
    parts=[]
    for name,grow in [('Paeonia · lobed leaves and double flowers',grow_peonies),
                      ('Salvia · opposite leaves and violet whorls',salvia),('Chamomile · ray florets and gold discs',chamomile),
                      ('Fern · pinnae and rachises',ferns),('Root mat · moss and earth',forest_floor)]:
        m=Mesh(name);grow(m);parts.append(m)
    write(parts,atlas())
