"""Editable timber, tiled roofs and furniture for the Tingqing Cliff study."""
def build_tingqing_architecture(world=None, interior=None):
    import bpy
    import math
    import json
    import os
    import random
    from pathlib import Path
    from mathutils import Vector

    scene = bpy.context.scene
    building_root = bpy.data.collections.new("建筑 · 山门与堂院 | Architecture")
    scene.collection.children.link(building_root)

    def material(key, rgb, rough=.74, metallic=0, grain=0):
        name = "营造 · " + key
        mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        mat.diffuse_color = (*rgb, 1)
        mat.use_nodes = True
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bs = nodes.get("Principled BSDF")
        bs.inputs["Base Color"].default_value = (*rgb, 1)
        bs.inputs["Roughness"].default_value = rough
        bs.inputs["Metallic"].default_value = metallic
        if grain:
            noise = nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = grain
            noise.inputs["Detail"].default_value = 2.3
            ramp = nodes.new("ShaderNodeValToRGB")
            for element, mult in zip(ramp.color_ramp.elements, (.70, 1.22)):
                element.color = (*(min(1., x*mult) for x in rgb), 1)
            links.new(noise.outputs["Fac"], ramp.inputs[0])
            links.new(ramp.outputs[0], bs.inputs["Base Color"])
        return mat

    palette = {
        "post": material("栗漆木柱", (.235,.076,.041), .63, grain=7),
        "timber": material("深褐梁枋", (.132,.057,.030), .71, grain=8),
        "red": material("熟朱门框", (.38,.096,.050), .64, grain=9),
        "wood": material("榉木扶手", (.31,.155,.075), .67, grain=13),
        "pick": material("旧金勒边", (.54,.342,.137), .52,.22),
        "patina": material("青绿斗拱", (.102,.207,.192), .65, grain=12),
        "teal": material("青黑匾心", (.026,.069,.071), .62),
        "clay": material("青灰筒瓦", (.091,.140,.157), .55, grain=23),
        "cap": material("覆瓦泛青", (.145,.205,.213), .57, grain=20),
        "tile_d": material("黛瓦阴面", (.065,.095,.104), .73),
        "ridge": material("压脊灰陶", (.183,.218,.209), .65, grain=18),
        "plaster": material("灰暖粉壁", (.63,.563,.420), .84, grain=20),
        "paper": material("浅米窗纸", (.63,.493,.290),.76),
        "shadow": material("窗芯背暗", (.123,.137,.116),.85),
        "stone": material("青灰柱础", (.32,.342,.309), .86, grain=13),
        "cut": material("阶缘青石", (.40,.418,.378), .86, grain=16),
        "floor": material("室内金砖", (.279,.249,.201), .82, grain=29),
        "altar": material("织纹席垫", (.279,.321,.245),.86),
        "lamp": material("绢灯暖赭", (.85,.492,.184),.66),
        "cord": material("编结赭绳", (.313,.109,.053),.82),
        "jade": material("青玉石磬", (.226,.385,.346),.53,grain=8),
    }
    lamp_bs = palette["lamp"].node_tree.nodes.get("Principled BSDF")
    lamp_bs.inputs["Emission Color"].default_value = (.84,.356,.091,1)
    lamp_bs.inputs["Emission Strength"].default_value = .24

    class Parts:
        def __init__(self, c, origin):
            self.c, self.origin, self.by_name = c, origin, {}
        def mesh(self, part, mat, vs, fs, smooth=False):
            key = (part, mat, smooth)
            verts, polys = self.by_name.setdefault(key, ([], []))
            k = len(verts)
            verts.extend([tuple(v) for v in vs])
            polys.extend([tuple(k+i for i in f) for f in fs])
        def box(self, part, mat, c, dims):
            if min(dims)<=.0001: return
            x,y,z = c
            a,b,h=(v/2 for v in dims)
            vs = [(x+i*a,y+j*b,z+k*h) for k in (-1,1) for j in (-1,1) for i in (-1,1)]
            self.mesh(part,mat,vs,[(0,2,3,1),(4,5,7,6),(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6)])
        def tubes(self, part, mat, points, radii, sides=8, smooth=False):
            pts = [Vector(p) for p in points]
            if len(pts)<2: return
            axis = (pts[-1]-pts[0]).normalized()
            ref = Vector((0,0,1)) if abs(axis.z)<.92 else Vector((0,1,0))
            vs=[]; fs=[]
            if isinstance(radii,(int,float)): radii = [radii]*len(pts)
            for i,(p,r) in enumerate(zip(pts,radii)):
                tan=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
                n=tan.cross(ref).normalized()
                if n.length < .1: n=tan.cross(Vector((1,0,0))).normalized()
                m=tan.cross(n).normalized()
                vs.extend(p+r*(math.cos(j*math.tau/sides)*n + math.sin(j*math.tau/sides)*m) for j in range(sides))
                if i:
                    a=(i-1)*sides
                    fs.extend((a+j,a+(j+1)%sides,a+sides+(j+1)%sides,a+sides+j) for j in range(sides))
            fs.append(tuple(reversed(range(sides))))
            fs.append(tuple(range((len(pts)-1)*sides,len(pts)*sides)))
            self.mesh(part,mat,vs,fs,smooth)
        def post(self, part, mat, x,y,z, height, lo,hi=None,n=10):
            self.tubes(part,mat,[(x,y,z),(x,y,z+height)],[lo,hi if hi is not None else lo],n)
        def finish(self):
            for (part,mat,smooth),(vs,fs) in self.by_name.items():
                mesh = bpy.data.meshes.new(part)
                mesh.from_pydata(vs,[],fs)
                mesh.materials.append(palette[mat])
                if smooth:
                    mesh.polygons.foreach_set("use_smooth", [True]*len(mesh.polygons))
                mesh.update()
                obj = bpy.data.objects.new(self.c.name.split("｜")[0]+" · "+part,mesh)
                self.c.objects.link(obj)
                obj.location=self.origin
                obj["system"]="architecture"
                if part in ("室内承重地坪","前廊压沿石","东廊压沿石"):obj["walk_surface"]=True
            self.by_name.clear()

    def shell(p, name, W, D, z, rise, lift, style="hall"):
        # Hipped-gable roof: upper hip has a vertical gable, lower hip sweeps
        # into the corners. Each face is made with physical caps and eave trim.
        split=.47
        inset=min(D*.72,W*.46)
        def hx(t):
            return W-inset + inset*max(0,(t-split)/(1-split))
        def zf(x,t):
            xn=abs(x)/W
            return z+rise*(1-t)**1.65 + lift*(xn**5.5)*(t**2.5)
        def side(xn,t,s):
            x=hx(t)*xn
            return (x,s*D*t,zf(x,t))
        def hip(eta,t,s):
            x=s*hx(t)
            # At the diagonal hip the ends meet the same sweep as the flank.
            return (x,eta*D*t,z+rise*(1-t)**1.65+lift*(abs(eta)**3)*((abs(x)/W)**5.5)*t**2.5)
        nu = max(12,2*math.ceil(W/.55))
        nt=10
        for sign in (-1,1):
            for kind in ("flank","gable"):
                tmin=0.0 if kind=="flank" else split
                ts = [tmin+(1-tmin)*j/nt for j in range(nt+1)]
                f=side if kind=="flank" else hip
                n = nu if kind=="flank" else max(8,2*math.ceil(D/.56))
                vert=[f(2*i/n-1,t,sign) for t in ts for i in range(n+1)]
                faces=[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i) for j in range(nt) for i in range(n)]
                reverse = (sign<0) if kind=="flank" else (sign>0)
                if reverse: faces=[f[::-1] for f in faces]
                p.mesh(name+" · 筒瓦屋面","clay",vert,faces)
                # Eave construction depth under the curved drip edge.
                vs=[f(2*i/n-1,1,sign) for i in range(n+1)]
                h=.19 if D>3 else .135
                p.mesh(name+" · 檐椽封板","timber",vs+[(x,y,z0-h) for x,y,z0 in vs],[(i,i+1,n+i+2,n+i+1) for i in range(n)])
                p.tubes(name+" · 檐口压边","ridge",vs,.045 if D>3 else .033,6)
                # Each visible cap is a rolled barrel on a separate tile channel.
                ribs=round(2*(W if kind=="flank" else D)/(.34 if style=="hall" else .30))
                for i in range(1,ribs):
                    eta=2*i/ribs-1
                    pts=[f(eta,t,sign) for t in ts]
                    rr=.057 if D>3 else .043
                    p.tubes(name+" · 瓦垄","cap",[(x,y,j+rr*.45) for x,y,j in pts],rr,6)
                    bx,by,bz=pts[-1]
                    dx=0 if kind=="flank" else .06*sign
                    dy=.06*sign if kind=="flank" else 0
                    p.tubes(name+" · 圆瓦当","ridge",[(bx,by,bz),(bx+dx,by+dy,bz)],rr*1.35,8)
                # Cross joints show the tile courses without loud horizontal stripes.
                for j in range(2,nt,2):
                    p.tubes(name+" · 瓦行收口","tile_d",[f(2*i/n-1,ts[j],sign) for i in range(n+1)],.012,4)
                # Interior soffit follows the same roof profile and leaves door heads unobstructed.
                p.mesh(name+" · 仰檐","timber",[(x,y,k-.13) for x,y,k in vert],[tuple(reversed(k)) for k in faces])
            # Upright gable shoulders at both ridge ends.
            gx=sign*hx(0)
            back=[(gx,sign_y*D*t,zf(gx,t)-.06) for sign_y in (-1,1) for t in ([split,split*.7,split*.35,0] if sign_y==-1 else [split*.35,split*.7,split])]
            p.mesh(name+" · 悬山山花","wood",back,[tuple(range(len(back)))])
            p.tubes(name+" · 博风板","ridge",back,.095 if D>3 else .066,8)
            for sy in (-1,1):
                hippts=[side(sign, split+(1-split)*i/8,sy) for i in range(9)]
                r=.12 if D>3 else .086
                p.tubes(name+" · 戗脊","ridge",[(x,y,h+.055) for x,y,h in hippts],r,8)
                x,y,h=hippts[-1]
                # Tapered upward-and-outward corner finials.
                p.tubes(name+" · 飞檐戗首","ridge",[(x,y,h+.04),(x+sign*.23,y+sy*.15,h+.11),(x+sign*.43,y+sy*.29,h+.28),(x+sign*.53,y+sy*.35,h+.51)],[r*1.32,r*1.11,r*.72,r*.10],8)
        xr=hx(0)
        p.tubes(name+" · 正脊","ridge",[(-xr,0,z+rise+.065),(xr,0,z+rise+.065)],.18 if D>3 else .115,8)
        for s in (-1,1):
            r=.20 if D>3 else .14
            lip=.85 if D>3 else .63
            x=s*xr; zh=z+rise
            p.tubes(name+" · 鸱吻","ridge",[(x-s*.25,0,zh+.04),(x,0,zh+.15),(x+s*.25,0,zh+.30*lip),(x+s*.48,0,zh+.56*lip),(x+s*.49,0,zh+.91*lip),(x+s*.38,0,zh+1.10*lip)],[r*.8,r*1.18,r*1.24,r*.85,r*.43,r*.10],9)
    
    def pillar(p,x,y,h,rad,ornate=True):
        p.box("覆盆方趺","stone",(x,y,.075),(rad*3.25,rad*3.25,.15))
        p.post("石鼓础","cut",x,y,.15,.16,rad*1.52,rad*1.22,12)
        p.post("收分木柱","post",x,y,.31,h-.31,rad,rad*.86,14)
        p.post("柱箍","wood",x,y,.32,.06,rad*1.06,n=12)
        p.post("柱头","pick",x,y,h-.21,.055,rad*.94,n=12)
        if not ornate:return
        for k in (0,1):
            span=rad*(3.8+1.45*k)
            z=h+.08+k*.16
            if k==0:
                p.box("斗拱栌斗","patina",(x,y,z),(rad*2.1,rad*2.1,.24))
            for orient in (0,1):
                dims=(span,rad*.98,.105) if orient==0 else (rad*.98,span,.105)
                p.box("横拱与出跳","patina" if k==0 else "wood",(x,y,z+.095),dims)
                for s in (-1,1):
                    px=x+s*(span/2-rad*.26)*(orient==0); py=y+s*(span/2-rad*.26)*(orient==1)
                    p.box("斗耳","patina",(px,py,z+.176),(rad*1.08,rad*1.08,.14))
    
    def hang_lantern(p,x,y,top,sz=1):
        p.tubes("悬灯吊绳","cord",[(x,y,top),(x,y,top-.32*sz)],.022*sz,5)
        z=top-.32*sz
        rr=.27*sz
        pts=[(x,y,z-i*sz) for i in (0,.10,.27,.43,.53)]
        p.tubes("六角绢灯","lamp",pts,[rr*.55,rr,rr*1.05,rr,rr*.58],10)
        p.post("灯座与灯冠","timber",x,y,z-.575*sz,.083*sz,rr*.71,n=8)
        p.post("灯座与灯冠","timber",x,y,z-.035*sz,.08*sz,rr*.71,n=8)
        p.tubes("灯穗","cord",[(x,y,z-.56*sz),(x,y,z-.77*sz)],[.027*sz,.046*sz],6)
        for k in range(6):
            a=k*math.tau/6
            p.tubes("灯笼骨","pick",[(x+r*math.cos(a),y+r*math.sin(a),h) for (_,_,h),r in zip(pts,[rr*.55,rr,rr*1.05,rr,rr*.58])],.010*sz,4)

    font_candidates = [
        Path("/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"),
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/simsun.ttc",
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/msyh.ttc",
        Path("/System/Library/Fonts/Supplemental/Songti.ttc"),
        Path("/System/Library/Fonts/PingFang.ttc"),
    ]
    fontpath = next((f for f in font_candidates if f.is_file()), None)
    font = bpy.data.fonts.load(str(fontpath), check_existing=True) if fontpath else None
    def plaque(p,inscription,x,y,z,w,h):
        p.box("匾额底框","pick",(x,y,z),(w,.105,h))
        p.box("匾额漆板","teal",(x,y-.054,z),(w-.085,.035,h-.078))
        for a in (-1,1):
            for b in (-1,1):
                p.box("匾额角花","pick",(x+a*(w/2-.085),y-.078,z+b*(h/2-.073)),(.085,.018,.028))
        if not font:return
        curve=bpy.data.curves.new("刻字 · "+inscription,"FONT")
        curve.body=inscription
        curve.font=font
        curve.align_x="CENTER"; curve.align_y="CENTER"
        curve.size=h*.79
        curve.resolution_u=3
        ob=bpy.data.objects.new("刻字 · "+inscription,curve)
        p.c.objects.link(ob)
        ob.rotation_euler=(math.pi/2,0,0)
        ob.location=(p.origin[0]+x,p.origin[1]+y-.083,p.origin[2]+z)
        curve.materials.append(palette["pick"])
        # Bake glyphs so the blend reopens without any operating-system font.
        dep=bpy.context.evaluated_depsgraph_get()
        me=bpy.data.meshes.new_from_object(ob.evaluated_get(dep))
        final=bpy.data.objects.new("鎏金题字 · "+inscription,me)
        p.c.objects.link(final); final.location=ob.location; final.rotation_euler=ob.rotation_euler
        final["system"]="architecture"
        bpy.data.objects.remove(ob,do_unlink=True)
        bpy.data.curves.remove(curve)
    palette["celadon"]=material("问衡堂孔雀绿琉璃瓦",(.133,.330,.244),.43,.075,22)
    palette["celadon_cap"]=material("问衡堂青釉明垄",(.225,.413,.296),.44,.12)
    palette["bronze"]=material("旧铜包边",(.522,.314,.104),.47,.36)
    palette["cave"]=material("静室石室内壁",(.089,.117,.108),.94,grain=20)

    def ring(p,section,mat,x,y,z,r,tube):
        pts=[(x+r*math.cos(k*math.tau/32),y,z+r*math.sin(k*math.tau/32)) for k in range(33)]
        # Close with short straight sections; the end tangents are periodic.
        for k in range(32): p.tubes(section,mat,pts[k:k+2],tube,8)
    
    def seal(p,w,d,roof_z,rise):
        rz=roof_z+rise+.18
        ring(p,"玉璧正脊","jade",0,0,rz+.65,.69,.145)
        ring(p,"金边玉璧","pick",0,-.09,rz+.65,.69,.043)
        for s in (-1,1):
            # Cloud wings have a curled round eye and rise to a thin tip.
            ring(p,"如意卷云","jade",s*1.14,0,rz+.28,.26,.12)
            ring(p,"如意金边","pick",s*1.14,-.075,rz+.28,.25,.045)
            q=[(s*.78,0,rz+.07),(s*1.2,0,rz+.12),(s*1.67,0,rz+.26),(s*2.01,0,rz+.43),(s*2.20,0,rz+.68)]
            p.tubes("脊上祥云","jade",q,[.18,.26,.19,.12,.024],8)
            p.tubes("缠枝脊线","pick",[(x,y-.06,h+.1) for x,y,h in q],[.057,.064,.045,.023,.012],6)
    
    def window(p, side, mid, line, w, base, h, bright=False):
        # Outer face is pointed towards the court; lattice geometry can be edited separately.
        if w<.35:return
        def plate(part,mat,a,b,dx,dy,thick,off=0):
            if side in ("S","N"):
                p.box(part,mat,(a,line+off*(1 if side=="N" else -1),b),(dx,thick,dy))
            else:
                p.box(part,mat,(line+off*(1 if side=="E" else -1),a,b),(thick,dx,dy))
        plate("窗下槛墙","plaster",mid,base*.5,w,base,.18)
        plate("上槛透光窗","paper" if bright else "shadow",mid,base+h/2,w,h,.12)
        plate("窗格腰线","timber",mid,base,w+.07,.11,.23,.025)
        plate("窗格腰线","red",mid,base+h,w+.07,.11,.23,.025)
        count=max(2,math.ceil(w/.43))
        for i in range(count+1):
            xx=mid-w/2+w*i/count
            plate("格扇棂条","wood",xx,base+h/2,.046 if i not in (0,count) else .099,h,.12,.095)
        for frac in (.19,.30,.71,.83):
            plate("格扇棂条","wood",mid,base+h*frac,w,.042,.12,.095)
        for s in (-1,1):
            plate("窗格边梃","red",mid+s*w/2,base+h/2,.126,h+.09,.19,.059)
    
    def furniture(p, data,w,d):
        def coords(v):return v[0]-w/2,d/2-v[1]
        def desk(rect, ht, is_clerk=False):
            x0,y0,x1,y1=rect
            x,y=coords(((x0+x1)/2,(y0+y1)/2)); a=x1-x0;b=y1-y0
            p.box("榉木案面","wood",(x,y,ht),(a,b,.078))
            p.box("牙条","timber",(x,y,ht-.119),(a-.09,b-.09,.14))
            for i in (-1,1):
                for j in (-1,1):
                    p.box("案足","timber",(x+i*(a/2-.092),y+j*(b/2-.082),ht*.45),(.092,.092,ht*.90))
            if is_clerk:
                p.box("记录簿","paper",(x+.12,y,ht+.052),(.39,.47,.023))
                p.box("砚台","tile_d",(x-.19,y+.45,ht+.057),(.15,.20,.039))
        for seat in data["seats"]:
            x,y=coords(seat["center"])
            wseat=.73;dseat=.72
            p.box("九席 · 椅盘","wood",(x,y,.445),(wseat,dseat,.092))
            p.box("九席 · 锦垫","altar",(x,y,.510),(wseat-.084,dseat-.068,.075))
            for i in (-1,1):
                for j in (-1,1):
                    p.box("九席 · 椅足","timber",(x+i*.281,y+j*.265,.214),(.081,.081,.428))
            fx,fy={"南":(0,-1),"西":(-1,0),"东":(1,0)}[seat["facing"]]
            for a in (-1,1):
                xx=x-.30*fx+a*.271*fy; yy=y-.30*fy-a*.271*fx
                p.post("九席 · 椅背","wood",xx,yy,.46,.50,.037,n=8)
            x=x-.30*fx;y=y-.30*fy
            p.box("九席 · 搭脑","wood",(x,y,.94),(.66 if fy else .085,.66 if fx else .085,.095))
        for dd in data["desks"]:desk(dd["rect"],.69)
        desk(data["standingClerk"]["rect"],.99,True)
        # Low timber screen north of the head seat, mounted to the rear wall.
        y=d/2-.15
        for i in range(-2,3):
            px=i*.76
            p.box("议堂座屏","red",(px,y,1.48),(.76,.10,2.78))
            p.box("议堂座屏嵌心","teal",(px,y-.065,1.51),(.66,.06,2.48))
        for r in (.64,.73):
            ring(p,"座屏玉纹","pick",0,y-.104,1.84,r,.024)

    def architecture(name, rect, elevation, kind, data=None):
        x0,y0,x1,y1=rect
        x=(.5*(x0+x1)-2048)*.05; y=(1536-.5*(y0+y1))*.05
        origin=(x,y,elevation)
        coll=bpy.data.collections.new(name+"｜单体")
        building_root.children.link(coll)
        p=Parts(coll,origin)
        w=(x1-x0)*.05;d=(y1-y0)*.05
        council=kind=="council"; hall=kind=="hall"; gallery=kind=="gallery"; cave=kind=="cave"
        if not council:
            # The less detailed footprint in world.json describes the extents of the eaves.
            totalw,totald=w,d
            w=max(w-1.0,2.3);d=max(d-1.12,2.15)
        else:
            totalw=w+2.05;totald=d+2.10
        W,D=totalw/2,totald/2
        a,b=w/2,d/2
        h=4.10 if council else 3.75 if hall else 2.93 if gallery else 2.60 if cave else 2.35
        roofz=h+.66 if council or hall else h+.38 if gallery else h+.30
        rise=(D*.53 if council else D*.58 if hall else D*.50 if gallery else D*.52)
        lift=.88 if council else .74 if hall else .53 if gallery else .40
        # For council the finish floor is one continuous flat slab crossing both portals.
        p.box("室内承重地坪","floor",(0,0,-.044),(w+.31,d+.31,.115))
        p.box("前廊压沿石","cut",(0,-b-.20,-.05),(w+.21,.45,.10))
        if council:
            p.box("东廊压沿石","cut",(a+.16,0,-.05),(.39,d+.24,.10))
        if council:
            # Source posts, dense northern/southern arcades, exact side door recess.
            for xlo,ylo,xhi,yhi in data["posts"]:
                px=(xlo+xhi)/2-a;py=b-(ylo+yhi)/2
                pillar(p,px,py,h,.16)
            south_gap=2.40
            east_gap=1.60
            pxlog=[v-a for v in (.38,3.14,7.06,10.44,14.36,17.12)]
            for line,side in ((-b,"S"),(b,"N")):
                for i in range(len(pxlog)-1):
                    lo,hi=pxlog[i],pxlog[i+1]
                    if side=="S" and lo<0<hi:
                        for s in (-1,1):
                            length=abs(lo)-south_gap/2
                            p.box("正门外门垛","red",(s*(south_gap/2+length/2),line,1.55),(length,.19,3.1))
                    else:
                        window(p,side,(lo+hi)/2,line,hi-lo-.23,.62,h-1.05,True)
            for s in (-1,1):
                side="E" if s==1 else "W"
                if s==1:
                    for k in (-1,1):
                        inner=east_gap/2+.064
                        length=b-inner
                        window(p,side,k*(inner+length/2),a,length,.62,h-1.05)
                    # Door jambs remain outside the measured 1.60m clearance.
                    for k in (-1,1):
                        p.box("东门框","red",(a,k*(east_gap/2+.065),1.62),(.21,.13,3.24))
                    p.box("东门枋","red",(a,0,3.28),(.25,east_gap+.32,.18))
                else:
                    for k in (-1,1):
                        window(p,side,k*b/2,-a,b-.11,.62,h-1.05)
            for s in (-1,1):p.box("南门抱框","red",(s*(south_gap/2+.06),-b,1.66),(.12,.26,3.32))
            p.box("南门门簪枋","red",(0,-b,3.29),(south_gap+.28,.25,.19))
            furniture(p,data,w,d)
            plaque(p,"问衡堂",0,-b-.21,3.82,2.5,.69)
            for sx in (-1,1):hang_lantern(p,sx*3.1,-b-.40,3.84,.96)
        elif cave:
            # A small timber portal and stone cheeks frame the dark meditation niche.
            p.box("洞室后壁","cave",(0,b-.14,1.30),(w,.31,2.6))
            for s in (-1,1):
                p.box("静室石壁","stone",(s*(a-.13),0,1.25),(.32,d,2.5))
                window(p,"S",s*a*.69,-b,a*.52,.55,1.36,False)
            p.box("堂内龛台","stone",(0,b-.52,.36),(w*.61,.57,.72))
            for s in (-1,1):pillar(p,s*(a-.17),-b+.11,h,.12)
            hang_lantern(p,0,-b+.14,h+.02,.70)
        elif gallery:
            for sx in (-1,-.33,.33,1):
                for sy in (-1,1):pillar(p,sx*(a-.11),sy*(b-.11),h,.117)
            p.box("廊后屏墙","plaster",(0,b,1.10),(w,.17,2.20))
            for sx in (-.69,-.23,.23,.69):
                p.box("廊席长案","wood",(sx*a,0,.70),(w*.17,.68,.09))
                for i in (-1,1):
                    p.box("廊席案脚","timber",(sx*a+i*w*.057,0,.34),(.10,.48,.68))
                    p.box("坐凳","wood",(sx*a,i*.60,.38),(w*.17,.23,.10))
                hang_lantern(p,sx*a,-b+.05,h+.02,.74)
        else:
            isbig=hall
            xs=([-1,-.65,-.29,.29,.65,1] if isbig else [-1,1])
            rr=.180 if isbig else .105
            for sx in xs:
                for sy in (-1,1):pillar(p,sx*(a-.16),sy*(b-.13),h,rr)
            p.box("背墙","plaster",(0,b, h*.46),(w,.17,h*.92))
            for s in (-1,1):
                window(p,"E" if s==1 else "W",0,s*a,d-.18,.54,h-.93)
            gap=2.45 if isbig else 1.02
            for s in (-1,1):
                length=a-gap/2
                count=2 if isbig else 1
                for i in range(count):
                    xx=gap/2+(i+.5)*length/count
                    window(p,"S",s*xx,-b,length/count-.044,.53,h-.95,True)
                p.box("门扇靠墙","red",(s*(gap/2+.103),-b+.12,1.10),(.17,.20,2.20))
            if isbig:
                plaque(p,"共膳堂",0,-b-.18,h-.30,2.15,.58)
                for sx in (-.73,-.29,.29,.73):hang_lantern(p,sx*a,-b-.08,h+.03,.85)
                for sx in (-.64,.64):
                    for sy in (-.60,.18,.70):
                        p.box("膳案","wood",(sx*a,sy*b,.71),(w*.19,.82,.10))
                        for k in (-1,1):
                            p.box("膳案木足","timber",(sx*a+k*w*.058,sy*b,.33),(.12,.66,.66))
            else:
                hang_lantern(p,gap/2+.30,-b-.04,h+.07,.53)
        for sy in (-1,1):
            p.box("额枋","timber",(0,sy*(b-.11),h+.125),(w+.55,.25,.27))
            p.box("阑额彩枋","patina",(0,sy*(b-.11),h+.289),(w+.61,.285,.088))
            p.box("额枋勒线","pick",(0,sy*(b+.025),h+.211),(w+.4,.034,.035))
        for sx in (-1,1):
            p.box("侧面串枋","timber",(sx*(a-.11),0,h+.12),(.22,d+.37,.25))
        shell(p,"庑顶" if gallery else "歇山顶",W,D,roofz,rise,lift,"hall" if council or hall else "home")
        if council:
            remap={"clay":"celadon","cap":"celadon_cap","ridge":"bronze"}
            for key in list(p.by_name):
                part,mat0,smooth=key
                if part.startswith("歇山顶") and mat0 in remap:
                    p.by_name[(part,remap[mat0],smooth)]=p.by_name.pop(key)
            seal(p,W,D,roofz,rise)
        p.finish()
    def gate():
        ox=(1950-2048)*.05;oy=(1536-2840)*.05
        coll=bpy.data.collections.new("玉磬山门｜钟磬横梁与双灯亭")
        building_root.children.link(coll)
        p=Parts(coll,(ox,oy,0.))
        # Span between the two jade blades. The opening stays over six metres wide.
        p.tubes("山门系磬铜梁","bronze",[(-4.85,0,6.24),(-3.52,0,6.08),(-1.55,0,5.99),(0,0,5.97),(1.55,0,5.99),(3.52,0,6.08),(4.85,0,6.24)],[.19,.155,.128,.127,.128,.155,.19],10)
        p.tubes("下弦编绳","cord",[(-3.75,-.035,6.01),(-2.50,-.035,5.86),(0,-.035,5.76),(2.50,-.035,5.86),(3.75,-.035,6.01)],.036,6)
        for s in (-1,1):
            p.tubes("缠枝抱箍","pick",[(s*4.16,0,6.15),(s*4.35,0,6.18)],[.239,.256],10)
            px=s*1.94
            ring(p,"山门悬扣","bronze",px,0,6.17,.24,.061)
            p.tubes("悬磬金绳","cord",[(px-.13,0,6.03),(px-.19,0,5.49)],.035,6)
            p.tubes("悬磬金绳","cord",[(px+.13,0,6.03),(px+.18,0,5.51)],.035,6)
            # Pentagonal cut jade. The lower facet is tilted as on a small stone chime.
            profile=[(-.34,5.49),(-.12,5.69),(.32,5.46),(.24,5.16),(-.10,4.92),(-.27,5.20)]
            v=[(px+s*xx,dy,zz) for dy in (-.08,.08) for xx,zz in profile]
            n=len(profile)
            p.mesh("双悬玉磬","jade",v,[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)])
            p.tubes("玉磬金线","pick",[(px+s*dx,-.091,zz+.065) for dx,zz in profile[2:6]],.028,6)
        p.finish()
        for s in (-1,1):
            coll=bpy.data.collections.new("山门"+("西" if s<0 else "东")+"引灯｜单体")
            building_root.children.link(coll)
            p=Parts(coll,(ox+s*6.72,oy-2.30,0.))
            p.box("引灯基盘","stone",(0,0,.14),(1.50,1.43,.28))
            p.box("引灯须弥座","cut",(0,0,.36),(1.28,1.23,.18))
            p.box("束腰","stone",(0,0,.65),(.93,.94,.42))
            p.box("灯座托板","cut",(0,0,.94),(1.28,1.20,.18))
            for i in (-1,1):
                for j in (-1,1):p.post("灯亭角柱","timber",i*.45,j*.42,1.0,.99,.054,n=8)
            p.box("灯亭透光绢罩","lamp",(0,0,1.48),(.76,.71,.84))
            p.box("灯亭下槛","red",(0,0,1.09),(.94,.91,.10))
            p.box("灯亭上槛","red",(0,0,1.90),(1.04,.99,.10))
            for sx in (-1,1):
                for sy in (-1,1):
                    p.box("灯亭花格","wood",(sx*.20,sy*.373,1.47),(.025,.035,.78))
            shell(p,"攒尖灯顶",.81,.69,2.0,.46,.12,"home")
            p.post("灯顶葫芦","bronze",0,0,2.53,.18,.12,.038,8)
            p.finish()
    
    def source_data(filename):
        candidates=[]
        # build.py may run from repository root, beside the baseline or a scratch checkout.
        hint=globals().get("__file__")
        if hint:
            for parent in list(Path(hint).resolve().parents)[:4]:
                candidates.extend([parent/"navigation"/filename,parent/"inputs/navigation"/filename])
        candidates.extend([Path("inputs/navigation")/filename,Path("../navigation")/filename,
            Path("art-source/tingqing-cliff-v1/navigation")/filename,Path("navigation")/filename])
        for c in candidates:
            if c.is_file():return json.loads(c.read_text(encoding="utf-8"))
        raise FileNotFoundError(filename)
    if world is None:world=source_data("world.json")
    if interior is None:interior=source_data("council-interior.json")
    gate()
    for spec in world["buildings"]:
        bid=spec["id"]
        if bid=="council-hall":kind,elev="council",15
        elif bid=="hall-roof":kind,elev="hall",8
        elif bid=="loggia-roof":kind,elev="gallery",8
        elif bid.startswith("bamboo-"):kind,elev="residence",8
        elif bid in ("elder-w","elder-e","master"):kind,elev="cave",24
        else:continue
        architecture(spec["name"],spec["rect"],elev,kind,interior)
    if font and font.users==0: bpy.data.fonts.remove(font)

build_tingqing_architecture()
