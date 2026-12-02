import { CONFIG } from './config';
import type { World } from './world';
import type { TaleChoice, TaleDefinition } from './sect-tales';

export const romanceCast = [
  { id: 'd0', name: '陆青崖' },
  { id: 'd4', name: '钱多多' },
];
export const vowPracticeMultiplier = 1.2;
export const vowBreakthroughMood = 20;
export const vowTerms = `两人在同一处修炼时，所得修为多两成。一人突破，另一人的心境最多增加 ${vowBreakthroughMood} 点。`;
function pair(w: World) {
  return romanceCast.map((actor) =>
    w.disciples.find((d) => d.id === actor.id)!,
  );
}
function bond(w: World, amount: number, tag?: string) {
  const [lu, qian] = pair(w);
  for (const [a, b] of [
    [lu, qian],
    [qian, lu],
  ]) {
    const rel = (a.relations[b.id] ??= { value: 0, tags: [] });
    rel.value = Math.min(100, rel.value + amount);
    if (tag && !rel.tags.includes(tag)) rel.tags.push(tag);
  }
}
function exclusiveVow(w: World) {
  const [lu, qian] = pair(w);
  return [
    [lu, qian],
    [qian, lu],
  ].some(([a, b]) =>
    Object.entries(a.relations).some(
      ([id, r]) =>
        id !== b.id &&
        r.tags.includes('道侣') &&
        w.disciples.some((d) => d.id === id && d.remainingSeasons > 0),
    ),
  )
    ? '尚有在世道侣，两人不另立新契。'
    : null;
}
const partAsFriends: TaleChoice = {
  id: 'friends',
  label: '让他们各自收回一半螺壳',
  ending: '一人半声潮',
  consequence: '两人留下知音信物，关系 +8。',
  receipt:
    '钱多多把螺一分为二。陆青崖试着吹了吹自己的半片，漏风，只能发出一声很短的哨响。山路那头很快也响了一声。后来他们一直拿这个叫对方吃饭。',
  effect: (w) => bond(w, 8, '半螺知音'),
};
export const romanceStory: TaleDefinition = {
  id: 'romance',
  title: '借我一声潮',
  premise:
    '本宗弟子钱多多替同门陆青崖记剑风，留音螺却把收剑后的一句私话带回了账房。',
  first: 'shell',
  cast: romanceCast,
  unlockHint: '第二季起，陆青崖与钱多多都在山时可读。',
  unlocked: (w) => w.tick >= CONFIG.stepsPerRound,
  nodes: {
    shell: {
      title: '螺腹里的人',
      text: '钱多多本想用留音螺记下剑风，好找出陆青崖哪一式最费灵力。夜里螺口贴上他耳朵，传出的却是收剑以后那句很轻的「你怎么还没来」。余下全是潮声。他把螺换到另一只耳边，又听了一遍。天亮，陆青崖来讨螺，他问掌门借个清静地方。',
      choices: [
        {
          id: 'speak',
          label: '把廊下留给他们，当面问',
          receipt:
            '钱多多把螺倒扣在桌上：「昨日等的是我，还是给你送磨剑石的人？」陆青崖说：「你上个月就送齐了。」',
          next: 'rain',
          delay: 5,
          consequence: '两人当面说开，关系 +4。',
          effect: (w) => bond(w, 4),
        },
        {
          id: 'letter',
          label: '让钱多多借灯写一封回信',
          receipt:
            '钱多多写了三张，最后只留一句「明早还来么」。他怕纸太轻压不住，拿出了自己最喜欢的那枚歪铜钱。',
          next: 'letter',
          delay: 5,
          consequence: '先留一封私信，由陆青崖亲自回。',
        },
      ],
    },
    rain: {
      title: '剑鞘也会怕雨',
      text: '再碰面时，廊下正落着大雨。陆青崖提着一柄木剑来赴约，说当年师父只教他持剑求胜，没教过他怎么问一个人愿不愿意留下。钱多多把伞递过去：「那你先学问。我有我的差事，不会天天来给你撑伞。」',
      choices: [
        {
          id: 'share',
          label: '借出传音砂，让他们合炼一对螺扣',
          cost: { stone: 6 },
          receipt:
            '第一只螺扣试音，传来钱多多报药价的声音。陆青崖听完了整本账，才记起自己原本要试的是剑诀。',
          next: 'vow',
          delay: 8,
          consequence: '两人约好择日来见掌门。',
        },
        {
          id: 'walk',
          label: '让两人共撑这一把伞走回去',
          receipt:
            '陆青崖收了剑，举伞一直送他到库门。分别时他终于问出口。钱多多自己把下一次相会的日子圈在了账页上。',
          next: 'vow',
          delay: 8,
        },
      ],
    },
    letter: {
      title: '少一文钱的账',
      text: '回信是一张欠条。陆青崖写「欠一文」，落款却是两人的名字。钱多多笑得把算盘珠拨乱了：「这呆子，连欠谁都写不明白。」纸背还有一行小字，约他月出时到崖边，说往后要不要同路，请他自己选。',
      choices: [
        {
          id: 'meeting',
          label: '替钱多多收一回晚账，让他赴约',
          cost: { stone: 4 },
          receipt:
            '钱多多提早到了。陆青崖已经等在那里，腰间挂着一只怎么也穿不正的铜钱结。钱多多凑过去，替他把结打好。',
          next: 'vow',
          delay: 8,
        },
        {
          id: 'answer',
          label: '替他送回账页，请陆青崖再等一刻',
          receipt:
            '打烊的时候，陆青崖就在最后一个客人后面排着队。他把一文钱放到柜上：「我来销账，也来见你。」',
          next: 'lettersEnd',
          delay: 8,
        },
      ],
    },
    vow: {
      title: '给两个人留一格',
      text: '陆青崖先开口：「我想与你结契。」钱多多合上账本：「我愿意。我的算盘照打，你的剑照练。你若想慢慢来，咱们也还有许多晚饭可吃。」两人这才向掌门借册。他们商量好了，今日若落款，就在山中作道侣。若到提笔时还紧张，就各拿一半螺壳，先把约好的晚饭吃完。',
      choices: [
        {
          id: 'vow',
          label: '为两人见证道侣契',
          ending: '剑穗系铜钱',
          receipt:
            '钱多多签完字，发现陆青崖给他留的位置比自己大一倍。「我名字笔画没那么多。」陆青崖这次接得很快：「留给你以后添字。」两人各牵着契书的一角走出了主殿。',
          consequence: '两人关系 +18，结为道侣。' + vowTerms,
          unavailable: exclusiveVow,
          effect: (w) => bond(w, 18, '道侣'),
        },
        partAsFriends,
      ],
    },
    lettersEnd: {
      title: '第一封家书',
      text: '两人不想把亲近拿到主殿上去说。钱多多托掌门保管一只小木匣：「有时他闭关，有时我忙得抬不起头。想说的话丢在这里，总有人拆。」陆青崖已经往里塞了第一封，抬头端端正正写着「多多亲启」。',
      choices: [
        {
          id: 'letters',
          label: '在账案旁给他们留一个信匣',
          ending: '山中有来信',
          receipt:
            '匣子里后来有剑谱边角、有涨跌的草价、有两行毫无用处的月色。钱多多最珍惜的是那句「今日也想见你」，因为陆青崖没把它写在任何剑诀的背面。',
          consequence: '两人关系 +14，各恢复 8 点心境，留下潮书之约。',
          effect: (w) => {
            bond(w, 14, '潮书之约');
            for (const d of pair(w))
              d.needs.mood = Math.min(100, d.needs.mood + 8);
          },
        },
        partAsFriends,
      ],
    },
  },
};
