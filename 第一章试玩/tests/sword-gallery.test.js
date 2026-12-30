import { test } from 'node:test';
import assert from 'node:assert/strict';
import { galleryPose } from '../src/engine/sword-gallery.js';
import { FIGURE_SCALE } from '../src/engine/inner-art.js';
import { REED } from '../src/hero-atlas.js';
import { createInnerNav } from '../src/engine/inner-roads.js';
import { INNER_SCALE as S } from '../src/engine/region-roads.js';

test('the visitor walks the gallery and stair without passing through the keeper or the visitor mark', () => {
  const floor = createInnerNav();
  for (let frame = 0; frame < 16 * 60; frame++) {
    const { x, y, row, col } = galleryPose(frame / 60);
    assert.ok(col >= 0 && col < REED.cols * 2 && row >= 0 && row < 5);
    if (x >= 20) assert.ok(floor.isWalkable(x * S, y * S), [frame, x, y].join(','));
    assert.ok(Math.hypot(x - 206, y - 230) > 16);
    assert.ok(Math.hypot(x - 254, y - 259) > 16);
  }
  assert.deepEqual(galleryPose(0), galleryPose(16));
  assert.equal(galleryPose(11).y, 373);
});

test('the sword clears the face, then stays in its slot through the seal and salute', () => {
  for (let i = 1; i <= 160; i++) {
    const p = galleryPose(i / 60);
    assert.ok(p.sword.x <= p.x - 5 && p.sword.angle > 0);
  }
  assert.ok(galleryPose(3.21).sword.y < galleryPose(3.85).sword.y);
  for (const time of [3.7, 4.8, 5.5, 7.8, 12]) {
    const { sword } = galleryPose(time);
    assert.deepEqual([sword.x, sword.y, sword.angle], [172, 201, 0]);
  }
  assert.equal(galleryPose(4.8).slip, 1);
  assert.equal(galleryPose(5.55).slip, 0);
  assert.ok(galleryPose(5.55).col !== galleryPose(4.8).col);
});

test('the walking silhouette fits the tower threshold and both larger timber halls', () => {
  const height = (REED.height * 0.23 * FIGURE_SCALE) / S;
  // Threshold and lintel rows measured from the full painting.
  for (const [top, base] of [
    [153, 224],
    [261, 313],
    [222, 248],
    [261, 313],
    [508, 576],
    [685, 737],
  ]) {
    assert.ok(base - top >= 1.3 * height);
  }
});
