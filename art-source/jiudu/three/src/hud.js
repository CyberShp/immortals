// HUD coordinates are in the same 1672 × 941 logical viewport as the scene.
// The overlay owns its hit regions. World clicks only pass through when unclaimed.
const IVORY = '#fff1c6',
  GOLD = '#ffca6c',
  FADED = '#e2bc87',
  INK = '#171017';
const FONT =
  '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const HINTS = [
  '下山去旧渡',
  '去屋后收面',
  '给阿婆送面',
  '进屋吃面',
  '下山去旧渡',
];
const NOTES = [
  '初二清早。阿婆在灶前，脚夫已经过桥了。\n临行前去跟阿婆打声招呼吧。',
  '阿婆让我去屋后收一把细面。穿过堂屋，\n或沿院墙右边的石路都能到。',
  '收好了细面。趁水还滚着，回到前院把面交给阿婆。',
  '第一碗新麦面。进堂屋坐坐，吃了面再动身。',
  '面吃完了。出前门跟阿婆道个别吧。\n村南的小路通往悬桥，路上能望见群山。',
];
const DESTINATIONS = [
  ['gate', '1 铺前', 842, 522],
  ['room', '2 堂屋', 824, 449],
  ['rack', '3 晒面架', 940, 352],
  ['stone', '4 石桥', 683, 543],
  ['river', '5 水车', 740, 466],
  ['south', '6 吊桥', 770, 650],
  ['view', '7 山阶', 844, 330],
  ['east', '8 东巷', 965, 475],
];
const PANELS = { map: '山村舆图', book: '行记', bag: '行囊' };
const ACTION = {
  pick: '取面',
  south: '下山',
  return: '回村',
  view: '远眺',
  river: '细看',
  counter: '细看',
  lunch: '饭桌',
};
const CORNERS = {
  task: [1419, 24, 230, 89],
  interact: [21, 855, 314, 68],
  map: [1393, 828, 85, 97],
  book: [1482, 828, 85, 97],
  bag: [1571, 828, 85, 97],
};

function grow([x, y, w, h], by) {
  return [x - by, y - by, w + 2 * by, h + 2 * by];
}
function inside([x, y, w, h], p) {
  return p && p.x >= x && p.y >= y && p.x < x + w && p.y < y + h;
}
function font(px, bold = true) {
  // Chromium draws PingFang bold more heavily than Godot's system font.
  return (bold ? '500 ' : '400 ') + px + 'px ' + FONT;
}

export class Hud {
  constructor() {
    this.regions = new Map();
    this.currentPanel = '';
    this.panelBounds = [0, 0, 0, 0];
  }

