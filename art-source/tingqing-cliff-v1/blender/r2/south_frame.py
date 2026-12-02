"""Assemble the five unequal south-eave bays in R1 hall coordinates.

Local X runs from the west interior face towards the east, local Y starts at
the south wall and increases northward. All locations are in metres.
"""
from math import pi


COLUMN_X = (.38, 3.14, 7.06, 10.44, 14.36, 17.12)
COLUMN_Y = .35
CENTRE_X = 8.75
COLUMN_BASE_Z = .392
COLUMN_HEAD_Z = 4.10
FANG_Z = 3.69
LOWER_ARM_Z = 4.215
LOWER_ARM_TOP = 4.451
LINK_Z = 4.516
X_UNIT_BAY = 3.38


def _mesh_data(mesh):
    return [tuple(v.co) for v in mesh.vertices], [list(p.vertices) for p in mesh.polygons]


def _positive_half(profile):
    """Clip one polygon against local X=0, preserving winding and open lips."""
    result = []
    for a, b in zip(profile[-1:] + profile[:-1], profile):
        a_in = a[0] >= -1e-7
        b_in = b[0] >= -1e-7
        if a_in != b_in:
            t = -a[0] / (b[0] - a[0])
            result.append((0., a[1]+t*(b[1]-a[1]), a[2]+t*(b[2]-a[2])))
        if b_in:
            result.append((max(0.,b[0]), b[1], b[2]))
    return result


def _through_column(api):
    # The prototype has a one-ended mortise entering from +X. Its bottoming
    # wall extends 9 mm past the symmetry plane. Mirroring the socketed half
    # leaves one continuous rectangular through-mortise at the shared posts.
    original, polygons = _mesh_data(api.sources['timber_column'])
    vertices, faces, by_key = [], [], {}

    def add_face(points):
        indices = []
        for xyz in points:
            key = tuple(round(c, 6) for c in xyz)
            if key not in by_key:
                by_key[key] = len(vertices)
                vertices.append(key)
            index = by_key[key]
            if not indices or indices[-1] != index:
                indices.append(index)
        if len(indices)>1 and indices[0]==indices[-1]:
            indices.pop()
        if len(set(indices)) >= 3:
            faces.append(indices)

    for face in polygons:
        half = _positive_half([original[i] for i in face])
        if len(half) < 3 or not any(point[0] > 1.e-6 for point in half):
            continue
        add_face(half)
        add_face([(-x,y,z) for x,y,z in reversed(half)])
    identity = 'south_column_through'
    api.mesh(identity,'中间檐柱 · 贯通阑额卯',vertices,faces,'timber')
    return identity


def _fit_fang(api, span):
    # The ends of each fang retain the source shoulder, bead and tenon dimensions.
    # All length changes take place on the straight middle portion of the member.
    if abs(span-X_UNIT_BAY) < 1.e-6:
        return 'timber_fang'
    verts, faces = _mesh_data(api.sources['timber_fang'])
    delta = (span-X_UNIT_BAY)/2
    adjusted = []
    for x,y,z in verts:
        end_gap = .004 if abs(x) > X_UNIT_BAY/2-.001 else 0.
        adjusted.append((x+(delta-end_gap)*(1 if x>0 else -1),y,z))
    identity = f'south_fang_{round(span*1000)}'
    api.mesh(identity,f'双肩阑额 · 柱距 {span:.2f} m',adjusted,faces,'timber')
    return identity


def _scarf_link(api, length, first, last):
    """Create the lower/upper halves of a joint centred directly over a sheng."""
    over = .090
    height = .155
    lap = .0775
    if first:
        lower = [(0,.026),(.035,0)]
        top_left = [(.025,height),(0,height-.020)]
    else:
        lower = [(-over,lap),(over,lap),(over,0)]
        top_left = [(-over,height)]
    if last:
        lower += [(length-.035,0),(length,.026)]
        upper = [(length,height-.020),(length-.025,height)]
    else:
        lower += [(length+over,0)]
        upper = [(length+over,lap),(length-over,lap),(length-over,height)]
    section = lower + upper + top_left
    n = len(section)
    verts = [(x,y,z) for y in (-.074,.074) for x,z in section]
    faces = [list(range(n)),list(reversed(range(n,2*n)))]
    faces += [(i+n,(i+1)%n+n,(i+1)%n,i) for i in range(n)]
    which = 'west' if first else 'east' if last else 'mid'
    identity = f'south_link_{which}_{round(length*1000)}'
    api.mesh(identity,'正心柱头枋 · 搭接段',verts,faces,'timber')
    return identity


