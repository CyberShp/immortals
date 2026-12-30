// Compile the existing P2A/P2B selections and their cached coverage masks at
// native frame resolution. Neither the source library nor the old game is written.
// node tools/compile-actor-atlases.mjs [pixel-d library] [output directory]
// Requires the same local Chromium used by tests/e2e. No service or model calls.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { launchBrowser } from '../tests/e2e/cdp.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const library = path.resolve(
  process.argv[2] || path.join(root, '../主角定妆/pixel-d'),
);
const target = path.resolve(
  process.argv[3] || path.join(root, 'public/assets/actors'),
);
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const { actors } = json(path.join(root, 'public/assets/manifest.json'));
const walk = json(path.join(library, 'p2a_locked_spec.json')).sheets;
const spells = json(path.join(library, 'p2b_locked_spec.json')).sheets;
const source = (file) =>
  'data:image/png;base64,' + fs.readFileSync(file, 'base64');
function pair(dir, file) {
  const masks = path.join(dir, 'masks');
  const prefix = 'mask_' + path.parse(file).name + '_';
  const names = fs
    .readdirSync(masks)
    .filter((name) => name.startsWith(prefix) && name.endsWith('.png'));
  assert.equal(
    names.length,
    1,
    'Missing or ambiguous approved mask for ' + file,
  );
  return [source(file), source(path.join(masks, names[0]))];
}
function sequence(name, spec) {
  const dir = path.join(library, 'work_p2a', name);
  const ids = spec.frame_indices_20 || spec.slots_12.map((s) => s.mp4_frame);
  return ids.map((id) =>
    pair(
      dir,
      path.join(dir, 'frames', 'f_' + String(id).padStart(4, '0') + '.png'),
    ),
  );
}