  draw(g, ctx, images, mouse) {
    this.regions.clear();
    this.currentPanel = g.panel;
    this.ctx = ctx;
    this.mouse = mouse;
    this.images = images;
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0, 0, 1672, 941);
    ctx.imageSmoothingEnabled = false;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (g.dialog) this.dialog(g);
    else if (g.panel) this.panel(g);
    else if (g.hud_visible) {
      this.corners(g);
      this.marks(g);
      if (g.toast) this.toast(g.toast);
    }
    ctx.restore();
  }

  clicked(g, p) {
    if (g.dialog) {
      g.close_dialog();
      return true;
    }
    // A just-opened panel must never interpret a click using the previous frame.
    if (g.panel !== this.currentPanel) return true;
    if (!g.panel && !g.hud_visible) return false;
    for (const [key, rect] of this.regions) {
      if (inside(rect, p)) {
        this.activate(g, key);
        return true;
      }
    }
    if (g.panel) {
      if (!inside(this.panelBounds, p)) g.open_panel('');
      return true;
    }
    return false;
  }

  activate(g, key) {
    switch (key) {
      case 'close':
        return g.open_panel('');
      case 'sound':
        return g.toggle_sound();
      case 'map':
      case 'book':
      case 'bag':
        return g.open_panel(key);
      case 'journal_go':
        g.open_panel('');
        return g.go_task();
      case 'task':
        if (g.place === 'bridge') return g.route('return');
        if (g.task === 0) return g.route('south');
        return g.go_task();
      case 'view_bridge':
      case 'interact':
        return g.interact();
      default:
        if (g.panel) g.open_panel('');
        if (key !== 'south' || g.place !== 'bridge') g.route(key);
    }
  }

  fill(rect, color, padding = 0) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(...(padding ? grow(rect, padding) : rect));
  }

  label(text, x, y, px, color = IVORY, bold = true, centered = false) {
    const c = this.ctx;
    c.font = font(px, bold);
    if (centered) x -= c.measureText(text).width / 2;
    x = Math.round(x);
    // Align the two smaller baseline offsets with the native dialogue and controls.
    y = Math.round(y) + (px === 26 || px === 17 ? 1 : 0);
    c.fillStyle = INK;
    c.fillText(text, x + 2, y + 2);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }

  spaced(text, x, y, px, step, color = IVORY) {
    for (const ch of text) {
      this.label(ch, x, y, px, color);
      x += step;
    }
  }

  button(key, text, rect, pin = false) {
    this.regions.set(key, rect);
    const hover = inside(rect, this.mouse);
    this.fill(rect, '#d19142', 2);
    this.fill(rect, hover ? '#8b3c21' : '#211421eb');
    const [x, y, w, h] = rect;
    const ink = hover ? '#fff' : pin ? '#ffefa5' : '#ffda82';
    this.label(text, x + w / 2, y + h / 2, pin ? 20 : 23, ink, true, true);
  }

  corners(g) {
    this.ctx.drawImage(this.images['ui-decorations.png'], 0, 0, 1672, 941);
    const bridge = g.place === 'bridge',
      room = g.place === 'room';
    const location = bridge ? '云间悬桥' : room ? '面铺堂屋' : '山村面铺';
    const chapter = bridge
      ? '山间歇脚'
      : [1, 2, 3].includes(g.task)
        ? '临行一碗'
        : '两天山路';
    const hint = bridge
      ? '向左回村'
      : g.task === 4 && !g.packed_bag
        ? '向阿婆辞行'
        : HINTS[g.task];
    const target = g.nearby();
    const verb =
      target === 'front' || target === 'back'
        ? room
          ? '出门'
          : '进屋'
        : ACTION[target] || '交谈';
    this.spaced(location, 125, 56, 31, 36.6, '#ffe7a4');
    this.spaced('初二', 154, 89, 22, 24.4);
    this.spaced('清晨', 217, 89, 22, 24.4);
    this.spaced(chapter, 1484, 50, 26, 29.6, GOLD);
    this.spaced(hint, 1484, 81, 26, 29.6);
    this.spaced('走动', 89, 889, 26, 29.6);
    this.spaced(verb, 227, 889, 26, 29.6);
    for (const [key, rect] of Object.entries(CORNERS)) {
      this.regions.set(key, rect);
      if (inside(rect, this.mouse)) this.fill(rect, '#ffe29e20');
    }
  }

  mark(g, key, x, y, label = '') {
    if (g.place === 'village') {
      x -= g.cam.x;
      y -= g.cam.y;
    }
    x = Math.round(x);
    y = Math.round(y);
    if (x < 50 || y < 28 || x >= 1622 || y >= 913) return;
    if (y < 133 && (x < 284 || x > 1402)) return;
    if (!label) {
      const c = this.ctx,
        bubble = this.images['ui-speech.png'];
      const hit = grow([x - 26, y - 21, 52, 43], 14);
      this.regions.set(key, hit);
      c.save();
      c.shadowOffsetY = 3;
      c.shadowColor = '#10081490';
      if (inside(hit, this.mouse)) c.filter = 'brightness(118%)';
      c.drawImage(bubble, x - 26, y - 21);
      c.restore();
      return;
    }
    const w = 27 + label.length * 23;
    const rect = [Math.round(x - w / 2), Math.round(y - 19.5), w, 39];
    this.regions.set(key, grow(rect, 4));
    this.fill(rect, '#1d1820', 3);
    this.fill(rect, '#cc8345');
    this.fill(rect, inside(rect, this.mouse) ? '#7c3520' : '#241a21ec', -2);
    this.label(label, x, y, 22, '#ffe292', true, true);
  }

  marks(g) {
    const { x, y } = g.pos;
    if (g.place === 'village') {
      if (y > 55 || x < 900) {
        this.mark(g, 'chef', 1286, 113);
        const p = g.porter_pos;
        if (Math.abs(x - p.x) > 102 || y < p.y - 200 || y > p.y + 52) {
          this.mark(g, 'porter', p.x, p.y - 171);
        }
        if (x > 1030 && y < 539) this.mark(g, 'front', 1137, 118, '进屋');
      }
      if (y < 79) {
        this.mark(g, 'back', 1130, -44, '↓ 后门');
        this.mark(g, 'pick', 1718, -346, '晒面架');
      }
      if (y > 727) this.mark(g, 'south', 972, 1106, '下山 ↓');
    } else if (g.place === 'room') {
      this.mark(g, 'back', 856, 112, '屋后 ↑');
      this.mark(g, 'front', 832, 890, '前院 ↓');
    } else if (g.place === 'bridge') {
      this.mark(g, 'return', 213, 604, '← 回村');
      if (g.bridge_t > 0.89) this.mark(g, 'view_bridge', 1456, 331, '望山');
    }
  }

  toast(text) {
    this.ctx.font = font(23);
    const w = this.ctx.measureText(text).width + 42;
    const rect = [Math.round(836 - w / 2), 43, w, 45];
    this.fill(rect, '#1c1118', 3);
    this.fill(rect, '#ac6e36');
    this.fill(rect, '#221920ef', -2);
    this.label(text, 836, 65, 23, '#ffedae', true, true);
  }

  frame(rect) {
    for (let i = 0; i < 9; i++) {
      const shadow = grow(rect, 30 - 3 * i);
      shadow[1] += 12;
      this.fill(shadow, 'rgba(10,5,20,' + (0.013 + i * 0.011) + ')');
    }
    this.fill(rect, '#18151b', 4);
    this.fill(rect, '#a4522a');
    this.fill(rect, '#f3b95e', -4);
    this.fill(rect, '#653324', -7);
    this.fill(rect, '#241e24', -11);
  }

  dialog(g) {
    const lines = [];
    for (const paragraph of g.line.split('\n')) {
      let row = '';
      for (const ch of paragraph) {
        if (row.length >= 33 && !'。，！？、”'.includes(ch)) {
          lines.push(row);
          row = '';
        }
        row += ch;
      }
      lines.push(row);
    }
    const h = 126 + lines.length * 43,
      y = 899 - h;
    this.frame([314, y, 1045, h]);
    this.spaced(g.dialog, 367, y + 55, 30, 33.5, '#ffcb70');
    lines.forEach((s, i) =>
      this.label(s, 367, y + 106 + i * 43, 26, IVORY, false),
    );
    this.label('继续　E', 1263, 869, 17, '#ecb25b');
  }

  panel(g) {
    const h = { map: 617, bag: 340, book: 368 }[g.panel];
    const y = Math.round((941 - h) / 2);
    this.panelBounds = [390, y, 892, h];
    this.frame(this.panelBounds);
    this.spaced(PANELS[g.panel], 430, y + 52, 30, 34, '#ffd179');
    this.fill([430, y + 87, 812, 3], '#6f4733');
    const close = [1186, y + 30, 56, 48];
    this.regions.set('close', close);
    const c = this.ctx;
    c.strokeStyle = inside(close, this.mouse) ? '#fff' : IVORY;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(1205, y + 43);
    c.lineTo(1223, y + 61);
    c.moveTo(1205, y + 61);
    c.lineTo(1223, y + 43);
    c.stroke();
    if (g.panel === 'map') this.map(g);
    else if (g.panel === 'book') {
      const entry = g.packed_bag
        ? '阿婆给了我六文盘缠。往村南走，过了吊桥就是下山路。'
        : NOTES[g.task];
      entry
        .split('\n')
        .forEach((s, i) => this.label(s, 430, 421 + 42 * i, 25, IVORY, false));
      this.button('journal_go', '去看看', [430, 510, 105, 51]);
      this.button(
        'sound',
        g.sound_on ? '关闭声音' : '开启声音',
        [549, 510, 127, 51],
      );
      this.label(
        'WASD 或方向键行走　 Shift 快走　 E 互动　 H 隐藏界面　 F 全屏',
        430,
        602,
        20,
        FADED,
        false,
      );
    } else if (g.panel === 'bag') {
      this.label('随身物件', 430, 435, 25, IVORY, false);
      if (g.task === 2) {
        this.label(
          '晒好的细面　× 1　　带到院里的灶边，交给阿婆。',
          430,
          502,
          25,
          IVORY,
          false,
        );
        this.button('chef', '送面给阿婆', [430, 549, 150, 51]);
      } else {
        this.label(
          g.packed_bag
            ? '水葫芦　× 1　　　阿婆给的盘缠　六文'
            : '布包里只有一只水葫芦。',
          430,
          502,
          25,
          IVORY,
          false,
        );
        this.button('map', '查看舆图', [430, 549, 127, 51]);
      }
    }
  }

  map(g) {
    this.label(
      '点地名走过去，按方向键接手。红点是你现在的位置。',
      430,
      727,
      20,
      FADED,
      false,
    );
    const rect = [536, 270, 601, 421];
    this.fill(rect, '#8b542e', 6);
    this.fill(rect, '#181114', 4);
    this.ctx.drawImage(this.images['outer.png'], ...rect);
    for (const [key, label, x, y] of DESTINATIONS) {
      const half = key === 'rack' ? 49 : 39;
      this.button(key, label, [x - half, y - 17, 2 * half, 34], true);
    }
    const [u, v] =
      g.place === 'room'
        ? [733, 392]
        : g.place === 'bridge'
          ? [584, 1028]
          : [71 + g.pos.x * 0.532, 368 + g.pos.y * 0.532];
    this.ctx.save();
    this.ctx.translate(
      Math.round(536 + (u * 601) / 1500),
      Math.round(270 + (v * 421) / 1049),
    );
    this.ctx.rotate(Math.PI / 4);
    this.fill([-10, -10, 20, 20], '#341616');
    this.fill([-8, -8, 16, 16], '#fff');
    this.fill([-5, -5, 10, 10], '#da3720');
    this.ctx.restore();
  }
}
