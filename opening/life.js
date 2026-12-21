export const origins = ['上游', '港镇', '远岛'];
export const traits = {
  skin: ['肤色', '玉白', '暖杏', '麦色', '深棕'],
  face: ['脸型', '圆脸', '鹅蛋脸', '收颌脸'],
  eyes: [
    '眉眼',
    '平眉圆眼',
    '平眉长眼',
    '弯眉杏眼',
    '弯眉细眼',
    '挑眉明眼',
    '浓眉垂眼',
  ],
  hair: ['发式', '高束', '低束', '半束', '双髻', '短发', '编辫'],
  color: ['发色', '墨黑', '乌褐', '栗棕'],
  mark: ['面记', '无', '眼下痣', '雀斑'],
  trim: ['衣边', '素边', '织纹'],
};
export const kinds = ['金', '木', '水', '火', '土', '风', '雷', '电', '冰'];
const surnames = [
  '林沈温',
  '陆许何',
  '江顾叶',
  '柳白苏',
  '孟秦方',
  '唐季杨',
  '凌闻许',
  '花林夏',
  '卫宋梁',
  '黄陈许',
  '施杜钟',
  '林海石',
];
const given = [
  '松',
  '青',
  '桑',
  '溪',
  '雪',
  '穗',
  '棠',
  '石',
  '芦',
  '笙',
  '禾',
  '墨',
  '柏',
  '柳',
  '桃',
  '云',
  '照',
  '砚',
  '渔',
  '礁',
  '舟',
  '枝',
  '霜',
  '月',
  '雨',
  '澜',
  '浦',
];
const first = [
  '知',
  '南',
  '云',
  '小',
  '时',
  '清',
  '怀',
  '映',
  '听',
  '秋',
  '长',
  '临',
];
const grade = ['无', '一等', '二等', '三等', '四等', '五等'];
const gifts = [
  ['听微', '能从杂声中辨别细响'],
  ['辨风', '能察觉风势的变化'],
  ['识香', '能分清混在一起的气味'],
  ['过目', '能记住初见的纹样'],
];
export function roll(seed, key, n) {
  let x = seed >>> 0;
  for (const c of key) x = Math.imul(x ^ c.charCodeAt(0), 16777619);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) % n;
}
export function newLife(seed) {
  return {
    seed,
    region: null,
    family: null,
    a: null,
    b: null,
    sex: null,
    look: {
      region: -1,
      sex: 0,
      skin: 1,
      face: 1,
      eyes: 1,
      hair: 0,
      color: 0,
      mark: 0,
      trim: 0,
    },
    locks: {},
    made: false,
    typed: {},
    nameIndex: 0,
  };
}
export function choose(d, key, value) {
  if (d[key] === value) return;
  d[key] = value;
  if (key === 'region' || key === 'family') {
    if (key === 'region') d.family = null;
    d.nameIndex = 0;
    d.look.region = d.family === null ? -1 : d.region;
    d.look.trim = 0;
    delete d.locks.trim;
    d.a = null;
  }
  if (key !== 'b') d.b = null;
}
export function appearance(d, i = 0) {
  for (const k of Object.keys(traits)) {
    if (!d.locks[k] && (k !== 'trim' || d.family !== null))
      d.look[k] = roll(d.seed, 'face/' + i + '/' + k, traits[k].length - 1);
  }
}
export function suggest(d, key) {
  const f = d.family ?? -1;
  const k =
    key === 'region' || key === 'sex'
      ? key
      : key === 'family'
        ? 'family' + d.region
        : key === 'a'
          ? 'skill' + f
          : 'bond' + f + '/' + d.a;
  return roll(d.seed, k, key === 'region' ? 3 : key === 'family' ? 4 : 2);
}
export function autoName(d) {
  const index = d.family,
    seq = d.nameIndex;
  const pick = (tag, list) =>
    list[roll(d.seed, 'name/' + index + '/' + tag, list.length)];
  const surname = pick('surname', surnames[index]);
  const end =
    given[(roll(d.seed, 'last' + index, given.length) + seq) % given.length];
  const name =
    d.typed.name ||
    surname + (seq % 3 === 0 ? '' : pick('first' + seq, first)) + end;
  return {
    name,
    nick: d.typed.full ? name : d.typed.nick || '阿' + Array.from(name).at(-1),
  };
}
// Stable per household, independent of UI visits, chosen appearance and memories.
export function innate(d) {
  const random = (label, m) =>
    roll(d.seed, 'birth/' + d.family + '/' + label, m);
  const lineage = [0, 1].map((i) => random('kin' + i, 100) < 26);
  const inherited = lineage.filter(Boolean).length;
  const chance = [10, 50, 85][inherited] + (random('place', 3) - 1) * 10;
  const has = random('born', 100) < Math.max(2, chance);
  const rootIndex = (tag) =>
    random(tag, 100) < 95
      ? random(tag + 'normal', 5)
      : 5 + random(tag + 'extra', 4);
  const main = rootIndex('type');
  const roots = kinds.map((_, i) => {
    if (!has || (i !== main && random('other' + i, 100) >= (i < 5 ? 14 : 2)))
      return 0;
    const q = random('q' + i, 100);
    return 1 + [15, 50, 80, 95].filter((t) => q >= t).length;
  });
  const ability = ['经脉', '体魄', '悟性', '神魂', '心性'].map((title, i) => [
    title,
    1 + random(title, 5),
    [
      '引气时身体能承受多少',
      '长久劳作和锻炼的底子',
      '理解手法的快慢',
      '同时照应细节的能力',
      '受阻时守住选择的能力',
    ][i],
  ]);
  const gift =
    random('gift', 4) === 0 ? gifts[random('which', gifts.length)] : null;
  return {
    roots,
    ability,
    gift,
    awakened: !!gift && random('early', 2) === 1,
    vein: inherited
      ? ['金', '木', '水', '火', '土', '风', '雷', '电', '冰'][main]
      : null,
    body: random('special', 9) === 0 ? '耐寒体质' : '寻常体质',
  };
}
export function readings(t, all = false) {
  const roots = t.roots.flatMap((r, i) =>
    r || all
      ? [
          [
            kinds[i] + '根 · ' + grade[r],
            r ? '能直接感应' + kinds[i] + '气。' : '此根未显。',
          ],
        ]
      : [],
  );
  if (!t.roots.some(Boolean))
    roots.unshift(['无灵根', '可寻炼体传承，也能学借器。']);
  return {
    灵根: roots,
    身心: t.ability.map(([k, g, n]) => [k + ' · ' + grade[g], n + '。']),
    血脉: [
      [
        t.vein ? t.vein + '脉可传' : '无传承血脉',
        t.vein ? '有传给后人的可能，不能替代灵根。' : '无须家传也能学本领。',
      ],
      [
        t.body,
        t.body === '寻常体质' ? '眼下没有特殊体质。' : '比旁人更耐得住寒冷。',
      ],
    ],
    天赋: t.gift
      ? [
          [
            t.gift[0] + (t.awakened ? ' · 已醒' : ' · 未醒'),
            (t.awakened ? '' : '醒后才') + t.gift[1] + '。',
          ],
        ]
      : [['未有天赋', '练出来的手艺也一样靠得住。']],
  };
}
export function materialize(d, id) {
  if ([d.sex, d.family, d.a, d.b].includes(null))
    throw Error('还有往事没有认下');
  const f = d.family;
  const state = {};
  return {
    version: 1,
    id,
    seed: d.seed,
    ...autoName(d),
    family: f,
    a: d.a,
    b: d.b,
    look: { ...d.look, sex: d.sex },
    talent: innate(d),
    household: household(d),
    state,
  };
}

