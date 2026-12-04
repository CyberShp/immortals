import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import {
  mkdir,
  readFile,
  writeFile,
  stat,
  rm,
  mkdtemp,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
function locateGame(start) {
  let dir = path.resolve(start);
  while (!existsSync(path.join(dir, 'public', 'sect-cliff', 'engine.js'))) {
    const parent = path.dirname(dir);
    if (parent === dir)
      throw new Error(
        'Cannot find public/sect-cliff: set XIANFU_REPO to the game checkout.',
      );
    dir = parent;
  }
  return dir;
}
const repo = locateGame(process.env.XIANFU_REPO || here);
const { chromium } = createRequire(path.join(repo, 'package.json'))(
  'playwright-core',
);
const root = path.join(repo, 'public');
const test = process.argv[2] === '--test';
const out = path.resolve(
  process.env.CAPTURE_OUTPUT ||
    path.join(here, test ? 'internal-test' : 'final'),
);
const variants = ['base', 'snow'];
await mkdir(out, { recursive: true });
const scratch = await mkdtemp(path.join(out, '.frames-'));
function run(bin, args) {
  const r = spawnSync(bin, args, { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(bin + ' failed');
}
const atlas = new Map();
for (const [i, v] of variants.entries()) {
  if (test)
    atlas.set(v, path.join(root, 'sect-cliff/assets/life/disciples.webp'));
  else {
    const target = path.join(scratch, v + '.png');
    const front =
      process.argv[i + 2] ||
      path.join(here, '../render', 'atlas-' + v + '.png');
    const back = process.argv[i + 4] || front.replace(/\.png$/, '-back.png');
    run(process.env.PYTHON || 'python3', [
      path.join(here, 'atlas.py'),
      front,
      back,
      target,
    ]);
    atlas.set(v, target);
  }
}
const html = await readFile(path.join(here, 'capture.html'));
let eng = await readFile(path.join(root, 'sect-cliff/engine.js'), 'utf8');
// This loopback-only preview adapts the player call. The game's atlas and
// renderer still draw every NPC using the resources belonging to this checkout.
const originalDraw =
  /!drawActorSprite\(\s*ctx,\s*actorAtlas,\s*row,\s*frame,\s*height,\s*facingLeft,\s*sceneId,\s*true,\s*roofShade\(sceneId, position.x, position.y, 1000\),\s*(?:floorReflectance\(plate.bitmap, position.x, position.y, 1000\),\s*)?\)/g;
assert.equal(
  [...eng.matchAll(originalDraw)].length,
  1,
  'Unrecognized player drawing call',
);
assert.equal(
  eng.split('const actorAtlas = loadActorAtlas();').length,
  2,
  'Unrecognized player initialization',
);
eng =
  `import { drawActorSprite as drawSamplePlayer, floorReflectance as sampleFloor } from '/snow-renderer/actors.js';\n` +
  eng
    .replace(
      'const actorAtlas = loadActorAtlas();',
      `const actorAtlas = loadActorAtlas();
    const sampleAtlas = new Image();
    sampleAtlas.decoding = 'async';
    sampleAtlas.src = '/sample-player.webp';`,
    )
    .replace(
      originalDraw,
      `!(
      (window.capturePlayer = {row, frame, facingLeft}),
      drawSamplePlayer(ctx, sampleAtlas, row, frame, height, facingLeft, sceneId, true,
        roofShade(sceneId, position.x, position.y, 1000), sampleFloor(plate.bitmap, position.x, position.y, 1000))
    )`,
    );
const renderer = new Map(
  await Promise.all(
    ['actors.js', 'actor-light.js'].map(async (name) => [
      '/snow-renderer/' + name,
      await readFile(path.join(here, 'renderer', name)),
    ]),
  ),
);
const mime = {
  '.png': 'image/png',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.json': 'application/json',
};
let current;
const server = createServer(async (req, res) => {
  try {
    const p = new URL(req.url, 'http://localhost').pathname;
    if (p === '/') {
      res.setHeader('Content-Type', 'text/html');
      res.end(html);
      return;
    }
    if (renderer.has(p)) {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(renderer.get(p));
      return;
    }
    if (p === '/sect-cliff/engine.js') {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(eng);
      return;
    }
    const file = p.endsWith('/sample-player.webp')
      ? atlas.get(current)
      : path.resolve(root, '.' + p);
    if (!file.startsWith(root + '/') && file !== atlas.get(current))
      throw Error('bad path');
    await stat(file);
    res.setHeader(
      'Content-Type',
      mime[path.extname(file)] || 'application/octet-stream',
    );
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
});
try {
  const all = {};
  for (const v of variants) {
    current = v;
    const segmentFiles = [];
    all[v] = {};
    for (const [segment, count] of [
      ['stairs', 36],
      ['eaves', 38],
    ]) {
      const dir = path.join(scratch, v + '-' + segment);
      await mkdir(dir);
      const page = await browser.newPage({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => {
        window.sceneImages = [];
        window.Image = class extends Image {
          constructor(...args) {
            super(...args);
            window.sceneImages.push(this);
          }
        };
        window.frameQueue = [];
        window.requestAnimationFrame = (fn) => window.frameQueue.push(fn);
      });
      await page.goto('http://127.0.0.1:' + server.address().port);
      await page.waitForFunction(() => !!window.setup, null, { polling: 100 });
      await page.evaluate((s) => window.setup(s), segment);
      const trace = [];
      for (let i = 0; i < count; i++) {
        const { image, ...state } = await page.evaluate(() => ({
          ...window.sample(),
          ...window.capturePlayer,
        }));
        await writeFile(
          path.join(dir, String(i).padStart(3, '0') + '.jpg'),
          Buffer.from(image, 'base64'),
        );
        trace.push(state);
      }
      await page.close();
      assert.deepEqual(errors, []);
      assert(
        trace.every((p) => p.walking),
        'Walking stopped early on ' + segment,
      );
      assert.equal(new Set(trace.map((p) => p.frame)).size, 8);
      if (segment === 'eaves')
        assert(
          Math.max(...trace.map((p) => p.shade)) > 0.8,
          'Roof shade missed',
        );
      all[v][segment] = trace;
      const movie = path.join(dir, 'full.mp4');
      const common = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-framerate',
        '24',
        '-i',
        path.join(dir, '%03d.jpg'),
      ];
      run('ffmpeg', [
        ...common,
        '-c:v',
        'libx264',
        '-crf',
        '16',
        '-pix_fmt',
        'yuv420p',
        movie,
      ]);
      segmentFiles.push(movie);
      await writeFile(
        path.join(out, v + '-' + segment + '.jpg'),
        await readFile(path.join(dir, '016.jpg')),
      );
    }
    const concat = path.join(scratch, v + '.txt');
    await writeFile(
      concat,
      segmentFiles
        .map((f) => "file '" + path.relative(scratch, f) + "'")
        .join('\n'),
    );
    run('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concat,
      '-c',
      'copy',
      '-movflags',
      '+faststart',
      path.join(out, v + '-walk.mp4'),
    ]);
  }
  {
    assert.deepEqual(
      all.base,
      all.snow,
      'Variants must share positions, frames, camera and coverage',
    );
    const frameDir = path.join(scratch, 'paired');
    await mkdir(frameDir);
    await writeFile(path.join(scratch, 'trace.json'), JSON.stringify(all.base));
    run(process.env.PYTHON || 'python3', [
      path.join(here, 'compare.py'),
      scratch,
      frameDir,
      out,
      ...(test ? ['--test'] : []),
    ]);
    run('ffmpeg', [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '24',
      '-i',
      path.join(frameDir, '%03d.jpg'),
      '-c:v',
      'libx264',
      '-crf',
      '15',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      path.join(out, 'compare-walk.mp4'),
    ]);
  }
  await writeFile(path.join(out, 'trace.json'), JSON.stringify(all, null, 2));
  await rm(scratch, { recursive: true, force: true });
  console.log(out);
} finally {
  await browser.close();
  server.close();
}
