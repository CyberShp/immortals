import { Ground } from './ground.js';
import maps from './play/paths.json';
import { families } from './stories.js';
import { createStage } from './play/stage.js';
import { visit } from './play/visits.js';
import { craft } from './play/acts.js';
import { manipulate } from './play/objects.js';
import { mountBridgeStage } from './voyage/bridge-stage.js';
import { mountLastTablePlay } from './voyage/last-table-play.js';
import './play.css';
export { preparePlay } from './play/stage.js';

const groundCache = new Map();
function getGround(mapName) {
  let g = groundCache.get(mapName);
  if (!g) {
    g = new Ground(maps[mapName].zones);
    groundCache.set(mapName, g);
  }
  return g;
}
const STATIC_TASK_KINDS = new Set([
  'board',
  'tray',
  'bowl',
  'paper',
  'rope',
  'beat',
]);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const moveKeys = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyS: [0, 1],
  KeyW: [0, -1],
};
const ways = {
  bowl: ['放低', '挑高'],
  tray: ['向左挪', '向右挪'],
  paper: ['往左对', '往右对'],
  board: ['敲左边', '敲右边'],
  bench: ['左移', '右移'],
  rope: ['挑左线', '挑右线'],
  light: ['向左照', '向右照'],
  hook: ['挂左边', '挂右边'],
  tune: ['抽竹片', '塞竹片'],
  stairs: ['上一级', '下一级'],
  beat: ['前一拍', '后一拍'],
  echo: ['朝左喊', '朝右喊'],
  oar: ['左边', '右边'],
};

