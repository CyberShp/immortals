"""One editable 3.38 m eave bay. Positive Y points into the hall."""
def build_timber():
    from math import asin, atan2, cos, pi, sin, sqrt, tau
    axes=(-1.69,1.69)
    post_foot=.392
    post_head=4.10
    pocket_r=.161

    class Solid:
        """Indexed, consistently welded faces from explicit closed profiles."""
        def __init__(self):
            self.v=[]; self.f=[]; self.keys={}
        def index(self,v):
            key=tuple(round(q,7) for q in v)
            if key not in self.keys:
                self.keys[key]=len(self.v)
                self.v.append(tuple(v))
            return self.keys[key]
        def face(self,points):
            ids=[]
            for p in points:
                i=self.index(p)
                if not ids or i!=ids[-1]: ids.append(i)
            if len(ids)>1 and ids[0]==ids[-1]: ids.pop()
            if len(set(ids))>2:self.f.append(tuple(ids))
        def band(self,a,b):
            for i in range(len(a)):
                j=(i+1)%len(a); self.face((a[i],a[j],b[j],b[i]))
        def end(self,id,name,group):
            register(id,name,group,self.v,self.f)

    def oct_rect(hx,hy,cut,z):
        return [(x,y,z) for x,y in ((-hx+cut,-hy),(hx-cut,-hy),(hx,-hy+cut),
                (hx,hy-cut),(hx-cut,hy),(-hx+cut,hy),(-hx,hy-cut),(-hx,-hy+cut))]

    def stacked(id,name,group,rings):
        p=Solid();p.face(reversed(rings[0]))
        for a,b in zip(rings,rings[1:]):p.band(a,b)
        p.face(rings[-1]);p.end(id,name,group)

    def prism(id,name,group,profile,wide,along="x"):
        # A counterclockwise x,z silhouette extruded across the thickness.
        def side(offset):
            if along=="x":return [(x,offset,z) for x,z in profile]
            return [(-offset,x,z) for x,z in profile]
        a=side(-wide/2);b=side(wide/2)
        p=Solid();p.face(a);p.face(reversed(b));p.band(b,a);p.end(id,name,group)

    # A small recessed line between the lower and upper fascias is cut into the base profile.
    stacked("timber_foot","削角方趺",0,[oct_rect(x,y,c,z) for z,x,y,c in [
        (0,.322,.322,.043),(.018,.337,.337,.045),(.051,.337,.337,.045),
        (.071,.313,.313,.038),(.100,.308,.308,.037),(.112,.321,.321,.043),
        (.140,.321,.321,.043),(.164,.298,.298,.040)]])
    drum=[(0,.246),(.013,.265),(.042,.263),(.054,.244),(.066,.238),
          (.084,.250),(.112,.250),(.130,.244),(.159,.226),(.181,.209),
          (.194,.197),(.208,.196),(.212,.203),(.224,.204),(.228,.198)]
    stacked("timber_plinth","覆盆柱础",0,[[(r*cos(k*tau/40),r*sin(k*tau/40),z)
            for k in range(40)] for z,r in drum])

    def column():
        # The upper column has a real one-sided mortise. Turn the right-hand instance
        # half a revolution; the left and right sockets then both face the bay.
        half_socket=.077;theta=asin(half_socket/pocket_r)
        angles=sorted(set(round(a,12) for a in [k*tau/40 for k in range(40)]+[theta,tau-theta]))
        zlo=3.761-post_foot;zhi=3.951-post_foot
        profile=[(0,.185),(.014,.191),(.09,.191),(.38,.191),(.71,.190),
                 (1.02,.188),(1.55,.183),(2.10,.176),(2.70,.168),
                 (zlo,pocket_r),(zhi,pocket_r),(post_head-post_foot-.026,.160),
                 (post_head-post_foot,.157)]
        rings=[[(r*cos(t),r*sin(t),z) for t in angles] for z,r in profile]
        p=Solid();p.face(reversed(rings[0]));p.face(rings[-1])
        for k,(a,b) in enumerate(zip(rings,rings[1:])):
            for i,t in enumerate(angles):
                j=(i+1)%len(angles);t1=angles[j] if j else tau
                mid=(t+t1)/2
                cut=profile[k][0]==zlo and abs(atan2(sin(mid),cos(mid)))<theta
                if not cut:
                    p.face((a[i],a[j],b[j],b[i]));continue
                v0,v1=a[i],a[j];v2,v3=b[j],b[i]
                # x=-.009 is the level end wall of the tenon pocket.
                back=lambda v:(-.009,v[1],v[2])
                p.face((v0,v1,back(v1),back(v0)))
                p.face((v3,back(v3),back(v2),v2))
                p.face((back(v0),back(v1),back(v2),back(v3)))
                if abs(t-(tau-theta))<1e-8:p.face((v0,back(v0),back(v3),v3))
                if abs(t1-theta)<1e-8:p.face((v1,v2,back(v2),back(v1)))
        p.end("timber_column","收分檐柱 · 内侧卯口",1)
    column()

    def fancy_fang():
        # Successive yz sections preserve shoulders and stepped end tenons as one solid.
        sections=[(-1.690,.073,.073,3.765,3.947),(-1.545,.073,.073,3.765,3.947),
                  (-1.545,.125,.133,3.690,4.004),(-1.477,.125,.133,3.690,4.004),
                  (-1.443,.124,.130,3.702,4.004),(1.443,.124,.130,3.702,4.004),
                  (1.477,.125,.133,3.690,4.004),(1.545,.125,.133,3.690,4.004),
                  (1.545,.073,.073,3.765,3.947),(1.690,.073,.073,3.765,3.947)]
        rings=[]
        for x,a,b,z0,z1 in sections:
            c=.009
            rings.append([(x,y,z-3.69) for y,z in [(-a+c,z0),(a-c,z0),(a,z0+c),
                (b,z1-c),(b-c,z1),(-b+c,z1),(-b,z1-c),(-a,z0+c)]])
        stacked("timber_fang","阑额 · 双肩梁榫",2,rings)
    fancy_fang()

    def build_dou(id,name,group,hx,hy,channel,levels,cross_slot=True):
        # Profile bands taper to the dou bottom, then flare beneath the carved ears.
        # The top has open grooves for the gong. No extra boxes are placed on top.
        p=Solid(); xs=[-1,-channel/hx,channel/hx,1]; ys=[-1,-channel/hy,channel/hy,1]
        rings=[]
        def ring(z,r):
            return [(x*hx*r,y*hy*r,z) for x,y in [(t,-1) for t in xs[:-1]]+
                [(1,t) for t in ys[:-1]]+[(t,1) for t in xs[:0:-1]]+[(-1,t) for t in ys[:0:-1]]]
        for z,r in levels[:-1]:rings.append(ring(z,r))
        zseat=levels[-2][0];ztop=levels[-1][0]
        # Tessellate horizontal planes using the same perimeter vertices as the outer bands.
        for i in range(3):
            for j in range(3):
                x0,x1=xs[i]*hx,xs[i+1]*hx;y0,y1=ys[j]*hy,ys[j+1]*hy
                quad=[(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
                p.face([(x*levels[0][1],y*levels[0][1],0) for x,y in reversed(quad)])
                raised=(j!=1 and (i!=1 or not cross_slot))
                if raised:
                    p.face([(x,y,ztop) for x,y in quad])
                    for k,(di,dj) in enumerate([(0,-1),(1,0),(0,1),(-1,0)]):
                        ii=i+di;jj=j+dj
                        neighbor=(0<=ii<3 and 0<=jj<3 and jj!=1 and (ii!=1 or not cross_slot))
                        if neighbor:continue
                        a,b=quad[k],quad[(k+1)%4]
                        p.face([(*a,zseat),(*b,zseat),(*b,ztop),(*a,ztop)])
                else:p.face([(x,y,zseat) for x,y in quad])
        for a,b in zip(rings,rings[1:]):p.band(a,b)
        p.end(id,name,group)

    build_dou("timber_ludou","柱头栌斗 · 十字斗口",3,.232,.215,.087,
              [(0,.58),(.027,.64),(.045,.62),(.115,1),(.187,1)])
    build_dou("timber_sheng","升斗 · 顺栱托口",3,.126,.124,.082,
              [(0,.67),(.019,.73),(.030,.68),(.065,1),(.149,1)],False)

    def arm_profile(L,h,notch_top=None,notch_bottom=None):
        # Broken, bevelled cloud shoulders are taken from a single timber section.
        left=[(-L,.78*h),(-L+.016,.68*h),(-L+.068,.60*h),(-L+.117,.58*h),
              (-L*.64,.48*h),(-L*.52,.32*h),(-L*.36,.15*h),(-L*.22,0.)]
        inside=[(-notch_bottom[0],0.),(-notch_bottom[0],notch_bottom[1]),
                 (notch_bottom[0],notch_bottom[1]),(notch_bottom[0],0.)] if notch_bottom else []
        bottom=left+inside+[(-x,z) for x,z in reversed(left)]
        edge=[(L,h-.014),(L-.020,h)]
        if notch_top:
            gap,depth=notch_top
            edge += [(gap,h),(gap,depth),(-gap,depth),(-gap,h)]
        edge+=[(-L+.020,h),(-L,h-.014)]
        return bottom+edge
    prism("timber_cross_gong","泥道栱 · 上半搭口",3,
          arm_profile(.575,.236,notch_top=(.083,.118)),.159)
    prism("timber_huagong","华栱 · 双向出跳下搭口",3,
          arm_profile(.727,.236,notch_bottom=(.0805,.119)),.163,along="y")
    prism("timber_outer_gong","厢栱 · 外转承檩",3,
          arm_profile(.463,.170),.153)

    saddle_w=.40
    saddle_bottom=.084
    saddle_radius=.142
    # The lower arc fits a 280 mm diameter purlin. Its lowest point is at the
    # specified purlin bottom. The 2 mm extra radius gives fitting clearance.
    outline=[(-.168,.012),(-.152,0.),(.152,0.),(.168,.012),(.168,.149),(.157,.163),(.127,.163)]
    for j in range(20,-1,-1):
        y=-.127+.254*j/20
        arc=saddle_bottom+saddle_radius-sqrt(saddle_radius**2-y**2)
        outline.append((y,arc))
    outline += [(-.127,.163),(-.157,.163),(-.168,.149)]
    # Convert the yz cradle section to an X-oriented length.
    s=Solid(); r0=[(-saddle_w,y,z) for y,z in outline]; r1=[(saddle_w,y,z) for y,z in outline]
    s.face(reversed(r0));s.face(r1);s.band(r0,r1);s.end("timber_saddle","檩垫木 · 承檩弧口",3)

    # The rear bearing is 340 mm higher. The hump is carved from one short piece.
    tup=[(-.215,0.),(.215,0.),(.215,.052),(.189,.069),(.131,.105),(.119,.142),
         (.121,.220),(.153,.255),(.181,.264),(.181,.315),(.151,.340),
         (-.151,.340),(-.181,.315),(-.181,.264),(-.153,.255),(-.121,.220),
         (-.119,.142),(-.131,.105),(-.189,.069),(-.215,.052)]
    prism("timber_tuofeng","内转短驼峰 · 后檩抬高木",3,tup,.188)
    length=2.291
    tied=[(-length+.035,0),(length-.035,0),(length,.026),(length,.135),
          (length-.025,.155),(-length+.025,.155),(-length,.135),(-length,.026)]
    prism("timber_link","正心柱头联系枋",2,tied,.148)

    for x in axes:
        place("timber_foot",(x,0,0))
        place("timber_plinth",(x,0,.164))
        place("timber_column",(x,0,post_foot),rot=(0.,0.,0. if x<0 else pi))
        place("timber_ludou",(x,0,post_head))
        lower=post_head+.115
        place("timber_cross_gong",(x,0,lower))
        place("timber_huagong",(x,0,lower))
        arm_top=lower+.236
        for dx in (-.45,.45):place("timber_sheng",(x+dx,0.,arm_top))
        for y,extra in ((-.6,0.),(.6,.34)):
            if extra:place("timber_tuofeng",(x,y,arm_top))
            place("timber_sheng",(x,y,arm_top+extra))
            place("timber_outer_gong",(x,y,arm_top+extra+.065))
            place("timber_saddle",(x,y,arm_top+extra+.065+.170))
    place("timber_fang",(0,0,3.69))
    place("timber_link",(0,0,post_head+.115+.236+.065))

build_timber()
