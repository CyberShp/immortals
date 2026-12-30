# 第一章试玩 · 架构与接口契约 v8（CONTRACT v8）

> 适用于仓库中的 `第一章试玩/`，记录十六处局部场景阶段的接口。八区扩建另见[江城八区](江城八区.md)。
> 配套节奏、构筑与 12 支线地图见 [DESIGN_60MIN.md](./DESIGN_60MIN.md)。

---

## 1. 目录结构与严格独占所有权

| 角色 | 独占路径 | 严禁修改 |
| --- | --- | --- |
| `@architect` | `package.json`, `vite.config.js`, `index.html`, `README.md`, `docs/CONTRACT.md`, `docs/DESIGN_60MIN.md`, `tools/build-offline.mjs` | `src/`, `public/`, `tests/` |
| `@art-assets` | `public/assets/manifest.json`（v5）、`public/assets/scenes/**`（含新增 `medicinal-valley.webp`, `moon-bridge.webp`）、`public/assets/menu/**`, `public/assets/portraits/**`, `public/assets/ui/**`, `public/assets/actors/{hero*,master*,enemy-wolf*,npcs.webp}`, `public/assets/items/{icons,relics,materials}.webp` | `@art-assets-2` 独占表、`src/`, `tests/` |
| `@art-assets-2` | `public/assets/actors/{enemy-rogue,enemy-golem,enemy-serpent,boss-tide,enemy-rival,enemy-guardian,enemy-toad,enemy-assassin,npcs-ext,npcs-wave3,npcs-wave4,npcs-wave5,props-ext,props-wave4,props-wave5}.webp`, `public/assets/items/items-ext.webp` | `public/assets/manifest.json`（汇报坐标给 `@art-assets` 合入）, `src/`, `tests/` |
| `@core-sim` | `src/core/{rules,aptitude,inventory,journal,combat,cultivation,crafting,clock,save,state,index}.js`, `tests/core.test.js` | `src/core/quests/**`, `src/core/chapter1.js`, `src/engine/**`, `src/ui/**`, `public/` |
| `@quest-writer` | `src/core/quests/**`, `src/core/chapter1.js`, `tests/quests.test.js` | `src/core/{rules,aptitude,inventory,journal,combat,cultivation,crafting,clock,save,state,index}.js`, `src/engine/**`, `src/ui/**`, `public/` |
| `@engine-three` | `src/engine/**`, `src/main.js` | `src/core/**`, `src/ui/**`, `public/`, `tests/` |
| `@ui-flow` | `src/ui/**` | `src/core/**`, `src/engine/**`, `src/main.js`, `public/` |
| `@qa-verifier-2` | `tests/verify-*.mjs`, `tests/e2e/**` | `src/`, `public/`, `tools/`, `package.json` |

### 模块依赖 DAG（严格无环）

- `src/core/**`（含 `quests/**` 与 `chapter1.js`）：纯 ES 模块，**零 DOM、零 `three`、零磁盘写入**，`npm test` 运行 `tests/core.test.js` + `tests/quests.test.js`。
- 内部方向：`rules/clock/aptitude/inventory/journal/cultivation/crafting/combat` <- `quests/**` & `chapter1.js` <- `state.js` & `save.js` <- `index.js`。
- `src/engine/**` 禁止导入 `src/ui/**`；`src/ui/**` 禁止导入 `three` 或 `src/engine/**`；`src/main.js` 为唯一组装根。

---

## 2. 不可逾越的美术与界面红线（全量自动审计）

1. **禁用词（DOM 文本、标题、存档摘要、行记、人物志、环境闲谈、终幕零出现）**：`模拟仙府`、`修仙歌剧`、`第49纪`、`归墟`、`轮回`。
2. **字符硬上限（最终渲染字符数，含标点数字，换行不重置）**：
   - 主标签（`label`）：`<= 6` 字；短签（`tag`）：`<= 4` 字；副标签（`sublabel`）：`<= 8` 字；单条展开说明（`detail`/`hint`/`note`）：`<= 25` 字（同时最多 1 条）。
   - 环境闲谈气泡（`ambient chatter`）：`<= 14` 字；右上角追踪条副标题 `<= 15` 字，零 `...` 截断。
3. **屏幕遮挡与单行排版硬上限（`1280×720`）**：
   - 玩法 HUD、创角及 **16 场景舆图面板 (`panel-worldmap`)** 外框并集 `< 35%`（`panel-worldmap` 目标 `< 34%`）；单块不透明面板高度 `<= 70%`。
   - 底部快捷栏含 `1/2/3` 术法 + `4` 符箓 + `Shift` 踏影 + **`Q` 同道助战 (`hud-companion-slot`)** + `Tab` 锁敌 + 功能键，必须保持**单行不换行、不溢出**。
   - 顶部中央战斗提示条统一归入单列 Flex `.ui-hud__banner-stack`，零重叠；保持 `:where(#ui-root)` 零 ID 权重与零 `"null"`/`"undefined"`。

