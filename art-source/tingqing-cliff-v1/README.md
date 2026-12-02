# 听磬崖·问衡山庭 v1.0

审阅游戏画面先看[入竹桥头 2.5D 游戏视角](blender/game-view/README.md)。从斜上方可看到行人在同一块石坪左转上阶通往问衡堂，或直行过桥进入修竹院。

《模拟仙府》宗门场景的 Blender 建模基线及设计说明见 [DESIGN.md](DESIGN.md)。原始素材已逐项展开，可用 SHA256SUMS 校验。

[山门礼器设计与动线优先工作流](design/gate-chime-crane/README.md) 收录后续布景的固定机位全景、负磬玄鹤与编磬的玩家近景，以及标有路缘净距的摆位图。

[问衡堂南檐 R2 整景与复验](blender/r2/README.md) 收录已装入宗门的南檐五开间、东西翼角，以及从同一桥头左转入问衡堂、直行进修竹院的复验结果。

[问衡堂南檐构件试拼](design/wenheng-eave-bay/README.md) 收录整殿拆解图、23 种白模构件图和一跨可编辑的 Blender 拼装样段。

## 已交付的 Blender 三维灰盒 R1

从 [Blender 工程交接说明](blender/START-HERE.md) 接手。用 Blender 4.3.2 打开 [可行走场景](blender/tingqing-cliff-walkable.blend)。按组件编辑或重建场景时，生成脚本在 [blender/model/](blender/model/)，主入口是 [build.py](blender/model/build.py)。

本轮已验证从玉磬山门经丹枫前庭走到入竹桥西端，在同一块水平石坪左转登阶进入问衡堂南门，或直行过桥进入修竹院。两条路线共检查 1,860 个位置。可查看[三维步行总图](blender/previews/route-plate.jpg)、[行人视角实录](blender/previews/fork-walk.mp4)和[验收数据](blender/validation/walk-check.json)。

## v1.0 设计基线与全场目标

1. 将 maps/route-plan.png 用作编号索引，用 navigation/world.json 对齐平面几何。世界平面为 4096 × 3072，图上北、下南。建议 Blender +X 向东、+Y 向北、+Z 向上。选定统一比例后翻转图像 Y 轴。室内可用问衡堂 17.50 × 9.80 米校尺；室外比例与各层标高需在灰盒中确定。
2. 先搭玉磬山门、丹枫前庭、问衡堂台地和北崖四个高度层次。以 art/aerial-original.png 核对轮廓、高差和视线，再用 art/concept.png 核对材质与光照。
3. 先走关键路线。入竹桥西端的同一块水平石坪，向西回枫庭，向东过桥入修竹院，向北上弯阶到问衡堂南门。石阶入口两侧收栏。竹海木阶另有独立开口。西向石拱桥落在濯尘潭临水台并衔接岸廊。
4. 用 maps/walk.html 对照走位，在 Blender 灰盒里实际检查全部 22 处地标、三院 15 个房门、问衡堂双门和两座桥。先确认桥面、门槛、栏杆与角色碰撞，再细化建筑。宗门日常 20 人、满员 50 人，固定床位、餐席与议事厅 9 席均有平面图。

二维设计覆盖全宗；三维 R1 的建模与验证范围见上方交接说明。
