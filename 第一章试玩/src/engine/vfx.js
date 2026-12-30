// HD-2D Visual Effects & 4-Time-of-Day Atmospheric Lighting Layer (1280x720).
// Wave 2 Combat 2.0: Shift dash foot dust, 35ms hitstop, Mastery Lv1-3 evolved art VFX,
// elemental combos, enemy shield/safe-ring boss telegraphs, shrine 3-lantern beams, 10-scene ambients.
import { STAGE_WIDTH, STAGE_HEIGHT, getSceneDef, getDepthScale } from './scenes.js';
import { HERO_BASE_SCALE, MASTER_BASE_SCALE, computeFlightLift } from './actors.js';

const TAU = Math.PI * 2;
const CHEST_LIFT = 34;
const SPELL_SCALE = 0.72;

const GOLD = '#ffda83';
const IVORY = '#fff9da';
const INK = '#221935';
const TEAL = { aura: '#25f5ff', edge: '#97fffd', core: '#f5fff7', dark: '#087782' };
const RED = { aura: '#ff5128', edge: '#ff9e56', core: '#fff3cd', dark: '#9a2828' };
const WOLF_PAL = { aura: '#3ef0b2', edge: '#ff6c52', core: '#f8ffe5', dark: '#184b44' };

const ART_COLORS = {
  sword: TEAL,
  spear: { aura: '#ff8045', edge: '#ffc68a', core: IVORY, dark: '#8d361c' },
  saber: { aura: '#9675ff', edge: '#ddc9ff', core: '#fffaff', dark: '#542c8f' },
  metal: { aura: '#ffd631', edge: '#ffea75', core: IVORY, dark: '#9c6812' },
  wood: { aura: '#80ea47', edge: '#ceff83', core: '#f0ffce', dark: '#20683c' },
  water: { aura: '#39afff', edge: '#97eeff', core: '#ebffff', dark: '#1158a8' },
  fire: { aura: '#ff4311', edge: '#ffae24', core: '#fff6c1', dark: '#8f220e' },
  earth: { aura: '#ffb436', edge: '#ffdb80', core: IVORY, dark: '#6d3e1d' },
};

const STAR_PATH = new Path2D('M0 -1.35L.14 -.17L1 0L.14 .17L0 1.35L-.14 .17L-1 0L-.14 -.17Z');
const LEAF_PATH = new Path2D('M0 0L-6 -2L-4 -3L-6 -6L-2 -4L-1 -8L1 -4L5 -6L4 -3L7 -2L1 0L0 3Z');
const BAMBOO_LEAF = new Path2D('M0 0Q6 -3 13 0Q6 3 0 0Z');
const SHIELD_PATH = new Path2D('M0 -72L50 -36V36L0 72L-50 36V-36Z');

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function drawPath(ctx, d, fill, stroke, width = 1.5) {
  const p = typeof d === 'string' ? new Path2D(d) : d;
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(p);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
}

function halo(ctx, x, y, rx, ry, color, alpha) {
  if (alpha <= 0.005) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(0.38, color + '77');
  g.addColorStop(1, color + '00');
  ctx.globalAlpha *= clamp01(alpha);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function star(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = color;
  ctx.fill(STAR_PATH);
  ctx.restore();
}

function ellipseStroke(ctx, x, y, rx, ry, color, width = 1.5, from = 0, to = TAU) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, from, to);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function drawPendantEmblem(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  halo(ctx, 0, 0, 20, 15, GOLD, 0.72);
  drawPath(ctx, 'M0 -9L8 0L0 9L-8 0Z', '#20524a', GOLD, 1.8);
  star(ctx, 0, 0, 4, IVORY);
  ctx.restore();
}

