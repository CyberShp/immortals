"""Small robed figures give the steps, yards and distant doorways a human scale."""
def make_figures():
    from math import cos, sin, tau, radians
    import random
    import bpy
    from mathutils import Vector
    col = group("点景 · 山中人 | Scale figures")
    linen = mat("衣 · 月白", "#d5d6bc")
    green = mat("衣 · 雨青", "#608985")
    indigo = mat("衣 · 黛蓝", "#364f5d")
    leather = mat("衣 · 束带与履", "#58463a")
    skin = mat("衣 · 肤色", "#c59b7a")
    hair = mat("衣 · 发髻", "#322d29")
    book = mat("衣 · 素册纸", "#d7c298")
    outfits = [
        ("候山门", 1914,2784,0., -15, 1.71,green,indigo),
        ("登阶客", 1796,2248,4., -28, 1.65,linen,green),
        ("枫下听风",2070,1749,8., -35,1.68,green,linen),
        ("枫前执卷",2109,1792,8., 35,1.73,linen,indigo),
        ("桥头引路",2585,1618,8., -70,1.69,indigo,green),
        ("入竹来客",3273,1681,8., 30,1.62,linen,green),
        ("堂前轮值",2270,1088,14.3,110,1.73,green,indigo),
    ]
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    for k,(name,u,v,z,ang,h,coat,inner) in enumerate(outfits):
        gx,gy=xy(u,v)
        ok,hit,_,_,_,_=bpy.context.scene.ray_cast(dg,(gx,gy,z+.30),(0,0,-1),distance=1.1)
        if not ok:
            continue
        z=hit.z+.005
        ang=radians(ang)
        vs=[]; fs=[]; ids=[]
        pal=[coat,inner,linen,leather,skin,hair,book]
        def pt(x,y,a):
            return (gx+h*(x*cos(ang)-y*sin(ang)),gy+h*(x*sin(ang)+y*cos(ang)),z+h*a)
        def strip(rows,ix):
            start=len(vs); n=len(rows[0])
            for ring in rows: vs.extend([pt(*p) for p in ring])
            for j in range(len(rows)-1):
                for i in range(n):
                    a=start+j*n+i; b=start+j*n+(i+1)%n
                    fs.append((a,b,b+n,a+n));ids.append(ix)
            fs.extend([tuple(start+i for i in reversed(range(n))),tuple(start+n*(len(rows)-1)+i for i in range(n))]);ids.extend([ix,ix])
        def body(spec,ix,flute=0):
            n=20 if flute else 12
            rows=[]
            for a,x,y,rx,ry in spec:
                rows.append([(x+rx*cos(tau*i/n)*(1+flute*(-1)**i),y+ry*sin(tau*i/n)*(1+flute*(-1)**i),a) for i in range(n)])
            strip(rows,ix)
        for dx in [-.066,.06]:
            body([(0,dx,-.016,.036,.070),(.042,dx,-.015,.039,.074),(.078,dx,.008,.024,.04)],3)
        body([(.064,.0,.012,.156,.107),(.099,.0,.014,.15,.105),(.315,0,.012,.132,.10),(.555,0,.0,.084,.064),(.626,0,0,.09,.063),(.759,0,.0,.134,.074),(.796,0,0,.074,.060)],0,.033)
        body([(.552,0,0,.092,.069),(.589,0,0,.090,.071)],3)
        # Crossing collar panels lie on the front of the upper garment.
        for poly,ix in [([(-.05,-.051,.80),(-.114,-.04,.749),(.065,-.065,.608),(.091,-.055,.626)],1),
                        ([(.044,-.060,.796),(.077,-.05,.769),(-.056,-.077,.666),(-.07,-.067,.686)],2)]:
            base=len(vs);vs.extend(pt(*p) for p in poly);fs.append(tuple(range(base,base+4)));ids.append(ix)
        # Wide bell sleeves drape toward two folded hands or a small book.
        for sign in [-1,1]:
            body([(.597,sign*.108,-.085,.068,.063),(.619,sign*.13,-.081,.074,.065),(.682,sign*.148,-.03,.062,.051),(.749,sign*.126,0,.060,.053),(.763,sign*.11,0,.045,.04)],0)
            body([(.602,sign*.074,-.123,.030,.026),(.631,sign*.073,-.122,.03,.026),(.651,sign*.086,-.107,.022,.02)],4)
        body([(.787,0,0,.038,.034),(.821,0,-.004,.037,.035),(.837,0,-.012,.048,.05),(.895,0,0,.069,.062),(.928,0,.004,.062,.059)],4)
        body([(.878,0,.016,.071,.058),(.927,0,.004,.068,.065),(.951,0,.010,.052,.049)],5)
        body([(.945,0,.022,.025,.026),(.968,0,.020,.039,.038),(.992,0,.022,.026,.025)],5)
        if k in (2,3,6):
            body([(.612,0,-.114,.062,.03),(.636,0,-.123,.065,.036)],6)
        obj=mesh('山中人 · '+name,vs,fs,pal,col)
        for p,idx in zip(obj.data.polygons,ids):p.material_index=idx
        obj['height_m']=h
make_figures()
