import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getApprenticeship } from '../src/sim/apprenticeship.ts';
import { mountainAidView } from '../src/sim/mountain-aid.ts';

const su = '苏小禾';
const bai = '白芷';
const role = (w, name) => w.disciples.find((d) => d.name === name);
function savedState(w) {
  const record = getApprenticeship(w).lineage.find(
    (entry) => entry.pupilId === 'd3',
  );
  const clinic = mountainAidView(w);
  return {
    seed: w.rng.seed,
    tick: w.tick,
    su: Math.max(0, role(w, su).state.injuredUntil - w.tick),
    bai: Math.max(0, role(w, bai).state.injuredUntil - w.tick),
    trainedBy: record.teacherName,
    breathingUsed: record.usedTick !== null,
    shortenedByBreathing: record.shortenedSteps,
    visitAvailable: clinic.visitAvailable,
    visit: clinic.lastReceipt.visit ?? null,
  };
}
export function discipleRecoveryChecks({
  button,
  modal,
  detail,
  importWorld,
  exportSave,
  directory,
}) {
  const region = (page) => modal(page).getByRole('region', { name: '养伤' });
  const breathing = (page) => button(region(page), '让苏小禾使用守窍诀');
  const visit = (page, name) =>
    button(region(page), '请医者为' + name + '回诊');
  async function source(band) {
    return JSON.parse(
      await readFile(join(directory, 'sample-' + band + '.json'), 'utf8'),
    ).world;
  }
  async function restored(page) {
    await page.reload({ waitUntil: 'domcontentloaded' });
    return savedState(await exportSave(page));
  }
  async function short(page, observed) {
    const w = await source('upTo10');
    observed.before = savedState(w);
    assert.equal(observed.before.su, 10);
    assert.equal(observed.before.bai, 22);
    for (const treatment of ['breathing', 'visit']) {
      await importWorld(page, w);
      await detail(page, su);
      const block = region(page);
      const text = await block.innerText();
      assert.ok(text.includes('林守拙亲授'));
      assert.match(text, /本人一生一次/);
      assert.match(text, /全宗共用/);
      assert.equal(text.match(/可缩短 10 步/g)?.length, 2);
      await (
        treatment === 'breathing' ? breathing(page) : visit(page, su)
      ).click();
      await modal(page)
        .getByRole('status')
        .filter({ hasText: '苏小禾已痊愈' })
        .waitFor();
      assert.equal(await block.count(), 0);
      const after = await restored(page);
      assert.equal(after.su, 0);
      assert.equal(after.bai, 22);
      assert.equal(after.breathingUsed, treatment === 'breathing');
      assert.equal(after.visitAvailable, treatment === 'breathing');
      assert.equal(
        after.visit?.name ?? null,
        treatment === 'visit' ? su : null,
      );
      observed[treatment] = { text, after };
      await detail(page, bai);
      assert.equal(
        await region(page).getByRole('button').count(),
        treatment === 'breathing' ? 1 : 0,
      );
      if (treatment === 'breathing') {
        assert.ok((await region(page).innerText()).includes('可缩短 22 步'));
        await visit(page, bai).click();
        await modal(page)
          .getByRole('status')
          .filter({ hasText: '白芷已痊愈' })
          .waitFor();
        const other = await restored(page);
        assert.equal(other.bai, 0);
        assert.equal(other.visit.name, bai);
        assert.equal(other.visit.shortenedSteps, 22);
        observed[treatment].secondPatient = other;
      }
    }
  }
  async function long(page, observed) {
    const w = await source('41plus');
    observed.before = savedState(w);
    assert.equal(observed.before.su, 60);
    for (const treatment of ['breathing', 'visit']) {
      await importWorld(page, w);
      await detail(page, su);
      const block = region(page);
      const text = await block.innerText();
      assert.match(text, /林守拙亲授，本次可缩短 10 步/);
      assert.match(text, /本次可缩短 30 步。用去全宗/);
      const first =
        treatment === 'breathing' ? breathing(page) : visit(page, su);
      const next =
        treatment === 'breathing' ? visit(page, su) : breathing(page);
      await first.click();
      await first.waitFor({ state: 'hidden' });
      const left = treatment === 'breathing' ? 50 : 30;
      assert.ok((await block.innerText()).includes('余伤 ' + left + ' 步'));
      assert.equal(await block.getByRole('button').count(), 1);
      await next.click();
      await next.waitFor({ state: 'hidden' });
      assert.ok((await block.innerText()).includes('余伤 20 步'));
      assert.equal(await block.getByRole('button').count(), 0);
      const after = await restored(page);
      assert.equal(after.su, 20);
      assert.equal(after.shortenedByBreathing, 10);
      assert.equal(after.visit.name, su);
      assert.equal(after.visit.shortenedSteps, 30);
      observed[treatment] = { firstResult: left, after };
    }
  }
  async function adventure(page, observed) {
    const w = await source('adventure');
    await importWorld(page, w);
    const healthy = w.disciples.find(
      (d) =>
        d.remainingSeasons > 0 &&
        !d.state.awayUntil &&
        d.state.injuredUntil <= w.tick,
    );
    assert.ok(healthy);
    await detail(page, healthy.name);
    assert.equal(await region(page).count(), 0);
    await detail(page, su);
    const block = region(page);
    observed.text = await block.innerText();
    assert.equal(await block.getByRole('button').count(), 1);
    assert.equal(await breathing(page).count(), 0);
    await visit(page, su).click();
    await visit(page, su).waitFor({ state: 'hidden' });
    observed.after = await restored(page);
    assert.equal(observed.after.su, 30);
    assert.equal(observed.after.breathingUsed, false);
    assert.equal(observed.after.visit.name, su);
  }
  return [
    ['shortTwoPatients', { width: 480, height: 320 }, short],
    ['longTwoTreatments', { width: 480, height: 320 }, long],
    ['adventureVisitOnly', { width: 1040, height: 710 }, adventure],
  ];
}
