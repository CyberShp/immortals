"""Editable eaves assembly with common mesh datablocks in three study scenes."""
import bpy,bmesh,math,sys,json,collections
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
from collections import OrderedDict,defaultdict
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'out'
REND=ROOT/'render'
OUT.mkdir(parents=True, exist_ok=True)
REND.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
home=bpy.context.scene
home.name="01 · 拼装"
types=OrderedDict()
placements=[]
family_names=["石作柱础","廊柱","梁枋","柱头斗拱","檩木","椽与望板","屋面瓦件","南门门框"]
neutral=['#c4c2b8','#d7d2c7','#c9c7bb','#d6cec0','#cbccc4','#d3d3ca','#d7d8d0','#cbc7be']
def linear(s):
    ar=[int(s[k:k+2],16)/255 for k in (1,3,5)]
    return tuple((c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4) for c in ar)
def material(name,s):
    m=bpy.data.materials.new(name);m.use_nodes=True
    c=(*linear(s),1);m.diffuse_color=c
    bs=m.node_tree.nodes['Principled BSDF'];bs.inputs['Base Color'].default_value=c;bs.inputs['Roughness'].default_value=.82
    return m
materials=[material('白模 · '+name,c) for name,c in zip(family_names,neutral)]
def register(id,cn_name,group_index,verts,faces):
    assert id not in types,(id,'duplicate')
    data=bpy.data.meshes.new(cn_name+' | '+id);data.from_pydata([tuple(p) for p in verts],[],[tuple(f) for f in faces]);data.validate();data.update()
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free()
    data.materials.append(materials[group_index]);data['module_id']=id
    types[id]=(cn_name,group_index,data)
def place(id,location,rot=(0.,0.,0.)):
    assert id in types,id
    placements.append((id,tuple(location),tuple(rot)))
for name in ['timber','roof','portal']:
    path=ROOT/(name+'.py');ns={'register':register,'place':place,'__file__':str(path),'__name__':'bay_component_source'};exec(compile(path.read_text(),str(path),'exec'),ns)

EXP_OFF={0:(0,0,0),1:(0,0,.27),2:(0,0,1.00),3:(0,0,1.94),4:(0,0,2.64),5:(0,0,3.14),6:(0,0,3.88),7:(0,-2.60,0)}
count=collections.Counter(i for i,_,_ in placements)
families={k:[] for k in range(8)}
for i,(n,f,m) in types.items(): families[f].append(i)
order=[i for f in (0,1,2,3,7,4,5,6) for i in families[f]]
index={id:k+1 for k,id in enumerate(order)}
def new_world(name):
    w=bpy.data.worlds.new(name);w.use_nodes=True
    bg=w.node_tree.nodes['Background'];bg.inputs['Color'].default_value=(.83,.86,.89,1);bg.inputs['Strength'].default_value=.53
    return w
world=new_world('工作室 · 漫射顶光')
def init(s):
    s.unit_settings.system='METRIC';s.unit_settings.length_unit='METERS';s.world=world
    s.render.engine='CYCLES';s.cycles.samples=28;s.cycles.use_denoising=False;s.cycles.max_bounces=3;s.cycles.diffuse_bounces=2;s.cycles.glossy_bounces=1
    s.render.film_transparent=True;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA'
    s.render.resolution_percentage=100
    s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
    for name,pos,pow,siz in [('大窗',(-6,-8,13),1600,7.),('高侧光',(5,4,10),1100,5.)]:
        d=bpy.data.lights.new(name,'AREA'); d.energy=pow;d.shape='DISK';d.size=siz
        ob=bpy.data.objects.new(name,d);s.collection.objects.link(ob);ob.location=pos
        ob.rotation_euler=(Vector((0,0,2))-Vector(pos)).to_track_quat('-Z','Y').to_euler();ob.hide_viewport=True
def camera(s):
    data=bpy.data.cameras.new(s.name);data.type='ORTHO';data.clip_end=500;data.display_size=.2
    o=bpy.data.objects.new('镜头 · '+s.name,data);s.collection.objects.link(o);s.camera=o
    return o