// Runs only inside the local browser. Use Chromium's PNG decoder and lossless
// WebP encoder so the game can rebuild without native image library bindings.
async function compile({ run, idle, peak, hover, stride, cast, teacher, air }) {
  const context = (width, height) => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c.getContext('2d', { willReadFrequently: true });
  };
  const sheet = ({ cell: [w, h], cols, rows }) => context(w * cols, h * rows);
  const encode = (ctx) => ctx.canvas.toDataURL('image/webp', 1).split(',')[1];
  const decode = async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  };
  function percentile(values, p) {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.round((sorted.length - 1) * p)];
  }

  // Preserve the full-resolution ink and interior detail. Use the original
  // coverage mask as alpha, without the old 52-colour / 56-sample conversion.
  async function readFrame([image, matte]) {
    const [art, mask] = await Promise.all([decode(image), decode(matte)]);
    const { width: w, height: h } = art;
    const ctx = context(w, h);
    ctx.drawImage(mask, 0, 0, w, h);
    const opacity = ctx.getImageData(0, 0, w, h).data;
    ctx.drawImage(art, 0, 0);
    const frame = ctx.getImageData(0, 0, w, h);
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let i = 0; i < w * h; i++) {
      const a = opacity[i * 4];
      frame.data[i * 4 + 3] = Math.max(0, Math.min(255, 2 * a - 126));
      if (a < 128) continue;
      const x = i % w,
        y = Math.floor(i / w);
      x0 = Math.min(x, x0);
      x1 = Math.max(x + 1, x1);
      y0 = Math.min(y, y0);
      y1 = Math.max(y + 1, y1);
    }
    if (y1 - y0 < 150 || x1 <= x0) throw Error('Empty or undersized frame');
    ctx.putImageData(frame, 0, 0);
    const core = (lo, hi, quantile = 0.5) => {
      const bins = new Uint32Array(w);
      let total = 0;
      for (
        let y = y0 + Math.round(lo * (y1 - y0));
        y < y0 + Math.round(hi * (y1 - y0));
        y++
      ) {
        for (let x = x0; x < x1; x++)
          if (opacity[4 * (w * y + x)] >= 128) {
            bins[x]++;
            total++;
          }
      }
      let count = 0;
      for (let x = x0; x < x1; x++)
        if ((count += bins[x]) >= total * quantile) return x;
      return (x0 + x1) / 2;
    };
    return {
      img: ctx.canvas,
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      foot: y1,
      torso: core(0.12, 0.48, 0.62),
      boot: core(0.72, 0.98),
    };
  }

  // Place a cell at the original foot anchor. Always reserve a transparent
  // gutter for UV edges. The small glow marks the existing release keyframe.
  function place(
    ctx,
    meta,
    index,
    f,
    scale,
    origin,
    lift = 0,
    dx = 0,
    glow = 0,
  ) {
    const [cw, ch] = meta.cell;
    const [ax, ay] = meta.anchor;
    const w = Math.round(f.w * scale),
      h = Math.round(f.h * scale);
    const x = Math.max(
      2,
      Math.min(
        cw - w - 2,
        Math.round(
          (meta.frameAnchorsX?.[index] ?? ax) - (origin - f.x) * scale + dx,
        ),
      ),
    );
    const y = ay - h - lift;
    if (x + w > cw - 2 || y < 2 || y + h > ch - 2)
      throw Error('Frame outside cell ' + index + ' [' + [x, y, w, h] + ']');
    const cell = context(cw, ch);
    cell.imageSmoothingQuality = 'high';
    cell.drawImage(f.img, f.x, f.y, f.w, f.h, x, y, w, h);
    const pixels = cell.getImageData(0, 0, cw, ch);
    const a = pixels.data;
    let tip = -1,
      tipY = -1;
    for (let py = y; py < y + h; py++)
      for (let px = x; px < x + w; px++) {
        const i = 4 * (py * cw + px);
        if (a[i + 3] < 80) {
          a[i + 3] = 0;
          continue;
        }
        if (a[i + 3] > 190) a[i + 3] = 255;
        if (glow && px > tip && py > y + h * 0.3 && py < y + h * 0.55) {
          tip = px;
          tipY = py;
        }
      }
    cell.putImageData(pixels, 0, 0);
    if (glow && tip > 0) {
      const r = Math.min(cw - tip - 3, glow);
      if (r > 0) {
        cell.fillStyle = air ? '#9af0ff' : '#66f2e2';
        cell.fillRect(tip + 1, tipY - r, r, 2 * r + 1);
        cell.fillStyle = '#fffee8';
        cell.fillRect(tip + 1, tipY - 1, r, 3);
      }
    }
    ctx.drawImage(
      cell.canvas,
      (index % meta.cols) * cw,
      Math.floor(index / meta.cols) * ch,
    );
  }

  const frames = [];
  for (const pair of run) frames.push(await readFrame(pair));
  if (teacher) {
    const output = sheet(teacher);
    const pivot = percentile(
      frames.map((f) => f.boot),
      0.5,
    );
    const scale =
      310 /
      percentile(
        frames.map((f) => f.h),
        0.5,
      );
    frames.forEach((f, i) => place(output, teacher, i, f, scale, pivot));
    return { master: encode(output) };
  }

  const standing = idle ? await readFrame(idle) : frames[0];
  const release = await readFrame(peak);
  const strideSheet = sheet(stride),
    castSheet = sheet(cast);
  const scale =
    (air ? 162 : 168) /
    percentile(
      frames.map((f) => f.h),
      0.85,
    );
  const floor = percentile(
    frames.map((f) => f.foot),
    0.9,
  );
  const origin = percentile(
    frames.map((f) => f.torso),
    0.5,
  );
  // Anchor to the torso, never to a trailing hair ribbon. Reserve enough room
  // for the widest trailing frame over the whole loop, not just this frame.
  const offset = Math.max(
    0,
    Math.ceil((origin - Math.min(...frames.map((f) => f.x))) * scale) -
      stride.anchor[0] +
      2,
  );
  const pivot = origin - offset / scale;
  const stationary = air ? pivot : standing.boot;
  frames.forEach((f, col) => {
    const lift = Math.max(
      0,
      Math.min(
        air ? 12 : 7,
        Math.round((floor - f.foot) * scale) + (air ? 3 : 0),
      ),
    );
    for (let row = 0; row < stride.rows; row++)
      place(
        strideSheet,
        stride,
        row * stride.cols + col,
        f,
        scale,
        pivot,
        lift,
        0,
        row,
      );
  });
  for (let row = 0; row < stride.rows; row++)
    place(
      strideSheet,
      stride,
      row * stride.cols + 20,
      standing,
      air ? scale : 168 / standing.h,
      stationary,
      air ? 3 : 0,
      [0, 2, 2, 0][row],
      row === 2 ? 1 : 0,
    );

  for (let i = 0; i < cast.frames; i++) {
    const casting = i >= 6 && i <= 15;
    const f = casting ? release : air ? frames[hover[i]] : standing;
    const anchor = casting ? (air ? f.torso : f.boot) : stationary;
    const ratio =
      air && !casting
        ? (scale * 5) / 3
        : Math.min((air ? 270 : 280) / f.h, (cast.cell[0] - 6) / f.w);
    const lift = air
      ? [2, 3, 4, 8, 9, 10, 11, 17, 18].includes(i)
        ? 10
        : 5
      : 0;
    const lean = i === 6 ? -4 : i === 7 ? -2 : i >= 8 && i <= 11 ? 2 : 0;
    place(castSheet, cast, i, f, ratio, anchor, lift, lean, i === 9 ? 4 : 0);
  }
  return { stride: encode(strideSheet), cast: encode(castSheet) };
}

