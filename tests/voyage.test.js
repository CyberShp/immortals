import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createVoyageClock,
  TICKS_PER_DAY,
  TICKS_PER_YEAR,
} from '../opening/voyage/clock.js';
import { createLastTableSession } from '../opening/voyage/last-table.js';
import {
  BRIDGE_SPAN,
  BRIDGE_START,
  cameraLayers,
  createBridgeCrossing,
  deckY,
  FAR_PARALLAX,
} from '../opening/voyage/bridge-view.js';

test('八刻余量：帮一轮登船余三刻；退票守锅误船且撤桌不复原', () => {
  const aboard = createLastTableSession(101);
  assert.equal(aboard.helpRound().accepted, true);
  assert.equal(aboard.getState().remainingKe, 4);
  assert.equal(aboard.getState().tablesCleared, 2);
  assert.equal(aboard.walkGangplank().accepted, true);
  assert.equal(aboard.getState().remainingKe, 3);
  assert.equal(aboard.getState().boarded, true);
  // 重复进入跳板不额外扣刻
  assert.equal(aboard.walkGangplank('dup-gangplank').accepted, true);
  assert.equal(aboard.getState().remainingKe, 3);

  const stay = createLastTableSession(102);
  assert.equal(stay.helpRound().accepted, true);
  assert.equal(stay.refundTicket().accepted, true);
  assert.equal(stay.getState().tablesCleared, 2);
  assert.equal(stay.getState().ticket, false);
  // 船延期不自动恢复已退船票
  assert.equal(stay.delayBoat().ticket, false);

  const dusk = createLastTableSession(103);
  assert.equal(dusk.refundTicket().accepted, true);
  assert.equal(dusk.getState().remainingKe, 6);
  assert.equal(dusk.tendStoveUntilDusk().accepted, true);
  assert.equal(dusk.getState().remainingKe, 0);
  assert.equal(dusk.getState().missedBoat, true);

  // 撤两桌送面后退票，不能再接灶守夜
  const clearedThenRefund = createLastTableSession(104);
  assert.equal(clearedThenRefund.helpRound().accepted, true);
  assert.equal(clearedThenRefund.refundTicket().accepted, true);
  const blocked = clearedThenRefund.tendStoveUntilDusk();
  assert.equal(blocked.accepted, false);
  assert.equal(blocked.reason, 'tables_already_cleared');
});

test('读信停表不耗时间，请求按 ID 幂等去重', () => {
  const a = createLastTableSession(7);
  const b = createLastTableSession(7);
  for (let i = 0; i < 10; i++) {
    a.readNotice();
    a.checkLedger();
  }
  b.readNotice();
  const r1 = a.helpRound('req-1');
  const r1Dup = a.helpRound('req-1');
  assert.equal(r1Dup.replayed, true);
  assert.equal(a.getState().remainingKe, 4);
  b.helpRound('req-1');
  assert.equal(a.getState().clock.worldTicks, b.getState().clock.worldTicks);
  assert.equal(a.getState().remainingKe, b.getState().remainingKe);
});

test('行功二十四年与半程停功的自然寿元消耗比为 1 比 12.5 且无浮点精度丢失', () => {
  const full = createVoyageClock({ seed: 1, cultivating: true });
  full.execute('c24', 24n * TICKS_PER_YEAR);
  assert.equal(full.inspect().naturalLifeSpent, TICKS_PER_YEAR.toString());

  const half = createVoyageClock({ seed: 1, cultivating: true });
  half.execute('c12', 12n * TICKS_PER_YEAR);
  half.setCultivating(false);
  half.execute('i12', 12n * TICKS_PER_YEAR);
  const expectedHalf = 12n * TICKS_PER_YEAR + TICKS_PER_DAY * 180n;
  assert.equal(half.inspect().naturalLifeSpent, expectedHalf.toString());

  const snap = half.snapshot();
  const restored = createVoyageClock({ seed: 9 });
  restored.restore(snap);
  assert.deepEqual(restored.inspect(), half.inspect());

  const tampered = JSON.parse(JSON.stringify(snap));
  tampered.data.worldTicks = '1';
  assert.throws(() => restored.restore(tampered), /checksum/);
});

