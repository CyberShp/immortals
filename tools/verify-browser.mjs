// 真实无头浏览器三视口遮挡预算与无 WebGL2 降级验收脚本。
// 零新增 package.json 依赖：优先解析当前环境 playwright，缺失时回退本机已有安装。
import { createServer } from 'node:http';
import { readFile, stat, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/Users/snowflake/Code/Simulation-web-game/node_modules/playwright');
}

const DIST = resolve('dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.json': 'application/json',
};

function startStaticServer() {
  return new Promise((ok) => {
    const server = createServer(async (req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = join(DIST, urlPath === '/' ? 'index.html' : urlPath);
      try {
        const info = await stat(filePath);
        if (info.isDirectory()) filePath = join(filePath, 'index.html');
        const body = await readFile(filePath);
        res.writeHead(200, {
          'Content-Type': MIME[extname(filePath)] || 'application/octet-stream',
        });
        res.end(body);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      ok({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

async function measureOcclusion(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const selectors = [
      '.day-location',
      '.day-tools',
      '.day-bottom',
      '.menu',
      '.poem',
      '.bottom',
      '.corner',
      '.side',
      '.face-controls',
    ];
    let totalArea = 0;
    let maxPanelHeightRatio = 0;
    const rects = [];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const bg = style.backgroundColor;
        const alphaMatch = bg.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)/);
        const alpha = alphaMatch && alphaMatch[1] !== undefined ? parseFloat(alphaMatch[1]) : 1;
        const isOpaquePlate = alpha >= 0.7 && r.width > vw * 0.25 && r.height > 40;
        if (isOpaquePlate) {
          maxPanelHeightRatio = Math.max(maxPanelHeightRatio, r.height / vh);
        }
        const x0 = Math.max(0, r.left);
        const y0 = Math.max(0, r.top);
        const x1 = Math.min(vw, r.right);
        const y1 = Math.min(vh, r.bottom);
        if (x1 > x0 && y1 > y0) {
          rects.push([x0, y0, x1, y1]);
          totalArea += (x1 - x0) * (y1 - y0);
        }
      }
    }
    return {
      vw,
      vh,
      areaRatio: Math.min(1, totalArea / (vw * vh)),
      maxPanelHeightRatio,
      count: rects.length,
    };
  });
}

async function runViewport(browser, url, viewport, { disableWebGL2 = false, family = 0 } = {}) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  if (disableWebGL2) {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (type === 'webgl2' || type === 'webgl') return null;
        return orig.call(this, type, ...args);
      };
    });
  }

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.menu');
  const menuStats = await measureOcclusion(page);

  await page.getByRole('button', { name: '新建游戏' }).click();
  await page.waitForSelector('.hotspots .pin');

  const regionIdx = Math.floor(family / 4);
  const houseIdx = family % 4;
  await page.locator('.hotspots .pin').nth(regionIdx).click();
  await page.locator('.bottom button.gold').click();
  await page.waitForSelector('.hotspots.doors .pin');

  await page.locator('.hotspots.doors .pin').nth(houseIdx).click();
  await page.locator('.bottom button.gold').click();
  await page.waitForSelector('.next-line');
  await page.locator('.next-line').click();

  await page.waitForSelector('.water-canvas');
  await page.getByRole('button', { name: '男' }).click();
  await page.getByRole('button', { name: '就这样' }).click();

  // 第十三岁选择
  await page.waitForSelector('.hotspots .pin');
  const propCountA = await page.locator('.prop-art').count();
  assert.equal(propCountA, 2, `Expected 2 prop previews on step A for family=${family}`);
  await page.locator('.hotspots .pin').nth(0).click();
  await page.locator('.bottom button.gold').click();
  await page.waitForSelector('.memory-shot canvas');
  await page.locator('.next-line').click();
  if (await page.locator('.next-line').isVisible()) {
    await page.locator('.next-line').click();
  }

  // 第二段往事选择
  await page.waitForSelector('.hotspots .pin');
  const propCountB = await page.locator('.prop-art').count();
  assert.equal(propCountB, 2, `Expected 2 prop previews on step B for family=${family}`);
  await page.locator('.hotspots .pin').nth(1).click();
  await page.locator('.bottom button.gold').click();
  await page.waitForSelector('.memory-shot canvas');
  await page.locator('.next-line').click();

  // 清晨应声
  await page.waitForSelector('button:has-text("应一声")');
  await page.getByRole('button', { name: '应一声' }).click();
  await page.waitForSelector('.morning .day-canvas');
  await page.waitForTimeout(300);
  const playStats = await measureOcclusion(page);

  // 打开行记与试手交互
  await page.locator('.day-log').click();
  await page.waitForSelector('.morning[data-mode="log"]');
  await page.locator('.day-back').click();
  await page.locator('.day-save').click();

  await page.locator('.day-interact').click();
  await page.waitForSelector('.morning[data-mode="work"], .morning[data-mode="finished"]', { timeout: 10000 });
  const workStats = await measureOcclusion(page);

  // 点放弃并返回主菜单
  await page.locator('.day-back').click();
  await page.locator('.day-home').click();
  await page.waitForSelector('.menu');

  assert.equal(errors.length, 0, `Console/Page errors: ${errors.join(' | ')}`);
  assert.ok(
    menuStats.areaRatio <= 0.35,
    `Menu occlusion ${menuStats.areaRatio.toFixed(3)} > 0.35 at ${viewport.width}x${viewport.height}`,
  );
  assert.ok(
    playStats.areaRatio <= 0.35,
    `Play occlusion ${playStats.areaRatio.toFixed(3)} > 0.35 at ${viewport.width}x${viewport.height}`,
  );
  assert.ok(
    workStats.maxPanelHeightRatio <= 0.7,
    `Work panel height ${workStats.maxPanelHeightRatio.toFixed(3)} > 0.70 at ${viewport.width}x${viewport.height}`,
  );
  await ctx.close();
  return {
    viewport: `${viewport.width}x${viewport.height}`,
    family,
    disableWebGL2,
    menuOcclusion: Number(menuStats.areaRatio.toFixed(3)),
    playOcclusion: Number(playStats.areaRatio.toFixed(3)),
    workOcclusion: Number(workStats.areaRatio.toFixed(3)),
    maxPanelHeight: Number(workStats.maxPanelHeightRatio.toFixed(3)),
  };
}

