"""Trees for Tingqing Cliff. World-space positions are registered to the v1 top plan."""
def build_botany():
    import bpy
    import math
    import random
    from mathutils import Vector

    rng = random.Random(112423)
    tau = 2 * math.pi
    Z = Vector((0, 0, 1))
    maple_col = group("丹枫前庭 · 枫心与树池")
    pine_col = group("崖上风松 · 分株")
    bamboo_col = group("修竹院 · 青竹与苔石")
    herb_col = group("石隙 · 岸草与野花")
    copse_col = group("山林 · 阳坡松与石隙山樱")
    ground_height = globals().get("terrain_height")

    def root_height(x,y,default):
        return ground_height(x,y) if ground_height else default

    def palette(title, names_and_colors, rough=0.83):
        return [mat(title + " · " + label, color, rough) for label, color in names_and_colors]
    autumn = palette("丹枫", [("千层绛","#982e28"), ("朱衣","#c4412a"),
        ("丹砂","#df5031"),("朱柿","#ed6237"),("西照","#f47e44"),
        ("酡红","#b5372d"),("绯衣","#dd4530"),("残金","#f5aa55")])
    bark = palette("古枫皮", [("背阴","#58453e"), ("苍褐","#766050"), ("向光","#897260"), ("暗褶","#483a33")])
    stone = palette("树池青石", [("中灰","#8a9690"),("阴石","#798785"),
        ("薄藤","#94a091"),("旧棱","#b0b8a5"),("深色地伏","#667975")])
    soil = palette("植床", [("落叶腐殖","#70644c"),("苔毯","#7e8757"),("石藓","#9a9c61"),("湿苔","#667c5a")])
    conifer = palette("风松", [("墨针","#2f5549"),("黛绿","#416451"),
        ("苍绿","#647d53"),("针尖","#849258"),("青梢","#afb46c")])
    pine_bark = palette("松皮", [("松褐","#6e6151"),("灰瘤","#877763"),("背光","#554e45")])
    bamboo = palette("翠竹", [("竹青","#59845f"),("黄绿","#7f9b67"),("青黛","#406e5a"),("竹节","#a5ad78")])
    bamboo_blades = palette("竹叶", [("暗绿","#38684f"),("中绿","#528163"),("嫩梢","#779460"),("见光","#9dab75")])
    grasses = palette("石隙草", [("阴苔","#697e62"),("苔尖","#8f966a"),("穗梢","#b2a778"),("苦竹青","#5e8168")])
    gravel = palette("庭石", [("玉灰","#7f8e87"),("湿缝","#697c75"),("石棱","#a1aa9d"),("苔衣","#8e9874")])

    class Part:
        def __init__(self, materials):
            self.m = materials
            self.v = []
            self.f = []
            self.i = []
        def addv(self, pts):
            start = len(self.v)
            self.v.extend(tuple(p) for p in pts)
            return start
        def face(self, indices, index=0):
            self.f.append(indices)
            self.i.append(index)
        def finish(self, name, collection, reshape=None):
            if not self.f:
                return None
            vertices = list(map(reshape,self.v)) if reshape else self.v
            o = mesh(name,vertices,self.f,self.m,collection)
            o.data.polygons.foreach_set("material_index",self.i)
            o["flora_geometry"] = True
            return o

    def unit_angle(a):
        return Vector((math.cos(a),math.sin(a),0))
    def vp(x,y,z):
        return Vector((x,y,z))
    def lerp_line(points,t):
        t = min(max(0,t),.999999)* (len(points)-1)
        i = int(t)
        return points[i].lerp(points[i+1],t-i)
    def tube(part, pts, rr, n, m, flute=.025, random_sides=False):
        """Parallel-transport cross sections keep fine tapered twigs unbroken at bends."""
        phi = rng.uniform(0,tau)
        prev = None
        start = len(part.v)
        shades = [rng.choice(m) for _ in range(n)]
        radius_noise = [rng.uniform(1-flute,1+flute) for _ in range(n)]
        for i,p in enumerate(pts):
            tangent = (pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            if prev is None:
                prev = tangent.cross(Z)
                if prev.length < .01:
                    prev = Vector((1,0,0))
            u = (prev - tangent * tangent.dot(prev)).normalized()
            v = tangent.cross(u).normalized()
            prev = u
            circle = [p+(u*math.cos(phi+tau*j/n)+v*math.sin(phi+tau*j/n))*rr[i]*radius_noise[j] for j in range(n)]
            part.addv(circle)
            if i:
                for j in range(n):
                    a=start+(i-1)*n+j
                    b=start+(i-1)*n+(j+1)%n
                    index = rng.choice(m) if random_sides and rng.random()<.12 else shades[j]
                    part.face((a,b,b+n,a+n),index)
        part.face(tuple(start+j for j in reversed(range(n))),shades[0])
        end=start+(len(pts)-1)*n
        part.face(tuple(end+j for j in range(n)),shades[0])

    def blade(part,base,dir,wide,length,width,fold,index):
        """A keeled lance or pine spray, tapered at both ends, lit on either plane."""
        side=wide*width
        end=base+dir*length
        mid=base.lerp(end,.47)
        i=part.addv([base,mid-side,mid+fold,end,mid+side])
        part.face((i,i+1,i+2),index)
        part.face((i+1,i+3,i+2),index)
        part.face((i+2,i+3,i+4),index)
        part.face((i+2,i+4,i),index)

    # The seven points of each maple leaf are separated by deep sinuses.
    silhouette = [(0,-.15),(-.28,-.11),(-.6,.03),(-.33,.08),(-.84,.40),
        (-.40,.29),(-.55,.82),(-.20,.49),(0,1.14),(.18,.48),(.55,.84),
        (.39,.29),(.84,.40),(.34,.08),(.60,.03),(.28,-.11)]
    def maple_leaf(part,stem,fwd,side,size,hue,ground=False):
        fold=side.cross(fwd)
        if fold.z<0:
            fold=-fold
        center=stem+fwd*(.25*size)+fold*(.04*size)
        pts=[center]
        for sx,sy in silhouette:
            z=(-abs(sx)*.13+sy*sy*.05)*size if not ground else 0
            pts.append(stem+(side*sx+fwd*sy)*size+fold*z)
        j=part.addv(pts)
        for k in range(len(silhouette)):
            part.face((j,j+1+(k+1)%len(silhouette),j+1+k),hue)

    def wind_stone(part, pos, rx, ry, h, family=(0,0,1,2,3)):
        n=rng.randrange(6,9)
        psi=rng.uniform(0,tau)
        off=[rng.uniform(.76,1.15) for _ in range(n)]
        first=len(part.v)
        for scale,z in ((.78,-.15),(1,.22),(.82,.68),(.39,.89)):
            for j in range(n):
                a=tau*j/n+psi
                part.addv([pos+vp(math.cos(a)*rx*scale*off[j],math.sin(a)*ry*scale*off[j],(z+rng.uniform(-.08,.08))*h)])
        for k in range(3):
            for j in range(n):
                a=first+k*n+j
                b=first+k*n+(j+1)%n
                part.face((a,b,b+n,a+n),rng.choice(family))
        part.face(tuple(first+3*n+j for j in range(n)),rng.choice(family))

    def ring_block(part,inner,outer,z,h):
        """Chamfered voussoir with continuous bevels even on a skewed polygon edge."""
        low=[outer[0],outer[1],inner[1],inner[0]]
        mid=sum(low,Vector((0,0,0)))/4
        s=len(part.v)
        shade=rng.choice([0,0,0,1,2])
        for contraction,dz in ((.976,0),(1,.035),(1,h-.035),(.979,h)):
            part.addv([mid+(p-mid)*contraction+vp(0,0,dz+z) for p in low])
        for l in range(3):
            for j in range(4):
                a=s+l*4+j
                b=s+l*4+(j+1)%4
                part.face((a,b,b+4,a+4),shade if l==1 else (3 if l==2 else 4))
        part.face(tuple(s+12+j for j in range(4)),shade)

    world = next((v for v in globals().values() if isinstance(v,dict) and "paths" in v and "terraces" in v),None)
    map_obstacle=next(p for p in world["obstacles"] if p["id"]=="maple") if world else None
    map_poly = map_obstacle["polygon"] if map_obstacle else [(2070,1580),(2120,1540),(2205,1545),(2252,1606),(2240,1672),(2180,1710),(2105,1685),(2070,1645)]
    cx,cy=xy(2159,1621)
    foot=vp(cx,cy,8)
    poly=[vp(*xy(u,v),0) for u,v in map_poly]
    origin=vp(cx,cy,0)
    ring=Part(stone)
    bed=Part(soil)
    outline=[origin+(v-origin)*.948 for v in poly]
    for p in outline:
        bed.addv([p+Z*8.26])
    bed.face(tuple(reversed(range(len(outline)))),0)
    for i,p in enumerate(poly):
        q=poly[(i+1)%len(poly)]
        count=max(2,round((q-p).length/.99))
        for row,(zo,h,ra,ri) in enumerate([(7.86,.335,.965,.872),(8.18,.20,.998,.854),(8.368,.105,1.014,.837)]):
            for k in range(count):
                a=p.lerp(q,(k+.019)/count); b=p.lerp(q,(k+.98)/count)
                outer=[origin+(v-origin)*ra for v in (a,b)]
                inner=[origin+(v-origin)*ri for v in (a,b)]
                ring_block(ring,inner,outer,zo,h)
    ring.finish("八面树池 · 地伏石、砌身与压顶",maple_col)
    bed.finish("树池 · 旧叶与苔土",maple_col)

    pos=foot+vp(-.26,.06,.23)
    def wind_shaped_maple(point):
        x,y,z=point
        h=max(0,z-pos.z)
        t=max(0,min(1,(h-1.30)/4.9))
        t=t*t*(3-2*t)
        # Flatter upper tiers and the easterly reach seen in the source painting.
        # Roots stay bedded in the tree well and all branches share the same bend.
        x=pos.x+(x-pos.x)*(1+.24*t)+.18*max(0,h-2.3)
        y=pos.y+(y-pos.y)*(1+.12*t)-.045*max(0,h-2.3)
        z=pos.z+h-.25*max(0,h-3.2)
        return (x,y,z)
    tower=[pos,pos+vp(-.17,.07,.40),pos+vp(-.34,.27,1.4),pos+vp(-.1,.18,2.45),
           pos+vp(.28,.33,3.32),pos+vp(.35,.13,4.35),pos+vp(.05,-.12,5.35),
           pos+vp(.34,-.19,6.49),pos+vp(.53,.08,7.63),pos+vp(.31,.25,8.76)]
    wood=Part(bark)
    tube(wood,tower,[.69,.56,.46,.405,.35,.297,.241,.178,.103,.047],13,[0,1,1,2,3],.14)
    # Buttresses merge back into the trunk well above the soil line.
    for i in range(10):
        a=tau*i/10+rng.uniform(-.16,.16)
        d=unit_angle(a); n=unit_angle(a+math.pi/2)
        root=[pos+d*.08+Z*rng.uniform(.7,1.3),pos+d*.37+Z*.45,
              pos+d*.87+n*.12+Z*.19,pos+d*rng.uniform(1.4,2.2)-n*.12+Z*.015]
        tube(wood,root,[.19,.3,.21,.025],7,[0,1,1,2],.15)
    wood.finish("丹枫 · 苍皮主干与板根",maple_col,wind_shaped_maple)

    # Broad horizontal limbs bear fans of smaller twigs. Red leaves follow the actual twigs.
    for j in range(11):
        branches=Part(bark)
        crown=Part(autumn)
        a=tau*j*.381966+rng.uniform(-.18,.18)
        d=unit_angle(a); n=unit_angle(a+math.pi/2)
        hix=3+j//2
        start=tower[hix].lerp(tower[hix+1],rng.uniform(.05,.55))
        target_radius=(5.52 if j<4 else (4.55 if j<8 else 3.72))*rng.uniform(.90,1.07)*(1+.12*d.x)
        lift=(2.75 if j<4 else 2.1)*rng.uniform(.91,1.15)
        curl=rng.uniform(-.7,.7)
        pts=[start,start+d*.67+Z*.64,start+d*(target_radius*.42)+n*curl+Z*(lift*.52),
             start+d*(target_radius*.69)+n*(curl+.24)+Z*(lift*.72),
             start+d*target_radius+n*(curl*.73)+Z*lift]
        r=(.27 if j<4 else .15)*rng.uniform(.8,1.14)
        tube(branches,pts,[r,r*.8,r*.64,r*.40,.035],8,[0,1,1,2,3],.08)
        for k in range(8):
            f=.28+.69*k/7
            b=lerp_line(pts,f)
            sign=(-1 if k%2 else 1)
            ray=unit_angle(a+sign*rng.uniform(.57,1.22))
            sec_len=rng.uniform(1.18,2.27)*(1.06 if f<.82 else .78)
            sec_z=rng.uniform(.43,1.36)
            spts=[b,b+ray*sec_len*.36+d*.05+Z*sec_z*.55,
                  b+ray*sec_len*.67+d*.12+Z*sec_z*.69,
                  b+ray*sec_len+d*.20+Z*sec_z]
            tube(branches,spts,[.066,.053,.030,.013],6,[0,1,2],.05)
            base_hue=rng.choice([0,1,1,2,3,5,6])
            for t in range(7):
                f=.22+.75*t/6
                p=lerp_line(spts,f)
                fan_angle=a+sign*.6+(1 if t%2 else -1)*rng.uniform(.38,1.25)
                dr=unit_angle(fan_angle); lateral=unit_angle(fan_angle+math.pi/2)
                lng=rng.uniform(.73,1.38)
                top=rng.uniform(.12,.54)
                twig=[p,p+dr*lng*.52+Z*(top+.10),p+dr*lng+Z*top]
                tube(branches,twig,[.018,.011,.004],4,[0,1],.02)
                # Two mostly horizontal fanlets give each branch a lace edge and a dark underside.
                for sub in range(2):
                    launch=lerp_line(twig,.36+sub*.42)
                    fw=unit_angle(fan_angle+(1 if sub else -1)*rng.uniform(.31,.77))
                    across=unit_angle(math.atan2(fw.y,fw.x)+math.pi/2)
                    run=rng.uniform(.53,.9)
                    leaves=rng.randrange(9,14)
                    for i in range(leaves):
                        v=(i+rng.uniform(.05,.4))/leaves
                        sgn=-1 if i%2 else 1
                        stem=launch+fw*(v*run)+across*sgn*.08+Z*(.105*math.sin(v*math.pi)-.10*v)
                        face_dir=(fw*rng.uniform(.26,.73)+across*sgn*rng.uniform(.46,1.04)+Z*rng.uniform(-.62,.32)).normalized()
                        side=face_dir.cross(Z).normalized()
                        side=(side+Z*rng.uniform(-.56,.56)).normalized()
                        hue=base_hue if rng.random()<.49 else rng.choice([1,2,2,3,3,4,5,6,6,7])
                        maple_leaf(crown,stem,face_dir,side,rng.uniform(.18,.29),hue)
        branches.finish("丹枫 · 第%02d枝骨"% (j+1),maple_col,wind_shaped_maple)
        crown.finish("丹枫 · 第%02d层掌状叶"% (j+1),maple_col,wind_shaped_maple)
    litter=Part(autumn)
    paving_deps=bpy.context.evaluated_depsgraph_get() if ground_height else None
    for i in range(205):
        a=rng.uniform(0,tau)
        rad=math.sqrt(rng.random())*3.48 if i<125 else rng.uniform(4.85,8.25)
        base=foot+unit_angle(a)*rad+Z*(.268 if i<125 else .037)
        if i>=125 and paving_deps:
            hit,point,*_=bpy.context.scene.ray_cast(paving_deps,(base.x,base.y,8.19),(0,0,-1),distance=.8)
            if hit:
                base.z=point.z+.006
        # Sparse fallen leaves stay horizontal outside the elevated stone planter.
        f=unit_angle(rng.uniform(0,tau)); s=f.cross(Z)
        maple_leaf(litter,base,f,s,rng.uniform(.065,.135),rng.choice([0,1,2,3,5,7]),True)
    litter.finish("丹枫 · 池中与阶旁落叶",maple_col)
    moss=Part(soil)
    for _ in range(39):
        a=rng.uniform(0,tau); r=rng.uniform(.66,3.17)
        wind_stone(moss,pos+unit_angle(a)*r+Z*.025,rng.uniform(.12,.51),rng.uniform(.12,.43),rng.uniform(.03,.15),(1,1,2,3))
    moss.finish("丹枫 · 池中苔岛",maple_col)

    def cloud_pine(id,uv,z,height,leanangle):
        gx,gy=xy(*uv)
        p=vp(gx,gy,root_height(gx,gy,z)-.065)
        d=unit_angle(leanangle); side=unit_angle(leanangle+math.pi/2)
        trunk=Part(pine_bark); leaf=Part(conifer)
        m=height
        pts=[p,p-d*.045*m+Z*.14*m,p+d*.072*m+side*.025*m+Z*.30*m,
             p+d*.137*m-side*.03*m+Z*.47*m,p+d*.10*m-side*.052*m+Z*.63*m,
             p+d*.21*m+Z*.79*m,p+d*.27*m+side*.025*m+Z*.93*m]
        tube(trunk,pts,[m*v for v in [.061,.047,.037,.032,.026,.018,.007]],9,[0,0,1,2],.12)
        for j in range(12):
            frac=.26+.66*j/11
            base=lerp_line(pts,frac)
            a=leanangle+j*tau*.381966+rng.uniform(-.21,.21)
            dr=unit_angle(a); n=unit_angle(a+math.pi/2)
            span=m*(.405*(1-.67*(j/11)))*rng.uniform(.75,1.2)
            ups=height*rng.uniform(.09,.17)
            branch=[base,base+dr*span*.33- Z*.014*m,base+dr*span*.65+n*.022*m+Z*.015*m,
                    base+dr*span+n*.026*m+Z*ups]
            tube(trunk,branch,[span*.068,span*.047,span*.024,.009*m],6,[0,1,2],.10)
            for f in range(6):
                frac=.42+f*.105
                b=lerp_line(branch,frac)
                where=a+(-1 if f%2 else 1)*rng.uniform(.58,1.2)
                v=unit_angle(where)
                l=m*rng.uniform(.10,.18)
                tip=b+v*l+Z*m*rng.uniform(.02,.075)
                tube(trunk,[b,b.lerp(tip,.53)+Z*.025*m,tip],[m*.010,m*.006,m*.002],5,[0,1],.07)
                # Short lance-shaped needle sprays grow around each spur in low spreading shelves.
                for k in range(35):
                    ang=rng.uniform(0,tau)
                    r=math.sqrt(rng.random())
                    df=unit_angle(ang)
                    center=tip+df*r*l*.51+Z*l*(.39*(1-r*r)+rng.uniform(-.10,.10))
                    fwd=(df+Z*rng.uniform(.16,.83)).normalized()
                    across=df.cross(Z).normalized()
                    for ix in range(3):
                        tilt=rng.uniform(-.29,.29)
                        blade(leaf,center,(fwd+across*tilt).normalized(),across,
                              l*rng.uniform(.20,.44),m*rng.uniform(.005,.010),Z*m*.003,
                              rng.choice([0,1,1,2,2,3,3,4] if r<.79 else [0,0,1,2,3]))
        trunk.finish(id+" · 松干与虬枝",pine_col)
        leaf.finish(id+" · 风裁针簇",pine_col)

    for args in [
        ("山门向客松",(1650,2781),0,8.2,-.46),
        ("山门岩隙双松·东",(2234,2517),0,6.2,-2.3),
        ("前庭西侧卧云松",(1570,1525),8,7.4,.58),
        ("枫庭外缘崖松",(1710,1796),8,5.2,-2.0),
        ("问衡堂西侧虬松",(2018,1058),15,6.9,2.75),
        ("北崖双松·西",(1751,599),24,8.0,-2.2),
        ("北崖双松·东",(2488,577),24,7.2,.45),
        ("北崖北坡卧松",(2254,415),24,5.4,.22),
    ]:
        cloud_pine(*args)

    def bamboo_grove(label,uv,z,rad,num,height):
        origin=vp(*xy(*uv),z-.11)
        culms=Part(bamboo); leaves=Part(bamboo_blades)
        for i in range(num):
            phi=rng.uniform(0,tau)
            r=math.sqrt(rng.random())*rad
            d=unit_angle(phi); orth=unit_angle(phi+math.pi/2)
            foot=origin+d*r
            h=height*rng.uniform(.69,1.24)
            bend=h*rng.uniform(.035,.23)
            rr=h*rng.uniform(.006,.010)
            nodes=rng.randrange(10,15)
            def center(t):
                return foot+d*(bend*t**1.8)+orth*.13*math.sin(t*math.pi)+Z*(h*t)
            pts=[center(k/nodes) for k in range(nodes+1)]
            tube(culms,pts,[rr*(1-.85*k/nodes) for k in range(nodes+1)],6,[rng.choice([0,0,1,2])],0)
            for k in range(1,nodes):
                frac=k/nodes
                p=pts[k]
                radius=rr*(1-.85*frac)
                tube(culms,[p-Z*.025,p-Z*.004,p+Z*.018],
                     [radius*1.02,radius*1.28,radius*1.09],6,[3],0)
                if k<.43*nodes or k%2:
                    continue
                az=phi*.5+k*2.46
                direction=unit_angle(az); n=unit_angle(az+math.pi/2)
                length=h*rng.uniform(.12,.28)*(1-.45*frac)
                stem=[p,p+direction*length*.52+Z*length*.50,p+direction*length+Z*length*.47]
                tube(culms,stem,[radius*.52,radius*.31,.005],4,[0,1,2],.03)
                for sub in range(4):
                    pos=lerp_line(stem,.36+.19*sub)
                    dr=unit_angle(az+(1 if sub%2 else -1)*rng.uniform(.26,.91))
                    w=dr.cross(Z).normalized()
                    for j in range(8):
                        side=(-1 if j%2 else 1)
                        leafbase=pos+dr*(j/8*length*.45)+Z*length*.065*math.sin(j*math.pi/8)
                        vec=(dr*.67+w*side*rng.uniform(.48,.99)+Z*rng.uniform(-.8,.08)).normalized()
                        blade(leaves,leafbase,vec,vec.cross(Z).normalized(),
                              rng.uniform(.22,.49)*height/5,rng.uniform(.023,.042)*height/5,Z*.01,
                              rng.choice([0,0,1,1,1,2,2,3]))
        culms.finish(label+" · 竹竿与节箨",bamboo_col)
        leaves.finish(label+" · 披针叶枝",bamboo_col)

    for args in [
        ("院心石植台",(3510,1483),8,1.05,13,4.7),
        ("竹院北墙外丛竹·一",(3296,1258),8,1.26,13,6.8),
        ("竹院北墙外丛竹·二",(3428,1236),8,1.27,16,7.5),
        ("竹院北墙外丛竹·三",(3533,1250),8,.82,8,6.0),
        ("竹院东侧高竹",(3702,1354),8,1.22,13,6.3),
        ("竹院西麓斜竹",(3171,1361),8,.92,10,5.5),
        ("入桥东侧掩映竹",(3520,1651),8,1.05,12,5.3),
    ]:
        bamboo_grove(*args)

    # Anchor small groupings of plants to the same ledges occupied by their roots.
    def edging(uv,z,rad,n):
        gx,gy=xy(*uv)
        center=vp(gx,gy,root_height(gx,gy,z)-.06)
        rocks=Part(gravel); grass=Part(grasses)
        for j in range(n):
            a=rng.uniform(0,tau)
            pos=center+unit_angle(a)*math.sqrt(rng.random())*rad
            pos.z=root_height(pos.x,pos.y,z)-.055
            if j%6==0:
                s=rng.uniform(.22,.52)
                wind_stone(rocks,pos,s,s*rng.uniform(.64,.95),s*rng.uniform(.56,1.3))
            if j%2:
                continue
            h=rng.uniform(.21,.56)
            for k in range(12):
                df=unit_angle(rng.uniform(0,tau)); side=df.cross(Z)
                fwd=(df*rng.uniform(.39,.95)+Z*rng.uniform(.41,.86)).normalized()
                blade(grass,pos+df*.055,fwd,side,h*rng.uniform(.66,1.23),h*.065,Z*.01,rng.randrange(4))
        return rocks,grass
    for i,(uv,z,rad,n) in enumerate([
        ((1650,2781),0,2.8,82),((2234,2517),0,2.05,62),
        ((1570,1525),8,2.85,85),((1710,1796),8,1.9,55),
        ((2018,1058),15,1.8,60),((1751,599),24,2.1,64),((2488,577),24,2.1,60),
        ((3510,1483),8,1.13,52),((3428,1236),8,1.55,55),((3520,1651),8,1.2,45),
    ]):
        rock,tufts=edging(uv,z,rad,n)
        rock.finish("石隙植丛%02d · 苔石"%(i+1),herb_col)
        tufts.finish("石隙植丛%02d · 芒草"%(i+1),herb_col)

    gate_garden=group("玉磬外院 · 松石边庭")
    # Four asymmetric rock pockets sit well outside all paths in the gate court.
    # The slate base disappears under pavers. A broken moss contour ties larger
    # rocks, small woody shrubs and a few dwarf pines together as planted ground.
    for j,(u,v,angle,rx,ry) in enumerate([
        (1767,2823,-.06,3.18,1.43), (2182,2789,.52,2.65,1.24),
        (1719,2497,.35,2.81,1.40), (2250,2480,-.47,2.08,1.01)
    ]):
        gx,gy=xy(u,v)
        z=root_height(gx,gy,0)
        center=vp(gx,gy,z-.12)
        front=unit_angle(angle);left=unit_angle(angle+math.pi/2)
        soilpart=Part(soil);stonepart=Part(gravel);shoots=Part(grasses);brush=Part(conifer)
        n=16;first=len(soilpart.v)
        radii=[rng.uniform(.77,1.10) for _ in range(n)]
        for ring,dz in ((1,0),(.87,.23),(.49,.31)):
            for k in range(n):
                a=tau*k/n
                soilpart.addv([center+front*(math.cos(a)*rx*ring*radii[k])+left*(math.sin(a)*ry*ring*radii[k])+Z*dz])
        cap=soilpart.addv([center+front*.20+Z*.36])
        for k in range(n):
            for a in (first,first+n):
                soilpart.face((a+k,a+(k+1)%n,a+n+(k+1)%n,a+n+k),rng.choice([1,1,3]))
            soilpart.face((first+2*n+k,first+2*n+(k+1)%n,cap),rng.choice([1,2,3]))
        for k in range(6):
            t=(k-2.5)/3
            base=center+front*rx*t*.82+left*rng.uniform(-.28,.28)+Z*.24
            size=rng.uniform(.34,.77)*(1.30 if k==1 else 1)
            wind_stone(stonepart,base,size*rng.uniform(.67,1.24),size*.85,size*rng.uniform(.94,1.90))
        for k in range(94):
            angle2=rng.uniform(0,tau);r=math.sqrt(rng.random())
            base=center+front*(rx*math.cos(angle2)*.87*r)+left*(ry*math.sin(angle2)*.84*r)+Z*(.33-.14*r*r)
            for _ in range(5):
                df=unit_angle(rng.uniform(0,tau))
                blade(shoots,base,(df*.62+Z*.72).normalized(),df.cross(Z),
                      rng.uniform(.17,.45),rng.uniform(.016,.038),Z*.01,rng.choice([0,1,1,2]))
        for k in range(5):
            base=center+front*rng.uniform(-.75,.75)*rx+left*rng.uniform(-.58,.43)*ry+Z*.28
            for f in range(70):
                a=rng.uniform(0,tau);sap=unit_angle(a)
                rad=rng.uniform(.04,.47)
                p=base+sap*rad+Z*(.04+.8*(.49-rad)+rng.uniform(-.04,.04))
                blade(brush,p,(sap*.71+Z*.54).normalized(),sap.cross(Z),rng.uniform(.20,.42),
                      rng.uniform(.032,.067),Z*.013,rng.choice([0,1,2,2,3]))
        label=f"外院石景{j+1:02d}"
        soilpart.finish(label+" · 不规则苔坡",gate_garden)
        stonepart.finish(label+" · 卧石与小立石",gate_garden)
        shoots.finish(label+" · 坡脚细草",gate_garden)
        brush.finish(label+" · 贴石矮灌",gate_garden)
    cloud_pine("外院内缘 · 临崖疏松",(1767,2823),.24,4.4,-2.95)
    cloud_pine("外院北角 · 细松",(1719,2497),.24,4.9,.54)
    cloud_pine("外院东角 · 石隙幼松",(2250,2480),.24,3.4,-.22)

    # The rock spurs carry smaller growth. One library of seed-grown silhouettes keeps
    # these linked plantings light enough to edit in a mountain-wide view.
    sun_pine=palette("阳坡松针", [("深松","#445c43"),("橄榄绿","#677842"),
        ("苍青","#728646"),("嫩针","#97a24d"),("金绿","#b2ac59")])
    blossom=palette("岩樱", [("粉萼","#bd8d91"),("淡绯","#d99e9f"),("浅樱","#ecc3bb"),
        ("云白","#f5d8c9"),("嫩叶","#97a073")])
    mountain_foliage=palette("山腰杂木", [("棕绿","#716f43"),("柞青","#949555"),("浅秋","#bbab66"),
        ("秋黄","#d3af6a"),("山杨","#a3ad68")])
    forest_col=group("山腰远林 · 疏密松樾")
    def new_landscape_tree(variant,flower,far=False):
        wood=Part(pine_bark if not flower else bark)
        green=Part((mountain_foliage if far else blossom) if flower else sun_pine)
        p=vp(0,0,-.13)
        height=4.7 if flower else 5.4
        angle=rng.uniform(0,tau)
        direction=unit_angle(angle)
        orth=unit_angle(angle+math.pi/2)
        central=[p,p+direction*.18+Z*.83,p-direction*.4+Z*1.79,p+direction*.21+orth*.09+Z*2.82,
                 p+direction*.59+Z*3.72,p+direction*.42+orth*.28+Z*(height-.45)]
        tube(wood,central,[.285,.23,.17,.12,.087,.045],8,[0,1,2],.14)

        def shelf(tip,r,shade):
            # Overlapping whorls break the silhouette into groups of needles or blossom sprays.
            psi=rng.uniform(0,tau)
            n=6 if far else 10
            first=len(green.v)
            green.addv([tip-Z*(.09*r)])
            for k in range(n):
                a=psi+tau*k/n
                xy_scale=rng.uniform(.77,1.08)
                green.addv([tip+vp(math.cos(a)*r*xy_scale,math.sin(a)*r*.74*xy_scale,rng.uniform(-.12,.14)*r)])
            for k in range(n):
                a=psi+tau*k/n+.09
                green.addv([tip+vp(math.cos(a)*r*.52,math.sin(a)*r*.40,rng.uniform(.19,.37)*r)])
            green.addv([tip+vp(.11*r,-.09*r,.44*r)])
            for k in range(n):
                a=first+1+k;b=first+1+(k+1)%n
                green.face((first,b,a),max(0,shade-1))
                green.face((a,b,b+n),rng.choice([shade,shade,max(0,shade-1)]))
                green.face((a,b+n,a+n),shade)
                green.face((a+n,b+n,first+2*n+1),min(4,shade+int(rng.random()<.32)))
            for k in range(4 if far else (23 if flower else 30)):
                ang=rng.uniform(0,tau); dr=unit_angle(ang); w=dr.cross(Z)
                dist=math.sqrt(rng.random())
                base=tip+vp(math.cos(ang)*r*dist, math.sin(ang)*r*.74*dist, r*(.35*(1-dist*dist)+rng.uniform(-.1,.10)))
                if flower:
                    size=r*rng.uniform(.088,.152);j=len(green.v)
                    green.addv([base+Z*.018])
                    offset=rng.uniform(0,tau)
                    for k in range(5):
                        green.addv([base+unit_angle(tau*k/5+offset)*size+Z*size*rng.uniform(-.30,.32)])
                    idx=rng.choice([1,2,2,3,3])
                    for k in range(5):green.face((j,j+1+k,j+1+(k+1)%5),idx)
                else:
                    blade(green,base,(dr+Z*rng.uniform(-.03,.48)).normalized(),w,
                          r*rng.uniform(.24,.49),r*rng.uniform(.036,.09),Z*r*.028,
                          rng.choice([2,2,3,3,4]))
        nbranch=9 if far else 12
        for j in range(nbranch):
            fraction=j/(nbranch-1)
            base=lerp_line(central,.21+.72*fraction)
            a=angle+j*2.399+rng.uniform(-.20,.20)
            dr=unit_angle(a); n=unit_angle(a+math.pi/2)
            l=(2.06-.83*fraction)*rng.uniform(.68,1.07)
            rise=rng.uniform(.65,1.22)*(1.22 if flower else 1)
            branch=[base,base+dr*.36*l+Z*.13,base+dr*.76*l+n*rng.uniform(-.15,.15)+Z*.24,base+dr*l+Z*rise]
            tube(wood,branch,[.102,.069,.045,.017],6,[0,1,2],.11)
            for k in range(3 if far else 4):
                b=lerp_line(branch,.51+(.228 if far else .145)*k)
                dr=unit_angle(a+(-1 if k%2 else 1)*rng.uniform(.51,1.21))
                tip=b+dr*rng.uniform(.25,.60)+Z*rng.uniform(.13,.39)
                tube(wood,[b,b.lerp(tip,.51)-Z*.052,tip],[.027,.015,.009],5,[0,1],.09)
                rr=rng.uniform(.39,.69)*(1.15 if flower else 1)*(1.27 if far else 1)
                shelf(tip,rr,rng.choice([1,1,2,2,3]))
        if far:
            # Distant whole-tree meshes are instanced per species; the minute
            # needles remain on the trees near the walking cameras only.
            mi=len(wood.m);vi=len(wood.v)
            wood.m=wood.m+green.m
            wood.v.extend(green.v)
            wood.f.extend(tuple(v+vi for v in face) for face in green.f)
            wood.i.extend(i+mi for i in green.i)
            return wood.finish("山腰树形母株"+str(variant),forest_col)
        prefix=("岩樱母株" if flower else "阳坡松母株")+str(variant)
        return [wood.finish(prefix+" · 皮与枝",copse_col),green.finish(prefix+" · 花冠" if flower else prefix+" · 枝盘",copse_col)]

    if ground_height and world:
        import bpy
        from mathutils import Matrix
        # All candidates must clear the full original path width and building footprints.
        # Keep clear of unbuilt route segments so future construction can reuse this scene.
        def dist_seg(u,v,a,b):
            dx=b[0]-a[0];dy=b[1]-a[1];length2=dx*dx+dy*dy
            fac=max(0,min(1,((u-a[0])*dx+(v-a[1])*dy)/length2)) if length2 else 0
            return math.hypot(u-a[0]-fac*dx,v-a[1]-fac*dy)
        exclusions=[(a,b,p["width"]/2+25) for p in world["paths"]
                    for a,b in zip(p["points"],p["points"][1:])]
        buildings=[p["rect"] for p in world["buildings"]]
        bases=[(1650,2781),(2234,2517),(1570,1525),(1710,1796),(2018,1058),
               (1751,599),(2488,577),(2254,415),(2159,1621)]
        patches=[
            ((1644,2420),165,112,7),((2117,2213),150,155,6),((1625,2024),150,166,7),
            ((1974,1902),132,85,4),((2467,1847),166,121,5),((2387,2370),107,201,6),
            ((1536,1265),170,118,6),((1795,1102),149,154,5),((2024,766),169,89,6),
            ((2441,703),195,94,6),((2800,1201),167,146,5),((3128,1162),163,119,6),
            ((3030,1487),92,110,3),((3687,1571),75,108,3),((1735,2870),121,93,4),
        ]
        candidates=[]
        dep=bpy.context.evaluated_depsgraph_get()
        for (u0,v0),ru,rv,n in patches:
            placed=0
            for _ in range(160):
                if placed>=n:break
                a=rng.uniform(0,tau);r=math.sqrt(rng.random())
                u=u0+ru*r*math.cos(a);v=v0+rv*r*math.sin(a)
                if any(l-44<u<rr+44 and t-44<v<b+44 for l,t,rr,b in buildings):continue
                if any(dist_seg(u,v,a,b)<clear for a,b,clear in exclusions):continue
                if any(math.hypot(u-x,v-y)<48 for x,y in bases):continue
                x,y=xy(u,v)
                ok,hit,normal,_,obj,_=bpy.context.scene.ray_cast(dep,(x,y,70),(0,0,-1),distance=160)
                if not ok or normal.z<.48 or not any(c.name.startswith(("01a","01b","01c")) for c in obj.users_collection):continue
                if hit.z < -10.5:continue
                bases.append((u,v));candidates.append((x,y,hit.z));placed+=1
        if candidates:
            templates=[new_landscape_tree(i,i>=3) for i in range(5)]
            used=[0]*5
            for i,(x,y,z) in enumerate(candidates):
                kind=(3+i%2) if i%13==3 else i%3
                scale=rng.uniform(.51,1.06) if kind<3 else rng.uniform(.62,.94)
                rotation=rng.uniform(0,tau)
                trans=(Matrix.Translation((x,y,z)) @ Matrix.Rotation(rotation,4,'Z') @ Matrix.Diagonal((scale,scale,scale*rng.uniform(.94,1.12),1)))
                for ix,original in enumerate(templates[kind]):
                    obj=original if used[kind]==0 else original.copy()
                    if used[kind]:copse_col.objects.link(obj)
                    obj.name=("山樱" if kind>=3 else "山松")+f" · {i+1:02d} / "+("枝干" if ix==0 else "树冠")
                    obj.matrix_world=trans
                used[kind]+=1
            for k,template in enumerate(templates):
                if not used[k]:
                    for obj in template:bpy.data.objects.remove(obj,do_unlink=True)

        # Natural groves follow the green flanks on both sides of the inhabited cliff.
        # Patches are rotated contour ellipses, broken by channels and by unplanted
        # original terraces, with younger, shorter trees at the outer margins.
        polygons=[t["polygon"] for t in world["terraces"]+world["water"]]
        def inside_poly(u,v,poly):
            inside=False
            for (x,y),(xx,yy) in zip(poly,poly[1:]+poly[:1]):
                if (y>v)!=(yy>v) and u<x+(xx-x)*(v-y)/(yy-y):
                    inside=not inside
            return inside
        bands=[
            (-49,-57,16,8,.34,23),(-32,-38,12,9,-.52,21),(-54,-24,17,9,.65,31),
            (-36,-9,15,8,.30,26),(-59,10,16,10,-.61,24),(-41,27,13,9,-.53,22),
            (-38,47,16,8,.56,19),(-30,69,15,8,.26,18),
            (30,-61,15,7,.65,22),(47,-43,17,10,-.59,29),(62,-26,14,9,.22,24),
            (89,-29,13,7,-.75,19),(94,-6,12,8,.75,18),(88,19,14,10,.34,21),
            (65,34,15,8,-.29,24),(37,42,12,6,.53,16),(13,69,14,6,.42,16),
        ]
        spots=[]
        for xi,yi,ra,rb,tilt,target in bands:
            made=0
            for _ in range(310):
                if made>=target:break
                theta=rng.uniform(0,tau)
                r=rng.random()**.55
                az=(1+.17*math.sin(theta*3+.43*xi))*(1+.09*math.sin(theta*5-yi))
                xx=ra*r*math.cos(theta)*az; yy=rb*r*math.sin(theta)*az
                x=xi+xx*math.cos(tilt)-yy*math.sin(tilt)
                y=yi+xx*math.sin(tilt)+yy*math.cos(tilt)
                u=x/.05+2048;v=1536-y/.05
                if any(inside_poly(u,v,poly) for poly in polygons):continue
                if any(dist_seg(u,v,a,b)<clear+34 for a,b,clear in exclusions):continue
                # The dark east ravine and the two foreground sight lines stay open.
                if -28<y<23 and abs(x-(40.3+.1*y+2.1*math.sin((y+13)*.084)))<6.2:continue
                if y< -42 and abs(x+4.6)<10:continue
                if any(math.hypot(u-uu,v-vv)<51 for uu,vv in bases):continue
                ok,hit,normal,_,obj,_=bpy.context.scene.ray_cast(dep,(x,y,75),(0,0,-1),distance=140)
                if not ok or hit.z< -45 or normal.z<.48:continue
                if not any(c.name.startswith(("01a","01c")) for c in obj.users_collection):continue
                bases.append((u,v));spots.append((x,y,hit.z,r));made+=1
        if spots:
            models=[new_landscape_tree(i,i==4,far=True) for i in range(5)]
            used=[0]*len(models)
            for i,(x,y,z,density_r) in enumerate(spots):
                index=4 if rng.random()<.065 else rng.randrange(4)
                scale=rng.uniform(.77,1.39)*(1.20-.32*density_r)
                model=models[index]
                o=model if not used[index] else model.copy()
                if used[index]:forest_col.objects.link(o)
                o.name=("山腰杂木" if index==4 else "山腰松")+f" · {i+1:03d}"
                o.matrix_world=(Matrix.Translation((x,y,z)) @ Matrix.Rotation(rng.uniform(0,tau),4,'Z') @ Matrix.Diagonal((scale,scale,scale*rng.uniform(.90,1.19),1)))
                used[index]+=1
            for i,template in enumerate(models):
                if not used[i]:bpy.data.objects.remove(template,do_unlink=True)

build_botany()
