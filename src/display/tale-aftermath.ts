import { storageCapacity, type Disciple } from '../sim/data';
import { romanceCast, vowTerms } from '../sim/romance-story';
import type { TaleId } from '../sim/sect-tales';
import type { World } from '../sim/world';
import { formatResource } from './format';

function whereabouts(name: string, d: Disciple | undefined) {
  if (!d) return `${name}已不在门人名册中。`;
  if (!d.remainingSeasons) return `${name}已坐化。`;
  if (d.state.awayUntil) return `${name}正在山外历练。`;
  return `${name}在${d.state.location}${d.state.behavior}。`;
}

export function taleAftermath(w: World, tale: TaleId) {
  const decision = w.sectTales?.[tale]?.at(-1);
  if (
    tale === 'vengeance' &&
    decision?.nodeId === 'assembly' &&
    decision.choiceId === 'return-spring'
  ) {
    const stock = formatResource(w.resources.herb, 'herb');
    const capacity = formatResource(storageCapacity(w, 'herb'), 'herb');
    return {
      title: '温石旧药仓',
      lines: [`旧药仓由本宗代管。全宗现存灵草 ${stock}，仓容 ${capacity}。`],
    };
  }
  if (
    tale !== 'romance' ||
    decision?.nodeId !== 'vow' ||
    decision.choiceId !== 'vow'
  )
    return null;

  const people = romanceCast.map(({ id, name }) =>
    w.disciples.find((d) => d.id === id && d.name === name),
  );
  const [lu, qian] = people;
  let lines = romanceCast.map(({ name }, i) => whereabouts(name, people[i]));
  if (
    lu?.remainingSeasons &&
    qian?.remainingSeasons &&
    lu.relations[qian.id]?.tags.includes('道侣') &&
    qian.relations[lu.id]?.tags.includes('道侣')
  ) {
    if (
      !lu.state.awayUntil &&
      !qian.state.awayUntil &&
      lu.state.behavior === '修炼' &&
      qian.state.behavior === '修炼' &&
      lu.state.location === qian.state.location
    )
      lines = [`${lu.name}与${qian.name}正在${lu.state.location}同修。`];
    lines.push(vowTerms);
  }
  return { title: '道侣近况', lines };
}
