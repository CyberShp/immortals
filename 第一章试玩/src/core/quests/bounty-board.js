// South Street Town Bounty Board (城南悬赏榜): 3 escalating bounties across Days 1-3.
// Pure ES module, zero DOM, zero Three.js. Strict UI char limits (<=6/4/8/25).

import { addCultivationXp } from '../cultivation.js';
import { addItem } from '../inventory.js';
import { addRecord, completeAgreement, upsertAgreement } from '../journal.js';
import { deepFreeze } from '../rules.js';
import { ensureWave3Story } from './story-schema.js';

export const BOUNTY_DEFS = deepFreeze([
  {
    id: 'bounty-wolf',
    title: '清坡除狼',
    location: '灵草坡',
    rewardSummary: '三石一丹廿五元',
    detail: '化解灵草坡青鳞妖狼之患，返城南告示栏领赏。',
    rewards: { stone: 3, item: 'elixir', itemQty: 1, xp: 25 },
    isDone: (story) => story?.slope?.status === 'resolved',
  },
  {
    id: 'bounty-rogue',
    title: '竹林缉匪',
    location: '青竹幽林',
    rewardSummary: '四石焰砂卅五元',
    detail: '逐退青竹幽林黑风劫修，返城南告示栏领赏。',
    rewards: { stone: 4, item: 'flame_sand', itemQty: 1, xp: 35 },
    isDone: (story) => story?.bamboo?.rogueStatus === 'cleared',
  },
  {
    id: 'bounty-shrine',
    title: '旧祠探煞',
    location: '荒郊旧祠',
    rewardSummary: '五石寒石玄灵露',
    detail: '平息荒郊旧祠石傀或取得镇水玉符后领赏。',
    rewards: { stone: 5, item: 'xuanling_dew', itemQty: 1, extraItem: 'cold_stone', extraQty: 2, xp: 50 },
    isDone: (story) =>
      story?.shrine?.golemStatus === 'cleared' || Boolean(story?.shrine?.waterCharmObtained),
  },
]);

export function getBountyBoardData(state) {
  const story = state?.story || {};
  const map = story.bounties || {};

  return deepFreeze(
    BOUNTY_DEFS.map((def) => {
      const raw = map[def.id] || 'available';
      const completed = Boolean(def.isDone(story));
      let status;
      let tag;
      if (raw === 'claimed') {
        status = 'claimed';
        tag = '已结案';
      } else if (raw === 'active' && completed) {
        status = 'ready';
        tag = '可领赏';
      } else if (raw === 'active') {
        status = 'active';
        tag = '进行中';
      } else {
        status = 'available';
        tag = completed ? '可揭领' : '可接取';
      }

      return {
        id: def.id,
        title: def.title,
        tag,
        status,
        location: def.location,
        rewardSummary: def.rewardSummary,
        detail: def.detail,
        completed,
        canAccept: status === 'available',
        canClaim: status === 'ready',
      };
    }),
  );
}

export function acceptBounty(state, bountyId) {
  const def = BOUNTY_DEFS.find((b) => b.id === bountyId);
  if (!def) return { ok: false, error: '告示栏上并无此桩悬赏。' };

  const story = ensureWave3Story(state.story);
  const cur = story.bounties[bountyId] || 'available';
  if (cur === 'claimed') return { ok: false, error: '此桩悬赏已领赏结案。' };
  if (cur === 'active') return { ok: false, error: '已揭下此桩悬赏。' };

  story.bounties[bountyId] = 'active';
  const doneNow = Boolean(def.isDone(story));

  const journal = upsertAgreement(state.journal, {
    id: def.id,
    title: def.title,
    tag: doneNow ? '可领赏' : '悬赏中',
    issuer: '城南告示',
    location: doneNow ? '城南长街' : def.location,
    items: [],
    nextStep: doneNow ? '回城南告示栏领赏。' : `赴${def.location}完成${def.title}。`,
    summary: `已揭下城南悬赏「${def.title}」。${def.detail}`,
  });

  return {
    ok: true,
    story: deepFreeze(story),
    journal,
    notice: {
      text: doneNow
        ? `已揭「${def.title}」，此事已毕可即刻领赏！`
        : `已揭下悬赏「${def.title}」。`,
      tone: 'good',
    },
  };
}

export function claimBounty(state, bountyId) {
  const def = BOUNTY_DEFS.find((b) => b.id === bountyId);
  if (!def) return { ok: false, error: '告示栏上并无此桩悬赏。' };

  const story = ensureWave3Story(state.story);
  const cur = story.bounties[bountyId] || 'available';
  if (cur === 'claimed') return { ok: false, error: '此桩悬赏已经领过赏银。' };
  if (cur !== 'active') return { ok: false, error: '请先揭下此桩悬赏再领赏。' };
  if (!def.isDone(story)) return { ok: false, error: '尚未完成悬赏目标，暂不可领赏。' };

  let inventory = state.inventory;
  const r = def.rewards;
  if (r.stone > 0) {
    const g = addItem(inventory, 'stone', r.stone, 'bag', '城南悬赏');
    if (g.ok) inventory = g.inventory;
  }
  if (r.item && r.itemQty > 0) {
    const g = addItem(inventory, r.item, r.itemQty, 'bag', '城南悬赏');
    if (g.ok) inventory = g.inventory;
  }
  if (r.extraItem && r.extraQty > 0) {
    const g = addItem(inventory, r.extraItem, r.extraQty, 'bag', '城南悬赏');
    if (g.ok) inventory = g.inventory;
  }

  let cultivation = state.cultivation;
  if (cultivation && r.xp > 0) {
    cultivation = addCultivationXp(cultivation, r.xp).cultivation;
  }

  story.bounties[bountyId] = 'claimed';

  let journal = completeAgreement(state.journal, def.id, {
    id: def.id,
    title: def.title,
    tag: '悬赏结案',
    location: '城南长街',
    outcome: `完成「${def.title}」，领得${r.stone}灵石与灵材。`,
    summary: `在城南告示栏交付「${def.title}」悬赏，领取${r.stone}枚灵石、灵材与${r.xp}点灵元赏赐。`,
  });
  journal = addRecord(journal, {
    id: def.id,
    title: def.title,
    tag: '悬赏结案',
    location: '城南长街',
    outcome: `完成「${def.title}」，领得${r.stone}灵石与灵材。`,
    summary: `在城南告示栏交付「${def.title}」悬赏，领取${r.stone}枚灵石、灵材与${r.xp}点灵元赏赐。`,
  });

  return {
    ok: true,
    story: deepFreeze(story),
    inventory,
    cultivation,
    journal,
    notice: {
      text: `领得「${def.title}」赏赐：${r.stone}灵石与${r.xp}灵元！`,
      tone: 'good',
    },
  };
}
