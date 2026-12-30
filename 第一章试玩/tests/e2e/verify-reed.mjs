// Decode the delivered file itself. Both the atlas layout and sheet bytes must be current.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launchBrowser } from './cdp.mjs';
import { REED } from '../../src/hero-atlas.js';
import { createReedMotion, resolveHeroDrawItem } from '../../src/engine/actors.js';

const url = new URL('../../output/第一章试玩.html', import.meta.url);
assert.deepEqual(REED.cell, [192, 192]);
assert.deepEqual([REED.cols, REED.rows], [15, 10]);
assert.deepEqual(REED.anchor, [96, 181]);

function verifyWebP(bytes, sex) {
  assert.ok(bytes.length >= 20, sex + ' truncated WebP');
  assert.equal(bytes.toString('hex', 0, 4), '52494646', sex + ' RIFF magic');
  assert.equal(bytes.toString('hex', 8, 12), '57454250', sex + ' WEBP magic');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, sex + ' WebP RIFF length');
  // Both simple VP8L files and extended WebP with an ICC profile are valid.
  let lossless = 0;
  for (let pos = 12; pos < bytes.length;) {
    assert.ok(pos + 8 <= bytes.length, sex + ' truncated WebP chunk header');
    const kind = bytes.toString('ascii', pos, pos + 4);
    const size = bytes.readUInt32LE(pos + 4);
    const next = pos + 8 + size + (size & 1);
    assert.ok(next <= bytes.length, sex + ' bad WebP chunk length: ' + kind);
    if (kind === 'VP8L') {
      assert.ok(size >= 5 && bytes[pos + 8] === 0x2f, sex + ' invalid VP8L header');
      lossless++;
    }
    pos = next;
  }
  assert.equal(lossless, 1, sex + ' missing or repeated lossless WebP payload');
}

async function inspectSheet({ sex, spec }) {
  const actor = window.__OFFLINE_MANIFEST__.actors.hero;
  const assets = window.__OFFLINE_ASSETS__;
  if (!window.__OFFLINE_MODE__ || actor.variants) throw Error('Unexpected offline atlas registry');
  const img = new Image();
  img.src = assets[actor.reed[sex]];
  if (!img.src.startsWith('data:image/webp;base64,')) throw Error(sex + ' expected inline WebP');
  await img.decode();
  const [w, h] = spec.cell;
  const extraRows = sex === 'male' ? 4 : 0;
  if (img.width !== spec.cols * w || img.height !== (spec.rows + extraRows) * h) {
    throw Error(sex + ' atlas dimensions: ' + img.width + ' x ' + img.height);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const boxes = [];
  const groups = new Map();
  // Five views with two banks of 15 each, then the male lead's right-facing
  // combat, legacy retreat and open-palm rows. Detect copies across banks.
  for (let row = 0; row < 5 + extraRows; row++) {
    const holopix = row >= 5;
    for (let col = 0; col < (holopix ? spec.cols : 30); col++) {
      const u = (col % spec.cols) * w;
      const physicalRow = holopix ? spec.rows + row - 5 : row + (col >= spec.cols ? 5 : 0);
      const v = physicalRow * h;
      const label = (holopix ? 'male Holopix row ' + (physicalRow + 1) : sex + ' logical row ' + row)
        + ', column ' + col;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, u, v, w, h, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h).data;
      let top = h, bottom = -1, left = w, right = -1, opaque = 0;
      let rear = w, lead = 0, backSole = -1, frontSole = -1;
      for (let i = 0; i < w * h; i++) {
        const alpha = pixels[4 * i + 3];
        if (holopix && alpha && (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1)) {
          throw Error('Holopix nontransparent edge at ' + label + ', pixel ' + i);
        }
        if (alpha < 128) continue;
        const y = Math.floor(i / w);
        const x = i % w;
        if (physicalRow === 12 && y >= spec.anchor[1] - 20) {
          if (x < spec.anchor[0] - 5) backSole = y;
          else frontSole = y;
        }
        if (y >= spec.anchor[1] - 14) {
          rear = Math.min(rear, x);
          lead = Math.max(lead, x);
        }
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
        opaque++;
      }
      if (!opaque) throw Error('Empty frame: ' + label);
      // Same-size cells are candidates, not proof of duplication. Compare decoded visible
      // pixels, so invisible RGB padding or different WebP offsets cannot mask a copy.
      const key = [top, bottom, left, right, opaque].join('/');
      const candidates = groups.get(key) || [];
      const visible = new Uint32Array(pixels.buffer);
      for (const old of candidates) {
        let identical = true;
        for (let i = top * w; i < (bottom + 1) * w; i++) {
          if (visible[i] !== old.visible[i]) {
            identical = false;
            break;
          }
        }
        if (identical) throw Error('Duplicate frames: ' + label + ' and ' + old.label);
      }
      candidates.push({ label, visible });
      groups.set(key, candidates);
      boxes.push({ holopix, physicalRow, row, col, top, bottom, left, right, rear, lead, backSole, frontSole, height: bottom - top + 1 });
    }
  }
  return boxes;
}

