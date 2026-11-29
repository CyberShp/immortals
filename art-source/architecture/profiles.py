"""Section drawings in local X (width), Y (height), Z (depth), origin at the sill.

The same ordered station outlines serve the orthographic drafting pass and,
after the drawings have been written, the solid loft / GLB export pass.
"""
from math import cos, sin, pi, floor
import numpy as np

PALETTE = {
    'stone': '#9eaaa6', 'lightstone': '#d0cec0', 'darkstone': '#65757b',
    'wood': '#986344', 'darkwood': '#513b32', 'redwood': '#9a4833',
    'roof': '#405c6d', 'jade': '#57958a', 'gold': '#d6ad64',
    'bronze': '#9a794a', 'plaster': '#e5ddc6', 'water': '#60989a',
    'leaf': '#527660', 'earth': '#6d5a47', 'paper': '#ead4a2',
}


def colour(value):
    value = PALETTE.get(value, value)
    return tuple(bytes.fromhex(value.lstrip('#')))


def tone(c, factor):
    return tuple(min(255, max(0, round(x * factor))) for x in c)


class Sections:
    def __init__(self):
        self.panels = []

    def face(self, points, color, reverse=False):
        self.panels.append((list(reversed(points)) if reverse else list(points), color))

    def loft(self, rings, colors, cap=True):
        """Rings run clockwise as seen looking down Y, from bottom to top."""
        n = len(rings[0])
        if cap:
            self.face(rings[0], colors(0, 0))
        for k, (a, b) in enumerate(zip(rings, rings[1:])):
            for i in range(n):
                j = (i + 1) % n
                self.face([a[i], b[i], b[j], a[j]], colors(k, i))
        if cap:
            self.face(rings[-1], colors(len(rings)-1, 0), True)

    def slab(self, outline, low, high, color):
        if sum(p[0]*q[1] - q[0]*p[1] for p, q in zip(outline, outline[1:]+outline[:1])) < 0:
            outline = list(reversed(outline))
        self.loft([[(x,y,z) for x,z in outline] for y in [low,high]], lambda *_: color)


