"""Panel the back of the deep brackets against the measured boarding soffit."""
from math import ceil
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def boarding_sampler(api):
    verts, faces = [], []
    for ob in api.collection.all_objects:
        key = ob.get('part_id','')
        if 'roof_boards' not in key and 'roof_board' not in key:
            continue
        start = len(verts)
        matrix = ob.matrix_world
        verts.extend(matrix@v.co-api.origin for v in ob.data.vertices)
        faces.extend([start+i for i in poly.vertices] for poly in ob.data.polygons)
    if not faces:
        raise RuntimeError('No boarding found for bracket-wall interface')
    tree = BVHTree.FromPolygons(verts,faces,all_triangles=False)
    def sample(x,y):
        # At a board joint use the lower of the two flanking soffit intercepts.
        heights=[]
        for dx,dy in [(0,0),(.008,.006),(-.008,-.006)]:
            point, _, _, _ = tree.ray_cast((x+dx,y+dy,3.55),(0,0,1),5.)
            if point is not None:
                heights.append(point.z)
        if not heights:
            raise ValueError(f'No soffit at {x} {y}')
        return min(heights)
    return sample


def build(api):
    height = boarding_sampler(api)
    axes=(.38,3.14,7.06,10.44,14.36,17.12)
    surfaces=[
        ('南',[(x,.74) for x in axes]),
        ('东',[(17.00,.74),(17.00,2.82),(17.00,4.90)]),
        ('西',[(.5,.74),(.5,2.82),(.5,4.90)]),
    ]
    registry={}
    def piece(name,x,y,z,ux,uy,length,bottom_left,top_left,bottom_right,top_right,half,kind):
        # Extrude a trapezoid along the wall normal. The upper edge matches
        # the actual underside of the R2 boards. Parts keep their local pivot.
        dims=tuple(round(v,4) for v in (length,bottom_left,top_left,bottom_right,top_right,half))
        fingerprint=(kind, dims)
        key=registry.get(fingerprint)
        if key is None:
            key='frieze_'+kind+'_'+str(len(registry)+1)
            vertices=[(along, across,he)
                      for across in (-half,half)
                      for along,he in [(0,bottom_left),(length,bottom_right),
                                        (length,top_right),(0,top_left)]]
            faces=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]
            api.mesh(key,name,vertices,faces,kind)
            registry[fingerprint]=key
        from math import atan2
        api.put(key,(x,y,z),(0,0,atan2(uy,ux)),group='拱后护壁与压条')
    for side,centres in surfaces:
        for p,q in zip(centres,centres[1:]):
            along=Vector(q)-Vector(p)
            span=along.length
            ux,uy=along.normalized()
            count=ceil(span/.91)
            u=span/count
            z=3.65
            for i in range(count):
                x,y=p[0]+ux*i*u,p[1]+uy*i*u
                a=height(x,y)-z+.006
                b=height(x+ux*u,y+uy*u)-z+.006
                piece('拱后护壁板',x,y,z,ux,uy,u,0,a,0,b,.041,'infill')
                # Narrow battens cover board joints; a shallow horizontal rail
                # conceals the window frame tops directly below the bracket zone.
                piece('拼缝压条',x,y,z,ux,uy,.032,0,a,0,a,.05,'timber')
            piece('下沿横槛',p[0],p[1],z,ux,uy,span,-.028,.076,-.028,.076,.068,'timber')
