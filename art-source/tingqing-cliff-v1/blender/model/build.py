"""Run Blender in background: blender -b -P build.py -- --out /path/to/output."""
import argparse
import json
import sys
import time
from pathlib import Path
import bpy
from mathutils import Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
parser=argparse.ArgumentParser()
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--world',type=Path)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
OUT=args.out.resolve(); OUT.mkdir(exist_ok=True,parents=True)
WORLD_PATH=args.world or next(p for p in (HERE.parent/"navigation/world.json",HERE.parent.parent/"navigation/world.json",HERE.parent/"inputs/navigation/world.json") if p.exists())
WORLD=json.loads(WORLD_PATH.read_text(encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name="听磬崖 · 问衡山庭"
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1.
scene['source']='CyberShp/immortals · art-source/tingqing-cliff-v1 · v1.0'
scene['source_xy']='X=(u−2048)×0.05 m; Y=(1536−v)×0.05 m; north=+Y'
scene['terrace_levels_m']='玉磬山门 0 · 歇脚坪 4 · 丹枫前庭/修竹院 8 · 问衡堂 15 · 北崖 24'

for module in ['common','terrain','routes','architecture','botany','shrine_details','figures','stone_finish','cameras']:
    started=time.monotonic()
    path=HERE/(module+'.py')
    print('BUILD',module,flush=True)
    exec(compile(path.read_text(encoding='utf-8'),str(path),'exec'),globals())
    print('BUILT',module,round(time.monotonic()-started,2),flush=True)

sun_col=group("天光 · 清晨 | Lighting")
ld=bpy.data.lights.new("斜照 · 晨曦",'SUN');ld.energy=3.15;ld.angle=math.radians(9)
ld.color=(1.,.87,.715)
lo=bpy.data.objects.new(ld.name,ld);sun_col.objects.link(lo);lo.location=(-55,-65,80)
lo.rotation_euler=Vector((.63,.54,-.84)).to_track_quat('-Z','Y').to_euler()
# Warm window bounce supplements the light entering the council's two real doorways.
def light_wash(name, position, target, watts, size, colour):
    data=bpy.data.lights.new(name,'AREA')
    data.energy=watts;data.shape='DISK';data.size=size;data.color=colour
    obj=bpy.data.objects.new(name,data);sun_col.objects.link(obj);obj.location=position
    obj.rotation_euler=(Vector(target)-Vector(position)).to_track_quat('-Z','Y').to_euler()
light_wash('问衡堂 · 南窗漫射',(9.2,25.8,18.05),(9.4,31.8,15.9),650,4.,(1.,.83,.64))
light_wash('问衡堂 · 东窗回光',(15.8,30.2,17.15),(8.,30.4,16.1),390,3.3,(.74,.85,1.))
light_wash('问衡堂 · 灯火反照',(7.1,33.1,18.0),(10.6,30.2,15.5),230,2.2,(1.,.62,.33))
world=bpy.data.worlds.new('山岚 · 晨空');scene.world=world
world.use_nodes=True
nt=world.node_tree
bg=nt.nodes.get('Background');out=nt.nodes.get('World Output')
bg.inputs['Color'].default_value=(.67,.78,.92,1);bg.inputs['Strength'].default_value=.66
sky=nt.nodes.new('ShaderNodeBackground');sky.inputs['Strength'].default_value=1.0
coord=nt.nodes.new('ShaderNodeTexCoord');sep=nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(coord.outputs['Normal'],sep.inputs[0])
absolute=nt.nodes.new('ShaderNodeMath');absolute.operation='ABSOLUTE';nt.links.new(sep.outputs['Z'],absolute.inputs[0])
sky_col=nt.nodes.new('ShaderNodeValToRGB')
for el,loc,col in [(sky_col.color_ramp.elements[0],0.,(.99,.84,.66,1)),(sky_col.color_ramp.elements[1],.58,(.30,.54,.68,1))]:
    el.position=loc;el.color=col
el=sky_col.color_ramp.elements.new(.19);el.color=(.71,.79,.80,1)
nt.links.new(absolute.outputs[0],sky_col.inputs[0]);nt.links.new(sky_col.outputs[0],sky.inputs[0])
lp=nt.nodes.new('ShaderNodeLightPath');mix=nt.nodes.new('ShaderNodeMixShader')
nt.links.new(lp.outputs['Is Camera Ray'],mix.inputs[0]);nt.links.new(bg.outputs[0],mix.inputs[1]);nt.links.new(sky.outputs[0],mix.inputs[2])
nt.links.new(mix.outputs[0],out.inputs[0])

scene.render.engine='CYCLES'
scene.cycles.samples=24
scene.cycles.use_denoising=False
scene.cycles.max_bounces=4
scene.cycles.diffuse_bounces=2
scene.cycles.glossy_bounces=2
scene.cycles.transparent_max_bounces=3
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.resolution_percentage=100
scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.30

# Saving the scene from an oblique, material-coloured viewport makes it readily inspectable.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            s=area.spaces.active
            s.region_3d.view_distance=145
            s.region_3d.view_location=(17,-1,8)
            s.region_3d.view_rotation=hero.rotation_euler.to_quaternion()
            s.region_3d.view_perspective='PERSP'
            s.shading.type='SOLID';s.shading.color_type='MATERIAL'
            s.shading.light='STUDIO';s.shading.show_shadows=True
            s.shading.show_cavity=True;s.shading.cavity_type='WORLD';s.shading.cavity_ridge_factor=1.05;s.shading.cavity_valley_factor=.9
            s.clip_end=1000;s.overlay.show_overlays=False
bpy.context.preferences.inputs.navigation_mode='WALK'
bpy.context.preferences.inputs.walk_navigation.use_gravity=True
bpy.context.preferences.filepaths.save_version=0
scene.camera=hero
write_projections(OUT/'projections.json')
scene.render.resolution_x=1600;scene.render.resolution_y=1000
txt=bpy.data.texts.new("从这里开始 · 场景与走法.txt")
txt.write("""听磬崖 · 问衡山庭    第一轮三维搭建
场景使用米制，+Y 为北。模型、材质和镜头都在此文件内。
山门 0 m / 歇脚坪 4 m / 丹枫前庭、东桥、修竹院 8 m / 问衡堂 15 m / 北崖静室 24 m。
桥头的八瓣纹样嵌在三路共用的水平石坪上。看向东方，左转上弯阶抵问衡堂，直行过桥入修竹院。

播放路线
按小键盘 0 或从「视图 → 摄像机 → 活动摄像机」进入镜头，空格播放。
时间线标记 A 从山门经枫庭左转入堂；B 从同一石坪直行入竹院。
要快速回看，从时间线相应标记处开始。主镜头之外保留独立的俯视、近景及步行相机。
想自己走，从贴近地面的视图用 F3 搜索 Walk Navigation / 行走导航，WASD 移动，Tab 切换重力，Esc 或左键结束。

本轮覆盖山门、登云阶、丹枫前庭、桥头分岔、问衡堂与修竹院。远山和外围崖地用于判断山势，其他宗门区域待后续接建。
""")
path=HERE/'walk_workspaces.py'
exec(compile(path.read_text(encoding='utf-8'),str(path),'exec'),globals())
stats={'objects':len(scene.objects),'meshes':sum(o.type=='MESH' for o in scene.objects),
       'vertices':sum(len(o.data.vertices) for o in scene.objects if o.type=='MESH'),
       'faces':sum(len(o.data.polygons) for o in scene.objects if o.type=='MESH'),
       'materials':len(bpy.data.materials),'collections':len(bpy.data.collections),
       'left_frame':int(scene['frame_fork_left']),'straight_frame':int(scene['frame_fork_straight']),
       'camera_final_frame':scene.frame_end}
(OUT/'stats.json').write_text(json.dumps(stats,indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'tingqing-cliff-walkable.blend'),compress=True)
print('SCENE_READY',stats,flush=True)
