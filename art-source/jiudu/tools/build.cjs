// Two independent, self-contained HTML previews. Never load an external CDN or game save.
const fs = require('node:fs'),
  path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
const read = (f) => fs.readFileSync(f, 'utf8');
const url = (f) =>
  'data:image/' +
  path.extname(f).slice(1).replace('jpg', 'jpeg') +
  ';base64,' +
  fs.readFileSync(f).toString('base64');
const embed = (html, dir) =>
  html
    .replace(
      /<link rel="stylesheet" href="([^"]+)"\s*\/?>/g,
      (_, f) => '<style>' + read(dir + f) + '</style>',
    )
    .replace(
      /<script src="([^"]+)">\s*<\/script>/g,
      (_, f) => '<script>' + read(dir + f) + '</script>',
    );
const pack = (html, data) =>
  html.replace(
    '<script>',
    () =>
      '<script>window.packed=' +
      JSON.stringify(data).replaceAll('<', '\\u003c') +
      ';</script><script>',
  );
fs.mkdirSync('output', { recursive: true });
function save(name, html) {
  fs.writeFileSync('output/' + name + '.html', html);
  console.log(name, Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
}
const pics = {};
for (const dir of ['assets', 'artwork'])
  for (const f of fs.readdirSync('demo/' + dir)) {
    if (/\.(webp|png)$/.test(f))
      pics[dir + '/' + f] = url('demo/' + dir + '/' + f);
  }
save('旧渡·山村面铺D试玩', pack(embed(read('demo/play.html'), 'demo/'), pics));
if (!process.argv.includes('--demo')) {
  const { catalog } = require('./catalog.cjs');
  const c = catalog();
  const files = new Set([...c.clips, ...c.items, ...c.maps].map((v) => v.file));
  for (const s of ['D', 'B'])
    for (const f of ['sample', 'reference']) files.add(c.style[s][f]);
  c.files = Object.fromEntries([...files].map((f) => [f, url(f)]));
  save('旧渡美术工坊', pack(embed(read('tools/workshop.html'), ''), c));
}
