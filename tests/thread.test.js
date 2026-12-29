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
  assert.equal(hasGesture(12), false);
  assert.equal(gestureFor(12, 'a', 0), null);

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

test('全部十二户四十八段近景与二十四件挂具映射唯一、节拍合规且正常绘制', () => {
  const validSounds = new Set([
    'water',
    'wood',
    'tick',
    'latch',
    'drop',
    'click',
    'river',
    'port',
    'island',
  ]);
  const seenKinds = new Set();
  const look = { sex: 1, skin: 2, face: 1, eyes: 2, hair: 1, hairColor: 1, mark: 0, trim: 1 };

  const origDoc = globalThis.document;
  const origPath2D = globalThis.Path2D;
  globalThis.Path2D = class {};
  globalThis.document = {
    createElement: () => {
      const c = { width: 150, height: 150 };
      const ctx = {
        canvas: c,
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        globalAlpha: 1,
        fillRect() {},
        clearRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        bezierCurveTo() {},
        closePath() {},
        rect() {},
        clip() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        save() {},
        restore() {},
        translate() {},
        scale() {},
        rotate() {},
        drawImage() {},
        getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
      };
      c.getContext = () => ctx;
      return c;
    },
  };
  try {
    for (let family = 0; family < 12; family++) {
      assert.equal(hasGesture(family), true, `hasGesture false for ${family}`);
      for (const step of ['a', 'b']) {
        for (const choice of [0, 1]) {
          const kind = gestureFor(family, step, choice);
          assert.ok(Number.isInteger(kind) && kind >= 0 && kind < 48, `bad kind for ${family}/${step}/${choice}`);
          assert.equal(seenKinds.has(kind), false, `duplicate kind=${kind}`);
          seenKinds.add(kind);

          const dur = gestureTime(kind);
          assert.ok(dur >= 1500 && dur <= 3000, `unexpected duration ${dur} for kind=${kind}`);

          const st = { kind, elapsed: 0, contact: false };
          assert.equal(advanceGesture(st, 50, true), null);
          const cue = advanceGesture(st, dur * 0.85, true);
          assert.ok(validSounds.has(cue), `invalid cue ${cue} for kind=${kind}`);
          assert.equal(advanceGesture(st, dur + 100, true), null);

          const still = { kind, elapsed: 10, contact: false };
          assert.equal(advanceGesture(still, 10, false), null);
          assert.equal(still.elapsed, dur);

          const pCanvas = mockCanvas(200, 86);
          drawGesture(pCanvas, kind, look, 0, true);
          assert.ok(pCanvas.ops() >= 2, `preview missing for kind=${kind}`);

          const aCanvas = mockCanvas(360, 184);
          drawGesture(aCanvas, kind, look, dur * 0.85, false);
          assert.ok(aCanvas.ops() >= 4, `animation missing for kind=${kind}`);
        }
      }
      for (const choice of [0, 1]) {
        const hCanvas = mockCanvas(100, 166);
        hangTool(hCanvas, choice, family);
        assert.ok(hCanvas.ops() >= 2, `hangTool missing for family=${family} choice=${choice}`);
      }
    }
  } finally {
    globalThis.document = origDoc;
    globalThis.Path2D = origPath2D;
  }
  assert.equal(seenKinds.size, 48);
  assert.equal(hasGesture(-1), false);
  assert.equal(hasGesture(12), false);
});
