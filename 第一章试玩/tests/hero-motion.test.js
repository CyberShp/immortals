import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createReedMotion, resolveHeroDrawItem } from '../src/engine/actors.js';
import { collectSceneAssetPaths } from '../src/engine/assets.js';
import { REED } from '../src/hero-atlas.js';

const robes = ['bamboo', 'dark_robe', 'snowrobe', 'cloud_robe'];
const sexes = ['male', 'female'];
const sheet = {};
// Clockwise from down, expressed as [world dx, world dy, atlas row, horizontal flip].
const axes = [
  [0, 1, 0, 1],
  [1, 1, 1, 1],
  [1, 0, 2, 1],
  [1, -1, 3, 1],
  [0, -1, 4, 1],
  [-1, -1, 3, -1],
  [-1, 0, 2, -1],
  [-1, 1, 1, -1],
];
const origin = { x: 440, y: 410, facing: 1 };
const walk = (col) => (col >= 1 && col <= 4) || (col >= 12 && col <= 17);
const run = (col) => col >= 18 && col <= 23;

function advance(point, dx, dy, amount) {
  const scale = amount / Math.hypot(dx, dy);
  return { ...point, x: point.x + dx * scale, y: point.y + dy * scale };
}

function heading(pose, row, dir, note) {
  assert.equal(pose.row, row, note + ' heading');
  assert.equal(pose.dir, dir, note + ' flip');
}

function draw(hero, pose, robe, gender, player = null) {
  const frame = resolveHeroDrawItem({
    wardrobeResult: { reed: sheet, gender },
    hero,
    combatPlayer: player,
    robe,
    sceneId: 'courtyard',
    clock: 1.5,
    dt: 1 / 60,
    reducedMotion: false,
    gaitState: pose,
  });
  const { x, y, s, dir, footY, liftPx, u, v, w, h, castHand } = frame;
  assert.equal(frame.img, sheet);
  assert.equal(frame.alpha, 1, 'a dash must keep one opaque actor');
  assert.equal(dir, pose.dir);
  assert.equal(w, 192);
  assert.equal(h, 192);
  assert.equal(u, (pose.col % REED.cols) * 192);
  assert.equal(v, (pose.row + 5 * Math.floor(pose.col / REED.cols)) * 192);
  assert.ok(s > 0 && Number.isFinite(s));
  assert.ok(Number.isInteger(x) && Number.isInteger(y), 'sprite pixel alignment');
  assert.ok(Math.abs(x + REED.anchor[0] * s * dir - hero.x) <= 0.5);
  assert.ok(Math.abs(y + REED.anchor[1] * s + liftPx - hero.y) <= 2);
  assert.ok(Math.abs(footY - hero.y) <= 2);
  assert.equal(Boolean(castHand), [5, 6, 28, 29].includes(pose.col),
    'unexpected hand anchor at column ' + pose.col);
  if (castHand) {
    // Front and rear views are never flipped. Their palm may lie on either side.
    if (pose.row > 0 && pose.row < 4) {
      assert.ok((castHand.x - hero.x) * dir > 0, 'casting hand must mirror with the facing');
    }
    assert.ok(Math.abs(castHand.x - hero.x) < w * s / 2);
    assert.ok(castHand.y > y && castHand.y < y + REED.anchor[1] * s);
  }
  return frame;
}

test('one sheet per hero covers the full journey, including the other gender after rebirth', () => {
  const manifest = JSON.parse(
    fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
  );
  const { reed } = manifest.actors.hero;
  for (const scene of ['courtyard', 'south-street', 'river-pier', 'ferry-deck']) {
    for (const sex of sexes) {
      const paths = collectSceneAssetPaths(manifest, scene, sex);
      assert.ok(paths.includes(reed.male) && paths.includes(reed.female));
      assert.ok(!paths.some((p) => /-(stride|cast)\.webp$/.test(p)));
    }
  }
});

test('all 150 cells preserve scale, mirrored hand and ground anchors in four robes', () => {
  assert.deepEqual(REED.cell, [192, 192]);
  assert.deepEqual([REED.cols, REED.rows], [15, 10]);
  for (const gender of sexes) {
    for (const robe of robes) {
      const used = new Set();
      for (const [, , row, dir] of axes) {
        const idle = draw(origin, { row, dir, col: 0 }, robe, gender);
        for (let col = 0; col < 30; col++) {
          const item = draw(origin, { row, dir, col }, robe, gender);
          assert.equal(item.s, idle.s);
          assert.equal(item.liftPx, idle.liftPx);
          used.add(item.v * REED.cols + item.u);
        }
      }
      assert.equal(used.size, 150, gender + ' ' + robe + ' UV aliasing');
    }
  }
});

