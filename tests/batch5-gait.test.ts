import { describe, expect, it } from 'vitest';
import { advanceGait, V4_WALK_STRIDE } from '../src/render/disciple-gait';
import { coolFrame } from '../src/render/cool-disciple';
import { discipleRenderHeight } from '../src/render/world-scale';

describe('v4 distance-driven eight-frame walk', () => {
  it('covers all eight frames in 40 world pixels at the unchanged 32.8 px/s', () => {
    const height = discipleRenderHeight(true);
    const frames = new Set<string>();
    let cycles = 0;
    for (let i = 0; i < 8; i++) {
      frames.add(coolFrame('m', 'walk', cycles, 0, 0));
      cycles = advanceGait(
        cycles,
        5,
        5 / 32.8,
        true,
        height,
        V4_WALK_STRIDE,
      ).cycles;
    }
    expect(frames.size).toBe(8);
    expect(cycles).toBeCloseTo(1);
    expect(8 / (40 / 32.8)).toBeCloseTo(6.56);
  });

  it('uses actual displacement, so a stationary or paused actor cannot keep stepping', () => {
    const height = discipleRenderHeight(true);
    const walking = advanceGait(0, 32.8, 1, true, height, V4_WALK_STRIDE);
    expect(walking.cycles).toBeCloseTo(0.82);
    for (const canMove of [true, false]) {
      const stopped = advanceGait(
        walking.cycles,
        0,
        10,
        canMove,
        height,
        V4_WALK_STRIDE,
      );
      expect(stopped.cycles).toBe(walking.cycles);
      expect(stopped.moving).toBe(false);
    }
    expect(
      advanceGait(walking.cycles, 7.2, 7.2 / 32.8, true, height, V4_WALK_STRIDE)
        .cycles,
    ).toBeCloseTo(1);
  });
});
