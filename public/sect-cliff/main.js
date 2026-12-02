import { loadMountain, artwork } from './mountain.js';
import { startGame } from './engine.js';

const byId = (id) => document.getElementById(id);
const stage = byId('stage'),
  world = byId('world'),
  frame = byId('frame');
const book = byId('book'),
  list = byId('places'),
  action = byId('action');
const noticeBox = byId('notice'),
  hint = byId('hint');
const stick = byId('stick'),
  knob = byId('knob');
const areas = {
  gate: '玉磬山门',
  maple: '丹枫前庭',
  morning: '问衡晨课坪',
  west: '濯尘西潭',
  stores: '药圃膳房',
  pine: '栖松院',
  north: '北崖',
  east: '东坡竹院',
};
let game,
  state,
  activePointer = null,
  noticeTimer,
  firstVisit = true;
let scenes,
  hostPaused = false,
  trip = null;
const embedded =
  window.parent !== window &&
  new URLSearchParams(location.search).has('embedded');
function tellHost(type, details = {}) {
  if (embedded)
    window.parent.postMessage(
      { type: 'sect-cliff:' + type, ...details },
      location.origin,
    );
}
byId('sect-menu').hidden = !embedded;
byId('sect-menu').onclick = () => tellHost('menu');
const focusMap = () => world.focus({ preventScroll: true });
function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}
function say(text) {
  if (!text) return;
  clearTimeout(noticeTimer);
  noticeBox.textContent = text;
  noticeBox.hidden = false;
  noticeTimer = setTimeout(() => {
    noticeBox.hidden = true;
  }, 3800);
}
function currentRegion(snapshot) {
  const place = snapshot.nearestPlace;
  if (!place || snapshot.sceneId !== 'outside') return snapshot.sceneId;
  const last = stage.dataset.region;
  if (
    !(last in areas) ||
    !place.region ||
    last === place.region ||
    snapshot.nearPlace
  ) {
    return place.region || last || 'gate';
  }
  // A small margin keeps the place name steady while crossing between two precincts.
  const [x, y] = snapshot.position;
  const fromFoot = (p) => {
    const [px, py] = scenes.outside.nodes[p.node];
    return Math.hypot(x - px, (y - py) * 0.5625);
  };
  const lastDistances = scenes.outside.places
    .filter((p) => p.region === last)
    .map(fromFoot);
  return fromFoot(place) + 6 < Math.min(...lastDistances) ? place.region : last;
}
function update(snapshot) {
  state = snapshot;
  stage.dataset.ready = String(state.ready);
  if (!state.ready) return;
  const region = currentRegion(state);
  Object.assign(stage.dataset, {
    scene: state.sceneId,
    walking: String(state.walking),
    near: state.nearPlace?.id || '',
    x: state.position[0].toFixed(3),
    y: state.position[1].toFixed(3),
    zoom: state.cameraZoom.toFixed(4),
    scale: state.cameraScale.toFixed(4),
    cx: state.cameraCenter[0].toFixed(3),
    cy: state.cameraCenter[1].toFixed(3),
    region,
    view: state.overview ? 'overview' : 'follow',
  });
  byId('loading').hidden = true;
  setText(
    byId('where'),
    state.sceneId === 'outside' ? areas[region] || '山间' : state.title,
  );
  frame.setAttribute('aria-pressed', String(state.overview));
  setText(
    frame.querySelector('span'),
    state.overview || state.panned ? '回到小人' : '看全景',
  );
  const target = state.nearPlace;
  action.hidden = !target || state.walking || state.overview;
  if (!action.hidden) {
    const verb = target.enter
      ? target.enter === 'outside'
        ? '出门'
        : '进入'
      : target.id === 'herbs'
        ? '察看药株'
        : '查看';
    setText(action.querySelector('span'), verb + ' · ' + target.title);
  }
  if (trip) completeExit();
  if (firstVisit) {
    firstVisit = false;
    const touch = matchMedia('(pointer:coarse)').matches;
    hint.textContent = touch
      ? '拖动摇杆行走 · 轻点山路寻路'
      : '方向键或 WASD 行走 · 点击山路寻路';
    hint.hidden = false;
    setTimeout(() => hint.classList.add('faded'), 4500);
    setTimeout(() => {
      hint.hidden = true;
    }, 5200);
  }
}
function resetStick() {
  const id = activePointer;
  activePointer = null;
  if (id !== null && stick.hasPointerCapture(id))
    stick.releasePointerCapture(id);
  knob.style.transform = '';
  if (game) game.steer(0, 0);
}
function steer(event) {
  const rect = stick.getBoundingClientRect();
  const x = event.clientX - rect.left - rect.width / 2,
    y = event.clientY - rect.top - rect.height / 2;
  const limit = (rect.width - knob.offsetWidth) / 2,
    distance = Math.hypot(x, y);
  const factor = distance ? Math.min(1, limit / distance) : 0;
  knob.style.transform = 'translate(' + x * factor + 'px,' + y * factor + 'px)';
  game.steer(
    distance < 4 ? 0 : (x * factor) / limit,
    distance < 4 ? 0 : (y * factor) / limit,
  );
}
stick.addEventListener('pointerdown', (event) => {
  if (activePointer !== null || !state?.ready || book.open) return;
  event.preventDefault();
  activePointer = event.pointerId;
  stick.setPointerCapture(activePointer);
  steer(event);
});
stick.addEventListener('pointermove', (event) => {
  if (event.pointerId === activePointer) steer(event);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stick.addEventListener(type, (event) => {
    if (event.pointerId === activePointer) resetStick();
  });
}
window.addEventListener('blur', resetStick);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetStick();
});
function toggleFrame() {
  if (!state?.ready) return;
  if (state.overview || state.panned) game.recenter();
  else game.overview(true);
  focusMap();
}
frame.addEventListener('click', toggleFrame);
function inspectPlace(target) {
  if (target.id === 'herbs') game.inspectHerbs();
  say(target.description || target.title);
  tellHost('interact', { sceneId: state.sceneId, placeId: target.id });
}
action.addEventListener('click', () => {
  const target = state?.nearPlace;
  if (!target) return;
  if (target.enter) game.enter(target.id);
  else inspectPlace(target);
  focusMap();
});
function closeBook() {
  if (!book.open) return;
  book.close();
  if (!hostPaused) {
    game.resume();
    focusMap();
  }
}
function openBook() {
  if (hostPaused || !state?.ready) return;
  trip = null;
  resetStick();
  game.pause();
  list.replaceChildren();
  const scene = scenes[state.sceneId];
  const groups =
    scene.id === 'outside' ? Object.entries(areas) : [['', scene.title]];
  for (const [region, title] of groups) {
    const places = scene.places.filter(
      (place) => !region || place.region === region,
    );
    if (!places.length) continue;
    const section = document.createElement('section'),
      heading = document.createElement('h3');
    const grid = document.createElement('div');
    heading.textContent = title;
    grid.className = 'placegrid';
    for (const p of places) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.go = p.id;
      button.textContent = p.title;
      if (p.id === state.nearPlace?.id)
        button.setAttribute('aria-current', 'true');
      grid.append(button);
    }
    section.append(heading, grid);
    list.append(section);
  }
  book.showModal();
  list.scrollTop = 0;
}
byId('goals').addEventListener('click', openBook);
byId('closebook').addEventListener('click', closeBook);
book.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeBook();
});
book.addEventListener('click', (e) => {
  const place = e.target.closest('[data-go]');
  if (place) {
    closeBook();
    game.go(place.dataset.go);
    return;
  }
  if (e.target === book) {
    const r = book.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeBook();
  }
});
window.addEventListener('keydown', (event) => {
  if (event.repeat || !state?.ready || hostPaused) return;
  if (event.key === 'Escape') {
    if (!book.open) tellHost('escape');
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === 'g') {
    event.preventDefault();
    if (book.open) closeBook();
    else openBook();
  }
  if (book.open || event.target instanceof HTMLInputElement) return;
  if (key === 'm') {
    event.preventDefault();
    toggleFrame();
  }
  if (
    key === 'e' &&
    !state.walking &&
    state.nearPlace &&
    !state.nearPlace.enter
  )
    inspectPlace(state.nearPlace);
});