test('eight-way travel starts, strides without a standing frame, plants and casts', () => {
  for (const [dx, dy, row, dir] of axes) {
    for (const fps of [30, 60, 120]) {
      const motor = createReedMotion();
      const dt = 1 / fps;
      const note = [dx, dy, fps].join('/');
      let contacts = 0;
      const step = () => contacts++;
      motor.reset(origin.x, origin.y);
      const cycle = new Set();
      let hero = origin;
      // Four complete 48px steps in one second, including diagonal displacement.
      for (let i = 1; i <= fps; i++) {
        const distance = (192.01 * i) / fps;
        hero = advance(origin, dx, dy, distance);
        const pose = motor.update(hero, null, null, step, dt);
        assert.equal(contacts, Math.floor(distance / 48), note + ' footstep out of phase');
        if (i === 1) assert.ok([12, 15].includes(pose.col), note + ' missing push-off');
        if (i > fps * 0.12) heading(pose, row, dir, note);
        assert.ok(walk(pose.col), note + ' unexpected walk column ' + pose.col);
        cycle.add(pose.col);
        draw(hero, pose, 'bamboo', 'male');
      }
      assert.equal(contacts, 4, note + ' distance-driven steps');
      for (const col of [1, 2, 3, 4]) assert.ok(cycle.has(col), note + ' missing stride ' + col);
      const stopped = () => motor.update(hero, null, null, step, dt);
      const plant = stopped();
      heading(plant, row, dir, note);
      assert.ok([12, 17].includes(plant.col), note + ' missing plant');
      for (let i = 1; i <= Math.ceil(fps * 0.3); i++) {
        const pose = stopped();
        heading(pose, row, dir, note);
        if (i * dt < 0.085) assert.equal(pose.col, plant.col, note + ' plant ended too soon');
        if (i * dt >= 0.14 + dt) assert.equal(pose.col, 0, note + ' did not settle');
      }
      assert.equal(contacts, 4, note + ' stationary footstep');
      const aim = advance(hero, dx, dy, 300);
      for (const [windup, castAge, col] of [[0.1, 0.05, 5], [0, 0.15, 6], [0, 0.37, 0]]) {
        const player = { castAge, windup, castAngle: Math.atan2(dy, dx) };
        const pose = motor.update(hero, player, aim, step, dt);
        heading(pose, row, dir, note);
        assert.equal(pose.col, col);
        for (const robe of robes) draw(hero, pose, robe, 'female', player);
      }
    }
  }
});

test('turns through the diagonal on the move and never plants the idle frame mid-turn', () => {
  const motor = createReedMotion();
  motor.reset(origin.x, origin.y);
  let hero = origin;
  for (let i = 0; i < 30; i++) {
    hero = advance(hero, 1, 0, 3);
    motor.update(hero, null, null, null);
  }
  const rows = [];
  for (let i = 0; i < 18; i++) {
    hero = advance(hero, 0, -1, 3);
    const pose = motor.update(hero, null, null, null);
    assert.ok(walk(pose.col), 'idle or combat frame during a turn');
    rows.push(pose.row);
  }
  assert.ok(rows.slice(0, 8).includes(3), 'east to north must pass through northeast');
  assert.ok(rows.slice(8).every((row) => row === 4), 'never finished turning north');
});

test('battle footwork follows the opponent while approaching, strafing and backing away', () => {
  const retreat = [11, 25, 26, 9];
  const slide = [24, 25, 26, 27];
  for (const [dx, dy, row, dir] of axes) {
    const sideLead = new Set();
    const cases = [
      ['forward', dx, dy],
      ['retreat', -dx, -dy],
      ['left', dy, -dx],
      ['right', -dy, dx],
    ];
    for (const [mode, mx, my] of cases) {
      const motor = createReedMotion();
      motor.reset(origin.x, origin.y);
      let hero = origin;
      let contacts = 0;
      const step = () => contacts++;
      const tick = () => motor.update(hero, {}, advance(hero, dx, dy, 300), step, 1 / 60, true);
      for (let i = 0; i < 12; i++) tick();
      const guard = tick();
      heading(guard, row, dir, mode);
      assert.equal(guard.col, 7);
      const cycle = new Set();
      const changes = [];
      for (let i = 1; i <= 80; i++) {
        const distance = (248.01 * i) / 80;
        hero = advance(origin, mx, my, distance);
        const pose = tick();
        heading(pose, row, dir, mode);
        if (mode === 'forward') assert.equal(contacts, Math.floor(distance / 62));
        if (i === 1 && (mode === 'left' || mode === 'right')) sideLead.add(pose.col);
        draw(hero, pose, 'snowrobe', 'female');
        cycle.add(pose.col);
        if (pose.col !== changes.at(-1)) changes.push(pose.col);
        const expected = mode === 'forward' ? run(pose.col)
          : (mode === 'retreat' ? retreat : slide).includes(pose.col);
        assert.ok(expected, mode + ' wrong footwork: ' + pose.col);
      }
      if (mode === 'forward') {
        assert.equal(contacts, 4, 'one contact per 62px of battle running');
        assert.equal(cycle.size, 6);
      } else if (mode === 'retreat') {
        assert.deepEqual(changes.slice(0, 8), [...retreat, ...retreat], 'compact retreat cycle');
      } else {
        const first = slide.indexOf(changes[0]);
        assert.deepEqual(changes.slice(0, 8), [...slide, ...slide, ...slide].slice(first, first + 8),
          mode + ' incomplete sidestep');
      }
      assert.equal(tick().col, 9, 'missing battle plant');
      for (let i = 0; i < 16; i++) tick();
      assert.equal(tick().col, 7, 'did not return to guard');
    }
    assert.equal(sideLead.size, 2, 'opposite sidesteps must lead with different feet');
  }
});

