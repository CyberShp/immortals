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
  const stride = 5,
    left = -230,
    top = -600,
    w = 460,
    h = 370,
    size = w * h;
  const cells = new Uint8Array(size),
    cost = new Float32Array(size),
    closed = new Uint8Array(size),
    from = new Int32Array(size);
  const id = (x, y) =>
    Math.round((x - left) / stride) + w * Math.round((y - top) / stride);
  const xy = (i) => [left + (i % w) * stride, top + Math.floor(i / w) * stride];
  for (const [kind, poly] of areas) {
    const xx = poly.filter((_, i) => !(i % 2)),
      yy = poly.filter((_, i) => i % 2);
    const lowX = Math.floor(Math.min(...xx) / stride) * stride,
      lowY = Math.floor(Math.min(...yy) / stride) * stride;
    const highX = Math.max(...xx),
      highY = Math.max(...yy);
    for (let y = lowY; y <= highY; y += stride)
      for (let x = lowX; x <= highX; x += stride)
        if (inPoly(x, y, poly)) cells[id(x, y)] = kind;
  }
  const at = (x, y) =>
    x < left || x >= left + w * stride || y < top || y >= top + h * stride
      ? 0
      : cells[id(x, y)] || 0;
  function line(x, y, u, v) {
    const n = Math.ceil(Math.hypot(u - x, v - y) / 1.75);
    for (let s = 1; s <= n; s++)
      if (!at(mix(x, u, s / n), mix(y, v, s / n))) return false;
    return true;
  }
  function nearest(x, y, r = 119) {
    const origin = xy(id(x, y));
    if (at(x, y)) return origin;
    let best = r * r,
      pt = null;
    const extent = Math.ceil(r / stride) * stride;
    for (let a = -extent; a <= extent; a += stride)
      for (let b = -extent; b <= extent; b += stride) {
        const u = origin[0] + a,
          v = origin[1] + b;
        const d = (u - x) ** 2 + (v - y) ** 2;
        if (d <= best && at(u, v)) {
          pt = [u, v];
          best = d;
        }
      }
    return pt;
  }
  function route(x, y, u, v) {
    const start = id(x, y),
      goal = id(u, v);
    if (!cells[start] || !cells[goal]) return null;
    if (line(x, y, u, v)) return [[u, v]];
    const q = [];
    cost.fill(Infinity);
    closed.fill(0);
    from.fill(-1);
    // Match the octile heuristic and single-precision movement costs of AStarGrid2D.
    // On equal estimates expand the node already farther along the path.
    const score = (i) => {
      const dx = Math.abs((i % w) - (goal % w)),
        dy = Math.abs(Math.floor(i / w) - Math.floor(goal / w));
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
    offer(start);
    const delta = [1, -1, w, -w, 1 + w, 1 - w, -1 + w, -1 - w];
    while (q.length) {
      const [, i, d] = take();
      if (i === goal) break;
      if (closed[i] || d > cost[i]) continue;
      closed[i] = 1;
      for (let n = 0; n < 8; n++) {
        const j = i + delta[n];
        if (closed[j] || !cells[j]) continue;
        if (
          n >= 4 &&
          (!cells[i + (n < 6 ? 1 : -1)] || !cells[i + (n % 2 ? -w : w)])
        )
          continue;
        const value = Math.fround(d + (n < 4 ? 1 : Math.fround(Math.SQRT2)));
        if (value >= cost[j]) continue;
        cost[j] = value;
        from[j] = i;
        offer(j);
      }
    }
    if (from[goal] < 0) return null;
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
