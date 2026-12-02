import assert from 'node:assert/strict';
import { loadData } from '../src/sim/data.ts';
import { advance, createWorld, step } from '../src/sim/world.ts';
import { getSectTales } from '../src/sim/sect-tales.ts';

const romance = {
  id: 'romance',
  title: '借我一声潮',
  name: '钱多多',
  disciple: 'd4',
  seed: 15,
  tick: 72,
};
const vengeance = {
  id: 'vengeance',
  title: '提前一夜的讣帖',
  name: '白芷',
  disciple: 'd2',
  seed: 9,
  tick: 95,
};
const naturalWorld = (seed, tick) => {
  const world = createWorld(seed, loadData());
  advance(world, tick);
  return world;
};
const actor = (world, character) =>
  world.disciples.find((d) => d.id === character.disciple);
const petition = (world, character, definition) =>
  world.events.find(
    (e) => e.definitionId === definition && e.roles.A === character.disciple,
  );

export function taleTravelChecks({
  button,
  modal,
  management,
  importWorld,
  exportSave,
  detail,
}) {
  async function openTale(page, character) {
    const d = modal(page);
    if (character.id === 'romance') {
      await detail(page, character.name);
      await button(d, '查看《' + character.title + '》').click();
    } else {
      await management(page);
      await button(d, '宗门事务').click();
      await button(d, '山门长卷').click();
      await button(d, character.title).click();
    }
    await d
      .getByRole('heading', { name: character.title, exact: true })
      .waitFor();
  }
  async function chooseOriginal(page, character, event, choice) {
    const d = modal(page);
    const phase = event.definitionId === 'EV_ADV_01' ? '下山请示' : '回山纪事';
    const open = button(d, '查看' + character.name + '的' + phase);
    await open.click();
    await d.getByRole('heading', { name: event.hint }).waitFor();
    await button(d, '返回本卷').click();
    await d.getByRole('heading', { name: character.title }).waitFor();
    await open.click();
    const index = event.options.indexOf(choice);
    assert.ok(index >= 0);
    const original = d.locator('[data-choice="' + index + '"]');
    assert.ok((await original.innerText()).includes(choice));
    await original.click();
    await d.getByRole('heading', { name: choice, exact: true }).waitFor();
    await button(d, '返回本卷').click();
    await d
      .getByRole('heading', { name: character.title, exact: true })
      .waitFor();
  }
  function travel(character, returnChoice) {
    return async function run(page, observed) {
      const initial = naturalWorld(character.seed, character.tick);
      const departure = petition(initial, character, 'EV_ADV_01');
      assert.ok(departure);
      for (const decision of ['再练练', '准行']) {
        await importWorld(page, initial);
        await openTale(page, character);
        await chooseOriginal(page, character, departure, decision);
        const receipt = await modal(page).innerText();
        const saved = await exportSave(page);
        const until = actor(saved, character).state.awayUntil;
        assert.ok(
          saved.logs.some((line) =>
            line.includes(departure.hint + '：' + decision),
          ),
        );
        assert.equal(petition(saved, character, 'EV_ADV_01'), undefined);
        observed[decision] = { tick: saved.tick, until, receipt };
        if (decision === '再练练') {
          assert.equal(until, 0);
          continue;
        }
        assert.equal(until, saved.flags['done:EV_ADV_01'] + 30);
        assert.ok(receipt.includes(character.name));
        // Use the actual departing export and the ordinary simulation through one step
        // before its real return card. The last step runs in the visible 1x game.
        const probe = structuredClone(saved);
        while (
          !petition(probe, character, 'EV_ADV_02') &&
          probe.tick < saved.tick + 300
        )
          step(probe);
        const arrival = petition(probe, character, 'EV_ADV_02');
        assert.ok(arrival);
        const before = structuredClone(saved);
        advance(before, probe.tick - saved.tick - 1);
        assert.ok(before.tick >= until - 1);
        assert.equal(petition(before, character, 'EV_ADV_02'), undefined);
        await importWorld(page, before);
        await openTale(page, character);
        const d = modal(page);
        const returnButton = button(d, '查看' + character.name + '的回山纪事');
        const waiting = await d.innerText();
        assert.equal(await returnButton.count(), 0);
        const waitSince = Date.now();
        await returnButton.waitFor({ timeout: 18_000 });
        observed.return = {
          from: before.tick,
          at: probe.tick,
          due: until,
          waitedMs: Date.now() - waitSince,
          waiting,
        };
        await chooseOriginal(page, character, arrival, returnChoice);
        const sameTale = await d.innerText();
        await page.reload({ waitUntil: 'domcontentloaded' });
        const restored = await exportSave(page);
        assert.equal(actor(restored, character).state.awayUntil, 0);
        assert.equal(petition(restored, character, 'EV_ADV_02'), undefined);
        const log = restored.logs.find((item) =>
          item.includes(arrival.hint + '：' + returnChoice),
        );
        assert.ok(log);
        const snapshot = getSectTales(restored).find(
          (tale) => tale.id === character.id,
        );
        assert.ok(snapshot && sameTale.includes(snapshot.title));
        Object.assign(observed.return, {
          decision: returnChoice,
          sameTale,
          log,
          restoredTick: restored.tick,
          restoredStatus: snapshot.status,
        });
      }
    };
  }
  async function otherActors(page, observed) {
    observed.samples = [];
    for (const [character, other, seed, tick] of [
      [romance, vengeance, 9, 140],
      [vengeance, romance, 15, 168],
    ]) {
      const w = naturalWorld(seed, tick);
      const unrelated = petition(w, other, 'EV_ADV_02');
      assert.ok(unrelated);
      assert.equal(petition(w, character, 'EV_ADV_02'), undefined);
      const remaining = actor(w, character).state.awayUntil - w.tick;
      assert.ok(remaining > 0);
      await importWorld(page, w);
      await openTale(page, character);
      const d = modal(page);
      const text = await d.innerText();
      assert.equal(
        await d.getByRole('button', { name: /的回山纪事$/ }).count(),
        0,
      );
      assert.ok(
        text.includes(character.name) && text.includes(String(remaining)),
      );
      observed.samples.push({
        seed,
        tick,
        name: character.name,
        remaining,
        unrelated: unrelated.hint,
        text,
      });
    }
  }
  return [
    ['romanceTravel', { width: 480, height: 320 }, travel(romance, '直接入库')],
    [
      'vengeanceTravel',
      { width: 1040, height: 710 },
      travel(vengeance, '设宴接风'),
    ],
    ['otherActors', { width: 480, height: 320 }, otherActors],
  ];
}
