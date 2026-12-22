import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceGesture, gestureTime } from '../opening/thread.js';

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