---

## 3. 16 幕可走动场景世界图（`SCENE_IDS` · 零重叠 4×4 舆图网格）

逻辑画布 `1280 × 720`，左上角原点 `(0, 0)`，`+X` 右，`+Y` 下；任意跨门到达点距返回门触发区 `>= 80px`。
16 个舆图节点按 4 列（`x = 13 / 36 / 61 / 87`）× 4 行分布，保证任意两节点中心间距 `>= 64px` 零重叠：

| Scene ID | 中文名 | 阶段 | 舆图坐标 `(mapX, mapY)` | 核心交互点 (`hotspotId`) | 连通出口 (`portalId`) |
| --- | --- | --- | --- | --- | --- |
| `academy-hall` | `传法书院` | 2/3 | `(13, 14)` | `librarian`, `arena-master`, `lore-desk`, `bronze-dummy` | `to-south-street`, `to-tea-house` |
| `tea-house` | `临水茶楼` | 2/3 | `(13, 36)` | `storyteller`, `rival-guest`, `tea-table` | `to-south-street`, `to-craft-lane`, `to-academy-hall` |
| `craft-lane` | `百艺坊市` | 2/3 | `(13, 58)` | `alchemist`, `talisman-master`, `forge-stall`(`blacksmith`), `night-merchant`(仅 `night`) | `to-south-street`, `to-tea-house` |
| `ferry-deck` | `渡舟甲板` | 6 | `(13, 84)` | `deck-captain`, `deck-rail`, `deck-farewell` | `to-river-pier` |
| `family-hall` | `家宅正堂` | 2 | `(36, 12)` | `steward`, `family-ledger`, `ancestral-box` | `to-courtyard` |
| `courtyard` | `城中庭院` | 1/3 | `(36, 34)` | `master`, `chest`, `meditation-mat`, `alchemy-stove` | `to-family-hall`, `to-south-street` |
| `south-street` | `城南长街` | 2 | `(36, 56)` | `noodle`, `herb`, `pier-outpost`, `noticeboard` | `to-courtyard`, `to-academy-hall`, `to-tea-house`, `to-craft-lane`, `to-herb-slope`, `to-river-pier` |
| `river-pier` | `临江渡口` | 6 | `(36, 80)` | `boatman`, `cargo-tally`, `farewell-guest`, `boarding-plank` | `to-south-street`, `to-moon-bridge`, `to-ferry-deck`(仅登船解锁后) |
| `medicinal-valley` | `药王幽谷` | 3/4 | `(61, 20)` | `valley-hermit`（隐世药叟）, `rare-herb-node`(像素·九叶赤莲), `venom-toad`（碧瘴毒蟾）, `herb-pool`(像素·灵泉药鼎) | `to-herb-slope`, `to-bamboo-woods` |
| `herb-slope` | `灵草坡` | 3 | `(61, 44)` | `gatherer`, `wolf`, `spirit-herb`, `spirit-spring` | `to-south-street`, `to-medicinal-valley`, `to-bamboo-woods`, `to-river-pier` |
| `moon-bridge` | `断桥古渡` | 4/5 | `(61, 66)` | `zither-cultivator`（断桥琴修·暮/夜）, `zither-stone`(像素·古琴台), `shadow-assassin`（幽影剑客·夜） | `to-river-pier`, `to-old-shrine` |
| `mist-cave` | `雾潭古洞` | 5 | `(61, 88)` | `serpent`, `cave-array-gate`, `cold-stone-node`, `tide-boss` | `to-old-shrine`, `to-hidden-grotto`, `to-river-pier` |
| `cliff-pavilion` | `望江古亭` | 4 | `(87, 14)` | `rival-duel`, `cliff-chest`, `cliff-view` | `to-bamboo-woods`, `to-old-shrine`, `to-hidden-grotto` |
| `bamboo-woods` | `青竹幽林` | 3 | `(87, 36)` | `wood-scout`, `sword-stele`, `rogue`, `bamboo-dew-node` | `to-herb-slope`, `to-medicinal-valley`, `to-cliff-pavilion`, `to-old-shrine` |
| `old-shrine` | `荒郊旧祠` | 4 | `(87, 58)` | `shrine-guard`, `lantern-left/mid/right`, `golem`, `ancient-stele` | `to-bamboo-woods`, `to-cliff-pavilion`, `to-moon-bridge`, `to-mist-cave` |
| `hidden-grotto` | `灵脉秘窟` | 5 | `(87, 82)` | `secret-guardian`, `spirit-altar`, `jade-reliquary` | `to-cliff-pavilion`, `to-mist-cave` |

