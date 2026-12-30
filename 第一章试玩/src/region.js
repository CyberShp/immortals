import { SLOT_LIGHTING, TIME_SLOTS } from './core/clock.js';
import { el } from './ui/helpers.js';
import { loadImage } from './engine/assets.js';
import { createVisit } from './engine/visit.js';
import { PLACES, BY_ID, createRegionNav, hitPlace, INNER_SCALE } from './engine/region-roads.js';
import { CITY_EXITS, WEST_SITES, INNER_SITES, CROSSINGS, districtAccess } from './engine/west.js';
import { createInnerNav } from './engine/inner-roads.js';
import { innerArt } from './engine/inner-art.js';
import { blend, follow, project, unproject } from './engine/region-camera.js';
import { createWestNav } from './engine/west-roads.js';
import { westArt } from './engine/west-art.js';
import { regionArt } from './engine/region-art.js';
import { addedSites, townNav, takePassage, firstGate, streetHeading } from './engine/town.js';
import { townArt, withGateways, waterfront } from './engine/town-art.js';
import { makeTownLife } from './engine/town-life.js';
import { facePrice, consignmentsAt } from './engine/town-trade.js';
import { waterState } from './engine/town-watch.js';
import { makeAtlas } from './ui/town-atlas.js';
import './ui/region.css';

// The side alley passes along the tea house. Prefer the passage at its mouth.
const CITY_SITES = [...CITY_EXITS, ...addedSites.city, ...PLACES];
const SITES = {
  ...addedSites, city: CITY_SITES,
  inner: [...INNER_SITES, ...addedSites.inner], west: [...WEST_SITES, ...addedSites.west],
};
const ALL_SITES = Object.values(SITES).flat();
const districts = Object.keys(SITES);
const title = { city: '东城', inner: '内城', west: '西郭', north:'北郭', heights:'上坊', port:'关厢',
  ridge:'西岭', sluice:'分水坊' };
const returnTo = { north:'city', inner:'city', west:'inner', heights:'north', port:'west',
  ridge:'west', sluice:'north' };
const areaOf = Object.fromEntries(districts.flatMap((area) => SITES[area].map((p) => [p.id, area])));
const directions = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowRight',
  'ArrowLeft',
  'ArrowDown',
]);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const button = (name, label, key, onClick) =>
  el(
    'button',
    {
      type: 'button',
      dataset: { testid: 'region-' + name },
      onClick,
    },
    [el('span', { text: label }), el('kbd', { text: key })],
  );

