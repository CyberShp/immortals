import { INNER_SCALE as S } from './region-roads.js';
import { drawVisitor, galleryPose, galleryProps } from './sword-gallery.js';
import { frame } from './region-camera.js';
import { foreground, light, pool, drawSteps } from './region-art.js';

// The painting is surveyed once. The physical street grid and the actors
// inhabit a 2560 x 1440 world; no sprite is painted onto the map itself.
const shots = {
  'inner-sword': [223, 209, 1.82],
  'inner-tower': [840, 165, 1.55],
  'inner-herb': [1432, 220, 1.53],
  'inner-stele': [840, 477, 1.62],
  'inner-forge': [153, 517, 1.83],
  'inner-ferry': [1420, 787, 1.56],
};
// Only the inner painting is drawn at this scale. A 164 px tall walker
// takes up just under 19.3 painted pixels under the 26+ px lintels.
export const FIGURE_SCALE = 0.78;
const lamps = [
  [125, 151],
  [173, 151],
  [207, 161],
  [301, 161],
  [333, 151],
  [383, 151],
  [122, 318],
  [378, 317],
  [493, 273],
  [680, 274],
  [780, 321],
  [839, 171],
  [822, 233],
  [855, 233],
  [895, 319],
  [992, 275],
  [1129, 275],
  [1244, 300],
  [1281, 299],
  [1361, 261],
  [1449, 263],
  [1516, 298],
  [1586, 296],
  [81, 543],
  [169, 537],
  [321, 542],
  [452, 534],
  [566, 549],
  [641, 544],
  [716, 399],
  [713, 510],
  [767, 576],
  [914, 576],
  [969, 508],
  [1151, 515],
  [1227, 515],
  [1533, 557],
  [1576, 560],
  [76, 693],
  [172, 689],
  [371, 702],
  [477, 682],
  [584, 681],
  [696, 707],
  [797, 689],
  [881, 689],
  [1032, 678],
  [1154, 679],
  [1301, 701],
  [803, 816],
  [878, 816],
  [1364, 810],
  [1537, 804],
];
const cache = new WeakMap();
function fronts(img) {
  if (cache.has(img)) return cache.get(img);
  function front(x, y, w, h, path, limit) {
    const part = foreground(img, x, y, w, h, path, limit);
    return {
      ...part,
      pixelZoom: true,
      x: part.x * 2,
      y: part.y * 2,
      s: S,
      covers: (hero) => part.covers({ x: hero.x / 2, y: hero.y / 2 }),
    };
  }
  const list = [
    // Leave a silhouette behind the tall sun stone and the sail.
    {
      ...front(
        787,
        389,
        107,
        161,
        'M819 418 L839 391 861 417 861 495 882 517 880 532 840 548 796 529 798 516 817 499Z',
        545,
      ),
      alpha: 0.69,
    },
    {
      ...front(
        389,
        741,
        139,
        98,
        'M397 820L415 766 432 777 430 744 460 760 465 751 493 771 505 815 519 821 525 837 391 837Z',
        831,
      ),
      alpha: 0.65,
    },
    // The lintel masks the head first, then the body crosses into the
    // courtyard. The far side stays visible between the two uprights.
    { ...front(
      1124,
      457,
      129,
      126,
      'M1126 468L1151 473 1188 459 1223 476 1252 465 1238 487 1232 489 1232 578 1210 578 1210 510 Q1188 491 1168 510 L1168 578 1142 578 1142 490Z',
      576,
    ), alpha: 0.72 },
    // The rear gallery passes behind the workshop stacks and the red
    // maple. The gangway to the far warehouse passes behind the sails.
    { ...front(155,382,40,70,'M162 447L163 399H174L178 444Z',446), alpha: 0.72 },
    front(405,445,56,33,'M413 469L428 450 451 469Z',468),
    { ...front(536,388,84,66,'M545 433L552 408 578 392 610 405 602 434 569 445Z',446), alpha: 0.7 },
    { ...front(1417,661,162,114,
      'M1422 765L1427 725 1480 690 1471 756 1482 751 1494 696 1562 665 1542 711 1570 702 1552 754 1490 774Z',
      776), alpha: 0.68 },
    front(202, 119, 104, 110, 'M203 122H305V153H292V225H278V155H225V226H211V155H203Z', 225),
    ...[613, 1051].map((x) =>
      front(x - 41, 233, 82, 86, 'M' + (x - 40) + ' 233h80v81h-10v-53h-59v53h-11Z', 313),
    ),
    ...[529, 1094].map((x) => front(x - 46, 650, 92, 99, 'M' + (x - 45) + ' 650h90v30h-90Z', 739)),
  ];
  cache.set(img, list);
  return list;
}

