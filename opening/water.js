// One texel of the portrait maps to one texel in the basin. Only the
// reflection at the waterline breaks into waves.
import { getPortraitSprite } from './portrait.js';

const THEMES = {
  0: {
    mood: 'river',
    deep: '#162c2f',
    mid: '#285153',
    edge: '#426863',
    glint: '#f2c87d',
    ripple: '#d9b47a',
  },
  1: {
    mood: 'port',
    deep: '#151e31',
    mid: '#2e4155',
    edge: '#485e71',
    glint: '#f0aa64',
    ripple: '#d79e6c',
  },
  2: {
    mood: 'island',
    deep: '#112939',
    mid: '#224c60',
    edge: '#3b6b77',
    glint: '#d4ebe6',
    ripple: '#9cc8c5',
  },
  still: {
    mood: 'water',
    deep: '#11282d',
    mid: '#235056',
    edge: '#39646a',
    glint: '#edd29c',
    ripple: '#b8cfc5',
  },
};

const SIZE = 212;
const CX = SIZE / 2;
const CY = CX + 1;
const RX = 101;
const RY = 98;
const GLINTS = [
  [24, 119, 18],
  [156, 149, 21],
  [50, 184, 30],
  [113, 195, 16],
  [41, 53, 12],
  [171, 66, 14],
];

// A low-resolution, faceless silhouette shared by all undecided drafts.
// Build it once so changing the eventual look can't leak through the water.
let sharedShadow = null;
function silhouette() {
  if (sharedShadow) return sharedShadow;
  const shadow = document.createElement('canvas');
  shadow.width = shadow.height = 50;
  const pen = shadow.getContext('2d');
  pen.drawImage(getPortraitSprite({ hair: 2, region: -1 }), 0, 0, 50, 50);
  pen.globalCompositeOperation = 'source-in';
  pen.fillStyle = '#0c1b23';
  pen.fillRect(0, 0, 50, 50);
  sharedShadow = shadow;
  return shadow;
}

