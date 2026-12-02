# 模拟仙府 · 听磬崖

进入游戏即到玉磬山门。听磬崖是一张固定的 2.5D 山门地图，八片室外区域连成一体。可从山路走到 38 处地点，经四扇门进出问衡堂、修竹院和听泉院。地点、建筑和山路保存在 `public/sect-cliff/map/`，全景美术在 `public/sect-cliff/assets/`。

方向键或 WASD 控制小人，点击地面也可寻路。走动时镜头略微拉近，停下后回落。「看全景」可以查看山路，「去处」可选目的地，抵达门口按 E 或点进入。触屏可用摇杆。地图右上角的「宗门」打开门人、纪事、培养和存档。

<details>
<summary>旧浮空仙府的美术试制记录</summary>

2026-11-04：v4 人物站高统一为 46 世界 px，接触阴影对齐脚点，八帧步态每 40 世界 px 完成一轮，实际速度保持 32.8 px/s。建筑及丹炉碰撞按交付画面扩展，两桥和门洞按站立半径收侧缘；候场与炼丹岗位同步到可达位置，浅色炭炉使用已确认原图。男角色 Batch B 与女角色 Batch D 动作帧已接入；采石补充男女各四张新绘关键帧，八槽循环，64×64 画布与 (32,58) 脚点。素材原稿及生成提示在 `art-source/mining/`，导出脚本为 `scripts/import-mining-sprites.mjs`。

2026-11-05：日常表现层按“走到岗位→完成作业停留→接最新安排”运行；最低停留 30 秒，长途岗位停留不低于该段路程时间的两倍。模拟规则、数值和随机流保持原样，人物卡区分当前执行与随后安排。初次载入在初始岗位显示角色；历练继续走出入场流程。药圃使用门口与内部窄通道，社交成对相向并交替说听，事件卡展开前有 2.2 秒提示。

资源净变化显示宗门结算；仅当单一药圃/炼丹工人、无并发事件和季末结算等歧义时，按前后快照显示个人到账飘字，其余不猜测个人贡献。小窗隐藏飘字和旁白。`/Volumes/Media/immortal-qa/v4-acceptance-20261104/` 保留真实时钟整轮记录、定向岗位截图、事件、存档与测试证据。

本批检查入口为 `tests/batch5-*.test.ts`、`scripts/world-v4-check.ts`、`scripts/world-v4-gait-check.ts` 及 `scripts/batch5-grounding-browser.mjs`。浏览器脚本只验 v4，使用独立浏览器存储；定向站位与真实时钟观察分别记录。完整本机证据保存在 `/Volumes/Media/immortal-qa/batch5-grounding-20261104/`。下面 M2 的统计和验收记录保留其原日期及适用范围。

</details>

## 运行

需要 Node.js 22.12 及以上、npm。首次安装：

```sh
npm ci
npm run dev
```

项目命令：

```sh
npm run build
npm test
npm run lint
npm run sim -- --seed 42 --rounds 6
npm run preview
```

`build` 先执行 `tsc --noEmit`。`test` 使用 Vitest 单次运行。`lint` 同时检查 ESLint 与 Prettier，`npm run format` 可格式化。`STATUS.md` 保持原样且不参与格式化。

默认十秒一步、三十步一轮、一轮一季。设置中的加速或 `?speed=30` 仅加速前台，范围一至三百倍；离线结算始终使用真实时间。声音默认关闭，当前只保存开关，不播放音频。

## 掌门可以做什么

在「宗门 → 宗门事务」安排用丹和药约，在「宗门 → 一季培养」选择门人。旧存档的用丹方针默认为「照常」。

- **长老延寿**。托管会为仍在等待延寿的长老留下 5 丹，必要时让弟子暂缓筑基。筹足 5 丹和 50 灵石后可办理延寿。筹药时长老仍会老去，掌门也可以亲自处理眼前的纪事。
- **弟子筑基**。托管保留 3 丹给筑基，余下的丹可以护持小突破，长老默认传功。弟子的修为、冲关成败仍由原有规则决定。
- **山下药约**。可付 30 灵草、20 灵石和 2 枚存丹签约。此后一季，丹房新炼出的前 2 枚交给医馆。交齐可请医者为一名在山受伤弟子缩短最多 30 步伤期。无人带伤时可以留着回诊，待用完再接下一份。失约会留下实交数，已交物资归医馆。