---

## 4. `public/assets/manifest.json` v5 规范（~59 资产）

离线解析契约不变（`window.__OFFLINE_MANIFEST__` + `window.__OFFLINE_ASSETS__`）。`manifest.json` 升级至 `"version": 5`，在 v4 基础上新增：

```json
{
  "version": 5,
  "baseSize": [1280, 720],
  "scenes": {
    "medicinal-valley": { "src": "assets/scenes/medicinal-valley.webp", "width": 1280, "height": 720, "ambient": "valley" },
    "moon-bridge":      { "src": "assets/scenes/moon-bridge.webp",      "width": 1280, "height": 720, "ambient": "bridge" }
  },
  "actors": {
    "enemyToad": {
      "src": "assets/actors/enemy-toad.webp",
      "cell": [256, 256], "anchor": [128, 224], "scale": 0.50,
      "cols": 4, "rows": 1, "defaultFacing": 1,
      "states": { "idle": 0, "lunge": 1, "cast": 2, "hit": 3, "defeat": 3 }
    },
    "enemyAssassin": {
      "src": "assets/actors/enemy-assassin.webp",
      "cell": [256, 256], "anchor": [128, 224], "scale": 0.46,
      "cols": 4, "rows": 1, "defaultFacing": 1,
      "states": { "idle": 0, "lunge": 1, "cast": 2, "hit": 3, "defeat": 3 }
    },
    "npcs": {
      "valleyHermit":     { "src": "assets/actors/npcs-wave5.webp", "row": 0, "rect": [0, 0, 224, 192],   "cell": [224, 192], "frames": 5, "anchor": [112, 166], "scale": 0.44 },
      "zitherCultivator": { "src": "assets/actors/npcs-wave5.webp", "row": 1, "rect": [0, 192, 224, 192], "cell": [224, 192], "frames": 5, "anchor": [112, 166], "scale": 0.44 }
    }
  },
  "props": {
    "sheetWave5": { "src": "assets/actors/props-wave5.webp", "cols": 4, "rows": 1, "cell": [256, 256], "anchor": [128, 224] },
    "map": {
      "rare_herb":    { "sheet": "sheetWave5", "index": 0, "anchor": [128, 224], "scale": 0.36 },
      "zither_stone": { "sheet": "sheetWave5", "index": 1, "anchor": [128, 224], "scale": 0.44 },
      "herb_pool":    { "sheet": "sheetWave5", "index": 2, "anchor": [128, 224], "scale": 0.48 },
      "zither_rack":  { "sheet": "sheetWave5", "index": 3, "anchor": [128, 224], "scale": 0.44 }
    }
  },
  "items": {
    "map": {
      "red_lotus":     { "sheet": "ext",    "index": 1 },
      "jiuzhuan_pill": { "sheet": "ext",    "index": 4 },
      "star_pendant":  { "sheet": "relics", "index": 1 }
    }
  }
}
```

---

## 5. 核心模拟层契约 v5（`src/core/**`）

### 5.1 同道助战系统（`COMPANIONS` · `Q` 键 · 14s CD）

- 在 `src/core/cultivation.js` 定义常量 `COMPANION_COOLDOWN = 14` 与 `COMPANIONS`：
  1. `rival`（`陆沉舟` · `流云掠影`, `npcId: 'rivalNpc'`, `tag: '破甲'`）：望江论剑后解锁；战斗按 `Q` 召唤剑影造成 `55`（乘伤倍率）破盾剑伤并施加 `sundered`（`裂甲`）。
  2. `shrineGuard`（`守祠老卒` · `镇水护阵`, `npcId: 'shrineGuard'`, `tag: '护盾'`）：旧祠镇水后解锁；授予 `1` 层护盾并回血 `+25`。
  3. `gatherer`（`采药人` · `灵雾回春`, `npcId: 'gatherer'`, `tag: '回春'`）：灵草坡搭救后解锁；回血 `+35`、回气 `+30` 并驱散迟滞。
- `cultivation` 新增：`unlockedCompanions: []`, `activeCompanion: null`, `permanentHpBonus: 0`, `permanentQiBonus: 0`（兼容 v1–v4 存档平滑迁移）。
- 导出：`COMPANIONS`, `COMPANION_COOLDOWN`, `getCompanionById(id)`, `unlockCompanion(cultivation, id)`（解锁首位同道时若 `activeCompanion` 为空则自动设为出战）, `setActiveCompanion(cultivation, id)`。
- Store Actions：`SET_ACTIVE_COMPANION` (`{ companionId }`，传 `null` 为暂撤)、`TRIGGER_COMPANION_ASSIST` (`{}`)。
- `state.stats` 新增 `companionAssists: 0`（记入存档与终幕）。

