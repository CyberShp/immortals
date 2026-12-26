import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Ground } from '../opening/ground.js';
import { visit } from '../opening/play/visits.js';
import { craft } from '../opening/play/acts.js';
import { manipulate } from '../opening/play/objects.js';

const maps = JSON.parse(
  readFileSync(new URL('../opening/play/paths.json', import.meta.url), 'utf8'),
);

function mockCanvas(width = 200, height = 64) {
  let calls = 0;
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    clearRect() {
      calls++;
    },
    fillRect(x, y, w, h) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
      assert.ok(Number.isFinite(w) && Number.isFinite(h));
      calls++;
    },
  };
  return {
    width,
    height,
    getContext: () => ctx,
    calls: () => calls,
  };
}

test('四十八个清晨的主角出生点、熟人交互点与折返出口全部可达', () => {
  const groundCache = new Map();
  const getGround = (name) => {
    if (!groundCache.has(name)) {
      groundCache.set(name, new Ground(maps[name].zones));
    }
    return groundCache.get(name);
  };

  for (let family = 0; family < 12; family++) {
    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        const site = visit({ family, a, b, state: {} });
        for (const side of ['local', 'away']) {
          const loc = site[side];
          const label = `family=${family} a=${a} b=${b} ${side} (${loc.map})`;
          assert.ok(maps[loc.map], `Missing map for ${label}`);
          const ground = getGround(loc.map);
          assert.ok(ground.at({ x: loc.x, y: loc.y }) > 0, `Spawn blocked: ${label}`);

          const approachPt = { x: loc.approach[0], y: loc.approach[1] };
          const exitPt = { x: loc.exit[0], y: loc.exit[1] };
          const distApproach = Math.hypot(loc.x - approachPt.x, loc.y - approachPt.y);
          if (distApproach >= 12) {
            assert.ok(
              ground.route({ x: loc.x, y: loc.y }, approachPt).length > 0,
              `Cannot route spawn->approach: ${label}`,
            );
          }
          assert.ok(
            ground.route({ x: loc.x, y: loc.y }, exitPt).length > 0,
            `Cannot route spawn->exit: ${label}`,
          );
          assert.ok(
            ground.route(exitPt, approachPt).length > 0,
            `Cannot route exit->approach: ${label}`,
          );
        }
      }
    }
  }
});

test('四十八个物件试手动作覆盖全部三档操作与成功态绘制', () => {
  const kinds = new Set();
  for (let family = 0; family < 12; family++) {
    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        const act = craft({ family, a, b, state: {} });
        kinds.add(act.kind);
        assert.ok([1, 2, 3].includes(act.target), `Invalid target: ${act.title}`);
        for (const pos of [1, 2, 3]) {
          const canvas = mockCanvas();
          manipulate(canvas, act, pos, 0.35, pos === act.target);
          assert.ok(canvas.calls() > 5, `Too few draw calls for ${act.title}`);
        }
      }
    }
  }
  assert.equal(kinds.size, 13);
});
