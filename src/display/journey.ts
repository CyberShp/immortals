import { loadData } from '../sim/data';
import type { World } from '../sim/world';
import { buildingDefinitions } from '../sim/catalog';
import { resourceChanges } from './activity';
const initialFoundation = new Set(
  loadData()
    .disciples.filter((d) => d.realm.major === '筑基')
    .map((d) => d.id),
);
export const storyTracks = [
  { id: 'A', title: '剑与书', steps: 3 },
  { id: 'B', title: '薪火', steps: 3 },
  { id: 'C', title: '冰与酒', steps: 3 },
  { id: 'D', title: '摸鱼仙', steps: 2 },
];
export function journey(w: World) {
  const alchemy = buildingDefinitions.find((b) => b.id === 'B_ALCHEMY')!.output;
  return [
    {
      id: 'policy',
      title: '为一位弟子定下方针',
      why: '让弟子侧重修行或做工，分担山门中的事务。',
      done:
        w.flags.firstPolicy !== undefined ||
        w.disciples.some((d) => d.policy !== '均衡'),
      action: 'roster',
      target: '',
      hint: '打开门人名册，为一位弟子选定专修或勤工。',
    },
    {
      id: 'decision',
      title: '处理一桩山门纪事',
      why: '门中人的抉择会影响资源、修为与同门关系。',
      done: Number(w.flags.resolved ?? 0) > 0,
      action: 'journal',
      target: '',
      hint: '到山门纪事查看待办，选定处理办法。',
    },
    {
      id: 'pill',
      title: '炼出第一颗丹药',
      why: '积累丹药，为弟子突破提供支持。',
      done: w.flags.firstPill !== undefined,
      action: 'roster',
      target: '',
      hint: `每批需要 ${alchemy.herbCost} 灵草、${alchemy.stoneCost} 灵石，经过 ${alchemy.batchSteps} 次炼丹工作。`,
    },
    {
      id: 'realm',
      title: '见证一次筑基',
      why: '专修提高修炼倾向；冲关仍受资源、心境和成功率影响。',
      done: w.disciples.some(
        (d) => d.realm.major === '筑基' && !initialFoundation.has(d.id),
      ),
      action: 'journal',
      target: '',
      hint: '修为圆满后查看突破纪事；筑基通常需要丹药支持。',
    },
    {
      id: 'story',
      title: '完成一条人物故事',
      why: '选择会影响关系与后续条件，已发生的结果保留在纪事中。',
      done:
        !!w.swordBookClosure ||
        storyTracks.some(
          (t) => w.flags[`done:EV_${t.id}${t.steps}`] !== undefined,
        ),
      action: 'journal',
      target: '',
      hint: `${w.events.length} 条待处理纪事；后续事件需满足人物、关系或时间条件。`,
    },
  ];
}
export function decisionChanges(before: World, after: World) {
  const lines = resourceChanges(before.resources, after.resources);
  for (const d of after.disciples) {
    const old = before.disciples.find((x) => x.id === d.id);
    if (!old) {
      lines.push(`${d.name}拜入山门`);
      continue;
    }
    if (old.realm.major !== d.realm.major || old.realm.layer !== d.realm.layer)
      lines.push(
        `${d.name}：${old.realm.major}${old.realm.layer}层 → ${d.realm.major}${d.realm.layer}层`,
      );
    if (
      old.realm.major === d.realm.major &&
      old.realm.layer === d.realm.layer &&
      old.realm.xp !== d.realm.xp
    )
      lines.push(
        `${d.name}修为 ${d.realm.xp - old.realm.xp > 0 ? '+' : ''}${Number((d.realm.xp - old.realm.xp).toFixed(1))}`,
      );
    for (const key of ['energy', 'mood'] as const) {
      const delta = d.needs[key] - old.needs[key];
      if (delta)
        lines.push(
          `${d.name}${key === 'energy' ? '精力' : '心境'} ${delta > 0 ? '+' : ''}${Number(delta.toFixed(1))}`,
        );
    }
    for (const [id, r] of Object.entries(d.relations)) {
      if (d.id > id) continue;
      const delta = r.value - (old.relations[id]?.value ?? 0);
      if (delta)
        lines.push(
          `${d.name}与${after.disciples.find((x) => x.id === id)?.name ?? id}关系 ${delta > 0 ? '+' : ''}${delta}`,
        );
    }
  }
  return lines.length
    ? lines
    : ['选择已记入纪事；本次没有立即可见的资源或境界变化。'];
}
