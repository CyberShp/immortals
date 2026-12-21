# 游戏项目协作

当前开局从根目录 npm ci、npm run dev 启动，npm test、npm run build 验收。[开局设计](docs/opening.md)和[当前范围](STATUS.md)须分开核对。仅用无字船徽，名称待定，开局不泄露未来。家乡、家世分幕，往事由玩家确认，回退不重抽先天。主标签最多六字，往事签四字，副签八字，详情二十五字，一次一条。界面总遮挡不超过 35%，单块不透明底板高度不超过 70%。

以下美术工坊与历史样板的命令在归档分支 archive/pre-opening-eb28c2f 的独立目录运行。以下约定适用于《修仙歌剧》《旧渡》《最后一桌》《归鸿号》的新美术、动作、场景和相关设计。维护已有听磬崖原型时保留其原有接口与素材，除非任务明确要求迁移。

**后续新游戏开发使用 Three.js。** [山村面铺源码与试玩](https://github.com/CyberShp/immortals/blob/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu/three/README.md)是场景、人物和交互的可运行样板。沿用正交二维分层、脚点路网、按位移走路和按接触帧交接物件的做法。新内容接入 Three.js，旧 Canvas 试玩、工坊和 Godot 版用于查证与对照。不要把工坊预览直接计作已接入游戏。

1. 先读 [全游戏美术设计纲领](docs/design/模拟仙府-美术设计纲领.md)，再打开 [D 目标](https://github.com/CyberShp/immortals/blob/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu/reference/D.png) 和 [同机位实机](https://github.com/CyberShp/immortals/blob/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu/reference/three-home.webp)。以高清国风像素 D 为常态。横向手绘 B 仅用于获选的短段，第一幕目前只有村南吊桥。旧「原画立体化 D」、Blender 和 Tripo 样件仅作历史参考。
2. 新建素材前查 [场景清单](https://github.com/CyberShp/immortals/blob/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu/scenes/第一幕清单.md)、[按场景匹配的资产和缺项](https://github.com/CyberShp/immortals/blob/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu/scenes/usage.json)、[素材库与制作流程](https://github.com/CyberShp/immortals/blob/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu/README.md)。复用人物、机位、脚点、颜色和图块编号。新增时连同来源、锚点、摆放理由、遮挡和验收用例入库。剧情取舍以设计正文和游戏状态为准。
3. 变更本库后从仓库根目录运行 `node art-source/jiudu/tools/verify.cjs`，检查真实画面和逐帧动作。仅调试山村时可先跑 `npm --prefix art-source/jiudu/three test`。交付时区分画风目标、已出图、可试走和已接入剧情。对照同机位，正反走一遍，检查落脚、通路、室内外衔接、遮挡和持物交接。
4. 需要变更主画风或增加 B 段时，先写清玩家能做什么、D 难表现在哪里，再由用户决定。同步更新纲领、画风配置、场景索引、参考图和测试，避免另立一套互相冲突的规则。
