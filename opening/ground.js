// Based on the original jiudu demo/src/path.js projected mesh.
'use strict';
// The navigation mesh is authored in projected foot coordinates. Only the door
// connects the raised room with the ring of paths below the building.
function inPoly(x, y, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const a = poly[i],
      b = poly[i + 1],
      c = poly[j],
      d = poly[j + 1];
    if (b > y != d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  mix = (a, b, t) => a + (b - a) * t;
export function smooth(v) {
  v = clamp(v, 0, 1);
  return v * v * (3 - 2 * v);
}
function mesh(areas) {
  const stride = 5;
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [, poly] of areas) {
    for (let i = 0; i < poly.length; i += 2) {
      const px = poly[i],
        py = poly[i + 1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  if (!Number.isFinite(minX)) {
    return {
      at: () => 0,
      route: () => null,
      nearest: () => null,
      line: () => false,
    };
  }
  // Keep a 1-cell border of empty tiles so A* neighbor indices never cross rows or bounds.
  const left = Math.floor(minX / stride) * stride - stride,
    top = Math.floor(minY / stride) * stride - stride,
    w = Math.floor(maxX / stride) - Math.floor(minX / stride) + 3,
    h = Math.floor(maxY / stride) - Math.floor(minY / stride) + 3,
    size = w * h;
  const cells = new Uint8Array(size),
    cost = new Float32Array(size),
    state = new Uint32Array(size),
    from = new Int32Array(size);
  let stamp = 0;
  const id = (x, y) =>
    Math.round((x - left) / stride) + w * Math.round((y - top) / stride);
  const xy = (i) => [left + (i % w) * stride, top + Math.floor(i / w) * stride];
  for (const [kind, poly] of areas) {
    let pMinX = Infinity,
      pMaxX = -Infinity,
      pMinY = Infinity,
      pMaxY = -Infinity;
    for (let i = 0; i < poly.length; i += 2) {
      const px = poly[i],
        py = poly[i + 1];
      if (px < pMinX) pMinX = px;
      if (px > pMaxX) pMaxX = px;
      if (py < pMinY) pMinY = py;
      if (py > pMaxY) pMaxY = py;
    }
    const lowX = Math.floor(pMinX / stride) * stride,
      lowY = Math.floor(pMinY / stride) * stride;
    for (let y = lowY; y <= pMaxY; y += stride)
      for (let x = lowX; x <= pMaxX; x += stride)
        if (inPoly(x, y, poly)) cells[id(x, y)] = kind;
  }
  const at = (x, y) => {
    const gx = Math.round((x - left) / stride),
      gy = Math.round((y - top) / stride);
    if (gx < 0 || gx >= w || gy < 0 || gy >= h) return 0;
    return cells[gx + w * gy] || 0;
  };
  function line(x, y, u, v) {
    const n = Math.ceil(Math.hypot(u - x, v - y) / 1.75);
    for (let s = 1; s <= n; s++)
      if (!at(mix(x, u, s / n), mix(y, v, s / n))) return false;
    return true;
  }
  function nearest(x, y, r = 119) {
    const ox = left + Math.round((x - left) / stride) * stride,
      oy = top + Math.round((y - top) / stride) * stride;
    if (at(x, y)) return [ox, oy];
    let best = r * r,
      pt = null;
    const extent = Math.ceil(r / stride) * stride;
    for (let a = -extent; a <= extent; a += stride)
      for (let b = -extent; b <= extent; b += stride) {
        const u = ox + a,
          v = oy + b;
        const d = (u - x) ** 2 + (v - y) ** 2;
        if (d <= best && at(u, v)) {
          pt = [u, v];
          best = d;
        }
      }
    return pt;
  }
  function route(x, y, u, v) {
    const sx = Math.round((x - left) / stride),
      sy = Math.round((y - top) / stride),
      tx = Math.round((u - left) / stride),
      ty = Math.round((v - top) / stride);
    if (
      sx < 0 ||
      sx >= w ||
      sy < 0 ||
      sy >= h ||
      tx < 0 ||
      tx >= w ||
      ty < 0 ||
      ty >= h
    )
      return null;
    const start = sx + w * sy,
      goal = tx + w * ty;
    if (!cells[start] || !cells[goal]) return null;
    if (line(x, y, u, v)) return [[u, v]];
    // Even stamp = discovered/open, odd stamp = closed; avoids clearing full arrays each query.
    stamp += 2;
    if (stamp > 0xfffffffc) {
      state.fill(0);
      stamp = 2;
    }
    const openMark = stamp,
      closedMark = stamp + 1;
    const q = [];
    // Match the octile heuristic and single-precision movement costs of AStarGrid2D.
    // On equal estimates expand the node already farther along the path.
    const score = (i) => {
      const dx = Math.abs((i % w) - tx),
        dy = Math.abs(Math.floor(i / w) - ty);
      return Math.fround(
        cost[i] + Math.fround(dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy)),
      );
    };
    const nearer = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[2] > b[2]);
    function offer(i) {
      const node = [score(i), i, cost[i]];
      let k = q.length;
      while (k > 0) {
        const parent = (k - 1) >> 1;
        if (!nearer(node, q[parent])) break;
        q[k] = q[parent];
        k = parent;
      }
      q[k] = node;
    }
    function take() {
      const head = q[0],
        last = q.pop();
      if (q.length) {
        let k = 0;
        while (2 * k + 1 < q.length) {
          let child = 2 * k + 1;
          if (child + 1 < q.length && nearer(q[child + 1], q[child])) ++child;
          if (!nearer(q[child], last)) break;
          q[k] = q[child];
          k = child;
        }
        q[k] = last;
      }
      return head;
    }
    cost[start] = 0;
    state[start] = openMark;
    from[start] = -1;
    offer(start);
    const delta = [1, -1, w, -w, 1 + w, 1 - w, -1 + w, -1 - w];
    const diagCost = Math.fround(Math.SQRT2);
    while (q.length) {
      const [, i, d] = take();
      if (i === goal) break;
      if (state[i] === closedMark || d > cost[i]) continue;
      state[i] = closedMark;
      for (let n = 0; n < 8; n++) {
        const j = i + delta[n];
        const mark = state[j];
        if (mark === closedMark || !cells[j]) continue;
        if (
          n >= 4 &&
          (!cells[i + (n < 6 ? 1 : -1)] || !cells[i + (n % 2 ? -w : w)])
        )
          continue;
        const value = Math.fround(d + (n < 4 ? 1 : diagCost));
        if (mark === openMark && value >= cost[j]) continue;
        cost[j] = value;
        state[j] = openMark;
        from[j] = i;
        offer(j);
      }
    }
    if (state[goal] < openMark) return null;
    const path = [];
    for (let i = goal; i !== start; i = from[i]) path.push(xy(i));
    const result = [];
    let a = x,
      b = y;
    for (let k = path.length - 1; k >= 0;) {
      let j = 0;
      while (j < k && !line(a, b, ...path[j])) j++;
      [a, b] = path[j];
      result.push(path[j]);
      k = j - 1;
    }
    return result;
  }
  return { at, route, nearest, line };
}

export class Ground {
  constructor(zones) {
    this.grid = mesh(zones);
  }
  at(p) {
    return this.grid.at(p.x, p.y);
  }
  route(p, goal) {
    const b = this.grid.nearest(goal.x, goal.y);
    if (!b) return [];
    return (this.grid.route(p.x, p.y, ...b) || []).map(([x, y]) => ({ x, y }));
  }
}
