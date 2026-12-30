// The world and the departure shot use the same material and sprite geometry.
export const REED = Object.freeze({
  cell: [192, 192], anchor: [96, 181], cols: 15, rows: 10, height: 164,
});

const DEFAULT_CAST_FASTENINGS = [
  [117, 157], [120, 157], [121, 157], [121, 157], [117, 158],
  [139, 161], [148, 163], [160, 164], [160, 164], [159, 164],
  [158, 164], [159, 164], [159, 164], [162, 167], [162, 172],
  [163, 173], [155, 166], [145, 166], [128, 161], [123, 159],
];

const CRANE_GRID = [
  '                 ###',
  '              ###WW#',
  '           ###WWWW#',
  '    ####  #WWWWWW###',
  '   #RRWW##WWWSWWWWW#',
  '  #WW#WW#WWSWWWSS##',
  '##GG#SWW#WSWWSSWWWW#',
  ' ### #WW#WWSSWWWW##',
  '     #SWWWWWWWSS#',
  '     #SWWWWWSSWWW##',
  '     #SSWWWWWWSSWWW##',
  '      #SSSSSWWWSSSSWW#',
  '       #BSSSSSSS#####',
  '        ##BBBS###',
  '          #G##',
  '          #G#',
  '           #',
];
const CRANE_COLORS = {
  '#': [25, 39, 63],
  W: [252, 250, 234],
  S: [183, 213, 246],
  B: [68, 118, 178],
  G: [254, 179, 68],
  R: [239, 85, 43],
};

function tintPixel(data, i, r, g, b, t = 1) {
  data[i] += (r - data[i]) * t;
  data[i + 1] += (g - data[i + 1]) * t;
  data[i + 2] += (b - data[i + 2]) * t;
}

function dyeMoonSilk(data, i, r, g, b, hem) {
  const silk = Math.min((g - r - 7) / 16, (b - r - 1) / 12, (g - b + 22) / 18, 1);
  if (silk > 0) {
    const v = 1.91 * g - 18;
    tintPixel(data, i, v - 15, v + 6, v + Math.min(45, 69 - 0.22 * v), silk);
  } else if (hem > 0 && r > b + 44 && g > b + 20 && r - g < (g - b) * 2.2) {
    tintPixel(data, i, g - 47, g - 13, g + 28, Math.min(hem, 1, (g - b - 20) / 18));
  }
}

// 玄墨云衫 (dark_robe): shifts teal silk into deep ink-indigo with subtle antique gold trim
function dyeDarkRobe(data, i, r, g, b) {
  const tealMask = Math.min((g - r - 6) / 14, (b - r) / 12, 1);
  if (tealMask > 0) {
    const lum = 0.28 * r + 0.52 * g + 0.2 * b;
    tintPixel(data, i, lum * 0.34, lum * 0.36, lum * 0.56, tealMask * 0.92);
  }
}

// 流云法袍 (cloud_robe): shifts snowrobe white-blue into luminous sky-cloud azure-silver
function dyeCloudRobe(data, i, r, g, b) {
  const bright = Math.min((r + g + b) / 3 - 130, 125) / 125;
  if (bright > 0 && b >= r - 10) {
    tintPixel(data, i, Math.min(255, r * 0.88 + 20), Math.min(255, g * 0.96 + 12), Math.min(255, b * 1.04 + 14), bright * 0.65);
  }
}

// The two inks differ: pine-green brocade and pale sage under ivory silk.
// Limit dye to fabric values, sparing the red ties, skin and gold embroidery.
function dyeReed(data, i, r, g, b, y, female, mode) {
  if (y < 60 || y > (female ? 165 : 153)) return;
  const green = Math.min((g - r + 7) / 15, (g - b + 5) / 9, (g - 28) / 24, 1);
  const sage = female && y > 110
    ? Math.min((g - r + 21) / 13, (g - b + 4) / 15, (g - 49) / 34, 1) : 0;
  const strength = Math.max(green, sage);
  if (strength <= 0) return;
  const luma = 0.28 * r + 0.52 * g + 0.2 * b;
  if (mode === 'dark') {
    tintPixel(data, i, luma * .34, luma * .36, luma * .56, strength * .96);
  } else {
    const value = Math.min(248, luma * (female ? 1.06 : 1.6) + (female ? 23 : 40));
    if (mode === 'cloud') tintPixel(data, i, value * .51, value * .8, value + 6, strength);
    else tintPixel(data, i, value - 12, value + 3, value + 21, strength);
  }
}