用 `node --import tsx scripts/sect-affairs-sim.ts` 对照 100 个相同开局的走法，并比较前台和离线八小时的结算。

## 验证

先构建并启动本地预览，再用另一终端运行浏览器回归。

```sh
npm run build
npm run preview -- --port 4173
```

```sh
node scripts/fixed-cliff-browser.mjs http://127.0.0.1:4173/
```

脚本使用系统 Chrome 和临时浏览器会话，验证正式入口、旧书签、行走、问衡堂东门和宗门簿册。`npm test` 还覆盖宗门模拟、旧档结算和重复载入。

## 目录

| 路径                           | 职责                                                   |
| ------------------------------ | ------------------------------------------------------ |
| `src/sim/`                     | 无浏览器依赖的世界、行为、种子随机、数据校验与离线补算 |
| `src/save/`                    | 存档校验、迁移、事务备份、压缩文本                     |
| `src/app/`                     | 固定步长循环、宗门面板、山图通信、设置与小窗           |
| `public/sect-cliff/`           | 听磬崖全景、室内、门与道路、人物行走和流水             |
| `data/`                        | 开局弟子、资源、容量与特质编号字典                     |
| `scripts/`                     | 无头模拟与浏览器回归                                   |
| `tests/`                       | 确定性、离线边界、存档与迁移测试                       |
| `.github/workflows/deploy.yml` | 构建游戏并发布到 GitHub Pages               |

## 数据与规则

设计源文件只读引用，不复制进项目：

- `/Volumes/Media/immortal-qa/design/01-gameplay-core.md`
- `/Volumes/Media/immortal-qa/design/03-web-tech-proposal.md`
- `/Volumes/Media/immortal-qa/design/02-systems-and-events.md`（v1.1）
- `/Volumes/Media/immortal-qa/design/02a-design-decisions.md`

## 数据格式

新局来源为 `data/roster.json` 六人、`balance.json` 数值、`buildings.json` 建筑、`traits.json` 特质、`events.json` 事件。`data/initial.json` 仅保留为 M1 样本。所有 JSON 在加载时经 zod 校验，失败显示中文文件与字段路径；具体字段见 `src/sim/schema.ts`、`src/sim/data.ts`。设计依据另含 `/Volumes/Media/immortal-qa/design/art/ART-STYLE-WEB-v1.md`，只引用源路径。

事件采用 `{id, kind, chain, step, roles, trigger, hint, text, options, priority, cooldown, pity, branches}`；`options` 含 label/effects/default/cost/conditions，可选 `costBalance` 引用数值配置。例如 `{"op":"resource","key":"reputation","value":25}` 表示声望至少 25；`{"op":"any","conditions":[...]}` 表示任一条件。效果按 type 进入注册表，普通数值写 JSON，特殊规则才加代码。

`trigger` 包含 `conditions`、`chance`（0～1）、`cadence`（`step` / `round`），可选 `earliestRound`（正整数，省略等同 1）。最早轮次按统计口径 ⌈tick/30⌉ 判定：第 N 轮首步为 tick = (N−1)×30+1。未到门槛时在角色抽取和概率掷骰之前跳过，不消耗随机数、不登记每轮首次合法掷骰，保底也不能绕过门槛。EV_ADV_01 为 3（最早 tick 61），精力门槛 ≥60，每步概率为 30%；EV_ADV_02 为 4（最早 tick 91），仍需离山满 30 步，之后每步概率为 30%。4.3 表 ±1 轮仅约束推演表里程碑。

角色槽可配置 `excludeStoryCast: true` 与 `excludeWithPendingEvent: true`（可选 boolean）；前者排除尚有效故事线的主要角色，后者显式声明队列占用排除，全局同人唯一始终生效。`allowAway` 的已离山者接续旅程时不重验故事线身份，仍须等其他未结事件释放角色才可回山。

弟子新增 `storyLines: ["A", "C"]`，元素限定 A/B/C/D，省略默认 `[]`，招新为空；运行时还合并 chain role binding。全部涉及线终结或当前硬条件角色组合已不存在时释放，临时地点/精力不足不算失效。完整解释及旧存档边界见 `docs/ARCHITECTURE.md` 的“历练主要角色排除：已确认（Lore 2026-10-29 确认）”。

