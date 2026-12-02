import {
  loadActorAtlas,
  drawActorSprite,
  roofShade,
  standingHeight,
} from './actors.js';
import { drawHerb, drawWorkProp, inspectedHerb } from './scene-work.js';

// Feet and patrol endpoints are measured in pixels on each painting.
// Disciples share the player’s perspective and leave the road open.
const plates = {
  outside: {
    width: 960,
    people: [
      // Gate court, entrance stairs and the small sparring terrace.
      { at: [361, 508], action: 'talk', female: true },
      { at: [371, 510], action: 'talk', left: true, offset: 1.3 },
      {
        walk: [
          [399, 497],
          [474, 496],
        ],
        offset: 1,
      },
      { at: [504, 508], action: 'stand', female: true, left: true },
      {
        walk: [
          [422, 378],
          [438, 372],
        ],
        offset: 4.7,
      },
      { at: [649, 447], action: 'sword', offset: 0.7 },
      { at: [666, 442], action: 'sword', left: true, offset: 2.1 },
      { at: [691, 449], action: 'sword', female: true, offset: 1.6 },
      { at: [708, 445], action: 'sword', left: true, offset: 2.7 },
      // Maple court, the dining tables and the approaches to the western pond.
      {
        walk: [
          [349, 331],
          [373, 336],
        ],
        female: true,
        offset: 2.3,
      },
      { at: [387, 336], action: 'talk', left: true, offset: 1.3 },
      {
        walk: [
          [462, 343],
          [492, 340],
        ],
        offset: 4.3,
        female: true,
      },
      { at: [535, 331], action: 'talk', female: true },
      { at: [550, 330], action: 'talk', left: true, offset: 2.1 },
      { at: [467, 320], action: 'talk', female: true, offset: 1.1 },
      { at: [461.1, 316.8], cup: [465.2, 312.5], offset: 1.4 },
      { at: [527.4, 320.5], cup: [523, 315.1], female: true, offset: 5.8 },
      { at: [513, 324], action: 'talk', left: true, offset: 0.7 },
      {
        walk: [
          [281, 312.5],
          [300, 314],
        ],
        offset: 3,
        female: true,
      },
      { at: [216, 322], action: 'talk', left: true, offset: 0.6 },
      { at: [225, 307], action: 'stand', female: true, offset: 1.7 },
      // The two formations face their instructor across the engraved floor.
      { at: [505, 233], action: 'lesson', female: true, offset: 0.7 },
      { at: [517, 225], action: 'lesson', offset: 1.3 },
      { at: [530, 217], action: 'lesson', female: true, offset: 2.1 },
      { at: [543, 209], action: 'lesson', offset: 0.3 },
      { at: [515, 238], action: 'lesson', offset: 2.3 },
      { at: [527, 231], action: 'lesson', female: true, offset: 1.9 },
      { at: [602, 225], action: 'teach', offset: 3.3 },
      { at: [668, 232], action: 'lesson', left: true, offset: 1.5 },
      {
        at: [680, 225],
        action: 'lesson',
        left: true,
        female: true,
        offset: 0.9,
      },
      { at: [693, 218], action: 'lesson', left: true, offset: 0.1 },
      {
        at: [705, 212],
        action: 'lesson',
        left: true,
        female: true,
        offset: 2.7,
      },
      { at: [686, 236], action: 'lesson', left: true, offset: 1.9 },
      {
        at: [698, 228],
        action: 'lesson',
        left: true,
        female: true,
        offset: 1.3,
      },
      {
        walk: [
          [655, 182],
          [690, 180],
        ],
        offset: 7,
      },
      // Garden duties, north gallery and eastern meditation platform.
      // Each pair of root positions is inside a planted bed, beside its footpath.
      {
        walk: [
          [314.5, 216.5],
          [328.3, 217],
        ],
        roots: [
          [311.7, 219.7],
          [331.3, 219.6],
        ],
        offset: 0.6,
      },
      {
        walk: [
          [342.25, 217.2],
          [340.95, 221.3],
        ],
        roots: [
          [345.4, 216.7],
          [345, 221.5],
        ],
        water: true,
        offset: 3.6,
      },
      {
        walk: [
          [362.2, 227.45],
          [370.6, 226.25],
        ],
        roots: [
          [365.4, 229.25],
          [373.2, 228.8],
        ],
        female: true,
        offset: 5.5,
      },
      { at: [400, 209], action: 'talk', left: true, offset: 0.2 },
      {
        walk: [
          [355, 129],
          [391, 129],
        ],
        offset: 3,
      },
      { at: [869, 187], action: 'sit', left: true },
      {
        walk: [
          [787, 346],
          [838, 352],
        ],
        offset: 2,
        female: true,
      },
    ],
    // Canopy centre, radius, drop, number, autumn leaf.
    foliage: [
      [324, 425, 15, 27, 8],
      [357, 405, 9, 18, 4],
      [543, 362, 15, 31, 7],
      [417, 285, 32, 40, 11, true],
      [286, 237, 15, 20, 5],
      [752, 200, 20, 29, 9],
      [575, 143, 14, 22, 5],
      [778, 148, 12, 20, 5],
      [88, 328, 8, 22, 4],
      [751, 454, 8, 21, 4],
      [330, 102, 8, 17, 4],
    ],
    // Ellipses lie in open air, below the built terraces and above the distant peaks.
    mist: [
      [148, 487, 116, 30],
      [61, 421, 78, 26],
      [40, 253, 70, 24],
      [118, 77, 108, 19],
      [240, 76, 66, 16],
      [848, 74, 118, 20],
      [877, 142, 75, 22],
      [924, 487, 56, 22],
      [803, 517, 46, 17],
    ],
  },
  dorm: {
    width: 480,
    people: [
      {
        walk: [
          [157, 207],
          [202, 197],
        ],
        female: true,
        offset: 1.8,
      },
      { at: [342, 162], action: 'sit', left: true, offset: 2.7 },
    ],
    foliage: [
      [68, 10, 25, 38, 5, true],
      [439, 27, 15, 32, 4, true],
    ],
    bamboo: true,
  },
  hall: {
    width: 480,
    people: [
      { at: [75, 261], action: 'talk', offset: 1, left: true },
      {
        walk: [
          [213, 201],
          [246, 187],
        ],
        female: true,
        offset: 5,
      },
    ],
    foliage: [[11, 181, 8, 30, 3]],
  },
  spring: {
    width: 768,
    people: [
      {
        walk: [
          [330, 366],
          [432, 358],
        ],
        offset: 0.9,
      },
      { at: [557, 172], action: 'talk', female: true, offset: 1.9 },
    ],
    foliage: [
      [712, 19, 30, 49, 9],
      [694, 123, 16, 32, 4],
      [505, 231, 14, 32, 4],
    ],
    mist: [[62, 58, 81, 20]],
  },
};

