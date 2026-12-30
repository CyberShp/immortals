import assert from 'node:assert/strict';
import test from 'node:test';
import { createCombatSession, stepCombat } from '../src/core/combat.js';
import { createReedMotion, resolveHeroDrawItem } from '../src/engine/actors.js';
import { REED } from '../src/hero-atlas.js';

const h = REED.cell[1];
const base = { height: REED.rows * h };
const extended = { height: (REED.rows + 1) * h };
const full = { height: (REED.rows + 2) * h };
const palmSheet = { height: (REED.rows + 4) * h };

function sprite(hero, pose, sheet, gender) {
  const frame = resolveHeroDrawItem({
    wardrobeResult: { reed: sheet, gender }, hero, robe: 'bamboo',
    sceneId: 'courtyard', clock: 0, dt: 1 / 60, reducedMotion: false, gaitState: pose,
  });
  assert.equal(frame.img, sheet);
  assert.equal(frame.alpha, 1);
  assert.equal(frame.dir, pose.dir);
  assert.equal(frame.w, REED.cell[0]);
  assert.equal(frame.h, h);
  assert.ok(frame.v >= 0 && frame.v + frame.h <= sheet.height);
  return frame;
}

function draw(hero, pose, sheet = extended, gender = 'male') {
  const frame = sprite(hero, pose, sheet, gender);
  return { bank: frame.v / h, slot: frame.u / frame.w, hand: frame.castHand };
}

test('horizontal combat runs use ten poses in both directions, never on dash or retreat', () => {
  for (const sign of [1, -1]) {
    const hero = { x: 460, y: 420, facing: sign };
    const motor = createReedMotion();
    motor.reset(hero.x, hero.y);
    const aim = { x: hero.x + sign * 500, y: hero.y };
    const tick = (player = {}) => motor.update(hero, player, aim, null, 1 / 60, true);
    tick();
    const seen = new Set();
    for (let i = 0; i < 62; i++) {
      hero.x += sign * 2;
      const pose = tick();
      const frame = draw(hero, pose);
      assert.equal(frame.bank, 10);
      assert.equal(pose.dir, sign);
      seen.add(frame.slot);
      assert.ok(draw(hero, pose, base, 'female').bank < 10);
      assert.ok(draw(hero, pose, base).bank < 10);
    }
    assert.equal(seen.size, 10);
    hero.x -= sign * 3;
    assert.ok(draw(hero, tick()).bank < 10);
    hero.x -= sign * 12;
    assert.ok(draw(hero, tick({ dashActive: true })).bank < 10);
  }
});

test('both side retreats play the guarded shuffle in order through taps and release', () => {
  for (const sign of [-1, 1]) {
    for (const fps of [30, 60, 120, 144]) {
      const hero = { x: 750, y: 448, facing: sign };
      const aim = { x: hero.x + sign * 90, y: hero.y + 1 };
      const motor = createReedMotion();
      const outfit = { reed: full, gender: 'male' };
      let contacts = 0;
      const tick = (p = {}) => {
        const pose = motor.update(hero, p, aim, () => contacts++, 1 / fps, true, outfit, 'courtyard');
        assert.equal(pose.dir, sign);
        return draw(hero, pose, full);
      };
      assert.deepEqual(tick(), { bank: 11, slot: 14, hand: null });
      const steps = new Set();
      let previous;
      for (let i = 0; i < 2 * fps; i++) {
        hero.x -= sign * 184 / fps;
        const frame = tick();
        assert.equal(frame.bank, 11);
        assert.equal(frame.hand, null);
        assert.deepEqual(tick({ vx: -sign * 184 }), frame, 'repeated simulation tick');
        assert.ok(frame.slot < 13);
        if (previous != null) assert.ok((frame.slot - previous + 13) % 13 <= 3, 'skipped or reversed step');
        previous = frame.slot;
        steps.add(frame.slot);
      }
      assert.equal(steps.size, 13);
      assert.equal(contacts, 7);
      for (let i = 0; i < fps * 0.105; i++) {
        const frame = tick();
        assert.equal(frame.bank, 11);
        assert.ok(frame.slot >= previous && frame.slot < 15);
        previous = frame.slot;
      }
      assert.deepEqual(tick(), { bank: 11, slot: 14, hand: null });
      hero.x -= sign;
      assert.equal(tick().slot, 1);
      assert.equal(tick().slot, 14);
      hero.x += sign * 2;
      assert.equal(tick().bank, 10);
      assert.equal(tick().slot, 14);
      hero.x += sign * 3;
      assert.equal(tick().bank, 10, 'quick restart should not flash the old brake');
    }
  }
});

