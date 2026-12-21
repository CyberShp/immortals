// Standalone HTML, including Three.js, maps, artwork and audio. No runtime requests.
const fs = require('node:fs'),
  path = require('node:path'),
  esbuild = require('esbuild');
const base = path.resolve(__dirname, '..');
const output = path.resolve(
  process.argv[2] || path.join(base, 'dist', '旧渡·山村面铺-ThreeJS.html'),
);
const read = (f) => fs.readFileSync(path.join(base, f));
const data = {
  images: {},
  sounds: {},
  map: JSON.parse(read('assets/paths.json')),
};
// Resolve shared library artwork once. Keep the same atlas keys in the runtime.
const sources = new Map(
  Object.entries(require('../shared.json')).map(([k, v]) => [k, '../' + v]),
);
for (const f of fs.readdirSync(path.join(base, 'assets'))) {
  if (sources.has(f)) throw Error('重复的素材文件名 ' + f);
  sources.set(f, 'assets/' + f);
}
for (const f of [...sources.keys()].sort()) {
  const asset = sources.get(f);
  const ext = f.split('.').pop();
  if (ext === 'wav')
    data.sounds[f.slice(0, -4)] = read(asset).toString('base64');
  else if (['webp', 'png'].includes(ext))
    data.images[f] =
      'data:image/' + ext + ';base64,' + read(asset).toString('base64');
}
const code = esbuild.buildSync({
  entryPoints: [path.join(base, 'src/main.js')],
  write: false,
  // Keep the standalone sample independent of the other prototype's tsconfig.
  tsconfigRaw: {},
  treeShaking: true,
  legalComments: 'none',
  minify: true,
  bundle: true,
  format: 'iife',
  target: 'es2021',
}).outputFiles[0].text;
const icon = data.images['shop.png'];
delete data.images['shop.png'];
const license = read('vendor/LICENSE').toString();
const html = read('index.template.html')
  .toString()
  .replaceAll('__ICON__', () => icon)
  .replace('__PACK__', () => JSON.stringify(data))
  .replace('__CODE__', () =>
    ('/* Three.js r180\n' + license + '*/\n' + code).replaceAll(
      '</script',
      '<\\/script',
    ),
  );
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, html);
console.log(output, (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB');
