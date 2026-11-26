import { advanceGait, V4_WALK_STRIDE } from '../src/render/disciple-gait';
import { coolFrame } from '../src/render/cool-disciple';
import {
  discipleRenderHeight,
  V4_DISCIPLE_HEIGHT,
} from '../src/render/world-scale';
import assert from 'node:assert/strict';
const height = discipleRenderHeight(true);
const stride = V4_WALK_STRIDE;
const results = [32.8, 48].map((speed) => {
  let cycles = 0,
    distance = 0;
  const frames = new Set<string>();
  for (let i = 0; i < 600; i++) {
    distance += speed / 60;
    cycles = advanceGait(
      cycles,
      speed / 60,
      1 / 60,
      true,
      height,
      stride,
    ).cycles;
    frames.add(coolFrame('m', 'walk', cycles, (i * 1000) / 60));
  }
  assert.ok(Math.abs(distance / cycles - stride) < 1e-9);
  assert.equal(frames.size, 8);
  return {
    speed,
    stride,
    pixelsPerFrame: stride / 8,
    fps: (speed / stride) * 8,
    cycleSeconds: stride / speed,
    distance,
    cycles,
    observedPixelsPerCycle: distance / cycles,
  };
});
console.log(
  JSON.stringify(
    {
      targetStandingHeight: V4_DISCIPLE_HEIGHT,
      nominalCanvasHeight: height,
      results,
      ratio: 48 / 32.8,
      note: 'Eight animation slots per 40 world pixels; configured live speed remains 32.8 px/s. This checks phase arithmetic, not visual foot sliding.',
    },
    null,
    2,
  ),
);
