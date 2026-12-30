import { PLACES, SCALE } from './region-roads.js';

// Keep the physical contact points on the original painting's pixel grid.
// Only the near edge of the masonry, branches and canvas can cover the walker.
export function foreground(img, left, top, w, h, path, frontY) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.translate(-left, -top);
  ctx.clip(new Path2D(path));
  ctx.drawImage(img, 0, 0);
  return {
    img: c,
    x: left * SCALE,
    y: top * SCALE,
    u: 0,
    v: 0,
    w,
    h,
    s: SCALE,
    crisp: false,
    covers: (hero) =>
      hero.x > (left - 25) * SCALE &&
      hero.x < (left + w + 25) * SCALE &&
      hero.y > top * SCALE &&
      hero.y < frontY * SCALE,
  };
}

const lights = [
  [113, 158],
  [156, 156],
  [235, 180],
  [76, 356],
  [118, 356],
  [94, 394],
  [132, 395],
  [188, 375],
  [378, 112],
  [441, 110],
  [480, 111],
  [525, 118],
  [570, 111],
  [605, 110],
  [688, 113],
  [485, 267],
  [560, 267],
  [371, 378],
  [406, 380],
  [345, 588],
  [406, 547],
  [483, 537],
  [611, 491],
  [664, 488],
  [562, 536],
  [627, 557],
  [700, 565],
  [149, 690],
  [67, 692],
  [292, 683],
  [339, 689],
  [402, 680],
  [471, 677],
  [615, 685],
  [677, 696],
  [713, 690],
  [178, 814],
  [247, 826],
  [1018, 197],
  [1532, 77],
  [1474, 399],
  [1415, 398],
];
export function pool(ctx, x, y, r, colour, alpha, h = r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, h);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, colour);
  g.addColorStop(1, colour + '00');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
export function light(ctx, slot, t, hero, lamps = lights) {
  if (slot === 'morning') return;
  const night = slot === 'night';
  const tint = ctx.createLinearGradient(0, 0, 500, 941);
  tint.addColorStop(0, night ? '#0c1742bb' : slot === 'noon' ? '#fffbc719' : '#fe862343');
  tint.addColorStop(1, night ? '#041b37a8' : slot === 'noon' ? '#009dcd0f' : '#842e455c');
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, 1672, 941);
  if (slot === 'noon') return;
  ctx.save();
  // Carve out the pools of light from the dark wash before adding warmth.
  // Additive blending here would make the overlay opaque and lose the windows.
  ctx.globalCompositeOperation = 'destination-out';
  pool(ctx, hero.x / SCALE, hero.y / SCALE - 22, 56, '#ffffff', 0.97, 65);
  for (const [x, y] of lamps) pool(ctx, x, y, 50, '#ffffff', 0.73, 39);
  if (night && lamps === lights) {
    pool(ctx, 1614, 564, 86, '#ffffff', 0.82);
    pool(ctx, 1446, 716, 75, '#ffffff', 0.64);
  }
  ctx.globalCompositeOperation = 'source-over';
  lamps.forEach(([x, y], i) => {
    const flicker = (night ? 0.87 : 0.45) + 0.06 * Math.cos(3 * t + i);
    pool(ctx, x, y, 29, '#ff932b', flicker * 0.46, 24);
    pool(ctx, x, y, 8, '#ffd975', flicker, 10);
    ctx.fillStyle = '#ffe6a3';
    ctx.fillRect(x - 1, y - 2, 2, 4);
  });
  if (night && lamps === lights) {
    pool(ctx, 1614, 564, 90, '#1e9fea', 0.6);
    pool(ctx, 1446, 716, 62, '#54b9bf', 0.33);
    for (let i = 0; i < 92; i++) {
      const x = 55 + i * 5.2 + Math.cos(t + i) * 12;
      ctx.fillStyle = 'rgba(255,166,69,' + (0.19 + 0.16 * Math.sin(t * 2 + i)) + ')';
      ctx.fillRect(x, 878 + ((i * 23) % 60), 9 + (i % 9), 2);
    }
  }
  ctx.restore();
}

