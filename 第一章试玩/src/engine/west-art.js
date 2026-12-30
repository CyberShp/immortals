import { SCALE } from './region-roads.js';
import { drawExits } from './exit-art.js';
import { foreground, light, pool, drawSteps } from './region-art.js';

const shore = [
  [1088, 758, 1073, 860],
  [1302, 758, 1331, 858],
  [1202, 799, 1201, 893],
];
const lamps = [
  [503, 121],
  [806, 121],
  [484, 192],
  [824, 192],
  [587, 272],
  [726, 272],
  [369, 375],
  [462, 375],
  [1477, 514],
  [1537, 514],
  [1450, 556],
  [1404, 348],
  [848, 665],
  [957, 664],
  [1036, 665],
  [1285, 665],
  [1356, 664],
  [1493, 665],
  ...shore,
];
// Follow the three branching jade channels below the array.
const channels = [
  [
    [937, 579],
    [960, 588],
    [979, 599],
    [1006, 606],
    [1011, 614],
    [1013, 645],
  ],
  [
    [1077, 598],
    [1053, 607],
    [1032, 617],
    [1030, 645],
  ],
  [
    [1079, 598],
    [1106, 612],
    [1132, 620],
    [1138, 645],
  ],
  [
    [1226, 577],
    [1209, 589],
    [1202, 607],
    [1173, 613],
    [1154, 622],
    [1159, 645],
  ],
];
const cache = new WeakMap();
function fronts(img) {
  if (!cache.has(img))
    cache.set(img, [
      // The three lamps stand at the lip of the dais. Cover only the silhouette.
      ...shore.map(([x, y]) => foreground(img, x - 31, y - 48, 63, 99, lampOutline(x, y), y + 44)),
      foreground(
        img,
        311,
        305,
        174,
        127,
        'M341 337 L412 304 482 337 458 362 452 415 441 415 441 364 392 364 392 415 378 415 378 364 350 354Z',
        416,
      ),
      foreground(img, 752, 660, 81, 96, 'M755 715Q768 620 825 691L817 743 782 709Z', 685),
      foreground(img, 1550, 658, 122, 116, 'M1559 762 L1567 710 Q1579 643 1639 673 L1672 694 1672 773Z', 686),
      foreground(
        img,
        327,
        638,
        73,
        65,
        'M331 642 L338 642 367 661 398 663 398 674 366 668 335 651 335 692 330 692Z',
        681,
      ),
      ...[486, 579, 848, 957, 1036, 1285, 1356, 1493].map((x) =>
        foreground(
          img,
          x - 17,
          652,
          34,
          54,
          'M' + (x - 13) + ' 669 l13 -16 13 16 -4 6 0 26 -18 0 0 -26 Z',
          684,
        ),
      ),
      foreground(img, 967, 527, 51, 64, 'M969 582 L975 547 996 531 1015 543 1000 561 1004 584 978 590Z', 584),
      foreground(img, 1136, 527, 56, 64, 'M1143 550L1139 531 1184 547 1189 581 1154 589Z', 584),
    ]);
  return cache.get(img);
}

function lampOutline(x, y) {
  return (
    'M' +
    x +
    ' ' +
    (y - 44) +
    ' l6 15 21 8 -12 13 0 18 -5 4 8 28 -18 7 -18 -7 8 -28 -5 -4 0 -18 -12 -13 21 -8Z'
  );
}

const shots = {
  'west-gate': [652, 209, 2.19],
  'west-sword': [369, 429, 2.44],
  'west-ward': [1064, 493, 2.58],
  'west-lamps': [1122, 724, 2.22],
};
const ease = (q) => q * q * (3 - 2 * q);
function view({ activity, quiet, clock }) {
  if (!activity) return null;
  const [x, y, k] = shots[activity.id];
  const elapsed = quiet ? 4 : Math.max(clock - activity.start, 0);
  const lift = activity.id === 'west-gate' ? 0.27 * (1 - ease(Math.min(1, elapsed / 3))) : 0;
  const zoom = k + lift;
  const offset = (anchor, span) =>
    -Math.min(span * (zoom - 1), Math.max(0, anchor * SCALE * zoom - span / 2));
  return { zoom, x: offset(x, 1280), y: offset(y, 720) };
}

