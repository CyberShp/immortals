// 《最后一桌》首航 8 刻抉择与断瀑同源救险纯状态机。
// 依据《模拟仙府-游戏技术设计》第三节与《时间与存档技术附录》第 3.3、6 节。
import { createVoyageClock, TICKS_PER_KE } from './clock.js';

const TOTAL_INITIAL_KE = 8;
const DEFAULT_HAZARD_STEPS = 600; // 10 秒实时险情窗口（60 步/秒）

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createLastTableSession(
  seed = 49,
  { hazardSteps = DEFAULT_HAZARD_STEPS } = {},
) {
  const clock = createVoyageClock({ seed });
  let reqSeq = 0;
  const nextReq = (prefix) => `${prefix}#${++reqSeq}`;
  const initialHazardSteps = Number.isInteger(hazardSteps) && hazardSteps > 0
    ? hazardSteps
    : DEFAULT_HAZARD_STEPS;

  let model = {
    lifeId: 1,
    remainingKe: TOTAL_INITIAL_KE,
    departureKe: TOTAL_INITIAL_KE,
    ticket: true,
    baggage: true,
    boarded: false,
    missedBoat: false,
    boatDelayed: false,
    stoveKeeper: 'mancang', // 'mancang' | 'player' | 'helper'
    tablesCleared: 0,
    knowsBackroomWage: false,
    readNoticeCount: 0,
    readLedgerCount: 0,
    checkedBoatTime: false,
    watchedDeparture: false,
    // 断瀑同源救险状态
    hazard: {
      id: 'first-voyage-falls',
      remainingSteps: initialHazardSteps,
      lampHolder: 'none', // 'none' | 'player' | 'crew'
      lampRaised: false,
      bubblesReplied: false,
      shoePicked: false,
      shoeLost: false,
      farShoalLanding: false,
      cartCleared: false,
      noodlesBurned: false,
      resolved: false,
    },
    // 亲历与听说严格分开记录
    records: {
      grassDragonOrigin: null, // 同源编号：错话与编法不可拆成两项独立相认证据
      nightFerryQuote: false,
      learnedSubmergedSteps: false,
      witnessedAboard: false,
      heardFromAlan: false,
    },
    // 轮回保留的记忆与知识（不含当世实物、船票或职位）
    soulMemories: {
      heardFromAlan: false,
      grassDragonOrigin: null,
      learnedSubmergedSteps: false,
    },
  };

  function spendKe(ke, requestId, effectFn, opts) {
    return clock.execute(
      requestId,
      BigInt(ke) * TICKS_PER_KE,
      () => {
        if (model.remainingKe < ke) {
          return { accepted: false, reason: 'not_enough_ke' };
        }
        const res = effectFn ? effectFn() : null;
        if (res && res.accepted === false) return res;
        model.remainingKe -= ke;
        return res ?? { remainingKe: model.remainingKe };
      },
      opts,
    );
  }

  // ── 自由观察（停表，0 刻） ───────────────────────────────────────────────

  const readNotice = () =>
    clock.observe(() => {
      model.readNoticeCount += 1;
      return { notice: '申初收板，余八刻。', remainingKe: model.remainingKe };
    });

  const checkLedger = () =>
    clock.observe(() => {
      model.readLedgerCount += 1;
      return { note: '灶台账页记载两桌未撤，白印尚新。' };
    });

  const askMancang = () =>
    clock.observe(() => {
      if (model.boarded) return { accepted: false, reason: 'already_boarded' };
      model.knowsBackroomWage = true;
      return { accepted: true, knowsBackroomWage: true };
    });

  const askBoatman = () =>
    clock.observe(() => {
      model.checkedBoatTime = true;
      return { departureKe: model.departureKe, remainingKe: model.remainingKe };
    });

  // ── 主干抉择（扣刻） ─────────────────────────────────────────────────────

  function helpRound(requestId = nextReq('help-round')) {
    return spendKe(4, requestId, () => {
      if (model.boarded || !model.ticket) {
        return { accepted: false, reason: 'cannot_help_now' };
      }
      if (model.tablesCleared >= 2) {
        return { accepted: false, reason: 'already_cleared' };
      }
      model.tablesCleared = 2;
      return { tablesCleared: 2, remainingKe: model.remainingKe - 4 };
    });
  }

  function refundTicket(requestId = nextReq('refund-ticket')) {
    return spendKe(2, requestId, () => {
      if (model.boarded) {
        return { accepted: false, reason: 'already_boarded' };
      }
      if (!model.ticket) {
        return { accepted: false, reason: 'no_ticket' };
      }
      model.ticket = false;
      return {
        ticket: false,
        tablesCleared: model.tablesCleared,
        remainingKe: model.remainingKe - 2,
      };
    });
  }

  function delayBoat() {
    if (model.boarded) return { accepted: false, reason: 'already_boarded' };
    model.boatDelayed = true;
    model.departureKe += 2;
    // 退票不会因船延期自动复原。
    return {
      accepted: true,
      boatDelayed: true,
      ticket: model.ticket,
      departureKe: model.departureKe,
    };
  }

  function walkGangplank(requestId = nextReq('walk-gangplank')) {
    if (model.boarded) {
      return { accepted: true, boarded: true, replayed: true };
    }
    if (!model.ticket) {
      return { accepted: false, reason: 'no_ticket' };
    }
    if (model.remainingKe < 1) {
      model.missedBoat = true;
      return { accepted: false, reason: 'missed_boat' };
    }
    return spendKe(
      1,
      requestId,
      () => {
        model.boarded = true;
        return { boarded: true, remainingKe: model.remainingKe - 1 };
      },
      { onceKey: 'gangplank-crossing' },
    );
  }

  function tendStoveUntilDusk(requestId = nextReq('tend-stove')) {
    if (model.boarded) {
      return { accepted: false, reason: 'already_boarded' };
    }
    const cost = Math.min(6, model.remainingKe);
    if (cost <= 0) return { accepted: false, reason: 'no_time_left' };
    return spendKe(cost, requestId, () => {
      if (model.tablesCleared > 0) {
        return { accepted: false, reason: 'tables_already_cleared' };
      }
      model.stoveKeeper = 'player';
      model.missedBoat = true;
      return {
        stoveKeeper: 'player',
        missedBoat: true,
        remainingKe: model.remainingKe - cost,
      };
    });
  }

  function watchDeparture() {
    return clock.observe(() => {
      if (model.boarded) return { accepted: false, reason: 'already_boarded' };
      model.watchedDeparture = true;
      return { accepted: true, watchedDeparture: true };
    });
  }

  // ── 断瀑同源救险（险情提示 -> 确认开始 -> 固定步实时推进） ────────────────

  function enterHazardBrief() {
    return clock.enterHazardBrief();
  }

  function beginHazard() {
    return clock.beginHazard();
  }

  function advanceHazard(steps = 1) {
    return clock.stepHazard(steps, () => {
      if (model.hazard.resolved) return;
      model.hazard.remainingSteps = Math.max(
        0,
        model.hazard.remainingSteps - 1,
      );
      if (model.hazard.remainingSteps === 0) {
        if (model.boarded) {
          if (!model.hazard.shoePicked) model.hazard.shoeLost = true;
          if (!model.hazard.bubblesReplied) model.hazard.farShoalLanding = true;
          model.records.witnessedAboard = true;
        }
        model.hazard.resolved = true;
      }
    });
  }

  function takeLamp() {
    if (clock.inspect().mode !== 'hazard_live' || !model.boarded) {
      return { accepted: false, reason: 'not_available' };
    }
    model.hazard.lampHolder = 'player';
    return { accepted: true, lampHolder: 'player' };
  }

  function raiseLamp() {
    if (
      clock.inspect().mode !== 'hazard_live' ||
      model.hazard.lampHolder !== 'player'
    ) {
      return { accepted: false, reason: 'not_holding_lamp' };
    }
    model.hazard.lampRaised = true;
    model.hazard.bubblesReplied = true;
    return { accepted: true, bubblesReplied: true };
  }

  function handLampToCrew() {
    if (
      clock.inspect().mode !== 'hazard_live' ||
      model.hazard.lampHolder !== 'player'
    ) {
      return { accepted: false, reason: 'not_holding_lamp' };
    }
    model.hazard.lampHolder = 'crew';
    return { accepted: true, lampHolder: 'crew' };
  }

  function pickShoe() {
    if (clock.inspect().mode !== 'hazard_live' || !model.boarded) {
      return { accepted: false, reason: 'not_available' };
    }
    if (model.hazard.lampHolder === 'player') {
      return { accepted: false, reason: 'hands_full_holding_lamp' };
    }
    model.hazard.shoePicked = true;
    model.records.witnessedAboard = true;
    return { accepted: true, shoePicked: true };
  }

  function askWorkerMoveCart() {
    if (clock.inspect().mode !== 'hazard_live' || model.boarded) {
      return { accepted: false, reason: 'not_available' };
    }
    model.hazard.cartCleared = true;
    return { accepted: true, cartCleared: true };
  }

  function handoverStove(keeper = 'helper') {
    if (model.boarded) return { accepted: false, reason: 'not_ashore' };
    model.stoveKeeper = keeper;
    return { accepted: true, stoveKeeper: keeper };
  }

  function playerMoveCart() {
    if (clock.inspect().mode !== 'hazard_live' || model.boarded) {
      return { accepted: false, reason: 'not_available' };
    }
    model.hazard.cartCleared = true;
    if (model.stoveKeeper === 'player') {
      model.hazard.noodlesBurned = true;
    }
    return {
      accepted: true,
      cartCleared: true,
      noodlesBurned: model.hazard.noodlesBurned,
    };
  }

  function finishHazard() {
    if (model.boarded) model.records.witnessedAboard = true;
    model.hazard.resolved = true;
    return clock.finishHazard();
  }

  // ── 尾声、见闻与轮回/读档分离 ───────────────────────────────────────────

  function weaveGrassDragon() {
    if (!model.boarded || !model.hazard.shoePicked) {
      return { accepted: false, reason: 'missing_shoe_event' };
    }
    const originId = `grass-dragon:${model.lifeId}`;
    model.records.grassDragonOrigin = originId;
    model.soulMemories.grassDragonOrigin = originId;
    return {
      accepted: true,
      originId,
      phraseAndCraftShareOrigin: true,
    };
  }

  function takeNightFerryQuote() {
    if (model.boarded) return { accepted: false, reason: 'not_ashore' };
    model.records.nightFerryQuote = true;
    return { accepted: true };
  }

  function learnSubmergedSteps() {
    if (model.boarded) return { accepted: false, reason: 'not_ashore' };
    model.records.learnedSubmergedSteps = true;
    model.soulMemories.learnedSubmergedSteps = true;
    return { accepted: true };
  }

  function hearAlanStory() {
    if (model.boarded) {
      return { accepted: false, reason: 'already_witnessed_aboard' };
    }
    model.records.heardFromAlan = true;
    model.soulMemories.heardFromAlan = true;
    return {
      accepted: true,
      heardFromAlan: true,
      witnessedAboard: model.records.witnessedAboard,
    };
  }

  // 轮回进入下一世：世界历史延续，保留允许延续的记忆，不保留亲历身份、票据或职位。
  function reincarnate() {
    model.lifeId += 1;
    model.ticket = false;
    model.boarded = false;
    model.stoveKeeper = 'none';
    model.records = {
      grassDragonOrigin: model.soulMemories.grassDragonOrigin,
      nightFerryQuote: false,
      learnedSubmergedSteps: model.soulMemories.learnedSubmergedSteps,
      witnessedAboard: false,
      heardFromAlan: model.soulMemories.heardFromAlan,
    };
    return {
      lifeId: model.lifeId,
      records: clone(model.records),
    };
  }

  function projectRevisit() {
    const recognitionTokens = [];
    if (model.records.grassDragonOrigin) {
      // 同源错话与编法只算一项独立相认证据。
      recognitionTokens.push(model.records.grassDragonOrigin);
    }
    return {
      canJokeAboutGrassDragon: !!model.records.grassDragonOrigin,
      recognitionEvidenceCount: recognitionTokens.length,
      canPointSubmergedBerth: model.records.learnedSubmergedSteps,
      heardFromAlanOnly:
        model.records.heardFromAlan && !model.records.witnessedAboard,
      tendedStoveGood:
        !model.boarded &&
        model.stoveKeeper !== 'mancang' &&
        !model.hazard.noodlesBurned,
      noodlesBurned: !!model.hazard.noodlesBurned,
    };
  }

  function getState() {
    return {
      clock: clock.inspect(),
      ...clone(model),
    };
  }

  function snapshot() {
    return {
      clock: clock.snapshot(),
      model: clone(model),
      reqSeq,
    };
  }

  function restore(snap) {
    if (!snap || typeof snap !== 'object' || !snap.clock || !snap.model) {
      throw new Error('Invalid last-table snapshot');
    }
    clock.restore(snap.clock);
    model = clone(snap.model);
    reqSeq = Number(snap.reqSeq) || 0;
    return getState();
  }

  return {
    clock,
    getState,
    readNotice,
    checkLedger,
    askMancang,
    askBoatman,
    helpRound,
    refundTicket,
    delayBoat,
    walkGangplank,
    tendStoveUntilDusk,
    watchDeparture,
    enterHazardBrief,
    beginHazard,
    advanceHazard,
    takeLamp,
    raiseLamp,
    handLampToCrew,
    pickShoe,
    askWorkerMoveCart,
    handoverStove,
    playerMoveCart,
    finishHazard,
    weaveGrassDragon,
    takeNightFerryQuote,
    learnSubmergedSteps,
    hearAlanStory,
    reincarnate,
    projectRevisit,
    snapshot,
    restore,
  };
}
