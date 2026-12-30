import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countItem,
  createGameStore,
  createMemoryStorage,
  getVisibleHotspots,
} from '../src/core/index.js';
import { fieldAction, homeSite, newGust, PACKETS, SIDE_STEPS } from '../src/core/gust.js';
import { createNavigator } from '../src/engine/navigation.js';
import { SCENES } from '../src/engine/scenes.js';

function start(pastEvent = 'sword') {
  const storage = createMemoryStorage();
  const open = () => createGameStore({ storage, seedProvider: () => 36 }); // water root
  let store = open();
  const state = () => store.getState();
  function doAction(type, args = {}) {
    const result = store.dispatch({ type, ...args });
    assert.ok(result.ok, result.error);
    return state();
  }
  function reload() {
    store = open();
    return doAction('CONTINUE_GAME');
  }
  function reject(place, method, part) {
    const before = state();
    const result = store.dispatch({ type: 'FIELD_ACTION', place, method, part });
    assert.equal(result.ok, false, [place, method, part].join(' '));
    for (const key of ['story', 'inventory', 'hero', 'journal']) {
      assert.deepEqual(state()[key], before[key], key);
    }
  }
  doAction('OPEN_CREATION');
  doAction('UPDATE_DRAFT', { name: '林青', gender: 'female', pastEvent });
  doAction('CONFIRM_CHARACTER');
  return {
    state,
    reload,
    reject,
    move: (x, y) => doAction('SET_HERO_POSE', { x, y }),
    field: (place, method, part) => doAction('FIELD_ACTION', { place, method, part }),
    items: (def) => countItem(state().inventory, def, 'bag'),
    records: (id) => state().journal.records.filter((r) => r.id === id),
    portal: (portalId) => doAction('ENTER_PORTAL', { portalId }),
    choose: (hotspotId, choiceId) => doAction('CHOOSE_OPTION', { hotspotId, choiceId }),
    stow: (def) =>
      doAction('TRANSFER_ITEM', {
        uid: state().inventory.items.find((item) => item.def === def).uid,
        targetPlace: 'case',
      }),
    spar() {
      const { story } = doAction('CONFIRM_ART', { artId: 'water' });
      return doAction('LEARN_BOOK', { uid: story.lesson.bookUid, autoSpar: true }).combat;
    },
    cast: () => doAction('PLAYER_CAST', { aimX: 40, aimY: 40 }).combat,
    step: () => doAction('STEP_COMBAT', { dt: 1 / 60, input: { moveX: 0, moveY: 0 } }).combat,
  };
}

function street({ past = 'sword', recall = false, stowToken = false } = {}) {
  const game = start(past);
  if (recall) {
    game.move(...homeSite(past).stand);
    game.field('home', 'recall');
    game.reload();
  }
  game.spar();
  game.cast();
  // A lost spar must still let the player say goodbye and reach the street.
  for (let i = 0; i < 5400 && game.state().combat?.active; i++) game.step();
  assert.equal(game.state().story.lesson.firstResult, 'lose');
  game.choose('master', 'farewell');
  if (!recall) {
    game.move(...homeSite(past).stand);
    game.reject('home', 'recall');
  }
  if (stowToken) game.stow('token');
  game.portal('to-south-street');
  return game;
}

test('past events survive creation but only touching the courtyard object changes the lesson', () => {
  for (const past of ['bowl', 'sword']) {
    for (const recall of [false, true]) {
      const game = start(past);
      const { story, hero } = game.reload();
      assert.equal(hero.name, '林青');
      assert.equal(hero.gender, 'female');
      assert.equal(story.pastEvent, past);
      assert.equal(story.pastUsed, false);
      assert.deepEqual(story.gust, newGust());
      assert.equal(game.records('home-memory').length, 1);
      game.reject('home', 'recall'); // still at the entrance
      game.move(...homeSite(past).stand);
      game.reject('noodle', 'cast', 0);
      if (recall) {
        game.field('home', 'recall');
        assert.equal(game.reload().story.pastUsed, true);
        game.reject('home', 'recall');
      }
      assert.equal(game.records('field-home').length, Number(recall));
      const battle = game.spar();
      game.reject('home', 'recall');
      assert.equal(battle.player.talismanShield, Number(recall && past === 'bowl'));
      assert.equal(game.cast().player.windup, recall && past === 'sword' ? 0.06 : battle.art.windup);
      for (let i = 0; i < 300 && game.state().combat.player.cooldown > 0; i++) game.step();
      assert.equal(game.cast().player.windup, battle.art.windup);
    }
  }
});

test('only a resealed letter and showing the token together reserve a cabin', () => {
  for (const recall of [false, true]) {
    const game = street({ past: 'letter', recall });
    assert.equal(game.state().story.street.flags.hasCabinPromise, false);
    game.move(640, 396);
    game.field('gate', 'token');
    const { story } = game.reload();
    assert.equal(story.street.flags.hasCabinPromise, recall);
    assert.equal(Boolean(story.gust.letterPass), recall);
    game.portal('to-river-pier');
    game.choose('boarding-plank', 'board-cabin');
    assert.equal(game.reload().story.pier.boardingProof, recall ? 'promise' : 'token');
  }
});