const actions = {
  stand: [0, 4, 2],
  walk: [1, 8, 7],
  back: [2, 8, 7],
  sword: [3, 12, 7],
  talk: [4, 8, 4],
  sit: [5, 4, 2],
  plant: [6, 6, 4],
};
const tau = Math.PI * 2;

function pose(person, time, sceneId, width) {
  const t = time + (person.offset || 0);
  let [x, y] = person.at || person.walk[0];
  let action = person.action || 'stand';
  let left = person.left || false;
  let frameTime = t,
    work = null,
    tending = null,
    stroke = 0;
  if (person.walk) {
    const end = person.walk[1];
    const dx = end[0] - x,
      dy = end[1] - y;
    const duration =
      Math.hypot(dx, dy) /
      (standingHeight(sceneId, (y + end[1]) / 2, width) * 0.78);
    const dwell = person.roots ? 3.9 : 1.8;
    const cycle = t % ((duration + dwell) * 2);
    const returning = cycle >= duration + dwell;
    const leg = cycle % (duration + dwell);
    const amount = Math.min(1, leg / duration);
    const progress = returning ? 1 - amount : amount;
    x += dx * progress;
    y += dy * progress;
    left = (returning ? -dx : dx) < 0;
    if (leg < duration) action = (returning ? -dy : dy) < -3 ? 'back' : 'walk';
    if (person.roots) {
      if (leg >= duration) {
        tending = person.roots[returning ? 0 : 1];
        left = tending[0] < x;
        const elapsed = leg - duration;
        action = 'plant';
        // Stand up at each end of the kneel. Lower the tool twice per plant.
        const kneeling = elapsed >= 0.32 && elapsed < dwell - 0.45;
        stroke = kneeling
          ? Math.sin((Math.PI * (elapsed - 0.32)) / 1.52) ** 2
          : 0;
        frameTime = kneeling ? (stroke < 0.45 ? 0 : 0.75) : 1.0;
      }
      work = { kind: person.water ? 'water' : 'hoe', target: tending, stroke };
    }
  } else if (person.cup) {
    action = 'talk';
    left = person.female ? person.cup[0] > x : person.cup[0] < x;
    const beat = t % 6.7;
    const lift = Math.max(
      0,
      Math.min(1, (beat - 1.1) / 0.85, (4.5 - beat) / 0.95),
    );
    work = {
      kind: 'tea',
      target: person.cup,
      lift: lift * lift * (3 - 2 * lift),
    };
  } else if (action === 'lesson' || action === 'teach') {
    // The instructor demonstrates, then the two lines repeat the same stroke.
    const beat =
      (time + (action === 'teach' ? 0 : 3.6 + (person.offset || 0) * 0.1)) %
      6.8;
    action = beat < 2.22 ? 'sword' : 'stand';
    if (action === 'sword') frameTime = beat * 0.77;
  }
  const [row, count, fps] = actions[action];
  return {
    x,
    y,
    h: standingHeight(sceneId, y, width),
    left,
    row: row + (person.female ? 7 : 0),
    frame: Math.floor(frameTime * fps) % count,
    tending,
    stroke,
    work,
  };
}

