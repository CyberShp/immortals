import type { TaleChoice, TaleDefinition } from './sect-tales';

const publicVerdict: TaleChoice = {
  id: 'public-verdict',
  label: '应白芷所请，邀三宗戒律长老会审',
  ending: '温石庄雪冤',
  receipt:
    '白芷亲自呈上杀令和泉契。三宗戒律长老废去严寄白的掌案之位，判他终身囚于镇印台，泉契归还温石门人。渡志重录了死者的师承和姓名。白芷念到父母那一行停了下来，陶四娘接着替她读完。宗门声望增加 8。',
  consequence: '公布两件原证，幸存者可以隐名。宗门声望增加 8。',
  effect(w) {
    w.resources.reputation += 8;
  },
};

const challenge: TaleChoice = {
  id: 'challenge',
  label: '出资安葬故门，请戒律长老见证白芷问剑',
  cost: { stone: 8 },
  ending: '渡头还剑',
  receipt:
    '严寄白先交还泉契，再按温石旧礼封住高出白芷的修为，在问衡堂前应约身死。白芷独自去师祠还剑，给父母各斟了一碗酒。陶四娘没去看这场问剑。宗门给的抚葬银，她拿去为渡边的同门换了有名字的墓牌。',
  consequence: '严寄白应白芷的生死剑约，先还泉契。宗门承担抚葬费。',
};

export const vengeanceStory: TaleDefinition = {
  id: 'vengeance',
  title: '提前一夜的讣帖',
  premise:
    '本宗弟子白芷出身温石庄。幼年随父母和同门修习水法，每到初一便去灵泉换灯。归泉宗吞并温石庄那夜，母亲把她推上渡船，父亲和师兄还守在岸上。渡志只记了“庄毁于泉火”。如今掌管本宗渡务的陶四娘，带来一张为温石全门报丧的旧帖。',
  first: 'notice',
  unlockHint: '主殿升到二级，渡务长老陶四娘会携旧帖来找白芷。',
  unlocked: (w) =>
    w.buildings.some(
      (building) => building.id === 'B_HALL' && building.level >= 2,
    ),
  cast: [{ id: 'd2', name: '白芷' }],
  nodes: {
    notice: {
      title: '先盖下的日戳',
      text: '白芷把讣帖翻过来。背面是收帖日戳，比师门遇劫早一天。她伸手去摸温石的鱼形门印：“那晚我娘还给我留了饭。谁先知道她活不过明天？”陶四娘说自己当日执舟，渡房还存着另一联凭单。白芷请掌门给她几日，好把这件事问清楚。',
      choices: [
        {
          id: 'listen',
          label: '借茶室给白芷，请四娘讲第二条船',
          next: 'ferry',
          delay: 2,
          receipt:
            '陶四娘说自己划过两趟。说到第二趟时她把茶碗搁下。白芷把记录用的纸收起来，给她续上热茶。',
        },
        {
          id: 'fetch-register',
          label: '拨往返船资，准白芷去渡房查另一联',
          cost: { stone: 6 },
          next: 'registry',
          delay: 4,
          receipt:
            '白芷乘船到归泉宗的渡房。值簿弟子带她开了旧柜，另一联凭单还缀在线装簿上。',
        },
      ],
    },
    ferry: {
      title: '没写进渡簿的人',
      text: '头一趟送的是归泉宗传令弟子。第二趟，白芷和两个小师弟躲在船舱里。白芷记得娘临走前往四娘怀里塞过东西。四娘这才取出那道杀令：“你娘从祠堂揭下来的。船上另两个孩子如今都拜了新师门，愿不愿再用旧名字，由他们自己说。”',
      choices: [
        {
          id: 'protect-names',
          label: '为白芷封存船册，只调杀令与泉契',
          next: 'sealed',
          delay: 3,
          receipt:
            '白芷收好杀令，和四娘一同给船册贴了封条。掌门凭讣帖上的过渡编号调来相应的泉契。',
        },
        {
          id: 'invite-families',
          label: '请四娘转交白芷写给两位师弟的信',
          next: 'assembly',
          delay: 5,
          receipt:
            '白芷只在信末署了旧名。一个师弟如今在本宗船坊修船，愿亲自认契。另一个只托四娘转交家印，他还要回分院药圃教新弟子辨草。',
        },
      ],
    },
    registry: {
      title: '渡钱十七文',
      text: '渡簿上，归泉宗掌案长老严寄白替传令弟子付过十七文。两联骑缝处正好拼成一尾鱼。同日的泉契把温石灵泉划进严寄白的私堂。白芷问值簿弟子讨了纸：“我能证明是他得了泉。是谁下令灭我师门，我还少一件凭据。”',
      choices: [
        {
          id: 'request-letter',
          label: '托四娘来堂，与白芷核对令书',
          next: 'sealed',
          delay: 3,
          receipt:
            '四娘认得鱼尾的纹路，取出白芷母亲交给她的杀令。白芷把船册交还给她：“带去问罪的，令和契就够了。”',
        },
        {
          id: 'visit-ferry',
          label: '准白芷携泉契回渡，听四娘讲完当夜',
          next: 'ferry',
          delay: 2,
          receipt:
            '白芷带着泉契回到旧渡。陶四娘把船系回当年的木桩，让她摸了摸舱板上给孩子透气的小窗。',
        },
      ],
    },
    sealed: {
      title: '问衡堂的两件原证',
      text: '杀令写着“收温石泉，庄中各姓不留”。白芷并排摊开两件原证，严寄白的押印都缺了同一个角。这位归泉宗掌案长老认了罪：“令和讣帖是同一晚写的。泉火那两个字，是我让填的。”白芷收起船册：“我愿出堂作证。若他敢应温石的生死剑约，我也有句话要当面问他。”',
      choices: [publicVerdict, challenge],
    },
    assembly: {
      title: '一块没有刻字的碑',
      text: '归泉宗送来原契，船坊师弟一眼认出自家的地。白芷让归泉宗掌案长老严寄白看契书与杀令上缺了角的押印。他认下夺泉灭门的罪，也认下了提前写好的讣帖。陶四娘指着空碑问他：“你还记得那天死了谁？”白芷握着师弟托来的家印：“我可以问剑、去会审，也愿陪他回故门。师弟的名字刻不刻，我不能替他答。”',
      choices: [
        {
          id: 'return-spring',
          label: '依白芷和师弟所请，主持还泉议偿',
          ending: '温石渡重新开船',
          receipt:
            '归泉宗革去严寄白的长老位，罚他余生在温石渡偿役。船坊师弟给父母立了碑，药圃的师弟只收回泉地。白芷从四娘手里接过旧药仓的钥匙，上头还系着母亲的蓝布条。她把药仓托给本宗，年年为故门弟子留一个取药的口子。灵草仓容增加 20。',
          consequence:
            '幸存者自行收契、立碑。山门代管药仓，二级主殿的灵草仓容增加 20。',
          effect(w) {
            // The store limit scales with hall level; this chapter opens at level two.
            w.capacity.herb += 10;
          },
        },
        publicVerdict,
        challenge,
      ],
    },
  },
};
