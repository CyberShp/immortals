import { SCALE, INNER_SCALE } from './region-roads.js';
import { addedSites } from './town.js';
import { regionAccess } from './region-access.js';

// The two sides of each passage share a gate, but keep independent foot and sign positions.
function site(id, name, x, y, u, v, width, height, verb, detail, link = null) {
  const scale = id.startsWith('inner-') ? INNER_SCALE : SCALE;
  return {
    id,
    name,
    x: x * scale,
    y: y * scale,
    lamp: { x: u * scale, y: v * scale },
    width: width * scale,
    height: height * scale,
    verb,
    detail,
    link,
  };
}

export const CITY_EXITS = [
  site(
    'west-tea',
    '御风大道',
    43,
    424,
    37,
    431,
    64,
    57,
    '去内城',
    '穿过茶楼边的小巷，向西到收剑廊。',
    'inner-east-tea',
  ),
  site(
    'west-quay',
    '内城江堤',
    34,
    735,
    34,
    746,
    62,
    60,
    '去内城',
    '沿坊市栈道向西走到灵舟客埠。',
    'inner-east-quay',
  ),
];
export const WEST_SITES = [
  site('west-gate', '西郭城门', 662, 388, 790, 245, 130, 160, '望山', '穿过门洞，石道一直通到云里。'),
  site('west-sword', '落剑坪', 457, 531, 270, 478, 236, 128, '观剑', '风幡转向，有人御剑落下。'),
  site('west-ward', '阵枢台', 1080, 576, 1070, 476, 170, 116, '察阵', '水珠沿铜环倒流，汇入阵心。'),
  site('west-lamps', '三灯水台', 1154, 769, 1340, 777, 100, 84, '观潮', '三盏灯依次照亮江面。'),
  site('east-tea', '御风大道', 1625, 389, 1616, 385, 99, 99, '去内城', '顺大路去内城。', 'inner-west-tea'),
  site(
    'east-quay',
    '内城江堤',
    1625,
    665,
    1616,
    657,
    101,
    104,
    '去内城',
    '沿岸走到内城的符器坊。',
    'inner-west-quay',
  ),
];
export const INNER_SITES = [
  site('inner-sword', '收剑廊', 254, 259, 253, 107, 294, 83, '看收剑', '来客把剑送入石槽，亮符一揖。'),
  site('inner-tower', '城中高塔', 840, 264, 840, 154, 139, 187, '仰望', '檐下的灯一层层亮到塔尖。'),
  site('inner-herb', '灵药廊', 1399, 200, 1518, 136, 128, 106, '看药炉', '从两铺之间拾级而上，便到药圃。'),
  site('inner-stele', '镇城碑', 840, 568, 840, 483, 42, 106, '观碑', '悬玉环着碑心，地上泛起金光。'),
  site('inner-forge', '符器坊', 127, 595, 126, 507, 145, 123, '看炉火', '炉口迸出一串火星。'),
  site('inner-ferry', '灵舟客埠', 1236, 811, 1440, 803, 230, 95, '看灵舟', '船头的鹤影在江心散开。'),
  site(
    'inner-west-tea',
    '西郭城门',
    38,
    373,
    42,
    373,
    68,
    47,
    '去西郭',
    '向西走，过城门前的落剑坪。',
    'east-tea',
  ),
  site(
    'inner-west-quay',
    '三灯水台',
    38,
    618,
    42,
    618,
    68,
    47,
    '去西郭',
    '沿堤往西，去看三盏水灯。',
    'east-quay',
  ),
  site(
    'inner-east-tea',
    '茶楼西巷',
    1634,
    373,
    1628,
    373,
    70,
    47,
    '去东城',
    '东边巷口就是临水茶楼。',
    'west-tea',
  ),
  site(
    'inner-east-quay',
    '坊市栈道',
    1634,
    618,
    1628,
    618,
    70,
    47,
    '去东城',
    '东边栈道通往百艺坊市。',
    'west-quay',
  ),
];
export const CROSSINGS = Object.fromEntries(
  [...CITY_EXITS, ...WEST_SITES, ...INNER_SITES, ...Object.values(addedSites).flat()].map((p) => [p.id, p]),
);

// A visit to one eastern street must not unlock a shortcut to the other.
export function districtAccess(state, preview) {
  const access = regionAccess(state, preview);
  for (const [gate, scene] of [
    ['west-tea', 'tea-house'],
    ['west-quay', 'craft-lane'],
    ['city-north-school', 'academy-hall'],
    ['city-sluice', 'academy-hall'],
    ['city-north-home', 'south-street'],
  ]) {
    const visited = state?.story?.visitedScenes;
    const open =
      preview ||
      (access[scene].kind !== 'closed' &&
        (state?.story?.scene === scene || (Array.isArray(visited) && visited.includes(scene))));
    const pass = open ? { kind: 'cross' } : { kind: 'closed', hint: '先在江城走过这条街，才能通行。' };
    access[gate] = access[CROSSINGS[gate].link] = pass;
  }
  // Only the independently checked gates above return to the story district.
  for (const p of Object.values(CROSSINGS)) {
    if (!access[p.id]) access[p.id] = { kind: p.link ? 'cross' : 'view' };
  }
  return access;
}
