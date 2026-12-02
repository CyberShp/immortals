"""South glazed roof of 问衡堂 in hall-local metres (+Y points north).

The surviving north half of the R1 end hips meets the new work at y=4.90.
The upper part of the south flank shares the original ridge and gable shoulders.
"""
from bisect import bisect_left
from math import atan, ceil, cos, floor, pi, sin, sqrt
from mathutils import Matrix, Vector

CX, CY = 8.75, 4.90
W, D = 9.775, 5.95
SPLIT = .47
INSET = D*.72
RISE = D*.53
SLOPE = .34/1.20
PITCH = atan(SLOPE)
DECK_H = 4.91 + .25*SLOPE + (.14+.073+.104)/cos(PITCH)-.002


def clamp(x, lower=0., upper=1.):
    return max(lower,min(upper,x))


def ease(t):
    t=clamp(t)
    return t*t*(3-2*t)


def half_width(t):
    return W-INSET+INSET*max(0.,(t-SPLIT)/(1-SPLIT))


def old_end_height(t):
    # The R1 end-return seam is a ten-segment polygon, not an analytic surface.
    u=clamp((t-SPLIT)/(1-SPLIT))*10
    i=min(9,int(u)); mix=u-i
    a=SPLIT+(1-SPLIT)*i/10; b=SPLIT+(1-SPLIT)*(i+1)/10
    return 4.76 + RISE*((1-a)**1.65*(1-mix)+(1-b)**1.65*mix)


def south_flank(h,t):
    width=half_width(t)
    q=h/width
    swing=ease((t-SPLIT)/(1-SPLIT))
    # A straight centre bay, fan-shaped outside quarters and a slightly splayed
    # plan at the last few tiles. The top two thirds use the R1 gable section.
    x=CX+h+.33*q*abs(q)**5*swing**2
    y=CY-D*t+(.095-.44*abs(q)**6)*swing
    old=4.76+RISE*max(0.,1-t)**1.65+.88*(abs(h)/W)**5.5*t**2.5
    blend=ease((t-SPLIT)/.11)
    z=old*(1-blend)+(DECK_H+SLOPE*y)*blend + 1.03*abs(q)**7*swing**1.65
    return Vector((x,y,z))


def surface(face,h,t):
    if face=="south":
        return south_flank(h,t)
    sign=1 if face=="east" else -1
    width=half_width(t); eta=h/(D*t)
    boundary=south_flank(sign*width,t)
    # At the seam (eta=0) all three coordinates agree with the retained R1 end
    # panel. At the diagonal (eta=1) both new surfaces evaluate the identical point.
    x=CX+sign*width+(boundary.x-CX-sign*width)*abs(eta)**2.2
    y=CY-h+(boundary.y-CY+D*t)*eta**2
    base=old_end_height(t)
    z=base+(boundary.z-base)*abs(eta)**2.4
    return Vector((x,y,z))


def domain(face,t):
    return (-half_width(t),half_width(t)) if face=="south" else (0.,D*t)


