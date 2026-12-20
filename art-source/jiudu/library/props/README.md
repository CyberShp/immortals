# 旧渡 · D 版场景图块

从 [index.json](index.json) 按 `id` 取图。第一幕共 112 件透明图块和 9 种地表。适配 1672 × 941 的正交斜俯视画面，成年人物基准高 150 像素。固定看见正立面和少量顶面，屏幕上方较远。横版吊桥另用 B。

| 图集                             | 用途               | 典型组合                                                       |
| -------------------------------- | ------------------ | -------------------------------------------------------------- |
| [noodles.webp](noodles.webp)     | 山村面铺           | 客堂摆方桌和长凳，面碗归桌面，备餐间放碗柜和面案               |
| [market.webp](market.webp)       | 旧渡街市与药铺     | 药柜靠后墙，称量台放天平，药包从台面交给客人                   |
| [harbor.webp](harbor.webp)       | 货棚、码头与船     | 药箱验封前后替换，跳板接船舷，缆绳在系缆桩旁                   |
| [garden.webp](garden.webp)       | 后院、山道与芦苇滩 | 水井旁放桶，柴捆收在檐下，芦苇长在水陆交界                     |
| [buildings.webp](buildings.webp) | 建筑与通路         | 亭、棚、门楼、墙垛、柱础、台阶、桥、水车等                     |
| [story.webp](story.webp)         | 剧情与随身物件     | 收货簿归药铺，船票随身，泥雨神供在舱内                         |
| [tide.webp](tide.webp)           | 逆潮与剧情补件     | 蛟首、蛟背、蛟尾分开出水。白浪遮船脚，水花随篙尖               |
| [ground.webp](ground.webp)       | 道路与地面         | 方石板、野草、黄土路、溪水、河滩石、湿土、客堂木板、青砖、甲板 |

## 取图和摆放

- `file` 相对本目录。用 `x, y, w, h` 截取图集，左上为原点。透明件的取样框含四边各 4 像素的透明余量。读取索引时保留这圈边。
- `anchor` 是取样框内的底边中心，落在最后一个可见像素行的下沿。桌面物件把这个点放在桌板上。灯笼等优先用 `mount` 对齐挂点。`display` 是建议显示宽高，游戏镜头改变时整场统一缩放。
- `surface` 指明承托它的对象，`placement` 写明具体用途。挂招、提灯、背篓随所属对象移动。登船时把包袱绑回人物，把绳梯留在船舷边。交接后移除原物。带 `replaces` 的图块和被替换项二选一。
- `coins` 是成串铜钱的图标。开场需要明确数钱时，把 `single-coin` 独立画六次。剧情数值由游戏状态提供。船期和账页文字由界面层显示。
- 单体门脸适合街边或远景。可进入主铺保留门洞、室内、后巷与前檐分层。桥面和台阶单设行走区，必要时按遮挡轮廓另外分出前栏。只用柱脚、桌脚等实际占地点拦人。图集本身不含碰撞或可玩场景。

已加载 [player.js](../player.js) 后，可用下列方式画一张桌子。示例中 `props` 是索引对象，`images` 按文件名存放已解码图集。

```js
const table = props.items.find((p) => p.id === 'table');
Jiudu.draw(
  ctx,
  images[table.file],
  table,
  820,
  540,
  0,
  table.display[0] / table.w,
);
```

`ground.webp` 使用实心取样区。地表在世界坐标中按行列交错镜像，使相邻两块沿共用边衔接。每块 180 × 144，方石板为 4 × 4，单格 45 × 36。相机移动时保持世界网格起点不变。不同材质之间另用岸线、草丛或路沿收口。

```js
function drawTile(ctx, image, p, col, row) {
  const [w, h] = p.display;
  const xFlip = col & 1;
  const yFlip = row & 1;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate((col + xFlip) * w, (row + yFlip) * h);
  ctx.scale(xFlip ? -1 : 1, yFlip ? -1 : 1);
  ctx.drawImage(image, p.x, p.y, p.w, p.h, 0, 0, w, h);
  ctx.restore();
}
```

## 续画和验收

使用 [D 画面](../../reference/D.png) 作为画风与机位参考，同名 [prompts](prompts/) 文件保留本批生成提示词。每批 4 × 4 件，独立透明底。生成稿经连通域定位，透明度至少 100 的像素保留并转为实心，剔除透明杂边，按脚点登记，原色无损 WebP 打包。地表单独生成 3 × 3 满铺稿，在每格内部取样。提示词能继续同类制作，已发布图集才是本版取图依据。

[verify.cjs](verify.cjs) 在可用 Node.js 与 sharp 的环境中运行 `node verify.cjs`，逐像素检查透明余量、实心地表、脚点、空格、越界、重叠、残留、重复编号与替换关系。结果可对照 [transparency.json](transparency.json) 中的每图哈希。运行游戏本身无需 sharp。

新增图块还需放到实际场景验看。沿门、桥、台阶前后走一次，检查脚底、遮挡顺序和通行范围。再看人物手持物是否跟手，以及货物是否都能说明由谁放在何处。
