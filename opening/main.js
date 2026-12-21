import './style.css';
import { families } from './stories.js';
import { drawPortrait, drawWalker } from './portrait.js';
import { archive } from './archive.js';
import {
  household,
  appearance,
  traits,
  newLife,
  choose,
  origins,
  suggest,
  autoName,
  innate,
  readings,
  materialize,
} from './life.js';
import logo from '../sail.svg';
import coast from './assets/coast.webp';
import river from './assets/river.webp';
import port from './assets/port.webp';
import island from './assets/island.webp';
import sky from './assets/sky.webp';

const app = document.querySelector('#app');
const lookup = (sel) => app.querySelector(sel);
const backgrounds = [river, port, island];
const settings = {
  volume: 0.27,
  large: false,
  contrast: false,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  subtitles: true,
};
let disk,
  slots = [],
  storageError = false,
  sessionStore;
function tempStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(i) {
      return Array.from(map.keys())[i];
    },
    getItem(k) {
      return map.get(k) ?? null;
    },
    setItem(k, v) {
      map.set(k, v);
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}
function beginTemporary() {
  sessionStore = tempStorage();
  reload();
  if (draft) go('wake');
  else begin();
}
function reload() {
  try {
    disk = archive(sessionStore || window.localStorage);
    slots = disk.list();
    storageError = false;
  } catch {
    storageError = true;
  }
}
reload();
try {
  Object.assign(
    settings,
    JSON.parse(localStorage.getItem('journey.settings') || '{}'),
  );
} catch {}
let audio;
function sound(kind = 'click') {
  try {
    if (!settings.volume) return;
    audio ||= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime;
    const notes = {
      click: [494],
      yes: [392, 587, 784],
      river: [660, 440],
      port: [140, 110],
      island: [330, 294, 392],
    };
    (notes[kind] || notes.click).forEach((pitch, i) => {
      const g = audio.createGain(),
        o = audio.createOscillator(),
        time = t + i * 0.1;
      o.type = 'sine';
      o.frequency.value = pitch;
      o.connect(g).connect(audio.destination);
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(0.16 * settings.volume, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.62);
      o.start(time);
      o.stop(time + 0.63);
    });
  } catch {}
}
let draft,
  page = 'title',
  panel = '',
  preview = null,
  quick = false,
  priorFace = false,
  young = false,
  feature = 'hair';
let nameField = 'name',
  cat = '灵根',
  index = 0,
  showAll = false,
  rerolls = 0,
  undo,
  slotIndex = 0,
  backup = false;
let cleanup,
  loading = false,
  reply = '',
  replyNext,
  notice = '',
  lastTap = 0;
const randomId = () => crypto.getRandomValues(new Uint32Array(1))[0];
const safe = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        ch
      ],
  );
const current = () => families[draft?.family];
const variant = () => current().variants[draft.a * 2 + draft.b];
const clicks = [];
function btn(label, fn, cls = '', attrs = '') {
  return (
    '<button class="' +
    cls +
    '" data-do="' +
    (clicks.push(fn) - 1) +
    '" ' +
    attrs +
    '>' +
    label +
    '</button>'
  );
}
const caption = (text, style = '') =>
  '<div class="caption ' + style + '">' + safe(text) + '</div>';
const menuLink = (text, fn, selected = false) =>
  btn(
    '<span>' + text + '</span>',
    fn,
    'menu-link' + (selected ? ' picked' : ''),
  );
const flex = (s, cls = '') => '<div class="flex ' + cls + '">' + s + '</div>';
const seal = () => '<img class="seal" src="' + logo + '" alt="">';
const box = (inner, cls = '') =>
  '<div class="ink ' + cls + '">' + inner + '</div>';
