const fs = require('node:fs');
const path = require('node:path');
const sharp = require(process.env.SHARP_MODULE || 'sharp');
// node pack.cjs path/to/one.png path/to/one.json path/to/new-directory
// Produces a fresh sheet and partial index. Never overwrites the live library.
const [source, recipe, destination] = process.argv.slice(2);
if (!source || !recipe || !destination)
  throw Error('Expected PNG, recipe JSON, and an unused output directory');
const OUT = path.resolve(destination);
const id = path.basename(source, path.extname(source));
if (!/^[a-z0-9-]+$/.test(id)) throw Error('Use lowercase sheet file names');
const definitions = JSON.parse(fs.readFileSync(recipe));
const specs = Array.isArray(definitions) ? definitions : definitions[id];
if (!Array.isArray(specs) || !specs.length)
  throw Error('Missing recipe for ' + id);
const { min, max, floor, round, abs, ceil } = Math;
const W = 224,
  H = 192,
  X = W / 2,
  Y = 166;
const blank = (width, height) =>
  sharp({ create: { width, height, channels: 4, background: '#00000000' } });
const gaps = (bins, n) => {
  const a = [0];
  for (let i = 1; i < n; ++i) {
    let best = -1,
      score = 1e9;
    for (
      let j = floor(((i - 0.27) * bins.length) / n);
      j < ceil(((i + 0.27) * bins.length) / n);
      ++j
    ) {
      const e =
        bins[j - 1] +
        bins[j] +
        bins[j + 1] +
        abs(j - (i * bins.length) / n) / 25;
      if (e < score) {
        best = j;
        score = e;
      }
    }
    if (score > 3)
      throw Error(
        'Not enough space at cut ' +
          best +
          ', inspect gutters and transparency',
      );
    a.push(best);
  }
  return [...a, bins.length];
};
const quantile = (bins, p) => {
  const s = bins.reduce((a, x) => a + x, 0) * p;
  let c = 0;
  return bins.findIndex((x) => (c += x) >= s);
};
const clips = [];
async function pack(id, rows) {
  const fname = source;
  const {
    data,
    info: { width: w, height: h, channels: c },
  } = await sharp(fname)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (c !== 4) throw Error(fname);
  const ybins = new Array(h).fill(0);
  for (let i = 0; i < w * h; i++)
    if (data[i * 4 + 3] >= 64) ybins[floor(i / w)]++;
  const ys = gaps(ybins, rows.length);
  console.log(id, w, h, ys);
  const layers = [];
  for (let j = 0; j < rows.length; j++) {
    const [key, actor, action, target, fps, opts = {}] = rows[j];
    if (!Number.isFinite(target) || target <= 0 || target >= Y - 2)
      throw Error(key + ' invalid target');
    const xb = new Array(w).fill(0);
    for (let y = ys[j]; y < ys[j + 1]; y++)
      for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] >= 64) xb[x]++;
    const xs = opts.cuts ?? gaps(xb, 5),
      parts = [];
    if (xs.length !== 6) throw Error('Expected five cells');
    for (let i = 0; i < xs.length - 1; i++) {
      const u = new Array(w).fill(0),
        v = new Array(h).fill(0);
      for (let y = ys[j]; y < ys[j + 1]; y++)
        for (let x = xs[i]; x < xs[i + 1]; x++)
          if (data[(y * w + x) * 4 + 3] >= 70) {
            u[x]++;
            v[y]++;
          }
      const l = u.findIndex((x) => x > 1),
        r = u.findLastIndex((x) => x > 1),
        t = v.findIndex((x) => x > 1),
        b = v.findLastIndex((x) => x > 1);
      if (l < 0 || t < 0) throw Error(key + ' ' + i + ' empty');
      const feet = new Array(w).fill(0);
      for (let y = b - floor(0.09 * (b - t)); y <= b; y++)
        for (let x = l; x <= r; x++)
          if (data[(y * w + x) * 4 + 3] >= 130) feet[x]++;
      const mid =
        opts.centers?.[i] ?? (quantile(feet, 0.03) + quantile(feet, 0.97)) / 2;
      parts.push({
        l,
        r,
        t,
        b,
        w: r - l + 1,
        h: b - t + 1,
        base: opts.bases?.[i] ?? b,
        mid,
      });
    }
    const scale = min(
      target / max(...parts.map((p) => p.h)),
      (X - 5) / max(...parts.map((p) => max(p.mid - p.l, p.r - p.mid))),
    );
    const ix = opts.order ?? [0, 1, 2, 3, 4];
    if (
      ix.length !== 5 ||
      new Set(ix).size !== 5 ||
      ix.some((n) => !Number.isInteger(n) || n < 0 || n > 4)
    )
      throw Error('Bad order');
    console.log(
      key,
      scale.toFixed(2),
      parts.map((p) => [p.l, p.r, p.t, p.b, p.mid].join('-')).join(' '),
    );
    for (const [i, index] of ix.entries()) {
      const p = parts[index];
      const width = round(p.w * scale),
        height = round(p.h * scale);
      if (!width || !height) throw Error(key + ' invalid frame');
      const left = i * W + X - round((p.mid - p.l) * scale),
        top = j * H + Y - height + 1 + round((p.b - p.base) * scale);
      // Quantise the drawing onto a single pixel grid with binary alpha at the silhouette.
      const rgba = await sharp(fname)
        .extract({ left: p.l, top: p.t, width: p.w, height: p.h })
        .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
        .ensureAlpha()
        .raw()
        .toBuffer();
      for (let k = 0; k < rgba.length; k += 4) {
        if (rgba[k + 3] < 110) {
          rgba.fill(0, k, k + 4);
          continue;
        }
        rgba[k + 3] = 255;
        for (let c = k; c < k + 3; ++c)
          rgba[c] = min(255, round(rgba[c] / 8) * 8);
      }
      let base = height - 1;
      while (
        base > 0 &&
        !rgba
          .subarray(base * width * 4, (base + 1) * width * 4)
          .some((e, k) => k % 4 === 3 && e)
      )
        base--;
      layers.push({
        input: rgba,
        raw: { width, height, channels: 4 },
        left,
        top: top + height - base - 1,
      });
    }
    clips.push({
      id: key,
      actor,
      action,
      file: id + '.webp',
      x: 0,
      y: j * H,
      w: W,
      h: H,
      count: ix.length,
      fps,
      anchor: [X, Y],
      loop: opts.loop ?? false,
      facing: opts.facing ?? 'right',
      role: key.split('.')[0],
    });
  }
  const atlas = await blank(W * 5, H * rows.length)
    .composite(layers)
    .webp({ lossless: true })
    .toBuffer();
  fs.mkdirSync(OUT);
  fs.writeFileSync(path.join(OUT, id + '.webp'), atlas);
  fs.writeFileSync(
    path.join(OUT, 'index.json'),
    JSON.stringify({ clips }, null, 2) + '\n',
  );
}
pack(id, specs).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