// Follow one loop at a fraction of a pixel per tick. Use the real controller
// and the boot contours decoded from the delivered file, in world space.
function verifyStepDrag(retreat, palm = false) {
  const extra = palm ? 4 : 2;
  for (const sign of palm ? [1] : [-1, 1]) {
    const motor = createReedMotion();
    const hero = { x: 720, y: 448, facing: sign };
    const aim = { x: hero.x + sign * 200, y: hero.y };
    const outfit = { gender: 'male', reed: { height: (REED.rows + extra) * REED.cell[1] } };
    const poses = [];
    for (let i = 0; i < 600; i++) {
      hero.x -= sign * 0.25;
      const pose = motor.update(hero, {}, aim, null, 1 / 120, true, outfit, 'courtyard');
      const item = resolveHeroDrawItem({ hero, wardrobeResult: outfit, gaitState: pose,
        sceneId: 'courtyard', robe: 'bamboo', clock: 0, dt: 1 / 120 });
      const slot = item.u / item.w;
      if (slot === 0 && poses.length === 13) break;
      if ((!poses.length && slot !== 0) || poses.at(-1)?.slot === slot) continue;
      assert.equal(item.dir, sign);
      assert.equal(item.v / item.h, REED.rows + (palm ? 2 : 1));
      const anchor = (px) => item.x * sign + px * item.s;
      poses.push({ slot, rear: anchor(retreat[slot].rear), lead: anchor(retreat[slot].lead) });
    }
    assert.deepEqual(poses.map(p => p.slot), Array.from({ length: 13 }, (_, i) => i));
    const spread = xs => Math.max(...xs) - Math.min(...xs);
    if (palm) {
      // Slots 4–6 skim across the court. Only measure slip during contact.
      assert.ok(spread(poses.slice(0, 4).map(p => p.lead)) <= 4, 'push-off support slides');
      assert.ok(spread(poses.slice(7).map(p => p.rear)) <= 4, 'catch support slides');
      assert.ok(poses[0].rear - poses[7].rear > 54, 'rear boot must lead');
      assert.ok(poses[3].lead - poses[12].lead > 54, 'lead boot must catch up');
      continue;
    }
    assert.ok(spread(poses.slice(0, 7).map(p => p.lead)) <= 4, 'front support slides');
    assert.ok(spread(poses.slice(6).map(p => p.rear)) <= 4, 'rear support slides');
    const minimumStep = 40;
    assert.ok(poses[0].rear - poses[6].rear > minimumStep, 'rear foot must move first');
    assert.ok(poses[6].lead - poses[12].lead > minimumStep, 'lead foot must follow');
  }
}