function paintFastening(data, i, frame, dx, dy, heart) {
  if (frame === 17) return;
  if (frame === 1 && dy < 3 + 0.3 * dx) return;
  const radius = frame < 20 ? 9 : 5;
  const d = Math.hypot(dx, dy);
  if (heart === 'snow') {
    const mark = CRANE_GRID[8 + Math.round((dy * 9) / radius)]?.[11 + Math.round((dx * 9) / radius)];
    if (CRANE_COLORS[mark]) tintPixel(data, i, ...CRANE_COLORS[mark]);
    else if (d < radius * 0.76) tintPixel(data, i, 33, 41, 54);
    return;
  }
  if (heart === 'lotus_seal') {
    if (d > radius) return;
    if (d > radius - 1.3) tintPixel(data, i, 44, 30, 18);
    else if (d > radius - 2.6) tintPixel(data, i, 240, 198, 92);
    else if (d < radius * 0.38) tintPixel(data, i, 245, 255, 232);
    else tintPixel(data, i, 78, 224, 158);
    return;
  }
  if (heart === 'water_charm') {
    if (d > radius) return;
    if (d > radius - 1.3) tintPixel(data, i, 20, 38, 56);
    else if (d > radius - 2.6) tintPixel(data, i, 198, 236, 255);
    else if (d < radius * 0.35) tintPixel(data, i, 235, 252, 255);
    else tintPixel(data, i, 42, 168, 228);
    return;
  }
  if (heart === 'star_pendant') {
    if (d > radius) return;
    if (d > radius - 1.3) tintPixel(data, i, 28, 22, 54);
    else if (d > radius - 2.6) tintPixel(data, i, 248, 218, 126);
    else if (Math.abs(dx) < 1.8 || Math.abs(dy) < 1.8) tintPixel(data, i, 255, 250, 224);
    else tintPixel(data, i, 92, 114, 216);
    return;
  }
  // Default jade & gold 护心佩 (charm)
  if (d > radius) return;
  if (d > radius - 1.2) tintPixel(data, i, 28, 26, 38);
  else if (d > radius - 2.5) tintPixel(data, i, 235 - dy * 5, 182 - dy * 6, 86 - dy * 4);
  else if (d < radius * 0.3) tintPixel(data, i, 24, 56, 63);
  else if (dx < -1 && dy < -1) tintPixel(data, i, 255, 255, 237);
  else tintPixel(data, i, 157 - 9 * dy, 247 - 5 * dy, 199 - 6 * dy);
}

function inStreamerRegion(frame, dx, dy) {
  if (dy <= 5 || dy >= 84) return false;
  if (frame >= 20) return dx >= -24 && dx <= 12 && dy < 37;
  if (dx < -19 || dx > 8) return false;
  if (frame === 18 && dx < -5 && dy < 32) return false;
  if (frame === 17 && dy <= 9 && dx >= -2) return false;
  return true;
}