def specification(shape, size, material, opt):
    w,h,d = size
    c = colour(material)
    s = Sections()
    n = opt.get('segments', 16 if shape in ('lathe','ring') else 12)
    circle = [(cos(2*pi*i/n),sin(2*pi*i/n)) for i in range(n)]
    rect = [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]
    if shape in ('box','beam','prism'):
        outline = opt.get('points',rect)
        s.slab([(x*w,z*d) for x,z in outline],0,h,c)
    elif shape in ('lathe','cylinder','cone','ellipsoid','ring'):
        if shape == 'ellipsoid':
            steps = opt.get('rings',5)
            profile = [(.5*sin(pi*i/steps),(1-cos(pi*i/steps))/2) for i in range(steps+1)]
        elif shape == 'ring':
            r = opt.get('inner',.76)*.5
            profile = [(r,0),(.5,0),(.5,1),(r,1),(r,0)]
        elif shape == 'lathe':
            profile = opt['profile']
        else:
            profile = [(.5,0),(0 if shape=='cone' else .5,1)]
        rings = [[(x*w*r,y*h,z*d*r) for x,z in circle] for r,y in profile]
        s.loft(rings,lambda *_: c,shape!='ring')
    elif shape == 'stairs':
        steps=opt.get('steps',7)
        for i in range(steps):
            za = (i/steps-.5)*d
            zb = ((i+1)/steps-.5)*d
            s.slab([(-w/2,za),(w/2,za),(w/2,zb),(-w/2,zb)],0,h*(1-i/steps),tone(c,1-.018*(i%3)))
    elif shape == 'arch':
        # Each pier and its half-arch are drafted from the same intrados.
        radius = opt.get('opening',.67)*.5*w
        spring = h*.52
        for side in [-1,1]:
            for i in range(10):
                a,b = [pi/2*j/10 for j in (i,i+1)]
                x1,x2=side*radius*sin(a),side*radius*sin(b)
                y1,y2=spring+cos(a)*h*.32,spring+cos(b)*h*.32
                _front_elevation(s,[(x1,y1),(x2,y2),(x2,h),(x1,h)],d,tone(c,1-.018*(i%3)))
            x1,x2=side*radius,side*w/2
            _front_elevation(s,[(x1,0),(x2,0),(x2,h),(x1,h)],d,c)
    elif shape in ('roof','hiproof'):
        # Four joined, concave slopes. Interlocking raised pan-tile courses and
        # their eave ends are geometry, including the ends of a hipped ridge.
        ridge = opt.get('ridge', .65 if shape == 'roof' else .48)
        count = min(44,max(8,int(w/.096)))
        end_count = min(25,max(6,int(d/.11)))
        sides = [((-.5,-.5),(.5,-.5),count),((.5,-.5),(.5,.5),end_count),
                 ((.5,.5),(-.5,.5),count),((-.5,.5),(-.5,-.5),end_count)]
        def surf(x,z,t,lift):
            tip = (abs(x)*2)**4 * (abs(z)*2)**3
            return (w*x*(1-(1-ridge)*t),
                    h*(.09+.88*t**1.44+.24*tip*(1-t)**1.7)+lift,
                    d*z*(1-t))
        outline=[]
        for a,b,count_side in sides:
            for j in range(count_side):
                f=j/count_side
                x,z=a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f
                outline.append((x,z))
                for l,r,raise_l,raise_r,factor in [(0,.18,.015,0,.98),(.18,.82,0,0,1.04),(.82,1,0,.015,.89)]:
                    def point(fraction,t,rise):
                        f2=(j+fraction)/count_side
                        return surf(a[0]+(b[0]-a[0])*f2,a[1]+(b[1]-a[1])*f2,t,rise*min(1,h/.45)*(1-.55*t))
                    for t0,t1 in [(0,.27),(.27,.61),(.61,1)]:
                        p=[point(l,t0,raise_l),point(l,t1,raise_l),point(r,t1,raise_r),point(r,t0,raise_r)]
                        s.face(p,tone(c,factor*(1+.015*(j%3))))
        top=[surf(x,z,0,.009) for x,z in outline]
        bottom=[(x,y-min(h*.08,.045),z) for x,y,z in top]
        s.loft([bottom,top],lambda *_: tone(c,.74),False)
        # Close the underside with triangles, so exporters can use backface culling.
        for i,p in enumerate(bottom):
            s.face([(0,h*.10,0),p,bottom[(i+1)%len(bottom)]],tone(c,.7))
    elif shape == 'tiledeck':
        cols,rows=opt['cols'],opt['rows']
        for j in range(rows):
            for i in range(cols):
                x,z=(i+.5-cols/2)*w/cols,(j+.5-rows/2)*d/rows
                rings=[[(x+u*(w/cols-2*gap),y,z+v*(d/rows-2*gap)) for u,v in rect]
                       for y,gap in [(0,.0008),(h*.82,.0008),(h,.0025)]]
                s.loft(rings,lambda *_: c)
    elif shape == 'paving':
        corners = opt['corners']
        (x0,z0),(x1,z1),(x2,z2),(x3,z3) = corners
        nx=max(2,round(((x1-x0)+(x2-x3))/(2*opt['tile'])))
        nz=max(2,round(((z3-z0)+(z2-z1))/(2*opt['tile'])))
        def mapped(u,v):
            a=(1-u)*(1-v); b=u*(1-v); e=u*v; f=(1-u)*v
            return (a*x0+b*x1+e*x2+f*x3,0,a*z0+b*z1+e*z2+f*z3)
        s.slab(corners,-.055,-.016,tone(c,.83))
        for j in range(nz):
            for i in range(-1,nx):
                left=max(0,(i+.5*(j%2))/nx)
                right=min(1,(i+1+.5*(j%2))/nx)
                if right-left < .003:
                    continue
                margin=.004/nx
                a,b=left+margin,right-margin
                e,f=(j+.005)/nz,(j+.995)/nz
                s.face([mapped(a,e),mapped(a,f),mapped(b,f),mapped(b,e)],tone(c,.97+.009*((i*41+j*17+(i+1)*(j+5))%8)))
    elif shape == 'sections':
        rings = opt['rings']
        swatches = [colour(k) for k in opt.get('swatches',[material])]
        def swatch(k,i):
            return swatches[(k*17+i*31+(k+1)*(i+3))%len(swatches)]
        s.loft(rings,swatch)
    else:
        raise ValueError('Unknown outline '+shape)
    return s.panels


def _front_elevation(s, profile, depth, color):
    xys = list(profile)
    area=sum(x*v-u*y for (x,y),(u,v) in zip(xys,xys[1:]+xys[:1]))
    if area<0:
        xys.reverse()
    front=[(x,y,depth/2) for x,y in xys]
    back=[(x,y,-depth/2) for x,y in xys]
    s.face(front,color)
    s.face(back,color,True)
    for i in range(len(xys)):
        j=(i+1)%len(xys)
        s.face([back[i],back[j],front[j],front[i]],color)


def transform(offset, rotation, scale):
    ax,ay,az=np.radians(rotation)
    x=np.array([[1,0,0],[0,cos(ax),-sin(ax)],[0,sin(ax),cos(ax)]])
    y=np.array([[cos(ay),0,sin(ay)],[0,1,0],[-sin(ay),0,cos(ay)]])
    z=np.array([[cos(az),-sin(az),0],[sin(az),cos(az),0],[0,0,1]])
    m=np.eye(4)
    m[:3,:3]=z@y@x@np.diag(scale)
    m[:3,3]=offset
    return m