function makeBasinLayer(theme) {
  const layer = document.createElement('canvas');
  layer.width = layer.height = SIZE;
  const pen = layer.getContext('2d');
  pen.fillStyle = theme.deep;
  pen.fillRect(0, 0, SIZE, SIZE);
  pen.fillStyle = theme.mid;
  pen.beginPath();
  pen.ellipse(CX, CY - 7, 92, 83, 0, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = theme.edge;
  pen.beginPath();
  pen.ellipse(CX - 10, CY - 20, 59, 50, 0, 0, Math.PI * 2);
  pen.fill();
  return layer;
}

function makeRimLayer(theme) {
  const layer = document.createElement('canvas');
  layer.width = layer.height = SIZE;
  const pen = layer.getContext('2d');
  const ring = (rx, ry, start = 0, end = Math.PI * 2) => {
    pen.beginPath();
    pen.ellipse(CX, CY, rx, ry, 0, start, end);
    pen.stroke();
  };
  pen.strokeStyle = '#140b0e';
  pen.lineWidth = 2;
  ring(RX, RY);
  pen.strokeStyle = theme.glint;
  pen.globalAlpha = 0.38;
  pen.lineWidth = 1;
  ring(RX - 2, RY - 2, Math.PI * 1.08, Math.PI * 1.92);
  pen.strokeStyle = theme.ripple;
  pen.globalAlpha = 0.22;
  ring(RX - 2, RY - 2, Math.PI * 0.14, Math.PI * 0.86);
  return layer;
}

const themeLayers = new Map();
function getThemeLayers(theme) {
  let pair = themeLayers.get(theme);
  if (!pair) {
    pair = { base: makeBasinLayer(theme), rim: makeRimLayer(theme) };
    themeLayers.set(theme, pair);
  }
  return pair;
}

export function createWaterReflection(canvas) {
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const basinClip = new Path2D();
  basinClip.ellipse(CX, CY, RX, RY, 0, 0, Math.PI * 2);
  const calmClip = new Path2D();
  calmClip.ellipse(115, 109, 53, 53, 0, 0, Math.PI * 2);
  calmClip.rect(0, 0, SIZE, SIZE);

  let raf = null;
  let motion = true;
  let pal = THEMES.still;
  let layers = getThemeLayers(pal);
  let shadow;
  let sprite;
  const ripples = [];

  function addRipple(nx = 0.5, ny = 0.77, strength = 1) {
    if (!motion) return;
    const x = Math.round(nx * SIZE);
    const y = Math.round(ny * SIZE);
    // Taps over the face start their wave just beyond the cheeks.
    const distance = Math.hypot(x - 115, (y - 109) * 1.5);
    ripples.push({
      x,
      y,
      radius: sprite === shadow ? 4 : Math.max(4, 64 - distance),
      start: performance.now(),
      strength,
    });
    if (ripples.length > 5) ripples.shift();
  }

  function oval(x, y, rx, ry, start = 0, end = Math.PI * 2) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, start, end);
  }

  function surface(t) {
    ctx.drawImage(layers.base, 0, 0);
    ctx.fillStyle = pal.deep;
    for (let y = 8; y < SIZE; y += 6) {
      const wave = Math.round(Math.sin(t * 0.9 + y * 0.11) * 4);
      ctx.globalAlpha = y > SIZE * 0.66 ? 0.26 : 0.1;
      ctx.fillRect(10 + wave, y, SIZE - 20, 2);
    }
    ctx.globalAlpha = 1;
  }

  function advanceRipples(now) {
    let energy = 0;
    for (let i = ripples.length - 1; i >= 0; i--) {
      const { radius, start, strength } = ripples[i];
      const age = Math.max(0, now - start) / 1000;
      const r = radius + 81 * age;
      const alpha = 0.85 * strength * Math.exp(-2.32 * age);
      if (alpha < 0.04 || r > radius + 60 + strength * 30) {
        ripples.splice(i, 1);
        continue;
      }
      ripples[i].r = r;
      ripples[i].alpha = alpha;
      energy = Math.max(energy, alpha);
    }
    return energy;
  }

  function rings() {
    if (!ripples.length) return;
    ctx.save();
    if (sprite !== shadow) {
      // Leave a calm area around the face, including the larger child pose.
      ctx.clip(calmClip, 'evenodd');
    }
    ctx.strokeStyle = pal.ripple;
    ctx.lineWidth = 1;
    for (const { x, y, r, alpha } of ripples) {
      ctx.globalAlpha = alpha * 0.8;
      oval(x, y, Math.round(r), Math.round(r * 0.42));
      ctx.stroke();
      if (r > 12) {
        ctx.globalAlpha = alpha * 0.35;
        oval(x, y, Math.round(r * 0.7), Math.round(r * 0.29));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function reflection(t, energy) {
    if (sprite === shadow) {
      for (let row = 0; row < shadow.height; row++) {
        const dx = Math.round(Math.sin(row * 0.48 + t * 2) * (4 + energy * 4));
        ctx.globalAlpha = 0.44 + 0.14 * Math.sin(row * 2 + t);
        ctx.drawImage(shadow, 0, row, 50, 1, 6 + dx, 13 + row * 4, 200, 4);
      }
    } else {
      // Keep the full forehead, eyes, face marks and chin perfectly still.
      ctx.drawImage(sprite, 0, 0, 200, 146, 6, 13, 200, 146);
      for (let row = 146; row < 200; row += 2) {
        const depth = (row - 146) / 54;
        const sway = Math.sin(row * 0.17 + t * 1.75) * (2 + energy * 4);
        const dx = motion ? Math.round(sway * depth) : 0;
        ctx.globalAlpha = 1 - depth * depth;
        ctx.drawImage(sprite, 0, row, 200, 2, 6 + dx, row + 13, 200, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFrame(now) {
    const t = motion ? now / 1000 : 0.6;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.clip(basinClip);
    surface(t);
    const energy = advanceRipples(now);
    reflection(t, energy);
    rings();

    ctx.fillStyle = pal.glint;
    GLINTS.forEach(([x, y, length], i) => {
      const sway = Math.round(Math.sin(t * 1.4 + i * 1.9) * (3 + energy * 5));
      ctx.globalAlpha =
        0.32 + 0.1 * Math.sin(t * 1.8 + i * 2.3) + energy * 0.25;
      ctx.fillRect(x + sway, y, length, 1);
    });
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.drawImage(layers.rim, 0, 0);
    if (motion) raf = requestAnimationFrame(drawFrame);
  }

  function stop() {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    ripples.length = 0;
  }

  return {
    update(next) {
      const previous = sprite;
      pal = THEMES[next.region] || THEMES.still;
      layers = getThemeLayers(pal);
      motion = next.motion !== false;
      // The live draft mutates in place. The cache resolves each appearance
      // to a distinct, immutable portrait, even when the look object is reused.
      if (next.unformed || !next.look) {
        shadow ??= silhouette();
        sprite = shadow;
      } else {
        sprite = getPortraitSprite(next.look, next.young, pal.mood);
        if (sprite !== previous)
          addRipple(0.43, 0.78, previous === shadow ? 1.25 : 0.85);
      }
      if (!motion) stop();
      if (raf === null) drawFrame(performance.now());
    },
    ripple: addRipple,
    stop,
  };
}