def fit(s,objs,direction,rx,ry,margin=1.12):
    from itertools import product
    bpy.context.window.scene=s;bpy.context.view_layer.update()
    d=Vector(direction).normalized();q=(-d).to_track_quat('-Z','Y');vx=q@Vector((1,0,0));vy=q@Vector((0,1,0))
    pts=[ob.matrix_basis@Vector(c) for ob in objs for c in ob.bound_box]
    lo=[min(v.dot(ax) for v in pts) for ax in (vx,vy,d)];hi=[max(v.dot(ax) for v in pts) for ax in (vx,vy,d)]
    centre=sum((ax*((a+b)*.5) for ax,a,b in zip((vx,vy,d),lo,hi)),Vector()); cam=s.camera
    cam.rotation_euler=q.to_euler();cam.location=centre+d*45
    # AUTO uses horizontal fit for landscape and vertical for portrait.
    ar=rx/ry
    cam.data.ortho_scale=max((hi[0]-lo[0])*max(1,1/ar),(hi[1]-lo[1])*max(1,ar))*margin
    s.render.resolution_x=rx;s.render.resolution_y=ry;bpy.context.view_layer.update()
    return centre
scenes=[home,bpy.data.scenes.new("02 · 分层拆解"),bpy.data.scenes.new("03 · 构件库")]
sets=[]
for si,s in enumerate(scenes):
    init(s); cols=[]
    for k,n in enumerate(family_names):
        col=bpy.data.collections.new(s.name[:2]+' · '+n);s.collection.children.link(col);cols.append(col)
    obs=[];occ=defaultdict(int)
    for k,(id,loc,rot) in enumerate(placements if si!=2 else [(i,(0,0,0),(0,0,0)) for i in order]):
        n,f,m=types[id];occ[id]+=1;ob=bpy.data.objects.new(f'{index[id]:02d} · {n} · {occ[id]:02d}',m);cols[f].objects.link(ob)
        ob['part_id']=id;ob['family']=f;ob['instance_key']=f'{id}/{occ[id]:03d}';ob['base_loc']=loc
        ob.rotation_euler=rot;ob.location=loc
        if si==1:
            ob.location+=Vector(EXP_OFF[f])
        if si==2:
            ob['assembly_uses']=count[id]
            vs=[v.co for v in m.vertices];center=Vector([(min(v[i] for v in vs)+max(v[i] for v in vs))*.5 for i in range(3)])
            ob.location=Vector(((k%5-2)*5.3,(k//5)*3.15,0))-Vector((center.x,center.y,min(v.z for v in vs)))
            ob.asset_mark()
            ob.asset_data.description=f'问衡堂南檐 · {n} · 在本样段使用 {count[id]} 次'
        obs.append(ob)
    camera(s);fit(s,obs,(6.8,-12.5,5.6) if si!=2 else (5,-13,16),1200,1450 if si!=2 else 850,1.10)
    sets.append(obs)
for s in scenes:
    s['来源']='听磬崖·问衡山庭 R1 南正面明间的可复用构件设计样段'
    s['column_centres_m']=3.38
guide=bpy.data.texts.new('读我 · 拼装与复用')
guide.write('问衡堂南檐 · 明间单跨构件样段\n\n窗口右上「场景」可切换拼装、分层拆解、构件库。每类部件只有一份基础网格。在编辑模式修改一件，另外两景和所有同型件都会同步；对象模式仍可单独移动、更换。一件零件的属性记录其类型、类别、实例标识和原始安装位置。构件库中的对象已标为 Blender 资产。\n\n南正面六根柱的 X 轴来自 R1 平面：0.38、3.14、7.06、10.44、14.36、17.12 米。样段选 7.06 到 10.44 米之间的明间，两柱中心距 3.38 米、柱头高 4.10 米、明间净门宽 2.40 米。本模型按这些尺寸重新设计了独立零件与接口；为便于观察，截取南檐局部，左右各保留少量邻跨屋面。它是游戏建筑的造型样段。\n')
bpy.context.window.scene=home;bpy.context.view_layer.update()
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        s=area.spaces.active;s.shading.type='SOLID';s.shading.color_type='MATERIAL';s.shading.show_shadows=True;s.shading.show_cavity=True;s.shading.cavity_type='WORLD';s.overlay.show_overlays=False
        s.region_3d.view_rotation=home.camera.rotation_euler.to_quaternion();s.region_3d.view_distance=11.2;s.region_3d.view_location=(0,0,2.9);s.region_3d.view_perspective='ORTHO'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'wenheng-eave-bay.blend'),compress=True)
inventory=[]
for id in order:
    n,f,m=types[id];vs=[v.co for v in m.vertices]
    inventory.append(dict(id=id,name=n,number=index[id],family=f,count=count[id],dimensions=[round(max(v[k] for v in vs)-min(v[k] for v in vs),3) for k in range(3)]))
(REND/'inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=1))
print('DONE',len(inventory),len(placements),flush=True)
