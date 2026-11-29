// node --import tsx scripts/sect-affairs-browser.mjs [--baseUrl http://127.0.0.1:4173] [--out /path/to/report.json]
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { loadData } from '../src/sim/data.ts';
import { advance, createWorld } from '../src/sim/world.ts';
import { snapshot } from '../src/save/index.ts';

const { values } = parseArgs({
  options: { baseUrl: { type: 'string' }, out: { type: 'string' } },
});
const repo = fileURLToPath(new URL('..', import.meta.url));
const report = { startedAt: new Date().toISOString(), checks: {} };
let tempDist, server, browser;

async function gameUrl() {
  if (values.baseUrl) {
    const url = new URL(values.baseUrl);
    assert.ok(
      !url.searchParams.has('speed') && !url.searchParams.has('debug'),
      'Use the ordinary game URL without speed or debug parameters.',
    );
    return url.href;
  }
  tempDist = await mkdtemp(join(tmpdir(), 'sect-affairs-browser-'));
  const config = { root: repo, logLevel: 'error', build: { outDir: tempDist } };
  await build(config);
  server = await preview({
    ...config,
    preview: { host: '127.0.0.1', port: 0 },
  });
  return `http://127.0.0.1:${server.httpServer.address().port}/`;
}

const button = (scope, name) =>
  scope.getByRole('button', { name, exact: true });
async function enterAffairs(page) {
  await button(page, '纪事').click();
  await button(page.getByRole('dialog'), '宗门事务').click();
}
async function displayedStep(page) {
  const season = page.locator('#season').filter({ hasText: /第 \d+ 季/ });
  const text = await season.innerText();
  assert.match(
    text,
    /^第 \d+ 季 · [春夏秋冬] \/ \d+ 步$/,
    'The game must be running at normal speed.',
  );
  return text;
}
async function nextStep(page, current) {
  await page.waitForFunction(
    (before) => {
      const text = document.querySelector('#season')?.textContent;
      return text && text !== before;
    },
    current,
    { timeout: 25_000 },
  );
  return displayedStep(page);
}

async function freshRefresh(page, observed) {
  observed.initialStep = await displayedStep(page);
  assert.equal(observed.initialStep, '第 1 季 · 春 / 1 步');
  await enterAffairs(page);
  const elder = button(page.getByRole('dialog'), '长老延寿');
  await elder.click();
  await page
    .getByRole('button', { name: '长老延寿', exact: true, pressed: true })
    .waitFor();
  assert.equal(await elder.getAttribute('aria-pressed'), 'true');
  observed.decisionStep = await displayedStep(page);
  observed.beforeReload = await nextStep(page, observed.decisionStep);
  await page.reload({ waitUntil: 'domcontentloaded' });
  observed.afterReload = await displayedStep(page);
  assert.equal(
    observed.afterReload,
    observed.beforeReload,
    'A displayed step rolled back after reload.',
  );
  await enterAffairs(page);
  observed.elderPolicyRetained =
    (await elder.getAttribute('aria-pressed')) === 'true';
  assert.ok(observed.elderPolicyRetained);
}

async function readExport(page) {
  const dialog = page.getByRole('dialog');
  await button(dialog, '关闭').click();
  await button(page, '设置/存档').click();
  await button(dialog, '导出/导入存档').click();
  const pending = page.waitForEvent('download');
  await button(dialog, '下载存档').click();
  const stream = await (await pending).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function narrowCultivation(page, observed) {
  const world = createWorld(42, loadData());
  advance(world, 120);
  observed.fixture = { seed: 42, normallySimulatedSteps: world.tick };
  const dialog = page.getByRole('dialog');
  await button(page, '设置/存档').click();
  await button(dialog, '导出/导入存档').click();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'sect-affairs-seed42.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(snapshot(world, Date.now()))),
  });
  await page.getByText('存档已导入，原进度已备份。', { exact: true }).waitFor();
  await enterAffairs(page);
  await button(dialog, '打开一季培养').click();
  const pupil = dialog.getByRole('combobox', { name: '弟子', exact: true });
  const policy = dialog.getByRole('combobox', { name: '方针', exact: true });
  const art = dialog.getByRole('combobox', { name: '功法', exact: true });
  const selected = async () => ({
    disciple: await pupil.locator('option:checked').innerText(),
    policy: await policy.inputValue(),
    technique: await art.inputValue(),
  });
  await pupil.selectOption({ label: '苏小禾' });
  await policy.selectOption({ label: '温养' });
  await art.selectOption({ label: '《青木养元诀》' });
  observed.selectionStep = await displayedStep(page);
  observed.chosen = await selected();
  assert.deepEqual(observed.chosen, {
    disciple: '苏小禾',
    policy: '温养',
    technique: '青木养元诀',
  });
  observed.nextStep = await nextStep(page, observed.selectionStep);
  observed.afterTick = await selected();
  assert.deepEqual(observed.afterTick, observed.chosen);
  await button(dialog, '开始本季培养').click();
  const status = dialog
    .locator('p')
    .filter({ hasText: /^正在培养苏小禾/ })
    .first();
  observed.started = await status.innerText();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await displayedStep(page);
  await enterAffairs(page);
  await button(dialog, '打开一季培养').click();
  observed.reloaded = (await status.count()) ? await status.innerText() : '';
  if (!observed.reloaded) observed.panelAfterReload = await dialog.innerText();
  const saved = await readExport(page);
  const active = saved.world.cultivation?.active;
  observed.exportedTick = saved.world.tick;
  assert.ok(active, 'The actual game export is missing the active season.');
  observed.saved = {
    disciple: active.name,
    policy: active.policy,
    technique: active.technique,
  };
  assert.deepEqual(observed.saved, observed.chosen);
  assert.match(observed.reloaded, /正在培养苏小禾/);
}

try {
  report.url = await gameUrl();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  report.chrome = browser.version();
  for (const [name, viewport, run] of [
    ['freshRefresh', { width: 1280, height: 800 }, freshRefresh],
    ['narrowCultivation', { width: 480, height: 320 }, narrowCultivation],
  ]) {
    const observed = { viewport, pageErrors: [], pass: false };
    report.checks[name] = observed;
    const context = await browser.newContext({ viewport });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => observed.pageErrors.push(error.message));
      await page.goto(report.url, { waitUntil: 'domcontentloaded' });
      await displayedStep(page);
      await run(page, observed);
      assert.deepEqual(observed.pageErrors, []);
      observed.pass = true;
    } catch (error) {
      observed.error = error.message;
      process.exitCode = 1;
    } finally {
      await context.close();
    }
  }
} catch (error) {
  report.error = error.message;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  if (tempDist) await rm(tempDist, { recursive: true, force: true });
  report.finishedAt = new Date().toISOString();
  const json = JSON.stringify(report, null, 2);
  if (values.out) {
    await mkdir(dirname(values.out), { recursive: true });
    await writeFile(values.out, json + '\n');
  }
  console.log(json);
}
