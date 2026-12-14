import load from './load.mjs';
import fs from 'node:fs';
process.chdir(import.meta.dirname);
(async () => {
  const { createCanvas, draw, preset } = await load();
  const w = 450,
    h = 600,
    gap = 14,
    left = 113,
    top = 156,
    margin = 34;
  const W = left + w * 6 + gap * 5 + margin,
    H = top + h * 2 + 1.5 * gap + margin;
  const c = createCanvas(W, H),
    g = c.getContext('2d');
  const gold = '#efce95',
    paper = '#f6ebd4',
    line = '#7c704f';
  const wash = g.createLinearGradient(0, 0, W, H);
  wash.addColorStop(0, '#1e3030');
  wash.addColorStop(0.43, '#101f23');
  wash.addColorStop(1, '#17272c');
  g.fillStyle = wash;
  g.fillRect(0, 0, W, H);
  function ink(
    txt,
    x,
    y,
    size,
    color = paper,
    align = 'left',
    bold = 400,
    font = 'Noto Serif CJK SC',
  ) {
    g.fillStyle = color;
    g.font = bold + ' ' + size + 'px "' + font + '",serif';
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(txt, x, y);
  }
  function rule(x, y, x2, y2, col = line) {
    g.strokeStyle = col;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
  }
  function diamond(x, y, r) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#dfb47f';
    g.fillRect(-r / 2, -r / 2, r, r);
    g.restore();
  }
  g.fillStyle = '#ae4c34';
  g.fillRect(37, 21, 53, 53);
  g.strokeStyle = '#f1ca89';
  g.lineWidth = 1.5;
  g.strokeRect(39.5, 23.5, 48, 48);
  Array.from('仙模府拟').forEach((t, j) =>
    ink(t, 53 + (j % 2) * 21, 37 + (j >> 1) * 21, 20, paper, 'center', 700),
  );
  ink('修 士 绘 卷', left, 48, 46, paper, 'left', 700);
  rule(385, 48, W - 529, 48);
  diamond(385, 48, 8);
  diamond(W - 529, 48, 8);
  ink('两位修士  ·  六种境遇  ·  分层合成', W - margin, 50, 28, gold, 'right');
  const labels = [
    '炼气 · 散修',
    '筑基 · 弟子',
    '金丹 · 长老',
    '元婴 · 魔道巨擘',
    '化神 · 隐修',
    '寿元将尽',
  ];
  for (let row = 0; row < 2; row++) {
    const y = top + row * (h + gap * 1.5),
      name = ['沈砚舟', '黎照雪'][row],
      mx = 63;
    for (let j = 0; j < 3; j++)
      ink(name[j], mx, y + h / 2 + (j - 1) * 58, 41, gold, 'center', 600);
    rule(mx, y + 44, mx, y + h / 2 - 112);
    rule(mx, y + h / 2 + 112, mx, y + h - 44);
    diamond(mx, y + h / 2 - 110, 7);
    diamond(mx, y + h / 2 + 110, 7);
    for (let i = 0; i < 6; i++) {
      const x = left + (w + gap) * i;
      if (!row) ink(labels[i], x + w / 2, 115, 34, gold, 'center', 600);
      const art = draw(createCanvas(900, 1200), preset(row, i));
      g.imageSmoothingQuality = 'high';
      g.drawImage(art, x, y, w, h);
      g.strokeStyle = 'rgba(244,220,167,.65)';
      g.lineWidth = 1.6;
      g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }
  fs.writeFileSync('修士立绘-十二相.jpg', c.toBuffer('image/jpeg', 96));
})();