### 5.2 第四门心法、新丹药佩饰与 12 敌战斗（`cultivation.js`, `inventory.js`, `crafting.js`, `combat.js`）

- **第四门被动心法**：`heart-spring`（`青木回春诀`, `tag: '回春'`, `note: '战中每秒回血二点，服丹回复增三成。'`）：`hpRegenPerSec: 2`, `pillBonusMult: 1.30`，由支线 11《幽谷采药》解锁。
- **三件新物品与新丹方**：
  - `red_lotus`（`九叶赤莲`, 材料, stack 10）
  - `jiuzhuan_pill`（`九转凝气丹`, 丹药, stack 5；服用永久增加 `+15` 气血上限、`+15` 灵气上限并加 `+100` 灵元！配方 `craft-jiuzhuan`：`炼九转丹` = `red_lotus ×1 + herb ×2 + cold_stone ×1`）
  - `star_pendant`（`星辉佩`, 佩饰, `equip: 'heart'`, `discount: 3`, `dashCdrPct: 15`，踏影冷却缩减 15%，由支线 12《断桥听琴》所赠）
- **新增 2 名敌人（共 12 套 `ENEMY_PRESETS`）**：
  - `venom-toad`（`碧瘴毒蟾`, `310 HP`, `spriteKey: 'enemyToad'`）：吐出持续 `5.5s` 的地面毒潭（`hazards: [{ id, kind: 'venom', x, y, radius, remaining }]`，在 `renderGround` 绘制于脚下，踩入持续扣血）+ 毒舌直线突刺 + 跃起震地圆环。
  - `shadow-assassin`（`幽影剑客`, `330 HP`, `spriteKey: 'enemyAssassin'`）：夜半断桥伏击；支持**瞬移至玩家背后**（`shadow_blink` 事件生成暗影残影 + `0.55s` 疾斩红线）+ 五向暗镖扇射 + 高频连击。
- 战斗快照扩展：`player.companionId`, `player.companionCooldown`, `player.companionMaxCooldown`, `hazards[]`；新增事件：`companion_assist`, `shadow_blink`, `venom_tick`。

### 5.3 古琴五音四拍共鸣谜题与活态城镇闲谈（`src/core/quests/**`, `chapter1.js`, `state.js`）

- **古琴五音谜题（`START_ZITHER` / `ZITHER_NOTE` / `CLOSE_ZITHER`）**：
  - `ZITHER_NOTES = ['宫', '商', '角', '徵', '羽']`（索引 `0..4`，按键 `1`–`5`）。
  - `chapter1.js` 导出 `createZitherSession(state)` 与 `resolveZitherNote(state, noteIndex)`：共 `2` 段 4 拍曲谱（第 1 段 `[0, 2, 3, 4]` 宫角徵羽、第 2 段 `[4, 3, 2, 1]` 羽徵角商），按错仅重置当段不卡死；2 段全通授 `星辉佩` + `+40 XP` 并开启夜半断桥 `shadow-assassin` 伏击战！
  - `state.zither` 与 `openPanel: 'zither'`。
- **活态城镇闲谈（`getAmbientChatter(sceneId, clock)`）**：
  - `chapter1.js` 导出 `getAmbientChatter(sceneId, clock)` -> 返回 `Array<{ hotspotId, line }>`（每条 `<= 14` 字，随晨/午/暮/夜变化，零剧透、零禁用词）。
- **支线 11–12、19 人物志与 12 印记终幕**：
  - **支线 11《幽谷采药》**：`medicinal-valley` 访隐世药叟 -> 战/取 `venom-toad` 守卫的 `九叶赤莲` -> 解锁 `heart-spring` 心法与 `craft-jiuzhuan` 丹方！
  - **支线 12《断桥听琴》**：`moon-bridge`（暮/夜）访断桥琴修 -> 古琴四拍共鸣谜题 -> 夜半击退 `shadow-assassin` -> 获 `星辉佩`！
  - `getNpcCodex(state)` 扩展至 **19 名已遇 NPC**（`+valleyHermit`, `+zitherCultivator`），并对可邀同道附带 `companionId` / `companionUnlocked` / `companionActive` 字段供 UI 渲染「邀同道 / 暂撤」。
  - `buildEpilogue(state)` 输出 `12` 枚支线印记、`combatStats.companionAssists` 与同道同行羁绊记述。

---

## 6. Three.js 引擎与表现升级契约 v5（`src/engine/**` & `src/main.js`）

