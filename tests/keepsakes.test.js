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
    fill() {
      ops.push(['fill', this.fillStyle]);
    },
    stroke() {
      ops.push(['stroke', this.strokeStyle, this.lineWidth]);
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

test('守潮院门与船棚伙计信物在视口内且不遮挡出生点，完成前后状态变化', () => {
  for (const family of [6, 11]) {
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
        assert.ok(before.length >= 1);
        assert.equal(before.length, after.length);

        const spawn = visit({ family, a, b, state: {} }).local;
        for (const item of [...before, ...after]) {
          assert.ok(item.x >= 0 && item.x + item.canvas.width <= 1672);
          assert.ok(item.y >= 0 && item.y + item.canvas.height <= 941);
          // 出生脚点不应压在信物中心
          const cx = item.x + item.canvas.width / 2;
          const cy = item.y + item.canvas.height / 2;
          assert.ok(Math.hypot(cx - spawn.x, cy - spawn.y) > 25);
        }

        const sigBefore = JSON.stringify(before.map((i) => [i.x, i.y, i.canvas.ops]));
        const sigAfter = JSON.stringify(after.map((i) => [i.x, i.y, i.canvas.ops]));
        if (family === 11 || (family === 6 && (b === 1 || a === 0))) {
          assert.notEqual(
            sigBefore,
            sigAfter,
            `Expected visual change after done for family=${family} a=${a} b=${b}`,
          );
        }
      }
    }
  }
});
