"""A south-cliff visitor for the orthographic walk preview. Blender 4.3+.

root = build(scene)
pose(root, frame, phase_in_radians, activity=1, keyframe=True)
Animate the root independently in XY, Z and yaw. Local forward is +Y; the local
origin is the ground under the midpoint of the standing feet. No runtime handler.
"""
import bpy
import math
from mathutils import Vector

STRIDE_LENGTH=1.04
HIP=.885
THIGH=.419
SHIN=.395
ANKLE=.075
NAMES={"pelvis":"胯身","torso":"肩背","head":"头颈"}
_CACHE={}


def _linear(value):
    c=int(value,16)/255.
    return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4


def _mat(label,hexcode,rough=.78,metal=0.):
    name="山中行客｜"+label
    m=bpy.data.materials.get(name)
    if m:return m
    m=bpy.data.materials.new(name)
    rgb=tuple(_linear(hexcode[i:i+2]) for i in (0,2,4))
    m.diffuse_color=(*rgb,1);m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs['Base Color'].default_value=(*rgb,1)
    bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m


def build(scene):
    """Build a single, self-contained visitor and return the world-space root."""
    col=bpy.data.collections.new('行客｜可步行人物')
    scene.collection.children.link(col)
    mats={k:_mat(label,c,r,m) for k,(label,c,r,m) in {
        'cloth':('暖月白交领','e9e2c7',.92,0),'silk':('浅米绫','f7edd0',.78,0),
        'cloth2':('月白阴褶','cad4c4',.90,0),'edge':('青松滚边','39666b',.86,0),
        'blue':('孔雀青披肩','237389',.78,0),'lightblue':('湖青亮边','57acb0',.78,0),
        'darkblue':('靛色绶带','294c65',.85,0),'trim':('淡金压线','cfac68',.62,.17),
        'belt':('深青革带','344749',.73,0),'boot':('墨青布鞋','303c3f',.91,0),
        'sole':('鞋底','484b44',.89,0),'leggings':('束腿青布','77918d',.92,0),
        'skin':('暖肤','d9ad88',.67,0),'lip':('唇与眉影','9c6657',.76,0),
        'hair':('墨发','292e31',.56,0),'hairlight':('发丝暖光','45433f',.57,0),
        'iris':('眉眼','3b3533',.67,0),'jade':('青玉结','89bb9f',.42,.06),
    }.items()}
    root=bpy.data.objects.new('行客｜脚底运动根（本地 +Y 朝前）',None)
    col.objects.link(root);root.empty_display_type='PLAIN_AXES';root.empty_display_size=.08
    root['game_actor_root']=True;root['forward_axis']='+Y';root['stride_metres']=STRIDE_LENGTH
    rig={};rest={'root':Vector((0,0,0))};roles={'root':root}
    def node(key,parent,point,label=None,anchor=None):
        p=Vector(point);o=bpy.data.objects.new((label or NAMES.get(key,key))+"｜行客",None)
        col.objects.link(o);o.parent=roles[parent];o.location=p-rest[parent]
        o.empty_display_type='PLAIN_AXES';o.empty_display_size=.022 if anchor else .038
        o['actor_role']=key;o['actor_rest']=tuple(o.location)
        if anchor:o['actor_anchor']=anchor
        rig[key]=o;roles[key]=o;rest[key]=p
        return o

    node('pelvis','root',(0,0,HIP))
    node('torso','pelvis',(0,0,.995))
    node('head','torso',(0,0,1.463))
    for side,sg in [('L',-1),('R',1)]:
        node('thigh.'+side,'pelvis',(sg*.085,0,HIP),'大腿 '+side)
        node('shin.'+side,'thigh.'+side,(sg*.085,0,HIP-THIGH),'小腿 '+side)
        node('ankle.'+side,'shin.'+side,(sg*.085,0,HIP-THIGH-SHIN),'鞋 '+side)
        node('arm.'+side,'torso',(sg*.181,-.002,1.406),'肩臂 '+side)
        node('fore.'+side,'arm.'+side,(sg*.223,-.013,1.163),'肘 '+side)
        for region,yy in [('front',.02),('back',-.025)]:
            node('skirt.'+region+'.'+side,'pelvis',(sg*.063,yy,.994),'袍摆 '+region+side)
        node('sash.'+side,'pelvis',(sg*.058,-.095,.984),'绶带 '+side)
    node('a_head','head',(0,.047,1.600),'眉眼挂点','head')
    node('a_chest','torso',(0,.063,1.285),'胸口挂点','chest')
    node('a_crown','head',(0,-.024,1.757),'髻顶挂点','crown')
    for side,sg in [('L',-1),('R',1)]:
        node('a_shoulder.'+side,'arm.'+side,(sg*.188,0,1.403),'肩挂点 '+side,'shoulder.'+side)
        node('a_sole.'+side,'ankle.'+side,(sg*.085,.030,HIP-THIGH-SHIN-ANKLE),'鞋底挂点 '+side,'sole.'+side)

    def mesh(label,part,verts,faces,mat, smooth=True):
        pivot=rest[part]
        data=bpy.data.meshes.new('行客｜'+label)
        data.from_pydata([tuple(Vector(v)-pivot) for v in verts],[],faces)
        data.update()
        data.materials.append(mats[mat])
        if smooth:
            data.polygons.foreach_set('use_smooth',[True]*len(data.polygons))
        obj=bpy.data.objects.new('行客｜'+label,data);col.objects.link(obj);obj.parent=roles[part]
        obj['game_actor']=True;obj['actor_attachment']=part
        return obj

    def loft(label,part,rings,mat,smooth=True,cap=True):
        n=len(rings[0]);f=[]
        if cap:f.append(tuple(range(n-1,-1,-1)))
        for j in range(len(rings)-1):
            a=j*n;b=a+n
            f.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
        if cap:f.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
        return mesh(label,part,[v for r in rings for v in r],f,mat,smooth)
    def form(label,part,profiles,mat,n=20,pleat=0):
        rings=[]
        for z,x,y,rx,ry in profiles:
            ring=[]
            for j in range(n):
                a=math.tau*j/n
                rip=1+pleat*math.cos(8*a+.3)*max(0,min(1,(1.4-z)))
                ring.append((x+rx*rip*math.cos(a),y+ry*rip*math.sin(a),z))
            rings.append(ring)
        return loft(label,part,rings,mat)
    def ell(label,part,center,radii,mat,n=16,m=9):
        x,y,z=center;rx,ry,rz=radii;rings=[]
        for j in range(m+1):
            p=-math.pi*.5+.025+(.999*math.pi-.049)*j/m
            rings.append([(x+rx*math.cos(p)*math.cos(a*math.tau/n),
                y+ry*math.cos(p)*math.sin(a*math.tau/n),z+rz*math.sin(p)) for a in range(n)])
        return loft(label,part,rings,mat)
    def pipe(label,part,points,radii,mat,n=8):
        pts=list(map(Vector,points));rings=[]
        for j,p in enumerate(pts):
            d=(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
            right=d.cross(Vector((0,1,0)) if abs(d.y)<.8 else Vector((1,0,0))).normalized()
            up=d.cross(right).normalized()
            r=radii[j] if isinstance(radii,(tuple,list)) else radii
            rings.append([p+(math.cos(i*math.tau/n)*right+math.sin(i*math.tau/n)*up)*r for i in range(n)])
        return loft(label,part,rings,mat)
    def strip(label,part,outer,inner,mat,width=(0,.001,0)):
        # Cloth bands have real breadth and a small visible selvedge.
        d=Vector(width);v=[]; f=[]
        for a,b in zip(outer,inner):
            a,b=Vector(a),Vector(b)
            v.extend([tuple(a),tuple(b),tuple(b-d),tuple(a-d)])
        f.append((3,2,1,0))
        for j in range(len(outer)-1):
            for i in range(4):
                f.append((4*j+i,4*j+(i+1)%4,4*j+(i+1)%4+4,4*j+i+4))
        f.append(tuple(range(len(v)-4,len(v))))
        return mesh(label,part,v,f,mat)

    # Cloth boots, wrap leggings, trousers: independent feet stay readable
    # below the four split skirt panels, especially when seen from behind.
    for side,k in [('L',-1),('R',1)]:
        x=k*.085;leg='thigh.'+side;shin='shin.'+side;foot='ankle.'+side
        zfoot=HIP-THIGH-SHIN-ANKLE
        form('裤筒上段 '+side,leg,[(.445,x,0,.057,.063),(.56,x,0,.071,.081),
             (.73,x,0,.080,.084),(.86,x,0,.072,.075),(.905,x,0,.056,.060)],'edge',20,.035)
        form('束腿 '+side,shin,[(.070,x,-.004,.040,.045),(.157,x,-.012,.043,.052),
             (.30,x,-.012,.059,.065),(.405,x,-.004,.060,.057),(.47,x,.001,.05,.05)],'leggings')
        for j in range(3):
            z=.22+j*.047
            line=[(x+( .050+j*.003)*math.cos(a*math.tau/18),
                   -.01+(.058+j*.002)*math.sin(a*math.tau/18),z+.027*a/18) for a in range(19)]
            pipe('绑腿布缠 '+side+str(j),shin,line,.004,'edge',6)
        form('布靴底 '+side,foot,[(zfoot,x,.033,.048,.119),(zfoot+.005,x,.034,.056,.131),
             (zfoot+.023,x,.034,.056,.132),(zfoot+.028,x,.034,.054,.13)],'sole')
        form('皂靴 '+side,foot,[(zfoot+.024,x,.032,.054,.13),(zfoot+.045,x,.034,.054,.127),
             (zfoot+.064,x,.025,.052,.110),(zfoot+.093,x,-.006,.044,.071),
             (zfoot+.149,x,-.012,.041,.052),(zfoot+.159,x,-.012,.043,.052)],'boot')
        form('靴筒口 '+side,foot,[(zfoot+.143,x,-.012,.043,.053),
             (zfoot+.157,x,-.012,.045,.055),(zfoot+.164,x,-.012,.043,.053)],'darkblue')

    # Inner long robe and four separate pleated panels with front and rear vents.
    form('里襟腰胯','pelvis',[(.77,0,.001,.147,.103),(.84,0,0,.153,.109),
         (.96,0,0,.124,.091),(1.015,0,0,.113,.081)],'cloth2',32,.025)
    for side,k in [('L',-1),('R',1)]:
        for front in (True,False):
            part='skirt.'+('front' if front else 'back')+'.'+side
            radii=[(.406,.223,.167),(.440,.222,.163),(.63,.192,.141),
                   (.80,.16,.117),(.91,.146,.105),(1.005,.125,.090)]
            loops=[]
            for z,rx,ry in radii:
                loop=[]
                for j in range(16):
                    a=.028+(math.pi/2-.09)*j/15
                    r=(1+.04*math.cos(a*15+(.4 if front else -.4))*((1.005-z)/.60))
                    zz=z+.028*j/15*max(0,(.95-z)/.55)+.030*(1-j/15)*(z<.5)
                    loop.append((k*rx*math.cos(a)*r,(1 if front else -1)*ry*math.sin(a)*r,zz))
                loops.append(loop+[(x*.983,y*.977,zz+.002) for x,y,zz in reversed(loop)])
            loft('开衩绫袍 '+part,part,loops,'cloth' if front else 'blue')
            # Broad blue side gores retain the silhouette against pale courtyard stone.
            # Angle them into the ivory front, as a traditional overlapping outer robe.
            if front:
                side_rows=[]
                for j,loop in enumerate(loops):
                    width=(8 if j<3 else 7)
                    row=[(x*1.019,y*1.021,z+.0007) for x,y,z in loop[:width]]
                    while len(row)<8:row.append(tuple((a+b)*.5 for a,b in zip(row[-1],loop[width])))
                    side_rows.append(row+[(x*.992,y*.992,z) for x,y,z in reversed(row)])
                loft('孔雀青裙侧幅 '+side,part,side_rows,'blue')
            hem=loops[0][:16]
            strip('袍底素缏 '+part,part,[(x*1.004,y*1.004,z+.020) for x,y,z in hem],
                  [(x*1.004,y*1.004,z+.007) for x,y,z in hem],'silk',(0,0,.0018))
    form('交领外衫','torso',[(.974,0,.003,.125,.088),(1.045,0,.003,.134,.090),
         (1.19,0,.005,.158,.099),(1.33,0,.001,.179,.107),
         (1.397,0,-.004,.187,.098),(1.428,0,-.001,.139,.075),(1.462,0,0,.062,.052)],'cloth',28)
    for side,k in [('L',-1),('R',1)]:
        # The lower right lapel disappears under the diagonally crossing outer lapel.
        ps=[(k*.056,.017,1.465),(k*.077,.067,1.426),(k*.062,.090,1.388),
            (k*.023,.106,1.329),(-k*.026,.106,1.270)]
        if k==1:ps.extend([(-k*.077,.096,1.205),(-k*.116,.066,1.139)])
        strip('青滚交领 '+side,'torso',[(x+.015,y+.002,z+.008) for x,y,z in ps],
             [(x-.015,y+.002,z-.008) for x,y,z in ps],'darkblue')
        pipe('领口压线 '+side,'torso',[(x+.015,y+.004,z+.008) for x,y,z in ps],.0028,'trim',6)

    # Asymmetric short mantle. A distinct back silhouette and blue shoulder line
    # survive the smaller number of pixels used for the actual walk view.
    cape=[]
    for f in (0,.15,.48,.86,1.):
        row=[]
        for j in range(29):
            a=-math.pi-.48+(math.pi+1.06)*j/28
            spread=math.sin(f*math.pi*.5)
            rx=.066+(.243-.066)*spread;ry=.058+(.161-.058)*spread
            edge=1.223+.101*math.cos(a)**2+.030*math.cos(a)
            row.append((rx*math.cos(a),-.006+ry*math.sin(a),1.46*(1-f)+edge*f))
        cape.append(row+[(x*.977,y*.975,z-.001) for x,y,z in reversed(row)])
    loft('雨青短云肩','torso',cape,'blue')
    edge=cape[-1][:29]
    strip('披肩湖青滚边','torso',[(x*1.003,y*1.004,z+.004) for x,y,z in edge],
         [(x*1.002,y*1.002,z-.014) for x,y,z in edge],'lightblue',(0,0,.001))
    # Back shoulder strap, set apart from the outer cape with an ivory edge.
    strap=[(.140,-.074,1.352),(.105,-.098,1.296),(.059,-.105,1.235),
          (.014,-.104,1.175),(-.042,-.097,1.105),(-.101,-.070,1.012)]
    strip('背负青绶','torso',[(x-.016,y-.003,z-.012) for x,y,z in strap],
         [(x+.016,y-.003,z+.012) for x,y,z in strap],'blue',(0,-.002,0))
    pipe('背绶绣边','torso',[(x+.016,y-.005,z+.012) for x,y,z in strap],.0032,'trim',6)
    form('束腰革带','pelvis',[(.976,0,0,.133,.095),(.985,0,0,.139,.100),
         (1.031,0,0,.138,.099),(1.039,0,0,.132,.095)],'belt',28)
    form('腰带金线','pelvis',[(1.019,0,0,.138,.100),(1.024,0,0,.139,.101)],'trim',28)
    ell('带扣','pelvis',(0,.103,1.006),(.041,.014,.026),'trim')
    ell('带扣嵌玉','pelvis',(0,.118,1.007),(.025,.006,.015),'jade')
    for side,k in [('L',-1),('R',1)]:
        part='sash.'+side
        ps=[(k*.044,-.096,.990),(k*.047,-.111,.924),(k*.054,-.127,.808),
            (k*.067,-.133,.704),(k*.088,-.150,.60+(k+1)*.042)]
        edge1=[(x-.022,y-.002,z-.004) for x,y,z in ps]
        edge2=[(x+.022,y-.002,z+.007) for x,y,z in ps]
        strip('背绶带尾 '+side,part,edge1,edge2,'blue' if k==1 else 'darkblue',(0,-.003,0))
        pipe('带尾金叶 '+side,part,[edge1[-1],edge2[-1]],.0038,'trim',6)

    for side,k in [('L',-1),('R',1)]:
        arm='arm.'+side;fore='fore.'+side
        form('上袖 '+side,arm,[(1.136,k*.223,-.014,.060,.065),(1.17,k*.223,-.014,.069,.070),
             (1.27,k*.213,-.009,.071,.081),(1.356,k*.198,-.008,.073,.083),
             (1.407,k*.181,-.003,.064,.072),(1.429,k*.167,-.003,.042,.046)],'cloth',22,.04)
        form('垂袖 '+side,fore,[(.911,k*.241,.011,.071,.080),(.924,k*.241,.009,.076,.086),
             (1.02,k*.236,-.008,.070,.080),(1.115,k*.226,-.014,.068,.070),
             (1.176,k*.223,-.014,.059,.064)],'silk',22,.045)
        form('袖口宽缘 '+side,fore,[(.909,k*.241,.011,.077,.088),(.913,k*.241,.010,.080,.091),
             (.943,k*.241,.004,.080,.090)],'blue')
        form('袖口细绦 '+side,fore,[(.937,k*.241,.004,.081,.092),(.945,k*.241,.004,.080,.091)],'trim')
        form('手 '+side,fore,[(.834,k*.238,.025,.021,.029),(.849,k*.241,.026,.026,.030),
             (.886,k*.243,.021,.030,.032),(.914,k*.242,.014,.025,.026),
             (.938,k*.241,.009,.023,.024)],'skin',16)
        ell('拇指 '+side,fore,(k*.220,.044,.879),(.011,.013,.023),'skin',12,7)

    # A narrow jaw, quiet facial planes and a dark compact topknot keep adult
    # proportions. Face detail remains available when the orthographic view zooms in.
    form('颈','head',[(1.418,0,0,.047,.043),(1.46,0,.001,.048,.046),
         (1.498,0,.005,.050,.048),(1.53,0,.006,.049,.052)],'skin')
    form('面容','head',[(1.484,0,.022,.031,.042),(1.502,0,.015,.051,.059),
         (1.534,0,.011,.073,.078),(1.573,0,.004,.083,.087),
         (1.621,0,-.002,.081,.083),(1.653,0,-.008,.070,.074),
         (1.679,0,-.012,.047,.047),(1.689,0,-.014,.03,.039)],'skin',28)
    for side,k in [('L',-1),('R',1)]:
        ell('耳 '+side,'head',(k*.081,-.002,1.570),(.011,.019,.028),'skin',14,8)
        pipe('眼线 '+side,'head',[(k*.022,.090,1.587),(k*.034,.086,1.589),
             (k*.045,.081,1.589),(k*.053,.074,1.588)],[.0013,.0030,.0026,.001],'iris',7)
        pipe('眉 '+side,'head',[(k*.019,.091,1.601),(k*.032,.088,1.605),
             (k*.045,.082,1.606),(k*.057,.073,1.602)],[.0015,.0037,.0031,.0013],'iris',7)
    pipe('鼻梁','head',[(0,.089,1.592),(0,.097,1.565),(0,.104,1.552),(0,.094,1.548)],
        [.0035,.0055,.0082,.0038],'skin',9)
    pipe('唇','head',[(-.018,.082,1.530),(0,.089,1.528),(.018,.082,1.530)],
         [.0009,.0023,.0009],'lip',7)
    hair=[]
    for f,rad in ((0,1),(.20,1.035),(.50,.96),(.76,.74),(.94,.41),(1,.18)):
        ring=[]
        for j in range(36):
            a=math.tau*j/36;fr=max(0,math.sin(a))
            line=1.530+.095*fr+.027*(abs(math.cos(a))**3)
            ring.append((.092*rad*math.cos(a),-.004+.101*rad*math.sin(a),
                         line*(1-f)+1.698*f))
        hair.append(ring)
    loft('束发','head',hair,'hair')
    for k in (-1,1):
        for i in range(3):
            pipe('拢发纹 '+str(k)+'·'+str(i),'head',[
                (k*(.072+.003*i),.042-.014*i,1.602-.01*i),
                (k*(.078+.002*i),.016-.012*i,1.637),
                (k*(.061+.001*i),-.012-.012*i,1.671),
                (k*.026,-.029-.003*i,1.694)],[.0015,.0024,.0024,.001],'hairlight',6)
    form('束髻玉圈','head',[(1.674,0,-.027,.037,.035),(1.684,0,-.028,.046,.043),
         (1.699,0,-.030,.047,.045),(1.703,0,-.030,.041,.038)],'jade',20)
    form('高髻','head',[(1.693,0,-.029,.036,.033),(1.704,0,-.031,.045,.041),
         (1.725,0,-.033,.050,.043),(1.744,0,-.028,.039,.034),
         (1.756,0,-.021,.017,.019)],'hair',22)
    pipe('斜玉簪','head',[(-.070,-.031,1.711),(-.04,-.026,1.719),
         (.048,-.022,1.736),(.074,-.023,1.741)],[.002,.0035,.004,.0065],'trim',9)
    ell('玉簪首','head',(.078,-.023,1.742),(.008,.007,.007),'jade',12,7)

    _CACHE[root.as_pointer()]=rig
    pose(root,0.,0.,0.,False)
    return root


def _walk_foot(u,activity):
    stance=.54;amplitude=STRIDE_LENGTH*stance*.5
    if u<stance:
        p=u/stance
        return (amplitude*(1-2*p)*activity,0.,0.)
    p=(u-stance)/(1-stance)
    # A cubic swing connects start and end with the same backward ground speed.
    smooth=p*p*(3-2*p)
    y=-amplitude+2*amplitude*smooth-STRIDE_LENGTH*(1-stance)*p*(1-p)*(1-2*p)
    return y*activity,.094*math.sin(math.pi*p)**1.6*activity, .12*math.sin(2*math.pi*p)*math.sin(math.pi*p)*activity


def floor_sampler(walk_bvh):
    """Return fast terrain Z queries against the route's precomputed walk-surface tree."""
    def query(x,y,reference_z):
        origin=reference_z+.44
        for _ in range(12):
            hit,normal,_,_=walk_bvh.ray_cast((x,y,origin),(0,0,-1),1.42)
            if hit is None:break
            if normal.z>.40:return hit.z
            origin=hit.z-.0003
        raise ValueError(f'No walk surface beneath actor foot at ({x:.3f}, {y:.3f}, {reference_z:.3f})')
    return query


def pose(root,frame,phase,activity=1.,keyframe=True,floor_sampler=None):
    """Pose limbs in place at an absolute gait phase. No scene/frame mutation.

    phase = path_distance / STRIDE_LENGTH * 2*pi for planted contact. activity
    blends smoothly between still standing (0) and a full walking gait (1).
    """
    rig=_CACHE.get(root.as_pointer())
    if not rig:
        rig={o['actor_role']:o for o in root.children_recursive if 'actor_role' in o}
        _CACHE[root.as_pointer()]=rig
    a=max(0.,min(1.,float(activity)));u=(phase/math.tau)%1.
    def rotation(k,xyz):
        o=rig[k];o.rotation_euler=xyz
        if keyframe:o.keyframe_insert(data_path='rotation_euler',frame=frame,group='步态')
    pelvis=rig['pelvis'];sway=.012*math.sin(phase)*a
    bob=(-.048+.014*(1-math.cos(2*phase))*.5)*a
    yaw=root.rotation_euler.z; co,si=math.cos(yaw),math.sin(yaw)
    wx,wy,wz=root.location
    feet=[]
    for side,sg,cycle in [('L',-1,u),('R',1,(u+.5)%1.)]:
        dy,lift,tilt=_walk_foot(cycle,a)
        # Query precisely the animated sole anchor, including the shoe's rotation
        # and the pelvis' small lateral sway. The offsets are in the ankle frame.
        lx=sway+sg*.085
        ly=dy+.030*math.cos(tilt)+ANKLE*math.sin(tilt)
        g=(floor_sampler(wx+co*lx-si*ly,wy+si*lx+co*ly,wz)-wz) if floor_sampler else 0.
        ankle_z=g+lift+ANKLE*math.cos(tilt)-.030*math.sin(tilt)
        # Lower the pelvis on a stair transition when a trailing foot still
        # stands one riser below the root. Both targets must stay within reach.
        reachable=math.sqrt(max(.001,(THIGH+SHIN-.0003)**2-dy**2))
        bob=min(bob,ankle_z+reachable-HIP)
        feet.append((side,sg,cycle,dy,ankle_z,tilt))
    pelvis.location=(sway,0.,HIP+bob)
    if keyframe:pelvis.keyframe_insert(data_path='location',frame=frame,group='步态')
    rotation('torso',(-.025*a,.016*a*math.sin(phase),-.045*a*math.sin(phase)))
    rotation('head',(.015*a,-.008*a*math.sin(phase),.036*a*math.sin(phase)))
    for side,sg,cycle,dy,ankle_z,foot_tilt in feet:
        down=HIP+bob-ankle_z
        length=max(abs(THIGH-SHIN)+1e-5,min(THIGH+SHIN-.0001,math.hypot(down,dy)))
        beta=math.acos(max(-1.,min(1.,(THIGH**2+length**2-SHIN**2)/(2*THIGH*length))))
        thigh=math.atan2(dy,down)+beta
        sh=math.atan2(dy-THIGH*math.sin(thigh),down-THIGH*math.cos(thigh))
        rotation('thigh.'+side,(thigh,0.,0.))
        rotation('shin.'+side,(sh-thigh,0.,0.))
        rotation('ankle.'+side,(foot_tilt-sh,0.,0.))
        swing=-math.cos(cycle*math.tau)*a
        rotation('arm.'+side,(.30*swing-.035*a,-sg*.028*a,sg*.018*swing))
        rotation('fore.'+side,(.095+.10*(.5+.5*swing)*a,0,0))
        rotation('skirt.front.'+side,(max(0.,.78*thigh)*a+.026*a,sg*.018*a,0))
        rotation('skirt.back.'+side,(min(0.,.43*sh)*a,sg*.014*a,0))
        rotation('sash.'+side,(-.11*a+.095*math.sin(cycle*math.tau-.55)*a,
                 .056*math.cos(cycle*math.tau-.3)*a,sg*.045*a))
