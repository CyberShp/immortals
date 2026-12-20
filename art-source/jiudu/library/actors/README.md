# 《旧渡》第一幕 · D 版剧情动作

用 [index.json](index.json) 按角色和动作查图。8 张透明无损 WebP，23 种角色形象，32 段动作，160 帧。角色数把主角三个年龄分开算，午渡母子共用一个精灵。山村原有的多方向行走、待机和阿婆搅锅仍走 [demo](../../demo/src/) 的播放器。

| 文件     | 从上往下，每行五帧                                 |
| -------- | -------------------------------------------------- |
| village  | 阿婆和面、少年抱拳、脚夫搬箱、少年翻掌             |
| counter  | 帮工端面挪步、灶主翻账、看铺客开扇、短工吃面       |
| pier     | 短工放箱、船伙举灯、撑渡人下篙、掌柜递药           |
| crossing | 孩子看脚指物、母亲俯身、小渡船家远望、小贩展示泥像 |
| river    | 水师引水、阿澜传灯、许满仓试汤、午渡母子招手       |
| rescue   | 少年接灯、举灯、抬车、拾鞋                         |
| service  | 少年端碗、接勺、退票、递钱                         |
| years    | 中年读信、老年招呼、当年的帮工擦汗、徒弟端面收手   |

## 放进场景

每格 224 × 192，脚下中心是格内 [112, 166]。用每段的脚锚对齐地面、台阶和甲板。整段只用一个缩放值，关掉平滑。少年站高 150 像素，阿婆 148，戴斗笠的脚夫 130。人物落影由场景画。腿、栏杆、锅沿和桌边要按前后分层。

```js
// c 为 index.clips 里的一段，image 是相对于 index.json 加载的 c.file。
function drawCue(ctx, image, c, timeSeconds, footX, footY, scale = 1) {
  const tick = Math.floor(Math.max(0, timeSeconds) * c.fps);
  const frame = c.loop ? tick % c.count : Math.min(tick, c.count - 1);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(footX), Math.round(footY));
  ctx.scale(scale, scale);
  ctx.drawImage(
    image,
    c.x + frame * c.w,
    c.y,
    c.w,
    c.h,
    -c.anchor[0],
    -c.anchor[1],
    c.w,
    c.h,
  );
  ctx.restore();
}
```

均为朝右的剧情短动作。只有 `mother.pole` 可循环。帮工挪步只用于短距离出场。切到下一段或跳过剧情时，由剧情状态决定物件归属。以下帧号从 0 算起。

- 阿澜递灯到末帧仍持灯。切到 `hero.receiveLamp` 第 2 帧时，阿澜换空手姿势或切镜，避免场上出现两盏灯。再接 `hero.raiseLamp`。船伙举灯属于另一种选择。
- `hero.shoe` 第 2 帧开始自带小红鞋，收起地上的鞋。孩子左右脚有差异，镜像前核对光脚方向。
- `hero.heave` 只画人。把车把单独放在双拳位置。第 2 帧蹲最低，第 4 帧抬起。搬货短工的箱子画在所有帧里，换回空手时再把箱子交给场景。
- 接勺第 2 帧开始有勺，徒弟上桌第 3 帧起手里没碗，递钱第 4 帧起手里没钱。少年退票和端碗末帧都还拿着物件，交接时另切姿势。

## 继续画下一段

1. 先看 [D 参考](../../reference/D.png) 与 [山村实机](../../demo/play.html)。用现有同一人物的完整站姿锁定发髻、腰带、鞋、身高和朝向。新人物先定正、侧、背面，再画游戏机位。
2. [prompts](prompts/) 保存本批内置 ImageGen 的实用提示词。用透明背景，每行一个动作，逐格写清手里有什么、何时换手和脚落在哪。两张少年专表的第一张参考取自 village 第二行，第二张参考为 D。years 初稿的透明区出现灰格，另用 years-alpha 做了透明修复。
3. 在深浅底上检查头发、脚尖、手和器具最远的一帧。裁切后保留蹲下的高度差。整排等比缩放，脚底对齐，边缘用硬像素，蒸汽和水光可另画。对照 D 版老角色时注意新动作的眼睛与衣褶稍细，转场要复核。
4. 使用 Node 和已有的 sharp。将新图放在工作目录，文件名只用小写英文、数字和连字符。参照 [recipes.json](recipes.json) 写一张表的配方。每行依次是动作 ID、演员、动作名、最高帧像素高、帧率、可选参数。无特殊需要时省略最后一项，由脚底自动定中心。箱子或撑篙干扰时，用 `centers` 填每一格在整张原图中的脚心横坐标。重新出图时需重测。本批只归档透明成品、提示和配方，重新生成会有差异。

```sh
node pack.cjs /path/to/new.png /path/to/new.json /path/to/new-output
node verify.cjs --frames
```

打包器单独写入新目录，输出 WebP 和这一张的索引。复看后将新图放到本目录，合并 `clips` 到总索引，再在本目录运行第二条。若 sharp 安装在别处，用环境变量 `SHARP_MODULE` 指向已有模块路径。质检逐帧解码，检查尺寸、留白、透明通道、脚锚附近着地点、底线和段内重复帧。最后仍需按实机尺寸回放，检查脚滑、灯和勺的交接以及场景遮挡。
