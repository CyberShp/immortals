"""One editable south-eaves cut through 问衡堂; all units are metres.

X runs along the eaves and +Y climbs into the roof. Origins of timber profiles are
their axis or lower bedding plane; clay components use the sheathing plane at
their downhill lip. Each registered master is shared by every placed instance.
"""
def assemble_south_eaves():
    from math import atan, cos, pi, sin, sqrt, tau

    span = 4.68
    slope = .34 / 1.20
    pitch = atan(slope)
    c, s = cos(pitch), sin(pitch)
    rafter_radius = .073
    purlin_radius = .14
    # Tangent to both circular purlins; the 2 mm seat allowance beds the rafter.
    rafter_axis_at_zero = 4.91 + .6*slope + (purlin_radius + rafter_radius) / c - .002
    eave_y = -1.235
    back_y = 1.02
    rafter_length = (back_y - eave_y) / c
    sheathing_thickness = .034
    deck_at = rafter_radius + sheathing_thickness - .003

    def anchored(x, base_y, offset=0.):
        return (x, base_y-offset*s, rafter_axis_at_zero+slope*base_y+offset*c)

    class ClayOrWood:
        def __init__(self):
            self.vertices = []
            self.faces = []

        def shell(self, rings):
            """Rings have matching winding. Flip the complete shell if necessary."""
            verts = [v for ring in rings for v in ring]
            n = len(rings[0])
            assert all(len(r)==n for r in rings)
            faces = [tuple(range(n-1,-1,-1))]
            for k in range(len(rings)-1):
                lo, hi = k*n,(k+1)*n
                faces.extend((lo+i,lo+(i+1)%n,hi+(i+1)%n,hi+i) for i in range(n))
            faces.append(tuple(range(len(verts)-n,len(verts))))
            # Construct normals per closed island, including front-facing relief.
            volume6 = 0.
            for f in faces:
                ax,ay,az = verts[f[0]]
                for i in range(1,len(f)-1):
                    bx,by,bz=verts[f[i]]
                    cx,cy,cz=verts[f[i+1]]
                    volume6 += ax*(by*cz-bz*cy) + ay*(bz*cx-bx*cz) + az*(bx*cy-by*cx)
            if volume6 < 0: faces=[tuple(reversed(f)) for f in faces]
            start = len(self.vertices)
            self.vertices.extend(verts)
            self.faces.extend(tuple(start+i for i in f) for f in faces)

        def install(self, key, name, family):
            register(key,name,family,self.vertices,self.faces)

    def swept_x(profile, length):
        o=ClayOrWood()
        o.shell([[(x,y,z) for y,z in profile] for x in (-length/2,length/2)])
        return o

    # Rounded purlins extend over the cut faces to show the support on either side.
    o=ClayOrWood()
    rings=[]
    for x,rad in ((-span/2,.135),(-span/2+.006,purlin_radius),
                  (span/2-.006,purlin_radius),(span/2,.135)):
        rings.append([(x,rad*cos(i*tau/32),rad*sin(i*tau/32)) for i in range(32)])
    o.shell(rings); o.install("eave_purlin","檐部圆檩",4)
    place("eave_purlin",(0,-.60,4.91))
    place("eave_purlin",(0,.60,5.25))

    # An eased end and a narrow recessed band keep the circular rafter head readable
    # under the fascia. There is real bearing on both purlins and the boards above.
    o=ClayOrWood();rings=[]
    for y,rad in ((0,.067),(.005,.072),(.018,.073),(.027,.0715),
                  (.030,.0715),(.034,.073),(rafter_length-.006,.073),(rafter_length,.069)):
        rings.append([(rad*cos(i*tau/24),y,rad*sin(i*tau/24)) for i in range(24)])
    o.shell(rings); o.install("round_rafter","圆身檐椽",5)
    for i in range(18):
        place("round_rafter",anchored(-span/2+(i+.5)*.26,eave_y),(pitch,0,0))

    # Fascia masks the top of the rafter tips, while their rounded lower halves
    # remain visible. The top rabbet seats the first board and touches the pan lips.
    fascia=[(-.042,.027),(-.049,.035),(-.049,.057),(-.057,.061),
            (-.057,.070),(-.051,.074),(-.051,.099),(-.046,.104),
            (.019,.104),(.023,.100),(.023,.076),(-.001,.076),(-.001,.027)]
    swept_x(fascia,span).install("eave_fascia","榫口小连檐",5)
    place("eave_fascia",anchored(0,eave_y),(pitch,0,0))

    # Eight transverse boards make a physical deck. Chamfered edges leave fine
    # joints at the side section but a continuous roof substrate.
    board_start = .020
    board_end = rafter_length-.013
    board_pitch = (board_end-board_start)/8
    width = board_pitch-.0005
    end_bevel=.0018
    board_profile=[(0,end_bevel),(end_bevel,0),(width-end_bevel,0),
                   (width,end_bevel),(width,sheathing_thickness-end_bevel),
                   (width-end_bevel,sheathing_thickness),(end_bevel,sheathing_thickness),
                   (0,sheathing_thickness-end_bevel)]
    swept_x(board_profile,span).install("roof_sheathing","檐部望板",5)
    for i in range(8):
        place("roof_sheathing",anchored(0,eave_y+(board_start+i*board_pitch)*c,rafter_radius-.002),
              (pitch,0,0))

    row_step=.29; tile_length=.35
    tile_start=eave_y-.042*c
    half_pan=.1375
    clay_thick=.0155

    def pan_curve(x):
        # True dished watercourse, about 47 mm deep across a width of 275 mm.
        return .047*(abs(x)/half_pan)**1.95

    def pan(o,first=False):
        rings=[]
        # The raised downhill mouth of each upper tile clears the previous tile's
        # 60 mm tail. It settles back onto the deck immediately behind the lap.
        for y,head_lift,thickness in ((0,.0170,.0145),(.004,.0174,.016),
            (.060,.0167,clay_thick),(.115,0.,clay_thick),(.340,0.,clay_thick),
            (tile_length,0.,.013)):
            width=half_pan-.007*(y/tile_length)
            if first: head_lift=0.
            profile=[]
            for j in range(17):
                x=-width+2*width*j/16
                profile.append((x,y,head_lift+pan_curve(x)+thickness))
            for j in range(16,-1,-1):
                x=-width+2*width*j/16
                profile.append((x,y,head_lift+pan_curve(x)))
            rings.append(profile)
        o.shell(rings)

    def cover(o,first=False):
        rings=[]
        # A wider bell at the open end slips over the narrow tail of the lower cap.
        # The side cheeks sit on the high portions of both neighbouring pan tiles.
        for y,rad,h,lip in ((0,.071,.066,.0105),(.005,.0718,.067,.011),
                            (.060,.0705,.065,.0105),(.103,.061,.060,.010),
                            (.330,.058,.055,.0095),(tile_length,.057,.054,.009)):
            seat=pan_curve(.130-rad)+clay_thick+(.016 if not first and y<=.060 else 0)
            cap=[]
            for j in range(19):
                a=j*pi/18
                cap.append((rad*cos(a),y,seat+h*sin(a)))
            for j in range(18,-1,-1):
                a=j*pi/18
                cap.append(((rad-lip)*cos(a),y,seat+(h-lip)*sin(a)))
            rings.append(cap)
        o.shell(rings)

    def embossed(o,outline,inner,x0,z0,base_y,rotation=0.):
        """A low fired relief with a beveled shoulder and one shallow central ridge."""
        def ring(pts,y):
            return [(x0+x*cos(rotation)-z*sin(rotation),y,z0+x*sin(rotation)+z*cos(rotation))
                    for x,z in pts]
        inset=[(x*.82,z*.85) for x,z in outline]
        o.shell([ring(outline,base_y+.002),ring(outline,base_y-.001),
                ring(inset,base_y-.003),ring(inner,base_y-.0055)])

    def drip(o):
        # Water drains down the pointed lower tip. The upper contour follows the
        # actual curved pan mouth; the clay lip is bonded across its entire width.
        upper=[(-.121+i*.242/18,pan_curve(-.121+i*.242/18)+.014) for i in range(19)]
        lower=[(.119,-.004),(.108,-.019),(.093,-.023),(.084,-.032),
               (.072,-.031),(.056,-.042),(.046,-.042),(.033,-.051),
               (.025,-.063),(.014,-.071),(.0,-.088),(-.014,-.071),
               (-.025,-.063),(-.033,-.051),(-.046,-.042),(-.056,-.042),
               (-.072,-.031),(-.084,-.032),(-.093,-.023),(-.108,-.019),(-.119,-.004)]
        outline=upper+lower
        o.shell([[(x,.006,z) for x,z in outline],[(x,-.014,z) for x,z in outline],
            [(x*.975,-.018,z*.953) for x,z in outline]])
        leaf=[(0,-.021),(.007,-.008),(.009,.002),(.006,.011),(0,.020),
              (-.006,.011),(-.009,.002),(-.007,-.008)]
        center=[(x*.36,z*.79) for x,z in leaf]
        embossed(o,leaf,center,0,-.032,-.017)
        # Six small raised leaf-veins follow the paired spill channels.
        sprig=[(0,-.017),(.005,-.004),(.005,.005),(.003,.012),(0,.016),
               (-.003,.012),(-.005,.005),(-.005,-.004)]
        ridge=[(x*.34,z*.80) for x,z in sprig]
        for side in (-1,1):
            for x,z,angle in ((.024,-.018,.77),(.051,-.007,1.04),(.078,.002,1.15)):
                embossed(o,sprig,ridge,side*x,z,-.017,-side*angle)

    def round_face(o):
        # A barrel end is capped by a full circular antefix, not a half-cylinder cut.
        # Turned concentric rings are integral to the face, with eight lotus petals
        # and an umbo in low relief. This is visible in the eye-height eaves detail.
        z0=.046
        stations=[(.009,.066),(.003,.075),(-.004,.077),(-.013,.077),
                  (-.018,.074),(-.018,.069),(-.015,.066),(-.015,.061),
                  (-.018,.059),(-.018,.056),(-.0155,.054)]
        o.shell([[(r*cos(i*tau/48),y,z0+r*sin(i*tau/48)) for i in range(48)] for y,r in stations])
        petals=[(0,-.019),(.006,-.012),(.009,-.003),(.008,.007),(.004,.014),
                (0,.021),(-.004,.014),(-.008,.007),(-.009,-.003),(-.006,-.012)]
        relief=[(x*.30,z*.84) for x,z in petals]
        for i in range(8):
            a=i*tau/8
            embossed(o,petals,relief,-.032*sin(a),z0+.032*cos(a),-.0155,a)
        o.shell([[(r*cos(i*tau/24),y,z0+r*sin(i*tau/24)) for i in range(24)]
                for y,r in ((-.0145,.013),(-.019,.013),(-.024,.008),(-.025,.004))])

    o=ClayOrWood();pan(o);o.install("pan_tile","沟底仰瓦",6)
    o=ClayOrWood();cover(o);o.install("barrel_tile","覆垄筒瓦",6)
    o=ClayOrWood();pan(o,True);drip(o);o.install("drip_pan","花叶滴水",6)
    o=ClayOrWood();cover(o,True);round_face(o);o.install("round_tile_end","八瓣莲纹瓦当",6)
    for row in range(8):
        base_y=tile_start+row*row_step*c
        for i in range(18):
            place("drip_pan" if row==0 else "pan_tile",
                anchored(-span/2+(i+.5)*.26,base_y,deck_at),(pitch,0,0))
        for i in range(19):
            place("round_tile_end" if row==0 else "barrel_tile",
                anchored(-span/2+i*.26,base_y,deck_at),(pitch,0,0))

assemble_south_eaves()