function water(ctx, t, night) {
  ctx.save();
  ctx.fillStyle = night ? '#ffe192' : '#fcffdc';
  for (let i = 0; i < 255; i++) {
    const y = 801 + ((i * 137) % 139);
    const x = (i * 167 + 10 * t) % 1671;
    if ((x > 170 && x < 577 && y < 853) || (x > 988 && x < 1382 && y < 901)) continue;
    ctx.globalAlpha = (night ? 0.44 : 0.54) * Math.max(0, Math.sin(t * 2.4 + i * 3.65));
    ctx.fillRect(Math.floor(x), y, 3 + (i % 11), 1 + (i % 2));
  }
  ctx.restore();
}
function leaves(ctx, t, count) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const f = (t * 0.16 + 0.397 * i) % 1;
    const x = ((i * 199) % 702) + 90 * f + 10 * Math.sin(f * 14 + i);
    const y = ((i * 127) % 612) + 123 * f;
    ctx.fillStyle = i % 3 ? '#ffbc36' : '#e74c21';
    ctx.globalAlpha = Math.sin(f * Math.PI) * 0.98;
    ctx.fillRect(Math.floor(x), Math.floor(y), 5, 2);
    ctx.fillRect(Math.floor(x + 2), Math.floor(y - 1), 2, 4);
  }
  ctx.restore();
}
function swallows(ctx, t) {
  for (let i = 0; i < 7; i++) {
    const x = 1010 - ((t * 145 + 67 * i) % 1190),
      y = 58 + 28 * i + 22 * Math.sin(t + i);
    const wing = 12 * Math.sin(t * 11 + i);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#112239';
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(-10, wing - 6);
    ctx.lineTo(1, -4);
    ctx.lineTo(10, wing - 5);
    ctx.lineTo(3, 0);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 3);
    ctx.lineTo(-2, 8);
    ctx.fill();
    ctx.restore();
  }
}

