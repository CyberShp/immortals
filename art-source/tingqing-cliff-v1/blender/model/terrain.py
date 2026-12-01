"""Terraces, geologic strata, approach rocks and the ravine of Ru Zhu Bridge.

Source terrace polygons remain in plan coordinates. Their exposed sections, garden
margins and the cohesive bedrock beneath them are distinct editable mesh groups.
"""
def build_cliff_landscape():
    import json
    import math
    from pathlib import Path
    from random import Random
    import numpy as np
    from mathutils import Vector, noise
    from route_geometry import Z_PROFILES, route_knots

    rng = Random(10403)
    world_path = globals().get("WORLD")
    if isinstance(world_path, dict) and "terraces" in world_path:
        world = world_path
    else:
        options = [Path.cwd() / "inputs/navigation/world.json", Path.cwd() / "navigation/world.json"]
        for key in ("ROOT","BASE","HERE","SOURCE","PROJECT","WORLD_PATH"):
            val = globals().get(key)
            if isinstance(val,(Path,str)):
                val=Path(val)
                options.extend((val/"navigation/world.json",val/"inputs/navigation/world.json",val.parent/"navigation/world.json",val if val.suffix==".json" else val/"world.json"))
        world = json.loads(next(p for p in options if p.is_file()).read_text())
    strata = group("01a · 山体｜板岩层理与山涧")
    court_group = group("01b · 台地｜山台与石铺")
    margin_group = group("01c · 山石｜岩榫与苔岸")
    distant = group("01d · 远岫｜远山与山雾色")
    gate_group = group("01e · 玉磬｜双阙玉岩")
    def color(name, value, tex=0.15, rough=.88, metal=0):
        return mat(name, value, rough=rough, metal=metal, texture=tex)
    rocks=[color("山岩 · "+key,col,.25) for key,col in [
        ("墨青背光","#34494c"),("青灰板岩","#4b5d5d"),("寒灰夹层","#63736e"),
        ("苍青片理","#577574"),("日照石脊","#808778"),("灰青石芯","#61716c"),
        ("土黄断口","#8a8770"),("深裂缝","#394d4f"),("墨绿苔面","#506343"),
        ("橄榄苔脊","#73805a"),("阳坡苔衣","#929060")]]
    soil=[color("山坪 · "+key,col,.30) for key,col in [
        ("石尘","#9c9c86"),("浅土","#95947d"),("草石间","#838969"),
        ("细砂","#a3a18c"),("苔缘","#727c5a")]]
    paving=[color("山坪 · 错缝青灰石 "+str(i+1),c,.25) for i,c in enumerate(
        ["#a6a695","#aead99","#b5b29c","#9c9e8e","#a6a48e","#b8b39c","#9ba091"])]
    lichen=[color("山坪 · 斑驳苔衣 "+str(i+1),c,.15) for i,c in enumerate(
        ["#6f7957","#7e865f","#859065","#93936a"])]
    elevations={"gate-court":0,"midstep-court":4,"main-court":8,"north-court":24,
        "bamboo-court":8,"council-court":15,"eastridge-overlook":16.4,
        "east-bridge-west-abutment":8,"east-bridge-east-abutment":8}
    # The two abutments need rock under the actual bridge end, but their paved
    # caps are built by the route module to keep exactly one three-way junction.
    terraces=[]
    for t in world["terraces"]:
        if t["id"] in elevations:
            p=[xy(*uv) for uv in t["polygon"]]
            # Keep exteriors CCW in Blender XY, for outward normals.
            area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(p,p[1:]+p[:1]))
            if area<0:p.reverse()
            terraces.append((t["id"],t["name"],p,elevations[t["id"]]))
    segments=[]
    for p in world["paths"]:
        if p["id"] not in Z_PROFILES:continue
        knots=route_knots(p)
        for (u,v,z),(uu,vv,zz) in zip(knots,knots[1:]):
            a,b=xy(u,v),xy(uu,vv)
            dx=b[0]-a[0];dy=b[1]-a[1]
            segments.append((a[0],a[1],dx,dy,dx*dx+dy*dy,z,zz-z,p["width"]*.025,
                p["id"]=="east-inlet-span"))
    def clamp(x,a,b):return max(a,min(b,x))
    def seg_dist(x,y,s):
        ax,ay,dx,dy,ll,z,dz,w,bridge=s
        t=clamp(((x-ax)*dx+(y-ay)*dy)/ll,0.,1.)
        return math.hypot(x-ax-t*dx,y-ay-t*dy),z+t*dz
    def road_margin(x,y):
        return min(seg_dist(x,y,s)[0]-s[7] for s in segments)
    def road_ceiling(x,y):
        val=999.
        for s in segments:
            if abs(x-s[0]-s[2]*.5)>abs(s[2])*.5+s[7]+2 or abs(y-s[1]-s[3]*.5)>abs(s[3])*.5+s[7]+2:continue
            d,z=seg_dist(x,y,s)
            if d<s[7]+1.7: val=min(val,z-.27+max(0.,d-s[7]-.65)*1.9)
        return val
    def signed_distance(x,y,ps):
        inside=np.zeros_like(x,dtype=bool)
        ds=np.full_like(x,np.inf,dtype=float)
        for (a,b),(c,d) in zip(ps,ps[1:]+ps[:1]):
            dx=c-a;dy=d-b
            f=np.clip(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0.,1.)
            ds=np.minimum(ds,(x-a-f*dx)**2+(y-b-f*dy)**2)
            if abs(dy)>1e-12:
                inside^=((b>y)!=(d>y))&(x < (c-a)*(y-b)/dy+a)
        return np.where(inside,-1.,1.)*np.sqrt(ds)
    def raw_top(id,x,y,h):
        if id=="council-court":
            return 14.23+.72*clamp((y-21.)/4.,0.,1.)
        return h-.055
    def clipped_top(tid,x,y,h):
        if tid in ("north-court","eastridge-overlook","council-court","main-court","midstep-court"):
            return min(raw_top(tid,x,y,h),road_ceiling(x,y)+.015)
        return raw_top(tid,x,y,h)
    def fracnoise(x,y,scale,offset=0.):
        return noise.fractal(Vector((x/scale,y/scale,offset)),1.1,2.0,3)
    # A continuous terraformed mountain, built beneath all of the design polygons.
    spacing=1.55
    xs=np.arange(-137.,157.+spacing*.5,spacing); ys=np.arange(-112.,124.+spacing*.5,spacing)
    X,Y=np.meshgrid(xs,ys); ny,nx=X.shape
    n=np.array([fracnoise(x,y,12.,1.2) for x,y in zip(X.flat,Y.flat)]).reshape(X.shape)
    broad=np.array([fracnoise(x,y,39.,6.4) for x,y in zip(X.flat,Y.flat)]).reshape(X.shape)
    z0=-16+np.clip((Y+65.)/60,0,1.5)*2.+n*2.1+broad*5.
    # Broad side spurs unite the rock forms. The east bridge sits over a cut
    # through this rock, never on a road embankment.
    def ridge(cx,cy,rx,ry,amplitude,tilt=0):
        return amplitude*np.exp(-((X-cx-(Y-cy)*tilt)/rx)**2-((Y-cy)/ry)**2)
    z0+=ridge(-13,0,34,86,15,.09)+ridge(65,0,19,30,12,-.11)
    z0+=ridge(-55,28,24,30,12,-.28)+ridge(21,63,43,30,17,-.25)
    z0+=ridge(-72,-38,27,41,8,-.32)+ridge(90,52,20,43,15,.17)
    z0+=ridge(-71,68,18,45,19,.12)+ridge(-36,60,23,42,12,.05)
    for tid,_,ps,h in terraces:
        ds=signed_distance(X,Y,ps)
        shoulder=h-2.9+np.minimum(ds,0)*.02-np.maximum(ds,0)*(1.35+.18*np.sin(X*.12+Y*.09))+n*1.0
        z0=np.where(ds<-1.5,np.minimum(z0,h-2.0),z0)
        z0=np.maximum(z0,shoulder)
    # Narrow pedestrian approaches are hewn into a real spine of rock.
    for ax,ay,dx,dy,ll,h,dz,w,is_bridge in segments:
        tt=np.clip(((X-ax)*dx+(Y-ay)*dy)/ll,0.,1.)
        dd=np.hypot(X-ax-tt*dx,Y-ay-tt*dy)
        height=h+tt*dz
        if not is_bridge:
            z0=np.maximum(z0,height-1.55-np.maximum(dd-w,0)*(1.55+.11*np.sin(Y*.17))+n*.3)
            z0=np.minimum(z0,height-.76+np.maximum(dd-w-1.15,0)*2.45)
    # Bed of the fork ravine: a narrow west tributary visible through bridge piers.
    channel=40.3+.10*Y+2.1*np.sin((Y+13)*.084)
    channel_cut=np.exp(-((X-channel)/5.3)**2-((Y-2)/28.)**4)
    z0-=channel_cut*4.8
    # Avoid heightfield sticking out of cliff faces just inside a terrace boundary.
    for tid,_,ps,h in terraces:
        ds=signed_distance(X,Y,ps)
        z0=np.minimum(z0,h-1.0+np.maximum(ds+.8,0)*2.25)
    verts=[(float(x),float(y),float(z)) for x,y,z in zip(X.flat,Y.flat,z0.flat)]
    fs=[]; inds=[]
    def gaussian_filter(field,sigma):
        radius=math.ceil(3*sigma)
        kernel=np.exp(-.5*(np.arange(-radius,radius+1)/sigma)**2)
        kernel/=kernel.sum()
        result=field
        for axis in (0,1):
            padding=[(0,0),(0,0)];padding[axis]=(radius,radius)
            padded=np.pad(result,padding,mode="edge")
            result=np.apply_along_axis(lambda row:np.convolve(row,kernel,mode="valid"),axis,padded)
        return result
    grad_y,grad_x=np.gradient(gaussian_filter(z0,1.05),spacing)
    grade=np.hypot(grad_x,grad_y)
    field=gaussian_filter(n,2.4)+.27*broad
    for j in range(ny-1):
        for i in range(nx-1):
            a=j*nx+i;b=a+1;c=a+nx;d=c+1
            pair=[(a,b,d),(a,d,c)] if (i+j)%2 else [(a,b,c),(b,d,c)]
            slope=grade[j,i]; local=field[j,i]
            base=(3 if local>.065 else 2) if slope<.75 else (0 if local<.02 else 1)
            fs.extend(pair);inds.extend((base,base))
    def colored(name,vs,faces,mats,ids,collection,walk=False):
        o=mesh(name,vs,faces,mats,collection,walk=walk)
        o.data.polygons.foreach_set("material_index",np.array(ids,dtype=np.int32))
        return o
    bedrock=[color("主山 · "+label,c,.29) for label,c in (
        ("风化岩","#596f69"),("阳面石脊","#6e7f70"),("山苔","#6f7c58"),("草木坡","#80865f"))]
    terrain=colored("听磬崖｜连续山麓与东桥峡谷",verts,fs,bedrock,inds,strata)
    terrain.data.polygons.foreach_set("use_smooth",np.ones(len(fs),dtype=bool))
    # Interpolate colour over vertices; an individual rendered triangle should
    # never read as one solid triangular patch of moss. Workbench retains four
    # broad material zones for a legible, inexpensive solid-mode representation.
    shade=np.clip(.49+field*.91+.11*np.cos(X*.075+Y*.051)+broad*.15,0,1)
    exposure=np.clip((grade-.42)*1.27,0,1)
    def mix_rgb(left,right,t):
        return (np.asarray(left)[None,None,:]*(1-t[:,:,None])+
                np.asarray(right)[None,None,:]*t[:,:,None])
    grass=mix_rgb(linear_rgb("#5e704f"),linear_rgb("#9ba177"),shade)
    cliff=mix_rgb(linear_rgb("#546d67"),linear_rgb("#8b9881"),shade)
    rgb=grass*(1-exposure[:,:,None])+cliff*exposure[:,:,None]
    rgba=np.concatenate((rgb,np.ones((*shade.shape,1))),axis=2).astype(np.float32)
    tint=terrain.data.color_attributes.new(name="坡向与苔色",type="FLOAT_COLOR",domain="POINT")
    tint.data.foreach_set("color",rgba.reshape(-1))
    for m in bedrock:
        nodes=m.node_tree.nodes; links=m.node_tree.links
        attribute=nodes.new("ShaderNodeVertexColor"); attribute.layer_name="坡向与苔色"
        links.new(attribute.outputs["Color"],nodes.get("Principled BSDF").inputs["Base Color"])
    def ground(x,y):
        fx=clamp((x-xs[0])/spacing,0,nx-1.001); fy=clamp((y-ys[0])/spacing,0,ny-1.001)
        i,j=int(fx),int(fy);fx-=i;fy-=j
        a,b,c,d=z0[j,i],z0[j,i+1],z0[j+1,i],z0[j+1,i+1]
        if (i+j)%2:
            z=a+(b-a)*fx+(d-b)*fy if fy<fx else a+(d-c)*fx+(c-a)*fy
        else:
            z=a+(b-a)*fx+(c-a)*fy if fx+fy<1 else d+(c-d)*(1-fx)+(b-d)*(1-fy)
        return float(z)
    def inside(x,y,poly):
        cross=False
        for (a,b),(c,d) in zip(poly,poly[1:]+poly[:1]):
            if ((b>y)!=(d>y)) and x < (c-a)*(y-b)/(d-b)+a:cross=not cross
        return cross
    def boundary_distance(px,py,polygon):
        shortest=math.inf
        for (ax,ay),(bx,by) in zip(polygon,polygon[1:]+polygon[:1]):
            dx,dy=bx-ax,by-ay
            fraction=clamp(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy),0.,1.)
            shortest=min(shortest,math.hypot(px-ax-fraction*dx,py-ay-fraction*dy))
        return shortest
    def terrain_height_at(x,y):
        candidates=[ground(x,y)]
        for tid,_,ps,h in terraces:
            if inside(x,y,ps):candidates.append(clipped_top(tid,x,y,h))
        return max(candidates)
    globals()["terrain_height"]=terrain_height_at
    # Polygon clipping preserves the design's complete outline, including the
    # two concave corners of the lower landing. A simple triangulation also gives
    # cut stairs their own vertex heights instead of floating on a single n-gon.
    def clip_rect(poly,l,b,r,t):
        pts=poly
        for axis,value,sign in ((0,l,1),(0,r,-1),(1,b,1),(1,t,-1)):
            out=[]
            if not pts:break
            prev=pts[-1];prev_in=(prev[axis]-value)*sign>=0
            for p in pts:
                isin=(p[axis]-value)*sign>=0
                if isin!=prev_in:
                    f=(value-prev[axis])/(p[axis]-prev[axis])
                    out.append((prev[0]+f*(p[0]-prev[0]),prev[1]+f*(p[1]-prev[1])))
                if isin:out.append(p)
                prev=p;prev_in=isin
            pts=out
        return pts
    def face_add(vs,fs,ids,coords,idx):
        k=len(vs);vs.extend(coords);fs.append(tuple(range(k,len(vs))));ids.append(idx)
    def stratify_perimeter(tid,name,poly,h):
        shell=[]; top=[];outs=[]
        for (a,b),(c,d) in zip(poly,poly[1:]+poly[:1]):
            dx,dy=c-a,d-b;length=math.hypot(dx,dy)
            count=max(2,math.ceil(length/1.50))
            for i in range(count):
                f=i/count
                shell.append((a+dx*f,b+dy*f))
                outs.append((dy/length,-dx/length))
        N=len(shell)
        top=[clipped_top(tid,x,y,h) for x,y in shell]
        v=[]; faces=[]; ids=[]
        # Layer offsets vary gradually, with real undercut seams and diagonal cleavage.
        for layer,(fraction,over) in enumerate(((0,.0),(.04,.15),(.12,.24),(.24,.00),(.27,-.12),(.32,.22),(.53,.30),(.64,.1),(.71,.34),(1.03,.78))):
            for i,((x,y),(ox,oy),zt) in enumerate(zip(shell,outs,top)):
                wiggle=.19*math.sin(x*1.15+y*.44)+.15*math.sin(x*.34-y*.49)
                push=over+fraction*(.24+wiggle)
                xx=x+ox*push+fraction*.38; yy=y+oy*push
                toe=min(ground(xx,yy)-.65,zt-2.7)
                fall=(zt-toe)*fraction
                z=zt-fall+math.sin(x*.53+y*.30+layer*.31)*min(fraction,.15)*1.35
                v.append((xx,yy,z))
            if layer:
                for i in range(N):
                    j=(i+1)%N;k=(layer-1)*N;lo=layer*N
                    if layer==4:palette=[7,0,1]
                    elif layer in (1,2):palette=[4,2,5,6]
                    elif layer==5:palette=[2,5,3,1]
                    else:palette=[1,5,3,2,0]
                    index=palette[int(abs(math.sin(shell[i][0]*.35+shell[i][1]*.21+layer*.41))*len(palette))%len(palette)]
                    faces.extend([(k+i,lo+i,lo+j),(k+i,lo+j,k+j)]);ids.extend((index,index if rng.random()>.12 else 5))
        colored(name+"｜裸露层理",v,faces,rocks,ids,strata)
    # Mesh batches keep individual paving stones and schist flakes editable as loose parts.
    for tid,name,poly,h in terraces:
        stratify_perimeter(tid,name,poly,h)
        if "abutment" in tid:continue
        l=min(p[0] for p in poly);r=max(p[0] for p in poly)
        b=min(p[1] for p in poly);t=max(p[1] for p in poly)
        v=[];f=[];ix=[]
        for j in range(math.floor(b/2.0),math.ceil(t/2.0)):
            for i in range(math.floor(l/2.0),math.ceil(r/2.0)):
                cut=clip_rect(poly,i*2,j*2,(i+1)*2,(j+1)*2)
                if len(cut)<3:continue
                z=[clipped_top(tid,x,y,h) for x,y in cut]
                face_add(v,f,ix,[(x,y,hv-.041) for (x,y),hv in zip(cut,z)],rng.choices([0,1,2,3,4],[3,2,1,2,1])[0])
        colored(name+"｜平整基面",v,f,soil,ix,court_group,True)
        # Chiselled, staggered pavers occupy the sheltered centre. The outer ring
        # dissolves to compacted earth, moss and slanting rock rather than a sharp trim.
        v=[];f=[];ix=[]
        pitch=.93 if tid in ("council-court","main-court") else 1.12
        for row in range(math.floor(b/pitch)-1,math.ceil(t/pitch)):
            by=row*pitch
            xcur=l-2+rng.random()*1.2
            while xcur<r:
                wide=rng.uniform(1.35,2.45)*pitch
                cut=clip_rect(poly,xcur+.012,by+.013,xcur+wide-.012,by+pitch-.013)
                xcur+=wide
                if len(cut)<3:continue
                cx=sum(p[0] for p in cut)/len(cut);cy=sum(p[1] for p in cut)/len(cut)
                ds=boundary_distance(cx,cy,poly)
                if ds<1.8 and rng.random()>.10+.44*ds:continue
                zshift=rng.uniform(-.006,.006)
                face_add(v,f,ix,[(x,y,clipped_top(tid,x,y,h)-.008+zshift) for x,y in cut],rng.choices(range(7),[3,4,2,2,3,1,1])[0])
        if f:colored(name+"｜手凿错缝条石",v,f,paving,ix,court_group,True)
    # Weathered fins of slate. Different folds share a direction, like exposed
    # bedding planes, but each fin has an individual tapered cross-section.
    def schist(vs,fs,indices,cx,cy,base,length,width,height,angle,lean,
               tint,hero=False,vein=False):
        ux,uy=math.cos(angle),math.sin(angle)
        vx,vy=-uy,ux
        footprint=[(-.97,-.21),(-.59,-.91),(.28,-1.0),(.87,-.62),
                   (1.03,.12),(.49,.82),(-.36,.93),(-.83,.54)]
        length*=.5;width*=.5
        shape=[(a*rng.uniform(.89,1.06),b*rng.uniform(.93,1.08)) for a,b in footprint]
        rings=[];N=len(shape)
        for row,(lev,scale,adv) in enumerate(((0,1,0),(.32,1.02,.07),(.64,.84,.30),(.87,.53,.68),(1,.16,1.0))):
            ring=[]
            for j,(a,b) in enumerate(shape):
                wobble=rng.uniform(-.025,.025)
                aa=length*(a*scale+wobble)+lean*adv
                bb=width*(b*scale+wobble)
                xx=cx+ux*aa+vx*bb; yy=cy+uy*aa+vy*bb
                zz=base+height*lev+height*(.035*a+.022*b)*min(1.,lev*2.5)+height*wobble*.35
                ring.append((xx,yy,zz))
            rings.append(ring)
        for k,(lo,hi) in enumerate(zip(rings,rings[1:])):
            for j in range(N):
                jj=(j+1)%N
                shade=tint[(j+k//2)%len(tint)]
                face_add(vs,fs,indices,[lo[j],lo[jj],hi[jj]],shade)
                face_add(vs,fs,indices,[lo[j],hi[jj],hi[j]],shade if rng.random()>.21 else tint[(j+1)%len(tint)])
        face_add(vs,fs,indices,rings[-1],tint[-1])
        if not vein:return
        # Inlaid tapered seams on actual rock faces; keep them flush to the front
        # and down-facing side so their flaring irregular silhouette stays intact.
        for j in (0,1,2,3,5,6):
            if rng.random()<.23:continue
            loc=rng.uniform(.17,.67)
            count=rng.choice((2,3,4));start=rng.choice((0,1)) if count<4 else 0
            L=[];R=[]
            j2=(j+1)%N
            for rix in range(start,min(5,start+count+1)):
                p=rings[rix][j];q=rings[rix][j2]
                loc=clamp(loc+rng.uniform(-.14,.14),.02,.96)
                frac=.012 if rix in (start,start+count) else rng.uniform(.039,.078)
                for offset,side in ((-frac,L),(frac,R)):
                    a=loc+offset
                    xx=p[0]+(q[0]-p[0])*a;yy=p[1]+(q[1]-p[1])*a;zz=p[2]+(q[2]-p[2])*a
                    cx2=sum(s[0] for s in rings[rix])/N;cy2=sum(s[1] for s in rings[rix])/N
                    dd=max(.01,math.hypot(xx-cx2,yy-cy2))
                    eps=.016 if hero else .008
                    side.append((xx+(xx-cx2)/dd*eps,yy+(yy-cy2)/dd*eps,zz+.001))
            for a in range(len(L)-1):
                idx=8 if hero and (j+a)%4 else 7 if hero else 4
                face_add(vs,fs,indices,[L[a],R[a],R[a+1],L[a+1]],idx)
    # Keep the exposed ledges out of the three-way fork and first-person clearance.
    for tid,name,poly,h in terraces:
        if "abutment" in tid:continue
        v=[];f=[];ix=[];mv=[];mf=[];mi=[]
        for (a,b),(c,d) in zip(poly,poly[1:]+poly[:1]):
            dx=c-a;dy=d-b;ll=math.hypot(dx,dy);ox=dy/ll;oy=-dx/ll
            for j in range(max(1,int(ll/2.6))):
                t=(j+rng.uniform(.12,.90))/max(1,int(ll/2.6))
                extent=rng.uniform(1.55,3.9)
                px=a+dx*t+ox*extent;py=b+dy*t+oy*extent
                if road_margin(px,py)<3.8 or rng.random()<.37:continue
                if any(inside(px,py,other) for other_id,_,other,_ in terraces if other_id!=tid):continue
                gz=ground(px,py); cliff_top=clipped_top(tid,px,py,h)
                topz=min(cliff_top+rng.uniform(-.30,.24),gz+rng.uniform(1.1,3.2))
                for k in range(rng.randint(2,5)):
                    kk=k-1.5
                    xx=px+kk*.58+rng.uniform(-.25,.25);yy=py+kk*.74+rng.uniform(-.37,.37)
                    bottom=ground(xx,yy)-rng.uniform(.5,1.55)
                    height=max(.72,topz-bottom+rng.uniform(-.74,.40))
                    schist(v,f,ix,xx,yy,bottom,rng.uniform(2.1,4.4),rng.uniform(1.4,2.5),
                           height,rng.uniform(.44,.9),rng.uniform(.51,1.30),
                           rng.choice(((1,3,2,5,4),(0,1,3,2,5),(1,2,5,4,9))),vein=rng.random()<.21)
                # Low irregular mats of lichen on a subset of the sheltered bench.
                mx=a+dx*t-ox*rng.uniform(.45,1.28);my=b+dy*t-oy*rng.uniform(.45,1.28)
                if road_margin(mx,my)<1.6 or rng.random()<.44:continue
                rr=rng.uniform(.25,.74); npt=rng.randint(7,11)
                ps=[]
                for j2 in range(npt):
                    ang=2*math.pi*j2/npt
                    radius=rng.uniform(.55,1.16)*rr
                    xx=mx+radius*math.cos(ang)*1.2;yy=my+radius*math.sin(ang)*.67
                    if inside(xx,yy,poly):
                        ps.append((xx,yy,clipped_top(tid,xx,yy,h)+.009))
                if len(ps)>=3:face_add(mv,mf,mi,ps,rng.randrange(len(lichen)))
        if f:colored(name+"｜片岩与崖肩",v,f,rocks,ix,margin_group)
        if mf:colored(name+"｜石上苔斑",mv,mf,lichen,mi,margin_group)
    # Fault ridges break the regular terrace profile and carry the same diagonal
    # grain down into the valley. They occur in local rock families separated
    # by quiet stretches of moss, rather than as an evenly spaced perimeter.
    shelves=[
        (-19,-59,4.1,1.7),(-27,-45,4.0,2.1),(-15,-38,3.3,1.8),
        (6,-41,5.5,2.7),(-19,-29,4.5,2.2),(10,-20,3.9,2.4),
        (-33,-13,5.2,2.6),(-37,4,6.7,3.0),(-14,24,4.3,2.0),
        (-9,33,5.7,3.0),(25,23,4.0,1.9),(62,-15,4.4,2.5),
        (73,-24,3.6,2.0),(90,12,5.8,2.4),(57,24,5.6,2.8),
        (32,-23,5.3,2.2),(-51,32,7.1,3.6),(-43,53,5.4,2.9),(-66,-21,5.3,2.5),
        (88,42,7.5,3.4)]
    for ci,(cx,cy,relief,rad) in enumerate(shelves):
        vs=[];faces=[];indices=[]
        for nested in range(rng.randint(3,7)):
            x=cx+rng.uniform(-1,1)*rad
            y=cy+rng.uniform(-1,1)*rad*1.3
            if road_margin(x,y)<5.5 or any(inside(x,y,p) for _,_,p,_ in terraces):continue
            base=ground(x,y)-rng.uniform(.8,1.8)
            phi=rng.uniform(.58,1.03); hh=relief*rng.uniform(.66,1.15)
            for piece in range(rng.randint(2,4)):
                px=x+(piece-.65)*.92;py=y+(piece-.65)*.38
                schist(vs,faces,indices,px,py,base,rng.uniform(3.4,6.0),rng.uniform(1.7,3.1),
                    hh*rng.uniform(.72,1.24),phi,rng.uniform(1.35,3.6),
                    rng.choice(((5,3,2,6,4,9),(3,1,5,3,4),(1,5,2,4,9))),vein=rng.random()<.39)
        if faces:colored("听磬崖｜倾斜片岩组 %02d"%(ci+1),vs,faces,rocks,indices,margin_group)
    # Tall paired jade blades. Their crowns lean into the gateway; the lower
    # passage keeps over six metres of clearance between the two feet.
    jade=[color("玉磬阙石 · "+str(i+1),c,.30,rough=.57,metal=.07) for i,c in enumerate((
        "#304f51","#3c6160","#497471","#678681","#799891","#537c78","#899e89",
        "#75b4a3","#bcd4ac","#98ab87"))]
    gx,gy=xy(1950,2840)
    for side in (-1,1):
        vv=[]; ff=[]; ii=[]
        direction=.16 if side<0 else math.pi-.19
        # (lateral offset, depth offset, height, length, width, crown tilt).
        for dx,dy,hh,ll,ww,lean in (
            (5.88,.37,8.25 if side<0 else 7.62,3.34,2.73,2.06),
            (6.80,-.66,6.65,3.62,2.23,1.23),
            (7.75,.66,4.42,4.12,2.90,1.34),
            (5.70,1.82,5.05,3.25,2.32,1.44),
            (7.52,-1.73,2.45,3.92,2.16,.98),
            (4.98,-1.88,1.40,2.50,1.62,.39)):
            schist(vv,ff,ii,gx+side*dx,gy+dy,-.15,ll,ww,hh+.18,
                   direction+rng.uniform(-.18,.16),lean,(0,1,3,2,5,4,6),True,True)
        colored(("玉磬山门｜西阙" if side<0 else "玉磬山门｜东阙")+"· 玉脉岩刃",vv,ff,jade,ii,gate_group)
    # A broken stream in the east ravine. Its narrow, dark channel passes well
    # below the span; water streaks bend around the teeth of the streambed.
    water=[color("东桥石涧 · "+str(i),c,.09,.31,.14) for i,c in enumerate(
        ("#426965","#517c73","#608b7e","#7e9d8f","#a4b6a4"))]
    v=[];f=[];idx=[]; rv=[];rf=[];ri=[]
    for j in range(65):
        yy=-28+j*.80
        xc=40.3+.10*yy+2.1*math.sin((yy+13)*.084)
        rad=(.4+1.1*(1-math.cos(math.pi*j/64)**4))*(.95+.17*math.sin(j*.47))
        basez=ground(xc,yy)+.08
        ring=[]
        for k in range(5):
            x=xc+(k/2-1)*rad
            ring.append((x,yy,basez+.015*math.sin(j*.41+k)))
        v.extend(ring)
        if j:
            for k in range(4):
                i=j*5+k;f.append((i-5,i-4,i+1,i));idx.append(1 if k in (1,2) else 0)
        if j%3==1 and j>3 and j<60:
            rr=rng.uniform(-.50,.40)*rad
            for k in range(2):
                x=xc+rr+k*.12; d=rng.uniform(.18,.65)
                face_add(rv,rf,ri,[(x-.022,yy,basez+.035),(x+.032,yy+.035,basez+.035),
                  (x+.14,yy+d,basez+.035)],rng.choice((2,3,3,4)))
    colored("入竹桥下｜细涧",v,f,water,idx,strata)
    colored("入竹桥下｜水痕",rv,rf,water,ri,strata)
    # Closed lowland + overlapping radial ranges. The terrain is continuous in
    # every pedestrian viewing direction, including the east-facing bridge shot.
    # Irregular summits are built from overlapping broad and narrow shoulders.
    # A quiet southern saddle keeps the south-facing panorama below the courtyard.
    farfloor=mat("烟谷 · 谷底远色","#96a69a",rough=1)
    mesh("烟谷｜远山谷底", [(-700,-700,-28),(700,-700,-28),(700,700,-28),(-700,700,-28)],
        [(0,1,2,3)],farfloor,distant)
    def wrapped(theta,centre):
        return math.atan2(math.sin(theta-centre),math.cos(theta-centre))
    def cloud_range(layer,base_radius,width):
        summit=[]
        rng_crest=Random(8901+layer*163)
        for j in range(23):
            centre=math.tau*(j+rng_crest.uniform(-.42,.42))/23.
            width_angle=rng_crest.uniform(.038,.19)
            top=rng_crest.uniform(4.5,22.)*(1.12 if layer else .85)
            summit.append((centre,width_angle,top))
        ns=306; nr=21
        vv=[]; ff=[]; ids=[]; colors=[]
        from math import sin,cos
        for j in range(nr):
            t=j/(nr-1)
            for i in range(ns):
                theta=math.tau*i/ns
                north=.5+.5*sin(theta)
                bends=7.2*sin(3*theta+.8*layer)+4.7*cos(6*theta+1.61*layer)
                crest_t=.54+.11*cos(3*theta-layer)+.062*sin(5*theta+layer*.83)
                max_z=7+4*north+sum(h*math.exp(-.5*(wrapped(theta,c)/w)**2) for c,w,h in summit)
                max_z=max_z*(.56+.44*north)+layer*6.0
                envelope=(math.sin(.5*math.pi*min(t/crest_t,(1.-t)/(1.-crest_t))))**1.25
                radius=base_radius+width*t+bends+2.2*sin(9*theta+t*5.6)
                xx=11+cos(theta)*radius;yy=sin(theta)*radius
                bed=-30.8+.2*cos(theta)
                zz=bed+(max_z-bed)*envelope+fracnoise(xx+t*4,yy,17,layer+9)*2.8*envelope
                vv.append((xx,yy,zz))
                val=.30+.36*north+.18*sin(theta*2.1)+.10*envelope+fracnoise(xx,yy,38,5)*.10
                hue=max(0,min(1,val))
                dark=linear_rgb("#859b95" if not layer else "#a9bab1")
                light=linear_rgb("#a6b5a7" if not layer else "#c1c9ba")
                colors.extend([dark[c]+(light[c]-dark[c])*hue for c in range(3)]+[1.])
        for j in range(nr-1):
            for i in range(ns):
                nxt=(i+1)%ns
                a=j*ns+i;b=j*ns+nxt;c=(j+1)*ns+i;d=(j+1)*ns+nxt
                ff.extend(((a,c,b),(b,c,d)));ids.extend((0,0))
        m=mat("远岫 · "+("叠翠" if layer==0 else "天青"),
              "#99aa9f" if layer==0 else "#b4c1b4",rough=1)
        ob=colored("层峦｜"+("烟青近岭" if layer==0 else "天际远岑"),vv,ff,[m],ids,distant)
        ob.data.polygons.foreach_set("use_smooth",np.ones(len(ff),dtype=bool))
        tint=ob.data.color_attributes.new(name="山岚",type="FLOAT_COLOR",domain="POINT")
        tint.data.foreach_set("color",np.array(colors,dtype=np.float32))
        nodes=m.node_tree.nodes;links=m.node_tree.links
        attr=nodes.new("ShaderNodeVertexColor");attr.layer_name="山岚"
        shader=nodes.get("Principled BSDF")
        links.new(attr.outputs["Color"],shader.inputs["Base Color"])
        links.new(attr.outputs["Color"],shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value=.12 if layer==0 else .26
    cloud_range(0,126.,82.)
    cloud_range(1,195.,107.)
build_cliff_landscape()