const browser = await launchBrowser({ disableWebGL: true });
const outputs = new Map();
try {
  for (const [name, spec] of Object.entries(walk)) {
    const run = sequence(name, spec);
    if (name === 'master') {
      const { master } = await browser.evaluate(compile, {
        run,
        teacher: actors.master,
      });
      outputs.set(name, master);
      continue;
    }
    const castName = name.replace(/-stride$/, '-cast');
    const spell = spells[castName];
    const dir = path.join(library, 'work_p2b', castName);
    const peak = pair(
      dir,
      path.join(library, 'p2_cast', path.basename(spell.cast_peak_png)),
    );
    const idle = spell.idle_png
      ? pair(dir, path.join(library, 'refs', path.basename(spell.idle_png)))
      : null;
    const hover = {};
    for (const [i, id] of (spell.hover_frames_idle || []).entries())
      hover[i] = spec.frame_indices_20.indexOf(id);
    for (const [i, id] of (spell.hover_frames_recover || []).entries())
      hover[i + 16] = spec.frame_indices_20.indexOf(id);
    assert.ok(
      Object.values(hover).every((i) => i >= 0),
      'Hover frame outside approved sequence',
    );
    const [gender, robe] = name.split('-');
    const { castPivotX } = actors.hero.variants[gender][robe];
    const castMeta = { ...actors.hero.castMeta };
    if (castPivotX)
      castMeta.frameAnchorsX = Array(castMeta.frames).fill(castPivotX);
    const { stride, cast } = await browser.evaluate(compile, {
      run,
      idle,
      peak,
      hover,
      air: spec.aerial,
      stride: actors.hero.strideMeta,
      cast: castMeta,
    });
    outputs.set(name, stride);
    outputs.set(castName, cast);
  }
} finally {
  await browser.close();
}

assert.equal(outputs.size, 9);
fs.mkdirSync(target, { recursive: true });
for (const [key, data] of outputs) {
  const bytes = Buffer.from(data, 'base64');
  assert.ok(bytes.indexOf('VP8L') >= 12, key + ' must be lossless');
  fs.writeFileSync(path.join(target, key + '.webp'), bytes);
  console.log(key, bytes.length);
}
