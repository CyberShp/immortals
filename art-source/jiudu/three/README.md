# 旧渡 · 山村面铺　Three.js 试玩

这是[美术设计纲领](../../../docs/design/模拟仙府-美术设计纲领.md)指定的游戏开发样板。[山村实机](../reference/three-home.webp) · [人物动作](../reference/three-actions.webp) · [村南吊桥](../reference/three-bridge.webp)

## 从干净的仓库开始

保留完整的 `art-source/jiudu/` 目录。用 Node.js 22.12 或以上版本在仓库根目录执行以下命令，首次检出时用 `npm ci` 恢复锁定的依赖。

```sh
npm ci
npm --prefix art-source/jiudu/three run build
```

双击 **art-source/jiudu/three/dist/旧渡·山村面铺-ThreeJS.html**，或把文件拖进 Chrome。图片、路网、音效和 Three.js 都已内嵌，可单独复制到另一台电脑离线运行。浏览器需支持 WebGL 2。已在 macOS 的 Chrome、Apple M4 上验证。仓库根目录的 `npm run dev` 启动听磬崖原型。

## 走一圈

1. 清晨从石桥东侧出发，按 E 找阿婆，看完动作再按 E 收起对白。点挂面下面的门进屋。也可以向右走到台阶下，再向上走到前院。
2. 穿过两桌之间，从北门走到晒面架。点架子或走近按 E 收面。可以继续上山阶看风景，再走东巷绕回铺前。
3. 点阿婆交面，进堂屋点左桌或右桌吃面。等少年端碗、夹面、喝汤、查看碗底。收起对白后会离开凳子，桌上保留空碗。
4. 出前门向阿婆辞行。背上包袱后，B 打开行囊看盘缠。石桥上可以找脚夫问路。
5. 从村南下山，或直接按 6。吊桥上左右走，在中段等脚夫迎面走近，可以看他停步让路。到最右端按 E 望山。向左走回村。

| 按键           | 用途                                             |
| -------------- | ------------------------------------------------ |
| WASD、方向键   | 八向移动，打断自动寻路                           |
| 鼠标           | 点地面走动，点人物、门、饭桌和地图交互           |
| Shift          | 在村道和吊桥快走                                 |
| E、空格、回车  | 就近交互、继续或跳过当前对白动作                 |
| M 或 Tab、J、B | 舆图、行记、行囊                                 |
| 1 至 8         | 铺前、堂屋、晒面架、石桥、水车、吊桥、山阶、东巷 |
| H、F、T        | 隐藏常驻界面、全屏、声音开关                     |
| Esc            | 关闭面板、结束对话或停止寻路                     |

开场点右上角目标可直接下山。要体验收面和辞行，先按 E。第一次按键或点击后启动水声、风声、灶火、鸟鸣和脚步。退出或刷新后从头开始。与 Godot 版一样，范围止于吊桥右端。没有接入码头、正式剧情、计时及存档。

## 代码与资产

- `src/batch.js` 用 Three.js r180 的 WebGLRenderer、正交相机、BufferGeometry 和着色器按图集顺序绘制。逻辑画布 1672 × 941。D 的精灵贴图采用最近邻取样，B 的桥面和人物采用线性取样。界面在上层 Canvas 2D 单独绘制，保持中文和图标可交互。
- `src/village.js` 和 `wheel.js` 负责地面、建筑、桌椅、取面后的架子、空碗、树冠、门柱、火、水、落叶。脚下深度决定遮挡。山村和溪上石桥用 D，村南吊桥用 B。
- `src/actors.js` 管理人、包袱、落脚和交互节拍。八向移动使用五个原始朝向及镜像。上下阶用现有行走帧配合脚点和高度变化。吃面时身体定位到凳子，导航点保留在过道。
- `src/bridge.js` 的桥板、人物和前绳共享变换。远山横移量为桥面的 19%。脚夫有独立的行走时间与让路状态，从同一横坐标经过时会有短暂的前后遮挡。
- `src/game.js`、`ground.js`、`motion.js` 分别管理地点和任务、通行网格与寻路、移动步态和跨门。路网按脚点每 5 像素取样。门阶 5 级，山阶 14 级。
- `src/sound.js` 使用 Web Audio 按站位混合环境声。`src/hud.js` 绘制界面并计算点击区域。
- [shared.json](shared.json) 左列是运行时文件名，右列是相对于 `art-source/jiudu/` 的原文件。共用 [demo/assets](../demo/assets/)、[demo/artwork](../demo/artwork/) 和 [library/actors](../library/actors/) 的 15 份图像。旧试玩的 Canvas 脚本不参与运行。加一张共用图时在这里登记文件，再在绘制代码里选图集行和帧。
- [assets](assets/) 保存山村独有的分层图、路网、界面与声音，沿用本项目此前的 Godot 样板。路径搜索改自原试玩 [path.js](../demo/src/path.js)。Three.js r180 发行文件随源码保存在 [vendor](vendor/)，[MIT 许可证](vendor/LICENSE)同时写入生成的 HTML。

