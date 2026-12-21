import { Batch } from './batch.js';
import { Game } from './game.js';
import { Sound } from './sound.js';
import { drawVillage } from './village.js';

const screen = document.querySelector('#scene'),
  overlay = document.querySelector('#interface');
const ctx = overlay.getContext('2d');
const status = document.querySelector('#status'),
  message = document.querySelector('#message');
const root = document.querySelector('#play');
async function start(pack) {
  const images = {};
  let loaded = 0;
  const files = Object.entries(pack.images);
  await Promise.all(
    files.map(async ([key, uri]) => {
      const img = new Image();
      img.src = uri;
      await img.decode();
      images[key] = img;
      document.querySelector('progress').value = ++loaded / files.length;
    }),
  );
  const r = new Batch(screen, images);
  const sound = new Sound(pack.sounds);
  const g = new Game(pack.map, sound);
  let mouse = null,
    paused = false,
    lost = false;
  function render() {
    const bridge = g.place === 'bridge';
    r.begin(bridge);
    if (bridge) g.bridge.draw(g, r);
    else drawVillage(g, r);
    if (g.fade > 0) r.rect(0, 0, 1672, 941, '1a1217', g.fade / g.transition);
    r.finish();
    g.hud.draw(g, ctx, images, mouse);
  }
  const coords = (e) => {
    const b = overlay.getBoundingClientRect();
    return {
      x: ((e.clientX - b.left) * 1672) / b.width,
      y: ((e.clientY - b.top) * 941) / b.height,
    };
  };
  overlay.addEventListener('pointermove', (e) => {
    mouse = coords(e);
  });
  overlay.addEventListener('pointerleave', () => {
    mouse = null;
  });
  overlay.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    sound.unlock();
    mouse = coords(e);
    g.click(mouse);
    e.preventDefault();
  });
  addEventListener('keydown', async (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
    if (
      [
        'Space',
        'Tab',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Enter',
      ].includes(e.code)
    )
      e.preventDefault();
    sound.unlock();
    if (e.code === 'KeyF') {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        g.notice('浏览器未启用全屏');
      }
    } else g.key(e.code, true);
  });
  addEventListener('keyup', (e) => g.key(e.code, false));
  let last = 0;
  const focus = (active) => {
    if (!active) g.keys.clear();
    sound.focus(active);
    paused = !active;
    last = 0;
  };
  addEventListener('blur', () => focus(false));
  addEventListener('focus', () => focus(true));
  document.addEventListener('visibilitychange', () => focus(!document.hidden));
  screen.addEventListener('webglcontextlost', (evt) => {
    evt.preventDefault();
    lost = true;
    status.hidden = false;
    message.textContent = '正在恢复画面…';
  });
  screen.addEventListener('webglcontextrestored', () => {
    last = 0;
    lost = false;
    render();
    status.hidden = true;
  });
  render();
  root.dataset.engine = 'Three.js r' + r.revision;
  status.hidden = true;
  if (typeof window.onJiuduReady === 'function') {
    // The browser QA runner substitutes a 30 Hz clock, keeping real click/key listeners.
    window.onJiuduReady({ game: g, render, batch: r, screen, overlay });
    return;
  }
  function frame(now) {
    if (!paused && !lost) {
      const dt = last ? Math.min(0.0834, (now - last) / 1000) : 0;
      last = now;
      // Keep steady player velocity on low refresh rate screens.
      const steps = Math.max(1, Math.ceil(dt * 30));
      for (let i = 0; i < steps; i++) g.tick(dt / steps);
      render();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start(JSON.parse(document.querySelector('#assets').textContent)).catch(
  (err) => {
    console.error(err);
    message.textContent =
      '画面加载失败。请使用支持 WebGL 2 的浏览器并开启图形加速。';
    document.querySelector('progress').hidden = true;
  },
);
