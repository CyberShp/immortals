// Actor animation controller, displacement-driven gait, dynamic wardrobe
// (4 robes + light-robe sunlit ink contour + 5 waist pendants), 12 enemy/boss resolvers,
// 19 animated NPCs (npcs..npcs-wave5), and HD-2D pixel props (props-ext/wave4/wave5).
import { getDepthScale } from './scenes.js';
import { REED, dressReed, applyBeltAndDye, applyLightRobeOutline } from '../hero-atlas.js';

export const HERO_BASE_SCALE = 1.74;
export const MASTER_BASE_SCALE = 1.55;

const DEFAULT_CAST_CENTERS = [
  105, 113, 117, 117, 115,
  128, 148, 157, 162, 155,
  155, 155, 155, 158, 159,
  159, 154, 140, 121, 112,
];

// The two silhouettes have different waists. In flight the ribbons occupy
// the left side of the cell, so use a fixed pivot across the casting strip.
function outfitFrames(stride, cast, variant) {
  const belt = variant?.belt;
  if (!belt) return { strideMeta: stride, castMeta: cast };
  const frameAnchorsX = variant.castPivotX
    ? Array(cast.frames).fill(variant.castPivotX)
    : cast.frameAnchorsX;
  const walking = Array.from({length: stride.rows * stride.cols}, (_, i) => {
    const col = i % stride.cols;
    // A forearm covers the sash at these two points in each running cycle.
    if (!variant.castPivotX && [4, 5, 14, 15].includes(col)) return null;
    const [dx, y] = col === stride.frames ? belt.idle : belt.run;
    return [stride.anchor[0] + dx, y];
  });
  const casting = frameAnchorsX.map((pivot, i) => {
    const [dx, y] = i >= 6 && i <= 15 ? belt.release : belt.hold;
    return [pivot + dx, y];
  });
  return {
    strideMeta: { ...stride, fastenings: walking },
    castMeta: { ...cast, fastenings: casting, frameAnchorsX },
  };
}

