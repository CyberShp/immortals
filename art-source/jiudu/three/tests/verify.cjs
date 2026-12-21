// The Godot reference is a recorded set of checkpoints. Routine verification
// only needs this checkout, Chrome and the repository's development packages.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const expected = require('./baseline.json');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist');
const html = path.join(output, '旧渡·山村面铺-ThreeJS.html');
const run = (entry, ...args) =>
  execFileSync(process.execPath, [path.join(root, entry), ...args], {
    stdio: 'inherit',
  });
run('tools/build.cjs', html);
for (const kind of ['main', 'extra']) {
  const dest = path.join(output, 'qa', kind);
  run('tests/browser.cjs', html, dest, kind);
  const { samples, errors } = JSON.parse(
    fs.readFileSync(path.join(dest, 'trace.json'), 'utf8'),
  );
  assert.deepEqual(errors, []);
  assert.equal(samples.length, expected[kind].length);
  for (const [i, ref] of expected[kind].entries()) {
    const s = samples[i];
    for (const key of [
      'id',
      'frame',
      'place',
      'ground',
      'camera',
      'task',
      'walk',
      'cue',
      'speaker',
    ]) {
      assert.deepEqual(s[key], ref[key], ref.id + ' ' + key);
    }
    assert(
      Math.hypot(s.f[0] - ref.f[0], s.f[1] - ref.f[1]) < 1e-5,
      ref.id + ' 朝向',
    );
    if (ref.bridge != null)
      assert(Math.abs(s.bridge - ref.bridge) < 1e-6, ref.id + ' 桥面进度');
    else
      assert(
        Math.hypot(s.p[0] - ref.p[0], s.p[1] - ref.p[1]) < 0.01,
        ref.id + ' 导航点',
      );
  }
  console.log('Three.js', kind, samples.length, '组机位、站位和动作通过');
}
