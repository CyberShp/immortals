import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  doorwayLayer,
  fittedPad,
  householdKeepsakes,
  stitchedCuff,
  waveSticks,
} from '../opening/play/keepsakes.js';
import { visit } from '../opening/play/visits.js';

function recordCanvas(w, h) {
  const ops = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    clearRect(...args) {
      ops.push(['clear', ...args]);
    },
    translate(...args) {
      ops.push(['translate', ...args]);
    },
    rotate(...args) {
      ops.push(['rotate', ...args]);
    },
    scale(...args) {
      ops.push(['scale', ...args]);
    },
    save() {},
    restore() {},
    beginPath() {},
    ellipse(...args) {
      ops.push(['ellipse', ...args]);
    },
    fill(p) {
      ops.push(['fill', this.fillStyle, p?.d || '']);
    },
    stroke(p) {
      ops.push(['stroke', this.strokeStyle, this.lineWidth, p?.d || '']);
    },
  };
  return {
    width: w,
    height: h,
    getContext: () => ctx,
    ops,
  };
}

test('灶边阿婆旧信物与角色局部叠加在无原生 Path2D 时仍正常绘制', () => {
  const origDoc = globalThis.document;
  globalThis.document = {
    createElement: () => recordCanvas(372, 184),
  };
  try {
    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        const [layer, x, y] = doorwayLayer({ a, b, state: { done: false } });
        assert.equal(x, 1050);
        assert.equal(y, 116);
        assert.ok(layer.ops.length > 5);
      }
    }
  } finally {
    globalThis.document = origDoc;
  }

  const c = recordCanvas(224, 205);
  waveSticks(c.getContext('2d'), 2);
  fittedPad(c.getContext('2d'), 3);
  stitchedCuff(c.getContext('2d'), 4, 'right', 150);
  assert.ok(c.ops.length > 20);
});

test('全部十二户清晨信物在视口内且不遮挡出生点，完成前后状态变化', () => {
  const origPath2D = globalThis.Path2D;
  globalThis.Path2D = class {
    constructor(d) {
      this.d = d;
    }
  };
  try {
    for (let family = 1; family < 12; family++) {
      for (const a of [0, 1]) {
        for (const b of [0, 1]) {
          const before = householdKeepsakes(
            { family, a, b, state: { done: false } },
            recordCanvas,
          );
          const after = householdKeepsakes(
            { family, a, b, state: { done: true } },
            recordCanvas,
          );
          assert.ok(before.length >= 1, `missing keepsake for family=${family} a=${a} b=${b}`);
          assert.equal(before.length, after.length);

          const spawn = visit({ family, a, b, state: {} }).local;
          for (const item of [...before, ...after]) {
            assert.ok(
              item.x >= 0 && item.x + item.canvas.width <= 1672,
              `x out of bounds for family=${family} a=${a} b=${b}: ${item.x}`,
            );
            assert.ok(
              item.y >= 0 && item.y + item.canvas.height <= 941,
              `y out of bounds for family=${family} a=${a} b=${b}: ${item.y}`,
            );
            const cx = item.x + item.canvas.width / 2;
            const cy = item.y + item.canvas.height / 2;
            const dSpawn = Math.hypot(cx - spawn.x, cy - spawn.y);
            const dNpc = Math.hypot(cx - spawn.npc[0], cy - (spawn.npc[1] - 40));
            const dExit = Math.hypot(cx - spawn.exit[0], cy - spawn.exit[1]);
            assert.ok(
              dSpawn >= 55,
              `keepsake too close to spawn (${Math.round(dSpawn)}) for family=${family} a=${a} b=${b}`,
            );
            assert.ok(
              dNpc >= 55,
              `keepsake too close to NPC (${Math.round(dNpc)}) for family=${family} a=${a} b=${b}`,
            );
            assert.ok(
              dExit >= 45,
              `keepsake too close to exit (${Math.round(dExit)}) for family=${family} a=${a} b=${b}`,
            );
          }

          const sigBefore = JSON.stringify(before.map((i) => [i.x, i.y, i.canvas.ops]));
          const sigAfter = JSON.stringify(after.map((i) => [i.x, i.y, i.canvas.ops]));
          assert.notEqual(
            sigBefore,
            sigAfter,
            `Expected visual change after done for family=${family} a=${a} b=${b}`,
          );
        }
      }
    }
  } finally {
    globalThis.Path2D = origPath2D;
  }
});