1. **Wave 4 四项精修必改**：
   - **Boss 二阶段 2:1 地面透视椭圆**：`safe-ring` 与外圈赤潮警示改为 `ry = rx * 0.54` 透视椭圆并裁切于洞壁线 `y >= 342` 以下，严禁攀上瀑布墙面；
   - **飘字深墨描边**：所有战斗飘字添加 `3px` `#120a0d` 粗描边，在深色 Boss 铠甲上清晰锐利；
   - **玄冰古傀气泡抬高**：`secret-guardian` 非战探索 `promptOffsetY` 提高 `+28px`，完全避开冰冠顶环；
   - **三关演武清场**：`combat.mode === 'gauntlet'` 激活时让 `arena-master` 退至场边或暂隐。
2. **16 场景校准、同道助战特效与活态闲谈**：
   - 校准 `medicinal-valley` 与 `moon-bridge`（16/16 A* 可达、`>=80px` 反反弹）、渲染 `props-wave5.webp`、`npcs-wave5.webp`、`enemyToad`（毒潭在 `renderGround`）与 `enemyAssassin`（暗影瞬移残影）。
   - `Q` 键触发 `TRIGGER_COMPANION_ASSIST` 并播放同道登场闪影 + 剑气/镇水护阵/灵雾特效与号角音效。
   - 城镇 NPC 每 `9–13s` 轻浮 1 条 `<=14` 字闲谈气泡（进入对白/面板/战斗立即清空），并增加 `audio.playZitherNote(idx)` 五声音阶古琴音（`C4/D4/E4/G4/A4`）与山谷/断桥萤火氛围。
- `bridge` 新增：`playZitherNote(idx)`, `getCompanions()`, `requestCompanionAssist()`。

---

## 7. UI 扩展与 Wave 5 `data-testid` 增量表（`src/ui/**`）

1. **Wave 4 两项 UI 精修必改**：
   - `worldmap-legend` 使用高对比度彩色微章匹配 `[主]`/`[支]`/`[夜]`/`[险]` 节点印记，16 场景舆图并集保持 `< 34%`；
   - `panel-forge` 右侧展示明确**淬炼前后数值对比 `[data-testid="forge-stat-diff"]`**（如 `气血 100 → 115`、`省气 4 → 5`）。
2. **Wave 5 新增控件与 `data-testid`**（保留全部 v1–v4 `data-testid`）：

| 模块 | 新增 `data-testid` |
| --- | --- |
| 底部单行快捷栏 | `hud-companion-slot`（`Q` 同道助战，含冷却遮罩与技能名，单行不换行！） |
| 行记人物志 | `journal-companion-btn`（在已解锁同道详情页切换「邀同道 / 暂撤」） |
| 修行第四心法 | `cultivation-heart-heart-spring`（青木回春诀，面板保持 `<= 65vh`） |
| 铁匠淬器对比 | `forge-stat-diff`（明确前后数值增幅对比） |
| 古琴五音谜题 | `panel-zither`, `zither-pattern`, `zither-note-0`, `zither-note-1`, `zither-note-2`, `zither-note-3`, `zither-note-4`, `zither-close`（支持 `1–5` 快捷键并调用 `bridge.playZitherNote(i)`） |
| 终幕十二支线 | `epilogue-side-badges` 适配 6×2 十二支线印记格 + 同道同行羁绊记述 |

---

## 9. Wave 6 终极精修增量契约（Contract v6）

Wave 6 在保持 v1–v5 全部接口 100% 向后兼容的前提下，追加以下 6 项收官升级：

### 9.1 `public/assets/manifest.json` v6（~62 资产）
- `"version": 6`
- 无缝精修 `public/assets/scenes/moon-bridge.webp`（`1280×720` RGB，消除中河水色接缝，保持原步行广场坐标不变）。
- 新增 3 张 `512×512` 精绘角色半身肖像（写入 `manifest.portraits`，由 `@art-assets-2` 绘制、`@art-assets` 合入）：
  - `portraits.rival`: `"assets/portraits/rival.webp"`（陆沉舟）
  - `portraits.zither`: `"assets/portraits/zither.webp"`（断桥琴修）
  - `portraits.hermit`: `"assets/portraits/hermit.webp"`（隐世药叟）
- `src/ui/helpers.js` 的 `createNpcPortrait` 优先读取 `manifest.portraits` 精绘肖像（`rivalNpc -> rival`、`zitherCultivator -> zither`、`valleyHermit -> hermit`、`master -> master`），未配置时平滑回退精灵裁切。