function breeze(ctx, t, slot) {
  ctx.save();
  ctx.fillStyle = '#fffadb';
  for (let i = 0; i < 148; i++) {
    const x = (i * 421 + Math.floor(5 * t)) % 1660;
    const y = 849 + ((i * 131) % 90);
    if (x < 465 && y < 878) continue;
    ctx.globalAlpha = 0.48 * Math.max(0, Math.sin(i * 3.47 + t * 2));
    ctx.fillRect(x, y, 3 + (i % 10), 1 + (i % 2));
  }
  for (const [x, y, len] of [
    [1197, 155, 61],
    [1208, 159, 56],
    [871, 444, 57],
    [894, 603, 61],
    [1446, 661, 56],
  ]) {
    for (let i = 0; i < 8; i++) {
      ctx.globalAlpha = 0.16 + 0.15 * Math.sin(i + t);
      ctx.fillRect(x + ((i * 7) % 12) - 6, y + ((i * 11 + Math.floor(t * 96)) % len), 2, 9);
    }
  }
  for (let i = 0; i < 27; i++) {
    const x = (i * 149) % 775,
      y = (i * 439) % 644;
    const p = (t * 0.16 + i * 0.73) % 1;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.93;
    ctx.fillStyle = i % 3 ? '#ffc145' : '#c7401e';
    const left = Math.round(x + p * 42 + 9 * Math.sin(p * 11 + i)),
      top = Math.round(y + p * 74);
    ctx.fillRect(left, top, 5, 2);
    ctx.fillRect(left + 1, top - 1, 2, 4);
  }
  if (slot === 'night' || slot === 'dusk') {
    for (let i = 0; i < 33; i++) {
      const x = 957 + ((i * 171) % 552) + 10 * Math.sin(t * 0.6 + i),
        y = 316 + ((i * 91) % 245) + 9 * Math.cos(t * 0.83 + i);
      const a = 0.45 + 0.45 * Math.cos(t * 1.8 + i);
      pool(ctx, x, y, 6, '#deff79', a);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#f6ffac';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.restore();
}

// The marker on the ground is always on a valid path, never on a roof.
function destination(ctx, end, t) {
  if (!end) return;
  ctx.save();
  ctx.translate(end.x, end.y);
  ctx.scale(1, 0.55);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#4f2c19';
  ctx.beginPath();
  ctx.arc(0, 0, 8 + Math.sin(t * 7), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#fff0a6';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 7 + Math.sin(t * 7), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawSteps(ctx, hero, end, t) {
  destination(ctx, end, t);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(hero.x, hero.y, 13, 4, 0, 0, Math.PI * 2);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#fce59bce';
  ctx.stroke();
  ctx.restore();
}

const cached = new WeakMap();
export function regionArt(img, access, porter) {
  if (!cached.has(img))
    cached.set(img, [
      foreground(
        img,
        452,
        206,
        140,
        101,
        'M456 252 L471 243 483 218 497 225 553 225 567 217 575 240 588 251 578 269 566 270 566 306 538 306 538 269 510 269 510 306 480 306 480 267 466 267Z',
        304,
      ),
      foreground(
        img,
        143,
        673,
        208,
        158,
        'M147 800 L175 727 197 757 218 678 259 707 271 783 290 721 319 742 343 814 288 812 280 802 205 799Z',
        816,
      ),
      foreground(
        img,
        794,
        523,
        185,
        85,
        'M798 581 L840 561 874 551 913 553 962 572 969 589 922 571 877 567 845 577 799 602Z',
        569,
      ),
      foreground(img, 150, 403, 113, 51, 'M152 423 Q206 386 257 420 L262 434 Q206 400 152 443Z', 426),
      // The canal-side walk passes behind the awning of the market.
      foreground(img,64,595,100,42,'M70 599Q118 609 160 601L151 633 68 632Z',625),
      foreground(
        img,
        230,
        584,
        227,
        82,
        'M246 644 L275 633 280 601 295 609 379 608 390 598 408 632 440 625 456 665 244 664Z',
        632,
      ),
      foreground(
        img,
        557,
        582,
        190,
        110,
        'M563 623 L583 616 613 594 632 590 672 617 684 606 704 635 734 647 740 690 568 687Z',
        650,
      ),
    ]);
  const locked = PLACES.filter((p) => access[p.id].kind === 'closed');
  return {
    residents(npcs, images) {
      const list = [];
      const night = this.slot === 'night';
      const t = this.clock;
      function add(img, x, y, w, h, ax, ay, u, v, s, dir) {
        if (!img) return;
        const footX = x * SCALE,
          footY = y * SCALE;
        list.push({
          img,
          footX,
          footY,
          x: footX - ax * s * dir,
          y: footY - ay * s,
          u,
          v,
          w,
          h,
          s,
          dir,
          crisp: false,
          alpha: 0.94,
        });
      }
      function vendor(key, x, y, dir = 1) {
        const {
          src,
          cell: [w, h],
          anchor: [ax, ay],
          row,
        } = npcs[key];
        const frame = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 0, 0][Math.floor(t * 3 + x) % 12];
        add(images.get(src), x, y, w, h, ax, ay, frame * w, row * h, 0.176, dir);
      }
      if (access['tea-house'].kind !== 'closed') vendor('storyteller', 66, 411);
      if (access['river-pier'].kind !== 'closed') vendor('boatman', 386, 778, -1);
      if (!night && access['craft-lane'].kind !== 'closed') vendor('gatherer', 146, 733, -1);
      if (access['south-street'].kind !== 'closed') {
        vendor('noodleVendor', 435, 588, -1);
        if (!night) vendor('herbalist', 677, 587, -1);
        else vendor('pierScout', 545, 643);
        if (!night && porter) {
          // The basket carrier pauses to set down each foot before reversing.
          const progress = (t * 42 + 54) % 960;
          const offset = Math.min(435, Math.max(0, progress < 480 ? progress : 915 - progress));
          const frame = offset === 0 || offset === 435 ? 2 : Math.floor(offset / 4.25) % 8;
          add(
            porter,
            282 + offset,
            601 + Math.min(6, offset * 0.02),
            256,
            192,
            128,
            168,
            (frame % 4) * 256,
            Math.floor(frame / 4) * 192,
            0.19,
            progress < 480 ? -1 : 1,
          );
        }
      }
      return list;
    },
    backdrop: {
      img,
      x: 0,
      y: 0,
      u: 0,
      v: 0,
      w: img.width,
      h: img.height,
      s: 1280 / img.width,
      crisp: false,
    },
    foregrounds: cached.get(img),
    paint(ctx) {
      const { slot, clock: t, end, hero } = this;
      ctx.save();
      ctx.scale(SCALE, SCALE);
      light(ctx, slot, t, hero);
      breeze(ctx, t, slot);
      // Two light wisps drift above the distant crags, leaving roads clear.
      pool(ctx, 1045 + 45 * Math.sin(t * 0.19), 80, 260, '#d3f6f7', 0.25, 30);
      pool(ctx, 1280 - 30 * Math.sin(t * 0.23), 103, 200, '#d3f6f7', 0.28, 22);
      for (const p of locked) {
        const x = p.lamp.x / SCALE,
          y = p.lamp.y / SCALE;
        const c = slot === 'night' ? '#36506a' : '#e4efe6';
        if (p.id === 'hidden-grotto') pool(ctx, x + 8, y, 90, c, 0.97, 81);
        for (let i = 0; i < 6; i++) {
          const wave = i * 2.4 + x * 0.08;
          pool(
            ctx,
            x + Math.sin(wave) * 65 + 11 * Math.sin(t * 0.3 + wave),
            y + Math.cos(wave) * 24,
            114,
            c,
            0.42,
            25 + 9 * (i % 3),
          );
        }
      }
      for (const [gate, y] of [
        ['west-tea', 424],
        ['west-quay', 735],
      ]) {
        if (access[gate]?.kind === 'closed') {
          pool(ctx, 14, y, 92, slot === 'night' ? '#36506a' : '#e4efe6', 0.93, 62);
        }
      }
      ctx.restore();
      drawSteps(ctx, hero, end, t);
    },
  };
}