// Lift the entire central span while crossing. A small halo around the
// traveller alone makes them appear to be walking on the upper roof.
function tunnel(img, centre, top, bottom, ridge) {
  const width = 138,
    height = bottom - top;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const cut = {
    img: canvas,
    x: (centre - width / 2) * SCALE,
    y: top * SCALE,
    u: 0,
    v: 0,
    w: width,
    h: height,
    s: SCALE,
    crisp: false,
  };
  // Borrow stone and paving from this gate. The outside road narrows as
  // it rises, so taper the two walls along its edges.
  for (let i = 0; i < height; i++) {
    const p = i / height;
    const left = Math.round(33 - p * 6);
    const w = Math.round(57 + p * 30);
    ctx.drawImage(img, 615, 438 + (i % 144), 110, 1, left, i, w, 1);
    ctx.drawImage(img, 525, 243 + (i % 68), 25, 1, left - 27, i, 27, 1);
    ctx.drawImage(img, 754, 245 + (i % 68), 23, 1, left + w, i, 27, 1);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  for (const [at, colour] of [
    [0, '#ffe49b15'],
    [0.3, '#1e143071'],
    [0.68, '#231730a6'],
    [1, '#16133200'],
  ])
    shade.addColorStop(at, colour);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  for (const y of [58, 128]) {
    for (const x of [25, 107]) {
      pool(ctx, x, y, 26, '#ffae4b', 0.7);
      ctx.fillStyle = '#ffde87';
      ctx.fillRect(x - 2, y - 5, 5, 10);
    }
  }
  ctx.globalCompositeOperation = 'destination-in';
  for (const [dx, dy, margin] of [
    [width, 0, 0.2],
    [0, height, 0.08],
  ]) {
    const mask = ctx.createLinearGradient(0, 0, dx, dy);
    mask.addColorStop(0, ridge && dy ? '#fff' : '#fff0');
    mask.addColorStop(margin, '#fff');
    mask.addColorStop(1 - margin, '#fff');
    mask.addColorStop(1, '#fff0');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
  }
  if (ridge) {
    // The ridge fork lives below the roof. Cut the right wall only at
    // this landing, joining the narrower stair visible behind the tower.
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.translate(width / 2 - centre, -top);
    ctx.beginPath();
    ctx.moveTo(657, 73);
    ctx.lineTo(687, 73);
    ctx.lineTo(687, 50);
    ctx.lineTo(719, 50);
    ctx.lineTo(719, 102);
    ctx.lineTo(657, 102);
    ctx.clip();
    ctx.drawImage(img, 651, 442, 45, 58, 657, 50, 62, 52);
    const rampShade = ctx.createLinearGradient(0, 60, 0, 103);
    rampShade.addColorStop(0, '#ffe49b10');
    rampShade.addColorStop(1, '#1e143063');
    ctx.fillStyle = rampShade;
    ctx.fillRect(657, 50, 62, 52);
    ctx.beginPath();
    ctx.moveTo(665, 73);
    ctx.lineTo(687, 73);
    ctx.lineTo(687, 50);
    ctx.moveTo(719, 50);
    ctx.lineTo(719, 102);
    ctx.lineTo(665, 102);
    ctx.strokeStyle = '#875740';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#ffda94';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  return (hero) => {
    const x = hero.x / SCALE,
      y = hero.y / SCALE;
    if (Math.abs(x - centre) > width / 2 || y < top || y > bottom + 68) return;
    cut.alpha = ease(Math.min(1, ridge ? 1 : (y - top) / 35, (bottom + 68 - y) / 36));
    return cut;
  };
}
// The landing circle stays clear of pedestrian traffic. A returning sword dips
// towards the stones, hovers while its rider salutes, then banks into the wind.
function rider(ctx, atlas, t, x, y, land, quiet) {
  if (!atlas) return;
  const duration = land ? 7.8 : 14;
  const phase = quiet ? 2.5 : ((t % duration) + duration) % duration;
  if (phase > 5.85) return;
  const entry = Math.max(0, 1 - phase / 2.35);
  const exit = Math.max(0, (phase - 3.55) / 2.3);
  const h = entry * entry;
  const depart = ease(exit);
  const lift = 154 * h + 305 * depart;
  const px = x - (x + 110) * h + (320 * exit - (x + 435) * exit * exit);
  const py = y - 7 - lift + 1.7 * Math.sin(t * 4.6);
  const alpha = Math.max(0, 1 - lift / 70);
  const k = 1 - 0.28 * depart;
  if (alpha > 0) {
    pool(ctx, px, y, 42, '#223449', 0.6 * alpha, 7);
    if (phase > 1.6 && phase < 3) {
      const q = (phase - 1.6) / 1.4;
      ctx.save();
      ctx.strokeStyle = '#ecffff';
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.sin(q * Math.PI);
      ctx.beginPath();
      ctx.ellipse(x, y, 112 * q, 62 * q, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(k, k);
  // At the turn, the rider turns to face the open western sky.
  const dir = exit > 0.23 ? -1 : 1;
  ctx.scale(dir, 1);
  const speed = entry + 1.25 * exit;
  const lean = 0.22 * entry - 0.56 * exit;
  ctx.save();
  ctx.rotate(lean);
  for (let i = 0; i < 3; i++) {
    const len = speed * (175 - i * 38);
    if (len < 4) continue;
    const trail = ctx.createLinearGradient(-len - 24, 0, -24, 0);
    trail.addColorStop(0, '#38e3ed00');
    trail.addColorStop(0.76, '#6ef6f2ad');
    trail.addColorStop(1, '#fbffec');
    ctx.strokeStyle = trail;
    ctx.lineWidth = i === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-23, 1);
    ctx.quadraticCurveTo(-len / 2, (i - 1) * 12, -len - 24, (i - 1) * 18 + 11 * Math.sin(t * 3.2 + i));
    ctx.stroke();
  }
  pool(ctx, 4, 2, 54, '#86fbff', 0.76, 10);
  ctx.beginPath();
  ctx.moveTo(-21, -1);
  ctx.lineTo(26, -1);
  ctx.lineTo(41, 1);
  ctx.lineTo(26, 4);
  ctx.lineTo(-21, 4);
  ctx.closePath();
  ctx.fillStyle = '#36c9cc';
  ctx.strokeStyle = '#233960';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#fffddb';
  ctx.fillRect(-19, 0, 48, 2);
  ctx.fillStyle = '#572432';
  ctx.fillRect(-37, 0, 16, 3);
  ctx.fillStyle = '#efb954';
  ctx.fillRect(-24, -5, 4, 13);
  ctx.fillRect(-38, -1, 4, 5);
  ctx.restore();
  const frame = [0, 1, 2, 3, 3, 2, 1, 0][Math.max(0, Math.min(7, Math.floor((phase - 2.22) * 6)))];
  ctx.imageSmoothingEnabled = false;
  ctx.rotate(lean * 0.25);
  ctx.drawImage(atlas, frame * 224, 192, 224, 192, -28, -41.5, 56, 48);
  ctx.restore();
}
// Trace drops around the bronze orbits. The last few descend to the lip of the basin.
function armillary(ctx, t, x, y, close) {
  const beat = (Math.cos(2.3 * t) + 1) / 2;
  const power = close ? 1 : 0.45;
  pool(ctx, x, y, 55, '#20f9fd', power * (0.25 + 0.32 * beat));
  pool(ctx, x - 3, y - 4, 12, '#eaffff', 0.34 + 0.2 * beat);
  ctx.save();
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.45 * dir);
    for (let i = 0; i < 19; i++) {
      const angle = dir * (t * 2.35 - i * 0.047) + 1.2;
      const dx = 54 * Math.cos(angle);
      const dy = 21 * Math.sin(angle);
      ctx.globalAlpha = power * (1 - i / 19);
      ctx.fillStyle = i < 4 ? '#ffffff' : '#8bffff';
      ctx.fillRect(Math.round(dx) - 1, Math.round(dy) - 1, i < 3 ? 4 : 3, 3);
    }
    ctx.restore();
  }
  for (let i = 0; i < 34; i++) {
    const p = (i * 0.618 + t * (0.35 + 0.03 * (i % 4))) % 1;
    const a = i % 2 ? -1 : 1;
    const u = (1 - p) * (58 + Math.sin(i) * 18) + 24 * Math.sin(Math.PI * p);
    const v = (1 - p) * 47 - Math.sin(Math.PI * p) * 42;
    ctx.fillStyle = i % 3 ? '#d5ffff' : '#59eaf7';
    ctx.globalAlpha = Math.sin(p * Math.PI) * power;
    ctx.fillRect(Math.round(x + u * a), Math.round(y + v), 2.4, 3);
  }
  ctx.restore();
}

// The signal is passed down the actual inlays, then three separate lamps
// answer from the edge of the water. Each wake stays on the river.
function tide(ctx, t, watching, night) {
  const age = t % 5.4;
  const power = watching ? 1 : night ? 0.58 : 0.3;
  ctx.save();
  for (const path of channels) {
    const lead = (age - 0.08) * 1.14;
    for (let j = 0; j < 16; j++) {
      const p = (lead - j * 0.025) * (path.length - 1);
      if (p < 0 || p >= path.length - 1) continue;
      const i = Math.floor(p),
        f = p - i;
      const x = path[i][0] * (1 - f) + path[i + 1][0] * f;
      const y = path[i][1] * (1 - f) + path[i + 1][1] * f;
      ctx.globalAlpha = (1 - j / 16) * power;
      ctx.fillStyle = j < 4 ? '#ffffda' : '#8cffff';
      ctx.fillRect(x - 2, y - 2, 5, 4);
    }
  }
  shore.forEach(([x, y, wx, wy], i) => {
    const q = age - 0.92 - i * 0.47;
    const pulse = q < 0 ? 0 : Math.exp(-1.3 * q) * Math.min(1, q * 9);
    pool(ctx, x, y, 28 + 48 * pulse, '#ff9b28', power * (0.28 + pulse));
    pool(ctx, x, y, 9 + 14 * pulse, '#fffec2', Math.min(1, 0.34 + 2 * pulse));
    for (let j = 0; j < 17; j++) {
      const len = 3 + 17 * (1 + Math.cos(j * 13 + t * 4)) * (1 - j / 22);
      ctx.globalAlpha = power * (pulse + 0.24) * (1 - j / 17);
      ctx.fillStyle = j % 3 ? '#ffeb73' : '#fffbdd';
      ctx.fillRect(wx - len / 2 + 5 * Math.sin(j * 7 + t), wy + j * 4, len, 2.2);
    }
    if (q < 0 || q > 3.2) return;
    for (let j = 0; j < 2; j++) {
      const k = (q - 0.39 * j) / 2.78;
      if (k < 0 || k >= 1) continue;
      ctx.globalAlpha = power * 0.86 * Math.sin(Math.PI * k);
      ctx.strokeStyle = j ? '#fcffb9' : '#a8fffe';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(
        wx,
        wy - 3,
        20 + k * 168,
        7 + k * 55,
        0,
        i === 0 ? 0.48 : 0,
        i === 1 ? Math.PI - 0.48 : Math.PI,
      );
      ctx.stroke();
    }
  });
  ctx.restore();
}

const ridgeBackgrounds = new WeakMap();
export function westArt(img, access, porter) {
  const ridge = access?.['west-ridge']?.kind !== 'closed';
  if (ridge && !ridgeBackgrounds.has(img)) {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    drawExits(ctx, 'west', 0, access);
    ridgeBackgrounds.set(img, canvas);
  }
  if (ridge) img = ridgeBackgrounds.get(img);
  const underGate = tunnel(img, 653, 50, 227, ridge);
  let flyingGuest;
  return {
    scenery() {
      return underGate(this.hero);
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
    foregrounds: fronts(img),
    view() {
      return view(this);
    },
    residents(npcs, images) {
      const items = [];
      const t = this.clock;
      function person(img, x, y, w, h, ax, ay, u, v, s, dir) {
        if (!img) return;
        const footX = x * SCALE,
          footY = y * SCALE;
        items.push({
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
          alpha: 0.97,
        });
      }
      function idle(key, x, y, dir) {
        const {
          src,
          cell: [w, h],
          anchor: [ax, ay],
          row,
        } = npcs[key];
        const frame = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 0, 0][Math.floor(t * 3 + x) % 12];
        person(images.get(src), x, y, w, h, ax, ay, w * frame, h * row, 0.18, dir);
      }
      flyingGuest = images.get(npcs.rivalNpc.src);
      idle('pierScout', 600, 340, 1);
      if (this.slot !== 'night') {
        idle('talismanMaster', 480, 401, -1);
        idle('alchemist', 1512, 554, -1);
        idle('boatman', 422, 764, 1);
        idle('shrineGuard', 1134, 613, 1);
        // The porter uses the only stair down to the wooden pier.
        const leg = (t * 38 + 61) % 564;
        const d = Math.max(0, Math.min(247, leg < 282 ? leg : 529 - leg));
        const frame = d === 0 || d === 247 ? 2 : Math.floor(d / 4.25) % 8;
        const x = 651 - Math.min(107, d) - Math.max(0, d - 206);
        const y = 665 + Math.max(0, Math.min(99, d - 107));
        person(
          porter,
          x,
          y,
          256,
          192,
          128,
          168,
          (frame % 4) * 256,
          Math.floor(frame / 4) * 192,
          0.19,
          leg < 282 ? -1 : 1,
        );
      } else idle('steward', 1241, 680, -1);
      return items;
    },
    paint(ctx) {
      const { clock: t, slot, hero, end, activity, quiet } = this;
      const age = quiet ? 2.6 : activity ? t - activity.start : 0;
      const watching = activity?.id;
      const night = slot === 'night';
      ctx.save();
      ctx.scale(SCALE, SCALE);
      water(ctx, t, night);
      light(ctx, slot, t, hero, lamps);
      // A rider approaches along the cliff. The plaza, not the road, receives them.
      const landing = watching === 'west-sword';
      rider(ctx, flyingGuest, landing ? age : t + 1.02, 353, 504, landing, quiet);
      armillary(ctx, t, 1070, 459, watching === 'west-ward');
      const tracing = watching === 'west-lamps' || watching === 'west-ward';
      if (!this.fog) {
        tide(ctx, tracing ? age : t, tracing || this.releaseAge != null, night);
      } else {
        // Close the three small bronze lantern shutters. The glass is
        // luminous in the base painting even in the middle of the day.
        for (const [x,y] of shore) {
          ctx.save();ctx.translate(x,y);
          for(let i=-1;i<=1;i++){
            ctx.fillStyle=i===0?'#364658':'#28283b';
            ctx.fillRect(i*8-3.8,-8,7.6,16);
            ctx.fillStyle='#8e7659';
            ctx.fillRect(i*8-4,-9,1,17);
            for (const dy of [-6,-3,0,3,6]) ctx.fillRect(i*8-2,dy,4,1);
          }
          ctx.restore();
        }
      }
      leaves(ctx, t, watching === 'west-gate' ? 28 : 13);
      if (watching === 'west-gate') swallows(ctx, age);
      for (const [gate, y] of [
        ['east-tea', 389],
        ['east-quay', 665],
      ]) {
        if (access[gate].kind === 'closed') pool(ctx, 1652, y, 117, night ? '#36506a' : '#e4efe6', 0.91, 43);
      }
      ctx.restore();
      if (!activity) drawSteps(ctx, hero, end, t);
    },
  };
}
