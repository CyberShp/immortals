import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCanvas, Image } from '@napi-rs/canvas';
const html = fs.readFileSync(
  import.meta.dirname + '/修士立绘-换装实验.html',
  'utf8',
);
const parts = Array.from(
  html.matchAll(/<script>([^]*?)<\/script>/g),
  (m) => m[1],
);
assert.equal(parts.length, 2);
assert(!parts[0].includes('<!--ENGINE-->'));
const active = { element: null };
let file = null;
const map = new Map();
class El {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = {};
    this.events = {};
    this.style = { setProperty: (k, v) => (this.style[k] = v) };
    this.classList = { toggle: (k, v) => (this[k] = v) };
  }
  append(...els) {
    this.children.push(...els);
  }
  appendChild(el) {
    this.append(el);
    return el;
  }
  remove() {}
  addEventListener(key, fn) {
    this.events[key] = fn;
  }
  setAttribute(key, val) {
    this.attributes[key] = String(val);
  }
  click() {
    if (this.tag === 'a') {
      file = { download: this.download, href: this.href };
      return;
    }
    this.events.click?.({ target: this, detail: 0 });
  }
  focus() {
    active.element = this;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 600, height: 800 };
  }
}
const document = new El('document');
document.body = new El('body');
document.createElement = (tag) =>
  tag === 'canvas'
    ? Object.assign(createCanvas(960, 1280), { setAttribute() {}, style: {} })
    : new El(tag);
document.getElementById = (k) => {
  assert(map.has(k), k);
  return map.get(k);
};
function by(k) {
  return document.getElementById(k);
}
for (const m of html.matchAll(/<([a-z]+)[^>]*? id="([^"]+)"[^>]*>/g)) {
  assert(!map.has(m[2]));
  const e = document.createElement(m[1]);
  e.disabled = m[0].includes('disabled');
  e.hidden = m[0].includes('hidden');
  map.set(m[2], e);
}
let drawn = 0,
  xy = null;
const window = {
  scrollY: 10,
  scrollTo(x, y) {
    this.scrollY = y;
  },
};
new Function('window', 'Image', parts[0])(window, Image);
const api = window.Portrait;
const orig = api.draw;
api.draw = function (c, s, parts) {
  drawn++;
  if (!parts) xy = { ...s };
  return orig(c, s, parts);
};
new Function('window', 'document', parts[1])(window, document);
const pressed = (el) => el.attributes['aria-pressed'] === 'true';
api.ready.then(() =>
  setImmediate(async () => {
    assert.equal(drawn, 12);
    assert(!by('album').hidden);
    assert(by('work').hidden);
    const plates = by('gallery').children.filter(
      (el) => el.className === 'plate',
    );
    assert.equal(plates.length, 12);
    for (const [i, b] of plates.entries()) {
      assert.equal(b.style['--desktop-row'], Math.floor(i / 6) + 2);
      assert.equal(b.style['--desktop-col'], (i % 6) + 2);
      assert.equal(b.style['--mobile-row'], (i % 6) * 2 + 3);
      assert.equal(b.style['--mobile-col'], Math.floor(i / 6) + 1);
      b.click();
      assert.deepEqual(xy, api.preset(Math.floor(i / 6), i % 6));
      assert(!by('work').hidden);
      assert(by('album').hidden);
      assert.equal(window.scrollY, 0);
      by('large').click();
      assert(pressed(by('large')));
      document.events.keydown({ key: 'Escape' });
      assert(!pressed(by('large')));
      assert(!by('work').hidden);
      document.events.keydown({ key: 'Escape' });
      assert.equal(active.element, b);
      assert.equal(window.scrollY, 10);
    }
    by('edit').click();
    for (const [key, n] of Object.entries({
      person: 2,
      stage: 6,
      face: 4,
      hair: 6,
      robe: 6,
    })) {
      assert.equal(by(key).children.length, n);
      by(key).children.forEach((b, i) => {
        b.click();
        assert(pressed(b));
        assert.equal(xy[key], i);
        assert.equal(by(key).children.filter(pressed).length, 1);
      });
    }
    const a = by('clear');
    a.checked = true;
    a.events.change({ target: a });
    assert(!xy.bg);
    assert(by('large').transparent);
    assert.equal(
      by('portrait').getContext('2d').getImageData(1, 1, 1, 1).data[3],
      0,
    );
    by('face').children[0].click();
    by('hair').children[1].click();
    by('robe').children[2].click();
    assert.deepEqual(xy, {
      person: 1,
      stage: 5,
      face: 0,
      hair: 1,
      robe: 2,
      bg: false,
    });
    by('person').children[0].click();
    by('person').children[1].click();
    assert.deepEqual(xy, {
      person: 1,
      stage: 5,
      face: 0,
      hair: 1,
      robe: 2,
      bg: false,
    });
    by('portrait').toBlob = null;
    by('save').click();
    assert(file.download.endsWith('透明.png'));
    assert(file.href.startsWith('data:image/png'));
    by('reset').click();
    assert.deepEqual(xy, api.preset(1, 5));
    assert(!by('large').transparent);
    assert(!a.checked);
    by('parts').open = true;
    by('parts').events.toggle();
    assert.equal(by('pieceList').children.length, 6);
    const hair = by('pieceList').children[5].children[0];
    const previous = hair.toDataURL();
    by('hair').children[1].click();
    assert.notEqual(hair.toDataURL(), previous);
    assert.equal(by('pieceList').children.length, 6);
    console.log('passed', {
      drawn,
      plates: plates.length,
      ids: map.size,
      download: file.download,
    });
  }),
);
