"""Carved stone, water planting and tea-yard fittings measured from the map art."""
from math import atan2, ceil, cos, degrees, hypot, pi, radians, sin


def design(s):
    first_placement=len(s.places)

    def part(name, label, shape, size, color, **options):
        key = "court-" + name
        s.part(key,label,shape,size,color,**options)
        return key

    def group(name,label,members):
        key="court-"+name
        s.group(key,label,members)
        return key

    def ref(key,x=0,y=0,z=0,rotation=(0,0,0),scale=(1,1,1)):
        return (key,x,y,z,*rotation,*scale)

    def box(key,label,dimensions,color):
        return part(key,label,"box",dimensions,color)

    def turned(key,label,dimensions,color,profile,segments=16):
        return part(key,label,"lathe",dimensions,color,profile=profile,segments=segments)

    # The white walking band sits over the old blue disk at its perimeter,
    # between the copper inlay and the low stone fence. Its voussoirs have joints.
    ring_center=(40.917,4.815)
    # The original PNG has six separately extracted lamp silhouettes. Their
    # measured feet and crown heights locate the drum and its projecting piers.
    stations=[(39.3408,2.8047,.012),(42.1379,3.1315,.012),(42.5781,6.3941,.270),
              (42.1279,6.7948,.270),(39.9590,6.4509,.012),(38.6683,4.6672,.012)]
    lamp_places=iter(stations)
    for i,(key,pos,ang,opts) in enumerate(s.places):
        if key=="m_array_disc":
            s.places[i]=(key,(ring_center[0],pos[1],ring_center[1]),ang,opts)
        elif key=="m_spirit_lamp":
            u,v,sy=next(lamp_places)
            s.places[i]=(key,(u,sy,v),ang,opts)
    assembly=s.assets["m_array"]["children"]
    assembly[:]=[c for c in assembly if c[0]!="m_spirit_lamp"]
    assembly.extend(ref("m_spirit_lamp",u-ring_center[0],y,v-ring_center[1]) for u,v,y in stations)
    # Pin the existing bronze lip to the smaller enamel disk, inside the new walkway.
    s.assets["m_array_rim"]["size"]=(2.87,.052,2.87)
    s.assets["m_array_base"]["size"]=(3.78,.20,3.78)
    s.assets["m_array_paving"]["size"]=(3.67,.107,3.67)
    # On the painting the lanterns sit on slender shafts under little dark
    # bronze hoods. A raised corner and pinched upper section define each eave.
    lamp=s.assets["m_spirit_lamp"]
    outline=[(-1,-1),(0,-1),(1,-1),(1,0),(1,1),(0,1),(-1,1),(-1,0)]
    def hood_rings(levels):
        return [[(x*r,h+(raise_tip if x and z else 0),z*r) for x,z in outline]
                for r,h,raise_tip in levels]
    copper_hood=part("lamp-copper-hood","聚灵石灯·铜作四角笠","sections",(.44,.20,.44),
             "#514c42",rings=hood_rings([(.211,.006,.040),(.215,.022,.041),
                 (.132,.066,.003),(.066,.125,0),(.031,.187,0)]),
             swatches=["#4c4b43","#605b4b","#454841","#6a6251"])
    hood_lip=part("lamp-rolled-hem","聚灵石灯·卷铜檐口","sections",(.44,.06,.44),
             "#9b865d",rings=hood_rings([(.217,.014,.040),(.220,.023,.041)]))
    lamp_parts=[]
    for key,x,y,z,rx,ry,rz,sx,sy,sz in lamp["children"]:
        width=.59 if key=="m_lantern_shaft" else .66
        if key=="m_lantern_hood":
            key=copper_hood
            lamp_parts.append(ref(hood_lip,x*.66,y*.82,z*.66,(rx,ry,rz),(sx*.66,sy*.82,sz*.66)))
        lamp_parts.append(ref(key,x*.66,y*.82,z*.66,(rx,ry,rz),(sx*width,sy*.82,sz*width)))
    native_lamp=group("bronze-lantern","聚灵阵·雕铜引灯",lamp_parts)
    lamp.update(label="聚灵阵·铜笠引灵石灯",children=[ref(native_lamp,scale=(.716,.668,.710))])
    polar=[]
    for u,v,y in stations:
        x,z=u-ring_center[0],v-ring_center[1]
        polar.append((degrees(atan2(z,x))%360,hypot(x,z),y))
    def delta(a,b):
        return abs((a-b+180)%360-180)
    def rail_radius(a):
        # Fit a smooth periodic outline through the six plinth centres traced
        # above. Even the two close foreground plinths meet it within 0.031 grid.
        t=radians(a)
        return 2.19990-.03170*cos(t)-.13547*sin(t)-.02753*cos(2*t)+.23612*sin(2*t)
    def recess(a):
        return max((.205*cos(radians(18*delta(a,angle)))**2 for angle,_,_ in polar
                    if delta(a,angle)<5),default=0)
    def outline_ring(y,extra):
        return [((rail_radius(a)+extra-recess(a))*cos(radians(a)),y,
                 (rail_radius(a)+extra-recess(a))*sin(radians(a))) for a in range(0,360,2)]
    drum=part("round-band-base","聚灵坛·灯础与坛体连砌石鼓","sections",(4,.275,4),"#9ea9a8",
              rings=[outline_ring(h,ext) for h,ext in [(-.014,.136),(.049,.122),(.092,.069),
                    (.187,.062),(.226,.073),(.273,.088)]],
              swatches=["#9ba4a2","#8e9a98","#a6ada7","#929f9e","#9ea7a2"])
    band=[ref(drum)]
    # Each pair of adjacent stones shares the same surveyed radial section.
    # The narrow bevel dips into the mortar at each joint. This leaves a true
    # curved walk without wedge-shaped gaps as the wall passes a lamp pier.
    for sector,key in enumerate(("round-coping","round-coping-damp")):
        rings=[]
        for tick in range(181):
            a=sector*180+tick
            samples=((a,.047),) if tick in (0,180) else (
                    ((a-.10,.052),(a,.047),(a+.10,.052)) if tick%6==0 else ((a,.052),))
            for deg,top in samples:
                t=radians(deg);outer=rail_radius(deg)+.085-recess(deg)
                rings.append([(r*cos(t),h,r*sin(t)) for r,h in
                       [(1.421,top),(outer,top),(outer,0),(1.421,0)]])
        coping=part(key,"聚灵坛·"+("东南" if sector==0 else "西北")+"弧面细缝压顶石",
                    "sections",(4.8,.052,4.8),"#b4b9af",rings=rings)
        band.append(ref(coping,y=.274))
    # Each foreground lamp stands on a projecting, stepped dressed-stone pier
    # bonded into the retaining wall. The other four stand at its lower grade.
    pierfoot=box("disc-pier-foot","聚灵坛·灯台墩足",(.270,.069,.270),"#9ca59e")
    pierbody=box("disc-pier-body","聚灵坛·束腰灯台基",(.228,.149,.228),"#a9afa6")
    piercap=box("disc-pier-cap","聚灵坛·四方承灯石",(.265,.052,.265),"#b8bcb1")
    for u,v,y in stations:
        if y>.20:
            x,z=u-ring_center[0],v-ring_center[1]
            band.extend([ref(pierfoot,x,0,z),ref(pierbody,x,.069,z),ref(piercap,x,.218,z)])
    for angle,radius,wide,high,spin in [(6,2.01,.48,.34,41),(17,2.03,.34,.23,81),
              (26,2.03,.39,.25,8),(48,2.36,.39,.22,114),(112,1.98,.32,.24,66),
              (122,2.00,.40,.31,24),(303,2.15,.37,.26,149),(315,2.02,.34,.28,81)]:
        a=radians(angle)
        band.append(ref("land-stone"+str(spin%4),radius*cos(a),-.018,radius*sin(a),
                        (0,spin,0),(wide,high,wide*.79)))
    terrace=group("ceremonial-walk","聚灵坛·连砌灯座与弧石围台",band)
    s.place(terrace,*ring_center,terrain=True,depth=-32)

    # A single bay is a chord. A pierced tablet has a genuine opening between
    # the traverses; the stone caps overlap the mortises at both ends.
    stile=box("baluster-stile","聚灵坛·方梃",(.053,.22,.065),"#c5ccc6")
    bar=box("curved-rail-bar","聚灵坛·穿榫横栏",(1,.066,.08),"#c0c6bf")
    fillet=box("rail-fillet","聚灵坛·阴线",(1,.018,.084),"#8e9c9a")
    newel_base=box("newel-base","聚灵坛·望柱方础",(.145,.067,.145),"#a1aeaa")
    newel=box("newel","聚灵坛·细石望柱",(.112,.42,.112),"#c9cdc0")
    collar=turned("newel-collar","聚灵坛·八角束颈",(.154,.070,.154),"#9fa9a2",
                  [(.45,0),(.50,.23),(.50,.80),(.37,1)],8)
    bead=turned("newel-bead","聚灵坛·桃尖柱帽",(.125,.099,.125),"#b6baac",
                [(.36,0),(.48,.20),(.50,.44),(.33,.73),(.08,1)],10)
    post=group("disc-newel","聚灵坛·弧栏望柱",[ref(newel_base),ref(newel,y=.055),
               ref(collar,y=.431),ref(bead,y=.489)])
    step=part("disc-stair","聚灵坛·白石登坛踏跺","stairs",(1.09,.322,.58),
              "#cdcec2",steps=5)
    stair_side=part("disc-stair-cheek","聚灵坛·踏跺垂带","stairs",(.108,.381,.60),
                    "#adb8b4",steps=5)
    stairs=group("disc-entry","聚灵坛·西南开口登阶",[
        ref(step),ref(stair_side,-.555),ref(stair_side,.555)])
    s.place(stairs,41.532,7.115,terrain=True,depth=-22)
    lamps=[(u,v) for u,v,_ in stations]
    seats=[(38.35,4.1),(37.7,2.45),(39.4,1.2),(38.694,4.087),(39.094,2.941),(40.247,2.547)]
    def endpoint(deg):
        a=radians(deg)
        radius=rail_radius(deg)
        return (ring_center[0]+radius*cos(a),ring_center[1]+radius*sin(a))
    def clear(deg):
        if 64<deg%360<92 or 254<deg%360<284:  # southwest stair and northeast approach
            return False
        u,v=endpoint(deg)
        return (all(hypot(u-x,v-z)>.25 for x,z in seats)
                and all(hypot(u-x,v-z)>.16 for x,z in lamps))

    # Keep short bays immediately beside a lamp or a sitting position instead
    # of deleting the whole angular sector in which that reserved opening falls.
    ranges=[]
    start=None
    for a in range(362):
        allowed=a<=360 and clear(a)
        if allowed and start is None:
            start=a
        if not allowed and start is not None:
            if a-start>=4:
                ranges.append((start,a-1))
            start=None
    rail_ends=set()
    bay_cache={}
    for left,right in ranges:
        count=max(1,ceil((right-left)/12))
        for i in range(count):
            a0=left+(right-left)*i/count;a1=left+(right-left)*(i+1)/count
            u0,v0=endpoint(a0);u1,v1=endpoint(a1)
            chord=round(hypot(u1-u0,v1-v0),4)
            if chord not in bay_cache:
                bay_cache[chord]=group("disc-fence-"+str(round(10000*chord)),
                    "聚灵坛·透空弧栏一间",[ref(bar,y=.345,scale=(chord,1,1)),
                        ref(fillet,y=.34,scale=(chord,1,1)),ref(bar,y=.079,scale=(chord,.80,.92)),
                        *[ref(stile,x,.129) for x in (-chord*.31,chord*.31)]])
            s.place(bay_cache[chord],(u0+u1)/2,(v0+v1)/2,y=.320,yaw=-degrees(atan2(v1-v0,u1-u0)))
            rail_ends.update([round(a0%360,4),round(a1%360,4)])
    for a in sorted(rail_ends):
        s.place(post,*endpoint(a),y=.320)
    # The painted rail is at knee height above the round walking band. Preserve
    # the ends of every chord so all bays still meet their narrowed posts.
    for rail_key in [post,*bay_cache.values()]:
        compact=[]
        for key,x,y,z,ax,ay,az,sx,sy,sz in s.assets[rail_key]["children"]:
            width=.71 if rail_key==post or key==stile else 1
            compact.append(ref(key,x,y*.60,z,(ax,ay,az),(sx*width,sy*.60,sz*.73)))
        s.assets[rail_key]["children"]=compact

    # The white lotus stands in its own shallow stone pot with an open top and
    # its own water level. Extra floating leaves keep the pond's mirror visible.
    bowl=turned("lotus-bowl","莲池·敞口石钵",(.64,.20,.64),"#b9bcb0",
                [(.26,0),(.32,.10),(.36,.22),(.45,.52),(.50,.86),(.485,.99),
                 (.43,.99),(.42,.80),(.37,.55),(.30,.32),(.12,.27)],28)
    water=part("pot-water","莲钵·细水面","cylinder",(.50,.014,.50),"#788d7c",segments=24)
    # Cupped leaves have a notch and a short radial cut where the stem joins.
    pad_edge=[(-.08,.025),(-.48,.12),(-.43,-.23),(-.19,-.46),(.12,-.48),
              (.38,-.29),(.49,0),(.41,.27),(.15,.46),(-.16,.45),(-.40,.30)]
    leaf=part("pad","莲池·缺刻浮叶","prism",(.31,.015,.29),"#889a71",points=pad_edge)
    fresh=part("new-pad","莲池·嫩莲叶","prism",(.21,.015,.195),"#a6ad7d",points=pad_edge)
    vein=box("lotus-vein","莲池·叶脉",(.091,.006,.008),"#9cae81")
    pad=group("floating-pad","莲池·带脉莲叶",[ref(leaf),ref(vein,.036,.015,.014,(0,-24,0)),
               ref(vein,-.016,.015,-.044,(0,64,0)),ref(vein,.022,.015,.043,(0,-58,0))])
    # Each petal is built from narrowing section rings to keep its pointed end.
    petal=part("white-petal","莲池·白莲尖瓣","sections",(.064,.105,.036),"#e4d5be",rings=[
        [(-.009,0,-.006),(.009,0,-.006),(.009,0,.006),(-.009,0,.006)],
        [(-.033,.049,-.002),(.033,.049,-.002),(.031,.049,.019),(-.031,.049,.019)],
        [(-.004,.105,.035),(.004,.105,.035),(.003,.105,.039),(-.003,.105,.039)]],
        swatches=["#f2e4cf","#eadcc7","#d6c7b6"])
    stamen=turned("lotus-seedcup","莲池·莲房",(.067,.049,.067),"#c3a866",
                   [(.18,0),(.35,.30),(.49,.88),(.46,1)],10)
    stem=part("flower-stem","莲池·青梗","cylinder",(.021,.23,.021),"#839271",segments=6)
    flower=[ref(stem),ref(stamen,y=.213)]
    for layer,count in [(0,8),(1,6)]:
        for i in range(count):
            a=(360*i/count)+layer*19
            flower.append(ref(petal,.020*sin(radians(a)),.204+layer*.017,.020*cos(radians(a)),
                              (28-layer*21,a,0),(1-layer*.15,1-layer*.12,1)))
    pale_flower=group("white-lotus","莲池·半开白莲",flower)
    pot=group("water-lotus","莲池·石钵养莲",[ref(bowl),ref(water,y=.145),
        ref(pale_flower,-.067,.16,.033),ref(pale_flower,.074,.15,-.055,(0,74,0),(.72,.83,.72)),
        ref(fresh,.025,.160,.10,(0,22,3)),ref(fresh,.132,.158,.021,(0,72,7))])
    # All these pieces belong to the original pond root, whose rail already exists.
    pond=s.assets["m_lotus_court"]["children"]
    pond.append(ref(pot,.57,.172,-.35))
    for i,(x,z,factor,angle) in enumerate([
        (-.91,-1.03,.71,34),(-.73,-1.12,.83,82),(-.70,-.86,.72,162),(-.96,-.74,.88,271),
        (.90,.80,.94,220),(.77,1.01,.62,126),(.97,.96,.66,29),(.84,.59,.76,291),
        (-.54,1.15,.79,210),(-.79,.95,.70,88),(-.076,.68,.77,97),(.068,.63,.59,162),
        (.23,-.97,.74,150),(.91,-1.12,.73,267),(.48,.85,.68,299),(-.84,-.10,.84,100)]):
        pond.append(ref(pad if i%4 else fresh,x,.169+i%3*.004,z,(0,angle,0),(factor,1,factor)))
    pond.append(ref(pale_flower,.84,.169,.77,(0,102,0),(.91,.75,.91)))
    pond.append(ref(pale_flower,-.78,.17,-.88,(0,-15,0),(.84,.80,.84)))

    # The original basin is nearly flush to the paving and roughly nine tenths
    # of its footprint is open water. Its fence is two rails on slender piers,
    # punctuated by only a few relief stones and the lamps at opposite corners.
    s.assets["m_pond_bed"]["size"]=(2.64,.063,3.18)
    s.assets["m_pond_water"]["size"]=(2.50,.020,3.04)
    s.assets["m_coping"]["size"]=(1,.053,.103)
    for i in range(len(pond)-1,-1,-1):
        child=pond[i]
        if child[0] in ("m_stone_rail","m_stanchion"):
            del pond[i]
        elif child[0]!="m_pond_bed":
            rec=list(child)
            rec[2]=.059 if rec[0]=="m_pond_water" else (.056 if rec[0]=="m_coping" else rec[2]-.085)
            pond[i]=tuple(rec)
    pond_stone=box("pond-fence-foot","莲池·石望柱座",(.129,.035,.129),"#8b978f")
    pond_shaft=box("pond-fence-pier","莲池·石栏方柱",(.090,.256,.09),"#c6c8b9")
    pond_cap=turned("pond-fence-cap","莲池·素石柱帽",(.115,.068,.115),"#c0c1b2",
                    [(.49,0),(.48,.28),(.39,.41),(.33,.78),(.18,1)],8)
    finial=turned("pond-metal-bud","莲池·铜莲蕾望柱头",(.078,.147,.078),"#9c8253",
                  [(.48,0),(.48,.11),(.28,.25),(.27,.41),(.45,.55),(.38,.69),(.17,.85),(.055,1)],10)
    pond_pier=group("pond-pier","莲池·带压顶石望柱",
                    [ref(pond_stone),ref(pond_shaft,y=.021),ref(pond_cap,y=.270)])
    rail_low=box("pond-low-spar","莲池·石栏下横枋",(1,.035,.044),"#909d91")
    rail_high=box("pond-upper-spar","莲池·素石寻杖",(1,.045,.059),"#c2c7b8")
    panel=box("pond-relief-slab","莲池·间置绦环石板",(.210,.091,.041),"#a1a99b")
    carved=part("pond-roundel","莲池栏·花纹小璧","ring",(.057,.010,.057),"#c2c3b1",
                inner=.65,segments=10)
    rails=[((-1.245,-1.50),(1.245,-1.50),4),((1.245,-1.50),(1.245,1.50),5),
           ((1.245,1.50),(-1.245,1.50),4),((-1.245,1.50),(-1.245,-1.50),5)]
    for side,((x1,z1),(x2,z2),n) in enumerate(rails):
        angle=-degrees(atan2(z2-z1,x2-x1))
        length=hypot(x2-x1,z2-z1)/n
        for j in range(n):
            x=x1+(x2-x1)*j/n;z=z1+(z2-z1)*j/n
            cx=x+(x2-x1)/(2*n);cz=z+(z2-z1)/(2*n)
            pond.append(ref(pond_pier,x,.078,z,scale=((1.35,1.13,1.35) if j==0 else (1,1,1))))
            pond.extend([ref(rail_low,cx,.156,cz,(0,angle,0),(length,1,1)),
                         ref(rail_high,cx,.280,cz,(0,angle,0),(length,1,1))])
            if j in (1,3) and (j==1 or n==5):
                pond.append(ref(panel,cx,.183,cz,(0,angle,0)))
                v=radians(angle)
                for normal in (-1,1):
                    pond.append(ref(carved,cx+normal*.024*sin(v),.226,cz+normal*.024*cos(v),
                                    (90,0,-angle)))
    pond.append(ref("m_spirit_lamp",-1.245,.415,1.50,scale=(.51,.38,.51)))
    for x,z in [(-1.245,-1.5),(1.245,1.50)]:
        pond.append(ref(finial,x,.429,z))
    pink_rec=s.assets[petal]
    pink=part("pink-petal","莲池·红莲复瓣","sections",pink_rec["size"],"#d8a698",
              rings=pink_rec["options"]["rings"],swatches=["#d59b92","#ebc1a9","#dca59d"])
    pink_lotus=group("pink-lotus","莲池·半开红莲",[(pink if c[0]==petal else c[0],*c[1:]) for c in flower])
    for i,child in enumerate(pond):
        if child[0]=="m_flower":
            pond[i]=(pink_lotus,*child[1:7],1.19,.36,1.19)
        elif child[0]==pale_flower:
            pond[i]=(*child[:8],child[8]*.47,child[9])
    for i,(x,z) in enumerate([(-.20,-.50),(-.08,-.30),(-.28,-.34),(-.025,.079),
                              (.17,.15),(.31,.32),(-.50,.37),(.74,.48),(-.66,-.48)]):
        pond.append(ref(fresh,x,.082+i%2*.003,z,(0,137.5*i,0),
                        (.42+(i%3)*.13,1,.41+(i%4)*.09)))
    for i in range(5):
        angle=i*137.5
        s.assets[pot]["children"].append(ref("m_sage_leaf",-.022,.155,-.016,
                         (17+i%3*7,angle,0),(.46,.84+i%3*.16,.55)))

    # Fit the open tea bay into the single existing herb-drying pavilion. The
    # circulation runs between its west eave and the workers' tending aisle.
    podium=box("tea-podium","药圃茶亭·石臼月台",(1.02,.075,.77),"#b6b8a8")
    tea_step=part("tea-step","药圃茶亭·踏跺","stairs",(.67,.076,.17),"#c2c3b4",steps=2)
    tea_apron=box("tea-apron","药圃茶亭·楠木牙条",(.65,.073,.044),"#78563d")
    board=box("tea-board","药圃茶亭·竹茶盘",(.34,.027,.19),"#a3855d")
    kettle=turned("tea-kettle","药圃茶亭·提梁青壶",(.125,.102,.125),"#718b83",
             [(.21,0),(.40,.08),(.48,.32),(.50,.52),(.45,.72),(.31,.82),(.33,.91),(.19,1)])
    bow=part("kettle-handle","药圃茶亭·壶提","ring",(.091,.016,.097),"bronze",inner=.70,segments=12)
    cup=turned("tea-cup","药圃茶亭·粗瓷盏",(.065,.041,.065),"#d5c6a4",
               [(.28,0),(.36,.16),(.50,.88),(.47,1),(.38,.87),(.25,.29)])
    bench=box("tea-bench","药圃茶亭·窄条长凳",(.56,.048,.14),"#956b46")
    leg=box("tea-stool-leg","药圃茶亭·凳足",(.052,.17,.075),"#704d35")
    tea_service=group("tea-service","药圃茶亭·温茶器",[ref(board),ref(kettle,.06,.025,0),
                   ref(bow,.06,.127,0,(90,0,0)),ref(cup,-.065,.030,.035),ref(cup,-.087,.03,-.038)])
    bench_group=group("tea-stool","药圃茶亭·条凳",[ref(bench,y=.162),
                    ref(leg,-.20),ref(leg,.20)])
    shed=s.assets["m_drying_shed"]["children"]
    # Slide the original drying shelves to the rear of the bay, leaving the
    # open front edge free for access from the inner nursery court.
    for i,child in enumerate(shed):
        if child[0]=="m_rack_tray":
            vals=list(child); vals[3]=-.12; vals[9]=.65; shed[i]=tuple(vals)
    shed.extend([ref(podium),ref(tea_step,0,0,.46),ref(tea_apron,0,.522,.02),
                 ref(tea_service,-.18,.627,-.08),ref(bench_group,0,.075,.20)])
    # Decorative front apron under the existing eaves; twin openwork corner
    # brackets have an intentional centre gap so the shelves remain visible.
    brace=part("tea-bracket","药圃茶亭·如意雀替","prism",(.23,.12,.065),"#ad8553",
               points=[(-.50,-.5),(.31,-.5),(.5,-.28),(.5,.28),(.31,.5),(-.5,.5)])
    pane=box("tea-plaque","药圃茶亭·小额枋",(.60,.082,.071),"#735542")
    tile=box("tea-plaque-inset","药圃茶亭·松绿匾面",(.43,.059,.014),"#52655b")
    shed.extend([ref(brace,-.31,.89,.28,(0,0,-16)),ref(brace,.31,.89,.28,(0,0,16)),
                 ref(pane,0,.95,.28),ref(tile,0,.963,.323)])

    pale_jar=turned("crackle-jar","药圃·青瓷药釉大瓮",(.46,.61,.46),"#9aa499",
         [(.25,0),(.34,.04),(.38,.12),(.48,.36),(.50,.53),(.44,.72),
          (.30,.82),(.25,.87),(.26,.96),(.31,.98),(.29,1),(.207,1),(.20,.89)],24)
    base_band=part("urn-band","药圃·瓮肩水青弦纹","ring",(.40,.028,.40),"#738d89",inner=.947,segments=24)
    medallion=part("urn-coin","药圃·团花釉斑","ring",(.105,.015,.105),"#bdac7d",inner=.72,segments=12)
    cover=turned("urn-cover","药圃·陶封瓮盖",(.25,.114,.25),"#948575",
                 [(.44,0),(.50,.16),(.42,.32),(.21,.59),(.15,.70),(.21,.84),(.14,1)],14)
    tall=[ref(pale_jar),ref(base_band,y=.418),ref(cover,y=.577)]
    for a in (0,90,180,270):
        ang=radians(a)
        # Orient the medallion plane tangentially with its decorated exterior.
        tall.append(ref(medallion,.224*sin(ang),.257,.224*cos(ang),(90,0,-a)))
    urn=group("medicine-urn","药圃·团花青瓷药瓮",tall)
    s.place(urn,32.78,3.77)
    russet=turned("russet-jar","药圃·酱釉厚肩陶坛",(.35,.405,.35),"#95715b",
            [(.28,0),(.37,.05),(.45,.21),(.50,.53),(.45,.76),(.28,.84),
             (.25,.94),(.33,.97),(.32,1),(.23,1),(.22,.88)],18)
    band=part("jar-band","药圃·陶坛麻绳","ring",(.24,.033,.24),"#b4a37d",inner=.86,segments=18)
    terracotta=group("herbal-pickle-jar","药圃·封口渍药坛",
                     [ref(russet),ref(band,y=.336),ref(cover,y=.391,scale=(.66,.61,.66))])
    s.place(terracotta,32.67,3.15,yaw=25)
    s.place(terracotta,35.34,3.59,yaw=-31)
    trough=turned("garden-basin","药圃·青石浣药盆",(.41,.245,.41),"#879187",
            [(.28,0),(.42,.15),(.46,.53),(.50,.89),(.48,1),(.34,.98),(.32,.78),(.18,.31)],18)
    puddle=part("wash-water","药圃·洗叶盆水","cylinder",(.273,.012,.273),"#698985",segments=18)
    wash=group("leaf-wash","药圃·洗叶石盆",[ref(trough),ref(puddle,y=.193)])
    s.place(wash,32.71,5.57)
    # A few stems break the planted rows into the tall-and-low clusters seen in
    # the original art. They all sit inside the known hard planting margins.
    cane=part("young-bamboo","药圃·细竹枝","cylinder",(.022,.77,.022),"#77835d",segments=6)
    spear=part("bamboo-leaf","药圃·细竹披针叶","sections",(.041,.22,.03),"#658465",rings=[
        [(-.004,0,0),(.004,0,0),(.005,.002,.007),(-.005,.002,.007)],
        [(-.023,.075,.028),(.023,.075,.028),(.021,.075,.04),(-.021,.075,.04)],
        [(-.001,.20,.104),(.001,.20,.104),(.001,.20,.107),(-.001,.20,.107)]],
        swatches=["#587b55","#779661","#68895e"])
    branch=[ref(cane)]
    for i in range(10):
        a=i*137.5
        branch.append(ref(spear,0,.24+i*.047,0,(17+i%3*13,a,0),(.89,1+.10*(i%3),1)))
    foliage=group("bamboo-culm","药圃·带叶竹枝",branch)
    clump=group("bamboo-clump","药圃·庭竹小丛",[
        ref(foliage,0,0,0,(0,4,-8)),ref(foliage,.09,0,.028,(0,68,-11),(.82,.85,.82)),
        ref(foliage,-.09,0,.051,(0,146,12),(.93,.92,.93)),
        ref(foliage,-.028,0,-.075,(0,227,6),(.78,.80,.78))])
    for u,v,angle in [(32.56,4.73,44),(37.51,5.39,98),(35.94,3.04,141)]:
        s.place(clump,u,v,yaw=angle)

    # The plain herb rows grow broad-leaf plantain and flowering salvia. Each
    # blade folds about a raised midrib, with an arched tip beyond the widest leaf section.
    # The front and back courses of fieldstone are fitted to the existing bed footprint.
    soil=box("leaf-mould","百草苗畦·腐叶培土",(1.77,.125,.83),"#695a46")
    def coping_stone(name,label,length,tint,streak):
        half=length/2
        outline=[(-half+.014,-.052),(half-.017,-.052),(half,-.035),(half,.035),
                 (half-.014,.05),(-half+.013,.05),(-half,.031),(-half,-.030)]
        profiles=[[(x*.96,0,z*.94) for x,z in outline],
                  [(x,.096,z) for x,z in outline],
                  [(x*.98,.116+(i%3)*.002,z*.89) for i,(x,z) in enumerate(outline)]]
        return part(name,label,"sections",(length,.12,.104),tint,rings=profiles,
                    swatches=[tint,tint,streak])
    longstone=coping_stone("bed-fieldstone","百草苗畦·青灰条石",.306,"#a7aa96","#969c89")
    warmstone=coping_stone("bed-limestone","百草苗畦·米黄条石",.306,"#bebaa2","#a9aa94")
    endstone=coping_stone("bed-hornstone","百草苗畦·端面小条石",.270,"#b2b09a","#9a9d8b")
    bank=box("bed-stone-foot","百草苗畦·条石承台",(1,.066,.080),"#898b77")
    pebble=part("loam-clod","百草苗畦·土砾","ellipsoid",(.063,.029,.047),"#8b7e65",segments=6)
    moss=part("curb-moss","百草苗畦·石缝苔斑","ellipsoid",(.081,.020,.034),"#858c65",segments=6)
    def herb_leaf(name,label,swatches):
        rings=[]
        # The underside folds away from the paler upper vein. Heights and depths
        # follow a petiole, an ascending blade and the hanging terminal point.
        for y,z,width,ridge in [(0,.004,.003,.001),(.080,.038,.012,.003),
                                (.160,.101,.049,.012),(.188,.163,.064,.019),
                                (.174,.217,.050,.014),(.140,.263,.027,.007),(.106,.293,.002,.001)]:
            rings.append([(-width,y,z-.001),(0,y+ridge,z-.004),(width,y,z-.001),
                          (0,y-.005,z+.003)])
        return part(name,label,"sections",(.128,.208,.293),swatches[0],rings=rings,swatches=swatches)
    leaf_olive=herb_leaf("plantain-leaf","百草苗畦·车前卵叶",["#738748","#85934e","#718649","#94a25c"])
    leaf_dark=herb_leaf("sage-leaf","百草苗畦·丹参底叶",["#536d40","#63794a","#4e6e46","#718652"])
    leaf_young=herb_leaf("leaf-heart","百草苗畦·新生嫩叶",["#8c9c59","#a7ad60","#84965a","#b1b565"])
    stem=part("salvia-stem","百草苗畦·丹参细梗","cylinder",(.015,.49,.015),"#776b51",segments=5)
    calyx=part("salvia-calyx","百草苗畦·丹参紫萼","ellipsoid",(.046,.044,.047),"#89758e",segments=6)
    lip=part("salvia-flower","百草苗畦·丹参唇形花","ellipsoid",(.032,.027,.044),"#b9a3c3",segments=6)
    seed=turned("plantain-seed","百草苗畦·车前褐黄花穗",(.030,.175,.030),"#a69a62",
                [(.20,0),(.42,.13),(.40,.30),(.5,.38),(.4,.49),(.48,.58),
                 (.35,.69),(.41,.76),(.24,.87),(.07,1)],5)
    sprig=[ref(stem)]
    for i in range(6):
        a=radians(143*i)
        f=1-i*.075
        sprig.extend([ref(calyx,.013*sin(a),.315+i*.030,.013*cos(a),(0,143*i,0),(f,1,f)),
                      ref(lip,.029*sin(a),.317+i*.030,.029*cos(a),(0,143*i,0),(f,1,f))])
    spike=group("salvia-spike","百草苗畦·紫花丹参枝",sprig)
    ear=group("plantain-ear","百草苗畦·车前抽穗",[
        ref(stem,scale=(.76,.64,.76)),ref(seed,y=.291)])
    def crown(name,label,leaves,seedhead):
        members=[]
        for i in range(8):
            size=1-.08*(i%3)
            members.append(ref(leaves[i%len(leaves)],0,i%2*.016,0,(-2+i%3*7,i*137.5,i%2*6),
                               (size,size,size)))
        for i in range(3):
            members.append(ref(leaf_young,0,.015,0,(-19,71+i*126,0),(.60,.99,.66)))
        members.extend([ref(seedhead,.013,0,-.012,(-5,0,-4)),
                        ref(seedhead,-.046,.01,.014,(6,15,11),(.85,.81,.85))])
        return group(name,label,members)
    plantain=crown("plantain-crown","百草苗畦·抽穗车前草",(leaf_olive,leaf_young,leaf_dark),ear)
    salvia=crown("salvia-crown","百草苗畦·开花丹参",(leaf_dark,leaf_dark,leaf_olive),spike)
    bed=[ref(soil)]
    for side in (-1,1):
        bed.append(ref(bank,0,.0,side*.444,scale=(1.89,1,1)))
        bed.append(ref(bank,side*.890,0,0,(0,90,0),(.81,1,1)))
        for i in range(6):
            x=(i-2.5)*.313
            bed.append(ref(warmstone if (i+side)%3==0 else longstone,x,.052,side*.444))
            if (i+side)%3==1:
                bed.append(ref(moss,x+.115,.165,side*.444,(0,side*18,0)))
        for i in range(3):
            bed.append(ref(endstone,side*.891,.053,(i-1)*.275,(0,90,0)))
    for i in range(30):
        x=(((i*71+13)%131)/130-.5)*1.71
        z=(((i*39+8)%89)/88-.5)*.77
        bed.append(ref(pebble,x,.121,z,(0,i*37,0),(1+i%3*.18,1,1)))
    for i,(x,z,angle,size) in enumerate([(-.667,-.193,31,.83),(-.215,-.190,152,.78),
              (.220,-.221,62,.83),(.659,-.188,238,.78),(-.636,.183,100,.80),
              (-.201,.193,291,.86),(.22,.172,192,.78),(.656,.184,76,.82)]):
        bed.append(ref(salvia if i in (0,2,5) else plantain,x,.132,z,(0,angle,0),(size,size,size)))
    ordinary=group("nursery-stock","苗圃·丹参与车前分垄",bed)
    stock=ref(ordinary,scale=(.683,.87,.667))
    s.assets["m_herb_bed"].update(label="石砌苗畦·车前与丹参",children=[stock])
    s.assets["m_herb_flower_bed"]["children"]=[stock]

    # The planted rows are measured from the urns, gateposts, tea-house feet and
    # bed corners on the 3600px main-island painting. Workers enter through the
    # southern break and turn left into the horizontal tending aisle.
    garden=s.assets["m_herb_garden"]["children"]
    def relocate(key,old,new,yaw):
        for i,(asset,(u,y,v),_,options) in enumerate(s.places):
            if asset==key and abs(u-old[0])<.001 and abs(v-old[1])<.001:
                s.places[i]=(key,(new[0],y,new[1]),(0,yaw,0),options)
                break
        else:
            raise ValueError("Missing surveyed nursery asset "+key)
        for i,c in enumerate(garden):
            if c[0]==key and abs(c[1]+35.13-old[0])<.002 and abs(c[3]+4.673-old[1])<.002:
                garden[i]=ref(key,new[0]-35.13,c[2],new[1]-4.673,(0,yaw,0))
                break
    for key,old,new,az in [
        ("m_herb_flower_bed",(33.34,3.43),(33.55,3.33),90),
        ("m_herb_bed",(35.46,3.43),(36.73,3.33),0),
        ("m_herb_bed",(33.34,4.65),(33.60,4.70),90),
        ("m_herb_flower_bed",(35.46,4.65),(34.51,4.70),90),
        ("m_herb_flower_bed",(37.16,4.65),(36.33,5.22),90),
        ("m_herb_bed",(33.47,6.40),(35.54,4.69),90),
        ("m_drying_shed",(36.30,6.18),(34.36,3.51),0),
        ("m_watering_urn",(37.41,3.55),(36.65,2.84),0)]:
        relocate(key,old,new,az)

    roof=part("tea-pyramid","药圃茶亭·四角攒尖黛瓦顶","hiproof",(1.21,.406,1.05),
              "#545658",ridge=.035)
    spire=turned("tea-roof-bead","药圃茶亭·铜宝顶",(.094,.115,.094),"#ac956c",
                 [(.48,0),(.48,.16),(.24,.29),(.38,.53),(.20,.74),(.055,1)],10)
    s.assets["m_drying_eave"]["children"]=[ref(roof),ref(spire,y=.39)]
    timber=part("tea-column","药圃茶亭·深栗木柱","cylinder",(.089,1.0,.089),"#70513d",segments=10)
    sole=turned("tea-column-sole","药圃茶亭·小覆盆柱础",(.139,.10,.139),"#9f9e8c",
                [(.48,0),(.50,.23),(.47,.54),(.32,.77),(.27,1)],10)
    for i,c in enumerate(shed):
        if c[0]=="m_bamboo_post":
            shed[i]=ref(timber,c[1],.078,c[3])
    for x in (-.40,.40):
        for z in (-.28,.28):
            shed.append(ref(sole,x,.018,z))
    s.assets[podium]["size"]=(1.15,.075,.99)
    tearoom=group("tea-pavilion","药圃·四柱茶亭与温茶器",shed)
    s.assets["m_drying_shed"].update(label="药圃·攒尖温茶亭",children=[
        ref(tearoom,scale=(.550,.60,.550))])

    # Stained timber frames and square lattice cells replace the former
    # nursery's loose bamboo poles. A full bay ends at the next stone foot.
    shoe=box("fence-shoe","苗圃格栅·石墩",(.105,.099,.11),"#b6b1a3")
    stake=box("fence-pillar","苗圃格栅·棕漆木柱",(.066,.535,.067),"#70503f")
    fascia=box("fence-stringer","苗圃格栅·通榫横枋",(1,.046,.046),"#775541")
    upright=box("fence-mullion","苗圃格栅·细木格心",(.019,.335,.021),"#664835")
    stripe=box("fence-slip","苗圃格栅·褐漆通条",(1,.023,.024),"#79604a")
    collar=box("fence-cap","苗圃格栅·木柱压顶",(.086,.033,.088),"#604a39")
    stud=turned("fence-bud","苗圃格栅·铜莲苞",(.061,.072,.061),"#a18961",
                [(.37,0),(.50,.20),(.46,.55),(.28,.81),(.07,1)],8)
    lattice=[ref(shoe,-.50),ref(stake,-.50,.076),ref(collar,-.50,.604),
             ref(stud,-.50,.630),ref(fascia,y=.116),ref(fascia,y=.424),ref(fascia,y=.509),
             ref(stripe,y=.228),ref(stripe,y=.328)]
    for x in (-.375,-.25,-.125,0,.125,.25,.375):
        lattice.append(ref(upright,x,.145))
    s.assets["m_garden_fence"].update(label="药圃·棕红榫框双层密木格",children=lattice)
    gatepost=box("garden-gatepost","药圃门·雕木立柱",(.103,.93,.106),"#6e503e")
    gatelintel=box("garden-gate-lintel","药圃门·榫接横额",(.95,.088,.092),"#75563f")
    gateblade=box("garden-gate-leaf","药圃门·开启木扇",(.42,.54,.046),"#8e6b4e")
    cowling=part("garden-gate-crown","药圃门·起翘卷棚","hiproof",(1.03,.134,.30),
                 "#876849",ridge=.83)
    seal=part("garden-gate-coin","药圃门·铜叶饰","ring",(.135,.009,.135),"#af915f",inner=.77,segments=16)
    gate=group("nursery-gate","药圃·开扇花格小门",[
        ref(gatepost,-.46,.076),ref(gatepost,.46,.076),ref(shoe,-.46,scale=(1.44,1,1.48)),
        ref(shoe,.46,scale=(1.44,1,1.48)),ref(gatelintel,y=.863),ref(cowling,y=.936),
        ref(gateblade,.445,.17,-.21,(0,85,0)),ref(seal,.472,.41,-.21,(90,0,-85))])
    s.place(gate,35.20,6.64)
    # Split the nursery soil at the two active gardening aisles. Their existing
    # flagstones show through in the same positions in which disciples stand.
    for index,(u0,u1,v0,v1) in enumerate([(32.25,37.94,2.69,5.39),(32.25,33.54,5.39,5.91),
            (32.25,34.89,5.91,6.61),(35.51,37.94,5.39,6.61)]):
        key=box("nursery-earth-"+str(index+1),"药圃·苔土种植带 "+str(index+1),
                (u1-u0,.013,v1-v0),"#888660")
        s.assets[key]["painting"]="garden-soil"
        s.place(key,(u1+u0)*.5,(v1+v0)*.5,y=.002,terrain=True,depth=-48)
    stepping=part("nursery-stepstone","药圃·石板步汀","prism",(.185,.028,.245),
                  "#b9b7a5",points=[(-.48,-.46),(.34,-.49),(.50,-.2),(.45,.43),
                                    (-.30,.50),(-.50,.30)])
    for i in range(6):
        s.place(stepping,34.053+.012*(i%2),3.96+i*.245,y=.014,yaw=(-8 if i%2 else 3),
                terrain=True,depth=-39)

    # Keep the standalone compound drawings and downloadable compound GLBs in
    # agreement with the pieces placed on the actual map.
    for key,(u,y,v),angles,_ in s.places[first_placement:]:
        if u>38:
            sheet,cx,cz="m_array",ring_center[0],ring_center[1]
        else:
            sheet,cx,cz="m_herb_garden",35.13,4.673
        s.assets[sheet]["children"].append(ref(key,u-cx,y,v-cz,angles))