弟子以季存年龄、总寿元和 remainingSeasons；年龄显示向下取整为岁，另显示余寿季数。新局长老为 714/720/6 季；延寿只加总寿元与余寿。招新十二姓名抽签不放回，用尽重置；签池使用记录在世界 flags 中持久化。模拟函数原地修改世界，同 seed 同操作可逐项复现；所有随机调用计数进入存档。方针影响弟子的行动选择。事件选项会检查条件和费用。

## 已拍板参数的一处切换

已拍板（指挥官 2026-10-29）：**10 / 10**。`data/balance.json` 的 `scheduler.autoResolveSteps` 为 **10 步**；`costs.c3BlessStone` 为 **10 灵石**。只改 JSON 对应数值，再重新构建/加载即可，无需修改代码。等待步数由 zod 限定为正安全整数，成本为非负安全整数。

C3 选项使用 `"costBalance": {"stone":"c3BlessStone"}` 引用 `balance.costs`，UI 展示、支付判定、默认退路与实际扣款均通过 `optionCost` 读取参数。已用单测验证 10 步超时、10 灵石扣款及不足时退路。同时覆盖 17 步等待和 23 灵石成本，确认改参数生效；付不起时按既有规则选第一个付得起且条件可用的选项，C3 的“再等等”关系 -10，保留重试规则。

事件奖励入库时，丹药小数向下取整，灵石/灵草四舍五入；常规劳作仍按设计保留小数产出，不对整个库存取整。旧存档保持已有年龄、剧情与已锁定选项，不重写历史；验证基于 v1.1 新局。

## 接入新事件

1. 在 `data/events.json` 编写角色条件、触发树、提示/正文、至少一个可用的 ★ 默认项、效果与成本。当前 demo **固定 20 个**，新增范围需同时更新数量契约，不能悄悄扩内容。
2. 角色用 A/B 槽，文案用 `{A}`/`{B}`，三字名代入后提示 ≤16 字、正文 ≤40 字。连锁填写 chain/step 和前置间隔，角色首次选中后沿用。
3. 优先复用 schema 中的条件词和效果类型。确需新效果，在 `schema.ts` 登记 type，并在 `world.ts` 的 handlers 注册结算；禁止把某个新事件 ID 的条件散落进步进循环。
4. 补条件命中/不命中、效果、成本拒绝和链前置测试。运行以下回归，并检查统计中的 null/命中样本数。

```sh
npm test
npm run build
npm run lint
npm run sim -- --seed 42 --rounds 6
npm run sim -- --seeds 100 --rounds 6 --report docs/sim-100.json
npm run sim -- --seeds 100 --rounds 6 --idle --report docs/sim-idle-100.json
```

默认 sim 在事件出现时立即选默认；`--idle` 才是按 `scheduler.autoResolveSteps`（当前 10 步）前台超时处理，两者分别统计。默认成本不足时采用列表中第一个付得起且条件可用的选项（不限定免费），与零操作处理共用逻辑。统计命令成功退出表示模拟正常运行，**不表示节奏/故事目标通过**。统计显式包含至少一次 EV_ADV_01 的局数、ADV_01/02 各自出现局数与首次中位轮次（无命中为 null），并含全部事件首次出现中位轮次（⌈步/30⌉）、命中数、A/B/C/D 完成率、完成线数分布、≥3 条比例和 SEC_02 命中率。具体缺口与 26 条决定对照见 `docs/ARCHITECTURE.md`。

离线分段累计有效时间，再向下取整：十分钟 2 轮、八小时 45 轮、一天 74 轮、七天 160 轮；负时间不补算，七天封顶。每人最多两次成功小突破，不筑基、不坐化，年龄最多八季；离线结束每人修为按当前层截断为 100/150/200，溢出丢弃。通用事件默认结算，最多保留三个连锁决策节点，汇总含关系档位变化和十条以内提示。

## 历史记录 · 方案 2 的模拟结果

Lore 2026-10-29 确认的方案 2 历练条件保持不变：ADV_01 精力 ≥60，ADV_01/02 每步概率均为 30%，最早第 3/4 轮，回山仍须离山满 30 步。指挥官已拍板 autoResolveSteps=10、c3BlessStone=10。

种子 0～99，各 6 轮。全默认出现即选默认；零操作等待 10 步自动默认。两者成本不足均走原退路。“至少一次历练”按 ADV_01 入队计数，首次中位轮次按命中样本 ceil(tick/30) 的上中位数统计。

