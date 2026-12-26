// D 斜俯视 ↔ B 横向手绘村南吊桥切镜与脚夫避让底座。
// 桥面曲线、缩放、起点与视差比例沿用归档分支 archive/pre-opening-eb28c2f 的 bridge.js 参数。

export const BRIDGE_VIEW_W = 1672;
export const BRIDGE_VIEW_H = 941;
export const BRIDGE_ZOOM = 1.073;
export const BRIDGE_START = 382;
export const BRIDGE_SPAN = 1188;
export const FAR_PARALLAX = 0.19;

const DECK = [
  [0, 558],
  [598, 558],
  [644, 562],
  [745, 570],
  [850, 574],
  [928, 574],
  [1026, 580],
  [1150, 579],
  [1230, 580],
  [1340, 576],
  [1450, 569],
  [1500, 562],
  [1584, 546],
  [1672, 515],
];

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function deckY(x) {
  if (x <= DECK[0][0]) return DECK[0][1];
  for (let i = 1; i < DECK.length; i++) {
    const [x1, y1] = DECK[i];
    if (x <= x1) {
      const [x0, y0] = DECK[i - 1];
      const u = (x - x0) / (x1 - x0);
      return y0 + (y1 - y0) * u;
    }
  }
  return DECK[DECK.length - 1][1];
}

export function cameraLayers(t, follow = 1) {
  const clamped = clamp01(t);
  const baseX = BRIDGE_VIEW_W * 0.5 * (1 - BRIDGE_ZOOM);
  const baseY = BRIDGE_VIEW_H * 0.5 * (1 - BRIDGE_ZOOM);
  const offset = (49 - 98 * clamped) * follow;
  return {
    zoom: BRIDGE_ZOOM,
    foreground: {
      tx: baseX + offset,
      ty: baseY,
      factor: 1,
    },
    farMountains: {
      tx: baseX + offset * FAR_PARALLAX,
      ty: baseY,
      factor: FAR_PARALLAX,
    },
  };
}

export function createBridgeCrossing(initialState = null) {
  let active = false;
  let entrySide = 'north';
  let t = 0; // 0 = 北端入口，1 = 南端出口
  let targetT = null;
  let walking = false;
  let facing = 'right';
  let carrier = null;
  let porterTime = 0;
  let waitLeft = 0;
  let steppedAside = false;
  let lane = 0;

  function journey() {
    return (porterTime + 7.3) % 27;
  }

  function porterX() {
    const u = journey();
    return u < 13.5 ? 526 + u * 96 : 1822 - (u - 13.5) * 96;
  }

  function porterFacing() {
    return journey() < 13.5 ? 1 : -1;
  }

  function heroX() {
    return BRIDGE_START + t * BRIDGE_SPAN;
  }

  function enterFromD(actorState = {}, side = 'north') {
    active = true;
    entrySide = side === 'south' ? 'south' : 'north';
    t = entrySide === 'south' ? 1 : 0;
    targetT = null;
    walking = false;
    facing = entrySide === 'south' ? 'left' : 'right';
    // 完整保留年龄、外貌、包袱、任务与世界时刻，切镜 0 额外扣时。
    carrier = {
      age: actorState.age ?? 15,
      look: actorState.look ? { ...actorState.look } : null,
      packedBag: !!actorState.packedBag,
      promise: actorState.promise ?? null,
      worldTicks: actorState.worldTicks ?? '0',
    };
    porterTime = 0;
    waitLeft = 0;
    steppedAside = false;
    lane = 0;
    return state();
  }

  function setTargetX(x) {
    targetT = clamp01((x - BRIDGE_START) / BRIDGE_SPAN);
    return targetT;
  }

  function move(dir, dt, speed = 0.24) {
    if (!active) return state();
    if (dir !== 0) {
      targetT = null;
      t = clamp01(t + Math.sign(dir) * speed * dt);
      facing = dir > 0 ? 'right' : 'left';
      walking = true;
    } else if (targetT !== null) {
      const diff = targetT - t;
      const step = speed * dt;
      if (Math.abs(diff) <= step) {
        t = targetT;
        targetT = null;
        walking = false;
      } else {
        t += Math.sign(diff) * step;
        facing = diff > 0 ? 'right' : 'left';
        walking = true;
      }
    } else {
      walking = false;
    }
    return state();
  }

  function stepTraffic(dt) {
    const dx = porterX() - heroX();
    const pDir = porterFacing();
    if (Math.abs(dx) > 184) steppedAside = false;
    if (!steppedAside && Math.abs(dx) < 138) {
      steppedAside = true;
      if (pDir * dx < 0 || walking) waitLeft = 0.62;
    }
    const z = clamp01((Math.abs(dx) - 89) / (162 - 89));
    const target = 1 - z * z * (3 - 2 * z);
    lane += Math.max(-5 * dt, Math.min(5 * dt, target - lane));
    if (waitLeft > 0) waitLeft = Math.max(0, waitLeft - dt);
    else porterTime += dt;
    return {
      porterX: porterX(),
      waitLeft,
      lane,
      steppedAside,
      dx,
    };
  }

  function exitToD() {
    const exitSide = t >= 0.99 ? 'south' : t <= 0.01 ? 'north' : entrySide;
    const result = {
      exitSide,
      returnedToEntry: exitSide === entrySide,
      extraCostTicks: '0',
      actor: carrier ? { ...carrier, look: carrier.look ? { ...carrier.look } : null } : null,
      facing,
    };
    active = false;
    walking = false;
    targetT = null;
    return result;
  }

  function state() {
    const x = heroX();
    return {
      active,
      entrySide,
      t,
      x,
      y: deckY(x),
      facing,
      walking,
      actor: carrier,
      layers: cameraLayers(t),
      porter: {
        x: porterX(),
        facing: porterFacing(),
        waitLeft,
        lane,
        steppedAside,
      },
    };
  }

  if (initialState) enterFromD(initialState.actor, initialState.side);

  return {
    enterFromD,
    setTargetX,
    move,
    stepTraffic,
    exitToD,
    state,
  };
}