// Prepaint the feathered cloud once. Fractal noise breaks up the lower edge like the
// painted sea of clouds. Reusing the texture avoids per-frame filters and gradients.
function makeWisp() {
  const mask = document.createElement('canvas');
  mask.width = 150;
  mask.height = 52;
  const g = mask.getContext('2d');
  const pixels = g.createImageData(mask.width, mask.height);
  function lattice(x, y) {
    const v = Math.sin(x * 168.7 + y * 211.9 + 11.37) * 43827.239;
    return v - Math.floor(v);
  }
  function noise(x, y) {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const fx = x - ix,
      fy = y - iy;
    const tx = fx * fx * (3 - 2 * fx),
      ty = fy * fy * (3 - 2 * fy);
    const top = lattice(ix, iy) * (1 - tx) + lattice(ix + 1, iy) * tx;
    const bottom =
      lattice(ix, iy + 1) * (1 - tx) + lattice(ix + 1, iy + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  }
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const u = (x + 0.5) / mask.width,
        v = (y + 0.5) / mask.height;
      const taper = Math.sin(Math.PI * u);
      const middle = 0.56 - taper * (noise(u * 8, 1.1) - 0.3) * 0.36;
      const shape = Math.max(
        0,
        1 - ((v - middle) / 0.48) ** 2 - ((u - 0.5) * 2) ** 2,
      );
      const detail =
        noise(u * 9, v * 3.3) * 0.65 + noise(u * 22, v * 8.7) * 0.35;
      const density = Math.max(0, shape * (detail + 0.56) - 0.26);
      const light = Math.max(0, 1 - v) * 0.8 + detail * 0.2;
      const p = (y * mask.width + x) * 4;
      pixels.data[p] = 176 + 75 * light;
      pixels.data[p + 1] = 179 + 70 * light;
      pixels.data[p + 2] = 201 + 45 * light;
      pixels.data[p + 3] = 220 * Math.min(1, density * 1.5);
    }
  }
  g.putImageData(pixels, 0, 0);
  return mask;
}