def build(api):
    """Place six shared supports, five sets of beams and one central bay door."""
    post_id = _through_column(api)
    bases='南檐 · 石础'
    shafts='南檐 · 檐柱'
    brackets='南檐 · 柱头铺作'
    framing='南檐 · 梁枋'
    doors='南门 · 抱框与横披'
    for i,x in enumerate(COLUMN_X):
        end = i in (0,len(COLUMN_X)-1)
        shaft = 'timber_column' if end else post_id
        angle = pi if i==len(COLUMN_X)-1 else 0.
        api.put('timber_foot',(x,COLUMN_Y,0.),group=bases)
        api.put('timber_plinth',(x,COLUMN_Y,.164),group=bases)
        api.put(shaft,(x,COLUMN_Y,COLUMN_BASE_Z),rot=(0,0,angle),group=shafts)
        api.put('timber_ludou',(x,COLUMN_Y,COLUMN_HEAD_Z),group=brackets)
        api.put('timber_cross_gong',(x,COLUMN_Y,LOWER_ARM_Z),group=brackets)
        api.put('timber_huagong',(x,COLUMN_Y,LOWER_ARM_Z),group=brackets)
        for dx in (-.45,.45):
            api.put('timber_sheng',(x+dx,COLUMN_Y,LOWER_ARM_TOP),group=brackets)
        for y,extra in [(COLUMN_Y-.60,0.),(COLUMN_Y+.60,.340)]:
            if extra:
                api.put('timber_tuofeng',(x,y,LOWER_ARM_TOP),group=brackets)
            api.put('timber_sheng',(x,y,LOWER_ARM_TOP+extra),group=brackets)
            api.put('timber_outer_gong',(x,y,LOWER_ARM_TOP+extra+.065),group=brackets)
            api.put('timber_saddle',(x,y,LOWER_ARM_TOP+extra+.065+.170),group=brackets)

    beams = {}
    for a,b in zip(COLUMN_X,COLUMN_X[1:]):
        span = round(b-a,3)
        if span not in beams:
            beams[span]=_fit_fang(api,span)
        api.put(beams[span],((a+b)/2,COLUMN_Y,FANG_Z),group=framing)

    # One joint per internal axis, immediately above the eastern sheng. Each
    # member contributes half its depth over 180 mm. No coplanar duplicate beam.
    cuts = [COLUMN_X[0]-.601]+[x+.45 for x in COLUMN_X[1:-1]]+[COLUMN_X[-1]+.601]
    links = {}
    for i,(a,b) in enumerate(zip(cuts,cuts[1:])):
        key = (round(b-a,3),i==0,i==len(cuts)-2)
        if key not in links:
            links[key] = _scarf_link(api,*key)
        api.put(links[key],(a,COLUMN_Y,LINK_Z),group=framing)

    # The modular study used a common local origin for the jambs and columns.
    # In R1 the door belongs to the enclosure, 350 mm in front of the column line.
    # The R1 walk-surface lip at the approach is 45 mm above the hall datum.
    # Extend the jambs from the original foot and preserve 3.15 m clear above it.
    approach_rise = .045
    jamb_scale = (1, 1, (3.15 + approach_rise)/3.15)
    api.put('door_jamb',(CENTRE_X-1.28,0.,0.),scale=jamb_scale,group=doors)
    api.put('door_jamb',(CENTRE_X+1.28,0.,0.),rot=(0,0,pi),scale=jamb_scale,group=doors)
    api.put('door_header',(CENTRE_X,0.,3.15+approach_rise),group=doors)
    for dx in (-.98,-.64,.64,.98):
        api.put('door_pin',(CENTRE_X+dx,-.162,3.30+approach_rise),group=doors)
