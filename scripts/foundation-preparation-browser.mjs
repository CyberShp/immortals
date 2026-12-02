// node --import tsx scripts/foundation-preparation-browser.mjs [--apprenticeship | --sword-book --legacy v2-save.json | --tale-travel | --care-samples fixtures-directory] [--only checkName] [--url http://127.0.0.1:4173/] [--out report.json]
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { loadData } from '../src/sim/data.ts';
import { activityPlace } from '../src/app/sect-cliff.ts';
import {
  getFoundationPreparation,
  startFoundationPreparation,
} from '../src/sim/foundation-preparation.ts';
import {
  getApprenticeship,
  startApprenticeship,
} from '../src/sim/apprenticeship.ts';
import { furnaceSuccessChance } from '../src/sim/furnace-duty.ts';
import { advance, createWorld, resolveEvent } from '../src/sim/world.ts';
import {
  guestTuteeCandidates,
  startSeasonCultivation,
} from '../src/sim/cultivation.ts';
import { snapshot } from '../src/save/index.ts';
import { applyOffline, computeOffline, mergeUnreadReturns } from '../src/sim/offline.ts';

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    out: { type: 'string' },
    apprenticeship: { type: 'boolean' },
    'sword-book': { type: 'boolean' },
    'tale-travel': { type: 'boolean' },
    'care-samples': { type: 'string' },
    'visit-samples': { type: 'string' },
    legacy: { type: 'string' },
    'lineage-save': { type: 'string' },
    only: { type: 'string' },
  },
});
const root = fileURLToPath(new URL('..', import.meta.url));
const report = { startedAt: new Date().toISOString(), checks: {} };
const button = (scope, name) =>
  scope.getByRole('button', { name, exact: true });
