import './style.css';
import './memory.css';
import {
  animateMemory,
  drawGesture,
  gestureFor,
  hangTool,
  hasGesture,
} from './thread.js';
import { choices } from './choices.js';
import { families } from './stories.js';
import { drawPortrait, drawWalker } from './portrait.js';
import { createWaterReflection } from './water.js';
import {
  sound as rawSound,
  setAmbience,
  stopAmbience,
  setVolume,
} from './audio.js';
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
const backgrounds = [river, port, island];
const REGION_AUDIO = ['river', 'port', 'island'];
const SKIN_SWATCHES = ['#ffe1c3', '#ffcf9f', '#ebb17c', '#bc704d'];
const HAIR_SWATCHES = ['#242131', '#4a333b', '#754133'];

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
setVolume(settings.volume);

// ── State ───────────────────────────────────────────────────────────────────

const doors = [
  '锅边有张矮凳，刚好够我踩着学抻面。',
  '爹娘算一天的账，我替他们拨回算珠。',
  '家里人在山上修行，姐姐提灯来接我。',
  '这家添一碗，那家添一双筷子。',
  '白天跟师父认药，夜里守着药炉。',
  '一家人靠这满栈的瓷碗过活。',
  '跟师叔守潮，天没亮就得听钟。',
  '戏班走到哪儿，我和小满就睡到哪儿。',
  '娘教我补网，先从认线头学起。',
  '跟爹守铺，来船的日子最忙。',
  '一家人守着泉眼，夜里轮流听水。',
  '我和阿芦睡船棚，抬头就能数清补丁。',
];

let draft,
  page = 'title',
  panel = '',
  preview = null,
  quick = false,
  priorFace = false,
  young = false,
  faceDrawer = false;

let nameField = 'name',
  cat = '灵根',
  index = 0,
  showAll = false,
  rerolls = 0,
  undo = null,
  slotIndex = 0,
  backup = false;

let cleanup = null,
  loading = false,
  reply = '',
  replyNext = null,
  notice = '',
  noticeTimer = null,
  lastTap = 0;

// Persistent stage references (kept alive across preview/trait updates)
let stageRefs = null;
let stopGesture;
let gesture = null;
let lastPlateKey = '';
let lastPlateBgKey = '';
let lastToolKey = '';
let talentCache = null;
let waterCtrl = null;
let waterCanvasEl = null;

let soundPlayed = false;
function sound(kind = 'click') {
  soundPlayed = true;
  rawSound(kind);
}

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
const lookup = (sel) => app.querySelector(sel);

