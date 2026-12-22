import { test } from 'node:test';
import assert from 'node:assert/strict';
import { families } from '../opening/stories.js';

// 每行对应一个已有存档的家庭编号。前两列分别是两次选择在原稿表里的简称。
const routes = [
  ['灶边的阿婆', '卖面/挑货', '留筷/开席', '独自看锅/雪路挑担'],
  ['铺里的爹娘', '零卖/赶集', '买下/托售', '分户小账/篓底试茶'],
  ['山上的家人', '记水/寻泉', '架镜/借镜', '听水断续/循苔寻泉'],
  ['我吃百家饭', '修廊/跟班', '接钥匙/让钥匙', '编席补顶/听锣收幕'],
  ['药铺后门', '药簿/药箱', '早窗/晚灯', '辨认押记/出诊备箱'],
  ['碗行栈门', '喜碗/船碗', '行印/师名', '对花配碗/试摞挑底'],
  ['守潮院门', '听弦/探沟', '敲钟/引船', '听弦校音/探沟试水'],
  ['戏棚布门', '牵马/打鼓', '茶楼/回棚', '牵线操马/碗鼓配戏'],
  ['补网的娘', '收缆/守灯', '补网/起网', '湿缆上桩/看尺辨潮'],
  ['看铺的爹', '赊米/修船', '合装/单寄', '认货抵账/看水排货'],
  ['守泉的家人', '下泉/药田', '挂牌/交牌', '循沟查水/看土辨旱'],
  ['船棚的伙计', '学钉/叫渡', '做艇/留客', '听板查钉/隔湾叫渡'],
];

test('十二户的四十八种清晨由本户两次回答共同确定', () => {
  assert.equal(families.length, routes.length);
  const morning = new Set();
  for (const [i, [name, first, second, skills]] of routes.entries()) {
    const f = families[i];
    assert.equal(f.name, name);
    assert.equal(f.geo, ['上游', '港镇', '远岛'][Math.floor(i / 4)]);
    assert.equal(f.kind, ['手艺', '商户', '修行', '无亲照料'][i % 4]);
    assert.equal(f.day, i < 4 ? '初二' : '初一');
    assert.equal(f.variants.length, 4);
    for (const a of [0, 1]) {
      for (const b of [0, 1]) {
        const v = f.variants[2 * a + b];
        assert.deepEqual(v.source.split(/ [·×] /), [
          first.split('/')[a],
          second.split('/')[b],
        ]);
        assert.equal(v.log.length, 3);
        assert.equal(v.log[0], skills.split('/')[a]);
        assert.ok(v.play.length >= 2);
        morning.add(v.play.join(''));
      }
    }
  }
  assert.equal(morning.size, 48);
});

test('守潮院与戏棚按先手法后回应索引，不能按原稿的行序读取', () => {
  const tide = families[6].variants;
  assert.deepEqual(
    tide.map((v) => v.spot),
    ['院内弦架前', '院门灯架旁', '院门系船处', '院外石阶上'],
  );
  assert.deepEqual(
    tide.map((v) => v.log[2]),
    ['两响鸣钟', '岸边引路', '两响鸣钟', '岸边引路'],
  );
  assert.match(tide[1].play.join(''), /灯.*石柱/);
  assert.match(tide[2].play.join(''), /卖鱼人.*竹节.*空筐/);
  const stage = families[7].variants;
  assert.deepEqual(
    stage.map((v) => v.spot),
    ['棚内曲单前', '戏幕旁', '戏箱边', '幕布后'],
  );
  assert.match(stage[1].play.join(''), /马腿.*拆开/);
  assert.match(stage[2].play.join(''), /茶楼.*蹄声/);
});

test('确认后的回应保留约期、交还和钱物去向', () => {
  assert.match(families[0].ui.ba[0], /初八/);
  assert.match(families[1].ui.ba[0], /船钱得另筹/);
  assert.match(families[1].ui.ba[1], /初四午前.*货款.*余包/);
  assert.match(families[2].ui.ba[0], /初八由她还/);
  assert.match(families[2].ui.ba[1], /初八你来归还/);
  assert.match(families[3].ui.ba[0], /初七.*一季/);
  assert.match(families[5].ui.ba[1], /答应送头批/);
  assert.match(families[7].ui.ba[0], /改约得退钱/);
  assert.match(families[8].ui.knot, /头拨渔船走前得还灯/);
  for (const v of families[8].variants) assert.equal(v.log[2], '借灯待还');
  for (const v of families[11].variants) assert.equal(v.spot, '新棚门口');
});

function short(text, max = 25) {
  assert.equal(typeof text, 'string');
  const line = text.replace('{name}', '甲乙丙丁戊己');
  assert.ok(line.trim().length && [...line].length <= max, line);
  assert.doesNotMatch(line, /[{}]|纪元|轮回|转世|初始属性|[\r\n]/);
}

test('物签、呼唤、行记和每步显示的短句符合字数限制', () => {
  for (const f of families) {
    for (const s of [f.name, f.geo, f.cue, f.kind, f.day]) short(s, 6);
    const { ui } = f;
    for (const s of [f.question, ui.care, ui.conf, ui.knot, ui.call]) short(s);
    assert.match(ui.call, /\{name\}/);
    for (const pair of [
      f.skill,
      f.bond,
      ui.props,
      ui.props2,
      ui.sa,
      ui.ba,
      ui.link,
    ]) {
      assert.equal(pair.length, 2);
      assert.notEqual(pair[0], pair[1]);
      for (const s of pair)
        short(s, [ui.sa, ui.ba, ui.link].includes(pair) ? 25 : 4);
    }
    for (const v of f.variants) {
      short(v.spot, 6);
      short(v.caller, 6);
      short(v.wake);
      assert.match(v.wake, /\{name\}/);
      for (const s of v.log) short(s, 4);
      for (const s of v.play) short(s);
    }
  }
});
