import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import {
  DISCIPLE_HEIGHT,
  DISCIPLE_SCALE,
  V4_DISCIPLE_HEIGHT,
  discipleRenderHeight,
} from '../src/render/world-scale';
import {
  COOL_FRAME_ANCHOR,
  COOL_FRAME_BODY,
  coolDiscipleScale,
  coolFrameFiles,
} from '../src/render/cool-disciple';
import { discipleGroundMarks } from '../src/render/layout';

describe('batch5 v4 standing height and foot grounding', () => {
  it('uses measured body height while keeping classic and v3 scale semantics', () => {
    const height = discipleRenderHeight(true);
    expect(V4_DISCIPLE_HEIGHT).toBe(46);
    expect(COOL_FRAME_BODY * coolDiscipleScale(height)).toBeCloseTo(46, 10);
    // A legacy canvas-height override must not silently defeat v4's standard.
    for (const requested of [16, 46, 96, 192])
      expect(discipleRenderHeight(true, requested)).toBe(height);
    expect(discipleRenderHeight(false)).toBe(96 * DISCIPLE_SCALE);
    expect(
      COOL_FRAME_BODY * coolDiscipleScale(discipleRenderHeight(false)),
    ).toBe(DISCIPLE_HEIGHT);
    expect(discipleRenderHeight(false, 24)).toBe(24);
    expect(discipleRenderHeight(false, 8)).toBe(16);
    expect(discipleRenderHeight(false, 192)).toBe(96);
  });

  it('measures the actual existing standing/walking pixels against the foot anchor', async () => {
    const scale = coolDiscipleScale(discipleRenderHeight(true));
    for (const gender of ['m', 'f'])
      for (const action of ['stand', 'walk'] as const)
        for (const file of coolFrameFiles(gender, action)) {
          const { data, info } = await sharp(`public/assets/${file}`)
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          let top = info.height;
          let bottom = -1;
          for (let y = 0; y < info.height; y++)
            for (let x = 0; x < info.width; x++)
              if (data[(y * info.width + x) * 4 + 3] > 128) {
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
              }
          const visibleHeight = (COOL_FRAME_ANCHOR[1] - top) * scale;
          expect(visibleHeight, file).toBeGreaterThanOrEqual(45);
          expect(visibleHeight, file).toBeLessThanOrEqual(47);
          // Pixel bounds end just above the foot-anchor boundary.
          expect(
            Math.abs(bottom + 1 - COOL_FRAME_ANCHOR[1]) * scale,
            file,
          ).toBeLessThanOrEqual(1);
          // Canvas height is deliberately larger than the visible body.
          expect(info.height * scale, file).toBeGreaterThan(visibleHeight);
        }
  });

  it('centres a grey-blue 38% contact ellipse on the v4 foot for every full-size pose', () => {
    for (const pose of ['walk-step', 'walk-pass', 'talk', 'meditate', 'work']) {
      const marks = discipleGroundMarks(
        pose,
        discipleRenderHeight(true),
        false,
        true,
      );
      const shadow = marks.shadow!;
      expect([shadow.x, shadow.y], pose).toEqual([0, 0]);
      expect(shadow.width, pose).toBe(12);
      expect(1 / shadow.flatness, pose).toBeCloseTo(2.1);
      expect(shadow.color, pose).toBe(0x384547);
      expect(shadow.opacity, pose).toBe(0.38);
      expect(marks.ringStyle, pose).toEqual({
        outline: true,
        alpha: 0.18,
        radiusX: 10,
        radiusY: 10 / 2.1,
        lineWidth: 0.75,
      });
    }
  });

  it('keeps old full-size shadows and compact identity markers unchanged', () => {
    const old = discipleGroundMarks('walk-pass', 57.6, false);
    expect(old.ring).toBe(false);
    expect(old.ringStyle).toBeUndefined();
    expect(old.shadow).toEqual({
      width: 57.6 * 0.3,
      x: 57.6 * 0.035,
      y: 57.6 * 0.05,
      flatness: 0.18,
      color: 0x3b2a1a,
    });
    for (const v4 of [false, true])
      expect(discipleGroundMarks('walk-pass', 57.6, true, v4)).toEqual({
        ring: true,
        shadow: undefined,
      });
  });
});
