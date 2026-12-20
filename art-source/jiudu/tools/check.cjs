const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const sharp = require('sharp');
const { catalog } = require('./catalog.cjs');
process.chdir(path.resolve(__dirname, '..'));
require('../library/player.js');
const mesh = vm.runInNewContext(
  fs.readFileSync('demo/src/path.js', 'utf8') + ';mesh',
);
const { style, scenes, usage, items, clips, maps } = catalog();
const key = (a) => {
  const result = new Map(a.map((i) => [i.id, i]));
  assert.equal(result.size, a.length, '编号重复');
  return result;
};
const all = key([...items, ...clips]),
  scenesById = key(scenes),
  mapsById = key(maps);
const imageCache = new Map();
function measure(f) {
  assert(!path.isAbsolute(f) && !f.includes('..'), f);
  if (!imageCache.has(f)) imageCache.set(f, sharp(f).metadata());
  return imageCache.get(f);
}
const point = (p) =>
  Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
async function run() {
  assert.equal(style.primary, 'D');
  assert.deepEqual(style.B.scenes, ['bridge']);
  assert.deepEqual(style.frame, [1672, 941]);
  for (const s of ['D', 'B'])
    for (const k of ['reference', 'sample']) await measure(style[s][k]);
  key(usage);
  assert.deepEqual(
    usage.map((s) => s.id),
    scenes.map((s) => s.id),
  );
  for (const s of scenes) {
    assert.equal(s.style, style.B.scenes.includes(s.id) ? 'B' : 'D', s.id);
    for (const k of ['checks', 'props', 'actions', 'roleKeys'])
      assert(s[k]?.length, s.id + ' ' + k);
    const u = usage.find((x) => x.id === s.id);
    for (const k of ['clips', 'items']) {
      assert.equal(new Set(u[k]).size, u[k].length, s.id);
      for (const id of u[k]) {
        const a = all.get(id);
        assert(a, s.id + ' 缺少 ' + id);
        assert.equal(a.style, s.style, s.id + ' ' + id);
        if (k === 'clips') assert(s.roleKeys.includes(a.role), s.id + ' ' + id);
        else assert(a.placement, s.id + ' ' + id);
      }
    }
  }
  for (const [id, c] of all) {
    const m = await measure(c.file);
    const inBox = (a) =>
      point(a) && a[0] >= 0 && a[0] <= c.w && a[1] >= 0 && a[1] <= c.h;
    assert(inBox(c.anchor) && m.hasAlpha, id);
    if (c.actor) {
      assert(
        Number.isInteger(c.count) &&
          c.count > 0 &&
          c.fps > 0 &&
          typeof c.loop === 'boolean',
        id,
      );
      if (c.anchors)
        assert(c.anchors.length === c.count && c.anchors.every(inBox), id);
      for (const j of c.sequence ?? []) assert(j >= 0 && j < c.count, id);
      let prev = 0;
      for (const [end, j] of c.timeline ?? []) {
        assert(end > prev && j >= 0 && j < c.count, id);
        prev = end;
      }
    } else assert(point(c.display) && c.surface && c.placement, id);
    for (let i = 0; i < (c.count ?? 1); i++) {
      const [x, y, w, h] = Jiudu.rect(c, i);
      assert(
        [x, y, w, h].every(Number.isInteger) &&
          x >= 0 &&
          y >= 0 &&
          w > 0 &&
          h > 0 &&
          x + w <= m.width &&
          y + h <= m.height,
        id,
      );
    }
  }
  for (const dir of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'])
    for (const kind of ['walk', 'idle']) {
      const c = all.get('hero.' + kind + '.' + dir);
      assert.deepEqual([c.w, c.h], style.D.heroCell);
      assert.deepEqual(c.anchor, style.D.heroFoot);
      assert.equal(c.count, kind === 'walk' ? 8 : 1);
    }
  let pairs = 0,
    negative = 0;
  function validateMap(m) {
    const s = scenesById.get(m.scene);
    assert(s && s.style === 'D' && m.style === 'D', m.id);
    assert(m.targets.length && m.blocked.length && point(m.spawn), m.id);
    for (const o of m.objects) {
      const a = all.get(o.asset);
      const binding = usage.find((q) => q.id === m.scene);
      assert(
        [...binding.clips, ...binding.items].includes(o.asset),
        m.id + ' 未登记 ' + o.asset,
      );
      assert(
        a && a.style === 'D' && o.reason && point(o.at) && o.scale > 0,
        m.id + ' ' + o.asset,
      );
      if (a.actor) assert(s.roleKeys.includes(a.role), m.id + ' ' + a.role);
      else
        assert.equal(a.surface, '地面', o.asset + ' 仅地面物件可直接放在路网');
      if (o.base) assert(point(o.base) && o.base.every((v) => v > 0), o.asset);
    }
    const areas = Jiudu.areas(m);
    for (const poly of [...areas.map((a) => a[1]), ...m.front]) {
      assert(
        poly.length >= 6 &&
          !(poly.length % 2) &&
          poly.every(
            (n, i) => Number.isFinite(n) && n >= 0 && n <= style.frame[i % 2],
          ),
        m.id,
      );
    }
    for (const [x, y, to, u, v] of m.links)
      assert([x, y, u, v].every(Number.isFinite) && mapsById.has(to), m.id);
    const nav = mesh(areas);
    const waypoints = [m.spawn, ...m.targets];
    for (const [x, y, to, u, v] of m.links) {
      const dest = mapsById.get(to);
      assert(
        dest?.links.some((l) => l[2] === m.id) &&
          mesh(Jiudu.areas(dest)).at(u, v),
        m.id + ' 出入口不匹配',
      );
      waypoints.push([x, y]);
    }
    for (const p of waypoints) {
      assert(point(p) && nav.at(...p), m.id + ' 不可达 ' + p);
      for (const q of waypoints)
        if (p !== q) {
          const route = nav.route(...p, ...q);
          assert(route?.length, m.id + ' 断路 ' + p + ' / ' + q);
          let prev = p;
          for (const pos of route) {
            assert(
              nav.line(...prev, ...pos),
              m.id + ' 穿墙 ' + prev + ' / ' + pos,
            );
            prev = pos;
          }
          pairs++;
        }
    }
    for (const p of [
      ...m.blocked,
      ...m.objects.filter((o) => o.base).map((o) => o.at),
    ]) {
      assert(point(p) && !nav.at(...p), m.id + ' 漏碰撞 ' + p);
      negative++;
    }
  }
  for (const m of maps) {
    const info = await measure(m.file);
    assert(
      Math.abs(info.width - style.frame[0]) <= 1 &&
        info.height === style.frame[1],
      m.id,
    );
    assert(fs.existsSync('scenes/' + m.id + '.txt'), m.id);
    validateMap(m);
    if (m.shift) {
      const a = m.shift,
        before = mesh(Jiudu.areas(m));
      assert(
        all.get(a.cue).role === 'hero' && before.route(...m.spawn, ...a.stand),
      );
      assert(before.at(...a.beyond) && !before.route(...m.spawn, ...a.beyond));
      const after = Jiudu.cleared(m);
      validateMap({
        ...after,
        targets: [
          ...m.targets,
          a.beyond,
          m.objects.find((o) => o.asset === a.asset).at,
        ],
      });
    }
  }
  const one = maps[0];
  assert.throws(() => validateMap({ ...one, style: 'B' }));
  assert.throws(() => validateMap({ ...one, spawn: one.blocked[0] }));
  assert.throws(
    () =>
      validateMap({
        ...one,
        objects: [
          { asset: 'bundle', at: one.spawn, scale: 1, reason: '错误放置' },
        ],
      }),
    /仅地面物件/,
  );
  console.log({
    scenes: scenes.length,
    maps: maps.length,
    pairs,
    negative,
    clips: clips.length,
    items: items.length,
  });
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