export function applyBeltAndDye(ctx, isStride, meta, dyeMode, heart) {
  const cell = meta?.cell || (isStride ? [192, 192] : [300, 340]);
  const [w, h] = cell;
  const cols = isStride ? (meta?.cols || (meta?.frames || 20) + 1) : (meta?.cols || 5);
  const rows = meta?.rows || 4;
  const totalFrames = rows * cols;
  const fastenings = isStride
    ? (Array.isArray(meta?.fastenings) && meta.fastenings.length > 0 ? meta.fastenings : null)
    : (Array.isArray(meta?.fastenings) && meta.fastenings.length >= 20 ? meta.fastenings : DEFAULT_CAST_FASTENINGS);

  // Empty equipment slots retain the artist's sash, without a dark
  // placeholder painted over the chest.
  if (!dyeMode && (!heart || !fastenings)) return;

  const top = isStride ? Math.round(h * 0.22) : 60;
  const bottom = meta?.reedSex ? 166 : isStride ? Math.round(h * 0.82) : h;
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const { data, width } = pixels;

  for (let n = 0; n < totalFrames; n++) {
    const row = Math.floor(n / cols);
    const col = n % cols;
    const x0 = col * w;
    const y0 = row * h;
    if (x0 + w > ctx.canvas.width || y0 + h > ctx.canvas.height) continue;

    const belt = fastenings ? fastenings[n] : null;
    if (!belt && !dyeMode) continue;

    const frameIndex = isStride ? n + 20 : n;
    const [cx, cy] = belt || [0, 0];
    const left = dyeMode ? 0 : Math.max(0, cx - 24);
    const right = dyeMode ? w : Math.min(w, cx + 13);
    const firstY = dyeMode ? top : Math.max(top, cy - 12);
    const endY = dyeMode ? bottom : Math.min(bottom, cy + (isStride ? 37 : 84));

    for (let y = firstY; y < endY; y++) {
      const dy = y - cy;
      let i = ((y0 + y) * width + x0 + left) * 4;
      for (let x = left; x < right; x++, i += 4) {
        if (!data[i + 3]) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const dx = x - cx;
        if (meta?.reedSex && dyeMode) {
          dyeReed(data, i, r, g, b, y, meta.reedSex === 'female', dyeMode);
        } else if (dyeMode === 'snow') {
          if (isStride) dyeMoonSilk(data, i, r, g, b, 0);
          else dyeMoonSilk(data, i, r, g, b, (y - (Math.abs(dx) < 20 ? cy + 27 : cy + 55)) / 20);
        } else if (dyeMode === 'dark') {
          dyeDarkRobe(data, i, r, g, b);
        } else if (dyeMode === 'cloud') {
          dyeCloudRobe(data, i, r, g, b);
        }
        if (!belt || !heart) continue;
        if (!meta?.reedSex && r > 1.64 * g && r > 1.58 * b && r > 50 && inStreamerRegion(frameIndex, dx, dy)) {
          if (heart === 'snow' || heart === 'water_charm') tintPixel(data, i, 5 + r * 0.26, 5 + r * 0.76, 14 + r * 1.16);
          else if (heart === 'star_pendant') tintPixel(data, i, 16 + r * 0.44, 14 + r * 0.56, 28 + r * 1.12);
          else if (heart === 'lotus_seal') tintPixel(data, i, 12 + r * 0.34, 18 + r * 0.85, 16 + r * 0.56);
        }
        const handCovers = isStride && r > 135 && g > 87 && b > 55 && r > g * 1.05 && g > b;
        if (!(handCovers && (frameIndex < 20 || dx < -3) && !meta?.reedSex) && dy >= -12 && dy <= 12 && Math.abs(dx) <= 12) {
          paintFastening(data, i, frameIndex, dx, dy, heart);
        }
      }
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

// Adds a crisp 1px dark-ink contour around bright silhouette edges of light robes
// (snowrobe / cloud_robe) so the hero pops cleanly over sunlit stone flagstones.
export function applyLightRobeOutline(ctx, isStride, meta) {
  const cell = meta?.cell || (isStride ? [192, 192] : [300, 340]);
  const [cw, ch] = cell;
  const cols = isStride ? (meta?.cols || (meta?.frames || 20) + 1) : (meta?.cols || 5);
  const rows = meta?.rows || 4;
  const imgData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const { data, width, height } = imgData;
  const src = new Uint8ClampedArray(data);

  for (let row = 0; row < rows; row++) {
    const y0 = row * ch;
    if (y0 + ch > height) continue;
    for (let col = 0; col < cols; col++) {
      const x0 = col * cw;
      if (x0 + cw > width) continue;
      for (let y = 1; y < ch - 1; y++) {
        const gy = y0 + y;
        for (let x = 1; x < cw - 1; x++) {
          const gx = x0 + x;
          const idx = (gy * width + gx) * 4;
          if (src[idx + 3] > 28) continue;

          // Check 4-connected neighbors inside the same cell for bright opaque silk pixels
          let hasBrightNeighbor = false;
          const neighbors = [
            idx - 4,
            idx + 4,
            idx - width * 4,
            idx + width * 4,
          ];
          for (let k = 0; k < 4; k++) {
            const ni = neighbors[k];
            if (src[ni + 3] >= 180 && src[ni] + src[ni + 1] + src[ni + 2] >= 465) {
              hasBrightNeighbor = true;
              break;
            }
          }
          if (hasBrightNeighbor) {
            data[idx] = 28;
            data[idx + 1] = 35;
            data[idx + 2] = 52;
            data[idx + 3] = 188;
          }
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

// Sash clasp positions, including the two casting columns. Skip the rear
// views as well as poses with the forearm across the fastening.
const clasps = {
  male: [
    [101, 92], [101, 92], [101, 92], [102, 92], [102, 92], [102, 92], [102, 92],
    [106, 93], [106, 93], [107, 93], [108, 93], [110, 93], [106, 93], [105, 93],
    [111, 94], [112, 94], [112, 94], null, null, [112, 94], [111, 94],
  ],
  female: [
    [100, 86], [101, 86], [101, 86], [101, 86], [101, 86], null, [101, 86],
    [107, 84], [107, 84], [107, 84], [107, 84], [107, 84], null, null,
    [108, 85], null, null, null, null, null, null,
  ],
};

// Two banks of five headings. Only attach the pendant on views where
// the waist is visible. Its height follows the motion of the sash.
const atlasClasps = Object.fromEntries(
  ['male', 'female'].map((gender) => {
    const male = gender === 'male';
    const anchors = Array.from({ length: REED.rows * REED.cols }, (_, i) => {
      const row = Math.floor(i / REED.cols) % 5;
      const col = (i % REED.cols) + (i >= 5 * REED.cols ? REED.cols : 0);
      if (row > 2) return null;
      if (col < 7) return clasps[gender][row * 7 + col];
      if (col >= 12 && col < 18) {
        if (row === 2 || [13, 16].includes(col)) return null;
        return [row === 0 ? 100 : 105, male ? 92 : 87];
      }
      if (row === 2 || col >= 18 || [9, 11].includes(col)) return null;
      return [row === 0 ? 96 : 102, col === 7 ? (male ? 111 : 107) : male ? 118 : 114];
    });
    return [gender, anchors];
  }),
);

// Apply equipment only when the outfit changes.
export function dressReed(sheet, gender, robe, heart, canvas = document.createElement('canvas')) {
  const [w, h] = REED.cell;
  const extra = sheet.height / h - REED.rows;
  // Include every available side-action row in the dye and outline passes.
  const rows = REED.rows + (gender === 'male' && [1, 2, 3, 4].includes(extra) ? extra : 0);
  if (canvas.width !== w * REED.cols) canvas.width = w * REED.cols;
  if (canvas.height !== h * rows) canvas.height = h * rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(sheet, 0, 0);
  const light = robe === 'snowrobe' || robe === 'cloud_robe';
  const dye = robe === 'dark_robe' ? 'dark' : robe === 'cloud_robe' ? 'cloud' : light ? 'snow' : null;
  const meta = { ...REED, rows, fastenings: atlasClasps[gender], reedSex: gender };
  applyBeltAndDye(ctx, true, meta, dye, heart);
  if (light) applyLightRobeOutline(ctx, true, meta);
  canvas.dataset.outfit = [gender, robe, heart || 'none'].join('|');
  return canvas;
}
