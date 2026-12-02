const byId = id => document.getElementById(id);
const canvas = byId('world');
const book = byId('waybook');
const note = byId('place-note');
const loading = byId('loading');
const hint = byId('hint');
const notice = byId('notice');
let game, scenes, current;
let noticeTimer, hintTimer, journey = null;
let firstEntry = true;
const controlIds = ['overview', 'landmarks', 'zoom-in', 'zoom-out', 'recenter'];

function showNotice(message) {
  if (!current?.ready && message.includes('未能载入')) {
    loadError(message);
    return;
  }
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3100);
}

function loadError(message = '场景未能载入') {
  loading.textContent = '';
  loading.hidden = false;
  const content = document.createElement('div');
  const retry = document.createElement('button');
  content.append(document.createTextNode(message));
  retry.textContent = '重新进入';
  retry.onclick = () => location.reload();
  content.append(retry);
  loading.append(content);
}

function getPlaces(id = current.sceneId) { return scenes[id].places || []; }
function reachable(place, state = current) {
  return !Array.isArray(state.reachablePlaceIds) || state.reachablePlaceIds.includes(place.id);
}
function enterLabel(place) {
  if (place.enter === 'outside') {
    if (place.returnNode === scenes.outside.places.find(p => p.region === 'north' && p.enter === current.sceneId)?.node) return '出东侧门';
    return current.sceneId === 'bamboo' ? '出修竹院' : '出南正门';
  }
  return '进入' + scenes[place.enter].title;
}
function focusGame() {
  if (!book.open && !note.open) canvas.focus({preventScroll:true});
}
function openBook() {
  if (!current?.ready || book.open) return;
  renderPlaces();
  book.showModal();
  byId('close-book').focus({preventScroll:true});
}
function openNote(place) {
  if (note.open || !place) return;
  byId('note-region').textContent = current.sceneId === 'outside' ? '听磬崖 · 问衡山庭' : current.title;
  byId('note-title').textContent = place.title;
  byId('note-text').textContent = place.description || place.title;
  note.showModal();
  byId('close-note').focus({preventScroll:true});
}

function renderPlaces() {
  byId('book-region').textContent = current.sceneId === 'outside'
    ? '听磬崖 · ' + (current.region === 'north' ? '北崖' : '问衡山庭')
    : '听磬崖 · ' + current.title;
  const list = byId('places');
  list.replaceChildren();
  for (const place of getPlaces()) {
    const direct = reachable(place);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'place';
    const symbol = document.createElement('i');
    symbol.className = 'place-icon';
    symbol.setAttribute('aria-hidden','true');
    const name = document.createElement('span');
    name.className = 'place-title';
    name.textContent = place.title;
    const meta = document.createElement('span');
    meta.className = 'place-meta';
    if (!direct) meta.textContent = current.region === 'north' ? '经堂内南门' : '经堂内东门';
    else if (current.nearPlace?.id === place.id && !current.walking) meta.textContent = '已到达';
    else if (place.enter) meta.textContent = place.enter === 'outside' ? '出口' : '可进入';
    if (place.usage) meta.textContent = [place.usage, meta.textContent].filter(Boolean).join(' · ');
    button.append(symbol, name, meta);
    button.onclick = () => {
      book.close();
      if (direct) {
        journey = null;
        if (!game.go(place.id)) showNotice('此处没有直通的山路');
      } else {
        journey = {place, leg:null};
        followJourney();
      }
      focusGame();
    };
    list.append(button);
  }
}