test('battle casts use their own windup and release before settling back into guard', () => {
  for (const [dx, dy, row, dir] of axes) {
    for (const fps of [30, 60, 120]) {
      const motor = createReedMotion();
      motor.reset(origin.x, origin.y);
      const target = advance(origin, dx, dy, 300);
      const dt = 1 / fps;
      const tick = (player) => motor.update(origin, player, target, null, dt, true);
      const stages = [];
      const windupFrames = fps / 5;
      for (let i = -1; i <= fps * 0.6; i++) {
        const player = i < 0 ? {} : {
          castAge: i * dt,
          windup: Math.max(0, windupFrames - i) * dt,
          castAngle: Math.atan2(dy, dx),
        };
        const pose = tick(player);
        heading(pose, row, dir, 'battle cast');
        if (i >= 0 && i < windupFrames) assert.equal(pose.col, 28, 'missing battle windup');
        if (i === windupFrames) assert.equal(pose.col, 29, 'missing battle release');
        if (pose.col !== stages.at(-1)) stages.push(pose.col);
        for (const gender of sexes) draw(origin, pose, 'bamboo', gender, player);
      }
      assert.deepEqual(stages, [7, 28, 29, 9, 7], 'battle cast did not recover to guard');
    }
  }
});

test('dash turns the opaque actor toward travel and plants before recovering enemy focus', () => {
  for (const [index, [dx, dy, row, dir]] of axes.entries()) {
    const motor = createReedMotion();
    motor.reset(origin.x, origin.y);
    const target = advance(origin, -dx, -dy, 300);
    let hero = origin;
    const speed = 9 * 60 / Math.hypot(dx, dy);
    // The render snapshot carries velocity, not the combat engine's internal dashDir.
    const player = { dashActive: true, vx: dx * speed, vy: dy * speed,
      castAge: 0.21, castAngle: Math.atan2(-dy, -dx) };
    for (let i = 0; i < 12; i++) motor.update(hero, {}, target, null, 1 / 60, true);
    for (let i = 0; i < 8; i++) {
      hero = advance(hero, dx, dy, 9);
      player.castAge += 1 / 60; // A legal dash can interrupt the previous cast's recovery.
      const pose = motor.update(hero, player, target, null, 1 / 60, true);
      heading(pose, row, dir, 'dash');
      assert.ok(run(pose.col), 'missing dash frame');
      for (const robe of robes) draw(hero, pose, robe, 'male', player);
    }
    const settle = () => motor.update(hero, {}, target, null, 1 / 60, true);
    assert.equal(settle().col, 9);
    for (let i = 0; i < 20; i++) settle();
    const guard = settle();
    const [, , backRow, backDir] = axes[(index + 4) % 8];
    heading(guard, backRow, backDir, 'recover');
    assert.equal(guard.col, 7);
  }
});

test('a repeated 120 Hz combat tick never interrupts a stride on a faster screen', () => {
  for (const fps of [60, 120, 144, 165, 240]) {
    const motor = createReedMotion();
    motor.reset(origin.x, origin.y);
    const enemy = advance(origin, 1, 0, 700);
    const player = { ...origin, vx: 184, vy: 0 };
    const cycle = new Set();
    let steps = 0;
    const tick = () => motor.update(player, player, enemy, () => steps++, 1 / fps, true);
    for (let i = 1; i <= fps * 2; i++) {
      const offset = Math.floor((i * 120) / fps) * player.vx / 120;
      player.x = origin.x + offset;
      const pose = tick();
      if (offset > 0) {
        assert.ok(run(pose.col), fps + ' Hz falsely stopped in column ' + pose.col);
        cycle.add(pose.col);
      }
    }
    assert.equal(cycle.size, 6);
    assert.equal(steps, Math.floor((184 * 2) / 62));
    player.vx = 0;
    assert.equal(tick().col, 9);
  }
});
