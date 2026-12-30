// Tea House 3-Round Dao Debate (茶楼三轮论道): 攻(attack) > 化(flow) > 守(defend) > 攻(attack).
// Pure ES module, zero DOM, zero Three.js. Strict UI char limits (<=6/4/8/25).

import { addCultivationXp } from '../cultivation.js';
import { addItem, countItem } from '../inventory.js';
import { completeAgreement } from '../journal.js';
import { deepFreeze } from '../rules.js';
import { bumpAffinity, ensureWave3Story, unlockScenes } from './story-schema.js';

export const DEBATE_MOVES = Object.freeze(['attack', 'defend', 'flow']);

export const DEBATE_MOVE_META = deepFreeze({
  attack: { id: 'attack', label: '攻势破虚', tag: '攻', beats: 'flow', detail: '直击破绽，克制「化」势。' },
  defend: { id: 'defend', label: '守心定气', tag: '守', beats: 'attack', detail: '稳守反制，克制「攻」势。' },
  flow: { id: 'flow', label: '化劲顺流', tag: '化', beats: 'defend', detail: '以柔绕坚，克制「守」势。' },
});

// Deterministic 3-round script with clear tactical cues (each cue <= 25 chars).
const DEBATE_ROUNDS = deepFreeze([
  {
    round: 1,
    opponentMove: 'flow',
    cue: '先生折扇轻摇，话锋绕圈欲借势「化」招。',
    winNote: '直指要害，一举破开先生圆转之势！',
    loseNote: '强守反被先生借势绕过，略落一筹。',
    drawNote: '双方皆以顺流相接，平分秋色。',
  },
  {
    round: 2,
    opponentMove: 'defend',
    cue: '先生敛袖沉气，字句滴水不漏，显在固「守」。',
    winNote: '顺流化劲绕开铁壁，正中先生话脉！',
    loseNote: '硬攻撞上先生铁壁，反震失势。',
    drawNote: '两相持重固守，此合不分胜负。',
  },
  {
    round: 3,
    opponentMove: 'attack',
    cue: '先生拍案凝锋，言辞如剑，将要直进抢「攻」！',
    winNote: '守心定气稳接锋芒，反客为主胜出！',
    loseNote: '借势不及反被先生抢攻压住气机。',
    drawNote: '锋芒对撞不相让，此合握手言平。',
  },
]);

function compareMoves(playerMove, opponentMove) {
  if (playerMove === opponentMove) return 'draw';
  if (DEBATE_MOVE_META[playerMove]?.beats === opponentMove) return 'win';
  return 'lose';
}

export function createDebateSession(state) {
  const first = DEBATE_ROUNDS[0];
  return deepFreeze({
    active: true,
    round: 1,
    maxRounds: 3,
    playerScore: 0,
    opponentScore: 0,
    opponentName: '说书先生',
    opponentCue: first.cue,
    opponentMove: first.opponentMove,
    lastResult: null,
    finished: false,
    won: false,
    alreadyRewarded: Boolean(state?.story?.teaHouse?.debateWon),
    history: [],
  });
}

export function resolveDebateRound(state, move) {
  if (!DEBATE_MOVES.includes(move)) {
    return { ok: false, error: '无效的论道招式。' };
  }
  const current = state?.debate;
  if (!current || !current.active || current.finished) {
    return { ok: false, error: '当前未在三轮论道中。' };
  }

  const idx = Math.max(0, Math.min(DEBATE_ROUNDS.length - 1, current.round - 1));
  const spec = DEBATE_ROUNDS[idx];
  const outcome = compareMoves(move, spec.opponentMove);

  const playerScore = current.playerScore + (outcome === 'win' ? 1 : 0);
  const opponentScore = current.opponentScore + (outcome === 'lose' ? 1 : 0);
  const note =
    outcome === 'win' ? spec.winNote : outcome === 'lose' ? spec.loseNote : spec.drawNote;

  const entry = {
    round: current.round,
    playerMove: move,
    opponentMove: spec.opponentMove,
    outcome,
    note,
  };
  const history = [...(current.history || []), entry];

  const isLastRound = current.round >= current.maxRounds;
  if (!isLastRound) {
    const nextSpec = DEBATE_ROUNDS[current.round];
    const nextDebate = deepFreeze({
      ...current,
      round: current.round + 1,
      playerScore,
      opponentScore,
      opponentCue: nextSpec.cue,
      opponentMove: nextSpec.opponentMove,
      lastResult: entry,
      history,
    });
    return {
      ok: true,
      debate: nextDebate,
      notice: { text: note, tone: outcome === 'win' ? 'good' : 'info' },
    };
  }

  // Final round resolution
  const won = playerScore > opponentScore;
  const finalDebate = deepFreeze({
    ...current,
    playerScore,
    opponentScore,
    lastResult: entry,
    finished: true,
    won,
    opponentCue: won
      ? '先生抚掌大笑：“妙极！这封密信便赠予小友！”'
      : '先生含笑揖手：“险差半招，随时可再饮茶论道。”',
    history,
  });

  const story = ensureWave3Story(state.story);
  let inventory = state.inventory;
  let journal = state.journal;
  let cultivation = state.cultivation;
  let noticeText = '';

  story.teaHouse.metStoryteller = true;
  story.teaHouse.debateAttempts = (story.teaHouse.debateAttempts || 0) + 1;

  if (won) {
    const firstWin = !story.teaHouse.debateWon;
    story.teaHouse.debateWon = true;
    story.sideQuests.teaWind.met = true;
    story.sideQuests.teaWind.debateWon = true;
    story.sideQuests.teaWind.letterObtained = true;
    story.sideQuests.teaWind.stage = 3;
    story.grotto.unlocked = true;
    story.sideQuests.hiddenGrotto.unlocked = true;
    unlockScenes(story, ['cliff-pavilion', 'hidden-grotto']);

    if (firstWin) {
      bumpAffinity(story, 'storyteller', 2);
      if (countItem(inventory, 'tea_letter', 'all') === 0) {
        const added = addItem(inventory, 'tea_letter', 1, 'bag', '说书先生');
        if (added.ok) inventory = added.inventory;
      }
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 45).cultivation;
      }
      journal = completeAgreement(journal, 'tea-wind', {
        id: 'tea-wind',
        title: '茶楼听风',
        tag: '论道得信',
        location: '临水茶楼',
        outcome: '三轮论道胜出，获四十五灵元与茶楼密信。',
        summary: '在临水茶楼与说书先生三轮攻守化论道胜出，获赠茶楼密信，信中指明望江古亭藏有旧石匣。',
      });
      noticeText = '论道获胜！得茶楼密信与四十五点灵元！';
    } else {
      if (cultivation) {
        cultivation = addCultivationXp(cultivation, 10).cultivation;
      }
      noticeText = '再胜茶楼论道，心境澄明，灵元增十。';
    }
  } else {
    if (cultivation && story.teaHouse.debateAttempts === 1) {
      cultivation = addCultivationXp(cultivation, 10).cultivation;
    }
    noticeText = '此番论道未分高下或略逊一筹，可再试。';
  }

  return {
    ok: true,
    debate: finalDebate,
    story: deepFreeze(story),
    inventory,
    journal,
    cultivation,
    notice: { text: noticeText, tone: won ? 'good' : 'info' },
  };
}
