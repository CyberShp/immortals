"""Ground, hanging crags and trees beneath the measured V4 architectural layout."""
import json
import math
import random
from pathlib import Path

LAYOUT=Path(__file__).resolve().parents[2]/'src/render/world-v4-layout-v15.json'


def design(s):
    layout=json.loads(LAYOUT.read_text())
    rng=random.Random(87321)
    def at(key,x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1):
        return ('land-'+key,x,y,z,rx,ry,rz,sx,sy,sz)
    def part(key,name,shape,size,mat,**options):
        return s.part('land-'+key,name,shape,size,mat,**options)
    def group(key,name,children):
        return s.group('land-'+key,name,children)

    part('trunk','古松 · 赭褐鳞干','lathe',(.22,1,.22),'#695448',
         profile=[(.5,0),(.39,.24),(.36,.39),(.29,.65),(.17,1)],segments=9)
    part('twig','古松 · 横斜侧枝','lathe',(.105,.52,.105),'#67584c',
         profile=[(.49,0),(.43,.18),(.12,1)],segments=7)
    for j,c in enumerate(['#355d54','#466e5c','#537862','#65836a']):
        n=12
        points=[(math.cos(i*2*math.pi/n)*rng.uniform(.43,.55),
                 math.sin(i*2*math.pi/n)*rng.uniform(.44,.56)) for i in range(n)]
        rings=[[(x*wid,yy+rng.uniform(-.015,.015),z*wid) for x,z in points]
               for wid,yy in [(.37,0),(.92,.065),(1,.14),(.79,.21),(.21,.28)]]
        part('needles'+str(j),'古松 · 层云松针 '+str(j+1),'sections',(1,.28,1),c,
             rings=rings,swatches=[c,c,['#41645b','#517463','#5d806b','#729078'][j]])
    for j in range(3):
        crown=[at('trunk',0,0,0,5+j*3,0,-8+j*2,1,1.22,1),
               at('trunk',.12,1.14,.10,-17,0,13,.68,.63,.68)]
        for k in range(10):
            a=k*2.4+j*.83
            y=.65+.099*k
            reach=(1-k/13)*.68
            dx,dz=math.cos(a)*reach,math.sin(a)*reach
            crown.append(at('twig',.11,y,.05,43*math.sin(a),0,-47*math.cos(a),1,1.35,1))
            crown.append(at('needles'+str((k+j)%4),.09+dx,y+.19,dz,0,math.degrees(a),0,1.17-k*.041,1,1-k*.037))
        group('pine'+str(j),'迎风古松 · '+['斜出','疏影','平顶'][j],crown)
    rock_colors=['#727f83','#899393','#606f78','#89968e','#707f80','#566974','#9ca39c']
    for k in range(4):
        n=8+k
        rim=[(math.cos(i*2*math.pi/n)*rng.uniform(.38,.57),
              math.sin(i*2*math.pi/n)*rng.uniform(.38,.57)) for i in range(n)]
        rings=[[(x*wid+offset,y+rng.uniform(-.04,.04)*wid,z*wid) for x,z in rim]
               for wid,y,offset in [(.65,0,0),(.97,.16,.02),(1,.45,0),(.77,.72,.06),(.40,1,.08)]]
        part('stone'+str(k),'山石 · '+['青岚','斧劈','苔痕','碎玉'][k],'sections',(1,1,1),rock_colors[k],
             rings=rings,swatches=rock_colors[k:k+3])
    part('turf','香草苔甸','ellipsoid',(.6,.09,.5),'#829076',segments=10,rings=3)
    part('gold-line','御道 · 铜嵌线','box',(.025,.009,1),'#b9a879')
    part('runner','御道 · 苍青石芯','box',(1.42,.026,1),'#708892')
    part('ring','御道 · 云纹璧环','ring',(.54,.012,.64),'#c3b899',segments=24,inner=.92)
    part('lozenge','御道 · 回纹菱花','prism',(.16,.014,.36),'#c4b99c',
         points=[(0,-.5),(.5,0),(0,.5),(-.5,0)])

    corners=layout['platform']['corners_uv']
    sites={'main':('主台',[corners[k] for k in ['T','R','B','L']],4.1),
           'east':('东台',None,3.30),'south':('南台',None,3.35)}
    for site,(label,quad,deep) in sites.items():
        if quad is None:
            x0,x1,z0,z1=layout[site+'_platform']['top_uv']
            quad=[(x0,z0),(x1,z0),(x1,z1),(x0,z1)]
        cx=sum(p[0] for p in quad)/4
        cz=sum(p[1] for p in quad)/4
        corners=[(x-cx,z-cz) for x,z in quad]
        perimeter=[]
        for (ax,az),(bx,bz) in zip(corners,corners[1:]+corners[:1]):
            count=max(4,round(math.hypot(ax-bx,az-bz)/.58))
            for i in range(count):
                t=i/count
                perimeter.append((ax+t*(bx-ax),az+t*(bz-az)))
        erosion=[rng.random() for _ in perimeter]
        strata=[]
        for k,(y,rad,rough) in enumerate([(-deep,.38,.36),(-deep*.78,.6,.35),(-deep*.57,.74,.31),
                                         (-deep*.41,.87,.18),(-deep*.21,.96,.10),(-.22,.98,.036),
                                         (-.13,1,.011),(-.045,1,0)]):
            layer=[]
            for i,(x,z) in enumerate(perimeter):
                r=rad+rough*(erosion[i]-.47)
                delta=0 if k==7 else -.38*(1-k/7)*erosion[i]+rng.uniform(-1,1)*.12*(1-k/7)
                layer.append((x*r,y+delta,z*r))
            strata.append(layer)
        part(site+'-cliff',label+' · 悬崖岩层','sections',(1,deep,1),'#78878b',
             rings=strata,swatches=rock_colors)
        part(site+'-paving',label+' · 错缝方砖铺地','paving',(1,1,1),'#bab8a8',corners=corners,tile=.62 if site=='main' else .53)
        island=[at(site+'-cliff'),at(site+'-paving')]
        # Eroded hanging fins and patches of alpine moss soften the rim silhouette.
        for j,(x,z) in enumerate(perimeter):
            if j%2:
                continue
            sy=rng.uniform(.48,1.65)
            island.append(at('stone'+str(j%3),x*.93,-sy-.31,z*.93,-6,rng.randrange(360),6,.82,sy,1.02))
            if j%6==0:
                island.append(at('turf',x*.988,-.15,z*.988,0,rng.randrange(360),0,1.5,1,1.3))
        group(site+'-ground',label+' · 山岩与台面',island)
        s.place('land-'+site+'-ground',cx,cz,terrain=True,depth=-900+{'main':0,'east':3,'south':4}[site])
    (u0,v0),(u1,v1)=layout['imperial_road']['centerline']
    yaw=math.degrees(math.atan2(u1-u0,v1-v0))
    length=math.hypot(u1-u0,v1-v0)
    runner=[at('runner',0,.012,0,0,0,0,1,1,length)]
    for j in [-1,1]:
        for x in [.52,.66]:
            runner.append(at('gold-line',j*x,.037,0,0,0,0,1,1,length))
    for i in range(9):
        z=(i-4)*length/9
        runner+= [at('ring',0,.039,z),at('lozenge',0,.04,z)]
        for side in [-1,1]:
            runner.append(at('lozenge',side*.32,.04,z+.12,0,side*30,0,.56,.8,.67))
    group('inlay','御道 · 连璧铜纹石道',runner)
    s.place('land-inlay',(u1+u0)/2,(v1+v0)/2,yaw=yaw,terrain=True,depth=-705)
    def tree(u,v,scale,j):
        grove=[at('pine'+str(j%3),0,0,0,0,j*49,0,scale,scale,scale),
               at('stone'+str(j%4),.14,-.01,.075,0,j*31,0,.50,.24,.44),
               at('turf',-.08,0,.10,0,0,0,1.15,1,1)]
        key='grove-'+str(j)
        group(key,'松石小景 '+str(j+1),grove)
        s.place('land-'+key,u,v)
    for i,t in enumerate(layout['tree_blockers']):
        tree(*t['root_uv'],[1.17,.94,.84,.80,.91][i],i)
    for i,(u,v,scale) in enumerate([(22.65,-5.4,.82),(22.28,7.75,.72),(25.4,-8.8,.8),(31.27,-8.52,.53),
                                    (43.06,-6.71,.94),(31.7,8.45,.79),(47.14,-8.47,1.12),(53.37,-8.47,.81),
                                    (52.85,-2.45,.75),(26.68,16.66,.77),(30.92,16.71,.73)]):
        tree(u,v,scale,5+i)
