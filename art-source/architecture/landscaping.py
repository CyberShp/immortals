"""Source-matched courtyard plantings, each independently sorted at its root."""
from math import cos, radians, sin


def design(s):
    def ref(key,x=0,y=0,z=0,yaw=0,scale=(1,1,1),pitch=0,roll=0):
        return (key,x,y,z,pitch,yaw,roll,*scale)

    def part(key,label,shape,dimensions,color,**options):
        return s.part('planting-'+key,label,shape,dimensions,color,**options)

    def group(key,label,children):
        return s.group('planting-'+key,label,children)

    # Both fern pinnae and the rachis curve along the same ascending frond.
    # Each leaflet has a folded top surface and tapers at its insertion and tip.
    leaflet=part('pinna','石蕨·羽状小叶','sections',(.045,.062,.11),'#81905c',rings=[
        [(-.001,0,-.001),(.001,.001,-.002),(.002,0,.001),(.001,-.001,.001)],
        [(-.017,.021,.035),(-.004,.027,.030),(.020,.024,.040),(.005,.017,.039)],
        [(-.015,.035,.070),(0,.042,.067),(.019,.037,.070),(.001,.029,.073)],
        [(-.001,.055,.107),(0,.058,.106),(.002,.056,.108),(.001,.053,.109)]],
        swatches=['#637c48','#8f9e62','#758d50','#82975b'])
    stem=part('fern-rachis','石蕨·羽轴','sections',(.014,.27,.24),'#79865a',rings=[
        [(x*w,h,z+q*w) for x,q in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        for h,z,w in [(0,0,.006),(.066,.025,.005),(.155,.073,.004),
                      (.222,.138,.003),(.25,.194,.002),(.251,.242,.001)]])
    spray=[ref(stem)]
    for i,(y,z) in enumerate([(.060,.023),(.095,.041),(.135,.064),(.172,.093),
                                (.200,.117),(.223,.153),(.239,.179),(.247,.210)]):
        size=(.91,.98,1,.94,.82,.68,.51,.33)[i]
        for side in (-1,1):
            spray.append(ref(leaflet,0,y+(side+1)*.001,z,side*(67-i*2),
                             (size,size*.70,size)))
    frond=group('fern-frond','石蕨·一回羽片',spray)
    fern=group('fern-tuft','石蕨·放射叶簇',[
        ref(frond,0,0,0,i*137.5,(.78+(i%3)*.11,.78+(i%4)*.10,.78+(i%3)*.11),
            pitch=(-17 if i in (1,5) else 12+i%2*6)) for i in range(7)])
    outline=[(-.42,-.26),(-.12,-.48),(.27,-.42),(.47,-.13),(.42,.25),(.12,.44),(-.35,.39),(-.49,.05)]
    rock=part('lichen-stone','庭石·青灰皴面','sections',(1,1,1),'#909b87',rings=[
        [(x*radius+dx,y+(i%3)*rough,z*radius) for i,(x,z) in enumerate(outline)]
        for radius,dx,y,rough in [(.83,0,0,0),(1,.015,.21,.027),(.83,.08,.58,.053),(.55,.15,.84,.048)]],
        swatches=['#74847f','#89948b','#9fa697','#687b78','#a5aa93','#819187'])
    grass_blade=part('sedge-blade','石隙·莎草长叶','sections',(.022,.24,.09),'#909561',rings=[
        [(-.004,0,-.001),(.004,0,-.001),(.004,.001,.001),(-.004,.001,.001)],
        [(-.012,.14,.035),(0,.145,.030),(.012,.14,.036),(0,.136,.039)],
        [(-.001,.23,.088),(0,.233,.089),(.001,.23,.091),(0,.229,.090)]],
        swatches=['#86935e','#9aa16b','#748552'])
    tussock=group('sedge','石隙·莎草簇',[
        ref(grass_blade,yaw=43*i,scale=(1,.67+i%3*.14,.8+i%4*.14),pitch=i%3*7)
        for i in range(9)])
    pad=part('moss','园石·苍苔','ellipsoid',(.35,.044,.23),'#85936a',segments=12,rings=3)
    fern_cluster=[ref(rock,-.035,0,-.050,18,(.56,.43,.39)),
        ref(rock,.219,0,-.071,37,(.30,.235,.25)),ref(rock,-.256,0,.062,119,(.251,.18,.22)),
        ref(rock,.209,0,.104,31,(.22,.12,.15)),ref(pad,-.060,.010,.043,41,(1.76,.72,1.36)),
        ref(fern,-.210,.042,.055,192,(.65,.86,.63)),ref(fern,.137,.025,.080,41,(.71,.88,.59)),
        ref(fern,.133,.040,-.08,155,(.63,.99,.71)),ref(tussock,-.131,.008,-.054,24,(.8,.94,.78)),
        ref(tussock,.264,.020,.077,43,(.55,.67,.57))]
    native_ferns=group('fern-bank','景石蕨草组合',fern_cluster)
    s.group('planted-ferns','院墙小景·景石石蕨',[ref(native_ferns,.006,0,.005,
            scale=(1.1334,.994,1.0585))])
    # The same named modules used in the residence's stone garden provide the
    # swept trunk, the secondary branches and the horizontally layered crowns.
    pine_cluster=[ref('m_court_pine',-.123,.015,-.048,0,(1.13,1.043,.742)),
        ref(rock,.173,0,.085,-17,(.58,.44,.37)),ref(rock,-.219,0,.125,29,(.32,.27,.25)),
        ref(rock,.301,0,-.090,42,(.27,.21,.21)),ref(pad,.03,.005,.075,51,(2.22,.9,1.7)),
        ref(fern,-.274,.022,.046,-56,(.49,.64,.48)),ref(tussock,.282,.04,.113,29,(.64,.69,.67))]
    native_pine=group('pine-bank','古松苔石组合',pine_cluster)
    s.group('planted-pine','庭院松石·横斜古松',[ref(native_pine,-.003,.0001,0,
            scale=(1.014,.761,1.028))])

    # Coordinates are feet measured from the original 3600 x 1920 art, then
    # kept clear of the door approaches, named work stations and movement routes.
    compounds={'palace':('m_palace_precinct',26.92,-3.87),'dorm':('m_dorm_court',35.10,-2.25),
               'gate':('m_gate_court',30.0813,8.0077),'garden':('m_herb_garden',35.13,4.673),
               'array':('m_array',40.917,4.815)}
    def plant(site,species,u,v,yaw):
        key='planted-'+species
        s.place(key,u,v,yaw=yaw)
        sheet,cx,cz=compounds[site]
        s.assets[sheet]['children'].append(ref(key,u-cx,0,v-cz,yaw))
    specimens=[
        ('palace','ferns',24.30,-.265,6),('palace','ferns',28.82,-.93,6),
        ('dorm','pine',33.83,.45,0),('dorm','ferns',37.50,.55,-16),
        ('dorm','ferns',37.56,-2.67,83),('dorm','ferns',37.26,-4.48,73),
        ('dorm','pine',32.49,.43,0),('dorm','pine',34.878,-4.537,120),
        ('dorm','pine',37.317,-3.594,18),('dorm','pine',37.92,.62,84),
        ('gate','pine',32.54,8.28,180),('gate','ferns',28.02,8.14,24),
        ('garden','pine',32.96,6.12,0),('garden','ferns',38.92,6.75,22),
        ('array','pine',43.20,6.10,-35),('array','ferns',39.90,6.92,40),
        ('array','ferns',42.68,3.78,55),('array','ferns',42.98,5.24,16),
    ]
    for specimen in specimens:
        plant(*specimen)

    # Two tiers and wandering placement across the strip avoid a hedge of
    # identical silhouettes. The soil shelves meet, while the fern tips overlap.
    turf=part('border-turf','花境·榔榆叶苔土','prism',(1.55,.032,.33),'#829062',
              points=[(-.5,-.33),(-.34,-.47),(-.10,-.40),(.18,-.46),(.38,-.31),(.5,-.40),
                      (.50,.36),(.28,.45),(.07,.33),(-.15,.47),(-.38,.42),(-.5,.29)])
    s.assets[turf]['painting']='garden-soil'
    edging=[ref(turf),ref(rock,-.51,.004,.018,18,(.29,.21,.21)),
            ref(rock,.19,.004,-.024,63,(.36,.24,.23)),ref(rock,.39,.007,.031,44,(.17,.12,.14))]
    for i,(x,z,f) in enumerate([(-.68,.012,.47),(-.45,-.018,.54),(-.24,.029,.72),
            (-.07,-.035,.59),(.094,.044,.61),(.32,-.032,.54),(.52,.018,.75),(.69,-.022,.45)]):
        edging.append(ref(fern,x,.023,z,i*103,(f*.97,f,f*.77)))
        if i in (1,4,7):
            edging.append(ref(tussock,x+.045,.018,z-.035,i*55,(f,f*.89,f)))
    native_border=group('border-bed','花境·连续窄蕨床',edging)
    s.group('planted-border','院墙花境·沿石蕨草窄带',[
        ref(native_border,scale=(.964,1.30,.945))])
    bark=part('cypress-bark','青柏·直干鳞皮','lathe',(.093,1.09,.093),'#655943',
              segments=8,profile=[(.50,0),(.38,.13),(.34,.42),(.22,.72),(.08,1)])
    # A narrow, tapered tree with scale-leaf sprays in ascending whorls.
    def cypress_spray(number,color,light,dark):
        rings=[]
        for j,(radius,h) in enumerate([(.30,0),(.97,.08),(1,.17),(.70,.26),(.35,.34),(.04,.41)]):
            ring=[]
            for i in range(9):
                a=radians(i*40)
                r=radius*(.085+.015*sin(i*5.1+number))
                ring.append((r*cos(a),h+.007*sin(i*1.8+j),r*sin(a)+h*.18))
            rings.append(ring)
        return part('cypress-shoot-'+str(number),'青柏·鳞叶枝梢 '+str(number),
            'sections',(.21,.42,.24),color,rings=rings,swatches=[color,dark,color,light])
    sprays=[cypress_spray(1,'#4d6955','#668063','#405d50'),
            cypress_spray(2,'#56745c','#789373','#475f52'),
            cypress_spray(3,'#648062','#839b70','#526e59')]
    tree=[ref(bark),ref(rock,-.109,.010,.027,51,(.26,.16,.20)),
          ref(pad,-.01,.001,.035,15,(1.11,.67,1.12)),ref(tussock,.095,.023,-.072,144,(.5,.61,.48))]
    for i in range(27):
        h=.21+.034*i
        radius=.138*(1-.63*i/26)+.031*sin(i*.66)
        angle=i*137.5
        a=radians(angle)
        tree.append(ref(sprays[(i*5)%3],radius*sin(a),h,radius*cos(a),angle,
                  (.88-.24*i/26,.86+.15*sin(i),.85-.23*i/26),pitch=10+.5*(26-i)))
    tree.extend([ref(sprays[1],-.014,1.04,.003,45,(.61,.86,.63)),
                 ref(sprays[2],.015,.988,.021,196,(.58,.86,.59))])
    native=group('cypress-crown','青柏·风剪鳞叶树冠',tree)
    s.group('planted-cypress','府院·瘦青柏',[ref(native,scale=(.921,.942,.826))])

    # Wall-rooted borders run along the mansion's east side and inside the
    # southern wall, with a deliberate break at the door. Shorter runs shelter
    # the herb beds and the side of the tea pavilion. The front walk stays open.
    borders=[
        # Eastern outer wall, four joined beds and a break at its rear return.
        (37.15,-4.77,99),(37.39,-3.26,-81),(37.63,-1.77,99),(37.87,-.28,-81),
        # East and west halves of the inner front wall; the gate opens between them.
        (32.75,.622,-175),(33.87,.620,5),(36.76,.625,-175),
        # Outside of the west return, alongside the original narrow walkway.
        (31.59,-5.02,90),(31.59,-3.51,-90),(31.59,-1.98,90),
        # Against the back wall there is a similar break at the roofed buildings.
        (32.46,-5.73,180),(34.71,-5.74,0),(36.10,-5.62,175),
        # Nursery banks occupy the band permitted between the fence and the rows.
        (32.47,5.19,90),(32.47,3.70,-90),(33.48,6.34,0),(37.62,4.34,-90),
        (37.58,5.77,90)]
    for u,v,yaw in borders:
        plant('dorm' if v<2 else 'garden','border',u,v,yaw)
    for u,v,yaw in [(32.03,-4.54,-19),(37.94,-.20,16),(37.08,-5.19,133),
                    (32.81,5.26,151),(35.54,3.17,-29),(37.12,5.63,48)]:
        plant('dorm' if v<2 else 'garden','cypress',u,v,yaw)