### 9.2 八枚里程碑印记（`SEALS` · `src/core/cultivation.js` & `state.js`）
- 导出常量 `SEALS`（8 枚，全部满足 `name <= 6`, `tag <= 4`, `note <= 25`）与 `evaluateSeals(state)`：
  1. `first-edge`（`初试锋芒`, `首课`）：完成庭院首课切磋
  2. `gauntlet-champ`（`三关折桂`, `演武`）：通关传法书院三关演武
  3. `tide-calmer`（`镇水安澜`, `平患`）：击败雾潭妖将平定水患
  4. `valley-elixir`（`幽谷丹成`, `丹道`）：完成幽谷采药
  5. `bridge-chime`（`断桥知音`, `琴心`）：完成断桥古琴共鸣
  6. `grotto-breaker`（`秘窟破冰`, `秘窟`）：击败玄冰古傀取太虚灵玉
  7. `bond-assist`（`同道并肩`, `同道`）：战中发动至少 1 次同道助战
  8. `challenge-master`（`险途无双`, `险途`）：在问道险途模式下获胜至少 1 场
- 状态字段：`state.seals: string[]`、`state.recentSeal: { id, name, tag, seq } | null`（持久化于存档并支持 v5->v6 迁移与读档严格回滚）。
- `buildEpilogue(state)` 追加 `seals`（已解锁印记列表与总数 `8`）。

### 9.3 渡舟甲板因果终战——第 13 敌 `ferry-remnant`（`江雾残煞`）
- `src/core/combat.js` 新增 `ENEMY_PRESETS['ferry-remnant']`（`江雾残煞`, `260 HP`, `maxShield: 35`, `spriteKey: 'enemySerpent'`, `tint: 'remnant'`，快发水箭三连 + 雾环震荡 + 潮涌突袭）。
- `story.ferry.remnantDefeated: boolean`（默认 `false`）：
  - 若玩家已平定雾潭（`story.mistCave.bossDefeated`），在 `ferry-deck` 向 `deck-captain` 下令扬帆仍和平启航；
  - 若玩家跳过雾潭直赴登舟且 `!story.ferry.remnantDefeated`，下令扬帆将触发 **`ferry-remnant` 甲板突袭战**（`mode: 'encounter'`）！战胜后置 `story.ferry.remnantDefeated = true`、记入行记与终幕并立即解锁扬帆（战败于甲板休整零软锁）。

### 9.4 跨日破晓过渡（`state.dayTransition` & `DISMISS_DAY_TRANSITION`）
- 当历法由 `night` 跨入次日 `morning`（`初一·夜 -> 初二·晨` 或 `初二·夜 -> 初三·晨`）时自动写入：
  `state.dayTransition = { day, label: '初二 · 晨' | '初三 · 晨', line: '<=25字诗意晨语', seq }`。
- Action：`DISMISS_DAY_TRANSITION`（清空 `state.dayTransition`）。
- UI 渲染为顶部紧凑半透明漆木丝带 `[data-testid="day-transition"]`，`2.2s` 自动淡出或点击/Space/Esc/开战即隐，**绝不拦截下方画布与按钮点击、绝不突破 `<=35%` 面积红线**。

### 9.5 引擎地面裁切、水光动效与 UI 收官控件
- **引擎严格地面裁切 (`src/engine/scenes.js`, `vfx.js`, `stage.js`)**：每场景配置精确 `floorClipY`（如 `mist-cave: 344`, `academy-hall: 366`, `moon-bridge: 346`），在 WebGL2 与 Canvas 2D 两条路径中同时裁切全部 `renderGround` 预警及 `boss_phase2` 扩散光环于 `y >= floorClipY`（零越界瀑布或木门槛！）。
- **水光与灯晕 (`vfx.js`, `audio.js`)**：在水景场景（`craft-lane`, `river-pier`, `medicinal-valley`, `moon-bridge`, `ferry-deck`）叠加细腻流动水光波纹（遵循 `reducedMotion`）与暮夜柔和灯晕摇曳；跨日过渡与印记解锁配清越钟磬音效。
- **删档与键位速查 (`save.js`, `state.js`, `panels.js`)**：支持 `DELETE_SAVE { slotId }` 与设置页紧凑键位表。
- **Wave 6 新增 `data-testid`**：
  - `day-transition`（跨日破晓丝带）
  - `journal-seals`、`seal-badge-<sealId>`（行记「经历」页八枚里程碑印记条）
  - `save-delete-<slotId>`（读档页单槽删档按钮）
  - `settings-controls`（设置页紧凑操作键位速查）

---

## 10. Wave 7 终极沉浸与零瑕疵收官增量契约（Contract v7）

Wave 7 在 100% 兼容 v1–v6 的基础上完成最后 3 项像素微调与 3 项沉浸升级：

