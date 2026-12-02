import { CONFIG } from '../sim/config';
import { eventDefinitions } from '../sim/catalog';
import { mountainAidView } from '../sim/mountain-aid';
import {
  getPillPolicy,
  optionCost,
  type PillPolicy,
  type World,
} from '../sim/world';

export const pillPolicyNames: Record<PillPolicy, string> = {
  usual: '照常',
  elder: '长老延寿',
  foundation: '弟子筑基',
};

const extension = eventDefinitions
  .find((event) => event.id === 'EV_B2')!
  .options.find((option) =>
    option.effects.some((effect) => effect.type === 'lifespan'),
  )!;
export const extensionCost = optionCost(extension);

export const pillPolicyDetails: Record<PillPolicy, string> = {
  usual: '事件久候未决时，依原有默认选项办理。',
  elder: `在世长老待延寿时，弟子筑基须为他留下 ${extensionCost.pill} 丹。备齐 ${extensionCost.pill} 丹、${extensionCost.stone} 灵石可自动延寿。暂缺时留待掌门决定，余寿照常减少，前台筹足后可自动办理。`,
  foundation: `先留 ${CONFIG.majorPills} 丹给弟子筑基，另有 1 丹才护持小突破。长老询问传承时默认传功。`,
};

export function mountainAidSummary(aid: ReturnType<typeof mountainAidView>) {
  const progress = aid.active
    ? `本期药约已交新丹 ${aid.active.delivered}/${aid.requiredPills} 枚，还剩 ${aid.active.remainingSteps} 步。`
    : '';
  const receipt = aid.lastReceipt;
  if (!receipt) return progress;
  const outcome = receipt.outcome === 'completed' ? '如约交付' : '到期未足';
  let visit = '本次没有回诊。';
  if (aid.reservation) visit = `医者在山中为${aid.reservation.name}候诊。`;
  else if (aid.visitAvailable) visit = '可请医者回诊一次。';
  else if (receipt.visit)
    visit = `医者${receipt.visit.reservedTick === undefined ? '' : '依约'}为${receipt.visit.name}回诊，伤期缩短 ${receipt.visit.shortenedSteps} 步。`;
  else if (receipt.outcome === 'completed') visit = '本次回诊已用。';
  return `${progress}上期药约${outcome}，实交新丹 ${receipt.delivered}/${aid.requiredPills} 枚。${visit}`;
}

export function cultivationSummary(world: World) {
  const { active, followup, history } = world.cultivation ?? {};
  if (active)
    return `正在扶持${active.name}，本季${active.policy}还剩 ${Math.max(0, active.endTick - world.tick)} 步。`;
  return followup?.resultText ?? history?.at(-1)?.resultText ?? '';
}

export function returnNotes(world: World) {
  return [
    `宗门用丹方针 · ${pillPolicyNames[getPillPolicy(world)]}`,
    cultivationSummary(world),
    mountainAidSummary(mountainAidView(world)),
  ].filter(Boolean);
}