test('fire targets persist independently and only the last one restores health and qi', () => {
  const game = street();
  game.reject('noodle', 'cast', 0);
  game.move(471, 386);
  game.reject('noodle', 'cast', -1);
  game.field('noodle', 'cast', 2);
  assert.equal(game.reload().story.gust.fire, 4);
  game.reject('noodle', 'cast', 2);
  game.field('noodle', 'cast', 0);
  const before = game.reload();
  assert.equal(before.story.gust.fire, 5);
  assert.equal(before.story.gust.noodle, 'open');
  assert.equal(game.records('field-noodle').length, 0);

  // A spar restores the player. Exercise the same final action with a wounded hero too.
  for (const lost of [5, 30]) {
    const hero = { ...before.hero, qi: 1, hp: before.loadout.maxHp - lost };
    const { patch } = fieldAction({ ...before, hero }, { place: 'noodle', method: 'cast', part: 1 });
    assert.equal(patch.hero.qi, before.loadout.maxQi);
    assert.equal(patch.hero.hp, Math.min(hero.hp + 20, before.loadout.maxHp));
    assert.equal(before.story.gust.fire, 5);
  }
  game.field('noodle', 'cast', 1);
  const { gust } = game.reload().story;
  assert.equal(gust.fire, 7);
  assert.equal(gust.noodle, 'saved');
  assert.equal(gust.noodleMethod, 'cast');
  game.reject('noodle', 'cast', 1);
  game.reject('noodle', 'cart');
  assert.equal(game.records('field-noodle').length, 1);
});

test('switching from a missed cast to the cart replaces the scorch entry without charging a stone', () => {
  const game = street();
  game.move(471, 386);
  const stones = game.items('stone');
  game.field('noodle', 'cast', 1);
  game.field('noodle', 'miss');
  assert.equal(game.reload().story.gust.noodle, 'burnt');
  game.move(603, 413);
  game.reject('noodle', 'cart');
  game.move(480, 358);
  game.field('noodle', 'cart');
  assert.equal(game.reload().story.gust.noodleMethod, 'cart');
  game.reject('noodle', 'pay');
  assert.equal(game.items('stone'), stones);
  assert.deepEqual(
    game.records('field-noodle').map((r) => r.tag),
    ['推车泼水'],
  );
});

test('spilled packets require three different nearby pickups and give exactly one elixir', () => {
  const game = street();
  const initial = game.items('elixir');
  game.move(1034, 392);
  game.field('herb', 'miss');
  game.reject('herb', 'cast');
  game.move(...PACKETS[1]);
  game.reject('herb', 'gather', 0);
  game.reject('herb', 'gather', 3);
  game.reject('herb', 'gather', 'length');
  game.field('herb', 'gather', 1);
  assert.equal(game.reload().story.gust.bags, 2);
  game.reject('herb', 'gather', 1);
  game.move(...PACKETS[2]);
  game.field('herb', 'gather', 2);
  assert.equal(game.reload().story.gust.bags, 6);
  assert.equal(game.items('elixir'), initial);
  game.move(...PACKETS[0]);
  game.field('herb', 'gather', 0);
  const { gust } = game.reload().story;
  assert.equal(gust.bags, 7);
  assert.equal(gust.herb, 'saved');
  assert.equal(gust.herbMethod, 'gather');
  game.reject('herb', 'gather', 0);
  game.reject('herb', 'token');
  assert.equal(game.items('elixir'), initial + 1);
  assert.deepEqual(
    game.records('field-herb').map((r) => r.tag),
    ['拾药'],
  );
});

test('leaving both stalls unattended allows repairs on return and paid boarding without a token', () => {
  const game = street({ stowToken: true });
  game.move(1034, 392);
  game.reject('herb', 'token');
  game.move(640, 396);
  game.reject('gate', 'token');
  game.reject('gate', 'alley');
  game.move(SIDE_STEPS.x, SIDE_STEPS.y);
  game.field('gate', 'alley');
  assert.equal(game.state().story.gust.noodle, 'open');
  assert.equal(game.state().story.gust.herb, 'open');
  game.portal('to-river-pier');
  const { gust } = game.reload().story;
  assert.equal(gust.noodle, 'burnt');
  assert.equal(gust.herb, 'spilled');
  assert.equal(gust.gate, 'alley');
  game.portal('to-south-street');
  const stones = game.items('stone');
  game.move(471, 386);
  game.field('noodle', 'pay');
  assert.equal(game.reload().story.gust.noodle, 'paid');
  game.reject('noodle', 'pay');
  assert.equal(game.items('stone'), stones - 1);
  game.portal('to-river-pier');
  game.choose('boarding-plank', 'board-paid');
  assert.equal(game.state().story.pier.boarded, true);
  assert.equal(game.state().story.gust.noodle, 'paid');
});

