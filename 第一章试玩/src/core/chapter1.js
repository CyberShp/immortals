// Chapter 1 Wave 5 narrative, 16-scene living world graph, 6-stage Main Quest, 12 Side Quests,
// Bounty Board, Tea House 3-Round Dao Debate, Guqin 4-Beat Puzzle, Ambient Chatter & 19-NPC Codex facade.
// Zero DOM, zero Three.js, zero circular imports (never imports state.js or save.js).
// Contract v5 §5.3 compliant.

import {
  BARTER_STONE_COST,
  buildChoiceResult,
  computeMainStage,
  createInitialStory,
  ensureWave3Story,
  onSceneEntered,
  recordNpcMet,
  validateStory,
} from './quests/story-schema.js';
import {
  WORLD_EDGES,
  WORLD_NODES,
  WORLD_SCENE_IDS,
  canFastTravel,
  canUsePortal,
  getVisibleHotspots,
  getWorldMapData,
} from './quests/world-graph.js';
import { applyTownChoice, getTownInteraction } from './quests/dialogues-town.js';
import { applyWildsChoice, getWildsInteraction } from './quests/dialogues-wilds.js';
import { applyPierChoice, getPierInteraction } from './quests/dialogues-pier.js';
import { applyWave4Choice, getWave4Interaction } from './quests/dialogues-wave4.js';
import { applyWave5Choice, getWave5Interaction } from './quests/dialogues-wave5.js';
import { onCombatFinished } from './quests/combat-outcomes.js';
import { buildEpilogue, resolveLessonOutcomeText } from './quests/epilogue.js';
import {
  SHRINE_INITIAL_LANTERNS,
  formatShrineStatus,
  isShrineSolved,
  toggleShrineLantern,
} from './quests/shrine-puzzle.js';
import {
  BOUNTY_DEFS,
  acceptBounty,
  claimBounty,
  getBountyBoardData,
} from './quests/bounty-board.js';
import {
  DEBATE_MOVES,
  DEBATE_MOVE_META,
  createDebateSession,
  resolveDebateRound,
} from './quests/tea-debate.js';
import {
  ZITHER_NOTES,
  ZITHER_PHASES,
  createZitherSession,
  resolveZitherNote,
} from './quests/zither-puzzle.js';
import { getAmbientChatter } from './quests/ambient-chatter.js';
import { getNpcCodex } from './quests/npc-codex.js';

export {
  BARTER_STONE_COST,
  BOUNTY_DEFS,
  DEBATE_MOVES,
  DEBATE_MOVE_META,
  SHRINE_INITIAL_LANTERNS,
  WORLD_EDGES,
  WORLD_NODES,
  WORLD_SCENE_IDS,
  ZITHER_NOTES,
  ZITHER_PHASES,
  acceptBounty,
  buildEpilogue,
  canFastTravel,
  canUsePortal,
  claimBounty,
  computeMainStage,
  createDebateSession,
  createInitialStory,
  createZitherSession,
  ensureWave3Story,
  formatShrineStatus,
  getAmbientChatter,
  getBountyBoardData,
  getNpcCodex,
  getVisibleHotspots,
  getWorldMapData,
  isShrineSolved,
  onCombatFinished,
  onSceneEntered,
  recordNpcMet,
  resolveDebateRound,
  resolveLessonOutcomeText,
  resolveZitherNote,
  toggleShrineLantern,
  validateStory,
};

const TOWN_HOTSPOTS = new Set([
  'master',
  'chest',
  'meditation-mat',
  'alchemy-stove',
  'steward',
  'family-ledger',
  'ancestral-box',
  'noodle',
  'herb',
  'pier-outpost',
  'noticeboard',
  'storyteller',
  'rival-guest',
  'tea-table',
  'alchemist',
  'talisman-master',
  'forge-stall',
  'night-merchant',
]);

const WILDS_HOTSPOTS = new Set([
  'gatherer',
  'wolf',
  'spirit-herb',
  'spirit-spring',
  'wood-scout',
  'sword-stele',
  'rogue',
  'bamboo-dew-node',
  'rival-duel',
  'cliff-chest',
  'cliff-view',
  'shrine-guard',
  'lantern-left',
  'lantern-mid',
  'lantern-right',
  'golem',
  'ancient-stele',
  'serpent',
  'cave-array-gate',
  'cold-stone-node',
  'tide-boss',
]);

const PIER_HOTSPOTS = new Set([
  'boatman',
  'cargo-tally',
  'farewell-guest',
  'boarding-plank',
  'deck-captain',
  'deck-rail',
  'deck-farewell',
]);

const WAVE4_HOTSPOTS = new Set([
  'librarian',
  'arena-master',
  'lore-desk',
  'bronze-dummy',
  'secret-guardian',
  'spirit-altar',
  'jade-reliquary',
]);

const WAVE5_HOTSPOTS = new Set([
  'valley-hermit',
  'rare-herb-node',
  'venom-toad',
  'herb-pool',
  'zither-cultivator',
  'zither-stone',
  'shadow-assassin',
]);

export function getInteraction(state, hotspotId) {
  if (TOWN_HOTSPOTS.has(hotspotId)) return getTownInteraction(state, hotspotId);
  if (WILDS_HOTSPOTS.has(hotspotId)) return getWildsInteraction(state, hotspotId);
  if (PIER_HOTSPOTS.has(hotspotId)) return getPierInteraction(state, hotspotId);
  if (WAVE4_HOTSPOTS.has(hotspotId)) return getWave4Interaction(state, hotspotId);
  if (WAVE5_HOTSPOTS.has(hotspotId)) return getWave5Interaction(state, hotspotId);
  return null;
}

export function applyStoryChoice(state, hotspotId, choiceId) {
  const interaction = getInteraction(state, hotspotId);
  if (!interaction) {
    return buildChoiceResult({ ok: false, error: '此处无可交互对象。' });
  }
  const picked = interaction.choices.find((c) => c.id === choiceId);
  if (!picked) {
    return buildChoiceResult({ ok: false, error: '无效的选择。' });
  }
  if (picked.disabled) {
    return buildChoiceResult({
      ok: false,
      error: picked.disabledReason || '当前不可选择此项。',
    });
  }

  if (choiceId === 'leave') {
    return buildChoiceResult({ ok: true, keepDialogOpen: false, autoSave: false });
  }

  let outcome;
  if (TOWN_HOTSPOTS.has(hotspotId)) {
    outcome = applyTownChoice(state, hotspotId, choiceId);
  } else if (WILDS_HOTSPOTS.has(hotspotId)) {
    outcome = applyWildsChoice(state, hotspotId, choiceId);
  } else if (PIER_HOTSPOTS.has(hotspotId)) {
    outcome = applyPierChoice(state, hotspotId, choiceId);
  } else if (WAVE4_HOTSPOTS.has(hotspotId)) {
    outcome = applyWave4Choice(state, hotspotId, choiceId);
  } else if (WAVE5_HOTSPOTS.has(hotspotId)) {
    outcome = applyWave5Choice(state, hotspotId, choiceId);
  } else {
    return buildChoiceResult({ ok: false, error: '未知的交互对象。' });
  }

  if (outcome.ok && outcome.story) {
    const nextStage = computeMainStage(outcome.story, outcome.cultivation || state.cultivation);
    if (outcome.story.mainStage !== nextStage) {
      const patched = { ...outcome.story, mainStage: nextStage };
      outcome = { ...outcome, story: Object.freeze(patched) };
    }
  }

  return outcome;
}