// A locate request from a roster or event walks to a real landmark. From a
// room, cross an actual return door before starting the outdoor leg.
function completeExit() {
  const active = trip;
  if (!active || state.walking || hostPaused) return;
  if (state.sceneId === 'outside') {
    trip = null;
    queueMicrotask(() => {
      if (!hostPaused && !book.open && game.getState().sceneId === 'outside')
        game.go(active.target);
    });
  } else if (state.nearPlace?.id === active.exitId && !active.exiting) {
    active.exiting = true;
    queueMicrotask(() => {
      if (trip === active && !game.enter(active.exitId)) trip = null;
    });
  }
}
function pause() {
  hostPaused = true;
  trip = null;
  resetStick();
  game?.pause();
}
function resume() {
  if (!hostPaused) return;
  hostPaused = false;
  if (!book.open) game?.resume();
}
async function focusPlace(id) {
  if (!(await ready) || hostPaused) return false;
  if (!scenes.outside.places.some((p) => p.id === id)) {
    say('此处没有对应的山中地点');
    return false;
  }
  trip = null;
  if (book.open) closeBook();
  focusMap();
  if (state.sceneId === 'outside') return game.go(id);
  const room = scenes[state.sceneId];
  const exits = room.places.filter((p) => p.enter === 'outside');
  const fromFoot = (p) => {
    const [x, y] = room.nodes[p.node];
    return Math.hypot(x - state.position[0], (y - state.position[1]) * 0.65);
  };
  const exit =
    exits.find((p) => p.arrivalPlace === id) ||
    exits.reduce(
      (best, p) => (!best || fromFoot(p) < fromFoot(best) ? p : best),
      null,
    );
  if (!exit) return false;
  trip = { target: id, exitId: exit.id, exiting: false };
  if (game.go(exit.id)) return true;
  trip = null;
  return false;
}
window.addEventListener(
  'pointerdown',
  () => {
    trip = null;
  },
  true,
);
window.addEventListener(
  'keydown',
  (event) => {
    if (
      [
        'w',
        'a',
        's',
        'd',
        'e',
        'g',
        'm',
        'arrowup',
        'arrowdown',
        'arrowleft',
        'arrowright',
      ].includes(event.key.toLowerCase())
    )
      trip = null;
  },
  true,
);
const ready = (async () => {
  try {
    scenes = await loadMountain();
    game = startGame(world, scenes, artwork, {
      onUpdate: update,
      onNotice: say,
    });
    if (!(await game.open('outside'))) throw new Error('无法载入山门');
    if (hostPaused) game.pause();
    if (!embedded) focusMap();
    tellHost('ready');
    return true;
  } catch (error) {
    console.error(error);
    byId('loading').textContent = '山图未能展开，请重新打开此页。';
    tellHost('error');
    return false;
  }
})();
window.sectCliff = Object.freeze({
  ready,
  pause,
  resume,
  focusPlace,
  getState: () => game?.getState(),
  overview: (value) => !hostPaused && game?.overview(value),
});