def build(api):
    def put(key,loc,rot=(0,0,0),scale=(1,1,1),group="瓦作"):
        api.put(key,tuple(loc),tuple(rot),scale=tuple(scale),group=group)

    class Part:
        def __init__(self): self.v=[]; self.f=[]
        def skin(self,verts,faces):
            n=len(self.v);self.v.extend(tuple(p) for p in verts)
            self.f.extend(tuple(n+j for j in f) for f in faces)
        def rings(self,rings):
            count=len(rings[0]); nr=len(rings)
            fs=[tuple(range(count-1,-1,-1))]
            for i in range(nr-1):
                a=i*count;b=a+count
                fs.extend((a+j,a+(j+1)%count,b+(j+1)%count,b+j) for j in range(count))
            fs.append(tuple(range((nr-1)*count,nr*count)))
            self.skin([p for r in rings for p in r],fs)
        def weld_and_seal(self):
            """Weld all cut polygons in this one tile, then close the sawn edges."""
            welded={}; verts=[];faces=[]
            for face in self.f:
                remapped=[]
                for index in face:
                    vertex=self.v[index]
                    cell=tuple(round(v,6) for v in vertex)
                    if cell not in welded:
                        welded[cell]=len(verts);verts.append(vertex)
                    ix=welded[cell]
                    if not remapped or remapped[-1]!=ix: remapped.append(ix)
                if len(remapped)>1 and remapped[0]==remapped[-1]:remapped.pop()
                if len(set(remapped))==len(remapped) and len(remapped)>=3:faces.append(remapped)
            if not faces:
                self.v=[];self.f=[];return
            import bmesh
            bm=bmesh.new()
            bv=[bm.verts.new(v) for v in verts]
            for ids in faces:
                try:bm.faces.new([bv[ix] for ix in ids])
                except ValueError:continue
            # Each component's boundary is filled independently (a cap tile may
            # carry a lotus boss, petals and a beaded border as separate shells).
            boundary=[e for e in bm.edges if e.is_boundary]
            if boundary:
                bmesh.ops.holes_fill(bm,edges=boundary,sides=0)
            # Numerical grazing against the crop can leave tiny needle faces,
            # especially where a hip ridge just clips the tip of a decorative petal.
            bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=0.000001)
            boundary=[e for e in bm.edges if e.is_boundary]
            if boundary:bmesh.ops.holes_fill(bm,edges=boundary,sides=0)
            bm.verts.index_update()
            self.v=[tuple(v.co) for v in bm.verts]
            self.f=[tuple(v.index for v in f.verts) for f in bm.faces]
            bm.free()
        def finish(self,key,title,material,group,pivot=None):
            if not self.f:return
            if pivot is None:
                pivot=tuple((min(v[i] for v in self.v)+max(v[i] for v in self.v))*.5 for i in range(3))
            local=[(x-pivot[0],y-pivot[1],z-pivot[2]) for x,y,z in self.v]
            api.mesh(key,title,local,self.f,material)
            put(key,pivot,group=group)

    def direction(face):
        # x of each tile is viewed from the corresponding exterior elevation.
        return -1 if face=="east" else 1
    def tangent(face,h,t,dt=0.):
        eps=.00025
        ht=(surface(face,h+.003,t)-surface(face,h-.003,t))/.006*direction(face)
        a=clamp(t+(dt or eps)/2,0,1);b=clamp(t-(dt or eps)/2,SPLIT if face!="south" else 0,1)
        if a<=b:a=b+eps
        up=surface(face,h,b)-surface(face,h,a)
        right=ht.normalized()
        upwards=(up-right*up.dot(right)).normalized()
        normal=right.cross(upwards).normalized()
        return right,upwards,normal,ht.length
    def sampled_surface(face,t0,t1,h0,h1,n):
        return [surface(face,h0+(h1-h0)*j/n,t0+(t1-t0)*j/n) for j in range(n+1)]
    def support_curve(part,pts,profile):
        # A closed swept timber or fired-clay section; use the slope tangent and
        # its horizontal cross-axis. Angled sockets and rafter tips are real solids.
        rings=[]
        for i,p in enumerate(pts):
            v=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
            a=Vector((-v.y,v.x,0)).normalized(); b=v.cross(a).normalized()
            sec=profile(i/(len(pts)-1)) if callable(profile) else profile
            rings.append([p+a*x+b*y for x,y in sec])
        part.rings(rings)
    def oval(w,h,n=12):
        return [(w*cos(i*2*pi/n),h*sin(i*2*pi/n)) for i in range(n)]

    # Each purlin joint is directly over one of the six column lines. The wings
    # beyond the columns bear on the corner beams and fan rafters, not long poles.
    cuts=[-.19,3.14,7.06,10.44,14.36,17.69]
    for y,z in ((-.25,4.91),(.95,5.25)):
        for a,b in zip(cuts,cuts[1:]):
            put("eave_purlin",((a+b)/2,y,z),scale=((b-a)/4.68,1,1),group="檩与角梁")

    # The dark fired bedding closes the tiny gaps between individual pans. The
    # boarded underside is split across the fall of the roof into physical boards.
    # Neighbouring boards share a hairline joint across their thickness.
    def board_band(face,t0,t1,thick,top,part,nw,start=0.,end=1.):
        rings=[]
        for k in range(4):
            t=t0+(t1-t0)*k/3
            a,b=domain(face,t)
            edge=[surface(face,a+(b-a)*(start+(end-start)*j/nw),t) for j in range(nw+1)]
            p=[v+Vector((0,0,top)) for v in edge]
            p+=[v+Vector((0,0,top-thick)) for v in reversed(edge)]
            rings.append(p)
        part.rings(rings)

    for face,cn in (("south","南坡"),("west","西南翼"),("east","东南翼")):
        tmin=0 if face=="south" else SPLIT
        bedding=Part()
        nrows=24 if face=="south" else 17
        across=92 if face=="south" else 42
        for k in range(nrows):
            t0=tmin+(1-tmin)*k/nrows;t1=tmin+(1-tmin)*(k+1)/nrows
            board_band(face,t0,t1,.012,-.002,bedding,across)
            h0,h1=domain(face,(t0+t1)*.5)
            # Alternate butt joints over the rafter grid. Planks in the central
            # bays are 3.12 m long, with shorter trimmers at the hip edge.
            shift=(1.56 if k%2 else 0.)
            joints=[(v-h0)/(h1-h0) for j in range(-5,6)
                   if h0+.38<(v:=j*3.12+shift)<h1-.38]
            limits=[0.,*joints,1.]
            for plank,(u,v) in enumerate(zip(limits,limits[1:]),1):
                boards=Part()
                margin=.00045/(h1-h0)
                board_band(face,t0+.0001,t1-.0001,.036,-.014,boards,
                           max(3,ceil(across*(v-u))),u+margin,v-margin)
                boards.finish(face+f"_roof_boards_{k+1:02d}_{plank:02d}",
                    cn+f"｜望板 {k+1:02d}排 {plank:02d}","timber","瓦床与望板")
        bedding.finish(face+"_roof_bed",cn+"｜灰背瓦床","tile","瓦床与望板")

    def rafter_bearings(pos,axis,index):
        # A short compound-scribed pack takes the increasing lift of the side
        # rafters. The bottom follows the round purlin, the upper surface the
        # actual underside of its tilted rafter, rather than a nominal plane.
        for label,yc,zc in (("front",-.25,4.91),("rear",.95,5.25)):
            def lowest_wood(dx,y):
                center=pos+axis*((y-pos.y)/axis.y)
                aa=1-axis.z**2; bb=-2*axis.x*axis.z*dx
                cc=dx**2*(1-axis.x**2)-.073**2
                return center.z+(-bb-sqrt(max(0.,bb*bb-4*aa*cc)))/(2*aa)
            def purlin_top(y):return zc+sqrt(max(0.,.14**2-(y-yc)**2))
            if min(lowest_wood(0,yc+dy)-purlin_top(yc+dy)
                   for dy in (-.055,-.04,-.025,0,.02))<.006:continue
            collars=[]
            for j in range(11):
                y=yc-.088+.142*j/10
                center=pos+axis*((y-pos.y)/axis.y)
                hw=.049 if j in (0,10) else .055
                bottom=purlin_top(y)-.0011
                upper=[]
                for k in range(13):
                    dx=(k/6-1)*hw
                    upper.append((center.x+dx,y,max(bottom+.004,lowest_wood(dx,y)+.0016)))
                collars.append(upper+[(x,y,bottom) for x,_,_ in reversed(upper)])
            timber=Part();timber.rings(collars)
            timber.finish(f"south_rafter_seat_{label}_{index:02d}",
                 ("前檩" if label=="front" else "后檩")+f"｜随升椽枕 {index:02d}",
                 "timber","檩与角梁")
    # Use the actual three roof faces as a bearing envelope, including the two
    # diagonal crossings. A tangent taken just at the upturned lip can otherwise
    # lift a long straight rafter through the opposite roof.
    from mathutils.bvhtree import BVHTree
    av=[];af=[]
    for face in ("south","east","west"):
        low=0 if face=="south" else SPLIT
        cols=96 if face=="south" else 44
        nrows=64
        start=len(av)
        for j in range(nrows+1):
            t=low+(1-low)*j/nrows
            h0,h1=domain(face,t)
            av.extend(surface(face,h0+(h1-h0)*i/cols,t) for i in range(cols+1))
        for j in range(nrows):
            for i in range(cols):
                a=start+j*(cols+1)+i
                af.append((a,a+1,a+cols+2,a+cols+1))
    envelope=BVHTree.FromPolygons(av,af)
    def at_deck(x,y):
        hit=envelope.ray_cast(Vector((x,y,9.)),Vector((0,0,-1)))[0]
        return hit.z if hit else None
    def base_center(y):return DECK_H+SLOPE*y-.104/cos(PITCH)
    source_length=(1.02+1.235)/cos(PITCH)
    for i in range(-27,28):
        h=i*.26
        x=CX+h
        y0=south_flank(h,1.).y+.078
        y1=1.36
        # Stop inside the diagonal corner beam, with a real bearing beyond the
        # rear purlin. The remainder is a scribed tail along the upper deck.
        for j in range(81):
            t=1-j/150
            outer=south_flank(half_width(t),t)
            if x-CX>=outer.x-CX-.095 or CX-x>=outer.x-CX-.095:
                y1=min(y1,outer.y-.045)
                break
        y1=max(1.02,y1)
        def lift_limit(y):
            vals=[at_deck(x+xx,y) for xx in (-.073,0.,.073)]
            return min((v for v in vals if v is not None),default=DECK_H+SLOPE*y)-DECK_H-SLOPE*y
        l0=max(0.,lift_limit(y0+.012)-.006)
        l1=max(0.,lift_limit(y1)-.006)
        factor=1.
        for j in range(35):
            f=j/34
            lift=l0*(1-f)+l1*f
            if lift>.00001:
                factor=min(factor,clamp((lift_limit(y0+(y1-y0)*f)-.004)/lift))
        p=Vector((x,y0,base_center(y0)+factor*l0))
        tail=Vector((x,y1,base_center(y1)+factor*l1))
        axis=(tail-p).normalized(); angle=atan(axis.z/axis.y)
        put("round_rafter",p,(angle,0,0),scale=(1,(tail-p).length/source_length,1),
            group="檐椽与翼角扇椽")
        rafter_bearings(p,axis,i+28)
        # Stop if the geometric diagonal crosses this column of rafters.
        ta,tb=0.,1.
        for j in range(24):
            t=(ta+tb)/2
            if south_flank(h,t).y>tail.y:ta=t
            else:tb=t
        pts=[tail.copy()]
        for j in range(1,27):
            t=ta*(1-j/26)
            if abs(h)>half_width(t)-.095:break
            nn=tangent("south",h,max(.001,t))[2]
            pts.append(south_flank(h,t)-Vector((0,0,.113/max(.54,nn.z))))
        if len(pts)>1:
            upper=Part();support_curve(upper,pts,oval(.067,.060))
            upper.finish(f"south_upper_rafters_{i+28:02d}",f"南坡｜上段续椽 {i+28:02d}",
                         "timber","檐椽与翼角扇椽",pivot=pts[0])

    for face,side,cn in (("west",-1,"西"),("east",1,"东")):
        # Heavy diagonal corner beam first. Both sets of fanned rafters follow it
        # uphill from the projecting timber nib to the gable springing point.
        angle=Part();ridge=Part();verge=Part();finial=Part()
        edge=[]
        for j in range(40):
            t=SPLIT+(1-SPLIT)*j/39
            edge.append(south_flank(side*half_width(t),t))
        timber_profile=[(-.103,-.113),(.103,-.113),(.135,-.085),(.133,.094),
                        (.105,.112),(-.102,.112),(-.133,.096),(-.135,-.087)]
        support_curve(angle,[v-Vector((0,0,.15)) for v in edge],timber_profile)
        etip=edge[-1];out=(edge[-1]-edge[-3]).normalized()
        nib=[etip+out*(k*.07)+Vector((0,0,-.159+k*k*.0026)) for k in range(6)]
        support_curve(angle,nib,lambda t:[(x*(1-.62*t),z*(1-.58*t)) for x,z in timber_profile])
        angle.finish(face+"_corner_beam",cn+"南角｜老角梁与翘头","timber","檩与角梁")
        # Wing spans are fanned into a narrower root while their tips follow
        # the rising curved plan. The two sets physically meet the hip beam.
        outer_length=W-7.28
        for j in range(12):
            q=(j+.45)/12
            htip=side*(7.17+outer_length*q)
            pts=[]
            for i in range(18):
                f=i/17;t=1-f*.34
                start_eta=abs(htip)/W
                root_eta=1-(.18+.90*(1-q))/half_width(.66)
                eta=start_eta*(1-f)+root_eta*f
                assert 0<=eta<1.
                h=side*half_width(t)*eta
                n=tangent("south",h,t)[2]
                # Vertical offset preserves the horizontal position at the
                # shared hip. A normal offset can carry an edge rafter outside it.
                pts.append(surface("south",h,t)-Vector((0,0,.114/max(.55,n.z))))
            fan=Part();support_curve(fan,pts,oval(.068,.068))
            fan.finish(face+f"_fan_rafters_front_{j+1:02d}",cn+f"南翼｜正面扇椽 {j+1:02d}",
                       "timber","檐椽与翼角扇椽",pivot=pts[-1])
        for j in range(21):
            htip=(j+.45)*D/21
            pts=[]
            for i in range(19):
                f=i/18;t=1-f*.51
                start_eta=htip/D
                root_eta=.04+.91*start_eta
                eta=start_eta*(1-f)+root_eta*f
                assert 0<=eta<1.
                h=D*t*eta
                n=tangent(face,h,t)[2]
                pts.append(surface(face,h,t)-Vector((0,0,.114/max(.55,n.z))))
            fan=Part();support_curve(fan,pts,oval(.061,.066))
            fan.finish(face+f"_fan_rafters_return_{j+1:02d}",cn+f"南翼｜侧面扇椽 {j+1:02d}",
                       "timber","檐椽与翼角扇椽",pivot=pts[-1])
        # Ridgeline underflashing hides the cut ends of diagonal tiles. Its lower
        # two wings sit *on* the two distinct roof slopes along their shared edge.
        for j in range(len(edge)-1):
            rows=[]
            for k in (j,j+1):
                t=SPLIT+(1-SPLIT)*k/39
                rows.append([south_flank(side*(half_width(t)-.20),t)+Vector((0,0,.041)),
                    edge[k]+Vector((0,0,.14)),surface(face,D*t-.20,t)+Vector((0,0,.043)),
                    surface(face,D*t-.20,t)+Vector((0,0,.010)),edge[k]+Vector((0,0,.065)),
                    south_flank(side*(half_width(t)-.20),t)+Vector((0,0,.010))])
            ridge.rings(rows)
        support_curve(ridge,[p+Vector((0,0,.133)) for p in edge],oval(.112,.112,16))
        ridge.finish(face+"_swept_hip",cn+"南翼｜筒脊与合角盖瓦","tile_edge","戗脊与檐口")
        # A continuous copper roll and a forked, tapering ceramic terminal. Its
        # foot interlocks with the hip cap so the corner lift is legible in profile.
        support_curve(verge,[p+Vector((0,0,.241)) for p in edge],oval(.018,.016,10))
        verge.finish(face+"_hip_fillet",cn+"南翼｜戗脊铜线","metal","戗脊与檐口")
        hor=Vector((side*.78,-.63,0))
        for stretch,rise,radius in ((.62,.59,.109),(.37,.73,.066)):
            nodes=[etip+hor*(stretch*i/12)+Vector((0,0,.141+rise*(i/12)**1.65)) for i in range(13)]
            support_curve(finial,nodes,lambda f:oval(radius*(1-.965*f**1.4),radius*(1-.96*f**1.6),16))
        finial.finish(face+"_corner_finial",cn+"南翼｜卷尾戗首","tile_edge","戗脊与檐口")

    fascia_profile=[(-.038,-.025),(-.044,-.009),(-.045,.014),(-.047,.024),
                    (-.040,.043),(.030,.043),(.034,.034),(.033,-.020)]
    for face in ("south","west","east"):
        a,b=domain(face,1)
        count=5 if face=="south" else 2
        for j in range(count):
            eave=Part()
            line=[surface(face,a+(b-a)*(j+i/22)/count,1)-Vector((0,0,.077)) for i in range(23)]
            support_curve(eave,line,fascia_profile)
            name={"south":"南檐","east":"东翼","west":"西翼"}[face]
            eave.finish(f"new_south_eave_fascia_{face}_{j+1}",name+f"｜起翘连檐 {j+1}","timber","戗脊与檐口")

    # Tiles remain the sculpted bay meshes. Only the diagonal cuts and the
    # rafter-to-gable transition use bespoke clipped instances. Thus every
    # course has an actual curved trough, cover, overlap and sculpted drip head.
    source_cache={}
    def source(key):
        if key not in source_cache:
            m=api.sources[key]
            source_cache[key]=([tuple(v.co) for v in m.vertices],
                               [tuple(p.vertices) for p in m.polygons])
        return source_cache[key]
    def clip(poly,dist):
        if not poly:return []
        out=[];p=poly[-1];pd=dist(p)
        for q in poly:
            qd=dist(q)
            if (pd<0)!=(qd<0):
                f=pd/(pd-qd);out.append(tuple(v+(w-v)*f for v,w in zip(p,q)))
            if qd>=0:out.append(q)
            p=q;pd=qd
        return out
    def row_starts(face,tmin,N):
        h=0 if face=="south" else .80
        ts=[1-(1-tmin)*i/220 for i in range(221)]
        pts=[surface(face,h,t) for t in ts]
        distances=[0.]
        for p,q in zip(pts,pts[1:]): distances.append(distances[-1]+(q-p).length)
        rows=[]
        for i in range(N+1):
            want=distances[-1]*i/N;j=min(220,max(1,bisect_left(distances,want)))
            f=(want-distances[j-1])/(distances[j]-distances[j-1])
            rows.append(ts[j-1]+(ts[j]-ts[j-1])*f)
        return rows
    def cut_tile(part,key,face,h0,t0,t1,pitch_h,tmin):
        sgn=direction(face); lo,fs=source(key); pts=[]
        for x,y,z in lo:
            pts.append((h0+x*pitch_h/.26*sgn,t0+(t1-t0)*y/.29,z))
        def lower(p):return p[0]-domain(face,max(tmin,p[1]))[0]
        def upper(p):return domain(face,max(tmin,p[1]))[1]-p[0]
        cache={}
        def world(p):
            # Map the corner's curved tile exactly to the roof. Keep its embossed
            # head depth and local thickness, including the visible cut face.
            if p in cache:return cache[p]
            h,t,z=p;sample_t=clamp(t,tmin,1)
            _,up,n,_=tangent(face,h,clamp(sample_t,tmin+.001,1-.001))
            p3=surface(face,h,sample_t)+n*z
            if t>1:p3-=up*((t-1)/(t0-t1))*.29
            cache[p]=p3;return p3
        for f in fs:
            poly=[pts[i] for i in f]
            for bound in (lambda p:p[1]-tmin,lower,upper):
                poly=clip(poly,bound)
                if len(poly)<3:break
            if len(poly)>=3:part.skin([world(p) for p in poly],[tuple(range(len(poly)))])
    for face,N in (("south",23),("west",17),("east",17)):
        tmin=0 if face=="south" else SPLIT
        pitch_h=.26 if face=="south" else .34
        rows=row_starts(face,tmin,N)
        for ri,(t0,t1) in enumerate(zip(rows,rows[1:])):
            lo,hi=domain(face,t0); end=t0+(t1-t0)*.35/.29
            endlo,endhi=domain(face,max(tmin,end))
            for kind,offset in (("pan",.5 if face=="south" else 0.),("cover",0. if face=="south" else .5)):
                key=("drip_pan" if ri==0 else "pan_tile") if kind=="pan" else ("round_tile_end" if ri==0 else "barrel_tile")
                half=(.14 if kind=="pan" else .081)*pitch_h/.26
                for k in range(floor(lo/pitch_h-offset)-1,ceil(hi/pitch_h-offset)+2):
                    h=(k+offset)*pitch_h
                    if h+half<lo or h-half>hi:continue
                    if end<tmin-1e-6 or h-half<max(lo,endlo) or h+half>min(hi,endhi):
                        cut=Part();cut_tile(cut,key,face,h,t0,t1,pitch_h,tmin)
                        cut.weld_and_seal()
                        name={"south":"南面","east":"东翼","west":"西翼"}[face]
                        term="沟瓦" if kind=="pan" else "筒瓦"
                        cut.finish(face+f"_hip_cut_{kind}_{ri+1:02d}_{k+42:02d}",
                            name+f"｜裁{term} {ri+1:02d}排 {k+42:02d}",
                            "tile" if kind=="pan" else "tile_edge","瓦作")
                        continue
                    middle=(t0+t1)/2
                    ax,ay,up,wx=tangent(face,h,middle)
                    ay=(surface(face,h,t1)-surface(face,h,t0))
                    length=ay.length
                    ay=(ay-ax*ay.dot(ax)).normalized()
                    up=ax.cross(ay).normalized()
                    rot=Matrix((ax,ay,up)).transposed().to_euler()
                    put(key,surface(face,h,t0),rot,(wx*pitch_h/.26,length/.29,1.),group="瓦作")