test('repressing during a guarded landing continues the same step, even after a short turn', () => {
  for (const sign of [-1, 1]) {
    for (const pause of [1, 2, 3]) {
      const hero = { x: 600, y: 448, facing: sign };
      const motor = createReedMotion();
      motor.reset(hero.x, hero.y);
      const tick = (moving, dy = 0) => {
        if (moving) hero.x -= sign * 184 / 60;
        const aim = { x: hero.x + sign * 300, y: hero.y + dy };
        return draw(hero, motor.update(hero, {}, aim, null, 1 / 60, true,
          { reed: full, gender: 'male' }, 'courtyard'), full);
      };
      for (let i = 0; i < 7; i++) tick(true);
      let stop;
      for (let i = 0; i < pause; i++) stop = tick(false);
      const next = tick(true);
      assert.equal(next.bank, 11);
      assert.ok(next.slot >= stop.slot && next.slot <= stop.slot + 2);
      tick(false, 145);
      for (let i = 0; i < 7; i++) {
        const rest = tick(false);
        if (rest.bank % 5 === 2) assert.notEqual(rest.slot, 9);
        if (i >= 2) assert.deepEqual(rest, { bank: 11, slot: 14, hand: null });
      }
    }
  }
});

test('a target hovering at the diagonal boundary does not restart a side retreat', () => {
  for (const sign of [-1, 1]) {
    const hero = { x: 600, y: 448, facing: sign };
    const motor = createReedMotion();
    motor.reset(hero.x, hero.y);
    const tick = (dy) => {
      hero.x -= sign * 3;
      const aim = { x: hero.x + sign * 300, y: hero.y + dy };
      return draw(hero, motor.update(hero, {}, aim, null, 1 / 60, true,
        { reed: full, gender: 'male' }, 'courtyard'), full);
    };
    for (let i = 0; i < 12; i++) tick(124);
    for (const dy of [125, 124, 125, 124]) {
      const frame = tick(dy);
      assert.equal(frame.bank, 11);
      assert.ok(frame.slot < 13);
    }
    assert.notEqual(tick(150).bank, 11);
  }
});

test('the new row belongs only to side-on male retreats and yields to casts and dodges', () => {
  for (const [reed, gender] of [[base, 'female'], [extended, 'male'], [full, 'male']]) {
    for (const [dx, dy] of [[1, 0], [1, 1], [0, 1]]) {
      const hero = { x: 610, y: 448, facing: 1 };
      const aim = { x: hero.x + dx * 100, y: hero.y + dy * 100 };
      const motor = createReedMotion();
      const tick = (p = {}) => draw(hero,
        motor.update(hero, p, aim, null, 1 / 60, true, { reed, gender }, 'courtyard'), reed, gender);
      tick();
      for (let i = 0; i < 40; i++) {
        hero.x -= dx * 3;
        hero.y -= dy * 3;
        assert.equal(tick().bank === 11, reed === full && dy === 0);
      }
      assert.ok(tick({ castAge: 0, castAngle: 0, windup: 0.2 }).bank < 11);
      assert.ok(tick({ dashActive: true, vx: -184, vy: 0 }).bank < 10);
    }
  }
});

test('a backward dodge lands facing the locked opponent, without a front-facing flash', () => {
  for (const sign of [-1, 1]) {
    for (const fps of [30, 60, 120, 144]) {
      const hero = { x: 500, y: 420, facing: sign };
      const aim = { x: hero.x + sign * 210, y: hero.y + 6 };
      const motor = createReedMotion();
      motor.reset(hero.x, hero.y);
      for (let i = 0; i < 10; i++) {
        hero.x -= sign * 9;
        const dash = motor.update(hero, { dashActive: true }, aim, null, 1 / fps, true);
        assert.equal(dash.dir, -sign);
      }
      for (let i = 0; i < fps / 4; i++) {
        if (i >= 2) hero.x += sign * 180 / fps;
        const pose = motor.update(hero, {}, aim, null, 1 / fps, true);
        assert.equal(pose.row, 2);
        assert.equal(pose.dir, sign);
        assert.equal(draw(hero, pose).hand, null);
      }
    }
  }
});

