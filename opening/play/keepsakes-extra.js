// 其余九户（family 1, 2, 3, 4, 5, 7, 8, 9, 10）共 36 组清晨延续信物。
// 坐标均在 1672x941 逻辑画布内，落在各自背景的柜台/案台/石栏/货棚台面上，
// 并严格满足 dSpawn >= 55px、dNpc >= 55px、dExit >= 45px。

const ink = '#2a161e',
  honey = '#ffc766',
  ivory = '#fff1bf',
  red = '#d62324',
  jade = '#5d8a68',
  paper = '#efe2c0',
  water = '#66c7d4';

function shadow(c, x, y, rx, ry) {
  c.fillStyle = '#2d1a2460';
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

export function extraHouseholdKeepsakes(save, makeCanvas, paint) {
  const { family, a, b } = save;
  const done = !!save.state?.done;
  const items = [];

  function addItem(w, h, x, y, order, drawFn) {
    const canvas = makeCanvas(w, h);
    drawFn(canvas.getContext('2d'));
    items.push({ canvas, x, y, order });
  }

  switch (family) {
    case 1: { // 茶铺（depot.webp 台面 y ≈ 442..456）
      if (a === 0 && b === 0) {
        addItem(88, 66, 468, 444, 502, (c) => {
          shadow(c, 44, 54, 34, 8);
          paint(c, 'M10 26 H50 L46 52 H14 Z', '#9e6a3c', ink, 2);
          paint(c, 'M12 28 Q30 16 48 28 Z', jade, ink, 1.4);
          paint(c, 'M58 26 H78 V52 H58 Z', '#6b8085', ink, 1.8);
          if (done) paint(c, 'M56 22 H80 V28 H56 Z', red, ink, 1.4);
          else paint(c, 'M56 12 L80 12 L68 28 Z', paper, ink, 1.4);
        });
      } else if (a === 0 && b === 1) {
        addItem(92, 66, 546, 444, 504, (c) => {
          shadow(c, 46, 54, 36, 8);
          const cols = ['#d94d3b', '#e6b85c', jade];
          cols.forEach((col, i) => {
            const x = 14 + i * (done ? 18 : 22);
            paint(c, `M${x} 24 H${x + 18} V50 H${x} Z`, '#c9a66b', ink, 1.6);
            paint(c, `M${x + 4} 28 H${x + 14} V46 H${x + 4} Z`, col, ink, 1);
          });
          if (done) paint(c, 'M12 36 H70', null, honey, 3);
        });
      } else if (a === 1 && b === 0) {
        addItem(86, 66, 1036, 452, 512, (c) => {
          shadow(c, 43, 54, 32, 8);
          paint(c, 'M10 26 H44 L40 52 H14 Z', '#9e6a3c', ink, 2);
          paint(c, 'M54 34 H76 Q74 52 65 52 Q56 52 54 34 Z', paper, ink, 1.6);
          if (done) paint(c, 'M57 38 H73', null, jade, 3);
        });
      } else {
        addItem(96, 62, 1046, 452, 510, (c) => {
          shadow(c, 48, 50, 38, 7);
          paint(c, 'M8 32 H88 V40 H8 Z', '#8f5934', ink, 1.8);
          const cols = ['#d94d3b', '#e6b85c', jade];
          cols.forEach((col, i) => {
            const y = done ? 16 : 20 + (i % 2) * 4;
            paint(c, `M${16 + i * 24} ${y} H${34 + i * 24} V32 H${16 + i * 24} Z`, col, ink, 1.4);
          });
          if (done) paint(c, 'M12 18 H84', null, ivory, 2);
        });
      }
      break;
    }
    case 2: { // 山上家人（trail.webp 石栏沿）
      if (a === 0 && b === 0) {
        addItem(96, 66, 686, 430, 480, (c) => {
          shadow(c, 48, 54, 38, 8);
          paint(c, 'M12 14 H84 V22 H12 Z', '#6b8c47', ink, 1.8);
          for (let i = 0; i < 3; i++) {
            const x = 18 + i * 24;
            paint(c, `M${x} 36 H${x + 18} Q${x + 16} 52 ${x + 9} 52 Q${x + 2} 52 ${x} 36 Z`, paper, ink, 1.4);
          }
          if (done) paint(c, 'M68 40 H80', null, water, 3);
          paint(c, 'M36 6 H56 V16 H36 Z', '#d79e54', ink, 1.4);
        });
      } else if (a === 0 && b === 1) {
        addItem(94, 66, 776, 432, 486, (c) => {
          shadow(c, 47, 54, 36, 8);
          paint(c, 'M10 18 H84 V28 H10 Z', '#6b8c47', ink, 1.8);
          const lx = done ? 66 : 36;
          const ly = done ? 46 : 22;
          paint(c, `M${lx} ${ly} Q${lx + 10} ${ly - 8} ${lx + 18} ${ly} Q${lx + 8} ${ly + 8} ${lx} ${ly} Z`, '#c77c2e', ink, 1.4);
          if (done) paint(c, 'M22 28 V48', null, water, 2.6);
        });
      } else if (a === 1 && b === 0) {
        addItem(92, 68, 548, 434, 492, (c) => {
          shadow(c, 46, 56, 36, 8);
          paint(c, 'M14 14 H34 V48 H14 Z', '#ffdc8a', '#6b3b28', 2);
          paint(c, 'M58 18 H80 V44 H58 Z', '#d79e54', ink, 1.8);
          paint(c, 'M34 30 H58', null, done ? honey : '#9c7840', done ? 4 : 1.5);
          if (done) paint(c, 'M64 24 H76', null, ivory, 3);
        });
      } else {
        addItem(90, 64, 986, 438, 498, (c) => {
          shadow(c, 45, 52, 34, 8);
          paint(c, 'M10 12 H80 V52 H10 Z', '#4c5e61', ink, 2);
          paint(c, 'M36 16 Q46 32 38 48 L48 48 Q56 32 46 16 Z', done ? jade : '#233033', ink, 1.2);
          if (done) paint(c, 'M40 24 L52 38', null, '#c8e09e', 2.4);
        });
      }
      break;
    }
    case 3: { // 百家饭（yard.webp 远离出生点与中门出口）
      if (a === 0 && b === 0) {
        addItem(100, 62, 126, 436, 444, (c) => {
          shadow(c, 50, 50, 40, 7);
          if (done) {
            paint(c, 'M10 22 H90 V48 H10 Z', '#d7b56b', ink, 1.8);
            paint(c, 'M16 30 H84 M16 40 H84', null, '#8f6a34', 1.4);
            paint(c, 'M20 12 H36 V22 H20 Z M40 12 H56 V22 H40 Z', '#5e4535', ink, 1.4);
          } else {
            paint(c, 'M12 28 H56 V48 H12 Z', '#c9a66b', ink, 1.8);
            paint(c, 'M18 32 H50', null, ivory, 1.6);
          }
        });
      } else if (a === 0 && b === 1) {
        addItem(86, 66, 358, 368, 412, (c) => {
          shadow(c, 43, 54, 32, 7);
          paint(c, 'M18 16 H68 V52 H18 Z', '#9c663b', ink, 1.8);
          paint(c, 'M14 14 H72 V22 H14 Z', done ? '#e4b36a' : '#73462a', ink, 1.5);
          if (done) paint(c, 'M36 6 H50 V18 H36 Z', '#c8e09e', ink, 1.4);
        });
      } else if (a === 1 && b === 0) {
        // 移至中门右侧廊檐，避开出口 (838, 346)
        addItem(96, 72, 936, 338, 400, (c) => {
          const h = done ? 26 : 58;
          paint(c, `M12 10 H84 V${10 + h} Q48 ${h} 12 ${10 + h} Z`, '#274f82', ink, 2);
          paint(c, `M14 ${6 + h} H82`, null, honey, 2.4);
          if (done) paint(c, 'M36 16 H60', null, ivory, 3);
        });
      } else {
        addItem(94, 62, 1116, 424, 482, (c) => {
          shadow(c, 47, 50, 36, 7);
          paint(c, 'M12 30 H40 Q36 50 26 50 Q16 50 12 30 Z', paper, ink, 1.6);
          const waveY = done ? 16 : 34;
          paint(c, `M46 ${waveY} Q66 ${waveY - 12} 84 ${waveY} V50 H46 Z`, '#3a6f9c', ink, 1.6);
          if (done) paint(c, `M52 ${waveY + 8} Q66 ${waveY} 78 ${waveY + 8}`, null, ivory, 2);
        });
      }
      break;
    }
    case 4: { // 药铺（depot.webp 左侧药柜木台面 y ≈ 438..442）
      if (a === 0 && b === 0) {
        addItem(88, 66, 186, 438, 496, (c) => {
          shadow(c, 44, 54, 34, 8);
          paint(c, 'M10 16 H46 V52 H10 Z', '#9e2a2b', ink, 1.8);
          paint(c, 'M16 16 V52', null, honey, 2);
          paint(c, 'M22 24 H38 V36 H22 Z', paper, ink, 1);
          paint(c, 'M52 24 H80 V48 H52 Z', paper, ink, 1.4);
          if (done) paint(c, 'M58 34 L68 42 L74 30', null, ink, 2);
          else paint(c, 'M56 30 H76', null, '#8f9aa3', 2);
        });
      } else if (a === 0 && b === 1) {
        addItem(92, 66, 482, 438, 496, (c) => {
          shadow(c, 46, 54, 36, 8);
          paint(c, 'M12 18 H46 V52 H12 Z', '#9e2a2b', ink, 1.8);
          paint(c, 'M18 18 V52', null, honey, 2);
          paint(c, 'M24 26 H38 V38 H24 Z', paper, ink, 1);
          const dy = done ? -10 : 0;
          paint(c, `M56 ${22 + dy} H82 V${48 + dy} H56 Z`, '#ffdc8a', '#6b3b28', 1.8);
          if (done) paint(c, 'M22 34 H38', null, ivory, 2);
        });
      } else if (a === 1 && b === 0) {
        addItem(92, 66, 472, 442, 502, (c) => {
          shadow(c, 46, 54, 36, 8);
          paint(c, 'M14 20 H78 V52 H14 Z', '#b07b42', ink, 2);
          paint(c, 'M14 34 H78 M34 20 V52 M56 20 V52', null, '#694126', 1.4);
          paint(c, `M12 ${done ? 20 : 12} H80 V${done ? 28 : 20} H12 Z`, '#8f5f35', ink, 1.6);
          if (done) paint(c, 'M40 24 H52 V34 H40 Z', '#e3ae52', ink, 1.4);
        });
      } else {
        addItem(90, 66, 596, 440, 500, (c) => {
          shadow(c, 45, 54, 34, 8);
          paint(c, 'M10 24 H46 V52 H10 Z', '#b07b42', ink, 1.8);
          paint(c, 'M10 38 H46 M26 24 V52', null, '#694126', 1.4);
          const dy = done ? -12 : 0;
          paint(c, `M54 ${22 + dy} H80 V${46 + dy} H54 Z`, '#ffdc8a', '#6b3b28', 1.6);
          if (done) paint(c, 'M56 44 L76 52 M56 52 L76 44', null, '#b7c4cf', 2.4);
        });
      }
      break;
    }
    case 5: { // 碗行（kitchen.webp 案台面 y ≈ 412..416）
      if (a === 0 && b === 0) {
        addItem(96, 64, 1102, 414, 472, (c) => {
          shadow(c, 48, 52, 38, 7);
          paint(c, 'M10 18 H46 V48 H10 Z', '#8f5936', ink, 1.8);
          paint(c, 'M52 28 H86 V48 H52 Z', paper, ink, 1.4);
          if (done) paint(c, 'M58 34 Q70 28 80 42', null, red, 3);
          else paint(c, 'M58 34 L68 42', null, red, 2);
        });
      } else if (a === 0 && b === 1) {
        addItem(92, 66, 1436, 416, 476, (c) => {
          shadow(c, 46, 54, 36, 8);
          paint(c, 'M12 24 H50 L46 52 H16 Z', '#b07b42', ink, 1.8);
          const bx = done ? 58 : 66;
          paint(c, 'M56 36 H84 V50 H56 Z', paper, ink, 1.4);
          paint(c, `M${bx} 24 H${bx + 22} V36 H${bx} Z`, red, ink, 1.4);
          if (done) paint(c, 'M56 20 H84', null, honey, 2.2);
        });
      } else if (a === 1 && b === 0) {
        addItem(96, 68, 502, 412, 470, (c) => {
          shadow(c, 48, 56, 36, 8);
          for (let i = 0; i < 3; i++) {
            const ox = !done && i === 1 ? -6 : 0;
            paint(c, `M${24 + ox} ${38 - i * 9} H${62 + ox} V${47 - i * 9} H${24 + ox} Z`, paper, ink, 1.5);
          }
          if (done) paint(c, 'M68 38 H86 V48 H68 Z', '#b89f82', ink, 1.4);
          paint(c, 'M20 18 H68', null, honey, 2.6);
        });
      } else {
        addItem(94, 66, 966, 414, 472, (c) => {
          shadow(c, 47, 54, 36, 8);
          paint(c, 'M14 22 H58 L54 52 H18 Z', '#b07b42', ink, 1.8);
          paint(c, done ? 'M64 38 H86 V50 H64 Z' : 'M22 14 H54 V24 H22 Z', '#c9b26b', ink, 1.4);
          if (done) paint(c, 'M22 44 H50 V52 H22 Z', '#a89178', ink, 1.6);
        });
      }
      break;
    }
    case 7: { // 戏棚（yard.webp）
      if (a === 0 && b === 0) {
        addItem(96, 70, 972, 466, 510, (c) => {
          shadow(c, 48, 58, 36, 8);
          paint(c, 'M10 12 H86 V52 H10 Z', '#e8d7ad', ink, 2);
          const headY = done ? 18 : 34;
          paint(c, `M30 ${headY} L66 ${headY + 4} L60 44 H28 Z`, red, ink, 1.6);
          if (done) paint(c, 'M62 20 H74 V30 H62 Z', honey, ink, 1.2);
        });
      } else if (a === 0 && b === 1) {
        addItem(92, 68, 598, 444, 492, (c) => {
          paint(c, 'M12 10 H80 V58 H12 Z', '#a62c34', ink, 2);
          const bend = done ? 20 : 42;
          paint(c, `M32 22 L56 ${bend} L46 50`, null, honey, 4);
          if (done) paint(c, 'M58 24 H72', null, ivory, 2);
        });
      } else if (a === 1 && b === 0) {
        addItem(96, 62, 1168, 466, 510, (c) => {
          shadow(c, 48, 50, 38, 7);
          paint(c, 'M12 24 H44 V46 H12 Z', paper, ink, 1.6);
          paint(c, 'M54 28 H84 V46 H54 Z', paper, ink, 1.6);
          if (done) {
            paint(c, 'M10 18 L48 16 M52 22 L86 20', null, '#c77a3c', 3);
            paint(c, 'M36 10 H60 V20 H36 Z', red, ink, 1.2);
          }
        });
      } else {
        addItem(92, 62, 518, 458, 498, (c) => {
          shadow(c, 46, 50, 34, 7);
          paint(c, 'M22 26 H68 V48 H22 Z', paper, ink, 1.8);
          paint(c, done ? 'M14 14 L78 14' : 'M28 20 L62 20', null, '#c77a3c', 3.4);
          if (done) paint(c, 'M70 10 H82 V22 H70 Z', honey, ink, 1.2);
        });
      }
      break;
    }
    case 8: { // 补网（reeds.webp）
      if (a === 0 && b === 0) {
        addItem(96, 66, 566, 566, 612, (c) => {
          shadow(c, 48, 54, 38, 8);
          paint(c, 'M14 22 H62 V50 H14 Z', '#4d97b0', ink, 1.8);
          paint(c, done ? 'M22 36 H54' : 'M18 24 L58 48', null, done ? ivory : '#c2995d', 3);
          paint(c, 'M66 16 H84 V48 H66 Z', '#ffdc8a', '#6b3b28', 1.6);
        });
      } else if (a === 0 && b === 1) {
        addItem(96, 68, 722, 574, 620, (c) => {
          shadow(c, 48, 56, 36, 8);
          paint(c, 'M16 14 H32 V54 H16 Z', '#6e472d', ink, 1.8);
          paint(c, 'M40 28 H84 V52 H40 Z', '#3f8eb5', ink, 1.8);
          paint(c, done ? 'M32 42 H44' : 'M24 24 L68 48', null, '#c2995d', 3.4);
        });
      } else if (a === 1 && b === 0) {
        addItem(88, 78, 1116, 588, 636, (c) => {
          paint(c, 'M22 10 H36 V70 H22 Z', '#6f8b4a', ink, 1.8);
          for (let i = 0; i < 4; i++) paint(c, `M24 ${18 + i * 14} H34`, null, ivory, 1.8);
          const ly = done ? 48 : 18;
          paint(c, `M48 ${ly} H72 V${ly + 22} H48 Z`, '#ffdc8a', '#6b3b28', 1.6);
        });
      } else {
        addItem(96, 76, 836, 598, 646, (c) => {
          paint(c, 'M16 10 H30 V68 H16 Z', '#6f8b4a', ink, 1.8);
          const ry = done ? 46 : 20;
          paint(c, `M10 ${ry} H36 V${ry + 8} H10 Z`, '#e6b85c', ink, 1.5);
          if (done) paint(c, 'M46 42 H86 V64 H46 Z', '#8f5934', ink, 1.8);
        });
      }
      break;
    }
    case 9: { // 看铺（depot.webp 右货棚台沿 / deck-rescue.webp）
      if (a === 0 && b === 0) {
        addItem(96, 66, 1056, 462, 518, (c) => {
          shadow(c, 48, 54, 38, 8);
          paint(c, 'M14 20 H66 V52 H14 Z', '#9c663b', ink, 2);
          if (done) paint(c, 'M16 18 H64 V24 H16 Z', red, ink, 1.4);
          else paint(c, 'M70 30 H88 V50 H70 Z', jade, ink, 1.4);
        });
      } else if (a === 0 && b === 1) {
        addItem(96, 66, 1246, 462, 518, (c) => {
          shadow(c, 48, 54, 38, 8);
          paint(c, 'M16 24 H80 V52 H16 Z', '#9c663b', ink, 2);
          paint(c, done ? 'M14 20 H82 V26 H14 Z' : 'M18 14 L80 26', null, '#d9b16e', 4);
          if (done) paint(c, 'M42 26 H54 V40 H42 Z', ivory, ink, 1.4);
        });
      } else if (a === 1 && b === 0) {
        addItem(88, 64, done ? 712 : 676, 396, 444, (c) => {
          shadow(c, 44, 52, 34, 8);
          paint(c, 'M16 20 H72 V50 H16 Z', '#b07b42', ink, 2);
          paint(c, 'M22 30 H66', null, honey, 2);
        });
      } else {
        addItem(90, 64, done ? 998 : 1032, 412, 460, (c) => {
          shadow(c, 45, 52, 34, 8);
          paint(c, 'M16 22 H74 V50 H16 Z', '#9c663b', ink, 2);
          if (done) paint(c, 'M10 46 H80', null, water, 2.4);
        });
      }
      break;
    }
    case 10: { // 守泉（trail.webp）
      if (a === 0 && b === 0) {
        addItem(90, 74, 526, 486, 536, (c) => {
          shadow(c, 45, 62, 32, 8);
          paint(c, 'M12 12 H44 V50 H12 Z', '#9c683c', ink, 1.8);
          const by = done ? 18 : 44;
          paint(c, `M54 ${by} H78 V${by + 24} H54 Z`, '#7d5232', ink, 1.8);
          if (done) paint(c, `M58 ${by + 4} H74`, null, water, 3);
        });
      } else if (a === 0 && b === 1) {
        addItem(96, 66, 956, 558, 598, (c) => {
          shadow(c, 48, 54, 36, 8);
          paint(c, 'M12 18 H46 V50 H12 Z', '#9c683c', ink, 1.8);
          if (done) paint(c, 'M18 30 Q30 22 40 42', null, ivory, 2.4);
          paint(c, 'M56 34 H74 V48 H56 Z', '#e38c2b', ink, 1.4);
        });
      } else if (a === 1 && b === 0) {
        addItem(92, 68, 808, 466, 508, (c) => {
          shadow(c, 46, 56, 34, 8);
          paint(c, 'M14 14 H52 V52 H14 Z', '#9c683c', ink, 1.8);
          const bx = done ? 36 : 62;
          paint(c, `M${bx} 20 H${bx + 12} V52 H${bx} Z`, jade, ink, 1.4);
        });
      } else {
        addItem(92, 68, 888, 456, 500, (c) => {
          shadow(c, 46, 56, 34, 8);
          paint(c, 'M16 14 H58 V52 H16 Z', '#9c683c', ink, 1.8);
          paint(c, 'M64 22 H76 V52 H64 Z', jade, ink, 1.4);
          if (done) paint(c, 'M22 36 H52', null, '#c8e09e', 3);
        });
      }
      break;
    }
  }
  return items;
}
