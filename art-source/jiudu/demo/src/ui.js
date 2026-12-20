/* exported say */
'use strict';
const $ = (id) => document.getElementById(id);
const screenEl = document.querySelector('main');
function resize() {
  screenEl.style.transform =
    'translate(-50%,-50%) scale(' +
    Math.min(innerWidth / 1920, innerHeight / 1080) +
    ')';
}
resize();
window.addEventListener('resize', resize);
let toastUntil = -1,
  hudKey = '';
function toast(str) {
  $('toast').textContent = str;
  toastUntil = time + 2.35;
}
function say(name, str) {
  stop();
  held.clear();
  dialog = name;
  $('dialog').querySelector('b').textContent = name;
  $('dialog').querySelector('span').textContent = str;
  $('dialog').hidden = false;
  ShopSound.chime();
}
function closeTalk() {
  dialog = null;
  $('dialog').hidden = true;
  refreshHUD();
}
const destinations = [
  ['gate', '铺前'],
  ['room', '堂屋'],
  ['rack', '晒面架'],
  ['stone', '石桥'],
  ['river', '水车'],
  ['south', '吊桥'],
  ['view', '山阶'],
  ['east', '东巷'],
];
function taskGoal() {
  return place === 'bridge'
    ? 'return'
    : ['chef', 'pick', 'chef', 'lunch', 'south'][task];
}
function goTask() {
  const target = taskGoal();
  if (target === 'lunch' && place !== 'room') {
    route('room');
    return;
  }
  route(target);
}
function openPanel(which) {
  panel = which;
  held.clear();
  $('panel').hidden = !panel;
  if (!panel) return;
  const box = $('content');
  box.replaceChildren();
  $('panel').querySelector('h1').textContent = {
    map: '山村舆图',
    book: '行记',
    bag: '行囊',
  }[panel];
  const add = (tag, t, cls = '') => {
    const v = document.createElement(tag);
    v.textContent = t;
    v.className = cls;
    box.appendChild(v);
    return v;
  };
  if (panel === 'map') {
    const mini = add('div', '');
    mini.id = 'mini';
    const bg = new Image();
    bg.src = images.outer.src;
    mini.appendChild(bg);
    const pins = [
      [765, 627],
      [720, 445],
      [981, 202],
      [369, 678],
      [510, 486],
      [585, 945],
      [784, 149],
      [1072, 510],
    ];
    const at = (e, a, b) => {
      e.style.left = a / 15 + '%';
      e.style.top = b / 10.49 + '%';
      mini.appendChild(e);
    };
    destinations.forEach(([id, name], i) => {
      const b = document.createElement('button');
      b.textContent = i + 1 + ' ' + name;
      b.onclick = () => {
        if (id === 'south' && place === 'bridge') {
          openPanel('');
          return;
        }
        route(id);
      };
      at(b, ...pins[i]);
    });
    const p =
      place === 'village'
        ? plot(hero.x, hero.y)
        : place === 'room'
          ? [733, 392]
          : [584, 1028];
    at(document.createElement('span'), ...p);
    add('p', '点地名走过去，按方向键接手。红点是你现在的位置。', 'muted');
  } else if (panel === 'book') {
    add(
      'p',
      [
        '初二清早。阿婆在灶前，脚夫已经过桥了。临行前去跟阿婆打声招呼吧。',
        '阿婆让我去屋后收一把细面。穿过堂屋，或沿院墙右边的石路都能到。',
        '收好了细面。趁水还滚着，回到前院把面交给阿婆。',
        '第一碗新麦面。进堂屋坐坐，吃了面再动身。',
        '面吃完了。村南的小路通往悬桥，路上能望见群山。',
      ][task],
    );
    add('button', '去看看', 'go').onclick = () => {
      openPanel('');
      goTask();
    };
    add('button', ShopSound.enabled ? '关闭声音' : '开启声音', 'go').onclick =
      () => {
        ShopSound.toggle();
        openPanel('book');
      };
    add(
      'p',
      'WASD 或方向键行走　 Shift 快走　 E 互动　 H 隐藏界面　 F 全屏',
      'muted',
    );
  } else {
    add('p', '随身物件');
    add(
      'p',
      task === 2
        ? '晒好的细面　× 1　　带到院里的灶边，交给阿婆。'
        : '布包里只有一只水葫芦。',
    );
    add('button', task === 2 ? '送面给阿婆' : '查看舆图', 'go').onclick = () =>
      task === 2 ? route('chef') : openPanel('map');
  }
}
const marks = {};
for (const [id, label] of Object.entries({
  chef: '阿婆',
  porter: '脚夫',
  front: '进屋',
  back: '后门',
  pick: '晒面架',
  south: '下山 ↓',
  return: '← 回村',
  view: '望山',
})) {
  const b = document.createElement('button');
  marks[id] = b;
  b.setAttribute('aria-label', label);
  if (id === 'chef' || id === 'porter') {
    b.className = 'bubble';
    b.innerHTML =
      '<svg viewBox="0 0 22 18"><path fill="#211623" d="M2 0H20V2H22V13H20V15H12V18H8V15H2V13H0V2H2Z"/><path fill="#fff0a0" d="M2 2H20V12H12L10 16L9 12H2Z"/><path fill="#342238" d="M5 6H7V8H5ZM10 6H12V8H10ZM15 6H17V8H15Z"/></svg>';
  } else b.textContent = label;
  b.onclick = () => (id === 'view' ? interact() : route(id));
  $('markers').appendChild(b);
}
function mark(id, x, y, text) {
  const b = marks[id];
  if (text) set(b, text);
  const u = ((x - cam.x) * 1920) / W,
    v = ((y - cam.y) * 1080) / H;
  if (
    u < 58 ||
    u > 1862 ||
    v < 32 ||
    v > 1048 ||
    (v < 153 && (u < 326 || u > 1610))
  )
    return;
  b.hidden = false;
  b.style.left = Math.round(u) + 'px';
  b.style.top = Math.round(v) + 'px';
}
function set(el, str) {
  if (el.textContent !== str) el.textContent = str;
}
function refreshHUD() {
  const location =
    place === 'room'
      ? '面铺堂屋'
      : place === 'bridge'
        ? '云间悬桥'
        : '山村面铺';
  const chapter =
    place === 'bridge'
      ? '山间歇脚'
      : task > 0 && task < 4
        ? '临行一碗'
        : '两天山路';
  const hint =
    place === 'bridge'
      ? '向左回村'
      : ['下山去旧渡', '去屋后收面', '给阿婆送面', '进屋吃面', '下山去旧渡'][
          task
        ];
  const help =
    {
      back: place === 'room' ? '出门' : '进屋',
      front: place === 'room' ? '出门' : '进屋',
      pick: '取面',
      south: '下山',
      return: '回村',
      view: '远眺',
      river: '细看',
      counter: '细看',
      lunch: '饭桌',
    }[actionHere()] || '交谈';
  const k = [location, chapter, hint, help].join('');
  if (k !== hudKey) {
    hudKey = k;
    $('display').replaceChildren();
    mountPixel($('display'), location, chapter, hint, help);
  }
}
function hud() {
  $('hud').hidden = !showHUD || dialog !== null || !!panel;
  $('toast').hidden = $('hud').hidden || time > toastUntil;
  if ($('hud').hidden) return;
  refreshHUD();
  for (const b of Object.values(marks)) b.hidden = true;
  if (place === 'village') {
    if (hero.y > 55 || hero.x < 900) {
      mark('chef', 1286, 113);
      if (
        Math.abs(hero.x - porter.x) > 102 ||
        hero.y < porter.y - 200 ||
        hero.y > porter.y + 52
      )
        mark('porter', porter.x, porter.y - 171);
      if (hero.x > 1030 && hero.y < 539) mark('front', 1137, 118, '进屋');
    }
    if (hero.y < 79) {
      mark('back', 1130, -44, '↓ 后门');
      mark('pick', 1718, -346);
    }
    if (hero.y > 727) mark('south', 972, 1106);
  } else if (place === 'room') {
    mark('back', 856, 112, '屋后 ↑');
    mark('front', 832, 890, '前院 ↓');
  } else {
    mark('return', 213, 604);
    if (rope.t > 0.89) mark('view', 1456, 331);
  }
}
function moveInput(e) {
  if (e.metaKey || e.ctrlKey || e.altKey || !window.ready) return;
  const k = e.code;
  if (/^(Arrow|Space|Enter|Tab)/.test(k)) e.preventDefault();
  if (e.repeat) return;
  ShopSound.unlock();
  if (dialog) {
    if (['Escape', 'KeyE', 'Space', 'Enter'].includes(k)) closeTalk();
    return;
  }
  const name = { Tab: 'map', KeyM: 'map', KeyB: 'bag', KeyJ: 'book' }[k];
  if (name) {
    openPanel(panel === name ? '' : name);
    return;
  }
  if (k === 'Escape') {
    openPanel('');
    stop();
    return;
  }
  if (/^Digit[1-8]$/.test(k)) {
    route(destinations[Number(k[5]) - 1][0]);
    return;
  }
  if (panel) return;
  if (k === 'KeyH') showHUD = !showHUD;
  else if (k === 'KeyF') {
    if (document.fullscreenElement) document.exitFullscreen();
    else
      document.documentElement
        .requestFullscreen?.()
        .catch(() => toast('请使用浏览器全屏'));
  } else if (k === 'KeyT') toast(ShopSound.toggle() ? '声音开启' : '已静音');
  else if (k === 'KeyE' || k === 'Enter' || k === 'Space') interact();
  else {
    held.add(k);
    if (/^(Arrow|Key[WASD])/.test(k)) stop();
  }
}
addEventListener('keydown', moveInput);
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());
document.addEventListener('pointerdown', () => ShopSound.unlock(), {
  capture: true,
});
$('current').onclick = interact;
$('task').onclick = () =>
  place === 'bridge' ? route('return') : task === 0 ? route('south') : goTask();
