import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choices } from '../opening/choices.js';
import { families } from '../opening/stories.js';

test('十二户的两次决定都有两条短预览，不提前重播结果', () => {
  assert.equal(choices.length, families.length);
  const results = new Set(families.flatMap(({ ui }) => [...ui.sa, ...ui.ba]));
  for (const [i, { name, skill, bond }] of families.entries()) {
    for (const [step, labels] of [
      ['a', skill],
      ['b', bond],
    ]) {
      const lines = choices[i][step];
      assert.equal(lines.length, labels.length, name);
      assert.notEqual(lines[0], lines[1], name);
      for (const line of lines) {
        assert.equal(typeof line, 'string', name);
        assert.ok(line.trim() && [...('天意 · ' + line)].length <= 25, line);
        assert.doesNotMatch(line, /[{}\r\n]/);
        assert.ok(!results.has(line), line);
      }
    }
  }
});

test('确认前分清钱物归属、交接人和约期', () => {
  const tea = choices[1].b;
  assert.match(tea[0], /用光船钱/);
  assert.match(tea[1], /佣钱.*初四午前.*货款.*余包/);
  const mirror = choices[2].b;
  assert.match(mirror[0], /初八.*姐姐还/);
  assert.match(mirror[1], /初八.*你来还/);
  assert.match(choices[3].b[0], /初七.*一季.*替夜/);
  assert.match(choices[3].b[1], /打听.*画价/);
  assert.match(choices[5].b[1], /头批补碗.*你送/);
  assert.match(choices[7].b[0], /一张床.*退定钱/);
  assert.match(families[8].ui.knot, /头拨渔船走前得还灯/);
  assert.match(choices[9].b[0], /分账.*带回余货/);
});

test('雾夜能看出两头的难处，断桨要等提灯后才出现', () => {
  const [bell, lamp] = choices[6].b;
  assert.match(bell, /绕远.*误.*市/);
  assert.match(lamp, /只够照到头船/);
  assert.doesNotMatch(bell + lamp, /断桨/);
  assert.match(families[6].ui.ba[1], /断桨/);
});
