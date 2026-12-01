"""World-aligned, true-tread walks and timber-supported slate bridge.

Executed in build.py's common geometry/material namespace. Floors, railings and
substructure are separate objects to keep collision tests and edits local.
"""

def build_routes():
    from math import sin, cos, pi, hypot, ceil
    import json, sys, random
    from pathlib import Path
    from mathutils import Vector

    candidates = [Path.cwd()/"model", Path.cwd(), Path(__file__).resolve().parent]
    model_dir = next(p for p in candidates if (p/"route_geometry.py").exists())
    sys.path.insert(0, str(model_dir))
    from route_geometry import Z_PROFILES, route_knots, steps_between, segment_height, STONE_TOP

    source = next((p for p in [model_dir.parent/"inputs/navigation/world.json",model_dir.parent/"navigation/world.json",model_dir.parent.parent/"navigation/world.json"] if p.exists()), None)
    world_data=globals().get("WORLD")
    if not isinstance(world_data,dict):
        world_data=json.loads(source.read_text(encoding="utf-8"))
    paths = {p["id"]: p for p in world_data["paths"]}
    floor_group = group("路面｜Walkways · paving & treads")
    rail_group = group("石栏｜Balustrades · open junctions")
    bridge_group = group("入竹桥｜Timber bents & abutments")
    joint_group = group("转折平台｜Landings & stone inlays")
    rng = random.Random(2482)
    paving = [mat("坡道石 · "+str(i+1),c,.86,texture=.11) for i,c in enumerate(
        ["#b7ae98","#c4b8a2","#a6a390","#aeb0a1","#c5b9a1","#a99e89","#b8b29e"])]
    limestone = mat("栏柱 · 暖白风化石","#b9ae95",.85,texture=.12)
    carved = mat("栏柱 · 细磨棱线","#dbcfb3",.76,texture=.08)
    bedstone = mat("望柱 · 灰岩","#827e70",.91,texture=.11)
    basalt = mat("桥基 · 风蚀青灰石","#62685e",.92,texture=.16)
    seam = mat("石缝 · 烟灰","#575951",.94)
    timber = mat("桥梁 · 赤褐老榆木","#623f2e",.85,texture=.12)
    redwood = mat("桥栏 · 栗色木","#8d6246",.72,texture=.15)
    oak = mat("桥栏 · 抛光木扶手","#ae8159",.68,texture=.11)
    iron = mat("桥箍 · 乌铁","#55564e",.58,.33)
    bronze = mat("嵌饰 · 旧铜","#95805c",.49,.34)
    darkstone = mat("嵌饰 · 青黛石","#75867d",.83)
    goldstone = mat("嵌饰 · 浅砂岩","#c9b78c",.81)

    class Batch:
        def __init__(self):
            self.verts=[]; self.faces=[]; self.indices=[]; self.mats=[]
        def face(self, indices, m):
            if m not in self.mats: self.mats.append(m)
            self.faces.append(tuple(indices)); self.indices.append(self.mats.index(m))
        def block(self, poly, bottom, top, m, side=None, bevel=0):
            # Polygon must describe one top footprint; the small upper ring
            # softens edges using real geometry and preserves a level tread.
            if len(poly)<3:return
            poly=[tuple(p)[:2] for p in poly]
            area=sum(x1*y2-x2*y1 for (x1,y1),(x2,y2) in zip(poly,poly[1:]+poly[:1]))
            if area<0:poly.reverse()
            n=len(poly); o=len(self.verts)
            self.verts.extend((x,y,bottom) for x,y in poly)
            self.verts.extend((x,y,top-bevel) for x,y in poly)
            for i in range(n): self.face((o+i,o+(i+1)%n,o+n+(i+1)%n,o+n+i),side or m)
            self.face(tuple(o+i for i in reversed(range(n))),side or m)
            if bevel>0:
                cx=sum(p[0] for p in poly)/n; cy=sum(p[1] for p in poly)/n
                for x,y in poly:
                    dx,dy=cx-x,cy-y
                    r=max(hypot(dx,dy),.001)
                    self.verts.append((x+dx*bevel/r,y+dy*bevel/r,top))
                for i in range(n):self.face((o+n+i,o+n+(i+1)%n,o+2*n+(i+1)%n,o+2*n+i),m)
                o+=n
            self.face(tuple(o+n+i for i in range(n)),m)
        def rod(self,a,b,w,h,m):
            a,b=Vector(a),Vector(b)
            d=(b-a)
            if d.length<.00001:return
            d.normalize()
            right=d.cross(Vector((0,0,1)))
            if right.length<.0001:right=Vector((1,0,0))
            right.normalize(); up=right.cross(d).normalized()
            off=len(self.verts)
            for p in (a,b):
                self.verts.extend(tuple(p+right*i*w/2+up*j*h/2) for i,j in [(-1,-1),(-1,1),(1,1),(1,-1)])
            for face in [(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]:
                self.face(tuple(off+i for i in face),m)
        def finish(self,name,collection,walk=False):
            if not self.faces:return None
            ob=mesh(name,self.verts,self.faces,self.mats,collection,walk)
            ob.data.polygons.foreach_set("material_index",self.indices)
            return ob

    def ngon(cx,cy,r,segments=8,angle=0):
        return [(cx+r*cos(angle+2*pi*i/segments),cy+r*sin(angle+2*pi*i/segments)) for i in range(segments)]
    def lerp(a,b,t):
        return tuple(x+(y-x)*t for x,y in zip(a,b))
    def build_path(path):
        knots = [(Vector(xy(u,v)),z) for u,v,z in route_knots(path)]
        selected=[knots[0]]
        for p,z in knots[1:]:
            if (p-selected[-1][0]).length<.2:continue
            selected.append((p,z))
        knots=selected
        if path["id"]=="gate-gatefork":
            first,following=knots[0][0],knots[1][0]
            knots.insert(0,(first+(first-following).normalized()*2.4,0))
        points=[p for p,_ in knots]
        norms=[]
        for p,q in zip(points,points[1:]):
            v=(q-p).normalized()
            norms.append(Vector((-v.y,v.x)))
        offsets=[norms[0]]
        for a,b in zip(norms,norms[1:]):
            s=(a+b).normalized()
            offsets.append(s/min(1.,max(.62,s.dot(a))))
        offsets.append(norms[-1])
        sid=path["id"]; bridge=sid=="east-inlet-span"
        # Adjacent walks share a miter plane at a turn. Independent square
        # end caps would leave a floor wedge or put the outgoing rail across
        # the approach. Width changes join on the same angle.
        chains=[
            ["gate-gatefork","gatefork-lower-stair","lower-stair-stair-landing","stair-landing-central","central-e-plaza","east-fork-approach","east-bridge-approach","east-inlet-span","east-bridge-landing","bamboo-entry-bamboo"],
            ["east-fork-north","east-rise-council-front","council-front-landing-council-south"],
            ["upper-court-upper-east","upper-east-ridge","ridge-council-east-landing","council-east-landing-council-east"]
        ]
        for chain in chains:
            if sid not in chain:continue
            i=chain.index(sid)
            neighbours=[]
            if i>0:neighbours.append((0,chain[i-1],-2))
            if i+1<len(chain):neighbours.append((-1,chain[i+1],1))
            for pos,other,idx in neighbours:
                p=Vector(xy(*paths[other]["points"][idx]))
                dire=(points[0]-p if pos==0 else p-points[-1]).normalized()
                adjacent=Vector((-dire.y,dire.x)); base=norms[pos]
                bisector=(adjacent+base).normalized()
                offsets[pos]=bisector/max(.52,bisector.dot(base))
        width=.05*path["width"]
        floor_batch=Batch(); edge_batch=Batch(); support_batch=Batch()
        has_rails=sid in ("lower-stair-stair-landing","stair-landing-central","east-fork-north","east-rise-council-front","upper-east-ridge","ridge-council-east-landing") or bridge
        for j,((p,z0),(q,z1)) in enumerate(zip(knots,knots[1:])):
            v=q-p; length=v.length
            def at(t,across):
                s=lerp(p,q,t); n=lerp(offsets[j],offsets[j+1],t)
                return (s[0]+n[0]*across,s[1]+n[1]*across)
            def quad(t0,t1,a,b):
                return [at(t0,a),at(t0,b),at(t1,b),at(t1,a)]
            nsteps=steps_between(z0,z1)
            nr=nsteps+1 if nsteps else max(1,round(length/(.67 if bridge else .91)))
            half=width/2
            border=.235 if width>2.8 else .13
            for row in range(nr):
                ta=row/nr;tb=(row+1)/nr
                z=segment_height(z0,z1,(ta+tb)/2)
                # A continuous substrate catches feet everywhere in a scored joint.
                base_depth=.42 if bridge else (.41 if nsteps else .19)
                # Overlap the buried bedding by a centimetre at each design
                # knot. Both differently sized strips put the top in one plane,
                # and a ray directly on a float-rounded cap never sees a crack.
                bed_a=ta-(.012/length if row==0 else 0)
                bed_b=tb+(.012/length if row==nr-1 else 0)
                floor_batch.block(quad(bed_a,bed_b,-half,half), z-base_depth,z-.018,basalt if bridge else seam)
                tpad=min(.0016, .005/length)
                a=ta+tpad;b=tb-tpad
                # The ashlar side bands frame the lighter running-bond interior.
                for x1,x2 in ((-half,-half+border),(half-border,half)):
                    floor_batch.block(quad(a,b,x1+.005,x2-.005),z-.024,z,carved if not bridge else paving[3],bevel=.008)
                aw=half-border
                count=max(1,round(aw*2/(1.75 if width>3 else 1.35)))
                pitch=2*aw/count
                splits=[-aw]
                if nsteps:
                    # Longer header-stones read as a tread, not as brick stairs.
                    count=max(1,round(aw*2/2.35));pitch=2*aw/count
                phase=(.40 if (row+j)%2 else 0)*pitch
                for k in range(1,count+1):
                    x=-aw+k*pitch-phase
                    if -aw+.14<x<aw-.14:splits.append(x)
                splits.append(aw)
                for x1,x2 in zip(splits,splits[1:]):
                    floor_batch.block(quad(a,b,x1+.006,x2-.006),z-.045,z,paving[rng.randrange(len(paving))],side=bedstone,bevel=.012)
                # The first stone course below the coping remains visible from below.
                if nsteps:
                    for sign in (-1,1):
                        lo,hi=sorted((sign*(half-.24),sign*(half+.09)))
                        support_batch.block(quad(ta,tb,lo,hi),z-.67,z-.065,paving[(row+j+2)%7],bevel=.012)

            if not has_rails:continue
            # Start the bridge balustrade just past the west landing. End rail
            # terminations before branching, so the three actual openings stay clear.
            lo=hi=0.
            if bridge:
                if j==0:lo=.55
                if j==len(points)-2:hi=.38
            elif sid=="east-fork-north":
                if j<2:continue
                lo=.09
            elif sid=="east-rise-council-front":
                if j==len(points)-2:hi=2.3
            elif sid=="lower-stair-stair-landing":
                if j==0:lo=.52
            elif sid=="stair-landing-central":
                if j==len(points)-2:hi=2.8
            elif sid=="ridge-council-east-landing":
                if j==len(points)-2:hi=.8
            span=length-lo-hi
            if span<.4:continue
            count=max(1,round(span/(2.25 if bridge else 2.65)))
            tt=[(lo+span*k/count)/length for k in range(count+1)]
            def top(t):
                return segment_height(z0,z1,t)
            for sign in (-1,1):
                edge=sign*(half-.11)
                pnts=[at(t,edge) for t in tt]
                for k,(t,pt) in enumerate(zip(tt,pnts)):
                    if j and k==0 and lo==0:continue
                    x,y=pt;z=top(t)
                    if bridge:
                        edge_batch.block(ngon(x,y,.168,8,pi/8),z-.12,z+.13,iron,bevel=.014)
                        edge_batch.block(ngon(x,y,.120,8,pi/8),z+.1,z+1.05,redwood)
                        edge_batch.block(ngon(x,y,.157,8,pi/8),z+.94,z+1.04,bronze,bevel=.012)
                        edge_batch.block(ngon(x,y,.135,8,pi/8),z+1.04,z+1.12,oak,bevel=.022)
                    else:
                        edge_batch.block(ngon(x,y,.245,8,pi/8),z-.09,z+.15,bedstone,bevel=.022)
                        edge_batch.block(ngon(x,y,.180,8,pi/8),z+.13,z+.24,carved,bevel=.021)
                        edge_batch.block(ngon(x,y,.145,8,pi/8),z+.22,z+.87,limestone,bevel=.011)
                        edge_batch.block(ngon(x,y,.198,8,pi/8),z+.86,z+.96,carved,bevel=.021)
                        edge_batch.block(ngon(x,y,.135,8,pi/8),z+.95,z+1.06,limestone,bevel=.034)
                for k,(t1,t2) in enumerate(zip(tt,tt[1:])):
                    a,b=pnts[k],pnts[k+1];za,zb=top(t1),top(t2)
                    def line(m,level,w,h):
                        edge_batch.rod((*a,za+level),(*b,zb+level),w,h,m)
                    if bridge:
                        line(oak,.94,.117,.119);line(oak,.29,.09,.105)
                        line(redwood,.61,.063,.065)
                        for t in (.22,.5,.78):
                            c=lerp(a,b,t);zz=za+(zb-za)*t
                            edge_batch.rod((*c,zz+.3),(*c,zz+.92),.063,.062,redwood)
                        for t1a,t2a in ((.03,.22),(.22,.49),(.49,.78),(.78,.97)):
                            c,d=lerp(a,b,t1a),lerp(a,b,t2a)
                            h1,h2=(.33,.61) if t1a in (.03,.49) else (.61,.33)
                            edge_batch.rod((*c,za+(zb-za)*t1a+h1),(*d,za+(zb-za)*t2a+h2),.046,.046,redwood)
                    else:
                        line(carved,.76,.135,.115);line(limestone,.29,.103,.103)
                        for t in (.28,.5,.72):
                            c=lerp(a,b,t);zz=za+(zb-za)*t
                            edge_batch.rod((*c,zz+.3),(*c,zz+.71),.088,.096,limestone)
                if bridge:
                    # Each continuous longitudinal timber sits underneath, not
                    # in the walking volume. Through-bolted struts read in silhouette.
                    a,b=at(0,sign*(half-.31)),at(1,sign*(half-.31))
                    for z,w,h,m in ((7.77,.39,.38,timber),(7.54,.32,.25,redwood),(7.89,.44,.10,oak)):
                        support_batch.rod((*a,z),(*b,z),w,h,m)
            if bridge:
                # Bent stations and diagonal knee-bracing under the slate.
                for k,t in enumerate(tt):
                    if j and k==0:continue
                    x,y=at(t,0);a,b=at(t,-half+.08),at(t,half-.08)
                    support_batch.rod((*a,7.68),(*b,7.68),.19,.25,redwood)
                for angle in (-.55,0,.55):
                    a,b=at(0,half*angle),at(1,half*angle)
                    support_batch.rod((*a,7.70),(*b,7.70),.29,.35,timber)
        pier_contacts=[]
        if bridge:
            cumul=[0.]
            for p,q in zip(points,points[1:]): cumul.append(cumul[-1]+(q-p).length)
            def station(s,across):
                s=max(0,min(cumul[-1]-.00001,s))
                i=next(i for i in range(len(cumul)-1) if s<cumul[i+1])
                t=(s-cumul[i])/(cumul[i+1]-cumul[i]);p=lerp(points[i],points[i+1],t);n=lerp(offsets[i],offsets[i+1],t)
                return (p[0]+n[0]*across,p[1]+n[1]*across)
            for s in [1.2,cumul[-1]*.33,cumul[-1]*.68,cumul[-1]-1.15]:
                half=width/2
                a,b=station(s,-half-.12),station(s,half+.12)
                support_batch.rod((*a,7.31),(*b,7.31),.54,.38,timber)
                for side in (-1,1):
                    x,y=station(s,side*(half-.57))
                    # Seat each stone footing in the rock beneath its whole
                    # footprint. The gully is over ten metres deeper at the
                    # middle bent than at its abutments.
                    terrain_at=globals().get("terrain_height")
                    ring=ngon(x,y,1.05,8,pi/8)
                    ground=min(terrain_at(px,py) for px,py in [(x,y)]+ring) if terrain_at else -10.
                    foot_z=min(5.00,ground-.48)
                    foot_top=foot_z+.48
                    support_batch.block(ngon(x,y,1.08,8,pi/8),foot_z,foot_top,basalt,bevel=.035)
                    support_batch.block(ngon(x,y,.93,8,pi/8),foot_top-.05,foot_top+.23,bedstone,bevel=.035)
                    shaft_start=foot_top+.16
                    n_courses=max(1,ceil((6.04-shaft_start)/.58))
                    course_h=(6.04-shaft_start)/n_courses
                    # The core is continuous across the fine recessed mortar seams.
                    support_batch.block(ngon(x,y,.50,8,pi/8),shaft_start-.04,6.05,basalt)
                    for i in range(n_courses):
                        z=shaft_start+i*course_h
                        taper=.24*(1.-i/n_courses)
                        radius=.56+taper-.012*(i%3)
                        support_batch.block(ngon(x,y,radius,8,pi/8),z,z+course_h-.009,
                                            basalt if i%4 else bedstone,bevel=.022)
                    pier_contacts.append([round(x,4),round(y,4),round(ground,4),round(foot_z,4)])
                    support_batch.block(ngon(x,y,.68,8,pi/8),5.98,6.24,limestone,bevel=.045)
                    support_batch.block(ngon(x,y,.34,8,pi/8),6.18,7.21,timber,bevel=.015)
                    for delta in (-1.38,1.38):
                        end=station(s+delta,side*(half-.36))
                        support_batch.rod((x,y,6.26),(*end,7.53),.18,.23,redwood)
        o=floor_batch.finish(path['name']+" · 砌石 | "+sid,floor_group,True)
        if o: o["navigation_id"]=sid; o["source_width_m"]=width
        e=edge_batch.finish(path["name"]+" · 望柱与透栏",rail_group)
        if e:e["navigation_id"]=sid
        support=support_batch.finish(path["name"]+" · 支承",bridge_group if bridge else rail_group)
        if bridge:
            support["pier_contacts_xy_rock_foot_z"]=json.dumps(pier_contacts)
    for pid in Z_PROFILES:
        build_path(paths[pid])

    # The authoritative polygons include the wing walls on each end of the bridge.
    # Clip rectangular ashlar to each stone apron, then open its edge rails where
    # any built path crosses the boundary (including the bamboo gate approach).
    def crop(poly, axis, value, keep_greater):
        if not poly:return []
        result=[]
        for a,b in zip(poly,poly[1:]+poly[:1]):
            da=(a[axis]-value)*(1 if keep_greater else -1)
            db=(b[axis]-value)*(1 if keep_greater else -1)
            if da>=0:result.append(tuple(a))
            if (da>=0)!=(db>=0):
                result.append(lerp(a,b,da/(da-db)))
        return result

    def clear_of_openings(x,y):
        for p in paths.values():
            if p["id"] not in Z_PROFILES:continue
            width=p["width"]*.05
            for uv,uv2 in zip(p["points"],p["points"][1:]):
                a=xy(*uv); b=xy(*uv2); dx=b[0]-a[0];dy=b[1]-a[1]
                t=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)))
                if hypot(x-a[0]-t*dx,y-a[1]-t*dy)<width*.5+.17:return False
        return True

    for index,tid in enumerate(("east-bridge-west-abutment","east-bridge-east-abutment")):
        terrace=next(t for t in world_data["terraces"] if t["id"]==tid)
        poly=[xy(*p) for p in terrace["polygon"]]; cap=Batch();apron_rail=Batch()
        cap.block(poly,7.45,7.995,bedstone)
        minx=min(p[0] for p in poly); maxx=max(p[0] for p in poly)
        miny=min(p[1] for p in poly); maxy=max(p[1] for p in poly)
        row=0;y=miny
        while y<maxy:
            x=minx-(.68 if row%2 else 0)
            while x<maxx:
                cell=poly
                for axis,edge,inside in [(0,x+.009,True),(0,x+1.47-.009,False),(1,y+.009,True),(1,y+.79-.009,False)]:
                    cell=crop(cell,axis,edge,inside)
                if len(cell)>2:cap.block(cell,7.99,8.017,paving[rng.randrange(7)],bevel=.009)
                x+=1.47
            row+=1;y+=.79
        for a,b in zip(poly,poly[1:]+poly[:1]):
            length=hypot(b[0]-a[0],b[1]-a[1]); pieces=max(1,round(length/1.2))
            for k in range(pieces):
                c,d=lerp(a,b,k/pieces),lerp(a,b,(k+1)/pieces)
                if not all(clear_of_openings(*lerp(c,d,t)) for t in (0,.25,.5,.75,1)):continue
                for point in (c,d):
                    xx,yy=point
                    apron_rail.block(ngon(xx,yy,.146,8),7.99,8.94,limestone,bevel=.026)
                    apron_rail.block(ngon(xx,yy,.175,8),8.87,8.98,carved,bevel=.022)
                for z,ww in ((8.73,.128),(8.32,.102)):
                    apron_rail.rod((*c,z),(*d,z),ww,ww,limestone)
        cap.finish(terrace["name"]+" · 抱岸翼墙与铺面",joint_group,True)
        apron_rail.finish(terrace["name"]+" · 收口石栏",rail_group)

    # A true single landing joins all three branches. A flush inlay is enough
    # to distinguish it underfoot without closing the western or northern mouth.
    fork_t=next(t for t in world_data["terraces"] if t["id"]=="east-fork-paving")
    poly=[xy(*p) for p in fork_t["polygon"]]
    fork=Batch();fork.block(poly,7.85,8.053,paving[1],side=bedstone,bevel=.012)
    fork.finish("入竹桥西桥头 · 三向整面石坪",joint_group,True)
    def joint_medallion(batch,cx,cy,r,z):
        def inlay(inner,outer,a,b,m):
            batch.block([(cx+inner*cos(a),cy+inner*sin(a)),(cx+outer*cos(a),cy+outer*sin(a)),
                         (cx+outer*cos(b),cy+outer*sin(b)),(cx+inner*cos(b),cy+inner*sin(b))],z-.010,z,m)
        for i in range(64):
            ang0=2*pi*i/64;ang1=2*pi*(i+1)/64
            for ir,orr,m in ((.93,.99,darkstone),(.86,.885,goldstone),(.53,.548,darkstone)):
                inlay(ir*r,orr*r,ang0,ang1,m)
        # Radial petals inset into local stone, subtle at walking height.
        for i in range(8):
            a=i*pi/4
            polygon=[(cx+rr*r*cos(a+da),cy+rr*r*sin(a+da)) for rr,da in ((.18,0),(.48,-.16),(.78,0),(.48,.16))]
            batch.block(polygon,z-.01,z,darkstone if i%2 else goldstone)
        batch.block(ngon(cx,cy,.12*r,16),z-.01,z,bronze)
    inlay=Batch();cx,cy=xy(2620,1588);joint_medallion(inlay,cx,cy,1.24,8.055)
    inlay.finish("东岔 · 青石八瓣嵌纹",joint_group,True)
    # Formal circular landing tangent to the two ascending flights.
    cx,cy=xy(2235,1137);circle=Batch()
    circle.block(ngon(cx,cy,2.48,48),14.00,14.333,paving[1],side=limestone,bevel=.024)
    circle.finish("问衡堂 · 南阶前圆台",joint_group,True)
    bands=Batch();joint_medallion(bands,cx,cy,1.46,14.335)
    bands.finish("问衡堂 · 圆台叠环",joint_group,True)

build_routes()
