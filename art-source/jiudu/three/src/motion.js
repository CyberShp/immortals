import { clamp, smooth } from './ground.js';

const f = Math.fround;
const directionTests = [0, 0.42, -0.42, 0.8, -0.8, 1.2, -1.2].map((a) => [
  Math.cos(a),
  Math.sin(a),
]);
function steer(g, x, y, amount) {
  const p = g.pos;
  let ax = x,
    ay = y;
  if (g.place === 'village') {
    if (x && !y) {
      if (p.x > 335 && p.x < 860 && p.y > 525 && p.y < 655)
        ay = clamp((g.deck_y(p.x + 19 * x) + 3 - p.y) / 14, -0.88, 0.88);
      else if (p.x > 1480 && p.y > 563 && p.y < 655)
        ay = clamp((600 - p.y) / 26, -0.53, 0.53);
    } else if (!x) {
      if (y < 0 && p.x > 1199 && p.x < 1343 && p.y > 385 && p.y < 507)
        ax = clamp((1275 - p.x) / 26, -0.77, 0.77);
      else if (y > 0 && p.x >= 1197 && p.x < 1349 && p.y > 322 && p.y < 454)
        ax = clamp((1275 - p.x) / 23, -0.95, 0.95);
    }
  }
  const stride = amount / Math.hypot(ax, 1.1 * ay);
  for (const [c, s] of directionTests) {
    const dest = {
      x: f(p.x + (ax * c - ay * s) * stride * c),
      y: f(p.y + (ax * s + ay * c) * stride * c),
    };
    if (g.nav().at(dest)) {
      g.pos = dest;
      return true;
    }
  }
  return false;
}
function bridgeWalk(g, x, shift, dt) {
  const before = g.bridge_t,
    step = (shift ? 0.268 : 0.173) * dt;
  if (x) {
    g.bridge_goal = -1;
    g.arrival = null;
    g.bridge_t = clamp(before + x * step, 0, 1);
  } else if (g.bridge_goal >= 0)
    g.bridge_t += clamp(g.bridge_goal - before, -step, step);
  const dx = g.bridge_t - before;
  g.walking = Math.abs(dx) > 1e-6;
  if (g.walking) {
    g.bridge_face = Math.sign(dx);
    const last = g.bridge_phase;
    g.bridge_phase += (Math.abs(dx) * 1188) / 156;
    if (Math.floor(last * 2) !== Math.floor(g.bridge_phase * 2))
      g.sound.trigger('wood');
  }
  if (g.bridge_goal >= 0 && Math.abs(g.bridge_t - g.bridge_goal) < 1e-5)
    g.finish_walk();
  else if (x < 0 && g.bridge_t === 0) g.return_home();
  else if (x > 0 && g.bridge_t === 1 && before < 1)
    g.notice('山路到此，向左可回村');
}
function walk(g, dt) {
  const key = (a, b) => Number(g.keys.has(a) || g.keys.has(b));
  const x = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
  const y = key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp');
  const shift = key('ShiftLeft', 'ShiftRight');
  if (g.place === 'bridge') return bridgeWalk(g, x, shift, dt);
  const p = g.pos,
    t = g.nav().at(p),
    stairs = t === 2 || t === 5;
  const manual = x || y,
    tracking = g.waypoints.length > 0;
  let distance =
    (stairs ? 90 : g.place === 'room' ? 268 : shift ? 361 : 224) * dt;
  if (manual) {
    g.stop();
    while (distance > 0) {
      if (!steer(g, x, y, Math.min(2, distance))) break;
      distance -= 2;
    }
  } else {
    while (distance > 0 && g.waypoints.length) {
      const q = g.waypoints[0],
        dx = q.x - g.pos.x,
        dy = q.y - g.pos.y;
      const dist = Math.hypot(dx, dy * 1.1);
      if (dist <= distance) g.pos = g.waypoints.shift();
      else
        g.pos = {
          x: f(g.pos.x + (dx * distance) / dist),
          y: f(g.pos.y + (dy * distance) / dist),
        };
      distance -= dist;
    }
  }
  const dx = g.pos.x - p.x,
    dy = g.pos.y - p.y,
    len = Math.hypot(dx, dy);
  g.walking = len > 0.025;
  if (g.walking) {
    g.face = { x: dx / len, y: dy / len };
    const prev = g.phase;
    g.phase += stairs
      ? Math.hypot(dx / 110, dy / (t === 2 ? 38 : 41))
      : Math.hypot(dx, dy * 1.31) / (g.place === 'room' ? 139 : 118);
    if (Math.floor(prev * 2) !== Math.floor(g.phase * 2))
      g.sound.trigger(g.place === 'room' ? 'wood' : 'stone');
    g.phase %= 1;
  }
  if (!manual) {
    if (tracking && !g.waypoints.length) g.finish_walk();
    return;
  }
  const { x: fx, y: fy } = g.pos;
  if (g.place === 'room') {
    if (y < 0 && fy < 309) g.leave(false);
    else if (y > 0 && fy > 890) g.leave(true);
  } else if (y < 0 && fy < 277 && fy > 239 && fx > 1101 && fx < 1178)
    g.enter(true);
  else if (y > 0 && Math.abs(fx - g.sites.rear.x) < 50 && fy > -89 && fy < -62)
    g.enter(false);
  else if (y > 0 && fy > 1120) g.to_bridge();
}
export function locomotion(g, dt) {
  walk(g, dt);
  if (g.place !== 'village') return;
  const p = g.porter_pos;
  g.porter_walking = g.rest <= 0 && !g.meeting_porter;
  g.rest -= dt;
  if (g.porter_walking) {
    p.x = f(p.x + g.porter_face * dt * 92);
    g.porter_phase = (g.porter_phase + (dt * 92) / 128) % 1;
    if (p.x <= 228 || p.x >= 1133) {
      g.porter_face *= -1;
      g.rest = 1.8;
    }
  }
  p.y =
    g.deck_y(p.x) +
    11 -
    19 * smooth((203 - Math.hypot(g.pos.x - p.x, g.pos.y - p.y)) / 135);
}