### 10.1 `public/assets/manifest.json` v7（66 资产）
- `"version": 7`
- 新增 4 张 `512×512` 精绘半身像合入 `manifest.portraits`（覆盖全部 3 位同道 + 5 位关键师长，合计 8 张 NPC 精绘肖像 + 4 张主角立绘）：
  - `portraits.steward`: `"assets/portraits/steward.webp"`（家宅长辈/老管家）
  - `portraits.storyteller`: `"assets/portraits/storyteller.webp"`（茶楼说书先生）
  - `portraits.gatherer`: `"assets/portraits/gatherer.webp"`（灵草坡采药人）
  - `portraits.shrineGuard`: `"assets/portraits/shrine-guard.webp"`（荒郊旧祠守祠老卒）
- `createNpcPortrait` 映射 `steward`/`storyteller`/`gatherer`/`shrineGuard`/`shrine-guard` 至上述精绘肖像（缺失时自动回退精灵裁切）。

### 10.2 五关宗师演武（`mode: 'master-gauntlet'`）与第九枚印记（`gauntlet-master`）
- `src/core/combat.js` 新增常量 `MASTER_GAUNTLET_WAVES = ['wolf', 'rogue', 'golem', 'serpent', 'rival']` 与 `mode: 'master-gauntlet'`（`totalWaves: 5`，`maxGauntletWave` 最高记至 `5`，每波间隔 `1.4s` 回复 `+30 HP / +35 Qi`，非致命）。
- `src/core/cultivation.js` 的 `SEALS` 扩至 **9 枚**：新增第 9 枚 `gauntlet-master`（`宗师演武`, `tag: '宗师'`, `note: '连破传法书院五关宗师演武。'`，判定 `Boolean(story.academy?.masterGauntletCleared) || (stats.maxGauntletWave || 0) >= 5`）。
- 传法书院 `arena-master` 在通关 `三关演武` 后解锁 `五关宗师演武`（胜出赠 `玄灵露` + `灵石 ×8` + 第 9 枚印记）；`epilogue.seals.total = 9`，行记 `journal-seals` 改为对称 `3×3` 九宫格。
- **世界响应式后期对白**：
  - `tea-house` `storyteller`：平雾潭/破秘窟/破三关任一完成后新增 `听新段子` 选项，依玩家实绩赞颂亲历功业；
  - `courtyard` `master` 与 `family-hall` `steward`：对炼气三层、雾潭平患、太虚灵玉/演武金牌给出动态回应（严格 `<=6/4/8/25` 字、零禁用词）。

### 10.3 同道助战半身立绘切入（`companion-cutin`）与 3 项像素精修
- **同道助战切入 (`ui.showCompanionCutIn`)**：发动 `Q` 同道助战（`companion_assist` 事件）时，于画面左侧滑入非阻塞漆木微章 `[data-testid="companion-cutin"]`（`0.95s` 自动隐去，展示该同道 `512×512` 精绘肖像 + 绝技名 `流云掠影`/`镇水护阵`/`灵雾回春`，`pointer-events: none`，`reducedMotion` 兼容，面积 `< 3%`）。
- **最后 3 项像素精修**：
  1. `.ui-hud__enemy-shield` 高度提升至 `15px`（`line-height: 15px`），消除 `雾盾 15/35` 底部 1px 裁切；
  2. `.ui-settings__controls` 改为 `column-gap: 22px` + 定宽 `54px` 键帽左对齐贴靠文案，左右两栏格式塔视觉分组清晰；
  3. `ferry-deck` 水面波光严格限制于栏杆外开阔江面（`x: 195..1075, y: 18..152`），不越界左桅杆或右舷阶梯；`academy-hall` 预载 `enemySerpent` 与 `enemyRival` 支撑五关演武。

---

## 11. Wave 8 物件得有去处硬契约（Grounded Props Architectural Rule · 纲领 §3）

严格落实《全游戏美术设计纲领》第三节**「物件得有去处」**——*每个物件必须回答谁在用、什么承托它、玩家靠哪边操作、用完后去哪里，严禁拿空地当库房*：

### 11.1 机械硬约束（由 `tests/verify-static.mjs` 自动拦截阻断）
1. **零空地散落贴纸铁律**：`src/engine/scenes.js` 中全部 16 个场景的**每一个 `kind: 'prop'` 交互点**，均必须同时声明：
   - `hasPaintedArt: true`（道具与其物理/自然承托结构已原生绘入 1280×720 场景底图，**禁止在运行时叠加空地贴纸精灵**）；
   - 非空语义承托字段 `supportType: string`（如 `'veranda-cabinet'`, `'masonry-hearth'`, `'maple-stone-seat'`, `'library-desk'`, `'embedded-pedestal'`, `'wall-eave-pillar'`, `'spring-basin'`, `'moss-cliff-soil'`, `'rock-niche-pedestal'`, `'lakeside-stone-table'`, `'obsidian-dais'`, `'crystal-pedestal'`, `'hall-table'`, `'hall-counter'`, `'market-stall'`, `'slope-moss'`, `'grove-stele'`, `'grove-root'`, `'shrine-pedestal'`, `'cave-floor-crystal'`, `'pier-deck'`, `'ferry-rail'` 等）。
