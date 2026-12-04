# 听磬崖人物设计交接

六组共十二位修士，每组一男一女，每人各有练气、筑基、金丹、元婴四套衣装。当前可在听磬崖实景中对照的样板是**雪后剑坪女剑修的练气和金丹两套**。两套都已在 Tripo 建模，在 Blender 共用同一张脸，并录制了游戏行走对比。其余 46 个造型现阶段交付的是设计图。

## 先看这三份

| 要确认的事                         | 打开文件                                                                                                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 十二张脸能否一眼分开               | [十二人近脸对照](concepts/十二人近脸对照.jpg)                                                                                                                                 |
| 同一个人跨境界如何换装             | [六组四境衣装总览](concepts/六组四境衣装.jpg)                                                                                                                                 |
| 练气是否显头大，人物是否融入听磬崖 | [游戏内并排录像](snow-sword/scene/final/compare-walk.mp4) · [循环预览](snow-sword/delivery/walk-preview.webp) · [同标尺全身](snow-sword/portrait-check/雪后剑坪-正面全身.png) |

## 找到要做的角色

近脸表上排为女修，下排为男修。按表中的列顺序，双人原图在以下六个文件夹中。每组内的 `01-练气.png`、`02-筑基.png`、`03-金丹.png`、`04-元婴.png` 均为这一轮采用的版本。原画构图、人物位置和宽高比会随场景变化，拆单人时要按脸和衣装定位。

1. [雪后剑坪](concepts/雪后剑坪/)
2. [竹下听雨](concepts/竹下听雨/)
3. [霜渡归舟](concepts/霜渡归舟/)
4. [月下问琴](concepts/月下问琴/)
5. [云海晨钟](concepts/云海晨钟/)
6. [梅影照水](concepts/梅影照水/)

这十二位的脸和体态应当各自可辨。每个人跨境界沿用自己的脸，用肩线、衣摆、剪裁、材质与行走轮廓体现变化。练气尤其要看全身和游戏机位下的头肩比例。项目整体的分工是核心、副核心、常驻和配角单独建模，路人使用随机素材池。新十二人与游戏人物姓名、层级及存档 ID 的对应关系待确定。

## 接着做雪后剑坪样板

文件名中的 `base` 是练气，`snow` 是金丹。可从成品模型、动作图集或原始建模输入中的任一层继续。

| 工作                        | 在样板中打开                                                                                                                                                                |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 修脸、修发型、改衣服        | [练气成品 GLB](snow-sword/render/base-shared.glb) · [金丹成品 GLB](snow-sword/render/snow-shared.glb) · [同机位近脸对照](snow-sword/portrait-check/雪后剑坪-同机位胸像.png) |
| 对照 Tripo 输入或从原模重做 | [单人参考和原始 GLB](snow-sword/source/) · [两次生成的任务记录](snow-sword/source/provenance.json)                                                                          |
| 调整地图站姿与走路          | [透明图集与 Blender 渲染脚本](snow-sword/render/) · [录制与比较脚本](snow-sword/scene/)                                                                                     |

两个成品 GLB 是静态模型。金丹保留自己的长发、银簪和服装，面部沿用练气的网格与贴图。地图动作由 Blender 离线逐帧生成，两套各有前斜、后斜两张透明图集，每张 8 帧。改模型后先按同一比例重出两套，再重看引仙石阶与入竹桥的脚点、檐下明暗和头肩轮廓。

录像前半为游戏实际大小，后半为同帧局部两倍放大。两版使用同一镜头、路线和步态。当前美术复核点是金丹披风在部分步帧与白裙叠成一片。样板通过本地录制入口接进听磬崖，正式游戏的角色分配、境界换装及其他动作仍待接入。

## 在自己的检出目录复跑

直接看上面的录像和全身图即可审美。要换图集后重录，从仓库根目录运行下面的命令。需要仓库的 Node 依赖（含 Playwright Core）、Chrome、带 libx264 的 FFmpeg、Python 3、Pillow、NumPy 和中文字体。下例将新输出写入临时目录。

```sh
cd art-source/character-cast/realm-designs/snow-sword
python3 render/verify_face.py
export CAPTURE_OUTPUT="$(mktemp -d)"
export PREVIEW_OUTPUT="$CAPTURE_OUTPUT/preview"
node scene/capture.mjs
python3 delivery/preview.py
```

`$CAPTURE_OUTPUT/compare-walk.mp4` 是重录的完整视频，`$PREVIEW_OUTPUT/walk-preview.webp` 是循环动图。若浏览器或中文字体位于自定义位置，可分别用 `CHROME_PATH`、`CJK_FONT` 指定。录制脚本从本仓读取听磬崖地图、路网和遮挡，通过临时本地服务加载样板人物的绘制代码；常规游戏入口继续读取自己的资源。

调整模型后可用 Blender 5.2.1 重新渲染。以下命令仍在 `snow-sword` 内运行，默认使用 PATH 中的 `blender`；也可设置 `BLENDER` 为可执行文件的绝对路径。若目的是从 Tripo 原始模型重做同脸合并，先运行 `"${BLENDER:-blender}" -b --python-exit-code 1 -P render/share_head.py -- source/base.glb source/snow.glb render`。若直接编辑了成品 GLB，从下面的渲染步骤开始。

```sh
for suit in base snow; do
  "${BLENDER:-blender}" -b --python-exit-code 1 -P render/render_walk.py -- \
    "render/$suit-shared.glb" "render/$suit-front" --samples 20
  "${BLENDER:-blender}" -b --python-exit-code 1 -P render/render_walk.py -- \
    "render/$suit-shared.glb" "render/$suit-back" --samples 20 --back
  python3 render/pack_atlas.py "render/$suit-front" "render/atlas-$suit.png"
  python3 render/pack_atlas.py "render/$suit-back" "render/atlas-$suit-back.png"
done
sh portrait-check/full.sh
```