const clicks = [];
function btn(label, fn, cls = '', attrs = '') {
  return (
    '<button type="button" class="' +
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

function showNotice(msg) {
  notice = msg;
  if (noticeTimer) clearTimeout(noticeTimer);
  if (stageRefs?.toast) {
    stageRefs.toast.textContent = msg;
    stageRefs.toast.hidden = !msg;
  }
  if (msg) {
    noticeTimer = setTimeout(() => {
      notice = '';
      if (stageRefs?.toast) stageRefs.toast.hidden = true;
    }, 2800);
  }
}

// ── Persistent Stage & Cinematic Camera ─────────────────────────────────────

function ensureStage() {
  if (stageRefs && app.contains(stageRefs.stage)) return;
  app.innerHTML =
    '<div class="stage" aria-hidden="true">' +
    '<div class="sky" style="background-image:url(' +
    sky +
    ')"></div>' +
    '<div class="art"><div class="camera"><div class="plate"></div></div></div>' +
    '<div class="vignette"></div>' +
    '<div class="dust"></div>' +
    '<div class="veil"></div>' +
    '</div>' +
    '<div class="camera aim"></div><div class="ui"></div>' +
    '<div class="toast" role="alert" hidden></div>';
  stageRefs = {
    stage: app.querySelector('.stage'),
    aim: app.querySelector('.aim'),
    plate: app.querySelector('.plate'),
    veil: app.querySelector('.veil'),
    ui: app.querySelector('.ui'),
    toast: app.querySelector('.toast'),
  };
  lastPlateKey = '';
  lastPlateBgKey = '';
  lastToolKey = '';
}

function flashVeil(mode = 'ink') {
  if (!settings.motion || !stageRefs?.veil) return;
  const v = stageRefs.veil;
  v.className = mode === 'dawn' ? 'veil dawn-flash' : 'veil flash';
  // Force reflow so transition from flash back to 0 always plays
  void v.offsetWidth;
  requestAnimationFrame(() => {
    v.className = 'veil';
  });
}

function getCoords() {
  if (page === 'region')
    return [
      [19, 55],
      [49, 46],
      [83, 34],
    ];
  if (page === 'family')
    return [
      [15, 52],
      [39, 44],
      [62, 48],
      [85, 52],
    ];
  if (page === 'a') return positions[draft.family];
  if (page === 'b')
    return [
      [29, 60],
      [72, 60],
    ];
  return [];
}

function syncBackdrop(transitionMode = null) {
  ensureStage();
  if (page === 'title') {
    if (lastPlateKey !== 'title') {
      if (lastPlateKey) flashVeil('ink');
      lastPlateKey = 'title';
    }
    syncCamera();
    return;
  }
  const origin = page === 'region' || page === 'family';
  const slot = origin
    ? page === 'region'
      ? 0
      : draft.region + 1
    : (draft.family ?? -1) % 4;
  const uri =
    origin || draft.family === null ? coast : backgrounds[draft.region];
  const q = slot === -1 ? 0 : slot;
  const plateKey = page + ':' + uri + ':' + q;

  if (lastPlateKey && lastPlateKey !== plateKey && transitionMode !== 'none') {
    flashVeil(transitionMode || (page === 'wake' ? 'dawn' : 'ink'));
  }
  const bgKey = uri + ':' + q;
  if (lastPlateBgKey !== bgKey) {
    stageRefs.plate.style.backgroundImage = 'url(' + uri + ')';
    stageRefs.plate.style.backgroundPosition =
      (q % 2 ? 99.5 : 0.5) + '% ' + (q < 2 ? 0.5 : 99.5) + '%';
    lastPlateBgKey = bgKey;
  }
  lastPlateKey = plateKey;
  syncCamera();
}

function syncCamera() {
  if (!stageRefs) return;
  // Both persistent planes inherit the same transform, including during a pan.
  const cam = app;
  const focusable =
    !panel &&
    !reply &&
    preview !== null &&
    ['region', 'family', 'a', 'b'].includes(page);
  if (!focusable || !settings.motion) {
    cam.style.setProperty('--cam-ox', '50%');
    cam.style.setProperty('--cam-oy', '50%');
    cam.style.setProperty('--cam-tx', '0%');
    cam.style.setProperty('--cam-ty', '0%');
    cam.style.setProperty('--cam-s', '1');
    return;
  }
  const coords = getCoords();
  const pt = coords[preview];
  if (!pt) return;
  const [x, y] = pt;
  const scale = page === 'family' ? 1.09 : page === 'region' ? 1.07 : 1.06;
  // Gentle nudge so focused doorway/prop moves softly toward center without revealing edges
  const tx = Math.max(-2.2, Math.min(2.2, (50 - x) * 0.06));
  const ty = Math.max(-1.8, Math.min(1.8, (50 - y) * 0.05));
  cam.style.setProperty('--cam-ox', x + '%');
  cam.style.setProperty('--cam-oy', y + '%');
  cam.style.setProperty('--cam-tx', tx.toFixed(2) + '%');
  cam.style.setProperty('--cam-ty', ty.toFixed(2) + '%');
  cam.style.setProperty('--cam-s', String(scale));
}

function syncAmbience() {
  if (page === 'play') {
    stopAmbience();
    return;
  }
  if (page === 'title') {
    stopAmbience();
    return;
  }
  if (page === 'region') {
    setAmbience(preview !== null ? REGION_AUDIO[preview] : 'wind');
  } else if (page === 'face') {
    setAmbience('water');
  } else if (page === 'wake') {
    setAmbience('dawn');
  } else if (draft?.region !== null && draft?.region !== undefined) {
    setAmbience(REGION_AUDIO[draft.region]);
  }
}

function stopWater() {
  if (waterCtrl) {
    waterCtrl.stop();
    waterCtrl = null;
  }
  waterCanvasEl = null;
}

// ── Navigation & Flow ───────────────────────────────────────────────────────

function open(which = '') {
  showNotice('');
  panel = which;
  paint();
}

function go(p, transitionMode = null) {
  const prevPage = page;
  if (prevPage === 'face' && p !== 'face') stopWater();
  page = p;
  showNotice('');
  panel = '';
  preview = null;
  reply = '';
  gesture = null;
  if (p === 'face') faceDrawer = false;
  if (quick && ['a', 'b'].includes(page)) preview = suggest(draft, page);
  if (p === 'wake' && prevPage !== 'wake') sound('latch');
  else if (p === 'face' && prevPage !== 'face') sound('water');
  syncBackdrop(transitionMode);
  syncAmbience();
  paint();
}

function say(text, next, kind = null) {
  gesture = kind === null ? null : { kind, elapsed: 0, contact: false };
  reply = text;
  replyNext = next;
  preview = null;
  syncCamera();
  paint();
}

function home() {
  cleanup?.();
  cleanup = null;
  stopWater();
  stopAmbience();
  draft = null;
  talentCache = null;
  loading = false;
  stageRefs = null;
  reload();
  go('title');
  syncPadLoop();
}

function begin() {
  draft = newLife(randomId());
  quick = priorFace = young = showAll = faceDrawer = false;
  undo = null;
  rerolls = 0;
  sound('yes');
  go('region', 'ink');
}

function back() {
  if (loading) return;
  sound('back');
  if (panel) {
    open(panel === 'abandon' ? 'pause' : '');
    return;
  }
  if (reply) {
    gesture = null;
    reply = '';
    paint();
    return;
  }
  if (preview !== null) {
    preview = null;
    syncCamera();
    syncAmbience();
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

function answer(i) {
  if (preview !== i) {
    if (page === 'region') sound(REGION_AUDIO[i]);
    else sound('click');
    preview = i;
    syncCamera();
    syncAmbience();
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
    const isA = page === 'a';
    choose(draft, page, i);
    const next = () => go(isA ? 'b' : 'wake', isA ? 'ink' : 'dawn');
    const effect = isA ? current().ui.sa[i] : current().ui.ba[i];
    const advance = () =>
      isA && !quick ? say(current().ui.link[i], next) : next();
    say(effect, advance, gestureFor(draft.family, isA ? 'a' : 'b', i));
  }
}

// ── Views ───────────────────────────────────────────────────────────────────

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

function control() {
  const scanDoors =
    !reply && page === 'family'
      ? btn(
          '找一找',
          () => {
            preview = preview === null ? 0 : (preview + 1) % 4;
            sound('click');
            syncCamera();
            paint();
          },
          'soft scan-doors',
        )
      : '';
  const localFate =
    !reply && ['region', 'family'].includes(page)
      ? btn(
          '此处随缘',
          () => {
            preview = suggest(draft, page);
            if (page === 'region') sound(REGION_AUDIO[preview]);
            else sound('click');
            syncCamera();
            syncAmbience();
            paint();
          },
          'soft',
        )
      : '';
  return (
    '<div class="corner">' +
    btn('返回', back, 'soft') +
    '</div><div class="side">' +
    scanDoors +
    localFate +
    btn('全凭天意', () => open('fate'), 'soft') +
    btn('Ⅱ', () => open('pause'), 'soft pause', 'aria-label="暂停"') +
    '</div>'
  );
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
            '竹筒蓄满，咚地叩上青石。',
            '摇橹收桨，船舷轻轻挨上木桩。',
            '白浪退开，碎石滚过一滩。',
          ][preview]
        : fam
          ? doors[draft.region * 4 + preview]
          : choices[draft.family][page][preview];
  const prompt = first
    ? '最早记得的，是哪处水声？'
    : fam
      ? families[draft.region * 4].question
      : isA
        ? u.conf
        : u.knot;
  const tag = first
    ? '听水'
    : fam
      ? origins[draft.region]
      : (quick ? origins[draft.region] + ' · ' + current().name + ' · ' : '') +
        (isA ? '十三岁' : '再后来');
  const coords = getCoords();

  let html =
    '<div class="poem"><div class="kicker">' +
    safe(tag) +
    '</div><h1>' +
    safe(prompt) +
    '</h1></div>';

  stageRefs.aim.innerHTML =
    '<div class="hotspots ' +
    (fam ? 'doors' : '') +
    '">' +
    list
      .map((txt, i) => {
        const on = preview === i;
        const dim = preview !== null && !on;
        const prop = first || fam ? '' : (isA ? u.props : u.props2)[i];
        const [x, y] = coords[i];
        return btn(
          (prop && hasGesture(draft.family)
            ? '<canvas class="prop-art" width="200" height="86" aria-hidden="true"></canvas>'
            : '<i class="mark" aria-hidden="true"></i>') +
            '<span class="plaque">' +
            (prop ? '<small>' + safe(prop) + '</small>' : '') +
            safe(txt) +
            '</span>',
          () => answer(i),
          'pin' +
            (on ? ' on' : '') +
            (dim ? ' dim' : '') +
            (prop && y >= 60 ? ' low' : ''),
          'aria-label="' +
            safe(txt) +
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
    warning = '改选后，后面的往事会重来';

  const hint = fam
    ? '哪扇门前有人应你'
    : first
      ? '指一处听听'
      : '选一件拿在手里';

  if (preview !== null)
    html +=
      '<div class="bottom">' +
      caption((quick ? '天意 · ' : '') + desc) +
      (warning ? '<div class="caution">' + warning + '</div>' : '') +
      flex(
        btn(
          '再看看',
          () => {
            preview = null;
            sound('back');
            syncCamera();
            syncAmbience();
            paint();
          },
          'soft',
        ) +
          btn(
            first ? '就在这儿' : fam ? '认下这家' : list[preview],
            () => answer(preview),
            'gold',
            'data-confirm',
          ),
      ) +
      '</div>';
  else html += '<div class="hint">' + hint + '</div>';

  if (!first && !fam)
    html +=
      '<div class="self-frame"><canvas class="self" width="208" height="208"></canvas></div>';
  return html;
}

// ── Minimal Water Reflection Character Creator ("水影照面") ─────────────────

function toggleSex(s) {
  const wasNull = draft.sex === null;
  const hair = draft.look.hair;
  equipSex(s);
  if (!wasNull) draft.look.hair = hair;
  young = false;
  sound('water');
  paintFaceControlsOnly(wasNull);
}

function buildFaceControlsHtml() {
  const d = draft;
  const editableParts = Object.keys(traits).filter(
    (t) => !priorFace || t !== 'trim',
  );

  function memorize() {
    undo = { look: { ...d.look }, locks: { ...d.locks } };
  }

  function stepTrait(k, delta) {
    const count = traits[k].length - 1;
    setTrait(k, (d.look[k] + delta + count) % count);
  }

  function setTrait(k, val) {
    if (d.look[k] === val && d.locks[k]) return;
    memorize();
    d.look[k] = val;
    d.locks[k] = true;
    sound('water');
    paintFaceControlsOnly(false, '红结系好，换貌时保留');
  }

  function toggleKnot(k) {
    memorize();
    d.locks[k] = !d.locks[k];
    sound('click');
    paintFaceControlsOnly(
      false,
      d.locks[k] ? '红结系好，换貌时保留' : '红结松开，换貌时随缘',
    );
  }

  function rerollLook() {
    const unlocked = editableParts.filter((k) => !d.locks[k]);
    if (!unlocked.length) {
      sound('back');
      paintFaceControlsOnly(false, '已全选定');
      return;
    }
    memorize();
    appearance(d, ++rerolls);
    sound('water');
    paintFaceControlsOnly();
  }

  function finish() {
    d.made = true;
    sound('yes');
    if (priorFace) {
      fortune();
      return;
    }
    go(d.a === null ? 'a' : d.b === null ? 'b' : 'wake');
  }

  function knotBtn(k) {
    const tied = !!d.locks[k];
    return btn(
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">' +
        (tied
          ? '<path d="M10 10 6 5H3v5l4 2 5-2 5 2 4-2V5h-3l-4 5M11 12l-3 5H5m8-5 2 7h3"/><path fill="currentColor" stroke="#ffd884" d="m12 7 3 3-3 3-3-3z"/>'
          : '<path d="M2 15h4l4-6 3 1M22 8h-4l-4 6-3-1"/>') +
        '</svg>',
      () => toggleKnot(k),
      'knot' + (tied ? ' tied' : ''),
      'data-focus="knot-' +
        k +
        '" aria-pressed="' +
        tied +
        '" aria-label="' +
        traits[k][0] +
        (tied ? '已系结，点击松开' : '未系结，点击系结') +
        '" title="' +
        (tied ? '已系结 · 点此松开' : '系结保留此项') +
        '"',
    );
  }

  function stepperRow(k) {
    const opts = traits[k];
    const val = d.look[k];
    return (
      '<div class="trait-row">' +
      '<span class="trait-label">' +
      opts[0] +
      '</span>' +
      '<div class="stepper">' +
      btn(
        '‹',
        () => stepTrait(k, -1),
        'step',
        'aria-label="上一个' + opts[0] + '"',
      ) +
      '<span class="step-val">' +
      opts[val + 1] +
      '</span>' +
      btn(
        '›',
        () => stepTrait(k, 1),
        'step',
        'aria-label="下一个' + opts[0] + '"',
      ) +
      '</div>' +
      knotBtn(k) +
      '</div>'
    );
  }

  function swatchRow(k, colors) {
    const opts = traits[k];
    const val = d.look[k];
    return (
      '<div class="trait-row">' +
      '<span class="trait-label">' +
      opts[0] +
      '</span>' +
      '<div class="swatches">' +
      colors
        .map((hex, idx) =>
          btn(
            '',
            () => setTrait(k, idx),
            'swatch' + (val === idx ? ' on' : ''),
            'style="--sw:' +
              hex +
              '" aria-label="' +
              opts[idx + 1] +
              '" title="' +
              opts[idx + 1] +
              '" aria-pressed="' +
              (val === idx) +
              '"',
          ),
        )
        .join('') +
      '</div>' +
      knotBtn(k) +
      '</div>'
    );
  }

  if (d.sex === null) {
    return (
      '<div class="likeness first-ask">' +
      '<h1>水里有个人</h1>' +
      flex(
        btn('男', () => toggleSex(0), 'soft') +
          btn('女', () => toggleSex(1), 'soft') +
          btn('随缘', () => toggleSex(suggest(d, 'sex')), 'gold'),
      ) +
      '</div>'
    );
  }

  // Fine adjustments replace the three core rows instead of extending the panel.
  const extras = ['color', 'face', 'mark', ...(priorFace ? [] : ['trim'])];
  function showTrait(k) {
    faceDrawer = k;
    sound('click');
    paintFaceControlsOnly();
  }

  function revert() {
    if (!undo) return;
    d.look = { ...undo.look, sex: d.sex, region: d.look.region };
    d.locks = undo.locks;
    undo = null;
    sound('back');
    paintFaceControlsOnly();
  }

  const rows = faceDrawer
    ? '<div class="fine-tabs">' +
      extras
        .map((k) =>
          btn(
            traits[k][0],
            () => showTrait(k),
            'option' + (k === faceDrawer ? ' active' : ''),
            'aria-pressed="' + (k === faceDrawer) + '"',
          ),
        )
        .join('') +
      '</div>' +
      (faceDrawer === 'color'
        ? swatchRow('color', HAIR_SWATCHES)
        : stepperRow(faceDrawer))
    : stepperRow('hair') +
      stepperRow('eyes') +
      swatchRow('skin', SKIN_SWATCHES);

  return (
    '<div class="likeness">' +
    '<div class="likeness-head">' +
    '<div class="seg" role="group" aria-label="男女">' +
    btn(
      '男',
      () => toggleSex(0),
      d.sex === 0 ? 'on' : '',
      'aria-pressed="' + (d.sex === 0) + '"',
    ) +
    btn(
      '女',
      () => toggleSex(1),
      d.sex === 1 ? 'on' : '',
      'aria-pressed="' + (d.sex === 1) + '"',
    ) +
    btn('随缘', () => toggleSex(suggest(d, 'sex'))) +
    '</div>' +
    '<div class="drawer-toggle">' +
    btn(
      faceDrawer ? '收起细调' : '细调',
      () => showTrait(faceDrawer ? false : extras[0]),
      'text-btn',
      'data-focus="drawer" aria-expanded="' + !!faceDrawer + '"',
    ) +
    '</div></div>' +
    '<div class="trait-list">' +
    rows +
    '</div>' +
    '<div class="face-actions">' +
    btn('随缘换貌', rerollLook, 'soft', 'title="仅换未系朱结之处"') +
    btn('撤销', revert, 'text-btn', undo ? '' : 'disabled') +
    btn(priorFace ? '余下随缘' : '就这样', finish, 'gold') +
    '</div></div>'
  );
}

function buildFigureColHtml() {
  const d = draft;
  if (d.sex === null) return '<div class="figure-col"></div>';
  return (
    '<div class="figure-col">' +
    '<canvas class="walker-canvas" width="168" height="208"></canvas>' +
    (priorFace
      ? '<small>十五岁</small>'
      : btn(
          young ? '看十五岁' : '看当时',
          () => {
            young = !young;
            sound('water');
            paintFaceControlsOnly();
          },
          'soft age-btn',
          'data-focus="age"',
        )) +
    '</div>'
  );
}

function syncFaceCanvases() {
  if (waterCanvasEl && !waterCtrl) {
    waterCtrl = createWaterReflection(waterCanvasEl);
  }
  if (waterCtrl) {
    waterCtrl.update({
      look: draft.look,
      young: !priorFace && young,
      unformed: draft.sex === null,
      region: draft.family === null ? -1 : draft.region,
      motion: settings.motion,
    });
  }
  const walk = stageRefs?.ui?.querySelector('.walker-canvas');
  if (walk && draft.sex !== null) {
    const wctx = walk.getContext('2d');
    wctx.clearRect(0, 0, walk.width, walk.height);
    drawWalker(
      wctx,
      draft.look,
      84,
      198,
      !priorFace && young ? 148 : 190,
      0,
      'down',
    );
  }
}

// Re-render ONLY the controls and standing figure on "face" so the live water canvas never resets!
function paintFaceControlsOnly(bigRipple = false, hint = '') {
  if (
    page !== 'face' ||
    panel ||
    !stageRefs?.ui?.querySelector('.face-stage')
  ) {
    paint();
    return;
  }
  clicks.length = 0;
  const stageEl = stageRefs.ui.querySelector('.face-stage');
  const focusKey = (el) =>
    el?.dataset.focus || el?.getAttribute('aria-label') || el?.textContent;
  const focused = focusKey(stageEl.querySelector('button:focus-visible'));
  const existingControls = stageRefs.ui.querySelector('.corner');
  if (existingControls) {
    const cornerWrap = document.createElement('div');
    cornerWrap.innerHTML = control();
    const [nextCorner, nextSide] = Array.from(cornerWrap.children);
    if (nextCorner)
      stageRefs.ui.querySelector('.corner')?.replaceWith(nextCorner);
    if (nextSide) stageRefs.ui.querySelector('.side')?.replaceWith(nextSide);
  }
  const figWrap = document.createElement('div');
  figWrap.innerHTML = buildFigureColHtml();
  stageEl.querySelector('.figure-col')?.replaceWith(figWrap.firstChild);

  const likeWrap = document.createElement('div');
  likeWrap.innerHTML = buildFaceControlsHtml();
  stageEl.querySelector('.likeness')?.replaceWith(likeWrap.firstChild);

  const note = stageEl.querySelector('.water-note');
  if (note) {
    note.setAttribute('aria-live', 'polite');
    note.textContent =
      hint || (draft.sex === null ? '先辨男女，水影自明' : '轻点水面可起涟漪');
  }
  if (focused) {
    const match = [...stageEl.querySelectorAll('button:enabled')].find(
      (el) => focusKey(el) === focused,
    );
    (match || stageEl.querySelector('.drawer-toggle button'))?.focus({
      preventScroll: true,
    });
  }
  syncFaceCanvases();
  if (bigRipple && waterCtrl) waterCtrl.ripple(0.5, 0.56, 1.35);
}

// ── Wake Scene (Fifteen Years Old) ──────────────────────────────────────────

function wake() {
  const { name, nick } = autoName(draft);
  return (
    '<div class="waking">' +
    '<canvas class="me" width="416" height="416"></canvas>' +
    '<div class="call">' +
    '<div class="call-meta">' +
    '<span>' +
    safe(current().day) +
    '清晨</span>' +
    '<span class="sep" aria-hidden="true">·</span>' +
    '<span>' +
    safe(variant().caller) +
    '</span>' +
    '</div>' +
    '<h1>' +
    safe(variant().wake.replace('{name}', nick)) +
    '</h1>' +
    '</div>' +
    '</div>' +
    '<div class="bottom">' +
    flex(
      btn(
        safe(name),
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

// ── Modal Sheets (Name, Talent, Household, Settings, Saves, Pause, Fate) ───

function namePanel() {
  const values = autoName(draft);
  const isName = nameField === 'name';
  function save() {
    const text = lookup('input').value.trim();
    if (
      [...text].length > (isName ? 6 : 4) ||
      /[\u0000-\u001f\u007f]/u.test(text)
    ) {
      lookup('.name-info').textContent = '字数多了，换短些的吧。';
      return;
    }
    if (text && text !== values[nameField]) {
      draft.typed[nameField] = text;
      if (!isName) draft.typed.full = false;
    }
    sound('yes');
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
      (isName ? '名不过六字 · 改姓不改亲缘' : '熟人唤此名 · 不过四字') +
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
  const key = `${draft.seed}|${draft.family}|${draft.b}|${showAll ? 1 : 0}`;
  if (!talentCache || talentCache.key !== key) {
    talentCache = {
      key,
      house: { 家中: household(draft).notes },
      talent: readings(innate(draft), showAll),
    };
  }
  const book = cat === '家中' ? talentCache.house : talentCache.talent;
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
          safe(entry[0]) +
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
          '<span class="page-num">' +
          (index + 1) +
          ' / ' +
          entries.length +
          '</span>' +
          btn('收起', () => open(), 'gold'),
      ),
    'sheet',
  );
}

function settingsPanel() {
  function update(key, value) {
    settings[key] = value;
    if (key === 'volume') {
      setVolume(value);
      syncAmbience();
    }
    try {
      localStorage.setItem('journey.settings', JSON.stringify(settings));
    } catch {
      showNotice('这次改动只在当前页面生效。');
    }
    sound(key === 'volume' ? 'water' : 'click');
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
          () =>
            update('volume', Math.max(0, +(settings.volume - 0.1).toFixed(2))),
          'circle',
          'aria-label="减小声音"',
        ) +
          btn(
            settings.volume
              ? '声音 ' + Math.round(settings.volume * 100)
              : '已静音',
            () => update('volume', settings.volume ? 0 : 0.3),
            'value',
          ) +
          btn(
            '＋',
            () =>
              update(
                'volume',
                Math.min(1, +(settings.volume + 0.1).toFixed(2)),
              ),
            'circle',
            'aria-label="增大声音"',
          ),
      ) +
      '<div class="settings-grid">' +
      toggles
        .map(([k, t]) =>
          btn(
            '<span>' +
              t +
              '</span><span class="toggle-state">' +
              (settings[k] ? '开' : '关') +
              '</span>',
            () => update(k, !settings[k]),
            'toggle-btn' + (settings[k] ? ' on' : ''),
          ),
        )
        .join('') +
      '</div>' +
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
        '<strong class="page-num">' +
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
        : caption('这份存档已损坏')) +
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
        caption('本地存储暂不可用，临时试玩只保留到关闭页面。') +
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
        caption('这一世还没落定，要回云海吗？') +
          flex(
            btn('留在这里', () => open(), 'gold') + btn('回云海', home, 'soft'),
          ),
        'sheet',
      );
    case 'fate':
      return box(
        caption('只补未定之事，两回往事仍等你点头。') +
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
  return '';
}

// ── Main Render Loop (Preserves Persistent Stage!) ──────────────────────────

function paint() {
  if (page === 'play') return;
  ensureStage();
  clicks.length = 0;

  // Stop live water loop if we left the face screen or opened a blocking sheet
  if (page !== 'face' || panel || loading) stopWater();

  app.className =
    'opening ' +
    page +
    (settings.large ? ' large' : '') +
    (settings.contrast ? ' contrast' : '') +
    (settings.motion ? '' : ' still') +
    (panel ? ' blocked' : '') +
    (reply ? ' answer' : '') +
    (!quick && preview !== null ? ' previewing' : '') +
    (hasGesture(draft?.family) && (page === 'a' || page === 'b')
      ? ' granny'
      : '');

  syncBackdrop('none');

  stopGesture?.();
  stopGesture = null;
  const toolKey =
    hasGesture(draft?.family) &&
    (page === 'b' || (page === 'a' && reply && !gesture))
      ? `${draft.family}:${draft.a}`
      : '';
  if (toolKey !== lastToolKey) {
    stageRefs.plate.replaceChildren();
    if (toolKey) {
      const prop = document.createElement('canvas');
      prop.className =
        draft.family === 6
          ? 'hanging-tool tide'
          : draft.family === 11
            ? 'hanging-tool shed'
            : 'hanging-tool';
      prop.width = 100;
      prop.height = 166;
      hangTool(prop, draft.a, draft.family);
      stageRefs.plate.append(prop);
    }
    lastToolKey = toolKey;
  }
  stageRefs.aim.replaceChildren();
  let html = '';
  if (loading) {
    html = '<div class="wait">' + seal() + '</div>';
  } else if (panel) {
    html = overlay();
  } else {
    const topBar = page === 'title' ? '' : control();
    if (page === 'title') html = menu();
    else if (reply)
      html =
        topBar +
        (gesture !== null
          ? '<div class="memory-shot"><canvas width="360" height="184" aria-hidden="true"></canvas></div>'
          : '') +
        '<div class="bottom">' +
        caption(reply) +
        btn('继续', replyNext, 'gold next-line') +
        '</div>';
    else if (page === 'face') {
      html =
        topBar +
        '<div class="face-stage">' +
        buildFigureColHtml() +
        '<div class="water-col">' +
        '<canvas class="water-canvas" aria-label="水中倒影，轻点可起涟漪"></canvas>' +
        '<span class="water-note">' +
        (draft.sex === null ? '先辨男女，水影自明' : '轻点水面可起涟漪') +
        '</span>' +
        '</div>' +
        buildFaceControlsHtml() +
        '</div>';
    } else if (page === 'wake') html = topBar + wake();
    else html = topBar + scene();
  }

  stageRefs.ui.innerHTML = html;
  stageRefs.aim.querySelectorAll('.prop-art').forEach((canvas, i) => {
    drawGesture(canvas, gestureFor(draft.family, page, i), draft.look, 0, true);
  });
  const action = lookup('.memory-shot canvas');
  if (action) {
    stopGesture = animateMemory(
      action,
      gesture,
      draft.look,
      settings.motion && !quick,
      sound,
    );
  }

  if (sessionStore) {
    stageRefs.ui.insertAdjacentHTML(
      'beforeend',
      '<span class="temporary">临时试玩</span>',
    );
  }

  // Draw pixel portraits with scene-harmonized ambient lighting
  const mood =
    page === 'wake'
      ? 'dawn'
      : draft?.region === 0
        ? 'river'
        : draft?.region === 1
          ? 'port'
          : draft?.region === 2
            ? 'island'
            : null;
  for (const c of stageRefs.ui.querySelectorAll('.me,.self')) {
    drawPortrait(
      c.getContext('2d'),
      draft.look,
      c.width / 2,
      c.height,
      c.height,
      c.classList.contains('self') ? page === 'a' : false,
      mood,
    );
  }

  // Mount live water reflection canvas on face screen
  if (page === 'face' && !panel && !loading) {
    waterCanvasEl = stageRefs.ui.querySelector('.water-canvas');
    if (waterCanvasEl) {
      waterCanvasEl.addEventListener('click', (ev) => {
        const rect = waterCanvasEl.getBoundingClientRect();
        const nx = (ev.clientX - rect.left) / rect.width;
        const ny = (ev.clientY - rect.top) / rect.height;
        sound('water');
        waterCtrl?.ripple(nx, ny, 1.1);
      });
    }
    syncFaceCanvases();
  }

  if (panel === 'name') {
    const inp = lookup('input');
    inp?.focus();
    inp?.select();
  }
}

// ── Launch Playable World ───────────────────────────────────────────────────

// The save button, autosave and 'main menu' share this path. Keep the notice
// outside the changing scene so it survives returning to the title.
function announceFork() {
  document.querySelector('.fork-note')?.remove();
  const note = document.createElement('div');
  note.className = 'fork-note';
  note.setAttribute('role', 'status');
  note.textContent = '另一页已保存，这份进度已另存。';
  document.body.append(note);
  setTimeout(() => note.remove(), 4400);
}

async function play(saved, create = false) {
  if (loading) return;
  const prev = page;
  loading = true;
  showNotice('');
  stopWater();
  stopAmbience();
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
          announceFork();
          return true;
        }
        saved.id = oldId;
        return false;
      } catch {
        return false;
      }
    };

    page = 'play';
    stopPadLoop();
    stageRefs = null;
    app.replaceChildren();
    app.className = 'playing';
    cleanup = startPlay(app, saved, { home, persist, sound, settings });
    if (create && (!disk || !disk.write(saved, true))) {
      cleanup();
      cleanup = null;
      page = prev;
      loading = false;
      syncPadLoop();
      open('temporary');
      return;
    }
    loading = false;
  } catch (err) {
    console.error(err);
    page = prev;
    loading = false;
    reload();
    syncAmbience();
    syncPadLoop();
    paint();
    showNotice('场景未能打开，请重试。');
  }
}

// ── Unified Pointer, Keyboard & Gamepad Input ───────────────────────────────

app.addEventListener('click', (e) => {
  if (loading || page === 'play') return;
  const el = e.target.closest('button[data-do]');
  if (el && app.contains(el)) {
    const now = performance.now();
    // A second touch on the next line is a page turn. Keep the longer
    // double-click guard on decisions, back, and mouse navigation.
    const turningPage = e.pointerType === 'touch' && el.matches('.next-line');
    if (
      e.detail > 1 &&
      now - lastTap < (turningPage ? 120 : 260) &&
      !el.matches('.step, .scan-doors')
    )
      return;
    lastTap = now;
    soundPlayed = false;
    clicks[Number(el.dataset.do)]?.();
    if (!soundPlayed) rawSound('click');
    return;
  }
  // Clicking empty stage cancels active preview cleanly (per design spec)
  if (
    !panel &&
    !reply &&
    preview !== null &&
    !e.target.closest('.bottom, .corner, .side, .ink, .water-canvas')
  ) {
    preview = null;
    sound('back');
    syncCamera();
    syncAmbience();
    paint();
  }
});

// Subtle wood-tick hover feedback on hotspots (desktop)
app.addEventListener(
  'pointerenter',
  (e) => {
    if (loading || page === 'play' || panel) return;
    if (e.target.matches?.('.pin')) sound('hover');
  },
  true,
);

function direction(delta) {
  const list = Array.from(app.querySelectorAll('.pin,button')).filter(
    (e) => !e.disabled,
  );
  const currentIndex = list.indexOf(document.activeElement);
  const target =
    currentIndex < 0
      ? lookup('.pin') || list[0]
      : list[(currentIndex + delta + list.length) % list.length];
  if (target?.classList.contains('pin')) {
    const index = [...app.querySelectorAll('.pin')].indexOf(target);
    if (preview !== index) answer(index);
    app.querySelectorAll('.pin')[index]?.focus({ preventScroll: true });
  } else target?.focus({ preventScroll: true });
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

let lastPad = '';
let padRaf = null;
function hasConnectedGamepad() {
  try {
    const pads = navigator.getGamepads?.();
    if (!pads) return false;
    for (let i = 0; i < pads.length; i++) if (pads[i]) return true;
  } catch {}
  return false;
}
function stopPadLoop() {
  if (padRaf !== null) {
    cancelAnimationFrame(padRaf);
    padRaf = null;
  }
  lastPad = '';
}
function syncPadLoop() {
  if (page === 'play' || !hasConnectedGamepad()) {
    stopPadLoop();
    return;
  }
  if (padRaf === null) padRaf = requestAnimationFrame(pad);
}
function pad() {
  padRaf = null;
  if (page === 'play') return;
  let pads;
  try {
    pads = navigator.getGamepads?.();
  } catch {
    return;
  }
  let gamepad = null;
  if (pads) {
    for (let i = 0; i < pads.length; i++) {
      if (pads[i]) {
        gamepad = pads[i];
        break;
      }
    }
  }
  if (!gamepad) {
    lastPad = '';
    return;
  }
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
  if (key && lastPad !== key) {
    if (key === 'pause' && draft) open(panel ? '' : 'pause');
    else
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true }),
      );
  }
  lastPad = key;
  padRaf = requestAnimationFrame(pad);
}

paint();
if ('getGamepads' in navigator) {
  addEventListener('gamepadconnected', syncPadLoop);
  addEventListener('gamepaddisconnected', syncPadLoop);
  syncPadLoop();
}
