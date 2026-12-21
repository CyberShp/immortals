# 模拟仙府 · 修仙歌剧

**[阅读游戏设计 v1.0 · 第 49 纪](docs/design/README.md)**

十五岁那年，方舟将在天亮时离港。有人随船求仙，有人留下照料父母。几十年后，当船再次靠岸，你们还认得彼此吗？

首世从兴盛期开始。轮回时，世界继续向前，故人各自生活。读档时，世界、人物和系统一起回到保存的那一刻。玩家拥有许多次人生，可玩的历史始终在第 49 纪内。

## 设计与原型

**新游戏采用 Three.js。** [山村面铺源码与操作](art-source/jiudu/three/README.md)包含室内外、人物动作与村南吊桥。首次在仓库根目录执行 `npm ci`，再运行 `npm --prefix art-source/jiudu/three run build`。双击 `art-source/jiudu/three/dist/旧渡·山村面铺-ThreeJS.html` 即可离线试玩。

新美术从[全游戏美术设计纲领](docs/design/模拟仙府-美术设计纲领.md)和[第一幕高清像素素材库、动作库与美术工坊](art-source/jiudu/README.md)开始。常态采用 D 高清国风像素，村南吊桥用 B 横向手绘。

游戏规则、提案和验收场景统一维护在 [设计正文](docs/design/README.md)。当前网页运行的是已有的听磬崖行走与宗门原型。新版设计的实现进度见[项目状态](STATUS.md)。

[打开网页原型](https://cybershp.github.io/immortals/) · [查看部署记录](https://github.com/CyberShp/immortals/actions/workflows/deploy.yml)

## 本地运行听磬崖原型

使用 Node.js 22.12 或以上版本及 npm。

```sh
npm ci
npm run dev
```

方向键、WASD 或点击地面可移动，触屏可用摇杆。抵达门口按 E 进入，右上角的「宗门」打开现有面板。

## 验证听磬崖原型

```sh
npm run build
npm test
npm run lint
npm run preview -- --port 4173
```

安装 Chrome 后，可在预览运行时另开终端执行 `node scripts/fixed-cliff-browser.mjs http://127.0.0.1:4173/`。

## 工程索引

| 路径                                | 用途                                                                             |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| `src/app/`、`src/sim/`、`src/save/` | 原型界面、世界模拟和存档                                                         |
| `data/`、`public/`                  | 原型数据与网页素材                                                               |
| `art-source/`                       | 可编辑美术源文件与工具，含[场景工程索引](art-source/tingqing-cliff-v1/README.md) |
| `scripts/`、`tests/`                | 资源处理、构建辅助与回归检查                                                     |
| `docs/*.json`、`docs/screenshots/`  | 原型所需的坐标数据、测试输入和验证记录                                           |
