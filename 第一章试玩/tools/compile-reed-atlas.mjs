// Pack the five transparent sheets for each character. Only the
// framing changes. No tweening, pose warping, compositing or alpha fades.
import fs from 'node:fs';
import { launchBrowser } from '../tests/e2e/cdp.mjs';

async function compile() {
  const pages = globalThis.sources;
  const context = (width, height) => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c.getContext('2d', { willReadFrequently: true });
  };
  const output = context(192 * 15, 192 * (globalThis.take ? 14 : 10));
  const log = [];
  // Find the bands between heads and feet, then the gaps between bodies.
  // Use alpha rather than equal crops. Each PNG has different outer margins.
  function detect(ctx, kind, cols) {
    const { width: w, height: h } = ctx.canvas;
    const pix = ctx.getImageData(0, 0, w, h).data;
    const alpha = (x, y) => pix[4 * (y * w + x) + 3];
    function bands(positions, gap = 3) {
      const ranges = [];
      for (const pos of positions) {
        const last = ranges.at(-1);
        if (!last || last[1] + gap < pos) ranges.push([pos, pos]);
        else last[1] = pos;
      }
      return ranges.filter(([a, b]) => b - a > 12);
    }
    const ys = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (alpha(x, y) > 100) {
          ys.push(y);
          break;
        }
    const rows = bands(ys, 1);
    if (rows.length !== 5) throw Error(kind + ': rows ' + JSON.stringify(rows));
    return rows.map(([a, b], row) => {
      const xs = [];
      for (let x = 0; x < w; x++)
        for (let y = a; y <= b; y++)
          if (alpha(x, y) > 100) {
            xs.push(x);
            break;
          }
      const ranges = bands(xs);
      if (ranges.length !== cols)
        throw Error(kind + ' row ' + row + ' columns: ' + JSON.stringify(ranges));
      return ranges.map(([l, r]) => {
        let t = h,
          bt = -1;
        for (let x = l; x <= r; x++)
          for (let y = a; y <= b; y++) {
            if (alpha(x, y) > 100) {
              t = Math.min(t, y);
              bt = Math.max(bt, y);
            }
          }
        const center = (p, q) => {
          let sum = 0,
            count = 0;
          for (let y = t + Math.round((bt - t) * p); y < t + Math.round((bt - t) * q); y++)
            for (let x = l; x <= r; x++) {
              if (alpha(x, y) > 180) {
                sum += x;
                count++;
              }
            }
          return sum / count;
        };
        const middle =
          kind === 'run' || kind === 'guard' || kind === 'side'
            ? center(0.43, 0.67)
            : (center(0.17, 0.3) + center(0.49, 0.63)) / 2;
        return { l, r, t, bt, pivot: Math.round(middle) };
      });
    });
  }
  for (const { url, kind, first, cols } of pages) {
    const img = new Image();
    img.src = url;
    await img.decode();
    const src = context(img.width, img.height);
    src.drawImage(img, 0, 0);
    const rows = detect(src, kind, cols);
    for (const [row, boxes] of rows.entries()) {
      const heights = [];
      for (const [n, { l, r, t, bt, pivot }] of boxes.entries()) {
        const frame = first + n;
        const width = r - l + 1,
          height = bt - t + 1;
        // Keep the head and shoulders at character scale as the knees flex.
        const display =
          kind === 'guard'
            ? [143, 137, 140, 137, 141][n]
            : kind === 'run'
              ? [139, 137, 140, 139, 137, 140][n]
              : kind === 'side'
                ? [137, 139, 137, 139, 140, 138][n]
                : 164;
        const k = display / height;
        const size = Math.round(width * k);
        const x = Math.max(3, Math.min(189 - size, Math.round(96 + (l - pivot) * k)));
        if (x < 2 || x + size > 190) throw Error(kind + ' overflow ' + [row, n, x, size]);
        const cx = (frame % 15) * 192,
          cy = (row + (frame >= 15 ? 5 : 0)) * 192;
        output.drawImage(
          img,
          l - 2,
          t - 2,
          width + 4,
          height + 4,
          cx + x - 1.5,
          cy + 181 - display - 1.5,
          size + 3,
          display + 3,
        );
        heights.push(height + '/' + size);
      }
      log.push(kind + ' ' + row + ' ' + heights.join(' '));
    }
  }
  // The extra page is a sparse replacement sheet. Erase the full cell
  // before copying, otherwise the former pose would show through the gaps.
  if (globalThis.take) {
    // Match the older directional poses to the darker ink in the motion take.
    // The sash needs a separate correction from the skin and ivory sleeves.
    // Apply only to the base male sheet, before equipment and before replacement.
    const ink = output.getImageData(0, 0, output.canvas.width, 10 * 192);
    const d = ink.data;
    const sat = (x) => Math.max(0, Math.min(1, x));
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const light = sat((g - 85) / 108);
      const sash = sat((r - 1.45 * g) / 39) * sat((r - b - 43) / 36);
      const jade = sat((g - r + 3) / 12);
      const hair = sat((84 - Math.floor(i / 4 / ink.width) % 192) / 15) *
        sat((147 - r) / 55) * sat((r - g) / 12) * (1 - sash);
      d[i] = r * (0.81 + 0.15 * light - 0.03 * jade - 0.08 * hair);
      d[i + 1] = g * (0.82 + 0.14 * light + 0.035 * jade - 0.18 * sash - 0.085 * hair);
      d[i + 2] = b * (0.91 + 0.045 * light - 0.057 * jade - 0.17 * sash - 0.07 * hair);
    }
    output.putImageData(ink, 0, 0);
    const take = new Image();
    take.src = globalThis.take;
    await take.decode();
    if (take.width !== output.canvas.width || take.height !== 11 * 192)
      throw Error('Unexpected Holopix sheet dimensions');
    const replace = (row, col) => {
      const x = (col % 15) * 192, y = (row + (col >= 15 ? 5 : 0)) * 192;
      output.clearRect(x, y, 192, 192);
      output.drawImage(take, x, y, 192, 192, x, y, 192, 192);
    };
    for (let row = 0; row < 5; row++)
      for (const col of [0, 1, 2, 3, 4, 12, 13, 14, 15, 16, 17]) replace(row, col);
    replace(0, 7);
    replace(2, 7);
    replace(2, 28);
    replace(2, 29);
    for (let col = 0; col < 15; col++) replace(10, col);
    const retreat = new Image();
    retreat.src = globalThis.retreat;
    await retreat.decode();
    if (retreat.width !== output.canvas.width || retreat.height !== 192)
      throw Error('Unexpected Holopix retreat strip dimensions');
    output.drawImage(retreat, 0, take.height);

    // Keep the original guarded shuffle intact. The open-palm loop and
    // its landing occupy consecutive rows, both drawn at native size.
    const palmRetreat = new Image();
    palmRetreat.src = globalThis.palmRetreat;
    await palmRetreat.decode();
    const y = take.height + retreat.height;
    if (palmRetreat.width !== output.canvas.width || palmRetreat.height !== 2 * 192 ||
        y + palmRetreat.height !== output.canvas.height)
      throw Error('Unexpected Holopix palm retreat strip dimensions');
    output.drawImage(palmRetreat, 0, y);
    const { data, width, height } = output.getImageData(0, y, palmRetreat.width, palmRetreat.height);
    const visible = new Set();
    for (let row = 0; row < height; row++) {
      const strip = Math.floor(row / 192);
      for (let x = 0; x < width; x++) {
        const alpha = data[(row * width + x) * 4 + 3];
        if (!alpha) continue;
        const col = Math.floor(x / 192);
        if (x % 192 === 0 || x % 192 === 191 || row % 192 === 0 || row % 192 === 191)
          throw Error('Holopix palm retreat has a nontransparent edge at strip ' + strip + ', column ' + col);
        if (alpha >= 128) visible.add(strip * 15 + col);
      }
    }
    if (visible.size !== 30) throw Error('Empty Holopix palm retreat cell');
  }
  globalThis.encoded = output.canvas.toDataURL('image/webp', 1).split(',')[1];
  return { log, size: globalThis.encoded.length };
}
const browser = await launchBrowser({ disableWebGL: true });
const packed = [];
try {
  for (const sex of ['male', 'female']) {
    const pages = [
      ['base', 0, 7],
      ['guard', 7, 5],
      ['pass', 12, 6],
      ['run', 18, 6],
      ['side', 24, 6],
    ].map(([kind, first, cols]) => {
      const name = (kind === 'base' ? '' : kind + '-') + sex + '.png';
      return {
        kind,
        first,
        cols,
        url:
          'data:image/png;base64,' +
          fs.readFileSync(new URL('reed-source/' + name, import.meta.url), 'base64'),
      };
    });
    const take = sex === 'male'
      ? 'data:image/webp;base64,' + fs.readFileSync(new URL('reed-source/holopix-male.webp', import.meta.url), 'base64')
      : null;
    const retreat = sex === 'male'
      ? 'data:image/webp;base64,' + fs.readFileSync(new URL('reed-source/holopix-retreat-male.webp', import.meta.url), 'base64')
      : null;
    const palmRetreat = sex === 'male'
      ? 'data:image/webp;base64,' + fs.readFileSync(new URL('reed-source/holopix-palm-retreat-male.webp', import.meta.url), 'base64')
      : null;
    await browser.evaluate(({ take, retreat, palmRetreat }) => {
      globalThis.sources = [];
      globalThis.take = take;
      globalThis.retreat = retreat;
      globalThis.palmRetreat = palmRetreat;
    }, { take, retreat, palmRetreat });
    for (const page of pages) await browser.evaluate((p) => globalThis.sources.push(p), page);
    const { log, size } = await browser.evaluate(compile);
    let data = '';
    for (let i = 0; i < size; i += 1000000)
      data += await browser.evaluate((start) => globalThis.encoded.slice(start, start + 1000000), i);
    const bytes = Buffer.from(data, 'base64');
    if (bytes.indexOf('VP8L') < 12) throw Error('Expected lossless WebP');
    packed.push([sex, bytes]);
    console.log(sex, bytes.length, log.join('\n'));
  }
} finally {
  await browser.close();
}
for (const [sex, bytes] of packed)
  fs.writeFileSync(new URL('../public/assets/actors/reed-' + sex + '.webp', import.meta.url), bytes);
