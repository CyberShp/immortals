// Boat, bank and actors have independent motion. All positions are in the 1280 × 720 stage.
import { drawGuest } from './farewell-actors.js';
import { REED, dressReed } from '../hero-atlas.js';
import { peopleOnQuay } from '../core/quests/farewells.js';
import { el } from './helpers.js';
import './launch.css';

const { PI, sin, floor, min, max, round } = Math;
const clip = (x) => max(0, min(1, x));

function sail(ctx, t) {
  function rope(x, y, dx, dy, tone, w = 1) {
    ctx.strokeStyle = tone;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(dx, dy);
    ctx.stroke();
  }
  for (const x of [-315, 313]) {
    rope(-11, -435, x, -54, '#36192a', 2.7);
    rope(-10, -435, x, -54, '#ffe3a1');
  }
  // Sail battens share end points. Wind flexes the cloth between them.
  const gust = sin(t * 3) * 6 + sin(t * 5.4) * 3;
  for (const [dx, w, hue] of [
    [-12, 11, '#361822'],
    [-13, 7, '#924924'],
    [-16, 2, '#f0ab5a'],
  ]) {
    rope(dx, -465, dx, -49, hue, w);
  }
  for (let strip = 0; strip < 2; strip++) {
    for (let i = 0; i < 93; i++) {
      const rise = sin(t * 5 - i * 0.08) * i * 0.09 + sin(t * 7 - i * 0.16) * i * 0.04;
      const h = (strip ? 7 : 13) * (1 - i / 128);
      ctx.fillStyle = strip ? '#9b1d22' : '#da3428';
      ctx.fillRect(-18 - i, -460 + round(rise) + strip * 14, 1, h);
      ctx.fillStyle = '#fbbc53';
      ctx.fillRect(-18 - i, -460 + round(rise) + strip * 14, 1, 1);
    }
  }
  const edge = (k) => {
    const u = k / 9;
    return [-100 - 94 * u + gust * u, -370 + 215 * u, 7 + 115 * sin(u * 2) + gust * u, -434 + 260 * u];
  };
  for (let i = 0; i < 9; i++) {
    const [a, b, d, e] = edge(i),
      [a2, b2, d2, e2] = edge(i + 1);
    const cloth = ctx.createLinearGradient(a, b, d, e);
    for (const [k, c] of [
      [0, '#7c1824'],
      [0.08, '#c13127'],
      [0.28, '#f05734'],
      [0.36, '#fe8350'],
      [0.59, '#ca271c'],
      [0.89, '#a41721'],
      [0.98, '#f96932'],
      [1, '#ffc16a'],
    ])
      cloth.addColorStop(k, c);
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.lineTo(d, e);
    ctx.quadraticCurveTo(d + 10, e + 15, d2, e2);
    ctx.lineTo(a2, b2);
    ctx.closePath();
    ctx.fillStyle = cloth;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#691b1c';
    ctx.stroke();
    rope(a - 3, b, d + 2, e, '#532021', 4);
    rope(a, b - 1, d, e - 1, '#ffc576', 1.5);
    for (let j = 0; j < 17; j++) {
      const f = (j + 0.5) / 17;
      rope(
        a + (a2 - a) * f,
        b + (b2 - b) * f,
        d + (d2 - d) * f,
        e + (e2 - e) * f,
        j < 3 ? '#4512263d' : '#ffdb7e20',
      );
    }
    const mid = (x, s) => x + 0.41 * (s - x);
    rope(mid(a, d), mid(b, e), mid(a2, d2), mid(b2, e2), '#63322b', 2);
    if (i === 8) {
      rope(a2, b2, d2, e2, '#351415', 5);
      rope(a2, b2 - 1, d2, e2 - 1, '#ff9b48', 2);
    }
  }
  for (const k of [0, 4, 9]) {
    const [x, y, x2, y2] = edge(k);
    rope(x, y, -178, -121, '#613219', 1.35);
    rope(x2, y2, 68, -60, '#643423');
  }
}

