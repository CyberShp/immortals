// 其余九户（family 1, 2, 3, 4, 5, 7, 8, 9, 10）共 36 段近景手势与 18 件挂具。
// 沿用 thread.js 的深紫褐墨线与蜜黄高光；所有握持手势均严格遵循
// 「袖底掌心 grip(..., false) -> 道具主体 -> 前方手指 grip(..., true)」三层夹心顺序。

const ink = '#281628',
  honey = '#ffc766',
  ivory = '#fff1bf',
  red = '#d62324',
  jade = '#5d8a68',
  paper = '#efe2c0',
  slate = '#5c6678',
  waterBlue = '#4b9aa6';

export const EXTRA_FAMILIES = [1, 2, 3, 4, 5, 7, 8, 9, 10];

export function extraFamilyIndex(family) {
  return EXTRA_FAMILIES.indexOf(family);
}

export function drawExtraGesture(c, h, kind, look, t, step, preview) {
  const { path, line, at, dot, thread, reachHand, grip, skin } = h;
  const local = kind - 12;
  const famIdx = Math.floor(local / 4);
  const slot = local % 4;
  const family = EXTRA_FAMILIES[famIdx];
  const reach = step(0, 0.22);
  const hold = step(0.18, 0.34);
  const pull = step(0.32, 0.78);
  const end = step(0.78, 1);

  // 三层夹心握持辅助：先画衣袖掌底，再画道具，最后画扣在道具正面的手指。
  function holdWithSleeve(gx, gy, gr, drawProp) {
    at(gx, gy, gr, () => grip(skin, hold, false));
    drawProp();
    at(gx, gy, gr, () => grip(skin, hold, true));
  }

  function drawPropIcon(f, s) {
    switch (f) {
      case 1:
        if (s === 0) {
          line('M-34 -16 L24 18', '#495264', 5);
          line('M-34 16 L24 -18', '#8996aa', 4);
          dot(-36, -18, 8, 6, honey);
          dot(-36, 18, 8, 6, honey);
          dot(-4, 0, 3.5, 3.5, ivory);
        } else if (s === 1) {
          path('M-26 -10 Q0 -26 26 -10 Q30 14 0 22 Q-30 14 -26 -10 Z', null, '#c99352', 6);
          path('M-18 -6 Q0 -16 18 -6 Q20 10 0 14 Q-20 10 -18 -6 Z', null, ivory, 2);
        } else if (s === 2) {
          path('M-20 -10 Q0 -22 20 -10 L24 18 Q0 28 -24 18 Z', '#b55138', ink, 2);
          line('M-12 -10 H12', honey, 3);
          dot(0, 6, 7, 7, honey);
          dot(0, 6, 2.5, 2.5, ink);
        } else {
          for (let i = 0; i < 3; i++) {
            const x = -28 + i * 28;
            path(`M${x - 10} -18 H${x + 10} V18 H${x - 10} Z`, ['#d94d3b', '#e6b85c', jade][i], ink, 1.8);
            line(`M${x} -12 V12`, ivory, 2);
          }
        }
        break;
      case 2:
        if (s === 0) {
          path('M-28 -6 H28 Q24 22 0 22 Q-24 22 -28 -6 Z', paper, ink, 2);
          line('M-22 2 Q0 8 22 2', '#3a728a', 2.6);
          dot(0, -18, 5, 6, '#9fe8f2');
        } else if (s === 1) {
          path('M-16 -14 H16 L12 20 H-12 Z', '#ffdc8a', '#6b3b28', 2.4);
          line('M0 -14 V20 M-14 3 H14', '#4f2822', 1.8);
          path('M-20 -18 H20 V-12 H-20 Z', '#5b342b', ink, 1.6);
        } else if (s === 2) {
          path('M-30 16 H30 V24 H-30 Z', '#6b432c', ink, 1.8);
          dot(0, -6, 18, 18, '#d79e54');
          dot(0, -6, 13, 13, '#ffe7ac');
        } else {
          path('M-28 -8 L24 -18 L30 18 L-24 24 Z', '#4c6166', ink, 2);
          dot(-4, -2, 12, 12, '#d79e54');
          line('M-20 -10 L18 -14', honey, 2);
        }
        break;
      case 3:
        if (s === 0) {
          for (let i = -1; i <= 1; i++) {
            line(`M-32 ${i * 11} H32`, i === 0 ? '#d7b56b' : '#799953', 5);
            line(`M${i * 18} -20 V20`, '#e5cc80', 4);
          }
        } else if (s === 1) {
          path('M-30 -20 H30 V16 Q0 2 0 18 Q-15 6 -30 16 Z', '#2b5485', ink, 2);
          line('M16 -22 V24', '#d7a158', 4);
          dot(16, 0, 6, 6, honey);
        } else {
          path('M-28 -4 H28 Q22 20 0 20 Q-22 20 -28 -4 Z', paper, ink, 2);
          line('M-20 2 H20', '#3a6f9c', 2.4);
          dot(s === 2 ? -10 : 12, -14, 7, 7, honey);
          line(`M${s === 2 ? -4 : 6} -14 H${s === 2 ? 12 : -10}`, honey, 3.2);
        }
        break;
      case 4:
        if (s === 0) {
          path('M-22 -22 H22 V22 H-22 Z', '#9e2a2b', ink, 2);
          line('M-14 -22 V22', honey, 2.2);
          path('M-6 -10 H12 V2 H-6 Z', paper, ink, 1.2);
        } else if (s === 1) {
          path('M-28 -10 H28 V20 H-28 Z', '#b07b42', ink, 2);
          line('M-28 0 H28 M-12 -10 V20 M12 -10 V20', '#694126', 2);
          line('M-14 -10 Q0 -26 14 -10', '#5b342b', 3);
        } else if (s === 2) {
          dot(-16, 0, 10, 10, '#e3ae52');
          dot(-16, 0, 4, 4, ink);
          line('M-6 0 H28 M18 0 V10 M26 0 V8', '#e3ae52', 4);
          thread('M-24 -6 Q-34 -18 -20 -22');
        } else {
          path('M-20 12 Q0 24 20 12 L16 20 H-16 Z', '#5e3d35', ink, 1.8);
          dot(0, -6, 10, 16, '#ff9f40');
          dot(0, -4, 5, 9, ivory);
        }
        break;
      case 5:
        if (s === 0) {
          line('M-30 20 L22 -18', '#8c4b2c', 6);
          path('M18 -20 L34 -24 L26 -10 Z', red, ink, 1.6);
        } else if (s === 1) {
          path('M-28 -8 H28 Q24 20 0 20 Q-24 20 -28 -8 Z', '#b89f82', ink, 2);
          line('M-20 -2 H20', '#e3d0b5', 2);
        } else if (s === 2) {
          path('M-14 -20 H14 V6 H-14 Z', '#8f5936', ink, 2);
          path('M-20 6 H20 V18 H-20 Z', red, ink, 2);
          dot(0, 12, 6, 6, honey);
        } else {
          line('M-28 20 L18 -14', '#9e683d', 6);
          path('M14 -16 L32 -22 L22 -6 Z', '#b7c4cf', ink, 1.8);
        }
        break;
      case 7:
        if (s === 0) {
          path('M-24 14 L-6 -12 L22 -10 L14 8 L-2 10 L-8 24 Z', '#cf4832', ink, 2);
          dot(-4, 0, 5, 5, honey);
        } else if (s === 1) {
          line('M-32 -8 L26 2', '#b86832', 4);
          line('M-30 12 L28 18', '#d48d4a', 4);
          dot(0, 4, 8, 5, '#e8dcc0');
        } else if (s === 2) {
          for (let i = -1; i <= 1; i++) {
            dot(i * 14, i === 0 ? 4 : -2, 10, 10, '#e3ae48');
            dot(i * 14, i === 0 ? 4 : -2, 3, 3, ink);
          }
        } else {
          path('M-26 -22 H26 V20 Q12 12 0 22 Q-12 12 -26 20 Z', '#a62c34', ink, 2);
          line('M-26 -14 H26', honey, 3);
        }
        break;
      case 8:
        if (s === 0) {
          path('M-24 -8 Q0 -26 24 -8 Q28 16 0 22 Q-28 16 -24 -8 Z', null, '#a88454', 7);
          line('M10 -16 L24 4', '#3f8eb5', 3);
        } else if (s === 1) {
          line('M-28 14 L22 -14', '#c99748', 5);
          line('M-28 -14 L22 14', '#e8be6c', 4);
          dot(-28, 0, 8, 6, ink);
        } else if (s === 2) {
          line('M-28 -20 H28 M-20 -20 V24 M20 -20 V24', '#6b432c', 4);
          path('M-20 -12 L20 -12 L16 14 L-16 14 Z', null, '#4d97b0', 2);
        } else {
          path('M-30 -6 H30 V22 H-30 Z', '#7d8a96', ink, 2);
          dot(14, -14, 10, 10, honey);
        }
        break;
      case 9:
        if (s === 0) {
          path('M-26 -12 H26 L18 20 H-18 Z', '#b07640', ink, 2);
          path('M-20 -12 Q0 -22 20 -12 Z', '#f5eedc', ink, 1.4);
        } else if (s === 1) {
          path('M-34 -8 L34 -14 L34 8 L-34 14 Z', '#996238', ink, 2);
          line('M-26 -2 H26', honey, 2);
        } else if (s === 2) {
          path('M-20 -4 Q-8 -22 4 -4 Q16 14 28 -4', null, '#c99352', 5);
          dot(4, -4, 7, 7, red);
        } else {
          path('M-16 -22 H16 L22 -8 V20 H-16 Z', '#d9b16e', ink, 2);
          line('M-6 -6 H8 M-6 4 H6', ink, 2.2);
        }
        break;
      case 10:
        if (s === 0) {
          path('M-26 8 Q-4 -24 28 -12 Q10 22 -26 8 Z', '#e38c2b', ink, 2);
          line('M-22 6 L20 -10', honey, 1.8);
        } else if (s === 1) {
          path('M-10 -24 H10 L8 22 H-8 Z', jade, ink, 2);
          line('M0 -20 V18', '#c8e09e', 1.6);
        } else if (s === 2) {
          path('M-16 -10 H16 V24 H-16 Z', '#9c683c', ink, 2);
          line('M-10 -10 Q0 -26 10 -10', '#d9b879', 2.4);
          dot(0, -22, 5, 5, slate);
        } else {
          path('M-26 6 Q-8 -16 18 -6 L28 4 Q8 22 -18 16 Z', skin[1], skin[4], 2);
          path('M-4 -24 H14 V0 H-4 Z', '#9c683c', ink, 1.8);
        }
        break;
    }
  }

  if (preview) {
    c.scale(0.88, 0.88);
    drawPropIcon(family, slot);
    return;
  }

  const sway = Math.sin(t * Math.PI * 2);
  if (family >= 4 && family <= 7) {
    path('M-180 -92 H180 V92 H-180 Z', family === 4 ? '#2e1618aa' : '#1b1d2caa', null);
  } else if (family >= 8) {
    path('M-180 -92 H180 V92 H-180 Z', '#172b38aa', null);
  }

  switch (family) {
    case 1: {
      if (slot === 0) {
        path('M-112 24 H84 V68 H-112 Z', '#9e6a3c', ink, 2);
        for (let i = 0; i < 4; i++) line(`M-104 ${32 + i * 9} H76`, '#694025', 2);
        const cut = step(0.2, 0.42);
        line(`M-12 -14 L${26 + cut * 18} ${38 + cut * 10}`, '#e8c474', 4);
        at(-6, 8, -0.3 + 0.35 * cut, () =>
          holdWithSleeve(0, 0, 0, () => {
            line('M-52 -16 L36 16', '#495264', 5);
            line('M-52 16 L36 -16', '#8391a6', 4);
            dot(-8, 0, 4, 4, honey);
          }),
        );
      } else if (slot === 1) {
        path('M-86 12 H66 V64 H-86 Z', '#8f5f35', ink, 2);
        const tighten = step(0.18, 0.55);
        holdWithSleeve(-46 + 28 * reach, -12 + 22 * hold, -0.3, () => {
          path(`M-92 ${-4 + 10 * tighten} Q0 ${-36 + 22 * tighten} 72 ${-4 + 10 * tighten}`, null, '#c99352', 7);
          line('M-76 28 Q0 12 60 28', honey, 3);
        });
      } else if (slot === 2) {
        const tilt = 0.55 * step(0.35, 0.78);
        at(-24, -12, tilt, () =>
          holdWithSleeve(0, 0, 0, () => {
            path('M-34 -18 Q0 -34 34 -18 L38 28 Q0 42 -38 28 Z', '#a84432', ink, 2);
            line('M-22 -14 H22', honey, 3);
          }),
        );
        if (t > 0.45) {
          for (let i = 0; i < 6; i++) {
            const p = Math.min(1, (t - 0.45) * 3 - i * 0.14);
            if (p <= 0) continue;
            dot(18 + i * 14, -4 + p * 54, 9, 9, '#e3ad42');
            dot(18 + i * 14, -4 + p * 54, 2.5, 2.5, ink);
          }
        }
      } else {
        for (let i = 0; i < 3; i++) {
          const x = -72 + i * 68;
          path(`M${x - 24} -20 H${x + 24} V46 H${x - 24} Z`, '#c9a66b', ink, 2);
          const seal = step(0.35 + i * 0.12, 0.55 + i * 0.12);
          if (seal > 0.05) {
            path(`M${x - 10} ${-16 + (1 - seal) * 8} H${x + 10} V28 H${x - 10} Z`, ['#d94d3b', '#e6b85c', jade][i], ink, 1.5);
          }
        }
        at(-72 + 136 * pull, -16, -0.25, () => reachHand(skin));
      }
      break;
    }
    case 2: {
      if (slot === 0) {
        path('M-136 -38 L-12 -18 L-12 2 L-136 -18 Z', '#6b8c47', ink, 2);
        const dropY = -6 + ((t * 140) % 44);
        dot(-8, dropY, 5, 7, '#9fe8f2');
        at(-6 + 10 * (1 - reach), 42, 0, () =>
          holdWithSleeve(-32, 16, -0.35, () => {
            path('M-46 -6 H46 Q38 30 0 30 Q-38 30 -46 -6 Z', paper, ink, 2);
            line('M-34 4 Q0 12 34 4', '#3d7c94', 3);
          }),
        );
      } else if (slot === 1) {
        path('M28 -68 H148 V78 H28 Z', '#3e4d4f', ink, 2);
        path('M64 -34 Q88 -12 72 44 L96 48 Q112 -8 88 -38 Z', '#5b9468', null);
        const lx = -66 + 44 * pull;
        c.globalAlpha = 0.28 + 0.25 * hold;
        path(`M${lx} -8 L138 -36 L138 56 Z`, honey, null);
        c.globalAlpha = 1;
        at(lx, -6 + sway * 4, 0.06, () =>
          holdWithSleeve(-16, -12, -0.4, () => {
            path('M-18 -24 H18 L14 26 H-14 Z', '#ffdc8a', '#6b3b28', 2.2);
            line('M0 -24 V26 M-15 2 H15', '#5b342b', 1.6);
          }),
        );
      } else if (slot === 2) {
        path('M-112 36 H112 V56 H-112 Z', '#6b432c', ink, 2);
        const drop = step(0.35, 0.72);
        at(0, -18 + drop * 38, -0.15 * (1 - drop), () =>
          holdWithSleeve(-22, 12, -0.3, () => {
            dot(0, 0, 32, 32, '#d79e54');
            dot(0, 0, 24, 24, '#ffe9b8');
            line('M0 30 V58', '#8f5934', 9);
          }),
        );
      } else {
        path('M-84 12 H84 V74 H-84 Z', '#4c6166', ink, 2);
        const tuck = step(0.32, 0.75);
        at(0, -34 + tuck * 52, 0.2 * tuck, () =>
          holdWithSleeve(-18, 6, -0.35, () => {
            dot(0, 0, 26, 26, '#d79e54');
            dot(0, 0, 19, 19, '#ffe9b8');
          }),
        );
        line('M-82 14 Q0 4 82 14', honey, 3);
      }
      break;
    }
    case 3: {
      if (slot === 0) {
        for (let i = 0; i < 4; i++) {
          line(`M-116 ${-26 + i * 22} H116`, i % 2 ? '#c9b368' : '#7ea154', 10);
        }
        const weave = -92 + 178 * pull;
        holdWithSleeve(weave - 12, -6, -0.35, () => {
          line(`M${weave} -48 V52`, '#f2d98d', 10);
        });
      } else if (slot === 1) {
        const fold = step(0.2, 0.65);
        path(`M-136 -66 H${90 - fold * 86} V42 Q-20 26 -136 42 Z`, '#274f82', ink, 2);
        holdWithSleeve(94, -10 + fold * 32, -0.2, () => {
          line('M94 -68 V64', '#d7a158', 7);
        });
        if (fold > 0.2) dot(-118, -32, 20, 20, '#e0aa48');
      } else {
        for (const bx of [-74, 74]) {
          path(`M${bx - 42} 8 H${bx + 42} Q${bx + 34} 48 ${bx} 48 Q${bx - 34} 48 ${bx - 42} 8 Z`, paper, ink, 2);
          line(`M${bx - 32} 18 H${bx + 32}`, '#3a6f9c', 2.4);
        }
        const kx = slot === 2 ? -72 * pull : 72 * pull;
        at(kx, -8 + 18 * end, -0.2 * (slot === 2 ? -1 : 1), () => {
          dot(-14, 0, 11, 11, '#e3ae52');
          line('M-4 0 H30 M20 0 V10 M28 0 V8', '#e3ae52', 4.5);
          at(-22, -6, -0.45, () => reachHand(skin));
        });
        if (slot === 3) {
          path('M82 -26 L132 -18 L126 10 L76 4 Z', '#7ea3c4', ink, 1.8);
        }
      }
      break;
    }
    case 4: {
      for (let i = 0; i < 4; i++) {
        c.globalAlpha = 0.22 + 0.08 * Math.sin(t * 14 + i);
        dot(110 - i * 24, -44 + i * 16, 48, 30, '#ff6d2e');
      }
      c.globalAlpha = 1;
      if (slot === 0) {
        const px = 22 - 64 * pull;
        at(px, 6 - 10 * hold, -0.14 * pull, () =>
          holdWithSleeve(-32, 8, -0.4, () => {
            path('M-42 -50 H42 V48 H-42 Z', '#9e2a2b', ink, 2.2);
            line('M-28 -50 V48', honey, 3);
            line('M-34 -34 H-22 M-34 -12 H-22 M-34 10 H-22 M-34 32 H-22', ivory, 1.4);
            path('M-14 -24 H24 V0 H-14 Z', paper, ink, 1.5);
            line('M-8 -16 H18 M-8 -8 H12', '#5a4332', 1.5);
          }),
        );
      } else if (slot === 1) {
        const lift = 30 * pull;
        at(12 - 28 * pull, 16 - lift, -0.08 * pull, () =>
          holdWithSleeve(0, -48, -0.25, () => {
            path('M-64 -26 H64 V40 H-64 Z', '#b07b42', ink, 2.2);
            line('M-64 -4 H64 M-28 -26 V40 M28 -26 V40', '#6b4126', 2.4);
            line('M-28 -26 Q0 -62 28 -26', '#5b342b', 5);
          }),
        );
      } else if (slot === 2) {
        path('M-126 10 H-16 V70 H-126 Z', '#d9caa6', ink, 2);
        const tie = step(0.35, 0.78);
        thread(`M-22 14 Q${12 - tie * 18} -24 38 6`);
        at(38, 12, 0.25, () =>
          holdWithSleeve(-12, -16, -0.35, () => {
            dot(-12, 0, 11, 11, '#e3ae52');
            line('M-2 0 H30 M20 0 V10', '#e3ae52', 4.5);
          }),
        );
      } else {
        path('M-46 24 Q0 52 46 24 L36 42 H-36 Z', '#5e3d35', ink, 2);
        const flame = 1 + 0.65 * step(0.55, 0.88);
        dot(0, -10, 22 * flame, 28 * flame, '#ff8e2b55');
        dot(0, -8, 12 * flame, 20 * flame, '#ffab36');
        dot(0, -6, 6 * flame, 11 * flame, ivory);
        at(-36 + 24 * pull, -4 - 10 * pull, -0.2, () =>
          holdWithSleeve(0, 0, 0, () => {
            line('M0 10 L42 -12', '#c9a45f', 3.5);
          }),
        );
      }
      break;
    }
    case 5: {
      if (slot === 0) {
        path('M-84 -10 H84 Q72 58 0 58 Q-72 58 -84 -10 Z', paper, ink, 2.2);
        const draw = step(0.18, 0.78);
        path(`M-30 22 Q${-4 + draw * 24} -6 ${16 + draw * 18} 20 Q0 40 -30 22 Z`, '#d64531', null);
        at(-22 + 54 * draw, -8, -0.35, () =>
          holdWithSleeve(0, 0, 0, () => {
            line('M-42 -28 L16 14', '#8c4b2c', 6);
            path('M14 10 L26 20 L10 22 Z', red, ink, 1.4);
          }),
        );
      } else if (slot === 1) {
        path('M28 -68 Q128 -58 134 58 H28 Z', '#6b3b2a', ink, 2);
        dot(82, 16, 44, 48, '#ff7d26');
        const push = -56 + 68 * pull;
        at(push, 22, 0, () =>
          holdWithSleeve(-32, 6, -0.3, () => {
            path('M-44 -16 H44 Q38 30 0 30 Q-38 30 -44 -16 Z', '#b89f82', ink, 2);
          }),
        );
      } else if (slot === 2 || slot === 3) {
        dot(0, 26, 62, 34, '#c2aa8b');
        dot(0, 26, 48, 25, '#d6c2a5');
        const press = step(0.45, 0.74);
        if (slot === 2) {
          if (press > 0.3) {
            for (let i = 0; i < 5; i++) {
              const ang = (i * Math.PI * 2) / 5;
              dot(Math.cos(ang) * 14, 24 + Math.sin(ang) * 8, 6, 4, red);
            }
          }
          at(0, -34 + 44 * press - 18 * end, 0, () =>
            holdWithSleeve(-12, -10, -0.25, () => {
              path('M-18 -26 H18 V12 H-18 Z', '#8f5936', ink, 2);
              path('M-26 12 H26 V26 H-26 Z', red, ink, 2);
            }),
          );
        } else {
          if (press > 0.25) line(`M-22 26 H${-22 + 44 * press}`, '#5a4332', 3.4);
          at(-18 + 38 * press, -8, -0.3, () =>
            holdWithSleeve(0, 0, 0, () => {
              line('M-34 -34 L16 14', '#9e683d', 6);
              path('M12 10 L26 24 L8 22 Z', '#c4d2de', ink, 1.8);
            }),
          );
        }
      }
      break;
    }
    case 7: {
      if (slot === 0) {
        const kick = step(0.25, 0.72);
        path('M-74 -34 L14 -38 L46 6 L12 20 L-58 18 Z', '#d44530', ink, 2);
        at(22, 6, -0.55 * kick, () => {
          path('M-10 0 H14 L24 46 H0 Z', '#e8a23f', ink, 1.8);
          dot(2, 6, 5, 5, honey);
        });
        holdWithSleeve(56, -24 + 12 * kick, -0.3, () => {
          line('M16 48 L74 -48', '#c9a66b', 3);
        });
      } else if (slot === 1) {
        for (const bx of [-48, 48]) {
          path(`M${bx - 36} 36 Q${bx} -12 ${bx + 36} 36 Z`, paper, ink, 2);
        }
        const tap = Math.sin(t * Math.PI * 6) * 8;
        at(-36 + 72 * (t > 0.5 ? 1 : 0), -10 + tap, -0.25, () =>
          holdWithSleeve(0, 0, 0, () => {
            line('M-48 -20 L20 20', '#c77a3c', 5);
          }),
        );
        if (t > 0.25) {
          line('M-78 -14 Q-92 -28 -78 -42 M78 -14 Q92 -28 78 -42', honey, 2.2);
        }
      } else if (slot === 2) {
        path('M-94 24 H94 L82 48 H-82 Z', '#6b2c2a', ink, 2);
        const take = step(0.42, 0.8);
        at(0, 12 - 38 * take, 0, () =>
          holdWithSleeve(-16, -6, -0.3, () => {
            for (let i = -1; i <= 1; i++) {
              dot(i * 18, 0, 14, 14, '#e3ae48');
              dot(i * 18, 0, 4, 4, ink);
            }
          }),
        );
      } else {
        const lift = step(0.3, 0.78);
        holdWithSleeve(12, 34 - lift * 66, -0.2, () => {
          path(`M-136 -74 H136 V${48 - lift * 66} Q0 ${28 - lift * 60} -136 ${48 - lift * 66} Z`, '#a62c34', ink, 2);
          line(`M-136 ${34 - lift * 66} H136`, honey, 3.5);
        });
      }
      break;
    }
    case 8: {
      if (slot === 0) {
        path('M-24 -38 H24 V66 H-24 Z', '#6e472d', ink, 2);
        const tighten = step(0.2, 0.7);
        holdWithSleeve(46 - 24 * tighten, 12, -0.3, () => {
          for (let i = 0; i < 3; i++) {
            line(`M-32 ${-6 + i * 16} H32`, '#c2995d', 9);
          }
          line(`M26 10 Q68 ${16 - 14 * tighten} 118 28`, '#3f8eb5', 3.5);
        });
      } else if (slot === 1) {
        path('M64 -58 H128 V70 H64 Z', '#6e7c82', ink, 2);
        for (let i = 0; i < 6; i++) line(`M74 ${-34 + i * 18} H112`, ivory, 2);
        at(-18 + 26 * pull, 0, -0.18, () =>
          holdWithSleeve(0, 0, 0, () => {
            line('M-56 -20 L34 20', '#c99748', 5);
            line('M-56 20 L34 -20', '#e8be6c', 4);
          }),
        );
      } else {
        const net = slot === 2;
        if (net) {
          line('M-118 -46 H118 M-96 -46 V68 M96 -46 V68', '#6b432c', 6);
          for (let i = 0; i < 5; i++) line(`M${-80 + i * 40} -42 L${-60 + i * 40} 58`, '#4d97b0', 2);
        } else {
          path('M-142 12 H142 V72 H-142 Z', '#6d7a86', ink, 2);
          path('M32 -34 Q82 -48 118 -6 L42 6 Z', '#3f8eb5', ink, 2);
        }
        const lx = net ? -18 : -44 + 86 * pull;
        const ly = net ? -18 + 18 * end : -28;
        c.globalAlpha = 0.28 + 0.2 * hold;
        dot(lx, ly + 18, 66, 48, honey);
        c.globalAlpha = 1;
        at(lx, ly, sway * 0.05, () =>
          holdWithSleeve(-12, -16, -0.35, () => {
            path('M-18 -20 H18 L14 26 H-14 Z', '#ffdc8a', '#6b3b28', 2.2);
          }),
        );
      }
      break;
    }
    case 9: {
      if (slot === 0) {
        const tilt = 0.55 * step(0.32, 0.72);
        at(-24, -14, tilt, () =>
          holdWithSleeve(-32, 6, -0.35, () => {
            path('M-36 -18 H36 L26 28 H-26 Z', '#b07640', ink, 2);
            path('M-28 -18 Q0 -32 28 -18 Z', paper, ink, 1.5);
          }),
        );
        if (t > 0.35) {
          for (let i = 0; i < 8; i++) dot(18 + i * 8, 12 + ((t * 160 + i * 19) % 44), 3, 3, ivory);
        }
      } else if (slot === 1) {
        const lower = step(0.25, 0.72);
        path('M-142 38 H142 V72 H-142 Z', waterBlue, null);
        at(0, -14 + 38 * lower, -0.04 * (1 - lower), () =>
          holdWithSleeve(-68, 2, -0.3, () => {
            path('M-108 -14 H108 V16 H-108 Z', '#9c6238', ink, 2.2);
            line('M-96 -4 H96', honey, 2.2);
          }),
        );
      } else if (slot === 2) {
        path('M-92 8 H92 V64 H-92 Z', '#8f5f35', ink, 2);
        dot(0, 12, 16, 16, '#5c6678');
        const knot = step(0.4, 0.8);
        holdWithSleeve(22, -24 + 28 * knot, -0.3, () => {
          path(`M-54 -18 Q-12 ${-48 + 38 * knot} 0 12 Q18 -34 62 -14`, null, '#c99352', 7);
          if (knot > 0.5) dot(0, 12, 9, 9, red);
        });
      } else {
        path('M-96 6 H96 V64 H-96 Z', '#8f5f35', ink, 2);
        const snap = step(0.42, 0.76);
        at(0, -28 + 46 * snap, 0, () =>
          holdWithSleeve(-18, -4, -0.35, () => {
            path('M-22 -24 H22 L30 -8 V24 H-22 Z', '#d9b16e', ink, 2);
            line('M-8 -8 H10 M-8 4 H8', ink, 2.5);
          }),
        );
      }
      break;
    }
    case 10: {
      if (slot === 0) {
        path('M-150 28 H150 V72 H-150 Z', '#2e7280', null);
        for (let i = 0; i < 4; i++) line(`M-140 ${38 + i * 9} H140`, '#78c9d4', 1.8);
        const lx = -62 + 128 * pull;
        at(lx, 32 + sway * 4, 0.25 * sway, () => {
          path('M-24 6 Q-4 -20 26 -10 Q10 18 -24 6 Z', '#e38c2b', ink, 2);
        });
        at(-68, -4 + 12 * hold, -0.35, () => reachHand(skin));
      } else if (slot === 1) {
        path('M-150 26 H150 V76 H-150 Z', '#523426', ink, 2);
        const dip = step(0.25, 0.68);
        at(0, -28 + 38 * dip, 0, () =>
          holdWithSleeve(-14, -12, -0.3, () => {
            path('M-14 -42 H14 L10 42 H-10 Z', jade, ink, 2);
            if (dip > 0.3) path('M-12 18 H12 L10 42 H-10 Z', '#382219', null);
          }),
        );
      } else {
        const handOff = slot === 3;
        if (handOff) {
          path('M64 10 Q102 -8 148 8 V48 H76 Z', skin[1], skin[4], 2);
        } else {
          path('M-28 -58 H28 V68 H-28 Z', '#7d8a96', ink, 2);
          dot(0, -34, 8, 8, '#363d47');
        }
        const tx = handOff ? -56 + 114 * pull : 0;
        const ty = handOff ? -6 + 14 * end : -48 + 42 * step(0.4, 0.75);
        at(tx, ty, 0.08 * sway, () =>
          holdWithSleeve(-16, -24, -0.35, () => {
            line('M-16 -24 Q0 -48 16 -24', '#d9b879', 3);
            path('M-26 -24 H26 V32 H-26 Z', '#9c683c', ink, 2.2);
            line('M-16 -8 H16 M-16 6 H16 M-16 20 H16', ivory, 2);
          }),
        );
      }
      break;
    }
  }
}

