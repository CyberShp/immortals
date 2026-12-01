import { describe, expect, it } from 'vitest';
import { loadData } from '../src/sim/data';
import {
  chooseSectTale,
  getSectTales,
  sectTalesSchema,
} from '../src/sim/sect-tales';
import { createWorld, type World } from '../src/sim/world';

const romance = (w: World) => getSectTales(w).find((t) => t.id === 'romance')!;
function start() {
  const w = createWorld(42, loadData());
  w.tick = 30;
  return w;
}
function pick(w: World, choice: string) {
  const v = romance(w);
  expect(v.status).toBe('ready');
  expect(chooseSectTale(w, 'romance', v.nodeId!, choice)).toBeNull();
}
function reachVow() {
  const w = start();
  pick(w, 'speak');
  w.tick += 5;
  pick(w, 'walk');
  w.tick += 8;
  return w;
}
describe('借我一声潮', () => {
  it('将口头约定写入双方的既有关系，迟来的重复提交不能再加一次', () => {
    const w = reachVow(),
      [lu, qian] = [w.disciples[0], w.disciples[4]];
    pick(w, 'vow');
    expect(lu.relations[qian.id]).toEqual({ value: 22, tags: ['道侣'] });
    expect(qian.relations[lu.id]).toEqual({ value: 22, tags: ['道侣'] });
    expect(chooseSectTale(w, 'romance', 'vow', 'vow')).toBeTruthy();
    expect(lu.relations[qian.id].value).toBe(22);
    expect(romance(w)).toMatchObject({ ending: '剑穗系铜钱', status: 'ended' });
  });
  it('写信走出独有的信匣结局，双方各得真实心境，档中保留完整三次选择', () => {
    const w = start();
    pick(w, 'letter');
    w.tick += 5;
    pick(w, 'answer');
    w.tick += 8;
    w.disciples[4].needs.mood = 99;
    pick(w, 'letters');
    expect(w.disciples[0].needs.mood).toBe(83);
    expect(w.disciples[4].needs.mood).toBe(100);
    expect(w.disciples[4].relations.d0.tags).toEqual(['潮书之约']);
    expect(romance(w).ending).toBe('山中有来信');
    expect(romance(structuredClone(w)).history.map((h) => h.tick)).toEqual([
      30, 35, 43,
    ]);
  });
  it('照顾在世的原配，两人仍可选择做知音', () => {
    const w = reachVow();
    w.disciples[0].relations.d1 = { value: 72, tags: ['道侣'] };
    expect(chooseSectTale(w, 'romance', 'vow', 'vow')).toMatch(/道侣/);
    pick(w, 'friends');
    expect(w.disciples[0].relations.d1.tags).toEqual(['道侣']);
    expect(w.disciples[0].relations.d4.tags).toEqual(['半螺知音']);
  });
  it('付不起可改走免费分支，在途、过早与跳章提交都不扣款', () => {
    const w = start();
    pick(w, 'speak');
    w.resources.stone = 5;
    expect(chooseSectTale(w, 'romance', 'rain', 'walk')).toBeTruthy();
    w.tick += 5;
    w.disciples[0].state.awayUntil = w.tick;
    expect(romance(w).status).toBe('waiting');
    w.disciples[0].state.awayUntil = 0;
    expect(chooseSectTale(w, 'romance', 'rain', 'share')).toMatch(/灵石还缺 1/);
    expect(w.resources.stone).toBe(5);
    w.resources.stone = 6;
    pick(w, 'share');
    expect(w.resources.stone).toBe(0);
    expect(sectTalesSchema.safeParse(w.sectTales).success).toBe(true);
    const skipped = structuredClone(w.sectTales!);
    skipped.romance![1].nodeId = 'vow';
    expect(sectTalesSchema.safeParse(skipped).success).toBe(false);
  });
  it('读卷不改旧档，当事人故去后留得住前文', () => {
    const w = start();
    romance(w);
    expect(w.sectTales).toBeUndefined();
    pick(w, 'letter');
    w.disciples[0].remainingSeasons = 0;
    expect(romance(w)).toMatchObject({
      status: 'ended',
      ending: '余音入卷',
      choices: [],
    });
    expect(romance(w).history).toHaveLength(1);
  });
});
