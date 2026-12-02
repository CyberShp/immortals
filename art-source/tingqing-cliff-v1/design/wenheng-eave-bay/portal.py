"""A bay-width removable doorframe. X=0 is the clear centre of the hall's south entrance."""
import math

def profiled_stile():
    # The interior face is straight. The stepped rebate is on the rear outside edge.
    section=[(-.080,-.112),(-.070,-.124),(.064,-.124),(.080,-.109),(.080,.125),(.033,.125),(.033,.099),(-.080,.099)]
    verts=[(x,y,z) for z in (0.,3.15) for x,y in section]
    n=len(section)
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return verts,faces

def crossbar():
    # A projecting upper bead and two small bevels catch the grazing light.
    yz=[(-.16,.015),(-.149,0),(.14,0),(.15,.010),(.15,.235),(.174,.255),(.174,.284),(-.174,.284),(-.174,.258),(-.148,.238),(-.148,.068),(-.16,.062)]
    n=len(yz);verts=[(x,y,z) for x in (-1.445,1.445) for y,z in yz]
    faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return verts,faces

def pin():
    # Octagonal head and projecting shank, the local Y axis runs through the lintel.
    vs=[];faces=[];N=8
    for y,r in [(.10,.041),(-.018,.041),(-.034,.070),(-.064,.073),(-.087,.062),(-.092,.049),(-.084,.043),(-.084,.016),(-.096,.012)]:
        for i in range(N):
            a=2*math.pi*i/N+math.pi/8
            vs.append((math.cos(a)*r,y,math.sin(a)*r))
    for j in range(len(vs)//N-1):
        for i in range(N):
            a=j*N+i;b=j*N+(i+1)%N;faces.append((a,b,b+N,a+N))
    faces.extend([tuple(reversed(range(N))),tuple(range(len(vs)-N,len(vs)))])
    return vs,faces

register("door_jamb","南门抱框",7,*profiled_stile())
register("door_header","南门横披枋",7,*crossbar())
register("door_pin","八棱门簪",7,*pin())
place("door_jamb",(-1.28,.11,0.))
place("door_jamb",(1.28,.11,0.),(0,0,math.pi))
place("door_header",(0,.11,3.15))
for x in (-.98,-.64,.64,.98):
    place("door_pin",(x,-.052,3.30))
