import test from 'node:test';
import assert from 'node:assert/strict';
import { follow, blend, project, unproject, bounds } from '../src/engine/region-camera.js';
import { PLACES, SCALE } from '../src/engine/region-roads.js';
import { CITY_EXITS, INNER_SITES, WEST_SITES, CROSSINGS } from '../src/engine/west.js';

for (const [area, sites] of Object.entries({
  city: [...PLACES, ...CITY_EXITS],
  inner: INNER_SITES,
  west: WEST_SITES,
})) {
  test(area + ' keeps the traveller visible and the floor clickable during a zoom', () => {
    const { w, h } = bounds[area];
    for (const p of sites) {
      const near = follow(area, p, false);
      const wide = follow(area, p, true);
      assert.deepEqual(project(wide, { x: w, y: h }), { x: 1280, y: 720 });
      for (let i = 0; i <= 20; i++) {
        const cam = blend(near, wide, i / 20);
        assert.ok(cam.x <= 0 && cam.y <= 0);
        assert.ok(cam.x + w * cam.zoom >= 1279.9999 && cam.y + h * cam.zoom >= 719.9999);
        const foot = project(cam, p);
        assert.ok(foot.x > 0 && foot.x < 1280 && foot.y > 0 && foot.y < 720);
        for (const loc of [p, p.lamp]) {
          const q = unproject(cam, project(cam, loc));
          assert.ok(Math.hypot(loc.x - q.x, loc.y - q.y) < 1e-8, p.id);
        }
      }
    }
  });
}

test('follow framing keeps both the roof ridge and the gate approach visible', () => {
  const hero = CROSSINGS['west-gate'];
  const near = follow('west', hero, false);
  assert.ok(project(near, { x: 655 * SCALE, y: 12 * SCALE }).y > 0);
  assert.ok(project(near, hero).y < 625);
});

test('inner city covers four old map frames and both street ends connect in both directions', () => {
  assert.equal(bounds.inner.w * bounds.inner.h, 4 * bounds.city.w * bounds.city.h);
  const exits = INNER_SITES.filter((p) => p.link);
  assert.equal(exits.length, 4);
  for (const exit of exits) {
    const other = CROSSINGS[exit.link];
    assert.equal(other.link, exit.id);
    assert.equal(exit.x < 1280, other.x > 640);
  }
});
