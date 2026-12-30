import { loadImage } from './assets.js';
import { INNER_SCALE } from './region-roads.js';

// Resident sheets have five right-facing gestures. The carrier sheet has
// two rows of four left-facing walk frames, with the soles at (128,168).
const roles = {
  porter: { height: 130, poses: [2], fps: 1 },
  elder: { npc: 'steward', poses: [0, 0, 0, 1, 2, 3, 3, 4, 2, 1, 0, 0], fps: 2.6 },
  performer: { npc: 'farewellGuest', poses: [0, 1, 2, 3, 4, 4, 4, 3, 2, 1, 0, 0], fps: 4 },
  messenger: { npc: 'talismanMaster', poses: [0, 0, 1, 2, 3, 3, 4, 4, 4, 4, 1, 0], fps: 3 },
  guard: { npc: 'shrineGuard', poses: [0, 0, 0, 1, 2, 2, 1, 0, 0, 3, 4, 3], fps: 2 },
  woman: { npc: 'nightMerchant', poses: [0, 0, 1, 2, 3, 4, 3, 4, 3, 2, 1], fps: 3 },
  child: { npc: 'librarian', size: 0.71, poses: [0, 0, 1, 2, 3, 4, 3, 2, 1], fps: 3.5 },
  musician: { npc: 'zitherCultivator', poses: [0, 1, 2, 1, 0, 1, 3, 4, 3, 1], fps: 3 },
  lantern: { npc: 'pierScout', poses: [0, 1, 2, 3, 4, 4, 3, 2, 1], fps: 2.2, carry: 2 },
  merchant: { npc: 'noodleVendor', poses: [0, 1, 2, 3, 4, 2, 3, 4, 1], fps: 2.4 },
};

// One compact strip per role, half the source resolution. Keep a single
// sole anchor for gestures, both strides and mirrored versions.
const W = 112, H = 96, AX = 56, AY = 83;
const WALK = 5;
const cache = new WeakMap();

function dyeCostume(ctx, role) {
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, H);
  const { data, width } = pixels;
  // Shift the sea-green robe to vermilion and bring out the courier's
  // blue silk. Preserve the skin, yellow slip and warm metal trim.
  for (let i = 31 * width * 4; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (role === 'messenger') {
      if (b > r + 12 && b > g + 8 && b > 48) {
        data[i] = r * 0.74;
        data[i + 1] = g * 1.36;
        data[i + 2] = b * 1.55;
      }
      continue;
    }
    if (g <= r + 3 || g < 32 || b < r - 6) continue;
    data[i] = Math.min(255, g * 1.58 + 18);
    data[i + 1] = 0.32 * g;
    data[i + 2] = 0.4 * g;
  }
  ctx.putImageData(pixels, 0, 0);
}

function makeStrip(role, meta, sheet, porter) {
  const canvas = document.createElement('canvas');
  canvas.width = W * (WALK + 8);
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';

  // Use the actual alternating shoe contacts under the robes. Lower the
  // walking crop on long skirts and keep the watchman's staff intact.
  function carrier(index, x, legsOnly) {
    const crop = legsOnly ? 130 : 0;
    const width = legsOnly ? 0.82 : 1;
    ctx.save();
    ctx.translate(x + AX, AY);
    ctx.scale(-0.5 * width, 0.5);
    ctx.drawImage(porter, (index % 4) * 256, Math.floor(index / 4) * 192 + crop,
      256, 192 - crop, -128, crop - 168, 256, 192 - crop);
    ctx.restore();
  }
  if (!meta) {
    carrier(2, 2 * W, false);
    for (let i = 0; i < 8; i++) carrier(i, (WALK + i) * W, false);
    return canvas;
  }
  const [w, h] = meta.cell;
  const [ax, ay] = meta.anchor;
  for (let i = 0; i < WALK; i++) {
    ctx.drawImage(sheet, i * w, meta.row * h, w, h,
      i * W + AX - ax / 2, AY - ay / 2, w / 2, h / 2);
  }
  if (role === 'performer' || role === 'messenger') dyeCostume(ctx, role);
  if (!porter) return canvas;
  const poseX = W * (roles[role].carry || 0);
  const hem = ['performer', 'woman', 'musician'].includes(role) ? 80 : 75;
  for (let i = 0; i < 8; i++) {
    const x = (WALK + i) * W;
    const lift = [0, 1, 2, 1][i % 4];
    carrier(i, x, true);
    ctx.drawImage(canvas, poseX, 0, W, hem, x, -lift, W, hem);
    if (role === 'guard') {
      ctx.drawImage(canvas, poseX + 30, hem, 9, 10, x + 30, hem - lift, 9, 10);
    }
  }
  return canvas;
}