test('the palm extends at release and retracts before guard, with no early projectile anchor', () => {
  for (const dir of [1, -1]) {
    const hero = { x: 460, y: 420, facing: dir };
    const aim = { x: hero.x + 200 * dir, y: hero.y };
    const motor = createReedMotion();
    motor.reset(hero.x, hero.y);
    const frames = [];
    for (let i = 0; i <= 36; i++) {
      const castAge = i / 60;
      const p = { castAngle: dir > 0 ? 0 : Math.PI, castAge, windup: Math.max(0, 0.2 - castAge) };
      const pose = motor.update(hero, p, aim, null, 1 / 60, true);
      const frame = draw(hero, pose);
      if (i <= 22) assert.ok((frame.hand.x - hero.x) * dir > 0);
      else assert.equal(frame.hand, null);
      const key = [frame.bank, frame.slot].join('/');
      if (i === 12) assert.equal(key, '7/14');
      if (key !== frames.at(-1)) frames.push(key);
    }
    assert.deepEqual(frames, ['7/13', '2/7', '10/11', '7/14', '10/12', '10/13', '10/14', '10/10', '2/7']);
  }
});

test('eight headings settle from the live stride without playing a standing frame in motion', () => {
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4;
    const hero = { x: 500, y: 400, facing: 1 };
    const motor = createReedMotion();
    motor.reset(hero.x, hero.y);
    const tick = () => draw(hero, motor.update(hero, null, null, null, 1 / 60));
    for (let j = 0; j < 42; j++) {
      hero.x += Math.sin(a) * 3;
      hero.y += Math.cos(a) * 3;
      const { bank, slot } = tick();
      assert.equal(bank % 5, Math.min(i, 8 - i));
      assert.ok(bank < 10 && (bank >= 5 || slot !== 0));
    }
    for (let j = 0; j < 7; j++) {
      const { bank, slot } = tick();
      assert.ok(bank >= 5 || slot !== 0);
    }
    tick();
    const rest = tick();
    assert.equal(rest.bank, Math.min(i, 8 - i));
    assert.equal(rest.slot, 0);
  }
});

// Feed the same outfit to the movement controller and the atlas resolver.
// All assertions below use the actual physical row and column sent to draw.
function motionTrack({ fps = 60, reed = palmSheet, gender = 'male', sign = 1 } = {}) {
  const hero = { x: 720, y: 448, facing: sign };
  const motor = createReedMotion();
  const outfit = { reed, gender };
  let contacts = 0;
  motor.reset(hero.x, hero.y);
  function tick({ dx = 0, dy = 0, player = {}, battle = true, ax = sign * 300, ay = 0 } = {}) {
    hero.x += dx;
    hero.y += dy;
    const aim = battle ? { x: hero.x + ax, y: hero.y + ay } : null;
    const pose = motor.update(hero, player, aim, () => contacts++, 1 / fps, battle, outfit, 'courtyard');
    const frame = draw(hero, pose, reed, gender);
    assert.ok(Number.isInteger(frame.slot) && frame.slot >= 0 && frame.slot < REED.cols);
    return { ...frame, dir: pose.dir };
  }
  return { tick, hero, contacts: () => contacts };
}

const rightGuard = { bank: 12, slot: 14, dir: 1, hand: null };

// A stop may enter the separate landing strip at different poses. The first
// tick samples release, then allow 160 ms and one tick to confirm the guard.
function settlePalm(tick, fps) {
  let guarded = false;
  const landing = [];
  for (let i = 0; i < Math.ceil(fps * 0.16) + 2; i++) {
    const frame = tick();
    if (frame.bank === 13) {
      assert.ok(!guarded, 'landing reappeared after guard');
      assert.equal(frame.dir, 1);
      assert.equal(frame.hand, null);
      landing.push(frame.slot);
    } else if (frame.bank === 12 && frame.slot === 13) {
      // The last foot placement bridges all four landings to guard.
      assert.ok(!guarded && landing.length);
      assert.equal(frame.dir, 1);
      assert.equal(frame.hand, null);
    } else {
      assert.deepEqual(frame, rightGuard);
      guarded = true;
    }
  }
  assert.ok(guarded, 'retreat did not settle at ' + fps + ' Hz');
  return landing;
}