function paint(ctx, frames, state, people, p, t) {
  const [quay, boat, hero, ...guests] = frames;
  const w = 1424,
    h = (w * quay.height) / quay.width,
    dx = -p * (w - 1280);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(quay, dx, -64, w, h);
  for (let i = 0; i < 275; i++) {
    const y = 391 + ((i * 73) % 329),
      x = (i * 613 - t * 36 + 1280) % 1280;
    const strength = sin(i * 11.9 + t * 3);
    if (strength <= 0) continue;
    ctx.fillStyle = 'rgba(255,249,188,' + strength * 0.8 + ')';
    ctx.fillRect(floor(x), y, 4 + (i % 21), 1 + (i % 2));
    if (i % 8 === 0) ctx.fillRect(floor(x) + 4, y - 3, 2, 8);
  }
  // Keep the people anchored to paving stones as the camera tracks the ferry.
  for (let i = 0; i < people.length; i++) {
    const npc = people[i],
      sheet = guests[i];
    if (!sheet) continue;
    const x = round(max(385, people.length * 48 + 135) + dx + (i - (people.length - 1) / 2) * 90),
      y = 315 + (i % 2) * 4;
    drawGuest(ctx, sheet, npc, x, y, p < 0.23 ? -1 : 1, t, i);
  }
  // Low swell, bobbing hull, cloth and wake all run on the same clock.
  const x = round(76 + 1162 * p + 310 * p ** 4),
    y = round(572 + 4 * sin(3.3 * t) + 2 * sin(5.6 * t));
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = 'rgba(38,15,24,' + 0.48 * (1 - i / 45) + ')';
    ctx.fillRect(-345 + sin(t * 2 + i * 0.63) * 10 + i * 3, i * 2, 637 - i * 5, 2);
  }
  for (let j = 0; j < 260; j++) {
    const n = (0.84 * t + j * 0.37) % 1;
    const cy = ((j * 7) % 9) + n * n * (48 + (j % 14));
    ctx.fillStyle = j % 4 ? '#98ffe39c' : '#ffffe0d9';
    ctx.fillRect(round(-279 - 460 * n), round(cy), round(6 + n * 38), 1 + (j % 3));
  }
  ctx.rotate(sin(t * 2.65) * 0.007);
  sail(ctx, t);
  const scale = 758 / boat.width;
  ctx.drawImage(boat, -379, -round(660 * scale), 758, round(boat.height * scale));
  if (hero) {
    const x = 210,
      y = -35;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(p < 0.66 ? -1 : 1, 1);
    ctx.imageSmoothingEnabled = false;
    const [w, h] = REED.cell;
    const [ax, ay] = hero.reed ? REED.anchor : [90, 184];
    // Look toward the bank before turning to the open water. Keep both
    // feet on the same plank as the direction changes.
    const row = p < 0.66 ? 3 : 2;
    ctx.drawImage(hero.sheet, hero.reed ? 0 : w * 20, hero.reed ? h * row : 0,
      w, h, -round(ax * 134 / w), -round(ay * 134 / h), 134, 134);
    ctx.restore();
  }
  for (let i = 0; i < 180; i++) {
    const n = (i * 0.163 + t * 1.11) % 1;
    const yy = -6 + sin(i * 15 + n * 8) * 5 + (i % 8 === 0 ? -sin(n * PI) * (12 + (i % 22)) : n * 13);
    ctx.fillStyle = i % 3 ? '#f6fddaca' : '#4cc6b1ce';
    ctx.fillRect(round(331 - n * (i % 4 === 0 ? 150 : 670)), round(yy), round(2 + 15 * n), (i % 3) + 2);
  }
  ctx.restore();
  for (let i = 0; i < 26; i++) {
    const u = (i * 0.381 + t * 0.128) % 1;
    ctx.save();
    ctx.translate(1310 - u * 1370, 90 + ((i * 43) % 459) + 76 * u + sin(15 * u + i) * 25);
    ctx.rotate(t * 2 + i);
    ctx.fillStyle = i % 3 ? '#b82a18' : '#f8a42e';
    ctx.fillRect(-5, -2, 10, 5);
    ctx.fillStyle = '#ffcd73';
    ctx.fillRect(-4, -2, 7, 1);
    ctx.restore();
  }
  const wash = { morning: '#ffb1360d', noon: '#fff7b207', dusk: '#e4592463', night: '#121545b3' }[
    state.clock.slot
  ];
  ctx.fillStyle = wash || '#ffffff00';
  ctx.fillRect(0, 0, 1280, 720);
  const shade = ctx.createLinearGradient(0, 545, 0, 720);
  shade.addColorStop(0, '#001c2300');
  shade.addColorStop(1, '#00171ce6');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 545, 1280, 175);
}