2. **中场净空与动效分离**：
   - `courtyard` 中央莲花地砖与 `academy-hall` 演武场中央保持 **100% 净空**，专供切磋与三/五关演武；
   - `hasPaintedArt: true` 的物件改由 `src/engine/vfx.js` 提供细腻就地状态微效（丹炉余火烟缕、未采灵莲/未开石匣与玉匣灵光并在采集/开启后熄灭、枫下蒲团清风灵点、旧祠三灯亮灭光晕），绝不重绘整块贴纸覆盖原画。
3. **资源清单洁净**：若底图重绘后不再需要旧散落贴纸图集（`props-ext`/`props-wave4`/`props-wave5`），须同步清理 `public/assets/manifest.json`（升至 `version: 8` 或保持与磁盘 100% 一致、零缺失、零孤儿文件），并由 `tools/build-offline.mjs` 全量校验。

### 11.2 八张重绘场景 × 十一处落地承托基准

| 场景文件 | 交互点 `hotspotId` | 必选承托结构 (`supportType`) | 空间落位要求 |
| --- | --- | --- | --- |
| `courtyard.webp` / `courtyard-day.webp` | `chest`（家匣） | `veranda-cabinet`（西廊墙柱下红木低柜） | 贴左廊柱墙根（`x≈120..215, y≈445..500`） |
| `courtyard.webp` / `courtyard-day.webp` | `alchemy-stove`（庭院丹炉） | `masonry-hearth`（西北石栏转角砖石炉灶带柴架） | 贴西北栏角（`x≈300..395, y≈352..404`） |
| `courtyard.webp` / `courtyard-day.webp` | `meditation-mat`（蒲团吐纳） | `maple-stone-seat`（东侧红枫石灯下石座蒲团） | 靠右侧枫下（`x≈1085..1175, y≈428..490`），中庭全空 |
| `academy-hall.webp` | `lore-desk`（残卷书案） | `library-desk`（左侧书架前红木长案带凳） | 贴左书架（`x≈335..445, y≈366..428`） |
| `academy-hall.webp` | `bronze-dummy`（演武铜人） | `embedded-pedestal`（右侧兵器廊边八角嵌地石铜座） | 靠右兵器廊边（`x≈1015..1090, y≈382..465`），演武场全空 |
| `south-street.webp` | `noticeboard`（街口告示） | `wall-eave-pillar`（北巷口墙根瓦檐双柱告示栏） | 贴北巷墙根（`x≈505..578, y≈275..345`），零贴字 |
| `medicinal-valley.webp` | `herb-pool`（灵泉药鼎） | `spring-basin`（北侧灵泉石栏嵌式汲水石槽与木勺） | 紧贴灵泉北栏（`x≈545..635, y≈352..386`），禁放空地 |
| `medicinal-valley.webp` | `rare-herb-node`（九叶赤莲） | `moss-cliff-soil`（右侧石栏后湿润青苔崖土花床） | 扎根真实崖土青苔（`x≈1045..1130, y≈335..382`），禁长石板 |
| `cliff-pavilion.webp` | `cliff-chest`（崖畔石匣） | `rock-niche-pedestal`（右松崖石龛石台） | 嵌于右崖松岩（`x≈1075..1160, y≈374..428`） |
| `moon-bridge.webp` | `zither-stone`（古琴青石台） | `lakeside-stone-table`（西北柳岸石栏边临水琴台石凳） | 贴西北柳栏（`x≈375..475, y≈360..425`），月色同光 |
| `hidden-grotto.webp` | `spirit-altar`（灵脉古坛） | `obsidian-dais`（北侧既有黑曜石悬浮莲台） | 复用原画石坛，零双坛叠贴 |
| `hidden-grotto.webp` | `jade-reliquary`（太虚玉匣） | `crystal-pedestal`（右晶簇旁紫脉雕石供台） | 托于晶石供台（`x≈925..995, y≈376..430`） |

---

## 12. 构建、测试与离线交付命令

- `npm test`：运行 `node --test tests/*.test.js`（零磁盘写入）
- `npm run build`：Vite 生产构建至 `dist/`（语义分包，0 errors / 0 warnings）
- `npm run offline`：打包全部 JS/CSS + 全部 `public/assets/**` 文件为自包含单文件 `output/第一章试玩.html`（校验 `manifest.json` 全量引用完整性与零外部链接）
