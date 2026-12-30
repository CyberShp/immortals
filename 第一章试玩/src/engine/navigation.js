// Per-scene walkable navigation grid, 8-directional A* pathfinding,
// NPC personal-radius obstacle avoidance, and boundary-sliding keyboard locomotion.
import { STAGE_WIDTH, STAGE_HEIGHT } from './scenes.js';

const STEER_ANGLES = [0, 0.36, -0.36, 0.72, -0.72].map((a) => [
  Math.cos(a),
  Math.sin(a),
]);
const DIRS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i];
    const yi = poly[i + 1];
    const xj = poly[j];
    const yj = poly[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInObstacle(x, y, obs) {
  if (!obs) return false;
  if (obs.type === 'rect') {
    return x >= obs.x && x <= obs.x + obs.w && y >= obs.y && y <= obs.y + obs.h;
  }
  if (obs.type === 'circle') {
    const dx = x - obs.x;
    const dy = y - obs.y;
    return dx * dx + dy * dy < obs.r * obs.r;
  }
  if (obs.type === 'poly' && Array.isArray(obs.points)) {
    return pointInPoly(x, y, obs.points);
  }
  return false;
}

function blockedByDynamic(x, y, dynamicObstacles) {
  if (!dynamicObstacles || !dynamicObstacles.length) return false;
  for (let i = 0; i < dynamicObstacles.length; i++) {
    const o = dynamicObstacles[i];
    if (!o || !(o.r > 0)) continue;
    const dx = x - o.x;
    const dy = y - o.y;
    if (dx * dx + dy * dy < o.r * o.r) return true;
  }
  return false;
}

export function createNavigator(sceneDef, GRID_STRIDE = 8) {
  // The inner city occupies four viewports. Local scenes keep the default bounds.
  const width = sceneDef.width ?? STAGE_WIDTH;
  const height = sceneDef.height ?? STAGE_HEIGHT;
  const GRID_W = Math.ceil(width / GRID_STRIDE) + 1;
  const GRID_H = Math.ceil(height / GRID_STRIDE) + 1;
  const staticGrid = new Uint8Array(GRID_W * GRID_H);
  const walkablePolys = sceneDef.walkable || [];
  const staticObstacles = sceneDef.obstacles || [];

  const idxOf = (gx, gy) => gy * GRID_W + gx;
  const toGridX = (x) => Math.max(0, Math.min(GRID_W - 1, Math.round(x / GRID_STRIDE)));
  const toGridY = (y) => Math.max(0, Math.min(GRID_H - 1, Math.round(y / GRID_STRIDE)));

  for (let gy = 0; gy < GRID_H; gy++) {
    const wy = gy * GRID_STRIDE;
    for (let gx = 0; gx < GRID_W; gx++) {
      const wx = gx * GRID_STRIDE;
      let ok = false;
      for (let p = 0; p < walkablePolys.length; p++) {
        if (pointInPoly(wx, wy, walkablePolys[p])) {
          ok = true;
          break;
        }
      }
      if (ok) {
        for (let o = 0; o < staticObstacles.length; o++) {
          if (pointInObstacle(wx, wy, staticObstacles[o])) {
            ok = false;
            break;
          }
        }
      }
      staticGrid[idxOf(gx, gy)] = ok ? 1 : 0;
    }
  }

  function isStaticWalkable(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (x < 0 || x > width || y < 0 || y > height) return false;
    let ok = false;
    for (let p = 0; p < walkablePolys.length; p++) {
      if (pointInPoly(x, y, walkablePolys[p])) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
    for (let o = 0; o < staticObstacles.length; o++) {
      if (pointInObstacle(x, y, staticObstacles[o])) return false;
    }
    return true;
  }

  function isWalkable(x, y, dynamicObstacles = []) {
    if (!isStaticWalkable(x, y)) return false;
    if (blockedByDynamic(x, y, dynamicObstacles)) return false;
    return true;
  }

  function cellWalkable(gx, gy, dynamicObstacles) {
    if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) return false;
    if (!staticGrid[idxOf(gx, gy)]) return false;
    if (dynamicObstacles && dynamicObstacles.length) {
      return !blockedByDynamic(gx * GRID_STRIDE, gy * GRID_STRIDE, dynamicObstacles);
    }
    return true;
  }

  function hasLineOfSight(x0, y0, x1, y1, dynamicObstacles = []) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    for(const o of dynamicObstacles) {
      const t=Math.max(0,Math.min(1,((o.x-x0)*(x1-x0)+(o.y-y0)*(y1-y0))/(dist*dist||1)));
      if (Math.hypot(x0+t*(x1-x0)-o.x,y0+t*(y1-y0)-o.y)<o.r) return false;
    }
    const steps = Math.max(1, Math.ceil(dist / 2));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sx = x0 + (x1 - x0) * t;
      const sy = y0 + (y1 - y0) * t;
      if (!isWalkable(sx, sy, dynamicObstacles)) return false;
    }
    return true;
  }

  function nearestWalkable(x, y, dynamicObstacles = [], maxRadius = 220) {
    if (isWalkable(x, y, dynamicObstacles)) return { x, y };
    const cx = Math.max(0, Math.min(width, Number.isFinite(x) ? x : width * 0.5));
    const cy = Math.max(0, Math.min(height, Number.isFinite(y) ? y : height * 0.65));
    const originGx = toGridX(cx);
    const originGy = toGridY(cy);
    const maxRing = Math.ceil(maxRadius / GRID_STRIDE);
    let best = null;
    let bestD2 = Infinity;

    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const gx = originGx + dx;
          const gy = originGy + dy;
          if (!cellWalkable(gx, gy, dynamicObstacles)) continue;
          const wx = gx * GRID_STRIDE;
          const wy = gy * GRID_STRIDE;
          const d2 = (wx - cx) * (wx - cx) + (wy - cy) * (wy - cy);
          if (d2 < bestD2) {
            bestD2 = d2;
            best = { x: wx, y: wy };
          }
        }
      }
      if (best) return best;
    }
    const def = sceneDef.spawns?.default || { x: 400, y: 520 };
    return { x: def.x, y: def.y };
  }

  // Reusable A* scratch buffers
  const totalCells = GRID_W * GRID_H;
  // Match heap costs (JS doubles). Float32 rounding discarded valid diagonal
  // paths as stale, so auto-walk ran straight into the watchman on South Street.
  const gScore = new Float64Array(totalCells);
  const closed = new Uint8Array(totalCells);
  const cameFrom = new Int32Array(totalCells);

  function findPath(startX, startY, goalX, goalY, dynamicObstacles = []) {
    const startPt = isWalkable(startX, startY, dynamicObstacles)
      ? { x: startX, y: startY }
      : nearestWalkable(startX, startY, dynamicObstacles);
    const goalPt = nearestWalkable(goalX, goalY, dynamicObstacles);
    if (!goalPt) return [];

    if (Math.hypot(goalPt.x - startPt.x, goalPt.y - startPt.y) < 3) {
      return [];
    }
    if (hasLineOfSight(startPt.x, startPt.y, goalPt.x, goalPt.y, dynamicObstacles)) {
      return [goalPt];
    }

    const startGx = toGridX(startPt.x);
    const startGy = toGridY(startPt.y);
    const goalGx = toGridX(goalPt.x);
    const goalGy = toGridY(goalPt.y);
    const startIdx = idxOf(startGx, startGy);
    const goalIdx = idxOf(goalGx, goalGy);

    gScore.fill(Infinity);
    closed.fill(0);
    cameFrom.fill(-1);

    const heap = [];
    const heuristic = (gx, gy) => {
      const dx = Math.abs(gx - goalGx);
      const dy = Math.abs(gy - goalGy);
      return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    const pushNode = (f, idx, g) => {
      let i = heap.length;
      heap.push([f, idx, g]);
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (heap[parent][0] <= heap[i][0]) break;
        const tmp = heap[parent];
        heap[parent] = heap[i];
        heap[i] = tmp;
        i = parent;
      }
    };
    const popNode = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        const n = heap.length;
        while (true) {
          let smallest = i;
          const l = 2 * i + 1;
          const r = l + 1;
          if (l < n && heap[l][0] < heap[smallest][0]) smallest = l;
          if (r < n && heap[r][0] < heap[smallest][0]) smallest = r;
          if (smallest === i) break;
          const tmp = heap[i];
          heap[i] = heap[smallest];
          heap[smallest] = tmp;
          i = smallest;
        }
      }
      return top;
    };

    gScore[startIdx] = 0;
    pushNode(heuristic(startGx, startGy), startIdx, 0);

    let found = false;
    while (heap.length > 0) {
      const [, curIdx, curG] = popNode();
      if (curIdx === goalIdx) {
        found = true;
        break;
      }
      if (closed[curIdx] || curG > gScore[curIdx]) continue;
      closed[curIdx] = 1;
      const cx = curIdx % GRID_W;
      const cy = Math.floor(curIdx / GRID_W);

      for (let d = 0; d < 8; d++) {
        const [ox, oy, cost] = DIRS[d];
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
        const nIdx = idxOf(nx, ny);
        if (closed[nIdx]) continue;
        if (nIdx !== goalIdx && !cellWalkable(nx, ny, dynamicObstacles)) continue;
        if (ox !== 0 && oy !== 0) {
          if (!cellWalkable(cx + ox, cy, dynamicObstacles) || !cellWalkable(cx, cy + oy, dynamicObstacles)) {
            continue;
          }
        }
        const nextG = curG + cost;
        if (nextG < gScore[nIdx]) {
          gScore[nIdx] = nextG;
          cameFrom[nIdx] = curIdx;
          pushNode(nextG + heuristic(nx, ny), nIdx, nextG);
        }
      }
    }

    if (!found) {
      return [];
    }

    const raw = [];
    for (let cur = goalIdx; cur !== -1 && cur !== startIdx; cur = cameFrom[cur]) {
      raw.push({ x: (cur % GRID_W) * GRID_STRIDE, y: Math.floor(cur / GRID_W) * GRID_STRIDE });
    }
    raw.reverse();
    if (raw.length > 0) {
      raw[raw.length - 1] = goalPt;
    }

    // String-pull smoothing so path avoids grid staircases
    const smoothed = [];
    let anchorX = startPt.x;
    let anchorY = startPt.y;
    let i = 0;
    while (i < raw.length) {
      let furthest = i;
      for (let j = raw.length - 1; j > i; j--) {
        if (hasLineOfSight(anchorX, anchorY, raw[j].x, raw[j].y, dynamicObstacles)) {
          furthest = j;
          break;
        }
      }
      smoothed.push(raw[furthest]);
      anchorX = raw[furthest].x;
      anchorY = raw[furthest].y;
      i = furthest + 1;
    }
    return smoothed;
  }

  function stepKeyboard(x, y, dirX, dirY, speed, dt, dynamicObstacles = []) {
    const inputLen = Math.hypot(dirX, dirY);
    if (inputLen < 1e-5 || dt <= 0) {
      return { x, y, dx: 0, dy: 0, moving: false };
    }
    const nx = dirX / inputLen;
    const ny = dirY / inputLen;
    let remaining = speed * dt;
    let curX = x;
    let curY = y;

    // Escape gently if hero ever starts slightly inside a dynamic obstacle
    if (!isWalkable(curX, curY, dynamicObstacles)) {
      const safe = nearestWalkable(curX, curY, dynamicObstacles, 80);
      curX = safe.x;
      curY = safe.y;
    }

    const isDiagonal = Math.abs(dirX) > 1e-4 && Math.abs(dirY) > 1e-4;

    while (remaining > 1e-4) {
      const stepLen = Math.min(2.5, remaining);
      let movedSubstep = false;

      // 1. Try direct requested vector
      const directX = curX + nx * stepLen;
      const directY = curY + ny * stepLen;
      if (isWalkable(directX, directY, dynamicObstacles)) {
        curX = directX;
        curY = directY;
        movedSubstep = true;
      } else {
        // 2. For diagonal movement, try clean axis-aligned boundary slide
        if (isDiagonal) {
          const sx = curX + Math.sign(dirX) * stepLen * 0.85;
          const sy = curY + Math.sign(dirY) * stepLen * 0.85;
          if (isWalkable(sx, curY, dynamicObstacles)) {
            curX = sx;
            movedSubstep = true;
          } else if (isWalkable(curX, sy, dynamicObstacles)) {
            curY = sy;
            movedSubstep = true;
          }
        }
        // 3. If blocked by a curved NPC obstacle (not a flat static wall), steer gently around it
        if (!movedSubstep && isStaticWalkable(directX, directY) && blockedByDynamic(directX, directY, dynamicObstacles)) {
          for (let i = 1; i < STEER_ANGLES.length; i++) {
            const [c, s] = STEER_ANGLES[i];
            const rx = nx * c - ny * s;
            const ry = nx * s + ny * c;
            const candX = curX + rx * stepLen * Math.max(0.45, c);
            const candY = curY + ry * stepLen * Math.max(0.45, c);
            if (isWalkable(candX, candY, dynamicObstacles)) {
              curX = candX;
              curY = candY;
              movedSubstep = true;
              break;
            }
          }
        }
        // 4. Close any tiny remaining gap right up to the flat boundary without overshooting
        if (!movedSubstep && stepLen > 0.35) {
          const halfX = curX + nx * 0.3;
          const halfY = curY + ny * 0.3;
          if (isWalkable(halfX, halfY, dynamicObstacles)) {
            curX = halfX;
            curY = halfY;
            movedSubstep = true;
          }
        }
      }
      if (!movedSubstep) break;
      remaining -= stepLen;
    }

    const dx = curX - x;
    const dy = curY - y;
    const moved = Math.hypot(dx, dy);
    // Strict zero wall-treading: stop leg cycle if actual displacement is negligible.
    const moving = moved > 0.08;
    return { x: curX, y: curY, dx, dy, moving };
  }

  function stepPath(x, y, waypoints, speed, dt, dynamicObstacles = []) {
    if (!waypoints || waypoints.length === 0 || dt <= 0) {
      return { x, y, dx: 0, dy: 0, moving: false, arrived: true };
    }
    let remaining = speed * dt;
    let curX = x;
    let curY = y;

    while (remaining > 1e-4 && waypoints.length > 0) {
      const target = waypoints[0];
      const dx = target.x - curX;
      const dy = target.y - curY;
      const dist = Math.hypot(dx, dy);
      if (dist <= 1e-4) {
        waypoints.shift();
        continue;
      }
      const advance = Math.min(remaining, dist);
      const nextX = curX + (dx / dist) * advance;
      const nextY = curY + (dy / dist) * advance;
      if (isWalkable(nextX, nextY, dynamicObstacles)) {
        curX = nextX;
        curY = nextY;
        if (advance >= dist - 1e-4) {
          waypoints.shift();
        }
        remaining -= advance;
      } else {
        // Attempt boundary slide toward waypoint, otherwise abort cleanly
        const slide = stepKeyboard(curX, curY, dx, dy, speed, remaining / speed, dynamicObstacles);
        if (slide.moving) {
          curX = slide.x;
          curY = slide.y;
          remaining = 0;
        } else {
          waypoints.length = 0;
          break;
        }
      }
    }

    const totalDx = curX - x;
    const totalDy = curY - y;
    const moving = Math.hypot(totalDx, totalDy) > 0.08;
    return { x: curX, y: curY, dx: totalDx, dy: totalDy, moving, arrived: waypoints.length === 0 };
  }

  return {
    isWalkable,
    nearestWalkable,
    hasLineOfSight,
    findPath,
    stepKeyboard,
    stepPath,
  };
}