export function createSceneLife(atlas = loadActorAtlas()) {
  const wisp = makeWisp();
  let lastPlate,
    lastTime,
    figures = [];

  return function draw(
    ctx,
    sceneId,
    origin,
    worldScale,
    width,
    height,
    time,
    reducedMotion,
    playerY,
    foreground = false,
    clipActor,
    herbStroke = 0,
    bitmap,
    detailAt,
  ) {
    const plate = plates[sceneId];
    if (!plate) return false;
    const scale = (worldScale * 1000) / plate.width;
    const feetY = (playerY * plate.width) / 1000;
    const left = -origin.x / scale,
      top = -origin.y / scale;
    const right = left + width / scale,
      bottom = top + height / scale;
    const visible = (x, y, w, h) =>
      x + w > left && x - w < right && y + h > top && y - h < bottom;
    const t = reducedMotion ? 0 : time;
    let moving = false;
    ctx.save();
    ctx.translate(origin.x, origin.y);
    ctx.scale(scale, scale);

    if (!foreground && !reducedMotion) {
      for (const [i, cloud] of (plate.mist || []).entries()) {
        const [x, y, w, h] = cloud;
        if (!visible(x, y, w * 0.65, h)) continue;
        moving = true;
        for (let j = 0; j < 2; j++) {
          const phase = (t / (23 + i * 1.3) + i * 0.431 + j / 2) % 1;
          ctx.globalAlpha = 0.68 * Math.sin(Math.PI * phase) ** 2;
          ctx.drawImage(
            wisp,
            x - w / 2 + (phase - 0.5) * w * 0.58,
            y - h / 2 + 2 * Math.sin(t * 0.21 + i),
            w,
            h,
          );
        }
      }
      for (const [i, canopy] of (plate.foliage || []).entries()) {
        const [x, y, radius, drop, count, leaf] = canopy;
        if (!visible(x + radius * 0.4, y + drop / 2, radius + 15, drop / 2 + 4))
          continue;
        moving = true;
        for (let n = 0; n < count; n++) {
          const seed = i * 3.71 + n * 1.91;
          const p = (t / (3.1 + (n % 4) * 0.57) + n * 0.618 + i * 0.31) % 1;
          const sway = seed + p * tau;
          const px =
            x + Math.sin(seed * 3.6) * radius + p * 9 + Math.sin(sway) * 3.4;
          const py = y + Math.cos(seed * 2.9) * 3.1 + drop * p;
          const size = (plate.width === 480 ? 1.3 : 0.95) + (n % 3) * 0.23;
          ctx.globalAlpha = 0.88 * Math.min(1, 7 * p, 5 * (1 - p));
          ctx.fillStyle = plate.bamboo
            ? '#a49a4e'
            : leaf
              ? n % 2
                ? '#c45f38'
                : '#d98644'
              : n % 2
                ? '#f5c3d3'
                : '#d781a5';
          ctx.beginPath();
          ctx.ellipse(
            px,
            py,
            size,
            size * (0.23 + Math.abs(Math.cos(2 * sway)) * 0.34),
            sway * 0.82,
            0,
            tau,
          );
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    if (lastPlate !== plate || lastTime !== t) {
      figures = plate.people
        .map((person) => pose(person, t, sceneId, plate.width))
        .sort((a, b) => a.y - b.y);
      lastPlate = plate;
      lastTime = t;
    }
    if (
      sceneId === 'outside' &&
      inspectedHerb[1] > feetY === foreground &&
      visible(...inspectedHerb, 4, 5)
    ) {
      drawHerb(
        ctx,
        inspectedHerb,
        herbStroke,
        inspectedHerb[0] + 1,
        bitmap,
        detailAt,
      );
    }
    if (atlas.complete && atlas.naturalWidth) {
      for (const figure of figures) {
        const root = figure.tending;
        if (!root || root[1] > feetY !== foreground || !visible(...root, 4, 5))
          continue;
        drawHerb(ctx, root, figure.stroke, figure.x, bitmap, detailAt);
      }
      for (const figure of figures) {
        const { x, y, h, left: mirror, row, frame } = figure;
        if (y > feetY !== foreground || !visible(x, y - h / 2, h, h)) continue;
        moving = true;
        ctx.save();
        clipActor?.(ctx, x, y, h, plate.width);
        ctx.translate(x, y);
        drawActorSprite(
          ctx,
          atlas,
          row,
          frame,
          h,
          mirror,
          sceneId,
          false,
          roofShade(sceneId, x, y, plate.width),
        );
        ctx.restore();
        if (figure.work) {
          ctx.save();
          clipActor?.(ctx, x, y, h, plate.width, true);
          ctx.translate(x, y);
          drawWorkProp(ctx, figure);
          ctx.restore();
        }
      }
    }
    ctx.restore();
    return moving && !reducedMotion;
  };
}