test('the palm strip leaves all eight everyday starts, strides and stops unchanged', () => {
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    const old = motionTrack({ reed: full });
    const current = motionTrack();
    for (let j = 0; j < 56; j++) {
      const distance = j < 44 ? 3 : 0;
      const step = { battle: false, dx: distance * Math.sin(angle), dy: distance * Math.cos(angle) };
      const frame = current.tick(step);
      assert.deepEqual(frame, old.tick(step));
      assert.ok(frame.bank < REED.rows);
    }
    assert.equal(current.contacts(), old.contacts());
  }
});

test('right retreat covers 78 atlas pixels per loop at full speed, with a single landing at 42', () => {
  for (const fps of [30, 60, 120, 144]) {
    const { tick, hero, contacts } = motionTrack({ fps });
    assert.equal(tick({ battle: false, dx: 2 }).bank, 2);
    assert.deepEqual(tick(), rightGuard);
    const scale = sprite(hero, { row: 2, dir: 1, col: 7 }, palmSheet, 'male').s;
    const startX = hero.x;
    const seen = new Set();
    for (let i = 0; i < 2 * fps; i++) {
      const frame = tick({ dx: -184 / fps });
      const distance = (startX - hero.x) / scale;
      const slot = Math.floor((distance % 78) / 6);
      assert.deepEqual(frame, { bank: 12, slot, dir: 1, hand: null }, 'phase at ' + fps + ' Hz, tick ' + i);
      const expected = Math.floor((distance - 42) / 78) + 1;
      assert.equal(contacts(), expected, 'wrong contact phase at ' + fps + ' Hz');
      assert.deepEqual(tick({ player: { vx: -184, vy: 0 } }), frame);
      assert.equal(contacts(), expected, 'repeated tick triggered an extra footfall');
      seen.add(frame.slot);
    }
    assert.equal(seen.size, 13);
    assert.ok(Math.abs(startX - hero.x - 368) < 1e-8);
    assert.equal(contacts(), 6);
    settlePalm(tick, fps);
    assert.equal(contacts(), 6, 'stationary recovery triggered another footfall');
    assert.deepEqual(tick({ battle: false }), { bank: 1, slot: 0, dir: 1, hand: null });
  }
});

test('locked combat keeps its speed at 16 ms and 144 Hz, including frames between simulation ticks', () => {
  for (const fps of [62.5, 144]) {
    const { tick, hero, contacts } = motionTrack({ fps });
    const session = createCombatSession({ playerPos: { ...hero }, enemyPos: { x: 960, y: hero.y } });
    const start = hero.x;
    let previous = tick();
    let repeated = 0;
    for (let i = 0; i < 2 * fps; i++) {
      stepCombat(session, 1 / fps, { moveX: -1, moveY: 0, locked: true });
      const { player, enemy } = session;
      const dx = player.x - hero.x;
      const frame = tick({ dx, player, ax: enemy.x - player.x, ay: enemy.y - player.y });
      if (!dx) {
        repeated++;
        assert.deepEqual(frame, previous);
      } else {
        assert.equal(frame.bank, 12);
        assert.ok(frame.slot < 13);
      }
      previous = frame;
    }
    if (fps > 120) assert.ok(repeated > 0);
    assert.ok(Math.abs(start - hero.x - 368) < 1e-8);
    assert.equal(contacts(), 6);
  }
});

test('all right retreat phases settle on the dedicated strip without another world step', () => {
  for (let stop = 0; stop < 13; stop++) {
    const { tick, hero, contacts } = motionTrack();
    assert.deepEqual(tick(), rightGuard);
    const scale = sprite(hero, { row: 2, dir: 1, col: 7 }, palmSheet, 'male').s;
    for (let j = 0; j <= stop; j++) {
      const frame = tick({ dx: -(j ? 6 : 3) * scale });
      assert.deepEqual(frame, { bank: 12, slot: j, dir: 1, hand: null });
    }
    const footfalls = contacts();
    const position = { ...hero };
    const landing = settlePalm(tick, 60);
    if (stop >= 3 && stop <= 9) assert.ok(landing.length > 0, 'skipped recovery from slot ' + stop);
    assert.deepEqual(hero, position);
    assert.equal(contacts(), footfalls);
  }
});