const modal = (page) => page.getByRole('dialog');
const section = (page) => modal(page).getByRole('region', { name: '备筑基' });
let server, browser, dist;
async function management(page) {
  const dialog = modal(page);
  if (await dialog.isVisible()) await button(dialog, '关闭').click();
  await button(page.frameLocator('#sect-cliff-frame'), '宗门').click();
  await dialog.getByRole('navigation', { name: '宗门簿册' }).waitFor();
}
async function affairs(page) {
  await management(page);
  await button(modal(page), '宗门事务').click();
}
async function preparation(page) {
  await affairs(page);
  await button(modal(page), '备筑基').click();
}
async function detail(page, name) {
  await management(page);
  await button(modal(page), '门人').click();
  await button(modal(page), name).click();
  await modal(page).getByRole('heading', { name: '门人详情' }).waitFor();
}
async function speed(page, value) {
  await management(page);
  const dialog = modal(page);
  await button(dialog, '设置/存档').click();
  await dialog.getByRole('spinbutton').fill(String(value));
  await button(dialog, '保存设置').click();
}
async function importSave(page, saved) {
  await management(page);
  const dialog = modal(page);
  await button(dialog, '设置/存档').click();
  await button(dialog, '导出/导入存档').click();
  const file = dialog.locator('input[type=file]');
  await file.setInputFiles({
    name: 'sect-save.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await page.getByText('存档已导入，原进度已备份。', { exact: true }).waitFor();
  await file.waitFor({ state: 'hidden' });
}
async function importWorld(page, world) {
  await importSave(page, snapshot(world, Date.now()));
}
async function fixture(page, seed, tick) {
  const world = createWorld(seed, loadData());
  advance(world, tick);
  await importWorld(page, world);
  return world;
}
async function exportSave(page, evidencePath) {
  await management(page);
  const dialog = modal(page);
  await button(dialog, '设置/存档').click();
  await button(dialog, '导出/导入存档').click();
  const pending = page.waitForEvent('download');
  await button(dialog, '下载存档').click();
  const stream = await (await pending).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  if (evidencePath) {
    await mkdir(dirname(evidencePath), { recursive: true });
    await writeFile(evidencePath, bytes);
  }
  return JSON.parse(bytes.toString('utf8')).world;
}

async function readOfflineReturn(page, observed, receiptPattern) {
  const context = page.context();
  const url = page.url();
  const closedAt = Date.now();
  await page.close();
  await wait(12_000);
  const returned = await context.newPage();
  returned.on('pageerror', (error) => observed.pageErrors.push(error.message));
  await returned.goto(url, { waitUntil: 'domcontentloaded' });
  await management(returned);
  const dialog = modal(returned);
  await button(dialog, '设置/存档').click();
  await button(dialog, '离线纪事').click();
  const arrangements = dialog.locator('summary').filter({ hasText: '宗门当前安排' });
  if (await arrangements.count()) await arrangements.click();
  return {
    elapsedWallMs: Date.now() - closedAt,
    receipt: await dialog.getByText(receiptPattern).innerText(),
  };
}
async function shortReturnPetition(page, observed) {
  const w = createWorld(0, loadData());
  advance(w, 132);
  const order = w.events.find((e) => e.definitionId === 'EV_ADV_01' && e.roles.A === 'd4');
  assert.ok(order);
  const report = mergeUnreadReturns(
    applyOffline(w, 0, 0, computeOffline(0, 52_000)),
    applyOffline(w, 0, 90_000, computeOffline(90_000, 136_000)),
  );
  const dialog = modal(page);
  const short = dialog.getByRole('heading', { name: '短暂离山' });
  await importSave(page, snapshot(w, Date.now(), report));
  await short.waitFor();
  assert.match(await dialog.innerText(), /这几次离开均未推进一轮/);
  const history = dialog.locator('details').filter({ has: page.getByText('回山时已有的请示', { exact: true }) });
  await history.locator('summary').click();
  assert.match(await history.innerText(), /钱多多请命下山历练/);
  const target = dialog.locator(`[data-return-event="${order.id}"]`);
  await target.click();
  await dialog.getByRole('heading', { name: order.hint }).waitFor();
  await button(dialog, '返回离线纪事').click();
  await target.click();
  await dialog.locator('[data-choice="0"]').click();
  await button(dialog, '返回离线纪事').click();
  await short.waitFor();
  assert.equal(await target.count(), 0);
  await history.locator('summary').click();
  assert.match(await history.innerText(), /钱多多请命下山历练/);
  await page.reload();
  await short.waitFor();
  assert.equal(await target.count(), 0);
  await button(dialog, '已阅，回山').click();
  await dialog.waitFor({ state: 'hidden' });
  const result = await exportSave(page);
  const traveller = result.disciples.find((d) => d.id === 'd4');
  assert.ok(traveller.state.awayUntil > result.tick);
  assert.ok(!result.events.some((e) => e.id === order.id));
  observed.petitionId = order.id;
  observed.disciple = traveller.name;
  observed.awayUntil = traveller.state.awayUntil;
  observed.originalReport = report;

  // A different original event remains queued when this petition expires on the next normal step.
  advance(w, 9);
  const other = w.events.find((e) => e.id === 'EV_A1@140');
  assert.ok(other && w.events.some((e) => e.id === order.id));
  await importSave(page, snapshot(w, Date.now(), report));
  await target.click();
  await dialog.getByRole('heading', { name: order.hint }).waitFor();
  await short.waitFor({ timeout: 20_000 });
  assert.equal(await target.count(), 0);
  await dialog.locator(`[data-return-event="${other.id}"]`).waitFor();
  const expired = await exportSave(page);
  assert.ok(expired.events.some((e) => e.id === other.id));
  assert.ok(!expired.events.some((e) => e.id === order.id));
  observed.expiredAtWorldTick = expired.tick;
  observed.untouchedPetitionId = other.id;
}
async function withdrawal(page, observed) {
  const w = await fixture(page, 42, 61);
  const name = '陆青崖';
  const candidate = getFoundationPreparation(w).candidates.find(
    (c) => c.name === name,
  );
  assert.equal(candidate.blocked, null);
  observed.fixture = { seed: w.rng.seed, tick: w.tick, name, xp: candidate.xp };
  await detail(page, name);
  const panel = section(page);
  await button(panel, '安排陆青崖备筑基').click();
  const cancel = button(panel, '撤回陆青崖的静修');
  await cancel.waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await preparation(page);
  await cancel.waitFor();
  observed.activeSurvivedReload = true;
  // One live step at the ordinary ten-second cadence.
  await panel.getByText(/已静修 [1-9]\d* 步/).waitFor({ timeout: 25000 });
  observed.afterPractice = await panel.innerText();
  await cancel.click();
  await panel.getByText(/掌门撤回了这次静修/).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await detail(page, name);
  observed.withdrawalReceipt = await panel
    .getByText(/掌门撤回了这次静修/)
    .innerText();
  const saved = await exportSave(page);
  const state = getFoundationPreparation(saved);
  assert.equal(state.active, null);
  assert.equal(state.last.discipleId, 'd0');
  assert.ok(state.last.practiceSteps >= 1);
  assert.ok(state.last.xp > state.last.startXp);
  observed.exportedReceipt = state.last;
  observed.offlineReturn = await readOfflineReturn(
    page,
    observed,
    /上次静修.*陆青崖.*掌门撤回/,
  );
}
async function petition(page, observed) {
  const w = await fixture(page, 42, 64);
  const panel = section(page);
  await preparation(page);
  await button(panel, '安排陆青崖备筑基').click();
  await button(panel, '撤回陆青崖的静修').waitFor();
  await speed(page, 12);
  await detail(page, '陆青崖');
  observed.fixture = { seed: w.rng.seed, tick: w.tick };
  observed.speedAfterStart = 12;
  const ready = panel.getByText(/修为已足，静修结束/);
  await ready.waitFor({ timeout: 30000 });
  observed.ready = await ready.innerText();
  const open = button(panel, '查看陆青崖的冲关请示');
  await open.waitFor({ timeout: 90000 });
  await open.click();
  const dialog = modal(page);
  const heading = dialog.getByRole('heading', { name: /陆青崖叩问筑基之关/ });
  await heading.waitFor();
  observed.originalPetition = await heading.innerText();
  observed.originalChoices = await dialog
    .locator('[data-choice]')
    .allInnerTexts();
  assert.ok(
    observed.originalChoices.some((option) => option.includes('赐三丹冲关')),
  );
  await dialog.getByRole('button', { name: /^强行冲关/ }).click();
  await button(dialog, '继续山中生活').waitFor();
  await detail(page, '陆青崖');
  observed.resolved = await panel.getByText(/冲关成功|冲关未成/).innerText();
  const saved = await exportSave(page);
  observed.exportedReceipt = getFoundationPreparation(saved).last;
  assert.match(observed.exportedReceipt.result, /冲关成功|冲关未成/);
  assert.equal(observed.exportedReceipt.petitionId, null);
}
async function furnace(page, observed) {
  const w = await fixture(page, 0, 50);
  observed.fixture = { seed: w.rng.seed, tick: w.tick };
  const dialog = modal(page);
  const panel = section(page);
  await affairs(page);
  await button(dialog, '承接山下药约').click();
  await button(dialog, '安排药约值炉').click();
  observed.candidates = [];
  for (const id of ['d0', 'd2']) {
    const actor = w.disciples.find((d) => d.id === id);
    const row = await dialog
      .locator(`[data-furnace-candidate="${id}"]`)
      .innerText();
    const place = activityPlace(actor);
    assert.ok(row.includes(place.message + ' · ' + actor.state.behavior));
    assert.ok(row.includes('手上差事余 ' + actor.state.stepsLeft + ' 步'));
    assert.ok(
      row.includes(
        '此人收炉时约 ' +
          Math.round(furnaceSuccessChance(actor) * 100) +
          '% 成丹',
      ),
    );
    observed.candidates.push(row);
  }
  await detail(page, '陆青崖');
  await button(panel, '安排陆青崖备筑基').click();
  await button(panel, '撤回陆青崖的静修').waitFor();
  await affairs(page);
  await button(dialog, '安排药约值炉').click();
  assert.ok(await button(dialog, '安排陆青崖值炉').isDisabled());
  observed.whilePreparing = await dialog
    .getByText(/陆青崖.*备筑基/)
    .innerText();
  await detail(page, '陆青崖');
  await button(panel, '撤回陆青崖的静修').click();
  await panel.getByText(/掌门撤回了这次静修/).waitFor();
  const openDuty = async () => {
    await affairs(page);
    await button(dialog, '安排药约值炉').click();
  };
  await openDuty();
  await button(dialog, '安排陆青崖值炉').click();
  await button(dialog, '撤下陆青崖').waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await openDuty();
  await button(dialog, '撤下陆青崖').waitFor();
  observed.assignedSurvivedReload = true;
  await detail(page, '陆青崖');
  assert.ok(await button(panel, '安排陆青崖备筑基').isDisabled());
  observed.whileAssigned = await panel
    .getByText(/陆青崖.*正在替药约值炉/)
    .innerText();
  await openDuty();
  await button(dialog, '撤下陆青崖').click();
  await button(dialog, '安排陆青崖值炉').waitFor();
  await button(dialog, '安排陆青崖值炉').click();
  await button(dialog, '撤下陆青崖').waitFor();
  await speed(page, 12);
  await affairs(page);
  await button(dialog, '查看值炉记录').click({ timeout: 80000 });
  const receipt = dialog.getByRole('listitem').filter({ hasText: '陆青崖' });
  observed.finished = await receipt.innerText();
  const saved = await exportSave(page);
  const order = saved.mountainAid.lastReceipt;
  const helper = order.duty.helpers.find((h) => h.id === 'd0');
  assert.ok(helper.workSteps > 0 && helper.batches > 0 && helper.pills > 0);
  assert.ok(observed.finished.includes('实际做工 ' + helper.workSteps + ' 步'));
  const totals = '收炉 ' + helper.batches + ' 次，成丹 ' + helper.pills + ' 枚';
  assert.ok(observed.finished.includes(totals));
  observed.offlineReturn = await readOfflineReturn(
    page,
    observed,
    /药约值炉.*陆青崖.*收炉/,
  );
  assert.ok(observed.offlineReturn.receipt.includes(totals));
  observed.order = {
    outcome: order.outcome,
    delivered: order.delivered,
    helper,
  };
}

async function failedBatch(page, observed) {
  const w = await fixture(page, 42, 40);
  observed.fixture = { seed: w.rng.seed, tick: w.tick };
  const dialog = modal(page);
  await affairs(page);
  await button(dialog, '承接山下药约').click();
  await button(dialog, '安排药约值炉').click();
  await button(dialog, '安排陆青崖值炉').click();
  await button(dialog, '撤下陆青崖').waitFor();
  await speed(page, 12);
  await affairs(page);
  await button(dialog, '查看值炉记录').click({ timeout: 80000 });
  observed.receipt = await dialog
    .getByRole('listitem')
    .filter({ hasText: '陆青崖' })
    .innerText();
  const saved = await exportSave(page);
  const order = saved.mountainAid.lastReceipt;
  observed.helper = order.duty.helpers.find((h) => h.id === 'd0');
  observed.failedTick = saved.disciples.find(
    (d) => d.id === observed.helper.id,
  ).flags.alchemyFailed;
  assert.ok(observed.helper.batches > observed.helper.pills);
  assert.ok(
    Number.isInteger(observed.failedTick) &&
      observed.failedTick > order.startedTick &&
      observed.failedTick <= order.finishedTick,
    '陆青崖须在这次药约内亲手炼坏一炉',
  );
  assert.ok(
    observed.receipt.includes(
      '收炉 ' +
        observed.helper.batches +
        ' 次，成丹 ' +
        observed.helper.pills +
        ' 枚',
    ),
  );
}

async function personalReceipts(page, observed) {
  const world = await fixture(page, 0, 328);
  observed.fixture = { seed: world.rng.seed, tick: world.tick };
  const panel = section(page);
  for (const name of ['钱多多', '温如玉']) {
    await detail(page, name);
    await button(panel, '安排' + name + '备筑基').click();
    await button(panel, '撤回' + name + '的静修').click();
    await panel.getByText(/掌门撤回了这次静修/).waitFor();
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await preparation(page);
  observed.sect = await panel.getByText(/^上次静修/).innerText();
  assert.match(observed.sect, /温如玉/);
  observed.individual = [];
  for (const name of ['钱多多', '温如玉']) {
    await detail(page, name);
    const receipt = await panel.getByText(/^上次静修/).innerText();
    assert.ok(receipt.includes(name));
    observed.individual.push({ name, receipt });
  }
  assert.equal(startFoundationPreparation(world, 'd4'), null);
  advance(world, 16);
  assert.equal(startFoundationPreparation(world, 'd6'), null);
  advance(world, 9);
  await importWorld(page, world);
  await detail(page, '钱多多');
  await button(panel, '查看钱多多的冲关请示').click();
  await modal(page)
    .getByRole('button', { name: /^赐三丹冲关/ })
    .click();
  await button(modal(page), '继续山中生活').waitFor();
  await detail(page, '钱多多');
  observed.olderPetitionResult = await panel.getByText(/冲关成功/).innerText();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await detail(page, '钱多多');
  assert.equal(
    await panel.getByText(/冲关成功/).innerText(),
    observed.olderPetitionResult,
  );
  await preparation(page);
  assert.match(await panel.getByText(/^上次静修/).innerText(), /温如玉/);
  await detail(page, '温如玉');
  observed.newerResult = await panel
    .getByText(/修为已足，静修结束/)
    .innerText();
}

async function apprenticeCourse(page, observed) {
  const dialog = modal(page);
  await detail(page, '林守拙');
  await button(dialog, '师徒同修').click();
  const teacher = dialog.getByRole('combobox', { name: '师父', exact: true });
  const pupil = dialog.getByRole('combobox', { name: '徒弟', exact: true });
  assert.equal(await teacher.inputValue(), 'd5');
  await pupil.selectOption({ label: '苏小禾' });
  const startStep = await page.locator('#season').textContent();
  assert.match(startStep, /^第 1 季 · 春 \/ 1 步$/);
  await page.waitForFunction(
    (before) => document.querySelector('#season').textContent !== before,
    startStep,
    { timeout: 25000 },
  );
  assert.equal(await pupil.inputValue(), 'd3');
  observed.draftSurvivedWorldStep = true;
  await pupil.selectOption({ label: '陆青崖' });
  await button(dialog, '安排同修').click();
  await button(dialog, '撤回本次同修').waitFor();
  observed.startedWall = new Date().toISOString();
  observed.initial = await dialog.innerText();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await detail(page, '陆青崖');
  await button(dialog, '师徒同修').click();
  await button(dialog, '撤回本次同修').waitFor();
  observed.firstReload = true;
  await dialog.getByText(/已同修 [1-5]\/6 课/).waitFor({ timeout: 300_000 });
  observed.inClass = await dialog.innerText();
  await dialog
    .getByText(/实修 6\/6 次.*六课已成/)
    .waitFor({ timeout: 320_000 });
  observed.graduatedWall = new Date().toISOString();
  observed.graduated = await dialog.innerText();
  assert.ok(await button(dialog, '让陆青崖使用守窍诀').isDisabled());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await affairs(page);
  await button(dialog, '师徒同修').click();
  await dialog.getByText(/实修 6\/6 次.*六课已成/).waitFor();
  const evidencePath =
    values.out && join(dirname(values.out), 'apprenticeship-1x-save.json');
  const saved = await exportSave(page, evidencePath);
  assert.equal(saved.rng.seed, 42);
  observed.normalGameExport = evidencePath;
  const view = getApprenticeship(saved);
  assert.equal(view.lineage.length, 1);
  assert.deepEqual(
    [view.last.teacherId, view.last.pupilId, view.last.lessons],
    ['d5', 'd0', 6],
  );
  assert.ok(
    saved.disciples
      .find((d) => d.id === 'd5')
      .relations.d0.tags.includes('徒弟'),
  );
  assert.ok(
    saved.disciples
      .find((d) => d.id === 'd0')
      .relations.d5.tags.includes('师父'),
  );
  observed.exported = {
    seed: saved.rng.seed,
    tick: saved.tick,
    course: view.last,
    lineage: view.lineage[0],
  };
}

async function apprenticeRecovery(page, observed) {
  const world = createWorld(99, loadData());
  assert.equal(startApprenticeship(world, 'd5', 'd0'), null);
  advance(world, 175);
  const before = getApprenticeship(world).lineage.find(
    (l) => l.pupilId === 'd0',
  );
  assert.equal(before.availableSteps, 4);
  await importWorld(page, world);
  await detail(page, '陆青崖');
  const dialog = modal(page);
  await button(dialog, '师徒同修').click();
  observed.available = await dialog.getByText(/当前能缩短 4 步/).innerText();
  await button(dialog, '让陆青崖使用守窍诀').click();
  await dialog.getByText(/已用守窍诀，伤期缩短 4 步/).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await detail(page, '林守拙');
  await button(dialog, '师徒同修').click();
  observed.afterReload = await dialog
    .getByText(/已用守窍诀，伤期缩短 4 步/)
    .innerText();
  assert.equal(await button(dialog, '让陆青崖使用守窍诀').count(), 0);
  const saved = await exportSave(page);
  const line = getApprenticeship(saved).lineage.find((l) => l.pupilId === 'd0');
  const injuryEnd = (w) =>
    w.disciples.find((d) => d.id === 'd0').state.injuredUntil;
  observed.proof = {
    seed: world.rng.seed,
    tick: world.tick,
    priorEnd: injuryEnd(world),
    nowEnd: injuryEnd(saved),
    usedTick: line.usedTick,
    shortenedSteps: line.shortenedSteps,
  };
  assert.equal(observed.proof.priorEnd - observed.proof.nowEnd, 4);
}

async function cultivationConflicts(page, observed) {
  const dialog = modal(page);
  const entries = [];
  async function check(policyName, ids, pattern) {
    await management(page);
    await button(dialog, '一季培养').click();
    const form = dialog.locator('#cultivation-start');
    const pupil = form.getByRole('combobox', { name: '弟子', exact: true });
    const policy = form.getByRole('combobox', { name: '方针', exact: true });
    const submit = button(form, '开始本季培养');
    for (const id of ids) {
      await pupil.selectOption(id);
      await policy.selectOption('精修');
      const reason = await form.locator('#cultivation-afford').innerText();
      assert.match(reason, pattern);
      assert.ok(await submit.isDisabled());
      await policy.selectOption('温养');
      assert.ok(await submit.isEnabled());
      entries.push({
        duty: policyName,
        discipleId: id,
        reason,
        careEnabled: true,
      });
    }
  }
  await fixture(page, 42, 91);
  await detail(page, '陆青崖');
  await button(section(page), '安排陆青崖备筑基').click();
  await button(section(page), '撤回陆青崖的静修').waitFor();
  await check('备筑基', ['d0'], /备筑基/);
  await fixture(page, 42, 91);
  await affairs(page);
  await button(dialog, '承接山下药约').click();
  await button(dialog, '安排药约值炉').click();
  await button(dialog, '安排陆青崖值炉').click();
  await button(dialog, '撤下陆青崖').waitFor();
  await check('药约值炉', ['d0'], /值炉/);
  await fixture(page, 42, 91);
  await detail(page, '陆青崖');
  await button(dialog, '师徒同修').click();
  await dialog
    .getByRole('combobox', { name: '师父', exact: true })
    .selectOption('d5');
  await dialog
    .getByRole('combobox', { name: '徒弟', exact: true })
    .selectOption('d0');
  await button(dialog, '安排同修').click();
  await button(dialog, '撤回本次同修').waitFor();
  await check('师徒同修', ['d5', 'd0'], /师徒同修/);
  await button(dialog, '开始本季培养').click();
  await dialog
    .getByText(/^正在培养陆青崖/)
    .first()
    .waitFor();
  observed.cases = entries;
  const w = await exportSave(page);
  assert.equal(w.cultivation.active.policy, '温养');
  assert.equal(w.cultivation.active.discipleId, 'd0');
  assert.equal(w.apprenticeship.active.pupilId, 'd0');
  observed.careAndCourseSaved = true;
}
async function cultivationRoster(page, observed) {
  const dialog = modal(page);
  const open = async () => {
    await management(page);
    await button(dialog, '一季培养').click();
  };
  const archived = createWorld(0, loadData());
  const runUntil = (tick) => {
    while (archived.tick < tick) {
      const elder = archived.events.find((e) => e.definitionId === 'EV_B2');
      if (elder) resolveEvent(archived, elder.id, 2);
      advance(archived, 1);
    }
  };
  runUntil(112);
  assert.equal(
    startSeasonCultivation(archived, 'd5', '精修', '金石开脉篇'),
    null,
  );
  runUntil(210);
  assert.equal(
    archived.disciples.find((d) => d.id === 'd5').remainingSeasons,
    0,
  );
  await importWorld(page, archived);
  await open();
  const decision = dialog.locator('[data-followup]');
  assert.equal(await decision.count(), 1);
  observed.memorial = await decision.innerText();
  assert.match(observed.memorial, /将本季培养记入旧册/);
  assert.doesNotMatch(await dialog.innerText(), /日常修行和炼丹照常进行/);
  await decision.click();
  await decision.waitFor({ state: 'hidden' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const filed = await exportSave(page);
  assert.equal(filed.cultivation.followup, undefined);
  assert.equal(filed.resources.pill, archived.resources.pill);
  observed.memorialPills = archived.resources.pill;
  const guest = await fixture(page, 4, 104);
  assert.equal(guest.cultivation.guestEvent.definitionId, 'EV_GST_02');
  await open();
  await dialog.locator('[data-guest-choice="1"]').click();
  const options = dialog.locator('[data-tutee]');
  await options.first().waitFor();
  observed.offered = await options.allInnerTexts();
  assert.deepEqual(
    observed.offered,
    guestTuteeCandidates(guest).map((d) => d.name),
  );
  assert.ok(!observed.offered.includes('叶听雨'));
  await options.first().click();
  await options.first().waitFor({ state: 'hidden' });
  observed.seed4Tutee = (await exportSave(page)).cultivation.guest.tutoredId;
  const returning = await fixture(page, 35, 102);
  assert.equal(returning.cultivation.guestEvent.definitionId, 'EV_GST_02');
  await open();
  await dialog.locator('[data-guest-choice="1"]').click();
  await options.first().waitFor();
  assert.equal(await dialog.locator('[data-tutee="d2"]').count(), 0);
  await speed(page, 12);
  await open();
  const returned = dialog.locator('[data-tutee="d2"]');
  await returned.waitFor({ timeout: 90_000 });
  observed.returned = await returned.innerText();
  assert.equal(observed.returned, '白芷');
  await returned.click();
  await returned.waitFor({ state: 'hidden' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const saved = await exportSave(page);
  assert.equal(saved.cultivation.guest.tutoredId, 'd2');
  observed.tutored = saved.cultivation.guest.tutoredId;
}
async function lineageBook(page, observed) {
  const supplied = values['lineage-save'];
  const world = supplied
    ? JSON.parse(await readFile(supplied, 'utf8')).world
    : createWorld(7, loadData());
  if (!supplied) {
    assert.equal(startApprenticeship(world, 'd5', 'd0'), null);
    advance(world, 206);
  }
  const pupilId = supplied ? 'd2' : 'd4';
  const pupilName = world.disciples.find((d) => d.id === pupilId).name;
  const original = getApprenticeship(world);
  assert.equal(original.lineage.length, 1);
  assert.equal(world.disciples.find((d) => d.id === 'd5').remainingSeasons, 0);
  observed.fixture = {
    seed: world.rng.seed,
    tick: world.tick,
    firstGraduation: original.lineage[0].learnedTick,
  };
  await importWorld(page, world);
  const dialog = modal(page);
  const shelf = dialog.getByRole('region', { name: '守窍诀师承' });
  const selectPupil = button(shelf, '由陆青崖择徒');
  const openBook = async () => {
    await management(page);
    await button(dialog, '传承录').click();
  };
  await openBook();
  observed.originalMemorial = await dialog.locator('#legacy').innerText();
  assert.match(observed.originalMemorial, /林守拙/);
  observed.firstLine = await shelf.getByRole('listitem').innerText();
  assert.match(observed.firstLine, /林守拙（已故） → 陆青崖（第 1 季出师）/);
  assert.equal(await button(shelf, '由林守拙择徒').count(), 0);
  await selectPupil.click();
  assert.equal(
    await dialog
      .getByRole('combobox', { name: '师父', exact: true })
      .inputValue(),
    'd0',
  );
  await button(dialog, '返回传承录').click();
  await selectPupil.click();
  await dialog
    .getByRole('combobox', { name: '徒弟', exact: true })
    .selectOption(pupilId);
  await button(dialog, '安排同修').click();
  await button(dialog, '撤回本次同修').waitFor();
  observed.startWall = new Date().toISOString();
  await button(dialog, '返回传承录').click();
  assert.equal(
    await shelf.getByRole('listitem').innerText(),
    observed.firstLine,
  );
  assert.equal(await selectPupil.count(), 0);
  const third = shelf.getByRole('listitem').filter({ hasText: pupilName });
  await third.waitFor({ timeout: 330_000 });
  observed.finishWall = new Date().toISOString();
  observed.threeGenerations = await third.innerText();
  assert.equal(await shelf.getByRole('listitem').count(), 1);
  assert.equal(await button(shelf, '由' + pupilName + '择徒').count(), 0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await openBook();
  assert.equal(await third.innerText(), observed.threeGenerations);
  const savePath =
    values.out &&
    join(dirname(values.out), 'apprenticeship-three-generations-save.json');
  const after = await exportSave(page, savePath);
  const lineage = getApprenticeship(after).lineage;
  assert.deepEqual(
    lineage.map((l) => [l.teacherId, l.pupilId]),
    [
      ['d5', 'd0'],
      ['d0', pupilId],
    ],
  );
  assert.ok(
    observed.threeGenerations.endsWith(
      ' → ' +
        pupilName +
        '（第 ' +
        Math.max(1, Math.ceil(lineage[1].learnedTick / 30)) +
        ' 季出师）',
    ),
  );
  observed.graduations = lineage.map((l) => ({
    teacher: l.teacherName,
    pupil: l.pupilName,
    tick: l.learnedTick,
  }));
  observed.save = savePath;
}
async function lineageSeasons(page, observed) {
  observed.lessons = [];
  for (const [seed, start, graduation, season] of [
    [9, 23, 29, 1],
    [0, 15, 30, 1],
    [10, 20, 31, 2],
  ]) {
    const w = createWorld(seed, loadData());
    advance(w, start);
    assert.equal(startApprenticeship(w, 'd5', 'd0'), null);
    advance(w, graduation - start);
    assert.equal(getApprenticeship(w).lineage[0].learnedTick, graduation);
    await importWorld(page, w);
    await management(page);
    const d = modal(page);
    await button(d, '传承录').click();
    const text = await d
      .getByRole('region', { name: '守窍诀师承' })
      .getByRole('listitem')
      .innerText();
    assert.ok(text.includes('陆青崖（第 ' + season + ' 季出师）'));
    observed.lessons.push({ seed, start, graduation, season, text });
  }
}
try {
  if (values.url) {
    const url = new URL(values.url);
    assert.ok(!url.searchParams.has('debug') && !url.searchParams.has('speed'));
    report.url = url.href;
  } else {
    dist = await mkdtemp(join(tmpdir(), 'xi-foundation-browser-'));
    const config = { root, logLevel: 'error', build: { outDir: dist } };
    await build(config);
    server = await preview({
      ...config,
      preview: { host: '127.0.0.1', port: 0 },
    });
    report.url = 'http://127.0.0.1:' + server.httpServer.address().port + '/';
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  report.chrome = browser.version();
  const cases = values['visit-samples']
    ? (await import('./visit-reservation-browser-cases.mjs')).visitReservationChecks({
        affairs, button, detail, exportSave, importWorld, modal, directory: values['visit-samples'],
      })
    : values['care-samples']
    ? (
        await import('./disciple-recovery-browser-cases.mjs')
      ).discipleRecoveryChecks({
        button,
        modal,
        detail,
        importWorld,
        exportSave,
        directory: values['care-samples'],
      })
    : values['tale-travel']
      ? (await import('./tale-travel-browser-cases.mjs')).taleTravelChecks({
          button,
          modal,
          management,
          importWorld,
          exportSave,
          detail,
        })
      : values['sword-book']
        ? (await import('./sword-book-browser-cases.mjs')).swordBookChecks({
            button,
            modal,
            management,
            fixture,
            importWorld,
            importSave,
            exportSave,
            speed,
            legacy: values.legacy,
          })
        : values.apprenticeship
          ? [
              ['fresh1xCourse', { width: 480, height: 320 }, apprenticeCourse],
              ['lineageBook', { width: 480, height: 320 }, lineageBook],
              ['lineageSeasons', { width: 480, height: 320 }, lineageSeasons],
              [
                'cultivationRoster',
                { width: 480, height: 320 },
                cultivationRoster,
              ],
              [
                'cultivationConflicts',
                { width: 480, height: 320 },
                cultivationConflicts,
              ],
              [
                'apprenticeRecovery',
                { width: 1100, height: 760 },
                apprenticeRecovery,
              ],
            ]
          : [
              ['withdrawal', { width: 480, height: 320 }, withdrawal],
              ['petition', { width: 1100, height: 760 }, petition],
              ['shortReturnPetition', { width: 1100, height: 760 }, shortReturnPetition],
              ['furnace', { width: 480, height: 320 }, furnace],
              ['failedBatch', { width: 1100, height: 760 }, failedBatch],
              [
                'personalReceipts',
                { width: 480, height: 320 },
                personalReceipts,
              ],
            ];
  const selected = values.only
    ? cases.filter(([name]) => name === values.only)
    : cases;
  assert.ok(selected.length, 'Unknown check name: ' + values.only);
  for (const [name, viewport, fn] of selected) {
    const observed = { viewport, pageErrors: [] };
    report.checks[name] = observed;
    const context = await browser.newContext({ viewport });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => observed.pageErrors.push(error.message));
      await page.goto(report.url, { waitUntil: 'domcontentloaded' });
      await fn(page, observed);
      assert.deepEqual(observed.pageErrors, []);
      observed.passed = true;
    } catch (error) {
      observed.error = error.stack;
      observed.passed = false;
      process.exitCode = 1;
    } finally {
      console.error(name, observed.passed ? 'passed' : observed.error);
      await context.close();
    }
  }
} catch (error) {
  report.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server?.close();
  if (dist) await rm(dist, { recursive: true, force: true });
  report.finishedAt = new Date().toISOString();
  const json = JSON.stringify(report, null, 2) + '\n';
  if (values.out) {
    await mkdir(dirname(values.out), { recursive: true });
    await writeFile(values.out, json);
  }
  console.log(json);
}
