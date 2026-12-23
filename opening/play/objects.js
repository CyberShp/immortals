// Hand-sized cutaway. Coordinates are integer texels; touches map to the same
// three positions as the keyboard. Each hand movement changes the object itself.
const ivory = '#ffe7ac',
  clay = '#a54c30',
  ink = '#352538',
  wood = '#bc7640',
  gold = '#ffc053',
  river = '#47949a',
  foam = '#cef3df',
  blue = '#215967',
  red = '#e3583e';
export function manipulate(canvas, act, pos, phase, success) {
  const c = canvas.getContext('2d'),
    { target: t, kind: k } = act;
  c.clearRect(0, 0, 200, 64);
  const x = 42 + 58 * (pos - 1),
    goal = 42 + 58 * (t - 1),
    diff = pos - t;
  function bar(a, b, w, h, color = ivory) {
    c.fillStyle = color;
    c.fillRect(Math.round(a), Math.round(b), w, h);
  }
  function line(a, b, u, v, color, w = 1) {
    if (b === v) {
      const start = Math.min(a, u);
      bar(start, b, Math.abs(u - a) + w, w, color);
      return;
    }
    if (a === u) {
      const start = Math.min(b, v);
      bar(a, start, w, Math.abs(v - b) + w, color);
      return;
    }
    const d = Math.max(Math.abs(u - a), Math.abs(v - b));
    c.fillStyle = color;
    for (let i = 0; i <= d; i++)
      c.fillRect(
        Math.round(a + ((u - a) * i) / d),
        Math.round(b + ((v - b) * i) / d),
        w,
        w,
      );
  }
  function orb(a, b, r, col) {
    for (let i = -r; i <= r; i++) {
      const z = Math.floor(Math.sqrt(r * r - i * i));
      bar(a - z, b + i, z * 2 + 1, 1, col);
    }
  }
  function glow(a, b) {
    orb(a, b, 12, '#ffc14722');
    orb(a, b, 7, '#ffc14755');
    orb(a, b, 3, gold);
  }
  function planks(a, b, w, h) {
    bar(a, b, w, h, ink);
    bar(a + 1, b + 1, w - 2, h - 2, wood);
    bar(a + 2, b + 2, w - 3, 2, '#edb96b');
    bar(a + 6, b + h - 3, w - 15, 1, clay);
  }
  function water(y = 46) {
    bar(7, y, 186, 61 - y, blue);
    bar(7, y, 186, 1, river);
    for (let i = 0; i < 18; i++)
      bar(
        11 + ((i * 47 + Math.round(phase * 6)) % 168),
        y + 3 + ((i * 7) % Math.max(2, 56 - y)),
        4 + (i % 7),
        1,
        i % 3 ? river : foam,
      );
  }
  function lamp(u, v) {
    glow(u, v);
    bar(u - 6, v - 7, 13, 15, red);
    bar(u - 4, v - 6, 9, 12, gold);
    bar(u - 1, v - 6, 3, 12, ivory);
    bar(u - 8, v - 9, 17, 3, wood);
    bar(u - 7, v + 6, 15, 2, wood);
    bar(u, v + 8, 1, 4, red);
  }
  function bowl(u, v) {
    for (let i = 0; i < 11; i++)
      bar(u - 17 + i, v + i, 35 - i * 2, 1, i === 3 || i === 4 ? blue : ivory);
    bar(u - 6, v + 11, 13, 2, river);
    bar(u - 15, v, 31, 2, wood);
  }
  switch (k) {
    case 'board':
    case 'bench':
      if (k === 'bench') {
        const d = success ? 0 : Math.round(2 * Math.sin(phase * 7));
        line(16, 21 - d, 183, 21 + d, wood, 7);
        line(16, 21 - d, 183, 21 + d, ivory, 1);
        bar(40, 28 - d, 8, 19, wood);
        bar(152, 28 + d, 8, 19, wood);
        line(24, 30 - d, 44, 39 - d, clay, 3);
        bar(19, 52, 166, 2, wood);
        bar(x - 7, 48, 16, 4, gold);
      } else {
        for (const p of [42, 100, 158]) {
          const hit = p === x,
            crack = p === goal;
          const y = hit ? 32 : 35;
          planks(p - 27, y, 55, 14);
          if (crack && hit) {
            line(p - 6, y, p + 1, y + 6, ink, 2);
            line(p + 1, y + 6, p - 3, y + 11, ink, 2);
            if (success) bar(p - 18, y + 11, 45, 2, ink);
          }
          if (hit) {
            line(p, y - 7, p + 16, y - 26, wood, 4);
            bar(p - 9, y - 12, 17, 9, river);
            bar(p - 8, y - 11, 15, 2, foam);
            for (let j = 0; j < (crack ? 2 : 5); j++)
              bar(p - 19 + j * 5, y - 10 - (j % 2) * 4, 2, 2, gold);
          }
        }
      }
      break;
    case 'tray': {
      const tilt = diff * 5;
      bar(96, 34, 9, 20, wood);
      bar(82, 52, 37, 4, gold);
      line(20, 32 - tilt, 176, 32 + tilt, wood, 6);
      line(20, 32 - tilt, 176, 32 + tilt, ivory, 1);
      const y = 32 + Math.round(((x - 100) * tilt) / 78);
      bowl(x, y - 13);
      for (const n of [-1, 1]) {
        bar(90 + n * 52, 40 + n * tilt, 18, 2, clay);
        bar(96 + n * 52, 42 + n * tilt, 6, 9, wood);
      }
      break;
    }
    case 'bowl':
      bowl(100, 48);
      for (let i = 0; i < 3; i++) {
        const y = 40 - 13 * i;
        bar(36, y, 39, 2, i === t - 1 ? gold : wood);
        bar(57, y - 2, 6, 5, i === t - 1 ? red : ink);
      }
      for (let j = 0; j < 2; j++)
        line(
          98,
          41 - 13 * (pos - 1) + j * 3,
          158,
          31 - 13 * (pos - 1) + j * 3,
          ivory,
          2,
        );
      for (let q = 0; q < 6; q++)
        bar(
          96 + q * 2,
          42 - 13 * (pos - 1),
          1,
          7 + 13 * (pos - 1),
          q % 2 ? gold : ivory,
        );
      break;
    case 'paper':
      planks(11, 50, 178, 7);
      bar(30, 9, 139, 41, '#ac7547');
      bar(32, 10, 134, 37, '#efcb8b');
      for (let j = 0; j < 9; j++)
        bar(40 + j * 12, 17, 1, 25 - (j % 3) * 4, '#b98756');
      line(goal - 9, 16, goal, 27, ink, 3);
      line(goal + 1, 26, goal + 6, 19, ink, 2);
      bar(x - 16, 29, 32, 21, ivory);
      line(x - 5, 37, x, 29, clay, 3);
      line(x - 4, 37, x + 10, 42, clay, 2);
      break;
    case 'rope':
      for (let i = 0; i < 4; i++)
        line(15, 25 + i * 5, 185, 25 + i * 5, i % 2 ? foam : river, 2);
      for (let i = 0; i < 7; i++)
        line(22 + i * 21, 21, 37 + i * 21, 47, blue, 2);
      for (const p of [42, 100, 158]) {
        const dy = p === x ? 9 : 0;
        line(p - 16, 45, p, 25 - dy, gold, 3);
        line(p, 25 - dy, p + 17, 45, ivory, 3);
        if (p === goal) {
          line(p - 11, 44, p + 3, 27 - dy, red, 3);
          bar(p + 2, 21 - dy, 11, 3, red);
        }
      }
      break;
    case 'light':
      water(44);
      for (const p of [42, 100, 158]) {
        bar(p - 3, 27, 6, 18, wood);
        bar(p - 6, 29, 12, 3, clay);
      }
      bar(goal - 7, 31, 15, 11, river);
      bar(goal - 5, 32, 10, 8, foam);
      lamp(100, 15);
      line(100, 24, x, 38, gold, 2);
      if (!diff) glow(x, 35);
      break;
    case 'hook':
      water();
      planks(21, 6, 105, 7);
      bar(154, 5, 10, 41, river);
      bar(150, 5, 18, 4, foam);
      line(x, 9, x, 21, ivory);
      lamp(x + Math.round(diff * 2 * Math.sin(phase * 8)), 29);
      for (const sign of diff ? [-1, 1] : [0])
        for (let j = 0; j < 5; j++)
          bar(x - 5 + sign * 8 + (j % 2) * 2, 47 + j * 3, 10 - j, 2, gold);
      break;
    case 'stairs':
      water(41);
      for (let i = 0; i < 3; i++) {
        bar(22 + 57 * i, 15 + i * 12, 58, 9, river);
        bar(22 + 57 * i, 15 + i * 12, 58, 2, foam);
      }
      line(23, 17 + 12 * (t - 1), 188, 17 + 12 * (t - 1), gold, 1);
      if (act.title === '挪手灯') lamp(x, 4 + 12 * (pos - 1));
      else {
        bar(x, 0, 1, 15 + 12 * (pos - 1), ivory);
        planks(x - 9, 10 + 12 * (pos - 1), 18, 11);
      }
      break;
    case 'oar':
      water(39);
      planks(69, 26, 62, 12);
      bar(74, 27, 52, 2, gold);
      for (const p of [42, 100, 158])
        if (p !== goal) {
          orb(p, 51, 7, river);
          bar(p - 3, 45, 6, 2, foam);
        }
      line(69 + pos * 16, 7, x, 49, wood, 3);
      line(x, 48, x + diff * 3, 54, ivory, 4);
      break;
    case 'echo':
      water(48);
      for (let i = 0; i < 3; i++) {
        bar(36 + i * 58, 33, 14, 15, wood);
        bar(33 + i * 58, 33, 19, 2, ivory);
      }
      for (let i = 0; i < 5; i++) {
        const p = (phase * 0.7 + i / 5) % 1;
        bar(99 + Math.round((x - 100) * p), 6 + p * 26, 3, 3, gold);
      }
      if (!diff) {
        line(x, 29, x + 9, 13, ivory, 2);
        bar(x + 8, 12, 5, 8, gold);
      }
      break;
    case 'tune':
      water();
      bar(15, 10, 7, 36, wood);
      bar(178, 10, 7, 36, wood);
      for (let j = 0; j < 3; j++) {
        const y = 13 + j * 10;
        line(20, y, 178, y, gold);
        orb(28 + j * 18, y - 1, 2, foam);
      }
      planks(x - 19, 36, 38, 8);
      orb(
        98 + Math.round(Math.cos(phase * 4) * 8),
        Math.round(32 - 21 * (diff ? 0.45 : 1) * Math.abs(Math.sin(phase * 3))),
        4,
        foam,
      );
      if (!diff) glow(99, 12);
      break;
    case 'beat':
      bar(19, 30, 162, 2, wood);
      bar(goal - 12, 28, 25, 6, gold);
      for (const q of [42, 100, 158]) bowl(q, 42);
      orb(x, 20, 6, foam);
      bar(x - 1, 24, 3, 14, ivory);
      break;
  }
  if (success) {
    bar(2, 60, 196, 2, gold);
    glow(x, 54);
  }
}