export function startPlay(el, save, { persist, home, sound, settings = {} }) {
  const { family, a, b, state } = save;
  const f = families[family],
    v = f.variants[a * 2 + b],
    site = visit(save),
    act = craft(save);
  const host = document.createElement('div');
  host.className =
    'morning' +
    (settings.large ? ' day-large' : '') +
    (settings.contrast ? ' day-contrast' : '');
  host.innerHTML = `
    <canvas class="day-canvas" aria-label="点地行走，按 E 互动"></canvas>
    <div class="day-location"></div>
    <div class="day-tools">
      <button class="day-log">行记</button>
      <button class="day-save">存档</button>
      <button class="day-home">主菜单</button>
    </div>
    <button class="day-person" aria-label="走近熟人">···</button>
    <i class="day-dest" hidden></i>
    <div class="day-bottom">
      <div class="day-say" role="status"></div>
      <div class="day-controls"></div>
    </div>`;
  el.replaceChildren(host);
  const ui = (name) => host.querySelector('.day-' + name);
  const screen = ui('canvas'),
    controls = ui('controls'),
    bubble = ui('say'),
    personEl = ui('person'),
    destEl = ui('dest'),
    locationEl = ui('location'),
    bottomEl = ui('bottom');
  const listeners = new AbortController(),
    keys = new Set();
  const on = (node, type, fn) =>
    node.addEventListener(type, fn, { signal: listeners.signal });
  const stage = createStage(screen, save);
  // Work can be abandoned without adding new commitments. Only the explicit
  // handover below turns the trip with the porter into a delivery.

  let loc,
    ground,
    p,
    goal = [],
    intent = null,
    mode,
    logAt = 0,
    pos = 2,
    foot = 0;
  let frameId,
    impactAt = -20,
    clock = 0,
    facing = 'down',
    lastGamepad = [],
    hadGamepad = false,
    padX = 0,
    padY = 0,
    dirty = false;
  let beatManual = false,
    workEl = null,
    leftEl = null,
    rightEl = null,
    lastTaskPos = -1,
    lastLow = false,
    subCleanup = null,
    inSubScene = false;
  const located = new WeakMap();
  function say(line) {
    bubble.textContent = line || '';
    bubble.hidden = !line;
  }
  function buttons(...items) {
    controls.replaceChildren(
      ...items.map(([css, title, handler]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'day-' + css;
        btn.textContent = title;
        btn.onclick = () => {
          sound('click');
          handler();
        };
        return btn;
      }),
    );
  }
  function stop() {
    keys.clear();
    goal = [];
    intent = null;
    destEl.hidden = true;
  }
  function store() {
    state.position = { ...p };
    state.facing = facing;
    dirty = false;
    const saveError = !persist();
    if (saveError) say('未能存档，请重试。');
    return !saveError;
  }
  function place(restore) {
    loc = state.away ? site.away : site.local;
    ground = getGround(loc.map);
    p =
      restore && state.position && ground.at(state.position)
        ? { ...state.position }
        : { x: loc.x, y: loc.y };
    facing =
      restore && state.facing
        ? state.facing
        : loc.npc[0] > p.x
          ? 'right'
          : 'left';
    stage.set(loc, !!state.away);
    locationEl.textContent =
      f.day + ' · ' + (state.away ? site.title : v.spot);
    idle(
      restore && !state.greeted && settings.subtitles !== false
        ? v.wake.replace('{name}', save.nick)
        : '点地走动，靠近后按 E',
    );
    state.greeted = true;
  }
  function changeMode(next) {
    mode = next;
    host.dataset.mode = next;
    stop();
    personEl.hidden = next !== 'walk';
    workEl?.remove();
    workEl = null;
    leftEl = null;
    rightEl = null;
    lastTaskPos = -1;
  }
  function idle(line) {
    changeMode('walk');
    say(line);
    buttons(
      [
        'interact',
        state.away ? site.ask : state.done ? v.caller : act.title,
        () => go('meet'),
      ],
      ['path', state.away ? '回去' : '去' + site.title, () => go('exit')],
    );
  }
  const back = ['back', '放下', () => idle('')];
  function openLog() {
    changeMode('log');
    const detail = [f.ui.sa[a], f.ui.ba[b], site.promise];
    say(detail[logAt]);
    buttons(
      ...v.log.map((label, i) => [
        'tab',
        label,
        () => {
          logAt = i;
          openLog();
        },
      ]),
      ['back', '收起', () => idle('')],
    );
    controls.children[logAt].setAttribute('aria-pressed', 'true');
  }
  function pauseMorning() {
    inSubScene = true;
    stop();
    cancelAnimationFrame(frameId);
  }
  function resumeMorning(line = '') {
    inSubScene = false;
    el.replaceChildren(host);
    place(false);
    if (line) say(line);
    previous = performance.now();
    frameId = requestAnimationFrame(tick);
  }
  function openBridge() {
    if (inSubScene) return;
    pauseMorning();
    mountBridgeStage(el, save, {
      sound,
      settings,
      onReturn: () => {
        subCleanup = null;
        resumeMorning('从村南吊桥回到村口。');
      },
    })
      .then((stopSub) => {
        if (inSubScene) subCleanup = stopSub;
        else stopSub?.();
      })
      .catch(() => resumeMorning('未能载入吊桥画面。'));
  }
  function openVoyage() {
    if (inSubScene) return;
    pauseMorning();
    mountLastTablePlay(el, save, {
      persist,
      home,
      sound,
      settings,
      onReturnMorning: () => {
        subCleanup = null;
        resumeMorning('回到十五岁清晨。');
      },
    })
      .then((stopSub) => {
        if (inSubScene) subCleanup = stopSub;
        else stopSub?.();
      })
      .catch(() => resumeMorning('未能载入旧渡画面。'));
  }
  function askVoyage() {
    changeMode('voyage');
    say('赴旧渡申初渡口，距收板余八刻。');
    buttons(
      [
        'try',
        '动身',
        () => {
          delete state.voyage;
          openVoyage();
        },
      ],
      ['back', '留在此处', () => idle('')],
    );
  }
  function meet() {
    facing = p.x < loc.npc[0] ? 'right' : 'left';
    if (state.away) {
      state.heard = true;
      changeMode('away');
      say(site.news);
      const opts = [];
      if (Math.floor(family / 4) === 0) {
        opts.push(['interact', '走吊桥', openBridge]);
      }
      opts.push(['try', '赴旧渡', askVoyage]);
      opts.push(['back', '留在此处', () => idle('')]);
      buttons(...opts);
      store();
      return;
    }
    if (state.done) {
      afterWork();
      return;
    }
    changeMode('work');
    pos = act.target === 1 ? 3 : 1;
    beatManual = settings.motion === false;
    const canvas = Object.assign(document.createElement('canvas'), {
      className: 'day-work',
      width: 200,
      height: 64,
    });
    canvas.setAttribute('aria-label', act.title + '，可点物件调整');
    canvas.onclick = (e) => {
      const r = canvas.getBoundingClientRect();
      const fraction =
        act.kind === 'stairs'
          ? (e.clientY - r.top) / r.height
          : (e.clientX - r.left) / r.width;
      shiftHand(Math.min(3, 1 + Math.floor(fraction * 3)) - pos);
    };
    workEl = canvas;
    bottomEl.prepend(canvas);
    say(act.hint);
    const [left, right] = ways[act.kind];
    buttons(
      ['left', left, () => shiftHand(-1)],
      ['right', right, () => shiftHand(1)],
      ['try', act.verb, tryIt],
      back,
    );
    leftEl = controls.children[0];
    rightEl = controls.children[1];
    drawTask(true);
  }
  function drawTask(force = false) {
    if (mode !== 'work' || !workEl) return;
    const prevPos = pos;
    if (!beatManual && act.kind === 'beat')
      pos = [1, 2, 3, 2][Math.floor(clock * 2) % 4];
    const anim = settings.motion !== false && !STATIC_TASK_KINDS.has(act.kind);
    if (!force && !anim && pos === lastTaskPos && pos === prevPos) return;
    manipulate(
      workEl,
      act,
      pos,
      settings.motion === false ? 0 : clock,
      false,
    );
    if (lastTaskPos !== pos) {
      leftEl.disabled = pos === 1;
      rightEl.disabled = pos === 3;
      lastTaskPos = pos;
    }
  }
  function shiftHand(d) {
    beatManual = true;
    pos = Math.min(3, Math.max(1, pos + d));
    const hit = pos === act.target;
    const hints = {
      board: hit ? '咚。木屑只在一头颤。' : '嗒，嗒。两头的声音一样脆。',
      bench: hit ? '阿芦坐稳了。' : '长凳还有点晃。',
      tune: hit ? '第三滴水正往高处爬。' : '铜弦颤得不对。',
      hook: hit ? '只剩一道长光。' : '横木在颤，水面上有两盏灯。',
      tray: hit ? '两头平了。' : '一边还在往下沉。',
      echo: hit ? '对面应了一声。' : '只是自个儿的回声。',
    };
    say(hints[act.kind] || act.hint);
    drawTask(true);
  }
  function tryIt() {
    impactAt = clock;
    if (pos !== act.target) {
      say(act.miss);
      return;
    }
    state.done = true;
    state.last = act.title;
    afterWork();
    const proof = Object.assign(document.createElement('canvas'), {
      className: 'day-work',
      width: 200,
      height: 64,
    });
    workEl = proof;
    bottomEl.prepend(proof);
    manipulate(proof, act, pos, 0, true);
    store();
  }
  function afterWork() {
    changeMode('finished');
    say(state.rice ? '米已经在肩上。送到旧渡货棚。' : act.done);
    const hand = [];
    if (family === 0 && a === 1 && !state.rice)
      hand.push([
        'ask',
        '问路程',
        () => {
          workEl?.remove();
          workEl = null;
          say('送给旧渡货棚。下山两天，同行只算一次。');
          buttons(
            [
              'accept',
              '接下米包',
              () => {
                state.rice = true;
                afterWork();
                store();
              },
            ],
            back,
          );
        },
      ]);
    buttons(...hand, ['back', '走开', () => idle('')]);
  }
  function arrived() {
    const action = intent;
    stop();
    if (action === 'meet') {
      meet();
      return;
    }
    if (action !== 'exit') return;
    changeMode('door');
    const title = state.away ? '回到家门' : site.title;
    say('往' + title + '走，随时可以折返。');
    buttons(
      [
        'enter',
        '走过去',
        () => {
          state.away = !state.away;
          place(false);
          store();
        },
      ],
      back,
    );
  }
  function go(action, point) {
    if (mode !== 'walk') idle('');
    stop();
    say('');
    const to =
      point ||
      (action === 'meet'
        ? { x: loc.approach[0], y: loc.approach[1] }
        : { x: loc.exit[0], y: loc.exit[1] });
    intent = action;
    if (distance(p, to) < 12) {
      arrived();
      return;
    }
    goal = ground.route(p, to);
    if (!goal.length) {
      stop();
      say('前面走不通，换个落脚处。');
    }
  }
  function keyboard(e) {
    if (inSubScene) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      if (mode === 'walk') openLog();
      else idle('');
    } else if (e.code === 'KeyJ') {
      if (mode === 'log') idle('');
      else openLog();
    } else if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
      if (e.code !== 'KeyE' && e.target instanceof HTMLButtonElement) {
        e.target.click();
      } else if (mode === 'walk') {
        if (distance(p, { x: loc.exit[0], y: loc.exit[1] }) <= 36) go('exit');
        else go('meet');
      } else if (mode === 'work') tryIt();
      else if (mode === 'door') ui('enter').click();
      else idle('');
    } else if (moveKeys[e.code]) {
      const [dx, dy] = moveKeys[e.code];
      if (mode === 'work') shiftHand(dx || dy);
      else if (mode === 'log') {
        logAt = (logAt + (dx || dy) + 3) % 3;
        openLog();
      } else if (mode === 'walk') {
        goal = [];
        intent = null;
        keys.add(e.code);
        say('');
      }
    } else return;
    e.preventDefault();
  }
  function gamepad() {
    if (inSubScene) return;
    let pads;
    try {
      pads = navigator.getGamepads?.();
    } catch {
      return;
    }
    const pad = pads?.[0];
    padX = 0;
    padY = 0;
    if (!pad) {
      hadGamepad = false;
      return;
    }
    const btns = pad.buttons;
    const edge = (i) => hadGamepad && !!btns[i]?.pressed && !lastGamepad[i];
    const dx = btns[14]?.pressed ? -1 : btns[15]?.pressed ? 1 : pad.axes[0] || 0;
    const dy = btns[12]?.pressed ? -1 : btns[13]?.pressed ? 1 : pad.axes[1] || 0;
    if (mode === 'walk') {
      padX = Math.abs(dx) > 0.22 ? dx : 0;
      padY = Math.abs(dy) > 0.22 ? dy : 0;
    } else {
      if (edge(14) || edge(15))
        keyboard(
          new KeyboardEvent('keydown', {
            code: edge(14) ? 'ArrowLeft' : 'ArrowRight',
          }),
        );
    }
    if (edge(0)) keyboard(new KeyboardEvent('keydown', { code: 'KeyE' }));
    else if (edge(1))
      keyboard(new KeyboardEvent('keydown', { code: 'Escape' }));
    else if (edge(2) && mode === 'walk') go('exit');
    else if (edge(3)) openLog();
    for (let i = 0; i < btns.length; i++) lastGamepad[i] = !!btns[i]?.pressed;
    lastGamepad.length = btns.length;
    hadGamepad = true;
  }
  function motion(dt) {
    let vx = padX,
      vy = padY;
    for (const key of keys) {
      vx += moveKeys[key][0];
      vy += moveKeys[key][1];
    }
    const manual = !!(vx || vy);
    if (manual) {
      goal = [];
      intent = null;
    } else if (goal.length) {
      vx = goal[0].x - p.x;
      vy = goal[0].y - p.y;
    } else {
      if (dirty) store();
      return false;
    }
    const dist = Math.hypot(vx, vy);
    if (!dist) {
      if (!manual) goal.shift();
      if (intent && !goal.length) arrived();
      return false;
    }
    const pace = (ground.at(p) === 2 ? 156 : 299) * dt;
    const old = { ...p };
    if (manual) {
      const d = pace / dist;
      for (let t = 0; t < pace; t += 2) {
        const part = (d * Math.min(2, pace - t)) / pace;
        const mx = vx * part,
          my = vy * part;
        // A slight deflection keeps lateral motion following the arched bridge.
        const options = [
          [mx, my],
          [mx, 0],
          [0, my],
        ];
        if (loc.map === 'entry' && mx && !my && p.x > 350 && p.x < 841)
          options.push([mx, 1.3], [mx, -1.3]);
        for (const [x, y] of options) {
          const next = { x: p.x + x, y: p.y + y };
          if ((x || y) && ground.at(next)) {
            p = next;
            break;
          }
        }
      }
    } else if (dist <= pace) p = goal.shift();
    else {
      p.x += (vx * pace) / dist;
      p.y += (vy * pace) / dist;
    }
    const moved = distance(old, p);
    if (moved) {
      dirty = true;
      const ax = Math.abs(vx),
        ay = Math.abs(vy),
        horizontal = vx > 0 ? 'right' : 'left',
        vertical = vy > 0 ? 'down' : 'up';
      facing =
        ax > ay * 2.4
          ? horizontal
          : ay > ax * 2.4
            ? vertical
            : vertical + '-' + horizontal;
      foot = (foot + (moved / 115) * Math.PI * 2) % (Math.PI * 2);
    }
    if (intent && !goal.length) arrived();
    return !!moved;
  }
  function locate(button, [x, y]) {
    const [u, v] = stage.project(x, y);
    const left = Math.round(u) + 'px',
      top = Math.round(v) + 'px';
    const prev = located.get(button);
    if (prev && prev[0] === left && prev[1] === top) return;
    button.style.left = left;
    button.style.top = top;
    located.set(button, [left, top]);
  }
  let previous = performance.now();
  function tick(now) {
    if (inSubScene) return;
    const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
    previous = now;
    clock += dt;
    gamepad();
    const moving = mode === 'walk' && motion(dt);
    if (mode === 'work') drawTask();
    stage.render(
      p,
      moving ? foot : 0,
      facing,
      settings.motion === false ? 0 : clock - impactAt,
    );
    // When working close to the lower edge, keep the feet and the recipient in view.
    const low =
      (mode === 'work' || mode === 'finished') &&
      stage.project(p.x, p.y)[1] > screen.clientHeight * 0.635;
    if (low !== lastLow) {
      host.classList.toggle('day-high', low);
      lastLow = low;
    }
    if (mode === 'walk') locate(personEl, [loc.npc[0], loc.npc[1] - 168]);
    const hasGoal = goal.length > 0;
    if (destEl.hidden === hasGoal) destEl.hidden = !hasGoal;
    if (hasGoal) {
      const q = goal.at(-1);
      locate(destEl, [q.x, q.y]);
    }
    frameId = requestAnimationFrame(tick);
  }
  on(screen, 'pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const r = screen.getBoundingClientRect(),
      [x, y] = stage.unproject(e.clientX - r.left, e.clientY - r.top);
    if (mode !== 'walk') {
      idle('');
      return;
    }
    if (
      Math.abs(x - loc.npc[0]) < 65 &&
      y < loc.npc[1] + 12 &&
      y > loc.npc[1] - 170
    )
      go('meet');
    else if (Math.hypot(x - loc.exit[0], y - loc.exit[1]) < 58) go('exit');
    else go(null, { x, y });
  });
  on(window, 'keydown', keyboard);
  on(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', () => keys.clear());
  on(window, 'pagehide', () => {
    if (inSubScene) return;
    if (dirty) store();
  });
  on(personEl, 'click', () => go('meet'));
  on(ui('log'), 'click', () => (mode === 'log' ? idle('') : openLog()));
  on(ui('save'), 'click', () => {
    if (store()) say('存好了。');
  });
  on(ui('home'), 'click', () => {
    if (store()) home();
  });
  if (state.voyage?.active) {
    openVoyage();
  } else {
    place(true);
    tick(previous);
  }
  return () => {
    inSubScene = true;
    subCleanup?.();
    subCleanup = null;
    cancelAnimationFrame(frameId);
    listeners.abort();
    stage.destroy();
    host.remove();
  };
}