test('three bells must be hit in order, survive reloads and buy time in the deck ambush', () => {
  function firstWarning(ringAll) {
    const game = street();
    game.move(640, 396);
    game.reject('gate', 'skill', 1);
    game.field('gate', 'skill', 0);
    assert.equal(game.reload().story.gust.bells, 1);
    game.reject('gate', 'skill', 0);
    game.reject('gate', 'skill', 2);
    game.field('gate', 'skill', 1);
    assert.equal(game.reload().story.gust.gate, 'open');
    if (ringAll) game.field('gate', 'skill', 2);
    else {
      game.move(SIDE_STEPS.x, SIDE_STEPS.y);
      game.field('gate', 'alley');
    }
    assert.equal(game.reload().story.gust.gate, ringAll ? 'skill' : 'alley');
    game.reject('gate', 'skill', 2);
    game.portal('to-river-pier');
    game.choose('boarding-plank', 'board-cabin');
    game.choose('deck-captain', 'depart-sail');
    assert.equal(game.state().combat.enemyId, 'ferry-remnant');
    for (let frame = 1; frame <= 360; frame++) {
      if (game.step().telegraphs.length) return frame;
    }
    assert.fail('No warning before the deck attack');
  }
  assert.ok(firstWarning(true) - firstWarning(false) >= 2 * 60);
});

test('street navigation reaches the herb rack from the noodle stand around the pier scout', () => {
  const game = street();
  const scene = SCENES['south-street'];
  const nav = createNavigator(scene);
  const visible = getVisibleHotspots(game.state(), scene.id);
  const obstacles = scene.hotspots
    .filter((h) => h.obstacleRadius > 0 && visible[h.id]?.visible !== false)
    .map((h) => ({ x: h.x, y: h.y, r: h.obstacleRadius }));
  function walk(x, y) {
    const { hero, loadout } = game.state();
    const path = nav.findPath(hero.x, hero.y, x, y, obstacles);
    assert.ok(path.length, 'no street path to ' + [x, y]);
    for (let i = 0; i < 600 && path.length; i++) {
      const pos = game.state().hero;
      const step = nav.stepPath(pos.x, pos.y, path, loadout.speed, 1 / 60, obstacles);
      assert.ok(nav.isWalkable(step.x, step.y, obstacles));
      game.move(step.x, step.y);
    }
    const end = game.state().hero;
    assert.ok(Math.hypot(end.x - x, end.y - y) < 1, 'stopped early at ' + [end.x, end.y]);
  }
  // The two stand positions from field-art.js require a diagonal detour past the scout.
  walk(471, 386);
  for (let i = 0; i < 3; i++) game.field('noodle', 'cast', i);
  assert.equal(nav.hasLineOfSight(471, 386, 1034, 392, obstacles), false);
  walk(1034, 392);
  const initial = game.items('elixir');
  game.field('herb', 'cast');
  assert.equal(game.reload().story.gust.herbMethod, 'cast');
  game.reject('herb', 'cast');
  assert.equal(game.items('elixir'), initial + 1);
});

test('the desk and the training post cannot activate one another across the court', () => {
  for (const past of ['bowl', 'letter', 'sword']) {
    const game = start(past);
    const place = homeSite(past);
    const other = homeSite(past === 'sword' ? 'letter' : 'sword');
    game.move(...other.stand);
    game.reject('home', 'recall');
    const [x, y] = place.target,
      [left, top, right, bottom] = place.hit;
    assert.ok(x >= left && x <= right && y >= top && y <= bottom);
    game.move(...place.stand);
    game.field('home', 'recall');
    assert.equal(game.reload().story.pastUsed, true);
  }
});

test('the eastern steps and the cart handles have a path that avoids the vendors, pillars and trees', () => {
  const street = SCENES['south-street'];
  const nav = createNavigator(street);
  const obstacles = street.hotspots
    .filter((h) => h.obstacleRadius > 0)
    .map((h) => ({ x: h.x, y: h.y, r: h.obstacleRadius }));
  for (const route of [
    [
      [626, 365],
      [910, 393],
      [940, 452],
      [SIDE_STEPS.x, SIDE_STEPS.y],
    ],
    [
      [471, 386],
      [594, 358],
      [480, 358],
    ],
    [
      [626, 365],
      [640, 638],
    ],
  ]) {
    for (let i = 1; i < route.length; i++) {
      const path = nav.findPath(...route[i - 1], ...route[i], obstacles);
      assert.ok(path.length);
      const last = path.at(-1);
      assert.ok(Math.hypot(last.x - route[i][0], last.y - route[i][1]) < 1);
    }
  }
  assert.equal(nav.isWalkable(540, 320, obstacles), false);
  assert.equal(nav.isWalkable(540, 510, obstacles), false);
});
