/* exported time, showHUD, interact, tick */
'use strict';
let place = 'village',
  time = 0,
  fadeTime = 0,
  showHUD = true,
  dialog = null,
  panel = '',
  task = 0;
let path = [],
  point = null,
  action = null;
const rope = { t: 0.06, phase: 0, seconds: 0, face: 1, goal: null },
  held = new Set();
const closeTo = (x, y) => length(hero.x, hero.y, x, y);
function stop() {
  point = null;
  action = null;
  path = [];
  hero.walking = false;
  rope.goal = null;
}
function walkTo(p, cb = null) {
  const m = floorMap(),
    pt = m.nearest(...p, 119);
  const legs = pt && m.route(hero.x, hero.y, ...pt);
  if (!legs) {
    stop();
    toast('沿石板路走吧');
    return;
  }
  point = pt;
  path = legs;
  action = cb;
}
function switchPlace(next, pos, facing) {
  stop();
  place = next;
  fadeTime = 0.235;
  hero.x = pos[0];
  hero.y = pos[1];
  hero.dx = 0;
  hero.dy = facing;
  if (next === 'bridge') {
    rope.t = 0.06;
    rope.seconds = 0;
    rope.face = 1;
    rope.phase = 0;
  }
  updateCam(0, true);
  refreshHUD();
}
function enter(front) {
  switchPlace('room', front ? [835, 832] : [845, 378], front ? -1 : 1);
}
function exitRoom(front) {
  switchPlace('village', front ? portalIn : portalBack, front ? 1 : -1);
}
function downRoad() {
  switchPlace('bridge', [0, 0], 1);
  toast('沿吊桥走走，往左可回村');
}
function returnToVillage() {
  switchPlace('village', [973, 1034], -1);
}
function route(id) {
  if (panel) openPanel('');
  if (dialog) return;
  if (place === 'bridge') {
    if (id === 'south') return;
    rope.goal = 0;
    action = () => {
      returnToVillage();
      if (id !== 'return') route(id);
    };
    return;
  }
  if (place === 'room') {
    if (id === 'entry' || id === 'room') {
      walkTo(sites.room);
      return;
    }
    if (id === 'back' || id === 'front') {
      const front = id === 'front';
      walkTo(front ? sites.fromFront : sites.fromBack, () => exitRoom(front));
      return;
    }
    if (id === 'counter' || id === 'lunch') {
      walkTo(sites[id], id === 'counter' ? look : meal);
      return;
    }
    const back = ['rack', 'pick', 'view', 'rear', 'east'].includes(id);
    walkTo(back ? sites.fromBack : sites.fromFront, () => {
      exitRoom(!back);
      route(id);
    });
    return;
  }
  if (id === 'entry' || id === 'room') {
    const back = hero.y < -70 || (hero.x > 1680 && hero.y < 150);
    walkTo(back ? sites.rear : sites.entry, () => {
      enter(!back);
      if (id === 'room') walkTo(sites.room);
    });
    return;
  }
  if (id === 'front' || id === 'back') {
    walkTo(id === 'front' ? sites.entry : sites.rear, () =>
      enter(id === 'front'),
    );
    return;
  }
  if (id === 'porter') {
    if (closeTo(porter.x, porter.y) < 124) {
      talkPorter();
      return;
    }
    const x = porter.x + (hero.x > porter.x ? 89 : -89);
    walkTo([x, deckY(x)], talkPorter);
    return;
  }
  if (id === 'pick') {
    walkTo(sites.rack, pick);
    return;
  }
  walkTo(
    sites[id],
    id === 'chef' ? talkGranny : id === 'south' ? downRoad : null,
  );
}
function actionHere() {
  if (place === 'room') {
    if (hero.y < 433 && Math.abs(hero.x - 845) < 121) return 'back';
    if (hero.y > 732 && Math.abs(hero.x - 832) < 134) return 'front';
    if (hero.x > 1065 && hero.y < 537) return 'counter';
    return 'lunch';
  }
  if (place === 'bridge') return rope.t > 0.89 ? 'view' : 'return';
  if (closeTo(...sites.rack) < 138) return 'pick';
  if (closeTo(...sites.rear) < 110) return 'back';
  if (closeTo(...sites.entry) < 84) return 'front';
  if (closeTo(1297, 293) < 169 && hero.y < 441) return 'chef';
  if (closeTo(porter.x, porter.y) < 145) return 'porter';
  if (hero.y > 912) return 'south';
  if (closeTo(...sites.river) < 104) return 'river';
  if (hero.y < -413) return 'view';
  return task === 1 ? 'pick' : 'chef';
}
function interact() {
  const a = actionHere();
  if (a === 'view') {
    say(
      place === 'bridge' ? '悬桥尽头' : '山上',
      place === 'bridge'
        ? '山下雾还没散。旧渡在那片云海的另一头。\n这段路先走到这里，向左折返就能回面铺。'
        : '这里能听见山泉从竹林里流下来的声音。',
    );
    return;
  }
  if (a === 'river') {
    say(
      '竹水车',
      '水从竹槽落下，推着木轮慢慢转。阿婆说，隔着两条巷子也能听出今天的水势。',
    );
    return;
  }
  if (a === 'return' && rope.t < 0.09) {
    returnToVillage();
    return;
  }
  if (a === 'pick' && closeTo(...sites.rack) < 110) {
    pick();
    return;
  }
  if (a === 'chef' && closeTo(1297, 293) < 119) {
    talkGranny();
    return;
  }
  if (a === 'lunch') {
    meal();
    return;
  }
  route(a);
}
function talkGranny() {
  hero.dx = 0.89;
  hero.dy = -0.57;
  if (task === 2) {
    task = 3;
    say(
      '阿婆',
      '“正好，汤滚了。坐里头去，第一碗给你。\n下山还得走两天，别饿着肚子赶路。”',
    );
  } else if (task >= 3) say('阿婆', '“路上别急，过桥的时候扶着点绳子。”');
  else {
    task = 1;
    say(
      '阿婆',
      '“帮我去屋后收一把细面，好不好？\n从挂面下面的门进去，穿过堂屋就到了。”',
    );
  }
}
function talkPorter() {
  say('脚夫', '“要赶去旧渡？过了这座石桥，往南走。\n再往下就是悬桥了。”');
}
function pick() {
  hero.dx = 0;
  hero.dy = -1;
  if (task < 2) {
    task = 2;
    say(
      '晒面架',
      '细面晒得正好。你取下一把，用棉线扎好。\n沿右边石路绕过院墙，就能回到灶前。',
    );
  } else say('晒面架', '竹竿上还挂着一排细面，风一吹，沙沙作响。');
}
function meal() {
  if (task === 3) {
    task = 4;
    say('一碗新麦面', '热汤烫得人直吸气。碗底画着一只小小的麦穗。');
  } else
    say(
      '八仙桌',
      task === 4
        ? '汤喝完了，碗底露出一只小麦穗。'
        : '筷子笼摆在桌边，汤里漂着几星葱花。',
    );
}
function look() {
  say(
    '面案',
    '一团醒好的面，旁边搁着擀面杖。\n这块案板从你小时候就一直用到现在。',
  );
}
const axes = (a, b, c, d) =>
  Number(held.has(c) || held.has(d)) - Number(held.has(a) || held.has(b));