// --- 4-Time-of-Day Dynamic Atmospheric Grading ---
function drawTimeOfDayLighting(ctx, sceneDef, timeSlot, clock, reducedMotion) {
  if (!timeSlot || sceneDef.interior) return;
  const slot = timeSlot;
  // Courtyard swaps between daylight (morning/noon) and moonlight (dusk/night)
  if (sceneDef.id === 'courtyard') {
    if (slot === 'morning') {
      ctx.fillStyle = 'rgba(255, 224, 152, 0.08)';
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    } else if (slot === 'dusk') {
      ctx.fillStyle = 'rgba(218, 96, 52, 0.14)';
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    }
    return;
  }

  // Moon Bridge artwork is already moonlit twilight; apply only subtle tinting so full moon & pagoda stay crisp
  if (sceneDef.id === 'moon-bridge') {
    if (slot === 'morning' || slot === 'noon') {
      ctx.fillStyle = 'rgba(180, 214, 244, 0.08)';
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    } else if (slot === 'dusk') {
      ctx.fillStyle = 'rgba(176, 98, 92, 0.12)';
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    } else if (slot === 'night') {
      ctx.fillStyle = 'rgba(10, 16, 44, 0.18)';
      ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    }
    return;
  }

  ctx.save();
  if (slot === 'morning') {
    const grad = ctx.createLinearGradient(0, 0, STAGE_WIDTH, STAGE_HEIGHT * 0.8);
    grad.addColorStop(0, 'rgba(255, 214, 138, 0.14)');
    grad.addColorStop(0.6, 'rgba(255, 228, 175, 0.05)');
    grad.addColorStop(1, 'rgba(255, 210, 145, 0.02)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  } else if (slot === 'dusk') {
    const grad = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
    grad.addColorStop(0, 'rgba(218, 92, 48, 0.18)');
    grad.addColorStop(0.55, 'rgba(186, 86, 56, 0.11)');
    grad.addColorStop(1, 'rgba(56, 28, 48, 0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
  } else if (slot === 'night') {
    const grad = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
    grad.addColorStop(0, 'rgba(9, 15, 48, 0.58)');
    grad.addColorStop(0.55, 'rgba(13, 21, 56, 0.50)');
    grad.addColorStop(1, 'rgba(8, 12, 36, 0.56)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    // Cool indigo-silver moonlight veil from upper right
    halo(ctx, 1020, 100, 290, 170, '#8fb8ff', 0.14 + (reducedMotion ? 0 : 0.02 * Math.sin(clock * 1.4)));
  }
  ctx.restore();
}

// --- Old Shrine 3-Lantern Visual States & Water-Array Beams ---
function readLanternState(story, index) {
  const lanterns = story?.shrine?.lanterns;
  if (!lanterns) return false;
  if (Array.isArray(lanterns)) {
    const v = lanterns[index];
    return typeof v === 'boolean' ? v : Number(v) > 0;
  }
  const keys = ['left', 'mid', 'right'];
  const v = lanterns[keys[index]];
  return typeof v === 'boolean' ? v : Number(v) > 0;
}

function drawShrineLanternFx(ctx, sceneDef, story, clock, reducedMotion) {
  if (sceneDef.id !== 'old-shrine') return;
  const spots = (sceneDef.hotspots || []).filter((h) => h.propType === 'shrine-lantern');
  if (!spots.length) return;

  const solved = Boolean(
    story?.shrine?.puzzleSolved ||
      story?.shrine?.aligned ||
      (Array.isArray(story?.shrine?.lanterns) &&
        story.shrine.lanterns.length === 3 &&
        story.shrine.lanterns.every(Boolean)),
  );
  const pulse = reducedMotion ? 0.6 : 0.55 + 0.25 * Math.sin(clock * 3.4);
  const litPositions = [];

  for (const h of spots) {
    const lit = solved || readLanternState(story, h.lanternIndex ?? 0);
    const fy = h.y - 56;
    if (lit) {
      litPositions.push({ x: h.x, y: fy });
      halo(ctx, h.x, fy, 56, 50, solved ? '#64ffe2' : '#ffd27a', (solved ? 0.44 : 0.34) * pulse);
      // Warm glowing firebox core directly inside the painted carved lantern window
      ctx.save();
      ctx.fillStyle = solved ? '#b8fff0' : '#fff0b8';
      ctx.globalAlpha = 0.85;
      ctx.fillRect(Math.round(h.x - 6), Math.round(fy - 6), 12, 12);
      ctx.restore();
      star(ctx, h.x, fy, solved ? 6.5 : 4.2, IVORY);
    }
  }

  if (litPositions.length >= 2) {
    ctx.save();
    ctx.strokeStyle = solved ? 'rgba(104, 255, 224, 0.72)' : 'rgba(255, 214, 128, 0.35)';
    ctx.lineWidth = solved ? 3.0 : 1.6;
    ctx.setLineDash(solved ? [] : [8, 6]);
    if (!reducedMotion && !solved) ctx.lineDashOffset = -clock * 24;
    ctx.beginPath();
    ctx.moveTo(litPositions[0].x, litPositions[0].y);
    for (let i = 1; i < litPositions.length; i++) {
      ctx.lineTo(litPositions[i].x, litPositions[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function getSceneFloorClipY(sceneDef) {
  if (Number.isFinite(sceneDef?.floorClipY)) return sceneDef.floorClipY;
  return Math.max(310, (sceneDef?.combatBounds?.minY ?? 360) - 8);
}

// --- Subtle Animated Water Shimmer Streaks (respects reducedMotion) ---
function drawWaterShimmer(ctx, sceneDef, timeSlot, clock) {
  const id = sceneDef?.id;
  const isNight = timeSlot === 'night';
  const isDusk = timeSlot === 'dusk';
  const tint = isNight ? '#a8deff' : isDusk ? '#ffd28e' : '#d8fff8';

  const drawBand = (xMin, xMax, yMin, yMax, count, skipRange = null) => {
    for (let i = 0; i < count; i++) {
      const phase = clock * (1.35 + (i % 4) * 0.28) + i * 1.93;
      const blink = Math.max(0, Math.sin(phase));
      if (blink < 0.08) continue;
      const drift = Math.sin(clock * 0.65 + i * 2.1) * 14;
      const x = xMin + (((i * 113 + 37) % Math.max(1, xMax - xMin)) + drift);
      if (skipRange && x > skipRange[0] && x < skipRange[1]) continue;
      const y = yMin + ((i * 41 + 13) % Math.max(1, yMax - yMin));
      const len = 12 + blink * 22;
      ctx.fillStyle = i % 3 === 0 ? '#fff6d8' : tint;
      ctx.globalAlpha = blink * (isNight ? 0.34 : 0.42);
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(len), 2);
    }
    ctx.globalAlpha = 1;
  };

  if (id === 'craft-lane') {
    drawBand(556, 718, 418, 492, 8);
  } else if (id === 'medicinal-valley') {
    drawBand(338, 892, 128, 300, 14);
  } else if (id === 'moon-bridge') {
    drawBand(110, 1170, 158, 336, 16);
  } else if (id === 'river-pier') {
    drawBand(70, 1210, 244, 380, 14, [540, 760]);
  } else if (id === 'ferry-deck') {
    // Strictly clamped to open ocean behind the deck railing (x: 195..1075, y: 18..152), zero mast/stairs overlap!
    drawBand(212, 1026, 20, 146, 14);
  }
}

// --- In-Place Atmospheric State VFX for Grounded Painted Props (Wave 8) ---
function drawPaintedPropStateFx(ctx, sceneDef, story, visibleHotspots, clock, reducedMotion) {
  const sid = sceneDef.id;
  const pulse = reducedMotion ? 0.55 : 0.45 + 0.25 * Math.sin(clock * 2.7);
  ctx.save();

  if (sid === 'courtyard') {
    // 1. NW masonry hearth embers & subtle alchemical steam wisps above painted stove
    halo(ctx, 269, 325, 22, 11, '#ff7d30', 0.28 + pulse * 0.14);
    halo(ctx, 269, 293, 20, 14, '#ffb864', 0.12 + pulse * 0.08);
    if (!reducedMotion) {
      for (let i = 0; i < 4; i++) {
        const u = (clock * 0.26 + i * 0.25) % 1;
        const sx = 269 + Math.sin(clock * 2.1 + i * 1.9) * 8;
        const sy = 284 - u * 44;
        const r = Math.sin(Math.PI * u);
        halo(ctx, sx, sy, 8 + u * 8, 6 + u * 5, '#fff0d8', r * 0.16);
      }
      for (let i = 0; i < 3; i++) {
        const u = (clock * 0.38 + i * 0.33) % 1;
        const ex = 269 + Math.sin(clock * 3.4 + i * 2.5) * 9;
        const ey = 324 - u * 34;
        ctx.fillStyle = '#ffd27a';
        ctx.globalAlpha = Math.sin(Math.PI * u) * 0.85;
        ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // 2. Eastern maple stone bench meditation cushion serene jade-gold qi motes
    halo(ctx, 1118, 347, 28, 12, '#7ef5dc', 0.1 + pulse * 0.08);
    if (!reducedMotion) {
      for (let i = 0; i < 4; i++) {
        const u = (clock * 0.18 + i * 0.27) % 1;
        const mx = 1118 + Math.sin(clock * 1.6 + i * 2.2) * 16;
        const my = 347 - u * 36;
        const r = Math.sin(Math.PI * u);
        halo(ctx, mx, my, 4.5, 4.5, i % 2 ? '#ffe49e' : '#7ef5dc', r * 0.42);
        ctx.fillStyle = IVORY;
        ctx.globalAlpha = r * 0.72;
        ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  } else if (sid === 'academy-hall') {
    // Warm candle flicker halo atop painted scroll desk candle
    const flick = reducedMotion ? 0 : Math.sin(clock * 8.2) * 0.05;
    halo(ctx, 426, 336, 16, 16, '#ffb248', 0.28 + flick);
    halo(ctx, 426, 336, 6, 6, '#fff4cc', 0.55 + flick);
  } else if (sid === 'medicinal-valley') {
    // 1. Stone spring basin emerald steam wisps
    halo(ctx, 590, 344, 34, 12, '#62f2d2', 0.14 + pulse * 0.08);
    if (!reducedMotion) {
      for (let i = 0; i < 5; i++) {
        const u = (clock * 0.22 + i * 0.2) % 1;
        const sx = 590 + Math.sin(clock * 1.8 + i * 1.7) * 14;
        const sy = 336 - u * 46;
        const r = Math.sin(Math.PI * u);
        halo(ctx, sx, sy, 9 + u * 9, 6 + u * 5, '#d8fff4', r * 0.18);
      }
    }
    // 2. Crimson nine-leaf lotus luminous pollen aura (extinguishes after harvest until regrown)
    const lotusVis = visibleHotspots?.['rare-herb-node'];
    const lotusReady = lotusVis
      ? lotusVis.indicator === 'gather' || lotusVis.tag === '毒蟾盘踞'
      : story?.gathering?.['rare-herb-node'] == null;
    if (lotusReady) {
      halo(ctx, 1082, 294, 28, 22, '#ff6848', 0.22 + pulse * 0.16);
      halo(ctx, 1082, 292, 14, 12, '#ffe088', 0.28 + pulse * 0.16);
      if (!reducedMotion) {
        for (let i = 0; i < 5; i++) {
          const u = (clock * 0.24 + i * 0.21) % 1;
          const px = 1082 + Math.sin(clock * 2.2 + i * 2.3) * 15;
          const py = 304 - u * 44;
          const r = Math.sin(Math.PI * u);
          halo(ctx, px, py, 4.5, 4.5, i % 2 ? '#ffd268' : '#ff6c50', r * 0.52);
          ctx.fillStyle = '#fff4d4';
          ctx.globalAlpha = r * 0.8;
          ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  } else if (sid === 'cliff-pavilion') {
    // Jade-gold shimmer over cliff stone chest while unopened
    if (!story?.cliffPavilion?.chestOpened) {
      halo(ctx, 1122, 344, 28, 20, '#6cf2d8', 0.18 + pulse * 0.14);
      if (!reducedMotion) {
        for (let i = 0; i < 4; i++) {
          const u = (clock * 0.22 + i * 0.26) % 1;
          const gx = 1122 + Math.sin(clock * 1.9 + i * 2.1) * 16;
          const gy = 354 - u * 36;
          const r = Math.sin(Math.PI * u);
          halo(ctx, gx, gy, 4.5, 4.5, i % 2 ? '#ffe494' : '#6cf2d8', r * 0.48);
          ctx.fillStyle = IVORY;
          ctx.globalAlpha = r * 0.78;
          ctx.fillRect(Math.round(gx), Math.round(gy), 2, 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  } else if (sid === 'moon-bridge') {
    // Soft moonlit resonance glint over painted guqin strings
    const solved = !!story?.moonBridge?.zitherSolved;
    halo(ctx, 424, 362, 32, 10, solved ? '#7ef5dc' : '#b8dcff', (solved ? 0.22 : 0.12) + pulse * 0.08);
    if (!reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const u = (clock * 0.19 + i * 0.33) % 1;
        const zx = 424 + Math.sin(clock * 1.7 + i * 2.4) * 20;
        const zy = 364 - u * 32;
        const r = Math.sin(Math.PI * u);
        ctx.fillStyle = solved ? '#d4fff4' : '#e6f4ff';
        ctx.globalAlpha = r * 0.72;
        ctx.fillRect(Math.round(zx), Math.round(zy), 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  } else if (sid === 'hidden-grotto') {
    // 1. Obsidian spirit dais soft pulsing leyline glow
    halo(ctx, 640, 344, 66, 22, '#58f2ff', 0.16 + pulse * 0.12);
    // 2. Jade reliquary radiant aura while unopened (extinguishes after looting)
    if (!story?.grotto?.reliquaryOpened) {
      halo(ctx, 964, 352, 34, 26, '#5cf2ff', 0.22 + pulse * 0.16);
      halo(ctx, 964, 348, 16, 14, '#ffe694', 0.22 + pulse * 0.14);
      if (!reducedMotion) {
        for (let i = 0; i < 5; i++) {
          const u = (clock * 0.24 + i * 0.22) % 1;
          const rx = 964 + Math.sin(clock * 2.1 + i * 1.9) * 18;
          const ry = 360 - u * 44;
          const r = Math.sin(Math.PI * u);
          halo(ctx, rx, ry, 5, 5, i % 2 ? '#ffe494' : '#64f6ff', r * 0.54);
          ctx.fillStyle = '#e8ffff';
          ctx.globalAlpha = r * 0.82;
          ctx.fillRect(Math.round(rx), Math.round(ry), 2, 2);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  ctx.restore();
}

// --- Per-Scene Ambient Glow & Particles (All 16 Scenes) ---
function drawSceneAmbient(ctx, sceneDef, story, visibleHotspots, timeSlot, clock, reducedMotion) {
  const isNight = timeSlot === 'night';
  const isDusk = timeSlot === 'dusk';
  const nightBoost = isNight ? 2.15 : isDusk ? 1.35 : 1.0;
  const lanterns = sceneDef.lighting?.lanterns || [];
  const flickerAmp = isNight || isDusk ? 0.032 : 0.018;
  const flicker = reducedMotion
    ? 0
    : flickerAmp * Math.sin(clock * 3.1) + flickerAmp * 0.7 * Math.sin(clock * 6.7);
  ctx.save();
  if (isNight || isDusk) ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < lanterns.length; i++) {
    const l = lanterns[i];
    const perFlicker = reducedMotion ? 0 : flicker + 0.012 * Math.sin(clock * 4.7 + i * 1.9);
    halo(ctx, l.x, l.y, l.rx * (isNight ? 1.25 : 1), l.ry * (isNight ? 1.2 : 1), l.color, (l.alpha + perFlicker) * nightBoost);
    if ((isNight || isDusk) && l.groundPool) {
      // Warm amber ground spill on stone flagstones beneath night market stalls / lanterns
      halo(ctx, l.x, l.y + 84, l.rx * 1.35, 52, l.color, isNight ? 0.32 : 0.16);
    }
  }
  ctx.restore();
  drawShrineLanternFx(ctx, sceneDef, story, clock, reducedMotion);
  drawPaintedPropStateFx(ctx, sceneDef, story, visibleHotspots, clock, reducedMotion);
  if (reducedMotion) return;
  drawWaterShimmer(ctx, sceneDef, timeSlot, clock);

  const mode = sceneDef.ambient;
  if (mode === 'courtyard') {
    for (let i = 0; i < 14; i++) {
      const u = (clock * 0.08 + i * 0.37) % 1;
      const x = (i % 2 ? 1110 : 165) + 120 * Math.sin(i * 2.3 + u * 1.4);
      const y = 460 - u * 195 + 48 * Math.sin(i * 2);
      const r = Math.sin(Math.PI * u);
      halo(ctx, x, y, 5.5, 5.5, GOLD, r * 0.5);
      ctx.fillStyle = IVORY;
      ctx.fillRect(Math.round(x), Math.round(y), r * 2, r * 2);
    }
    for (let i = 0; i < 7; i++) {
      const u = (clock * (0.045 + 0.008 * (i % 4)) + i * 0.31) % 1;
      ctx.save();
      ctx.translate(1040 + 190 * Math.cos(i * 3.7) - u * 660 + 40 * Math.sin(u * 17 + i), -16 + u * 725);
      ctx.rotate(Math.sin(12 * u + i * 5) * 1.2);
      ctx.scale(0.85 + 0.25 * (i % 3), Math.cos(19 * u + i));
      ctx.globalAlpha = Math.min(0.95, (1 - u) * 5);
      drawPath(ctx, LEAF_PATH, i % 2 ? '#dd4622' : '#f66a30', '#8a271e', 0.75);
      ctx.restore();
    }
  } else if (mode === 'hall') {
    // Rising incense wisps & soft golden hall dust motes
    for (let i = 0; i < 8; i++) {
      const u = (clock * 0.14 + i * 0.21) % 1;
      const ix = 640 + Math.sin(clock * 1.4 + i * 1.5) * 28;
      const iy = 330 - u * 130;
      halo(ctx, ix, iy, 12 + u * 14, 10 + u * 8, '#f8e6c8', Math.sin(Math.PI * u) * 0.16);
    }
    for (let i = 0; i < 12; i++) {
      const u = (clock * 0.05 + i * 0.29) % 1;
      const dx = 220 + ((i * 83) % 840) + Math.sin(clock + i) * 18;
      const dy = 520 - u * 260;
      ctx.fillStyle = '#ffe5b0';
      ctx.globalAlpha = Math.sin(Math.PI * u) * 0.45;
      ctx.fillRect(Math.round(dx), Math.round(dy), 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'street') {
    const steam = sceneDef.lighting?.steamPos || { x: 426, y: 204 };
    for (let i = 0; i < 8; i++) {
      const u = (clock * 0.28 + i * 0.19) % 1;
      halo(ctx, steam.x + Math.sin(clock * 2.1 + i * 1.7) * 10, steam.y - u * 64, 12 + u * 12, 9 + u * 7, '#fff2df', Math.sin(Math.PI * u) * 0.24);
    }
    for (let i = 0; i < 6; i++) {
      const u = (clock * 0.05 + i * 0.29) % 1;
      ctx.save();
      ctx.translate(1120 - u * 980, 120 + (i % 3) * 165 + Math.sin(u * 14 + i) * 26);
      ctx.rotate(u * 5 + i);
      ctx.globalAlpha = Math.sin(Math.PI * u) * 0.8;
      drawPath(ctx, LEAF_PATH, i % 2 ? '#e6582a' : '#f4b036', '#8a271e', 0.65);
      ctx.restore();
    }
    for (let i = 0; i < 10; i++) {
      const blink = Math.max(0, Math.sin(clock * 2.5 + i * 1.8));
      ctx.fillStyle = '#c8fff8';
      ctx.globalAlpha = blink * 0.52;
      ctx.fillRect(Math.round(820 + ((i * 47) % 420)), Math.round(570 + ((i * 29) % 130)), 8 + blink * 10, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'market') {
    // Rising furnace sparks on left + warm paper-lantern glow motes
    for (let i = 0; i < 14; i++) {
      const u = (clock * 0.22 + i * 0.23) % 1;
      const sx = 240 + Math.sin(i * 3.1) * 110 + Math.sin(clock * 3.2 + i) * 18;
      const sy = 410 - u * 170;
      const r = Math.sin(Math.PI * u);
      halo(ctx, sx, sy, 6, 6, '#ff8d38', r * 0.6);
      ctx.fillStyle = '#ffe59c';
      ctx.fillRect(Math.round(sx), Math.round(sy), 2.2, 2.2);
    }
  } else if (mode === 'slope') {
    for (let i = 0; i < 4; i++) {
      const u = (clock * 0.028 + i * 0.25) % 1;
      halo(ctx, 1340 - u * 1460, 365 + (i % 2) * 84 + Math.sin(clock * 0.7 + i) * 12, 165, 26, '#90e8de', 0.075);
    }
    if (!story?.slope?.herbHarvested) {
      for (let i = 0; i < 12; i++) {
        const u = (clock * 0.16 + i * 0.23) % 1;
        const baseX = i % 2 ? 1062 : 944;
        const baseY = i % 2 ? 366 : 516;
        const r = Math.sin(Math.PI * u);
        halo(ctx, baseX + Math.sin(clock * 2.0 + i * 2.1) * 22, baseY - u * 62, 7, 7, '#5ef2c8', r * 0.58);
      }
    }
  } else if (mode === 'bamboo') {
    // Drifting emerald bamboo leaves + spirit dew sparkles
    for (let i = 0; i < 12; i++) {
      const u = (clock * (0.05 + 0.008 * (i % 3)) + i * 0.27) % 1;
      ctx.save();
      ctx.translate(1240 - u * 1200 + Math.sin(u * 14 + i) * 32, 40 + u * 620);
      ctx.rotate(Math.sin(9 * u + i) * 0.9 - 0.3);
      ctx.globalAlpha = Math.sin(Math.PI * u) * 0.82;
      drawPath(ctx, BAMBOO_LEAF, i % 2 ? '#59b56c' : '#8ce08e', '#1c4228', 0.7);
      ctx.restore();
    }
    for (let i = 0; i < 10; i++) {
      const u = (clock * 0.12 + i * 0.31) % 1;
      const r = Math.sin(Math.PI * u);
      halo(ctx, 640 + Math.sin(i * 4.2) * 260, 480 - u * 180, 6, 6, '#9ef7c8', r * 0.45);
    }
  } else if (mode === 'shrine') {
    // Serene jade-gold spirit fireflies drifting around the weathered shrine
    for (let i = 0; i < 14; i++) {
      const u = (clock * 0.09 + i * 0.27) % 1;
      const fx = 180 + ((i * 77) % 920) + Math.sin(clock * 1.6 + i * 2.1) * 28;
      const fy = 490 - u * 210 + Math.cos(clock * 1.2 + i) * 18;
      const r = Math.sin(Math.PI * u);
      halo(ctx, fx, fy, 7, 7, i % 2 ? '#68ffe0' : '#ffda83', r * 0.55);
      ctx.fillStyle = IVORY;
      ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
    }
  } else if (mode === 'cave') {
    // Subterranean glowing mist ripples & floating jade-teal cave spores
    for (let i = 0; i < 5; i++) {
      const u = (clock * 0.035 + i * 0.21) % 1;
      halo(ctx, 1340 - u * 1480, 400 + (i % 3) * 78, 180, 30, '#3be2d2', 0.085);
    }
    for (let i = 0; i < 16; i++) {
      const u = (clock * 0.12 + i * 0.29) % 1;
      const sx = 180 + ((i * 69) % 940) + Math.sin(clock * 1.5 + i) * 24;
      const sy = 590 - u * 260;
      const r = Math.sin(Math.PI * u);
      halo(ctx, sx, sy, 6.5, 6.5, i % 3 === 0 ? '#ff6c52' : '#4cf5dc', r * 0.52);
    }
  } else if (mode === 'teahouse') {
    // Rising hot tea steam wisps + warm sunlit indoor dust motes + maple leaves drifting outside window
    const teaSteam = sceneDef.lighting?.steamSpots || [
      { x: 350, y: 420 },
      { x: 890, y: 430 },
    ];
    for (let sIdx = 0; sIdx < teaSteam.length; sIdx++) {
      const sp = teaSteam[sIdx];
      for (let i = 0; i < 5; i++) {
        const u = (clock * 0.24 + i * 0.2 + sIdx * 0.37) % 1;
        halo(
          ctx,
          sp.x + Math.sin(clock * 1.9 + i * 1.6 + sIdx) * 8,
          sp.y - u * 54,
          10 + u * 10,
          7 + u * 6,
          '#fff4e4',
          Math.sin(Math.PI * u) * 0.2,
        );
      }
    }
    for (let i = 0; i < 12; i++) {
      const u = (clock * 0.045 + i * 0.29) % 1;
      const dx = 180 + ((i * 89) % 920) + Math.sin(clock * 1.1 + i) * 16;
      const dy = 520 - u * 280;
      ctx.fillStyle = '#ffe9bd';
      ctx.globalAlpha = Math.sin(Math.PI * u) * 0.42;
      ctx.fillRect(Math.round(dx), Math.round(dy), 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'cliff') {
    // High-altitude cliff wind ribbons + drifting red/jade petals + distant river glints below
    for (let i = 0; i < 5; i++) {
      const u = (clock * 0.055 + i * 0.21) % 1;
      const wx = 1360 - u * 1500;
      const wy = 180 + (i % 3) * 115 + Math.sin(clock * 1.4 + i) * 18;
      halo(ctx, wx, wy, 150, 14, '#c4f2ff', 0.09);
    }
    for (let i = 0; i < 8; i++) {
      const u = (clock * (0.06 + 0.01 * (i % 3)) + i * 0.27) % 1;
      ctx.save();
      ctx.translate(1260 - u * 1240, 90 + u * 480 + Math.sin(u * 13 + i) * 28);
      ctx.rotate(u * 4.2 + i);
      ctx.globalAlpha = Math.sin(Math.PI * u) * 0.78;
      drawPath(ctx, BAMBOO_LEAF, i % 3 === 0 ? '#f08254' : '#7ae2a2', '#1f362c', 0.65);
      ctx.restore();
    }
    for (let i = 0; i < 10; i++) {
      const blink = Math.max(0, Math.sin(clock * 2.2 + i * 1.7));
      ctx.fillStyle = '#d4fff8';
      ctx.globalAlpha = blink * 0.45;
      ctx.fillRect(Math.round(620 + ((i * 59) % 580)), Math.round(148 + ((i * 23) % 110)), 8 + blink * 10, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'academy') {
    // Warm sunlit academy scroll dust motes + gentle gilded shaft rays
    for (let i = 0; i < 16; i++) {
      const u = (clock * 0.048 + i * 0.27) % 1;
      const dx = 160 + ((i * 73) % 960) + Math.sin(clock * 1.1 + i * 1.7) * 18;
      const dy = 560 - u * 310;
      const r = Math.sin(Math.PI * u);
      halo(ctx, dx, dy, 5, 5, '#ffe29c', r * 0.38);
      ctx.fillStyle = '#fff5d4';
      ctx.globalAlpha = r * 0.65;
      ctx.fillRect(Math.round(dx), Math.round(dy), 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'grotto') {
    // Ethereal subterranean frost-jade & violet spirit leyline motes + drifting mist
    for (let i = 0; i < 5; i++) {
      const u = (clock * 0.032 + i * 0.22) % 1;
      halo(ctx, 1340 - u * 1480, 380 + (i % 3) * 82, 185, 28, i % 2 ? '#54f0ff' : '#9c78ff', 0.09);
    }
    for (let i = 0; i < 18; i++) {
      const u = (clock * 0.11 + i * 0.23) % 1;
      const gx = 160 + ((i * 67) % 960) + Math.sin(clock * 1.7 + i) * 24;
      const gy = 620 - u * 300;
      const r = Math.sin(Math.PI * u);
      halo(ctx, gx, gy, 7, 7, i % 3 === 0 ? '#a88cff' : '#64f6ff', r * 0.56);
      ctx.fillStyle = '#e8ffff';
      ctx.globalAlpha = r * 0.72;
      ctx.fillRect(Math.round(gx), Math.round(gy), 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'valley') {
    // Drifting emerald medicinal valley mist + glowing herbal spores & warm fireflies
    for (let i = 0; i < 4; i++) {
      const u = (clock * 0.03 + i * 0.25) % 1;
      halo(ctx, 1340 - u * 1460, 390 + (i % 2) * 84 + Math.sin(clock * 0.8 + i) * 14, 175, 28, '#66f2b4', 0.085);
    }
    for (let i = 0; i < 16; i++) {
      const u = (clock * 0.12 + i * 0.27) % 1;
      const vx = 140 + ((i * 71) % 1000) + Math.sin(clock * 1.6 + i * 1.9) * 24;
      const vy = 580 - u * 270;
      const r = Math.sin(Math.PI * u);
      halo(ctx, vx, vy, 6.5, 6.5, i % 3 === 0 ? '#ffd878' : '#6cf5b8', r * 0.56);
      ctx.fillStyle = '#f2ffe8';
      ctx.globalAlpha = r * 0.72;
      ctx.fillRect(Math.round(vx), Math.round(vy), 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'bridge') {
    // Shimmering moonlit water glints + gentle warm-gold & jade nocturnal fireflies over broken bridge
    for (let i = 0; i < 16; i++) {
      const blink = Math.max(0, Math.sin(clock * 2.2 + i * 1.8));
      const gx = 100 + ((i * 77) % 1080);
      const gy = 250 + ((i * 23) % 120);
      ctx.fillStyle = i % 3 ? '#c8f0ff' : '#ffe29c';
      ctx.globalAlpha = blink * 0.48;
      ctx.fillRect(Math.round(gx), Math.round(gy), 8 + blink * 12, 2);
    }
    for (let i = 0; i < 14; i++) {
      const u = (clock * 0.085 + i * 0.29) % 1;
      const fx = 160 + ((i * 83) % 960) + Math.sin(clock * 1.5 + i * 2.3) * 28;
      const fy = 540 - u * 240 + Math.cos(clock * 1.1 + i) * 16;
      const r = Math.sin(Math.PI * u);
      halo(ctx, fx, fy, 7.5, 7.5, i % 2 ? '#ffe082' : '#7ef5dc', r * 0.58);
      ctx.fillStyle = IVORY;
      ctx.globalAlpha = r * 0.78;
      ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (mode === 'pier' || mode === 'deck') {
    for (let i = 0; i < 16; i++) {
      const blink = Math.max(0, Math.sin(clock * 2.4 + i * 1.9));
      const gx = mode === 'deck' ? 202 + ((i * 73) % 838) : 90 + ((i * 79) % 1120);
      const gy = mode === 'deck' ? 22 + ((i * 19) % 124) : 250 + ((i * 23) % 135);
      if (mode === 'pier' && gx > 550 && gx < 750) continue;
      ctx.fillStyle = i % 3 ? '#c2fff8' : '#ffd285';
      ctx.globalAlpha = blink * 0.52;
      ctx.fillRect(Math.round(gx), Math.round(gy), 9 + blink * 12, 2);
    }
    ctx.globalAlpha = 1;
    if (mode === 'pier') {
      halo(ctx, 652, 416, 58, 22, '#ffd282', 0.14 + 0.06 * Math.sin(clock * 2.8));
    }
  }
}

function drawPortalGlints(ctx, portals, clock, reducedMotion) {
  if (!portals || !portals.length) return;
  const pulse = reducedMotion ? 0.5 : 0.4 + 0.25 * Math.sin(clock * 2.6);
  for (const p of portals) {
    if (!p.allowed) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    halo(ctx, 0, 0, 32, 13, '#e0b86b', 0.22 * pulse);
    ellipseStroke(ctx, 0, 0, 20, 7.5, 'rgba(232, 198, 128, 0.52)', 1.3);
    star(ctx, 0, -2, 3 + pulse * 1.4, IVORY);
    ctx.restore();
  }
}

function drawSelectionRing(ctx, x, y, sceneId, isEnemy, clock, wardActive, reducedMotion) {
  const k = (isEnemy ? MASTER_BASE_SCALE : HERO_BASE_SCALE) * getDepthScale(sceneId, y);
  const rx = (isEnemy ? 24 : 18) * k;
  const ry = 6.5 * k;
  const col = isEnemy ? GOLD : TEAL.edge;
  ctx.save();
  ctx.translate(x, y);
  halo(ctx, 0, 1, rx * 1.35, 9 * k, col, 0.14);
  ellipseStroke(ctx, 0, 0, rx, ry, col + 'c2', 1.6, -0.18 * Math.PI, Math.PI * 1.18);
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(sign * rx, 0);
    drawPath(ctx, 'M-3.5 0L0 -2.4L3.5 0L0 2.4Z', col, INK, 0.7);
    ctx.restore();
  }
  if (wardActive) drawPendantEmblem(ctx, 0, 7 * k, 0.46 * k);
  else star(ctx, 0, 6 * k, (2 + (reducedMotion ? 0 : Math.sin(clock * 3) * 0.4)) * 0.68 * k, IVORY);
  ctx.restore();
}

function drawAimCue(ctx, player, cursor, locked) {
  if (locked || !cursor) return;
  const dx = cursor.x - player.x;
  const dy = cursor.y - (player.y - CHEST_LIFT);
  const len = Math.hypot(dx, dy);
  if (len < 12) return;
  const angle = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(player.x, player.y - CHEST_LIFT);
  ctx.rotate(angle);
  ctx.translate(28 + 20 * Math.abs(Math.sin(angle)) ** 3, 0);
  drawPath(ctx, 'M-5 -4L6 0L-5 4L-2 0Z', TEAL.edge, INK, 1);
  ctx.restore();
}

function drawFlightAura(ctx, hero, robe, moving, clock, reducedMotion, sceneId) {
  const lift = computeFlightLift(robe, clock, reducedMotion, sceneId, hero.y);
  if (lift <= 0) return;
  const k = HERO_BASE_SCALE * getDepthScale(sceneId, hero.y);
  const dir = hero.facing < 0 ? -1 : 1;
  const feetY = hero.y - lift - 2 * k;
  const isCloud = robe === 'cloud_robe';
  ctx.save();
  halo(ctx, hero.x - dir * 4 * k, feetY + 2, (moving ? 28 : 22) * k, 8 * k, isCloud ? '#a8e6ff' : '#d8f1ff', moving ? 0.32 : 0.22);
  ctx.translate(hero.x, feetY);
  ctx.scale(dir, 1);
  ctx.lineCap = 'round';
  const phase = reducedMotion ? 0 : clock;
  const reach = (moving ? 48 : 26) * k;
  for (let i = 0; i < 2; i++) {
    const y0 = (i === 0 ? -2 : 2.8) * k;
    const sway = reducedMotion ? 0 : Math.sin(phase * (moving ? 5.2 : 2.6) + i * 2.1) * (moving ? 3.2 : 1.7) * k;
    const len = reach - i * 8 * k;
    const grad = ctx.createLinearGradient(6 * k, y0, -len, y0 + sway);
    grad.addColorStop(0, 'rgba(246, 252, 255, 0)');
    grad.addColorStop(0.3, i === 0 ? 'rgba(220, 248, 255, 0.52)' : 'rgba(165, 224, 255, 0.36)');
    grad.addColorStop(1, 'rgba(182, 224, 248, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = i === 0 ? 2.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo((6 - i * 4) * k, y0);
    ctx.quadraticCurveTo(-len * 0.45, y0 + (i === 0 ? -4.5 : 3.5) * k + sway * 0.6, -len, y0 + sway);
    ctx.stroke();
  }
  ctx.restore();
}

// Two short streaks stay at the current foot position for the duration of 踏影步.
function drawDashDust(ctx, player) {
  const { x, y, vx, vy } = player;
  const speed = Math.hypot(vx, vy);
  if (!speed) return;
  const dx = vx / speed;
  const dy = vy / speed;
  ctx.save();
  ctx.beginPath();
  for (const side of [-4, 4]) {
    const length = side < 0 ? 32 : 24;
    ctx.moveTo(Math.round(x - dx * 9 - dy * side), Math.round(y - dy * 9 + dx * side));
    ctx.lineTo(Math.round(x - dx * length - dy * side), Math.round(y - dy * length + dx * side));
  }
  ctx.strokeStyle = '#efce91';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// --- Multi-Zone Telegraphs (line, circle, fan, AND Boss Phase 2 safe-ring!) ---
function drawTelegraphs(ctx, telegraphs, sceneDef) {
  if (!telegraphs || !telegraphs.length) return;
  const bounds = sceneDef.combatBounds || { minX: 80, maxX: 1200, minY: 320, maxY: 640 };

  for (const tg of telegraphs) {
    const progress = clamp01(tg.progress ?? 0);
    const radius = Math.max(18, tg.radius || 28);

    // Boss Phase 2 Safe-Ring Telegraph: True 2:1 perspective floor ellipse clipped strictly below cave wall seam (y >= 342)!
    if (tg.kind === 'safe-ring') {
      const sx = tg.targetX ?? tg.x ?? 640;
      const sy = tg.targetY ?? tg.y ?? 480;
      const safeR = Math.max(54, tg.radius || 96);
      const safeRy = safeR * 0.54;
      const arenaCx = (bounds.minX + bounds.maxX) * 0.5;
      const arenaCy = Math.max(468, (bounds.minY + bounds.maxY) * 0.5);
      const outerRx = (bounds.maxX - bounds.minX) * 0.58;
      const outerRy = outerRx * 0.34;
      const floorTop = getSceneFloorClipY(sceneDef);

      ctx.save();
      // Hard clip at scene floor curb so crimson floor tide NEVER climbs onto the waterfall backdrop!
      ctx.beginPath();
      ctx.rect(bounds.minX - 60, floorTop, bounds.maxX - bounds.minX + 120, STAGE_HEIGHT - floorTop);
      ctx.clip();

      // Even-odd punch-out using foreshortened 2:1 floor ellipses
      ctx.beginPath();
      ctx.ellipse(arenaCx, arenaCy, outerRx, outerRy, 0, 0, TAU);
      ctx.ellipse(sx, sy, safeR, safeRy, 0, 0, TAU, true);
      const peakA = 0.24 + 0.24 * progress;
      const waveGrad = ctx.createRadialGradient(sx, sy, safeR * 0.58, arenaCx, arenaCy, outerRx * 0.98);
      waveGrad.addColorStop(0, `rgba(224, 42, 46, ${peakA})`);
      waveGrad.addColorStop(0.55, `rgba(196, 28, 38, ${peakA * 0.85})`);
      waveGrad.addColorStop(0.84, `rgba(156, 18, 30, ${peakA * 0.42})`);
      waveGrad.addColorStop(1, 'rgba(120, 12, 24, 0)');
      ctx.fillStyle = waveGrad;
      ctx.fill('evenodd');

      // Subtle rippling 2:1 crimson tide contours converging toward the sanctuary edge
      for (let w = 0; w < 2; w++) {
        const rr = safeR + 28 + ((1 - progress + w * 0.5) % 1) * 190;
        ctx.save();
        ctx.globalAlpha = (1 - (rr - safeR) / 240) * 0.42;
        ellipseStroke(ctx, sx, sy, rr, rr * 0.54, '#ff6852', 1.8);
        ctx.restore();
      }

      // Glowing 2:1 safe sanctuary ellipse on the stone floor
      halo(ctx, sx, sy, safeR * 1.12, safeRy * 1.18, '#4ef5c8', 0.28 + 0.14 * progress);
      ellipseStroke(ctx, sx, sy, safeR, safeRy, '#5effd2', 3.2);
      ellipseStroke(
        ctx,
        sx,
        sy,
        safeR * (1 - progress * 0.16),
        safeRy * (1 - progress * 0.16),
        GOLD,
        2,
        -Math.PI / 2,
        TAU * progress - Math.PI / 2,
      );

      // Clear sanctuary label placed at the lower rim of the floor ellipse (clear of hero shield!)
      const labelY = sy + safeRy * 0.64;
      ctx.font = 'bold 15px "Songti SC", "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(14, 22, 24, 0.82)';
      ctx.fillRect(sx - 40, labelY - 12, 80, 22);
      ctx.strokeStyle = 'rgba(94, 255, 210, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(sx - 40, labelY - 12, 80, 22);
      ctx.fillStyle = '#d8fff4';
      ctx.fillText('入阵避潮', sx, labelY + 4);
      ctx.restore();
      continue;
    }

    if (tg.kind === 'fan') {
      const length = tg.length || 440;
      const spread = 0.3;
      const baseAngle = tg.angle ?? Math.atan2((tg.targetY ?? tg.y) - tg.y, (tg.targetX ?? tg.x + 100) - tg.x);
      ctx.save();
      ctx.beginPath();
      ctx.rect(bounds.minX - 60, bounds.minY - 50, bounds.maxX - bounds.minX + 120, bounds.maxY - bounds.minY + 120);
      ctx.clip();
      ctx.translate(tg.x, tg.y);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, length, baseAngle - spread - 0.08, baseAngle + spread + 0.08);
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 52, 34, ${0.18 + 0.14 * progress})`;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, length * progress, baseAngle - spread - 0.06, baseAngle + spread + 0.06);
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 88, 56, ${0.26 + 0.18 * progress})`;
      ctx.fill();

      for (const offset of [-spread, 0, spread]) {
        const a = baseAngle + offset;
        ctx.strokeStyle = 'rgba(255, 206, 160, 0.9)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([10, 6]);
        ctx.lineDashOffset = -progress * 42;
        ctx.beginPath();
        ctx.moveTo(18 * Math.cos(a), 18 * Math.sin(a));
        ctx.lineTo(Math.cos(a) * length, Math.sin(a) * length);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
      continue;
    }

    if (tg.kind === 'circle') {
      const tx = tg.targetX ?? tg.x;
      const ty = tg.targetY ?? tg.y;
      ctx.save();
      ctx.translate(tx, ty);
      halo(ctx, 0, 0, radius * 1.7, radius * 1.2, '#ff3729', 0.44 + 0.25 * progress);
      ctx.fillStyle = `rgba(255, 52, 36, ${0.2 + 0.2 * progress})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * 0.58, 0, 0, TAU);
      ctx.fill();
      ellipseStroke(ctx, 0, 0, radius, radius * 0.58, '#ff5f44', 2.8);
      ellipseStroke(ctx, 0, 0, radius * progress, radius * 0.58 * progress, '#ffe4ae', 2.2);
      ctx.restore();
      continue;
    }

    // Default 'line' telegraph
    const tx = tg.targetX ?? tg.x + Math.cos(tg.angle || 0) * (tg.length || 380);
    const ty = tg.targetY ?? tg.y + Math.sin(tg.angle || 0) * (tg.length || 380);
    const dx = tx - tg.x;
    const dy = ty - tg.y;
    const dist = Math.max(40, Math.hypot(dx, dy));
    const angle = Math.atan2(dy, dx);
    const corridorLen = Math.max(dist, tg.length || dist) + 160;

    ctx.save();
    ctx.beginPath();
    ctx.rect(bounds.minX - 60, bounds.minY - 50, bounds.maxX - bounds.minX + 120, bounds.maxY - bounds.minY + 120);
    ctx.clip();
    ctx.translate(tg.x, tg.y);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(16, 0, corridorLen, 0);
    grad.addColorStop(0, 'rgba(255, 76, 44, 0)');
    grad.addColorStop(0.18, `rgba(255, 62, 36, ${0.32 + 0.16 * progress})`);
    grad.addColorStop(0.76, `rgba(255, 44, 28, ${0.38 + 0.18 * progress})`);
    grad.addColorStop(1, 'rgba(255, 32, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(16, -radius, corridorLen - 16, radius * 2);

    ctx.fillStyle = 'rgba(255, 190, 124, 0.28)';
    ctx.fillRect(16, -radius * 0.55, Math.max(0, (dist - 16) * progress), radius * 1.1);

    ctx.setLineDash([10, 6]);
    ctx.lineDashOffset = -progress * 44;
    ctx.strokeStyle = '#ffbe94';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(Math.max(24, dist - radius * 0.5), 0);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 3; i++) {
      const cx = 24 + ((progress + i / 3) % 1) * Math.max(20, dist - radius - 24);
      drawPath(ctx, `M${cx - 6} -5L${cx + 1} 0L${cx - 6} 5`, null, '#ffe4b5', 1.8);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(tx, ty);
    halo(ctx, 0, 0, radius * 1.8, radius * 1.25, '#ff3729', 0.45 + 0.24 * progress);
    ellipseStroke(ctx, 0, 0, radius, radius * 0.62, '#78152c', 4);
    ellipseStroke(ctx, 0, 0, radius, radius * 0.62, '#ff5f44', 2.6);
    ellipseStroke(ctx, 0, 0, radius, radius * 0.62, '#ffe4ae', 2.2, -Math.PI / 2, TAU * progress - Math.PI / 2);
    const closing = radius + 14 * (1 - progress);
    ellipseStroke(ctx, 0, 0, closing, closing * 0.62, '#ff9878', 1.2);
    ctx.restore();
  }
}

// --- Ground Hazards (Wave 5: Venom Toad toxic floor puddles strictly BELOW actors!) ---
function drawGroundHazards(ctx, hazards, clock, reducedMotion) {
  if (!Array.isArray(hazards) || !hazards.length) return;
  for (const h of hazards) {
    const rx = Math.max(24, h.radius || 52);
    const ry = rx * 0.54;
    const fade = clamp01((h.remaining ?? 1) * 1.4);
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.globalAlpha = fade;
    halo(ctx, 0, 0, rx * 1.18, ry * 1.22, '#32e858', 0.34);
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
    grad.addColorStop(0, 'rgba(62, 214, 88, 0.52)');
    grad.addColorStop(0.65, 'rgba(30, 128, 56, 0.42)');
    grad.addColorStop(1, 'rgba(18, 64, 34, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fill();
    ellipseStroke(ctx, 0, 0, rx * 0.92, ry * 0.92, '#7ef254', 1.8);
    if (!reducedMotion) {
      for (let i = 0; i < 4; i++) {
        const u = (clock * 1.1 + i * 0.27) % 1;
        const bx = Math.cos(i * 2.1 + 0.5) * rx * 0.45;
        const by = Math.sin(i * 2.1 + 0.5) * ry * 0.45 - u * 8;
        ellipseStroke(ctx, bx, by, 3 + u * 4, 2 + u * 2.5, '#c6ff8c', 1.2);
      }
    }
    ctx.restore();
  }
}

// Combat simulates the shot from the player's feet. Bind the visual offset once
// at release so that walking or turning later cannot drag a shot along.
function releasedProjectile(proj, combat, releases) {
  if (proj.owner !== 'player' || proj.artId === 'earth') return proj;
  let origin = releases.get(proj.id);
  if (!origin) {
    const { player, enemy } = combat;
    const hand = player?.castHand;
    if (!hand || proj.age > 0.08) return proj;
    const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    const speed = Math.hypot(proj.vx, proj.vy);
    if (!speed) return proj;
    // The simulated projectile already starts ahead of the caster. Include that
    // distance when projecting the blade back to the palm on the first frame.
    const travel = Math.hypot(proj.x - player.x, proj.y - player.y);
    origin = {
      dx: hand.x - player.x,
      dy: hand.y - (player.y - CHEST_LIFT),
      lead: Math.max(0, travel / speed - proj.age),
      duration: Math.max(0.18, Math.min(0.48, distance / speed)),
    };
    releases.set(proj.id, origin);
  }
  const { dx, dy, lead, duration } = origin;
  const t = (proj.age + lead) / duration;
  if (t >= 1) return proj;
  // Ease back to the true flight path. Its tangent keeps the blade and trail
  // pointing along the same arc, including the last frame of the correction.
  const weight = (1 - t) ** 2 * (1 + t);
  const rate = (3 * t * t - 2 * t - 1) / duration;
  return {
    ...proj,
    x: Math.round(proj.x + dx * weight),
    y: Math.round(proj.y + dy * weight),
    angle: Math.atan2(proj.vy + dy * rate, proj.vx + dx * rate),
  };
}

// --- Distinct HD-2D Projectile Rendering (Mastery Lv 1..3 Evolved VFX + All Enemy Bolts) ---
function drawFlyingSword(ctx, proj, clock, reducedMotion, mastery = 1) {
  const pal = proj.owner === 'player' ? TEAL : RED;
  const age = proj.age || 0;
  const speed = Math.hypot(proj.vx || 0, proj.vy || 0) || 700;
  const travel = age * speed;
  const boost = mastery >= 3 ? 1.15 : mastery === 2 ? 1.07 : 1;
  const scale = Math.min(0.7 * SPELL_SCALE * boost, (travel + 26) / 185);
  const tail = Math.min(320 * SPELL_SCALE * boost, travel + 26) / Math.max(0.15, scale);

  ctx.save();
  ctx.globalAlpha *= clamp01(Math.min(proj.x, STAGE_WIDTH - proj.x, proj.y, STAGE_HEIGHT - proj.y) / 64);
  ctx.translate(proj.x, proj.y - CHEST_LIFT);
  ctx.rotate(proj.angle ?? Math.atan2(proj.vy, proj.vx));
  ctx.scale(scale, scale);

  if (!reducedMotion) {
    const haze = ctx.createLinearGradient(-tail, 0, 0, 0);
    haze.addColorStop(0, pal.aura + '00');
    haze.addColorStop(0.65, pal.aura + 'a0');
    haze.addColorStop(1, pal.core + '44');
    drawPath(ctx, `M0 0Q-100 -34 -${tail} 0Q-100 34 0 0Z`, haze);
  }
  halo(ctx, -78, 0, 128, 30, pal.aura, 0.62);
  ctx.translate(-82, 0);

  // Mastery Lv3 twin phantom echo swords flanking the main blade!
  if (mastery >= 3 && proj.owner === 'player') {
    for (const oy of [-28, 28]) {
      ctx.save();
      ctx.translate(-22, oy);
      ctx.scale(0.68, 0.68);
      ctx.globalAlpha = 0.72;
      drawPath(ctx, 'M-45 -7L59 -4L85 0L59 4L-45 7Z', pal.edge, GOLD, 1.5);
      drawPath(ctx, 'M-44 -5L58 -2L84 0H-46Z', pal.core);
      ctx.restore();
    }
  }

  drawPath(ctx, 'M-46 -4H-84L-87 0L-84 4H-45Z', '#163949', INK, 1.7);
  drawPath(ctx, 'M-45 -7L59 -4L85 0L59 4L-45 7Z', pal.edge, pal.dark, 1.8);
  drawPath(ctx, 'M-44 -6L58 -3L84 0H-46Z', pal.core);
  drawPath(ctx, 'M-58 0L-46 -9L-31 0L-46 9Z', GOLD, '#83551c', 1.4);
  star(ctx, -46, 0, 4.5, pal.core);
  const sway = reducedMotion ? 0 : 6 * Math.sin(clock * 36);
  const tassel = `M-88 0Q-96 4 -104 0T-127 ${sway}`;
  drawPath(ctx, tassel, null, '#852337', 5);
  drawPath(ctx, tassel, null, '#ff734f', 2.4);
  halo(ctx, 78, 0, 18, 18, pal.aura, 0.9);
  star(ctx, 80, 0, mastery >= 2 ? 8 : 6.5, pal.core);
  ctx.restore();
}

function drawEnemyBolt(ctx, proj, clock, reducedMotion) {
  const id = proj.artId || '';
  const pal =
    id.includes('remnant')
      ? { aura: '#ff3b5c', edge: '#b88aff', core: '#fff2f6', body: '#36142a' }
      : id.includes('tide') || id.includes('boss')
      ? { aura: '#ff4838', edge: '#68ffe8', core: '#fff5e0', body: '#2c1d3d' }
      : id.includes('golem') || id.includes('rock')
        ? { aura: '#ff9f38', edge: '#ffe082', core: IVORY, body: '#5a3a26' }
        : id.includes('serpent') || id.includes('water')
          ? { aura: '#30c8ff', edge: '#a2f6ff', core: '#f0ffff', body: '#124e6e' }
          : id.includes('toad') || id.includes('venom')
            ? { aura: '#38e862', edge: '#c6ff78', core: '#f6ffe5', body: '#1a4c28' }
            : id.includes('assassin') || id.includes('shadow')
              ? { aura: '#9848ff', edge: '#d8b4ff', core: '#fff5ff', body: '#1f1232' }
              : id.includes('guardian') || id.includes('frost') || id.includes('ice')
                ? { aura: '#5ef2ff', edge: '#d8fbff', core: '#ffffff', body: '#1c4f6e' }
                : id.includes('rival') || id === 'saber'
                  ? { aura: '#58b8ff', edge: '#d4f6ff', core: '#ffffff', body: '#1f3f68' }
                  : id.includes('rogue')
                    ? { aura: '#a84cff', edge: '#ff8a6b', core: '#fff2e8', body: '#2b1b3d' }
                    : { aura: WOLF_PAL.aura, edge: WOLF_PAL.edge, core: WOLF_PAL.core, body: '#1f5b4e' };

  ctx.save();
  ctx.translate(proj.x, proj.y - CHEST_LIFT);
  ctx.rotate(proj.angle ?? Math.atan2(proj.vy, proj.vx));
  ctx.scale(SPELL_SCALE, SPELL_SCALE);
  halo(ctx, -18, 0, 68, 28, pal.aura, 0.78);
  if (!reducedMotion) {
    const grad = ctx.createLinearGradient(-136, 0, 0, 0);
    grad.addColorStop(0, pal.aura + '00');
    grad.addColorStop(1, pal.edge + 'cc');
    drawPath(ctx, 'M0 0L-34 -18L-136 0L-34 18Z', grad);
  }
  drawPath(ctx, 'M10 0L-26 -24Q-8 0 -26 24Z', pal.body, pal.edge, 2.4);
  drawPath(ctx, 'M6 0L-20 -15Q-6 0 -20 15Z', pal.core);
  star(ctx, 0, 0, 8.5, pal.edge);
  ctx.restore();
}

export function drawProjectile(ctx, proj, clock, reducedMotion, mastery = 1) {
  const id = proj.artId || 'sword';
  if (proj.owner !== 'player') {
    if (id === 'sword') drawFlyingSword(ctx, proj, clock, reducedMotion, 1);
    else drawEnemyBolt(ctx, proj, clock, reducedMotion);
    return;
  }
  if (id === 'sword') {
    drawFlyingSword(ctx, proj, clock, reducedMotion, mastery);
    return;
  }

  const col = ART_COLORS[id] || TEAL;
  const t = reducedMotion ? 0 : clock;
  const speed = Math.hypot(proj.vx || 0, proj.vy || 0) || 600;
  const dist = (proj.age || 0) * speed;
  const masteryBoost = mastery >= 3 ? 1.18 : mastery === 2 ? 1.08 : 1;
  const size = Math.min(SPELL_SCALE * masteryBoost, (dist + 26) / 140);

  if (id === 'earth') {
    const dirX = Math.sign(proj.vx || 1) || 1;
    const count = mastery >= 3 ? 5 : 4;
    ctx.save();
    ctx.translate(proj.x, proj.y);
    for (let i = count - 1; i >= 0; i--) {
      const behind = i * 32 * SPELL_SCALE;
      if (dist < behind) continue;
      const dtBack = behind / speed;
      ctx.save();
      ctx.translate(-(proj.vx || 0) * dtBack, -(proj.vy || 0) * dtBack);
      ctx.scale(SPELL_SCALE * dirX * masteryBoost, masteryBoost);
      ctx.globalAlpha = 1 - i * 0.16;
      halo(ctx, 0, 0, 38, 12, col.aura, 0.85);
      ctx.scale(1, (1 - i * 0.18) * Math.min(1, (dist + 10) / 40));
      drawPath(ctx, 'M-22 0L-18 -29L0 -74L6 -24L12 0Z', '#a76231', col.edge, 2);
      drawPath(ctx, 'M-11 0L0 -74L6 -24L12 0Z', '#623421', GOLD, 1.2);
      drawPath(ctx, 'M-17 -31L0 -74L-10 -19Z', col.core);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(proj.x, proj.y - CHEST_LIFT);
  ctx.rotate(proj.angle ?? Math.atan2(proj.vy, proj.vx));
  ctx.scale(size, size);

  if (!reducedMotion) {
    const tail = Math.min(dist + 24, (id === 'metal' ? 440 : 240) * SPELL_SCALE) / Math.max(0.15, size);
    const trail = ctx.createLinearGradient(-tail, 0, 0, 0);
    trail.addColorStop(0, col.aura + '00');
    trail.addColorStop(1, col.edge);
    const halfH = id === 'metal' ? (mastery >= 3 ? 9 : 5) : 20;
    drawPath(ctx, `M0 0L-45 -${halfH}L-${tail} 0L-45 ${halfH}Z`, trail);
    const sparkCount = mastery >= 3 ? 16 : 10;
    for (let i = 0; i < sparkCount; i++) {
      const u = (i * 0.618 + t * 2.2) % 1;
      star(ctx, -u * tail, Math.sin(14 * i) * (halfH + 8), 3 * (1 - u), i % 3 === 0 && mastery >= 2 ? GOLD : col.core);
    }
  }

  halo(ctx, -32, 0, 92 * masteryBoost, 36 * masteryBoost, col.aura, 0.78);

  switch (id) {
    case 'spear': {
      drawPath(ctx, 'M-150 0H-36', null, INK, 7);
      drawPath(ctx, 'M-150 -1H-36', null, GOLD, 3);
      drawPath(ctx, 'M-156 0L-141 -5V5Z', GOLD, INK, 1.2);
      for (const d of [-1, 1]) {
        ctx.save();
        ctx.scale(1, d);
        const h = 17 + 6 * Math.sin(t * 32 + d);
        drawPath(ctx, `M-39 0Q-53 -21 -90 -${h}Q-69 -10 -74 -5Q-59 -9 -39 0Z`, '#d63121', '#ff9760', 1.2);
        ctx.restore();
      }
      drawPath(ctx, 'M0 0L-35 -10L-46 0L-35 10Z', '#97b8cc', INK, 2);
      drawPath(ctx, 'M0 0L-35 -10L-42 -1Z', IVORY);
      star(ctx, -6, 0, mastery >= 3 ? 10 : 6, col.core);
      break;
    }
    case 'saber': {
      drawPath(ctx, 'M-74 -66Q72 0 -74 66Q-16 0 -74 -66Z', '#7041ab', col.edge, 2.2);
      drawPath(ctx, 'M-74 -66Q72 0 -74 66Q38 0 -74 -66Z', col.core);
      drawPath(ctx, 'M-60 -48Q12 0 -60 48', null, GOLD, 3);
      if (mastery >= 3) {
        drawPath(ctx, 'M-96 -82Q82 0 -96 82', null, GOLD, 2.5);
      }
      star(ctx, 2, 0, 11, col.core);
      break;
    }
    case 'metal': {
      drawPath(ctx, 'M0 0L-42 -6L-148 0L-42 6Z', GOLD, '#9e6410', 1.4);
      drawPath(ctx, 'M0 0L-42 -3L-164 0L-42 3Z', IVORY);
      if (mastery >= 3) {
        drawPath(ctx, 'M-12 -16L-82 0L-12 16', null, '#ffea75', 2);
      }
      star(ctx, -20, 0, mastery >= 2 ? 18 : 15, col.core);
      break;
    }
    case 'wood': {
      for (const d of [-1, 1]) {
        ctx.save();
        ctx.scale(1, d);
        const vine = 'M-6 0Q-26 -34 -63 -9T-139 -13';
        drawPath(ctx, vine, null, '#165739', 7);
        drawPath(ctx, vine, null, col.edge, 2.2);
        for (let i = 0; i < 3; i++) {
          ctx.translate(-37, i === 0 ? -15 : i === 1 ? 11 : 7);
          ctx.rotate(0.12 * Math.sin(t * 15 + i));
          drawPath(ctx, 'M0 0Q-9 -19 -28 -14Q-22 0 0 0Z', '#5da120', col.edge, 1);
        }
        ctx.restore();
      }
      drawPath(ctx, 'M0 0Q-22 -26 -44 0Q-22 26 0 0Z', '#5c9632', col.edge, 2);
      star(ctx, -16, 0, mastery >= 3 ? 13 : 10, col.core);
      break;
    }
    case 'water': {
      const waves = mastery >= 3 ? 4 : 3;
      for (let i = waves - 1; i >= 0; i--) {
        ctx.save();
        ctx.translate(-32 * i, 0);
        ctx.scale(1, 1 - i * 0.17);
        drawPath(
          ctx,
          'M-71 26Q-42 20 -39 -12Q-30 -65 -4 -34Q-27 -43 -10 -17Q25 23 -71 26Z',
          '#1678ddb0',
          col.edge,
          2,
        );
        drawPath(ctx, 'M-44 14Q-17 1 -32 -25Q-22 5 -4 -5Q-18 14 -44 14', col.core);
        ellipseStroke(ctx, -14, -44 + 4 * Math.sin(t * 16 + i), 3, 3, col.core, 2);
        ctx.restore();
      }
      break;
    }
    case 'fire': {
      ctx.translate(-16, 0);
      for (let i = -2; i <= 2; i++) {
        const h = i * 8;
        const l = 84 + 20 * Math.sin(t * 27 + i * 2);
        drawPath(ctx, `M0 0Q-22 ${h * 2} -${l} ${h}Q-41 ${h - 19} 0 0Z`, i % 2 ? '#ff661a' : '#ffbc30');
      }
      halo(ctx, 0, 0, 56 * masteryBoost, 56 * masteryBoost, col.aura, 0.95);
      ctx.rotate(10 * t);
      ellipseStroke(ctx, 0, 0, 24, 24, col.edge, 4, 0, 4.8);
      if (mastery >= 3) ellipseStroke(ctx, 0, 0, 34, 34, GOLD, 2.2, 0.4, 5.2);
      ellipseStroke(ctx, 0, 0, 13, 13, col.core, 10);
      star(ctx, 0, 0, 18, IVORY);
      break;
    }
  }
  ctx.restore();
}

// --- Defenses, Status Auras, Enemy Shield & Raised World HP/Shield Bars ---
function drawCombatAuras(ctx, combat, clock, reducedMotion, enemySpriteTopY = null) {
  const { player, enemy } = combat;

  // Player earth shield or talisman ward dome
  if ((player.earthShield || 0) > 0 || (player.talismanShield || 0) > 0) {
    const isTalisman = (player.talismanShield || 0) > 0;
    ctx.save();
    ctx.translate(player.x, player.y - CHEST_LIFT);
    ctx.scale(0.7, 0.65);
    ctx.globalAlpha = clamp01(Math.max(player.earthShield || 0, player.talismanShield || 0) * 3);
    drawPath(ctx, SHIELD_PATH, isTalisman ? '#ffe27a26' : '#ffbd3524', GOLD, 2.5);
    ctx.scale(0.9, 0.9);
    drawPath(ctx, SHIELD_PATH, null, IVORY, 1.4);
    for (const sx of [-54, 54]) {
      halo(ctx, sx, 0, 16, 60, GOLD, 0.72);
      drawPath(ctx, `M${sx} -24l6 24 -6 24 -6 -24Z`, GOLD, IVORY, 1);
    }
    ctx.restore();
  }

  // Player windup cast glint
  if (player.windup > 0 && combat.art) {
    const col = ART_COLORS[combat.art.id] || TEAL;
    const u = clamp01(1 - player.windup / 0.2);
    const fx = player.castHand?.x ?? player.x + (player.facing || 1) * 28;
    const fy = player.castHand?.y ?? player.y - CHEST_LIFT - 16;
    halo(ctx, fx, fy, 14 + u * 12, 14 + u * 12, col.aura, 0.85);
    star(ctx, fx, fy, 4 + u * 5, col.core);
  }

  // Master-adv golden aura
  if (combat.enemyId === 'master-adv' && enemy.hp > 0) {
    halo(ctx, enemy.x, enemy.y - 54, 58, 72, GOLD, 0.16);
  }

  // Boss Phase 2 or Enraged crimson-teal aura
  if ((enemy.enraged || enemy.phase === 2) && enemy.hp > 0) {
    const pulse = reducedMotion ? 0.5 : 0.45 + 0.3 * Math.sin(clock * 8);
    const col = combat.enemyId === 'tide-boss' ? '#ff3c46' : '#ff3924';
    halo(ctx, enemy.x, enemy.y - 46, combat.enemyId === 'tide-boss' ? 92 : 66, 66, col, 0.3 + 0.18 * pulse);
    if (enemy.phase === 2 && !reducedMotion) {
      ellipseStroke(ctx, enemy.x, enemy.y, 58 + pulse * 14, 18 + pulse * 5, 'rgba(255, 86, 72, 0.62)', 2);
    }
  }

  // Enemy active water/stone shield barrier dome
  if ((enemy.shield || 0) > 0 && enemy.hp > 0) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 50);
    const r = combat.enemyId === 'tide-boss' ? 76 : 58;
    halo(ctx, 0, 0, r * 1.15, r * 0.95, '#4ee2ff', 0.26);
    ellipseStroke(ctx, 0, 0, r, r * 0.85, '#86f4ff', 2.4);
    ctx.restore();
  }

  // Enemy soaked status droplets (水引金 setup!)
  if ((enemy.soakedTime || 0) > 0 && enemy.hp > 0) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 12);
    ellipseStroke(ctx, 0, 0, 44, 14, 'rgba(92, 214, 255, 0.72)', 2);
    if (!reducedMotion) {
      for (let i = 0; i < 4; i++) {
        const a = clock * 3.5 + i * (TAU / 4);
        ctx.fillStyle = '#97eeff';
        ctx.fillRect(Math.round(Math.cos(a) * 38), Math.round(Math.sin(a) * 10 - 24), 4, 5);
      }
    }
    ctx.restore();
  }

  // Ferry Remnant ethereal crimson-mist wraith aura (江雾残煞)
  if (combat.enemyId === 'ferry-remnant' || enemy.tint === 'remnant') {
    ctx.save();
    halo(ctx, enemy.x, enemy.y - 46, 72, 54, '#ff4258', 0.28 + (reducedMotion ? 0 : 0.06 * Math.sin(clock * 5)));
    halo(ctx, enemy.x, enemy.y - 28, 56, 26, '#8f38ff', 0.22);
    if (!reducedMotion) {
      for (let i = 0; i < 6; i++) {
        const u = (clock * 0.9 + i * 0.17) % 1;
        const wx = enemy.x + Math.sin(clock * 2.4 + i * 1.8) * 34;
        const wy = enemy.y - 12 - u * 96;
        halo(ctx, wx, wy, 14, 10, i % 2 ? '#ff5868' : '#7a52ff', Math.sin(Math.PI * u) * 0.32);
      }
    }
    ctx.restore();
  }

  // Enemy Counter Stance golden parry ring (流云剑客陆沉舟 借力反击)
  if (enemy.counterStance) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y - CHEST_LIFT);
    const pulse = reducedMotion ? 0.85 : 0.72 + 0.22 * Math.sin(clock * 12);
    halo(ctx, 0, 0, 56, 62, GOLD, 0.28 * pulse);
    ellipseStroke(ctx, 0, 0, 42, 50, GOLD, 2.6);
    ellipseStroke(ctx, 0, 0, 48, 56, '#fff2ba', 1.2, clock * 3, clock * 3 + Math.PI * 1.3);
    ctx.restore();
  }

  // Enemy live Elemental Debuff world cues (soaked / scorched / sundered)
  if (Array.isArray(enemy.debuffs) && enemy.debuffs.length) {
    for (const db of enemy.debuffs) {
      if (db.id === 'soaked') {
        ctx.save();
        halo(ctx, enemy.x, enemy.y - 26, 42, 22, ART_COLORS.water.aura, 0.2);
        if (!reducedMotion) {
          for (let i = 0; i < 4; i++) {
            const u = (clock * 1.2 + i * 0.25) % 1;
            ctx.fillStyle = '#97eeff';
            ctx.globalAlpha = Math.sin(Math.PI * u) * 0.8;
            ctx.fillRect(Math.round(enemy.x - 24 + i * 16), Math.round(enemy.y - 68 + u * 52), 3, 6);
          }
        }
        ctx.restore();
      } else if (db.id === 'scorched') {
        ctx.save();
        halo(ctx, enemy.x, enemy.y - 36, 40, 32, ART_COLORS.fire.aura, 0.24);
        if (!reducedMotion) {
          for (let i = 0; i < 5; i++) {
            const u = (clock * 1.4 + i * 0.21) % 1;
            ctx.fillStyle = i % 2 ? '#ffae24' : '#ff5128';
            ctx.globalAlpha = (1 - u) * 0.85;
            ctx.fillRect(Math.round(enemy.x - 22 + i * 11 + Math.sin(clock * 6 + i) * 5), Math.round(enemy.y - 20 - u * 64), 3, 3);
          }
        }
        ctx.restore();
      } else if (db.id === 'sundered') {
        ctx.save();
        ctx.translate(enemy.x, enemy.y - 42);
        ellipseStroke(ctx, 0, 0, 30, 30, ART_COLORS.earth.edge, 1.8, 0.2, 1.5);
        ellipseStroke(ctx, 0, 0, 30, 30, ART_COLORS.earth.edge, 1.8, 3.3, 4.6);
        ctx.restore();
      }
    }
  }

  // Enemy staggered vine coil (木 缠木诀)
  if ((enemy.staggerTime || 0) > 0 || (Array.isArray(enemy.debuffs) && enemy.debuffs.some((d) => d.id === 'entangled'))) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y - 6);
    ctx.scale(SPELL_SCALE, SPELL_SCALE);
    ctx.globalAlpha = clamp01(enemy.staggerTime * 4);
    for (let i = 0; i < 3; i++) {
      ctx.translate(0, -14);
      ctx.scale(-1, 1);
      drawPath(ctx, 'M-44 -13Q-18 16 46 -3Q50 -22 27 -16', null, '#21683f', 6);
      drawPath(ctx, 'M-44 -13Q-18 16 46 -3Q50 -22 27 -16', null, ART_COLORS.wood.edge, 2);
      drawPath(ctx, 'M-32 -3Q-39 -26 -54 -24Q-53 -8 -32 -3', '#76bd37', ART_COLORS.wood.edge, 1);
    }
    ctx.restore();
  }

  // World-space compact HP (+ optional Shield) bar floated cleanly above enemy head
  if (combat.active && !combat.result && enemy.maxHp > 0) {
    const barW = combat.enemyId === 'tide-boss' ? 114 : 88;
    const barH = 7;
    const bx = Math.round(enemy.x - barW * 0.5);
    const defaultTop = enemy.y - (combat.enemyId === 'tide-boss' ? 210 : 184);
    const anchorTop = Number.isFinite(enemySpriteTopY) ? enemySpriteTopY : defaultTop;
    const by = Math.max(84, Math.round(anchorTop - 14));
    const ratio = clamp01(enemy.hp / enemy.maxHp);

    ctx.save();
    ctx.fillStyle = 'rgba(20, 12, 15, 0.88)';
    ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
    ctx.fillStyle = '#3a2422';
    ctx.fillRect(bx, by, barW, barH);
    ctx.fillStyle = enemy.enraged || enemy.phase === 2 ? '#ff4a36' : '#c94938';
    ctx.fillRect(bx, by, Math.round(barW * ratio), barH);
    ctx.strokeStyle = '#c8a45e';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 1.5, by - 1.5, barW + 3, barH + 3);

    if ((enemy.maxShield || 0) > 0 && (enemy.shield || 0) > 0) {
      const sRatio = clamp01(enemy.shield / enemy.maxShield);
      const sy = by - 7;
      ctx.fillStyle = 'rgba(14, 24, 34, 0.88)';
      ctx.fillRect(bx - 1, sy - 1, barW + 2, 5);
      ctx.fillStyle = '#5ee8ff';
      ctx.fillRect(bx, sy, Math.round(barW * sRatio), 3);
    }
    ctx.restore();
  }
}

// --- Transient Event VFX (Combat 2.0–6.0: combo, companion_assist, shadow_blink, wave_clear, boss_phase2, hit, ward) ---
function drawTransientEffect(ctx, e, age, reducedMotion, sceneDef = null) {
  if (e.type === 'move' || e.type === 'learn') {
    const dur = e.type === 'learn' ? 1.05 : 0.48;
    const t = age / dur;
    if (t < 0 || t > 1) return;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = 1 - t * t;
    const r = e.type === 'learn' ? 54 + 62 * t : 7 + 34 * t;
    ellipseStroke(ctx, 0, 0, r, r * 0.32, e.type === 'learn' ? GOLD : TEAL.edge, 2 * (1 - t) + 0.4);
    if (e.type === 'learn' && !reducedMotion) {
      halo(ctx, 0, -56, 72, 125, TEAL.aura, 0.34 * (1 - t));
      for (let i = 0; i < 24; i++) {
        const a = i * 2.4 + t * 3;
        const h = (t * (1.2 + (i % 4) * 0.16) + i * 0.06) % 1;
        star(ctx, Math.cos(a) * (44 + h * 14), Math.sin(a) * 14 - 180 * h, (i % 3 + 1.2) * Math.sin(h * Math.PI), i % 2 ? GOLD : IVORY);
      }
    }
    ctx.restore();
    return;
  }

  if (e.type === 'aoe_blast') {
    const dur = 0.55;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    const maxR = e.radius || 92;
    const r = reducedMotion ? maxR * 0.72 : 22 + (maxR - 22) * Math.sqrt(u);
    ctx.save();
    ctx.translate(e.x, e.y - 16);
    ctx.globalAlpha = 1 - u;
    halo(ctx, 0, 0, r * 1.35, r * 1.35, ART_COLORS.fire.aura, 0.8);
    ellipseStroke(ctx, 0, 0, r, r * 0.72, ART_COLORS.fire.edge, 7 * (1 - u) + 1);
    ellipseStroke(ctx, 0, 0, r * 0.76, r * 0.54, IVORY, 2.5 * (1 - u));
    ctx.restore();
    return;
  }

  if (e.type === 'talisman_cast') {
    const dur = 0.65;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    ctx.save();
    if (e.def === 'thunder_talisman') {
      // Descending jagged sky lightning bolt!
      const tx = e.x ?? 640;
      const ty = (e.y ?? 450) - 24;
      ctx.globalAlpha = 1 - u;
      halo(ctx, tx, ty, 64, 48, '#6ce8ff', 0.9);
      ctx.strokeStyle = '#9cf5ff';
      ctx.lineWidth = 7 * (1 - u) + 1.5;
      ctx.beginPath();
      ctx.moveTo(tx - 18, 0);
      ctx.lineTo(tx + 14, ty * 0.35);
      ctx.lineTo(tx - 12, ty * 0.68);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.strokeStyle = IVORY;
      ctx.lineWidth = 2.5 * (1 - u) + 0.8;
      ctx.stroke();
      ellipseStroke(ctx, tx, ty + 14, 24 + 54 * u, 12 + 24 * u, GOLD, 2.5);
    } else {
      // Golden ward bell burst around player
      const px = e.x ?? 400;
      const py = (e.y ?? 480) - CHEST_LIFT;
      ctx.globalAlpha = 1 - u;
      halo(ctx, px, py, 64, 68, GOLD, 0.75);
      ellipseStroke(ctx, px, py, 32 + 44 * u, 38 + 48 * u, GOLD, 3 * (1 - u) + 1);
    }
    ctx.restore();
    return;
  }

  if (e.type === 'companion_assist') {
    const dur = 1.25;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    const cid = e.companionId || 'rival';
    const fx = e.x ?? 640;
    const fy = (e.y ?? 480) - CHEST_LIFT;
    const burst = clamp01(age / 0.45);
    ctx.save();
    ctx.translate(fx, fy);
    if (burst < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - burst;
      if (cid === 'rival') {
        halo(ctx, 0, 0, 128, 92, '#64c6ff', 0.85);
        for (const ang of [-0.45, 0.45]) {
          ctx.save();
          ctx.rotate(ang);
          drawPath(ctx, 'M-110 -10Q0 -28 115 0Q0 28 -110 10Z', '#9be2ff', '#ffffff', 2.2);
          ctx.restore();
        }
      } else if (cid === 'shrineGuard') {
        halo(ctx, 0, 0, 110, 110, GOLD, 0.8);
        ellipseStroke(ctx, 0, 0, 36 + 78 * burst, 42 + 82 * burst, GOLD, 3.8 * (1 - burst) + 1);
        ellipseStroke(ctx, 0, 0, 26 + 56 * burst, 30 + 60 * burst, '#68ffe0', 2.4 * (1 - burst) + 1);
      } else {
        halo(ctx, 0, 0, 116, 88, '#66f2b4', 0.82);
        ellipseStroke(ctx, 0, 0, 28 + 82 * burst, 18 + 54 * burst, '#9ef7c8', 3.2 * (1 - burst) + 1);
        for (let i = 0; i < 10; i++) {
          const a = (i * TAU) / 10 + burst * 2.2;
          star(ctx, Math.cos(a) * (24 + 62 * burst), Math.sin(a) * (16 + 38 * burst) - burst * 26, 6 * (1 - burst), '#e8fff2');
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = clamp01((1 - u) * 3.4);
    const label =
      e.skillName ||
      (cid === 'rival' ? '陆沉舟 · 流云掠影!' : cid === 'shrineGuard' ? '守祠老卒 · 镇水护阵!' : '采药人 · 灵雾回春!');
    const pillW = Math.max(156, label.length * 16 + 26);
    const ty = -84 - Math.min(20, u * 24);
    ctx.fillStyle = 'rgba(16, 14, 24, 0.92)';
    ctx.fillRect(-pillW * 0.5, ty - 24, pillW, 34);
    ctx.strokeStyle = cid === 'rival' ? '#7ce2ff' : cid === 'shrineGuard' ? GOLD : '#7cf5b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(-pillW * 0.5, ty - 24, pillW, 34);
    ctx.font = 'bold 20px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff9e8';
    ctx.fillText(label, 0, ty);
    ctx.restore();
    return;
  }

  if (e.type === 'shadow_blink') {
    const dur = 0.45;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - u;
    for (const pt of [
      { x: e.fromX ?? e.x, y: e.fromY ?? e.y },
      { x: e.x, y: e.y },
    ]) {
      if (!Number.isFinite(pt.x)) continue;
      halo(ctx, pt.x, pt.y - 36, 48 * (0.7 + u * 0.7), 62 * (0.7 + u * 0.5), '#8c44ff', 0.65);
      ellipseStroke(ctx, pt.x, pt.y - 36, 18 + 38 * u, 28 + 42 * u, '#d8b4ff', 2.4 * (1 - u));
    }
    ctx.restore();
    return;
  }

  if (e.type === 'wave_clear') {
    const dur = 1.35;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    ctx.save();
    ctx.translate(STAGE_WIDTH * 0.5, 240);
    const waveU = clamp01(age / 0.55);
    if (waveU < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - waveU;
      halo(ctx, 0, 0, 140 + 180 * waveU, 44 + 40 * waveU, GOLD, 0.55);
      ellipseStroke(ctx, 0, 0, 60 + 170 * waveU, 22 + 48 * waveU, GOLD, 3 * (1 - waveU) + 1);
      ctx.restore();
    }
    ctx.globalAlpha = clamp01((1 - u) * 3.4);
    const title = `第${e.clearedWave || 1}关破 · 续阵`;
    const sub = `+${e.hpHeal || 30}血  +${e.qiHeal || 35}气`;
    ctx.fillStyle = 'rgba(20, 12, 14, 0.92)';
    ctx.fillRect(-114, -28, 228, 52);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.strokeRect(-114, -28, 228, 52);
    ctx.font = 'bold 21px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff5dc';
    ctx.fillText(title, 0, -4);
    ctx.font = 'bold 14px "Songti SC", "Noto Serif SC", serif';
    ctx.fillStyle = '#8ef8d8';
    ctx.fillText(sub, 0, 16);
    ctx.restore();
    return;
  }

  if (e.type === 'boss_phase2') {
    const dur = 1.55;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    const bx = e.x ?? 920;
    const by = e.y ?? 455;
    const waveU = clamp01(age / 0.95);
    if (waveU < 1) {
      // Strictly clip & foreshorten expanding Phase 2 floor rings below the cave wall curb (y >= floorClipY)!
      const floorTop = getSceneFloorClipY(sceneDef);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, floorTop, STAGE_WIDTH, STAGE_HEIGHT - floorTop);
      ctx.clip();
      ctx.translate(bx, by);
      ctx.globalAlpha = 1 - waveU;
      const r = 36 + 220 * Math.sqrt(waveU);
      const ry = r * 0.46;
      halo(ctx, 0, 0, r, ry * 1.15, '#ff3c46', 0.48);
      ellipseStroke(ctx, 0, 0, r, ry, '#ff6852', 5.5 * (1 - waveU) + 1);
      ellipseStroke(ctx, 0, 0, r * 0.72, ry * 0.72, '#68ffe8', 2.8 * (1 - waveU) + 1);
      ctx.restore();
    }
    // Unclipped high-contrast dark lacquer pill raised cleanly above the boss's overhead HP bar
    ctx.save();
    ctx.translate(bx, by - 32);
    ctx.globalAlpha = clamp01((1 - u) * 3.6);
    const pillY = -226 - Math.min(14, u * 18);
    ctx.fillStyle = 'rgba(22, 10, 14, 0.94)';
    ctx.fillRect(-76, pillY - 26, 152, 36);
    ctx.strokeStyle = '#ff8464';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-76, pillY - 26, 152, 36);
    ctx.strokeStyle = '#ffd98c';
    ctx.lineWidth = 1;
    ctx.strokeRect(-73, pillY - 23, 146, 30);
    ctx.font = 'bold 24px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#1b090e';
    ctx.fillStyle = '#fff5dc';
    ctx.strokeText('赤潮狂涌', 0, pillY);
    ctx.fillText('赤潮狂涌', 0, pillY);
    ctx.restore();
    return;
  }

  if (e.type === 'perfect_dodge') {
    const dur = 0.88;
    const u = age / dur;
    if (u < 0 || u > 1) return;
    ctx.save();
    ctx.translate(e.x ?? 420, (e.y ?? 480) - CHEST_LIFT);
    const burst = clamp01(age / 0.32);
    if (burst < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - burst;
      halo(ctx, 0, 0, 88 * (0.6 + burst * 0.8), 68 * (0.6 + burst * 0.8), '#92ffff', 0.72);
      ellipseStroke(ctx, 0, 0, 22 + 78 * burst, 16 + 52 * burst, '#d6ffff', 3.4 * (1 - burst) + 1);
      ellipseStroke(ctx, 0, 0, 14 + 52 * burst, 10 + 36 * burst, GOLD, 2.2 * (1 - burst) + 0.6);
      star(ctx, 0, 0, 24 * (1 - burst), IVORY);
      ctx.restore();
    }
    ctx.globalAlpha = clamp01((dur - age) * 3.4);
    const ty = -56 - (reducedMotion ? 0 : 28 * Math.sqrt(age));
    ctx.fillStyle = 'rgba(12, 22, 34, 0.86)';
    ctx.fillRect(-62, ty - 22, 124, 30);
    ctx.strokeStyle = '#7cf8ff';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-62, ty - 22, 124, 30);
    ctx.font = 'bold 20px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d4ffff';
    ctx.fillText('极限踏影!', 0, ty);
    ctx.restore();
    return;
  }

  if (e.type === 'hit' || e.type === 'venom_tick' || e.type === 'ward_block' || e.type === 'stagger' || e.type === 'dodge_near' || e.type === 'shield_break' || e.type === 'combo') {
    const dur = 0.9;
    if (age < 0 || age > dur) return;
    const u = clamp01(age / 0.34);
    const col =
      e.type === 'ward_block'
        ? ART_COLORS.earth
        : e.type === 'stagger'
          ? ART_COLORS.wood
          : e.type === 'shield_break'
            ? ART_COLORS.metal
            : e.type === 'combo'
              ? ART_COLORS.fire
              : e.type === 'dodge_near'
                ? TEAL
                : e.target === 'player'
                  ? RED
                  : ART_COLORS[e.artId] || TEAL;

    ctx.save();
    ctx.translate(e.x, e.y - CHEST_LIFT);
    if (u < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - u;
      halo(ctx, 0, 0, e.type === 'shield_break' ? 78 : 56, 54, col.aura, reducedMotion ? 0.25 : 0.78);
      if (e.type === 'ward_block') {
        const rr = reducedMotion ? 26 : 18 + 30 * u;
        ellipseStroke(ctx, 0, 0, rr, rr, GOLD, 2.4);
        if (e.source === 'charm') drawPendantEmblem(ctx, 0, 0, 1.4);
      } else if (e.type === 'shield_break' && !reducedMotion) {
        ellipseStroke(ctx, 0, 0, 26 + 56 * u, 26 + 56 * u, '#9cf5ff', 3.2 * (1 - u));
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12 + 0.3;
          const d = 16 + 58 * u;
          drawPath(ctx, `M${Math.cos(a) * d} ${Math.sin(a) * d}l6 -4 4 8 -8 2Z`, '#aef8ff', GOLD, 0.8);
        }
      } else if (!reducedMotion) {
        ctx.rotate(0.4);
        star(ctx, 0, 0, 22 * (1 - u), col.core);
        for (let i = 0; i < 14; i++) {
          ctx.rotate(2.38);
          const d = (10 + (i % 4) * 7) * (1 + u * 1.7);
          ctx.fillStyle = i % 2 ? col.edge : IVORY;
          ctx.fillRect(d, -1, (i % 3 + 1.5) * 4 * (1 - u), 2.2);
        }
      }
      ctx.restore();
    }

    ctx.globalAlpha = clamp01((dur - age) * 3.6);
    const big = e.type === 'shield_break' || e.type === 'combo';
    ctx.font = `bold ${big ? 24 : 22}px "Songti SC", "Noto Serif SC", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = big ? 4.2 : 4.6;
    ctx.strokeStyle = '#120a0d';
    const textY = (big ? -54 : -38) - (reducedMotion ? 0 : 28 * Math.sqrt(age));
    let label = '';
    let fill = '#fffef2';
    if (e.type === 'ward_block') {
      label = '挡';
      fill = GOLD;
    } else if (e.type === 'stagger') {
      label = '迟滞';
      fill = ART_COLORS.wood.edge;
    } else if (e.type === 'dodge_near') {
      label = '闪';
      fill = TEAL.edge;
    } else if (e.type === 'shield_break') {
      label = '破盾!';
      fill = '#9ef7ff';
    } else if (e.type === 'venom_tick') {
      label = `−${Math.round(e.damage || 0)}`;
      fill = '#a8ff78';
    } else if (e.type === 'combo') {
      const bonusTag =
        e.comboType === 'wood-fire'
          ? ' +50%!'
          : e.comboType === 'water-metal'
            ? ' 破盾!'
            : e.comboType === 'earth-blade'
              ? ' +35%!'
              : e.comboType === 'water-fire'
                ? ' 迟滞!'
                : '!';
      label = `${e.label || e.name || '五行连携'}${String(e.label || '').includes('!') ? '' : bonusTag}`;
      fill = GOLD;
      // Lacquer-backed gold callout pill so combo names always pop crisply over combat action
      const pillW = Math.max(118, label.length * 16 + 24);
      ctx.fillStyle = 'rgba(24, 14, 14, 0.88)';
      ctx.fillRect(-pillW * 0.5, textY - 24, pillW, 32);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-pillW * 0.5, textY - 24, pillW, 32);
    } else {
      label = `−${Math.round(e.damage || 0)}`;
      fill = e.target === 'player' ? '#ffae92' : '#fffef2';
    }
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = big ? 3.8 : 4.6;
    ctx.strokeText(label, 0, textY);
    ctx.fillStyle = fill;
    ctx.fillText(label, 0, textY);
    ctx.restore();
  }
}

// --- Living Town Ambient Chatter Bubble (<=14 chars, cleared on modal/dialog/combat) ---
function drawAmbientChatter(ctx, chatter) {
  if (!chatter || !chatter.text || (chatter.alpha ?? 1) <= 0.02) return;
  ctx.save();
  ctx.globalAlpha = clamp01(chatter.alpha ?? 1);
  ctx.font = '13px "Songti SC", "Noto Serif SC", "PingFang SC", serif';
  const metrics = ctx.measureText(chatter.text);
  const w = Math.ceil(metrics.width + 22);
  const h = 26;
  const cx = Math.max(w * 0.5 + 18, Math.min(STAGE_WIDTH - w * 0.5 - 18, Math.round(chatter.x)));
  const by = Math.max(76, Math.round(chatter.y));
  const rx = Math.round(cx - w * 0.5);
  const ry = Math.round(by - h);

  ctx.fillStyle = 'rgba(20, 14, 18, 0.86)';
  ctx.fillRect(rx, ry, w, h);
  ctx.strokeStyle = 'rgba(210, 174, 108, 0.68)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);
  ctx.fillStyle = 'rgba(20, 14, 18, 0.86)';
  ctx.beginPath();
  ctx.moveTo(cx - 5, by);
  ctx.lineTo(cx + 5, by);
  ctx.lineTo(cx, by + 5);
  ctx.closePath();
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f6ebd4';
  ctx.fillText(chatter.text, cx, ry + 17);
  ctx.restore();
}

export function createVfxLayer() {
  const effects = [];
  const releases = new Map();
  let hitstopRemaining = 0;

  function pushEvent(evt, clock, reducedMotion = false) {
    if (!evt || evt.type === 'dash') return;

    effects.push({ ...evt, at: clock });
    if (effects.length > 72) effects.splice(0, effects.length - 72);

    if (!reducedMotion) {
      if (evt.type === 'perfect_dodge') {
        hitstopRemaining = Math.max(hitstopRemaining, 0.045);
      } else if (evt.type === 'hitstop') {
        hitstopRemaining = Math.max(hitstopRemaining, evt.duration || 0.035);
      } else if (evt.type === 'shield_break' || evt.type === 'combo' || evt.type === 'boss_phase2') {
        hitstopRemaining = Math.max(hitstopRemaining, 0.035);
      } else if (evt.type === 'aoe_blast' || (evt.type === 'talisman_cast' && evt.def === 'thunder_talisman')) {
        hitstopRemaining = Math.max(hitstopRemaining, 0.03);
      } else if (evt.type === 'hit' && evt.damage >= 32) {
        hitstopRemaining = Math.max(hitstopRemaining, 0.032);
      }
    }
  }

  function consumeHitstop(dt) {
    if (hitstopRemaining <= 0) return false;
    hitstopRemaining = Math.max(0, hitstopRemaining - dt);
    return true;
  }

  function clear() {
    effects.length = 0;
    releases.clear();
    hitstopRemaining = 0;
  }

  // Immediately removes lingering world combat floaters when modal panels open
  function clearFloaters() {
    for (let i = effects.length - 1; i >= 0; i--) {
      if (effects[i].type !== 'move') {
        effects.splice(i, 1);
      }
    }
  }

  // Strictly UNDER-ACTOR ground layer (rendered between scene backdrop & actor shadows/sprites!)
  function renderGround(ctx, frameState) {
    const {
      clock = 0,
      sceneId = 'courtyard',
      hero,
      combat = null,
      portals = [],
      reducedMotion = false,
    } = frameState;

    const sceneDef = getSceneDef(sceneId);
    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    const hasPortals = !combat?.active && Array.isArray(portals) && portals.some((p) => p.allowed && !p.hidden);
    const hasCombatGround = Boolean(combat?.active && !combat.result);
    const hasMoveRipples = effects.some((e) => e.type === 'move' && clock - e.at <= 0.52);
    if (!hasPortals && !hasCombatGround && !hasMoveRipples) {
      return false;
    }

    ctx.save();
    ctx.lineJoin = 'round';

    // 1. Portal floor shimmer markers (outside combat)
    if (hasPortals) {
      drawPortalGlints(ctx, portals.filter((p) => !p.hidden), clock, reducedMotion);
    }

    // 2. Combat ground rings, ground hazards (venom puddles), & ALL ground attack telegraphs
    // Strictly clipped to per-scene floorClipY so NO cone/line/circle/crimson wave ever bleeds onto walls, doors, or waterfalls!
    if (hasCombatGround) {
      const floorTop = getSceneFloorClipY(sceneDef);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, floorTop, STAGE_WIDTH, STAGE_HEIGHT - floorTop);
      ctx.clip();
      drawGroundHazards(ctx, combat.hazards, clock, reducedMotion);
      if (hero) {
        if (combat.player?.dashActive && !reducedMotion) drawDashDust(ctx, combat.player);
        if (combat.locked && combat.enemy) {
          drawSelectionRing(ctx, combat.enemy.x, combat.enemy.y, sceneId, true, clock, false, reducedMotion);
        }
        drawSelectionRing(ctx, hero.x, hero.y, sceneId, false, clock, !!combat.player?.wardActive, reducedMotion);
      }
      drawTelegraphs(ctx, combat.telegraphs, sceneDef);
      ctx.restore();
    }

    // 3. Ground click-to-move destination ripples
    if (hasMoveRipples) {
      for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i];
        if (e.type !== 'move') continue;
        const age = clock - e.at;
        if (age > 0.52) {
          effects.splice(i, 1);
        } else {
          drawTransientEffect(ctx, e, age, reducedMotion);
        }
      }
    }

    ctx.restore();
    return true;
  }

  // Strictly OVER-ACTOR air/ambient/combat layer (rendered on top of actor sprites)
  function renderAir(ctx, frameState) {
    const {
      clock = 0,
      sceneId = 'courtyard',
      timeSlot = 'morning',
      hero,
      robe = 'bamboo',
      heroMoving = false,
      story = null,
      combat = null,
      visibleHotspots = null,
      cursor = null,
      chatter = null,
      reducedMotion = false,
      enemySpriteTopY = null,
    } = frameState;

    const sceneDef = getSceneDef(sceneId);
    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    ctx.save();
    ctx.lineJoin = 'round';

    // 1. 4-Time-of-day dynamic atmospheric color grading
    drawTimeOfDayLighting(ctx, sceneDef, timeSlot, clock, reducedMotion);

    // 2. Per-scene ambient particles, lantern glows, grounded prop state FX & shrine 3-lantern array
    drawSceneAmbient(ctx, sceneDef, story, visibleHotspots, timeSlot, clock, reducedMotion);

    // 3. Snowrobe/cloud_robe flight wind ribbons
    if (hero) {
      drawFlightAura(ctx, hero, robe, heroMoving, clock, reducedMotion, sceneId);
    }

    // 4. Combat aim cue, auras/shield domes/debuffs/HP bars, & mastery projectiles
    if (combat?.active && !combat.result) {
      if (combat.player) {
        drawAimCue(ctx, combat.player, cursor, !!combat.locked);
      }
      drawCombatAuras(ctx, combat, clock, reducedMotion, enemySpriteTopY);
      const masteryByArt = new Map();
      for (const s of combat.player?.slots || []) {
        if (s?.art?.id) masteryByArt.set(s.art.id, s.masteryLevel || 1);
      }
      const projectiles = combat.projectiles || [];
      for (const id of releases.keys()) {
        if (!projectiles.some(proj => proj.id === id)) releases.delete(id);
      }
      for (const proj of projectiles) {
        const mLevel = proj.masteryLevel || masteryByArt.get(proj.artId) || 1;
        drawProjectile(ctx, releasedProjectile(proj, combat, releases), clock, reducedMotion, mLevel);
      }
    } else releases.clear();

    // 5. Transient bursts, ripples, lightning & floating text (move ripples handled in renderGround)
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      if (e.type === 'move') continue;
      const age = clock - e.at;
      if (age > 1.75) {
        effects.splice(i, 1);
      } else {
        drawTransientEffect(ctx, e, age, reducedMotion, sceneDef);
      }
    }

    // 6. Living town ambient chatter bubble (outside combat/dialog/panels)
    if (!combat?.active && chatter) {
      drawAmbientChatter(ctx, chatter);
    }

    ctx.restore();
  }

  function render(ctx, frameState) {
    renderGround(ctx, frameState);
    renderAir(ctx, frameState);
  }

  return {
    pushEvent,
    consumeHitstop,
    clear,
    clearFloaters,
    renderGround,
    renderAir,
    render,
  };
}
