// Play the standalone file in Chrome with hardware WebGL. Only the clock is stepped.
// All commands enter through the real browser keyboard and pointer handlers.
const { chromium } = require('playwright-core');
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const folder = path.resolve(process.argv[3]),
  movie = process.argv.includes('movie');
const add = process.argv.includes('extra'),
  clips = folder + '/clips';
const script = require('./tour.json');
const video = {},
  samples = [],
  errors = [];
fs.mkdirSync(clips, { recursive: true });
function output(id, raw) {
  fs.writeFileSync(path.join(folder, id), Buffer.from(raw, 'base64'));
}
function save() {
  fs.writeFileSync(
    folder + '/trace.json',
    JSON.stringify({ samples, video, errors }, null, 2),
  );
}
async function main() {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await b.newPage({ viewport: { width: 1672, height: 941 } });
    page.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.error(m.text());
        errors.push(m.text());
      }
    });
    page.on('request', (req) => {
      if (/^https?:/.test(req.url()))
        errors.push('external resource ' + req.url());
    });
    await page.addInitScript(() => {
      window.onJiuduReady = ({ game: g, render, batch, screen, overlay }) => {
        const c = document.createElement('canvas');
        c.width = 1672;
        c.height = 941;
        const comp = c.getContext('2d', { alpha: false });
        const gl = batch.gpu.getContext(),
          ext = gl.getExtension('WEBGL_debug_renderer_info');
        let n = 0;
        window.tour = {
          g,
          render,
          renderer: [
            batch.revision,
            gl.getParameter(gl.VERSION),
            ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '',
          ],
          advance(count) {
            while (count-- > 0) {
              g.tick(1 / 30);
              n++;
              if (g.place !== 'bridge' && !g.nav().at(g.pos))
                throw Error('离开通路 ' + JSON.stringify(g.pos) + ' @' + n);
            }
          },
          settle() {
            const timeout = n + 1050;
            while ((g.waypoints.length || g.bridge_goal >= 0) && n < timeout)
              this.advance(1);
            if (n >= timeout) throw Error('寻路超时');
          },
          frame(id) {
            const foot =
              g.place === 'bridge'
                ? g.bridge.foot(g.bridge_t)
                : {
                    x: g.pos.x - Math.round(g.cam.x),
                    y: g.pos.y + g.offset_y() - Math.round(g.cam.y),
                  };
            return {
              id,
              frame: n,
              p: [g.pos.x, g.pos.y],
              f: [g.face.x, g.face.y],
              place: g.place,
              task: g.task,
              packed: g.packed_bag,
              ground: g.ground_name(),
              camera: [Math.round(g.cam.x), Math.round(g.cam.y)],
              speaker: g.dialog,
              cue: g.cue,
              cueTime: g.cue_time,
              bridge: g.bridge_t,
              walk: g.walking,
              foot: [foot.x, foot.y],
              phase: g.phase,
              porter: [g.porter_pos.x, g.porter_pos.y],
              drawCalls: batch.gpu.info.render.calls,
            };
          },
          capture(hud, jpg) {
            const was = g.hud_visible,
              dialog = g.dialog;
            if (!hud) g.hud_visible = false;
            if (!hud && !jpg) g.dialog = '';
            render();
            comp.drawImage(screen, 0, 0);
            comp.drawImage(overlay, 0, 0);
            const url = c
              .toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.965)
              .split(',')[1];
            g.hud_visible = was;
            g.dialog = dialog;
            return url;
          },
        };
      };
    });
    await page.goto(pathToFileURL(path.resolve(process.argv[2])).href);
    await page.waitForFunction(() => window.tour != null, null, {
      timeout: 15000,
    });
    console.log('WebGL', await page.evaluate(() => tour.renderer));
    const code = (k) =>
      /^\d$/.test(k) ? 'Digit' + k : /^[A-Z]$/.test(k) ? 'Key' + k : k;
    const press = (k) => page.keyboard.press(code(k)),
      down = (k) => page.keyboard.down(code(k)),
      up = (k) => page.keyboard.up(code(k));
    const step = (n) => page.evaluate((n) => tour.advance(n), n);
    const settle = () => page.evaluate(() => tour.settle());
    const paint = () => page.evaluate(() => tour.render());
    async function click(x, y) {
      await page.mouse.click(x, y);
      await page.mouse.move(810, 914);
    }
    async function photo(id) {
      const [image, clean, sample] = await page.evaluate((id) => {
        const image = tour.capture(true, false),
          clean = tour.capture(false, false);
        tour.render();
        return [image, clean, tour.frame(id)];
      }, id);
      output(id + '-hud.png', image);
      output(id + '.png', clean);
      samples.push(sample);
      save();
      console.log(
        id,
        sample.frame,
        sample.ground,
        sample.p.map(Math.round),
        sample.camera,
        sample.task,
        sample.cue,
      );
    }
    async function advance(n, clip) {
      if (!movie || !clip) return step(n);
      for (let i = 0; i < n; i++) {
        const jpg = await page.evaluate(() => {
          tour.advance(1);
          return tour.capture(false, true);
        });
        const k = video[clip] || 0;
        output(
          'clips/' + clip + '-' + String(k).padStart(4, '0') + '.jpg',
          jpg,
        );
        video[clip] = k + 1;
      }
    }
    if (add) {
      await require('./extra.cjs')({
        page,
        click,
        press,
        down,
        up,
        advance,
        settle,
        paint,
        photo,
      });
    } else {
      for (const [cmd, arg, id, clip] of script) {
        if (cmd === 'world') {
          const [x, y] = await page.evaluate(
            ([x, y]) => [x - tour.g.cam.x, y - tour.g.cam.y],
            arg,
          );
          await click(x, y);
        } else {
          const moving = ['A', 'W', 'S', 'D'].includes(cmd);
          if (cmd === 'settle') await settle();
          else if (moving) await down(cmd);
          else if (cmd !== 'wait') await press(cmd);
          await advance(arg, clip);
          if (moving) await up(cmd);
        }
        if (id) await photo(id);
        else await paint();
      }
      assert.equal(samples.length, 43);
      assert.equal(samples.at(-1).packed, true);
      assert.equal(samples.at(-1).ground, '村口');
      assert.equal(samples.find((a) => a.id === 'end').bridge, 1);
      assert.equal(samples.find((a) => a.id === 'maple').ground, '枫下');
      for (const [id, cue] of Object.entries({
        knead: 'granny.dough',
        take: 'hero.pick',
        give: 'hero.give',
        eat: 'hero.eat',
        bow: 'hero.leave',
      })) {
        assert.equal(samples.find((a) => a.id === id).cue, cue);
      }
    }
    save();
    assert.deepEqual(errors, []);
    console.log('PASS', samples.length, video);
  } finally {
    await b.close();
  }
}
main().catch((err) => {
  errors.push(String(err));
  save();
  console.error(err);
  process.exitCode = 1;
});
