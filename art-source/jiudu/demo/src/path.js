/* exported smooth, mesh */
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
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  mix = (a, b, t) => a + (b - a) * t;
function smooth(v) {
  v = clamp(v, 0, 1);
  return v * v * (3 - 2 * v);
}
function mesh(areas) {
  const stride = 5,
    left = -600,
    top = -1000,
    w = 670,
    h = 520,
    size = w * h;
  const cells = new Uint8Array(size),
    cost = new Float32Array(size),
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
  const at = (x, y) => cells[id(x, y)] || 0;
  function line(x, y, u, v) {
    const n = Math.ceil(Math.hypot(u - x, v - y) / 2);
    for (let s = 1; s <= n; s++)
      if (!at(mix(x, u, s / n), mix(y, v, s / n))) return false;
    return true;
  }
  function nearest(x, y, r = 185) {
    const center = id(x, y);
    if (cells[center]) return xy(center);
    let best = r * r,
      pt = null;
    for (let a = -r; a <= r; a += stride)
      for (let b = -r; b <= r; b += stride) {
        const d = a * a + b * b;
        if (d <= best && at(x + a, y + b)) {
          best = d;
          pt = xy(id(x + a, y + b));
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
    from.fill(-1);
    const score = (i) =>
      cost[i] +
      Math.hypot(
        (i % w) - (goal % w),
        Math.floor(i / w) - Math.floor(goal / w),
      );
    function offer(i) {
      const node = [score(i), i, cost[i]];
      let k = q.length;
      while (k > 0) {
        const parent = (k - 1) >> 1;
        if (q[parent][0] <= node[0]) break;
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
          if (child + 1 < q.length && q[child + 1][0] < q[child][0]) ++child;
          if (q[child][0] >= last[0]) break;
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
      if (d > cost[i]) continue;
      for (let n = 0; n < 8; n++) {
        const j = i + delta[n];
        if (!cells[j]) continue;
        if (
          n >= 4 &&
          (!cells[i + (n < 6 ? 1 : -1)] || !cells[i + (n % 2 ? -w : w)])
        )
          continue;
        const value = Math.fround(d + (n < 4 ? 1 : Math.SQRT2));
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
