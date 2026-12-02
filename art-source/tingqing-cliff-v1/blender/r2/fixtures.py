"""Paired pierced spandrels, plaque spacers and the original lantern suspension."""
from math import cos, sin, tau, pi

def bezier_loop(segments, steps=9):
    pts = []
    for a,b,c,d in segments:
        for i in range(steps):
            t=i/steps
            pts.append(tuple((1-t)**3*a[j]+3*(1-t)**2*t*b[j]+3*(1-t)*t*t*c[j]+t**3*d[j] for j in range(2)))
    return pts

def spandrel(api):
    # A pierced underside remains visible against the sky from the approach.
    outer=bezier_loop([
        ((.0,-.01),(.21,-.006),(.67,-.009),(.83,-.012)),
        ((.83,-.012),(.90,-.013),(.89,-.079),(.806,-.106)),
        ((.806,-.106),(.69,-.119),(.60,-.091),(.492,-.194)),
        ((.492,-.194),(.40,-.30),(.36,-.282),(.304,-.298)),
        ((.304,-.298),(.193,-.319),(.203,-.456),(.133,-.526)),
        ((.133,-.526),(.071,-.576),(.018,-.496),(.001,-.443)),
        ((.001,-.443),(.002,-.314),(.0,-.098),(.0,-.01))])
    inner=bezier_loop([
        ((.106,-.082),(.203,-.078),(.468,-.067),(.579,-.066)),
        ((.579,-.066),(.62,-.067),(.58,-.093),(.519,-.113)),
        ((.519,-.113),(.461,-.129),(.412,-.173),(.375,-.195)),
        ((.375,-.195),(.311,-.241),(.268,-.221),(.231,-.24)),
        ((.231,-.24),(.193,-.25),(.181,-.301),(.154,-.31)),
        ((.154,-.31),(.12,-.32),(.099,-.279),(.099,-.241)),
        ((.099,-.241),(.09,-.17),(.089,-.102),(.106,-.082))])
    n=len(outer)
    verts=[(x,y,z) for y,path in [(-.061,outer),(-.061,inner),(.061,outer),(.061,inner)] for x,z in path]
    faces=[]
    for i in range(n):
        j=(i+1)%n
        faces.extend([(i,j,n+j,n+i),(2*n+j,2*n+i,3*n+i,3*n+j),
                      (j,i,2*n+i,2*n+j),(n+i,n+j,3*n+j,3*n+i)])
    api.mesh('scroll_spandrel','卷云透雕雀替',verts,faces,'carved')
    axes=(.38,3.14,7.06,10.44,14.36,17.12)
    for a,b in zip(axes,axes[1:]):
        for x,sign in [(a,1),(b,-1)]:
            api.put('scroll_spandrel',(x+sign*.138,.348,3.706), (0,0,0 if sign==1 else pi),group='梁下雀替')

def ring_mesh(api):
    n,m=24,8
    verts=[]; faces=[]
    for i in range(n):
        a=tau*i/n
        for j in range(m):
            b=tau*j/m
            verts.append(((.041+.009*cos(b))*cos(a),.009*sin(b),(.077+.009*cos(b))*sin(a)))
    for i in range(n):
        for j in range(m):
            faces.append((i*m+j,((i+1)%n)*m+j,((i+1)%n)*m+(j+1)%m,i*m+(j+1)%m))
    api.mesh('loop_chain','锻铜长环',verts,faces,'metal')

def peg(api):
    # Wall-side spacers bridge from the plaque back to the beam front.
    poly=[(-.045,-.052),(.044,-.052),(.061,-.033),(.061,.038),(.041,.054),(-.043,.054),(-.060,.033),(-.060,-.033)]
    verts=[(x,y,z) for y in (-.175,.245) for x,z in poly]
    n=len(poly)
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    api.mesh('sign_spacer','挂匾木托',verts,faces,'timber')
    for x in (8.01,9.49):
        api.put('sign_spacer',(x,0,3.80),group='匾灯挂件')
    # The existing silk cords end at z=3.84. A line of alternating links
    # reaches up and back to the forward purlin, clear of the walk corridor.
    ring_mesh(api)
    for x in (5.65,11.85):
        for i in range(8):
            t=i/7
            api.put('loop_chain',(x,-.40+.151*t,3.905+.128*i),
                    (-.154,0,pi*.5*(i%2)),group='匾灯挂件')

def build(api):
    spandrel(api)
    peg(api)
