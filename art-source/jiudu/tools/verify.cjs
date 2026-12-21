const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
process.chdir(path.resolve(__dirname, '..'));
const run = (f, ...args) =>
  execFileSync(process.execPath, [f, ...args], { stdio: 'inherit' });
run('tools/check.cjs');
run('library/actors/verify.cjs');
const measured = JSON.parse(
  execFileSync(process.execPath, ['library/props/verify.cjs'], {
    encoding: 'utf8',
  }),
);
assert.deepEqual(
  measured,
  JSON.parse(fs.readFileSync('library/props/transparency.json', 'utf8')),
  '道具图集变更，复核后同步透明度与哈希报告',
);
run('tools/build.cjs');
for (const file of fs
  .readdirSync('output')
  .filter((f) => f.endsWith('.html') && f.startsWith('旧渡'))) {
  const text = fs.readFileSync('output/' + file, 'utf8');
  assert(
    !/<script src=|<link rel="stylesheet"/.test(text),
    file + ' 存在未内嵌的资源',
  );
}
run('tools/test-demo.cjs');
run('tools/test-workshop.cjs');
run('tools/boards.cjs');
run('three/tests/verify.cjs');
console.log('旧渡美术库校验通过。请对照 output/qa 和 reference 复核画面。');