test('repressing during landing resumes near the live phase and short taps stay on the palm sheets', () => {
  for (const pause of [1, 2, 3]) {
    const { tick } = motionTrack();
    tick();
    let moving = tick({ dx: -184 / 60 });
    for (let i = 0; i < 20 && moving.slot < 7; i++) moving = tick({ dx: -184 / 60 });
    assert.deepEqual(moving, { bank: 12, slot: 7, dir: 1, hand: null });
    for (let i = 0; i < pause; i++) assert.equal(tick().bank, 13);
    const continued = tick({ dx: -184 / 60 });
    assert.equal(continued.bank, 12);
    assert.ok(Math.abs(continued.slot - moving.slot) <= 3, 'restarted from an unrelated phase');
    settlePalm(tick, 60);
    assert.deepEqual(tick({ dx: -1 }), { bank: 12, slot: 0, dir: 1, hand: null });
    settlePalm(tick, 60);
    assert.equal(tick({ dx: 3 }).bank, 10);
    assert.deepEqual(tick(), rightGuard);
    assert.ok(tick({ dy: 3 }).bank < 10);
    assert.deepEqual(tick(), rightGuard);
  }
});

test('a right cast or backward dodge interrupts the retreat and lands in open-palm guard', () => {
  for (const fps of [30, 60, 120, 144]) {
    const { tick, hero } = motionTrack({ fps });
    tick({ dx: -8 });
    const sequence = [];
    for (let i = 0; i <= fps * 0.5; i++) {
      const castAge = i / fps;
      const frame = tick({ player: { castAngle: 0, castAge, windup: Math.max(0, 0.2 - castAge) } });
      const key = frame.bank + '/' + frame.slot;
      if (key !== sequence.at(-1)) sequence.push(key);
      assert.equal(frame.dir, 1);
      if (castAge < 0.37) {
        assert.ok(frame.hand?.x > hero.x && frame.hand.y < hero.y);
      } else assert.deepEqual(frame, rightGuard);
      if (i === Math.ceil(fps * 0.2)) assert.equal(key, '7/14');
    }
    assert.deepEqual(sequence, ['12/14', '10/11', '7/14', '10/12', '10/13', '10/14', '12/14']);
    tick({ dx: -5 });
    for (let i = 0; i < fps * 0.17; i++) {
      const dash = tick({ dx: -600 / fps, player: { dashActive: true, vx: -600, vy: 0 } });
      assert.equal(dash.dir, -1);
      assert.ok(dash.bank < 10);
      assert.equal(dash.hand, null);
    }
    for (let i = 0; i < fps * 0.15; i++) assert.deepEqual(tick(), rightGuard);
    assert.equal(tick({ dx: -3 }).bank, 12);
  }
});

test('a diagonal dodge landing cannot carry the old brake into a right-facing run', () => {
  for (const fps of [30, 60, 120, 144]) {
    const { tick } = motionTrack({ fps });
    assert.equal(tick({ dx: -3 }).bank, 12);
    const dodge = tick({ dx: -600 / fps, player: { dashActive: true, vx: -600, vy: 0 } });
    assert.equal(dodge.dir, -1);
    const diagonal = tick({ ax: 300, ay: 200 });
    assert.equal(diagonal.bank % 5, 1);
    for (let i = 0; i < fps * 0.12; i++) {
      const run = tick({ ax: 300, ay: 0, dx: 184 / fps });
      assert.equal(run.dir, 1);
      assert.equal(run.bank, 10, 'old braking pose after diagonal landing at ' + fps + ' Hz');
      assert.ok(run.slot < 10);
    }
    assert.deepEqual(tick(), rightGuard);
  }
});

test('west uses the previous shuffle, with no palm strip on female or diagonal views', () => {
  for (const [options, reference] of [
    [{ sign: -1 }, { sign: -1, reed: full }],
    [{ gender: 'female' }, { gender: 'female', reed: base }],
    [{}, { reed: full }],
  ]) {
    const current = motionTrack(options);
    const old = motionTrack(reference);
    const diagonal = !options.sign && !options.gender;
    for (let i = 0; i < 60; i++) {
      const speed = i > 0 && i < 50 ? 3 : 0;
      const step = { dx: -(options.sign ?? 1) * speed, dy: diagonal ? -speed : 0, ay: diagonal ? 300 : 0 };
      const frame = current.tick(step);
      assert.deepEqual(frame, old.tick(step));
      if (options.sign === -1) {
        assert.equal(frame.dir, -1);
        assert.equal(frame.bank, 11);
      } else assert.ok(frame.bank < 10);
    }
  }
});