// Long silk follows the raised wrist. Coordinates here are relative to
// the feet in the original five gesture cells, before mirroring.
const cuffs = [[24, -69], [34, -77], [35, -91], [45, -97], [45, -109]];
function sleeve(ctx, pose, time) {
  const [x, y] = cuffs[pose];
  const sway = Math.sin(time * Math.PI * 2 / 3);
  const tail = Math.sin(time * Math.PI * 4 / 3 - 0.8);
  const u = x + 15 + 15 * pose + 10 * sway;
  const v = y + 54 + 16 * tail;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + 65, y + sway * 37, u - 35, v - 12, u, v);
  ctx.bezierCurveTo(u - 56, v + 13, x + 54, y + 26 + sway * 37, x, y + 19);
  ctx.closePath();
  ctx.fillStyle = '#fff2d7';
  ctx.fill();
  ctx.strokeStyle = '#c7343e';
  ctx.lineWidth = 4;
  ctx.stroke();
}

// A folded dispatch lifts from the disciple's yellow slip as he looks up.
function dispatch(ctx, phase) {
  const t = (phase - 6) / 4;
  if (t < 0 || t >= 1) return;
  ctx.translate(19 + t * 77, -80 - t * (18 + t * 47));
  ctx.globalAlpha *= Math.min(1, t * 7, (1 - t) * 6);
  const wing = Math.cos(t * 6 * Math.PI) * 11;
  ctx.beginPath();
  ctx.moveTo(-14, -wing);
  ctx.lineTo(14, -4);
  ctx.lineTo(-3, 7);
  ctx.closePath();
  ctx.fillStyle = '#fff6bb';
  ctx.fill();
  ctx.strokeStyle = '#b37829';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b42d20';
  ctx.fillRect(-2, -1, 5, 5);
}

async function prepare(manifest) {
  const sprites = new Map();
  const [porter, audience] = await Promise.all([
    loadImage(manifest.regionPorter), loadImage(manifest.regionAudience),
  ]);
  await Promise.all(Object.entries(roles).map(async ([role, spec]) => {
    const meta = manifest.actors?.npcs?.[spec.npc];
    const sheet = spec.npc ? await loadImage(meta?.src) : porter;
    if (sheet) sprites.set(role, makeStrip(role, meta, sheet, porter));
  }));

  // The scene owns paths and clocks. Pass an individual time offset for
  // each resident, or a fixed clock and moving=false for reduced motion.
  function person(ctx, role, x, y, scale = 1, facing = 1, clock = 0, moving = false) {
    const strip = sprites.get(role);
    if (!strip || scale <= 0) return;
    const spec = roles[role];
    const size = (20 * scale * (spec.size || 1)) / (spec.height || 148);
    const time = Math.max(0, clock);
    const phase = (time * spec.fps) % spec.poses.length;
    const stepping = moving && porter;
    const pose = stepping ? WALK + Math.floor(time * (role === 'child' ? 15 : 12)) % 8
      : spec.poses[Math.floor(phase)];
    if (Array.isArray(ctx)) {
      const s = size * INNER_SCALE * 2;
      const footX=x*INNER_SCALE, footY=y*INNER_SCALE;
      ctx.push({ img:strip, x:footX-AX*s*facing, y:footY-AY*s, footX, footY,
        u:pose*W, v:0, w:W, h:H, s, dir:facing, crisp:false });
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing < 0 ? -size : size, size);
    ctx.fillStyle = 'rgba(47, 29, 48, 0.15)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, 29, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!stepping && role === 'performer') sleeve(ctx, pose, time);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(strip, pose * W, 0, W, H, -AX * 2, -AY * 2, W * 2, H * 2);
    if (!stepping && role === 'messenger') dispatch(ctx, phase);
    ctx.restore();
  }
  // The audience faces away from the camera. Anchor their robes to the
  // seat plank, independently of the walking avatars' sole anchors.
  function seated(ctx,index,x,y) {
    if (!audience) return;
    const size = index === 2 ? 16 : 18;
    const cell = audience.width/4;
    ctx.save();
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(audience,(index%4)*cell,Math.floor(index/4)*cell,cell,cell,
      x-size/2,y-size+1,size,size);
    ctx.restore();
  }
  return { person, seated };
}

export async function makeTownLife(manifest) {
  if (!cache.has(manifest)) cache.set(manifest, prepare(manifest));
  return cache.get(manifest);
}
