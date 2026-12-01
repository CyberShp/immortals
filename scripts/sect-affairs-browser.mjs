// node --import tsx scripts/sect-affairs-browser.mjs [--tales] [--baseUrl http://127.0.0.1:4173] [--out /path/to/report.json]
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
import { chooseSectTale, getSectTales } from '../src/sim/sect-tales.ts';
import { snapshot } from '../src/save/index.ts';

const { values } = parseArgs({
  options: {
    baseUrl: { type: 'string' },
    out: { type: 'string' },
    tales: { type: 'boolean' },
  },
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

async function importWorld(page, world) {
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) await button(dialog, '关闭').click();
  await button(page, '设置/存档').click();
  await button(dialog, '导出/导入存档').click();
  await dialog.locator('input[type=file]').setInputFiles({
    name: 'sect-affairs-seed42.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(snapshot(world, Date.now()))),
  });
  await page.getByText('存档已导入，原进度已备份。', { exact: true }).waitFor();
  await dialog.locator('input[type=file]').waitFor({ state: 'hidden' });
}

async function narrowCultivation(page, observed) {
  const world = createWorld(42, loadData());
  advance(world, 120);
  observed.fixture = { seed: 42, normallySimulatedSteps: world.tick };
  const dialog = page.getByRole('dialog');
  await importWorld(page, world);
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

async function openTale(page, id, viaAffairs) {
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) await button(dialog, '关闭').click();
  if (viaAffairs) await enterAffairs(page);
  else await button(page, '纪事').click();
  await button(dialog, '山门长卷').click();
  await dialog.locator(`[data-tale-open="${id}"]`).click();
}

async function openDiscipleTale(page, name, title) {
  const dialog = page.getByRole('dialog');
  if (await dialog.isVisible()) await button(dialog, '关闭').click();
  await button(page, '门人').click();
  await button(dialog, name).click();
  await button(dialog, `查看《${title}》`).click();
  await dialog.getByRole('heading', { name: title, exact: true }).waitFor();
}

async function reopenTaleHint(page, observed) {
  const world = createWorld(42, loadData());
  advance(world, 30);
  assert.equal(chooseSectTale(world, 'romance', 'shell', 'speak'), null);
  advance(world, 5);
  observed.fixture = {
    seed: 42,
    tick: world.tick,
    originalWorldEvents: world.events.length,
  };
  assert.equal(world.events.length, 0);
  await importWorld(page, world);
  const hint = page.locator('#compact-event');
  const dialog = page.getByRole('dialog');
  observed.hint = await hint.innerText();
  assert.match(observed.hint, /剑鞘也会怕雨/);
  for (let i = 0; i < 2; i++) {
    await hint.click();
    await dialog
      .getByRole('heading', { name: '剑鞘也会怕雨', exact: true })
      .waitFor();
    assert.ok(await dialog.locator('[data-tale-choice="share"]').isEnabled());
    await button(dialog, '关闭').click();
  }
  observed.reopenedSameChapter = true;
}

async function playTale(page, observed, id, route, ending) {
  const dialog = page.getByRole('dialog');
  const world = createWorld(42, loadData());
  const view = () => getSectTales(world).find((tale) => tale.id === id);
  while (view().status !== 'ready' && world.tick < 360) advance(world, 1);
  assert.equal(view().status, 'ready');
  observed.fixture = { seed: 42, naturallyUnlockedAt: world.tick };
  if (id === 'vengeance') {
    const poor = structuredClone(world);
    poor.resources.stone = 0;
    await importWorld(page, poor);
    await openTale(page, id, false);
    const paid = dialog.locator('[data-tale-choice="fetch-register"]');
    assert.ok(await paid.isDisabled());
    observed.noStoneFixture = (await paid.innerText()).trim();
    assert.match(observed.noStoneFixture, /灵石还缺/);
  }
  await importWorld(page, world);
  await openTale(page, id, id === 'vengeance');
  assert.equal(
    await dialog.getByRole('heading', { level: 2 }).innerText(),
    view().title,
  );
  const actor = id === 'vengeance' ? '白芷' : '陆青崖';
  await openDiscipleTale(page, actor, view().title);
  observed.openedFromDisciple = actor;
  observed.premise = await dialog.locator('h2 + p').innerText();
  observed.opening = await dialog.locator('h3 + p').first().innerText();
  if (id === 'vengeance') {
    assert.match(observed.premise, /本宗弟子白芷出身温石庄/);
    assert.match(observed.opening, /白芷请掌门/);
  }
  const history = dialog
    .getByRole('list', { name: '已办回顾' })
    .getByRole('listitem');
  observed.choices = [];
  for (const [i, choice] of route.entries()) {
    const option = dialog.locator(`[data-tale-choice="${choice}"]`);
    await option.waitFor({ timeout: 60_000 });
    const label = (await option.innerText()).trim();
    assert.ok(await option.isEnabled(), label);
    await option.click();
    await history.nth(i).waitFor();
    const receipt = await history.nth(i).innerText();
    observed.choices.push({ choice, label, receipt });
    if (i === 0) {
      // Reload the instant the first consequence becomes visible.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await displayedStep(page);
      await openTale(page, id, id === 'romance');
      assert.equal(await history.first().innerText(), receipt);
      observed.firstReceiptSurvivedRefresh = true;
      await button(dialog, '关闭').click();
      await button(page, '设置/存档').click();
      await dialog.getByRole('spinbutton').fill('12');
      await button(dialog, '保存设置').click();
      await openTale(page, id, false);
    }
  }
  await dialog.getByRole('heading', { name: ending, exact: true }).waitFor();
  const lastReceipt = await history.last().innerText();
  const endingActor = id === 'vengeance' ? '白芷' : '钱多多';
  await openDiscipleTale(page, endingActor, view().title);
  await dialog.getByRole('heading', { name: ending, exact: true }).waitFor();
  assert.equal(await history.last().innerText(), lastReceipt);
  observed.endingReadFromDisciple = endingActor;
  const saved = await readExport(page);
  observed.ending = ending;
  observed.exportedChoices = saved.world.sectTales[id].map(
    (entry) => entry.choiceId,
  );
  assert.deepEqual(observed.exportedChoices, route);
  if (id === 'vengeance') {
    observed.baseHerbCapacityIncrease =
      saved.world.capacity.herb - world.capacity.herb;
    assert.equal(observed.baseHerbCapacityIncrease, 10);
  } else {
    const pair = ['d0', 'd4'];
    for (const [index, actor] of pair.entries())
      assert.ok(
        saved.world.disciples
          .find((d) => d.id === actor)
          .relations[pair[1 - index]].tags.includes('道侣'),
      );
    observed.mutualPartnerTags = true;
  }
}

try {
  report.url = await gameUrl();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  report.chrome = browser.version();
  const cases = values.tales
    ? [
        ['compactTaleReopen', { width: 480, height: 320 }, reopenTaleHint],
        [
          'romance',
          { width: 480, height: 320 },
          (page, observed) =>
            playTale(
              page,
              observed,
              'romance',
              ['speak', 'share', 'vow'],
              '剑穗系铜钱',
            ),
        ],
        [
          'vengeance',
          { width: 1280, height: 800 },
          (page, observed) =>
            playTale(
              page,
              observed,
              'vengeance',
              ['listen', 'invite-families', 'return-spring'],
              '温石渡重新开船',
            ),
        ],
      ]
    : [
        ['freshRefresh', { width: 1280, height: 800 }, freshRefresh],
        ['narrowCultivation', { width: 480, height: 320 }, narrowCultivation],
      ];
  for (const [name, viewport, run] of cases) {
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