$('dialog').onclick = closeTalk;
$('close').onclick = () => openPanel('');
document
  .querySelectorAll('#tools button')
  .forEach((e) => (e.onclick = () => openPanel(e.dataset.p)));
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !window.ready) return;
  if (dialog) {
    closeTalk();
    return;
  }
  if (panel) {
    openPanel('');
    return;
  }
  const r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * W) / r.width + cam.x,
    y = ((e.clientY - r.top) * H) / r.height + cam.y;
  if (place === 'bridge') {
    stop();
    rope.goal = Bridge.aim(x, y);
    if (rope.goal < 0.015) {
      rope.goal = 0;
      action = returnToVillage;
    }
    return;
  }
  if (place === 'room') {
    if (y < 347 && x > 715 && x < 943) {
      route('back');
      return;
    }
    if (y > 799 && x > 701 && x < 978) {
      route('front');
      return;
    }
    if (x > 1060 && y < 412) {
      route('counter');
      return;
    }
    if (
      ((x > 260 && x < 562) || (x > 1138 && x < 1436)) &&
      y > 471 &&
      y < 617
    ) {
      walkTo([x < 600 ? 690 : 983, 636], meal);
      return;
    }
  } else {
    if (x > 1081 && x < 1186 && y < 295 && y > 118) {
      route('front');
      return;
    }
    if (x > 1230 && x < 1413 && y > 142 && y < 303) {
      route('chef');
      return;
    }
    if (
      Math.abs(x - porter.x) < 51 &&
      y > porter.y - 130 &&
      y <= porter.y + 10
    ) {
      route('porter');
      return;
    }
    if (x > 1599 && x < 1804 && y < -152 && y > -348) {
      route('pick');
      return;
    }
    if (x > 1070 && x < 1194 && y > -109 && y < -26) {
      route('back');
      return;
    }
    if (y > 1090 && Math.abs(x - 970) < 160) {
      route('south');
      return;
    }
  }
  walkTo([x, y]);
});
let lastTime = null;
function frame(stamp) {
  const dt =
    lastTime === null ? 0 : clamp((stamp - lastTime) / 1000, 0, 0.0834);
  lastTime = stamp;
  if (!document.hidden) {
    if (dt) tick(dt);
    render();
    hud();
  }
  requestAnimationFrame(frame);
}
(async () => {
  try {
    const all = {
      entry: 'artwork/entry.png',
      outer: 'artwork/outer.png',
      room: 'artwork/room.png',
      ...Hero.files,
      ...CastD.files,
      ...Bridge.files,
    };
    await Promise.all(
      Object.entries(all).map(
        ([k, f]) =>
          new Promise((yes, no) => {
            const im = (images[k] = new Image());
            im.onload = yes;
            im.onerror = () => no(Error('加载失败 ' + f));
            im.src = window.packed?.[f] ?? f;
          }),
      ),
    );
    prepareWorld();
    render();
    hud();
    $('loading').hidden = true;
    window.ready = true;
    requestAnimationFrame(frame);
  } catch (e) {
    $('loading').textContent = e.message;
    console.error(e);
  }
})();
