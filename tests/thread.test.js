import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGesture,
  drawGesture,
  gestureFor,
  gestureTime,
  hangTool,
  hasGesture,
} from '../opening/thread.js';

function mockCanvas(width = 360, height = 184) {
  let ops = 0;
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: '',
    lineCap: '',
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    clearRect() {
      ops++;
    },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    rect() {},
    clip() {},
    ellipse() {
      ops++;
    },
    fill() {
      ops++;
    },
    stroke() {
      ops++;
    },
    drawImage() {
      ops++;
    },
  };
  return {
    width,
    height,
    getContext: () => ctx,
    ops: () => ops,
  };
}

test('四次落手各响一次，暂停前后不倒退，结束后不重播', () => {
  for (const [kind, cue] of ['water', 'wood', 'tick', 'latch'].entries()) {
    const state = { kind, elapsed: 0, contact: false };
    const end = gestureTime(kind);
    assert.equal(advanceGesture(state, 100, true), null);
    const touch = end * (kind < 2 ? 0.25 : 0.78);
    assert.equal(advanceGesture(state, touch, true), cue);
    assert.equal(advanceGesture(state, touch - 1, true), null);
    assert.equal(state.elapsed, touch);
    assert.equal(advanceGesture(state, end + 200, true), null);
    assert.equal(advanceGesture(state, 0, true), null);
    assert.equal(state.elapsed, end);
  }
});

test('减动直达末帧，恢复动作后也不补响', () => {
  for (let kind = 0; kind < 4; kind++) {
    const state = { kind, elapsed: 32, contact: false };
    assert.equal(advanceGesture(state, 32, false), null);
    assert.equal(state.elapsed, gestureTime(kind));
    assert.equal(advanceGesture(state, state.elapsed, true), null);
  }
});

test('守潮院门与船棚伙计接入完整八段近景与音效节拍', () => {
  assert.equal(hasGesture(0), true);
  assert.equal(hasGesture(6), true);
  assert.equal(hasGesture(11), true);
  assert.equal(hasGesture(1), false);
  assert.equal(gestureFor(1, 'a', 0), null);

  const expected = [
    [6, 'a', 0, 4, 0.28, 'drop'],
    [6, 'a', 1, 5, 0.3, 'water'],
    [6, 'b', 0, 6, 0.68, 'latch'],
    [6, 'b', 1, 7, 0.74, 'wood'],
    [11, 'a', 0, 8, 0.32, 'wood'],
    [11, 'a', 1, 9, 0.3, 'port'],
    [11, 'b', 0, 10, 0.65, 'wood'],
    [11, 'b', 1, 11, 0.72, 'tick'],
  ];

  const look = { sex: 0, skin: 1, face: 0, eyes: 0, hair: 0, hairColor: 0, mark: 0, trim: 1 };
  for (const [family, step, choice, kind, ratio, cue] of expected) {
    assert.equal(gestureFor(family, step, choice), kind);
    const state = { kind, elapsed: 0, contact: false };
    const end = gestureTime(kind);
    assert.equal(advanceGesture(state, 10, true), null);
    assert.equal(advanceGesture(state, end * ratio, true), cue);
    assert.equal(advanceGesture(state, end + 100, true), null);

    const stillState = { kind, elapsed: 20, contact: false };
    assert.equal(advanceGesture(stillState, 20, false), null);
    assert.equal(stillState.elapsed, end);

    const prevCanvas = mockCanvas(200, 86);
    drawGesture(prevCanvas, kind, look, 0, true);
    assert.ok(prevCanvas.ops() > 2, `preview ops missing for kind=${kind}`);

    const actCanvas = mockCanvas(360, 184);
    drawGesture(actCanvas, kind, look, end * 0.9, false);
    assert.ok(actCanvas.ops() > 5, `animation ops missing for kind=${kind}`);
  }

  for (const family of [0, 6, 11]) {
    for (const choice of [0, 1]) {
      const c = mockCanvas(100, 166);
      hangTool(c, choice, family);
      assert.ok(c.ops() > 2, `hangTool missing for family=${family} choice=${choice}`);
    }
  }
});
