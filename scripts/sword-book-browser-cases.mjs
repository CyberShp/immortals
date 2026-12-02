import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  createWorld,
  advance,
  resolveEvent,
  isStoryCast,
} from '../src/sim/world.ts';
import { getSwordBookClosure } from '../src/sim/sword-book.ts';
import { loadData } from '../src/sim/data.ts';

export function swordBookChecks({
  button,
  modal,
  management,
  fixture,
  importWorld,
  importSave,
  exportSave,
  speed,
  legacy,
}) {
  async function openJourney(page) {
    await management(page);
    await button(modal(page), '修行手札').click();
    await modal(page).getByRole('heading', { name: '山门近况' }).waitFor();
  }
  const protection = (w, ids) =>
    ids.map((id) =>
      isStoryCast(
        w,
        w.disciples.find((d) => d.id === id),
      ),
    );
  async function branch(page, observed) {
    const w = await fixture(page, 4, 1);
    const dialog = modal(page);
    const conflict = w.events.find((e) => e.definitionId === 'EV_A1');
    assert.ok(conflict);
    await management(page);
    await button(dialog, '纪事').click();
    await dialog
      .locator('[data-event]')
      .filter({ hasText: conflict.hint })
      .click();
    await dialog.getByRole('button', { name: /^当众调解/ }).click();
    await button(dialog, '继续山中生活').waitFor();
    await speed(page, 12);
    await openJourney(page);
    const review = button(dialog, '查看缘由');
    await review.click();
    const confirm = button(dialog, '确认就此揭过');
    assert.ok(await confirm.isDisabled());
    observed.reason = await dialog.innerText();
    await dialog
      .getByRole('button', {
        name: '确认就此揭过',
        exact: true,
        disabled: false,
      })
      .waitFor({ timeout: 170_000 });
    await button(dialog, '返回，继续等候').click();
    await review.waitFor();
    const checkpoint = await exportSave(page);
    assert.equal(checkpoint.swordBookClosure, undefined);
    const initial = getSwordBookClosure(checkpoint);
    assert.ok(initial && !initial.blocked);
    const ids = [initial.firstId, initial.secondId];
    observed.checkpoint = {
      tick: checkpoint.tick,
      actors: [initial.firstName, initial.secondName],
      protected: protection(checkpoint, ids),
    };
    assert.deepEqual(observed.checkpoint.protected, [true, true]);
    await importWorld(page, checkpoint);
    await openJourney(page);
    await review.click();
    await button(dialog, '返回，继续等候').click();
    const display = await page.locator('#season').textContent();
    await page.waitForFunction(
      (s) => document.querySelector('#season').textContent !== s,
      display,
      { timeout: 20_000 },
    );
    const waited = await exportSave(page);
    assert.equal(waited.swordBookClosure, undefined);
    assert.deepEqual(protection(waited, ids), [true, true]);
    observed.waited = { tick: waited.tick, stillOpen: true };
    await speed(page, 1);
    await importWorld(page, checkpoint);
    await openJourney(page);
    await review.click();
    await confirm.click();
    await dialog.getByRole('heading', { name: '剑与书 · 就此揭过' }).waitFor();
    const article = dialog.getByRole('article', { name: '剑与书' });
    observed.receipt = await article.innerText();
    assert.equal(await review.count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await openJourney(page);
    assert.equal(await article.innerText(), observed.receipt);
    const saved = await exportSave(page);
    observed.signed = {
      ...saved.swordBookClosure,
      protected: protection(saved, ids),
    };
    assert.deepEqual(observed.signed.protected, [false, true]);
    assert.deepEqual(
      [saved.swordBookClosure.firstId, saved.swordBookClosure.secondId],
      ids,
    );
    assert.equal(
      saved.logs.filter((line) => line.includes('口角就此揭过')).length,
      1,
    );
  }
  async function historical(page, observed) {
    assert.ok(
      legacy,
      'Provide a version 2 save with a settled A1 argument and an unlocked story report using --legacy.',
    );
    const saved = JSON.parse(await readFile(legacy, 'utf8'));
    assert.equal(saved.version, 2);
    // Keep the historical world and its schema intact; this check concerns its migration, not offline accrual.
    const priorTime = saved.lastSeen;
    await importSave(page, { ...saved, lastSeen: Date.now() });
    await openJourney(page);
    const dialog = modal(page);
    await button(dialog, '查看缘由').click();
    await button(dialog, '确认就此揭过').click();
    await dialog.getByRole('heading', { name: '剑与书 · 就此揭过' }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await management(page);
    await button(dialog, '设置/存档').click();
    await button(dialog, '本局故事回顾').click();
    observed.report = await dialog
      .getByText('剑与书：就此揭过', { exact: true })
      .innerText();
    const current = await exportSave(page);
    observed.migrated = {
      version: saved.version,
      tick: saved.world.tick,
      sourceLastSeen: priorTime,
      closure: current.swordBookClosure,
    };
    assert.equal(current.swordBookClosure.firstName, '陆青崖');
    assert.equal(current.swordBookClosure.secondName, '沈墨');
    // A different natural branch has already received its duel petition.
    const duel = createWorld(0, loadData());
    while (
      !duel.events.some((e) => e.definitionId === 'EV_A1') &&
      duel.tick < 600
    )
      advance(duel, 1);
    const argument = duel.events.find((e) => e.definitionId === 'EV_A1');
    assert.ok(argument && resolveEvent(duel, argument.id, 0));
    while (
      !duel.events.some((e) => e.definitionId === 'EV_A2') &&
      duel.tick < 850
    )
      advance(duel, 1);
    const petition = duel.events.find((e) => e.definitionId === 'EV_A2');
    assert.ok(petition);
    await importWorld(page, duel);
    await openJourney(page);
    assert.equal(await button(dialog, '查看缘由').count(), 0);
    observed.originalTrack = await dialog
      .getByText(/^剑与书 · 已发生/)
      .innerText();
    await management(page);
    await button(dialog, '纪事').click();
    await dialog
      .locator('[data-event]')
      .filter({ hasText: petition.hint })
      .click();
    observed.duel = await dialog
      .getByRole('heading', { name: new RegExp(petition.hint) })
      .innerText();
  }
  return [
    ['matchedChoices', { width: 480, height: 320 }, branch],
    ['legacyAndDuel', { width: 1100, height: 760 }, historical],
  ];
}