export function hangExtraTool(c, h, family, choice) {
  const { path, line, at, dot } = h;
  dot(50, 12, 6, 6, ink);
  dot(50, 11, 3.5, 3, honey);
  switch (family) {
    case 1:
      if (choice === 0) {
        line('M50 12 V38', '#e5b76b', 2.6);
        at(50, 68, 0.25, () => {
          line('M-22 -24 L18 24', '#39414f', 6);
          line('M-22 -24 L18 24', '#cfd9e3', 2);
          line('M-22 24 L18 -24', '#7e8da3', 5);
          dot(0, 0, 4, 4, honey);
        });
      } else {
        line('M50 12 V34', '#d7a158', 3);
        path('M28 42 Q50 22 72 42 Q76 82 50 96 Q24 82 28 42 Z', null, '#c99352', 7);
        path('M33 46 Q50 30 67 46 Q70 76 50 88 Q30 76 33 46 Z', null, ivory, 1.8);
      }
      break;
    case 2:
      if (choice === 0) {
        line('M34 52 L50 12 L66 52', '#e5b76b', 2.4);
        path('M24 58 H76 Q70 86 50 86 Q30 86 24 58 Z', paper, ink, 2);
        line('M30 66 H70', '#3a6f9c', 2.4);
      } else {
        line('M50 12 V32', '#6b3b28', 2.6);
        path('M34 38 H66 L62 82 H38 Z', '#ffdc8a', '#6b3b28', 2.4);
        line('M50 38 V82 M36 60 H64', '#5b342b', 1.8);
      }
      break;
    case 3:
      if (choice === 0) {
        line('M50 12 V34', '#d7b56b', 2.6);
        path('M28 36 H72 V98 H28 Z', '#c9b368', ink, 2);
        line('M34 46 H66 M34 62 H66 M34 78 H66', '#6e5c31', 1.8);
      } else {
        line('M50 12 V42', '#e5b76b', 4);
        path('M28 44 H72 V96 Q50 84 28 96 Z', '#274f82', ink, 2);
        line('M32 52 H68', honey, 2.2);
      }
      break;
    case 4:
      if (choice === 0) {
        // 红皮押记药簿：加白纸书口、四针线装纹与纸题签
        line('M50 12 V32', '#e5b76b', 2.6);
        path('M26 32 H74 V96 H26 Z', '#9e2a2b', ink, 2.2);
        path('M68 36 H74 V92 H68 Z', paper, ink, 1);
        line('M34 32 V96', honey, 2.2);
        line('M29 44 H38 M29 60 H38 M29 76 H38 M29 88 H38', ivory, 1.4);
        path('M44 42 H62 V66 H44 Z', paper, ink, 1.4);
        line('M50 48 H56 M50 56 H56', '#4a2e22', 1.5);
      } else {
        line('M36 42 L50 12 L64 42', '#6e472d', 3.4);
        path('M22 44 H78 V90 H22 Z', '#b07b42', ink, 2.2);
        line('M24 58 H76 M24 74 H76 M40 44 V90 M60 44 V90', '#694126', 1.8);
        path('M44 52 H56 V64 H44 Z', '#e3ae52', ink, 1.4);
      }
      break;
    case 5:
      if (choice === 0) {
        line('M50 12 V32', '#e5b76b', 2.2);
        line('M50 32 V86', '#8c4b2c', 6.5);
        path('M44 84 H56 L50 108 Z', red, ink, 1.6);
      } else {
        line('M50 12 V36', '#e5b76b', 2.8);
        dot(50, 62, 22, 22, '#b89f82');
        dot(50, 62, 10, 10, '#4f3a2a');
        line('M34 52 L66 72', '#f0d8a8', 1.6);
      }
      break;
    case 7:
      if (choice === 0) {
        line('M50 12 V38', '#e5b76b', 2.2);
        path('M30 46 L52 38 L70 68 L48 84 Z', '#cf4832', ink, 2);
        dot(50, 60, 5, 5, honey);
      } else {
        line('M50 12 V36', red, 2.6);
        line('M44 36 V100 M56 36 V100', '#d48d4a', 4.5);
        line('M42 42 H58', ivory, 1.8);
      }
      break;
    case 8:
      if (choice === 0) {
        line('M50 12 V36', '#d7a158', 3.5);
        path('M28 42 Q50 22 72 42 Q76 80 50 92 Q24 80 28 42 Z', null, '#a88454', 7);
        line('M60 44 L76 74', '#5db6d9', 3.2);
      } else {
        line('M50 12 V34', '#e5b76b', 2.6);
        line('M34 38 L66 94 M66 38 L34 94', '#e8be6c', 4.5);
        dot(50, 66, 4.5, 4.5, ivory);
      }
      break;
    case 9:
      if (choice === 0) {
        line('M34 46 L50 12 L66 46', '#e5b76b', 2.6);
        path('M26 48 H74 L68 88 H32 Z', '#b07640', ink, 2.2);
        line('M30 58 H70', honey, 2);
      } else {
        line('M50 12 V34', '#e5b76b', 2.6);
        path('M36 36 H64 V102 H36 Z', '#996238', ink, 2.2);
        line('M42 46 H58 M42 68 H58 M42 90 H58', honey, 2);
      }
      break;
    case 10:
      line('M36 36 L50 12 L64 36', '#e5b76b', 2.8);
      path('M30 38 H70 V92 H30 Z', '#9c683c', ink, 2.2);
      line('M38 52 H62 M38 66 H62 M38 80 H62', choice === 0 ? ivory : '#c8e09e', 2.2);
      break;
  }
}
