/* 旧渡 · D 版。装饰和道具用 640×360 的像素网格，汉字另用 2 倍像素。 */
(() => {
  window.mountPixel = (root, location, chapter, hint, help) => {
    const layer = (w, h) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.style.cssText =
        'position:absolute;inset:0;width:1920px;height:1080px;pointer-events:none;image-rendering:pixelated';
      root.appendChild(canvas);
      return canvas.getContext('2d');
    };
    const c = layer(640, 360),
      t = layer(960, 540);
    const ink = '#1c161c',
      wood = '#83412a',
      edge = '#d48546',
      gold = '#ffca6c',
      ivory = '#fff1c6',
      shadow = '#3c201c';
    const rect = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };
    const box = (x, y, w, h, k, col) => {
      rect(x + k, y, w - 2 * k, h, col);
      for (let i = 0; i < k; i++)
        for (const u of [x + i, x + w - i - 1])
          rect(u, y + k - i, 1, h - 2 * (k - i), col);
    };
    const gem = (x, y, col = gold) => {
      box(x - 2, y - 2, 5, 5, 2, shadow);
      box(x - 1, y - 1, 3, 3, 1, col);
      rect(x, y, 1, 1, ivory);
    };
    const panel = (x, y, w, h, core) => {
      box(x, y + 2, w, h, 3, '#140e16aa');
      box(x, y, w, h, 3, ink);
      box(x + 1, y + 1, w - 2, h - 2, 3, wood);
      box(x + 2, y + 2, w - 4, h - 4, 2, edge);
      box(x + 3, y + 3, w - 6, h - 6, 2, shadow);
      box(x + 4, y + 4, w - 8, h - 8, 1, core);
      rect(x + 5, y + 2, w - 10, 1, gold);
      rect(x + 5, y + h - 2, w - 10, 1, '#582b22');
      for (const X of [x + 3, x + w - 4])
        for (const Y of [y + 3, y + h - 4]) gem(X, Y);
    };
    const pal = {
      k: ink,
      b: '#51302a',
      h: '#95482c',
      g: gold,
      y: '#f2a64b',
      o: '#d1682a',
      s: '#d3b385',
      w: ivory,
      l: '#fffdeb',
      n: '#204b5e',
      a: '#35859a',
      j: '#69c3bc',
      p: '#b7f0d9',
      r: '#a52b20',
      v: '#ef5133',
      i: '#6f83b0',
      m: '#495379',
      d: '#292849',
      f: '#c1e26a',
      u: '#5a922b',
      z: '#8de1df99',
      t: '#fff9e7bb',
    };
    function stamp(x, y, rows) {
      rows.forEach((row, j) =>
        [...row].forEach((q, i) => {
          if (pal[q]) rect(x + i, y + j, 1, 1, pal[q]);
        }),
      );
    }
    function text(x, y, s, px, col = ivory, gap = 1) {
      t.font = '700 ' + px + 'px "PingFang SC","Microsoft YaHei", sans-serif';
      t.textBaseline = 'middle';
      for (const letter of s) {
        const X = Math.round(x * 1.5),
          Y = Math.round(y * 1.5);
        t.fillStyle = '#110e18';
        t.fillText(letter, X + 1, Y + 1);
        t.fillStyle = col;
        t.fillText(letter, X, Y);
        x += (px + gap) / 1.5;
      }
    }
    // 左上 · 炉边一碗面与日出
    panel(10, 9, 100, 37, '#2d2829');
    rect(42, 15, 1, 25, '#653924');
    rect(43, 17, 1, 21, edge);
    stamp(14, 13, [
      '..........t...t.........k',
      '......t..t...t........kgk',
      '.....t...t....t.....kgok.',
      '.....t....t....t..kgok..k',
      '......t..t....t.kgok..kgk',
      '.........t....kgok..kgok.',
      '............kgok..kgok...',
      '.....kkkkkkgokkkkgok.....',
      '...kkggwowwowguugogkk....',
      '..klwoggygyggyggufyywk...',
      '.klguggyvuggogwooooggwk..',
      '.klyffoyyuyogggglsogswk..',
      'kllggyyyygvoggygwygysssk.',
      'knpplllwwgggwwwwwllppjak.',
      '.knajjjppppppppppjjjank..',
      '.knpwppwjaaaaaajpwwpank..',
      '..kawwnawwwwwwwjaawank...',
      '..knawnaawpppwjnaanank...',
      '...knpawjawjwjawajank....',
      '....knjpppppppjjaank.....',
      '.....knaaaaaaaaannk......',
      '......kknnnnnnnnkk.......',
      '........kllllllk.........',
      '.......knjjjjjank........',
      '.......kkkkkkkkkk........',
    ]);
    stamp(16, 43, [
      '...k...',
      '..kyk..',
      '..kvk..',
      '.kvgvk.',
      'krgagvk',
      '.kvgrk.',
      '..krk..',
      '..kgk..',
      '..kvk..',
      '.krvvk.',
      '.krvvk.',
      '.krvvk.',
      '.krvrk.',
      '.krvrk.',
      '..k.k..',
    ]);
    text(48, 21, location, 18, '#ffe7a4', 3);
    stamp(48, 30, [
      '....y....',
      '.y..y..y.',
      '..o...o..',
      '...ggg...',
      'y.glllg.y',
      '..gyyyg..',
      'ggggggggg',
      '..y..y...',
    ]);
    text(59, 34, '初二', 13);
    rect(79, 33, 1, 1, gold);
    text(83, 34, '清晨', 13);
    // 右上 · 行程提示
    box(545, 10, 85, 31, 3, '#17141be8');
    rect(548, 11, 78, 1, edge);
    rect(548, 39, 78, 1, wood);
    rect(547, 12, 1, 27, gold);
    stamp(553, 16, [
      '.....k......',
      '....kgk.....',
      '...kgwgk....',
      '..kgwgwgk...',
      '.kgwagawgk..',
      'kgwagaagwgk.',
      '.kgwagawgk..',
      '..kgwgwgk...',
      '...kgwgk....',
      '....kgk.....',
      '.....k......',
      '.....y......',
      '....kggk....',
      '....kvvk....',
      '....krvk....',
      '....krvk....',
      '....krvk....',
      '....krvk....',
      '....k..k....',
    ]);
    text(568, 19, chapter, 15, gold, 2);
    text(568, 31, hint, 15, ivory, 2);
    // 下方 · 方向键与交谈
    box(10, 330, 111, 20, 2, '#17141beb');
    function key(x, y, ch) {
      box(x, y, 11, 11, 1, ink);
      box(x + 1, y + 1, 9, 9, 1, '#b8804f');
      box(x + 1, y + 1, 9, 8, 1, '#f4d7a2');
      const font = {
        E: ['11111', '1', '1', '1111', '1', '1', '11111'],
        M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
        J: ['11111', '0001', '0001', '0001', '0001', '1001', '011'],
        B: ['1111', '10001', '10001', '1111', '10001', '10001', '1111'],
      };
      font[ch].forEach((row, j) =>
        [...row].forEach((b, i) => {
          if (b === '1') rect(x + i + 3, y + j + 2, 1, 1, shadow);
        }),
      );
    }
    stamp(16, 333, [
      '......w......',
      '.....wlw.....',
      '....wwwww....',
      '.....sss.....',
      '..w.......w..',
      '.ww..sss..ww.',
      'www..sws..www',
      '.ww..sss..ww.',
      '..w.......w..',
      '.....sss.....',
      '....wwwww....',
      '.....wlw.....',
      '......w......',
    ]);
    text(34, 340, '走动', 15, ivory, 2);
    rect(64, 335, 1, 10, '#996b42');
    key(72, 335, 'E');
    text(87, 340, help, 15, ivory, 2);
    // 右下 · 绘卷、札记、行囊
    const things = [
      [
        '..kkkkk.........',
        '.kgwyggkkkkkk...',
        'kgslwwwwwwgggk..',
        'kywwpwuwwwwwygk.',
        'kywpuuwwwppwygk.',
        'kywuuuwpaapwwyk.',
        'kywwwppapwwuwyk.',
        'kywwpaaawwuuwyk.',
        'kywpaapwwuuuwwk.',
        'kywpapwwwuwuwwk.',
        'kywppwwuwwwwwsk.',
        'kywwwwwwwssyyyk.',
        'kggssssssyyyyok.',
        '.koyyyyyoooohhk.',
        '..kkkkkkkkkkkk..',
      ],
      [
        '..kkkkkkkkkkkk..',
        '.kpppppppppppak.',
        'knjjaaaaaaaaaank',
        'kwjnnnnnnnwwwynk',
        'knjiaaaaaawlsynk',
        'kwjiaaaaaawbsynk',
        'knjiaaaaaawwsynk',
        'knjiaaaaaawbsynk',
        'kwjiaaaaaawwwynk',
        'knjiaaaaaaaaannk',
        'knjaaaaaaaaaannk',
        'kwnnnnnnnnnnnnnk',
        'knlllllllwssssnk',
        'knsssssssssssykk',
        '.kkkkkkkvvkkkk..',
        '........rv......',
      ],
      [
        '...kkk...kkk....',
        '...kwyk.kwwk....',
        '...kyygkyygk....',
        '....koyyyok.....',
        '....knjjank.....',
        '...knaaaannk....',
        '..kgoygwwwyok...',
        '.kyggogyggygok..',
        '.koyggoyyogyhhk.',
        'kyoyyyohgoyyhhk.',
        'kgoygyohgoyyohk.',
        'kyhoyohghoyyohk.',
        'kokhoyyhgoyohhk.',
        '.khoohhhoohhbk..',
        '..kbhhhhhhbbk...',
        '...kkkkkkkkk....',
      ],
    ];
    things.forEach((rows, i) => {
      const x = 533 + 34 * i;
      panel(x, 320, 29, 29, '#22212b');
      stamp(x + 6, 326, rows);
      key(x + 21, 341, 'MJB'[i]);
    });
  };
})();