## 日常复测

安装 Google Chrome 后，在仓库根目录执行以下命令。第一条自动重建并重走山村，第二条用于连同美术库、旧试玩、工坊一起验收，已包含第一条的检查。

```sh
npm --prefix art-source/jiudu/three test
node art-source/jiudu/tools/verify.cjs
```

[主路线](tests/tour.json)和[补充路线](tests/extra.cjs)用真实键盘和指针事件操作页面，按 30 Hz 推进测试时钟。日常复测直接使用[已记录的 Godot 检查点](tests/baseline.json)，无需安装 Godot。核对 43 + 6 处的采样帧、相机、地点、地面、朝向、站位或桥面进度、任务、行走和对白动作，遇到浏览器报错或外部请求会失败。`dist/qa/main/` 和 `dist/qa/extra/` 留下 `trace.json` 和开关界面的截图。另看脚、手和遮挡，确认是否有穿插、滑步或重复持物。若刻意调整动线或表现，复核新旧画面后再更新相关检查点和依据。

## 可选的历史双引擎对照

以下只在需要重新录制与 Godot 的同机位对照时执行。需另外准备旧渡面铺 Godot 4.6.3 基准工程、Godot 可执行文件和 FFmpeg。基准工程未包含在这份源码内。将 G、GODOT、Q 分别设为基准工程、可执行文件和新输出目录的绝对路径。录像中间帧约需 3 GB 空间。

```sh
cd art-source/jiudu/three
mkdir -p "$Q"
node tools/build.cjs "$Q/旧渡·山村面铺-ThreeJS.html"
"$GODOT" --path "$G" --disable-vsync --script res://tests/tour.gd -- "$Q/godot" movie
"$GODOT" --path "$G" --disable-vsync --script res://tests/extra.gd -- "$Q/godot-extra"
node tests/browser.cjs "$Q/旧渡·山村面铺-ThreeJS.html" "$Q/three" movie
node tests/browser.cjs "$Q/旧渡·山村面铺-ThreeJS.html" "$Q/three-extra" movie extra
node tests/compare.cjs "$Q"
node tests/videos.cjs "$Q"
node tests/poster.cjs "$Q"
node tests/inspect.cjs "$Q"
```

首次对照的主路线共 2793 步。双方读取同一份 tests/tour.json，按 30 Hz 回放键盘和指针操作，自动走路时等待到达。43 组样本的采样帧、地点、相机、步行与交互状态一致。另有 2699 步的补充路线和 6 组图，覆盖脚夫、地图、右桌、行囊和桥上错身。正常运行时使用浏览器时钟，实际操作时间会随玩家和刷新率改变。

对照页从相邻的 godot、three、godot-extra、three-extra 读取实机原图。要移到别处请复制整个对照包。差异视图在显示大小下放大两图颜色差异，页面数值按原始 PNG 的 RGB 三通道计算。主路线的 38 组 D 净图每通道平均绝对差为 0.008，5 组 B 净图为 0.377，量程 0 至 255。可以留意吊桥的鸟、水雾和绳索边缘，以及舆图与文字的缩放取样差异。行走片与动作片均为实机片段剪接，动作片使用相同区域裁切放大。视频静音，游戏内有声音。
