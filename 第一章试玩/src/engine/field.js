import { createFieldArt, FUSES, BELLS, fields as streetSites, RACK, SWAY } from './field-art.js';
import { CART, homeSite, PACKETS, PAST, SIDE_STEPS } from '../core/gust.js';
import { getArtById } from '../core/combat.js';
import './field.css';

const near = (pos, x, y, r) => Math.hypot(pos.x - x, pos.y - y) <= r;
const otherSpot = { 'to-river-pier': 'gate' };
const shift = (n, mask) => [0, 1, 2].map((i) => (i + n) % 3).find((i) => !(mask & (1 << i)));
const menuText = {
  home: '旧物',
  noodle: '断火引',
  herb: '扶药架',
  gate: '过哨',
};
export function createField({ stage, store, audio, clearMovement, walkTo }) {
  const art = createFieldArt(stage);
  const tools = document.createElement('div');
  tools.className = 'gust-tools';
  stage.stageBox.append(tools);
  const choices = document.createElement('div');
  choices.className = 'gust-choices';
  choices.hidden = true;
  const say = document.createElement('div');
  say.className = 'gust-voice';
  say.setAttribute('aria-live', 'polite');
  const options = document.createElement('div');
  options.className = 'gust-options';
  choices.append(say, options);
  tools.append(choices);
  const pins = {};
  // The three fixed targets can be selected faster than a spell travels.
  // Keep the order, discard repeated clicks, and forget it on exit or a miss.
  const pendingShots = [];
  let spot = '',
    mode = '',
    shot = null,
    cast = null,
    splash = null,
    time = 0,
    cart = CART.park,
    returnTrip = null,
    elapsed = 0,
    until = 0;
  let held = null,
    wasBlocked = null,
    gesture = null,
    entrance = 0;
  const st = () => store.getState();
  const fields = {
    get home() {
      return homeSite(st().story?.pastEvent);
    },
    ...streetSites,
  };
  const [woodX, woodY] = homeSite('sword').target;
  function parkCart() {
    if (cart !== CART.park) returnTrip = { start: time, x: cart };
    cart = CART.park;
  }
  function cartPosition() {
    if (returnTrip) {
      const p = Math.min(1, (time - returnTrip.start) / 1.1);
      const k = p * p * (3 - 2 * p);
      return {
        x: returnTrip.x + (CART.park - returnTrip.x) * k,
        y: CART.restY + 25 * (1 - Math.min(1, k * 4)),
      };
    }
    return { x: cart, y: CART.restY + Math.min(25, (CART.park - cart) * 0.7) };
  }
  const available = (id, s = st()) => {
    if (s.screen !== 'play' || !s.hero || s.combat?.active || s.openPanel || s.activeDialog)
      return false;
    if (id === 'home')
      return (
        s.story.scene === 'courtyard' &&
        Object.hasOwn(PAST, s.story.pastEvent) &&
        !s.story.pastUsed &&
        !s.story.lesson.farewellDone
      );
    const g = s.story.gust;
    return (
      s.story.scene === 'south-street' &&
      s.story.lesson.farewellDone &&
      getArtById(s.story.lesson.learnedArtId) &&
      g &&
      (g[id] === 'open' || g[id] === 'burnt' || g[id] === 'spilled')
    );
  };
  for (const [id, obj] of Object.entries(fields)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gust-pin';
    btn.dataset.testid = 'field-' + id;
    btn.textContent = menuText[id];
    btn.hidden = true;
    btn.style.left = obj.badge[0] / 12.8 + '%';
    btn.style.top = obj.badge[1] / 7.2 + '%';
    btn.onclick = () => {
      btn.blur();
      intercept('field', id);
    };
    tools.append(btn);
    pins[id] = btn;
  }
  function close() {
    if (!spot) return;
    clearMovement();
    if (mode === 'cart') parkCart();
    spot = '';
    mode = '';
    shot = null;
    pendingShots.length = 0;
    held = null;
    until = 0;
    elapsed = 0;
    choices.hidden = true;
    document.body.classList.remove('gust-active');
    options.replaceChildren();
  }
  function reset() {
    close();
    returnTrip = null;
    cast = null;
    splash = null;
    gesture = null;
    tools.hidden = true;
    art.clear();
    wasBlocked = null;
    entrance = time;
  }
  function hint(line, duration = 1.7) {
    until = time + duration;
    say.textContent = line;
  }
  function finish(action, method, part) {
    const result = store.dispatch({ type: 'FIELD_ACTION', place: action, method, part });
    if (!result.ok) {
      hint(result.error);
      return false;
    }
    if (!available(action)) {
      close();
      return true;
    }
    return true;
  }
  function show(line, buttons) {
    choices.hidden = false;
    document.body.classList.add('gust-active');
    say.textContent = line;
    until = 0;
    elapsed = 0;
    options.replaceChildren();
    const make = (id, label, fn, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.testid = 'gust-' + id;
      btn.className = id === 'exit' ? 'gust-exit' : i === 0 ? 'gust-primary' : '';
      const kbd = document.createElement('kbd');
      kbd.textContent = id === 'exit' ? 'Esc' : String(i + 1);
      btn.append(kbd, document.createTextNode(label));
      btn.onclick = () => {
        btn.blur();
        audio.playUiClick();
        fn();
      };
      return btn;
    };
    buttons.forEach((args, i) => options.append(make(...args, i)));
    options.append(make('exit', mode === 'choose' || spot === 'home' ? '走开' : '换手法', cancel));
  }
  function cancel() {
    if (mode === 'choose' || spot === 'home') {
      close();
      return;
    }
    shot = null;
    pendingShots.length = 0;
    held = null;
    clearMovement();
    if (!closeEnough(spot, st())) {
      const target = spot;
      close();
      intercept('field', target);
      return;
    }
    offer();
  }
  function offer() {
    pendingShots.length = 0;
    mode = 'choose';
    parkCart();
    const s = st(),
      g = s.story.gust;
    const past = PAST[s.story.pastEvent];
    if (spot === 'home') {
      if (s.story.pastEvent === 'sword') {
        mode = 'trace';
        show('沿金痕向右上划，或等剑光重合时按 1。', [['recall', past[1], () => strike()]]);
      } else {
        show(past[2], [
          [
            'recall',
            past[1],
            () => {
              const act = s.story.pastEvent;
              if (!finish('home', 'recall')) return;
              gesture = { act, start: time };
              audio.playField(act === 'bowl' ? 'sip' : 'wood');
            },
          ],
        ]);
      }
    } else if (spot === 'noodle') {
      const buttons = [
        ['fire', '施术断引', () => begin('fire')],
        ['cart', '推水车', () => begin('cart')],
      ];
      if (g.noodle === 'burnt') buttons.push(['pay', '赔一灵石', () => finish('noodle', 'pay')]);
      show(g.noodle === 'burnt' ? '「棚角烧穿了！快把水推来！」' : '「别让火星爬上油布！」', buttons);
    } else if (spot === 'herb') {
      const spill = g.herb === 'spilled';
      show(spill ? '「别踩！帮我捡起那三包药。」' : '「看准架子立直那一下，帮我定住！」', [
        spill
          ? ['gather', '拾药包', () => begin('gather')]
          : ['brace', '施术稳架', () => begin('brace')],
        ['vouch', '玉简记账', () => finish('herb', 'token')],
      ]);
    } else {
      show(
        s.story.pastUsed && s.story.pastEvent === 'letter'
          ? '「接过家信了。亮个玉简便放行。」'
          : '「风急，当心落水。试试你能否挑响三铃？」',
        [
          ['bells', '挑铜铃', () => begin('bells')],
          [
            'token',
            '亮玉简',
            () => {
              audio.playField('bell');
              finish('gate', 'token');
            },
          ],
          [
            'alley',
            '绕东阶',
            () => {
              mode = 'alley';
              show('沿树后的东阶下去，绕过拦索。', []);
              if (
                !walkTo(SIDE_STEPS, null, [
                  { x: 910, y: 393 },
                  { x: 940, y: 452 },
                ])
              ) {
                offer();
                hint('石阶太窄，退几步再试。');
              }
            },
          ],
        ],
      );
    }
  }
  function begin(next) {
    mode = next;
    wasBlocked = null;
    const help = {
      fire: '点三处火星，或等准星移到火引时按 1',
      brace: '架脚泛青时施术，点架子或按 1',
      bells: '点亮起的铜铃，或按 1 逐个挑响',
      cart: '走到车把后，向左推车靠近炉子',
      gather: '点药包，或走近逐一拾起',
    }[mode];
    const button =
      mode === 'gather'
        ? ['next', '走近药包', nextPacket]
        : mode === 'cart'
          ? ['push', '向左推', push]
          : ['cast', getArtById(st().story.lesson.learnedArtId).name, () => launch()];
    show(help, [button]);
    if (mode === 'cart') walkTo({ x: CART.park + CART.handle, y: CART.pushY });
  }
  function nextPacket() {
    const s = st();
    const i = shift(0, s.story.gust.bags);
    if (i !== undefined) walkTo({ x: PACKETS[i][0], y: PACKETS[i][1] });
  }
  function push() {
    // Accept the input during the approach, without cutting through the cart.
    const via = near(st().hero, cart + CART.handle, CART.pushY, 10)
      ? []
      : [{ x: cart + CART.handle, y: CART.pushY }];
    walkTo({ x: CART.stove + CART.handle - 8, y: CART.pushY }, null, via);
  }
  function closeEnough(id, s) {
    if (id === 'home') return near(s.hero, fields.home.x, fields.home.y, 106);
    if (id === 'gate') return near(s.hero, 625, 465, 133) && s.hero.y < 413;
    const pt = fields[id];
    return near(s.hero, pt.x, pt.y, 158);
  }
  function intercept(kind, id, arrived = false) {
    const place = kind === 'field' ? id : otherSpot[id];
    if (!place || !available(place)) return false;
    if (spot) return true;
    const s = st(),
      [x, y] = fields[place].stand;
    if (!arrived && (!closeEnough(place, s) || !near(s.hero, x, y, place === 'home' ? 12 : 38))) {
      walkTo({ x, y }, { kind: 'field', id: place });
    } else if (closeEnough(place, s)) {
      clearMovement();
      spot = place;
      audio.playField('wood');
      offer();
    }
    return true;
  }
  function closest(s) {
    return Object.keys(fields)
      .filter((id) => available(id, s) && closeEnough(id, s))
      .sort((a, b) => {
        const d = (id) => Math.hypot(s.hero.x - fields[id].x, s.hero.y - fields[id].y);
        return d(a) - d(b);
      })[0];
  }
  function closerPerson(s, id) {
    if (!['noodle', 'herb'].includes(id)) return false;
    const d = (x, y) => Math.hypot(s.hero.x - x, s.hero.y - y);
    const actorDist = d(id === 'herb' ? 924 : 295, 330);
    return actorDist <= 112 && actorDist < d(fields[id].x, fields[id].y);
  }
  function chatter(s) {
    if (s.story.scene !== 'south-street' || !s.story.gust) return null;
    const g = s.story.gust;
    const calls = [];
    if (available('noodle', s))
      calls.push({
        hotspotId: 'noodle',
        request: g.noodle,
        line: g.noodle === 'burnt' ? '水车！快推过来！' : '哎！油布上有火！',
      });
    if (available('herb', s))
      calls.push({
        hotspotId: 'herb',
        request: g.herb,
        line: g.herb === 'open' ? '架子，帮我扶一把！' : '别踩着药包！',
      });
    return calls.length ? calls : null;
  }
  function nearby() {
    if (spot) return true;
    const id = closest(st());
    return !!id && !closerPerson(st(), id) && intercept('field', id);
  }
  function focusIndex() {
    const n = Math.floor(elapsed / (st().settings.reducedMotion ? 1.85 : 1.05)) % 3;
    if (mode === 'fire') return shift(n, st().story.gust.fire) ?? 0;
    if (mode === 'bells') return st().story.gust.bells;
    return n;
  }
  function launch(pt) {
    if (!['fire', 'bells', 'brace'].includes(mode)) return;
    if (shot) {
      if (mode === 'brace' || pendingShots.length >= 2) return;
      const targets = mode === 'bells' ? BELLS : FUSES;
      const r = mode === 'bells' ? 21 : shot.range;
      const index = pt ? targets.findIndex(([x, y]) => near(pt, x, y, r)) : -1;
      if (index >= 0) {
        const [x, y] = targets[index];
        if (
          near({ x: shot.ox + shot.dx, y: shot.oy + shot.dy }, x, y, r) ||
          pendingShots.some((p) => p && near(p, x, y, r))
        )
          return;
      }
      pendingShots.push(pt ?? null);
      return;
    }
    const s = st(),
      h = s.hero;
    const aim = pt || { fire: FUSES[focusIndex()], brace: RACK(time), bells: BELLS[focusIndex()] }[mode];
    const [x, y] = Array.isArray(aim) ? aim : [pt.x, pt.y];
    const ox = h.x,
      oy = h.y - 63,
      dx = x - ox,
      dy = y - oy;
    const skill = getArtById(s.story.lesson.learnedArtId);
    cast = { start: time, art: skill, castAngle: Math.atan2(dy, dx), facing: dx < 0 ? -1 : 1 };
    shot = {
      ox,
      oy,
      dx,
      dy,
      art: skill,
      travel: Math.max(0.13, Math.hypot(dx, dy) / skill.speed),
      release: time + 0.2,
      sway: SWAY(time),
      range: Math.min(44, 18 + skill.radius * 0.74),
    };
    audio.playArtCast(skill.id);
  }
  function land() {
    const { ox, oy, dx, dy, sway, range } = shot;
    const pt = { x: ox + dx, y: oy + dy };
    shot = null;
    const g = st().story.gust;
    function burst(wet = false) {
      splash = { start: time, ...pt, wet };
      audio.playField(wet ? 'water' : 'bell');
    }
    if (mode === 'fire') {
      const i = FUSES.findIndex(([x, y]) => near(pt, x, y, range));
      if (i !== -1 && g.fire & (1 << i)) return;
      if (i !== -1) {
        burst();
        finish('noodle', 'cast', i);
      } else {
        finish('noodle', 'miss');
        offer();
        audio.playField('wood');
      }
    } else if (mode === 'brace') {
      if (Math.abs(sway) < 0.53 && near(pt, fields.herb.x, 186, range + 16)) {
        burst(true);
        finish('herb', 'cast');
      } else {
        finish('herb', 'miss');
        offer();
        audio.playField('jar');
      }
    } else if (mode === 'bells') {
      const i = BELLS.findIndex(([x, y]) => near(pt, x, y, Math.min(21, range)));
      if (i === g.bells) {
        burst();
        finish('gate', 'skill', i);
      } else {
        audio.playField('wood');
        hint('「循着金光来，一只一只挑。」');
      }
    }
  }
  function alignment() {
    if (st().settings.reducedMotion) return 0;
    return Math.sin(elapsed * 2.9);
  }
  function strike(stroke) {
    if (spot !== 'home' || mode !== 'trace') return;
    const success = stroke ?? Math.abs(alignment()) < 0.55;
    if (!success) {
      hint('再试一次，顺着金痕向右上划。', 1.1);
      audio.playField('wood');
      return;
    }
    const facing = st().hero.x > woodX ? -1 : 1;
    if (!finish('home', 'recall')) return;
    gesture = { act: 'sword', start: time };
    cast = {
      start: time,
      art: getArtById('sword'),
      facing,
      castAngle: Math.atan2(woodY - st().hero.y + 58, woodX - st().hero.x),
    };
    splash = { start: time + 0.18, x: woodX, y: woodY };
    audio.playArtCast('sword');
  }
  function trace(e, point) {
    if (!held || held.id !== e.pointerId) return false;
    held.to = point;
    if (e.type === 'pointermove') return true;
    const from = held.from;
    held = null;
    if (e.type === 'pointerup') {
      const dx = point.x - from.x,
        dy = point.y - from.y;
      const across = from.x < woodX && point.x > woodX && dx > 8 && dy < -2 && -dy / dx < 1.55;
      strike(across && Math.abs(from.y + (dy * (woodX - from.x)) / dx - woodY) < 30);
    }
    return true;
  }
  function tap(pt, e) {
    if (spot) {
      if (mode === 'trace') {
        if (!near(pt, woodX, woodY, 110)) {
          close();
          return true;
        }
        held = { from: pt, to: pt, id: e.pointerId };
        stage.stageBox.setPointerCapture(e.pointerId);
        return true;
      }
      if (['fire', 'bells', 'brace'].includes(mode)) {
        launch(pt);
        return true;
      }
      if (mode === 'cart') {
        if (pt.x < cart + 37) push();
        else walkTo({ x: cart + CART.handle, y: CART.pushY });
        return true;
      }
      if (mode === 'gather') {
        walkTo(pt);
        return true;
      }
      close();
      return true;
    }
    for (const [id, o] of Object.entries(fields)) {
      if (!available(id)) continue;
      const [left, top, right, bottom] = o.hit;
      if (
        (id === 'noodle' &&
          (FUSES.some(([x, y]) => near(pt, x, y, 37)) ||
            (Math.abs(pt.x - CART.park) <= 46 && pt.y > CART.restY - 74 && pt.y < CART.restY + 6))) ||
        (pt.x >= left && pt.x <= right && pt.y >= top && pt.y <= bottom)
      ) {
        return intercept('field', id);
      }
    }
    return false;
  }
  function key(e) {
    if (!spot) return false;
    if (e.code === 'Escape') {
      if (!e.repeat) cancel();
      return true;
    }
    if (/^(?:Key[WASD]|Arrow)/.test(e.code)) {
      if (mode !== 'cart' && mode !== 'gather') close();
      return false;
    }
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0 || ['KeyE', 'Enter', 'Space'].includes(e.code)) {
      if (!e.repeat) options.querySelectorAll('button:not(.gust-exit)')[Math.max(0, n)]?.click();
      return true;
    }
    if (['KeyB', 'KeyC', 'KeyJ', 'KeyM'].includes(e.code)) close();
    return false;
  }
  function press(step) {
    const s = st();
    if (
      available('gate', s) &&
      step.dy > 0 &&
      step.y >= 405 &&
      step.y < 425 &&
      step.x >= 579 &&
      step.x <= 678 &&
      !spot
    ) {
      clearMovement();
      spot = 'gate';
      offer();
      return true;
    }
    if (
      available('gate', s) &&
      (mode === 'alley' || !spot) &&
      near(step, SIDE_STEPS.x, SIDE_STEPS.y, 24)
    ) {
      clearMovement();
      if (finish('gate', 'alley')) store.dispatch({ type: 'ENTER_PORTAL', portalId: 'to-river-pier' });
      return true;
    }
    if (!spot) return false;
    if (mode === 'alley') {
      if (step.arrived) cancel();
      return true;
    }
    if (mode === 'gather') {
      const g = s.story.gust;
      const i = PACKETS.findIndex(([x, y], k) => !(g.bags & (1 << k)) && near(step, x, y, 33));
      if (i >= 0) {
        audio.playField('wood');
        finish('herb', 'gather', i);
      }
      if (!near(step, 1086, 337, 236)) close();
    } else if (mode === 'cart') {
      if (
        Math.abs(step.y - CART.pushY) < 24 &&
        step.dx < 0 &&
        Math.abs(step.x - cart - CART.handle) < 26
      ) {
        cart = Math.max(CART.stove, cart + step.dx);
        if (cart <= CART.stove + 1) {
          splash = { x: CART.stove, y: 208, start: time, wet: true };
          audio.playField('water');
          finish('noodle', 'cart');
        }
      }
      if (!near(step, cart, CART.pushY, 220)) close();
    }
    return true;
  }
  function update(dt) {
    const s = st();
    if (s.screen !== 'play' || s.combat?.active) {
      if (!tools.hidden || spot || cast || splash) reset();
      return null;
    }
    const frozen = s.openPanel || s.activeDialog;
    if (frozen) {
      close();
      return null;
    }
    time += dt;
    if (returnTrip && time - returnTrip.start >= 1.1) returnTrip = null;
    if (gesture && (time - gesture.start > 1.1 || !near(s.hero, ...fields.home.stand, 24)))
      gesture = null;
    if (splash && time - splash.start > 0.8) splash = null;
    if (spot) {
      elapsed += dt;
      if (shot && time >= shot.release + shot.travel) {
        land();
        if (pendingShots.length) launch(pendingShots.shift());
      }
      if (until && time > until) {
        until = 0;
        if (mode === 'bells') say.textContent = '从左至右，依次挑响铜铃。';
      }
      if (mode === 'trace' && time >= until) {
        const go = Math.abs(alignment()) < 0.55;
        const line = go ? '剑光重合了，按 1 出剑！' : '沿金痕向右上划，或等剑光重合时按 1。';
        if (say.textContent !== line) say.textContent = line;
      }
      if (mode === 'brace') {
        const go = Math.abs(SWAY(time)) < 0.53;
        if (go !== wasBlocked) {
          say.textContent = go ? '架子立直了，快出手！' : '等架子回正泛青，点架子或按 1';
          wasBlocked = go;
        }
      }
    }
    if (cast && time - cast.start < 0.68) {
      const castAge = time - cast.start;
      return { ...cast, castAge, windup: Math.max(0, 0.2 - castAge) };
    }
    cast = null;
    if (gesture && gesture.act !== 'sword' && time - gesture.start < 0.9) {
      return { facing: -1, handling: gesture.act };
    }
    if (spot && !['cart', 'gather', 'alley'].includes(mode)) {
      const { x, y } = fields[spot];
      return { facing: x < s.hero.x ? -1 : 1, lookAt: { x, y } };
    }
    return null;
  }
  function render(s) {
    art.draw(s, time, {
      action: mode,
      shot,
      splash,
      gesture,
      held,
      alignment: alignment(),
      age: time - entrance,
    });
    const visible = !s.openPanel && !s.activeDialog && !s.combat?.active && s.screen === 'play';
    tools.hidden = !visible;
    if (!visible) return;
    const nearId = closest(s);
    for (const [id, btn] of Object.entries(pins)) {
      btn.hidden = Boolean(spot) || !available(id, s);
      if (btn.hidden) continue;
      if (id === 'home') {
        btn.style.left = fields.home.badge[0] / 12.8 + '%';
        btn.style.top = fields.home.badge[1] / 7.2 + '%';
      }
      const hot = nearId === id && !closerPerson(s, id);
      const label =
        id === 'home'
          ? PAST[s.story.pastEvent][1]
          : id === 'herb' && s.story.gust.herb === 'spilled'
            ? '拾药包'
            : menuText[id];
      if (btn.textContent !== label) btn.textContent = label;
      if (btn.dataset.near !== String(hot)) btn.dataset.near = String(hot);
      const alert = String(id === 'noodle' || id === 'herb');
      if (btn.dataset.alert !== alert) btn.dataset.alert = alert;
      if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
    }
  }
  return {
    visitGround: art.ground,
    ground: (ctx) =>
      art.ground(ctx, st(), time, {
        action: mode,
        cart: cartPosition(),
        gesture,
        age: time - entrance,
        focus: focusIndex(),
      }),
    closerPerson,
    chatter,
    trace,
    intercept,
    press,
    key,
    tap,
    nearby,
    render,
    update,
    reset,
    blocks: () => !!spot,
    closest,
  };
}
