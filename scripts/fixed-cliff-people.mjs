// Measure the actual body drawn on canvas. Visible poses such as a crouch keep
// their own silhouettes while every standing atlas cell uses the same ruler.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = new URL(
  'sect-cliff/__people-test',
  process.argv[2] || 'http://127.0.0.1:5173/',
);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
});
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 540 },
    reducedMotion: 'reduce',
  });
  await page.route(url.href, (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"><canvas id="world" style="width:960px;height:540px"></canvas></body>',
    }),
  );
  await page.goto(url.href);
  await page.evaluate(async () => {
    const { loadMountain, artwork } = await import('./mountain.js');
    const { startGame } = await import('./engine.js');
    const canvas = document.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    let figures = [],
      player = false;
    const fill = ctx.fillRect.bind(ctx);
    ctx.fillRect = (...args) => {
      if (
        args[0] === 0 &&
        args[1] === 0 &&
        args[2] === canvas.clientWidth &&
        args[3] === canvas.clientHeight
      ) {
        figures = [];
        player = false;
      }
      fill(...args);
    };
    const stroke = ctx.stroke.bind(ctx);
    ctx.stroke = (...args) => {
      if (ctx.strokeStyle === '#e8d69f') player = true;
      stroke(...args);
    };
    const draw = ctx.drawImage.bind(ctx);
    ctx.drawImage = (image, ...args) => {
      if (
        args.length === 8 &&
        image.src?.includes('/assets/life/disciples.webp')
      ) {
        const m = ctx.getTransform();
        figures.push({
          player,
          y: m.f,
          height: (Math.abs(m.d) * args[7] * 48) / 64,
        });
        player = false;
      }
      draw(image, ...args);
    };
    window.readFigures = () => figures;
    window.game = startGame(canvas, await loadMountain(), artwork);
  });
  for (const [scene, place] of [
    ['outside', 'gate'],
    ['outside', 'maple-tree'],
    ['outside', 'morning'],
    ['outside', 'north-gallery'],
    ['hall', 'hallSouth'],
    ['dorm', 'bambooExit'],
    ['spring', 'to-west'],
  ]) {
    assert.equal(
      await page.evaluate(([s, p]) => window.game.open(s, p), [scene, place]),
      true,
    );
    await page.evaluate(() => window.game.overview(true));
    await page.waitForFunction((id) => {
      const state = window.game.getState();
      const scale = id === 'hall' || id === 'dorm' ? 0.81 : 0.96;
      if (state.sceneId !== id || Math.abs(state.cameraScale - scale) > 0.0001)
        return false;
      const people = window.readFigures();
      return (
        people.some((p) => p.player) &&
        people.filter((p) => !p.player).length >= 2
      );
    }, scene);
    const figures = await page.evaluate(() => window.readFigures());
    const players = figures.filter((p) => p.player);
    assert.equal(
      players.length,
      1,
      scene + ': expected one marked player using the disciple atlas',
    );
    const [player] = players;
    const npcs = figures.filter((p) => !p.player).sort((a, b) => a.y - b.y);
    const far = npcs[0],
      near = npcs.at(-1);
    assert.ok(near.y - far.y > 1, scene + ': need two different depth samples');
    const expected =
      far.height +
      ((near.height - far.height) * (player.y - far.y)) / (near.y - far.y);
    assert.ok(
      Math.abs(player.height - expected) < 0.12,
      scene +
        '/' +
        place +
        ' rendered body differs from disciples at the same depth',
    );
    console.log(
      scene + '/' + place,
      '玩家 / 同深度弟子',
      player.height.toFixed(2),
      expected.toFixed(2),
    );
  }
} finally {
  await browser.close();
}