export function createHeroWardrobe(manifest) {
  const strideMeta = manifest?.actors?.hero?.strideMeta || {
    cell: [192, 192],
    anchor: [90, 184],
    scale: 0.402985,
    frames: 20,
    cols: 21,
    rows: 4,
    step: 60,
    fastenings: [],
  };
  const castMeta = manifest?.actors?.hero?.castMeta || {
    cell: [300, 340],
    anchor: [140, 329],
    frameAnchorsX: DEFAULT_CAST_CENTERS,
    scale: 0.241791,
    frames: 20,
    cols: 5,
    rows: 4,
    fastenings: [],
  };

  let strideCanvas = null;
  let castCanvas = null;
  let reedCanvas;
  let currentKey = '';
  let currentFrames = { strideMeta, castMeta };

  function ensureCanvas(existing, img) {
    if (!img) return existing;
    if (!existing || existing.width !== img.width || existing.height !== img.height) {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      return c;
    }
    return existing;
  }

  function update({ gender = 'male', robe = 'bamboo', heart = null, images }) {
    const sex = gender === 'female' ? 'female' : 'male';
    const validRobe = ['bamboo', 'snowrobe', 'dark_robe', 'cloud_robe'].includes(robe) ? robe : 'bamboo';
    const pendant = ['charm', 'snow', 'lotus_seal', 'water_charm', 'star_pendant'].includes(heart) ? heart : null;
    const reedPath = manifest?.actors?.hero?.reed?.[sex];
    const reed = reedPath && images.get(reedPath.replace(/^\.?\//, ''));
    if (reed) {
      const key = [sex, validRobe, pendant || 'none'].join('|');
      if (reedCanvas?.dataset.outfit !== key) {
        reedCanvas = dressReed(reed, sex, validRobe, pendant, reedCanvas);
      }
      return { reed: reedCanvas, gender: sex, key };
    }

    const variants = manifest?.actors?.hero?.variants?.[sex];
    const bambooPaths = variants?.bamboo;
    const snowPaths = variants?.snowrobe;

    const preferSnowBase = validRobe === 'snowrobe' || validRobe === 'cloud_robe';
    const wantPaths = preferSnowBase && snowPaths ? snowPaths : bambooPaths;
    const rawStride = wantPaths?.stride ? images.get(wantPaths.stride.replace(/^\.?\//, '')) : null;
    const rawCast = wantPaths?.cast ? images.get(wantPaths.cast.replace(/^\.?\//, '')) : null;

    const fallbackStride = bambooPaths?.stride ? images.get(bambooPaths.stride.replace(/^\.?\//, '')) : null;
    const fallbackCast = bambooPaths?.cast ? images.get(bambooPaths.cast.replace(/^\.?\//, '')) : null;

    const srcStride = rawStride || fallbackStride;
    const srcCast = rawCast || fallbackCast;
    const usingNativeSnow = preferSnowBase && rawStride && rawStride !== fallbackStride;

    let dyeMode = null;
    if (validRobe === 'snowrobe' && !usingNativeSnow) dyeMode = 'snow';
    else if (validRobe === 'dark_robe') dyeMode = 'dark';
    else if (validRobe === 'cloud_robe') dyeMode = usingNativeSnow ? 'cloud' : 'snow';

    const needsLightOutline = validRobe === 'snowrobe' || validRobe === 'cloud_robe';
    const key = `${sex}|${validRobe}|${pendant || 'none'}|${srcStride ? 'S' : '0'}|${srcCast ? 'C' : '0'}`;
    if (key === currentKey && strideCanvas) {
      return { stride: strideCanvas, cast: castCanvas, key: currentKey, ...currentFrames };
    }
    currentFrames = outfitFrames(strideMeta, castMeta, usingNativeSnow ? snowPaths : bambooPaths);

    if (srcStride) {
      strideCanvas = ensureCanvas(strideCanvas, srcStride);
      const sctx = strideCanvas.getContext('2d', { willReadFrequently: true });
      sctx.clearRect(0, 0, strideCanvas.width, strideCanvas.height);
      sctx.drawImage(srcStride, 0, 0);
      try {
        applyBeltAndDye(sctx, true, currentFrames.strideMeta, dyeMode, pendant);
        if (needsLightOutline) applyLightRobeOutline(sctx, true, strideMeta);
      } catch {
        // Ignore cross-origin taint
      }
      strideCanvas.dataset.outfit = key;
    }

    if (srcCast) {
      castCanvas = ensureCanvas(castCanvas, srcCast);
      const cctx = castCanvas.getContext('2d', { willReadFrequently: true });
      cctx.clearRect(0, 0, castCanvas.width, castCanvas.height);
      cctx.drawImage(srcCast, 0, 0);
      try {
        applyBeltAndDye(cctx, false, currentFrames.castMeta, dyeMode, pendant);
        if (needsLightOutline) applyLightRobeOutline(cctx, false, castMeta);
      } catch {
        // Ignore cross-origin taint
      }
      castCanvas.dataset.outfit = key;
    }

    currentKey = key;
    return { stride: strideCanvas, cast: castCanvas, key: currentKey, ...currentFrames };
  }

  return { update, strideMeta, castMeta };
}

// One heading per octant. Only the five painted views are used by the renderer.
// Rotate via the shortest sequence of views, without blending silhouettes.
const octant = (dx, dy) => (Math.round((Math.atan2(dx, dy) * 4) / Math.PI) + 8) % 8;
const WALK = [12, 1, 2, 3, 4, 16, 15, 14, 13, 17];
const FRONT_WALK = [12, 1, 4, 15, 16, 3, 2, 14];
const RUN = [20, 21, 22, 23, 18, 19];
const RETREAT = [11, 25, 26, 9];
const SLIDE = [24, 25, 26, 27];
const STEP = { walk: 48, run: 62, retreat: 36, slide: 36 };
// One guarded shuffle, in the order captured. Match the lead boot during
// opening, then the rear boot while closing. Units are unscaled atlas pixels.
const BACK_CONTACTS = [0, 6, 11, 17, 23, 29, 35, 40, 45, 50, 55, 59, 63];
const BACK_STRIDE = 66;
const BACK_GUARD = 14;
// When interrupted with feet apart, use the closing pose with a similar
// stance width, then continue forwards through the actual follow-through.
const BACK_LAND = [13, 14, 10, 9, 8, 7, 7, 8, 9, 10, 11, 12, 13];
// Only the right-facing view has the open-palm take. The leading arm
// and foot are asymmetric, so it must never be flipped for the left view.
// The front boot loads and pushes off, both feet skim the court briefly,
// then the back boot plants at 42. A long shuffle lasts 78 sheet pixels.
const PALM_CONTACTS = Array.from({ length: 13 }, (_, i) => i * 6);
const PALM_STRIDE = 78;
const PALM_CATCH = 7;
// A release selects a forward-only section of the separate landing strip.
// Each pair is [first slot, last slot], including the last grounded step.
const PALM_LAND = [
  [2, 2], [0, 2], [0, 2], [3, 6], [3, 6], [7, 14], [7, 14],
  [8, 14], [9, 14], [10, 14], [11, 14], [12, 14], [13, 14],
];
const PALM_RESUME = [2, 1, 0, 3, 3, 2, 1, 6, 7, 8, 9, 10, 11, 12, 0];
const PALM_SETTLE = 0.16;
const PALM_BEAT = 0.019;
const reedScale = (depthK) => (168 / REED.height) * 0.402985 * depthK;
const reedExtraRows = (outfit) =>
  outfit?.gender === 'male' ? outfit.reed.height / REED.cell[1] - REED.rows : 0;

export function createReedMotion() {
  let x, y, heading, turnWait, lastPose;
  let mode, distance, plant, plantCol;
  let releaseAt, dashTime, wasBattle, casting, recoveringPalm;
  let backDistance, backStop;
  function reset(px, py) {
    x = px;
    y = py;
    heading = lastPose = null;
    mode = '';
    distance = plant = turnWait = dashTime = 0;
    releaseAt = 0.2;
    casting = wasBattle = recoveringPalm = false;
    backDistance = backStop = null;
  }
  reset();
  function pose(col, bob = 0, sideFrame = null) {
    lastPose = { row: Math.min(heading, 8 - heading), dir: heading > 4 ? -1 : 1, col, bob };
    // Keep the ordinary frame for every other heading and the shorter atlas.
    if (sideFrame !== null && lastPose.row === 2) lastPose.sideFrame = sideFrame;
    return lastPose;
  }
  function turn(target, dt) {
    if (heading === target) {
      turnWait = 0;
      return;
    }
    turnWait -= dt;
    if (turnWait > 0) return;
    const delta = (target - heading + 8) % 8;
    heading = (heading + (delta > 4 ? -1 : 1) + 8) % 8;
    turnWait = heading === target ? 0 : 0.03;
  }
  function update(hero, player, aim, onFootstep, dt = 1 / 60, inBattle = false, outfit, sceneId) {
    let dx = hero.x - x,
      dy = hero.y - y;
    let delta = Math.hypot(dx, dy);
    if (!Number.isFinite(delta) || delta > 120) {
      reset(hero.x, hero.y);
      dx = dy = delta = 0;
    }
    x = hero.x;
    y = hero.y;
    aim ??= player?.lookAt;
    const ax = aim ? aim.x - x : 0,
      ay = aim ? aim.y - y : 0;
    const targetDistance = Math.hypot(ax, ay);
    // Keep a step in progress when the target hovers on the 22.5° boundary.
    // A deliberate turn past 24.5° still changes the view.
    const keepProfile = (backDistance !== null || (backStop != null && plant > 0)) &&
      heading === (ax > 0 ? 2 : 6) && Math.abs(ay) <= Math.abs(ax) * 0.456;
    const facing = targetDistance <= 8 ? null : keepProfile ? heading : octant(ax, ay);
    const travel = octant(dx, dy);
    const moving = delta > 0.04;
    const extra = inBattle ? reedExtraRows(outfit) : 0;
    const profile = extra >= 2 && (facing === 2 || facing === 6);
    const palm = extra >= 3 && facing === 2;
    const flex = palm && extra === 4;
    if (!inBattle || player?.dashActive || player?.handling) {
      backDistance = backStop = null;
    }
    if (inBattle !== wasBattle) {
      mode = '';
      distance = plant = turnWait = 0;
      casting = recoveringPalm = false;
      heading = facing;
      wasBattle = inBattle;
    }
    heading ??= moving ? travel : (facing ?? (hero.facing < 0 ? 7 : 1));
    if (player?.handling && !moving) {
      heading = player.handling === 'letter' ? 5 : 6;
      return pose(player.handling === 'bowl' ? 5 : 6);
    }
    // A dash can start during the recovery of a spell. Give it priority
    // and hold the extended silhouette through the high-speed portion.
    if (inBattle && player?.dashActive) {
      if (mode !== 'dash') dashTime = 0;
      mode = 'dash';
      casting = recoveringPalm = false;
      dashTime += dt;
      if (moving) heading = travel;
      else if (player.vx || player.vy) heading = octant(player.vx, player.vy);
      turnWait = 0;
      return pose(dashTime < 0.036 ? 19 : dashTime < 0.135 ? 18 : 22);
    }
    const age = player?.castAge ?? Infinity;
    if (player?.windup > 0) releaseAt = Number.isFinite(age) ? age + player.windup : 0.2;
    if (player?.windup > 0 || age < releaseAt + 0.17) {
      backDistance = backStop = null;
      const angle = player.castAngle;
      heading = Number.isFinite(angle)
        ? octant(Math.cos(angle), Math.sin(angle))
        : player.facing < 0
          ? 6
          : 2;
      mode = '';
      turnWait = plant = 0;
      casting = true;
      const winding = player.windup > 0;
      const time = age - releaseAt;
      // The palm reaches full extension on the actual release tick. Return
      // to guard through the recorded pull-back, before normal footwork.
      const sideFrame = winding
        ? (player.windup < 0.05 ? 11 : null)
        : (time < 0.048 ? null : time < 0.09 ? 12 : time < 0.13 ? 13 : 14);
      const result = pose((inBattle ? 28 : 5) + (winding ? 0 : 1), 0, inBattle ? sideFrame : null);
      if (extra >= 3 && heading === 2 && winding && sideFrame === null)
        result.retreatFrame = BACK_GUARD;
      else if (inBattle && winding && player.windup <= 0.12 && player.windup >= 0.05)
        result.braced = true;
      return result;
    }
    // Combat runs at 120 Hz. On faster displays and during hitstop, two
    // renders may see the same simulation tick. Only brake once velocity
    // has also reached zero. Preserve the stride and its pending footfall.
    if (inBattle && !moving && mode && mode !== 'dash' && (player?.vx || player?.vy)) return lastPose;
    if (!profile) {
      // A turn out of profile cancels the pending side landing. It must
      // not leave a low generic braking pose behind on a quick turn back.
      if (backStop != null) plant = 0;
      backDistance = backStop = null;
    }
    if (casting || mode === 'dash') {
      // A directional dodge faces travel until landing. The first planted
      // pose faces the target, without spinning through unrelated views.
      if (mode === 'dash' && facing !== null) {
        heading = facing;
        turnWait = 0;
      }
      recoveringPalm = casting && inBattle && lastPose?.row === 2;
      plant = inBattle && !(palm && heading === facing) ? 0.096 : 0;
      plantCol = 9;
      casting = false;
      mode = '';
    }
    if (!moving) {
      if (mode) {
        recoveringPalm = false;
        backStop = backDistance === null ? null : lastPose.retreatFrame;
        backDistance = null;
        plant = flex && backStop != null ? PALM_SETTLE : inBattle ? 0.105 : 0.125;
        // When running back towards the target between retreats, plant in
        // the matching guard instead of flashing the old low braking art.
        plantCol = inBattle ? 9 : distance < STEP.walk ? 17 : 12;
        if (profile && heading === facing && (mode === 'run' || (palm && backStop == null))) plant = 0;
        if (!profile && mode === 'retreat' && lastPose?.retreatFrame != null) plant = 0;
        mode = '';
      }
      if (facing !== null) turn(facing, dt);
      const col = plant > 0 ? plantCol : inBattle ? 7 : 0;
      const remaining = plant;
      plant = Math.max(0, plant - dt);
      const result = pose(col, 0, remaining > 0 && recoveringPalm ? 10 : null);
      if (profile && heading === facing) {
        if (remaining === 0 || (palm && backStop == null)) result.retreatFrame = BACK_GUARD;
        else if (flex && backStop != null) {
          const [first, last] = PALM_LAND[backStop];
          const step = first + Math.floor((PALM_SETTLE - remaining) / PALM_BEAT);
          if (step <= last) {
            result.palmLanding = step;
            result.retreatFrame = PALM_RESUME[step];
          } else {
            result.retreatFrame = step === last + 1 ? 13 : BACK_GUARD;
            if (result.retreatFrame === BACK_GUARD) plant = 0;
          }
        } else if (backStop != null) {
          const elapsed = Math.max(0, 0.105 - remaining);
          result.retreatFrame = Math.min(BACK_GUARD, BACK_LAND[backStop] + Math.floor(elapsed / 0.015));
        }
      }
      if (!inBattle && remaining > 0) {
        // Follow whichever foot was in the air to its nearest passing pose.
        // No second footfall, no extra world displacement and no blending.
        const phase = distance / (2 * STEP.walk);
        const track = heading === 0 || heading === 4 ? FRONT_WALK : WALK;
        const pass = Math.round(phase * 2) / 2;
        const t = Math.min(1, (0.16 - remaining) / 0.095);
        const index = Math.round((phase + (pass - phase) * t) * track.length);
        result.settleCol = track[index % track.length];
      }
      return result;
    }
    const directional = inBattle && facing !== null;
    const dot = directional ? (ax * dx + ay * dy) / (targetDistance * delta) : 1;
    const cross = ax * dy - ay * dx;
    // Hysteresis keeps a changing target from flickering between two gaits.
    let gait = 'walk';
    if (inBattle) {
      gait =
        dot > (mode === 'run' ? 0.48 : 0.62)
          ? 'run'
          : dot < (mode === 'retreat' ? -0.48 : -0.62)
            ? 'retreat'
            : 'slide';
    }
    const look = directional && gait !== 'run' ? facing : travel;
    const start = mode !== gait;
    if (start) {
      distance = 0;
      mode = gait;
    }
    turn(look, dt);
    if (profile && gait === 'retreat' && heading === facing) {
      const scale = reedScale(HERO_BASE_SCALE * getDepthScale(sceneId, y));
      const contacts = palm ? PALM_CONTACTS : BACK_CONTACTS;
      const stride = palm ? PALM_STRIDE : BACK_STRIDE;
      // Resume the planted leg if the key was pressed again mid-recovery.
      // Once settled, start with the lead boot in its guard position.
      const resume = backStop != null && plant > 0 && lastPose?.row === 2 &&
        lastPose.dir === (heading === 2 ? 1 : -1) ? contacts[lastPose.retreatFrame] : null;
      const previous = backDistance ?? resume ?? (palm ? 0 : contacts[1]);
      backDistance = previous + delta / scale;
      plant = 0;
      backStop = null;
      const contact = contacts[palm ? PALM_CATCH : 6];
      if (backDistance >= contact + (previous >= contact ? stride : 0)) onFootstep?.();
      backDistance %= stride;
      const result = pose(7);
      result.retreatFrame = contacts.findLastIndex((at) => at <= backDistance);
      return result;
    }
    // A diagonal dodge can land one tick before a right-facing stride.
    // Cancel the old brake as soon as this profile takes over.
    if (backDistance !== null || backStop != null || (palm && heading === facing)) plant = 0;
    backDistance = backStop = null;
    const stride = STEP[gait];
    const before = Math.floor(distance / stride);
    distance += delta;
    if (Math.floor(distance / stride) > before) onFootstep?.();
    distance %= 2 * stride;
    const cycle = distance / (2 * stride);

    if (inBattle) {
      if (plant > 0) {
        plant = Math.max(0, plant - dt);
        return pose(9, 0, recoveringPalm ? 10 : null);
      }
      if (gait === 'run') return pose(RUN[Math.floor(cycle * RUN.length)], 0, Math.floor(cycle * 10));
      if (gait === 'retreat') return pose(RETREAT[Math.floor(cycle * RETREAT.length)]);
      return pose(SLIDE[(Math.floor(cycle * SLIDE.length) + (cross < 0 ? 2 : 0)) % SLIDE.length]);
    }
    plant = 0;
    const bob = Math.round(-1.3 * Math.sin(4 * Math.PI * cycle));
    const track = heading === 0 || heading === 4 ? FRONT_WALK : WALK;
    return pose(start ? 12 : track[Math.floor(cycle * track.length)], bob);
  }
  return { reset, update };
}

export function createFootsteps({ frames = 20, step = 60, contactFrames = [0, 0] } = {}) {
  const safeFrames = Number.isInteger(frames) && frames >= 4 && frames % 2 === 0 ? frames : 20;
  const safeStep = Number.isFinite(step) && step > 0 ? step : 60;
  const half = safeFrames / 2;
  const support = Math.max(1, Math.floor(half / 4));
  const lateSupport = Math.min(half - 1, support + 1);
  const idle = Object.freeze({ running: false, frame: safeFrames, contact: false, backward: false });

  function gather(n, leg = n) {
    const base = Math.floor(leg / half) * half;
    return Math.min(base + lateSupport, Math.max(base + support, n));
  }

  let initialized = false;
  let lastX = 0;
  let lastY = 0;
  let phase = 0;
  let cell = 0;
  let shown = 0;
  let lastLanding = null;
  let lastMove = -Infinity;
  let restUntil = -Infinity;
  let running = false;
  let backward = false;

  function reset(x, y) {
    initialized = true;
    lastX = x;
    lastY = y;
    running = false;
    backward = false;
    restUntil = -Infinity;
    lastLanding = null;
  }

  function update(x, y, facing, movingHint, clock, onFootstep) {
    if (!initialized) {
      reset(x, y);
      return idle;
    }
    const dx = x - lastX;
    const dy = y - lastY;
    const travel = Math.hypot(dx, dy);
    lastX = x;
    lastY = y;

    if (travel > 120) {
      reset(x, y);
      return idle;
    }

    const mirror = facing < 0 ? half : 0;
    let contact = false;

    if (travel > 0.04) {
      backward = dx * facing < -0.18 * travel;
      const starting = !running;
      if (starting) {
        if (clock >= restUntil) {
          shown = mirror + (backward ? lateSupport : support);
          lastLanding = null;
        }
        phase = cell = shown;
      }
      running = true;
      lastMove = clock;
      const sign = backward ? -1 : 1;
      phase += (sign * travel * half) / safeStep;
      const next = sign * Math.floor(sign * phase + 1e-8);
      // Frame zero of these loops is airborne. Detect crossing the support
      // frame even if a slow frame advances several columns in a single draw.
      const contactFrame = contactFrames[backward ? 1 : 0] || 0;
      const landing = contactFrame + sign * half * Math.floor(sign * (next - contactFrame) / half);
      if (starting && travel <= safeStep / 3) {
        shown = cell = gather(next, cell);
      } else if (sign * (next - cell) > 0) {
        if (sign * (landing - cell) > 0) {
          shown = landing;
          if (landing !== lastLanding) {
            lastLanding = landing;
            contact = true;
            onFootstep?.();
          }
        } else {
          shown = next;
        }
        cell = next;
      }
    } else if (running && clock > lastMove && !(movingHint && clock - lastMove < 1 / 90)) {
      running = false;
      shown = gather(shown);
      restUntil = Math.min(clock + 0.055, lastMove + 0.08);
    }

    if (!running && clock >= restUntil) return idle;
    const frame = (((shown + mirror) % safeFrames) + safeFrames) % safeFrames;
    return { running, frame, contact, backward: running && backward };
  }

  return { update, reset };
}

export function createRunTransition() {
  let lastClock = null;
  let amount = 0;
  return {
    reset() {
      lastClock = null;
      amount = 0;
    },
    update(clock, moving) {
      if (lastClock === null) {
        lastClock = clock;
        return moving ? 1 : 0;
      }
      const dt = Math.max(0, Math.min(0.1, clock - lastClock));
      lastClock = clock;
      if (moving) {
        amount = Math.min(1, amount + dt / 0.078);
        return amount >= 1 ? null : Math.max(1, Math.ceil(amount * 3));
      }
      amount = Math.max(0, amount - dt / 0.132);
      return Math.ceil(amount * 3);
    },
  };
}

export function isFlightRobe(robe) {
  return robe === 'snowrobe' || robe === 'cloud_robe';
}

export function computeFlightLift(robe, clock, reducedMotion, sceneId, y) {
  if (!isFlightRobe(robe)) return 0;
  const k = HERO_BASE_SCALE * getDepthScale(sceneId, y);
  const base = (robe === 'cloud_robe' ? 10.2 : 8.2) * k;
  return reducedMotion ? base : base + Math.sin(clock * 2.8) * 1.9 * k;
}

function timedPick(list, age, total) {
  if (!total || total <= 0) return list[list.length - 1];
  const idx = Math.floor((list.length * age) / total);
  return list[Math.max(0, Math.min(list.length - 1, idx))];
}

// Offsets in the painted cell: x relative to the pivot, y from its top.
// The low combat seal and palm are independent of the upright field cast.
const HANDS = {
  male: {
    5: [
      [8, 71],
      [15, 71],
      [21, 70],
      [23, 67],
      [5, 65],
    ],
    6: [
      [-18, 70],
      [38, 70],
      [52, 71],
      [50, 68],
      [36, 69],
    ],
    28: [
      [0, 105],
      [6, 104],
      [15, 103],
      [22, 95],
      [18, 96],
    ],
    29: [
      [53, 92],
      [61, 91],
      [62, 92],
      [61, 88],
      [58, 89],
    ],
  },
  female: {
    5: [
      [4, 72],
      [10, 70],
      [18, 69],
      [22, 64],
      [6, 62],
    ],
    6: [
      [-10, 73],
      [33, 72],
      [45, 72],
      [41, 69],
      [28, 71],
    ],
    28: [
      [0, 105],
      [7, 103],
      [21, 102],
      [23, 95],
      [17, 95],
    ],
    29: [
      [42, 94],
      [52, 94],
      [56, 91],
      [57, 89],
      [57, 87],
    ],
  },
};

export function resolveHeroDrawItem({
  wardrobeResult,
  hero,
  combatPlayer,
  robe,
  sceneId,
  clock,
  dt,
  reducedMotion,
  gaitState,
  flightPhaseRef,
  transitionState,
}) {
  const { stride, cast, strideMeta, castMeta } = wardrobeResult;
  const depthK = HERO_BASE_SCALE * getDepthScale(sceneId, hero.y);
  const flying = isFlightRobe(robe);
  const lift = computeFlightLift(robe, clock, reducedMotion, sceneId, hero.y);
  const liftPx = Math.round(lift * 2) / 2;

  if (wardrobeResult.reed) {
    const { row, dir } = gaitState;
    const [w, h] = REED.cell;
    const extra = reedExtraRows(wardrobeResult);
    const expanded = extra >= 1 && extra <= 4;
    const retreat = expanded && extra >= 2 && row === 2 ? gaitState.retreatFrame : null;
    const palm = extra >= 3 && dir === 1 && retreat != null;
    const landing = palm && extra === 4 ? gaitState.palmLanding : null;
    const bank = landing != null ? REED.rows + 3 : palm ? REED.rows + 2 : REED.rows + 1;
    const side = expanded && row === 2 ? gaitState.sideFrame : null;
    const braced = expanded && row === 2 && gaitState.braced;
    const col = braced ? 7 : (expanded ? gaitState.settleCol : null) ?? gaitState.col;
    const [cx, cy] = REED.anchor;
    const s = reedScale(depthK);
    const x = Math.round(hero.x - cx * s * dir);
    const y = Math.round(hero.y - cy * s - liftPx + (gaitState.bob || 0));
    let hand = HANDS[wardrobeResult.gender || 'male'][gaitState.col]?.[row];
    if (expanded && row === 2 && hand && gaitState.col >= 28) {
      // Offsets relative to the boot anchor in the new horizontal palm take.
      const hands = [[40, 87], [63, 73], [60, 74], [44, 74]];
      hand = palm ? [46, 64] : side != null ? hands[side - 11] : braced ? [37, 86] : col === 28 ? [37, 81] : [62, 72];
    }
    return {
      img: wardrobeResult.reed,
      u: (landing ?? retreat ?? side ?? (col % REED.cols)) * w,
      v: (retreat != null ? bank : side != null ? REED.rows : row + 5 * Math.floor(col / REED.cols)) * h,
      w,
      h,
      x,
      y,
      s,
      dir,
      alpha: 1,
      crisp: true,
      footY: hero.y,
      flying,
      liftPx,
      depthK,
      shadowScale: flying ? Math.max(0.28, 0.36 * depthK) : 0.42 * depthK,
      castHand: hand ? { x: x + (cx + hand[0]) * s * dir, y: y + hand[1] * s } : null,
    };
  }

  const frames = strideMeta.frames || 20;
  if (flying && !reducedMotion) {
    flightPhaseRef.value = (flightPhaseRef.value + dt * (gaitState.running ? 15 : 8.5)) % frames;
  }
  const strideFrame = flying
    ? (reducedMotion ? 0 : Math.floor(flightPhaseRef.value) % frames)
    : gaitState.frame;

  const windup = combatPlayer?.windup || 0;
  const castAge = Number.isFinite(combatPlayer?.castAge) ? combatPlayer.castAge : Infinity;
  const artWindup = 0.2;
  const release = artWindup + 0.16;

  const [sw, sh] = strideMeta.cell || [192, 192];
  const [scx, scy] = strideMeta.anchor || [90, 184];
  const strideScale = strideMeta.scale || 0.402985;

  const [cw, ch] = castMeta.cell || [300, 340];
  const frameAnchorsX = Array.isArray(castMeta.frameAnchorsX) && castMeta.frameAnchorsX.length >= 20
    ? castMeta.frameAnchorsX
    : DEFAULT_CAST_CENTERS;
  const castScale = castMeta.scale || (168 * strideScale) / 280;

  let img = stride;
  let u = 0;
  let v = 0;
  let w = sw;
  let h = sh;
  let cx = scx;
  let cy = scy;
  let baseScale = strideScale;

  const change = flying ? null : transitionState;

  if (stride && change !== null && change > 0 && (castAge >= release + 0.32 || (gaitState.running && castAge >= release))) {
    const row = Math.min((strideMeta.rows || 4) - 1, change);
    img = stride;
    u = frames * sw;
    v = row * sh;
  } else if (stride && gaitState.running) {
    const row = castAge < release ? timedPick([1, 2, 3, 3, 3, 2, 1], castAge, release) : 0;
    img = stride;
    u = strideFrame * sw;
    v = Math.min((strideMeta.rows || 4) - 1, row) * sh;
  } else if (cast && (windup > 0 || castAge < release + 0.32)) {
    let fIdx = 0;
    if (windup > 0) fIdx = timedPick([1, 6, 7, 8], castAge, artWindup);
    else if (castAge < release) fIdx = 9;
    else fIdx = timedPick([8, 7, 16, 17, 18, 19], castAge - release, 0.32);
    const cols = castMeta.cols || 5;
    img = cast;
    u = (fIdx % cols) * cw;
    v = Math.floor(fIdx / cols) * ch;
    w = cw;
    h = ch;
    cx = frameAnchorsX[fIdx] ?? (castMeta.anchor?.[0] || 140);
    cy = castMeta.anchor?.[1] || 329;
    baseScale = castScale;
  } else if (stride) {
    img = stride;
    u = strideFrame * sw;
    v = 0;
  }

  if (!img) {
    img = getFallbackActorCanvas(flying ? 'hero_snow' : 'hero_bamboo');
    u = 0;
    v = 0;
    w = img.width;
    h = img.height;
    cx = w * 0.5;
    cy = h - 10;
    baseScale = 0.72;
  }

  const s = baseScale * depthK;
  const dir = hero.facing < 0 ? -1 : 1;
  const drawX = Math.round((hero.x - cx * s * dir) * 2) / 2;
  const drawY = Math.round((hero.y - liftPx - cy * s) * 2) / 2;


  return {
    img,
    u,
    v,
    w,
    h,
    x: drawX,
    y: drawY,
    s,
    dir,
    alpha: 1,
    crisp: true,
    detailAtlas: img === cast,
    footY: hero.y,
    liftPx,
    depthK,
    shadowScale: flying ? Math.max(0.28, (0.36 - (liftPx - 10 * depthK) * 0.0022) * depthK) : 0.42 * depthK,
    flying,
  };
}

export function resolveMasterDrawItem({ manifest, images, pos, facing, combatEnemy, telegraphProgress, offerPose, sceneId, clock }) {
  const def = manifest?.actors?.master;
  const img = def?.src ? images.get(def.src.replace(/^\.?\//, '')) : null;
  const depthK = MASTER_BASE_SCALE * getDepthScale(sceneId, pos.y);
  const dir = facing < 0 ? -1 : 1;

  if (img && def) {
    const cols = def.cols || 6;
    const rows = def.rows || 2;
    const [cellW, cellH] = def.cell || [Math.floor(img.width / cols), Math.floor(img.height / rows)];
    const [ax, ay] = def.anchor || [120, 324];
    const baseScale = def.scale || 0.263;
    const totalFrames = def.frames || cols * rows;

    let frameIdx = 0;
    const enemyState = combatEnemy?.state;
    const castAge = Number.isFinite(combatEnemy?.castAge) ? combatEnemy.castAge : Infinity;
    if (enemyState === 'windup' || enemyState === 'telegraph') {
      // castAge refers to the previous strike until the new one lands.
      // Use the live wind-up so the teacher actually raises his hand.
      frameIdx = timedPick([2, 3, 3, 3, 4], telegraphProgress ?? 0, 1);
    } else if (castAge < 0.56) {
      frameIdx = timedPick([5, 5, 6, 7, 8, 9, 10, 11], Math.max(0, castAge), 0.56);
    } else if (offerPose) {
      frameIdx = 1;
    }
    const clampedIdx = Math.max(0, Math.min(totalFrames - 1, frameIdx));
    const col = clampedIdx % cols;
    const row = Math.floor(clampedIdx / cols);
    const v = img.height >= 1000 && row < 2 ? (row === 0 ? 310 : 657) : row * cellH;
    const s = baseScale * depthK;
    const drawY = Math.round((pos.y - ay * s) * 2) / 2;

    return {
      img,
      u: col * cellW,
      v,
      w: cellW,
      h: cellH,
      x: Math.round((pos.x - ax * s * dir) * 2) / 2,
      y: drawY,
      s,
      dir,
      alpha: 1,
      crisp: true,
      detailAtlas: true,
      footY: pos.y,
      shadowScale: 0.4 * depthK,
      headTopY: drawY + 14 * s,
    };
  }

  const fb = getFallbackActorCanvas('master');
  const s = 0.76 * depthK;
  const breath = Math.sin(clock * 2.1) * 0.8;
  const drawY = Math.round((pos.y - (fb.height - 10) * s + breath) * 2) / 2;
  return {
    img: fb,
    u: 0,
    v: 0,
    w: fb.width,
    h: fb.height,
    x: Math.round((pos.x - fb.width * 0.5 * s * dir) * 2) / 2,
    y: drawY,
    s,
    dir,
    alpha: 1,
    crisp: true,
    footY: pos.y,
    shadowScale: 0.4 * depthK,
    headTopY: drawY + 12 * s,
  };
}

const ENEMY_MANIFEST_KEYS = {
  wolf: 'enemyWolf',
  rogue: 'enemyRogue',
  golem: 'enemyGolem',
  serpent: 'enemySerpent',
  rival: 'enemyRival',
  'tide-boss': 'bossTide',
  'secret-guardian': 'enemyGuardian',
  'venom-toad': 'enemyToad',
  'shadow-assassin': 'enemyAssassin',
  'ferry-remnant': 'enemySerpent',
};

const ENEMY_DEFAULT_SPECS = {
  enemyWolf: { cols: 4, scale: 0.48, anchor: [128, 224], topMargin: 42, shadow: 0.54 },
  enemyRogue: { cols: 4, scale: 0.46, anchor: [128, 224], topMargin: 36, shadow: 0.44 },
  enemyGolem: { cols: 4, scale: 0.54, anchor: [128, 228], topMargin: 24, shadow: 0.62 },
  enemySerpent: { cols: 4, scale: 0.5, anchor: [128, 224], topMargin: 28, shadow: 0.52 },
  enemyRival: { cols: 4, scale: 0.46, anchor: [128, 224], topMargin: 20, shadow: 0.44 },
  bossTide: { cols: 5, scale: 0.62, anchor: [128, 232], topMargin: 8, shadow: 0.72 },
  enemyGuardian: { cols: 4, scale: 0.56, anchor: [128, 228], topMargin: 8, shadow: 0.64 },
  enemyToad: { cols: 4, scale: 0.5, anchor: [128, 224], topMargin: 60, shadow: 0.58 },
  enemyAssassin: { cols: 4, scale: 0.46, anchor: [128, 224], topMargin: 48, shadow: 0.42 },
};

// Unified resolver for wolf, rogue, golem, serpent, and 2-phase tide-boss
export function resolveEnemyDrawItem({ manifest, images, enemyId, actorKey, enemy, sceneId, clock, reducedMotion }) {
  const manifestKey = actorKey || ENEMY_MANIFEST_KEYS[enemyId] || 'enemyWolf';
  const def = manifest?.actors?.[manifestKey];
  const fallbackSpec = ENEMY_DEFAULT_SPECS[manifestKey] || ENEMY_DEFAULT_SPECS.enemyWolf;
  const img = def?.src ? images.get(def.src.replace(/^\.?\//, '')) : null;
  const depthK = HERO_BASE_SCALE * getDepthScale(sceneId, enemy.y);
  const defaultFacing = def?.defaultFacing === -1 ? -1 : 1;
  const wantFacing = enemy.facing < 0 ? -1 : 1;
  const dir = wantFacing * defaultFacing;

  const state = enemy.state || 'idle';
  const useImg = img || getFallbackEnemySheet(manifestKey);
  const cols = img ? (def?.cols || fallbackSpec.cols) : fallbackSpec.cols;
  const rows = img ? (def?.rows || 1) : 1;
  const cellW = img ? (def?.cell?.[0] || Math.floor(useImg.width / cols)) : 256;
  const cellH = img ? (def?.cell?.[1] || Math.floor(useImg.height / rows)) : 256;
  const anchor = img ? (def?.anchor || fallbackSpec.anchor) : fallbackSpec.anchor;
  const baseScale = img ? (def?.scale || fallbackSpec.scale) : fallbackSpec.scale;
  const states = def?.states || (cols >= 5
    ? { idle: 0, lunge: 1, cast: 2, phase2: 3, hit: 4, defeat: 4 }
    : { idle: 0, lunge: 1, cast: 2, hit: 3, defeat: 3 });

  let frameIdx = states.idle ?? 0;
  if (state === 'phase2' || (manifestKey === 'bossTide' && enemy.phase === 2 && state === 'windup')) {
    frameIdx = states.phase2 ?? states.cast ?? 2;
  } else if (state === 'lunge' || state === 'slam') {
    frameIdx = states.lunge ?? 1;
  } else if (state === 'cast' || state === 'windup' || state === 'telegraph') {
    frameIdx = states.cast ?? 2;
  } else if (state === 'hit' || state === 'stagger') {
    frameIdx = states.hit ?? (cols - 1);
  } else if (state === 'defeat') {
    frameIdx = states.defeat ?? (cols - 1);
  }

  const safeIdx = Math.max(0, Math.min(cols * rows - 1, frameIdx));
  const u = (safeIdx % cols) * cellW;
  const v = Math.floor(safeIdx / cols) * cellH;

  let offsetX = 0;
  let offsetY = 0;
  let alpha = 1;
  if (!reducedMotion) {
    if (state === 'idle') offsetY = Math.sin(clock * 3.2) * 2.0;
    else if (state === 'windup' || state === 'telegraph' || state === 'phase2') offsetX = Math.sin(clock * 34) * 2.4;
    else if (state === 'hit' || state === 'stagger') offsetX = Math.sin(clock * 44) * 4.2;
  }
  if (enemyId === 'ferry-remnant' || enemy.tint === 'remnant') {
    alpha = state === 'defeat' ? 0.48 : 0.84 + (reducedMotion ? 0 : 0.08 * Math.sin(clock * 4.5));
  } else if (state === 'defeat') {
    alpha = 0.62;
  }

  const s = baseScale * depthK;
  const drawY = Math.round((enemy.y + offsetY - anchor[1] * s) * 2) / 2;

  return {
    img: useImg,
    u,
    v,
    w: cellW,
    h: cellH,
    x: Math.round((enemy.x + offsetX - anchor[0] * s * dir) * 2) / 2,
    y: drawY,
    s,
    dir,
    alpha,
    crisp: true,
    footY: enemy.y,
    shadowScale: fallbackSpec.shadow * depthK,
    headTopY: drawY + fallbackSpec.topMargin * s,
  };
}

// Rush out, brace, step back. Only sprite offsets change, never the street
// hotspots, collision circles, foot depth or interaction destinations.
const RUSH_X = [0, 3, 7, 10, 10, 10, 10, 9, 6, 3, 0, 0, 0, 0];
const RUSH_Y = [0, -3, -4, 0, 0, -2, 0, 0, -2, -2, 0, 0, 0, 0];
const REACH = [0, 1, 2, 3, 4, 4, 4, 4, 3, 2, 2, 1, 1, 0];

// Unified resolver for BOTH npcs.webp (rect format) and npcs-ext.webp (row + cell format)
export function resolveNpcDrawItem({
  manifest,
  images,
  actorKey,
  fallbackKey,
  gust,
  hero,
  pos,
  facing,
  sceneId,
  clock,
  phaseOffset = 0,
  reducedMotion = false,
}) {
  const npcs = manifest?.actors?.npcs || {};
  const def = npcs[actorKey] || (fallbackKey ? npcs[fallbackKey] : null);
  const img = def?.src ? images.get(def.src.replace(/^\.?\//, '')) : null;
  const depthK = HERO_BASE_SCALE * getDepthScale(sceneId, pos.y);
  let dir = facing < 0 ? -1 : 1;

  if (img && def) {
    let baseU = 0;
    let v = 0;
    let w = 224;
    let h = 192;
    if (Array.isArray(def.rect) && def.rect.length === 4) {
      [baseU, v, w, h] = def.rect;
    } else {
      const cell = def.cell || [224, 192];
      w = cell[0];
      h = cell[1];
      baseU = 0;
      v = (def.row || 0) * h;
    }
    const frames = Math.max(1, def.frames || 1);
    const fps = def.fps || 5;
    let frameCol = 0;
    let dx = 0, dy = 0;
    const alarm = gust && actorKey === 'noodleVendor' &&
      (gust.noodle === 'open' || gust.noodle === 'burnt') && gust.fire !== 7;
    const brace = gust && actorKey === 'herbalist' && gust.herb === 'open';
    if (alarm || brace) {
      // Hold the ledger shut. Only the leftmost fuse is left of the stall.
      dir = alarm && gust.fire === 6 ? -1 : 1;
      const beat = Math.floor(clock * (alarm ? 13 : 10)) % RUSH_X.length;
      if (brace) frameCol = reducedMotion ? 4 : REACH[beat];
      if (!reducedMotion) {
        dx = dir * RUSH_X[beat];
        dy = RUSH_Y[beat];
      }
    } else if (gust?.gate === 'open' && actorKey === 'pierScout' && hero) {
      // The lantern rises as the player approaches the cord or the scout.
      const distance = Math.min(Math.hypot(hero.x - 640, hero.y - 499),
        Math.hypot(hero.x - pos.x, hero.y - pos.y));
      frameCol = reducedMotion ? (distance < 160 ? 4 : 0)
        : Math.max(0, Math.min(4, Math.floor((240 - distance) / 32)));
    } else if (!reducedMotion && frames > 1 && baseU + frames * w <= img.width) {
      const cycle = frames * 2 - 2;
      const step = Math.floor((clock * fps * 0.45 + phaseOffset * 3.7) % cycle);
      frameCol = step < frames ? step : cycle - step;
    }
    const u = baseU + frameCol * w;
    const anchor = def.anchor || [w * 0.5, h * 0.865];
    const baseScale = def.scale || 0.45;
    const s = baseScale * depthK;

    return {
      img,
      u,
      v,
      w,
      h,
      x: Math.round((pos.x - anchor[0] * s * dir) * 2) / 2 + dx,
      y: Math.round((pos.y - anchor[1] * s) * 2) / 2 + dy,
      s,
      dir,
      alpha: 1,
      crisp: true,
      footY: pos.y,
      shadowScale: 0.36 * depthK,
    };
  }

  const fb = getFallbackActorCanvas(actorKey);
  const s = 0.7 * depthK;
  const breath = reducedMotion ? 0 : Math.sin(clock * 2.2 + phaseOffset) * 1.1;
  return {
    img: fb,
    u: 0,
    v: 0,
    w: fb.width,
    h: fb.height,
    x: Math.round((pos.x - fb.width * 0.5 * s * dir) * 2) / 2,
    y: Math.round((pos.y - (fb.height - 10) * s + breath) * 2) / 2,
    s,
    dir,
    alpha: 1,
    crisp: true,
    footY: pos.y,
    shadowScale: 0.36 * depthK,
  };
}

const PROP_EXT_KEYS = {
  'alchemy-stove': { key: 'alchemy_stove', defaultSheet: 'sheet', defaultIndex: 0, defaultScale: 0.42, shadow: 0.42 },
  'meditation-mat': { key: 'meditation_mat', defaultSheet: 'sheet', defaultIndex: 1, defaultScale: 0.42, shadow: 0 },
  noticeboard: { key: 'notice_board', defaultSheet: 'sheet', defaultIndex: 2, defaultScale: 0.48, shadow: 0.44 },
  'notice-board': { key: 'notice_board', defaultSheet: 'sheet', defaultIndex: 2, defaultScale: 0.48, shadow: 0.44 },
  'cliff-chest': { key: 'cliff_chest', defaultSheet: 'sheet', defaultIndex: 3, defaultScale: 0.36, shadow: 0.46 },
  'bronze-dummy': { key: 'bronze_dummy', defaultSheet: 'sheetWave4', defaultIndex: 0, defaultScale: 0.44, shadow: 0.46 },
  'lore-desk': { key: 'lore_desk', defaultSheet: 'sheetWave4', defaultIndex: 1, defaultScale: 0.44, shadow: 0.44 },
  'spirit-altar': { key: 'spirit_altar', defaultSheet: 'sheetWave4', defaultIndex: 2, defaultScale: 0.46, shadow: 0.54 },
  'jade-reliquary': { key: 'jade_reliquary', defaultSheet: 'sheetWave4', defaultIndex: 3, defaultScale: 0.36, shadow: 0.42 },
  'rare-herb-node': { key: 'rare_herb', defaultSheet: 'sheetWave5', defaultIndex: 0, defaultScale: 0.36, shadow: 0.34 },
  'zither-stone': { key: 'zither_stone', defaultSheet: 'sheetWave5', defaultIndex: 1, defaultScale: 0.44, shadow: 0.44 },
  'herb-pool': { key: 'herb_pool', defaultSheet: 'sheetWave5', defaultIndex: 2, defaultScale: 0.48, shadow: 0.52 },
  'zither-rack': { key: 'zither_rack', defaultSheet: 'sheetWave5', defaultIndex: 3, defaultScale: 0.44, shadow: 0.4 },
};

// Resolve interactive world props (props-ext.webp + props-wave4.webp + relics.webp HD-2D pixel sprites)
export function resolvePropDrawItem({
  manifest,
  images,
  propType,
  pos,
  sceneId,
  harvested = false,
  lanternLit = false,
  clock = 0,
  reducedMotion = false,
}) {
  const depthK = getDepthScale(sceneId, pos.y);

  // Wave 3 & Wave 4 Style D pixel props sheets (props-ext.webp / props-wave4.webp)
  const extSpec = PROP_EXT_KEYS[propType];
  if (extSpec) {
    const entry = manifest?.props?.map?.[extSpec.key];
    const sheetKey = entry?.sheet || extSpec.defaultSheet || 'sheet';
    const sheet = manifest?.props?.[sheetKey] || manifest?.props?.sheet;
    const img = sheet?.src ? images?.get(sheet.src.replace(/^\.?\//, '')) : null;
    if (img) {
      const cols = sheet.cols || 4;
      const rows = sheet.rows || 1;
      const [cellW, cellH] = sheet.cell || [Math.floor(img.width / cols), Math.floor(img.height / rows)];
      const [anchorX, anchorY] = entry?.anchor || sheet.anchor || [cellW * 0.5, cellH * 0.875];
      const idx = entry?.index ?? extSpec.defaultIndex;
      const u = (idx % cols) * cellW;
      const v = Math.floor(idx / cols) * cellH;
      const baseScale = entry?.scale ?? extSpec.defaultScale;
      const s = baseScale * depthK;
      return {
        img,
        u,
        v,
        w: cellW,
        h: cellH,
        x: Math.round((pos.x - anchorX * s) * 2) / 2,
        y: Math.round((pos.y - anchorY * s) * 2) / 2,
        s,
        dir: 1,
        alpha: 1,
        crisp: true,
        footY: pos.y,
        shadowScale: extSpec.shadow * depthK,
      };
    }
  }

  if (propType === 'chest' || propType === 'ancestral-box') {
    const sheet = manifest?.items?.sheets?.relics;
    const img = sheet?.src ? images?.get(sheet.src.replace(/^\.?\//, '')) : null;
    if (img) {
      const cols = sheet.cols || 4;
      const rows = sheet.rows || 2;
      const cellW = Math.floor(img.width / cols);
      const cellH = Math.floor(img.height / rows);
      const idx = 7;
      const u = (idx % cols) * cellW;
      const v = Math.floor(idx / cols) * cellH;
      const s = (propType === 'ancestral-box' ? 0.24 : 0.28) * depthK;
      const anchorX = cellW * 0.5;
      const anchorY = cellH * 0.86;
      return {
        img,
        u,
        v,
        w: cellW,
        h: cellH,
        x: Math.round((pos.x - anchorX * s) * 2) / 2,
        y: Math.round((pos.y - anchorY * s) * 2) / 2,
        s,
        dir: 1,
        alpha: 1,
        crisp: true,
        footY: pos.y,
        shadowScale: 0.5 * depthK,
      };
    }
  }

  const key =
    propType === 'shrine-lantern'
      ? (lanternLit ? 'shrine-lantern-lit' : 'shrine-lantern-off')
      : (harvested && ['bamboo-dew-node', 'cold-stone-node'].includes(propType) ? `${propType}-done` : propType);
  const img = getPropCanvas(key);
  const s = 0.92 * depthK;
  const bob = !harvested && !reducedMotion && ['bamboo-dew-node', 'cold-stone-node'].includes(propType)
    ? Math.sin(clock * 3.0) * 1.4
    : 0;
  return {
    img,
    u: 0,
    v: 0,
    w: img.width,
    h: img.height,
    x: Math.round((pos.x - img.width * 0.5 * s) * 2) / 2,
    y: Math.round((pos.y - (img.height - 8) * s + bob) * 2) / 2,
    s,
    dir: 1,
    alpha: 1,
    crisp: true,
    footY: pos.y,
    shadowScale: propType === 'meditation-mat' ? 0 : 0.36 * depthK,
  };
}

// --- Crisp HD-2D fallback sprites & world props ---
const fallbackCache = new Map();

function makeCanvas(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return c;
}

function getFallbackActorCanvas(key) {
  if (fallbackCache.has(key)) return fallbackCache.get(key);
  const palettes = {
    hero_bamboo: { robe: '#2e6f68', trim: '#c8a45e', sash: '#b84434', hair: '#1c1824', hat: null },
    hero_snow: { robe: '#d8e8f0', trim: '#6ea8c8', sash: '#3e6e94', hair: '#1c1824', hat: null },
    master: { robe: '#3d4559', trim: '#d8be85', sash: '#8a3430', hair: '#e5e8ef', hat: null },
    noodleVendor: { robe: '#6d4c3b', trim: '#d8b47c', sash: '#b84434', hair: '#2c2220', hat: 'band' },
    herbalist: { robe: '#3b5c4d', trim: '#c8a45e', sash: '#825a34', hair: '#565055', hat: 'bun' },
    pierScout: { robe: '#47556b', trim: '#bfa16c', sash: '#7a3b2e', hair: '#25212a', hat: 'straw' },
    gatherer: { robe: '#596342', trim: '#b7a06d', sash: '#6e492e', hair: '#2a221d', hat: 'straw' },
    boatman: { robe: '#4c3f38', trim: '#a6895b', sash: '#8c3c2f', hair: '#453e3c', hat: 'straw' },
    farewellGuest: { robe: '#53455c', trim: '#c8a45e', sash: '#9e4738', hair: '#2b2430', hat: 'bun' },
    steward: { robe: '#4a3530', trim: '#d2b26e', sash: '#7c2f26', hair: '#726a6d', hat: 'cap' },
    alchemist: { robe: '#344a5c', trim: '#d8b068', sash: '#b84434', hair: '#2a242c', hat: 'bun' },
    talismanMaster: { robe: '#5c4b2d', trim: '#e0c06c', sash: '#8a362c', hair: '#383034', hat: 'cap' },
    nightMerchant: { robe: '#262436', trim: '#9288a8', sash: '#5a3668', hair: '#343040', hat: 'straw' },
    woodScout: { robe: '#2c5442', trim: '#b5aa76', sash: '#843e2d', hair: '#1f1c24', hat: 'straw' },
    shrineGuard: { robe: '#444b52', trim: '#b5a076', sash: '#6e342c', hair: '#8d8b90', hat: 'cap' },
    storyteller: { robe: '#593b34', trim: '#dfb872', sash: '#8c3c2f', hair: '#6b656c', hat: 'cap' },
    rivalNpc: { robe: '#2d3f5e', trim: '#dce8f6', sash: '#6aa2d8', hair: '#181a24', hat: null },
    blacksmith: { robe: '#44322a', trim: '#c48f50', sash: '#8a3224', hair: '#2a201e', hat: 'band' },
    librarian: { robe: '#2e4652', trim: '#d6be84', sash: '#5a7882', hair: '#4a464e', hat: 'cap' },
    arenaMaster: { robe: '#4f2c26', trim: '#dfa854', sash: '#9a3624', hair: '#241e22', hat: 'band' },
    valleyHermit: { robe: '#35543e', trim: '#d2b878', sash: '#6e4e2a', hair: '#d8d8d6', hat: 'straw' },
    zitherCultivator: { robe: '#313a5a', trim: '#c8d6ee', sash: '#5e76a8', hair: '#1d1c28', hat: null },
  };
  const pal = palettes[key] || palettes.pierScout;
  const c = makeCanvas(96, 136, (ctx) => {
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    px(30, 26, 36, 98, '#1a131f');
    px(34, 114, 11, 14, '#241b24');
    px(51, 114, 11, 14, '#241b24');
    px(32, 74, 32, 42, pal.robe);
    px(32, 74, 32, 4, pal.trim);
    px(32, 68, 32, 7, pal.sash);
    px(44, 72, 8, 22, pal.sash);
    px(28, 42, 40, 28, pal.robe);
    px(44, 44, 8, 24, pal.trim);
    px(26, 66, 7, 7, '#f1cfa9');
    px(63, 66, 7, 7, '#f1cfa9');
    px(36, 18, 24, 24, '#f1cfa9');
    px(34, 14, 28, 10, pal.hair);
    px(34, 20, 4, 14, pal.hair);
    px(58, 20, 4, 12, pal.hair);
    px(43, 28, 3, 3, '#1e1624');
    px(52, 28, 3, 3, '#1e1624');
    if (pal.hat === 'straw') {
      px(20, 14, 56, 6, '#c4a265');
      px(28, 8, 40, 7, '#a8844c');
      px(36, 4, 24, 5, '#8c6b3b');
    } else if (pal.hat === 'cap') {
      px(34, 8, 28, 10, '#27202c');
      px(38, 6, 20, 4, pal.trim);
    } else {
      px(42, 8, 12, 8, pal.hair);
      px(40, 12, 16, 3, pal.sash);
    }
  });
  fallbackCache.set(key, c);
  return c;
}

function getFallbackEnemySheet(manifestKey) {
  if (fallbackCache.has(manifestKey)) return fallbackCache.get(manifestKey);
  const cols = manifestKey === 'bossTide' ? 5 : 4;
  const palettes = {
    enemyWolf: { body: '#275b63', accent: '#52e0bd', eye: '#ff5238' },
    enemyRogue: { body: '#2c2536', accent: '#b84434', eye: '#ffd27a' },
    enemyGolem: { body: '#5a5a64', accent: '#d6a44e', eye: '#5ef2c8' },
    enemySerpent: { body: '#1f5e6e', accent: '#62f0df', eye: '#ffbc42' },
    enemyRival: { body: '#2b3e5c', accent: '#9ed2ff', eye: '#e8f6ff' },
    bossTide: { body: '#243a4d', accent: '#e8523c', eye: '#68ffe8' },
    enemyGuardian: { body: '#234c66', accent: '#7cf2ff', eye: '#e8ffff' },
    enemyToad: { body: '#245834', accent: '#7ef254', eye: '#ffe648' },
    enemyAssassin: { body: '#231932', accent: '#9a58ff', eye: '#e8c4ff' },
  };
  const pal = palettes[manifestKey] || palettes.enemyWolf;
  const c = makeCanvas(256 * cols, 256, (ctx) => {
    for (let f = 0; f < cols; f++) {
      const ox = f * 256;
      ctx.save();
      ctx.translate(ox + 128, 224);
      if (f === 1) ctx.translate(16, -8);
      if (f === cols - 1) ctx.scale(1, 0.78);
      const px = (x, y, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };
      if (manifestKey === 'bossTide') {
        px(-68, -168, 136, 152, '#161b26');
        px(-60, -160, 120, 136, pal.body);
        px(-76, -138, 24, 86, pal.accent);
        px(52, -138, 24, 86, pal.accent);
        px(-44, -184, 88, 42, '#1d3242');
        px(-26, -166, 14, 8, pal.eye);
        px(12, -166, 14, 8, pal.eye);
        px(-50, -196, 16, 22, '#78ffe8');
        px(34, -196, 16, 22, '#78ffe8');
      } else if (manifestKey === 'enemyGolem') {
        px(-56, -148, 112, 142, '#222129');
        px(-48, -140, 96, 112, pal.body);
        px(-22, -110, 44, 14, pal.accent);
        px(-16, -128, 10, 8, pal.eye);
        px(6, -128, 10, 8, pal.eye);
      } else if (manifestKey === 'enemySerpent') {
        px(-58, -42, 116, 36, '#14333d');
        px(-42, -96, 78, 62, pal.body);
        px(10, -148, 48, 56, pal.body);
        px(24, -136, 16, 8, pal.eye);
        px(-22, -112, 14, 48, pal.accent);
      } else {
        px(-44, -134, 88, 128, '#1a1522');
        px(-36, -126, 72, 108, pal.body);
        px(-36, -86, 72, 14, pal.accent);
        px(6, -116, 14, 6, pal.eye);
      }
      ctx.restore();
    }
  });
  fallbackCache.set(manifestKey, c);
  return c;
}

function getPropCanvas(key) {
  if (fallbackCache.has(`prop:${key}`)) return fallbackCache.get(`prop:${key}`);
  let c;
  if (key === 'meditation-mat') {
    c = makeCanvas(72, 34, (ctx) => {
      ctx.fillStyle = '#241816';
      ctx.beginPath();
      ctx.ellipse(36, 20, 30, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b683e';
      ctx.beginPath();
      ctx.ellipse(36, 18, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d4b46c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(36, 18, 17, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (key === 'alchemy-stove' || key === 'forge-stall') {
    c = makeCanvas(68, 76, (ctx) => {
      ctx.fillStyle = '#1d1518';
      ctx.fillRect(14, 18, 40, 50);
      ctx.fillStyle = '#4a352c';
      ctx.fillRect(18, 22, 32, 40);
      ctx.fillStyle = '#75533e';
      ctx.fillRect(16, 20, 36, 8);
      ctx.fillStyle = '#c8a45e';
      ctx.fillRect(22, 12, 24, 8);
      ctx.fillStyle = '#ff7b30';
      ctx.fillRect(26, 44, 16, 12);
      ctx.fillStyle = '#ffda78';
      ctx.fillRect(29, 47, 10, 6);
    });
  } else if (key === 'shrine-lantern-lit' || key === 'shrine-lantern-off') {
    const lit = key === 'shrine-lantern-lit';
    c = makeCanvas(56, 84, (ctx) => {
      ctx.fillStyle = '#1f232b';
      ctx.fillRect(12, 66, 32, 12);
      ctx.fillRect(20, 42, 16, 26);
      ctx.fillStyle = '#5a606c';
      ctx.fillRect(14, 68, 28, 8);
      ctx.fillRect(22, 42, 12, 26);
      ctx.fillStyle = '#3b414c';
      ctx.fillRect(14, 22, 28, 22);
      ctx.fillStyle = lit ? '#68ffe0' : '#252b34';
      ctx.fillRect(20, 26, 16, 14);
      if (lit) {
        ctx.fillStyle = '#f2fff9';
        ctx.fillRect(24, 29, 8, 8);
      }
      ctx.fillStyle = '#6c7482';
      ctx.fillRect(10, 16, 36, 7);
      ctx.fillRect(18, 10, 20, 6);
    });
  } else if (key === 'sword-stele' || key === 'ancient-stele') {
    c = makeCanvas(64, 96, (ctx) => {
      ctx.fillStyle = '#1b1d24';
      ctx.fillRect(10, 74, 44, 16);
      ctx.fillRect(16, 12, 32, 64);
      ctx.fillStyle = '#555d68';
      ctx.fillRect(19, 16, 26, 58);
      ctx.fillStyle = key === 'sword-stele' ? '#70ffe2' : '#d8b468';
      ctx.fillRect(28, 24, 4, 38);
      ctx.fillRect(24, 36, 16, 3);
    });
  } else if (key === 'cave-array-gate') {
    c = makeCanvas(86, 90, (ctx) => {
      ctx.fillStyle = '#16282e';
      ctx.fillRect(8, 12, 70, 72);
      ctx.strokeStyle = '#4ef2d8';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 18, 58, 60);
      ctx.beginPath();
      ctx.arc(43, 48, 18, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (key === 'noticeboard' || key === 'family-ledger') {
    c = makeCanvas(64, 72, (ctx) => {
      ctx.fillStyle = '#241815';
      ctx.fillRect(10, 14, 44, 52);
      ctx.fillStyle = '#5c3c29';
      ctx.fillRect(12, 16, 40, 34);
      ctx.fillStyle = '#efe3c6';
      ctx.fillRect(16, 20, 14, 24);
      ctx.fillRect(34, 22, 14, 20);
      ctx.fillStyle = '#b84434';
      ctx.fillRect(20, 24, 6, 3);
    });
  } else if (key.startsWith('bamboo-dew-node') || key.startsWith('cold-stone-node')) {
    const done = key.endsWith('-done');
    const isCold = key.startsWith('cold-stone');
    c = makeCanvas(56, 52, (ctx) => {
      ctx.fillStyle = isCold ? '#233a4a' : '#234a36';
      ctx.fillRect(10, 28, 36, 16);
      if (!done) {
        ctx.fillStyle = isCold ? '#66e3ff' : '#7ef5a8';
        ctx.fillRect(18, 14, 8, 18);
        ctx.fillRect(30, 18, 8, 14);
        ctx.fillStyle = '#f2ffff';
        ctx.fillRect(20, 12, 4, 5);
      }
    });
  } else {
    c = makeCanvas(76, 62, (ctx) => {
      ctx.fillStyle = '#181014';
      ctx.fillRect(6, 12, 64, 44);
      ctx.fillStyle = '#4a281d';
      ctx.fillRect(9, 15, 58, 38);
      ctx.fillStyle = '#c8a45e';
      ctx.fillRect(9, 27, 58, 4);
      ctx.fillRect(32, 24, 12, 12);
    });
  }
  fallbackCache.set(`prop:${key}`, c);
  return c;
}