test('断瀑险情中途存读档与连续推进结果一致，并区分听说与亲历', () => {
  const continuous = createLastTableSession(55);
  continuous.walkGangplank();
  continuous.enterHazardBrief();
  continuous.beginHazard();
  continuous.advanceHazard(120);
  continuous.takeLamp();
  continuous.advanceHazard(80);
  const midSnap = continuous.snapshot();

  continuous.raiseLamp();
  continuous.handLampToCrew();
  continuous.pickShoe();
  continuous.advanceHazard(400);
  continuous.weaveGrassDragon();

  const resumed = createLastTableSession(1);
  resumed.restore(midSnap);
  resumed.raiseLamp();
  resumed.handLampToCrew();
  resumed.pickShoe();
  resumed.advanceHazard(400);
  resumed.weaveGrassDragon();

  assert.deepEqual(resumed.getState().hazard, continuous.getState().hazard);
  assert.equal(resumed.getState().clock.worldTicks, continuous.getState().clock.worldTicks);
  assert.equal(resumed.projectRevisit().recognitionEvidenceCount, 1);

  // 留岸未交灶挪车导致面糊；存档后听阿澜讲述，读档无残留，轮回保留听说且非亲历
  const shore = createLastTableSession(66);
  shore.refundTicket();
  shore.tendStoveUntilDusk();
  shore.enterHazardBrief();
  shore.beginHazard();
  const move = shore.playerMoveCart();
  assert.equal(move.noodlesBurned, true);
  assert.equal(shore.projectRevisit().noodlesBurned, true);
  shore.finishHazard();

  const goodShore = createLastTableSession(67);
  goodShore.refundTicket();
  goodShore.tendStoveUntilDusk();
  goodShore.enterHazardBrief();
  goodShore.beginHazard();
  goodShore.handoverStove('helper');
  const goodMove = goodShore.playerMoveCart();
  assert.equal(goodMove.noodlesBurned, false);
  assert.equal(goodShore.projectRevisit().tendedStoveGood, true);
  assert.equal(goodShore.projectRevisit().noodlesBurned, false);

  const beforeStory = shore.snapshot();
  shore.hearAlanStory();
  assert.equal(shore.projectRevisit().heardFromAlanOnly, true);
  const afterStory = shore.snapshot();

  shore.restore(beforeStory);
  assert.equal(shore.getState().records.heardFromAlan, false);

  shore.restore(afterStory);
  const nextLife = shore.reincarnate();
  assert.equal(nextLife.records.heardFromAlan, true);
  assert.equal(nextLife.records.witnessedAboard, false);
});

test('村南吊桥 D↔B 切镜保留包袱状态、零额外扣时、19% 视差与脚夫避让', () => {
  const bridge = createBridgeCrossing();
  const start = bridge.enterFromD(
    { age: 15, packedBag: true, look: { hair: 0 }, worldTicks: '54000' },
    'north',
  );
  assert.equal(start.x, BRIDGE_START);
  assert.equal(start.y, deckY(BRIDGE_START));
  assert.equal(start.actor.packedBag, true);

  const layer0 = cameraLayers(0);
  const layer1 = cameraLayers(1);
  const fgShift = layer1.foreground.tx - layer0.foreground.tx;
  const farShift = layer1.farMountains.tx - layer0.farMountains.tx;
  assert.ok(Math.abs(farShift / fgShift - FAR_PARALLAX) < 1e-9);

  // 迎面接近脚夫触发停步与让道
  let yielded = false;
  for (let i = 0; i < 60; i++) {
    bridge.move(1, 0.1);
    const info = bridge.stepTraffic(0.1);
    if (info.waitLeft > 0 || info.steppedAside) yielded = true;
  }
  assert.equal(yielded, true);

  // 折返回北端
  bridge.setTargetX(BRIDGE_START);
  for (let i = 0; i < 80; i++) bridge.move(0, 0.1);
  const ret = bridge.exitToD();
  assert.equal(ret.returnedToEntry, true);
  assert.equal(ret.extraCostTicks, '0');
  assert.equal(ret.actor.packedBag, true);
  assert.equal(ret.actor.worldTicks, '54000');

  // 走通到南端出口
  bridge.enterFromD({ age: 15, packedBag: true, worldTicks: '54000' }, 'north');
  bridge.setTargetX(BRIDGE_START + BRIDGE_SPAN);
  for (let i = 0; i < 80; i++) bridge.move(0, 0.1);
  const out = bridge.exitToD();
  assert.equal(out.exitSide, 'south');
  assert.equal(out.returnedToEntry, false);
  assert.equal(out.extraCostTicks, '0');
});

test('自定义险情步数（二十秒 1200 步）与实机 UI 文案字数预算', async () => {
  const s = createLastTableSession(88, { hazardSteps: 1200 });
  assert.equal(s.getState().hazard.remainingSteps, 1200);
  s.walkGangplank();
  s.enterHazardBrief();
  s.beginHazard();
  s.advanceHazard(600);
  assert.equal(s.getState().hazard.remainingSteps, 600);
  assert.equal(s.getState().hazard.resolved, false);
  s.advanceHazard(600);
  assert.equal(s.getState().hazard.remainingSteps, 0);
  assert.equal(s.getState().hazard.resolved, true);

  const fs = await import('node:fs');
  const bridgeSrc = fs.readFileSync(
    new URL('../opening/voyage/bridge-stage.js', import.meta.url),
    'utf8',
  );
  const playSrc = fs.readFileSync(
    new URL('../opening/voyage/last-table-play.js', import.meta.url),
    'utf8',
  );
  for (const [label, src] of [
    ['bridge-stage.js', bridgeSrc],
    ['last-table-play.js', playSrc],
  ]) {
    assert.ok(!/import\s*\(/.test(src), `Dynamic import forbidden in ${label}`);
  }
  const buttonsMatch = playSrc.match(/buttons:\s*\[([\s\S]*?)\],/);
  assert.ok(buttonsMatch, 'VOYAGE_UI_LABELS.buttons missing');
  for (const m of buttonsMatch[1].matchAll(/'([^']+)'/g)) {
    assert.ok([...m[1]].length <= 6, `Button label > 6 chars: ${m[1]}`);
  }
  const notesMatch = playSrc.match(/notes:\s*\[([\s\S]*?)\],/);
  assert.ok(notesMatch, 'VOYAGE_UI_LABELS.notes missing');
  for (const m of notesMatch[1].matchAll(/'([^']+)'/g)) {
    assert.ok([...m[1]].length <= 25, `Note > 25 chars: ${m[1]}`);
  }
});
