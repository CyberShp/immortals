"""Measured orthographic component designs for the outer courtyards of the sect.

Coordinates use the v1.5 map grid. The bases of the herb racks, drum, dummies
and lanterns were located using the original satellite building silhouettes.
Parts are authored with Y up. The entrance on a local building faces +Z.
"""
from math import cos, pi, radians, sin


def design(s):
    def part(key, name, shape, dims, material, **options):
        s.part("outer-" + key, name, shape, dims, material, **options)

    def item(key, x=0, y=0, z=0, rot=None, scale=None):
        values = ("outer-" + key, x, y, z)
        if rot is not None or scale is not None:
            values += tuple(rot or (0, 0, 0))
        if scale is not None:
            values += tuple(scale)
        return values

    def group(key, name, items):
        s.group("outer-" + key, name, items)

    placed = []

    def place(key, u, v, y=0, yaw=0, **kwargs):
        placed.append((key,u,v,y,yaw))
        s.place("outer-" + key, u, v, y=y, yaw=yaw, **kwargs)

    def sheet(key, name, items):
        s.sheet("outer-" + key, name, items)

    def floor(key, u, v, y=0, yaw=0, depth=-400):
        place(key, u, v, y, yaw, terrain=True, depth=depth)

    def deck_rect(key, name, width, height, depth, material):
        part(key, name, "box", (width, height, depth), material)

    # 丹房 · 进深 2.13 格。门对着 +U 的炉院，房后为一列沿山柱础。
    deck_rect("room-foot", "丹房·青石台明", 2.32, .10, 2.18, "darkstone")
    deck_rect("room-sill", "丹房·阶条石", 2.34, .08, 2.20, "lightstone")
    deck_rect("room-wall", "丹房·薄粉墙板", 1, .91, .07, "#e8d9bc")
    deck_rect("room-porch", "丹房·前檐月台", 1.64, .09, .34, "lightstone")
    part("room-steps", "丹房·三步如意踏跺", "stairs", (1.16, .20, .42),
         "lightstone", steps=3)
    deck_rect("room-post-base", "丹房·方覆盆柱础", .16, .105, .16, "stone")
    part("room-post", "丹房·赤檀檐柱", "cylinder", (.105, .99, .105),
         "#85513b", segments=12)
    deck_rect("room-tie", "丹房·檐枋", 2.24, .12, .11, "darkwood")
    deck_rect("room-bracket-foot", "丹房·斗口", .14, .065, .12, "redwood")
    deck_rect("room-bracket-arm", "丹房·拱翘", .27, .055, .16, "#ab7545")
    group("room-bracket", "丹房·柱头斗拱",
          [item("room-bracket-foot"), item("room-bracket-arm", y=.062),
           item("room-bracket-arm", y=.11, rot=(0, 90, 0))])
    deck_rect("window-sill", "丹房·棂窗边框", .42, .46, .052, "darkwood")
    deck_rect("window-paper", "丹房·明纸", .35, .39, .025, "#dfca98")
    deck_rect("lattice-v", "丹房·木棂竖梃", .019, .39, .026, "#835c3c")
    deck_rect("lattice-h", "丹房·木棂横档", .35, .018, .026, "#835c3c")
    group("window", "丹房·步步锦明窗",
          [item("window-sill"), item("window-paper", y=.034, z=.025),
           *[item("lattice-v", x, .035, .043) for x in (-.118, 0, .118)],
           *[item("lattice-h", 0, y, .043) for y in (.09, .164, .302, .374)]])
    deck_rect("door-leaf", "丹房·攒边门扇", .355, .73, .075, "#6f4834")
    deck_rect("door-panel", "丹房·裙板", .30, .225, .026, "#965e40")
    part("door-stud", "丹房·铜门钉", "ellipsoid", (.043, .043, .034), "gold")
    group("door", "丹房·棂花门扇",
          [item("door-leaf"), item("door-panel", 0, .052, .048),
           item("window", 0, .302, .048, scale=(.78, .84, .75)),
           item("door-stud", .09, .258, .074)])
    deck_rect("sign", "丹房·铜边匾额", .72, .18, .067, "gold")
    deck_rect("sign-heart", "丹房·靛碧匾心", .665, .134, .077, "#35525a")
    part("sign-roundel", "丹房·三丹铜纹", "ellipsoid", (.063, .064, .034), "gold")
    group("plaque", "丹房·三丹匾",
          [item("sign"), item("sign-heart", y=.023),
           *[item("sign-roundel", x, .061, .046) for x in (-.165, 0, .165)]])
    part("room-roof-low", "丹房·歇山青筒瓦", "roof", (2.78, .88, 2.47), "#405b72", ridge=.65)
    part("ridge-bead", "丹房·鎏铜葫芦脊刹", "lathe", (.18, .32, .18), "gold",
         profile=[(.30, 0), (.38, .07), (.30, .16), (.50, .29), (.40, .42),
                  (.18, .51), (.33, .62), (.28, .78), (.09, .87), (.02, 1)])
    part("ridge", "丹房·铜脊筒", "cylinder", (.074, .94, .074), "bronze", segments=12)
    room = [item("room-foot"), item("room-sill", y=.10),
            item("room-wall", 0,.18,-.90,scale=(2.03,1,1)),
            *[item("room-wall", x,.18,0,(0,90,0),(1.84,1,1)) for x in (-.98,.98)],
            *[item("room-wall", x,.18,.90,scale=(.64,1,1)) for x in (-.69,.69)],
            item("room-porch", 0, .09, 1.13), item("room-steps", 0, -.005, 1.29),
            item("room-roof-low", y=1.17),
            *[item("ridge-bead", x,2.02,0,scale=(.88,.65,.88)) for x in (-.90,.90)],
            item("ridge", -.90, 2.025, 0, (0, 0, -90), (1,1.915,1)),
            item("door", -.18, .18, .944), item("door", .18, .18, .944),
            item("plaque", 0, .993, .995)]
    for z in (-.93, .96):
        room.append(item("room-tie", 0, 1.055, z))
        for x in (-1, -.395, .395, 1):
            room += [item("room-post-base", x, .17, z), item("room-post", x, .24, z),
                     item("room-bracket", x, 1.046, z)]
    deck_rect("medicine-shelf", "丹房·药柜横板", 1.38,.045,.31,"darkwood")
    deck_rect("medicine-side", "丹房·药柜山板", .055,.71,.32,"wood")
    part("medicine-jar", "丹房·青瓷药罐", "lathe", (.16,.23,.16),"jade",
         profile=[(.32,0),(.41,.07),(.48,.33),(.50,.58),(.42,.74),(.31,.78),(.31,.87),(.43,.89),(.40,.95),(.25,1)])
    cabinet=[item("medicine-side",x) for x in (-.67,.67)]
    for level in (.06,.375,.683):
        cabinet.append(item("medicine-shelf",y=level))
    for level in (.106,.421):
        cabinet.extend(item("medicine-jar", x,level) for x in (-.52,-.28,0,.28,.52))
    group("medicine-cabinet","丹房·双层药架瓷罐",cabinet)
    room.append(item("medicine-cabinet",0,.18,-.65))
    deck_rect("pharmacy-tabletop", "丹房·配药案面", .77,.06,.37,"#a4764e")
    deck_rect("pharmacy-leg", "丹房·案足", .051,.36,.051,"darkwood")
    part("mortar", "丹房·石药臼", "lathe", (.20,.14,.20),"#798982",
         profile=[(.27,0),(.34,.08),(.39,.46),(.50,.88),(.49,1),(.39,.96),(.25,.52),(.10,.40)])
    part("pestle", "丹房·捣药杵", "lathe", (.055,.19,.055),"wood",
         profile=[(.38,0),(.49,.12),(.45,.32),(.32,.43),(.29,.81),(.43,.90),(.39,1)],segments=9)
    group("pharmacy-table","丹房·配药案与石臼",
          [item("pharmacy-tabletop", y=.355),
           *[item("pharmacy-leg",x,0,z) for x in (-.32,.32) for z in (-.135,.135)],
           item("mortar",.12,.414),item("pestle",.12,.48,0,(12,0,-26)),
           item("medicine-jar",-.19,.414,0,scale=(.70,.72,.70))])
    room.append(item("pharmacy-table",.35,.18,.04))
    # Opening the building removes the roof and the two wall planes toward the
    # fixed isometric camera. The other two walls enclose the visible workshop.
    eaves=[]; facade=[]; interior=[]
    roof_ids={"room-roof-low","ridge-bead","ridge"}
    for instance in room:
        child,x,y,z=instance[:4]
        key=child.removeprefix("outer-")
        if key in roof_ids:
            eaves.append(instance)
        elif key in {"door","plaque"} or (key in {"room-wall","room-tie","window","room-post","room-bracket"}
                                            and (z>.89 or x<-.96)):
            facade.append(instance)
        else:
            interior.append(instance)
    group("alchemy-interior","东台·丹房内作间",interior)
    group("alchemy-eaves","东台·丹房歇山屋盖",eaves)
    group("alchemy-facade","东台·丹房临院外墙",facade)
    s.cutaway("outer-alchemy-eaves","outer-alchemy-facade")
    group("alchemy-house", "东台·丹房",
          [item(key,z=-.1904,scale=(.9068,.8226,.9068))
           for key in ("alchemy-interior","alchemy-facade","alchemy-eaves")])

    # 原画方形青石板上嵌有圆形双线，比炉足略宽，浅阶落在砌石坪的缝上。
    corners=[(-.47,-.5),(.47,-.5),(.5,-.47),(.5,.47),(.47,.5),(-.47,.5),(-.5,.47),(-.5,-.47)]
    part("hearth-court", "炉院·削角石刻底板", "prism", (1.43,.045,1.43), "#929385",points=corners)
    part("hearth-slab", "炉院·方形炉座压顶", "prism", (1.40,.025,1.40), "#c5c2ad",points=corners)
    part("hearth-inlay", "炉院·阴刻双环", "ring", (1.393,.003,1.393), "#9e9d89", inner=.977,segments=40)
    group("furnace-plinth", "东台·环纹方石炉座",
          [item("hearth-court"),item("hearth-slab",y=.045),item("hearth-inlay",y=.070),
           item("hearth-inlay",y=.0705,scale=(.89,1,.89))])
    part("furnace-belly", "丹炉·浑铸腹", "lathe", (1.35, .88, 1.35), "#957047",
         profile=[(.20, 0), (.33, .04), (.42, .16), (.48, .38), (.50, .62),
                  (.48, .77), (.425, .85), (.44, .94), (.47, .98), (.47, 1)], segments=28)
    part("furnace-lid", "丹炉·穹顶炉盖", "lathe", (1.31, .44, 1.31), "#af8855",
         profile=[(.49, 0), (.50, .08), (.44, .16), (.415, .35),
                  (.36, .56), (.26, .78), (.15, .89), (.10, 1)], segments=28)
    part("furnace-lip", "丹炉·铜箍", "ring", (1.34, .055, 1.34), "#d3a763", inner=.92)
    part("furnace-waist", "丹炉·腰带", "ring", (1.335, .20, 1.335), "#785c42", inner=.94)
    part("furnace-ear", "丹炉·冲天云耳", "ring", (.40, .084, .72), "#b48c54", inner=.61)
    part("furnace-ear-tip", "丹炉·如意耳冠", "ellipsoid", (.155, .105, .17), "gold")
    part("furnace-foot", "丹炉·足胫", "lathe", (.31, .39, .31), "#876441",
         profile=[(.48,0),(.50,.10),(.26,.21),(.32,.47),(.44,.61),(.50,.83),(.39,1)])
    part("furnace-mask", "丹炉·兽面足根", "ellipsoid", (.265, .30, .24), "bronze")
    part("furnace-knob", "丹炉·莲心盖钮", "lathe", (.325, .27, .325), "gold",
         profile=[(.39,0),(.48,.10),(.27,.23),(.24,.33),(.49,.47),(.46,.69),(.23,.84),(.06,1)])
    part("furnace-vent", "丹炉·烟道口", "cylinder", (.097, .025, .097), "#4e4337", segments=8)
    part("furnace-stud", "丹炉·乳钉", "ellipsoid", (.055, .061, .055), "#d9ae6e")
    part("furnace-seal", "丹炉·回纹方雷印", "box", (.13, .13, .05), "#cba66c")
    part("furnace-seal-core", "丹炉·印心", "box", (.075, .073, .055), "#735843")
    furnace = [item("furnace-belly", y=.31), item("furnace-waist", y=.79),
               item("furnace-lid", y=1.15), item("furnace-knob", y=1.57)]
    for height in (.74, .99, 1.155):
        furnace.append(item("furnace-lip", y=height))
    for a in (30, 150, 270):
        theta = radians(a)
        x, z = .48 * sin(theta), .48 * cos(theta)
        furnace += [item("furnace-foot", x, 0, z), item("furnace-mask", x, .22, z)]
    for side in (-1, 1):
        furnace += [item("furnace-ear", side*.64, .99, 0, (90, 0, -side*14)),
                    item("furnace-ear-tip", side*.726, 1.304, .015)]
    for i in range(16):
        theta = radians(i*22.5)
        x, z = sin(theta), cos(theta)
        furnace += [item("furnace-stud", x*.66, .989, z*.66)]
        if i % 2 == 0:
            furnace += [item("furnace-seal", x*.669, .812, z*.669, (0, i*22.5, 0)),
                        item("furnace-seal-core", x*.68, .84, z*.68, (0,i*22.5,0)),
                        item("furnace-vent", x*.43, 1.39, z*.43)]
    group("furnace", "东台·双耳三足丹炉", furnace)
    part("brazier-cup", "炭盆·铸铁腹", "lathe", (.38, .18, .38), "#544b42",
         profile=[(.25,0),(.36,.11),(.40,.45),(.50,.86),(.49,1),(.41,.94),(.34,.64)])
    part("ember", "炭盆·赤炭", "ellipsoid", (.10, .075, .096), "#df7845")
    part("brazier-foot", "炭盆·短足", "cylinder", (.045,.11,.045), "bronze")
    group("brazier", "东台·炭火盆",
          [item("brazier-cup", y=.065),
           *[item("brazier-foot", .11*sin(radians(a)),0,.11*cos(radians(a))) for a in (0,120,240)],
           *[item("ember", .10*sin(radians(a)), .21, .10*cos(radians(a))) for a in (0,66,145,218,287)],
           item("ember", y=.214)])
    # 晾药廊的架、绑绳、叶束及圆簸箕均可独立重用。
    part("rack-post", "药架·竹立杆", "cylinder", (.052,.78,.052), "#997046", segments=9)
    deck_rect("rack-rail", "药架·横担", .94,.053,.047, "#90673d")
    deck_rect("rack-foot", "药架·八字足枕", .12,.07,.25, "darkwood")
    part("rack-rope", "药架·麻绳", "cylinder", (.016,.13,.016), "#ab9458", segments=6)
    part("herb-stem", "药束·茎秆", "cylinder", (.019,.235,.019), "#998154", segments=6)
    part("herb-leaf", "药束·垂叶", "ellipsoid", (.064,.17,.035), "#77804f")
    herb = [item("herb-stem", y=.08)]
    for i, (x, y, z) in enumerate([(-.032,.03,0),(.023,0,.024),(.027,.061,-.016),(-.023,.073,-.026)]):
        herb.append(item("herb-leaf", x,y,z, (0,i*43, (-1)**i*14)))
    group("herb-bundle", "药架·侧柏药束", herb)
    rack = [item("rack-rail", y=.675)]
    for x in (-.405,.405):
        rack += [item("rack-post", x), item("rack-foot", x), item("rack-rope", x,.63)]
    for n,x in enumerate((-.29,-.14,.01,.16,.30)):
        rack += [item("rack-rope",x,.55), item("herb-bundle",x,.25+(n%2)*.035,0,(0,n*52,0))]
    group("herb-rack", "东台·悬药竹架", rack)
    part("tray-disc", "药筛·竹编底", "cylinder", (.40,.025,.40), "#be9966", segments=28)
    part("tray-rim", "药筛·卷篾沿", "ring", (.421,.038,.421), "#9f754a", inner=.91)
    part("tray-grain", "药筛·药种", "ellipsoid", (.056,.019,.042), "#7d8853")
    group("herb-tray", "东台·晒药簸箕", [item("tray-disc"),item("tray-rim",y=.01),
          *[item("tray-grain",r*sin(radians(a)),.026,r*cos(radians(a))) for r,a in
            [(.04,12),(.071,120),(.09,214),(.135,24),(.14,95),(.125,299),(.14,172)]]])
    # The original platform master is offset (+3580,+1203) in world pixels.
    # Align the house ridge, the tips of both furnace ears and the front foot to
    # that painting; the sculpture's horizontal bounds differ from its three feet.
    place("alchemy-house",48.513,-6.720,yaw=90)
    floor("furnace-plinth",51.49,-6.65)
    place("furnace",51.696,-6.591,y=.073)
    place("brazier",51.10,-5.90)
    for u,v in [(49.64,-2.34),(50.64,-2.43)]:
        place("herb-rack",u,v)
    for u,v in [(51.23,-2.39),(51.68,-2.38)]:
        floor("herb-tray",u,v,depth=-12)

    # 南台演武场。小型器物分开落地，走到木桩、武架或鼓后各自参与遮挡。
    deck_rect("arena-board", "演武场·压边平石", 4.84,.045,4.78, "#a99f8d")
    deck_rect("arena-paver", "演武场·方砖", .579,.031,.569, "#c6b9a1")
    deck_rect("arena-paver-grey", "演武场·烟灰方砖", .579,.031,.569, "#b9ad98")
    deck_rect("arena-border", "演武场·界石压条", 4.69,.020,.077, "#a58f70")
    court=[item("arena-board")]
    for col in range(8):
        for row in range(8):
            court.append(item("arena-paver-grey" if (col*3+row*5)%11<2 else "arena-paver",
                              (col-3.5)*.587,.044,(row-3.5)*.579))
    for side in (-1,1):
        court.extend([item("arena-border", 0,.076,side*2.28),
                      item("arena-border",side*2.31,.076,0,(0,90,0),(.98,1,1))])
    group("arena-bed", "南台·演武院铺地", court)
    floor("arena-bed",35.17,14.65,depth=-440)
    part("dummy-base", "木桩·埋柱石", "lathe", (.36,.19,.36),"darkstone",
         profile=[(.41,0),(.5,.13),(.5,.67),(.42,.86),(.33,1)], segments=8)
    part("dummy-post", "木桩·练功木身", "lathe", (.235,.69,.235),"#986334",
         profile=[(.32,0),(.34,.15),(.49,.25),(.50,.87),(.45,.96),(.38,1)], segments=12)
    part("dummy-head", "木桩·木纹桩顶", "cylinder", (.23,.154,.23),"#b57c43",segments=12)
    part("dummy-arm", "木桩·圆木横枝", "cylinder", (.062,.25,.062),"#85522f",segments=9)
    part("dummy-rope", "木桩·麻绳护箍", "ring", (.239,.035,.239),"#bca374",inner=.85)
    part("dummy-end", "木桩·横枝木钉", "ellipsoid", (.078,.05,.078),"#bb8a57")
    dummy=[item("dummy-base"),item("dummy-post",y=.13),item("dummy-head",y=.81)]
    for y in (.38,.42,.625,.666):
        dummy.append(item("dummy-rope",y=y))
    for x,y,z,rotation in [(0,.52,.065,(78,0,0)),(-.055,.66,0,(0,0,74)),(.055,.63,0,(0,0,-72))]:
        dummy.append(item("dummy-arm",x,y,z,rotation))
    for x in (-.085,.085):
        dummy.append(item("dummy-end",x,.143,.066))
    group("practice-post", "南台·三枝练功桩", dummy)
    for v in (13.70,14.86,16.10):
        place("practice-post",37.41,v,y=.075,yaw=90)
    # 立鼓用轴销吊于朱木架，两面均有鼓皮、压圈和钉。
    deck_rect("drum-stone", "战鼓·阶石础", .72,.14,.52,"stone")
    deck_rect("drum-stand-sill", "战鼓·朱架落脚", .71,.092,.18,"redwood")
    deck_rect("drum-upright", "战鼓·夹鼓柱", .067,.54,.075,"redwood")
    deck_rect("drum-lintel", "战鼓·横撑", .63,.06,.082,"darkwood")
    part("drum-shell", "战鼓·木胎朱漆鼓腔", "lathe", (.78,.34,.78),"#aa4f37",
         profile=[(.43,0),(.47,.08),(.5,.33),(.5,.67),(.47,.92),(.43,1)],segments=28)
    part("drum-hide", "战鼓·蒙皮鼓面", "cylinder", (.68,.025,.68),"#d6b88a",segments=28)
    part("drum-ring", "战鼓·铜圈", "ring", (.72,.033,.72),"gold",inner=.92,segments=28)
    part("drum-peg", "战鼓·压皮铜钉", "ellipsoid", (.032,.027,.032),"#996f39",segments=8)
    part("drum-axle", "战鼓·悬轴", "cylinder", (.075,.14,.075),"bronze",segments=10)
    drum = [item("drum-stone"),item("drum-stand-sill",0,.14,0),item("drum-lintel",0,.33,0),
            item("drum-shell",0,.73,-.17,(90,0,0))]
    for x in (-.29,.29):
        drum += [item("drum-upright", x,.21),item("drum-axle",x,.68,0,(0,0,90 if x<0 else -90))]
    for face in (-1,1):
        z=face*.174
        drum.extend([item("drum-hide",0,.73,z,(face*90,0,0)),
                     item("drum-ring",0,.73,face*.166,(face*90,0,0))])
        for i in range(16):
            a=radians(i*22.5)
            drum.append(item("drum-peg",.326*sin(a),.73+.326*cos(a),z+face*.025))
    group("training-drum", "南台·朱漆夹架战鼓", drum)
    place("training-drum",36.61,12.47,y=.075,yaw=-23)

    # 器械皆为训练用圆头木具；支架有可辨认的榫肩和穿梁。
    deck_rect("staff-foot", "武架·榫接足", .14,.067,.35,"darkwood")
    deck_rect("staff-post", "武架·榫立柱", .061,.68,.062,"#825638")
    deck_rect("staff-tie", "武架·穿梁", .90,.062,.072,"#ae7443")
    part("staff-pole", "练具·圆头木杖", "cylinder", (.037,.85,.037),"#9a764c",segments=8)
    part("staff-end", "练具·卵形头", "ellipsoid", (.068,.128,.047),"#a09068",segments=10)
    part("staff-bind", "练具·藤束", "cylinder", (.050,.10,.050),"#6e6250",segments=8)
    staff_rack=[item("staff-tie",y=.47,z=.025),item("staff-tie",y=.17,z=-.025)]
    for x in (-.39,.39):
        staff_rack.extend([item("staff-foot",x),item("staff-post",x,.056)])
    for i,x in enumerate((-.30,-.18,-.06,.06,.18,.30)):
        shaft_h=.90 if i%2 else 1
        staff_rack.extend([item("staff-pole",x,.05,0,(4,i*7,0),(1,shaft_h,1)),
                           item("staff-end",x,.05+.85*shaft_h,.055),
                           item("staff-bind",x,.575,.04)])
    group("training-rack","南台·练功杖架",staff_rack)
    place("training-rack",33.12,16.61,y=.075,yaw=-88)
    place("training-rack",34.10,12.69,y=.075,yaw=-12)

    # 木护栏与青石望柱共用节长，开敞处不用整块围墙替代。
    deck_rect("court-post", "演武场·木栏立柱", .067,.37,.067,"#815537")
    deck_rect("court-post-cap", "演武场·木柱帽", .087,.045,.087,"#ad8258")
    deck_rect("court-crossbar", "演武场·木横栏", 1,.052,.055,"#996040")
    deck_rect("court-lowrail", "演武场·细木栏", 1,.034,.043,"#805338")
    group("arena-post","演武场·木望柱",[item("court-post"),item("court-post-cap",y=.365)])
    deck_rect("stone-foot", "引桥·望柱墩", .22,.092,.22,"stone")
    deck_rect("stone-post", "引桥·刻槽望柱", .151,.37,.151,"lightstone")
    deck_rect("stone-collar", "引桥·束腰方线", .194,.054,.194,"#a9b1a9")
    part("stone-bud","引桥·莲瓣柱头","lathe",(.174,.16,.174),"#c2c5b9",
         profile=[(.43,0),(.48,.12),(.34,.21),(.47,.43),(.42,.63),(.24,.83),(.04,1)],segments=8)
    group("rail-post","卫台·青石望柱",[item("stone-foot"),item("stone-post",y=.083),
          item("stone-collar",y=.392),item("stone-bud",y=.442)])
    deck_rect("stone-beam","引桥·压顶扶手",1,.075,.09,"lightstone")
    deck_rect("stone-basebeam","引桥·地栿",1,.074,.12,"stone")
    deck_rect("stone-rail","引桥·横杆",1,.045,.064,"#a2aea9")
    deck_rect("stone-baluster","引桥·镂空栏档",.046,.19,.052,"lightstone")
    rail_span_cache = {}

    def rail_span(family, length):
        span=round(length,3)
        cache=(family,span)
        if cache in rail_span_cache:
            return rail_span_cache[cache]
        key=family+"-bay-"+str(round(span*1000))
        if family=="arena":
            elements=[item("court-crossbar",y=.285,scale=(span,1,1)),
                      item("court-lowrail",y=.115,scale=(span,1,1))]
        else:
            elements=[item("stone-basebeam",scale=(span,1,1)),
                      item("stone-beam",y=.35,scale=(span,1,1)),
                      item("stone-rail",y=.184,scale=(span,1,1))]
            elements.extend(item("stone-baluster",x*span,.163) for x in (-.27,.27))
        group(key,"演武场·木栏间" if family=="arena" else "卫台·镂空石栏间",elements)
        rail_span_cache[cache]=key
        return key

    posts={}
    def fence(family, a, b, bays, level=0):
        u,v=a;du=(b[0]-u)/bays;dv=(b[1]-v)/bays
        span_key=rail_span(family,(du*du+dv*dv)**.5)
        angle=0 if abs(du)>abs(dv) else 90
        for i in range(bays):
            place(span_key,u+(i+.5)*du,v+(i+.5)*dv,y=level,yaw=angle)
        post_key="arena-post" if family=="arena" else "rail-post"
        for i in range(bays+1):
            x,z=u+i*du,v+i*dv
            signature=(round(x,3),round(z,3),post_key)
            if signature not in posts:
                posts[signature]=True
                place(post_key,x,z,y=level)

    for start,end,bays in [
        ((32.74,12.27),(37.66,12.27),5),((37.66,12.27),(37.66,17.03),5),
        ((32.74,17.03),(37.66,17.03),5),((32.74,12.27),(32.74,13.98),2),
        ((32.74,15.17),(32.74,17.03),2)]:
        fence("arena",start,end,bays,.04)
    # Openings on the two satellite sides line up with the measured bridges.
    for a,b,bays in [
        ((46.79,-8.96),(53.69,-8.96),7),((53.69,-8.96),(53.69,-2.05),7),
        ((46.79,-2.05),(53.69,-2.05),7),((46.79,-8.96),(46.79,-5.29),4),
        ((46.79,-3.31),(46.79,-2.05),1),
        ((26.05,12.24),(28.61,12.24),3),((31.91,12.24),(32.71,12.24),1),
        ((26.05,17.06),(32.70,17.06),7),((26.05,12.24),(26.05,14.08),2),
        ((26.05,15.32),(26.05,17.06),2)]:
        fence("stone",a,b,bays)
    part("lamp-foot","卫台灯·覆盆座","lathe",(.29,.18,.29),"stone",
        profile=[(.48,0),(.50,.12),(.42,.23),(.42,.43),(.32,.51),(.27,1)],segments=8)
    deck_rect("lamp-stem","卫台灯·方灯柱",.125,.43,.125,"lightstone")
    deck_rect("lamp-base","卫台灯·灯室台",.244,.06,.244,"stone")
    deck_rect("lamp-shade","卫台灯·金纱灯芯",.182,.205,.182,"#e7bb72")
    deck_rect("lamp-jamb","卫台灯·青铜立棂",.023,.225,.023,"#595a4f")
    part("lamp-canopy","卫台灯·小攒尖顶","hiproof",(.37,.16,.37),"#54636a",ridge=.05)
    part("lamp-tip","卫台灯·珠顶","lathe",(.075,.082,.075),"gold",
         profile=[(.42,0),(.49,.27),(.37,.53),(.06,1)],segments=8)
    lamp=[item("lamp-foot"),item("lamp-stem",y=.15),item("lamp-base",y=.56),
          item("lamp-shade",y=.615),item("lamp-canopy",y=.818),item("lamp-tip",y=.961)]
    for x in (-.095,.095):
        for z in (-.095,.095):
            lamp.append(item("lamp-jamb",x,.60,z))
    group("lantern","卫台·四角照夜灯",lamp)
    for u,v in [(53.36,-4.46),(52.40,-2.47),(50.14,-8.88),(30.76,16.97),(26.23,12.53)]:
        place("lantern",u,v)

    # 南台飞舟渡口：绳桩在台外侧，石阶低于坪面；码头正面留足看云的位置。
    deck_rect("dock-underbeam","云渡·悬挑承梁",.85,.12,.11,"darkwood")
    deck_rect("dock-plank","云渡·落脚栈板",.74,.073,.145,"#a47c53")
    deck_rect("dock-edge","云渡·包边",.080,.10,1.22,"#78634c")
    part("dock-cleat","云渡·系缆墩","lathe",(.21,.34,.21),"#887459",
         profile=[(.49,0),(.5,.16),(.28,.22),(.28,.67),(.46,.75),(.46,.92),(.35,1)],segments=10)
    part("coil","云渡·棕绳圈","ring",(.27,.034,.27),"#b59866",inner=.72)
    dock=[item("dock-underbeam",0,-.145,-.39),item("dock-underbeam",0,-.145,.39)]
    for row in range(8):
        dock.append(item("dock-plank",0,-.063,(row-3.5)*.151))
    for x in (-.35,.35):
        dock.append(item("dock-edge",x,-.078,0))
    group("dock-pier","南台·云渡木埠",dock)
    group("mooring","南台·系舟缆桩",[item("dock-cleat"),item("coil",.065,.054,.038),
          item("coil",.065,.084,.038,scale=(.91,1,.91))])
    floor("dock-pier",25.78,14.70,depth=-290)
    for v in (14.11,15.28):
        place("mooring",26.08,v)
    deck_rect("dock-inlay","云渡·石心长席",1.12,.018,3.20,"#758d94")
    deck_rect("dock-fillet","云渡·席边铜线",.032,.011,3.12,"#d0bb87")
    part("dock-disc","云渡·铜瓣云纹","ring",(.68,.015,.68),"#b6b29a",inner=.945,segments=24)
    dock_path=[item("dock-inlay")]
    for x in (-.51,.51):
        dock_path.append(item("dock-fillet",x,.018))
    for z in (-1.10,-.55,0,.55,1.10):
        dock_path.append(item("dock-disc",0,.019,z))
    group("dock-path","南台·引舟席纹",dock_path)
    floor("dock-path",29.10,14.71,depth=-410)

    # 两座桥均有通空石拱、拱券侧面和独立望柱。上面与既有通行网格齐平。
    def arch_masonry(key,label,w,h,thickness,base_y,finish):
        # The receiving island is drawn as a painted landscape. Any submerged
        # masonry behind its lip is hidden in a real bridge. Its apparent
        # plane in this orthographic camera is X - 106/(2*40.3337)*Y = 1.5.
        # Cut only the buried end at that plane to keep the visible arch open.
        def clearance(p):
            return 1.495 - p[0] + (106/80.667)*(p[1]+base_y)
        def exposed(poly):
            out=[]
            for a,b in zip(poly,poly[1:]+poly[:1]):
                fa,fb=clearance(a),clearance(b)
                if fa>=0:
                    out.append(a)
                if (fa<0)!=(fb<0):
                    f=fa/(fa-fb)
                    out.append((a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f))
            return out
        radius=w*.39
        pieces=[]
        for sign in (-1,1):
            voussoirs=[]
            for i in range(10):
                a,b=i*pi/20,(i+1)*pi/20
                x0,x1=sign*radius*sin(a),sign*radius*sin(b)
                y0,y1=h*(.52+.32*cos(a)),h*(.52+.32*cos(b))
                voussoirs.append([(x0,y0),(x1,y1),(x1,h),(x0,h)])
            voussoirs.append([(sign*radius,0),(sign*w/2,0),(sign*w/2,h),(sign*radius,h)])
            for i,poly in enumerate(voussoirs):
                poly=exposed(poly)
                if len(poly)<3: continue
                area=sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(poly,poly[1:]+poly[:1]))
                if abs(area)<.00001: continue
                if area>0: poly.reverse()
                stone=key+("-arrival-" if sign>0 else "-bank-")+str(i)
                rings=[[(x,y,z) for x,y in poly] for z in (-thickness/2,thickness/2)]
                part(stone,label+"·拱券石", "sections",(w,h,thickness),finish,rings=rings)
                pieces.append(item(stone))
        group(key,label,pieces)
    arch_masonry("bridge-arch","引桥·整券拱腹",3.07,.88,1,-.96,"#92998f")
    arch_masonry("bridge-face","引桥·外券石",3.09,.89,.095,-.955,"#b3b8ac")
    part("bridge-key", "引桥·券顶锁石","prism",(.19,.20,.14),"lightstone",
         points=[(-.50,-.5),(.50,-.5),(.39,.50),(-.39,.50)])
    deck_rect("bridge-edge","引桥·长压条石",3.13,.094,.155,"#bfc1b6")
    deck_rect("bridge-bed","引桥·铺装承板",3.10,.10,1,"stone")
    deck_rect("bridge-pave","引桥·青灰铺石",1,.022,1,"#c3c6ba")
    deck_rect("bridge-pave-warm","引桥·暖灰铺石",1,.022,1,"#babcae")
    deck_rect("bridge-line","引桥·沿边石线",3.03,.012,.037,"#9ea497")
    for key,name,width in [("east-bridge","东台·炼丹拱桥",1.99),("south-bridge","南台·山门石桥",3.30)]:
        body=[item("bridge-arch",0,-.96,0,scale=(1,1,width-.16)),
              item("bridge-bed",0,-.103,0,scale=(1,1,width))]
        for side in (-1,1):
            z=side*(width-.095)/2
            body.extend([item("bridge-face",0,-.955,z),
                         item("bridge-key",0,-.289,z+side*.049),
                         item("bridge-edge",0,-.085,z),
                         item("bridge-line",0,.020,z-side*.083)])
        # Offset the courses half a slab, with short end stones on odd courses.
        rows=int(round(width/.31))
        for row in range(rows):
            z=(row-(rows-1)/2)*(width-.18)/rows
            edges=[-1.515]+([-.99,-.39,.21,.81] if row%2==0 else [-1.24,-.64,-.04,.56,1.16])+[1.515]
            for n,(a,b) in enumerate(zip(edges,edges[1:])):
                body.append(item("bridge-pave-warm" if (row+n)%5==1 else "bridge-pave",
                                 (a+b)/2,0,z,scale=(b-a-.014,1,(width-.18)/rows-.012)))
        group(key,name+"桥身",body)
    floor("east-bridge",45.26,-4.30,depth=-220)
    floor("south-bridge",30.262,10.70,yaw=-90,depth=-220)
    for v in (-5.27,-3.33):
        fence("stone",(43.76,v),(46.76,v),3,.016)
    for u in (28.63,31.89):
        fence("stone",(u,9.20),(u,12.20),3,.016)

    # 门前抱鼓石与桥栏是不同的构件，位置按 v4 门楼实测双柱墩。
    deck_rect("gate-drum-base","桥头·抱鼓方座",.45,.13,.38,"stone")
    deck_rect("gate-drum-tenon","桥头·鼓墩",.294,.25,.235,"#a0a49c")
    part("gate-drum-disc","桥头·抱鼓鼓石","lathe",(.44,.24,.44),"lightstone",
         profile=[(.42,0),(.47,.09),(.50,.24),(.48,.49),(.50,.75),(.47,.91),(.42,1)],segments=20)
    part("gate-drum-face","桥头·鼓面盘纹","ring",(.321,.017,.321),"#a4a99f",inner=.79)
    cover=[item("gate-drum-base"),item("gate-drum-tenon",y=.105),
           item("gate-drum-disc",0,.404,-.117,(90,0,0))]
    for side in (-1,1):
        cover.append(item("gate-drum-face",0,.404,side*.123,(side*90,0,0)))
    group("bridge-gate-drum","南桥·抱鼓石",cover)
    for u in (29.427,31.097):
        place("bridge-gate-drum",u,9.44,yaw=90)

    # Full elevations and top plans for enclosed blocks and their large assemblies.
    # Translate the registered instance transforms into each compound's local frame.
    def compound(key,name,center,selection):
        children=[]
        for asset,u,v,y,yaw in placed:
            if selection(asset,u,v):
                children.append(item(asset,u-center[0],y,v-center[1],(0,yaw,0)))
        sheet(key,name,children)
    compound("east-court","东台·丹房炉院总图",(50.23,-5.49),
             lambda asset,u,v: u>=46.77 and v<0)
    compound("south-arena","南台·演武院总图",(35.20,14.65),
             lambda asset,u,v: u>=32.71 and u<=38 and v>=12.24)
    compound("south-dock","南台·云舟渡口总图",(27.5,14.65),
             lambda asset,u,v: u<=29.11 and v>=12.22)
    compound("east-bridge-assembly","东台·石拱引桥总图",(45.26,-4.30),
             lambda asset,u,v: 43.75<=u<=46.77 and -5.31<=v<=-3.29)
    compound("south-bridge-assembly","南台·山门引桥总图",(30.262,10.70),
             lambda asset,u,v: 28.60<=u<=31.92 and 9.19<=v<=12.21)
