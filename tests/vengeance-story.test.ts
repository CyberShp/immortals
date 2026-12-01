import { expect, it } from 'vitest';
import { migrate, snapshot } from '../src/save';
import { loadData } from '../src/sim/data';
import { chooseSectTale, getSectTales } from '../src/sim/sect-tales';
import {
  advance,
  capResources,
  createWorld,
  step,
  type World,
} from '../src/sim/world';

const data = loadData();
const view = (w: World) => getSectTales(w).find((t) => t.id === 'vengeance')!;
const choose = (w: World, node: string, choice: string) =>
  chooseSectTale(w, 'vengeance', node, choice);

function matureWorld() {
  const w = createWorld(42, data);
  w.buildings.find((b) => b.id === 'B_HALL')!.level = 2;
  return w;
}

function roundTrip(w: World) {
  return migrate(JSON.parse(JSON.stringify(snapshot(w, 1000)))).world;
}

it('旧案在主殿二级落成后才出现，自动推进不代掌门作主', () => {
  const w = createWorld(42, data);
  expect(view(w).status).toBe('locked');
  expect(choose(w, 'notice', 'listen')).toBeTruthy();
  for (let i = 0; i < 360 && view(w).status !== 'ready'; i++) step(w);
  expect(view(w)).toMatchObject({
    status: 'ready',
    nodeId: 'notice',
    history: [],
  });
  expect(view(w).premise).toContain('本宗弟子白芷出身温石庄');
  advance(w, 30);
  expect(view(w).nodeId).toBe('notice');
  expect(w.sectTales?.vengeance).toBeUndefined();
});

it('白芷外出、离册或亡故时不替她查案，已查证的记录保留', () => {
  const w = matureWorld();
  const baiZhi = w.disciples.find((d) => d.id === 'd2')!;
  const before = w.resources.stone;
  baiZhi.state.awayUntil = w.tick + 1;
  expect(view(w)).toMatchObject({
    status: 'waiting',
    hint: '等白芷回山再叙。',
  });
  expect(choose(w, 'notice', 'fetch-register')).toBeTruthy();
  expect(w.resources.stone).toBe(before);
  w.tick = baiZhi.state.awayUntil;
  expect(view(w).status).toBe('waiting');
  baiZhi.state.awayUntil = 0;
  expect(choose(w, 'notice', 'listen')).toBeNull();
  baiZhi.remainingSeasons = 0;
  const saved = view(roundTrip(w));
  expect(saved).toMatchObject({ status: 'ended', choices: [] });
  expect(saved.hint).toContain('白芷');
  expect(saved.history).toHaveLength(1);
  expect(choose(w, 'ferry', 'invite-families')).toBeTruthy();
  const absent = matureWorld();
  absent.disciples = absent.disciples.filter((d) => d.id !== 'd2');
  expect(view(absent)).toMatchObject({
    status: 'locked',
    choices: [],
    history: [],
  });
});

it('核渡簿须付船资，不能跳章、重复取证或在等待期间提前裁决', () => {
  const w = matureWorld();
  w.resources.stone = 5;
  expect(choose(w, 'notice', 'fetch-register')).toContain('灵石还缺 1');
  expect(choose(w, 'sealed', 'public-verdict')).toBeTruthy();
  expect(w.resources.stone).toBe(5);
  expect(w.sectTales?.vengeance).toBeUndefined();
  w.resources.stone = 6;
  expect(choose(w, 'notice', 'fetch-register')).toBeNull();
  expect(choose(w, 'notice', 'fetch-register')).toBeTruthy();
  expect(w.resources.stone).toBe(0);
  advance(w, 3);
  expect(view(w).status).toBe('waiting');
  expect(view(w).history).toHaveLength(1);
  expect(choose(w, 'registry', 'request-letter')).toBeTruthy();
  const restored = roundTrip(w);
  expect(view(restored)).toEqual(view(w));
  step(restored);
  expect(view(restored).text).toContain('两联骑缝处正好拼成一尾鱼');
  expect(choose(restored, 'registry', 'request-letter')).toBeNull();
  advance(restored, 3);
  expect(view(restored).text).toContain('严寄白');
  expect(view(restored).choices.map((choice) => choice.id)).not.toContain(
    'return-spring',
  );
  const before = restored.resources.reputation;
  expect(choose(restored, 'sealed', 'public-verdict')).toBeNull();
  expect(restored.resources.reputation).toBe(before + 8);
  expect(choose(restored, 'sealed', 'public-verdict')).toBeTruthy();
  expect(restored.resources.reputation).toBe(before + 8);
  expect(view(roundTrip(restored)).ending).toBe('温石庄雪冤');
});

it('师弟自愿来堂后可议偿，药仓永久扩容且结案后只结一次', () => {
  const w = matureWorld();
  expect(choose(w, 'notice', 'listen')).toBeNull();
  advance(w, 2);
  expect(choose(w, 'ferry', 'invite-families')).toBeNull();
  advance(w, 5);
  const hearing = view(w);
  expect(hearing.history.at(-1)?.receipt).toContain('回分院药圃教新弟子辨草');
  expect(hearing.text).toContain('契书与杀令');
  w.resources.herb = Number.MAX_SAFE_INTEGER;
  capResources(w);
  const previousLimit = w.resources.herb;
  expect(choose(w, 'assembly', 'return-spring')).toBeNull();
  expect(choose(w, 'assembly', 'return-spring')).toBeTruthy();
  const restored = roundTrip(w);
  restored.resources.herb = Number.MAX_SAFE_INTEGER;
  capResources(restored);
  expect(restored.resources.herb).toBe(previousLimit + 20);
  expect(view(restored)).toMatchObject({
    status: 'ended',
    ending: '温石渡重新开船',
    choices: [],
  });
  expect(view(restored).history).toHaveLength(3);
});

it('白芷从渡簿追到船上也可封存名册、亲自问剑，宗门只付一次抚葬款', () => {
  const w = matureWorld();
  expect(choose(w, 'notice', 'fetch-register')).toBeNull();
  advance(w, 4);
  expect(choose(w, 'registry', 'visit-ferry')).toBeNull();
  advance(w, 2);
  expect(choose(w, 'ferry', 'protect-names')).toBeNull();
  advance(w, 3);
  w.resources.stone = 7;
  expect(choose(w, 'sealed', 'challenge')).toContain('灵石还缺 1');
  expect(view(w).status).toBe('ready');
  w.resources.stone = 11;
  expect(choose(w, 'sealed', 'challenge')).toBeNull();
  expect(w.resources.stone).toBe(3);
  const restored = roundTrip(w);
  expect(view(restored)).toMatchObject({ status: 'ended', ending: '渡头还剑' });
  expect(view(restored).hint).toContain('应约身死');
  expect(choose(restored, 'sealed', 'challenge')).toBeTruthy();
  expect(restored.resources.stone).toBe(3);
});
