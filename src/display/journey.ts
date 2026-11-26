import { loadData } from '../sim/data';
import { buildingOrder, type World } from '../sim/world';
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
const names: Record<string, string> = {
  stone: '灵石',
  herb: '灵草',
  pill: '丹药',
  reputation: '声望',
};
export function buildingHint(w: World, id: string) {
  const def = buildingDefinitions.find((b) => b.id === id)!;
  const b = w.buildings.find((b) => b.id === id);
  const order = buildingOrder(w, id);
  if ((b?.level ?? 0) >= def.maxLevel) return '已达最高等级';
  if (b?.targetLevel)
    return `营造中 ${b.progress}/${def.duration} 步；弟子做工推进进度`;
  const gaps = Object.entries(order.cost)
    .filter(([k, v]) => w.resources[k as keyof World['resources']] < v!)
    .map(
      ([k, v]) =>
        `还缺 ${Math.ceil(v! - w.resources[k as keyof World['resources']])} ${names[k]}`,
    );
  for (const c of def.unlock) {
    if (
      c.op === 'resource' &&
      w.resources[c.key as keyof World['resources']] < Number(c.value)
    )
      gaps.push(`${names[c.key!]}需达到 ${c.value}`);
    if (
      c.op === 'building' &&
      (w.buildings.find((b) => b.id === c.key)?.level ?? 0) < Number(c.value)
    )
      gaps.push(
        `先建成${buildingDefinitions.find((b) => b.id === c.key)?.name ?? c.key}`,
      );
  }
  return (
    gaps.join('；') ||
    (order.available ? '资源与条件已满足，可开始营造' : order.reason)
  );
}
export function journey(w: World) {
  const alchemy = buildingDefinitions.find((b) => b.id === 'B_ALCHEMY')!.output;
  const built = (id: string) =>
    (w.buildings.find((b) => b.id === id)?.level ?? 0) > 0;
  return [
    {
      id: 'garden',
      title: '建成药圃',
      why: '让做工弟子采集灵草，为炼丹准备原料。',
      done: built('B_GARDEN'),
      action: 'build',
      target: 'B_GARDEN',
      hint: buildingHint(w, 'B_GARDEN'),
    },
    {
      id: 'meditation',
      title: '建成静修室',
      why: '提供修炼岗位，提高修为增长效率。',
      done: built('B_MEDIT'),
      action: 'build',
      target: 'B_MEDIT',
      hint: buildingHint(w, 'B_MEDIT'),
    },
    {
      id: 'alchemy',
      title: '建成炼丹房',
      why: '把灵草和灵石转为丹药；每批有成功与失败。',
      done: built('B_ALCHEMY'),
      action: 'build',
      target: 'B_ALCHEMY',
      hint: buildingHint(w, 'B_ALCHEMY'),
    },
    {
      id: 'pill',
      title: '炼出第一颗丹药',
      why: '积累丹药，为弟子突破提供支持。',
      done: w.flags.firstPill !== undefined,
      action: 'roster',
      target: '',
      hint: built('B_ALCHEMY')
        ? `每批需要 ${alchemy.herbCost} 灵草、${alchemy.stoneCost} 灵石，经过 ${alchemy.batchSteps} 次炼丹工作；等待炼丹岗位开工。`
        : '先建成炼丹房，再安排勤工方针。',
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
      done: storyTracks.some(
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