const browser = await launchBrowser({ disableWebGL: true });
try {
  // A single embedded actor exceeds the CDP socket's message limit. Keep Network
  // from echoing entire data URLs and read the delivered bytes in bounded chunks.
  await browser.send('Network.disable');
  await browser.goto(url.href, { waitUntilLoadMs: 30000 });
  await browser.waitForTestId('menu-new-game', { timeout: 20000 });
  for (const sex of ['male', 'female']) {
    const bytes = fs.readFileSync(
      new URL('../../public/assets/actors/reed-' + sex + '.webp', import.meta.url),
    );
    verifyWebP(bytes, sex);
    const sheet = bytes.toString('base64');
    const all = await browser.evaluate(inspectSheet, { sex, spec: REED });
    const chunk = 1_000_000;
    for (let i = 0; i < sheet.length; i += chunk) {
      const encoded = await browser.evaluate(({ sex, i, chunk }) => {
        const src = window.__OFFLINE_ASSETS__[window.__OFFLINE_MANIFEST__.actors.hero.reed[sex]];
        const start = src.indexOf(',') + 1;
        return { data: src.slice(start + i, start + i + chunk), size: src.length - start };
      }, { sex, i, chunk });
      assert.equal(encoded.size, sheet.length, sex + ' offline image size');
      assert.ok(sheet.slice(i, i + chunk) === encoded.data,
        sex + ' offline image differs from the current sheet at chunk ' + i);
    }
    const boxes = all.filter((box) => !box.holopix);
    const extra = all.filter((box) => box.holopix && box.physicalRow === 10);
    const retreat = all.filter((box) => box.holopix && box.physicalRow === 11);
    const palm = all.filter(box => box.holopix && box.physicalRow === 12);
    const landing = all.filter(box => box.holopix && box.physicalRow === 13);
    assert.equal(landing.length, sex === 'male' ? 15 : 0);
    assert.equal(palm.length, sex === 'male' ? 15 : 0);
    assert.equal(boxes.length, 150);
    assert.equal(extra.length, sex === 'male' ? 15 : 0);
    assert.equal(retreat.length, sex === 'male' ? 15 : 0);
    assert.equal(all.length, sex === 'male' ? 210 : 150);
    const idle = boxes.filter((box) => box.col === 0);
    const normal = boxes.filter((box) => box.col <= 6 || (box.col >= 12 && box.col <= 17));
    for (const box of all) {
      const where = sex + ' ' + JSON.stringify(box);
      const standing = idle[box.holopix ? 2 : box.row];
      assert.ok(box.top > 0 && box.bottom < REED.cell[1] - 1, 'vertical clipping ' + where);
      assert.ok(box.left > 0 && box.right < REED.cell[0] - 1, 'horizontal clipping ' + where);
      if (box.physicalRow === 12 && box.col >= 4 && box.col <= 6) {
        const gap = REED.anchor[1] - box.bottom - 1;
        assert.ok(gap >= 1 && gap <= 4, 'short unweighted phase ' + where);
        continue;
      }
      assert.ok(Math.abs(box.bottom + 1 - REED.anchor[1]) <= 2, 'foot pivot drift ' + where);
      assert.ok(Math.abs(box.bottom - standing.bottom) <= 2, 'sole drift vs idle ' + where);
    }
    // Only everyday movement and field casts must retain full standing height.
    for (const box of normal) {
      const where = sex + ' ' + JSON.stringify(box);
      assert.ok(Math.abs(box.height - REED.height) <= 2, 'height drift ' + where);
      assert.ok(Math.abs(box.height - idle[box.row].height) <= 2, 'height drift vs idle ' + where);
    }
    const range = (list, key) => [
      Math.min(...list.map((b) => b[key])),
      Math.max(...list.map((b) => b[key])),
    ];
    console.log(sex, all.length, 'unique frames. Walking height', range(normal, 'height'),
      'all soles', range(all, 'bottom'), 'all crowns', range(all, 'top'));
    if (extra.length) console.log('Holopix right-facing combat', extra.length, 'soles', range(extra, 'bottom'));
    if (palm.length) {
      const [low, high] = range(palm, 'height');
      assert.ok(low >= REED.height - 5 && high <= REED.height + 1, 'upright palm stance');
      const [minTop, maxTop] = range(palm, 'top');
      assert.ok(maxTop - minTop >= 3 && maxTop - minTop <= 5, 'weight transfer and catch');
      assert.ok(palm[2].backSole + 4 <= palm[2].frontSole, 'back boot must lift first');
      assert.ok(palm[3].backSole + 7 <= palm[3].frontSole, 'rear knee needs clearance');
      assert.ok(palm[8].frontSole + 7 <= palm[8].backSole, 'lead knee needs clearance');
      assert.ok(palm[9].top >= palm[5].top + 3, 'weight settles after rear contact');
      for (const slot of [0, 1, 2, 3]) assert.ok(palm[slot].frontSole >= 179);
      for (let slot = 7; slot <= 14; slot++) assert.ok(palm[slot].backSole >= 179);
      for (const box of landing) assert.ok(box.height >= 159 && box.height <= 165);
      // During the longer recoveries the load transfers from one planted
      // boot to the other. The two soles must never slide in together.
      for (const [a, b, key] of [[0, 1, 'lead'], [3, 4, 'lead'], [4, 6, 'rear'],
        [8, 10, 'rear'], [10, 14, 'lead']]) {
        const [left, right] = range(landing.slice(a, b + 1), key);
        assert.ok(right - left <= 2, 'release support slides: ' + key + ' ' + a + '–' + b);
      }
      const stance = palm.map(({ lead, rear }) => lead - rear);
      assert.ok(Math.abs(stance[14] - stance[0]) <= 2, 'first step vs guard');
      assert.ok(Math.max(...stance) - stance[14] >= 40 && Math.max(...stance) <= 94, 'palm stride');
      verifyStepDrag(palm, true);
      console.log('Holopix open-palm retreat, east only', palm.length,
        'soles', range(palm, 'bottom'), 'cycle heights', [low, high]);
    }
    if (retreat.length) {
      const [low, high] = range(retreat, 'height');
      const [top, bottom] = range(retreat, 'top');
      // The reference is now the guarded stance, including the stop. The
      // previous row stood at walking height with the arms at the waist.
      const guard = retreat[14];
      assert.ok(low >= 146 && high <= 152 && high - low <= 4, 'low or stretched guard');
      assert.ok(bottom - top <= 4, 'retreat crown bounce');
      const stance = retreat.map(({ lead, rear }) => lead - rear);
      assert.ok(stance[1] >= stance[14] && Math.abs(guard.lead - retreat[1].lead) <= 2);
      assert.ok(stance[6] >= stance[14] + 40 && Math.min(...stance) >= 25);
      for (let i = 1; i <= 12; i++) {
        assert.ok(i <= 6 ? stance[i] > stance[i - 1] : stance[i] < stance[i - 1],
          'expected rear foot to open before lead foot follows, slot ' + i);
      }
      verifyStepDrag(retreat);
      console.log('Holopix guarded retreat, both directions', retreat.length,
        'soles', range(retreat, 'bottom'), 'cycle heights', [low, high]);
    }
  }
} finally {
  await browser.close();
}
