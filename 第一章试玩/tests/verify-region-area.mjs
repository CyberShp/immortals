// Measure the preview at one sample per logical pixel, independently of monitor size.
// Only count points that are reachable from the real initial position on that map.
import assert from 'node:assert/strict';
import { STAGE_WIDTH as w, STAGE_HEIGHT as h } from '../src/engine/scenes.js';
import { BY_ID, createRegionNav } from '../src/engine/region-roads.js';
import { districtAccess, CROSSINGS } from '../src/engine/west.js';
import { createInnerNav } from '../src/engine/inner-roads.js';
import { createWestNav } from '../src/engine/west-roads.js';
import { addedSites, neighbourhoods, townNav } from '../src/engine/town.js';

const access = districtAccess(null, true);
const baseline = 95139; // 1280 × 720 before the west quarter, with the same foot test.
assert.deepEqual([w, h], [1280, 720]);

function measure(nav, start, width = w, height = h) {
  const stride = width + 2;
  const mask = new Uint8Array(stride * (height + 2));
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!nav.isWalkable(x + 0.5, y + 0.5)) continue;
      mask[(y + 1) * stride + x + 1] = 1;
      count++;
    }
  }
  const queue = new Uint32Array(count);
  const first = (Math.floor(start.y) + 1) * stride + Math.floor(start.x) + 1;
  assert.equal(mask[first], 1);
  queue[0] = first;
  mask[first] = 0;
  let end = 1;
  for (let i = 0; i < end; i++) {
    const p = queue[i];
    for (const n of [p - stride, p + stride, p - 1, p + 1]) {
      if (!mask[n]) continue;
      mask[n] = 0;
      queue[end++] = n;
    }
  }
  return { reachable: end, isolated: count - end };
}

const city = measure(createRegionNav(access), BY_ID['south-street']);
const west = measure(createWestNav(access), CROSSINGS['west-gate']);
const inner = measure(createInnerNav(access), CROSSINGS['inner-stele'], 2560, 1440);
const south = city.reachable + west.reachable + inner.reachable;
let combined = south;
const expansion = {};
for (const id of Object.keys(neighbourhoods)) {
  const result = measure(townNav(id), addedSites[id][0], 2560, 1440);
  expansion[id] = result;
  combined += result.reachable;
  assert.equal(result.isolated, 0, id + ' must have a single connected floor');
}
const previous = 1988118; // The connected floor across all six pre-existing districts.
console.log(JSON.stringify({ baseline, previous, city, west, inner, south, expansion, combined, ratio: combined / previous }, null, 2));
assert.ok(combined > previous && combined > 2 * 801202, 'expanded network lost a major street or terrace');
assert.ok(combined - expansion.sluice.reachable - expansion.ridge.reachable >= previous);
assert.equal(city.isolated, 0, 'unreachable patches in the city');
assert.equal(west.isolated, 0, 'unreachable patches in the west');
assert.equal(inner.isolated, 0, 'unreachable patches in inner city');
assert.ok(combined >= 4 * baseline, 'less than four times the original connected footprint');
