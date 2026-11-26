import { CONFIG as C } from '../sim/config';
import {
  GUEST_NAME,
  TECHNIQUE_IDS,
  canAffordPolicy,
  cultivationUnlocked,
  followupChronicle,
  knownTechniques,
  midSeasonChronicle,
  occupiedDiscipleId,
  policyCost,
  remainingSteps,
  spendablePills,
  type CultivationPolicy,
  type TechniqueId,
} from '../sim/cultivation';
import type { World } from '../sim/world';

export const techniqueBlurbs: Record<TechniqueId, string> = {
  金石开脉篇: '以石攻石，把经脉里的滞气一寸寸敲开。',
  青木养元诀: '把呼吸放慢，像树把春气贮进根里。',
  闲云吐纳法: '不求快，只求今夜还在云上。',
};

export const policyBlurbs: Record<CultivationPolicy, string> = {
  精修: `一次付 ${C.cultivation.policies.精修.pill} 丹。改专修，一季后见效。`,
  温养: `一次付 ${C.cultivation.policies.温养.pill} 丹。先延寿，再换季。`,
};

export function cultivationEntryLabel(w: World) {
  if (!cultivationUnlocked(w)) return '一季培养将在第 4 轮开放';
  const active = w.cultivation?.active;
  if (active) {
    const mid = midSeasonChronicle(w);
    if (mid?.kind === 'route')
      return `正在培养${active.name} · 药架路数待定`;
    if (mid?.kind === 'ink') return `正在培养${active.name} · 墨路待定`;
    if (mid?.kind === 'pace') return `正在培养${active.name} · 韵律待定`;
    if (mid?.kind === 'kettle')
      return `正在培养${active.name} · 廊下习惯待定`;
    if (mid?.kind === 'garden')
      return `正在培养${active.name} · 药圃余韵待定`;
    if (mid?.kind === 'medit')
      return `正在培养${active.name} · 静修室余韵待定`;
    if (mid?.kind === 'art')
      return `正在培养${active.name} · 功法余响待定`;
    if (mid?.kind === 'note')
      return `正在培养${active.name} · 架脚小记待定`;
    return `正在培养${active.name} · 本季剩余 ${remainingSteps(w)} 步`;
  }
  if (w.cultivation?.followup)
    return `${w.cultivation.followup.name}一季培养已满`;
  return '选一名弟子，花一季亲自扶持';
}

export function cultivationAffordHint(w: World, policy: CultivationPolicy) {
  if (canAffordPolicy(w, policy))
    return `本次消耗 ${policyCost(policy)} 丹；可用培养丹 ${spendablePills(w)}。`;
  return '筑基用丹不可挪作培养';
}

export function guestPanelText(w: World) {
  const guest = w.cultivation?.guest;
  if (!guest || guest.status === 'idle') return '';
  if (guest.status === 'declined')
    return `${GUEST_NAME}已被婉拒；闲云吐纳法仍可精修。`;
  if (guest.status === 'departed') return `${GUEST_NAME}已辞行。`;
  if (guest.needsTuteePick)
    return `${GUEST_NAME}借住中，请指定一名在山弟子记下。`;
  if (guest.status === 'staying' || guest.status === 'artsGiven')
    return `${GUEST_NAME}借住侧室，不占编制，不上场走岗。`;
  return '';
}

export function journeyEntryIntact() {
  return {
    journeyButton: '营造手札',
    cultivationTitle: '一季培养',
  };
}

export function usableTechniques(w: World): TechniqueId[] {
  const known = new Set(knownTechniques(w));
  return TECHNIQUE_IDS.filter((id) => known.has(id));
}

/** 功法还没拿到时，不要把人卡在灰掉的精修上；默认可直接开的温养。 */
export function defaultStartPolicy(w: World): CultivationPolicy {
  if (!usableTechniques(w).length) return '温养';
  if (canAffordPolicy(w, '精修')) return '精修';
  if (canAffordPolicy(w, '温养')) return '温养';
  return '精修';
}

export function cultivationPanelLines(w: World) {
  const lines: string[] = [];
  const seen = new Set<string>();
  const push = (text: string | undefined) => {
    const value = text?.trim();
    if (!value || seen.has(value)) return;
    seen.add(value);
    lines.push(value);
  };
  push(cultivationEntryLabel(w));
  push(guestPanelText(w));
  push(w.cultivation?.lastOutcome);
  push(w.discipleStories?.lastOutcome);
  const blocked = cultivationBlockedReason(w);
  if (blocked !== cultivationEntryLabel(w)) push(blocked);
  return lines;
}

export function cultivationBlockedReason(w: World) {
  if (!cultivationUnlocked(w)) return '一季培养将在第 4 轮开放';
  if (w.cultivation?.followup) return '请先为上一季培养选择后续';
  if (occupiedDiscipleId(w) && w.cultivation?.active)
    return '全宗同时只能扶持一人';
  return '';
}

export function followupView(w: World) {
  return followupChronicle(w);
}

export { TECHNIQUE_IDS };