function cityLights(ctx, t, id, night) {
  const a = id === 'inner-stele' ? 1 : 0.4;
  pool(ctx, 840, 438, 36, '#fff275', 0.35 + a * 0.23 * Math.sin(t * 3));
  for (let i = 0; i < 3; i++) {
    const p = (i / 3 + t * 0.38) % 1;
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.82 * a;
    ctx.strokeStyle = '#fff4a2';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.ellipse(840, 525, 52 + 42 * p, 21 + 18 * p, 0, 0.12, 3.02);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const [x, y] of [
    [739, 506],
    [791, 444],
    [760, 477],
    [886, 440],
    [907, 477],
    [942, 504],
  ]) {
    pool(ctx, x, y, 9, '#6df8ec', 0.32 + 0.22 * Math.cos(t * 4 + x));
  }
  if (id === 'inner-tower' || night) {
    for (const [i, y] of [233, 207, 175, 151, 116, 83].entries()) {
      const s = 1 - Math.min(1, Math.abs((t % 4.4) - 0.38 * i - 0.65) / 1.2);
      for (let j = -2; j <= 2; j++) pool(ctx, 840 + j * (18 - i * 1.6), y, 14, '#ffc343', 0.19 + s * 0.72, 8);
    }
  }
}
function trades(ctx, t, id) {
  pool(ctx, 126, 554, 37 + 4 * Math.sin(8 * t), '#ff9200', 0.46 + 0.17 * Math.sin(t * 12.2));
  for (let i = 0; i < 20; i++) {
    const f = (i * 0.437 + t * (0.56 + (i % 6) * 0.07)) % 1;
    const x = 126 + Math.sin(i * 2.13) * (9 + 25 * f);
    const y = 565 - (id === 'inner-forge' ? 86 : 44) * f;
    ctx.globalAlpha = Math.sin(Math.PI * f);
    ctx.fillStyle = i % 3 ? '#fff1a4' : '#fb7c12';
    ctx.fillRect(Math.floor(x), Math.floor(y), 1.6, 2.5);
  }
  for (let i = 0; i < 34; i++) {
    const f = (i * 0.61 + t * 0.32) % 1;
    const x = 1525 + Math.sin(12 * f + i * 0.54) * (6 + f * 16) - f * 14;
    ctx.globalAlpha = Math.sin(f * Math.PI) * (id === 'inner-herb' ? 0.95 : 0.58);
    ctx.fillStyle = '#d6fffa';
    ctx.fillRect(x, 111 - 65 * f, 1.8, 2.8);
  }
  ctx.globalAlpha = 1;
}
function harbour(ctx, t, atFerry) {
  ctx.save();
  for (let i = 0; i < 164; i++) {
    const x = (i * 197 + t * 12) % 1671,
      y = 855 + ((i * 43) % 79);
    if (y < 884 && ((x > 781 && x < 897) || x > 1245 || (x > 377 && x < 541))) continue;
    ctx.globalAlpha = 0.46 * Math.max(0, Math.sin(t * 3 + i * 4));
    ctx.fillStyle = i % 4 ? '#fcffe2' : '#a7ffef';
    ctx.fillRect(x, y, 3 + (i % 9), 1.5);
  }
  for (let i = 0; i < 21; i++) {
    const x = 1334 + Math.cos(t * 1.5 + i) * 5 + i * 2;
    const y = 875 + i * 2.9;
    ctx.globalAlpha = (1 - i / 21) * (0.6 + 0.18 * Math.cos(t * 1.4 + i));
    ctx.fillStyle = i % 3 ? '#ffebbc' : '#fe9350';
    ctx.fillRect(x, y, 9 + 12 * Math.sin(t + i * 1.7), 1.6);
  }
  for (let i = 0; i < (atFerry ? 4 : 2); i++) {
    const phase = (i / 4 + t * 0.34) % 1;
    ctx.globalAlpha = (1 - phase) * 0.74;
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#f9ffdb';
    ctx.beginPath();
    ctx.ellipse(1324, 858, 54 + phase * 92, 8 + phase * 32, 0, 0.5, 2.85);
    ctx.stroke();
  }
  ctx.restore();
}