async function findExecutablePath() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  const cacheDir = join(homedir(), 'Library/Caches/ms-playwright');
  if (existsSync(cacheDir)) {
    const dirs = (await readdir(cacheDir)).filter((d) =>
      d.startsWith('chromium_headless_shell-'),
    ).sort().reverse();
    for (const d of dirs) {
      const bin = join(
        cacheDir,
        d,
        'chrome-headless-shell-mac-arm64/chrome-headless-shell',
      );
      if (existsSync(bin)) return bin;
    }
  }
  return undefined;
}

async function runVoyageFlow(browser, url, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '新建游戏' }).click();
  await page.locator('.hotspots .pin').nth(0).click();
  await page.locator('.bottom button.gold').click();
  await page.locator('.hotspots.doors .pin').nth(0).click();
  await page.locator('.bottom button.gold').click();
  await page.locator('.next-line').click();
  await page.getByRole('button', { name: '男' }).click();
  await page.getByRole('button', { name: '就这样' }).click();
  await page.locator('.hotspots .pin').nth(0).click();
  await page.locator('.bottom button.gold').click();
  await page.locator('.next-line').click();
  if (await page.locator('.next-line').isVisible()) await page.locator('.next-line').click();
  await page.locator('.hotspots .pin').nth(0).click();
  await page.locator('.bottom button.gold').click();
  await page.locator('.next-line').click();
  await page.getByRole('button', { name: '应一声' }).click();
  await page.waitForSelector('.morning .day-canvas');

  // 走去村口折返点
  await page.locator('.day-path').click();
  await page.waitForSelector('.morning[data-mode="door"] .day-enter', { timeout: 15000 });
  await page.locator('.day-enter').click();
  await page.waitForTimeout(250);

  // 进村南吊桥（B 横向视差）向右走再向左走回左端自动出桥
  await page.locator('.day-interact').click();
  await page.waitForSelector('.morning[data-mode="away"]', { timeout: 10000 });
  await page.getByRole('button', { name: '走吊桥' }).click();
  await page.waitForSelector('.morning[data-mode="bridge"]', { timeout: 10000 });
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowRight');
  const bridgeStats = await measureOcclusion(page);
  await page.keyboard.down('ArrowLeft');
  await page.waitForSelector('.morning[data-mode="walk"]', { timeout: 10000 });
  await page.keyboard.up('ArrowLeft');

  // 进入旧渡《最后一桌》完整可玩链路（含暂停读档恢复与按键防穿透）
  await page.locator('.day-interact').click();
  await page.waitForSelector('.morning[data-mode="away"]', { timeout: 10000 });
  await page.getByRole('button', { name: '赴旧渡' }).click();
  await page.getByRole('button', { name: '动身' }).click();
  await page.waitForSelector('.morning[data-mode="voyage"]', { timeout: 10000 });
  const portStats = await measureOcclusion(page);

  await page.keyboard.press('KeyJ'); // 确认不会穿透打开后台清晨行记
  await page.waitForTimeout(80);
  assert.equal(await page.locator('.morning[data-mode="voyage"]').count(), 1);

  await page.getByRole('button', { name: '帮送面' }).click();
  await page.getByRole('button', { name: '定送面' }).click();
  await page.waitForTimeout(100);
  const locAfterHelp = await page.locator('.day-location').textContent();
  assert.match(locAfterHelp, /余4刻/);

  await page.getByRole('button', { name: '登跳板' }).click();
  await page.getByRole('button', { name: '定登船' }).click();
  await page.getByRole('button', { name: '开始应对' }).click();
  await page.waitForTimeout(150);
  const hazardStats = await measureOcclusion(page);

  // 险情中途暂停 -> 存档 -> 回主菜单 -> 继续游戏 -> 恢复仍处于暂停态 -> 点继续正常推进
  await page.getByRole('button', { name: '暂停' }).click();
  await page.locator('.day-save').click();
  await page.locator('.day-home').click();
  await page.waitForSelector('.menu');
  await page.getByRole('button', { name: '继续游戏' }).click();
  await page.waitForSelector('.morning[data-mode="voyage"]', { timeout: 10000 });
  const resumedHint = await page.locator('.day-say').textContent();
  assert.match(resumedHint, /已恢复险情/);
  await page.getByRole('button', { name: '继续' }).click();

  await page.getByRole('button', { name: '接手灯' }).click();
  await page.getByRole('button', { name: '举高灯' }).click();
  await page.getByRole('button', { name: '交船伙' }).click();
  await page.getByRole('button', { name: '拾布鞋' }).click();
  await page.getByRole('button', { name: '收险情' }).click();
  await page.getByRole('button', { name: '编草蛟' }).click();
  await page.getByRole('button', { name: '看重访' }).click();
  const revisitText = await page.locator('.day-say').textContent();
  assert.match(revisitText, /草蛟认人/);

  // 回清晨后角色仍在村口（state.away=true），直接互动再次进入《最后一桌》并验证重置为全新余8刻
  await page.getByRole('button', { name: '回清晨' }).click();
  await page.waitForSelector('.morning[data-mode="walk"]', { timeout: 10000 });
  await page.locator('.day-interact').click();
  await page.waitForSelector('.morning[data-mode="away"]', { timeout: 10000 });
  await page.getByRole('button', { name: '赴旧渡' }).click();
  await page.getByRole('button', { name: '动身' }).click();
  await page.waitForSelector('.morning[data-mode="voyage"]', { timeout: 10000 });
  assert.match(await page.locator('.day-location').textContent(), /余8刻/);
  await page.getByRole('button', { name: '去退票' }).click();
  await page.getByRole('button', { name: '定退票' }).click();
  await page.getByRole('button', { name: '守夜灶' }).click();
  await page.getByRole('button', { name: '开始应对' }).click();
  await page.getByRole('button', { name: '先交锅' }).click();
  await page.getByRole('button', { name: '亲挪车' }).click();
  assert.match(await page.locator('.day-say').textContent(), /面未糊/);
  await page.getByRole('button', { name: '收险情' }).click();
  await page.getByRole('button', { name: '看重访' }).click();
  assert.match(await page.locator('.day-say').textContent(), /守住末桌/);

  // 存档回主菜单再点继续游戏，确认直接续接到《最后一桌》尾声
  await page.locator('.day-save').click();
  await page.locator('.day-home').click();
  await page.waitForSelector('.menu');
  await page.getByRole('button', { name: '继续游戏' }).click();
  await page.waitForSelector('.morning[data-mode="voyage"]', { timeout: 10000 });
  const resumedLoc = await page.locator('.day-location').textContent();
  assert.match(resumedLoc, /水落/);

  assert.equal(errors.length, 0, `Voyage flow errors: ${errors.join(' | ')}`);
  assert.ok(bridgeStats.areaRatio <= 0.35, `Bridge occlusion ${bridgeStats.areaRatio}`);
  assert.ok(portStats.areaRatio <= 0.35, `Port occlusion ${portStats.areaRatio}`);
  assert.ok(hazardStats.areaRatio <= 0.35, `Hazard occlusion ${hazardStats.areaRatio}`);
  await ctx.close();
  return {
    flow: 'bridge+last-table+resume',
    viewport: `${viewport.width}x${viewport.height}`,
    bridgeOcclusion: Number(bridgeStats.areaRatio.toFixed(3)),
    portOcclusion: Number(portStats.areaRatio.toFixed(3)),
    hazardOcclusion: Number(hazardStats.areaRatio.toFixed(3)),
  };
}

const { server, url } = await startStaticServer();
let browser;
try {
  const executablePath = await findExecutablePath();
  browser = await playwright.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  const reports = [];
  reports.push(await runViewport(browser, url, { width: 1366, height: 768 }, { family: 0 }));
  reports.push(await runViewport(browser, url, { width: 390, height: 844 }, { family: 1 }));
  reports.push(await runViewport(browser, url, { width: 844, height: 390 }, { family: 4 }));
  reports.push(
    await runViewport(
      browser,
      url,
      { width: 1366, height: 768 },
      { family: 8, disableWebGL2: true },
    ),
  );
  reports.push(await runVoyageFlow(browser, url, { width: 1366, height: 768 }));
  reports.push(await runVoyageFlow(browser, url, { width: 390, height: 844 }));
  console.log('Browser verification passed:');
  for (const r of reports) {
    console.log(' ', JSON.stringify(r));
  }
} finally {
  await browser?.close();
  server.close();
}