// The upper cliff and the southern terraces connect physically through the
// council hall. Keep the destination while the player operates each doorway.
function followJourney() {
  if (!journey || !current.ready) return;
  const target = journey.place;
  let step;
  if (current.sceneId === 'outside') {
    if (reachable(target)) {
      journey = null;
      game.go(target.id);
      return;
    }
    step = getPlaces().find(p => p.enter === 'hall' && reachable(p));
  } else if (current.sceneId === 'hall') {
    const farPortal = scenes.outside.places.find(p => p.enter === 'hall' && (p.region || 'main') === (target.region || 'main'));
    step = getPlaces().find(p => p.enter === 'outside' && p.returnNode === farPortal?.node);
  }
  if (!step) {
    journey = null;
    showNotice('北崖与山庭之间，须从问衡堂内穿行。');
    return;
  }
  journey.leg = step;
  if (game.go(step.id)) showNotice('前往' + target.title + '，请先走到' + step.title + '。');
  else {
    journey = null;
    showNotice('当前山路暂时无法通往此门。');
  }
}

function paintState(state) {
  const changedScene = current?.sceneId !== state.sceneId;
  current = state;
  if (!state.ready) return;
  if (firstEntry) {
    firstEntry = false;
    for (const id of controlIds) byId(id).disabled = false;
    hintTimer = setTimeout(() => { hint.hidden = true; }, 9000);
  }
  loading.hidden = true;
  if (state.walking || state.overview) {
    clearTimeout(hintTimer);
    hint.hidden = true;
  }
  const outdoors = state.sceneId === 'outside';
  byId('region').textContent = '听磬崖 · 雨霁';
  byId('location').textContent = outdoors ? (state.nearestPlace?.title || state.title) : state.title;
  byId('overview').setAttribute('aria-pressed', String(state.overview));
  byId('map-label').textContent = state.overview ? '跟随' : '全景';
  byId('overview').title = state.overview ? '回到跟随镜头 (M)' : '查看全景 (M)';

  const near = state.nearPlace;
  const actionVisible = !!near && !state.walking;
  byId('arrival').hidden = !actionVisible;
  if (actionVisible) {
    byId('action-title').textContent = near.enter ? enterLabel(near) : '查看' + near.title;
    byId('enter-key').hidden = !near.enter;
  }

  const destination = getPlaces().find(p => p.id === state.destinationId);
  const trailText = journey
    ? '去' + journey.place.title + (journey.leg ? ' · 经' + journey.leg.title : '')
    : destination ? '前往' + destination.title : '';
  byId('trail-text').textContent = trailText;
  byId('trail').hidden = !trailText;
  if (changedScene && journey) queueMicrotask(followJourney);
}

byId('overview').onclick = () => { game.overview(); focusGame(); };
byId('landmarks').onclick = openBook;
byId('landmarks').title = '选择地标寻路 (G)';
byId('close-book').onclick = () => book.close();
byId('close-note').onclick = () => note.close();
byId('zoom-in').onclick = () => { game.zoom(1); focusGame(); };
byId('zoom-out').onclick = () => { game.zoom(-1); focusGame(); };
byId('recenter').onclick = () => { game.recenter(); focusGame(); };
byId('action').onclick = () => {
  const place = current.nearPlace;
  if (!place || current.walking) return;
  if (place.enter) { game.enter(); focusGame(); }
  else openNote(place);
};
for (const dialog of [book,note]) {
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close',focusGame);
}
function cancelJourney() {
  if (journey) {
    journey = null;
    paintState(game.getState());
  }
}
canvas.addEventListener('pointerdown',cancelJourney);
window.addEventListener('keydown',e => {
  if (!current?.ready || book.open || note.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (/^(arrow(left|right|up|down)|w|a|s|d)$/.test(key)) cancelJourney();
  if (e.repeat) return;
  if (key === 'g') { e.preventDefault(); openBook(); }
  if (key === 'm') { e.preventDefault(); game.overview(); focusGame(); }
});

try {
  const [{startGame}, {outside}, {rooms}] = await Promise.all([
    import('./engine.js'), import('./map.js'), import('./rooms.js'),
  ]);
  scenes = {outside, ...rooms};
  game = startGame(canvas, scenes, {onUpdate:paintState, onNotice:showNotice});
} catch (error) {
  console.error(error);
  loadError();
}