export function innerArt(img, access, porter, visitor) {
  let guest;
  let sequenceStart = 0;
  return {
    figureScale: FIGURE_SCALE,
    backdrop: {
      pixelZoom: true,
      img,
      x: 0,
      y: 0,
      u: 0,
      v: 0,
      w: img.width,
      h: img.height,
      s: 2560 / img.width,
      crisp: false,
    },
    foregrounds: fronts(img),
    view() {
      if (!this.activity) return null;
      const [x, y, zoom] = shots[this.activity.id];
      if (this.activity.id === 'inner-sword') {
        // Tilt down with the visitor on the stairs, then return to the hall.
        const t = (this.clock - this.activity.start) % 16;
        const track = this.quiet ? 0 : Math.max(0, Math.min(1, (t - 6) / 3.4, (14.7 - t) / 2.7));
        const tilt = track * track * (3 - 2 * track);
        return frame('inner', { x: x * S, y: (y + tilt * 112) * S }, zoom, 0.5);
      }
      return frame('inner', { x: x * S, y: y * S }, zoom, 0.5);
    },
    residents(npcs, images) {
      const list = [];
      const t = this.clock;
      function add(atlas, x, y, w, h, ax, ay, u, v, s, dir) {
        if (!atlas) return;
        s *= FIGURE_SCALE;
        const footX = x * S,
          footY = y * S;
        list.push({
          img: atlas,
          x: footX - ax * s * dir,
          y: footY - ay * s,
          footX,
          footY,
          u,
          v,
          w,
          h,
          s,
          dir,
          crisp: false,
        });
      }
      function resident(key, x, y, dir) {
        const {
          src,
          cell: [w, h],
          anchor: [ax, ay],
          row,
        } = npcs[key];
        const n = [0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 0][Math.floor(t * 3 + x) % 12];
        add(images.get(src), x, y, w, h, ax, ay, n * w, row * h, 0.21, dir);
      }
      resident('pierScout', 875, 378, -1);
      resident('shrineGuard', 761, 560, 1);
      resident('steward', 916, 567, -1);
      // Replay the arrival on entering the close view. Preserve its phase
      // on exit so neither the sword nor the visitor jumps on screen.
      if (this.activity?.id === 'inner-sword') sequenceStart = this.activity.start;
      guest = visitor ? galleryPose(this.quiet ? 3.8 : Math.max(0, t - sequenceStart)) : null;
      if (guest) drawVisitor(add, visitor, guest, 0.23);
      resident('talismanMaster', 206, 230, -1);
      if (this.slot !== 'night') {
        resident('arenaMaster', 853, 282, -1);
        resident('herbalist', 1417, 221, 1);
        resident('alchemist', 1320, 354, -1);
        resident('blacksmith', 185, 604, -1);
        resident('nightMerchant', 410, 605, 1);
        resident('gatherer', 1209, 595, -1);
        resident('boatman', 1216, 811, 1);
        resident('librarian', 626, 325, 1);
        resident('noodleVendor', 551, 741, 1);
        resident('farewellGuest', 810, 811, 1);
        resident('storyteller', 893, 615, 1);
        // Keep the carriers on the shop fronts and away from the stele plinth.
        for (const [left, right, y, phase] of [
          [292, 709, 621, 0],
          [952, 1361, 375, 224],
          [956, 1192, 811, 79],
        ]) {
          const len = right - left,
            dist = (t * 33 + phase) % (len * 2);
          const index = Math.floor(dist / 2.6) % 8;
          add(
            porter,
            this.fog && y === 811 ? left + 25 : left + Math.min(dist, len * 2 - dist),
            y,
            256,
            192,
            128,
            168,
            this.fog && y === 811 ? 512 : (index % 4) * 256,
            this.fog && y === 811 ? 0 : Math.floor(index / 4) * 192,
            0.22,
            dist < len ? 1 : -1,
          );
        }
      } else {
        resident('nightMerchant', 556, 614, -1);
        resident('boatman', 1151, 811, 1);
      }
      return list;
    },
    paint(ctx) {
      const { hero, slot, activity, clock: t, end, quiet } = this;
      const id = activity?.id;
      const elapsed = quiet ? 1.7 : activity ? t - activity.start : t;
      ctx.save();
      ctx.scale(S, S);
      light(ctx, slot, t, { x: hero.x / 2, y: hero.y / 2 }, lamps);
      if (guest) galleryProps(ctx, guest);
      cityLights(ctx, elapsed, id, slot === 'night');
      trades(ctx, t, id);
      harbour(ctx, t, id === 'inner-ferry');
      for (const [gate, y] of [
        ['inner-east-tea', 373],
        ['inner-east-quay', 618],
      ]) {
        if (access[gate].kind === 'closed')
          pool(ctx, 1652, y, 113, slot === 'night' ? '#345569' : '#e4efe6', 0.94, 33);
      }
      ctx.restore();
      if (!activity) drawSteps(ctx, hero, end, t);
    },
  };
}
