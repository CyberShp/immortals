import { it, expect } from 'vitest';
import sharp from 'sharp';
import { v4ActionFrame } from '../src/render/v4-actions';
it('mining has four distinct poses per gender, planted feet and transparent 64px canvases', async () => {
  for (const gender of ['男', '女']) {
    const frames = new Set(
      Array.from(
        { length: 8 },
        (_, i) =>
          v4ActionFrame(
            gender,
            false,
            '做工',
            '',
            '采石点',
            0,
            (i * 1000) / 6 + 1,
          ).file,
      ),
    );
    expect(frames.size).toBe(4);
    for (const file of frames) {
      const { data, info } = await sharp(`public/assets/${file}`)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([64, 64]);
      expect(data[3]).toBe(0);
      let bottom = 0;
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 64; x++)
          if (data[(y * 64 + x) * 4 + 3] >= 128) bottom = Math.max(bottom, y);
      expect(Math.abs(bottom - 58)).toBeLessThanOrEqual(1);
    }
    expect(v4ActionFrame(gender, true, '做工', '', '采石点', 0, 0).action).toBe(
      'walk',
    );
    expect(
      v4ActionFrame(gender, false, '做工', '', '采石点', 0, 0).action,
    ).toBe('mine');
  }
});