// The family purse is not the child's. All prior expenses are applied just once
// when a draft becomes a save. No random number depends on the choice order.
export function household(d) {
  const f = d.family;
  const num = (label, n) => roll(d.seed, 'house/' + f + '/' + label, n);
  const caregiver = [
    '阿婆',
    '爹娘',
    '姐姐',
    '旧邻',
    '师父',
    '家里人',
    '师叔',
    '戏班',
    '娘',
    '爹',
    '守泉长辈',
    '船棚伙计',
  ][f];
  const kin = [
    [0, 1],
    [0, 1],
    [0, 1],
    [0],
    [0],
    [0, 1, 2],
    [0],
    [0],
    [0, 1],
    [0, 1],
    [0, 1],
    [0],
  ][f];
  const relatives = kin[num('kin', kin.length)];
  const householdCoins = 15 + num('household', 80);
  const debt = num('previous', 4) === 0 ? 1 + num('debt', 12) : 0;
  const own = 12 + num('my-work', 14);
  const paidForTea = f === 1 && d.b === 0;
  const money = paidForTea ? 0 : own;
  const familyOnly = [3, 4, 6, 7, 11].includes(f);
  const care = relatives
    ? '另有' + relatives + '位亲人常来往。'
    : '平日跟着' + caregiver + '过活。';
  return {
    caregiver,
    relatives,
    householdCoins,
    debt,
    money,
    teaCost: paidForTea ? own : 0,
    entrusted: f === 0 ? 6 : 0,
    notes: [
      [caregiver, care],
      [
        '自己攒的',
        paidForTea
          ? '攒下的' + own + '文已用来买茶。'
          : '自己攒下了' + money + '文。',
      ],
      [
        familyOnly ? '公账' : '家用',
        (familyOnly ? '公账' : '家里') +
          '有' +
          householdCoins +
          '文。' +
          (debt ? '旧欠' + debt + '文，另记。' : '没有另欠的钱。'),
      ],
      ...(f === 0 ? [['袖中六文', '阿婆托还的六文，不能当作船钱。']] : []),
    ],
  };
}