| 指标                           | 全默认        | 零操作（仅记录） |
| ------------------------------ | ------------- | ---------------- |
| 至少一次历练局数 / 100         | 71            | 73               |
| ADV_01 出现局数 / 首次中位轮次 | 71 / 5        | 73 / 5           |
| ADV_02 出现局数 / 首次中位轮次 | 19 / 5        | 16 / 6           |
| A/B/C/D 完成局数（各 / 100）   | 100/100/98/99 | 99/96/71/94      |
| ≥3 条局数 / 100                | 100           | 97               |
| 完成 0/1/2/3/4 条的局数分布    | 0/0/0/3/97    | 0/0/3/34/63      |
| 主殿 Lv2 局数 / 100            | 100           | 96               |
| SEC_02 出现局数 / 100          | 100           | 95               |

全默认满足历练 ≥60 局、各线 ≥80%、每局 ≥3 条、主殿 ≥90% 的门槛。零操作不作硬指标；C 线 71%，且 3 局只完成 2 条，保留结果不再调参。原始报告为 `docs/sim-100.json` 与 `docs/sim-idle-100.json`；详细验证和历史结果见 `docs/M2-VALIDATION.md`。浏览器本次由指挥官验证。

## 存档与隐藏

IndexedDB 数据库 `xianfu`、对象仓库 `saves`，`main` 主档、`backup` 一份备份。更新主档和备份在同一事务中完成。前台步数推进后先尝试写档，再显示新进度。每三十秒、页面隐藏及离开页面也会触发保存。浏览器可能中断退出时的异步写入，最近一次成功保存是可靠恢复点。主档损坏时尝试备份，两个都坏则显示错误，不自动覆盖。

当前存档版本为 `3`。读取或导入 v1、v2 存档时，会保留门人、关系、剧情和资源，把已付款的工程结清至目标等级。未使用的主殿优惠按原额度折算为灵石，受库存上限约束。新局主殿、居舍二级，药圃、静修室、炼丹房一级。旧档中更高的等级继续生效。导入先解析、迁移和验证，再备份当前内存进度并原子写入。支持 JSON 文件、JSON 文本及 `XF2:` 前缀的 gzip + base64 文本。压缩、剪贴板 API 不可用时可下载 JSON 或手动复制。启动申请持久存储；清理站点仍可能丢档，应定期导出。

反引号默认切换工作台账，修改标题和 favicon；设置可更换键位、开启失焦隐藏。老板键只在网页或小窗获得焦点时生效。画中画优先使用 Document PiP，否则尝试普通弹窗；小窗只投影主窗口状态，不创建第二套模拟或存档。主窗口关闭后，小窗不承担独立模拟。主页面与小窗都隐藏时停止前台计时，回来统一离线补算。

## 部署到 GitHub Pages

[在线游玩听磬崖](https://cybershp.github.io/immortals/)

推送到 `main` 后，GitHub Actions 会构建游戏并将 `dist/` 发布到 Pages。线上构建使用 `VITE_BASE=/immortals/`。可以在[部署记录](https://github.com/CyberShp/immortals/actions/workflows/deploy.yml)查看对应提交和发布状态。

## 场景与美术

网页构建只带听磬崖山图以及宗门面板使用的头像、配饰和图标。旧地图书签会回到游戏首页。

听磬崖的室外图与三张室内图共用坐标转换、行走区域和遮挡规则。`mountain.js` 加载地图数据，`engine.js` 控制行走、寻路和镜头，`water.js` 绘制溪流与瀑布。修改门位时，须同时核对室外落点及室内出口。

### 玩法接入

宗门宿主在 `src/app/main.ts` 的 `sceneMessage` 接收山图消息，已校验来源窗口和域名。玩家在药圃、晨课坪等地点按 E 或点击「查看」时，山图发送 `{ type: 'sect-cliff:interact', sceneId, placeId }`。室外地点 ID 见 `public/sect-cliff/map/outside.json` 的 `spots`，例如灵药圃为 `herbs`。门的进出由山图处理。

玩法面板可通过 `src/app/sect-cliff.ts` 里的 `cliffScene(frame)` 取得山图，关闭面板后调用 `await scene.focusPlace(placeId)` 引导玩家走到目标。返回 `true` 表示已开始寻路，途中仍可用方向键接管。山图里的巡行弟子、落花、云雾与流水均为表现层，玩法结算沿用宗门模拟和存档。

旧版 Iris 图集、浮空地图坐标和历史验收见[美术接入说明](docs/ART-INTEGRATION.md)。
