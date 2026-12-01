"""Two ordinary perspective workspaces, each placed at a verified pedestrian start."""
def set_walk_views():
    import bpy
    from mathutils import Vector
    for template, title, uv, floor, heading in [
        ('Modeling','步行 · 玉磬山门',(1950,2923),.03,(0,1,.04)),
        ('Sculpting','步行 · 东桥头',(2583,1585),8.045,(1,-.065,.032)),
    ]:
        work=bpy.data.workspaces.get(template)
        if work is None:
            continue
        work.name=title
        work.object_mode='OBJECT'
        direction=Vector(heading).normalized()
        eye=Vector((*xy(*uv),floor+1.62))
        for screen in work.screens:
            for area in screen.areas:
                if area.type!='VIEW_3D':
                    continue
                sp=area.spaces.active
                sp.region_3d.view_rotation=direction.to_track_quat('-Z','Y')
                sp.region_3d.view_distance=4
                sp.region_3d.view_location=eye+4*direction
                sp.region_3d.view_perspective='PERSP'
                sp.lens=25
                sp.clip_start=.035
                sp.clip_end=700
                sp.show_region_ui=False
                sp.show_region_toolbar=False
                sp.shading.light='STUDIO'
                sp.shading.studio_light='paint.sl'
                sp.shading.color_type='MATERIAL'
                sp.shading.background_type='WORLD'
                sp.shading.show_shadows=True
                sp.shading.show_cavity=True
                sp.shading.cavity_type='WORLD'
                sp.overlay.show_overlays=False
    guide=bpy.data.texts.get("从这里开始 · 场景与走法.txt")
    if guide:
        guide.write("\n自由步行起点\n在窗口顶端点选「步行 · 玉磬山门」或「步行 · 东桥头」。两个视口都已对齐地面和行人眼高。将鼠标移入三维视图，按 F3 搜索 Walk Navigation（行走导航），用 WASD 和鼠标前进、转向。需要贴地时开启重力。\n")
set_walk_views()
