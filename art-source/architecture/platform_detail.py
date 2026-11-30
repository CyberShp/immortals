"""Jointed stone terrace, matched to the existing concept-aligned footprint.

The golden inlay, six lantern feet and two access openings remain untouched.
The blocks replace only the old coping; shallow stone courses cover the drum.
"""
from math import sin, cos, radians, degrees, atan2, hypot

CENTER = (40.917, 4.815)
STATIONS = [(39.3408,2.8047),(42.1379,3.1315),(42.5781,6.3941),
            (42.1279,6.7948),(39.9590,6.4509),(38.6683,4.6672)]


def radius(a):
    t = radians(a)
    return 2.19990-.03170*cos(t)-.13547*sin(t)-.02753*cos(2*t)+.23612*sin(2*t)


def recess(a):
    angles = [degrees(atan2(v-CENTER[1],u-CENTER[0]))%360 for u,v in STATIONS]
    return max((.205*cos(radians(18*abs((a-angle+180)%360-180)))**2
                for angle in angles if abs((a-angle+180)%360-180)<5), default=0)


def design(s):
    parts=[]
    def part(key,label,rings,color):
        name='platform-detail-'+key
        s.part(name,label,'sections',(5,.4,5),color,rings=rings)
        parts.append((name,0,0,0))
    # Each slab has a fine, real joint and bevel. Two staggered radial courses
    # prevent the broad annulus reading as a single flat concrete plate.
    colors=['#9aa5a2','#a2aaa3','#969f99','#abb0a6','#99a39c','#b0b5aa']
    for course in range(2):
        count=40 if course else 32
        for i in range(count):
            start=(i+(0.5 if course else 0))*360/count+.11
            end=(i+1+(0.5 if course else 0))*360/count-.11
            rings=[]
            for k,a in enumerate([start,start+.10,(start+end)/2,end-.10,end]):
                outside=radius(a)+.085-recess(a)
                split=1.421+(outside-1.421)*.49
                inner=split+.004 if course else 1.421
                outer=outside if course else split-.004
                y=.327+(.004 if i%5==0 else 0)
                edge=.004 if k in (0,4) else 0
                t=radians(a)
                # Slightly chamfered upper radial edges catch light without
                # making the joins look like thick painted black spokes.
                section=[(inner,.306),(inner,y-.007-edge),(inner+.007,y-edge),
                         (outer-.007,y-edge),(outer,y-.007-edge),(outer,.306)]
                rings.append([(r*cos(t),h,r*sin(t)) for r,h in section])
            part('slab-%d-%02d'%(course,i),'修炼台·错缝青石压顶',rings,colors[(i*7+course*3)%len(colors)])
    # Shallow side courses follow the original irregular surveyed perimeter.
    # Their staggered joints establish thickness below the lit walking surface.
    for layer,(y0,y1,ext) in enumerate([(0,.091,.140),(.097,.222,.079),(.228,.302,.096)]):
        for i in range(40):
            start=(i+(layer%2)*.5)*9+.12;end=start+8.76
            rings=[]
            for a in [start,(start+end)/2,end]:
                t=radians(a);r=radius(a)-recess(a)+ext
                rings.append([(q*cos(t),h,q*sin(t)) for q,h in
                              [(r-.014,y0),(r,y0+.004),(r,y1-.004),(r-.014,y1)]])
            color=['#718386','#7d8b88','#82928d','#748480'][(i+layer)%4]
            part('course-%d-%02d'%(layer,i),'修炼台·错缝束腰石砌',rings,color)
    # Short, irregular damp patches only along the foot of the drum.
    for i,a in enumerate([14,27,43,116,132,157,191,208,304,327]):
        rings=[]
        for k,tick in enumerate([a,a+1.4,a+3.7,a+5.1]):
            t=radians(tick);r=radius(tick)-recess(tick)+.144
            top=[.015,.043,.029,.009][k]
            rings.append([(q*cos(t),h,q*sin(t)) for q,h in
                          [(r-.002,.003),(r+.002,.003),(r+.002,top),(r-.002,top)]])
        part('moss-%02d'%i,'修炼台·石脚薄苔',rings,['#728068','#657763','#7b876b'][i%3])
    key='platform-detail-stonework'
    s.group(key,'修炼台·分块青石环与分层台基',parts)
    s.place(key,*CENTER,terrain=True,depth=-31)