const sprint = () => held.has('ShiftLeft') || held.has('ShiftRight');
function alongRope(dt, x) {
  const before = rope.t;
  if (x) {
    rope.goal = null;
    action = null;
  }
  const step = (sprint() ? 0.268 : 0.173) * dt;
  if (x) rope.t = clamp(before + x * step, 0, 1);
  else if (rope.goal !== null) rope.t += clamp(rope.goal - before, -step, step);
  const dx = rope.t - before;
  hero.walking = Math.abs(dx) > 1e-6;
  if (hero.walking) {
    rope.face = Math.sign(dx);
    const old = rope.phase;
    rope.phase += (Math.abs(dx) * 1188) / 156;
    if (Math.floor(old * 2) !== Math.floor(rope.phase * 2))
      ShopSound.step('wood');
  }
  if (rope.goal !== null && Math.abs(rope.t - rope.goal) < 1e-5) {
    const a = action;
    stop();
    if (a) a();
  } else if (x < 0 && rope.t === 0) returnToVillage();
  else if (x > 0 && rope.t === 1 && before < 1) toast('山路到此，向左可回村');
}
function slide(vx, vy, len) {
  const m = floorMap(),
    o = hero;
  for (const a of [0, 0.42, -0.42, 0.8, -0.8, 1.2, -1.2]) {
    const c = Math.cos(a),
      s = Math.sin(a),
      x = o.x + (vx * c - vy * s) * len * c,
      y = o.y + (vy * c + vx * s) * len * c;
    if (m.at(x, y)) {
      o.x = x;
      o.y = y;
      return true;
    }
  }
  return false;
}
function moveHero(dt) {
  const x = axes('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'),
    y = axes('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown');
  if (place === 'bridge') {
    alongRope(dt, x);
    return;
  }
  const o = hero,
    oldX = o.x,
    oldY = o.y,
    cell = floorMap().at(oldX, oldY),
    stairs = cell === 2 || cell === 5;
  let distance =
    (stairs ? 90 : place === 'room' ? 268 : sprint() ? 361 : 224) * dt;
  if (x || y) {
    stop();
    // Follow the curved deck when only Left/Right is held. Enter the bridge
    // from either landing without having to tap Up for every stone course.
    while (distance > 0) {
      let ax = x,
        ay = y;
      if (place === 'village') {
        if (x && !y && o.x > 335 && o.x < 860 && o.y > 525 && o.y < 655) {
          ay = clamp((deckY(o.x + 19 * x) + 3 - o.y) / 14, -0.88, 0.88);
        } else if (x && !y && o.x > 1480 && o.y > 563 && o.y < 655) {
          ay = clamp((600 - o.y) / 26, -0.53, 0.53);
        } else if (
          !x &&
          y < 0 &&
          o.x > 1199 &&
          o.x < 1343 &&
          o.y > 385 &&
          o.y < 507
        ) {
          ax = clamp((1275 - o.x) / 26, -0.77, 0.77);
        } else if (
          !x &&
          y > 0 &&
          o.x >= 1197 &&
          o.x < 1349 &&
          o.y > 322 &&
          o.y < 454
        ) {
          // At the counter the left post is just outside the line of travel.
          // Slide toward the opening instead of getting pinned against it.
          ax = clamp((1275 - o.x) / 23, -0.95, 0.95);
        }
      }
      const scale = Math.hypot(ax, 1.1 * ay);
      if (!slide(ax / scale, ay / scale, Math.min(2, distance))) break;
      distance -= 2;
    }
  } else {
    while (distance > 0 && path.length) {
      const [a, b] = path[0],
        u = a - o.x,
        v = b - o.y,
        dist = Math.hypot(u, v * 1.1),
        ratio = dist > distance ? distance / dist : 1;
      o.x += u * ratio;
      o.y += v * ratio;
      distance -= dist;
      if (ratio === 1) path.shift();
    }
  }
  const u = o.x - oldX,
    v = o.y - oldY,
    amount = Math.hypot(u, v);
  o.walking = amount > 0.025;
  if (o.walking) {
    o.dx = u / amount;
    o.dy = v / amount;
    const was = o.phase;
    o.phase += stairs
      ? Math.hypot(u / 110, v / (cell === 2 ? 38 : 41))
      : Math.hypot(u, v * 1.31) / (place === 'room' ? 139 : 118);
    if (Math.floor(was * 2) !== Math.floor(o.phase * 2)) {
      ShopSound.step(ground(o.x, o.y).kind);
    }
    o.phase %= 1;
  }
  if (!path.length && point) {
    const fn = action;
    stop();
    if (fn) fn();
    return;
  }
  if (x || y) {
    if (place === 'room') {
      if (y < 0 && o.y < 309) exitRoom(false);
      else if (y > 0 && o.y > 890) exitRoom(true);
    } else {
      if (y < 0 && o.y < 277 && o.y > 239 && o.x > 1101 && o.x < 1178)
        enter(true);
      else if (
        y > 0 &&
        Math.abs(o.x - sites.rear[0]) < 50 &&
        o.y > -89 &&
        o.y < -62
      )
        enter(false);
      else if (y > 0 && o.y > 1120) downRoad();
    }
  }
}
let rest = 0.82;
function walkPorter(dt) {
  const p = porter;
  p.walking = rest <= 0 && action !== talkPorter;
  rest -= dt;
  if (p.walking) {
    p.x += p.dx * dt * 92;
    p.phase = (p.phase + (dt * 92) / 128) % 1;
    if (p.x <= 228 || p.x >= 1133) {
      p.dx *= -1;
      rest = 1.8;
    }
  }
  p.y = deckY(p.x) + 11 - 19 * smooth((203 - closeTo(p.x, p.y)) / 135);
}
function tick(dt) {
  time += dt;
  fadeTime = Math.max(0, fadeTime - dt);
  if (place === 'bridge') rope.seconds += dt;
  if (!dialog && !panel) {
    moveHero(dt);
    if (place === 'village') walkPorter(dt);
  } else {
    hero.walking = false;
    porter.walking = false;
  }
  updateCam(dt);
  ShopSound.update(
    dt,
    place === 'bridge'
      ? 0.13
      : place === 'room'
        ? 0.06
        : 0.89 * smooth((1290 - hero.x) / 619),
    place === 'village'
      ? smooth(1 - closeTo(1350, 274) / 546)
      : place === 'room'
        ? 0.35
        : 0,
    place === 'room',
  );
}