function open(which = '') {
  notice = '';
  panel = which;
  paint();
}
function go(p) {
  page = p;
  notice = '';
  panel = '';
  preview = null;
  reply = '';
  if (quick && ['a', 'b'].includes(page)) preview = suggest(draft, page);
  paint();
}
function say(text, next) {
  reply = text;
  replyNext = next;
  preview = null;
  paint();
}
function home() {
  cleanup?.();
  cleanup = null;
  draft = null;
  loading = false;
  reload();
  go('title');
}
function begin() {
  draft = newLife(randomId());
  quick = priorFace = young = showAll = false;
  undo = null;
  rerolls = 0;
  go('region');
}
function menu() {
  const latest = slots.find((s) => s.data);
  return (
    '<div class="menu">' +
    seal() +
    (latest ? menuLink('继续游戏', () => play(latest.data), true) : '') +
    menuLink(
      '新建游戏',
      storageError ? () => open('temporary') : begin,
      !latest,
    ) +
    (slots.length
      ? menuLink('读取存档', () => {
          slotIndex = 0;
          backup = false;
          open('slots');
        })
      : '') +
    menuLink('游戏设置', () => open('settings')) +
    (storageError ? btn('存档未读到 · 重试', home, 'warning') : '') +
    '</div>'
  );
}
function back() {
  if (loading) return;
  if (panel) {
    open(panel === 'abandon' ? 'pause' : '');
    return;
  }
  if (reply) {
    reply = '';
    paint();
    return;
  }
  if (preview !== null) {
    preview = null;
    paint();
    return;
  }
  if (page === 'title') return;
  if (page === 'region') {
    open('abandon');
    return;
  }
  quick = false;
  if (page === 'face' && priorFace) {
    priorFace = false;
    go(draft.region === null ? 'region' : 'family');
    return;
  }
  const prev = {
    family: 'region',
    face: 'family',
    a: 'face',
    b: 'a',
    wake: 'b',
  };
  go(prev[page]);
}
function equipSex(s) {
  draft.look.sex = draft.sex = s;
  if (!draft.made && !draft.locks.hair) draft.look.hair = s === 1 ? 1 : 0;
}
function fortune(faceFirst = false) {
  quick = true;
  if (faceFirst && draft.family === null) {
    priorFace = true;
    go('face');
    return;
  }
  if (draft.sex === null) equipSex(suggest(draft, 'sex'));
  if (!draft.made) {
    appearance(draft, 0);
    draft.made = true;
  }
  if (draft.region === null) choose(draft, 'region', suggest(draft, 'region'));
  if (draft.family === null) {
    undo = null;
    choose(draft, 'family', draft.region * 4 + suggest(draft, 'family'));
  }
  priorFace = false;
  if (draft.a === null) go('a');
  else if (draft.b === null) go('b');
  else go('wake');
}
function control() {
  return (
    '<div class="corner">' +
    btn('‹ 返回', back, 'soft') +
    '</div><div class="side">' +
    (['region', 'family'].includes(page)
      ? btn(
          '此处随缘',
          () => {
            preview = suggest(draft, page);
            paint();
          },
          'soft',
        )
      : '') +
    btn('全凭天意', () => open('fate'), 'soft') +
    btn('Ⅱ', () => open('pause'), 'soft pause', 'aria-label="暂停"') +
    '</div>'
  );
}
function answer(i) {
  if (preview !== i) {
    if (page === 'region') sound(['river', 'port', 'island'][i]);
    preview = i;
    paint();
    return;
  }
  sound('yes');
  if (page === 'region') {
    choose(draft, 'region', i);
    go('family');
  } else if (page === 'family') {
    const id = draft.region * 4 + i;
    if (id !== draft.family) undo = null;
    choose(draft, 'family', id);
    priorFace = false;
    young = false;
    say(current().ui.care, () => go('face'));
  } else {
    const a = page === 'a';
    choose(draft, page, i);
    const next = () => go(a ? 'b' : 'wake');
    const effect = a ? current().ui.sa[i] : current().ui.ba[i];
    const advance = () =>
      a && !quick ? say(current().ui.link[i], next) : next();
    say(effect, advance);
  }
}
const positions = [
  [
    [33, 68],
    [78, 47],
  ],
  [
    [30, 72],
    [74, 60],
  ],
  [
    [32, 78],
    [78, 70],
  ],
  [
    [27, 59],
    [73, 41],
  ],
  [
    [23, 71],
    [78, 68],
  ],
  [
    [32, 67],
    [78, 72],
  ],
  [
    [21, 44],
    [78, 69],
  ],
  [
    [36, 50],
    [78, 76],
  ],
  [
    [26, 58],
    [75, 54],
  ],
  [
    [30, 71],
    [73, 52],
  ],
  [
    [31, 62],
    [72, 63],
  ],
  [
    [27, 68],
    [72, 61],
  ],
];
function scene() {
  const first = page === 'region',
    fam = page === 'family',
    isA = page === 'a',
    u = current()?.ui;
  const list = first
    ? origins
    : fam
      ? families
          .slice(draft.region * 4, draft.region * 4 + 4)
          .map((f) => f.name)
      : isA
        ? current().skill
        : current().bond;
  const desc =
    preview === null
      ? ''
      : first
        ? [
            '竹筒满了，咚地叩上青石。',
            '摇橹人收桨，船舷轻轻挨上木桩。',
            '白浪退下，碎石滚了一滩。',
          ][preview]
        : fam
          ? families[draft.region * 4 + preview].ui.care
          : (isA ? u.sa : u.ba)[preview];
  const prompt = first
    ? '我最早记得的，是哪儿的水声？'
    : fam
      ? families[draft.region * 4].question
      : isA
        ? u.conf
        : u.knot;
  const tag = first
    ? '家乡'
    : fam
      ? origins[draft.region]
      : (quick ? origins[draft.region] + ' · ' + current().name + '　' : '') +
        (isA ? '十三岁' : '再后来');
  const coords = first
    ? [
        [19, 55],
        [49, 46],
        [83, 34],
      ]
    : fam
      ? [
          [14, 53],
          [38, 43],
          [61, 48],
          [85, 53],
        ]
      : isA
        ? positions[draft.family]
        : [
            [29, 60],
            [72, 60],
          ];
  let html =
    '<div class="poem"><small>' + tag + '</small><h1>' + prompt + '</h1></div>';
  html +=
    '<div class="hotspots ' +
    (fam ? 'doors' : '') +
    '">' +
    list
      .map((txt, i) => {
        const on = preview === i;
        const prop = first || fam ? '' : (isA ? u.props : u.props2)[i];
        const [x, y] = coords[i];
        return btn(
          '<i></i><span>' +
            (prop ? '<small>' + prop + '</small>' : '') +
            txt +
            '</span>',
          () => answer(i),
          'pin' + (on ? ' on' : ''),
          'aria-label="' +
            txt +
            '" aria-pressed="' +
            on +
            '" style="--x:' +
            x +
            '%;--y:' +
            y +
            '%"',
        );
      })
      .join('') +
    '</div>';
  let warning = '';
  if (
    preview !== null &&
    ((first &&
      draft.region !== null &&
      draft.region !== preview &&
      draft.family !== null) ||
      (fam && draft.family !== null && draft.family % 4 !== preview) ||
      (isA && draft.a !== null && draft.a !== preview && draft.b !== null))
  )
    warning = '改选后重答往事';
  const hint = fam
    ? '点一处门前，看谁来接你'
    : first
      ? '轻点水声来处'
      : '点物件细看';
  if (preview !== null)
    html +=
      '<div class="bottom">' +
      caption((quick ? '天意 · ' : '') + desc) +
      flex(
        (warning ? '<small>' + warning + '</small>' : '') +
          btn(
            '再看看',
            () => {
              preview = null;
              paint();
            },
            'soft',
          ) +
          btn(
            first ? '在这里' : fam ? '认下这家' : list[preview],
            () => answer(preview),
            'gold',
            'data-confirm',
          ),
      ) +
      '</div>';
  else html += '<div class="hint">' + hint + '</div>';
  if (!first && !fam)
    html += '<canvas class="self" width="208" height="208"></canvas>';
  return html;
}
function toggleSex(s) {
  equipSex(s);
  young = false;
  paint();
}
function face() {
  const d = draft,
    k = feature,
    opts = traits[k],
    value = d.look[k],
    locked = !!d.locks[k];
  function memorize() {
    undo = { look: { ...d.look }, locks: { ...d.locks } };
  }
  function cycle(x) {
    memorize();
    d.look[k] = (value + x + opts.length - 1) % (opts.length - 1);
    d.locks[k] = true;
    paint();
  }
  function finish() {
    d.made = true;
    if (priorFace) {
      fortune();
      return;
    }
    go(d.a === null ? 'a' : d.b === null ? 'b' : 'wake');
  }
  const parts = Object.keys(traits).filter((t) => !priorFace || t !== 'trim');
  if (!parts.includes(k)) {
    feature = 'hair';
    return face();
  }
  const sex = flex(
    ['男', '女', '随缘']
      .map((s, i) =>
        btn(
          s,
          () => toggleSex(i < 2 ? i : suggest(d, 'sex')),
          d.sex === i ? 'gold' : 'soft',
        ),
      )
      .join(''),
  );
  const bust =
    '<div class="portrait ' +
    (d.sex === null ? 'unformed' : '') +
    '"><div class="water"></div><canvas width="416" height="416"></canvas><div class="shine"></div></div>';
  const age = priorFace
    ? ''
    : btn(
        young ? '看十五岁' : '看当时',
        () => {
          young = !young;
          paint();
        },
        'soft',
      );
  return (
    bust +
    '<div class="likeness">' +
    (d.sex === null
      ? '<h1>水里的人，是我。</h1>' + sex
      : sex +
        flex(
          parts
            .map((p) =>
              btn(
                traits[p][0],
                () => {
                  feature = p;
                  paint();
                },
                'option' + (feature === p ? ' active' : ''),
              ),
            )
            .join(''),
          'features',
        ) +
        flex(
          btn('‹', () => cycle(-1), 'circle', 'aria-label="上一个"') +
            btn(
              (locked ? '◆ ' : '◇ ') + opts[value + 1],
              () => {
                d.locks[k] = !locked;
                paint();
              },
              'value',
              'aria-label="锁定或解开"',
            ) +
            btn('›', () => cycle(1), 'circle', 'aria-label="下一个"'),
          'dial',
        ) +
        '<small>' +
        (locked ? '已锁定 · 点此项解开' : '点此项锁定') +
        '</small>' +
        flex(
          btn(
            '随缘换貌',
            () => {
              memorize();
              appearance(d, ++rerolls);
              paint();
            },
            'soft',
          ) +
            (undo
              ? btn(
                  '撤销',
                  () => {
                    d.look = {
                      ...undo.look,
                      sex: d.sex,
                      region: d.look.region,
                    };
                    d.locks = undo.locks;
                    undo = null;
                    paint();
                  },
                  'soft',
                )
              : '') +
            age,
        ) +
        flex(btn(priorFace ? '余下随缘' : '就这样', finish, 'gold wide'))) +
    '</div>' +
    (d.sex !== null
      ? '<div class="figure"><canvas width="168" height="208"></canvas><small>' +
        (young ? '当时' : '十五岁') +
        '</small></div>'
      : '')
  );
}
function wake() {
  const { name, nick } = autoName(draft);
  return (
    '<div class="waking"><canvas class="me" width="416" height="416"></canvas>' +
    '<div class="call"><small>' +
    current().day +
    '清晨　·　' +
    variant().caller +
    '</small><h1>' +
    safe(variant().wake.replace('{name}', nick)) +
    '</h1></div></div>' +
    '<div class="bottom">' +
    flex(
      btn(
        '姓名　' + safe(name),
        () => {
          nameField = 'name';
          open('name');
        },
        'soft',
        'aria-label="姓名"',
      ) +
        btn(
          '家中',
          () => {
            cat = '家中';
            index = 0;
            open('talent');
          },
          'soft',
        ) +
        btn(
          '看资质',
          () => {
            index = 0;
            cat = '灵根';
            showAll = false;
            open('talent');
          },
          'soft',
        ) +
        btn(
          '应一声',
          () => play(materialize(draft, Date.now() + '-' + randomId()), true),
          'gold',
        ),
    ) +
    '</div>'
  );
}
function namePanel() {
  const values = autoName(draft);
  const isName = nameField === 'name';
  function save() {
    const text = lookup('input').value.trim();
    if (
      [...text].length > (isName ? 6 : 4) ||
      /[\u0000-\u001f\u007f]/u.test(text)
    ) {
      lookup('.name-info').textContent = '太长了，换个短些的称呼吧。';
      return;
    }
    if (text && text !== values[nameField]) {
      draft.typed[nameField] = text;
      if (!isName) draft.typed.full = false;
    }
    open();
  }
  const val = safe(values[nameField]);
  return box(
    flex(
      ['姓名', '小名']
        .map((txt, i) =>
          btn(
            txt,
            () => {
              nameField = i ? 'nick' : 'name';
              paint();
            },
            (i === 0) === isName ? 'active option' : 'option',
          ),
        )
        .join(''),
    ) +
      '<input class="rename" aria-label="' +
      (isName ? '姓名' : '小名') +
      '" value="' +
      val +
      '" autocomplete="off" spellcheck="false">' +
      '<small class="name-info">' +
      (isName ? '一至六字 · 改姓不改亲缘' : '一至四字 · 熟人这样叫你') +
      '</small>' +
      flex(
        (isName
          ? btn(
              '换个名',
              () => {
                draft.nameIndex++;
                delete draft.typed.name;
                paint();
              },
              'soft',
            )
          : btn(
              '叫本名',
              () => {
                draft.typed.full = true;
                open();
              },
              'soft',
            )) +
          btn('取消', () => open(), 'soft') +
          btn('定下', save, 'gold', 'data-name'),
      ),
    'sheet',
  );
}
function talentPanel() {
  const book =
    cat === '家中'
      ? { 家中: household(draft).notes }
      : readings(innate(draft), showAll);
  const entries = book[cat];
  const entry = entries[index];
  function step(diff) {
    index = (index + diff + entries.length) % entries.length;
    paint();
  }
  return box(
    flex(
      Object.keys(book)
        .map((k) =>
          btn(
            k,
            () => {
              cat = k;
              index = 0;
              paint();
            },
            cat === k ? 'option active' : 'option',
          ),
        )
        .join(''),
      'tabs',
    ) +
      flex(
        (entries.length > 1
          ? btn('‹', () => step(-1), 'circle', 'aria-label="上一条"')
          : '') +
          '<strong>' +
          entry[0] +
          '</strong>' +
          (entries.length > 1
            ? btn('›', () => step(1), 'circle', 'aria-label="下一条"')
            : ''),
        'dial',
      ) +
      caption(entry[1]) +
      flex(
        (cat === '灵根'
          ? btn(
              showAll ? '只看实有' : '看全部',
              () => {
                showAll = !showAll;
                index = 0;
                paint();
              },
              'soft',
            )
          : '') +
          '<small>' +
          (index + 1) +
          ' / ' +
          entries.length +
          '</small>' +
          btn('收起', () => open(), 'gold'),
      ),
    'sheet',
  );
}
function settingsPanel() {
  function update(key, value) {
    settings[key] = value;
    try {
      localStorage.setItem('journey.settings', JSON.stringify(settings));
    } catch {
      notice = '本次设置仅在这里生效。';
    }
    sound();
    paint();
  }
  const toggles = [
    ['motion', '动效'],
    ['large', '大字'],
    ['contrast', '高对比'],
    ['subtitles', '环境字幕'],
  ];
  return box(
    '<h2>游戏设置</h2>' +
      flex(
        btn(
          '−',
          () => update('volume', Math.max(0, settings.volume - 0.1)),
          'circle',
          'aria-label="减小音量"',
        ) +
          btn(
            settings.volume
              ? '音量 ' + Math.round(settings.volume * 100)
              : '静音',
            () => update('volume', settings.volume ? 0 : 0.3),
            'value',
          ) +
          btn(
            '＋',
            () => update('volume', Math.min(1, settings.volume + 0.1)),
            'circle',
            'aria-label="增加音量"',
          ),
      ) +
      flex(
        toggles
          .map(([k, t]) =>
            btn(
              t + (settings[k] ? ' · 开' : ' · 关'),
              () => update(k, !settings[k]),
              'option' + (settings[k] ? ' active' : ''),
            ),
          )
          .join(''),
        'settings-grid',
      ) +
      flex(btn('收起', () => open(), 'gold')),
    'sheet',
  );
}
function saves() {
  const item = slots[slotIndex],
    data = backup ? item.backup : item.data;
  function shift(dx) {
    slotIndex = (slotIndex + dx + slots.length) % slots.length;
    backup = false;
    paint();
  }
  return box(
    flex(
      btn('‹', () => shift(-1), 'circle', 'aria-label="上一份"') +
        '<strong>' +
        (slotIndex + 1) +
        ' / ' +
        slots.length +
        '</strong>' +
        btn('›', () => shift(1), 'circle', 'aria-label="下一份"'),
    ) +
      (data
        ? '<h2>' +
          safe(data.name) +
          '</h2>' +
          caption(
            origins[Math.floor(data.family / 4)] +
              ' · ' +
              families[data.family].name,
          ) +
          '<small>' +
          safe(new Date(data.stamp).toLocaleString('zh-CN')) +
          '</small>'
        : caption('存档损坏')) +
      flex(
        btn('返回', () => open(), 'soft') +
          (item.backup
            ? btn(
                backup ? '看原档' : '看备份',
                () => {
                  backup = !backup;
                  paint();
                },
                'soft',
              )
            : '') +
          (data ? btn('读取', () => play(data), 'gold') : ''),
      ),
    'sheet',
  );
}
function overlay() {
  const close = btn('返回', () => open(), 'soft');
  switch (panel) {
    case 'slots':
      return saves();
    case 'temporary':
      return box(
        caption('存储不可用。临时试玩仅保留到本页关闭或刷新。') +
          flex(close + btn('临时试玩', beginTemporary, 'gold')),
        'sheet',
      );
    case 'settings':
      return settingsPanel();
    case 'name':
      return namePanel();
    case 'talent':
      return talentPanel();
    case 'abandon':
      return box(
        caption('这次还没存档，要离开吗？') +
          flex(
            btn('留在这里', () => open(), 'gold') +
              btn('放弃本次', home, 'soft'),
          ),
        'sheet',
      );
    case 'fate':
      return box(
        caption('只补没定下的。两次往事，仍由你点头。') +
          flex(
            (draft.family === null
              ? btn('先定容貌', () => fortune(true), 'soft')
              : '') +
              btn('全交天意', () => fortune(), 'gold') +
              close,
          ),
        'sheet',
      );
    case 'pause':
      return box(
        '<h2>歇一歇</h2>' +
          flex(
            btn('继续', () => open(), 'gold') +
              btn('游戏设置', () => open('settings'), 'soft') +
              btn(
                '跳过演出',
                () => {
                  panel = '';
                  if (reply) replyNext();
                  else paint();
                },
                'soft',
              ),
          ) +
          flex(
            btn('全凭天意', () => open('fate'), 'soft') +
              btn('回主菜单', () => open('abandon'), 'soft'),
          ),
        'sheet',
      );
  }
}
function backdrop() {
  if (page === 'title')
    return '<div class="sky" style="background-image:url(' + sky + ')"></div>';
  const origin = page === 'region' || page === 'family';
  const slot = origin
    ? page === 'region'
      ? 0
      : draft.region + 1
    : (draft.family ?? -1) % 4;
  const uri =
    origin || draft.family === null ? coast : backgrounds[draft.region];
  const q = slot === -1 ? 0 : slot;
  return (
    '<div class="art"><div class="plate" style="background-image:url(' +
    uri +
    ');background-position:' +
    (q % 2 ? 99.5 : 0.5) +
    '% ' +
    (q < 2 ? 0.5 : 99.5) +
    '%"></div></div>'
  );
}
function paint() {
  if (page === 'play') return;
  clicks.length = 0;
  let center = '';
  if (!loading && !panel) {
    if (page === 'title') center = menu();
    else if (reply)
      center =
        '<div class="bottom">' +
        caption(reply) +
        btn('继续', replyNext, 'gold') +
        '</div>';
    else if (page === 'face') center = face();
    else if (page === 'wake') center = wake();
    else center = scene();
  }
  app.className =
    'opening ' +
    page +
    (settings.large ? ' large' : '') +
    (settings.contrast ? ' contrast' : '') +
    (settings.motion ? '' : ' still') +
    (panel ? ' blocked' : '') +
    (reply ? ' answer' : '');
  const content =
    backdrop() +
    '<div class="shade"></div><div class="dust" aria-hidden="true"></div>';
  app.innerHTML =
    content +
    (loading
      ? '<div class="wait">' + seal() + '</div>'
      : panel
        ? overlay()
        : (page === 'title' ? '' : control()) + center) +
    (notice
      ? '<div class="toast" role="alert">' + safe(notice) + '</div>'
      : '');
  for (const c of app.querySelectorAll('.portrait canvas,.me,.self'))
    drawPortrait(
      c.getContext('2d'),
      draft.look,
      c.width / 2,
      c.height,
      c.height,
      c.classList.contains('self') ? page === 'a' : page === 'face' && young,
    );
  if (sessionStore)
    app.insertAdjacentHTML(
      'beforeend',
      '<span class="temporary">临时试玩</span>',
    );
  const walk = lookup('.figure canvas');
  if (walk)
    drawWalker(
      walk.getContext('2d'),
      draft.look,
      84,
      198,
      young ? 146 : 190,
      0,
      'down',
    );
  if (panel === 'name') {
    lookup('input').focus();
    lookup('input').select();
  }
}
async function play(saved, create = false) {
  if (loading) return;
  const prev = page;
  loading = true;
  notice = '';
  paint();
  try {
    const { preparePlay, startPlay } = await import('./play.js');
    await preparePlay(saved);
    const persist = () => {
      try {
        if (disk.write(saved)) return true;
        if (!disk.conflict) return false;
        const oldId = saved.id;
        saved.id = Date.now() + '-' + randomId();
        if (disk.write(saved, true)) {
          window.alert('另一页已保存。此页进度已另存一份。');
          return true;
        }
        saved.id = oldId;
        return false;
      } catch {
        return false;
      }
    };

    page = 'play';
    app.replaceChildren();
    app.className = 'playing';
    cleanup = startPlay(app, saved, { home, persist, sound, settings });
    if (create && (!disk || !disk.write(saved, true))) {
      cleanup();
      cleanup = null;
      page = prev;
      loading = false;
      open('temporary');
      return;
    }
    loading = false;
  } catch (err) {
    console.error(err);
    page = prev;
    loading = false;
    notice = '场景未能打开，请重试。';
    reload();
    paint();
  }
}
app.addEventListener('click', (e) => {
  const el = e.target.closest('button[data-do]');
  if (!el || !app.contains(el) || loading || page === 'play') return;
  const now = performance.now();
  if (e.detail > 1 && now - lastTap < 290) return;
  lastTap = now;
  sound();
  clicks[Number(el.dataset.do)]?.();
});
function direction(delta) {
  const list = Array.from(app.querySelectorAll('.pin,button')).filter(
    (e) => !e.disabled,
  );
  const currentIndex = list.indexOf(document.activeElement);
  const target =
    currentIndex < 0
      ? lookup('.pin') || list[0]
      : list[(currentIndex + delta + list.length) % list.length];
  target?.focus({ preventScroll: true });
}
addEventListener('keydown', (e) => {
  if (
    loading ||
    page === 'play' ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.isComposing ||
    e.keyCode === 229
  )
    return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (!e.repeat) back();
    return;
  }
  if (e.target.tagName === 'INPUT') {
    if (e.key === 'Enter' && !e.repeat) {
      e.preventDefault();
      lookup('[data-name]')?.click();
    }
    return;
  }
  if (['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    if (!e.repeat)
      (
        lookup('button:focus') ||
        lookup('[data-confirm]') ||
        lookup('.gold') ||
        lookup('.menu-link') ||
        lookup('.pin')
      )?.click();
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    direction(['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1);
  }
});
let last = '';
function pad() {
  let gamepad;
  try {
    gamepad = navigator.getGamepads?.()?.[0];
  } catch {
    return;
  }
  if (gamepad && page !== 'play') {
    const key = gamepad.buttons[0]?.pressed
      ? 'Enter'
      : gamepad.buttons[1]?.pressed
        ? 'Escape'
        : gamepad.buttons[9]?.pressed
          ? 'pause'
          : gamepad.buttons[12]?.pressed ||
              gamepad.buttons[14]?.pressed ||
              gamepad.axes.slice(0, 2).some((a) => a < -0.5)
            ? 'ArrowLeft'
            : gamepad.buttons[13]?.pressed ||
                gamepad.buttons[15]?.pressed ||
                gamepad.axes.slice(0, 2).some((a) => a > 0.5)
              ? 'ArrowRight'
              : '';
    if (key && last !== key) {
      if (key === 'pause' && draft) open(panel ? '' : 'pause');
      else
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true }),
        );
    }
    last = key;
  }
  requestAnimationFrame(pad);
}
paint();
if ('getGamepads' in navigator) requestAnimationFrame(pad);