export function createLaunch(root, bridge) {
  let tick = 0,
    session = 0;
  const canvas = el('canvas', { className: 'departure-art', dataset: { uiBackdrop: 'true' } });
  canvas.width = 1280;
  canvas.height = 720;
  const words = el('p', { className: 'departure-line', dataset: { uiRole: 'detail' } });
  const skip = el('button', {
    type: 'button',
    className: 'departure-skip',
    text: '跳过',
    dataset: { testid: 'departure-skip' },
  });
  const layer = el('div', { className: 'departure', hidden: true }, [canvas, words, skip]);
  root.append(layer);
  function key(e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    stop();
  }
  function stop() {
    session++;
    cancelAnimationFrame(tick);
    layer.hidden = true;
    root.classList.remove('departing');
    window.removeEventListener('keydown', key, true);
  }
  layer.addEventListener('click', stop);
  async function start(state) {
    stop();
    const { actors, menu } = bridge?.manifest || {};
    if (!bridge?.loadImage || !actors?.hero || !menu?.quay || !menu?.ferry || !state.story)
      return;
    const token = session;
    const cast = (actorKey) => actors.npcs[actorKey] && { ...actors.npcs[actorKey], actorKey };
    const people = peopleOnQuay(state.story)
      .map((f) => cast(f.portraitKey))
      .filter(Boolean);
    const gust = state.story.gust || {};
    const gender = state.hero.gender === 'female' ? 'female' : 'male';
    const { robe, heart } = state.loadout;
    const reed = actors.hero.reed?.[gender];
    const variant = ['snowrobe', 'cloud_robe'].includes(robe) ? 'snowrobe' : 'bamboo';
    const heroPath = reed || actors.hero.variants?.[gender]?.[variant]?.stride;
    words.textContent =
      gust.noodle === 'saved'
        ? '「等你回来，给你多卧个蛋！」'
        : gust.herb === 'saved'
          ? '「药收进怀里，江上水汽重！」'
          : gust.gate === 'skill'
            ? '「下回听见三声铃，就知道是你！」'
            : people.length
              ? '「过了江，一路珍重！」'
              : '红帆吃满了风，江城渐渐远了。';
    root.classList.add('departing');
    layer.hidden = false;
    window.addEventListener('keydown', key, true);
    const frames = await Promise.all(
      [menu.quay, menu.ferry, heroPath, ...people.map((o) => o.src)].map(bridge.loadImage),
    );
    if (session !== token) return;
    if (!frames[0] || !frames[1]) return stop();
    if (frames[2]) {
      const sheet = reed ? dressReed(frames[2], gender, robe, heart) : frames[2];
      frames[2] = { sheet, reed: Boolean(reed) };
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return stop();
    bridge.playLaunch?.();
    const startTime = performance.now(),
      still = state.settings?.reducedMotion;
    function draw(now) {
      if (session !== token) return;
      const t = (now - startTime) / 1000,
        p = t / (still ? 3.4 : 6.6);
      if (p >= 1) return stop();
      if (!still || t === 0) paint(ctx, frames, state, people, still ? 0.69 : p, still ? 4 : t);
      layer.style.opacity = String(still ? 1 : min(clip(12 * t), clip(9 - 9 * p)));
      tick = requestAnimationFrame(draw);
    }
    draw(startTime);
  }
  return { start, stop };
}
