"""Construction plates for the mountain court. Lengths are V4 ground cells."""
from math import atan2, cos, degrees, hypot, pi, sin, sqrt


def design(s):
    # Naming the pieces as they would appear on the carpenter's working drawings
    # lets several buildings share details without sharing their silhouette.
    def part(key, label, shape, size, finish, **profile):
        key = 'm_' + key
        s.part(key, label, shape, size, finish, **profile)
        return key

    def group(key, label, entries):
        key = 'm_' + key
        s.group(key, label, entries)
        return key

    def at(key, x=0, y=0, z=0, yaw=0, scale=(1, 1, 1), roll=0, pitch=0):
        return (key, x, y, z, pitch, yaw, roll, *scale)

    def placed_sheet(key,label,center,first):
        u0,v0=center
        s.sheet(key,label,[(asset,u-u0,y,v-v0,*rotation)
                            for asset,(u,y,v),rotation,_ in s.places[first:]])

    # Lengthwise pieces run along X. A one-cell sill can serve many bays.
    def rect(key, name, size, finish):
        return part(key, name, 'box', size, finish)

    def turn(key, name, size, finish, profile):
        return part(key, name, 'lathe', size, finish, profile=profile)

    plinth = rect('plinth', '须弥座下枋', (1, .13, 1), 'stone')
    stepcap = rect('stepcap', '浅石台面压沿', (1, .055, 1), 'lightstone')
    brick = rect('podium_waist', '青石台基束腰', (1, .14, 1), 'darkstone')
    floor = rect('floor', '室内柏木地板', (1, .065, 1), '#9F7557')
    plaster = rect('lime_wall', '牙白粉墙墙心', (1, 1, .07), '#DBC9A7')
    woodpanel = rect('wainscot', '槛墙木裙板', (1, .24, .075), '#80533F')
    sill = rect('sill', '格扇红木边框', (1, .046, .07), 'redwood')
    trim = rect('trim', '窗格细棂', (1, .024, .032), '#5D4235')
    peach = rect('paper_light', '绢纸窗心', (1, .68, .025), '#E6D4AC')
    doorwood = rect('flush_door', '厅门深朱门扇', (1, .86, .065), '#833F32')
    doorpanel = rect('door_recess', '门扇凹心板', (.30, .28, .038), '#65382D')
    doorrim = rect('door_threshold', '门槛条石', (1, .055, .20), 'lightstone')
    ringbolt = part('door_boss', '门扇铜钉', 'ellipsoid', (.047, .047, .045), 'gold')
    pillarbase = turn('column_base', '覆盆柱础', (.38, .20, .38), 'lightstone',
                      [(.47,0),(.5,.13),(.5,.31),(.39,.34),(.35,.69),(.25,.83),(.28,1)])
    column = part('lacquer_column', '朱漆梭柱', 'cylinder', (.205, 1, .205), '#954D36')
    collar = part('column_collar', '柱脚铜箍', 'cylinder', (.226, .055, .226), 'bronze')
    cross = rect('tie_beam', '朱漆额枋', (1, .15, .19), '#754033')
    fascia = rect('fascia', '青绿彩画平板枋', (1, .085, .22), '#426365')
    goldline = rect('gilt_edge', '额枋贴金线脚', (1, .025, .23), '#B89A59')
    arm = rect('bracket_arm', '斗栱横栱', (.56, .09, .12), '#846640')
    pad = rect('bracket_block', '斗栱坐斗', (.16, .13, .16), '#684A32')
    armend = rect('bracket_ear', '栱头彩作', (.12, .09, .15), '#567071')
    bracket = group('bracket', '柱头斗栱铺作', [
        at(pad), at(arm, y=.10), at(armend,-.218,.164), at(armend,.218,.164),
        at(arm,0,.19,0,90,(.84,1,1)), at(pad,0,.23,0,0,(1.38,.6,1.38))])
    cornice = rect('eave_board', '檐口连檐板', (1,.09, .12), '#71553C')
    ridge = turn('ridge_purlin', '正脊琉璃筒', (.11,1,.11), '#A98A50', [(.44,0),(.5,.035),(.43,.07),(.43,.93),(.5,.965),(.44,1)])
    crest = turn('finial', '宝珠脊刹', (.26,.48,.26), 'gold',
                 [(.44,0),(.5,.12),(.31,.21),(.19,.37),(.35,.53),(.26,.68),(.1,.81),(0,1)])
    stone_beam = rect('railing_bar', '白石寻杖', (1,.075,.09), '#B3B7AD')
    railtoe = rect('rail_toe', '阑干地栿', (1,.085,.15), '#969D97')
    railpanel = part('rail_cloud', '望柱间如意绦环板', 'prism', (.56,.155,.075), '#ADB3AB',
                     points=[(-.42,-.5),(.42,-.5),(.5,-.18),(.5,.18),(.42,.5),(-.42,.5),(-.5,.18),(-.5,-.18)])
    postbase = rect('postbase', '望柱础石', (.22,.09,.22), '#828B86')
    post = rect('rail_post', '石望柱柱身', (.155,.32,.155), '#CFCEC1')
    postcap = turn('post_cap', '云头望柱帽', (.23,.20,.23), '#B9BDAF',
                   [(.38,0),(.42,.21),(.5,.37),(.46,.53),(.31,.65),(.22,.83),(.045,1)])
    stanchion = group('stanchion', '云头望柱', [at(postbase),at(post,y=.08),at(postcap,y=.365)])
    rail = group('stone_rail', '白石双层栏板一间', [
        at(railtoe),at(stone_beam,0,.33),at(railpanel,0,.12),at(post,-.38,.07,0,0,(.55,.73,.55)),
        at(post,.38,.07,0,0,(.55,.73,.55)),at(stanchion,-.50,0)])
    steps = part('stone_flight', '条石踏跺', 'stairs', (1,1,1), '#B6B8AE')
    stepedge = rect('stair_cheek', '踏跺垂带端石', (.12,.15,1), 'stone')

    def edge(key, start, end, y=0, target=1):
        x,z=start
        dx,dz=end[0]-x,end[1]-z
        length=hypot(dx,dz)
        count=max(1,round(length/target))
        yaw=-degrees(atan2(dz,dx))
        return [at(key,x+dx*(i+.5)/count,y,z+dz*(i+.5)/count,yaw,(length/count,1,1)) for i in range(count)]

    def pillar(x,z,base,h):
        return [at(pillarbase,x,base,z),at(column,x,base+.16,z,0,(1,h-.19,1)),
                at(collar,x,base+.16,z),at(bracket,x,base+h-.05,z)]

    def frame(w,d,base,h,xs):
        pieces=[]
        for z in [-d/2,d/2]:
            for x in xs:
                pieces.extend(pillar(x,z,base,h))
            for y,key in [(h,cross),(h+.14,fascia),(h+.21,goldline)]:
                pieces.append(at(key,0,base+y,z,0,(w,1,1)))
        for x in [-w/2,w/2]:
            pieces.append(at(cross,x,base+h,0,90,(d,1,1)))
            pieces.append(at(fascia,x,base+h+.14,0,90,(d,1,1)))
        return pieces

    window_children=[at(peach,0,.24),at(woodpanel),at(sill,0,.22),at(sill,0,.92)]
    for x in [-.47,0,.47]:
        window_children.append(at(sill,x,.24,.035,0,(.046,.68/.046,1)))
    for x in [-.30,-.16,.16,.30]:
        window_children.append(at(trim,x,.24,.035,0,(.023,.68/.024,1)))
    for y in [.40,.74,.82]:
        window_children.append(at(trim,0,y,.04))
    window=group('lattice', '步步锦格扇窗', window_children)
    door_children=[at(doorrim)]
    for x in [-.22,.22]:
        door_children.extend([at(doorwood,x,.045,0,0,(.425,1,1)),
                              at(doorpanel,x,.16,.03),at(doorpanel,x,.53,.03),at(ringbolt,x*.35,.40,.068)])
    door=group('paired_door','朱门对开板扇',door_children)

    def sweep(key,label,points,radii,finish,sides=6):
        """Loft a moulding along its drawn centreline, preserving the section."""
        rings=[]
        for i,p in enumerate(points):
            q,r=points[max(0,i-1)],points[min(i+1,len(points)-1)]
            v=[r[j]-q[j] for j in range(3)]
            length=sqrt(sum(a*a for a in v))
            v=[a/length for a in v]
            horizontal=hypot(v[0],v[2])
            e=(v[2]/horizontal,0,-v[0]/horizontal) if horizontal>1e-7 else (1,0,0)
            n=(e[1]*v[2]-e[2]*v[1],e[2]*v[0]-e[0]*v[2],e[0]*v[1]-e[1]*v[0])
            rr=radii[i] if isinstance(radii,list) else radii
            rings.append([tuple(p[j]+rr*(e[j]*cos(a*2*pi/sides)+n[j]*sin(a*2*pi/sides)) for j in range(3)) for a in range(sides)])
        return part(key,label,'sections',(1,1,1),finish,rings=rings)

    # Each glazed chiwei has a rising S-shaped tail, strong dorsal fin and a
    # smaller backward curl. Its silhouette reads from the full island view.
    gilt='#BD9656'
    chi_tail=sweep('chi_tail','鸱尾翻波主脊鳍',[(0,0,0),(.035,.045,0),(.074,.087,0),
              (.12,.15,.004),(.13,.215,.007),(.095,.259,0),(.079,.297,0),(.10,.342,0)],
              [.047,.068,.069,.054,.037,.025,.018,.003],gilt,8)
    chi_fin=sweep('chi_fin','鸱尾镂空倒卷鳍',[(.032,.033,.017),(.004,.092,.022),(-.021,.12,.018),
              (-.029,.163,.014),(-.010,.19,.008),(.013,.215,0)],[.040,.040,.032,.023,.012,.002],gilt)
    chi_jaw=sweep('chi_jaw','鸱吻咬脊纹',[(.04,.085,.025),(-.021,.080,.030),(-.071,.040,.025),
              (-.105,.062,.020),(-.125,.095,.01)],[.038,.043,.033,.022,.003],'#9F7544')
    chi=group('chiwei','鎏金回首鸱吻',[at(chi_tail),at(chi_fin),at(chi_jaw)])
    beard=sweep('wing_hook','翼角凤尾昂首',[(0,0,0),(.038,.016,0),(.079,.048,0),(.116,.103,0),
               (.131,.145,0),(.124,.176,.004)],[.025,.028,.022,.015,.009,.002],gilt)
    drip=part('drop_tile','莲瓣滴水瓦当','sections',(.080,.101,.030),'#8293A4',rings=[
        [(-.008,0,-.009),(.008,0,-.009),(.008,0,.009),(-.008,0,.009)],
        [(-.040,.048,-.014),(.040,.048,-.014),(.040,.048,.014),(-.040,.048,.014)],
        [(-.035,.089,-.014),(.035,.089,-.014),(.035,.089,.014),(-.035,.089,.014)]])
    rafter=part('exposed_rafter','明椽檐椽头','cylinder',(.047,.22,.047),'#A98A61',segments=8)
    ridge_disc=turn('ridge_disc','脊筒莲瓣节点',(.13,.052,.13),'#846A42',
               [(.4,0),(.49,.25),(.5,.58),(.40,1)])
    beast=group('running_beast','戗脊行兽',[at(chi_jaw,0,.015,0,180,(.60,.76,.62)),
                 at(chi_tail,.020,0,0,180,(.34,.31,.55)),at(beard,.05,.027,0,0,(.45,.35,.42))])
    def roof(key,label,w,d,h,gable=False):
        finish='#3B506A' if gable else '#3E526A'
        tile=part(key+'_tile',label+'筒瓦面', 'roof' if gable else 'hiproof',(w,h,d),finish)
        c=[at(tile)]
        ratio=.65 if gable else .48
        ridge_w=w*ratio
        modest=key in ('shed_eave','drying_eave')
        decor=.50 if modest else min(1.05,max(.55,w*.22))
        ridge_r=.052*decor
        c += [at(ridge,-ridge_w/2,h-.005,0,0,(decor,ridge_w,decor),roll=-90)]
        # Raised hip crests follow the same spline ordinates as the pan tiles.
        for i,(xs,zs) in enumerate([(-1,-1),(1,-1),(-1,1),(1,1)]):
            path=[]
            for t in [1,.84,.64,.45,.26,.10,0]:
                x=xs*w*.5*(1-(1-ratio)*t)
                z=zs*d*.5*(1-t)
                y=h*(.09+.88*t**1.44+.24*(1-t)**1.7)+.023
                path.append((x,y,z))
            c.append(at(sweep(key+'_hip_'+str(i),label+'戗脊',path,ridge_r*.63,'#AB895B')))
            xx,yy,zz=path[-1]
            yaw=-degrees(atan2(zs*d,xs*w))
            c.append(at(beard,xx,yy,zz,yaw,(decor*1.55,decor*1.5,decor*1.55)))
            if not modest:
                for tt in ([.10,.19,.28] if 'hall_' in key else [.13]):
                    r=1-(1-ratio)*tt
                    c.append(at(beast,xs*w*.5*r,h*(.09+.88*tt**1.44+.24*(1-tt)**1.7)+.037,zs*d*.5*(1-tt),
                                yaw,(decor,decor,decor)))
        for side in [-1,1]:
            c.append(at(chi,side*ridge_w/2,h-.003,0,0 if side>0 else 180,(decor*1.25,decor*1.06,decor)))
            c.append(at(ridge_disc,side*ridge_w*.38,h-.002,0,0,(decor,decor,decor),roll=90))
            # Curving fascia, not a flat band under the bowed eave.
            path=[(w*x,h*(.09+.24*(abs(x)*2)**4)-.018,side*d*.5) for x in [-.5,-.42,-.30,0,.30,.42,.5]]
            c.append(at(sweep(key+'_tileline_'+str(side),label+'瓦垄口与檐板',path,ridge_r*.46,'#76583E')))
            tips=max(8,round(w/.125))
            for j in range(tips):
                q=(j+.5)/tips-.5
                y=h*(.09+.24*(abs(q)*2)**4)
                c.append(at(drip,w*q,y-.062*decor,side*(d*.50+.005),0,(decor*.82,decor*.75,decor)))
                if j%2==0 and not modest:
                    c.append(at(rafter,w*q,y-.076*decor,side*(d*.50-.19*decor),0,(decor,decor*.92,decor),pitch=90 if side>0 else -90))
        return group(key,label,c)

    # Palace furniture is visible under the liftable upper hall roof.
    tableleg=rect('table_leg','案足',(.065,.34,.065),'darkwood')
    tablet=rect('desk_board','翘头案面',(.92,.08,.38),'redwood')
    apron=rect('table_apron','条案牙板',(.80,.125,.045),'darkwood')
    desk=group('altar_desk','殿内翘头条案',[at(tablet,y=.34),at(apron,0,.23,.13),
            *[at(tableleg,x,0,z) for x in [-.35,.35] for z in [-.11,.11]]])
    cushion=turn('cushion','细藤编圆蒲团',(.40,.075,.40),'earth',[(.35,0),(.49,.28),(.5,.54),(.42,.86),(.26,1)])
    incense=turn('incense_bowl','铜香炉',(.27,.26,.27),'bronze',[(.28,0),(.33,.10),(.25,.25),(.48,.52),(.5,.70),(.35,.78),(.36,.93),(.48,1)])
    scroll=rect('scroll_panel','壁龛绢画',(.49,.79,.035),'paper')
    book=rect('folded_book','经折装书册',(.26,.048,.17),'jade')
    screen=group('screen','山水三折屏风',[at(scroll,x,y,z,a) for x,y,z,a in [(-.44,.12,.10,24),(0,.12,0,0),(.44,.12,.10,-24)]]+
                 [at(sill,x,0,.02,0,(.045,20,1)) for x in [-.64,-.23,.23,.64]])
    stand=group('prayer_desk','供案与铜炉',[at(desk),at(incense,0,.42),at(book,-.29,.42,.018)])
    lantern_foot=turn('lantern_foot','石灯鼓形基座',(.35,.22,.35),'stone',[(.44,0),(.49,.15),(.46,.4),(.35,.51),(.27,1)])
    lantern_pole=rect('lantern_shaft','石灯方柱',(.135,.56,.135),'lightstone')
    lantern_chamber=rect('lantern_chamber','灯笼暖绢灯室',(.225,.24,.225),'#E7B665')
    lantern_hood=part('lantern_hood','石灯四角攒尖笠','hiproof',(.44,.20,.44),'roof')
    lamp=group('spirit_lamp','六方引灵石灯',[at(lantern_foot),at(lantern_pole,y=.17),
         at(stepcap,y=.69,scale=(.34,1,.34)),at(lantern_chamber,y=.745),at(lantern_hood,y=.98),at(crest,y=1.17,scale=(.32,.25,.32)),
         *[at(trim,x,.742,z,0,(.024,.25/.024,.7)) for x in [-.115,.115] for z in [-.115,.115]]])

    # Relief on the timber frieze, door surround and gable end remains readable
    # edge-on as well as face-on. The two raised seal characters read 仙府.
    ink='#C49D58'
    def script_word():
        glyphs=[
            [(.17,.88),(.12,.73),(.045,.58)],[(.12,.73),(.12,.36)],[(.22,.70),(.21,.43),(.44,.45)],
            [(.32,.90),(.32,.44)],[(.44,.74),(.44,.43)],
            [(.68,.94),(.73,.88)],[(.56,.84),(.94,.84)],[(.57,.85),(.55,.60),(.49,.37)],
            [(.69,.78),(.65,.67),(.59,.60)],[(.64,.68),(.63,.40)],
            [(.70,.68),(.96,.68)],[(.86,.80),(.86,.42),(.83,.39),(.78,.41)],[(.72,.61),(.77,.54)]]
        pieces=[]
        for i,path in enumerate(glyphs):
            pts=[((x-.50)*.64,(y-.34)*.53,.0) for x,y in path]
            rr=[.016]*len(pts);rr[-1]=.006
            pieces.append(at(sweep('seal_stroke_'+str(i),'篆匾金漆笔画',pts,rr,ink,5)))
        return group('seal_word','仙府金字篆额',pieces)
    seal_word=script_word()
    gableface=part('gilt_gable','山花三角雕板','sections',(1,1,1),'#79563C',rings=[
        [(-.5,0,-.045),(.5,0,-.045),(.5,0,.045),(-.5,0,.045)],
        [(-.03,.40,-.045),(.03,.40,-.045),(.03,.40,.045),(-.03,.40,.045)]])
    gilded=part('tablet_bezel','牌匾鎏金框条','box',(1,.029,.065),'#A48555')
    tabletface=rect('sign_face','漆金雕花匾心',(.94,.35,.081),'#4B483E')
    sign=group('carved_sign','雕框仙府篆匾',[at(tabletface),at(gilded,y=.006),at(gilded,y=.323),
         at(gilded,-.472,.02,0,0,(.028,10.7,1)),at(gilded,.472,.02,0,0,(.028,10.7,1)),at(seal_word,0,.005,.056)])
    cloudline=sweep('cloud_braid','卷云纹雕刻',[
        (-.21,.044,.004),(-.17,.115,.008),(-.09,.128,.01),(-.062,.099,.012),
        (-.082,.073,.012),(-.113,.076,.011),(-.114,.099,.010)],
        [.003,.009,.010,.010,.009,.008,.002],ink)
    roundel=turn('carved_medallion','如意花心铜饰',(.14,.03,.14),'#B89456',[(.37,0),(.5,.28),(.43,.59),(.47,.70),(.28,1)])
    frieze=group('frieze','海棠卷云彩画枋心',[
        at(cross,0,0,0,0,(.67,.9,.56)),at(cloudline,0,0,.063),at(cloudline,0,0,.066,180),
        at(roundel,0,.072,.076,0,(.75,.65,.75),pitch=90),at(goldline,0,.012,.04,0,(.63,.44,.35)),
        at(goldline,0,.122,.04,0,(.63,.44,.35))])
    thinrail=rect('lattice_thin','隔扇回纹细竹丝',(1,.015,.017),'#74563D')
    carved=group('carved_window_bar','隔扇花心套方',[
        at(thinrail,0,.135,.04,0,(.20,1,1),roll=45),at(thinrail,-.14,0,.04,0,(.20,1,1),roll=45),
        at(thinrail,0,.135,.04,0,(.20,1,1),roll=-45),at(thinrail,.14,0,.04,0,(.20,1,1),roll=-45)])
    stoneboard=rect('stone_field','月台石刻壁心',(.76,.255,.054),'#AEB3AE')
    stoneborder=rect('stone_fret','月台束腰浮雕框',(1,.026,.060),'#889695')
    stone_medallion=part('stone_boss','月台菱花纹章','ring',(.169,.032,.169),'#84928A',inner=.67,segments=12)
    relief=group('terrace_panel','须弥座回纹石雕板',[at(stoneboard),at(stoneborder,0,.019,.012,0,(.75,1,1)),
          at(stoneborder,0,.218,.012,0,(.75,1,1)),at(stone_medallion,0,.126,.04,0,(1,1,1),pitch=90),
          at(cloudline,-.13,.044,.044,0,(.65,.68,.57)),at(cloudline,.13,.044,.044,180,(.65,.68,.57))])
    stonejoint=rect('sandstone_joint','灰白条石错缝',(.018,.114,.072),'#7D8B8D')
    band=rect('banner_cloth','赤缣垂幅',(.32,.97,.035),'#9C5543')
    bandhem=rect('banner_hem','锦边金线',(.027,.92,.045),'#C59C58')
    tassel=turn('banner_tassel','绶带金穗',(.046,.13,.046),'#B89D69',[(.48,0),(.44,.24),(.18,.86),(.33,1)])
    banner=group('hanging_brocade','柱间云章垂幅',[at(band),at(bandhem,-.14,.025),at(bandhem,.14,.025),
        at(seal_word,0,.48,.025,0,(.44,.92,.36)),at(roundel,0,.25,.015,0,(.70,.52,.70),pitch=90),
        at(tassel,-.12,-.11),at(tassel,.12,-.11)])
    hu,hv=26.92,-3.89
    deck=.62
    podium=[at(plinth,scale=(6.88,1,5.52)),at(brick,y=.125,scale=(6.72,.81,5.36)),
            at(stepcap,y=.238,scale=(6.84,1,5.48)),at(brick,y=.291,scale=(6.67,1.84,5.32)),
            at(stepcap,y=.545,scale=(6.77,.72,5.40)),at(stepcap,y=.584,scale=(6.86,.66,5.48))]
    for side in [-1,1]:
        podium.extend(edge(rail,(side*3.27,-2.64),(side*3.27,2.56),deck))
        podium.extend(edge(rail,(side*3.27,2.56),(side*1.12,2.56),deck))
        podium.append(at(stanchion,side*1.12,deck,2.56))
    podium.extend(edge(rail,(-3.27,-2.64),(3.27,-2.64),deck))
    # Face-carved stone panels follow the returning walls, with ashlar joints.
    for side in [-1,1]:
        for j in range(7):
            z=-2.24+j*.74
            podium.extend([at(relief,side*3.353,.292,z,90*side,(.94,1,1)),
                           at(stonejoint,side*3.36,.10,z+.355,90*side)])
        for j in range(3):
            x=side*(1.48+j*.73)
            podium.append(at(relief,x,.292,2.672,0,(.94,1,1)))
    podium_id=group('palace_terrace','主殿汉白玉月台',podium)
    s.place(podium_id,hu,hv)
    imperial_steps=part('imperial_steps','御道十二级条石踏跺','stairs',(2.11,deck,1.22),'#BBC0BB',steps=12)
    cheek=part('stair_barge','斜垂带花岗石压沿','sections',(.13,.74,1.22),'lightstone',rings=[
        [(-.075,0,-.61),(.075,0,-.61),(.075,0,.61),(-.075,0,.61)],
        [(-.075,.72,-.61),(.075,.72,-.61),(.075,.115,.61),(-.075,.115,.61)]])
    flight=group('hall_stair','御道中央踏跺',[at(imperial_steps),
        at(cheek,-1.105,0,0),at(cheek,1.105,0,0),
        at(stepedge,-1.105,0,.57,0,(1.42,1.07,.15)),at(stepedge,1.105,0,.57,0,(1.42,1.07,.15))])
    s.place(flight,hu,hv+3.04)
    body=[at(floor,0,0,0,0,(4.52,1,3.77)),*frame(4.35,3.52,0,1.62,[-2.175,-1.30,-.44,.44,1.30,2.175])]
    hall_front=[]
    for side in [-1,1]:
        body.extend([at(plaster,side*1.78,.06,0,90,(2.38,1.32,1)),at(plaster,side*.94,.06,-1.19,0,(1.8,1.3,1)),
                     at(screen,side*1.12,.07,-.96,0,(.7,.78,.7))])
        for i in range(3):
            body.append(at(window,side*1.78,.12,(i-1)*.76,90,(.72,1.18,1)))
        for x in [.8,1.52]:
            hall_front.append(at(window,side*x,.08,1.14,0,(.68,1.44,1)))
        for x in [.72,1.35]:
            for z in [-.60,.04,.67]:
                body.append(at(cushion,side*x,.075,z))
    for x in [-1.78,-.87,0,.87,1.78]:
        body.append(at(frieze,x,1.53,1.85,0,(1.28,1.28,.95)))
    for side in [-1,1]:
        body.append(at(banner,side*1.72,.42,1.83,0,(.86,1.07,.86)))
        for x in [.80,1.52]:
            body.append(at(carved,side*x,.69,1.20,0,(.76,.95,.65)))
    body += [at(stand,0,.07,-.83,0,(1.5,1.22,1)),at(screen,0,.07,-1.10,0,(1.2,1.35,1))]
    hall_front.append(at(door,0,.08,1.14,0,(.81,1.48,1)))
    body.append(at(group('hall_front_facade','正殿可开启隔扇',hall_front)))
    hall_body=group('hall_body','主殿明间、柱廊与内陈',body)
    hall_roof_low=roof('hall_low_eave','第一重外廊庑殿檐',5.35,4.18,.62)
    hall_roof_mid=roof('hall_middle_eave','第二重殿身围檐',4.72,3.58,.70)
    hall_roof_high=roof('hall_upper_eave','第三重歇山正脊',3.62,2.80,1.04,True)
    upper=[at(hall_roof_low),at(hall_roof_mid,0,.85,-.06),at(hall_roof_high,0,1.70,-.12)]
    frontispiece=roof('pediment_roof','明间悬山抱厦帽',1.16,.68,.30,True)
    # Each clerestory stands down inside the roof below, like the concept's
    # three retreating rows of timber lattice and painted tie-beams.
    for level,(width,depth,base,top,zoff) in enumerate([(3.82,2.73,.25,.85,-.06),(2.92,2.05,1.09,1.70,-.12)]):
        upper.append(at(plaster,0,base,zoff,0,(width,top-base,depth/.07)))
        bay=width/5
        for side in [-1,1]:
            z=zoff+side*depth/2
            for j in range(5):
                x=(j-2)*bay
                upper.append(at(window,x,base+.055,z+.018*side,0 if side>0 else 180,(bay*.86,(top-base)*.86,1)))
                upper.append(at(bracket,x,top-.115,z,0,(.44,.42,.56)))
                upper.append(at(frieze,x,top-.12,z+.038*side,0 if side>0 else 180,(bay*1.08,.59,.57)))
                upper.append(at(carved,x,base+.17,z+.054*side,0 if side>0 else 180,(.64,.69,.9)))
            for j in range(3):
                zside=zoff+(j-1)*depth/3
                upper.append(at(window,side*(width/2+.012),base+.07,zside,90*side,(depth*.29,(top-base)*.80,.97)))
            upper.append(at(fascia,side*width/2,top-.081,zoff,90,(depth,.72,.68)))
        zfront=zoff+depth/2+.13
        upper.extend([at(gableface,0,top-.25,zfront,0,(.98,1.06,1)),
                      at(roundel,0,top-.11,zfront+.062,0,(1.19,1.1,1.19),pitch=90),
                      at(frontispiece,0,top+.009,zfront-.09,90,(.79,.80,1.49))])
    hall_roof=group('hall_roof','主殿三层重檐与两层明楼',upper)
    s.place(hall_body,hu,hv,deck)
    s.place(hall_roof,hu,hv,deck+1.754)
    # Lower side chapels and the separate porch retain their own roof elevations.
    annex_roof=roof('annex_roof','侧殿歇山屋面',1.53,3.16,.78)
    annex_body=[at(floor,scale=(1.25,1,2.82)),*frame(1.15,2.70,0,1.10,[-.575,.575]),
                at(plaster,0,.06,-1.03,0,(1.03,.97,1)),at(stand,0,.07,-.75,0,(.63,.76,.63)),
                at(group('annex_front_facade','配殿前扇',[at(door,0,.07,.94,0,(.72,1.03,1))])),at(annex_roof,0,1.34)]
    for x in [-.51,.51]:
        for z in [-.68,0,.68]:
            annex_body.append(at(window,x,.09,z,90,(.62,.99,1)))
    annex=group('annex','主殿东西配殿',annex_body)
    for side in [-1,1]:
        s.place(annex,hu+side*2.53,hv-.10,deck)
    porch_roof=roof('porch_roof','抱厦前檐',2.12,1.04,.42)
    porch=group('porch','主殿明间抱厦',[*frame(1.76,.64,0,1.26,[-.88,.88]),at(porch_roof,0,1.50),at(sign,0,1.20,.41,0,(1.08,.77,.76))])
    s.place(porch,hu,hv+1.88,deck)
    if hasattr(s,'sheet'):
        s.sheet('m_palace','主殿宫院总图',[at(podium_id),at(flight,0,0,3.04),at(hall_body,0,deck,0),at(hall_roof,0,deck+1.754,0),
              at(annex,-2.53,deck,-.10),at(annex,2.53,deck,-.10),at(porch,0,deck,1.88)])
        s.sheet('m_palace_precinct','主殿与殿前庭院总图',[at('m_palace')])

    # Dormitory quadrangle. Eaves follow the long axis; doors face the central lane.
    bedboard=rect('bedboard','床榻木面',(.70,.085,.35),'wood')
    quilt=rect('quilt','青布薄衾',(.49,.053,.32),'#788C86')
    pillow=part('pillow','瓷枕','ellipsoid',(.14,.072,.25),'paper')
    bed=group('bed','弟子榉木单榻',[at(bedboard,y=.145),at(quilt,-.07,.23),at(pillow,.24,.23),
        *[at(tableleg,x,0,z,0,(.8,.43,.8)) for x in [-.27,.27] for z in [-.13,.13]]])
    shelf_side=rect('shelf_side','书架侧山',(.048,.57,.22),'wood')
    shelf=group('shelf','墙下书格',[at(shelf_side,-.275),at(shelf_side,.275),
        *[at(tablet,0,y,0,0,(.63,.55,.62)) for y in [.06,.29,.55]],at(book,.09,.335),at(book,-.10,.10)])
    lantern_paper=part('lantern_body','八棱纱灯笼衣','ellipsoid',(.19,.26,.19),'#D39859',segments=8)
    lantern_cap=part('lantern_cap','纱灯铜盘','cylinder',(.16,.035,.16),'bronze',segments=8)
    lantern=group('hanging_lamp','廊下八棱提灯',[at(lantern_cap),at(lantern_paper,y=.019),at(lantern_cap,y=.264)])
    brickstep=rect('stoop','入户单级踏步',(.57,.084,.235),'stone')
    lintel=rect('lintel','廊下门楣',(.75,.095,.125),'wood')
    dorm_rows=[
        ('west_south','西厢南舍',31.941,33.328,-1.561,.255,90,2),
        ('west_long','西厢长舍',32.289,33.269,-4.044,-1.875,90,3),
        ('back','后堂经舍',32.902,34.587,-5.557,-4.268,0,2),
        ('east_long','东厢通铺',35.426,36.573,-6.061,-3.044,-90,4),
        ('east_south','东厢南舍',36.235,37.449,-2.599,-.450,-90,3)]
    dorm_sheet=[]
    for index,(key,label,u0,u1,v0,v1,yaw,bays) in enumerate(dorm_rows):
        w=(v1-v0 if yaw else u1-u0)-.05
        d=(u1-u0 if yaw else v1-v0)-.05
        h=[.77,.88,.96,.90,.84][index]
        c=[at(plinth,scale=(w,1,d)),at(floor,y=.13,scale=(w-.04,1,d-.04))]
        xlim=w*.44
        near_x=-1 if yaw>0 else 1
        near_z=-1 if yaw<0 else 1
        near_wall=[]
        for z in [-d*.405,d*.405]:
            for i in range(bays+1):
                x=-xlim+2*xlim*i/bays
                target=near_wall if z*near_z>0 or x*near_x>=xlim-.001 else c
                target.extend(pillar(x,z,.16,h))
            (near_wall if z*near_z>0 else c).extend([at(cross,0,.16+h,z,0,(w, .66,.74)),
                            at(cornice,0,.26+h,z,0,(w,.6,.8))])
        (near_wall if near_z<0 else c).append(at(plaster,0,.17,-d*.36,0,(w*.88,h,.8)))
        c.extend([at(brickstep,0,0,d*.521),
                  at(lintel,0,.15+h*.86,d*.36,0,(.72,.7,.66))])
        for j in range(bays):
            px=-xlim+(j+.5)*2*xlim/bays
            (near_wall if near_z>0 else c).append(at(frieze,px,.14+h*.88,d*.412,0,(w/bays*1.22,.68,.67)))
        c.append(at(steps,0,0,d*.53,0,(.67,.162,.36)))
        front=[]
        door_x=(-xlim+2*xlim*((bays-1)//2+.5)/bays)
        for i in range(bays):
            x=-xlim+2*xlim*(i+.5)/bays
            piece=door if abs(x-door_x)<.01 else window
            front.append(at(piece,x,.18,d*.305,0,(w*.86/bays,h, .74)))
            if piece==window:
                front.append(at(carved,x,.18+h*.40,d*.338,0,(w*.51/bays,h*.91,.68)))
            c.append(at(bed,x,.18,-d*.18,0,(min(.89,w/bays),.79,.78)))
        for side in [-1,1]:
            (near_wall if side==near_x else c).extend([at(plaster,side*xlim,.17,0,90,(d*.75,h,.84)),
                      at(window,side*xlim,.17,0,90,(d*.6,h,.93))])
        c.extend([at(shelf,w*.26,.18,-d*.17,0,(.6,.74,.70)),
                  at(lantern,door_x+.18,.18+h*.66,d*.42,0,(.74,.74,.74))])
        dorm_roof=roof('dorm_'+key+'_roof',label+'屋顶',w+.30,d+.28,.35+h*.14,True)
        c.extend([at(dorm_roof,0,.28+h,0),at(group('dorm_'+key+'_front_facade',label+'临院格扇',front)),
                  at(group('dorm_'+key+'_near_wall',label+'近侧可开墙身',near_wall))])
        b=group('dorm_'+key,label,c); u=(u0+u1)/2; v=(v0+v1)/2
        s.place(b,u,v,yaw=yaw); dorm_sheet.append(at(b,u-35.1,0,v+2.25,yaw))

    # A low grey-brick dado, a broad limewashed field, and a dark shadow under
    # the coping are the three horizontal values visible in the painted court.
    wallbase=rect('wallbase','院墙散砌青砖脚',(1,.122,.151),'#909A98')
    wallface=rect('wallface','院墙白灰抹面',(1,.477,.106),'#DBD9CF')
    wallpier=rect('wallpier','院墙窄石壁柱',(.085,.66,.134),'#BCC0B6')
    shadow=rect('wall_eave_shadow','院墙压檐阴线',(1,.024,.142),'#596670')
    banding=rect('wall_frieze','院墙青灰回纹砖带',(1,.061,.146),'#657178')
    strake=rect('wall_white_strake','回纹带白灰边',(1,.011,.153),'#C4C8C1')
    fret=rect('wall_fret','回纹砖短画',(.047,.010,.013),'#B8C2C1')
    plintrim=rect('wall_foot_course','墙脚错缝压砖',(1,.033,.158),'#ABB0A7')
    cap_section=[(0,-.114),(0,.114),(.018,.123),(.040,.083),(.071,.028),
                 (.094,.018),(.100,0),(.094,-.018),(.071,-.028),(.040,-.083),(.018,-.123)]
    ridged=[]
    for i in range(15):
        x=-.50+i/14
        # Each tile lip overlaps the adjacent pan by a few millimetres.
        for xp,lift in ([(x-.008,.009),(x,0)] if i and i<14 else [(x,0)]):
            ridged.append([(xp,y+(lift if y>.014 else 0),z) for y,z in cap_section])
    walltile=part('walltile','院墙压顶小青筒瓦','sections',(1,.11,.246),'#52606C',rings=ridged,
                  swatches=['#53606E','#677584','#48596B','#707F89'])
    masonry=[at(wallbase),at(plintrim,y=.117),at(wallface,y=.143),at(wallpier,-.479),
             at(shadow,y=.604),at(banding,y=.626),at(walltile,y=.693),
             at(strake,0,.624),at(strake,0,.678),
             at(stepcap,-.479,.086,0,0,(.125,.54,.157))]
    for x in [-.35,-.02,.30]:
        masonry.append(at(stonejoint,x,.01,.064,0,(.35,.91,.38)))
    for side in [-1,1]:
        for i in range(9):
            x=-.412+i*.102; z=side*.075
            masonry.extend([at(fret,x,.651,z),at(fret,x+.017,.644,z,0,(.14,2.85,1))])
    bay_masonry=group('wall_bay_masonry','粉墙地栿与压瓦剖段',masonry)
    wall=group('wall','弟子院白灰墙与小青瓦压檐',[at(bay_masonry,scale=(1,.82,1))])
    # Wall feet registered in the original 880px residential close-up, whose
    # pixel (43,303) is (32.309,.775) on the final V4 ground survey.
    def court_uv(x,y):
        dx=(x-43)*.007335;dy=(y-303)*.015496
        return (32.309+dx+dy,.775-dx+dy)
    start=[court_uv(43,303),court_uv(210,369),court_uv(300,405),court_uv(444,462),
           court_uv(774,246),(35.94,-6.29),(31.66,-5.77),(31.62,-1.43)]
    for i,j in [(0,1),(2,3),(3,4),(4,5),(5,6),(6,7),(7,0)]:
        for piece,x,y,z,rx,ry,rz,sx,sy,sz in edge(wall,start[i],start[j],target=1.10):
            # Each masonry run is separately sortable with the disciples.
            key='wall_%s_%s' % (i,j)
            if not any(e[0]=='m_'+key for e in dorm_sheet):
                span=group(key,'宿舍院墙段',[at(wall,scale=(sx,1,1))])
            s.place('m_'+key,x,z,yaw=ry)
            dorm_sheet.append(at('m_'+key,x-35.1,0,z+2.25,ry))
    # Three separately hung, sun-faded ward banners and two brass wall seals.
    # The cloth plane faces local +Z; the hanging dowel and worn bottom hem
    # project in front of the whitewash and the medallions cast their own rim.
    fabric=rect('wall_banner','白边褪朱福纹布幡',(.264,.382,.012),'#A86656')
    dowel=rect('banner_dowel','福幡窄木挂杆',(.311,.021,.028),'#73563C')
    binding=rect('banner_binding','幡边旧绢包边',(.012,.376,.008),'#D6C6A5')
    pin=part('banner_pin','壁挂铜钉','ellipsoid',(.029,.029,.030),'bronze',segments=8)
    banner=group('wall_banner_hanging','壁挂褪朱祈福幡',[
        at(fabric,0,0,.012),at(dowel,0,.376,.010),at(binding,-.125,.003,.020),
        at(binding,.125,.003,.020),at(pin,-.137,.373,.016),at(pin,.137,.373,.016)])
    sealdisc=part('wall_seal_disk','旧铜院徽圆牌','cylinder',(.112,.019,.112),'#A28C60',segments=20)
    sealrim=part('wall_seal_rim','院徽金边起线','ring',(.116,.015,.116),'#C7AF7B',inner=.81,segments=20)
    motif=rect('wall_seal_stroke','铜徽篆纹笔画',(.014,.059,.009),'#C2A575')
    seal=group('wall_medallion','鎏金圆壁徽',[
        at(sealdisc,0,.061,.012,pitch=90),at(sealrim,0,.061,.026,pitch=90),
        at(motif,0,.031,.043),at(motif,-.022,.063,.043,roll=-90),at(motif,.012,.042,.043,roll=-62)])
    # Lift each ornament from its matched image centre to the surveyed wall,
    # then step it 0.066 cells along the actual exterior face normal.
    for key,face,sample,height in [
            (banner,'front',.240,.154),(seal,'front',.384,.340),
            (banner,'east',.522,.158),(banner,'east',.798,.165),(seal,'east',.866,.352)]:
        a,b=(start[0],start[3]) if face=='front' else (start[3],start[4])
        dx,dz=b[0]-a[0],b[1]-a[1];length=hypot(dx,dz)
        u=a[0]+sample*dx-.066*dz/length;v=a[1]+sample*dz+.066*dx/length
        angle=-degrees(atan2(dz,dx))
        s.place(key,u,v,y=height,yaw=angle)
        dorm_sheet.append(at(key,u-35.10,height,v+2.25,angle))

    # The original front walk splits around the steps. A long curved strip of
    # grass and loose grey stone turns around the eastern gable and ends at the
    # path fork. Each pair is the wall-side and pavement-side edge in the image.
    planted_edges=[
        [((43,303),(-8,327)),((82,318),(35,348)),((123,335),(79,367)),
         ((168,352),(128,389)),((210,369),(175,411))],
        [((300,405),(257,450)),((337,419),(303,471)),((370,434),(348,494)),
         ((410,449),(398,518)),((444,462),(442,540))],
        [((444,462),(442,540)),((465,448),(480,519)),((501,424),(528,490)),
         ((554,390),(585,453)),((603,358),(642,418)),((655,322),(702,379)),
         ((709,289),(759,343)),((750,262),(805,313)),((774,246),(829,291)),
         ((778,236),(843,269)),((775,222),(850,248)),((768,208),(845,229)),
         ((758,196),(831,211)),((750,187),(808,197))]]
    grass_floor=[];kerbs=[];paving=[]
    kerb=rect('court_kerbstone','院外磨边青石道牙',(1,.045,.073),'#A4A69B')
    stone_swatches=['#BDBCB2','#B8B9B0','#C2C1B5','#B4B6AC','#BBBAB0']
    paving_counter=0
    def ground_panel(key,label,outline,height,color,painting=None):
        xs,zs=zip(*outline);w=max(xs)-min(xs);d=max(zs)-min(zs)
        cx=(max(xs)+min(xs))*.5;cz=(max(zs)+min(zs))*.5
        points=[((x-cx)/w,(z-cz)/d) for x,z in outline]
        pid=part(key,label,'prism',(w,height,d),color,points=points)
        if painting:s.assets[pid]['painting']=painting
        return at(pid,cx-35.10,0,cz+2.25)
    for strip,samples in enumerate(planted_edges):
        inner=[court_uv(*a) for a,_ in samples];outer=[court_uv(*b) for _,b in samples]
        paved=[]
        for j,(ex,ez) in enumerate(outer):
            ix,iz=inner[j];dx,dz=ex-ix,ez-iz;length=hypot(dx,dz)
            paved.append((ex+.43*dx/length,ez+.43*dz/length))
        for j in range(len(samples)-1):
            a,b=inner[j:j+2];c,d=outer[j:j+2];e,f=paved[j:j+2]
            grass_floor.append(ground_panel('wall_meadow_%s_%s'%(strip,j),'院外墙根斜坡苔草与碎石',
                               [a,b,d,c],.021,'#8B916D','meadow-ground'))
            for step in edge(kerb,c,d,.017,.43):
                k,x,y,z,rx,ry,rz,sx,sy,sz=step
                kerbs.append(at(k,x-35.10,y,z+2.25,ry,(sx*.986,1,1)))
            count=max(1,round(hypot(d[0]-c[0],d[1]-c[1])/.45))
            def lerp(p,q,t):
                return (p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t)
            for i in range(count):
                t0=(i+.014)/count;t1=(i+.986)/count
                corners=[lerp(c,d,t0),lerp(c,d,t1),lerp(e,f,t1),lerp(e,f,t0)]
                paving.append(ground_panel('court_road_slab_'+str(paving_counter+1),'府院外围随弯石板',
                               corners,.013,stone_swatches[paving_counter%len(stone_swatches)]))
                paving_counter+=1
    surrounds=group('dorm_verge','居舍外围弧形苔草带、青石缘及石板道',grass_floor+kerbs+paving)
    s.place(surrounds,35.10,-2.25,y=.002,terrain=True,depth=-33)
    dorm_sheet.append(at(surrounds,y=.002))
    entryroof=roof('dorm_entry_eave','门房双坡檐',1.91,1.07,.47,True)
    shutters=group('dorm_door_shutters','门房进院双扇',[at(door,0,.08,-.18,0,(.74,1,1))])
    dg=[at(shutters),at(entryroof,0,1.15,0),
        at(brickstep,0,0,.45,0,(1.9,1,1)),at(lantern,-.50,.64,.33),at(lantern,.50,.64,.33)]
    for x in [-.66,.66]:
        dg.extend(pillar(x,.34,.025,.94));dg.extend(pillar(x,-.31,.025,.94))
        dg.append(at(plaster,x,.09,0,90,(.54,.86,1)))
    dg.extend([at(cross,0,.92,.34,0,(1.46,1,1)),at(sign,0,.90,.405,0,(.70,.62,.85)),at(steps,0,0,.49,0,(.90,.17,.36))])
    dg_id=group('dorm_gatehouse','宿舍院前门房',dg)
    s.place(dg_id,35.373,.6615);dorm_sheet.append(at(dg_id,.273,0,2.9115))
    court_stone=part('paving_polygon','院中错纹方石','prism',(.45,.035,.41),'#ACB1A5',
                     points=[(-.5,-.40),(.39,-.49),(.50,.35),(-.22,.5),(-.49,.34)])
    pine_branch=sweep('pine_trunk','曲干庭松主枝',[(0,0,0),(-.04,.20,.02),(.025,.42,-.02),(.13,.61,-.05),
                      (.15,.82,.02),(.10,.99,.045)],[.068,.062,.054,.038,.025,.010],'#725E4B',7)
    pine_spray=sweep('pine_branch','横出虬枝',[(0,0,0),(.13,.11,-.012),(.27,.13,.035),(.37,.17,.010)],
                     [.037,.030,.020,.004],'#745D47',6)
    pine_rings=[]
    for y,r in [(0,.22),(.041,.49),(.10,.41),(.19,.15)]:
        pine_rings.append([(r*(1+.16*sin(i*1.7))*cos(i*pi/4),y+.015*sin(2.3*i+y*5),r*.7*sin(i*pi/4)) for i in range(8)])
    needles=part('pine_fan','松针层叶向背面','sections',(1,.22,.72),'#546F5F',rings=pine_rings,
                 swatches=['#607865','#576F61','#718570','#425E55','#647F68'])
    pine_parts=[at(pine_branch),at(needles,.12,.92,.04,0,(.48,.68,.46))]
    for i,(angle,high,size) in enumerate([(35,.37,.77),(-110,.52,.76),(142,.65,.65),(-35,.73,.51)]):
        r=angle*pi/180
        pine_parts.extend([at(pine_spray,.04,high,-.01,angle,(size,1,size)),
                           at(needles,.04+.33*size*cos(r),high+.13,-.01-.33*size*sin(r),angle,(size,size,size))])
    pine=group('court_pine','院中造型迎客松',pine_parts)
    court_entries=[]
    # The four rock-mounted trained pines are independent planted-pine map
    # roots. Their original trunks and double stones are already present in the
    # shared carved tree-and-rock mesh; only the separate walkway is built here.
    for i in range(10):
        z=.57-i*.47
        for sign in [-1,1]:
            court_entries.append(at(court_stone,.06+sign*.27,.003,z,-3+((i*7)%8),(1,.62,1)))
    landscape=group('courtyard_garden','弟子院廊前双行步石',court_entries)
    s.place(landscape,35.10,-2.25);dorm_sheet.append(at(landscape))
    if hasattr(s,'sheet'):
        s.sheet('m_dorm_court','宿舍院六栋合图',dorm_sheet)

    # Three-bay ceremonial gate. The full-width lintel clears the walking axis.
    gatebase=rect('gate_pier','山门条石柱座',(.53,.33,.50),'stone')
    dragon=turn('drum_stone','山门抱鼓石',(.43,.52,.43),'lightstone',
        [(.43,0),(.49,.12),(.41,.24),(.32,.32),(.46,.51),(.5,.66),(.39,.80),(.31,.91),(.18,1)])
    plaque=rect('honor_board','山门匾额',(.96,.35,.085),'#354D51')
    seal=rect('plaque_rim','匾额金边',(.99,.031,.092),'gold')
    gate_eave=roof('gate_main_eave','山门当心三间大脊',2.17,.96,.57,True)
    gate_wing=roof('gate_wing_eave','山门次间挑檐',1.06,.86,.43,True)
    gc=[at(gate_eave,0,2.29),at(cross,0,1.88,0,0,(3.42,1.3,1.5)),
        at(fascia,0,2.04,0,0,(2.22,1.5,1.4)),at(plaque,0,1.89,.16),at(seal_word,0,1.89,.215),at(seal,0,1.88,.17),at(seal,0,2.22,.17)]
    for x in [-1.52,-.80,.80,1.52]:
        h=1.66 if abs(x)>1 else 2.10
        gc.extend([at(gatebase,x),at(stepcap,x,.33,0,0,(.57,1,.54))])
        gc.extend(pillar(x,0,.36,h-.26))
    for side in [-1,1]:
        gc.extend([at(gate_wing,side*1.32,1.86),at(goldline,side*1.28,1.72,0,0,(1.0,1.4,1.5)),
                   at(lantern,side*.63,1.5,.15)])
    gate=group('mountain_gate','三间四柱山门牌楼',gc)
    gate_start=len(s.places)
    s.place(gate,30.0813,8.0077)
    for u in [29.427,31.097]:
        s.place(dragon,u,9.44)
    placed_sheet('m_gate_court','山门与门前石兽庭院总图',(30.0813,8.0077),gate_start)

    # Stone pagoda with receding eaves, recessed niches, rake moulding and a finial.
    foot=part('pagoda_foot','塔基八方须弥座','cylinder',(1.34,.22,1.34),'lightstone',segments=8)
    course=part('pagoda_course','密檐叠涩塔檐','cone',(1,.30,1),'#718285',segments=8)
    shaft=part('pagoda_shaft','八角砖塔室','cylinder',(1,1,1),'#C0BCA9',segments=8)
    niche=part('pagoda_niche','塔身佛龛门','arch',(.26,.39,.075),'darkstone')
    tc=[at(foot),at(foot,y=.22,scale=(.82,.55,.82))]
    y=.34
    for n in range(5):
        d=1.10-n*.12; h=.69-n*.077
        tc.extend([at(shaft,0,y,0,0,(d*.71,h,d*.71)),at(course,0,y+h-.02,0,0,(d,1,d))])
        for a in range(0,360,90):
            r=d*.327; rad=a*pi/180;tc.append(at(niche,r*sin(rad),y+.023,r*cos(rad),a,(d,h/.70,.7)))
        y+=h+.19
    tc.append(at(crest,0,y-.1,0,0,(1.05,1.34,1.05)))
    # An approaching disciple reaches the stair on the main path before the
    # masonry shaft. Its footprint and foot are surveyed independently.
    tu,tv=31.1452,-8.8282
    octagon=part('tower_dais','望楼八角青石台','cylinder',(2.12,.204,2.12),'stone',segments=8)
    skirting=part('tower_stylobate','望楼八角束腰线脚','cylinder',(2.20,.062,2.20),'lightstone',segments=8)
    pad=[at(octagon,y=.037),at(skirting),at(skirting,y=.204)]
    oct_points=[(1.008*cos((i+.5)*pi/4),1.008*sin((i+.5)*pi/4)) for i in range(8)]
    for a,b in zip(oct_points,oct_points[1:]+oct_points[:1]):
        if a[1]>.85 and b[1]>.85:
            for side in [-1,1]:
                pad.append(at(stanchion,side*.36,.261,a[1],0,(.61,.65,.61)))
        else:
            for ch in edge(rail,a,b,.261,.75):
                key,x,y,z,rx,ry,rz,sx,sy,sz=ch
                pad.append(at(key,x,y,z,ry,(sx,.65,.66)))
    tower_start=len(s.places)
    s.place(group('watchtower_terrace','望楼八角石坛与围栏',pad),tu,tv,yaw=0)
    s.place(group('watchtower_stair','望楼前阶',[at(steps,scale=(.66,.265,.58)),
            at(stepedge,-.34,0,0,0,(.60,1,.58)),at(stepedge,.34,0,0,0,(.60,1,.58))]),tu,tv+1.16)
    s.place(group('watchtower','后山五层石塔',tc),tu,tv,.265)

    placed_sheet('m_watchtower_court','望楼八角台院与前阶总图',(tu,tv),tower_start)

    # Open quarry, timber derrick and the narrow-gauge winding track.
    # Surveyed profiles of fractured, tilted schist: every elevation is an
    # independent broken polygon, including the irregular crown of each rock.
    def schist(key,label,contour,lean,swatches):
        levels=[]
        for ir,(height,spread,shift) in enumerate([(0,.84,0),(.27,1,.07),(.64,.85,.48),(.91,.48,1)]):
            ring=[]
            for j,(x,z) in enumerate(contour):
                serration=1+.085*sin(1.91*j+.8*ir)
                y=height if ir==0 else height+.11*sin(1.67*j+ir*.75)+.035*cos(j*.83)
                ring.append((x*spread*serration+lean[0]*shift, y,
                             z*spread*serration+lean[1]*shift))
            levels.append(ring)
        return part(key,label,'sections',(1,1,1),swatches[0],rings=levels,swatches=swatches)

    dark=['#596A70','#67797C','#7B8682','#54676D','#85928B','#70807F']
    light=['#A4AFAB','#758B8E','#8C9A96','#B4B6A8','#6D8083']
    rock_a=schist('schist_spire','斜倾云母片岩刀脊',
        [(-.48,-.27),(-.12,-.49),(.31,-.38),(.48,-.03),(.22,.43),(-.24,.5),(-.5,.09)],(.27,-.12),dark)
    rock_b=schist('schist_shelf','石英夹层断阶岩盘',
        [(-.49,-.21),(-.26,-.49),(.19,-.45),(.5,-.14),(.46,.23),(.13,.44),(-.37,.35)],(-.17,.03),light)
    rock_c=schist('schist_split','楔裂暗色崖石',
        [(-.44,-.38),(.02,-.48),(.46,-.22),(.4,.13),(.18,.49),(-.32,.36),(-.5,.03)],(-.20,-.12),dark[::-1])
    def crystal_prism():
        rings=[]
        for radius,height,offset in [(.48,0,0),(.50,.23,.02),(.46,.72,.06),(.05,.98,.18)]:
            rings.append([(radius*cos(2*pi*i/6)+offset,
                           height+(.033*sin(3*i) if height>.4 else 0),radius*sin(2*pi*i/6)) for i in range(6)])
        return part('quartz_shaft','透青六棱石英柱','sections',(1,1,1),'jade',rings=rings,
                    swatches=['#C0DCD1','#89BDB7','#A9D1C8','#66999C','#DAE3D5'])
    crystal=crystal_prism()
    cluster=group('quartz_cluster','共生斜长石英晶簇',[
        at(crystal,0,0,0,0,(.21,.53,.22),roll=-12),
        at(crystal,-.092,0,.045,15,(.13,.37,.14),pitch=18,roll=15),
        at(crystal,.097,0,.069,-10,(.14,.31,.13),roll=-29),
        at(crystal,-.032,0,-.07,26,(.12,.32,.13),pitch=-24)])
    # Heavier strata frame a genuinely recessed opening between two rock legs.
    rocks=[at(rock_a,-.58,0,-.12,-16,(.76,1.06,.87)),
           at(rock_b,-.19,0,-.32,13,(.94,1.27,.84)),
           at(rock_a,.20,0,-.26,-17,(.71,1.60,.62)),
           at(rock_c,.53,0,-.03,40,(.76,.98,.88)),
           at(rock_b,.80,0,.07,32,(.47,.54,.62)),
           at(rock_c,-.50,0,.16,-22,(.46,.49,.60)),
           at(rock_b,-.12,.61,.16,11,(.70,.32,.47)),
           at(cluster,-.46,.56,.04,15,(.67,.85,.67)),
           at(cluster,.29,1.01,-.17,38,(.75,.86,.75)),
           at(cluster,.54,.32,.20,70,(.52,.70,.53))]
    for i,(x,z,scale) in enumerate([(-.62,.36,.18),(-.42,.42,.14),(.49,.49,.19),
                                     (.68,.32,.17),(.74,.49,.12),(.83,.26,.12),(-.72,.22,.13)]):
        rocks.append(at(rock_b if i%2 else rock_c,x,0,z,37*i,(scale,scale*.63,scale*.73)))
    # Short timber drift with a shaded inner face behind the doorway and ties.
    shoring=rect('mine_shoring','巷道支护枕木',(.10,.61,.095),'#715442')
    sleeper=rect('mine_sleeper','矿道横枕',(.57,.075,.11),'#614E43')
    soot=rect('tunnel_end','矿眼深部岩壁',(.45,.49,.12),'#344749')
    gallery=[at(soot,0,.015,-.24),at(rock_c,-.24,0,-.07,0,(.18,.61,.50)),
             at(rock_b,.24,0,-.07,24,(.15,.54,.47))]
    for z in [-.16,.06,.26]:
        gallery.extend([at(shoring,-.27,0,z,0,(1,1,1),roll=-4),
                        at(shoring,.27,0,z,0,(1,1,1),roll=4),
                        at(sleeper,0,.60,z,0,(1.27,1.24,1.2)),at(sleeper,0,0,z)])
    portal=group('mine_drift','木框采掘平硐',gallery)
    rocks.append(at(portal,-.02,0,.28))
    ore=group('ore_seam','折裂灵矿岩脉与矿硐',rocks)
    quarry_start=len(s.places)
    s.place(ore,34.2942,-8.8418)
    # Open quarry derrick. The two legs, boom and ladder meet at the same
    # lashed joint. The working waypoint sits on the open side of the frame.
    timber=rect('hoist_timber','矿架栎木方柱',(.094,1,.100),'#69523E')
    rung=rect('quarry_rung','起重架木梯踏棍',(.245,.035,.048),'#8B7051')
    rope=part('hemp_rope','矿吊绳索','cylinder',(.022,1,.022),'earth',segments=7)
    pulley=turn('pulley','绞盘槽轮',(.23,.110,.23),'darkwood',[(.5,0),(.5,.15),(.33,.22),(.33,.78),(.5,.85),(.5,1)])
    drum=turn('quarry_winch','矿口横置手摇绞盘',(.27,.37,.27),'#72543B',[(.49,0),(.5,.08),(.36,.12),(.36,.88),(.5,.92),(.5,1)])
    bucket=turn('ore_bucket','提矿吊斗',(.27,.20,.27),'bronze',[(.30,0),(.42,.12),(.49,.94),(.5,1)])
    # Rotation around X then Z sends a vertical member to the required endpoint.
    def member(item,foot,head,thickness=1):
        dx,dy,dz=(head[i]-foot[i] for i in range(3))
        length=sqrt(dx*dx+dy*dy+dz*dz)
        pitch=degrees(atan2(dz,hypot(dx,dy)));roll=-degrees(atan2(dx,dy))
        return at(item,*foot,scale=(thickness,length,thickness),pitch=pitch,roll=roll)
    apex=(.22,1.42,-.04);far=(-.66,.082,-.14)
    front=(.56,.02,.28);back=(.46,.02,-.32)
    shaftbeam=group('mine_hoist','木架顶部滑轮和手摇绞盘',[
        at(pulley,*apex,pitch=90),at(drum,.43,.35,.12,pitch=90),at(pulley,.43,.35,.15,pitch=90)])
    frame=[at(shaftbeam),member(timber,front,apex),member(timber,back,apex),
           member(timber,(.42,.42,-.215),(.45,.42,.257),.58)]
    for side in (-1,1):
        frame.append(member(timber,(far[0],far[1],far[2]+side*.09),
                            (apex[0],apex[1],apex[2]+side*.09),.61))
    for i in range(1,12):
        t=i/12
        x,y,z=(far[j]+t*(apex[j]-far[j]) for j in range(3))
        frame.append(at(rung,x,y,z,90))
    derrick=group('quarry_shed','露天采石场斜梯绞盘起重架',frame)
    s.place(derrick,35.067,-7.9589,yaw=-135)
    # The separately pinned west jib reaches from the cloud model's top pulley
    # to the outside track. Its narrow shadow and cable match the painted boom.
    top=(0,1.437,0);tip=(-.812,1.0,.680)
    outrigger=group('quarry_outreach','轨旁系索横吊臂',[
        member(timber,top,tip,.55),member(rope,(.014,1.480,.025),(-.815,1.045,.686)),
        member(rope,tip,(-.812,.72,.680)),at(pulley,-.812,.988,.680,scale=(.48,.56,.48),pitch=90),
        at(bucket,-.812,.658,.680,scale=(.37,.40,.37))])
    s.place(outrigger,34.90,-7.70)
    if hasattr(s,'sheet'):
        s.sheet('m_quarry_machinery','采石场斜架与轨旁吊臂总图',[
            at(derrick,0,0,0,-135),at(outrigger,-.167,0,.2589)])
    # Narrow-gauge hand tub at the active face, clear of the quarry waypoint.
    tire=turn('tub_wheel','矿车铸铁带缘车轮',(.19,.072,.19),'darkstone',
              [(.44,0),(.50,.10),(.50,.34),(.40,.37),(.40,1)])
    tub=part('tub','矿车铆铁敞斗','sections',(.48,.29,.32),'bronze',rings=[
        [(-.17,0,-.10),(.17,0,-.10),(.17,0,.10),(-.17,0,.10)],
        [(-.24,.27,-.16),(.24,.27,-.16),(.24,.27,.16),(-.24,.27,.16)],
        [(-.215,.27,-.134),(.215,.27,-.134),(.215,.27,.134),(-.215,.27,.134)],
        [(-.15,.036,-.084),(.15,.036,-.084),(.15,.036,.084),(-.15,.036,.084)]],
        swatches=['#8C755D','#776754','#8F8064'])
    cart=[at(tub,0,.15),at(rock_b,-.06,.22,0,0,(.24,.16,.16)),at(rock_c,.065,.23,0,33,(.18,.19,.14))]
    for x in [-.15,.15]:
        for z in [-.125,.125]:
            cart.append(at(tire,x,.095,z,0,(1,1,1),pitch=90 if z>0 else -90))
    plank=rect('tub_plank','矿车旧栎木侧板',(.47,.057,.024),'#967350')
    strap=rect('tub_strap','矿车铁箍',(.024,.245,.029),'#675D4A')
    for side in (-1,1):
        for i in range(4):
            cart.append(at(plank,0,.190+.056*i,side*(.126+.006*i)))
        for x in (-.21,.18):
            cart.append(at(strap,x,.178,side*.151))
    chassis=group('ore_cart_chassis','铆铁包边木斗矿车底架',cart)
    cart_id=group('ore_cart','窄轨手推矿车',[at(chassis,scale=(1.88,1.48,1.60))])
    s.place(cart_id,36.36,-7.792,yaw=7)
    railiron=rect('mine_irontrack','手推车窄轨',(1.06,.047,.035),'darkstone')
    track=group('ore_track','采矿手推轨道',[
        *[at(sleeper,x,0,0,90,(.68,.39,.72)) for x in [-.45,-.225,0,.225,.45]],
        at(railiron,0,.026,-.126),at(railiron,0,.026,.126)])
    # Centreline survey of the original exposed quarry loop. The curve follows
    # the downhill rock edge and passes under both wheel axles of the ore tub.
    route=[(32.581,-9.013),(32.572,-8.706),(32.671,-8.383),(32.865,-8.107),
           (33.137,-7.858),(33.432,-7.681),(33.730,-7.583),(34.098,-7.579),
           (34.573,-7.608),(35.084,-7.648),(35.643,-7.711),(36.226,-7.774),(36.767,-7.843)]
    for i,((u,v),(cu,cv)) in enumerate(zip(route,route[1:])):
        length=hypot(cu-u,cv-v)
        joint=group('quarry_track_'+str(i+1),'采区弯线窄轨',[at(track,scale=(length/1.06,1,1.57))])
        s.place(joint,(u+cu)/2,(v+cv)/2,yaw=-degrees(atan2(cv-v,cu-u)))

    handle=part('pick_handle','开山镐硬木柄','cylinder',(.041,.45,.041),'wood',segments=8)
    pickblade=part('pick_blade','锻铁镐锋','sections',(.36,.097,.072),'darkstone',rings=[
        [(-.22,0,-.013),(-.18,0,-.02),(-.18,0,.02),(-.22,0,.013)],
        [(-.072,.097,-.031),(.025,.097,-.031),(.025,.097,.031),(-.072,.097,.031)],
        [(.101,.081,-.023),(.175,.081,-.011),(.175,.081,.011),(.101,.081,.023)]])
    pick=group('prospector_pick','矿工开山镐',[at(handle,0,0,0,0,(1,1,1),roll=-12),
             at(pickblade,.086,.407,0)])
    s.place(pick,34.53,-8.51,yaw=-24)
    placed_sheet('m_quarry_court','灵矿采场与环山窄轨总图',(34.85,-8.50),quarry_start)

    # Lotus pond: four cut-stone edges, glazed coping, aquatic leaves and flowers.
    basin=rect('pond_bed','池底深青石',(2.64,.15,3.18),'darkstone')
    water=rect('pond_water','池心水面',(2.39,.034,2.94),'#648987')
    coping=rect('coping','青石池沿条石',(1,.13,.17),'stone')
    iris=part('lotus_leaf','碗莲圆叶','cylinder',(.28,.024,.25),'#719377',segments=10)
    petal=part('lotus_petal','粉荷匙状花瓣','ellipsoid',(.095,.115,.050),'#DFAFA1',segments=8)
    seed=part('lotus_center','莲房','cylinder',(.065,.053,.065),'#B8A261',segments=7)
    stem=part('lotus_stem','莲梗','cylinder',(.021,.18,.021),'#73876A',segments=6)
    flower=[at(stem),at(seed,0,.18)]
    for i in range(7):
        a=2*pi*i/7
        flower.append(at(petal,.043*sin(a),.135,.043*cos(a),degrees(a),(1,1,1),pitch=29))
    blossom=group('flower','水面碗莲',flower)
    pond=[at(basin),at(water,y=.132)]
    for z in [-1.53,1.53]:
        pond.append(at(coping,0,.13,z,0,(2.65,1,1)))
    for x in [-1.25,1.25]:
        pond.append(at(coping,x,.13,0,90,(3.12,1,1)))
    for dx,dz,pads in [(-.59,.62,4),(.55,.13,4),(-.25,-.83,3),(.64,-.77,2)]:
        for j in range(pads):
            a=.7+j*2.399
            pond.append(at(iris,dx+sin(a)*.22,.17,dz+cos(a)*.18,degrees(a),(1+j*.06,1,.9)))
        pond.append(at(blossom,dx,.17,dz))
    for x in [-1.24,1.24]:
        for z in [-1.50,1.50]:
            pond.append(at(stanchion,x,.22,z,0,(.78,.62,.78)))
    for x in [-1.24,1.24]:
        pond.extend(edge(rail,(x,-1.47),(x,1.47),.19,.97))
    for z in [-1.48,1.48]:
        pond.extend(edge(rail,(-1.24,z),(1.24,z),.19,.85))
    s.place(group('lotus_court','白石方塘与莲台',pond),23.981,5.247)

    # Terrace herb nursery. Beds, drying pavilion and fence sections sort separately.
    bedsoil=rect('rich_soil','药畦培土',(1.81,.11,.91),'#76624B')
    plank=rect('bed_plank','药畦边框',(1,.16,.075),'#73634A')
    blade=part('sage_leaf','披针形药叶','ellipsoid',(.095,.27,.044),'#648565',segments=6)
    bloom=part('herb_bloom','浅紫花穗','cone',(.088,.11,.088),'#A493A0',segments=6)
    rosette=[]
    for i in range(5):
        a=2*pi*i/5
        rosette.append(at(blade,sin(a)*.035,0,cos(a)*.035,degrees(a),(1,1,1),pitch=37))
    rosette.append(at(bloom,0,.18,0))
    plant=group('sage','药圃灵草分株',rosette)
    soilbox=[at(bedsoil)]
    for z in [-.46,.46]:
        soilbox.append(at(plank,0,0,z,0,(1.89,1,1)))
    for x in [-.92,.92]:
        soilbox.append(at(plank,x,0,0,90,(.93,1,1)))
    for i,x in enumerate([-.66,-.23,.23,.66]):
        for j,z in enumerate([-.24,.20]):
            soilbox.append(at(plant,x,.11,z,i*23+j*57,(.88+.10*j,1+.17*((i+j)%3),.90)))
    herbbed=group('herb_bed','木框分垄苗畦',soilbox)
    flowerbed=group('herb_flower_bed','石缘花药苗畦',soilbox)
    grass=[]
    # Leave both the southern tending aisle and the side work bay open.
    # The two standing points are (33.85,5.65) and (34.55,5.65).
    rows=[(33.34,3.43,0),(35.46,3.43,0),(33.34,4.65,0),(35.46,4.65,0),
          (37.16,4.65,90),(33.47,6.40,0)]
    for index,(u,v,yaw) in enumerate(rows):
        crop=flowerbed if index in (0,3,4) else herbbed
        s.place(crop,u,v,yaw=yaw)
        grass.append(at(crop,u-35.13,0,v-4.673,yaw))
    stake=part('bamboo_post','药圃竹篱竿','cylinder',(.057,.55,.057),'#82714E',segments=6)
    bamboo=rect('bamboo_bar','药圃竹篾横档',(1,.045,.05),'#8B815F')
    weave=[at(bamboo,0,.19),at(bamboo,0,.38)]
    for x in [-.5,-.25,0,.25]:
        weave.append(at(stake,x))
    crop_fence=group('garden_fence','药田竹篱一间',weave)
    # Keep the historical eastern approach and the active southern tending gate.
    hedges=[((32.24,2.68),(37.94,2.68)),((32.24,2.68),(32.24,6.65)),((32.24,6.65),(34.68,6.65)),((35.72,6.65),(37.94,6.65)),
            ((37.94,6.65),(37.94,3.88))]
    for idx,(a,b) in enumerate(hedges):
        bays=edge(crop_fence,a,b,0,1)
        span=group('garden_fence_'+str(idx),'苗圃竹篱边段',[at(crop_fence,scale=(bays[0][7],1,1))])
        for _,x,y,z,rx,ry,rz,sx,sy,sz in bays:
            s.place(span,x,z,yaw=ry)
            grass.append(at(span,x-35.13,0,z-4.673,ry))
    workingtop=rect('rack_tray','百草阴干竹匾',(.77,.055,.47),'#A38C5E')
    shade=roof('drying_eave','药圃阴干棚双坡顶',1.22,.97,.35,True)
    drying=[at(shade,0,1.0),at(workingtop,0,.29),at(workingtop,0,.57),
            *[at(stake,x,0,z,0,(1.24,1.9,1.24)) for x in [-.40,.40] for z in [-.28,.28]]]
    dryhut=group('drying_shed','药圃晾晒棚',drying)
    s.place(dryhut,36.30,6.18);grass.append(at(dryhut,1.17,0,1.507))
    jar=turn('watering_urn','药圃储水陶瓮',(.40,.43,.40),'#85715E',[(.28,0),(.41,.10),(.5,.50),(.44,.80),(.30,.87),(.33,.97),(.29,1)])
    s.place(jar,37.41,3.55);grass.append(at(jar,2.28,0,-1.123))
    if hasattr(s,'sheet'):
        s.sheet('m_herb_garden','药圃苗畦与晾晒棚总图',grass)

    # Circular formation, its six lamps and the engraved compass are three layers.
    drum=part('array_base','聚灵坛十二方石基','cylinder',(4.04,.20,4.04),'stone',segments=32)
    top=part('array_paving','聚灵坛青石铺面','cylinder',(3.82,.107,3.82),'#607A82',segments=48)
    rim=part('array_rim','阵盘青铜包沿','ring',(3.80,.052,3.80),'bronze',inner=.959,segments=48)
    inscribe=part('array_line','定星细金环','ring',(1,.025,1),'#C4AC67',inner=.968,segments=48)
    dash=rect('gua_mark','八卦铜条',(.31,.032,.045),'#CCA963')
    medallion=part('array_center','聚灵玉心','cylinder',(.46,.062,.46),'#90AF9C',segments=12)
    circle=[at(drum),at(top,y=.18),at(rim,y=.29),at(medallion,y=.3)]
    for d in [.68,1.46,2.20,3.25]:
        circle.append(at(inscribe,0,.288,0,0,(d,1,d)))
    for i in range(8):
        a=i*pi/4
        for j,r in enumerate([1.24,1.37,1.50]):
            x,z=r*sin(a),r*cos(a)
            if i & (1<<j):
                for sign in [-1,1]:
                    circle.append(at(dash,x+sign*.095*cos(a),.292,z-sign*.095*sin(a),degrees(a),(.43,1,1)))
            else:
                circle.append(at(dash,x,.292,z,degrees(a)))
    array=group('array_disc','聚灵阵铜饰八卦台',circle)
    s.place(array,40.554,4.399)
    lamps=[(39.41,2.88),(42.16,3.15),(42.64,6.44),(42.25,6.91),(39.99,6.61),(38.74,4.71)]
    for u,v in lamps:
        s.place(lamp,u,v)
    if hasattr(s,'sheet'):
        s.sheet('m_array','聚灵台六引灯总图',[at(array),*[at(lamp,u-40.554,0,v-4.399) for u,v in lamps]])

    # Stone rails follow the surveyed slant of the island's perimeter. Leave the
    # mountain gate and east bridge thresholds unobstructed.
    post_high=group('bridge_pier','东桥口抱石柱',[at(postbase,scale=(1.9,1.5,1.9)),
         at(post,0,.12,0,0,(1.55,1.9,1.55)),at(postcap,0,.72,0,0,(1.5,1.3,1.5))])
    s.place(post_high,43.94,-5.27);s.place(post_high,44.01,-3.13)
    perimeter=[
        ('west_front',(21.756,9.05),(28.21,8.75)),
        ('south_front',(32.28,8.66),(44.11,7.83)),
        ('east_front',(44.11,7.83),(44.01,-3.13)),
        ('east_back',(43.94,-5.27),(43.57,-7.69)),
        # The rear wall ends east of the mountains and resumes west of the
        # pagoda. The original quarry and its rail loop form an exposed edge.
        ('back_east',(43.57,-7.69),(40.42,-7.922)),
        ('back',(29.47,-8.730),(22.69,-9.23)),
        ('west',(22.69,-9.23),(21.756,9.05))]
    for key,a,b in perimeter:
        bays=edge(rail,a,b,0,1.32)
        seg=group('perimeter_'+key,'沿崖白石栏板',[at(rail,scale=(bays[0][7],1,1))])
        for _,x,y,z,rx,ry,rz,sx,sy,sz in bays:
            s.place(seg,x,z,yaw=ry)

    # A lifted roof follows the same part boundaries as the carpentry drawings.
    # The front shutters open with it, so the courtyard view can see into a room.
    s.cutaway('m_hall_roof','m_hall_front_facade','m_annex_roof','m_annex_front_facade',
              'm_porch_roof','m_dorm_entry_eave','m_dorm_door_shutters','m_drying_eave',
              *['m_dorm_'+r[0]+ending for r in dorm_rows for ending in ['_roof','_front_facade','_near_wall']])
