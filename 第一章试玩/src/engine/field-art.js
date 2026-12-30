import frames from './street-props.json';
import { loadImage } from './assets.js';
import { drawProjectile } from './vfx.js';
import { homeSite, PACKETS } from '../core/gust.js';

export const FUSES = [
  [253, 137],
  [346, 136],
  [443, 137],
];
export const BELLS = [
  [583, 512],
  [625, 521],
  [667, 512],
];
export const SWAY = (t) => Math.sin(t * 2.5);
// A tipped rack pivots on the downhill foot, never through the counter.
const rackAngle = (t) => SWAY(t) * 0.16;
const rackBase = (angle) => 238 - Math.abs(34 * Math.sin(angle));
export const RACK = (t) => {
  const angle = rackAngle(t);
  return [1093 + Math.round(Math.sin(angle) * 49), Math.round(rackBase(angle) - 49 * Math.cos(angle))];
};
export const fields = {
  noodle: { x: 435, y: 308, stand: [471, 386], badge: [349, 74], hit: [382, 168, 464, 269] },
  herb: { x: 1093, y: 303, stand: [1034, 392], badge: [1093, 116], hit: [1038, 142, 1146, 245] },
  gate: { x: 625, y: 465, stand: [626, 365], badge: [625, 423], hit: [558, 462, 694, 572] },
};
const [woodX, woodY] = homeSite('sword').target;
const [deskX, deskY] = homeSite('letter').target;
export function createFieldArt(stage) {
  const layer = document.createElement('canvas');
  layer.width = 1280;
  layer.height = 720;
  layer.className = 'gust-layer';
  const foreground = layer.getContext('2d');
  let c = foreground;
  c.imageSmoothingEnabled = false;
  stage.stageBox.append(layer);
  const images = {};
  for (const f of new Set(Object.values(frames).map((i) => i.file)))
    loadImage('assets/street/' + f).then((img) => (images[f] = img));
  const TAU = Math.PI * 2;
  function prop(id, x, y, w, rot = 0, alpha = 1) {
    const f = frames[id],
      img = images[f.file];
    if (!img) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(Math.round(x), Math.round(y));
    c.rotate(rot);
    const h = Math.round((w * f.h) / f.w);
    c.drawImage(img, f.x, f.y, f.w, f.h, -Math.round(w / 2), -h, w, h);
    c.restore();
  }
  function shadow(x, y, w) {
    c.save();
    c.translate(x, y);
    c.scale(1, 0.27);
    const paint = c.createRadialGradient(0, 0, 0, 0, 0, w);
    paint.addColorStop(0, '#2e1516a8');
    paint.addColorStop(0.67, '#3d221c66');
    paint.addColorStop(1, '#31141a00');
    c.fillStyle = paint;
    c.fillRect(-w, -w, w * 2, w * 2);
    c.restore();
  }
  function light(x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function line(x, y, xx, yy, color, w = 2) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(xx, yy);
    c.stroke();
  }
  function ring(x, y, r, t, active = true) {
    c.save();
    c.translate(x, y);
    c.rotate(t * 0.65);
    const hue = active ? '#fff2ab' : '#b69875';
    c.shadowColor = '#34171c';
    c.shadowBlur = 4;
    for (let j = 0; j < 4; j++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.arc(0, 0, r, -0.56, 0.56);
      c.lineWidth = 4;
      c.strokeStyle = '#482c25';
      c.stroke();
      c.strokeStyle = hue;
      c.lineWidth = 2;
      c.stroke();
      if (active) line(r + 3, 0, r + 9, 0, hue, 3);
    }
    c.restore();
  }
  function fire(x, y, t, n) {
    const phase = t * 4.7 + n * 2.2;
    light(x, y - 8, 48, 'rgba(241,76,6,.85)');
    for (let branch = 0; branch < 3; branch++) {
      const a = phase + branch * 1.9;
      const height = Math.round((branch === 1 ? 17 : 11) + 3 * Math.sin(a));
      for (let j = 0; j < height; j++) {
        const f = j / height;
        const col = x + Math.round((branch - 1) * 7 - 12 * f * f + 3 * Math.sin(a - f * 6));
        const r = Math.round((1 - f) * 4 + Math.sin(Math.PI * f) * 3);
        const row = y + 7 - 2 * j;
        c.fillStyle = f > 0.85 ? '#ffbc43' : '#ff4e0a';
        c.fillRect(col - r - 2, row, 2 * r + 4, 2);
        c.fillStyle = '#ffa51c';
        c.fillRect(col - r, row, 2 * r + 1, 2);
        if (f < 0.68) {
          c.fillStyle = f < 0.32 ? '#fffcd2' : '#ffe977';
          c.fillRect(col - (r >> 1), row, r + 1, 2);
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const f = (t * 0.95 + i * 0.131) % 1;
      c.fillStyle = i % 2 ? '#ffd481' : '#fff7ba';
      c.fillRect(Math.round(x + 8 * Math.cos(3 * i) - 33 * f), Math.round(y - 12 - 38 * f), 2, 3);
    }
  }
  function bell(x, y, t, i, hit, lit) {
    c.save();
    c.translate(x, y);
    if (lit) light(0, 0, 41, '#ffb82eeb');
    c.rotate(Math.sin(t * 4 + i) * (lit ? 0.18 : 0.065));
    const palette = hit
      ? ['#123034', '#1c5351', '#4b9a7d', '#8beac4', '#e2ffdc']
      : ['#3b1c18', '#79351b', '#bc6321', '#efaa43', '#fff1a0'];
    function strip(y, r, yBand = 0) {
      for (let j = -r; j <= r; j++) {
        const u = j / r;
        const tone = Math.min(
          4,
          Math.max(
            1,
            (u < -0.82
              ? 1
              : u < -0.5
                ? 3
                : u < -0.3
                  ? 4
                  : u < 0.22
                    ? 3
                    : u < 0.52
                      ? 2
                      : u < 0.76
                        ? 1
                        : 2) + yBand,
          ),
        );
        c.fillStyle = palette[Math.abs(j) === r ? 0 : tone];
        c.fillRect(j, y, 1, 1);
      }
    }
    line(0, -19, 0, -11, '#381713', 4);
    line(-1, -19, -1, -11, '#f1bd6d', 1);
    for (let h = -14; h <= 12; h++) {
      const r =
        h < -10 ? 4 : h < -8 ? 7 : h < -6 ? 9 : h < 1 ? 10 : h < 4 ? 11 : h < 6 ? 12 : h <= 9 ? 15 : 12;
      if (h === 12 || h === -9 || h === 5 || h === -5) {
        line(-r, h, r, h, palette[0], 1.8);
        continue;
      }
      strip(h, r, [-8, -4, 6, 7].includes(h) ? 1 : h > 8 ? -1 : 0);
    }
    for (const d of [-6, 1, 7]) {
      c.fillStyle = palette[1];
      c.fillRect(d - 1, -1, 3, 4);
      c.fillRect(d - 2, 0, 5, 2);
      c.fillStyle = palette[4];
      c.fillRect(d - 1, -1, 2, 2);
    }
    line(0, 12, 0, 26, palette[0], 3);
    c.fillStyle = palette[2];
    c.fillRect(-3, 13, 6, 4);
    c.fillStyle = palette[4];
    c.fillRect(-2, 13, 2, 2);
    c.save();
    c.translate(0, 20);
    c.rotate(0.3 * Math.sin(t * 5 + i) + 0.28);
    c.fillStyle = hit ? '#184338' : '#6a1323';
    c.fillRect(-4, 0, 8, 13);
    c.fillStyle = hit ? '#81dcaf' : '#df4932';
    c.fillRect(-3, 0, 3, 14);
    c.fillRect(1, 3, 1, 9);
    c.fillStyle = '#ffc76d';
    c.fillRect(-4, 0, 8, 2);
    c.restore();
    c.restore();
  }
  function renderHome(st, t, gesture) {
    const past = st.story.pastEvent,
      done = st.story.pastUsed;
    if (!st.story.lesson.chosenArtId) light(965, 312, 33, '#ffe08955');
    if (!past) return;
    if (past === 'sword') {
      for (let i = 0; i < (done ? 4 : 3); i++) {
        const y = woodY - 6 + i * 5;
        line(woodX - 10, y + 5, woodX + 10, y - 4, '#311915', 3);
        line(woodX - 10, y + 6, woodX + 10, y - 3, '#ffdb93', 1);
      }
      if (!done) light(woodX, woodY, 27, '#ffc87266');
      return;
    }
    if (past === 'letter') {
      prop(done ? 'letter' : 'open-ledger', deskX, deskY, done ? 34 : 43, 0.035);
      if (done) {
        c.fillStyle = '#a72b19';
        c.fillRect(deskX - 1, deskY - 12, 6, 5);
      }
    } else if (gesture?.act !== 'bowl' || t - gesture.start >= 1) {
      prop('wheat-bowl', deskX, deskY, 26);
      c.fillStyle = done ? '#e9dcc5' : '#64362a';
      c.beginPath();
      c.ellipse(deskX, deskY - 13, 9, 3, 0, 0, TAU);
      c.fill();
    }
    if (!done) light(deskX, deskY - 8, 32, '#ffe3a641');
  }
  function renderStreet(st, t, action, cart, focus) {
    const g = st.story.gust;
    if (!g) return;
    const burning = g.noodle === 'open' || g.noodle === 'burnt';
    if (burning) {
      for (let i = 0; i < 3; i++) {
        const [x, y] = FUSES[i];
        if (g.fire & (1 << i)) continue;
        fire(x, y, t, i);
        if (action === 'fire') ring(x, y, focus === i ? 27 : 20, t, focus === i);
      }
    }
    const cx = cart.x,
      cy = cart.y;
    shadow(cx - 4, cy, 46);
    c.save();
    c.translate(cx, 0);
    c.scale(-1, 1);
    prop('handcart', 0, cy, 93);
    c.restore();
    prop('barrel', cx - 7, cy - 26, 34);
    if (g.noodle === 'saved') {
      for (let i = 0; i < 7; i++) {
        const k = (t * 0.54 + i / 7) % 1;
        c.globalAlpha = (1 - k) * 0.6;
        light(309 + Math.sin(k * 6) * 6, 220 - k * 38, 10, '#fffde8');
      }
      c.globalAlpha = 1;
    }
    if (g.noodle === 'burnt') {
      light(449, 152, 30, '#271519d9');
      light(437, 157, 22, '#160f07bc');
    }

    if (g.herb === 'spilled' || g.herb === 'token') {
      shadow(1093, 326, 44);
      prop('herb-tray', 1093, 326, 66, 0.12);
      for (let i = 0; i < 15; i++) {
        const x = 1093 + Math.cos(i * 3) * i * 4,
          y = 321 + Math.sin(i * 2) * i * 2;
        line(x, y, x + 4 + (i % 4), y + 3, '#2a4364', 5);
        line(x, y - 1, x + 5, y, '#ffefcd', 3);
      }
      if (g.herb === 'spilled')
        PACKETS.forEach(([x, y], i) => {
          if (g.bags & (1 << i)) return;
          shadow(x, y, 26);
          prop('medicine-parcel', x, y, 37);
          if (action === 'gather') ring(x, y - 10, 26, t);
        });
    } else {
      const sway = g.herb === 'open' ? SWAY(t) : 0;
      const angle = sway * 0.16;
      shadow(1093, 238, 47);
      c.save();
      c.translate(1093, rackBase(angle));
      c.scale(0.73, 0.73);
      c.rotate(angle);
      for (const x of [-46, 46]) {
        for (const [off, col, width] of [
          [0, '#411b15', 10],
          [-1, '#ad6c33', 6],
          [-2, '#fcc771', 2],
        ])
          line(x + off, -76, x + off, 0, col, width);
      }
      for (const foot of [-46, 46]) {
        line(foot - 8, -2, foot + 8, -2, '#3c2113', 6);
        line(foot - 7, -3, foot + 7, -3, '#c49049', 2);
      }
      for (const y of [-66, -32]) {
        line(-57, y, 57, y, '#562a13', 10);
        line(-57, y - 3, 57, y - 3, '#e0a359', 3);
      }
      prop('medicine-parcel', 22, -30, 31);
      prop('herb-tray', -18, -30, 54);
      prop('herb-tray', -10, -65, 66);
      prop('herb-jar', 36, -69, 32);
      c.restore();
      if (action === 'brace') {
        const [x, y] = RACK(t);
        line(1093, 145, 1093, 237, '#fff8ceaa', 1.5);
        const good = Math.abs(sway) < 0.53;
        if (good) light(x, y, 46, '#64fcbdc7');
        ring(x, y, good ? 21 : 32, t, good);
      }
    }
    // The watch lifts the barrier. The bells stay attached to the lintel.
    if (g.gate === 'open') {
      const point = (k) => [558 + (135 * k) / 32, 561 + Math.sin((Math.PI * k) / 32) * 9];
      for (let i = 0; i < 32; i++) {
        line(...point(i), ...point(i + 1), '#462522', 6);
        line(...point(i), ...point(i + 1), i % 2 ? '#edb75f' : '#b47136', 3);
      }
    }
    BELLS.forEach(([x, y], i) => {
      const hit = i < g.bells;
      const active = action === 'bells' && i === g.bells;
      line(x, 480, x, y - 13, '#482517', 4);
      line(x - 1, 480, x - 1, y - 13, '#f1bd6d', 1);
      bell(x, y, t, i, hit, active);
      if (action === 'bells' && !hit) ring(x, y, active ? 24 : 18, t, active);
    });
    if (burning || g.herb === 'open') {
      for (let i = 0; i < (st.settings.reducedMotion ? 0 : 18); i++) {
        const f = (t * 0.2 + i * 0.147) % 1,
          x = 1280 - f * 1280,
          y = 165 + ((i * 79) % 255) + 35 * Math.sin(f * 9 + i);
        c.save();
        c.translate(x, y);
        c.rotate(t * 3 + i);
        c.fillStyle = i % 2 ? '#fbba50' : '#b74826';
        c.fillRect(-4, -2, 9, 5);
        c.fillStyle = '#ffd993';
        c.fillRect(0, 0, 6, 2);
        c.restore();
      }
    }
  }
  function ground(ctx, st, t, { action, cart, focus, gesture, age }) {
    const scene = st.story.scene;
    if (st.screen !== 'play' || !['courtyard', 'south-street'].includes(scene)) return false;
    c = ctx;
    try {
      if (scene === 'courtyard') renderHome(st, t, gesture, age);
      else renderStreet(st, t, action, cart, focus);
    } finally {
      c = foreground;
    }
    return true;
  }
  let painted = false;
  function draw(st, t, { shot, splash, gesture, action, held, alignment }) {
    if (!shot && !splash && !gesture && action !== 'trace') {
      if (painted) c.clearRect(0, 0, 1280, 720);
      painted = false;
      return;
    }
    painted = true;
    c.clearRect(0, 0, 1280, 720);
    if (st.screen !== 'play' || st.combat?.active) return;

    if (action === 'trace') {
      const inRange = Math.abs(alignment) < 0.55;
      const y = woodY + Math.round(alignment * 9);
      const color = inRange ? '#bafffa' : '#fffac0';
      light(woodX, woodY, 22, '#ffad1477');
      line(woodX - 11, woodY + 5, woodX + 11, woodY - 5, '#582513', 5);
      line(woodX - 11, woodY + 5, woodX + 11, woodY - 5, '#ffb433', 3);
      line(woodX + 5, woodY - 6, woodX + 11, woodY - 5, '#fff2af', 2);
      line(woodX + 8, woodY + 1, woodX + 11, woodY - 5, '#fff2af', 2);
      line(woodX - 11, y + 5, woodX + 11, y - 5, color, 2);
      light(woodX - 9, y + 4, 6, color);
      if (held) {
        c.save();
        c.beginPath();
        c.rect(woodX - 12, woodY - 23, 24, 46);
        c.clip();
        line(held.from.x, held.from.y, held.to.x, held.to.y, '#d8ffff', 3);
        c.restore();
      }
    }
    if (gesture && st.story.scene === 'courtyard') {
      const a = t - gesture.start;
      if (gesture.act === 'sword' && a < 0.6) {
        const k = Math.min(1, a * 4);
        c.save();
        c.globalAlpha = 1 - a / 0.6;
        line(woodX - 11, woodY + 5, woodX - 11 + 22 * k, woodY + 5 - 10 * k, '#8ffff6', 8);
        line(woodX - 11, woodY + 5, woodX - 11 + 22 * k, woodY + 5 - 10 * k, '#ffffff', 3);
        for (let i = 0; i < 16; i++) {
          const px = woodX - 11 + (32 + i * 11) * a,
            py = woodY + Math.sin(i * 4) * a * 127 + a * a * 120;
          line(px, py, px + 5, py - 3, i % 2 ? '#f1b35b' : '#c37d33', 3);
        }
        c.restore();
      } else if (gesture.act === 'letter' && a < 0.65) {
        const top = deskY - 6 - Math.abs(a - 0.18) * 190;
        c.fillStyle = '#42171b';
        c.fillRect(deskX - 8, top - 25, 16, 26);
        c.fillStyle = '#d54828';
        c.fillRect(deskX - 6, top - 25, 7, 22);
        c.fillStyle = '#ecb25e';
        c.fillRect(deskX - 11, top - 6, 22, 7);
        light(deskX, deskY - 6, 40, '#ffb53388');
      } else if (gesture.act === 'bowl' && a < 1) {
        const k = Math.min(1, a * 2.7, (1 - a) * 2.7);
        const px = deskX + (st.hero.x - 14 - deskX) * k,
          py = deskY + (st.hero.y - 71 - deskY) * k + 9 * Math.sin(k * Math.PI);
        prop('wheat-bowl', px, py, 26, -k * 0.22);
        if (a > 0.3 && a < 0.7) light(px, py - 12, 27, '#cdffbc75');
      }
    }
    if (shot && t >= shot.release) {
      const age = t - shot.release,
        k = Math.min(1, age / shot.travel);
      drawProjectile(
        c,
        {
          owner: 'player',
          artId: shot.art.id,
          age,
          x: shot.ox + shot.dx * k,
          y: shot.oy + shot.dy * k + 34,
          vx: shot.dx / shot.travel,
          vy: shot.dy / shot.travel,
        },
        t,
        st.settings.reducedMotion,
      );
    }
    if (splash && t >= splash.start && t - splash.start < 0.75) {
      const { x, y, start, wet } = splash,
        k = (t - start) / 0.75;
      c.save();
      c.globalAlpha = 1 - k;
      light(x, y, 64, wet ? '#a6f9ffff' : '#ffffd8d0');
      for (let i = 0; i < 32; i++) {
        const a = (i * TAU) / 32,
          l = 24 + ((i * 37) % 76) * k;
        const tx = x + Math.cos(a) * l,
          ty = y + Math.sin(a) * l + 46 * k * k;
        line(
          tx,
          ty,
          tx + Math.cos(a) * 9,
          ty + Math.sin(a) * 9,
          wet ? '#bbfbff' : '#ffe090',
          2 + (i % 3),
        );
      }
      c.restore();
    }
  }
  return { draw, ground, clear: () => c.clearRect(0, 0, 1280, 720) };
}
