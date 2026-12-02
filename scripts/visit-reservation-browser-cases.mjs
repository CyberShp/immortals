import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export function visitReservationChecks({
  affairs,
  button,
  detail,
  exportSave,
  importWorld,
  modal,
  directory,
}) {
  const earned = async (page) => {
    const { world } = JSON.parse(
      await readFile(join(directory, 's1.json'), 'utf8'),
    );
    await importWorld(page, world);
    await affairs(page);
    const dialog = modal(page);
    assert.ok(
      await dialog.getByRole('button', { name: /^为钱多多回诊/ }).isVisible(),
    );
    await button(dialog, '为门人预留回诊').click();
    assert.equal(await button(dialog, '为钱多多留回诊').count(), 0);
    await button(dialog, '为苏小禾留回诊').click();
    await button(dialog, '撤回苏小禾的候诊').waitFor();
  };
  async function withdraw(page, observed) {
    await earned(page);
    const dialog = modal(page);
    assert.equal(
      await dialog.getByRole('button', { name: /^为钱多多回诊/ }).count(),
      0,
    );
    await detail(page, '钱多多');
    observed.heldForOther = await dialog
      .getByRole('region', { name: '养伤' })
      .innerText();
    assert.match(observed.heldForOther, /留给苏小禾/);
    assert.equal(await button(dialog, '请医者为钱多多回诊').count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await affairs(page);
    await button(dialog, '撤回苏小禾的候诊').click();
    await dialog.getByRole('button', { name: /^为钱多多回诊/ }).click();
    const after = await exportSave(page);
    observed.treated = after.mountainAid.lastReceipt.visit;
    assert.equal(observed.treated.name, '钱多多');
    assert.equal(observed.treated.reservedTick, undefined);
    assert.equal(after.mountainAid.visitAvailable, false);
  }
  async function atNormalSpeed(page, observed) {
    await earned(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    const before = await exportSave(page);
    observed.reserved = before.mountainAid.reservation;
    assert.equal(observed.reserved?.discipleId, 'd3', '点名后的首次刷新须保留预约');
    observed.opened = new Date().toISOString();
    await detail(page, '苏小禾');
    const dialog = modal(page);
    await dialog.getByText(/医者正为苏小禾候诊/).waitFor();
    const care = dialog.getByRole('region', { name: '养伤' });
    await care.waitFor({ timeout: 95000 });
    observed.finished = new Date().toISOString();
    observed.care = await care.innerText();
    assert.match(observed.care, /余伤 30 步/);
    assert.match(observed.care, /守窍诀/);
    assert.equal(await button(care, '请医者为苏小禾回诊').count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    const after = await exportSave(page);
    observed.treated = after.mountainAid.lastReceipt.visit;
    assert.deepEqual(observed.treated, {
      discipleId: 'd3',
      name: '苏小禾',
      treatedTick: 313,
      shortenedSteps: 30,
      reservedTick: 307,
    });
    assert.equal(after.mountainAid.reservation, undefined);
    assert.equal(after.mountainAid.visitAvailable, false);
    assert.ok(
      !after.apprenticeship.lineage.find((x) => x.pupilId === 'd3').use,
    );
  }
  return [
    ['withdrawForCurrentPatient', { width: 480, height: 320 }, withdraw],
    ['namedVisitAt1x', { width: 1100, height: 760 }, atNormalSpeed],
  ];
}