// Keep the tour out of the save store. In play, this view only requests a real
// portal interaction or an explicitly priced fast trip after the user confirms.
export function createRegion({
  stage,
  store,
  uiRoot,
  audio,
  manifest,
  clearMovement,
  requestInteraction,
  getNav,
  busy,
  visitGround,
}) {
  const visit = createVisit({ stage, audio, getNav, visitGround });
  const root = el('section', {
    className: 'region',
    role: 'dialog',
    'aria-label': '江城全景',
    tabindex: '-1',
    dataset: { testid: 'region' },
    hidden: true,
  });
  const stamp = el('b'),
    mode = el('span');
  const marks = el('div', { className: 'marks' });
  const actionTitle = el('strong'),
    detail = el('small', { dataset: { uiRole: 'detail' } });
  const accept = button('enter', '走进去', 'E', enter);
  const action = el('div', { className: 'action', hidden: true }, [actionTitle, detail, accept]);
  const notice = el('div', {
    className: 'notice',
    hidden: true,
    'aria-live': 'polite',
    dataset: { uiRole: 'detail' },
  });
  const labels = button('names', '地名', 'N', toggleNames);
  const zoom = button('zoom', '总览', 'V', () => switchCamera());
  const time = button('time', '晨光', 'T', nextTime);
  const clean = button('clean', '净景', 'H', toggleClean);
  const mapKey = button('atlas', '全城', 'M', toggleAtlas);
  const mist = button('fog', '江雾', 'F', toggleFog);
  const atlas = makeAtlas(title, goTowards, toggleAtlas);
  const back = button('back', '返回', 'Esc', leave);
  const veil = el('div', { className: 'veil' });
  root.append(
    el('div', { className: 'view-edge' }),
    marks,
    el('div', { className: 'stamp' }, [stamp, mode]),
    el('div', { className: 'options' }, [mapKey, zoom, labels, time, mist, clean, back]),
    action,
    notice,
    el('div', { className: 'restore' }),
    veil,
    atlas.root,
  );
  stage.stageBox.append(root);
  const keys = new Set(),
    pins = new Map();
  let current = null,
    sequence = 0,
    lastFocus;
  const active = () => !!current;
  function inspect() {
    if (!current) return null;
    const { preview, local, slot, hero, path, near, target, loading } = current;
    return {
      preview,
      overview: current.transition ? null : current.overview,
      camera: current.camera && { ...current.camera },
      district: current.district,
      atlas: !atlas.root.hidden,
      fog: current.fog,
      released: current.openedAt !== null,
      trade: preview ? {
        active: !current.fog && current.slot!=='night' && !current.quiet,
        noodles: facePrice(current.fog),
        loads: consignmentsAt(current.tradeTime,current.district),
      } : null,
      activity: current.activity?.id || null,
      local,
      slot,
      loading,
      near: near?.id,
      target: target?.id,
      x: hero.x,
      y: hero.y,
      moving: !!path.length || hero.moving,
      inside: local ? visit.position() : null,
    };
  }

  function refresh() {
    const { preview, local, slot, access } = current;
    const area = current.district;
    stamp.textContent = local ? BY_ID[local].name : title[area];
    mode.textContent = local ? '试走' : preview ? '自由漫游' : SLOT_LIGHTING[slot].tag;
    time.firstChild.textContent = SLOT_LIGHTING[slot].tag;
    time.hidden = !preview;
    mapKey.hidden = !!local || !!current.activity;
    mist.hidden = !preview || !!local;
    mist.setAttribute('aria-pressed', String(current.fog));
    mist.firstChild.textContent = current.fog ? '散雾' : '江雾';
    back.firstChild.textContent = current.activity
      ? '收景'
      : local
        ? '回全景'
        : area !== 'city'
          ? '回' + title[current.entries.at(-1)?.area || returnTo[area]]
          : preview
            ? '主菜单'
            : '回原处';
    zoom.hidden = labels.hidden = marks.hidden = !!local || !!current.activity;
    zoom.firstChild.textContent = current.overview ? '跟随' : '总览';
    zoom.setAttribute('aria-pressed', String(current.overview));
    labels.setAttribute('aria-pressed', String(root.dataset.labels === 'true'));
    for (const [p, pin] of pins) {
      pin.hidden = !current.sites.includes(p) || access[p.id].kind === 'closed';
      pin.dataset.here = String(access[p.id].kind === 'here');
    }
    root.dataset.local = String(!!local);
    root.dataset.district = current.district;
    root.dataset.overview = String(current.overview);
    root.dataset.view = String(!!current.activity);
    if (current.camera) placePins();
  }

  function placePins() {
    if (marks.hidden) return;
    const { sites, camera, access } = current;
    for (const p of sites) {
      const pin = pins.get(p);
      const { x, y } = project(camera, p.lamp);
      const hide = access[p.id].kind === 'closed' || x < 10 || x > 1270 || y < 10 || y > 710;
      if (pin.hidden !== hide) pin.hidden = hide;
      if (hide) continue;
      pin.style.left = x / 12.8 + '%';
      pin.style.top = y / 7.2 + '%';
      const edge = y < 65 ? 'top' : x < 110 ? 'left' : x > 1170 ? 'right' : '';
      if (pin.dataset.edge !== edge) pin.dataset.edge = edge;
    }
  }

  function cameraTransition(seconds) {
    current.transition = current.quiet ? null : { start: current.clock, from: current.camera, seconds };
  }

  function updateCamera() {
    const { district, hero, art, overview, transition } = current;
    const goal = art.view?.() || follow(district, hero, overview);
    const t = transition ? (current.clock - transition.start) / transition.seconds : 1;
    const next = blend(transition?.from, goal, t);
    if (t >= 1) current.transition = null;
    const prev = current.camera;
    art.camera = current.camera = next;
    if (!prev || next.x !== prev.x || next.y !== prev.y || next.zoom !== prev.zoom) placePins();
  }

  function switchCamera(wide = !current.overview) {
    if (current.loading || current.local || current.activity || current.overview === wide) return;
    current.overview = wide;
    cameraTransition(0.32);
    current.until = 0;
    refresh();
    root.focus({ preventScroll: true });
  }
  function tell(line, seconds = 2.4) {
    notice.textContent = line;
    current.until = current.clock + seconds;
    current.display = null;
    prompts();
  }
  function toggleNames() {
    if (current.local || current.activity) return;
    root.dataset.labels = String(root.dataset.labels !== 'true');
    refresh();
  }
  function toggleClean() {
    root.dataset.clean = String(root.dataset.clean !== 'true');
    root.focus({ preventScroll: true });
  }
  function nextTime() {
    if (!current.preview) return;
    current.slot = TIME_SLOTS[(TIME_SLOTS.indexOf(current.slot) + 1) % TIME_SLOTS.length];
    refresh();
  }
  function setWater(fog, release=false) {
    current.waterFrom=waterState({
      fog:current.fog,waterFrom:current.waterFrom,
      weatherAge:current.clock-current.weatherAt,
      releaseAge:current.openedAt===null?null:current.clock-current.openedAt,
    });
    current.weatherAt=current.clock;
    current.fog=fog;
    current.openedAt=release?current.clock:null;
  }
  function toggleFog() {
    if (!current.preview || current.local) return;
    setWater(!current.fog);
    if(current.near?.id==='sluice-gate' && !current.overview) cameraTransition(.5);
    refresh();
    const hint = current.district === 'sluice'
      ? '契墙前有人争水，去总闸放水。'
      : current.district==='north' ? '货船停航，面棚涨了一文。' : '渡口挂起停航旗，梅纹货队歇脚。';
    tell(current.fog ? hint : '江雾散去，埠头又忙起来。',1.6);
    root.focus({ preventScroll: true });
  }
  function toggleAtlas() {
    if (current.loading || current.local || current.activity) return;
    keys.clear();
    if (!atlas.root.hidden) {
      atlas.root.hidden = true;
      root.dataset.atlas = 'false';
      root.focus({preventScroll:true});
      return;
    }
    root.dataset.clean = 'false';
    root.dataset.atlas = 'true';
    atlas.open(current.images.atlas, current.district, area =>
      firstGate(SITES,current.access,current.district,area,current.hero));
  }
  function goTowards(area, gate) {
    toggleAtlas();
    if (area === current.district) return switchCamera(true);
    if (!gate) return tell('先在城里走过那条街。');
    walk(gate,gate);
    tell('往' + title[area] + '，先走到' + gate.name + '。',1.9);
  }
  function fade() {
    if (!current?.quiet)
      veil.animate([{ opacity: 0.97 }, { opacity: 0 }], { duration: 330, easing: 'ease-out' });
  }
  function reset() {
    keys.clear();
    visit.stop();
    clearMovement();
    current.path = [];
    current.target = null;
    current.hero.moving = false;
  }
  function showRegion() {
    current.local = null;
    current.reset = true;
    current.until = 0;
    current.display = null;
    current.near = null;
    current.transition = null;
    current.art.activity = null;
    current.camera = current.art.camera = follow(current.district, current.hero, current.overview);
    audio.setScene('river-pier');
    refresh();
    fade();
    root.focus({ preventScroll: true });
  }
  function setDistrict(district, at) {
    current.district = district;
    current.sites = SITES[district];
    const { city, extension, inner, porter, visitor, life } = current.images;
    if (!current.maps[district]) {
      const factories = {
        west: () => ({ art: westArt(extension, current.access, porter), nav: createWestNav(current.access) }),
        inner: () => ({ art: innerArt(withGateways(inner,'inner',current.access), current.access, porter, visitor), nav: createInnerNav(current.access) }),
        city: () => ({ art: regionArt(withGateways(city,'city',current.access), current.access, porter), nav: createRegionNav(current.access) }),
      };
      if (factories[district]) {
        const map = factories[district]();
        waterfront(map.art, district, life);
        current.maps[district] = map;
      } else {
        const source = current.images[district];
        const painting = withGateways(source,district,current.access);
        current.maps[district] = {
          art:townArt(district,painting,life,current.images.ridge), nav:townNav(district),
        };
      }
    }
    Object.assign(current, current.maps[district]);
    Object.assign(current.hero, {
      x: at.x,
      y: at.y,
      facing: at.facing ?? (at.x > 1000 ? -1 : 1),
      moving: false,
    });
    showRegion();
    prompts();
  }
  function cross(p) {
    const other = CROSSINGS[p.link];
    const next = areaOf[other.id];
    setDistrict(next, takePassage(current, p, other, next));
  }
  function setView(site = null) {
    reset();
    cameraTransition(site ? 0.52 : 0.29);
    current.activity = site && { id: site.id, start: current.clock };
    current.display = null;
    current.until = 0;
    refresh();
    prompts();
    root.focus({ preventScroll: true });
  }
  function close() {
    reset();
    ++sequence;
    current = null;
    root.hidden = true;
    uiRoot.inert = false;
    const state = store.getState();
    if (state.hero) stage.resetActorAnim(state.hero.x, state.hero.y);
    audio.setScene(state.story?.scene || 'courtyard');
    lastFocus?.focus?.({ preventScroll: true });
  }
  function leave() {
    if (!current) return;
    if (root.dataset.clean === 'true') {
      toggleClean();
      return;
    }
    if (current.activity) return setView();
    if (current.local) {
      reset();
      showRegion();
      return;
    }
    if (current.district !== 'city' && !current.loading) {
      reset();
      const entry = current.entries.pop();
      const previous = entry?.area || returnTo[current.district];
      current.returning = null;
      const fallback = { city: BY_ID['south-street'], inner:CROSSINGS['inner-west-tea'],
        north:CROSSINGS['north-heights-west'], west:CROSSINGS['west-port-road'] };
      const fromNew = { sluice:'north-sluice', ridge:'west-ridge' }[current.district];
      setDistrict(previous, entry || CROSSINGS[fromNew] || fallback[previous]);
      return;
    }
    close();
  }
  async function open(startArea = 'city') {
    const st = store.getState();
    const preview = st.screen === 'menu';
    if (
      current ||
      st.openPanel ||
      st.activeDialog ||
      st.dayTransition ||
      st.combat?.active ||
      busy() ||
      (!preview && (st.screen !== 'play' || !st.hero))
    )
      return;
    const origin = preview ? BY_ID['south-street'] : BY_ID[st.story.scene];
    const access = districtAccess(st, preview);
    const area = preview && districts.includes(startArea) ? startArea : 'city';
    const token = ++sequence;
    lastFocus = document.activeElement;
    clearMovement();
    current = {
      preview,
      access,
      district: 'city',
      sites: CITY_SITES,
      maps: {},
      entries: [],
      returning: null,
      overview: false,
      activity: null,
      fog: false,
      weatherAt: -10,
      waterFrom: null,
      tradeTime: 0,
      openedAt: null,
      local: null,
      path: [],
      near: null,
      clock: 0,
      until: 0,
      loading: true,
      hero: { x: origin.x, y: origin.y, facing: 1, moving: false },
      slot: preview ? 'morning' : st.clock.slot,
      quiet: !!st.settings.reducedMotion,
      outfit: preview
        ? { gender: 'male', robe: 'bamboo' }
        : { gender: st.hero.gender, robe: st.loadout.robe, heart: st.loadout.heart },
    };
    Object.assign(root.dataset, { clean: 'false', labels: 'false', busy: 'true' });
    root.hidden = false;
    uiRoot.inert = true;
    root.focus({ preventScroll: true });
    action.hidden = notice.hidden = true;
    refresh();
    const [city, extension, inner, porter, visitor, north, heights, port, sluice, ridge, atlasImage, life] = await Promise.all([
      loadImage(manifest.region),
      loadImage(manifest.regionWest),
      loadImage(manifest.regionInner),
      loadImage(manifest.regionPorter),
      loadImage(manifest.actors.hero.reed.female),
      loadImage(manifest.regionNorth), loadImage(manifest.regionHeights),
      loadImage(manifest.regionPort), loadImage(manifest.regionSluice), loadImage(manifest.regionRidge),
      loadImage(manifest.regionAtlas), makeTownLife(manifest),
    ]);
    if (sequence !== token) return;
    if (!city || !extension || !inner || !north || !heights || !port || !sluice || !ridge || !atlasImage) {
      close();
      console.error('江城全景底图读取失败');
      return;
    }
    current.images = { city, extension, inner, porter, visitor, north, heights, port, sluice, ridge, atlas:atlasImage, life };
    current.loading = false;
    root.dataset.busy = 'false';
    setDistrict(
      area,
      area === 'inner' ? CROSSINGS['inner-stele'] : area === 'west' ? CROSSINGS['west-gate'] :
        area === 'city' ? origin : SITES[area][0],
    );
    if (['inner','north','sluice','ridge'].includes(area) && !current.quiet) {
      current.camera = follow(area, current.hero, true);
      cameraTransition(1.65);
    }
    tell(area === 'sluice' ? 'M 看八区，F 起雾，闸前按 E 放水。' : '点金标寻路，V 看街区，M 看全城。', 4);
  }

  // A release is transient to this tour, including when the player leaves
  // the close-up early. Neither the story clock nor its ferry is touched.
  function canRelease(p) {
    return current.preview && current.fog && p?.id === 'sluice-gate';
  }
  async function enter() {
    if (!current || current.loading || current.local || !current.near || current.path.length) return;
    if (canRelease(current.near)) {
      setWater(false,true);
      if (!current.activity) setView(current.near);
      refresh();
      tell('水过契墙，江边三盏灯亮了。', 2.1);
      return;
    }
    if (current.activity) return setView();
    // A warning must never submit the previous, now invisible travel offer.
    if (action.hidden && !current.preview) {
      current.until = 0;
      current.display = null;
      prompts();
      return;
    }
    const p = current.near;
    const gate = districtAccess(store.getState(), current.preview)[p.id];
    if (gate.kind === 'closed') {
      tell(gate.hint);
      return;
    }
    reset();
    if (gate.kind === 'cross') return cross(p);
    if (gate.kind === 'view') return setView(p);
    if (!current.preview) {
      close();
      if (gate.kind === 'walk') requestInteraction('portal', gate.portalId);
      if (gate.kind === 'fast') store.dispatch({ type: 'FAST_TRAVEL', targetScene: p.id });
      return;
    }
    const token = ++sequence;
    current.loading = true;
    root.dataset.busy = 'true';
    await stage.preloadScene(p.id, current.outfit.gender);
    if (sequence !== token) return;
    current.loading = false;
    root.dataset.busy = 'false';
    current.local = p.id;
    current.display = null;
    visit.enter(p.id, { ...current.outfit, timeSlot: current.slot, reducedMotion: current.quiet });
    root.focus({ preventScroll: true });
    refresh();
    tell('点地走动，按 Esc 回到全景。');
    fade();
  }

  function walk(point, p = null) {
    if (!current || current.loading) return;
    if (current.local) {
      visit.click(point);
      return;
    }
    const { hero, nav, access } = current;
    reset();
    current.until = 0;
    current.display = null;
    if (p && access[p.id].kind === 'closed') {
      tell(access[p.id].hint);
      return;
    }
    const dest = p || nav.nearestWalkable(point.x, point.y, [], 42);
    if (!p && distance(dest, point) > 42) {
      tell('这里没有路，试试石阶或小径。');
      return;
    }
    current.path = nav.findPath(hero.x, hero.y, dest.x, dest.y);
    current.target = p;
    prompts();
    if (!current.path.length && distance(hero, dest) > 5) tell('前路不通。');
    root.focus({ preventScroll: true });
  }

  for (const p of ALL_SITES) {
    const pin = el(
      'button',
      {
        className: p.link ? 'mark passage' : 'mark',
        type: 'button',
        'aria-label': p.name,
        dataset: { testid: 'region-place-' + p.id, side: p.link ? (p.x < 400 ? 'left' : 'right') : '',
          heading: p.link && addedSites[areaOf[p.id]].includes(p) ? streetHeading(p) : '' },
        style: { left: p.lamp.x / 12.8 + '%', top: p.lamp.y / 7.2 + '%' },
        onClick: () => walk(p, p),
      },
      [el('span', { text: p.name, dataset: { uiRole: 'label' } })],
    );
    marks.append(pin);
    pins.set(p, pin);
  }
  root.addEventListener('pointerdown', (e) => {
    if (!current || !atlas.root.hidden || e.button !== 0 || e.target.closest('button') || current.loading) return;
    if (root.dataset.clean === 'true') {
      toggleClean();
      return;
    }
    if (current.activity) return setView();
    const pt = stage.clientToWorld(e.clientX, e.clientY);
    if (!pt.inside) return;
    const world = current.local ? pt : unproject(current.camera, pt);
    if(current.preview && current.district==='sluice' && !current.local){
      const x=world.x/INNER_SCALE,y=world.y/INNER_SCALE;
      if((y>=308 && y<=418 && [722,804,884].some(cx=>Math.abs(x-cx)<24)) ||
         (x>749 && x<852 && y>=181 && y<269))
        return walk(world,current.sites.find(s=>s.id==='sluice-gate'));
    }
    if(current.preview && current.district==='north' && !current.local){
      const x=world.x/INNER_SCALE,y=world.y/INNER_SCALE;
      if((x>=257 && x<=284 && y>=576 && y<=604) || (Math.abs(x-326)<9 && y>614 && y<638))
        return walk(world,current.sites.find(s=>s.id==='north-market'));
    }
    walk(world, current.local ? null : hitPlace(world.x, world.y, current.sites));
  });
  root.addEventListener(
    'wheel',
    (e) => {
      if (!current || !atlas.root.hidden || current.loading || current.local || current.activity || e.ctrlKey || !e.deltaY) return;
      e.preventDefault();
      switchCamera(e.deltaY > 0);
    },
    { passive: false },
  );
  root.addEventListener('click', () => audio.unlock());
  // Capture before the field and dialogue shortcuts. The user's menu and live
  // inputs must never reach the other mode, even during the async scene load.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return;
      if (!current) {
        if (e.code === 'KeyG' && !e.repeat && store.getState().screen === 'play') {
          e.preventDefault();
          open();
        }
        return;
      }
      e.stopImmediatePropagation();
      if (e.code === 'Tab' || e.code==='F11') return;
      if (e.target.tagName === 'BUTTON' && ['Space', 'Enter'].includes(e.code)) return;
      e.preventDefault();
      if (e.repeat) return;
      audio.unlock();
      if (!atlas.root.hidden) {
        if (e.code === 'Escape' || e.code === 'KeyM') toggleAtlas();
        return;
      }
      if (e.code === 'Escape') {
        leave();
        return;
      }
      if (current.loading) return;
      if (directions.has(e.code)) {
        if (current.activity) setView();
        keys.add(e.code);
        current.path = [];
        current.target = null;
        current.until = 0;
        root.focus({ preventScroll: true });
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add(e.code);
      else if (e.code === 'KeyM') toggleAtlas();
      else if (e.code === 'KeyF') toggleFog();
      else if (e.code === 'KeyG') leave();
      else if (e.code === 'KeyH') toggleClean();
      else if (e.code === 'KeyV') switchCamera();
      else if (e.code === 'KeyN') toggleNames();
      else if (e.code === 'KeyT') nextTime();
      else if (['KeyE', 'Space', 'Enter'].includes(e.code) && root.dataset.clean !== 'true') enter();
    },
    true,
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function prompts() {
    const { hero, target, access, path, local, clock, until } = current;
    const near =
      local || path.length
        ? null
        : current.sites.find((p) => access[p.id].kind !== 'closed' && distance(p, hero) < 20);
    for (const [p, pin] of pins) {
      const over = Math.abs(hero.x - p.lamp.x) < 20 && hero.y - p.lamp.y > -14 && hero.y - p.lamp.y < 51;
      if (pin.dataset.over !== String(over)) pin.dataset.over = String(over);
    }
    current.near = near;
    const display = [near?.id, target?.id, clock < until, local, current.activity?.id,current.fog,current.slot].join('/');
    if (display === current.display) return;
    current.display = display;
    for (const [p, pin] of pins) {
      pin.dataset.near = String(near === p);
      pin.dataset.ready = String(near === p && (current.preview || clock >= until));
      pin.dataset.target = String(target === p);
    }
    notice.hidden = clock >= until;
    const release = canRelease(near);
    action.hidden = !near || !notice.hidden || (!!current.activity && !release);
    if (!action.hidden) {
      const gate = access[near.id];
      const exchange = current.preview && near.id==='north-market';
      const dispute = current.preview && near.id==='sluice-tokens' && current.fog;
      const line = release ? '契墙水尺见底，江口等着开航。'
        : exchange ? '残灵石兑四文，汤面一碗'+facePrice(current.fog)+'文。'
        : dispute ? '水尺见底，众人正等总闸放水。'
        : gate.hint || (target === near ? near.detail : '');
      actionTitle.textContent = near.name;
      detail.hidden = !line;
      detail.textContent = line;
      accept.firstChild.textContent =
        release ? '开闸放水' : exchange ? '看兑钱' : dispute ? '看争水'
        : near.verb || { walk: '走过去', here: '回到此处', fast: '快行', visit: '走进去' }[gate.kind];
    }
  }
  function tick(dt) {
    if (!current || current.loading || !atlas.root.hidden) return;
    current.clock += dt;
    if (current.preview && !current.quiet && !current.fog && current.slot!=='night') current.tradeTime+=dt;
    const { hero, path, local, nav, clock, slot, quiet, art } = current;
    const held = (a, b) => Number(keys.has(a) || keys.has(b));
    const dx = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
    const dy = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
    const fast = held('ShiftLeft', 'ShiftRight');
    if (local) {
      visit.tick({ dt, clock, dx, dy, fast, timeSlot: slot, reducedMotion: quiet });
    } else {
      const speed = fast ? 232 : 143;
      const step =
        dx || dy
          ? nav.stepKeyboard(hero.x, hero.y, dx, dy, speed, dt)
          : nav.stepPath(hero.x, hero.y, path, speed, dt);
      Object.assign(hero, { x: step.x, y: step.y, moving: step.moving });
      if (Math.abs(step.dx) > 0.05) hero.facing = Math.sign(step.dx);
      Object.assign(art, {
        slot,
        clock: quiet ? 0 : clock,
        end: path.at(-1),
        hero,
        activity: current.activity,
        tour: current.preview,
        watchGate: current.fog && current.near?.id==='sluice-gate' && !current.overview,
        tradeTime: current.tradeTime,
        waterFrom: current.waterFrom,
        weatherAge: quiet ? 10 : clock-current.weatherAt,
        fog: current.fog,
        releaseAge: current.openedAt === null ? null : quiet ? 6 : clock - current.openedAt,
        quiet,
      });
      updateCamera();
      stage.renderRegion({
        art,
        hero,
        ...current.outfit,
        dt,
        reset: current.reset,
        onFootstep: () => audio.playFootstep(current.district === 'city' && hero.x > 750 ? 'grass' : 'stone'),
      });
      current.reset = false;
    }
    prompts();
  }
  return { active, open, inspect, tick };
}
